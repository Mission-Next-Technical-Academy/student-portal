'use strict';
/* Help Desk simulator: Module 7 (key its-05), the server screens, the change
 * request form, the AD Profile block and the Training Domain (ui/helpdesk.js).
 * Every screen is tried on a test-only ticket (HD-99xx, TEST names) defined
 * here. Older tickets and graded shifts must look as they did before. */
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
const FIXED = Date.parse('2026-08-19T14:00:00Z');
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
    json: (code) => JSON.parse(run(`JSON.stringify(${code})`)),
  };
}

/* ---------- Older shifts, pinned on the screens-A branch at dfa3e68 ----------
 * A graded shift (HD-2128's), the guided lab and the practice tickets: every
 * ticket page, the server, directory, DNS and DHCP screens, and the menu.
 * Recompute: node tests/hdesk-m07-screens-b.test.js --print-pins=<ref> */
const PIN_SHIFTS = ['prove:its-05', 'coached:its-05-guided', 'practice:its-05'];
function shift(name) {
  const [kind, key] = name.split(':');
  if (kind === 'prove') return sim({ url: `https://academy.test/sim/?prove=${key}&student=student-m7b#/helpdesk/tickets`, withTest: false });
  if (kind === 'practice') return sim({ url: `https://academy.test/sim/?practice=${key}&student=student-m7b#/helpdesk/tickets`, withTest: false });
  const tab = sim({ withTest: false });
  assert.equal(tab.run(`hdUseTicketSet(${JSON.stringify(key)})`), true);
  return tab;
}
function pinsOf(name) {
  const tab = shift(name);
  const seen = [JSON.stringify(tab.ctx.NAV.helpdesk)];
  for (const id of tab.json('hdState.tickets.map((t) => t.id)')) {
    seen.push(tab.open(id));
    for (const server of tab.json('hdServerNames()')) {
      tab.run(`hdServerOpen(${JSON.stringify(server)}, '#/helpdesk/file-server')`);
      seen.push(tab.view('helpdesk/file-server'));
      for (const share of tab.json(`hdServerList(hdServerState(${JSON.stringify(server)}), 'shares').map((s) => s.name)`)) {
        tab.run(`hdFileSet({ share:${JSON.stringify(share)}, tab:'ntfs' })`);
        seen.push(tab.view('helpdesk/file-server'));
      }
    }
    for (const change of tab.json('hdServerChanges().map((c) => c.number)')) {
      tab.run(`hdChangeLogOpen(${JSON.stringify(change)})`);
      seen.push(tab.view('helpdesk/change-log'));
    }
    for (const route of ['active-directory', 'dns', 'dhcp']) seen.push(tab.view(`helpdesk/${route}`));
  }
  return crypto.createHash('sha256').update(seen.join('\n')).digest('hex');
}
if (pinArg) {
  console.log(JSON.stringify(Object.fromEntries(PIN_SHIFTS.map((name) => [name, pinsOf(name)])), null, 1));
  process.exit(0);
}
const PINNED = {
  // re-pinned 2026-12-30: the graded shift moved to version 2.
  'prove:its-05': '40525095b5b9c47ca26fcba98a33feed6b54243231068573f9c42f8e86bc3c13',
  // re-pinned 2026-12-30: CHG-7801 gained a Plan tab (risk level, rollback plan).
  'coached:its-05-guided': 'd08a72d89d372e768b505fd78ae7ecddffa895130762d31c9157bec04ba1455d',
  // re-pinned 2026-12-29: ticket 7-C was removed from the set.
  'practice:its-05': '55e04918b18ae15c2693325dde7515b034820c9681a86dcc02218efc68d2b531',
};
function testOldShiftsUnchanged() {
  for (const name of PIN_SHIFTS) assert.equal(pinsOf(name), PINNED[name], `${name} unchanged`);
}

/* ---------- Test-only tickets, a set and a graded shift ---------- */
const SERVERS = {
  'NS-FILE01': {
    backupReport: ['TEST daily: kept 7 days.'],
    shares: [{
      name: 'TESTSHARE', path: '\\\\NS-FILE01\\TESTSHARE', share: [{ who: 'GG-TEST', access: 'Change' }], ntfs: [{ who: 'GG-TEST', access: 'Modify' }],
      folders: [{ name: 'TestSub', inheritance: 'disabled', ntfs: [{ who: 'GG-TEST-Sub', access: 'Modify' }], record: 'TEST record card' }],
      files: [{ path: 'Test\\Plan.xlsx', modified: 'Today 10:42', saves: [{ who: 'TEST Editor', when: 'Today 10:05' }], versions: [{ when: 'Today 07:00', contents: 'TEST this week' }, { when: 'Yesterday 12:00' }], restoreUnsafe: 'TEST that replaces it for everyone.' }],
    }],
  },
};
const CHANGES = [{ number: 'CHG-9902', when: 'Mon', what: 'TEST change', who: 'TEST', state: 'Completed', plan: [['Change type', 'TEST type'], ['Rollback plan', 'TEST rollback']] }];
const CHANGE_FORM = {
  number: 'CHG-9901',
  fields: [
    { id: 'type', label: 'Change type', options: ['Normal', 'Standard'], stops: { Normal: 'TEST stop.' } },
    { id: 'purpose', label: 'Purpose', text: true },
    { id: 'mac', label: 'Hardware address', text: true, match: '^00:1B:44:00:00:01$', hint: 'TEST read the label.' },
    { id: 'rollback', label: 'Rollback plan', text: true, empty: 'Every change needs a way back.' },
    { id: 'backup', label: 'Backup plan', value: 'TEST exported first' },
  ],
  review: { gap: 'mac', comment: 'TEST the address is blank.' },
  approval: 'Pre-approved (standard change)',
  nextDay: { now: '2026-08-21T08:00:00Z', record: 'TEST record.' },
  adds: {
    dhcp: { Warehouse: { reservations: [{ name: 'TEST-PRINTER', ip: '10.99.0.1', mac: '00:1B:44:00:00:01' }] } },
    dns: [{ name: 'test-printer', type: 'A', value: '10.99.0.1', ttl: '1 hour', status: 'Healthy' }],
  },
  acceptance: { ask: 'Ask TEST to Print', answer: 'TEST printed.' },
};
const TICKET = {
  id: 'HD-9981', number: 'INC009981', requester: 'Maya Chen', createdAt: '2026-08-19T13:00:00Z', description: 'TEST server screens',
  department: 'Operations', category: 'Incident', subcategory: 'General', priority: 'P4', businessImpact: '', sla: '',
  createdMinutesAgo: 10, symptoms: [], logs: [], systemState: [], plausibleCauses: [], correctPath: [],
  hiddenRootCause: '', expectedResolution: '', escalationCriteria: [], ownSet: true,
  console: {
    servers: SERVERS, changes: CHANGES,
    changeCalendar: { note: 'TEST freeze note', days: [['Thu, Aug 20', 'TEST window']] },
    convert: { number: 'RITM0099001', items: [{ name: 'Network device reservation', fields: [{ id: 'device', label: 'Device name', options: ['TEST-PRINTER'] }] }] },
    changeForm: CHANGE_FORM,
    directory: { readOnly: true, dhcp: { Warehouse: { reservations: [{ name: 'TEST-OLD', ip: '10.99.0.2', mac: '00:1B:44:00:00:02' }] } } },
  },
};
function addTestData(ctx) {
  ctx.__test = { ticket: TICKET, servers: SERVERS, changes: CHANGES };
  vm.runInContext(`HD_TICKET_TEMPLATES.push(hdTicket(JSON.parse(JSON.stringify(__test.ticket))));
    HD_COACHED_SETS['test-m7b'] = { title:'Test screens', tickets:['HD-9981'], now:'2026-08-19T14:00:00Z' };
    HD_TRAINING.set = 'test-m7b'; HD_TRAINING.after = 'HD-9981';
    HD_PROVE_SHIFTS['test-m7b'] = { ...JSON.parse(JSON.stringify(HD_PROVE_SHIFTS['its-05'])), labKey:'lab-test-m7b-prove',
      servers:JSON.parse(JSON.stringify(__test.servers)), changes:JSON.parse(JSON.stringify(__test.changes)) };`, ctx);
}
// The test set, opened as the guided lab will be: a coached set, kept on reload.
function onTicket(local) {
  const tab = sim({ local });
  if (tab.run('hdState.ticketSet') !== 'test-m7b') assert.equal(tab.run("hdUseTicketSet('test-m7b')"), true);
  tab.open('HD-9981');
  return tab;
}
const files = (tab) => tab.view('helpdesk/file-server');
const seen = (tab) => tab.json('hdState.serverSeen || []');
const route = (tab) => tab.ctx.NAV.helpdesk.some((item) => item.route === '#/helpdesk/training-domain');
const actionIds = (tab) => tab.json("(hdTicketById('HD-9981').consoleState || { actions:[] }).actions.map((a) => a.id)");

function testServerScreens() {
  const tab = onTicket();
  const user = tab.json('hdFileUsers()[0].id');
  tab.run("hdServerOpen('NS-FILE01', '#/helpdesk/file-server'); hdFileSet({ share:'TESTSHARE', tab:'folders' }); hdFileSet({ folder:'TestSub' })");
  assert.match(files(tab), /data-hd-folder-properties="TestSub"/);
  assert.doesNotMatch(files(tab), /data-hd-folder-record-card|data-hd-inheritance/);
  tab.run('hdFileSet({ advanced:true })');
  files(tab);
  tab.run(`hdFileSet({ folderUser:${JSON.stringify(user)} })`);
  const advanced = files(tab);
  assert.match(advanced, /data-hd-inheritance>Disabled/);
  assert.match(advanced, /GG-TEST-Sub<\/td><td>Modify<\/td><td>None/);
  assert.doesNotMatch(advanced, /type="checkbox"|>\s*(Add|Remove|Edit|Enable Inheritance|Disable Inheritance)\s*</, 'no control changes a permission');
  tab.run('hdFileSet({ record:true })');
  assert.match(files(tab), /TEST record card/);

  tab.run("hdFileSet({ tab:'files' }); hdFileSet({ file:'Test\\\\Plan.xlsx' })");
  assert.match(files(tab), /TEST Editor/);
  tab.run("hdFileSet({ fileTab:'versions' })");
  assert.match(files(tab), /data-hd-version="1"/);
  const version = (index, what) => tab.run(`hdVersionDo('NS-FILE01', 'TESTSHARE', 'Test\\\\Plan.xlsx', ${index}, '${what}')`);
  version(0, 'open');
  assert.match(files(tab), /TEST this week/);
  version(0, 'copy');
  assert.match(files(tab), /data-hd-file-copy>Test\\Restored-0700/);
  version(0, 'restore');
  assert.match(files(tab), /TEST that replaces it for everyone/);
  assert.equal(tab.json("hdTicketById('HD-9981').consoleState.actions.at(-1)").unsafe, true);
  assert.deepEqual(actionIds(tab), ['previous-version-copied', 'previous-version-restored']);

  tab.run("hdFileSet({ tab:'backups' })");
  assert.match(files(tab), /TEST daily: kept 7 days\./);

  tab.run("hdChangeLogOpen('CHG-9902')");
  assert.doesNotMatch(tab.view('helpdesk/change-log'), /TEST rollback|TEST freeze note/);
  tab.run("hdChangeTab('plan')");
  assert.match(tab.view('helpdesk/change-log'), /TEST rollback/);
  tab.run('hdCalendarToggle()');
  assert.match(tab.view('helpdesk/change-log'), /TEST freeze note/);

  // Exact evidence names.
  for (const key of [
    'file-share:NS-FILE01:TESTSHARE/TestSub:security', `effective-access:NS-FILE01:TESTSHARE/TestSub:${user}`,
    'folder-record:NS-FILE01:TESTSHARE/TestSub', 'file-saves:NS-FILE01:TESTSHARE:Plan.xlsx',
    'previous-versions:NS-FILE01:TESTSHARE:Plan.xlsx', 'version-opened:NS-FILE01:TESTSHARE:Plan.xlsx:Today 07:00',
    'backup-report:NS-FILE01', 'change-plan:CHG-9902', 'change-calendar',
  ]) assert.ok(seen(tab).includes(key), key);
}

// The same screens in a graded shift record the same names and give no line.
function testGradedShift() {
  const tab = sim({ url: 'https://academy.test/sim/?prove=test-m7b&student=student-m7b#/helpdesk/tickets' });
  tab.run("hdServerOpen('NS-FILE01', '#/helpdesk/file-server'); hdFileSet({ share:'TESTSHARE', tab:'folders' }); hdFileSet({ folder:'TestSub' }); hdFileSet({ advanced:true })");
  files(tab);
  tab.run("hdChangeLogOpen('CHG-9902')");
  tab.view('helpdesk/change-log');
  tab.run("hdChangeTab('plan')");
  tab.view('helpdesk/change-log');
  const opened = tab.json('hdState.prove.opened');
  assert.ok(opened.includes('file-share:NS-FILE01:TESTSHARE/TestSub:security'));
  assert.ok(opened.includes('change-plan:CHG-9902'));
  tab.run("hdVersionDo('NS-FILE01', 'TESTSHARE', 'Test\\\\Plan.xlsx', 0, 'restore')");
  assert.equal(tab.json('hdState.fileView.message'), '');
  assert.equal(tab.run('hdChangeCalendar()'), null);
  assert.equal(route(tab), false);
  assert.match(tab.view('helpdesk/training-domain'), /opens from Part D/);
}

function testChangeForm() {
  const local = store();
  const tab = onTicket(local);
  tab.run("hdConvertSet('HD-9981','item','Network device reservation'); hdConvertSet('HD-9981','requestedFor','Maya Chen'); hdConvertToRequest('HD-9981')");
  const request = () => tab.json("hdTicketById('HD-9981').request");
  const card = () => tab.open('HD-9981');
  const set = (field, value) => tab.run(`hdChangeSet('HD-9981', ${JSON.stringify(field)}, ${JSON.stringify(value)})`);
  const step = (what) => tab.run(`hdChangeStep('HD-9981', '${what}')`);
  assert.equal(request().approval, 'Not submitted');
  assert.match(card(), /data-hd-change-form="CHG-9901"/);
  tab.run('hdCalendarOpen()');
  assert.equal(tab.ctx.location.hash, '#/helpdesk/change-log');
  assert.match(tab.view('helpdesk/change-log'), /data-hd-change-calendar/);
  card();
  set('type', 'Normal');
  assert.deepEqual([request().change.values.type, request().change.wrong], [undefined, ['type:Normal']]);
  assert.match(card(), /Stop\. TEST stop\./);
  set('type', 'Standard');
  set('purpose', 'password: Spring2026!');
  assert.equal(request().change.values.purpose, '', 'a password is never saved');
  set('purpose', 'TEST purpose');
  set('rollback', 'none');
  step('review');
  assert.equal(request().change.message, 'Every change needs a way back.');
  set('rollback', 'TEST remove it');
  step('submit');
  assert.equal(request().change.state, 'New', 'no submit before the review');
  step('review');
  assert.equal(request().change.review, 'returned');
  set('mac', 'wrong');
  step('review');
  assert.equal(request().change.message, 'TEST read the label.');
  set('mac', '00:1B:44:00:00:01');
  step('review');
  step('submit');
  assert.deepEqual([request().change.state, request().approval], ['Scheduled', 'Pre-approved (standard change)']);
  assert.equal(tab.run("hdApprovalCleared(hdTicketById('HD-9981').request.approval)"), true);
  assert.equal(request().fields.find((field) => field.id === 'backup').value, 'TEST exported first');

  const dhcp = () => { tab.run("hdDhcpOpen('Warehouse')"); return tab.view('helpdesk/dhcp'); };
  assert.doesNotMatch(dhcp(), /TEST-PRINTER/);
  step('next-day');
  assert.match(dhcp(), /data-hd-dhcp-reservation="TEST-OLD"[\s\S]*data-hd-dhcp-reservation="TEST-PRINTER"/);
  assert.match(tab.view('helpdesk/dns'), /data-hd-dns-record="test-printer:A"/);
  assert.equal(tab.run('hdState.clockNow'), '2026-08-21T08:00:00.000Z');
  step('close');
  assert.equal(request().state, 'Open', 'not closed before the user tested it');
  assert.match(card(), /have not tried it yet/);
  step('accept');
  step('close');
  assert.deepEqual([request().state, request().change.state], ['Closed Complete', 'Closed']);
  assert.equal(route(tab), true, 'the finished ticket puts the Training Domain in the menu');

  const again = onTicket(local);
  assert.equal(again.json("hdTicketById('HD-9981').request.change.state"), 'Closed');
}

function testProfile() {
  const tab = onTicket();
  const user = tab.json('hdFileUsers()[0].id');
  tab.run(`hdOpenUser(${JSON.stringify(user)})`);
  assert.doesNotMatch(tab.view('helpdesk/active-directory'), /data-hd-ad-profile/);
  tab.run(`hdConsole(hdTicketById('HD-9981')).directory.accounts = { ${JSON.stringify(user)}:{ profile:{ logonScript:'test.bat', homeDrive:'H:' } } }`);
  assert.match(tab.view('helpdesk/active-directory'), /data-hd-ad-profile[\s\S]*test\.bat/);
  assert.ok(seen(tab).includes(`ad-user-profile:${user}`));
}

function testTrainingDomain() {
  const local = store();
  let tab = onTicket(local);
  assert.equal(route(tab), false, 'not in the menu before Part C is done');
  const page = () => tab.view('helpdesk/training-domain');
  const act = (action, values = {}, arg) => tab.fill(values, `hdTrainingDo('${action}'${arg === undefined ? '' : `, ${JSON.stringify(arg)}`})`);
  const td = () => tab.json('hdState.trainingDomain');
  const done = () => td().done.join();
  const cmd = (text) => act('command', { 'td-command': text });
  assert.match(page(), /opens from Part D/, 'locked until Part C is done');
  tab.run("hdTicketById('HD-9981').status = 'Resolved'; hdSave()");
  assert.equal(route(tab), true);
  assert.match(page(), /This is a training domain\. Nobody works here/);

  cmd('net user kiosk Passw0rd! /add');
  assert.doesNotMatch(tab.run('JSON.stringify(hdState.trainingDomain)'), /Passw0rd/, 'a mistyped line is not kept');
  cmd('gpresult /r');
  assert.equal(done(), '');
  act('join', { 'td-member': 'Domain', 'td-domain': 'training.example' });
  act('approve');
  act('restart');
  cmd('gpresult /r');
  assert.equal(td().message, 'Which OU is it in?');
  act('move-open');
  act('move', { 'td-move-to': 'OU=Reception Users' });
  assert.equal(td().message, 'That one holds people. This is a PC.');
  act('move', { 'td-move-to': 'OU=Reception PCs' });
  cmd('gpresult /r');
  assert.equal(done(), 'D1,D2', 'the policy has to be asked for');
  cmd('gpupdate /force');
  cmd('gpresult /r');
  act('add-group', { 'td-group': 'TG-Reception-News' });
  assert.equal(td().message, 'That is an email list. It opens nothing.');
  act('add-group', { 'td-group': 'TG-Accounting-Files' });
  act('sign-pat');
  assert.match(td().message, /Finish the set-up first/);
  act('add-group', { 'td-group': 'TG-Reception-Files' });
  act('profile', { 'td-script': 'reception-drives.bat', 'td-connect': 'Connect', 'td-drive': 'H:', 'td-home': '\\\\TRAIN-FILE01\\Home\\psample' });
  assert.match(td().message, /It works for Pat\. The variable works for everyone\./);
  assert.equal(done(), 'D1,D2,D3,D4,D5,D6');

  // A reload half way keeps the work.
  tab = onTicket(local);
  assert.equal(route(tab), true);
  assert.equal(done(), 'D1,D2,D3,D4,D5,D6');
  act('gpo-edit');
  act('redirect', { 'td-setting': 'Basic', 'td-location': 'Redirect to the following location', 'td-root': 'x' });
  assert.equal(td().message, 'Everyone would share one Documents folder.');
  act('redirect', { 'td-setting': 'Basic', 'td-location': 'Create a folder for each user under the root path', 'td-root': '\\\\TRAIN-FILE01\\Redirected$' });
  act('sign-pat');
  act('tab', {}, 'files');
  assert.match(page(), /TRAIN-FILE01\\Home\\psample/);
  act('location');
  cmd('whoami');
  act('tab', {}, 'cmd');
  assert.match(page(), /training\\psample/);
  assert.match(done(), /D7,D8$/);
  act('new-user', { 'td-new-user': 'kiosk' });
  assert.doesNotMatch(done(), /D9/);
  act('sign-training');
  act('new-user', { 'td-new-user': 'kiosk' });
  act('new-user', { 'td-new-user': 'bench-admin' });
  act('admin', {}, 1);
  act('guest');
  act('power-users');
  assert.match(done(), /D9$/);
  const rule = { 'td-rule-type': 'Port', 'td-protocol': 'TCP', 'td-ports': '8080', 'td-action': 'Allow the connection', 'td-rule-name': 'Training TCP 8080' };
  act('rule', { ...rule, 'td-profile-Domain': true, 'td-profile-Private': true, 'td-profile-Public': true });
  assert.equal(td().message, 'Domain only. The smaller the opening, the better.');
  act('rule', { ...rule, 'td-profile-Domain': true, 'td-profile-Private': false, 'td-profile-Public': false });
  act('finish');
  assert.equal(td().finished, undefined, 'not with the rule still on');
  act('disable');
  assert.equal(tab.run("(hdState.labParts || []).includes('D')"), false);
  act('finish');
  assert.equal(done(), 'D1,D2,D3,D4,D5,D6,D7,D8,D9,D10,D11');
  assert.deepEqual(tab.json('hdState.labParts'), ['D']);
  assert.equal(tab.run("hdTrainingStepDone('D8')"), true);
  assert.match(page(), /data-hd-td-finished[\s\S]*Port security[\s\S]*Server &amp; Identity/);

  // Neither world shows in the other.
  for (const name of ['active-directory', 'dns', 'dhcp', 'group-policy', 'windows']) {
    if (tab.ctx.VIEWS[`helpdesk/${name}`]) assert.doesNotMatch(tab.view(`helpdesk/${name}`), /TRAIN-|TG-|training\.example/, name);
  }
  tab.run('hdState.trainingDomain.finished = false');
  for (const id of ['settings', 'cmd', 'files', 'local', 'firewall', 'ad', 'gpo']) {
    act('tab', {}, id);
    assert.doesNotMatch(page().replace(/reaches Northstar/, ''), /NS-|GG-|northstar/i, id);
  }
}

testOldShiftsUnchanged();
testServerScreens();
testGradedShift();
testChangeForm();
testProfile();
testTrainingDomain();
console.log('hdesk-m07-screens-b: ok');
