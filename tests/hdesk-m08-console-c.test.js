'use strict';
/* Help Desk simulator: Module 08 (key its-06), console C (2026-12-28): the
 * phone's Screen Lock, Apps, Battery & Storage, Data Usage, Phone Protection,
 * Backup and quick settings; the Intune device tabs, Locate device and the
 * fourth compliance rule.
 *
 * Every block is tried on test-only tickets and fixtures defined here (HD-98xx,
 * TEST text, NS-PH-98xx). No Module 08 content. A phone or device without a
 * block must look as before. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UI = path.join(__dirname, '..', 'ui');
const read = (name) => fs.readFileSync(path.join(UI, name), 'utf8');
const NOW = '2026-08-19T13:05:00Z';
class FixedDate extends Date {
  constructor(...args) { if (args.length) super(...args); else super(Date.parse(NOW)); }
  static now() { return Date.parse(NOW); }
}
const store = () => {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
function sim({ url = 'https://academy.test/sim/?practice=test-c&student=stu-1#/helpdesk/tickets', local = store(), before = '', data = true } = {}) {
  const u = new URL(url);
  const toasts = [];
  const ctx = {
    console, URL, URLSearchParams, JSON, Math, Date: FixedDate,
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
  if (data) {
    ctx.__test = { ticket: TICKET, sets: SETS };
    vm.runInContext(`HD_TICKET_TEMPLATES.push(hdTicket(JSON.parse(JSON.stringify(__test.ticket))));
      Object.assign(HD_PRACTICE_SETS, JSON.parse(JSON.stringify(__test.sets)));`, ctx);
  }
  if (before) vm.runInContext(before, ctx);
  vm.runInContext(read('helpdesk.js'), ctx, { filename: 'helpdesk.js' });
  const run = (code) => vm.runInContext(code, ctx);
  return {
    ctx, toasts, run,
    open: (id) => { run(`hdSelectTicket(${JSON.stringify(id)})`); return run("VIEWS['helpdesk/ticket']()"); },
    phone: () => run("VIEWS['helpdesk/phone']()"),
    intune: () => run("VIEWS['helpdesk/intune']()"),
    seen: () => JSON.parse(run('JSON.stringify(hdState.serverSeen || [])')),
    actions: () => JSON.parse(run("JSON.stringify((hdTicketById('HD-9891').consoleState || { actions: [] }).actions.map((a) => a.id))")),
  };
}

const PH = 'NS-PH-9891';
const PLAIN = 'NS-PH-9892';
const PHONE = {
  label: 'TEST phone', user: 'u-1013', company: true, os: '17.4', update: { version: '17.6', needsSpaceGb: 5, needsPower: true }, pin: false, encrypted: true,
  unknownApps: true, developerOptions: true, charging: false,
  status: { wifi: true, cellular: '5G', dataUsedGb: 4.5, capGb: 5 },
  bluetooth: { on: true, nearby: [], saved: ['TEST-Headset'] },
  screenLock: { type: 'Swipe', refused: ['Swipe', 'Pattern'] },
  autoUpdate: false,
  apps: [
    { name: 'TEST Miles', version: '4.1', publisher: 'TEST Maker', source: 'Managed store', installed: 'Last month', permissions: ['location'], location: 'Always', running: true, restartsItself: true, update: { version: '4.2', note: 'TEST fixes a fault' } },
    { name: 'TEST Delivery', version: '5.0', openError: 'TEST closes at once.', update: { version: '5.1', needsFreeGb: 10 } },
  ],
  companyPortalApps: [{ name: 'TEST Gate', needsFreeGb: 10 }],
  storage: { totalGb: 128, usedGb: 127, apps: [{ name: 'TEST Cam', gb: 71, clips: { total: 412, uploaded: 412 }, autoRemove: false, clean: { label: 'Remove uploaded clips', after: `phone-app:${PH}:battery:TEST Cam`, afterText: 'TEST check the clips first' } }] },
  battery: { level: 64, health: 93, use: [{ app: 'TEST Miles', percent: 58, background: '11 hours' }] },
  dataUse: [{ app: 'TEST Miles', gb: 3.9, background: true }],
  dataNote: 'TEST pages load slowly.',
  protection: { flagged: [], webFilter: false, testPage: 'webfilter-test.northstar.example' },
  backup: { on: false, wifiOnly: false },
  quickSettings: { airplane: false, rotationLock: true, nfc: true, airplaneRule: { after: `phone-app:${PH}:protection`, afterText: 'TEST read the scan first' } },
  case: { name: 'metal plate', metal: true }, doorPass: true, restart: true,
};
// The same block on the Intune device (enrolled at the start) or on phone.intune
// (enrolled during the shift).
const INTUNE = { lock: true, wipe: true, lockNote: 'TEST Service Desk', wipeNote: 'TEST Security Operations', configuration: { name: 'TEST Profile', rules: [['PIN', '6 digits or more']] }, locate: { place: 'TEST head office' } };
const SETS = {
  'test-c': {
    title: 'Test console C', tickets: ['HD-9891'], now: NOW,
    cloud: {
      intune: { minOs: '17.5', devices: { [PH]: { user: 'u-1013', os: '17.4', ...INTUNE }, 'NS-PH-9893': { user: 'u-1013', os: '14', compliance: 'Not compliant', failingRule: 'Install unknown apps: Allowed', actionsNote: 'TEST ask Security', installedApps: [{ name: 'TEST App', publisher: 'TEST Pub', source: 'Web link', installed: 'Today' }] } } },
      phones: { [PH]: PHONE, [PLAIN]: { label: 'TEST plain', user: 'u-1003', company: true, os: '17.6', status: { wifi: true } } },
    },
  },
};
const TICKET = {
  id: 'HD-9891', number: 'INC0019891', requester: 'Sam Rivera', createdAt: NOW, description: 'TEST console C', department: 'Operations', category: 'Incident',
  subcategory: 'General', priority: 'P4', businessImpact: '', sla: '', symptoms: [], logs: [], systemState: [], plausibleCauses: [], correctPath: [],
  hiddenRootCause: '', expectedResolution: '', escalationCriteria: [], ownSet: true, console: { matrix: {} },
};
const test = (tab, app, detail) => { tab.run(`hdPhoneOpen('${PH}', '${app}'${detail ? `, '${detail}'` : ''})`); return tab.phone(); };
const fresh = (options) => { const tab = sim(options); tab.open('HD-9891'); return tab; };
const NEW_PAGES = ['screen-lock', 'apps', 'battery', 'data', 'protection', 'backup'];
const pages = (html) => [...html.matchAll(/data-hd-phone-open="([^"]+)"/g)].map((m) => m[1]);
const OLD_PAGES = ['wifi', 'bluetooth', 'notifications', 'update', 'company-portal', 'outlook', 'teams', 'onedrive', 'authenticator'];

function testOffWithoutTheBlock() {
  const tab = fresh();
  tab.run(`hdPhoneOpen('${PLAIN}', 'home')`);
  const home = tab.phone();
  assert.deepEqual(pages(home), OLD_PAGES);
  assert.doesNotMatch(home, /data-hd-phone-quick/);
  for (const page of NEW_PAGES) { tab.run(`hdPhoneOpen('${PLAIN}', '${page}')`); assert.match(tab.phone(), /data-hd-phone-app="home"/, `${page} is off`); }
  tab.run(`hdPhonePin('${PLAIN}'); hdPhoneBackup('${PLAIN}', 'on'); hdPhoneScan('${PLAIN}'); hdPhoneQuick('${PLAIN}', 'airplane'); hdPhoneRestart('${PLAIN}'); hdPhoneCaseOff('${PLAIN}'); hdPhoneDoor('${PLAIN}'); hdPhonePlugIn('${PLAIN}'); hdPhoneAutoUpdate('${PLAIN}')`);
  assert.deepEqual(tab.actions(), []);
  tab.run(`hdPhoneOpen('${PH}', 'home')`);
  assert.deepEqual(pages(tab.phone()), [...OLD_PAGES, ...NEW_PAGES]);
}

// The older tickets named by the plan: nine phone pages, no tabs, no quick
// settings, and the fourth rule passing. Module 8's Prove It has its own
// Intune record since its 2027-01-01 update (tests/hdesk-m08-prove.test.js):
// still no Lock, no Wipe and no other tab.
function testOlderTicketsUnchanged() {
  const cases = [['its-06-guided', 'HD-2197'], ['its-06', 'HD-2201'], ['its-09-guided', 'SEC-2226'], ['prove:its-06', '']];
  for (const [key, id] of cases) {
    const prove = key.startsWith('prove:');
    const url = prove ? `https://academy.test/sim/?prove=${key.slice(6)}&student=stu-1#/helpdesk/tickets`
      : key === 'its-06' ? 'https://academy.test/sim/?practice=its-06&student=stu-1#/helpdesk/tickets' : 'https://academy.test/sim/#/helpdesk/tickets';
    const tab = sim({ url, data: false });
    if (!prove && key !== 'its-06') assert.equal(tab.run(`hdUseTicketSet('${key}')`), true);
    tab.open(id || tab.run('hdState.tickets[0].id'));
    const { phones, devices } = JSON.parse(tab.run('JSON.stringify((() => { const c = hdCloud(); return { phones: Object.keys(c.phones), devices: hdIntuneDevices(c).map((d) => d.name) }; })())'));
    for (const name of phones) {
      tab.run(`hdPhoneOpen('${name}', 'home')`);
      const home = tab.phone();
      assert.deepEqual(pages(home), OLD_PAGES, `${key} ${name}: the same pages`);
      assert.doesNotMatch(home, /data-hd-phone-quick|Airplane/, `${key} ${name}: no quick settings`);
    }
    for (const name of devices) {
      tab.run(`hdIntuneOpen('${name}')`);
      const pane = tab.intune();
      if (key === 'prove:its-06') {
        assert.doesNotMatch(pane, /data-hd-button-note|data-hd-intune-(lock|wipe)|data-hd-cloud-tab="(configuration|locate)"/, `${key} ${name}: nothing to press`);
        continue;
      }
      assert.doesNotMatch(pane, /data-hd-cloud-tab|data-hd-button-note|data-hd-actions-note/, `${key} ${name}: no tabs or notes`);
      assert.doesNotMatch(pane, /data-hd-check="Install unknown apps \(Blocked\)">[^<]*<span class="hd-badge bad">/, `${key} ${name}: passes the new rule`);
    }
    if (!prove) assert.ok(phones.length || devices.length, `${key}: something was checked`);
  }
}

function testScreenLock() {
  const tab = fresh();
  assert.match(test(tab, 'screen-lock'), /data-hd-lock-type>Swipe</);
  tab.run(`hdPhoneLockType('${PH}', 'Pattern')`);
  assert.match(tab.phone(), /Pattern: Not allowed by your company/);
  tab.run(`hdPhoneBiometric('${PH}', 'fingerprint')`);
  assert.equal(tab.toasts.pop(), 'Set a PIN first.');
  tab.run(`hdPhonePin('${PH}')`);
  assert.match(tab.phone(), /data-hd-lock-type>Swipe</, 'no PIN without the prompt');
  tab.run(`hdPhoneLockType('${PH}', 'PIN')`);
  assert.match(tab.phone(), /The user types a new PIN/);
  assert.doesNotMatch(tab.phone(), /<input/, 'the student never enters a PIN');
  tab.run(`hdPhonePin('${PH}'); hdPhoneBiometric('${PH}', 'fingerprint'); hdPhoneBiometric('${PH}', 'face')`);
  const screen = tab.phone();
  assert.match(screen, /data-hd-lock-type>PIN<[\s\S]*Fingerprint: 1 added[\s\S]*Face: added/);
  assert.deepEqual(tab.actions(), ['phone-lock-refused', 'phone-lock-pin', 'phone-fingerprint-added', 'phone-face-added']);
  // Compliance is read again only at Check Status.
  tab.run(`hdIntuneOpen('${PH}')`);
  assert.match(tab.intune(), /Device PIN: <span class="hd-badge bad">Fail/);
  tab.run(`hdPhoneCheckStatus('${PH}'); hdIntuneOpen('${PH}')`);
  assert.match(tab.intune(), /Device PIN: <span class="hd-badge ok">Pass[\s\S]*Install unknown apps \(Blocked\): <span class="hd-badge bad">Fail/);
  assert.match(test(tab, 'company-portal'), /Install unknown apps allowed/);
}

function testApps() {
  const tab = fresh();
  let screen = test(tab, 'apps');
  assert.match(screen, /2 updates waiting/);
  assert.match(screen, /Waiting: not enough space/);
  assert.match(screen, /Developer options: <strong>On<[\s\S]*Install unknown apps: <strong>Allowed</);
  screen = test(tab, 'apps', 'TEST Miles');
  assert.match(screen, /data-hd-app-fact="Publisher">TEST Maker<[\s\S]*data-hd-app-fact="Source">Managed store</);
  assert.ok(tab.seen().includes(`phone-app:${PH}:apps:TEST Miles`));
  tab.run(`hdPhoneAppStop('${PH}', 'TEST Miles')`);
  assert.equal(tab.toasts.pop(), 'TEST Miles started again.');
  assert.match(tab.phone(), /data-hd-app-running>Running</);
  tab.run(`hdPhoneAppUpdate('${PH}', 'TEST Miles'); hdPhoneAppLocation('${PH}', 'TEST Miles', 'While using the app'); hdPhoneRestart('${PH}')`);
  screen = tab.phone();
  // Two changes to one app and a restart all survive.
  assert.match(screen, /data-hd-app-fact="Version">4\.2<[\s\S]*data-hd-app-running>Stopped<[\s\S]*data-hd-app-location>While using the app</);
  assert.doesNotMatch(screen, /data-hd-app-waiting/);
  // No room: the other app stays as it was.
  tab.run(`hdPhoneAppUpdate('${PH}', 'TEST Delivery'); hdPhoneAppTry('${PH}', 'TEST Delivery')`);
  assert.match(test(tab, 'apps', 'TEST Delivery'), /data-hd-app-fact="Version">5\.0<[\s\S]*TEST closes at once\./);
  tab.run(`hdPhoneAppInstall('${PH}', 'TEST Gate')`);
  assert.equal(tab.toasts.pop(), 'Install failed: not enough space.');
  assert.match(test(tab, 'update'), /Not enough space/);
  tab.run(`hdPhoneUpdate('${PH}')`);
  assert.equal(tab.toasts.pop(), 'Not enough space.');
  // Clearing the uploaded clips waits for the clips to be opened.
  test(tab, 'battery');
  tab.run(`hdPhoneStorageClean('${PH}', 'TEST Cam')`);
  assert.equal(tab.toasts.pop(), 'TEST check the clips first');
  assert.match(test(tab, 'battery', 'TEST Cam'), /412 clips, 412 uploaded/);
  tab.run(`hdPhoneStorageClean('${PH}', 'TEST Cam'); hdPhoneAutoRemove('${PH}', 'TEST Cam')`);
  assert.match(tab.phone(), /data-hd-clips>0 clips[\s\S]*aria-checked="true"/);
  assert.match(test(tab, 'battery'), /Battery health: 93%[\s\S]*TEST Miles: 58% · 11 hours in the background[\s\S]*Storage: 56 of 128 GB used/);
  tab.run(`hdPhoneAppUpdate('${PH}', 'TEST Delivery'); hdPhoneAppInstall('${PH}', 'TEST Gate'); hdPhoneAppTry('${PH}', 'TEST Delivery'); hdPhoneAutoUpdate('${PH}')`);
  assert.match(test(tab, 'apps', 'TEST Delivery'), /data-hd-app-fact="Version">5\.1<[\s\S]*TEST Delivery opens\./);
  assert.match(test(tab, 'apps'), /0 updates waiting[\s\S]*data-hd-phone-auto-update[^>]*>On<[\s\S]*TEST Gate/);
  assert.match(test(tab, 'company-portal'), /data-hd-portal-app="TEST Gate">TEST Gate <span class="hd-badge ok">Installed/);
  // The OS update still needs the charger.
  test(tab, 'update');
  tab.run(`hdPhoneUpdate('${PH}')`);
  assert.equal(tab.toasts.pop(), 'This update needs Wi-Fi and power.');
  tab.run(`hdPhonePlugIn('${PH}'); hdPhoneUpdate('${PH}')`);
  assert.match(tab.phone(), /data-hd-phone-os>17\.6<[\s\S]*Your phone is up to date\./);
  assert.ok(tab.actions().includes('phone-storage-cleaned:TEST Cam'));
  assert.ok(tab.actions().includes('phone-app-updated:TEST Miles'));
  assert.ok(tab.actions().includes('phone-app-location-while-using:TEST Miles'));
}

function testAirplaneCaseAndRotation() {
  const tab = fresh();
  assert.match(test(tab, 'bluetooth'), /data-hd-bt-device="TEST-Headset">TEST-Headset <span class="hd-badge ok">Connected/);
  test(tab, 'home');
  tab.run(`hdPhoneQuick('${PH}', 'airplane')`);
  assert.equal(tab.toasts.pop(), 'TEST read the scan first');
  test(tab, 'protection');
  tab.run(`hdPhoneQuick('${PH}', 'airplane')`);
  let screen = test(tab, 'home');
  assert.match(screen, /✈ Airplane mode · No Wi-Fi · No service<\/span>/);
  assert.match(screen, /data-hd-phone-quick="nfc"[^>]*>Off</);
  tab.run(`hdPhoneWifi('${PH}'); hdPhoneBtToggle('${PH}'); hdPhoneCheckStatus('${PH}'); hdPhoneQuick('${PH}', 'nfc')`);
  assert.equal(tab.toasts.filter((t) => /Airplane mode is on/.test(t)).length, 4);
  tab.run(`hdPhoneQuick('${PH}', 'airplane')`);
  screen = test(tab, 'home');
  assert.match(screen, /<span>Wi-Fi · 5G · BT<\/span>/, 'the connections come back');
  tab.run(`hdPhoneDoor('${PH}'); hdPhoneRotate('${PH}')`);
  assert.match(tab.phone(), /The door does not open\.[\s\S]*The screen stays upright\./);
  tab.run(`hdPhoneCaseOff('${PH}'); hdPhoneDoor('${PH}'); hdPhoneQuick('${PH}', 'rotationLock')`);
  tab.run(`hdPhoneDoor('${PH}'); hdPhoneRotate('${PH}')`);
  assert.match(tab.phone(), /Case: taken off[\s\S]*The door opens\.[\s\S]*The screen turns\./);
}

function testDataProtectionBackup() {
  const tab = fresh();
  assert.match(test(tab, 'data'), /4\.5 of 5 GB used[\s\S]*TEST pages load slowly\.[\s\S]*TEST Miles: 3\.9 GB · in the background/);
  assert.match(test(tab, 'protection'), /Not scanned yet\./);
  tab.run(`hdPhoneScan('${PH}'); hdPhoneTestPage('${PH}')`);
  assert.match(tab.phone(), /0 threats[\s\S]*The test page loads\./);
  tab.run(`hdPhoneWebFilter('${PH}'); hdPhoneTestPage('${PH}')`);
  assert.match(tab.phone(), /This site is blocked by Northstar/);
  assert.match(test(tab, 'backup'), /Last backup: Never/);
  tab.run(`hdPhoneBackup('${PH}', 'on')`);
  assert.match(tab.phone(), /Last backup: just now/);
  tab.run(`hdPhoneBackup('${PH}', 'wifiOnly')`);
  assert.deepEqual(tab.actions().slice(-2), ['phone-backup-on', 'phone-backup-wifi-only-on']);
  const flagged = fresh({ before: `HD_PRACTICE_SETS['test-c'].cloud.phones['${PH}'].protection.flagged = ['TEST Miles'];` });
  assert.match(test(flagged, 'protection'), /1 app needs attention: TEST Miles/);
}

function testIntuneTabs() {
  const tab = fresh();
  tab.run("hdIntuneOpen('NS-PH-9893')");
  let pane = tab.intune();
  assert.match(pane, /data-hd-cloud-tab="overview"[\s\S]*data-hd-cloud-tab="apps"/);
  assert.doesNotMatch(pane, /data-hd-cloud-tab="configuration"|data-hd-cloud-tab="locate"|data-hd-intune-lock|data-hd-intune-wipe/);
  assert.match(pane, /Install unknown apps \(Blocked\): <span class="hd-badge bad">Fail[\s\S]*data-hd-actions-note>TEST ask Security</);
  tab.run("hdIntuneTab('apps')");
  assert.match(tab.intune(), /data-hd-intune-app="TEST App"><td>TEST App<\/td><td>TEST Pub<\/td><td>Web link<\/td><td>Today</);
  assert.ok(tab.seen().includes('intune-apps:NS-PH-9893'));
  tab.run("hdIntuneTab('locate')");
  assert.ok(!tab.seen().includes('intune-locate:NS-PH-9893'), 'no tab the device does not have');
  // Another device opens on Overview, so its tabs are recorded when opened.
  tab.run(`hdIntuneOpen('${PH}')`);
  pane = tab.intune();
  assert.match(pane, /data-hd-ownership/);
  assert.match(pane, /data-hd-intune-lock[^>]*>Lock<\/button><p class="muted" data-hd-button-note>TEST Service Desk<[\s\S]*data-hd-intune-wipe[\s\S]*TEST Security Operations/);
  tab.run("hdIntuneTab('configuration')");
  assert.match(tab.intune(), /TEST Profile[\s\S]*<dt>PIN<\/dt><dd>6 digits or more</);
  tab.run("hdIntuneTab('locate')");
  assert.match(tab.intune(), /role="img" aria-label="Map: the device is at TEST head office"[\s\S]*Location: <strong>TEST head office</);
  for (const key of ['intune-config', 'intune-locate']) assert.ok(tab.seen().includes(`${key}:${PH}`), key);
  tab.run(`hdIntuneWipe('${PH}')`);
  assert.match(tab.toasts.pop(), /Security Operations only/);
}

// A phone enrolled during the shift gets its tabs from phone.intune.
function testEnrolledDuringTheShift() {
  const tab = fresh({ before: `delete HD_PRACTICE_SETS['test-c'].cloud.intune.devices['${PH}']; HD_PRACTICE_SETS['test-c'].cloud.phones['${PH}'].intune = ${JSON.stringify(INTUNE)};` });
  assert.doesNotMatch(tab.intune(), new RegExp(`data-hd-intune-row="${PH}"`));
  tab.run(`hdPhoneEnrol('${PH}'); hdIntuneOpen('${PH}'); hdIntuneTab('configuration')`);
  assert.match(tab.intune(), /TEST Profile/);
}

function testReload() {
  const local = store();
  const tab = fresh({ local });
  test(tab, 'screen-lock');
  tab.run(`hdPhoneLockType('${PH}', 'PIN'); hdPhonePin('${PH}'); hdPhoneAppUpdate('${PH}', 'TEST Miles'); hdPhoneCaseOff('${PH}')`);
  const again = fresh({ local });
  assert.match(test(again, 'screen-lock'), /data-hd-lock-type>PIN</);
  assert.match(test(again, 'apps', 'TEST Miles'), /data-hd-app-fact="Version">4\.2</);
  assert.match(test(again, 'home'), /Case: taken off/);
}

function testEdges() {
  // Another ticket's saved changes never turn a page on.
  const leak = fresh();
  leak.run(`hdCloudState().phones['${PLAIN}'] = { quickSettings: { airplane: true }, screenLock: { type: 'PIN' }, backup: { on: true }, protection: { scanned: true } }; hdPhoneOpen('${PLAIN}', 'home')`);
  assert.deepEqual(pages(leak.phone()), OLD_PAGES);
  assert.doesNotMatch(leak.phone(), /Airplane|data-hd-phone-quick/);
  // Clips not yet uploaded stay on the phone.
  const part = fresh({ before: `const s = HD_PRACTICE_SETS['test-c'].cloud.phones['${PH}'].storage; s.apps[0].clips.uploaded = 309; delete s.apps[0].clean.after;` });
  part.run(`hdPhoneStorageClean('${PH}', 'TEST Cam')`);
  assert.match(test(part, 'battery', 'TEST Cam'), /<\/strong> 17\.8 GB[\s\S]*103 clips, 0 uploaded/);
  assert.doesNotMatch(part.phone(), /data-hd-phone-clean/);
  assert.match(test(part, 'battery'), /Storage: 73\.8 of 128 GB used/);
  // A first backup runs once Wi-Fi is back.
  const later = fresh();
  later.run(`hdCloudState().phones['${PH}'] = { status: { wifi: false } }; hdPhoneBackup('${PH}', 'wifiOnly'); hdPhoneBackup('${PH}', 'on')`);
  assert.match(test(later, 'backup'), /Last backup: Never/);
  later.run(`hdPhoneWifi('${PH}')`);
  assert.match(later.phone(), /Last backup: just now/);
  // An update that needs power offers the charger even when the fixture says nothing about charging.
  const power = fresh({ before: `const p = HD_PRACTICE_SETS['test-c'].cloud.phones['${PH}']; delete p.charging; delete p.update.needsSpaceGb;` });
  assert.match(test(power, 'update'), /data-hd-phone-plug/);
  power.run(`hdPhonePlugIn('${PH}'); hdPhoneUpdate('${PH}')`);
  assert.match(power.phone(), /data-hd-phone-os>17\.6</);
}

// A graded shift that had these blocks would get neutral words, and nothing
// changes after it is sent.
function testProveWording() {
  const before = `HD_PROVE_SHIFTS['its-05'].cloud = { phones: { 'NS-PH-9894': { user: 'u-1013', company: true, os: '17.6', status: { wifi: true }, screenLock: { type: 'Swipe' }, quickSettings: { airplane: false, airplaneRule: { after: 'x' } } } } };`;
  const tab = sim({ url: 'https://academy.test/sim/?prove=its-05&student=stu-1#/helpdesk/tickets', before, data: false });
  tab.open(tab.run('hdState.tickets[0].id'));
  tab.run("hdPhoneOpen('NS-PH-9894', 'screen-lock'); hdPhoneLockType('NS-PH-9894', 'PIN')");
  assert.match(tab.phone(), /The user enters a PIN/);
  tab.run("hdPhoneQuick('NS-PH-9894', 'airplane')");
  assert.equal(tab.run("hdCloudState().phones['NS-PH-9894'].quickSettings.airplane"), true, 'no Practice rule in a graded shift');
  tab.run("hdProveServer.status = 'waiting'; hdPhonePin('NS-PH-9894'); hdPhoneQuick('NS-PH-9894', 'airplane')");
  assert.equal(tab.run("hdCloudState().phones['NS-PH-9894'].quickSettings.airplane"), true);
  assert.equal(tab.run("hdCloudState().phones['NS-PH-9894'].pin === undefined"), true);
}

const tests = [testOffWithoutTheBlock, testOlderTicketsUnchanged, testScreenLock, testApps, testAirplaneCaseAndRotation, testDataProtectionBackup,
  testIntuneTabs, testEnrolledDuringTheShift, testReload, testEdges, testProveWording];
let failed = 0;
for (const item of tests) {
  try { item(); console.log(`ok - ${item.name}`); } catch (error) { failed += 1; console.error(`not ok - ${item.name}\n${error.stack}`); }
}
if (failed) { console.error(`${failed} of ${tests.length} failed`); process.exit(1); }
console.log(`hdesk-m08-console-c: ${tests.length} passed`);
