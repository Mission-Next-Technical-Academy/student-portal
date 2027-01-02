'use strict';
/* Help Desk simulator: Module 12 (key its-12), console part. A Prove shift
 * with `capstone: true` ranks the queue first, then works several tickets in
 * the console with each ticket's own answers, receives timed arrivals on the
 * shift clock, takes the KB article and the after-action review, and submits
 * once. Also: Excel safe mode and COM add-ins, the print server's queue (Pause,
 * Resume, Cancel, Clear), the read-only vendor screen and the shared printer
 * fixture that starts Ready.
 *
 * Every feature is tried on a test-only shift defined here (HD-98xx, TEST text),
 * never in ui/helpdesk-data.js, and nothing here is a Module 12 ticket, key or
 * expected answer. Every older shift's ticket pages are pinned against the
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
let dataSource = null;
function sim({ url = 'https://academy.test/sim/#/helpdesk/tickets', withTest = true, local = store() } = {}) {
  const u = new URL(url);
  const toasts = [];
  const intervals = [];
  const ctx = {
    console, URL, URLSearchParams, JSON, Math: seededMath(), Date: FixedDate,
    location: { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash },
    document: { readyState: 'complete', activeElement: null, getElementById: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
    localStorage: local, sessionStorage: store(),
    setTimeout: () => 0, clearTimeout() {}, setInterval: (fn) => { intervals.push(fn); return 0; }, clearInterval() {},
    addEventListener() {}, removeEventListener() {}, confirm: () => true,
    toast: (text) => toasts.push(text), render: () => {}, navigate: (hash) => { ctx.location.hash = hash; },
    escHtml: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    VIEWS: {}, PORTALS: [], CLOUD_NAV: [], NAV: {}, PORTAL_CONTEXT: {}, CLOUD_HIGHLIGHT: {}, CLOUD_APP_ROUTE: {},
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(dataSource || read('helpdesk-data.js'), ctx, { filename: 'helpdesk-data.js' });
  if (withTest) addTestData(ctx);
  vm.runInContext(helpdeskSource || read('helpdesk.js'), ctx, { filename: 'helpdesk.js' });
  const run = (code) => vm.runInContext(code, ctx);
  const j = (value) => JSON.stringify(value);
  return {
    ctx, toasts, run, intervals,
    open: (id) => { run(`hdSelectTicket(${j(id)})`); return run("VIEWS['helpdesk/ticket']()"); },
    view: (route) => run(`VIEWS[${j(route)}]()`),
  };
}
const proveUrl = (key, student = 'student-m12c') => `https://academy.test/sim/?prove=${key}&student=${student}#/helpdesk/tickets`;
const json = (tab, code) => JSON.parse(tab.run(`JSON.stringify(${code})`));

/* ---------- The branch this part starts from, pinned ----------
 * Computed with `node tests/hdesk-m12-console.test.js --print-pins --ref origin/master`.
 * Every ticket page of every older shift (shared, practice, coached and Prove),
 * plus its queue page. The test shift is added after the pins are made. */
function shiftsOf(plain) {
  const shifts = [{ name: 'shared', make: () => sim({ withTest: false }) }];
  Object.keys(plain.run('HD_PRACTICE_SETS')).forEach((key) => shifts.push({ name: `practice:${key}`, make: () => sim({ url: `https://academy.test/sim/?practice=${key}&student=stu-1#/helpdesk/tickets`, withTest: false }) }));
  Object.keys(plain.run('HD_COACHED_SETS')).forEach((key) => shifts.push({ name: `coached:${key}`, make: () => { const tab = sim({ withTest: false }); assert.equal(tab.run(`hdUseTicketSet(${JSON.stringify(key)})`), true); return tab; } }));
  Object.keys(plain.run('HD_PROVE_SHIFTS')).forEach((key) => shifts.push({ name: `prove:${key}`, make: () => sim({ url: proveUrl(key, 'student-m12c'), withTest: false }) }));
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
  // Both files come from the ref, so the pins describe one branch, not a mix of it and the working folder.
  if (ref > -1) {
    const fromRef = (file) => childProcess.execFileSync('git', ['show', `${process.argv[ref + 1]}:ui/${file}`], { cwd: path.join(__dirname, '..'), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    helpdeskSource = fromRef('helpdesk.js');
    dataSource = fromRef('helpdesk-data.js');
  }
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
// practice:its-01, practice:its-09 and coached:its-06-extension re-pinned
// 2026-12-28: ticket 11-E left the data. its-09 lost those tickets; the other two
// moved only in ticket order and age, because a shift shuffles the whole list.
// practice:its-09, coached:its-11-guided and coached:its-09-guided re-pinned
// 2026-12-29: only the Warm handoff button's style moved (it now wraps).
// prove:its-07 re-pinned 2026-12-29: Module 6's graded ticket, version 2.
const PINNED = require('./hdesk-m12-console.pins.json');
function testOldShiftsUnchanged() {
  let checked = 0;
  const visited = new Set();
  for (const shift of shiftsOf(sim({ withTest: false }))) {
    const pins = PINNED[shift.name];
    if (!pins) continue; // a shift added after this part: covered by its own module's tests
    assert.deepEqual(pinsOf(shift), pins, `${shift.name} unchanged`);
    visited.add(shift.name);
    checked += 1;
  }
  assert.ok(checked >= 15, `pinned shifts checked: ${checked}`);
  // A pinned shift that was renamed or removed must fail here, not be skipped.
  assert.deepEqual(Object.keys(PINNED).filter((name) => !visited.has(name)), [], 'every pinned shift still exists and was checked');
}

/* ---------- The test shift ---------- */
const MON = '2026-11-30';
const at = (time) => `${MON}T${time}:00Z`;
const iso = (time) => `${MON}T${time}:00.000Z`;
const spec = (id, number, requester, time, extra) => ({
  id, number, title: `TEST ${id}`, requester, requesterTitle: 'Tester', department: 'Operations', device: 'NS-LT-0131', cc: '',
  contactType: 'Phone', createdAt: at(time), status: 'New', assignedTechnician: 'Unassigned', description: `TEST description of ${id}`, conversation: [],
  matrix: true, categoryOptions: ['TEST category A', 'TEST category B'],
  diagnosisOptions: ['TEST diagnosis one', 'TEST diagnosis two'],
  pathPool: [{ id: 'a1', text: 'TEST step one' }, { id: 'a2', text: 'TEST step two' }],
  ...extra,
});
const MAJOR = { lead: { name: 'TEST Lead', ack: 'TEST acknowledged.' }, monitoring: { devices: [{ id: 'TEST-AP', status: 'Up', since: 'Mon 08:00', note: 'TEST note' }] } };
const SHIFT = {
  title: 'TEST capstone', labKey: 'lab-test-capstone', rubricVersion: 'test-v1', capstone: true, queue: undefined,
  now: at('09:05'), selectedComputer: 'NS-LT-0131', machineTools: true, advance: { minutes: 30, max: 3 },
  printerOverrides: { 'NS-FIN-PRN01': { status: 'Paused', queue: 2 } },
  monitoring: { devices: [{ id: 'TEST-AP', status: 'Up', since: 'Mon 08:00', note: 'TEST note', then: [{ at: at('09:30'), status: 'Down', note: 'TEST later' }] }] },
  serverQueues: { 'NS-FIN-PRN01': [{ id: 'j1', document: 'TEST doc 1', owner: 'TEST Owner', pages: 1, submitted: 'Mon 05:00' }, { id: 'j2', document: 'TEST doc 2', owner: 'TEST Owner', pages: 2, submitted: 'Mon 05:01' }] },
  vendors: [{ id: 'v1', name: 'TEST Vendor Co.', status: 'Active', terms: 'Net 30', nextPayment: { when: 'Mon 14:00', amount: '$1.00' },
    bankHistory: [{ when: 'Mon 07:00', by: 'tester', from: 'TEST bank ••1111', to: 'TEST bank ••2222' }] }],
  machines: { 'NS-LT-0131': { computer: { ip: '10.20.40.131', health: 'Healthy' }, remote: { agent: 'Online' }, office: { file: 'TEST workbook', addins: [
    { id: 'x1', name: 'TEST Add-in One', publisher: 'TEST', version: '1.0', crashes: true }, { id: 'x2', name: 'TEST Add-in Two', publisher: 'TEST', version: '2.0' }] } } },
  tickets: [
    spec('HD-9801', 'INC0019801', 'Ava Test', '08:20', { ciOptions: ['TEST ci one', 'TEST ci two'] }),
    spec('HD-9802', 'INC0019802', 'Ben Test', '08:40', {}),
    spec('HD-9803', 'INC0019803', 'Cal Test', '08:50', { console: { majorIncident: MAJOR } }),
    spec('HD-9804', 'INC0019804', 'Dee Test', '09:12', { arrives: { atShiftTime: '09:12' } }),
    spec('HD-9805', 'INC0019805', 'Eli Test', '09:17', { arrives: { atShiftTime: '09:17' } }),
  ],
};
// A shift that is not a capstone, and no machine office state.
const PLAIN = { title: 'TEST plain', labKey: 'lab-test-plain', rubricVersion: 'test-plain-v1', now: at('09:05'), selectedComputer: 'NS-LT-0131', machines: { 'NS-LT-0131': { computer: { ip: '10.20.40.131', health: 'Healthy' }, remote: { agent: 'Online' } } },
  tickets: [spec('HD-9811', 'INC0019811', 'Fay Test', '08:20', { console: { majorIncident: MAJOR } })] };
function addTestData(ctx) {
  ctx.__test = { cap: SHIFT, plain: PLAIN };
  vm.runInContext(`HD_PROVE_SHIFTS['test-cap'] = JSON.parse(JSON.stringify(__test.cap)); HD_PROVE_SHIFTS['test-plain'] = JSON.parse(JSON.stringify(__test.plain));`, ctx);
}
const cap = () => { const t = sim({ url: proveUrl('test-cap') }); t.run("hdProveServer.status = 'not_submitted'"); return t; };
const setClock = (t, minutes) => t.run(`hdState.prove.startedAt = new Date(${FIXED - minutes * 60000}).toISOString()`);
const numbers = (t) => json(t, 'hdState.tickets.map((x) => x.number)');
const events = (t, type) => json(t, `hdState.prove.events.filter((e) => e.type === ${JSON.stringify(type)})`);
const confirm = (t) => t.run('hdCapstoneConfirm()');

function testNsPaySecureReady() {
  const shared = sim({ withTest: false });
  assert.deepEqual(json(shared, "HD_PRINTERS.find((p) => p.name === 'NS-PAY-SECURE')"), { name: 'NS-PAY-SECURE', server: 'NS-PRINT01', location: 'Payroll secure room', driver: 'SecurePrint v7.1', queue: 0, status: 'Ready', group: 'GG-Payroll-Print' });
  assert.match(shared.view('helpdesk/printers'), /NS-PAY-SECURE<\/strong><\/td>[^]*?<td>0<\/td>[^]*?Ready/);
  // The test shift's override puts a printer back to Paused with two jobs, in this shift only.
  const t = cap();
  assert.equal(json(t, "hdPrinter('NS-FIN-PRN01')").status, 'Paused');
  assert.equal(json(t, "hdPrinter('NS-FIN-PRN01')").queue, 2);
  assert.equal(json(sim({ url: proveUrl('test-plain') }), "hdPrinter('NS-FIN-PRN01')").status, 'Ready');
  assert.equal(json(shared, "hdPrinter('NS-FIN-PRN01')").status, 'Ready');
}

function testRankFirstThenWork() {
  const t = cap();
  assert.equal(t.run('hdCapstone()'), true);
  assert.deepEqual(numbers(t), ['INC0019801', 'INC0019802', 'INC0019803'], 'the arrivals are not there yet');
  assert.match(t.view('helpdesk/tickets'), /data-hd-capstone-ranking="open"/);
  // A ticket does not open before the work order is confirmed.
  t.run("hdCapstoneOpen('HD-9802')");
  assert.ok(t.toasts.some((x) => /confirm it first/.test(x)));
  assert.equal(t.run('hdState.selectedTicketId'), null);
  assert.match(t.open('HD-9802'), /data-hd-capstone-ranking="open"/, 'a ticket page shows the queue until the order is confirmed');
  // Move, then confirm: the order is kept and locked.
  t.run("hdCapstoneMove('INC0019803', -1); hdCapstoneMove('INC0019803', -1)");
  assert.deepEqual(json(t, 'hdState.prove.order'), ['HD-9803', 'HD-9801', 'HD-9802']);
  assert.equal(events(t, 'order_changed').length, 2);
  confirm(t);
  assert.equal(t.run('hdState.prove.ranked'), true);
  t.run("hdCapstoneMove('INC0019803', 1)");
  assert.deepEqual(json(t, 'hdState.prove.order'), ['HD-9803', 'HD-9801', 'HD-9802'], 'the order is locked');
  assert.match(t.view('helpdesk/tickets'), /data-hd-capstone-ranking="confirmed"/);
  assert.equal(events(t, 'order_confirmed')[0].value, 'INC0019803,INC0019801,INC0019802');
  t.run("hdCapstoneOpen('HD-9802')");
  assert.equal(t.run('hdState.selectedTicketId'), 'HD-9802');
  assert.match(t.view('helpdesk/ticket'), /Your diagnosis/);
}

function testEachTicketHasItsOwnAnswers() {
  const t = cap(); confirm(t);
  t.open('HD-9801');
  t.run("hdProveSetField('impact', '1'); hdProveSetField('urgency', '2'); hdProveChoose('diagnosis', 'TEST diagnosis one'); hdProveChoose('decision', 'Escalate'); hdProveToggleStep('a1', true); hdProveText('resolutionNote', 'TEST note A')");
  t.run("hdProveAssign('HD-9801')");
  t.open('HD-9802');
  assert.equal(t.run("hdProveWork().fields.impact"), '', 'the second ticket starts empty');
  assert.equal(t.run("hdProveWork().diagnosis"), '');
  assert.equal(t.run("hdProveWork().resolutionNote"), '');
  t.run("hdProveSetField('impact', '3'); hdProveChoose('decision', 'Resolve'); hdProveToggleStep('a2', true)");
  const a = json(t, "hdProveWork(hdTicketById('HD-9801'))"); const b = json(t, "hdProveWork(hdTicketById('HD-9802'))");
  assert.equal(a.fields.impact, '1'); assert.equal(a.fields.priority, 'P2'); assert.equal(a.decision, 'Escalate'); assert.deepEqual(a.steps, ['a1']);
  assert.equal(b.fields.impact, '3'); assert.equal(b.decision, 'Resolve'); assert.deepEqual(b.steps, ['a2']);
  // Only the open ticket reopens when its decision changes.
  assert.equal(t.run("hdTicketById('HD-9801').status"), 'In Progress');
  // The package nests each ticket's work under tickets.<id>, with the one-ticket names.
  const pack = json(t, 'hdProvePackage()');
  assert.equal(pack.shape, 'capstone'); assert.equal(pack.kind, 'hdesk-prove');
  assert.deepEqual(pack.order, ['HD-9801', 'HD-9802', 'HD-9803']);
  assert.equal(pack.tickets['HD-9801'].resolutionNote, 'TEST note A');
  assert.equal(pack.tickets['HD-9801'].position, 1);
  assert.deepEqual(pack.tickets['HD-9801'].stepTexts, ['TEST step one']);
  assert.ok(pack.tickets['HD-9801'].events.every((e) => e.ticket === 'HD-9801'), 'each ticket keeps its own events');
  assert.ok(pack.tickets['HD-9802'].events.length > 0 && pack.tickets['HD-9802'].events.every((e) => e.ticket === 'HD-9802'));
  // Option orders are per ticket and kept on reload.
  const again = sim({ url: proveUrl('test-cap'), local: t.ctx.localStorage });
  assert.deepEqual(json(again, "hdProveWork(hdTicketById('HD-9801')).order"), json(t, "hdProveWork(hdTicketById('HD-9801')).order"));
  assert.equal(json(again, "hdProveWork(hdTicketById('HD-9801'))").resolutionNote, 'TEST note A');
}

function testTimedArrivalsAreLinkedNotRanked() {
  const t = cap(); confirm(t);
  assert.equal(t.run('hdCapstoneNow().toISOString()'), iso('09:05'));
  setClock(t, 8); // 09:13: the first arrival's time has come
  assert.equal(t.run('hdCapstoneArrive(true)'), true);
  assert.deepEqual(numbers(t), ['INC0019801', 'INC0019802', 'INC0019803', 'INC0019804']);
  assert.deepEqual(json(t, 'hdState.prove.order'), ['HD-9801', 'HD-9802', 'HD-9803'], 'an arrival never joins the ranked order');
  assert.equal(t.run('hdCapstoneArrive(true)'), false, 'once only');
  // Advance 30 minutes brings the next one, and the clock reads on.
  t.run("hdCapstoneAdvance()");
  assert.equal(t.run('hdCapstoneNow().toISOString()'), iso('09:43'));
  assert.equal(numbers(t).length, 5);
  assert.deepEqual(json(t, 'hdState.prove.arrivals').map((x) => x.shiftTime), ['09:12', '09:17']);
  assert.deepEqual(events(t, 'ticket_arrived').map((e) => e.source), ['INC0019804', 'INC0019805']);
  const pack = json(t, 'hdProvePackage()');
  assert.deepEqual(pack.order, ['HD-9801', 'HD-9802', 'HD-9803']);
  assert.equal(pack.tickets['HD-9804'].arrived, true);
  assert.equal(pack.advancedMinutes, 30);
  // The advance has a limit, and a reload keeps the clock.
  t.run('hdCapstoneAdvance(); hdCapstoneAdvance(); hdCapstoneAdvance()');
  assert.equal(t.run('hdState.prove.advancedMinutes'), 90);
  assert.ok(t.toasts.some((x) => /can’t move on any further/.test(x)));
  assert.equal(sim({ url: proveUrl('test-cap'), local: t.ctx.localStorage }).run('hdState.prove.advancedMinutes'), 90);
}

function testMajorIncidentInTheShift() {
  const t = cap(); confirm(t);
  setClock(t, 15);
  t.run('hdCapstoneArrive(true)');
  const page = t.open('HD-9803');
  assert.match(page, /data-hd-major=/, 'the controls are on the ticket that turns them on');
  assert.doesNotMatch(page, /data-hd-major-resolve|Raise problem/, 'no Resolve parent here');
  assert.match(page, /data-hd-major-advance/);
  assert.doesNotMatch(t.open('HD-9801'), /data-hd-major=/, 'a ticket without the key has none');
  t.run("hdSelectTicket('HD-9803'); hdMajorPropose('HD-9803'); hdMajorCallLead('HD-9803')");
  t.run("hdMajorAddChildren('HD-9803', ['HD-9804', 'HD-9805'])");
  assert.equal(t.run("hdTicketById('HD-9804').parentId"), 'HD-9803');
  assert.equal(t.run("hdMajorState(hdTicketById('HD-9803')).state"), 'Proposed');
  assert.match(t.open('HD-9803'), /TEST Lead: "TEST acknowledged\./);
  t.run("hdMajorOpenMonitoring('HD-9803')");
  assert.match(t.open('HD-9803'), /data-hd-monitor-device="TEST-AP"/);
  // A comment on the parent goes to each open child.
  t.ctx.document.getElementById = (id) => (id === 'hd-capstone-comment' ? { value: 'TEST update' } : null);
  t.run("hdCapstoneComment('HD-9803')");
  assert.equal(t.run("hdComments(hdTicketById('HD-9804')).length"), 1);
  assert.equal(t.run("hdComments(hdTicketById('HD-9804'))[0].fromParent"), 'HD-9803');
  t.run("hdMajorAdvance('HD-9803')");
  assert.equal(t.run('hdCapstoneNow().toISOString()'), iso('09:50'), 'the clock was at 09:20; Advance moved it on 30 minutes');
  const types = json(t, 'hdState.prove.events').map((e) => e.type);
  ['major_proposed', 'major_lead_called', 'major_children_added', 'linked', 'monitoring_opened', 'comment_added', 'comment_copied', 'clock_advanced'].forEach((type) => assert.ok(types.includes(type), `${type} recorded`));
  const pack = json(t, 'hdProvePackage()');
  assert.equal(pack.tickets['HD-9804'].parent, 'INC0019803');
  assert.equal(pack.tickets['HD-9803'].majorIncident.state, 'Proposed');
  assert.equal(pack.tickets['HD-9803'].majorIncident.leadCalls, 1);
  assert.equal(pack.tickets['HD-9803'].comments[0].text, 'TEST update');
}

// The capstone fixes: the major incident controls stop at Submit, the card's
// Advance uses the capstone clock, a returned attempt can record the proposal
// again, a typed comment and the key finding are kept and asked for, Excel's
// command line obeys a view-only session, and an arrival while typing is drawn
// as soon as the field loses focus.
function testCapstoneFixes() {
  const t = cap(); confirm(t);
  setClock(t, 15); t.run('hdCapstoneArrive(true)');
  t.run("hdSelectTicket('HD-9803'); hdMajorAdvance('HD-9803')");
  const advanced = events(t, 'clock_advanced');
  assert.equal(advanced.length, 1);
  assert.equal(advanced[0].now, iso('09:50'), 'the card records the capstone clock');
  assert.equal(advanced[0].ticket, '', 'the same event the queue button records');
  // A returned attempt: the proposal, the calls and the monitoring flag go, the links stay.
  t.run("hdMajorPropose('HD-9803'); hdMajorCallLead('HD-9803'); hdMajorOpenMonitoring('HD-9803'); hdMajorAddChildren('HD-9803', ['HD-9804'])");
  assert.equal(t.run("hdMajorState(hdTicketById('HD-9803')).state"), 'Proposed');
  // The parent was resolved in the earlier attempt: it opens again, or nothing could be recorded.
  t.run("hdTicketById('HD-9803').status = 'Resolved'; hdTicketById('HD-9801').status = 'Resolved'");
  t.run("hdProveFreshLog('2026-11-30T11:00:00.000Z')");
  assert.equal(t.run("hdTicketById('HD-9803').status"), 'In Progress', 'a resolved parent is open again');
  assert.equal(t.run("hdTicketById('HD-9801').status"), 'Resolved', 'a ticket the controls were never used on keeps its status');
  assert.equal(t.run("hdMajorState(hdTicketById('HD-9803')).state"), '');
  assert.equal(t.run("hdMajorState(hdTicketById('HD-9803')).calls.length"), 0);
  assert.equal(t.run("hdMajorState(hdTicketById('HD-9803')).monitoring"), false);
  assert.equal(t.run("hdTicketById('HD-9804').parentId"), 'HD-9803', 'the link stays');
  t.run("hdMajorPropose('HD-9803')");
  assert.equal(events(t, 'major_proposed').length, 1, 'the retry records the proposal again');
  // After Submit the controls change nothing.
  t.run("hdProveServer.status = 'waiting'");
  const frozenCard = t.open('HD-9803');
  assert.match(frozenCard, /data-hd-monitoring="closed"[^>]*disabled/, 'Open Monitoring is off after Submit');
  assert.match(frozenCard, /<button[^>]*disabled[^>]*onclick="hdMajorAdvance\(/, 'the card\'s Advance is off after Submit');
  assert.match(frozenCard, /<button[^>]*disabled[^>]*onclick="hdMajorPropose\(/);
  assert.match(frozenCard, /<button[^>]*disabled[^>]*onclick="hdMajorCallLead\(/);
  t.run("hdMajorCallLead('HD-9803'); hdMajorOpenMonitoring('HD-9803'); hdMajorAdvance('HD-9803')");
  assert.equal(t.run("hdMajorState(hdTicketById('HD-9803')).calls.length"), 0);
  assert.equal(t.run("hdMajorState(hdTicketById('HD-9803')).monitoring"), false);
  assert.equal(events(t, 'clock_advanced').length, 0, 'the log was cleared for the retry and nothing was added after Submit');
  // A typed comment is kept in the ticket and drawn again; a password is never kept.
  const c = cap(); confirm(c);
  c.run("hdKeepDraft('HD-9801', 'comment', 'TEST unsent comment')");
  assert.match(c.open('HD-9801'), /<textarea[^>]*id="hd-capstone-comment"[^>]*>TEST unsent comment<\/textarea>/);
  // The key finding is asked for on a ticket whose spec has the box.
  c.run("HD_PROVE.shift.tickets.find((x) => x.id === 'HD-9801').writing = { keyFinding: { label: 'Key finding', rows: 3, max: 600 } }");
  assert.ok(json(c, 'hdProveMissing()').some((line) => /INC0019801:.*key finding/.test(line)), 'a blank key finding holds Submit back');
  c.run("hdProveWork(hdTicketById('HD-9801')).keyFinding = 'TEST finding'");
  assert.ok(!json(c, 'hdProveMissing()').some((line) => /key finding/.test(line)));
  // Excel's command line: a view-only session changes nothing.
  const e = cap(); confirm(e);
  e.ctx.hdRemoteViewOnly = () => true;
  assert.match(e.run("hdOfficeCommand('excel /safe', 'excel /safe', 'NS-LT-0131')"), /view-only/);
  assert.match(e.run("hdOfficeCommand('excel', 'excel', 'NS-LT-0131')"), /view-only/);
  assert.notEqual(e.run("hdOfficeState(hdFeatureMachine('NS-LT-0131')).safeMode"), true, 'safe mode was not set');
  e.ctx.hdRemoteViewOnly = () => false;
  assert.match(e.run("hdOfficeCommand('excel /safe', 'excel /safe', 'NS-LT-0131')"), /safe mode/);
  // The typed first word of an unrecognised command never reaches the saved message.
  assert.match(read('helpdesk.js'), /const word = shown\.split\(\/\\s\+\/\)\[0\];/, 'the message uses the masked line');
  // An arrival while a field has focus owes a redraw, done on the first tick without one.
  const r = cap(); confirm(r);
  let redraws = 0; r.ctx.hdProveQueueRender = () => { redraws += 1; };
  setClock(r, 8);
  const tick = r.intervals[r.intervals.length - 1];
  r.ctx.document.activeElement = { tagName: 'TEXTAREA' };
  tick(); assert.equal(redraws, 0, 'not while typing');
  assert.equal(numbers(r).includes('INC0019804'), true, 'the arrival itself is saved');
  tick(); assert.equal(redraws, 0, 'still typing');
  r.ctx.document.activeElement = null;
  tick(); assert.equal(redraws, 1, 'drawn once the field loses focus');
  tick(); assert.equal(redraws, 1, 'and only once');
}

function testKbAndAfterAction() {
  const t = cap(); confirm(t);
  const view = t.view('helpdesk/tickets');
  assert.equal((view.match(/hd-capstone-kb-(title|symptom|cause|resolution|verification|audience|related)"/g) || []).length, 7);
  assert.equal((view.match(/hd-capstone-after-(best|differently|lostTime|practise)"/g) || []).length, 4);
  // The source picker lists only this shift's tickets (an arrival once it has arrived).
  assert.deepEqual([...view.matchAll(/<option value="(INC\d+)"/g)].map((m) => m[1]), ['INC0019801', 'INC0019802', 'INC0019803']);
  t.run("hdCapstoneKbSource('INC0019999')");
  assert.equal(t.run('hdState.prove.kb.source'), '', 'a ticket outside the shift is refused');
  t.run("hdCapstoneKbSource('INC0019802')");
  assert.equal(t.run('hdState.prove.kb.source'), 'INC0019802');
  t.run("hdCapstoneText('kb', 'title', 'TEST title'); hdCapstoneText('kb', 'resolution', '1. TEST step')");
  t.run(`hdCapstoneText('kb', 'cause', ${JSON.stringify('x'.repeat(5000))})`);
  assert.equal(t.run('hdState.prove.kb.cause.length'), 600, 'lengths are capped');
  t.run("hdCapstoneText('afterAction', 'best', 'TEST best')");
  t.run("hdCapstoneText('kb', 'nonsense', 'x'); hdCapstoneText('nonsense', 'title', 'x')");
  assert.equal(t.run("hdState.prove.kb.nonsense"), undefined);
  // A password is refused and flagged, not saved.
  t.run("hdCapstoneText('afterAction', 'lostTime', 'The password is Summer2026! so I used it')");
  assert.equal(t.run('hdState.prove.afterAction.lostTime'), '');
  assert.equal(t.run('hdState.prove.passwordWritten'), true);
  assert.ok(t.run('Object.keys(hdProveRefused).length') > 0);
  // The saved work and the package carry them; Submit lists what is missing, never what is right.
  const pack = json(t, 'hdProvePackage()');
  assert.equal(pack.kb.source, 'INC0019802'); assert.equal(pack.kb.title, 'TEST title'); assert.equal(pack.afterAction.best, 'TEST best');
  const missing = json(t, 'hdProveMissing()').join(' | ');
  assert.match(missing, /KB article: symptom, verification, audience, related tickets/);
  assert.match(missing, /after-action review: 3 of 4 prompts still to answer/);
  assert.match(missing, /INC0019801: Assign to me, class, category/);
  assert.match(missing, /the rest of the queue/);
  assert.equal(sim({ url: proveUrl('test-cap'), local: t.ctx.localStorage }).run('hdState.prove.kb.title'), 'TEST title');
}

function testConfigurationItemField() {
  const t = cap(); confirm(t);
  assert.match(t.open('HD-9801'), /data-hd-field="ci"/, 'a ticket with ciOptions has the field');
  assert.doesNotMatch(t.open('HD-9802'), /data-hd-field="ci"/, 'a ticket without it does not');
  assert.equal(t.run("hdProveWork(hdTicketById('HD-9802')).fields.ci"), undefined);
  t.open('HD-9801');
  t.run("hdProveSetField('ci', 'nonsense')");
  assert.equal(t.run('hdProveWork().fields.ci'), '', 'only an offered value');
  assert.match(json(t, 'hdProveMissing()').join('|'), /INC0019801: [^|]*configuration item/);
  t.run("hdProveSetField('ci', 'TEST ci two')");
  assert.equal(t.run('hdProveWork().fields.ci'), 'TEST ci two');
  assert.doesNotMatch(json(t, 'hdProveMissing()').join('|'), /configuration item/);
  assert.doesNotMatch(json(t, 'hdProveMissing()').join('|'), /INC0019802: [^|]*configuration item/);
  assert.equal(json(t, 'hdProvePackage()').tickets['HD-9801'].fields.ci, 'TEST ci two');
  // Other shifts cannot set it.
  const p = sim({ url: proveUrl('test-plain') }); p.open('HD-9811');
  p.run("hdProveSetField('ci', 'x')");
  assert.equal(p.run("'ci' in hdState.prove.fields"), false);
}

function testSubmitWhenComplete() {
  const t = cap(); confirm(t);
  setClock(t, 40); t.run('hdCapstoneArrive(true)');
  assert.equal(numbers(t).length, 5);
  ['HD-9801', 'HD-9802', 'HD-9803'].forEach((id) => {
    t.open(id);
    t.run(`hdProveAssign(${JSON.stringify(id)}); hdProveSetField('ticketClass', 'Incident'); hdProveSetField('category', 'TEST category A'); hdProveSetField('impact', '2'); hdProveSetField('urgency', '2'); hdProveSetField('ci', 'TEST ci one'); hdProveSetField('group', ${JSON.stringify(t.run('HD_ASSIGNMENT_GROUPS[0]'))}); hdProveChoose('diagnosis', 'TEST diagnosis one'); hdProveChoose('decision', 'Escalate'); hdProveText('resolutionNote', 'n'); hdProveText('userReply', 'r'); hdProveClose(${JSON.stringify(id)})`);
  });
  t.run("hdCapstoneKbSource('INC0019801')");
  ['title', 'symptom', 'cause', 'resolution', 'verification', 'audience', 'related'].forEach((field) => t.run(`hdCapstoneText('kb', ${JSON.stringify(field)}, 'TEST')`));
  ['best', 'differently', 'lostTime', 'practise'].forEach((field) => t.run(`hdCapstoneText('afterAction', ${JSON.stringify(field)}, 'TEST')`));
  assert.deepEqual(json(t, 'hdProveMissing()'), []);
  assert.equal(json(t, 'hdProveSubmitState()').enabled, true);
  // One submit sends one package, with every ticket's work in it.
  const calls = [];
  t.ctx.hdProveAsk = (type, extra) => { calls.push({ type, work: extra.work }); };
  t.run('hdProveSubmit()');
  assert.equal(calls.filter((call) => call.type === 'mnt-prove-submit').length, 1, 'exactly one submit message is sent');
  assert.equal(calls.length, 1, 'and nothing else is sent with it');
  const sent = calls[0];
  assert.equal(sent.type, 'mnt-prove-submit');
  assert.equal(sent.work.shape, 'capstone');
  assert.deepEqual(Object.keys(sent.work.tickets).sort(), ['HD-9801', 'HD-9802', 'HD-9803', 'HD-9804', 'HD-9805']);
  assert.equal(sent.work.tickets['HD-9802'].ticketState, 'Escalated');
  // Not before the order is confirmed.
  const early = cap();
  assert.ok(json(early, 'hdProveMissing()').includes('confirm your work order'));
}

function testExcelSafeModeAndAddins() {
  const t = cap(); confirm(t);
  t.open('HD-9801');
  assert.match(t.view('helpdesk/windows'), /data-hd-tools="office-excel"/);
  t.run("hdOpenMachineScreen('NS-LT-0131', 'office-excel')");
  let page = t.view('helpdesk/office-excel');
  assert.match(page, /data-hd-com-addins/);
  assert.match(page, /Start in safe mode/);
  // Normal start: the add-in that can't load stops Excel. Safe mode opens the file.
  t.run("hdOfficeOpenFile('NS-LT-0131')");
  assert.match(t.view('helpdesk/office-excel'), /data-hd-excel="stopped"/);
  t.run("hdOfficeSafeMode('NS-LT-0131', true); hdOfficeOpenFile('NS-LT-0131')");
  page = t.view('helpdesk/office-excel');
  assert.match(page, /data-hd-excel="opened"/); assert.match(page, /data-hd-excel-mode="safe"/);
  // Disabling an add-in is recorded with the add-in and the PC; normal start then opens.
  t.run("hdOfficeAddin('NS-LT-0131', 'x1', false); hdOfficeSafeMode('NS-LT-0131', false); hdOfficeOpenFile('NS-LT-0131')");
  assert.match(t.view('helpdesk/office-excel'), /data-hd-excel="opened"/);
  const actions = events(t, 'action_taken');
  assert.deepEqual(actions.map((e) => e.value), ['excel-open', 'excel-safe-mode', 'excel-open', 'addin-disabled', 'excel-normal-mode', 'excel-open']);
  const disabled = actions.find((e) => e.value === 'addin-disabled');
  assert.equal(disabled.computer, 'NS-LT-0131'); assert.equal(disabled.addin, 'x1'); assert.equal(disabled.ticket, 'HD-9801');
  assert.equal(json(t, 'hdProvePackage()').state.office['NS-LT-0131'].addins.x1, false);
  // Ticking it again is allowed and recorded; an unknown add-in does nothing.
  t.run("hdOfficeAddin('NS-LT-0131', 'x1', true); hdOfficeAddin('NS-LT-0131', 'nope', false)");
  assert.equal(events(t, 'action_taken').filter((e) => e.value === 'addin-enabled').length, 1);
  // The command line: excel.exe /safe answers, once, and is recorded.
  const f = cap(); confirm(f); f.open('HD-9801');
  assert.match(f.run("hdRemoteConsoleOutput('excel.exe /safe', 'NS-LT-0131')"), /starting in safe mode/);
  assert.equal(f.run("hdMachine('NS-LT-0131').office.safeMode"), true);
  assert.equal(events(f, 'action_taken').filter((e) => e.value === 'excel-safe-mode').length, 1);
  f.run("hdRemoteConsoleOutput('excel.exe /safe', 'NS-LT-0131')");
  assert.equal(events(f, 'action_taken').filter((e) => e.value === 'excel-safe-mode').length, 1, 'already in safe mode: not recorded twice');
  assert.match(f.run("hdRemoteConsoleOutput('excel.exe /nonsense', 'NS-LT-0131')"), /did not start/);
}

function testQuickAssistCommandLineTakesOnlyExcel() {
  const t = cap(); confirm(t); t.open('HD-9801');
  t.run("{ const state = hdRemoteState(hdCurrentTicket()); state.sessions.push({ tool:'quick-assist', mode:'attended', control:'full', computer:'NS-LT-0131', start:'09:07', commands:[], startMinutes:0 }); state.active = state.sessions.length - 1; state.tab = 'console'; }");
  t.run("hdRemoteTab('screen'); hdRemoteTab('console')");
  assert.equal(t.run('hdRemoteState(hdCurrentTicket()).tab'), 'console', 'the tab can be opened in a Quick Assist session');
  assert.match(t.view('helpdesk/remote-support'), /data-hd-remote-console/, 'the command line is there');
  const run = (command) => { t.ctx.document.getElementById = (id) => (id === 'hd-remote-cmd' ? { value: command } : null); t.run('hdRemoteRun()'); return t.run('hdRemoteActive(hdRemoteState(hdCurrentTicket())).commands.slice(-1)[0].output'); };
  assert.match(run('excel.exe /safe'), /starting in safe mode/);
  assert.match(run('Get-Service'), /is not recognized/);
  assert.match(run('whoami'), /is not recognized/);
  assert.equal(t.run("hdMachine('NS-LT-0131').office.safeMode"), true);
  // A PC without Office state has no command line in a Quick Assist session.
  const p = sim({ url: proveUrl('test-plain') }); p.open('HD-9811');
  p.run("{ const state = hdRemoteState(hdCurrentTicket()); state.sessions.push({ tool:'quick-assist', mode:'attended', control:'full', computer:'NS-LT-0131', start:'09:07', commands:[], startMinutes:0 }); state.active = 0; state.tab = 'console'; }");
  p.ctx.document.getElementById = () => ({ value: 'excel.exe /safe' });
  p.run('hdRemoteRun()');
  assert.equal(p.run('hdRemoteActive(hdRemoteState(hdCurrentTicket())).commands.length'), 0);
}

function testExcelOffWithoutOfficeState() {
  const p = sim({ url: proveUrl('test-plain') });
  assert.equal(p.run("hdOfficeState(hdMachine('NS-LT-0131'))"), null);
  assert.doesNotMatch(p.view('helpdesk/windows'), /office-excel/);
  assert.match(p.view('helpdesk/office-excel'), /Not available|Nothing to show/);
  p.run("hdOfficeSafeMode('NS-LT-0131', true); hdOfficeOpenFile('NS-LT-0131')");
  assert.equal(json(p, 'hdState.prove.events').filter((e) => e.type === 'action_taken').length, 0);
  assert.doesNotMatch(p.run("hdRemoteConsoleOutput('excel.exe /safe', 'NS-LT-0131')"), /safe mode/);
  const shared = sim({ withTest: false });
  assert.doesNotMatch(shared.view('helpdesk/windows'), /office-excel/);
}

function testServerQueueResumeAndCancel() {
  const t = cap(); confirm(t); t.open('HD-9801');
  let page = t.view('helpdesk/printers');
  assert.match(page, /data-hd-server-queue="NS-FIN-PRN01"/);
  assert.equal((page.match(/data-hd-server-job=/g) || []).length, 2);
  t.run("hdServerQueueAction('NS-FIN-PRN01', 'cancel', 'j1')");
  assert.equal(json(t, "hdServerJobs('NS-FIN-PRN01')").length, 1);
  assert.equal(json(t, "hdPrinter('NS-FIN-PRN01')").queue, 1);
  t.run("hdPrinterAction('NS-FIN-PRN01', 'resume')");
  assert.equal(json(t, "hdPrinter('NS-FIN-PRN01')").status, 'Ready');
  t.run("hdServerQueueAction('NS-FIN-PRN01', 'pause'); hdServerQueueAction('NS-FIN-PRN01', 'clear')");
  assert.equal(json(t, "hdServerJobs('NS-FIN-PRN01')").length, 0);
  assert.equal(json(t, "hdPrinter('NS-FIN-PRN01')").status, 'Paused');
  t.run("hdServerQueueAction('NS-FIN-PRN01', 'cancel', 'nope'); hdServerQueueAction('NS-HR-MFP01', 'resume')");
  const recorded = events(t, 'printer_queue');
  assert.deepEqual(recorded.map((e) => `${e.action}:${e.printer}${e.job ? `:${e.job}` : ''}`), ['cancel:NS-FIN-PRN01:j1', 'resume:NS-FIN-PRN01', 'pause:NS-FIN-PRN01', 'clear:NS-FIN-PRN01']);
  assert.ok(recorded.every((e) => e.ticket === 'HD-9801'));
  assert.deepEqual(json(t, 'hdProvePackage()').state.printers['NS-FIN-PRN01'], { status: 'Paused', jobs: 0 });
  // A shift without serverQueues: Resume and Clear behave as they always did.
  const p = sim({ url: proveUrl('test-plain') });
  assert.equal(p.run('hdServerQueuesOn()'), false);
  assert.doesNotMatch(p.view('helpdesk/printers'), /data-hd-server-queue/);
  p.run("hdPrinterAction('NS-HR-MFP01', 'clear')");
  assert.equal(json(p, "hdPrinter('NS-HR-MFP01')").queue, 0);
  assert.equal(json(p, 'hdState.prove.events').filter((e) => e.type === 'printer_queue').length, 0);
}

function testVendorScreenIsReadOnly() {
  const t = cap(); confirm(t);
  assert.match(t.open('HD-9801'), /data-hd-capstone-systems/);
  assert.match(t.view('helpdesk/vendors'), /data-hd-vendor="v1"/);
  t.run("hdVendorOpen('v1')");
  const page = t.view('helpdesk/vendors');
  assert.match(page, /TEST bank ••1111/); assert.match(page, /TEST bank ••2222/); assert.match(page, /\$1\.00/);
  assert.doesNotMatch(page, /<input|<textarea|<select|Edit|Save/, 'nothing can be changed');
  assert.deepEqual(json(t, 'hdState.prove.opened'), ['HD-9801|vendors:v1']);
  assert.equal(events(t, 'evidence_opened')[0].source, 'vendors:v1');
  // No vendors in the shift: the screen and the link are not there.
  const p = sim({ url: proveUrl('test-plain') });
  assert.match(p.view('helpdesk/vendors'), /Not available in this shift/);
  assert.doesNotMatch(p.open('HD-9811'), /data-hd-capstone-systems|Vendors/);
}

function testMonitoringScreen() {
  const t = cap(); confirm(t);
  assert.match(t.open('HD-9801'), /data-hd-capstone-systems[^]*Monitoring/);
  let page = t.view('helpdesk/monitoring');
  assert.match(page, /data-hd-monitor-device="TEST-AP"/); assert.match(page, /TEST note/); assert.doesNotMatch(page, /TEST later/);
  assert.doesNotMatch(page, /<input|<textarea|<select/, 'read-only');
  t.run('hdCapstoneAdvance()'); // 09:35: the later reading shows
  page = t.view('helpdesk/monitoring');
  assert.match(page, /TEST later/);
  const p = sim({ url: proveUrl('test-plain') });
  assert.match(p.view('helpdesk/monitoring'), /Not available in this shift/);
  assert.doesNotMatch(p.open('HD-9811'), /data-hd-capstone-systems/);
}

function testOffByDefault() {
  // A shift that is not a capstone: one ticket, no new keys. Nothing new shows.
  const p = sim({ url: proveUrl('test-plain') });
  assert.equal(p.run('hdCapstone()'), false);
  assert.equal(p.run("hdMajorConfig(hdTicketById('HD-9811'))"), null, 'major incident stays off in every other Prove shift');
  assert.equal(p.run('hdMajorAdvanceSet()'), null);
  assert.equal(p.run("hdProveWork() === hdState.prove"), true);
  const page = p.open('HD-9811');
  assert.doesNotMatch(page, /data-hd-major|data-hd-capstone|Customer notes/);
  assert.equal(p.run("hdProveSpec().id"), 'HD-9811');
  p.run("hdPracticeEvent('major_proposed', {})");
  assert.equal(json(p, 'hdState.prove.events').length, 0, 'practice events still do nothing in Prove');
  assert.equal(p.run("hdShiftNow().toISOString()"), iso('09:05'), 'the one-ticket clock does not run');
  // The event log keeps its older limit.
  p.run('for (let i = 0; i < 450; i++) hdProveEvent("x", { i })');
  assert.equal(p.run('hdState.prove.events.length'), 400);
  assert.equal(p.run("hdState.prove.events[0].ticket"), undefined);
  // Module 2's queue Prove shift is not a capstone.
  const queue = sim({ url: proveUrl('its-10'), withTest: false });
  assert.equal(queue.run('hdCapstone()'), false);
  assert.equal(queue.run('hdProveQueue()'), true);
}

/* ---------- The Module 12 shift in ui/helpdesk-data.js ----------
 * Structure only: the ten records, their numbers and clock, and that nothing of
 * the shift is in any other shift, ticket or list. No expected value is checked
 * (and none is in the data). */
const ITS12_TICKETS = ['SR-2144', 'HD-2146', 'HD-2148', 'HD-2145', 'HD-2149', 'SEC-2143', 'HD-2147', 'HD-2252', 'HD-2253', 'HD-2254'];
// The shift's application server has no row in the shared server list, so the
// shift adds it: Server Manager lists it and its services and System log open.
function testShiftAddsItsApplicationServer() {
  const shift = sim({ url: proveUrl('its-12', 'student-m12c'), withTest: false });
  shift.run("hdProveServer.status = 'not_submitted'");
  assert.ok(json(shift, 'hdServerNames()').includes('NS-APP02'), 'the shift\'s server is listed');
  assert.match(shift.view('helpdesk/server-manager'), /NS-APP02/, 'Server Manager shows it');
  assert.equal(json(shift, "hdServers().find((s) => s.name === 'NS-APP02').status"), 'Online');
  // Every other shift and the shared list are unchanged.
  const other = sim({ url: proveUrl('its-09', 'student-m12c'), withTest: false });
  assert.ok(!json(other, 'hdServerNames()').includes('NS-APP02'));
  assert.ok(!json(other, 'hdServers().map((s) => s.name)').includes('NS-APP02'));
  assert.ok(!json(sim({ withTest: false }), 'hdServers().map((s) => s.name)').includes('NS-APP02'));
}

function testModuleTwelveShiftOpens() {
  const data = sim({ url: proveUrl('its-12', 'student-m12c'), withTest: false });
  data.run("hdProveServer.status = 'not_submitted'");
  assert.equal(data.run('hdCapstone()'), true);
  const shift = json(data, "HD_PROVE_SHIFTS['its-12']");
  assert.equal(shift.labKey, 'lab-its-12-capstone'); assert.equal(shift.rubricVersion, 'it-support-capstone-v4');
  assert.equal(shift.now, '2026-11-30T09:05:00Z');
  assert.deepEqual(shift.tickets.map((t) => t.id).sort(), ITS12_TICKETS.slice().sort());
  assert.deepEqual(shift.tickets.filter((t) => t.arrives).map((t) => [t.id, t.number, t.arrives.atShiftTime]), [['HD-2252', 'INC0010572', '09:12'], ['HD-2253', 'INC0010573', '09:14'], ['HD-2254', 'INC0010574', '09:17']]);
  assert.deepEqual(json(data, 'hdState.tickets.map((t) => t.id)').sort(), ['HD-2145', 'HD-2146', 'HD-2147', 'HD-2148', 'HD-2149', 'SEC-2143', 'SR-2144']);
  assert.equal(shift.tickets.find((t) => t.id === 'SR-2144').number, 'RITM0010165');
  // No coach, and no ticket data carries an answer marker or a score.
  const flat = JSON.stringify(shift);
  assert.doesNotMatch(flat, /"(expected|correct|critical|deduct\w*|points?|rubric|answerKey|isRight|weight\w*)"/i);
  // Also the names older modules use for the answer, at any depth (this check
  // covers only this shift's data, where none belongs).
  assert.doesNotMatch(flat, /"(correct\w*|expected\w*)"\s*:/i);
  const fixtureSource = /\/\/ BEGIN Module 12 Prove It fixtures[^]*?\/\/ END Module 12 Prove It fixtures\./.exec(read('helpdesk-data.js'));
  assert.ok(fixtureSource, 'the fixtures block is marked');
  assert.doesNotMatch(fixtureSource[0], /\b(correct\w*|expected\w*)\s*:/i, 'no answer field names in the fixtures');
  shift.tickets.forEach((ticket) => {
    assert.equal(ticket.matrix, true, ticket.id);
    assert.ok(ticket.diagnosisOptions.length >= 4 && ticket.pathPool.length >= 7, ticket.id);
    ticket.pathPool.forEach((step) => assert.deepEqual(Object.keys(step).sort(), ['id', 'text']));
    assert.equal(new Set(ticket.pathPool.map((s) => s.id)).size, ticket.pathPool.length);
  });
  // The shift opens, ranks, opens each ticket and builds a package without an error.
  confirm(data);
  data.run('hdState.prove.startedAt = new Date(' + (FIXED - 30 * 60000) + ').toISOString(); hdCapstoneArrive(true)');
  assert.equal(data.run('hdState.tickets.length'), 10);
  ITS12_TICKETS.forEach((id) => assert.match(data.open(id), /Your diagnosis/, id));
  ['helpdesk/tickets', 'helpdesk/printers', 'helpdesk/windows', 'helpdesk/vendors', 'helpdesk/monitoring', 'helpdesk/change-log', 'helpdesk/server-services'].forEach((route) => assert.ok(data.view(route).length > 100, route));
  assert.deepEqual(json(data, 'hdProvePackage().order'), json(data, 'hdState.prove.order'));
  assert.ok(JSON.stringify(json(data, 'hdProvePackage()')).length < 90 * 1024, 'an empty package fits the course page limit');
  // The printers: this shift's override puts the payroll printer's queue back to two jobs; the shared fixture is Ready.
  assert.equal(json(data, "hdPrinter('NS-PAY-SECURE')").queue, 2);
  assert.equal(json(sim({ withTest: false }), "hdPrinter('NS-PAY-SECURE')").queue, 0);
}
/* ---------- The evidence screens added 2027-01-02 ----------
 * What shows, where and when, and that the records agree with each other. */
function testCapstoneEvidenceScreens() {
  const t = sim({ url: proveUrl('its-12', 'student-m12c'), withTest: false });
  t.run("hdProveServer.status = 'not_submitted'"); confirm(t);
  // A change with extra fields lists them; one without them looks as before.
  t.open('HD-2149');
  const details = (number) => { t.run(`hdChangeLogOpen('${number}')`); return /data-hd-change-detail="[^]*?<\/dl>/.exec(t.view('helpdesk/change-log'))[0]; };
  assert.match(details('CHG-7804'), /<dt>Test of the service after the restart<\/dt><dd>Not recorded<\/dd><dt>End-user acceptance<\/dt><dd>Not recorded<\/dd><\/dl>/);
  assert.equal((details('CHG-7788').match(/<dt>/g) || []).length, 4);
  // The off-boarding request is a checklist, shown once the card is opened.
  t.open('HD-2148');
  assert.doesNotMatch(t.view('helpdesk/ticket'), /data-hd-card-table/);
  t.run("hdProveOpenCard('card','sr-8931')");
  const page = t.view('helpdesk/ticket');
  const table = /<table data-hd-card-table>[^]*?<\/table>/.exec(page)[0];
  assert.match(table, /<th>Row<\/th><th>Owner<\/th><th>State<\/th>/);
  assert.equal((table.match(/<tr>/g) || []).length, 7, 'a heading row and six rows');
  // The fixtures agree with each other: the request, the account it cites, the
  // two HR records and the sign-in on screen.
  const shift = json(t, "HD_PROVE_SHIFTS['its-12']");
  const ticket = shift.tickets.find((x) => x.id === 'HD-2148');
  const request = ticket.evidence.find((card) => card.id === 'sr-8931');
  const person = (id) => json(t, `[...HD_USERS, ...HD_ITS12_USERS].find((u) => u.id === '${id}')`);
  const leaver = person('u-1111');
  const other = person('u-1006');
  assert.ok(request.lines[0].includes(leaver.name) && request.lines[0].includes(leaver.employeeId));
  assert.ok(request.table.rows[1][2].endsWith(`Account: ${other.username}`));
  assert.match(shift.directory.accounts['u-1006'].history, /^Disabled yesterday 17:32 by J\. Okoye .*SR-8931$/);
  const hr = JSON.stringify(ticket.console.teamMessages);
  assert.ok(hr.includes(`HR-8896 shows ${other.name} as active`) && hr.includes(`HR-8895 shows ${leaver.name} as a leaver, last day 25 Nov`));
  // The last day was Wednesday, November 25; nothing shows a sign-in after it.
  assert.match(t.run(`hdPowerShellOutput('Get-ADUser ${leaver.username} -Properties *')`), /LastLogonDate[^\n]*Last Wed 16:55/);
  // The workbook's sheet shows only while the workbook is open.
  t.open('HD-2145');
  t.run("hdOpenMachineScreen('NS-LT-0462', 'office-excel')");
  const excel = () => t.view('helpdesk/office-excel');
  assert.doesNotMatch(excel(), /data-hd-sheet/);
  t.run("hdOfficeOpenFile('NS-LT-0462')");
  assert.match(excel(), /data-hd-excel="stopped"/); assert.doesNotMatch(excel(), /data-hd-sheet/);
  t.run("hdOfficeSafeMode('NS-LT-0462', true); hdOfficeOpenFile('NS-LT-0462')");
  assert.match(excel(), /data-hd-sheet[^]*Open enrollment[^]*L\.M\.[^]*\$418\.20[^]*D\.S\./);
  assert.doesNotMatch(/data-hd-sheet[^]*?<\/table>/.exec(excel())[0], /E-\d{5}/, 'no employee ID in the made-up rows');
  // KB-0154 opens from this shift's list, and the step list has one more line.
  assert.deepEqual(json(t, "hdKbArticles().filter((a) => a.id === 'KB-0154').map((a) => !!a.practiceOnly)"), [false]);
  const pool = shift.tickets.find((x) => x.id === 'HD-2145').pathPool;
  assert.deepEqual([pool.length, pool[12].text], [13, 'Attach a screenshot of the open workbook']);
  // No other shift sets any of this, and a workbook without a sheet shows none.
  const others = json(t, "Object.keys(HD_PROVE_SHIFTS).filter((key) => key !== 'its-12').map((key) => HD_PROVE_SHIFTS[key])");
  assert.doesNotMatch(JSON.stringify(others), /"sheet":\{|"table":\{"heads"/);
  assert.ok(others.flatMap((s) => s.changes || []).every((change) => !change.fields));
  const plain = cap(); confirm(plain); plain.open('HD-9801');
  plain.run("hdOpenMachineScreen('NS-LT-0131', 'office-excel'); hdOfficeSafeMode('NS-LT-0131', true); hdOfficeOpenFile('NS-LT-0131')");
  assert.match(plain.view('helpdesk/office-excel'), /data-hd-excel="opened"/);
  assert.doesNotMatch(plain.view('helpdesk/office-excel'), /data-hd-sheet/);
}

function testNothingLeaksIntoOtherShifts() {
  const source = read('helpdesk-data.js');
  const inside = [];
  const blocks = [/\/\/ BEGIN Module 12 Prove It fixtures[^]*?\/\/ END Module 12 Prove It fixtures\./, /\/\/ BEGIN Module 12 Prove It shift[^]*?\/\/ END Module 12 Prove It shift\./];
  let outside = source;
  blocks.forEach((pattern) => { const m = pattern.exec(outside); assert.ok(m, `${pattern} block is marked`); inside.push(m[0]); outside = outside.replace(m[0], ''); });
  // Names that belong to this shift's fixtures appear nowhere else: not in a practice ticket, set, coach list or other shift.
  ['NS-APP02', 'NS-AP-CONFB', 'NS-LT-0462', 'Harbor Packaging', 'harborpackagng', 'CHG-7804', 'SR-8931', 'HR-8895', 'HR-8896', 'svc-northsched', 'RITM0010165', 'INC0010566', 'INC0010574', 'u-1109', 'u-1110', 'u-1111', 'HD-2252', 'HD-2254'].forEach((name) => {
    assert.ok(!outside.includes(name), `${name} is only in the Module 12 blocks`);
    assert.ok(inside.some((text) => text.includes(name)) || ['HR-8895', 'HR-8896'].includes(name), `${name} is in the Module 12 blocks`);
  });
  const helpers = ['ui/helpdesk-coaches.js'].map((name) => read(path.basename(name)));
  helpers.forEach((text) => assert.doesNotMatch(text, /NS-APP02|Harbor Packaging|its-12/));
  // The retired old capstone tickets stay out of the simulator shift.
  assert.doesNotMatch(JSON.stringify(json(sim({ withTest: false }), "HD_PROVE_SHIFTS['its-12']")), /SEC-2114|HD-2110|HD-2104|SR-2107|HD-2109|HD-2106/);
}

const tests = [testOldShiftsUnchanged, testNsPaySecureReady, testRankFirstThenWork, testEachTicketHasItsOwnAnswers, testConfigurationItemField, testTimedArrivalsAreLinkedNotRanked,
  testMajorIncidentInTheShift, testCapstoneFixes, testKbAndAfterAction, testSubmitWhenComplete, testExcelSafeModeAndAddins, testQuickAssistCommandLineTakesOnlyExcel, testExcelOffWithoutOfficeState,
  testServerQueueResumeAndCancel, testVendorScreenIsReadOnly, testMonitoringScreen, testShiftAddsItsApplicationServer, testModuleTwelveShiftOpens, testCapstoneEvidenceScreens, testNothingLeaksIntoOtherShifts, testOffByDefault];
let failed = 0;
for (const test of tests) {
  try { test(); console.log(`ok - ${test.name}`); } catch (error) { failed += 1; console.error(`not ok - ${test.name}\n${error && error.stack || error}`); }
}
if (failed) { console.error(`${failed} of ${tests.length} failed`); process.exit(1); }
console.log(`hdesk-m12-console: ${tests.length} tests passed`);
