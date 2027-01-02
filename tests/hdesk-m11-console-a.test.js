'use strict';
/* Help Desk simulator: Module 11 (key its-09), console A (ui/helpdesk.js
 * "Mail: message inspector, message trace and mailbox audit"): the message
 * inspector (a safe viewer: headers, Authentication-Results with plain-language
 * tooltips, a plain-text body, attachments by name and type, link previews
 * defanged, nothing clickable), the user's Report phishing button (retained
 * banner and a raised alert), the Exchange admin message trace and mailbox
 * audit (Inbox rules with a Delete rule that works and is recorded, and the
 * Audit log), Get-InboxRule and Remove-InboxRule, Get-ADUser
 * -Properties LastLogonDate, nslookup -type=mx, and whoami /groups on a service
 * desk technician's own workstation.
 *
 * Every feature is tried on test-only tickets, mailboxes and sets defined here
 * (HD-98xx, TEST text), never in ui/helpdesk-data.js. No Module 11 content.
 * Every older ticket, set and Prove shift must look and behave as before: the
 * screens and command answers are pinned against master. */
// Some older screens print local clock text; run in UTC so the pins match on every computer and in CI.
process.env.TZ = 'UTC';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UI = path.join(__dirname, '..', 'ui');
const read = (name) => fs.readFileSync(path.join(UI, name), 'utf8');
const sha = (text) => crypto.createHash('sha256').update(String(text)).digest('hex');
const WED = '2026-08-19';
const at = (day, time) => `${day}T${time}:00Z`;
const FIXED = Date.parse('2026-08-19T13:05:00Z');
class FixedDate extends Date {
  constructor(...args) { if (args.length) super(...args); else super(FIXED); }
  static now() { return FIXED; }
}
function seededMath() {
  let seed = 11;
  const math = Object.create(Math);
  math.random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  return math;
}
const store = (initial) => {
  const map = new Map(initial || []);
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
// --print-pins --ref <git ref>: read ui/helpdesk.js from that ref instead of the
// working tree (how the pins below were made, from origin/master).
let helpdeskSource = null;
function sim({ url = 'https://academy.test/sim/#/helpdesk/tickets', withTest = true, local = store() } = {}) {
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
  vm.runInContext(helpdeskSource || read('helpdesk.js'), ctx, { filename: 'helpdesk.js' });
  const run = (code) => vm.runInContext(code, ctx);
  const j = (value) => JSON.stringify(value);
  return {
    ctx, toasts, run,
    open: (id) => { run(`hdSelectTicket(${j(id)})`); return run("VIEWS['helpdesk/ticket']()"); },
    view: (route) => run(`VIEWS[${j(route)}]()`),
    ps: (command) => run(`hdPowerShellOutput(${j(command)})`),
    psOn: (command, computer) => run(`hdPowerShellOutput(${j(command)}, ${j(computer)})`),
    on: (computer) => run(`hdState.selectedComputer = ${j(computer)}`),
    seen: () => [...(run('hdState.serverSeen') || [])],
  };
}
const setSim = (key, local) => sim({ url: `https://academy.test/sim/?practice=${key}&student=stu-1#/helpdesk/tickets`, local });
const proveUrl = (key) => `https://academy.test/sim/?prove=${key}&student=student-m11a#/helpdesk/tickets`;

/* ---------- Master's output, pinned ----------
 * Every older shift (the shared queue, each practice set, each coached set and
 * each Prove shift): each ticket open, the cloud screens, the directory tabs,
 * and the command lines this part touches (the plain forms only). Computed on
 * origin/master with `node tests/hdesk-m11-console-a.test.js --print-pins --ref origin/master`. */
const PIN_COMMANDS = [
  'Get-ADUser nwilliams -Properties LockedOut, Enabled',
  'Get-ADUser nwilliams -Properties *',
  'Get-ADUser npatel -Properties *',
  'nslookup northstar.example',
  'nslookup files.northstar.example',
  'whoami /groups',
  'Get-Help',
  'Get-InboxRule -Mailbox nwilliams',
];
const PIN_VIEWS = ['helpdesk/dashboard', 'helpdesk/entra-admin', 'helpdesk/m365-admin', 'helpdesk/intune', 'helpdesk/active-directory'];
function shiftsOf(plain) {
  const shifts = [{ name: 'shared', make: () => sim({ withTest: false }) }];
  Object.keys(plain.run('HD_PRACTICE_SETS')).forEach((key) => shifts.push({ name: `practice:${key}`, make: () => sim({ url: `https://academy.test/sim/?practice=${key}&student=stu-1#/helpdesk/tickets`, withTest: false }) }));
  Object.keys(plain.run('HD_COACHED_SETS')).forEach((key) => shifts.push({ name: `coached:${key}`, make: () => { const tab = sim({ withTest: false }); assert.equal(tab.run(`hdUseTicketSet(${JSON.stringify(key)})`), true); return tab; } }));
  Object.keys(plain.run('HD_PROVE_SHIFTS')).forEach((key) => shifts.push({ name: `prove:${key}`, make: () => sim({ url: proveUrl(key), withTest: false }) }));
  return shifts;
}
// The Users table OU now wraps at its commas (hdOuCode). The pins are of master's markup, so
// only those tags come out before hashing.
const unwrapOu = (html) => html.replace(/<code class="hd-wraps">(.*?)<\/code>/g, (all, inner) => `<code>${inner.replace(/<\/?span>|<wbr>/g, '')}</code>`);
function pinsOf(make) {
  const first = make();
  const home = first.run('hdState.selectedComputer');
  const tickets = first.run('hdState.tickets.map((t) => t.id)');
  const views = [];
  for (const id of ['', ...tickets]) {
    const tab = make();
    if (id) tab.run(`hdSelectTicket(${JSON.stringify(id)})`);
    views.push(sha(unwrapOu([id ? tab.view('helpdesk/ticket') : '', ...PIN_VIEWS.map((route) => tab.view(route))].join('\n'))));
  }
  const commands = [];
  for (const command of PIN_COMMANDS) {
    const tab = make();
    tab.on(home);
    commands.push(sha(tab.ps(command)));
    commands.push(sha(tab.run('JSON.stringify([hdState.userOverrides, hdState.machines || {}, hdState.serverSeen || []])')));
  }
  return { views: sha(views.join(',')), commands: sha(commands.join(',')) };
}
if (process.argv.includes('--print-pins')) {
  const at = process.argv.indexOf('--ref');
  if (at > -1) helpdeskSource = childProcess.execFileSync('git', ['show', `${process.argv[at + 1]}:ui/helpdesk.js`], { cwd: path.join(__dirname, '..'), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const pins = {};
  for (const shift of shiftsOf(sim({ withTest: false }))) pins[shift.name] = pinsOf(shift.make);
  console.log(JSON.stringify(pins, null, 1));
  process.exit(0);
}
// views re-pinned 2026-12-17 (shared and practice:its-01): HD-2152's pre-set
// priority is now its Impact x Urgency result, P4 (5 business days). Only that
// ticket moved; every other hash is unchanged.
// prove:its-11 re-pinned 2026-12-28: Module 3's graded ticket, version 2 (two
// questions to ask, more steps and the Follow-up).
// prove:its-03 re-pinned 2026-12-28: Module 5's graded ticket, version 2 (its own
// screens, services, tasks, clock and chat).
// prove:its-02 re-pinned 2026-12-28: Module 4's graded ticket, version 2.
// practice:its-09, coached:its-11-guided and coached:its-09-guided re-pinned
// 2026-12-29: only the Warm handoff button's style moved (it now wraps).
// prove:its-07 re-pinned 2026-12-29: Module 6's graded ticket, version 2.
// prove:its-12 commands re-pinned 2027-01-02: the capstone's workbook now has a
// sheet. No command's own output changed.
const PINNED = require('./hdesk-m11-console-a.pins.json');

// Every older shift looks and answers exactly as on master, with every new key absent.
function testOldShiftsUnchanged() {
  const plain = sim({ withTest: false });
  let checked = 0;
  for (const shift of shiftsOf(plain)) {
    const pins = PINNED[shift.name];
    if (!pins) continue; // a shift added after this part: covered by its own module's tests
    assert.deepEqual(pinsOf(shift.make), pins, `${shift.name} unchanged`);
    checked += 1;
  }
  assert.ok(checked >= 15, `pinned shifts checked: ${checked}`);
}

/* ---------- Test-only tickets, mailboxes and sets ---------- */
const base = (spec) => ({
  department: 'Operations', category: 'Incident', subcategory: 'General', priority: 'P4', businessImpact: '', sla: '',
  createdMinutesAgo: 10, symptoms: [], logs: [], systemState: [], plausibleCauses: [], correctPath: [],
  hiddenRootCause: '', expectedResolution: '', escalationCriteria: [], ownSet: true, ...spec,
});
const MESSAGES = {
  'm-phish': {
    from: { name: 'TEST IT Support', address: 'it-support@test-helpdesk.example.net' }, replyTo: { name: 'TEST IT Support', address: 'reply@test-collect.example.org' }, returnPath: 'bounce@test-mailer.example.net',
    to: ['Grace Kim <gkim@northstar.example>', 'Noah Williams <nwilliams@northstar.example>'], date: 'Wed 08:12', subject: 'TEST Verify your mailbox today',
    auth: { spf: 'fail', dkim: 'none', dmarc: 'fail' }, authFrom: 'northstar.example',
    body: 'TEST Your mailbox is full.\nSign in at https://test-verify.example-login.test/mail?id=1 now.\nThanks, TEST IT',
    attachments: [{ name: 'TEST-invoice.html', type: 'text/html' }],
    links: [{ text: 'Sign in to your mailbox', url: 'https://test-verify.example-login.test/mail?id=1' }, { text: 'Help', url: 'http://test-help.example-login.test/' }],
  },
  'm-clean': {
    from: { name: 'TEST Payroll', address: 'payroll@northstar.example' }, to: ['Noah Williams <nwilliams@northstar.example>'], date: 'Wed 09:00', subject: 'TEST Pay dates',
    auth: { spf: 'pass', dkim: 'pass', dmarc: 'pass' }, body: 'TEST Pay dates are attached to the intranet page.', attachments: [], links: [],
  },
};
const CLOUD_MAIL = {
  mail: {
    open: ['m-phish'],
    messages: MESSAGES,
    trace: [
      { message: 'm-phish', sender: 'it-support@test-helpdesk.example.net', subject: 'TEST Verify your mailbox today', recipient: 'Grace Kim', delivered: 'Wed 08:12', status: 'Delivered' },
      { message: 'm-phish', sender: 'it-support@test-helpdesk.example.net', subject: 'TEST Verify your mailbox today', recipient: 'Noah Williams', delivered: 'Wed 08:12', status: 'Delivered' },
      { sender: 'it-support@test-helpdesk.example.net', subject: 'TEST Verify your mailbox today', recipient: 'Mia Chen', delivered: 'Wed 08:13', status: 'Quarantined' },
      { sender: 'it-support@test-helpdesk.example.net', subject: 'TEST Old copy', recipient: 'Mia Chen', delivered: 'Tue 07:00', status: 'Delivered', hoursAgo: 30 },
      { message: 'm-clean', sender: 'payroll@northstar.example', subject: 'TEST Pay dates', recipient: 'Noah Williams', delivered: 'Wed 09:00', status: 'Delivered' },
    ],
    mailboxes: {
      'u-1003': {
        rules: [{ id: 'r-1', name: 'TEST Move invoices', condition: 'subject contains invoice', action: 'move to RSS Subscriptions', created: 'Wed 06:10', client: 'Outlook web', ip: '203.0.113.9' }],
        audit: [{ time: 'Wed 06:10', activity: 'New-InboxRule', client: 'Outlook web', ip: '203.0.113.9' }, { time: 'Wed 06:02', activity: 'MailItemsAccessed', client: 'Outlook', ip: '10.20.40.77' }],
      },
      'u-1006': { rules: [], audit: [{ time: 'Wed 07:58', activity: 'MailboxLogin', client: 'Outlook', ip: '10.20.20.102' }] },
    },
    report: { 'm-phish': { by: 'u-1006', alert: { id: 'SEC-9805', title: 'TEST Reported phishing campaign', severity: 'Medium' } } },
  },
};
const MAIL_TICKET = base({ id: 'HD-9861', number: 'INC0019861', requester: 'Grace Kim', createdAt: at(WED, '13:00'), description: 'TEST reported phish', console: {
  cloud: CLOUD_MAIL, criticalActions: [{ action: 'mailbox-rule-deleted', text: 'TEST deleted evidence' }] } });
// HD-9862: the mail block is on the ticket, not the set (a set with none).
const NO_MAIL = base({ id: 'HD-9862', number: 'INC0019862', requester: 'Maya Chen', createdAt: at(WED, '13:01'), description: 'TEST no mail keys', console: { matrix: {} } });
// HD-9863: Riley's own workstation: Domain Users and the service desk group, no administrators.
const RILEY_PC = { signedInGroups: ['Domain Users', 'GG-ServiceDesk-T1'], localAdministrators: ['NORTHSTAR\\Administrator'] };
const RILEY = base({ id: 'HD-9863', number: 'INC0019863', requester: 'Maya Chen', createdAt: at(WED, '13:02'), description: 'TEST whoami', console: { machines: { 'TEST-WS-RM': RILEY_PC } } });
const CORP_LEASE = (address) => ({ address, mask: '255.255.255.0', gateway: '10.20.10.1', dnsServers: ['10.20.0.10', '10.20.0.11'], dhcpServer: '10.20.0.20', leaseDays: 8 });
const NET_PC = { network: { adapters: [{ name: 'Ethernet', kind: 'Ethernet', description: 'TEST Ethernet Controller', media: 'Connected', speed: '1 Gbps', mac: '3C-52-82-4A-19-09', ip: { dhcp: true, ...CORP_LEASE('10.20.10.160') }, lease: CORP_LEASE('10.20.10.160') }], routes: { corp: [{ name: 'TEST-fw', address: '10.20.255.1' }, { address: '203.0.113.1', ms: 9 }] }, publicDns: {} } };
const NSLOOK = base({ id: 'HD-9864', number: 'INC0019864', requester: 'Maya Chen', createdAt: at(WED, '13:03'), description: 'TEST nslookup', console: { machines: { 'TEST-LT-NS': NET_PC } } });
const PC = (name, user) => ({ name, user, os: 'Windows 11 Enterprise 24H2', ip: '10.20.10.99', ou: 'OU=Operations,OU=Workstations', trust: 'Healthy', bitlocker: 'Protected', lastSeen: '1 minute ago', health: 'Healthy' });
const ACCOUNTS = {
  'u-1003': { accountExpires: 'Never', passwordExpired: false, passwordLastSet: 'Yesterday 16:10', lastBadPassword: 'None', locked: false, lastLogon: 'Wed 07:58' },
  'u-1006': { accountExpires: 'Never', passwordExpired: false, passwordLastSet: '10 days ago', lastBadPassword: 'None', locked: false },
};
const DNS_MX = [{ name: '@', type: 'MX', value: '[10] mail.northstar.example' }, { name: 'mail', type: 'A', value: '10.20.0.60' }];
const TICKETS = [MAIL_TICKET, NO_MAIL, RILEY, NSLOOK];
const SETS = {
  'test-mail': { title: 'Test mail', tickets: ['HD-9861', 'HD-9862', 'HD-9863', 'HD-9864'], now: at(WED, '13:05'), computers: [PC('TEST-WS-RM', 'Riley Morgan'), PC('TEST-LT-NS', 'Maya Chen')], directory: { readOnly: true, accounts: ACCOUNTS, dns: DNS_MX } },
  // The same shift with no MX record in the zone.
  'test-mail-nomx': { title: 'Test mail, no MX', tickets: ['HD-9862', 'HD-9864'], now: at(WED, '13:05'), computers: [PC('TEST-LT-NS', 'Maya Chen')], directory: { readOnly: true, accounts: ACCOUNTS, dns: [{ name: 'mail', type: 'A', value: '10.20.0.60' }] } },
};
function addTestData(ctx) {
  ctx.__test = { tickets: TICKETS, sets: SETS };
  vm.runInContext(`__test.tickets.forEach((t) => HD_TICKET_TEMPLATES.push(hdTicket(JSON.parse(JSON.stringify(t)))));
    Object.assign(HD_PRACTICE_SETS, JSON.parse(JSON.stringify(__test.sets)));`, ctx);
}
const mail = (local) => setSim('test-mail', local);
const json = (tab, code) => JSON.parse(tab.run(`JSON.stringify(${code})`));
const actions = (tab, id) => json(tab, `hdTicketById(${JSON.stringify(id)}).consoleState.actions.map((a) => a.id)`);

// A ticket with the mail block names its message, opens the viewer, and nothing in it is live.
function testInspectorIsASafeViewer() {
  const tab = mail();
  const card = tab.open('HD-9861');
  assert.match(card, /data-hd-cloud-open="exchange"/);
  assert.match(card, /data-hd-cloud-open="mail:m-phish"[^>]*>Open message: TEST Verify your mailbox today/);
  tab.run("hdMailOpen('m-phish')");
  assert.equal(tab.ctx.location.hash, '#/helpdesk/mail-inspector');
  const html = tab.view('helpdesk/mail-inspector');
  assert.match(html, /data-hd-mail-field="from">TEST IT Support &lt;it-support@test-helpdesk\.example\.net&gt;/);
  assert.match(html, /data-hd-mail-field="reply-to">TEST IT Support &lt;reply@test-collect\.example\.org&gt;/);
  assert.match(html, /data-hd-mail-field="return-path">bounce@test-mailer\.example\.net/);
  assert.match(html, /data-hd-mail-field="to">Grace Kim &lt;gkim@northstar\.example&gt;; Noah Williams/);
  assert.match(html, /data-hd-mail-field="date">Wed 08:12/);
  assert.match(html, /data-hd-mail-field="subject">TEST Verify your mailbox today/);
  assert.match(html, /Authentication-Results: northstar\.example; spf=fail; dkim=none; dmarc=fail/);
  // Each result has a plain-language tooltip and a visible note.
  assert.match(html, /data-hd-mail-auth="spf" data-result="fail"><span class="hd-mail-auth-result" title="The sending server is NOT on the sender domain's approved list\./);
  assert.match(html, /data-hd-mail-auth="dkim" data-result="none"><span[^>]*title="The message has no digital signature\./);
  assert.match(html, /data-hd-mail-auth="dmarc" data-result="fail">[\s\S]*policy is not met/);
  // Attachments by name and type; never opened.
  assert.match(html, /data-hd-mail-attachment>TEST-invoice\.html <span class="muted">\(text\/html\) · never opened here/);
  // Nothing is clickable through: no anchor, no href or src, no live address, no form.
  assert.doesNotMatch(html, /<a[\s>]/i);
  assert.doesNotMatch(html, /href=|src=|<form|<iframe|<img|<script/i);
  assert.doesNotMatch(html, /https?:\/\//i, 'every web address is defanged, including the one typed in the body');
  assert.match(html, /hxxps:\/\/test-verify\[\.\]example-login\[\.\]test\/mail\?id=1 now/);
  // The real address shows only on Preview link, defanged.
  assert.doesNotMatch(html, /data-hd-mail-link-real/);
  assert.equal((html.match(/data-hd-mail-preview/g) || []).length, 2);
  tab.run("hdMailPreviewLink('m-phish', 0)");
  tab.run("hdMailPreviewLink('m-phish', 1)");
  const after = tab.view('helpdesk/mail-inspector');
  assert.match(after, /data-hd-mail-link-real>hxxps:\/\/test-verify\[\.\]example-login\[\.\]test\/mail\?id=1</);
  assert.match(after, /data-hd-mail-link-real>hxxp:\/\/test-help\[\.\]example-login\[\.\]test\/</);
  assert.doesNotMatch(after, /<a[\s>]|href=|https?:\/\//i);
  // A hostile body can't inject markup.
  tab.run("hdCloud().mail.messages['m-phish'].body = '<img src=x onerror=alert(1)> <a href=\"http://evil.example\">x</a>'");
  const hostile = tab.run("hdMailSafeText('<img src=x onerror=alert(1)> <a href=\"http://evil.example/p.q\">x</a>')");
  assert.doesNotMatch(hostile, /<img|<a /);
  assert.match(hostile, /hxxp:\/\/evil\[\.\]example\/p\[\.\]q/);
  // Opening each part is recorded.
  const seen = tab.seen();
  for (const key of ['mail-message:m-phish', 'mail-headers:m-phish', 'mail-auth:m-phish', 'mail-body:m-phish', 'mail-attachments:m-phish', 'mail-link:m-phish:0', 'mail-link:m-phish:1']) assert.ok(seen.includes(key), key);
  // A message with no links or attachments.
  tab.run("hdState.cloudView = { mail: 'm-clean' }");
  const clean = tab.view('helpdesk/mail-inspector');
  assert.match(clean, /No links\./);
  assert.match(clean, /data-hd-mail-no-attachments/);
  assert.match(clean, /spf=pass/);
  // The inspector has no delete, move or open-attachment control at all.
  assert.doesNotMatch(html + after + clean, /<button[^>]*>[^<]*(Delete|Open attachment|Download|Move|Open link)/i);
}

// Report phishing is the user's button: a banner, a retained message and an alert.
function testReportPhishing() {
  const tab = mail();
  tab.open('HD-9861');
  tab.run("hdMailOpen('m-phish')");
  let html = tab.view('helpdesk/mail-inspector');
  assert.doesNotMatch(html, /data-hd-mail-reported/);
  assert.match(html, /data-hd-mail-report[^>]*>Ask Grace Kim to use Report phishing/);
  tab.run("hdMailReport('m-phish')");
  html = tab.view('helpdesk/mail-inspector');
  assert.match(html, /data-hd-mail-reported><strong>Reported by user · retained as evidence<\/strong> <span class="muted">Wed 13:05/);
  assert.doesNotMatch(html, /data-hd-mail-report[ >]/, 'the button is gone after the report');
  assert.deepEqual(actions(tab, 'HD-9861'), ['mail-reported', 'mail-alert-raised']);
  const alerts = json(tab, 'hdMailRaisedAlerts()');
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].id, 'SEC-9805');
  assert.equal(alerts[0].ticket, 'HD-9861');
  assert.equal(alerts[0].raisedAt, 'Wed 13:05');
  assert.match(tab.run("hdTicketById('HD-9861').troubleshootingHistory.map((h) => h.action).join('|')"), /Grace Kim used Report phishing on "TEST Verify your mailbox today"; the message is retained as evidence/);
  assert.ok(tab.run("hdState.practiceLog.some((e) => e.type === 'action_taken' && e.action === 'mail-reported')"));
  // Pressing it again changes nothing, and the message is still there.
  tab.run("hdMailReport('m-phish')");
  assert.equal(json(tab, 'hdMailRaisedAlerts()').length, 1);
  assert.deepEqual(actions(tab, 'HD-9861'), ['mail-reported', 'mail-alert-raised']);
  assert.match(tab.view('helpdesk/exchange-admin') + tab.run("(hdState.cloudView = { mailTab: 'trace', traceQuery: 'verify' }, VIEWS['helpdesk/exchange-admin']())"), /TEST Verify your mailbox today/);
  // A message with no report rule has no button.
  tab.run("hdState.cloudView = { mail: 'm-clean' }");
  assert.doesNotMatch(tab.view('helpdesk/mail-inspector'), /data-hd-mail-report/);
  assert.equal(tab.run("hdMailReport('m-clean')"), '');
  // Reported state survives a reload of the saved shift.
  const local = store();
  const first = mail(local); first.open('HD-9861'); first.run("hdMailReport('m-phish')");
  const second = mail(local); second.open('HD-9861');
  second.run("hdState.cloudView = { mail: 'm-phish' }");
  assert.match(second.view('helpdesk/mail-inspector'), /data-hd-mail-reported/);
}

// The message trace: search by sender or subject, 24 hours, rows open the message.
function testMessageTrace() {
  const tab = mail();
  tab.open('HD-9861');
  let html = tab.view('helpdesk/exchange-admin');
  assert.match(html, /Enter a sender or a subject, then search\./);
  assert.ok(!tab.seen().includes('mail-trace'), 'no search yet');
  tab.run("hdState.cloudView = { mailTab: 'trace', traceQuery: 'IT-SUPPORT@test-helpdesk' }");
  html = tab.view('helpdesk/exchange-admin');
  assert.equal((html.match(/data-hd-trace-row/g) || []).length, 3, 'three rows in the last 24 hours; the 30-hour-old copy is left out');
  assert.doesNotMatch(html, /TEST Old copy/);
  assert.match(html, /<td>Grace Kim<\/td><td>Wed 08:12<\/td><td><span class="hd-badge ok">Delivered/);
  assert.match(html, /Quarantined/);
  assert.equal((html.match(/data-hd-trace-open/g) || []).length, 2, 'only rows for a message the shift holds open it');
  tab.run("hdState.cloudView = { mailTab: 'trace', traceQuery: 'pay dates' }");
  html = tab.view('helpdesk/exchange-admin');
  assert.equal((html.match(/data-hd-trace-row/g) || []).length, 1);
  assert.match(html, /payroll@northstar\.example/);
  tab.run("hdState.cloudView = { mailTab: 'trace', traceQuery: 'nothing like this' }");
  assert.match(tab.view('helpdesk/exchange-admin'), /No messages found in the last 24 hours\./);
  const seen = tab.seen();
  for (const key of ['mail-trace', 'mail-trace:m-phish', 'mail-trace:m-clean']) assert.ok(seen.includes(key), key);
  // The search box reads its text.
  tab.ctx.document.getElementById = (id) => (id === 'hd-trace-q' ? { value: 'verify your mailbox' } : null);
  tab.run('hdMailTraceSearch()');
  assert.equal(tab.run('hdCloudView().traceQuery'), 'verify your mailbox');
  // A trace row opens the inspector.
  tab.run("hdMailOpen('m-phish')");
  assert.equal(tab.run('hdCloudView().mail'), 'm-phish');
}

// The mailbox audit: rules, the audit log, and Delete rule works and is recorded.
function testMailboxAudit() {
  const tab = mail();
  tab.open('HD-9861');
  tab.run("hdState.cloudView = { mailTab: 'mailboxes' }");
  let html = tab.view('helpdesk/exchange-admin');
  assert.match(html, /Choose a mailbox\./);
  tab.run("hdMailOpenMailbox('u-1003')");
  html = tab.view('helpdesk/exchange-admin');
  assert.match(html, /data-hd-mail-rules="u-1003"/);
  assert.match(html, /<tr data-hd-inbox-rule="r-1"><td>TEST Move invoices<\/td><td>subject contains invoice<\/td><td>move to RSS Subscriptions<\/td><td>Wed 06:10<\/td><td>Outlook web · 203\.0\.113\.9<\/td>/);
  assert.match(html, /data-hd-rule-delete/);
  assert.ok(tab.seen().includes('mail-rules:u-1003'));
  tab.run("hdMailBoxTab('audit')");
  html = tab.view('helpdesk/exchange-admin');
  assert.match(html, /data-hd-mail-audit="u-1003"/);
  assert.equal((html.match(/data-hd-mail-audit-row/g) || []).length, 2);
  assert.match(html, /New-InboxRule<\/td><td>Outlook web<\/td><td>203\.0\.113\.9/);
  assert.ok(tab.seen().includes('mail-audit:u-1003'));
  // A mailbox with no rules says so.
  tab.run("hdMailOpenMailbox('u-1006'); hdMailBoxTab('rules')");
  assert.match(tab.view('helpdesk/exchange-admin'), /No inbox rules\./);
  // Delete rule: the rule goes, the action is recorded, a critical error is marked, the audit log shows it.
  tab.run("hdMailOpenMailbox('u-1003'); hdMailBoxTab('rules')");
  tab.run("hdMailDeleteRule('u-1003', 'r-1')");
  html = tab.view('helpdesk/exchange-admin');
  assert.match(html, /No inbox rules\./);
  assert.deepEqual(actions(tab, 'HD-9861'), ['mailbox-rule-deleted']);
  assert.match(tab.run("hdTicketById('HD-9861').troubleshootingHistory.map((h) => h.action).join('|')"), /Deleted the inbox rule "TEST Move invoices" in Noah Williams's mailbox/);
  assert.ok(tab.run("hdState.practiceLog.some((e) => e.type === 'action_taken' && e.action === 'mailbox-rule-deleted' && e.rule === 'r-1')"));
  assert.match(tab.run("JSON.stringify(hdTicketById('HD-9861').consoleState.critical || hdTicketById('HD-9861').consoleState.criticalErrors || [])"), /TEST deleted evidence/);
  tab.run("hdMailBoxTab('audit')");
  assert.match(tab.view('helpdesk/exchange-admin'), /Remove-InboxRule &quot;TEST Move invoices&quot; by rmorgan<\/td><td>Exchange admin center/);
  // Deleting it twice, or a rule that isn't there, does nothing.
  tab.run("hdMailDeleteRule('u-1003', 'r-1'); hdMailDeleteRule('u-1003', 'r-404')");
  assert.deepEqual(actions(tab, 'HD-9861'), ['mailbox-rule-deleted']);
  // The deletion survives a reload of the saved shift.
  const local = store();
  const first = mail(local); first.open('HD-9861'); first.run("hdMailDeleteRule('u-1003', 'r-1')");
  const second = mail(local); second.open('HD-9861'); second.run("hdMailOpenMailbox('u-1003')");
  assert.match(second.view('helpdesk/exchange-admin'), /No inbox rules\./);
}

// The typed lines earn the same action as the screen.
function testInboxRuleCommands() {
  const tab = mail(); tab.open('HD-9861');
  const out = tab.ps('Get-InboxRule -Mailbox nwilliams');
  assert.match(out, /Name\s+Enabled Priority Description\nTEST Move invoices\s+True\s+1\s+If subject contains invoice: move to RSS Subscriptions/);
  assert.ok(tab.seen().includes('mail-rules:u-1003'), 'the line earns the screen key');
  assert.equal(tab.ps('Get-InboxRule -Mailbox gkim'), '(No inbox rules.)');
  assert.match(tab.ps('Get-InboxRule -Mailbox nobody'), /couldn't be found/);
  assert.match(tab.ps('Remove-InboxRule -Mailbox nwilliams -Identity nothing'), /couldn't be found/);
  assert.deepEqual(actions(tab, 'HD-9861'), []);
  assert.equal(tab.ps('Remove-InboxRule -Mailbox nwilliams -Identity "TEST Move invoices" -Confirm:$false'), '');
  assert.deepEqual(actions(tab, 'HD-9861'), ['mailbox-rule-deleted'], 'the same action as the screen');
  assert.equal(tab.ps('Get-InboxRule -Mailbox nwilliams'), '(No inbox rules.)');
  tab.run("hdMailOpenMailbox('u-1003'); hdMailBoxTab('audit')");
  assert.match(tab.view('helpdesk/exchange-admin'), /by rmorgan<\/td><td>PowerShell/);
}

// Get-ADUser ... -Properties LastLogonDate: shift-clock text, on the same record.
function testLastLogonDate() {
  const tab = mail(); tab.open('HD-9861');
  const out = tab.ps('Get-ADUser nwilliams -Properties LastLogonDate, LockedOut, Enabled');
  assert.match(out, /Enabled\s+: True\nLastLogonDate\s+: Wed 07:58\nLockedOut\s+: False/);
  assert.ok(tab.seen().includes('ad-user:u-1003'));
  // Without the property, the answer is Module 08's exactly.
  assert.doesNotMatch(tab.ps('Get-ADUser nwilliams -Properties LockedOut, Enabled'), /LastLogonDate/);
  // "*" shows it only for an account whose fixture sets it.
  assert.match(tab.ps('Get-ADUser nwilliams -Properties *'), /LastLogonDate\s+: Wed 07:58/);
  assert.doesNotMatch(tab.ps('Get-ADUser gkim -Properties *'), /LastLogonDate/);
  // Asked for by name on an account with no value: no row, so an older ticket's answer is unchanged.
  assert.doesNotMatch(tab.ps('Get-ADUser gkim -Properties LastLogonDate'), /LastLogonDate/);
  // The help line names it only when a fixture has one.
  assert.match(tab.ps('Get-Help'), /PasswordLastSet, LastLogonDate, Search-ADAccount/);
}

// nslookup -type=mx answers from the zone; every other nslookup answer is as before.
function testNslookupMx() {
  const tab = mail(); tab.open('HD-9864'); tab.on('TEST-LT-NS');
  assert.equal(tab.ps('nslookup -type=mx northstar.example'), 'Server:  dc01.northstar.example\nAddress:  10.20.0.10\n\nnorthstar.example\tMX preference = 10, mail exchanger = mail.northstar.example');
  assert.ok(tab.seen().includes('dns-record:@:MX'), 'earns the DNS screen key');
  assert.equal(tab.ps('nslookup -TYPE=MX northstar.example').split('\n').length, 4);
  assert.match(tab.ps('nslookup northstar.example'), /Name:    northstar\.example\nAddresses:  10\.20\.0\.10/);
  assert.match(tab.ps('nslookup mail.northstar.example'), /Address:  10\.20\.0\.60/);
  // No MX record in the zone.
  const none = setSim('test-mail-nomx'); none.open('HD-9864'); none.on('TEST-LT-NS');
  assert.equal(none.ps('nslookup -type=mx northstar.example'), 'Server:  dc01.northstar.example\nAddress:  10.20.0.10\n\nnorthstar.example\n        (no MX records)');
  assert.ok(none.seen().includes('dns-missing:@:MX'));
  assert.ok(!none.seen().includes('dns-record:@:MX'));
  // A name that isn't the company's has no MX answer here, and records no evidence key.
  assert.match(tab.ps('nslookup -type=mx www.example.com'), /no MX records|Non-existent/);
  assert.ok(!tab.seen().some((key) => key.includes('www')), 'no evidence key for a public name');
}

// whoami /groups on a service desk technician's own workstation.
function testRileysWorkstation() {
  const tab = mail(); tab.open('HD-9863'); tab.on('TEST-WS-RM');
  const out = tab.ps('whoami /groups');
  assert.match(out, /NORTHSTAR\\Domain Users\s+Group/);
  assert.match(out, /NORTHSTAR\\GG-ServiceDesk-T1\s+Group/);
  assert.doesNotMatch(out, /BUILTIN\\Administrators/);
  assert.equal(tab.ps('whoami'), 'northstar\\rmorgan');
}

// Every feature is off when a ticket and set have no mail keys.
function testOffByDefault() {
  const tab = mail();
  const card = tab.open('HD-9862');
  assert.doesNotMatch(card, /data-hd-cloud-open="exchange"|Open message/);
  assert.match(tab.view('helpdesk/exchange-admin'), /data-hd-cloud-missing/);
  assert.match(tab.view('helpdesk/mail-inspector'), /data-hd-cloud-missing/);
  assert.equal(tab.run('hdMailRaisedAlerts().length'), 0);
  assert.equal(tab.run("hdMailReport('m-phish')"), '');
  assert.equal(tab.run("hdMailDeleteRule('u-1003', 'r-1')"), '');
  assert.ok(!tab.run("hdState.cloud && hdState.cloud.mail"), 'no mail state is made');
  // The typed lines fall through to the older answer for any shift without a mail block.
  const plain = setSim('test-mail-nomx'); plain.open('HD-9862');
  const unknown = plain.ps('Get-InboxRule -Mailbox nwilliams');
  assert.doesNotMatch(unknown, /Name\s+Enabled|No inbox rules/);
  assert.doesNotMatch(plain.ps('nslookup northstar.example'), /MX/);
  // A shared-queue ticket in a plain shift.
  const shared = sim({ withTest: false });
  assert.doesNotMatch(shared.view('helpdesk/exchange-admin'), /data-hd-exchange/);
  assert.doesNotMatch(shared.ps('Get-InboxRule -Mailbox nwilliams'), /No inbox rules/);
  // Module 1's ticket view carries no new card.
  assert.doesNotMatch(shared.open('HD-2150'), /data-hd-cloud-card|Exchange admin/);
}

// A Prove shift's mail block: Delete rule and Report are locked after the submission.
function testProveLocked() {
  const tab = sim({ url: proveUrl('its-01'), withTest: false });
  tab.ctx.__mail = CLOUD_MAIL;
  tab.run('HD_PROVE.shift.cloud = JSON.parse(JSON.stringify(__mail))');
  // In a Prove shift the mail block comes from the shift itself, and Report phishing and Delete rule work.
  assert.match(tab.ps('Get-InboxRule -Mailbox nwilliams'), /TEST Move invoices/);
  // The report card is the same plain control on every message: no explanation, no name,
  // so it doesn't point at the one message that has a report rule.
  const proveCard = (id) => { tab.run(`hdState.cloudView = { mail: '${id}' }`); const html = tab.view('helpdesk/mail-inspector'); const m = html.match(/<div class="card" data-hd-mail-report-card>[\s\S]*?<\/div><\/div>/); return m ? m[0] : ''; };
  const reportRule = proveCard('m-phish'); const noRule = proveCard('m-clean');
  assert.ok(reportRule, 'a message with a report rule has the card');
  assert.equal(reportRule, noRule.replace(/m-clean/g, 'm-phish'), 'a message without a rule has the same card');
  assert.match(reportRule, />Ask the User to Use Report Phishing</);
  assert.doesNotMatch(reportRule, /Nobody deletes|Grace Kim|in Outlook/);
  const beforeClean = tab.run('JSON.stringify(hdState.cloud.mail)');
  tab.run("hdMailReport('m-clean')");
  assert.equal(tab.run('JSON.stringify(hdState.cloud.mail)'), beforeClean, 'a message with no rule reports nothing');
  assert.deepEqual(tab.toasts, ['Done.'], 'one neutral reply');
  tab.toasts.length = 0;
  tab.run("hdMailReport('m-phish')");
  assert.deepEqual(tab.toasts, ['Done.'], 'the same one reply for a message with a rule');
  tab.toasts.length = 0;
  // Practice keeps the explanation.
  const practiceTab = mail(); practiceTab.open('HD-9861'); practiceTab.run("hdMailOpen('m-phish')");
  assert.match(practiceTab.view('helpdesk/mail-inspector'), /Nobody deletes it: the report keeps a copy as evidence/);
  tab.run("hdMailReport('m-phish')");
  assert.equal(json(tab, 'hdMailRaisedAlerts().length'), 1);
  assert.ok(tab.run("hdState.cloud.mail.reported['m-phish']"));
  // After the report the control is still there and still the same on both messages.
  assert.equal(proveCard('m-phish'), reportRule, 'the card stays after a report');
  assert.equal(proveCard('m-clean'), noRule);
  // Once the shift is submitted (blocked), neither changes anything.
  tab.run('HD_PROVE.blocked = true');
  assert.equal(tab.run("hdMailDeleteRule('u-1003', 'r-1')"), 'locked');
  assert.equal(tab.ps('Remove-InboxRule -Mailbox nwilliams -Identity r-1'), '');
  assert.match(tab.ps('Get-InboxRule -Mailbox nwilliams'), /TEST Move invoices/, 'the locked remove changed nothing');
  tab.run("hdMailPreviewLink('m-phish', 0)");
  assert.equal(tab.run("!!hdState.cloud.mail.previewed['m-phish:0']"), false, 'Preview link is locked too');
  tab.run("hdState.cloudView = { mailTab: 'mailboxes', mailUser: 'u-1003' }");
  assert.match(tab.view('helpdesk/exchange-admin'), /<button[^>]*disabled[^>]*data-hd-rule-delete/);
  const second = sim({ url: proveUrl('its-01'), withTest: false });
  second.ctx.__mail = CLOUD_MAIL;
  second.run('HD_PROVE.shift.cloud = JSON.parse(JSON.stringify(__mail)); HD_PROVE.blocked = true');
  assert.equal(second.run("hdMailReport('m-phish')"), 'locked');
  assert.equal(second.run('hdMailRaisedAlerts().length'), 0);
}

const tests = [testOldShiftsUnchanged, testInspectorIsASafeViewer, testReportPhishing, testMessageTrace, testMailboxAudit, testInboxRuleCommands, testLastLogonDate, testNslookupMx, testRileysWorkstation, testOffByDefault, testProveLocked];
let failed = 0;
for (const test of tests) {
  try { test(); console.log(`ok - ${test.name}`); } catch (error) { failed += 1; console.error(`not ok - ${test.name}\n${error && error.stack || error}`); }
}
if (failed) { console.error(`${failed} of ${tests.length} failed`); process.exit(1); }
console.log(`hdesk-m11-console-a: ${tests.length} tests passed`);
