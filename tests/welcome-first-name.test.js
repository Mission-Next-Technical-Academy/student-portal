// Welcome greetings use the account's first name (dashboard heading and the first
// orientation card). No name keeps the old wording; the name is HTML-escaped.
// Synthetic data only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const PORTAL = path.join(__dirname, '..', 'portal');
const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
const heading = (html) => (html.match(/<h1[^>]*>(.*?)<\/h1>/) || [])[1];
const user = (extra) => ({ userId: 'u1', email: 'a@test.invalid', enrollments: [], ...extra });

// 1. The dashboard heading students see: viewPortalWithDiscovery from m360-entry.js (it replaces
// app.js's viewPortal at load). The test harness skips m360-entry.js, so load it here.
vm.runInContext('var MutationObserver = class { observe() {} disconnect() {} }; var requestAnimationFrame = () => 0;', ctx);
assert.equal(run('viewPortal.name'), 'viewPortal', 'app.js viewPortal before m360-entry.js loads');
vm.runInContext(fs.readFileSync(path.join(PORTAL, 'm360-entry.js'), 'utf8'), ctx, { filename: 'm360-entry.js' });
assert.equal(run('viewPortal.name'), 'viewPortalWithDiscovery', 'm360-entry.js replaces viewPortal');
ctx.u = user({ firstName: 'Ana' });
assert.equal(heading(run('viewPortal(u)')), 'Welcome back, Ana!');
ctx.u = user({ firstName: null });
assert.equal(heading(run('viewPortal(u)')), 'Welcome back!');
ctx.u = user({ firstName: '<img src=x onerror=1>&"\'' });
assert.equal(heading(run('viewPortal(u)')), 'Welcome back, &lt;img src=x onerror=1&gt;&amp;&quot;&#39;!');

// 2. orientation.js: first card eyebrow, captured from the card the tour mounts
function firstCard(u) {
  const cards = [];
  const el = () => new Proxy({ appendChild(c) { return c; } }, {
    get: (t, p) => (p in t ? t[p] : (p === 'classList' ? { add() {}, remove() {}, toggle() {}, contains() { return false; } } : (p === 'style' || p === 'dataset' ? {} : (...a) => el()))),
    set: (t, p, v) => { t[p] = v; if (p === 'innerHTML') cards.push(v); return true; },
  });
  const sandbox = {
    console, setTimeout, clearTimeout, URL, requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    window: { addEventListener() {}, removeEventListener() {}, innerWidth: 1280, innerHeight: 800 },
    document: { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: () => el(), body: el(), addEventListener() {}, removeEventListener() {} },
    location: { hash: '#/portal' },
  };
  sandbox.window.document = sandbox.document;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(PORTAL, 'orientation.js'), 'utf8') + '\n;this.AO = typeof AcademyOrientation !== "undefined" ? AcademyOrientation : null;', sandbox);
  const program = { slug: 'it-support', title: 'IT Support', moduleCount: 12, weeks: 12, modules: { m1: { number: 1, slug: 'module-1', title: 'M1' } } };
  sandbox.PROGRAMS = [program];
  sandbox.AO.onRouteRendered({ ...u, enrollments: [{ status: 'active', program, programSlug: 'it-support' }] }, '#/portal');
  return cards[0] || '';
}
const named = firstCard(user({ firstName: 'Ana<' }));
const unnamed = firstCard(user({ firstName: null }));
assert.match(named, /Welcome, Ana&lt;, to the<\/p>/);
assert.match(named, /Mission Next Technical Academy/);
assert.match(unnamed, />Welcome to the<\/p>/);
console.log('welcome-first-name: ok');
