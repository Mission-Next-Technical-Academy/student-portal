-- CR-172-5 (PR #190, decision D1): two sessions of one student (two tabs, or a
-- phone and a laptop) must not overwrite each other's case_state.
--
-- What changes:
--   1. module_progress.case_rev bigint not null default 0: a revision counter
--      for the row's case_state. Existing rows start at 0.
--   2. save_module_case_lab(): the portal's case_state save. It compares the
--      revision the browser last saw (compare-and-swap), replaces ONLY the one
--      lab's entry inside case_state (jsonb_set, so sibling labs are never
--      touched) and adds 1 to case_rev, all in one statement. On a stale
--      revision it writes nothing and returns the current row so the browser
--      can merge and retry (portal/app.js persistModuleCaseState).
--   3. UPDATE on case_rev for authenticated (the function runs as the caller).
--   4. A BEFORE UPDATE trigger that adds 1 to case_rev whenever case_state
--      changes without the writer bumping it. A browser still running the old
--      read-merge-write save (a cached app.js) therefore also advances the
--      revision, so a new browser's compare-and-swap notices its write.
--
-- Why SECURITY INVOKER: every existing guard keeps applying unchanged: the
-- module_progress_own_* row policies (own row, enrollment write gate, site
-- session), the column-level grants and the module_progress_guard_* triggers.
-- The function adds no privilege; it only makes one UPDATE atomic. A student
-- can already write their own case_state; case_rev is their own counter.
-- The case_state shape is untouched, so the Help Desk capstone gate that
-- reads case_state by path (20261130180000) is unaffected.
--
-- Deploy order: either. Until this migration is applied the portal falls back
-- to its old read-merge-write save (function-not-found).
--
-- Rollback:
--   drop trigger if exists module_progress_bump_case_rev on public.module_progress;
--   drop function if exists public.bump_case_rev();
--   drop function if exists public.save_module_case_lab(text, text, text, jsonb, bigint);
--   revoke update (case_rev) on public.module_progress from authenticated;
--   alter table public.module_progress drop column if exists case_rev;

alter table public.module_progress
  add column if not exists case_rev bigint not null default 0;

grant update (case_rev) on public.module_progress to authenticated;

create or replace function public.save_module_case_lab(
  p_track_code text,
  p_module_key text,
  p_lab_id text,
  p_state jsonb,
  p_expected_rev bigint
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_rev bigint;
  v_case jsonb;
begin
  if v_uid is null then
    raise exception 'Not signed in.' using errcode = '28000';
  end if;
  if coalesce(p_track_code, '') = '' or coalesce(p_module_key, '') = ''
     or coalesce(p_lab_id, '') = '' or p_state is null
     or jsonb_typeof(p_state) <> 'object' then
    raise exception 'Invalid case state save.' using errcode = '22023';
  end if;

  -- First save of the module: create the row the way the portal always did.
  if not exists (select 1 from public.module_progress
                 where user_id = v_uid and module_key = p_module_key) then
    insert into public.module_progress (user_id, track_code, module_key, state, case_state)
    values (v_uid, p_track_code, p_module_key, 'in_progress', '{}'::jsonb)
    on conflict (user_id, module_key) do nothing;
  end if;

  -- Compare-and-swap. A null expected revision never matches, so a browser
  -- that has not read the row yet gets the current copy back instead.
  update public.module_progress
     set case_state = jsonb_set(coalesce(case_state, '{}'::jsonb), array[p_lab_id], p_state, true),
         case_rev = case_rev + 1
   where user_id = v_uid and module_key = p_module_key and track_code = p_track_code
     and case_rev = p_expected_rev
  returning case_rev into v_rev;
  if found then
    return jsonb_build_object('ok', true, 'rev', v_rev);
  end if;

  select case_rev, case_state into v_rev, v_case
    from public.module_progress
   where user_id = v_uid and module_key = p_module_key and track_code = p_track_code;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'no_row');
  end if;
  -- Same revision but nothing written: a row policy or guard refused the
  -- update. That is not a conflict; retrying cannot help.
  if v_rev is not distinct from p_expected_rev then
    return jsonb_build_object('ok', false, 'error', 'not_written');
  end if;
  return jsonb_build_object('ok', false, 'conflict', true, 'rev', v_rev, 'case_state', v_case);
end;
$$;

revoke all on function public.save_module_case_lab(text, text, text, jsonb, bigint) from public, anon;
grant execute on function public.save_module_case_lab(text, text, text, jsonb, bigint) to authenticated;

create or replace function public.bump_case_rev()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.case_state is distinct from old.case_state and new.case_rev = old.case_rev then
    new.case_rev := old.case_rev + 1;
  end if;
  return new;
end;
$$;

drop trigger if exists module_progress_bump_case_rev on public.module_progress;
create trigger module_progress_bump_case_rev
  before update on public.module_progress
  for each row
  execute function public.bump_case_rev();

revoke all on function public.bump_case_rev() from public, anon, authenticated;
