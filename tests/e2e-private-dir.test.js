// E2E private answers folder (tests/e2e/helpers/private.js), added 2026-12-02:
// it is the main checkout's .e2e-private/, git ignores it, and a missing or badly named
// answers file fails with a clear message. Runs offline; no browser, no staging.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
delete process.env.E2E_PRIVATE_DIR;
const priv = require('./e2e/helpers/private');

// 1. The default folder is .e2e-private/ in the main checkout.
assert.equal(priv.mainCheckoutRoot(ROOT), priv.mainCheckoutRoot(path.join(ROOT, 'tests')));
assert.equal(path.basename(priv.PRIVATE_DIR), '.e2e-private');
assert.equal(priv.ANSWERS_DIR, path.join(priv.PRIVATE_DIR, 'answers'));

// 2. git ignores the folder the helper really uses (the answers must never be committed),
//    asked from the main checkout that holds it, not from this worktree.
const answersFile = path.join(priv.ANSWERS_DIR, 'hdesk-m01.json');
const ignored = execFileSync('git', ['check-ignore', '-v', '--no-index', answersFile],
  { cwd: priv.mainCheckoutRoot(ROOT), encoding: 'utf8' });
assert.match(ignored, /\.e2e-private\//);

// 3. Bad names and missing files fail clearly.
assert.throws(() => priv.loadAnswers('../secrets'), /lowercase words joined by hyphens/);
assert.throws(() => priv.loadAnswers('hdesk-m99-does-not-exist'), /Missing private answers file .*never be committed/);

// 4. E2E_PRIVATE_DIR overrides the folder, and a present file loads.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-private-'));
fs.mkdirSync(path.join(tmp, 'answers'));
fs.writeFileSync(path.join(tmp, 'answers', 'hdesk-m01.json'), '{"ok":true}');
const out = execFileSync(process.execPath, ['-e',
  "const p=require('./tests/e2e/helpers/private');process.stdout.write(JSON.stringify([p.PRIVATE_DIR,p.loadAnswers('hdesk-m01')]))"],
  { cwd: ROOT, encoding: 'utf8', env: { ...process.env, E2E_PRIVATE_DIR: tmp } });
const [dir, data] = JSON.parse(out);
assert.equal(dir, path.resolve(tmp));
assert.deepEqual(data, { ok: true });
fs.rmSync(tmp, { recursive: true, force: true });

// 5. A file git does NOT ignore is refused (a checkout without the .e2e-private/ rule).
const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-unignored-'));
execFileSync('git', ['init', '-q'], { cwd: repo });
fs.mkdirSync(path.join(repo, '.e2e-private', 'answers'), { recursive: true });
fs.writeFileSync(path.join(repo, '.e2e-private', 'answers', 'hdesk-m01.json'), '{"ok":true}');
const refused = require('node:child_process').spawnSync(process.execPath, ['-e',
  "require('./tests/e2e/helpers/private').loadAnswers('hdesk-m01')"],
  { cwd: ROOT, encoding: 'utf8', env: { ...process.env, E2E_PRIVATE_DIR: path.join(repo, '.e2e-private') } });
assert.notEqual(refused.status, 0);
assert.match(refused.stderr, /git does not ignore it here/);
// ...and the same file is accepted once .git/info/exclude names the folder.
fs.appendFileSync(path.join(repo, '.git', 'info', 'exclude'), '/.e2e-private/\n');
const accepted = require('node:child_process').spawnSync(process.execPath, ['-e',
  "process.stdout.write(JSON.stringify(require('./tests/e2e/helpers/private').loadAnswers('hdesk-m01')))"],
  { cwd: ROOT, encoding: 'utf8', env: { ...process.env, E2E_PRIVATE_DIR: path.join(repo, '.e2e-private') } });
assert.equal(accepted.status, 0, accepted.stderr);
assert.deepEqual(JSON.parse(accepted.stdout), { ok: true });
fs.rmSync(repo, { recursive: true, force: true });

console.log('e2e private answers folder: main checkout, git-ignored, clear errors, override, refuses un-ignored files: passed');
