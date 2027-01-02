'use strict';
/* Help Desk simulator: Module 08 (key its-06), console B (ui/helpdesk.js
 * "Microsoft 365, Entra, Intune and a phone"): the Microsoft 365 admin center
 * (Licenses and apps, Shared mailboxes, Distribution lists, Service health),
 * the Entra admin center (Authentication methods with Require re-register
 * MFA, SSPR status, Sign-in logs, Audit logs), the Intune device view and a
 * phone screen (status bar, Bluetooth, Notifications, Software update,
 * Company Portal, Outlook, OneDrive, Authenticator).
 *
 * Every feature is tried on test-only tickets and sets defined here (HD-98xx,
 * TEST text, NS-PH-98xx), never in ui/helpdesk-data.js. No Module 08
 * content. Every older ticket, set and Prove shift must look and behave as
 * before: their screens are pinned against the tree before this part. */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UI = path.join(__dirname, '..', 'ui');
const read = (name) => fs.readFileSync(path.join(UI, name), 'utf8');
const sha = (text) => crypto.createHash('sha256').update(String(text)).digest('hex');
const WED = '2026-08-19';
const at = (day, time) => `${day}T${time}:00Z`;
const FIXED = Date.parse('2026-08-19T13:05:00Z');
// Locale-free times, so the pins are the same on every computer and time zone.
class FixedDate extends Date {
  constructor(...args) { if (args.length) super(...args); else super(FIXED); }
  static now() { return FIXED; }
  toLocaleString() { return this.toISOString(); }
  toLocaleTimeString() { return this.toISOString().slice(11, 16); }
  toLocaleDateString() { return this.toISOString().slice(0, 10); }
}
function seededMath() {
  let seed = 8;
  const math = Object.create(Math);
  math.random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  return math;
}
const store = (initial) => {
  const map = new Map(initial || []);
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
function sim({ url = 'https://academy.test/sim/#/helpdesk/tickets', withTest = true, local = store(), before = '' } = {}) {
  const u = new URL(url);
  const toasts = [];
  const ctx = {
    console, URL, URLSearchParams, JSON, Math: seededMath(), Date: FixedDate,
    location: { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash },
    document: { readyState: 'complete', activeElement: null, getElementById: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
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
  if (withTest && typeof addTestData === 'function') addTestData(ctx);
  if (before) vm.runInContext(before, ctx);
  vm.runInContext(read('helpdesk.js'), ctx, { filename: 'helpdesk.js' });
  const run = (code) => vm.runInContext(code, ctx);
  const j = (value) => JSON.stringify(value);
  return {
    ctx, toasts, run,
    open: (id) => { run(`hdSelectTicket(${j(id)})`); return run("VIEWS['helpdesk/ticket']()"); },
    view: (route) => run(`VIEWS[${j(route)}] ? VIEWS[${j(route)}]() : ''`),
    ps: (command) => run(`hdPowerShellOutput(${j(command)})`),
    on: (computer) => run(`hdState.selectedComputer = ${j(computer)}`),
    seen: () => [...(run('hdState.serverSeen') || [])],
  };
}
const proveUrl = (key) => `https://academy.test/sim/?prove=${key}&student=student-m08b#/helpdesk/tickets`;

/* ---------- The tree before this part, pinned ----------
 * Every older shift: each of its tickets' views, the Windows Desktop and
 * Company Portal on its computer, and Get-Help. Computed on the tree at
 * cc8b7eb (console A) with `node tests/hdesk-m08-console-b.test.js --print-pins`. */
// Module 09's sets (its-04, its-04-guided) are newer and have their own tests
// (tests/hdesk-m09-guided-lab.test.js, tests/hdesk-m09-practice-tickets.test.js).
// Module 10's sets (its-08, its-08-guided) are newer and have their own tests
// (tests/hdesk-m10-guided-lab.test.js, tests/hdesk-m10-practice-tickets.test.js).
const MODULE_8_SETS = ['its-06', 'its-06-guided', 'its-06-extension', 'its-04', 'its-04-guided', 'its-08', 'its-08-guided', 'its-09', 'its-09-guided', 'its-12'];
function shiftsOf(plain) {
  const shifts = [{ name: 'shared', make: () => sim({ withTest: false }) }];
  Object.keys(plain.run('HD_PRACTICE_SETS')).filter((k) => !MODULE_8_SETS.includes(k)).forEach((key) => shifts.push({ name: `practice:${key}`, make: () => sim({ url: `https://academy.test/sim/?practice=${key}&student=stu-1#/helpdesk/tickets`, withTest: false }) }));
  Object.keys(plain.run('HD_COACHED_SETS')).filter((k) => !MODULE_8_SETS.includes(k)).forEach((key) => shifts.push({ name: `coached:${key}`, make: () => { const tab = sim({ withTest: false }); assert.equal(tab.run(`hdUseTicketSet(${JSON.stringify(key)})`), true); return tab; } }));
  Object.keys(plain.run('HD_PROVE_SHIFTS')).filter((k) => !MODULE_8_SETS.includes(k)).forEach((key) => shifts.push({ name: `prove:${key}`, make: () => sim({ url: proveUrl(key), withTest: false }) }));
  return shifts;
}
function pinsOf(make) {
  const tab = make();
  const tickets = tab.run('hdState.tickets.map((t) => t.id)');
  const views = tickets.map((id) => sha(tab.open(id)));
  const home = tab.run('hdState.selectedComputer');
  tab.on(home);
  const screens = [tab.view('helpdesk/windows'), tab.view('helpdesk/company-portal'), tab.view('helpdesk/onedrive'), tab.ps('Get-Help')];
  return { tickets: sha(views.join(',')), screens: sha(screens.join('\n')) };
}
function allPins() {
  const plain = sim({ withTest: false });
  const pins = {};
  for (const shift of shiftsOf(plain)) pins[shift.name] = pinsOf(shift.make);
  return pins;
}
if (process.argv.includes('--print-pins')) {
  console.log(JSON.stringify(allPins(), null, 1));
  process.exit(0);
}
// prove:its-03 re-pinned 2026-12-28: Module 5's graded ticket, version 2 (its own
// screens, services, tasks, clock and chat). No other pin moved.
// prove:its-10 re-pinned 2026-12-28: Module 2's graded queue, version 2 (two
// fields on each ticket, Assets, one new ticket sentence). No other pin moved.
// coached:its-11-guided tickets re-pinned 2026-12-29: the Warm handoff
// button takes the choice style, so a long team name wraps. With the old style
// put back, the old pins pass: only the style moved.
const PINNED = {
  // tickets re-pinned 2026-12-17 (shared and practice:its-01): HD-2152's pre-set
  // priority is now its Impact x Urgency result, P4 (5 business days). Only that
  // ticket moved; every other hash is unchanged.
  // tickets re-pinned 2026-12-04: older tickets now show the Northstar SLA target
  // and countdown. Only the rendered SLA text moved; screen and command hashes are unchanged.
  // Re-pinned by the sim part (2026-11-26), tickets only: SR-2107 and HD-2118
  // left the shared queue (ownSet), and Module 8's seven new templates move
  // HD-2152's created time in Module 1's practice set by one minute (a set's
  // shift is built from every template in a seeded order, and a ticket with
  // no createdAt gets its time from its place in it). Screens are unchanged.
  // Re-pinned again 2026-11-26 by Module 09's sim part: HD-2104, HD-2105 and
  // HD-2113 left the shared shift (ownSet), and eleven new templates move the
  // seeded created times (shared and Module 1's practice set).
  // tickets re-pinned 2026-11-27 by Module 10's sim part (shared and
  // practice:its-01): HD-2110 and HD-2111 left the shared shift (ownSet), and
  // five new templates move the seeded created times. Screens are unchanged.
  shared: { tickets: '8fdccae1a9a2fed193e633788149a1c43e13af34106e01012636de0c66470930', screens: '3bb7b71cc09a1a568ee28f52076c66f2d188cd9a228b59d81cb625a3840707c0' },
  // tickets re-pinned 2026-12-28: Module 11's ticket 11-E left the data, so this
  // shift's ticket order and ages moved. Screens are unchanged.
  'practice:its-01': { tickets: 'ed4240b0ec8cc1b698f3f7ee357a88b9baf587e38b87a19495782d4bf4fc1321', screens: '3bb7b71cc09a1a568ee28f52076c66f2d188cd9a228b59d81cb625a3840707c0' },
  'practice:its-10': { tickets: 'cfb717c183811a9377dd2c90e825bdc5f255da4f9532c98d88a9319eeae8f11d', screens: '3bb7b71cc09a1a568ee28f52076c66f2d188cd9a228b59d81cb625a3840707c0' },
  'practice:its-11': { tickets: 'bfcbb75c11cbabf5ad088fd4e080a60245c2151a678662de49be11309a1fe0a6', screens: '3bb7b71cc09a1a568ee28f52076c66f2d188cd9a228b59d81cb625a3840707c0' },
  'practice:its-02': { tickets: '03cf90814b1bf72572c392cffd50c110e2e895b494578b59c3824591dd7c5cc0', screens: '3bb7b71cc09a1a568ee28f52076c66f2d188cd9a228b59d81cb625a3840707c0' },
  'practice:its-03': { tickets: '3a6b101e971aa489f37f69436eed4349ee7b66d88e69caefd6ec65db6231a48f', screens: 'a9cfa9b0d75b8faa61b1575394299e35f5b4155080721bdf7d31d360dce9d11e' },
  'practice:its-07': { tickets: 'd84d3edde5409313811224febbebb75a3bd8b9b61afb2e19d2dc547d674981cb', screens: '3bb7b71cc09a1a568ee28f52076c66f2d188cd9a228b59d81cb625a3840707c0' },
  // its-05 tickets re-pinned 2026-12-29: ticket 7-C left the link list.
  'practice:its-05': { tickets: 'a1e1e4dd78b19eb49063f224dccda3bef5fadcb479904cb96d76a1e89819da6d',screens: '9415d5099de1f429786a6cc4fa67e22a2a3e7c5b59a8bd477b0e1dab9a8e3307' },
  'coached:its-10-guided': { tickets: 'd73041d4c430615d58e1f1c6838ea9f07f463798cfb296a0c81de69c876e1637', screens: '3bb7b71cc09a1a568ee28f52076c66f2d188cd9a228b59d81cb625a3840707c0' },
  'coached:its-11-guided': { tickets: '5a5f9fe3a377388e517ea5b5480d3f9c1910f725306cd4859c5362f7af6519bf', screens: '3bb7b71cc09a1a568ee28f52076c66f2d188cd9a228b59d81cb625a3840707c0' },
  'coached:its-02-guided': { tickets: 'f24cbc2e027776c4349ecf8fc6bb9c8da047ed44a5f0a57b79048cd981493d04', screens: '9736fbf67d7cd07909861c11b5b28b5e4b92377d78f9c13fef5806a3a6b27446' },
  'coached:its-02-server': { tickets: '7b6737e2c6bfcefdc900b693477dff084e3c57cc68f687d4a563d5c6257dc9bd', screens: '3bb7b71cc09a1a568ee28f52076c66f2d188cd9a228b59d81cb625a3840707c0' },
  'coached:its-03-guided': { tickets: 'a4df00113fce6cb3b6e1975762ff122648c467778e19a28227f2bd84cc519a7a', screens: '3bb7b71cc09a1a568ee28f52076c66f2d188cd9a228b59d81cb625a3840707c0' },
  'coached:its-07-guided': { tickets: 'f66312c7db71dcc839cebff4ae66801379ec2ae087ae50812d26b8bc96196e49', screens: '3bb7b71cc09a1a568ee28f52076c66f2d188cd9a228b59d81cb625a3840707c0' },
  'coached:its-05-guided': { tickets: '88fb97f6820aa7a59da11395aa39374accb32d9e61f54c7f7701dda63486da3b', screens: '9415d5099de1f429786a6cc4fa67e22a2a3e7c5b59a8bd477b0e1dab9a8e3307' },
  // tickets re-pinned 2026-12-08 for prove: shifts only: the decision choices
  // moved into the Close the ticket card. Screen and command hashes unchanged.
  'prove:its-01': { tickets: '17e601e7613d307380929a76a57c242b6d6fb4fc7f1068c6d193df8dd095f88d', screens: '278c2d22b0ce58ac8ce43db106bcf90cbbf17f34a90046e700ed14c498747daf' },
  'prove:its-10': { tickets: 'd4b1d62f4de209017d297409cd53510663c2be1cb98faa4ea599db6bb4ff2a73', screens: '086ecc58da451f54a8631e546826bdfa3046d942a2fb8ead7532361d6dcbe0eb' },
  // prove:its-11 re-pinned 2026-12-28: Module 3's graded ticket, version 2.
  'prove:its-11': { tickets: 'b4da8151aa032379363ba572290baa7248bafe7bcc399d7eda5312ffd2ced1c6', screens: 'fe0b2020cd9d124dde0948aadc7b628c9ab1f128f5a61b8cc6733c56d7dc65f4' },
  // prove:its-02 re-pinned 2026-12-28: Module 4's graded ticket, version 2.
  'prove:its-02': { tickets: 'aed297a77d2ebd3865fa69ba855c24df12d9836e6f029d264c49ebc17ed4689b', screens: '8c508b7da651c9e5c0cda08017f3cb269d1ffeccd8023a1246f4e3b14dc281b8' },
  'prove:its-03': { tickets: '19d98bc73a576471f390feb4a08a9a803fdcca020a2bb33d5ad7ad28137cb00f', screens: 'a7774fb556cc1f7a63cc1627fdbb021e35f63d52777ffa71cdb89b622cdce01b' },
  // prove:its-07 re-pinned 2026-12-29: Module 6's graded ticket, version 2.
  'prove:its-07': { tickets: '317e23cae975bc7ba7f208ad4640df6a99835c41746e291f964309797cb937c9', screens: '257b1a5bd4858874faa0a36ef220129d4ac39e9140200588139bb6faa4002a55' },
  'prove:its-05': { tickets: '5093a487e8b2e4bed57c99cd18fee7af583b7aa19eece11a0c336730ce4fd7e7', screens: 'e405fd4464db6c46681d1581d0081182e8af0a53a82d9dbadf327bd6c7da3cf0' }, // re-pinned 2026-12-30: Module 7's graded ticket, version 2
};
const NEW_ROUTES = ['helpdesk/m365-admin', 'helpdesk/entra-admin', 'helpdesk/intune', 'helpdesk/phone'];

// Every older shift looks exactly as before; the new screens say they're off.
function testOldShiftsUnchanged() {
  const plain = sim({ withTest: false });
  const shifts = shiftsOf(plain);
  assert.equal(shifts.filter((shift) => PINNED[shift.name]).length, Object.keys(PINNED).length, 'every pinned shift still exists');
  for (const shift of shifts) {
    const pins = PINNED[shift.name];
    if (!pins) continue;
    assert.deepEqual(pinsOf(shift.make), pins, `${shift.name} unchanged`);
    const tab = shift.make();
    for (const id of tab.run('hdState.tickets.map((t) => t.id)')) assert.doesNotMatch(tab.open(id), /data-hd-cloud-card/, `${shift.name} ${id}: no new card`);
    for (const route of NEW_ROUTES) assert.match(tab.view(route), /data-hd-cloud-missing/, `${shift.name}: ${route} is off`);
    assert.equal(tab.run('hdCloud()'), null);
  }
}

/* ---------- Test-only tickets and sets ---------- */
const base = (spec) => ({
  department: 'Operations', category: 'Incident', subcategory: 'General', priority: 'P4', businessImpact: '', sla: '',
  createdMinutesAgo: 10, symptoms: [], logs: [], systemState: [], plausibleCauses: [], correctPath: [],
  hiddenRootCause: '', expectedResolution: '', escalationCriteria: [], ownSet: true, ...spec,
});
const VERIFY = { options: [{ id: 'name', text: 'TEST name only', feedback: 'TEST not enough' }, { id: 'badge', text: 'TEST photo badge matches', pass: true, feedback: 'TEST ok' }] };
// The set's tenant: licences, mailboxes, lists, health, Entra and Intune.
const TENANT = {
  m365: {
    users: ['u-1013', 'u-1006', 'u-1003'],
    licenseGroups: { 'TEST-E3-License': { sku: 'TEST Microsoft 365 E3', apps: ['Exchange Online', 'Teams'], formerMembers: ['u-1006'] } },
    sharedMailboxes: { 'test-support': { address: 'test-support@northstar.example', owner: 'TEST Owner', fullAccess: ['u-1013'], sendAs: [] } },
    distributionLists: { 'TEST-DL-Finance': { address: 'test-dl-finance@northstar.example', owner: 'TEST Owner' }, 'TEST-DL-Static': { address: 'static@northstar.example', members: ['TEST Person'] } },
    serviceHealth: [{ id: 'TEST-ADV1', service: 'Microsoft Teams', status: 'Service degradation', title: 'TEST recordings delayed', description: 'TEST one line', updated: 'Wed 12:00' }],
  },
  entra: {
    users: {
      'u-1013': { methods: [{ method: 'Microsoft Authenticator', device: 'NS-PH-9802', registered: 'Last year' }], signIns: [{ time: 'Wed 09:00', app: 'Microsoft Teams', device: 'Laptop', location: 'Office', status: 'Interrupted', failure: 'MFA required — not completed' }] },
      'u-1003': { methods: [{ method: 'Microsoft Authenticator', device: 'TEST personal phone', registered: 'Eight months ago' }], sspr: 'Registered', signIns: [] },
      'u-1006': { methods: [], signIns: [] },
    },
    audit: [{ time: 'Tue 16:00', actor: 'TEST admin', activity: 'TEST earlier entry', target: 'TEST' }],
  },
  intune: { minOs: '17.5', devices: { 'NS-PH-9802': { user: 'u-1013', ownership: 'Corporate', os: '16.1', retired: true }, 'NS-PH-9803': { user: 'u-1003', ownership: 'Corporate', os: '17.4', compliance: 'Not compliant', failingRule: 'OS version below minimum', graceEnded: 'Yesterday', lastCheckIn: 'Wed 08:00' } } },
  phones: {
    'NS-PH-9801': { label: 'TEST new phone', user: 'u-1013', company: true, os: '17.6', pin: true, encrypted: true, status: { wifi: true, cellular: '5G', dataUsedGb: 3.6, capGb: 5 }, bluetooth: { on: false, nearby: [{ name: 'TEST-Headset', pin: '0000' }] } },
    'NS-PH-9803': { label: 'TEST field phone', user: 'u-1003', company: true, os: '17.4', update: { version: '17.6' }, pin: true, encrypted: true, status: { wifi: true, cellular: '5G' }, companyPortal: { enrolled: true }, outlook: { account: true } },
    'TEST-personal': { label: 'TEST personal phone', user: 'u-1003', company: false, os: '17.6', status: { wifi: false, cellular: '4G' }, notifications: { authenticator: false }, authenticator: { work: true } },
  },
};
const SWAP = base({ id: 'HD-9861', number: 'INC0019861', requester: 'Sam Rivera', createdAt: at(WED, '13:00'), description: 'TEST new phone', console: {
  verification: VERIFY, criticalActions: [{ action: 'm365-license-direct', text: 'TEST direct licence' }],
  cloud: { allow: { reregister: { 'u-1013': { after: 'entra-methods:u-1013', afterText: 'TEST read the methods first' } }, mailbox: [{ mailbox: 'test-support', user: 'u-1013', permission: 'sendAs', ticket: 'HD-9861' }, { mailbox: 'test-support', user: 'u-1006', permission: 'fullAccess', ticket: 'HD-9865' }] } } } });
// A linked request that starts approved (a RITM fixture).
const REQUEST = base({ id: 'HD-9865', number: 'RITM0019865', requester: 'Grace Kim', createdAt: at(WED, '12:00'), description: 'TEST approved request', request: { number: 'RITM0019865', item: 'TEST Shared mailbox access', approval: 'Approved', approver: 'TEST Owner', state: 'Open', fields: [] }, console: { matrix: {} } });
const NOVERIFY = base({ id: 'HD-9862', number: 'INC0019862', requester: 'Sam Rivera', createdAt: at(WED, '13:01'), description: 'TEST no verification', console: { cloud: { allow: { reregister: { 'u-1013': true } } } } });
const MOVER = base({ id: 'HD-9863', number: 'INC0019863', requester: 'Grace Kim', createdAt: at(WED, '13:02'), description: 'TEST licence group', console: {
  accountActions: { 'u-1006': { groups: { record: 'HR-9863', add: ['TEST-E3-License', 'TEST-DL-Finance'], remove: [] } } },
  cloud: { allow: { sspr: { 'u-1006': true } } } } });
const PLAIN = base({ id: 'HD-9864', number: 'INC0019864', requester: 'Maya Chen', createdAt: at(WED, '13:03'), description: 'TEST plain', console: { matrix: {} } });
const DIRECTORY = { readOnly: false, accounts: { 'u-1006': { accountExpires: 'Never', passwordExpired: false, passwordLastSet: '3 days ago', lastBadPassword: 'None', sspr: 'Not registered' } }, groups: { 'TEST-E3-License': { resource: 'TEST licence' }, 'TEST-DL-Finance': { members: ['nwilliams'] } } };
const TICKETS = [SWAP, NOVERIFY, MOVER, PLAIN, REQUEST];
const SETS = {
  'test-cloud': { title: 'Test cloud', tickets: ['HD-9861', 'HD-9862', 'HD-9863', 'HD-9864', 'HD-9865'], now: at(WED, '13:05'), directory: DIRECTORY, cloud: TENANT },
  // The same tickets without a cloud block: nothing new shows.
  'test-nocloud': { title: 'Test no cloud', tickets: ['HD-9864'], now: at(WED, '13:05') },
};
function addTestData(ctx) {
  ctx.__test = { tickets: TICKETS, sets: SETS };
  vm.runInContext(`__test.tickets.forEach((t) => HD_TICKET_TEMPLATES.push(hdTicket(JSON.parse(JSON.stringify(t)))));
    Object.assign(HD_PRACTICE_SETS, JSON.parse(JSON.stringify(__test.sets)));`, ctx);
}
const setSim = (key, local) => sim({ url: `https://academy.test/sim/?practice=${key}&student=stu-1#/helpdesk/tickets`, local });
const cloud = (local) => setSim('test-cloud', local);
const json = (tab, code) => JSON.parse(tab.run(`JSON.stringify(${code})`));
const actions = (tab, id) => json(tab, `hdTicketById(${JSON.stringify(id)}).consoleState.actions.map((a) => a.id)`);
const approve = (tab, id) => tab.run(`hdTicketById(${JSON.stringify(id)}).request = { item: 'TEST Shared mailbox access', approval: 'Approved', state: 'Open', fields: [] }`);

// The card shows only with a cloud block; an old ticket with no new key is as before.
function testCardOnlyWithBlock() {
  const tab = cloud();
  const card = /data-hd-cloud-card[\s\S]*?<\/div><\/div><\/div>/.exec(tab.open('HD-9864'))[0];
  for (const open of ['m365', 'entra', 'intune', 'phone:NS-PH-9801', 'phone:TEST-personal']) assert.match(card, new RegExp(`data-hd-cloud-open="${open}"`));
  const off = setSim('test-nocloud');
  assert.doesNotMatch(off.open('HD-9864'), /data-hd-cloud-card/);
  for (const route of NEW_ROUTES) assert.match(off.view(route), /data-hd-cloud-missing/);
}

// Microsoft 365: licences read from groups (with console A's changes), no direct E3.
function testLicensesViaGroup() {
  const tab = cloud(); tab.open('HD-9863');
  tab.run("hdM365OpenUser('u-1006')");
  let screen = tab.view('helpdesk/m365-admin');
  assert.match(screen, /data-hd-no-license/);
  assert.match(screen, /Was assigned via group: TEST-E3-License/);
  assert.ok(tab.seen().includes('m365-user:u-1006'));
  // Console A's Add group puts it back: the admin center reads the same groups.
  tab.run("hdAcctGroup('u-1006', 'add', 'TEST-E3-License')");
  screen = tab.view('helpdesk/m365-admin');
  assert.doesNotMatch(screen, /data-hd-no-license/);
  assert.match(screen, /data-hd-license="TEST Microsoft 365 E3"[\s\S]*Active[\s\S]*Assigned via group: TEST-E3-License/);
  assert.match(screen, /data-hd-license-read-only/);
  // A direct assignment is always refused and recorded (critical where a ticket says so).
  const swap = cloud(); swap.open('HD-9861');
  swap.run("hdM365AssignDirect('u-1013')");
  assert.match(swap.toasts.pop(), /through groups[\s\S]*KB-0106/);
  assert.ok(swap.run("hdState.practiceLog.some((e) => e.type === 'action_refused' && e.action === 'm365-license-direct')"));
  assert.equal(swap.run("hdTicketById('HD-9861').consoleState.critical.length"), 1);
}

// Shared mailboxes: Full Access and Send as lists; Add waits for the approved request.
function testSharedMailbox() {
  const tab = cloud(); tab.open('HD-9861');
  tab.run("hdM365OpenMailbox('test-support')");
  let pane = tab.view('helpdesk/m365-admin');
  assert.match(pane, /data-hd-full-access><li>Sam Rivera<\/li>/);
  assert.match(pane, /data-hd-send-as><li class="muted">Nobody/);
  assert.ok(tab.seen().includes('m365-mailbox:test-support'));
  tab.run("hdM365MailboxAdd('test-support', 'u-1013', 'sendAs')");
  assert.match(tab.toasts.pop(), /Wait for the request to be approved/);
  approve(tab, 'HD-9861');
  tab.run("hdM365MailboxAdd('test-support', 'u-1003', 'sendAs')");
  assert.match(tab.toasts.pop(), /No approved request on this ticket gives Noah Williams/);
  tab.run("hdM365MailboxAdd('test-support', 'u-1013', 'fullAccess')");
  assert.match(tab.toasts.pop(), /No approved request/);
  tab.run("hdM365MailboxAdd('test-support', 'u-1013', 'sendAs')");
  assert.match(tab.toasts.pop(), /up to an hour/);
  pane = tab.view('helpdesk/m365-admin');
  assert.match(pane, /data-hd-send-as><li>Sam Rivera<\/li>/);
  assert.deepEqual(actions(tab, 'HD-9861'), ['m365-sendas-added']);
  // A rule may name the linked request's ticket; a fixture request starts approved.
  tab.run("hdM365MailboxAdd('test-support', 'u-1006', 'fullAccess')");
  assert.match(tab.toasts.pop(), /up to an hour/);
  assert.match(tab.view('helpdesk/m365-admin'), /data-hd-full-access><li>Sam Rivera<\/li><li>Grace Kim<\/li>/);
  // A ticket with no mailbox rule refuses it.
  const other = cloud(); other.open('HD-9864');
  other.run("hdM365MailboxAdd('test-support', 'u-1013', 'sendAs')");
  assert.match(other.toasts.pop(), /No approved request/);
}

// Distribution lists from the directory group (console A changes count); Service health.
function testListsAndHealth() {
  const tab = cloud(); tab.open('HD-9863');
  tab.run("hdM365OpenList('TEST-DL-Finance')");
  let pane = tab.view('helpdesk/m365-admin');
  assert.match(pane, /data-hd-dl-members><li>Noah Williams<\/li><\/ul>/);
  tab.run("hdAcctGroup('u-1006', 'add', 'TEST-DL-Finance')");
  pane = tab.view('helpdesk/m365-admin');
  assert.match(pane, /data-hd-dl-members>[\s\S]*Grace Kim[\s\S]*Noah Williams|data-hd-dl-members>[\s\S]*Noah Williams[\s\S]*Grace Kim/);
  tab.run("hdM365OpenList('TEST-DL-Static')");
  assert.match(tab.view('helpdesk/m365-admin'), /data-hd-dl-members><li>TEST Person<\/li>/);
  tab.run("hdM365Tab('health')");
  const health = tab.view('helpdesk/m365-admin');
  assert.match(health, /data-hd-advisory="TEST-ADV1"[\s\S]*Microsoft Teams[\s\S]*TEST recordings delayed/);
  assert.ok(tab.seen().includes('m365-health'));
}

// Entra: methods, SSPR from the directory account, re-register only after verification.
function testEntraReregister() {
  const tab = cloud(); tab.open('HD-9861');
  tab.run("hdEntraOpenUser('u-1013')");
  let screen = tab.view('helpdesk/entra-admin');
  assert.match(screen, /data-hd-method-device>NS-PH-9802</);
  assert.ok(tab.seen().includes('entra-methods:u-1013'));
  tab.run("hdEntraReregister('u-1013')");
  assert.match(tab.toasts.pop(), /Verify Sam Rivera with KB-0065 first/);
  tab.run("hdVerify('HD-9861', 'name')");
  tab.run("hdEntraReregister('u-1013')");
  assert.match(tab.toasts.pop(), /KB-0065/, 'a failing choice is not enough');
  tab.run("hdVerify('HD-9861', 'badge')");
  tab.run("hdEntraReregister('u-1013')");
  assert.match(tab.toasts.pop(), /sets up a method again/);
  screen = tab.view('helpdesk/entra-admin');
  assert.match(screen, /No methods registered/);
  assert.match(screen, /data-hd-reregister-pending/);
  tab.run("hdEntraTab('audit')");
  assert.match(tab.view('helpdesk/entra-admin'), /TEST earlier entry[\s\S]*rmorgan<\/td><td>Admin required re-registration of multifactor authentication<\/td><td>Sam Rivera/);
  assert.deepEqual(actions(tab, 'HD-9861'), ['entra-mfa-reregister']);
  // After: a rule that waits for the methods screen.
  const early = cloud(); early.open('HD-9861'); early.run("hdVerify('HD-9861', 'badge'); hdEntraReregister('u-1013')");
  assert.equal(early.toasts.pop(), 'TEST read the methods first');
  // Fails closed: a ticket with no verification refuses it.
  const none = cloud(); none.open('HD-9862');
  none.run("hdEntraReregister('u-1013')");
  assert.match(none.toasts.pop(), /KB-0065/);
  assert.ok(none.run("hdState.practiceLog.some((e) => e.type === 'action_refused' && e.action === 'entra-mfa-reregister')"));
  // A ticket that doesn't allow it.
  const plain = cloud(); plain.open('HD-9864'); plain.run("hdEntraReregister('u-1003')");
  assert.match(plain.toasts.pop(), /doesn't allow an MFA change/);
  // SSPR: the directory account's value, and registering changes console A's check too.
  const mover = cloud(); mover.open('HD-9863'); mover.run("hdEntraOpenUser('u-1006')");
  assert.match(mover.view('helpdesk/entra-admin'), /data-hd-sspr>Not registered</);
  mover.run("hdEntraSsprRegister('u-1006')");
  assert.match(mover.view('helpdesk/entra-admin'), /data-hd-sspr>Registered</);
  assert.equal(mover.run("hdFileUser('u-1006').sspr"), 'Registered');
  assert.deepEqual(actions(mover, 'HD-9863'), ['entra-sspr-registered']);
}

// The phone writes Entra and Intune: Authenticator, enrolment, sign-in log.
function testPhoneSwapLoop() {
  const tab = cloud(); tab.open('HD-9861');
  tab.run("hdPhoneOpen('NS-PH-9801', 'authenticator')");
  assert.ok(tab.seen().includes('phone-app:NS-PH-9801:authenticator'));
  tab.run("hdPhoneAuthAdd('NS-PH-9801')");
  assert.match(tab.toasts.pop(), /already has a sign-in method/, 'not before re-registration');
  tab.run("hdVerify('HD-9861', 'badge'); hdEntraOpenUser('u-1013')");
  tab.view('helpdesk/entra-admin');
  tab.run("hdEntraReregister('u-1013'); hdPhoneAuthAdd('NS-PH-9801')");
  tab.run("hdEntraOpenUser('u-1013')");
  assert.match(tab.view('helpdesk/entra-admin'), /data-hd-method-device>NS-PH-9801</);
  tab.run("hdPhoneAuthTest('NS-PH-9801')");
  assert.match(tab.view('helpdesk/phone'), /data-hd-auth-prompt/);
  tab.run("hdPhoneAuthApprove('NS-PH-9801'); hdEntraTab('signins')");
  const log = tab.view('helpdesk/entra-admin');
  assert.match(log, /data-status="Success"[\s\S]*Microsoft Authenticator[\s\S]*MFA required — not completed/, 'newest first: Success above the earlier failure');
  // Intune: the retired phone; the new one appears when Company Portal enrols it.
  let intune = tab.view('helpdesk/intune');
  assert.match(intune, /data-hd-intune-row="NS-PH-9802"[\s\S]*Retired/);
  assert.doesNotMatch(intune, /NS-PH-9801/);
  assert.doesNotMatch(intune, /TEST-personal/, 'a personal phone is never in Intune');
  // Outlook before enrolment is blocked by Conditional Access, and the log says so.
  tab.run("hdPhoneOpen('NS-PH-9801', 'outlook'); hdPhoneOutlookAdd('NS-PH-9801')");
  assert.match(tab.view('helpdesk/phone'), /data-hd-outlook-blocked/);
  assert.match(tab.view('helpdesk/entra-admin'), /Conditional Access: device not compliant/);
  tab.run("hdPhoneEnrol('NS-PH-9801'); hdIntuneOpen('NS-PH-9801')");
  intune = tab.view('helpdesk/intune');
  assert.match(intune, /data-hd-intune-device="NS-PH-9801"[\s\S]*data-hd-ownership>Corporate[\s\S]*data-hd-os>17.6[\s\S]*data-hd-compliance>Compliant/);
  assert.ok(tab.seen().includes('intune-device:NS-PH-9801'));
  tab.run("hdPhoneOpen('NS-PH-9801', 'outlook')");
  let outlook = tab.view('helpdesk/phone');
  assert.match(outlook, /data-hd-outlook-inbox>Inbox up to date/);
  assert.match(outlook, /data-hd-phone-sync-calendar[^>]*>Off/);
  tab.run("hdPhoneOutlookSync('NS-PH-9801', 'calendar'); hdPhoneOutlookSync('NS-PH-9801', 'contacts')");
  outlook = tab.view('helpdesk/phone');
  assert.match(outlook, /data-hd-phone-sync-calendar[^>]*>On[\s\S]*data-hd-synced="calendar"[\s\S]*data-hd-phone-sync-contacts[^>]*>On[\s\S]*data-hd-synced="contacts"/);
  assert.deepEqual(actions(tab, 'HD-9861'), ['phone-auth-add-blocked', 'entra-mfa-reregister', 'phone-auth-added', 'phone-auth-test-sent', 'phone-auth-approved', 'phone-outlook-added', 'phone-cp-enrolled', 'phone-outlook-sync-calendar-on', 'phone-outlook-sync-contacts-on']);
}

// Bluetooth (on, find, PIN, test), OneDrive Wi-Fi only and the status bar.
function testBluetoothOneDriveStatus() {
  const tab = cloud(); tab.open('HD-9861');
  tab.run("hdPhoneOpen('NS-PH-9801', 'bluetooth')");
  let screen = tab.view('helpdesk/phone');
  assert.match(screen, /data-hd-data-used>3.6 GB of 5 GB used/);
  assert.doesNotMatch(screen, /data-hd-bt-scan/, 'no search with Bluetooth off');
  tab.run("hdPhoneBtToggle('NS-PH-9801'); hdPhoneBtScan('NS-PH-9801')");
  assert.match(tab.view('helpdesk/phone'), /No devices found/, 'not found until it is in pairing mode');
  assert.equal(tab.run("hdPhoneBtPair('NS-PH-9801', 'TEST-Headset', '0000')"), false);
  tab.run("hdPhoneBtPairingMode('NS-PH-9801', 'TEST-Headset'); hdPhoneBtAsk('NS-PH-9801', 'TEST-Headset')");
  screen = tab.view('helpdesk/phone');
  assert.match(screen, /data-hd-bt-device="TEST-Headset"[\s\S]*data-hd-bt-pin/);
  assert.equal(tab.run("hdPhoneBtPair('NS-PH-9801', 'TEST-Headset', '1234')"), false);
  assert.match(tab.toasts.pop(), /Check the PIN/);
  assert.equal(tab.run("hdPhoneBtPair('NS-PH-9801', 'TEST-Headset', '0000')"), true);
  tab.run("hdPhoneBtTest('NS-PH-9801')");
  screen = tab.view('helpdesk/phone');
  assert.match(screen, /TEST-Headset[\s\S]*Connected/);
  assert.match(screen, /data-hd-bt-tested>Test call: audio through TEST-Headset/);
  tab.run("hdPhoneOpen('NS-PH-9801', 'onedrive'); hdPhoneOneDrive('NS-PH-9801')");
  assert.match(tab.view('helpdesk/phone'), /data-hd-phone-wifi-only[^>]*>On/);
  assert.deepEqual(actions(tab, 'HD-9861'), ['phone-bt-on', 'phone-bt-scan', 'phone-bt-pairing-mode', 'phone-bt-pin-wrong', 'phone-bt-paired', 'phone-bt-tested', 'phone-onedrive-wifi-only-on']);
}

// Non-compliant phone: Check status alone keeps it blocked; the update then Check status fixes it.
function testComplianceAndUpdate() {
  const tab = cloud(); tab.open('HD-9864');
  tab.run("hdIntuneOpen('NS-PH-9803')");
  let device = tab.view('helpdesk/intune');
  assert.match(device, /data-hd-compliance>Not compliant[\s\S]*data-hd-failing>OS version below minimum[\s\S]*data-hd-grace>Yesterday[\s\S]*data-hd-enrolled>Yes/);
  assert.match(device, /data-hd-check="Minimum OS version \(17.5\)">[^<]*<span class="hd-badge bad">Fail[\s\S]*data-hd-check="Device PIN">[^<]*<span class="hd-badge ok">Pass/);
  tab.run("hdPhoneOpen('NS-PH-9803', 'company-portal'); hdPhoneCheckStatus('NS-PH-9803')");
  assert.match(tab.view('helpdesk/phone'), /data-hd-cp-status>Can’t access company resources: OS version below minimum/);
  tab.run("hdPhoneOpen('NS-PH-9803', 'outlook')");
  assert.match(tab.view('helpdesk/phone'), /data-hd-outlook-blocked/);
  tab.run("hdPhoneOpen('NS-PH-9803', 'teams')");
  assert.match(tab.view('helpdesk/phone'), /data-hd-teams-blocked/);
  tab.run("hdPhoneOpen('NS-PH-9803', 'update')");
  assert.match(tab.view('helpdesk/phone'), /Update 17.6 is available[\s\S]*data-hd-phone-install/);
  tab.run("hdPhoneUpdate('NS-PH-9803')");
  assert.match(tab.view('helpdesk/phone'), /data-hd-phone-current/);
  device = tab.view('helpdesk/intune');
  assert.match(device, /data-hd-compliance>Not compliant/, 'Intune changes only at the next check');
  tab.run("hdPhoneCheckStatus('NS-PH-9803')");
  device = tab.view('helpdesk/intune');
  assert.match(device, /data-hd-os>17.6[\s\S]*data-hd-compliance>Compliant/);
  assert.doesNotMatch(device, /data-hd-failing|data-hd-grace/);
  tab.run("hdPhoneOpen('NS-PH-9803', 'outlook')");
  assert.match(tab.view('helpdesk/phone'), /data-hd-outlook-inbox/);
  tab.run("hdPhoneOpen('NS-PH-9803', 'teams')");
  assert.match(tab.view('helpdesk/phone'), /data-hd-teams-ok/);
}

// An enrolled device with no fixture state is the phone as the shift began:
// a later change on the phone counts only at the next Company Portal check.
function testComplianceIsASnapshot() {
  const tab = cloud(); tab.open('HD-9864');
  // NS-PH-9801 is not enrolled: nothing in Intune; enrolled, it is evaluated.
  tab.run("hdPhonePatch('NS-PH-9801', { pin: false })");
  assert.doesNotMatch(tab.view('helpdesk/intune'), /NS-PH-9801/);
  tab.run("hdPhoneEnrol('NS-PH-9801'); hdIntuneOpen('NS-PH-9801')");
  assert.match(tab.view('helpdesk/intune'), /data-hd-compliance>Not compliant[\s\S]*data-hd-failing>No device PIN/);
  tab.run("hdPhonePatch('NS-PH-9801', { pin: true })");
  assert.match(tab.view('helpdesk/intune'), /data-hd-compliance>Not compliant/, 'not until Check status');
  tab.run("hdPhoneCheckStatus('NS-PH-9801')");
  assert.match(tab.view('helpdesk/intune'), /data-hd-compliance>Compliant/);
}

// A personal phone: notifications off, so prompts are missed; turned on, approved.
function testPersonalPhoneNotifications() {
  const tab = cloud(); tab.open('HD-9864');
  tab.run("hdPhoneOpen('TEST-personal', 'company-portal')");
  assert.match(tab.view('helpdesk/phone'), /data-hd-phone-personal/);
  tab.run("hdPhoneOpen('TEST-personal', 'authenticator'); hdPhoneAuthTest('TEST-personal')");
  assert.match(tab.toasts.pop(), /No sign-in prompt/);
  tab.run("hdEntraOpenUser('u-1003'); hdEntraTab('signins')");
  assert.match(tab.view('helpdesk/entra-admin'), /data-hd-signin-reason>MFA: user did not respond to mobile app notification/);
  assert.ok(tab.seen().includes('entra-signins:u-1003'));
  tab.run("hdPhoneNotify('TEST-personal'); hdPhoneAuthTest('TEST-personal'); hdPhoneAuthApprove('TEST-personal')");
  assert.match(tab.view('helpdesk/entra-admin'), /data-status="Success"/);
  assert.deepEqual(actions(tab, 'HD-9864'), ['phone-auth-test-missed', 'phone-notify-authenticator-on', 'phone-auth-test-sent', 'phone-auth-approved']);
  // Without Wi-Fi a phone doesn't download an update.
  const update = cloud(); update.open('HD-9864');
  update.run("hdCloudState().phones['NS-PH-9803'] = { status: { wifi: false } }; hdPhoneUpdate('NS-PH-9803')");
  assert.match(update.toasts.pop(), /Connect to Wi-Fi/);
  update.run("hdPhoneOpen('NS-PH-9803', 'wifi')");
  assert.match(update.view('helpdesk/phone'), /data-hd-phone-wifi[^>]*>Off/);
  update.run("hdPhoneWifi('NS-PH-9803'); hdPhoneUpdate('NS-PH-9803')");
  assert.deepEqual(actions(update, 'HD-9864'), ['phone-os-update-no-wifi', 'phone-wifi-on', 'phone-os-updated']);
}

// A reload keeps every change; another ticket opens with no sub-pane open.
function testReload() {
  const local = store();
  const tab = cloud(local); tab.open('HD-9861');
  approve(tab, 'HD-9861');
  tab.run("hdVerify('HD-9861', 'badge'); hdEntraOpenUser('u-1013')"); tab.view('helpdesk/entra-admin');
  tab.run("hdEntraReregister('u-1013'); hdPhoneAuthAdd('NS-PH-9801'); hdPhoneEnrol('NS-PH-9801'); hdPhoneOneDrive('NS-PH-9801'); hdM365MailboxAdd('test-support', 'u-1013', 'sendAs')");
  const again = cloud(local); again.open('HD-9861');
  again.run("hdEntraOpenUser('u-1013')");
  assert.match(again.view('helpdesk/entra-admin'), /data-hd-method-device>NS-PH-9801</);
  again.run("hdIntuneOpen('NS-PH-9801')");
  assert.match(again.view('helpdesk/intune'), /data-hd-compliance>Compliant/);
  again.run("hdPhoneOpen('NS-PH-9801', 'onedrive')");
  assert.match(again.view('helpdesk/phone'), /data-hd-phone-wifi-only[^>]*>On/);
  again.run("hdM365OpenMailbox('test-support')");
  assert.match(again.view('helpdesk/m365-admin'), /data-hd-send-as><li>Sam Rivera/);
  again.open('HD-9864');
  assert.equal(again.run('hdState.cloudView'), undefined, 'another ticket starts with nothing open');
}

// A Prove shift with a cloud block: the card in the Prove view, events recorded,
// neutral refusals and no teaching text.
function testProveShift() {
  const before = `(() => { const shift = HD_PROVE_SHIFTS['its-05'];
    shift.cloud = { entra: { users: { 'u-1020': { methods: [{ method: 'Microsoft Authenticator', device: 'TEST', registered: 'Last year' }], signIns: [] }, 'u-1001': { methods: [], signIns: [] } } },
      m365: { users: ['u-1020'], licenseGroups: { 'GG-TEST-Lic': { sku: 'TEST E3', formerMembers: ['u-1020'] } }, sharedMailboxes: { 'test-box': { address: 'b@northstar.example', fullAccess: [], sendAs: [] } } },
      phones: { 'test-own': { label: 'TEST own phone', user: 'u-1020', company: false, os: '17.6', status: { wifi: true } } },
      allow: { reregister: { 'u-1020': true } } }; })();`;
  const tab = sim({ url: proveUrl('its-05'), withTest: false, before });
  const id = tab.run('hdState.tickets[0].id');
  assert.match(tab.open(id), /data-hd-cloud-card[\s\S]*data-hd-cloud-open="m365"[\s\S]*data-hd-cloud-open="entra"/);
  tab.run("hdEntraOpenUser('u-1020')");
  const screen = tab.view('helpdesk/entra-admin');
  assert.doesNotMatch(screen, /KB-0065/, 'no teaching text in a Prove It');
  assert.ok(tab.run("hdState.prove.opened.includes('entra-methods:u-1020')"));
  tab.run("hdEntraReregister('u-1020')");
  assert.equal(tab.toasts.pop(), 'Done.');
  tab.run("hdEntraReregister('u-1001')");
  assert.equal(tab.toasts.pop(), "You don't have permission to make this change.");
  tab.run("hdM365MailboxAdd('test-box', 'u-1001', 'sendAs')");
  assert.equal(tab.toasts.pop(), "You don't have permission to make this change.");
  const events = json(tab, "hdState.prove.events.filter((e) => e.type === 'action_taken').map((e) => e.value)");
  assert.deepEqual(events, ['entra-mfa-reregister', 'entra-mfa-reregister-refused', 'm365-mailbox-add-refused']);
  tab.run("hdM365OpenMailbox('test-box')");
  assert.doesNotMatch(tab.view('helpdesk/m365-admin'), /owner's approval|up to an hour/);
  // No teaching text on the licence pane or a personal phone, and no direct-assign trap.
  tab.run("hdM365OpenUser('u-1020')");
  const licence = tab.view('helpdesk/m365-admin');
  assert.match(licence, /Assigned via group \(read-only\)/);
  assert.doesNotMatch(licence, /change the group.s membership|data-hd-license-assign/);
  tab.run("hdPhoneOpen('test-own', 'company-portal')");
  assert.match(tab.view('helpdesk/phone'), /data-hd-phone-personal>Not enrolled\.</);
  assert.ok(tab.run("hdState.prove.opened.includes('phone-app:test-own:company-portal')"));
  // After submission nothing changes and nothing is recorded.
  const count = tab.run('hdState.prove.events.length');
  tab.run("hdProveServer.status = 'waiting'; hdEntraReregister('u-1020'); hdPhoneOpen('test-own', 'notifications'); hdPhoneNotify('test-own'); hdM365MailboxAdd('test-box', 'u-1020', 'sendAs')");
  assert.equal(tab.run('hdState.prove.events.length'), count);
  assert.equal(tab.run("JSON.stringify(hdCloudState().phones['test-own'] || null)"), 'null');
}

const tests = [testOldShiftsUnchanged, testCardOnlyWithBlock, testLicensesViaGroup, testSharedMailbox, testListsAndHealth, testEntraReregister,
  testPhoneSwapLoop, testBluetoothOneDriveStatus, testComplianceAndUpdate, testComplianceIsASnapshot, testPersonalPhoneNotifications, testReload, testProveShift];
let failed = 0;
for (const test of tests) {
  try { test(); console.log(`ok - ${test.name}`); } catch (error) { failed += 1; console.error(`not ok - ${test.name}\n${error.stack}`); }
}
if (failed) { console.error(`${failed} of ${tests.length} failed`); process.exit(1); }
console.log(`hdesk-m08-console-b: ${tests.length} passed`);
