'use strict';
// The deploy writes the ?v= tags (bin/stamp-asset-tags.py); source pages say ?v=auto.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const SCRIPT = path.join(ROOT, 'bin', 'stamp-asset-tags.py');
const sites = [];

function site(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stamp-tags-'));
  sites.push(dir);
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return dir;
}
const read = (dir, name) => fs.readFileSync(path.join(dir, name), 'utf8');
const stamp = (dir) => spawnSync('python3', [SCRIPT, dir], { encoding: 'utf8' });
const hash = (text) => crypto.createHash('sha256').update(text).digest('hex').slice(0, 10);
// Every local .js and .css reference on a page that carries a ?v= tag.
const tags = (html) => Object.fromEntries(
  [...html.matchAll(/(?:src|href)="([^"?#:]+\.(?:js|css))\?v=([^"]*)"/g)].map((m) => [m[1], m[2]]));

// Only the changed file's tag changes.
const sample = {
  'index.html': [
    '<link rel="icon" href="assets/icon.png?v=20260918" />',
    '<link rel="stylesheet" href="theme.css?v=auto" />',
    '<script src="https://example.com/lib.js?v=3"></script>',
    '<script src="release.js?v=1.59001"></script>',
    '<script src="app.js?v=auto"></script>',
    '<script src="admin-sheets/a.js?v=auto"></script>',
  ].join('\n'),
  'sim/index.html': '<script src="app.js?v=auto"></script>\n',
  'theme.css': 'body{}',
  'release.js': '// release',
  'app.js': '// portal app',
  'admin-sheets/a.js': '// sheet',
  'sim/app.js': '// simulator app',
};
const good = site(sample);
let run = stamp(good);
assert.equal(run.status, 0, run.stderr);
const first = { portal: tags(read(good, 'index.html')), sim: tags(read(good, 'sim/index.html')) };
assert.deepEqual(first.portal, {
  'theme.css': hash('body{}'), 'release.js': '1.59001',
  'app.js': hash('// portal app'), 'admin-sheets/a.js': hash('// sheet'),
});
assert.deepEqual(first.sim, { 'app.js': hash('// simulator app') }, 'a sim tag hashes the file in sim/');
assert.match(read(good, 'index.html'), /icon\.png\?v=20260918[\s\S]*example\.com\/lib\.js\?v=3/);
fs.writeFileSync(path.join(good, 'app.js'), '// portal app, changed');
run = stamp(good);
assert.equal(run.status, 0, run.stderr);
assert.deepEqual(tags(read(good, 'index.html')), { ...first.portal, 'app.js': hash('// portal app, changed') });
assert.deepEqual(tags(read(good, 'sim/index.html')), first.sim);

// The deploy's own check in pages.yml, run as written: stamped passes, unstamped fails.
const check = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'pages.yml'), 'utf8')
  .match(/^ +unstamped="\$\([\s\S]*?^ +fi$/m)[0].replaceAll('_site/', './');
const verify = (dir) => spawnSync('bash', ['-euo', 'pipefail', '-c', check], { cwd: dir, encoding: 'utf8' });
assert.equal(verify(good).status, 0, verify(good).stdout);
const unstamped = verify(site(sample));
assert.equal(unstamped.status, 1);
assert.match(unstamped.stdout, /theme\.css\?v=auto, app\.js\?v=auto/);
assert.doesNotMatch(unstamped.stdout, /release\.js|example\.com/);

// A missing tagged file fails, is named, and leaves every page as it was.
const missing = site({ ...sample, 'sim/index.html': '<script src="gone.js?v=auto"></script>\n' });
run = stamp(missing);
assert.notEqual(run.status, 0);
assert.match(run.stderr, /does not exist: gone\.js/);
assert.equal(read(missing, 'index.html'), sample['index.html']);

// A ?v=auto the script could not stamp (here: single quotes) fails.
const leftover = site({ ...sample, 'sim/index.html': "<script src='app.js?v=auto'></script>\n" });
run = stamp(leftover);
assert.notEqual(run.status, 0);
assert.match(run.stderr, /still has \?v=auto: app\.js/);

for (const dir of sites) fs.rmSync(dir, { recursive: true, force: true });

// Source pages: no hand-written tags, and every tagged file exists.
function checkSource(name, html, dir) {
  // The script stamps only double-quoted src/href tags, and fails the deploy on any other ?v=auto.
  const mentions = (html.match(/[^\s"'=]+\.(?:js|css)\?v=/g) || []).filter((m) => !m.includes(':'));
  const stampable = html.match(/(?:src|href)="[^"?#:]+\.(?:js|css)\?v=[^"]*"/g) || [];
  assert.equal(stampable.length, mentions.length,
    `${name}: write every .js and .css ?v= as src="file?v=auto" or href="file?v=auto", not in a comment or single quotes.`);
  for (const [ref, tag] of Object.entries(tags(html))) {
    if (dir) assert.ok(fs.existsSync(path.join(dir, ref)), `${name} tags a missing file: ${ref}`);
    if (ref === 'release.js') continue;
    assert.equal(tag, 'auto', `${name}: ${ref}?v=${tag}. Use ?v=auto. The deploy writes the real tag.`);
  }
}
assert.throws(() => checkSource('sample', '<script src="app.js?v=20261227-fix"></script>'),
  /Use \?v=auto\. The deploy writes the real tag\./);
assert.throws(() => checkSource('sample', "<script src='app.js?v=auto'></script>"), /not in a comment or single quotes/);
assert.throws(() => checkSource('sample', '<!-- app.js?v=auto -->'), /not in a comment or single quotes/);
for (const folder of ['portal', 'ui']) {
  const dir = path.join(ROOT, folder);
  const html = read(dir, 'index.html');
  assert.ok(Object.keys(tags(html)).length > 5, `${folder}/index.html still tags its files`);
  checkSource(`${folder}/index.html`, html, dir);
}

console.log('stamp-asset-tags: ok');
