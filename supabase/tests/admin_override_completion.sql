-- Admin override fixes (*_admin_override_fixes.sql), Help Desk and SOC.
-- Rolls everything back.
--
--   - a student with overridden modules, now or removed earlier, can still
--     submit a lab, and the instructor can still approve one;
--   - removing an override reopens a module with no approved work and deletes
--     its hours; a module with approved work stays complete and keeps them;
--   - an override without hours adds none until the work is approved;
--   - a student still cannot mark a module complete without approved work.
--
-- Run against the local stack:  bin/db-security-check.sh

\set ON_ERROR_STOP on
\o /dev/null
begin;

create function pg_temp.check(p_ok boolean, p_label text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_label; end if;
  raise notice 'ok   %', p_label;
end $$;
create function pg_temp.uid(p_n int) returns uuid language sql as $$
  select ('d7000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid;
$$;
create function pg_temp.act_as(p_n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.uid(p_n), 'role', 'authenticated', 'session_id', 'e7000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::text, true);
  execute 'set local role authenticated';
end $$;
create function pg_temp.act_clear() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end $$;
grant execute on all functions in schema pg_temp to authenticated;

-- 1 HDESK student, 2 SOC student, 3 admin, 4 HDESK instructor, 5 SOC instructor.
insert into auth.users (id, instance_id, aud, role, email)
  select pg_temp.uid(n), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'override-' || n || '@test.local'
  from generate_series(1, 5) n;
insert into public.students (student_id, user_id, track_code, is_enrolled, is_admin, is_instructor) values
  ('9900700001-HDESK', pg_temp.uid(1), 'HDESK', true, false, false),
  ('9900700002-SOCAN', pg_temp.uid(2), 'SOCAN', true, false, false),
  ('9900700003-ADMIN', pg_temp.uid(3), 'ADMIN', true, true, false),
  ('9900700004-HDINST', pg_temp.uid(4), 'HDINST', true, false, true),
  ('9900700005-SOCANINST', pg_temp.uid(5), 'SOCANINST', true, false, true);
insert into public.faculty_course_assignments (user_id, track_code) values
  (pg_temp.uid(4), 'HDESK'), (pg_temp.uid(5), 'SOCAN');
insert into public.site_sessions (user_id, auth_session_id)
  select pg_temp.uid(n), ('e7000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid from generate_series(1, 5) n;
-- Versioned hours need an enrollment episode.
insert into public.enrollment_periods (user_id, track_code, enrolled_at, program_version_id)
  select s.user_id, s.track_code, now(), (select id from public.program_versions v where v.track_code = s.track_code limit 1)
  from public.students s
  where s.user_id in (pg_temp.uid(1), pg_temp.uid(2))
    and not exists (select 1 from public.enrollment_periods e where e.user_id = s.user_id);

create function pg_temp.state_of(p_n int, p_module text) returns text language sql as $$
  select coalesce((select state::text from public.module_progress where user_id = pg_temp.uid(p_n) and module_key = p_module), 'none');
$$;
create function pg_temp.awards(p_n int, p_module text) returns bigint language sql as $$
  select count(*) from public.student_course_hour_awards where user_id = pg_temp.uid(p_n) and course_key = p_module;
$$;
create function pg_temp.override(p_n int, p_track text, p_module text, p_on boolean, p_hours boolean default true) returns void language plpgsql as $$
begin
  perform pg_temp.act_as(3);
  perform public.admin_set_module_override(pg_temp.uid(p_n), p_track, p_module, p_on, null, p_hours);
  perform pg_temp.act_clear();
end $$;
-- The student submits every gating lab of a module (inserted with no signed-in
-- user, so the Help Desk lab-order gates stay out of the way).
create function pg_temp.submit(p_n int, p_track text, p_module text) returns void language sql as $$
  insert into public.lab_attempts (user_id, track_code, lab_key, state, result, started_at, completed_at)
  select pg_temp.uid(p_n), p_track, lab_key, 'complete', '{"case_record":{}}'::jsonb, now(), now()
  from public.course_module_labs where track_code = p_track and module_key = p_module and gates_completion;
$$;
-- The course instructor approves them, as the grading screens do.
create function pg_temp.approve(p_n int, p_instructor int, p_module text) returns void language plpgsql as $$
declare a record;
begin
  for a in select la.id, r.requires_official_score as official
    from public.lab_attempts la join public.course_module_labs r on r.track_code = la.track_code and r.lab_key = la.lab_key
    where la.user_id = pg_temp.uid(p_n) and r.module_key = p_module
  loop
    perform pg_temp.act_as(p_instructor);
    if a.official then
      perform public.record_lab_grade(a.id, 'approved', '[{"id":"all","points":100,"earned":85,"justification":"Synthetic."}]'::jsonb);
    else
      update public.lab_attempts set reviewed_at = now(), reviewed_by = auth.uid(), redo_requested = false where id = a.id;
    end if;
    perform pg_temp.act_clear();
  end loop;
end $$;

create function pg_temp.run(p_n int, p_instructor int, p_track text, m1 text, m2 text, m3 text) returns void language plpgsql as $$
declare v_lab text; v_refused boolean;
begin
  -- Override two modules, one with hours and one without.
  perform pg_temp.override(p_n, p_track, m1, true, true);
  perform pg_temp.override(p_n, p_track, m2, true, false);
  perform pg_temp.check(pg_temp.state_of(p_n, m1) = 'complete' and pg_temp.state_of(p_n, m2) = 'complete', p_track || ': override completes the module');
  perform pg_temp.check(pg_temp.awards(p_n, m1) = 1, p_track || ': override with hours adds them');
  perform pg_temp.check(pg_temp.awards(p_n, m2) = 0, p_track || ': override without hours adds none');

  -- The student submits a lab of an overridden module (their own write).
  select lab_key into v_lab from public.course_module_labs where track_code = p_track and module_key = m1 and gates_completion limit 1;
  perform pg_temp.act_as(p_n);
  insert into public.lab_attempts (user_id, track_code, lab_key, state, result, started_at, completed_at)
    values (auth.uid(), p_track, v_lab, 'complete', '{"case_record":{}}'::jsonb, now(), now());
  perform pg_temp.act_clear();
  raise notice 'ok   %: submits with overrides on', p_track;

  -- The work of m2 is approved while it is overridden: the hours arrive.
  perform pg_temp.submit(p_n, p_track, m2);
  perform pg_temp.approve(p_n, p_instructor, m2);
  perform pg_temp.check(pg_temp.awards(p_n, m2) = 1, p_track || ': approved work adds the hours');

  -- Remove both. m1 has no approved work; m2 does.
  update public.students set completion_date = now() where user_id = pg_temp.uid(p_n);
  perform pg_temp.override(p_n, p_track, m2, false);
  perform pg_temp.check(pg_temp.state_of(p_n, m2) = 'complete' and pg_temp.awards(p_n, m2) = 1, p_track || ': approved work stays complete with its hours');
  perform pg_temp.check((select completion_date is not null from public.students where user_id = pg_temp.uid(p_n)), p_track || ': nothing reopened, completion date kept');
  perform pg_temp.override(p_n, p_track, m1, false);
  perform pg_temp.check(pg_temp.state_of(p_n, m1) = 'in_progress', p_track || ': no approved work reopens');
  perform pg_temp.check(pg_temp.awards(p_n, m1) = 0, p_track || ': its hours are removed');
  perform pg_temp.check((select completion_date is null from public.students where user_id = pg_temp.uid(p_n)), p_track || ': completion date cleared');

  -- Hours the student held before an override survive its removal.
  insert into public.student_course_hour_awards (user_id, track_code, course_key, course_title_snapshot, credit_minutes, classification, curriculum_revision, awarded_at)
    select pg_temp.uid(p_n), p_track, m1, 'Earlier award', 60, 'technical', 'earlier', now() - interval '30 days';
  perform pg_temp.override(p_n, p_track, m1, true, true);
  perform pg_temp.override(p_n, p_track, m1, false);
  perform pg_temp.check(pg_temp.awards(p_n, m1) = 1, p_track || ': hours from before the override are kept');

  -- An override removed before this fix: complete, override off, no work.
  alter table public.module_progress disable trigger module_progress_guard_completion;
  insert into public.module_progress (user_id, track_code, module_key, state, percent, completed_at)
    select pg_temp.uid(p_n), p_track, 'old-' || p_track || '-' || n, 'complete', 100, now() from generate_series(1, 5) n;
  alter table public.module_progress enable trigger module_progress_guard_completion;
  -- A submission on a currently overridden module, by the student.
  perform pg_temp.override(p_n, p_track, m3, true, false);
  select lab_key into v_lab from public.course_module_labs where track_code = p_track and module_key = m3 and gates_completion limit 1;
  perform pg_temp.act_as(p_n);
  insert into public.lab_attempts (user_id, track_code, lab_key, state, result, started_at, completed_at)
    values (auth.uid(), p_track, v_lab, 'complete', '{"case_record":{}}'::jsonb, now(), now());
  perform pg_temp.act_clear();
  raise notice 'ok   %: submits with removed and current overrides', p_track;
  delete from public.lab_attempts where user_id = pg_temp.uid(p_n) and lab_key = v_lab;
  perform pg_temp.override(p_n, p_track, m3, false);
  perform pg_temp.submit(p_n, p_track, m3);
  perform pg_temp.approve(p_n, p_instructor, m3);
  perform pg_temp.check(pg_temp.state_of(p_n, m3) = 'complete', p_track || ': approval works after removed overrides');

  -- Forgery: a student writes 'complete' for a module with no approved work.
  perform pg_temp.act_as(p_n);
  v_refused := false;
  begin
    update public.module_progress set state = 'complete', percent = 100, completed_at = now() where user_id = auth.uid() and module_key = m1;
  exception when others then v_refused := true;
  end;
  perform pg_temp.act_clear();
  perform pg_temp.check(v_refused and pg_temp.state_of(p_n, m1) = 'in_progress', p_track || ': student cannot complete without the work');
end $$;

-- The last module is completed without hours: no completion date or report
-- until its work is approved, then both carry the full hours.
insert into auth.users (id, instance_id, aud, role, email)
  select pg_temp.uid(n), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'override-' || n || '@test.local'
  from generate_series(6, 7) n;
insert into public.students (student_id, user_id, track_code, is_enrolled, is_admin, is_instructor) values
  ('9900700006-HDESK', pg_temp.uid(6), 'HDESK', true, false, false),
  ('9900700007-SOCAN', pg_temp.uid(7), 'SOCAN', true, false, false);
insert into public.enrollment_periods (user_id, track_code, enrolled_at, program_version_id)
  select s.user_id, s.track_code, now(), (select id from public.program_versions v where v.track_code = s.track_code limit 1)
  from public.students s
  where s.user_id in (pg_temp.uid(6), pg_temp.uid(7))
    and not exists (select 1 from public.enrollment_periods e where e.user_id = s.user_id);

create function pg_temp.last_without_hours(p_n int, p_instructor int, p_track text, p_last text) returns void language plpgsql as $$
declare m text;
begin
  for m in select distinct module_key from public.course_module_labs where track_code = p_track and module_key <> p_last loop
    perform pg_temp.override(p_n, p_track, m, true, true);
  end loop;
  perform pg_temp.override(p_n, p_track, p_last, true, false);
  perform pg_temp.check((select count(*) = 12 from public.module_progress where user_id = pg_temp.uid(p_n) and state = 'complete'), p_track || ': all 12 complete');
  perform pg_temp.check((select completion_date is null from public.students where user_id = pg_temp.uid(p_n))
    and not exists (select 1 from public.completion_reporting_snapshots where user_id = pg_temp.uid(p_n)), p_track || ': hours owed, no completion date or report');
  perform pg_temp.submit(p_n, p_track, p_last);
  perform pg_temp.approve(p_n, p_instructor, p_last);
  perform pg_temp.check((select completion_date is not null from public.students where user_id = pg_temp.uid(p_n)), p_track || ': approval sets the completion date');
  perform pg_temp.check((select s.credited_program_minutes = (select sum(a.credit_minutes) from public.student_course_hour_awards a where a.user_id = s.user_id)
      and pg_temp.awards(p_n, p_last) = 1
    from public.completion_reporting_snapshots s where s.user_id = pg_temp.uid(p_n)), p_track || ': the report has the full hours');
end $$;

select pg_temp.last_without_hours(6, 4, 'HDESK', 'its-05');
select pg_temp.last_without_hours(7, 5, 'SOCAN', 'soc-04');

select pg_temp.run(1, 4, 'HDESK', 'its-02', 'its-03', 'its-05');
select pg_temp.run(2, 5, 'SOCAN', 'soc-02', 'soc-03', 'soc-04');

rollback;
