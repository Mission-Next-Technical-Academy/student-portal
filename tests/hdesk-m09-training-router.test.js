'use strict';
// Help Desk Module 09 (key its-04) Lab 9.8 Part E: the Training Router
// (ui/helpdesk.js "Training Router", HD_ROUTER in ui/helpdesk-data.js), a
// practice small-office router with no ticket. Added 2026-12-28.
//
//   - Only a parts=2 launch runs it, on set its-04-guided-de, after today's 23
//     work steps. A plain launch is exactly the old lab.
//   - Every step passes only from the right settings, and each wrong choice
//     shows a hint that does not name the right one.
//   - Outside Check is worked out from the settings. No password is typed or
//     stored. Finishing all 16 steps sends work.parts ['E'].
//
// The simulator runs in a Node vm with a small fake DOM and ui/coach.js, as
// tests/hdesk-m09-guided-lab.test.js does. Synthetic data only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ROOT = path.join(__dirname, '..');
const UI = path.join(ROOT, 'ui');
const SCRIPTS = ['coach-data.js', 'helpdesk-data.js', 'helpdesk.js', 'coach.js', 'helpdesk-coaches.js'];
const SOURCES = SCRIPTS.map((name) => [name, fs.readFileSync(path.join(UI, name), 'utf8')]);
const SIM_URL = 'https://academy.test/sim/';
const STUDENT = 'student-m09r0001';
const ROUTE = 'helpdesk/training-router';
const url = ({ coach = 'hd-m04', restart = true, parts = true } = {}) => `${SIM_URL}?coach=${coach}${restart ? '&restart=1' : ''}&student=${STUDENT}${parts ? '&parts=2' : ''}#/helpdesk/tickets`;
const plain = (value) => JSON.parse(JSON.stringify(value));

const store = (initial) => {
  const map = new Map(initial || []);
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
function element(id) {
  const listeners = {};
  return {
    id, hidden: false, innerHTML: '', className: '', dataset: {}, value: '', checked: true, listeners,
    classList: { add() {}, remove() {}, contains: () => false, toggle() {} },
    addEventListener: (type, fn) => { listeners[type] = fn; }, querySelector: () => element(''), querySelectorAll: () => [], setAttribute() {}, focus() {},
  };
}

function sim(address, { local = store(), session = store(), opener = null } = {}) {
  const u = new URL(address);
  const location = { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash };
  const byId = new Map();
  const loaded = [];
  const body = element('body');
  body.appendChild = (el) => { if (el.id) byId.set(el.id, el); };
  const document = {
    readyState: 'loading', body, activeElement: null,
    addEventListener: (type, fn) => { if (type === 'DOMContentLoaded') loaded.push(fn); },
    getElementById: (id) => byId.get(id) || null, createElement: () => element(''),
    querySelector: () => null, querySelectorAll: () => [],
  };
  const ctx = {
    console, URL, URLSearchParams, JSON, Math, Date, location, document,
    history: { state: null, replaceState: (s, t, next) => { const n = new URL(next, u.origin); location.pathname = n.pathname; location.search = n.search; location.hash = n.hash; } },
    localStorage: local, sessionStorage: session,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    opener, closed: false, close() { ctx.closed = true; }, focus() {}, confirm: () => true,
    addEventListener() {}, removeEventListener() {},
    toast() {},
    render: () => { if (typeof ctx.coachAfterRender === 'function') ctx.coachAfterRender(); },
    escHtml: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    VIEWS: new Proxy({}, { get: (views, route) => views[route] || (() => '') }),
    PORTALS: [], CLOUD_NAV: [], NAV: {}, PORTAL_CONTEXT: {}, CLOUD_HIGHLIGHT: {}, CLOUD_APP_ROUTE: {},
  };
  ctx.window = ctx;
  ctx.navigate = (hash) => {
    if (typeof ctx.coachAllowsRoute === 'function' && !ctx.coachAllowsRoute(hash)) return;
    location.hash = hash; ctx.render();
  };
  vm.createContext(ctx);
  for (const [name, source] of SOURCES) vm.runInContext(source, ctx, { filename: name });
  ctx.render();
  loaded.forEach((fn) => fn());
  const run = (code) => vm.runInContext(code, ctx);
  const j = (value) => JSON.stringify(value);
  const input = (id, value) => { const el = element(id); el.value = value; byId.set(id, el); };
  const click = (action) => byId.get('coach-panel').listeners.click({ target: { closest: () => ({ dataset: { coach: action } }) } });
  const tab = {
    run, input, local, session,
    view: () => run(`VIEWS[${j(ROUTE)}]()`),
    coach: () => run("MODULE_COACHES.find((c) => c.id === 'hd-m04')"),
    coachStep: () => (JSON.parse(session.getItem('mnt.coach.state') || 'null') || {}).step,
    settings: () => plain(run('hdState.trainRouter.settings')),
    done: () => plain(run('(hdState.trainRouter && hdState.trainRouter.done) || []')),
    parts: () => plain(run('hdState.labParts || []')),
    inMenu: () => run("NAV.helpdesk.some((item) => item.route === '#/helpdesk/training-router')"),
    set: (key, value) => run(`hdRouterSet(${j(key)}, ${j(value)})`),
    name: (key, value) => { input(`hd-router-${key}`, value); run(`hdRouterName(${j(key)})`); },
    join: (value) => { input('hd-router-join', value); run('hdRouterJoin()'); },
    addRule: (port, to) => { input('hd-router-port', String(port)); input('hd-router-to', to); run('hdRouterAddRule()'); },
    block: (ip) => { input('hd-router-block', ip); run('hdRouterBlock()'); },
    outside: () => { run('hdRouterOutsideCheck()'); return /data-hd-router-outside><strong>Outside Check:<\/strong> ([^<]*)</.exec(tab.view())[1]; },
    check: () => { run('hdRouterCheck()'); return run('hdState.trainRouter.message'); },
    finish: () => click('finish'),
  };
  return tab;
}

const closePartC = (tab) => tab.run("hdTicketById('SR-2222').request.state = 'Closed Complete'");

function startRouter(options) {
  const tab = sim(url(), options);
  closePartC(tab);
  tab.run('hdRouterStart()');
  return tab;
}

/* One row per step: the wrong choices with the hint each shows, then the right
 * one. The hints are what a student reads; none may name the right choice. */
const STEPS = [
  ['E1', [[() => {}, 'Nothing has been checked from outside yet.']], (t) => t.outside()],
  ['E2', [
    [() => {}, 'Nothing is chosen on the floor plan yet.'],
    [(t) => t.set('place', 'counter'), 'Who can reach the reset button there?'],
    [(t) => t.set('place', 'floor'), 'What stands between that spot and the rest of the office?'],
  ], (t) => t.set('place', 'cabinet')],
  ['E3', [
    [() => {}, 'Both are still what every router of this model ships with.'],
    [(t) => t.name('user', 'desk-admin'), 'One of the two is still what the factory set.'],
    [(t) => { t.name('user', 'Admin'); t.set('password', true); }, 'One of the two is still what the factory set.'],
  ], (t) => t.name('user', 'desk-admin')],
  ['E4', [
    [() => {}, 'Is the router running the newest firmware there is?'],
    [(t) => t.set('firmware', '3.2.1'), 'Who will install the next fix?'],
  ], (t) => t.set('auto', true)],
  ['E5', [
    [() => {}, 'Who can still reach the sign-in page from outside?'],
    [(t) => t.set('remote', false), 'Can someone on the network still read what you type on that page?'],
    [(t) => t.set('http', false), 'How would your sign-in travel to that page?'],
    [(t) => t.set('https', true), 'Could someone on the Wi-Fi still open that page?'],
  ], (t) => t.set('wiredOnly', true)],
  ['E6', [
    [() => {}, 'What does this name tell a stranger?'],
    [(t) => t.name('ssid', 'bluebird-desk'), 'Compare the name with the step, letter for letter.'],
  ], (t) => t.name('ssid', 'Bluebird-Desk')],
  ['E7', [
    [() => {}, 'Which old lock does ‘mixed’ keep?'],
    [(t) => t.set('security', 'open'), 'Who can join a network with no lock?'],
    [(t) => t.set('security', 'wpa2'), 'Is there a newer lock on the list?'],
    [(t) => t.set('security', 'wpa3'), 'Can a button or a short PIN still let a device in?'],
  ], (t) => t.set('wps', false)],
  ['E8', [
    [() => {}, 'Where would a visitor connect right now?'],
    [(t) => { t.set('guest', true); t.name('guestName', 'Guests'); }, 'Compare the guest network’s name with the step, letter for letter.'],
    [(t) => t.name('guestName', 'Bluebird-Guest'), 'Who can join the guest network right now?'],
    [(t) => t.set('guestPassword', true), 'What can a visitor’s phone still reach?'],
  ], (t) => t.set('guestIsolated', true)],
  ['E9', [
    [() => {}, 'Does the name still show in the test laptop’s list?'],
    [(t) => t.set('broadcast', false), 'Is the test laptop back on the desk network?'],
    [(t) => t.join('Bluebird'), 'Is the test laptop back on the desk network?'],
  ], (t) => t.join('Bluebird-Desk')],
  ['E10', [
    [() => {}, 'Which device here has no reason to go online?'],
    [(t) => t.block('192.168.8.20'), 'A device with work to do online is cut off.'],
  ], (t) => { t.run("hdRouterList('ipBlock', '192.168.8.20', false)"); t.block('192.168.8.60'); }],
  ['E11', [
    [() => {}, 'One of the kinds the step asks for still gets through.'],
    [(t) => t.run("hdRouterList('content', 'all', true)"), 'The desk can’t work. Pick kinds, not everything.'],
    [(t) => { t.run("hdRouterList('content', 'all', false)"); t.run("hdRouterList('content', 'business', true)"); }, 'The desk can’t work. Pick kinds, not everything.'],
  ], (t) => { t.run("hdRouterList('content', 'business', false)"); ['malware', 'gambling', 'adult'].forEach((id) => t.run(`hdRouterList('content', '${id}', true)`)); }],
  ['E12', [[() => {}, 'Can an app still open a door by itself?']], (t) => t.set('upnp', false)],
  ['E13', [
    [() => {}, 'What does an attacker see on that port?'],
    [(t) => { t.run('hdRouterDeleteRule(3389)'); t.addRule(3389, '192.168.8.20'); }, 'What does an attacker see on that port?'],
    [(t) => t.run('hdRouterDeleteRule(3389)'), 'Customers still need one page from outside. Where does its door lead?'],
    [(t) => { t.addRule(443, '192.168.8.40'); t.addRule(8080, '192.168.8.70'); }, 'Does every rule in the list still have a job?'],
  ], (t) => t.run('hdRouterDeleteRule(8080)')],
  ['E14', [
    [() => {}, 'If someone breaks into the kiosk where it sits now, what can they reach?'],
    [(t) => t.set('dmz', 'laptop'), 'Which device do strangers visit? Think about what sits beside the one you moved.'],
    [(t) => t.set('dmz', 'kiosk'), 'The kiosk moved. Where does the door lead now?'],
  ], (t) => t.addRule(443, '192.168.9.40')],
  ['E15', [
    [() => {}, 'Is a service nobody uses still listening?'],
    [(t) => { t.set('telnet', false); t.set('ftp', false); }, 'Is a spare wall socket still live?'],
    [(t) => { [0, 2, 3].forEach((at) => t.run(`hdRouterSocket(${at}, false)`)); }, 'Something that is plugged in just lost its wire.'],
  ], (t) => t.run('hdRouterSocket(0, true)')],
  ['E16', [
    [() => {}, 'What does a stranger see now? Look before you call it done.'],
    [(t) => t.outside(), 'If this router were reset today, how would you get these settings back?'],
  ], (t) => t.run('hdRouterBackup()')],
];
const hints = () => STEPS.flatMap(([, wrong]) => wrong.map(([, hint]) => hint));

// Passes every step before `stop`.
function passUpTo(tab, stop) {
  for (const [id, wrong, right] of STEPS) {
    if (id === stop) return;
    wrong.forEach(([choose]) => choose(tab));
    right(tab);
    tab.check();
    assert.ok(tab.done().includes(id), `${id} passes: ${tab.run('hdState.trainRouter.message')}`);
  }
}

function testPartsLaunchAddsPartE() {
  const tab = sim(url());
  assert.equal(tab.run('hdState.ticketSet'), 'its-04-guided-de');
  assert.deepEqual(plain(tab.run('hdState.tickets.map((t) => t.id)')).sort(), ['HD-2212', 'HD-2213', 'HD-2360', 'SR-2222']);
  const before = sim(url({ parts: false }));
  const old = before.coach().steps;
  const steps = tab.coach().steps;
  assert.equal(old.length, 24);
  assert.equal(steps.length, 56, 'the 23 work steps, D1 to D16, E1 to E16, then Finish');
  assert.deepEqual(plain(steps.slice(0, 23).map((s) => s.title)), plain(old.slice(0, 23).map((s) => s.title)));
  assert.equal(steps[23].title, 'Part D: Triage Calista’s Request');
  assert.equal(steps[39].title, 'Part E: Read the Status Page');
  assert.ok(steps[55].finish, 'Finish is still last');
  assert.ok(tab.coach().allow.includes(`#/${ROUTE}`));
  assert.ok(tab.run("hdKbArticles().some((a) => a.id === 'KB-0171')"), 'the setup sheet is in the knowledge base');
  assert.equal(tab.inMenu(), false, 'not in the menu before Part C is done');
  assert.match(tab.view(), /The router opens from Part E/, 'a typed address does not open it early');
  assert.doesNotMatch(tab.view(), /Start the Practice Router/);
  assert.equal(tab.run('hdState.trainRouter'), undefined, 'and makes no router state');
  closePartC(tab);
  assert.match(tab.view(), /This is a practice router\. On tickets, routers, switches, access points and firewalls belong to Network Operations, and a customer’s home router belongs to the customer\./);
  assert.match(tab.view(), /Start the Practice Router/);
}

function testPlainLaunchIsUnchanged() {
  const tab = sim(url({ parts: false }));
  assert.equal(tab.run('hdState.ticketSet'), 'its-04-guided');
  assert.ok(!tab.coach().allow.includes(`#/${ROUTE}`));
  assert.ok(!tab.run("hdKbArticles().some((a) => a.id === 'KB-0171')"));
  assert.match(tab.view(), /The router opens from Part E of the Module 9 Guided Lab\./);
  assert.equal(tab.inMenu(), false);
  assert.equal(tab.run('hdState.trainRouter'), undefined, 'the card makes no router state');
  tab.run('hdRouterStart()');
  assert.equal(tab.run('hdState.trainRouter'), undefined);
}

function testEveryStepPassesOnlyFromTheRightState() {
  const tab = startRouter();
  for (const [id, wrong, right] of STEPS) {
    assert.match(tab.view(), new RegExp(`data-hd-router-step="${id}"`), `${id} is on screen`);
    for (const [choose, hint] of wrong) {
      choose(tab);
      assert.equal(tab.check(), hint, `${id}: ${hint}`);
      assert.ok(!tab.done().includes(id), `${id} is not passed by a wrong choice`);
    }
    right(tab);
    assert.match(tab.check(), new RegExp(`^${id} done\\.`), `${id} passes`);
  }
  assert.equal(tab.done().length, 16);
  assert.deepEqual(tab.parts(), ['E']);
  const view = tab.view();
  assert.match(view, /Part E Finished/);
  assert.equal((view.match(/<li>✓ /g) || []).length, 14, 'all 14 topics ticked');
}

function testHintsNeverNameTheRightAnswer() {
  const answers = /cabinet|wpa3|bluebird|3\.2\.1|strong|443|192\.168|https|remote management|wps|broadcast|upnp|report printer|gambling|malware|adult|kiosk in|dmz|telnet|ftp|socket [1-4]|backup/i;
  hints().forEach((hint) => assert.doesNotMatch(hint, answers, hint));
}

function testOutsideCheck() {
  const tab = startRouter();
  assert.equal(tab.outside(), 'Four doors open: 80 (sign-in page), 23 (Telnet), 21 (FTP), 3389 (forwarded).');
  passUpTo(tab, 'E6');
  assert.equal(tab.outside(), 'Three doors open: 23 (Telnet), 21 (FTP), 3389 (forwarded).');
  const thirteen = startRouter();
  passUpTo(thirteen, 'E14');
  assert.equal(thirteen.outside(), 'Three doors open: 23 (Telnet), 21 (FTP), 443 (forwarded).');
  thirteen.set('dmz', 'kiosk');
  assert.equal(thirteen.outside(), 'Two doors open: 23 (Telnet), 21 (FTP).', 'the old address answers nothing');
  const moved = startRouter();
  passUpTo(moved);
  moved.set('dmz', '');
  assert.equal(moved.outside(), 'No doors open.', 'the screened subnet address answers nothing once the kiosk leaves');
  const all = startRouter();
  passUpTo(all);
  assert.equal(all.outside(), 'One door open: 443 (forwarded).');
}

function testAChangeClearsTheCheckAndUndoingAStepBlocksTheFinish() {
  const tab = startRouter();
  passUpTo(tab, 'E16');
  tab.outside(); tab.run('hdRouterBackup()');
  tab.set('upnp', true);
  assert.equal(tab.run('hdState.trainRouter.outside'), false);
  assert.equal(tab.run('hdState.trainRouter.backup'), false);
  tab.outside(); tab.run('hdRouterBackup()');
  assert.equal(tab.check(), 'Step E12 no longer holds. Open it and check again.');
  assert.deepEqual(tab.parts(), []);
  // Open E12 again, fail it, fix it, pass it: the lab can then finish.
  tab.run("hdRouterOpen('E12')");
  assert.equal(tab.check(), 'Can an app still open a door by itself?');
  assert.ok(!tab.done().includes('E12'), 'a failed recheck removes the tick');
  tab.set('upnp', false);
  assert.match(tab.check(), /^E12 done\./);
  tab.outside(); tab.run('hdRouterBackup()');
  assert.match(tab.check(), /^E16 done\./);
  assert.deepEqual(tab.parts(), ['E']);
}

function testFactoryResetStartsOverAndKeepsAFinishedPart() {
  const tab = startRouter();
  passUpTo(tab);
  tab.run('hdRouterFactoryReset()');
  assert.deepEqual(plain(tab.run('hdRouterState().settings')), plain(tab.run('HD_ROUTER.factory')));
  assert.deepEqual(tab.done(), []);
  assert.deepEqual(tab.parts(), ['E']);
  assert.match(tab.view(), /data-hd-router-step="E1"/);
}

function testNoPasswordIsTypedOrStored() {
  const tab = startRouter();
  passUpTo(tab, 'E9');
  assert.equal(typeof tab.settings().password, 'boolean');
  assert.equal(typeof tab.settings().guestPassword, 'boolean');
  ['status', 'floor', 'account', 'firmware', 'access', 'wifi', 'guest', 'ip', 'content', 'upnp', 'forward', 'dmz', 'services', 'backup'].forEach((page) => {
    tab.run(`hdRouterPage('${page}')`);
    const view = tab.view();
    assert.match(view, new RegExp(`data-hd-router="${page}"`));
    assert.doesNotMatch(view, /type="password"/);
  });
  tab.run("hdRouterPage('account')");
  assert.match(tab.view(), /•{12} \(strong\)/);
}

function testTypedNamesAreEscaped() {
  const tab = startRouter();
  tab.name('ssid', '<img src=x>');
  tab.run("hdRouterPage('wifi')");
  assert.doesNotMatch(tab.view(), /<img/);
}

function testReloadKeepsTheRouterAndTheMenu() {
  const tab = startRouter();
  passUpTo(tab, 'E8');
  assert.equal(tab.inMenu(), true);
  const again = sim(url({ restart: false }), { local: tab.local, session: tab.session });
  assert.deepEqual(again.settings(), tab.settings());
  assert.deepEqual(again.done(), ['E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7']);
  assert.equal(again.inMenu(), true);
}

// A lab saved before Part E came in keeps its place: in Part B it stays on
// that step, and a finished one lands on E1.
function testSavedLabKeepsItsPlace() {
  for (const [saved, title] of [[14, null], [23, 'Part D: Triage Calista’s Request']]) {
    const old = sim(url({ parts: false }));
    old.local.setItem('mnt.coach.resume', JSON.stringify({ id: 'hd-m04', step: saved, student: STUDENT }));
    const tab = sim(url(), { local: old.local });
    assert.equal(tab.run('hdState.ticketSet'), 'its-04-guided-de', 'the saved shift moves to the new set');
    assert.equal(tab.coachStep(), saved);
    assert.equal(tab.coach().steps[saved].title, title || old.coach().steps[saved].title);
  }
}

function testAnotherLabDropsTheRouter() {
  const tab = startRouter();
  passUpTo(tab, 'E3');
  const other = sim(url({ coach: 'hd-m01' }), { local: tab.local });
  assert.equal(other.run('hdState.trainRouter'), undefined);
  assert.equal(other.inMenu(), false);
}

function testFinishSendsThePart() {
  const sent = [];
  const opener = { closed: false, focus() {}, postMessage: (data) => sent.push(plain(data)) };
  const tab = startRouter({ opener });
  passUpTo(tab);
  tab.session.setItem('mnt.coach.state', JSON.stringify({ id: 'hd-m04', step: 55, student: STUDENT }));
  const last = sim(url({ restart: false }), { local: tab.local, session: tab.session, opener });
  last.finish();
  const message = sent.find((m) => m.type === 'mnt-coach-complete');
  assert.ok(message, 'Finish sends the work');
  assert.deepEqual(message.work.parts, ['E']);
  assert.deepEqual(message.work.tickets.map((t) => t.id).sort(), ['HD-2212', 'HD-2213', 'HD-2360', 'SR-2222']);
  assert.deepEqual(plain(vm.runInContext('itsCleanCoachWork', loadPortal())(message.work).parts), ['E'], 'the course page keeps it');
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin', 'ci-check.sh'), 'utf8'), /node tests\/hdesk-m09-training-router\.test\.js/);
}

const tests = [testPartsLaunchAddsPartE, testPlainLaunchIsUnchanged, testEveryStepPassesOnlyFromTheRightState, testHintsNeverNameTheRightAnswer, testOutsideCheck,
  testAChangeClearsTheCheckAndUndoingAStepBlocksTheFinish, testFactoryResetStartsOverAndKeepsAFinishedPart, testNoPasswordIsTypedOrStored, testTypedNamesAreEscaped,
  testReloadKeepsTheRouterAndTheMenu, testSavedLabKeepsItsPlace, testAnotherLabDropsTheRouter, testFinishSendsThePart, testCiRunsThisFile];
let failed = 0;
for (const test of tests) {
  try { test(); console.log(`ok   ${test.name}`); } catch (error) { failed += 1; console.error(`FAIL ${test.name}\n${error.stack}`); }
}
if (failed) { console.error(`${failed} of ${tests.length} failed`); process.exit(1); }
console.log(`hdesk-m09-training-router: all ${tests.length} passed`);
