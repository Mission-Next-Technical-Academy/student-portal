'use strict';
/* Help Desk simulator: Module 10 (key its-08) A+ screens (added 2026-12-29):
 * Practice Connections (Guided Lab Part C), the Remote Support Alerts list,
 * and three switches a ticket turns on (a managed time setting, an evidence
 * card that waits for a caller question, a picture on a card). Every switch is
 * tried on test-only tickets (HD-99xx, TEST- names) made here. */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UI = path.join(__dirname, '..', 'ui');
const read = (name) => fs.readFileSync(path.join(UI, name), 'utf8');
const sha = (text) => crypto.createHash('sha256').update(String(text)).digest('hex');
const plain = (value) => JSON.parse(JSON.stringify(value));
const FIXED = Date.parse('2026-08-24T09:00:00Z');
class FixedDate extends Date {
  constructor(...args) { if (args.length) super(...args); else super(FIXED); }
  static now() { return FIXED; }
  toLocaleString() { return this.toISOString(); }
  toLocaleDateString() { return this.toISOString().slice(0, 10); }
  toLocaleTimeString() { return this.toISOString().slice(11, 16); }
}
function seededMath() {
  let seed = 9;
  const math = Object.create(Math);
  math.random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  return math;
}
const store = () => {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
function sim({ query = '', local = store(), fixtures = null } = {}) {
  const u = new URL(`https://academy.test/sim/${query}#/helpdesk/tickets`);
  const fields = {};
  const ctx = {
    console, URL, URLSearchParams, JSON, Math: seededMath(), Date: FixedDate,
    location: { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash },
    document: { readyState: 'complete', activeElement: null, getElementById: (id) => (Object.prototype.hasOwnProperty.call(fields, id) ? { value: fields[id] } : null), addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
    localStorage: local, sessionStorage: store(),
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    addEventListener() {}, removeEventListener() {}, confirm: () => true,
    toast: () => {}, render: () => {}, navigate: (hash) => { ctx.location.hash = hash; },
    escHtml: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    VIEWS: {}, PORTALS: [], CLOUD_NAV: [], NAV: {}, PORTAL_CONTEXT: {}, CLOUD_HIGHLIGHT: {}, CLOUD_APP_ROUTE: {},
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('helpdesk-data.js'), ctx, { filename: 'helpdesk-data.js' });
  if (fixtures) fixtures(ctx);
  vm.runInContext(read('helpdesk.js'), ctx, { filename: 'helpdesk.js' });
  const run = (code) => vm.runInContext(code, ctx);
  const j = (value) => JSON.stringify(value);
  return {
    local, run,
    view: (route) => run(`VIEWS[${j(route)}]()`),
    open: (id) => { run(`hdSelectTicket(${j(id)})`); return run("VIEWS['helpdesk/ticket']()"); },
    on: (computer) => run(`hdState.selectedComputer = ${j(computer)}; hdState.machineView = { computer:${j(computer)} }`),
    ps: (command) => run(`hdPowerShellOutput(${j(command)})`),
    type: (command) => { fields['hd-pc-cmd'] = command; run('hdConnType({ preventDefault() {} })'); delete fields['hd-pc-cmd']; },
    fill: (id, value, code) => { fields[id] = value; try { return run(code); } finally { delete fields[id]; } },
  };
}

/* ---------- Lab 10.10, Lab 10.11 and HD-2131 are exactly as on master ---------- */
// Every ticket screen, the Remote Support and Time & language screens, the menu
// and the ticket shells, including the new lines typed there. Computed on
// master at 1db961d with `node tests/hdesk-m10-screens.test.js --print-pins`.
// The practice:its-08 pin was recomputed when 10-A gained Dana’s 4:00 request.
const SHELL = ['hostname', 'whoami', 'dir', 'exit', 'mstsc', 'ssh trainee@TRAIN-LNX01', 'scp trainee@TRAIN-LNX01:/var/log/kiosk.log .', 'Test-WSMan TRAIN-SRV01', 'Enter-PSSession -ComputerName TRAIN-SRV01', 'Exit-PSSession', 'w32tm /query /status'];
const SHIFTS = {
  'coached:its-08-guided': () => { const tab = sim(); assert.equal(tab.run("hdUseTicketSet('its-08-guided')"), true); return tab; },
  'practice:its-08': () => sim({ query: '?practice=its-08&student=stu-1' }),
  'prove:its-08': () => sim({ query: '?prove=its-08&student=stu-1' }),
};
function pinsOf(make) {
  const tab = make();
  const out = [tab.run('JSON.stringify(NAV.helpdesk)'), tab.view('helpdesk/remote-support')];
  for (const id of tab.run('hdState.tickets.map((t) => t.id)')) out.push(tab.open(id), tab.view('helpdesk/remote-support'));
  for (const computer of tab.run('[hdState.selectedComputer, ...Object.keys(hdState.machines || {})]')) {
    tab.on(computer);
    out.push(tab.view('helpdesk/time-language'), ...SHELL.map((command) => tab.ps(command)), tab.view('helpdesk/powershell'));
  }
  return sha(out.map(sha).join(','));
}
const PINNED = {
  'coached:its-08-guided': '52ac422a822f5d03390c57308e69c9db161f3382aa2c4b1de93c0aa2705f644d',
  'practice:its-08': 'a4dd20cfcd4982af5b71fe033c7c796df30c3b8d9e10fa766d85d722421eb2cc',
  'prove:its-08': 'a22901b5a1de130bd0a7d04b889ca52ab84f486c97a97c3a5465b27a05fa8195',
};
if (process.argv.includes('--print-pins')) {
  console.log(JSON.stringify(Object.fromEntries(Object.entries(SHIFTS).map(([name, make]) => [name, pinsOf(make)])), null, 1));
  process.exit(0);
}
function testModuleTenLabsUnchanged() {
  for (const [name, make] of Object.entries(SHIFTS)) assert.equal(pinsOf(make), PINNED[name], `${name} unchanged`);
}

/* ---------- Practice Connections ---------- */
const ROUTE = '#/helpdesk/practice-connections';
const inMenu = (tab) => tab.run(`NAV.helpdesk.some((n) => n.route === '${ROUTE}')`);
const page = (tab) => tab.view('helpdesk/practice-connections');
const done = (tab) => plain(tab.run('(hdState.practiceConn || {}).done || []'));
const got = (tab) => plain(tab.run('hdState.practiceConn.got'));
const through = (n) => Array.from({ length: n }, (_, i) => `C${i + 1}`);
function lab(query = '?parts=2', local) {
  const tab = sim({ query, ...(local ? { local } : {}) });
  if (!local) tab.run("hdUseTicketSet('its-08-guided')");
  return tab;
}
const tool = (tab, id) => tab.run(`hdConnToolOpen('${id}')`);
const risk = (tab, step, pick) => tab.run(`hdConnRisk('${step}', '${pick}')`);
const rdpTo = (tab, host) => tab.fill('hd-pc-rdp-host', host, 'hdConnRdpConnect({ preventDefault() {} })');
const vncTo = (tab, host) => tab.fill('hd-pc-vnc-host', host, 'hdConnVncConnect({ preventDefault() {} })');
const lastLine = (tab, list = 'lines') => tab.run(`hdConnUi().${list}.slice(-1)[0].output`);

function testOffWithoutParts() {
  const tab = lab('');
  assert.match(page(tab), /Practice Connections opens from Part C/);
  assert.equal(inMenu(tab), false);
  tab.type('hostname'); tab.run('hdConnCard()'); tab.run('hdConnFinish()');
  assert.equal(tab.run('hdState.practiceConn === undefined'), true);
  assert.equal(tab.run("hdConnStepDone('C1')"), false);
  // parts=2 on any other set keeps it off too.
  const other = sim({ query: '?parts=2' });
  assert.match(page(other), /opens from Part C/);
  assert.equal(inMenu(other), false);
}

// Part B's ticket with its note, assigned on: the view joins the menu, also
// after a reload (the menu is built while the simulator is still loading).
function testMenuAfterPartB() {
  const tab = lab();
  assert.equal(inMenu(tab), false);
  tab.run("const t = hdTicketById('HD-2110'); t.assignmentGroup = 'Desktop Support'; t.notes = [{ author:'Riley Morgan', text:'Reported: x' }]; hdSave()");
  assert.equal(inMenu(tab), true);
  assert.equal(inMenu(lab('?parts=2', tab.local)), true);
  assert.equal(inMenu(lab('', tab.local)), false, 'without parts=2 the menu has no entry');
}

// C1 to C11 with each coach stop, and a reload in the middle.
function testWalkPartC() {
  let tab = lab();
  let html = page(tab);
  assert.match(html, /These are practice computers\. Nobody works on them, and nothing you do reaches Northstar\./);
  assert.match(html, /data-hd-pc-step="C1"/);
  assert.doesNotMatch(html, /SHA256/, 'the card starts closed');
  tab.type('HOSTNAME');
  assert.equal(lastLine(tab), 'TRAIN-ADMIN01');
  assert.deepEqual(done(tab), [], 'C1 also needs the card');
  tab.run('hdConnCard()');
  assert.match(page(tab), /TRAIN-LNX01<\/td>[\s\S]*SHA256:Kx7…mQ2/);
  assert.deepEqual(done(tab), through(1));

  // C2 and C3: RDP, then the stop for closing the window.
  tab.type('mstsc');
  rdpTo(tab, 'TRAIN-LNX01');
  assert.match(page(tab), /doesn’t answer Remote Desktop/);
  rdpTo(tab, 'train-srv01');
  tab.type('hostname');
  assert.equal(lastLine(tab, 'rdpLines'), 'TRAIN-SRV01');
  assert.deepEqual(done(tab), through(2));
  tab.run('hdConnRdpClose()');
  assert.match(page(tab), /You left, but your session didn’t\. Connect again and sign out\./);
  assert.deepEqual(done(tab), through(2));
  rdpTo(tab, 'TRAIN-SRV01');
  tab.run('hdConnRdpStart()');
  assert.match(page(tab), /data-hd-pc-signout/);
  assert.doesNotMatch(page(tab), /data-hd-pc-question/);
  tab.run('hdConnRdpSignOut()');
  html = page(tab);
  assert.match(html, /Your session has ended\./);
  assert.match(html, /What is this one’s main risk\?/);
  risk(tab, 'C3', 'ssh');
  assert.match(page(tab), /That risk fits SSH/);
  assert.deepEqual(done(tab), through(2));
  risk(tab, 'C3', 'rdp');
  assert.match(page(tab), /C3 done\. Main risk: Open to the internet/);
  assert.deepEqual(done(tab), through(3));

  // C4: yes with the card closed is stopped; opening it lets yes through.
  tool(tab, 'cmd');
  tab.type('ssh trainee@TRAIN-LNX01');
  assert.match(lastLine(tab), /fingerprint is SHA256:Kx7…mQ2\.[\s\S]*\(yes\/no\)\?/);
  tab.type('yes');
  assert.match(page(tab), /You said yes\. To whom\? Compare the code first\./);
  assert.equal(tab.run('hdConnUi().where'), 'ssh-confirm');
  tab.run('hdConnCard()');
  tab.type('yes');
  tab.type('hostname');
  assert.equal(lastLine(tab), 'TRAIN-LNX01');
  tab.type('whoami');
  assert.equal(lastLine(tab), 'trainee');
  risk(tab, 'C4', 'ssh');
  assert.deepEqual(done(tab), through(4));

  // C5: scp inside the session is stopped; dir lists the file only once copied.
  tab.type('scp trainee@TRAIN-LNX01:/var/log/kiosk.log .');
  assert.match(page(tab), /You are still on the kiosk\. Type <code>exit<\/code> first\./);
  tab.type('exit');
  tab.type('dir');
  assert.doesNotMatch(lastLine(tab), /kiosk/);
  assert.deepEqual(done(tab), through(4));
  tab.type('scp trainee@TRAIN-LNX01:/var/log/kiosk.log');
  assert.match(lastLine(tab), /Copy it like this/);
  tab.type('scp trainee@train-lnx01:/var/log/kiosk.log .');
  tab.type('dir');
  assert.match(lastLine(tab), /kiosk\.log/);
  assert.deepEqual(done(tab), through(5));

  // A reload at C6 keeps every finished step and comes back disconnected.
  tab = lab('?parts=2', tab.local);
  assert.match(page(tab), /data-hd-pc-step="C6"/);
  assert.deepEqual(done(tab), through(5));
  assert.equal(inMenu(tab), true);
  assert.equal(tab.run('hdConnUi().lines.length'), 0);

  // C6 and C7: VNC, without and then with the tunnel.
  tool(tab, 'vnc');
  tab.run('hdConnTunnel(true)');
  vncTo(tab, 'TRAIN-LNX01');
  assert.match(page(tab), /First read the warning: untick the tunnel/);
  tab.run('hdConnTunnel(false)');
  vncTo(tab, 'TRAIN-LNX01');
  assert.match(page(tab), /This connection is not encrypted/);
  tab.run('hdConnVncContinue()');
  assert.match(page(tab), /Anyone on the path could read this\. Cancel, and tick the tunnel\./);
  tab.run('hdConnVncCancel()');
  assert.deepEqual(done(tab), through(6));
  tab.run('hdConnTunnel(true)');
  vncTo(tab, 'TRAIN-LNX01');
  assert.match(page(tab), /🔒 SSH tunnel on/);
  tab.run('hdConnVncMove()');
  assert.match(page(tab), /position 2 of 4/);
  risk(tab, 'C7', 'vnc');
  assert.deepEqual(done(tab), through(7));

  // C8: TLS off is stopped and has no sound button.
  tool(tab, 'vmm');
  tab.run('hdConnVmConnect()');
  assert.match(page(tab), /Choose a virtual machine first/);
  tab.run('hdConnVmPick()'); tab.run('hdConnVmConnect()');
  assert.match(page(tab), /It works, and it is readable\. Turn TLS on\./);
  assert.doesNotMatch(page(tab), /data-hd-pc-sound/);
  tab.run('hdConnSound()');
  tab.run('hdConnDisconnect()'); tab.run('hdConnTls(true)'); tab.run('hdConnVmConnect()');
  assert.ok(!got(tab).includes('sound'));
  tab.run('hdConnSound()');
  assert.match(page(tab), /Test sound playing/);
  risk(tab, 'C8', 'spice');
  assert.deepEqual(done(tab), through(8));

  // C9 and C10: WinRM.
  tool(tab, 'cmd');
  tab.type('Test-WSMan TRAIN-SRV01');
  assert.equal(lastLine(tab).split('\n').length, 3);
  assert.match(lastLine(tab), /ProductVendor   : Microsoft Corporation/);
  assert.deepEqual(done(tab), through(9));
  tab.type('enter-pssession train-srv01');
  assert.equal(tab.run('hdConnPrompt(hdConnUi().where)'), '[TRAIN-SRV01]: PS C:\\Users\\trainee\\Documents> ');
  tab.type('hostname');
  assert.equal(lastLine(tab), 'TRAIN-SRV01');
  tool(tab, 'vnc');
  assert.match(page(tab), /Look at the prompt\. You are still on the server\./);
  assert.equal(tab.run('hdConnUi().tool'), 'cmd');
  tab.run('hdConnCommandClose()');
  assert.equal(tab.run('hdConnUi().where'), 'ps');
  tab.type('Exit-PSSession');
  risk(tab, 'C10', 'winrm');
  assert.deepEqual(done(tab), through(10));

  // Found on staging 2026-12-29: the typed line shows keyboard focus, and a
  // line ending in a closing quote still gets its period.
  assert.match(tab.run("hdConnTerminal('t', [], '>')"), /onfocus="this\.style\.outline='2px solid/);
  assert.equal(tab.run("hdConnSentence('the folder I am in”')"), 'the folder I am in”.');
  assert.equal(tab.run("hdConnSentence('“Your session has ended.”')"), '“Your session has ended.”');

  // C11: all five right, then Finish.
  html = page(tab);
  assert.doesNotMatch(html, /data-hd-pc-finish[ >]/);
  assert.doesNotMatch(html, /Main risk/, 'no message hands over one of the pairs');
  const match = (name, pick) => tab.run(`hdConnMatch('${name}', '${pick}')`);
  ['rdp', 'ssh', 'winrm'].forEach((id) => match(id, id));
  match('vnc', 'spice'); match('spice', 'vnc');
  tab.run('hdConnCheck()');
  assert.match(page(tab), /✗ Not this one\. Try again\./);
  tab.run('hdConnFinish()');
  assert.deepEqual(done(tab), through(10));
  assert.equal(tab.run('hdState.labParts === undefined'), true);
  match('vnc', 'vnc'); match('spice', 'spice');
  tab.run('hdConnCheck()');
  assert.equal(page(tab).split('✓ Matched').length - 1, 5);
  tab.run('hdConnFinish()');
  assert.deepEqual(done(tab), through(11));
  assert.deepEqual(plain(tab.run('hdState.labParts')), ['C']);
  html = page(tab);
  assert.match(html, /Part C Finished/);
  assert.match(html, /Remote Desktop Protocol<\/td><td>TCP 3389/);
  assert.match(html, /On tickets, these tools belong to the server and network teams\./);
  assert.match(html, /Where the Coach Stopped You[\s\S]*You said yes\./);
  // Kept after a reload, and nothing typed here reaches the lab's command log.
  tab = lab('?parts=2', tab.local);
  assert.match(page(tab), /Part C Finished/);
  assert.equal(tab.run("(hdState.practiceLog || []).some((e) => e.type === 'command_run')"), false);
  // A swapped-in set drops Part C with the rest of the lab's own keys.
  tab.run("delete hdState.ticketSet; hdState.ticketSet = 'gone'; hdSave()");
  assert.equal(tab.run('hdState.practiceConn === undefined'), true);
}

// The coach sends the finished letter as work.parts, and nothing else about
// Part C.
function testCoachSendsPartC() {
  const tab = lab();
  tab.run('var MODULE_COACHES = []');
  tab.run(fs.readFileSync(path.join(UI, 'helpdesk-coaches.js'), 'utf8'));
  tab.run("hdFinishPart('C')");
  const work = plain(tab.run("MODULE_COACHES.find((c) => c.id === 'hd-m08').collectWork()"));
  assert.deepEqual(work.parts, ['C']);
  assert.doesNotMatch(JSON.stringify(work), /practiceConn|risks|stops/);
}

/* ---------- The switches: off unless a ticket's data turns them on ---------- */
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>';
const ALERTS = [{ time: '10:02 AM', computer: 'TEST-LT-90', text: 'Restarted unexpectedly' }, { time: '10:05 AM', computer: 'TEST-LT-91', text: '<b>Update</b> waiting' }];
const TEST_TICKET = {
  id: 'HD-9901', number: 'INC0099901', requester: 'Maya Chen', department: 'Operations', category: 'Incident', subcategory: 'General', priority: 'P4', businessImpact: '', sla: '',
  createdMinutesAgo: 10, symptoms: [], logs: [], systemState: [], plausibleCauses: [], correctPath: [], hiddenRootCause: '', expectedResolution: '', escalationCriteria: [], ownSet: true,
  console: {
    now: '2026-08-24T09:00:00Z', remoteAlerts: ALERTS,
    caller: { style: 'phone', questions: [{ id: 'turn', text: 'Can you turn your camera?', reply: 'Sure.' }] },
    evidence: [{ id: 'shot', title: 'TEST picture', afterAsk: 'turn', picture: { svg: SVG, alt: 'A TEST "slide", wider at the top' }, rows: [] }],
    machines: { 'TEST-LT-90': { remote: { agent: 'Online' }, timeLanguage: { setAutomatically: true, managed: true, timeZone: 'Eastern' } } },
  },
};
const testSim = () => sim({
  query: '?practice=test-m10&student=stu-1',
  fixtures: (ctx) => {
    ctx.__test = JSON.stringify(TEST_TICKET);
    vm.runInContext(`HD_TICKET_TEMPLATES.push(hdTicket(JSON.parse(__test)));
      HD_PRACTICE_SETS['test-m10'] = { title:'Test', tickets:['HD-9901'], now:'2026-08-24T09:00:00Z', computers:[{ name:'TEST-LT-90', user:'Maya Chen', os:'Windows 11', ip:'10.20.10.190', ou:'OU=Operations', trust:'Healthy', bitlocker:'Protected', lastSeen:'now', health:'Healthy' }] };`, ctx);
  },
});

function testAlertsList() {
  const tab = testSim();
  tab.open('HD-9901');
  let html = tab.view('helpdesk/remote-support');
  assert.match(html, /Remote Support › Alerts/);
  assert.doesNotMatch(html, /Restarted unexpectedly/, 'closed until the student opens it');
  assert.equal(tab.run("hdCommsRule(hdTicketById('HD-9901'), { evidence:'remote-alerts' })"), false);
  tab.run('hdRemoteAlertsToggle()');
  html = tab.view('helpdesk/remote-support');
  assert.match(html, /<td>10:02 AM<\/td><td>TEST-LT-90<\/td><td>Restarted unexpectedly<\/td>/);
  assert.match(html, /&lt;b&gt;Update&lt;\/b&gt;/);
  assert.equal(tab.run("hdCommsRule(hdTicketById('HD-9901'), { evidence:'remote-alerts' })"), true);
}

function testManagedTimeSetting() {
  const tab = testSim();
  tab.open('HD-9901'); tab.on('TEST-LT-90');
  const html = tab.view('helpdesk/time-language');
  assert.match(html, /data-hd-time-auto checked disabled/);
  assert.match(html, /data-hd-time-managed>Your organization manages this setting\./);
  tab.run("hdTimeAutoSet('TEST-LT-90', false)");
  assert.equal(tab.run("hdMachine('TEST-LT-90').timeLanguage.setAutomatically"), true);
}

function testCardAfterQuestionWithPicture() {
  const tab = testSim();
  assert.doesNotMatch(tab.open('HD-9901'), /data-hd-evidence="shot"/);
  tab.run("hdEvidenceOpen('HD-9901', 'shot')");
  assert.doesNotMatch(tab.open('HD-9901'), /data-hd-evidence-picture/);
  tab.run("hdChatAsk('HD-9901', 'turn')");
  assert.match(tab.open('HD-9901'), /data-hd-evidence="shot"/);
  tab.run("hdEvidenceOpen('HD-9901', 'shot')");
  assert.match(tab.open('HD-9901'), /<img data-hd-evidence-picture src="data:image\/svg\+xml,%3Csvg[^"]*" alt="A TEST &quot;slide&quot;, wider at the top"/);
}

// No ticket, set or Prove shift turns a switch on, but for the three tickets
// the switches were built for (HD-2372 to HD-2374, added 2026-12-29). The
// screens themselves are pinned in hdesk-m10-console-a.test.js and above.
function testNoOlderTicketTurnsASwitchOn() {
  const tab = sim();
  const found = [];
  const walk = (value, at) => {
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      // An installed app has its own `managed`; only the time setting's counts.
      if (['remoteAlerts', 'afterAsk', 'picture'].includes(key) || (key === 'managed' && at.endsWith('.timeLanguage'))) found.push(`${at}.${key}`);
      walk(child, `${at}.${key}`);
    }
  };
  walk(plain(tab.run("({ tickets:HD_TICKET_TEMPLATES.filter((t) => !['HD-2372', 'HD-2373', 'HD-2374'].includes(t.id)), practice:HD_PRACTICE_SETS, coached:HD_COACHED_SETS, prove:HD_PROVE_SHIFTS })")), 'data');
  assert.deepEqual(found, []);
}

testModuleTenLabsUnchanged();
testOffWithoutParts();
testMenuAfterPartB();
testWalkPartC();
testCoachSendsPartC();
testAlertsList();
testManagedTimeSetting();
testCardAfterQuestionWithPicture();
testNoOlderTicketTurnsASwitchOn();
console.log('hdesk-m10-screens: ok');
