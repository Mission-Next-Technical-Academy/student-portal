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
--
-- Rollback: re-run guard_module_completion() from 20260901103000, the view from
-- 20261030221555 (drop view first), award_fixed_module_credit() from
-- 20260928120000 and admin_set_module_override() from 20260923100000 after
-- dropping the 6-argument version; then drop module_progress.admin_override_hours.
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
  p_add_hours boolean default true
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_set_at timestamptz;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can set a module completion override.';
  end if;

  if p_override then
    insert into public.module_progress (user_id, track_code, module_key, admin_override, admin_override_by, admin_override_at, admin_override_note, admin_override_hours)
    values (p_user_id, p_track_code, p_module_key, true, auth.uid(), now(), p_note, coalesce(p_add_hours, true))
    on conflict (user_id, module_key) do update
      set admin_override = true,
          admin_override_by = excluded.admin_override_by,
          admin_override_at = excluded.admin_override_at,
          admin_override_note = excluded.admin_override_note,
          admin_override_hours = excluded.admin_override_hours;
    perform public.sync_verified_module_progress(p_user_id, p_track_code, p_module_key);
    return;
  end if;

  -- Removing: only an override that is on can reopen a module.
  select admin_override_at into v_set_at from public.module_progress
  where user_id = p_user_id and track_code = p_track_code and module_key = p_module_key and admin_override;
  update public.module_progress
  set admin_override = false, admin_override_by = null, admin_override_at = null,
      admin_override_note = null, admin_override_hours = false
  where user_id = p_user_id and track_code = p_track_code and module_key = p_module_key
    and admin_override;
  if not found or exists (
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
