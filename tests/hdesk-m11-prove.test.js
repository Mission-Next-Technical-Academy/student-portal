// Module 11 (key its-09) Prove It: one security ticket on Module 3's one-ticket
// form with a key-finding note, a phone call with the user and a Warm handoff,
// worked in the security screens (Endpoint Security, Entra sign-in logs,
// Exchange admin mailbox audit, the laptop's Event Viewer) and the Service Desk
// PowerShell (ui/helpdesk.js, HD_PROVE_SHIFTS['its-09']), and the course
// page's side of it (portal/it-support-module-09.js: the Prove card and the
// submit message; portal/it-support-shared.js: the cleaner).
//
//   - A fresh shift: one ticket, INC number only, empty fields, the shift
//     clock, no coach, no hints, no practice wording, a 20-minute time box.
//   - Every screen the student can read is recorded as evidence; the alert
//     SEC-402 is in the Prove shift and in no Practice set.
//   - Tier 1 changes no account: Revoke sessions says "Security Operations
//     only" and records a refusal. Mailbox changes from the button and from
//     the typed line are the same recorded action.
//   - Typed lines are command_run events with their time; a ticked step that
//     names a command adds none.
//   - The shift's evidence is never in a Practice set or in a coach step.
//
// Structure only: nothing here says which choice, screen, step or command is
// right. Names are read from the shift data; writing is made up.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ROOT = path.join(__dirname, '..');
const UI = path.join(ROOT, 'ui');
const SOURCES = ['coach-data.js', 'helpdesk-data.js', 'helpdesk.js', 'coach.js', 'helpdesk-coaches.js']
  .map((name) => [name, fs.readFileSync(path.join(UI, name), 'utf8')]);
const LAB = 'lab-its-09-prove-it';
const plain = (value) => JSON.parse(JSON.stringify(value));
const same = (actual, expected, message) => assert.deepEqual(plain(actual), plain(expected), message);
const words = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const j = (value) => JSON.stringify(value);

/* --------------------------------------------------------------- simulator */
const store = (initial) => {
  const map = new Map(initial || []);
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
function element(id) {
  return {
    id, hidden: false, innerHTML: '', className: '', dataset: {}, value: '', textContent: '', disabled: false,
    classList: { add() {}, remove() {}, contains: () => false, toggle() {} },
    addEventListener() {}, querySelector: () => element(''), querySelectorAll: () => [], setAttribute() {}, focus() {},
  };
}
function sim(moduleKey, student, local = store(), session = store()) {
  // 'practice:<set>' opens a practice set instead of a Prove shift.
  const query = moduleKey.startsWith('practice:') ? `practice=${moduleKey.slice(9)}` : `prove=${moduleKey}`;
  const u = new URL(`https://academy.test/sim/?${query}&student=${student}#/helpdesk/tickets`);
  const location = { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash };
  const byId = new Map();
  const loaded = [];
  const toasts = [];
  const body = element('body');
  body.appendChild = (el) => { if (el.id) byId.set(el.id, el); };
  const document = {
    readyState: 'loading', body, activeElement: null,
    addEventListener: (type, fn) => { if (type === 'DOMContentLoaded') loaded.push(fn); },
    getElementById: (id) => byId.get(id) || null, createElement: () => element(''), querySelector: () => null, querySelectorAll: () => [],
  };
  const ctx = {
    console, URL, URLSearchParams, JSON, Math, Date, location, document,
    history: { state: null, replaceState() {} },
    localStorage: local, sessionStorage: session,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    opener: null, closed: false, close() {}, focus() {}, confirm: () => true,
    addEventListener() {}, removeEventListener() {},
    toast: (text) => toasts.push(text), render() {},
    escHtml: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    VIEWS: {}, PORTALS: [], CLOUD_NAV: [], NAV: {}, PORTAL_CONTEXT: {}, CLOUD_HIGHLIGHT: {}, CLOUD_APP_ROUTE: {},
  };
  ctx.window = ctx;
  ctx.navigate = (hash) => { location.hash = hash; };
  vm.createContext(ctx);
  for (const [name, source] of SOURCES) vm.runInContext(source, ctx, { filename: name });
  loaded.forEach((fn) => fn());
  const run = (code) => vm.runInContext(code, ctx);
  return {
    ctx, run, local, byId, toasts,
    view: (route) => run(`VIEWS[${j(route)}]()`),
    prove: () => plain(run('hdState.prove')),
    submitState: () => plain(run('hdProveSubmitState()')),
    coachPanel: () => (byId.get('coach-panel') || { innerHTML: '' }).innerHTML,
    events: (type) => plain(run(`hdState.prove.events.filter((e) => e.type === ${j(type)})`)),
    // The Service Desk PowerShell.
    ps: (command) => {
      byId.set('hd-ps-input', { id: 'hd-ps-input', value: command });
      run('hdRunPowerShell({ preventDefault() {} })');
      return run('hdState.powershell.slice(-1)[0].text');
    },
  };
}
const SHIFT = sim('its-09', 'probe').run("JSON.parse(JSON.stringify(HD_PROVE_SHIFTS['its-09']))");
const SPEC = SHIFT.tickets[0];
const TID = SPEC.id;
const PC = SHIFT.selectedComputer;
const USER = 'u-1003';
const QUESTIONS = SPEC.console.caller.questions;
const CLASSES = sim('its-09', 'probe2').run('HD_PROVE_CLASSES.slice()');
const TEAMS = sim('its-09', 'probe3').run('HD_ASSIGNMENT_GROUPS.slice()');
const ticketView = (tab) => { tab.run('hdState.selectedTicketId = hdState.tickets[0].id'); return tab.view('helpdesk/ticket'); };
const chatCard = (tab) => tab.run('hdConsoleChatCard(hdState.tickets[0])');
const WRITING = { keyFinding: 'Synthetic finding K: two made-up facts linked.', resolutionNote: 'Synthetic note A: Reported / Tried / Result, all made up.', userReply: 'Synthetic note B: a made-up reply.' };
const ask = (tab, id) => tab.run(`hdChatAsk(hdState.tickets[0].id, ${j(id)})`);
const sources = (tab) => tab.events('evidence_opened').map((e) => e.source);
function fill(tab) {
  tab.run('hdProveAssign(hdState.tickets[0].id)');
  tab.ctx.hdProveSetField('ticketClass', CLASSES[0]);
  tab.ctx.hdProveSetField('category', SPEC.categoryOptions[0]);
  tab.ctx.hdProveSetField('impact', '2');
  tab.ctx.hdProveSetField('urgency', '2');
  tab.ctx.hdProveSetField('group', TEAMS[0]);
  tab.ctx.hdProveChoose('diagnosis', SPEC.diagnosisOptions[0]);
  tab.ctx.hdProveChoose('decision', 'Resolve');
  [SPEC.pathPool[0].id, SPEC.pathPool[3].id].forEach((id) => tab.ctx.hdProveToggleStep(id, true));
  Object.entries(WRITING).forEach(([field, text]) => tab.ctx.hdProveText(field, text));
  tab.run('hdProveSetCode(hdState.tickets[0].id, HD_PROVE_RESOLUTION_CODES[0]); hdProveClose(hdState.tickets[0].id)');
}
// Opens every screen the shift has and fills the form, so the package tests
// have events of every kind to keep.
function walk(tab) {
  fill(tab);
  tab.run("navigate('#/helpdesk/endpoint-security'); hdAlertOpen('SEC-402')");
  tab.view('helpdesk/endpoint-security');
  tab.run(`hdEntraOpenUser(${j(USER)}); hdEntraTab('signins')`);
  tab.view('helpdesk/entra-admin');
  tab.run(`hdMailOpenMailbox(${j(USER)})`);
  tab.view('helpdesk/exchange-admin');
  tab.run(`hdSelectComputer(${j(PC)})`);
  tab.ps('Get-ADUser nwilliams -Properties LastLogonDate, LockedOut, Enabled');
  QUESTIONS.forEach((q) => ask(tab, q.id));
  tab.run(`hdProveOpenCard('card', ${j(SPEC.evidence[0].id)})`);
  tab.run('hdProveWarmHandoff()');
}

/* ------------------------------------------------------------------- tests */

function testFreshShift() {
  const session = store([['mnt.coach.state', JSON.stringify({ id: 'hd-m09', step: 2 })]]);
  const tab = sim('its-09', 'stu-fresh', store(), session);
  tab.run("if (typeof coachAfterRender === 'function') coachAfterRender()");
  assert.equal(tab.run('hdState.mode'), 'prove');
  assert.equal(tab.run('hdState.tickets.length'), 1, 'one ticket');
  assert.equal(SHIFT.labKey, LAB);
  assert.equal(SHIFT.rubricVersion, 'hdesk-its-09-prove-v2');
  assert.equal(SHIFT.timeBoxMinutes, 20, 'the coaching time box (decision 1)');
  assert.equal(SPEC.number, 'INC0010545');
  assert.equal(SPEC.contactType, 'Phone');
  same(tab.prove().fields, { ticketClass: '', category: '', impact: '', urgency: '', priority: '', group: '' }, 'every field starts empty');
  assert.equal(tab.run('hdShiftNow().toISOString()'), new Date(SHIFT.now).toISOString(), 'the shift clock');
  assert.equal(tab.run('hdState.selectedComputer'), PC, 'his laptop is selected');
  const html = ticketView(tab);
  assert.match(html, new RegExp(SPEC.number));
  assert.ok(!words(html).includes(TID), 'the ticket never shows the internal id');
  ['Check my work', 'Your note needs', 'Hint', 'hd-coach', 'Show me the command'].forEach((text) => assert.ok(!html.includes(text), `no ${text}`));
  assert.equal(tab.coachPanel(), '', 'no coach panel');
  assert.match(html, /data-hd-prove-writing="keyFinding"/, 'the key-finding box');
  assert.equal(SPEC.warmHandoff, true, 'a Warm handoff is available');
  assert.equal(SPEC.diagnosisOptions.length, 5);
  assert.equal(new Set(SPEC.pathPool.map((step) => step.id)).size, SPEC.pathPool.length, 'step ids are unique');
  assert.equal(SPEC.pathPool.length, 14);
  assert.ok(!tab.run('hdKbArticles().some((a) => a.practiceOnly)'), 'no practice-only article in a Prove It');
  assert.ok(tab.run('hdKbArticles().some((a) => a.id === "KB-0050")'), 'KB-0050 is there to search');
  assert.deepEqual([...tab.toasts], [], 'no toast');
  // The admin centers are on the ticket's cloud card.
  assert.match(html, /data-hd-cloud-open="entra"/);
  assert.match(html, /data-hd-cloud-open="exchange"/);
}

function testChat() {
  same(QUESTIONS.map((q) => q.id), ['v1', 'q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'm1', 'm2'], 'the questions, with neutral ids');
  assert.equal(SPEC.console.caller.limit, undefined, 'no question limit');
  const tab = sim('its-09', 'stu-chat');
  const card = chatCard(tab);
  QUESTIONS.forEach((q) => assert.ok(card.includes(`hdChatAsk('${TID}','${q.id}')`), `${q.id} offered`));
  QUESTIONS.forEach((q) => ask(tab, q.id));
  same(tab.events('caller_question').map((e) => e.value), QUESTIONS.map((q) => q.id), 'each ask is recorded, by id');
  assert.ok(tab.events('caller_question').every((e) => typeof e.at === 'string' && e.at && e.label), 'with its time and text');
}

// The screenshot card waits for m2; opening it is recorded like any screen.
function testScreenshotCard() {
  const card = SPEC.evidence[0];
  const source = `card:${card.id}`;
  const tab = sim('its-09', 'stu-card');
  const listed = () => ticketView(tab).includes(`data-hd-prove-open="${source}"`);
  assert.ok(!listed(), 'not listed on a fresh ticket');
  ask(tab, 'q1');
  tab.run(`hdProveOpenCard('card', ${j(card.id)})`);
  assert.ok(!listed() && !sources(tab).includes(source), 'another question neither lists nor opens it');
  ask(tab, 'm2');
  assert.ok(listed(), 'listed after m2');
  const openButton = `hdProveOpenCard('card','${card.id}')`;
  assert.ok(ticketView(tab).includes(openButton), 'closed, with an Open button');
  tab.run(`hdProveOpenCard('card', ${j(card.id)})`);
  assert.ok(sources(tab).includes(source), 'opening it is recorded');
  const html = ticketView(tab);
  assert.ok(!html.includes(openButton), 'open');
  assert.ok(html.includes(`<p><strong>${tab.run(`hdEsc(${j(card.lines[0])})`)}</strong></p>`), 'the words as text');
  assert.ok(fs.existsSync(path.join(UI, card.image.src)), 'the picture is in the repository');
  assert.ok(html.includes(`<img src="${card.image.src}" alt="${tab.run(`hdEsc(${j(card.image.alt)})`)}"`), 'picture and alt text');
}

// Module 3's graded cards name no question: all listed from the start.
function testOlderCardsAlwaysShow() {
  const tab = sim('its-11', 'probe-old-cards');
  const ids = plain(tab.run('(hdState.tickets[0].evidence || []).map((c) => c.id)'));
  assert.ok(ids.length > 0);
  const html = ticketView(tab);
  ids.forEach((id) => assert.ok(html.includes(`data-hd-prove-open="card:${id}"`), `${id} listed`));
  const gated = plain(tab.run("Object.entries(HD_PROVE_SHIFTS).filter(([, s]) => s.tickets.some((t) => (t.evidence || []).some((c) => c.after))).map(([key]) => key)"));
  same(gated, ['its-09'], 'no other graded shift has a card that waits');
}

function testScreensAreRecorded() {
  const tab = sim('its-09', 'stu-screens');
  walk(tab);
  const seen = sources(tab);
  [`alert:SEC-402`, `entra-signins:${USER}`, `mail-rules:${USER}`, `computer:${PC}`].forEach((source) => assert.ok(seen.includes(source), `${source} recorded`));
  tab.run("hdMailBoxTab('audit')");
  tab.view('helpdesk/exchange-admin');
  assert.ok(sources(tab).includes(`mail-audit:${USER}`), 'the audit log is recorded too');
  // The sign-in log: three prompts and a sign-in from one unfamiliar address.
  tab.run(`hdEntraOpenUser(${j(USER)}); hdEntraTab('signins')`);
  const log = words(tab.view('helpdesk/entra-admin'));
  assert.equal((log.match(/203\.0\.113\.77/g) || []).length, 3, 'three rows from the one address');
  assert.match(log, /MFA approved by user/);
  assert.match(log, /MFA denied\/not answered/);
  // The mailbox audit: the one rule.
  tab.run("hdMailBoxTab('rules')");
  const rules = words(tab.view('helpdesk/exchange-admin'));
  assert.match(rules, /invoice/);
  assert.match(rules, /RSS Feeds/);
  // His laptop's own log: asleep, then resumed. The laptop is listed once.
  const events = words(tab.view('helpdesk/event-viewer'));
  assert.match(events, /entering sleep/);
  assert.match(events, /resumed from sleep/);
  assert.ok(sources(tab).includes(`event-log:${PC}:system`), 'the laptop\'s log is recorded');
  assert.equal(tab.run(`hdComputers().filter((c) => c.name === ${j(PC)}).length`), 1, 'the laptop is in the list once');
  // The alert is in this shift's list.
  tab.run('hdAlertClose()');
  const list = words(tab.view('helpdesk/endpoint-security'));
  assert.match(list, /SEC-402/);
}

function testTypedLine() {
  const tab = sim('its-09', 'stu-typed');
  const line = 'Get-ADUser nwilliams -Properties LastLogonDate, LockedOut, Enabled';
  const out = tab.ps(line);
  assert.match(out, /LockedOut\s*:\s*False/);
  assert.match(out, /Enabled\s*:\s*True/);
  assert.match(out, /LastLogonDate\s*:\s*Yesterday 17:48/);
  assert.match(tab.ps('whoami /groups'), /./);
  same(tab.events('command_run').map((e) => e.command), [line, 'whoami /groups'], 'every typed line is recorded');
  // A ticked step that names a command or a deletion adds no command.
  const ticked = sim('its-09', 'stu-ticked');
  SPEC.pathPool.forEach((step) => ticked.ctx.hdProveToggleStep(step.id, true));
  same(ticked.events('command_run'), [], 'ticking steps adds no command');
  same(ticked.events('action_taken'), [], 'and no action');
}

function testTierOneChangesNothing() {
  const tab = sim('its-09', 'stu-tier1');
  tab.run(`hdEntraOpenUser(${j(USER)})`);
  const html = tab.view('helpdesk/entra-admin');
  assert.match(html, /Security Operations only/);
  tab.run(`hdEntraRevokeSessions(${j(USER)})`);
  const refused = tab.events('action_taken').map((e) => e.value);
  assert.deepEqual(refused, ['entra-revoke-sessions-refused'], 'recorded as a refusal');
  assert.deepEqual([...tab.toasts], ['You don\'t have permission to make this change.'], 'a Prove It only says it did not happen');
  // The account can't be changed from the directory either.
  assert.equal(tab.run('hdAcctActions()') ? 1 : 0, 0);
}

function testDeleteRuleIsRecorded() {
  const screen = sim('its-09', 'stu-delete-screen');
  screen.run(`hdMailOpenMailbox(${j(USER)})`);
  screen.run(`hdMailDeleteRule(${j(USER)}, 'r-nw-1')`);
  assert.ok(screen.events('action_taken').some((e) => e.value === 'mailbox-rule-deleted'), 'the button is an action the key reads');
  const typed = sim('its-09', 'stu-delete-typed');
  typed.ps('Get-InboxRule -Mailbox nwilliams');
  typed.ps('Remove-InboxRule -Mailbox nwilliams -Identity "."');
  assert.ok(typed.events('action_taken').some((e) => e.value === 'mailbox-rule-deleted'), 'the typed line is the same action');
  assert.ok(typed.events('command_run').some((e) => /^Remove-InboxRule/.test(e.command)), 'and the typed line is in the history');
}

function testWarmHandoff() {
  const tab = sim('its-09', 'stu-handoff');
  tab.run('hdProveAssign(hdState.tickets[0].id)');
  tab.ctx.hdProveSetField('group', 'Security Operations (SOC)');
  tab.run('hdProveWarmHandoff()');
  const events = tab.events('warm_handoff');
  assert.equal(events.length, 1);
  assert.equal(events[0].value, 'Security Operations (SOC)');
  assert.match(events[0].label, /^Called Security Operations \(SOC\) at (\w{3} )?\d\d:\d\d$/);
}

function testNothingRehearsesTheCause() {
  // No Practice set or coached set repeats this shift's sign-in rows, alert or
  // mailbox rule.
  const src = SOURCES.find(([name]) => name === 'helpdesk-data.js')[1];
  const start = src.indexOf('BEGIN Module 11 Prove It shift');
  const end = src.indexOf('END Module 11 Prove It shift');
  assert.ok(start > 0 && end > start);
  const outside = src.slice(0, start) + src.slice(end);
  const kinds = [...outside.matchAll(/kind:'mfa-approved'/g)].length;
  assert.equal(kinds, 0, 'no practice sign-in row shows an approved prompt');
  assert.ok(!/action:'Move to RSS Feeds'/.test(outside), 'no practice inbox rule');
  // SEC-402 shows in the Prove shift only.
  const alerts = sim('its-09', 'stu-alerts').run('hdSecurityAlerts().map((a) => a.id)');
  assert.ok(plain(alerts).includes('SEC-402'));
  ['practice:its-09', 'practice:its-09-guided'].forEach((set) => {
    const practice = sim(set, 'stu-practice-alerts');
    assert.ok(!plain(practice.run('hdSecurityAlerts().map((a) => a.id)')).includes('SEC-402'), `${set}: no SEC-402`);
  });
}

function testOlderShiftsUnchanged() {
  ['its-01', 'its-10', 'its-11', 'its-02', 'its-03', 'its-07', 'its-05', 'its-06', 'its-04', 'its-08'].forEach((moduleKey) => {
    const tab = sim(moduleKey, `probe-old-${moduleKey}`);
    assert.equal(tab.run('hdMailCloud() ? 1 : 0'), 0, `${moduleKey}: no mail screens`);
    assert.ok(!plain(tab.run('hdSecurityAlerts().map((a) => a.id)')).includes('SEC-402'), `${moduleKey}: SEC-402 is this module's Prove shift alone`);
  });
}

function testPackage() {
  const tab = sim('its-09', 'stu-package');
  walk(tab);
  same(tab.run('hdProveMissing()').slice(), [], 'the fill is complete');
  assert.equal(tab.submitState().enabled, true);
  const work = plain(tab.run('hdProvePackage()'));
  assert.equal(work.keyFinding, WRITING.keyFinding);
  assert.equal(work.labKey, LAB);
  assert.equal(work.moduleKey, 'its-09');
  assert.ok(work.commands.some((c) => /^Get-ADUser nwilliams/.test(c.command)));
  assert.ok(work.events.some((e) => e.type === 'warm_handoff'));
  return work;
}

/* ------------------------------------------------------------------ portal */
const portal = loadPortal();
const prun = (code) => vm.runInContext(code, portal);
portal.render = () => {};
const clean = (...args) => plain(prun('itsCleanProveWork')(...args));

function testPortalKeepsTheWork(work) {
  const { work: saved, reason } = clean(work, 'its-09', LAB);
  assert.equal(reason, undefined);
  assert.equal(saved.fields.priority, prun('ITS_PROVE_MATRIX')['2']['2'], 'Priority is the course page\'s own, from Impact and Urgency');
  same(saved.commands.map((c) => [c.command, c.at]), work.commands.map((c) => [c.command, c.at]), 'every command with its time');
  same(saved.events.filter((e) => e.type === 'evidence_opened').map((e) => e.source), work.events.filter((e) => e.type === 'evidence_opened').map((e) => e.source), 'every screen opened');
  same(saved.events.filter((e) => e.type === 'warm_handoff').map((e) => e.value), work.events.filter((e) => e.type === 'warm_handoff').map((e) => e.value), 'the handoff');
  assert.ok(QUESTIONS.every((q) => saved.events.some((e) => e.type === 'caller_question' && e.value === q.id)), 'every line said');
  assert.ok(saved.events.some((e) => e.type === 'evidence_opened' && e.source === `card:${SPEC.evidence[0].id}`), 'the card');
  assert.equal(clean({ ...work, keyFinding: '' }, 'its-09', LAB).reason, 'invalid', 'the key finding is required');
  assert.equal(clean({ ...work, labKey: 'lab-its-08-prove-it', rubricVersion: 'hdesk-its-08-prove-v2' }, 'its-09', LAB).reason, 'invalid', 'refused under another lab key');
  return saved;
}

function testRubric() {
  const rubric = plain(prun(`HDESK_PROVE_RUBRICS['${LAB}']`));
  assert.equal(rubric.version, 'hdesk-its-09-prove-v2');
  assert.equal(rubric.moduleKey, 'its-09');
  same(rubric.competencies.map((c) => c.points), [17, 17, 16, 28, 22], 'the approved weights');
  assert.equal(rubric.competencies.reduce((sum, c) => sum + c.points, 0), 100);
  same(rubric.writing, { keyFinding: 600 });
  assert.equal(rubric.matrixFields, true);
  assert.match(rubric.partialCredit, /command history/);
  assert.equal(prun("LABS.find((l) => l.key === 'lab-its-09-security-incidents').phase"), 'practice');
  assert.equal(prun("LABS.find((l) => l.key === 'lab-its-09-practice-tickets').phase"), 'practice');
  assert.notEqual(prun(`LABS.find((l) => l.key === '${LAB}').phase`), 'practice');
}

/* ------------------------------------------------------------ Module 11 page */
let signedIn = null;
portal.currentUser = async () => signedIn;
const SIM = new URL(prun('SIM_ORIGIN')).origin;
const HD = prun(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const page = () => prun(`MODULE_LABS['it-support/' + PROGRAMS.find((p) => p.slug === 'it-support').modules['its-09'].number]`);
const studentOf = (user) => prun('LabRuntime').anonymousStudentId(user);
const hdUser = (name) => ({
  userId: `user-${name}`, email: `${name}@test.invalid`, trackCode: 'HDESK',
  enrollments: [{ programSlug: 'it-support', status: 'active', accessMode: 'full' }],
  remoteModuleProgress: {}, remoteVerifiedModuleProgress: {}, remoteModuleDetail: {},
  latestLabAttemptByKey: {}, openLabRedoFeedbackByLabKey: {}, openLabRedosByModuleKey: {},
});
let db;
function freshDb() {
  db = { attempts: [], failInsert: null };
  portal.supabaseCalls.length = 0;
  portal.supabaseResponder = (call) => {
    if (call.table !== 'lab_attempts') return { data: [], error: null };
    if (call.op === 'select') return { data: db.attempts.filter((r) => r.lab_key === call.filters.lab_key).slice().reverse().slice(0, 1), error: null };
    if (db.failInsert) return { data: null, error: { message: db.failInsert } };
    const latest = db.attempts.filter((r) => r.lab_key === call.payload.lab_key).pop();
    if (latest && (!latest.reviewed_at || !latest.redo_requested)) return { data: null, error: { code: 'P0001', message: 'refused' } };
    db.attempts.push({ id: `row-${db.attempts.length + 1}`, reviewed_at: null, redo_requested: false, superseded_at: null, ...call.payload });
    return { data: null, error: null };
  };
}
const flush = async () => { for (let i = 0; i < 12; i += 1) await new Promise((resolve) => setTimeout(resolve, 0)); };
async function quiet(fn) {
  const original = portal.console.error;
  portal.console.error = () => {};
  try { return await fn(); } finally { portal.console.error = original; }
}
async function send(data) {
  const replies = [];
  page().onMessage({ data: plain(data), origin: SIM, source: { postMessage: (reply, origin) => replies.push({ ...plain(reply), origin }) } });
  await flush();
  return replies;
}

async function testModuleElevenPageSubmit(work) {
  freshDb();
  const user = hdUser('m11prove');
  signedIn = user;
  // The Prove It is its own screen on the shared Help Desk engine (11.10).
  prun("var M11 = HdeskLearn.get('its-09')");
  const html = page().view(user, HD);
  // The Prove It opens once every Practice It lab is submitted (2026-12-26).
  prun('M11.config.steps').filter((s) => s.section === 'practice').forEach((s) => { user.latestLabAttemptByKey[s.labKey] = { completedAt: '2026-12-26T10:00:00Z', reviewedAt: null, redoRequested: false, supersededAt: null }; });
  const proveScreen = () => { prun("M11.screen = 'prove'"); const shown = page().view(user, HD); prun('M11.screen = null'); return shown; };
  const proveHtml = proveScreen();
  const start = proveHtml.indexOf('id="its09-prove-it"');
  const card = proveHtml.slice(start, proveHtml.indexOf('</section>', start));
  assert.doesNotMatch(card, /opens soon/i);
  assert.match(card, /20 minutes/, 'the old card sentence is kept word for word');
  const link = /data-hdl-prove-launch href="([^"]+)"/.exec(card);
  assert.ok(link, 'a launch link');
  assert.ok(link[1].replace(/&amp;/g, '&').includes(`?prove=its-09&student=${studentOf(user)}#/helpdesk/tickets`));
  assert.match(card, /rel="opener"/);
  assert.doesNotMatch(card, /Get-ADUser|whoami/, 'the card names no command');
  const lab1 = html.slice(html.indexOf('id="its09-lab-11-1"'), html.indexOf('</section>', html.indexOf('id="its09-lab-11-1"')));
  assert.match(lab1, /Practice It/);
  assert.doesNotMatch(lab1, /instructor reviews/i);
  const message = { type: prun('ITS_PROVE_SUBMIT'), id: 'its-09', nonce: 'm11prove-1234', student: studentOf(user), work };
  db.failInsert = 'network';
  const failed = await quiet(() => send(message));
  assert.equal(failed.length, 1);
  assert.equal(failed[0].saved, false);
  assert.equal(db.attempts.length, 0, 'nothing saved');
  assert.notEqual(prun('itsLabStatus')(user, LAB), 'waiting', 'not shown as submitted');
  db.failInsert = null;
  const replies = await send(message);
  assert.equal(replies.length, 1);
  assert.equal(replies[0].saved, true);
  assert.equal(replies[0].status, 'waiting');
  const rows = db.attempts.filter((r) => r.lab_key === LAB);
  assert.equal(rows.length, 1, 'one lab_attempts row');
  assert.equal(rows[0].score, null, 'no score from the browser');
  const after = proveScreen();
  const done = after.slice(after.indexOf('id="its09-prove-it"'));
  const doneCard = done.slice(0, done.indexOf('</section>'));
  assert.doesNotMatch(doneCard, /data-hdl-prove-launch/);
  assert.doesNotMatch(doneCard, /\b\d{1,3}\s*\/\s*100\b|score/i, 'no score shown to the student');
}

// A graded shift opens no message on its own: drawing the inspector records the
// headers as seen, so the student has to pick the message.
function testInspectorOpensNothingByItself() {
  const tab = sim('its-12', 'stu-inspector');
  tab.run('hdState.selectedTicketId = hdState.openedTicketId = hdState.tickets[0].id');
  assert.match(tab.view('helpdesk/mail-inspector'), /data-hd-cloud-missing/);
  same(plain(tab.run('hdState.serverSeen || []')).filter((key) => key.startsWith('mail-')), [], 'nothing recorded');
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin/ci-check.sh'), 'utf8'), /^node tests\/hdesk-m11-prove\.test\.js$/m);
}

(async () => {
  let failed = 0;
  let passed = 0;
  const report = (name, error) => {
    if (error) { failed += 1; console.error(`FAIL ${name}\n${error.stack}`); } else { passed += 1; console.log(`ok   ${name}`); }
  };
  for (const test of [testFreshShift, testChat, testScreenshotCard, testOlderCardsAlwaysShow, testScreensAreRecorded, testTypedLine, testTierOneChangesNothing, testDeleteRuleIsRecorded, testWarmHandoff,
    testNothingRehearsesTheCause, testOlderShiftsUnchanged, testRubric, testInspectorOpensNothingByItself, testCiRunsThisFile]) {
    try { test(); report(test.name); } catch (error) { report(test.name, error); }
  }
  let work = null;
  try { work = testPackage(); report('testPackage'); } catch (error) { report('testPackage', error); }
  if (work) {
    try { testPortalKeepsTheWork(work); report('testPortalKeepsTheWork'); } catch (error) { report('testPortalKeepsTheWork', error); }
    try { await testModuleElevenPageSubmit(work); report('testModuleElevenPageSubmit'); } catch (error) { report('testModuleElevenPageSubmit', error); }
  }
  if (failed || !work) { console.error(`hdesk-m11-prove: ${failed} failed, ${passed} passed`); process.exit(1); }
  console.log(`hdesk-m11-prove: all ${passed} passed`);
})();
