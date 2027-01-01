-- SOC Prove It: the instructor's approval releases the database's score, and
-- the database records a passed SOC capstone.
-- docs/workstreams/SOC_SERVER_ONLY_SCORING_SPRINT.md, Sprint 3 (decisions D1-D4).
--
--   1. Submit: on a SOC Prove It lab, a 'soc-prove' submission is saved with no
--      score and the server's engine label, whatever the browser sent. A SOC
--      row of any other kind can't claim the server's label.
--   2. Review: on those rows, approving copies the recommended score to
--      lab_attempts.score. Below the pass mark, or with a critical error, the
--      approval stands but the row's state becomes 'submitted' (a 'complete'
--      row can't hold a score below the pass mark), so the next module stays
--      locked and the student can send new work. No recommendation: the score
--      stays blank. Returning the work clears the score again.
--   3. Capstone: approving a passed SOC capstone writes one capstone_submissions
--      row linked to the attempt. Taking the approval back marks that row
--      withdrawn. It holds no recommendation detail: the student can read it.
--   4. A student can no longer insert a SOCAN capstone_submissions row. Only
--      Module 12 of the SOC track did; AIENG and ELECT keep their own insert.
--
-- Attempts labelled 'portal-client-scorer-v1' keep their score and state.
-- No existing row is changed by this migration.
--
-- ROLLBACK (SQL Editor):
--   drop trigger if exists lab_attempts_soc_prove_submit on public.lab_attempts;
--   drop trigger if exists lab_attempts_soc_prove_release on public.lab_attempts;
--   drop trigger if exists lab_attempts_capstone_record on public.lab_attempts;
--   drop function if exists public.soc_prove_submit();
--   drop function if exists public.soc_prove_release();
--   drop function if exists public.soc_capstone_record();
--   drop function if exists public.soc_prove_critical(uuid);
--   drop policy if exists capstone_own_insert on public.capstone_submissions;
--   create policy capstone_own_insert on public.capstone_submissions
--     for insert to authenticated
--     with check (user_id = auth.uid() and track_code <> 'HDESK' and public.has_module_write_access(track_code));

-- ------------------------------------------------------------ 1. submit
create or replace function public.soc_prove_submit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Service-role maintenance scripts are not API end users.
  if coalesce(auth.role(), '') <> 'authenticated' or new.track_code <> 'SOCAN' then
    return new;
  end if;
  if public.prove_attempt_scorable(new.track_code, new.lab_key, new.result) then
    new.score := null;
    new.scoring_engine_version := 'prove-engine-v1';
  elsif new.scoring_engine_version = 'prove-engine-v1' then
    new.scoring_engine_version := 'portal-client-scorer-v1';
  end if;
  return new;
end;
$$;
revoke all on function public.soc_prove_submit() from public, anon, authenticated;
drop trigger if exists lab_attempts_soc_prove_submit on public.lab_attempts;
create trigger lab_attempts_soc_prove_submit
  before insert on public.lab_attempts
  for each row execute function public.soc_prove_submit();

-- ------------------------------------------------------------ 2. review
-- Whether the recommendation holds a critical error. A 'flag' is a note for
-- staff, not an error.
create or replace function public.soc_prove_critical(p_attempt_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(bool_or(r.critical_error or exists (
    select 1 from jsonb_array_elements(r.critical_reasons) c where coalesce(c->>'effect', 'zero') <> 'flag')), false)
  from public.lab_attempt_recommendations r
  where r.lab_attempt_id = p_attempt_id and r.status = 'scored';
$$;
revoke all on function public.soc_prove_critical(uuid) from public, anon, authenticated;

-- Before the row is saved, so the unlock and capstone triggers see the result.
create or replace function public.soc_prove_release()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_score integer;
begin
  if new.track_code <> 'SOCAN' or new.completed_at is null
     or new.scoring_engine_version is distinct from 'prove-engine-v1'
     or not public.prove_attempt_scorable(new.track_code, new.lab_key, new.result) then
    return new;
  end if;
  if new.reviewed_at is not null and new.redo_requested = false then
    select r.recommended_score into v_score
    from public.lab_attempt_recommendations r
    where r.lab_attempt_id = new.id and r.status = 'scored';
    new.score := v_score;
    new.state := case
      when v_score < coalesce(new.pass_threshold, public.lab_pass_mark()) or public.soc_prove_critical(new.id) then 'submitted'
      else 'complete' end::public.progress_state;
  else
    new.score := null;
  end if;
  return new;
end;
$$;
revoke all on function public.soc_prove_release() from public, anon, authenticated;
drop trigger if exists lab_attempts_soc_prove_release on public.lab_attempts;
create trigger lab_attempts_soc_prove_release
  before update of reviewed_at, reviewed_by, redo_requested on public.lab_attempts
  for each row execute function public.soc_prove_release();

-- ------------------------------------------------------------ 3. capstone record
-- Named to run before lab_attempts_reconcile_verified_module_progress: that
-- trigger can complete the program and freeze the completion snapshot, which
-- reads capstone_submissions.
create or replace function public.soc_capstone_record()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_server boolean := new.scoring_engine_version is not distinct from 'prove-engine-v1';
  v_critical boolean;
  v_passed boolean;
  -- When the student sent the work, never later than the decision on it: a
  -- student may read the row once a review at or after this time covers it.
  v_submitted timestamptz := least(new.completed_at, new.reviewed_at);
begin
  if new.track_code <> 'SOCAN' or new.lab_key <> 'lab-capstone' or new.completed_at is null then
    return null;
  end if;
  v_critical := public.soc_prove_critical(new.id)
    or coalesce(jsonb_array_length(case when jsonb_typeof(new.result->'critical_errors') = 'array' then new.result->'critical_errors' end), 0) > 0;
  v_passed := new.reviewed_at is not null and new.reviewed_by is not null and new.reviewed_by <> new.user_id
    and new.redo_requested = false and new.state = 'complete' and not v_critical
    and (new.score is null or new.score >= coalesce(new.pass_threshold, public.lab_pass_mark()));

  if not v_passed then
    -- An approval taken back: the row stays, and no longer counts.
    update public.capstone_submissions
    set answers = answers || '{"withdrawn": true}'::jsonb,
        score = null, submitted_at = null, passed_critical_error_gate = null, critical_error_count = 0
    where user_id = new.user_id and track_code = 'SOCAN' and stage = 12 and answers->>'attemptId' = new.id::text;
    return null;
  end if;

  update public.capstone_submissions
  set answers = answers - 'withdrawn', score = new.score, submitted_at = v_submitted,
      critical_error_count = 0, passed_critical_error_gate = true
  where user_id = new.user_id and track_code = 'SOCAN' and stage = 12 and answers->>'attemptId' = new.id::text;
  if found then
    return null;
  end if;
  -- An older attempt's own browser already wrote its row; leave that one.
  if not v_server and exists (
    select 1 from public.capstone_submissions c
    where c.user_id = new.user_id and c.track_code = 'SOCAN' and c.stage = 12 and not (c.answers ? 'attemptId')
  ) then
    return null;
  end if;
  insert into public.capstone_submissions (user_id, track_code, stage, answers, score, submitted_at,
    critical_error_count, passed_critical_error_gate, rubric_version, scoring_engine_version, pass_threshold)
  values (new.user_id, 'SOCAN', 12, jsonb_build_object('attemptId', new.id, 'criticalErrors', '[]'::jsonb),
    new.score, v_submitted, 0, true, new.rubric_version, new.scoring_engine_version, coalesce(new.pass_threshold, public.lab_pass_mark()));
  return null;
end;
$$;
revoke all on function public.soc_capstone_record() from public, anon, authenticated;
drop trigger if exists lab_attempts_capstone_record on public.lab_attempts;
create trigger lab_attempts_capstone_record
  after update of reviewed_at, reviewed_by, redo_requested on public.lab_attempts
  for each row execute function public.soc_capstone_record();

-- ------------------------------------------------------------ 4. no browser capstone row
drop policy if exists capstone_own_insert on public.capstone_submissions;
create policy capstone_own_insert on public.capstone_submissions
  for insert to authenticated
  with check (user_id = auth.uid() and track_code not in ('HDESK', 'SOCAN') and public.has_module_write_access(track_code));
