'use strict';
/* Help Desk simulator: Module 08 (key its-06), console D (2026-12-28): the
 * laptop's Outlook, Teams and shared files, OneDrive sign-in, Choose Folders
 * and accounts, the Entra sync line, the license wait, two Get-ADUser rows and
 * a dated account end date.
 *
 * Every switch is tried on test-only tickets and fixtures defined here
 * (HD-988x, TEST text). No Module 08 content. A machine or cloud block without
 * the keys must look as before. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UI = path.join(__dirname, '..', 'ui');
const read = (name) => fs.readFileSync(path.join(UI, name), 'utf8');
const NOW = '2026-08-19T09:05:00Z';
class FixedDate extends Date {
  constructor(...args) { if (args.length) super(...args); else super(Date.parse(NOW)); }
  static now() { return Date.parse(NOW); }
}
const store = () => {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
function sim({ url = 'https://academy.test/sim/?practice=test-d&student=stu-1#/helpdesk/tickets', local = store(), before = '', data = true } = {}) {
  const u = new URL(url);
  const toasts = [];
  const fields = {};
  const ctx = {
    console, URL, URLSearchParams, JSON, Math, Date: FixedDate,
    location: { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash },
    document: { readyState: 'complete', activeElement: null, getElementById: (id) => fields[id] || null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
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
  if (data) {
    ctx.__test = { tickets: TICKETS, sets: SETS };
    vm.runInContext(`JSON.parse(JSON.stringify(__test.tickets)).forEach((t) => HD_TICKET_TEMPLATES.push(hdTicket(t)));
      Object.assign(HD_PRACTICE_SETS, JSON.parse(JSON.stringify(__test.sets)));`, ctx);
  }
  if (before) vm.runInContext(before, ctx);
  vm.runInContext(read('helpdesk.js'), ctx, { filename: 'helpdesk.js' });
  const run = (code) => vm.runInContext(code, ctx);
  return {
    ctx, toasts, fields, run,
    open: (id) => { run(`hdSelectTicket(${JSON.stringify(id)})`); return run("VIEWS['helpdesk/ticket']()"); },
    view: (screen) => run(`VIEWS['helpdesk/${screen}']()`),
    screen: (screen, pc = PC) => { run(`hdOpenMachineScreen('${pc}', '${screen}')`); return run(`VIEWS['helpdesk/${screen}']()`); },
    seen: (id = 'HD-9881') => JSON.parse(run(`JSON.stringify(hdTicketById('${id}').consoleState.serverSeen || [])`)),
    machineSeen: (pc = PC) => JSON.parse(run(`JSON.stringify(hdMachine('${pc}').seen || [])`)),
    actions: (id = 'HD-9881') => JSON.parse(run(`JSON.stringify((hdTicketById('${id}').consoleState || { actions: [] }).actions.map((a) => a.id))`)),
    critical: (id = 'HD-9881') => run(`JSON.stringify(hdTicketById('${id}').consoleState.critical || [])`),
    ps: (command) => run(`hdAcctCommand(${JSON.stringify(command)}, ${JSON.stringify(command.toLowerCase())})`),
    clock: (id) => run(`hdShiftTimeText(hdShiftNow(hdTicketById('${id}')))`),
  };
}

const PC = 'NS-LT-0145';
const PLAIN_PC = 'NS-LT-0215';
const NEW_USER = 'u-1015';
const CONTRACTOR = 'u-1029';
const MACHINE = {
  outlookApp: { address: 'test.user@northstar.example', typePassword: 'TEST the user types it' },
  teamsApp: { devices: { microphones: ['TEST Laptop mic', 'TEST Headset'], speakers: ['TEST Laptop speaker', 'TEST Headset'], cameras: ['TEST Camera'] }, microphone: 'TEST Laptop mic', speaker: 'TEST Laptop speaker', camera: 'TEST Camera', chat: { with: 'TEST Manager', text: 'TEST I am online', reply: 'TEST thumbs-up' } },
  sharedFiles: [
    { id: 'sheet', name: 'TEST Sheet.xlsx', app: 'Excel', owner: 'TEST Manager', savedIn: 'TEST team site', access: 'edit', people: ['TEST Manager'], rows: [['Date', 'Who'], ['Mon', 'TEST']], newRow: ['Tue', 'TEST new'] },
    { id: 'deck', name: 'TEST Deck.pptx', app: 'PowerPoint', owner: 'TEST Manager', savedIn: 'TEST team site', access: 'view', ownerCanChange: true, copy: { label: 'TEST Email a Copy', text: 'TEST two decks' } },
    { id: 'list', name: 'TEST List.docx', app: 'Word', owner: 'TEST Manager', savedIn: 'TEST team site', access: 'edit', lines: ['TEST line one', 'TEST line two'] },
    { id: 'roster', name: 'TEST Roster.xlsx', app: 'Excel', owner: 'TEST User', savedIn: 'OneDrive - Personal', personal: true, access: 'edit', moveTo: 'OneDrive - Northstar', share: { contacts: ['TEST One', 'TEST Two'], tester: 'TEST One' } },
  ],
  oneDrive: {
    root: 'C:\\Users\\test\\OneDrive - Northstar', linked: false, signIn: { typePassword: 'TEST the user types it' }, freeGb: 171,
    backup: [{ folder: 'Desktop' }],
    folders: [{ name: 'TEST Archive', gb: 148, deleteText: 'TEST that deletes it for everyone' }],
    accounts: [
      { id: 'work', name: 'TEST Work', path: 'C:\\Users\\test\\OneDrive - Northstar' },
      { id: 'personal', name: 'TEST Personal', unlink: true, after: 'shared-file-moved', afterText: 'TEST move the file first' },
    ],
  },
};
const E3 = 'GG-M365-E3-License';
const CLOUD = {
  m365: { licenseGroups: { [E3]: { sku: 'Microsoft 365 E3', waitMinutes: 15 } } },
  entra: {
    sync: { last: '2026-08-19T08:45:00Z', every: 30, wait: true, create: 'TEST she would have two accounts' },
    users: { [NEW_USER]: { created: '2026-08-19T08:50:00Z' }, 'u-1013': {} },
  },
};
const DIRECTORY = { readOnly: false, accounts: { [NEW_USER]: { created: 'Today 08:50', manager: 'TEST Manager' }, [CONTRACTOR]: { accountExpires: 'Yesterday 23:59', expired: true, manager: 'TEST Sponsor' }, 'u-1013': {} } };
const base = (id, number, extra) => ({
  id, number, requester: 'Sam Rivera', createdAt: NOW, description: 'TEST console D', department: 'Operations', category: 'Incident',
  subcategory: 'General', priority: 'P4', businessImpact: '', sla: '', symptoms: [], logs: [], systemState: [], plausibleCauses: [], correctPath: [],
  hiddenRootCause: '', expectedResolution: '', escalationCriteria: [], ownSet: true, console: { now: NOW, matrix: {}, ...extra },
});
const TICKETS = [
  base('HD-9881', 'INC0019881', {
    machines: { [PC]: MACHINE }, cloud: CLOUD, directory: DIRECTORY,
    accountActions: {
      [NEW_USER]: { groups: { record: 'TEST record', add: [E3] } },
      [CONTRACTOR]: { expiry: { date: '2026-09-30', addMonth: true, wrongText: 'TEST wrong date' } },
    },
    convert: { keepIncident: true, number: 'RITM0019881', items: [{ name: 'TEST Extend the end date', approver: 'TEST Sponsor', fields: [] }] },
    arrivals: [{ id: 'approved', when: { converted: true }, approve: true, clock: '2026-08-19T09:50:00Z', text: 'TEST approved' }],
    criticalActions: [{ action: 'shared-link-anyone', text: 'TEST critical anyone' }, { action: 'ad-expiry-refused', reason: 'no approved request', text: 'TEST critical early date' }],
  }),
  base('HD-9882', 'INC0019882', { machines: { [PLAIN_PC]: { oneDrive: { root: 'C:\\x' } } }, cloud: { entra: { users: { 'u-1013': {} } }, m365: { licenseGroups: { [E3]: { sku: 'Microsoft 365 E3' } } } }, directory: { readOnly: false, accounts: { 'u-1013': {}, [CONTRACTOR]: {} } }, accountActions: { [CONTRACTOR]: { expiry: true }, 'u-1013': { groups: { record: 'TEST record', add: [E3] } } } }),
];
const SETS = { 'test-d': { title: 'Test console D', tickets: ['HD-9881', 'HD-9882'], now: NOW } };

const fresh = (options) => { const tab = sim(options); tab.open('HD-9881'); return tab; };
const openFile = (tab, id) => { tab.run(`hdSharedOpen('${PC}', '${id}')`); return tab.view('shared-files'); };

function testOffWithoutTheKeys() {
  const tab = sim();
  tab.open('HD-9882');
  const tools = tab.run(`hdWinToolButtons('${PLAIN_PC}')`);
  assert.doesNotMatch(tools, /outlook-app|teams-app|shared-files/);
  for (const screen of ['outlook-app', 'teams-app', 'shared-files']) assert.match(tab.screen(screen, PLAIN_PC), /Not available|Nothing to show/, screen);
  const drive = tab.screen('onedrive', PLAIN_PC);
  assert.match(drive, /data-hd-onedrive-unlink/);
  assert.doesNotMatch(drive, /Choose Folders|data-hd-win-tab="accounts"|data-hd-app-do/);
  tab.run("hdEntraOpenUser('u-1013')");
  assert.doesNotMatch(tab.view('entra-admin'), /data-hd-entra-sync|data-hd-entra-overview|Last sync/);
  // Without waitMinutes a group's license is active at once, as before.
  tab.run(`hdAcctGroup('u-1013', 'add', '${E3}'); hdM365OpenUser('u-1013')`);
  assert.match(tab.view('m365-admin'), /Assigned via group/);
  assert.doesNotMatch(tab.view('m365-admin'), /data-hd-license-wait/);
  assert.doesNotMatch(tab.ps('Get-ADUser srivera -Properties *'), /Created|Manager/);
  assert.match(tab.run(`hdAcctControls(hdFileUser('${CONTRACTOR}'), hdAcctShown('${CONTRACTOR}'))`), /id="hd-expiry-days"/);
  tab.run(`hdAcctExpiry('${CONTRACTOR}', 30)`);
  assert.equal(tab.run(`hdFileUser('${CONTRACTOR}').accountExpires`), 'In 30 days (changed)');
}

function testOutlookAndTeams() {
  const tab = fresh();
  assert.match(tab.run(`hdWinToolButtons('${PC}')`), /outlook-app[\s\S]*teams-app[\s\S]*shared-files/);
  let screen = tab.screen('outlook-app');
  assert.match(screen, /No account is set up/);
  assert.doesNotMatch(screen, /<input/, 'the student types no address or password');
  tab.run(`hdOutlookTest('${PC}')`);
  tab.run(`hdAppRefuse('${PC}', 'outlook-password')`);
  assert.equal(tab.toasts.pop(), 'TEST the user types it');
  tab.run(`hdOutlookAdd('${PC}'); hdOutlookTest('${PC}'); hdOutlookTest('${PC}')`);
  screen = tab.view('outlook-app');
  assert.match(screen, /test\.user@northstar\.example[\s\S]*Test message[\s\S]*The test message arrived\./);
  screen = tab.screen('teams-app');
  assert.match(screen, /No messages yet\.[\s\S]*User Sends: “TEST I am online”/);
  tab.run(`hdTeamsDevice('${PC}', 'microphone', 'TEST Headset'); hdTeamsDevice('${PC}', 'speaker', 'not a device'); hdTeamsDevice('${PC}', 'speaker', 'TEST Headset'); hdTeamsTestCall('${PC}'); hdTeamsSend('${PC}'); hdTeamsSend('${PC}')`);
  screen = tab.view('teams-app');
  assert.match(screen, /played on TEST Headset, recorded with TEST Headset\. Camera: TEST Camera\./);
  assert.match(screen, /TEST I am online[\s\S]*TEST thumbs-up/);
  assert.deepEqual(tab.actions(), ['outlook-password-refused', 'outlook-account-added', 'outlook-test-sent', 'teams-device-set', 'teams-device-set', 'teams-test-call', 'teams-chat-sent']);
  assert.ok(tab.machineSeen().includes('outlook-app') && tab.machineSeen().includes('teams-app'));
}

function testSharedFiles() {
  const tab = fresh();
  assert.match(tab.screen('shared-files'), /TEST Sheet\.xlsx[\s\S]*TEST Deck\.pptx[\s\S]*TEST List\.docx[\s\S]*TEST Roster\.xlsx/);
  let screen = openFile(tab, 'sheet');
  assert.match(screen, /data-hd-shared-people>TEST Manager, /, 'the laptop’s user is in the file too');
  tab.run(`hdSharedRow('${PC}', 'sheet')`);
  assert.match(tab.view('shared-files'), /TEST new/);
  screen = openFile(tab, 'deck');
  assert.match(screen, /View only[\s\S]*data-hd-app-do="shared-edit"/);
  assert.match(screen, /disabled data-hd-app-do="shared-edit"/);
  tab.run(`hdSharedEdit('${PC}', 'deck'); hdSharedReload('${PC}', 'deck'); hdSharedAsk('${PC}', 'deck')`);
  tab.run(`hdAppRefuse('${PC}', 'shared-copy', 1)`);
  assert.equal(tab.toasts.pop(), 'TEST two decks');
  assert.match(tab.view('shared-files'), /View only[\s\S]*Reload the File/);
  tab.run(`hdSharedReload('${PC}', 'deck'); hdSharedEdit('${PC}', 'deck')`);
  assert.match(tab.view('shared-files'), /Can edit/);
  openFile(tab, 'list');
  tab.run(`hdSharedTick('${PC}', 'list', 1, true)`);
  assert.match(tab.view('shared-files'), /data-hd-shared-line="1" checked/);
  screen = openFile(tab, 'roster');
  assert.match(screen, /OneDrive - Personal[\s\S]*No new link yet\./);
  assert.match(screen, /id="hd-shared-audience"[^>]*><option value="">Choose…/, 'no audience is preselected');
  tab.run(`hdSharedLink('${PC}', 'roster', '', '')`);
  assert.equal(tab.toasts.pop(), 'Choose who the link works for and what they can do.');
  tab.run(`hdSharedLink('${PC}', 'roster', 'specific', 'edit', [])`);
  assert.equal(tab.toasts.pop(), 'Choose at least one person.');
  tab.run(`hdSharedLink('${PC}', 'roster', 'specific', 'edit', ['TEST One', 'Somebody Else']); hdSharedTest('${PC}', 'roster')`);
  assert.match(tab.view('shared-files'), /Specific people \(TEST One\) · Can edit[\s\S]*This link isn’t available to you\./);
  assert.equal(tab.critical(), '[]');
  tab.run(`hdSharedLink('${PC}', 'roster', 'anyone', 'view')`);
  assert.match(tab.critical(), /TEST critical anyone/);
  tab.run(`hdSharedMove('${PC}', 'roster')`);
  screen = tab.view('shared-files');
  assert.match(screen, /OneDrive - Northstar · ✅ Synced[\s\S]*No new link yet\./, 'the old link goes with the old place');
  tab.run(`hdSharedLink('${PC}', 'roster', 'specific', 'edit', ['TEST One', 'TEST Two']); hdSharedTest('${PC}', 'roster')`);
  assert.match(tab.view('shared-files'), /TEST One opens the file and types a test\./);
  // A work file: a link that leaves the tester out doesn't open; view can't type.
  tab.run(`hdSharedLink('${PC}', 'roster', 'specific', 'edit', ['TEST Two']); hdSharedTest('${PC}', 'roster')`);
  assert.match(tab.view('shared-files'), /data-hd-shared-test="blocked"/);
  tab.run(`hdSharedLink('${PC}', 'roster', 'org', 'view'); hdSharedTest('${PC}', 'roster')`);
  assert.match(tab.view('shared-files'), /TEST One opens the file but can’t type in it\./);
  assert.deepEqual(tab.actions(), ['shared-row-added', 'shared-link-edit-asked', 'shared-copy-refused', 'shared-file-reloaded', 'shared-file-edited', 'shared-line-ticked', 'shared-link-created', 'shared-link-tested', 'shared-link-anyone', 'shared-file-moved', 'shared-link-created', 'shared-link-tested', 'shared-link-created', 'shared-link-tested', 'shared-link-created', 'shared-link-tested']);
  assert.ok(tab.seen().includes(`shared-files:roster:${PC}`));
  assert.ok(tab.machineSeen().includes('shared-files:roster'));
}

function testOneDrive() {
  const tab = fresh();
  let screen = tab.screen('onedrive');
  assert.match(screen, /isn&#x27;t signed in|isn't signed in|isn’t signed in|isn&#39;t signed in/);
  assert.match(screen, /User Signs In With Their Work Account/);
  assert.doesNotMatch(screen, /data-hd-onedrive-unlink/, 'accounts are unlinked one at a time');
  tab.run(`hdWinScreenTab('${PC}', 'onedrive', 'backup')`);
  assert.match(tab.view('onedrive'), /Sign in to OneDrive first/);
  tab.run(`hdAppRefuse('${PC}', 'onedrive-password'); hdOneDriveSignIn('${PC}'); hdWinScreenTab('${PC}', 'onedrive', 'folders')`);
  screen = tab.view('onedrive');
  assert.match(screen, /Free space on this PC: 171 GB[\s\S]*TEST Archive[\s\S]*148 GB · Synced to this PC/);
  tab.run(`hdAppRefuse('${PC}', 'onedrive-folder-delete', 0)`);
  assert.equal(tab.toasts.pop(), 'TEST that deletes it for everyone');
  tab.run(`hdOneDriveFolder('${PC}', 0, false)`);
  assert.match(tab.view('onedrive'), /148 GB · Online only/);
  tab.run(`hdWinScreenTab('${PC}', 'onedrive', 'web')`);
  assert.match(tab.view('onedrive'), /data-hd-web-folder="TEST Archive"/);
  tab.run(`hdWinScreenTab('${PC}', 'onedrive', 'accounts')`);
  assert.match(tab.view('onedrive'), /TEST Work[\s\S]*TEST Personal/);
  // Each row's button has its own name, so focus returns to the pressed row.
  assert.match(tab.view('onedrive'), /onedrive-account-unlink-0[\s\S]*onedrive-account-unlink-1/);
  tab.run(`hdOneDriveUnlinkAccount('${PC}', 'work')`);
  assert.equal(tab.toasts.pop(), 'This account stays on this PC.');
  tab.run(`hdOneDriveUnlinkAccount('${PC}', 'personal')`);
  assert.equal(tab.toasts.pop(), 'TEST move the file first');
  tab.run(`hdSharedOpen('${PC}', 'roster'); hdSharedMove('${PC}', 'roster'); hdOneDriveUnlinkAccount('${PC}', 'personal')`);
  tab.run(`hdWinScreenTab('${PC}', 'onedrive', 'accounts')`);
  screen = tab.view('onedrive');
  assert.match(screen, /TEST Work/);
  assert.doesNotMatch(screen, /TEST Personal/);
  assert.deepEqual(tab.actions(), ['onedrive-password-refused', 'onedrive-signed-in', 'onedrive-folder-delete-refused', 'onedrive-folder-unsynced', 'onedrive-account-unlink-refused', 'onedrive-account-unlink-refused', 'shared-file-moved', 'onedrive-account-unlinked']);
  assert.ok(tab.machineSeen().includes('onedrive:folders') && tab.machineSeen().includes('onedrive:accounts'));
}

function testEntraSyncAndLicenseWait() {
  const tab = fresh();
  let page = tab.view('entra-admin');
  assert.match(page, /data-hd-entra-last>Wed 08:45</);
  assert.doesNotMatch(page, new RegExp(`data-hd-entra-user="${NEW_USER}"`));
  tab.run(`hdM365Tab('users')`);
  assert.doesNotMatch(tab.view('m365-admin'), new RegExp(`data-hd-m365-user="${NEW_USER}"`));
  tab.fields['hd-entra-search'] = { value: 'ravi' };
  tab.run('hdEntraSearch()');
  assert.match(tab.view('entra-admin'), /No users found for “ravi”/);
  tab.run('hdEntraCreateUser()');
  assert.equal(tab.toasts.pop(), 'TEST she would have two accounts');
  tab.run('hdEntraSyncWait()');
  assert.equal(tab.clock('HD-9881'), 'Wed 09:16');
  assert.equal(tab.clock('HD-9882'), 'Wed 09:05', 'only the open ticket waits');
  tab.run('hdEntraSearch()');
  page = tab.view('entra-admin');
  assert.match(page, /data-hd-entra-last>Wed 09:15</);
  assert.match(page, /data-hd-entra-status>Enabled<[\s\S]*data-hd-entra-onprem>Yes</);
  assert.ok(tab.seen().includes(`entra-methods:${NEW_USER}`), 'opening a user still records its methods');
  assert.ok(tab.seen().includes('entra-search:none') && tab.seen().includes(`entra-search:${NEW_USER}`));
  // The license: a group added now takes 15 minutes to arrive.
  tab.run(`hdAcctGroup('${NEW_USER}', 'add', '${E3}'); hdM365OpenUser('${NEW_USER}')`);
  page = tab.view('m365-admin');
  assert.match(page, /data-hd-no-license[\s\S]*data-hd-license-wait[\s\S]*Wait 15 Minutes/);
  assert.doesNotMatch(page, /Assigned via group:|Was assigned/);
  tab.run(`hdM365LicenseWait('${NEW_USER}'); hdM365LicenseWait('${NEW_USER}')`);
  assert.equal(tab.clock('HD-9881'), 'Wed 09:31');
  page = tab.view('m365-admin');
  assert.match(page, /Assigned via group: GG-M365-E3-License/);
  assert.doesNotMatch(page, /data-hd-license-wait/);
  assert.deepEqual(tab.actions(), ['entra-sync-waited', 'ad-group-added', 'm365-license-waited'], 'a second wait changes nothing');
}

function testGetAdUserAndEndDate() {
  const tab = fresh();
  const out = tab.ps('Get-ADUser rshah -Properties Enabled, Created, MemberOf');
  assert.match(out, /Created\s+: Today 08:50[\s\S]*Enabled\s+: True/);
  assert.doesNotMatch(out, /Manager/);
  assert.match(tab.ps('Get-ADUser rshah -Properties *'), /Manager\s+: CN=TEST Manager,/);
  const controls = () => tab.run(`hdAcctControls(hdFileUser('${CONTRACTOR}'), hdAcctShown('${CONTRACTOR}'))`);
  assert.match(controls(), /type="date" id="hd-expiry-date"[\s\S]*data-hd-acct="add-month"/);
  const expires = () => tab.run(`hdFileUser('${CONTRACTOR}').accountExpires`);
  tab.run(`hdAcctAddMonth('${CONTRACTOR}')`);
  assert.equal(tab.toasts.pop(), 'There is no approved request for a new end date on this ticket.');
  assert.equal(expires(), 'Yesterday 23:59');
  // Before the approval, even the right date is refused.
  tab.fields['hd-expiry-date'] = { value: '2026-09-30' };
  tab.run(`hdAcctExpiryFrom('${CONTRACTOR}')`);
  assert.equal(tab.toasts.pop(), 'There is no approved request for a new end date on this ticket.');
  assert.match(tab.critical(), /TEST critical early date/);
  assert.equal(expires(), 'Yesterday 23:59');
  tab.run(`hdConvertSet('HD-9881', 'item', 'TEST Extend the end date'); hdConvertSet('HD-9881', 'requestedFor', 'Sam Rivera'); hdConvertToRequest('HD-9881')`);
  assert.equal(tab.run("hdTicketById('HD-9881').request.approval"), 'Approved');
  tab.open('HD-9881');
  tab.run(`hdAcctAddMonth('${CONTRACTOR}')`);
  assert.equal(tab.toasts.pop(), 'TEST wrong date', 'a month from today is not the approved date');
  tab.fields['hd-expiry-date'] = { value: '2026-10-01' };
  tab.run(`hdAcctExpiryFrom('${CONTRACTOR}')`);
  assert.equal(tab.toasts.pop(), 'TEST wrong date');
  assert.match(tab.ps('Set-ADAccountExpiration tgrant -DateTime "10/30/2026"'), /TEST wrong date/);
  assert.equal(expires(), 'Yesterday 23:59');
  assert.equal(tab.ps('Set-ADAccountExpiration tgrant -DateTime "9/30/2026"'), '');
  assert.equal(expires(), '2026-09-30 (changed)');
  assert.equal(tab.run(`hdFileUser('${CONTRACTOR}').expired`), false);
  tab.fields['hd-expiry-date'] = { value: '' };
  tab.run(`hdAcctExpiryFrom('${CONTRACTOR}')`);
  assert.equal(tab.toasts.pop(), 'Choose a date first.');
}

function testReload() {
  const local = store();
  const tab = fresh({ local });
  tab.run(`hdOutlookAdd('${PC}'); hdTeamsDevice('${PC}', 'microphone', 'TEST Headset'); hdOneDriveSignIn('${PC}'); hdOneDriveFolder('${PC}', 0, false); hdEntraSyncWait(); hdAcctGroup('${NEW_USER}', 'add', '${E3}'); hdM365LicenseWait('${NEW_USER}'); hdSharedOpen('${PC}', 'deck'); hdSharedAsk('${PC}', 'deck')`);
  const again = fresh({ local });
  assert.match(again.screen('outlook-app'), /data-hd-outlook-account>Account:/);
  assert.match(again.screen('teams-app'), /<option selected>TEST Headset/);
  assert.equal(again.clock('HD-9881'), 'Wed 09:31');
  again.run(`hdM365OpenUser('${NEW_USER}')`);
  assert.match(again.view('m365-admin'), /Assigned via group: GG-M365-E3-License/);
  again.screen('shared-files');
  again.run(`hdSharedOpen('${PC}', 'deck')`);
  assert.match(again.view('shared-files'), /Reload the File/);
}

// A graded shift with a sync block gets the read-only line: no wait, search or create.
function testProveReadOnly() {
  const before = `HD_PROVE_SHIFTS['its-05'].cloud = { entra: { sync: { last: '2026-08-21T09:00:00Z', wait: true, create: 'TEST' }, users: { 'u-1013': {} } } };`;
  const tab = sim({ url: 'https://academy.test/sim/?prove=its-05&student=stu-1#/helpdesk/tickets', before, data: false });
  tab.open(tab.run('hdState.tickets[0].id'));
  tab.run("hdEntraOpenUser('u-1013')");
  const page = tab.view('entra-admin');
  assert.match(page, /data-hd-entra-last>Fri 09:00<[\s\S]*data-hd-entra-overview="u-1013"/);
  assert.doesNotMatch(page, /data-hd-entra-wait|data-hd-entra-create|hd-entra-search/);
}

// Real older tickets: Module 4's OneDrive ticket (4-I) and Module 5's guided one.
function testOlderTicketsUnchanged() {
  const open = (set, id) => {
    const tab = sim({ url: `https://academy.test/sim/?practice=${set}&parts=2&student=stu-1#/helpdesk/tickets`, data: false });
    tab.open(id);
    return tab;
  };
  const four = open('its-02', 'HD-2305');
  const drive = four.screen('onedrive', 'NS-WS-0319');
  assert.match(drive, /data-hd-win-tab="backup"[\s\S]*data-hd-onedrive-unlink/);
  assert.doesNotMatch(drive, /data-hd-win-tab="(folders|accounts)"|data-hd-app-do/);
  assert.doesNotMatch(four.run("hdWinToolButtons('NS-WS-0319')"), /outlook-app|teams-app|shared-files/);
  const five = open('its-03', 'HD-2181');
  const page = five.view('ticket') + five.run("hdWinToolButtons('NS-WS-0277')");
  assert.match(page, /INC0010481/);
  assert.doesNotMatch(page, /outlook-app|teams-app|shared-files/);
}

const tests = [testOlderTicketsUnchanged, testOffWithoutTheKeys,testOutlookAndTeams, testSharedFiles, testOneDrive, testEntraSyncAndLicenseWait, testGetAdUserAndEndDate, testReload, testProveReadOnly];
let failed = 0;
for (const item of tests) {
  try { item(); console.log(`ok - ${item.name}`); } catch (error) { failed += 1; console.error(`not ok - ${item.name}\n${error.stack}`); }
}
if (failed) { console.error(`${failed} of ${tests.length} failed`); process.exit(1); }
console.log(`hdesk-m08-console-d: ${tests.length} passed`);
