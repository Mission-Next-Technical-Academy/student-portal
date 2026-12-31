-- SOC Prove It: remove browser-calculated scores from saved drafts.
-- docs/workstreams/SOC_SERVER_ONLY_SCORING_SPRINT.md, Sprint 4.
--
-- Earlier versions of the SOC modules saved the Prove It score and rubric
-- result in the student's own draft (module_progress.case_state). The portal
-- removes them when a draft loads (portal/soc-prove-work.js). This does the same
-- in the database, for drafts nobody has opened since:
--   1. soc_prove_clean_case_state(): removes the listed fields from the listed
--      Prove It drafts, and nothing else. Quiz, knowledge-check and practice
--      scores, notes, tickets and every other lab stay as they are.
--   2. A guard on module_progress, so a tab still running old code can't save
--      them again.
--   3. One pass over existing SOCAN rows. It keeps updated_at, which staff see
--      as the student's last activity. No module state or completion changes.
--
-- lab_attempts is untouched: a submitted score stays on its attempt.
--
-- DRY RUN: run this file between "begin;" and "rollback;". The notice gives the
-- number of rows for each module, never a student's work.
--
-- ROLLBACK: the removed scores are not kept and can't be put back (the score
-- the student submitted is still on lab_attempts). To remove the guard:
--   drop trigger if exists module_progress_a_soc_prove_clean on public.module_progress;
--   drop function if exists public.soc_prove_clean_on_save();
--   drop function if exists public.soc_prove_clean_case_state(text, jsonb);
--   drop function if exists public.soc_prove_clean_draft(jsonb);
--   drop function if exists public.soc_prove_clean_review(jsonb);

-- ------------------------------------------------------------ 1. the fields
-- One saved Prove It record, and the ticket inside it. Mirrors stripDraft() in
-- portal/soc-prove-work.js.
create or replace function public.soc_prove_clean_draft(p_record jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  v jsonb;
begin
  if p_record is null or jsonb_typeof(p_record) <> 'object' then
    return p_record;
  end if;
  v := p_record - array['score', 'bestScore', 'breakdown', 'feedback', 'assessmentScore'];
  if jsonb_typeof(v->'reviewPayload') = 'object' then
    v := jsonb_set(v, '{reviewPayload}', public.soc_prove_clean_review(v->'reviewPayload'));
  end if;
  if jsonb_typeof(v->'caseRecord') = 'object' then
    v := jsonb_set(v, '{caseRecord}', public.soc_prove_clean_draft(v->'caseRecord'));
  end if;
  -- Module 5 keeps a copy of every submission.
  if jsonb_typeof(v->'assessmentAttempts') = 'array' then
    v := jsonb_set(v, '{assessmentAttempts}', (
      select coalesce(jsonb_agg(public.soc_prove_clean_review(a) || case when jsonb_typeof(a->'caseRecord') = 'object'
        then jsonb_build_object('caseRecord', public.soc_prove_clean_draft(a->'caseRecord')) else '{}'::jsonb end order by n), '[]'::jsonb)
      from jsonb_array_elements(v->'assessmentAttempts') with ordinality x(a, n) where jsonb_typeof(a) = 'object'));
  end if;
  return v;
end;
$$;

-- What a saved review payload may keep: which submission it was, and the
-- student's own work.
create or replace function public.soc_prove_clean_review(p_payload jsonb)
returns jsonb
language sql
immutable
set search_path = public
as $$
  select coalesce(jsonb_object_agg(key, case when key = 'intelligenceVerdicts' and jsonb_typeof(value) = 'array' then (
      select coalesce(jsonb_agg((select coalesce(jsonb_object_agg(k, w), '{}'::jsonb) from jsonb_each(verdict) e(k, w)
        where k in ('indicatorId', 'value', 'type', 'origin', 'decision', 'rationale', 'recordedAt')) order by n), '[]'::jsonb)
      from jsonb_array_elements(value) with ordinality x(verdict, n) where jsonb_typeof(verdict) = 'object')
    else value end), '{}'::jsonb)
  from jsonb_each(p_payload)
  where key in ('caseId', 'scenarioId', 'revision', 'attemptNumber', 'submittedAt', 'intelligenceVerdicts', 'responseReview');
$$;

-- A module's drafts: only the Prove It record in each. Module 2 never saved one.
create or replace function public.soc_prove_clean_case_state(p_module_key text, p_case_state jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  v_path text[] := case p_module_key
    when 'soc-01' then '{m01-first-soc-alert-v2,lab2}'
    when 'soc-03' then '{m03-siem-signal-room-v1}'
    when 'soc-04' then '{m04-detection-enrichment-v1}'
    when 'soc-05' then '{m05-endpoint-chain-v1}'
    when 'soc-06' then '{m06-hypothesis-hunt-v1,independentLab}'
    when 'soc-07' then '{m07-network-email-investigation-v1}'
    when 'soc-08' then '{m08-exposure-prioritization-v1}'
    when 'soc-09' then '{m09-proportional-response-v1}'
    when 'soc-10' then '{m10-assessment-lab-v2}'
    when 'soc-11' then '{m11-executive-report-v1}'
    when 'soc-12' then '{m12-integrated-capstone-v1}'
  end::text[];
  v_draft jsonb;
begin
  if v_path is null or p_case_state is null or jsonb_typeof(p_case_state #> v_path) is distinct from 'object' then
    return p_case_state;
  end if;
  v_draft := public.soc_prove_clean_draft(p_case_state #> v_path);
  if p_module_key = 'soc-12' then
    v_draft := v_draft - 'criticalErrors';
  end if;
  return jsonb_set(p_case_state, v_path, v_draft, false);
end;
$$;

-- ------------------------------------------------------------ 2. the guard
-- Runs before module_progress_bump_case_rev, which compares the saved draft.
create or replace function public.soc_prove_clean_on_save()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.track_code = 'SOCAN' then
    new.case_state := public.soc_prove_clean_case_state(new.module_key, new.case_state);
  end if;
  return new;
end;
$$;
revoke all on function public.soc_prove_clean_draft(jsonb) from public, anon, authenticated;
revoke all on function public.soc_prove_clean_review(jsonb) from public, anon, authenticated;
revoke all on function public.soc_prove_clean_case_state(text, jsonb) from public, anon, authenticated;
revoke all on function public.soc_prove_clean_on_save() from public, anon, authenticated;

drop trigger if exists module_progress_a_soc_prove_clean on public.module_progress;
create trigger module_progress_a_soc_prove_clean
  before insert or update of case_state on public.module_progress
  for each row execute function public.soc_prove_clean_on_save();

-- ------------------------------------------------------------ 3. existing drafts
do $$
declare
  v_row record;
begin
  -- Keeps updated_at. Inside this transaction only.
  alter table public.module_progress disable trigger module_progress_touch;
  for v_row in
    with cleaned as (
      update public.module_progress mp
      set case_state = public.soc_prove_clean_case_state(mp.module_key, mp.case_state)
      where mp.track_code = 'SOCAN'
        and mp.case_state is distinct from public.soc_prove_clean_case_state(mp.module_key, mp.case_state)
      returning mp.module_key
    )
    select module_key, count(*) as n from cleaned group by module_key order by module_key
  loop
    raise notice 'SOC drafts cleaned: % %', v_row.module_key, v_row.n;
  end loop;
  alter table public.module_progress enable trigger module_progress_touch;
end $$;
