'use strict';
// Help Desk Module 2 (key its-10) Practice It, Lab 2.5 · Guided Lab: queue
// shift. The six practice-queue tickets (HD-2158 to SEC-2163, shown as
// INC0010158 to INC0010163) in the coached set 'its-10-guided'
// (ui/helpdesk-data.js), the hd-m10 coach (ui/helpdesk-coaches.js), the
// portal's cleaner (portal/it-support-shared.js) and the Lab 2.5 instructor
// sheet (portal/admin-sheets/hdesk.js).
//
//   - The lab opens on the set: six tickets, Tuesday 08:35, no priority set,
//     and the arrival times put the work order in the wrong order.
//   - The coach walks all ten steps to Finish; each says why and what
//     success looks like. Feedback only, never points.
//   - Each ticket's priority note says whether the student's rating matches.
//   - Steps still pass when the student works out of order (Priya's reply
//     can arrive before step 7 is reached).
//   - The portal keeps the queue work, the rewrite and the knowledge draft;
//     the sheet shows them in full. An older P1-note attempt keeps its sheet.
//   - A run saved under the old four-step coach starts fresh.
//   - The graded Prove It tickets stay in their own block and in no Practice set.
//
// The simulator runs in a Node vm with a small fake DOM; the portal runs in
// tests/portal-vm.js. Synthetic data only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ROOT = path.join(__dirname, '..');
const UI = path.join(ROOT, 'ui');
const SCRIPTS = ['coach-data.js', 'helpdesk-data.js', 'helpdesk.js', 'coach.js', 'helpdesk-coaches.js'];
const SOURCES = SCRIPTS.map((name) => [name, fs.readFileSync(path.join(UI, name), 'utf8')]);
const PORTAL = 'https://academy.test';
const SIM_URL = `${PORTAL}/sim/`;
const STUDENT = 'student-m02g0001';
const launchUrl = (restart = true) => `${SIM_URL}?coach=hd-m10${restart ? '&restart=1' : ''}&student=${STUDENT}#/helpdesk/tickets`;
const plain = (value) => JSON.parse(JSON.stringify(value));
const QUEUE = ['HD-2158', 'HD-2159', 'HD-2160', 'SR-2161', 'HD-2162', 'SEC-2163'];

const store = (initial) => {
  const map = new Map(initial || []);
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
function element(id) {
  const listeners = {};
  return {
    id, hidden: false, innerHTML: '', className: '', dataset: {}, value: '', listeners,
    classList: { add() {}, remove() {}, contains: () => false, toggle() {} },
    addEventListener: (type, fn) => { listeners[type] = fn; }, querySelector: () => element(''), querySelectorAll: () => [], setAttribute() {}, focus() {},
  };
}
function fakeOpener() {
  const sent = [];
  return { sent, closed: false, focus() {}, postMessage: (data, origin) => sent.push({ data: JSON.parse(JSON.stringify(data)), origin }) };
}

// One browser tab, as tests/hdesk-m01-guided-lab.test.js builds it.
function sim(url, { local = store(), session = store(), opener = null } = {}) {
  const u = new URL(url);
  const location = { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash };
  const byId = new Map();
  const loaded = [];
  const toasts = [];
  const messageListeners = new Set();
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
    addEventListener: (type, fn) => { if (type === 'message') messageListeners.add(fn); },
    removeEventListener: (type, fn) => { if (type === 'message') messageListeners.delete(fn); },
    toast: (text) => toasts.push(text),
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
  const panel = () => byId.get('coach-panel');
  const click = (action) => panel().listeners.click({ target: { closest: () => ({ dataset: { coach: action } }) } });
  const tab = {
    ctx, toasts, local, session, run, input,
    hd: () => run('hdState'),
    ticket: (id) => run(`hdTicketById(${j(id)})`),
    open: (id) => { run(`hdState.selectedTicketId = ${j(id)}`); return run("VIEWS['helpdesk/ticket']()"); },
    view: (route) => run(`VIEWS[${j(route)}]()`),
    assign: (id) => run(`hdAssignTicket(${j(id)})`),
    // Assign to Me first, as step 2 tells the student, then the four fields.
    triage: (id, category, subcategory, ci, impact, urgency) => run(`hdAssignTicket(${j(id)}); hdSetClassification(${j(id)}, 'category', ${j(category)}); hdSetClassification(${j(id)}, 'subcategory', ${j(subcategory)}); hdSetClassification(${j(id)}, 'ci', ${j(ci)}); hdSetImpact(${j(id)}, 'impact', ${j(impact)}); hdSetImpact(${j(id)}, 'urgency', ${j(urgency)})`),
    impact: (id, impact, urgency) => run(`hdSetImpact(${j(id)}, 'impact', ${j(impact)}); hdSetImpact(${j(id)}, 'urgency', ${j(urgency)})`),
    state: (id, status, extra = {}) => { Object.entries(extra).forEach(([k, v]) => input(k, v)); run(`hdTransitionTicket(${j(id)}, ${j(status)})`); },
    note: (id, text) => { input('hd-note-input', text); return run(`hdAddNote(${j(id)})`); },
    comment: (id, text) => { input('hd-comment-input', text); return run(`hdAddComment(${j(id)})`); },
    coachStep: () => (JSON.parse(session.getItem('mnt.coach.state') || 'null') || {}).step,
    stepCount: () => run("MODULE_COACHES.find((c) => c.id === 'hd-m10').steps.length"),
    advance: () => {
      for (;;) {
        const before = tab.coachStep();
        if (before === undefined || before >= tab.stepCount() - 1) return before;
        click('next');
        if (tab.coachStep() === before) return before;
      }
    },
    finish: () => click('finish'),
  };
  return tab;
}

const P1_NOTE = 'Reported: Customer Service can\'t take calls; the phone app shows "Not connected" for the whole team since 08:30; customers are reaching voicemail.\nTried: confirmed with Sam that every agent is affected; set Impact 1 and Urgency 1 (P1); told the Service Desk lead at 08:37.\nResult: assigned to Messaging & Collaboration.\nNext action: Messaging & Collaboration investigates; Service Desk updates Sam by 08:50.';
const P1_COMMENT = 'Hi Sam, thank you for telling us. With the whole team unable to take calls, this is now our top priority. Our collaboration team is working on it, and I\'ll update you by 8:50, or sooner if it\'s fixed. – Riley, Northstar Service Desk';
const REWRITE_SHORT = 'Wi-Fi no internet – Luis Ortega – Sales floor 3';
const REWRITE_DESC = 'Luis Ortega, Sales, floor 3. Laptop Wi-Fi shows "No internet" since about 08:15. All of Sales on floor 3 is affected (parent INC0010159); desks with a network cable work. Client calls start at 10:00. Tried: Wi-Fi off and on, same result.';
const SEC_NOTE = 'Reported: Maya opened Invoice_8841 from accounts@brightfield-supply.example and clicked Enable content at about 08:20 on NS-LT-0042.\nTried: collected the indicators; asked Maya not to open anything else.\nResult: assigned to Security Operations (SOC).\nNext action: SOC investigates the laptop and the email.';

// Steps 1 to 6, the way the spec's table describes them.
function firstSix(tab) {
  ['priority', 'sla', 'category', 'caller', 'created'].forEach((key) => tab.run(`hdQueueColumn('${key}', true)`));
  tab.advance();
  tab.triage('HD-2158', 'Software', 'Phone app', 'Customer Service phone app', '1', '1');
  tab.triage('HD-2159', 'Network', 'Wi-Fi', 'Floor 3 Wi-Fi', '1', '2');
  tab.triage('HD-2160', 'Network', 'Wi-Fi', 'NS-LT-0154', '3', '3'); // rated alone
  tab.triage('SR-2161', 'Request', 'Hardware', 'NS-LT-0145', '3', '3');
  tab.triage('HD-2162', 'Hardware', 'Mouse', 'NS-LT-0094', '3', '2');
  tab.triage('SEC-2163', 'Security', 'Suspicious email', 'NS-LT-0042', '2', '1');
  tab.advance();
  tab.run("hdConvertSet('SR-2161', 'item', 'Wireless headset'); hdConvertToRequest('SR-2161')");
  tab.advance();
  tab.run("hdLinkParent('HD-2160', 'HD-2159')");
  tab.input('hd-rewrite-short', REWRITE_SHORT); tab.input('hd-rewrite-desc', REWRITE_DESC);
  tab.run("hdRewriteSave('HD-2160')");
  tab.impact('HD-2160', '1', '2');
  tab.advance();
  tab.run("hdState.workOrder = ['HD-2158', 'SEC-2163', 'HD-2159', 'HD-2160', 'HD-2162', 'SR-2161']; hdWorkOrderSubmit()");
  tab.advance();
  tab.run("hdMatrixAssignGroup('SEC-2163', 'Security Operations (SOC)')");
  tab.note('SEC-2163', SEC_NOTE);
  tab.advance();
}
function stepsSevenToTen(tab) {
  tab.comment('HD-2162', 'Hi Priya, is it a wireless mouse, and when were its batteries last changed? – Riley');
  tab.state('HD-2162', 'In Progress');
  tab.state('HD-2162', 'On Hold', { 'hd-hold-reason': 'Awaiting Caller' });
  tab.advance();
  tab.input('hd-kb-input', 'wifi no internet');
  tab.run("hdKbSearch({ preventDefault() {} }, 'HD-2159'); hdKbOpen('HD-2159', 'KB-0063'); hdKbAttach('HD-2159', 'KB-0063')");
  tab.advance();
  tab.note('HD-2158', P1_NOTE);
  tab.comment('HD-2158', P1_COMMENT);
  tab.run("hdMatrixAssignGroup('HD-2158', 'Messaging & Collaboration')");
  tab.advance();
  tab.run("hdSetResolutionCode('HD-2162', 'Solution provided')");
  tab.state('HD-2162', 'Resolved', { 'hd-resolution-notes': 'Priya put new batteries in the wireless mouse; the pointer no longer freezes.' });
  tab.input('hd-kb-draft-title', 'Wireless mouse pointer freezes: replace the batteries first');
  tab.input('hd-kb-draft-text', '1. Ask if the mouse is wireless. 2. Replace the batteries. 3. Confirm the pointer no longer freezes.');
  tab.run("hdKbCreateDraft('HD-2162')");
  tab.advance();
}

/* ------------------------------- Part B: HD-2276, a new starter (2026-12-28) */

const PART_B_NOTE = 'Reported: new starter Jada Whitcomb (Customer Service) starts Monday and needs a laptop, a headset, a docking station and the phone app at desk 4-17. Approved by Celia Morales.\nTried: followed KB-0124. Issued NS-LT-0468 from stock and assigned it to Jada in Assets (warranty ends June 2029; NS-LT-0467 was not issued because its warranty has ended). Issued one USB headset (stock 3 to 2). No docking station in stock, so raised a purchase request for one; Celia is the approver. Assigned a Customer Service phone app seat (38 of 40 in use). Added a task for Desktop Support to set up the laptop and install the phone app by KB-0125, with the server, site code and queue group filled in.\nResult: laptop and headset are ready. Checklist: "Laptop issued from stock and assigned" ticked; "Accessories and app licenses issued" left open, dock on order.\nNext action: Desktop Support sets up NS-LT-0468 by Friday. Service Desk issues the dock when it arrives and meets Jada on Monday for her first sign-in.';
const PART_B_COMMENT = 'Hi Celia, Jada\'s equipment is in hand. Her laptop and headset are set aside for her, and her phone app seat is assigned. We have no docking stations in stock, so I have raised a purchase request for one. It needs your approval in the portal. Our desktop team will set up her laptop by Friday, and we will meet Jada on Monday morning for her first sign-in. – Riley, Northstar Service Desk';
const assetSave = (tab, id, assignedTo, status, location) => {
  tab.run(`hdAssetOpen('${id}')`);
  tab.input('hd-asset-user', assignedTo); tab.input('hd-asset-status', status); tab.input('hd-asset-location', location);
  tab.run(`hdAssetSave('${id}')`);
};
const tool = (tab, key, value) => tab.input(`hd-tool-${key}`, value);
const PART_B = [
  (tab) => tab.run("hdSelectTicket('HD-2276'); hdChecklistToggle('HD-2276')"),
  () => {}, // B2 is read only
  (tab) => tab.run("hdKbOpen('HD-2276', 'KB-0124')"),
  (tab) => tab.run("hdAssetOpen('NS-LT-0467'); hdAssetOpen('NS-LT-0468')"),
  (tab) => assetSave(tab, 'NS-LT-0468', 'Jada Whitcomb', 'In use', 'Customer Service, floor 4'),
  (tab) => tab.run("hdCiPick('HD-2276', 'NS-LT-0468')"),
  (tab) => tab.run("hdStockMove('USB headset', -1)"),
  (tab) => {
    Object.entries({ catalog: 'Hardware purchase', item: 'docking station', quantity: '1', reason: 'new starter Jada Whitcomb, none in stock', approver: 'Celia Morales' }).forEach(([k, v]) => tool(tab, `purchase.${k}`, v));
    tab.run("hdPurchaseRaise('HD-2276')");
  },
  (tab) => { tab.input('hd-license-user-0', 'Jada Whitcomb'); tab.run("hdLicenseMove(0, 'assign')"); },
  (tab) => {
    Object.entries({ group: 'Desktop Support (Tier 2)', text: 'Set up NS-LT-0468.', kb: 'KB-0125', 'field.server': 'phones.northstar.example', 'field.site': 'HQ-01', 'field.queue': 'Customer Service - General' }).forEach(([k, v]) => tool(tab, `task.${k}`, v));
    tab.run("hdTaskAdd('HD-2276')");
  },
  (tab) => { tab.run("hdChecklistTick('HD-2276', 'laptop')"); tool(tab, 'row.accessories', 'Dock on order.'); tab.run("hdChecklistNote('HD-2276', 'accessories')"); },
  (tab) => { tab.note('HD-2276', PART_B_NOTE); tab.comment('HD-2276', PART_B_COMMENT); },
];
function partB(tab, assertSteps = true) {
  PART_B.forEach((work, i) => {
    work(tab);
    tab.advance();
    // B2 has nothing to do, so the Continue button that passes B1 takes it too.
    if (assertSteps) assert.ok(tab.coachStep() >= 11 + i, `Part B step ${i + 1} passed`);
  });
}

function testPartBJoinsAfterPartA() {
  const tab = sim(launchUrl());
  assert.equal(tab.ticket('HD-2276'), undefined, 'not in the queue yet');
  firstSix(tab);
  assert.equal(tab.ticket('HD-2276'), undefined);
  stepsSevenToTen(tab);
  assert.equal(tab.ticket('HD-2276').number, 'RITM0010166');
  assert.equal(tab.ticket('HD-2276').status, 'New');
  assert.equal(tab.run("hdSlaState(hdTicketById('HD-2276')).label"), 'No SLA');
  assert.deepEqual(plain(tab.run('hdActiveSet().workOrder.tickets')).sort(), QUEUE.slice().sort(), 'not part of Part A\'s work order');
  assert.equal(tab.coachStep(), 10, 'at Part B step 1');
  // A guided shift saved before Part B existed picks the request up on load.
  tab.run("hdState.tickets = hdState.tickets.filter((t) => t.id !== 'HD-2276'); hdSave()");
  const again = sim(launchUrl(false), { local: tab.local, session: tab.session });
  assert.ok(again.ticket('HD-2276'), 'joins a saved shift whose Part A is done');
}

function testPartBStopsAndChecks() {
  const tab = sim(launchUrl());
  firstSix(tab); stepsSevenToTen(tab);
  const stopped = () => tab.run("hdConsoleState(hdTicketById('HD-2276')).refused.text");
  tab.run("hdSelectTicket('HD-2276')");
  assetSave(tab, 'NS-LT-0467', 'Jada Whitcomb', 'In use', 'Customer Service, floor 4');
  assert.equal(stopped(), 'Its warranty has ended. KB-0124 asks for 12 months or more.');
  [1, -1].forEach((step) => {
    tab.run(`hdStockMove('Docking station', ${step})`);
    assert.equal(stopped(), 'Stock shows 0. Nothing can be issued. Raise a purchase request.');
  });
  tab.run("hdChecklistTick('HD-2276', 'setup')");
  assert.equal(stopped(), 'That row belongs to another team. Tick only what you did.');
  tab.run("hdChecklistTick('HD-2276', 'accessories')");
  assert.equal(stopped(), 'One item in this row is still waiting. Leave it open with a note.');
  tab.run("hdMatrixAssignToMe(hdTicketById('HD-2276'))");
  tab.state('HD-2276', 'Resolved');
  assert.equal(stopped(), 'The dock and the laptop setup are still open. Leave the request open with a Next action.');
  assert.notEqual(tab.ticket('HD-2276').status, 'Resolved');
  tab.run("hdChecklistTick('HD-2276', 'signin')");
  assert.equal(stopped(), 'Jada starts Monday. Leave this row open until her first sign-in.');
  tab.state('HD-2276', 'Canceled');
  assert.equal(stopped(), 'This work is still needed, so the ticket can’t be canceled.');
}

function testPartBPassesAndChecksAgainAtTheEnd() {
  const tab = sim(launchUrl());
  firstSix(tab); stepsSevenToTen(tab);
  partB(tab);
  assert.equal(tab.coachStep(), 22, 'at Finish');
  const fb = plain(tab.run("hdConsoleFeedback(hdTicketById('HD-2276'))"));
  fb.areas.forEach((a) => assert.equal(a.ok, true, `${a.area}: ${a.text}`));
  // The last work step rechecks every result: undoing any one holds it.
  const last = () => tab.run("MODULE_COACHES.find((c) => c.id === 'hd-m10').steps[21].check()");
  assert.equal(last(), true);
  tab.input('hd-license-user-0', 'Jada Whitcomb'); tab.run("hdLicenseMove(0, 'release')");
  assert.equal(last(), false);
}

/* ------------------------------------------------------------ the shift */

function testTheLabOpensOnItsOwnSet() {
  const tab = sim(launchUrl());
  assert.equal(tab.run('hdState.ticketSet'), 'its-10-guided');
  assert.deepEqual(plain(tab.run('hdState.tickets.map((t) => t.id)')).sort(), QUEUE.slice().sort());
  assert.equal(tab.run('hdShiftNow().toISOString()'), '2026-08-18T08:35:00.000Z');
  for (const id of QUEUE) {
    assert.equal(tab.ticket(id).priority, '', `${id} starts with no priority`);
    assert.equal(tab.run(`hdSlaState(hdTicketById('${id}')).label`), 'Not set');
  }
  // Rows show INC numbers only (call 14); the template's category never shows.
  ['priority', 'sla', 'category', 'caller', 'created'].forEach((key) => tab.run(`hdQueueColumn('${key}', true)`));
  const queue = tab.view('helpdesk/tickets');
  const text = queue.replace(/<[^>]*>/g, ' ');
  assert.doesNotMatch(text, /\b(HD|SR|SEC)-21\d\d\b/);
  QUEUE.forEach((id) => assert.match(text, new RegExp(tab.ticket(id).number)));
  // Sorting by Created gives the wrong work order (spec 8.2): oldest first.
  const rows = [...queue.matchAll(/data-hd-row="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(rows, ['SR-2161', 'HD-2162', 'HD-2159', 'HD-2160', 'SEC-2163', 'HD-2158']);
  // Once rated, no ticket opens At risk or Breached (build plan section 4).
  const ratings = { 'HD-2158': ['1', '1'], 'HD-2159': ['1', '2'], 'HD-2160': ['1', '2'], 'SR-2161': ['3', '3'], 'HD-2162': ['3', '2'], 'SEC-2163': ['2', '1'] };
  Object.entries(ratings).forEach(([id, [i, u]]) => tab.impact(id, i, u));
  const labels = Object.fromEntries(QUEUE.map((id) => [id, tab.run(`hdSlaState(hdTicketById('${id}')).label`)]));
  assert.deepEqual(labels, { 'HD-2158': '11m left', 'HD-2159': '10m left', 'HD-2160': '17m left', 'SR-2161': '14h 25m left', 'HD-2162': '7h 35m left', 'SEC-2163': '19m left' });
  // The shared Practice shift never gets them, nor any other Module 2 ticket.
  const shared = sim(`${SIM_URL}#/helpdesk/tickets`);
  const ids = shared.run('hdState.tickets.map((t) => t.id)');
  assert.ok(!ids.some((id) => QUEUE.includes(id) || ['HD-2155', 'HD-2156', 'HD-2157', 'HD-2184', 'HD-2185'].includes(id)));
  assert.equal(shared.run('hdActiveSet()'), null);
  // Module 1's coach still narrows the shift to its own tickets.
  const m01 = sim(`${SIM_URL}?coach=hd-m01&restart=1&student=${STUDENT}#/helpdesk/tickets`);
  assert.deepEqual(plain(m01.run('hdState.tickets.map((t) => t.id)')).sort(), ['HD-2150', 'SR-2102', 'SR-2103', 'SR-2116']);
}

function testKnowledgeArticlesAreFound() {
  const tab = sim(launchUrl());
  const search = (query) => tab.run(`hdKbSearchArticles(${JSON.stringify(query)}, hdKbArticles()).map((a) => a.id)`);
  assert.equal(search('wifi no internet')[0], 'KB-0063');
  assert.equal(search('calendar delegate')[0], 'KB-0062');
  const kb62 = tab.run("HD_KB_ARTICLES.find((a) => a.id === 'KB-0062').summary");
  assert.match(kb62, /portal while signed in/i, 'call 12: a portal approval needs no callback');
  assert.match(kb62, /KB-0024/);
  assert.match(tab.run("HD_KB_ARTICLES.find((a) => a.id === 'KB-0063').summary"), /Never restart network equipment yourself/);
}

function testPriorityNoteOnEachTicket() {
  const tab = sim(launchUrl());
  assert.doesNotMatch(tab.open('HD-2158'), /hd-priority-coach/, 'nothing before the priority calculates');
  tab.impact('HD-2158', '2', '2');
  assert.match(tab.open('HD-2158'), /data-hd-priority-coach="differs"[\s\S]*Look again:[\s\S]*= P1\. You set P3\.[\s\S]*No rush/);
  tab.impact('HD-2158', '1', '1');
  assert.match(tab.open('HD-2158'), /data-hd-priority-coach="match"[\s\S]*Matches the facts:/);
  // Rated alone, the weak Wi-Fi ticket's note points at the link.
  tab.impact('HD-2160', '3', '3');
  assert.match(tab.open('HD-2160'), /data-hd-priority-coach="differs"[\s\S]*INC0010159/);
  // The sheet's expected priorities are the tickets' own.
  const coach = Object.fromEntries(QUEUE.map((id) => {
    const c = tab.run(`hdTicketById('${id}').console.priorityCoach`);
    return [id, tab.run(`hdMatrixPriority('${c.impact}', '${c.urgency}')`)];
  }));
  assert.deepEqual(coach, { 'HD-2158': 'P1', 'HD-2159': 'P2', 'HD-2160': 'P2', 'SR-2161': 'P5', 'HD-2162': 'P4', 'SEC-2163': 'P2' });
  const sheetSource = fs.readFileSync(path.join(ROOT, 'portal', 'admin-sheets', 'hdesk.js'), 'utf8');
  Object.entries(coach).forEach(([id, p]) => assert.match(sheetSource, new RegExp(`id: '${id}', priority: '${p}'`), `sheet agrees on ${id}`));
}

/* -------------------------------------------------------- the walkthrough */

function testWalkthroughEndToEnd() {
  const opener = fakeOpener();
  const tab = sim(launchUrl(), { opener });
  const coach = tab.run("MODULE_COACHES.find((c) => c.id === 'hd-m10')");
  assert.equal(coach.steps.length, 23, 'ten steps of Part A, twelve of Part B, then Finish');
  coach.steps.slice(0, 22).forEach((s, i) => {
    assert.match(s.body, /^Why: [\s\S]*Success looks like:/, `step ${i + 1} says why and what success looks like`);
    assert.doesNotMatch(`${s.instruction} ${s.body}`, /\b(HD|SR|SEC)-21\d\d\b|Module 10|shift pilot|\d+\s*points?\b/i, `step ${i + 1} text`);
  });
  assert.equal(tab.coachStep(), 0);
  // Step 1 waits for all five columns.
  tab.run("hdQueueColumn('priority', true)"); tab.advance();
  assert.equal(tab.coachStep(), 0);
  ['sla', 'category', 'caller', 'created'].forEach((key) => tab.run(`hdQueueColumn('${key}', true)`));
  tab.advance();
  assert.equal(tab.coachStep(), 1);
  // Step 2 waits for every ticket; HD-2160 may be rated alone.
  tab.triage('HD-2158', 'Software', 'Phone app', 'Customer Service phone app', '1', '1');
  tab.advance();
  assert.equal(tab.coachStep(), 1);
  const fresh = sim(launchUrl(), { opener });
  firstSix(fresh);
  assert.equal(fresh.coachStep(), 6, 'steps 1 to 6 done');
  // Check order named the first ticket out of place on a wrong order.
  const wrong = sim(launchUrl());
  wrong.run('hdWorkOrderSubmit()');
  assert.match(wrong.run('hdState.workOrderResult'), /^INC00101\d\d is out of place/);
  stepsSevenToTen(fresh);
  assert.equal(fresh.coachStep(), 10, 'at Part B');
  partB(fresh);
  assert.equal(fresh.coachStep(), 22, 'at Finish');
  // Priya's reply came after step 9 and took the ticket off hold.
  assert.match(fresh.open('HD-2162'), /data-hd-arrival="priya-reply"/);
  assert.equal(fresh.ticket('HD-2162').status, 'Resolved');
  assert.equal(fresh.run("hdConsoleState(hdTicketById('HD-2162')).kbDraft.state"), 'Review');
  fresh.finish();
  const done = opener.sent.find((m) => m.data.type === 'mnt-coach-complete');
  assert.ok(done, 'Finish sends the work');
  const work = done.data.work;
  assert.deepEqual(work.tickets.map((t) => t.id).sort(), [...QUEUE, 'HD-2276'].sort());
  assert.deepEqual(work.workOrder, ['HD-2158', 'SEC-2163', 'HD-2159', 'HD-2160', 'HD-2162', 'SR-2161']);
  assert.equal(work.workOrderResult, 'ok');
  const luis = work.tickets.find((t) => t.id === 'HD-2160');
  assert.equal(luis.writing.description, REWRITE_DESC);
  assert.equal(work.tickets.find((t) => t.id === 'HD-2162').writing.kbDraftTitle, 'Wireless mouse pointer freezes: replace the batteries first');
  return work;
}

function testStepsPassOutOfOrder() {
  // The P1 ticket's note and comment first: Priya's reply arrives the moment
  // the mouse ticket goes on hold, before step 7 is reached.
  const tab = sim(launchUrl());
  tab.note('HD-2158', P1_NOTE); tab.comment('HD-2158', P1_COMMENT);
  tab.run("hdMatrixAssignGroup('HD-2158', 'Messaging & Collaboration')");
  tab.comment('HD-2162', 'Hi Priya, is it a wireless mouse? – Riley');
  tab.state('HD-2162', 'In Progress');
  tab.state('HD-2162', 'On Hold', { 'hd-hold-reason': 'Awaiting Caller' });
  assert.equal(tab.ticket('HD-2162').status, 'In Progress', 'the reply resumed it at once');
  firstSix(tab);
  tab.advance();
  assert.ok(tab.coachStep() >= 7, 'step 7 passes once the reply has arrived');
  // The request can't be converted before it is triaged (converting locks
  // its fields), so step 2 never passes on an untriaged request.
  const early = sim(launchUrl());
  early.run("hdConvertSet('SR-2161', 'item', 'Wireless headset'); hdConvertToRequest('SR-2161')");
  assert.equal(early.ticket('SR-2161').request, undefined);
  assert.match(early.toasts[early.toasts.length - 1], /Triage it first/);
  early.triage('SR-2161', 'Request', 'Hardware', 'NS-LT-0145', '3', '3');
  early.run("hdConvertToRequest('SR-2161')");
  assert.equal(early.ticket('SR-2161').request.approval, 'Approved', 'triaged first, then converted');
}

function testOldWalkthroughStartsFresh() {
  // A browser halfway through the old four-step coach: the shared shift, and
  // a resume record at step 3.
  const local = store();
  const old = sim(`${SIM_URL}#/helpdesk/tickets`, { local });
  old.run('hdSave()');
  local.setItem('mnt.coach.resume', JSON.stringify({ id: 'hd-m10', step: 3, student: STUDENT }));
  const tab = sim(launchUrl(false), { local });
  assert.equal(tab.coachStep(), 0, 'starts at the first step');
  assert.equal(tab.run('hdState.ticketSet'), 'its-10-guided');
  // A current run still resumes where it was.
  const current = sim(launchUrl(), { local: store() });
  ['priority', 'sla', 'category', 'caller', 'created'].forEach((key) => current.run(`hdQueueColumn('${key}', true)`));
  current.advance();
  assert.equal(current.coachStep(), 1);
  const resumed = sim(launchUrl(false), { local: current.local });
  assert.equal(resumed.coachStep(), 1, 'same step after a relaunch');
  assert.deepEqual(plain(resumed.run('hdState.queueView.columns')), ['priority', 'sla', 'category', 'caller', 'created']);
}

/* ------------------------------------------------- the portal and the sheet */

const portal = loadPortal();
const prun = (code) => vm.runInContext(code, portal);
portal.render = () => {};
const LAB21 = 'lab-its-10-priority-queue';

function testPortalAndSheet(work) {
  const clean = prun('itsCleanCoachWork')(work);
  assert.ok(clean, 'the work is kept');
  assert.equal(clean.tickets.length, 7);
  // Part B's work survives the cleaner, and the course page accepts it as done.
  const starter = clean.tickets.find((t) => t.id === 'HD-2276');
  assert.deepEqual([starter.console.checklist.ticked, starter.console.purchase.number, starter.console.tasks[0].kb], [['laptop'], 'RITM0010168', 'KB-0125']);
  assert.equal(starter.notes.length, 1);
  assert.ok(!clean.tickets.filter((t) => t !== starter).some((t) => ['assets', 'checklist', 'purchase', 'tasks'].some((key) => key in t.console)), 'no asset keys on Part A work');
  assert.equal(prun('its10Lab1Complete')(clean), true);
  assert.deepEqual(clean.workOrder, work.workOrder);
  const luis = clean.tickets.find((t) => t.id === 'HD-2160');
  assert.deepEqual([luis.number, luis.console.parent, luis.console.matrix.priority], ['INC0010160', 'HD-2159', 'P2']);
  assert.equal(luis.writing.description, REWRITE_DESC);
  assert.deepEqual(luis.console.rewriteMissing, []);
  assert.equal(clean.tickets.find((t) => t.id === 'SR-2161').console.request.approval, 'Approved');
  assert.deepEqual(clean.tickets.find((t) => t.id === 'HD-2159').console.kbAttached, ['KB-0063']);
  // Unknown keys are dropped; a Module 1 snapshot gains no new keys.
  const extra = JSON.parse(JSON.stringify(work));
  extra.tickets[0].console.matrix.secret = 'x'; extra.tickets[0].answer = 'x';
  const kept = prun('itsCleanCoachWork')(extra).tickets[0];
  assert.equal(kept.answer, undefined); assert.equal(kept.console.matrix.secret, undefined);
  const m01 = prun('itsCleanCoachWork')({ version: 1, tickets: [{ id: 'HD-2150', status: 'Resolved', console: { kbSearches: [] } }] }).tickets[0];
  assert.ok(!['matrix', 'request', 'parent', 'kbAttached'].some((key) => key in m01.console), 'no Module 2 keys on Module 1 work');
  assert.ok(!('writing' in m01) && !('number' in m01));

  const sheet = prun('AdminSubmissionSheet');
  const row = { id: 'm02g-1', lab_key: LAB21, track_code: 'HDESK', student_id: 'synthetic', score: null, pass_threshold: 70, completed_at: '2026-11-19T15:00:00Z', result: { source: 'mnt-coach-complete', work: clean } };
  const built = sheet.evaluate(row);
  const ids = plain(built.sections.map((s) => s.id));
  assert.deepEqual(ids, ['queue-work-order', ...['HD-2158', 'HD-2159', 'HD-2160', 'SEC-2163', 'HD-2162', 'SR-2161', 'HD-2276'].map((id) => `queue-${id.toLowerCase()}`)]);
  // Part B's section has no checks: it only shows what was recorded.
  built.sections.filter((s) => s.id !== 'queue-hd-2276').forEach((s) => assert.equal(s.status, 'pass', s.id));
  const html = sheet.render(row);
  assert.match(html, /NS-LT-0468 · Jada Whitcomb/);
  [REWRITE_DESC, 'Wireless mouse pointer freezes: replace the batteries first', 'told the Service Desk lead at 08:37', 'Our collaboration team is working on it'].forEach((text) => assert.ok(html.includes(text.replace(/"/g, '&quot;')) || html.includes(text), `the sheet shows: ${text}`));
  assert.match(html, /1\. INC0010158/);
  assert.doesNotMatch(html, /Priority decision|Priority justification/);
  // A rough run: wrong priority, no link, order not checked.
  const rough = JSON.parse(JSON.stringify(clean));
  const sam = rough.tickets.find((t) => t.id === 'HD-2158');
  sam.console.matrix = { ...sam.console.matrix, impact: '2', urgency: '2', priority: 'P3' };
  rough.tickets.find((t) => t.id === 'HD-2160').console.parent = '';
  rough.workOrderResult = 'INC0010162 is out of place. Move it up, above INC0010161.';
  const roughSheet = sheet.evaluate({ ...row, id: 'm02g-2', result: { ...row.result, work: rough } });
  ['queue-work-order', 'queue-hd-2158', 'queue-hd-2160'].forEach((id) => assert.notEqual(roughSheet.sections.find((s) => s.id === id).status, 'pass', id));
  // The resolution notes the student wrote show in full.
  assert.ok(html.includes('Priya put new batteries in the wireless mouse; the pointer no longer freezes.'), 'resolution notes shown');
  // A request with no triage recorded fails its triage checks.
  const untriaged = JSON.parse(JSON.stringify(clean));
  const amir = untriaged.tickets.find((t) => t.id === 'SR-2161');
  amir.console.matrix = { ...amir.console.matrix, impact: '', urgency: '', priority: '' };
  assert.equal(sheet.evaluate({ ...row, id: 'm02g-4', result: { ...row.result, work: untriaged } }).sections.find((s) => s.id === 'queue-sr-2161').status, 'fail');
  // An attempt saved under the old coach keeps the P1 sheet.
  const oldRow = { ...row, id: 'm02g-3', result: { source: 'mnt-coach-complete', work: { version: 1, tickets: [{ id: 'SEC-2114', priority: 'P1', notes: [{ author: 'Riley Morgan', time: '10:00', text: 'P1: possible compromise.' }] }] } } };
  assert.ok(sheet.evaluate(oldRow).sections.some((s) => s.id === 'priority-sec-2114'));
}

/* ------------------------------------------- nothing from the graded queue */

// The graded Prove It queue lives only in HD_PROVE_SHIFTS['its-10'] (built
// 2026-11-20), the last block of ui/helpdesk-data.js. Its ticket numbers are
// a range, so this file names none of its requesters or story words (not even
// as hashes: a short hash of a word can be reversed). The scan skips that one
// block and checks that the graded tickets are there and in no Practice set.
// It no longer scans Practice text for graded words or names: that was the
// price of removing the hashes, so keep graded story text out of Practice
// content in review.
const PROVE_QUEUE_START = "\n  'its-10': {";
function outsideProveQueue(file, source) {
  if (file !== 'ui/helpdesk-data.js') return source;
  const shifts = source.indexOf('const HD_PROVE_SHIFTS');
  const start = source.indexOf(PROVE_QUEUE_START, shifts);
  assert.ok(shifts > -1 && start > shifts, 'the queue Prove shift is inside HD_PROVE_SHIFTS');
  assert.ok(/^\s*},?\s*};\s*$/.test(source.slice(source.lastIndexOf('\n  },', source.length))), 'the queue Prove shift is the last block in the file');
  return source.slice(0, start);
}
const GRADED_NUMBERS = [];
for (let n = 2137; n <= 2142; n += 1) ['HD', 'SR', 'SEC'].forEach((p) => GRADED_NUMBERS.push(`${p}-${n}`, `INC00${10000 + n}`));

function testNothingFromTheGradedQueue() {
  // Every file this part writes, and every committed Help Desk file.
  const files = ['ui/helpdesk-data.js', 'ui/helpdesk-coaches.js', 'ui/helpdesk.js', 'portal/admin-sheets/hdesk.js', 'portal/it-support-shared.js', 'portal/it-support-module-10.js',
    'tests/hdesk-m02-guided-lab.test.js', 'tests/hdesk-m02-practice-tickets.test.js', 'tests/hdesk-m02-console-features.test.js'];
  for (const file of files) {
    const source = outsideProveQueue(file, fs.readFileSync(path.join(ROOT, file), 'utf8'));
    GRADED_NUMBERS.forEach((id) => assert.ok(!new RegExp(`\\b${id}\\b`).test(source), `${file} has no graded ticket number`));
  }
  // Module 2's own content: its tickets, KB articles and coach text.
  const tab = sim(launchUrl());
  // The graded tickets are the queue Prove shift's six, all from the range.
  const proveIds = JSON.parse(tab.run("JSON.stringify(HD_PROVE_SHIFTS['its-10'].tickets.map((t) => t.id))"));
  assert.equal(proveIds.length, 6, 'the queue Prove shift has six tickets');
  proveIds.forEach((id) => assert.ok(GRADED_NUMBERS.includes(id), 'each queue Prove ticket is a graded ticket'));
  assert.ok(!JSON.stringify(tab.run('JSON.stringify(HD_TICKET_TEMPLATES.map((t) => t.id))')).match(/-21(3[7-9]|4[0-2])\b/), 'no graded ticket is a Practice ticket');
  // Structural guard in place of the word and name hashes: no graded ticket id
  // is in any coached set, Practice set or ticket template, so a graded ticket
  // can never be shown or coached outside the Prove It shift. (The id range
  // check above and the file scan at the top cover the other direction.)
  const sets = JSON.parse(tab.run('JSON.stringify([...Object.values(HD_COACHED_SETS), ...Object.values(HD_PRACTICE_SETS)].map((s) => s.tickets))'));
  assert.ok(sets.length > 0, 'the coached and Practice sets were read');
  sets.flat().forEach((id) => assert.ok(!proveIds.includes(id), `${id} is a graded ticket in a coached or Practice set`));
  const templateIds = JSON.parse(tab.run('JSON.stringify(HD_TICKET_TEMPLATES.map((t) => t.id))'));
  proveIds.forEach((id) => assert.ok(!templateIds.includes(id), `${id} is a graded ticket in the shared templates`));
}

/* ------------------------------------------- coach hints and wording fixes */

// A stand-in for the coach bar's "your move" label, to read the missing line.
function fakeBar(tab) {
  const bar = { children: [], appendChild(el) { this.children.push(el); }, querySelector(sel) { return sel === '[data-hd-missing]' ? this.children[0] || null : null; } };
  tab.ctx.document.querySelector = (sel) => (sel === '.coach-bar-waiting' ? bar : null);
  tab.ctx.document.createElement = () => ({ style: {}, textContent: '', setAttribute() {} });
  return () => (bar.children[0] ? bar.children[0].textContent : '');
}
const coachStep = (tab, n) => tab.run(`MODULE_COACHES.find((c) => c.id === 'hd-m10').steps[${n}]`);
const stepCheck = (tab, n) => tab.run(`MODULE_COACHES.find((c) => c.id === 'hd-m10').steps[${n}].check()`);

function testStepTwoSaysWhatIsMissing() {
  const tab = sim(launchUrl());
  const hint = fakeBar(tab);
  const step = coachStep(tab, 1);
  assert.match(step.instruction, /oldest/);
  assert.match(step.instruction, /INC0010161/);
  assert.match(step.instruction, /Assign to Me/);
  assert.match(step.target, /data-hd-field="ci"/, 'the Configuration item field is boxed like the others');
  assert.equal(stepCheck(tab, 1), false);
  assert.equal(hint(), 'Still missing: INC0010161 needs Assign to Me, Category, Configuration item, Impact and Urgency (and 5 more tickets).');
  tab.triage('HD-2158', 'Network', 'Wi-Fi', 'NS-LT-0188', '1', '1');
  stepCheck(tab, 1);
  assert.doesNotMatch(hint(), /INC0010158/);
  assert.match(hint(), /^Still missing: INC0010161 needs Assign to Me, Category, Configuration item, Impact and Urgency \(and 4 more tickets\)\.$/);
  [['HD-2159', 'Floor 3 Wi-Fi'], ['HD-2160', 'NS-LT-0154'], ['HD-2162', 'NS-LT-0094'], ['SEC-2163', 'NS-LT-0042']].forEach(([id, ci]) => tab.triage(id, 'Network', 'Wi-Fi', ci, '3', '3'));
  assert.equal(stepCheck(tab, 1), false, 'the request is the one still missing');
  assert.match(hint(), /^Still missing: INC0010161 needs Assign to Me, Category, Configuration item, Impact and Urgency\.$/);
  // Assigned and rated, but never given to the technician: only Assign to Me is missing.
  tab.run("hdSetClassification('SR-2161', 'category', 'Request'); hdSetClassification('SR-2161', 'subcategory', 'Hardware'); hdSetClassification('SR-2161', 'ci', 'NS-LT-0145'); hdSetImpact('SR-2161', 'impact', '3'); hdSetImpact('SR-2161', 'urgency', '3')");
  assert.equal(stepCheck(tab, 1), false, 'fields alone do not pass the step');
  assert.match(hint(), /^Still missing: INC0010161 needs Assign to Me\.$/);
  tab.assign('SR-2161');
  assert.equal(stepCheck(tab, 1), true, 'Assign to Me was the last thing missing');
  tab.run("hdTicketById('SR-2161').assignedTechnician = 'Unassigned'");
  // A request that is already converted counts, even if it were missing a part.
  tab.run("const t = hdTicketById('SR-2161'); t.cancelReason = 'Converted'; t.request = { number: 'RITM0010161' };");
  assert.equal(stepCheck(tab, 1), true);
  assert.equal(hint(), '');
}

function testConvertedRequestKeepsItsTriageAndNote() {
  const tab = sim(launchUrl());
  tab.triage('SR-2161', 'Request', 'Hardware', 'NS-LT-0145', '3', '3');
  tab.run("hdConvertSet('SR-2161', 'item', 'Wireless headset'); hdConvertToRequest('SR-2161')");
  assert.equal(tab.run("hdTicketById('SR-2161').cancelReason"), 'Converted');
  assert.equal(tab.run("hdTicketById('SR-2161').priority"), 'P5');
  assert.equal(tab.run("hdClassification(hdTicketById('SR-2161')).ci"), 'NS-LT-0145');
  assert.match(tab.open('SR-2161'), /data-hd-priority-coach="match"/, 'the coach note stays on the converted request');
}

function testEveryTicketShowsItsContactType() {
  const tab = sim(launchUrl());
  QUEUE.forEach((id) => {
    const type = tab.run(`hdClassification(hdTicketById('${id}')).contactType`);
    assert.ok(['Phone', 'Email', 'Self-service', 'Walk-in', 'Chat'].includes(type), `${id} shows a contact type`);
    assert.match(tab.open(id), new RegExp(`data-hd-field="contactType"[^>]*>\\s*<option value="">Choose…</option>[\\s\\S]*?<option selected>${type}</option>`));
  });
}

function testStepSixSaysWhatIsMissingAndNoteComesFirst() {
  const tab = sim(launchUrl());
  const hint = fakeBar(tab);
  const step = coachStep(tab, 5);
  assert.ok(step.instruction.indexOf('work note') < step.instruction.indexOf('Assignment group'), 'the note comes before the group');
  assert.match(step.body, /All incidents/, 'it says how to find the ticket again');
  assert.equal(stepCheck(tab, 5), false);
  assert.equal(hint(), 'Still missing: set Category to Security; add a work note; set Assignment group to Security Operations (SOC) and click Assign to Group.');
  tab.triage('SEC-2163', 'Security', 'Suspicious email', 'NS-LT-0042', '2', '1');
  tab.note('SEC-2163', SEC_NOTE);
  stepCheck(tab, 5);
  assert.equal(hint(), 'Still missing: set Assignment group to Security Operations (SOC) and click Assign to Group.');
  tab.run("hdMatrixAssignGroup('SEC-2163', 'Security Operations (SOC)')");
  assert.equal(stepCheck(tab, 5), true);
  assert.equal(hint(), '');
  // The other way round still passes, and the ticket stays reachable.
  const other = sim(launchUrl());
  other.triage('SEC-2163', 'Security', 'Suspicious email', 'NS-LT-0042', '2', '1');
  other.run("hdMatrixAssignGroup('SEC-2163', 'Security Operations (SOC)')");
  assert.equal(stepCheck(other, 5), false, 'no note yet');
  assert.match(other.run("hdQueueListTickets('all').map((t) => t.id).join()"), /SEC-2163/, 'All incidents still lists it');
  // Any note used to pass. A vague one now names what it lacks.
  const hintOther = fakeBar(other);
  other.note('SEC-2163', 'Looks suspicious, please check.');
  assert.equal(stepCheck(other, 5), false, 'a vague note does not pass');
  assert.match(hintOther(), /^Still missing: the work note needs the sender’s address, the attachment name \(Invoice_8841\), what Maya clicked \(Enable content\), when Maya clicked it and which laptop \(NS-LT-0042\)\.$/);
  // Reworded and split across two notes: the indicators still count.
  other.note('SEC-2163', 'Maya got a mail from accounts@brightfield-supply.example with Invoice_8841.');
  assert.equal(stepCheck(other, 5), false);
  assert.match(hintOther(), /^Still missing: the work note needs what Maya clicked \(Enable content\), when Maya clicked it and which laptop \(NS-LT-0042\)\.$/);
  other.note('SEC-2163', 'She clicked ENABLE CONTENT at 8.20 on NS-LT-0042.');
  assert.equal(stepCheck(other, 5), true, 'reworded, split notes pass');
  assert.equal(hintOther(), '');
}

function testSlaBadgeNamesTheTarget() {
  const tab = sim(launchUrl());
  tab.impact('HD-2158', '1', '1');
  const before = tab.run("hdSlaBadge(hdTicketById('HD-2158'))");
  assert.match(before, /Respond in \d+ (min|h)/);
  assert.doesNotMatch(before, /<small/, 'the word is not tiny grey text');
  tab.run("hdMatrixRespond(hdTicketById('HD-2158'))");
  assert.match(tab.run("hdSlaBadge(hdTicketById('HD-2158'))"), /Resolve in \d+ (min|h)/);
  assert.equal(tab.run("hdSlaLeftText(17)"), '17 min');
  assert.equal(tab.run("hdSlaLeftText(240)"), '4 h');
  assert.equal(tab.run("hdSlaLeftText(90)"), '1 h 30 min');
  // Display only: the saved numbers are untouched.
  assert.match(tab.run("hdSlaState(hdTicketById('HD-2158')).label"), /left$/);
}

function testLab22HasAnIntro() {
  const tab = sim(launchUrl());
  const html = tab.run("hdSetIntroHtml(HD_PRACTICE_SETS['its-10'])");
  ['INC0010155', 'INC0010412', 'INC0010377', 'Check my work'].forEach((text) => assert.ok(html.includes(text), `intro says ${text}`));
  assert.equal(tab.run("hdSetIntroHtml(HD_PRACTICE_SETS['its-11'])"), '', 'other sets show no intro');
}

function testStepFourNeedsAllEightParts() {
  const tab = sim(launchUrl());
  const hint = fakeBar(tab);
  const step = coachStep(tab, 3);
  ['who', 'where', 'what', 'since when', 'who else is affected', 'business impact', 'what was tried', 'parent ticket'].forEach((part) => assert.ok(step.instruction.includes(part), `step text lists ${part}`));
  assert.match(step.instruction, /8 things/);
  assert.deepEqual(plain(tab.run("hdConsole(hdTicketById('HD-2160')).rewrite.checks.map((c) => c.part)")),
    ['who', 'where', 'what', 'since when', 'who else is affected', 'the business impact', 'what was tried', 'the parent ticket number']);
  // The old five-part rewrite is not enough.
  const FIVE = 'Luis Ortega, Sales, floor 3. Wi-Fi says "No internet" since 08:15. Sales is affected: INC0010159.';
  tab.run("hdLinkParent('HD-2160', 'HD-2159')");
  tab.impact('HD-2160', '1', '2');
  tab.input('hd-rewrite-short', 'Wi-Fi no internet – Luis Ortega – Sales floor 3'); tab.input('hd-rewrite-desc', FIVE);
  tab.run("hdRewriteSave('HD-2160')");
  assert.equal(stepCheck(tab, 3), false);
  assert.equal(hint(), 'Still missing: the rewrite needs the business impact and what was tried.');
  // Each part, left out alone, is named and blocks the step.
  const cases = {
    'who': ['Wi-Fi no internet – floor 3', FIVE.replace('Luis Ortega, ', '')],
    'where': ['Wi-Fi no internet – Luis Ortega', FIVE.replace('floor 3', 'the office')],
    'since when': ['Wi-Fi no internet – Luis Ortega – floor 3', FIVE.replace('since 08:15', 'today')],
    'who else is affected': ['Wi-Fi no internet – Luis Ortega – floor 3', FIVE.replace('Sales is affected', 'It is bad')],
    'the parent ticket number': ['Wi-Fi no internet – Luis Ortega – floor 3', FIVE.replace(': INC0010159', '')],
  };
  const full = 'Luis Ortega, Sales, floor 3. Wi-Fi says "No internet" since 08:15. Everyone in Sales on the floor is affected, parent INC0010159. Client calls start at 10:00. He turned Wi-Fi off and on.';
  assert.deepEqual(plain(tab.run(`hdRewriteMissing(hdConsole(hdTicketById('HD-2160')).rewrite.checks, 'Wi-Fi no internet – Luis Ortega – floor 3', ${JSON.stringify(full)})`)), []);
  Object.entries(cases).forEach(([part, [short, desc]]) => {
    const miss = plain(tab.run(`hdRewriteMissing(hdConsole(hdTicketById('HD-2160')).rewrite.checks, ${JSON.stringify(short)}, ${JSON.stringify(desc)})`));
    assert.ok(miss.includes(part), `${part} is named when left out (got ${miss.join(', ')})`);
  });
  // 2026-12-05 wording edges (CodeRabbit on PR #234): a part is not met by text
  // that only looks like it, and an equal way of saying it still counts.
  const TITLE = 'Wi-Fi no internet – Luis Ortega – Sales floor 3';
  const missingFor = (short, desc) => plain(tab.run(`hdRewriteMissing(hdConsole(hdTicketById('HD-2160')).rewrite.checks, ${JSON.stringify(short)}, ${JSON.stringify(desc)})`));
  assert.ok(missingFor(TITLE, full.replace('since 08:15', 'today')).includes('since when'), 'the client-call time is not the time the fault started');
  assert.deepEqual(missingFor(TITLE, full.replace('since 08:15', 'since about 08:15')), [], 'since about 08:15 still counts');
  assert.ok(missingFor(TITLE, full.replace('Everyone in Sales on the floor is affected', 'Please fix it')).includes('who else is affected'), 'the Sales floor 3 title alone does not name who else is affected');
  assert.deepEqual(missingFor(TITLE, full.replace('He turned Wi-Fi off and on.', 'He switched Wi-Fi off and back on; the result was unchanged.')), [], 'switched off and back on counts as what was tried');
  assert.ok(missingFor(TITLE, full.replace('He turned Wi-Fi off and on.', 'The result was the same.')).includes('what was tried'), 'no action tried is still named');
  tab.input('hd-rewrite-short', 'Wi-Fi no internet – Luis Ortega – Sales floor 3'); tab.input('hd-rewrite-desc', full);
  tab.run("hdRewriteSave('HD-2160')");
  assert.equal(stepCheck(tab, 3), true);
  assert.equal(hint(), '');
}

function testOlderFiveCheckRewriteDoesNotPass() {
  // A run saved with a rewrite that had every old part but not the new ones.
  const tab = sim(launchUrl());
  tab.run("hdLinkParent('HD-2160', 'HD-2159')");
  tab.impact('HD-2160', '1', '2');
  tab.run("hdConsoleState(hdTicketById('HD-2160')).rewrite = { short: 'Wi-Fi no internet – Luis Ortega – Sales floor 3', description: 'Luis Ortega, floor 3, Wi-Fi no internet since 08:15, all of Sales affected.', missing: [], saves: 1 }");
  assert.equal(stepCheck(tab, 3), false, 'the saved empty missing list is not trusted');
}

const tests = [
  testTheLabOpensOnItsOwnSet, testKnowledgeArticlesAreFound, testPriorityNoteOnEachTicket,
  testStepsPassOutOfOrder, testOldWalkthroughStartsFresh, testNothingFromTheGradedQueue,
  testStepTwoSaysWhatIsMissing, testConvertedRequestKeepsItsTriageAndNote, testEveryTicketShowsItsContactType, testStepSixSaysWhatIsMissingAndNoteComesFirst,
  testSlaBadgeNamesTheTarget, testLab22HasAnIntro, testStepFourNeedsAllEightParts, testOlderFiveCheckRewriteDoesNotPass,
  testPartBJoinsAfterPartA, testPartBStopsAndChecks, testPartBPassesAndChecksAgainAtTheEnd,
];
let failed = 0;
for (const test of tests) {
  try { test(); console.log(`ok   ${test.name}`); } catch (error) { failed += 1; console.error(`FAIL ${test.name}\n${error.stack}`); }
}
try { const work = testWalkthroughEndToEnd(); console.log('ok   testWalkthroughEndToEnd'); testPortalAndSheet(work); console.log('ok   testPortalAndSheet'); } catch (error) { failed += 1; console.error(`FAIL walkthrough or sheet\n${error.stack}`); }
if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log(`hdesk-m02-guided-lab: all ${tests.length + 2} passed`);
