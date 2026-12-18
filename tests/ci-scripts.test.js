// Read-only CI checks in bin/ci/: table grants, the rules index, and the
// migration-order gaps (several pushed commits, duplicate timestamps,
// uncommitted files). Each check gets a passing and a failing fixture and a
// run on this checkout. Throwaway folders and git repos only; no network.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const CI = path.join(ROOT, 'bin', 'ci');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-scripts-test-'));
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));

function run(cmd, args, { cwd = ROOT } = {}) {
  const res = spawnSync(cmd, args, {
    cwd,
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH,
      HOME: tmp,
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.invalid',
      GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.invalid',
    },
  });
  return { status: res.status, out: `${res.stdout}${res.stderr}` };
}
function write(dir, files) {
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return dir;
}
const ciCheck = fs.readFileSync(path.join(ROOT, 'bin', 'ci-check.sh'), 'utf8');

// ------------------------------------------------------ check-table-grants.sh
{
  const grants = (dir) => run('bash', [path.join(CI, 'check-table-grants.sh'), ...(dir ? [dir] : [])]);

  // Every grant form the real migrations use passes.
  const good = write(path.join(tmp, 'grants-good'), {
    '20260101000000_a.sql': [
      '-- create table public.only_in_a_comment (id int);',
      'create table public.plain (id int);',
      'alter table public.plain enable row level security;',
      'grant select on public.plain to authenticated;',
      'create table if not exists public.module_progress_x_gate_backup (id int);',
      'revoke all on public.module_progress_x_gate_backup from public, anon, authenticated;',
      'CREATE OR REPLACE VIEW public.upper_view AS select 1;',
      'GRANT SELECT ON TABLE public.upper_view TO authenticated;',
      'create table public.multi_a (id int); create table public.multi_b (id int);',
      'grant select, insert, update, delete on',
      '  public.multi_a,',
      '  public.multi_b',
      'to authenticated;',
      'create function public.f() returns void language plpgsql as $fn$',
      'begin create table public.made_at_run_time (id int); end $fn$;',
      '',
    ].join('\n'),
    // The grant may come in a later migration.
    '20260102000000_b.sql': 'create view public.later as select 1;\n',
    '20260103000000_c.sql': 'grant select on public.later to authenticated;\n',
  });
  const ok = grants(good);
  assert.equal(ok.status, 0, ok.out);
  assert.match(ok.out, /Table grants OK: 6 public tables and views/);

  // A new table with RLS and a policy but no grant fails, and so does one that
  // only has a function grant or a partial revoke with its name.
  const bad = write(path.join(tmp, 'grants-bad'), {
    '20260101000000_a.sql': 'create table public.plain (id int);\ngrant select on public.plain to authenticated;\n',
    '20260201000000_ticket_notes.sql': [
      'create table public.ticket_notes (id uuid primary key, user_id uuid not null);',
      'alter table public.ticket_notes enable row level security;',
      'create policy ticket_notes_own on public.ticket_notes for select to authenticated using (user_id = auth.uid());',
      'grant execute on function public.ticket_notes_count() to authenticated;',
      'create or replace view public.ticket_notes_view as select 1;',
      'revoke insert, update on public.ticket_notes_view from anon;',
      '',
    ].join('\n'),
  });
  const no = grants(bad);
  assert.equal(no.status, 1, no.out);
  assert.match(no.out, /public\.ticket_notes is created in supabase\/migrations\/20260201000000_ticket_notes\.sql|public\.ticket_notes is created in .*20260201000000_ticket_notes\.sql/);
  assert.match(no.out, /public\.ticket_notes_view is created in .*20260201000000_ticket_notes\.sql/);
  assert.doesNotMatch(no.out, /public\.plain is created/);

  // No migrations found is a failure, never a pass.
  const empty = grants(write(path.join(tmp, 'grants-empty'), { 'README.md': 'x' }));
  assert.equal(empty.status, 1, empty.out);

  // This checkout: every table and view has a grant or a revoke all.
  const real = grants();
  assert.equal(real.status, 0, real.out);
  const count = Number((real.out.match(/Table grants OK: (\d+) /) || [])[1]);
  assert.ok(count > 50, `expected the real migrations to create more than 50 tables and views:\n${real.out}`);
  assert.match(ciCheck, /^bash bin\/ci\/check-table-grants\.sh$/m);
}

console.log('ci-scripts tests passed');
