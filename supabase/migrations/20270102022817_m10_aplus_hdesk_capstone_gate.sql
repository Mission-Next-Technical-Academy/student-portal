-- Help Desk capstone gate: Module 10 (key its-08) A+ content (2026-12-30).
--
-- What changes, in public.hdesk_capstone_gate_items only:
--   1. Four new Module 10 items: Lessons 10.4 to 10.6 (readings 4 to 6) and
--      the second A+ Check (flag aplusRemoteCheckCompleted).
--   2. Three corrected labels on existing Module 10 rows: the first A+ Check's
--      title and the lab numbers (Lab 10.10 and Lab 10.11).
-- No row is deleted, no key changes, no table or function changes, and no
-- student data is touched. Safe to run twice.
--
-- Apply AFTER the page that has Lessons 10.4 to 10.6 and the second A+ Check is
-- deployed. Applied earlier, students would be told about items they cannot
-- open yet.
--
-- Rollback:
--   delete from public.hdesk_capstone_gate_items where module_key = 'its-08'
--     and item_key in ('its-08-reading-4', 'its-08-reading-5', 'its-08-reading-6', 'aplusRemoteCheckCompleted');
--   update public.hdesk_capstone_gate_items set label = 'A+ check' where module_key = 'its-08' and item_key = 'aplusCheckCompleted';
--   update public.hdesk_capstone_gate_items set label = 'Lab 10.1 · Guided lab' where module_key = 'its-08' and item_key = 'lab-its-08-unfamiliar-problems';
--   update public.hdesk_capstone_gate_items set label = 'Lab 10.2 · Practice tickets' where module_key = 'its-08' and item_key = 'lab-its-08-practice-tickets';

insert into public.hdesk_capstone_gate_items (module_key, module_number, kind, item_key, state_path, label, action, link, sort) values
  ('its-08', 10, 'reading', 'its-08-reading-4', array['its-08-readings-v1', 'readings', 'its-08-reading-4'], 'Reading 4', 'Mark as done', '#/program/it-support/module/10', 10004),
  ('its-08', 10, 'reading', 'its-08-reading-5', array['its-08-readings-v1', 'readings', 'its-08-reading-5'], 'Reading 5', 'Mark as done', '#/program/it-support/module/10', 10005),
  ('its-08', 10, 'reading', 'its-08-reading-6', array['its-08-readings-v1', 'readings', 'its-08-reading-6'], 'Reading 6', 'Mark as done', '#/program/it-support/module/10', 10006),
  ('its-08', 10, 'check', 'aplusRemoteCheckCompleted', array['its08-page-v1', 'aplusRemoteCheckCompleted'], 'A+ check: Remote access and environment', 'Pass at 70%', '#/program/it-support/module/10', 10103)
on conflict (module_key, kind, item_key) do nothing;

update public.hdesk_capstone_gate_items set label = 'A+ check: Ports, power and displays'
  where module_key = 'its-08' and kind = 'check' and item_key = 'aplusCheckCompleted';
update public.hdesk_capstone_gate_items set label = 'Lab 10.10 · Guided lab'
  where module_key = 'its-08' and kind = 'lab' and item_key = 'lab-its-08-unfamiliar-problems';
update public.hdesk_capstone_gate_items set label = 'Lab 10.11 · Practice tickets'
  where module_key = 'its-08' and kind = 'lab' and item_key = 'lab-its-08-practice-tickets';
