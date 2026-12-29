-- Help Desk capstone gate: Module 4 (key its-02) A+ content (2026-12-28).
--
-- What changes, in public.hdesk_capstone_gate_items only:
--   1. Nine new Module 4 items: Lessons 4.6 to 4.12 (readings 4 to 10) and the
--      two new A+ Checks (flags aplusSetupCheckCompleted and
--      aplusHardwareCheckCompleted).
--   2. Seven corrected values on existing Module 4 rows: the Virtual Machines
--      check's label and pass mark, the Core 1 Review check's label, and the
--      four lab numbers (Lab 4.18 to Lab 4.21).
-- No row is deleted, no key changes, no table or function changes, and no
-- student data is touched. Safe to run twice.
--
-- Apply AFTER the Module 4 page is deployed. Applied earlier, students would be
-- told about items they cannot open yet.
--
-- Rollback:
--   delete from public.hdesk_capstone_gate_items where module_key = 'its-02'
--     and item_key in ('its-02-reading-4', 'its-02-reading-5', 'its-02-reading-6', 'its-02-reading-7',
--       'its-02-reading-8', 'its-02-reading-9', 'its-02-reading-10', 'aplusSetupCheckCompleted', 'aplusHardwareCheckCompleted');
--   update public.hdesk_capstone_gate_items set label = 'Lesson 4.2 check' where module_key = 'its-02' and kind = 'check' and item_key = 'buildCheckCompleted';
--   update public.hdesk_capstone_gate_items set action = 'Complete' where module_key = 'its-02' and kind = 'check' and item_key = 'buildCheckCompleted';
--   update public.hdesk_capstone_gate_items set label = 'A+ check' where module_key = 'its-02' and kind = 'check' and item_key = 'aplusCheckCompleted';
--   and set the four lab labels back to their values in
--   20261130180000_hdesk_capstone_gate.sql.

insert into public.hdesk_capstone_gate_items (module_key, module_number, kind, item_key, state_path, label, action, link, sort) values
  ('its-02', 4, 'reading', 'its-02-reading-4', array['its-02-readings-v1', 'readings', 'its-02-reading-4'], 'Reading 4', 'Mark as done', '#/program/it-support/module/4', 4005),
  ('its-02', 4, 'reading', 'its-02-reading-5', array['its-02-readings-v1', 'readings', 'its-02-reading-5'], 'Reading 5', 'Mark as done', '#/program/it-support/module/4', 4006),
  ('its-02', 4, 'reading', 'its-02-reading-6', array['its-02-readings-v1', 'readings', 'its-02-reading-6'], 'Reading 6', 'Mark as done', '#/program/it-support/module/4', 4007),
  ('its-02', 4, 'reading', 'its-02-reading-7', array['its-02-readings-v1', 'readings', 'its-02-reading-7'], 'Reading 7', 'Mark as done', '#/program/it-support/module/4', 4008),
  ('its-02', 4, 'reading', 'its-02-reading-8', array['its-02-readings-v1', 'readings', 'its-02-reading-8'], 'Reading 8', 'Mark as done', '#/program/it-support/module/4', 4009),
  ('its-02', 4, 'reading', 'its-02-reading-9', array['its-02-readings-v1', 'readings', 'its-02-reading-9'], 'Reading 9', 'Mark as done', '#/program/it-support/module/4', 4010),
  ('its-02', 4, 'reading', 'its-02-reading-10', array['its-02-readings-v1', 'readings', 'its-02-reading-10'], 'Reading 10', 'Mark as done', '#/program/it-support/module/4', 4011),
  ('its-02', 4, 'check', 'aplusSetupCheckCompleted', array['its02-lab-state-v1', 'aplusSetupCheckCompleted'], 'A+ check: OS setup and safety', 'Pass at 70%', '#/program/it-support/module/4', 4104),
  ('its-02', 4, 'check', 'aplusHardwareCheckCompleted', array['its02-lab-state-v1', 'aplusHardwareCheckCompleted'], 'A+ check: Hardware and printers', 'Pass at 70%', '#/program/it-support/module/4', 4105)
on conflict (module_key, kind, item_key) do nothing;

update public.hdesk_capstone_gate_items set label = 'Virtual machines check'
  where module_key = 'its-02' and kind = 'check' and item_key = 'buildCheckCompleted';
update public.hdesk_capstone_gate_items set action = 'Pass at 70%'
  where module_key = 'its-02' and kind = 'check' and item_key = 'buildCheckCompleted';
update public.hdesk_capstone_gate_items set label = 'A+ check: Core 1 review'
  where module_key = 'its-02' and kind = 'check' and item_key = 'aplusCheckCompleted';
update public.hdesk_capstone_gate_items set label = 'Lab 4.18 · Build your Windows client VM'
  where module_key = 'its-02' and kind = 'lab' and item_key = 'lab-its-02-vm-build';
update public.hdesk_capstone_gate_items set label = 'Lab 4.19 · Snapshot, recover and connect'
  where module_key = 'its-02' and kind = 'lab' and item_key = 'lab-its-02-vm-snapshot-server';
update public.hdesk_capstone_gate_items set label = 'Lab 4.20 · Guided lab'
  where module_key = 'its-02' and kind = 'lab' and item_key = 'lab-its-02-device-manager';
update public.hdesk_capstone_gate_items set label = 'Lab 4.21 · Practice tickets'
  where module_key = 'its-02' and kind = 'lab' and item_key = 'lab-its-02-print-spooler';
