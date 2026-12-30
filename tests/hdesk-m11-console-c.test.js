'use strict';
/* Help Desk simulator: Module 11 (key its-09), console C (ui/helpdesk.js
 * "Major incident"): on a parent ticket, Propose major incident (state and
 * history line), Call the Service Desk lead (logged, scripted acknowledgement),
 * Add to parent, children that take the parent's priority, an additional
 * comment that copies to every open child as "Update from parent", Resolve
 * parent (the children close with the parent's resolution), Raise problem, a
 * read-only Monitoring panel, and Advance 30 minutes (coached sets only).
 *
 * Every feature is tried on test-only tickets defined here (HD-98xx, TEST text),
 * never in ui/helpdesk-data.js. No Module 11 content. Every older shift's ticket
 * pages are pinned against the branch this part starts from, so they must look
 * as before, and Module 2's linking and resolving behave as they did. */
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
const proveUrl = (key) => `https://academy.test/sim/?prove=${key}&student=student-m11c#/helpdesk/tickets`;
const json = (tab, code) => JSON.parse(tab.run(`JSON.stringify(${code})`));

/* ---------- The branch this part starts from, pinned ----------
 * Computed with `node tests/hdesk-m11-console-c.test.js --print-pins --ref
 * origin/hdesk/m11-device-lock-and-alerts`. Every ticket page of every older
 * shift (shared, practice, coached and Prove), plus its queue page. */
function shiftsOf(plain) {
  const shifts = [{ name: 'shared', make: () => sim({ withTest: false }) }];
  Object.keys(plain.run('HD_PRACTICE_SETS')).forEach((key) => shifts.push({ name: `practice:${key}`, make: () => sim({ url: `https://academy.test/sim/?practice=${key}&student=stu-1#/helpdesk/tickets`, withTest: false }) }));
  Object.keys(plain.run('HD_COACHED_SETS')).forEach((key) => shifts.push({ name: `coached:${key}`, make: () => { const tab = sim({ withTest: false }); assert.equal(tab.run(`hdUseTicketSet(${JSON.stringify(key)})`), true); return tab; } }));
  Object.keys(plain.run('HD_PROVE_SHIFTS')).forEach((key) => shifts.push({ name: `prove:${key}`, make: () => sim({ url: proveUrl(key), withTest: false }) }));
  return shifts;
}
function pinsOf(shift) {
  const first = shift.make();
  const tickets = first.run('hdState.tickets.map((t) => t.id)');
  const views = [];
  for (const id of ['', ...tickets]) {
    const tab = shift.make();
    if (id) tab.run(`hdSelectTicket(${JSON.stringify(id)})`);
    views.push(sha([id ? tab.view('helpdesk/ticket') : '', tab.view('helpdesk/tickets')].join('\n')));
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
// views re-pinned 2026-12-17 (shared and practice:its-01): HD-2152's pre-set
// priority is now its Impact x Urgency result, P4 (5 business days). Only that
// ticket moved; every other hash is unchanged.
// prove:its-11 re-pinned 2026-12-28: Module 3's graded ticket, version 2.
// practice:its-10 re-pinned 2026-12-28: its intro text now says 4 more tickets
// arrive on Next day. No other line on its first-day screens changed.
// prove:its-03 re-pinned 2026-12-28: Module 5's graded ticket, version 2 (its own
// screens, services, tasks, clock and chat).
// prove:its-02 re-pinned 2026-12-28: Module 4's graded ticket, version 2.
// practice:its-10 re-pinned again 2026-12-28: only its intro title changed, to
// "Lab 2.10 · Practice It".
// practice:its-09, coached:its-11-guided and coached:its-09-guided re-pinned
// 2026-12-29: only the Warm handoff button's style moved (it now wraps).
// prove:its-07 re-pinned 2026-12-29: Module 6's graded ticket, version 2.
const PINNED = require('./hdesk-m11-console-c.pins.json');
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
const MAJOR = {
  lead: { name: 'TEST Lead', ack: 'TEST acknowledged. You run the tickets.' },
  childPriority: true,
  monitoring: {
    devices: [
      { id: 'TEST-SW', status: 'Unreachable', since: 'Wed 12:57', note: 'TEST no power', then: [{ at: at(WED, '13:35'), status: 'Up', since: 'Wed 13:32', note: 'TEST power back' }] },
      { id: 'TEST-UPS', status: 'On battery', since: 'Wed 12:31', note: 'TEST output off' },
    ],
    alerts: [
      { source: 'Facilities', text: 'TEST breaker tripped', time: 'Wed 12:31' },
      { source: 'Facilities', text: 'TEST breaker reset', time: 'Wed 13:32', from: at(WED, '13:32') },
    ],
  },
};
const CODE = { required: true };
// HD-9881: the parent, every console C key on.
const PARENT = base({ id: 'HD-9881', number: 'INC0019881', requester: 'Celia Test', createdAt: at(WED, '13:00'), description: 'TEST floor offline', console: {
  matrix: {}, comments: true, resolutionCode: CODE, link: true, majorIncident: MAJOR } });
// HD-9882, HD-9883: matching tickets. HD-9882 has a reply that waits for the clock.
const CHILD_A = base({ id: 'HD-9882', number: 'INC0019882', requester: 'Hana Test', createdAt: at(WED, '13:01'), description: 'TEST no network A', console: {
  matrix: {}, comments: true, link: true, arrivals: [{ id: 'back', from: 'Hana Test', text: 'TEST it is back', when: { clock: at(WED, '13:35') } }] } });
const CHILD_B = base({ id: 'HD-9883', number: 'INC0019883', requester: 'Sam Test', createdAt: at(WED, '13:02'), description: 'TEST no network B', console: { matrix: {}, comments: true } });
// HD-9884: not a match; left alone.
const OTHER = base({ id: 'HD-9884', number: 'INC0019884', requester: 'Leah Test', createdAt: at(WED, '13:03'), description: 'TEST password reset', console: { matrix: {}, comments: true } });
// HD-9885: an older-style parent: link and comments on, no majorIncident key.
const OLD_PARENT = base({ id: 'HD-9885', number: 'INC0019885', requester: 'Old Test', createdAt: at(WED, '13:04'), description: 'TEST old parent', console: {
  matrix: {}, comments: true, resolutionCode: CODE, link: true } });
const OLD_CHILD = base({ id: 'HD-9886', number: 'INC0019886', requester: 'Old Child', createdAt: at(WED, '13:04'), description: 'TEST old child', console: { matrix: {}, comments: true, link: true } });
const TICKETS = [PARENT, CHILD_A, CHILD_B, OTHER, OLD_PARENT, OLD_CHILD];
const IDS = TICKETS.map((t) => t.id);
const SETS = { 'test-c': { title: 'Test console C', tickets: IDS, now: at(WED, '13:05'), advance: { minutes: 30, max: 2 } } };
function addTestData(ctx) {
  ctx.__test = { tickets: TICKETS, sets: SETS };
  vm.runInContext(`__test.tickets.forEach((t) => HD_TICKET_TEMPLATES.push(hdTicket(JSON.parse(JSON.stringify(t)))));
    Object.assign(HD_PRACTICE_SETS, JSON.parse(JSON.stringify(__test.sets)));
    Object.assign(HD_COACHED_SETS, JSON.parse(JSON.stringify(__test.sets)));`, ctx);
}
const practice = (local) => sim({ url: 'https://academy.test/sim/?practice=test-c&student=stu-1#/helpdesk/tickets', local });
const coached = () => { const t = sim(); assert.equal(t.run("hdUseTicketSet('test-c')"), true); return t; };
const history = (t, id) => t.run(`hdTicketById(${JSON.stringify(id)}).troubleshootingHistory.map((h) => h.action).join('|')`);
const priority = (t, id) => t.run(`hdTicketById(${JSON.stringify(id)}).priority`);
const status = (t, id) => t.run(`hdTicketById(${JSON.stringify(id)}).status`);
const event = (t, type) => t.run(`hdState.practiceLog.some((e) => e.type === ${JSON.stringify(type)})`);
const take = (t, id) => t.run(`hdMatrixTransition(${JSON.stringify(id)}, 'In Progress')`);
const resolveWith = (t, id, notes) => { t.run(`hdSetResolutionCode(${JSON.stringify(id)}, 'Solution provided'); hdKeepDraft(${JSON.stringify(id)}, 'resolution', ${JSON.stringify(notes)}); hdMatrixTransition(${JSON.stringify(id)}, 'Resolved')`); };

function testProposeAndCallLead() {
  const t = practice();
  let html = t.open('HD-9881');
  assert.match(html, /data-hd-major="none"/);
  assert.match(html, /Propose Major Incident<\/button>/);
  assert.doesNotMatch(html, /Major incident: Proposed/);
  t.run("hdMajorPropose('HD-9881')");
  html = t.open('HD-9881');
  assert.match(html, /data-hd-major="Proposed"/);
  assert.match(html, /Major incident: Proposed/);
  assert.match(html, /<button[^>]*disabled[^>]*>Propose Major Incident/, 'proposed once');
  assert.match(history(t, 'HD-9881'), /Major incident: Proposed\./);
  assert.ok(event(t, 'major_proposed'));
  t.run("hdMajorPropose('HD-9881')");
  assert.equal((history(t, 'HD-9881').match(/Major incident: Proposed/g) || []).length, 1, 'no second history line');
  assert.doesNotMatch(html, /data-hd-major-lead/);
  t.run("hdMajorCallLead('HD-9881')");
  html = t.open('HD-9881');
  assert.match(html, /data-hd-major-lead>TEST Lead: "TEST acknowledged\. You run the tickets\."</);
  assert.match(history(t, 'HD-9881'), /Called the Service Desk lead \(TEST Lead\) at 13:05\./);
  assert.ok(event(t, 'major_lead_called'));
  // The coach reads it.
  assert.deepEqual(json(t, "hdConsoleProgress('HD-9881').major"), { state: 'Proposed', calls: 1, children: [], resolvedChildren: [], problem: '', monitoring: false, advances: 0 });
  // It survives a reload.
  const local = store();
  const first = practice(local); first.open('HD-9881'); first.run("hdMajorPropose('HD-9881'); hdMajorCallLead('HD-9881')");
  const second = practice(local);
  assert.match(second.open('HD-9881'), /data-hd-major="Proposed"[\s\S]*data-hd-major-lead/);
}

function testAddToParentAndChildPriority() {
  const t = practice();
  const html = t.open('HD-9881');
  assert.match(html, /data-hd-major-child value="HD-9882"/);
  assert.doesNotMatch(html, /data-hd-major-child value="HD-9881"/, 'not itself');
  t.run("hdMajorAddChildren('HD-9881', [])");
  assert.ok(t.toasts.includes('Tick the tickets that belong to this incident first.'));
  // The parent is set to P1 first, then the children are added: they take P1.
  take(t, 'HD-9881');
  t.run("hdSetImpact('HD-9881', 'impact', 1); hdSetImpact('HD-9881', 'urgency', 1)");
  assert.equal(priority(t, 'HD-9881'), 'P1');
  t.run("hdMajorAddChildren('HD-9881', ['HD-9882', 'HD-9883', 'HD-9881', 'NOPE'])");
  // The order follows the queue, whose created times are seeded, so it is compared sorted.
  assert.deepEqual(json(t, "hdChildTickets(hdTicketById('HD-9881')).map((c) => c.id)").sort(), ['HD-9882', 'HD-9883']);
  assert.equal(priority(t, 'HD-9882'), 'P1');
  assert.equal(priority(t, 'HD-9883'), 'P1');
  assert.equal(t.run("hdTicketById('HD-9882').impact + hdTicketById('HD-9882').urgency"), '11');
  assert.match(history(t, 'HD-9882'), /Linked as related: child of INC0019881\./);
  assert.match(history(t, 'HD-9882'), /Priority P1 from the major incident parent INC0019881\./);
  assert.match(history(t, 'HD-9881'), /INC0019882 linked as a related child ticket\./);
  assert.ok(t.run("hdTicketById('HD-9882').slaClock.respondedAt"), 'linking meets the child\'s respond target, as before');
  // HD-9884 is left alone.
  assert.equal(t.run("hdTicketById('HD-9884').parentId || ''"), '');
  assert.equal(priority(t, 'HD-9884'), '');
  // The parent changing priority moves its children; a child already linked is not linked twice.
  t.run("hdSetImpact('HD-9881', 'urgency', 2)");
  assert.equal(priority(t, 'HD-9882'), t.run("hdTicketById('HD-9881').priority"));
  t.run("hdMajorAddChildren('HD-9881', ['HD-9882'])");
  assert.ok(t.toasts.includes('Those tickets can’t be added to this one.'));
  // Linking from the child (Module 2's way) still works, and the child takes the priority too.
  const c = practice();
  take(c, 'HD-9881'); c.run("hdSetImpact('HD-9881', 'impact', 1); hdSetImpact('HD-9881', 'urgency', 1)");
  c.run("hdLinkParent('HD-9882', 'HD-9881')");
  assert.equal(c.run("hdTicketById('HD-9882').parentId"), 'HD-9881');
  assert.equal(priority(c, 'HD-9882'), 'P1');
  // The parent can't be added under its own child.
  c.run("hdMajorAddChildren('HD-9882', ['HD-9881'])");
  assert.equal(c.run("hdTicketById('HD-9881').parentId || ''"), '');
}

function testCommentCopiesToChildren() {
  const t = practice();
  t.open('HD-9881');
  t.run("hdMajorAddChildren('HD-9881', ['HD-9882', 'HD-9883'])");
  t.ctx.document.getElementById = (id) => (id === 'hd-comment-input' ? { value: 'TEST next update by 13:50' } : null);
  assert.equal(t.run("hdAddComment('HD-9881')"), true);
  assert.equal(t.run("hdComments(hdTicketById('HD-9881')).length"), 1);
  for (const id of ['HD-9882', 'HD-9883']) {
    assert.equal(t.run(`hdComments(hdTicketById('${id}')).map((c) => c.text).join('|')`), 'TEST next update by 13:50');
    assert.match(history(t, id), /Update from parent INC0019881: customer note added\./);
  }
  assert.ok(t.toasts.some((x) => /Sent to 2 child tickets as "Update from parent"\./.test(x)));
  assert.equal(t.run("hdComments(hdTicketById('HD-9884')).length"), 0, 'a ticket that is not a child hears nothing');
  assert.ok(event(t, 'major_update_copied'));
  // A comment on a child stays on the child.
  t.run("hdSelectTicket('HD-9882')");
  assert.equal(t.run("hdAddComment('HD-9882')"), true);
  assert.equal(t.run("hdComments(hdTicketById('HD-9881')).length"), 1);
  // A child that is already closed is not updated.
  t.run("hdTicketById('HD-9883').status = 'Resolved'");
  t.run("hdSelectTicket('HD-9881')");
  t.run("hdAddComment('HD-9881')");
  assert.equal(t.run("hdComments(hdTicketById('HD-9883')).length"), 1);
  assert.equal(t.run("hdComments(hdTicketById('HD-9882')).length"), 3);
}

function testResolveParent() {
  const t = practice();
  t.open('HD-9881');
  t.run("hdMajorAddChildren('HD-9881', ['HD-9882', 'HD-9883'])");
  take(t, 'HD-9881');
  // No code or notes: nothing resolves, children included.
  t.run("hdMajorResolveParent('HD-9881')");
  assert.equal(status(t, 'HD-9881'), 'In Progress');
  assert.equal(status(t, 'HD-9882'), 'New');
  resolveWith(t, 'HD-9881', 'TEST power restored and the switch is up');
  assert.equal(status(t, 'HD-9881'), 'Resolved');
  for (const id of ['HD-9882', 'HD-9883']) {
    assert.equal(status(t, id), 'Resolved');
    assert.equal(t.run(`hdTicketById('${id}').resolution`), 'TEST power restored and the switch is up');
    assert.equal(t.run(`hdTicketById('${id}').closureCode`), 'Solution provided');
    assert.match(history(t, id), /Resolved with the parent INC0019881 \(Solution provided\): TEST power restored/);
  }
  assert.equal(status(t, 'HD-9884'), 'New', 'HD-9884 stays open');
  assert.match(history(t, 'HD-9881'), /Resolved with 2 child tickets: (INC0019882, INC0019883|INC0019883, INC0019882)\./);
  assert.deepEqual(json(t, "hdConsoleProgress('HD-9881').major.resolvedChildren").sort(), ['HD-9882', 'HD-9883']);
  assert.ok(event(t, 'major_resolved'));
  // Only the children linked at that moment: one removed first is left alone.
  const u = practice();
  u.open('HD-9881');
  u.run("hdMajorAddChildren('HD-9881', ['HD-9882', 'HD-9883']); hdUnlinkParent('HD-9883')");
  take(u, 'HD-9881');
  resolveWith(u, 'HD-9881', 'TEST power restored and the switch is up');
  assert.equal(status(u, 'HD-9882'), 'Resolved');
  assert.equal(status(u, 'HD-9883'), 'New', 'an unlinked ticket is not resolved');
  // A resolved child is answered and carries the code, as a normal resolve leaves it.
  assert.ok(t.run("hdTicketById('HD-9882').slaClock.respondedAt"));
  assert.equal(t.run("hdTicketById('HD-9882').consoleState.resolutionCode"), 'Solution provided');
  // A ticket under another parent is not moved by "Add to parent".
  const w = practice();
  w.open('HD-9881');
  w.run("hdLinkParent('HD-9882', 'HD-9885')");
  assert.doesNotMatch(w.open('HD-9881'), /data-hd-major-child value="HD-9882"/);
  w.run("hdMajorAddChildren('HD-9881', ['HD-9882'])");
  assert.equal(w.run("hdTicketById('HD-9882').parentId"), 'HD-9885');
  // A copied update is not the student's own comment on the child.
  assert.equal(w.run("hdArrivalMet(hdTicketById('HD-9883'), { comments: 1 })"), false);
  w.run("hdMajorAddChildren('HD-9881', ['HD-9883'])");
  w.ctx.document.getElementById = (id) => (id === 'hd-comment-input' ? { value: 'TEST update' } : null);
  w.run("hdAddComment('HD-9881')");
  assert.equal(w.run("hdComments(hdTicketById('HD-9883')).length"), 1);
  assert.equal(w.run("hdArrivalMet(hdTicketById('HD-9883'), { comments: 1 })"), false, 'a copy does not count');
}

function testRaiseProblem() {
  const t = practice();
  let html = t.open('HD-9881');
  assert.match(html, /id="hd-major-problem"/);
  t.run("hdMajorRaiseProblem('HD-9881', 'short')");
  assert.ok(t.toasts.includes('Give the problem a one-line title that says what to find out.'));
  assert.equal(json(t, "hdConsoleProgress('HD-9881').major.problem"), '');
  t.run("hdMajorRaiseProblem('HD-9881', 'TEST  UPS ran only 26 minutes   after a breaker trip')");
  html = t.open('HD-9881');
  assert.match(html, /data-hd-major-problem="raised"><strong>Problem candidate:<\/strong> TEST UPS ran only 26 minutes after a breaker trip</);
  assert.doesNotMatch(html, /id="hd-major-problem"/);
  assert.match(history(t, 'HD-9881'), /Problem candidate raised: "TEST UPS ran only 26 minutes after a breaker trip"\./);
  t.run("hdMajorRaiseProblem('HD-9881', 'TEST a second problem title')");
  assert.equal((history(t, 'HD-9881').match(/Problem candidate raised/g) || []).length, 1, 'one problem per incident');
  assert.ok(event(t, 'major_problem_raised'));
}

function testMonitoring() {
  const t = practice();
  let html = t.open('HD-9881');
  assert.match(html, /data-hd-monitoring="closed"/);
  assert.doesNotMatch(html, /TEST no power|data-hd-monitor-device/);
  t.run("hdMajorOpenMonitoring('HD-9881')");
  html = t.open('HD-9881');
  assert.match(html, /data-hd-monitoring="open"/);
  assert.match(html, /data-hd-monitor-device="TEST-SW"><td>TEST-SW<\/td><td>Unreachable<\/td><td>Wed 12:57<\/td><td>TEST no power<\/td>/);
  assert.match(html, /data-hd-monitor-device="TEST-UPS"><td>TEST-UPS<\/td><td>On battery<\/td><td>Wed 12:31<\/td><td>TEST output off<\/td>/);
  assert.match(html, /data-hd-monitor-alert><strong>Facilities alert<\/strong> · Wed 12:31 · TEST breaker tripped/);
  assert.doesNotMatch(html, /TEST breaker reset/, 'a later alert is not there yet');
  assert.doesNotMatch(html, /<button[^>]*onclick="hdMajor[A-Za-z]*\('HD-9881'[^"]*"[^>]*>[^<]*Monitoring/, 'no button changes it');
  assert.ok(event(t, 'monitoring_opened'));
  assert.ok(t.run("hdState.serverSeen.includes('monitoring:HD-9881')"));
  // The shift clock reaches the second reading.
  t.run("hdState.clockNow = '2026-08-19T13:40:00Z'");
  html = t.open('HD-9881');
  assert.match(html, /data-hd-monitor-device="TEST-SW"><td>TEST-SW<\/td><td>Up<\/td><td>Wed 13:32<\/td><td>TEST power back<\/td>/);
  assert.match(html, /TEST breaker reset/);
  assert.match(html, /data-hd-monitor-device="TEST-UPS"><td>TEST-UPS<\/td><td>On battery</, 'a device with no later reading keeps its first');
  assert.equal(json(t, "hdConsoleProgress('HD-9881').major.monitoring"), true);
}

function testAdvanceClock() {
  const t = coached();
  let html = t.open('HD-9881');
  assert.match(html, /data-hd-major-advance>[^]*Shift clock: Wed 13:05[^]*>Advance 30 minutes<\/button>/);
  // The reply waits for the clock; the monitor reads from it.
  assert.deepEqual(json(t, "(hdTicketById('HD-9882').consoleState || { arrived: [] }).arrived || []"), []);
  t.run("hdMajorAdvance('HD-9881')");
  assert.equal(t.run("hdShiftNow().toISOString()"), '2026-08-19T13:35:00.000Z');
  assert.match(history(t, 'HD-9881'), /Shift clock moved on 30 minutes to Wed 13:35\./);
  assert.deepEqual(json(t, "hdTicketById('HD-9882').consoleState.arrived.map((a) => a.id)"), ['back'], 'the scheduled reply is released');
  assert.match(history(t, 'HD-9882'), /Reply from Hana Test/);
  t.run("hdMajorOpenMonitoring('HD-9881')");
  assert.match(t.open('HD-9881'), /data-hd-monitor-device="TEST-SW"><td>TEST-SW<\/td><td>Up</);
  assert.equal(json(t, "hdConsoleProgress('HD-9881').major.advances"), 1);
  assert.ok(event(t, 'clock_advanced'));
  // The ticket's own clocks move with it; the limit holds.
  t.run("hdMajorAdvance('HD-9881'); hdMajorAdvance('HD-9881')");
  assert.equal(t.run("hdShiftNow().toISOString()"), '2026-08-19T14:05:00.000Z', 'two presses only (max 2)');
  assert.ok(t.toasts.includes('The clock can’t move on any further in this lab.'));
  assert.match(t.open('HD-9881'), /<button[^>]*disabled[^>]*>Advance 30 minutes/);
  // A reload keeps the clock; a fresh set starts again from the set's own time.
  assert.equal(t.run("hdState.clockAdvances"), 2);
  assert.equal(t.run("hdUseTicketSet('test-c')"), true);
  assert.equal(t.run("hdShiftNow().toISOString()"), '2026-08-19T13:05:00.000Z');
  assert.equal(t.run("hdState.clockAdvances || 0"), 0);
  // A practice set, the shared shift and a Prove shift have no button and refuse it.
  const p = practice();
  assert.doesNotMatch(p.open('HD-9881'), /data-hd-major-advance|Advance 30 minutes/);
  p.run("hdMajorAdvance('HD-9881')");
  assert.equal(p.run("hdShiftNow().toISOString()"), '2026-08-19T13:05:00.000Z');
  assert.equal(p.run("hdState.clockAdvances || 0"), 0);
  const prove = sim({ url: proveUrl('its-01'), withTest: true });
  assert.equal(prove.run("hdMajorAdvance('HD-9881')"), undefined);
  assert.equal(prove.run("hdMajorConfig(hdTicketById('HD-9881') || { id: 'HD-9881' })"), null);
}

function testOffByDefault() {
  const t = practice();
  for (const id of ['HD-9882', 'HD-9884', 'HD-9885']) {
    const html = t.open(id);
    assert.doesNotMatch(html, /data-hd-major|Propose major incident|Open Monitoring|Advance 30 minutes|Raise problem|Resolve parent/, id);
  }
  // Every function does nothing on a ticket that doesn't turn it on.
  const before = t.run('JSON.stringify(hdState.tickets)');
  t.run("['hdMajorPropose', 'hdMajorCallLead', 'hdMajorResolveParent', 'hdMajorOpenMonitoring', 'hdMajorAdvance'].forEach((name) => this[name]('HD-9885')); hdMajorAddChildren('HD-9885', ['HD-9886']); hdMajorRaiseProblem('HD-9885', 'TEST should not be raised')");
  assert.equal(t.run('JSON.stringify(hdState.tickets)'), before, 'nothing changed');
  assert.equal(t.run("hdConsoleProgress('HD-9885').major"), undefined);
  // Module 2's way, as before: link from the child; priority stays; the comment stays; resolving the parent leaves the child.
  take(t, 'HD-9885');
  t.run("hdSetImpact('HD-9885', 'impact', 1); hdSetImpact('HD-9885', 'urgency', 1)");
  t.run("hdLinkParent('HD-9886', 'HD-9885')");
  assert.equal(t.run("hdTicketById('HD-9886').parentId"), 'HD-9885');
  assert.equal(priority(t, 'HD-9886'), '', 'a child keeps its own priority');
  assert.match(history(t, 'HD-9886'), /Linked as related: child of INC0019885\./);
  assert.doesNotMatch(history(t, 'HD-9886'), /Priority P1|Update from parent/);
  t.ctx.document.getElementById = (id) => (id === 'hd-comment-input' ? { value: 'TEST update' } : null);
  t.run("hdSelectTicket('HD-9885')");
  t.run("hdAddComment('HD-9885')");
  assert.equal(t.run("hdComments(hdTicketById('HD-9886')).length"), 0);
  assert.ok(!t.toasts.some((x) => /Update from parent/.test(x)));
  resolveWith(t, 'HD-9885', 'TEST resolved the old way');
  assert.equal(status(t, 'HD-9885'), 'Resolved');
  assert.equal(status(t, 'HD-9886'), 'New', 'resolving a parent leaves its children, as before');
  // Arrivals without a clock condition behave as before.
  assert.equal(t.run("hdArrivalMet(hdTicketById('HD-9884'), { opened: false })"), true);
  // The coached set's older tools: no Advance without set.advance.
  const c = sim();
  c.run("HD_COACHED_SETS['test-c'].advance = undefined");
  c.run("hdUseTicketSet('test-c')");
  assert.doesNotMatch(c.open('HD-9881'), /data-hd-major-advance/);
}

// CodeRabbit fixes on PR #187 (2026-11-30).
function testReviewFixes() {
  // A linked child takes its parent's priority: its Impact and Urgency can't be changed.
  const t = practice();
  t.open('HD-9881');
  take(t, 'HD-9881');
  t.run("hdSetImpact('HD-9881', 'impact', 1); hdSetImpact('HD-9881', 'urgency', 1)");
  t.run("hdMajorAddChildren('HD-9881', ['HD-9882', 'HD-9883'])");
  t.run("hdSetImpact('HD-9882', 'impact', 3)");
  assert.ok(t.toasts.includes('This ticket takes its priority from its parent.'));
  assert.equal(priority(t, 'HD-9882'), 'P1', 'the child keeps the parent\'s priority');
  assert.equal(t.run("hdTicketById('HD-9882').impact"), '1');
  // Remove link frees the child.
  t.run("hdUnlinkParent('HD-9882')");
  t.run("hdSetImpact('HD-9882', 'impact', 3)");
  assert.equal(t.run("hdTicketById('HD-9882').impact"), '3');
  // A parent that is not a major incident does not lock its child (Module 2's way).
  t.run("hdSelectTicket('HD-9885')");
  take(t, 'HD-9885');
  t.run("hdSetImpact('HD-9885', 'impact', 1); hdSetImpact('HD-9885', 'urgency', 1); hdLinkParent('HD-9886', 'HD-9885'); hdSetImpact('HD-9886', 'impact', 2)");
  assert.equal(t.run("hdTicketById('HD-9886').impact"), '2');

  // A typed problem title survives a redraw and is cleared once raised.
  const p = practice();
  p.open('HD-9881');
  p.run("hdKeepDraft('HD-9881', 'problem', 'TEST UPS ran only 26 minutes')");
  assert.match(p.open('HD-9881'), /id="hd-major-problem"[^>]*value="TEST UPS ran only 26 minutes"/);
  p.run("hdMajorRaiseProblem('HD-9881', 'TEST UPS ran only 26 minutes after a trip')");
  assert.equal(p.run("hdDraft(hdTicketById('HD-9881'), 'problem')"), '');

  // Monitoring evidence lands on the parent even when another ticket is selected.
  const m = practice();
  m.run("hdSelectTicket('HD-9882')");
  m.run("hdMajorOpenMonitoring('HD-9881')");
  assert.ok(m.run("hdConsoleState(hdTicketById('HD-9881')).serverSeen.includes('monitoring:HD-9881')"));

  // A copied update is labelled with its parent, and is not the child's own comment.
  const c = practice();
  c.open('HD-9881');
  c.run("hdMajorAddChildren('HD-9881', ['HD-9882'])");
  c.ctx.document.getElementById = (id) => (id === 'hd-comment-input' ? { value: 'TEST next update by 13:50' } : null);
  c.run("hdAddComment('HD-9881')");
  assert.match(c.open('HD-9882'), /Riley Morgan · [^<]*· Update from parent INC0019881<\/strong>/);
  assert.doesNotMatch(c.open('HD-9881'), /Update from parent INC/);
  assert.equal(c.run("hdConsoleProgress('HD-9882').comments"), 0, 'a copy is not counted in the progress');
  assert.equal(c.run("hdConsoleRule(hdTicketById('HD-9882'), { comment: true })"), false, 'and does not meet a comment rule');
}

// CodeRabbit fixes on PR #187, part 2 (2026-11-30).
function testParentChainsAndNonMatrixParent() {
  // A longer loop is refused: 9886 under 9885, 9885 under 9882, then 9882 under 9886 would close the circle.
  const t = practice();
  t.run("hdLinkParent('HD-9886', 'HD-9885'); hdLinkParent('HD-9885', 'HD-9882')");
  assert.equal(t.run("hdTicketById('HD-9885').parentId"), 'HD-9882');
  t.run("hdLinkParent('HD-9882', 'HD-9886')");
  assert.equal(t.run("hdTicketById('HD-9882').parentId || ''"), '', 'a three-ticket loop is refused');
  assert.ok(t.toasts.includes('Choose another ticket as the parent.'));
  assert.doesNotMatch(t.open('HD-9882'), /<option value="HD-9886">/, 'the Related tickets picker leaves out a descendant');
  assert.doesNotMatch(t.open('HD-9882'), /<option value="HD-9885">/);
  // A ticket that is not in the chain can still be linked.
  t.run("hdLinkParent('HD-9882', 'HD-9881')");
  assert.equal(t.run("hdTicketById('HD-9882').parentId"), 'HD-9881');
  // Add to parent: the picker and the action leave out the parent's own ancestors, to any depth.
  const m = practice();
  m.run("hdLinkParent('HD-9881', 'HD-9885'); hdLinkParent('HD-9885', 'HD-9882'); hdSelectTicket('HD-9881')");
  assert.equal(m.run("hdTicketById('HD-9885').parentId"), 'HD-9882');
  const html = m.open('HD-9881');
  assert.doesNotMatch(html, /data-hd-major-child value="HD-9885"/, 'a parent can\'t be ticked');
  assert.doesNotMatch(html, /data-hd-major-child value="HD-9882"/, 'a grandparent can\'t be ticked');
  m.run("hdMajorAddChildren('HD-9881', ['HD-9882', 'HD-9885'])");
  assert.equal(m.run("hdTicketById('HD-9882').parentId || ''"), '');
  assert.equal(m.run("hdTicketById('HD-9885').parentId"), 'HD-9882', 'unchanged');
  // A corrupt loop already saved doesn't hang the walk.
  const loop = practice();
  loop.run("hdTicketById('HD-9882').parentId = 'HD-9883'; hdTicketById('HD-9883').parentId = 'HD-9882'");
  assert.equal(loop.run("hdIsAncestorOf('HD-9884', hdTicketById('HD-9882'))"), false);

  // A major incident needs a matrix parent: without one there is no card and no function runs.
  const n = practice();
  n.run("delete hdConsole(hdTicketById('HD-9881')).matrix");
  assert.equal(n.run("hdMajorConfig(hdTicketById('HD-9881'))"), null);
  assert.doesNotMatch(n.open('HD-9881'), /data-hd-major|Resolve parent/);
}

const tests = [testOldShiftsUnchanged, testProposeAndCallLead, testAddToParentAndChildPriority, testCommentCopiesToChildren, testResolveParent, testRaiseProblem, testMonitoring, testAdvanceClock, testOffByDefault, testReviewFixes, testParentChainsAndNonMatrixParent];
let failed = 0;
for (const test of tests) {
  try { test(); console.log(`ok - ${test.name}`); } catch (error) { failed += 1; console.error(`not ok - ${test.name}\n${error && error.stack || error}`); }
}
if (failed) { console.error(`${failed} of ${tests.length} failed`); process.exit(1); }
console.log(`hdesk-m11-console-c: ${tests.length} tests passed`);
