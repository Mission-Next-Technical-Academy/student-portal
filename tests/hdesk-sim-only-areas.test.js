'use strict';
// A Help Desk student's simulator tab shows only the Help Desk areas (2026-12-20).
//   - helpDeskOnly: true for a Help Desk launch (?coach=hd-..., ?practice=, ?prove=),
//     false for a SOC launch or a tab with no launch parameters.
//   - render() sends a Help Desk tab that lands on another workload back to Help Desk,
//     and marks the page body.hd-only; the CSS hides the other areas under that class.
//   - The global search lists only Help Desk pages for such a tab.
//   - The avatar follows the Module Home's rule: first letter of the first and last name,
//     a user icon when the portal sends no name, never the fixed "ME".
//   - Every route a Help Desk file names is inside the Help Desk workload, so hiding the
//     other areas cannot cut a lab off from a page it needs.
// Synthetic data only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UI = path.join(__dirname, '..', 'ui');
const read = (name) => fs.readFileSync(path.join(UI, name), 'utf8');
const app = read('app.js');
const css = read('styles.css');
const hd = read('helpdesk.js');
const slice = (source, re, label) => { const m = source.match(re); assert.ok(m, `${label} found`); return m[0]; };

// ---- helpDeskOnly
const detectorSource = slice(app, /function helpDeskOnly\(\) \{[\s\S]*?\n\}/, 'helpDeskOnly');
const detector = (search) => { const ctx = { location: { search } }; vm.createContext(ctx); vm.runInContext(detectorSource, ctx); return vm.runInContext('helpDeskOnly()', ctx); };
for (const search of ['?coach=hd-m10&restart=1&student=s1', '?coach=hd-m02-server', '?practice=its-04&student=s1', '?prove=its-02&student=s1', '?restart=1&coach=hd-m11']) {
  assert.equal(detector(search), true, `${search} is a Help Desk launch`);
}
for (const search of ['', '?coach=m01', '?coach=soc-m04', '?case=NST-2407', '?student=s1', '?mycoach=hd-m01', undefined]) {
  assert.equal(detector(search), false, `${String(search)} keeps the full simulator`);
}

// ---- render(): the page marker and the way back to Help Desk
assert.match(app, /if \(hdOnly && wl !== 'helpdesk'\) \{ location\.replace\('#\/helpdesk\/dashboard'\); return; \}/, 'another workload goes back to Help Desk');
assert.match(app, /\(hdOnly \? ' hd-only' : ''\)/, 'the body is marked hd-only');

// ---- CSS: the other areas are hidden under body.hd-only, and only there
for (const id of ['#pane-azure', '#portal-tabs', '#btn-waffle', '#btn-copilot']) {
  assert.ok(css.includes(`body.hd-only ${id}`), `${id} is hidden for a Help Desk tab`);
}
assert.match(css, /body\.hd-only #pane-azure,[^{]*\{\s*display: none !important;\s*\}/);
assert.match(css, /body\.hd-only \.avatar \{ font-size: 12px; \}/, 'initials are not under 12 px');

// ---- global search
const indexSource = slice(app, /function buildSearchIndex\(\) \{[\s\S]*?\n\}\nlet SEARCH_INDEX/, 'buildSearchIndex').replace(/\nlet SEARCH_INDEX$/, '');
const searchFor = (hdOnly) => {
  const ctx = {
    helpDeskOnly: () => hdOnly,
    NAV: { defender: [{ route: '#/defender/home', label: 'Home' }], helpdesk: [{ route: '#/helpdesk/tickets', label: 'Ticket Queue' }, { section: 'People' }, { route: '#/helpdesk/directory', label: 'User Directory' }] },
    PORTALS: [{ id: 'defender', name: 'XDR Security', initial: 'XDR' }, { id: 'helpdesk', name: 'IT Service Desk', initial: 'IT' }],
  };
  vm.createContext(ctx);
  vm.runInContext(indexSource, ctx);
  return vm.runInContext('buildSearchIndex()', ctx).map((item) => item.workload);
};
assert.deepEqual([...new Set(searchFor(true))], ['helpdesk'], 'a Help Desk tab searches only Help Desk');
assert.deepEqual([...new Set(searchFor(false))].sort(), ['defender', 'helpdesk'], 'a SOC tab searches everything, as before');

// ---- avatar
const nameBlock = hd.slice(hd.indexOf("/* ------------------------------------------------------------------ student's name on screen"));
const avatarSource = slice(nameBlock, /const HD_AVATAR_ICON[\s\S]*?function hdNameAsk/, 'avatar block').replace(/function hdNameAsk$/, '');
const avatar = { textContent: 'ME', innerHTML: '', title: 'Me' };
const sandbox = { document: { querySelector: (sel) => (sel === '#topbar .avatar' ? avatar : null) } };
vm.createContext(sandbox);
const helpers = nameBlock.slice(0, nameBlock.indexOf('function hdNameSwap')).replace(/^const /gm, 'var ');
vm.runInContext(`${helpers}\n${avatarSource.replace(/^const /gm, 'var ')}\nthis.api = { hdAvatarInitials, hdAvatarShow };`, sandbox);
const { hdAvatarInitials, hdAvatarShow } = sandbox.api;
assert.equal(hdAvatarInitials('Ana', 'Lee'), 'AL');
assert.equal(hdAvatarInitials('ana', 'lee'), 'AL', 'upper case');
assert.equal(hdAvatarInitials('Ana', ''), 'A', 'first name only');
assert.equal(hdAvatarInitials('Mary Jane', 'van der Berg'), 'MB', 'first letter of the first and the last word');
assert.equal(hdAvatarInitials('', 'Lee'), '', 'no first name: no initials');
assert.equal(hdAvatarInitials(null, undefined), '');
assert.equal(hdAvatarInitials(42, {}), '');
hdAvatarShow('Ana', 'Lee');
assert.equal(avatar.textContent, 'AL');
assert.equal(avatar.title, 'Ana Lee');
hdAvatarShow('', '');
assert.match(avatar.innerHTML, /^<svg /, 'no name: the user icon');
assert.equal(avatar.title, 'Student');
assert.ok(!/>ME</.test(avatar.innerHTML), 'never ME');
assert.match(hd, /const hdAvatarOn = \(\) => typeof helpDeskOnly === 'function' && helpDeskOnly\(\);/, 'Help Desk tabs only');
assert.match(hd, /if \(hdAvatarOn\(\)\) hdAvatarShow\('', ''\);/, 'the icon shows before the portal answers');

// ---- every route a Help Desk file names is inside the Help Desk workload
for (const file of ['helpdesk.js', 'helpdesk-coaches.js', 'helpdesk-data.js']) {
  const outside = [...read(file).matchAll(/#\/([a-z0-9-]+)\//g)].map((m) => m[1]).filter((wl) => wl !== 'helpdesk' && wl !== 'program');
  assert.deepEqual([...new Set(outside)], [], `${file} names no other workload`);
}

console.log('hdesk-sim-only-areas: ok');
