-- Help Desk Module 12 (key its-12): the capstone is scored on the server.
-- lab-its-12-capstone is the capstone Prove It (the one-support-shift
-- simulator). It takes an official faculty grade, is scored at submit by the
-- shared engine (20261119204423) against a key kept outside this repository,
-- and writes its capstone_submissions row only when an instructor finalizes a
-- pass.
--
-- What changes
--   1. Guard: refuses to run if a lab-its-12-capstone attempt was already
--      reviewed (it would have no official grade). Decide what happens to
--      such attempts before applying.
--   2. course_module_labs, HDESK: lab-its-12-capstone keeps gates_completion
--      = true and gets requires_official_score = true (the submit trigger
--      scores kind 'hdesk-prove' attempts on it).
--   3. Engine, additive (a key that uses none of this scores exactly as
--      before):
--        - prove_check: a "within" check runs another check on one part of the
--          work (a ticket's own work inside a several-ticket package).
--        - prove_validate_key and prove_score: a "rollup" competency is made
--          of equal-weight parts (one per ticket); its points are its share
--          of the average of its parts. A judgment part may carry a "cap_if"
--          that cuts its suggested points.
--      The functions below are the newest definitions on master
--      (20261119204423, prove_note_missing from 20261119070547) with only
--      those additions.
--   4. capstone_submissions: a student's own insert is refused for HDESK (the
--      SOC capstone and every other track keep theirs). A trigger on
--      lab_attempt_grades writes the HDESK stage 12 row when an instructor
--      approves the capstone, from the official grade: the official score,
--      the four official competency points, no critical errors. A later
--      correction to "returned" keeps the row and marks it withdrawn.
--   5. Table module_progress_its12_gate_backup and the demotion of any HDESK
--      its-12 'complete' row the verified view no longer supports, as in
--      20261129120000.
--   No key is created here: the repository is public, and the key is loaded
--   by hand.
--
-- ROLLBACK (SQL Editor, one transaction):
--   drop trigger if exists hdesk_capstone_record_from_grade on public.lab_attempt_grades;
--   drop function if exists public.hdesk_capstone_record_from_grade();
--   drop policy if exists capstone_own_insert on public.capstone_submissions;
--   create policy capstone_own_insert on public.capstone_submissions
--     for insert to authenticated
--     with check (user_id = auth.uid() and public.has_module_write_access(track_code));
--   update public.course_module_labs set requires_official_score = false
--     where track_code = 'HDESK' and lab_key = 'lab-its-12-capstone';
--   update public.assessment_answer_keys set is_active = false
--     where track_code = 'HDESK' and lab_key = 'lab-its-12-capstone';
--   alter table public.module_progress disable trigger module_progress_guard_immutable;
--   alter table public.module_progress disable trigger module_progress_touch;
--   update public.module_progress mp
--     set state = b.state, percent = b.percent, completed_at = b.completed_at
--     from public.module_progress_its12_gate_backup b
--     where mp.user_id = b.user_id and mp.module_key = b.module_key;
--   alter table public.module_progress enable trigger module_progress_touch;
--   alter table public.module_progress enable trigger module_progress_guard_immutable;
--   drop table public.module_progress_its12_gate_backup;
--   The three engine functions (prove_check, prove_validate_key, prove_score)
--   go back to their 20261119204423 definitions: re-run those three
--   "create or replace function" statements from that file.
--   capstone_submissions rows written by the trigger, attempts,
--   recommendations and grades stay as the record.
--
-- Dated 2026-11-30.

-- ------------------------------------------------------------ 1. guard
do $$
begin
  if exists (
    select 1 from public.lab_attempts
    where track_code = 'HDESK' and lab_key = 'lab-its-12-capstone' and reviewed_at is not null
  ) then
    raise exception 'lab-its-12-capstone already has reviewed attempts with no official grade. Decide what happens to them before applying this migration.';
  end if;
end;
$$;

-- ------------------------------------------------------------ 2. row
insert into public.course_module_labs (track_code, module_key, lab_key, gates_completion, requires_official_score)
values ('HDESK', 'its-12', 'lab-its-12-capstone', true, true)
on conflict (track_code, lab_key) do update
  set module_key = excluded.module_key,
      gates_completion = excluded.gates_completion,
      requires_official_score = excluded.requires_official_score;

-- ------------------------------------------------------------ 3. engine
-- prove_check: 20261119204423, plus "within".
create or replace function public.prove_check(p_work jsonb, p_check jsonb)
returns jsonb
language plpgsql
stable
set search_path = public
as $$
declare
  v_type text := p_check->>'type';
  v_case boolean := coalesce((p_check->>'case')::boolean, false);
  v_found text;
  v_sub jsonb;
  v_results jsonb[] := '{}';
  v_met_count integer := 0;
  v_total integer;
  v_missing text[];
  v_text text;
  v_value jsonb;
  v_values jsonb;
  v_min integer;
  v_vars jsonb;
begin
  case v_type
    when 'step_chosen', 'step_not_chosen' then
      v_found := case when coalesce(p_work->'steps', '[]'::jsonb) ? (p_check->>'step') then p_check->>'step' end;
      if v_type = 'step_chosen' then
        return jsonb_build_object('met', v_found is not null, 'met_count', (v_found is not null)::int, 'total', 1, 'found', v_found);
      end if;
      return jsonb_build_object('met', v_found is null, 'met_count', (v_found is null)::int, 'total', 1, 'found', null);
    when 'kb_search' then
      select e->>'value' into v_found from jsonb_array_elements(coalesce(p_work->'events', '[]'::jsonb)) e
      where e->>'type' = 'kb_search' and public.prove_match(e->>'value', p_check->>'pattern', v_case) is not null limit 1;
    when 'article_opened' then
      select p_check->>'article' into v_found from jsonb_array_elements(coalesce(p_work->'events', '[]'::jsonb)) e
      where e->>'type' = 'evidence_opened' and e->>'source' = 'kb:' || (p_check->>'article') limit 1;
    when 'action_taken' then
      select e->>'label' into v_found from jsonb_array_elements(coalesce(p_work->'events', '[]'::jsonb)) e
      where e->>'type' = 'action_taken'
        and public.prove_match(e->>'label', p_check->>'pattern', v_case) is not null
        and (p_check->>'computer' is null or e->>'computer' = p_check->>'computer') limit 1;
    when 'command_matches' then
      select c->>'command' into v_found from jsonb_array_elements(coalesce(p_work->'commands', '[]'::jsonb)) c
      where public.prove_match(c->>'command', p_check->>'pattern', v_case) is not null
        and (p_check->>'computer' is null or c->>'computer' = p_check->>'computer') limit 1;
    when 'field_equals' then
      if p_check->>'field' not in ('diagnosis', 'decision') then
        raise exception 'field_equals reads diagnosis or decision, not %', p_check->>'field';
      end if;
      v_found := case when btrim(coalesce(p_work->>(p_check->>'field'), '')) = btrim(p_check->>'value') then p_work->>(p_check->>'field') end;
    when 'text_matches', 'note_parts' then
      v_text := case p_check->>'field'
        when 'resolutionNote' then p_work->>'resolutionNote'
        when 'userReply' then p_work->>'userReply'
        when 'workNotes' then (select string_agg(n, E'\n') from jsonb_array_elements_text(coalesce(p_work->'workNotes', '[]'::jsonb)) n)
        else null end;
      if p_check->>'field' not in ('resolutionNote', 'userReply', 'workNotes') then
        raise exception 'text checks read resolutionNote, userReply or workNotes, not %', p_check->>'field';
      end if;
      if v_type = 'text_matches' then
        v_found := public.prove_match(v_text, p_check->>'pattern', v_case);
      else
        v_missing := public.prove_note_missing(v_text, array(select jsonb_array_elements_text(p_check->'parts')));
        v_total := jsonb_array_length(p_check->'parts');
        return jsonb_build_object('met', coalesce(array_length(v_missing, 1), 0) = 0,
          'met_count', v_total - coalesce(array_length(v_missing, 1), 0), 'total', v_total,
          'found', null, 'missing', array_to_string(v_missing, ', '));
      end if;
    when 'all', 'any' then
      for v_sub in select value from jsonb_array_elements(p_check->'checks') loop
        v_results := v_results || public.prove_check(p_work, v_sub);
      end loop;
      v_total := coalesce(array_length(v_results, 1), 0);
      select count(*) into v_met_count from unnest(v_results) r where (r->>'met')::boolean;
      select string_agg(r->>'found', '; ') into v_found from unnest(v_results) r where r->>'found' is not null;
      return jsonb_build_object('met', case when v_type = 'all' then v_met_count = v_total and v_total > 0 else v_met_count > 0 end,
        'met_count', v_met_count, 'total', v_total, 'found', v_found);

    -- ---- Added for SOC Prove Its (20261119204423). They read the work by path.
    when 'not' then
      if jsonb_typeof(p_check->'check') <> 'object' then
        raise exception 'A not check needs a check.';
      end if;
      v_sub := public.prove_check(p_work, p_check->'check');
      return jsonb_build_object('met', not (v_sub->>'met')::boolean, 'met_count', (not (v_sub->>'met')::boolean)::int, 'total', 1, 'found', null);
    when 'path_equals' then
      -- The value at path equals "value", or one of "values" (JSON equality:
      -- "1" is not 1, as in the browser's ===).
      v_value := p_work #> public.prove_path(p_check->'path');
      if p_check ? 'values' then
        if jsonb_typeof(p_check->'values') <> 'array' or jsonb_array_length(p_check->'values') = 0 then
          raise exception 'path_equals values must be a non-empty array.';
        end if;
        v_values := p_check->'values';
      elsif p_check ? 'value' then
        v_values := jsonb_build_array(p_check->'value');
      else
        raise exception 'path_equals needs a value or values.';
      end if;
      v_found := case when v_value is not null and exists (select 1 from jsonb_array_elements(v_values) e where e = v_value) then v_value #>> '{}' end;
    when 'path_contains' then
      -- The array at path holds "value", or at least "min" (default: all) of
      -- "values". An object value matches an element that contains it.
      v_value := p_work #> public.prove_path(p_check->'path');
      if jsonb_typeof(v_value) is distinct from 'array' then
        v_value := '[]'::jsonb;
      end if;
      if p_check ? 'values' then
        if jsonb_typeof(p_check->'values') <> 'array' or jsonb_array_length(p_check->'values') = 0 then
          raise exception 'path_contains values must be a non-empty array.';
        end if;
        v_values := p_check->'values';
      elsif p_check ? 'value' then
        v_values := jsonb_build_array(p_check->'value');
      else
        raise exception 'path_contains needs a value or values.';
      end if;
      v_total := jsonb_array_length(v_values);
      v_min := coalesce((p_check->>'min')::int, v_total);
      if v_min < 1 or v_min > v_total then
        raise exception 'path_contains min must be between 1 and the number of values.';
      end if;
      select count(*), string_agg(w #>> '{}', ', ') into v_met_count, v_found
      from jsonb_array_elements(v_values) w
      where exists (select 1 from jsonb_array_elements(v_value) e
                    where case when jsonb_typeof(w) = 'object' then e @> w else e = w end);
      return jsonb_build_object('met', v_met_count >= v_min, 'met_count', v_met_count, 'total', v_total, 'found', v_found);
    when 'path_matches' then
      if coalesce(p_check->>'pattern', '') = '' then
        raise exception 'path_matches needs a pattern.';
      end if;
      v_text := public.prove_work_text(p_work, p_check);
      v_found := (regexp_match(left(v_text, 32000), '(' || (p_check->>'pattern') || ')', case when v_case then '' else 'i' end))[1];
    when 'text_length' then
      -- The text's length after trimming, as the browser counts it. met_count
      -- is the length and total the minimum, for proportional credit.
      v_min := (p_check->>'min')::int;
      if v_min is null or v_min < 1 then
        raise exception 'text_length needs a min of 1 or more.';
      end if;
      v_text := regexp_replace(public.prove_work_text(p_work, p_check), '^\s+|\s+$', '', 'g');
      v_met_count := public.prove_js_length(v_text);
      return jsonb_build_object('met', v_met_count >= v_min, 'met_count', v_met_count, 'total', v_min,
        'found', case when v_met_count > 0 then v_met_count::text || ' characters' end);
    when 'jsonpath' then
      -- A SQL/JSON path over the work. Variables: the key's vars and let
      -- values (in the work's __let, put there by prove_score), then the
      -- check's own vars. Errors inside the path (a missing field, a wrong
      -- type) read as no match. "match": true reads a predicate path; "min"
      -- counts the items the path returns.
      if coalesce(p_check->>'path', '') = '' then
        raise exception 'A jsonpath check needs a path.';
      end if;
      v_vars := coalesce(p_work->'__let', '{}'::jsonb) || coalesce(p_check->'vars', '{}'::jsonb);
      if coalesce((p_check->>'match')::boolean, false) then
        v_found := case when coalesce(jsonb_path_match_tz(p_work, (p_check->>'path')::jsonpath, v_vars, true), false) then 'match' end;
      elsif p_check ? 'min' then
        v_min := (p_check->>'min')::int;
        if v_min is null or v_min < 1 then
          raise exception 'jsonpath min must be 1 or more.';
        end if;
        v_met_count := jsonb_array_length(jsonb_path_query_array_tz(p_work, (p_check->>'path')::jsonpath, v_vars, true));
        return jsonb_build_object('met', v_met_count >= v_min, 'met_count', v_met_count, 'total', v_min, 'found', null);
      else
        v_found := left(jsonb_path_query_first_tz(p_work, (p_check->>'path')::jsonpath, v_vars, true) #>> '{}', 200);
        if v_found is null and jsonb_path_exists_tz(p_work, (p_check->>'path')::jsonpath, v_vars, true) then
          v_found := '(found)';
        end if;
      end if;

    -- ---- Added for the Module 12 capstone (20261130190000). The inner check
    -- reads the object at "path" as if it were the whole work, with the key's
    -- variables carried in.
    when 'within' then
      if jsonb_typeof(p_check->'check') <> 'object' then
        raise exception 'A within check needs a check.';
      end if;
      v_value := p_work #> public.prove_path(p_check->'path');
      if jsonb_typeof(v_value) is distinct from 'object' then
        v_value := '{}'::jsonb;
      end if;
      if p_work ? '__let' then
        v_value := v_value || jsonb_build_object('__let', p_work->'__let');
      end if;
      return public.prove_check(v_value, p_check->'check');
    else
      raise exception 'Unknown check type %', coalesce(v_type, '(none)');
  end case;
  return jsonb_build_object('met', v_found is not null, 'met_count', (v_found is not null)::int, 'total', 1, 'found', v_found);
end;
$$;

-- prove_validate_key: 20261119204423, plus rollup competencies and cap_if.
create or replace function public.prove_validate_key(p_key jsonb)
returns void
language plpgsql
stable
set search_path = public
as $$
declare
  v_comp jsonb;
  v_part jsonb;
  v_crit jsonb;
  v_let jsonb;
  v_ids text[] := '{}';
  v_names text[] := '{}';
  v_total integer := 0;
  v_parts_total integer;
  v_lit text;
  v_expected integer;
  v_probe jsonb := public.prove_key_probe(p_key);
  v_key_literals text[] := public.prove_json_strings(p_key->'vars');
  v_rollup boolean;
begin
  if coalesce((p_key->>'format')::int, 0) <> 1 then
    raise exception 'The key must say "format": 1.';
  end if;
  if jsonb_typeof(p_key->'competencies') <> 'array' or jsonb_array_length(p_key->'competencies') = 0 then
    raise exception 'The key has no competencies.';
  end if;
  if p_key ? 'vars' and jsonb_typeof(p_key->'vars') <> 'object' then
    raise exception 'The key''s vars must be an object.';
  end if;
  if p_key ? 'let' then
    if jsonb_typeof(p_key->'let') <> 'array' then
      raise exception 'The key''s let must be an array.';
    end if;
    for v_let in select value from jsonb_array_elements(p_key->'let') loop
      if coalesce(v_let->>'name', '') !~ '^[A-Za-z_][A-Za-z0-9_]*$' or (v_let->>'name') = any(v_names) or (p_key->'vars') ? (v_let->>'name') then
        raise exception 'Each let needs its own name (letters, digits, _), not one of the vars.';
      end if;
      v_names := v_names || (v_let->>'name');
      if coalesce(v_let->>'path', '') = '' then
        raise exception 'Let % needs a path.', v_let->>'name';
      end if;
      if coalesce(v_let->>'mode', 'first') not in ('first', 'array', 'count', 'exists', 'min', 'max', 'last') then
        raise exception 'Let % has an unknown mode.', v_let->>'name';
      end if;
      perform public.prove_let_value('{}'::jsonb, v_let, v_probe->'__let');
    end loop;
  end if;
  v_expected := coalesce((p_key->>'total_points')::int, 100);
  if v_expected < 100 then
    raise exception 'total_points can''t be below 100.';
  end if;
  for v_comp in select value from jsonb_array_elements(p_key->'competencies') loop
    if coalesce(v_comp->>'id', '') = '' or (v_comp->>'id') = any(v_ids) then
      raise exception 'Each competency needs its own id.';
    end if;
    v_ids := v_ids || (v_comp->>'id');
    if jsonb_typeof(v_comp->'points') <> 'number' or (v_comp->>'points')::numeric <= 0 or (v_comp->>'points')::numeric <> trunc((v_comp->>'points')::numeric) then
      raise exception 'Competency % needs whole, positive points.', v_comp->>'id';
    end if;
    if coalesce(v_comp->>'deductions', 'clamp') not in ('clamp', 'after_cap') then
      raise exception 'Competency %: deductions is clamp or after_cap.', v_comp->>'id';
    end if;
    v_total := v_total + (v_comp->>'points')::int;
    v_rollup := coalesce((v_comp->>'rollup')::boolean, false);
    if v_rollup and coalesce((v_comp->>'judgment')::boolean, false) then
      raise exception 'Competency % can''t be both a rollup and a judgment.', v_comp->>'id';
    end if;
    if coalesce((v_comp->>'judgment')::boolean, false) or v_rollup then
      if jsonb_typeof(v_comp->'parts') <> 'array' or jsonb_array_length(v_comp->'parts') = 0 then
        raise exception 'Competency % needs parts.', v_comp->>'id';
      end if;
      v_parts_total := 0;
      for v_part in select value from jsonb_array_elements(v_comp->'parts') loop
        if coalesce(v_part->>'id', '') = '' or coalesce(v_part->>'label', '') = '' or jsonb_typeof(v_part->'points') <> 'number' then
          raise exception 'Each part of % needs an id, a label and points.', v_comp->>'id';
        end if;
        if (v_part->>'points')::numeric <= 0 or (v_part->>'points')::numeric <> trunc((v_part->>'points')::numeric) then
          raise exception 'Each part of % needs whole, positive points.', v_comp->>'id';
        end if;
        v_parts_total := v_parts_total + (v_part->>'points')::int;
        if v_part ? 'cap_if' then
          if jsonb_typeof(v_part->'cap_if'->'check') is distinct from 'object'
             or jsonb_typeof(v_part->'cap_if'->'max') is distinct from 'number'
             or (v_part->'cap_if'->>'max')::numeric <> trunc((v_part->'cap_if'->>'max')::numeric)
             or (v_part->'cap_if'->>'max')::int < 0 or (v_part->'cap_if'->>'max')::int >= (v_part->>'points')::int
             or coalesce(btrim(v_part->'cap_if'->>'reason'), '') = '' then
            raise exception 'Part % of %: cap_if needs a check, a whole max below the part''s points and a reason.', v_part->>'id', v_comp->>'id';
          end if;
          perform public.prove_check(v_probe, v_part->'cap_if'->'check');
        end if;
        for v_crit in select value from jsonb_array_elements(coalesce(v_part->'criteria', '[]'::jsonb)) loop
          perform public.prove_validate_criterion(v_crit, v_comp->>'id', v_probe);
          foreach v_lit in array v_key_literals loop
            if coalesce(v_crit->>'feedback', '') ~* ('\m' || public.prove_regex_escape(v_lit) || '\M') then
              raise exception 'Criterion % of %: the student feedback names a key value (%).', v_crit->>'id', v_comp->>'id', v_lit;
            end if;
          end loop;
        end loop;
      end loop;
      if not v_rollup and v_parts_total <> (v_comp->>'points')::int then
        raise exception 'The parts of % must add up to its points.', v_comp->>'id';
      end if;
    else
      for v_crit in select value from jsonb_array_elements(coalesce(v_comp->'criteria', '[]'::jsonb)) loop
        perform public.prove_validate_criterion(v_crit, v_comp->>'id', v_probe);
        foreach v_lit in array v_key_literals loop
          if coalesce(v_crit->>'feedback', '') ~* ('\m' || public.prove_regex_escape(v_lit) || '\M') then
            raise exception 'Criterion % of %: the student feedback names a key value (%).', v_crit->>'id', v_comp->>'id', v_lit;
          end if;
        end loop;
      end loop;
    end if;
  end loop;
  if v_total <> v_expected then
    raise exception 'The competencies must total % points, not %.', v_expected, v_total;
  end if;
  for v_crit in select value from jsonb_array_elements(coalesce(p_key->'critical', '[]'::jsonb)) loop
    if coalesce(v_crit->>'id', '') = '' or jsonb_typeof(v_crit->'check') <> 'object' or coalesce(btrim(v_crit->>'reason'), '') = '' then
      raise exception 'Each critical rule needs an id, a check and a reason.';
    end if;
    if coalesce(v_crit->>'effect', 'zero') not in ('zero', 'cap', 'flag') then
      raise exception 'Critical rule %: effect is zero, cap or flag.', v_crit->>'id';
    end if;
    if coalesce(v_crit->>'effect', 'zero') = 'cap' and (jsonb_typeof(v_crit->'cap') is distinct from 'number'
       or (v_crit->>'cap')::numeric <> trunc((v_crit->>'cap')::numeric) or (v_crit->>'cap')::int < 0 or (v_crit->>'cap')::int > 99) then
      raise exception 'Critical rule %: a cap needs whole points from 0 to 99.', v_crit->>'id';
    end if;
    -- reason: staff only. feedback (optional): pre-filled for the student, and
    -- like every student line, never naming what the rule looks for.
    foreach v_lit in array public.prove_check_literals(v_crit->'check') || v_key_literals loop
      if coalesce(v_crit->>'feedback', '') ~* ('\m' || public.prove_regex_escape(v_lit) || '\M') then
        raise exception 'Critical rule %: the student feedback names what it looks for (%).', v_crit->>'id', v_lit;
      end if;
    end loop;
    perform public.prove_check(v_probe, v_crit->'check');
  end loop;
end;
$$;

-- prove_score: 20261119204423, plus rollup competencies and cap_if.
create or replace function public.prove_score(p_work jsonb, p_key jsonb)
returns jsonb
language plpgsql
stable
set search_path = public
as $$
declare
  v_comp jsonb;
  v_part jsonb;
  v_crit jsonb;
  v_let jsonb;
  v_scored jsonb;
  v_criteria jsonb;
  v_parts jsonb;
  v_part_criteria jsonb;
  v_part_earned integer;
  v_part_capped text;
  v_earned integer;
  v_points integer;
  v_comps jsonb := '[]'::jsonb;
  v_auto_points integer := 0;
  v_auto_earned integer := 0;
  v_writing_points integer := 0;
  v_writing_suggested integer := 0;
  v_critical jsonb := '[]'::jsonb;
  v_noted jsonb := '[]'::jsonb;
  v_entry jsonb;
  v_effect text;
  v_cap integer;
  v_total integer;
  v_feedback text;
  v_judgment boolean;
  v_rollup boolean;
  v_ratio numeric;
  v_vars jsonb;
begin
  perform public.prove_validate_key(p_key);
  -- The work is the student's; __let is the engine's. A work package that
  -- isn't an object holds nothing a check can read.
  p_work := case when jsonb_typeof(p_work) = 'object' then p_work - '__let' else '{}'::jsonb end;
  if p_key ? 'vars' or p_key ? 'let' then
    v_vars := coalesce(p_key->'vars', '{}'::jsonb);
    for v_let in select value from jsonb_array_elements(coalesce(p_key->'let', '[]'::jsonb)) loop
      v_vars := v_vars || jsonb_build_object(v_let->>'name', coalesce(public.prove_let_value(p_work, v_let, v_vars), 'null'::jsonb));
    end loop;
    p_work := p_work || jsonb_build_object('__let', v_vars);
  end if;
  for v_comp in select value from jsonb_array_elements(p_key->'competencies') loop
    v_points := (v_comp->>'points')::int;
    v_judgment := coalesce((v_comp->>'judgment')::boolean, false);
    v_rollup := coalesce((v_comp->>'rollup')::boolean, false);
    v_parts := '[]'::jsonb;
    v_criteria := '[]'::jsonb;
    if v_rollup then
      -- Equal-weight parts (one per ticket): the competency's points are its
      -- share of the average of the parts' earned / points.
      v_ratio := 0;
      for v_part in select value from jsonb_array_elements(v_comp->'parts') loop
        v_part_criteria := '[]'::jsonb;
        for v_crit in select value from jsonb_array_elements(coalesce(v_part->'criteria', '[]'::jsonb)) loop
          v_scored := public.prove_score_criterion(p_work, v_crit);
          v_part_criteria := v_part_criteria || v_scored;
        end loop;
        v_part_earned := public.prove_sum_earned(v_part_criteria, (v_part->>'points')::int, v_comp->>'deductions');
        v_ratio := v_ratio + v_part_earned::numeric / (v_part->>'points')::numeric;
        v_criteria := v_criteria || v_part_criteria;
        v_parts := v_parts || jsonb_build_object('id', v_part->>'id', 'label', v_part->>'label', 'points', (v_part->>'points')::int,
          'earned', v_part_earned, 'criteria', v_part_criteria);
      end loop;
      v_earned := least(v_points, round(v_points * v_ratio / jsonb_array_length(v_comp->'parts')))::int;
      v_auto_points := v_auto_points + v_points;
      v_auto_earned := v_auto_earned + v_earned;
    elsif v_judgment then
      v_earned := 0;
      for v_part in select value from jsonb_array_elements(v_comp->'parts') loop
        v_part_criteria := '[]'::jsonb;
        for v_crit in select value from jsonb_array_elements(coalesce(v_part->'criteria', '[]'::jsonb)) loop
          v_scored := public.prove_score_criterion(p_work, v_crit);
          v_part_criteria := v_part_criteria || v_scored;
        end loop;
        v_part_earned := public.prove_sum_earned(v_part_criteria, (v_part->>'points')::int, v_comp->>'deductions');
        v_part_capped := null;
        if v_part ? 'cap_if' and (public.prove_check(p_work, v_part->'cap_if'->'check')->>'met')::boolean then
          if v_part_earned > (v_part->'cap_if'->>'max')::int then
            v_part_earned := (v_part->'cap_if'->>'max')::int;
            v_part_capped := v_part->'cap_if'->>'reason';
          end if;
        end if;
        v_earned := v_earned + v_part_earned;
        v_criteria := v_criteria || v_part_criteria;
        v_parts := v_parts || (jsonb_build_object('id', v_part->>'id', 'label', v_part->>'label', 'points', (v_part->>'points')::int,
          'suggested', v_part_earned, 'criteria', v_part_criteria)
          || case when v_part_capped is not null then jsonb_build_object('capped', v_part_capped) else '{}'::jsonb end);
      end loop;
      v_earned := least(v_earned, v_points);
      v_writing_points := v_writing_points + v_points;
      v_writing_suggested := v_writing_suggested + v_earned;
    else
      for v_crit in select value from jsonb_array_elements(coalesce(v_comp->'criteria', '[]'::jsonb)) loop
        v_scored := public.prove_score_criterion(p_work, v_crit);
        v_criteria := v_criteria || v_scored;
      end loop;
      v_earned := public.prove_sum_earned(v_criteria, v_points, v_comp->>'deductions');
      v_auto_points := v_auto_points + v_points;
      v_auto_earned := v_auto_earned + v_earned;
    end if;
    select string_agg(c->>'student_feedback', ' ') into v_feedback from jsonb_array_elements(v_criteria) c where c->>'student_feedback' is not null;
    -- A rollup keeps its criteria inside its parts (the sheet draws them there).
    if v_rollup then v_criteria := '[]'::jsonb; end if;
    v_comps := v_comps || jsonb_build_object(
      'id', v_comp->>'id', 'label', coalesce(v_comp->>'label', v_comp->>'id'), 'points', v_points, 'judgment', v_judgment,
      'earned', case when v_judgment then null else v_earned end,
      'suggested', case when v_judgment then v_earned else null end,
      'criteria', v_criteria, 'parts', v_parts, 'student_feedback', v_feedback);
  end loop;
  for v_crit in select value from jsonb_array_elements(coalesce(p_key->'critical', '[]'::jsonb)) loop
    if (public.prove_check(p_work, v_crit->'check')->>'met')::boolean then
      v_effect := coalesce(v_crit->>'effect', 'zero');
      v_entry := jsonb_build_object('id', v_crit->>'id', 'reason', v_crit->>'reason', 'feedback', nullif(btrim(v_crit->>'feedback'), ''));
      if v_crit ? 'effect' then
        v_entry := v_entry || jsonb_build_object('effect', v_effect) || case when v_effect = 'cap' then jsonb_build_object('cap', (v_crit->>'cap')::int) else '{}'::jsonb end;
      end if;
      if v_effect = 'zero' then
        v_critical := v_critical || v_entry;
      else
        v_noted := v_noted || v_entry;
        if v_effect = 'cap' then
          v_cap := least(coalesce(v_cap, 100), (v_crit->>'cap')::int);
        end if;
      end if;
    end if;
  end loop;
  -- A critical error is an automatic zero: every competency, part and total
  -- is recommended as 0. What the criteria found is kept for staff
  -- (earned_before_critical / suggested_before_critical), with every reason.
  -- The student lines keep only coaching: a "met" (positive) line never sits
  -- beside a critical error.
  if jsonb_array_length(v_critical) > 0 then
    select coalesce(jsonb_agg(
      c || jsonb_build_object(
        'student_feedback', (select string_agg(cr->>'student_feedback', ' ' order by k)
                             from jsonb_array_elements(c->'criteria') with ordinality as z(cr, k)
                             where cr->>'met' is distinct from 'met' and cr->>'student_feedback' is not null),
        'earned', case when (c->>'judgment')::boolean then null else 0 end,
        'suggested', case when (c->>'judgment')::boolean then 0 else null end,
        'earned_before_critical', c->'earned',
        'suggested_before_critical', c->'suggested',
        'parts', coalesce((select jsonb_agg(p || jsonb_build_object('suggested', 0, 'suggested_before_critical', p->'suggested') order by n)
                           from jsonb_array_elements(c->'parts') with ordinality as x(p, n)), '[]'::jsonb))
      order by i), '[]'::jsonb)
    into v_comps
    from jsonb_array_elements(v_comps) with ordinality as y(c, i);
    return jsonb_build_object(
      'competencies', v_comps,
      'automatic_points', v_auto_points, 'automatic_earned', 0,
      'writing_points', v_writing_points, 'writing_suggested', 0,
      'automatic_earned_before_critical', v_auto_earned,
      'writing_suggested_before_critical', v_writing_suggested,
      'recommended_total', 0,
      'critical_error', true,
      'critical_reasons', v_critical || v_noted,
      'recommended_score', 0);
  end if;
  -- The total never passes 100 (a key may total more); a cap rule that fired
  -- caps the recommended score, and the uncapped total is kept beside it.
  v_total := least(v_auto_earned + v_writing_suggested, 100);
  return jsonb_build_object(
    'competencies', v_comps,
    'automatic_points', v_auto_points, 'automatic_earned', v_auto_earned,
    'writing_points', v_writing_points, 'writing_suggested', v_writing_suggested,
    'recommended_total', v_total,
    'critical_error', false,
    'critical_reasons', v_noted,
    'recommended_score', least(v_total, coalesce(v_cap, 100)));
end;
$$;

revoke all on function public.prove_check(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.prove_validate_key(jsonb) from public, anon, authenticated;
revoke all on function public.prove_score(jsonb, jsonb) from public, anon, authenticated;

-- ------------------------------------------------------------ 4. capstone record
-- A student can no longer write an HDESK capstone_submissions row from the
-- browser. Every other track keeps its own insert.
drop policy if exists capstone_own_insert on public.capstone_submissions;
create policy capstone_own_insert on public.capstone_submissions
  for insert to authenticated
  with check (user_id = auth.uid() and track_code <> 'HDESK' and public.has_module_write_access(track_code));

-- The official grade writes the record. It never reads the recommendation or
-- the key: the row holds the instructor's own competency points only (the
-- student can read their own row).
create or replace function public.hdesk_capstone_record_from_grade()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempt public.lab_attempts%rowtype;
  v_breakdown jsonb;
  v_found boolean;
  v_critical boolean := coalesce(new.critical_error, false);
begin
  select * into v_attempt from public.lab_attempts where id = new.lab_attempt_id;
  if not found or v_attempt.track_code <> 'HDESK' or v_attempt.lab_key <> 'lab-its-12-capstone' then
    return null;
  end if;
  select coalesce(jsonb_object_agg(item->>'id', (item->>'earned')::int), '{}'::jsonb) into v_breakdown
  from jsonb_array_elements(coalesce(new.competency_scores, '[]'::jsonb)) item
  where item->>'id' in ('ranking', 'tickets', 'kb', 'afterAction') and jsonb_typeof(item->'earned') = 'number';

  if new.decision = 'approved' and not v_critical and new.official_score is not null and new.official_score >= public.lab_pass_mark() then
    update public.capstone_submissions
    set answers = jsonb_build_object('attemptId', v_attempt.id, 'breakdown', v_breakdown, 'criticalErrors', '[]'::jsonb),
        score = new.official_score, submitted_at = now(),
        critical_error_count = 0, passed_critical_error_gate = true,
        rubric_version = v_attempt.rubric_version, scoring_engine_version = 'prove-engine-v1', pass_threshold = public.lab_pass_mark()
    where user_id = v_attempt.user_id and track_code = 'HDESK' and stage = 12 and answers->>'attemptId' = v_attempt.id::text;
    v_found := found;
    if not v_found then
      insert into public.capstone_submissions (user_id, track_code, stage, answers, score, submitted_at,
        critical_error_count, passed_critical_error_gate, rubric_version, scoring_engine_version, pass_threshold)
      values (v_attempt.user_id, 'HDESK', 12,
        jsonb_build_object('attemptId', v_attempt.id, 'breakdown', v_breakdown, 'criticalErrors', '[]'::jsonb),
        new.official_score, now(), 0, true, v_attempt.rubric_version, 'prove-engine-v1', public.lab_pass_mark());
    end if;
  else
    -- A correction that takes a pass back: the row stays, marked withdrawn.
    update public.capstone_submissions
    set answers = answers || jsonb_build_object('withdrawn', true),
        score = coalesce(new.official_score, 0),
        critical_error_count = case when v_critical then 1 else 0 end,
        passed_critical_error_gate = not v_critical
    where user_id = v_attempt.user_id and track_code = 'HDESK' and stage = 12 and answers->>'attemptId' = v_attempt.id::text;
  end if;
  return null;
end;
$$;

revoke all on function public.hdesk_capstone_record_from_grade() from public, anon, authenticated;

drop trigger if exists hdesk_capstone_record_from_grade on public.lab_attempt_grades;
create trigger hdesk_capstone_record_from_grade
  after insert on public.lab_attempt_grades
  for each row execute function public.hdesk_capstone_record_from_grade();

-- ------------------------------------------------------------ 5. backup
create table if not exists public.module_progress_its12_gate_backup (
  user_id uuid not null,
  track_code text not null,
  module_key text not null,
  state public.progress_state not null,
  percent integer,
  completed_at timestamptz,
  backed_up_at timestamptz not null default now(),
  primary key (user_id, module_key)
);
comment on table public.module_progress_its12_gate_backup is
  'Before-image of the Help Desk its-12 module_progress rows demoted by 20261130190000_hdesk_its12_prove.sql. Used only by that migration''s rollback.';
alter table public.module_progress_its12_gate_backup enable row level security;
revoke all on public.module_progress_its12_gate_backup from public, anon, authenticated;

-- ------------------------------------------------------------ 6. demotion
insert into public.module_progress_its12_gate_backup (user_id, track_code, module_key, state, percent, completed_at)
select mp.user_id, mp.track_code, mp.module_key, mp.state, mp.percent, mp.completed_at
from public.module_progress mp
where mp.track_code = 'HDESK'
  and mp.module_key = 'its-12'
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
  and mp.module_key = 'its-12'
  and mp.state = 'complete'
  and not exists (
    select 1 from public.student_verified_module_progress v
    where v.user_id = mp.user_id and v.track_code = mp.track_code
      and v.module_key = mp.module_key and v.complete
  );
alter table public.module_progress enable trigger module_progress_touch;
alter table public.module_progress enable trigger module_progress_guard_immutable;
