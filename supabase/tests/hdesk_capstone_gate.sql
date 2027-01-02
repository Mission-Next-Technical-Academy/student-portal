-- Help Desk capstone gate (20261130180000_hdesk_capstone_gate.sql): Module 12
-- opens only when every part of Modules 1 to 11 is complete. Neutral values
-- only: no answer key. Rolls everything back.
--
--   - the list: 93 readings, 38 checks, 24 labs, 11 Prove Its, 18 guided lab
--     parts and 54 practice tickets, one row each;
--   - the parts and tickets (20270102041500, added 2026-12-30): an attempt's
--     result.parts is what counts, across any of the student's attempts;
--   - Module 1's A+ items (20261227191237, added 2026-12-27) and Module 5's
--     (20261228024538, added 2026-12-27): a student missing one is told by its
--     label, and no other module's row changed;
--   - Module 4's A+ items (20261228230500, added 2026-12-28): its nine new rows
--     and new lab numbers;
--   - a student missing one item of each kind sees exactly that item;
--   - a Prove It waiting for the instructor, and one sent back, say so;
--   - a complete student has an empty list;
--   - an admin module override counts every item of that module as met;
--   - who may ask: only the student, an admin, the Help Desk instructor;
--   - the trigger refuses a Help Desk Module 12 attempt while items are missing,
--     lets a complete student in, and leaves the SOC capstone alone.
--
-- Run against the local stack:  bin/db-security-check.sh

\set ON_ERROR_STOP on
\o /dev/null
begin;

insert into auth.users (id, instance_id, aud, role, email)
  select ('c1000000-0000-0000-0000-00000000000' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'capgate-' || n || '@test.local'
  from generate_series(1, 9) n;
-- 1 complete, 2 missing a reading, 3 missing a check, 4 missing a lab, 5 Prove It
-- waiting, 6 Prove It returned, 7 complete but for Module 4 (override), 8 the
-- Help Desk instructor, 9 the SOC instructor. 10 (below) is an admin, 11 SOC student.
insert into public.students (student_id, user_id, track_code, is_enrolled, is_admin, is_instructor)
  select '9900100' || lpad(n::text, 3, '0') || '-HDESK', ('c1000000-0000-0000-0000-00000000000' || n)::uuid, 'HDESK', true, false, false
  from generate_series(1, 7) n;
insert into public.students (student_id, user_id, track_code, is_enrolled, is_admin, is_instructor) values
  ('9900100008-HDINST', 'c1000000-0000-0000-0000-000000000008', 'HDINST', true, false, true),
  ('9900100009-SOCANINST', 'c1000000-0000-0000-0000-000000000009', 'SOCANINST', true, false, true);
insert into auth.users (id, instance_id, aud, role, email) values
  ('c1000000-0000-0000-0000-000000000010', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'capgate-10@test.local'),
  ('c1000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'capgate-11@test.local'),
  -- 12 misses one part and one ticket; 13 has an old attempt with no parts.
  ('c1000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'capgate-12@test.local'),
  ('c1000000-0000-0000-0000-000000000013', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'capgate-13@test.local');
insert into public.students (student_id, user_id, track_code, is_enrolled, is_admin, is_instructor) values
  ('9900100010-ADMIN', 'c1000000-0000-0000-0000-000000000010', 'ADMIN', true, true, false),
  ('9900100011-SOCAN', 'c1000000-0000-0000-0000-000000000011', 'SOCAN', true, false, false),
  ('9900100012-HDESK', 'c1000000-0000-0000-0000-000000000012', 'HDESK', true, false, false),
  ('9900100013-HDESK', 'c1000000-0000-0000-0000-000000000013', 'HDESK', true, false, false);
insert into public.faculty_course_assignments (user_id, track_code) values
  ('c1000000-0000-0000-0000-000000000008', 'HDESK'),
  ('c1000000-0000-0000-0000-000000000009', 'SOCAN');
insert into public.site_sessions (user_id, auth_session_id)
  select ('c1000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, ('e2000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
  from generate_series(1, 13) n;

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
create function pg_temp.act_as(p_n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', 'c1000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'), 'role', 'authenticated', 'session_id', 'e2000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::text, true);
  execute 'set local role authenticated';
end $$;
create function pg_temp.act_clear() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end $$;
create function pg_temp.uid(p_n int) returns uuid language sql as $$
  select ('c1000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid;
$$;
-- Writes one value into module_progress.case_state, creating the levels above it.
create function pg_temp.put(p_user uuid, p_module text, p_path text[], p_val jsonb) returns void language plpgsql as $$
declare v_doc jsonb; k int;
begin
  insert into public.module_progress (user_id, track_code, module_key, state) values (p_user, 'HDESK', p_module, 'in_progress')
    on conflict (user_id, module_key) do nothing;
  select coalesce(case_state, '{}'::jsonb) into v_doc from public.module_progress where user_id = p_user and module_key = p_module;
  for k in 1..array_length(p_path, 1) - 1 loop
    if v_doc #> p_path[1:k] is null then v_doc := jsonb_set(v_doc, p_path[1:k], '{}'::jsonb); end if;
  end loop;
  v_doc := jsonb_set(v_doc, p_path, p_val);
  update public.module_progress set case_state = v_doc where user_id = p_user and module_key = p_module;
end $$;
-- Everything done for one student except the skipped items (item_keys). A lab's
-- one attempt lists every part and ticket of that lab in result.parts.
create function pg_temp.build(p_user uuid, p_skip text, p_skip_module text default null, p_also_skip text default null) returns void language plpgsql as $$
declare i record; v_attempt uuid;
begin
  for i in select * from public.hdesk_capstone_gate_items
    where item_key is distinct from p_skip and item_key is distinct from p_also_skip
      and module_key is distinct from p_skip_module and kind not in ('part', 'ticket') order by sort loop
    if i.kind = 'reading' then
      perform pg_temp.put(p_user, i.module_key, i.state_path, to_jsonb('2026-11-26T10:00:00.000Z'::text));
    elsif i.kind = 'check' then
      perform pg_temp.put(p_user, i.module_key, i.state_path, 'true'::jsonb);
    elsif i.kind = 'lab' then
      insert into public.lab_attempts (user_id, track_code, lab_key, state, result, started_at, completed_at)
        values (p_user, 'HDESK', i.item_key, 'complete', jsonb_build_object('parts', (
          select coalesce(jsonb_agg(split_part(p.item_key, ':', 2)), '[]'::jsonb) from public.hdesk_capstone_gate_items p
          where p.kind in ('part', 'ticket') and split_part(p.item_key, ':', 1) = i.item_key
            and p.item_key is distinct from p_skip and p.item_key is distinct from p_also_skip)), now(), now());
    else
      -- Approved by the instructor with an official score of 85.
      insert into public.lab_attempts (user_id, track_code, lab_key, state, result, started_at, completed_at, reviewed_at, reviewed_by, redo_requested)
        values (p_user, 'HDESK', i.item_key, 'complete', '{"kind":"hdesk-prove"}'::jsonb, now(), now(), now(), pg_temp.uid(8), false)
        returning id into v_attempt;
      insert into public.lab_attempt_grades (lab_attempt_id, decision, official_score, created_by)
        values (v_attempt, 'approved', 85, pg_temp.uid(8));
    end if;
  end loop;
end $$;
create function pg_temp.left_keys(p_user uuid) returns text[] language sql as $$
  select coalesce(array_agg(item_key order by sort), array[]::text[]) from public.hdesk_capstone_gate_missing_for(p_user);
$$;
grant execute on all functions in schema pg_temp to authenticated, anon;

-- ------------------------------------------------------------ the list
select pg_temp.check((select count(*) from public.hdesk_capstone_gate_items where kind = 'reading') = 93, '93 readings');
select pg_temp.check((select count(*) from public.hdesk_capstone_gate_items where kind = 'part') = 18, '18 guided lab parts');
select pg_temp.check((select count(*) from public.hdesk_capstone_gate_items where kind = 'ticket') = 54, '54 practice tickets');
select pg_temp.check(not exists (select 1 from public.hdesk_capstone_gate_items i where i.kind in ('part', 'ticket')
  and not exists (select 1 from public.hdesk_capstone_gate_items l where l.kind = 'lab' and l.module_key = i.module_key
    and l.item_key = split_part(i.item_key, ':', 1) and split_part(l.label, ' · ', 1) = split_part(i.label, ' · ', 1))),
  'every part and ticket belongs to a lab row of its module and carries that lab''s number');
select pg_temp.expect_error($$insert into public.hdesk_capstone_gate_items (module_key, module_number, kind, item_key, label, link, sort) values ('its-01', 1, 'other', 'x', 'x', '#', 1)$$, '23514', 'an unknown kind is still refused');
select pg_temp.check((select count(*) from public.hdesk_capstone_gate_items where kind = 'check') = 38, '38 checks');
select pg_temp.check((select count(*) from public.hdesk_capstone_gate_items where kind = 'lab') = 24, '24 guided labs and practice sets');
select pg_temp.check((select count(*) from public.hdesk_capstone_gate_items where kind = 'prove') = 11, '11 Prove Its');
select pg_temp.check((select count(distinct module_key) from public.hdesk_capstone_gate_items) = 11, 'Modules 1 to 11 only');
select pg_temp.check(not exists (select 1 from public.hdesk_capstone_gate_items where module_key = 'its-12'), 'Module 12 is not in its own gate');
select pg_temp.check(not exists (select 1 from public.hdesk_capstone_gate_items where item_key = 'lab-its-01-lms-validation'), 'the retired lab is not an item');
select pg_temp.check(exists (select 1 from public.hdesk_capstone_gate_items where item_key = 'lab-its-02-vm-build')
  and exists (select 1 from public.hdesk_capstone_gate_items where item_key = 'lab-its-02-vm-snapshot-server'), 'Module 4''s two ungraded VM labs are items');
select pg_temp.check(not exists (select 1 from public.hdesk_capstone_gate_items i
  where i.kind = 'lab' and not exists (select 1 from public.hdesk_capstone_gate_items p where p.kind = 'prove' and p.module_key = i.module_key)), 'every module with a lab has a Prove It');
select pg_temp.check(not exists (select 1 from public.hdesk_capstone_gate_items i
  where i.kind = 'prove' and not exists (select 1 from public.course_module_labs c where c.track_code = 'HDESK' and c.lab_key = i.item_key and c.gates_completion and c.requires_official_score)),
  'every Prove It item is a lab that gates completion with an official score');

-- The Prove It item reads the verified-progress view, which needs every gating lab of
-- the module approved: so the Prove It must be the only lab that gates its module.
select pg_temp.check(not exists (select 1 from public.course_module_labs c
  where c.track_code = 'HDESK' and c.gates_completion and c.module_key in (select module_key from public.hdesk_capstone_gate_items)
    and c.lab_key not in (select item_key from public.hdesk_capstone_gate_items where kind = 'prove')),
  'no lab other than the Prove It gates Modules 1 to 11');

-- ------------------------------------------------------------ one missing item of each kind
select pg_temp.build(pg_temp.uid(1), null);
select pg_temp.build(pg_temp.uid(2), 'its-10-reading-2');
select pg_temp.build(pg_temp.uid(3), 'hardwareCheckCompleted');
select pg_temp.build(pg_temp.uid(4), 'lab-its-01-practice-tickets');
select pg_temp.build(pg_temp.uid(5), 'lab-its-08-prove-it');
select pg_temp.build(pg_temp.uid(6), 'lab-its-05-prove-it');

select pg_temp.check(pg_temp.left_keys(pg_temp.uid(1)) = array[]::text[], 'a complete student has nothing left');
select pg_temp.check(pg_temp.left_keys(pg_temp.uid(2)) = array['its-10-reading-2'], 'missing one reading: that reading');
select pg_temp.check(pg_temp.left_keys(pg_temp.uid(3)) = array['hardwareCheckCompleted'], 'missing one check: that check');
select pg_temp.check(pg_temp.left_keys(pg_temp.uid(4)) = array['lab-its-01-practice-tickets'], 'missing one practice set: that set');

-- A check flag that is not true, and a reading with an empty date, do not count.
select pg_temp.put(pg_temp.uid(1), 'its-03', array['its03-page-v1', 'checkCompleted'], 'false'::jsonb);
select pg_temp.put(pg_temp.uid(1), 'its-03', array['its-03-readings-v1', 'readings', 'its-03-reading-1'], to_jsonb(''::text));
select pg_temp.check(pg_temp.left_keys(pg_temp.uid(1)) = array['its-03-reading-1', 'checkCompleted'], 'a false flag and an empty date do not count');
select pg_temp.put(pg_temp.uid(1), 'its-03', array['its03-page-v1', 'checkCompleted'], 'true'::jsonb);
select pg_temp.put(pg_temp.uid(1), 'its-03', array['its-03-readings-v1', 'readings', 'its-03-reading-1'], to_jsonb('2026-11-26T10:00:00.000Z'::text));
select pg_temp.check(pg_temp.left_keys(pg_temp.uid(1)) = array[]::text[], 'and the complete student is complete again');

-- A Prove It nobody has sent: missing. Sent and unreviewed: waiting. Sent back: returned.
select pg_temp.check((select status = 'missing' from public.hdesk_capstone_gate_missing_for(pg_temp.uid(5)) where item_key = 'lab-its-08-prove-it'), 'a Prove It not sent says missing');
insert into public.lab_attempts (user_id, track_code, lab_key, state, result, started_at, completed_at)
  values (pg_temp.uid(5), 'HDESK', 'lab-its-08-prove-it', 'submitted', '{"kind":"hdesk-prove"}'::jsonb, now(), now());
select pg_temp.check((select status = 'waiting' from public.hdesk_capstone_gate_missing_for(pg_temp.uid(5)) where item_key = 'lab-its-08-prove-it'), 'a Prove It waiting for the instructor says waiting');
select pg_temp.check(pg_temp.left_keys(pg_temp.uid(5)) = array['lab-its-08-prove-it'], 'and nothing else is left');
insert into public.lab_attempts (user_id, track_code, lab_key, state, result, started_at, completed_at, reviewed_at, reviewed_by, redo_requested)
  values (pg_temp.uid(6), 'HDESK', 'lab-its-05-prove-it', 'submitted', '{"kind":"hdesk-prove"}'::jsonb, now(), now(), now(), pg_temp.uid(8), true);
select pg_temp.check((select status = 'returned' from public.hdesk_capstone_gate_missing_for(pg_temp.uid(6)) where item_key = 'lab-its-05-prove-it'), 'a Prove It sent back says returned');
select pg_temp.check(pg_temp.left_keys(pg_temp.uid(6)) = array['lab-its-05-prove-it'], 'and it is the only item left');

-- ------------------------------------------------------------ Module 1's A+ items (2026-12-27)
-- Module 1's twelve rows, each with the label and action students see.
select pg_temp.check((select array_agg(item_key || '|' || label || '|' || coalesce(action, '') order by sort)
  from public.hdesk_capstone_gate_items where module_key = 'its-01') = array[
    'its-01-reading-1|Reading 1|Mark as done', 'its-01-reading-2|Reading 2|Mark as done', 'its-01-reading-3|Reading 3|Mark as done',
    'its-01-reading-4|Reading 4|Mark as done', 'its-01-reading-5|Reading 5|Mark as done',
    'orientationCheckCompleted|Orientation check|Pass at 100%', 'learnCheckCompleted|Knowledge check|Pass at 70%',
    'aplusCheckCompleted|Knowledge check (A+ questions)|Pass at 70%', 'aplusCore2CheckCompleted|A+ check|Pass at 70%',
    'lab-its-01-ticket-triage|Lab 1.8 · Guided lab|Submit', 'lab-its-01-practice-tickets|Lab 1.9 · Practice tickets|Submit',
    'lab-its-01-prove-it|Prove It|'
  ], 'Module 1 has its twelve items, correctly labeled');
-- The other nine modules (not Module 1 or 5) keep the rows the seed gave them;
-- Module 2 (its-10) gained its four A+ rows (2026-12-28).
-- Module 3 (its-11) gained its three A+ rows (2026-12-28).
-- Module 4 (its-02) gained its nine A+ rows (2026-12-28).
-- Module 6 (its-07) gained its eight A+ rows (2026-12-29).
-- Module 10 (its-08) gained its four A+ rows (2026-12-30).
-- Module 9 (its-04) gained its six A+ rows (2026-12-30).
-- Module 8 (its-06) gained its seven A+ rows (2026-12-30).
-- Module 7 (its-05) gained its nine A+ rows (2026-12-29).
-- Module 11 (its-09) gained its seven A+ rows (2026-12-30).
-- Every module but 1 gained its parts and tickets (2026-12-30).
select pg_temp.check((select count(*) from public.hdesk_capstone_gate_items where module_key not in ('its-01', 'its-03')) = 201, 'no other module gained or lost a row');
select pg_temp.check((select array_agg(module_key || ':' || n order by module_number) from (
    select module_key, module_number, count(*) as n from public.hdesk_capstone_gate_items where module_key not in ('its-01', 'its-03') group by 1, 2) c)
  = array['its-10:16', 'its-11:13', 'its-02:35', 'its-07:23', 'its-05:28', 'its-06:26', 'its-04:24', 'its-08:16', 'its-09:20'],
  'each of the other modules has its own row count');
-- Their labels, actions and links keep the seed's forms, and each check its own words.
select pg_temp.check(not exists (select 1 from public.hdesk_capstone_gate_items i where i.module_key not in ('its-01', 'its-03') and (
    i.link <> '#/program/it-support/module/' || i.module_number
    or (i.kind = 'reading' and (i.label <> 'Reading ' || regexp_replace(i.item_key, '^.*-reading-', '') or i.action <> 'Mark as done'))
    or (i.kind = 'lab' and (i.action <> 'Submit' or (i.module_key not in ('its-10', 'its-11') and i.label !~ ('^Lab ' || i.module_number || '[.][0-9]+ · '))))
    or (i.kind in ('part', 'ticket') and (i.action <> 'Finish' or i.label !~ ('^Lab ' || i.module_number || '[.][0-9]+ · ')))
    or (i.kind = 'prove' and (i.label <> 'Prove It' or i.action is not null)))), 'their readings, labs and Prove Its are as seeded');
select pg_temp.check((select array_agg(module_key || '|' || item_key || '|' || label || '|' || action order by module_number, sort)
  from public.hdesk_capstone_gate_items where module_key not in ('its-01', 'its-03') and kind = 'check') = array[
    'its-10|checkCompleted|Knowledge check|Pass at 70%', 'its-10|aplusCore2CheckCompleted|A+ check|Pass at 70%',
    'its-11|checkCompleted|Knowledge check|Pass at 70%', 'its-11|aplusCore2CheckCompleted|A+ check|Pass at 70%',
    'its-02|buildCheckCompleted|Virtual machines check|Pass at 70%', 'its-02|hardwareCheckCompleted|Hardware check|Pass at 70%', 'its-02|aplusCheckCompleted|A+ check: Core 1 review|Pass at 70%',
    'its-02|aplusSetupCheckCompleted|A+ check: OS setup and safety|Pass at 70%', 'its-02|aplusHardwareCheckCompleted|A+ check: Hardware and printers|Pass at 70%',
    'its-07|checkCompleted|Knowledge check|Pass at 70%',
    'its-07|aplusMalwareCheckCompleted|A+ check: Malware|Pass at 70%', 'its-07|aplusSoftwareCheckCompleted|A+ check: Software and hardening|Pass at 70%',
    'its-05|learnCheckCompleted|Knowledge check|Pass at 70%', 'its-05|aplusCheckCompleted|A+ check: Servers, DNS and DHCP|Pass at 70%',
    'its-05|aplusSecurityCheckCompleted|A+ check: Windows security|Pass at 70%', 'its-05|aplusChangeCheckCompleted|A+ check: Change, backup and scripting|Pass at 70%',
    'its-06|learnCheckCompleted|Knowledge check|Pass at 70%', 'its-06|aplusCheckCompleted|A+ check: Phone networks and cloud|Pass at 70%',
    'its-06|aplusCloudCheckCompleted|A+ check: Cloud tools and securing phones|Pass at 70%', 'its-06|aplusPhoneCheckCompleted|A+ check: Phone troubleshooting|Pass at 70%',
    'its-04|learnCheckCompleted|Knowledge check|Pass at 70%', 'its-04|aplusCheckCompleted|A+ check: Core 1 networking|Pass at 70%',
    'its-04|aplusSpeedsCheckCompleted|A+ check: Speeds, distances and power|Pass at 70%', 'its-04|aplusWindowsNetCheckCompleted|A+ check: Windows networking and security|Pass at 70%',
    'its-08|learnCheckCompleted|Knowledge check|Pass at 70%', 'its-08|aplusCheckCompleted|A+ check: Ports, power and displays|Pass at 70%',
    'its-08|aplusRemoteCheckCompleted|A+ check: Remote access and environment|Pass at 70%',
    'its-09|securityCheckCompleted|Security check|Pass at 70%', 'its-09|escalationCheckCompleted|Escalation check|Pass at 70%',
    'its-09|aplusMeasuresCheckCompleted|A+ check: Security measures|Pass at 70%',
    'its-09|aplusThreatsCheckCompleted|A+ check: Threats, evidence and disposal|Pass at 70%'
  ], 'and their checks are as seeded');
-- The complete student loses one new item at a time: told about it, by its label, and nothing else.
create function pg_temp.missing_labels(p_user uuid) returns text[] language sql as $$
  select coalesce(array_agg(label order by sort), array[]::text[]) from public.hdesk_capstone_gate_missing_for(p_user);
$$;
select pg_temp.put(pg_temp.uid(1), 'its-01', array['its-01-readings-v1', 'readings', 'its-01-reading-4'], to_jsonb(''::text));
select pg_temp.check(pg_temp.missing_labels(pg_temp.uid(1)) = array['Reading 4'], 'missing Lesson 1.4: told Reading 4');
select pg_temp.put(pg_temp.uid(1), 'its-01', array['its-01-readings-v1', 'readings', 'its-01-reading-4'], to_jsonb('2026-12-27T10:00:00.000Z'::text));
select pg_temp.put(pg_temp.uid(1), 'its-01', array['its-01-readings-v1', 'readings', 'its-01-reading-5'], to_jsonb(''::text));
select pg_temp.check(pg_temp.missing_labels(pg_temp.uid(1)) = array['Reading 5'], 'missing Lesson 1.5: told Reading 5');
select pg_temp.put(pg_temp.uid(1), 'its-01', array['its-01-readings-v1', 'readings', 'its-01-reading-5'], to_jsonb('2026-12-27T10:00:00.000Z'::text));
select pg_temp.put(pg_temp.uid(1), 'its-01', array['its01-lms-validation-v1', 'aplusCore2CheckCompleted'], 'false'::jsonb);
select pg_temp.check(pg_temp.missing_labels(pg_temp.uid(1)) = array['A+ check'], 'missing the A+ Check: told A+ check, although the Knowledge Check is passed');
select pg_temp.put(pg_temp.uid(1), 'its-01', array['its01-lms-validation-v1', 'aplusCore2CheckCompleted'], 'true'::jsonb);
select pg_temp.check(pg_temp.left_keys(pg_temp.uid(1)) = array[]::text[], 'with every item done, nothing is left');

-- ------------------------------------------------------------ Module 5's A+ items (2026-12-27)
-- Module 5's sixteen rows, each with the label and action students see.
select pg_temp.check((select array_agg(item_key || '|' || label || '|' || coalesce(action, '') order by sort)
  from public.hdesk_capstone_gate_items where module_key = 'its-03') = array[
    'its-03-reading-1|Reading 1|Mark as done', 'its-03-reading-2|Reading 2|Mark as done', 'its-03-reading-3|Reading 3|Mark as done',
    'its-03-reading-4|Reading 4|Mark as done', 'its-03-reading-5|Reading 5|Mark as done', 'its-03-reading-6|Reading 6|Mark as done',
    'its-03-reading-7|Reading 7|Mark as done', 'its-03-reading-8|Reading 8|Mark as done', 'its-03-reading-9|Reading 9|Mark as done',
    'its-03-reading-10|Reading 10|Mark as done',
    'checkCompleted|Knowledge check|Pass at 70%', 'aplusWindowsCheckCompleted|A+ check: Windows|Pass at 70%',
    'aplusOsCheckCompleted|A+ check: Operating systems|Pass at 70%',
    'lab-its-03-blank-desktop|Lab 5.14 · Guided lab|Submit', 'lab-its-03-practice-tickets|Lab 5.15 · Practice tickets|Submit',
    'lab-its-03-blank-desktop:HD-2256|Lab 5.14 · Part B|Finish',
    'lab-its-03-practice-tickets:HD-2258|Lab 5.15 · Ticket 5-E (HD-2258)|Finish', 'lab-its-03-practice-tickets:HD-2259|Lab 5.15 · Ticket 5-F (HD-2259)|Finish',
    'lab-its-03-practice-tickets:HD-2260|Lab 5.15 · Ticket 5-G (HD-2260)|Finish', 'lab-its-03-practice-tickets:HD-2261|Lab 5.15 · Ticket 5-H (HD-2261)|Finish',
    'lab-its-03-practice-tickets:HD-2262|Lab 5.15 · Ticket 5-I (HD-2262)|Finish', 'lab-its-03-practice-tickets:HD-2263|Lab 5.15 · Ticket 5-J (HD-2263)|Finish',
    'lab-its-03-practice-tickets:HD-2264|Lab 5.15 · Ticket 5-K (HD-2264)|Finish', 'lab-its-03-practice-tickets:HD-2265|Lab 5.15 · Ticket 5-L (HD-2265)|Finish',
    'lab-its-03-prove-it|Prove It|'
  ], 'Module 5 has its twenty-five items, correctly labeled');
-- The complete student loses one new item at a time.
do $$
declare i record;
begin
  for i in select * from public.hdesk_capstone_gate_items
    where module_key = 'its-03' and sort between 5004 and 5103 and item_key <> 'checkCompleted' order by sort loop
    perform pg_temp.put(pg_temp.uid(1), 'its-03', i.state_path, case when i.kind = 'reading' then to_jsonb(''::text) else 'false'::jsonb end);
    perform pg_temp.check(pg_temp.missing_labels(pg_temp.uid(1)) = array[i.label], 'missing ' || i.item_key || ': told ' || i.label || ' and nothing else');
    perform pg_temp.put(pg_temp.uid(1), 'its-03', i.state_path, case when i.kind = 'reading' then to_jsonb('2026-12-27T10:00:00.000Z'::text) else 'true'::jsonb end);
  end loop;
end $$;
select pg_temp.check(pg_temp.left_keys(pg_temp.uid(1)) = array[]::text[], 'with every Module 5 item done, nothing is left');

-- ------------------------------------------------------------ Module 2's A+ items (2026-12-28)
-- Module 2's eleven rows, each with the label and action students see.
select pg_temp.check((select array_agg(item_key || '|' || label || '|' || coalesce(action, '') order by sort)
  from public.hdesk_capstone_gate_items where module_key = 'its-10') = array[
    'its-10-reading-1|Reading 1|Mark as done', 'its-10-reading-2|Reading 2|Mark as done', 'its-10-reading-3|Reading 3|Mark as done',
    'its-10-reading-4|Reading 4|Mark as done', 'its-10-reading-5|Reading 5|Mark as done', 'its-10-reading-6|Reading 6|Mark as done',
    'checkCompleted|Knowledge check|Pass at 70%', 'aplusCore2CheckCompleted|A+ check|Pass at 70%',
    'lab-its-10-priority-queue|Lab 2.9 · Guided lab|Submit', 'lab-its-10-practice-tickets|Lab 2.10 · Practice tickets|Submit',
    'lab-its-10-priority-queue:HD-2276|Lab 2.9 · Part B|Finish',
    'lab-its-10-practice-tickets:HD-2277|Lab 2.10 · Ticket 2-D (HD-2277)|Finish', 'lab-its-10-practice-tickets:HD-2278|Lab 2.10 · Ticket 2-E (HD-2278)|Finish',
    'lab-its-10-practice-tickets:HD-2279|Lab 2.10 · Ticket 2-F (HD-2279)|Finish', 'lab-its-10-practice-tickets:HD-2280|Lab 2.10 · Ticket 2-G (HD-2280)|Finish',
    'lab-its-10-prove-it|Prove It|'
  ], 'Module 2 has its sixteen items, correctly labeled');
-- The complete student loses one new item at a time.
do $$
declare i record;
begin
  for i in select * from public.hdesk_capstone_gate_items
    where module_key = 'its-10' and item_key in ('its-10-reading-4', 'its-10-reading-5', 'its-10-reading-6', 'aplusCore2CheckCompleted') order by sort loop
    perform pg_temp.put(pg_temp.uid(1), 'its-10', i.state_path, case when i.kind = 'reading' then to_jsonb(''::text) else 'false'::jsonb end);
    perform pg_temp.check(pg_temp.missing_labels(pg_temp.uid(1)) = array[i.label], 'missing ' || i.item_key || ': told ' || i.label || ' and nothing else');
    perform pg_temp.put(pg_temp.uid(1), 'its-10', i.state_path, case when i.kind = 'reading' then to_jsonb('2026-12-28T10:00:00.000Z'::text) else 'true'::jsonb end);
  end loop;
end $$;
select pg_temp.check(pg_temp.left_keys(pg_temp.uid(1)) = array[]::text[], 'with every Module 2 item done, nothing is left');

-- ------------------------------------------------------------ Module 3's A+ items (2026-12-28)
-- Module 3's ten rows, each with the label and action students see.
select pg_temp.check((select array_agg(item_key || '|' || label || '|' || coalesce(action, '') order by sort)
  from public.hdesk_capstone_gate_items where module_key = 'its-11') = array[
    'its-11-reading-1|Reading 1|Mark as done', 'its-11-reading-2|Reading 2|Mark as done', 'its-11-reading-3|Reading 3|Mark as done',
    'its-11-reading-4|Reading 4|Mark as done', 'its-11-reading-5|Reading 5|Mark as done',
    'checkCompleted|Knowledge check|Pass at 70%', 'aplusCore2CheckCompleted|A+ check|Pass at 70%',
    'lab-its-11-handoff-documentation|Lab 3.8 · Guided lab|Submit', 'lab-its-11-practice-tickets|Lab 3.9 · Practice tickets|Submit',
    'lab-its-11-handoff-documentation:HD-2288|Lab 3.8 · Part B|Finish',
    'lab-its-11-practice-tickets:HD-2289|Lab 3.9 · Ticket 3-D (HD-2289)|Finish', 'lab-its-11-practice-tickets:HD-2290|Lab 3.9 · Ticket 3-E (HD-2290)|Finish',
    'lab-its-11-prove-it|Prove It|'
  ], 'Module 3 has its thirteen items, correctly labeled');
-- The complete student loses one new item at a time.
do $$
declare i record;
begin
  for i in select * from public.hdesk_capstone_gate_items
    where module_key = 'its-11' and item_key in ('its-11-reading-4', 'its-11-reading-5', 'aplusCore2CheckCompleted') order by sort loop
    perform pg_temp.put(pg_temp.uid(1), 'its-11', i.state_path, case when i.kind = 'reading' then to_jsonb(''::text) else 'false'::jsonb end);
    perform pg_temp.check(pg_temp.missing_labels(pg_temp.uid(1)) = array[i.label], 'missing ' || i.item_key || ': told ' || i.label || ' and nothing else');
    perform pg_temp.put(pg_temp.uid(1), 'its-11', i.state_path, case when i.kind = 'reading' then to_jsonb('2026-12-28T10:00:00.000Z'::text) else 'true'::jsonb end);
  end loop;
end $$;
select pg_temp.check(pg_temp.left_keys(pg_temp.uid(1)) = array[]::text[], 'with every Module 3 item done, nothing is left');

-- ------------------------------------------------------------ Module 6's A+ items (2026-12-29)
-- Module 6's fifteen rows, each with the label and action students see.
select pg_temp.check((select array_agg(item_key || '|' || label || '|' || coalesce(action, '') order by sort)
  from public.hdesk_capstone_gate_items where module_key = 'its-07') = array[
    'its-07-reading-1|Reading 1|Mark as done', 'its-07-reading-2|Reading 2|Mark as done', 'its-07-reading-3|Reading 3|Mark as done',
    'its-07-reading-4|Reading 4|Mark as done', 'its-07-reading-5|Reading 5|Mark as done', 'its-07-reading-6|Reading 6|Mark as done',
    'its-07-reading-7|Reading 7|Mark as done', 'its-07-reading-8|Reading 8|Mark as done', 'its-07-reading-9|Reading 9|Mark as done',
    'checkCompleted|Knowledge check|Pass at 70%', 'aplusMalwareCheckCompleted|A+ check: Malware|Pass at 70%',
    'aplusSoftwareCheckCompleted|A+ check: Software and hardening|Pass at 70%',
    'lab-its-07-app-cert|Lab 6.13 · Guided lab|Submit', 'lab-its-07-practice-tickets|Lab 6.14 · Practice tickets|Submit',
    'lab-its-07-app-cert:HD-2312|Lab 6.13 · Part B|Finish', 'lab-its-07-app-cert:HD-2313|Lab 6.13 · Part C|Finish',
    'lab-its-07-practice-tickets:HD-2314|Lab 6.14 · Ticket 6-D (HD-2314)|Finish', 'lab-its-07-practice-tickets:HD-2315|Lab 6.14 · Ticket 6-E (HD-2315)|Finish',
    'lab-its-07-practice-tickets:HD-2316|Lab 6.14 · Ticket 6-F (HD-2316)|Finish', 'lab-its-07-practice-tickets:HD-2317|Lab 6.14 · Ticket 6-G (HD-2317)|Finish',
    'lab-its-07-practice-tickets:HD-2318|Lab 6.14 · Ticket 6-H (HD-2318)|Finish', 'lab-its-07-practice-tickets:HD-2319|Lab 6.14 · Ticket 6-I (HD-2319)|Finish',
    'lab-its-07-prove-it|Prove It|'
  ], 'Module 6 has its twenty-three items, correctly labeled');
-- The complete student loses one new item at a time.
do $$
declare i record;
begin
  for i in select * from public.hdesk_capstone_gate_items
    where module_key = 'its-07' and sort between 6004 and 6103 and item_key <> 'checkCompleted' order by sort loop
    perform pg_temp.put(pg_temp.uid(1), 'its-07', i.state_path, case when i.kind = 'reading' then to_jsonb(''::text) else 'false'::jsonb end);
    perform pg_temp.check(pg_temp.missing_labels(pg_temp.uid(1)) = array[i.label], 'missing ' || i.item_key || ': told ' || i.label || ' and nothing else');
    perform pg_temp.put(pg_temp.uid(1), 'its-07', i.state_path, case when i.kind = 'reading' then to_jsonb('2026-12-29T10:00:00.000Z'::text) else 'true'::jsonb end);
  end loop;
end $$;
select pg_temp.check(pg_temp.left_keys(pg_temp.uid(1)) = array[]::text[], 'with every Module 6 item done, nothing is left');

-- ------------------------------------------------------------ Module 7's A+ items (2026-12-29)
-- Module 7's twenty-eight rows, each with the label and action students see.
select pg_temp.check((select array_agg(item_key || '|' || label || '|' || coalesce(action, '') order by sort)
  from public.hdesk_capstone_gate_items where module_key = 'its-05') = array[
    'its-05-reading-1|Reading 1|Mark as done', 'its-05-reading-2|Reading 2|Mark as done', 'its-05-reading-3|Reading 3|Mark as done',
    'its-05-reading-4|Reading 4|Mark as done', 'its-05-reading-5|Reading 5|Mark as done', 'its-05-reading-6|Reading 6|Mark as done',
    'its-05-reading-7|Reading 7|Mark as done', 'its-05-reading-8|Reading 8|Mark as done', 'its-05-reading-9|Reading 9|Mark as done',
    'its-05-reading-10|Reading 10|Mark as done', 'its-05-reading-11|Reading 11|Mark as done', 'its-05-reading-12|Reading 12|Mark as done',
    'learnCheckCompleted|Knowledge check|Pass at 70%', 'aplusCheckCompleted|A+ check: Servers, DNS and DHCP|Pass at 70%',
    'aplusSecurityCheckCompleted|A+ check: Windows security|Pass at 70%',
    'aplusChangeCheckCompleted|A+ check: Change, backup and scripting|Pass at 70%',
    'lab-its-05-server-ad|Lab 7.17 · Guided lab|Submit', 'lab-its-05-practice-tickets|Lab 7.18 · Practice tickets|Submit',
    'lab-its-05-server-ad:HD-2324|Lab 7.17 · Part B|Finish',
    'lab-its-05-server-ad:HD-2325|Lab 7.17 · Part C|Finish',
    'lab-its-05-server-ad:part-D|Lab 7.17 · Part D|Finish',
    'lab-its-05-practice-tickets:HD-2326|Lab 7.18 · Ticket 7-F (HD-2326)|Finish',
    'lab-its-05-practice-tickets:HD-2327|Lab 7.18 · Ticket 7-G (HD-2327)|Finish',
    'lab-its-05-practice-tickets:HD-2328|Lab 7.18 · Ticket 7-H (HD-2328)|Finish',
    'lab-its-05-practice-tickets:HD-2329|Lab 7.18 · Ticket 7-I (HD-2329)|Finish',
    'lab-its-05-practice-tickets:HD-2330|Lab 7.18 · Ticket 7-J (HD-2330)|Finish',
    'lab-its-05-practice-tickets:HD-2331|Lab 7.18 · Ticket 7-K (HD-2331)|Finish',
    'lab-its-05-prove-it|Prove It|'
  ], 'Module 7 has its twenty-eight items, correctly labeled');
-- The complete student loses one new or renamed item at a time.
do $$
declare i record;
begin
  for i in select * from public.hdesk_capstone_gate_items
    where module_key = 'its-05' and sort between 7006 and 7104 and item_key <> 'learnCheckCompleted' order by sort loop
    perform pg_temp.put(pg_temp.uid(1), 'its-05', i.state_path, case when i.kind = 'reading' then to_jsonb(''::text) else 'false'::jsonb end);
    perform pg_temp.check(pg_temp.missing_labels(pg_temp.uid(1)) = array[i.label], 'missing ' || i.item_key || ': told ' || i.label || ' and nothing else');
    perform pg_temp.put(pg_temp.uid(1), 'its-05', i.state_path, case when i.kind = 'reading' then to_jsonb('2026-12-29T10:00:00.000Z'::text) else 'true'::jsonb end);
  end loop;
end $$;
select pg_temp.check(pg_temp.left_keys(pg_temp.uid(1)) = array[]::text[], 'with every Module 7 item done, nothing is left');

-- ------------------------------------------------------------ Module 11's A+ items (2026-12-30)
-- Module 11's twenty rows, each with the label and action students see.
select pg_temp.check((select array_agg(item_key || '|' || label || '|' || coalesce(action, '') order by sort)
  from public.hdesk_capstone_gate_items where module_key = 'its-09') = array[
    'its-09-reading-1|Reading 1|Mark as done', 'its-09-reading-2|Reading 2|Mark as done', 'its-09-reading-3|Reading 3|Mark as done',
    'its-09-reading-4|Reading 4|Mark as done', 'its-09-reading-5|Reading 5|Mark as done', 'its-09-reading-6|Reading 6|Mark as done',
    'its-09-reading-7|Reading 7|Mark as done', 'its-09-reading-8|Reading 8|Mark as done', 'its-09-reading-9|Reading 9|Mark as done',
    'its-09-reading-10|Reading 10|Mark as done',
    'securityCheckCompleted|Security check|Pass at 70%', 'escalationCheckCompleted|Escalation check|Pass at 70%',
    'aplusMeasuresCheckCompleted|A+ check: Security measures|Pass at 70%',
    'aplusThreatsCheckCompleted|A+ check: Threats, evidence and disposal|Pass at 70%',
    'lab-its-09-security-incidents|Lab 11.15 · Guided lab|Submit', 'lab-its-09-practice-tickets|Lab 11.16 · Practice tickets|Submit',
    'lab-its-09-practice-tickets:SEC-2336|Lab 11.16 · Ticket 11-F (SEC-2336)|Finish',
    'lab-its-09-practice-tickets:SEC-2337|Lab 11.16 · Ticket 11-G (SEC-2337)|Finish',
    'lab-its-09-practice-tickets:SEC-2338|Lab 11.16 · Ticket 11-H (SEC-2338)|Finish',
    'lab-its-09-prove-it|Prove It|'
  ], 'Module 11 has its twenty items, correctly labeled');
-- The complete student loses one new item at a time.
do $$
declare i record;
begin
  for i in select * from public.hdesk_capstone_gate_items
    where module_key = 'its-09' and sort between 11006 and 11104 and item_key not in ('securityCheckCompleted', 'escalationCheckCompleted') order by sort loop
    perform pg_temp.put(pg_temp.uid(1), 'its-09', i.state_path, case when i.kind = 'reading' then to_jsonb(''::text) else 'false'::jsonb end);
    perform pg_temp.check(pg_temp.missing_labels(pg_temp.uid(1)) = array[i.label], 'missing ' || i.item_key || ': told ' || i.label || ' and nothing else');
    perform pg_temp.put(pg_temp.uid(1), 'its-09', i.state_path, case when i.kind = 'reading' then to_jsonb('2026-12-30T10:00:00.000Z'::text) else 'true'::jsonb end);
  end loop;
end $$;
select pg_temp.check(pg_temp.left_keys(pg_temp.uid(1)) = array[]::text[], 'with every Module 11 item done, nothing is left');

-- ------------------------------------------------------------ Module 8's A+ items (2026-12-30)
-- Module 8's twenty-six rows, each with the label and action students see.
select pg_temp.check((select array_agg(item_key || '|' || label || '|' || coalesce(action, '') order by sort)
  from public.hdesk_capstone_gate_items where module_key = 'its-06') = array[
    'its-06-reading-1|Reading 1|Mark as done', 'its-06-reading-2|Reading 2|Mark as done', 'its-06-reading-3|Reading 3|Mark as done',
    'its-06-reading-4|Reading 4|Mark as done', 'its-06-reading-5|Reading 5|Mark as done', 'its-06-reading-6|Reading 6|Mark as done',
    'its-06-reading-7|Reading 7|Mark as done', 'its-06-reading-8|Reading 8|Mark as done', 'its-06-reading-9|Reading 9|Mark as done',
    'learnCheckCompleted|Knowledge check|Pass at 70%', 'aplusCheckCompleted|A+ check: Phone networks and cloud|Pass at 70%',
    'aplusCloudCheckCompleted|A+ check: Cloud tools and securing phones|Pass at 70%', 'aplusPhoneCheckCompleted|A+ check: Phone troubleshooting|Pass at 70%',
    'lab-its-06-identity-access|Lab 8.14 · Guided lab|Submit', 'lab-its-06-practice-tickets|Lab 8.15 · Practice tickets|Submit',
    'lab-its-06-identity-access:HD-2348|Lab 8.14 · Part C|Finish',
    'lab-its-06-identity-access:HD-2349|Lab 8.14 · Part D|Finish',
    'lab-its-06-practice-tickets:HD-2350|Lab 8.15 · Ticket 8-E (HD-2350)|Finish',
    'lab-its-06-practice-tickets:HD-2351|Lab 8.15 · Ticket 8-F (HD-2351)|Finish',
    'lab-its-06-practice-tickets:HD-2352|Lab 8.15 · Ticket 8-G (HD-2352)|Finish',
    'lab-its-06-practice-tickets:HD-2353|Lab 8.15 · Ticket 8-H (HD-2353)|Finish',
    'lab-its-06-practice-tickets:HD-2354|Lab 8.15 · Ticket 8-I (HD-2354)|Finish',
    'lab-its-06-practice-tickets:HD-2355|Lab 8.15 · Ticket 8-J (HD-2355)|Finish',
    'lab-its-06-practice-tickets:HD-2356|Lab 8.15 · Ticket 8-K (HD-2356)|Finish',
    'lab-its-06-practice-tickets:HD-2357|Lab 8.15 · Ticket 8-L (HD-2357)|Finish',
    'lab-its-06-prove-it|Prove It|'
  ], 'Module 8 has its twenty-six items, correctly labeled');
-- The complete student loses one new item at a time.
do $$
declare i record;
begin
  for i in select * from public.hdesk_capstone_gate_items
    where module_key = 'its-06' and (sort between 8005 and 8009 or sort between 8103 and 8104) order by sort loop
    perform pg_temp.put(pg_temp.uid(1), 'its-06', i.state_path, case when i.kind = 'reading' then to_jsonb(''::text) else 'false'::jsonb end);
    perform pg_temp.check(pg_temp.missing_labels(pg_temp.uid(1)) = array[i.label], 'missing ' || i.item_key || ': told ' || i.label || ' and nothing else');
    perform pg_temp.put(pg_temp.uid(1), 'its-06', i.state_path, case when i.kind = 'reading' then to_jsonb('2026-12-30T10:00:00.000Z'::text) else 'true'::jsonb end);
  end loop;
end $$;
select pg_temp.check(pg_temp.left_keys(pg_temp.uid(1)) = array[]::text[], 'with every Module 8 item done, nothing is left');

-- ------------------------------------------------------------ Module 9's A+ items (2026-12-30)
-- Module 9's twenty-four rows, each with the label and action students see.
select pg_temp.check((select array_agg(item_key || '|' || label || '|' || coalesce(action, '') order by sort)
  from public.hdesk_capstone_gate_items where module_key = 'its-04') = array[
    'its-04-reading-1|Reading 1|Mark as done', 'its-04-reading-2|Reading 2|Mark as done', 'its-04-reading-3|Reading 3|Mark as done',
    'its-04-reading-4|Reading 4|Mark as done', 'its-04-reading-5|Reading 5|Mark as done', 'its-04-reading-6|Reading 6|Mark as done',
    'its-04-reading-7|Reading 7|Mark as done', 'its-04-reading-8|Reading 8|Mark as done', 'its-04-reading-9|Reading 9|Mark as done',
    'learnCheckCompleted|Knowledge check|Pass at 70%', 'aplusCheckCompleted|A+ check: Core 1 networking|Pass at 70%',
    'aplusSpeedsCheckCompleted|A+ check: Speeds, distances and power|Pass at 70%',
    'aplusWindowsNetCheckCompleted|A+ check: Windows networking and security|Pass at 70%',
    'lab-its-04-connectivity|Lab 9.14 · Guided lab|Submit', 'lab-its-04-practice-tickets|Lab 9.15 · Practice tickets|Submit',
    'lab-its-04-connectivity:HD-2360|Lab 9.14 · Part D|Finish',
    'lab-its-04-connectivity:part-E|Lab 9.14 · Part E|Finish',
    'lab-its-04-practice-tickets:HD-2361|Lab 9.15 · Ticket 9-F (HD-2361)|Finish',
    'lab-its-04-practice-tickets:HD-2362|Lab 9.15 · Ticket 9-G (HD-2362)|Finish',
    'lab-its-04-practice-tickets:HD-2363|Lab 9.15 · Ticket 9-H (HD-2363)|Finish',
    'lab-its-04-practice-tickets:HD-2364|Lab 9.15 · Ticket 9-I (HD-2364)|Finish',
    'lab-its-04-practice-tickets:HD-2365|Lab 9.15 · Ticket 9-J (HD-2365)|Finish',
    'lab-its-04-practice-tickets:HD-2366|Lab 9.15 · Ticket 9-K (HD-2366)|Finish',
    'lab-its-04-prove-it|Prove It|'
  ], 'Module 9 has its twenty-four items, correctly labeled');
-- The complete student loses one new or renamed item at a time.
do $$
declare i record;
begin
  for i in select * from public.hdesk_capstone_gate_items
    where module_key = 'its-04' and item_key in ('its-04-reading-6', 'its-04-reading-7', 'its-04-reading-8', 'its-04-reading-9',
      'aplusCheckCompleted', 'aplusSpeedsCheckCompleted', 'aplusWindowsNetCheckCompleted') order by sort loop
    perform pg_temp.put(pg_temp.uid(1), 'its-04', i.state_path, case when i.kind = 'reading' then to_jsonb(''::text) else 'false'::jsonb end);
    perform pg_temp.check(pg_temp.missing_labels(pg_temp.uid(1)) = array[i.label], 'missing ' || i.item_key || ': told ' || i.label || ' and nothing else');
    perform pg_temp.put(pg_temp.uid(1), 'its-04', i.state_path, case when i.kind = 'reading' then to_jsonb('2026-12-30T10:00:00.000Z'::text) else 'true'::jsonb end);
  end loop;
end $$;
select pg_temp.check(pg_temp.left_keys(pg_temp.uid(1)) = array[]::text[], 'with every Module 9 item done, nothing is left');

-- ------------------------------------------------------------ Module 10's A+ items (2026-12-30)
-- Module 10's sixteen rows, each with the label and action students see.
select pg_temp.check((select array_agg(item_key || '|' || label || '|' || coalesce(action, '') order by sort)
  from public.hdesk_capstone_gate_items where module_key = 'its-08') = array[
    'its-08-reading-1|Reading 1|Mark as done', 'its-08-reading-2|Reading 2|Mark as done', 'its-08-reading-3|Reading 3|Mark as done',
    'its-08-reading-4|Reading 4|Mark as done', 'its-08-reading-5|Reading 5|Mark as done', 'its-08-reading-6|Reading 6|Mark as done',
    'learnCheckCompleted|Knowledge check|Pass at 70%', 'aplusCheckCompleted|A+ check: Ports, power and displays|Pass at 70%',
    'aplusRemoteCheckCompleted|A+ check: Remote access and environment|Pass at 70%',
    'lab-its-08-unfamiliar-problems|Lab 10.10 · Guided lab|Submit', 'lab-its-08-practice-tickets|Lab 10.11 · Practice tickets|Submit',
    'lab-its-08-unfamiliar-problems:part-C|Lab 10.10 · Part C|Finish',
    'lab-its-08-practice-tickets:HD-2372|Lab 10.11 · Ticket 10-D (HD-2372)|Finish',
    'lab-its-08-practice-tickets:HD-2373|Lab 10.11 · Ticket 10-E (HD-2373)|Finish',
    'lab-its-08-practice-tickets:HD-2374|Lab 10.11 · Ticket 10-F (HD-2374)|Finish',
    'lab-its-08-prove-it|Prove It|'
  ], 'Module 10 has its sixteen items, correctly labeled');
-- The complete student loses one new or relabeled item at a time.
do $$
declare i record;
begin
  for i in select * from public.hdesk_capstone_gate_items
    where module_key = 'its-08' and sort between 10004 and 10103 and item_key <> 'learnCheckCompleted' order by sort loop
    perform pg_temp.put(pg_temp.uid(1), 'its-08', i.state_path, case when i.kind = 'reading' then to_jsonb(''::text) else 'false'::jsonb end);
    perform pg_temp.check(pg_temp.missing_labels(pg_temp.uid(1)) = array[i.label], 'missing ' || i.item_key || ': told ' || i.label || ' and nothing else');
    perform pg_temp.put(pg_temp.uid(1), 'its-08', i.state_path, case when i.kind = 'reading' then to_jsonb('2026-12-30T10:00:00.000Z'::text) else 'true'::jsonb end);
  end loop;
end $$;
select pg_temp.check(pg_temp.left_keys(pg_temp.uid(1)) = array[]::text[], 'with every Module 10 item done, nothing is left');

-- ------------------------------------------------------------ parts and tickets (2026-12-30)
-- Lesson 4.2's reading lists right after Lesson 4.1's.
select pg_temp.check((select array_agg(label order by sort, item_key) from public.hdesk_capstone_gate_items where module_key = 'its-02' and sort between 4001 and 4002)
  = array['Reading 1', 'Reading 1b', 'Reading 2'], 'the 1b reading lists between readings 1 and 2');
-- One part and one ticket missing: exactly those two, by the names students see.
select pg_temp.build(pg_temp.uid(12), 'lab-its-02-device-manager:part-C', null, 'lab-its-10-practice-tickets:HD-2277');
select pg_temp.check(pg_temp.missing_labels(pg_temp.uid(12)) = array['Lab 2.10 · Ticket 2-D (HD-2277)', 'Lab 4.20 · Part C'],
  'missing one part and one ticket: those two and nothing else');
-- A later attempt that lists the ticket counts, whatever the first one listed.
insert into public.lab_attempts (user_id, track_code, lab_key, state, result, started_at, completed_at)
  values (pg_temp.uid(12), 'HDESK', 'lab-its-10-practice-tickets', 'submitted', '{"parts":["HD-2277"]}'::jsonb, now(), now());
select pg_temp.check(pg_temp.left_keys(pg_temp.uid(12)) = array['lab-its-02-device-manager:part-C'], 'the ticket counts from any attempt');
-- An attempt saved before parts existed meets the lab row and none of its tickets.
insert into public.lab_attempts (user_id, track_code, lab_key, state, result, started_at, completed_at)
  values (pg_temp.uid(13), 'HDESK', 'lab-its-10-practice-tickets', 'complete', '{"tickets":["HD-2277"]}'::jsonb, now(), now());
select pg_temp.check(not ('lab-its-10-practice-tickets' = any(pg_temp.left_keys(pg_temp.uid(13))))
  and 'lab-its-10-practice-tickets:HD-2277' = any(pg_temp.left_keys(pg_temp.uid(13))),
  'an attempt with no parts meets the practice set but not its tickets');

-- ------------------------------------------------------------ an admin override
select pg_temp.build(pg_temp.uid(7), null, 'its-02');
select pg_temp.check(cardinality(pg_temp.left_keys(pg_temp.uid(7))) = 35, 'Module 4 with nothing done lists its 12 readings, 5 checks, 4 labs, 13 parts and tickets and Prove It');
select pg_temp.act_as(10);
select public.admin_set_module_override(pg_temp.uid(7), 'HDESK', 'its-02', true, 'Synthetic test reason.', true);
select pg_temp.act_clear();
select pg_temp.check(pg_temp.left_keys(pg_temp.uid(7)) = array[]::text[], 'an admin override counts every item of that module as met');
select pg_temp.check(pg_temp.left_keys(pg_temp.uid(2)) = array['its-10-reading-2'], 'and does not touch another student');

-- ------------------------------------------------------------ who may ask
select pg_temp.act_as(2);
select pg_temp.check((select array_agg(item_key) from public.hdesk_capstone_gate_missing()) = array['its-10-reading-2'], 'a student sees their own list');
select pg_temp.check((select array_agg(item_key) from public.hdesk_capstone_gate_missing(pg_temp.uid(2))) = array['its-10-reading-2'], 'asking for themself by id works');
select pg_temp.expect_error($$select * from public.hdesk_capstone_gate_missing(pg_temp.uid(3))$$, '42501', 'a student cannot ask for another student');
select pg_temp.expect_error($$select * from public.hdesk_capstone_gate_missing_for(pg_temp.uid(2))$$, '42501', 'no API role can call the unchecked list');
select pg_temp.expect_error($$insert into public.hdesk_capstone_gate_items (module_key, module_number, kind, item_key, label, link, sort) values ('its-01', 1, 'lab', 'x', 'x', '#', 1)$$, '42501', 'a student cannot add an item');
select pg_temp.expect_error($$update public.hdesk_capstone_gate_items set label = 'x'$$, '42501', 'a student cannot change an item');
select pg_temp.check((select count(*) = 238 from public.hdesk_capstone_gate_items), 'a student can read the 238 items');
select pg_temp.act_clear();
select pg_temp.act_as(8);
select pg_temp.check((select array_agg(item_key) from public.hdesk_capstone_gate_missing(pg_temp.uid(2))) = array['its-10-reading-2'], 'the Help Desk instructor can ask about a Help Desk student');
select pg_temp.act_clear();
select pg_temp.act_as(9);
select pg_temp.expect_error($$select * from public.hdesk_capstone_gate_missing(pg_temp.uid(2))$$, '42501', 'another course''s instructor cannot');
select pg_temp.act_clear();
select pg_temp.act_as(10);
select pg_temp.check((select array_agg(item_key) from public.hdesk_capstone_gate_missing(pg_temp.uid(2))) = array['its-10-reading-2'], 'an admin can ask about any student');
select pg_temp.act_clear();
set local role anon;
select pg_temp.expect_error($$select * from public.hdesk_capstone_gate_missing(pg_temp.uid(2))$$, '42501', 'a signed-out caller cannot ask');
reset role;

-- ------------------------------------------------------------ the refusal
create function pg_temp.try_capstone(p_n int) returns void language plpgsql as $$
begin
  insert into public.lab_attempts (user_id, track_code, lab_key, state, result, started_at, completed_at)
    values (pg_temp.uid(p_n), 'HDESK', 'lab-its-12-capstone', 'submitted', '{"kind":"hdesk-prove"}'::jsonb, now(), now());
end $$;
grant execute on function pg_temp.try_capstone(int) to authenticated;
select pg_temp.act_as(2);
select pg_temp.expect_error($$select pg_temp.try_capstone(2)$$, 'P0001', 'a student missing a reading cannot start the capstone');
select pg_temp.act_clear();
select pg_temp.act_as(3);
select pg_temp.expect_error($$select pg_temp.try_capstone(3)$$, 'P0001', 'a student missing a check cannot');
select pg_temp.act_clear();
select pg_temp.act_as(4);
select pg_temp.expect_error($$select pg_temp.try_capstone(4)$$, 'P0001', 'a student missing a practice set cannot');
select pg_temp.act_clear();
select pg_temp.act_as(5);
select pg_temp.expect_error($$select pg_temp.try_capstone(5)$$, 'P0001', 'a student whose Prove It is waiting cannot');
select pg_temp.act_clear();
select pg_temp.act_as(6);
select pg_temp.expect_error($$select pg_temp.try_capstone(6)$$, 'P0001', 'a student whose Prove It was sent back cannot');
select pg_temp.act_clear();
select pg_temp.act_as(12);
select pg_temp.expect_error($$select pg_temp.try_capstone(12)$$, 'P0001', 'a student missing a guided lab part cannot');
select pg_temp.act_clear();
select pg_temp.check(not exists (select 1 from public.lab_attempts where lab_key = 'lab-its-12-capstone'), 'no refused attempt was saved');
select pg_temp.act_as(1);
select pg_temp.try_capstone(1);
select pg_temp.act_clear();
select pg_temp.check((select count(*) = 1 from public.lab_attempts where user_id = pg_temp.uid(1) and lab_key = 'lab-its-12-capstone'), 'a complete student can start the capstone');
select pg_temp.act_as(7);
select pg_temp.try_capstone(7);
select pg_temp.act_clear();
select pg_temp.check((select count(*) = 1 from public.lab_attempts where user_id = pg_temp.uid(7) and lab_key = 'lab-its-12-capstone'), 'so can a student whose last module is an admin override');
-- The SQL Editor and the service role have no signed-in user and are not refused.
insert into public.lab_attempts (user_id, track_code, lab_key, state, result, started_at, completed_at)
  values (pg_temp.uid(2), 'HDESK', 'lab-its-12-capstone', 'submitted', '{}'::jsonb, now(), now());
select pg_temp.check((select count(*) = 1 from public.lab_attempts where user_id = pg_temp.uid(2) and lab_key = 'lab-its-12-capstone'), 'a server-side insert with no signed-in user is not refused');
-- Other labs and the SOC capstone are not touched.
select pg_temp.act_as(11);
insert into public.lab_attempts (user_id, track_code, lab_key, state, result, started_at, completed_at)
  values (pg_temp.uid(11), 'SOCAN', 'lab-capstone', 'submitted', '{}'::jsonb, now(), now());
select pg_temp.act_clear();
select pg_temp.check((select count(*) = 1 from public.lab_attempts where user_id = pg_temp.uid(11) and lab_key = 'lab-capstone'), 'the SOC capstone is not gated');
select pg_temp.act_as(2);
insert into public.lab_attempts (user_id, track_code, lab_key, state, result, started_at, completed_at)
  values (pg_temp.uid(2), 'HDESK', 'lab-its-10-practice-tickets', 'submitted', '{}'::jsonb, now(), now());
select pg_temp.act_clear();
-- The student already had one attempt on this lab from the fixture, so two now.
select pg_temp.check((select count(*) = 2 from public.lab_attempts where user_id = pg_temp.uid(2) and lab_key = 'lab-its-10-practice-tickets'), 'another Help Desk lab is not gated');

rollback;
\o
\echo 'hdesk_capstone_gate: all checks passed'
