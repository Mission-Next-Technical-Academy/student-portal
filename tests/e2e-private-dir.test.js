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

// 2. git ignores everything in it (the answers must never be committed).
const ignored = execFileSync('git', ['check-ignore', '-v', '.e2e-private/answers/hdesk-m01.json'], { cwd: ROOT, encoding: 'utf8' });
assert.match(ignored, /\.gitignore:\d+:\.e2e-private\//);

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

console.log('e2e private answers folder: main checkout, git-ignored, clear errors, override: passed');
