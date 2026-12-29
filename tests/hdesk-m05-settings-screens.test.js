'use strict';
/* Help Desk simulator: the Windows settings screens added 2026-12-27 for
 * Module 5 (key its-03) (ui/helpdesk.js "Windows settings screens"): Control
 * Panel › Power Options, Sound, and Devices and Printers; File Explorer
 * Options; Settings › Time & language and Accessibility; System Configuration.
 *
 * Every screen is tried on test-only tickets (HD-96xx, TEST- computers)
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
const SOUND = { outputs: [{ id: 'speakers', name: 'TEST Speakers' }, { id: 'headset-out', name: 'TEST Headset Earphone' }], output: 'speakers',
  inputs: [{ id: 'array', name: 'TEST Microphone Array' }, { id: 'headset-in', name: 'TEST Headset Microphone' }], input: 'array', hears: ['speakers'] };
const service = (status, startup) => ({ name: 'W32Time', displayName: 'Windows Time', status, startup });
const SETTINGS = {
  powerOptions: { plan: 'Balanced', lidBattery: 'Sleep', lidPluggedIn: 'Sleep', fastStartup: true, usbBattery: 'Enabled', usbPluggedIn: 'Enabled' },
  explorerOptions: { openTo: 'Home', singleClick: false, showHidden: false, hideExtensions: true, hideProtected: true,
    desktopFiles: [{ name: 'TEST-Itinerary.pdf' }, { name: 'TEST-secret.txt', hidden: true }] },
  timeLanguage: { setAutomatically: false, keyboards: ['English (United States)'] },
  clock: { offsetMinutes: -7, lastSync: at('2026-08-16', '08:00') },
  services: [service('Running', 'Manual')],
  accessibility: { textSize: 100 },
  sound: { ...SOUND, controlPanel: true },
  devicesPrinters: { printers: ['TEST Print to PDF', 'TEST-PRN01 on TEST-PRINT'], default: 'TEST Print to PDF' },
  systemConfig: { safeBoot: true, network: false },
  safeMode: true, safeModeOption: 'Safe Mode',
};
// An older-style PC: Module 10's sound, a clock and a stopped time service, but
// none of the new keys.
const OLD = { sound: SOUND, clock: { offsetMinutes: -7 }, services: [service('Stopped', 'Manual')], safeMode: true };
const TICKETS = [
  base({ id: 'HD-9601', number: 'INC0019601', requester: 'Amir Patel', createdAt: at(WED, '09:00'), description: 'TEST settings',
    console: { matrix: {}, machines: { 'TEST-LT-91': SETTINGS } } }),
  base({ id: 'HD-9602', number: 'INC0019602', requester: 'Maya Chen', createdAt: at(WED, '09:05'), description: 'TEST older PC',
    console: { matrix: {}, machines: { 'TEST-LT-92': OLD } } }),
];
const SETS = { 'test-settings': { title: 'Test Settings', tickets: ['HD-9601', 'HD-9602'], now: at(WED, '09:20') } };
const NEW_SCREENS = ['power-options', 'sound-panel', 'devices-printers', 'explorer-options', 'time-language', 'accessibility', 'system-config'];
const NEW_KEYS = ['powerOptions', 'explorerOptions', 'timeLanguage', 'accessibility', 'devicesPrinters', 'systemConfig'];
const NEW_BUTTONS = new RegExp(`data-hd-tools="(${NEW_SCREENS.join('|')})"|data-hd-desktop-files`);

const store = () => {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
function sim({ url = 'https://academy.test/sim/?practice=test-settings&student=stu-1#/helpdesk/tickets', local = store(), before = '' } = {}) {
  const u = new URL(url);
  const byId = new Map();
  const toasts = [];
  const ctx = {
    console, URL, URLSearchParams, JSON, Math, Date,
    location: { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash },
    document: { readyState: 'complete', activeElement: null, getElementById: (id) => byId.get(id) || null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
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
  vm.runInContext(`${j(COMPUTERS)}.forEach((c) => HD_COMPUTERS.push(c));
    ${j(TICKETS)}.forEach((t) => HD_TICKET_TEMPLATES.push(hdTicket(t)));
    Object.assign(HD_PRACTICE_SETS, ${j(SETS)});`, ctx);
  if (before) vm.runInContext(before, ctx);
  vm.runInContext(read('helpdesk.js'), ctx, { filename: 'helpdesk.js' });
  const run = (code) => vm.runInContext(code, ctx);
  return {
    ctx, toasts, run,
    // What the student typed or ticked on the screen.
    form: (values) => { byId.clear(); Object.entries(values).forEach(([id, v]) => byId.set(id, typeof v === 'boolean' ? { id, checked: v } : { id, value: v })); },
    open: (id) => run(`hdSelectTicket(${j(id)})`),
    select: (name) => run(`hdSelectComputer(${j(name)})`),
    desktop: (name) => { run(`hdSelectComputer(${j(name)})`); return run("VIEWS['helpdesk/windows']()").split('<div class="hd-windows-screen">')[1]; },
    screen: (name, screen) => { run(`hdOpenMachineScreen(${j(name)}, ${j(screen)})`); return run(`VIEWS['helpdesk/${screen}']()`); },
    view: (route) => run(`VIEWS[${j(route)}]()`),
    tab: (name, screen, id) => { run(`hdWinScreenTab(${j(name)}, ${j(screen)}, ${j(id)})`); return run(`VIEWS['helpdesk/${screen}']()`); },
    machine: (name) => json({ run }, `hdState.machines[${j(name)}]`),
    actions: () => [...run("(hdTicketById('HD-9601').consoleState || { actions: [] }).actions.map((a) => a.id)")],
    out: (command) => run(`hdPowerShellOutput(${j(command)})`),
  };
}
const LT = 'TEST-LT-91';
const start = (options) => { const tab = sim(options); tab.open('HD-9601'); return tab; };

function testNoLiveDataTurnsAScreenOn() {
  const tab = sim({ url: 'https://academy.test/sim/#/helpdesk/tickets' });
  // Nothing in the shipped data has a new key, but for the tickets the content
  // part added on 2026-12-27 (HD-2256, HD-2258 to HD-2265).
  // Module 5's graded shift turns on Time & language (2026-12-28,
  // tests/hdesk-m05-prove.test.js), and Module 10's HD-2372 does on its own
  // laptop (2026-12-29, tests/hdesk-m10-practice-tickets.test.js).
  const machines = json(tab, `[...HD_TICKET_TEMPLATES.filter((t) => !/^HD-96/.test(t.id) && !/^HD-22(56|5[89]|6[0-5])$/.test(t.id) && t.id !== 'HD-2372').map((t) => (t.console || {}).machines),
    ...Object.entries(HD_PROVE_SHIFTS).filter(([key]) => key !== 'its-03').map(([, s]) => s.machines), HD_PRACTICE_MACHINES]`).filter(Boolean).flatMap((m) => Object.values(m));
  assert.ok(machines.length > 20);
  for (const machine of machines) {
    for (const key of NEW_KEYS) assert.equal(machine[key], undefined, key);
    assert.equal((machine.sound || {}).controlPanel, undefined);
  }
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
    }
  }
}

function testOlderPcAnswersAsBefore() {
  const tab = sim();
  tab.open('HD-9602');
  const desktop = tab.desktop('TEST-LT-92');
  assert.doesNotMatch(desktop, NEW_BUTTONS);
  assert.match(desktop, /data-hd-tools="settings-sound"/);
  // A stopped time service does not stop w32tm on a PC without the new screen.
  assert.match(tab.out('w32tm /resync'), /completed successfully/);
  assert.match(tab.run("hdTicketById('HD-9602').troubleshootingHistory.map((h) => JSON.stringify(h)).join('')"), /w32tm \/resync: the clock synced with/);
  tab.run("hdWinRestart('TEST-LT-92')");
  assert.equal(tab.machine('TEST-LT-92').safeMode, false);
  assert.match(tab.run("hdTicketById('HD-9602').troubleshootingHistory.map((h) => JSON.stringify(h)).join('')"), /restarted the computer out of Safe Mode/);
}

function testEveryScreenOpensAndIsRecorded() {
  const tab = start();
  const desktop = tab.desktop(LT);
  for (const screen of NEW_SCREENS) {
    assert.match(desktop, new RegExp(`data-hd-tools="${screen}"`), screen);
    assert.doesNotMatch(tab.screen(LT, screen), /Not available|Nothing to show/, screen);
    assert.ok(tab.machine(LT).seen.includes(screen), `${screen} seen`);
  }
  tab.run('var focused = []; hdFocusSoon = (css) => focused.push(css)');
  tab.tab(LT, 'explorer-options', 'view');
  assert.equal(tab.run('focused[0]'), '[data-hd-win-tab="view"]', 'keyboard focus stays on the chosen tab');
  tab.tab(LT, 'time-language', 'language');
  tab.tab(LT, 'sound-panel', 'recording');
  tab.tab(LT, 'system-config', 'boot');
  for (const key of ['explorer-options:view', 'time-language:language', 'sound-panel:recording', 'system-config:boot']) assert.ok(tab.machine(LT).seen.includes(key), key);
  assert.deepEqual(tab.actions(), [], 'looking changes nothing');
}

function testPowerOptions() {
  const tab = start();
  tab.screen(LT, 'power-options');
  // Choosing a plan also saves the other choices on the page.
  tab.form({ 'hd-lid-Battery': 'Sleep', 'hd-lid-PluggedIn': 'Do nothing', 'hd-fast-startup': false, 'hd-usb-Battery': 'Enabled', 'hd-usb-PluggedIn': 'Disabled' });
  tab.run(`hdPowerSave(${j(LT)}, 'Balanced'); hdPowerSave(${j(LT)}); hdPowerSave(${j(LT)}, 'Power saver')`);
  assert.deepEqual(tab.machine(LT).powerOptions, { plan: 'Power saver', lidBattery: 'Sleep', lidPluggedIn: 'Do nothing', fastStartup: false, usbBattery: 'Enabled', usbPluggedIn: 'Disabled' });
  assert.deepEqual(tab.actions(), ['lid-action-set', 'fast-startup-set', 'usb-suspend-set', 'power-plan-set']);
  assert.match(tab.view('helpdesk/power-options'), /<option selected>Do nothing<\/option>/);
}

function testFileExplorerOptions() {
  const tab = start();
  assert.match(tab.desktop(LT), /📄 TEST-Itinerary</);
  assert.doesNotMatch(tab.desktop(LT), /TEST-Itinerary\.pdf|TEST-secret/);
  tab.screen(LT, 'explorer-options'); tab.tab(LT, 'explorer-options', 'view');
  tab.form({ 'hd-explorer-showHidden': true, 'hd-explorer-hideExtensions': false, 'hd-explorer-hideProtected': true });
  tab.run(`hdExplorerApply(${j(LT)}, 'view')`);
  assert.deepEqual(tab.actions(), ['explorer-option-set', 'explorer-option-set']);
  assert.match(tab.desktop(LT), /📄 TEST-Itinerary\.pdf[\s\S]*TEST-secret\.txt <span class="muted">\(hidden\)/);
  tab.form({ 'hd-explorer-openTo': 'This PC', 'hd-explorer-singleClick': false });
  tab.run(`hdExplorerApply(${j(LT)}, 'general'); hdExplorerClearHistory(${j(LT)})`);
  assert.equal(tab.machine(LT).explorerOptions.openTo, 'This PC');
  assert.equal(tab.actions().slice(-1)[0], 'explorer-history-cleared');
}

function testTimeAndLanguage() {
  const tab = start();
  let html = tab.screen(LT, 'time-language');
  assert.match(html, /8\/19\/2026 9:13:00 AM/);
  assert.match(html, /Last successful time synchronization: 8\/16\/2026/);
  tab.run(`hdTimeAutoSet(${j(LT)}, true); hdTimeSync(${j(LT)})`);
  html = tab.view('helpdesk/time-language');
  assert.match(html, /Last successful time synchronization: today at 9:20/);
  assert.match(html, /8\/19\/2026 9:20:00 AM/);
  assert.doesNotMatch(html, /data-hd-sync-failed/);
  assert.match(tab.run("JSON.stringify(hdTicketById('HD-9601').troubleshootingHistory)"), /Sync Now \(Settings › Time & language\): the clock synced/);
  tab.tab(LT, 'time-language', 'language');
  tab.form({ 'hd-keyboard-add': 'Spanish (United States)' });
  tab.run(`hdKeyboardAdd(${j(LT)})`);
  assert.deepEqual(tab.machine(LT).timeLanguage.keyboards, ['English (United States)', 'Spanish (United States)']);
  tab.run(`hdKeyboardRemove(${j(LT)}, 'Spanish (United States)'); hdKeyboardRemove(${j(LT)}, 'English (United States)')`);
  assert.deepEqual(tab.machine(LT).timeLanguage.keyboards, ['English (United States)'], 'the last keyboard stays');
  assert.deepEqual(tab.actions(), ['time-auto-set', 'clock-resync', 'keyboard-added', 'keyboard-removed']);
}

function testSyncNeedsTheTimeService() {
  const tab = start({ before: "HD_TICKET_TEMPLATES.find((t) => t.id === 'HD-9601').console.machines['TEST-LT-91'].services[0].status = 'Stopped';" });
  tab.screen(LT, 'time-language');
  tab.run(`hdTimeSync(${j(LT)})`);
  assert.match(tab.view('helpdesk/time-language'), /data-hd-sync-failed>Time synchronization failed/);
  assert.equal(tab.machine(LT).clock.offsetMinutes, -7);
  assert.match(tab.out('w32tm /resync'), /0x80070426/);
  assert.match(tab.out('w32tm /query /status'), /0x80070426/);
  tab.out('Start-Service W32Time');
  // A later resync from either route clears the error.
  tab.out('w32tm /resync');
  assert.doesNotMatch(tab.view('helpdesk/time-language'), /data-hd-sync-failed/);
  assert.equal(tab.machine(LT).clock.offsetMinutes, 0);
}

function testTextSizeSoundAndPrinters() {
  const tab = start();
  tab.screen(LT, 'accessibility');
  tab.form({ 'hd-text-size': '125' });
  tab.run(`hdTextSizeApply(${j(LT)}); hdTextSizeApply(${j(LT)})`);
  assert.equal(tab.machine(LT).accessibility.textSize, 125);
  tab.screen(LT, 'sound-panel');
  const recording = tab.tab(LT, 'sound-panel', 'recording');
  assert.match(recording, /data-hd-sound-device="array"><td>TEST Microphone Array<\/td><td>[\s\S]*?✓ Default Device/);
  assert.match(recording, /aria-label="Set Default: TEST Headset Microphone"/);
  tab.run(`hdSoundSet(${j(LT)}, 'input', 'headset-in')`);
  assert.equal(tab.machine(LT).sound.input, 'headset-in');
  tab.screen(LT, 'devices-printers');
  tab.run(`hdDefaultPrinterSet(${j(LT)}, 'TEST-PRN01 on TEST-PRINT'); hdDefaultPrinterSet(${j(LT)}, 'TEST not installed')`);
  assert.equal(tab.machine(LT).devicesPrinters.default, 'TEST-PRN01 on TEST-PRINT');
  assert.match(tab.view('helpdesk/devices-printers'), /TEST-PRN01 on TEST-PRINT<\/td><td>[^<]*<span[^>]*>✓ Default/);
  assert.deepEqual(tab.actions(), ['text-size-set', 'sound-input', 'default-printer-set']);
}

function testSafeBoot() {
  const tab = start();
  tab.screen(LT, 'system-config');
  assert.match(tab.view('helpdesk/system-config'), /checked disabled> Selective startup/);
  // Restart with the box ticked comes back in Safe Mode, from every route.
  tab.run(`hdWinRestart(${j(LT)})`);
  assert.equal(tab.machine(LT).safeMode, true);
  tab.run("['choose','troubleshoot','advanced','startup-settings','startup-menu'].forEach((step) => hdWinRecoveryGo('TEST-LT-91', step)); hdWinStartupOption('TEST-LT-91', 1)");
  assert.equal(tab.machine(LT).safeMode, true);
  assert.ok(!tab.actions().includes('safe-mode-started'), 'the student did not choose Safe Mode');
  assert.doesNotMatch(tab.view('helpdesk/settings-recovery'), /start Windows normally\./);
  assert.doesNotMatch(tab.run("JSON.stringify(hdTicketById('HD-9601').troubleshootingHistory)"), /out of Safe Mode/);
  tab.tab(LT, 'system-config', 'boot');
  tab.form({ 'hd-safe-boot': false, 'hd-safe-network': false });
  tab.run(`hdSysConfigOk(${j(LT)})`);
  assert.match(tab.view('helpdesk/system-config'), /data-hd-msconfig-restart/);
  assert.equal(tab.machine(LT).safeMode, true, 'OK alone does not restart');
  tab.run(`hdWinRestart(${j(LT)})`);
  assert.equal(tab.machine(LT).safeMode, false);
  assert.doesNotMatch(tab.view('helpdesk/system-config'), /data-hd-msconfig-restart/);
  assert.match(tab.view('helpdesk/system-config'), /id="hd-safe-minimal" [^>]*disabled>/, 'greyed until Safe boot is ticked');
  assert.match(tab.tab(LT, 'system-config', 'general'), /checked disabled> Normal startup/);
  assert.equal(tab.actions().filter((id) => id === 'safe-boot-set').length, 1);
  assert.match(tab.tab(LT, 'system-config', 'startup'), /Task Manager/);
}

function testReloadKeepsState() {
  const local = store();
  const tab = start({ local });
  tab.screen(LT, 'accessibility');
  tab.form({ 'hd-text-size': '150' });
  tab.run(`hdTextSizeApply(${j(LT)})`);
  assert.equal(start({ local }).machine(LT).accessibility.textSize, 150);
}

// A graded shift with machineTools shows each screen on every computer, records
// a change, and changes nothing once it is locked.
function testGradedShiftWithAKey() {
  const tab = sim({ url: 'https://academy.test/sim/?prove=its-02&student=stu-8#/helpdesk/tickets',
    before: `{ const m = HD_PROVE_SHIFTS['its-02'].machines; Object.assign(m[Object.keys(m)[0]], ${j({ accessibility: { textSize: 100 } })}); }` });
  const [first, second] = [...tab.run('Object.keys(HD_PROVE.shift.machines)')];
  assert.match(tab.desktop(second), /data-hd-tools="accessibility"/);
  assert.match(tab.screen(second, 'accessibility'), /Nothing to show on this computer/);
  tab.screen(first, 'accessibility');
  tab.form({ 'hd-text-size': '125' });
  tab.run(`hdTextSizeApply(${j(first)})`);
  assert.ok(tab.run(`hdState.prove.opened.includes(${j(`accessibility:${first}`)})`));
  assert.ok(tab.run("hdState.prove.events.some((e) => e.type === 'action_taken' && e.value === 'text-size-set')"));
  tab.run("hdProveServer.status = 'waiting'");
  assert.match(tab.view('helpdesk/accessibility'), /type="range"[^>]* disabled/);
  tab.form({ 'hd-text-size': '200' });
  tab.run(`hdTextSizeApply(${j(first)})`);
  assert.equal(tab.machine(first).accessibility.textSize, 125);
  assert.deepEqual(tab.toasts, []);
}

const tests = [testNoLiveDataTurnsAScreenOn, testGradedShiftsUnchanged, testOlderPcAnswersAsBefore, testEveryScreenOpensAndIsRecorded,
  testPowerOptions, testFileExplorerOptions, testTimeAndLanguage, testSyncNeedsTheTimeService, testTextSizeSoundAndPrinters,
  testSafeBoot, testReloadKeepsState, testGradedShiftWithAKey];
let failed = 0;
for (const test of tests) {
  try { test(); console.log(`ok - ${test.name}`); } catch (error) { failed += 1; console.error(`not ok - ${test.name}\n${error.stack}`); }
}
if (failed) { console.error(`${failed} of ${tests.length} failed`); process.exit(1); }
console.log(`hdesk-m05-settings-screens: ${tests.length} passed`);
