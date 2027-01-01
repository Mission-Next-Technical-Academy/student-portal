-- Issue #282 (ISSUE-077): a learner must not receive a score, result, pass
-- mark or any other provisional outcome before an instructor has reviewed that
-- submission. The portal hid these values; the API still returned them.
--
-- Students and staff share the `authenticated` role, so column grants on
-- lab_attempts cannot tell them apart, and a security_invoker view alone cannot
-- show a row the caller may not read. Instead:
--   1. lab_attempts: a learner's own-row policy covers reviewed rows only.
--   2. own_unreviewed_lab_attempts(): SECURITY DEFINER, own rows only, with
--      the scoring removed. lab_attempts_readable (security_invoker) adds
--      these to the rows RLS allows, so one relation serves everyone: staff get
--      full rows, learners get full reviewed rows and redacted pending rows.
--   3. guard_lab_attempt_single_pending() runs as its owner: it must still see
--      the learner's pending row to refuse a second submission.
--   4. capstone_submissions: a SOC row is written only on an automated pass, so
--      its existence is an outcome. It is hidden until released, and
--      capstone_scorecard (security_invoker) follows. Help Desk rows are
--      written by the server from an instructor's grade and stay readable.
--   5. portfolio_artifacts.content can hold scores (SOC Module 12). It is no
--      longer selectable; read_portfolio_artifact_content() returns it to
--      admins, and to its owner without scoring keys until released.
--
-- A review releases only the submission it decided, never a later one.
-- No stored row, artifact or integrity hash changes. M360 tables are untouched.
--
-- Deploy order: apply, then deploy the portal straight away. Until then an open
-- older page does not list a pending attempt (a repeat submit is still refused).
--
-- Rollback:
--   drop policy lab_attempts_own_read on public.lab_attempts;
--   create policy lab_attempts_own_read on public.lab_attempts for select
--     using (user_id = auth.uid() and public.has_module_access(track_code));
--   drop policy capstone_own_read on public.capstone_submissions;
--   create policy capstone_own_read on public.capstone_submissions for select to authenticated
--     using (user_id = auth.uid() and public.has_module_access(track_code));
--   grant select on public.portfolio_artifacts to authenticated;
--   alter function public.guard_lab_attempt_single_pending() security invoker;
--   Redeploy the previous portal, then drop view public.lab_attempts_readable,
--   and functions own_unreviewed_lab_attempts(), own_submission_released(text,
--   text, timestamptz), read_portfolio_artifact_content(uuid).

-- ------------------------------------------------------------ 1. lab_attempts
drop policy if exists lab_attempts_own_read on public.lab_attempts;
create policy lab_attempts_own_read on public.lab_attempts
  for select to authenticated
  using (user_id = auth.uid() and reviewed_at is not null and public.has_module_access(track_code));

-- ------------------------------------------------------- 2. redacted own rows
create or replace function public.own_unreviewed_lab_attempts()
returns setof public.lab_attempts
language sql
stable
security definer
set search_path = public
as $$
  select la.id, la.user_id, la.lab_key, la.track_code,
    -- The browser saves 'complete' for a pass and 'submitted' for a miss.
    case when la.score is null then la.state else 'submitted'::public.progress_state end,
    null::numeric(5,2),
    la.started_at, la.completed_at,
    -- Help Desk work carries no score and refills the learner's form. Every
    -- other result mixes work with scoring, so it stays back until review.
    case when la.track_code = 'HDESK' and la.score is null and la.result->>'kind' = 'hdesk-prove'
      then la.result else '{}'::jsonb end,
    la.rubric_version, la.scoring_engine_version,
    null::numeric(5,2),
    la.reviewed_at, la.reviewed_by, la.redo_requested, la.superseded_at
  from public.lab_attempts la
  where la.user_id = auth.uid()
    and la.reviewed_at is null
    and public.has_module_access(la.track_code)
    -- Staff already read these rows in full through their own policies.
    and not public.is_admin()
    and not public.can_manage_course_messages(la.track_code);
$$;
revoke all on function public.own_unreviewed_lab_attempts() from public, anon;
grant execute on function public.own_unreviewed_lab_attempts() to authenticated;

create or replace view public.lab_attempts_readable
with (security_invoker = true) as
select id, user_id, lab_key, track_code, state, score, started_at, completed_at, result,
  rubric_version, scoring_engine_version, pass_threshold, reviewed_at, reviewed_by, redo_requested, superseded_at
from public.lab_attempts
union all
select id, user_id, lab_key, track_code, state, score, started_at, completed_at, result,
  rubric_version, scoring_engine_version, pass_threshold, reviewed_at, reviewed_by, redo_requested, superseded_at
from public.own_unreviewed_lab_attempts();
revoke all on public.lab_attempts_readable from public, anon, authenticated;
grant select on public.lab_attempts_readable to authenticated;
comment on view public.lab_attempts_readable is
  'Read lab attempts here, not from lab_attempts: a learner''s unreviewed rows are included with scoring removed (issue #282).';

-- ------------------------------------------------- 3. one pending submission
alter function public.guard_lab_attempt_single_pending() security definer;

-- ---------------------------------------------------- 4. capstone_submissions
-- True when a decision made after p_submitted_at covers the caller's own
-- submission, and the attempt sent with it is not still waiting. The attempt's
-- time comes from the browser, hence the ten-minute allowance.
create or replace function public.own_submission_released(p_track text, p_lab text, p_submitted_at timestamptz)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_submitted_at is not null
    and (
      exists (
        select 1 from public.lab_attempts la
        where la.user_id = auth.uid() and la.track_code = p_track and la.lab_key = p_lab
          and la.reviewed_at >= p_submitted_at)
      or exists (
        select 1 from public.capstone_reviews r
        join public.portfolio_artifacts a on a.id = r.artifact_id
        where a.user_id = auth.uid() and a.track_code = p_track and a.lab_key = p_lab
          and r.review_status in ('approved', 'changes_requested') and r.reviewed_at >= p_submitted_at)
    )
    and not exists (
      select 1 from public.lab_attempts la
      where la.user_id = auth.uid() and la.track_code = p_track and la.lab_key = p_lab
        and la.completed_at is not null and la.reviewed_at is null and la.superseded_at is null
        and la.completed_at <= p_submitted_at + interval '10 minutes');
$$;
revoke all on function public.own_submission_released(text, text, timestamptz) from public, anon;
grant execute on function public.own_submission_released(text, text, timestamptz) to authenticated;

drop policy if exists capstone_own_read on public.capstone_submissions;
create policy capstone_own_read on public.capstone_submissions
  for select to authenticated
  using (
    user_id = auth.uid()
    and public.has_module_access(track_code)
    and (track_code = 'HDESK' or public.own_submission_released(track_code, 'lab-capstone', submitted_at))
  );

-- ----------------------------------------------------- 5. portfolio_artifacts
revoke select on public.portfolio_artifacts from authenticated;
grant select (id, user_id, track_code, kind, title, storage_path, created_at, module_key, lab_key,
  submitted_by, submitted_at, artifact_version, supersedes_artifact_id, content_sha256,
  rubric_version, scoring_engine_version, pass_threshold) on public.portfolio_artifacts to authenticated;

create or replace function public.read_portfolio_artifact_content(p_artifact uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case
    when public.is_admin() or public.own_submission_released(a.track_code, a.lab_key, a.submitted_at) then a.content
    when jsonb_typeof(a.content) = 'object' then a.content - array['score', 'breakdown', 'reviewPayload', 'feedback',
      'criticalErrors', 'hintPenalty', 'passedAutomatedGate', 'attemptNumber']
  end
  from public.portfolio_artifacts a
  where a.id = p_artifact and (public.is_admin() or a.user_id = auth.uid());
$$;
revoke all on function public.read_portfolio_artifact_content(uuid) from public, anon;
grant execute on function public.read_portfolio_artifact_content(uuid) to authenticated;
