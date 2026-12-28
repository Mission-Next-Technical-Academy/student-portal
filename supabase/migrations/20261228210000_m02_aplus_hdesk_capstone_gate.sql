-- Help Desk capstone gate: Module 2 (key its-10) A+ content (2026-12-28).
--
-- What changes, in public.hdesk_capstone_gate_items only:
--   1. Four new Module 2 items: Lessons 2.4 to 2.6 (readings 4 to 6) and the
--      A+ Check (flag aplusCore2CheckCompleted).
--   2. Two corrected labels on existing Module 2 rows: the lab numbers, now
--      Lab 2.9 and Lab 2.10.
-- No row is deleted, no key changes, no table or function changes, and no
-- student data is touched. Safe to run twice.
--
-- Apply AFTER the page that has Lessons 2.4 to 2.6 and the A+ Check is
-- deployed. Applied earlier, students would be told about items they cannot
-- open yet.
--
-- Rollback:
--   delete from public.hdesk_capstone_gate_items where module_key = 'its-10'
--     and item_key in ('its-10-reading-4', 'its-10-reading-5', 'its-10-reading-6', 'aplusCore2CheckCompleted');
--   update public.hdesk_capstone_gate_items set label = 'Lab 2.1 · Guided lab' where module_key = 'its-10' and item_key = 'lab-its-10-priority-queue';
--   update public.hdesk_capstone_gate_items set label = 'Lab 2.2 · Practice tickets' where module_key = 'its-10' and item_key = 'lab-its-10-practice-tickets';

insert into public.hdesk_capstone_gate_items (module_key, module_number, kind, item_key, state_path, label, action, link, sort) values
  ('its-10', 2, 'reading', 'its-10-reading-4', array['its-10-readings-v1', 'readings', 'its-10-reading-4'], 'Reading 4', 'Mark as done', '#/program/it-support/module/2', 2004),
  ('its-10', 2, 'reading', 'its-10-reading-5', array['its-10-readings-v1', 'readings', 'its-10-reading-5'], 'Reading 5', 'Mark as done', '#/program/it-support/module/2', 2005),
  ('its-10', 2, 'reading', 'its-10-reading-6', array['its-10-readings-v1', 'readings', 'its-10-reading-6'], 'Reading 6', 'Mark as done', '#/program/it-support/module/2', 2006),
  ('its-10', 2, 'check', 'aplusCore2CheckCompleted', array['its10-page-v1', 'aplusCore2CheckCompleted'], 'A+ check', 'Pass at 70%', '#/program/it-support/module/2', 2102)
on conflict (module_key, kind, item_key) do nothing;

update public.hdesk_capstone_gate_items set label = 'Lab 2.9 · Guided lab'
  where module_key = 'its-10' and kind = 'lab' and item_key = 'lab-its-10-priority-queue';
update public.hdesk_capstone_gate_items set label = 'Lab 2.10 · Practice tickets'
  where module_key = 'its-10' and kind = 'lab' and item_key = 'lab-its-10-practice-tickets';
