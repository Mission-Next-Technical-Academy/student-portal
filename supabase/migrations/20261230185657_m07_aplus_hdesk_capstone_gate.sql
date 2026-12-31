-- Help Desk capstone gate: Module 7 (key its-05) A+ content (2026-12-30).
--
-- What changes, in public.hdesk_capstone_gate_items only:
--   1. Nine new Module 7 items: Lessons 7.6 to 7.12 (readings 6 to 12) and the
--      two new A+ Checks (flags aplusSecurityCheckCompleted and
--      aplusChangeCheckCompleted).
--   2. Three corrected labels on existing Module 7 rows: the first A+ Check's
--      new name and the two lab numbers (Lab 7.17 and Lab 7.18).
-- No row is deleted, no key changes, no table or function changes, and no
-- student data is touched. Safe to run twice.
--
-- Apply AFTER the page that has Lessons 7.6 to 7.12 and the two new A+ Checks
-- is deployed. Applied earlier, students would be told about items they cannot
-- open yet.
--
-- Rollback:
--   delete from public.hdesk_capstone_gate_items where module_key = 'its-05'
--     and item_key in ('its-05-reading-6', 'its-05-reading-7', 'its-05-reading-8', 'its-05-reading-9',
--       'its-05-reading-10', 'its-05-reading-11', 'its-05-reading-12',
--       'aplusSecurityCheckCompleted', 'aplusChangeCheckCompleted');
--   update public.hdesk_capstone_gate_items set label = 'A+ check' where module_key = 'its-05' and item_key = 'aplusCheckCompleted';
--   update public.hdesk_capstone_gate_items set label = 'Lab 7.1 · Guided lab' where module_key = 'its-05' and item_key = 'lab-its-05-server-ad';
--   update public.hdesk_capstone_gate_items set label = 'Lab 7.2 · Practice tickets' where module_key = 'its-05' and item_key = 'lab-its-05-practice-tickets';

insert into public.hdesk_capstone_gate_items (module_key, module_number, kind, item_key, state_path, label, action, link, sort) values
  ('its-05', 7, 'reading', 'its-05-reading-6', array['its-05-readings-v1', 'readings', 'its-05-reading-6'], 'Reading 6', 'Mark as done', '#/program/it-support/module/7', 7006),
  ('its-05', 7, 'reading', 'its-05-reading-7', array['its-05-readings-v1', 'readings', 'its-05-reading-7'], 'Reading 7', 'Mark as done', '#/program/it-support/module/7', 7007),
  ('its-05', 7, 'reading', 'its-05-reading-8', array['its-05-readings-v1', 'readings', 'its-05-reading-8'], 'Reading 8', 'Mark as done', '#/program/it-support/module/7', 7008),
  ('its-05', 7, 'reading', 'its-05-reading-9', array['its-05-readings-v1', 'readings', 'its-05-reading-9'], 'Reading 9', 'Mark as done', '#/program/it-support/module/7', 7009),
  ('its-05', 7, 'reading', 'its-05-reading-10', array['its-05-readings-v1', 'readings', 'its-05-reading-10'], 'Reading 10', 'Mark as done', '#/program/it-support/module/7', 7010),
  ('its-05', 7, 'reading', 'its-05-reading-11', array['its-05-readings-v1', 'readings', 'its-05-reading-11'], 'Reading 11', 'Mark as done', '#/program/it-support/module/7', 7011),
  ('its-05', 7, 'reading', 'its-05-reading-12', array['its-05-readings-v1', 'readings', 'its-05-reading-12'], 'Reading 12', 'Mark as done', '#/program/it-support/module/7', 7012),
  ('its-05', 7, 'check', 'aplusSecurityCheckCompleted', array['its05-page-v1', 'aplusSecurityCheckCompleted'], 'A+ check: Windows security', 'Pass at 70%', '#/program/it-support/module/7', 7103),
  ('its-05', 7, 'check', 'aplusChangeCheckCompleted', array['its05-page-v1', 'aplusChangeCheckCompleted'], 'A+ check: Change, backup and scripting', 'Pass at 70%', '#/program/it-support/module/7', 7104)
on conflict (module_key, kind, item_key) do nothing;

update public.hdesk_capstone_gate_items set label = 'A+ check: Servers, DNS and DHCP'
  where module_key = 'its-05' and kind = 'check' and item_key = 'aplusCheckCompleted';
update public.hdesk_capstone_gate_items set label = 'Lab 7.17 · Guided lab'
  where module_key = 'its-05' and kind = 'lab' and item_key = 'lab-its-05-server-ad';
update public.hdesk_capstone_gate_items set label = 'Lab 7.18 · Practice tickets'
  where module_key = 'its-05' and kind = 'lab' and item_key = 'lab-its-05-practice-tickets';
