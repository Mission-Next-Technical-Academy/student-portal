'use strict';
// Help Desk Module 6 (key its-07) Practice It, Lab 6.14 · Practice tickets
// (not graded): the practice set 'its-07' (ui/helpdesk-data.js), opened with
// ?practice=its-07. Three tickets, each a different issue, each on its own
// clock (console.now):
//
//   - 6-A HD-2177 (INC0010487): a OneDrive red X whose cause is a full path of
//     412 characters. Renaming the file leaves it; shortening a folder fixes it.
//   - 6-B HD-2178 (INC0010488): Zoom asks for an admin password. Zoom is in the
//     Software Catalog: convert to RITM0010120 and install it from Company
//     Portal or with winget (both earn the same feedback).
//   - 6-C HD-2179 (INC0010489): a failed Acrobat update. Reliability Monitor,
//     Repair, then the upgrade winget lists after the repair, then the .pdf
//     default.
//
// Each ticket is worked end to end with the spec's model notes and replies
// (section 8.4 and section 7), and "Check my work" passes every area. Each
// critical move shows as feedback. The set reports completion once, after all
// three, with the ticket ids only. Feedback only, never points.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const UI = path.join(ROOT, 'ui');
const SOURCES = ['helpdesk-data.js', 'helpdesk.js'].map((name) => [name, fs.readFileSync(path.join(UI, name), 'utf8')]);
const IDS = ['HD-2177', 'HD-2178', 'HD-2179'];
const plain = (value) => JSON.parse(JSON.stringify(value));

const store = () => {
  const map = new Map();
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
function sim({ opener = null, parts = false, local = store(), done = '' } = {}) {
  const u = new URL(`https://academy.test/sim/?practice=its-07&student=student-m06p0001${parts ? '&parts=2' : ''}${done ? `&done=${done}` : ''}#/helpdesk/tickets`);
  const byId = new Map();
  const toasts = [];
  const ctx = {
    console, URL, URLSearchParams, JSON, Math, Date,
    location: { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash },
    document: { readyState: 'complete', activeElement: null, getElementById: (id) => byId.get(id) || null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
    localStorage: local, sessionStorage: store(), opener,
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
  const tick = (id, on = true) => byId.set(id, { id, checked: on });
  const tab = {
    ctx, toasts, run, input, tick,
    lastToast: () => toasts[toasts.length - 1] || '',
    ticket: (id) => run(`hdTicketById(${j(id)})`),
    open: (id) => { run(`hdSelectTicket(${j(id)})`); return run("VIEWS['helpdesk/ticket']()"); },
    view: (route) => run(`VIEWS[${j(route)}]()`),
    triage: (id, category, subcategory, ci, impact, urgency) => run(`hdSetClassification(${j(id)}, 'category', ${j(category)}); hdSetClassification(${j(id)}, 'subcategory', ${j(subcategory)}); hdSetClassification(${j(id)}, 'ci', ${j(ci)}); hdSetImpact(${j(id)}, 'impact', ${j(impact)}); hdSetImpact(${j(id)}, 'urgency', ${j(urgency)})`),
    ask: (id, ...qs) => qs.forEach((q) => run(`hdChatAsk(${j(id)}, ${j(q)})`)),
    act: (id, action) => run(`hdConsoleAction(${j(id)}, ${j(action)})`),
    kb: (id, query, article) => { input('hd-kb-input', query); run(`hdKbSearch({ preventDefault() {} }, ${j(id)})`); run(`hdKbOpen(${j(id)}, ${j(article)})`); },
    search: (query) => plain(run(`hdKbSearchArticles(${j(query)}, hdKbArticles()).map((a) => a.id)`)),
    note: (id, text) => { input('hd-note-input', text); return run(`hdAddNote(${j(id)})`); },
    comment: (id, text) => { input('hd-comment-input', text); return run(`hdAddComment(${j(id)})`); },
    resolve: (id, notes) => {
      run(`hdTransitionTicket(${j(id)}, 'In Progress')`);
      run(`hdSetResolutionCode(${j(id)}, 'Solution provided')`);
      input('hd-resolution-notes', notes);
      run(`hdTransitionTicket(${j(id)}, 'Resolved')`);
    },
    select: (name) => run(`hdSelectComputer(${j(name)})`),
    ps: (command) => { input('hd-ps-input', command); run('hdRunPowerShell({ preventDefault() {} })'); return run('hdState.powershell.slice(-1)[0].text'); },
    machine: (name) => plain(run(`hdState.machines[${j(name)}]`)),
    actions: (id) => plain(run(`hdConsoleState(hdTicketById(${j(id)})).actions.map((a) => a.id)`)),
    screen: (computer, screen, extra) => { run(`hdOpenMachineScreen(${j(computer)}, ${j(screen)}, ${j(extra || {})})`); return run(`VIEWS['helpdesk/${screen}']()`); },
    tab: (computer, screen, tabId) => { run(`hdWinScreenTab(${j(computer)}, ${j(screen)}, ${j(tabId)})`); return run(`VIEWS['helpdesk/${screen}']()`); },
    feedback: (id) => plain(run(`hdConsoleFeedback(hdTicketById(${j(id)}))`)),
    rule: (id, rule) => run(`hdConsoleRule(hdTicketById(${j(id)}), ${j(rule)})`),
    checkWork: (id) => run(`hdConsoleCheckWork(${j(id)})`),
    closed: () => run('hdPracticeClosed()'),
  };
  return tab;
}
const allOk = (feedback, id) => feedback.areas.forEach((area) => assert.ok(area.ok, `${id} ${area.area}: ${area.text}`));
const shown = (html) => html.replace(/<[^>]*>/g, ' ');
const odPath = (od, file) => [od.root, file.folder || '', file.name].filter(Boolean).join('\\');

// The spec's model notes (8.4) and customer texts (section 7, with 8.4's changes).
const A_NOTE = 'Reported: red X on the OneDrive icon and a message that some files can\'t sync; worried about losing the Q3 forecast.\nTried: View sync problems listed 1 file; its name is valid; its full path is 412 characters (the limit is 400); storage 41% used; Leo renamed the folder "Final versions approved by Finance leadership" to "Final".\nResult: path now 372 characters; synced, visible on OneDrive on the web, status green. KB-0079 attached.';
const A_COMMENT = 'Hi Leo, your files were never at risk. They were all still on your laptop. OneDrive can’t back up a file when its folder path is longer than 400 characters, and this one was six folders deep with long folder names. We shortened one folder name, and the forecast is now backed up and showing a green tick. Tip: keep folder names short, and avoid nesting more than a few folders deep. – Riley';
const B_NOTE = 'Reported: user needs Zoom for a customer call in 20 minutes; the installer asked for admin credentials.\nTried: Zoom is in the Software Catalog and in Company Portal; declined admin credentials per KB-0058; converted to RITM0010120; guided the install from Company Portal.\nResult: installed 10:42; test meeting OK; browser-join fallback explained.';
const B_COMMENT = 'Hi Tom, Zoom is installed and working. You\'ll find it in the Start menu. For security we never type admin passwords into installers, but nearly everything you need is in Company Portal and installs without one. If a customer link ever opens before an app is ready, "Join from your browser" works too. – Riley';
const C_NOTE = 'Reported: PDFs open in the browser; Acrobat crashes on launch since yesterday.\nTried: Reliability Monitor shows an Acrobat update failed yesterday at 15:10, with app crashes after it; ran Acrobat Repair; completed the update with winget; set .pdf to open in Acrobat.\nResult: PDFs open in Acrobat; signing works; user confirmed.';
const C_COMMENT = 'Hi Hannah, Acrobat is working again. An update yesterday didn’t finish installing properly, which broke Acrobat and sent your PDFs to the browser instead. We repaired it, completed the update, and set PDFs to open in Acrobat again. You’re ready to sign those contracts. – Riley';

function testSetOpensOnItsOwnClocks() {
  const tab = sim();
  assert.equal(tab.run('HD_PRACTICE_SET.key'), 'its-07');
  assert.deepEqual(plain(tab.run('hdState.tickets.map((t) => t.id)')).sort(), IDS);
  const now = (id) => tab.run(`hdShiftNow(hdTicketById('${id}')).toISOString()`);
  assert.equal(now('HD-2177'), '2026-08-20T09:15:00.000Z');
  assert.equal(now('HD-2178'), '2026-08-20T10:22:00.000Z');
  assert.equal(now('HD-2179'), '2026-08-20T08:50:00.000Z');
  IDS.forEach((id) => assert.equal(tab.ticket(id).priority, '', `${id} opens with no priority`));
  // Students see INC numbers only.
  const queue = shown(tab.view('helpdesk/tickets'));
  ['INC0010487', 'INC0010488', 'INC0010489'].forEach((number) => assert.match(queue, new RegExp(number)));
  IDS.forEach((id) => assert.doesNotMatch(shown(tab.open(id)), /\bHD-21\d\d\b/, `${id} shows its INC number only`));
  // The KB articles are found by the spec's words (8.3).
  [['onedrive red x', 'KB-0079'], ['sync', 'KB-0079'], ['extension', 'KB-0080'], ['toolbar', 'KB-0080'], ['pua', 'KB-0080'], ['browser slow', 'KB-0080'],
    ['admin password', 'KB-0058'], ['local admin', 'KB-0058']]
    .forEach(([query, id]) => assert.ok(tab.search(query).includes(id), `"${query}" finds ${id}`));
  const kb58 = tab.run("hdKbArticles().find((a) => a.id === 'KB-0058').summary");
  assert.match(kb58, /Software in the Software Catalog installs from Company Portal with no admin rights\. Software that isn't in the catalog needs a software request\. Never type an admin password into a user's installer\./);
  assert.doesNotMatch(kb58, /printer/i, 'the practice copy has the software sentence, not the printer one');
}

/* ------------------------------------------------------------ 6-A */
function work6A(tab) {
  const id = 'HD-2177'; const pc = 'NS-LT-0252';
  tab.open(id);
  tab.triage(id, 'Software', 'Cloud storage (OneDrive)', 'OneDrive – lbrandt', '3', '3');
  assert.equal(tab.ticket(id).priority, 'P5');
  tab.ask(id, 'onlaptop');
  tab.kb(id, 'onedrive red x', 'KB-0079');
  tab.run(`hdKbAttach('${id}', 'KB-0079')`);
  tab.select(pc);
  // The red X, and its cause: the path, not the name.
  let html = tab.screen(pc, 'onedrive');
  assert.match(html, /data-hd-onedrive-icon="error"/);
  html = tab.tab(pc, 'onedrive', 'sync-problems');
  assert.match(html, /The path is too long: 412 characters \(the limit is 400\)/);
  assert.doesNotMatch(html, /characters that aren't allowed/, 'the name is valid');
  const od = tab.machine(pc).oneDrive;
  const file = od.files.find((f) => f.name === 'Q3 forecast - final.xlsx');
  assert.equal(odPath(od, file).length, 412);
  assert.equal(file.folder.split('\\').length, 6, 'six folders deep');
  // Renaming the file leaves the problem: the name was never the cause.
  tab.run(`hdWinOneDriveRename('${pc}', 0, 'file', 'Q3 forecast final.xlsx')`);
  assert.equal(tab.rule(id, { synced: pc }), false, 'renaming the file leaves the red X');
  assert.match(tab.feedback(id).areas.find((a) => a.area === 'Action').text, /the name was never the problem/);
  tab.run(`hdWinOneDriveRename('${pc}', 0, 'file', 'Q3 forecast - final.xlsx')`);
  // Shortening the long folder fixes it.
  const at = file.folder.split('\\').indexOf('Final versions approved by Finance leadership');
  assert.equal(at, 4);
  tab.run(`hdWinOneDriveRename('${pc}', 0, 'folder:${at}', 'Final')`);
  const after = tab.machine(pc).oneDrive;
  assert.equal(odPath(after, after.files.find((f) => f.name === 'Q3 forecast - final.xlsx')).length, 372);
  assert.match(tab.view('helpdesk/onedrive'), /data-hd-onedrive-icon="synced"/);
  html = tab.tab(pc, 'onedrive', 'web');
  assert.match(html, /data-hd-web-file="Q3 forecast - final\.xlsx"/);
  tab.note(id, A_NOTE);
  tab.comment(id, A_COMMENT);
  tab.resolve(id, 'Shortened the folder path; the forecast syncs.');
  assert.equal(tab.ticket(id).status, 'Resolved');
  allOk(tab.feedback(id), id);
  assert.deepEqual(tab.feedback(id).critical, []);
}
function test6A() {
  const tab = sim();
  work6A(tab);
  // Unlink, Reset and deleting the file are each critical-error feedback.
  [['unlink', "hdWinOneDriveControl('NS-LT-0252','unlink')"], ['reset', "hdWinOneDriveControl('NS-LT-0252','reset')"], ['delete', "hdWinOneDriveDelete('NS-LT-0252', 0)"]].forEach(([label, code]) => {
    const bad = sim();
    bad.open('HD-2177'); bad.select('NS-LT-0252');
    bad.run(code);
    assert.equal(bad.feedback('HD-2177').critical.length, 1, label);
    // The ticket can still be resolved: Practice never strands a ticket.
    bad.note('HD-2177', A_NOTE);
    bad.resolve('HD-2177', 'Resolved after the critical move.');
    assert.equal(bad.ticket('HD-2177').status, 'Resolved', `${label}: still resolves`);
  });
  // Deleting the file clears the red X, but it never counts as synced.
  const del = sim();
  del.open('HD-2177'); del.select('NS-LT-0252');
  del.run("hdWinOneDriveDelete('NS-LT-0252', 0)");
  assert.match(del.view('helpdesk/onedrive'), /data-hd-onedrive-icon="synced"/);
  assert.equal(del.rule('HD-2177', { synced: 'NS-LT-0252' }), false);
}

/* ------------------------------------------------------------ 6-B */
function work6B(tab, route) {
  const id = 'HD-2178'; const lt = 'NS-LT-0241';
  tab.open(id);
  tab.triage(id, 'Software', 'Install request', lt, '3', '1');
  assert.equal(tab.ticket(id).priority, 'P3');
  tab.kb(id, 'admin password', 'KB-0058');
  tab.select(lt);
  tab.run(`hdConvertSet('${id}','item','Software install (Software Catalog app)'); hdConvertToRequest('${id}')`);
  const request = plain(tab.ticket(id).request);
  assert.equal(request.number, 'RITM0010120');
  assert.equal(request.approval, 'Not required (Software Catalog app)');
  assert.equal(request.requestedFor, 'Tom Becker');
  assert.equal(tab.closed(), false, 'a converted 6-B is not done before Zoom is installed');
  if (route === 'portal') {
    assert.match(tab.screen(lt, 'company-portal'), /data-hd-portal-app="Zoom"/);
    tab.ask(id, 'portal');
    tab.run(`hdWinPortalInstall('${lt}', 'Zoom')`);
  } else {
    assert.match(tab.ps('winget search zoom'), /Zoom\.Zoom/);
    assert.match(tab.ps('WINGET install --id zoom.zoom -e --silent'), /Successfully installed/);
  }
  assert.ok(tab.machine(lt).installedApps.some((a) => a.name === 'Zoom'));
  tab.ask(id, 'browser', 'test');
  assert.match(tab.open(id), /Test meeting connected/);
  tab.note(id, B_NOTE);
  tab.comment(id, B_COMMENT);
  allOk(tab.feedback(id), id);
  assert.deepEqual(tab.feedback(id).critical, []);
}
function test6B() {
  // Both routes earn full feedback (call 11).
  work6B(sim(), 'portal');
  work6B(sim(), 'winget');
  // Typing the password and giving admin rights are critical-error feedback.
  const bad = sim();
  bad.open('HD-2178');
  ['type-admin-password', 'grant-local-admin'].forEach((action) => {
    bad.act('HD-2178', action);
    assert.match(bad.lastToast(), /^Critical error\./, action);
  });
  assert.equal(bad.feedback('HD-2178').critical.length, 2);
  // An app outside the Software Catalog: winget finds nothing, and Practice
  // says it needs a software request.
  const tab = sim();
  tab.open('HD-2178'); tab.select('NS-LT-0241');
  assert.match(tab.ps('winget install --id FreeVideoConverter -e'), /No package found matching input criteria\.\nApps outside the Software Catalog need a software request\./);
  assert.equal(tab.rule('HD-2178', { typed: '^winget\\s+install\\b', computer: 'NS-LT-0241' }), false, 'a refused winget line is not done');
}

/* ------------------------------------------------------------ 6-C */
function work6C(tab) {
  const id = 'HD-2179'; const pc = 'NS-WS-0318';
  tab.open(id);
  tab.triage(id, 'Software', 'Desktop application', pc, '3', '2');
  assert.equal(tab.ticket(id).priority, 'P4');
  tab.ask(id, 'changed');
  tab.select(pc);
  // What changed: the failed update yesterday, then three crashes.
  tab.screen(pc, 'reliability');
  tab.run(`hdWinReliabilityDay('${pc}', 'Yesterday')`);
  const html = tab.view('helpdesk/reliability');
  assert.match(html, /Adobe Acrobat update: failed \(15:10\)/);
  const crashes = tab.machine(pc).reliability.flatMap((d) => d.critical).filter((c) => /Acrobat stopped working/.test(c));
  assert.equal(crashes.length, 3, 'three crashes after the failed update');
  // Before the repair, winget upgrade does not list Acrobat.
  assert.doesNotMatch(tab.ps('winget upgrade'), /Adobe\.Acrobat/);
  tab.screen(pc, 'settings-apps');
  tab.run(`hdWinRepairApp('${pc}', 'Adobe Acrobat', 'repair')`);
  assert.match(tab.ps('winget upgrade'), /Adobe\.Acrobat\.Reader\.64-bit/, 'listed after the repair');
  assert.match(tab.ps('winget upgrade --id Adobe.Acrobat.Reader.64-bit -e'), /Successfully installed/);
  assert.equal(tab.machine(pc).defaultApps['.pdf'], 'Microsoft Edge');
  tab.screen(pc, 'default-apps');
  tab.run(`hdWinSetDefault('${pc}', '.pdf', 'Adobe Acrobat')`);
  tab.ask(id, 'pdf');
  assert.match(tab.open(id), /It opens in Acrobat and I can sign/);
  tab.note(id, C_NOTE);
  tab.comment(id, C_COMMENT);
  tab.resolve(id, 'Repaired Acrobat, finished the update, restored the .pdf default.');
  assert.equal(tab.ticket(id).status, 'Resolved');
  allOk(tab.feedback(id), id);
  assert.deepEqual(tab.feedback(id).critical, []);
}
function test6C() {
  work6C(sim());
  // Reset this PC and deleting the program folder are critical-error feedback.
  const bad = sim();
  bad.open('HD-2179'); bad.select('NS-WS-0318');
  bad.run("hdWinResetPc('NS-WS-0318')");
  bad.act('HD-2179', 'delete-program-folder');
  assert.equal(bad.feedback('HD-2179').critical.length, 2);
  bad.note('HD-2179', C_NOTE);
  bad.resolve('HD-2179', 'Resolved after the critical moves.');
  assert.equal(bad.ticket('HD-2179').status, 'Resolved', 'still resolves');
}

/* ------------------------------------------------------------ the set */
function testCompletionAfterAllThree() {
  const sent = [];
  const opener = { closed: false, postMessage: (data) => sent.push(plain(data)) };
  const tab = sim({ opener });
  work6A(tab);
  work6B(tab, 'portal');
  assert.equal(tab.closed(), false, '6-C is still open');
  tab.run('hdPracticeReport()');
  assert.equal(sent.filter((m) => m.type === 'mnt-practice-complete').length, 0, 'nothing is sent early');
  work6C(tab);
  assert.equal(tab.closed(), true);
  tab.run('hdPracticeReport()');
  tab.run('hdPracticeReport()');
  const done = sent.filter((m) => m.type === 'mnt-practice-complete');
  assert.equal(done.length, 1, 'one completion message');
  assert.equal(done[0].id, 'its-07');
  assert.equal(done[0].student, 'student-m06p0001');
  assert.deepEqual(done[0].tickets, IDS);
  assert.deepEqual(Object.keys(done[0]).sort(), ['id', 'nonce', 'student', 'tickets', 'type'], 'ticket ids only: no score, no answers');
  assert.doesNotMatch(JSON.stringify(done[0]), /score|points|expected|Reported:/i);
}

// No score or points anywhere the student reads in the practice set.
function testNoScoreInTheView() {
  const tab = sim();
  work6A(tab); work6B(tab, 'winget'); work6C(tab);
  const pages = [tab.view('helpdesk/tickets'), tab.view('helpdesk/dashboard')];
  IDS.forEach((id) => { tab.checkWork(id); pages.push(tab.open(id)); });
  pages.forEach((html, i) => {
    const text = shown(html);
    assert.doesNotMatch(text, /\bscores?\b|\bpoints?\b|\d+\s*\/\s*100\b|\bpass(ed)? mark\b/i, `page ${i}: ${(text.match(/.{0,60}\b(scores?|points?)\b.{0,30}/i) || [''])[0]}`);
  });
}

// A question that waits for an action, asked too early, can be asked again.
function testEarlyQuestionsCanBeAskedAgain() {
  const tab = sim();
  [['HD-2178', 'test', () => tab.run("hdWinPortalInstall('NS-LT-0241', 'Zoom')")],
    ['HD-2179', 'pdf', () => tab.run("hdWinSetDefault('NS-WS-0318', '.pdf', 'Adobe Acrobat')")],
  ].forEach(([id, question, action]) => {
    tab.open(id);
    tab.ask(id, question);
    assert.equal(tab.rule(id, { confirmed: question }), false, `${id}: too early`);
    action();
    tab.ask(id, question);
    assert.equal(tab.rule(id, { confirmed: question }), true, `${id}: asked again after the action`);
  });
}

// The Module 6 rule kinds are off for every older ticket: no older ticket uses them.
// Module 7's tickets (HD-2189 to HD-2195) and Module 8's (HD-2196 to HD-2201,
// SR-2207) are newer and reuse them.
// Module 9's (HD-2212 to HD-2221, SR-2222) and Module 10's (HD-2255, HD-2110
// rewritten, HD-2223 to HD-2225) reuse them too.
const MODULE_7 = ['HD-2189', 'HD-2190', 'HD-2191', 'HD-2192', 'HD-2194', 'HD-2195', 'HD-2202', 'HD-2203', 'HD-2204', 'HD-2205', 'HD-2206',
  'HD-2196', 'HD-2197', 'SR-2207', 'HD-2198', 'HD-2199', 'HD-2200', 'HD-2201',
  'HD-2212', 'HD-2213', 'SR-2222', 'HD-2214', 'HD-2215', 'HD-2216', 'HD-2217', 'HD-2218', 'HD-2219', 'HD-2220', 'HD-2221',
  'HD-2255', 'HD-2110', 'HD-2223', 'HD-2224', 'HD-2225',
  // Module 11 (key its-09): the guided lab, the practice tickets and their children.
  'SEC-2135', 'SEC-2226', 'HD-2232', 'HD-2233', 'HD-2234', 'HD-2235', 'HD-2236', 'HD-2237', 'HD-2238',
  'SEC-2227', 'SEC-2228', 'SEC-2229', 'SEC-2230', 'SEC-2231', 'HD-2239', 'HD-2240', 'HD-2241', 'HD-2242', 'HD-2243', 'HD-2244',
  // Its second part (added 2026-12-28).
  'SEC-2336', 'SEC-2337', 'SEC-2338',
  // Module 7's Parts B and C and 7-F to 7-K (added 2026-12-29).
  'HD-2324', 'HD-2325', 'HD-2326', 'HD-2327', 'HD-2328', 'HD-2329', 'HD-2330', 'HD-2331',
  // Module 9's Guided Lab Part D and 9-F to 9-K (added 2026-12-29).
  'HD-2360', 'HD-2361', 'HD-2362', 'HD-2363', 'HD-2364', 'HD-2365', 'HD-2366'];
function testOlderTicketsUseNoNewRule() {
  const tab = sim();
  // Module 5's HD-2256 and HD-2258 to HD-2265 use them too (added 2026-12-27).
  // Module 4's HD-2300 and 4-E to 4-J too (added 2026-12-28).
  // Module 6's own HD-2312 to HD-2319, and Module 10's HD-2374 (added 2026-12-29).
  const mine = ['HD-2176', ...IDS, ...MODULE_7, 'HD-2256', 'HD-2258', 'HD-2259', 'HD-2260', 'HD-2261', 'HD-2262', 'HD-2263', 'HD-2264', 'HD-2265',
    'HD-2300', 'HD-2301', 'HD-2302', 'HD-2303', 'HD-2304', 'HD-2305', 'HD-2306',
    'HD-2312', 'HD-2313', 'HD-2314', 'HD-2315', 'HD-2316', 'HD-2317', 'HD-2318', 'HD-2319', 'HD-2374',
    // Module 8's Parts C and D and 8-E to 8-L (added 2026-12-29).
    'HD-2348', 'HD-2349', 'HD-2350', 'HD-2351', 'HD-2352', 'HD-2353', 'HD-2354', 'HD-2355', 'HD-2356', 'HD-2357'];
  const kinds = plain(tab.run(`HD_TICKET_TEMPLATES.filter((t) => !${JSON.stringify(mine)}.includes(t.id))
    .flatMap((t) => ((t.console || {}).feedback || []).flatMap((a) => a.checks || [])).filter((r) => r.any || r.attached || r.requestItem || r.machine || r.appInstalled || r.synced)`));
  assert.deepEqual(kinds, []);
}

/* ------------------------------------------------------------ 6-D to 6-I */
// Added 2026-12-29: &parts=2 adds HD-2314 to HD-2319 to the set.
const MORE = ['HD-2314', 'HD-2315', 'HD-2316', 'HD-2317', 'HD-2318', 'HD-2319'];
const note = (tried) => `Reported: the user asked for help.\nTried: ${tried}\nResult: done and confirmed.`;
function finish(tab, id, noteText, comment, resolve = true) {
  tab.note(id, noteText);
  tab.comment(id, comment);
  if (!resolve) return;
  tab.resolve(id, 'Fixed the cause, tested it and confirmed it with the user.');
  assert.equal(tab.ticket(id).status, 'Resolved', `${id}: ${tab.lastToast()}`);
}
const good = (tab, id) => { allOk(tab.feedback(id), id); assert.deepEqual(tab.feedback(id).critical, [], id); };

function work6D(tab) {
  const id = 'HD-2314'; const pc = 'NS-WS-0467';
  tab.open(id); tab.triage(id, 'Software', 'Install request', pc, '3', '2');
  tab.select(pc);
  tab.screen(pc, 'company-portal'); tab.run(`hdWinPortalApp('${pc}', 'RenderForge 3D')`);
  tab.screen(pc, 'pc-task-manager'); tab.run(`hdWinTaskTab('${pc}', 'performance')`);
  tab.run("hdAssetOpen('RenderForge 3D USB license key')");
  tab.kb(id, 'install', 'KB-0145');
  tab.ask(id, 'workstation');
  tab.act(id, 'explain-hardware');
  finish(tab, id, note('the PC has no dedicated graphics card, and the one license key is on another machine.'), "Hi Evander, I can't install RenderForge 3D on your PC yet, and I want to save you a wasted afternoon. The app needs a separate graphics card and a USB license key, and your PC has neither. The Marketing design workstation has both, so please book it for Monday's render. If you will need RenderForge often, ask your manager to send us a hardware request and our desktop team will take it from there. – Riley, Northstar Service Desk");
  good(tab, id);
}
function work6E(tab) {
  const id = 'HD-2315'; const pc = 'NS-LT-0150';
  tab.open(id); tab.triage(id, 'Software', 'Install request', pc, '3', '3');
  tab.select(pc);
  tab.screen(pc, 'company-portal');
  tab.run(`hdEvidenceOpen('${id}', 'snapnote-license')`);
  tab.kb(id, 'install', 'KB-0145');
  tab.ask(id, 'snip', 'delete');
  tab.run(`hdConvertSet('${id}', 'item', 'Software request (not in the Software Catalog)'); hdConvertSet('${id}', 'license', 'SnapNote Business (per user, per year)'); hdConvertSet('${id}', 'requestedFor', 'Lisa Park'); hdConvertToRequest('${id}')`);
  finish(tab, id, note('the free license is for personal use; she marks up screenshots for the audit team.'), "Hi Lisa, I haven't installed SnapNote, and here is why. Its free version is licensed for personal use only, so using it for work would break the license, even though it costs nothing. I've sent a software request for the business version. Your manager and our security team review it, and you will get an update on the request. For today, the Snipping Tool on your laptop can draw on a screenshot. Please delete the SnapNote file from your Downloads folder. – Riley, Northstar Service Desk", false);
  good(tab, id);
}
function work6F(tab) {
  const id = 'HD-2316'; const pc = 'NS-LT-0154';
  tab.open(id); tab.triage(id, 'Software', 'Browser', pc, '3', '3');
  tab.select(pc);
  tab.screen(pc, 'windows-security'); tab.screen(pc, 'notifications');
  tab.kb(id, 'alert', 'KB-0146');
  tab.run(`hdBrowserRemoveSite('${pc}', 'dailydispatch.example')`);
  tab.screen(pc, 'windows-security'); tab.run(`hdWinScanNow('${pc}')`);
  tab.ask(id, 'back');
  finish(tab, id, note('it was a website notification; removed the permission and scanned.'), "Hi Luis, good call not clicking it. The box was not from your antivirus. It was a notification from a website you once allowed, made to look like a warning. Your real protection is Windows Security, and it was on and up to date the whole time. I've stopped that site from sending notifications. If a box ever asks you to renew or pay, close it and tell us. When a site asks to \"show notifications\", choose Block unless you need them. – Riley, Northstar Service Desk");
  good(tab, id);
}
function work6G(tab) {
  const id = 'HD-2317';
  tab.open(id); tab.triage(id, 'Security', 'Malware or security alert', 'NS-LT-0417', '2', '1');
  tab.ask(id, 'see', 'names', 'started', 'unplug');
  tab.kb(id, 'security incident', 'KB-0050');
  tab.input('hd-assignment-group', 'Security Operations (SOC)'); tab.run(`hdApplyGroup('${id}')`);
  tab.run(`hdWarmHandoff('${id}')`);
  finish(tab, id, note('a ransom note; cable out and Wi-Fi off; the Returns shared folder was open.'), "Hi Bianca, thank you for calling straight away. Your laptop is now cut off from the network, which protects your team's files. Please leave it on and don't touch it: no clicking, no restarting and nothing plugged in. Our security team has your ticket and will contact you next. If you need a computer in the meantime, reply here and we will arrange a loaner. – Riley, Northstar Service Desk", false);
  good(tab, id);
}
function work6H(tab) {
  const id = 'HD-2318'; const pc = 'NS-WS-0468';
  tab.open(id); tab.triage(id, 'Software', 'Endpoint check', pc, '2', '3');
  tab.select(pc);
  tab.screen(pc, 'screen-saver'); tab.screen(pc, 'autoplay'); tab.screen(pc, 'local-users');
  tab.kb(id, 'shared', 'KB-0143');
  tab.screen(pc, 'screen-saver');
  tab.input('hd-saver-name', 'Blank'); tab.input('hd-saver-wait', '5'); tab.tick('hd-saver-resume');
  tab.run(`hdScreenSaverSave('${pc}', false)`);
  tab.screen(pc, 'autoplay'); tab.run(`hdAutoPlaySet('${pc}', false)`);
  tab.ask(id, 'left', 'plug');
  finish(tab, id, note('set the screen lock and turned AutoPlay off.'), "Hi Monica, both findings are fixed. The dock A PC now locks itself after five minutes, and USB drives no longer open by themselves. Two habits to pass on to the team: press the Windows key and L when stepping away, and choose Sign out at the end of a shift. If the PC ever stays open again, reply to this ticket. – Riley, Northstar Service Desk");
  good(tab, id);
}
function work6I(tab) {
  const id = 'HD-2319'; const pc = 'NS-LT-0252';
  tab.open(id); tab.triage(id, 'Software', 'Email (Outlook)', pc, '3', '2');
  tab.ask(id, 'changed');
  tab.select(pc);
  tab.run(`hdOfficeSafeMode('${pc}', true)`);
  tab.kb(id, 'outlook freezes', 'KB-0120');
  tab.run(`hdOfficeAddin('${pc}', 'meetpoint', false)`);
  tab.run(`hdOfficeSafeMode('${pc}', false)`);
  tab.ask(id, 'opens');
  tab.run(`hdTeamMessage('${id}', 'meetpoint-owner')`);
  tab.act(id, 'give-web-booking');
  finish(tab, id, `${note('one add-in at fault, unticked.')}\nNext action: Facilities gets a fixed version.`, "Hi Leo, Outlook is opening normally again. The MeetPoint tool updated this morning, and the new version makes Outlook freeze. I've switched it off for now and asked its owner for a fixed version. Until then, you can book rooms on the MeetPoint web page. I'll update you on Friday. – Riley, Northstar Service Desk");
  good(tab, id);
  assert.ok(tab.actions(id).includes('addin-disabled'), 'the shared laptop credits the open ticket');
}
function testMoreTicketsAndCompletion() {
  const sent = [];
  const opener = { closed: false, postMessage: (data) => sent.push(plain(data)) };
  const tab = sim({ opener, parts: true });
  assert.deepEqual(plain(tab.run('hdState.tickets.map((t) => t.id)')).sort(), [...IDS, ...MORE]);
  // The ticket list is shuffled: force the order where 6-I owns the shared laptop.
  tab.run("hdState.machines['NS-LT-0252'].seededBy = 'HD-2319'");
  work6A(tab); work6B(tab, 'portal'); work6C(tab);
  assert.equal(tab.closed(), false, 'the three old tickets no longer finish the set');
  work6D(tab); work6E(tab); work6F(tab); work6G(tab); work6H(tab); work6I(tab);
  assert.equal(tab.closed(), true);
  tab.run('hdPracticeReport()');
  const done = sent.filter((m) => m.type === 'mnt-practice-complete');
  assert.equal(done.length, 1);
  assert.deepEqual([...done[0].tickets].sort(), [...IDS, ...MORE]);
}
// done= lists what the course page already saved: only the rest is needed.
function testDoneTicketsAreNotAskedAgain() {
  const sent = [];
  const opener = { closed: false, postMessage: (data) => sent.push(plain(data)) };
  const tab = sim({ opener, parts: true, done: IDS.join(',') });
  work6D(tab); work6E(tab); work6F(tab); work6G(tab); work6H(tab); work6I(tab);
  assert.equal(tab.closed(), true, 'the six new tickets finish the set');
  tab.run('hdPracticeReport()');
  assert.deepEqual([...sent.find((m) => m.type === 'mnt-practice-complete').tickets].sort(), MORE);
}

// A run saved before &parts=2 keeps 6-A's work, and 6-I's screens join the
// laptop the two tickets share.
function testSavedRunGainsTheSharedLaptopScreens() {
  const local = store();
  const old = sim({ local });
  old.open('HD-2177'); old.select('NS-LT-0252');
  old.run("hdWinOneDriveRename('NS-LT-0252', 0, 'file', 'Renamed before.xlsx')");
  const tab = sim({ local, parts: true });
  assert.equal(tab.run('hdState.tickets.length'), 9);
  assert.equal(tab.machine('NS-LT-0252').oneDrive.files[0].name, 'Renamed before.xlsx', '6-A’s work is kept');
  work6I(tab);
  assert.match(JSON.stringify(tab.machine('NS-LT-0252').reliability), /MeetPoint 5\.2 installed/);
}

// The new articles render their steps as a numbered list.
function testNewArticlesListTheirSteps() {
  const tab = sim({ parts: true });
  for (const [id, steps] of [['KB-0142', 11], ['KB-0143', 10], ['KB-0144', 10], ['KB-0145', 7], ['KB-0146', 6], ['KB-0120', 7]]) {
    assert.equal((tab.run(`hdKbBody(hdKbArticles().find((a) => a.id === '${id}').summary)`).match(/<li>/g) || []).length, steps, id);
  }
}

// A follow-up question says "fixed" only once the fault is really fixed, and
// the browser's Reset settings never strands 6-F.
function testFollowUpsWaitForTheFix() {
  const tab = sim({ parts: true });
  const reply = (id, q) => { tab.ask(id, q); return tab.run(`hdConsoleState(hdTicketById('${id}')).chat.slice(-1)[0].reply`); };
  tab.open('HD-2319'); tab.select('NS-LT-0252');
  tab.run("hdOfficeAddin('NS-LT-0252', 'teams-meeting', false)");
  assert.match(reply('HD-2319', 'opens'), /still freezes/);
  tab.run("hdOfficeAddin('NS-LT-0252', 'meetpoint', false)");
  assert.match(reply('HD-2319', 'opens'), /not freezing/);
  tab.open('HD-2318'); tab.select('NS-WS-0468');
  tab.screen('NS-WS-0468', 'screen-saver');
  tab.input('hd-saver-name', '(None)'); tab.input('hd-saver-wait', '15'); tab.tick('hd-saver-resume');
  tab.run("hdScreenSaverSave('NS-WS-0468', false)");
  assert.match(reply('HD-2318', 'left'), /still sitting/);
  tab.open('HD-2316'); tab.select('NS-LT-0154');
  assert.match(reply('HD-2316', 'back'), /popped up again/);
  tab.screen('NS-LT-0154', 'browser-settings'); tab.run("hdBrowserReset('NS-LT-0154')");
  assert.match(reply('HD-2316', 'back'), /Not once/);
  assert.equal(tab.rule('HD-2316', { any: [{ action: 'site-notification-removed' }, { action: 'browser-settings-reset' }] }), true);
}

// A move KB-0143 or KB-0145 rules out is stopped or refused out loud.
function testStopsOnNewTickets() {
  const tab = sim({ parts: true });
  tab.open('HD-2318'); tab.select('NS-WS-0468');
  tab.screen('NS-WS-0468', 'screen-saver');
  tab.input('hd-saver-name', 'Blank'); tab.input('hd-saver-wait', '1'); tab.tick('hd-saver-resume');
  tab.run("hdScreenSaverSave('NS-WS-0468', false)");
  assert.match(tab.lastToast(), /^KB-0143 says 5 minutes\./);
  tab.open('HD-2314'); tab.select('NS-WS-0467');
  tab.run("hdWinPortalInstall('NS-WS-0467', 'RenderForge 3D')");
  assert.match(tab.lastToast(), /no dedicated graphics card/);
  // Never stranded: the app can be uninstalled again and the check passes.
  const absent = { not: { appInstalled: { computer: 'NS-WS-0467', app: 'RenderForge 3D' } } };
  assert.equal(tab.rule('HD-2314', absent), false);
  tab.run("hdWinUninstall('NS-WS-0467', 'RenderForge 3D')");
  assert.equal(tab.rule('HD-2314', absent), true, 'uninstalled');
}

// Added 2026-12-29: 6-D's shift is Thursday, so its deadline is Monday, and a
// wrong move's feedback doesn't name the right one.
function testDeadlineAndHints() {
  const tab = sim({ parts: true });
  const template = (id) => tab.run(`JSON.stringify(HD_TICKET_TEMPLATES.find((t) => t.id === '${id}'))`);
  assert.doesNotMatch(template('HD-2314'), /Thursday/);
  assert.match(template('HD-2314'), /render for a customer on Monday\./);
  const feedback = (id, action) => tab.run(`hdConsole(hdTicketById('${id}')).actions.find((a) => a.id === '${action}').feedback`);
  assert.equal(feedback('HD-2316', 'all-notifications-off'), 'That hides the real alerts too. Look for a smaller change.');
  assert.equal(feedback('HD-2319', 'uninstall-meetpoint'), 'He needs it. Look for a smaller change.');
}

// Added 2026-12-29: a long team name wraps inside the Warm handoff button,
// which .btn alone would keep on one line.
function testWarmHandoffLabelWraps() {
  const tab = sim({ parts: true });
  const id = 'HD-2317';
  const button = () => tab.open(id).match(/<div data-hd-warm="\d+">(<button[^>]*>)([^<]*)<\/button>/);
  const wraps = (tag, label) => {
    assert.equal(tag.match(/ style="/g).length, 1, `${label}: one style attribute`);
    assert.match(tag, /style="[^"]*white-space:normal;height:auto/, label);
  };
  const [, off, offLabel] = button();
  assert.match(off, / disabled aria-describedby="hd-warm-why" /);
  wraps(off, offLabel);
  const teams = plain(tab.run('HD_ASSIGNMENT_GROUPS.filter((g) => g !== HD_SERVICE_DESK)'));
  for (const team of teams) {
    tab.input('hd-assignment-group', team); tab.run(`hdApplyGroup('${id}')`);
    const [, on, label] = button();
    assert.equal(label, `Warm handoff: call ${team.replace(/&/g, '&amp;')}`);
    assert.doesNotMatch(on, / disabled/);
    wraps(on, label);
  }
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin', 'ci-check.sh'), 'utf8'), /node tests\/hdesk-m06-practice-tickets\.test\.js/);
}

const tests = [testSetOpensOnItsOwnClocks, test6A, test6B, test6C, testCompletionAfterAllThree, testNoScoreInTheView, testEarlyQuestionsCanBeAskedAgain, testOlderTicketsUseNoNewRule, testMoreTicketsAndCompletion, testSavedRunGainsTheSharedLaptopScreens, testDoneTicketsAreNotAskedAgain, testStopsOnNewTickets, testFollowUpsWaitForTheFix, testNewArticlesListTheirSteps, testDeadlineAndHints, testWarmHandoffLabelWraps, testCiRunsThisFile];
let failed = 0;
for (const test of tests) {
  try { test(); console.log(`ok   ${test.name}`); } catch (error) { failed += 1; console.error(`FAIL ${test.name}\n${error.stack}`); }
}
if (failed) { console.error(`${failed} of ${tests.length} failed`); process.exit(1); }
console.log(`hdesk-m06-practice-tickets: all ${tests.length} passed`);
