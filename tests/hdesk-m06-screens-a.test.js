'use strict';
/* Help Desk simulator: Module 6 (key its-07) A+ browser and app screens
 * (ui/helpdesk.js "Switches for the browser and app screens", added
 * 2026-12-28): Browser › Settings, the Extensions switch and source, a web
 * page's certificate, the notification list, About's system type, GPU memory,
 * Company Portal requirements and Outlook safe mode.
 *
 * Every screen is tried on test-only tickets defined here (HD-99xx, TEST-
 * names, .example sites), never in ui/helpdesk-data.js. Older shifts must look
 * as before on the screens this part changed. */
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
function sim({ url = 'https://academy.test/sim/#/helpdesk/tickets', withTest = true } = {}) {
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
  return {
    ctx, toasts, run,
    // Fills form controls ({ id: 'text' } or { id: true }), then runs.
    form: (values, code) => { Object.entries(values).forEach(([id, v]) => { fields[id] = typeof v === 'boolean' ? { checked: v } : { value: v }; }); try { return run(code); } finally { Object.keys(values).forEach((id) => delete fields[id]); } },
    open: (id) => run(`hdSelectTicket(${j(id)})`),
    view: (route) => run(`VIEWS[${j(route)}]()`),
    on: (computer) => run(`hdState.selectedComputer = ${j(computer)}; hdState.machineView = { computer:${j(computer)} }`),
    screen: (computer, screen) => run(`hdOpenMachineScreen(${j(computer)}, ${j(screen)})`),
    json: (code) => JSON.parse(run(`JSON.stringify(${code})`)),
  };
}

/* ---------- Test-only machines ---------- */
const CERT = { issuedTo: 'portal.test.example', issuedBy: 'TEST Issuing CA', validFrom: '2026-01-01', validTo: '2027-01-01' };
const MACHINES = {
  // Every Browser › Settings page, two extensions and two notifications.
  'TEST-LT-71': {
    browser: { name: 'Google Chrome', account: { email: 'test.borrower@mailbox.example', sync: true },
      browsingData: { history: '14 days', cookies: '31 sites', cache: '120 MB' }, popups: 'allow',
      siteNotifications: [{ site: 'news.test.example', added: 'Mon 8/17/2026' }, { site: 'games.test.example' }],
      secureDns: { on: true, managed: true }, savePasswords: true, update: { pending: true },
      searchEngine: { current: 'TEST Search', normal: 'Google', setByExtension: 'TEST Coupons', goesBackWhenExtensionRemoved: true } },
    extensions: [{ name: 'TEST Coupons', publisher: 'TEST Deals', source: 'Not from the Chrome Web Store' }, { name: 'TEST Notes', publisher: 'TEST Co' }],
    notifications: [{ app: 'Google Chrome', site: 'news.test.example', title: 'TEST site alert', when: '6 times today' }, { app: 'TEST Calendar', title: 'TEST reminder' }],
  },
  // About, GPU memory and an app with requirements.
  'TEST-LT-72': {
    about: { processor: 'TEST 8-core', ram: '32.0 GB', systemType: '64-bit operating system, x64-based processor' },
    performance: { cpu: 4, memory: 40, disk: 1, gpu: { name: 'TEST Integrated Graphics', sharedGb: 15.9 } },
    companyPortal: true, installedApps: [],
    catalog: [{ name: 'TEST Render', publisher: 'TEST Co', requirements: ['TEST needs 6 GB of VRAM', 'TEST needs a USB key'], downloadSize: '38 GB' }, { name: 'TEST Plain', publisher: 'TEST Co' }],
  },
  // Outlook with one add-in that stops it.
  'TEST-LT-73': { office: { app: 'outlook', addins: [{ id: 'meet', name: 'TEST Meeting' }, { id: 'sched', name: 'TEST Scheduler', crashes: true }] } },
  // A web page whose certificate differs through a proxy.
  'TEST-LT-74': { proxy: { on: true }, browser: { sites: [{ url: 'portal.test.example', title: 'TEST Portal', text: 'TEST page text', certificate: CERT,
    certificateThroughProxy: { issuedTo: 'portal.test.example', issuedBy: 'TEST Unknown', validFrom: '2026-08-01', validTo: '2027-08-01', valid: false } }] } },
  // Nothing new: a browser with a name, one extension.
  'TEST-LT-75': { browser: { name: 'Google Chrome' }, extensions: [{ name: 'TEST Plain Extension' }] },
};
const PC = (name) => ({ name, user: 'Maya Chen', os: 'Windows 11 Enterprise 24H2', ip: '10.20.10.170', ou: 'OU=Operations,OU=Workstations', trust: 'Healthy', bitlocker: 'Protected', lastSeen: '1 minute ago', health: 'Healthy' });
function addTestData(ctx) {
  ctx.__test = { machines: MACHINES, computers: Object.keys(MACHINES).map(PC) };
  vm.runInContext(`(() => { const t = JSON.parse(JSON.stringify(__test));
    HD_TICKET_TEMPLATES.push(hdTicket({ id:'HD-9971', number:'INC009971', requester:'Maya Chen', department:'Operations', category:'Incident', subcategory:'General', priority:'P4', businessImpact:'', sla:'', createdAt:'2026-08-20T08:00:00Z', description:'TEST screens', symptoms:[], logs:[], systemState:[], plausibleCauses:[], correctPath:[], hiddenRootCause:'', expectedResolution:'', escalationCriteria:[], ownSet:true, console:{ machines:t.machines } }));
    HD_PRACTICE_SETS['test-m06a'] = { title:'Test screens', tickets:['HD-9971'], now:'2026-08-20T09:00:00Z', computers:t.computers };
    HD_PROVE_SHIFTS['test-m06a'] = { ...JSON.parse(JSON.stringify(HD_PROVE_SHIFTS['its-04'])), labKey:'lab-test-m06a-prove', machineTools:true, selectedComputer:'TEST-LT-71',
      computers:t.computers, machines:{ 'TEST-LT-71':t.machines['TEST-LT-71'], 'TEST-LT-75':t.machines['TEST-LT-75'] } }; })()`, ctx);
}
const practice = () => { const tab = sim({ url: 'https://academy.test/sim/?practice=test-m06a&student=stu-1#/helpdesk/tickets' }); tab.open('HD-9971'); return tab; };
const actions = (tab) => tab.json("(hdTicketById('HD-9971').consoleState || { actions:[] }).actions");
const ids = (tab) => actions(tab).map((a) => a.id);
const seen = (tab, name) => tab.json(`hdMachine(${JSON.stringify(name)}).seen || []`);
const machine = (tab, name) => tab.json(`hdMachine(${JSON.stringify(name)})`);
const NEW_SCREENS = ['browser-settings', 'browser-page', 'notifications', 'office-outlook'];
const toolsOn = (tab, name) => { tab.on(name); return tab.view('helpdesk/windows'); };

// Each button shows only on a computer with its key.
function testButtons() {
  const tab = practice();
  const has = (name, screen) => toolsOn(tab, name).includes(`data-hd-tools="${screen}"`);
  assert.ok(has('TEST-LT-71', 'browser-settings') && has('TEST-LT-71', 'notifications'));
  assert.ok(!has('TEST-LT-71', 'browser-page') && !has('TEST-LT-71', 'office-outlook'));
  assert.ok(has('TEST-LT-72', 'settings-about'));
  assert.ok(has('TEST-LT-73', 'office-outlook') && !has('TEST-LT-73', 'office-excel'));
  assert.ok(has('TEST-LT-74', 'browser-page') && !has('TEST-LT-74', 'browser-settings'), 'a page alone turns on no Settings');
  for (const screen of [...NEW_SCREENS, 'settings-about']) assert.ok(!has('TEST-LT-75', screen), `TEST-LT-75 has no ${screen}`);
  tab.on('TEST-LT-75');
  for (const screen of NEW_SCREENS) assert.match(tab.view(`helpdesk/${screen}`), /Not available on this computer/, screen);
  assert.doesNotMatch(tab.view('helpdesk/browser-extensions'), /data-hd-extension-(switch|source)|<th>(On|Source)<\/th>/);
}

function testBrowserSettings() {
  const tab = practice();
  const settings = (page) => { tab.run(`hdWinScreenTab('TEST-LT-71', 'browser-settings', '${page}')`); return tab.view('helpdesk/browser-settings'); };
  tab.on('TEST-LT-71');
  tab.screen('TEST-LT-71', 'browser-settings');
  assert.match(tab.view('helpdesk/browser-settings'), /data-hd-browser-account>test\.borrower@mailbox\.example/);
  assert.ok(seen(tab, 'TEST-LT-71').includes('browser-settings'));

  tab.run("hdBrowserSync('TEST-LT-71', false)");
  assert.match(settings('you'), /data-hd-browser-sync>Off</);
  // Signed out without the box: the data stays and can still be removed.
  tab.form({ 'hd-browser-drop': false }, "hdBrowserSignOut('TEST-LT-71')");
  assert.match(settings('you'), /data-hd-browser-left/);
  tab.run("hdBrowserRemoveData('TEST-LT-71')");
  assert.doesNotMatch(settings('you'), /data-hd-browser-left/);
  assert.match(settings('clear-data'), /data-hd-data="history">None<[\s\S]*data-hd-data="cookies">31 sites</, 'the account’s history goes with its data');
  assert.deepEqual(ids(tab), ['browser-sync-set', 'browser-signed-out', 'browser-account-data-removed']);
  assert.equal(actions(tab)[0].to, 'off');
  // With the box ticked, one press does both.
  const other = practice(); other.on('TEST-LT-71');
  other.form({ 'hd-browser-drop': true }, "hdBrowserSignOut('TEST-LT-71')");
  assert.deepEqual(ids(other), ['browser-signed-out', 'browser-account-data-removed']);

  // Clear browsing data: a short range keeps the older entries; All time empties.
  settings('clear-data');
  const boxes = { 'hd-clear-history': true, 'hd-clear-cookies': false, 'hd-clear-cache': true };
  tab.form({ 'hd-clear-range': 'Last hour', ...boxes }, "hdBrowserClear('TEST-LT-71')");
  assert.match(settings('clear-data'), /data-hd-data="cache">120 MB</);
  tab.form({ 'hd-clear-range': 'All time', ...boxes }, "hdBrowserClear('TEST-LT-71')");
  let page = settings('clear-data');
  assert.match(page, /data-hd-data="cache">None</);
  assert.match(page, /data-hd-data="cookies">31 sites</);
  const cleared = actions(tab).filter((a) => a.id === 'browsing-data-cleared');
  assert.deepEqual(cleared.map((a) => [a.range, a.history, a.cookies, a.cache]), [['Last hour', true, false, true], ['All time', true, false, true]]);
  tab.form({ 'hd-clear-range': 'All time', 'hd-clear-history': false, 'hd-clear-cookies': false, 'hd-clear-cache': false }, "hdBrowserClear('TEST-LT-71')");
  assert.equal(actions(tab).filter((a) => a.id === 'browsing-data-cleared').length, 2, 'nothing ticked clears nothing');
  assert.equal(tab.toasts[tab.toasts.length - 1], 'Tick what to clear first.');

  tab.run("hdBrowserPopups('TEST-LT-71', 'block')");
  assert.match(settings('popups'), /data-hd-popups="block" checked/);
  assert.equal(actions(tab).pop().to, 'block');

  // Removing a site's permission takes its notification out of the list.
  tab.screen('TEST-LT-71', 'notifications');
  let list = tab.view('helpdesk/notifications');
  assert.match(list, /TEST site alert[\s\S]*via Google Chrome · news\.test\.example · 6 times today/);
  assert.match(list, /TEST reminder[\s\S]*via TEST Calendar</);
  settings('site-notifications');
  assert.ok(seen(tab, 'TEST-LT-71').includes('browser-settings:site-notifications'));
  tab.run("hdBrowserRemoveSite('TEST-LT-71', 'news.test.example')");
  list = tab.view('helpdesk/notifications');
  assert.doesNotMatch(list, /TEST site alert/);
  assert.match(list, /TEST reminder/);
  assert.deepEqual(machine(tab, 'TEST-LT-71').browser.siteNotifications.map((s) => s.site), ['games.test.example']);
  assert.ok(tab.json("hdTicketById('HD-9971').troubleshootingHistory").some((h) => h.action === 'On TEST-LT-71: removed the notification permission for news.test.example.'));

  // The extension holds the search engine; it can't be changed until it goes.
  page = settings('search-engine');
  assert.match(page, /data-hd-search-now>TEST Search</);
  assert.match(page, /The TEST Coupons extension set this\./);
  assert.match(page, /id="hd-search-engine" class="select" disabled/);
  tab.form({ 'hd-search-engine': 'Bing' }, "hdBrowserSearch('TEST-LT-71')");
  assert.equal(ids(tab).includes('search-engine-set'), false);
  tab.run("hdWinRemoveExtension('TEST-LT-71', 'TEST Coupons')");
  page = settings('search-engine');
  assert.match(page, /data-hd-search-now>Google</);
  assert.doesNotMatch(page, /data-hd-search-by|class="select" disabled/);
  assert.equal(ids(tab).some((id) => /search-engine/.test(id)), false, 'going back is not an action');
  tab.form({ 'hd-search-engine': 'Bing' }, "hdBrowserSearch('TEST-LT-71')");
  assert.match(settings('search-engine'), /data-hd-search-now>Bing</);
  assert.equal(actions(tab).pop().to, 'Bing');

  assert.match(settings('secure-dns'), /data-hd-secure-dns>On<\/strong><\/p><p class="muted" data-hd-managed>Managed by your organization/);
  tab.run("hdBrowserPasswords('TEST-LT-71', false)");
  assert.match(settings('passwords'), /data-hd-save-passwords>Off</);
  assert.match(settings('about'), /data-hd-browser-update="waiting"/);
  tab.run("hdBrowserRelaunch('TEST-LT-71')");
  assert.match(settings('about'), /data-hd-browser-update="current"/);
  assert.deepEqual(ids(tab).slice(-2), ['password-saving-set', 'browser-relaunched']);
}

// Without the flag, a removed extension leaves the search engine alone.
function testEngineStays() {
  const tab = practice(); tab.on('TEST-LT-71');
  tab.run("hdMachine('TEST-LT-71').browser.searchEngine.goesBackWhenExtensionRemoved = false");
  tab.run("hdWinRemoveExtension('TEST-LT-71', 'TEST Coupons')");
  assert.equal(tab.run("hdBrowserEngine(hdMachine('TEST-LT-71')).current"), 'TEST Search');
  const other = practice(); other.on('TEST-LT-71');
  other.run("hdWinRemoveExtension('TEST-LT-71', 'TEST Notes')");
  assert.equal(other.run("hdBrowserEngine(hdMachine('TEST-LT-71')).current"), 'TEST Search', 'another extension changes nothing');
}

function testExtensionsAndReset() {
  const tab = practice(); tab.on('TEST-LT-71');
  tab.screen('TEST-LT-71', 'browser-extensions');
  let page = tab.view('helpdesk/browser-extensions');
  assert.match(page, /data-hd-extension-source>Not from the Chrome Web Store</);
  assert.match(page, /data-hd-extension-source>Chrome Web Store</, 'every row has a source once one does');
  assert.equal((page.match(/data-hd-extension-switch/g) || []).length, 2);
  tab.run("hdBrowserSwitch('TEST-LT-71', 'TEST Coupons', false)");
  assert.equal(tab.run("hdBrowserEngine(hdMachine('TEST-LT-71')).current"), 'Google', 'off: the usual engine');
  tab.run("hdBrowserSwitch('TEST-LT-71', 'TEST Coupons', true)");
  assert.equal(tab.run("hdBrowserEngine(hdMachine('TEST-LT-71')).current"), 'TEST Search');
  assert.deepEqual(ids(tab), ['extension-disabled', 'extension-enabled']);

  tab.run("hdBrowserReset('TEST-LT-71')");
  const after = machine(tab, 'TEST-LT-71');
  assert.deepEqual(after.browser.siteNotifications, []);
  assert.equal(after.browser.popups, 'block');
  assert.equal(after.extensions.length, 2, 'turned off, not removed');
  assert.ok(after.extensions.every((e) => e.enabled === false));
  assert.equal(tab.run("hdBrowserEngine(hdMachine('TEST-LT-71')).current"), 'Google');
  assert.equal(ids(tab).pop(), 'browser-settings-reset');
  assert.doesNotMatch(tab.view('helpdesk/notifications'), /TEST site alert/);
}

function testAboutGpuPortal() {
  const tab = practice(); tab.on('TEST-LT-72');
  tab.screen('TEST-LT-72', 'settings-about');
  const about = tab.view('helpdesk/settings-about');
  assert.match(about, /data-hd-about-prop="System type">64-bit operating system, x64-based processor</);
  assert.match(about, /data-hd-about-prop="Installed RAM">32\.0 GB</);
  assert.doesNotMatch(about, /Workgroup|Domain|data-hd-join/);
  assert.ok(seen(tab, 'TEST-LT-72').includes('settings-about'));
  tab.screen('TEST-LT-72', 'pc-task-manager');
  tab.run("hdWinTaskTab('TEST-LT-72', 'performance')");
  const perf = tab.view('helpdesk/pc-task-manager');
  assert.match(perf, /<dt>GPU 0<\/dt><dd data-hd-gpu>TEST Integrated Graphics<\/dd><dt>Shared GPU memory<\/dt><dd>15\.9 GB<\/dd>/);
  assert.doesNotMatch(perf, /Dedicated GPU memory/);
  tab.screen('TEST-LT-72', 'company-portal');
  let portal = tab.view('helpdesk/company-portal');
  assert.equal((portal.match(/data-hd-portal-requirements/g) || []).length, 1);
  assert.doesNotMatch(portal, /data-hd-portal-detail/);
  tab.run("hdWinPortalApp('TEST-LT-72', 'TEST Render')");
  portal = tab.view('helpdesk/company-portal');
  assert.match(portal, /data-hd-portal-detail="TEST Render"[\s\S]*TEST needs 6 GB of VRAM[\s\S]*Download size: 38 GB/);
  assert.ok(seen(tab, 'TEST-LT-72').includes('company-portal:TEST Render'));
  tab.run("hdWinPortalInstall('TEST-LT-72', 'TEST Render')");
  assert.equal(ids(tab).pop(), 'app-installed', 'Install is not blocked');
}

function testOutlook() {
  const tab = practice(); tab.on('TEST-LT-73');
  tab.screen('TEST-LT-73', 'office-outlook');
  assert.ok(seen(tab, 'TEST-LT-73').includes('office-outlook'));
  tab.run("hdOfficeOpenFile('TEST-LT-73')");
  assert.match(tab.view('helpdesk/office-outlook'), /data-hd-outlook="stopped">Microsoft Outlook has stopped working/);
  const console = (line) => tab.run(`hdRemoteConsoleOutput(${JSON.stringify(line)}, 'TEST-LT-73')`);
  assert.equal(console('outlook.exe /safe'), 'Microsoft Outlook is starting in safe mode.');
  tab.run("hdOfficeOpenFile('TEST-LT-73')");
  assert.match(tab.view('helpdesk/office-outlook'), /data-hd-outlook="opened">Outlook opened in safe mode\./);
  assert.doesNotMatch(console('excel /safe'), /is starting/, 'no Excel on an Outlook PC');
  tab.run("hdOfficeAddin('TEST-LT-73', 'sched', false)");
  tab.run("hdOfficeSafeMode('TEST-LT-73', false)");
  tab.run("hdOfficeOpenFile('TEST-LT-73')");
  assert.match(tab.view('helpdesk/office-outlook'), /data-hd-outlook="opened">Outlook opened\./);
  assert.deepEqual(ids(tab), ['outlook-open', 'outlook-safe-mode', 'outlook-open', 'addin-disabled', 'outlook-normal-mode', 'outlook-open']);
  assert.match(tab.view('helpdesk/office-excel'), /Not available on this computer/);
}

function testCertificate() {
  const tab = practice(); tab.on('TEST-LT-74');
  tab.screen('TEST-LT-74', 'browser-page');
  tab.run("hdBrowserVisit('TEST-LT-74', 0)");
  const walk = () => ['info', 'connection', 'certificate'].map((step) => { tab.run(`hdBrowserCert('TEST-LT-74', '${step}')`); return tab.view('helpdesk/browser-page'); });
  let [info, connection, certificate] = walk();
  assert.match(info, />Connection is not secure</);
  assert.match(info, /data-hd-not-private/);
  assert.match(connection, />Certificate is not valid</);
  assert.match(certificate, /data-hd-certificate="invalid"[\s\S]*TEST Unknown/);
  tab.run("hdMachine('TEST-LT-74').proxy.on = false");
  [info, connection, certificate] = walk();
  assert.match(info, />Connection is secure</);
  assert.match(connection, />Certificate is valid</);
  assert.match(certificate, /data-hd-certificate="valid"><dt>Issued to<\/dt><dd>portal\.test\.example<\/dd><dt>Issued by<\/dt><dd>TEST Issuing CA</);
  assert.ok(seen(tab, 'TEST-LT-74').includes('certificate:portal.test.example'));
}

// A graded shift: the screens record section evidence sources; a computer
// without the keys gets a plain "Nothing to show", never a crash.
function testProveShift() {
  const tab = sim({ url: 'https://academy.test/sim/?prove=test-m06a&student=stu-1#/helpdesk/tickets' });
  tab.on('TEST-LT-71');
  tab.screen('TEST-LT-71', 'notifications');
  tab.screen('TEST-LT-71', 'browser-settings');
  tab.run("hdWinScreenTab('TEST-LT-71', 'browser-settings', 'site-notifications')");
  tab.run("hdWinScreenTab('TEST-LT-71', 'browser-settings', 'search-engine')");
  tab.run("hdBrowserRemoveSite('TEST-LT-71', 'news.test.example')");
  tab.run("hdBrowserReset('TEST-LT-71')");
  const opened = tab.json('hdState.prove.opened');
  for (const source of ['notifications:TEST-LT-71', 'browser-settings:TEST-LT-71', 'browser-settings:TEST-LT-71:site-notifications', 'browser-settings:TEST-LT-71:search-engine']) assert.ok(opened.includes(source), source);
  const done = tab.json("hdState.prove.events.filter(e => e.type === 'action_taken').map(e => [e.value, e.label, e.computer])");
  assert.deepEqual(done, [['site-notification-removed', 'removed the notification permission for news.test.example', 'TEST-LT-71'], ['browser-settings-reset', 'reset the browser’s settings', 'TEST-LT-71']]);
  // Every button shows on every computer of a machineTools shift.
  assert.match(toolsOn(tab, 'TEST-LT-75'), /data-hd-tools="browser-settings"/);
  assert.match(tab.view('helpdesk/browser-settings'), /Nothing to show on this computer/);
  assert.match(tab.view('helpdesk/notifications'), /Nothing to show on this computer/);
  assert.doesNotMatch(toolsOn(tab, 'TEST-LT-75'), /data-hd-tools="(browser-page|office-outlook|settings-about)"/, 'no computer in the shift has these');
}

/* ---------- Older shifts, pinned from master ----------
 * The screens this part changed (the tool grid, Extensions, Company Portal,
 * Task Manager › Performance, About and Excel) on the older shifts that use
 * them, computed with
 * `node tests/hdesk-m06-screens-a.test.js --print-pins=origin/master` at
 * 1db961d (2026-12-28). */
const PIN_SHIFTS = ['prove:its-07', 'coached:its-07-guided', 'practice:its-07', 'coached:its-03-guided', 'coached:its-04-guided', 'practice:its-04', 'prove:its-12', 'coached:its-12-guided', 'practice:its-12'];
const PIN_ROUTES = ['helpdesk/windows', 'helpdesk/browser-extensions', 'helpdesk/company-portal', 'helpdesk/pc-task-manager', 'helpdesk/settings-about', 'helpdesk/office-excel'];
function pinsOf(name) {
  const [kind, key] = name.split(':');
  const make = () => {
    if (kind === 'prove') return sim({ url: `https://academy.test/sim/?prove=${key}&student=stu-1#/helpdesk/tickets`, withTest: false });
    if (kind === 'practice') return sim({ url: `https://academy.test/sim/?practice=${key}&student=stu-1#/helpdesk/tickets`, withTest: false });
    const tab = sim({ withTest: false }); assert.equal(tab.run(`hdUseTicketSet(${JSON.stringify(key)})`), true, name); return tab;
  };
  const first = make();
  const computers = [...new Set([first.run('hdState.selectedComputer'), ...first.json('Object.keys(hdState.machines || {})'), ...first.json('typeof HD_PROVE === "object" && HD_PROVE ? Object.keys(HD_PROVE.shift.machines || {}) : []')])];
  const shown = [];
  for (const computer of computers) {
    const tab = make();
    tab.on(computer);
    for (const route of PIN_ROUTES) {
      tab.run(`hdState.machineView = { computer:${JSON.stringify(computer)}, tab:'performance' }`);
      shown.push(tab.view(route));
    }
    // Excel's own controls record and look as before.
    tab.run(`hdOfficeOpenFile(${JSON.stringify(computer)}); hdOfficeSafeMode(${JSON.stringify(computer)}, true)`);
    shown.push(tab.view('helpdesk/office-excel'), tab.run('JSON.stringify([hdState.machines || {}, hdState.prove ? hdState.prove.events : null, hdState.practiceLog || []])'));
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
  'prove:its-07': 'cd9dd95c9c136d41',
  'coached:its-07-guided': '9d6af73a78118979',
  'practice:its-07': '3c6d450015021fd5',
  'coached:its-03-guided': '42eb79fa1d703692',
  'coached:its-04-guided': '75b1f769fcdd60cd',
  'practice:its-04': '64563ca91f03f465',
  'prove:its-12': '41c06b54ea1ce515', // re-pinned 2027-01-02: the capstone's workbook now has a sheet
};
function testOldShiftsUnchanged() {
  assert.ok(Object.keys(PINNED).length >= 5);
  for (const [name, pin] of Object.entries(PINNED)) assert.equal(pinsOf(name), pin, `${name} unchanged`);
}

testOldShiftsUnchanged();
testButtons();
testBrowserSettings();
testEngineStays();
testExtensionsAndReset();
testAboutGpuPortal();
testOutlook();
testCertificate();
testProveShift();
console.log('hdesk-m06-screens-a: ok');
