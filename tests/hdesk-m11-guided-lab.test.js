'use strict';
// Help Desk Module 11 (key its-09) Lab 11.15 (ui/helpdesk-coaches.js "hd-m09"):
// three parts, coached set its-09-guided.
//
//   - Part A on SEC-2135 (INC0010538): Grace Kim got a phishing email and
//     clicked nothing. whoami /groups, ask her, the mail inspector (headers,
//     Authentication-Results, the defanged link), Report phishing and alert
//     SEC-405, the message trace, her sign-in log and mailbox audit, then the
//     warm handoff to Security Operations (SOC) and a reply.
//   - Part B on SEC-2226 (INC0010539): Andre Osei's company phone NS-PH-0004
//     was stolen. Verify with KB-0099, Intune Lock (Wipe is Security
//     Operations only), his sign-in log, the handoff and a reply.
//   - Part C on HD-2232 (INC0010546) and HD-2233 to HD-2238: the floor 4 drill.
//     The queue, Propose major incident, the lead call, Add to parent for
//     HD-2233 to HD-2237 (HD-2238 left alone), Celia's three answers,
//     Monitoring, Network Operations and Facilities, the parent comment copied
//     to the children, Advance 30 minutes twice, Resolve parent and Raise problem.
//   - The coach walks A1 to A11, B1 to B5 and C1 to C9 of spec section 8.2.
//     Each step waits for real state, never a tick box.
//
// The simulator runs in a Node vm with a small fake DOM, with ui/coach.js
// loaded, as tests/hdesk-m10-guided-lab.test.js does. Synthetic data only.
process.env.TZ = 'UTC';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const UI = path.join(ROOT, 'ui');
const SCRIPTS = ['coach-data.js', 'helpdesk-data.js', 'helpdesk.js', 'coach.js', 'helpdesk-coaches.js'];
const SOURCES = SCRIPTS.map((name) => [name, fs.readFileSync(path.join(UI, name), 'utf8')]);
const PORTAL = 'https://academy.test';
const SIM_URL = `${PORTAL}/sim/`;
const STUDENT = 'student-m11g0001';
const launchUrl = (restart = true, student = STUDENT) => `${SIM_URL}?coach=hd-m09${restart ? '&restart=1' : ''}${student ? `&student=${student}` : ''}#/helpdesk/tickets`;
const plain = (value) => JSON.parse(JSON.stringify(value));
const A = 'SEC-2135';
const B = 'SEC-2226';
const P = 'HD-2232';
const KIDS = ['HD-2233', 'HD-2234', 'HD-2235', 'HD-2236', 'HD-2237'];
const ALONE = 'HD-2238';
const ALL = [A, B, P, ...KIDS, ALONE];
const SOC = 'Security Operations (SOC)';
const MSG = 'm-grace-phish';
const GRACE = 'u-1006';
const ANDRE = 'u-1108';
const PHONE = 'NS-PH-0004';
const LAST = 25; // A1 to A11, B1 to B5, C1 to C9, then Finish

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
function fakeOpener() {
  const sent = [];
  return { sent, closed: false, focus() {}, postMessage: (data, origin) => sent.push({ data: JSON.parse(JSON.stringify(data)), origin }) };
}

function sim(url, { local = store(), session = store(), opener = null } = {}) {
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
    opener, closed: false, close() { ctx.closed = true; }, focus() {}, confirm: () => true,
    addEventListener() {}, removeEventListener() {},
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
    ctx, toasts, local, session, run, input, location,
    view: (route) => run(`VIEWS[${j(route)}]()`),
    ticket: (id) => plain(run(`hdTicketById(${j(id)})`)),
    state: (id) => plain(run(`hdConsoleState(hdTicketById(${j(id)}))`)),
    open: (id) => { run(`hdSelectTicket(${j(id)})`); return run("VIEWS['helpdesk/ticket']()"); },
    triage: (id, category, subcategory, ci, impact, urgency) => run(`hdSetClassification(${j(id)}, 'category', ${j(category)}); hdSetClassification(${j(id)}, 'subcategory', ${j(subcategory)}); hdSetClassification(${j(id)}, 'ci', ${j(ci)}); hdSetImpact(${j(id)}, 'impact', ${j(impact)}); hdSetImpact(${j(id)}, 'urgency', ${j(urgency)})`),
    note: (id, text) => { input('hd-note-input', text); return run(`hdAddNote(${j(id)})`); },
    comment: (id, text) => { input('hd-comment-input', text); return run(`hdAddComment(${j(id)})`); },
    kb: (id, query, article) => { input('hd-kb-input', query); run(`hdKbSearch({ preventDefault() {} }, ${j(id)})`); run(`hdKbOpen(${j(id)}, ${j(article)})`); run(`hdKbAttach(${j(id)}, ${j(article)})`); },
    ask: (id, question) => run(`hdChatAsk(${j(id)}, ${j(question)})`),
    group: (id, group) => run(`hdMatrixAssignGroup(${j(id)}, ${j(group)})`),
    resolve: (id, notes) => {
      run(`hdMatrixTransition(${j(id)}, 'In Progress')`);
      run(`hdSetResolutionCode(${j(id)}, 'Solution provided'); hdKeepDraft(${j(id)}, 'resolution', ${j(notes)})`);
      run(`hdMatrixTransition(${j(id)}, 'Resolved')`);
    },
    ps: (command) => { input('hd-ps-input', command); run('hdRunPowerShell({ preventDefault() {} })'); return run('hdState.powershell.slice(-1)[0].text'); },
    feedback: (id) => plain(run(`hdConsoleFeedback(hdTicketById(${j(id)}))`)),
    coachState: () => JSON.parse(session.getItem('mnt.coach.state') || 'null') || {},
    coachStep: () => tab.coachState().step,
    coach: () => run("MODULE_COACHES.find((c) => c.id === 'hd-m09')"),
    advance: () => {
      const steps = tab.coach().steps.length;
      for (;;) {
        const before = tab.coachStep();
        if (before === undefined || before >= steps - 1) return before;
        click('next');
        if (tab.coachStep() === before) return before;
      }
    },
    finish: () => click('finish'),
  };
  return tab;
}
// advance() stops at the first step whose action is not done yet.
const at = (tab, step, label) => { tab.advance(); assert.equal(tab.coachStep(), step, label); };
const text = (html) => String(html).replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ');

// Notes and comments: the coach's own model text, with the four labels.
const NOTE_A = 'Reported: Grace Kim (HR) received "Mailbox deactivation notice – verify today" from "Northstar IT Service Desk" <it-support@northstar-helpdesk.example.net> at 08:12. She didn\'t click, reply or open anything; she called at 08:55.\nTried: Headers: Reply-To northstar.itdesk@freemail.example, Return-Path bounce@mailer.example-login.test; spf=fail, dkim=none, dmarc=fail. Link previewed, not opened: hxxps://northstar-verify[.]example-login[.]test/login. Grace reported it with Report phishing; the message is kept in her mailbox (alert SEC-405). Message trace: the same message to 9 other staff at 08:12. Grace\'s sign-in log: last sign-in 07:58, nothing since; mailbox audit: no rules, no changes. No account changes made.\nResult: A credential-phishing campaign to 10 staff. No sign of a click or a compromise so far.\nNext action: Security Operations (warm handoff) blocks the sender and removes the message from all 10 mailboxes. Service Desk lets Grace know when it\'s done.';
const COMMENT_A = 'Hi Grace, thank you for checking with us first. You were right: that email isn’t from us. Northstar IT never asks for your password by email. It’s reported and kept as evidence, and our security team is removing it from everyone who received it. You don’t need to do anything else; please don’t forward it. – Riley';
const NOTE_B = 'Reported: Andre Osei (Sales) says his company phone NS-PH-0004 was stolen from his car at a client site about 08:20; he noticed at 08:50 and called at 09:10 from a colleague\'s phone.\nTried: Verified per KB-0099 (employee ID; manager Omar Haddad confirmed in Teams). Intune: last check-in 08:14, compliant; remote lock sent. Wipe left to the SOC. Entra sign-in log: last sign-in 08:11 (Outlook mobile, NS-PH-0004); none since 08:20.\nResult: Phone locked at its next check-in; no sign of use since the theft.\nNext action: Security Operations (warm handoff) decides on a wipe and watches the account. Andre raises a replacement through a hardware request; Omar approves.';
const COMMENT_B = 'Hi Andre, I\'m sorry about your car. Your work phone is now locked, and nobody has signed in to your account from it since this morning. Our security team has the ticket and will decide whether to erase it remotely. For a replacement, please raise a hardware request; Omar will approve it. – Riley';
const NOTE_C = 'Reported: From 10:00, six tickets from floor 4 (Customer Service and Claims): no network, Teams calls dropped, printer offline. One more ticket in the same window (INC0010552, a password reset on floor 2) is unrelated.\nTried: Proposed a major incident; Service Desk lead called. Linked INC0010547 to INC0010551 as children. Celia\'s PC: "Network cable unplugged"; no Northstar-Corp on floor 4; floor printer offline. Monitoring: NS-SW-4F unreachable since 09:57; NS-UPS-4F on battery from 09:31, exhausted 09:57; Facilities: floor 4 comms room breaker tripped 09:31.\nResult: Floor 4\'s switch (and the access points it powers) lost power when its UPS ran out after a breaker trip. P1, two departments.\nNext action: Network Operations owns the parent; Facilities is resetting the breaker. Service Desk posts updates on the parent every 30 minutes and verifies with Celia when power is back.';
const UPDATE_1 = 'Hi everyone, the network on floor 4 is down and we are working on it. For now, please use the workaround we gave you. Our next update will be by 10:40.';
const UPDATE_2 = 'Hi everyone, the building team is resetting the power for floor 4. Please keep using the workaround for now. Our next update will be by 11:10.';
const RESOLVED_NOTES = 'Power is back on floor 4 and Celia confirmed Teams and the printer work.';
const PROBLEM = 'Floor 4 comms room: UPS ran only 26 minutes after a breaker trip';

function startLab(opener, local, session) {
  const tab = sim(launchUrl(), { opener, local, session });
  assert.equal(tab.run('hdState.ticketSet'), 'its-09-guided');
  assert.deepEqual(plain(tab.run('hdState.tickets.map((t) => t.id)')).sort(), [...ALL].sort());
  return tab;
}

/* ------------------------------------------------------------ Part A */
function partA(tab) {
  at(tab, 0, 'A1 waits');
  assert.equal(tab.run('hdState.openedTicketId'), A, 'SEC-2135 starts open');
  assert.equal(tab.run('hdShiftNow().toISOString()'), '2026-08-27T08:55:00.000Z', 'Thursday 08:55');
  tab.triage(A, 'Security', 'Phishing (reported)', 'Exchange Online', '2', '1');
  assert.equal(tab.ticket(A).priority, 'P2');
  assert.match(text(tab.open(A)), /P2/);
  at(tab, 1, 'A1 done');
  // A2: whoami /groups in the Service Desk's own PowerShell.
  const groups = tab.ps('whoami /groups');
  assert.match(groups, /NORTHSTAR\\Domain Users\s+Group/);
  assert.match(groups, /NORTHSTAR\\GG-ServiceDesk-T1\s+Group/);
  assert.doesNotMatch(groups, /Administrators/);
  at(tab, 2, 'A2 done');
  // A3: ask Grace.
  tab.open(A);
  tab.ask(A, 'clicked');
  assert.match(text(tab.open(A)), /No, I just read it and called you\./);
  at(tab, 3, 'A3 done');
  // A4: the headers.
  tab.run(`hdMailOpen('${MSG}')`);
  at(tab, 3, 'A4 waits for the inspector to be drawn');
  const inspector = text(tab.view('helpdesk/mail-inspector'));
  assert.match(inspector, /From Northstar IT Service Desk <it-support@northstar-helpdesk\.example\.net>/);
  assert.match(inspector, /Reply-To northstar\.itdesk@freemail\.example/);
  assert.match(inspector, /Return-Path bounce@mailer\.example-login\.test/);
  at(tab, 5, 'A4 and A5 done: the inspector shows the headers and Authentication-Results together');
  assert.match(inspector, /spf=fail/);
  assert.match(inspector, /dkim=none/);
  assert.match(inspector, /dmarc=fail/);
}
function partA2(tab) {
  // A6: Preview, never click.
  at(tab, 5, 'A6 waits for Preview link');
  tab.run(`hdMailPreviewLink('${MSG}', 0)`);
  const link = text(tab.view('helpdesk/mail-inspector'));
  assert.match(link, /hxxps:\/\/northstar-verify\[\.\]example-login\[\.\]test\/login/);
  assert.doesNotMatch(link, /https:\/\/northstar-verify/);
  at(tab, 6, 'A6 done');
  // A7: Report phishing and SEC-405.
  tab.run(`hdMailReport('${MSG}')`);
  assert.match(text(tab.view('helpdesk/mail-inspector')), /Reported by user · retained as evidence Thu \d\d:\d\d/);
  const alerts = text(tab.view('helpdesk/endpoint-security'));
  assert.match(alerts, /SEC-405/);
  assert.match(alerts, /Reported phishing campaign/);
  at(tab, 7, 'A7 done');
  // A8: message trace, then the alert detail.
  tab.run("hdState.cloudView = { mailTab: 'trace' }");
  tab.input('hd-trace-q', 'it-support@northstar-helpdesk.example.net');
  tab.run('hdMailTraceSearch()');
  const trace = tab.view('helpdesk/exchange-admin');
  assert.equal((trace.match(/data-hd-trace-row/g) || []).length, 10, 'a trace of 10 recipients');
  assert.equal((trace.match(/Thu 08:12/g) || []).length, 10, 'all delivered 08:12');
  assert.match(text(trace), /Grace Kim/);
  at(tab, 7, 'A8 waits for the alert');
  tab.run("hdAlertOpen('SEC-405')");
  const alert = text(tab.view('helpdesk/endpoint-security'));
  assert.match(alert, /Owner Security Operations \(SOC\)/);
  assert.match(alert, /Linked ticket INC0010538/);
  assert.match(text(tab.coach().steps[7].body), /linked to this ticket \(INC0010538\)/);
  at(tab, 8, 'A8 done');
  // A9: sign-in log, then the mailbox audit (rules and audit log).
  tab.run(`hdState.cloudView = { entraTab: 'signins', entraUser: '${GRACE}' }`);
  const signins = text(tab.view('helpdesk/entra-admin'));
  assert.match(signins, /Thu 07:58/);
  assert.match(signins, /Head office/);
  assert.match(signins, /Success/);
  assert.doesNotMatch(signins, /Thu 0[89]:|Thu 1\d:/, 'nothing since 07:58');
  at(tab, 8, 'A9 waits for the mailbox audit');
  tab.run(`hdMailOpenMailbox('${GRACE}'); hdMailBoxTab('rules')`);
  assert.match(text(tab.view('helpdesk/exchange-admin')), /No inbox rules\./);
  at(tab, 8, 'A9 waits for the Audit log');
  tab.run("hdMailBoxTab('audit')");
  const audit = text(tab.view('helpdesk/exchange-admin'));
  assert.match(audit, /MailboxLogin/);
  assert.doesNotMatch(audit, /Set-|New-InboxRule|Remove-/, 'no changes in the audit log');
  at(tab, 9, 'A9 done');
  // A10: group, note, Warm handoff.
  tab.open(A);
  tab.kb(A, 'warm handoff', 'KB-0050');
  tab.note(A, NOTE_A);
  tab.group(A, SOC);
  at(tab, 9, 'A10 waits for Warm handoff');
  tab.run(`hdWarmHandoff('${A}')`);
  assert.match(text(tab.open(A)), /Called Security Operations \(SOC\) at \d\d:\d\d \(warm handoff\)/);
  assert.notEqual(tab.ticket(A).status, 'Resolved');
  at(tab, 10, 'A10 done');
  // A11: the reply.
  tab.comment(A, COMMENT_A);
  at(tab, 11, 'A11 done');
}

/* ------------------------------------------------------------ Part B */
function partB(tab) {
  tab.open(B);
  assert.equal(tab.run('hdState.openedTicketId'), B);
  tab.triage(B, 'Security', 'Lost or stolen device', PHONE, '2', '1');
  assert.equal(tab.ticket(B).priority, 'P2');
  at(tab, 12, 'B1 done');
  // B2: verify with KB-0099 (no callback).
  tab.run(`hdVerify('${B}', 'callback')`);
  at(tab, 12, 'B2 waits: a callback is not a verification');
  tab.run(`hdVerify('${B}', 'id-manager')`);
  tab.kb(B, 'stolen phone', 'KB-0099');
  assert.match(text(tab.open(B)), /Verified 09:14/);
  at(tab, 13, 'B2 done');
  // B3: Intune, Last check-in, Lock; Wipe does nothing.
  tab.run(`hdIntuneOpen('${PHONE}')`);
  const device = text(tab.view('helpdesk/intune'));
  assert.match(device, /Last check-in Thu 08:14/);
  assert.match(device, /Compliant/);
  assert.match(device, /Wipe · Security Operations only/);
  at(tab, 13, 'B3 waits for Lock');
  tab.run(`hdIntuneLock('${PHONE}')`);
  const locked = text(tab.view('helpdesk/intune'));
  assert.match(locked, /Remote lock sent Thu 09:\d\d by rmorgan; locked at next check-in Thu 09:\d\d · Lock pending/);
  assert.match(tab.run("hdIntuneWipe('NS-PH-0004')"), /^Security Operations only \(KB-0099\)/);
  at(tab, 14, 'B3 done');
  // B4: his sign-in log since 08:20.
  tab.run(`hdState.cloudView = { entraTab: 'signins', entraUser: '${ANDRE}' }`);
  const signins = text(tab.view('helpdesk/entra-admin'));
  assert.match(signins, /Thu 08:11 Outlook mobile NS-PH-0004/);
  assert.match(signins, /Success/);
  assert.doesNotMatch(signins, /Thu 08:[2-5]\d|Thu 09:|Thu 1\d:/, 'nothing since 08:20');
  at(tab, 15, 'B4 done');
  // B5: handoff and reply.
  tab.open(B);
  tab.note(B, NOTE_B);
  tab.group(B, SOC);
  tab.run(`hdWarmHandoff('${B}')`);
  at(tab, 15, 'B5 waits for the reply');
  tab.comment(B, COMMENT_B);
  assert.notEqual(tab.ticket(B).status, 'Resolved');
  at(tab, 16, 'B5 done');
}

/* ------------------------------------------------------------ Part C */
function partC(tab) {
  at(tab, 16, 'C1 waits');
  tab.open(P);
  at(tab, 16, 'C1 still waits: opening the parent without the Created column is not enough');
  tab.run("hdQueueColumn('created', true); hdQueueSort(0, 'created')");
  const queue = tab.view('helpdesk/tickets');
  const order = [...queue.matchAll(/data-hd-row="([A-Z]+-\d+)"/g)].map((m) => m[1]);
  [P, ...KIDS, ALONE].forEach((id) => assert.ok(order.includes(id), `${id} is in the queue`));
  assert.ok(order.indexOf(P) < order.indexOf(ALONE), 'oldest first by Created');
  assert.match(text(queue), /Created/);
  at(tab, 17, 'C1 done');
  // C2: HD-2232, P1, propose, call the lead.
  tab.open(P);
  tab.run(`hdSetImpact('${P}', 'impact', '1'); hdSetImpact('${P}', 'urgency', '1')`);
  assert.equal(tab.ticket(P).priority, 'P1');
  at(tab, 17, 'C2 waits for Propose and the call');
  tab.run(`hdMajorPropose('${P}')`);
  at(tab, 17, 'C2 waits for the lead call');
  tab.run(`hdMajorCallLead('${P}')`);
  const major = text(tab.open(P));
  assert.match(major, /Major incident: Proposed/);
  assert.match(major, /Got it\. You run the tickets; updates every 30 minutes\./);
  at(tab, 18, 'C2 done');
  // C3: Add to parent for HD-2233 to HD-2237, HD-2238 left alone.
  tab.run(`hdMajorAddChildren('${P}', ${JSON.stringify(KIDS.slice(0, 3))})`);
  at(tab, 18, 'C3 waits for all five');
  tab.run(`hdMajorAddChildren('${P}', ${JSON.stringify(KIDS)})`);
  KIDS.forEach((id) => { assert.equal(tab.ticket(id).parentId, P, `${id} linked`); assert.equal(tab.ticket(id).priority, 'P1', `${id} takes the parent's priority`); });
  assert.equal(tab.ticket(ALONE).parentId || '', '');
  const children = text(tab.open(P)).match(/Children: [^"]*?\. A customer note/)[0];
  ['INC0010547', 'INC0010548', 'INC0010549', 'INC0010550', 'INC0010551'].forEach((number) => assert.match(children, new RegExp(number)));
  assert.doesNotMatch(children, /INC0010552/, 'the password reset is not a child');
  at(tab, 19, 'C3 done');
  // C4: Celia's three answers.
  tab.ask(P, 'icon');
  tab.ask(P, 'wifi');
  at(tab, 19, 'C4 waits for the printer');
  tab.ask(P, 'printer');
  const celia = text(tab.open(P));
  assert.match(celia, /Network cable unplugged/);
  assert.match(celia, /I can’t see Northstar-Corp anywhere on this floor\./);
  assert.match(celia, /The printer screen says Offline\./);
  at(tab, 20, 'C4 done');
  // C5: Monitoring.
  tab.run(`hdMajorOpenMonitoring('${P}')`);
  const mon = text(tab.open(P));
  assert.match(mon, /NS-SW-4F Unreachable Thu 09:57/);
  assert.match(mon, /NS-UPS-4F On battery Thu 09:31 Battery exhausted Thu 09:57 · output off/);
  assert.match(mon, /Facilities alert · Thu 09:31 · Floor 4 comms room: breaker tripped 09:31/);
  assert.match(mon, /access points take their power from it/);
  at(tab, 21, 'C5 done');
  // C6: Network Operations with the evidence, and Facilities.
  tab.note(P, NOTE_C);
  tab.group(P, 'Network Operations');
  at(tab, 21, 'C6 waits for Facilities');
  tab.run(`hdTeamMessage('${P}', 'facilities')`);
  assert.match(text(tab.open(P)), /Internal message to Facilities/);
  at(tab, 22, 'C6 done');
  // C7: the parent comment reaches every child.
  tab.comment(P, UPDATE_1);
  KIDS.forEach((id) => assert.match(text(tab.open(id)), /Update from parent/, `${id} shows Update from parent`));
  assert.equal(tab.run(`hdComments(hdTicketById('${ALONE}')).length`), 0, 'HD-2238 gets nothing');
  at(tab, 23, 'C7 done');
  // C8: Advance 30 minutes, then the next update.
  tab.open(P);
  assert.equal(tab.run('hdShiftNow(hdTicketById("HD-2232")).toISOString()'), '2026-08-27T10:10:00.000Z');
  tab.run(`hdMajorAdvance('${P}')`);
  assert.equal(tab.run('hdShiftNow(hdTicketById("HD-2232")).toISOString()'), '2026-08-27T10:40:00.000Z');
  assert.match(text(tab.open(P)), /Shift clock: Thu 10:40/);
  at(tab, 23, 'C8 waits for the update');
  tab.comment(P, UPDATE_2);
  at(tab, 24, 'C8 done');
  // C9: Advance 30 minutes, Monitoring, Celia, Resolve parent, Raise problem.
  tab.run(`hdMajorAdvance('${P}')`);
  assert.equal(tab.run('hdState.clockAdvances'), 2);
  assert.match(text(tab.open(P)), /Shift clock: Thu 11:10/);
  assert.match(text(tab.open(P)), /Advance 30 minutes/);
  const back = text(tab.open(P));
  assert.match(back, /NS-SW-4F Up Thu 11:02/);
  assert.match(back, /NS-UPS-4F Charging Thu 11:02/);
  tab.ask(P, 'retry');
  assert.match(text(tab.open(P)), /Teams is back, the printer too\./);
  at(tab, 24, 'C9 waits for Resolve parent');
  tab.resolve(P, RESOLVED_NOTES);
  assert.equal(tab.ticket(P).status, 'Resolved');
  KIDS.forEach((id) => assert.equal(tab.ticket(id).status, 'Resolved', `${id} resolved with the parent`));
  assert.notEqual(tab.ticket(ALONE).status, 'Resolved', 'HD-2238 stays open');
  at(tab, 24, 'C9 waits for the problem');
  tab.run(`hdMajorRaiseProblem('${P}', ${JSON.stringify(PROBLEM)})`);
  assert.match(text(tab.open(P)), /Problem candidate: Floor 4 comms room: UPS ran only 26 minutes after a breaker trip/);
  at(tab, LAST, 'C9 done: at Finish');
}

/* ------------------------------------------------------------ the tests */

function testLabOpensOnItsSet() {
  const tab = startLab();
  const coach = tab.coach();
  assert.equal(coach.module, 11);
  assert.equal(coach.completionToken, 'hd-m09');
  assert.equal(coach.steps.length, LAST + 1, 'A1 to A11, B1 to B5, C1 to C9, then Finish');
  assert.equal(tab.ticket(A).number, 'INC0010538');
  assert.equal(tab.ticket(B).number, 'INC0010539');
  assert.equal(tab.ticket(P).number, 'INC0010546');
  assert.equal(tab.run("MODULE_COACHES.filter((c) => c.id === 'hd-m09').length"), 1, 'one hd-m09 coach');
}

function testLab111() {
  const opener = fakeOpener();
  const tab = startLab(opener);
  partA(tab);
  partA2(tab);
  partB(tab);
  partC(tab);
  for (const id of [A, B, P]) {
    const feedback = tab.feedback(id);
    feedback.areas.forEach((area) => assert.ok(area.ok, `${id} ${area.area}: ${area.text}`));
    assert.deepEqual(feedback.critical, [], `${id} no critical entry`);
  }
  tab.finish();
  const done = opener.sent.find((m) => m.data.type === 'mnt-coach-complete');
  assert.ok(done, 'Finish sends the work');
  assert.equal(done.data.id, 'hd-m09');
  assert.deepEqual(done.data.work.tickets.map((t) => t.id).sort(), [...ALL].sort());
  assert.ok(!/SEC-2114|SEC-2115/.test(JSON.stringify(done.data.work.tickets.map((t) => t.id))), 'the old tickets are not in the record');
}

// Every part saves what the step needs, so a reload on any step resumes there.
function testReloadResume() {
  const local = store();
  const lab = startLab(null, local);
  at(lab, 0, 'A1');
  lab.triage(A, 'Security', 'Phishing (reported)', 'Exchange Online', '2', '1');
  at(lab, 1, 'on A2');
  const again = sim(`${SIM_URL}?coach=hd-m09&student=${STUDENT}#/helpdesk/tickets`, { local, session: lab.session });
  assert.equal(again.run('hdState.ticketSet'), 'its-09-guided');
  assert.equal(again.coachStep(), 1, 'the run resumes on A2');
  assert.equal(again.ticket(A).priority, 'P2', 'the triage is kept');
  // A new tab (an empty session store) resumes from the saved run.
  const fresh = sim(`${SIM_URL}?coach=hd-m09&student=${STUDENT}#/helpdesk/tickets`, { local, session: store() });
  assert.equal(fresh.run('hdState.ticketSet'), 'its-09-guided');
  assert.equal(fresh.ticket(A).priority, 'P2');
}

// A saved run of the old simple hd-m09 coach (on the shared shift) starts
// fresh; a run on the new set is kept.
function testOldCoachRunIsForgotten() {
  const local = store([['mnt.coach.resume', JSON.stringify({ id: 'hd-m09', step: 4, student: STUDENT })]]);
  const session = store([['mnt.coach.state', JSON.stringify({ id: 'hd-m09', step: 4 })]]);
  sim(`${SIM_URL}#/helpdesk/tickets`, { local, session });
  assert.equal(local.getItem('mnt.coach.resume'), null, 'old resume dropped');
  assert.equal(session.getItem('mnt.coach.state'), null, 'old step dropped');
}

// A line, a screen or an action done early passes its step only when it is
// the right one; the screens a step opens do not pass it by themselves.
function testStepsNeedTheWorkTheyName() {
  const tab = startLab();
  const steps = tab.coach().steps;
  // A2: another command, or the Remote console, does not pass.
  assert.equal(tab.run('hdState.selectedComputer'), 'NS-WS-0458', 'the PowerShell opens on the technician\'s own workstation');
  tab.ps('whoami');
  assert.equal(steps[1].check(), false, 'A2: whoami alone is not whoami /groups');
  tab.ps('whoami /v /groups');
  assert.equal(steps[1].check(), false, 'A2: a line with other words is not whoami /groups');
  tab.ps('whoami.exe /groups');
  assert.equal(steps[1].check(), false, 'A2: the shell answers only whoami /groups');
  tab.run("hdSelectComputer('NS-LT-0131')");
  tab.ps('whoami /groups');
  assert.equal(steps[1].check(), false, 'A2: another computer is not your own workstation');
  tab.run("hdSelectComputer('NS-WS-0458')");
  tab.ps('WHOAMI /GROUPS');
  assert.equal(steps[1].check(), true, 'A2: any letter case passes');  // A3: only the clicked question passes.
  tab.ask(A, 'when');
  assert.equal(steps[2].check(), false, 'A3: the arrival time is not the click question');
  tab.ask(A, 'clicked');
  assert.equal(steps[2].check(), true);
  // A4 to A6: the inspector drawn without the Preview link passes only the first two.
  tab.run(`hdMailOpen('${MSG}')`);
  tab.view('helpdesk/mail-inspector');
  assert.equal(steps[3].check(), true, 'A4');
  assert.equal(steps[4].check(), true, 'A5');
  assert.equal(steps[5].check(), false, 'A6: not previewed');
  // A7: the alert needs the report; reading the alert list first does not pass.
  assert.equal(steps[6].check(), false, 'A7: not reported');
  // A8: a trace without the alert, or the alert without the trace, does not pass.
  tab.input('hd-trace-q', 'it-support@northstar-helpdesk.example.net');
  tab.run('hdMailTraceSearch()');
  tab.view('helpdesk/exchange-admin');
  assert.equal(steps[7].check(), false, 'A8: no alert opened');
  // A9: the sign-in log alone is not the mailbox audit.
  tab.run(`hdState.cloudView = { entraTab: 'signins', entraUser: '${GRACE}' }`);
  tab.view('helpdesk/entra-admin');
  assert.equal(steps[8].check(), false, 'A9: the mailbox audit is missing');
  // A10: a resolved ticket is not a handoff; the group and the note are needed.
  tab.open(A);
  tab.group(A, SOC);
  tab.run(`hdWarmHandoff('${A}')`);
  assert.equal(steps[9].check(), false, 'A10: no note yet');
  tab.note(A, 'Reported: x\nTried: y\nResult: z\nNext action: w');
  assert.equal(steps[9].check(), false, 'A10: a thin note does not pass');
  // B2: the callback is refused.
  tab.run(`hdVerify('${B}', 'callback')`);
  assert.equal(steps[12].check(), false, 'B2: callback');
  tab.run(`hdVerify('${B}', 'id-manager')`);
  assert.equal(steps[12].check(), false, 'B2: verified, but KB-0099 is not attached');
  tab.kb(B, 'stolen phone', 'KB-0099');
  assert.equal(steps[12].check(), true, 'B2: employee ID and manager, with KB-0099 attached');
  // B4: another user's sign-in log is not Andre's. Ticket B is the open one
  // while the log is shown, so the screen is recorded on it.
  tab.open(B);
  tab.run(`hdState.cloudView = { entraTab: 'signins', entraUser: '${GRACE}' }`);
  tab.view('helpdesk/entra-admin');
  // SEC-2226's cloud has only Andre, so record another user's log directly.
  tab.run(`hdServerSeen('entra-signins:${GRACE}', 'Grace sign-in log')`);
  assert.equal(tab.run(`hdConsoleState(hdTicketById('${B}')).serverSeen.includes('entra-signins:${GRACE}')`), true, 'B4: the other log is recorded on B');
  assert.equal(steps[14].check(), false, 'B4: Grace\'s log is not Andre\'s');
  tab.run(`hdState.cloudView = { entraTab: 'signins', entraUser: '${ANDRE}' }`);
  tab.view('helpdesk/entra-admin');
  assert.equal(steps[14].check(), true, 'B4: Andre\'s log passes');
  // C2: P1 alone, or a proposal without a call, does not pass.
  tab.open(P);
  tab.run(`hdSetImpact('${P}', 'impact', '1'); hdSetImpact('${P}', 'urgency', '1'); hdMajorPropose('${P}')`);
  assert.equal(steps[17].check(), false, 'C2: no call');
  // C3: four children, or the unrelated ticket linked, does not pass.
  tab.run(`hdMajorAddChildren('${P}', ${JSON.stringify([...KIDS.slice(0, 4), ALONE])})`);
  assert.equal(steps[18].check(), false, 'C3: HD-2237 is missing and HD-2238 is linked');
  // C4: two of the three questions.
  tab.ask(P, 'icon'); tab.ask(P, 'wifi');
  assert.equal(steps[19].check(), false, 'C4: two of three');
  // C7: the update must give a workaround (in general terms) and the next update time.
  tab.run(`hdMajorAddChildren('${P}', ${JSON.stringify(KIDS.slice(4))})`);
  tab.comment(P, 'Hi everyone, the network on floor 4 is down and we are working on it.');
  assert.equal(steps[22].check(), false, 'C7: no workaround and no next update time');
  tab.comment(P, 'Hi everyone, the network on floor 4 is down. Please use the workaround for now.');
  assert.equal(steps[22].check(), false, 'C7: a workaround but no next update time');
  tab.comment(P, 'Hi everyone, the network on floor 4 is down. Our next update will be by 10:40.');
  assert.equal(steps[22].check(), false, 'C7: a next update time but no workaround');
  tab.comment(P, UPDATE_1);
  assert.equal(steps[22].check(), true, 'C7: the guided update passes');
  assert.match(steps[22].nudge, /what to do in the meantime and when the next update comes: by 10:40\./);
}

// A parent resolved before the update leaves its children resolved too, so a
// copy can no longer reach them. Step 23 must not trap the student there.
function testUpdateAfterTheParentIsResolved() {
  const tab = startLab();
  const steps = tab.coach().steps;
  tab.open(P);
  tab.run(`hdMajorAddChildren('${P}', ${JSON.stringify(KIDS)})`);
  tab.resolve(P, RESOLVED_NOTES);
  KIDS.forEach((id) => assert.equal(tab.ticket(id).status, 'Resolved', `${id} resolved with the parent`));
  assert.equal(steps[22].check(), false, 'no update yet');
  tab.comment(P, 'Hi everyone, the network on floor 4 is down and we are working on it.');
  assert.equal(steps[22].check(), false, 'a vague update still fails');
  tab.comment(P, UPDATE_1);
  assert.equal(tab.run(`hdComments(hdTicketById('${KIDS[0]}')).length`), 0, 'a resolved child gets no copy');
  assert.equal(steps[22].check(), true, 'the update on the resolved parent counts');
  assert.match(steps[22].nudge, /already resolved the parent/);
  // A child still open must still receive the copy.
  const open = startLab();
  open.open(P);
  open.run(`hdMajorAddChildren('${P}', ${JSON.stringify(KIDS)})`);
  open.run(`hdMatrixTransition('${KIDS[0]}', 'In Progress')`);
  open.comment(P, UPDATE_1);
  assert.equal(open.coach().steps[22].check(), true, 'all children open, all copied');
}

// The handoff counts only a call to Security Operations, not any team.
function testHandoffNeedsTheSocCall() {
  const tab = startLab();
  const steps = tab.coach().steps;
  tab.open(A);
  tab.kb(A, 'warm handoff', 'KB-0050');
  tab.note(A, NOTE_A);
  tab.group(A, 'Desktop Support (Tier 2)');
  tab.run(`hdWarmHandoff('${A}')`);
  tab.group(A, SOC);
  assert.equal(steps[9].check(), false, 'A10: the call went to another team');
  tab.run(`hdWarmHandoff('${A}')`);
  assert.equal(steps[9].check(), true, 'A10: called Security Operations');
}

// Selecting the starting ticket and workstation is saved at once, so a reload
// before the first action keeps them.
function testStartingSelectionSurvivesReload() {
  const local = store();
  const lab = startLab(null, local);
  const again = sim(`${SIM_URL}?coach=hd-m09&student=${STUDENT}#/helpdesk/tickets`, { local, session: lab.session });
  assert.equal(again.run('hdState.openedTicketId'), A, 'the starting ticket is still open');
  assert.equal(again.run('hdState.selectedComputer'), 'NS-WS-0458', 'the starting workstation is kept');
}

// Revoke sessions and Wipe do nothing, in every ticket of the set: the shift's
// cloud, the tickets, the users and the machines stay byte-identical. The
// refused try is the one thing recorded.
function testTier1ChangesNothing() {
  const snapshot = (tab) => tab.run(`JSON.stringify([hdState.cloud, hdState.userOverrides, hdState.machines || {}, hdState.tickets.map((t) => [t.id, t.status, t.priority, t.assignmentGroup, t.parentId, t.assignedTechnician])])`);
  for (const id of ALL) {
    const tab = startLab();
    tab.open(id);
    tab.run('hdCloudState()'); // the shift's cloud state is made on first use
    const before = snapshot(tab);
    const results = [tab.run(`hdIntuneWipe('${PHONE}')`), tab.run(`hdEntraRevokeSessions('${ANDRE}')`), tab.run(`hdEntraRevokeSessions('${GRACE}')`)];
    assert.equal(snapshot(tab), before, `${id}: Wipe and Revoke sessions change nothing`);
    if (id === B) {
      assert.match(results[0], /^Security Operations only \(KB-0099\)/, 'Wipe says so on SEC-2226');
      assert.match(results[1], /^Security Operations only \(KB-0099\)/, 'Revoke sessions says so on SEC-2226');
    } else {
      assert.deepEqual(results.slice(0, 2), ['', ''], `${id} has no such button`);
    }
  }
  // On SEC-2226 the refused try is recorded and nothing else; the phone is not locked by it.
  const tab = startLab();
  tab.open(B);
  tab.run(`hdIntuneWipe('${PHONE}')`);
  assert.ok(plain(tab.run('hdState.practiceLog')).some((e) => e.type === 'action_refused' && e.action === 'intune-wipe'), 'the refused wipe is recorded as a refusal');
  assert.ok(!tab.state(B).actions.some((a) => a.id === 'intune-lock' || a.id === 'intune-wipe'), 'no action done');
  assert.match(tab.toasts[tab.toasts.length - 1], /^Security Operations only \(KB-0099\)/);
  assert.equal(tab.run(`hdIntuneDevice('${PHONE}', hdCloud()).lockSent`), undefined, 'a wipe is not a lock');
  tab.run(`hdIntuneOpen('${PHONE}')`);
  assert.match(text(tab.view('helpdesk/intune')), /Wipe · Security Operations only/);
}

// The work note needs the four labels; a reply goes through the jargon check.
function testNotesAndReplies() {
  const tab = startLab();
  tab.open(A);
  tab.run(`hdSetClassification('${A}', 'category', 'Security')`);
  tab.group(A, SOC);
  tab.run(`hdWarmHandoff('${A}')`);
  for (const label of ['Reported', 'Tried', 'Result', 'Next action']) {
    const labels = ['Reported', 'Tried', 'Result', 'Next action'].filter((l) => l !== label);
    const fresh = startLab();
    fresh.open(A);
    fresh.group(A, SOC);
    fresh.note(A, labels.map((l) => `${l}: ${NOTE_A.split('\n').find((line) => line.startsWith(l)).slice(l.length + 2)}`).join('\n'));
    assert.equal(fresh.run(`hdConsoleRule(hdTicketById('${A}'), { handoffNote: true })`), false, `a note without "${label}:" is not a handoff note`);
  }
  const full = startLab();
  full.open(A);
  full.group(A, SOC);
  full.note(A, NOTE_A);
  assert.equal(full.run(`hdConsoleRule(hdTicketById('${A}'), { handoffNote: true })`), true);
  assert.equal(full.run(`hdConsoleRule(hdTicketById('${A}'), { note: true })`), true, 'the full note has the eight fields');
  // Jargon in a reply is stopped, on each reply of the lab.
  for (const [id, jargon] of [[A, 'We checked the SPF and DMARC records and the message trace.'], [B, 'Intune sent a lock; the sign-in log is clean.'], [P, 'The UPS and the breaker failed on the switch.']]) {
    const t = startLab();
    t.open(id);
    t.comment(id, jargon);
    assert.equal(t.run(`hdConsoleRule(hdTicketById('${id}'), { comment: true })`), false, `${id}: a reply with internal terms does not pass`);
    assert.match(t.toasts[t.toasts.length - 1], /The customer won't know these words/, `${id}: the jargon check says why`);
  }
  // The coach's own model replies pass the jargon check.
  for (const [id, reply] of [[A, COMMENT_A], [B, COMMENT_B], [P, UPDATE_1], [P, UPDATE_2]]) {
    const t = startLab();
    t.open(id);
    t.comment(id, reply);
    assert.equal(t.run(`hdConsoleRule(hdTicketById('${id}'), { comment: true })`), true, `${id}: the model reply passes`);
  }
}

// The group is Security Operations (SOC), never "Cybersecurity", in Module 11's content.
function testGroupName() {
  const coach = fs.readFileSync(path.join(UI, 'helpdesk-coaches.js'), 'utf8');
  const data = fs.readFileSync(path.join(UI, 'helpdesk-data.js'), 'utf8');
  const hd9 = coach.slice(coach.indexOf("id: 'hd-m09'"), coach.indexOf("/* hd-m10"));
  assert.doesNotMatch(hd9, /Cybersecurity/, 'the coach');
  const mod11 = data.slice(data.indexOf("hdTicket({ id:'SEC-2135'"), data.indexOf('// Module 10 (key its-08) Practice It. Lab 10.10'));
  assert.doesNotMatch(mod11, /Cybersecurity/, 'the tickets');
  assert.doesNotMatch(data.slice(data.indexOf('const HD_ITS09_KB_ARTICLES'), data.indexOf('const HD_ITS09_USERS')), /Cybersecurity/, 'the articles');
  const tab = startLab();
  tab.open(A);
  tab.group(A, SOC);
  assert.equal(tab.ticket(A).assignmentGroup, SOC);
}

// The endpoint security list in this set: SEC-403 to SEC-405, not SEC-401 or SEC-402.
function testEndpointList() {
  const tab = startLab();
  tab.open(A);
  tab.run(`hdMailReport('${MSG}')`);
  const list = text(tab.view('helpdesk/endpoint-security'));
  for (const id of ['SEC-403', 'SEC-404', 'SEC-405']) assert.match(list, new RegExp(id), `${id} is listed`);
  for (const id of ['SEC-401', 'SEC-402']) assert.doesNotMatch(list, new RegExp(id), `${id} is not in this set`);
  const before = startLab();
  before.open(A);
  assert.doesNotMatch(text(before.view('helpdesk/endpoint-security')), /SEC-405/, 'SEC-405 appears only after the report');
}

// Fading: Part A shows one command (A2), Part B none, Part C goals for C1, C2 and C7 only.
const COMMAND_LINES = ['whoami /groups'];
function testEveryStepText() {
  const tab = startLab();
  const coach = tab.coach();
  const allow = plain(coach.allow);
  const views = fs.readFileSync(path.join(UI, 'helpdesk.js'), 'utf8');
  coach.steps.slice(0, LAST).forEach((step, index) => {
    assert.ok(step.route, `step ${index + 1} has a route`);
    assert.ok(allow.includes(step.route), `step ${index + 1} route ${step.route} is allowed`);
    assert.ok(views.includes(`VIEWS['${step.route.slice(2)}']`), `step ${index + 1} route ${step.route} exists`);
    assert.match(step.body, /Why: /, `step ${index + 1} why`);
    // Part A keeps its goals and results; Parts B and C (steps 12 to 25) name goals only.
    if (index < 11) assert.match(step.body, /Success looks like/, `step ${index + 1} success`);
    else assert.doesNotMatch(step.body, /Success looks like/i, `step ${index + 1} gives no result in its body`);
    assert.equal(typeof step.check, 'function', `step ${index + 1} has a check`);
    const outside = String(step.instruction).replace(/<details>[\s\S]*?<\/details>/g, '');
    for (const line of COMMAND_LINES) assert.ok(!outside.toLowerCase().includes(line.toLowerCase()), `step ${index + 1} shows "${line}" outside Show me the command`);
    assert.doesNotMatch(outside, /<code>\s*(whoami|Get-|Test-|ping|nslookup)\b/i, `step ${index + 1} names a command outside Show me the command`);
  });
  // Show me the command: A2 only. Every block is complete and holds only whoami /groups.
  const withBlock = plain(coach.steps.map((step, index) => [index, String(step.instruction).match(/<details><summary>Show me the command<\/summary>[\s\S]*?<\/details>/g) || []]).filter(([, blocks]) => blocks.length));
  assert.deepEqual(withBlock.map(([index]) => index), [1], 'only A2 has a Show me the command block');
  assert.ok(withBlock[0][1][0].includes('<code>whoami /groups</code>'));
  coach.steps.forEach((step, index) => assert.equal((String(step.instruction).match(/<details>/g) || []).length, (String(step.instruction).match(/<\/details>/g) || []).length, `step ${index + 1} details are closed`));
  // Part C: the student's own steps say "Your turn" and keep no goal (C3 to C6, C8, C9).
  [18, 19, 20, 21, 23, 24].forEach((index) => assert.match(coach.steps[index].instruction, /^Your turn\./, `step ${index + 1} is the student's`));
  [16, 17, 22].forEach((index) => assert.doesNotMatch(coach.steps[index].instruction, /^Your turn\./, `step ${index + 1} names its goal`));
  // Part B: goals only, no command and no menu path to a button's label beyond the goal.
  for (const index of [11, 12, 13, 14, 15]) assert.ok(!/<details>/.test(coach.steps[index].instruction), `Part B step ${index - 10} has no command`);
  for (const step of coach.steps) {
    const all = `${step.title} ${step.instruction} ${step.body || ''}`;
    // The screens show each ticket by its INC number, so the steps do too.
    assert.doesNotMatch(`${all} ${step.waitLabel || ''} ${step.nudge || ''}`, /\b(?:SEC-2135|SEC-2226|HD-22[0-9][0-9])\b/, 'a ticket is named by its INC number');
    assert.doesNotMatch(all, /lab VM|CompTIA|Cybersecurity/i, 'wording');
    assert.doesNotMatch(all, /\b(?:[A-Z]\d{2}|TD-\d+)\b/, 'no plan task id');
  }
  assert.doesNotMatch(coach.summary, /lab VM|CompTIA|Cybersecurity/i);
  const last = coach.steps[LAST];
  assert.ok(last.finish, 'the last step is Finish');
  assert.match(last.finish.href, /coachComplete=hd-m09#\/program\/it-support\/module\/11$/);
  // The coach's chat ids are the tickets' own (Grace's and Celia's questions).
  const ask = (id) => plain(tab.run(`hdTicketById('${id}').console.caller.questions.map((q) => q.id)`));
  assert.deepEqual(ask(A), ['clicked', 'when']);
  assert.ok(['icon', 'wifi', 'printer', 'retry'].every((q) => ask(P).includes(q)), 'Celia\'s four questions');
  const source = fs.readFileSync(path.join(UI, 'helpdesk-coaches.js'), 'utf8');
  const chat = source.match(/const HD9_CHAT = \{([^}]*)\}/)[1];
  for (const id of [...chat.matchAll(/'([a-z-]+)'/g)].map((m) => m[1])) assert.ok([...ask(A), ...ask(P)].includes(id), `HD9_CHAT id ${id} is a caller question id`);
}

// The coach never promises a time the console cannot show.
function testNoPromisedTimes() {
  const tab = startLab();
  const coach = tab.coach();
  const all = coach.steps.map((s) => `${s.instruction} ${s.body || ''}`).join(' ');
  for (const time of ['09:06', '09:15', '09:17', '09:01', '10:12', '10:50', '11:20']) assert.ok(!all.includes(time), `the coach does not name ${time}`);
  // The times it names: the data's own, or the ones the clock reaches.
  assert.match(coach.steps[22].instruction, /by 10:40/);
  assert.doesNotMatch(coach.steps[23].body, /11:10/, 'the later update time is not given away');
  // Time moves only when the student presses Advance 30 minutes: C8 and C9 name the control.
  assert.match(coach.steps[23].instruction, /Advance 30 minutes/);
  assert.doesNotMatch(coach.steps[23].instruction, /Time has moved on/);
  assert.match(coach.steps[24].instruction, /Advance 30 minutes/);
  assert.match(coach.steps[24].instruction, /Resolve Parent/);
  assert.match(coach.steps[24].instruction, /Raise Problem/);
  assert.doesNotMatch(coach.steps[24].instruction, /Time has moved on/);
}

// Parts B and C name goals only: no step body holds a result, a model work note or a model reply.
function testPartsBAndCGiveNoAnswers() {
  const coach = startLab().coach();
  const models = [NOTE_B, NOTE_C, COMMENT_B, UPDATE_1, UPDATE_2];
  for (let index = 11; index < LAST; index += 1) {
    const step = coach.steps[index];
    const body = text(step.body);
    assert.doesNotMatch(body, /Success looks like|A model (note|reply)|Reported:|Tried:|Result:|Next action:/i, `step ${index + 1} body gives no result or model text`);
    models.forEach((model) => assert.ok(!body.includes(model.slice(0, 60)), `step ${index + 1} body does not hold a model text`));
  }
  // B2 gives the goal, not the KB-0099 method.
  assert.doesNotMatch(coach.steps[12].instruction, /employee ID|manager/i, 'B2 does not spell out the method');
  assert.doesNotMatch(coach.steps[12].body, /employee ID|manager|Omar Haddad/i);
}

// The coach's triage strings are the data's categories, so step 1 of each part passes.
function testTriageStringsAreTheDatas() {
  const tab = startLab();
  const cats = plain(tab.run('HD_ITS09_CATEGORIES'));
  assert.ok(cats.Security.includes('Phishing (reported)'));
  assert.ok(cats.Security.includes('Lost or stolen device'));
  const cis = (id) => plain(tab.run(`hdTicketById('${id}').console.classify.cis`));
  assert.ok(cis(A).includes('Exchange Online'));
  assert.ok(cis(B).includes(PHONE));
  const steps = tab.coach().steps;
  assert.match(steps[0].instruction, /Security › Phishing \(reported\)/);
  assert.match(steps[0].instruction, /Exchange Online/);
  assert.match(steps[11].instruction, /Security › Lost or stolen device/);
  assert.match(steps[11].instruction, /NS-PH-0004/);
  assert.equal(tab.run(`hdTicketById('${A}').console.classify.preset.contactType`), 'Phone');
}

// The tickets: all nine ownSet and in the set, none on the shared shift. SEC-2114
// and SEC-2115 are ownSet, in no set, and hd-m09 no longer coaches them.
function testTicketsAndOldTickets() {
  const tab = sim(`${SIM_URL}#/helpdesk/tickets`);
  assert.deepEqual(plain(tab.run("HD_COACHED_SETS['its-09-guided'].tickets")), ALL);
  for (const id of ALL) {
    assert.equal(tab.run(`HD_TICKET_TEMPLATES.find((x) => x.id === '${id}').ownSet`), true, `${id} is ownSet`);
    assert.equal(tab.run(`hdState.tickets.some((x) => x.id === '${id}')`), false, `${id} not on the shared shift`);
  }
  for (const id of ['SEC-2114', 'SEC-2115']) {
    assert.equal(tab.run(`HD_TICKET_TEMPLATES.find((x) => x.id === '${id}').ownSet`), true, `${id} is ownSet`);
    assert.equal(tab.run(`hdState.tickets.some((x) => x.id === '${id}')`), false, `${id} not on the shared shift`);
    assert.equal(tab.run(`[...Object.values(HD_PRACTICE_SETS), ...Object.values(HD_COACHED_SETS)].some((s) => s.tickets.includes('${id}'))`), false, `${id} in no set`);
  }
  const coaches = fs.readFileSync(path.join(UI, 'helpdesk-coaches.js'), 'utf8');
  assert.match(coaches, /'hd-m09': \['SEC-2135', 'SEC-2226', 'HD-2232', 'HD-2233', 'HD-2234', 'HD-2235', 'HD-2236', 'HD-2237', 'HD-2238'\]/);
  assert.doesNotMatch(coaches, /'hd-m09': \[[^\]]*SEC-211[45]/);
  assert.doesNotMatch(coaches, /hdRegisterSimpleCoach\('hd-m09'/);
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'portal', 'it-support-module-12.js'), 'utf8'), /SEC-2114/, 'the rebuilt capstone page no longer holds its own copy');
  // The lab's own people and computers are the set's, not the shared lists.
  assert.equal(tab.run("HD_USERS.some((u) => ['u-1108', 'u-1113', 'u-1114'].includes(u.id))"), false);
  const lab = startLab();
  assert.equal(lab.run("hdState.tickets.find((t) => t.id === 'HD-2238').parentId || ''"), '');
  assert.equal(lab.run("hdState.tickets.filter((t) => t.ownSet).length >= 9"), true);
}

// The instructor sheet maps Lab 11.15 to the lab's tickets (not HD-2238); an
// older attempt keeps SEC-2114 and SEC-2115 (tests/admin-sheets/hdesk.cases.js has the cases).
function testSheetMapping() {
  const source = fs.readFileSync(path.join(ROOT, 'portal', 'admin-sheets', 'hdesk.js'), 'utf8');
  assert.match(source, /'lab-its-09-security-incidents': \['SEC-2135', 'SEC-2226', 'HD-2232', 'HD-2233', 'HD-2234', 'HD-2235', 'HD-2236', 'HD-2237'\]/);
  assert.match(source, /EARLIER_TICKETS_BY_LAB = \{[^}]*'lab-its-09-security-incidents': \['SEC-2114', 'SEC-2115'\]/);
  assert.doesNotMatch(source.match(/'lab-its-09-security-incidents': \['SEC-2135'[^\]]*\]/)[0], /HD-2238/);
}

// Every article "Check my work" asks for on a lab ticket is named in a step.
function testEveryArticleCheckIsInTheSteps() {
  const tab = startLab();
  const rules = (consoleBlock) => (consoleBlock.feedback || []).flatMap((area) => area.checks || []).flatMap((rule) => [rule.kb, rule.attached]).filter(Boolean);
  const lab = plain(tab.run(`HD_TICKET_TEMPLATES.filter((t) => ${JSON.stringify(ALL)}.includes(t.id)).map((t) => t.console)`));
  const labText = tab.coach().steps.map((step) => step.instruction || '').join('\n');
  const named = [...new Set(lab.flatMap(rules))];
  assert.deepEqual(named.sort(), ['KB-0050', 'KB-0099']);
  named.forEach((id) => assert.ok(labText.includes(id), `hd-m09 names ${id}`));
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin', 'ci-check.sh'), 'utf8'), /node tests\/hdesk-m11-guided-lab\.test\.js/);
}

// HD-2232's feedback checks the major-incident work: an empty ticket names each missing step,
// and each step is met only by its own action.
function testMajorIncidentFeedback() {
  const empty = startLab();
  const areas = (tab) => tab.feedback(P).areas;
  const emptyText = (name) => areas(empty).find((a) => a.area === name).text;
  assert.match(emptyText('Action'), /Press Propose major incident on the parent/);
  assert.match(emptyText('Action'), /Press Call the Service Desk lead/);
  assert.match(emptyText('Action'), /press Raise problem/i);
  assert.match(emptyText('Investigation'), /Open Monitoring on the parent ticket/);
  assert.equal(areas(empty).find((a) => a.area === 'Action').ok, false);
  const tab = startLab();
  tab.open(P);
  const rule = (key) => tab.run(`hdConsoleRule(hdTicketById('${P}'), { major: '${key}' })`);
  ['proposed', 'lead', 'problem', 'monitoring'].forEach((key) => assert.equal(rule(key), false, `${key} is not met on a fresh ticket`));
  tab.run(`hdMajorPropose('${P}')`);
  assert.equal(rule('proposed'), true);
  assert.equal(rule('lead'), false, 'proposing is not calling the lead');
  tab.run(`hdMajorCallLead('${P}')`);
  assert.equal(rule('lead'), true);
  tab.run(`hdMajorOpenMonitoring('${P}')`);
  assert.equal(rule('monitoring'), true);
  assert.equal(rule('problem'), false, 'no problem raised yet');
  const action = areas(tab).find((a) => a.area === 'Action').text;
  assert.doesNotMatch(action, /Propose major incident|Call the Service Desk lead/);
  assert.match(action, /Raise problem/);
}

// The coach's Next lands on the inspector with nothing picked: the ticket's one
// message shows, also after a reload.
function testCoachNextShowsTheMessage() {
  const local = store();
  const lab = startLab(null, local);
  at(lab, 0, 'A1 waits');
  lab.triage(A, 'Security', 'Phishing (reported)', 'Exchange Online', '2', '1');
  at(lab, 1, 'A2 waits');
  lab.ps('whoami /groups');
  at(lab, 2, 'A3 waits');
  lab.open(A);
  lab.ask(A, 'clicked');
  at(lab, 3, 'A4 waits');
  assert.equal(lab.location.hash, '#/helpdesk/mail-inspector');
  assert.match(text(lab.view('helpdesk/mail-inspector')), /it-support@northstar-helpdesk\.example\.net/);
  // The draw meets both reading checks: each step must wait for its button.
  assert.deepEqual([3, 4].map((i) => Boolean(lab.coach().steps[i].ack)), [true, true]);
  const again = sim(`${SIM_URL}?coach=hd-m09&student=${STUDENT}#/helpdesk/mail-inspector`, { local, session: lab.session });
  assert.match(text(again.view('helpdesk/mail-inspector')), /it-support@northstar-helpdesk\.example\.net/, 'after a reload');
}

const tests = [testCoachNextShowsTheMessage, testLabOpensOnItsSet, testLab111, testReloadResume, testOldCoachRunIsForgotten, testStepsNeedTheWorkTheyName, testUpdateAfterTheParentIsResolved, testHandoffNeedsTheSocCall, testStartingSelectionSurvivesReload, testTier1ChangesNothing, testNotesAndReplies,
  testGroupName, testEndpointList, testEveryStepText, testPartsBAndCGiveNoAnswers, testMajorIncidentFeedback, testNoPromisedTimes, testTriageStringsAreTheDatas, testTicketsAndOldTickets, testSheetMapping, testEveryArticleCheckIsInTheSteps, testCiRunsThisFile];
let failed = 0;
for (const test of tests) {
  try { test(); console.log(`ok   ${test.name}`); } catch (error) { failed += 1; console.error(`FAIL ${test.name}\n${error.stack}`); }
}
if (failed) { console.error(`${failed} of ${tests.length} failed`); process.exit(1); }
