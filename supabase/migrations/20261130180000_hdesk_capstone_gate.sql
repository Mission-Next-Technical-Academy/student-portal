-- Help Desk capstone gate: Module 12 (key its-12) opens only when every part of
-- Modules 1 to 11 is complete.
--
-- What changes
--   1. public.hdesk_capstone_gate_items: one row per thing a student must have
--      done in Modules 1 to 11 (every reading, every check, every guided lab and
--      practice set, every Prove It). 96 rows. Labels and links only: no answers.
--   2. public.hdesk_capstone_gate_missing(p_user): the items a student is still
--      missing (security definer). A student may ask only about themselves; an
--      admin about anyone; the Help Desk course instructor about Help Desk
--      students. An admin module override (admin_set_module_override()) counts
--      every item of that module as met.
--   3. public.hdesk_capstone_gate_missing_for(p_user): the same list with no
--      caller check. Nobody can execute it; the trigger below uses it.
--   4. A BEFORE INSERT trigger on public.lab_attempts refuses a Help Desk
--      lab-its-12-capstone attempt while any item is missing.
--
-- An item counts as met when (decision of 2026-11-26):
--   reading  a date is saved at module_progress.case_state (state_path)
--   check    the module's saved check flag (state_path) is true. Each page sets
--            it only at 70% or more on a full pass (Module 4's Lesson 4.2 check
--            has no pass mark; it counts when completed)
--   lab      a submitted attempt exists in lab_attempts (completed_at set)
--   prove    student_verified_module_progress says the module is complete: a
--            passing, instructor-approved official grade, or an admin override
--
-- Accepted risk (decision 3): reading dates and check flags live in the
-- student-writable module_progress.case_state, as the checks already do.
-- Cards and the trigger read the same list, so the browser cannot open the
-- module on its own.
--
-- The trigger skips inserts made with no signed-in user (auth.uid() is null):
-- the SQL Editor, migrations and the service role. A signed-in API caller,
-- admin or student, is always checked.
--
-- Rollback (no data is changed outside the new table):
--   drop trigger if exists aa_hdesk_capstone_gate_guard on public.lab_attempts;
--   drop function if exists public.hdesk_capstone_gate_guard();
--   drop function if exists public.hdesk_capstone_gate_missing(uuid);
--   drop function if exists public.hdesk_capstone_gate_missing_for(uuid);
--   drop table if exists public.hdesk_capstone_gate_items;

create table if not exists public.hdesk_capstone_gate_items (
  module_key    text not null,
  module_number int  not null,
  kind          text not null check (kind in ('reading', 'check', 'lab', 'prove')),
  item_key      text not null,
  state_path    text[],
  label         text not null,
  action        text,
  link          text not null,
  sort          int  not null,
  primary key (module_key, kind, item_key),
  check ((kind in ('reading', 'check')) = (state_path is not null))
);

comment on table public.hdesk_capstone_gate_items is
  'What a Help Desk student must finish in Modules 1 to 11 before Module 12 opens. Labels and links only. state_path is the key path inside module_progress.case_state for a reading (a saved date) or a check (a true flag); a lab item_key is a lab_attempts lab_key; a Prove It item_key is its lab key.';

alter table public.hdesk_capstone_gate_items enable row level security;
drop policy if exists hdesk_capstone_gate_items_read on public.hdesk_capstone_gate_items;
create policy hdesk_capstone_gate_items_read on public.hdesk_capstone_gate_items
  for select to authenticated using (true);
revoke all on public.hdesk_capstone_gate_items from public, anon, authenticated;
grant select on public.hdesk_capstone_gate_items to authenticated;

-- ------------------------------------------------------------ seed
-- Sort: module number * 1000 + kind (reading 0, check 100, lab 200, Prove It 300) + position.
-- 41 readings. A reading key is <module key>-reading-<n>, saved under the state
-- id <module key>-readings-v1 (portal/it-support-shared.js).
insert into public.hdesk_capstone_gate_items (module_key, module_number, kind, item_key, state_path, label, action, link, sort)
select m.module_key, m.num, 'reading', m.module_key || '-reading-' || r.n,
  array[m.module_key || '-readings-v1', 'readings', m.module_key || '-reading-' || r.n],
  'Reading ' || r.n, 'Mark as done', '#/program/it-support/module/' || m.num, m.num * 1000 + r.ord
from (values
  ('its-01', 1,  array['1','2','3']),
  ('its-10', 2,  array['1','2','3']),
  ('its-11', 3,  array['1','2','3']),
  ('its-02', 4,  array['1','2','2b','3']),
  ('its-03', 5,  array['1','2','3']),
  ('its-07', 6,  array['1','2','3']),
  ('its-05', 7,  array['1','2','3','4','5']),
  ('its-06', 8,  array['1','2','3','4']),
  ('its-04', 9,  array['1','2','3','4','5']),
  ('its-08', 10, array['1','2','3']),
  ('its-09', 11, array['1','2','3','4','5'])
) as m(module_key, num, readings)
cross join lateral unnest(m.readings) with ordinality as r(n, ord);

-- 20 checks. Each page names its own state id and flag, so the full path is stored.
insert into public.hdesk_capstone_gate_items (module_key, module_number, kind, item_key, state_path, label, action, link, sort)
select c.module_key, c.num, 'check', c.flag, array[c.state_id, c.flag], c.label, c.action,
  '#/program/it-support/module/' || c.num, c.num * 1000 + 100 + c.ord
from (values
  ('its-01', 1,  'its01-lms-validation-v1', 'orientationCheckCompleted', 'Orientation check',  'Pass at 70%', 1),
  ('its-01', 1,  'its01-lms-validation-v1', 'learnCheckCompleted',       'Knowledge check',    'Pass at 70%', 2),
  ('its-01', 1,  'its01-lms-validation-v1', 'aplusCheckCompleted',       'A+ check',           'Pass at 70%', 3),
  ('its-10', 2,  'its10-page-v1',           'checkCompleted',            'Knowledge check',    'Pass at 70%', 1),
  ('its-11', 3,  'its11-page-v1',           'checkCompleted',            'Knowledge check',    'Pass at 70%', 1),
  ('its-02', 4,  'its02-lab-state-v1',      'buildCheckCompleted',       'Lesson 4.2 check',   'Complete',    1),
  ('its-02', 4,  'its02-lab-state-v1',      'hardwareCheckCompleted',    'Hardware check',     'Pass at 70%', 2),
  ('its-02', 4,  'its02-lab-state-v1',      'aplusCheckCompleted',       'A+ check',           'Pass at 70%', 3),
  ('its-03', 5,  'its03-page-v1',           'checkCompleted',            'A+ check',           'Pass at 70%', 1),
  ('its-07', 6,  'its07-page-v1',           'checkCompleted',            'Knowledge check',    'Pass at 70%', 1),
  ('its-05', 7,  'its05-page-v1',           'learnCheckCompleted',       'Knowledge check',    'Pass at 70%', 1),
  ('its-05', 7,  'its05-page-v1',           'aplusCheckCompleted',       'A+ check',           'Pass at 70%', 2),
  ('its-06', 8,  'its06-page-v1',           'learnCheckCompleted',       'Knowledge check',    'Pass at 70%', 1),
  ('its-06', 8,  'its06-page-v1',           'aplusCheckCompleted',       'A+ check',           'Pass at 70%', 2),
  ('its-04', 9,  'its04-page-v1',           'learnCheckCompleted',       'Knowledge check',    'Pass at 70%', 1),
  ('its-04', 9,  'its04-page-v1',           'aplusCheckCompleted',       'A+ check',           'Pass at 70%', 2),
  ('its-08', 10, 'its08-page-v1',           'learnCheckCompleted',       'Knowledge check',    'Pass at 70%', 1),
  ('its-08', 10, 'its08-page-v1',           'aplusCheckCompleted',       'A+ check',           'Pass at 70%', 2),
  ('its-09', 11, 'its09-page-v1',           'securityCheckCompleted',    'Security check',     'Pass at 70%', 1),
  ('its-09', 11, 'its09-page-v1',           'escalationCheckCompleted',  'Escalation check',   'Pass at 70%', 2)
) as c(module_key, num, state_id, flag, label, action, ord);

-- 24 guided labs and practice sets (Module 4's two ungraded VM labs included;
-- the retired lab-its-01-lms-validation is not an item).
insert into public.hdesk_capstone_gate_items (module_key, module_number, kind, item_key, label, action, link, sort)
select l.module_key, l.num, 'lab', l.lab_key, l.label, 'Submit',
  '#/program/it-support/module/' || l.num, l.num * 1000 + 200 + l.ord
from (values
  ('its-01', 1,  'lab-its-01-ticket-triage',            'Lab 1.1 · Guided lab',                  1),
  ('its-01', 1,  'lab-its-01-practice-tickets',         'Lab 1.2 · Practice tickets',            2),
  ('its-10', 2,  'lab-its-10-priority-queue',           'Lab 2.1 · Guided lab',                  1),
  ('its-10', 2,  'lab-its-10-practice-tickets',         'Lab 2.2 · Practice tickets',            2),
  ('its-11', 3,  'lab-its-11-handoff-documentation',    'Lab 3.1 · Guided lab',                  1),
  ('its-11', 3,  'lab-its-11-practice-tickets',         'Lab 3.2 · Practice tickets',            2),
  ('its-02', 4,  'lab-its-02-vm-build',                 'Lab 4.1 · Build your Windows client VM', 1),
  ('its-02', 4,  'lab-its-02-vm-snapshot-server',       'Lab 4.2 · Snapshot, recover and connect', 2),
  ('its-02', 4,  'lab-its-02-device-manager',           'Lab 4.3 · Guided lab',                  3),
  ('its-02', 4,  'lab-its-02-print-spooler',            'Lab 4.4 · Practice tickets',            4),
  ('its-03', 5,  'lab-its-03-blank-desktop',            'Lab 5.1 · Guided lab',                  1),
  ('its-03', 5,  'lab-its-03-practice-tickets',         'Lab 5.2 · Practice tickets',            2),
  ('its-07', 6,  'lab-its-07-app-cert',                 'Lab 6.1 · Guided lab',                  1),
  ('its-07', 6,  'lab-its-07-practice-tickets',         'Lab 6.2 · Practice tickets',            2),
  ('its-05', 7,  'lab-its-05-server-ad',                'Lab 7.1 · Guided lab',                  1),
  ('its-05', 7,  'lab-its-05-practice-tickets',         'Lab 7.2 · Practice tickets',            2),
  ('its-06', 8,  'lab-its-06-identity-access',          'Lab 8.1 · Guided lab',                  1),
  ('its-06', 8,  'lab-its-06-practice-tickets',         'Lab 8.2 · Practice tickets',            2),
  ('its-04', 9,  'lab-its-04-connectivity',             'Lab 9.1 · Guided lab',                  1),
  ('its-04', 9,  'lab-its-04-practice-tickets',         'Lab 9.2 · Practice tickets',            2),
  ('its-08', 10, 'lab-its-08-unfamiliar-problems',      'Lab 10.1 · Guided lab',                 1),
  ('its-08', 10, 'lab-its-08-practice-tickets',         'Lab 10.2 · Practice tickets',           2),
  ('its-09', 11, 'lab-its-09-security-incidents',       'Lab 11.1 · Guided lab',                 1),
  ('its-09', 11, 'lab-its-09-practice-tickets',         'Lab 11.2 · Practice tickets',           2)
) as l(module_key, num, lab_key, label, ord);

-- 11 Prove Its. The status comes from the student's own attempts (see the function).
insert into public.hdesk_capstone_gate_items (module_key, module_number, kind, item_key, label, action, link, sort)
select p.module_key, p.num, 'prove', 'lab-' || p.module_key || '-prove-it', 'Prove It', null,
  '#/program/it-support/module/' || p.num, p.num * 1000 + 300
from (values
  ('its-01', 1), ('its-10', 2), ('its-11', 3), ('its-02', 4), ('its-03', 5), ('its-07', 6),
  ('its-05', 7), ('its-06', 8), ('its-04', 9), ('its-08', 10), ('its-09', 11)
) as p(module_key, num);

-- ------------------------------------------------------------ the list
-- No caller check: only the trigger and the checked wrapper call it.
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
    and not case i.kind
      when 'reading' then coalesce(mp.case_state #>> i.state_path, '') <> ''
      when 'check' then coalesce((mp.case_state #>> i.state_path) = 'true', false)
      when 'lab' then exists (
        select 1 from public.lab_attempts la
        where la.user_id = p_user and la.track_code = 'HDESK' and la.lab_key = i.item_key
          and la.completed_at is not null)
      else exists (
        select 1 from public.student_verified_module_progress v
        where v.user_id = p_user and v.track_code = 'HDESK' and v.module_key = i.module_key and v.complete)
    end
  order by i.sort;
$$;

revoke all on function public.hdesk_capstone_gate_missing_for(uuid) from public, anon, authenticated;

-- The checked wrapper the portal calls.
create or replace function public.hdesk_capstone_gate_missing(p_user uuid default auth.uid())
returns table (
  module_key text, module_number int, kind text, item_key text,
  label text, action text, link text, sort int, status text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_caller uuid := auth.uid();
  v_target uuid := coalesce(p_user, auth.uid());
begin
  if v_caller is null then
    raise exception 'Sign in to see what is left before Module 12.' using errcode = '42501';
  end if;
  if v_target <> v_caller and not public.is_admin() and not (
    public.is_course_instructor()
    and exists (
      select 1 from public.faculty_course_assignments a
      where a.user_id = v_caller and a.active and a.track_code = 'HDESK')
    and exists (
      select 1 from public.students s
      where s.user_id = v_target and s.track_code = 'HDESK')
  ) then
    raise exception 'You cannot see another student''s list.' using errcode = '42501';
  end if;
  return query select * from public.hdesk_capstone_gate_missing_for(v_target);
end;
$$;

revoke all on function public.hdesk_capstone_gate_missing(uuid) from public, anon;
grant execute on function public.hdesk_capstone_gate_missing(uuid) to authenticated;

-- ------------------------------------------------------------ the refusal
create or replace function public.hdesk_capstone_gate_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_left int;
begin
  if new.track_code <> 'HDESK' or new.lab_key <> 'lab-its-12-capstone' then
    return new;
  end if;
  -- No signed-in user: the SQL Editor, a migration or the service role.
  if auth.uid() is null then
    return new;
  end if;
  select count(*) into v_left from public.hdesk_capstone_gate_missing_for(new.user_id);
  if v_left > 0 then
    raise exception 'Module 12 opens when every part of Modules 1 to 11 is complete (% left).', v_left
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public.hdesk_capstone_gate_guard() from public, anon, authenticated;

-- "aa_" so the refusal runs before the other before-insert triggers.
drop trigger if exists aa_hdesk_capstone_gate_guard on public.lab_attempts;
create trigger aa_hdesk_capstone_gate_guard
  before insert on public.lab_attempts
  for each row execute function public.hdesk_capstone_gate_guard();
