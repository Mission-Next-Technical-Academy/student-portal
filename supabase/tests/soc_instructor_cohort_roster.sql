-- Regression test for 20261216223000_soc_instructor_roster_cohort_filter.sql.
-- SOC instructors may see metadata for cohorts that contain SOCAN learners,
-- and only their course-scoped roster rows. Other-course-only cohort metadata
-- stays hidden. Rolls everything back.
--
-- Run against the local stack: bin/db-security-check.sh

\set ON_ERROR_STOP on
\o /dev/null
begin;
insert into auth.users (id, instance_id, aud, role, email) values
  ('d3000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','cohort-admin@test.local'),
  ('d3000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','cohort-socinst@test.local'),
  ('d3000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','cohort-hdinst@test.local'),
  ('d3000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000000','authenticated','authenticated','cohort-socstudent@test.local'),
  ('d3000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-000000000000','authenticated','authenticated','cohort-hdstudent@test.local');
insert into public.students (student_id, user_id, track_code, is_enrolled, is_admin, is_instructor) values
  ('9900000101-ADMIN', 'd3000000-0000-0000-0000-000000000001', 'ADMIN', true, true, false),
  ('9900000102-SOCANINST', 'd3000000-0000-0000-0000-000000000002', 'SOCANINST', true, false, true),
  ('9900000103-HDINST', 'd3000000-0000-0000-0000-000000000003', 'HDINST', true, false, true),
  ('9900000104-SOCAN', 'd3000000-0000-0000-0000-000000000004', 'SOCAN', true, false, false),
  ('9900000105-HDESK', 'd3000000-0000-0000-0000-000000000005', 'HDESK', true, false, false);
insert into public.faculty_course_assignments (user_id, track_code, active) values
  ('d3000000-0000-0000-0000-000000000002', 'SOCAN', true),
  ('d3000000-0000-0000-0000-000000000003', 'HDESK', true);
insert into public.cohorts (id, name, start_date, end_date) values
  ('d3000000-0000-0000-0000-000000000101', 'SOC Fall', '2026-09-01', '2026-12-31'),
  ('d3000000-0000-0000-0000-000000000102', 'Help Desk Fall', '2026-09-01', '2026-12-31');
update public.students set cohort_id = 'd3000000-0000-0000-0000-000000000101' where user_id = 'd3000000-0000-0000-0000-000000000004';
update public.students set cohort_id = 'd3000000-0000-0000-0000-000000000102' where user_id = 'd3000000-0000-0000-0000-000000000005';

create function pg_temp.check(p_ok boolean, p_label text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_label; end if;
  raise notice 'ok   %', p_label;
end $$;
create function pg_temp.as_user(p_user text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
end $$;

select pg_temp.as_user('d3000000-0000-0000-0000-000000000001');
set local role authenticated;
select pg_temp.check((select count(*) = 2 from public.cohorts where id in ('d3000000-0000-0000-0000-000000000101', 'd3000000-0000-0000-0000-000000000102')), 'admins retain access to all cohort metadata');
reset role;

select pg_temp.as_user('d3000000-0000-0000-0000-000000000002');
set local role authenticated;
select pg_temp.check((select count(*) = 1 from public.cohorts where id = 'd3000000-0000-0000-0000-000000000101'), 'SOCAN instructor sees cohort metadata for SOCAN learners');
select pg_temp.check((select count(*) = 1 and bool_and(cohort_name = 'SOC Fall') from public.faculty_course_student_progress), 'SOCAN roster carries its cohort label');
select pg_temp.check((select count(*) = 0 from public.students where track_code = 'HDESK'), 'SOCAN instructor cannot read Help Desk learner rows');
reset role;

select pg_temp.as_user('d3000000-0000-0000-0000-000000000003');
set local role authenticated;
select pg_temp.check((select count(*) = 0 from public.cohorts), 'Help Desk instructor cannot read SOCAN cohort metadata');
select pg_temp.check((select count(*) = 1 and bool_and(track_code = 'HDESK' and cohort_name is null) from public.faculty_course_student_progress), 'other instructor roster remains course-scoped and receives no SOC-only cohort labels');
reset role;
rollback;
