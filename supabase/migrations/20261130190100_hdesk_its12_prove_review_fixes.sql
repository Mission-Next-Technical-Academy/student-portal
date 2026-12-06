-- Help Desk Module 12 capstone: two review fixes to 20261130190000_hdesk_its12_prove.sql.
-- A separate file because 20261130190000 was already applied to staging.
--
--   1. A pass the instructor later takes back (a correction to "returned") now
--      leaves no score, no submitted time and no critical-error gate on its
--      capstone_submissions row, so capstone_scorecard and the completion
--      snapshot no longer count it. The row stays (answers.withdrawn = true,
--      the official score it was corrected to in answers.withdrawnScore).
--   2. prove_validate_key: the whole, positive points check on a part applies
--      only to the parts that are new (a rollup competency's parts, or a part
--      with cap_if). An existing key's judgment parts are checked as they were
--      in 20261119204423.
--
-- ROLLBACK (SQL Editor): re-run the two "create or replace function" statements
-- from 20261130190000_hdesk_its12_prove.sql (hdesk_capstone_record_from_grade
-- and prove_validate_key).
--
-- Dated 2026-11-30.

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
    -- A correction that takes a pass back: the row stays, marked withdrawn, and
    -- no longer counts as a score, a submission or a passed gate.
    update public.capstone_submissions
    set answers = answers || jsonb_build_object('withdrawn', true, 'withdrawnScore', coalesce(new.official_score, 0)),
        score = null, submitted_at = null, passed_critical_error_gate = null,
        critical_error_count = case when v_critical then 1 else 0 end
    where user_id = v_attempt.user_id and track_code = 'HDESK' and stage = 12 and answers->>'attemptId' = v_attempt.id::text;
  end if;
  return null;
end;
$$;

revoke all on function public.hdesk_capstone_record_from_grade() from public, anon, authenticated;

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
        -- Whole, positive points: only on the parts that are new (a rollup's
        -- parts, a part with cap_if). An older key's parts are checked as before.
        if (v_rollup or v_part ? 'cap_if')
           and ((v_part->>'points')::numeric <= 0 or (v_part->>'points')::numeric <> trunc((v_part->>'points')::numeric)) then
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

revoke all on function public.prove_validate_key(jsonb) from public, anon, authenticated;
