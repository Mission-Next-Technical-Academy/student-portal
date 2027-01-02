-- Draft evidence files (portal/it-support-shared.js, itswUploadEvidence): a
-- Help Desk screenshot is uploaded to 'lab-evidence' when it is picked, into
-- <track>/<user>/<module>/<lab>/<draft id>/, and Submit inserts the attempt
-- with that draft id. No policy changed for this; the test pins what the
-- existing ones (20261015120000_lab_evidence_storage.sql and
-- 20261110120000_test_account_progress_reset.sql) already allow:
--   before Submit  the student adds, reads and deletes their own draft (a
--                  replacement is delete, then add); nobody can change it;
--                  another student, the instructor and an admin read nothing
--                  (an admin may read a flagged TEST account's, to reset it).
--   after Submit   the instructor and an admin can read it, and the student
--                  can no longer add, replace or delete it.
-- Rolls everything back.
--
-- Run against the local stack:  bin/db-security-check.sh
-- Any failed expectation raises and the script exits non-zero.

\set ON_ERROR_STOP on
\o /dev/null
begin;

insert into auth.users (id, instance_id, aud, role, email) values
  ('c0000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','draft-student@test.local'),
  ('c0000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','draft-other@test.local'),
  ('c0000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','draft-instructor@test.local'),
  ('c0000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000000','authenticated','authenticated','draft-admin@test.local'),
  ('c0000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-000000000000','authenticated','authenticated','draft-testacct@test.local');
insert into public.students (student_id, user_id, track_code, is_enrolled, is_admin, is_instructor) values
  ('9900000041-HDESK',  'c0000000-0000-0000-0000-000000000001', 'HDESK',  true, false, false),
  ('9900000042-HDESK',  'c0000000-0000-0000-0000-000000000002', 'HDESK',  true, false, false),
  ('9900000043-HDINST', 'c0000000-0000-0000-0000-000000000003', 'HDINST', true, false, true),
  ('9900000044-ADMIN',  'c0000000-0000-0000-0000-000000000004', 'ADMIN',  true, true,  false),
  ('9900000045-HDESK',  'c0000000-0000-0000-0000-000000000005', 'HDESK',  true, false, false);
insert into public.faculty_course_assignments (user_id, track_code) values
  ('c0000000-0000-0000-0000-000000000003', 'HDESK');
insert into public.site_sessions (user_id, auth_session_id)
  select ('c0000000-0000-0000-0000-00000000000' || n)::uuid, ('e3000000-0000-0000-0000-00000000000' || n)::uuid
  from generate_series(1, 5) n;

create function pg_temp.check(p_ok boolean, p_label text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_label; end if;
  raise notice 'ok   %', p_label;
end $$;
create function pg_temp.expect_error(p_sql text, p_label text) returns void language plpgsql as $$
declare v_failed boolean := false;
begin
  begin execute p_sql; exception when others then v_failed := true; end;
  if not v_failed then raise exception 'FAIL %: statement succeeded', p_label; end if;
  raise notice 'ok   %', p_label;
end $$;
-- The real API role and JWT claims, so row-level security applies.
create function pg_temp.act_as(p_user int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', 'c0000000-0000-0000-0000-00000000000' || p_user, 'role', 'authenticated', 'session_id', 'e3000000-0000-0000-0000-00000000000' || p_user)::text, true);
  execute 'set local role authenticated';
end $$;
create function pg_temp.act_clear() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end $$;
-- The object's full name for a student's draft file.
create function pg_temp.draft(p_user int, p_file text) returns text language sql as $$
  select 'HDESK/c0000000-0000-0000-0000-00000000000' || p_user || '/its-02/lab-its-02-vm-build/b' || p_user || '000000-0000-4000-8000-000000000001/' || p_file;
$$;
-- What the current role can see, delete and change, as the Storage API would
-- (its deletes set storage.allow_delete_query; RLS still decides the rows).
create function pg_temp.visible(p_name text) returns integer language sql as $$
  select count(*)::int from storage.objects where bucket_id = 'lab-evidence' and name = p_name;
$$;
create function pg_temp.remove(p_name text) returns integer language plpgsql as $$
declare v integer;
begin
  perform set_config('storage.allow_delete_query', 'true', true);
  delete from storage.objects where bucket_id = 'lab-evidence' and name = p_name;
  get diagnostics v = row_count;
  return v;
end $$;
create function pg_temp.change(p_name text) returns integer language plpgsql as $$
declare v integer;
begin
  update storage.objects set metadata = '{"changed": true}'::jsonb where bucket_id = 'lab-evidence' and name = p_name;
  get diagnostics v = row_count;
  return v;
exception when others then
  return 0;
end $$;
grant execute on all functions in schema pg_temp to authenticated;

-- The admin flags account 5 as a test account (the only way the flag is set).
select pg_temp.act_as(4);
select public.admin_set_test_account('9900000045-HDESK', true);
select pg_temp.act_clear();

-- ------------------------------------------------------------ before Submit
select pg_temp.act_as(1);
insert into storage.objects (bucket_id, name) values ('lab-evidence', pg_temp.draft(1, 'evDesktop.png'));
select pg_temp.check(pg_temp.visible(pg_temp.draft(1, 'evDesktop.png')) = 1, 'a student adds and reads their own draft file');
select pg_temp.check(pg_temp.change(pg_temp.draft(1, 'evDesktop.png')) = 0, 'the student cannot change a stored draft file');
select pg_temp.expect_error(
  format($$insert into storage.objects (bucket_id, name) values ('lab-evidence', %L)$$, replace(pg_temp.draft(2, 'evDesktop.png'), 'b2000000', 'b1000000')),
  'a student cannot add a file to another student''s folder');
-- Replace is delete, then add.
select pg_temp.check(pg_temp.remove(pg_temp.draft(1, 'evDesktop.png')) = 1, 'the student deletes their own draft file');
insert into storage.objects (bucket_id, name) values
  ('lab-evidence', pg_temp.draft(1, 'evDesktop.png')),
  ('lab-evidence', pg_temp.draft(1, 'evVmSettings.jpg'));
select pg_temp.check(pg_temp.visible(pg_temp.draft(1, 'evDesktop.png')) = 1, 'and adds the replacement');
select pg_temp.act_clear();

select pg_temp.act_as(5);
insert into storage.objects (bucket_id, name) values ('lab-evidence', pg_temp.draft(5, 'evDesktop.png'));
select pg_temp.act_clear();

select pg_temp.act_as(2);
select pg_temp.check(pg_temp.visible(pg_temp.draft(1, 'evDesktop.png')) = 0, 'another student cannot read the draft');
select pg_temp.check(pg_temp.remove(pg_temp.draft(1, 'evDesktop.png')) = 0, 'another student cannot delete the draft');
select pg_temp.check(pg_temp.change(pg_temp.draft(1, 'evDesktop.png')) = 0, 'another student cannot change the draft');
select pg_temp.act_clear();

select pg_temp.act_as(3);
select pg_temp.check(pg_temp.visible(pg_temp.draft(1, 'evDesktop.png')) = 0, 'the course instructor cannot read a draft before Submit');
select pg_temp.check(pg_temp.visible(pg_temp.draft(5, 'evDesktop.png')) = 0, 'nor a test account''s draft');
select pg_temp.act_clear();

select pg_temp.act_as(4);
select pg_temp.check(pg_temp.visible(pg_temp.draft(1, 'evDesktop.png')) = 0, 'an admin cannot read a real student''s draft before Submit');
select pg_temp.check(pg_temp.remove(pg_temp.draft(1, 'evDesktop.png')) = 0, 'an admin cannot delete a real student''s draft');
select pg_temp.check(pg_temp.visible(pg_temp.draft(5, 'evDesktop.png')) = 1, 'an admin can read a flagged test account''s draft (to reset it)');
select pg_temp.act_clear();

-- ------------------------------------------------------------ Submit
-- The attempt takes the draft folder's id, as itsSubmitLabAttempt sends it.
select pg_temp.act_as(1);
insert into public.lab_attempts (id, user_id, lab_key, track_code, state, score, result, completed_at)
values ('b1000000-0000-4000-8000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'lab-its-02-vm-build', 'HDESK', 'complete', 100, '{"evidence": 2}'::jsonb, now());

-- ------------------------------------------------------------ after Submit
select pg_temp.check(pg_temp.visible(pg_temp.draft(1, 'evDesktop.png')) = 1, 'the student still reads their submitted file');
select pg_temp.check(pg_temp.remove(pg_temp.draft(1, 'evDesktop.png')) = 0, 'the student cannot delete a file after Submit');
select pg_temp.check(pg_temp.change(pg_temp.draft(1, 'evDesktop.png')) = 0, 'the student cannot change a file after Submit');
select pg_temp.expect_error(
  format($$insert into storage.objects (bucket_id, name) values ('lab-evidence', %L)$$, pg_temp.draft(1, 'extra.png')),
  'the student cannot add a file to the folder after Submit');
select pg_temp.act_clear();

select pg_temp.act_as(3);
select pg_temp.check(pg_temp.visible(pg_temp.draft(1, 'evDesktop.png')) = 1 and pg_temp.visible(pg_temp.draft(1, 'evVmSettings.jpg')) = 1,
  'the course instructor reads the files once the attempt exists');
select pg_temp.check(pg_temp.remove(pg_temp.draft(1, 'evDesktop.png')) = 0 and pg_temp.change(pg_temp.draft(1, 'evDesktop.png')) = 0,
  'the instructor cannot delete or change them');
select pg_temp.act_clear();

select pg_temp.act_as(4);
select pg_temp.check(pg_temp.visible(pg_temp.draft(1, 'evDesktop.png')) = 1, 'an admin reads the files once the attempt exists');
select pg_temp.check(pg_temp.remove(pg_temp.draft(1, 'evDesktop.png')) = 0 and pg_temp.change(pg_temp.draft(1, 'evDesktop.png')) = 0,
  'an admin cannot delete or change a real student''s submitted files');
select pg_temp.act_clear();

select pg_temp.act_as(2);
select pg_temp.check(pg_temp.visible(pg_temp.draft(1, 'evDesktop.png')) = 0, 'another student still cannot read them');
select pg_temp.act_clear();

\o
\echo 'lab_evidence_draft_files: all checks passed'
rollback;
