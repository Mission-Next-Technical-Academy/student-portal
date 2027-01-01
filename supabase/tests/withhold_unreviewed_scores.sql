-- Regression test for the withhold_unreviewed_scores migration (issue #282).
-- Run against the local stack:  bin/db-security-check.sh
\set ON_ERROR_STOP on
\o /dev/null
begin;
insert into auth.users (id, instance_id, aud, role, email) values
  ('a2820000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','w282-soc@test.local'),
  ('a2820000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','w282-admin@test.local'),
  ('a2820000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','w282-inst@test.local'),
  ('a2820000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000000','authenticated','authenticated','w282-other@test.local');
insert into public.students (student_id, user_id, track_code, is_enrolled, is_admin, is_instructor) values
  ('9928200001-SOCAN','a2820000-0000-0000-0000-000000000001','SOCAN',true,false,false),
  ('9928200002-ADMIN','a2820000-0000-0000-0000-000000000002','ADMIN',true,true,false),
  ('9928200003-SOCANINST','a2820000-0000-0000-0000-000000000003','SOCANINST',true,false,true),
  ('9928200004-SOCAN','a2820000-0000-0000-0000-000000000004','SOCAN',true,false,false);
insert into public.faculty_course_assignments (user_id, track_code, active) values ('a2820000-0000-0000-0000-000000000003','SOCAN',true);
insert into public.site_sessions (user_id, track_code, auth_session_id) values
  ('a2820000-0000-0000-0000-000000000001','SOCAN','e2820000-0000-0000-0000-000000000001'),
  ('a2820000-0000-0000-0000-000000000002','ADMIN','e2820000-0000-0000-0000-000000000002'),
  ('a2820000-0000-0000-0000-000000000003','SOCANINST','e2820000-0000-0000-0000-000000000003'),
  ('a2820000-0000-0000-0000-000000000004','SOCAN','e2820000-0000-0000-0000-000000000004');
create function pg_temp.act(n int) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub":"a2820000-0000-0000-0000-00000000000%s","role":"authenticated","session_id":"e2820000-0000-0000-0000-00000000000%s"}', n, n), true);
$$;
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
grant execute on all functions in schema pg_temp to authenticated, anon;

-- An older capstone submission: the three rows the portal used to write.
set local role authenticated;
select pg_temp.act(1);
insert into public.lab_attempts (id, user_id, lab_key, track_code, state, score, result, completed_at) values
  ('b2820000-0000-0000-0000-000000000001', auth.uid(), 'lab-capstone', 'SOCAN', 'complete', 91, '{"criticalErrors":[],"notes":"mine"}', now() - interval '3 hours');
insert into public.portfolio_artifacts (id, user_id, track_code, module_key, lab_key, kind, title, content, submitted_by, submitted_at) values
  ('c2820000-0000-0000-0000-000000000001', auth.uid(), 'SOCAN', 'soc-12', 'lab-capstone', 'capstone_report', 'Attempt 1',
   '{"responses":"my work","score":91,"breakdown":{"a":1},"reviewPayload":{"s":91},"feedback":["x"],"criticalErrors":[],"hintPenalty":0,"attemptNumber":1,"passedAutomatedGate":true}', auth.uid(), now() - interval '3 hours') returning id;
reset role; -- older row: a student can no longer insert one (20261231081127)
insert into public.capstone_submissions (user_id, track_code, stage, answers, score, submitted_at, critical_error_count, passed_critical_error_gate, pass_threshold)
  values (auth.uid(), 'SOCAN', 12, '{"score":91}', 91, now() - interval '3 hours', 0, true, 70);
set local role authenticated;

select pg_temp.check((select count(*) = 0 from public.lab_attempts), 'pending attempt is not in the table for its learner');
select pg_temp.check((select count(*) = 1 and bool_and(score is null and pass_threshold is null and result = '{}' and state = 'submitted' and completed_at is not null)
  from public.lab_attempts_readable), 'pending attempt is listed without score, result, pass mark or pass state');
select pg_temp.check((select bool_and(score is null and result = '{}') from public.own_unreviewed_lab_attempts()), 'the function itself is redacted');
select pg_temp.check((select count(*) = 0 from public.capstone_submissions), 'capstone pass row is hidden');
select pg_temp.check((select count(*) = 0 from public.capstone_scorecard), 'derived scorecard is hidden');
select pg_temp.expect_error('select content from public.portfolio_artifacts', 'artifact content is not selectable');
select pg_temp.check((select count(*) = 1 and bool_and(content_sha256 is not null) from (select id, content_sha256 from public.portfolio_artifacts) a), 'artifact record and hash stay readable');
select pg_temp.check(public.read_portfolio_artifact_content('c2820000-0000-0000-0000-000000000001') = '{"responses":"my work"}', 'pending artifact returns the work only');
select pg_temp.expect_error($$insert into public.lab_attempts (user_id, lab_key, track_code, state, score, completed_at)
  values (auth.uid(), 'lab-capstone', 'SOCAN', 'complete', 95, now())$$, 'a second pending submission is still refused');

-- Another learner sees nothing.
select pg_temp.act(4);
select pg_temp.check((select count(*) = 0 from public.lab_attempts_readable), 'another learner sees no attempt');
select pg_temp.check(public.read_portfolio_artifact_content('c2820000-0000-0000-0000-000000000001') is null, 'another learner gets no artifact content');

-- Staff keep everything, once per row.
select pg_temp.act(3);
select pg_temp.check((select count(*) = 1 and bool_and(score = 91 and pass_threshold = 70 and result->>'notes' = 'mine' and state = 'complete')
  from public.lab_attempts_readable where user_id = 'a2820000-0000-0000-0000-000000000001'), 'instructor reads the full pending attempt once');
select pg_temp.check((select count(*) = 1 from public.faculty_grading_queue where user_id = 'a2820000-0000-0000-0000-000000000001'), 'instructor queue still lists it');
select pg_temp.act(2);
select pg_temp.check((select count(*) = 1 and bool_and(score = 91) from public.lab_attempts_readable where user_id = 'a2820000-0000-0000-0000-000000000001'), 'admin reads the full pending attempt once');
select pg_temp.check((select count(*) = 1 from public.capstone_scorecard where user_id = 'a2820000-0000-0000-0000-000000000001'), 'admin reads the scorecard');
select pg_temp.check(public.read_portfolio_artifact_content('c2820000-0000-0000-0000-000000000001')->>'score' = '91', 'admin reads full artifact content');

-- Returned for a redo: that submission is released.
select pg_temp.act(3);
update public.lab_attempts set reviewed_at = now() - interval '2 hours', reviewed_by = auth.uid(), redo_requested = true
  where id = 'b2820000-0000-0000-0000-000000000001';
select pg_temp.act(1);
select pg_temp.check((select count(*) = 1 and bool_and(score = 91 and redo_requested and result->>'notes' = 'mine') from public.lab_attempts_readable), 'reviewed attempt is returned in full, once');
select pg_temp.check((select overall_score = 91 from public.capstone_scorecard), 'reviewed capstone is released');
select pg_temp.check(public.read_portfolio_artifact_content('c2820000-0000-0000-0000-000000000001')->>'score' = '91', 'reviewed artifact is released');

-- The resubmission stays hidden, and the released one stays visible.
insert into public.lab_attempts (id, user_id, lab_key, track_code, state, score, result, completed_at) values
  ('b2820000-0000-0000-0000-000000000002', auth.uid(), 'lab-capstone', 'SOCAN', 'complete', 77, '{"criticalErrors":[]}', now() - interval '1 hour');
insert into public.portfolio_artifacts (id, user_id, track_code, module_key, lab_key, kind, title, content, submitted_by, submitted_at) values
  ('c2820000-0000-0000-0000-000000000002', auth.uid(), 'SOCAN', 'soc-12', 'lab-capstone', 'capstone_report', 'Attempt 2', '{"responses":"again","score":77}', auth.uid(), now() - interval '1 hour');
reset role; -- older row: a student can no longer insert one (20261231081127)
insert into public.capstone_submissions (user_id, track_code, stage, answers, score, submitted_at, critical_error_count, passed_critical_error_gate, pass_threshold)
  values (auth.uid(), 'SOCAN', 12, '{"score":77}', 77, now() - interval '1 hour', 0, true, 70);
set local role authenticated;
select pg_temp.check((select count(*) = 2 and count(score) = 1 and max(score) = 91 from public.lab_attempts_readable), 'resubmission score is withheld');
select pg_temp.check((select overall_score = 91 from public.capstone_scorecard), 'scorecard ignores the unreviewed resubmission');
select pg_temp.check(public.read_portfolio_artifact_content('c2820000-0000-0000-0000-000000000002') = '{"responses":"again"}', 'resubmitted artifact is redacted');
-- A later correction to the first decision must not release the second.
select pg_temp.act(3);
update public.lab_attempts set reviewed_at = now(), reviewed_by = auth.uid() where id = 'b2820000-0000-0000-0000-000000000001';
select pg_temp.act(1);
select pg_temp.check((select max(score) = 91 and count(*) = 1 from public.capstone_submissions), 'correcting an earlier review does not release a later submission');
-- Approval releases it and verification still reads the decision.
select pg_temp.act(3);
update public.lab_attempts set reviewed_at = now(), reviewed_by = auth.uid(), redo_requested = false where id = 'b2820000-0000-0000-0000-000000000002';
select pg_temp.act(1);
select pg_temp.check((select count(*) = 2 and count(score) = 2 from public.lab_attempts_readable), 'approval releases the resubmission');
select pg_temp.check((select overall_score = 77 from public.capstone_scorecard), 'scorecard follows the approved resubmission');
select pg_temp.check((select bool_and(complete) from public.student_verified_module_progress where module_key = 'soc-12'), 'approved module still verifies for its learner');

set local role anon;
select pg_temp.expect_error('select 1 from public.lab_attempts_readable', 'anon cannot read the view');
select pg_temp.expect_error('select * from public.own_unreviewed_lab_attempts()', 'anon cannot call the function');
rollback;
