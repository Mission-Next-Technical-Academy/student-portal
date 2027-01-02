'use strict';
/* Help Desk simulator: Module 6 (key its-07) A+ Windows and security screens
 * (ui/helpdesk.js "Module 6 A+: Windows and security screens", added
 * 2026-12-28): Screen Saver, AutoPlay, Device encryption, account Properties,
 * Proxy, System protection, Protection updates, Scan options and the offline
 * scan, the isolation notice, Windows Update's check and a team reply that
 * waits for its condition.
 *
 * Every screen is tried on test-only tickets defined here (HD-99xx, TEST-
 * names, .example sites), never in ui/helpdesk-data.js. Older shifts must look
 * and record as before. */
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
const sha = (text) => crypto.createHash('sha256').update(String(text)).digest('hex').slice(0, 16);
const FIXED = Date.parse('2026-08-20T08:40:00Z');
class FixedDate extends Date {
  constructor(...args) { if (args.length) super(...args); else super(FIXED); }
  static now() { return FIXED; }
  toLocaleString() { return this.toISOString(); }
  toLocaleDateString() { return this.toISOString().slice(0, 10); }
  toLocaleTimeString() { return this.toISOString().slice(11, 16); }
}
const store = () => { const map = new Map(); return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) }; };
function sim({ url = 'https://academy.test/sim/#/helpdesk/tickets', withTest = true, local = store() } = {}) {
  const u = new URL(url);
  const toasts = [];
  const fields = {};
  let seed = 11;
  const math = Object.create(Math);
  math.random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const ctx = {
    console, URL, URLSearchParams, JSON, Math: math, Date: FixedDate,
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
  if (withTest) addTestData(ctx);
  vm.runInContext(helpdeskSource, ctx, { filename: 'helpdesk.js' });
  const run = (code) => vm.runInContext(code, ctx);
  return {
    ctx, toasts, run, local,
    // Fills form controls ({ id: 'text' } or { id: true }), then runs.
    form: (values, code) => { Object.entries(values).forEach(([id, v]) => { fields[id] = typeof v === 'boolean' ? { checked: v } : { value: v }; }); try { return run(code); } finally { Object.keys(values).forEach((id) => delete fields[id]); } },
    open: (id) => run(`hdSelectTicket(${JSON.stringify(id)})`),
    view: (route) => run(`VIEWS[${JSON.stringify(route)}]()`),
    on: (computer) => run(`hdState.selectedComputer = ${JSON.stringify(computer)}; hdState.machineView = { computer:${JSON.stringify(computer)} }`),
    screen: (computer, screen) => run(`hdOpenMachineScreen(${JSON.stringify(computer)}, ${JSON.stringify(screen)})`),
    json: (code) => JSON.parse(run(`JSON.stringify(${code})`)),
  };
}

/* ---------- Test-only machines ---------- */
const THREAT = 'TEST:Trojan/Sample';
const MACHINES = {
  // An infected, isolated PC.
  'TEST-LT-81': {
    isolated: true,
    proxy: { on: true, server: '127.0.0.1', port: 8080 },
    protection: { realtime: true, definitions: 'yesterday, 07:00', checkForUpdates: true, scanOptions: true,
      scanSchedule: 'TEST daily scan · Managed by your organization.', allowed: [], exclusions: [],
      history: [{ id: 't1', name: THREAT, date: '08:47', severity: 'Severe', status: 'Remediation incomplete' }],
      threats: [{ id: 't1', name: THREAT, severity: 'Severe' }] },
    processes: [{ name: 'TestBad.exe', cpu: 22, memory: 40, goneWhen: { threatRemoved: 't1' } }, { name: 'explorer.exe', cpu: 1, memory: 90 }],
    performance: { cpu: 30, memory: 40 },
    updates: { checkButton: true, failedAt: '08:55', available: { name: 'TEST cumulative update', kb: 'KB0000001' }, history: [] },
    systemProtection: { on: true, points: [{ name: 'TEST point 1', when: 'today, 08:50' }, { name: 'TEST point 2', when: 'yesterday' }] },
    companyPortal: true, winget: true, installedApps: [],
    catalog: [{ name: 'TEST Tool', publisher: 'TEST Co', version: '2.0', wingetId: 'Test.Tool' }],
  },
  // A loaner to harden.
  'TEST-LT-82': {
    screenSaver: { name: '(None)', waitMinutes: 15, resumeLogon: false },
    autoPlay: { on: true, removableDrive: 'Open folder to view files' },
    deviceEncryption: { on: true },
    localUsers: [{ name: 'Guest', disabled: false, canDisable: true }, { name: 'Administrator', disabled: true, canDisable: false }, { name: 'TEST-Support' }],
    commandLine: true,
  },
  // Local accounts with no Properties, as before.
  'TEST-LT-83': { localUsers: [{ name: 'Guest', disabled: true }] },
};
const MESSAGES = [
  { id: 'release', to: 'Security Operations (SOC)', from: 'Security Operations', text: 'TEST the scans are clean', reply: 'TEST released.', release: 'TEST-LT-81',
    when: [{ computer: 'TEST-LT-81', path: ['protection', 'cleanScan'], value: true }, { computer: 'TEST-LT-81', path: ['proxy', 'on'], value: false }] },
  { id: 'plain', to: 'Desktop Support (Tier 2)', from: 'Desktop Support', text: 'TEST hello', reply: 'TEST hello back.' },
];
const PC = (name) => ({ name, user: 'Maya Chen', os: 'Windows 11 Enterprise 24H2', ip: '10.20.10.170', ou: 'OU=Operations,OU=Workstations', trust: 'Healthy', bitlocker: 'Protected', lastSeen: '1 minute ago', health: 'Healthy' });
function addTestData(ctx) {
  ctx.__test = { machines: MACHINES, messages: MESSAGES, computers: Object.keys(MACHINES).map(PC) };
  vm.runInContext(`(() => { const t = JSON.parse(JSON.stringify(__test));
    HD_TICKET_TEMPLATES.push(hdTicket({ id:'HD-9972', number:'INC009972', requester:'Maya Chen', department:'Operations', category:'Incident', subcategory:'General', priority:'P4', businessImpact:'', sla:'', createdAt:'2026-08-20T08:00:00Z', description:'TEST screens', symptoms:[], logs:[], systemState:[], plausibleCauses:[], correctPath:[], hiddenRootCause:'', expectedResolution:'', escalationCriteria:[], ownSet:true, console:{ machines:t.machines, teamMessages:t.messages } }));
    HD_PRACTICE_SETS['test-m06b'] = { title:'Test screens', tickets:['HD-9972'], now:'2026-08-20T09:00:00Z', computers:t.computers };
    HD_PROVE_SHIFTS['test-m06b'] = { ...JSON.parse(JSON.stringify(HD_PROVE_SHIFTS['its-04'])), labKey:'lab-test-m06b-prove', machineTools:true, selectedComputer:'TEST-LT-81',
      computers:t.computers, machines:{ 'TEST-LT-81':t.machines['TEST-LT-81'], 'TEST-LT-83':t.machines['TEST-LT-83'] } }; })()`, ctx);
}
const URL_PRACTICE = 'https://academy.test/sim/?practice=test-m06b&student=stu-1#/helpdesk/tickets';
const practice = (local) => { const tab = sim({ url: URL_PRACTICE, ...(local ? { local } : {}) }); tab.open('HD-9972'); return tab; };
const actions = (tab) => tab.json("(hdTicketById('HD-9972').consoleState || { actions:[] }).actions");
const ids = (tab) => actions(tab).map((a) => a.id);
const last = (tab) => actions(tab).pop();
const machine = (tab, name) => tab.json(`hdMachine(${JSON.stringify(name)})`);
const toolsOn = (tab, name) => { tab.on(name); return tab.view('helpdesk/windows'); };
const NEW_SCREENS = ['screen-saver', 'autoplay', 'device-encryption', 'settings-proxy', 'system-protection'];
const security = (tab, page = 'virus-threat') => { tab.run(`hdWinScreenTab('TEST-LT-81', 'windows-security', '${page}')`); return tab.view('helpdesk/windows-security'); };
const scan = (tab, type) => tab.form({ 'hd-scan-quick': type === 'quick', 'hd-scan-full': type === 'full', 'hd-scan-offline': type === 'offline' }, "hdWinScanOption('TEST-LT-81')");
const message = (tab, id) => tab.run(`hdTeamMessage('HD-9972', '${id}')`);
const card = (tab) => tab.run("hdTeamMessagesCard(hdTicketById('HD-9972'))");

// Each button shows only on a computer with its key.
function testButtons() {
  const tab = practice();
  const has = (name, screen) => toolsOn(tab, name).includes(`data-hd-tools="${screen}"`);
  assert.ok(has('TEST-LT-81', 'settings-proxy') && has('TEST-LT-81', 'system-protection'));
  for (const screen of ['screen-saver', 'autoplay', 'device-encryption']) assert.ok(has('TEST-LT-82', screen) && !has('TEST-LT-81', screen), screen);
  for (const screen of NEW_SCREENS) assert.ok(!has('TEST-LT-83', screen), `TEST-LT-83 has no ${screen}`);
  tab.on('TEST-LT-83');
  for (const screen of NEW_SCREENS) assert.match(tab.view(`helpdesk/${screen}`), /Not available on this computer/, screen);
}

// The whole cleanup, in order: isolated, restore points, updates, scans,
// proxy, the release, Windows Update, winget and a first clean restore point.
function testCleanup() {
  const tab = practice(); tab.on('TEST-LT-81');
  tab.screen('TEST-LT-81', 'windows-security');
  assert.match(tab.view('helpdesk/windows-security'), /data-hd-isolated>This device is isolated by your organization\./);
  let page = security(tab);
  assert.match(page, /data-hd-isolated/);
  assert.match(page, /data-hd-current-threat="t1"/, 'Defender already lists the threat');
  assert.match(page, /data-hd-scan-schedule>TEST daily scan · Managed by your organization\./);
  assert.match(page, /Microsoft Defender Antivirus \(offline scan\)/);

  // Isolation: Windows Update, winget and Company Portal fail.
  tab.screen('TEST-LT-81', 'settings-update');
  assert.match(tab.view('helpdesk/settings-update'), /data-hd-update-status="failed"[\s\S]*Last check failed: 08:55\./);
  tab.run("hdWinCheckWindowsUpdate('TEST-LT-81')");
  assert.equal(machine(tab, 'TEST-LT-81').updates.history.length, 0);
  assert.match(tab.view('helpdesk/settings-update'), /data-hd-update-status="failed"/);
  const shell = (line) => tab.run(`hdRemoteConsoleOutput(${JSON.stringify(line)}, 'TEST-LT-81')`);
  for (const line of ['winget upgrade', 'winget install --id Test.Tool -e', 'winget search tool']) assert.match(shell(line), /No connection to the package source/, line);
  tab.run("hdWinPortalInstall('TEST-LT-81', 'TEST Tool')");
  assert.deepEqual(machine(tab, 'TEST-LT-81').installedApps, []);
  assert.deepEqual([...new Set(actions(tab).filter((a) => a.id === 'network-blocked').map((a) => a.what))], ['Windows Update', 'winget', 'Company Portal']);

  // The message sent too early is answered "not yet" and can be sent again.
  message(tab, 'release');
  assert.match(card(tab), /data-hd-team-waiting="release"[\s\S]*No reply yet\./);
  assert.doesNotMatch(card(tab), /TEST released/);
  assert.match(card(tab), /hdTeamMessage\('HD-9972','release'\)/);
  assert.equal(machine(tab, 'TEST-LT-81').isolated, true);
  assert.equal(tab.run("hdCommsRule(hdTicketById('HD-9972'), { teamMessage:'release' })"), false);

  // System protection: off, then the old points deleted. No Create while off.
  tab.screen('TEST-LT-81', 'system-protection');
  tab.run("hdProtectionPanel('TEST-LT-81', 'configure')");
  assert.match(tab.view('helpdesk/system-protection'), /data-hd-protection-panel="configure"/);
  tab.form({ 'hd-protection-on': false }, "hdProtectionApply('TEST-LT-81')");
  tab.run("hdRestoreDelete('TEST-LT-81')");
  assert.equal(last(tab).count, 2);
  tab.form({ 'hd-restore-name': 'TEST too soon' }, "hdRestoreCreate('TEST-LT-81')");
  page = tab.view('helpdesk/system-protection');
  assert.match(page, /data-hd-protection="off"/);
  assert.match(page, /No restore points\./);
  assert.match(page, /disabled data-hd-restore-open/);

  // Protection updates work while isolated.
  security(tab);
  tab.run("hdWinCheckUpdates('TEST-LT-81')");
  assert.match(tab.view('helpdesk/windows-security'), /Last update: today, \d\d:\d\d/);

  // A Quick and a Full scan find the threat and cannot remove it, nor can Remove.
  scan(tab, 'full');
  assert.match(security(tab), /1 threat found\. Remediation incomplete\. The file is in use\./);
  assert.equal(last(tab).id, 'full-scan');
  assert.match(security(tab, 'home'), /Virus &amp; threat protection<\/dt><dd>Threats found\./);
  security(tab); // back to the page the offline scan is started from
  assert.ok(!JSON.stringify(tab.json("hdTicketById('HD-9972').troubleshootingHistory")).includes('..'), 'no double period in the log');
  assert.match(tab.run("hdRemoteConsoleOutput('Get-MpThreatDetection', 'TEST-LT-81')"), /ActionSuccess\s*: False/);
  tab.run("hdWinThreatSet('TEST-LT-81', 't1', 'remove')");
  assert.equal(last(tab).id, 'threat-remove-failed');
  tab.run("hdWinScanNow('TEST-LT-81')");
  assert.equal(machine(tab, 'TEST-LT-81').protection.cleanScan, false);
  assert.ok(machine(tab, 'TEST-LT-81').processes.some((p) => p.name === 'TestBad.exe'));

  // The offline scan removes it and restarts, back on Windows Security.
  scan(tab, 'offline');
  assert.deepEqual(ids(tab).slice(-2), ['offline-scan', 'restart']);
  const after = machine(tab, 'TEST-LT-81');
  assert.equal(after.restarts, 1);
  assert.equal(after.protection.history[0].status, 'Removed');
  assert.deepEqual(after.processes.map((p) => p.name), ['explorer.exe']);
  assert.equal(after.performance.cpu, 8);
  assert.equal(tab.run('hdState.machineView.computer'), 'TEST-LT-81');
  page = tab.view('helpdesk/windows-security');
  assert.match(page, /data-hd-windows-security="virus-threat"/);
  assert.match(page, /Offline scan finished\. 1 threat removed\./);
  assert.match(page, /data-hd-current-threats>No current threats\./);

  // The offline scan alone does not meet this test message's condition.
  message(tab, 'release');
  assert.equal(machine(tab, 'TEST-LT-81').isolated, true);
  tab.run("hdWinScanNow('TEST-LT-81')");
  assert.match(security(tab), /No current threats\./);
  assert.ok(ids(tab).includes('quick-scan-after-removal'));
  message(tab, 'release');
  assert.equal(machine(tab, 'TEST-LT-81').isolated, true, 'the proxy is still on');
  tab.screen('TEST-LT-81', 'settings-proxy');
  assert.match(tab.view('helpdesk/settings-proxy'), /data-hd-proxy="on"[\s\S]*127\.0\.0\.1[\s\S]*8080/);
  tab.run("hdProxyOff('TEST-LT-81')");
  assert.match(tab.view('helpdesk/settings-proxy'), /data-hd-proxy="off"/);
  assert.doesNotMatch(tab.view('helpdesk/settings-proxy'), /data-hd-proxy-off/);
  message(tab, 'release');
  assert.match(card(tab), /TEST released\./);
  assert.doesNotMatch(card(tab), /data-hd-team-waiting/);
  assert.equal(machine(tab, 'TEST-LT-81').isolated, false);
  assert.equal(last(tab).id, 'isolation-released');
  assert.equal(tab.run("hdCommsRule(hdTicketById('HD-9972'), { teamMessage:'release' })"), true);

  // Released: the notice goes, the update installs and winget works.
  assert.doesNotMatch(security(tab), /data-hd-isolated/);
  tab.run("hdWinCheckWindowsUpdate('TEST-LT-81')");
  tab.screen('TEST-LT-81', 'settings-update');
  page = tab.view('helpdesk/settings-update');
  assert.match(page, /You're up to date[\s\S]*TEST cumulative update/);
  assert.deepEqual(ids(tab).slice(-2), ['windows-update-checked', 'windows-update-installed']);
  assert.match(shell('winget install --id Test.Tool -e'), /Successfully installed/);

  // Protection back on allows a new restore point.
  tab.form({ 'hd-protection-on': true }, "hdProtectionApply('TEST-LT-81')");
  tab.form({ 'hd-restore-name': 'TEST clean point' }, "hdRestoreCreate('TEST-LT-81')");
  assert.equal(last(tab).id, 'restore-point-created');
  assert.equal(last(tab).threatActive, false);
  tab.screen('TEST-LT-81', 'system-protection');
  assert.match(tab.view('helpdesk/system-protection'), /<td>TEST clean point<\/td><td>today, \d\d:\d\d<\/td>/);
}

// A restore point made while the threat is still there is possible and marked.
function testEarlyRestorePoint() {
  const tab = practice(); tab.on('TEST-LT-81');
  tab.form({ 'hd-restore-name': 'TEST early' }, "hdRestoreCreate('TEST-LT-81')");
  assert.equal(last(tab).threatActive, true);
}

function testHardening() {
  const tab = practice(); tab.on('TEST-LT-82');
  tab.screen('TEST-LT-82', 'screen-saver');
  let page = tab.view('helpdesk/screen-saver');
  assert.match(page, /On resume, display logon screen/);
  tab.form({ 'hd-saver-name': '(None)', 'hd-saver-wait': '15', 'hd-saver-resume': false }, "hdScreenSaverSave('TEST-LT-82', true)");
  assert.match(tab.view('helpdesk/screen-saver'), /data-hd-saver-previewed="none"/);
  assert.deepEqual(ids(tab), ['screen-saver-previewed'], 'nothing changed');
  tab.form({ 'hd-saver-name': 'Blank', 'hd-saver-wait': '5', 'hd-saver-resume': true }, "hdScreenSaverSave('TEST-LT-82', true)");
  page = tab.view('helpdesk/screen-saver');
  assert.match(page, /data-hd-saver-previewed="locked"/);
  assert.match(page, /value="5"/);
  assert.deepEqual(actions(tab).slice(-2).map((a) => [a.id, a.saver, a.wait, a.resume, a.locked]), [['screen-saver-set', 'Blank', 5, true, undefined], ['screen-saver-previewed', undefined, undefined, undefined, true]]);
  tab.form({ 'hd-saver-name': 'Blank', 'hd-saver-wait': '0', 'hd-saver-resume': true }, "hdScreenSaverSave('TEST-LT-82', false)");
  assert.equal(machine(tab, 'TEST-LT-82').screenSaver.waitMinutes, 5);
  assert.match(tab.toasts.at(-1), /whole number of minutes/);

  tab.screen('TEST-LT-82', 'autoplay');
  assert.match(tab.view('helpdesk/autoplay'), /data-hd-autoplay-state>On</);
  tab.run("hdAutoPlayDrive('TEST-LT-82', 'Take no action')");
  tab.run("hdAutoPlaySet('TEST-LT-82', false)");
  page = tab.view('helpdesk/autoplay');
  assert.match(page, /data-hd-autoplay-state>Off</);
  assert.match(page, /data-hd-autoplay-drive disabled/);

  tab.screen('TEST-LT-82', 'device-encryption');
  assert.match(tab.view('helpdesk/device-encryption'), /BitLocker: On/);
  assert.doesNotMatch(tab.view('helpdesk/device-encryption'), /<button[^>]*onclick="hd(?!SelectTicket)/);

  tab.screen('TEST-LT-82', 'local-users');
  assert.match(tab.view('helpdesk/local-users'), /data-hd-local-open/);
  tab.run("hdLocalUserOpen('TEST-LT-82', 'Administrator')");
  assert.match(tab.view('helpdesk/local-users'), /data-hd-local-disabled checked disabled/);
  assert.ok(machine(tab, 'TEST-LT-82').seen.includes('local-users:Administrator'));
  tab.run("hdLocalUserDisabled('TEST-LT-82', 'Administrator', false)");
  tab.run("hdLocalUserDisabled('TEST-LT-82', 'TEST-Support', true)");
  assert.ok(!ids(tab).some((id) => /^local-user-/.test(id)), 'only a changeable account changes');
  tab.run("hdLocalUserOpen('TEST-LT-82', 'Guest')");
  tab.run("hdLocalUserDisabled('TEST-LT-82', 'Guest', true)");
  assert.match(tab.view('helpdesk/local-users'), /data-hd-local-user="Guest">[\s\S]*?<td>Disabled<\/td>/);
  assert.equal(last(tab).id, 'local-user-disabled');
  const users = machine(tab, 'TEST-LT-82').localUsers;
  assert.deepEqual(users.map((u) => !!u.disabled), [true, true, false]);

  // Accounts without the mark show as they did.
  tab.screen('TEST-LT-83', 'local-users');
  assert.doesNotMatch(tab.view('helpdesk/local-users'), /data-hd-local-open|data-hd-local-properties/);
}

// A reload keeps every change and the waiting message.
function testReload() {
  const tab = practice(); tab.on('TEST-LT-81');
  tab.run("hdProxyOff('TEST-LT-81')");
  scan(tab, 'offline');
  message(tab, 'release');
  const again = practice(tab.local);
  const kept = machine(again, 'TEST-LT-81');
  assert.equal(kept.proxy.on, false);
  assert.equal(kept.isolated, true);
  assert.equal(kept.protection.threats[0].removed, true);
  assert.match(card(again), /data-hd-team-waiting="release"/);
}

// Turning protection off and adding an exclusion stay marked unsafe.
function testUnsafeMarks() {
  const tab = practice(); tab.on('TEST-LT-81');
  tab.run("hdWinRealtimeSet('TEST-LT-81', false)");
  tab.form({ 'hd-exclusion-path': 'C:\\TEST' }, "hdWinExclusionFrom('TEST-LT-81')");
  assert.equal(tab.json("hdState.practiceLog.filter(e => e.type === 'action_taken' && e.unsafe === true)").length, 2);
}

// A message with no condition replies at once, as before, and leaves a
// waiting one in place.
function testPlainMessage() {
  const tab = practice();
  message(tab, 'plain');
  assert.match(card(tab), /TEST hello back\./);
  assert.doesNotMatch(card(tab), /data-hd-team-waiting/);
  const other = practice();
  message(other, 'release');
  message(other, 'plain');
  assert.match(card(other), /TEST hello back\./);
  assert.match(card(other), /data-hd-team-waiting="release"/);

  // Every Module 3 (key its-11) team message still replies at once.
  const m03 = sim({ url: 'https://academy.test/sim/?practice=its-11&student=stu-1#/helpdesk/tickets', withTest: false });
  const sent = m03.json('hdState.tickets.flatMap(t => (hdConsole(t).teamMessages || []).map(m => [t.id, m.id, m.reply]))');
  assert.ok(sent.length, 'Module 3 has team messages');
  for (const [ticket, id, reply] of sent) {
    m03.open(ticket);
    m03.run(`hdTeamMessage('${ticket}', '${id}')`);
    const shown = m03.run(`hdTeamMessagesCard(hdTicketById('${ticket}'))`);
    assert.ok(shown.includes(m03.run(`escHtml(${JSON.stringify(reply)})`)), `${ticket} ${id} replies`);
    assert.doesNotMatch(shown, /data-hd-team-waiting/);
  }
}

// Module 6's own shifts (the graded lab and the live tickets) get no new button.
function testModuleSixLive() {
  for (const query of ['prove=its-07', 'practice=its-07']) {
    const tab = sim({ url: `https://academy.test/sim/?${query}&student=stu-1#/helpdesk/tickets`, withTest: false });
    const computers = tab.json('[hdState.selectedComputer, ...Object.keys(HD_PROVE ? HD_PROVE.shift.machines || {} : {})].filter(Boolean)');
    assert.ok(computers.length, query);
    for (const name of computers) assert.doesNotMatch(toolsOn(tab, name), new RegExp(`data-hd-tools="(${NEW_SCREENS.join('|')})"`), `${query} ${name}`);
  }
}

// A graded shift: new buttons only where its own machines have the keys.
function testProveShift() {
  const tab = sim({ url: 'https://academy.test/sim/?prove=test-m06b&student=stu-1#/helpdesk/tickets' });
  const tools = toolsOn(tab, 'TEST-LT-83');
  assert.match(tools, /data-hd-tools="settings-proxy"/);
  assert.doesNotMatch(tools, /data-hd-tools="(screen-saver|autoplay|device-encryption)"/);
  tab.on('TEST-LT-83');
  assert.match(tab.view('helpdesk/settings-proxy'), /Nothing to show on this computer/);
}

/* ---------- Older shifts, pinned from master ----------
 * The screens and records this part changed (Windows Security, Windows Update,
 * Local Users, Company Portal, the tool grid, team messages, the Quick scan and
 * Restart) on older shifts, computed with
 * `node tests/hdesk-m06-screens-b.test.js --print-pins=origin/master` at
 * 1db961d (2026-12-28). */
const PIN_SHIFTS = ['prove:its-07', 'coached:its-07-guided', 'practice:its-07', 'coached:its-03-guided', 'practice:its-03', 'coached:its-02-guided', 'coached:its-04-guided', 'practice:its-05', 'practice:its-10', 'prove:its-12', 'practice:its-12'];
const PIN_ROUTES = ['helpdesk/windows', 'helpdesk/settings-update', 'helpdesk/local-users', 'helpdesk/company-portal'];
function pinsOf(name) {
  const [kind, key] = name.split(':');
  const make = () => {
    if (kind === 'prove') return sim({ url: `https://academy.test/sim/?prove=${key}&student=stu-1#/helpdesk/tickets`, withTest: false });
    if (kind === 'practice') return sim({ url: `https://academy.test/sim/?practice=${key}&student=stu-1#/helpdesk/tickets`, withTest: false });
    const tab = sim({ withTest: false }); assert.equal(tab.run(`hdUseTicketSet(${JSON.stringify(key)})`), true, name); return tab;
  };
  const first = make();
  const computers = [...new Set([first.run('hdState.selectedComputer'), ...first.json('Object.keys(hdState.machines || {})'), ...first.json('typeof HD_PROVE === "object" && HD_PROVE ? Object.keys(HD_PROVE.shift.machines || {}) : []')])];
  const shown = [first.run('hdState.tickets.map(t => hdTeamMessagesCard(t)).join("")')];
  // Every team message of the shift, sent once.
  first.run('hdState.tickets.forEach(t => (hdConsole(t).teamMessages || []).forEach(m => hdTeamMessage(t.id, m.id)))');
  shown.push(first.run('hdState.tickets.map(t => hdTeamMessagesCard(t)).join("")'));
  for (const computer of computers) {
    const tab = make();
    const n = JSON.stringify(computer);
    tab.on(computer);
    const look = () => {
      for (const route of PIN_ROUTES) { tab.run(`hdState.machineView = { computer:${n} }`); shown.push(tab.view(route)); }
      for (const page of ['home', 'virus-threat', 'protection-history', 'allowed-threats']) { tab.run(`hdState.machineView = { computer:${n}, tab:'${page}' }`); shown.push(tab.view('helpdesk/windows-security')); }
    };
    look();
    tab.run(`hdWinScanNow(${n}); hdWinRestart(${n})`);
    look();
    shown.push(tab.run('JSON.stringify([hdState.machines || {}, hdState.prove ? hdState.prove.events : null, hdState.practiceLog || []])'));
  }
  return sha(shown.join(','));
}
if (pinArg) {
  const plain = sim({ withTest: false });
  const known = plain.json('[...Object.keys(HD_PROVE_SHIFTS).map(k => "prove:" + k), ...Object.keys(HD_COACHED_SETS).map(k => "coached:" + k), ...Object.keys(HD_PRACTICE_SETS).map(k => "practice:" + k)]');
  console.log(JSON.stringify(Object.fromEntries(PIN_SHIFTS.filter((n) => known.includes(n)).map((n) => [n, pinsOf(n)])), null, 1));
  process.exit(0);
}
const PINNED = {
  // prove:its-07 re-pinned 2026-12-29: Module 6's graded ticket, version 2.
  'prove:its-07': '18aedba4c2685bbe',
  'coached:its-07-guided': 'ae1dbd5d1af163f6',
  'practice:its-07': 'd9e7010e6982d576',
  'coached:its-03-guided': 'd839895c00271c80',
  'practice:its-03': 'dff49e1c836d555a',
  'coached:its-02-guided': '42307339aa0fe040',
  'coached:its-04-guided': 'b4a7492985a7aff3',
  'practice:its-05': '4670ee3420b210bc', // re-pinned 2026-12-29: ticket 7-C left the link list
  'practice:its-10': 'baf2fcf598ecc9db',
  'prove:its-12': '8a434105203caa4a', // re-pinned 2027-01-02: the capstone's workbook now has a sheet
};
function testOldShiftsUnchanged() {
  assert.ok(Object.keys(PINNED).length >= 8);
  for (const [name, pin] of Object.entries(PINNED)) assert.equal(pinsOf(name), pin, `${name} unchanged`);
}

testOldShiftsUnchanged();
testButtons();
testCleanup();
testEarlyRestorePoint();
testHardening();
testReload();
testPlainMessage();
testUnsafeMarks();
testProveShift();
testModuleSixLive();
console.log('hdesk-m06-screens-b: ok');
