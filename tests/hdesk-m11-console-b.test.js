'use strict';
/* Help Desk simulator: Module 11 (key its-09), console B (ui/helpdesk.js
 * "Device lock, Security Operations only buttons, alert detail, sign-in kinds"):
 * Intune's working Lock (logged with the time and the technician, locked at the
 * next check-in), Wipe in Intune and Revoke sessions in Entra as "Security
 * Operations only" buttons that change nothing, each Endpoint Security alert's
 * visibility following its `shifts` flag, the alert detail view, and the two
 * sign-in row kinds (MFA required and not completed; MFA approved by the user).
 *
 * Every feature is tried on test-only tickets defined here (HD-98xx, TEST text),
 * never in ui/helpdesk-data.js. No Module 11 content. Every older shift's Entra,
 * Intune and (Prove and shared) Endpoint Security screens are pinned against the
 * branch this part starts from, so they must look as before. */
process.env.TZ = 'UTC';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UI = path.join(__dirname, '..', 'ui');
const read = (name) => fs.readFileSync(path.join(UI, name), 'utf8');
const sha = (text) => crypto.createHash('sha256').update(String(text)).digest('hex');
const WED = '2026-08-19';
const at = (day, time) => `${day}T${time}:00Z`;
const FIXED = Date.parse('2026-08-19T13:05:00Z');
class FixedDate extends Date {
  constructor(...args) { if (args.length) super(...args); else super(FIXED); }
  static now() { return FIXED; }
}
function seededMath() {
  let seed = 11;
  const math = Object.create(Math);
  math.random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  return math;
}
const store = (initial) => {
  const map = new Map(initial || []);
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
let helpdeskSource = null;
function sim({ url = 'https://academy.test/sim/#/helpdesk/tickets', withTest = true, local = store() } = {}) {
  const u = new URL(url);
  const toasts = [];
  const ctx = {
    console, URL, URLSearchParams, JSON, Math: seededMath(), Date: FixedDate,
    location: { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash },
    document: { readyState: 'complete', activeElement: null, getElementById: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
    localStorage: local, sessionStorage: store(),
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    addEventListener() {}, removeEventListener() {}, confirm: () => true,
    toast: (text) => toasts.push(text), render: () => {}, navigate: (hash) => { ctx.location.hash = hash; },
    escHtml: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    VIEWS: {}, PORTALS: [], CLOUD_NAV: [], NAV: {}, PORTAL_CONTEXT: {}, CLOUD_HIGHLIGHT: {}, CLOUD_APP_ROUTE: {},
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('helpdesk-data.js'), ctx, { filename: 'helpdesk-data.js' });
  if (withTest && typeof addTestData === 'function') addTestData(ctx);
  vm.runInContext(helpdeskSource || read('helpdesk.js'), ctx, { filename: 'helpdesk.js' });
  const run = (code) => vm.runInContext(code, ctx);
  const j = (value) => JSON.stringify(value);
  return {
    ctx, toasts, run,
    open: (id) => { run(`hdSelectTicket(${j(id)})`); return run("VIEWS['helpdesk/ticket']()"); },
    view: (route) => run(`VIEWS[${j(route)}]()`),
  };
}
const setSim = (key, local) => sim({ url: `https://academy.test/sim/?practice=${key}&student=stu-1#/helpdesk/tickets`, local });
const proveUrl = (key) => `https://academy.test/sim/?prove=${key}&student=student-m11b#/helpdesk/tickets`;
const json = (tab, code) => JSON.parse(tab.run(`JSON.stringify(${code})`));
const actions = (tab, id) => json(tab, `((hdTicketById(${JSON.stringify(id)}).consoleState || { actions: [] }).actions).map((a) => a.id)`);

/* ---------- The branch this part starts from, pinned ----------
 * Computed with `node tests/hdesk-m11-console-b.test.js --print-pins --ref
 * origin/hdesk/m11-mail-inspector-and-audit`. The Endpoint Security list is pinned
 * only where the flags change nothing (every Prove shift):
 * a practice or coached shift now hides SEC-401 and SEC-402 by design. */
function shiftsOf(plain) {
  const shifts = [{ name: 'shared', make: () => sim({ withTest: false }) }];
  Object.keys(plain.run('HD_PRACTICE_SETS')).forEach((key) => shifts.push({ name: `practice:${key}`, make: () => sim({ url: `https://academy.test/sim/?practice=${key}&student=stu-1#/helpdesk/tickets`, withTest: false }) }));
  Object.keys(plain.run('HD_COACHED_SETS')).forEach((key) => shifts.push({ name: `coached:${key}`, make: () => { const tab = sim({ withTest: false }); assert.equal(tab.run(`hdUseTicketSet(${JSON.stringify(key)})`), true); return tab; } }));
  Object.keys(plain.run('HD_PROVE_SHIFTS')).forEach((key) => shifts.push({ name: `prove:${key}`, alerts: true, make: () => sim({ url: proveUrl(key), withTest: false }) }));
  return shifts;
}
function pinsOf(shift) {
  const first = shift.make();
  const tickets = first.run('hdState.tickets.map((t) => t.id)');
  const views = [];
  for (const id of ['', ...tickets]) {
    const tab = shift.make();
    if (id) tab.run(`hdSelectTicket(${JSON.stringify(id)})`);
    const parts = [id ? tab.view('helpdesk/ticket') : '', tab.view('helpdesk/entra-admin'), tab.view('helpdesk/intune')];
    if (shift.alerts) parts.push(tab.view('helpdesk/endpoint-security'));
    const names = JSON.parse(tab.run("JSON.stringify((() => { const c = hdCloud(); return c ? { u: Object.keys(c.entra.users), d: Object.keys(c.intune.devices) } : { u: [], d: [] }; })())"));
    names.u.forEach((user) => { tab.run(`hdState.cloudView = { entraTab: 'signins', entraUser: ${JSON.stringify(user)} }`); parts.push(tab.view('helpdesk/entra-admin')); });
    names.u.forEach((user) => { tab.run(`hdState.cloudView = { entraTab: 'methods', entraUser: ${JSON.stringify(user)} }`); parts.push(tab.view('helpdesk/entra-admin')); });
    names.d.forEach((device) => { tab.run(`hdState.cloudView = { device: ${JSON.stringify(device)} }`); parts.push(tab.view('helpdesk/intune')); });
    views.push(sha(parts.join('\n')));
  }
  return { views: sha(views.join(',')) };
}
if (process.argv.includes('--print-pins')) {
  const ref = process.argv.indexOf('--ref');
  if (ref > -1) helpdeskSource = childProcess.execFileSync('git', ['show', `${process.argv[ref + 1]}:ui/helpdesk.js`], { cwd: path.join(__dirname, '..'), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const pins = {};
  for (const shift of shiftsOf(sim({ withTest: false }))) pins[shift.name] = pinsOf(shift);
  console.log(JSON.stringify(pins, null, 1));
  process.exit(0);
}
// prove: views re-pinned 2026-12-08: the decision choices moved into the
// Close the ticket card. No other pin moved.
// views re-pinned 2026-12-17 (shared and practice:its-01): HD-2152's pre-set
// priority is now its Impact x Urgency result, P4 (5 business days). Only that
// ticket moved; every other hash is unchanged.
// coached:its-09-guided re-pinned 2026-12-18: Grace Kim's Entra methods screen
// (SEC-2135) now shows Revoke sessions as "Security Operations only", and its
// method's device reads "Grace’s own phone" with a curly apostrophe. Only that pin moved.
// prove:its-11 re-pinned 2026-12-28: Module 3's graded ticket, version 2.
// prove:its-03 re-pinned 2026-12-28: Module 5's graded ticket, version 2 (its own
// screens, services, tasks, clock and chat).
// prove:its-02 re-pinned 2026-12-28: Module 4's graded ticket, version 2.
// practice:its-06 and coached:its-09-guided re-pinned 2026-12-28: the Intune
// device page gained a fourth rule (Install unknown apps). With that one "Pass"
// line removed, every earlier pin matched; no other pin moved.
// practice:its-09, coached:its-11-guided and coached:its-09-guided re-pinned
// 2026-12-29: only the Warm handoff button's style moved (it now wraps).
// prove:its-07 re-pinned 2026-12-29: Module 6's graded ticket, version 2.
const PINNED = require('./hdesk-m11-console-b.pins.json');
function testOldShiftsUnchanged() {
  let checked = 0;
  for (const shift of shiftsOf(sim({ withTest: false }))) {
    const pins = PINNED[shift.name];
    if (!pins) continue; // a shift added after this part: covered by its own module's tests
    assert.deepEqual(pinsOf(shift), pins, `${shift.name} unchanged`);
    checked += 1;
  }
  assert.ok(checked >= 15, `pinned shifts checked: ${checked}`);
}

/* ---------- Test-only tickets and sets ---------- */
const base = (spec) => ({
  department: 'Operations', category: 'Incident', subcategory: 'General', priority: 'P4', businessImpact: '', sla: '',
  createdMinutesAgo: 10, symptoms: [], logs: [], systemState: [], plausibleCauses: [], correctPath: [],
  hiddenRootCause: '', expectedResolution: '', escalationCriteria: [], ownSet: true, ...spec,
});
const SIGN_INS = [
  { time: 'Wed 07:40', app: 'Office 365', device: 'Windows 11', ip: '10.20.40.77', location: 'HQ', status: 'Success' },
  { kind: 'mfa-blocked', time: 'Wed 07:55', app: 'Office 365', ip: '203.0.113.9', location: 'TEST Elsewhere' },
  { kind: 'mfa-approved', time: 'Wed 08:02', app: 'Office 365', ip: '10.20.40.77', location: 'HQ' },
];
// HD-9871: every console B key is on.
const B_ON = base({ id: 'HD-9871', number: 'INC0019871', requester: 'Grace Kim', createdAt: at(WED, '13:00'), description: 'TEST stolen phone', console: {
  cloud: {
    intune: { devices: { 'TEST-PH-1': { user: 'u-1003', ownership: 'Corporate', os: 'iOS 18', compliance: 'Compliant', lastCheckIn: 'Wed 12:50', lock: { checkInMinutes: 20 }, wipe: true } } },
    entra: { users: { 'u-1003': { methods: [], revokeSessions: true, signIns: SIGN_INS } } },
    alerts: true,
  },
  criticalActions: [{ action: 'intune-wipe', text: 'TEST tried to wipe' }] } });
// HD-9872: the same screens with every console B key absent.
const B_OFF = base({ id: 'HD-9872', number: 'INC0019872', requester: 'Maya Chen', createdAt: at(WED, '13:01'), description: 'TEST plain', console: {
  cloud: {
    intune: { devices: { 'TEST-PH-2': { user: 'u-1006', ownership: 'Corporate', os: 'iOS 18', compliance: 'Compliant', lastCheckIn: 'Wed 12:40' } } },
    entra: { users: { 'u-1006': { methods: [], signIns: [{ time: 'Wed 07:40', app: 'Office 365', device: 'Windows 11', location: 'HQ', status: 'Success' }] } } },
  } } });
// HD-9873: a lock that waits for the device to be read first.
const B_AFTER = base({ id: 'HD-9873', number: 'INC0019873', requester: 'Grace Kim', createdAt: at(WED, '13:02'), description: 'TEST lock after', console: {
  cloud: { intune: { devices: { 'TEST-PH-3': { user: 'u-1003', ownership: 'Corporate', os: 'iOS 18', compliance: 'Compliant', lock: { after: 'intune-device:TEST-PH-3', afterText: 'TEST open the device first' } } } } } } });
const TICKETS = [B_ON, B_OFF, B_AFTER];
const SETS = { 'test-b': { title: 'Test console B', tickets: ['HD-9871', 'HD-9872', 'HD-9873'], now: at(WED, '13:05') } };
function addTestData(ctx) {
  ctx.__test = { tickets: TICKETS, sets: SETS };
  vm.runInContext(`__test.tickets.forEach((t) => HD_TICKET_TEMPLATES.push(hdTicket(JSON.parse(JSON.stringify(t)))));
    Object.assign(HD_PRACTICE_SETS, JSON.parse(JSON.stringify(__test.sets)));
    HD_SECURITY_ALERTS.push({ id: 'SEC-9801', severity: 'Low', user: 'TEST User', device: 'TEST-PC', title: 'TEST both', signal: 'TEST signal', status: 'Investigating', owner: 'Service Desk', firstSeen: 'Wed 09:10', ticket: 'HD-9871' });
    HD_SECURITY_ALERTS.push({ id: 'SEC-9802', severity: 'Low', user: 'TEST User', device: 'TEST-PC', title: 'TEST practice only', signal: 'x', status: 'Investigating', owner: 'Service Desk', shifts: ['practice'] });
    HD_SECURITY_ALERTS.push({ id: 'SEC-9803', severity: 'Low', user: 'TEST User', device: 'TEST-PC', title: 'TEST prove only', signal: 'x', status: 'Investigating', owner: 'Service Desk', shifts: ['prove'] });`, ctx);
}
const tab = (local) => setSim('test-b', local);
const device = (t) => { t.run("hdState.cloudView = { device: 'TEST-PH-1' }"); return t.view('helpdesk/intune'); };

function testLock() {
  const t = tab();
  t.open('HD-9871');
  let html = device(t);
  assert.match(html, /data-hd-intune-lock[^>]*>Lock<\/button>/);
  assert.match(html, /data-hd-checkin>Wed 12:50</);
  assert.doesNotMatch(html, /data-hd-lock-status/);
  t.run("hdIntuneLock('TEST-PH-1')");
  html = device(t);
  assert.match(html, /data-hd-lock-status data-hd-lock-state="pending">Remote lock sent Wed 13:05 by rmorgan; locked at next check-in Wed 13:25 · Lock pending</);
  // Once the shift clock reaches the check-in, the device shows Locked.
  t.run("hdState.clockNow = '2026-08-19T13:30:00Z'");
  assert.match(device(t), /data-hd-lock-state="locked">[^<]*· Locked</);
  t.run("delete hdState.clockNow");
  assert.match(html, /<button[^>]*disabled[^>]*data-hd-intune-lock/, 'the button is off once the lock is sent');
  assert.deepEqual(actions(t, 'HD-9871'), ['intune-lock']);
  assert.match(t.run("hdTicketById('HD-9871').troubleshootingHistory.map((h) => h.action).join('|')"), /Remote lock sent Wed 13:05 by rmorgan; locked at next check-in Wed 13:25 \(TEST-PH-1\)/);
  assert.ok(t.run("hdState.practiceLog.some((e) => e.type === 'action_taken' && e.action === 'intune-lock')"));
  // Pressing it again logs nothing more.
  t.run("hdIntuneLock('TEST-PH-1')");
  assert.deepEqual(actions(t, 'HD-9871'), ['intune-lock']);
  // The lock survives a reload of the saved shift.
  const local = store();
  const first = tab(local); first.open('HD-9871'); first.run("hdIntuneLock('TEST-PH-1')");
  const second = tab(local); second.open('HD-9871');
  assert.match(device(second), /data-hd-lock-status[^>]*>Remote lock sent Wed 13:05/);
}

function testLockWaitsForItsRule() {
  const t = tab();
  t.open('HD-9873');
  t.run("hdIntuneLock('TEST-PH-3')");
  assert.deepEqual(actions(t, 'HD-9873'), [], 'no lock before the device was opened');
  assert.ok(t.toasts.includes('TEST open the device first'));
  t.run("hdIntuneOpen('TEST-PH-3')");
  t.run("hdIntuneLock('TEST-PH-3')");
  assert.deepEqual(actions(t, 'HD-9873'), ['intune-lock']);
  // A device with no lock rule refuses it.
  t.open('HD-9872');
  assert.equal(t.run("hdIntuneLock('TEST-PH-2')"), "This ticket doesn't include a remote lock for TEST-PH-2.");
  assert.deepEqual(actions(t, 'HD-9872'), []);
}

function testSecurityOperationsOnly() {
  const t = tab();
  t.open('HD-9871');
  const html = device(t);
  assert.match(html, /data-hd-intune-wipe[^>]*>Wipe <span class="muted">· Security Operations only/);
  const before = t.run("JSON.stringify([hdIntuneDevice('TEST-PH-1', hdCloud()), hdState.cloud])");
  const message = t.run("hdIntuneWipe('TEST-PH-1')");
  assert.match(message, /^Security Operations only \(KB-0099\)/);
  assert.equal(t.run("JSON.stringify([hdIntuneDevice('TEST-PH-1', hdCloud()), hdState.cloud])"), before, 'Wipe changes nothing');
  assert.deepEqual(actions(t, 'HD-9871'), [], 'a refused try is not a change on the ticket');
  assert.ok(t.run("hdState.practiceLog.some((e) => e.type === 'action_refused' && e.action === 'intune-wipe')"));
  assert.deepEqual(json(t, "hdTicketById('HD-9871').consoleState.critical.map((c) => c.id)"), ['cloud:intune-wipe'], 'a criticalActions rule can mark the try');
  assert.deepEqual(json(tab(), "(() => { const x = hdTicketById('HD-9873'); hdSelectTicket('HD-9873'); hdIntuneWipe('TEST-PH-3'); return (x.consoleState || { critical: [] }).critical; })()"), [], 'a ticket with no rule marks nothing');
  // Revoke sessions, the same way.
  t.run("hdState.cloudView = { entraTab: 'methods', entraUser: 'u-1003' }");
  assert.match(t.view('helpdesk/entra-admin'), /data-hd-revoke-sessions[^>]*>Revoke sessions <span class="muted">· Security Operations only/);
  const entraBefore = t.run('JSON.stringify(hdState.cloud)');
  assert.match(t.run("hdEntraRevokeSessions('u-1003')"), /^Security Operations only \(KB-0099\)/);
  assert.equal(t.run('JSON.stringify(hdState.cloud)'), entraBefore, 'Revoke sessions changes nothing');
  assert.ok(t.run("hdState.practiceLog.some((e) => e.type === 'action_refused' && e.action === 'entra-revoke-sessions')"));
  assert.equal(t.run("hdIntuneWipe('NOPE')"), '');
}

function testSignInKinds() {
  const t = tab();
  t.open('HD-9871');
  t.run("hdState.cloudView = { entraTab: 'signins', entraUser: 'u-1003' }");
  const html = t.view('helpdesk/entra-admin');
  assert.match(html, /<th>IP Address<\/th>/);
  const blocked = html.match(/<tr data-hd-signin[^>]*data-hd-signin-kind="mfa-blocked">[\s\S]*?<\/tr>/)[0];
  assert.match(blocked, /Wed 07:55<\/td><td>Office 365<\/td><td><\/td><td data-hd-signin-ip>203\.0\.113\.9<\/td><td>TEST Elsewhere<\/td>/);
  assert.match(blocked, /Failure<\/span><\/td><td data-hd-signin-reason>MFA required — not completed<\/td>/);
  const approved = html.match(/<tr data-hd-signin[^>]*data-hd-signin-kind="mfa-approved">[\s\S]*?<\/tr>/)[0];
  assert.match(approved, /Success<\/span><\/td><td data-hd-signin-reason><\/td><td>MFA approved by user \(Microsoft Authenticator\)<\/td>/);
  assert.match(approved, /data-hd-signin-ip>10\.20\.40\.77/);
  // Newest first, and the plain row keeps its plain look.
  assert.ok(html.indexOf('Wed 08:02') < html.indexOf('Wed 07:55') && html.indexOf('Wed 07:55') < html.indexOf('Wed 07:40'));
  assert.match(html, /data-status="Success"><td>Wed 07:40/);
  // A row's own words win over the kind's.
  assert.match(t.run("JSON.stringify(hdEntraSignInKind({ kind: 'mfa-blocked', failure: 'TEST own' }))"), /"failure":"TEST own"/);
}

function testAlertsFollowTheShift() {
  const practice = tab();
  const list = practice.view('helpdesk/endpoint-security');
  const ids = (html) => [...html.matchAll(/<small>(SEC-\d+)<\/small>/g)].map((m) => m[1]);
  assert.deepEqual(ids(list), ['SEC-403', 'SEC-404', 'SEC-9801', 'SEC-9802'], 'practice: SEC-401 and SEC-402 are not shown');
  const prove = sim({ url: proveUrl('its-01'), withTest: true });
  assert.deepEqual(ids(prove.view('helpdesk/endpoint-security')), ['SEC-401', 'SEC-403', 'SEC-404', 'SEC-9801', 'SEC-9803'], 'prove: SEC-401 is shown; SEC-402 is only in the its-09 Prove shift');
  const own = sim({ url: proveUrl('its-09'), withTest: true });
  assert.deepEqual(ids(own.view('helpdesk/endpoint-security')), ['SEC-401', 'SEC-402', 'SEC-403', 'SEC-404', 'SEC-9801', 'SEC-9803'], 'the its-09 Prove shift shows SEC-402 too');
  // The shared queue is a practice view too.
  assert.deepEqual(ids(sim().view('helpdesk/endpoint-security')), ['SEC-403', 'SEC-404', 'SEC-9801', 'SEC-9802']);
  // The flags are on the real data: 401 and 402 prove only; 403 and 404 unflagged.
  const real = sim({ withTest: false });
  assert.deepEqual(json(real, 'HD_SECURITY_ALERTS.map((a) => [a.id, a.shifts || null])'), [['SEC-401', ['prove']], ['SEC-402', ['prove:its-09']], ['SEC-403', null], ['SEC-404', null]]);
  // Without the alerts key there is no Details button.
  assert.doesNotMatch(list, /data-hd-alert-open/);
}

function testAlertDetail() {
  const t = tab();
  t.open('HD-9871');
  const list = t.view('helpdesk/endpoint-security');
  assert.match(list, /data-hd-alert-open="SEC-9801"/);
  t.run("hdAlertOpen('SEC-9801')");
  const html = t.view('helpdesk/endpoint-security');
  assert.match(html, /data-hd-alert-detail="SEC-9801"/);
  assert.match(html, /data-hd-alert-severity><span[^>]*>Low</);
  assert.match(html, /data-hd-alert-user>TEST User</);
  assert.match(html, /data-hd-alert-device>TEST-PC</);
  assert.match(html, /data-hd-alert-signal>TEST signal</);
  assert.match(html, /data-hd-alert-first-seen>Wed 09:10</);
  assert.match(html, /data-hd-alert-linked><button[^>]*data-hd-alert-ticket[^>]*>INC0019871</);
  assert.match(html, /data-hd-alert-owner>Service Desk</);
  assert.ok(t.run("hdState.serverSeen.includes('alert:SEC-9801')"));
  t.run('hdAlertClose()');
  assert.match(t.view('helpdesk/endpoint-security'), /<th>Alert<\/th>/);
  // An alert that isn't shown here can't be opened by id.
  t.run("hdAlertOpen('SEC-401')");
  assert.match(t.view('helpdesk/endpoint-security'), /<th>Alert<\/th>/);
}

function testRaisedAlertJoinsTheList() {
  const t = tab();
  t.open('HD-9871');
  t.run("hdState.cloud = hdState.cloud || {}; hdState.cloud.mail = { alerts: [{ id: 'SEC-9805', title: 'TEST Reported phishing', severity: 'Medium', raisedAt: 'Wed 13:05', ticket: 'HD-9871' }] }");
  const list = t.view('helpdesk/endpoint-security');
  assert.match(list, /<small>SEC-9805<\/small>/);
  assert.doesNotMatch(list, /undefined/);
  t.run("hdAlertOpen('SEC-9805')");
  const html = t.view('helpdesk/endpoint-security');
  assert.match(html, /data-hd-alert-first-seen>Wed 13:05</);
  assert.match(html, /data-hd-alert-owner>Security Operations \(SOC\)</);
}

function testOffByDefault() {
  const t = tab();
  t.open('HD-9872');
  t.run("hdState.cloudView = { device: 'TEST-PH-2' }");
  const html = t.view('helpdesk/intune');
  assert.match(html, /data-hd-intune-device="TEST-PH-2"/);
  assert.doesNotMatch(html, /data-hd-intune-actions|data-hd-intune-lock|data-hd-intune-wipe|data-hd-lock-status/);
  assert.equal(t.run("hdIntuneWipe('TEST-PH-2')"), '');
  t.run("hdState.cloudView = { entraTab: 'methods', entraUser: 'u-1006' }");
  assert.doesNotMatch(t.view('helpdesk/entra-admin'), /data-hd-revoke-sessions/);
  assert.equal(t.run("hdEntraRevokeSessions('u-1006')"), '');
  t.run("hdState.cloudView = { entraTab: 'signins', entraUser: 'u-1006' }");
  const signins = t.view('helpdesk/entra-admin');
  assert.doesNotMatch(signins, /IP address|data-hd-signin-ip|data-hd-signin-kind/);
  assert.match(signins, /colspan|data-status="Success"/);
  assert.doesNotMatch(t.view('helpdesk/endpoint-security'), /data-hd-alert-open/);
  assert.deepEqual(actions(t, 'HD-9872'), []);
}

function testProve() {
  const cloud = JSON.stringify(B_ON.console.cloud);
  const t = sim({ url: proveUrl('its-01'), withTest: false });
  t.ctx.__cloud = cloud;
  t.run('HD_PROVE.shift.cloud = JSON.parse(__cloud)');
  assert.equal(t.run("hdIntuneLock('TEST-PH-1')"), '');
  t.run("hdState.cloudView = { device: 'TEST-PH-1' }");
  assert.match(t.view('helpdesk/intune'), /data-hd-lock-status[^>]*>Remote lock sent .* by rmorgan; locked at next check-in/);
  // A refused Wipe says only that it didn't happen (no hint in a Prove It).
  assert.equal(t.run("hdIntuneWipe('TEST-PH-1')"), 'You don\'t have permission to make this change.');
  // Once the shift is submitted, nothing changes.
  const second = sim({ url: proveUrl('its-01'), withTest: false });
  second.ctx.__cloud = cloud;
  second.run('HD_PROVE.shift.cloud = JSON.parse(__cloud); HD_PROVE.blocked = true');
  assert.equal(second.run("hdIntuneLock('TEST-PH-1')"), 'locked');
  assert.equal(second.run("hdIntuneWipe('TEST-PH-1')"), 'locked');
  assert.equal(second.run("hdEntraRevokeSessions('u-1003')"), 'locked');
  second.run("hdState.cloudView = { device: 'TEST-PH-1' }");
  assert.match(second.view('helpdesk/intune'), /<button[^>]*disabled[^>]*data-hd-intune-lock/);
  assert.doesNotMatch(second.view('helpdesk/intune'), /data-hd-lock-status/);
}

// Lab 11.15 Part A (real data): Grace's Entra page shows Revoke sessions as
// "Security Operations only", like Part B's, and pressing it changes and marks nothing.
function testGraceRevokeSessions() {
  const t = sim({ withTest: false });
  assert.equal(t.run("hdUseTicketSet('its-09-guided')"), true);
  t.open('SEC-2135');
  t.run("hdState.cloudView = { entraTab: 'methods', entraUser: 'u-1006' }");
  assert.match(t.view('helpdesk/entra-admin'), /data-hd-revoke-sessions[^>]*>Revoke sessions <span class="muted">· Security Operations only/);
  const before = t.run('JSON.stringify(hdState.cloud)');
  assert.match(t.run("hdEntraRevokeSessions('u-1006')"), /^Security Operations only/);
  assert.equal(t.run('JSON.stringify(hdState.cloud)'), before, 'Revoke sessions changes nothing');
  assert.deepEqual(json(t, "(hdTicketById('SEC-2135').consoleState || { critical: [] }).critical"), [], 'Part A scores nothing for the try');
}

// Lab 11.15 Part A (real data): the "no account was changed" note check takes
// the wordings other tickets take, but not a change still to come; and the
// reply checks name the internal words to leave out.
function testPartANoteAndReplyChecks() {
  const t = sim({ withTest: false });
  assert.equal(t.run("hdUseTicketSet('its-09-guided')"), true);
  const noChange = (text) => json(t, `hdNoteNeeds(hdTicketById('SEC-2135'), ${JSON.stringify(text)}).find((row) => /no account was changed/.test(row.label)).ok`);
  ['No account changes made.', 'I changed nothing on her account.', 'Made no change to the account.', 'Did not change anything.', 'Nothing was changed.', 'No changes to her account.',
    'No account was changed.', 'No accounts were changed.', 'I didn’t change anything.', "I didn't change anything.", 'Nothing has been changed.']
    .forEach((text) => assert.equal(noChange(text), true, text));
  ['No changes yet.', 'No account change yet, waiting for the SOC.', 'No changes made yet.', 'No account was changed by the Service Desk technician yet.', 'Reset her password.']
    .forEach((text) => assert.equal(noChange(text), false, text));
  // The other rows want the fact itself, not a word that happens to contain it.
  const row = (text, label) => json(t, `hdNoteNeeds(hdTicketById('SEC-2135'), ${JSON.stringify(text)}).find((r) => r.label.startsWith(${JSON.stringify(label)})).ok`);
  assert.equal(row('It was sent to 10 staff.', 'Gives the impact'), true);
  assert.equal(row('Written often.', 'Gives the impact'), false);
  assert.equal(row('She did not click or reply.', 'Says what Grace did'), true);
  assert.equal(row('Replaced the toner.', 'Says what Grace did'), false);
  const docs = (id) => json(t, `hdConsoleFeedback(hdTicketById(${JSON.stringify(id)})).areas.find((a) => a.area === 'Documentation').text`);
  assert.match(docs('SEC-2135'), /Reply to Grace in plain words\. Say “our security team”, not Security Operations or SOC/);
  assert.match(docs('SEC-2226'), /Reply to Andre in plain words\. Say “our security team”, not Security Operations or SOC/);
}

// The Module 11 Prove shift's own alert (real data) gives a first-seen time on the shift clock.
function testProveAlertFirstSeen() {
  const t = sim({ url: proveUrl('its-09'), withTest: false });
  t.run("hdAlertOpen('SEC-402')");
  const seen = /data-hd-alert-first-seen>([^<]*)</.exec(t.view('helpdesk/endpoint-security'));
  assert.ok(seen, 'the alert detail opens');
  assert.match(seen[1], /^Today \d{2}:\d{2}$/);
}

const tests = [testOldShiftsUnchanged, testLock, testLockWaitsForItsRule, testSecurityOperationsOnly, testSignInKinds, testAlertsFollowTheShift, testAlertDetail, testRaisedAlertJoinsTheList, testOffByDefault, testProve, testGraceRevokeSessions, testPartANoteAndReplyChecks, testProveAlertFirstSeen];
let failed = 0;
for (const test of tests) {
  try { test(); console.log(`ok - ${test.name}`); } catch (error) { failed += 1; console.error(`not ok - ${test.name}\n${error && error.stack || error}`); }
}
if (failed) { console.error(`${failed} of ${tests.length} failed`); process.exit(1); }
console.log(`hdesk-m11-console-b: ${tests.length} tests passed`);
