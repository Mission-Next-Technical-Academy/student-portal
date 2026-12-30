-- Help Desk capstone gate: Module 6 (key its-07) A+ content (2026-12-29).
--
-- What changes, in public.hdesk_capstone_gate_items only:
--   1. Eight new Module 6 items: Lessons 6.4 to 6.9 (readings 4 to 9) and the
--      two A+ Checks (flags aplusMalwareCheckCompleted and
--      aplusSoftwareCheckCompleted).
--   2. Two corrected labels on existing Module 6 rows: the lab numbers
--      (Lab 6.13 and Lab 6.14).
-- No row is deleted, no key changes, no table or function changes, and no
-- student data is touched. Safe to run twice.
--
-- Apply AFTER the page that has Lessons 6.4 to 6.9 and the two A+ Checks is
-- deployed. Applied earlier, students would be told about items they cannot
-- open yet.
--
-- Rollback:
--   delete from public.hdesk_capstone_gate_items where module_key = 'its-07'
--     and item_key in ('its-07-reading-4', 'its-07-reading-5', 'its-07-reading-6', 'its-07-reading-7',
--       'its-07-reading-8', 'its-07-reading-9', 'aplusMalwareCheckCompleted', 'aplusSoftwareCheckCompleted');
--   update public.hdesk_capstone_gate_items set label = 'Lab 6.1 · Guided lab' where module_key = 'its-07' and item_key = 'lab-its-07-app-cert';
--   update public.hdesk_capstone_gate_items set label = 'Lab 6.2 · Practice tickets' where module_key = 'its-07' and item_key = 'lab-its-07-practice-tickets';

insert into public.hdesk_capstone_gate_items (module_key, module_number, kind, item_key, state_path, label, action, link, sort) values
  ('its-07', 6, 'reading', 'its-07-reading-4', array['its-07-readings-v1', 'readings', 'its-07-reading-4'], 'Reading 4', 'Mark as done', '#/program/it-support/module/6', 6004),
  ('its-07', 6, 'reading', 'its-07-reading-5', array['its-07-readings-v1', 'readings', 'its-07-reading-5'], 'Reading 5', 'Mark as done', '#/program/it-support/module/6', 6005),
  ('its-07', 6, 'reading', 'its-07-reading-6', array['its-07-readings-v1', 'readings', 'its-07-reading-6'], 'Reading 6', 'Mark as done', '#/program/it-support/module/6', 6006),
  ('its-07', 6, 'reading', 'its-07-reading-7', array['its-07-readings-v1', 'readings', 'its-07-reading-7'], 'Reading 7', 'Mark as done', '#/program/it-support/module/6', 6007),
  ('its-07', 6, 'reading', 'its-07-reading-8', array['its-07-readings-v1', 'readings', 'its-07-reading-8'], 'Reading 8', 'Mark as done', '#/program/it-support/module/6', 6008),
  ('its-07', 6, 'reading', 'its-07-reading-9', array['its-07-readings-v1', 'readings', 'its-07-reading-9'], 'Reading 9', 'Mark as done', '#/program/it-support/module/6', 6009),
  ('its-07', 6, 'check', 'aplusMalwareCheckCompleted', array['its07-page-v1', 'aplusMalwareCheckCompleted'], 'A+ check: Malware', 'Pass at 70%', '#/program/it-support/module/6', 6102),
  ('its-07', 6, 'check', 'aplusSoftwareCheckCompleted', array['its07-page-v1', 'aplusSoftwareCheckCompleted'], 'A+ check: Software and hardening', 'Pass at 70%', '#/program/it-support/module/6', 6103)
on conflict (module_key, kind, item_key) do nothing;

update public.hdesk_capstone_gate_items set label = 'Lab 6.13 · Guided lab'
  where module_key = 'its-07' and kind = 'lab' and item_key = 'lab-its-07-app-cert';
update public.hdesk_capstone_gate_items set label = 'Lab 6.14 · Practice tickets'
  where module_key = 'its-07' and kind = 'lab' and item_key = 'lab-its-07-practice-tickets';
