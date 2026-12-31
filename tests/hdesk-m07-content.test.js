'use strict';
// Help Desk Module 7 (key its-05) with parts=2 (2026-12-29): practice tickets
// 7-F to 7-K (HD-2326 to HD-2331), KB-0148 to KB-0153 and the guided lab's
// stop lines. Each ticket is worked on its screens and "Check my work" passes
// every area. Without parts=2 the set is the four older tickets. Practice
// feedback only, never points.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const UI = path.join(ROOT, 'ui');
const SOURCES = ['helpdesk-data.js', 'helpdesk.js'].map((name) => [name, fs.readFileSync(path.join(UI, name), 'utf8')]);
const OLD = ['HD-2191', 'HD-2192', 'HD-2194', 'HD-2195'];
const NEW = ['HD-2326', 'HD-2327', 'HD-2328', 'HD-2329', 'HD-2330', 'HD-2331'];
const plain = (value) => JSON.parse(JSON.stringify(value));

const store = () => {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
function sim({ parts = true, opener = null, launch = 'practice=its-05' } = {}) {
  const u = new URL(`https://academy.test/sim/?${launch}${parts ? '&parts=2' : ''}&student=student-m07c0001#/helpdesk/tickets`);
  const byId = new Map();
  const toasts = [];
  const ctx = {
    console, URL, URLSearchParams, JSON, Math, Date,
    location: { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash },
    document: { readyState: 'complete', activeElement: null, getElementById: (id) => byId.get(id) || null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
    localStorage: store(), sessionStorage: store(), opener,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    addEventListener() {}, removeEventListener() {}, confirm: () => true,
    toast: (text) => toasts.push(text), render: () => {}, navigate: (hash) => { ctx.location.hash = hash; },
    escHtml: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    VIEWS: {}, PORTALS: [], CLOUD_NAV: [], NAV: {}, PORTAL_CONTEXT: {}, CLOUD_HIGHLIGHT: {}, CLOUD_APP_ROUTE: {},
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const [name, source] of SOURCES) vm.runInContext(source, ctx, { filename: name });
  vm.runInContext('hdNowMs = () => 1000000;', ctx);
  const run = (code) => vm.runInContext(code, ctx);
  const j = (value) => JSON.stringify(value);
  const input = (id, value) => byId.set(id, { id, value });
  const tab = {
    run, toasts, input,
    lastToast: () => toasts[toasts.length - 1] || '',
    ticket: (id) => run(`hdTicketById(${j(id)})`),
    open: (id) => { run(`hdSelectTicket(${j(id)})`); return run("VIEWS['helpdesk/ticket']()"); },
    view: (route) => run(`VIEWS[${j(route)}]()`),
    screen: (computer, name) => { run(`hdOpenMachineScreen(${j(computer)}, ${j(name)})`); return run(`VIEWS[${j(`helpdesk/${name}`)}]()`); },
    files: (patch) => { run(`hdFileSet(${j({ server: 'NS-FILE01', ...patch })})`); return run("VIEWS['helpdesk/file-server']()"); },
    triage: (id, category, subcategory, ci, impact, urgency) => run(`hdSetClassification(${j(id)}, 'category', ${j(category)}); hdSetClassification(${j(id)}, 'subcategory', ${j(subcategory)}); hdSetClassification(${j(id)}, 'ci', ${j(ci)}); hdSetImpact(${j(id)}, 'impact', ${j(impact)}); hdSetImpact(${j(id)}, 'urgency', ${j(urgency)})`),
    kb: (id, article) => { input('hd-kb-input', article); run(`hdKbSearch({ preventDefault() {} }, ${j(id)})`); run(`hdKbOpen(${j(id)}, ${j(article)})`); run(`hdKbAttach(${j(id)}, ${j(article)})`); },
    act: (id, action) => run(`hdConsoleAction(${j(id)}, ${j(action)})`),
    ps: (command) => { input('hd-ps-input', command); run('hdRunPowerShell({ preventDefault() {} })'); return run('hdState.powershell.slice(-1)[0].text'); },
    // The model work note is the ticket's own record of the case.
    notes: (id) => {
      input('hd-note-input', run(`hdTicketById(${j(id)}).expectedResolution`)); run(`hdAddNote(${j(id)})`);
      input('hd-comment-input', `Hi ${tab.ticket(id).requester.split(' ')[0]}, this is sorted for today, and I will tell you what happens next. – Riley`); run(`hdAddComment(${j(id)})`);
    },
    resolve: (id) => {
      run(`hdTransitionTicket(${j(id)}, 'In Progress')`);
      run(`hdSetResolutionCode(${j(id)}, 'Solution provided')`);
      input('hd-resolution-notes', 'Done and checked with the caller.');
      run(`hdTransitionTicket(${j(id)}, 'Resolved')`);
    },
    feedback: (id) => plain(run(`hdConsoleFeedback(hdTicketById(${j(id)}))`)),
  };
  return tab;
}
function allOk(tab, id) {
  const feedback = tab.feedback(id);
  feedback.areas.forEach((area) => assert.ok(area.ok, `${id} ${area.area}: ${area.text}`));
  assert.deepEqual(feedback.critical, [], `${id} has no critical error`);
}

const WORK = {
  'HD-2326': (tab, id) => {
    tab.triage(id, 'Network', 'File share access', 'NS-FILE01', '3', '2');
    tab.files({ share: 'HR', tab: 'share' });
    tab.files({ share: 'HR', tab: 'ntfs' });
    tab.files({ share: 'HR', tab: 'folders', folder: 'Compensation', advanced: true });
    tab.files({ share: 'HR', tab: 'folders', folder: 'Compensation', advanced: false, record: true });
    tab.kb(id, 'KB-0152'); tab.act(id, 'access-request'); tab.notes(id); tab.resolve(id);
  },
  'HD-2327': (tab, id) => {
    tab.triage(id, 'Software', 'Windows security', 'NS-WS-0470', '3', '2');
    tab.screen('NS-WS-0470', 'file-properties');
    tab.run("hdPcFileAdvanced('NS-WS-0470', 0)");
    tab.run("hdPcFileOpen('NS-WS-0470', 0)");
    assert.match(tab.view('helpdesk/file-properties'), /Access is denied: Price-List-Q3\.xlsx/);
    tab.kb(id, 'KB-0152'); tab.act(id, 'ask-thaddeus');
    tab.run("hdPcFileOpen('NS-WS-0470', 0)");
    assert.match(tab.view('helpdesk/file-properties'), /Price-List-Q3\.xlsx opened\./, 'the cleared encryption lets her in');
    tab.notes(id); tab.resolve(id);
  },
  'HD-2328': (tab, id) => {
    tab.triage(id, 'Software', 'Phone app', 'NS-LT-0419', '2', '2');
    tab.run("hdVerify('HD-2328', 'callback')");
    tab.screen('NS-LT-0419', 'firewall');
    tab.act(id, 'test-call');
    assert.equal(tab.lastToast(), 'You call. Nothing happens on his laptop.');
    // The wrong profile changes nothing for him.
    tab.run("hdFirewallAppSet('NS-LT-0419', 0, 'public', true); hdUacAnswer('NS-LT-0419', true)");
    tab.act(id, 'test-call');
    assert.equal(tab.lastToast(), 'You call. Nothing happens on his laptop.');
    tab.run("hdFirewallAppSet('NS-LT-0419', 0, 'public', false); hdUacAnswer('NS-LT-0419', true)");
    tab.run("hdFirewallAppSet('NS-LT-0419', 0, 'private', true); hdUacAnswer('NS-LT-0419', true)");
    tab.kb(id, 'KB-0150'); tab.act(id, 'test-call');
    assert.match(tab.lastToast(), /His softphone rings/);
    tab.notes(id); tab.resolve(id);
  },
  'HD-2329': (tab, id) => {
    const file = JSON.stringify('O:\\Schedules\\Dock-Schedule.xlsx');
    tab.triage(id, 'Network', 'Shared files', 'NS-FILE01', '2', '2');
    tab.run("hdChatAsk('HD-2329', 'others')");
    tab.files({ share: 'Operations', tab: 'files', file: 'O:\\Schedules\\Dock-Schedule.xlsx', fileTab: 'versions' });
    tab.act(id, 'merge-tab');
    assert.equal(tab.lastToast(), 'He has nothing to copy from yet.');
    tab.run(`hdVersionDo('NS-FILE01', 'Operations', ${file}, 0, 'open'); hdVersionDo('NS-FILE01', 'Operations', ${file}, 0, 'copy')`);
    tab.kb(id, 'KB-0151'); tab.act(id, 'merge-tab');
    tab.run("hdChoose('HD-2329', 'gfs')");
    tab.notes(id); tab.resolve(id);
  },
  'HD-2330': (tab, id) => {
    tab.triage(id, 'Hardware', 'Print server', 'NS-PRINT01', '2', '2');
    tab.run("hdChatAsk('HD-2330', 'print'); hdState.calendarOpen = true");
    assert.match(tab.view('helpdesk/change-log'), /Change freeze: August 27, 28 and 31/);
    tab.kb(id, 'KB-0149'); tab.act(id, 'change-and-print'); tab.notes(id);
    tab.run("hdMatrixAssignGroup('HD-2330', 'Server & Identity')");
  },
  'HD-2331': (tab, id) => {
    tab.triage(id, 'Access', 'Sign-in', 'NS-LT-0477', '2', '2');
    tab.run("hdVerify('HD-2331', 'badge'); hdOpenUser('u-1150'); hdState.adTab = 'users'");
    tab.view('helpdesk/active-directory');
    assert.ok(!tab.feedback(id).areas.find((a) => a.area === 'Investigation').ok, 'not before whoami');
    tab.run("hdSelectComputer('NS-LT-0477')");
    assert.match(tab.ps('whoami'), /ns-lt-0477\\repair/i);
    tab.kb(id, 'KB-0153'); tab.act(id, 'domain-sign-in'); tab.run("hdTeamMessage('HD-2331', 'desktop')");
    assert.match(tab.ps('whoami'), /northstar\\dachterberg/i);
    tab.notes(id); tab.resolve(id);
  },
};
function work(tab, id) {
  tab.open(id);
  WORK[id](tab, id);
  allOk(tab, id);
}

function testWithoutPartsTheOldSetIsUnchanged() {
  const tab = sim({ parts: false });
  const ids = plain(tab.run('hdState.tickets.map((t) => t.id)'));
  NEW.forEach((id) => assert.ok(!ids.includes(id), `${id} is not in the set`));
  assert.equal(tab.run("hdKbArticles().some((a) => a.id === 'KB-0150')"), false);
}

function testSixTicketsCanBeFinished() {
  for (const id of NEW) work(sim(), id);
}

function testTenTicketsReportTogether() {
  const sent = [];
  const tab = sim({ opener: { closed: false, postMessage: (data) => sent.push(plain(data)) } });
  const ids = plain(tab.run('hdState.tickets.map((t) => t.id)'));
  [...OLD, ...NEW].forEach((id) => assert.ok(ids.includes(id), `${id} is in the set`));
  assert.deepEqual(plain(tab.run('hdActiveSet().complete')), [...OLD, ...NEW]);
  NEW.forEach((id) => work(tab, id));
  tab.run('hdPracticeReport()');
  assert.equal(sent.filter((m) => m.type === 'mnt-practice-complete').length, 0, 'the four older tickets are still open');
  // parts2.done adds to the older tickets' done rules and replaces none.
  assert.deepEqual(plain(tab.run('Object.keys(HD_PRACTICE_SET.set.done)')).sort(), ['HD-2191', 'HD-2194', 'HD-2195', 'HD-2330']);
  // The four older tickets are worked in hdesk-m07-practice-tickets; here they
  // are closed by state, so only 7-J keeps its own done rule (it stays open).
  tab.run("HD_PRACTICE_SET.set.done = { 'HD-2330': HD_PRACTICE_SET.set.done['HD-2330'] }");
  tab.run(`hdState.tickets.filter((t) => ${JSON.stringify(OLD)}.includes(t.id)).forEach((t) => { t.status = 'Resolved'; })`);
  assert.equal(tab.ticket('HD-2330').status, 'Escalated');
  tab.run('hdPracticeReport()');
  const done = sent.filter((m) => m.type === 'mnt-practice-complete');
  assert.equal(done.length, 1, 'one completion message');
  assert.deepEqual(done[0].tickets, [...OLD, ...NEW]);
  assert.deepEqual(Object.keys(done[0]).sort(), ['id', 'nonce', 'student', 'tickets', 'type'], 'ticket ids only');
}

// The wrong move on each ticket is a critical error and never names the fix.
function testCriticalMoves() {
  const moves = { 'HD-2326': ['inheritance-on', 'add-to-group'], 'HD-2327': ['ask-password'], 'HD-2328': ['port-rule'], 'HD-2330': ['add-printer'], 'HD-2331': ['rebuild'] };
  for (const [id, actions] of Object.entries(moves)) {
    const tab = sim(); tab.open(id);
    actions.forEach((action) => tab.act(id, action));
    assert.equal(tab.feedback(id).critical.length, actions.length, `${id} critical errors`);
  }
  const off = sim(); off.open('HD-2328');
  off.screen('NS-LT-0419', 'firewall');
  off.run("hdFirewallProfileSet('NS-LT-0419', 'private', false)");
  assert.equal(off.feedback('HD-2328').critical.length, 1, 'turning a firewall profile off');
  const tab = sim(); tab.open('HD-2329');
  tab.files({ share: 'Operations', tab: 'files', file: 'O:\\Schedules\\Dock-Schedule.xlsx', fileTab: 'versions' });
  tab.run(`hdVersionDo('NS-FILE01', 'Operations', ${JSON.stringify('O:\\Schedules\\Dock-Schedule.xlsx')}, 0, 'restore')`);
  assert.equal(tab.feedback('HD-2329').critical.length, 1, 'an in-place restore of a shared file');
}

// Each wrong pick on the travel laptop (HD-2324) says why, once, and an unsafe
// switch goes back.
function testGuidedStopLines() {
  // A guided set is loaded by its coach, never by ?practice=.
  const tab = sim({ launch: 'coach=hd-m05' });
  assert.equal(tab.run("hdUseTicketSet('its-05-guided-abcd')"), true); tab.open('HD-2324');
  const pc = "'NS-LT-0476'";
  const says = (code, line) => {
    const from = tab.toasts.length;
    tab.run(code);
    assert.deepEqual(tab.toasts.slice(from), [line], code);
  };
  tab.screen('NS-LT-0476', 'sign-in-options');
  says(`hdSecretTyped(${pc}, 'password')`, 'She types it. You never know a user’s password.');
  tab.screen('NS-LT-0476', 'bitlocker');
  tab.input('hd-bitlocker-file', 'E:\\');
  says(`hdBitlockerKey(${pc}, 'E', 'file')`, 'Whoever finds the drive would find the key.');
  says(`hdUacAsk(${pc}, { what:'bitlocker' }); hdUacAnswer(${pc}, false)`, 'You started this, and it is signed by Microsoft. Read it, then approve.');
  says(`hdAdReadKey(${pc}, '4F7A19C2')`, 'You only need to see that it is on file.');
  tab.screen('NS-LT-0476', 'windows-security');
  tab.input('hd-exclusion-path', 'C:\\Users\\moyelaran\\Documents');
  says(`hdWinExclusionFrom(${pc})`, 'That tells Defender to stop looking.');
  assert.equal(tab.run(`hdMachine(${pc}).protection.exclusions.length`), 0, 'the exclusion is removed again');
  tab.screen('NS-LT-0476', 'firewall');
  says(`hdFirewallProfileSet(${pc}, 'private', false)`, 'Tier 1 never turns it off.');
  assert.equal(tab.run(`hdMachine(${pc}).firewall.profiles.private`), true, 'turned back on');
  tab.screen('NS-LT-0476', 'file-history');
  says(`hdFileRestore(${pc}, 0, true)`, 'That would replace the file she is working on.');
  assert.equal(tab.run(`(hdMachine(${pc}).fileHistory.restored || []).length`), 0, 'nothing is replaced');
}

// The change form locks once reviewed, so each list refuses all but one value.
function testChangeFormRefusesEveryWrongPick() {
  const tab = sim();
  const open = plain(tab.run("hdTicketById('HD-2325') || HD_TICKET_TEMPLATES.find((t) => t.id === 'HD-2325')"))
    .console.changeForm.fields.filter((field) => field.options)
    .map((field) => [field.id, field.options.filter((option) => !(field.stops || {})[option]).length]);
  open.forEach(([id, count]) => assert.equal(count, 1, `${id} accepts one value only`));
  assert.ok(open.length >= 8);
}

// Opening a neighbouring file is not the check that Maya can open the price list.
function testNeighbouringFileDoesNotCount() {
  const tab = sim(); tab.open('HD-2327');
  tab.screen('NS-WS-0470', 'file-properties');
  tab.run("hdPcFileOpen('NS-WS-0470', 1)");
  const action = tab.feedback('HD-2327').areas.find((a) => a.area === 'Action');
  assert.equal(tab.run("hdConsoleRule(hdTicketById('HD-2327'), { action:'file-opened' })"), true);
  assert.equal(tab.run("hdConsoleRule(hdTicketById('HD-2327'), { action:'file-opened', with:{ file:'Price-List-Q3.xlsx' } })"), false);
  assert.equal(action.ok, false);
}

// Every article's numbered steps draw as a list.
function testArticleStepsAreALIst() {
  const tab = sim();
  for (const id of ['KB-0148', 'KB-0150', 'KB-0151', 'KB-0152', 'KB-0153']) {
    assert.match(tab.run(`hdKbBody(HD_ITS05_NEW_KB.find((a) => a.id === '${id}').summary)`), /<ol/, id);
  }
}

// needsRule is off unless a ticket turns it on.
function testNeedsRuleIsOffElsewhere() {
  const tab = sim();
  assert.deepEqual(plain(tab.run('HD_TICKET_TEMPLATES.filter((t) => t.console && (t.console.actions || []).some((a) => a.needsRule)).map((t) => t.id)')), ['HD-2328', 'HD-2360']); // HD-2360: Module 9's Later Today (2026-12-29)
}

// No student text still counts or names the removed disk space ticket.
function testNoTextSendsStudentsToTheRemovedTicket() {
  const text = ['data.js', 'it-support-module-05.js'].map((name) => fs.readFileSync(path.join(ROOT, 'portal', name), 'utf8')).join('\n');
  assert.doesNotMatch(text, /disk space tickets|Module 7’s five|server volume filling fast, a file server/);
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin', 'ci-check.sh'), 'utf8'), /node tests\/hdesk-m07-content\.test\.js/);
}

const tests = [testWithoutPartsTheOldSetIsUnchanged, testSixTicketsCanBeFinished, testTenTicketsReportTogether, testCriticalMoves, testGuidedStopLines, testChangeFormRefusesEveryWrongPick, testNeighbouringFileDoesNotCount, testArticleStepsAreALIst, testNeedsRuleIsOffElsewhere, testNoTextSendsStudentsToTheRemovedTicket, testCiRunsThisFile];
let failed = 0;
for (const test of tests) {
  try { test(); console.log(`ok   ${test.name}`); } catch (error) { failed += 1; console.error(`FAIL ${test.name}\n${error.stack}`); }
}
if (failed) { console.error(`${failed} of ${tests.length} failed`); process.exit(1); }
console.log(`hdesk-m07-content: all ${tests.length} passed`);
