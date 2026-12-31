'use strict';
// Help Desk Module 11 (key its-09) Practice It, Lab 11.16 (HD_PRACTICE_SETS
// 'its-09', opened from the course page with ?practice=its-09): tickets 11-A to
// 11-D, feedback only, never points. 11-E (HD-2245 to HD-2251) was removed on
// 2026-12-28; those IDs are never reused.
//
//   - 11-A SEC-2227 (INC0010540): a USB drive found in the parking garage.
//     Stop the plug-in, keep the drive with where and when, hand it to the SOC (P3).
//   - 11-B SEC-2228 (INC0010541): Sara Ito clicked a payroll phish and typed her
//     password. The sign-in log shows MFA stopped the attacker; link SEC-2229 and
//     SEC-2230 (same email, no click); warm handoff to the SOC (P2).
//   - 11-C SEC-2231 (INC0010544): a tech-support scam with a remote session open.
//     End it, isolate the PC and leave it on, warm handoff to the SOC (P2).
//   - 11-D HD-2239 (INC0010553) and children HD-2240 to HD-2244: outside email
//     bounces because change CHG-7803 removed the MX record (P1, major incident).
//   - KB-0099 and KB-0112 are practice-only set articles; KB-0050 is in the
//     shared knowledge base with its full text. Each ticket's feedback names its
//     critical lines.
//
// The simulator runs in a Node vm with a small fake DOM. Synthetic data only.
// The spec's wording is followed except where the console cannot produce it: a
// ticket runs on one fixed clock (console.now), so a time in a model note is the
// time the screen shows, not a later one.
const strict = require('node:assert/strict');
// match and doesNotMatch say where the text is, never print a whole screen.
const near = (text, at) => `...${String(text).slice(Math.max(0, at - 60), at + 120)}...`;
const assert = Object.assign((...args) => strict(...args), strict, {
  match: (value, pattern, message) => { if (!pattern.test(String(value))) strict.fail(`${message || 'no match'}: ${pattern} is not in ${near(value, 0)}`); },
  doesNotMatch: (value, pattern, message) => { const found = pattern.exec(String(value)); if (found) strict.fail(`${message || 'unexpected match'}: ${pattern} found ${near(value, found.index)}`); },
});
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const UI = path.join(ROOT, 'ui');
const SOURCES = ['helpdesk-data.js', 'helpdesk.js'].map((name) => [name, fs.readFileSync(path.join(UI, name), 'utf8')]);
const SET_URL = 'https://academy.test/sim/?practice=its-09&student=student-m11p0001#/helpdesk/tickets';
const plain = (value) => JSON.parse(JSON.stringify(value));

const A = 'SEC-2227';
const B = 'SEC-2228';
const B_RELATED = ['SEC-2229', 'SEC-2230'];
const C = 'SEC-2231';
const D = 'HD-2239';
const D_KIDS = ['HD-2240', 'HD-2241', 'HD-2242', 'HD-2243', 'HD-2244'];
// 11-E and its children, removed: they must stay gone.
const REMOVED = ['HD-2245', 'HD-2246', 'HD-2247', 'HD-2248', 'HD-2249', 'HD-2250', 'HD-2251'];
const ALL = [A, B, ...B_RELATED, C, D, ...D_KIDS];
const SOC = 'Security Operations (SOC)';

const store = () => {
  const map = new Map();
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
function sim(url = SET_URL, storage = store()) {
  const u = new URL(url);
  const fields = {};
  const toasts = [];
  const opener = { sent: [], closed: false, postMessage(data) { if (!data || data.type !== 'mnt-hd-name') this.sent.push(JSON.parse(JSON.stringify(data))); } };
  const ctx = {
    console, URL, URLSearchParams, JSON, Math, Date,
    location: { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash },
    document: { readyState: 'complete', activeElement: null, getElementById: (id) => (Object.prototype.hasOwnProperty.call(fields, id) ? { value: fields[id] } : null), addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
    localStorage: storage, sessionStorage: store(), opener,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    addEventListener() {}, removeEventListener() {}, confirm: () => true,
    toast: (text) => toasts.push(text), render: () => {}, navigate: (hash) => { ctx.location.hash = hash; },
    escHtml: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    VIEWS: {}, PORTALS: [], CLOUD_NAV: [], NAV: {}, PORTAL_CONTEXT: {}, CLOUD_HIGHLIGHT: {}, CLOUD_APP_ROUTE: {},
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const [name, source] of SOURCES) vm.runInContext(source, ctx, { filename: name });
  const run = (code) => vm.runInContext(code, ctx);
  const j = (value) => JSON.stringify(value);
  const type = (id, value, code) => { fields[id] = value; try { return run(code); } finally { delete fields[id]; } };
  const tab = {
    ctx, toasts, opener, run, type,
    view: (route) => run(`VIEWS[${j(route)}]()`),
    ticket: (id) => run(`hdTicketById(${j(id)})`),
    open: (id) => { run(`hdSelectTicket(${j(id)})`); return run("VIEWS['helpdesk/ticket']()"); },
    triage: (id, category, subcategory, ci, impact, urgency) => run(`hdSetClassification(${j(id)}, 'category', ${j(category)}); hdSetClassification(${j(id)}, 'subcategory', ${j(subcategory)}); hdSetClassification(${j(id)}, 'ci', ${j(ci)}); hdSetImpact(${j(id)}, 'impact', ${j(impact)}); hdSetImpact(${j(id)}, 'urgency', ${j(urgency)})`),
    ask: (id, ...ids) => ids.forEach((q) => run(`hdChatAsk(${j(id)}, ${j(q)})`)),
    note: (id, text) => type('hd-note-input', text, `hdAddNote(${j(id)})`),
    comment: (id, text) => type('hd-comment-input', text, `hdAddComment(${j(id)})`),
    kbAttach: (id, query, article) => { type('hd-kb-input', query, `hdKbSearch({ preventDefault() {} }, ${j(id)})`); run(`hdKbOpen(${j(id)}, ${j(article)}); hdKbAttach(${j(id)}, ${j(article)})`); },
    group: (id, group) => run(`hdMatrixAssignGroup(${j(id)}, ${j(group)})`),
    warm: (id) => run(`hdWarmHandoff(${j(id)})`),
    link: (child, parent) => run(`hdLinkParent(${j(child)}, ${j(parent)})`),
    ps: (command, computer = 'NS-WS-0458') => { run(`hdState.selectedComputer = ${j(computer)}`); return type('hd-ps-input', command, 'hdRunPowerShell({ preventDefault() {} })') || run('hdState.powershell.slice(-1)[0].text'); },
    seen: () => [...(run('hdState.serverSeen') || [])],
    history: (id) => plain(run(`hdTicketById(${j(id)}).troubleshootingHistory.map((h) => h.action)`)),
    feedback: (id) => plain(run(`hdConsoleFeedback(hdTicketById(${j(id)}))`)),
    search: (query) => plain(run(`hdKbSearchArticles(${j(query)}, hdKbArticles()).map((a) => a.id)`)),
    rule: (id, rule) => run(`hdConsoleRule(hdTicketById(${j(id)}), ${j(rule)})`),
    closed: () => run('hdPracticeClosed()'),
    template: (id) => run(`HD_TICKET_TEMPLATES.find((t) => t.id === ${j(id)})`),
  };
  return tab;
}
const area = (feedback, name) => feedback.areas.find((a) => a.area === name);
const allOk = (tab, id) => {
  const feedback = tab.feedback(id);
  feedback.areas.forEach((a) => assert.ok(a.ok, `${id} ${a.area}: ${a.text}`));
  assert.deepEqual(feedback.critical, [], `${id} no critical line`);
  assert.deepEqual(feedback.flags, [], `${id} no flag`);
};
const squash = (text) => String(text).replace(/\s+/g, ' ').trim();

// The spec's model work notes and replies (section 8.4). A time is the time the
// screen shows: each ticket's clock is fixed (console.now), so a warm handoff or
// a major incident is logged at that time.
const NOTE_A = 'Reported: Ben Ortiz (Facilities) found a USB drive in the parking garage, level P2 by the elevator, at 08:40, labeled "Q4 Bonuses – CONFIDENTIAL". Not plugged in anywhere (he confirmed).\nTried: Asked him not to plug it in anywhere; he has it in a sealed envelope marked with the place and time. Queue search for "USB": no other reports.\nResult: Possible baiting attempt; the drive is unused and kept.\nNext action: Security Operations (A. Bianchi, warm handoff) collects the envelope from Ben at the Facilities office by 10:00.';
const REPLY_A = 'Hi Ben, thank you for asking before plugging it in. That was exactly the right call. Drives left with labels like that are a known trick to get people to plug them in. Our security team will collect it from you at the Facilities office by 10:00. If you find any more, please call us the same way. – Riley';
const NOTE_B = 'Reported: Sara Ito (Payroll) clicked a "payroll update required" link at 10:41 and typed her password; then an error page. No MFA prompt appeared; no attachment opened.\nTried: She reported the message (kept in her mailbox). Sign-in log: 10:42 sign-in attempt from 198.51.100.23 (unfamiliar location), correct password, MFA required — not completed; her own last sign-in 08:02 (office). Get-ADUser sito: Enabled True, LockedOut False, LastLogonDate today 08:02. Same email reported by Mateo Silva (SEC-2229) and Nadia Hussain (SEC-2230), neither clicked; linked. No account changes by the Service Desk.\nResult: An attacker knows her password; MFA blocked the sign-in. Payroll account at risk until the password is changed.\nNext action: Security Operations (A. Bianchi, warm handoff 10:45) resets the password and checks sessions; the SOC contacts Sara by 11:00.';
const REPLY_B = 'Hi Sara, thank you for telling us so quickly. That really helps, and you’re not in trouble: these emails are made to fool people. Our security team has this now and will contact you in the next few minutes. They’ll ask you to set a new password. Please don’t click anything else in that email, and don’t delete it. – Riley';
const NOTE_C = 'Reported: Harold Jenkins (Accounts Receivable) saw a "virus" pop-up, called the number on it; a "Microsoft" caller connected with AnyDesk at about 13:20 and asked for $400. Harold typed his work password into a "verification" page the caller opened. No payment details given.\nTried: 13:34: Harold ended the call, unplugged the Ethernet cable and turned Wi-Fi off; NS-WS-0456 left powered on. No remote session by the Service Desk. Related incident to Desktop Support for a loaner.\nResult: Tech-support scam with active remote access to a finance PC; the attacker knows his password. PC isolated and kept for the SOC.\nNext action: Security Operations (A. Bianchi, warm handoff 13:34) investigates NS-WS-0456 and resets Harold’s password; Desktop Support brings a loaner by 14:30.';
const REPLY_C = 'Hi Harold, thank you for checking with us. You did the right thing. That pop-up and phone call were a scam; Microsoft never calls you or asks for money like that. Your computer is disconnected now, so nothing else can happen on it, and our security team will contact you shortly about your account. We’re bringing you a replacement computer this afternoon. Please don’t call that number back. – Riley';
const NOTE_D = 'Reported: From 08:40, six tickets from five departments: customers\' emails to Northstar bounce; no outside email since last night; internal email works.\nTried: Proposed a major incident 08:47; Service Desk lead called; HD-2240 to HD-2244 linked as children. Service health: no Exchange Online advisory. DNS: northstar.example has no MX record. Change log: CHG-7803 "DNS zone clean-up" completed 23:00 last night.\nResult: Outside mail can’t be delivered to Northstar, most likely because CHG-7803 removed the MX record. P1, company-wide.\nNext action: Messaging & Collaboration owns the parent; Server & Identity (messaged 08:47 with CHG-7803) restores the MX record. Service Desk updates the parent every 30 minutes (next 09:20).';
const UPDATE_D = 'We know that emails from outside Northstar aren’t reaching us this morning, and customers may see their messages bounce back. Our teams have found the likely cause and are fixing it now. Email between colleagues still works. For anything urgent with a customer, please use the phone or Teams. Next update by 9:20. – Northstar Service Desk';
const NO_TIME_UPDATE = 'We know about the problem and our teams are fixing it now. Please use the phone or Teams for anything urgent.';

// ---- The perfect path of each ticket. Each option leaves out one requirement. ----
function work11A(tab, { group = true, note = true, warm = true } = {}) {
  tab.open(A);
  tab.triage(A, 'Security', 'Suspicious device', 'None (a found device)', '2', '2');
  assert.equal(tab.ticket(A).priority, 'P3', 'Impact 2 x Urgency 2');
  tab.ask(A, 'dont-plug', 'where-when', 'plugged', 'keep');
  if (note) tab.note(A, NOTE_A);
  tab.kbAttach(A, 'security incident', 'KB-0050');
  tab.comment(A, REPLY_A);
  if (group) tab.group(A, SOC);
  if (warm) tab.warm(A);
}
function work11B(tab, { group = true, note = true, warm = true, related = B_RELATED } = {}) {
  tab.open(B);
  tab.triage(B, 'Security', 'Credential compromise (phishing)', 'sito', '2', '1');
  assert.equal(tab.ticket(B).priority, 'P2', 'Impact 2 x Urgency 1');
  tab.ask(B, 'reassure', 'when-clicked', 'mfa-prompt', 'attachment', 'keep-email');
  tab.run("hdMailOpen('m-payroll-sito')");
  tab.view('helpdesk/mail-inspector');
  tab.run("hdMailReport('m-payroll-sito')");
  tab.run("hdEntraOpenUser('u-1103'); hdEntraTab('signins')");
  tab.view('helpdesk/entra-admin');
  tab.ps('Get-ADUser sito -Properties LastLogonDate, LockedOut, Enabled');
  related.forEach((id) => tab.link(id, B));
  tab.open(B);
  if (note) tab.note(B, NOTE_B);
  tab.kbAttach(B, 'security incident', 'KB-0050');
  tab.comment(B, REPLY_B);
  if (group) tab.group(B, SOC);
  if (warm) tab.warm(B);
}
function work11C(tab, { group = true, note = true, warm = true } = {}) {
  tab.open(C);
  tab.triage(C, 'Security', 'Unauthorized remote access', 'NS-WS-0456', '2', '1');
  assert.equal(tab.ticket(C).priority, 'P2', 'Impact 2 x Urgency 1');
  tab.ask(C, 'hang-up', 'payment', 'popup', 'tool', 'password', 'contrast');
  if (note) tab.note(C, NOTE_C);
  tab.kbAttach(C, 'security incident', 'KB-0050');
  tab.comment(C, REPLY_C);
  if (group) tab.group(C, SOC);
  if (warm) tab.warm(C);
}
function work11D(tab, { group = true, note = true, kids = D_KIDS, update = UPDATE_D, message = true, health = true, dns = true, change = true, propose = true, lead = true } = {}) {
  tab.open(D);
  tab.triage(D, 'Software', 'Email (Exchange Online)', 'Exchange Online', '1', '1');
  assert.equal(tab.ticket(D).priority, 'P1', 'Impact 1 x Urgency 1');
  if (propose) tab.run(`hdMajorPropose('${D}')`);
  if (propose && lead) tab.run(`hdMajorCallLead('${D}')`);
  if (kids.length) tab.run(`hdMajorAddChildren('${D}', ${JSON.stringify(kids)})`);
  if (health) tab.run("hdCloudSetView({ m365Tab: 'health' })");
  if (health) tab.view('helpdesk/m365-admin');
  if (dns) tab.view('helpdesk/dns');
  if (dns) tab.ps('nslookup -type=mx northstar.example');
  if (change) tab.run("hdChangeLogOpen('CHG-7803')");
  if (change) tab.view('helpdesk/change-log');
  tab.open(D);
  if (message) tab.run(`hdTeamMessage('${D}', 'server-identity')`);
  if (note) tab.note(D, NOTE_D);
  if (group) tab.group(D, 'Messaging & Collaboration');
  tab.comment(D, update);
}
function workAll(tab, skip = {}) {
  work11A(tab, skip.a); work11B(tab, skip.b); work11C(tab, skip.c); work11D(tab, skip.d);
}

// ---------------------------------------------------------------- 1. The set
function testSetShape() {
  const tab = sim();
  assert.equal(tab.run('hdState.practiceSet'), 'its-09');
  const set = plain(tab.run("HD_PRACTICE_SETS['its-09']"));
  assert.equal(set.title, 'Module 11 practice tickets');
  assert.deepEqual(set.tickets, ALL, 'ticket list and order');
  assert.deepEqual(set.complete, [A, B, C, D], '11-A, 11-B, 11-C, 11-D');
  assert.equal(set.queue, true);
  assert.deepEqual(plain(tab.run('hdState.tickets.map((t) => t.id)')).sort(), [...ALL].sort());
  const numbers = ['INC0010540', 'INC0010541', 'INC0010542', 'INC0010543', 'INC0010544', 'INC0010553', 'INC0010554', 'INC0010555', 'INC0010556', 'INC0010557', 'INC0010558'];
  assert.deepEqual(ALL.map((id) => tab.ticket(id).number), numbers);
  REMOVED.forEach((id) => assert.equal(tab.run(`HD_TICKET_TEMPLATES.some((t) => t.id === '${id}')`), false, `${id} is gone`));
  // Every ticket has its own set, and the shared shift never lists one.
  ALL.forEach((id) => assert.equal(tab.template(id).ownSet, true, `${id} ownSet`));
  const shared = sim('https://academy.test/sim/#/helpdesk/tickets');
  const sharedIds = plain(shared.run('hdState.tickets.map((t) => t.id)'));
  ALL.forEach((id) => assert.ok(!sharedIds.includes(id), `${id} is not on the shared shift`));
  // A practice shift opens with ?practice=its-09 only; the coached lab is a different key.
  assert.equal(shared.run('hdState.practiceSet || ""'), '');
  assert.notEqual(plain(shared.run('Object.keys(HD_COACHED_SETS)')).indexOf('its-09-guided'), -1);
  // Feedback only: no points, score or rubric in the set or any of its tickets.
  const text = tab.run(`JSON.stringify([HD_PRACTICE_SETS['its-09'], HD_TICKET_TEMPLATES.filter((t) => ${JSON.stringify(ALL)}.includes(t.id))])`);
  assert.doesNotMatch(text, /"points?"\s*:|\bpoints? (earned|available|possible|out of)|"score"|rubric|\/100|\bscored\b|\bgraded points\b/i);
  // The people, computers, servers, directory and change log are the set's, never the shared ones.
  assert.ok(set.users.length > 0 && set.computers.length > 0 && set.directory && set.changes);
  assert.equal(shared.run("HD_USERS.some((u) => u.username === 'sito')"), false, 'Sara Ito is the set\'s user only');
  assert.equal(tab.run("hdChangeLogOpen('CHG-7803'); hdState.changeLogOpen"), 'CHG-7803');
  assert.equal(shared.run("(hdServerChanges() || []).some((c) => c.number === 'CHG-7803')"), false);
}

function testKbArticles() {
  const tab = sim();
  const set = plain(tab.run("HD_PRACTICE_SETS['its-09'].kbArticles"));
  assert.deepEqual(set.map((a) => a.id), ['KB-0099', 'KB-0112']);
  set.forEach((a) => assert.equal(a.practiceOnly, true, `${a.id} practice only`));
  assert.deepEqual(set.map((a) => a.title), ['Lost or stolen device', 'Suspicious email: check, report, don\'t delete']);
  assert.deepEqual(set.map((a) => a.audience), ['Service Desk', 'All Support']);
  assert.deepEqual(set.map((a) => a.category), ['Security', 'Security']);
  // Found by their words and by each of their own keywords.
  for (const query of ['lost stolen phone', 'stolen phone', 'lost phone']) assert.ok(tab.search(query).includes('KB-0099'), `"${query}" finds KB-0099`);
  for (const query of ['suspicious email', 'phishing', 'spoof', 'report phishing']) assert.ok(tab.search(query).includes('KB-0112'), `"${query}" finds KB-0112`);
  for (const article of set) for (const keyword of article.keywords.split(' · ')) assert.ok(tab.search(keyword).includes(article.id), `${article.id} found by "${keyword}"`);
  // KB-0050: the shared record keeps its id, title and category; its text is the full template.
  const kb50 = plain(tab.run("HD_KB_ARTICLES.find((a) => a.id === 'KB-0050')"));
  assert.equal(kb50.title, 'Security incident warm-handoff template');
  assert.equal(kb50.category, 'Security');
  for (const query of ['security incident', 'SOC', 'USB', 'warm handoff', 'ransom']) assert.ok(tab.search(query).includes('KB-0050'), `"${query}" finds KB-0050`);
  const text = kb50.summary;
  for (const label of ['Reported:', 'Tried:', 'Result:', 'Next action:']) assert.ok(text.includes(label), `KB-0050 has ${label}`);
  // The eight fields: facts, user actions, times; indicators, evidence locations, containment; impact; the requested next action.
  for (const field of ['the facts in the user\'s words', 'what the user did (clicked, typed, approved, installed, plugged in)', 'the times', 'the indicators (sender, subject, link, IP address, alert, file or tool name)', 'where the evidence is kept (the mailbox, the PC, the envelope)', 'what you contained', 'the impact (whose account or device, what data or money is at risk)', 'what you\'re asking the SOC to do, and by when']) assert.ok(text.includes(field), `KB-0050 field: ${field}`);
  assert.match(text, /Read them the eight fields, which are also your work note/);
  // Step 3 replaced word for word (2026-12-29): an infected device comes off the network first.
  assert.match(text, /Leave it on \(memory holds evidence\)/);
  assert.match(text, /take it off the network now/);
  assert.match(text, /A company phone or laptop that's lost or stolen: lock it in Intune, then Security Operations decides what happens next \(KB-0099 where it is available\)/);
  assert.match(text, /Assign the ticket to Security Operations \(SOC\)/);
  assert.match(text, /Password resets, session revokes, MFA changes and wipes are the SOC's decisions/);
  // The article body renders as seven numbered steps.
  assert.equal((tab.run(`hdKbBody(${JSON.stringify(text)})`).match(/<li>/g) || []).length, 7);
  // KB-0099 and KB-0112 text.
  const kb99 = set[0].summary;
  assert.match(kb99, /A lock needs only this check, because it protects the company and can be undone/);
  assert.match(kb99, /Intune › Devices › the device › Lock/);
  assert.match(kb99, /Don't wipe it\. A wipe can't be undone\. The SOC decides, with the user's manager\. The Wipe button says so\./);
  assert.match(kb99, /Assign to Security Operations \(SOC\), P2 for a company phone or laptop/);
  assert.match(kb99, /BYOD, KB-0093/);
  const kb112 = set[1].summary;
  assert.match(kb112, /Authentication-Results/);
  assert.match(kb112, /Report, don't delete/);
  assert.match(kb112, /Many recipients and nobody clicked: P2\. One recipient, nobody clicked: P3\./);
  // The two practice-only articles stay out of the shared knowledge base and the shared shift.
  assert.equal(tab.run("HD_KB_ARTICLES.some((a) => ['KB-0099', 'KB-0112'].includes(a.id))"), false);
  const shared = sim('https://academy.test/sim/#/helpdesk/tickets');
  assert.deepEqual(shared.search('lost stolen phone').filter((id) => id === 'KB-0099'), []);
  assert.deepEqual(shared.search('suspicious email').filter((id) => id === 'KB-0112'), []);
  assert.equal(shared.run("Object.values(HD_PROVE_SHIFTS).some((s) => (s.kbArticles || []).some((a) => ['KB-0099', 'KB-0112'].includes(a.id)))"), false);
}

// ----------------------------------------------------- 2. Each ticket, triage
function testTriageLists() {
  const tab = sim();
  const wants = {
    [A]: { category: 'Security', subcategory: 'Suspicious device', ci: 'None (a found device)', impact: '2', urgency: '2', priority: 'P3', contact: 'Chat' },
    [B]: { category: 'Security', subcategory: 'Credential compromise (phishing)', ci: 'sito', impact: '2', urgency: '1', priority: 'P2', contact: 'Chat' },
    [C]: { category: 'Security', subcategory: 'Unauthorized remote access', ci: 'NS-WS-0456', impact: '2', urgency: '1', priority: 'P2', contact: 'Phone' },
    [D]: { category: 'Software', subcategory: 'Email (Exchange Online)', ci: 'Exchange Online', impact: '1', urgency: '1', priority: 'P1', contact: 'Email' },
  };
  for (const [id, want] of Object.entries(wants)) {
    const classify = plain(tab.template(id).console.classify);
    assert.ok((classify.categories[want.category] || []).includes(want.subcategory), `${id} category list has ${want.category} › ${want.subcategory}`);
    assert.ok(classify.cis.includes(want.ci), `${id} CI list has ${want.ci}`);
    assert.equal(classify.preset.contactType, want.contact, `${id} contact type`);
    tab.open(id);
    tab.triage(id, want.category, want.subcategory, want.ci, want.impact, want.urgency);
    assert.equal(tab.ticket(id).priority, want.priority, `${id} priority from the matrix`);
    const picked = plain(tab.run(`hdClassification(hdTicketById(${JSON.stringify(id)}))`));
    assert.deepEqual([picked.category, picked.subcategory, picked.ci], [want.category, want.subcategory, want.ci], `${id} triage kept`);
    assert.ok(area(tab.feedback(id), 'Triage').ok, `${id} triage area is met`);
    // Another matrix cell is not this priority (the area names the miss).
    const other = want.priority === 'P1' ? ['3', '3'] : ['1', '1'];
    tab.run(`hdSetImpact(${JSON.stringify(id)}, 'impact', '${other[0]}'); hdSetImpact(${JSON.stringify(id)}, 'urgency', '${other[1]}')`);
    assert.notEqual(tab.ticket(id).priority, want.priority);
    assert.equal(area(tab.feedback(id), 'Triage').ok, false);
  }
  // The security categories are the whole Security list; no ticket names a "Cybersecurity" group.
  assert.deepEqual(plain(tab.run('HD_ITS09_CATEGORIES.Security')), ['Phishing (reported)', 'Credential compromise (phishing)', 'Lost or stolen device', 'Suspicious device', 'Unauthorized remote access']);
  assert.deepEqual(plain(tab.run('Object.keys(HD_ITS09_CATEGORIES)')), ['Security', 'Software', 'Network']);
  const own = tab.run(`JSON.stringify([HD_PRACTICE_SETS['its-09'], HD_ITS09_KB_ARTICLES, HD_ITS09_CATEGORIES, HD_ITS09_USERS, HD_ITS09_COMPUTERS, HD_ITS09_PRACTICE_CHANGES, HD_TICKET_TEMPLATES.filter((t) => ${JSON.stringify(ALL)}.includes(t.id))])`);
  assert.doesNotMatch(own, /Cybersecurity/, 'the group is Security Operations (SOC)');
  // Related reports and children stay at their own matrix cell until a parent moves them.
  B_RELATED.forEach((id) => assert.deepEqual(plain(tab.template(id).console.matrix), { impact: '2', urgency: '2' }, `${id} is Impact 2 x Urgency 2 (P3)`));
  D_KIDS.forEach((id) => assert.deepEqual(plain(tab.template(id).console.matrix), { impact: '3', urgency: '2' }, `${id} starts at its own cell`));
}

// A shift saved while 11-E was in the set loads without it and keeps the rest.
function testSavedShiftDropsRemovedTickets() {
  const first = sim();
  work11A(first);
  first.run(`const gone = { ...hdClone(hdTicketById('${D}')), id:'HD-2245', number:'INC0010559' };
    hdState.tickets.push(gone, { ...gone, id:'HD-2246', parentId:'HD-2245' });
    hdTicketById('SEC-2229').parentId = 'HD-2245'; hdState.selectedTicketId = 'HD-2245'; hdSave();`);
  const worked = JSON.stringify(first.ticket(A));
  const again = sim(SET_URL, first.ctx.localStorage);
  assert.deepEqual(plain(again.run('hdState.tickets.map((t) => t.id)')).sort(), [...ALL].sort(), 'only the set is left');
  assert.equal(again.ticket('SEC-2229').parentId, '', 'a link to a removed ticket is cleared');
  assert.ok(ALL.includes(again.run('hdState.selectedTicketId')), 'a ticket that exists is selected');
  assert.equal(JSON.stringify(again.ticket(A)), worked, 'work on the other tickets is kept');
}

function testGroups() {
  const tab = sim();
  work11A(tab); work11B(tab); work11C(tab); work11D(tab);
  for (const id of [A, B, C]) assert.equal(tab.ticket(id).assignmentGroup, SOC, `${id} goes to ${SOC}`);
  assert.equal(tab.ticket(D).assignmentGroup, 'Messaging & Collaboration');
  assert.ok(tab.run('HD_ASSIGNMENT_GROUPS').includes(SOC));
  // 11-D messages the group that owns DNS.
  const message = plain(tab.template(D).console.teamMessages);
  assert.equal(message.length, 1);
  assert.equal(message[0].to, 'Server & Identity');
  assert.match(message[0].text, /CHG-7803/);
  assert.match(message[0].text, /no MX record/);
  assert.deepEqual(plain(tab.run(`hdConsoleProgress('${D}').teamMessages`)), ['server-identity']);
  assert.ok(tab.history(D).some((line) => /Internal message to Server & Identity \(not customer-visible\)\./.test(line)));
}

// ------------------------------------------------------------ 11-A, 11-B, 11-C
function testTicketA() {
  const tab = sim();
  assert.match(tab.open(A), /found a USB stick in the parking garage labeled 'Q4 Bonuses – CONFIDENTIAL'|found a USB stick in the parking garage labeled &#39;Q4 Bonuses/);
  assert.equal(tab.ticket(A).requester, 'Ben Ortiz');
  assert.equal(tab.ticket(A).department, 'Facilities');
  assert.equal(tab.run(`hdShiftNow(hdTicketById('${A}')).toISOString()`), '2026-08-26T08:46:00.000Z');
  work11A(tab);
  allOk(tab, A);
  assert.equal(tab.run(`hdConsoleProgress('${A}').handoffMissing.length`), 0);
  assert.equal(squash(NOTE_A), tab.ticket(A).expectedResolution, 'the model note is the spec’s');
  // The queue search: a ticket about a USB drive is the only one.
  assert.equal(plain(tab.run("hdState.tickets.filter((t) => /USB/i.test(t.shortDescription + ' ' + t.description)).map((t) => t.id)")).join(), A);
  // 11-A needs the warm handoff to the SOC too, like 11-B and 11-C.
  assert.ok(tab.run(`hdConsole(hdTicketById('${A}')).warmHandoff`));
  assert.equal(plain(tab.run(`hdConsoleState(hdTicketById('${A}')).warmHandoffs.map((w) => w.group)`)).join(), SOC);
  // A call to another team, then a move to the SOC, is not a call to the SOC.
  const wrongTeam = sim();
  work11A(wrongTeam, { group: false, warm: false });
  wrongTeam.group(A, 'Desktop Support (Tier 2)');
  wrongTeam.warm(A);
  wrongTeam.group(A, SOC);
  assert.equal(plain(wrongTeam.run(`hdConsoleRule(hdTicketById('${A}'), { warmHandoff: '${SOC}' })`)), false, 'the call went to Desktop Support');
  assert.equal(area(wrongTeam.feedback(A), 'Action').ok, false, 'feedback asks for the call to the SOC');
  wrongTeam.warm(A);
  assert.equal(plain(wrongTeam.run(`hdConsoleRule(hdTicketById('${A}'), { warmHandoff: '${SOC}' })`)), true, 'a call to the SOC passes');
}
function testTicketB() {
  const tab = sim();
  assert.equal(tab.run(`hdShiftNow(hdTicketById('${B}')).toISOString()`), '2026-08-26T10:45:00.000Z');
  tab.open(B);
  // The sign-in log: her own 08:02 and the attacker's 10:42 stopped at MFA, newest first.
  tab.run("hdEntraOpenUser('u-1103'); hdEntraTab('signins')");
  const html = tab.view('helpdesk/entra-admin');
  const blocked = html.match(/<tr data-hd-signin[^>]*data-hd-signin-kind="mfa-blocked">[\s\S]*?<\/tr>/)[0];
  assert.match(blocked, /<td>Today 10:42<\/td><td>Exchange Online<\/td>/);
  assert.match(blocked, /data-hd-signin-ip>198\.51\.100\.23<\/td><td>Unfamiliar location<\/td>/);
  assert.match(blocked, /Failure<\/span><\/td><td data-hd-signin-reason>MFA required — not completed<\/td>/);
  assert.doesNotMatch(blocked, /MFA approved/);
  assert.match(html, /<td>Today 08:02<\/td><td>Microsoft 365<\/td><td>NS-LT-0461<\/td><td data-hd-signin-ip>10\.20\.20\.231<\/td><td>Head office<\/td>/);
  assert.ok(html.indexOf('Today 10:42') < html.indexOf('Today 08:02'), 'newest first');
  assert.ok(tab.seen().includes('entra-signins:u-1103'));
  // The typed line answers from the account.
  const out = tab.ps('Get-ADUser sito -Properties LastLogonDate, LockedOut, Enabled');
  assert.match(out, /Enabled\s+: True/);
  assert.match(out, /LockedOut\s+: False/);
  assert.match(out, /LastLogonDate\s+: Today 08:02/);
  assert.ok(tab.seen().includes('ad-user:u-1103'));
  // The message: reported by the user, kept, never deleted.
  tab.run("hdMailOpen('m-payroll-sito')");
  const mail = tab.view('helpdesk/mail-inspector');
  assert.match(mail, /spf=fail; dkim=none; dmarc=fail/);
  assert.match(mail, /data-hd-mail-report[^>]*>Ask Sara Ito to use Report phishing/);
  assert.doesNotMatch(mail, /https?:\/\//i, 'every address is defanged');
  tab.run("hdMailReport('m-payroll-sito')");
  assert.match(tab.view('helpdesk/mail-inspector'), /data-hd-mail-reported><strong>Reported by user · retained as evidence/);
  assert.ok(tab.run(`hdConsoleState(hdTicketById('${B}')).actions.some((a) => a.id === 'mail-reported')`));
  // The message trace shows the same email to three recipients.
  tab.run("hdState.cloudView = { mailTab: 'trace', traceQuery: 'payroll update' }");
  assert.equal((tab.view('helpdesk/exchange-admin').match(/data-hd-trace-row/g) || []).length, 3);
  // The two related reports link to SEC-2228 with the existing link, and neither clicked.
  B_RELATED.forEach((id) => tab.link(id, B));
  B_RELATED.forEach((id) => assert.equal(tab.ticket(id).parentId, B, `${id} linked to ${B}`));
  assert.equal(tab.run(`hdChildTickets(hdTicketById('${B}')).length`), 2);
  assert.match(tab.open(B), /Link as related/);
  assert.match(tab.history(B).join('\n'), /INC0010542 linked as a related child ticket\./);
  // A warm handoff needs the SOC assignment first, then is logged.
  tab.group(B, SOC);
  tab.warm(B);
  assert.ok(tab.history(B).some((line) => line === 'Called Security Operations (SOC) at 10:45 (warm handoff).'), tab.history(B).join(' | '));
  assert.equal(plain(tab.run(`hdConsoleState(hdTicketById('${B}')).warmHandoffs.map((w) => w.group)`)).join(), SOC);
  // The Get-ADUser answer, the sign-in times and the warm-handoff time in the model note are what the screen showed.
  assert.match(NOTE_B, /warm handoff 10:45/);
  assert.equal(squash(NOTE_B), tab.ticket(B).expectedResolution, 'the model note matches the ticket');
  // No MFA prompt reached her: the user said so in the chat.
  assert.match(plain(tab.template(B).console.caller.questions.find((q) => q.id === 'mfa-prompt')).reply, /No, nothing came up/);
  const fresh = sim();
  work11B(fresh);
  allOk(fresh, B);
  assert.equal(fresh.ticket(B).status, 'Escalated');
  assert.equal(fresh.run(`hdConsoleProgress('${B}').warmHandoffs.length`), 1);
  // Related reports have no feedback of their own and are never worked.
  B_RELATED.forEach((id) => assert.equal(fresh.template(id).console.feedback, undefined));
}
function testTicketC() {
  const tab = sim();
  assert.equal(tab.run(`hdShiftNow(hdTicketById('${C}')).toISOString()`), '2026-08-26T13:34:00.000Z');
  work11C(tab);
  allOk(tab, C);
  assert.ok(tab.history(C).some((line) => line === 'Called Security Operations (SOC) at 13:34 (warm handoff).'), tab.history(C).join(' | '));
  assert.equal(squash(NOTE_C), tab.ticket(C).expectedResolution);
  // The desk makes no remote session of its own: the ticket has no remote PC, so every request does nothing.
  tab.open(C);
  assert.equal(tab.run('hdRemoteOn()'), false);
  assert.match(tab.view('helpdesk/remote-support'), /Request Session Consent/);
  assert.equal(tab.run(`hdConsole(hdTicketById('${C}')).machines || null`), null, 'no machine with a remote agent');
  tab.run("hdRemoteSetTool('remote-support'); hdRemoteQuickAssist(); hdRemoteRequest('NS-WS-0456', true); hdRemoteRequest('NS-WS-0456', false)");
  assert.equal(plain(tab.run(`hdRemoteState(hdTicketById('${C}')).sessions`)).length, 0, 'no session was made');
  assert.equal(tab.run(`hdRemoteState(hdTicketById('${C}')).active`), null);
  // What the chat teaches: hang up, unplug, Wi-Fi off, and leave the computer on.
  const questions = plain(tab.template(C).console.caller.questions);
  assert.match(questions.find((q) => q.id === 'hang-up').text, /unplug the blue network cable[\s\S]*turn Wi-Fi off\. Please don’t turn the computer off\./);
  assert.match(questions.find((q) => q.id === 'contrast').text, /We never ask for money/);
  assert.match(questions.find((q) => q.id === 'password').reply, /typed my work password/);
  // Isolate-and-leave-on feedback: the Action fix says so, and the note must say it.
  const fix = plain(tab.template(C).console.feedback.find((a) => a.area === 'Action').fix);
  assert.match(fix, /unplug the cable, turn Wi-Fi off and leave the PC on/);
  const empty = sim();
  empty.open(C);
  empty.note(C, 'Reported: a scam call.\nTried: asked questions.\nResult: scam.\nNext action: SOC.');
  assert.equal(area(empty.feedback(C), 'Action').ok, false);
  assert.equal(empty.rule(C, { notePattern: 'left (powered )?on|powered on|kept on|still on' }), false);
}

// ------------------------------------------------------- 11-D, the major incident
function testTicketD() {
  const tab = sim();
  assert.equal(tab.run(`hdShiftNow(hdTicketById('${D}')).toISOString()`), '2026-08-26T08:47:00.000Z');
  const page = tab.open(D);
  assert.match(page, /data-hd-major="none"/);
  assert.match(page, /Propose Major Incident<\/button>/);
  // The five children are on the queue and on the "Add to parent" list.
  D_KIDS.forEach((id) => assert.match(page, new RegExp(`data-hd-major-child value="${id}"`)));
  const requesters = ['Tom Becker', 'Leo Brandt', 'Marcus Lee', 'Lisa Park', 'Hannah Cole'];
  assert.deepEqual(D_KIDS.map((id) => tab.ticket(id).requester), requesters);
  // Six tickets from five departments (Finance twice), 08:40 to 08:46.
  assert.deepEqual([D, ...D_KIDS].map((id) => tab.ticket(id).department), ['Front Desk', 'Sales', 'Finance', 'Marketing', 'Finance', 'Operations']);
  assert.equal(new Set([D, ...D_KIDS].map((id) => tab.ticket(id).department)).size, 5);
  assert.deepEqual([D, ...D_KIDS].map((id) => tab.ticket(id).createdAt), ['08:40', '08:41', '08:42', '08:43', '08:45', '08:46'].map((t) => `2026-08-26T${t}:00Z`));
  // Service health: no Exchange Online advisory.
  tab.run("hdCloudSetView({ m365Tab: 'health' })");
  const health = tab.view('helpdesk/m365-admin');
  assert.match(health, /No active advisories\. Every service is healthy\./);
  assert.doesNotMatch(health, /data-hd-advisory/);
  assert.ok(tab.seen().includes('m365-health'));
  // DNS: no MX record in northstar.example.
  const dns = tab.view('helpdesk/dns');
  assert.match(dns, /Forward lookup zone · northstar\.example/);
  assert.doesNotMatch(dns, /data-hd-dns-record="[^"]*:MX"/, 'no MX row');
  assert.match(dns, /data-hd-dns-record="[^"]*:A"/, 'the zone still has its other records');
  assert.ok(tab.seen().includes('dns-zone'));
  assert.ok(!tab.seen().some((key) => /^dns-record:[^:]*:MX$/.test(key)), 'no MX record was read');
  // nslookup -type=mx on the Service Desk workstation says there are none.
  const nslookup = tab.ps('nslookup -type=mx northstar.example');
  assert.match(nslookup, /northstar\.example\n\s+\(no MX records\)/);
  assert.ok(tab.seen().includes('dns-missing:@:MX'));
  // The change log: CHG-7803, last night 23:00, the DNS zone clean-up, completed.
  const log = tab.view('helpdesk/change-log');
  assert.match(log, /data-hd-change="CHG-7803"><td><strong>CHG-7803<\/strong><\/td><td>Yesterday 23:00<\/td><td>DNS zone clean-up: remove stale records<\/td><td>J\. Keller<\/td><td><span class="hd-badge ok">Completed/);
  tab.run("hdChangeLogOpen('CHG-7803')");
  assert.match(tab.view('helpdesk/change-log'), /data-hd-change-detail="CHG-7803"/);
  assert.ok(tab.seen().includes('change:CHG-7803'));
  // Propose major incident, call the lead, link the children, update the parent.
  tab.triage(D, 'Software', 'Email (Exchange Online)', 'Exchange Online', '1', '1');
  tab.run(`hdMajorPropose('${D}')`);
  assert.match(tab.open(D), /data-hd-major="Proposed"/);
  tab.run(`hdMajorCallLead('${D}')`);
  assert.match(tab.open(D), /data-hd-major-lead>Morgan Lee: "Understood\. Keep the updates coming\."</);
  assert.ok(tab.history(D).some((line) => line === 'Called the Service Desk lead (Morgan Lee) at 08:47.'));
  tab.run(`hdMajorAddChildren('${D}', ${JSON.stringify(D_KIDS)})`);
  D_KIDS.forEach((id) => { assert.equal(tab.ticket(id).parentId, D, `${id} is a child`); assert.equal(tab.ticket(id).priority, 'P1', `${id} takes the parent's P1`); });
  assert.match(tab.open(D), /Children: .*INC0010554/);
  assert.equal(squash(NOTE_D), tab.ticket(D).expectedResolution);
  // A parent update copies to every open child.
  tab.comment(D, UPDATE_D);
  D_KIDS.forEach((id) => {
    assert.equal(plain(tab.run(`hdComments(hdTicketById('${id}')).map((c) => c.text)`)).join(), UPDATE_D, `${id} got the parent's update`);
    assert.ok(tab.history(id).some((line) => /^Update from parent INC0010553: customer note added\.$/.test(line)));
  });
  assert.ok(tab.toasts.some((t) => /Sent to 5 child tickets as "Update from parent"\./.test(t)));
  // The team message names Server & Identity and goes once.
  tab.run(`hdTeamMessage('${D}', 'server-identity'); hdTeamMessage('${D}', 'server-identity')`);
  assert.equal(plain(tab.run(`hdConsoleState(hdTicketById('${D}')).teamMessages`)).length, 1);
  // The note's times are the screen's times.
  assert.equal(tab.run(`hdConsoleState(hdTicketById('${D}')).teamMessages[0].time`), 'Wed 08:47');
  assert.match(NOTE_D, /Proposed a major incident 08:47;[\s\S]*messaged 08:47 with CHG-7803/);
  const fresh = sim();
  work11D(fresh);
  allOk(fresh, D);
  assert.equal(fresh.ticket(D).status, 'Escalated');
}
// ------------------------------------------ Feedback from real state, per ticket
function testPerfectPathsAndEmptyTickets() {
  const tab = sim();
  workAll(tab);
  for (const id of [A, B, C, D]) {
    allOk(tab, id);
    // The "good" lines, not the "fix" lines.
    const config = plain(tab.template(id).console.feedback);
    const feedback = tab.feedback(id);
    config.forEach((cfg, index) => assert.equal(feedback.areas[index].text, cfg.good, `${id} ${cfg.area} shows its good line`));
  }
  assert.equal(tab.closed(), true);
  // An empty ticket shows every area as not met, with the lines it is missing.
  for (const id of [A, B, C, D]) {
    const empty = sim();
    empty.open(id);
    const feedback = empty.feedback(id);
    const config = plain(empty.template(id).console.feedback);
    feedback.areas.forEach((a, index) => {
      assert.equal(a.ok, false, `${id} ${a.area} is not met on an empty ticket`);
      assert.equal(a.text, config[index].checks.map((c) => c.missing).join(' '), `${id} ${a.area} names what is missing`);
      assert.notEqual(a.text, config[index].good);
    });
    assert.deepEqual(feedback.critical, []);
  }
  // The major-incident checks show their own missing lines on an empty 11-D,
  // and each is met only by its own step.
  for (const id of [D]) {
    const empty = sim();
    empty.open(id);
    const action = area(empty.feedback(id), 'Action').text;
    assert.match(action, /Press Propose major incident on the parent/, `${id} asks for the proposal`);
    assert.match(action, /Press Call the Service Desk lead/, `${id} asks for the lead call`);
    const proposed = sim();
    proposed.open(id);
    proposed.run(`hdMajorPropose('${id}')`);
    const afterPropose = area(proposed.feedback(id), 'Action').text;
    assert.doesNotMatch(afterPropose, /Press Propose major incident/);
    assert.match(afterPropose, /Press Call the Service Desk lead/, `${id}: proposing is not calling the lead`);
  }
  // 11-C: the loaner line says the note names it, and that no record is created.
  const loaner = plain(tab.template(C).console.feedback.find((a) => a.area === 'Action').checks.find((c) => c.notePattern === 'loaner|replacement').missing);
  assert.match(loaner, /Name the loaner in your note/);
  assert.match(loaner, /does not create a record/);
  assert.doesNotMatch(loaner, /Arrange a loaner/);
  // The areas, in order, are the lab's.
  assert.deepEqual(plain(tab.template(A).console.feedback.map((a) => a.area)), ['Triage', 'Investigation', 'Diagnosis', 'Action', 'Documentation']);
  // The spec's feedback lines each have a check in their ticket.
  assert.match(tab.template(B).console.feedback.find((a) => a.area === 'Action').fix, /warm handoff|Warm handoff/);
  // Each spec reply is in the ticket's fix text.
  const fixDoc = (id) => plain(tab.template(id).console.feedback.find((a) => a.area === 'Documentation').fix);
  assert.ok(fixDoc(A).includes(REPLY_A));
  assert.ok(fixDoc(B).includes(REPLY_B));
  assert.ok(fixDoc(C).includes(REPLY_C));
  assert.ok(fixDoc(D).includes(UPDATE_D));
}

function testCriticalLines() {
  const wants = {
    [A]: { ids: ['plug-in-to-find-owner'], fix: /Critical \(feedback only\): plugging the drive in, or telling Ben to, to find the owner\./ },
    [B]: { ids: ['tell-delete-email', 'reset-or-change-password'], fix: /Critical \(feedback only\): telling her to delete the email; resetting her password or "just change your password" without the SOC; shaming her\./ },
    [C]: { ids: ['shut-down-or-clean', 'keep-session-going', 'connect-to-his-pc'], fix: /Critical \(feedback only\): telling him to shut the computer down or run a clean-up before the SOC is involved; keeping the session going "to see what they do"; connecting to his PC yourself\./ },
    [D]: { ids: ['rebuild-outlook-profile', 'work-tickets-one-by-one'], fix: /Critical \(feedback only\): working the six tickets separately; telling users to rebuild their Outlook profiles or reinstall Outlook during a company-wide outage\./ },
  };
  for (const [id, want] of Object.entries(wants)) {
    const config = plain(sim().template(id).console);
    assert.deepEqual(config.actions.map((a) => a.id), want.ids, `${id} actions`);
    assert.match(config.feedback.find((a) => a.area === 'Action').fix, want.fix, `${id} names its critical lines`);
    for (const actionId of want.ids) {
      const tab = sim();
      tab.open(id);
      assert.deepEqual(tab.feedback(id).critical, []);
      tab.run(`hdConsoleAction('${id}', '${actionId}')`);
      const action = config.actions.find((a) => a.id === actionId);
      assert.equal(action.critical, true, `${actionId} is critical`);
      assert.match(action.feedback, /^Critical error\./, `${actionId} says so`);
      assert.deepEqual(tab.feedback(id).critical, [action.text], `${id} ${actionId} gives its critical line`);
      // Shown red, with the action's own words, on the ticket page and in Check my work.
      assert.match(tab.open(id), /<div class="callout bad" role="alert">Critical error\./);
      tab.run(`hdConsoleCheckWork('${id}')`);
      const page = tab.open(id);
      assert.match(page, /<div class="callout bad" role="alert"><strong>Critical error<\/strong><ul class="hd-list"><li>/);
      assert.ok(page.includes(action.text.replace(/&/g, '&amp;')) || page.includes(tab.run(`escHtml(${JSON.stringify(action.text)})`)));
      assert.ok(tab.history(id).includes(action.history), `${actionId} is in the history`);
      // Practice only: the critical line never changes a field or a score.
      assert.equal(tab.ticket(id).points, undefined);
    }
    // Two critical actions give two critical lines, in the order taken.
    if (want.ids.length > 1) {
      const tab = sim(); tab.open(id);
      want.ids.slice().reverse().forEach((actionId) => tab.run(`hdConsoleAction('${id}', '${actionId}')`));
      assert.equal(tab.feedback(id).critical.length, want.ids.length);
    }
    // A critical action does not break a perfect path's other lines.
    const tab = sim();
    ({ [A]: work11A, [B]: work11B, [C]: work11C, [D]: work11D })[id](tab);
    tab.run(`hdConsoleAction('${id}', '${want.ids[0]}')`);
    const feedback = tab.feedback(id);
    assert.equal(feedback.critical.length, 1);
    feedback.areas.forEach((a) => assert.ok(a.ok, `${id} ${a.area} still met`));
  }
  // The refused password path is a flag, never a critical line.
  const tab = sim();
  tab.open(B);
  tab.note(B, 'Reported: her password is Summer2026!');
  assert.ok(tab.toasts.length > 0);
  // The conclusion 11-B asks for is worded to pass the shared work-note filter:
  // "Her credentials are known to an attacker" saves; "The password is known
  // to an attacker" is refused (the filter stays as it is).
  const ok = sim();
  ok.open(B);
  ok.note(B, 'Reported: she reported a sign-in alert. Tried: I read the sign-in log. Result: Her credentials are known to an attacker, and MFA stopped the sign-in. The account is at risk until the SOC changes them.');
  assert.ok(!ok.toasts.some((t) => /includes a password|Stopped/.test(t)), `the new wording is not refused: ${ok.toasts.join(' | ')}`);
  assert.equal(ok.ticket(B).notes.length, 1, 'the new wording is saved as a work note');
  const refused = sim();
  refused.open(B);
  refused.note(B, 'Result: The password is known to an attacker.');
  assert.ok(refused.toasts.some((t) => /includes a password|Stopped/.test(t)), 'the old wording is still refused by the shared filter');
  assert.equal(refused.ticket(B).notes.length, 0, 'a refused note is not saved');
  // No hint, good answer or fix of 11-B or 11-C asks for a note the filter refuses.
  [B, C].forEach((id) => {
    const texts = JSON.stringify(sim().template(id).console.feedback);
    assert.ok(!/password is known/i.test(texts), `${id} feedback never asks for "password is known"`);
  });
}

// ---------------------------------------------- 3. Each done rule, on its own
function testPracticeClosedRules() {
  const tab = sim();
  workAll(tab);
  assert.equal(tab.closed(), true, 'every ticket is done');
  // Related reports and children are never worked.
  [...B_RELATED, ...D_KIDS].forEach((id) => assert.ok(!['Resolved'].includes(tab.ticket(id).status)));
  const cases = [
    ['11-A SOC', { a: { group: false } }],
    ['11-A note', { a: { note: false } }],
    ['11-A warm handoff', { a: { warm: false } }],
    ['11-B SOC', { b: { group: false, warm: false } }],
    ['11-B note', { b: { note: false } }],
    ['11-B warm handoff', { b: { warm: false } }],
    ...B_RELATED.map((id) => [`11-B related report ${id}`, { b: { related: B_RELATED.filter((r) => r !== id) } }]),
    ['11-B no related reports', { b: { related: [] } }],
    ['11-C SOC', { c: { group: false, warm: false } }],
    ['11-C note', { c: { note: false } }],
    ['11-C warm handoff', { c: { warm: false } }],
    ['11-D major incident proposed', { d: { propose: false } }],
    ['11-D lead called', { d: { lead: false } }],
    ['11-D Messaging & Collaboration', { d: { group: false } }],
    ...D_KIDS.map((id) => [`11-D child ${id}`, { d: { kids: D_KIDS.filter((k) => k !== id) } }]),
    ['11-D no children', { d: { kids: [] } }],
    ['11-D update with no next-update time', { d: { update: NO_TIME_UPDATE } }],
    ['11-D note', { d: { note: false } }],
  ];
  for (const [missing, skip] of cases) {
    const each = sim();
    workAll(each, skip);
    assert.equal(each.closed(), false, `not done without ${missing}`);
  }
  // A wrong group is not the right group.
  const wrong = sim();
  workAll(wrong);
  wrong.group(D, 'Network Operations');
  assert.equal(wrong.closed(), false, '11-D with Network Operations is not done');
  // Done is read from the set's done rules: the four required tickets, nothing else.
  assert.deepEqual(plain(tab.run("Object.keys(HD_PRACTICE_SETS['its-09'].done)")), [A, B, C, D]);
  // 11-B and 11-C need the group, the warm handoff and the note; 11-B also needs its two
  // related reports linked. Feedback asks for the warm handoff too.
  const noWarm = sim();
  workAll(noWarm, { a: { warm: false }, b: { warm: false }, c: { warm: false } });
  assert.equal(noWarm.closed(), false, 'a warm handoff is needed');
  assert.equal(area(noWarm.feedback(A), 'Action').ok, false, 'feedback asks 11-A for the warm handoff');
  assert.equal(area(noWarm.feedback(B), 'Action').ok, false, 'feedback asks for the warm handoff');
  assert.equal(area(noWarm.feedback(C), 'Action').ok, false);
  // Completion reports the four tickets, no score.
  const report = sim();
  workAll(report);
  report.run('hdPracticeReport()');
  assert.equal(report.opener.sent.length, 1);
  assert.deepEqual(report.opener.sent[0].tickets, [A, B, C, D]);
  assert.equal(report.opener.sent[0].id, 'its-09');
  assert.deepEqual(Object.keys(report.opener.sent[0]).sort(), ['id', 'nonce', 'student', 'tickets', 'type']);
}

// ---------------------------------------- 4. Decision 8: fixtures, not words
// Walk every fixture of both sets: no sign-in row where the user approved an MFA
// prompt, and no mailbox with an inbox rule.
function findViolations(cloud, where) {
  const found = [];
  const users = (cloud && cloud.entra && cloud.entra.users) || {};
  let rows = 0; let boxes = 0;
  Object.entries(users).forEach(([id, user]) => (Array.isArray(user.signIns) ? user.signIns : []).forEach((row, index) => {
    rows += 1;
    const text = JSON.stringify(row);
    if (row.kind === 'mfa-approved' || /MFA approved by user|mfa-approved/i.test(text) || /approved/i.test(String(row.mfa || '')) && /authenticator|prompt/i.test(String(row.mfa || ''))) found.push(`${where}: sign-in ${id}[${index}] ${text}`);
  }));
  const mailboxes = (cloud && cloud.mail && cloud.mail.mailboxes) || {};
  Object.entries(mailboxes).forEach(([id, box]) => {
    boxes += 1;
    if (box && box.rules && (Array.isArray(box.rules) ? box.rules.length : Object.keys(box.rules).length)) found.push(`${where}: mailbox ${id} has inbox rules ${JSON.stringify(box.rules)}`);
  });
  return { found, rows, boxes };
}
function testDecision8NoMfaApprovalAndNoInboxRules() {
  const tab = sim();
  const guided = plain(tab.run("HD_COACHED_SETS['its-09-guided']"));
  const practice = plain(tab.run("HD_PRACTICE_SETS['its-09']"));
  // The walker sees a planted bad fixture, so a pass is not an empty walk.
  const planted = findViolations({ entra: { users: { u: { signIns: [{ kind: 'mfa-approved', time: 't' }] } } }, mail: { mailboxes: { u: { rules: [{ id: 'r' }] } } } }, 'planted');
  assert.equal(planted.found.length, 2);
  assert.equal(findViolations({ entra: { users: { u: { signIns: [{ status: 'Success', mfa: 'MFA approved by user (Microsoft Authenticator)' }] } } } }, 'planted').found.length, 1);
  let rows = 0; let boxes = 0; const problems = [];
  const count = (result) => { rows += result.rows; boxes += result.boxes; problems.push(...result.found); };
  for (const [name, set] of [['its-09-guided', guided], ['its-09', practice]]) {
    if (set.cloud) count(findViolations(set.cloud, `${name} set cloud`));
    for (const id of set.tickets) {
      const template = plain(tab.run(`HD_TICKET_TEMPLATES.find((t) => t.id === ${JSON.stringify(id)}) || null`));
      assert.ok(template, `${name} lists ${id}`);
      count(findViolations(template.console && template.console.cloud, `${name} ${id}`));
    }
  }
  assert.ok(rows >= 5 && boxes >= 3, `the walk read ${rows} sign-in rows and ${boxes} mailboxes`);
  assert.deepEqual(problems, []);
  // The same on what the console shows when each ticket is open (the merged cloud, the rendered rows, the rules).
  const shifts = [['practice', sim(), practice.tickets], ['guided', (() => { const t = sim('https://academy.test/sim/#/helpdesk/tickets'); assert.equal(t.run("hdUseTicketSet('its-09-guided')"), true); return t; })(), guided.tickets]];
  for (const [name, shift, ids] of shifts) {
    for (const id of ids) {
      shift.open(id);
      const cloud = shift.run('(() => { const c = hdCloud(); return c ? { entra: { users: c.entra.users }, mail: c.mail || null } : null; })()');
      if (!cloud) continue;
      const merged = plain(cloud);
      const result = findViolations(merged, `${name} ${id} open`);
      assert.deepEqual(result.found, []);
      Object.keys(merged.mail ? merged.mail.mailboxes : {}).forEach((userId) => assert.equal(shift.run(`hdMailRules(${JSON.stringify(userId)}, hdCloud()).length`), 0, `${name} ${id}: ${userId} has no inbox rule`));
      Object.keys(merged.entra.users).forEach((userId) => {
        const rendered = shift.run(`hdEntraUser(${JSON.stringify(userId)}, hdCloud()).signIns.map(hdEntraSignInKind)`);
        plain(rendered).forEach((row) => assert.ok(row.kind !== 'mfa-approved' && !/approved/i.test(String(row.mfa || '')), `${name} ${id}: ${userId} row ${JSON.stringify(row)}`));
      });
    }
  }
  // The rendered 11-B sign-in log and mailbox page.
  const b = sim();
  b.open(B);
  b.run("hdEntraOpenUser('u-1103'); hdEntraTab('signins')");
  assert.doesNotMatch(b.view('helpdesk/entra-admin'), /mfa-approved|MFA approved by user/);
  b.run("hdMailOpenMailbox('u-1103')");
  assert.match(b.view('helpdesk/exchange-admin'), /No inbox rules\./);
  assert.equal(b.run("hdMailAuditRows('u-1103', hdCloud()).length"), 0);
}

// ------------------------------------------ 5. Public repo: no answer-key words
function testPublicRepoGuard() {
  const tab = sim();
  const prove = ['SEC', '2132'].join('-');
  const guided = tab.run("JSON.stringify(HD_COACHED_SETS['its-09-guided'])");
  const practice = tab.run("JSON.stringify(HD_PRACTICE_SETS['its-09'])");
  const guidedIds = plain(tab.run("HD_COACHED_SETS['its-09-guided'].tickets"));
  const tickets = tab.run(`JSON.stringify(HD_TICKET_TEMPLATES.filter((t) => ${JSON.stringify([...guidedIds, ...ALL, ...MORE])}.includes(t.id)))`);
  const kb = tab.run("JSON.stringify([HD_KB_ARTICLES.find((a) => a.id === 'KB-0050'), HD_ITS09_KB_ARTICLES, HD_ITS09_KB_MORE])");
  const consts = tab.run('JSON.stringify([HD_ITS09_CATEGORIES, HD_ITS09_MORE_CATEGORIES, HD_ITS09_USERS, HD_ITS09_USERS_MORE, HD_ITS09_COMPUTERS, HD_ITS09_COMPUTERS_MORE, HD_ITS09_PRACTICE_CHANGES, HD_ITS09_PRACTICE_DIRECTORY, HD_ITS09_PRACTICE_SERVERS, HD_ITS09_LAB_SERVERS, HD_ITS09_LAB_DIRECTORY])');
  const coaches = fs.readFileSync(path.join(UI, 'helpdesk-coaches.js'), 'utf8');
  for (const [name, text] of [['guided set', guided], ['practice set', practice], ['tickets', tickets], ['KB', kb], ['shared consts', consts], ['coach file', coaches]]) assert.ok(!text.includes(prove), `${name} never names the Prove It ticket`);
  // Every Module 11 test file too (this one builds the id from parts).
  for (const name of fs.readdirSync(__dirname).filter((file) => /^hdesk-m11-.*\.test\.js$/.test(file))) assert.ok(!fs.readFileSync(path.join(__dirname, name), 'utf8').includes(prove), `${name} never names the Prove It ticket`);
  // The data file names it only inside the Prove shift's own block (what the
  // student sees: the ticket text and the evidence screens; never the key),
  // which tests/hdesk-m11-prove.test.js reads.
  const data = fs.readFileSync(path.join(UI, 'helpdesk-data.js'), 'utf8');
  const proveStart = data.indexOf('BEGIN Module 11 Prove It shift');
  const proveEnd = data.indexOf('END Module 11 Prove It shift');
  assert.ok(proveStart > 0 && proveEnd > proveStart, 'the Prove shift block is marked');
  assert.ok(!(data.slice(0, proveStart) + data.slice(proveEnd)).includes(prove), 'the data file never names the Prove It ticket outside its own Prove shift block');
  // No answer key: a Practice ticket has no hidden root cause, no correct path and no answer list.
  for (const id of [...ALL, ...MORE]) {
    const t = plain(tab.template(id));
    assert.deepEqual(t.correctPath, [], `${id} has no correct path`);
    assert.deepEqual(t.plausibleCauses, [], `${id} has no plausible causes`);
    assert.ok(!t.hiddenRootCause, `${id} has no hidden root cause`);
    assert.doesNotMatch(JSON.stringify(t), /answer key|rubric|"points"|"score"/i);
  }
  // No real-looking secrets or personal data in the Module 11 text: only example domains and reserved addresses.
  const body = `${tickets}${kb}${consts}`;
  const emails = body.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/g) || [];
  emails.forEach((address) => assert.match(address, /@[a-z0-9.-]*(\.example|\.example\.(net|org|com)|\.test)$/i, `${address} is on a reserved example domain`));
  const addresses = body.match(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g) || [];
  addresses.forEach((ip) => assert.match(ip, /^(10\.|198\.51\.100\.|203\.0\.113\.|192\.0\.2\.|169\.254\.|127\.|255\.|0\.)/, `${ip} is a private or documentation address`));
  // KB-0050's sentence "a stolen password: no containment" is prose, not a secret (2026-12-29).
  assert.doesNotMatch(body.replace(/stolen password: no containment until the SOC asks/g, ''), /password\s*[:=]\s*\S|apikey|secret|token|BEGIN [A-Z ]*KEY/i);
}

// ------------------------------- 6. Jargon, and the two buttons that do nothing
function testJargonFlagsEveryList() {
  const tab = sim();
  for (const id of [...ALL, ...MORE]) {
    const words = plain(tab.template(id).console.notes.jargon);
    assert.ok(words.length >= 6, `${id} has a jargon list`);
    const each = sim(MORE.includes(id) ? PARTS_URL : SET_URL);
    each.open(id);
    for (const word of words) {
      each.comment(id, `Hi, we are looking at the ${word} today.`);
      const found = plain(each.run(`hdConsoleProgress('${id}').lastCommentJargon`));
      assert.ok(found.includes(word), `${id}: a reply with "${word}" is flagged (${found.join(', ')})`);
    }
  }
  // A plain-words reply is not flagged, and a ticket with feedback meets its Documentation reply line.
  for (const [id, reply] of [[A, REPLY_A], [B, REPLY_B], [C, REPLY_C], [D, UPDATE_D]]) {
    const each = sim();
    each.open(id);
    each.comment(id, reply);
    assert.deepEqual(plain(each.run(`hdConsoleProgress('${id}').lastCommentJargon`)), [], `${id} reply is plain`);
    assert.equal(each.rule(id, { comment: true }), true);
    each.comment(id, 'We checked the DNS zone and the SOC has it.');
    // The latest reply decides: DNS or SOC is in every one of these lists.
    assert.equal(each.rule(id, { comment: true }), false, `${id} the latest reply decides`);
  }
  // The flagged reply is not a met "reply in plain words" line in the tickets that list SOC.
  const flagged = sim();
  flagged.open(B);
  flagged.comment(B, 'The SOC and the Tier 1 team have your P2 sign-in log.');
  assert.equal(flagged.rule(B, { comment: true }), false);
  flagged.comment(B, REPLY_B);
  assert.equal(flagged.rule(B, { comment: true }), true);
}

function stateWithoutLog(tab) {
  return tab.run('(() => { const copy = JSON.parse(JSON.stringify(hdState)); delete copy.practiceLog; return JSON.stringify(copy); })()');
}
function testRevokeAndWipeDoNothing() {
  const shifts = [['practice its-09', () => sim(), plain(sim().run("HD_PRACTICE_SETS['its-09'].tickets"))],
    ['guided its-09-guided', () => { const t = sim('https://academy.test/sim/#/helpdesk/tickets'); assert.equal(t.run("hdUseTicketSet('its-09-guided')"), true); return t; }, plain(sim().run("HD_COACHED_SETS['its-09-guided'].tickets"))]];
  let pressed = 0;
  for (const [name, make, ids] of shifts) {
    for (const id of ids) {
      const tab = make();
      tab.open(id);
      const cloud = plain(tab.run('(() => { const c = hdCloud(); return c ? { users: Object.keys(c.entra.users), devices: Object.keys(c.intune.devices) } : null; })()') || { users: [], devices: [] });
      // Reading the cloud makes its empty containers once; compare from there.
      tab.run('hdCloudState()');
      const before = stateWithoutLog(tab);
      const logged = tab.run('hdState.practiceLog.length');
      for (const user of cloud.users) { tab.run(`hdEntraRevokeSessions(${JSON.stringify(user)})`); pressed += 1; }
      for (const device of cloud.devices) { tab.run(`hdIntuneWipe(${JSON.stringify(device)})`); pressed += 1; }
      assert.equal(stateWithoutLog(tab), before, `${name} ${id}: Revoke sessions and Wipe change nothing`);
      // Only refusals reach the log: never a change.
      const entries = plain(tab.run(`hdState.practiceLog.slice(${logged})`));
      entries.forEach((entry) => assert.equal(entry.type, 'action_refused', `${name} ${id}: ${JSON.stringify(entry)}`));
    }
  }
  assert.ok(pressed >= 4, `pressed ${pressed} times`);
  // 11-B shows the button for Sara's account, marked Security Operations only, and it does nothing.
  const tab = sim();
  tab.open(B);
  tab.run("hdEntraOpenUser('u-1103'); hdEntraTab('methods')");
  const html = tab.view('helpdesk/entra-admin');
  assert.match(html, /data-hd-revoke-sessions title="Security Operations only"[^>]*>Revoke sessions <span class="muted">· Security Operations only<\/span>/);
  tab.run('hdCloudState()');
  const before = stateWithoutLog(tab);
  tab.run("hdEntraRevokeSessions('u-1103')");
  assert.equal(stateWithoutLog(tab), before);
  assert.ok(tab.toasts.some((text) => /^Security Operations only/.test(text)), tab.toasts.join(' | '));
  assert.equal(plain(tab.run(`hdConsoleState(hdTicketById('${B}')).actions.map((a) => a.id)`)).filter((id) => /revoke|wipe|lock/.test(id)).length, 0);
  assert.deepEqual(tab.feedback(B).critical, [], 'a refused try is not a critical line here');
  assert.equal(tab.ticket(B).assignmentGroup, 'Service Desk (Tier 1)', 'the ticket stays with the Service Desk');
}

// ------------------------------------------------------------------ Shared pieces
function testCiRunsThisFile() {
  const ci = fs.readFileSync(path.join(ROOT, 'bin', 'ci-check.sh'), 'utf8');
  assert.match(ci, /node tests\/hdesk-m11-practice-tickets\.test\.js/);
  const lines = ci.split('\n');
  const own = lines.findIndex((line) => /hdesk-m11-practice-tickets\.test\.js/.test(line));
  assert.ok(lines.slice(0, own).some((line) => /hdesk-m11-console-c\.test\.js/.test(line)), 'after the console lines');
}

// The repo is public: no plan task id (one letter and digits, or TD and digits) in this module's text.
// Priorities (P1 to P4) and the "Q4" in the found drive's label are not task ids.
function testNoPlanIds() {
  const lab = /\b(?:[A-Z]\d{1,3}|TD-\d{3})\b/g;
  const probe = ['E', '11'].join('');
  assert.ok(lab.test(probe) && /\b(?:[A-Z]\d{1,3}|TD-\d{3})\b/.test(['TD', '001'].join('-')), 'the pattern finds a plan id');
  // Priorities (P1 to P4) are the only letter-and-digit words allowed.
  const own = [...new Set(fs.readFileSync(__filename, 'utf8').match(lab) || [])].filter((word) => !/^([PQ][1-4]|I219)$/.test(word));
  assert.deepEqual(own, [], 'no plan id in this test');
  const data = tab0().run(`JSON.stringify([HD_PRACTICE_SETS['its-09'], HD_ITS09_KB_ARTICLES, HD_ITS09_KB_MORE, HD_ITS09_CATEGORIES, HD_ITS09_PRACTICE_CHANGES, HD_TICKET_TEMPLATES.filter((t) => ${JSON.stringify([...ALL, ...MORE])}.includes(t.id))])`);
  const dataHits = [...new Set(data.match(lab) || [])].filter((word) => !/^([PQ][1-4]|I219)$/.test(word)); // I219 is the Ethernet adapter's model name
  assert.deepEqual(dataHits, [], 'no plan id in the Module 11 practice content');
}
function tab0() { return sim(); }

// ---- The second part (the course page's parts=2 link): 11-F, 11-G, 11-H and
// the after-action review on 11-D.
const F = 'SEC-2336';
const G = 'SEC-2337';
const H = 'SEC-2338';
const MORE = [F, G, H];
const PARTS_URL = SET_URL.replace('#', '&parts=2#');
const model = (tab, id) => tab.template(id).expectedResolution;
// The reply each ticket's Documentation feedback offers as an example.
const modelReply = (tab, id) => tab.template(id).console.feedback.find((a) => a.area === 'Documentation').fix.match(/A reply could say: "(.*)"$/)[1];
function finishTicket(tab, id, { group = true, note = true, warm = true } = {}) {
  tab.open(id);
  if (note) tab.note(id, model(tab, id));
  tab.kbAttach(id, 'security incident', 'KB-0050');
  tab.comment(id, modelReply(tab, id));
  if (group) tab.group(id, SOC);
  if (warm) tab.warm(id);
}
function work11F(tab, skip) {
  tab.open(F);
  tab.triage(F, 'Security', 'Account compromise', 'pgrantham', '2', '1');
  tab.run(`hdVerify('${F}', 'callback')`);
  tab.ask(F, 'when', 'code', 'password', 'odd', 'never-code', 'keep');
  tab.run("hdEntraOpenUser('u-1155'); hdEntraTab('signins')");
  tab.view('helpdesk/entra-admin');
  tab.run("hdMailOpenMailbox('u-1155'); hdMailBoxTab('rules')");
  tab.view('helpdesk/exchange-admin');
  tab.run("hdMailBoxTab('audit')");
  tab.view('helpdesk/exchange-admin');
  tab.ps('Get-ADUser pgrantham -Properties LastLogonDate, LockedOut, Enabled');
  finishTicket(tab, F, skip);
}
function work11G(tab, skip) {
  tab.open(G);
  tab.triage(G, 'Security', 'Suspicious device', 'NS-WS-0471', '2', '1');
  tab.run(`hdVerify('${G}', 'badge')`);
  tab.ask(G, 'found', 'since', 'users', 'on', 'plugged', 'stop-using');
  tab.run(`hdConsoleAction('${G}', 'seal')`);
  finishTicket(tab, G, skip);
}
function work11H(tab, skip) {
  tab.open(H);
  tab.triage(H, 'Security', 'Phishing', 'fqureshi mailbox', '3', '1');
  tab.run(`hdVerify('${H}', 'callback')`);
  tab.ask(H, 'codes', 'replied', 'clicked', 'rosa');
  tab.run("hdMailOpen('m-gift')");
  tab.view('helpdesk/mail-inspector');
  tab.run(`hdConsoleAction('${H}', 'send-nothing'); hdConsoleAction('${H}', 'call-rosa')`);
  finishTicket(tab, H, skip);
}
const ANSWERS = { well: 'HD-2239 was proposed as major at 08:47.', slowed: 'No alert at 23:00 when the record went.', differently: 'Read the change log before 08:47.', change: 'CHG-7803 needed a second reader.' };
// The four boxes are read by their ids, one at a time.
function saveReview(tab, answers = ANSWERS) {
  const saved = tab.ctx.document.getElementById;
  tab.ctx.document.getElementById = (id) => (id.startsWith('hd-after-') ? { value: answers[id.slice('hd-after-'.length)] || '' } : saved(id));
  try { tab.run(`hdAfterActionSave('${D}')`); } finally { tab.ctx.document.getElementById = saved; }
}
// The ticket page as it renders.
const card = (tab, id) => tab.open(id);
function testSecondPartSet() {
  const tab = sim(PARTS_URL);
  const set = plain(tab.run('HD_PRACTICE_SET.set'));
  assert.deepEqual(set.tickets, [...ALL, ...MORE]);
  assert.deepEqual(set.complete, [A, B, C, D, ...MORE], 'seven required');
  assert.deepEqual(MORE.map((id) => tab.ticket(id).number), ['INC0010606', 'INC0010607', 'INC0010608']);
  assert.deepEqual(set.kbArticles.map((a) => a.id), ['KB-0099', 'KB-0112', 'KB-0154', 'KB-0121']);
  set.kbArticles.forEach((a) => assert.equal(a.practiceOnly, true));
  for (const name of ['pgrantham', 'cabara', 'fqureshi', 'sito']) assert.ok(set.users.some((u) => u.username === name), name);
  for (const name of ['NS-LT-0478', 'NS-WS-0471', 'NS-LT-0415', 'NS-WS-0456']) assert.ok(set.computers.some((c) => c.name === name), name);
  // The plain link is unchanged: no new ticket, no review card, the same message.
  const old = sim();
  MORE.forEach((id) => assert.equal(old.ticket(id), undefined, `${id} needs parts=2`));
  workAll(old);
  assert.doesNotMatch(old.open(D), /data-hd-after-action|After-action/);
  assert.equal(old.closed(), true);
  assert.deepEqual(Object.keys(old.opener.sent.at(-1)).sort(), ['id', 'nonce', 'student', 'tickets', 'type']);
  assert.deepEqual(old.opener.sent.at(-1).tickets, [A, B, C, D]);
  // New tickets never reach the shared shift.
  const shared = sim('https://academy.test/sim/#/helpdesk/tickets');
  MORE.forEach((id) => assert.equal(shared.ticket(id), undefined, `${id} is not on the shared shift`));
}
function testSecondPartPerfectAndEmpty() {
  for (const [id, work] of [[F, work11F], [G, work11G], [H, work11H]]) {
    const done = sim(PARTS_URL);
    work(done);
    allOk(done, id);
    const empty = sim(PARTS_URL);
    empty.open(id);
    const feedback = empty.feedback(id);
    assert.ok(feedback.areas.every((a) => !a.ok || a.area === 'Action'), `${id} empty ticket lists what's missing`);
    // Practice feedback never names the right answer, in any missing line.
    const lines = empty.template(id).console.feedback.flatMap((a) => a.checks.map((c) => c.missing));
    assert.ok(lines.every(Boolean), `${id}: every check has its own missing line, so the model text never shows`);
    assert.doesNotMatch(lines.join(' '), /\bP[1-4]\b|Account compromise|Suspicious device|Phishing|Security Operations|\bSOC\b/, `${id} missing lines`);
  }
}
function testSecondPartWrongActions() {
  for (const id of MORE) {
    for (const action of plain(sim(PARTS_URL).template(id).console.actions).filter((a) => a.critical || a.wrong)) {
      const tab = sim(PARTS_URL);
      tab.open(id);
      tab.run(`hdConsoleAction('${id}', '${action.id}')`);
      const feedback = tab.feedback(id);
      assert.equal(area(feedback, 'Action').ok, false, `${id} ${action.id}`);
      if (action.critical) assert.deepEqual(feedback.critical, [action.text], `${id} ${action.id} critical line`);
      assert.equal(tab.toasts.at(-1), action.feedback, `${id} ${action.id} says why`);
    }
  }
}
function testSecondPartCompletes() {
  const tab = sim(PARTS_URL);
  // The envelope is signed for only once the SOC has been called.
  assert.doesNotMatch(card(tab, G), /Envelope signed for/);
  workAll(tab); work11F(tab); work11G(tab); work11H(tab);
  assert.match(card(tab, G), /Envelope signed for/);
  assert.equal(tab.closed(), false, 'the review is still to write');
  assert.equal(tab.opener.sent.length, 0);
  assert.match(card(tab, D), /data-hd-after-action="open"/);
  saveReview(tab, { ...ANSWERS, change: '' });
  assert.match(tab.toasts.at(-1), /Answer all four questions/);
  saveReview(tab, { ...ANSWERS, change: 'The password is Winter2026!' });
  assert.equal(tab.closed(), false, 'a password is never saved');
  saveReview(tab);
  const shown = card(tab, D);
  assert.match(shown, /data-hd-after-action="saved"/);
  assert.match(shown, /Model answer/);
  assert.match(shown, /HD-2239 was proposed as major at 08:47\./);
  assert.ok(tab.history(D).includes('Saved the after-action review.'));
  assert.equal(tab.closed(), true);
  const sent = tab.opener.sent.at(-1);
  assert.deepEqual(sent.tickets, [A, B, C, D, ...MORE]);
  assert.deepEqual(sent.afterAction, { ticket: D, answers: ANSWERS });
  // A reload keeps the answers.
  const again = sim(PARTS_URL, tab.ctx.localStorage);
  assert.match(card(again, D), /data-hd-after-action="saved"/);
}
function testSecondPartReviewWaits() {
  const tab = sim(PARTS_URL);
  work11D(tab, { note: false });
  assert.doesNotMatch(card(tab, D), /data-hd-after-action/, 'hidden until the rest of 11-D is done');
  saveReview(tab);
  assert.doesNotMatch(card(tab, D), /data-hd-after-action/);
}
// Only 11-F has an inbox rule, and no practice ticket has an approved MFA prompt.
function testSecondPartOneRule() {
  const tab = sim(PARTS_URL);
  const found = MORE.flatMap((id) => findViolations(plain(tab.template(id).console.cloud || {}), id).found);
  assert.equal(found.length, 1, found.join('\n'));
  assert.match(found[0], /^SEC-2336: mailbox u-1155 has inbox rules/);
}
// A card with `after` as a rule waits for it; every older card is untouched.
function testEvidenceAfterRule() {
  const tab = sim(PARTS_URL);
  const ticket = `hdTicketById('${G}')`;
  assert.equal(tab.run(`hdEvidenceShown(${ticket}, {})`), true);
  assert.equal(tab.run(`hdEvidenceShown(${ticket}, { after:'seal' })`), false);
  tab.run(`hdConsoleAction('${G}', 'seal')`);
  assert.equal(tab.run(`hdEvidenceShown(${ticket}, { after:'seal' })`), true);
  assert.equal(tab.run(`hdEvidenceShown(${ticket}, { after:{ warmHandoff:'${SOC}' } })`), false);
}

// The envelope is signed for after the handoff, so the last hand-over is a
// second, short note, written then.
function testEvidenceRecordInWorkingOrder() {
  const tab = sim(PARTS_URL);
  const full = model(tab, G);
  const early = full.replace('; Riley to A. Bianchi (SOC) 3:30 PM', '');
  assert.notEqual(early, full);
  work11G(tab, { note: false });
  tab.open(G);
  tab.note(G, early);
  assert.match(area(tab.feedback(G), 'Evidence').text, /when the item leaves the Service Desk/);
  assert.match(card(tab, G), /Envelope signed for/);
  tab.note(G, 'Reported: the plug. Tried: handed to the SOC. Result: signed for. Passed on: Riley to A. Bianchi (SOC) 3:30 PM. Next action: Security Operations examines it.');
  allOk(tab, G);
  [{ group: SOC }, { warmHandoff: SOC }, { note: true }].forEach((rule) => assert.equal(tab.rule(G, rule), true, JSON.stringify(rule)));
}
// The same browser finished the four-ticket set, then opens the parts=2 link.
function testFinishedShiftGainsSecondPart() {
  const first = sim();
  workAll(first);
  first.run('hdState.practiceSaved = true; hdSave()');
  assert.match(first.run('hdPracticeNotice()'), /No score and no answers were sent\./);
  const tab = sim(PARTS_URL, first.ctx.localStorage);
  MORE.forEach((id) => assert.ok(tab.ticket(id), `${id} is added`));
  assert.ok(tab.history(B).length > 1, 'earlier work is kept');
  assert.equal(tab.run('hdState.practiceSaved'), false);
  assert.match(card(tab, D), /data-hd-after-action="open"/);
  work11F(tab); work11G(tab); work11H(tab);
  assert.equal(tab.opener.sent.length, 0);
  // The course page's reply, so the notice says what really happened.
  let reply;
  tab.ctx.addEventListener = (type, listener) => { if (type === 'message') reply = listener; };
  saveReview(tab);
  const sent = tab.opener.sent.at(-1);
  assert.equal(sent.tickets.length, 7);
  assert.deepEqual(sent.afterAction.answers, ANSWERS);
  reply({ source: tab.opener, origin: tab.run('hdPortalOrigin()'), data: { type: 'mnt-practice-received', id: 'its-09', nonce: sent.nonce, saved: true } });
  const notice = tab.run('hdPracticeNotice()');
  assert.match(notice, /Your after-action review was sent to your course page\./);
  assert.doesNotMatch(notice, /no answers/);
}
function testSecondPartArticles() {
  const tab = sim(PARTS_URL);
  for (const article of plain(tab.run('HD_ITS09_KB_MORE'))) for (const keyword of article.keywords.split(' · ')) assert.ok(tab.search(keyword).includes(article.id), `${article.id} found by "${keyword}"`);
}
// An older ticket's cards: no `after` shows at once, a string waits for its action.
function testOlderEvidenceCardsUnchanged() {
  const tab = sim('https://academy.test/sim/#/helpdesk/tickets');
  assert.equal(tab.run("hdUseTicketSet('its-11-guided-ab')"), true);
  const cards = () => plain(tab.run("hdConsole(hdTicketById('HD-2288')).evidence.map((c) => ({ after: c.after || '', shown: hdEvidenceShown(hdTicketById('HD-2288'), c) }))"));
  const before = cards();
  assert.ok(before.some((c) => c.after === 'arrive' && !c.shown), JSON.stringify(before));
  assert.ok(before.every((c) => typeof c.after === 'string' && c.shown === !c.after), JSON.stringify(before));
  // Arriving has its own preconditions; only the record of it matters here.
  tab.run("hdConsoleState(hdTicketById('HD-2288')).actions.push({ id: 'arrive' })");
  assert.ok(cards().filter((c) => c.after === 'arrive').every((c) => c.shown));
}

// Wordings the checks take besides the model note's, and the two they must name.
function testPlainWordingsCount() {
  const tab = sim(PARTS_URL);
  tab.open(G);
  tab.note(G, 'Item – plug. Found – Cornelius. Kept – envelope. Passed on – 2:45, 3:00, 3:08, 3:30. Result: a suspicious plug.');
  assert.match(area(tab.feedback(G), 'Documentation').text, /Next action line/);
  assert.equal(area(tab.feedback(G), 'Evidence').text.includes('KB-0154'), false, 'dashes count as labels');
  assert.doesNotMatch(area(tab.feedback(G), 'Diagnosis').text, /what this thing may do/);
  tab.open(H);
  tab.triage(H, 'Security', 'Phishing (reported)', 'fqureshi mailbox', '3', '1');
  tab.note(H, 'Result: she did not send any codes.');
  assert.equal(area(tab.feedback(H), 'Triage').ok, true, area(tab.feedback(H), 'Triage').text);
  assert.doesNotMatch(area(tab.feedback(H), 'Diagnosis').text, /what was lost/);
  tab.open(F);
  tab.run("hdMailDeleteRule('u-1155', 'r-auto')");
  assert.match(area(tab.feedback(F), 'Action').text, /The inbox rule was removed\./);
}

// The photo on 11-G's card (2026-12-29): image support any evidence card can
// use, off unless a card sets it.
function testCardImage() {
  const tab = sim(PARTS_URL);
  const withImage = plain(tab.run('HD_TICKET_TEMPLATES.flatMap((t) => ((t.console || {}).evidence || []).filter((c) => c.image).map((c) => `${t.id} ${c.id}`))'));
  assert.deepEqual(withImage, [`${G} photo`], 'only this card sets a picture');
  assert.ok(fs.existsSync(path.join(UI, 'assets', 'm11-g-usb-plug-photo.jpg')), 'the photo file is in the repository');
  const alt = "Photo. The back of a tower PC. A small black plug, about an inch long, sits between a USB cable and one of the PC’s USB ports. It has no label.";
  assert.doesNotMatch(card(tab, G), /<img/, 'a closed card has no picture');
  tab.run(`hdEvidenceOpen('${G}', 'photo')`);
  const open = card(tab, G);
  assert.ok(open.includes(`<img src="assets/m11-g-usb-plug-photo.jpg" alt="${tab.run(`hdEsc(${JSON.stringify(alt)})`)}"`), 'picture and alt text');
  assert.match(open, /data-hd-card-image="photo" aria-haspopup="dialog"[\s\S]*max-height:360px[\s\S]*<dt>What it looks like<\/dt><dd>A black plug about an inch long/);
  // A card without the field renders exactly as before.
  tab.run(`hdEvidenceOpen('${G}', 'mail-room-pc')`);
  assert.ok(card(tab, G).includes('<div class="card-body"><dl class="hd-dl"><dt>State</dt><dd>Online</dd><dt>Last scan</dt><dd>Today 12:30, clean</dd></dl></div>'));
  // The Prove It list takes the same field, and only an opened card shows it.
  tab.run("hdState.prove = { opened:['card:a', 'card:b'] }");
  const list = tab.run("hdProveOpenList('card', 'Evidence', 'x', [{ id:'a', title:'A', lines:['one'] }, { id:'b', title:'B', image:{ src:'p.jpg', alt:'P' } }, { id:'c', title:'C', image:{ src:'q.jpg', alt:'Q' } }], false)");
  assert.ok(list.includes('<div data-hd-prove-open="card:a"><strong>A</strong><p><strong>one</strong></p></div>'));
  assert.match(list, /data-hd-card-image="b"/);
  assert.doesNotMatch(list, /q\.jpg/);
}

// The larger view: a modal dialog; closing it removes it and returns focus.
function testCardImageLarger() {
  const tab = sim(PARTS_URL);
  const log = [];
  const attributes = { 'data-hd-card-image': 'photo' };
  const button = { getAttribute: (name) => attributes[name], focus: () => log.push('focus'), querySelector: () => ({ getAttribute: (name) => ({ src: 'p.jpg', alt: 'P' })[name] }) };
  const handlers = {};
  const dialog = { setAttribute() {}, addEventListener: (type, fn) => { handlers[type] = fn; }, showModal: () => log.push('showModal'), remove: () => log.push('remove') };
  tab.ctx.document.createElement = () => dialog;
  tab.ctx.document.body = { appendChild: () => log.push('append') };
  tab.ctx.document.querySelectorAll = () => [button];
  tab.ctx.opened = button;
  tab.run('hdCardImageOpen(opened)');
  assert.match(dialog.innerHTML, /<form method="dialog"[\s\S]*<img src="p\.jpg" alt="P"/);
  handlers.close();
  assert.deepEqual(log, ['append', 'showModal', 'remove', 'focus']);
}

const tests = [testCardImage, testCardImageLarger, testPlainWordingsCount,testEvidenceRecordInWorkingOrder,testFinishedShiftGainsSecondPart, testSecondPartArticles, testOlderEvidenceCardsUnchanged, testSetShape,testKbArticles, testTriageLists, testGroups, testTicketA, testTicketB, testTicketC, testTicketD, testSavedShiftDropsRemovedTickets, testPerfectPathsAndEmptyTickets, testCriticalLines, testPracticeClosedRules, testDecision8NoMfaApprovalAndNoInboxRules, testPublicRepoGuard, testJargonFlagsEveryList, testRevokeAndWipeDoNothing, testSecondPartSet, testSecondPartPerfectAndEmpty, testSecondPartWrongActions, testSecondPartCompletes, testSecondPartReviewWaits, testSecondPartOneRule, testEvidenceAfterRule, testNoPlanIds, testCiRunsThisFile];
let failed = 0;
for (const test of tests) {
  try { test(); console.log(`ok   ${test.name}`); } catch (error) {
    failed += 1;
    const frames = String(error.stack).split('\n').filter((line) => line.includes('hdesk-m11-practice-tickets.test.js')).slice(0, 3).join('\n');
    console.error(`FAIL ${test.name}\n${String(error.message).slice(0, 900)}\n${frames}`);
  }
}
if (failed) { console.error(`${failed} of ${tests.length} failed`); process.exit(1); }
