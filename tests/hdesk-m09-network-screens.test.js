'use strict';
/* Help Desk simulator: Module 9 (key its-04), the Windows network screens and
 * commands (ui/helpdesk.js "Module 9 A+: Windows network screens"): network
 * properties and Metered connection, Cellular, an editable Proxy, DNS server
 * assignment, File Explorer network paths, Wi-Fi join and hidden networks,
 * netstat, pathping, loopback and a flapping link. Added 2026-12-29.
 *
 * Every feature is tried on test-only tickets defined here (HD-99xx, TEST-
 * names), never in ui/helpdesk-data.js. Older tickets must look and answer as
 * before. */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UI = path.join(__dirname, '..', 'ui');
const read = (name) => fs.readFileSync(path.join(UI, name), 'utf8');
// --print-pins=<git ref> computes the pins on another commit's helpdesk.js.
const pinArg = process.argv.find((arg) => arg.startsWith('--print-pins'));
const baseRef = pinArg && pinArg.includes('=') ? pinArg.split('=')[1] : '';
const helpdeskSource = baseRef ? require('node:child_process').execFileSync('git', ['show', `${baseRef}:ui/helpdesk.js`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }) : read('helpdesk.js');
const sha = (text) => crypto.createHash('sha256').update(String(text)).digest('hex');
const FIXED = Date.parse('2026-08-20T08:40:00Z');
class FixedDate extends Date {
  constructor(...args) { if (args.length) super(...args); else super(FIXED); }
  static now() { return FIXED; }
  toLocaleString() { return this.toISOString(); }
  toLocaleDateString() { return this.toISOString().slice(0, 10); }
  toLocaleTimeString() { return this.toISOString().slice(11, 16); }
}
function seededMath() {
  let seed = 11;
  const math = Object.create(Math);
  math.random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  return math;
}
const store = (map = new Map()) => ({ map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) });
function sim({ url = 'https://academy.test/sim/#/helpdesk/tickets', withTest = true, local = store() } = {}) {
  const u = new URL(url);
  const toasts = [];
  const fields = {};
  const ctx = {
    console, URL, URLSearchParams, JSON, Math: seededMath(), Date: FixedDate,
    location: { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash },
    document: { readyState: 'complete', activeElement: null, getElementById: (id) => (Object.prototype.hasOwnProperty.call(fields, id) ? fields[id] : null), addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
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
  if (withTest) addTestData(ctx);
  vm.runInContext(helpdeskSource, ctx, { filename: 'helpdesk.js' });
  const run = (code) => vm.runInContext(code, ctx);
  const j = (value) => JSON.stringify(value);
  return {
    ctx, toasts, run, local,
    // Runs code with form fields set: a string is a value, a boolean a tick.
    fill: (values, code) => {
      Object.entries(values).forEach(([id, value]) => { fields[id] = typeof value === 'boolean' ? { checked: value } : { value }; });
      try { return run(code); } finally { Object.keys(values).forEach((id) => delete fields[id]); }
    },
    open: (id) => { run(`hdSelectTicket(${j(id)})`); return run("VIEWS['helpdesk/ticket']()"); },
    view: (route) => run(`VIEWS[${j(route)}]()`),
    ps: (command) => run(`hdPowerShellOutput(${j(command)})`),
    on: (computer) => run(`hdState.selectedComputer = ${j(computer)}; hdState.machineView = { computer:${j(computer)} }`),
    screen: (computer, screen) => run(`hdOpenMachineScreen(${j(computer)}, ${j(screen)})`),
  };
}

/* ---------- Older shifts, pinned on master at b8d158d (2026-12-29) ----------
 * Guided labs, practice sets and graded shifts with network, proxy, firewall,
 * printer or OneDrive screens: on every computer with machine state, those
 * screens and the typed network lines.
 * Recompute: node tests/hdesk-m09-network-screens.test.js --print-pins=<ref> */
const PIN_SHIFTS = ['coached:its-04-guided', 'practice:its-07', 'coached:its-07-guided', 'coached:its-07-guided-abc', 'practice:its-05','practice:its-02', 'coached:its-02-guided', 'practice:its-06', 'prove:its-04', 'prove:its-07', 'prove:its-05'];
const PIN_ROUTES = ['helpdesk/windows', 'helpdesk/settings-network', 'helpdesk/settings-update', 'helpdesk/onedrive', 'helpdesk/settings-proxy', 'helpdesk/browser-page', 'helpdesk/settings-printers'];
const PIN_COMMANDS = ['Get-Help', 'ping 127.0.0.1', 'netstat -n', 'pathping 10.20.0.10', 'netsta', 'nslookup intranet', 'ipconfig /all', 'ipconfig /release', 'ipconfig /all', 'ipconfig /renew', 'ipconfig /all'];
function shift(name) {
  const [kind, key] = name.split(':');
  if (kind === 'prove') return sim({ url: `https://academy.test/sim/?prove=${key}&student=student-m9n#/helpdesk/tickets`, withTest: false });
  if (kind === 'practice') return sim({ url: `https://academy.test/sim/?practice=${key}&student=stu-1#/helpdesk/tickets`, withTest: false });
  const tab = sim({ withTest: false });
  assert.equal(tab.run(`hdUseTicketSet(${JSON.stringify(key)})`), true);
  return tab;
}
// No ticket on master has a proxy, firewall or metered-pause setting, so one
// test-only computer with them is pinned too: a read-only proxy (with Turn
// Off), a certificate read through it, a firewall and OneDrive.
function readOnlyPins() {
  const tab = sim({ url: SET_URL });
  tab.open('HD-9984');
  tab.on('TEST-LT-94');
  const seen = ['helpdesk/windows', 'helpdesk/settings-proxy', 'helpdesk/firewall', 'helpdesk/onedrive', 'helpdesk/settings-printers'].map((route) => tab.view(route));
  const page = () => { tab.run("hdBrowserVisit('TEST-LT-94', 0)"); return tab.view('helpdesk/browser-page'); };
  seen.push(page());
  tab.run("hdProxyOff('TEST-LT-94')");
  seen.push(page(), tab.view('helpdesk/settings-proxy'), tab.run("JSON.stringify([hdState.machines['TEST-LT-94'], hdTicketById('HD-9984').consoleState.actions.map((a) => a.id)])"));
  return sha(seen.join('\n'));
}
function pinsOf(name) {
  if (name === 'test:read-only') return readOnlyPins();
  const tab = shift(name);
  const computers = [...new Set([tab.run('hdState.selectedComputer'), ...tab.run('Object.keys(hdState.machines || {})')])];
  const seen = [];
  for (const computer of computers) {
    tab.on(computer);
    for (const route of PIN_ROUTES) seen.push(tab.view(route));
    const adapters = JSON.parse(tab.run(`JSON.stringify(((hdMachine(${JSON.stringify(computer)}) || {}).network || {}).adapters || [])`));
    for (const adapter of adapters) {
      for (const panel of ['hardware', 'wifi', 'known', 'edit']) {
        tab.run(`hdState.machineView = { computer:${JSON.stringify(computer)}, panel:'${panel}', adapter:${JSON.stringify(adapter.name)} }`);
        seen.push(tab.view('helpdesk/settings-network'));
      }
    }
    tab.on(computer);
    for (const command of PIN_COMMANDS) seen.push(tab.ps(command));
    seen.push(tab.run(`JSON.stringify((hdState.machines || {})[${JSON.stringify(computer)}] || null)`));
  }
  return sha(seen.join('\n'));
}
const PINNED = {
  'coached:its-04-guided': 'a193bd337dad5369df44625da7f18f2612d8bbe0e168671487c57f19a3517e9e',
  'practice:its-07': 'efaafbf9bd2ad9b0a32afd7b78cee153d462ee665fe065d0e60f5e6cb3041ee1',
  'coached:its-07-guided': 'b939441f6686dfe1b8fbb61b3765ad85ffecd3c531fdb22e51ab1055410f2bf5',
  'coached:its-07-guided-abc': 'f100689dfc285cd99cfa39a81cc869b4331d1a2005e3a1805ecead066eb8a7e0',
  'practice:its-05': '37560f494b2bbb30626ac6052400f881a4899061491b62f5de0eb3d236e91364',
  'practice:its-02': '5263e08ebd4972ab8e19d4391dfcd6ab18a1beeb17339298dbcdb55ab06b94bb',
  'coached:its-02-guided': 'baef5389ee8d78c624040b96fb882d1cfac696a34f94dc677d2968b945358da9',
  'practice:its-06': '8df18d5442b3303fb11fd38dece266bb2b96ff2a0af798e9ed4db2caa6c973d7',
  // prove:its-04 re-pinned 2027-01-01: Module 9's graded ticket, version 2.
  'prove:its-04': '06c8fbf000ada75b4f8f7fb536e4d9bacaa64f220fd4f9be4cd5a7991a3ce30c',
  // prove:its-07 re-pinned 2026-12-29: Module 6's graded ticket, version 2.
  'prove:its-07': 'faa77f65e8ad612f915cc178a4aec2365ce93e50276264d26a1c8fbcdb1cf938',
  'prove:its-05': 'a82b25e721a85594f9d291b0dfb0855c2bb2de497a41ab7deb4b522e0f478e2f',
  'test:read-only': '944ec93680fbdb3afa961f3f7a260467dc11c7291eebce38ae648bec54239436',
};
function testOldShiftsUnchanged() {
  for (const name of [...PIN_SHIFTS, 'test:read-only']) assert.equal(pinsOf(name), PINNED[name], `${name} unchanged`);
}

/* ---------- Test-only tickets, a set and a Prove shift ---------- */
const base = (spec) => ({
  department: 'Operations', category: 'Incident', subcategory: 'General', priority: 'P4', businessImpact: '', sla: '',
  createdMinutesAgo: 10, symptoms: [], logs: [], systemState: [], plausibleCauses: [], correctPath: [],
  hiddenRootCause: '', expectedResolution: '', escalationCriteria: [], ownSet: true, ...spec,
});
const PC = (name, user) => ({ name, user, os: 'Windows 11 Enterprise 24H2', ip: '10.20.10.188', ou: 'OU=Operations,OU=Workstations', trust: 'Healthy', bitlocker: 'Protected', lastSeen: '1 minute ago', health: 'Healthy' });
const lease = (address, gateway, dns = ['10.20.0.10']) => ({ address, mask: '255.255.255.0', gateway, dnsServers: dns, dhcpServer: gateway, leaseDays: 8 });
const wired = (more = {}) => {
  const given = lease('10.20.10.188', '10.20.10.1');
  return { kind: 'Ethernet', name: 'Ethernet', description: 'TEST Ethernet', mac: '00-00-5E-00-53-01', media: 'Connected', ip: { dhcp: true, ...given }, lease: given, ...more };
};
const range = (ssid, more = {}) => ({ ssid, security: 'WPA2-Personal', lease: lease('192.168.8.40', '192.168.8.1', ['192.168.8.1']), ...more });
const MACHINES = {
  // A laptop with every new screen, on the office cable.
  'TEST-LT-91': {
    commandLine: true,
    network: {
      pages: true, dnsAssignment: true, loopback: true, pathping: true,
      connections: [{ remote: '10.20.0.50:443', state: 'ESTABLISHED' }, { remote: '10.20.0.50:443', state: 'TIME_WAIT' },
        { remote: '10.20.0.30:445', state: 'ESTABLISHED', after: 'share:\\\\ns-file01\\operations' }],
      adapters: [wired(), {
        kind: 'Wi-Fi', name: 'Wi-Fi', description: 'TEST Wireless', mac: '00-00-5E-00-53-02', media: 'Disconnected', ip: { dhcp: true },
        wifi: {
          ssid: '', known: [{ ssid: 'TEST-Phone', security: 'WPA2-Personal' }],
          networks: [range('TEST-Guest', { proxy: 'proxy.test.example:8080' }), range('TEST-Hidden', { security: 'WPA3-Personal', hidden: true }), range('TEST-Phone', { metered: true })],
        },
      }],
    },
    updates: { checkButton: true, history: [], available: { name: 'TEST update', kb: 'KB0000000' } },
    oneDrive: { root: 'C:\\Users\\mchen\\OneDrive - Northstar', storageUsed: 10, files: [], pauseOnMetered: true },
    cellular: { on: false, metered: false, plan: '10 GB a month' },
    explorer: { paths: {
      '\\\\NS-FILE01\\Operations': { folders: ['Returns'] },
      '\\\\NS-FILE01\\Operations\\Returns': { files: ['TEST-Returns.xlsx'] },
      '\\\\NS-PRINT01': { printers: ['TEST-LJ01'] },
      '\\\\TEST-GONE\\Share': { files: [] },
    } },
    printers: ['TEST Old printer'], printerControls: true, printerStatus: { 'TEST Old printer': 'Offline' }, defaultPrinter: 'TEST Old printer',
    proxy: { on: false, editable: true, bypass: '' },
    browser: { sites: [{ url: 'www.example.com', title: 'TEST public page', text: 'TEST public' }, { url: 'intranet.northstar.example', title: 'TEST intranet', text: 'TEST inside' }] },
  },
  // A flapping link, a wrong typed address and a second adapter on one cable.
  'TEST-WS-92': {
    commandLine: true,
    network: {
      pathping: true, connections: [],
      adapters: [wired({ flapping: { lost: 22 } })],
    },
  },
  'TEST-WS-93': {
    commandLine: true,
    network: {
      loopback: true,
      adapters: [
        { kind: 'Ethernet', name: 'Ethernet', media: 'Connected', selfUnreachable: true, ip: { dhcp: false, address: '10.20.30.75', mask: '255.255.255.0', gateway: '10.20.30.1', dnsServers: ['10.20.0.10'] }, lease: lease('10.20.10.188', '10.20.10.1') },
        { kind: 'Ethernet', name: 'Ethernet 3', media: 'Connected', onLink: { '192.168.50.20': [9100] }, ip: { dhcp: true, address: '169.254.10.20', mask: '255.255.0.0', gateway: '', dnsServers: [] } },
      ],
    },
  },
  // Another module's ticket: a network and a read-only proxy, no new key.
  'TEST-LT-94': {
    commandLine: true, network: { adapters: [wired()] }, proxy: { on: true, server: 'proxy.test.example', port: 3128 },
    browser: { sites: [{ url: 'www.example.com', title: 'TEST public page', text: 'TEST public', certificate: { issuedBy: 'TEST CA', valid: true }, certificateThroughProxy: { issuedBy: 'TEST proxy CA', valid: false } }] },
    firewall: { active: 'private', profiles: { private: true }, apps: [{ name: 'TEST App', private: true }], canChange: [] },
    oneDrive: { root: 'C:\\Users\\mchen\\OneDrive - Northstar', storageUsed: 10, files: [] },
    printers: ['TEST Old printer'],
  },
};
const ticketFor = (id, computer, extra) => base({ id, number: `INC00${id.slice(3)}`, requester: 'Maya Chen', createdAt: '2026-08-20T08:55:00Z', description: `TEST ${computer}`, console: { machines: { [computer]: MACHINES[computer] }, ...extra } });
const TICKETS = [
  ticketFor('HD-9981', 'TEST-LT-91'),
  ticketFor('HD-9982', 'TEST-WS-92', { now: '2026-08-20T11:10:00Z', actions: [
    { id: 'later-today', text: 'TEST later today', clock: '2026-08-20T14:00:00Z', machine: [{ computer: 'TEST-WS-92', path: ['network', 'connections'], value: [{ remote: '10.20.0.50:443' }] }] },
    { id: 'spare-jack', text: 'TEST move to the spare jack', link: { computer: 'TEST-WS-92', adapter: 'Ethernet', steady: true, jack: 'B12' } },
  ] }),
  ticketFor('HD-9983', 'TEST-WS-93'),
  ticketFor('HD-9984', 'TEST-LT-94'),
];
const SETS = { 'test-m9n': { title: 'Test network screens', tickets: TICKETS.map((t) => t.id), now: '2026-08-20T11:10:00Z', computers: Object.keys(MACHINES).map((name) => PC(name, 'Maya Chen')) } };
function addTestData(ctx) {
  ctx.__test = { tickets: TICKETS, sets: SETS, machine: MACHINES['TEST-LT-91'], pc: PC('TEST-LT-91', 'Maya Chen') };
  vm.runInContext(`__test.tickets.forEach((t) => HD_TICKET_TEMPLATES.push(hdTicket(JSON.parse(JSON.stringify(t)))));
    Object.assign(HD_PRACTICE_SETS, JSON.parse(JSON.stringify(__test.sets)));
    HD_PROVE_SHIFTS['test-m9n'] = { ...JSON.parse(JSON.stringify(HD_PROVE_SHIFTS['its-04'])), labKey:'lab-test-m9n-prove', machineTools:true, selectedComputer:'TEST-LT-91',
      computers:[JSON.parse(JSON.stringify(__test.pc))], machines:{ 'TEST-LT-91':JSON.parse(JSON.stringify(__test.machine)) } };`, ctx);
}
const SET_URL = 'https://academy.test/sim/?practice=test-m9n&student=stu-1#/helpdesk/tickets';
function onTicket(id, local) { const tab = sim({ url: SET_URL, local }); tab.open(id); return tab; }
const json = (tab, code) => JSON.parse(tab.run(`JSON.stringify(${code})`));
const machine = (tab, name) => json(tab, `hdMachine(${JSON.stringify(name)})`);
const actions = (tab, id) => json(tab, `(hdTicketById(${JSON.stringify(id)}).consoleState || { actions:[] }).actions`);
const ids = (tab, id) => actions(tab, id).map((a) => a.id);
const count = (tab, id, action) => ids(tab, id).filter((item) => item === action).length;
function network(tab, computer, view) {
  tab.run(`hdState.machineView = ${JSON.stringify({ computer, ...view })}`);
  return tab.view('helpdesk/settings-network');
}
const LT = 'TEST-LT-91';

// The new buttons and tools show only where their keys are.
function testSwitches() {
  const tab = onTicket('HD-9981');
  tab.on(LT);
  const home = tab.view('helpdesk/windows');
  for (const screen of ['settings-cellular', 'network-explorer']) assert.match(home, new RegExp(`data-hd-tools="${screen}"`), screen);
  const list = network(tab, LT, {});
  for (const hook of ['data-hd-net-page', 'data-hd-net-dns', 'data-hd-net-available']) assert.match(list, new RegExp(hook), hook);
  // printerControls alone opens Printers & scanners from the Desktop.
  tab.on(LT);
  assert.match(tab.view('helpdesk/windows'), /#\/helpdesk\/settings-printers/);
  const old = onTicket('HD-9984');
  old.on('TEST-LT-94');
  assert.doesNotMatch(old.view('helpdesk/windows'), /settings-cellular|network-explorer/);
  assert.doesNotMatch(network(old, 'TEST-LT-94', {}), /data-hd-net-page|data-hd-net-dns|data-hd-net-available|data-hd-net-flap/);
  assert.match(old.view('helpdesk/settings-proxy'), /data-hd-proxy-off/);
  assert.doesNotMatch(old.view('helpdesk/settings-proxy'), /hd-proxy-server/);
  for (const screen of ['settings-cellular', 'network-explorer']) assert.match(old.view(`helpdesk/${screen}`), /Open a computer from a ticket/, `${screen} off`);
  assert.match(old.ps('netstat -n'), /outside this training shell/);
  assert.match(old.ps('pathping 10.20.0.10'), /outside this training shell/);
  assert.doesNotMatch(old.ps('Get-Help'), /netstat|pathping/);
}

function testProfileAndMetered() {
  const local = store();
  const tab = onTicket('HD-9981', local);
  tab.on(LT);
  tab.run(`hdNetPanel('${LT}', 'page', 'Ethernet')`);
  assert.match(tab.view('helpdesk/settings-network'), /data-hd-net-profile="Public" checked/);
  assert.ok(machine(tab, LT).seen.includes('net-page:Ethernet'));
  tab.run(`hdNetConnectionSet('${LT}', 'Ethernet', '', 'profile', 'Private')`);
  tab.run(`hdNetConnectionSet('${LT}', 'Ethernet', '', 'profile', 'Private')`);
  assert.equal(count(tab, 'HD-9981', 'network-profile'), 1, 'logged once');
  // Before: the update installs and OneDrive is up to date.
  assert.match(tab.view('helpdesk/onedrive'), /Up to date/);
  tab.run(`hdNetConnectionSet('${LT}', 'Ethernet', '', 'metered', true)`);
  assert.match(tab.view('helpdesk/settings-update'), /data-hd-update-status="metered"/);
  assert.match(tab.view('helpdesk/onedrive'), /Sync paused: metered network/);
  tab.run(`hdWinCheckWindowsUpdate('${LT}')`);
  assert.ok(machine(tab, LT).updates.available, 'nothing downloads while metered');
  // A reload keeps the switch.
  const again = onTicket('HD-9981', local);
  again.on(LT);
  assert.match(network(again, LT, { panel: 'page', adapter: 'Ethernet' }), /data-hd-net-metered checked/);
  again.run(`hdNetConnectionSet('${LT}', 'Ethernet', '', 'metered', false)`);
  assert.match(again.view('helpdesk/onedrive'), /Syncing/);
  again.run(`hdWinCheckWindowsUpdate('${LT}')`);
  assert.equal(machine(again, LT).updates.available, null);
  assert.deepEqual(ids(again, 'HD-9981').filter((id) => id.startsWith('metered')), ['metered-on', 'metered-off']);
}

function testWifiJoin() {
  const local = store();
  const tab = onTicket('HD-9981', local);
  tab.on(LT);
  const available = network(tab, LT, { panel: 'available', adapter: 'Wi-Fi' });
  assert.match(available, /data-hd-net-range="TEST-Guest"/);
  assert.doesNotMatch(available, /TEST-Hidden|type="password"/);
  // The wrong security type fails; the right one joins.
  tab.fill({ 'hd-wifi-name': 'TEST-Hidden', 'hd-wifi-security': 'WPA2-Personal' }, `hdNetAddHidden(null, '${LT}', 'Wi-Fi')`);
  assert.match(tab.view('helpdesk/settings-network'), /Can’t connect to this network\./);
  tab.fill({ 'hd-wifi-name': 'TEST-Hidden', 'hd-wifi-security': 'WPA3-Personal' }, `hdNetAddHidden(null, '${LT}', 'Wi-Fi')`);
  const wifi = () => machine(tab, LT).network.adapters[1];
  assert.equal(wifi().wifi.ssid, 'TEST-Hidden');
  assert.equal(wifi().ip.address, '192.168.8.40');
  assert.deepEqual(wifi().wifi.known.map((item) => item.ssid), ['TEST-Phone', 'TEST-Hidden']);
  assert.match(tab.view('helpdesk/settings-network'), /data-hd-net-page="TEST-Hidden"/);
  tab.run(`hdNetConnectionSet('${LT}', 'Wi-Fi', 'TEST-Hidden', 'profile', 'Private')`);
  assert.deepEqual(ids(tab, 'HD-9981').filter((id) => id.startsWith('wifi')), ['wifi-connect-failed', 'wifi-connect']);
  // A known network in range has Connect and its own page.
  const known = network(tab, LT, { panel: 'known', adapter: 'Wi-Fi' });
  assert.match(known, /aria-label="Connect to TEST-Phone"/);
  assert.match(known, /aria-label="Properties: TEST-Phone"/);
  tab.run(`hdNetJoin('${LT}', 'Wi-Fi', 'TEST-Phone')`);
  assert.equal(wifi().wifi.known[0].metered, undefined, 'a saved network keeps its own setting');
  tab.run(`hdNetPanel('${LT}', 'page', 'Wi-Fi', 'TEST-Hidden')`);
  assert.match(tab.view('helpdesk/settings-network'), /data-hd-net-profile="Private" checked/);
  const again = onTicket('HD-9981', local);
  assert.equal(machine(again, LT).network.adapters[1].wifi.ssid, 'TEST-Phone');
}

function testDnsAssignment() {
  const local = store();
  const tab = onTicket('HD-9981', local);
  tab.on(LT);
  const dns = () => machine(tab, LT).network.adapters[0].ip;
  tab.fill({ 'hd-net-dns-mode': 'manual', 'hd-net-dns1': 'nonsense', 'hd-net-dns2': '' }, `hdNetSaveDns(null, '${LT}', 'Ethernet')`);
  assert.match(tab.view('helpdesk/settings-network'), /Enter a valid IPv4 address\./);
  tab.fill({ 'hd-net-dns-mode': 'manual', 'hd-net-dns1': '8.8.8.8', 'hd-net-dns2': '' }, `hdNetSaveDns(null, '${LT}', 'Ethernet')`);
  assert.match(tab.view('helpdesk/settings-network'), /data-hd-net-prop="DNS server assignment">Manual/);
  assert.match(tab.ps('ipconfig /all'), /DHCP Enabled\. [ .]*: Yes[\s\S]*DNS Servers [ .]*: 8\.8\.8\.8/);
  assert.match(tab.ps('nslookup ns-app01'), /Non-existent domain/);
  tab.ps('ipconfig /release');
  tab.ps('ipconfig /renew');
  assert.deepEqual(dns().dnsServers, ['8.8.8.8'], 'a typed server survives a renew');
  const again = onTicket('HD-9981', local);
  assert.equal(machine(again, LT).network.adapters[0].ip.dnsManual, true);
  tab.fill({ 'hd-net-dns-mode': 'dhcp' }, `hdNetSaveDns(null, '${LT}', 'Ethernet')`);
  assert.deepEqual(dns().dnsServers, ['10.20.0.10']);
  assert.equal(dns().dnsManual, undefined);
  assert.equal(count(tab, 'HD-9981', 'dns-settings'), 2);
  tab.ps('ipconfig /flushdns');
  assert.match(tab.ps('nslookup ns-app01'), /Address: +10\.20\.0\.50/);
}

function testProxy() {
  const tab = onTicket('HD-9981');
  tab.on(LT);
  const page = (url) => { tab.run(`hdBrowserVisit('${LT}', ${url === 'www.example.com' ? 0 : 1})`); return tab.view('helpdesk/browser-page'); };
  const save = (on, server, port, bypass) => tab.fill({ 'hd-proxy-on': on, 'hd-proxy-server': server, 'hd-proxy-port': port, 'hd-proxy-bypass': bypass }, `hdProxySave('${LT}')`);
  assert.match(tab.view('helpdesk/settings-proxy'), /hd-proxy-server/);
  assert.match(page('www.example.com'), /TEST public/);
  save(true, '', '', '');
  assert.match(tab.toasts.join(), /Enter a proxy address/);
  // A proxy the office network doesn't need breaks pages, except skipped ones.
  save(true, 'proxy.test.example', '8080', '*.northstar.example');
  assert.match(page('www.example.com'), /There is something wrong with the proxy server\./);
  assert.match(page('intranet.northstar.example'), /TEST inside/);
  // On the network that needs it, the right address and port work.
  tab.run(`hdNetJoin('${LT}', 'Wi-Fi', 'TEST-Guest')`);
  tab.run(`hdNetAdapterNamed(hdFeatureMachine('${LT}'), 'Ethernet').media = 'Disconnected'`);
  assert.match(page('www.example.com'), /TEST public/);
  save(false, 'proxy.test.example', '8080', '*.northstar.example');
  assert.match(page('www.example.com'), /This site can’t be reached/);
  assert.deepEqual(ids(tab, 'HD-9981').filter((id) => id.startsWith('proxy')), ['proxy-set', 'proxy-on', 'proxy-off']);
}

function testCellular() {
  const local = store();
  const tab = onTicket('HD-9981', local);
  tab.screen(LT, 'settings-cellular');
  assert.match(tab.view('helpdesk/settings-cellular'), /Built-in cellular[\s\S]*Off[\s\S]*10 GB a month/);
  tab.run(`hdCellularSet('${LT}', 'on', true)`);
  tab.run(`hdCellularSet('${LT}', 'metered', true)`);
  const again = onTicket('HD-9981', local);
  again.on(LT);
  assert.match(again.view('helpdesk/settings-cellular'), /Connected, metered/);
  again.run(`hdCellularSet('${LT}', 'metered', false)`);
  again.run(`hdCellularSet('${LT}', 'on', false)`);
  assert.deepEqual(ids(again, 'HD-9981'), ['cellular-on', 'metered-on', 'metered-off', 'cellular-off']);
}

function testExplorer() {
  const local = store();
  const tab = onTicket('HD-9981', local);
  tab.screen(LT, 'network-explorer');
  const view = () => tab.view('helpdesk/network-explorer');
  const go = (typed) => { tab.fill({ 'hd-explorer-path': typed }, `hdExplorerGo(null, '${LT}')`); return view(); };
  assert.match(view(), /No network drives/);
  assert.match(go('Operations'), /Type a network path/);
  assert.match(go('\\\\TEST-GONE\\Share'), /The network path was not found\./);
  assert.match(go('\\\\NS-FILE01\\Nope'), /Windows cannot find/);
  assert.match(go('\\\\ns-file01\\operations\\'), /data-hd-explorer-folder="Returns"/);
  assert.match(tab.ps('netstat -n'), /10\.20\.0\.30:445 +ESTABLISHED/);
  // Map, then disconnect.
  tab.fill({ 'hd-map-letter': 'R', 'hd-map-path': '\\\\ns-file01\\operations\\returns', 'hd-map-reconnect': true }, `hdExplorerMap(null, '${LT}')`);
  const again = onTicket('HD-9981', local);
  assert.deepEqual(machine(again, LT).netDrives, [{ letter: 'R', path: '\\\\NS-FILE01\\Operations\\Returns', reconnect: true }]);
  again.screen(LT, 'network-explorer');
  again.run(`hdExplorerView('${LT}', {})`);
  assert.match(again.view('helpdesk/network-explorer'), /data-hd-drive="R"/);
  again.run(`hdExplorerDisconnect('${LT}', 'R')`);
  assert.deepEqual(machine(again, LT).netDrives, []);
  // A shared printer, then default, test page and remove.
  go('\\\\NS-PRINT01');
  tab.run(`hdExplorerConnect('${LT}', '\\\\\\\\NS-PRINT01', 'TEST-LJ01')`);
  assert.deepEqual(machine(tab, LT).printers, ['TEST Old printer', '\\\\NS-PRINT01\\TEST-LJ01']);
  const printers = () => tab.view('helpdesk/settings-printers');
  assert.match(printers(), /TEST Old printer<\/strong> <span class="muted">Offline/);
  const name = '\\\\\\\\NS-PRINT01\\\\TEST-LJ01';
  tab.run(`hdPrinterDo('${LT}', 'TEST Old printer', 'test')`);
  tab.run(`hdPrinterDo('${LT}', '${name}', 'test')`);
  tab.run(`hdPrinterDo('${LT}', '${name}', 'default')`);
  tab.run(`hdPrinterDo('${LT}', 'TEST Old printer', 'remove')`);
  assert.match(tab.toasts.join(' '), /didn’t print[\s\S]*Test page sent/);
  assert.equal(machine(tab, LT).defaultPrinter, '\\\\NS-PRINT01\\TEST-LJ01');
  assert.deepEqual(machine(tab, LT).printers, ['\\\\NS-PRINT01\\TEST-LJ01']);
  for (const id of ['printer-connected', 'test-page', 'default-printer-set', 'printer-removed']) assert.ok(ids(tab, 'HD-9981').includes(id), id);
}

function testCommands() {
  const tab = onTicket('HD-9981');
  tab.on(LT);
  const netstat = tab.ps('netstat -n');
  assert.equal(netstat.match(/10\.20\.0\.50:443/g).length, 2);
  assert.match(netstat, /TIME_WAIT/);
  assert.doesNotMatch(netstat, /:445/, 'not before the folder is opened');
  assert.match(tab.ps('ping 127.0.0.1'), /Reply from 127\.0\.0\.1: bytes=32 time<1ms TTL=128/);
  assert.ok(machine(tab, LT).seen.includes('ping:127.0.0.1'));
  assert.match(tab.ps('Get-Help'), /netstat -n, pathping/);
  assert.match(tab.ps('netsta'), /netstat/);
}

// A link that goes up and down, the spare jack, and Later Today.
function testFlappingAndLater() {
  const tab = onTicket('HD-9982');
  tab.on('TEST-WS-92');
  assert.match(network(tab, 'TEST-WS-92', {}), /data-hd-net-flap/);
  assert.match(tab.ps('ping 10.20.10.1 -n 20'), /Received = 16, Lost = 4 \(20% loss\)/);
  assert.match(tab.ps('ping 10.20.10.1'), /Received = 3, Lost = 1 \(25% loss\)/);
  const hops = tab.ps('pathping ns-app01.northstar.example');
  assert.match(hops, /1 +1ms +22\/ 100 = 22% +0\/ 100 = +0% +10\.20\.10\.1/);
  assert.match(hops, /2 +2ms +22\/ 100 = 22% +0\/ 100 = +0% +ns-app01\.northstar\.example \[10\.20\.0\.50\]/);
  assert.doesNotMatch(tab.ps('netstat -n'), /:443/);
  tab.run("hdConsoleAction('HD-9982', 'later-today')");
  assert.match(tab.ps('netstat -n'), /10\.20\.0\.50:443/);
  assert.equal(tab.run("hdShiftNow(hdTicketById('HD-9982')).toISOString()"), '2026-08-20T14:00:00.000Z');
  tab.run("hdConsoleAction('HD-9982', 'spare-jack')");
  assert.equal(count(tab, 'HD-9982', 'cable-moved'), 1);
  assert.match(tab.ps('ping 10.20.10.1 -n 20'), /Lost = 0 \(0% loss\)/);
  assert.doesNotMatch(network(tab, 'TEST-WS-92', {}), /data-hd-net-flap/);
}

function testOwnAddressAndOneCable() {
  const tab = onTicket('HD-9983');
  tab.on('TEST-WS-93');
  assert.match(tab.ps('ping 10.20.30.1'), /Reply from 10\.20\.30\.75: Destination host unreachable\./);
  assert.match(tab.ps('ping 127.0.0.1'), /Reply from 127\.0\.0\.1/);
  // The second adapter is typed by hand, with no gateway or DNS server.
  assert.doesNotMatch(tab.ps('ping 192.168.50.20'), /Reply from 192\.168\.50\.20/);
  const save = (adapter, fields) => tab.fill({ 'hd-net-mode': 'manual', 'hd-net-ip': '', 'hd-net-mask': '', 'hd-net-gw': '', 'hd-net-dns1': '', 'hd-net-dns2': '', ...fields }, `hdNetSaveIp(null, 'TEST-WS-93', '${adapter}')`);
  save('Ethernet 3', { 'hd-net-ip': '192.168.50.10', 'hd-net-mask': '255.255.255.0' });
  assert.match(tab.ps('ping 192.168.50.20'), /Reply from 192\.168\.50\.20: bytes=32/);
  // Setting the first adapter back to Automatic restores the office network.
  save('Ethernet', { 'hd-net-mode': 'dhcp' });
  tab.ps('ipconfig /renew');
  assert.match(tab.ps('ping 10.20.10.1'), /Received = 4/);
  assert.match(tab.ps('ping 192.168.50.20'), /Reply from 192\.168\.50\.20: bytes=32/);
}

// Runs the onclick of the button whose tag matches, as the browser would.
function click(tab, html, pattern) {
  const tag = (html.match(/<button[^>]*>/g) || []).find((item) => pattern.test(item));
  assert.ok(tag, `button ${pattern}`);
  const code = /onclick="([^"]*)"/.exec(tag)[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  tab.run(code);
}
// Names with backslashes and apostrophes survive the trip through the markup.
function testRenderedButtons() {
  const tab = onTicket('HD-9981');
  tab.screen(LT, 'network-explorer');
  const explorer = () => tab.view('helpdesk/network-explorer');
  tab.fill({ 'hd-explorer-path': '\\\\NS-FILE01\\Operations' }, `hdExplorerGo(null, '${LT}')`);
  click(tab, explorer(), /aria-label="Open Returns"/);
  assert.match(explorer(), /TEST-Returns\.xlsx/);
  tab.fill({ 'hd-explorer-path': '\\\\NS-PRINT01' }, `hdExplorerGo(null, '${LT}')`);
  click(tab, explorer(), /aria-label="Connect TEST-LJ01"/);
  assert.ok(machine(tab, LT).printers.includes('\\\\NS-PRINT01\\TEST-LJ01'));
  click(tab, tab.view('helpdesk/settings-printers'), /aria-label="Set as Default: \\\\NS-PRINT01/);
  assert.equal(machine(tab, LT).defaultPrinter, '\\\\NS-PRINT01\\TEST-LJ01');
  tab.run(`hdNetAdapterNamed(hdFeatureMachine('${LT}'), 'Wi-Fi').wifi.known.push({ ssid:"TEST user's iPhone", security:'WPA2-Personal' })`);
  click(tab, network(tab, LT, { panel: 'known', adapter: 'Wi-Fi' }), /aria-label="Properties: TEST user/);
  assert.match(tab.view('helpdesk/settings-network'), /data-hd-net-page="TEST user(&#39;|')s iPhone"/);
}

// The new screens agree with the prompt, Devices and Printers and the queue.
function testSharedState() {
  const tab = onTicket('HD-9981');
  tab.screen(LT, 'network-explorer');
  tab.fill({ 'hd-map-letter': 'R', 'hd-map-path': '\\\\NS-FILE01\\Operations', 'hd-map-reconnect': true }, `hdExplorerMap(null, '${LT}')`);
  tab.run(`hdCmdShell(hdFeatureMachine('${LT}')).cwd = 'R:\\\\Returns'`);
  tab.run(`hdExplorerDisconnect('${LT}', 'R')`);
  assert.equal(machine(tab, LT).shell.cwd, '');
  const old = 'TEST Old printer';
  tab.run(`Object.assign(hdFeatureMachine('${LT}'), { devicesPrinters:{ printers:['${old}'], default:'' }, printerStatus:{}, printQueues:{ '${old}':{ paused:true, jobs:[] } } })`);
  tab.run(`hdPrinterDo('${LT}', '${old}', 'test')`);
  assert.match(tab.toasts.join(' '), /didn’t print/);
  tab.run(`hdFeatureMachine('${LT}').defaultPrinter = ''; hdPrinterDo('${LT}', '${old}', 'default')`);
  assert.equal(machine(tab, LT).devicesPrinters.default, old);
  assert.match(tab.view('helpdesk/settings-printers'), /✓ Default/);
}

// A student who maps the folder without browsing there has connected to it.
function testMapConnects() {
  const tab = onTicket('HD-9981');
  tab.screen(LT, 'network-explorer');
  assert.doesNotMatch(tab.ps('netstat -n'), /:445/);
  tab.fill({ 'hd-map-letter': 'R', 'hd-map-path': '\\\\NS-FILE01\\Operations', 'hd-map-reconnect': true }, `hdExplorerMap(null, '${LT}')`);
  assert.match(tab.ps('netstat -n'), /10\.20\.0\.30:445/);
}

// A graded shift shows a screen on every computer once any of its own has it.
function testProveShift() {
  const tab = sim({ url: 'https://academy.test/sim/?prove=test-m9n&student=student-m9n#/helpdesk/tickets' });
  tab.on(LT);
  const home = tab.view('helpdesk/windows');
  for (const screen of ['settings-cellular', 'network-explorer']) assert.match(home, new RegExp(`data-hd-tools="${screen}"`), screen);
  tab.run(`hdNetPanel('${LT}', 'page', 'Ethernet')`);
  assert.match(tab.view('helpdesk/settings-network'), /Network profile type/);
  // Opening a shared folder is recorded for the instructor.
  tab.screen(LT, 'network-explorer');
  tab.fill({ 'hd-explorer-path': '\\\\NS-FILE01\\Operations' }, `hdExplorerGo(null, '${LT}')`);
  assert.match(tab.run('JSON.stringify(hdState.prove)'), /share:TEST-LT-91:/);
  // A second computer of the shift, with none of the keys, offers the same
  // buttons and commands, so neither points at the case.
  tab.run(`HD_PROVE.shift.machines['TEST-WS-95'] = hdState.machines['TEST-WS-95'] = ${JSON.stringify({ commandLine: true, network: { adapters: [wired()] } })};
    HD_PROVE.shift.computers.push(${JSON.stringify(PC('TEST-WS-95', 'Maya Chen'))})`);
  tab.on('TEST-WS-95');
  const other = tab.view('helpdesk/windows');
  for (const screen of ['settings-cellular', 'network-explorer']) {
    assert.match(other, new RegExp(`data-hd-tools="${screen}"`), screen);
    assert.match(tab.view(`helpdesk/${screen}`), /Nothing to show on this computer\./);
  }
  assert.match(tab.ps('netstat -n'), /Proto +Local Address/);
  assert.match(tab.ps('pathping 10.20.10.1'), /Trace complete\./);
  assert.match(tab.ps('ping 127.0.0.1'), /Reply from 127\.0\.0\.1: bytes=32 time<1ms/);
}

function run() {
  if (pinArg) {
    console.log(JSON.stringify(Object.fromEntries([...PIN_SHIFTS, 'test:read-only'].map((name) => [name, pinsOf(name)])), null, 1));
    return;
  }
  testOldShiftsUnchanged();
  testSwitches();
  testProfileAndMetered();
  testWifiJoin();
  testDnsAssignment();
  testProxy();
  testCellular();
  testExplorer();
  testCommands();
  testFlappingAndLater();
  testOwnAddressAndOneCable();
  testRenderedButtons();
  testMapConnects();
  testSharedState();
  testProveShift();
  console.log('hdesk-m09-network-screens: ok');
}
run();
