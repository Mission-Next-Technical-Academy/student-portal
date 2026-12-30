-- Help Desk capstone gate: every added part and practice ticket of Modules 1 to
-- 11 (Module 12 A+ content, 2026-12-30).
--
-- Why: each lab had one row, met by any saved attempt. A student who finished
-- an older version of a lab passed the gate without the parts and tickets added
-- since. Lesson 4.2's reading was also missing.
--
-- What changes:
--   1. public.hdesk_capstone_gate_items allows two more kinds, part and ticket.
--      item_key is the lab key, a colon, then the part or ticket ID.
--   2. public.hdesk_capstone_gate_missing_for counts a part or ticket as met when
--      one of the student's completed attempts on that lab lists the ID in
--      result.parts. Rows with the same sort now list by item key.
--   3. 73 new rows: 18 guided-lab parts, 54 practice tickets and Lesson 4.2's
--      reading (its-02-reading-1b). Each label's lab number comes from that
--      lab's own row.
-- No row is deleted or changed, no grant or policy changes, and no student data
-- is touched. Safe to run twice.
--
-- Apply AFTER the Module 12 page is deployed, and after the gate migrations of
-- Modules 6 to 11 are on production. The page that saves each ID must be live
-- first, or students are told about items they cannot finish.
--
-- An account that finished a lab before its parts existed now has those parts
-- and tickets left, and a finished lab takes no new attempt: reset the account
-- or mark the module complete. This includes an account whose capstone is
-- already submitted or returned. There are no real students yet (2026-12-29).
--
-- Rollback, in this order:
--   delete from public.hdesk_capstone_gate_items where kind in ('part', 'ticket')
--     or (module_key = 'its-02' and item_key = 'its-02-reading-1b');
--   Run the "create or replace function public.hdesk_capstone_gate_missing_for"
--   statement of 20261130180000_hdesk_capstone_gate.sql again. Then:
--   alter table public.hdesk_capstone_gate_items drop constraint hdesk_capstone_gate_items_kind_check;
--   alter table public.hdesk_capstone_gate_items add constraint hdesk_capstone_gate_items_kind_check
--     check (kind in ('reading', 'check', 'lab', 'prove'));

alter table public.hdesk_capstone_gate_items drop constraint if exists hdesk_capstone_gate_items_kind_check;
alter table public.hdesk_capstone_gate_items add constraint hdesk_capstone_gate_items_kind_check
  check (kind in ('reading', 'check', 'lab', 'prove', 'part', 'ticket'));

comment on table public.hdesk_capstone_gate_items is
  'What a Help Desk student must finish in Modules 1 to 11 before Module 12 opens. Labels and links only. state_path is the key path inside module_progress.case_state for a reading (a saved date) or a check (a true flag); a lab item_key is a lab_attempts lab_key; a part or ticket item_key is a lab_key, a colon and an ID that an attempt lists in result.parts; a Prove It item_key is its lab key.';

-- The body of 20261130180000, with the part and ticket branch and the second
-- sort key added.
create or replace function public.hdesk_capstone_gate_missing_for(p_user uuid)
returns table (
  module_key text, module_number int, kind text, item_key text,
  label text, action text, link text, sort int, status text
)
language sql
stable
security definer
set search_path = public
as $$
  select i.module_key, i.module_number, i.kind, i.item_key, i.label, i.action, i.link, i.sort,
    case when i.kind <> 'prove' then 'missing'
      else coalesce((
        -- A Prove It that is not met: nothing sent, sent and not yet reviewed
        -- ("waiting"), or reviewed and not passed or sent back ("returned").
        select case when la.reviewed_at is null and la.redo_requested = false then 'waiting' else 'returned' end
        from public.lab_attempts la
        where la.user_id = p_user and la.track_code = 'HDESK' and la.lab_key = i.item_key
          and la.completed_at is not null and la.superseded_at is null
        order by la.completed_at desc, la.id desc
        limit 1
      ), 'missing')
    end as status
  from public.hdesk_capstone_gate_items i
  left join public.module_progress mp
    on mp.user_id = p_user and mp.track_code = 'HDESK' and mp.module_key = i.module_key
  where not coalesce(mp.admin_override, false)
    and not case
      when i.kind = 'reading' then coalesce(mp.case_state #>> i.state_path, '') <> ''
      when i.kind = 'check' then coalesce((mp.case_state #>> i.state_path) = 'true', false)
      when i.kind = 'lab' then exists (
        select 1 from public.lab_attempts la
        where la.user_id = p_user and la.track_code = 'HDESK' and la.lab_key = i.item_key
          and la.completed_at is not null)
      when i.kind in ('part', 'ticket') then exists (
        select 1 from public.lab_attempts la
        where la.user_id = p_user and la.track_code = 'HDESK' and la.lab_key = split_part(i.item_key, ':', 1)
          and la.completed_at is not null
          and coalesce(la.result -> 'parts' ? split_part(i.item_key, ':', 2), false))
      else exists (
        select 1 from public.student_verified_module_progress v
        where v.user_id = p_user and v.track_code = 'HDESK' and v.module_key = i.module_key and v.complete)
    end
  order by i.sort, i.item_key;
$$;

revoke all on function public.hdesk_capstone_gate_missing_for(uuid) from public, anon, authenticated;

-- Lesson 4.2's reading, listed right after Lesson 4.1's.
insert into public.hdesk_capstone_gate_items (module_key, module_number, kind, item_key, state_path, label, action, link, sort) values
  ('its-02', 4, 'reading', 'its-02-reading-1b', array['its-02-readings-v1', 'readings', 'its-02-reading-1b'], 'Reading 1b', 'Mark as done', '#/program/it-support/module/4', 4001)
on conflict (module_key, kind, item_key) do nothing;

-- Parts and tickets: module, number, kind, lab key, ID, what students read, order.
insert into public.hdesk_capstone_gate_items (module_key, module_number, kind, item_key, label, action, link, sort)
select v.module_key, v.num, v.kind, v.lab_key || ':' || v.id,
  split_part(l.label, ' · ', 1) || ' · ' || v.name,
  'Finish', '#/program/it-support/module/' || v.num, v.num * 1000 + 250 + v.pos
from (values
  ('its-10', 2, 'part', 'lab-its-10-priority-queue', 'HD-2276', 'Part B', 1),
  ('its-10', 2, 'ticket', 'lab-its-10-practice-tickets', 'HD-2277', 'Ticket 2-D (HD-2277)', 2),
  ('its-10', 2, 'ticket', 'lab-its-10-practice-tickets', 'HD-2278', 'Ticket 2-E (HD-2278)', 3),
  ('its-10', 2, 'ticket', 'lab-its-10-practice-tickets', 'HD-2279', 'Ticket 2-F (HD-2279)', 4),
  ('its-10', 2, 'ticket', 'lab-its-10-practice-tickets', 'HD-2280', 'Ticket 2-G (HD-2280)', 5),

  ('its-11', 3, 'part', 'lab-its-11-handoff-documentation', 'HD-2288', 'Part B', 1),
  ('its-11', 3, 'ticket', 'lab-its-11-practice-tickets', 'HD-2289', 'Ticket 3-D (HD-2289)', 2),
  ('its-11', 3, 'ticket', 'lab-its-11-practice-tickets', 'HD-2290', 'Ticket 3-E (HD-2290)', 3),

  ('its-02', 4, 'part', 'lab-its-02-vm-build', 'vm-setup', 'Windows Setup', 1),
  ('its-02', 4, 'part', 'lab-its-02-vm-snapshot-server', 'vm-upgrade', 'Feature update and repair', 2),
  ('its-02', 4, 'part', 'lab-its-02-device-manager', 'HD-2300', 'Part B', 3),
  ('its-02', 4, 'part', 'lab-its-02-device-manager', 'part-C', 'Part C', 4),
  ('its-02', 4, 'part', 'lab-its-02-device-manager', 'part-D', 'Part D', 5),
  ('its-02', 4, 'ticket', 'lab-its-02-print-spooler', 'HD-2171-v2', 'Ticket 4-C (HD-2171)', 6),
  ('its-02', 4, 'ticket', 'lab-its-02-print-spooler', 'HD-2172-v2', 'Ticket 4-D (HD-2172)', 7),
  ('its-02', 4, 'ticket', 'lab-its-02-print-spooler', 'HD-2301', 'Ticket 4-E (HD-2301)', 8),
  ('its-02', 4, 'ticket', 'lab-its-02-print-spooler', 'HD-2302', 'Ticket 4-F (HD-2302)', 9),
  ('its-02', 4, 'ticket', 'lab-its-02-print-spooler', 'HD-2303', 'Ticket 4-G (HD-2303)', 10),
  ('its-02', 4, 'ticket', 'lab-its-02-print-spooler', 'HD-2304', 'Ticket 4-H (HD-2304)', 11),
  ('its-02', 4, 'ticket', 'lab-its-02-print-spooler', 'HD-2305', 'Ticket 4-I (HD-2305)', 12),
  ('its-02', 4, 'ticket', 'lab-its-02-print-spooler', 'HD-2306', 'Ticket 4-J (HD-2306)', 13),

  ('its-03', 5, 'part', 'lab-its-03-blank-desktop', 'HD-2256', 'Part B', 1),
  ('its-03', 5, 'ticket', 'lab-its-03-practice-tickets', 'HD-2258', 'Ticket 5-E (HD-2258)', 2),
  ('its-03', 5, 'ticket', 'lab-its-03-practice-tickets', 'HD-2259', 'Ticket 5-F (HD-2259)', 3),
  ('its-03', 5, 'ticket', 'lab-its-03-practice-tickets', 'HD-2260', 'Ticket 5-G (HD-2260)', 4),
  ('its-03', 5, 'ticket', 'lab-its-03-practice-tickets', 'HD-2261', 'Ticket 5-H (HD-2261)', 5),
  ('its-03', 5, 'ticket', 'lab-its-03-practice-tickets', 'HD-2262', 'Ticket 5-I (HD-2262)', 6),
  ('its-03', 5, 'ticket', 'lab-its-03-practice-tickets', 'HD-2263', 'Ticket 5-J (HD-2263)', 7),
  ('its-03', 5, 'ticket', 'lab-its-03-practice-tickets', 'HD-2264', 'Ticket 5-K (HD-2264)', 8),
  ('its-03', 5, 'ticket', 'lab-its-03-practice-tickets', 'HD-2265', 'Ticket 5-L (HD-2265)', 9),

  ('its-07', 6, 'part', 'lab-its-07-app-cert', 'HD-2312', 'Part B', 1),
  ('its-07', 6, 'part', 'lab-its-07-app-cert', 'HD-2313', 'Part C', 2),
  ('its-07', 6, 'ticket', 'lab-its-07-practice-tickets', 'HD-2314', 'Ticket 6-D (HD-2314)', 3),
  ('its-07', 6, 'ticket', 'lab-its-07-practice-tickets', 'HD-2315', 'Ticket 6-E (HD-2315)', 4),
  ('its-07', 6, 'ticket', 'lab-its-07-practice-tickets', 'HD-2316', 'Ticket 6-F (HD-2316)', 5),
  ('its-07', 6, 'ticket', 'lab-its-07-practice-tickets', 'HD-2317', 'Ticket 6-G (HD-2317)', 6),
  ('its-07', 6, 'ticket', 'lab-its-07-practice-tickets', 'HD-2318', 'Ticket 6-H (HD-2318)', 7),
  ('its-07', 6, 'ticket', 'lab-its-07-practice-tickets', 'HD-2319', 'Ticket 6-I (HD-2319)', 8),

  ('its-05', 7, 'part', 'lab-its-05-server-ad', 'HD-2324', 'Part B', 1),
  ('its-05', 7, 'part', 'lab-its-05-server-ad', 'HD-2325', 'Part C', 2),
  ('its-05', 7, 'part', 'lab-its-05-server-ad', 'part-D', 'Part D', 3),
  ('its-05', 7, 'ticket', 'lab-its-05-practice-tickets', 'HD-2326', 'Ticket 7-F (HD-2326)', 4),
  ('its-05', 7, 'ticket', 'lab-its-05-practice-tickets', 'HD-2327', 'Ticket 7-G (HD-2327)', 5),
  ('its-05', 7, 'ticket', 'lab-its-05-practice-tickets', 'HD-2328', 'Ticket 7-H (HD-2328)', 6),
  ('its-05', 7, 'ticket', 'lab-its-05-practice-tickets', 'HD-2329', 'Ticket 7-I (HD-2329)', 7),
  ('its-05', 7, 'ticket', 'lab-its-05-practice-tickets', 'HD-2330', 'Ticket 7-J (HD-2330)', 8),
  ('its-05', 7, 'ticket', 'lab-its-05-practice-tickets', 'HD-2331', 'Ticket 7-K (HD-2331)', 9),

  ('its-06', 8, 'part', 'lab-its-06-identity-access', 'HD-2348', 'Part C', 1),
  ('its-06', 8, 'part', 'lab-its-06-identity-access', 'HD-2349', 'Part D', 2),
  ('its-06', 8, 'ticket', 'lab-its-06-practice-tickets', 'HD-2350', 'Ticket 8-E (HD-2350)', 3),
  ('its-06', 8, 'ticket', 'lab-its-06-practice-tickets', 'HD-2351', 'Ticket 8-F (HD-2351)', 4),
  ('its-06', 8, 'ticket', 'lab-its-06-practice-tickets', 'HD-2352', 'Ticket 8-G (HD-2352)', 5),
  ('its-06', 8, 'ticket', 'lab-its-06-practice-tickets', 'HD-2353', 'Ticket 8-H (HD-2353)', 6),
  ('its-06', 8, 'ticket', 'lab-its-06-practice-tickets', 'HD-2354', 'Ticket 8-I (HD-2354)', 7),
  ('its-06', 8, 'ticket', 'lab-its-06-practice-tickets', 'HD-2355', 'Ticket 8-J (HD-2355)', 8),
  ('its-06', 8, 'ticket', 'lab-its-06-practice-tickets', 'HD-2356', 'Ticket 8-K (HD-2356)', 9),
  ('its-06', 8, 'ticket', 'lab-its-06-practice-tickets', 'HD-2357', 'Ticket 8-L (HD-2357)', 10),

  ('its-04', 9, 'part', 'lab-its-04-connectivity', 'HD-2360', 'Part D', 1),
  ('its-04', 9, 'part', 'lab-its-04-connectivity', 'part-E', 'Part E', 2),
  ('its-04', 9, 'ticket', 'lab-its-04-practice-tickets', 'HD-2361', 'Ticket 9-F (HD-2361)', 3),
  ('its-04', 9, 'ticket', 'lab-its-04-practice-tickets', 'HD-2362', 'Ticket 9-G (HD-2362)', 4),
  ('its-04', 9, 'ticket', 'lab-its-04-practice-tickets', 'HD-2363', 'Ticket 9-H (HD-2363)', 5),
  ('its-04', 9, 'ticket', 'lab-its-04-practice-tickets', 'HD-2364', 'Ticket 9-I (HD-2364)', 6),
  ('its-04', 9, 'ticket', 'lab-its-04-practice-tickets', 'HD-2365', 'Ticket 9-J (HD-2365)', 7),
  ('its-04', 9, 'ticket', 'lab-its-04-practice-tickets', 'HD-2366', 'Ticket 9-K (HD-2366)', 8),

  ('its-08', 10, 'part', 'lab-its-08-unfamiliar-problems', 'part-C', 'Part C', 1),
  ('its-08', 10, 'ticket', 'lab-its-08-practice-tickets', 'HD-2372', 'Ticket 10-D (HD-2372)', 2),
  ('its-08', 10, 'ticket', 'lab-its-08-practice-tickets', 'HD-2373', 'Ticket 10-E (HD-2373)', 3),
  ('its-08', 10, 'ticket', 'lab-its-08-practice-tickets', 'HD-2374', 'Ticket 10-F (HD-2374)', 4),

  ('its-09', 11, 'ticket', 'lab-its-09-practice-tickets', 'SEC-2336', 'Ticket 11-F (SEC-2336)', 1),
  ('its-09', 11, 'ticket', 'lab-its-09-practice-tickets', 'SEC-2337', 'Ticket 11-G (SEC-2337)', 2),
  ('its-09', 11, 'ticket', 'lab-its-09-practice-tickets', 'SEC-2338', 'Ticket 11-H (SEC-2338)', 3)
) as v(module_key, num, kind, lab_key, id, name, pos)
join public.hdesk_capstone_gate_items l
  on l.module_key = v.module_key and l.kind = 'lab' and l.item_key = v.lab_key
on conflict (module_key, kind, item_key) do nothing;

-- A mistyped lab key would drop its rows from the join above without a word.
do $$
declare v_rows int;
begin
  select count(*) into v_rows from public.hdesk_capstone_gate_items where kind in ('part', 'ticket');
  if v_rows <> 72 then
    raise exception 'Expected 72 part and ticket rows, found %.', v_rows;
  end if;
end $$;
