-- Help Desk capstone gate: Module 1 (key its-01) A+ content (2026-12-27).
--
-- What changes, in public.hdesk_capstone_gate_items only:
--   1. Three new Module 1 items: Lesson 1.4 and Lesson 1.5 (readings 4 and 5)
--      and the A+ Check (flag aplusCore2CheckCompleted).
--   2. Four corrected values on existing Module 1 rows: the two lab numbers
--      (Lab 1.8 and Lab 1.9), the label of the Knowledge Check's second flag
--      (aplusCheckCompleted, which the Knowledge Check writes), and the
--      Orientation check's pass mark (all six right).
-- No row is deleted, no key changes, no table or function changes, and no
-- student data is touched. Safe to run twice.
--
-- Apply AFTER the page that has Lessons 1.4, 1.5 and the A+ Check is deployed.
-- Applied earlier, students would be told about items they cannot open yet.
--
-- Rollback:
--   delete from public.hdesk_capstone_gate_items where module_key = 'its-01'
--     and item_key in ('its-01-reading-4', 'its-01-reading-5', 'aplusCore2CheckCompleted');
--   update public.hdesk_capstone_gate_items set label = 'Lab 1.1 · Guided lab' where module_key = 'its-01' and item_key = 'lab-its-01-ticket-triage';
--   update public.hdesk_capstone_gate_items set label = 'Lab 1.2 · Practice tickets' where module_key = 'its-01' and item_key = 'lab-its-01-practice-tickets';
--   update public.hdesk_capstone_gate_items set label = 'A+ check' where module_key = 'its-01' and item_key = 'aplusCheckCompleted';
--   update public.hdesk_capstone_gate_items set action = 'Pass at 70%' where module_key = 'its-01' and item_key = 'orientationCheckCompleted';

insert into public.hdesk_capstone_gate_items (module_key, module_number, kind, item_key, state_path, label, action, link, sort) values
  ('its-01', 1, 'reading', 'its-01-reading-4', array['its-01-readings-v1', 'readings', 'its-01-reading-4'], 'Reading 4', 'Mark as done', '#/program/it-support/module/1', 1004),
  ('its-01', 1, 'reading', 'its-01-reading-5', array['its-01-readings-v1', 'readings', 'its-01-reading-5'], 'Reading 5', 'Mark as done', '#/program/it-support/module/1', 1005),
  ('its-01', 1, 'check', 'aplusCore2CheckCompleted', array['its01-lms-validation-v1', 'aplusCore2CheckCompleted'], 'A+ check', 'Pass at 70%', '#/program/it-support/module/1', 1104)
on conflict (module_key, kind, item_key) do nothing;

update public.hdesk_capstone_gate_items set label = 'Lab 1.8 · Guided lab'
  where module_key = 'its-01' and kind = 'lab' and item_key = 'lab-its-01-ticket-triage';
update public.hdesk_capstone_gate_items set label = 'Lab 1.9 · Practice tickets'
  where module_key = 'its-01' and kind = 'lab' and item_key = 'lab-its-01-practice-tickets';
update public.hdesk_capstone_gate_items set label = 'Knowledge check (A+ questions)'
  where module_key = 'its-01' and kind = 'check' and item_key = 'aplusCheckCompleted';
update public.hdesk_capstone_gate_items set action = 'Pass at 100%'
  where module_key = 'its-01' and kind = 'check' and item_key = 'orientationCheckCompleted';
