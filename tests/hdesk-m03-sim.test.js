'use strict';
// Help Desk Module 3 (key its-11), added 2026-12-28: Guided Lab Part B, the
// desk visit on HD-2288 (shown as INC0010588), and what parts=2 adds.
//
//   - Without parts=2 the lab, its coach and the practice set are as before.
//   - With parts=2 the coach walks Part A and then the thirteen Part B steps,
//     through each stop: the wrong clothes, Arrive before the late note, a
//     flagged word and a warm handoff the ticket did not need.
//   - The clock: 1:35, 1:50 at the notice, 2:15 on arrival, then two days on.
//   - A lab saved before parts=2 gains the visit and keeps its work, and a tab
//     without parts=2 does not wipe it.
//   - Older tickets show none of the new controls.
//
// The simulator runs in a Node vm with a small fake DOM. Synthetic data only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UI = path.join(__dirname, '..', 'ui');
const SCRIPTS = ['coach-data.js', 'helpdesk-data.js', 'helpdesk.js', 'coach.js', 'helpdesk-coaches.js'];
const SOURCES = SCRIPTS.map((name) => [name, fs.readFileSync(path.join(UI, name), 'utf8')]);
const SIM_URL = 'https://academy.test/sim/';
const STUDENT = 'student-m03s0001';
const A = 'HD-2164';
const B = 'HD-2288';
const DESK2 = 'Desktop Support (Tier 2)';
const plain = (value) => JSON.parse(JSON.stringify(value));
const labUrl = (extra = '', restart = true) => `${SIM_URL}?coach=hd-m11${restart ? '&restart=1' : ''}${extra}&student=${STUDENT}#/helpdesk/tickets`;

const store = () => {
  const map = new Map();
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

// One browser tab, as tests/hdesk-m03-guided-lab.test.js builds it.
function sim(url, { local = store(), session = store() } = {}) {
  const u = new URL(url);
  const location = { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash };
  const byId = new Map();
  const loaded = [];
  const toasts = [];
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
    opener: null, closed: false, close() {}, focus() {}, confirm: () => true,
    addEventListener() {}, removeEventListener() {},
    toast: (text) => toasts.push(text),
    render: () => { if (typeof ctx.coachAfterRender === 'function') ctx.coachAfterRender(); },
    escHtml: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    VIEWS: new Proxy({}, { get: (views, route) => views[route] || (() => '') }),
    PORTALS: [], CLOUD_NAV: [], NAV: {}, PORTAL_CONTEXT: {}, CLOUD_HIGHLIGHT: {}, CLOUD_APP_ROUTE: {},
    __now: 5000000,
  };
  ctx.window = ctx;
  ctx.navigate = (hash) => { location.hash = hash; ctx.render(); };
  vm.createContext(ctx);
  for (const [name, source] of SOURCES) {
    vm.runInContext(source, ctx, { filename: name });
    if (name === 'helpdesk.js') vm.runInContext('hdNowMs = () => __now;', ctx);
  }
  ctx.render();
  loaded.forEach((fn) => fn());
  const run = (code) => vm.runInContext(code, ctx);
  const j = JSON.stringify;
  const input = (id, value) => { const el = element(id); el.value = value; byId.set(id, el); };
  const click = (action) => byId.get('coach-panel').listeners.click({ target: { closest: () => ({ dataset: { coach: action } }) } });
  const tab = {
    ctx, toasts, local, session, run, input,
    later: (ms) => { ctx.__now += ms; },
    lastToast: () => toasts[toasts.length - 1] || '',
    open: (id) => { run(`hdState.selectedTicketId = ${j(id)}`); return run("VIEWS['helpdesk/ticket']()"); },
    choose: (id, choice) => run(`hdCallChoose(${j(id)}, ${j(choice)})`),
    action: (id, action) => run(`hdConsoleAction(${j(id)}, ${j(action)})`),
    note: (id, text) => { input('hd-note-input', text); run(`hdAddNote(${j(id)})`); },
    comment: (id, text) => { input('hd-comment-input', text); run(`hdAddComment(${j(id)})`); },
    followUp: (id, value) => { input('hd-follow-up-input', value); run(`hdFollowUpSet(${j(id)})`); },
    clock: (id) => run(`hdShiftNow(hdTicketById(${j(id)})).toISOString()`),
    stepCount: () => run("MODULE_COACHES.find((c) => c.id === 'hd-m11').steps.length"),
    coachStep: () => (JSON.parse(session.getItem('mnt.coach.state') || 'null') || {}).step,
    advance: () => {
      for (;;) {
        const before = tab.coachStep();
        if (before === undefined || before >= tab.stepCount() - 1) return before;
        click('next');
        if (tab.coachStep() === before) return before;
      }
    },
  };
  return tab;
}

// Part A in short (tests/hdesk-m03-guided-lab.test.js checks it step by step).
function partA(tab) {
  tab.open(A);
  tab.choose(A, 'greeting');
  tab.run(`hdSetClassification('${A}', 'contactType', 'Phone')`);
  tab.input('hd-intake-caller', 'Wes Turner'); tab.input('hd-intake-callback', 'ext. 4577');
  tab.run(`hdIntakeSave('${A}')`);
  tab.later(20000); tab.open(A);
  tab.choose(A, 'empathy');
  ['when', 'changed', 'impact'].forEach((q) => tab.run(`hdChatAsk('${A}', '${q}')`));
  tab.run(`hdSetClassification('${A}', 'category', 'Hardware'); hdSetClassification('${A}', 'subcategory', 'Laptop'); hdSetClassification('${A}', 'ci', 'NS-LT-0236')`);
  tab.run(`hdSetImpact('${A}', 'impact', '3'); hdSetImpact('${A}', 'urgency', '1')`);
  tab.run(`hdHoldAsk('${A}'); hdHoldStart('${A}'); hdEvidenceOpen('${A}', 'device-health'); hdKbOpen('${A}', 'KB-0067'); hdHoldReturn('${A}')`);
  tab.input('hd-explain-input', 'Your laptop’s storage is wearing out. Our desktop team will repair it, and your files are safe.');
  tab.run(`hdExplainCheck('${A}')`);
  tab.run(`hdMatrixAssignGroup('${A}', ${JSON.stringify(DESK2)})`);
  tab.note(A, 'Reported: laptop very slow since Monday. Tried: Device health shows a disk warning. Result: needs a hands-on repair. Next action: Desktop Support replaces the disk today.');
  tab.run(`hdWarmHandoff('${A}')`);
  tab.comment(A, 'Hi Wes, the desktop team has your laptop. I will update you by 11:30. – Riley');
  tab.followUp(A, '2026-08-19T11:30');
  tab.run(`hdFollowUpGo('${A}')`);
  tab.comment(A, 'Hi Wes, the desktop team has your laptop next. I will update you again by 1:00. – Riley');
  tab.advance();
  assert.equal(tab.coachStep(), 8, 'Part A done: the coach is on the first Part B step');
}

const MODEL_EXPLAIN = 'Siobhan, three keys on your keyboard have worn out. I can’t repair it here, so our desktop team will send it to the maker. That takes about 7 business days. The loaner on your desk is yours to use until it comes back.';
const MODEL_NOTE = 'Reported: Dr. Siobhan Kerrigan, Executive Office, desk PC NS-WS-0463: the 4, 5 and 6 keys on her ErgoSplit keyboard’s number pad do nothing, in every program, since Monday. She types figures all day.\nTried: visited her office at 2:15 (told her before 2:00 that I would be late). Connected a loaner keyboard: every key works on her PC, so the fault is her keyboard. Desktop Support gave about 7 business days for a repair. Offered a repair with a loaner, or a standard replacement today: she chose the repair.\nResult: she is working on the loaner. Her keyboard is with me at the Service Desk for collection.\nNext action: Desktop Support sends the ErgoSplit keyboard for repair and returns it to office 5-12. Service Desk checks in with her in two days.';
const MODEL_COMMENT = 'Hi Siobhan, thank you for your time today. Three keys on your keyboard have worn out, so our desktop team is sending it for repair. They expect that to take about 7 business days. The loaner keyboard on your desk is yours until yours comes back. You don’t need to do anything. I’ll check in with you in two days to make sure the loaner is working well. – Riley, Northstar Service Desk';
const MODEL_CHECKIN = 'Hi Siobhan, I’m checking in on the loaner keyboard. Is it working well for you, and is there anything else you need while yours is being repaired? – Riley';

function testWithoutPartsAsBefore() {
  const tab = sim(labUrl());
  assert.equal(tab.run('hdState.ticketSet'), 'its-11-guided');
  assert.deepEqual(plain(tab.run('hdState.tickets.map((t) => t.id)')), [A]);
  assert.equal(tab.stepCount(), 9);
  assert.equal(tab.run("MODULE_COACHES.find((c) => c.id === 'hd-m11').name"), 'Guided Lab: a frustrated caller');
  assert.ok(!tab.run("hdKbArticles().some((a) => a.id === 'KB-0130')"));
  const practice = sim(`${SIM_URL}?practice=its-11&student=${STUDENT}#/helpdesk/tickets`);
  assert.deepEqual(plain(practice.run('hdState.tickets.map((t) => t.id).sort()')), ['HD-2165', 'HD-2166', 'HD-2167']);
  const shared = sim(`${SIM_URL}#/helpdesk/tickets`);
  assert.ok(!shared.run('hdState.tickets.map((t) => t.id)').some((id) => /^HD-22(88|89|90)$/.test(id)));
}

function testDeskVisitWalkthrough() {
  const tab = sim(labUrl('&parts=2'));
  assert.equal(tab.run('hdState.ticketSet'), 'its-11-guided-ab');
  assert.equal(tab.stepCount(), 22, '8 steps, 13 Part B steps, Finish');
  partA(tab);
  const step = (n, what) => { tab.advance(); assert.equal(tab.coachStep(), n, what); };
  const call = () => (tab.open(B).match(/data-hd-call="([^"]*)"/) || [])[1];

  // B1: 1:35, the wrong clothes first.
  let html = tab.open(B);
  assert.equal(tab.clock(B), '2026-08-19T13:35:00.000Z');
  assert.match(html, /<strong>In-Person Visit<\/strong><span class="muted">Dr\. Siobhan Kerrigan<\/span>/);
  assert.doesNotMatch(html, /data-hd-mood|on the line|What You See|Keyboard Test/);
  assert.match(html, /Self-service/);
  assert.match(html, /placeholder="Hi Dr\. Kerrigan, …"/);
  tab.run(`hdAssignTicket('${B}')`);
  tab.run(`hdSetClassification('${B}', 'category', 'Hardware'); hdSetClassification('${B}', 'subcategory', 'Keyboard / mouse'); hdSetClassification('${B}', 'ci', 'NS-WS-0463')`);
  tab.run(`hdSetImpact('${B}', 'impact', '2'); hdSetImpact('${B}', 'urgency', '2')`);
  assert.equal(tab.run(`hdTicketById('${B}').priority`), 'P3');
  tab.run(`hdKbOpen('${B}', 'KB-0130'); hdEvidenceOpen('${B}', 'visit')`);
  tab.choose(B, 'casual');
  assert.match(tab.open(B), /Read the Visit Details card again/);
  step(8, 'Business Casual does not pass');
  tab.choose(B, 'formal');
  step(9, 'B1');
  assert.equal(tab.clock(B), '2026-08-19T13:50:00.000Z', 'the notice moves the clock');
  assert.match(tab.open(B), /<strong>Notices<\/strong>/);
  assert.equal(call(), 'waiting', 'the greeting waits for Arrive');

  // B2: Arrive is refused until a note with a time.
  tab.action(B, 'arrive');
  assert.match(tab.lastToast(), /Post a customer note/);
  tab.comment(B, 'Hi Dr. Kerrigan, I am running late, sorry.');
  assert.match(tab.lastToast(), /Tell her when you will be there/);
  tab.action(B, 'arrive');
  assert.equal(tab.clock(B), '2026-08-19T13:50:00.000Z', 'still refused');
  tab.comment(B, 'Hi Dr. Kerrigan, my call is running over. I will be at your office in about 15 minutes. – Riley');
  step(10, 'B2');

  // B3 and B4.
  tab.action(B, 'arrive');
  assert.equal(tab.clock(B), '2026-08-19T14:15:00.000Z');
  assert.equal(call(), 'greet');
  tab.action(B, 'silent');
  tab.choose(B, 'title');
  assert.match(tab.open(B), /Please, call me Siobhan\./);
  step(11, 'B3');
  tab.run(`hdEvidenceOpen('${B}', 'seen')`);
  assert.match(tab.open(B), /Supplier Audit: Draft, Confidential/);
  tab.choose(B, 'ask'); tab.choose(B, 'face-down');
  step(12, 'B4');

  // B5: three questions, and the Description says which keys.
  tab.choose(B, 'what'); tab.choose(B, 'every'); tab.choose(B, 'verify');
  tab.input('hd-rewrite-short', 'Number pad keys do nothing'); tab.input('hd-rewrite-desc', 'Some keys do not work.');
  tab.run(`hdRewriteSave('${B}')`);
  step(12, 'a description without the keys does not pass');
  tab.input('hd-rewrite-desc', 'The 4, 5 and 6 keys on the number pad do nothing, in every program, since Monday.');
  tab.run(`hdRewriteSave('${B}')`);
  step(13, 'B5');

  // B6 and B7: the notices arrive one after the other.
  assert.match(tab.open(B), /Your personal phone has buzzed/);
  assert.doesNotMatch(tab.open(B), /Lunch tomorrow/);
  tab.choose(B, 'pocket');
  assert.match(tab.open(B), /Lunch tomorrow/);
  tab.choose(B, 'later');
  step(14, 'B6');
  assert.match(tab.open(B), /Can you fix it today\?/);
  tab.choose(B, 'honest');
  step(15, 'B7');

  // B8: the options wait for the loaner and Desktop Support's answer.
  assert.equal(call(), 'waiting');
  tab.run(`hdEvidenceOpen('${B}', 'kbd-test')`);
  assert.match(tab.open(B), /on two USB ports/, 'the test is offered at her desk');
  tab.action(B, 'loaner');
  assert.match(tab.open(B), /Standard keyboard on NS-WS-0463: every key registers/, 'the open card changes');
  assert.equal(call(), 'waiting');
  tab.run(`hdTeamMessage('${B}', 'repair')`);
  assert.equal(call(), 'options');
  tab.choose(B, 'two');
  step(16, 'B8');

  // B9: a flagged word, then the model explanation.
  tab.input('hd-explain-input', 'I will escalate the dead keyboard.');
  tab.run(`hdExplainCheck('${B}')`);
  assert.match(tab.open(B), /She won’t know &#39;|She won’t know '/);
  step(16, 'a flagged word does not pass');
  // Every listed word stops on its own.
  for (const word of ['HID', 'USB controller', 'membrane', 'switch', 'firmware', 'RMA', 'Tier 2', 'escalate', 'escalating', 'ASAP', 'ETA', 'EOD', 'FYI', 'TBD', 'wonky', 'dead', 'toast', 'fried', 'busted', 'no worries', 'gonna', 'sec']) {
    tab.input('hd-explain-input', `We will ${word} it.`);
    tab.run(`hdExplainCheck('${B}')`);
    const shown = tab.open(B).replace(/&#39;/g, '\'');
    assert.ok(shown.includes(`She won’t know '${word}'`), `"${word}" is flagged`);
  }
  step(16, 'still not passed');
  tab.input('hd-explain-input', MODEL_EXPLAIN);
  tab.run(`hdExplainCheck('${B}')`);
  step(17, 'B9');

  // B10: a routine reassignment. The warm handoff says why it wasn't needed.
  tab.run(`hdMatrixAssignGroup('${B}', ${JSON.stringify(DESK2)})`);
  tab.run(`hdWarmHandoff('${B}')`);
  assert.match(tab.lastToast(), /Nothing here is urgent/);
  tab.note(B, MODEL_NOTE);
  step(18, 'B10');

  // B11 to B13: the note, the follow-up two days on, the teammate, the check-in.
  tab.comment(B, MODEL_COMMENT);
  assert.equal(tab.lastToast(), 'Customer note added.', 'no time check after Arrive, and no flagged word');
  tab.followUp(B, '2026-08-21T10:00');
  step(19, 'B11');
  tab.choose(B, 'stays');
  step(20, 'B12');
  tab.run(`hdFollowUpGo('${B}')`);
  assert.equal(tab.clock(B), '2026-08-21T10:00:00.000Z');
  assert.equal(tab.clock(A), '2026-08-19T11:30:00.000Z', 'Part A keeps its own clock');
  assert.doesNotMatch(tab.open(B), /The loaner works well/);
  tab.comment(B, MODEL_CHECKIN);
  assert.match(tab.open(B), /The loaner works well\. Thank you for checking\./);
  step(21, 'Finish');

  const sent = plain(tab.run("MODULE_COACHES.find((c) => c.id === 'hd-m11').collectWork()"));
  assert.deepEqual(sent.tickets.map((t) => t.id).sort(), [A, B]);
  // The course page saves the lab only when both show a kept follow-up
  // (its11Lab1Complete, portal/it-support-module-11.js).
  sent.tickets.forEach((t) => assert.ok(t.console.followUp.updated || t.console.followUp.kept, `${t.id}: the page counts its follow-up`));
}

// A lab saved before parts=2 gains the visit and keeps Part A's work; a later
// tab without parts=2 keeps the visit.
function testSavedLabGainsTheVisit() {
  const local = store();
  const before = sim(labUrl(), { local });
  before.open(A);
  before.choose(A, 'greeting');
  const after = sim(labUrl('&parts=2', false), { local, session: before.session });
  assert.equal(after.run('hdState.ticketSet'), 'its-11-guided-ab');
  assert.deepEqual(plain(after.run('hdState.tickets.map((t) => t.id).sort()')), [A, B]);
  assert.equal(after.run(`hdConsoleProgress('${A}').call.stage`), 1, 'Part A’s work is kept');
  after.open(B); after.choose(B, 'formal');
  // The visit survives a reload mid-way, and a tab without parts=2.
  const reload = sim(labUrl('&parts=2', false), { local });
  assert.match(reload.open(B), /data-hd-call="waiting"/);
  assert.equal(reload.clock(B), '2026-08-19T13:50:00.000Z');
  const old = sim(labUrl('', false), { local });
  assert.deepEqual(plain(old.run('hdState.tickets.map((t) => t.id).sort()')), [A, B]);
  assert.equal(old.clock(B), '2026-08-19T13:50:00.000Z');
}

// 3-D and 3-E, worked the model way: every "Check my work" line is met and the
// set counts both as done.
function testPracticeTickets() {
  const tab = sim(`${SIM_URL}?practice=its-11&student=${STUDENT}&parts=2#/helpdesk/tickets`);
  assert.deepEqual(plain(tab.run('hdState.tickets.map((t) => t.id).sort()')), ['HD-2165', 'HD-2166', 'HD-2167', 'HD-2289', 'HD-2290']);
  const search = (query) => tab.run(`hdKbSearchArticles(${JSON.stringify(query)}, hdKbArticles()).map((a) => a.id)`);
  assert.equal(search('badge door')[0], 'KB-0131');
  assert.equal(search('charger')[0], 'KB-0132');
  const unmet = (id) => plain(tab.run(`hdConsole(hdTicketById('${id}')).feedback.flatMap((a) => a.checks.filter((r) => !hdConsoleRule(hdTicketById('${id}'), r)).map((r) => a.area + ': ' + r.missing))`));
  const done = (id) => tab.run(`HD_PRACTICE_SET.set.done['${id}'].every((r) => hdConsoleRule(hdTicketById('${id}'), r))`);
  const triage = (id, category, subcategory, ci) => {
    tab.run(`hdSetClassification('${id}', 'category', '${category}'); hdSetClassification('${id}', 'subcategory', '${subcategory}')`);
    if (ci) tab.run(`hdSetClassification('${id}', 'ci', '${ci}')`);
    tab.run(`hdSetImpact('${id}', 'impact', '3'); hdSetImpact('${id}', 'urgency', '1')`);
  };

  const D = 'HD-2289';
  assert.match(tab.open(D), /Preferred language|Directory Record/);
  tab.choose(D, 'slang');
  assert.match(tab.open(D), /Sorry, I do not understand/);
  tab.choose(D, 'plain');
  ['reader', 'others', 'last'].forEach((q) => tab.run(`hdChatAsk('${D}', '${q}')`));
  tab.run(`hdKbOpen('${D}', 'KB-0131')`);
  triage(D, 'Facilities', 'Building access');
  tab.run(`hdTeamMessage('${D}', 'no-deadline')`);
  assert.match(tab.open(D), /Is it urgent\?/);
  tab.run(`hdTeamMessage('${D}', 'deadline')`);
  assert.match(tab.open(D), /I’ll add it by 1:00 PM/);
  tab.run(`hdMatrixAssignGroup('${D}', 'Facilities')`);
  tab.note(D, 'Reported: badge red light at the east warehouse door since yesterday. Tried: KB-0131, asked Facilities. Result: assigned to Facilities. Next action: Facilities adds the badge by 1:00 PM.');
  tab.comment(D, 'Hello Renata, our Facilities team says your badge will work by 1:00 PM (13:00) today. I will write to you at 1:15 PM (13:15). – Riley');
  tab.followUp(D, '2026-08-20T13:15');
  tab.run(`hdFollowUpGo('${D}')`);
  tab.comment(D, 'Hello Renata, does the door open now? – Riley');
  assert.match(tab.open(D), /It opens now\. Thank you very much\./);
  assert.deepEqual(unmet(D), []);
  assert.equal(done(D), true);
  // A wrong action shows as tried, in amber, and Check my work names it.
  tab.action(D, 'password');
  assert.match(tab.open(D), /callout warn[\s\S]*A badge is not a sign-in/);
  assert.equal(unmet(D).length, 1);

  const E = 'HD-2290';
  tab.open(E);
  tab.choose(E, 'powered');
  assert.match(tab.open(E), /data-hd-call="waiting"/, 'nothing is offered before he is verified');
  tab.run(`hdVerify('${E}', 'badge')`);
  tab.choose(E, 'open'); tab.choose(E, 'verify');
  tab.run(`hdKbOpen('${E}', 'KB-0132')`);
  triage(E, 'Hardware', 'Laptop', 'NS-LT-0470');
  tab.choose(E, 'both'); tab.choose(E, 'date');
  tab.note(E, 'Reported: charger left in a hotel. Tried: verified him, lent a loaner charger due August 26. Result: waiting for approval. Next action: his manager approves.');
  assert.match(tab.open(E), /<option selected>Wendell Fairweather<\/option>/);
  tab.run(`hdConvertSet('${E}', 'item', 'Laptop charger replacement'); hdConvertSet('${E}', 'replaced', '3'); hdConvertSet('${E}', 'approval', 'Requested')`);
  tab.run(`hdConvertToRequest('${E}')`);
  tab.comment(E, 'Hi Wendell, you have a loaner charger for 5 business days. – Riley');
  tab.followUp(E, '2026-08-26T10:00');
  assert.match(tab.open(E), /Follow-up: Wed 10:00 \(Aug 26\) · now Wed/, 'a week ahead shows the date');
  tab.choose(E, 'stays');
  assert.deepEqual(unmet(E), []);
  assert.equal(done(E), true);

  // Without parts=2 again, the saved set still opens.
  const old = sim(`${SIM_URL}?practice=its-11&student=${STUDENT}#/helpdesk/tickets`, { local: tab.local });
  assert.ok(old.open('HD-2165').length > 500);
}

// Each new control is off unless a ticket turns it on: one older ticket of
// each kind (phone, chat, walk-in) shows none of them.
function testOlderTicketsUnchanged() {
  const tab = sim(`${SIM_URL}#/helpdesk/tickets`);
  for (const [set, id] of [['its-11-guided', A], ['its-11-guided-ab', A], ['its-06-guided', 'HD-2197']]) {
    tab.run(`hdUseTicketSet('${set}')`);
    const html = tab.open(id);
    assert.ok(html.length > 500, `${id} renders`);
    assert.doesNotMatch(html, /In-Person Visit|hd-notices|data-hd-call="waiting"/, id);
  }
  const practice = sim(`${SIM_URL}?practice=its-11&student=${STUDENT}#/helpdesk/tickets`);
  const chat = practice.open('HD-2167');
  assert.match(chat, /<strong>Chat<\/strong><span class="muted">Sofia Martin · in the chat<\/span>/);
  assert.doesNotMatch(chat, /In-Person Visit|hd-notices/);
  // And one ticket each from Modules 1 and 5 (their keys are its-01 and its-03).
  for (const [set, id] of [['its-01', 'HD-2151'], ['its-03', 'HD-2181']]) {
    const older = sim(`${SIM_URL}?practice=${set}&student=${STUDENT}#/helpdesk/tickets`);
    const html = older.open(id);
    assert.ok(html.length > 500, `${id} renders`);
    assert.doesNotMatch(html, /In-Person Visit|hd-notices|data-hd-call="waiting"/, id);
  }
}

let failed = 0;
for (const test of [testWithoutPartsAsBefore, testDeskVisitWalkthrough, testSavedLabGainsTheVisit, testPracticeTickets, testOlderTicketsUnchanged]) {
  try {
    test();
    console.log(`ok   ${test.name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${test.name}: ${error.stack}`);
  }
}
console.log(failed ? `hdesk-m03-sim: ${failed} failed` : 'hdesk-m03-sim: all passed');
process.exit(failed ? 1 : 0);
