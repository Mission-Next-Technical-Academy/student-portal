'use strict';
// Help Desk Module 09 (key its-04) Guided Lab Part D, "A Laptop for the
// Lakeland Desk" (HD-2360). Added 2026-12-29.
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
    tab.run(`hdNetConnectionSet('${PC}', 'Wi-Fi', 'Harborview-Visitors', 'profile', 'Public'); hdNetPanel('${PC}', 'page', 'Wi-Fi')`);
    tab.run(`hdState.machineView = { computer:'${PC}', panel:'page', adapter:'Wi-Fi', ssid:'Harborview-Visitors' }`);
    tab.open('settings-network');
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
  assert.doesNotMatch(tab.run("hdKbArticles().find((a) => a.id === 'KB-0108').summary"), /pathping|netstat|127\.0\.0\.1/);
}

function testPartsArticles() {
  const tab = sim(url());
  const summary = (id) => tab.run(`hdKbArticles().find((a) => a.id === '${id}').summary`);
  assert.match(summary('KB-0108'), /ping 127\.0\.0\.1\. No reply.*3\) A valid address\?.*Loss that starts at hop 1.*5\) Names\?.*netstat -n lists.*7\) Before you change/);
  assert.match(summary('KB-0150'), /Microsoft Teams\. Northstar Label Bridge: Private only\. 2\. Find the active profile/);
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
  assert.equal(tab.toasts.at(-1), 'Finish the bench work before the laptop leaves.');
  assert.equal(tab.machine().network.adapters[2].enabled, false);
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin', 'ci-check.sh'), 'utf8'), /node tests\/hdesk-m09-lakeland-laptop\.test\.js/);
}

const tests = [testEveryStepPassesAndCheckMyWorkIsClean, testPlainLaunchHasNoneOfIt, testPartsArticles, testReloadStaysInLakeland, testLaterTodayWaitsForTheBench, testCiRunsThisFile];
let failed = 0;
for (const test of tests) {
  try { test(); console.log(`ok   ${test.name}`); } catch (error) { failed += 1; console.error(`FAIL ${test.name}\n${error.stack}`); }
}
if (failed) { console.error(`${failed} of ${tests.length} failed`); process.exit(1); }
console.log(`hdesk-m09-lakeland-laptop: all ${tests.length} passed`);
