// Help Desk Learn It engine (portal/it-support-learn-engine.js), 2026-12-26:
//
//   A. The tasks-left box in "Your Modules": every module not passed shows
//      "N Tasks to Complete:" and one chip per part, counted from that
//      module's own steps and the student's saved work. Module 12 counts from
//      its own page's rows (its12TasksLeft). Passed modules show no box.
//   B. The Prove It lock: a module's Prove It opens only when every Practice It
//      step is done or submitted. Submitted, returned and passed Prove Its never
//      lock again; staff and an admin override never see the lock; Module 1's
//      Start Here lock comes first. A Prove It draft is kept while locked.
//
// The portal runs in tests/portal-vm.js. Synthetic data only.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
run('HdeskLearn.random = () => 0.999999');
ctx.render = () => {};

const HD = run("PROGRAMS.find((p) => p.slug === 'it-support')");
const engine = (key) => run(`HdeskLearn.get('${key}')`);
const page = (number) => run(`MODULE_LABS['it-support/${number}']`);
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const sent = (at = '2026-12-20T10:00:00Z') => ({ completedAt: at, reviewedAt: null, redoRequested: false, supersededAt: null });
const stepsOf = (key) => engine(key).config.steps;
const practiceKeys = (key) => stepsOf(key).filter((step) => step.section === 'practice').map((step) => step.labKey);
const proveKey = (key) => engine(key).config.prove.labKey;
const M1_STATE = run('ITS01_STATE_ID');
const AUP = run('ITS01_AUP_VERSION');
const startDone = { aupReadVersion: AUP, aupAcknowledged: true, aupVersion: AUP, orientationCheckCompleted: true };

function hdUser(extra = {}) {
  return {
    userId: 'user-tasks-left', email: 'tasks-left@test.invalid', trackCode: 'HDESK',
    enrollments: [{ programSlug: 'it-support', status: 'active', accessMode: 'full' }],
    remoteModuleProgress: {}, remoteVerifiedModuleProgress: {}, remoteModuleDetail: {},
    latestLabAttemptByKey: {}, openLabRedoFeedbackByLabKey: {}, openLabRedosByModuleKey: {}, remoteCaseState: {},
    ...extra,
  };
}
function fresh() {
  ctx.supabaseCalls.length = 0;
  ctx.supabaseResponder = () => ({ data: null, error: null });
  ctx.localStorage.clear();
  ['its-01', 'its-10', 'its-02'].forEach((key) => { const m = engine(key); m.screen = null; m.player = null; m.loadedFor = null; });
}
const withAttempts = (pairs, extra = {}) => hdUser({ latestLabAttemptByKey: Object.fromEntries(pairs), ...extra });

// The tasks-left box of one module in a Your Modules list: its words, or null.
function box(list, key) {
  const match = new RegExp(`<div class="hdl-tasks" id="[a-z0-9]+-tasks-${key}">([\\s\\S]*?)</div>`).exec(list);
  return match ? text(match[1]) : null;
}
const homeRow = (html, target) => {
  const match = new RegExp(`<a class="hdl-row is-(\\w+)" href="[^"]*" data-hdl-go="${target}">([\\s\\S]*?)</a>`).exec(html);
  assert.ok(match, `a row for ${target}`);
  return { look: match[1], text: text(match[2]) };
};
// The Prove It screen as the student would open it (a link, a saved place or a click).
function proveScreen(key, number, user) {
  page(number).view(user, HD);
  engine(key).screen = 'prove';
  const html = page(number).view(user, HD);
  const stillOpen = engine(key).screen === 'prove';
  engine(key).screen = null;
  return { html, open: stillOpen && /Before You Start|data-its-lab-status/.test(html) && /Prove It · Graded by Your Instructor/.test(html) };
}

/* -------------------------------------------------- A. the tasks-left box */

// Module 2 with all six lessons done.
const M2_READINGS = Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`its-10-reading-${n}`, 'x']));

function testCounts() {
  fresh();
  const user = hdUser({ remoteVerifiedModuleProgress: { 'its-01': true } });
  // Module 2 started: Lesson 2.1 done.
  user.remoteCaseState = { 'its-10': { 'its-10-readings-v1': { readings: { 'its-10-reading-1': '2026-12-20T10:00:00Z' } } } };
  page(2).view(user, HD);
  const list = engine('its-10').moduleList(user, HD);
  // Passed: no box.
  assert.equal(box(list, 'its-01'), null, 'a passed module shows no box');
  assert.doesNotMatch(list, /aria-describedby="its10-tasks-its-01"/);
  // Started (the module open): its real steps.
  assert.equal(box(list, 'its-10'), '10 Tasks to Complete: Learn It · 7 left Practice It · 2 left Prove It · 1 left');
  assert.match(list, /<a class="hdl-mod is-current" href="#\/program\/it-support\/module\/2" aria-current="page" aria-describedby="its10-tasks-its-10">/);
  // Not started and locked (Module 3): every step, and the row takes keyboard focus.
  const m3 = stepsOf('its-11');
  assert.equal(box(list, 'its-11'), `${m3.length} Tasks to Complete: Learn It · ${m3.filter((s) => s.section === 'learn').length} left Practice It · 2 left Prove It · 1 left`);
  assert.match(list, /<span class="hdl-mod" tabindex="0" aria-describedby="its10-tasks-its-11">/);
  // Module 4: counted from its own steps (four labs).
  assert.match(box(list, 'its-02'), /Practice It · 4 left/);
  // Module 12: its own page rows, no Practice It chip.
  assert.equal(box(list, 'its-12'), '4 Tasks to Complete: Learn It · 3 left Prove It · 1 left');
  // No line about instructor approval anywhere in a box.
  assert.doesNotMatch(list.match(/<div class="hdl-tasks"[\s\S]*?<\/div>/g).join(''), /approv|instructor/i);
}

function testOneTaskAndDone() {
  fresh();
  // Module 2: every lesson and both checks done, both labs submitted; only the Prove It left.
  const user = withAttempts(practiceKeys('its-10').map((key) => [key, sent()]), { remoteVerifiedModuleProgress: { 'its-01': true } });
  user.remoteCaseState = { 'its-10': {
    'its-10-readings-v1': { readings: M2_READINGS },
    [run('ITS10_STATE_ID')]: { checkCompleted: true, aplusCore2CheckCompleted: true },
  } };
  // Counted from another module's page: a read-only copy of Module 2's saved state.
  const list = engine('its-02').moduleList(user, HD);
  assert.equal(box(list, 'its-10'), '1 Task to Complete: Learn It · Done Practice It · Done Prove It · 1 left');
  assert.match(list, /<li class="hdl-task is-done"><i class="ri-check-line" aria-hidden="true"><\/i> Learn It · Done<\/li>/);
  // Submitted and waiting: not a task left.
  user.latestLabAttemptByKey[proveKey('its-10')] = sent();
  assert.equal(box(engine('its-02').moduleList(user, HD), 'its-10'), '0 Tasks to Complete: Learn It · Done Practice It · Done Prove It · Done');
  // Returned: a task again.
  user.latestLabAttemptByKey[proveKey('its-10')] = { ...sent(), redoRequested: true };
  assert.match(box(engine('its-02').moduleList(user, HD), 'its-10'), /^1 Task to Complete:.*Prove It · 1 left$/);
}

// Module 1 counted from Module 2's page, with its own page never loaded: Start
// Here is read from the saved copy, not from Module 1's empty page state.
function testModuleOneFromAnotherPage() {
  fresh();
  run('its01State = null');
  const user = withAttempts([[proveKey('its-01'), sent()]], { remoteCaseState: { 'its-01': { [M1_STATE]: startDone } } });
  page(2).view(user, HD);
  const steps = stepsOf('its-01');
  assert.equal(box(engine('its-10').moduleList(user, HD), 'its-01'),
    `${steps.filter((s) => s.section !== 'prove').length - 1} Tasks to Complete: Learn It · ${steps.filter((s) => s.section === 'learn').length - 1} left Practice It · 2 left Prove It · Done`, 'Start Here counts as done');
}

// Drawing the list loads no other module: no save, no "opened" mark.
function testListWritesNothing() {
  fresh();
  const opened = [];
  const original = ctx.markModuleContentOpened;
  ctx.markModuleContentOpened = (user, program, key) => opened.push(key);
  try {
    const user = hdUser({ remoteVerifiedModuleProgress: { 'its-01': true } });
    page(2).view(user, HD);
    opened.length = 0;
    ctx.supabaseCalls.length = 0;
    engine('its-10').moduleList(user, HD);
    assert.deepEqual(opened, [], 'no module marked opened');
    assert.equal(ctx.supabaseCalls.filter((c) => c.op !== 'select').length, 0, 'no database write');
  } finally {
    ctx.markModuleContentOpened = original;
  }
}

// Module 12 counted from another page, with this browser holding a lesson
// date the server doesn't have yet: counted, and nothing is saved or resent.
function testModuleTwelveReadOnly() {
  fresh();
  run('its12State = null; its12User = null');
  const user = hdUser({ remoteVerifiedModuleProgress: { 'its-01': true } });
  const LabRuntime = run('LabRuntime');
  const key = LabRuntime.storageKey('its-12-readings-v1', user);
  const local = JSON.stringify({ labId: 'its-12-readings-v1', anonymousStudentId: LabRuntime.anonymousStudentId(user), readings: { 'its-12-reading-1': '2026-12-20T10:00:00Z' } });
  ctx.localStorage.setItem(key, local);
  page(2).view(user, HD);
  ctx.supabaseCalls.length = 0;
  const list = engine('its-10').moduleList(user, HD);
  LabRuntime.flushAllCaseStateWrites();
  assert.equal(box(list, 'its-12'), '3 Tasks to Complete: Learn It · 2 left Prove It · 1 left');
  assert.equal(ctx.supabaseCalls.filter((c) => c.op !== 'select').length, 0, 'no database write');
  assert.equal(ctx.localStorage.getItem(key), local, 'this browser’s copy is untouched');
}

// The sign-in read of the lab attempts failed: nothing is known, so nothing
// locks, and a returned student still sees Reopen.
function testFailedAttemptReadNeverLocks() {
  fresh();
  const user = hdUser({ remoteVerifiedModuleProgress: { 'its-01': true }, labAttemptsLoaded: false });
  assert.notEqual(homeRow(page(2).view(user, HD), 'its10-prove-it').look, 'locked');
  fresh();
  const loaded = hdUser({ remoteVerifiedModuleProgress: { 'its-01': true }, labAttemptsLoaded: true });
  assert.equal(homeRow(page(2).view(loaded, HD), 'its10-prove-it').look, 'locked');
}

// A second student signing in without a reload sees their own counts.
function testSecondStudent() {
  fresh();
  const first = hdUser({ remoteVerifiedModuleProgress: { 'its-01': true } });
  first.remoteCaseState = { 'its-10': { 'its-10-readings-v1': { readings: { 'its-10-reading-1': 'x', 'its-10-reading-2': 'x' } } } };
  page(2).view(first, HD);
  assert.match(box(engine('its-10').moduleList(first, HD), 'its-10'), /Learn It · 6 left/);
  const second = hdUser({ userId: 'user-tasks-left-2', email: 'tasks-left-2@test.invalid', remoteVerifiedModuleProgress: { 'its-01': true } });
  page(2).view(second, HD);
  assert.match(box(engine('its-10').moduleList(second, HD), 'its-10'), /Learn It · 8 left/);
}

/* ---------------------------------------------------- B. the Prove It lock */

function testNoLabDone() {
  fresh();
  const user = hdUser({ remoteVerifiedModuleProgress: { 'its-01': true } });
  const home = page(2).view(user, HD);
  const row = homeRow(home, 'its10-prove-it');
  assert.equal(row.look, 'locked');
  assert.equal(row.text, '2.11 · Assessment Lab Finish Lab 2.9 and Lab 2.10 to unlock your Prove It. Locked');
  assert.match(home, /title="Finish Lab 2\.9 and Lab 2\.10 to unlock your Prove It\."><a class="hdl-node-link" href="[^"]*" data-hdl-go="its10-prove-it" aria-label="Step 2\.11, Prove It: Assessment Lab, Locked\. Finish Lab 2\.9 and Lab 2\.10 to unlock your Prove It\."><span class="hdl-circle" aria-hidden="true"><i class="ri-lock-line"><\/i><\/span>/);
  // The screen and its Start button stay closed, even from a direct link or saved place.
  const screen = proveScreen('its-10', 2, user);
  assert.equal(screen.open, false);
  assert.doesNotMatch(screen.html, /\?prove=its-10/, 'no Start link anywhere');
  // Asked for: Module Home says why, with a way to the first open lab.
  assert.match(screen.html, /<section class="hdl-card hdl-lock" data-hdl-lock tabindex="-1" role="alert">[\s\S]*Finish Lab 2\.9 and Lab 2\.10 to unlock your Prove It\.[\s\S]*data-hdl-go="its10-lab-2-1">Go to 2\.9 · Guided Lab<\/a>/);
  // The notice speaks once: the next draw has no alert.
  assert.doesNotMatch(page(2).view(user, HD), /data-hdl-lock/);
}

function testOneLabLeftAndUpNext() {
  fresh();
  const [guided, practice] = practiceKeys('its-10');
  const user = withAttempts([[guided, sent()]], { remoteVerifiedModuleProgress: { 'its-01': true } });
  user.remoteCaseState = { 'its-10': {
    'its-10-readings-v1': { readings: M2_READINGS },
    [run('ITS10_STATE_ID')]: { checkCompleted: true, aplusCore2CheckCompleted: true },
  } };
  const home = page(2).view(user, HD);
  assert.match(homeRow(home, 'its10-prove-it').text, /Finish Lab 2\.10 to unlock your Prove It\./);
  // Up Next is Lab 2.10, and says the Prove It waits for it.
  assert.match(home, /<h3>2\.10 · Practice Tickets<\/h3>[\s\S]*?<p class="hdl-next-lock"><i class="ri-lock-line" aria-hidden="true"><\/i> 2\.11 · Assessment Lab: Locked\. Finish Lab 2\.10 to unlock your Prove It\.<\/p>/);
  assert.equal(proveScreen('its-10', 2, user).open, false);
  user.latestLabAttemptByKey[practice] = sent();
  const open = page(2).view(user, HD);
  assert.notEqual(homeRow(open, 'its10-prove-it').look, 'locked');
  assert.doesNotMatch(open, /unlock your Prove It/);
  assert.match(open, /data-hdl-go="its10-prove-it" aria-label="[^"]*"><span class="hdl-circle" aria-hidden="true">2\.11<\/span>/, 'the open Prove It shows its number again');
}

function testAllLabsDone() {
  fresh();
  const user = withAttempts(practiceKeys('its-10').map((key) => [key, sent()]), { remoteVerifiedModuleProgress: { 'its-01': true } });
  const screen = proveScreen('its-10', 2, user);
  assert.equal(screen.open, true);
  assert.match(screen.html, /data-hdl-prove-launch href="[^"]*\?prove=its-10[^"]*"[\s\S]*?Start Prove It/);
  assert.doesNotMatch(screen.html, /the guided lab, first|unlock your Prove It/);
}

function testModuleFourLabs() {
  fresh();
  const keys = practiceKeys('its-02');
  assert.equal(keys.length, 4);
  const nums = stepsOf('its-02').filter((s) => s.section === 'practice').map((s) => `Lab ${s.num}`);
  const user = withAttempts([[keys[1], sent()]], { remoteVerifiedModuleProgress: { 'its-01': true, 'its-10': true, 'its-11': true } });
  const home = page(4).view(user, HD);
  const prove = stepsOf('its-02').find((s) => s.section === 'prove');
  assert.ok(homeRow(home, prove.target).text.includes(`Finish ${nums[0]}, ${nums[2]}, and ${nums[3]} to unlock your Prove It.`), 'only the open labs, with the serial comma');
  assert.equal(proveScreen('its-02', 4, user).open, false);
  keys.forEach((key) => { user.latestLabAttemptByKey[key] = sent(); });
  assert.equal(proveScreen('its-02', 4, user).open, true);
}

function testNeverLocksAgain() {
  // Returned (a student who skipped the labs can always reopen), waiting and passed.
  [{ ...sent(), redoRequested: true }, sent(), { ...sent(), reviewedAt: '2026-12-21T10:00:00Z' }].forEach((attempt) => {
    fresh();
    const user = withAttempts([[proveKey('its-10'), attempt]], { remoteVerifiedModuleProgress: { 'its-01': true } });
    assert.notEqual(homeRow(page(2).view(user, HD), 'its10-prove-it').look, 'locked');
    assert.equal(proveScreen('its-10', 2, user).open, true);
  });
  fresh();
  const back = withAttempts([[proveKey('its-10'), { ...sent(), redoRequested: true }]], { remoteVerifiedModuleProgress: { 'its-01': true } });
  assert.match(proveScreen('its-10', 2, back).html, /\?prove=its-10[\s\S]*Reopen the Prove It/);
}

function testStaffAndOverride() {
  [{ isInstructor: true }, { isAdmin: true }, { remoteVerifiedModuleProgress: { 'its-01': true, 'its-10': true } }].forEach((extra) => {
    fresh();
    const user = hdUser({ remoteVerifiedModuleProgress: { 'its-01': true }, ...extra });
    const home = page(2).view(user, HD);
    assert.notEqual(homeRow(home, 'its10-prove-it').look, 'locked', JSON.stringify(extra));
    assert.doesNotMatch(home, /unlock your Prove It/);
    assert.equal(proveScreen('its-10', 2, user).open, true, JSON.stringify(extra));
  });
}

function testModuleOneStartHereFirst() {
  fresh();
  run('its01State = null');
  const user = hdUser();
  const home = page(1).view(user, HD);
  const row = homeRow(home, 'its01-prove-it');
  assert.equal(row.look, 'locked');
  // Before Start Here, its own lock speaks; the labs line waits.
  assert.doesNotMatch(row.text, /unlock your Prove It/);
  const screen = proveScreen('its-01', 1, user);
  assert.equal(screen.open, false);
  assert.match(text(screen.html), /Finish Start Here first/);
  assert.doesNotMatch(screen.html, /unlock your Prove It/);
  // Start Here done: the labs lock takes over.
  fresh();
  run('its01State = null');
  const started = hdUser({ remoteCaseState: { 'its-01': { [M1_STATE]: startDone } } });
  assert.match(homeRow(page(1).view(started, HD), 'its01-prove-it').text, /Finish Lab 1\.8 and Lab 1\.9 to unlock your Prove It\./);
  practiceKeys('its-01').forEach((key) => { started.latestLabAttemptByKey[key] = sent(); });
  assert.equal(proveScreen('its-01', 1, started).open, true);
}

// A test student with a Prove It draft in the simulator who skipped the labs:
// the lock never touches the draft, and the Start link that opens once the labs
// are in reaches the same saved shift.
function testDraftKeptWhileLocked() {
  fresh();
  const user = hdUser({ remoteVerifiedModuleProgress: { 'its-01': true } });
  const student = run('LabRuntime').anonymousStudentId(user);
  const draftKey = `defender-lab.helpdesk.prove.v1.its-10.${student}`;
  const draft = JSON.stringify({ proveWork: { notes: 'Half-finished ticket notes' }, savedAt: '2026-12-20T10:00:00Z' });
  ctx.localStorage.setItem(draftKey, draft);
  page(2).view(user, HD);
  assert.equal(proveScreen('its-10', 2, user).open, false);
  engine('its-10').screenShow('prove');
  page(2).view(user, HD);
  assert.equal(ctx.localStorage.getItem(draftKey), draft, 'the draft is untouched while locked');
  practiceKeys('its-10').forEach((key) => { user.latestLabAttemptByKey[key] = sent(); });
  const screen = proveScreen('its-10', 2, user);
  assert.equal(screen.open, true);
  assert.ok(screen.html.includes(`?prove=its-10&amp;student=${encodeURIComponent(student)}`), 'Start opens the same student’s saved shift');
  assert.equal(ctx.localStorage.getItem(draftKey), draft, 'the draft is still there once it opens');
}

const tests = [testCounts, testOneTaskAndDone, testModuleOneFromAnotherPage, testListWritesNothing, testModuleTwelveReadOnly, testFailedAttemptReadNeverLocks, testSecondStudent,
  testNoLabDone, testOneLabLeftAndUpNext, testAllLabsDone, testModuleFourLabs, testNeverLocksAgain, testStaffAndOverride,
  testModuleOneStartHereFirst, testDraftKeptWhileLocked];
let failed = 0;
for (const test of tests) {
  try { test(); console.log(`ok   ${test.name}`); } catch (error) { failed += 1; console.log(`FAIL ${test.name}`); console.log(error); }
}
if (failed) { console.log(`${failed} of ${tests.length} failed`); process.exit(1); }
console.log(`hdesk-tasks-left-prove-lock: all ${tests.length} passed`);
