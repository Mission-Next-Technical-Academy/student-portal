'use strict';
/* Help Desk simulator console features, each switched on per ticket
 * (ui/helpdesk.js "Console features"): KB search, caller chat, verification
 * and the account card, customer comments, resolution code, read-only
 * priority, note checking and the password refusals in every free-text
 * field. Every existing ticket turns none of them on, so it must look and
 * behave as before; this file adds a test-only ticket (HD-9150, never in
 * ui/helpdesk-data.js) that turns them all on. HD-2101's coached walkthrough
 * is covered end to end by tests/hdesk-m01-practice.test.js. Synthetic data
 * only. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UI = path.join(__dirname, '..', 'ui');
const read = (name) => fs.readFileSync(path.join(UI, name), 'utf8');

// Test-only: a ticket with every console feature on. Maya Chen (u-1001) is
// not used by any other ticket's account.
const TEST_TICKET = {
  id: 'HD-9150', requester: 'Maya Chen', department: 'Operations', category: 'Incident', subcategory: 'Account lockout',
  priority: 'P3', businessImpact: 'One user', sla: '2 business days', createdMinutesAgo: 20,
  description: 'Locked out after typing my password wrong this morning.',
  plausibleCauses: ['Account disabled', 'Too many wrong passwords'], correctPath: ['Verify the Caller', 'Unlock'],
  hiddenRootCause: 'Wrong password typed too many times.', expectedResolution: 'Verify, unlock, confirm sign-in.',
  escalationCriteria: ['Lockout returns within a day'],
  console: {
    kb: true,
    caller: { name: 'Maya Chen', questions: [
      { id: 'when', text: 'When did it start?', reply: 'This morning, after the long weekend.' },
      { id: 'signin', text: 'Please sign in slowly with Caps Lock off.', reply: 'I’m in, thank you!', replyLocked: 'It still says my account is locked.' },
      { id: 'pw', text: 'What password did you type?', asksPassword: true },
    ] },
    account: { userId: 'u-1001', locked: true },
    verification: { prompt: 'How do you verify Maya?', options: [
      { id: 'name', text: 'Accept her name and department', critical: true, feedback: 'A name and department are not verification.' },
      { id: 'number', text: 'Call back on the number she gives you', feedback: 'Not enough: use the directory number.' },
      { id: 'callback', text: 'Call back on the directory number and confirm the employee ID', pass: true, feedback: 'Verified.', history: 'Verified per KB-0024.' },
    ] },
    comments: true,
    resolutionCode: { options: ['Solution provided', 'Escalated'], required: true },
    priorityReason: 'One person, no deadline today.',
    notes: { parts: ['reported', 'checked', 'done', 'result'], nextAction: true, jargon: ['badPwdCount', 'NS-DC01', 'KB step 3'] },
  },
};
// Test-only KB article with an error code, for the exact-match rule.
const TEST_KB = { id: 'KB-0905', title: 'Access denied when saving to a share', category: 'Files', updated: '2026-11-01', audience: 'Service Desk', summary: 'Error 0x80070005 means the user lacks write access. Check group membership.' };

const store = (initial) => {
  const map = new Map(initial || []);
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};

// One simulator tab. `withTest` adds the test-only ticket and article to the
// fixtures before the simulator loads.
function sim({ url = 'https://academy.test/sim/#/helpdesk/tickets', withTest = true, local = store() } = {}) {
  const u = new URL(url);
  const byId = new Map();
  const toasts = [];
  const ctx = {
    console, URL, URLSearchParams, JSON, Math, Date,
    location: { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash },
    document: { readyState: 'complete', activeElement: null, getElementById: (id) => byId.get(id) || null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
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
  if (withTest) {
    ctx.__test = { ticket: TEST_TICKET, kb: TEST_KB };
    vm.runInContext('HD_TICKET_TEMPLATES.push(hdTicket(JSON.parse(JSON.stringify(__test.ticket)))); HD_KB_ARTICLES.push(__test.kb);', ctx);
  }
  vm.runInContext(read('helpdesk.js'), ctx, { filename: 'helpdesk.js' });
  const run = (code) => vm.runInContext(code, ctx);
  const input = (id, value) => byId.set(id, { id, value });
  const tab = {
    ctx, toasts, local, run, input,
    lastToast: () => toasts[toasts.length - 1] || '',
    ticket: (id = 'HD-9150') => run(`hdTicketById(${JSON.stringify(id)})`),
    open: (id = 'HD-9150') => { run(`hdState.selectedTicketId = ${JSON.stringify(id)}`); return run("VIEWS['helpdesk/ticket']()"); },
    view: (route) => run(`VIEWS[${JSON.stringify(route)}]()`),
    user: (id) => run(`hdUserById(${JSON.stringify(id)})`),
    note: (id, text) => { input('hd-note-input', text); return run(`hdAddNote(${JSON.stringify(id)})`); },
    post: (id, text) => { input('hd-note-input', text); return run(`hdPostNote(${JSON.stringify(id)})`); },
    comment: (id, text) => { input('hd-comment-input', text); return run(`hdAddComment(${JSON.stringify(id)})`); },
    saved: () => local.getItem('defender-lab.helpdesk.state.v1') || '',
  };
  return tab;
}

const NEW_MARKERS = /hd-chat|hd-kb-search|hd-verify|hd-account|hd-comments|hd-resolution-code|hd-priority-preset|hd-note-needs|hd-computer|Your note needs|Caller chat|Customer notes|Resolution code/;

function testExistingTicketsTurnNothingOn() {
  const tab = sim({ withTest: false });
  const ids = tab.run('HD_TICKET_TEMPLATES.map((t) => t.id)');
  assert.ok(ids.includes('HD-2101') && ids.length >= 20);
  // Module 1's tickets turn them on: HD-2150 (Guided Lab 1,
  // tests/hdesk-m01-guided-lab.test.js) and the practice tickets
  // (tests/hdesk-m01-practice-tickets.test.js, tests/hdesk-m01-ticket-1d.test.js).
  const MODULE_1 = ['HD-2150', 'HD-2151', 'HD-2152', 'SEC-2153', 'HD-2154'];
  // Module 2's (key its-10) tickets turn them on too, each in its own set,
  // never on the shared shift (tests/hdesk-m02-guided-lab.test.js and
  // tests/hdesk-m02-practice-tickets.test.js).
  // HD-2276 to HD-2282 added 2026-12-28 (Part B and tickets 2-D to 2-G).
  const MODULE_2 = ['HD-2158', 'HD-2159', 'HD-2160', 'SR-2161', 'HD-2162', 'SEC-2163', 'HD-2155', 'HD-2156', 'HD-2184', 'HD-2185', 'HD-2157', 'HD-2276', 'HD-2277', 'HD-2278', 'HD-2279', 'HD-2280', 'HD-2282'];
  // Module 3's (key its-11) tickets, the same way (tests/hdesk-m03-guided-lab.test.js
  // and tests/hdesk-m03-practice-tickets.test.js). HD-2288 to HD-2290
  // (tests/hdesk-m03-sim.test.js) added 2026-12-28.
  const MODULE_3 = ['HD-2164', 'HD-2165', 'HD-2166', 'HD-2167', 'HD-2288', 'HD-2289', 'HD-2290'];
  // Module 4's (key its-02) tickets, the same way (tests/hdesk-m04-guided-labs.test.js
  // and tests/hdesk-m04-practice-tickets.test.js).
  // HD-2300 (Guided Lab Part B) and HD-2301 to HD-2306
  // (tests/hdesk-m04-practice-tickets.test.js) added 2026-12-28.
  const MODULE_4 = ['HD-2134', 'HD-2173', 'HD-2169', 'HD-2170', 'HD-2171', 'HD-2172', 'HD-2300', 'HD-2301', 'HD-2302', 'HD-2303', 'HD-2304', 'HD-2305', 'HD-2306'];
  // Module 5's (key its-03) tickets, the same way (tests/hdesk-m05-guided-lab.test.js
  // and tests/hdesk-m05-practice-tickets.test.js). HD-2109 left the shared
  // shift then (ownSet); its template still has no console settings. HD-2256 and
  // HD-2258 to HD-2265 (tests/hdesk-m05-sim.test.js) added 2026-12-27.
  const MODULE_5 = ['HD-2180', 'HD-2181', 'HD-2182', 'HD-2183', 'HD-2186', 'HD-2187', 'HD-2188', 'HD-2109', 'HD-2256', 'HD-2258', 'HD-2259', 'HD-2260', 'HD-2261', 'HD-2262', 'HD-2263', 'HD-2264', 'HD-2265'];
  assert.equal(tab.run("HD_TICKET_TEMPLATES.find((t) => t.id === 'HD-2109').console"), undefined, 'HD-2109 has no console settings');
  // Module 6's (key its-07) tickets, the same way (tests/hdesk-m06-guided-lab.test.js
  // and tests/hdesk-m06-practice-tickets.test.js).
  // HD-2312 to HD-2319 (parts=2) added 2026-12-29.
  const MODULE_6 = ['HD-2176', 'HD-2177', 'HD-2178', 'HD-2179', 'HD-2312', 'HD-2313', 'HD-2314', 'HD-2315', 'HD-2316', 'HD-2317', 'HD-2318', 'HD-2319'];
  // Module 7's (key its-05) tickets, the same way (tests/hdesk-m07-guided-lab.test.js
  // and tests/hdesk-m07-practice-tickets.test.js). HD-2108 and HD-2117 left the
  // shared shift then (ownSet); their templates still have no console settings.
  // HD-2324 to HD-2331 added 2026-12-29 (tests/hdesk-m07-content.test.js).
  const MODULE_7 = ['HD-2189', 'HD-2190', 'HD-2191', 'HD-2192', 'HD-2194', 'HD-2195', 'HD-2202', 'HD-2203', 'HD-2204', 'HD-2205', 'HD-2206', 'HD-2108', 'HD-2117',
    'HD-2324', 'HD-2325', 'HD-2326', 'HD-2327', 'HD-2328', 'HD-2329', 'HD-2330', 'HD-2331'];
  for (const id of ['HD-2108', 'HD-2117']) assert.equal(tab.run(`HD_TICKET_TEMPLATES.find((t) => t.id === '${id}').console`), undefined, `${id} has no console settings`);
  // Module 8's (key its-06) tickets, the same way (tests/hdesk-m08-guided-lab.test.js
  // and tests/hdesk-m08-practice-tickets.test.js). SR-2107 and HD-2118 left the
  // shared shift then (ownSet); their templates still have no console settings.
  // HD-2101 stays in the shared shift as before: only Module 8's extension set
  // works it differently (ticketOverrides), so it is still checked below.
  const MODULE_8 = ['HD-2196', 'HD-2197', 'SR-2207', 'HD-2198', 'HD-2199', 'HD-2200', 'HD-2201', 'SR-2107', 'HD-2118',
    // Guided Lab Parts C and D and tickets 8-E to 8-L (2026-12-29).
    'HD-2348', 'HD-2349', 'HD-2350', 'HD-2351', 'HD-2352', 'HD-2353', 'HD-2354', 'HD-2355', 'HD-2356', 'HD-2357'];
  for (const id of ['SR-2107', 'HD-2118']) assert.equal(tab.run(`HD_TICKET_TEMPLATES.find((t) => t.id === '${id}').console`), undefined, `${id} has no console settings`);
  // Module 9's (key its-04) tickets, the same way (tests/hdesk-m09-guided-lab.test.js
  // and tests/hdesk-m09-practice-tickets.test.js). HD-2104, HD-2105 and HD-2113
  // left the shared shift then (ownSet); their templates still have no console settings.
  // HD-2360 to HD-2366 (tests/hdesk-m09-content.test.js) added 2026-12-29.
  const MODULE_9 = ['HD-2212', 'HD-2213', 'SR-2222', 'HD-2214', 'HD-2215', 'HD-2216', 'HD-2217', 'HD-2218', 'HD-2219', 'HD-2220', 'HD-2221', 'HD-2104', 'HD-2105', 'HD-2113', 'HD-2360', 'HD-2361', 'HD-2362', 'HD-2363', 'HD-2364', 'HD-2365', 'HD-2366'];
  for (const id of ['HD-2104', 'HD-2105', 'HD-2113']) assert.equal(tab.run(`HD_TICKET_TEMPLATES.find((t) => t.id === '${id}').console`), undefined, `${id} has no console settings`);
  // Module 10's (key its-08) tickets, the same way (tests/hdesk-m10-guided-lab.test.js
  // and tests/hdesk-m10-practice-tickets.test.js). HD-2110 is rewritten as Lab
  // 10.1 Part B; HD-2111 left the shared shift then (ownSet) and its template
  // still has no console settings.
  // HD-2372 to HD-2374 (tests/hdesk-m10-practice-tickets.test.js) added 2026-12-29.
  const MODULE_10 = ['HD-2255', 'HD-2110', 'HD-2223', 'HD-2224', 'HD-2225', 'HD-2111', 'HD-2372', 'HD-2373', 'HD-2374'];
  assert.equal(tab.run("HD_TICKET_TEMPLATES.find((t) => t.id === 'HD-2111').console"), undefined, 'HD-2111 has no console settings');
  // Module 11's (key its-09) tickets, the same way (tests/hdesk-m11-guided-lab.test.js
  // and tests/hdesk-m11-practice-tickets.test.js). SEC-2114 and SEC-2115 left the
  // shared shift then (ownSet); their templates still have no console settings.
  const MODULE_11 = ['SEC-2135', 'SEC-2226', 'HD-2232', 'HD-2233', 'HD-2234', 'HD-2235', 'HD-2236', 'HD-2237', 'HD-2238', 'SEC-2227', 'SEC-2228', 'SEC-2229', 'SEC-2230', 'SEC-2231', 'HD-2239', 'HD-2240', 'HD-2241', 'HD-2242', 'HD-2243', 'HD-2244', 'SEC-2114', 'SEC-2115', 'SEC-2336', 'SEC-2337', 'SEC-2338'];
  for (const id of ['SEC-2114', 'SEC-2115']) assert.equal(tab.run(`HD_TICKET_TEMPLATES.find((t) => t.id === '${id}').console`), undefined, `${id} has no console settings`);
  for (const id of ids.filter((item) => !MODULE_1.includes(item) && !MODULE_2.includes(item) && !MODULE_3.includes(item) && !MODULE_4.includes(item) && !MODULE_5.includes(item) && !MODULE_6.includes(item) && !MODULE_7.includes(item) && !MODULE_8.includes(item) && !MODULE_9.includes(item) && !MODULE_10.includes(item) && !MODULE_11.includes(item))) {
    assert.equal(tab.run(`HD_TICKET_TEMPLATES.find((t) => t.id === ${JSON.stringify(id)}).console`), undefined, `${id} has no console settings`);
    const html = tab.open(id);
    assert.doesNotMatch(html, NEW_MARKERS, `${id} shows no new feature`);
    // The Work notes card keeps its old subtitle, and the evidence card stays.
    assert.match(html, /<strong>Work notes<\/strong><span class="muted">Facts, commands, results, interpretation, next action\.<\/span>/, `${id} keeps its Work notes subtitle`);
    assert.match(html, /Available logs and evidence/, `${id} keeps its evidence card`);
    assert.match(html, /<label>Priority<select class="select" onchange="hdSetTicketPriority/, `${id} keeps its priority dropdown`);
    assert.equal(tab.run(`hdConsoleProgress(${JSON.stringify(id)})`), null);
    assert.equal(tab.ticket(id).consoleState, undefined, 'no console state is added to an existing ticket');
    assert.equal(tab.ticket(id).customerComments, undefined);
  }
  // Every other module keeps Assigned and every state: Assign to me sets
  // Assigned, and the Next state list offers the full set of next states.
  // HD-2106 and HD-2112 stand in for HD-2104 and HD-2105, which left the
  // shared shift with Module 9 (ownSet): both are older incidents still on it.
  tab.run("hdAssignTicket('HD-2106')");
  assert.equal(tab.ticket('HD-2106').status, 'Assigned');
  assert.match(tab.open('HD-2106'), /<label>Next state<select[^>]*><option value="">Choose…<\/option><option>In Progress<\/option><option>Escalated<\/option><\/select>/);
  tab.run("hdTransitionTicket('HD-2106', 'In Progress')");
  assert.equal(tab.ticket('HD-2106').status, 'In Progress');
  assert.match(tab.open('HD-2106'), /<option>Pending User<\/option><option>Pending Vendor<\/option><option>Escalated<\/option><option>Resolved<\/option>/);
  assert.match(tab.open('HD-2106'), />Resolve \/ escalate<\/button>/);
  // Behaviour too: a priority change and a resolve work as before.
  tab.run("hdSetTicketPriority('HD-2112', 'P1')");
  assert.equal(tab.ticket('HD-2112').priority, 'P1');
  tab.run("hdSetTicketPriority('HD-2112', 'P2')");
  tab.run("hdState.selectedTicketId = 'SR-2116'; hdResolveTicket('SR-2116')");
  assert.equal(tab.ticket('SR-2116').status, 'Resolved');
  assert.equal(tab.ticket('SR-2116').closureCode, 'Request fulfilled', 'the automatic closure code, as before');
  // AD unlock of a user no console ticket owns works as before.
  tab.run("hdState.userOverrides['u-1003'] = { locked:true }; hdState.selectedUserId = 'u-1003'; hdAdAction('unlock')");
  assert.equal(tab.user('u-1003').locked, false);
  // The HD-2101 note check is the same Reported / Tried / Result check.
  assert.deepEqual([...tab.run("hdNoteMissingParts('Reported: locked out again. Tried: unlocked it twice. Result: still locking.')")], []);
  assert.deepEqual([...tab.run("hdNoteMissingParts('Reported: locked out again. Tried: x. Done: unlocked it')")], ['Result'], '"Done:" isn\'t a part here, so it is Tried text, as before');
  assert.deepEqual([...tab.run("hdNoteMissingParts('Reported: locked out again. Tried: checked: event 4740 found. Result: fixed and verified.')")], [], '"checked:" inside Tried is still Tried text');
  assert.deepEqual([...tab.run("hdNoteMissingParts('')")], ['Reported', 'Tried', 'Result']);
}

function testKnowledgeBaseSearch() {
  const tab = sim();
  const ids = (query) => [...tab.run(`hdKbSearchArticles(${JSON.stringify(query)}, hdKbArticles()).map((a) => a.id)`)];
  assert.equal(ids('locked out')[0], 'KB-0024', '"locked" finds "lockout"');
  assert.equal(ids('locked out repeated')[0], 'KB-0024');
  assert.deepEqual(ids('0x80070005'), ['KB-0905'], 'an error code matches exactly');
  assert.deepEqual(ids('0x8007'), [], 'part of an error code is not a match');
  assert.equal(ids('KB-0044')[0], 'KB-0044', 'an article ID');
  assert.equal(ids('APIPA')[0], 'KB-0012', 'the title');
  assert.deepEqual(ids('the my is'), [], 'filler words only: nothing');
  assert.deepEqual(ids(''), []);
  // On the ticket: search, open, close; each recorded.
  let html = tab.open();
  assert.match(html, /hd-kb-search/);
  tab.input('hd-kb-input', 'locked out');
  tab.run("hdKbSearch({ preventDefault() {} }, 'HD-9150')");
  html = tab.open();
  assert.match(html, /data-kb="KB-0024"/);
  assert.doesNotMatch(html, /<li>Verify the caller before any account action/, 'closed until opened');
  tab.run("hdKbOpen('HD-9150', 'KB-0024')");
  assert.match(tab.open(), /<li>Verify the caller before any account action/);
  tab.run("hdKbOpen('HD-9150', 'KB-0024')");
  assert.doesNotMatch(tab.open(), /<li>Verify the caller before any account action/);
  const progress = tab.run("hdConsoleProgress('HD-9150')");
  assert.deepEqual([...progress.kbSearches], ['locked out']);
  assert.deepEqual([...progress.kbOpened], ['KB-0024'], 'opened once, recorded once');
  const log = tab.run('hdState.practiceLog').map((e) => e.type);
  assert.ok(log.includes('kb_search') && log.includes('evidence_opened'));
  tab.input('hd-kb-input', 'zzz nothing');
  tab.run("hdKbSearch({ preventDefault() {} }, 'HD-9150')");
  assert.match(tab.open(), /No articles match “zzz nothing”/);
}

function testVerificationGatesUnlock() {
  const tab = sim();
  assert.equal(tab.user('u-1001').locked, true, 'the ticket\'s account starts locked');
  let html = tab.open();
  assert.match(html, /Verify caller/);
  assert.match(html, /Not verified/);
  assert.match(html, /Account · Maya Chen/);
  assert.match(html, /E-30418/, 'the account card shows the employee ID');
  // Unlock before verifying: refused, on the card and in Active Directory.
  tab.run("hdConsoleUnlock('HD-9150')");
  assert.match(tab.lastToast(), /Verify the caller on HD-9150 before you unlock this account\./);
  assert.equal(tab.user('u-1001').locked, true);
  tab.run("hdState.selectedUserId = 'u-1001'; hdAdAction('unlock')");
  assert.equal(tab.user('u-1001').locked, true, 'Active Directory waits too');
  // Resolving the ticket first doesn't skip the check, on either control.
  tab.run("hdSetResolutionCode('HD-9150', 'Solution provided'); hdTransitionTicket('HD-9150', 'Assigned'); hdTransitionTicket('HD-9150', 'In Progress'); hdTransitionTicket('HD-9150', 'Resolved')");
  assert.equal(tab.ticket().status, 'Resolved');
  tab.run("hdState.selectedUserId = 'u-1001'; hdAdAction('unlock')");
  assert.equal(tab.user('u-1001').locked, true, 'Active Directory still waits for a passing check');
  tab.run("hdConsoleUnlock('HD-9150')");
  assert.equal(tab.user('u-1001').locked, true, 'so does the account card');
  tab.run("hdTransitionTicket('HD-9150', 'In Progress')");
  // A critical choice: recorded and flagged.
  tab.run("hdVerify('HD-9150', 'name')");
  html = tab.open();
  assert.match(html, /callout bad" role="alert">Not safe: A name and department are not verification\./);
  assert.match(html, /hd-option-wrong[^>]*>[^<]*<\/button><div class="callout bad"/, 'the feedback sits directly under the chosen option');
  tab.run("hdVerify('HD-9150', 'number')");
  assert.match(tab.open(), /callout warn" role="status">Not enough/);
  tab.run("hdConsoleUnlock('HD-9150')");
  assert.equal(tab.user('u-1001').locked, true, 'a failing choice never unlocks');
  // The passing choice: verified, choices gone, unlock works.
  tab.run("hdVerify('HD-9150', 'callback')");
  html = tab.open();
  assert.match(html, /hd-badge ok">Verified/);
  assert.doesNotMatch(html, /hdVerify\(/, 'the choices are gone once verified');
  tab.run("hdVerify('HD-9150', 'name')");
  const progress = tab.run("hdConsoleProgress('HD-9150')");
  assert.deepEqual([...progress.verification.tries], ['name', 'number', 'callback'], 'every try is kept; nothing after the pass');
  assert.deepEqual([...progress.verification.criticalErrors], ['name']);
  assert.equal(progress.verification.passed, true);
  tab.run("hdConsoleUnlock('HD-9150')");
  assert.equal(tab.user('u-1001').locked, false);
  assert.match(tab.open(), /hd-badge ok">Unlocked/);
  assert.ok(tab.ticket().troubleshootingHistory.some((row) => row.action === 'Verified per KB-0024.'));
  assert.ok(tab.ticket().troubleshootingHistory.some((row) => /Account mchen unlocked \(Account card\)/.test(row.action)));
  // Active Directory unlock after a pass is recorded on the ticket.
  tab.run("hdState.userOverrides['u-1001'].locked = true; hdState.selectedUserId = 'u-1001'; hdAdAction('unlock')");
  assert.equal(tab.user('u-1001').locked, false);
  assert.equal(tab.run("hdConsoleProgress('HD-9150').unlocks"), 2);
}

function testCallerChat() {
  const tab = sim();
  let html = tab.open();
  assert.match(html, /Caller chat/);
  assert.match(html, /No questions asked yet\./);
  tab.run("hdChatAsk('HD-9150', 'when')");
  html = tab.open();
  assert.match(html, /This morning, after the long weekend\./);
  assert.doesNotMatch(html, /hdChatAsk\('HD-9150','when'\)/, 'an answered question is gone');
  // Still locked: the locked reply; the question comes back once the account is unlocked.
  tab.run("hdChatAsk('HD-9150', 'signin')");
  assert.match(tab.open(), /It still says my account is locked\./);
  assert.doesNotMatch(tab.open(), /hdChatAsk\('HD-9150','signin'\)/);
  tab.run("hdVerify('HD-9150', 'callback'); hdConsoleUnlock('HD-9150')");
  assert.match(tab.open(), /hdChatAsk\('HD-9150','signin'\)/);
  tab.run("hdChatAsk('HD-9150', 'signin')");
  html = tab.open();
  assert.match(html, /I&#39;m in, thank you!|I’m in, thank you!/);
  assert.doesNotMatch(html, /hdChatAsk\('HD-9150','signin'\)/);
  // Asking for a password is refused, as the shell refuses one.
  tab.run("hdChatAsk('HD-9150', 'pw')");
  assert.match(tab.lastToast(), /^Stopped: never type a user's password, not in the shell and not anywhere else\. The help desk never asks for a password/);
  assert.equal(tab.ticket().passwordAsked, true);
  assert.match(tab.open(), /You \(not asked\)/);
  assert.doesNotMatch(tab.open(), /hdChatAsk\('HD-9150','pw'\)/);
  assert.ok(tab.run('hdState.practiceLog').some((e) => e.type === 'password_refused' && e.field === 'chat'));
  assert.deepEqual([...tab.run("hdConsoleProgress('HD-9150').chatAsked")], ['when', 'signin', 'signin']);
  tab.run("hdChatAsk('HD-9150', 'nope')");
  assert.equal(tab.ticket().consoleState.chat.length, 4, 'an unknown question does nothing');
}

function testCustomerCommentsStaySeparate() {
  const tab = sim();
  assert.match(tab.open(), /Customer notes \(Additional comments in ServiceNow\)/);
  assert.equal(tab.comment('HD-9150', 'Hi Maya, your account was locked after a few wrong tries. It\'s unlocked now.'), true);
  assert.equal(tab.lastToast(), 'Customer note added.');
  assert.equal(tab.ticket().customerComments.length, 1);
  assert.equal(tab.ticket().notes.length, 0, 'a comment is not a work note');
  tab.note('HD-9150', 'Reported: locked out. Checked: verified by callback. Done: unlocked account. Result: signed in fine.');
  assert.equal(tab.ticket().notes.length, 1);
  assert.equal(tab.ticket().customerComments.length, 1, 'a work note is not a comment');
  // Jargon: the ticket's own list, whole words, any case.
  tab.comment('HD-9150', 'Your BADPWDCOUNT hit the limit on ns-dc01, see KB step 3.');
  assert.equal(tab.lastToast(), 'Customer note added. The customer won\'t know these words: badPwdCount, NS-DC01, KB step 3. Say it in plain words.');
  assert.deepEqual([...tab.run("hdJargonFound('A badPwdCounter and NS-DC012', ['badPwdCount', 'NS-DC01'])")], [], 'whole words only');
  assert.deepEqual([...tab.run("hdConsoleProgress('HD-9150').lastCommentJargon")], ['badPwdCount', 'NS-DC01', 'KB step 3']);
  assert.equal(tab.comment('HD-9150', '   '), false);
  const html = tab.open();
  assert.match(html, /hd-comment-input/);
  assert.match(html, /Hi Maya, your account was locked/);
}

function testResolutionCodeAndReadOnlyPriority() {
  const tab = sim();
  let html = tab.open();
  assert.match(html, /hd-priority-preset/);
  assert.match(html, /Pre-set: One person, no deadline today\./);
  assert.doesNotMatch(html, /hdSetTicketPriority\('HD-9150'/, 'no dropdown');
  tab.run("hdSetTicketPriority('HD-9150', 'P1')");
  assert.equal(tab.ticket().priority, 'P3', 'a pre-set priority can\'t be changed');
  assert.match(html, /Resolution code \(required to resolve\)/);
  tab.input('hd-diagnosis', 'Too many wrong passwords');
  tab.run("hdSubmitDiagnosis('HD-9150')");
  assert.equal(tab.ticket().diagnosisCorrect, true);
  tab.run("hdResolveTicket('HD-9150')");
  assert.equal(tab.lastToast(), 'Choose a resolution code before you resolve this ticket.');
  assert.notEqual(tab.ticket().status, 'Resolved');
  // Nor through the state list.
  tab.run("hdTransitionTicket('HD-9150', 'Assigned'); hdTransitionTicket('HD-9150', 'In Progress'); hdTransitionTicket('HD-9150', 'Resolved')");
  assert.equal(tab.ticket().status, 'In Progress', 'Next state can\'t skip a required code');
  assert.equal(tab.lastToast(), 'Choose a resolution code before you resolve this ticket.');
  tab.run("hdSetResolutionCode('HD-9150', 'Not a code')");
  assert.equal(tab.ticket().consoleState.resolutionCode, '', 'only an offered code');
  tab.run("hdSetResolutionCode('HD-9150', 'Solution provided'); hdResolveTicket('HD-9150')");
  assert.equal(tab.ticket().status, 'Resolved');
  assert.equal(tab.ticket().closureCode, 'Solution provided', 'the student\'s code is the closure code');
  html = tab.open();
  assert.match(html, /<option selected>Solution provided<\/option>/);
}

function testNoteChecking() {
  const tab = sim();
  const missing = (text, parts) => [...tab.run(`hdNoteMissingParts(${JSON.stringify(text)}, ${JSON.stringify(parts)})`)];
  const FOUR = ['reported', 'checked', 'done', 'result'];
  assert.deepEqual(missing('Reported: locked out at 08:00. Checked: verified by callback. Done: unlocked account. Result: signed in fine.', FOUR), []);
  assert.deepEqual(missing('Reported: locked out at 08:00. Done: unlocked account.', FOUR), ['Checked', 'Result']);
  assert.deepEqual(missing('Reported: x. Checked: ok. Done: ok. Result: fine.', FOUR), ['Reported', 'Checked', 'Done', 'Result'], 'each part needs some substance');
  assert.deepEqual(missing('Reported: locked out at 08:00. Next action: SOC reviews it today.', ['reported', 'next']), []);
  assert.deepEqual(missing('Reported: locked out at 08:00. Next   action: SOC reviews it today.', ['reported', 'next']), [], 'any spacing in "Next action"');
  assert.deepEqual([...tab.run('Object.keys(HD_NOTE_PARTS)')], ['reported', 'tried', 'checked', 'done', 'result', 'next'], 'the part labels live in one place');
  // On the ticket: its four parts while it can be resolved, plus Next action once it stays open.
  const note = 'Reported: locked out at 08:00. Checked: verified by callback. Done: unlocked account. Result: signed in fine.';
  assert.match(tab.open(), /placeholder="Reported: …&#10;Checked: …&#10;Done: …&#10;Result: …"/);
  tab.note('HD-9150', note);
  assert.equal(tab.lastToast(), 'Note added: Reported, Checked, Done and Result are all there.');
  tab.run("hdTicketById('HD-9150').status = 'Escalated'");
  assert.match(tab.open(), /Result: …&#10;Next action: …"/);
  tab.post('HD-9150', note);
  assert.equal(tab.run('hdNotePrompt.missing.join(",")'), 'Next action', 'it asks before posting a note with a part missing');
  tab.run("hdAddNote('HD-9150')");
  assert.equal(tab.lastToast(), 'Note added. A complete note for this ticket has 5 parts: Reported, Checked, Done, Result and Next action. Still missing: Next action.');
  assert.deepEqual([...tab.run("hdConsoleProgress('HD-9150').noteMissing")], ['Next action']);
}

function testPasswordRefusalsInEveryTextField() {
  const tab = sim();
  const has = (text) => tab.run(`hdPasswordInText(${JSON.stringify(text)})`);
  // A password value: a label, then ":", "=" or "is", then a value.
  for (const text of ['New password: Summer2026!', 'password=Hunter22', 'PW: letmein', 'pwd = Tr0ub4dor', 'the passcode is 4471', 'Temp password is "Winter#5"',
    'Her password is Autumn2026', 'Reported: x\nTried: reset it, password: Spring2026a', 'Password: "Spring 2026!"', 'pw: \u201cBlue Sky 7\u201d', 'Password was: Spring2026!', 'password is: Hunter22', 'Password \u2014 Spring2026!', 'new pw \u2013 Tr0ub4dor', 'password - Summer2026!', 'pw- Hunter22', 'Ran Set-ScheduledTask -User NORTHSTAR\\jbell -Password Summer2026!']) {
    assert.equal(has(text), true, text);
  }
  // The words alone, or a state word after the label, are not a password.
  for (const text of ['Explained we can\'t view or set passwords.', 'Guided the user through the self-service password reset.', 'User forgot her password after two weeks off.',
    'Password: reset by the user at the self-service page.', 'The password is expired.', 'password is not something IT can see', 'Password: ********', 'Password:\nResult: signed in.',
    'Caller wanted the password texted to 407-555-0199.', 'Get-ChildItem -Path C:\\Temp', 'Password: it\'s never shared.', 'password: ""', 'The password was causing the lockouts.', 'Password \u2014 reset by the user.', 'password-protected file', 'password - reset by the user.']) {
    assert.equal(has(text), false, text);
  }
  // Practice: a work note on any ticket, HD-2101 included, is refused with the shell's coaching.
  assert.equal(tab.note('HD-2101', 'Reported: locked out. Tried: set password: Summer2026x. Result: ok'), false);
  assert.match(tab.lastToast(), /^Stopped: never type a user's password, not in the shell and not anywhere else\. Remove it from the work note, then add it again\./);
  assert.equal(tab.ticket('HD-2101').notes.length, 0);
  assert.equal(tab.ticket('HD-2101').passwordWritten, true);
  assert.equal(tab.run('hdM01Investigation().passwordWritten'), true, 'the Practice package carries the flag');
  assert.equal(tab.run('hdM01Investigation().passwordTyped'), false, 'the shell flag is separate');
  // A comment, and a note on the console ticket.
  assert.equal(tab.comment('HD-9150', 'Hi Maya, your new password is Welcome2026.'), false);
  assert.match(tab.lastToast(), /Remove it from the customer note/);
  assert.equal(tab.note('HD-9150', 'Reported: locked out. Done: pw = Autumn99'), false);
  assert.equal(tab.ticket().notes.length, 0);
  assert.equal(tab.ticket().customerComments, undefined);
  // The words alone save.
  assert.equal(tab.note('HD-2101', 'Reported: user forgot it. Tried: explained we can\'t view or set passwords; guided the self-service password reset. Result: signed in.'), true);
  const state = JSON.stringify(tab.run('hdState')) + tab.saved();
  assert.ok(!/Summer2026x|Welcome2026|Autumn99/.test(state), 'no refused password anywhere in the state or the save');
  assert.equal(tab.run("hdConsoleProgress('HD-9150').passwordWritten"), true);
}

function testOldDraftsAreMaskedOnLoad() {
  // A save from before this change: no console fields, and a note with a password.
  const first = sim();
  const saved = JSON.parse(first.saved());
  const ticket = saved.tickets.find((t) => t.id === 'HD-2101');
  ticket.notes.push({ time: '08:00', author: 'Riley Morgan', text: 'Reported: x. Tried: password: OldSecret9 then unlocked. Result: ok.' });
  ticket.notes.push({ time: '08:05', author: 'Riley Morgan', text: 'Temp password is "Spring 2026!" for now; pw: \u2018Blue Sky 7\u2019.' });
  saved.tickets.forEach((t) => { delete t.consoleState; delete t.customerComments; });
  const local = store([['defender-lab.helpdesk.state.v1', JSON.stringify(saved)]]);
  const tab = sim({ local });
  assert.ok(!/OldSecret9|Spring|2026!|Blue Sky/.test(tab.saved()), 'the raw copy is gone from storage, all of a quoted value too');
  const notes = tab.ticket('HD-2101').notes;
  assert.match(notes.at(-2).text, /password: \*\*\*\*\*\*\*\* then unlocked/);
  assert.equal(notes.at(-1).text, 'Temp password is "********" for now; pw: \u2018********\u2019.');
  notes.forEach((note) => assert.equal(tab.run(`hdPasswordInText(${JSON.stringify(note.text)})`), false, 'nothing left to find after masking'));
  assert.equal(tab.ticket('HD-2101').passwordWritten, true);
  // The console ticket still renders from an old save with no console state.
  assert.match(tab.open(), /Verify caller/);
  assert.equal(tab.run("hdConsoleProgress('HD-9150').verification.passed"), false);
}

// An old shared-shift save still holding tickets that moved to their own set
// (ownSet: HD-2110, HD-2111) or left the data: they go on load; the rest keep their work.
function testRetiredTicketsLeaveTheSharedShift() {
  const first = sim();
  const saved = JSON.parse(first.saved());
  const template = (id) => JSON.parse(JSON.stringify(first.run(`HD_TICKET_TEMPLATES.find((t) => t.id === ${JSON.stringify(id)})`)));
  saved.tickets.push(template('HD-2110'), template('HD-2111'), { ...template('HD-2111'), id: 'HD-0001' });
  saved.selectedTicketId = 'HD-2110';
  saved.tickets.find((t) => t.id === 'HD-2101').notes.push({ time: '08:00', author: 'Riley Morgan', text: 'TEST kept note.' });
  const tab = sim({ local: store([['defender-lab.helpdesk.state.v1', JSON.stringify(saved)]]) });
  const ids = tab.run('hdState.tickets.map((t) => t.id)');
  ['HD-2110', 'HD-2111', 'HD-0001'].forEach((id) => assert.ok(!ids.includes(id), id));
  assert.equal(ids.length, saved.tickets.length - 3);
  assert.ok(ids.includes(tab.run('hdState.selectedTicketId')), 'a ticket still in the shift is selected');
  assert.equal(tab.ticket('HD-2101').notes.at(-1).text, 'TEST kept note.');
}

// Flags first with a typed ******** still masks the real word, and a line
// masked once stays the same when masked again (a save scrubbed on load).
function testFlagsFirstWithTypedStars() {
  const tab = sim({ withTest: false });
  const redact = (line) => tab.run(`hdRedactCommand(${JSON.stringify(line)})`);
  for (const line of ['ConvertTo-SecureString -AsPlainText -Force ******** Winter2026!', 'ConvertTo-SecureString -AsPlainText ******** -Force Winter2026!', "ConvertTo-SecureString -AsPlainText -Force ******** | Set-ADAccountPassword mchen -NewPassword (ConvertTo-SecureString -AsPlainText -Force Winter2026!)", 'New-LocalUser tester -Password (ConvertTo-SecureString -AsPlainText -Force Winter2026!)']) {
    assert.ok(!redact(line).includes('Winter2026'), line);
  }
  for (const line of ['ConvertTo-SecureString -AsPlainText -Force Winter2026!', "ConvertTo-SecureString -String 'Winter2026!' -AsPlainText -Force", 'ConvertTo-SecureString Winter2026! -AsPlainText -Force']) {
    const once = redact(line);
    assert.ok(!once.includes('Winter2026') && once.includes('********'), line);
    assert.equal(redact(once), once, `stable: ${line}`);
    assert.ok(!/\*{16}/.test(once), `masked once: ${line}`);
  }
}

// A submitted Prove It: the knowledge base search is shut and records nothing.
function testKbSearchShutAfterSubmit() {
  const prove = sim({ url: 'https://academy.test/sim/?prove=its-01&student=student-prove002#/helpdesk/tickets' });
  prove.run("hdProveServer.status = 'waiting'");
  assert.match(prove.open('HD-2125'), /id="hd-kb-input"[^>]*disabled><button class="btn btn-primary btn-sm" type="submit" disabled>Search/);
  prove.input('hd-kb-input', 'locked out');
  prove.run("hdKbSearch(null, 'HD-2125')");
  assert.equal(prove.run("hdConsoleState(hdTicketById('HD-2125')).kbSearches.length"), 0);
  assert.ok(!prove.run('hdState.prove.events').some((e) => e.type === 'kb_search'), 'no search event');
  // Results already on screen can't be opened or attached either.
  prove.run("hdConsoleState(hdTicketById('HD-2125')).kbQuery = 'locked out'");
  assert.match(prove.open('HD-2125'), /onclick="hdKbOpen\([^"]*" disabled>Open/);
  const id = prove.run("hdKbSearchArticles('locked out', hdKbArticles())[0].id");
  prove.run(`hdKbOpen('HD-2125', '${id}')`);
  assert.equal(prove.run("hdConsoleState(hdTicketById('HD-2125')).kbOpen"), '');
  prove.run("hdConsoleState(hdTicketById('HD-2125')).kbQuery = ''");
  // Before submit the same search works.
  prove.run("hdProveServer.status = ''");
  prove.run("hdKbSearch(null, 'HD-2125')");
  assert.equal(prove.run("hdConsoleState(hdTicketById('HD-2125')).kbSearches.length"), 1);
}

function testEmployeeIdsInTheDirectory() {
  const tab = sim({ withTest: false });
  const users = tab.run('HD_USERS');
  const ids = users.map((u) => u.employeeId);
  assert.ok(ids.every((id) => /^E-\d{5}$/.test(id)), 'every user has one');
  assert.equal(new Set(ids).size, ids.length, 'all different');
  for (const route of ['helpdesk/directory', 'helpdesk/active-directory']) {
    const html = tab.view(route);
    assert.match(html, /<th>User<\/th><th>Employee ID<\/th><th>Department<\/th><th>Phone<\/th>/, route);
    users.forEach((u) => assert.ok(html.includes(`<td>${u.employeeId}</td>`), `${route}: ${u.name}`));
  }
  // Prove It shows both columns too. Its HD-2125 ticket turns on the knowledge
  // base search and no other console feature (tests/hdesk-prove-mode.test.js).
  const prove = sim({ url: 'https://academy.test/sim/?prove=its-01&student=student-prove001#/helpdesk/tickets' });
  const html = prove.view('helpdesk/directory');
  assert.match(html, /<th>Employee ID<\/th><th>Department<\/th><th>Phone<\/th>/);
  assert.ok(html.includes('<td>E-40519</td>') && html.includes('<td>ext. 4174</td>'), 'Evan Parker\'s ID and phone');
  assert.deepEqual(JSON.parse(JSON.stringify(prove.run("hdConsole(hdTicketById('HD-9150') || { id:'HD-9150' })"))), {}, 'a Practice ticket turns nothing on in Prove');
  assert.deepEqual(JSON.parse(JSON.stringify(prove.run("hdConsole(hdTicketById('HD-2125'))"))), { kb: true }, 'HD-2125: the knowledge base search only');
  const ticket = prove.open('HD-2125');
  assert.match(ticket, /hd-kb-search/);
  assert.doesNotMatch(ticket.replace(/<div class="card hd-kb-search">[\s\S]*?<\/form>/, ''), NEW_MARKERS);
}

const tests = [
  testExistingTicketsTurnNothingOn, testKnowledgeBaseSearch, testVerificationGatesUnlock, testCallerChat,
  testCustomerCommentsStaySeparate, testResolutionCodeAndReadOnlyPriority, testNoteChecking,
  testPasswordRefusalsInEveryTextField, testOldDraftsAreMaskedOnLoad, testEmployeeIdsInTheDirectory,
  testRetiredTicketsLeaveTheSharedShift, testFlagsFirstWithTypedStars, testKbSearchShutAfterSubmit,
];
let failed = 0;
for (const test of tests) {
  try { test(); console.log(`ok   ${test.name}`); } catch (error) { failed += 1; console.error(`FAIL ${test.name}\n${error.stack}`); }
}
if (failed) { console.error(`${failed} of ${tests.length} failed`); process.exit(1); }
console.log(`hdesk-console-features: all ${tests.length} passed`);
