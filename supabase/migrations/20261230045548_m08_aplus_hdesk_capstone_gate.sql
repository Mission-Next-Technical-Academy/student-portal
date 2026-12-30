-- Help Desk capstone gate: Module 8 (key its-06) A+ content (2026-12-30).
--
-- What changes, in public.hdesk_capstone_gate_items only:
--   1. Seven new Module 8 items: Lessons 8.5 to 8.9 (readings 5 to 9) and the
--      two new A+ Checks (flags aplusCloudCheckCompleted and
--      aplusPhoneCheckCompleted).
--   2. Three corrected labels on existing Module 8 rows: the first A+ Check's
--      new name and the two lab numbers (Lab 8.14 and Lab 8.15).
-- No row is deleted, no key changes, no table or function changes, and no
-- student data is touched. Safe to run twice.
--
-- Apply AFTER the page that has Lessons 8.5 to 8.9 and the two new A+ Checks
-- is deployed. Applied earlier, students would be told about items they cannot
-- open yet.
--
-- Rollback:
--   delete from public.hdesk_capstone_gate_items where module_key = 'its-06'
--     and item_key in ('its-06-reading-5', 'its-06-reading-6', 'its-06-reading-7', 'its-06-reading-8',
--       'its-06-reading-9', 'aplusCloudCheckCompleted', 'aplusPhoneCheckCompleted');
--   update public.hdesk_capstone_gate_items set label = 'A+ check' where module_key = 'its-06' and item_key = 'aplusCheckCompleted';
--   update public.hdesk_capstone_gate_items set label = 'Lab 8.1 · Guided lab' where module_key = 'its-06' and item_key = 'lab-its-06-identity-access';
--   update public.hdesk_capstone_gate_items set label = 'Lab 8.2 · Practice tickets' where module_key = 'its-06' and item_key = 'lab-its-06-practice-tickets';

insert into public.hdesk_capstone_gate_items (module_key, module_number, kind, item_key, state_path, label, action, link, sort) values
  ('its-06', 8, 'reading', 'its-06-reading-5', array['its-06-readings-v1', 'readings', 'its-06-reading-5'], 'Reading 5', 'Mark as done', '#/program/it-support/module/8', 8005),
  ('its-06', 8, 'reading', 'its-06-reading-6', array['its-06-readings-v1', 'readings', 'its-06-reading-6'], 'Reading 6', 'Mark as done', '#/program/it-support/module/8', 8006),
  ('its-06', 8, 'reading', 'its-06-reading-7', array['its-06-readings-v1', 'readings', 'its-06-reading-7'], 'Reading 7', 'Mark as done', '#/program/it-support/module/8', 8007),
  ('its-06', 8, 'reading', 'its-06-reading-8', array['its-06-readings-v1', 'readings', 'its-06-reading-8'], 'Reading 8', 'Mark as done', '#/program/it-support/module/8', 8008),
  ('its-06', 8, 'reading', 'its-06-reading-9', array['its-06-readings-v1', 'readings', 'its-06-reading-9'], 'Reading 9', 'Mark as done', '#/program/it-support/module/8', 8009),
  ('its-06', 8, 'check', 'aplusCloudCheckCompleted', array['its06-page-v1', 'aplusCloudCheckCompleted'], 'A+ check: Cloud tools and securing phones', 'Pass at 70%', '#/program/it-support/module/8', 8103),
  ('its-06', 8, 'check', 'aplusPhoneCheckCompleted', array['its06-page-v1', 'aplusPhoneCheckCompleted'], 'A+ check: Phone troubleshooting', 'Pass at 70%', '#/program/it-support/module/8', 8104)
on conflict (module_key, kind, item_key) do nothing;

update public.hdesk_capstone_gate_items set label = 'A+ check: Phone networks and cloud'
  where module_key = 'its-06' and kind = 'check' and item_key = 'aplusCheckCompleted';
update public.hdesk_capstone_gate_items set label = 'Lab 8.14 · Guided lab'
  where module_key = 'its-06' and kind = 'lab' and item_key = 'lab-its-06-identity-access';
update public.hdesk_capstone_gate_items set label = 'Lab 8.15 · Practice tickets'
  where module_key = 'its-06' and kind = 'lab' and item_key = 'lab-its-06-practice-tickets';
