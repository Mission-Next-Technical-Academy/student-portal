-- Help Desk capstone gate: Module 9 (key its-04) A+ content (2026-12-30).
--
-- What changes, in public.hdesk_capstone_gate_items only:
--   1. Six new Module 9 items: Lessons 9.6 to 9.9 (readings 6 to 9) and the
--      two new A+ Checks (flags aplusSpeedsCheckCompleted and
--      aplusWindowsNetCheckCompleted).
--   2. Three corrected labels on existing Module 9 rows: the first A+ Check's
--      name and the lab numbers (Lab 9.14 and Lab 9.15).
-- No row is deleted, no key changes, no table or function changes, and no
-- student data is touched. Safe to run twice.
--
-- Apply AFTER the Module 9 page is deployed (the page that has Lessons 9.6 to
-- 9.9 and the two A+ Checks). Applied earlier, students would be told about
-- items they cannot open yet.
--
-- Rollback:
--   delete from public.hdesk_capstone_gate_items where module_key = 'its-04'
--     and item_key in ('its-04-reading-6', 'its-04-reading-7', 'its-04-reading-8', 'its-04-reading-9',
--       'aplusSpeedsCheckCompleted', 'aplusWindowsNetCheckCompleted');
--   update public.hdesk_capstone_gate_items set label = 'A+ check' where module_key = 'its-04' and item_key = 'aplusCheckCompleted';
--   update public.hdesk_capstone_gate_items set label = 'Lab 9.1 · Guided lab' where module_key = 'its-04' and item_key = 'lab-its-04-connectivity';
--   update public.hdesk_capstone_gate_items set label = 'Lab 9.2 · Practice tickets' where module_key = 'its-04' and item_key = 'lab-its-04-practice-tickets';

insert into public.hdesk_capstone_gate_items (module_key, module_number, kind, item_key, state_path, label, action, link, sort) values
  ('its-04', 9, 'reading', 'its-04-reading-6', array['its-04-readings-v1', 'readings', 'its-04-reading-6'], 'Reading 6', 'Mark as done', '#/program/it-support/module/9', 9006),
  ('its-04', 9, 'reading', 'its-04-reading-7', array['its-04-readings-v1', 'readings', 'its-04-reading-7'], 'Reading 7', 'Mark as done', '#/program/it-support/module/9', 9007),
  ('its-04', 9, 'reading', 'its-04-reading-8', array['its-04-readings-v1', 'readings', 'its-04-reading-8'], 'Reading 8', 'Mark as done', '#/program/it-support/module/9', 9008),
  ('its-04', 9, 'reading', 'its-04-reading-9', array['its-04-readings-v1', 'readings', 'its-04-reading-9'], 'Reading 9', 'Mark as done', '#/program/it-support/module/9', 9009),
  ('its-04', 9, 'check', 'aplusSpeedsCheckCompleted', array['its04-page-v1', 'aplusSpeedsCheckCompleted'], 'A+ check: Speeds, distances and power', 'Pass at 70%', '#/program/it-support/module/9', 9103),
  ('its-04', 9, 'check', 'aplusWindowsNetCheckCompleted', array['its04-page-v1', 'aplusWindowsNetCheckCompleted'], 'A+ check: Windows networking and security', 'Pass at 70%', '#/program/it-support/module/9', 9104)
on conflict (module_key, kind, item_key) do nothing;

update public.hdesk_capstone_gate_items set label = 'A+ check: Core 1 networking'
  where module_key = 'its-04' and kind = 'check' and item_key = 'aplusCheckCompleted';
update public.hdesk_capstone_gate_items set label = 'Lab 9.14 · Guided lab'
  where module_key = 'its-04' and kind = 'lab' and item_key = 'lab-its-04-connectivity';
update public.hdesk_capstone_gate_items set label = 'Lab 9.15 · Practice tickets'
  where module_key = 'its-04' and kind = 'lab' and item_key = 'lab-its-04-practice-tickets';
