// Help Desk simulator work and signing out (2027-01-01).
//
// Contracts:
//   1. itsUnsubmittedSimulatorWork() lists this student's unsent simulator
//      drafts, and nothing submitted, saved, already gone or someone else's.
//   2. The Sign Out button asks only when such work could not be saved to the
//      account (saving is covered in signout-simulator-drafts.test.js). A
//      failed check signs out. The idle timer never asks.
//   3. Simulator activity restarts the idle timer and updates the server's
//      last_seen_at; an overdue timer checks the last activity first.
//   4. The simulator writes its activity time, at most once a minute.
//   5. A simulator tab left open stops saving once the course page's sign-out
//      deletes its saved work (2027-01-02).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
const flush = () => new Promise((resolve) => setImmediate(resolve));

// Browser-like Storage, as in tests/test-account-reset.test.js.
function freshStore() {
  return run(`localStorage = Object.create({
    getItem(k) { return Object.prototype.hasOwnProperty.call(this, k) ? this[k] : null; },
    setItem(k, v) { this[k] = String(v); },
    removeItem(k) { delete this[k]; },
  })`);
}

run(`globalThis.requestAnimationFrame = () => 0;
  globalThis.__user = { userId: 'u-1', trackCode: 'HDESK', username: '9900000022-HDESK', email: 'test@x.local' };
  currentUser = async () => __user;`);
const me = run('LabRuntime.anonymousStudentId(__user)');
const other = run(`LabRuntime.anonymousStudentId({ email: 'other@x.local' })`);
const work = (entries) => {
  const store = freshStore();
  Object.entries(entries).forEach(([key, value]) => store.setItem(key, typeof value === 'string' ? value : JSON.stringify(value)));
  return [...run('itsUnsubmittedSimulatorWork(__user)')];
};
const SIM = 'defender-lab.helpdesk';
const edited = { prove: { editedAt: '2027-01-01T10:00:00Z' } };

async function main() {
  // 1. What counts. its-10 is Module 2: the label uses the display number.
  assert.deepEqual(work({}), []);
  assert.deepEqual(work({ [`${SIM}.prove.v1.its-10.${me}`]: edited }), ['Module 2 Prove It']);
  assert.deepEqual(work({ [`${SIM}.practice.v1.its-11.${me}`]: { tickets: [] } }), ['Module 3 Practice Tickets']);
  assert.deepEqual(work({ [`${SIM}.vm.v1.its-02.${me}`]: {}, [`${SIM}.vm.v1.its-02.${me}.unsynced`]: '2027-01-01T10:00:00Z' }), ['Module 4 Virtual Machine Lab']);
  assert.deepEqual(work({ 'mnt.coach.resume': { id: 'hd-m01', step: 3, student: me }, [`${SIM}.state.v1`]: {} }), ['Guided Lab']);
  assert.deepEqual(work({ 'mnt.coach.resume': { id: 'hd-m01', step: 3, student: '' }, [`${SIM}.state.v1`]: {} }), ['Guided Lab']);
  assert.deepEqual(work({ [`${SIM}.prove.v1.its-10.${me}`]: edited, [`${SIM}.practice.v1.its-01.${me}`]: {} }), ['Module 1 Practice Tickets', 'Module 2 Prove It'], 'course order');
  // What doesn't.
  assert.deepEqual(work({ [`${SIM}.prove.v1.its-10.${me}`]: { prove: { waiting: true } } }), [], 'submitted');
  assert.deepEqual(work({ [`${SIM}.practice.v1.its-11.${me}`]: { practiceSaved: true } }), [], 'completion saved');
  assert.deepEqual(work({ [`${SIM}.vm.v1.its-02.${me}`]: {} }), [], 'VMs saved to the account');
  assert.deepEqual(work({ [`${SIM}.prove.v1.its-10.${other}`]: edited }), [], 'another student');
  assert.deepEqual(work({ 'mnt.coach.resume': { id: 'hd-m01', step: 3, student: other }, [`${SIM}.state.v1`]: {} }), [], 'another student\'s lab');
  assert.deepEqual(work({ 'mnt.coach.resume': { id: 'hd-m01', step: 3, student: me } }), [], 'the record outlived its work');
  assert.deepEqual(work({ [`${SIM}.state.v1`]: {} }), [], 'a finished guided lab');
  assert.deepEqual(work({ [`${SIM}.prove.v1.its-10.${me}`]: '{broken' }), [], 'unreadable draft');

  // 2. The button asks only when there is something to lose.
  run(`globalThis.__realSignOut = signOut; globalThis.__outs = []; globalThis.__asked = [];
    signOut = async (reason) => { __outs.push(reason); };
    globalThis.__realWarning = openSignOutWarning; openSignOutWarning = (drafts) => { __asked.push([...drafts]); };`);
  const counts = () => run('[__outs.length, __asked.length].join()');
  work({});
  await run('requestSignOut()');
  assert.equal(counts(), '1,0', 'no drafts: signs out at once');
  work({ [`${SIM}.prove.v1.its-10.${me}`]: edited });
  await run('requestSignOut()');
  assert.equal(counts(), '2,0', 'a draft that saved: signs out without asking');
  work({ [`${SIM}.prove.v1.its-10.${me}`]: edited });
  run(`__user.remoteCaseState = {}; supabaseResponder = () => ({ data: null, error: { message: 'expected in this test' } });
    globalThis.__realError = console.error; console.error = () => {};`);
  await run('requestSignOut()');
  run('console.error = __realError; supabaseResponder = () => ({ data: null, error: null });');
  assert.equal(counts(), '2,1', 'a draft that did not save: asks and does not sign out');
  assert.deepEqual(run('__asked[0].join()'), 'Module 2 Prove It');
  run(`globalThis.__check = itsSimulatorDrafts; itsSimulatorDrafts = () => { throw new Error('expected in this test'); };
    globalThis.__error = console.error; console.error = () => {};`);
  await run('requestSignOut()');
  assert.equal(counts(), '3,1', 'a failed check never blocks signing out');
  run('console.error = __error; itsSimulatorDrafts = __check; openSignOutWarning = __realWarning;');

  // 3. The idle timer, with a fake clock and captured timers and listeners.
  run(`globalThis.__now = 1e12; Date.now = () => __now;
    globalThis.__timers = new Map(); globalThis.__timerId = 0;
    setTimeout = (fn, ms) => { __timers.set(++__timerId, { fn, ms }); return __timerId; };
    clearTimeout = (id) => { __timers.delete(id); };
    globalThis.__storage = []; window.addEventListener = (type, fn) => { if (type === 'storage') __storage.push(fn); };
    globalThis.__beats = 0; maybeSendHeartbeat = () => { __beats += 1; };
    __outs = []; wireIdleSignOut();`);
  const HOUR = 60 * 60 * 1000;
  const timer = () => run('__timers.get(_idleTimer)');
  const fire = async () => { timer().fn(); await flush(); await flush(); };
  const store = freshStore();
  assert.equal(timer().ms, HOUR);

  let before = run('_idleTimer');
  run(`__storage.forEach((fn) => fn({ key: 'defender-lab.activity', newValue: '5' }))`);
  assert.notEqual(run('_idleTimer'), before, 'simulator activity restarts the timer');
  assert.equal(run('__beats'), 2, 'and tells the server');
  before = run('_idleTimer');
  run(`__storage.forEach((fn) => { fn({ key: 'defender-lab.activity', newValue: null }); fn({ key: 'other', newValue: '5' }); })`);
  assert.equal(run('_idleTimer'), before, 'clearing the key, or another key, is not activity');

  store.setItem('defender-lab.activity', String(1e12 - 10 * 60 * 1000));
  store.setItem(`${SIM}.prove.v1.its-10.${me}`, JSON.stringify(edited));
  await fire();
  assert.equal(run('__outs.length'), 0, 'an overdue timer does not sign out a student active 10 minutes ago');
  assert.equal(timer().ms, HOUR - 10 * 60 * 1000, 'it waits for the rest of the hour');
  for (const [at, why] of [[1e12 - HOUR, 'an hour idle'], [1e12 + HOUR, 'a time in the future'], ['junk', 'an unreadable time']]) {
    run('__outs = []; __asked = [];');
    store.setItem('defender-lab.activity', String(at));
    await fire();
    assert.equal(run('__outs.join()'), 'idle_timeout', `${why}: signs out`);
    assert.equal(run('__asked.length'), 0, 'without asking');
  }

  // 4. The simulator's side, run from its own source.
  const source = fs.readFileSync(path.join(__dirname, '..', 'ui', 'helpdesk.js'), 'utf8');
  const sim = { listeners: {}, writes: [], now: 1e12 };
  const simGlobals = { hdSignedOut: false };
  vm.runInNewContext(source.slice(source.indexOf('const HD_ACTIVITY_MS'), source.indexOf('/* ---', source.indexOf('const HD_ACTIVITY_MS'))), {
    Date: { now: () => sim.now }, Math, String, ...simGlobals,
    localStorage: { setItem: (key, value) => sim.writes.push([key, value]) },
    document: { addEventListener: (type, fn) => { sim.listeners[type] = fn; } },
  });
  assert.deepEqual(Object.keys(sim.listeners), ['mousemove', 'mousedown', 'keydown', 'wheel', 'touchstart'], 'never scroll: code scrolls too');
  sim.listeners.keydown();
  sim.now += 59000; sim.listeners.wheel();
  assert.deepEqual(sim.writes, [[run('SIMULATOR_ACTIVITY_KEY'), String(1e12)]], 'once a minute, under the key the portal reads');
  sim.now += 1000; sim.listeners.mousemove();
  assert.equal(sim.writes.length, 2);

  // 5. The whole simulator, as a Prove It tab of this student.
  const ui = (file) => fs.readFileSync(path.join(__dirname, '..', 'ui', file), 'utf8');
  const map = new Map();
  const shown = [];
  let storage = [];
  const tabMemory = new Map();
  const openTab = (search, helpDesk = true) => {
  storage = [];
  const tab = {
    console, URL, URLSearchParams, JSON, Math, Date,
    location: { protocol: 'https:', hostname: 'academy.test', origin: 'https://academy.test', pathname: '/sim/', search, hash: '#/helpdesk/tickets' },
    document: { readyState: 'complete', activeElement: null, body: { appendChild: (el) => shown.push(el) }, createElement: () => ({ style: {}, setAttribute() {} }),
      getElementById: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
    localStorage: { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) },
    sessionStorage: { getItem: (k) => (tabMemory.has(k) ? tabMemory.get(k) : null), setItem: (k, v) => tabMemory.set(k, String(v)), removeItem: (k) => tabMemory.delete(k) },
    helpDeskOnly: () => helpDesk,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    addEventListener: (type, fn) => { if (type === 'storage') storage.push(fn); }, removeEventListener() {}, confirm: () => true,
    toast() {}, render() {}, navigate() {}, escHtml: (text) => String(text),
    VIEWS: {}, PORTALS: [], CLOUD_NAV: [], NAV: {}, PORTAL_CONTEXT: {}, CLOUD_HIGHLIGHT: {}, CLOUD_APP_ROUTE: {},
  };
  tab.window = tab;
  vm.createContext(tab);
  vm.runInContext(ui('helpdesk-data.js'), tab);
  vm.runInContext(source, tab);
  return (code) => vm.runInContext(code, tab);
  };
  let inTab = openTab(`?prove=its-10&student=${me}`);
  const proveKey = `${SIM}.prove.v1.its-10.${me}`;
  const send = (event) => storage.forEach((fn) => fn(event));
  assert.equal(inTab('hdStateKey()'), proveKey);
  inTab('hdState.probe = 1; hdSave(); hdActivityMark();');
  assert.equal(JSON.parse(map.get(proveKey)).probe, 1, 'signed in: the draft saves');
  assert.ok(map.has('defender-lab.activity'), 'and so does the activity time');
  // Not a sign-out: another key deleted, another student's draft deleted, this draft rewritten.
  send({ key: 'other', newValue: null });
  send({ key: `${SIM}.prove.v1.its-10.${other}`, newValue: null });
  send({ key: proveKey, newValue: '{}' });
  inTab('hdState.probe = 2; hdSave();');
  assert.equal(JSON.parse(map.get(proveKey)).probe, 2, 'still saving');
  assert.equal(shown.length, 0);
  // The course page's sign-out purge.
  map.clear();
  send({ key: proveKey, newValue: null });
  send({ key: 'defender-lab.activity', newValue: null });
  inTab('hdState.probe = 3; hdSave(); hdActivityAt = 0; hdActivityMark();');
  assert.equal(map.size, 0, 'signed out: nothing is written back');
  assert.equal(shown.length, 1, 'and the student is told once');
  assert.match(shown[0].textContent, /no longer saves your work/);
  // A reload of that tab (no student= in the address) stays stopped.
  inTab = openTab('?prove=its-10');
  assert.equal(inTab('hdSignedOut'), true);
  assert.equal(map.size, 0, 'a reloaded tab writes no fresh draft');
  assert.equal(shown.length, 2, 'and shows the notice again');
  // A SOC tab loads this file too: it never stops.
  tabMemory.clear();
  inTab = openTab('', false);
  send({ key: 'defender-lab.activity', newValue: null });
  assert.equal(inTab('hdSignedOut'), false);
  // A new launch from the course page saves again.
  tabMemory.set('defender-lab.helpdesk.signed-out', '1');
  inTab = openTab(`?prove=its-10&student=${me}`);
  assert.equal(inTab('hdSignedOut'), false);
  assert.ok(map.has(proveKey), 'a new launch saves');
  // The activity time alone, or a cleared storage, stops a tab too.
  for (const event of [{ key: 'defender-lab.activity', newValue: null }, { key: null, newValue: null }]) {
    inTab('hdSignedOut = false;');
    send(event);
    assert.equal(inTab('hdSignedOut'), true);
  }

  console.log('signout-simulator-work: all checks passed');
}

main().catch((err) => { console.error(err); process.exit(1); });
