-- SOC Prove It release rules and the SOC capstone record
-- (*_soc_prove_release_and_capstone.sql). Made-up keys and work on the real SOC
-- lab names; no real answer key or scenario. Rolls everything back.
-- Run against the local stack:  bin/db-security-check.sh
\set ON_ERROR_STOP on
\o /dev/null
begin;

insert into auth.users (id, instance_id, aud, role, email)
  select ('f3000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'soc-rel-' || n || '@test.local'
  from generate_series(1, 11) n;
insert into public.students (student_id, user_id, track_code, is_enrolled, is_admin, is_instructor)
  select '99000001' || lpad(n::text, 2, '0') || case n when 9 then '-SOCANINST' when 10 then '-AIENG' when 11 then '-ADMIN' else '-SOCAN' end,
    ('f3000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid, case n when 9 then 'SOCANINST' when 10 then 'AIENG' when 11 then 'ADMIN' else 'SOCAN' end, true, n = 11, n = 9
  from generate_series(1, 11) n;
insert into public.faculty_course_assignments (user_id, track_code) values ('f3000000-0000-0000-0000-000000000009', 'SOCAN');
insert into public.site_sessions (user_id, auth_session_id)
  select ('f3000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid, ('e4000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid from generate_series(1, 11) n;

create function pg_temp.check(p_ok boolean, p_label text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_label; end if;
  raise notice 'ok   %', p_label;
end $$;
create function pg_temp.act_as(p_user int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', 'f3000000-0000-0000-0000-0000000000' || lpad(p_user::text, 2, '0'), 'role', 'authenticated',
    'session_id', 'e4000000-0000-0000-0000-0000000000' || lpad(p_user::text, 2, '0'))::text, true);
  execute 'set local role authenticated';
end $$;
create function pg_temp.act_clear() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end $$;

-- 60 points for "a", 40 for "b". "bad" caps the score at 69; "odd" is a staff note.
create function pg_temp.demo_key() returns jsonb language sql as $$
  select '{ "format": 1, "total_points": 100, "competencies": [ { "id": "c", "label": "C", "points": 100, "criteria": [
      { "id": "a", "points": 60, "check": { "type": "path_equals", "path": "work.a", "value": "yes" }, "met": "a", "missing": "no a", "feedback": "Do a." },
      { "id": "b", "points": 40, "check": { "type": "path_equals", "path": "work.b", "value": "yes" }, "met": "b", "missing": "no b", "feedback": "Do b." } ] } ],
    "critical": [
      { "id": "bad", "effect": "cap", "cap": 69, "check": { "type": "path_equals", "path": "work.bad", "value": "yes" }, "reason": "Staff only." },
      { "id": "odd", "effect": "flag", "check": { "type": "path_equals", "path": "work.odd", "value": "yes" }, "reason": "Staff only." } ] }'::jsonb;
$$;
update public.assessment_answer_keys set is_active = false where track_code = 'SOCAN' and lab_key in ('lab-identity-investigation', 'lab-capstone');
insert into public.assessment_answer_keys (track_code, lab_key, rubric_version, key, note) values
  ('SOCAN', 'lab-identity-investigation', 'rel-v1', pg_temp.demo_key(), 'test'), ('SOCAN', 'lab-capstone', 'rel-v1', pg_temp.demo_key(), 'test');

create temp table t (name text primary key, id uuid);
grant select on t to authenticated;
create function pg_temp.submit(p_name text, p_user int, p_lab text, p_work jsonb, p_score int default null, p_kind text default 'soc-prove',
    p_engine text default 'prove-engine-v1', p_version text default 'rel-v1') returns void language plpgsql as $$
declare v_id uuid := gen_random_uuid();
begin
  perform pg_temp.act_as(p_user);
  insert into public.lab_attempts (id, user_id, track_code, lab_key, state, score, result, rubric_version, scoring_engine_version, started_at, completed_at)
    values (v_id, auth.uid(), 'SOCAN', p_lab, (case when p_score < 70 then 'submitted' else 'complete' end)::public.progress_state, p_score,
      jsonb_strip_nulls(jsonb_build_object('kind', p_kind, 'work', p_work)), p_version, p_engine, clock_timestamp(), clock_timestamp());
  perform pg_temp.act_clear();
  insert into t values (p_name, v_id);
end $$;
create function pg_temp.review(p_name text, p_redo boolean default false, p_by int default 9) returns void language plpgsql as $$
begin
  perform pg_temp.act_as(p_by);
  update public.lab_attempts set reviewed_at = clock_timestamp(), reviewed_by = auth.uid(), redo_requested = p_redo where id = (select id from t where name = p_name);
  if not found then raise exception 'FAIL %: the review saved nothing', p_name; end if;
  perform pg_temp.act_clear();
end $$;
create function pg_temp.row_is(p_name text, p_score numeric, p_state text) returns boolean language sql as $$
  select la.score is not distinct from p_score and la.state::text = p_state from public.lab_attempts la join t on t.id = la.id where t.name = p_name;
$$;
create function pg_temp.done(p_user int, p_module text) returns boolean language sql as $$
  select complete from public.student_verified_module_progress where user_id = ('f3000000-0000-0000-0000-0000000000' || lpad(p_user::text, 2, '0'))::uuid and track_code = 'SOCAN' and module_key = p_module;
$$;
create function pg_temp.caps(p_user int) returns setof public.capstone_submissions language sql as $$
  select * from public.capstone_submissions where user_id = ('f3000000-0000-0000-0000-0000000000' || lpad(p_user::text, 2, '0'))::uuid;
$$;

-- ------------------------------------------------------------ submit
select pg_temp.submit('pass', 1, 'lab-identity-investigation', '{"a":"yes","b":"yes"}', 99, p_engine => 'portal-client-scorer-v1');
select pg_temp.check((select la.score is null and la.scoring_engine_version = 'prove-engine-v1' from public.lab_attempts la join t using (id) where name = 'pass'),
  'submit: a sent score is dropped and the server sets the label');
select pg_temp.act_as(1);
select pg_temp.check(not exists (select 1 from public.lab_attempts where id = (select id from t where name = 'pass') and score is not null), 'before review: the student sees no score');
select pg_temp.act_clear();
select pg_temp.check(not pg_temp.done(1, 'soc-02'), 'before review: the module is not complete');

-- ------------------------------------------------------------ review
select pg_temp.review('pass');
select pg_temp.check(pg_temp.row_is('pass', 100, 'complete') and pg_temp.done(1, 'soc-02'), 'approve: the score is released and the module completes');
select pg_temp.act_as(1);
select pg_temp.check((select score = 100 from public.lab_attempts where id = (select id from t where name = 'pass')), 'approve: the student now sees the score');
select pg_temp.act_clear();
select pg_temp.review('pass');
select pg_temp.check(pg_temp.row_is('pass', 100, 'complete'), 'approve twice: nothing changes');
select pg_temp.review('pass', true);
select pg_temp.check(pg_temp.row_is('pass', null, 'complete') and not pg_temp.done(1, 'soc-02'), 'return: the score is withheld again and the module reopens');

select pg_temp.submit('low', 2, 'lab-identity-investigation', '{"a":"yes"}');
select pg_temp.review('low');
select pg_temp.check(pg_temp.row_is('low', 60, 'submitted') and not pg_temp.done(2, 'soc-02'), 'approve below the pass mark: it stands, the next module stays locked');
select pg_temp.check((select reviewed_at is not null and not redo_requested from public.lab_attempts where id = (select id from t where name = 'low')), 'approve below the pass mark: the approval is kept');
select pg_temp.submit('low2', 2, 'lab-identity-investigation', '{"a":"yes","b":"yes"}');
select pg_temp.review('low2');
select pg_temp.check(pg_temp.done(2, 'soc-02'), 'resubmit after a below-pass approval: accepted, and passes');

select pg_temp.submit('critical', 3, 'lab-identity-investigation', '{"a":"yes","b":"yes","bad":"yes"}');
select pg_temp.review('critical');
select pg_temp.check(pg_temp.row_is('critical', 69, 'submitted') and not pg_temp.done(3, 'soc-02'), 'a critical error keeps the next module locked');
select pg_temp.submit('flag', 4, 'lab-identity-investigation', '{"a":"yes","b":"yes","odd":"yes"}');
select pg_temp.review('flag');
select pg_temp.check(pg_temp.row_is('flag', 100, 'complete') and pg_temp.done(4, 'soc-02'), 'a staff flag blocks nothing');

select pg_temp.submit('norec', 5, 'lab-identity-investigation', '{"a":"yes"}', p_version => 'other-version');
select pg_temp.review('norec');
select pg_temp.check(pg_temp.row_is('norec', null, 'complete') and pg_temp.done(5, 'soc-02'), 'no recommendation: the score stays blank and the approval decides');

-- Older attempts and other kinds: untouched, and never labelled as server-scored.
select pg_temp.submit('old', 6, 'lab-identity-investigation', '{}', 81, p_kind => null, p_engine => 'prove-engine-v1');
select pg_temp.check((select la.score = 81 and la.scoring_engine_version = 'portal-client-scorer-v1' from public.lab_attempts la join t using (id) where name = 'old'), 'another kind of row can''t claim the server''s label');
select pg_temp.review('old');
select pg_temp.check(pg_temp.row_is('old', 81, 'complete') and pg_temp.done(6, 'soc-02'), 'an older attempt keeps its score');
-- An older 'soc-prove' row, saved before this change with a browser score.
insert into public.lab_attempts (id, user_id, track_code, lab_key, state, score, result, rubric_version, scoring_engine_version, completed_at)
  values ('f3000000-0000-0000-0001-000000000001', 'f3000000-0000-0000-0000-000000000007', 'SOCAN', 'lab-identity-investigation', 'complete', 77, '{"kind":"soc-prove","work":{}}', 'rel-v1', 'portal-client-scorer-v1', now());
insert into t values ('old-kind', 'f3000000-0000-0000-0001-000000000001');
select pg_temp.review('old-kind');
select pg_temp.check(pg_temp.row_is('old-kind', 77, 'complete'), 'an older soc-prove attempt keeps its score');

-- A direct write can't set a score.
do $$ begin
  perform pg_temp.act_as(9);
  begin
    update public.lab_attempts set score = 100 where id = (select id from t where name = 'low');
    raise exception 'FAIL staff wrote a score directly';
  exception when insufficient_privilege then null;
  end;
  perform pg_temp.act_clear();
end $$;

-- ------------------------------------------------------------ capstone
do $$ begin
  perform pg_temp.act_as(1);
  begin
    insert into public.capstone_submissions (user_id, track_code, stage, score, answers, submitted_at, passed_critical_error_gate) values (auth.uid(), 'SOCAN', 12, 100, '{}', now(), true);
    raise exception 'FAIL a SOC student wrote a capstone row';
  exception when insufficient_privilege then null;
  end;
  perform pg_temp.act_clear();
end $$;
select pg_temp.act_as(10);
insert into public.capstone_submissions (user_id, track_code, stage, score, answers, submitted_at, passed_critical_error_gate) values (auth.uid(), 'AIENG', 12, 90, '{}', now(), true);
select pg_temp.act_clear();
select pg_temp.check((select count(*) = 1 from pg_temp.caps(10)), 'capstone: another track keeps its own insert');

select pg_temp.submit('cap', 1, 'lab-capstone', '{"a":"yes","b":"yes"}');
select pg_temp.check((select count(*) = 0 from pg_temp.caps(1)), 'capstone: submitting writes no pass');
select pg_temp.review('cap');
select pg_temp.review('cap');
select pg_temp.check((select count(*) = 1 and bool_and(score = 100 and stage = 12 and passed_critical_error_gate and critical_error_count = 0 and submitted_at is not null
    and answers = jsonb_build_object('attemptId', (select id from t where name = 'cap'), 'criticalErrors', '[]'::jsonb)) from pg_temp.caps(1)),
  'capstone: approving (twice) writes one linked row, with no staff-only detail');
select pg_temp.check((select bool_and(c.submitted_at = la.completed_at and la.reviewed_at >= c.submitted_at) from pg_temp.caps(1) c join public.lab_attempts la on la.id::text = c.answers->>'attemptId'),
  'capstone: the row carries the submission time, not after the review');
select pg_temp.act_as(1);
select pg_temp.check((select count(*) = 1 from public.capstone_submissions where user_id = auth.uid()), 'capstone: the student can read their own pass');
select pg_temp.act_clear();
select pg_temp.check((select overall_score = 100 and stages_submitted = 1 from public.capstone_scorecard where user_id = 'f3000000-0000-0000-0000-000000000001') and pg_temp.done(1, 'soc-12'), 'capstone: the scorecard and module count it');
select pg_temp.review('cap', true);
select pg_temp.check((select count(*) = 1 and bool_and(score is null and submitted_at is null and passed_critical_error_gate is null and answers->>'withdrawn' = 'true') from pg_temp.caps(1)),
  'capstone: returning it withdraws the row');
select pg_temp.check((select overall_score is null and stages_submitted = 0 from public.capstone_scorecard where user_id = 'f3000000-0000-0000-0000-000000000001') and not pg_temp.done(1, 'soc-12'), 'capstone: a withdrawn pass no longer counts');
select pg_temp.submit('cap2', 1, 'lab-capstone', '{"a":"yes","b":"yes"}');
select pg_temp.review('cap2');
select pg_temp.check((select count(*) = 2 and count(*) filter (where score = 100 and not answers ? 'withdrawn') = 1 from pg_temp.caps(1)), 'capstone: a resubmission gets its own row');

select pg_temp.submit('cap-low', 2, 'lab-capstone', '{"a":"yes"}');
select pg_temp.review('cap-low');
select pg_temp.submit('cap-critical', 3, 'lab-capstone', '{"a":"yes","b":"yes","bad":"yes"}');
select pg_temp.review('cap-critical');
select pg_temp.check((select count(*) = 0 from pg_temp.caps(2)) and (select count(*) = 0 from pg_temp.caps(3)), 'capstone: below the pass mark or with a critical error, approval writes no pass');
select pg_temp.submit('cap-norec', 4, 'lab-capstone', '{"a":"yes"}', p_version => 'other-version');
select pg_temp.review('cap-norec');
select pg_temp.check((select count(*) = 1 and bool_and(score is null and passed_critical_error_gate) from pg_temp.caps(4)), 'capstone: with no recommendation the approval decides, and the score is blank');

-- An older attempt: its own row is left alone; without one, approval writes it.
insert into public.capstone_submissions (user_id, track_code, stage, score, answers, submitted_at, passed_critical_error_gate)
  values ('f3000000-0000-0000-0000-000000000005', 'SOCAN', 12, 82, '{"attemptNumber":1}', now(), true);
select pg_temp.submit('cap-old', 5, 'lab-capstone', '{}', 82, p_kind => null, p_engine => 'portal-client-scorer-v1');
select pg_temp.review('cap-old');
select pg_temp.check((select count(*) = 1 and bool_and(score = 82 and answers = '{"attemptNumber":1}') from pg_temp.caps(5)), 'capstone: an older attempt''s own row is left alone');
select pg_temp.submit('cap-old-none', 6, 'lab-capstone', '{}', 83, p_kind => null, p_engine => 'portal-client-scorer-v1');
select pg_temp.review('cap-old-none');
select pg_temp.check((select count(*) = 1 and bool_and(score = 83) from pg_temp.caps(6)), 'capstone: an older attempt with no row gets one on approval');

-- An admin override completes the module without inventing a capstone pass.
select pg_temp.act_as(11);
select public.admin_set_module_override('f3000000-0000-0000-0000-000000000008', 'SOCAN', 'soc-12', true, 'test');
select pg_temp.act_clear();
select pg_temp.check(pg_temp.done(8, 'soc-12') and (select count(*) = 0 from pg_temp.caps(8)), 'capstone: an admin override writes no capstone row');

-- The completion snapshot, frozen by the approval that completes the program,
-- already has the capstone.
select pg_temp.act_as(11);
select public.admin_set_module_override('f3000000-0000-0000-0000-000000000007', 'SOCAN', 'soc-' || lpad(n::text, 2, '0'), true, 'test') from generate_series(1, 11) n;
select pg_temp.act_clear();
insert into public.enrollment_periods (user_id, track_code, enrolled_at) select 'f3000000-0000-0000-0000-000000000007', 'SOCAN', now()
  where not exists (select 1 from public.enrollment_periods where user_id = 'f3000000-0000-0000-0000-000000000007');
select pg_temp.submit('cap-last', 7, 'lab-capstone', '{"a":"yes","b":"yes"}');
select pg_temp.review('cap-last', p_by => 11);
select pg_temp.check((select count(*) = 1 and bool_and(capstone_overall_score = 100 and capstone_critical_error_gate_passed) from public.completion_reporting_snapshots where user_id = 'f3000000-0000-0000-0000-000000000007'),
  'completion snapshot: holds the capstone the approval passed');

rollback;
\o
\echo 'soc_prove_release_and_capstone: all checks passed'
