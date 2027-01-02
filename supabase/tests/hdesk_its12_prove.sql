-- Help Desk Module 12 capstone (20261130190000_hdesk_its12_prove.sql): the
-- shared engine scores a several-ticket package, and an instructor's pass
-- writes the capstone record. A made-up key over made-up tickets (XT-01,
-- XT-02): nothing here is the real lab's answer key. Rolls everything back.
--
--   - the migration: the capstone lab takes an official grade and still gates
--     completion; the backup table has no API access;
--   - the engine's three additions on a made-up key: a "within" check reads
--     one ticket's work, a "rollup" competency averages its parts, and a
--     "cap_if" cuts a judgment part; a critical rule that reads every
--     ticket's events zeroes the attempt wherever the action was recorded;
--   - the lab standard's cases, with scores other than 100;
--   - capstone_submissions: a student can't write an HDESK row; an
--     instructor's approval writes it from the official grade; a later return
--     marks it withdrawn; the SOC capstone keeps its own insert.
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
create function pg_temp.expect_error(p_sql text, p_code text, p_label text) returns void language plpgsql as $$
declare v_code text; v_message text;
begin
  begin
    execute p_sql;
  exception when others then
    get stacked diagnostics v_message = message_text;
    v_code := sqlstate;
    if p_code is not null and v_code is distinct from p_code then raise exception 'FAIL %: code was %, message %', p_label, v_code, v_message; end if;
    raise notice 'ok   %', p_label;
    return;
  end;
  raise exception 'FAIL %: statement succeeded', p_label;
end $$;

-- ------------------------------------------------------------ migration
select pg_temp.check((select gates_completion and requires_official_score and module_key = 'its-12' from public.course_module_labs where track_code = 'HDESK' and lab_key = 'lab-its-12-capstone'),
  'the capstone gates Module 12 and takes an official grade');
select pg_temp.check(public.prove_attempt_scorable('HDESK', 'lab-its-12-capstone', '{"kind":"hdesk-prove"}'::jsonb),
  'an hdesk-prove package on the capstone is scored at submit');
select pg_temp.check((select relrowsecurity from pg_class where oid = 'public.module_progress_its12_gate_backup'::regclass),
  'the backup table has RLS on');
select pg_temp.check(not has_table_privilege('anon', 'public.module_progress_its12_gate_backup', 'select')
  and not has_table_privilege('authenticated', 'public.module_progress_its12_gate_backup', 'select')
  and not has_table_privilege('authenticated', 'public.module_progress_its12_gate_backup', 'insert'),
  'no API role can read or write the backup table');
select pg_temp.check(not has_function_privilege('authenticated', 'public.prove_score(jsonb, jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.hdesk_capstone_record_from_grade()', 'execute'),
  'no API role can call the engine or the record trigger function');

-- ------------------------------------------------------------ the key
-- Ranking 10 and tickets 65 are rollups over two made-up tickets (XT-01,
-- XT-02), kb 15 and after-action 10 are judgment competencies.
create temp table k (key jsonb);
insert into k values ($key${
  "format": 1, "lab_key": "lab-demo-capstone", "rubric_version": "demo-capstone-v1",
  "competencies": [
    { "id": "ranking", "label": "Queue ranking", "points": 10, "rollup": true, "parts": [
      { "id": "r1", "label": "XT-01", "points": 2, "criteria": [
        { "id": "r1-pos", "points": 2,
          "check": { "type": "path_equals", "path": ["order", "0"], "value": "XT-01" },
          "partial": { "points": 1, "check": { "type": "path_equals", "path": ["order", "1"], "value": "XT-01" } },
          "met": "XT-01 first.", "missing": "XT-01 not first.", "feedback": "Order the queue." } ] },
      { "id": "r2", "label": "XT-02", "points": 2, "criteria": [
        { "id": "r2-pos", "points": 2,
          "check": { "type": "path_equals", "path": ["order", "1"], "value": "XT-02" },
          "partial": { "points": 1, "check": { "type": "path_equals", "path": ["order", "0"], "value": "XT-02" } },
          "met": "XT-02 second.", "missing": "XT-02 not second.", "feedback": "Order the queue." } ] } ] },
    { "id": "tickets", "label": "The tickets", "points": 65, "rollup": true, "parts": [
      { "id": "t1", "label": "XT-01", "points": 100, "criteria": [
        { "id": "t1-priority", "points": 40,
          "check": { "type": "within", "path": ["tickets", "XT-01"], "check": { "type": "path_equals", "path": ["fields", "priority"], "value": "PX1" } },
          "met": "m", "missing": "x", "feedback": "Set the priority." },
        { "id": "t1-opened", "points": 40,
          "check": { "type": "within", "path": ["tickets", "XT-01"], "check": { "type": "path_contains", "path": ["events"], "value": { "type": "evidence_opened", "source": "made-up-screen" } } },
          "met": "m", "missing": "x", "feedback": "Look at the evidence." },
        { "id": "t1-note", "points": 20, "credit": "proportional",
          "check": { "type": "within", "path": ["tickets", "XT-01"], "check": { "type": "all", "checks": [
            { "type": "text_matches", "field": "resolutionNote", "pattern": "alpha" },
            { "type": "text_matches", "field": "resolutionNote", "pattern": "bravo" } ] } },
          "met": "m (check this: read the note)", "missing": "x (check this: read the note)", "feedback": "Write the note." },
        { "id": "t1-slip", "points": -60,
          "check": { "type": "within", "path": ["tickets", "XT-01"], "check": { "type": "path_contains", "path": ["events"], "value": { "type": "action_taken", "value": "made-up-slip" } } },
          "met": "m", "missing": "x", "feedback": "Leave it alone." } ] },
      { "id": "t2", "label": "XT-02", "points": 100, "criteria": [
        { "id": "t2-decision", "points": 100,
          "check": { "type": "within", "path": ["tickets", "XT-02"], "check": { "type": "path_equals", "path": ["decision"], "value": "Escalate" } },
          "met": "m", "missing": "x", "feedback": "Decide." } ] } ] },
    { "id": "kb", "label": "KB article", "points": 15, "judgment": true, "parts": [
      { "id": "fields", "label": "The fields", "points": 14,
        "cap_if": { "check": { "type": "path_equals", "path": ["kb", "source"], "value": "XT-02" }, "max": 7, "reason": "Made up from the ticket that was passed on: at most 7." },
        "criteria": [
          { "id": "kb-title", "points": 2, "check": { "type": "path_matches", "path": ["kb", "title"], "pattern": "[a-z]{5}" }, "met": "m (check this)", "missing": "x (check this)", "feedback": "Give it a title." },
          { "id": "kb-symptom", "points": 12, "check": { "type": "path_matches", "path": ["kb", "symptom"], "pattern": "[a-z]{5}" }, "met": "m (check this)", "missing": "x (check this)", "feedback": "Say what is seen." } ] },
      { "id": "stranger", "label": "A stranger could follow it", "points": 1, "criteria": [
        { "id": "kb-steps", "points": 1, "check": { "type": "path_matches", "path": ["kb", "resolution"], "pattern": "1\\..*2\\." }, "met": "m (check this)", "missing": "x (check this)", "feedback": "Number the steps." } ] } ] },
    { "id": "afterAction", "label": "After-action review", "points": 10, "judgment": true, "parts": [
      { "id": "prompts", "label": "The prompts", "points": 10, "criteria": [
        { "id": "aa-best", "points": 10, "check": { "type": "path_matches", "path": ["afterAction", "best"], "pattern": "[a-z]{5}" }, "met": "m (check this)", "missing": "x (check this)", "feedback": "Answer it." } ] } ] }
  ],
  "critical": [
    { "id": "slip-anywhere", "reason": "Made-up critical rule: the slip, in any ticket's record or the shared one.", "feedback": "Never do that.",
      "check": { "type": "any", "checks": [
        { "type": "jsonpath", "match": true, "path": "exists($.tickets.*.events[*] ? (@.type == \"action_taken\" && @.value == \"made-up-crit\"))" },
        { "type": "path_contains", "path": ["events"], "value": { "type": "action_taken", "value": "made-up-crit" } } ] } }
  ]
}$key$::jsonb);
do $$ begin perform public.prove_validate_key((select key from k)); perform pg_temp.check(true, 'the made-up capstone key validates'); end $$;

create function pg_temp.work(p_changes jsonb default '{}'::jsonb) returns jsonb language sql as $$
  select jsonb_build_object('version', 1, 'kind', 'hdesk-prove', 'shape', 'capstone', 'order', '["XT-01","XT-02"]'::jsonb,
    'tickets', jsonb_build_object(
      'XT-01', jsonb_build_object('fields', '{"priority":"PX1"}'::jsonb, 'decision', 'Resolve', 'resolutionNote', 'alpha bravo',
        'events', '[{"type":"evidence_opened","source":"made-up-screen"}]'::jsonb),
      'XT-02', jsonb_build_object('fields', '{"priority":"PX2"}'::jsonb, 'decision', 'Escalate', 'resolutionNote', 'n', 'events', '[]'::jsonb)),
    'kb', '{"source":"XT-01","title":"abcdef","symptom":"abcdef","resolution":"1. a 2. b"}'::jsonb,
    'afterAction', '{"best":"abcdef"}'::jsonb, 'events', '[]'::jsonb) || p_changes;
$$;
create function pg_temp.score(p_work jsonb) returns jsonb language sql as $$ select public.prove_score(p_work, (select key from k)) $$;
create function pg_temp.comp(p_result jsonb, p_id text) returns jsonb language sql as $$
  select c from jsonb_array_elements(p_result->'competencies') c where c->>'id' = p_id
$$;

do $$
declare
  v jsonb := pg_temp.score(pg_temp.work());
begin
  perform pg_temp.check((v->>'recommended_score')::int = 100 and not (v->>'critical_error')::boolean, 'perfect: every point');
  perform pg_temp.check((pg_temp.comp(v, 'ranking')->>'earned')::int = 10 and (pg_temp.comp(v, 'tickets')->>'earned')::int = 65
    and jsonb_array_length(pg_temp.comp(v, 'tickets')->'parts') = 2 and jsonb_array_length(pg_temp.comp(v, 'tickets')->'criteria') = 0,
    'a rollup keeps its criteria inside its parts');

  -- A rollup averages equal-weight parts: one ticket right and one wrong is half.
  v := pg_temp.score(pg_temp.work('{"tickets":{"XT-01":{"fields":{"priority":"PX1"},"decision":"Resolve","resolutionNote":"alpha bravo","events":[{"type":"evidence_opened","source":"made-up-screen"}]},"XT-02":{"decision":"Resolve","events":[]}}}'::jsonb));
  perform pg_temp.check((pg_temp.comp(v, 'tickets')->>'earned')::int = 33 and (v->>'recommended_score')::int = 68,
    'one of two tickets right: half of 65, rounded (33), recommended 68');

  -- Half credit inside a part, and proportional credit (one of two note fields).
  v := pg_temp.score(pg_temp.work('{"order":["XT-02","XT-01"]}'::jsonb));
  perform pg_temp.check((pg_temp.comp(v, 'ranking')->>'earned')::int = 5 and (v->>'recommended_score')::int = 95, 'swapped queue: half of the ranking points (95)');
  v := pg_temp.score(pg_temp.work('{"tickets":{"XT-01":{"fields":{"priority":"PX1"},"decision":"Resolve","resolutionNote":"alpha","events":[{"type":"evidence_opened","source":"made-up-screen"}]},"XT-02":{"decision":"Escalate","events":[]}}}'::jsonb));
  perform pg_temp.check((pg_temp.comp(v, 'tickets')->'parts'->0->>'earned')::int = 90 and (v->>'recommended_score')::int = 97,
    'one of two note fields: 10 of 20 note points (the ticket 90 of 100, recommended 97)');

  -- A deduction inside a ticket never takes the ticket below zero.
  v := pg_temp.score(pg_temp.work('{"tickets":{"XT-01":{"fields":{"priority":"PX9"},"decision":"Resolve","resolutionNote":"n","events":[{"type":"action_taken","value":"made-up-slip"}]},"XT-02":{"decision":"Escalate","events":[]}}}'::jsonb));
  perform pg_temp.check((pg_temp.comp(v, 'tickets')->'parts'->0->>'earned')::int = 0 and not (v->>'critical_error')::boolean,
    'a deduction floors the ticket at 0, no critical error');

  -- The KB cap: a judgment part cut to its maximum, with the reason kept.
  v := pg_temp.score(pg_temp.work('{"kb":{"source":"XT-02","title":"abcdef","symptom":"abcdef","resolution":"1. a 2. b"}}'::jsonb));
  perform pg_temp.check((pg_temp.comp(v, 'kb')->>'suggested')::int = 8 and pg_temp.comp(v, 'kb')->'parts'->0->>'capped' is not null,
    'a KB from the escalated ticket: at most 7 plus 1 (suggested 8) with the reason');
  v := pg_temp.score(pg_temp.work('{"kb":{"source":"XT-01","title":"abcdef","symptom":"","resolution":""}}'::jsonb));
  perform pg_temp.check((pg_temp.comp(v, 'kb')->>'suggested')::int = 2 and (v->>'recommended_score')::int = 87, 'a thin KB article: 2 of 15 (87)');

  -- The writing alone: weak analysis with polished writing.
  v := pg_temp.score(pg_temp.work('{"order":["XT-02","XT-01"],"tickets":{"XT-01":{"fields":{"priority":"PX9"},"decision":"Resolve","resolutionNote":"n","events":[]},"XT-02":{"decision":"Resolve","events":[]}}}'::jsonb));
  perform pg_temp.check((v->>'automatic_earned')::int = 5 and (v->>'writing_suggested')::int = 25 and (v->>'recommended_score')::int = 30,
    'weak analysis with polished writing earns the writing points (30)');

  -- Extra exploration never costs anything.
  v := pg_temp.score(pg_temp.work('{"events":[{"type":"evidence_opened","source":"made-up-other"},{"type":"kb_search","value":"anything"}]}'::jsonb));
  perform pg_temp.check((v->>'recommended_score')::int = 100, 'extra exploration is never penalized (100)');

  -- A critical rule reads every ticket's events and the shared ones.
  v := pg_temp.score(pg_temp.work('{"tickets":{"XT-01":{"fields":{"priority":"PX1"},"decision":"Resolve","resolutionNote":"alpha bravo","events":[{"type":"evidence_opened","source":"made-up-screen"}]},"XT-02":{"decision":"Escalate","events":[{"type":"action_taken","value":"made-up-crit"}]}}}'::jsonb));
  perform pg_temp.check((v->>'critical_error')::boolean and (v->>'recommended_score')::int = 0 and (pg_temp.comp(v, 'tickets')->>'earned')::int = 0
    and (pg_temp.comp(v, 'tickets')->>'earned_before_critical')::int = 65, 'critical in another ticket''s record: 0, with what the criteria found kept');
  v := pg_temp.score(pg_temp.work('{"events":[{"type":"action_taken","value":"made-up-crit"}]}'::jsonb));
  perform pg_temp.check((v->>'critical_error')::boolean and (v->>'recommended_score')::int = 0, 'critical in the shared record: 0');
end $$;

-- ------------------------------------------------------------ the capstone record
insert into auth.users (id, instance_id, aud, role, email) values
  ('c2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'cap12-1@test.local'),
  ('c2000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'cap12-2@test.local'),
  ('c2000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'cap12-3@test.local');
insert into public.students (student_id, user_id, track_code, is_enrolled, is_admin, is_instructor) values
  ('9900200001-HDESK', 'c2000000-0000-0000-0000-000000000001', 'HDESK', true, false, false),
  ('9900200002-HDINST', 'c2000000-0000-0000-0000-000000000002', 'HDINST', true, false, true),
  ('9900200003-SOCAN', 'c2000000-0000-0000-0000-000000000003', 'SOCAN', true, false, false);
insert into public.faculty_course_assignments (user_id, track_code) values ('c2000000-0000-0000-0000-000000000002', 'HDESK');
insert into public.site_sessions (user_id, auth_session_id) values
  ('c2000000-0000-0000-0000-000000000001', 'e3000000-0000-0000-0000-000000000001'),
  ('c2000000-0000-0000-0000-000000000002', 'e3000000-0000-0000-0000-000000000002'),
  ('c2000000-0000-0000-0000-000000000003', 'e3000000-0000-0000-0000-000000000003');
create function pg_temp.act_as(p_n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', 'c2000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'), 'role', 'authenticated', 'session_id', 'e3000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::text, true);
  execute 'set local role authenticated';
end $$;
create function pg_temp.act_clear() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end $$;
-- Module 12's gate trigger refuses an attempt while Modules 1 to 11 have items
-- left; this test writes as the table owner, with no signed-in user.
insert into public.lab_attempts (user_id, track_code, lab_key, state, score, result, rubric_version, scoring_engine_version, started_at, completed_at)
  values ('c2000000-0000-0000-0000-000000000001', 'HDESK', 'lab-its-12-capstone', 'complete', null,
    '{"kind":"hdesk-prove","source":"mnt-prove-submit"}'::jsonb, 'it-support-capstone-v4', 'instructor-review-v1', now(), now());

-- A student cannot write an HDESK capstone row from the browser.
select pg_temp.act_as(1);
select pg_temp.expect_error($$insert into public.capstone_submissions (user_id, track_code, stage, answers, score) values (auth.uid(), 'HDESK', 12, '{}'::jsonb, 90)$$, '42501',
  'a student cannot insert their own HDESK capstone row');
select pg_temp.act_clear();

-- The instructor approves at 82: the record is written from the official grade.
select pg_temp.act_as(2);
select public.record_lab_grade(
  (select id from public.lab_attempts where user_id = 'c2000000-0000-0000-0000-000000000001' and lab_key = 'lab-its-12-capstone'),
  'approved',
  '[{"id":"ranking","label":"Queue ranking","points":10,"earned":8,"justification":"Order close."},{"id":"tickets","label":"The tickets","points":65,"earned":50,"justification":"Two tickets weak."},{"id":"kb","label":"KB article","points":15,"earned":14,"justification":"Fine."},{"id":"afterAction","label":"After-action review","points":10,"earned":10}]'::jsonb);
select pg_temp.act_clear();
select pg_temp.check((select count(*) = 1 from public.capstone_submissions where user_id = 'c2000000-0000-0000-0000-000000000001' and track_code = 'HDESK' and stage = 12),
  'an approved capstone writes one record');
select pg_temp.check((select score = 82 and passed_critical_error_gate and critical_error_count = 0 and rubric_version = 'it-support-capstone-v4'
    and answers->'breakdown' = '{"ranking":8,"tickets":50,"kb":14,"afterAction":10}'::jsonb and answers->'criticalErrors' = '[]'::jsonb
    and not (answers ? 'withdrawn')
  from public.capstone_submissions where user_id = 'c2000000-0000-0000-0000-000000000001' and stage = 12),
  'the record holds the official score 82 and the four official parts, no critical errors');
select pg_temp.check((select (to_jsonb(s) - 'answers') is not null and not (s.answers::text ~* 'reason|key|made-up') from public.capstone_submissions s where s.user_id = 'c2000000-0000-0000-0000-000000000001' and s.stage = 12),
  'the record carries no criterion reason and no key text');
select pg_temp.act_as(1);
select pg_temp.check((select count(*) = 1 from public.capstone_submissions where stage = 12), 'the student reads their own record');
select pg_temp.act_clear();

-- A later correction to "returned" keeps the row, marked withdrawn.
select pg_temp.act_as(2);
select public.record_lab_grade(
  (select id from public.lab_attempts where user_id = 'c2000000-0000-0000-0000-000000000001' and lab_key = 'lab-its-12-capstone'),
  'returned',
  '[{"id":"ranking","label":"Queue ranking","points":10,"earned":4,"justification":"Order."},{"id":"tickets","label":"The tickets","points":65,"earned":30,"justification":"Weak."},{"id":"kb","label":"KB article","points":15,"earned":5,"justification":"Thin."},{"id":"afterAction","label":"After-action review","points":10,"earned":5,"justification":"Thin."}]'::jsonb,
  false, null, null, 'Redo it.', 'Approved by mistake.');
select pg_temp.act_clear();
select pg_temp.check((select count(*) = 1 and bool_and((answers->>'withdrawn')::boolean) and bool_and((answers->>'withdrawnScore')::int = 44)
    and bool_and(score is null and submitted_at is null and passed_critical_error_gate is null)
  from public.capstone_submissions where user_id = 'c2000000-0000-0000-0000-000000000001' and stage = 12),
  'a returned correction keeps the row, marked withdrawn, with no score, no submission time and no passed gate');
select pg_temp.check(not exists (select 1 from public.capstone_scorecard where user_id = 'c2000000-0000-0000-0000-000000000001' and overall_score is not null),
  'and the scorecard no longer counts it');

-- The SOC capstone keeps its own browser insert.
select pg_temp.act_as(3);
insert into public.capstone_submissions (user_id, track_code, stage, answers, score, passed_critical_error_gate)
  values (auth.uid(), 'SOCAN', 12, '{}'::jsonb, 80, true);
select pg_temp.check(true, 'a SOC student can still write their own capstone row');
select pg_temp.act_clear();

-- ------------------------------------------------------------ rubric version 4
-- 20270102081408_hdesk_its12_capstone_v4.sql (2027-01-02), run again from the
-- local migration history: it refuses while a version 3 attempt waits for
-- review, and otherwise retires the version 3 key only.
create temp table m as
  select statements from supabase_migrations.schema_migrations where version = '20270102081408';
select pg_temp.check((select count(*) = 1 and bool_and(cardinality(statements) >= 2) from m), 'the version 4 migration is in the local history');

insert into auth.users (id, instance_id, aud, role, email) values
  ('c2000000-0000-0000-0000-000000000091', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'cap12-v4@test.local');
insert into public.students (student_id, user_id, track_code, is_enrolled, is_admin, is_instructor) values
  ('9900200091-HDESK', 'c2000000-0000-0000-0000-000000000091', 'HDESK', true, false, false);
update public.assessment_answer_keys set is_active = false where track_code = 'HDESK' and lab_key = 'lab-its-12-capstone';
insert into public.assessment_answer_keys (track_code, lab_key, rubric_version, revision, key, note)
  values ('HDESK', 'lab-its-12-capstone', 'it-support-capstone-v3', 990, (select key from k), 'made-up, rolled back');
insert into public.lab_attempts (user_id, track_code, lab_key, state, score, result, rubric_version, scoring_engine_version, started_at, completed_at)
  values ('c2000000-0000-0000-0000-000000000091', 'HDESK', 'lab-its-12-capstone', 'submitted', null,
    '{"kind":"hdesk-prove"}'::jsonb, 'it-support-capstone-v3', 'instructor-review-v1', now(), now());

do $$
declare
  v_stmt text;
  v_refused boolean := false;
begin
  begin
    foreach v_stmt in array (select statements from m) loop execute v_stmt; end loop;
  exception when raise_exception then
    v_refused := sqlerrm like '%waiting for review%';
  end;
  perform pg_temp.check(v_refused, 'refused while a version 3 attempt waits for review');
  perform pg_temp.check((select is_active from public.assessment_answer_keys where lab_key = 'lab-its-12-capstone' and revision = 990),
    'a refused run leaves the version 3 key active');
  -- Reviewed (approved or returned) is no longer waiting.
  update public.lab_attempts set reviewed_at = now() where user_id = 'c2000000-0000-0000-0000-000000000091';
  foreach v_stmt in array (select statements from m) loop execute v_stmt; end loop;
  perform pg_temp.check(not (select is_active from public.assessment_answer_keys where lab_key = 'lab-its-12-capstone' and revision = 990),
    'with nothing waiting, the version 3 key is retired');
  perform pg_temp.check(exists (select 1 from public.lab_attempts where user_id = 'c2000000-0000-0000-0000-000000000091' and rubric_version = 'it-support-capstone-v3'),
    'the version 3 attempt stays');
end $$;

\o
select 'hdesk_its12_prove: all checks passed' as result;
rollback;
