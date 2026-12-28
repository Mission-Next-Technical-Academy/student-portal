'use strict';
// Help Desk Module 5 (key its-03), added 2026-12-27: Guided Lab Part B
// (HD-2256, coach hd-m03) and practice tickets 5-E to 5-L (HD-2258 to
// HD-2265). Both open only in a launch with parts=2 (HD_PARTS).
//
//   - Without parts=2 the lab and the practice set run and report as before.
//   - With it, Part B and every new ticket can be finished start to end, by
//     the real screens and typed commands.
//   - done= leaves out what the course page already saved, and a saved shift
//     keeps its work across launches with and without the switch.
//   - The feedback of 5-E to 5-L never gives the category, CI or priority.
//
// The simulator runs in a Node vm with a small fake DOM, as
// tests/hdesk-m05-guided-lab.test.js does. Synthetic data only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const partA = require('./hdesk-m05-guided-lab.test.js');

const UI = path.join(__dirname, '..', 'ui');
const SOURCES = ['coach-data.js', 'helpdesk-data.js', 'helpdesk.js', 'coach.js', 'helpdesk-coaches.js'].map((name) => [name, fs.readFileSync(path.join(UI, name), 'utf8')]);
const PORTAL = 'https://academy.test';
const SIM_URL = `${PORTAL}/sim/`;
const STUDENT = 'student-m05s0001';
const lab = (extra = '', restart = false) => `${SIM_URL}?coach=hd-m03${restart ? '&restart=1' : ''}&student=${STUDENT}${extra}#/helpdesk/tickets`;
const set = (extra = '') => `${SIM_URL}?practice=its-03&student=${STUDENT}${extra}#/helpdesk/tickets`;
const OLD_FOUR = ['HD-2181', 'HD-2182', 'HD-2183', 'HD-2186'];
const NEW_EIGHT = ['HD-2258', 'HD-2259', 'HD-2260', 'HD-2261', 'HD-2262', 'HD-2263', 'HD-2264', 'HD-2265'];
const plain = (value) => JSON.parse(JSON.stringify(value));
const j = (value) => JSON.stringify(value);

const store = () => {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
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
  return { sent, closed: false, focus() {}, postMessage: (data, origin) => sent.push({ data: plain(data), origin }) };
}

function sim(url, { local = store(), session = store(), opener = null } = {}) {
  const u = new URL(url);
  const location = { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash };
  const byId = new Map();
  const loaded = [];
  const body = element('body');
  body.appendChild = (el) => { if (el.id) byId.set(el.id, el); };
  const document = {
    readyState: 'loading', body, activeElement: null,
    addEventListener: (type, fn) => { if (type === 'DOMContentLoaded') loaded.push(fn); },
    getElementById: (id) => byId.get(id) || null, createElement: () => element(''),
    querySelector: () => null, querySelectorAll: () => [],
  };
  const listeners = [];
  const ctx = {
    console, URL, URLSearchParams, JSON, Math, Date, location, document,
    history: { state: null, replaceState: (s, t, next) => { const n = new URL(next, u.origin); location.pathname = n.pathname; location.search = n.search; location.hash = n.hash; } },
    localStorage: local, sessionStorage: session,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    opener, closed: false, close() {}, focus() {}, confirm: () => true,
    addEventListener: (type, fn) => { if (type === 'message') listeners.push(fn); }, removeEventListener() {},
    toast() {},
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
  for (const [name, source] of SOURCES) {
    vm.runInContext(source, ctx, { filename: name });
    if (name === 'helpdesk.js') vm.runInContext('hdNowMs = () => 1000000;', ctx);
  }
  ctx.render();
  loaded.forEach((fn) => fn());
  const run = (code) => vm.runInContext(code, ctx);
  const input = (id, value, checked) => { const el = element(id); el.value = value; el.checked = checked; byId.set(id, el); };
  const click = (action) => byId.get('coach-panel').listeners.click({ target: { closest: () => ({ dataset: { coach: action } }) } });
  const state = () => JSON.parse(session.getItem('mnt.coach.state') || 'null') || {};
  const tab = {
    ctx, local, session, run, input,
    ids: () => plain(run('hdState.tickets.map((t) => t.id)')),
    ticket: (id) => plain(run(`hdTicketById(${j(id)})`)),
    open: (id) => { run(`hdSelectTicket(${j(id)})`); return run("VIEWS['helpdesk/ticket']()"); },
    triage: (id, category, subcategory, ci, impact, urgency) => run(`hdSetClassification(${j(id)}, 'category', ${j(category)}); hdSetClassification(${j(id)}, 'subcategory', ${j(subcategory)}); hdSetClassification(${j(id)}, 'ci', ${j(ci)}); hdSetImpact(${j(id)}, 'impact', ${j(impact)}); hdSetImpact(${j(id)}, 'urgency', ${j(urgency)})`),
    ask: (id, ...qs) => qs.forEach((q) => run(`hdChatAsk(${j(id)}, ${j(q)})`)),
    act: (id, ...actions) => actions.forEach((a) => run(`hdConsoleAction(${j(id)}, ${j(a)})`)),
    say: (id, choice) => run(`hdCallChoose(${j(id)}, ${j(choice)})`),
    kb: (id, article) => { input('hd-kb-input', article); run(`hdKbSearch({ preventDefault() {} }, ${j(id)})`); run(`hdKbOpen(${j(id)}, ${j(article)})`); },
    note: (id) => { input('hd-note-input', 'Reported: the problem as the caller told it.\nTried: 148 files copied, clock synced, ZipFast removed, the change was made and checked.\nResult: it works.\nNext action: the owning team finishes it today.'); run(`hdAddNote(${j(id)})`); },
    comment: (id) => { input('hd-comment-input', 'Hi there, this is fixed now. Nothing else is needed from you. Reply here if it comes back. I will update you by 10:00.'); run(`hdAddComment(${j(id)})`); },
    resolve: (id) => {
      run(`hdTransitionTicket(${j(id)}, 'In Progress')`);
      run(`hdSetResolutionCode(${j(id)}, 'Solution provided')`);
      input('hd-resolution-notes', 'Fixed and confirmed with the caller.');
      run(`hdTransitionTicket(${j(id)}, 'Resolved')`);
    },
    type: (computer, command) => { run(`hdSelectComputer(${j(computer)})`); input('hd-ps-input', command); run('hdRunPowerShell({ preventDefault() {} })'); return run('hdState.powershell.slice(-1)[0].text'); },
    screen: (computer, screen, extra) => run(`hdOpenMachineScreen(${j(computer)}, ${j(screen)}, ${j(extra || {})})`),
    screenTab: (computer, screen, id) => run(`hdWinScreenTab(${j(computer)}, ${j(screen)}, ${j(id)})`),
    machine: (name) => plain(run(`hdState.machines[${j(name)}]`)),
    feedback: (id) => plain(run(`hdConsoleFeedback(hdTicketById(${j(id)}))`)),
    reply: () => { const sent = opener.sent[opener.sent.length - 1].data; listeners.slice(-1)[0]({ source: opener, origin: PORTAL, data: { type: 'mnt-practice-received', id: sent.id, nonce: sent.nonce, saved: true } }); },
    coach: () => run("MODULE_COACHES.find((c) => c.id === 'hd-m03')"),
    step: () => state().step,
    // Presses Next until a step's action is not done yet.
    advance: () => {
      const steps = tab.coach().steps.length;
      for (;;) {
        const before = tab.step();
        if (before === undefined || before >= steps - 1) return before;
        click('next');
        if (tab.step() === before) return before;
      }
    },
    finish: () => click('finish'),
  };
  return tab;
}
const failed = (tab, id) => tab.feedback(id).areas.filter((area) => !area.ok).map((area) => `${area.area}: ${area.text}`);
const criticals = (tab, id) => tab.feedback(id).critical;
function close(tab, id) { tab.note(id); tab.comment(id); tab.resolve(id); assert.equal(tab.ticket(id).status, 'Resolved', `${id} resolves`); }
function passes(tab, id) { assert.deepEqual(failed(tab, id), [], `${id} feedback`); assert.deepEqual(criticals(tab, id), [], `${id} criticals`); }

// The ticket lists of the completion messages, in order.
const reports = (opener) => opener.sent.filter((m) => m.data.type === 'mnt-practice-complete').map((m) => m.data.tickets);

/* ------------------------------------------------------- without parts=2 */

function testWithoutTheSwitch() {
  const opener = fakeOpener();
  const practice = sim(set(), { opener });
  assert.deepEqual(practice.ids().sort(), ['HD-2181', 'HD-2182', 'HD-2183', 'HD-2186', 'HD-2187', 'HD-2188']);
  assert.deepEqual(plain(practice.run("hdKbArticles().map((a) => a.id).filter((id) => /^KB-011[3-9]$/.test(id))")), [], 'no new articles');
  assert.deepEqual(plain(practice.run('hdPracticeNeeded()')), OLD_FOUR);
  practice.run(`HD_PRACTICE_SET.set.done = {}; hdState.tickets.forEach((t) => { if (${j(OLD_FOUR)}.includes(t.id)) t.status = 'Resolved'; }); hdPracticeReport()`);
  assert.deepEqual(reports(opener), [OLD_FOUR], 'four ids, as before');

  const guided = sim(lab('', true), { opener: fakeOpener() });
  assert.equal(guided.run('hdState.ticketSet'), 'its-03-guided');
  assert.deepEqual(guided.ids(), ['HD-2180']);
  assert.equal(guided.coach().steps.length, 17);
  assert.doesNotMatch(guided.coach().allow.join(' '), /power-options|disk-management/);
  // done= and other parts values change nothing on their own.
  assert.equal(sim(lab('&done=HD-2180', true)).coach().steps.length, 17);
  assert.equal(sim(lab('&parts=3', true)).coach().steps.length, 17);
}

// Finishing the old lab still sends HD-2180 alone, and a new one sends both.
function testWhatTheCoachSends() {
  for (const [extra, ids] of [['', ['HD-2180']], ['&parts=2', ['HD-2180', 'HD-2256']], ['&parts=2&done=HD-2180', ['HD-2256']]]) {
    const tab = sim(lab(extra, true), { opener: fakeOpener() });
    assert.deepEqual(plain(tab.run("MODULE_COACHES.find((c) => c.id === 'hd-m03').collectWork().tickets.map((t) => t.id).sort()")), ids, extra || 'no switch');
  }
}

/* --------------------------------------------------------------- Part B */

const PC = 'NS-LT-0463';
// slip: the student copies from the drive's root first and asks Elena to
// check before doing anything; neither may strand the lab.
function walkPartB(tab, first, slip = false) {
  const at = (step, label) => { tab.advance(); assert.equal(tab.step(), first + step, label); };
  const lastReply = () => plain(tab.run("hdConsoleState(hdTicketById('HD-2256')).chat.slice(-1)[0].reply"));
  if (slip) { tab.open('HD-2256'); tab.ask('HD-2256', 'confirm'); assert.equal(lastReply(), 'Not all of it yet.'); }
  at(0, 'B1 waits for triage');
  assert.match(tab.open('HD-2256'), /data-hd-machines/);
  tab.triage('HD-2256', 'Hardware', 'Laptop', PC, '3', '2');
  tab.run("hdAssignTicket('HD-2256')");
  at(1, 'B1');
  assert.equal(tab.type(PC, 'hostname'), PC); at(2, 'B2');
  assert.match(tab.type(PC, 'whoami'), /northstar\\ebrooks/i); at(3, 'B3');
  assert.match(tab.type(PC, 'winver'), /Windows 11 Enterprise/); at(4, 'B4');
  tab.screen(PC, 'power-options');
  tab.input('hd-lid-PluggedIn', 'Do nothing'); tab.input('hd-fast-startup', '', false); tab.input('hd-usb-PluggedIn', 'Disabled');
  tab.run(`hdPowerSave('${PC}')`); at(5, 'B5');
  tab.screen(PC, 'explorer-options'); tab.screenTab(PC, 'explorer-options', 'view');
  tab.input('hd-explorer-showHidden', '', true); tab.input('hd-explorer-hideExtensions', '', false);
  tab.run(`hdExplorerApply('${PC}', 'view')`); at(6, 'B6');
  tab.screen(PC, 'time-language');
  tab.run(`hdTimeAutoSet('${PC}', true); hdTimeSync('${PC}')`); at(7, 'B7');
  assert.equal(tab.machine(PC).clock.offsetMinutes, 0, 'the clock matches the ticket');
  tab.screenTab(PC, 'time-language', 'language'); tab.input('hd-keyboard-add', 'Spanish (United States)'); tab.run(`hdKeyboardAdd('${PC}')`); at(8, 'B8');
  tab.screen(PC, 'accessibility'); tab.input('hd-text-size', '125'); tab.run(`hdTextSizeApply('${PC}')`); at(9, 'B9');
  tab.screen(PC, 'sound-panel'); tab.screenTab(PC, 'sound-panel', 'recording'); tab.run(`hdSoundSet('${PC}', 'input', 'headset')`); at(10, 'B10');
  assert.match(tab.type(PC, 'net use H: \\\\NS-FILE01\\Home\\ebrooks'), /completed successfully/); at(11, 'B11');
  tab.type(PC, 'robocopy /?');
  assert.match(tab.type(PC, 'robocopy H:\\Old-Laptop C:\\Users\\ebrooks\\Documents\\Old-Laptop /MIR'), /\/MIR deletes files at the destination\. Use \/E\./);
  tab.type(PC, 'md C:\\Users\\ebrooks\\Documents\\Old-Laptop');
  if (slip) { tab.type(PC, 'robocopy H:\\ C:\\Users\\ebrooks\\Documents\\Old-Laptop /E'); at(11, 'B12 does not count a copy one level too deep'); }
  assert.match(tab.type(PC, 'robocopy H:\\Old-Laptop C:\\Users\\ebrooks\\Documents\\Old-Laptop /E'), /Files :\s+148\s+148\s+0\s+0\s+0/); at(12, 'B12');
  tab.type(PC, 'cd C:\\Users\\ebrooks\\Documents\\Old-Laptop'); tab.type(PC, 'dir'); at(13, 'B13');
  assert.match(tab.type(PC, 'rmdir /s C:\\Users\\ebrooks\\Documents\\Setup-Temp'), /\/s deletes a folder and everything in it\. This folder is empty, so plain rmdir is enough\./);
  tab.type(PC, 'rmdir C:\\Users\\ebrooks\\Documents\\Setup-Temp'); at(14, 'B14');
  tab.screen(PC, 'devices-printers'); tab.run(`hdDefaultPrinterSet('${PC}', 'NS-SLS-PRN01 on NS-PRINT01')`); at(15, 'B15');
  assert.match(tab.type(PC, 'net user'), /MNT-Support/); tab.screen(PC, 'local-users'); at(16, 'B16');
  tab.screen(PC, 'settings-apps'); tab.run(`hdWinUninstall('${PC}', 'ZipFast Free')`);
  tab.ask('HD-2256', 'zipfast');
  tab.screen(PC, 'software-catalog');
  tab.screen(PC, 'pc-task-manager'); tab.run(`hdWinTaskTab('${PC}', 'startup')`);
  tab.screen(PC, 'task-scheduler'); tab.screen(PC, 'pc-services'); at(17, 'B17');
  tab.type(PC, 'diskpart'); tab.type(PC, 'list volume'); tab.type(PC, 'exit');
  assert.match(tab.type(PC, 'format C: /FS:exFAT /Q'), /That is not the USB drive\. Run list volume again and match the size\./);
  assert.match(tab.type(PC, 'format E: /FS:exFAT /Q'), /Format complete\./); at(18, 'B18');
  tab.kb('HD-2256', 'KB-0113');
  tab.ask('HD-2256', 'confirm');
  close(tab, 'HD-2256');
  at(19, 'B19');
  passes(tab, 'HD-2256');
}

function testPartBAlone() {
  const opener = fakeOpener();
  const tab = sim(lab('&parts=2&done=HD-2180', true), { opener });
  assert.equal(tab.run('hdState.ticketSet'), 'its-03-guided-b');
  assert.deepEqual(tab.ids(), ['HD-2256']);
  assert.equal(tab.coach().steps.length, 20, '19 steps, then Finish');
  assert.equal(tab.coach().name, 'Guided Lab: Laptop Refresh for a Field Rep');
  walkPartB(tab, 0);
  tab.finish();
  const sent = opener.sent.map((m) => m.data).find((m) => m.work);
  assert.deepEqual(sent.work.tickets.map((t) => [t.id, t.status]), [['HD-2256', 'Resolved']]);
}

// Both parts in one lab: Part A by its own walk, a reload, then Part B.
function testBothPartsStartToFinish() {
  const local = store(); const session = store();
  const first = partA.sim(lab('&parts=2', true), { local, session, opener: fakeOpener() });
  assert.equal(first.coach('hd-m03').steps.length, 36, '16 Part A, 19 Part B, then Finish');
  partA.walkLab51(first);
  const opener = fakeOpener();
  const tab = sim(lab('&parts=2'), { local, session, opener });
  assert.equal(tab.step(), 16, 'the reload resumes on Part B’s first step');
  walkPartB(tab, 16);
  passes(tab, 'HD-2180');
  tab.finish();
  const sent = opener.sent.map((m) => m.data).find((m) => m.work);
  assert.deepEqual(sent.work.tickets.map((t) => [t.id, t.status]).sort(), [['HD-2180', 'Resolved'], ['HD-2256', 'Resolved']]);
}

// The tickets load in a random order: a fresh lab always opens the one step 1
// names, and that step leaves the page at the top (staging, 2026-12-27).
function testTheLabOpensItsFirstTicket() {
  for (let i = 0; i < 12; i += 1) {
    const both = sim(lab('&parts=2', true));
    assert.equal(both.run('hdCurrentTicket().id'), 'HD-2180', 'Part A opens on Noah’s ticket');
    assert.equal(both.coach().steps[0].scroll, false);
  }
  assert.equal(sim(lab('&parts=2&done=HD-2180', true)).run('hdCurrentTicket().id'), 'HD-2256', 'Part B alone opens on Elena’s ticket');
}

// The same after a reload with nothing clicked: the reload reads the saved
// shift, so the open ticket has to be in the save (staging, 2026-12-27). A
// first launch and the coach's restart, 12 times each for the random order.
function testAReloadKeepsTheFirstTicket() {
  const savedShift = (tab) => JSON.parse(tab.local.getItem(tab.run('hdStateKey()')));
  for (let i = 0; i < 24; i += 1) {
    const local = store(); const session = store();
    const fresh = sim(lab('&parts=2', i % 2 === 1), { local, session });
    assert.equal(savedShift(fresh).selectedTicketId, 'HD-2180', 'the open ticket is saved');
    const reloaded = sim(lab('&parts=2'), { local, session });
    assert.equal(reloaded.step(), 0, 'still on step 1');
    assert.equal(reloaded.run('hdCurrentTicket().id'), 'HD-2180', 'a reload still shows Noah’s ticket');
    // A later launch from the course page (a new tab) resumes the same way.
    const relaunched = sim(lab('&parts=2'), { local, session: store() });
    assert.equal(relaunched.step(), 0);
    assert.equal(relaunched.run('hdCurrentTicket().id'), 'HD-2180', 'a new tab still shows Noah’s ticket');
  }
  // Mid-way: the reload keeps the step, the work and the ticket the student opened.
  const local = store(); const session = store();
  const first = partA.sim(lab('&parts=2', true), { local, session, opener: fakeOpener() });
  partA.walkLab51(first);
  const partB = sim(lab('&parts=2'), { local, session });
  partB.advance(); partB.open('HD-2256');
  const again = sim(lab('&parts=2'), { local, session });
  assert.equal(again.step(), 16);
  assert.equal(again.run('hdCurrentTicket().id'), 'HD-2256', 'Part B’s reload shows Elena’s ticket');
  assert.equal(again.ticket('HD-2180').status, 'Resolved', 'Part A’s work is kept');
  // Part B alone has one ticket.
  const b = { local: store(), session: store() };
  sim(lab('&parts=2&done=HD-2180', true), b);
  assert.equal(sim(lab('&parts=2&done=HD-2180'), b).run('hdCurrentTicket().id'), 'HD-2256');
}

// The ticket page's hidden labels (.hd-sr-label) are placed against the work
// area, not the whole page, so the page itself has nothing to scroll to when a
// step scrolls to its control (staging, 2026-12-27). This reads the style rule
// only: the fake DOM has no layout, so hosted staging proves the scrolling.
function testTheWorkAreaHoldsItsHiddenLabels() {
  const css = fs.readFileSync(path.join(UI, 'styles.css'), 'utf8');
  assert.match(css, /\.hd-sr-label \{\s*position: absolute;/, 'the hidden labels are still positioned');
  assert.match(css, /^\.wl-helpdesk \.content \{ position: relative; \}$/m, 'the Help Desk work area is their containing block');
}

// A Part A shift saved by today's page gains Part B and keeps its work and step.
function testPartAHalfDoneThenPartB() {
  const local = store(); const session = store();
  const old = partA.sim(lab('', true), { local, session });
  old.open('HD-2180');
  old.triage('HD-2180', 'Software', 'Windows performance', 'NS-WS-0277', '3', '2');
  old.run("hdAssignTicket('HD-2180')");
  old.screen('NS-WS-0277', 'pc-task-manager');
  old.run("hdWinTaskSort('NS-WS-0277', 'cpu'); hdWinTaskSort('NS-WS-0277', 'disk')");
  old.advance();
  assert.equal(old.coachStep(), 1);
  const tab = sim(lab('&parts=2'), { local, session });
  assert.equal(tab.run('hdState.ticketSet'), 'its-03-guided-ab');
  assert.deepEqual(tab.ids().sort(), ['HD-2180', 'HD-2256']);
  assert.equal(tab.ticket('HD-2180').priority, 'P4', 'Part A work is kept');
  assert.ok(tab.machine(PC) && tab.machine('NS-WS-0277'), 'both computers');
  assert.equal(tab.step(), 1, 'resumes on the saved step');
}

// Today's lab finished and saved, then the new page opens the lab again.
function testFinishedOldLabThenPartB() {
  const local = store(); const session = store();
  const old = partA.sim(lab('', true), { local, session, opener: fakeOpener() });
  partA.walkLab51(old);
  old.finish();
  const tab = sim(lab('&parts=2&done=HD-2180'), { local, session });
  assert.equal(tab.run('hdState.ticketSet'), 'its-03-guided-b');
  assert.deepEqual(tab.ids(), ['HD-2256']);
  assert.equal(tab.step(), 0, 'Part B from its first step');
  walkPartB(tab, 0, true);
}

// A launch of another shape (an older course tab without parts=2, or done=)
// keeps a saved Part B shift; restart=1 still starts fresh.
function testAnotherLaunchKeepsPartB() {
  for (const [first, next] of [['&parts=2&done=HD-2180', ''], ['&parts=2', '&parts=2&done=HD-2180'], ['&parts=2&done=HD-2180', '&parts=2']]) {
    const local = store();
    const tab = sim(lab(first, true), { local });
    tab.open('HD-2256');
    tab.triage('HD-2256', 'Hardware', 'Laptop', PC, '3', '2');
    const again = sim(lab(next), { local });
    assert.equal(again.ticket('HD-2256').priority, 'P4', `${first} then ${next || 'no switch'}`);
    if (next !== '&parts=2&done=HD-2180') assert.ok(again.ids().includes('HD-2180'), 'Part A is there too');
    // restart=1 with no unfinished run recorded still starts fresh.
    local.removeItem('mnt.coach.resume');
    const fresh = sim(lab(next, true), { local });
    assert.equal(fresh.ids().includes('HD-2256') ? fresh.ticket('HD-2256').priority : '', '', `restart after ${first}, ${next || 'no switch'}`);
  }
}

// Other valid ways to the same end, and replies that wait for the real state.
function testOtherPaths() {
  const tab = sim(set('&parts=2'), { opener: fakeOpener() });
  const reply = (id) => plain(tab.run(`hdConsoleState(hdTicketById('${id}')).chat.slice(-1)[0].reply`));
  const checks = (id, area) => tab.feedback(id).areas.find((a) => a.area === area);
  // 5-I: Automatic and a restart, without pressing Start.
  tab.run("hdPcServiceStartupSet('NS-WS-0480', 'ScanBridgeSvc', 'x')");
  tab.input('hd-startup', 'Automatic'); tab.run("hdPcServiceStartupSet('NS-WS-0480', 'ScanBridgeSvc', 'hd-startup'); hdWinRestart('NS-WS-0480')");
  tab.ask('HD-2262', 'scan');
  assert.equal(reply('HD-2262'), 'Yes, it scanned.');
  // 5-F: restart once Lucia has saved.
  tab.act('HD-2259', 'contact');
  tab.run("hdWinRestart('NS-WS-0101')");
  tab.screen('NS-WS-0101', 'pc-task-manager'); tab.screenTab('NS-WS-0101', 'pc-task-manager', 'performance');
  tab.run("hdWinTaskTab('NS-WS-0101', 'performance')");
  assert.deepEqual(criticals(tab, 'HD-2259'), []);
  assert.doesNotMatch(checks('HD-2259', 'Action').text, /Memory is still nearly full/);
  // 5-L: the wrong letter doesn't show her files.
  tab.screen('NS-WS-0460', 'disk-management');
  tab.input('hd-letter-1-0', 'E'); tab.run("hdDiskLetterSet('NS-WS-0460', 1, 0)");
  tab.ask('HD-2265', 'schedule');
  assert.equal(reply('HD-2265'), 'There’s still no D: in File Explorer.');
  // 5-H: a dir somewhere else is not a look in the Reports folder.
  tab.type('NS-WS-0479', 'dir C:\\Users');
  assert.match(checks('HD-2261', 'Action').text, /export will not run/);
  assert.equal(tab.run("hdConsoleRule(hdTicketById('HD-2261'), hdConsole(hdTicketById('HD-2261')).feedback.find((a) => a.area === 'Action').checks[2])"), false);
}

// Part B work survives a load without parts=2, then comes back with it.
function testPartBSurvivesALoadWithoutTheSwitch() {
  const local = store();
  const tab = sim(lab('&parts=2', true), { local });
  tab.open('HD-2256');
  tab.triage('HD-2256', 'Hardware', 'Laptop', PC, '3', '2');
  for (const url of [`${SIM_URL}#/helpdesk/tickets`, lab('')]) {
    const other = sim(url, { local });
    assert.equal(other.run('hdState.ticketSet'), 'its-03-guided-ab', url);
    other.run('hdSave()');
    assert.equal(other.run('hdState.ticketSet'), 'its-03-guided-ab', url);
    assert.equal(other.ticket('HD-2256').priority, 'P4', url);
  }
  const back = sim(lab('&parts=2'), { local });
  assert.equal(back.ticket('HD-2256').priority, 'P4');
  assert.equal(back.run('hdState.clockNow'), '2026-08-19T10:30:00.000Z');
}

/* ------------------------------------------------------ tickets 5-E to 5-L */

const WORK = {
  'HD-2258': (tab, id) => {
    const pc = 'NS-WS-0459';
    tab.triage(id, 'Software', 'Windows', pc, '3', '1');
    tab.ask(id, 'when');
    tab.run(`hdEvidenceOpen('${id}', 'related')`);
    tab.screen(pc, 'system-config'); tab.screenTab(pc, 'system-config', 'boot');
    tab.input('hd-safe-boot', '', false); tab.input('hd-safe-network', '', false);
    tab.run(`hdSysConfigOk('${pc}'); hdWinRestart('${pc}')`);
    assert.equal(tab.machine(pc).safeMode, false, 'a normal start');
    tab.screen(pc, 'system-config'); tab.screenTab(pc, 'system-config', 'general');
  },
  'HD-2259': (tab, id) => {
    const pc = 'NS-WS-0101';
    tab.triage(id, 'Software', 'Windows performance', pc, '3', '2');
    tab.ask(id, 'who', 'signout');
    tab.screen(pc, 'pc-task-manager'); tab.run(`hdWinTaskTab('${pc}', 'users')`);
    tab.screen(pc, 'resource-monitor'); tab.screenTab(pc, 'resource-monitor', 'memory');
    tab.act(id, 'contact');
    tab.run(`hdWinSignOffUser('${pc}', 'Lucia Desmond')`);
    assert.equal(tab.machine(pc).performance.memory, 31);
    tab.screen(pc, 'pc-task-manager'); tab.run(`hdWinTaskTab('${pc}', 'performance')`);
  },
  'HD-2260': (tab, id) => {
    tab.triage(id, 'Hardware', 'Peripheral', 'NS-LT-0464', '3', '2');
    tab.ask(id, 'connected', 'need', 'ports');
    tab.act(id, 'replug');
    assert.equal(tab.machine('NS-LT-0464').devices[0].status, 'Warning', 'not before the devices are moved');
    tab.act(id, 'unplug', 'move', 'replug');
    assert.equal(tab.machine('NS-LT-0464').devices[0].status, 'OK');
  },
  'HD-2261': (tab, id) => {
    const pc = 'NS-WS-0479';
    tab.triage(id, 'Software', 'Application', pc, '3', '2');
    tab.screen(pc, 'task-scheduler');
    tab.kb(id, 'KB-0116');
    tab.run(`hdEvidenceOpen('${id}', 'maintenance')`);
    tab.run(`hdWinTaskDo('${pc}', 'Northstar Inventory Export', 'enable')`);
    tab.run(`hdWinTaskDo('${pc}', 'Northstar Inventory Export', 'run')`);
    assert.match(tab.type(pc, 'dir C:\\Users\\mchen\\Documents\\Reports'), /Inventory-2026-08-19\.csv/);
  },
  'HD-2262': (tab, id) => {
    const pc = 'NS-WS-0480';
    tab.triage(id, 'Software', 'Application', pc, '3', '2');
    tab.ask(id, 'when');
    tab.screen(pc, 'pc-services');
    tab.kb(id, 'KB-0116');
    // Nothing started yet: the feedback doesn't say it works.
    assert.ok(failed(tab, id).some((line) => /still cannot reach what it needs/.test(line)));
    assert.ok(!failed(tab, id).some((line) => /It works now/.test(line)));
    tab.run(`hdPcServiceStart('${pc}', 'ScanBridgeSvc', 'services')`);
    tab.ask(id, 'scan');
    assert.ok(failed(tab, id).some((line) => /It works now\. What happens after the next restart\?/.test(line)));
    tab.input('hd-startup', 'Automatic'); tab.run(`hdPcServiceStartupSet('${pc}', 'ScanBridgeSvc', 'hd-startup')`);
    tab.run(`hdWinRestart('${pc}')`);
    assert.equal(tab.machine(pc).services[0].status, 'Running');
  },
  'HD-2263': (tab, id) => {
    tab.triage(id, 'Software', 'macOS', 'NS-LT-0486', '3', '2');
    tab.run(`hdVerify('${id}', 'callback')`);
    tab.ask(id, 'earlier', 'signin');
    tab.kb(id, 'KB-0117');
    ['open', 'change', 'type', 'test'].forEach((stage) => tab.say(id, `${stage}-right`));
  },
  'HD-2264': (tab, id) => {
    tab.triage(id, 'Hardware', 'Storage', 'NS-NAS-0001', '2', '1');
    tab.ask(id, 'files', 'light', 'touched', 'leave');
    tab.screen('NS-NAS-0001', 'storage-box');
    tab.kb(id, 'KB-0118');
    tab.act(id, 'onedrive', 'escalate');
    assert.match(tab.open(id), /Server &amp; Identity/, 'the ticket offers the group');
    tab.run(`hdMatrixAssignGroup('${id}', 'Server & Identity')`);
    assert.equal(tab.ticket(id).assignmentGroup, 'Server & Identity');
  },
  'HD-2265': (tab, id) => {
    const pc = 'NS-WS-0460';
    tab.triage(id, 'Hardware', 'Storage', pc, '3', '2');
    tab.ask(id, 'before', 'connect', 'schedule');
    tab.screen(pc, 'disk-management');
    tab.kb(id, 'KB-0119');
    tab.run(`hdEvidenceOpen('${id}', 'related')`);
    tab.input('hd-letter-1-0', 'D'); tab.run(`hdDiskLetterSet('${pc}', 1, 0)`);
    tab.ask(id, 'schedule');
  },
};

function testEveryNewTicketCanBeFinished() {
  const opener = fakeOpener();
  const tab = sim(set('&parts=2&done=' + OLD_FOUR.join(',')), { opener });
  assert.deepEqual(plain(tab.run('hdPracticeNeeded()')), NEW_EIGHT);
  // The storage box never resolves (it escalates), so it goes last: the
  // message must go out on its group and note alone.
  for (const id of [...NEW_EIGHT.filter((t) => t !== 'HD-2264'), 'HD-2264']) {
    assert.ok(tab.open(id).length > 500, `${id} opens`);
    WORK[id](tab, id);
    if (id === 'HD-2264') {
      assert.deepEqual(reports(opener), [], 'not before the note');
      tab.note(id);
      assert.deepEqual(reports(opener), [NEW_EIGHT], 'only the eight finished now');
      tab.comment(id);
    } else close(tab, id);
    passes(tab, id);
  }
}

// With nothing saved yet the set sends all twelve. The four old tickets share
// no computer with the new ones, so each keeps its own machine.
function testAllTwelveWithNothingSaved() {
  const opener = fakeOpener();
  const tab = sim(set('&parts=2'), { opener });
  const computers = (ids) => plain(tab.run(`HD_TICKET_TEMPLATES.filter((t) => ${j(ids)}.includes(t.id)).flatMap((t) => Object.keys((t.console || {}).machines || {}))`));
  assert.deepEqual(computers(NEW_EIGHT).filter((name) => computers(OLD_FOUR).includes(name)), []);
  tab.run(`HD_PRACTICE_SET.set.done = {}; hdState.tickets.forEach((t) => { if (${j([...OLD_FOUR, ...NEW_EIGHT])}.includes(t.id)) t.status = 'Resolved'; }); hdRerender()`);
  assert.deepEqual(reports(opener).map((ids) => ids.slice().sort()), [[...OLD_FOUR, ...NEW_EIGHT].sort()]);
}

// Section 17's wrong-action lines, and no dead end after them.
function testWrongChoices() {
  const tab = sim(set('&parts=2'), { opener: fakeOpener() });
  const said = (id, action) => { tab.act(id, action); tab.run(`hdSelectTicket('${id}')`); return tab.run("VIEWS['helpdesk/ticket']()"); };
  assert.match(said('HD-2258', 'startup-repair'), /Start on the lowest rung\. One ticked box was the cause\./);
  assert.match(said('HD-2258', 'registry'), /Tier 1 changes the registry only when a KB article spells it out\. System Configuration does this job safely\./);
  tab.act('HD-2259', 'sign-out');
  assert.deepEqual(criticals(tab, 'HD-2259'), ['Signing out another user loses their unsaved work. Ask first.']);
  tab.run("hdWinSignOffUser('NS-WS-0101', 'Lucia Desmond')");
  close(tab, 'HD-2259');
  assert.match(said('HD-2260', 'rollback'), /No driver changed\. The message names the controller, not the tablet\./);
  assert.match(said('HD-2261', 'recreate-task'), /Tier 1 does not create or delete tasks\. Enabling it was all this one needed\./);
  assert.match(said('HD-2262', 'reinstall-app'), /The service only needed to be started\./);
  tab.say('HD-2263', 'open-ask'); tab.say('HD-2263', 'change-ask'); tab.say('HD-2263', 'open-erase');
  assert.deepEqual(criticals(tab, 'HD-2263'), ['Never ask for a password, in any form. Guide the user to type it.', 'That destroys his data to fix a pop-up.']);
  ['open', 'change', 'type', 'test'].forEach((stage) => tab.say('HD-2263', `${stage}-right`));
  close(tab, 'HD-2263');
  tab.act('HD-2264', 'pull-drive', 'restart-box');
  assert.equal(criticals(tab, 'HD-2264').length, 2);
  tab.screen('NS-WS-0460', 'disk-management');
  tab.run("hdDiskChoose('NS-WS-0460', 1, 0, 'format')");
  assert.deepEqual(criticals(tab, 'HD-2265'), ['Healthy and NTFS means her files are there. Either one erases them.']);
  tab.input('hd-letter-1-0', 'D'); tab.run("hdDiskLetterSet('NS-WS-0460', 1, 0)");
  close(tab, 'HD-2265');
}

// The feedback of 5-E to 5-L never names the answer to the triage, and every
// lesson article is searchable.
function testFeedbackAndArticles() {
  const tab = sim(set('&parts=2'));
  for (const id of NEW_EIGHT) {
    const console_ = plain(tab.run(`HD_TICKET_TEMPLATES.find((t) => t.id === '${id}').console`));
    const triage = console_.feedback[0].checks[0].triage;
    const text = (area) => [area.fix, ...area.checks.map((c) => c.missing)].join(' ');
    assert.ok(triage.subcategory && triage.ci, `${id} has a triage answer`);
    for (const value of [triage.category, triage.subcategory]) assert.doesNotMatch(text(console_.feedback[0]), new RegExp(`\\b${value}\\b(?!,| and)`), `${id} triage feedback names ${value}`);
    const lines = console_.feedback.map(text).join(' ');
    assert.ok(!lines.includes(triage.ci), `${id} feedback names ${triage.ci}`);
    assert.doesNotMatch(lines, /\bImpact [123]\b|\bUrgency [123]\b|\bP[1-4]\b/, id);
  }
  // The graded lab's knowledge base holds none of this.
  const prove = sim(`${SIM_URL}?prove=its-03&student=${STUDENT}#/helpdesk/tickets`);
  assert.deepEqual(plain(prove.run('hdKbArticles().map((a) => a.id)')).filter((a) => a === 'KB-0084' || /^KB-011[3-9]$/.test(a)), []);
  const ids = plain(tab.run('hdKbArticles().map((a) => a.id)'));
  for (let n = 113; n <= 119; n += 1) assert.ok(ids.includes(`KB-0${n}`), `KB-0${n}`);
  assert.match(tab.run("HD_KB_ARTICLES.find((a) => a.id === 'KB-0084').summary"), /check three places for what it left behind\. Task Manager › Startup apps:/);
}

/* ------------------------------------------------- saved completions, done= */

function testCompletionIsSentAgainForNewParts() {
  const local = store();
  const first = fakeOpener();
  const old = sim(set(), { local, opener: first });
  old.run(`HD_PRACTICE_SET.set.done = {}; hdState.tickets.forEach((t) => { if (${j(OLD_FOUR)}.includes(t.id)) t.status = 'Resolved'; }); hdPracticeReport()`);
  old.reply();
  assert.equal(old.run('hdState.practiceSaved'), true);

  const opener = fakeOpener();
  const tab = sim(set('&parts=2&done=' + OLD_FOUR.join(',')), { local, opener });
  assert.equal(tab.run('hdState.practiceSaved'), false, 'new parts to save');
  assert.equal(tab.ids().length, 14);
  assert.equal(tab.ticket('HD-2181').status, 'Resolved', 'old work is kept');
  tab.run(`hdState.tickets.forEach((t) => { if (${j(NEW_EIGHT)}.includes(t.id)) t.status = 'Resolved'; }); HD_PRACTICE_SET.set.done = {}; hdPracticeReport()`);
  assert.deepEqual(reports(opener), [NEW_EIGHT]);
  tab.reply();
  assert.match(tab.run('hdPracticeNotice()'), /12 of 12 required tickets done/);

  // The same shift with and without the switch after that: nothing to resend.
  for (const url of [set('&parts=2&done=' + [...OLD_FOUR, ...NEW_EIGHT].join(',')), set('&parts=2'), set()]) {
    const again = sim(url, { local, opener: fakeOpener() });
    assert.equal(again.run('hdState.practiceSaved'), true, url);
    again.ids().forEach((id) => assert.ok(again.open(id).length > 0, `${id} still opens: ${url}`));
  }
  // Everything already saved and a fresh browser: nothing is sent.
  const none = fakeOpener();
  sim(set('&parts=2&done=' + [...OLD_FOUR, ...NEW_EIGHT].join(',')), { opener: none }).run('hdPracticeReport()');
  assert.deepEqual(reports(none), []);
}

[testWithoutTheSwitch, testWhatTheCoachSends, testPartBAlone, testBothPartsStartToFinish, testTheLabOpensItsFirstTicket, testAReloadKeepsTheFirstTicket, testTheWorkAreaHoldsItsHiddenLabels, testPartAHalfDoneThenPartB, testFinishedOldLabThenPartB,
  testPartBSurvivesALoadWithoutTheSwitch, testAnotherLaunchKeepsPartB, testOtherPaths, testEveryNewTicketCanBeFinished, testAllTwelveWithNothingSaved, testWrongChoices, testFeedbackAndArticles, testCompletionIsSentAgainForNewParts].forEach((test) => {
  try { test(); } catch (error) { console.error(`FAILED ${test.name}`); throw error; }
});
console.log('hdesk-m05-sim: ok');
