'use strict';
/* Help Desk simulator: Module 10 (key its-08), console B (ui/helpdesk.js
 * "Module 10 (console B)"): Settings › System › Sound, a display's
 * resolution and a room projector on Dock and displays, Services on a
 * workstation (with Get-Service and Start-Service), Windows Search's indexer
 * in Outlook › Search Tools › Indexing Status and Settings › Privacy &
 * security › Searching Windows, and Outlook on the web.
 *
 * Every feature is tried on test-only tickets and sets defined here (HD-99xx,
 * TEST- names), never in ui/helpdesk-data.js. No Module 10 content. Every
 * older shift must look and answer as before: the Windows Desktop, Dock and
 * displays, the Remote Support screen and the typed service lines are pinned
 * against the branch this part starts from. */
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
const store = () => {
  const map = new Map();
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
function sim({ url = 'https://academy.test/sim/#/helpdesk/tickets', withTest = true } = {}) {
  const u = new URL(url);
  const toasts = [];
  const fields = {};
  const ctx = {
    console, URL, URLSearchParams, JSON, Math: seededMath(), Date: FixedDate,
    location: { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash },
    document: { readyState: 'complete', activeElement: null, getElementById: (id) => (Object.prototype.hasOwnProperty.call(fields, id) ? { value: fields[id] } : null), addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
    localStorage: store(), sessionStorage: store(),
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
  const type = (id, value, code) => { fields[id] = value; try { return run(code); } finally { delete fields[id]; } };
  return {
    ctx, toasts, run, type,
    open: (id) => { run(`hdSelectTicket(${j(id)})`); return run("VIEWS['helpdesk/ticket']()"); },
    view: (route) => run(`VIEWS[${j(route)}]()`),
    ps: (command) => run(`hdPowerShellOutput(${j(command)})`),
    shell: (command) => type('hd-ps-input', command, 'hdRunPowerShell({ preventDefault() {} })'),
    on: (computer) => run(`hdState.selectedComputer = ${j(computer)}; hdState.machineView = { computer:${j(computer)} }`),
    screen: (computer, screen) => run(`hdOpenMachineScreen(${j(computer)}, ${j(screen)})`),
  };
}
const proveUrl = (key) => `https://academy.test/sim/?prove=${key}&student=student-m10b#/helpdesk/tickets`;

/* ---------- The starting branch's output, pinned ----------
 * Every older shift (the shared queue, each practice set, each coached set
 * and each Prove shift): on the shift's own computer and every computer with
 * machine state, the Windows Desktop, Dock and displays, Settings › Network
 * and the Remote Support screen, and every typed line below in order with
 * the machine state after each. Computed on hdesk/m10-remote-sessions at
 * 7fd0a99 with
 * `node tests/hdesk-m10-console-b.test.js --print-pins=origin/hdesk/m10-remote-sessions`. */
const PIN_COMMANDS = [
  'Get-Service', 'Get-Service WSearch', 'Get-Service -Name WSearch', 'Start-Service WSearch', 'Start-Service -Name WSearch',
  'Get-Service Spooler', 'Stop-Service Spooler', 'Start-Service Spooler', 'Get-Service -ComputerName NS-PRINT01 -Name Spooler', 'Get-Help',
];
const PIN_ROUTES = ['helpdesk/windows', 'helpdesk/dock', 'helpdesk/settings-network', 'helpdesk/remote-support'];
// The machine screens on the starting branch (HD_MACHINE_SCREENS there).
const PIN_SCREENS = ['print-queue', 'printer-properties', 'device-manager', 'camera', 'dock', 'settings-network', 'pc-task-manager', 'settings-storage', 'settings-update',
  'settings-apps', 'software-catalog', 'reliability', 'settings-recovery', 'default-apps', 'company-portal', 'windows-security', 'browser-extensions', 'onedrive',
  'credential-manager', 'settings-about', 'vpn-client'];
// Module 10's own sets and shift, added by later parts, turn these on.
// its-03-guided-ab and -b (added 2026-12-27): tests/hdesk-m05-sim.test.js.
// its-04-guided-de (added 2026-12-28): tests/hdesk-m09-training-router.test.js.
// its-07-guided-abc (added 2026-12-29): tests/hdesk-m06-guided-lab.test.js.
const MODULE_10_SETS = ['its-04-guided-de', 'its-08', 'its-08-guided', 'its-09', 'its-09-guided', 'its-12', 'its-03-guided-ab', 'its-03-guided-b', 'its-02-guided-abcd', 'its-07-guided-abc', 'its-06-guided-abcd'];
function shiftsOf(plain) {
  const shifts = [{ name: 'shared', make: () => sim({ withTest: false }) }];
  Object.keys(plain.run('HD_PRACTICE_SETS')).filter((k) => !MODULE_10_SETS.includes(k)).forEach((key) => shifts.push({ name: `practice:${key}`, make: () => sim({ url: `https://academy.test/sim/?practice=${key}&student=stu-1#/helpdesk/tickets`, withTest: false }) }));
  Object.keys(plain.run('HD_COACHED_SETS')).filter((k) => !MODULE_10_SETS.includes(k) && k !== 'its-05-guided-abcd' /* Module 7's parts=2 set, new 2026-12-29: no older pins */).forEach((key) => shifts.push({ name: `coached:${key}`, make: () => { const tab = sim({ withTest: false }); assert.equal(tab.run(`hdUseTicketSet(${JSON.stringify(key)})`), true); return tab; } }));
  Object.keys(plain.run('HD_PROVE_SHIFTS')).filter((k) => !MODULE_10_SETS.includes(k)).forEach((key) => shifts.push({ name: `prove:${key}`, make: () => sim({ url: proveUrl(key), withTest: false }) }));
  return shifts;
}
function pinsOf(make) {
  const first = make();
  const home = first.run('hdState.selectedComputer');
  const computers = [...new Set([home, ...first.run('Object.keys(hdState.machines || {})')])];
  const state = (tab) => tab.run('JSON.stringify([hdState.machines || {}, hdState.tickets.map((t) => [t.troubleshootingHistory, t.consoleState || null]), hdState.prove || null, hdState.practiceLog || []])');
  const screens = [];
  const commands = [];
  for (const computer of computers) {
    const tab = make();
    tab.on(computer);
    for (const route of PIN_ROUTES) screens.push(sha(tab.view(route)));
    // Opening each older machine screen records the same Prove source and seen key.
    for (const screen of PIN_SCREENS) { tab.screen(computer, screen); screens.push(sha(tab.ctx.location.hash)); commands.push(sha(state(tab))); }
    for (const command of PIN_COMMANDS) { commands.push(sha(tab.ps(command))); commands.push(sha(state(tab))); }
    tab.shell('Get-Service WSearch');
    screens.push(sha(tab.view('helpdesk/powershell')));
    commands.push(sha(state(tab)));
  }
  return { screens: sha(screens.join(',')), commands: sha(commands.join(',')) };
}
if (pinArg) {
  const plain = sim({ withTest: false });
  const pins = {};
  for (const shift of shiftsOf(plain)) pins[shift.name] = pinsOf(shift.make);
  console.log(JSON.stringify(pins, null, 1));
  process.exit(0);
}
// prove:its-03 re-pinned 2026-12-28: Module 5's graded ticket, version 2 (its own
// screens, services, tasks, clock and chat). No other pin moved.
// prove:its-10 re-pinned 2026-12-28: Module 2's graded queue, version 2 (the
// rubric version in the saved state). No other pin moved.
const PINNED = {
  // shared.commands re-pinned 2026-11-27 by Module 10's sim part: HD-2110 and
  // HD-2111 left the shared shift (ownSet), so the saved ticket list after each
  // line is two shorter. Every screen hash and every other shift is unchanged.
  shared: { screens: 'f54d73f74dca91dc45eba0f4227f52794ffb88cdb0644ecec1759836920c7c7e', commands: '10f1af012dc20fcc3fb8bb9db1eaf06de5368bf7597f9bcfbf0e5e81dc1c5fe4' },
  'practice:its-01': { screens: 'f54d73f74dca91dc45eba0f4227f52794ffb88cdb0644ecec1759836920c7c7e', commands: '7a3be893e76706c3fe53a9639fc66e8cb33b011197a522dbf198864784c98484' },
  'practice:its-10': { screens: '988b22764d0a926e90e1999d562a729f12b822da8f31c9c694ad51c87225c88a', commands: '6cebbb024a7265501fc51ee81b78577ebbe2ce4e254180f886feafb3a39ad4b0' },
  'practice:its-11': { screens: '988b22764d0a926e90e1999d562a729f12b822da8f31c9c694ad51c87225c88a', commands: '73851ed936caad37f11c303811fc2b02ceacd0f6204b3f2a998c9dea65e6e7c0' },
  'practice:its-02': { screens: '461946d90ad3901e2df64e1ad1a87357843759cb16dfbfc7273ae7db27daa6f9', commands: 'cc09b67918587afdf9a65fe909b384ed5ed526752f8b2bce3e3760d22989c2a9' },
  'practice:its-03': { screens: 'd8ea76b1b3e890b96da4700500eaaa57a583f07ee08c381f60cad4dfd1ac3309', commands: 'f245e6eab26670d645e21bf1a4015742aa98a71e32d2486599565af3c9286410' },
  'practice:its-07': { screens: 'da4feb36f53c6b9a3985e858dad16aed1dc166a80cf2aea17ec9b63585ec31c5', commands: '99272e55ee5754aed1350e0bab52f8370cbb3d7b09393d60c70a191f3936d62b' },
  // its-05 commands re-pinned 2026-12-29: ticket 7-C was removed from the set.
  'practice:its-05': { screens: 'df9fb8ead657938fa9c4479506c9b9b6b61b6c34104ab5b97caf4ac8356c8761', commands: '7e3086432c503f1806a3db67792c51a1b69a5c74175aab2b127130cad3a8117b' },
  'practice:its-06': { screens: '748467cbcafe1188e277a150a9d5aa2994c10aa0f1ef5a1c593b7febd3dbf683', commands: '9e7bc3336b65e87afd42322e6532209aa897715d2e0a5efd663f1fa6a4832861' },
  'practice:its-04': { screens: 'cac1683218da82ab28ae4269c2f895564ca22b731e060729c695af4de21ad87a', commands: '04110951b6f84424f360f00a8da46156f1ca528f9aaf75c5ee9cc78cf5e15b76' },
  'coached:its-10-guided': { screens: '988b22764d0a926e90e1999d562a729f12b822da8f31c9c694ad51c87225c88a', commands: '9622c57340dc8a04c5ed3297cc885857c2ed27922d34fd061a261adcfa84d6b3' },
  'coached:its-11-guided': { screens: '988b22764d0a926e90e1999d562a729f12b822da8f31c9c694ad51c87225c88a', commands: '00bad60f112a36d8fdeb0e003ec4871d67239f2645f6b50092fa459563874559' },
  // 2026-12-28: Module 3's two-part lab (parts=2).
  'coached:its-11-guided-ab': { screens: 'dc03870e1b1c54075c4a7f1b56076b9dad06b2ab976b1c55a0570bb4529f56ed', commands: '00b6ddbd7a155c45771b2b8c140f231070a5fb09841762702dd240497947775b' },
  'coached:its-02-guided': { screens: '04db475df9ebec3f3da2e245a4198e5d941286faebf56db9838f8ed5efad593f', commands: '08306f00d9f0cdd844322d27455e6a8a34b9f19effcc6a38475f0a3795ea8de5' },
  'coached:its-02-server': { screens: '988b22764d0a926e90e1999d562a729f12b822da8f31c9c694ad51c87225c88a', commands: '00bad60f112a36d8fdeb0e003ec4871d67239f2645f6b50092fa459563874559' },
  'coached:its-03-guided': { screens: '60d4f8753ece8323c54a00fc07a4439c8672a24ae0e955b70ba06362e33ba94d', commands: '3ac4033bf98a47250b59a790cdc02e4ce2e570b46227fec70effcf0055f7378c' },
  'coached:its-07-guided': { screens: 'c192b4c58bf9465e893a483ab08522aba8493bd6f90a576f0401c674918b586a', commands: 'ef923f6afb9aa01cb65b10ffa77e76b6bdc27ffa687a9a8ad518a85f3b39074f' },
  'coached:its-05-guided': { screens: '7f3b27e14ee648c726cdc40fa67a4f2da2d7835269f7621fc52b882e3abf987f', commands: '6d07ce82f4e49efbfeb6b9e8dc2cef43b55de33fcdb1561edb7dc22ce3ce3381' },
  'coached:its-06-guided': { screens: '2e3c80e8a0fc39cf2058cfbbcf0db5e56749b9d1166baabb93ee6fa525cfa746', commands: 'b770a0fe02a62ccf3d7157f0c44024b0e864b3d622c31a52db17d0d635eb9ec8' },
  'coached:its-06-extension': { screens: 'cf782e9b0e711fcefc0f93cca0388aaa1dab405f7b6c045276a1dfcf1f45e7a5', commands: '2e22a7a9580102848411fe46969a4289bd8860f083bb0c2d3f345494cb00734e' },
  'coached:its-04-guided': { screens: 'cccd3fc422f0d04b40a939a2ffa58886ae7778be6bfa891196a3050738eb0154', commands: 'daf9d63962e4b3f3c9da814bb8c0e18e891474b684b357a83c56fbe44bc9ac86' },
  'prove:its-01': { screens: '0ae266dfc30018cb9d62ecd5e85aaf86b858a13d935e5de0c154bc15d02aa1e9', commands: 'f512e41c0cf02f5439afb5b5fcf0efc764f5f8355a4fc9d20f888a1231394b41' },
  'prove:its-10': { screens: '6479aba24c768662c66debc05360dfaecb1345f854eb3dfe5f609c557adf1124', commands: '93be263b932ea3aa520506adfd9b426408c420bcf67eee356065621ef5fae582' },
  // prove:its-11 re-pinned 2026-12-28: Module 3's graded ticket, version 2.
  'prove:its-11': { screens: '12d3a8a34915119650ae2306c3bafdd056ca0cbc008cd7d50f0228ad7d10ae74', commands: '785315c63e6d4ff9550836eeafe9b0dec8ea268a97f5f5a30dfe5f034931d64f' },
  'prove:its-02': { screens: 'fd706ecc0a2a3a73cdd6aa985bb57dd66b4b6ac78f272cf6279920e29f220f4c', commands: '06a05d4250845a4e73ed825209604b074a84eddeb4ae06d176468e77a323b348' }, // re-pinned 2026-12-28: Module 4's graded ticket, version 2
  'prove:its-03': { screens: 'a727d267b9124dfc0e8e3533b8dbabb60aba88b660f71639f0c77da10e905e02', commands: '740f86aaaf7ec176a68268e43150abf22140f5ec1ad72e82b13ad4126918f644' },
  // prove:its-07 re-pinned 2026-12-29: Module 6's graded ticket, version 2.
  'prove:its-07': { screens: '9ea88900af47bd44696c1dcbd59d3e42c03329d9554151d8e51fd7d1ff263614', commands: 'd557979db7d4669bf654b158a52f291682cd8ad12714401ceb8066ecfe8f496f' },
  'prove:its-05': { screens: '1063ae4cf661bd21c4f932930f6495ebb979706b4d3c568a1f4807ba43eeefd0', commands: 'a14b63ee13a2cfde6b007605ebfaa1c3be5f48a18a620554784434b1e08b16aa' }, // re-pinned 2026-12-30: Module 7's graded ticket, version 2
  // prove:its-06 re-pinned 2027-01-01: Module 8's graded ticket, version 2 (the
  // rubric version in the saved state). No other pin moved.
  'prove:its-06': { screens: 'a6ace161d1fd65accebbcd2864cede534e24bbed296422c965374a7543beeaf6', commands: '11110f10053fb1e59fbf0f6e6b44f6d4d48fed7e2fc31d6b50cb5391c72e6645' },
  // prove:its-04 re-pinned 2027-01-01: Module 9's graded ticket, version 2.
  'prove:its-04': { screens: 'ab94ab52b95ab54181d51b243be62edba53d937b8177f468959c2e7f02d9cf48', commands: '7d334a46038dd590afb8b620c3ceab234fe52a87d93d0434e9658062c0e39599' },
};
function testOldShiftsUnchanged() {
  const plain = sim({ withTest: false });
  const shifts = shiftsOf(plain);
  assert.equal(shifts.length, Object.keys(PINNED).length, 'every pinned shift still exists');
  for (const shift of shifts) {
    assert.ok(PINNED[shift.name], `${shift.name} has pins`);
    assert.deepEqual(pinsOf(shift.make), PINNED[shift.name], `${shift.name} unchanged`);
  }
}

/* ---------- Test-only tickets, sets and a Prove shift ---------- */
const base = (spec) => ({
  department: 'Operations', category: 'Incident', subcategory: 'General', priority: 'P4', businessImpact: '', sla: '',
  createdMinutesAgo: 10, symptoms: [], logs: [], systemState: [], plausibleCauses: [], correctPath: [],
  hiddenRootCause: '', expectedResolution: '', escalationCriteria: [], ownSet: true, ...spec,
});
const PC = (name, user) => ({ name, user, os: 'Windows 11 Enterprise 24H2', ip: '10.20.10.160', ou: 'OU=Operations,OU=Workstations', trust: 'Healthy', bitlocker: 'Protected', lastSeen: '1 minute ago', health: 'Healthy' });
const MACHINES = {
  // Sound: the output moved to a device the user can't hear.
  'TEST-LT-61': { sound: { outputs: [{ id: 'monitor', name: 'TEST Monitor speakers' }, { id: 'headset', name: 'TEST Headset' }], output: 'monitor',
    inputs: [{ id: 'mic', name: 'TEST Headset mic' }, { id: 'array', name: 'TEST Microphone array' }], input: 'mic', hears: ['headset'], heard: 'TEST: I hear it.' } },
  // A room projector on a cable, at the wrong resolution, and a monitor.
  'TEST-LT-62': { projection: 'Duplicate', dock: { name: 'TEST table HDMI', cable: true, docked: true, power: true, monitors: [
    { id: 'proj', name: 'TEST Projector', input: 'HDMI 1', cable: 'HDMI 1', inputs: ['HDMI 1', 'HDMI 2'],
      resolution: { native: '1920 × 1080', current: '2560 × 1600', choices: ['2560 × 1600', '1920 × 1200', '1920 × 1080', '1280 × 720'] }, projector: { lampHours: 1840, filter: 'Clean' } },
    { id: 'mon', name: 'TEST Monitor', input: 'DisplayPort', cable: 'DisplayPort', inputs: ['DisplayPort'], resolution: { native: '2560 × 1440', choices: ['2560 × 1440', '1920 × 1080'] } }] } },
  // Services, the indexer and Outlook on the web.
  'TEST-LT-63': {
    services: [{ name: 'WSearch', displayName: 'Windows Search', status: 'Stopped', startup: 'Automatic (Delayed Start)' },
      { name: 'Spooler', displayName: 'Print Spooler', status: 'Running', startup: 'Automatic' },
      { name: 'TESTOff', displayName: 'TEST Disabled service', status: 'Stopped', startup: 'Disabled' }],
    search: { remaining: 34112, step: 1200 },
    outlookWeb: { messages: [{ from: 'TEST Auditor', subject: 'TEST findings for July', received: '2026-07-14', keywords: ['auditor', 'audit'] },
      { from: 'TEST Auditor', subject: 'TEST sample list', received: '2026-07-16', keywords: ['auditor'] }, { from: 'TEST Colleague', subject: 'TEST lunch', received: '2026-08-19' }] } },
  // An indexer with no services list: search.running decides.
  'TEST-LT-64': { search: { running: true, remaining: 100, step: 60 } },
  // Module 4's dock and monitors, with no new key.
  'TEST-LT-65': { projection: 'Extend', dock: { name: 'TEST Dock', docked: true, power: true, monitors: [{ id: 'm1', name: 'TEST Left', input: 'DisplayPort', cable: 'DisplayPort', inputs: ['DisplayPort', 'HDMI'] }] } },
};
const ticketFor = (id, computer) => base({ id, number: `INC00${id.slice(3)}`, requester: 'Maya Chen', createdAt: '2026-08-20T08:55:00Z', description: `TEST ${computer}`, console: { machines: { [computer]: MACHINES[computer] } } });
const TICKETS = [ticketFor('HD-9961', 'TEST-LT-61'), ticketFor('HD-9962', 'TEST-LT-62'), ticketFor('HD-9963', 'TEST-LT-63'), ticketFor('HD-9964', 'TEST-LT-64'), ticketFor('HD-9965', 'TEST-LT-65')];
// A remote session on the sound machine (console A's remote key).
TICKETS.push(base({ id: 'HD-9966', number: 'INC009966', requester: 'Maya Chen', createdAt: '2026-08-20T08:55:00Z', description: 'TEST remote', console: { machines: { 'TEST-LT-66': { remote: { agent: 'Online' }, sound: MACHINES['TEST-LT-61'].sound } } } }));
const COMPUTERS = [...Object.keys(MACHINES), 'TEST-LT-66'].map((name) => PC(name, 'Maya Chen'));
const SETS = {
  'test-m10b': { title: 'Test console B', tickets: TICKETS.map((t) => t.id), now: '2026-08-20T09:00:00Z', computers: COMPUTERS },
};
function addTestData(ctx) {
  ctx.__test = { tickets: TICKETS, sets: SETS, machine: MACHINES['TEST-LT-63'], pc: PC('TEST-LT-63', 'Maya Chen') };
  vm.runInContext(`__test.tickets.forEach((t) => HD_TICKET_TEMPLATES.push(hdTicket(JSON.parse(JSON.stringify(t)))));
    Object.assign(HD_PRACTICE_SETS, JSON.parse(JSON.stringify(__test.sets)));
    HD_PROVE_SHIFTS['test-m10b'] = { ...JSON.parse(JSON.stringify(HD_PROVE_SHIFTS['its-04'])), labKey:'lab-test-m10b-prove', selectedComputer:'TEST-LT-63',
      computers:[JSON.parse(JSON.stringify(__test.pc))], machines:{ 'TEST-LT-63':JSON.parse(JSON.stringify(__test.machine)) } };`, ctx);
}
const json = (tab, code) => JSON.parse(tab.run(`JSON.stringify(${code})`));
const actions = (tab, id) => json(tab, `(hdTicketById(${JSON.stringify(id)}).consoleState || { actions:[] }).actions`);
const history = (tab, id) => json(tab, `hdTicketById(${JSON.stringify(id)}).troubleshootingHistory`).map((h) => h.action);
const seen = (tab, name) => json(tab, `(hdMachine(${JSON.stringify(name)}).seen || [])`);
const onTicket = (id) => { const tab = sim({ url: 'https://academy.test/sim/?practice=test-m10b&student=stu-1#/helpdesk/tickets' }); tab.open(id); return tab; };

// Settings › System › Sound: outputs and inputs, a change, the test tone.
function testSound() {
  const tab = onTicket('HD-9961');
  tab.on('TEST-LT-61');
  assert.match(tab.view('helpdesk/windows'), /data-hd-tools="settings-sound"[^>]*>🔊 Settings › System › Sound</);
  tab.screen('TEST-LT-61', 'settings-sound');
  assert.equal(tab.ctx.location.hash, '#/helpdesk/settings-sound');
  let screen = tab.view('helpdesk/settings-sound');
  assert.match(screen, /Choose where to play sound · TEST Monitor speakers/);
  assert.match(screen, /data-hd-sound-output="monitor"/);
  assert.match(screen, /data-hd-sound-output="headset"/);
  assert.match(screen, /Choose a device for speaking or recording · TEST Headset mic/);
  assert.ok(seen(tab, 'TEST-LT-61').includes('sound'));
  // The tone on the wrong output: she doesn't hear it.
  tab.run("hdSoundTest('TEST-LT-61')");
  assert.match(tab.view('helpdesk/settings-sound'), /data-hd-sound-heard="false"><strong>Maya:<\/strong> “I can't hear anything\.”/);
  tab.run("hdSoundSet('TEST-LT-61', 'output', 'headset')");
  tab.run("hdSoundSet('TEST-LT-61', 'output', 'headset')");
  tab.run("hdSoundSet('TEST-LT-61', 'output', 'no-such-device')");
  screen = tab.view('helpdesk/settings-sound');
  assert.match(screen, /Choose where to play sound · TEST Headset/);
  assert.doesNotMatch(screen, /data-hd-sound-heard/, 'a new output clears the last test');
  tab.run("hdSoundTest('TEST-LT-61')");
  assert.match(tab.view('helpdesk/settings-sound'), /data-hd-sound-heard="true"><strong>Maya:<\/strong> “TEST: I hear it\.”/);
  tab.run("hdSoundSet('TEST-LT-61', 'input', 'array')");
  const list = actions(tab, 'HD-9961');
  assert.deepEqual(list.map((a) => a.id), ['sound-test', 'sound-output', 'sound-test', 'sound-input']);
  assert.deepEqual([list[1].from, list[1].to], ['TEST Monitor speakers', 'TEST Headset']);
  assert.deepEqual([list[0].heard, list[2].heard], [false, true]);
  assert.ok(history(tab, 'HD-9961').includes('On TEST-LT-61: changed the sound output from TEST Monitor speakers to TEST Headset.'));
  assert.ok(json(tab, 'hdState.practiceLog').some((e) => e.type === 'action_taken' && e.action === 'sound-output' && e.to === 'TEST Headset'));
}

// Dock and displays: resolution choices, Keep changes, a room projector.
function testDisplaysAndProjector() {
  const tab = onTicket('HD-9962');
  tab.on('TEST-LT-62');
  tab.screen('TEST-LT-62', 'dock');
  let screen = tab.view('helpdesk/dock');
  assert.match(screen, /data-hd-dock-cable><div class="card-header"[^>]*><strong>TEST table HDMI<\/strong><span class="muted">Cable connected/);
  assert.doesNotMatch(screen, /Plug in the dock|Disconnect the laptop/, 'a cable has no dock buttons');
  assert.match(screen, /<strong>TEST Projector<\/strong><span class="muted">Fuzzy and cut off<\/span>/);
  assert.match(screen, /data-hd-projector="proj"><dt>Native resolution<\/dt><dd>1920 × 1080<\/dd><dt>Input<\/dt><dd>HDMI 1<\/dd><dt>Lamp hours<\/dt><dd>1840<\/dd><dt>Filter<\/dt><dd>Clean<\/dd><dt>Picture<\/dt><dd data-hd-picture>Fuzzy and cut off<\/dd>/);
  assert.match(screen, /<option value="2560 × 1600" selected>2560 × 1600<\/option>/);
  assert.match(screen, /<option value="1920 × 1080" >1920 × 1080 \(Recommended\)<\/option>/);
  assert.match(screen, /<option value="2560 × 1440" selected>2560 × 1440 \(Recommended\)<\/option>/, 'no current: the native one');
  // A pick shows at once and waits; Revert puts it back with nothing logged.
  tab.run("hdDisplayResolution('TEST-LT-62', 'proj', '1920 × 1080')");
  screen = tab.view('helpdesk/dock');
  assert.match(screen, /data-hd-resolution-keep><p><strong id=\"hd-keep-title-proj\">Keep these display settings\?<\/strong>/);
  assert.match(screen, /<strong>TEST Projector<\/strong><span class="muted">Sharp<\/span>/);
  assert.match(screen, /<option value="1920 × 1080" selected>/, 'the list shows the pick');
  tab.run("hdDisplayResolution('TEST-LT-62', 'proj', '1280 × 720')");
  const waiting = json(tab, 'hdMachine("TEST-LT-62").dock.monitors[0].resolution');
  assert.deepEqual([waiting.current, waiting.pending.to], ['2560 × 1600', '1920 × 1080'], 'one change at a time, and nothing kept before Keep');
  // A view-only session refuses Keep but allows Revert: Revert changes nothing.
  const viewOnly = tab.run('hdRemoteViewOnly');
  tab.run('hdRemoteViewOnly = () => true');
  tab.run("hdDisplayKeep('TEST-LT-62', 'proj', true)");
  assert.equal(json(tab, 'hdMachine("TEST-LT-62").dock.monitors[0].resolution').current, '2560 × 1600', 'Keep refused');
  tab.run("hdDisplayKeep('TEST-LT-62', 'proj', false)");
  tab.ctx.hdRemoteViewOnly = viewOnly;
  const reverted = json(tab, 'hdMachine("TEST-LT-62").dock.monitors[0].resolution');
  assert.deepEqual([reverted.current, reverted.pending], ['2560 × 1600', undefined]);
  assert.match(tab.view('helpdesk/dock'), /<strong>TEST Projector<\/strong><span class="muted">Fuzzy and cut off<\/span>/);
  assert.equal(actions(tab, 'HD-9962').length, 0);
  // A save from before Keep-only, reloaded mid-box (current already the pick): Revert puts it back.
  tab.run("Object.assign(hdMachine('TEST-LT-62').dock.monitors[0].resolution, { current:'1920 × 1080', pending:{ from:'2560 × 1600', to:'1920 × 1080' } })");
  tab.run("hdDisplayKeep('TEST-LT-62', 'proj', false)");
  assert.equal(json(tab, 'hdMachine("TEST-LT-62").dock.monitors[0].resolution').current, '2560 × 1600');
  tab.run("hdDisplayResolution('TEST-LT-62', 'proj', 'not a choice')");
  assert.doesNotMatch(tab.view('helpdesk/dock'), /data-hd-resolution-keep/);
  // Keep changes: logged with the old and new value; the picture is Sharp.
  tab.run("hdDisplayResolution('TEST-LT-62', 'proj', '1920 × 1080')");
  tab.run("hdDisplayKeep('TEST-LT-62', 'proj', true)");
  screen = tab.view('helpdesk/dock');
  assert.doesNotMatch(screen, /data-hd-resolution-keep/);
  assert.match(screen, /<dd data-hd-picture>Sharp<\/dd>/);
  const [change] = actions(tab, 'HD-9962');
  assert.deepEqual([change.id, change.monitor, change.from, change.to, change.picture], ['display-resolution', 'proj', '2560 × 1600', '1920 × 1080', 'Sharp']);
  assert.ok(history(tab, 'HD-9962').includes("On TEST-LT-62: changed TEST Projector's resolution from 2560 × 1600 to 1920 × 1080."));
  // The wrong input: No signal, whatever the resolution.
  tab.run("hdDockDo('TEST-LT-62', 'input', 'proj', 'HDMI 2')");
  assert.match(tab.view('helpdesk/dock'), /<strong>TEST Projector<\/strong><span class="muted">No signal<\/span>/);
}

// Module 4's dock and monitors with no new key: exactly as before.
function testOldDockUnchanged() {
  const tab = onTicket('HD-9965');
  tab.on('TEST-LT-65');
  const screen = tab.view('helpdesk/dock');
  assert.doesNotMatch(screen, /data-hd-resolution|Recommended|data-hd-projector|data-hd-dock-cable|data-hd-picture/);
  assert.match(screen, /<strong>TEST Left<\/strong><span class="muted">Showing the desktop<\/span>/);
  assert.match(screen, /Plug in the dock|Dock power connected/);
  // No new screen on a machine without its key.
  for (const [route, title] of [['settings-sound', 'Settings › System › Sound'], ['pc-services', 'Services'], ['outlook-search', 'Outlook › Search › Search Tools › Indexing Status'], ['settings-search', 'Settings › Privacy &amp; security › Searching Windows'], ['outlook-web', 'Outlook on the web']]) {
    assert.equal(tab.view(`helpdesk/${route}`), tab.run(`hdMachineMissing(${JSON.stringify(title.replace('&amp;', '&'))})`), route);
  }
  assert.doesNotMatch(tab.view('helpdesk/windows'), /data-hd-tools="(settings-sound|pc-services|outlook-search|settings-search|outlook-web)"/);
  assert.equal(tab.ps('Start-Service WSearch'), "The term 'Start-Service WSearch' is outside this training shell. Type Get-Help for supported commands.");
  assert.doesNotMatch(tab.ps('Get-Help'), /Start-Service -Name/);
}

// Services on a workstation: the screen and the typed lines earn the same.
function testServices() {
  const viaScreen = onTicket('HD-9963');
  viaScreen.on('TEST-LT-63');
  viaScreen.screen('TEST-LT-63', 'pc-services');
  const screen = viaScreen.view('helpdesk/pc-services');
  assert.match(screen, /data-hd-pc-service="WSearch" data-hd-service-status="Stopped"><td><strong>Windows Search<\/strong><small>WSearch<\/small><\/td><td>[^]*?<\/td><td>Automatic \(Delayed Start\)<\/td><td><button[^>]*data-hd-pc-service-start="WSearch"/);
  assert.doesNotMatch(screen, /data-hd-pc-service-start="TESTOff"/, 'a Disabled service has no Start');
  assert.doesNotMatch(screen, /data-hd-pc-service-start="Spooler"/, 'a running service has no Start');
  viaScreen.run("hdPcServiceStart('TEST-LT-63', 'WSearch')");
  viaScreen.run("hdPcServiceStart('TEST-LT-63', 'WSearch')");
  assert.match(viaScreen.view('helpdesk/pc-services'), /data-hd-pc-service="WSearch" data-hd-service-status="Running"/);

  const viaShell = onTicket('HD-9963');
  viaShell.on('TEST-LT-63');
  assert.match(viaShell.ps('Get-Help'), /Services: Get-Service \[-Name <name>\], Start-Service -Name <name>/);
  assert.equal(viaShell.ps('Get-Service'), ['Status   Name               DisplayName', '------   ----               -----------', 'Stopped  WSearch            Windows Search', 'Running  Spooler            Print Spooler', 'Stopped  TESTOff            TEST Disabled service'].join('\n'));
  assert.equal(viaShell.ps('get-service -name "windows search"'), ['Status   Name               DisplayName', '------   ----               -----------', 'Stopped  WSearch            Windows Search'].join('\n'));
  assert.equal(viaShell.ps('Start-Service TESTOff'), "Start-Service : Service 'TEST Disabled service (TESTOff)' cannot be started due to the following error: Cannot start service TESTOff on computer '.'.");
  viaShell.shell('Start-Service -Name WSearch');
  assert.match(viaShell.ps('Get-Service WSearch'), /Running  WSearch/);
  assert.equal(viaShell.ps('Start-Service WSearch'), '', 'already running: nothing printed, nothing logged');
  // Not in the list: the older answer (no service invented).
  assert.equal(viaShell.ps('Get-Service NoSuch'), "The term 'Get-Service NoSuch' is outside this training shell. Type Get-Help for supported commands.");

  const started = (tab) => actions(tab, 'HD-9963').filter((a) => a.id === 'service-start');
  assert.deepEqual(started(viaScreen).map((a) => [a.service, a.via]), [['WSearch', 'services']]);
  assert.deepEqual(started(viaShell).map((a) => [a.service, a.via]), [['WSearch', 'powershell']]);
  for (const key of ['pc-services', 'service:WSearch', 'service:Spooler', 'service:TESTOff']) {
    assert.ok(seen(viaScreen, 'TEST-LT-63').includes(key), `screen: ${key}`);
    assert.ok(seen(viaShell, 'TEST-LT-63').includes(key), `typed: ${key}`);
  }
  assert.ok(history(viaShell, 'HD-9963').includes('On TEST-LT-63: started Windows Search (WSearch) from PowerShell.'));
}

// The indexer: Outlook's Indexing Status and Searching Windows; the count
// stays while the service is stopped and moves once Windows Search runs.
function testIndexer() {
  const tab = onTicket('HD-9963');
  tab.on('TEST-LT-63');
  tab.screen('TEST-LT-63', 'outlook-search');
  assert.match(tab.view('helpdesk/outlook-search'), /data-hd-indexing-status>Outlook is currently indexing your items\. 34,112 items remaining</);
  tab.run("hdSearchRefresh('TEST-LT-63', 'outlook-search')");
  assert.match(tab.view('helpdesk/outlook-search'), /34,112 items remaining/, 'the same a minute later');
  tab.screen('TEST-LT-63', 'settings-search');
  assert.match(tab.view('helpdesk/settings-search'), /data-hd-indexer="stopped"><strong>Indexer status:<\/strong> The search service is not running</);
  for (const key of ['outlook-indexing', 'searching-windows']) assert.ok(seen(tab, 'TEST-LT-63').includes(key), key);
  tab.ps('Start-Service WSearch');
  assert.match(tab.view('helpdesk/settings-search'), /data-hd-indexer="running"><strong>Indexer status:<\/strong> Indexing in progress\. Search results might not be complete during this time\.<\/p><p class="muted">Indexed: 0 items · Pending: 34,112/);
  tab.run("hdSearchRefresh('TEST-LT-63', 'settings-search')");
  assert.match(tab.view('helpdesk/settings-search'), /Indexed: 1,200 items · Pending: 32,912/);
  tab.screen('TEST-LT-63', 'outlook-search');
  assert.match(tab.view('helpdesk/outlook-search'), /31,712 items remaining/);
  // The seen stamp moves too, so a coach can ask for a look after the fix.
  const at = json(tab, 'hdMachine("TEST-LT-63").seenAt');
  const start = actions(tab, 'HD-9963').findIndex((a) => a.id === 'service-start');
  assert.ok(at['outlook-indexing'] > start, 'Indexing Status read again after the start');
  // No services list: search.running decides, and the count ends at 0.
  const other = onTicket('HD-9964');
  other.on('TEST-LT-64');
  other.run("hdSearchRefresh('TEST-LT-64', 'outlook-search')");
  other.run("hdSearchRefresh('TEST-LT-64', 'outlook-search')");
  assert.match(other.view('helpdesk/outlook-search'), /Outlook has finished indexing all of your items\. 0 items remaining/);
  assert.match(other.view('helpdesk/settings-search'), /Indexing complete\.<\/p><p class="muted">Indexed: 100 items · Pending: 0/);
}

// Outlook on the web: the signed-in user's mailbox; headers only.
function testOutlookWeb() {
  const tab = onTicket('HD-9963');
  tab.on('TEST-LT-63');
  tab.screen('TEST-LT-63', 'outlook-web');
  assert.match(tab.view('helpdesk/outlook-web'), /Signed in as Maya Chen/);
  assert.doesNotMatch(tab.view('helpdesk/outlook-web'), /data-hd-owa-result/);
  tab.type('hd-owa-search', 'Auditor', "hdOwaSearch({ preventDefault() {} }, 'TEST-LT-63')");
  let screen = tab.view('helpdesk/outlook-web');
  assert.match(screen, /data-hd-owa-count>2 results for "Auditor"/);
  assert.equal((screen.match(/data-hd-owa-result/g) || []).length, 2);
  assert.match(screen, /<td>TEST Auditor<\/td><td>TEST findings for July<\/td><td>2026-07-14<\/td>/);
  tab.type('hd-owa-search', 'zzz', "hdOwaSearch({ preventDefault() {} }, 'TEST-LT-63')");
  screen = tab.view('helpdesk/outlook-web');
  assert.match(screen, /data-hd-owa-none>We didn’t find anything/);
  const searches = actions(tab, 'HD-9963').filter((a) => a.id === 'owa-search');
  assert.deepEqual(searches.map((a) => [a.query, a.found]), [['Auditor', 2], ['zzz', 0]]);
  for (const key of ['outlook-web', 'owa-search']) assert.ok(seen(tab, 'TEST-LT-63').includes(key), key);
  // A password is never searched for or saved.
  tab.type('hd-owa-search', 'password: Winter2026!', "hdOwaSearch({ preventDefault() {} }, 'TEST-LT-63')");
  assert.equal(tab.run('JSON.stringify(hdState)').includes('Winter2026'), false);
}

// Inside a remote session the PC's own screens open from its desktop.
function testRemoteDesktopTools() {
  const tab = onTicket('HD-9966');
  tab.run("hdRemoteSetTool('remote-support')");
  tab.run("hdRemoteRequest('TEST-LT-66', false)");
  const screen = tab.view('helpdesk/remote-support');
  assert.match(screen, /data-hd-remote-pc-tools><button data-hd-tools="settings-sound" onclick="hdOpenMachineScreen\('TEST-LT-66','settings-sound'\)">/);
  // View only: the desktop, but none of its settings.
  const view = onTicket('HD-9966');
  view.run('hdRemoteQuickAssist()');
  const code = json(view, 'hdRemoteState(hdTicketById("HD-9966")).pending').code;
  view.type('hd-remote-say', `Your code is ${code}.`, 'hdRemoteSay({ preventDefault() {} })');
  view.run("hdRemoteAskControl('view')");
  const viewed = view.view('helpdesk/remote-support');
  assert.match(viewed, /Connected \(view only\)/);
  assert.doesNotMatch(viewed, /data-hd-remote-pc-tools/);
  // Opened another way, the PC still can't be changed while it is view only.
  view.run("hdSoundSet('TEST-LT-66', 'output', 'headset')");
  assert.equal(json(view, 'hdMachine("TEST-LT-66").sound').output, 'monitor');
  assert.match(view.toasts[view.toasts.length - 1], /^View only: ask for full control to change TEST-LT-66\.$/);
  assert.equal(actions(view, 'HD-9966').some((a) => a.id === 'sound-output'), false);
  view.run('hdRemoteEnd()');
  view.run("hdSoundSet('TEST-LT-66', 'output', 'headset')");
  assert.equal(json(view, 'hdMachine("TEST-LT-66").sound').output, 'headset', 'after the session, as before');
  // Console A's machines with no console B key show no tool grid.
  const other = onTicket('HD-9965');
  assert.equal(other.run("hdRemoteToolsHtml('TEST-LT-65')").includes('settings-sound'), false);
}

// A Prove shift: screens and typed lines recorded with the computer; no tips.
function testProveShift() {
  const tab = sim({ url: proveUrl('test-m10b') });
  tab.on('TEST-LT-63');
  tab.shell('Get-Help');
  assert.doesNotMatch(tab.view('helpdesk/powershell'), /Services: Get-Service/, 'Get-Help names no scenario line');
  tab.screen('TEST-LT-63', 'outlook-search');
  tab.screen('TEST-LT-63', 'settings-search');
  tab.screen('TEST-LT-63', 'pc-services');
  assert.doesNotMatch(tab.view('helpdesk/pc-services'), /callout|status and startup/, 'no tip in a Prove It');
  tab.screen('TEST-LT-63', 'outlook-web');
  assert.doesNotMatch(tab.view('helpdesk/outlook-web'), /on the server/, 'no tip in a Prove It');
  tab.shell('Start-Service WSearch');
  tab.screen('TEST-LT-63', 'outlook-search');
  assert.match(tab.view('helpdesk/outlook-search'), /32,912 items remaining/);
  tab.screen('TEST-LT-63', 'outlook-web');
  tab.type('hd-owa-search', 'auditor', "hdOwaSearch({ preventDefault() {} }, 'TEST-LT-63')");
  tab.type('hd-owa-search', 'password: Winter2026!', "hdOwaSearch({ preventDefault() {} }, 'TEST-LT-63')");
  assert.equal(tab.run('JSON.stringify(hdState)').includes('Winter2026'), false, 'never saved in a Prove It');
  assert.equal(tab.run('hdState.prove.passwordWritten'), true);
  const opened = json(tab, 'hdState.prove.opened');
  for (const source of ['outlook-indexing:TEST-LT-63', 'searching-windows:TEST-LT-63', 'pc-services:TEST-LT-63', 'service:WSearch:TEST-LT-63', 'outlook-web:TEST-LT-63', 'owa-search:TEST-LT-63']) assert.ok(opened.includes(source), source);
  const events = json(tab, 'hdState.prove.events');
  assert.deepEqual(events.filter((e) => e.type === 'action_taken').map((e) => [e.value, e.computer]), [['service-start', 'TEST-LT-63'], ['owa-search', 'TEST-LT-63']]);
  assert.deepEqual(events.filter((e) => e.type === 'command_run').map((e) => e.command), ['Get-Help', 'Start-Service WSearch']);
}

if (require.main !== module) module.exports = { sim };
else {
  testOldShiftsUnchanged();
  testSound();
  testDisplaysAndProjector();
  testOldDockUnchanged();
  testServices();
  testIndexer();
  testOutlookWeb();
  testRemoteDesktopTools();
  testProveShift();
  console.log('hdesk-m10-console-b: ok');
}
