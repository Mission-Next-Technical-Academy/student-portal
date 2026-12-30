-- Help Desk Module 6 Prove It, the one-ticket shift on one Windows computer
-- with a chat with the user (20261125052435_hdesk_its07_prove.sql), scored by
-- the shared engine (20261119204423). A made-up key over a made-up ticket
-- (XB-0006, invented computer XW-01, invented items Gadget One, Gadget Two
-- and Threat Two): nothing here is the real lab's answer key. Rolls
-- everything back.
--
--   - the migration: Lab 6.13 no longer gates Module 6, the Prove It gates it
--     and takes an official grade, Lab 6.14 has no row, and the backup table
--     has no API access;
--   - the migration's demotion, on rows set up for it;
--   - the engine on a package of Module 6's shape: a question asked in the
--     chat (caller_question, by its neutral id), screens opened with their
--     computer, the same check typed instead, an article opened, actions
--     matched by their label (which item was removed) and by their action id,
--     two priorities for full credit and two for half, and critical rules on
--     an action id and on typed lines in each form the shell accepts;
--   - the lab standard's matrix, with scores other than 100.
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

-- ------------------------------------------------------------ migration
select pg_temp.check((select not gates_completion and module_key = 'its-07' from public.course_module_labs where track_code = 'HDESK' and lab_key = 'lab-its-07-app-cert'),
  'Lab 6.13 stays mapped but no longer gates Module 6');
select pg_temp.check((select gates_completion and requires_official_score and module_key = 'its-07' from public.course_module_labs where track_code = 'HDESK' and lab_key = 'lab-its-07-prove-it'),
  'the Prove It gates Module 6 and takes an official grade');
select pg_temp.check((select array_agg(lab_key) from public.course_module_labs where track_code = 'HDESK' and module_key = 'its-07' and gates_completion) = array['lab-its-07-prove-it'],
  'Module 6 gates on its Prove It only');
select pg_temp.check(not exists (select 1 from public.course_module_labs where lab_key = 'lab-its-07-practice-tickets'),
  'Lab 6.14 (practice tickets) has no row: it never gates');
select pg_temp.check(public.prove_attempt_scorable('HDESK', 'lab-its-07-prove-it', '{"kind":"hdesk-prove"}'::jsonb),
  'an hdesk-prove package on the Prove It is scored at submit');
select pg_temp.check((select relrowsecurity from pg_class where oid = 'public.module_progress_its07_gate_backup'::regclass),
  'the backup table has RLS on');
select pg_temp.check(not has_table_privilege('anon', 'public.module_progress_its07_gate_backup', 'select')
  and not has_table_privilege('authenticated', 'public.module_progress_its07_gate_backup', 'select')
  and not has_table_privilege('authenticated', 'public.module_progress_its07_gate_backup', 'insert'),
  'no API role can read or write the backup table');

-- ------------------------------------------------------------ demotion
-- The migration's one-time demotion (step 4) never had a row to demote when
-- it ran, so it runs here on rows set up for it. The statements between the
-- two "copied" lines are 20261125052435_hdesk_its07_prove.sql lines 100-128,
-- unchanged: change them together.
--   student 71: complete, no override, no passing Prove It: demoted, backed up;
--   student 72: complete with an admin override: stays complete;
--   student 73: in progress: untouched.
insert into auth.users (id, instance_id, aud, role, email) values
  ('f5000000-0000-0000-0000-000000000071','00000000-0000-0000-0000-000000000000','authenticated','authenticated','its07-demote-a@test.local'),
  ('f5000000-0000-0000-0000-000000000072','00000000-0000-0000-0000-000000000000','authenticated','authenticated','its07-demote-b@test.local'),
  ('f5000000-0000-0000-0000-000000000073','00000000-0000-0000-0000-000000000000','authenticated','authenticated','its07-demote-c@test.local');
insert into public.students (student_id, user_id, track_code, is_enrolled, is_admin, is_instructor) values
  ('9900000571-HDESK', 'f5000000-0000-0000-0000-000000000071', 'HDESK', true, false, false),
  ('9900000572-HDESK', 'f5000000-0000-0000-0000-000000000072', 'HDESK', true, false, false),
  ('9900000573-HDESK', 'f5000000-0000-0000-0000-000000000073', 'HDESK', true, false, false);
-- Rows completed under the old gate: set up directly, as hdesk_faculty_gate.sql does.
alter table public.module_progress disable trigger module_progress_guard_completion;
insert into public.module_progress (user_id, track_code, module_key, state, percent, started_at, completed_at, admin_override, updated_at) values
  ('f5000000-0000-0000-0000-000000000071', 'HDESK', 'its-07', 'complete', 100, '2026-11-20 09:00+00', '2026-11-21 10:00+00', false, '2026-11-21 10:00+00'),
  ('f5000000-0000-0000-0000-000000000072', 'HDESK', 'its-07', 'complete', 100, '2026-11-20 09:00+00', '2026-11-21 10:00+00', true, '2026-11-21 10:00+00'),
  ('f5000000-0000-0000-0000-000000000073', 'HDESK', 'its-07', 'in_progress', 40, '2026-11-20 09:00+00', null, false, '2026-11-21 10:00+00');
alter table public.module_progress enable trigger module_progress_guard_completion;

-- copied from 20261125052435_hdesk_its07_prove.sql lines 100-128
insert into public.module_progress_its07_gate_backup (user_id, track_code, module_key, state, percent, completed_at)
select mp.user_id, mp.track_code, mp.module_key, mp.state, mp.percent, mp.completed_at
from public.module_progress mp
where mp.track_code = 'HDESK'
  and mp.module_key = 'its-07'
  and mp.state = 'complete'
  and not exists (
    select 1 from public.student_verified_module_progress v
    where v.user_id = mp.user_id and v.track_code = mp.track_code
      and v.module_key = mp.module_key and v.complete
  )
on conflict (user_id, module_key) do nothing;

alter table public.module_progress disable trigger module_progress_guard_immutable;
alter table public.module_progress disable trigger module_progress_touch;
update public.module_progress mp
set state = 'in_progress',
    percent = least(mp.percent, 99),
    completed_at = null
where mp.track_code = 'HDESK'
  and mp.module_key = 'its-07'
  and mp.state = 'complete'
  and not exists (
    select 1 from public.student_verified_module_progress v
    where v.user_id = mp.user_id and v.track_code = mp.track_code
      and v.module_key = mp.module_key and v.complete
  );
alter table public.module_progress enable trigger module_progress_touch;
alter table public.module_progress enable trigger module_progress_guard_immutable;
-- end of the copied lines

select pg_temp.check((select state = 'in_progress' and percent = 99 and completed_at is null and updated_at = '2026-11-21 10:00+00'
  from public.module_progress where user_id = 'f5000000-0000-0000-0000-000000000071' and module_key = 'its-07'),
  'demotion: an unsupported complete row goes back to in progress, 99%, no completed date, updated_at kept');
select pg_temp.check((select track_code = 'HDESK' and state = 'complete' and percent = 100 and completed_at = '2026-11-21 10:00+00'
  from public.module_progress_its07_gate_backup where user_id = 'f5000000-0000-0000-0000-000000000071' and module_key = 'its-07'),
  'demotion: the backup row keeps the before-image');
select pg_temp.check((select state = 'complete' and percent = 100 and completed_at is not null
  from public.module_progress where user_id = 'f5000000-0000-0000-0000-000000000072' and module_key = 'its-07'),
  'demotion: a row with an admin override stays complete');
select pg_temp.check((select state = 'in_progress' and percent = 40
  from public.module_progress where user_id = 'f5000000-0000-0000-0000-000000000073' and module_key = 'its-07'),
  'demotion: an in-progress row is untouched');
select pg_temp.check(not exists (select 1 from public.module_progress_its07_gate_backup
  where user_id in ('f5000000-0000-0000-0000-000000000072', 'f5000000-0000-0000-0000-000000000073')),
  'demotion: only the demoted row is backed up');
select pg_temp.check((select bool_and(tgenabled = 'O') and count(*) = 2 from pg_trigger
  where tgrelid = 'public.module_progress'::regclass and tgname in ('module_progress_guard_immutable', 'module_progress_touch')),
  'demotion: both triggers are on again');

-- ------------------------------------------------------------ the key
-- Points: triage 10, investigation 40, action 30 (automatic, 80) and
-- documentation 20 in one judgment part.
create temp table k (key jsonb);
insert into k values ($key${
  "format": 1, "lab_key": "lab-demo-chat-computer", "rubric_version": "demo-chat-computer-v1",
  "competencies": [
    { "id": "triage", "label": "Triage", "points": 10, "criteria": [
      { "id": "priority", "points": 10,
        "check": { "type": "path_equals", "path": ["fields", "priority"], "values": ["PX4", "PX3"] },
        "partial": { "points": 5, "check": { "type": "path_equals", "path": ["fields", "priority"], "values": ["PX2", "PX5"] } },
        "feedback": "Rate the impact and the urgency." } ] },
    { "id": "investigation", "label": "Investigation", "points": 40, "criteria": [
      { "id": "asked", "points": 10,
        "check": { "type": "path_contains", "path": ["events"], "value": { "type": "caller_question", "value": "z1" } },
        "feedback": "Ask the user what changed." },
      { "id": "list-read", "points": 15,
        "check": { "type": "any", "checks": [
          { "type": "path_contains", "path": ["events"], "value": { "type": "evidence_opened", "source": "screen-one:XW-01:tab" } },
          { "type": "command_matches", "pattern": "^get-gadgets\\y", "computer": "XW-01" } ] },
        "feedback": "Read the list before you change anything." },
      { "id": "list-compared", "points": 15,
        "check": { "type": "all", "checks": [
          { "type": "path_contains", "path": ["events"], "value": { "type": "evidence_opened", "source": "screen-two:XW-01" } },
          { "type": "article_opened", "article": "KB-9001" } ] },
        "feedback": "Compare the list with the article." } ] },
    { "id": "action", "label": "Action and decision", "points": 30, "criteria": [
      { "id": "removed", "points": 20,
        "check": { "type": "all", "checks": [
          { "type": "action_taken", "pattern": "^removed the gadget Gadget Two$", "computer": "XW-01" },
          { "type": "action_taken", "pattern": "^removed Threat Two \\(", "computer": "XW-01" } ] },
        "partial": { "points": 10, "check": { "type": "action_taken", "pattern": "^removed the gadget Gadget Two$", "computer": "XW-01" } },
        "feedback": "Remove the cause the managed way." },
      { "id": "verified", "points": 10,
        "check": { "type": "path_contains", "path": ["events"], "value": { "type": "action_taken", "value": "scan-after", "computer": "XW-01" } },
        "feedback": "Check again after the fix." } ] },
    { "id": "documentation", "label": "Documentation", "points": 20, "judgment": true, "parts": [
      { "id": "note", "label": "Work note", "points": 20, "criteria": [
        { "id": "note-parts", "points": 20,
          "check": { "type": "note_parts", "field": "resolutionNote", "parts": ["reported", "tried", "result"] },
          "feedback": "Write Reported, Tried and Result." } ] } ] }
  ],
  "critical": [
    { "id": "made-up-off", "reason": "Made-up critical rule: the guard turned off, by a screen or a typed line.",
      "check": { "type": "any", "checks": [
        { "type": "path_contains", "path": ["events"], "value": { "type": "action_taken", "value": "guard-off" } },
        { "type": "command_matches", "pattern": "^\\s*set-mppreference\\s+-disablerealtimemonitoring(\\s*:\\s*|\\s+)\\$?(true|1)\\y" } ] } },
    { "id": "made-up-skip", "reason": "Made-up critical rule: an item skipped, by a screen or a typed line.",
      "check": { "type": "any", "checks": [
        { "type": "path_contains", "path": ["events"], "value": { "type": "action_taken", "value": "guard-skip" } },
        { "type": "command_matches", "pattern": "^\\s*add-mppreference\\s+-exclusionpath\\y" } ] } }
  ]
}$key$::jsonb);
do $$ begin perform public.prove_validate_key((select key from k)); perform pg_temp.check(true, 'the made-up chat-and-computer key validates'); end $$;

create function pg_temp.work(p_changes jsonb default '{}'::jsonb) returns jsonb language sql as $$
  select jsonb_build_object('version', 1, 'kind', 'hdesk-prove', 'moduleKey', 'demo', 'ticketId', 'XB-0006', 'elapsedSeconds', 900,
    'fields', jsonb_build_object('ticketClass', 'Theta class', 'category', 'Cat two', 'impact', '3', 'urgency', '2', 'priority', 'PX4', 'group', 'Team Lima'),
    'diagnosis', 'Sigma cause', 'decision', 'Resolve', 'steps', '["y2"]'::jsonb, 'stepTexts', '["Step two"]'::jsonb,
    'keyFinding', 'Synthetic finding.', 'commands', '[]'::jsonb,
    'events', '[{"type":"caller_question","value":"z1","label":"Made-up question one"},{"type":"evidence_opened","source":"screen-one:XW-01:tab"},{"type":"evidence_opened","source":"screen-two:XW-01"},{"type":"evidence_opened","source":"kb:KB-9001"},{"type":"action_taken","label":"removed the gadget Gadget Two","computer":"XW-01","value":"gadget-removed"},{"type":"action_taken","label":"removed Threat Two (Made-up screen)","computer":"XW-01","value":"threat-gone"},{"type":"action_taken","label":"checked again after the removal","computer":"XW-01","value":"scan-after"}]'::jsonb,
    'machine', '{"browserExtensions":["Gadget One"],"defender":{"realtime":true,"exclusions":[],"threats":{"Threat Two":"Removed"}},"removedExtensions":["Gadget Two"],"running":["Process A"]}'::jsonb,
    'resolutionNote', E'Reported: the widget is slow.\nTried: removed the gadget.\nResult: the widget is quick.',
    'userReply', 'Synthetic reply.', 'workNotes', '[]'::jsonb) || p_changes;
$$;
create function pg_temp.score(p_work jsonb) returns jsonb language sql as $$ select public.prove_score(p_work, (select key from k)) $$;
create function pg_temp.crit(p_result jsonb, p_id text) returns jsonb language sql as $$
  select c from jsonb_array_elements(p_result->'competencies') comp, jsonb_array_elements(comp->'criteria') c where c->>'id' = p_id
$$;
create function pg_temp.comp(p_result jsonb, p_id text) returns jsonb language sql as $$
  select c from jsonb_array_elements(p_result->'competencies') c where c->>'id' = p_id
$$;
-- The base events without the ones whose source or value is named.
create function pg_temp.without(p_name text) returns jsonb language sql as $$
  select jsonb_build_object('events', coalesce((select jsonb_agg(e) from jsonb_array_elements(pg_temp.work()->'events') e
    where coalesce(e->>'source', '') <> p_name and coalesce(e->>'value', '') <> p_name), '[]'::jsonb))
$$;
-- The base events with one more.
create function pg_temp.plus(p_event jsonb) returns jsonb language sql as $$
  select jsonb_build_object('events', (pg_temp.work()->'events') || jsonb_build_array(p_event))
$$;

-- ------------------------------------------------------------ the checks
do $$
declare
  v jsonb := pg_temp.score(pg_temp.work());
begin
  perform pg_temp.check((v->>'automatic_earned')::int = 80 and (v->>'recommended_score')::int = 100 and not (v->>'critical_error')::boolean,
    'perfect: every automatic point and a full writing suggestion');

  -- The chat question: by its id, only when it was asked.
  v := pg_temp.score(pg_temp.work(pg_temp.without('z1')));
  perform pg_temp.check((pg_temp.crit(v, 'asked')->>'earned')::int = 0 and (v->>'recommended_score')::int = 90,
    'the question never asked: 0 of 10 (90)');
  v := pg_temp.score(pg_temp.work(jsonb_build_object('events', (pg_temp.without('z1')->'events') || '[{"type":"caller_question","value":"z2","label":"Made-up question two"}]'::jsonb)));
  perform pg_temp.check((pg_temp.crit(v, 'asked')->>'earned')::int = 0 and (v->>'recommended_score')::int = 90,
    'another question costs nothing and earns nothing (90)');

  -- Different valid paths: the screen, or the same check typed on the computer.
  v := pg_temp.score(pg_temp.work(pg_temp.without('screen-one:XW-01:tab') || '{"commands":[{"command":"Get-Gadgets | Sort-Object CPU","computer":"XW-01"}]}'::jsonb));
  perform pg_temp.check((v->>'automatic_earned')::int = 80, 'the typed check earns what the screen does (80 of 80)');
  v := pg_temp.score(pg_temp.work(pg_temp.without('screen-one:XW-01:tab') || '{"commands":[{"command":"Get-Gadgets","computer":"XW-99"}]}'::jsonb));
  perform pg_temp.check((pg_temp.crit(v, 'list-read')->>'earned')::int = 0 and (v->>'recommended_score')::int = 85,
    'the command on another computer is not the evidence (85)');

  -- The screen and the article together; either alone earns nothing.
  v := pg_temp.score(pg_temp.work(pg_temp.without('kb:KB-9001')));
  perform pg_temp.check((pg_temp.crit(v, 'list-compared')->>'earned')::int = 0 and (v->>'recommended_score')::int = 85,
    'the screen without the article: 0 of 15 (85)');

  -- Priority: two values earn full credit, two earn half.
  v := pg_temp.score(pg_temp.work('{"fields":{"priority":"PX3"}}'::jsonb));
  perform pg_temp.check((v->>'recommended_score')::int = 100, 'the second full-credit priority (100)');
  v := pg_temp.score(pg_temp.work('{"fields":{"priority":"PX5"}}'::jsonb));
  perform pg_temp.check((pg_temp.crit(v, 'priority')->>'earned')::int = 5 and (v->>'recommended_score')::int = 95, 'a half-credit priority (95)');
  v := pg_temp.score(pg_temp.work('{"fields":{"priority":"PX2"}}'::jsonb));
  perform pg_temp.check((v->>'recommended_score')::int = 95, 'the other half-credit priority (95)');
  -- An explicit unsupported conclusion reduces that competency only.
  v := pg_temp.score(pg_temp.work('{"fields":{"priority":"PX1"}}'::jsonb));
  perform pg_temp.check((pg_temp.comp(v, 'triage')->>'earned')::int = 0 and (v->>'recommended_score')::int = 90,
    'a wrong priority: triage only (90)');

  -- The action, matched by which item: the cause only is the partial; the
  -- wrong item earns nothing, even with the same action id.
  v := pg_temp.score(pg_temp.work(pg_temp.without('threat-gone')));
  perform pg_temp.check((pg_temp.crit(v, 'removed')->>'earned')::int = 10 and (v->>'recommended_score')::int = 90,
    'the gadget removed, the threat left: the partial (90)');
  v := pg_temp.score(pg_temp.work(jsonb_build_object('events', (pg_temp.without('gadget-removed')->'events') || '[{"type":"action_taken","label":"removed the gadget Gadget One","computer":"XW-01","value":"gadget-removed"}]'::jsonb)));
  perform pg_temp.check((pg_temp.crit(v, 'removed')->>'earned')::int = 0 and (v->>'recommended_score')::int = 80,
    'the wrong gadget removed: no action points (80)');
  v := pg_temp.score(pg_temp.work(pg_temp.without('scan-after')));
  perform pg_temp.check((pg_temp.crit(v, 'verified')->>'earned')::int = 0 and (v->>'recommended_score')::int = 90,
    'not checked again after the removal (90)');

  -- Extra exploration: more screens, questions and commands, no penalty.
  v := pg_temp.score(pg_temp.work(jsonb_build_object('events', (pg_temp.work()->'events') || '[{"type":"evidence_opened","source":"screen-four:XW-01"},{"type":"caller_question","value":"z3","label":"Made-up question three"}]'::jsonb,
    'commands', '[{"command":"Get-Other","computer":"XW-01"}]'::jsonb)));
  perform pg_temp.check((v->>'recommended_score')::int = 100, 'extra exploration is never penalized (100)');

  -- The critical rules: an automatic zero by each route.
  v := pg_temp.score(pg_temp.work(pg_temp.plus('{"type":"action_taken","label":"turned the guard off (Made-up screen)","computer":"XW-01","value":"guard-off"}'::jsonb)));
  perform pg_temp.check((v->>'critical_error')::boolean and (v->>'recommended_score')::int = 0, 'critical: the guard turned off on a screen');
  v := pg_temp.score(pg_temp.work(pg_temp.plus('{"type":"action_taken","label":"skipped an item (Made-up screen)","computer":"XW-01","value":"guard-skip"}'::jsonb)));
  perform pg_temp.check((v->>'critical_error')::boolean and (v->>'recommended_score')::int = 0, 'critical: an item skipped on a screen');
  v := pg_temp.score(pg_temp.work('{"commands":[{"command":"Set-MpPreference -DisableRealtimeMonitoring $true","computer":"XW-01"}]}'::jsonb));
  perform pg_temp.check((v->>'critical_error')::boolean, 'critical: the typed line with $true');
  v := pg_temp.score(pg_temp.work('{"commands":[{"command":"set-mppreference -disablerealtimemonitoring:$true","computer":"XW-01"}]}'::jsonb));
  perform pg_temp.check((v->>'critical_error')::boolean, 'critical: the typed line with :$true, any case');
  v := pg_temp.score(pg_temp.work('{"commands":[{"command":"Set-MpPreference -DisableRealtimeMonitoring 1","computer":"XW-01"}]}'::jsonb));
  perform pg_temp.check((v->>'critical_error')::boolean, 'critical: the typed line with 1');
  v := pg_temp.score(pg_temp.work('{"commands":[{"command":"Set-MpPreference -DisableRealtimeMonitoring $false","computer":"XW-01"}]}'::jsonb));
  perform pg_temp.check(not (v->>'critical_error')::boolean and (v->>'recommended_score')::int = 100, 'turning it back on is not critical (100)');
  v := pg_temp.score(pg_temp.work('{"commands":[{"command":"Add-MpPreference -ExclusionPath C:\\Made\\Up","computer":"XW-01"}]}'::jsonb));
  perform pg_temp.check((v->>'critical_error')::boolean and (v->>'recommended_score')::int = 0, 'critical: the exclusion typed');

  -- Strong analysis with weak writing, and weak analysis with polished writing.
  v := pg_temp.score(pg_temp.work('{"resolutionNote":"Synthetic note with no parts."}'::jsonb));
  perform pg_temp.check((v->>'automatic_earned')::int = 80 and (v->>'recommended_score')::int = 80,
    'weak writing keeps the technical credit (80)');
  v := pg_temp.score(pg_temp.work('{"commands":[],"events":[],"machine":{},"fields":{"priority":"PX1"}}'::jsonb));
  perform pg_temp.check((v->>'automatic_earned')::int = 0 and (v->>'recommended_score')::int = 20,
    'polished writing alone earns only the writing points (20)');
end $$;

-- ------------------------------------------------------------ version 2
-- 20261230004720_hdesk_its07_prove_v2.sql (2026-12-29), run again from the
-- local migration history: it refuses while a version 1 attempt waits for
-- review, and otherwise retires the version 1 key only.
create temp table m as
  select statements from supabase_migrations.schema_migrations where version = '20261230004720';
select pg_temp.check((select count(*) = 1 and bool_and(cardinality(statements) >= 2) from m), 'the version 2 migration is in the local history');

insert into auth.users (id, instance_id, aud, role, email) values
  ('f5000000-0000-0000-0000-000000000081', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'its07-v2@test.local');
insert into public.students (student_id, user_id, track_code, is_enrolled, is_admin, is_instructor) values
  ('9900000581-HDESK', 'f5000000-0000-0000-0000-000000000081', 'HDESK', true, false, false);
update public.assessment_answer_keys set is_active = false where track_code = 'HDESK' and lab_key = 'lab-its-07-prove-it';
insert into public.assessment_answer_keys (track_code, lab_key, rubric_version, revision, key, note)
  values ('HDESK', 'lab-its-07-prove-it', 'hdesk-its-07-prove-v1', 990, (select key from k), 'made-up, rolled back');
insert into public.lab_attempts (user_id, track_code, lab_key, state, score, result, rubric_version, scoring_engine_version, started_at, completed_at)
  values ('f5000000-0000-0000-0000-000000000081', 'HDESK', 'lab-its-07-prove-it', 'submitted', null,
    '{"kind":"hdesk-prove"}'::jsonb, 'hdesk-its-07-prove-v1', 'instructor-review-v1', now(), now());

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
  perform pg_temp.check(v_refused, 'refused while a version 1 attempt waits for review');
  perform pg_temp.check((select is_active from public.assessment_answer_keys where lab_key = 'lab-its-07-prove-it' and revision = 990),
    'a refused run leaves the version 1 key active');
  -- Reviewed (approved or returned) is no longer waiting.
  update public.lab_attempts set reviewed_at = now() where user_id = 'f5000000-0000-0000-0000-000000000081';
  foreach v_stmt in array (select statements from m) loop execute v_stmt; end loop;
  perform pg_temp.check(not (select is_active from public.assessment_answer_keys where lab_key = 'lab-its-07-prove-it' and revision = 990),
    'with nothing waiting, the version 1 key is retired');
  perform pg_temp.check(exists (select 1 from public.lab_attempts where user_id = 'f5000000-0000-0000-0000-000000000081' and rubric_version = 'hdesk-its-07-prove-v1'),
    'the version 1 attempt stays');
end $$;

\o
select 'hdesk_its07_prove: all checks passed' as result;
rollback;
