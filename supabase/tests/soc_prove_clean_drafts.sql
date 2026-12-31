-- SOC draft cleanup (*_soc_prove_clean_drafts.sql). Made-up drafts, rolled back.
-- Run against the local stack:  bin/db-security-check.sh
\set ON_ERROR_STOP on
\o /dev/null
begin;
insert into auth.users (id, instance_id, aud, role, email) values
  ('f4000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','soc-draft-1@test.local'),
  ('f4000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','soc-draft-2@test.local');
insert into public.students (student_id, user_id, track_code, is_enrolled, is_admin, is_instructor) values
  ('9900000181-SOCAN', 'f4000000-0000-0000-0000-000000000001', 'SOCAN', true, false, false),
  ('9900000182-HDESK', 'f4000000-0000-0000-0000-000000000002', 'HDESK', true, false, false);
insert into public.site_sessions (user_id, auth_session_id) values ('f4000000-0000-0000-0000-000000000001', 'e5000000-0000-0000-0000-000000000001');
create function pg_temp.check(p_ok boolean, p_label text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_label; end if;
  raise notice 'ok   %', p_label;
end $$;
create function pg_temp.old() returns jsonb language sql as $$
  select '{"notes":"My note","attempts":2,"submitted":true,"score":41,"bestScore":41,"breakdown":[{"id":"x"}],"feedback":["x"],"assessmentScore":{"score":41},
    "quiz":{"score":90},"reviewPayload":{"caseId":"C","revision":2,"score":41,"criteria":[1],"intelligenceVerdicts":[{"indicatorId":"i","decision":"benign","assessment":"correct","points":3}]},
    "caseRecord":{"notes":"Ticket","score":41,"feedback":["x"],"reviewPayload":{"scenarioId":"S","passed":false}},
    "assessmentAttempts":[{"revision":1,"score":41,"review":{},"caseRecord":{"notes":"First","score":41}},7]}'::jsonb;
$$;
create function pg_temp.new() returns jsonb language sql as $$
  select '{"notes":"My note","attempts":2,"submitted":true,"quiz":{"score":90},
    "reviewPayload":{"caseId":"C","revision":2,"intelligenceVerdicts":[{"indicatorId":"i","decision":"benign"}]},
    "caseRecord":{"notes":"Ticket","reviewPayload":{"scenarioId":"S"}},
    "assessmentAttempts":[{"revision":1,"caseRecord":{"notes":"First"}}]}'::jsonb;
$$;

select pg_temp.check(public.soc_prove_clean_draft(pg_temp.old()) = pg_temp.new(), 'a draft loses only the listed score fields');
select pg_temp.check(public.soc_prove_clean_draft(pg_temp.new()) = pg_temp.new(), 'cleaning twice changes nothing');
select pg_temp.check((select bool_and(public.soc_prove_clean_case_state(m, jsonb_build_object(d, pg_temp.old(), 'other-lab-v1', pg_temp.old())) = jsonb_build_object(d, pg_temp.new(), 'other-lab-v1', pg_temp.old()))
  from (values ('soc-03','m03-siem-signal-room-v1'),('soc-04','m04-detection-enrichment-v1'),('soc-05','m05-endpoint-chain-v1'),('soc-07','m07-network-email-investigation-v1'),
    ('soc-08','m08-exposure-prioritization-v1'),('soc-09','m09-proportional-response-v1'),('soc-10','m10-assessment-lab-v2'),('soc-11','m11-executive-report-v1'),('soc-12','m12-integrated-capstone-v1')) v(m, d)),
  'each module: its Prove It draft is cleaned, a sibling lab is not');
select pg_temp.check(public.soc_prove_clean_case_state('soc-01', jsonb_build_object('m01-first-soc-alert-v2', pg_temp.old() || jsonb_build_object('lab2', pg_temp.old())))
  = jsonb_build_object('m01-first-soc-alert-v2', pg_temp.old() || jsonb_build_object('lab2', pg_temp.new())), 'Module 1: only the Prove It record; practice scores stay');
select pg_temp.check(public.soc_prove_clean_case_state('soc-06', jsonb_build_object('m06-hypothesis-hunt-v1', pg_temp.old() || jsonb_build_object('independentLab', pg_temp.old())))
  = jsonb_build_object('m06-hypothesis-hunt-v1', pg_temp.old() || jsonb_build_object('independentLab', pg_temp.new())), 'Module 6: only the Prove It record');
select pg_temp.check(public.soc_prove_clean_case_state('soc-12', '{"m12-integrated-capstone-v1":{"criticalErrors":["x"],"notes":"n"}}') = '{"m12-integrated-capstone-v1":{"notes":"n"}}', 'Module 12: critical errors go too');
select pg_temp.check((select bool_and(public.soc_prove_clean_case_state(m, s) is not distinct from s) from (values
  ('soc-02', jsonb_build_object('m02-console-guide-v1', pg_temp.old())), ('its-03', jsonb_build_object('m03-siem-signal-room-v1', pg_temp.old())),
  ('soc-03', '{}'::jsonb), ('soc-03', null), ('soc-03', '{"m03-siem-signal-room-v1":null}'), ('soc-01', '{"m01-first-soc-alert-v2":{"lab2":[]}}'), ('soc-04', '[]')) v(m, s)),
  'other modules, empty and odd drafts are returned as they are');

-- The guard, as a student's old tab would save.
insert into public.module_progress (user_id, track_code, module_key, state) values ('f4000000-0000-0000-0000-000000000001', 'SOCAN', 'soc-03', 'in_progress');
select set_config('request.jwt.claims', '{"sub":"f4000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"e5000000-0000-0000-0000-000000000001"}', true);
set local role authenticated;
update public.module_progress set case_state = jsonb_build_object('m03-siem-signal-room-v1', pg_temp.old()) where user_id = auth.uid() and module_key = 'soc-03';
select pg_temp.check((select case_state = jsonb_build_object('m03-siem-signal-room-v1', pg_temp.new()) from public.module_progress where user_id = auth.uid() and module_key = 'soc-03'), 'guard: an old tab saves the work, not the score');
insert into public.module_progress (user_id, track_code, module_key, state, case_state) values (auth.uid(), 'SOCAN', 'soc-04', 'in_progress', jsonb_build_object('m04-detection-enrichment-v1', pg_temp.old()));
select pg_temp.check((select case_state = jsonb_build_object('m04-detection-enrichment-v1', pg_temp.new()) from public.module_progress where user_id = auth.uid() and module_key = 'soc-04'), 'guard: the first save too');
reset role;
select set_config('request.jwt.claims', '', true);
insert into public.module_progress (user_id, track_code, module_key, state, case_state) values ('f4000000-0000-0000-0000-000000000002', 'HDESK', 'its-03', 'in_progress', jsonb_build_object('m03-siem-signal-room-v1', pg_temp.old()));
select pg_temp.check((select case_state = jsonb_build_object('m03-siem-signal-room-v1', pg_temp.old()) from public.module_progress where user_id = 'f4000000-0000-0000-0000-000000000002'), 'guard: other tracks are untouched');
select pg_temp.check((select tgenabled = 'O' from pg_trigger where tgrelid = 'public.module_progress'::regclass and tgname = 'module_progress_touch'), 'the last-updated trigger is on again');
rollback;
\o
\echo 'soc_prove_clean_drafts: all checks passed'
