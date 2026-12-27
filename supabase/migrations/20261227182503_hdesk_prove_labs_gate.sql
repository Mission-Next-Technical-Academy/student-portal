-- Help Desk Prove It lock, database half (2026-12-27; Megan's decision of
-- 2026-12-17). The page already locks a module's Prove It until its practice
-- labs are submitted; this refuses the same attempt when it is sent another
-- way, for example from the simulator's prove link.
--
-- What changes
--   A BEFORE INSERT trigger on public.lab_attempts refuses a student's Help Desk
--   Prove It (Modules 1 to 11) while any practice lab of that module has no
--   submitted attempt. The labs come from public.hdesk_capstone_gate_items
--   (20261130180000), so the list stays in one place. No data changes.
--
-- Never refused: an insert with no signed-in user (SQL Editor, migrations, the
-- service role), staff, a module with an admin override, and a student who
-- already has a submitted attempt for that Prove It (a resubmission).
--
-- Rollback (no data is changed):
--   drop trigger if exists aa_hdesk_prove_labs_guard on public.lab_attempts;
--   drop function if exists public.hdesk_prove_labs_guard();

create or replace function public.hdesk_prove_labs_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_module text;
  v_left text;
begin
  if new.track_code is distinct from 'HDESK' then
    return new;
  end if;
  select i.module_key into v_module
  from public.hdesk_capstone_gate_items i
  where i.kind = 'prove' and i.item_key = new.lab_key and i.module_number between 1 and 11;
  if v_module is null then
    return new;
  end if;
  -- Another user's id is left to row-level security, which refuses it: naming
  -- labs here would tell the caller what that student has not done.
  if auth.uid() is null or new.user_id is distinct from auth.uid()
     or public.is_admin() or public.is_course_instructor() then
    return new;
  end if;
  if exists (
    select 1 from public.lab_attempts la
    where la.user_id = new.user_id and la.track_code = 'HDESK' and la.lab_key = new.lab_key
      and la.completed_at is not null) then
    return new;
  end if;
  -- The list already drops submitted labs and overridden modules. A label is
  -- "Lab 1.1 · Guided lab"; the page's lab numbers have moved since, so only
  -- the name is shown.
  select string_agg(split_part(m.label, ' · ', 2), '; ' order by m.sort) into v_left
  from public.hdesk_capstone_gate_missing_for(new.user_id) m
  where m.module_key = v_module and m.kind = 'lab';
  if v_left is not null then
    raise exception 'Finish these labs to unlock your Prove It: %.', v_left
      using errcode = 'P0001', hint = 'prove_labs_left';
  end if;
  return new;
end;
$$;

revoke all on function public.hdesk_prove_labs_guard() from public, anon, authenticated;

-- "aa_" so the refusal runs before the other before-insert triggers.
drop trigger if exists aa_hdesk_prove_labs_guard on public.lab_attempts;
create trigger aa_hdesk_prove_labs_guard
  before insert on public.lab_attempts
  for each row execute function public.hdesk_prove_labs_guard();
