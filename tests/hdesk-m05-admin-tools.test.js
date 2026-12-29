'use strict';
/* Help Desk simulator: the Windows admin tools and typed commands added
 * 2026-12-27 for Module 5 (key its-03) (ui/helpdesk.js "Windows admin tools"
 * and "Typed Windows commands"): Task Manager › Users and Services, Services
 * Stop and Startup type, Task Scheduler, Resource Monitor, Local Users and
 * Groups, Disk Management, a storage box's status page, and hostname, winver,
 * cd, dir, md, rmdir, robocopy, net use, net user, diskpart and format.
 *
 * Every screen is tried on a test-only ticket (HD-96xx, TEST- computers)
 * defined here, never in ui/helpdesk-data.js. Every older ticket and graded
 * shift must look and answer as before. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UI = path.join(__dirname, '..', 'ui');
const read = (name) => fs.readFileSync(path.join(UI, name), 'utf8');
const WED = '2026-08-19';
const at = (day, time) => `${day}T${time}:00Z`;
const j = (value) => JSON.stringify(value);
const json = (tab, code) => JSON.parse(JSON.stringify(tab.run(code)));

const base = (spec) => ({
  department: 'Operations', category: 'Incident', subcategory: 'General', priority: 'P4', businessImpact: '', sla: '',
  createdMinutesAgo: 10, symptoms: [], logs: [], systemState: [], plausibleCauses: [], correctPath: [],
  hiddenRootCause: '', expectedResolution: '', escalationCriteria: [], ownSet: true, ...spec,
});
const computer = (name, user) => ({ name, user, os: 'Windows 11 Enterprise 24H2', ip: '192.0.2.31', trust: 'Healthy', bitlocker: 'Protected', ou: 'OU=Test', health: 'Healthy', lastSeen: 'Now' });
const COMPUTERS = [computer('TEST-LT-91', 'Amir Patel'), computer('TEST-LT-92', 'Maya Chen')];

const LT = 'TEST-LT-91';
const NAS = 'TEST-NAS-01';
const HOME = 'C:\\Users\\testuser';
const SHARE = '\\\\TEST-FILE01\\Home\\testuser';
const service = (name, status, startup) => ({ name, displayName: `TEST ${name}`, status, startup });
const TOOLS = {
  serviceControl: true,
  services: [service('TestAuto', 'Stopped', 'Automatic'), service('TestManual', 'Running', 'Manual'), service('TestOff', 'Stopped', 'Disabled')],
  processes: [{ name: 'TEST Visitor System', memory: 1126, cpu: 2, disk: 0 }],
  performance: { memory: 94, memoryTotalGb: 16, cpu: 12 },
  userSessions: [
    { user: 'Test Active', state: 'Active', memory: 2355 },
    { user: 'Test Other', state: 'Disconnected', memory: 12083, memoryPercentAfter: 31, unsavedUntil: 'test-saved', processes: [{ name: 'TEST Browser', memory: 6349 }] },
  ],
  taskScheduler: true,
  scheduledTasks: [{ name: 'TEST Export', state: 'Disabled', runAs: 'SYSTEM', trigger: 'At 2:00 AM every day', lastRun: 'Three days ago', lastResult: '0x0',
    output: { folder: `${HOME}\\Documents\\Reports`, name: 'export-today.csv', length: 2048 } }],
  resourceMonitor: true,
  localUsers: [{ name: 'Administrator', disabled: true, groups: ['Administrators'], description: 'Built-in account' }, { name: 'DefaultAccount', disabled: true },
    { name: 'Guest', disabled: true, groups: ['Guests'] }, { name: 'WDAGUtilityAccount', disabled: true }, { name: 'MNT-Support', groups: ['Administrators'] }],
  disks: [
    { number: 0, sizeGb: 476, status: 'Online', volumes: [{ letter: 'C', label: 'Windows', fs: 'NTFS', system: true }] },
    { number: 1, sizeGb: 57, status: 'Online', removable: true, volumes: [{ letter: 'E', label: 'TESTUSB', fs: 'FAT32' }] },
    { number: 2, sizeGb: 465, status: 'Online', volumes: [{ label: 'TestData', fs: 'NTFS' }] },
  ],
  commandLine: { home: HOME },
  files: {
    [`${HOME}\\Documents\\Spare-Folder`]: [],
    [`${HOME}\\Documents\\Reports`]: [{ name: 'export-old.csv' }],
    [`${SHARE}\\Test-Copy`]: [{ name: 'root.txt' }],
    [`${SHARE}\\Test-Copy\\Alpha`]: [{ name: 'alpha-#.txt', count: 3 }],
    [`${SHARE}\\Test-Copy\\Bravo`]: [{ name: 'bravo.txt' }],
    'E:\\Photos': [{ name: 'photo.jpg' }],
  },
  uptimeDays: 3,
};
const BOX = { storageBox: { raid: 'RAID 5 (4 drives)', volume: 'Degraded', lastGoodBackup: 'Three nights ago',
  bays: [{ bay: 1, status: 'Healthy' }, { bay: 3, status: 'Failed', smart: 'Reallocated sectors: high' }], backups: [{ when: 'Last night', result: 'Failed' }] } };
// An older-style PC: services, tasks, processes and files, but no switch.
const OLD = {
  services: [service('TestAuto', 'Stopped', 'Automatic')], processes: [{ name: 'TEST App', memory: 100 }],
  scheduledTasks: [{ name: 'TEST Old Task', path: '\\', state: 'Ready', runAs: 'SYSTEM', logonType: 'Service', trigger: 'Daily', lastRun: 'Yesterday', lastResult: '0x0' }],
  files: { 'C:\\Users\\old\\Desktop': [{ name: 'note.txt' }] }, uptimeDays: 5,
};
const TICKETS = [
  base({ id: 'HD-9601', number: 'INC0019601', requester: 'Amir Patel', createdAt: at(WED, '09:00'), description: 'TEST admin tools',
    console: { matrix: {}, machines: { [LT]: TOOLS, [NAS]: BOX } } }),
  base({ id: 'HD-9602', number: 'INC0019602', requester: 'Maya Chen', createdAt: at(WED, '09:05'), description: 'TEST older PC',
    console: { matrix: {}, machines: { 'TEST-LT-92': OLD } } }),
];
const SETS = { 'test-admin': { title: 'Test Admin Tools', tickets: ['HD-9601', 'HD-9602'], now: at(WED, '09:20') } };
const NEW_SCREENS = ['task-scheduler', 'resource-monitor', 'local-users', 'disk-management', 'storage-box'];
const NEW_KEYS = ['serviceControl', 'userSessions', 'taskScheduler', 'resourceMonitor', 'localUsers', 'disks', 'storageBox', 'commandLine', 'netDrives'];
const NEW_BUTTONS = new RegExp(`data-hd-tools="(${NEW_SCREENS.join('|')})"|data-hd-this-pc`);

const store = () => {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
function sim({ url = 'https://academy.test/sim/?practice=test-admin&student=stu-1#/helpdesk/tickets' } = {}) {
  const u = new URL(url);
  const byId = new Map();
  const ctx = {
    console, URL, URLSearchParams, JSON, Math, Date,
    location: { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash },
    document: { readyState: 'complete', activeElement: null, getElementById: (id) => byId.get(id) || null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
    localStorage: store(), sessionStorage: store(),
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    addEventListener() {}, removeEventListener() {}, confirm: () => true,
    toast: () => {}, render: () => {}, navigate: (hash) => { ctx.location.hash = hash; },
    escHtml: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    VIEWS: {}, PORTALS: [], CLOUD_NAV: [], NAV: {}, PORTAL_CONTEXT: {}, CLOUD_HIGHLIGHT: {}, CLOUD_APP_ROUTE: {},
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('helpdesk-data.js'), ctx, { filename: 'helpdesk-data.js' });
  vm.runInContext(`${j(COMPUTERS)}.forEach((c) => HD_COMPUTERS.push(c));
    ${j(TICKETS)}.forEach((t) => HD_TICKET_TEMPLATES.push(hdTicket(t)));
    Object.assign(HD_PRACTICE_SETS, ${j(SETS)});`, ctx);
  vm.runInContext(read('helpdesk.js'), ctx, { filename: 'helpdesk.js' });
  const run = (code) => vm.runInContext(code, ctx);
  const tab = {
    ctx, run,
    form: (values) => { byId.clear(); Object.entries(values).forEach(([id, value]) => byId.set(id, { id, value })); },
    open: (id) => run(`hdSelectTicket(${j(id)})`),
    select: (name) => run(`hdSelectComputer(${j(name)})`),
    desktop: (name) => { run(`hdSelectComputer(${j(name)})`); return run("VIEWS['helpdesk/windows']()").split('<div class="hd-windows-screen">')[1]; },
    screen: (name, screen) => { run(`hdOpenMachineScreen(${j(name)}, ${j(screen)})`); return run(`VIEWS['helpdesk/${screen}']()`); },
    view: (route) => run(`VIEWS[${j(route)}]()`),
    tab: (name, screen, id) => { run(`hdWinScreenTab(${j(name)}, ${j(screen)}, ${j(id)})`); return run(`VIEWS['helpdesk/${screen}']()`); },
    taskTab: (name, id) => { run(`hdOpenMachineScreen(${j(name)}, 'pc-task-manager'); hdWinTaskTab(${j(name)}, ${j(id)})`); return run("VIEWS['helpdesk/pc-task-manager']()"); },
    machine: (name) => json({ run }, `hdState.machines[${j(name)}]`),
    actions: () => [...run("(hdTicketById('HD-9601').consoleState || { actions: [] }).actions.map((a) => a.id)")],
    out: (command) => run(`hdPowerShellOutput(${j(command)})`),
    // Typed at the shell, as a student does it: echoed, masked and recorded.
    type: (command) => { byId.clear(); byId.set('hd-ps-input', { value: command }); run('hdRunPowerShell({ preventDefault() {} })'); return run('hdState.powershell.slice(-2).map((row) => row.text).join("\\n")'); },
  };
  return tab;
}
const start = () => { const tab = sim(); tab.open('HD-9601'); tab.select(LT); return tab; };

function testNoLiveDataTurnsAToolOn() {
  const tab = sim({ url: 'https://academy.test/sim/#/helpdesk/tickets' });
  // Only the tickets the content part added on 2026-12-27 (HD-2256, HD-2258 to
  // HD-2265) turn a tool on.
  // Module 5's graded shift turns its own on (2026-12-28,
  // tests/hdesk-m05-prove.test.js). Module 6's HD-2312 to HD-2319 reuse the
  // tools on their own computers (2026-12-29).
  // Module 7's HD-2324 to HD-2331 (2026-12-29, tests/hdesk-m07-content.test.js)
  // use the command line and local users too.
  const machines = json(tab, `[...HD_TICKET_TEMPLATES.filter((t) => !/^HD-96/.test(t.id) && !/^HD-22(56|5[89]|6[0-5])$/.test(t.id) && !/^HD-231[2-9]$/.test(t.id) && !/^HD-23(2[4-9]|3[01])$/.test(t.id)).map((t) => (t.console || {}).machines),
    ...Object.entries(HD_PROVE_SHIFTS).filter(([key]) => key !== 'its-03').map(([, s]) => s.machines), HD_PRACTICE_MACHINES]`).filter(Boolean).flatMap((m) => Object.values(m));
  assert.ok(machines.length > 20);
  for (const machine of machines) for (const key of NEW_KEYS) assert.equal(machine[key], undefined, key);
  for (const name of tab.run('HD_COMPUTERS.map((c) => c.name)')) assert.doesNotMatch(tab.desktop(name), NEW_BUTTONS, name);
}

function testGradedShiftsUnchanged() {
  // Module 10 (its-08).
  for (const key of ['its-08']) {
    const tab = sim({ url: `https://academy.test/sim/?prove=${key}&student=stu-9#/helpdesk/tickets` });
    const names = tab.run('Object.keys(HD_PROVE.shift.machines || {})');
    assert.ok(names.length, `${key} has computers`);
    for (const name of names) {
      assert.doesNotMatch(tab.desktop(name), NEW_BUTTONS, `${key} ${name}`);
      for (const screen of NEW_SCREENS) assert.match(tab.view(`helpdesk/${screen}`), /Nothing to show|Not available/, `${key} ${screen}`);
      for (const command of ['hostname', 'net user', 'diskpart']) assert.match(tab.out(command), /outside this training shell/, `${key} ${command}`);
    }
  }
}

function testOlderPcAnswersAsBefore() {
  const tab = sim();
  tab.open('HD-9602');
  const desktop = tab.desktop('TEST-LT-92');
  assert.doesNotMatch(desktop, NEW_BUTTONS);
  assert.equal(tab.run("hdShellPrompt('TEST-LT-92')"), 'PS C:\\Support>');
  for (const command of ['hostname', 'winver', 'md C:\\x', 'net use', 'format E:']) assert.match(tab.out(command), /outside this training shell/, command);
  assert.match(tab.out('dir C:\\Users\\old\\Desktop'), /note\.txt/);
  assert.match(tab.type('net user someone Secret123'), /outside this training shell/);
  const taskManager = tab.screen('TEST-LT-92', 'pc-task-manager');
  assert.doesNotMatch(taskManager, /data-hd-win-tab="(users|services)"/);
  const services = tab.screen('TEST-LT-92', 'pc-services');
  assert.doesNotMatch(services, /data-hd-startup-apply|data-hd-pc-service-stop|<select/);
  tab.run("hdWinRestart('TEST-LT-92')");
  assert.equal(tab.machine('TEST-LT-92').services[0].status, 'Stopped', 'Restart leaves services alone without the switch');
}

function testEveryToolOpensAndIsRecorded() {
  const tab = start();
  const desktop = tab.desktop(LT);
  for (const screen of NEW_SCREENS.filter((id) => id !== 'storage-box')) {
    assert.match(desktop, new RegExp(`data-hd-tools="${screen}"`), screen);
    assert.doesNotMatch(tab.screen(LT, screen), /Not available|Nothing to show/, screen);
    assert.ok(tab.machine(LT).seen.includes(screen), `${screen} seen`);
  }
  assert.match(desktop, /data-hd-this-pc/);
  assert.match(tab.taskTab(LT, 'users'), /data-hd-sign-off="Test Other"/);
  assert.match(tab.taskTab(LT, 'services'), /data-hd-tm-service="TestAuto"/);
  assert.match(tab.taskTab(LT, 'performance'), /94% \(15\.0 of 16 GB\)/);
  assert.deepEqual(tab.actions(), [], 'looking changes nothing');
}

function testUsersTab() {
  const tab = start();
  const page = tab.taskTab(LT, 'users');
  assert.match(page, /11\.8 GB/);
  assert.match(page, /2\.3 GB/);
  assert.doesNotMatch(page, /data-hd-sign-off="Test Active"/);
  tab.run('var focused = []; hdFocusSoon = (css) => focused.push(css)');
  tab.run(`hdWinSignOffUser(${j(LT)}, 'Test Other')`);
  assert.equal(tab.run('focused[0]'), '[data-hd-win-tab="users"]', 'keyboard focus stays in Task Manager');
  assert.deepEqual(tab.actions(), ['user-signed-off-unsaved']);
  assert.equal(tab.machine(LT).performance.memory, 31);
  assert.deepEqual(tab.machine(LT).userSessions.map((s) => s.user), ['Test Active']);
  // Restart ends other sessions too.
  const restarted = start();
  restarted.run(`hdWinRestart(${j(LT)})`);
  assert.ok(restarted.actions().includes('restart-unsaved'));
}

function testServices() {
  const tab = start();
  const page = tab.screen(LT, 'pc-services');
  assert.match(page, /data-hd-startup-apply/);
  tab.run(`hdPcServiceStop(${j(LT)}, 'TestManual')`);
  tab.form({ 'hd-startup-type-0': 'Manual' });
  tab.run(`hdPcServiceStartupSet(${j(LT)}, 'TestAuto', 'hd-startup-type-0')`);
  assert.match(tab.out('Start-Service -Name TestOff'), /cannot be started/);
  tab.form({ 'hd-startup-type-0': 'Automatic' });
  tab.run(`hdPcServiceStartupSet(${j(LT)}, 'TestAuto', 'hd-startup-type-0')`);
  tab.run(`hdPcServiceStart(${j(LT)}, 'TestManual')`);
  tab.run(`hdWinRestart(${j(LT)})`);
  assert.deepEqual(tab.machine(LT).services.map((s) => s.status), ['Running', 'Stopped', 'Stopped']);
  for (const id of ['service-stop', 'service-startup-set', 'service-start']) assert.ok(tab.actions().includes(id), id);
}

function testTaskScheduler() {
  const tab = start();
  assert.match(tab.screen(LT, 'task-scheduler'), /data-hd-task-run="TEST Export"[^>]*disabled/);
  assert.match(tab.out('Start-ScheduledTask -TaskName "TEST Export"'), /refused/);
  tab.run(`hdWinTaskDo(${j(LT)}, 'TEST Export', 'run')`);
  assert.deepEqual(tab.actions(), [], 'a disabled task does not run');
  tab.run(`hdWinTaskDo(${j(LT)}, 'TEST Export', 'enable'); hdWinTaskDo(${j(LT)}, 'TEST Export', 'run')`);
  assert.deepEqual(tab.actions(), ['task-enabled', 'task-run']);
  assert.notEqual(tab.machine(LT).scheduledTasks[0].lastRun, 'Three days ago');
  assert.match(tab.out(`dir ${HOME}\\Documents\\Reports`), /export-today\.csv/);
  assert.match(tab.out('schtasks /Run /TN "TEST Export"'), /SUCCESS/);
  assert.match(tab.out('Get-ScheduledTask -TaskName "TEST Export"'), /TEST Export/);
}

function testResourceMonitorAndLocalUsers() {
  const tab = start();
  tab.screen(LT, 'resource-monitor');
  const memory = tab.tab(LT, 'resource-monitor', 'memory');
  assert.ok(memory.indexOf('TEST Browser') < memory.indexOf('TEST Visitor System'), 'biggest first, every session');
  assert.match(tab.screen(LT, 'local-users'), /MNT-Support/);
  assert.match(tab.tab(LT, 'local-users', 'groups'), /Administrators/);
  assert.match(tab.out('Get-LocalUser'), /WDAGUtilityAccount/);
  assert.match(tab.out('net user'), /User accounts for \\\\TEST-LT-91[\s\S]*Administrator[\s\S]*MNT-Support[\s\S]*completed successfully/);
  assert.match(tab.out('net user mnt-support'), /Local Group Memberships\s+\*Administrators/);
  assert.match(tab.out('net user nobody'), /2221/);
  assert.match(tab.out('net user Guest /active:yes'), /Access is denied/);
  assert.deepEqual(tab.actions(), ['net-user-refused']);
}

function testDiskManagement() {
  const tab = start();
  const page = tab.screen(LT, 'disk-management');
  assert.match(page, /no drive letter/);
  assert.doesNotMatch(page, /data-hd-letter-set="0"/, 'the system volume keeps its letter');
  // The disk card and rows the VM screen shares: a ticket's disk reads as before.
  assert.match(page, /data-hd-disk-number="1"[\s\S]*Removable · 57 GB[\s\S]*Change Drive Letter and Paths[\s\S]*TESTUSB \(E:\)<\/td><td>FAT32<\/td><td>57 GB<\/td><td>Healthy<\/td>/);
  tab.form({ 'hd-letter-2-0': 'D' });
  tab.run(`hdDiskLetterSet(${j(LT)}, 2, 0)`);
  assert.equal(tab.machine(LT).disks[2].volumes[0].letter, 'D');
  assert.match(tab.desktop(LT), /data-hd-drive="D"/);
  tab.screen(LT, 'disk-management');
  tab.run(`hdDiskChoose(${j(LT)}, 2, 0, 'format'); hdDiskChoose(${j(LT)}, 2, 0, 'delete')`);
  assert.equal(tab.machine(LT).disks[2].volumes[0].fs, 'NTFS', 'nothing is erased');
  assert.deepEqual(tab.actions(), ['drive-letter-set', 'volume-format-chosen', 'volume-delete-chosen']);
}

function testStorageBox() {
  const tab = start();
  assert.match(tab.run("hdConsoleMachinesCard(hdTicketById('HD-9601'))"), /data-hd-open-storage-box="TEST-NAS-01"/);
  const page = tab.screen(NAS, 'storage-box');
  assert.match(page, /RAID 5[\s\S]*Degraded[\s\S]*Reallocated sectors/);
  assert.equal(tab.run('hdState.selectedComputer'), LT, 'the box never becomes the selected computer');
  assert.ok(tab.machine(NAS).seen.includes('storage-box'));
}

function testCommands() {
  const tab = start();
  assert.equal(tab.out('hostname'), LT);
  assert.match(tab.out('winver'), /Windows 11[\s\S]*24H2[\s\S]*Enterprise/);
  assert.match(tab.out('whoami'), /northstar\\/);
  for (const command of ['hostname', 'winver', 'whoami', 'cd', 'dir', 'md', 'mkdir', 'rmdir', 'rd', 'robocopy', 'net use', 'net user', 'diskpart', 'format']) {
    const help = tab.out(`${command} /?`);
    assert.doesNotMatch(help, /outside this training shell/, command);
    assert.ok(help.split('\n').length > 1, `${command} /? prints help`);
  }
  assert.deepEqual(tab.actions(), [], '/? does nothing');
  assert.equal(tab.out('cd'), HOME);
  assert.match(tab.out(`robocopy H:\\Test-Copy ${HOME}\\Documents\\Test-Copy /E`), /Accessing Source Directory/, 'not before the drive is mapped');
  assert.match(tab.out(`net use H: ${SHARE}`), /completed successfully/);
  assert.match(tab.out('net use H: \\\\TEST-FILE01\\Home\\testuser'), /System error 85/);
  assert.match(tab.out('net use G: \\\\TEST-FILE01\\Nothing'), /System error 67/);
  assert.match(tab.out('net use'), /OK\s+H:\s+\\\\TEST-FILE01/);
  assert.equal(tab.out(`md ${HOME}\\Documents\\Test-Copy`), '');
  assert.match(tab.out(`md ${HOME}\\Documents\\Test-Copy`), /already exists/);
  assert.match(tab.out(`robocopy H:\\Test-Copy ${HOME}\\Documents\\Test-Copy /MIR`), /\/MIR deletes files at the destination\. Use \/E\./);
  const copied = tab.out(`robocopy H:\\Test-Copy ${HOME}\\Documents\\Test-Copy /E`);
  assert.match(copied, /Dirs :\s+3\s+2\s+1\s+0\s+0\s+0/);
  assert.match(copied, /Files :\s+5\s+5\s+0\s+0\s+0\s+0/);
  assert.equal(tab.out(`cd ${HOME.toLowerCase()}\\documents\\test-copy`), '');
  assert.equal(tab.out('cd'), `${HOME}\\Documents\\Test-Copy`);
  assert.equal(tab.run(`hdShellPrompt(${j(LT)})`), `PS ${HOME}\\Documents\\Test-Copy>`);
  assert.match(tab.out('dir'), /d----[^\n]*Alpha\n[\s\S]*d----[^\n]*Bravo[\s\S]*root\.txt/);
  assert.match(tab.out('dir Alpha'), /alpha-3\.txt/);
  assert.equal(tab.out('cd..'), '');
  assert.equal(tab.out('cd'), `${HOME}\\Documents`);
  assert.match(tab.out('dir Nowhere'), /Cannot find path/);
  assert.match(tab.out('rmdir /s Spare-Folder'), /\/s deletes a folder and everything in it\. This folder is empty, so plain rmdir is enough\./);
  assert.match(tab.out('rmdir Test-Copy'), /not empty/);
  assert.match(tab.out(`rmdir ${HOME}`), /Access is denied/);
  assert.equal(tab.out('rmdir Spare-Folder'), '');
  assert.doesNotMatch(tab.out('dir'), /Spare-Folder/);
  assert.match(tab.out(`dir ${HOME}\\Documents`), /Reports/);
  assert.match(tab.out('net use H: /delete'), /H: was deleted successfully/);
  assert.match(tab.out('net use'), /no entries/);
  assert.deepEqual(tab.actions(), ['drive-mapped', 'folder-created', 'robocopy-mir-refused', 'robocopy-copied', 'rmdir-s-refused', 'folder-removed', 'drive-removed']);
}

function testDiskpartAndFormat() {
  const tab = start();
  assert.match(tab.type('diskpart'), /Microsoft DiskPart version[\s\S]*On computer: TEST-LT-91/);
  assert.equal(tab.run(`hdShellPrompt(${j(LT)})`), 'DISKPART>');
  assert.match(tab.type('list volume'), /DISKPART> list volume[\s\S]*Volume 0\s+C\s+Windows\s+NTFS\s+Partition\s+476 GB[\s\S]*Volume 1\s+E\s+TESTUSB\s+FAT32\s+Removable\s+57 GB/);
  assert.match(tab.out('select volume 0'), /Volume 0 is the selected volume/);
  assert.match(tab.out('clean'), /That is not the USB drive\. Run list volume again and match the size\./);
  assert.match(tab.out('hostname'), /LIST VOLUME/, 'inside DiskPart every line goes to DiskPart');
  assert.match(tab.out('exit'), /Leaving DiskPart/);
  assert.match(tab.out('format C: /FS:NTFS /Q'), /That is not the USB drive/);
  // Any letter but the USB drive's gets the same stop, mapped or not there.
  assert.match(tab.out('format D: /Q'), /That is not the USB drive/);
  tab.out('net use H: \\\\TEST-FILE01\\Home\\testuser');
  assert.match(tab.out('format H: /Q'), /That is not the USB drive/);
  tab.out('net use H: /delete');
  assert.match(tab.out('format E: /FS:FAT32 /Q'), /too big for FAT32/);
  assert.match(tab.out('format E: /FS:exFAT /Q'), /Format complete\.$/);
  assert.equal(tab.machine(LT).disks[1].volumes[0].fs, 'exFAT');
  assert.equal(tab.machine(LT).disks[0].volumes[0].fs, 'NTFS');
  assert.equal(tab.machine(LT).files['E:\\Photos'], undefined);
  assert.deepEqual(tab.actions(), ['diskpart-refused', 'format-refused', 'format-refused', 'drive-mapped', 'format-refused', 'drive-removed', 'volume-formatted']);
  // Files keyed under a letter no drive has yet are not there.
  tab.run(`hdState.machines[${j(LT)}].files['D:\\\\Sheets'] = [{ name: 'week.xlsx' }]`);
  assert.match(tab.out('dir D:\\Sheets'), /Cannot find path/);
  tab.form({ 'hd-letter-2-0': 'D' });
  tab.screen(LT, 'disk-management');
  tab.run(`hdDiskLetterSet(${j(LT)}, 2, 0)`);
  assert.match(tab.out('dir D:\\Sheets'), /week\.xlsx/);
  tab.out('diskpart');
  tab.run(`hdWinRestart(${j(LT)})`);
  assert.equal(tab.run(`hdShellPrompt(${j(LT)})`), `PS ${HOME}>`, 'Restart closes DiskPart');
}

function testRefusalsCannotBeSteppedAround() {
  const tab = start();
  assert.match(tab.out('rmdir /s/q Documents\\Spare-Folder'), /plain rmdir is enough/);
  assert.match(tab.out('dir Documents'), /Spare-Folder/);
  assert.match(tab.out('rmdir Documents'), /Access is denied/);
  assert.match(tab.out('md \\\\NOSUCH\\share\\x'), /cannot find the path/);
  assert.match(tab.out('net use G: \\\\NOSUCH\\share'), /System error 53/);
  assert.equal(tab.out('cd \\'), '');
  assert.equal(tab.out('cd'), 'C:\\');
  assert.match(tab.out('dir /b'), /Directory: C:\\\n/);
  assert.match(tab.out('Get-Volume'), /E\s+TESTUSB\s+FAT32/);
  assert.doesNotMatch(tab.out('Get-Volume'), /\nD /);
  assert.match(tab.out('Get-Disk'), /2\s+Online\s+465 GB/);
  // A mistyped share is a mistake, not a password.
  for (const command of ['net use H: \\TEST-FILE01\\Home\\testuser', 'net use -?', 'net use | more', 'net user MNT-Support | more']) {
    assert.doesNotMatch(tab.type(command), /password/, command);
  }
}

function testPasswordsAndViewOnly() {
  const tab = start();
  for (const command of ['net user MNT-Support Sup3rSecret!', 'net use H: \\\\TEST-FILE01\\Home\\testuser /user:northstar\\x Sup3rSecret!', 'net use \\\\TEST-FILE01\\Home Sup3rSecret!',
    'hostname; net user MNT-Support Sup3rSecret!', 'cd C:\\Users; net user MNT-Support Sup3rSecret!', 'cmd /c "net user MNT-Support Sup3rSecret!"', 'C:\\Windows\\System32\\net.exe user MNT-Support Sup3rSecret!']) {
    const shown = tab.type(command);
    assert.doesNotMatch(shown, /Sup3rSecret/, command);
    assert.match(shown, /\*{8}[\s\S]*password/, command);
  }
  assert.doesNotMatch(j(tab.run('hdState')), /Sup3rSecret/);
  assert.deepEqual(tab.actions(), [], 'nothing ran');
  // A work note that names the command is not a password.
  assert.equal(tab.run("hdMaskPasswordText('I ran net user to list the local accounts')"), 'I ran net user to list the local accounts');
  tab.run('hdRemoteViewOnly = () => true');
  for (const command of ['md C:\\x', 'rmdir Documents\\Spare-Folder', 'robocopy C:\\a C:\\b /E', 'net use H: /delete', 'format E: /Q']) {
    assert.match(tab.out(command), /view-only/, command);
  }
  assert.match(tab.out('net use'), /no entries/, 'reads still answer');
  assert.match(tab.out('net user Guest /active:yes'), /view-only/);
  tab.out('diskpart');
  assert.match(tab.out('clean'), /view-only/);
  assert.deepEqual(tab.actions(), [], 'a view-only session records no action');
}

const TESTS = [testNoLiveDataTurnsAToolOn, testGradedShiftsUnchanged, testOlderPcAnswersAsBefore, testEveryToolOpensAndIsRecorded, testUsersTab, testServices,
  testTaskScheduler, testResourceMonitorAndLocalUsers, testDiskManagement, testStorageBox, testCommands, testDiskpartAndFormat, testRefusalsCannotBeSteppedAround, testPasswordsAndViewOnly];
let failed = 0;
TESTS.forEach((test) => {
  try { test(); console.log(`  ok ${test.name}`); } catch (error) { failed += 1; console.error(`  FAIL ${test.name}\n${error.stack}`); }
});
if (failed) process.exit(1);
console.log(`hdesk-m05-admin-tools: ${TESTS.length} tests passed`);
