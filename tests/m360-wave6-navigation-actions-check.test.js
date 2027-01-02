const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const workflow = fs.readFileSync(path.join(__dirname,
  '../.github/workflows/m360-wave6-navigation-actions-check.yml'), 'utf8');
const homePage = 'portal/m360/index.html';
const homeScript = 'portal/m360/home.js';
const versionedScript = (version) => `<script src="home.js?v=${version}"></script>\n`;
const baseVersion = '20260904b';
const scopeStep = 'Enforce Wave 6 scope';
const boundaryStep = 'Preserve technical-course and data boundaries';
const cacheStep = 'Require Course Home cache refresh';

function runBlock(name) {
  const step = workflow.split(/^ {6}- name: /m).find((text) => text.startsWith(`${name}\n`));
  assert.ok(step, `missing workflow step: ${name}`);
  const marker = '        run: |\n';
  const start = step.indexOf(marker);
  assert.notEqual(start, -1, `missing script for: ${name}`);
  return step.slice(start + marker.length).split('\n').map((line) => line.slice(10)).join('\n');
}

function fixture(t, changes) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'mnt-m360-wave6-'));
  t.after(() => fs.rmSync(cwd, { force: true, recursive: true }));
  const git = (...args) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], { cwd, encoding: 'utf8' });
  function write(files) {
    for (const [file, contents] of Object.entries(files)) {
      const target = path.join(cwd, file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, contents);
    }
  }
  function commit(message) {
    git('add', '--all');
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid',
      'commit', '-q', '--no-gpg-sign', '-m', message);
  }

  git('init', '-q');
  write({ [homePage]: versionedScript(baseVersion), [homeScript]: '// original\n' });
  commit('base');
  const baseSha = git('rev-parse', 'HEAD').trim();
  write(changes);
  commit('pull request');

  return (name) => {
    const result = spawnSync('bash', ['-eo', 'pipefail', '-c', runBlock(name)], {
      cwd,
      encoding: 'utf8',
      env: { ...process.env, BASE_SHA: baseSha },
    });
    assert.ifError(result.error);
    return { status: result.status, output: result.stdout + result.stderr };
  };
}

test('Wave 6 accepts the welcome and cache update in PR #213', (t) => {
  const paths = [
    'bin/ci-check.sh',
    '.github/workflows/m360-release-gate.yml',
    '.github/workflows/m360-browser-regression.yml',
    'docs/handoffs/NEXT_SESSION.md',
    'portal/index.html',
    'portal/m360-entry.js',
    'portal/orientation.js',
    'tests/e2e/hdesk/m01-journey.spec.js',
    'tests/welcome-first-name.test.js',
  ];
  const run = fixture(t, Object.fromEntries(paths.map((file) => [file, '\n'])));
  for (const step of [scopeStep, boundaryStep, cacheStep]) {
    const result = run(step);
    assert.equal(result.status, 0, result.output);
  }
});

for (const [file, boundaryError] of [
  ['portal/app.js', /technical-course LMS runtime/],
  ['portal/it-support-module-01.js', /technical-course LMS runtime/],
  ['supabase/migrations/20261206120000_m360_change.sql', /Supabase schema, migrations, or Storage/],
  ['supabase/functions/m360/index.ts', /Supabase schema, migrations, or Storage/],
  ['portal/orientation.js.backup'],
]) {
  test(`Wave 6 rejects ${file}`, (t) => {
    const run = fixture(t, { 'portal/m360-entry.js': '\n', [file]: '\n' });
    const scope = run(scopeStep);
    assert.equal(scope.status, 1, scope.output);
    assert.ok(scope.output.includes(file), scope.output);
    if (boundaryError) {
      const boundary = run(boundaryStep);
      assert.equal(boundary.status, 1, boundary.output);
      assert.match(boundary.output, boundaryError);
    }
  });
}

test('Wave 6 accepts a future cache version with a Course Home script change', (t) => {
  const run = fixture(t, {
    [homePage]: versionedScript('20261206-course-home'),
    [homeScript]: '// updated\n',
  });
  const result = run(cacheStep);
  assert.equal(result.status, 0, result.output);
});

test('Wave 6 rejects a stale cache version when Course Home changes', (t) => {
  const run = fixture(t, { [homeScript]: '// updated\n' });
  const result = run(cacheStep);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /Change the Course Home cache version/);
});

test('Wave 6 requires a version on the loaded Course Home script', (t) => {
  const run = fixture(t, {
    [homePage]: `<!-- ${versionedScript(baseVersion)} -->\n<script src="home.js"></script>\n`,
  });
  const result = run(cacheStep);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /nonempty cache version/);
});

// Runs the workflow's own check against this repo's files.
const signOutStep = 'Require session-safe M360 sign out';
const repoRoot = path.join(__dirname, '..');
function runSignOutStep(cwd) {
  const result = spawnSync('bash', ['-eo', 'pipefail', '-c', runBlock(signOutStep)], { cwd, encoding: 'utf8' });
  assert.ifError(result.error);
  return { status: result.status, output: result.stdout + result.stderr };
}

test('Both M360 Sign Out links use the portal sign-out route', () => {
  const result = runSignOutStep(repoRoot);
  assert.equal(result.status, 0, result.output);
});

test('Wave 6 rejects an M360 page that signs out on its own', (t) => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'mnt-m360-signout-'));
  t.after(() => fs.rmSync(cwd, { force: true, recursive: true }));
  for (const file of ['portal/m360/home.js', 'portal/m360/m360-production-nav.js', 'portal/app.js']) {
    fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
    fs.copyFileSync(path.join(repoRoot, file), path.join(cwd, file));
  }
  fs.appendFileSync(path.join(cwd, 'portal/m360/m360-production-nav.js'), '\nmntSupabase.auth.signOut();\n');
  const result = runSignOutStep(cwd);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /must leave sign-out to the portal route/);
});
