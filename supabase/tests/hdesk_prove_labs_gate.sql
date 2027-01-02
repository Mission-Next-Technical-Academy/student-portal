-- Help Desk Prove It lock (20261227182503_hdesk_prove_labs_gate.sql): a student's
-- Prove It for Modules 1 to 11 is refused until that module's practice labs are
-- submitted. Neutral values only: no answer key. Rolls everything back.
--
-- Run against the local stack:  bin/db-security-check.sh

\set ON_ERROR_STOP on
\o /dev/null
begin;

-- 1 no labs, 2 works through Module 4, 3 override, 4 resubmits, 5 Help Desk
-- instructor, 6 admin, 7 SOC student.
insert into auth.users (id, instance_id, aud, role, email)
  select ('c3000000-0000-0000-0000-00000000000' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'provelock-' || n || '@test.local'
  from generate_series(1, 7) n;
insert into public.students (student_id, user_id, track_code, is_enrolled, is_admin, is_instructor)
  select '9900300' || lpad(n::text, 3, '0') || '-HDESK', ('c3000000-0000-0000-0000-00000000000' || n)::uuid, 'HDESK', true, false, false
  from generate_series(1, 4) n;
insert into public.students (student_id, user_id, track_code, is_enrolled, is_admin, is_instructor) values
  ('9900300005-HDINST', 'c3000000-0000-0000-0000-000000000005', 'HDINST', true, false, true),
  ('9900300006-ADMIN', 'c3000000-0000-0000-0000-000000000006', 'ADMIN', true, true, false),
  ('9900300007-SOCAN', 'c3000000-0000-0000-0000-000000000007', 'SOCAN', true, false, false);
insert into public.faculty_course_assignments (user_id, track_code) values
  ('c3000000-0000-0000-0000-000000000005', 'HDESK');
insert into public.site_sessions (user_id, auth_session_id)
  select ('c3000000-0000-0000-0000-00000000000' || n)::uuid, ('e3000000-0000-0000-0000-00000000000' || n)::uuid
  from generate_series(1, 7) n;

create function pg_temp.uid(p_n int) returns uuid language sql as $$
  select ('c3000000-0000-0000-0000-00000000000' || p_n)::uuid;
$$;
create function pg_temp.check(p_ok boolean, p_label text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_label; end if;
  raise notice 'ok   %', p_label;
end $$;
-- One attempt, written by whoever is acting, as the portal saves a Prove It:
-- state 'complete', no score.
create function pg_temp.send(p_n int, p_lab text, p_track text default 'HDESK') returns void language plpgsql as $$
begin
  insert into public.lab_attempts (user_id, track_code, lab_key, state, result, started_at, completed_at)
    values (pg_temp.uid(p_n), p_track, p_lab, 'complete', '{}'::jsonb, now(), now());
end $$;
-- The refusal's hint and message, or 'saved'.
create function pg_temp.answer(p_n int, p_lab text) returns text language plpgsql as $$
declare v_hint text; v_message text;
begin
  perform pg_temp.send(p_n, p_lab);
  return 'saved';
exception when others then
  get stacked diagnostics v_message = message_text, v_hint = pg_exception_hint;
  return coalesce(v_hint, '') || ' | ' || v_message;
end $$;
create function pg_temp.act_as(p_n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', 'c3000000-0000-0000-0000-00000000000' || p_n, 'role', 'authenticated', 'session_id', 'e3000000-0000-0000-0000-00000000000' || p_n)::text, true);
  execute 'set local role authenticated';
end $$;
create function pg_temp.act_clear() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end $$;
grant execute on all functions in schema pg_temp to authenticated, anon;

-- ------------------------------------------------------------ no labs, one left, all
select pg_temp.act_as(1);
select pg_temp.check(pg_temp.answer(1, 'lab-its-10-prove-it') = 'prove_labs_left | Finish these labs to unlock your Prove It: Guided lab; Practice tickets.', 'no labs: refused, both named');
select pg_temp.check((select bool_and(pg_temp.answer(1, i.item_key) like 'prove_labs_left |%') and count(*) = 11
  from public.hdesk_capstone_gate_items i where i.kind = 'prove'), 'every Prove It of Modules 1 to 11 is locked');
select pg_temp.send(1, 'lab-its-10-priority-queue');
-- A lab started and not submitted does not count.
insert into public.lab_attempts (user_id, track_code, lab_key, state) values (pg_temp.uid(1), 'HDESK', 'lab-its-10-practice-tickets', 'in_progress');
select pg_temp.check(pg_temp.answer(1, 'lab-its-10-prove-it') = 'prove_labs_left | Finish these labs to unlock your Prove It: Practice tickets.', 'one lab left: refused, that one named');
select pg_temp.send(1, 'lab-its-10-practice-tickets');
select pg_temp.check(pg_temp.answer(1, 'lab-its-10-prove-it') = 'saved', 'all labs: accepted');
-- Another student's id is refused by row-level security and names no labs.
select pg_temp.check(pg_temp.answer(2, 'lab-its-10-prove-it') like '% | new row violates row-level security%', 'another user''s id: refused without their labs');
select pg_temp.act_clear();

-- Another student's labs and Prove It do not open it, and a Prove It that was
-- started but never submitted is not a resubmission.
insert into public.lab_attempts (user_id, track_code, lab_key, state) values (pg_temp.uid(2), 'HDESK', 'lab-its-05-prove-it', 'in_progress');
select pg_temp.act_as(2);
select pg_temp.check(pg_temp.answer(2, 'lab-its-10-prove-it') like 'prove_labs_left |%', 'another student''s labs do not count');
select pg_temp.check(pg_temp.answer(2, 'lab-its-05-prove-it') like 'prove_labs_left |%', 'an unsubmitted Prove It is not a resubmission');
select pg_temp.act_clear();

-- ------------------------------------------------------------ Module 4 needs all four
select pg_temp.act_as(2);
select pg_temp.send(2, 'lab-its-02-vm-build');
select pg_temp.send(2, 'lab-its-02-vm-snapshot-server');
select pg_temp.send(2, 'lab-its-02-device-manager');
select pg_temp.check(pg_temp.answer(2, 'lab-its-02-prove-it') = 'prove_labs_left | Finish these labs to unlock your Prove It: Practice tickets.', 'Module 4 with three labs: refused');
select pg_temp.send(2, 'lab-its-02-print-spooler');
select pg_temp.check(pg_temp.answer(2, 'lab-its-02-prove-it') = 'saved', 'Module 4 with all four: accepted');
select pg_temp.act_clear();

-- ------------------------------------------------------------ admin override
select pg_temp.act_as(6);
select public.admin_set_module_override(pg_temp.uid(3), 'HDESK', 'its-10', true, 'Synthetic test reason.', true);
select pg_temp.act_clear();
select pg_temp.act_as(3);
select pg_temp.check(pg_temp.answer(3, 'lab-its-10-prove-it') = 'saved', 'an admin override: accepted with no labs');
select pg_temp.check(pg_temp.answer(3, 'lab-its-11-prove-it') like 'prove_labs_left |%', 'and only for that module');
select pg_temp.act_clear();

-- ------------------------------------------------------------ resubmission
-- An earlier attempt sent back, saved with no labs on record.
insert into public.lab_attempts (user_id, track_code, lab_key, state, result, started_at, completed_at, reviewed_at, reviewed_by, redo_requested)
  values (pg_temp.uid(4), 'HDESK', 'lab-its-05-prove-it', 'submitted', '{}'::jsonb, now() - interval '1 day', now() - interval '1 day', now(), pg_temp.uid(5), true);
select pg_temp.act_as(4);
select pg_temp.check(pg_temp.answer(4, 'lab-its-05-prove-it') = 'saved', 'a resubmission: accepted');
select pg_temp.act_clear();

-- ------------------------------------------------------------ staff, server, SOC, Module 12
-- Staff claims without the role switch, so only the triggers decide.
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.uid(5), 'role', 'authenticated', 'session_id', 'e3000000-0000-0000-0000-000000000005')::text, true);
select pg_temp.check(pg_temp.answer(5, 'lab-its-10-prove-it') = 'saved', 'the Help Desk instructor: accepted');
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.uid(6), 'role', 'authenticated', 'session_id', 'e3000000-0000-0000-0000-000000000006')::text, true);
select pg_temp.check(pg_temp.answer(6, 'lab-its-10-prove-it') = 'saved', 'an admin: accepted');
select set_config('request.jwt.claims', '', true);
select pg_temp.check(pg_temp.answer(1, 'lab-its-09-prove-it') = 'saved', 'no signed-in user (SQL Editor, service role): accepted');
select pg_temp.act_as(7);
select pg_temp.send(7, 'lab-capstone', 'SOCAN');
select pg_temp.send(7, 'lab-detection-rule', 'SOCAN');
select pg_temp.act_clear();
select pg_temp.check((select count(*) = 2 from public.lab_attempts where user_id = pg_temp.uid(7)), 'SOC attempts are not gated');
select pg_temp.act_as(2);
select pg_temp.check(pg_temp.answer(2, 'lab-its-12-capstone') like ' | Module 12 opens when every part of Modules 1 to 11 is complete%', 'the capstone gate still speaks for Module 12');
select pg_temp.act_clear();

rollback;
\o
\echo 'hdesk_prove_labs_gate: all checks passed'
