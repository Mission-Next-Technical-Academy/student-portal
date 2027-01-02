// Help Desk Module 1's Prove It Submit: the real simulator code and the real
// portal code joined by a stand-in for the browser's messages, over a stand-in
// database that keeps the one-waiting-attempt rule. The database's own rules
// are tested in supabase/tests/hdesk_prove_submit.sql.
//
//   - Submit turns on from completeness alone and never says what is right.
//   - saved: true comes only after the server confirms the row; no score.
//   - On reload the lock comes from the server's attempt, never the browser.
//   - Every failure keeps the work, leaves Submit available and shows no success.
//   - A returned attempt reopens for one resubmission; earlier work and notes stay.
//   - Instructors read the writing and choices as plain text under PROVE IT.
//   - Module 1's page has the launch card, no generic box and no lock.
//
// Structure only: every choice here is arbitrary, and nothing says which is right.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const LAB = 'lab-its-01-prove-it';
const SIM_ORIGIN = 'http://127.0.0.1:8767';
const PORTAL_ORIGIN = 'http://127.0.0.1:8768';
const UI = path.join(__dirname, '..', 'ui');
const SOURCES = ['coach-data.js', 'helpdesk-data.js', 'helpdesk.js', 'coach.js', 'helpdesk-coaches.js']
  .map((name) => [name, fs.readFileSync(path.join(UI, name), 'utf8')]);

/* ------------------------------------------------------------------ portal */
const portal = loadPortal();
const prun = (code) => vm.runInContext(code, portal);
portal.render = () => {};
let signedIn = null;
portal.currentUser = async () => signedIn;
const studentOf = (user) => prun('LabRuntime').anonymousStudentId(user);
const HD = prun(`PROGRAMS.find((p) => p.slug === 'it-support')`);
// moduleLab(n) is the page for module key its-NN (Help Desk display numbers
// differ from key order: its-10 is Module 2), so look up the key's number.
const moduleLab = (n) => prun(`MODULE_LABS['it-support/' + PROGRAMS.find((p) => p.slug === 'it-support').modules['its-${String(n).padStart(2, '0')}'].number]`);

const hdUser = (extra = {}) => ({
  userId: 'user-hdesk', email: 'hdesk@test.invalid', trackCode: 'HDESK',
  enrollments: [{ programSlug: 'it-support', status: 'active', accessMode: 'full' }],
  remoteModuleProgress: {}, remoteVerifiedModuleProgress: {}, remoteModuleDetail: {},
  latestLabAttemptByKey: {}, openLabRedoFeedbackByLabKey: {}, openLabRedosByModuleKey: {}, ...extra,
});

// The stand-in database: lab_attempts newest first by insertion, with the
// one-waiting rule. `failInsert` / `holdInsert` / `failRead` script a failure.
let db;
function freshDb() {
  db = { attempts: [], feedback: [], failInsert: null, failRead: false, holdInsert: null, landThenFail: false };
  portal.supabaseCalls.length = 0;
  portal.supabaseResponder = (call) => {
    if (call.table === 'lab_attempt_feedback') return { data: db.feedback.filter((row) => row.lab_attempt_id === call.filters.lab_attempt_id), error: null };
    if (call.table !== 'lab_attempts') return { data: [], error: null };
    if (call.op === 'select') {
      if (db.failRead) return { data: null, error: { message: 'network' } };
      return { data: db.attempts.filter((row) => row.lab_key === call.filters.lab_key).slice().reverse().slice(0, call.columns === 'id, superseded_at' ? Infinity : 1), error: null };
    }
    const insert = () => {
      if (db.failInsert) return { data: null, error: typeof db.failInsert === 'string' ? { message: db.failInsert } : db.failInsert };
      const latest = db.attempts.filter((row) => row.lab_key === call.payload.lab_key).pop();
      if (latest && (!latest.reviewed_at || !latest.redo_requested)) return { data: null, error: { code: 'P0001', message: 'refused' } };
      db.attempts.push({ id: `row-${db.attempts.length + 1}`, reviewed_at: null, redo_requested: false, superseded_at: null, ...call.payload });
      return { data: null, error: db.landThenFail ? { message: 'reply lost' } : null };
    };
    return db.holdInsert ? db.holdInsert.then(insert) : insert();
  };
}
const flush = async () => { for (let i = 0; i < 12; i += 1) await new Promise((resolve) => setTimeout(resolve, 0)); };

/* --------------------------------------------------------------- simulator */
const store = (initial) => {
  const map = new Map(initial || []);
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
function element(id) {
  return { id, hidden: false, innerHTML: '', className: '', dataset: {}, value: '', classList: { add() {}, remove() {}, contains: () => false, toggle() {} },
    addEventListener() {}, querySelector: () => element(''), querySelectorAll: () => [], setAttribute() {}, focus() {} };
}

// A tab that the portal opened: its opener delivers messages to the Module 1
// handler, and replies come back from that opener and the portal's origin.
function bridge() {
  const link = { closed: false, tab: null, sent: [], focus() {},
    postMessage(data, origin) {
      link.sent.push({ data: JSON.parse(JSON.stringify(data)), origin });
      const source = { postMessage: (reply, target) => { assert.equal(target, SIM_ORIGIN); link.tab.deliver({ data: JSON.parse(JSON.stringify(reply)), source: link, origin: PORTAL_ORIGIN }); } };
      moduleLab(1).onMessage({ data: JSON.parse(JSON.stringify(data)), origin: SIM_ORIGIN, source });
    } };
  return link;
}

function sim({ student, opener = null, local = store(), onAppend = null, hash = '#/helpdesk/ticket' }) {
  const u = new URL(`${SIM_ORIGIN}/?prove=its-01&student=${student}${hash}`);
  const location = { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash };
  const byId = new Map();
  const listeners = new Set();
  const hashListeners = [];
  const timers = new Map();
  let nextTimer = 1;
  const body = element('body');
  body.appendChild = (el) => { if (el.id) byId.set(el.id, el); if (onAppend) onAppend(el); };
  const ctx = {
    console, URL, URLSearchParams, JSON, Math, Date, location,
    document: { readyState: 'loading', body, addEventListener() {}, getElementById: (id) => byId.get(id) || null, createElement: () => element(''), querySelector: () => null, querySelectorAll: () => [] },
    history: { state: null, replaceState() {} },
    localStorage: local, sessionStorage: store(),
    setTimeout: (fn) => { timers.set(nextTimer, fn); nextTimer += 1; return nextTimer - 1; }, clearTimeout: (id) => timers.delete(id),
    setInterval: () => 0, clearInterval() {},
    opener, closed: false, close() {}, focus() {}, confirm: () => true,
    addEventListener: (type, fn) => { if (type === 'message') listeners.add(fn); if (type === 'hashchange') hashListeners.push(fn); },
    removeEventListener: (type, fn) => { if (type === 'message') listeners.delete(fn); },
    toast() {}, render: () => {},
    escHtml: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    VIEWS: new Proxy({}, { get: (views, route) => views[route] || (() => '') }),
    PORTALS: [], CLOUD_NAV: [], NAV: {}, PORTAL_CONTEXT: {}, CLOUD_HIGHLIGHT: {}, CLOUD_APP_ROUTE: {},
  };
  ctx.window = ctx;
  ctx.navigate = () => {};
  const tab = {
    ctx, local, opener, byId, timers,
    run: (code) => vm.runInContext(code, ctx),
    deliver: (event) => [...listeners].forEach((fn) => fn(event)),
    hashchange: () => hashListeners.forEach((fn) => fn()),
    view: () => tab.run("VIEWS['helpdesk/ticket']()"),
    submitState: () => JSON.parse(JSON.stringify(tab.run('hdProveSubmitState()'))),
    status: () => tab.run('hdProveServer.status'),
    fireTimers: () => { [...timers.values()].forEach((fn) => fn()); timers.clear(); },
  };
  if (opener) opener.tab = tab;
  vm.createContext(ctx);
  for (const [name, source] of SOURCES) vm.runInContext(source, ctx, { filename: name });
  return tab;
}

const hasKey = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
// Module 1's pre-set ticket fields (read-only, never scored).
const PRESET = { category: 'Service Request', type: 'Access request', priority: 'P3' };
// Fills every required part with arbitrary values. The ticket fields are
// pre-set in Module 1, so setting them does nothing there.
// Closes the ticket the way the decision allows: Resolve needs a code.
function closeTicket(tab, code = 'Solution provided') {
  const id = tab.run('hdState.tickets[0].id');
  if (tab.run('hdState.prove.decision') === 'Resolve') tab.run(`hdProveSetCode('${id}', ${JSON.stringify(code)})`);
  tab.run(`hdProveClose('${id}')`);
}
function fill(tab, skip = []) {
  const ticket = tab.run('hdState.tickets[0]');
  const parts = {
    assign: () => tab.run(`hdProveAssign('${ticket.id}')`),
    category: () => tab.run(`hdProveSetField('category', ${JSON.stringify(ticket.categoryOptions[0])})`),
    type: () => tab.run(`hdProveSetField('type', ${JSON.stringify(ticket.typeOptions[0])})`),
    priority: () => tab.run("hdProveSetField('priority', 'P4')"),
    diagnosis: () => tab.run(`hdProveChoose('diagnosis', ${JSON.stringify(ticket.diagnosisOptions[0])})`),
    decision: () => tab.run("hdProveChoose('decision', 'Escalate')"),
    resolutionNote: () => tab.run("hdProveText('resolutionNote', 'Line one.\\n\\nLine <two>.')"),
    userReply: () => tab.run("hdProveText('userReply', 'Hello Evan.')"),
    close: () => closeTicket(tab),
  };
  Object.keys(parts).filter((name) => !skip.includes(name)).forEach((name) => parts[name]());
  return parts;
}
const FEEDBACK_WORDS = /\b(correct|incorrect|right|wrong|expected|score|points?|pass(ed)?|fail(ed)?|answer)\b|[✓✗⚠✔✘]/i;

async function openTab(student = null, opts = {}) {
  const opener = opts.noOpener ? null : bridge();
  const tab = sim({ student: student || studentOf(signedIn), opener, local: opts.local || store(), onAppend: opts.onAppend });
  await flush();
  return tab;
}
function resetWorld(user = hdUser()) { freshDb(); signedIn = user; return user; }
function assertWorkKept(tab) {
  assert.equal(tab.run('hdState.prove.userReply'), 'Hello Evan.');
  assert.ok(tab.local.getItem(`defender-lab.helpdesk.prove.v1.its-01.${tab.run('HD_PROVE.student')}`).includes('Hello Evan.'), 'still saved in this browser');
}
function assertHonestFailure(tab, notice) {
  assert.equal(tab.run('hdProveLocked()'), false, 'not locked');
  const state = tab.submitState();
  assert.equal(state.enabled, true, 'Submit stays available');
  assert.match(state.note, notice);
  assert.doesNotMatch(tab.view(), /Submitted for faculty review<\/strong>/, 'no fake success');
  assertWorkKept(tab);
}

/* ------------------------------------------------------------------- tests */

async function testSubmitTurnsOnFromCompletenessOnly() {
  resetWorld();
  const tab = await openTab();
  assert.equal(tab.status(), 'not_submitted');
  let state = tab.submitState();
  assert.equal(state.enabled, false);
  assert.equal(state.note, 'Still needed: Assign to me, diagnosis, decision, work note, reply to the user, close the ticket.', 'the ticket fields are pre-set');
  fill(tab);
  state = tab.submitState();
  assert.equal(state.enabled, true, 'steps are not required');
  assert.equal(state.note, '');
  // Clearing any one part turns it off and names only that part.
  tab.run("hdProveText('userReply', '   ')");
  assert.equal(tab.submitState().enabled, false);
  assert.equal(tab.submitState().note, 'Still needed: reply to the user.');
  assert.doesNotMatch(tab.submitState().note, FEEDBACK_WORDS);
  // Any other value of every field gives exactly the same answer.
  const ticket = tab.run('hdState.tickets[0]');
  tab.run("hdProveText('userReply', 'x')");
  ticket.diagnosisOptions.forEach((option) => {
    tab.run(`hdProveChoose('diagnosis', ${JSON.stringify(option)})`);
    ['Resolve', 'Escalate'].forEach((decision) => {
      tab.run(`hdProveChoose('decision', '${decision}')`);
      // A close made the other way reopens; either way the note names only that.
      if (tab.run('hdProveClosed(hdState.tickets[0])') === false) {
        assert.deepEqual(tab.submitState(), { enabled: false, label: 'Submit for faculty review', note: 'Still needed: close the ticket.' });
        closeTicket(tab);
      }
      assert.deepEqual(tab.submitState(), { enabled: true, label: 'Submit for faculty review', note: '' });
    });
  });
  // The button in the page follows as the student types (no re-render).
  const button = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } };
  const note = {};
  tab.byId.set('hd-prove-submit', button);
  tab.byId.set('hd-prove-submit-note', note);
  tab.run("hdProveText('userReply', '')");
  assert.equal(button.disabled, true);
  assert.match(button.attrs.style, /cursor:not-allowed/);
  assert.equal(note.textContent, 'Still needed: reply to the user.');
  tab.run("hdProveText('userReply', 'Back again')");
  assert.equal(button.disabled, false);
  assert.equal(button.attrs.style, '');
  // Pressing it with a part missing sends nothing.
  tab.run("hdProveText('userReply', ''); hdProveSubmit()");
  assert.ok(!tab.opener.sent.some((m) => m.data.type === 'mnt-prove-submit'));
}

async function testConfirmedSaveOnlyAfterTheServerHasTheRow() {
  const user = resetWorld();
  const tab = await openTab();
  fill(tab);
  let release;
  db.holdInsert = new Promise((resolve) => { release = resolve; });
  tab.run('hdProveSubmit()');
  await flush();
  // While the work is on its way, every control is held, so nothing changes
  // after it was packed; but nothing says it was submitted.
  assert.equal(tab.run('hdProveLocked()'), true, 'held while the insert is unanswered');
  assert.equal(tab.submitState().enabled, false, 'no second press while sending');
  assert.equal(tab.submitState().note, 'Sending your work…');
  tab.run("hdProveText('userReply', 'Changed while sending.'); hdProveChoose('decision', 'Resolve')");
  assert.equal(tab.run('hdState.prove.userReply'), 'Hello Evan.', 'no edit while sending');
  assert.equal(tab.run('hdState.prove.decision'), 'Escalate');
  const sending = tab.view();
  assert.doesNotMatch(sending, /Submitted for faculty review/, 'no success before the server has the row');
  assert.match(sending, /id="hd-prove-submit"[^>]*disabled[\s\S]*Sending your work…/, 'the Submit bar shows it is sending');
  assert.equal(tab.run('hdProveBanner()'), '');
  assert.equal(db.attempts.length, 0);
  release();
  await flush();

  assert.equal(db.attempts.length, 1);
  const row = db.attempts[0];
  assert.equal(row.lab_key, LAB);
  assert.equal(row.user_id, user.userId);
  assert.equal(row.state, 'complete', 'the completion view counts only complete');
  assert.equal(row.score, null, 'no automated score');
  assert.equal(row.rubric_version, 'hdesk-its-01-prove-v2');
  assert.deepEqual({ ...row.result.fields }, PRESET, 'the pre-set fields travel with the work');
  assert.equal(row.scoring_engine_version, 'instructor-review-v1');
  assert.equal(row.result.kind, 'hdesk-prove');
  assert.equal(row.result.userReply, 'Hello Evan.');
  assert.equal(row.result.resolutionNote, 'Line one.\n\nLine <two>.', 'writing is stored exactly');
  ['score', 'critical_errors', 'breakdown', 'feedback'].forEach((key) => assert.ok(!hasKey(row.result, key), `no ${key} in the result`));

  assert.equal(tab.run('hdProveLocked()'), true);
  const html = tab.view();
  assert.match(html, /Submitted for faculty review/);
  assert.doesNotMatch(html, /id="hd-prove-submit"/);
  assert.doesNotMatch(html, /\b(score|correct|incorrect|expected)\b|[✓✗⚠✔✘]/i);
  // The portal's copy shows it waiting; nothing counts it as complete.
  assert.equal(prun('itsLabStatus')(user, LAB), 'waiting');
  assert.notEqual(user.remoteVerifiedModuleProgress['its-01'], true);
  assert.ok(!prun('loadModuleEngagement')(user).completedLabs.some((id) => id.includes(LAB)), 'not marked complete in the browser');
  assert.equal(prun('moduleCardState')(HD, 'its-01', user, true).state, 'awaiting_approval');
}

// One Work notes box, sent as resolutionNote (the key's note checks read it),
// plus the ticket's assignment and close, recorded and never scored.
async function testOneWorkNoteIsTheResolution() {
  resetWorld();
  const tab = await openTab();
  const id = tab.run('hdState.tickets[0].id');
  let html = tab.view();
  assert.match(html, /id="hd-prove-assign"[^>]*>Assign to Me</, 'the ticket starts unassigned');
  assert.equal(tab.run('hdState.tickets[0].status'), 'New');
  assert.match(html, /id="hd-prove-note"/, 'one Work notes box');
  assert.doesNotMatch(html, /Resolution note|id="hd-prove-resolution"|id="hd-note-input"|Add work note/, 'no separate resolution note or note list input');
  assert.match(html, /Reported \/ Tried \/ Result \(\+ Next action if it stays open or goes to another team\)/);
  assert.match(html, /Assign the ticket to yourself first\./);
  tab.run(`hdProveAssign('${id}')`);
  assert.equal(tab.run('hdState.tickets[0].status'), 'In Progress', 'one step to In Progress');
  assert.equal(tab.run('hdState.tickets[0].assignedTechnician'), 'Riley Morgan');
  assert.doesNotMatch(tab.view(), /id="hd-prove-assign"/);
  assert.match(tab.view(), /Choose your decision first\./);
  // Resolve needs a code; the close card never says which decision is right.
  tab.run("hdProveChoose('decision', 'Resolve')");
  html = tab.view();
  const card = html.match(/<strong>Close the ticket<\/strong>[\s\S]*?<\/aside>/)[0];
  assert.equal(card.match(/name="hd-prove-decision"[^>]*hdProveChoose\('decision'/g).length, 2, 'both choices are in the close card');
  assert.match(html, /id="hd-prove-code"/);
  assert.match(html, /id="hd-prove-close" class="btn btn-primary"\s+disabled[^>]*>Resolve</);
  tab.run(`hdProveClose('${id}')`);
  assert.equal(tab.run('hdState.tickets[0].status'), 'In Progress', 'no Resolve without a code');
  tab.run(`hdProveSetCode('${id}', 'Not a code')`);
  assert.equal(tab.run('hdState.tickets[0].closureCode || ""'), '', 'only an offered code');
  ['Escalated', 'Routed to Security Operations'].forEach((code) => assert.doesNotMatch(html, new RegExp(`<option[^>]*>${code}<`), 'no escalation codes on Resolve'));
  tab.run(`hdProveSetCode('${id}', 'Workaround provided'); hdProveClose('${id}')`);
  assert.equal(tab.run('hdState.tickets[0].status'), 'Resolved');
  assert.doesNotMatch(tab.view().match(/Close the ticket[\s\S]*?<\/aside>/)[0], FEEDBACK_WORDS);
  // A different decision reopens it, and its close control is Escalate.
  tab.run("hdProveChoose('decision', 'Escalate')");
  assert.equal(tab.run('hdState.tickets[0].status'), 'In Progress');
  assert.match(tab.view(), /id="hd-prove-close" class="btn btn-primary"\s*onclick="hdProveClose\('HD-2125'\)">Escalate</);
  fill(tab, ['assign', 'decision']);
  assert.equal(tab.run('hdState.tickets[0].status'), 'Escalated');
  tab.run('hdProveSubmit()');
  await flush();
  const result = db.attempts[0].result;
  assert.equal(result.resolutionNote, 'Line one.\n\nLine <two>.');
  assert.equal(result.noteIsResolution, true);
  assert.deepEqual([...result.workNotes], [], 'no second note list');
  assert.equal(result.assignedTo, 'Riley Morgan');
  assert.equal(result.ticketState, 'Escalated');
  assert.equal(result.resolutionCode, '', 'a code only with Resolved');
  // Locked once submitted: nothing to assign or close.
  assert.equal(tab.run('hdProveLocked()'), true);
  tab.run(`hdProveChoose('decision', 'Resolve')`);
  assert.equal(tab.run('hdState.tickets[0].status'), 'Escalated');
}

// A draft saved before 2026-11-20 has HD-2125 Assigned to Riley Morgan and
// maybe notes added with the old "Add work note": it counts as assigned, and
// those notes still travel.
async function testOlderDraftKeepsItsAssignmentAndNotes() {
  resetWorld();
  const tab = await openTab();
  tab.run("hdState.tickets[0].status = 'Assigned'; hdState.tickets[0].assignedTechnician = 'Riley Morgan'; hdState.tickets[0].notes = [{ time:'09:10', author:'Riley Morgan', text:'Checked the KB.' }]; hdSave()");
  fill(tab, ['assign']);
  assert.match(tab.view(), /Earlier notes:[\s\S]*Checked the KB\./);
  assert.equal(tab.submitState().enabled, true);
  tab.run('hdProveSubmit()');
  await flush();
  assert.deepEqual([...db.attempts[0].result.workNotes], ['Checked the KB.']);
  assert.equal(db.attempts[0].result.ticketState, 'Escalated');
}

async function testReloadTakesTheLockFromTheServer() {
  const user = resetWorld();
  const local = store();
  const tab = await openTab(null, { local });
  fill(tab);
  // A browser copy alone never locks: this attempt isn't on the server.
  const unsent = await openTab(null, { local });
  assert.equal(unsent.status(), 'not_submitted');
  assert.equal(unsent.run('hdProveLocked()'), false);
  // Even a leftover browser flag can't lock it.
  unsent.run("hdState.prove.submittedAt = '2026-10-30T12:00:00Z'");
  assert.equal(unsent.run('hdProveLocked()'), false);

  tab.run('hdProveSubmit()');
  await flush();
  // Reload in this browser, then in a browser with no saved work.
  for (const storage of [local, store()]) {
    const reloaded = await openTab(null, { local: storage });
    assert.equal(reloaded.status(), 'waiting');
    assert.equal(reloaded.run('hdProveLocked()'), true);
    assert.match(reloaded.view(), /Submitted for faculty review/);
  }
  // Until the answer arrives, Submit waits.
  const opener = bridge();
  opener.postMessage = () => {};
  const asking = sim({ student: studentOf(user), opener });
  assert.equal(asking.status(), 'checking');
  assert.equal(asking.submitState().enabled, false);
  assert.equal(asking.submitState().note, 'Checking your attempt…');
  asking.fireTimers();
  assert.equal(asking.status(), 'unknown');
  assert.equal(asking.run('hdProveLocked()'), false);
}

async function testFailuresKeepWorkAndShowNoSuccess() {
  // The portal tab was closed.
  let user = resetWorld();
  let tab = await openTab(null, { noOpener: true });
  fill(tab);
  assert.match(tab.submitState().note, /Your course page is closed.*Reopen the Prove It from your course page/);
  tab.run('hdProveSubmit()');
  await flush();
  assertHonestFailure(tab, /Your course page is closed.*Reopen the Prove It from your course page/);
  assert.equal(db.attempts.length, 0);

  // Closed after opening.
  resetWorld();
  tab = await openTab();
  fill(tab);
  tab.opener.closed = true;
  tab.run('hdProveSubmit()');
  await flush();
  assertHonestFailure(tab, /Your course page is closed/);

  // Signed out.
  resetWorld();
  tab = await openTab();
  fill(tab);
  signedIn = null;
  tab.run('hdProveSubmit()');
  await flush();
  assertHonestFailure(tab, /signed out on your course page/);
  assert.equal(db.attempts.length, 0);

  // Another student signed in on the shared browser.
  user = resetWorld();
  tab = await openTab();
  fill(tab);
  signedIn = hdUser({ userId: 'user-other', email: 'other@test.invalid' });
  tab.run('hdProveSubmit()');
  await flush();
  assertHonestFailure(tab, /signed in as a different student/);
  assert.equal(db.attempts.length, 0, 'nothing is saved for the other student');
  signedIn = user;

  // The save failed.
  resetWorld();
  tab = await openTab();
  fill(tab);
  db.failInsert = 'network';
  tab.run('hdProveSubmit()');
  await flush();
  assertHonestFailure(tab, /wasn.t saved.*Check your connection/);
  assert.equal(db.attempts.length, 0);
  // Fixed: pressing Submit again works.
  db.failInsert = null;
  tab.run('hdProveSubmit()');
  await flush();
  assert.equal(db.attempts.length, 1);
  assert.equal(tab.run('hdProveLocked()'), true);

  // The database refuses because labs are left (2026-12-27): its words are shown
  // instead of the connection advice, and the draft is kept.
  resetWorld();
  tab = await openTab();
  fill(tab);
  const words = 'Finish these labs to unlock your Prove It: Practice tickets.';
  db.failInsert = { code: 'P0001', hint: 'prove_labs_left', message: words };
  tab.run('hdProveSubmit()');
  await flush();
  assertHonestFailure(tab, /^Finish these labs to unlock your Prove It: Practice tickets\. Your work is still here\.$/);
  assert.equal(db.attempts.length, 0);
  assert.equal(vm.runInContext(`labSaveFailedText({ refusal: ${JSON.stringify(words)} })`, portal), words, 'the course page banner says the same');
  assert.match(vm.runInContext("labSaveFailedText({ labKey: 'lab-siem-triage', code: '' })", portal), /check your connection/, 'a connection failure keeps the connection advice');
  // The next failure is its own: the refusal does not linger.
  db.failInsert = 'network';
  tab.run('hdProveSubmit()');
  await flush();
  assertHonestFailure(tab, /wasn.t saved.*Check your connection/);

  // Any other database refusal (2027-01-01): no connection advice, no raw text.
  db.failInsert = { code: 'P0001', message: 'Module its-02 cannot be marked complete' };
  tab.run('hdProveSubmit()');
  await flush();
  assertHonestFailure(tab, /^The server did not accept this submission, so it was not saved\. Message your instructor\. Your work is still here\.$/);

  // The server can't be read.
  resetWorld();
  tab = await openTab();
  fill(tab);
  db.failRead = true;
  tab.run('hdProveSubmit()');
  await flush();
  assertHonestFailure(tab, /couldn.t reach the server/);

  // No reply at all.
  resetWorld();
  tab = await openTab();
  fill(tab);
  tab.opener.postMessage = () => {};
  tab.run('hdProveSubmit()');
  tab.fireTimers();
  assertHonestFailure(tab, /didn.t confirm/);
}

async function testSimulatorOnlyAcceptsItsOwnReply() {
  resetWorld();
  const opener = bridge();
  const sent = [];
  opener.postMessage = (data) => sent.push(JSON.parse(JSON.stringify(data)));
  const tab = sim({ student: studentOf(signedIn), opener });
  const { nonce, id } = sent[0];
  const good = { type: 'mnt-prove-received', id, nonce, saved: true, status: 'waiting' };
  const cases = [
    { data: { ...good, nonce: 'someone-else' }, source: opener, origin: PORTAL_ORIGIN },
    { data: good, source: opener, origin: 'https://evil.test' },
    { data: good, source: {}, origin: PORTAL_ORIGIN },
    { data: { ...good, type: 'mnt-coach-received' }, source: opener, origin: PORTAL_ORIGIN },
    { data: { ...good, id: 'its-02' }, source: opener, origin: PORTAL_ORIGIN },
  ];
  cases.forEach((event) => { tab.deliver(event); assert.equal(tab.status(), 'checking', 'ignored'); });
  tab.deliver({ data: good, source: opener, origin: PORTAL_ORIGIN });
  assert.equal(tab.status(), 'waiting');
}

// Directly at the portal: what it refuses, and what it never stores.
async function testPortalRefusals() {
  const user = resetWorld();
  const tab = await openTab();
  fill(tab);
  const work = JSON.parse(JSON.stringify(tab.run('hdProvePackage()')));
  const send = async ({ data, origin = SIM_ORIGIN }) => {
    const replies = [];
    await moduleLab(1).onMessage({ data, origin, source: { postMessage: (reply) => replies.push(JSON.parse(JSON.stringify(reply))) } });
    await flush();
    return replies;
  };
  const submit = (overrides = {}, workOverrides = {}) => ({ type: 'mnt-prove-submit', id: 'its-01', nonce: 'abcd1234-efgh', student: studentOf(user), work: { ...work, ...workOverrides }, ...overrides });

  assert.deepEqual(await send({ data: submit(), origin: 'https://evil.test' }), [], 'another origin is ignored');
  for (const nonce of [undefined, '', 'short', 'not a nonce!!', 7]) assert.deepEqual(await send({ data: submit({ nonce }) }), [], 'a bad nonce is ignored');
  assert.deepEqual(await send({ data: submit({ id: 'its-02' }) }), [], "another module's id is ignored");

  const refused = async (message, reason, label) => {
    const replies = await send({ data: message });
    assert.equal(replies.length, 1, label);
    assert.equal(replies[0].saved, false, label);
    assert.equal(replies[0].reason, reason, label);
    assert.equal(replies[0].nonce, message.nonce, label);
    assert.equal(db.attempts.length, 0, `${label}: nothing saved`);
  };
  await refused(submit({ student: 'student-someone' }), 'other-student', 'another student id');
  await refused(submit({ student: undefined }), 'other-student', 'no student id');
  await refused(submit({}, { rubricVersion: 'hdesk-its-01-prove-v0' }), 'invalid', 'unknown rubric version');
  await refused(submit({}, { rubricVersion: 'hdesk-its-01-prove-v1' }), 'invalid', 'a simulator tab from before v2');
  // The pre-set fields are saved as the rubric sets them, whatever the message says.
  resetWorld();
  const forged = await send({ data: submit({}, { fields: { category: 'Incident', type: 'Printer', priority: 'P1' } }) });
  assert.equal(forged[0].saved, true);
  assert.deepEqual({ ...db.attempts[0].result.fields }, PRESET, 'pre-set fields can\'t be changed by a crafted message');
  resetWorld();
  await refused(submit({}, { kind: 'other' }), 'invalid', 'wrong kind');
  await refused(submit({}, { version: 2 }), 'invalid', 'wrong version');
  await refused(submit({}, { labKey: 'lab-its-01-ticket-triage' }), 'invalid', 'another lab');
  await refused(submit({ work: null }), 'invalid', 'no work');
  await refused(submit({}, { fields: 'x' }), 'invalid', 'fields not an object');
  await refused(submit({}, { fields: { ...work.fields, priority: 'P9' } }), 'invalid', 'unknown priority');
  await refused(submit({}, { decision: 'Maybe' }), 'invalid', 'unknown decision');
  await refused(submit({}, { userReply: '   ' }), 'invalid', 'empty reply');
  await refused(submit({}, { diagnosis: 7 }), 'invalid', 'diagnosis not text');
  await refused(submit({}, { steps: ['p1'], stepTexts: [] }), 'invalid', 'steps without text');
  await refused(submit({}, { userReply: 'x'.repeat(4001) }), 'too-large', 'over-long writing is refused, not cut');
  await refused(submit({}, { workNotes: Array(31).fill('note') }), 'too-large', 'too many notes');
  await refused(submit({}, { workNotes: ['x'.repeat(2001)] }), 'too-large', 'an over-long note');

  // Another track never saves, even with its own matching id.
  signedIn = hdUser({ trackCode: 'SOCAN' });
  await refused(submit(), 'other-student', 'not a Help Desk student');
  signedIn = user;

  // Extra fields never reach the row, and logs trim before writing.
  const events = Array.from({ length: 400 }, () => ({ type: 'command_run', at: 'x', command: 'y'.repeat(200), computer: 'z' }));
  const big = await send({ data: submit({}, {
    score: 100, critical_errors: [], reviewed_at: 'now', answerKey: {}, events: [...events, { type: 'made_up', at: 'x' }],
    commands: events.map((e) => ({ command: e.command, computer: e.computer, at: e.at })),
    workNotes: Array(30).fill('n'.repeat(2000)),
  }) });
  assert.equal(big[0].saved, true);
  const { result, score } = db.attempts[0];
  assert.equal(score, null);
  ['score', 'critical_errors', 'reviewed_at', 'answerKey'].forEach((key) => assert.ok(!hasKey(result, key), `${key} is dropped`));
  assert.ok(!result.events.some((e) => e.type === 'made_up'), 'unknown events are dropped');
  assert.equal(result.logTrimmed, true);
  assert.equal(result.workNotes.length, 30, 'the writing stays whole');
  assert.equal(result.workNotes[29].length, 2000);
  assert.ok(JSON.stringify({ ...result, source: undefined }).length <= 96 * 1024);
}

async function testOneWaitingAttempt() {
  // Two tabs: the second is refused, and it locks from the server's answer.
  resetWorld();
  const first = await openTab();
  fill(first);
  const second = await openTab();
  fill(second);
  first.run('hdProveSubmit()');
  await flush();
  second.run('hdProveSubmit()');
  await flush();
  assert.equal(db.attempts.length, 1);
  assert.equal(second.status(), 'waiting');
  assert.equal(second.opener.sent.filter((m) => m.data.type === 'mnt-prove-submit').length, 1);

  // A reply lost after the row landed: not called saved, but the re-read locks it.
  resetWorld();
  const lost = await openTab();
  fill(lost);
  db.landThenFail = true;
  lost.run('hdProveSubmit()');
  await flush();
  assert.equal(db.attempts.length, 1);
  assert.equal(lost.status(), 'waiting');
  assert.equal(lost.run('hdProveLocked()'), true);

  // Approved: nothing more can go in.
  const user = resetWorld();
  db.attempts.push({ id: 'row-1', lab_key: LAB, completed_at: '2026-10-30T10:00:00Z', reviewed_at: '2026-10-30T11:00:00Z', redo_requested: false });
  const done = await openTab();
  assert.equal(done.status(), 'passed');
  assert.match(done.view(), /Reviewed by your instructor/);
  assert.doesNotMatch(done.view(), /Submitted for faculty review|score/i);
  assert.equal(prun('itsLabStatus')(user, LAB), 'passed');
}

async function testReturnedReopensForOneResubmission() {
  const user = resetWorld();
  const local = store();
  const tab = await openTab(null, { local });
  fill(tab);
  tab.run('hdProveSubmit()');
  await flush();
  // The instructor returns it while the course page stays open.
  Object.assign(db.attempts[0], { reviewed_at: '2026-10-30T12:00:00Z', redo_requested: true });
  db.feedback.push({ lab_attempt_id: 'row-1', item_label: 'Overall', comment: 'Say what the check proved.' }, { lab_attempt_id: 'row-1', item_label: 'Empty', comment: '  ' });

  const reopened = await openTab(null, { local });
  assert.equal(reopened.status(), 'returned');
  assert.equal(reopened.run('hdProveLocked()'), false);
  assert.equal(reopened.run('hdState.prove.userReply'), 'Hello Evan.', 'the earlier work is there to change');
  const state = reopened.submitState();
  assert.equal(state.label, 'Resubmit for faculty review');
  assert.match(state.note, /returned this Prove It.*notes are on your course page/);
  assert.doesNotMatch(state.note, FEEDBACK_WORDS);
  // The course page has the notes from the same read, with no sign-in.
  assert.deepEqual(JSON.parse(JSON.stringify(user.openLabRedoFeedbackByLabKey[LAB])), [{ lab_attempt_id: 'row-1', item_label: 'Overall', comment: 'Say what the check proved.' }]);
  assert.equal(user.openLabRedosByModuleKey['its-01'].labKey, LAB);

  reopened.run("hdProveText('userReply', 'Second try.'); hdProveEvent('kb_search', { value:'checked again' }); hdProveSubmit()");
  await flush();
  assert.equal(db.attempts.length, 2, 'a new row');
  assert.equal(db.attempts[0].redo_requested, true, 'the earlier attempt is kept as it was');
  assert.equal(db.attempts[0].result.userReply, 'Hello Evan.');
  assert.equal(db.feedback.length, 2, "the instructor's notes are kept");
  assert.equal(db.attempts[1].result.userReply, 'Second try.');
  assert.equal(reopened.status(), 'waiting');
  assert.ok(!hasKey(user.openLabRedoFeedbackByLabKey, LAB), 'no stale return notice on the course page');

  // Only one reopens: a third from another tab is refused.
  const again = await openTab(null, { local });
  assert.equal(again.status(), 'waiting');
  again.run("hdProveServer.status = 'returned'; hdProveSubmit()");
  await flush();
  assert.equal(db.attempts.length, 2);
  assert.equal(again.status(), 'waiting');
}

function savedRow(result = {}) {
  return { id: 'row-1', user_id: 'user-hdesk', student_id: '9900000012-HDESK', track_code: 'HDESK', lab_key: LAB, score: null, pass_threshold: 70, completed_at: '2026-10-30T10:00:00Z', result };
}

async function testInstructorReadsPlainText() {
  resetWorld();
  const tab = await openTab();
  fill(tab);
  const ticket = tab.run('hdState.tickets[0]');
  tab.run(`hdProveToggleStep('${ticket.pathPool[0].id}', true)`);
  tab.run("VIEWS['helpdesk/knowledge-base']()");
  tab.run('hdProveSubmit()');
  await flush();
  const row = { ...savedRow(db.attempts[0].result) };

  const meta = prun('adminGradingLabMeta')(row);
  assert.equal(meta.kind, 'PROVE IT');
  assert.equal(meta.itemName, 'Module 1 · PROVE IT');
  assert.equal(meta.moduleKey, 'its-01');
  assert.equal(prun('adminNeedsInstructorReview')(row), true);
  assert.equal(prun('adminHasSubmissionSheet')(row), false, 'the full sheet is separate work');

  const panel = prun('itsProveReviewPanel')(row);
  assert.match(panel, /Student’s written work/);
  assert.match(panel, /whitespace-pre-wrap/, 'paragraphs are kept');
  assert.ok(panel.includes('Line one.\n\nLine &lt;two&gt;.'), 'writing is whole and escaped');
  assert.ok(panel.includes('Hello Evan.'));
  // One work note, shown once under its own heading, with the ticket's
  // assignment and close beside the choices.
  assert.match(panel, />Work note<\/h4>/);
  assert.doesNotMatch(panel, /Resolution note|Earlier work notes|No work notes/);
  assert.equal(panel.split('Line one.').length - 1, 1, 'the note is not shown twice');
  assert.match(panel, /Assigned to<\/dt><dd[^>]*>Riley Morgan</);
  assert.match(panel, /Ticket state<\/dt><dd[^>]*>Escalated</);
  // An attempt from the old form keeps its two headings.
  const old = prun('itsProveReviewPanel')(savedRow({ ...row.result, noteIsResolution: undefined, workNotes: ['A work note.'] }));
  assert.match(old, />Resolution note<\/h4>/);
  assert.ok(old.includes('A work note.'));
  assert.doesNotMatch(old, /Ticket state/);
  // An earlier attempt's notes still show under the one note.
  assert.match(prun('itsProveReviewPanel')(savedRow({ ...row.result, workNotes: ['Earlier note.'] })), /Earlier work notes<\/h4>[\s\S]*Earlier note\./);
  assert.ok(panel.includes(PRESET.category) && panel.includes(PRESET.type));
  assert.ok(panel.includes('P3'));
  assert.ok(panel.includes('Escalate'));
  assert.ok(panel.includes(tab.run('hdEsc')(ticket.pathPool[0].text)), 'steps as text, not ids');
  assert.ok(panel.includes('Knowledge Base'), 'evidence opened');
  assert.doesNotMatch(panel, /Approve counts as a pass/, 'the grading sheet replaced the warning');
  assert.doesNotMatch(panel, /<script|<two>/);
  // A student's markup never runs.
  const hostile = prun('itsProveReviewPanel')(savedRow({ ...row.result, userReply: '<img src=x onerror=1>', diagnosis: '<b>x</b>', commands: [{ command: '<i>', computer: '<u>' }] }));
  assert.doesNotMatch(hostile, /<img|<b>x|<i>|<u>/);

  // Waiting and graded cards both show it, ahead of the raw debugging result.
  const card = prun('adminAttemptReviewCard')({ lead: row, ids: [row.id], name: meta.itemName, labTitles: [meta.labTitle] }, false);
  assert.ok(card.indexOf('data-its-prove-panel') >= 0);
  assert.ok(card.indexOf('data-its-prove-panel') < card.indexOf('Full raw result'), 'plain text first');
  assert.match(card, /data-its-prove-decide="approved"/, 'the grading sheet, tested in hdesk-faculty-grading.test.js');
  assert.doesNotMatch(card, /admin-grading-approve|admin-grading-send-back/, 'a decision can only go through the sheet');

  // A row that didn't come through Submit is flagged, however it looks.
  assert.match(prun('itsProveReviewPanel')(savedRow({ score: 100 })), /No readable Prove It package/);
  assert.equal(prun('itsProveReviewPanel')({ ...savedRow({ kind: 'hdesk-prove' }), lab_key: 'lab-its-02-vm-build' }), '', 'other labs are untouched');
}

// A password typed into the Prove shell reaches the instructor only as a flag:
// the saved attempt never holds it, and the panel says what happened.
async function testTypedPasswordReachesTheInstructorAsAFlag() {
  resetWorld();
  const tab = await openTab();
  fill(tab);
  tab.byId.set('hd-ps-input', { value: 'Get-ADUser eparker -Password:Spring2026x' });
  tab.run('hdRunPowerShell({ preventDefault() {} })');
  tab.run('hdProveSubmit()');
  await flush();
  assert.equal(db.attempts.length, 1, 'the attempt still saves; scoring is the instructor\'s');
  const saved = db.attempts[0].result;
  assert.equal(saved.passwordTyped, true);
  assert.ok(!/Spring2026x/.test(JSON.stringify(db.attempts[0])), 'no password in the saved row');
  const panel = prun('itsProveReviewPanel')(savedRow(saved));
  assert.match(panel, /The student typed a password into the shell\. The command was refused and the password was not saved\./);
  assert.ok(panel.includes('Get-ADUser eparker -Password:********'), 'the command is shown masked');
  // Only a real true counts; without it the panel says nothing.
  assert.doesNotMatch(prun('itsProveReviewPanel')(savedRow({ ...saved, passwordTyped: 'yes' })), /data-its-prove-password/);
  assert.doesNotMatch(prun('itsProveReviewPanel')(savedRow({ ...saved, passwordTyped: false })), /typed a password/);
}

// A password written in a Prove ticket field is never saved: the box keeps its
// last text without one, Submit waits until it's removed, a work note with one
// isn't added, and the instructor sees only the flag (not a score change).
async function testWrittenPasswordReachesTheInstructorAsAFlag() {
  resetWorld();
  const tab = await openTab();
  fill(tab);
  tab.run("hdProveText('resolutionNote', 'Reset done. New password: Spring2026x')");
  assert.equal(tab.run('hdState.prove.resolutionNote'), 'Line one.\n\nLine <two>.', 'the box keeps its last text without a password');
  assert.equal(tab.submitState().enabled, false, 'Submit waits while a box holds a password');
  assert.match(tab.submitState().note, /Stopped: this work note includes a password, so it was not saved\. Remove it to submit\./);
  assert.doesNotMatch(tab.submitState().note, /KB-0024|secure prompt/, 'no Practice coaching in Prove');
  tab.run('hdProveSubmit()');
  await flush();
  assert.equal(db.attempts.length, 0, 'nothing is sent while a box holds a password');
  // A redraw (here a decision change) rebuilds the box from the saved text,
  // so the refusal clears with it and Submit is not left waiting.
  tab.run("hdProveText('userReply', 'Your password is Spring2026x')");
  assert.equal(tab.submitState().enabled, false);
  tab.run("hdProveChoose('decision', 'Resolve')");
  tab.view();
  assert.doesNotMatch(tab.submitState().note, /Stopped/);
  assert.equal(tab.run('hdState.prove.userReply'), 'Hello Evan.');
  assert.equal(tab.run('hdState.prove.passwordWritten'), true, 'the flag stays for the instructor');
  tab.run("hdProveChoose('decision', 'Escalate')");
  closeTicket(tab);
  // The words alone are fine.
  tab.run(`hdProveText('resolutionNote', ${JSON.stringify('Explained we can\'t view or set passwords; guided Evan through the self-service password reset.')})`);
  assert.equal(tab.submitState().enabled, true);
  tab.run('hdProveSubmit()');
  await flush();
  assert.equal(db.attempts.length, 1);
  const saved = db.attempts[0].result;
  assert.equal(saved.passwordWritten, true);
  assert.equal(saved.passwordTyped, false, 'the shell flag is separate');
  assert.ok(!/Spring2026x|Autumn2026y/.test(JSON.stringify(db.attempts[0])), 'no password in the saved row');
  assert.ok(!/Spring2026x|Autumn2026y/.test(JSON.stringify(tab.run('hdState'))), 'no password in the simulator\'s saved state');
  const panel = prun('itsProveReviewPanel')(savedRow(saved));
  assert.match(panel, /The student wrote a password in a ticket field\. It was refused and not saved\./);
  assert.doesNotMatch(panel, /typed a password into the shell/);
  assert.doesNotMatch(prun('itsProveReviewPanel')(savedRow({ ...saved, passwordWritten: 'yes' })), /data-its-prove-password-written/, 'only a real true counts');
}

// Module 1 runs on the shared Learn It engine: Module Home, and the Prove It
// screen (1.7) which opens from Home. The module's steps are open once Start
// Here is done, so these students have finished it.
function startedStudent(extra = {}) {
  const version = prun('ITS01_AUP_VERSION');
  return hdUser({ remoteCaseState: { 'its-01': { 'its01-lms-validation-v1': { aupReadVersion: version, aupAcknowledged: true, aupVersion: version, orientationCheckCompleted: true } } }, ...extra });
}
function moduleOneHtml(user, screen = null) {
  moduleLab(1).view(user, HD);
  prun(`its01Learn.screen = ${screen ? `'${screen}'` : 'null'}`);
  const html = moduleLab(1).view(user, HD);
  prun('its01Learn.screen = null');
  return html;
}
const proveSection = (html) => { const start = html.indexOf('id="its01-prove-it"'); assert.ok(start >= 0); return html.slice(start, html.indexOf('</section>', start)); };
const homeRow = (html) => {
  const match = /<a class="hdl-row is-(\w+)" href="[^"]*" data-hdl-go="its01-prove-it">/.exec(html);
  assert.ok(match, 'a Module Home row for 1.7');
  return match[1];
};
const WAITING = { completedAt: '2026-10-01T15:00:00Z', reviewedAt: null, redoRequested: false, supersededAt: null };

async function testModuleOnePage() {
  // Labs 1.5 and 1.6 submitted: the Prove It opens (2026-12-26 lock).
  let user = resetWorld(startedStudent({ latestLabAttemptByKey: { 'lab-its-01-ticket-triage': WAITING, 'lab-its-01-practice-tickets': WAITING } }));
  let html = moduleOneHtml(user);
  const card = proveSection(moduleOneHtml(user, 'prove'));
  assert.match(card, /Prove It · Graded by Your Instructor/);
  assert.doesNotMatch(card, /the guided lab, first/, 'the old "Work Lab 1.5 first" line is gone');
  const link = /data-hdl-prove-launch href="([^"]+)"/.exec(card);
  assert.ok(link, 'a launch link once both Practice It labs are submitted');
  assert.ok(link[1].replace(/&amp;/g, '&').includes(`?prove=its-01&student=${studentOf(user)}#/helpdesk/tickets`));
  assert.match(card, /rel="opener"/);

  // The generic box is gone; the Prove It is one row on Module Home.
  assert.doesNotMatch(html, /standard-its-01-assessment-module/);
  assert.doesNotMatch(html, /data-standard-assessment="true"/);
  assert.doesNotMatch(html, /data-module-assessment-form|Assessment Lab submission/i);
  assert.equal(homeRow(html), 'todo', 'open once Labs 1.5 and 1.6 are submitted');
  // Practice It done alone doesn't make the Prove It done.
  user = resetWorld(startedStudent({ latestLabAttemptByKey: { 'lab-its-01-ticket-triage': { ...WAITING, reviewedAt: 'x' } } }));
  assert.notEqual(homeRow(moduleOneHtml(user)), 'done');

  // Every Help Desk module has its own Prove It now, so none shows the
  // generic box: Module 11 (key its-09) as the example.
  const eleven = moduleLab(9).view(hdUser(), HD);
  assert.doesNotMatch(eleven, /standard-its-09-assessment-module|data-standard-assessment="true"/);

  // Waiting: nothing to open, and the status is the server's.
  user = resetWorld(startedStudent({ latestLabAttemptByKey: { [LAB]: WAITING } }));
  html = moduleOneHtml(user, 'prove');
  assert.doesNotMatch(proveSection(html), /data-hdl-prove-launch/);
  assert.match(proveSection(html), /Prove It submitted .*waiting for instructor review/);
  assert.equal(homeRow(moduleOneHtml(user)), 'review');

  // Passed.
  user = resetWorld(startedStudent({ latestLabAttemptByKey: { [LAB]: { ...WAITING, reviewedAt: '2026-10-02T15:00:00Z' } } }));
  assert.match(proveSection(moduleOneHtml(user, 'prove')), /Prove It passed/);
  assert.equal(homeRow(moduleOneHtml(user)), 'done');

  // Returned: reopen, the notes, and the marked-lab link only with notes.
  const returned = { ...WAITING, reviewedAt: '2026-10-02T15:00:00Z', redoRequested: true };
  user = resetWorld(startedStudent({ latestLabAttemptByKey: { [LAB]: returned }, openLabRedoFeedbackByLabKey: { [LAB]: [{ item_label: 'Overall', comment: 'Say what the check proved.' }] } }));
  html = proveSection(moduleOneHtml(user, 'prove'));
  assert.match(html, /Reopen the Prove It/);
  assert.match(html, /Say what the check proved\./);
  assert.match(html, /data-action="open-marked-lab"/);
  user = resetWorld(startedStudent({ latestLabAttemptByKey: { [LAB]: returned } }));
  html = proveSection(moduleOneHtml(user, 'prove'));
  assert.match(html, /without written notes/);
  assert.doesNotMatch(html, /open-marked-lab/, 'no link with nothing behind it');
}

// A returned attempt reopens with the student's own last submitted work.
async function submittedAndReturned() {
  const user = resetWorld();
  const first = await openTab(null, { local: store() });
  fill(first);
  first.run("hdProveToggleStep(hdState.prove.order.path[0], true)");
  first.run("{ const real = document.getElementById; document.getElementById = (id) => (id === 'hd-note-input' ? { value: 'Checked the account.' } : real(id)); hdAddNote(hdState.tickets[0].id); document.getElementById = real; hdProveSubmit(); }");
  await flush();
  assert.equal(db.attempts.length, 1);
  Object.assign(db.attempts[0], { completed_at: new Date(Date.now() - 60000).toISOString(), reviewed_at: new Date().toISOString(), redo_requested: true });
  db.feedback.push({ lab_attempt_id: 'row-1', item_label: 'Overall', comment: 'Instructor note text.' });
  return { user, first };
}

async function testReturnedPrefillsFromTheLastAttemptOnAnotherBrowser() {
  const { user, first } = await submittedAndReturned();
  const blank = store();
  const tab = await openTab(null, { local: blank });
  assert.equal(tab.status(), 'returned');
  const prove = JSON.parse(JSON.stringify(tab.run('hdState.prove')));
  const was = JSON.parse(JSON.stringify(first.run('hdState.prove')));
  assert.deepEqual(prove.fields, was.fields);
  assert.equal(prove.diagnosis, was.diagnosis);
  assert.equal(prove.decision, was.decision);
  assert.deepEqual(prove.steps, was.steps);
  assert.equal(prove.resolutionNote, was.resolutionNote);
  assert.equal(prove.userReply, 'Hello Evan.');
  assert.deepEqual(JSON.parse(JSON.stringify(tab.run('hdState.tickets[0].notes.map((n) => n.text)'))), ['Checked the account.']);
  assert.equal(prove.editedAt, undefined, 'prefilling is not an edit');
  // The action log starts empty (2026-11-25): the earlier attempt's actions
  // stay in its own row. The ticket's assignment and close come back.
  assert.ok(was.events.length > 0, 'the first attempt recorded actions');
  assert.deepEqual(prove.events, [], 'the returned attempt starts with an empty action log');
  assert.deepEqual(prove.opened, []);
  assert.ok(db.attempts[0].result.events.length > 0, 'the earlier row keeps its actions');
  assert.equal(tab.run('hdState.tickets[0].assignedTechnician'), 'Riley Morgan');
  assert.equal(tab.run('hdState.tickets[0].status'), 'Escalated');
  assert.deepEqual([...tab.run('hdProveMissing()')], ['Work the ticket again: your earlier actions were cleared'], 'nothing left to fill in');
  tab.run("hdProveEvent('kb_search', { value:'checked again' })");
  assert.equal(tab.submitState().enabled, true);
  assert.equal(tab.submitState().label, 'Resubmit for faculty review');
  assert.doesNotMatch(blank.getItem(`defender-lab.helpdesk.prove.v1.its-01.${studentOf(user)}`), /Instructor note text/);
  const read = portal.supabaseCalls.filter((call) => call.table === 'lab_attempts' && /result/.test(call.columns || ''));
  assert.ok(read.length, 'the package was read');
  read.forEach((call) => assert.equal(call.filters.user_id, user.userId, 'only ever this student\'s attempts'));
}

// The laptop as the student left it comes back on another browser, as a
// same-browser return keeps it. Only the fixture's own keys, with the
// fixture's types. The password flags and the actions are the earlier
// attempt's: they stay in its row and the resubmission starts without them.
async function testReturnedKeepsTheLaptopNotTheLog() {
  resetWorld();
  const first = await openTab(null, { local: store() });
  fill(first);
  first.run("hdState.machines['NS-LT-0122'].printers.push('Added printer'); hdState.prove.passwordWritten = true; hdSave()");
  first.run('hdProveSubmit()');
  await flush();
  db.attempts[0].result.machine.extraKey = 'dropped';
  db.attempts[0].result.machine.spooler = 7;
  Object.assign(db.attempts[0], { completed_at: new Date(Date.now() - 60000).toISOString(), reviewed_at: new Date().toISOString(), redo_requested: true });
  db.feedback.push({ lab_attempt_id: 'row-1', item_label: 'Overall', comment: 'Try again.' });
  const tab = await openTab(null, { local: store() });
  assert.equal(tab.status(), 'returned');
  const machine = JSON.parse(JSON.stringify(tab.run("hdState.machines['NS-LT-0122']")));
  assert.ok(machine.printers.includes('Added printer'), 'the earlier change to the laptop is kept');
  assert.equal(machine.extraKey, undefined, 'a key the fixture lacks is dropped');
  assert.equal(machine.spooler, 'Running', 'a value of the wrong type keeps the fixture');
  assert.equal(tab.run('hdState.prove.passwordWritten'), false, 'the flag is the earlier attempt\'s');
  tab.run("hdProveEvent('kb_search', { value:'checked again' }); hdProveSubmit()");
  await flush();
  assert.equal(db.attempts.length, 2);
  assert.ok(db.attempts[1].result.machine.printers.includes('Added printer'), 'the resubmission carries the laptop');
  assert.deepEqual(db.attempts[1].result.events.map((event) => event.value), ['checked again'], 'but none of the earlier actions');
  assert.equal(db.attempts[1].result.passwordWritten, false);
  assert.equal(db.attempts[0].result.passwordWritten, true, 'the earlier row keeps its flag');
  assert.ok(db.attempts[0].result.events.length > 0, 'and its actions');
}

// After a return, a recorded action with no form edit (a KB search, a
// command) is newer than the attempt: a reload keeps it and the laptop as it
// is now, rather than prefilling the earlier attempt over them.
async function testReloadKeepsActionsTakenAfterTheReturn() {
  const { first } = await submittedAndReturned();
  const local = store();
  const tab = await openTab(null, { local });
  assert.equal(tab.status(), 'returned');
  const before = tab.run('hdState.prove.events.length');
  tab.run("hdState.machines['NS-LT-0122'].printers = ['Changed after the return']; hdProveEvent('kb_search', { value:'new search' }); hdSave()");
  const again = await openTab(null, { local });
  assert.equal(again.status(), 'returned');
  assert.equal(again.run('hdState.prove.events.length'), before + 1, 'the new search is kept');
  assert.deepEqual([...again.run("hdState.machines['NS-LT-0122'].printers")], ['Changed after the return']);
  assert.ok(first);
}

// The student's computer clock is behind the server's, so writing done after
// the return is stamped older than the returned attempt. It still stays: on a
// reload, and when Submit is the first thing to hear of the return.
async function testASlowClockNeverLosesNewWriting() {
  await submittedAndReturned();
  const local = store();
  const tab = await openTab(null, { local });
  tab.run("hdState.prove.userReply = 'Newer reply.'; hdProveEdited(); hdState.prove.editedAt = '2020-01-01T00:00:00.000Z'; hdSave()");
  const again = await openTab(null, { local });
  assert.equal(again.status(), 'returned');
  assert.equal(again.run('hdState.prove.userReply'), 'Newer reply.', 'a reload keeps the new writing');
  again.run("delete hdState.prove.freshFor; hdProveSubmitClick()");
  await flush();
  assert.equal(again.run('hdState.prove.userReply'), 'Newer reply.', 'the Submit click keeps it too');
  assert.equal(db.attempts.length, 1, 'the click that learned of the return sent nothing');
  // The resubmission carries the new writing; the server's attempt keeps its own.
  again.run("hdProveEvent('kb_search', { value:'checked again' })");
  again.run('hdProveSubmitClick()');
  await flush();
  assert.equal(db.attempts.length, 2, 'a new row, not an overwrite');
  assert.equal(db.attempts[0].result.userReply, 'Hello Evan.', 'the earlier attempt is not overwritten');
  assert.equal(db.attempts[1].result.userReply, 'Newer reply.', 'the sent package carries the new reply');
}

// A returned attempt can't be sent again with nothing done: its log was
// cleared, so Submit waits for one recorded action.
async function testAReturnedAttemptNeedsAnActionBeforeResubmit() {
  await submittedAndReturned();
  const tab = await openTab(null, { local: store() });
  assert.deepEqual([...tab.run('hdProveMissing()')], ['Work the ticket again: your earlier actions were cleared']);
  assert.equal(tab.submitState().enabled, false);
  tab.run('hdProveSubmit()');
  await flush();
  assert.equal(db.attempts.length, 1, 'nothing is sent');
  tab.run("hdState.prove.events.push({ type:'ticket_arrived' })");
  assert.equal(tab.submitState().enabled, false, 'a ticket arriving is not the student\'s action');
  tab.run("hdProveEvent('kb_search', { value:'checked again' })");
  assert.equal(tab.submitState().enabled, true);
  tab.run('hdProveSubmit()');
  await flush();
  assert.equal(db.attempts.length, 2);
}

// A simulator tab opened before 2026-11-20 sends no assignment or close: the
// portal still accepts its work.
function testOldSimulatorPackageStillSaves() {
  const old = {
    version: 1, kind: 'hdesk-prove', moduleKey: 'its-01', labKey: LAB, rubricVersion: 'hdesk-its-01-prove-v2', ticketId: 'HD-2125', startedAt: '2026-11-19T10:00:00Z',
    fields: PRESET, diagnosis: 'd', steps: [], stepTexts: [], decision: 'Resolve', resolutionNote: 'r', userReply: 'u', workNotes: ['n'], commands: [], events: [], machine: {},
  };
  const { work } = prun('itsCleanProveWork')(old, 'its-01', LAB);
  assert.ok(work, 'accepted');
  assert.equal(work.noteIsResolution, false);
  assert.equal(work.assignedTo, '');
  assert.equal(work.ticketState, '');
  assert.deepEqual([...work.workNotes], ['n']);
  const cleaned = prun('itsCleanProveWork')({ ...old, noteIsResolution: 'yes', assignedTo: 'x'.repeat(99), ticketState: 7 }, 'its-01', LAB).work;
  assert.equal(cleaned.noteIsResolution, false, 'only a real true');
  assert.equal(cleaned.assignedTo.length, 40);
  assert.equal(cleaned.ticketState, '');
}

function testPrefillCarriesOnlyTheStudentsOwnWork() {
  const work = prun('itsProvePrefillWork')({
    completed_at: '2026-10-30T12:00:00Z', score: 88, official_grade: { official_score: 88 }, feedback: ['x'],
    result: { kind: 'hdesk-prove', ticketId: 'HD-2125', fields: { category: 'c', type: 't', priority: 'P1', extra: 'no' }, diagnosis: 'd', steps: ['s1'], decision: 'Resolve', resolutionNote: 'r', userReply: 'u', workNotes: ['n'],
      official_score: 88, competency_scores: [1], answerKey: 'no', expectedDiagnosis: 'no', events: [{ type: 'x' }], machine: { a: 1 } },
  });
  // No events and no password flags: a returned attempt earns those again.
  assert.deepEqual(Object.keys(work).sort(), ['assignedTo', 'completedAt', 'decision', 'diagnosis', 'fields', 'machine', 'resolutionCode', 'resolutionNote', 'steps', 'ticketId', 'ticketState', 'userReply', 'workNotes']);
  assert.deepEqual(Object.keys(work.fields).sort(), ['category', 'priority', 'type']);
  assert.deepEqual({ ...work.machine }, { a: 1 });
  assert.equal(work.assignedTo, '', 'an attempt from before the assignment was recorded');
  assert.equal(prun('itsProvePrefillWork')({ completed_at: 'x', result: { kind: 'other', fields: {} } }), null, 'only a Prove It package');
  assert.equal(prun('itsProvePrefillWork')({ result: { kind: 'hdesk-prove', fields: {} } }), null, 'only a submitted attempt');
}

async function testNewerBrowserDraftIsKept() {
  await submittedAndReturned();
  const local = store();
  const tab = await openTab(null, { local });
  await new Promise((resolve) => setTimeout(resolve, 5));
  tab.run("hdProveText('userReply', 'My newer draft.')");
  const again = await openTab(null, { local });
  assert.equal(again.status(), 'returned');
  assert.equal(again.run('hdState.prove.userReply'), 'My newer draft.', 'typed after the attempt, so it stays');
}

// A draft this browser held while another one submitted: the course page said
// "waiting", so the server's attempt replaces it once that one is returned.
async function testDraftOlderThanTheAttemptIsReplaced() {
  await submittedAndReturned();
  const local = store();
  const old = await openTab(null, { local });
  old.run("hdProveText('userReply', 'An old draft.')");
  const returned = { reviewed_at: db.attempts[0].reviewed_at, redo_requested: true };
  Object.assign(db.attempts[0], { reviewed_at: null, redo_requested: false });
  assert.equal((await openTab(null, { local })).status(), 'waiting');
  Object.assign(db.attempts[0], returned);
  const again = await openTab(null, { local });
  assert.equal(again.run('hdState.prove.userReply'), 'Hello Evan.', 'the attempt on the server is newer');
}

async function testNoPrefillUnlessReturnedOrForAnotherStudent() {
  await submittedAndReturned();
  db.attempts[0].redo_requested = false;
  db.attempts[0].reviewed_at = null;
  const waiting = await openTab(null, { local: store() });
  assert.equal(waiting.status(), 'waiting');
  assert.equal(waiting.run('hdState.prove.userReply'), '', 'a waiting attempt reopens nothing');
  Object.assign(db.attempts[0], { reviewed_at: new Date().toISOString(), redo_requested: true });
  const other = hdUser({ userId: 'user-other', email: 'other@test.invalid' });
  const link = bridge();
  const tab = sim({ student: studentOf(other), opener: link, local: store() });
  await flush();
  assert.equal(tab.run('hdState.prove.userReply'), '', 'the signed-in student is someone else, so nothing comes back');
  assert.notEqual(tab.status(), 'returned');
}

// A returned attempt from v1 (its own fields, v1 step ids) reopens with the
// pre-set fields and no steps; its writing comes back.
async function testReturnedV1AttemptReopensOnTheCurrentTicket() {
  await submittedAndReturned();
  db.attempts[0].result = { ...db.attempts[0].result, rubricVersion: 'hdesk-its-01-prove-v1', fields: { category: 'Incident', type: 'Printer', priority: 'P2' }, steps: ['p1', 'p3'], stepTexts: ['a', 'b'] };
  const tab = await openTab(null, { local: store() });
  assert.equal(tab.status(), 'returned');
  assert.deepEqual({ ...tab.run('hdState.prove.fields') }, PRESET);
  assert.equal(tab.run('hdState.prove.steps.length'), 0);
  assert.notEqual(tab.run('hdState.prove.userReply'), '', 'the writing comes back');
}

// The words searched and the screen actions reach the instructor; nothing else new.
async function testSearchesAndActionsReachTheInstructor() {
  resetWorld();
  const tab = await openTab();
  fill(tab);
  tab.byId.set('hd-kb-input', { value: 'admin rights' });
  tab.run("hdKbSearch({ preventDefault() {} }, 'HD-2125'); hdKbOpen('HD-2125', 'KB-0058')");
  tab.run("hdSettingsScan(); hdSettingsAddPrinter('NS-LT-0122', '\\\\\\\\NS-PRINT01\\\\NS-FIN-PRN01')");
  tab.run('hdProveSubmit()');
  await flush();
  const { result } = db.attempts[0];
  assert.deepEqual(result.events.filter((e) => e.type === 'kb_search').map((e) => e.value), ['admin rights']);
  assert.deepEqual(result.events.filter((e) => e.type === 'action_taken').map((e) => [e.label, e.computer]), [['Added NS-FIN-PRN01 from Settings › Printers & scanners › Add device', 'NS-LT-0122']]);
  assert.ok(result.machine.printers.includes('\\\\NS-PRINT01\\NS-FIN-PRN01'));
  const panel = prun('itsProveReviewPanel')(savedRow(result));
  assert.match(panel, /Knowledge base searches<\/h4>\s*<ul[^>]*><li>“admin rights”<\/li><\/ul>/);
  assert.match(panel, /Actions in the simulator<\/h4>\s*<ul[^>]*><li>Added NS-FIN-PRN01 from Settings › Printers &amp; scanners › Add device \(on NS-LT-0122\)<\/li><\/ul>/);
  assert.match(panel, /KB-0058 · Local administrator rights on managed devices/, 'the article opened');
  // An attempt with neither says so.
  const none = prun('itsProveReviewPanel')(savedRow({ ...result, events: [] }));
  assert.match(none, /Knowledge base searches<\/h4>\s*<p[^>]*>None recorded\.<\/p>/);
  assert.match(none, /Actions in the simulator<\/h4>\s*<p[^>]*>None recorded\.<\/p>/);
}

// A v1 attempt (submitted before the Module 1 rework) that was returned and is
// resubmitted from today's simulator is saved under the current rubric version,
// so automatic scoring (keyed by rubric version) can score it.
async function testReturnedV1AttemptResubmitsUnderV2() {
  await submittedAndReturned();
  Object.assign(db.attempts[0], { rubric_version: 'hdesk-its-01-prove-v1' });
  db.attempts[0].result = { ...db.attempts[0].result, rubricVersion: 'hdesk-its-01-prove-v1', fields: { category: 'Incident', type: 'Printer', priority: 'P2' }, steps: ['p1'], stepTexts: ['An earlier step'] };
  const tab = await openTab(null, { local: store() });
  assert.equal(tab.status(), 'returned');
  fill(tab);
  tab.run('hdProveSubmit()');
  await flush();
  assert.equal(db.attempts.length, 2, 'the resubmission is a new row');
  const row = db.attempts[1];
  assert.equal(row.rubric_version, 'hdesk-its-01-prove-v2', 'the row records the current rubric version');
  assert.equal(row.result.rubricVersion, 'hdesk-its-01-prove-v2', 'and so does the saved work');
  assert.deepEqual({ ...row.result.fields }, PRESET);
}

async function testPrefillDropsValuesTheTicketNoLongerOffers() {
  await submittedAndReturned();
  db.attempts[0].result = { ...db.attempts[0].result, diagnosis: 'A retired option', steps: ['gone'], ticketId: 'HD-2125' };
  const tab = await openTab(null, { local: store() });
  assert.equal(tab.run('hdState.prove.diagnosis'), '');
  assert.equal(tab.run('hdState.prove.steps.length'), 0);
  assert.equal(tab.submitState().enabled, false, 'Submit asks for what is missing');
  db.attempts[0].result = { ...db.attempts[0].result, ticketId: 'HD-9999' };
  const otherTicket = await openTab(null, { local: store() });
  assert.equal(otherTicket.run('hdState.prove.userReply'), '', 'a package for another ticket prefills nothing');
}

// Submit confirms with the server's attempt count. Cancel sends no work.
async function testConfirmUsesTheServerAttemptAndCancelSendsNothing() {
  resetWorld();
  const tab = await openTab();
  fill(tab);
  const asked = [];
  tab.ctx.confirm = (text) => { asked.push(text); return false; };
  tab.run('hdProveSubmitClick()');
  await flush();
  assert.deepEqual(asked, ['Submit attempt 1? You can’t edit after this.']);
  assert.equal(db.attempts.length, 0, 'cancel writes nothing');
  assert.ok(!tab.opener.sent.some((m) => m.data.type === 'mnt-prove-submit'), 'cancel sends no work');
  assert.equal(tab.submitState().enabled, true);
  assert.equal(tab.run('hdProveBanner()'), '', 'no banner before the server has the work');
  const answer = portal.supabaseResponder;
  portal.supabaseResponder = (call) => (call.columns === 'id, superseded_at' ? { data: null, error: { message: 'network' } } : answer(call));
  tab.run('hdProveSubmitClick()');
  await flush();
  assert.equal(asked[1], 'Submit this attempt? You can’t edit after this.', 'no guessed number');
  portal.supabaseResponder = answer;
  db.failRead = true;
  tab.run('hdProveSubmitClick()');
  await flush();
  assert.equal(asked.length, 2, 'no confirm when the course page cannot be reached for the status');
  db.failRead = false;
  tab.ctx.confirm = () => true;
  tab.run('hdProveSubmitClick()');
  await flush();
  assert.equal(db.attempts.length, 1);
  assert.match(tab.view(), /hd-prove-banner[\s\S]*Back to Module 1</);
  // Every Prove It names its own module, as the portal numbers them.
  const modules = prun(`PROGRAMS.find((p) => p.slug === 'it-support').modules`);
  Object.entries(modules).forEach(([key, module]) => {
    tab.run(`HD_PROVE.moduleKey = '${key}'`);
    assert.equal(tab.run('hdModuleNumberForNotice()'), module.number, key);
  });
}

// The course page's "back from the lab" message follows only a saved attempt.
async function testReturnMessageOnlyAfterASave() {
  resetWorld();
  const real = portal.itsAnnounceLabReturn;
  const said = [];
  portal.itsAnnounceLabReturn = (source) => said.push(source);
  try {
    const tab = await openTab();
    fill(tab);
    db.failInsert = 'network';
    tab.run('hdProveSubmit()');
    await flush();
    assert.deepEqual(said, [], 'no message on a failed save');
    db.failInsert = null;
    tab.run('hdProveSubmit()');
    await flush();
    assert.deepEqual(said, ['mnt-prove-submit']);
  } finally { portal.itsAnnounceLabReturn = real; }
  const message = prun('itsReturnMessage');
  assert.equal(message('mnt-coach-complete', 'Lab 1.6', 'Practice tickets'), 'Lab 1.6 complete. Next: Practice tickets');
  assert.doesNotMatch(message('mnt-prove-submit', 'Prove It', 'x'), /complete|Next:/);
}

// The click can be the first this page hears of a return (its load check
// failed). The log is cleared then, so nothing is sent on that click.
async function testClickThatLearnsOfAReturnSendsNothing() {
  await submittedAndReturned();
  db.failRead = true;
  const tab = await openTab();
  db.failRead = false;
  fill(tab);
  const asked = [];
  tab.ctx.confirm = (text) => { asked.push(text); return true; };
  tab.run('hdProveSubmitClick()');
  await flush();
  assert.deepEqual(asked, [], 'no confirm on the click that cleared the log');
  assert.equal(db.attempts.length, 1);
  assert.equal(tab.status(), 'returned');
}

// Opening a submitted, ungraded Prove It shows the pop-up instead of the lab.
async function testSubmittedProveItDoesNotOpen() {
  resetWorld();
  const local = store();
  const first = await openTab(null, { local });
  fill(first);
  assert.equal(first.byId.size, 0, 'no pop-up while working');
  first.run('hdProveSubmit()');
  await flush();
  // Straight after submitting, reload with no course page to ask: only the
  // server's answer shows the pop-up, so the lab is held (not editable, never
  // "submitted") and says to reopen it from the course page.
  let shown = null;
  const closed = await openTab(null, { local, noOpener: true, onAppend: (el) => { shown = el; } });
  assert.equal(shown, null, 'no pop-up from this browser\'s mark alone');
  assert.equal(closed.run('hdProveLocked()'), true, 'held: a still-waiting attempt stays uneditable');
  closed.run("hdProveText('userReply', 'Typed while held.')");
  assert.equal(closed.run('hdState.prove.userReply'), 'Hello Evan.');
  assert.doesNotMatch(closed.view(), /Submitted for faculty review/, 'held is not submitted');
  assert.match(closed.submitState().note, /Your course page is closed.*Reopen the Prove It from your course page/);
  shown = null;
  const again = await openTab(null, { local, onAppend: (el) => { shown = el; } });
  assert.match(shown.innerHTML, />Your Module 1 Prove It Has Been Submitted for Grading<\/h2>[\s\S]*>Return to Module<\/a>/);
  assert.equal(again.status(), 'waiting');
  assert.equal(again.run('hdState.prove.waiting'), true, 'the mark is saved');
  // Returned since, and the check fails: the stale mark shows no pop-up and
  // the lab stays held; Submit asks again, and the returned attempt opens.
  Object.assign(db.attempts[0], { reviewed_at: new Date().toISOString(), redo_requested: true });
  db.failRead = true;
  shown = null;
  const failed = await openTab(null, { local, onAppend: (el) => { shown = el; } });
  db.failRead = false;
  assert.equal(shown, null, 'no "submitted" pop-up on a returned attempt');
  assert.equal(failed.status(), 'unknown');
  assert.equal(failed.run('hdProveLocked()'), true, 'held until the server answers');
  assert.doesNotMatch(failed.view(), /Submitted for faculty review/);
  const state = failed.submitState();
  assert.equal(state.enabled, true, 'Submit stays on, to ask again');
  assert.match(state.note, /couldn.t reach the server/);
  failed.run('hdProveSubmitClick()');
  await flush();
  assert.equal(failed.status(), 'returned');
  assert.equal(failed.run('hdProveLocked()'), false, 'the returned attempt opens');
  assert.equal(db.attempts.length, 1, 'the click that learned of the return sent nothing');
}

// A reload of a submitted attempt is held while its status check runs (the
// saved mark), with no "submitted" text, and opens again when it was returned.
async function testReloadIsHeldWhileTheCheckRuns() {
  const user = resetWorld();
  const local = store();
  const first = await openTab(null, { local });
  fill(first);
  first.run('hdProveSubmit()');
  await flush();
  assert.equal(first.run('hdState.prove.waiting'), true);
  Object.assign(db.attempts[0], { reviewed_at: new Date().toISOString(), redo_requested: true });
  const tab = sim({ student: studentOf(user), opener: bridge(), local });
  assert.equal(tab.status(), 'checking');
  assert.equal(tab.run('hdProveLocked()'), true, 'held while the check runs');
  tab.run("hdProveText('userReply', 'Typed during the check.')");
  assert.equal(tab.run('hdState.prove.userReply'), 'Hello Evan.', 'no edit while held');
  assert.doesNotMatch(tab.view(), /Submitted for faculty review/, 'held is not submitted');
  assert.equal(tab.submitState().note, 'Checking your attempt…');
  await flush();
  assert.equal(tab.status(), 'returned');
  assert.equal(tab.run('hdProveLocked()'), false, 'a returned attempt opens');
  assert.equal(tab.run('hdState.prove.waiting'), false, 'and the mark is cleared');
  // A browser with no mark is never held by the check.
  const fresh = sim({ student: studentOf(user), opener: bridge(), local: store() });
  assert.equal(fresh.status(), 'checking');
  assert.equal(fresh.run('hdProveLocked()'), false);
  await flush();
}

// The attempt-number check can go unanswered: no confirm and nothing sent,
// Submit comes back on, and the note says the check didn't answer.
async function testUnansweredAttemptCheckLetsSubmitTryAgain() {
  resetWorld();
  const tab = await openTab();
  fill(tab);
  const asked = [];
  tab.ctx.confirm = (text) => { asked.push(text); return true; };
  const send = tab.opener.postMessage;
  tab.opener.postMessage = () => {};
  tab.run('hdProveSubmitClick()');
  assert.equal(tab.submitState().note, 'Checking your attempt…');
  tab.fireTimers();
  assert.deepEqual(asked, [], 'no confirm without the server\'s attempt number');
  assert.equal(db.attempts.length, 0, 'nothing sent');
  const state = tab.submitState();
  assert.equal(state.enabled, true, 'Submit is on again');
  assert.match(state.note, /didn.t reply to the attempt check, so nothing was sent.*Press Submit to try again/);
  assert.doesNotMatch(state.note, FEEDBACK_WORDS);
  tab.opener.postMessage = send;
  tab.run('hdProveSubmitClick()');
  await flush();
  assert.deepEqual(asked, ['Submit attempt 1? You can’t edit after this.'], 'the next press asks with the server\'s number');
  assert.equal(db.attempts.length, 1);
}

// The screen a reload lands on is not an opening, while the status check runs
// or when its answer redraws it, with or without a course page: a returned
// attempt's Resubmit stays off. A move to a screen after that is recorded.
async function testReloadOnAScreenIsNotNewWork() {
  const { user } = await submittedAndReturned();
  const local = store();
  await openTab(null, { local });
  const kb = "VIEWS['helpdesk/knowledge-base']()";
  const hash = '#/helpdesk/knowledge-base';
  const tab = sim({ student: studentOf(user), opener: bridge(), local, hash });
  assert.equal(tab.status(), 'checking');
  tab.run(kb);
  await flush();
  assert.equal(tab.status(), 'returned');
  tab.run(kb);
  assert.deepEqual([...tab.run('hdState.prove.opened')], [], 'the reload screen is not recorded');
  assert.deepEqual([...tab.run('hdProveMissing()')], ['Work the ticket again: your earlier actions were cleared']);
  // No course page: the check fails at once, before the first draw.
  const alone = sim({ student: studentOf(user), opener: null, local, hash });
  assert.equal(alone.status(), 'unknown');
  alone.run(kb);
  assert.deepEqual([...alone.run('hdState.prove.opened')], [], 'not recorded with no course page either');
  // Another screen is recorded, and the reload screen after a move.
  tab.run("VIEWS['helpdesk/directory']()");
  assert.deepEqual([...tab.run('hdState.prove.opened')], ['screen:helpdesk/directory'], 'another screen is');
  tab.run(kb);
  assert.deepEqual([...tab.run('hdState.prove.opened')], ['screen:helpdesk/directory'], 'the reload screen still is not, before a move');
  tab.hashchange();
  tab.run(kb);
  assert.deepEqual([...tab.run('hdState.prove.opened')], ['screen:helpdesk/directory', 'screen:helpdesk/knowledge-base'], 'and so is going back to it');
  assert.equal(tab.submitState().enabled, true);
  // A first attempt that launches on a screen records it as usual.
  resetWorld();
  const first = sim({ student: studentOf(signedIn), opener: bridge(), local: store(), hash });
  first.run(kb);
  await flush();
  assert.deepEqual([...first.run('hdState.prove.opened')], ['screen:helpdesk/knowledge-base']);
}

const tests = [
  testSubmittedProveItDoesNotOpen,
  testReloadIsHeldWhileTheCheckRuns, testUnansweredAttemptCheckLetsSubmitTryAgain, testReloadOnAScreenIsNotNewWork,
  testClickThatLearnsOfAReturnSendsNothing,
  testReturnMessageOnlyAfterASave,
  testConfirmUsesTheServerAttemptAndCancelSendsNothing,
  testSubmitTurnsOnFromCompletenessOnly, testConfirmedSaveOnlyAfterTheServerHasTheRow, testOneWorkNoteIsTheResolution, testOlderDraftKeepsItsAssignmentAndNotes, testReturnedKeepsTheLaptopNotTheLog, testReloadKeepsActionsTakenAfterTheReturn, testASlowClockNeverLosesNewWriting, testAReturnedAttemptNeedsAnActionBeforeResubmit, testOldSimulatorPackageStillSaves,
  testReloadTakesTheLockFromTheServer, testFailuresKeepWorkAndShowNoSuccess, testSimulatorOnlyAcceptsItsOwnReply, testPortalRefusals,
  testOneWaitingAttempt, testReturnedReopensForOneResubmission, testReturnedPrefillsFromTheLastAttemptOnAnotherBrowser, testPrefillCarriesOnlyTheStudentsOwnWork,
  testNewerBrowserDraftIsKept, testDraftOlderThanTheAttemptIsReplaced, testNoPrefillUnlessReturnedOrForAnotherStudent, testPrefillDropsValuesTheTicketNoLongerOffers,
  testReturnedV1AttemptReopensOnTheCurrentTicket, testReturnedV1AttemptResubmitsUnderV2, testSearchesAndActionsReachTheInstructor,
  testInstructorReadsPlainText, testTypedPasswordReachesTheInstructorAsAFlag, testWrittenPasswordReachesTheInstructorAsAFlag, testModuleOnePage,
];
(async () => {
  let failed = 0;
  for (const test of tests) {
    try { await test(); console.log(`ok   ${test.name}`); } catch (error) { failed += 1; console.error(`FAIL ${test.name}\n${error.stack}`); }
  }
  if (failed) { console.error(`${failed} of ${tests.length} failed`); process.exit(1); }
  console.log(`all ${tests.length} passed`);
})();
