-- Regression test for 20261217120000_case_state_optimistic_concurrency.sql.
-- save_module_case_lab(): compare-and-swap on case_rev, one lab per write,
-- own row only. Impersonates the API role and rolls everything back.
--
-- Run against the local stack:  bin/db-security-check.sh
-- Any failed expectation raises and the script exits non-zero.

\set ON_ERROR_STOP on
\o /dev/null
begin;

insert into auth.users (id, instance_id, aud, role, email) values
  ('a1000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','casers-a@test.local'),
  ('a1000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','casers-b@test.local');
insert into public.students (student_id, user_id, track_code, is_enrolled, is_admin, is_instructor) values
  ('9900200001-SOCAN', 'a1000000-0000-0000-0000-000000000001', 'SOCAN', true, false, false),
  ('9900200002-SOCAN', 'a1000000-0000-0000-0000-000000000002', 'SOCAN', true, false, false);
insert into public.site_sessions (user_id, track_code, auth_session_id) values
  ('a1000000-0000-0000-0000-000000000001', 'SOCAN', 'e6000000-0000-0000-0000-000000000001'),
  ('a1000000-0000-0000-0000-000000000002', 'SOCAN', 'e6000000-0000-0000-0000-000000000002');

create function pg_temp.check(p_ok boolean, p_label text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAIL %', p_label; end if;
  raise notice 'ok   %', p_label;
end $$;
create function pg_temp.expect_error(p_sql text, p_label text) returns void language plpgsql as $$
declare v_failed boolean := false;
begin
  begin execute p_sql; exception when others then v_failed := true; end;
  if not v_failed then raise exception 'FAIL %: statement succeeded', p_label; end if;
  raise notice 'ok   %', p_label;
end $$;
grant execute on all functions in schema pg_temp to authenticated, anon;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"e6000000-0000-0000-0000-000000000001"}', true);

-- No revision yet: a null expected revision is a conflict that returns the row.
select pg_temp.check((select (r->>'conflict')::boolean and (r->>'rev')::bigint = 0 and r->'case_state' = '{}'::jsonb
  from (select public.save_module_case_lab('SOCAN', 'soc-02', 'lab-a', '{"n":1}', null) r) s),
  'unknown revision returns the current copy and rev 0');
select pg_temp.check((select case_rev = 0 and case_state = '{}'::jsonb from public.module_progress where user_id = auth.uid() and module_key = 'soc-02'),
  'a conflicting save writes nothing');

-- First save with the right revision.
select pg_temp.check((select (r->>'ok')::boolean and (r->>'rev')::bigint = 1
  from (select public.save_module_case_lab('SOCAN', 'soc-02', 'lab-a', '{"n":1}', 0) r) s),
  'matching revision saves and returns rev 1');
-- A sibling lab keeps lab-a untouched.
select pg_temp.check((select (r->>'ok')::boolean and (r->>'rev')::bigint = 2
  from (select public.save_module_case_lab('SOCAN', 'soc-02', 'lab-b', '{"n":2}', 1) r) s),
  'second lab saves at rev 1 and returns rev 2');
select pg_temp.check((select case_state = '{"lab-a":{"n":1},"lab-b":{"n":2}}'::jsonb from public.module_progress where user_id = auth.uid() and module_key = 'soc-02'),
  'each save replaced only its own lab');

-- A stale session (still at rev 1) is refused and told the current copy.
select pg_temp.check((select (r->>'conflict')::boolean and (r->>'rev')::bigint = 2 and r->'case_state'->'lab-b' = '{"n":2}'::jsonb
  from (select public.save_module_case_lab('SOCAN', 'soc-02', 'lab-a', '{"n":99}', 1) r) s),
  'stale revision is a conflict that returns the server copy');
select pg_temp.check((select case_state->'lab-a' = '{"n":1}'::jsonb and case_rev = 2 from public.module_progress where user_id = auth.uid() and module_key = 'soc-02'),
  'the stale save changed nothing');

-- Replacing a lab replaces it whole (so a removed key stays removed).
select public.save_module_case_lab('SOCAN', 'soc-02', 'lab-a', '{"m":1}', 2);
select pg_temp.check((select case_state->'lab-a' = '{"m":1}'::jsonb from public.module_progress where user_id = auth.uid() and module_key = 'soc-02'),
  'a lab save replaces that lab as sent');

-- Bad input and other people's rows.
select pg_temp.expect_error($$select public.save_module_case_lab('SOCAN', 'soc-02', 'lab-a', '[1]', 3)$$, 'a non-object state is refused');
select pg_temp.expect_error($$select public.save_module_case_lab('SOCAN', 'soc-02', '', '{}', 3)$$, 'an empty lab id is refused');
select pg_temp.check((select (r->>'ok')::boolean = false and r->>'error' = 'no_row'
  from (select public.save_module_case_lab('HDESK', 'soc-02', 'lab-a', '{"x":1}', 3) r) s),
  'a wrong track code never touches the row');

reset role;
select pg_temp.check((select case_rev = 3 from public.module_progress where user_id = 'a1000000-0000-0000-0000-000000000001' and module_key = 'soc-02'),
  'rev is 3 after three saves');

-- The caller can only ever write their own row: user B starts from nothing.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-0000-0000-000000000002","role":"authenticated","session_id":"e6000000-0000-0000-0000-000000000002"}', true);
select public.save_module_case_lab('SOCAN', 'soc-02', 'lab-a', '{"b":1}', null);
select public.save_module_case_lab('SOCAN', 'soc-02', 'lab-a', '{"b":1}', 0);
reset role;
select pg_temp.check((select case_state->'lab-a' = '{"m":1}'::jsonb from public.module_progress where user_id = 'a1000000-0000-0000-0000-000000000001' and module_key = 'soc-02'),
  'user B cannot change user A''s row');
select pg_temp.check((select case_state = '{"lab-a":{"b":1}}'::jsonb and case_rev = 1 from public.module_progress where user_id = 'a1000000-0000-0000-0000-000000000002' and module_key = 'soc-02'),
  'user B saved to their own row');

-- An old browser's plain update of case_state still advances the revision.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"e6000000-0000-0000-0000-000000000001"}', true);
update public.module_progress set case_state = '{"lab-a":{"old":1}}' where user_id = auth.uid() and module_key = 'soc-02';
select pg_temp.check((select case_rev = 4 from public.module_progress where user_id = auth.uid() and module_key = 'soc-02'),
  'a plain case_state update bumps case_rev');
update public.module_progress set detail = '{"y":1}' where user_id = auth.uid() and module_key = 'soc-02';
select pg_temp.check((select case_rev = 4 from public.module_progress where user_id = auth.uid() and module_key = 'soc-02'),
  'an update that leaves case_state alone does not');
reset role;

-- Anonymous callers cannot execute it.
set local role anon;
select pg_temp.expect_error($$select public.save_module_case_lab('SOCAN', 'soc-02', 'lab-a', '{}', 0)$$, 'anon cannot call it');
reset role;

rollback;
\o
\echo 'case_state_optimistic_concurrency: all checks passed'
