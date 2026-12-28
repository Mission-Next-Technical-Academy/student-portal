-- Help Desk Module 2 (key its-10) Prove It moves to rubric version
-- hdesk-its-10-prove-v2 (the updated queue shift). Dated 2026-12-28.
--
-- Why: the queue form and the shift changed, so work sent from the new page
-- must be scored by a version 2 answer key. No key is created here: the
-- repository is public, and the version 2 key is loaded by hand.
--
-- What changes
--   1. Guard: refuses to run while a version 1 attempt is submitted and not yet
--      reviewed. Review it first (approve or return), then apply.
--   2. The version 1 key of lab-its-10-prove-it is retired (is_active false).
--      The row is kept. Attempts, recommendations and grades made under version
--      1 stay as they are.
--   No table, view, function, grant or policy changes.
--
-- Production order (a person does each step):
--   1. Review any waiting version 1 attempt.
--   2. Apply this migration.
--   3. Merge right away and wait for the deploy.
--   4. Load the version 2 key in the SQL Editor.
--   5. Rescore anything sent between steps 3 and 4 (rescore_lab_attempt).
-- A version 1 attempt sent after step 2 has no active version 1 key: the
-- instructor scores it by hand.
--
-- ROLLBACK (SQL Editor, one transaction, together with reverting the pull
-- request; never while a version 2 attempt waits for review):
--   update public.assessment_answer_keys set is_active = false
--     where track_code = 'HDESK' and lab_key = 'lab-its-10-prove-it' and is_active;
--   update public.assessment_answer_keys set is_active = true
--     where id = (select id from public.assessment_answer_keys
--                 where track_code = 'HDESK' and lab_key = 'lab-its-10-prove-it'
--                   and rubric_version = 'hdesk-its-10-prove-v1'
--                 order by revision desc, created_at desc limit 1);

do $$
begin
  if exists (
    select 1 from public.lab_attempts
    where track_code = 'HDESK' and lab_key = 'lab-its-10-prove-it'
      and rubric_version = 'hdesk-its-10-prove-v1'
      and completed_at is not null and reviewed_at is null and superseded_at is null
  ) then
    raise exception 'lab-its-10-prove-it has version 1 attempts waiting for review. Review them, then apply this migration.';
  end if;
end;
$$;

update public.assessment_answer_keys
set is_active = false
where track_code = 'HDESK'
  and lab_key = 'lab-its-10-prove-it'
  and rubric_version = 'hdesk-its-10-prove-v1'
  and is_active;
