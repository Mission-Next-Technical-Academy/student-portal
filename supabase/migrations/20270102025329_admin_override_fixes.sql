-- Admin override fixes (2027-01-01).
--
-- 1. guard_module_completion() counted every complete module against the number
--    of passed labs, so overridden modules (and modules whose override was later
--    removed) made a student's submission and an instructor's approval fail.
--    It now checks the one module being written: its approved work, or a current
--    override, must support it.
-- 2. Removing an override now reopens the module unless approved work completes
--    it, deletes its hour award and clears students.completion_date. Frozen
--    completion_reporting_snapshots are left as they are.
-- 3. An override says whether it adds the module's hours.
-- 4. The completion date and report wait until no override still owes hours.
--    override_hours_owed() is that rule; the completion report trigger and both
--    admin progress views use it, and the portal transcript calls it.
-- 5. Every override change needs a reason of 10 characters or more, and is kept
--    in module_override_events, which nobody can update or delete.
--
-- Rollback, in this order (2027-01-02):
--   1. re-run admin_student_program_progress from 20260910120000 and
--      admin_student_progress from 20260901090000;
--   2. re-run record_completion_reporting_snapshot() from 20261031120000,
--      guard_module_completion() from 20260901103000 and
--      award_fixed_module_credit() from 20260928120000;
--   3. drop function public.admin_set_module_override(uuid, text, text, boolean, text, boolean),
--      then re-run the 5-argument version from 20260923100000;
--   4. drop view public.student_verified_module_progress (drop
--      override_hours_owed() first) and re-run it from 20261030221555;
--   5. drop table public.module_override_events (its records are lost) and
--      public.module_override_events_append_only();
--   6. alter table public.module_progress drop column admin_override_hours.
--   Also re-run admin_enrollment_reporting from 20260829125000.
--   Also re-run archive_expired_cohorts() from 20261005120000, before step 4.
-- Deleted hour awards do not come back by rolling back.

alter table public.module_progress
  add column if not exists admin_override_hours boolean not null default false;

-- Overrides already on added their hours when they were set.
-- The touch trigger is off so no student looks active because of this.
alter table public.module_progress disable trigger module_progress_touch;
update public.module_progress set admin_override_hours = true where admin_override;
alter table public.module_progress enable trigger module_progress_touch;

create or replace view public.student_verified_module_progress
with (security_invoker = true) as
select s.user_id, r.track_code, r.module_key,
  coalesce(mp.admin_override, false)
  or (
    bool_and(exists (
      select 1 from public.lab_attempts la
      where la.user_id = s.user_id and la.track_code = r.track_code and la.lab_key = r.lab_key
        and la.state = 'complete'
        and (r.requires_official_score or la.score is null or la.score >= coalesce(la.pass_threshold, public.lab_pass_mark()))
        and coalesce(jsonb_array_length(la.result->'critical_errors'), 0) = 0
        -- Instructor approval is the gate for every module (owner rule,
        -- 2026-10-05). Previously this applied to soc-01 only.
        and la.reviewed_at is not null
        and la.reviewed_by is not null
        and la.reviewed_by <> la.user_id
        and la.redo_requested = false
        and (r.lab_key <> 'lab-soc-escalation' or la.result ? 'case_record')
        -- Official-grade labs: the newest attempt, and its newest decision, must
        -- pass. An earlier pass doesn't count once a newer attempt exists.
        and (not r.requires_official_score or (
          not exists (
            select 1 from public.lab_attempts newer
            where newer.user_id = la.user_id and newer.lab_key = la.lab_key
              and newer.completed_at is not null and newer.superseded_at is null
              and (newer.completed_at, newer.id) > (la.completed_at, la.id)
          )
          and coalesce((
            select g.decision = 'approved' and g.official_score >= public.lab_pass_mark() and not g.critical_error
            from public.lab_attempt_grades g
            where g.lab_attempt_id = la.id
            order by g.created_at desc, g.id desc
            limit 1
          ), false)
        ))
    ))
    and (r.module_key <> 'soc-01' or (
      coalesce(mp.detail->>'lessonsComplete', 'false') = 'true'
      and coalesce(mp.detail->>'lab2Completed', 'false') = 'true'
    ))
  ) as complete,
  -- The same test without the override.
  (
    bool_and(exists (
      select 1 from public.lab_attempts la
      where la.user_id = s.user_id and la.track_code = r.track_code and la.lab_key = r.lab_key
        and la.state = 'complete'
        and (r.requires_official_score or la.score is null or la.score >= coalesce(la.pass_threshold, public.lab_pass_mark()))
        and coalesce(jsonb_array_length(la.result->'critical_errors'), 0) = 0
        -- Instructor approval is the gate for every module (owner rule,
        -- 2026-10-05). Previously this applied to soc-01 only.
        and la.reviewed_at is not null
        and la.reviewed_by is not null
        and la.reviewed_by <> la.user_id
        and la.redo_requested = false
        and (r.lab_key <> 'lab-soc-escalation' or la.result ? 'case_record')
        -- Official-grade labs: the newest attempt, and its newest decision, must
        -- pass. An earlier pass doesn't count once a newer attempt exists.
        and (not r.requires_official_score or (
          not exists (
            select 1 from public.lab_attempts newer
            where newer.user_id = la.user_id and newer.lab_key = la.lab_key
              and newer.completed_at is not null and newer.superseded_at is null
              and (newer.completed_at, newer.id) > (la.completed_at, la.id)
          )
          and coalesce((
            select g.decision = 'approved' and g.official_score >= public.lab_pass_mark() and not g.critical_error
            from public.lab_attempt_grades g
            where g.lab_attempt_id = la.id
            order by g.created_at desc, g.id desc
            limit 1
          ), false)
        ))
    ))
    and (r.module_key <> 'soc-01' or (
      coalesce(mp.detail->>'lessonsComplete', 'false') = 'true'
      and coalesce(mp.detail->>'lab2Completed', 'false') = 'true'
    ))
  ) as earned
from public.students s
join public.course_module_labs r on r.track_code = s.track_code and r.gates_completion
left join public.module_progress mp on mp.user_id = s.user_id and mp.track_code = r.track_code and mp.module_key = r.module_key
group by s.user_id, r.track_code, r.module_key, mp.detail, mp.admin_override;

create or replace function public.award_fixed_module_credit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  allocation   public.program_course_hours%rowtype;
  v_version_id uuid;
  v_found      boolean := false;
begin
  -- Only a complete module earns a fixed credit.
  if new.state <> 'complete' then
    return new;
  end if;

  -- An override without hours earns none until the work itself completes the module.
  if new.admin_override and not new.admin_override_hours and not exists (
    select 1 from public.student_verified_module_progress v
    where v.user_id = new.user_id and v.track_code = new.track_code
      and v.module_key = new.module_key and v.earned
  ) then
    return new;
  end if;

  -- 1. One award per module per student, whatever the version.
  if exists (
    select 1
    from public.student_course_hour_awards a
    where a.user_id = new.user_id
      and a.track_code = new.track_code
      and a.course_key = new.module_key
  ) then
    return new;
  end if;

  -- 2. The version the student enrolled under.
  select ep.program_version_id into v_version_id
  from public.enrollment_periods ep
  where ep.user_id = new.user_id
    and ep.track_code = new.track_code
  order by ep.enrolled_at desc
  limit 1;

  if v_version_id is not null then
    select * into allocation
    from public.program_course_hours
    where program_version_id = v_version_id
      and course_key = new.module_key
      and active = true;
    v_found := found;
  end if;

  -- 3. No versioned hour row.
  if not v_found then
    if new.track_code = 'HDESK' then
      return new;
    end if;

    select * into allocation
    from public.program_course_hours
    where track_code = new.track_code
      and course_key = new.module_key
      and active = true
    order by curriculum_revision desc
    limit 1;

    if not found then
      return new;
    end if;
  end if;

  insert into public.student_course_hour_awards (
    user_id, track_code, course_key, course_title_snapshot, credit_minutes,
    classification, curriculum_revision, source_module_completed_at, awarded_at
  ) values (
    new.user_id, new.track_code, allocation.course_key, allocation.course_title,
    allocation.credit_minutes, allocation.classification, allocation.curriculum_revision,
    new.completed_at, coalesce(new.completed_at, now())
  ) on conflict (user_id, track_code, course_key, curriculum_revision) do nothing;

  return new;
end;
$$;

-- True while an override without hours has not yet earned its module.
create or replace function public.override_hours_owed(p_user_id uuid, p_track_code text)
returns boolean
language sql
stable
set search_path = public
as $$
  select exists (
    select 1 from public.module_progress mp
    where mp.user_id = p_user_id and mp.track_code = p_track_code
      and mp.admin_override and not mp.admin_override_hours
      and not exists (
        select 1 from public.student_course_hour_awards a
        where a.user_id = mp.user_id and a.track_code = mp.track_code and a.course_key = mp.module_key)
      and not exists (
        select 1 from public.student_verified_module_progress v
        where v.user_id = mp.user_id and v.track_code = mp.track_code
          and v.module_key = mp.module_key and v.earned)
  );
$$;

revoke all on function public.override_hours_owed(uuid, text) from public, anon;
grant execute on function public.override_hours_owed(uuid, text) to authenticated, service_role;

create or replace function public.record_completion_reporting_snapshot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_modules_complete   integer;
  v_student_id         text;
  v_program_slug       text;
  v_ep_id              uuid;
  v_enrolled_at        timestamptz;
  v_sched_start        date;
  v_sched_completion   date;
  v_pv_id              uuid;
  v_pv_version_code    text;
  v_pv_program_name    text;
  v_pv_credential_code text;
  v_pv_credential_name text;
  v_geo                text;
  v_award_status       text;
  v_awarded_at         timestamptz;
  v_tech_minutes       integer;
  v_career_minutes     integer;
  v_program_minutes    integer;
  v_module_snapshot    jsonb;
  v_lab_snapshot       jsonb;
  v_capstone_score     numeric(5,2);
  v_capstone_domains   jsonb;
  v_capstone_gate      boolean;
  v_review_status      text;
  v_review_outcome     text;
  v_review_by          uuid;
  v_review_at          timestamptz;
  v_supervision_method text;
begin
  -- Only fires for a genuine, fully-complete track (12/12 modules) — the
  -- same modules_total constant course_progress/admin_student_progress
  -- already assume everywhere in this schema (every track has exactly 12
  -- modules, module 12 always the capstone).
  select count(*) filter (where state = 'complete')
  into v_modules_complete
  from public.module_progress
  where user_id = new.user_id and track_code = new.track_code;

  if v_modules_complete < 12 then
    return new;
  end if;

  -- Wait while an override without hours still owes its hours, so the
  -- completion date and the frozen report are written with the full total.
  if public.override_hours_owed(new.user_id, new.track_code) then
    return new;
  end if;

  -- Freeze students.completion_date the first time this fires — the
  -- "future archival step" 20260829110000_enrollment_dates.sql's column
  -- comment anticipated. coalesce so a later re-fire (e.g. a completed_at
  -- touch on an already-complete module) never overwrites an earlier value.
  update public.students
  set completion_date = coalesce(completion_date, now())
  where user_id = new.user_id;

  select student_id into v_student_id from public.students where user_id = new.user_id;

  v_program_slug := case new.track_code
    when 'SOCAN' then 'soc-analyst'
    when 'HDESK' then 'it-support'
    when 'AIENG' then 'ai-ml'
    when 'ELECT' then 'electrical'
    else null
  end;

  -- Most recent enrollment episode for this track — mirrors the lateral
  -- lookup admin_student_progress already uses (order by enrolled_at desc
  -- limit 1), not filtered to withdrawn_at is null, since a student who
  -- completes and is disenrolled moments later should still resolve to the
  -- episode they completed under.
  select ep.id, ep.enrolled_at, ep.scheduled_start_date, ep.scheduled_completion_date,
         pv.id, pv.version_code, pv.program_name, pv.credential_code, pv.credential_name
  into v_ep_id, v_enrolled_at, v_sched_start, v_sched_completion,
       v_pv_id, v_pv_version_code, v_pv_program_name, v_pv_credential_code, v_pv_credential_name
  from public.enrollment_periods ep
  left join public.program_versions pv on pv.id = ep.program_version_id
  where ep.user_id = new.user_id and ep.track_code = new.track_code
  order by ep.enrolled_at desc
  limit 1;

  -- No enrollment episode to attribute this completion to (e.g. a legacy
  -- account that predates 20260829125000's backfill and never got one) —
  -- students.completion_date is still stamped above, but a snapshot row
  -- requires the episode this table's unique constraint keys off.
  if v_ep_id is null then
    return new;
  end if;

  select classification into v_geo
  from public.student_geography_classifications
  where user_id = new.user_id
  order by effective_at desc limit 1;

  select award_status, awarded_at into v_award_status, v_awarded_at
  from public.credential_awards
  where enrollment_period_id = v_ep_id
  order by awarded_at desc, recorded_at desc limit 1;

  select credited_technical_minutes, credited_career_minutes, credited_program_minutes
  into v_tech_minutes, v_career_minutes, v_program_minutes
  from public.student_hour_reconciliation
  where user_id = new.user_id and track_code = new.track_code;

  -- An official-grade module's state and date come from the decision that
  -- stands, unless an admin override completed it.
  select coalesce(jsonb_agg(jsonb_build_object(
           'module_key', mp.module_key,
           'state', case when r.lab_key is null or s.passed or mp.admin_override then mp.state::text else 'in_progress' end,
           'percent', mp.percent,
           'started_at', mp.started_at,
           'completed_at', case
             when r.lab_key is null or mp.admin_override then mp.completed_at
             when s.passed then s.decided_at
           end
         ) order by mp.module_key), '[]'::jsonb)
  into v_module_snapshot
  from public.module_progress mp
  left join public.course_module_labs r
    on r.track_code = mp.track_code and r.module_key = mp.module_key and r.requires_official_score
  left join lateral public.lab_standing_decision(mp.user_id, mp.track_code, r.lab_key) s on r.lab_key is not null
  where mp.user_id = new.user_id and mp.track_code = new.track_code;

  select coalesce(jsonb_agg(
           jsonb_build_object(
             'lab_key', x.lab_key,
             'best_score', case when x.requires_official then s.official_score else x.best_score end,
             'attempts_count', x.attempts_count,
             'ever_passed', case when x.requires_official then coalesce(s.passed, false) else x.ever_passed end,
             'last_completed_at', case when x.requires_official then s.decided_at else x.last_completed_at end
           )
           -- Official-grade labs only: every other lab's entry is unchanged.
           || case when x.requires_official
                then jsonb_build_object('status', case when s.passed then 'Pass' else 'In progress' end)
                else '{}'::jsonb end
           order by x.lab_key), '[]'::jsonb)
  into v_lab_snapshot
  from (
    select la.lab_key,
           coalesce(bool_or(r.requires_official_score), false) as requires_official,
           max(la.score) as best_score,
           count(*) as attempts_count,
           bool_or(la.state = 'complete') as ever_passed,
           max(la.completed_at) as last_completed_at
    from public.lab_attempts la
    left join public.course_module_labs r on r.track_code = la.track_code and r.lab_key = la.lab_key
    where la.user_id = new.user_id and la.track_code = new.track_code
    group by la.lab_key
  ) x
  left join lateral public.lab_standing_decision(new.user_id, new.track_code, x.lab_key) s on x.requires_official;

  select overall_score into v_capstone_score
  from public.capstone_scorecard
  where user_id = new.user_id and track_code = new.track_code;

  select to_jsonb(cs) - 'user_id' - 'track_code' into v_capstone_domains
  from public.capstone_scorecard cs
  where cs.user_id = new.user_id and cs.track_code = new.track_code;

  select bool_and(passed_critical_error_gate) filter (where passed_critical_error_gate is not null)
  into v_capstone_gate
  from public.capstone_submissions
  where user_id = new.user_id and track_code = new.track_code;

  select cr.review_status, cr.official_outcome, cr.reviewed_by, cr.reviewed_at, cr.supervision_method
  into v_review_status, v_review_outcome, v_review_by, v_review_at, v_supervision_method
  from public.capstone_reviews cr
  where cr.user_id = new.user_id and cr.track_code = new.track_code
  order by cr.created_at desc
  limit 1;

  insert into public.completion_reporting_snapshots (
    user_id, student_id, enrollment_period_id, track_code, program_slug,
    program_version_id, program_version_code, program_name, credential_code, credential_name,
    enrollment_date, scheduled_start_date, scheduled_completion_date, completion_date,
    modules_total, modules_complete, percent_complete,
    module_progress_snapshot, lab_attempts_snapshot,
    capstone_overall_score, capstone_domain_scores, capstone_critical_error_gate_passed,
    capstone_reviewed_by, capstone_reviewed_at, capstone_review_outcome, capstone_supervision_method,
    credited_technical_minutes, credited_career_minutes, credited_program_minutes,
    credential_award_status, credential_awarded_at, geography_classification
  ) values (
    new.user_id, v_student_id, v_ep_id, new.track_code, v_program_slug,
    v_pv_id, v_pv_version_code, v_pv_program_name, v_pv_credential_code, v_pv_credential_name,
    v_enrolled_at, v_sched_start, v_sched_completion, now(),
    12, v_modules_complete, round(100.0 * v_modules_complete / 12.0, 1),
    v_module_snapshot, v_lab_snapshot,
    v_capstone_score, v_capstone_domains, v_capstone_gate,
    v_review_by, v_review_at, v_review_outcome, v_supervision_method,
    v_tech_minutes, v_career_minutes, v_program_minutes,
    v_award_status, v_awarded_at, v_geo
  )
  on conflict (enrollment_period_id) do nothing;

  return new;
end;
$$;

-- One row for every override set or removed. No foreign keys, so a purge of an
-- account or its coursework leaves the record.
create table public.module_override_events (
  id            bigint generated always as identity primary key,
  user_id       uuid not null,
  track_code    text not null,
  module_key    text not null,
  action        text not null check (action in ('set', 'removed')),
  add_hours     boolean not null,
  reason        text not null,
  admin_user_id uuid not null,
  created_at    timestamptz not null default now()
);
create index module_override_events_student_idx on public.module_override_events (user_id, track_code, created_at);

alter table public.module_override_events enable row level security;
create policy module_override_events_admin_read on public.module_override_events
  for select to authenticated using (public.is_admin());
revoke all on public.module_override_events from public, anon, authenticated, service_role;
grant select on public.module_override_events to authenticated, service_role;

create or replace function public.module_override_events_append_only()
returns trigger language plpgsql set search_path = public
as $$
begin
  raise exception 'Override history cannot be changed or deleted.';
end;
$$;
create trigger module_override_events_append_only
  before update or delete or truncate on public.module_override_events
  for each statement execute function public.module_override_events_append_only();

-- The admin progress views: no "Completed" and no completion date while an
-- override still owes hours.
create or replace view public.admin_student_progress
with (security_invoker = true) as
select
  s.student_id,
  s.track_code,
  case s.track_code
    when 'SOCAN' then 'soc-analyst'
    when 'HDESK' then 'it-support'
    when 'AIENG' then 'ai-ml'
    when 'ELECT' then 'electrical'
    else null
  end as program_slug,
  coalesce(cp.modules_total, 12) as modules_total,
  coalesce(cp.modules_complete, 0) as modules_complete,
  coalesce(cp.percent_complete, 0) as percent_complete,
  cs.overall_score as capstone_overall_score,
  cp.last_active,
  coalesce(cp.modules_in_progress, 0) as modules_in_progress,
  s.is_enrolled,
  s.enrollment_date,
  s.withdrawal_date,
  coalesce(ep.scheduled_start_date, s.scheduled_start_date) as scheduled_start_date,
  case when public.override_hours_owed(s.user_id, s.track_code) then null else coalesce(
    s.completion_date,
    case when coalesce(cp.percent_complete, 0) >= 100 then (
      select max(mp.completed_at)
      from public.module_progress mp
      where mp.user_id = s.user_id
        and mp.track_code = s.track_code
    ) else null end
  ) end as completion_date,
  case
    when award.award_status = 'awarded' then 'credential_awarded'
    when (s.completion_date is not null or coalesce(cp.percent_complete, 0) >= 100)
      and not public.override_hours_owed(s.user_id, s.track_code) then 'completed'
    when not s.is_enrolled and s.enrollment_date is not null then 'withdrawn'
    when s.is_enrolled then 'active'
    else 'not_yet_started'
  end as status,
  ep.scheduled_completion_date,
  ep.id as enrollment_period_id,
  pv.version_code as program_version_code,
  pv.credential_code,
  pv.credential_name,
  geo.classification as geography_classification,
  s.user_id,
  hr.credited_technical_minutes,
  hr.credited_career_minutes,
  hr.credited_program_minutes
from public.students s
left join public.course_progress cp on cp.user_id = s.user_id and cp.track_code = s.track_code
left join public.capstone_scorecard cs on cs.user_id = s.user_id and cs.track_code = s.track_code
left join lateral (
  select * from public.enrollment_periods p
  where p.user_id = s.user_id and p.track_code = s.track_code
  order by p.enrolled_at desc limit 1
) ep on true
left join public.program_versions pv on pv.id = ep.program_version_id
left join lateral (
  select g.classification from public.student_geography_classifications g
  where g.user_id = s.user_id order by g.effective_at desc limit 1
) geo on true
left join lateral (
  select a.award_status from public.credential_awards a
  where a.enrollment_period_id = ep.id order by a.awarded_at desc, a.recorded_at desc limit 1
) award on true
left join public.student_hour_reconciliation hr
  on hr.user_id = s.user_id and hr.track_code = s.track_code
where public.is_admin();

create or replace view public.admin_student_program_progress
with (security_invoker = true) as
select
  s.student_id,
  s.user_id,
  s.track_code,
  case s.track_code
    when 'SOCAN' then 'soc-analyst'
    when 'HDESK' then 'it-support'
    when 'AIENG' then 'ai-ml'
    when 'ELECT' then 'electrical'
    else null
  end as program_slug,
  s.is_enrolled,

  coalesce(cp.modules_complete, 0)::int as technical_completed,
  12::int as technical_required,
  round(coalesce(cp.modules_complete, 0) * 100.0 / 12.0, 1) as technical_percent,
  coalesce(cp.modules_in_progress, 0)::int as technical_in_progress,
  cp.last_active as technical_last_active,

  public.m360_track_is_eligible(s.track_code) as m360_required,
  -- Keep record existence distinct from zero accepted weeks: a staff-created
  -- or Start Here record is progress evidence even before any week is accepted.
  (mr.user_id is not null) as m360_record_exists,
  case when public.m360_track_is_eligible(s.track_code)
    then coalesce(mp.accepted_artifact_count, 0)::int
    else null
  end as m360_accepted_weeks,
  case when public.m360_track_is_eligible(s.track_code) then 6 else null end
    as m360_required_weeks,
  case when public.m360_track_is_eligible(s.track_code)
    then coalesce(mp.graded_week_count, 0)::int
    else null
  end as m360_graded_weeks,
  case when public.m360_track_is_eligible(s.track_code) then mp.final_grade else null end
    as m360_final_grade,
  case when public.m360_track_is_eligible(s.track_code)
    then coalesce(mp.start_here_completed_at is not null, false)
    else null
  end as m360_start_here_complete,
  case when public.m360_track_is_eligible(s.track_code)
    then coalesce(mp.career_spotlight_complete, false)
    else null
  end as m360_spotlight_complete,
  case when public.m360_track_is_eligible(s.track_code)
    then coalesce(mp.attendance_requirement_met, false)
    else null
  end as m360_attendance_complete,
  case when public.m360_track_is_eligible(s.track_code)
    then coalesce(mp.course_complete, false)
    else null
  end as m360_course_complete,

  -- Project only bounded readiness signals, never the Start Here JSON payload.
  case
    when mr.start_here_payload ->> 'networkingComfort' ~ '^[1-5]$'
      then (mr.start_here_payload ->> 'networkingComfort')::int
    else null
  end as networking_comfort,
  case
    when mr.start_here_payload ->> 'interviewReadiness' ~ '^[1-5]$'
      then (mr.start_here_payload ->> 'interviewReadiness')::int
    else null
  end as interview_readiness,
  case when mr.user_id is not null then mr.start_here_support_flag else null end
    as support_flag,

  (
    coalesce(cp.modules_complete, 0)::int
    + case when public.m360_track_is_eligible(s.track_code)
        then coalesce(mp.accepted_artifact_count, 0)::int
        else 0
      end
  ) as work_items_completed,
  (
    12
    + case when public.m360_track_is_eligible(s.track_code) then 6 else 0 end
  )::int as work_items_required,
  round(
    (
      coalesce(cp.modules_complete, 0)::numeric
      + case when public.m360_track_is_eligible(s.track_code)
          then coalesce(mp.accepted_artifact_count, 0)::numeric
          else 0
        end
    ) * 100.0
    / (12 + case when public.m360_track_is_eligible(s.track_code) then 6 else 0 end),
    1
  ) as work_items_percent,
  (
    coalesce(cp.modules_complete, 0) = 12
    and not public.override_hours_owed(s.user_id, s.track_code)
    and (
      not public.m360_track_is_eligible(s.track_code)
      or coalesce(mp.course_complete, false)
    )
  ) as program_requirements_complete,

  -- Reporting/enrollment projection: same source tables and semantics as
  -- admin_student_progress (20260901090000_completion_reporting_snapshot.sql).
  s.enrollment_date,
  s.withdrawal_date,
  coalesce(ep.scheduled_start_date, s.scheduled_start_date) as scheduled_start_date,
  case when public.override_hours_owed(s.user_id, s.track_code) then null else coalesce(
    s.completion_date,
    case when coalesce(cp.percent_complete, 0) >= 100 then (
      select max(cmp.completed_at)
      from public.module_progress cmp
      where cmp.user_id = s.user_id
        and cmp.track_code = s.track_code
    ) else null end
  ) end as completion_date,
  case
    when award.award_status = 'awarded' then 'credential_awarded'
    when (s.completion_date is not null or coalesce(cp.percent_complete, 0) >= 100)
      and not public.override_hours_owed(s.user_id, s.track_code) then 'completed'
    when not s.is_enrolled and s.enrollment_date is not null then 'withdrawn'
    when s.is_enrolled then 'active'
    else 'not_yet_started'
  end as status,
  ep.scheduled_completion_date,
  pv.version_code as program_version_code,
  pv.credential_code,
  pv.credential_name,
  geo.classification as geography_classification,
  hr.credited_technical_minutes,
  hr.credited_career_minutes,
  hr.credited_program_minutes
from public.students s
left join public.course_progress cp
  on cp.user_id = s.user_id and cp.track_code = s.track_code
left join public.m360_course_progress mp
  on mp.user_id = s.user_id
left join public.m360_course_records mr
  on mr.user_id = s.user_id
left join lateral (
  select * from public.enrollment_periods p
  where p.user_id = s.user_id and p.track_code = s.track_code
  order by p.enrolled_at desc limit 1
) ep on true
left join public.program_versions pv on pv.id = ep.program_version_id
left join lateral (
  select g.classification from public.student_geography_classifications g
  where g.user_id = s.user_id order by g.effective_at desc limit 1
) geo on true
left join lateral (
  select a.award_status from public.credential_awards a
  where a.enrollment_period_id = ep.id order by a.awarded_at desc, a.recorded_at desc limit 1
) award on true
left join public.student_hour_reconciliation hr
  on hr.user_id = s.user_id and hr.track_code = s.track_code
where public.is_admin();

-- The annual report's period counts read this view: same rule, no date while
-- hours are owed.
create or replace view public.admin_enrollment_reporting
with (security_invoker = true) as
select
  ep.id as enrollment_period_id,
  s.user_id,
  s.student_id,
  ep.track_code,
  pv.version_code as program_version_code,
  pv.program_name,
  pv.credential_code,
  pv.credential_name,
  pv.reporting_program_code,
  ep.enrolled_at,
  ep.scheduled_start_date,
  ep.scheduled_completion_date,
  ep.withdrawn_at,
  ep.withdrawal_classification,
  geo.classification as geography_classification,
  case when public.override_hours_owed(s.user_id, ep.track_code) then null
       else coalesce(s.completion_date, completed.completed_at) end as completion_date,
  award.awarded_at as credential_awarded_at,
  award.award_status as credential_award_status,
  case when ep.scheduled_completion_date is not null
       then ep.scheduled_completion_date + ((ep.scheduled_completion_date - coalesce(ep.scheduled_start_date, ep.enrolled_at::date)) / 2)
       else null end as completion_150pct_deadline
from public.enrollment_periods ep
join public.students s on s.user_id = ep.user_id
left join public.program_versions pv on pv.id = ep.program_version_id
left join lateral (
  select g.classification from public.student_geography_classifications g
  where g.user_id = ep.user_id and g.effective_at <= coalesce(ep.withdrawn_at, now())
  order by g.effective_at desc limit 1
) geo on true
left join lateral (
  select max(mp.completed_at) as completed_at
  from public.module_progress mp
  where mp.user_id = ep.user_id and mp.track_code = ep.track_code
) completed on true
left join lateral (
  select a.awarded_at, a.award_status from public.credential_awards a
  where a.enrollment_period_id = ep.id
  order by a.awarded_at desc, a.recorded_at desc limit 1
) award on true
where public.is_admin();

-- The archive snapshot does not say "completed" while hours are owed either.
CREATE OR REPLACE FUNCTION public.archive_expired_cohorts()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_cohort            public.cohorts%rowtype;
  v_student           public.students%rowtype;
  v_has_activity      boolean;
  -- Deliberately NOT public.admin_student_progress%rowtype — see the Case A
  -- comment below for why this function computes these fields itself
  -- instead of selecting from that view.
  v_program_slug      text;
  v_modules_total     int;
  v_modules_complete  int;
  v_percent_complete  numeric(5,1);
  v_capstone_score    numeric(5,2);
  v_status            text;
begin
  if not (public.is_admin() or session_user = 'postgres') then
    raise exception 'Administrator role required';
  end if;

  for v_cohort in
    select * from public.cohorts
    where end_date < current_date and archived_at is null
  loop
    begin -- per-cohort guard: one bad cohort can't abort the whole sweep

      for v_student in
        select * from public.students where cohort_id = v_cohort.id
      loop
        begin -- per-student guard: one bad row can't abort the rest of the cohort

          -- "Ever had real activity" per the sprint plan: any row in any of
          -- the three activity tables for this user_id, OR is_enrolled is
          -- currently true, OR enrollment_date was ever stamped (meaning
          -- they were enrolled at some point, even if since withdrawn).
          v_has_activity :=
            v_student.is_enrolled
            or v_student.enrollment_date is not null
            or exists (
                 select 1 from public.module_progress mp
                 where mp.user_id = v_student.user_id
               )
            or exists (
                 select 1 from public.lab_attempts la
                 where la.user_id = v_student.user_id
               )
            or exists (
                 select 1 from public.capstone_submissions cs
                 where cs.user_id = v_student.user_id
               );

          if v_has_activity then
            -- --------------------------------------------------- Case A ---
            -- Snapshot first. This does NOT select from
            -- public.admin_student_progress even though that view already
            -- computes the same fields — that view's own definition ends in
            -- `where public.is_admin()`, a defensive filter that calls
            -- auth.uid() (backed by the request.jwt.claim.sub GUC PostgREST
            -- sets per-request). Under the pg_cron call path there is no
            -- PostgREST request in flight, so auth.uid() is null and that
            -- filter would silently return zero rows — not an error, just an
            -- empty snapshot for every single student, every single day,
            -- forever, since this function's OWN admin gate (is_admin() OR
            -- session_user = 'postgres') already ran above and would never
            -- catch this: it's a second, independent is_admin() check inside
            -- the view, evaluated with the same null auth.uid() either way.
            -- SECURITY DEFINER only changes which role's table privileges
            -- apply (this function's owner, which is why it can read
            -- module_progress/students/etc. despite RLS) — it has no effect
            -- on auth.uid(), so it can't fix this. Instead, this inlines the
            -- exact same course_progress/capstone_scorecard joins and
            -- program_slug/status derivation admin_student_progress itself
            -- uses (20260829110000_enrollment_dates.sql), just without that
            -- extra filter — this function already authorized itself once,
            -- at the top, and doesn't need a second admin check per row.
            select
              case v_student.track_code
                when 'SOCAN' then 'soc-analyst'
                when 'HDESK' then 'it-support'
                when 'AIENG' then 'ai-ml'
                when 'ELECT' then 'electrical'
                else null
              end,
              coalesce(cp.modules_total, 12),
              coalesce(cp.modules_complete, 0),
              coalesce(cp.percent_complete, 0),
              cs.overall_score,
              case
                when coalesce(cp.percent_complete, 0) >= 100
                  and not public.override_hours_owed(v_student.user_id, v_student.track_code) then 'completed'
                when not v_student.is_enrolled and v_student.enrollment_date is not null then 'withdrawn'
                when v_student.is_enrolled then 'active'
                else 'not_yet_started'
              end
            into v_program_slug, v_modules_total, v_modules_complete,
                 v_percent_complete, v_capstone_score, v_status
            from (select 1) as _dummy
            left join public.course_progress cp
              on cp.user_id = v_student.user_id and cp.track_code = v_student.track_code
            left join public.capstone_scorecard cs
              on cs.user_id = v_student.user_id and cs.track_code = v_student.track_code;

            insert into public.cohort_archive_snapshots (
              user_id, student_id, cohort_id, cohort_name, track_code,
              program_slug, modules_total, modules_complete, percent_complete,
              capstone_overall_score, enrollment_date, withdrawal_date,
              status_at_archive, archive_reason
            ) values (
              v_student.user_id, v_student.student_id, v_cohort.id, v_cohort.name,
              v_student.track_code, v_program_slug, v_modules_total,
              v_modules_complete, v_percent_complete,
              v_capstone_score, v_student.enrollment_date,
              v_student.withdrawal_date, v_status, 'cohort_expired'
            );

            -- Close their open enrollment episode for this track, if any.
            -- Deliberately scoped to withdrawn_at is null: an already-closed
            -- episode (e.g. a student who withdrew and was re-enrolled
            -- before the cohort expired) is left exactly as it is — this
            -- migration only ever touches the currently-open episode, never
            -- rewrites history.
            update public.enrollment_periods
            set withdrawn_at = now(),
                withdrawal_classification = 'cohort_expired',
                closed_at = now()
            where user_id = v_student.user_id
              and track_code = v_student.track_code
              and withdrawn_at is null;

            -- Flip the flag and stamp the archival marker. withdrawal_date
            -- is NOT set here on purpose: stamp_enrollment_dates()
            -- (20260829110000_enrollment_dates.sql) is a BEFORE UPDATE
            -- trigger on this same table that stamps it automatically
            -- whenever is_enrolled flips true->false in this same
            -- statement — setting it here too would just be a redundant
            -- write racing a trigger that already owns this column.
            update public.students
            set is_enrolled = false,
                cohort_archived_at = now()
            where student_id = v_student.student_id;

          else
            -- --------------------------------------------------- Case B ---
            -- Never enrolled (enrollment_date is null) AND currently
            -- disenrolled (is_enrolled = false) AND zero rows anywhere in
            -- module_progress/lab_attempts/capstone_submissions: a
            -- placeholder account this cohort's batch-generation created
            -- but that was never actually used. Per the sprint plan's
            -- locked decision, there is no compliance data to protect for
            -- an account like this, so it is deleted outright rather than
            -- archived.
            --
            -- Deleting auth.users cascades to delete this student's
            -- public.students row automatically (`user_id uuid ... not
            -- null unique references auth.users(id) on delete cascade`,
            -- 20260828120000_students_admin.sql) — no separate delete
            -- needed here.
            --
            -- Why this can never hit a restrictive foreign key: every
            -- table that references auth.users(id) with `on delete
            -- restrict` (enrollment_periods, credential_awards,
            -- completion_reporting_snapshots, student_geography_
            -- classifications) only ever gets a row written for a given
            -- user_id via a path that is gated on the exact same
            -- condition this branch already excludes. Concretely:
            -- enrollment_periods rows are created only by
            -- record_enrollment_period_transition() firing on the same
            -- is_enrolled false->true flip that stamp_enrollment_dates()
            -- uses to set enrollment_date in the first place
            -- (20260829125000_enrollment_reporting_history.sql,
            -- 20260829110000_enrollment_dates.sql — both triggers key off
            -- `when (old.is_enrolled is distinct from new.is_enrolled)`).
            -- A student with enrollment_date is null by definition never
            -- took that flip, so no enrollment_periods row — and therefore
            -- no credential_awards or completion_reporting_snapshots row,
            -- since those are only ever written against an
            -- enrollment_periods episode — can exist for them either.
            delete from auth.users where id = v_student.user_id;
          end if;

        exception when others then
          raise warning
            'archive_expired_cohorts: skipped student % (user_id %) in cohort % (%): %',
            v_student.student_id, v_student.user_id, v_cohort.id, v_cohort.name, sqlerrm;
        end;
      end loop;

      update public.cohorts set archived_at = now() where id = v_cohort.id;

    exception when others then
      raise warning
        'archive_expired_cohorts: skipped cohort % (%): %',
        v_cohort.id, v_cohort.name, sqlerrm;
    end;
  end loop;
end;
$function$;

create or replace function public.guard_module_completion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.track_code = 'ADMIN' or public.is_admin() then
    return new;
  end if;

  -- The view reads the stored override, which only admin_set_module_override()
  -- can write; new.admin_override is still false on an upsert's insert pass.
  if not exists (
    select 1 from public.student_verified_module_progress v
    where v.user_id = new.user_id and v.track_code = new.track_code
      and v.module_key = new.module_key and v.complete
  ) then
    raise exception 'Module % cannot be marked complete: its approved lab work does not support it.', new.module_key;
  end if;

  return new;
end;
$$;

drop function if exists public.admin_set_module_override(uuid, text, text, boolean, text);

create or replace function public.admin_set_module_override(
  p_user_id uuid,
  p_track_code text,
  p_module_key text,
  p_override boolean,
  p_note text default null,
  p_add_hours boolean default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_set_at timestamptz;
  v_hours boolean;
  v_on boolean;
  -- Spaces, tabs and line breaks at either end don't count.
  v_reason text := regexp_replace(coalesce(p_note, ''), '^\s+|\s+$', '', 'g');
begin
  if not public.is_admin() then
    raise exception 'Only an admin can set a module completion override.';
  end if;
  if p_override is null then
    raise exception 'Say whether to set or remove the override.';
  end if;
  if length(v_reason) < 10 then
    raise exception 'Give a reason of at least 10 characters.';
  end if;

  select admin_override, admin_override_at, admin_override_hours into v_on, v_set_at, v_hours
  from public.module_progress
  where user_id = p_user_id and track_code = p_track_code and module_key = p_module_key
  for update;
  v_on := coalesce(v_on, false);

  if p_override then
    if p_add_hours is null then
      raise exception 'Choose whether the override adds the module''s hours.';
    end if;
    -- A second admin on a stale page must not restart the override's clock.
    if v_on then
      raise exception 'This module already has an override. Reload the student record.';
    end if;
    insert into public.module_progress (user_id, track_code, module_key, admin_override, admin_override_by, admin_override_at, admin_override_note, admin_override_hours)
    values (p_user_id, p_track_code, p_module_key, true, auth.uid(), now(), null, p_add_hours)
    on conflict (user_id, module_key) do update
      set admin_override = true,
          admin_override_by = excluded.admin_override_by,
          admin_override_at = excluded.admin_override_at,
          admin_override_note = excluded.admin_override_note,
          admin_override_hours = excluded.admin_override_hours;
    insert into public.module_override_events (user_id, track_code, module_key, action, add_hours, reason, admin_user_id)
    values (p_user_id, p_track_code, p_module_key, 'set', p_add_hours, v_reason, auth.uid());
    perform public.sync_verified_module_progress(p_user_id, p_track_code, p_module_key);
    return;
  end if;

  -- Removing: only an override that is on can reopen a module.
  if not v_on then
    return;
  end if;
  update public.module_progress
  set admin_override = false, admin_override_by = null, admin_override_at = null,
      admin_override_note = null, admin_override_hours = false
  where user_id = p_user_id and track_code = p_track_code and module_key = p_module_key;
  insert into public.module_override_events (user_id, track_code, module_key, action, add_hours, reason, admin_user_id)
  values (p_user_id, p_track_code, p_module_key, 'removed', v_hours, v_reason, auth.uid());
  if exists (
    select 1 from public.student_verified_module_progress v
    where v.user_id = p_user_id and v.track_code = p_track_code
      and v.module_key = p_module_key and v.earned
  ) then
    return;
  end if;

  update public.module_progress mp
  set state = case when mp.started_at is not null
          or coalesce(mp.case_state, '{}'::jsonb) <> '{}'::jsonb
          or coalesce(mp.detail, '{}'::jsonb) <> '{}'::jsonb
          or exists (
            select 1 from public.lab_attempts la
            join public.course_module_labs r on r.track_code = la.track_code and r.lab_key = la.lab_key
            where la.user_id = mp.user_id and r.track_code = mp.track_code and r.module_key = mp.module_key)
        then 'in_progress'::public.progress_state else 'not_started'::public.progress_state end,
      percent = 0,
      completed_at = null
  where mp.user_id = p_user_id and mp.track_code = p_track_code and mp.module_key = p_module_key
    and mp.state = 'complete';

  delete from public.student_course_hour_awards
  where user_id = p_user_id and track_code = p_track_code and course_key = p_module_key
    -- Hours awarded before the override were not earned from it: keep them.
    and awarded_at >= coalesce(v_set_at, '-infinity');

  update public.students set completion_date = null
  where user_id = p_user_id and track_code = p_track_code;
end;
$$;

revoke all on function public.admin_set_module_override(uuid, text, text, boolean, text, boolean) from public, anon, authenticated;
grant execute on function public.admin_set_module_override(uuid, text, text, boolean, text, boolean) to authenticated;
