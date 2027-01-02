-- Help Desk Module 12 (key its-12) capstone moves to rubric version
-- it-support-capstone-v4. Dated 2027-01-02.
--
-- Why: the graded form changed (more evidence on the screens), so work sent from
-- the new page must be scored by a version 4 answer key. No key is created here:
-- the repository is public, and the version 4 key is loaded by hand.
--
-- What changes
--   1. Guard: refuses to run while a version 3 attempt is submitted and not yet
--      reviewed. Review it first (approve or return), then apply.
--   2. The version 3 key of lab-its-12-capstone is retired (is_active false).
--      The row is kept. Attempts, recommendations and grades made under version
--      3 stay as they are.
--   No table, view, function, grant or policy changes.
--
-- Production order (a person does each step):
--   1. Check no version 3 attempt waits; review any that does.
--   2. Dry run the version 4 key (it rolls back).
--   3. Dry run this migration.
--   4. Apply this migration.
--   5. Merge right away and wait for the deploy.
--   6. Load the version 4 key in the SQL Editor.
--   7. Rescore anything sent between steps 5 and 6 (rescore_lab_attempt).
-- A version 3 attempt sent after step 4 has no active version 3 key: the
-- instructor scores it by hand.
--
-- ROLLBACK (SQL Editor, one transaction, together with reverting the pull
-- request; never while a version 4 attempt waits for review):
--   update public.assessment_answer_keys set is_active = false
--     where track_code = 'HDESK' and lab_key = 'lab-its-12-capstone' and is_active;
--   update public.assessment_answer_keys set is_active = true
--     where id = (select id from public.assessment_answer_keys
--                 where track_code = 'HDESK' and lab_key = 'lab-its-12-capstone'
--                   and rubric_version = 'it-support-capstone-v3'
--                 order by revision desc, created_at desc limit 1);

do $$
begin
  if exists (
    select 1 from public.lab_attempts
    where track_code = 'HDESK' and lab_key = 'lab-its-12-capstone'
      and rubric_version = 'it-support-capstone-v3'
      and completed_at is not null and reviewed_at is null and superseded_at is null
  ) then
    raise exception 'lab-its-12-capstone has version 3 attempts waiting for review. Review them, then apply this migration.';
  end if;
end;
$$;

update public.assessment_answer_keys
set is_active = false
where track_code = 'HDESK'
  and lab_key = 'lab-its-12-capstone'
  and rubric_version = 'it-support-capstone-v3'
  and is_active;
