-- Help Desk capstone gate: Module 3 (key its-11) A+ content (2026-12-28).
--
-- What changes, in public.hdesk_capstone_gate_items only:
--   1. Three new Module 3 items: Lessons 3.4 and 3.5 (readings 4 and 5) and
--      the A+ Check (flag aplusCore2CheckCompleted).
--   2. Two corrected lab numbers on existing Module 3 rows (Lab 3.8 and
--      Lab 3.9).
-- No row is deleted, no key changes, no table or function changes, and no
-- student data is touched. Safe to run twice.
--
-- Apply AFTER the page that has Lessons 3.4 and 3.5 and the A+ Check is
-- deployed. Applied earlier, students would be told about items they cannot
-- open yet.
--
-- Rollback:
--   delete from public.hdesk_capstone_gate_items where module_key = 'its-11'
--     and item_key in ('its-11-reading-4', 'its-11-reading-5', 'aplusCore2CheckCompleted');
--   update public.hdesk_capstone_gate_items set label = 'Lab 3.1 · Guided lab' where module_key = 'its-11' and item_key = 'lab-its-11-handoff-documentation';
--   update public.hdesk_capstone_gate_items set label = 'Lab 3.2 · Practice tickets' where module_key = 'its-11' and item_key = 'lab-its-11-practice-tickets';

insert into public.hdesk_capstone_gate_items (module_key, module_number, kind, item_key, state_path, label, action, link, sort) values
  ('its-11', 3, 'reading', 'its-11-reading-4', array['its-11-readings-v1', 'readings', 'its-11-reading-4'], 'Reading 4', 'Mark as done', '#/program/it-support/module/3', 3004),
  ('its-11', 3, 'reading', 'its-11-reading-5', array['its-11-readings-v1', 'readings', 'its-11-reading-5'], 'Reading 5', 'Mark as done', '#/program/it-support/module/3', 3005),
  ('its-11', 3, 'check', 'aplusCore2CheckCompleted', array['its11-page-v1', 'aplusCore2CheckCompleted'], 'A+ check', 'Pass at 70%', '#/program/it-support/module/3', 3102)
on conflict (module_key, kind, item_key) do nothing;

update public.hdesk_capstone_gate_items set label = 'Lab 3.8 · Guided lab'
  where module_key = 'its-11' and kind = 'lab' and item_key = 'lab-its-11-handoff-documentation';
update public.hdesk_capstone_gate_items set label = 'Lab 3.9 · Practice tickets'
  where module_key = 'its-11' and kind = 'lab' and item_key = 'lab-its-11-practice-tickets';
