-- Help Desk capstone gate: Module 11 (key its-09) A+ content (2026-12-30).
--
-- What changes, in public.hdesk_capstone_gate_items only:
--   1. Seven new Module 11 items: Lessons 11.6 to 11.10 (readings 6 to 10) and
--      the two A+ Checks (flags aplusMeasuresCheckCompleted and
--      aplusThreatsCheckCompleted).
--   2. Two corrected labels on existing Module 11 rows: the lab numbers
--      (Lab 11.15 and Lab 11.16).
-- No row is deleted, no key changes, no table or function changes, and no
-- student data is touched. Safe to run twice.
--
-- Apply AFTER the page that has Lessons 11.6 to 11.10 and the two A+ Checks is
-- deployed. Applied earlier, students would be told about items they cannot
-- open yet.
--
-- Rollback:
--   delete from public.hdesk_capstone_gate_items where module_key = 'its-09'
--     and item_key in ('its-09-reading-6', 'its-09-reading-7', 'its-09-reading-8', 'its-09-reading-9',
--       'its-09-reading-10', 'aplusMeasuresCheckCompleted', 'aplusThreatsCheckCompleted');
--   update public.hdesk_capstone_gate_items set label = 'Lab 11.1 · Guided lab' where module_key = 'its-09' and item_key = 'lab-its-09-security-incidents';
--   update public.hdesk_capstone_gate_items set label = 'Lab 11.2 · Practice tickets' where module_key = 'its-09' and item_key = 'lab-its-09-practice-tickets';

insert into public.hdesk_capstone_gate_items (module_key, module_number, kind, item_key, state_path, label, action, link, sort) values
  ('its-09', 11, 'reading', 'its-09-reading-6', array['its-09-readings-v1', 'readings', 'its-09-reading-6'], 'Reading 6', 'Mark as done', '#/program/it-support/module/11', 11006),
  ('its-09', 11, 'reading', 'its-09-reading-7', array['its-09-readings-v1', 'readings', 'its-09-reading-7'], 'Reading 7', 'Mark as done', '#/program/it-support/module/11', 11007),
  ('its-09', 11, 'reading', 'its-09-reading-8', array['its-09-readings-v1', 'readings', 'its-09-reading-8'], 'Reading 8', 'Mark as done', '#/program/it-support/module/11', 11008),
  ('its-09', 11, 'reading', 'its-09-reading-9', array['its-09-readings-v1', 'readings', 'its-09-reading-9'], 'Reading 9', 'Mark as done', '#/program/it-support/module/11', 11009),
  ('its-09', 11, 'reading', 'its-09-reading-10', array['its-09-readings-v1', 'readings', 'its-09-reading-10'], 'Reading 10', 'Mark as done', '#/program/it-support/module/11', 11010),
  ('its-09', 11, 'check', 'aplusMeasuresCheckCompleted', array['its09-page-v1', 'aplusMeasuresCheckCompleted'], 'A+ check: Security measures', 'Pass at 70%', '#/program/it-support/module/11', 11103),
  ('its-09', 11, 'check', 'aplusThreatsCheckCompleted', array['its09-page-v1', 'aplusThreatsCheckCompleted'], 'A+ check: Threats, evidence and disposal', 'Pass at 70%', '#/program/it-support/module/11', 11104)
on conflict (module_key, kind, item_key) do nothing;

update public.hdesk_capstone_gate_items set label = 'Lab 11.15 · Guided lab'
  where module_key = 'its-09' and kind = 'lab' and item_key = 'lab-its-09-security-incidents';
update public.hdesk_capstone_gate_items set label = 'Lab 11.16 · Practice tickets'
  where module_key = 'its-09' and kind = 'lab' and item_key = 'lab-its-09-practice-tickets';
