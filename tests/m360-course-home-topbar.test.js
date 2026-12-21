// M360 Course Home (portal/m360/) uses the Academy top bar and shows students no developer text (2026-12-20).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const page = read('portal/m360/index.html');
const script = read('portal/m360/home.js');
const css = read('portal/m360/home.css');

// The same bar as academyTopbar() in app.js: logo, name over ID, initials menu, Sign Out.
['class="hdv2-topbar"', 'class="hdv2-home"', 'class="hdv2-account-who"', 'class="hdv2-account-button"', 'class="hdv2-avatar"',
  'href="../it-support-learn-engine.css', 'href="../vendor/remixicon.css'].forEach((text) => assert.ok(page.includes(text), `the page has ${text}`));
assert.match(script, /link\.className = 'hdv2-signout';/, 'Sign Out uses the bar\'s button style');
assert.match(script, /link\.addEventListener\('click', signOutFromM360\);/, 'Sign Out still closes the site session first');
assert.match(script, /menuLink\('m360AdminReviewLink', 'review\.html'/, 'admins still get M360 Administration, in the menu');

// No developer text or status pill for students.
assert.ok(!page.includes('preview-pill'), 'no "authenticated" pill');
assert.ok(!page.includes('Navigation contract'), 'no navigation-contract developer note');
assert.ok(!script.includes('durable M360 data store'), 'no data-store developer note');
assert.ok(!script.includes('· authenticated'), 'no "authenticated" pill text');

// The hero heading's highlighted words are not Signal Orange text; orange stays only as the underline accent.
const span = /\.home-hero-copy h1 span\{([^}]*)\}/.exec(css);
assert.ok(span, 'the heading highlight rule exists');
assert.doesNotMatch(span[1], /(^|;)color:var\(--mn-signal-orange\)/, 'the highlight text is not orange');
assert.match(span[1], /text-decoration-color:var\(--mn-signal-orange\)/, 'orange stays as the underline accent');

console.log('m360-course-home-topbar: ok');
