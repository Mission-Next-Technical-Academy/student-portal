-- Help Desk capstone gate: Module 5 (key its-03) A+ content (2026-12-27).
--
-- What changes, in public.hdesk_capstone_gate_items only:
--   1. Nine new Module 5 items: Lessons 5.4 to 5.10 (readings 4 to 10) and the
--      two A+ Checks (flags aplusWindowsCheckCompleted and
--      aplusOsCheckCompleted).
--   2. Three corrected labels on existing Module 5 rows: the two lab numbers
--      (Lab 5.14 and Lab 5.15), and the Knowledge Check, which was filed as
--      "A+ check" and would now be mistaken for one of the new checks.
-- No row is deleted, no key changes, no table or function changes, and no
-- student data is touched. Safe to run twice.
--
-- Apply AFTER the page that has Lessons 5.4 to 5.10 and the two A+ Checks is
-- deployed. Applied earlier, students would be told about items they cannot
-- open yet.
--
-- Rollback:
--   delete from public.hdesk_capstone_gate_items where module_key = 'its-03'
--     and item_key in ('its-03-reading-4', 'its-03-reading-5', 'its-03-reading-6', 'its-03-reading-7',
--       'its-03-reading-8', 'its-03-reading-9', 'its-03-reading-10', 'aplusWindowsCheckCompleted', 'aplusOsCheckCompleted');
--   update public.hdesk_capstone_gate_items set label = 'Lab 5.1 · Guided lab' where module_key = 'its-03' and item_key = 'lab-its-03-blank-desktop';
--   update public.hdesk_capstone_gate_items set label = 'Lab 5.2 · Practice tickets' where module_key = 'its-03' and item_key = 'lab-its-03-practice-tickets';
--   update public.hdesk_capstone_gate_items set label = 'A+ check' where module_key = 'its-03' and item_key = 'checkCompleted';

insert into public.hdesk_capstone_gate_items (module_key, module_number, kind, item_key, state_path, label, action, link, sort) values
  ('its-03', 5, 'reading', 'its-03-reading-4', array['its-03-readings-v1', 'readings', 'its-03-reading-4'], 'Reading 4', 'Mark as done', '#/program/it-support/module/5', 5004),
  ('its-03', 5, 'reading', 'its-03-reading-5', array['its-03-readings-v1', 'readings', 'its-03-reading-5'], 'Reading 5', 'Mark as done', '#/program/it-support/module/5', 5005),
  ('its-03', 5, 'reading', 'its-03-reading-6', array['its-03-readings-v1', 'readings', 'its-03-reading-6'], 'Reading 6', 'Mark as done', '#/program/it-support/module/5', 5006),
  ('its-03', 5, 'reading', 'its-03-reading-7', array['its-03-readings-v1', 'readings', 'its-03-reading-7'], 'Reading 7', 'Mark as done', '#/program/it-support/module/5', 5007),
  ('its-03', 5, 'reading', 'its-03-reading-8', array['its-03-readings-v1', 'readings', 'its-03-reading-8'], 'Reading 8', 'Mark as done', '#/program/it-support/module/5', 5008),
  ('its-03', 5, 'reading', 'its-03-reading-9', array['its-03-readings-v1', 'readings', 'its-03-reading-9'], 'Reading 9', 'Mark as done', '#/program/it-support/module/5', 5009),
  ('its-03', 5, 'reading', 'its-03-reading-10', array['its-03-readings-v1', 'readings', 'its-03-reading-10'], 'Reading 10', 'Mark as done', '#/program/it-support/module/5', 5010),
  ('its-03', 5, 'check', 'aplusWindowsCheckCompleted', array['its03-page-v1', 'aplusWindowsCheckCompleted'], 'A+ check: Windows', 'Pass at 70%', '#/program/it-support/module/5', 5102),
  ('its-03', 5, 'check', 'aplusOsCheckCompleted', array['its03-page-v1', 'aplusOsCheckCompleted'], 'A+ check: Operating systems', 'Pass at 70%', '#/program/it-support/module/5', 5103)
on conflict (module_key, kind, item_key) do nothing;

update public.hdesk_capstone_gate_items set label = 'Lab 5.14 · Guided lab'
  where module_key = 'its-03' and kind = 'lab' and item_key = 'lab-its-03-blank-desktop';
update public.hdesk_capstone_gate_items set label = 'Lab 5.15 · Practice tickets'
  where module_key = 'its-03' and kind = 'lab' and item_key = 'lab-its-03-practice-tickets';
update public.hdesk_capstone_gate_items set label = 'Knowledge check'
  where module_key = 'its-03' and kind = 'check' and item_key = 'checkCompleted';
