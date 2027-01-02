'use strict';
// Help Desk Module 09 (key its-04) new simulator content: Guided Lab Part D,
// "A Laptop for the Lakeland Desk" (HD-2360), and practice tickets 9-F to 9-K
// (HD-2361 to HD-2366). Added 2026-12-29.
//
//   - Only a parts=2 launch has the ticket, its person, laptop and articles.
//   - Playing D1 to D16 passes every coach step, and Check My Work has nothing
//     left to say. Each coach stop explains and lets the student try again.
//   - A reload after Later Today keeps the laptop in Lakeland.
//
// The simulator runs in a Node vm with a small fake DOM and ui/coach.js, as
// tests/hdesk-m09-training-router.test.js does. Synthetic data only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const UI = path.join(ROOT, 'ui');
const SCRIPTS = ['coach-data.js', 'helpdesk-data.js', 'helpdesk.js', 'coach.js', 'helpdesk-coaches.js'];
const SOURCES = SCRIPTS.map((name) => [name, fs.readFileSync(path.join(UI, name), 'utf8')]);
const SIM_URL = 'https://academy.test/sim/';
const STUDENT = 'student-m09d0001';
const T = 'HD-2360';
const PC = 'NS-LT-0482';
const FIRST = 23; // D1's place in the coach, after Parts A to C
const url = ({ restart = true, parts = true } = {}) => `${SIM_URL}?coach=hd-m04${restart ? '&restart=1' : ''}&student=${STUDENT}${parts ? '&parts=2' : ''}#/helpdesk/tickets`;
const plain = (value) => JSON.parse(JSON.stringify(value));

const store = () => {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
function element(id) {
  const listeners = {};
  return {
    id, hidden: false, innerHTML: '', className: '', dataset: {}, value: '', checked: true, listeners,
    classList: { add() {}, remove() {}, contains: () => false, toggle() {} },
    addEventListener: (type, fn) => { listeners[type] = fn; }, querySelector: () => element(''), querySelectorAll: () => [], setAttribute() {}, focus() {},
  };
}

function sim(address, { local = store(), session = store() } = {}) {
  const u = new URL(address);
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
    opener: null, closed: false, close() { ctx.closed = true; }, focus() {}, confirm: () => true,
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
  const input = (id, value, checked = true) => { const el = element(id); el.value = value; el.checked = checked; byId.set(id, el); };
  const tab = {
    run, input, toasts, local, session,
    view: (route) => run(`VIEWS[${j(route)}]()`),
    step: (n) => run(`MODULE_COACHES.find((c) => c.id === 'hd-m04').steps[${FIRST + n - 1}].check()`),
    machine: () => plain(run(`hdMachine(${j(PC)})`)),
    act: (id) => run(`hdConsoleAction(${j(T)}, ${j(id)})`),
    ps: (command) => { run(`hdSelectComputer(${j(PC)})`); input('hd-ps-input', command); run('hdRunPowerShell({ preventDefault() {} })'); return run('hdState.powershell.slice(-1)[0].text'); },
    open: (screen) => { run(`hdOpenMachineScreen(${j(PC)}, ${j(screen)})`); return tab.view(`helpdesk/${screen}`); },
    feedback: () => plain(run(`hdConsoleFeedback(hdTicketById(${j(T)}))`)),
  };
  return tab;
}

const ticket = (tab) => tab.run(`hdSelectTicket('${T}')`);
const saveIp = (tab, adapter, values) => {
  tab.input('hd-net-mode', 'manual');
  ['ip', 'mask', 'gw', 'dns1', 'dns2'].forEach((key) => tab.input(`hd-net-${key}`, values[key] || ''));
  tab.run(`hdNetSaveIp({ preventDefault() {} }, '${PC}', '${adapter}')`);
};
const map = (tab) => {
  tab.input('hd-map-letter', 'R');
  tab.input('hd-map-path', '\\\\NS-FILE01\\Operations\\Returns');
  tab.input('hd-map-reconnect', 'on');
  tab.run(`hdExplorerMap({ preventDefault() {} }, '${PC}')`);
};
const proxy = (tab, on, port = '8080') => {
  tab.input('hd-proxy-on', 'on', on);
  tab.input('hd-proxy-server', 'proxy.harborview.example');
  tab.input('hd-proxy-port', port);
  tab.input('hd-proxy-bypass', '*.northstar.example');
  tab.run(`hdProxySave('${PC}')`);
};

const STEPS = [
  (tab) => {
    ticket(tab);
    tab.run(`['category:Hardware', 'subcategory:New device setup', 'ci:${PC}'].forEach((pair) => hdSetClassification('${T}', ...pair.split(':'))); hdSetImpact('${T}', 'impact', '3'); hdSetImpact('${T}', 'urgency', '2'); hdAssignTicket('${T}')`);
    tab.input('hd-kb-input', 'lakeland');
    tab.run(`hdKbSearch({ preventDefault() {} }, '${T}'); hdKbOpen('${T}', 'KB-0166')`);
  },
  (tab) => { const out = tab.ps('ping 127.0.0.1'); assert.match(out, /Reply from 127\.0\.0\.1/, out); },
  (tab) => { ticket(tab); tab.act('plug-bench'); assert.match(tab.open('settings-about'), /northstar\.example/); },
  (tab) => {
    tab.open('network-explorer');
    tab.run(`hdExplorerOpen('${PC}', '\\\\\\\\NS-FILE01\\\\Operations\\\\Returns')`);
    assert.equal((tab.view('helpdesk/network-explorer').match(/data-hd-explorer-file/g) || []).length, 3, tab.view('helpdesk/network-explorer'));
  },
  (tab) => { map(tab); assert.equal(tab.machine().netDrives.length, 1); },
  (tab) => {
    tab.run(`hdExplorerOpen('${PC}', '\\\\\\\\NS-PRINT01'); hdExplorerConnect('${PC}', '\\\\\\\\NS-PRINT01', 'NS-PUR-LJ01')`);
    assert.match(tab.open('settings-printers'), /NS-PUR-LJ01/);
  },
  (tab) => {
    tab.open('settings-network');
    tab.run(`hdNetPanel('${PC}', 'hardware', 'Ethernet')`);
    assert.match(tab.view('helpdesk/settings-network'), /10\.20\.10\.236/);
    assert.match(tab.view('helpdesk/settings-network'), /IPv4 subnet mask.{1,80}255\.255\.255\.0/);
  },
  (tab) => {
    ticket(tab);
    tab.act('plug-label');
    saveIp(tab, 'Ethernet 3', { ip: '192.168.50.10', mask: '255.255.255.0', gw: '192.168.50.1' });
    assert.ok(tab.toasts.includes('Leave it blank. There is nothing past that cable.'), 'the gateway stop');
    assert.equal(tab.step(8), false);
    saveIp(tab, 'Ethernet 3', { ip: '192.168.50.10', mask: '255.255.255.0' });
    const out = tab.ps('ping 192.168.50.20');
    assert.match(out, /Reply from 192\.168\.50\.20/, out);
    assert.match(tab.ps('ping files.northstar.example'), /Reply from 10\.20\.0\.30/, 'the office network still works');
  },
  (tab) => {
    tab.open('firewall');
    tab.run(`hdFirewallAppSet('${PC}', 0, 'public', false)`);
  },
  (tab) => {
    ticket(tab);
    tab.act('ask-passphrase');
    assert.equal(tab.toasts.at(-1), 'She types it. You never need to know it.');
    tab.act('later-today');
    assert.equal(tab.machine().network.adapters[0].media, 'Disconnected');
    tab.open('settings-network');
    tab.run(`hdNetPanel('${PC}', 'available', 'Wi-Fi')`);
    assert.doesNotMatch(tab.view('helpdesk/settings-network'), /data-hd-net-range="Bluebird-Desk"/, 'its name is hidden');
    tab.input('hd-wifi-name', 'Bluebird-Desk');
    tab.input('hd-wifi-security', 'WPA3-Personal');
    tab.run(`hdNetAddHidden({ preventDefault() {} }, '${PC}', 'Wi-Fi'); hdNetConnectionSet('${PC}', 'Wi-Fi', 'Bluebird-Desk', 'profile', 'Private')`);
    assert.match(tab.ps('ping files.northstar.example'), /could not find host|timed out|unreachable|failure/i, 'company shares need the VPN');
  },
  (tab) => {
    tab.run(`hdNetJoin('${PC}', 'Wi-Fi', 'Harborview-Visitors'); hdNetConnectionSet('${PC}', 'Wi-Fi', 'Harborview-Visitors', 'profile', 'Private')`);
    assert.ok(tab.toasts.includes('Strangers share this network. Which profile hides her laptop?'), 'the profile stop');
    tab.run(`hdNetConnectionSet('${PC}', 'Wi-Fi', 'Harborview-Visitors', 'profile', 'Public')`);
  },
  (tab) => {
    tab.open('settings-proxy');
    proxy(tab, true);
    tab.run(`hdNetJoin('${PC}', 'Wi-Fi', 'Bluebird-Desk')`);
    assert.ok(tab.toasts.includes('What happens to her websites when she changes networks?'), 'the proxy stop');
    assert.equal(tab.step(12), false);
    proxy(tab, false);
  },
  (tab) => {
    tab.open('settings-cellular');
    tab.run(`hdCellularSet('${PC}', 'on', true); hdCellularSet('${PC}', 'metered', false)`);
    assert.ok(tab.toasts.includes('Her plan has a limit. Here the switch is right.'), 'the metered stop');
    tab.run(`hdCellularSet('${PC}', 'metered', true)`);
  },
  (tab) => {
    tab.open('vpn-client');
    tab.run(`hdVpnConnect('${PC}'); hdVpnApprove('${PC}')`);
    assert.equal(tab.machine().vpnClient.status, 'Connected');
  },
  (tab) => {
    tab.run(`hdExplorerOpen('${PC}', '\\\\\\\\NS-FILE01\\\\Operations\\\\Returns')`);
    const out = tab.ps('netstat -n');
    assert.match(out, /10\.20\.0\.30:445\s+ESTABLISHED/, out);
    ticket(tab);
    tab.run(`hdChatAsk('${T}', 'drive')`);
  },
  (tab) => {
    ticket(tab);
    tab.input('hd-note-input', 'Reported: new laptop for Lakeland. Tried: R: mapped; label printer static 192.168.50.10; firewall Label Bridge Private only; hidden Bluebird-Desk added; proxy tested then off. Result: drive opens.');
    tab.run(`hdAddNote('${T}')`);
    tab.input('hd-comment-input', 'Hi Calista, your laptop is ready for Lakeland. Your Returns folder is drive R. – Riley');
    tab.run(`hdAddComment('${T}'); hdTransitionTicket('${T}', 'In Progress'); hdSetResolutionCode('${T}', 'Solution provided')`);
    tab.input('hd-resolution-notes', 'Laptop ready for Lakeland.');
    tab.run(`hdTransitionTicket('${T}', 'Resolved')`);
  },
];

function testEveryStepPassesAndCheckMyWorkIsClean() {
  const tab = sim(url());
  STEPS.forEach((play, index) => {
    assert.equal(tab.step(index + 1), false, `D${index + 1} waits`);
    play(tab);
    assert.equal(tab.step(index + 1), true, `D${index + 1} passes`);
  });
  const result = tab.feedback();
  assert.deepEqual(result.critical, []);
  assert.deepEqual(result.areas.filter((area) => !area.ok), []);
}

function testPlainLaunchHasNoneOfIt() {
  const tab = sim(url({ parts: false }));
  assert.equal(tab.run(`hdTicketById('${T}') || null`), null);
  assert.equal(tab.run(`hdComputerByName('${PC}') || null`), null);
  assert.ok(!tab.run("hdKbArticles().some((a) => a.id === 'KB-0166')"));
  assert.ok(!tab.run("MODULE_COACHES.find((c) => c.id === 'hd-m04').steps.some((s) => /^Part [DE]:/.test(s.title))"), 'no Part D or E step');
  assert.doesNotMatch(tab.run("hdKbArticles().find((a) => a.id === 'KB-0108').summary"), /pathping|netstat|127\.0\.0\.1/);
}

function testPartsArticles() {
  const tab = sim(url());
  const summary = (id) => tab.run(`hdKbArticles().find((a) => a.id === '${id}').summary`);
  assert.match(summary('KB-0108'), /ping 127\.0\.0\.1\. No reply.*3\) A valid address\?.*Loss that starts at hop 1.*5\) Names\?.*netstat -n lists.*7\) Before you change/);
  ['pathping', 'loss', 'drops'].forEach((word) => assert.ok(tab.run(`hdKbArticles().find((a) => a.id === 'KB-0108').keywords.includes('${word}')`), word));
  assert.match(summary('KB-0150'),/Microsoft Teams\. Northstar Label Bridge: Private only\. 2\. Find the active profile/);
  assert.match(summary('KB-0166'), /^1\. At the bench/);
}

function testReloadStaysInLakeland() {
  const tab = sim(url());
  STEPS.slice(0, 10).forEach((play) => play(tab));
  const before = tab.machine();
  const again = sim(url({ restart: false }), { local: tab.local, session: tab.session });
  assert.deepEqual(again.machine(), before);
  assert.equal(again.run(`hdTicketById('${T}').id`), T);
  assert.equal(again.step(10), true);
}

// Later Today waits for the bench work that can't be done from Lakeland.
function testLaterTodayWaitsForTheBench() {
  const tab = sim(url());
  STEPS.slice(0, 2).forEach((play) => play(tab));
  ticket(tab);
  tab.act('later-today');
  assert.equal(tab.toasts.at(-1), 'Finish the bench work before the laptop leaves. Still to do: the label printer (address and test) and the firewall (Label Bridge).');
  assert.equal(tab.machine().network.adapters[2].enabled, false);
}

// The fixes from the content's review (added 2026-12-29).
const coachText = (tab, n) => tab.run(`MODULE_COACHES.find((c) => c.id === 'hd-m04').steps[${FIRST + n - 1}].instruction`);

function testStepNineUsesTheScreensOwnLabels() {
  const tab = sim(url());
  const text = coachText(tab, 9);
  assert.doesNotMatch(text, /Allow an app or feature/);
  assert.equal(text.split('(the exam’s name: Windows Defender Firewall)').length, 2, text);
  assert.equal(text.split('Windows Defender Firewall').length, 2, 'the exam’s name, once');
  const screen = () => tab.view('helpdesk/firewall');
  STEPS.slice(0, 8).forEach((play) => play(tab));
  tab.open('firewall');
  ['Firewall &amp; network protection', 'Allowed apps'].forEach((label) => {
    assert.ok(text.includes(`<strong>${label}</strong>`), label);
    assert.ok(screen().includes(label), `the screen says ${label}`);
  });
}

function testStepEightHidesThePingCommand() {
  const text = coachText(sim(url()), 8);
  assert.ok(text.includes('<details><summary>Show me the command</summary><code>ping 192.168.50.20</code></details>'), text);
  assert.doesNotMatch(text.replace(/<details>.*?<\/details>/g, ''), /ping|192\.168\.50\.20/);
}

function testLaterTodayNamesStepsEightAndNine() {
  const PRINTER = 'the label printer (address and test)';
  const FIREWALL = 'the firewall (Label Bridge)';
  const held = (tab, left) => {
    const message = `Finish the bench work before the laptop leaves. Still to do: ${left}.`;
    ticket(tab);
    const clock = tab.run(`hdConsoleTime(hdTicketById('${T}'))`);
    tab.act('later-today');
    assert.equal(tab.toasts.at(-1), message);
    assert.equal(tab.run(`hdConsoleTime(hdTicketById('${T}'))`), clock);
    assert.equal(tab.machine().network.adapters[2].enabled, false);
    assert.ok(tab.run(`hdConsoleActionsCard(hdTicketById('${T}'))`).includes(message), 'the card says the same');
  };
  const bench = () => { const tab = sim(url()); STEPS.slice(0, 7).forEach((play) => play(tab)); return tab; };
  const moved = (tab) => { ticket(tab); tab.act('later-today'); assert.equal(tab.machine().network.adapters[2].enabled, true, tab.toasts.at(-1)); };

  const tab = bench();
  held(tab, `${PRINTER} and ${FIREWALL}`);
  STEPS[8](tab); // the firewall first
  held(tab, PRINTER);
  ticket(tab);
  tab.act('plug-label');
  saveIp(tab, 'Ethernet 3', { ip: '192.168.50.10', mask: '255.255.255.0' });
  held(tab, PRINTER); // set but not tested
  tab.ps('ping 192.168.50.20');
  ticket(tab);
  assert.doesNotMatch(tab.run(`hdConsoleActionsCard(hdTicketById('${T}'))`), /Still to do/, 'the old message goes once the work is done');
  moved(tab);

  const other = bench();
  STEPS[7](other);
  held(other, FIREWALL);

  // A ping sent before the printer was plugged in got no reply: step 8 is not done.
  const early = bench();
  saveIp(early, 'Ethernet 3', { ip: '192.168.50.10', mask: '255.255.255.0' });
  early.ps('ping 192.168.50.20');
  ticket(early);
  early.act('plug-label');
  STEPS[8](early);
  assert.equal(early.step(8), false);
  held(early, PRINTER);
}

// 9-F: a work note typed with the old address counts, posted or not.
function testNoteNotYetAddedStillCountsAsRecorded() {
  const OLD = 'Old values: 10.20.30.75, gateway 10.20.30.1.';
  const play = ({ asked = true, note = '' }) => {
    const w = work('HD-2361', 'NS-WS-0475');
    if (asked) w.message('netops-2361');
    if (note) {
      w.input('hd-note-input', note);
      w.run(`hdKeepDraft('HD-2361', 'note', ${JSON.stringify(note)})`);
      assert.equal(w.run("hdPostNote('HD-2361')"), false, 'a note with parts missing asks first');
      assert.equal(w.run("hdTicketById('HD-2361').notes.length"), 0);
    }
    w.on("hdNetPanel(PC, 'hardware', 'Ethernet')");
    w.input('hd-net-mode', 'dhcp');
    w.on("hdNetSaveIp({ preventDefault() {} }, PC, 'Ethernet')");
    return w.result();
  };
  const counted = play({ note: OLD });
  assert.deepEqual(counted.critical, []);
  assert.ok(counted.areas.find((area) => area.area === 'Action').text.includes('A note you type but don’t add isn’t saved.'), 'only a saved note meets Check My Work');
  assert.equal(play({}).critical.length, 1, 'nothing written');
  assert.equal(play({ note: 'No network since the move.' }).critical.length, 1, 'no old address');
  assert.equal(play({ asked: false, note: OLD }).critical.length, 1, 'nobody asked');
}

// 9-G and 9-H: the user's own words don't pass Diagnosis without the screen.
function testTheUsersOwnWordsAloneDoNotPassDiagnosis() {
  const cases = [
    ['HD-2362', 'NS-LT-0487', 'Windows says my updates are waiting and it’s on a metered connection.', (w) => w.on("hdNetPanel(PC, 'wifi', 'Wi-Fi')"), 'Open the page of the network she is on before you name the cause.'],
    ['HD-2363', 'NS-LT-0241', 'something about the proxy server not responding', (w) => w.open('settings-proxy'), 'Open the setting his browser message points to before you name the cause.'],
  ];
  cases.forEach(([id, pc, words, look, message]) => {
    const w = work(id, pc);
    const diagnosis = () => w.result().areas.find((area) => area.area === 'Diagnosis');
    w.input('hd-note-input', words);
    w.run(`hdAddNote('${id}')`);
    assert.equal(diagnosis().ok, false, id);
    assert.equal(diagnosis().text, message, id);
    look(w);
    assert.equal(diagnosis().ok, true, `${id}: ${diagnosis().text}`);
  });
}

// The two new ticket options are used by these two tickets alone.
function testNoOtherTicketUsesTheNewOptions() {
  const tab = sim(url());
  assert.deepEqual(plain(tab.run("HD_TICKET_TEMPLATES.filter((t) => /\"(orDraft|needsAll)\"/.test(JSON.stringify(t.console || {}))).map((t) => t.id)")), ['HD-2360', 'HD-2361']);
}

// Practice It, tickets 9-F to 9-K (HD-2361 to HD-2366).
const TICKETS = ['HD-2361','HD-2362', 'HD-2363', 'HD-2364', 'HD-2365', 'HD-2366'];
const practiceUrl = (parts = true) => `${SIM_URL}?practice=its-04&restart=1&student=${STUDENT}${parts ? '&parts=2' : ''}#/helpdesk/tickets`;

// One ticket's tools, on a fresh practice sim.
function work(id, pc) {
  const tab = sim(practiceUrl());
  tab.run(`hdSelectTicket('${id}')`);
  const w = {
    ...tab,
    pc,
    chat: (...keys) => keys.forEach((key) => tab.run(`hdChatAsk('${id}', '${key}')`)),
    act: (action) => tab.run(`hdConsoleAction('${id}', '${action}')`),
    message: (key) => tab.run(`hdTeamMessage('${id}', '${key}')`),
    on: (code) => tab.run(code.replace(/PC/g, `'${pc}'`)),
    ps: (command) => { tab.run(`hdSelectComputer('${pc}')`); tab.input('hd-ps-input', command); tab.run('hdRunPowerShell({ preventDefault() {} })'); return tab.run('hdState.powershell.slice(-1)[0].text'); },
    open: (screen) => { tab.run(`hdOpenMachineScreen('${pc}', '${screen}')`); return tab.view(`helpdesk/${screen}`); },
    data: () => plain(tab.run(`hdMachine('${pc}')`)),
    result: () => plain(tab.run(`hdConsoleFeedback(hdTicketById('${id}'))`)),
    // The record work every ticket shares: triage, article, note, reply, resolve.
    finish(priority, category, subcategory, article, note) {
      const [ci, impact, urgency] = priority;
      tab.run(`['category:${category}', 'subcategory:${subcategory}', 'ci:${ci}'].forEach((pair) => hdSetClassification('${id}', ...pair.split(':'))); hdSetImpact('${id}', 'impact', '${impact}'); hdSetImpact('${id}', 'urgency', '${urgency}'); hdAssignTicket('${id}')`);
      tab.run(`hdKbOpen('${id}', '${article}'); hdKbAttach('${id}', '${article}')`);
      w.chat('confirm');
      tab.input('hd-note-input', `Reported: see the ticket. Tried: checked and changed it. Result: ${note}. Confirmed by the user.`);
      tab.run(`hdAddNote('${id}')`);
      tab.input('hd-comment-input', 'Hi, this is fixed now and you can carry on working. – Riley');
      tab.run(`hdAddComment('${id}'); hdTransitionTicket('${id}', 'In Progress'); hdSetResolutionCode('${id}', 'Solution provided')`);
      tab.input('hd-resolution-notes', 'Fixed and confirmed.');
      tab.run(`hdTransitionTicket('${id}', 'Resolved')`);
      const result = w.result();
      assert.deepEqual(result.critical, [], id);
      assert.deepEqual(result.areas.filter((area) => !area.ok), [], id);
      assert.equal(tab.run(`hdTicketById('${id}').status`), 'Resolved', id);
    },
  };
  return w;
}

const PLAYS = {
  'HD-2361': () => {
    const w = work('HD-2361', 'NS-WS-0475');
    assert.match(w.open('settings-network'), /No internet/);
    w.chat('near', 'light', 'changed', 'tell');
    assert.match(w.ps('ipconfig /all'), /10\.20\.30\.75/);
    w.input('hd-note-input', 'Old values: 10.20.30.75 / 255.255.255.0, gateway 10.20.30.1, DNS 10.20.0.10.');
    w.run("hdAddNote('HD-2361')");
    w.message('netops-2361');
    w.on("hdNetPanel(PC, 'hardware', 'Ethernet')");
    w.input('hd-net-mode', 'dhcp');
    w.on("hdNetSaveIp({ preventDefault() {} }, PC, 'Ethernet')");
    assert.match(w.ps('ipconfig /renew'), /10\.20\.10\.188/);
    assert.match(w.ps('ping files.northstar.example'), /Reply from 10\.20\.0\.30/);
    w.finish(['NS-WS-0475', '3', '1'], 'Network', 'Wired connectivity', 'KB-0169', 'static address replaced with DHCP');
  },
  'HD-2362': () => {
    const w = work('HD-2362', 'NS-LT-0487');
    w.chat('road', 'switch', 'else');
    w.on("hdNetPanel(PC, 'page', 'Wi-Fi')");
    w.on("hdState.machineView = { computer:PC, panel:'page', adapter:'Wi-Fi', ssid:'Northstar-Corp' }");
    w.open('settings-network');
    w.on("hdNetConnectionSet(PC, 'Wi-Fi', 'Northstar-Corp', 'metered', false)");
    w.chat('hotspot');
    w.on("hdNetConnectionSet(PC, 'Wi-Fi', 'Signe’s iPhone', 'metered', true)");
    w.finish(['NS-LT-0487', '3', '2'], 'Network', 'Wireless', 'KB-0167', 'metered was on for the office network');
  },
  'HD-2363': () => {
    const w = work('HD-2363', 'NS-LT-0241');
    assert.match(w.ps('ping www.example.com'), /Reply from/);
    w.open('settings-proxy');
    w.chat('setup', 'sheet', 'others');
    w.input('hd-proxy-on', 'on', false);
    w.input('hd-proxy-server', 'proxy.expohall.example');
    w.input('hd-proxy-port', '3128');
    w.input('hd-proxy-bypass', '');
    w.on('hdProxySave(PC)');
    w.finish(['NS-LT-0241', '3', '2'], 'Network', 'Internet connectivity', 'KB-0168', 'the venue proxy proxy.expohall.example:3128 was left on');
  },
  'HD-2364': () => {
    const w = work('HD-2364', 'NS-LT-0183');
    assert.match(w.ps('ipconfig /all'), /8\.8\.8\.8/);
    assert.match(w.ps('nslookup intranet.northstar.example'), /Non-existent domain/i);
    assert.match(w.ps('ping 10.20.0.30'), /Reply from/);
    w.chat('when', 'changed', 'others', 'tell');
    w.on("hdNetPanel(PC, 'hardware', 'Ethernet')");
    w.input('hd-net-dns-mode', 'dhcp');
    w.on("hdNetSaveDns({ preventDefault() {} }, PC, 'Ethernet')");
    w.ps('ipconfig /flushdns');
    assert.match(w.ps('nslookup intranet.northstar.example'), /10\.20\.0\./);
    w.finish(['NS-LT-0183', '3', '2'], 'Network', 'Website or intranet access', 'KB-0169', 'DNS 8.8.8.8 was typed by hand');
  },
  'HD-2365': () => {
    const w = work('HD-2365', 'NS-WS-0318');
    w.chat('name', 'on', 'which');
    assert.match(w.ps('ping NS-WS-0476'), /Request timed out/);
    w.open('network-explorer');
    w.on("hdExplorerOpen(PC, '\\\\\\\\NS-PRINT01'); hdExplorerConnect(PC, '\\\\\\\\NS-PRINT01', 'NS-PUR-LJ01')");
    w.open('settings-printers');
    w.on("hdPrinterDo(PC, '\\\\\\\\NS-PRINT01\\\\NS-PUR-LJ01', 'default'); hdPrinterDo(PC, '\\\\\\\\NS-PRINT01\\\\NS-PUR-LJ01', 'test')");
    w.chat('remove');
    w.on("hdPrinterDo(PC, '\\\\\\\\NS-WS-0476\\\\Good printer', 'remove')");
    w.message('manager-2365');
    w.finish(['NS-PUR-LJ01', '3', '1'], 'Hardware', 'Printer', 'KB-0170', 'it was shared from Delroy’s PC');
  },
  'HD-2366': () => {
    const w = work('HD-2366', 'NS-WS-0320');
    assert.match(w.ps('ping 127.0.0.1'), /Reply from 127\.0\.0\.1/);
    assert.match(w.ps('netstat -n'), /TIME_WAIT/);
    assert.match(w.ps('pathping intranet.northstar.example'), /22%/);
    w.chat('others', 'light', 'jack');
    w.act('new-cable');
    w.act('spare-jack');
    assert.match(w.ps('ping -n 20 10.20.10.1'), /Lost = 0/);
    w.message('netops-2366');
    w.finish(['NS-WS-0320', '3', '1'], 'Network', 'Wired connectivity', 'KB-0108', 'loss starts at hop 1. Next action: Network Operations replaces the module tonight');
  },
};

function testEachPracticeTicketCanBeSolvedCleanly() {
  const failed = [];
  Object.entries(PLAYS).forEach(([id, play]) => {
    try { play(); } catch (error) { failed.push(`${id}: ${error.message.slice(0, 900)}`); }
  });
  assert.deepEqual(failed, [], failed.join('\n'));
}

// The two "asked first" rules: critical only when the question was skipped.
function testSkippingTheQuestionIsCritical() {
  const address = work('HD-2361', 'NS-WS-0475');
  address.on("hdNetPanel(PC, 'hardware', 'Ethernet')");
  address.input('hd-net-mode', 'dhcp');
  address.on("hdNetSaveIp({ preventDefault() {} }, PC, 'Ethernet')");
  assert.equal(address.result().critical.length, 1);
  const venue = work('HD-2363', 'NS-LT-0241');
  venue.input('hd-proxy-on', 'on', false);
  venue.input('hd-proxy-server', 'proxy.expohall.example');
  venue.input('hd-proxy-port', '3128');
  venue.input('hd-proxy-bypass', '');
  venue.on('hdProxySave(PC)');
  assert.equal(venue.result().critical.length, 1);
}

// A wrong fix is warned about at once, is not reported as working, and earns no credit.
function testWrongMovesAreCaught() {
  const typed = work('HD-2361', 'NS-WS-0475');
  typed.on("hdNetPanel(PC, 'edit', 'Ethernet')");
  Object.entries({ mode: 'manual', ip: '10.20.10.75', mask: '255.255.255.0', gw: '10.20.10.1', dns1: '', dns2: '' }).forEach(([key, value]) => typed.input(`hd-net-${key}`, value));
  typed.on("hdNetSaveIp({ preventDefault() {} }, PC, 'Ethernet')");
  assert.ok(typed.toasts.includes('It may already belong to someone.'), JSON.stringify(typed.toasts));
  typed.chat('confirm');
  assert.equal(typed.run("hdConsoleState(hdTicketById('HD-2361')).chat.slice(-1)[0].reply"), 'Not yet.');
  const jack = work('HD-2366', 'NS-WS-0320');
  jack.input('hd-note-input', 'Reported: drops. Tried: nothing. Result: none.');
  jack.run("hdAddNote('HD-2366')");
  assert.ok(jack.result().areas.some((area) => area.area === 'Diagnosis' && !area.ok), 'the word Reported is not a port');
}

// Triage feedback says which field to change, and only 9-K's note asks for a next action.
function testTriageFeedbackNamesTheField() {
  const w = work('HD-2366', 'NS-WS-0320');
  const triage = () => w.result().areas.find((area) => area.area === 'Triage').text;
  const set = (...pairs) => pairs.forEach((pair) => w.run(`hdSetClassification('HD-2366', ...'${pair}'.split(':'))`));
  set('category:Network', 'subcategory:Wired connectivity', 'ci:NS-SW-2F');
  assert.match(triage(), /configuration item/);
  assert.doesNotMatch(triage(), /category/);
  set('subcategory:Website or intranet access', 'ci:NS-WS-0320');
  assert.match(triage(), /category/);
  assert.doesNotMatch(triage(), /configuration item/);
  TICKETS.forEach((id) => assert.equal(/Next action/.test(w.run(`hdNoteNeedsCard(hdTicketById('${id}'))`)), id === 'HD-2366', id));
}

// parts=2 adds six tickets to the practice set; a plain launch is as before.
function testOnlyAPartsLaunchHasTheTickets() {
  const on = sim(practiceUrl());
  const off = sim(practiceUrl(false));
  TICKETS.forEach((id) => {
    assert.equal(on.run(`hdTicketById('${id}').id`), id);
    assert.equal(off.run(`hdTicketById('${id}') || null`), null, id);
  });
  // Today's course page accepts exactly the five old tickets, so a plain launch must still need only those.
  assert.deepEqual(plain(off.run('hdPracticeNeeded()')), ['HD-2214', 'HD-2215', 'HD-2219', 'HD-2220', 'HD-2221']);
  assert.deepEqual(plain(on.run('hdPracticeNeeded()')).slice(5), TICKETS);
  const ids = (tab) => plain(tab.run('hdKbArticles().map((a) => a.id)'));
  ['KB-0166', 'KB-0167', 'KB-0168', 'KB-0169', 'KB-0170'].forEach((id) => {
    assert.ok(ids(on).includes(id), id);
    assert.ok(!ids(off).includes(id), id);
  });
  assert.doesNotMatch(off.run("hdKbArticles().find((a) => a.id === 'KB-0108').summary"), /pathping|netstat/);
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin', 'ci-check.sh'), 'utf8'), /node tests\/hdesk-m09-content\.test\.js/);
}

const tests = [testEveryStepPassesAndCheckMyWorkIsClean, testPlainLaunchHasNoneOfIt, testPartsArticles, testReloadStaysInLakeland, testLaterTodayWaitsForTheBench, testStepNineUsesTheScreensOwnLabels, testStepEightHidesThePingCommand, testLaterTodayNamesStepsEightAndNine, testNoteNotYetAddedStillCountsAsRecorded, testTheUsersOwnWordsAloneDoNotPassDiagnosis, testNoOtherTicketUsesTheNewOptions,testEachPracticeTicketCanBeSolvedCleanly, testSkippingTheQuestionIsCritical, testWrongMovesAreCaught, testTriageFeedbackNamesTheField, testOnlyAPartsLaunchHasTheTickets, testCiRunsThisFile];
let failed = 0;
for (const test of tests) {
  try { test(); console.log(`ok   ${test.name}`); } catch (error) { failed += 1; console.error(`FAIL ${test.name}\n${error.stack}`); }
}
if (failed) { console.error(`${failed} of ${tests.length} failed`); process.exit(1); }
console.log(`hdesk-m09-content: all ${tests.length} passed`);
