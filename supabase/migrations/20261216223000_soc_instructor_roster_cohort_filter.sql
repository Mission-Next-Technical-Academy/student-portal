-- Let SOC Analyst course instructors filter their own course roster by cohort.
-- Cohorts can span tracks, so reveal only cohort rows that contain SOCAN
-- learners, and expose cohort metadata through the existing assignment-scoped
-- faculty roster view. No cohort membership or student rows are exposed here.

create policy cohorts_assigned_soc_instructor_read on public.cohorts
  for select to authenticated
  using (
    public.can_manage_course_messages('SOCAN')
    and exists (
      select 1
      from public.students s
      where s.cohort_id = cohorts.id
        and s.track_code = 'SOCAN'
        and s.is_instructor = false
    )
  );

comment on policy cohorts_assigned_soc_instructor_read on public.cohorts is
  'SOC Analyst instructors may read metadata only for cohorts containing SOCAN learners; student rows remain limited by faculty_course_student_progress.';

create or replace view public.faculty_course_student_progress
with (security_invoker = true) as
select
  s.student_id,
  s.user_id,
  s.track_code,
  s.is_enrolled,
  coalesce(mp.modules_complete, 0)::int as technical_completed,
  12::int as technical_required,
  round(coalesce(mp.modules_complete, 0) * 100.0 / 12.0, 1) as technical_percent,
  coalesce(mp.modules_in_progress, 0)::int as technical_in_progress,
  mp.last_active as technical_last_active,
  coalesce(la.lab_attempts_count, 0)::int as lab_attempts_count,
  coalesce(cs.capstone_submissions_count, 0)::int as capstone_submissions_count,
  s.cohort_id,
  c.name as cohort_name,
  c.start_date as cohort_start_date,
  c.end_date as cohort_end_date
from public.students s
left join lateral (
  select
    count(*) filter (where p.state = 'complete') as modules_complete,
    count(*) filter (where p.state = 'in_progress') as modules_in_progress,
    max(p.updated_at) as last_active
  from public.module_progress p
  where p.user_id = s.user_id and p.track_code = s.track_code
) mp on true
left join lateral (
  select count(*) as lab_attempts_count
  from public.lab_attempts a
  where a.user_id = s.user_id and a.track_code = s.track_code
) la on true
left join lateral (
  select count(*) as capstone_submissions_count
  from public.capstone_submissions cs
  where cs.user_id = s.user_id and cs.track_code = s.track_code
) cs on true
left join public.cohorts c on c.id = s.cohort_id
where s.is_instructor = false
  and public.can_manage_course_messages(s.track_code);

comment on view public.faculty_course_student_progress is
  'Course-scoped instructor roster/progress projection. SOC Analyst rows also include metadata for filtering by cohort. Use this view, never the admin_student_program_progress view, for a dedicated instructor dashboard.';

grant select on public.faculty_course_student_progress to authenticated;
