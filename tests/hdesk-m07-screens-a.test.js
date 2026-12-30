'use strict';
/* Help Desk simulator: Module 7 (key its-05), the screens on a user's PC
 * (ui/helpdesk.js "Module 7: screens on a user's PC"): Firewall & network
 * protection, Sign-in options, the User Account Control prompt, BitLocker
 * Drive Encryption, file Properties, File History, the Windows Security
 * additions, a local account for whoami and ticket actions that change a
 * computer.
 *
 * Every feature is tried on test-only tickets and sets defined here (HD-99xx,
 * TEST- names), never in ui/helpdesk-data.js. No Module 7 content. Older
 * tickets and graded shifts must look and answer as before. */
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

/* ---------- Older shifts, pinned on master at 1db961d ----------
 * two graded shifts and two guided labs (PIN_SHIFTS):
 * on every computer with machine state, the Windows Desktop, each Windows
 * Security tab, Local Users and Groups, OneDrive and the typed lines.
 * Recompute: node tests/hdesk-m07-screens-a.test.js --print-pins=<ref> */
const PIN_SHIFTS = ['prove:its-05', 'prove:its-07', 'coached:its-03-guided', 'coached:its-07-guided'];
const PIN_PAGES = [
  ...['home', 'virus-threat', 'protection-history', 'allowed-threats'].map((tab) => ['windows-security', tab]),
  ['local-users', 'users'], ['local-users', 'groups'], ['onedrive', 'status'],
];
const PIN_COMMANDS = ['hostname', 'whoami', 'whoami /groups', 'gpresult /r', 'Get-MpComputerStatus', 'Get-Help'];
function shift(name) {
  const [kind, key] = name.split(':');
  if (kind === 'prove') return sim({ url: `https://academy.test/sim/?prove=${key}&student=student-m7a#/helpdesk/tickets`, withTest: false });
  const tab = sim({ withTest: false });
  assert.equal(tab.run(`hdUseTicketSet(${JSON.stringify(key)})`), true);
  return tab;
}
function pinsOf(name) {
  const tab = shift(name);
  const computers = [...new Set([tab.run('hdState.selectedComputer'), ...tab.run('Object.keys(hdState.machines || {})')])];
  const seen = [];
  for (const computer of computers) {
    tab.on(computer);
    seen.push(tab.view('helpdesk/windows'));
    for (const [route, page] of PIN_PAGES) {
      tab.run(`hdState.machineView = { computer:${JSON.stringify(computer)}, tab:'${page}' }`);
      seen.push(tab.view(`helpdesk/${route}`));
    }
    tab.on(computer);
    for (const command of PIN_COMMANDS) seen.push(tab.ps(command));
  }
  return sha(seen.join('\n'));
}
if (pinArg) {
  console.log(JSON.stringify(Object.fromEntries(PIN_SHIFTS.map((name) => [name, pinsOf(name)])), null, 1));
  process.exit(0);
}
const PINNED = {
  'prove:its-05': '77c812335776c384f7c4a35e216d992e02fa5ef5e5ee7c1d08e40d7039d2dbd6',
  // prove:its-07 re-pinned 2026-12-29: Module 6's graded ticket, version 2.
  'prove:its-07': 'b1bd1024a6d147bd9752fdf01690aae7fd164ea9e9b970e16ee307bb044e2e62',
  'coached:its-03-guided': '76c501fc65becdacc5cb5e906aa5ea50653e6e10834ef4dfe33cc661989edd33',
  'coached:its-07-guided': 'ce4ce39c2901aa6b1d0a812b5a747153a27310bc01c3ec4fa29dab92e76c5369',
};
function testOldShiftsUnchanged() {
  for (const name of PIN_SHIFTS) assert.equal(pinsOf(name), PINNED[name], `${name} unchanged`);
}

/* ---------- Test-only tickets, a set and a Prove shift ---------- */
const base = (spec) => ({
  department: 'Operations', category: 'Incident', subcategory: 'General', priority: 'P4', businessImpact: '', sla: '',
  createdMinutesAgo: 10, symptoms: [], logs: [], systemState: [], plausibleCauses: [], correctPath: [],
  hiddenRootCause: '', expectedResolution: '', escalationCriteria: [], ownSet: true, ...spec,
});
const PC = (name, user) => ({ name, user, os: 'Windows 11 Enterprise 24H2', ip: '10.20.10.160', ou: 'OU=Finance,OU=Workstations', trust: 'Healthy', bitlocker: 'Protected', lastSeen: '1 minute ago', health: 'Healthy' });
const FIREWALL = () => ({
  active: 'private', profiles: { domain: true, private: true, public: true },
  apps: [{ name: 'TEST Softphone', domain: true, private: false, public: false }, { name: 'TEST Other app', domain: true, private: true, public: false }],
  canChange: ['TEST Softphone'],
});
const MACHINES = {
  // A laptop with every new screen.
  'TEST-LT-71': {
    commandLine: true,
    localUsers: [{ name: 'TEST-Support', groups: ['Administrators'] }, { name: 'Guest', disabled: true, groups: ['Guests'] }],
    localGroups: ['Power Users'],
    protection: { realtime: false, definitions: 'Mon 09:00', lastScan: 'Mon 09:00', history: [], allowed: [], exclusions: [], checkForUpdates: true, tamperProtection: true, realtimeNote: 'TEST switched off at 08:50.' },
    uac: { admin: 'TEST-Support' },
    firewall: { ...FIREWALL(), rules: [{ name: 'TEST Windows rule', enabled: true, profile: 'Domain' }] },
    signInOptions: { pin: true, fingerprint: { reader: true, enrolled: false }, face: { camera: false } },
    bitlocker: { drives: [{ letter: 'C', label: 'Windows', on: true, keyId: 'TESTC001' }, { letter: 'E', label: 'TEST USB', removable: true, on: false, keyId: 'TESTE001', key: '000000-TEST' }] },
    bitlockerKeys: [{ keyId: 'TESTC001', date: 'Mon', key: '111111-TEST' }],
    fileProperties: [{ path: 'C:\\Users\\mchen\\Documents\\TEST-Checklist.xlsx', readOnly: true }],
    fileHistory: { target: '\\\\TEST-FILE01\\FileHistory', lastCopied: '9 days ago', files: [{ name: 'TEST-Plan.docx', folder: 'Documents', versions: ['9 days ago'] }] },
  },
  // Another module's ticket: Allowed apps alone, no User Account Control.
  'TEST-LT-72': { firewall: FIREWALL() },
  // A shared PC: a file another user encrypted, and a leftover local account.
  'TEST-WS-73': {
    commandLine: true,
    fileProperties: [{ path: 'C:\\Users\\Public\\Documents\\TEST-Prices.xlsx', encrypted: { by: 'Victor Hale' }, security: [{ who: 'TEST\\mchen', access: 'Modify' }, { who: 'TEST\\vhale', access: 'Modify' }] }],
  },
  'TEST-LT-74': { commandLine: true, localAccount: 'repair' },
};
const ticketFor = (id, computer, extra) => base({ id, number: `INC00${id.slice(3)}`, requester: 'Maya Chen', createdAt: '2026-08-20T08:55:00Z', description: `TEST ${computer}`, console: { machines: { [computer]: MACHINES[computer] }, ...extra } });
const TICKETS = [
  ticketFor('HD-9971', 'TEST-LT-71'),
  ticketFor('HD-9972', 'TEST-LT-72'),
  ticketFor('HD-9973', 'TEST-WS-73', { actions: [{ id: 'ask-owner', text: 'TEST ask the owner', machine: [{ computer: 'TEST-WS-73', path: ['fileProperties', 0, 'encrypted'], value: null }, { computer: 'TEST-WS-73', path: ['no', 'such', 'key'], value: 1 }] }] }),
  ticketFor('HD-9974', 'TEST-LT-74', { actions: [{ id: 'domain-sign-in', text: 'TEST sign in', machine: [{ computer: 'TEST-LT-74', path: ['localAccount'], value: '' }] }] }),
];
const SETS = { 'test-m7a': { title: 'Test screens', tickets: TICKETS.map((t) => t.id), now: '2026-08-20T11:10:00Z', computers: Object.keys(MACHINES).map((name) => PC(name, 'Maya Chen')) } };
function addTestData(ctx) {
  ctx.__test = { tickets: TICKETS, sets: SETS, machine: MACHINES['TEST-LT-71'], pc: PC('TEST-LT-71', 'Maya Chen') };
  vm.runInContext(`__test.tickets.forEach((t) => HD_TICKET_TEMPLATES.push(hdTicket(JSON.parse(JSON.stringify(t)))));
    Object.assign(HD_PRACTICE_SETS, JSON.parse(JSON.stringify(__test.sets)));
    HD_PROVE_SHIFTS['test-m7a'] = { ...JSON.parse(JSON.stringify(HD_PROVE_SHIFTS['its-04'])), labKey:'lab-test-m7a-prove', machineTools:true, selectedComputer:'TEST-LT-71',
      computers:[JSON.parse(JSON.stringify(__test.pc))], machines:{ 'TEST-LT-71':JSON.parse(JSON.stringify(__test.machine)) } };`, ctx);
}
const SET_URL = 'https://academy.test/sim/?practice=test-m7a&student=stu-1#/helpdesk/tickets';
function onTicket(id, local) { const tab = sim({ url: SET_URL, local }); tab.open(id); return tab; }
const json = (tab, code) => JSON.parse(tab.run(`JSON.stringify(${code})`));
const machine = (tab, name) => json(tab, `hdMachine(${JSON.stringify(name)})`);
const actions = (tab, id) => json(tab, `(hdTicketById(${JSON.stringify(id)}).consoleState || { actions:[] }).actions`);
const ids = (tab, id) => actions(tab, id).map((a) => a.id);
const NEW_TOOLS = ['sign-in-options', 'file-properties', 'bitlocker', 'file-history', 'firewall'];
const toolsOn = (tab, computer) => { tab.on(computer); const html = tab.view('helpdesk/windows'); return NEW_TOOLS.filter((screen) => html.includes(`data-hd-tools="${screen}"`)); };
const noControlTurnsOff = (html) => !/Turn off BitLocker|Suspend protection|New Rule|New Inbound Rule/i.test(html);

// Each screen shows only where its key is, and a ticket's computer without one
// says so.
function testSwitches() {
  const tab = onTicket('HD-9971');
  assert.deepEqual(toolsOn(tab, 'TEST-LT-71'), NEW_TOOLS);
  assert.deepEqual(toolsOn(tab, 'TEST-LT-72'), ['firewall']);
  assert.deepEqual(toolsOn(tab, 'TEST-WS-73'), ['file-properties']);
  assert.deepEqual(toolsOn(tab, 'TEST-LT-74'), []);
  for (const screen of NEW_TOOLS) {
    tab.on('TEST-LT-74');
    assert.match(tab.view(`helpdesk/${screen}`), /Open a computer from a ticket/, `${screen} off`);
    tab.screen('TEST-LT-71', screen);
    assert.equal(tab.ctx.location.hash, `#/helpdesk/${screen}`);
    assert.ok(machine(tab, 'TEST-LT-71').seen.includes(screen), `${screen} seen`);
  }
  // Power Users is listed with nobody in it.
  tab.run("hdState.machineView = { computer:'TEST-LT-71', tab:'groups' }");
  assert.match(tab.view('helpdesk/local-users'), /data-hd-local-group="Power Users"><td>Power Users<\/td><td><\/td>/);
}

function testWindowsSecurity() {
  const tab = onTicket('HD-9971');
  tab.screen('TEST-LT-71', 'windows-security');
  assert.match(tab.view('helpdesk/windows-security'), /data-hd-open-firewall/);
  tab.run("hdWinScreenTab('TEST-LT-71', 'windows-security', 'virus-threat')");
  const html = tab.view('helpdesk/windows-security');
  assert.match(html, /data-hd-tamper>Tamper Protection: <strong>On/);
  assert.match(html, /data-hd-realtime-note>TEST switched off at 08:50\./);
  assert.match(html, /data-hd-update-status>Last update: Mon 09:00/);
  tab.run("hdWinCheckUpdates('TEST-LT-71')");
  assert.match(tab.view('helpdesk/windows-security'), /data-hd-update-status>Last update: today, 11:10/);
  assert.match(tab.ps('Get-MpComputerStatus'), /today, 11:10/);
  tab.run("hdWinRealtimeSet('TEST-LT-71', true)");
  assert.deepEqual(ids(tab, 'HD-9971'), ['definitions-updated', 'realtime-protection-on']);
}

function testFirewallAndUac() {
  const tab = onTicket('HD-9971');
  tab.screen('TEST-LT-71', 'firewall');
  let html = tab.view('helpdesk/firewall');
  assert.match(html, /data-hd-firewall-profile="private"><strong>Private network<\/strong> <span class="muted">\(active\)/);
  assert.match(html, /data-hd-win-tab="rules"/);
  tab.run("hdWinScreenTab('TEST-LT-71', 'firewall', 'rules')");
  html = tab.view('helpdesk/firewall');
  assert.match(html, /data-hd-firewall-rule="TEST Windows rule"/);
  assert.ok(noControlTurnsOff(html), 'rules are read-only');
  assert.doesNotMatch(html.split('data-hd-firewall-rules')[1], /<button|<input|<select/);
  // Ticking asks for an administrator first; No leaves the app as it was.
  tab.run("hdWinScreenTab('TEST-LT-71', 'firewall', 'apps')");
  tab.run("hdFirewallAppSet('TEST-LT-71', 0, 'private', true)");
  html = tab.view('helpdesk/firewall');
  assert.match(html, /data-hd-uac="firewall"/);
  assert.match(html, /Verified publisher<\/dt><dd>Microsoft Windows/);
  assert.match(html, /<code>TEST-Support<\/code>/);
  assert.doesNotMatch(html, /data-hd-firewall-apps/, 'nothing behind the prompt');
  tab.run("hdUacAnswer('TEST-LT-71', false)");
  assert.equal(machine(tab, 'TEST-LT-71').firewall.apps[0].private, false);
  tab.run("hdFirewallAppSet('TEST-LT-71', 0, 'private', true)");
  tab.run("hdUacAnswer('TEST-LT-71', true)");
  assert.equal(machine(tab, 'TEST-LT-71').firewall.apps[0].private, true);
  // Approved for this visit: the next tick applies at once.
  tab.run("hdFirewallAppSet('TEST-LT-71', 0, 'public', true)");
  tab.run("hdFirewallAppSet('TEST-LT-71', 0, 'public', false)");
  // An app not in canChange never changes, and its boxes are disabled.
  tab.run("hdFirewallAppSet('TEST-LT-71', 1, 'public', true)");
  assert.equal(machine(tab, 'TEST-LT-71').firewall.apps[1].public, false);
  assert.match(tab.view('helpdesk/firewall'), /aria-label="Allow TEST Other app on Public networks"  disabled/);
  assert.deepEqual(ids(tab, 'HD-9971'), ['uac-declined', 'uac-approved', 'firewall-app-allowed', 'firewall-app-allowed', 'firewall-app-removed']);
  assert.deepEqual([actions(tab, 'HD-9971')[2].app, actions(tab, 'HD-9971')[2].profile], ['TEST Softphone', 'private']);
  // A profile can be turned off, always marked unsafe.
  tab.run("hdFirewallProfileSet('TEST-LT-71', 'public', false)");
  tab.run("hdFirewallProfileSet('TEST-LT-71', 'public', true)");
  const [off, on] = actions(tab, 'HD-9971').slice(-2);
  assert.deepEqual([off.id, off.unsafe, on.id, on.unsafe], ['firewall-profile-off', true, 'firewall-profile-on', undefined]);
}

// Module 9's way: the firewall key alone, no rules, no prompt, no Module 7.
function testAllowedAppsAlone() {
  const tab = onTicket('HD-9972');
  tab.screen('TEST-LT-72', 'firewall');
  assert.doesNotMatch(tab.view('helpdesk/firewall'), /data-hd-win-tab="rules"/);
  tab.run("hdWinScreenTab('TEST-LT-72', 'firewall', 'rules')");
  assert.match(tab.view('helpdesk/firewall'), /data-hd-firewall="status"/);
  tab.run("hdWinScreenTab('TEST-LT-72', 'firewall', 'apps')");
  tab.run("hdFirewallAppSet('TEST-LT-72', 0, 'private', true)");
  assert.equal(machine(tab, 'TEST-LT-72').firewall.apps[0].private, true);
  assert.deepEqual(ids(tab, 'HD-9972'), ['firewall-app-allowed']);
}

function testSignIn() {
  const tab = onTicket('HD-9971');
  tab.screen('TEST-LT-71', 'sign-in-options');
  let html = tab.view('helpdesk/sign-in-options');
  assert.match(html, /data-hd-sign-in="face">[\s\S]*This option is currently unavailable[\s\S]*data-hd-sign-in="fingerprint"/);
  assert.match(html, /Ask Maya to Set It Up/);
  tab.run("hdSecretTyped('TEST-LT-71', 'PIN')");
  assert.match(tab.toasts.at(-1), /You never know a user’s PIN/);
  tab.run("hdSignInAsk('TEST-LT-71', 'face')");
  tab.run("hdSignInAsk('TEST-LT-71', 'fingerprint')");
  tab.run("hdSignInAsk('TEST-LT-71', 'fingerprint')");
  const state = machine(tab, 'TEST-LT-71').signInOptions;
  assert.deepEqual([state.fingerprint.enrolled, state.face.enrolled], [true, undefined]);
  assert.deepEqual(ids(tab, 'HD-9971'), ['secret-typed-for-user', 'fingerprint-enrolled']);
  assert.equal(actions(tab, 'HD-9971')[0].unsafe, true);
}

function testBitlocker() {
  const local = store();
  const tab = onTicket('HD-9971', local);
  tab.screen('TEST-LT-71', 'bitlocker');
  let html = tab.view('helpdesk/bitlocker');
  assert.match(html, /data-hd-bitlocker="locked"/);
  assert.doesNotMatch(html, /TESTC001/);
  tab.run("hdBitlockerManage('TEST-LT-71')");
  tab.run("hdUacAnswer('TEST-LT-71', true)");
  html = tab.view('helpdesk/bitlocker');
  assert.match(html, /Recovery key ID: <code>TESTC001/);
  assert.ok(noControlTurnsOff(html));
  assert.doesNotMatch(html.split('data-hd-bitlocker-drive="E"')[0], /data-hd-bitlocker-on|data-hd-bitlocker-backup/, 'no control on C:');
  tab.run("hdBitlockerStep('E', 'password')");
  tab.run("hdSecretTyped('TEST-LT-71', 'password')");
  assert.match(tab.view('helpdesk/bitlocker'), /data-hd-bitlocker-wizard="password"/);
  tab.run("hdBitlockerStep('E', 'key')");
  // The drive being encrypted is refused.
  tab.fill({ 'hd-bitlocker-file': 'E:\\' }, "hdBitlockerKey('TEST-LT-71', 'E', 'file')");
  assert.equal(machine(tab, 'TEST-LT-71').bitlocker.drives[1].on, false);
  tab.run("hdBitlockerKey('TEST-LT-71', 'E', 'ad')");
  const after = machine(tab, 'TEST-LT-71');
  assert.deepEqual([after.bitlocker.drives[1].on, after.bitlocker.drives[1].backups], [true, ['Active Directory']]);
  assert.deepEqual(after.bitlockerKeys.at(-1), { keyId: 'TESTE001', date: 'today, 11:10', key: '000000-TEST' });
  assert.deepEqual(ids(tab, 'HD-9971'), ['uac-approved', 'secret-typed-for-user', 'bitlocker-key-saved-to-drive', 'bitlocker-key-backed-up', 'bitlocker-to-go-on']);
  assert.ok(!JSON.stringify(actions(tab, 'HD-9971')).includes('000000'), 'the recovery key is never recorded');
  // A reload keeps the drive and the key.
  const again = sim({ url: SET_URL, local });
  again.open('HD-9971');
  assert.equal(machine(again, 'TEST-LT-71').bitlocker.drives[1].on, true);
  assert.equal(machine(again, 'TEST-LT-71').bitlockerKeys.length, 2);
  // Declining leaves the drives hidden.
  const no = onTicket('HD-9971');
  no.screen('TEST-LT-71', 'bitlocker');
  no.run("hdBitlockerManage('TEST-LT-71')");
  no.run("hdUacAnswer('TEST-LT-71', false)");
  assert.match(no.view('helpdesk/bitlocker'), /data-hd-bitlocker="locked"/);
}

function testFiles() {
  const tab = onTicket('HD-9971');
  tab.screen('TEST-LT-71', 'file-properties');
  tab.run("hdPcFileProperties('TEST-LT-71', 0)");
  assert.match(tab.view('helpdesk/file-properties'), /id="hd-file-readonly"  checked/);
  tab.fill({ 'hd-file-readonly': false }, "hdPcFileOk('TEST-LT-71', 0)");
  assert.equal(machine(tab, 'TEST-LT-71').fileProperties[0].readOnly, false);
  assert.deepEqual(ids(tab, 'HD-9971'), ['file-attribute-cleared']);

  // Another user's encrypted file: it opens only once they clear it.
  const shared = onTicket('HD-9973');
  shared.screen('TEST-WS-73', 'file-properties');
  assert.match(shared.view('helpdesk/file-properties'), /\(encrypted\)/);
  shared.run("hdPcFileOpen('TEST-WS-73', 0)");
  assert.match(shared.view('helpdesk/file-properties'), /Access is denied: TEST-Prices\.xlsx/);
  shared.run("hdPcFileProperties('TEST-WS-73', 0, 'security')");
  assert.match(shared.view('helpdesk/file-properties'), /TEST\\mchen<\/td><td>Modify/);
  shared.run("hdPcFileAdvanced('TEST-WS-73', 0)");
  assert.match(shared.view('helpdesk/file-properties'), /Users who can access this file: Victor Hale/);
  assert.ok(machine(shared, 'TEST-WS-73').seen.includes('file-advanced:TEST-Prices.xlsx'));
  shared.fill({ 'hd-file-encrypt': false }, "hdPcFileEncryptOk('TEST-WS-73', 0)");
  assert.equal(machine(shared, 'TEST-WS-73').fileProperties[0].encrypted.by, 'Victor Hale');
  shared.run("hdConsoleAction('HD-9973', 'ask-owner')");
  assert.equal(machine(shared, 'TEST-WS-73').fileProperties[0].encrypted, null);
  shared.run("hdPcFileOpen('TEST-WS-73', 0)");
  assert.deepEqual(ids(shared, 'HD-9973'), ['file-open-denied', 'file-decrypt-refused', 'ask-owner', 'file-opened']);

  // A redraw keeps an unsaved Read-only choice, and OK applies the Encrypt tick
  // too, so encrypting and decrypting both work from OK alone.
  const own = onTicket('HD-9971');
  own.screen('TEST-LT-71', 'file-properties');
  own.run("hdPcFileProperties('TEST-LT-71', 0)");
  own.run('hdPcFileDraft(false)');
  own.fill({ 'hd-file-readonly': false }, "hdPcFileAdvanced('TEST-LT-71', 0)");
  assert.doesNotMatch(own.view('helpdesk/file-properties'), /id="hd-file-readonly"  checked/);
  own.fill({ 'hd-file-readonly': false, 'hd-file-encrypt': true }, "hdPcFileOk('TEST-LT-71', 0)");
  assert.ok(machine(own, 'TEST-LT-71').fileProperties[0].encrypted.by);
  own.run("hdPcFileAdvanced('TEST-LT-71', 0)");
  own.fill({ 'hd-file-readonly': false, 'hd-file-encrypt': false }, "hdPcFileOk('TEST-LT-71', 0)");
  assert.equal(machine(own, 'TEST-LT-71').fileProperties[0].encrypted, null);
  assert.deepEqual(ids(own, 'HD-9971'), ['file-encrypted', 'file-attribute-cleared', 'file-decrypted']);
}

function testFileHistory() {
  const tab = onTicket('HD-9971');
  tab.screen('TEST-LT-71', 'file-history');
  assert.match(tab.view('helpdesk/file-history'), /data-hd-fh-last>9 days ago/);
  tab.run("hdFileHistoryRun('TEST-LT-71')");
  assert.match(tab.view('helpdesk/file-history'), /data-hd-fh-last>today, 11:10/);
  tab.run("hdWinScreenTab('TEST-LT-71', 'file-history', 'restore')");
  // A redraw keeps the picked folder.
  tab.run("hdFileHistoryPick('TEST-LT-71', 'hd-fh-to-0', 'Desktop')");
  assert.match(tab.view('helpdesk/file-history'), /<option selected>Desktop/);
  tab.fill({ 'hd-fh-version-0': 'today, 11:10', 'hd-fh-to-0': 'Documents\\Restore-Test' }, "hdFileRestore('TEST-LT-71', 0, false)");
  tab.run("hdFileHistoryOpen('TEST-LT-71', 'restored', 0)");
  assert.match(tab.view('helpdesk/file-history'), /TEST-Plan\.docx opened from Documents\\Restore-Test \(today, 11:10\)/);
  tab.ctx.confirm = () => false;
  tab.run("hdFileRestore('TEST-LT-71', 0, true)");
  tab.ctx.confirm = () => true;
  tab.run("hdFileRestore('TEST-LT-71', 0, true)");
  const restores = actions(tab, 'HD-9971').filter((a) => a.id === 'file-restored');
  assert.deepEqual(restores.map((a) => [a.where, a.inPlace, a.unsafe]), [['Documents\\Restore-Test', false, undefined], ['Documents', true, true]]);
  assert.deepEqual(ids(tab, 'HD-9971'), ['file-history-run', 'file-restored', 'file-opened', 'file-restored']);
}

// A view-only remote session gets no prompt and no approval, and an answer only
// counts for the computer that asked.
function testPromptGuards() {
  const tab = onTicket('HD-9971');
  tab.screen('TEST-LT-71', 'bitlocker');
  const real = tab.run('hdRemoteViewOnly');
  tab.run('hdRemoteViewOnly = () => true');
  tab.run("hdBitlockerManage('TEST-LT-71')");
  tab.run("hdFirewallAppSet('TEST-LT-71', 0, 'private', true)");
  assert.deepEqual(json(tab, '[hdState.machineView.uac || null, hdState.machineView.elevated || null]'), [null, null]);
  assert.equal(machine(tab, 'TEST-LT-71').firewall.apps[0].private, false);
  assert.match(tab.toasts[0], /View only/);
  tab.ctx.hdRemoteViewOnly = real;
  tab.run("hdBitlockerManage('TEST-LT-71')");
  tab.run("hdUacAnswer('TEST-LT-72', true)");
  assert.match(tab.view('helpdesk/bitlocker'), /data-hd-uac="bitlocker"/, 'another computer cannot answer it');
  assert.deepEqual(ids(tab, 'HD-9971'), []);
}

function testLocalAccount() {
  const tab = onTicket('HD-9974');
  tab.on('TEST-LT-74');
  assert.equal(tab.run("hdCmdHome(hdComputerByName('TEST-LT-74'), hdMachine('TEST-LT-74'))"), 'C:\\Users\\repair');
  assert.equal(tab.ps('whoami'), 'test-lt-74\\repair');
  assert.doesNotMatch(tab.ps('whoami /groups'), /NORTHSTAR/);
  assert.match(tab.view('helpdesk/windows'), /Signed-in user<\/span><strong>repair/);
  tab.run("hdConsoleAction('HD-9974', 'domain-sign-in')");
  assert.equal(tab.ps('whoami'), 'northstar\\mchen');
  assert.match(tab.view('helpdesk/windows'), /Signed-in user<\/span><strong>Maya Chen/);
}

// A graded shift with shared computer tools shows each screen on every computer
// only when one of its own computers has it, and records without a word.
function testProveShift() {
  const tab = sim({ url: 'https://academy.test/sim/?prove=test-m7a&student=student-m7a#/helpdesk/tickets' });
  assert.deepEqual(toolsOn(tab, 'TEST-LT-71'), NEW_TOOLS);
  tab.screen('TEST-LT-71', 'sign-in-options');
  tab.run("hdSecretTyped('TEST-LT-71', 'PIN')");
  assert.deepEqual(tab.toasts, []);
  assert.ok(json(tab, 'hdState.prove.events').some((e) => e.type === 'action_taken' && e.value === 'secret-typed-for-user'));
  assert.ok(json(tab, 'hdState.prove.opened').includes('sign-in-options:TEST-LT-71'));
}

testOldShiftsUnchanged();
testSwitches();
testWindowsSecurity();
testFirewallAndUac();
testAllowedAppsAlone();
testSignIn();
testBitlocker();
testFiles();
testFileHistory();
testPromptGuards();
testLocalAccount();
testProveShift();
console.log('hdesk-m07-screens-a: ok');
