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
    // A name that starts with "type" is still a table; a dropped table needs no grant.
    '20260104000000_d.sql': [
      'create table types_catalog (id int);',
      'grant select on types_catalog to authenticated;',
      'create table public.scratch (id int);',
      'drop table if exists public.scratch cascade;',
      '',
    ].join('\n'),
  });
  const ok = grants(good);
  assert.equal(ok.status, 0, ok.out);
  assert.match(ok.out, /Table grants OK: 7 public tables and views/);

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
    // Dropped and created again: the grant from before the drop is gone.
    '20260202000000_recreate.sql': 'drop table public.plain;\ncreate table public.plain (id int);\n',
  });
  const no = grants(bad);
  assert.equal(no.status, 1, no.out);
  assert.match(no.out, /public\.ticket_notes is created in .*20260201000000_ticket_notes\.sql/);
  assert.match(no.out, /public\.ticket_notes_view is created in .*20260201000000_ticket_notes\.sql/);
  assert.match(no.out, /public\.plain is created in .*20260202000000_recreate\.sql/);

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

// ------------------------------------------------------- check-rules-index.sh
{
  const index = (dir) => run('bash', [path.join(CI, 'check-rules-index.sh'), ...(dir ? [dir] : [])]);
  const claude = [
    '# Rules',
    'The testing rules are in `.claude/rules/testing.md` (prose, not the index).',
    '',
    '| When you touch | Read |',
    '| --- | --- |',
    '| `supabase/**`, admin scripts | `.claude/rules/database.md` |',
    '| anything else, worded freely | `.claude/rules/docs-handoffs.md` |',
    '',
  ].join('\n');
  const rules = { '.claude/rules/database.md': '---\npaths:\n  - "supabase/**"\n---\n', '.claude/rules/docs-handoffs.md': 'x' };

  const good = write(path.join(tmp, 'rules-good'), { 'CLAUDE.md': claude, ...rules });
  const ok = index(good);
  assert.equal(ok.status, 0, ok.out);
  assert.match(ok.out, /Rules index OK: 2 rules files/);

  // A rules file named only in prose, not in a table row, fails.
  const bad = write(path.join(tmp, 'rules-bad'), { 'CLAUDE.md': claude, ...rules, '.claude/rules/testing.md': 'x' });
  const no = index(bad);
  assert.equal(no.status, 1, no.out);
  assert.match(no.out, /\.claude\/rules\/testing\.md is not named in the rules index table in CLAUDE\.md/);
  assert.doesNotMatch(no.out, /database\.md is not named/);

  // No rules files, or no CLAUDE.md: fails, never passes.
  assert.equal(index(write(path.join(tmp, 'rules-none'), { 'CLAUDE.md': claude })).status, 1);
  assert.equal(index(write(path.join(tmp, 'rules-no-index'), rules)).status, 1);

  // This checkout.
  const real = index();
  assert.equal(real.status, 0, real.out);
  assert.match(real.out, /Rules index OK: \d+ rules files/);
  assert.match(ciCheck, /^bash bin\/ci\/check-rules-index\.sh$/m);
}

// ---------------------------------- check-migration-order.sh: the three gaps
// The older cases are in tests/staging-sync-scripts.test.js.
{
  const git = (cwd, ...args) => {
    const res = run('git', args, { cwd });
    assert.equal(res.status, 0, `git ${args.join(' ')} failed:\n${res.out}`);
    return res.out.trim();
  };
  const commit = (cwd, file, text = 'select 1;\n') => {
    write(cwd, { [file]: text });
    git(cwd, 'add', '--', file);
    git(cwd, 'commit', '-q', '-m', `add ${file}`);
    return git(cwd, 'rev-parse', 'HEAD');
  };
  const order = (cwd, ...args) => run('bash', [path.join(CI, 'check-migration-order.sh'), ...args], { cwd });
  const mig = (ts, name) => `supabase/migrations/${ts}_${name}.sql`;
  const remote = path.join(tmp, 'order.git');
  const work = path.join(tmp, 'order');
  git(tmp, 'init', '-q', '--bare', '-b', 'master', remote);
  git(tmp, 'clone', '-q', remote, work);
  git(work, 'checkout', '-q', '-b', 'master');
  const master = commit(work, mig('20260201000000', 'base'));
  git(work, 'push', '-q', 'origin', 'master');

  // Two new files with the same timestamp: fails even though both are newer.
  git(work, 'checkout', '-q', '-b', 'duplicate');
  commit(work, mig('20260301000000', 'one'));
  commit(work, mig('20260301000000', 'two'));
  const dup = order(work);
  assert.equal(dup.status, 1, dup.out);
  assert.match(dup.out, /20260301000000_two\.sql, which has the same timestamp as another new migration, supabase\/migrations\/20260301000000_one\.sql/);
  // Different timestamps pass.
  git(work, 'checkout', '-q', '-B', 'distinct', master);
  commit(work, mig('20260301000000', 'one'));
  commit(work, mig('20260301000001', 'two'));
  assert.equal(order(work).status, 0);

  // Uncommitted files count in a local run: untracked and staged.
  git(work, 'checkout', '-q', '-B', 'local', master);
  commit(work, 'portal/local.js', '1');
  write(work, { [mig('20260101000000', 'untracked_old')]: 'x' });
  const untracked = order(work);
  assert.equal(untracked.status, 1, untracked.out);
  assert.match(untracked.out, /Adds supabase\/migrations\/20260101000000_untracked_old\.sql, which sorts before/);
  git(work, 'add', '--', mig('20260101000000', 'untracked_old'));
  const staged = order(work);
  assert.equal(staged.status, 1, staged.out);
  assert.match(staged.out, /20260101000000_untracked_old\.sql, which sorts before/);
  git(work, 'rm', '-q', '--cached', '--', mig('20260101000000', 'untracked_old'));
  fs.rmSync(path.join(work, mig('20260101000000', 'untracked_old')));
  write(work, { [mig('20260401000000', 'untracked_new')]: 'x' });
  const fresh = order(work);
  assert.equal(fresh.status, 0, fresh.out);
  assert.match(fresh.out, /Migration order OK: 1 new migration/);
  // Explicit commits (Staging test branch, the push range) ignore the working tree.
  assert.match(order(work, master, 'HEAD').out, /Migration order OK: 0 new migration/);
  fs.rmSync(path.join(work, mig('20260401000000', 'untracked_new')));

  // A push of several commits: the range catches a bad file in an earlier
  // commit, which the no-argument run (last commit only) misses.
  git(work, 'checkout', '-q', 'master');
  commit(work, mig('20260101000000', 'late'));
  commit(work, 'portal/x.js', '1');
  git(work, 'push', '-q', 'origin', 'master');
  assert.equal(order(work).status, 0, 'the last commit alone adds no migration');
  const range = order(work, master, 'HEAD');
  assert.equal(range.status, 1, range.out);
  assert.match(range.out, /20260101000000_late\.sql/);

  // The wiring: a push to master runs the range step; an all-zeros "before"
  // (a new branch) skips it, and bin/ci-check.sh still runs the last-commit check.
  const ci = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');
  assert.match(ci, /if: github\.event_name == 'push' && github\.event\.before != '0{40}'\n/);
  assert.match(ci, /BEFORE: \$\{\{ github\.event\.before \}\}\n\s+AFTER: \$\{\{ github\.sha \}\}\n\s+run: bash bin\/ci\/check-migration-order\.sh "\$BEFORE" "\$AFTER"\n/);
  assert.ok(ci.indexOf('check-migration-order.sh "$BEFORE"') < ci.indexOf('run: bash bin/ci-check.sh'), 'the range step runs before the main checks');
}

console.log('ci-scripts tests passed');
