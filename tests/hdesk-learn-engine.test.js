// The shared Help Desk Learn It engine (portal/it-support-learn-engine.js),
// with a fixture module: invented content, not course content, registered
// under a key no real module uses (its-99).
//
//   - Lessons: a reading with a number ID and one with a string ID ('2b'),
//     and a Start Here lesson built from a whole filed lesson (sources).
//   - A page with no questions and a gate; Next waits for the gate.
//   - Two Knowledge Checks, each saving only to its own fields; a check
//     that writes two old field sets and counts as done when both are true;
//     a 100% pass rule; a check with no saved answers resends its pass.
//   - A module lock: closed on Module Home, by link, saved place and
//     history entry; staff are never locked; it opens from saved state.
//   - Steps without minutes show no time.
//   - The shared parts: Pipeline, Verify Flow, Hub and the checklist.
//
// The portal runs in tests/portal-vm.js. Synthetic data only.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
// The check and page tests here read questions and choices in their written
// order: a random source of 0.999999 keeps every shuffle in that order. The
// shuffle itself is tested in hdesk-learn-engine.test.js (testShuffles).
run('HdeskLearn.random = () => 0.999999');
ctx.render = () => {};
const LabRuntime = run('LabRuntime');
const plain = (value) => JSON.parse(JSON.stringify(value));

run(`
var fixtureState = null;
var fixtureSaves = [];
var FIXTURE_DEFAULT = { startDone: false, gateOpen: false, oneDone: false, oneAt: null, onePicks: null, twoDone: false, twoAt: null, oldDone: false, oldAt: null, fullDone: false, fullAt: null, fullPicks: null, tickGate: false };
var fixtureQuestion = (q, answer) => ({ q, choices: ['Red', 'Green', 'Blue', 'Gray'], answer, why: 'That is the color in the story.', ifWrong: [0, 1, 2, 3].map((c) => (c === answer ? null : 'The story names another color.')) });
var fixture = HdeskLearn.register({
  moduleKey: 'its-99', moduleNumber: 9, program: 'it-support',
  keepPrefix: 'its99-player-',
  placeVersions: { '2b': 2 },
  sections: [{ id: 'learn', title: 'Learn It', icon: 'ri-book-open-line', verb: 'Done' }],
  lessons: [
    { title: 'Fixture Lesson', learn: ['Name the fixture colors'], blocks: [
      { h: 'Reading 1 · Alpha' }, { p: 'Alpha block one.' }, { p: 'Alpha block two.' },
      { h: 'Reading 2b · Beta', learn: ['Name the **Beta** page'], comingUp: 'Beta comes next in the lab.' }, { p: 'Beta block one.' }, { p: 'Beta block two.' },
    ] },
    { title: 'Start Here', learn: ['Find your way around'], blocks: [{ p: 'Welcome block.' }, { p: 'Rules block.' }] },
  ],
  player: {
    1: [
      { title: 'Alpha Page One', at: [0] },
      { title: 'Alpha Page Two', at: [1], check: { q: 'Which word is first?', answer: 0, options: [['Alpha', 'Right: the page says Alpha.'], ['Omega', 'The page says something else.'], ['Delta', 'The page says something else.']] } },
    ],
    '2b': [
      { title: 'Beta Page', at: [0, 1], check: { q: 'Which word names this lesson?', answer: 1, options: [['Gamma', 'Look at the heading.'], ['Beta', 'Right: the heading says Beta.'], ['Zeta', 'Look at the heading.']] } },
    ],
    start: [
      { title: 'Welcome', at: [0], check: { q: 'What is this page?', answer: 2, options: [['A test', 'Read the page again.'], ['A lab', 'Read the page again.'], ['A welcome', 'Right.']] } },
      { title: 'Rules', at: [1] },
    ],
  },
  sources: { start: { lesson: 1, isDone: (state) => state.startDone === true, doneTitle: 'You Finished Start Here', doneText: 'Start Here counts as done.' } },
  parts: {},
  gates: { '1.0': (state) => state.gateOpen === true, '1.1': (state, user, mod) => !state.tickGate || (mod.ui.ready || []).includes('yes') },
  steps: [
    { num: '9.0', section: 'learn', icon: 'ri-flag-line', start: 'start', target: 'its99-start', short: 'Start Here', title: 'Start Here' },
    { num: '9.1', section: 'learn', icon: 'ri-book-open-line', reading: 1, target: 'its99-reading-1', short: 'Alpha', title: 'Alpha' },
    { num: '9.2', section: 'learn', icon: 'ri-book-open-line', reading: '2b', target: 'its99-reading-2b', short: 'Beta', title: 'Beta' },
    { num: '9.3', section: 'learn', icon: 'ri-question-line', check: 'one', target: 'its99-check-one', short: 'Check One', title: 'Check One' },
    { num: '9.4', section: 'learn', icon: 'ri-question-line', check: 'two', target: 'its99-check-two', short: 'Check Two', title: 'Check Two' },
    { num: '9.5', section: 'learn', icon: 'ri-question-line', check: 'full', target: 'its99-check-full', short: 'Check Three', title: 'Check Three' },
  ],
  objective: 'By the end of this fixture you can name its colors.',
  checks: {
    one: { data: { title: 'Knowledge Check', questions: [fixtureQuestion('Sky?', 2), fixtureQuestion('Leaf?', 1)] }, saved: ['oneDone', 'oneAt', 'onePicks'], passTenths: 7 },
    two: { data: { title: 'Knowledge Check', questions: [fixtureQuestion('Rose?', 0), fixtureQuestion('Ash?', 3)] }, saved: [['twoDone', 'twoAt'], ['oldDone', 'oldAt']], passTenths: 7 },
    full: { data: { title: 'Orientation Check', questions: [0, 1, 2, 3].map((a) => fixtureQuestion('Color ' + a + '?', a)) }, saved: ['fullDone', 'fullAt', 'fullPicks'], passTenths: 10 },
  },
  lock: { isOpen: (state) => state.startDone === true, message: 'Finish Start Here first.', startStep: '9.0' },
  state: {
    id: 'its99-page-v1',
    load: (user) => { fixtureState = LabRuntime.loadCaseState('its99-page-v1', 'its-99', user, FIXTURE_DEFAULT); return fixtureState; },
    save: (onResult) => { fixtureSaves.push(JSON.parse(JSON.stringify(fixtureState))); LabRuntime.save('its99-page-v1', fixture.user, fixtureState); if (onResult) onResult(true); },
    get: () => fixtureState,
  },
});
`);
const M = run('fixture');
const PROG = {
  slug: 'it-support', weekGroups: [],
  modules: { 'its-99': { number: 9, title: 'Fixture Module', durationMinutes: 60 } },
};
const user = (name, extra = {}) => ({
  userId: `user-${name}`, email: `${name}@test.invalid`, trackCode: 'HDESK',
  enrollments: [{ programSlug: 'it-support', status: 'active', accessMode: 'full' }],
  remoteModuleProgress: {}, remoteVerifiedModuleProgress: {}, remoteModuleDetail: {},
  latestLabAttemptByKey: {}, openLabRedoFeedbackByLabKey: {}, openLabRedosByModuleKey: {}, ...extra,
});
const view = (u) => M.view(u, PROG);
const state = () => run('fixtureState');
function fresh(u, saved = {}) {
  ctx.localStorage.clear();
  ctx.history.state = null;
  ctx.location.hash = '#/program/it-support/module/9';
  M.loadedFor = null;
  run('fixtureSaves = []');
  view(u);
  setState(u, saved);
}
// The page reloads its state from storage on every draw: a change is saved there.
function setState(u, patch) {
  LabRuntime.save('its99-page-v1', u, Object.assign(state(), patch));
}
async function flush() {
  LabRuntime.flushAllCaseStateWrites();
  for (let i = 0; i < 8; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}
const answer = (id, picks) => {
  M.screen = id;
  M.checkAction('start');
  picks.forEach((choice, i) => { M.checkChoose(choice); M.checkAction(i < picks.length - 1 ? 'next' : 'submit'); });
};

function testLessonsAndStringIds() {
  const u = user('ids');
  fresh(u, { startDone: true });
  assert.deepEqual(plain(M.reading('2b').blocks.map((b) => b.p)), ['Beta block one.', 'Beta block two.'], "a string ID's blocks");
  assert.deepEqual(plain(M.reading(1).blocks.map((b) => b.p)), ['Alpha block one.', 'Alpha block two.']);
  assert.deepEqual(plain(M.reading('start').blocks.map((b) => b.p)), ['Welcome block.', 'Rules block.'], 'a source lesson is the whole filed lesson');
  M.player = { reading: '2b', page: 0 };
  let html = view(u);
  assert.match(html, /Learn It · Lesson 9\.2/, 'the lesson number comes from the steps');
  assert.match(html, /Beta block one\.[\s\S]*Beta block two\./);
  assert.match(M.kit.blocks([{ h: 'Reading 2b · Beta' }]), /<h4 id="its99-reading-2b">Lesson 9\.2 · Beta<\/h4>/, 'a heading takes its number from the steps');
  M.pick(0, 1);
  assert.equal(M.saves['2b'], 'saving', "the last right check saves the '2b' done date");
  M.player = null;
}

async function testStringIdSaves() {
  const u = user('ids-save');
  fresh(u, { startDone: true });
  M.player = { reading: '2b', page: 0 };
  M.pick(0, 1);
  await flush();
  assert.ok(run('itsReadingDate')(u, 'its-99', '2b'), 'its-99-reading-2b is saved');
  assert.match(view(u), /9\.2 · Done/);
  M.player = null;
}

function testGateAndPageWithoutQuestions() {
  const u = user('gate');
  fresh(u, { startDone: true });
  M.player = { reading: 1, page: 0 };
  let html = view(u);
  assert.doesNotMatch(html, /Check Your Understanding/, 'a page with no questions has no check box');
  assert.match(html, /data-hdl-page="1" data-k="forward" disabled/, 'Next waits for the gate');
  assert.match(html, /Finish this page to go on\./);
  assert.equal(M.pageOpen(1), 0, 'the next page stays closed');
  setState(u, { gateOpen: true });
  html = view(u);
  assert.doesNotMatch(html, /data-hdl-page="1" data-k="forward" disabled/, 'the gate opens Next');
  assert.equal(M.pageOpen(1), 1);
  M.player = null;
}

function testSourceLessonDoneByItsModule() {
  const u = user('source');
  fresh(u);
  M.player = { reading: 'start', page: 1 };
  M.picks = { 'start.0.0': [2] };
  let html = view(u);
  assert.doesNotMatch(html, /didn’t save/, 'a source lesson is never saved by the engine');
  assert.doesNotMatch(html, /You Finished Start Here/, 'not done until its own saved rule says so');
  M.save('start');
  assert.equal(M.saves.start, undefined, 'the engine never writes a source lesson');
  setState(u, { startDone: true });
  html = view(u);
  assert.match(html, /You Finished Start Here[\s\S]*Start Here counts as done\./);
  assert.match(html, /Next: 9\.1 · Alpha/);
  M.player = null;
  M.picks = {};
}

function testChecksSaveToTheirOwnFields() {
  const u = user('checks');
  fresh(u, { startDone: true });
  answer('one', [2, 1]);
  assert.equal(state().oneDone, true);
  assert.deepEqual(plain(state().onePicks), { 0: [2], 1: [1] });
  assert.equal(state().twoDone, false, 'check one leaves check two alone');
  assert.equal(state().oldDone, false);
  answer('two', [0, 3]);
  assert.equal(state().twoDone, true, 'check two writes its own fields');
  assert.equal(state().oldDone, true, 'and the old field set');
  assert.ok(state().twoAt && state().oldAt, 'with both times');
  assert.equal(state().fullDone, false, 'and nothing of check three');
  assert.ok(M.checkCompleted('one') && M.checkCompleted('two') && !M.checkCompleted('full'));
  M.screen = null;
}

function testTwoFieldSetsCountWhenBothTrue() {
  const u = user('old-fields');
  fresh(u, { startDone: true, twoDone: true, oldDone: false });
  assert.equal(M.checkCompleted('two'), false, 'one old field alone is not done');
  setState(u, { oldDone: true });
  assert.equal(M.checkCompleted('two'), true, 'both old fields count as done');
  const row = new RegExp('data-hdl-go="its99-check-two">[\\s\\S]*?<span class="hdl-chip">(\\w+)').exec(view(u));
  assert.equal(row[1], 'Done');
}

function testFullPassRule() {
  const u = user('full');
  fresh(u, { startDone: true });
  answer('full', [0, 1, 2, 2]);
  let html = view(u);
  assert.match(html, /75%/);
  assert.match(html, /You need 100%\. Review the lessons, then retake it\./, '3 of 4 is not a pass at 100%');
  assert.equal(state().fullDone, false);
  M.checkAction('retake');
  answer('full', [0, 1, 2, 3]);
  html = view(u);
  assert.match(html, /CONGRATULATIONS!/);
  assert.equal(state().fullDone, true, 'all right passes');
  M.screen = null;
}

// The last page saves the lesson once every page is done, also when its
// gate opens after the last answer.
// A tick that opens the last page's gate saves the lesson.
async function testTickOpensLastGate() {
  const u = user('tick-gate');
  fresh(u, { startDone: true, gateOpen: true, tickGate: true });
  M.player = { reading: 1, page: 1 };
  M.ui = {};
  M.pick(0, 0);
  assert.equal(M.saves[1], undefined, 'the tick gate is closed: nothing to save yet');
  const tick = { dataset: { hdlTick: 'ready', value: 'yes', k: 'tick' } };
  M.playerClick({ target: { closest: (selector) => (selector === '[data-hdl-tick]' ? tick : null) } });
  await flush();
  assert.ok(run('itsReadingDate')(u, 'its-99', 1), 'the tick saves the lesson');
  M.player = null;
}

async function testLastPageSavesWhenGateOpens() {
  const u = user('gate-late');
  fresh(u, { startDone: true });
  M.player = { reading: 1, page: 1 };
  M.pick(0, 0);
  assert.equal(M.saves[1], undefined, 'the gate is closed: nothing to save yet');
  setState(u, { gateOpen: true });
  M.refresh();
  await flush();
  assert.ok(run('itsReadingDate')(u, 'its-99', 1), 'the open gate saves the lesson');
  M.player = null;
}

// A lesson whose options moved has a new place version: older saved picks
// (option positions) are dropped, and saves made now come back.
function testPlaceVersion() {
  const u = user('place');
  fresh(u, { startDone: true });
  const save = (extra) => LabRuntime.save('its99-player-2b', u, { labId: 'its99-player-2b', anonymousStudentId: LabRuntime.anonymousStudentId(u), page: 0, picks: { '2b.0.0': [0] }, savedAt: '2026-12-01T09:00:00.000Z', ...extra });
  save({});
  M.picks = {};
  M.recall('2b');
  assert.equal(M.picks['2b.0.0'], undefined, 'an older save is dropped');
  save({ version: 2 });
  M.recall('2b');
  assert.deepEqual(plain(M.picks['2b.0.0']), [0], 'a save of this version comes back');
  M.picks = {};
}

// A student can have two anonymous ids: the current one and an older (legacy)
// one still in storage, history entries and open simulator tabs. Both are the
// student's own; without LabRuntime.studentIdsFor there is only the one id.
function testOwnStudentIds() {
  const u = user('two-ids');
  const real = LabRuntime.anonymousStudentId;
  const realFor = LabRuntime.studentIdsFor;
  const LEGACY = real(u);
  const NEW = 'student-0123456789abcdef';
  const OTHER = real(user('someone-else'));
  const store = ctx.localStorage;
  // The vm's store has no length/key, which forgetOthers walks.
  run(`Object.defineProperty(localStorage, 'length', { configurable: true, get() { return Object.keys(this._s).length; } });
    localStorage.key = function (i) { return Object.keys(this._s)[i]; };`);
  const keyOf = (id) => LabRuntime.storageKey('its99-player-1', u).replace(LEGACY, id);
  const mismatch = (student) => run('itsCoachStudentMismatch')({ data: { student } }, u);
  const reload = (historyState) => {
    ctx.history.state = historyState;
    M.player = null;
    M.screen = null;
    M.loadedFor = null;
    view(u);
  };
  const lessonOpens = (who) => { reload({ its99: { who, reading: 1, page: 0, n: 1 } }); return Boolean(M.player); };
  const screenOpens = (who) => { reload({ its99screen: 'one', who }); return M.screen === 'one'; };
  const seed = () => [LEGACY, NEW, OTHER].forEach((id) => {
    store.setItem(keyOf(id), JSON.stringify({ labId: 'its99-player-1', anonymousStudentId: id, page: 0, picks: {} }));
    store.setItem(`${keyOf(id)}.unsynced`, 'pending');
  });
  const left = (id) => [keyOf(id), `${keyOf(id)}.unsynced`].map((key) => store.getItem(key) !== null);
  try {
    // Two ids: the portal now names the student by the new one.
    fresh(u, { startDone: true });
    LabRuntime.anonymousStudentId = () => NEW;
    LabRuntime.studentIdsFor = () => [NEW, LEGACY];
    seed();
    reload(null);
    assert.deepEqual(left(LEGACY), [true, true], 'the legacy place and its marker stay');
    assert.deepEqual(left(NEW), [true, true], 'so do the current ones');
    assert.deepEqual(left(OTHER), [false, false], "another student's are removed");
    assert.deepEqual([NEW, LEGACY, OTHER, undefined].map(lessonOpens), [true, true, false, false], 'a lesson history entry');
    assert.deepEqual([NEW, LEGACY, OTHER, undefined].map(screenOpens), [true, true, false, false], 'a screen history entry');
    assert.deepEqual([NEW, LEGACY, OTHER, '', undefined].map(mismatch), [null, null, 'other-student', 'no-student', 'no-student']);

    // No studentIdsFor: only the one id counts.
    LabRuntime.anonymousStudentId = real;
    delete LabRuntime.studentIdsFor;
    fresh(u, { startDone: true });
    seed();
    reload(null);
    assert.deepEqual(left(LEGACY), [true, true], "the student's own place and marker stay");
    assert.deepEqual(left(NEW), [false, false], 'an id LabRuntime does not name is another student');
    assert.deepEqual(left(OTHER), [false, false]);
    assert.deepEqual([LEGACY, NEW, OTHER].map(lessonOpens), [true, false, false]);
    assert.deepEqual([LEGACY, NEW, OTHER].map(screenOpens), [true, false, false]);
    assert.deepEqual([LEGACY, NEW, OTHER, '', undefined].map(mismatch), [null, 'other-student', 'other-student', 'no-student', 'no-student']);
  } finally {
    LabRuntime.anonymousStudentId = real;
    if (realFor) LabRuntime.studentIdsFor = realFor; else delete LabRuntime.studentIdsFor;
    delete store.length;
    delete store.key;
    ctx.history.state = null;
    M.player = null;
    M.screen = null;
  }
}

// A check that saves no answers (two): a pass being sent again after a
// reload shows its status on the intro, not a Start that does nothing, and
// Try Again resends that pass.
function testResendWithoutPicks() {
  const u = user('resend');
  fresh(u, { startDone: true });
  const c = M.checks.two;
  M.screen = 'two';
  const at = '2026-12-02T09:00:00.000Z';
  c.resend = { done: true, fields: { twoDone: true, twoAt: at, oldDone: true, oldAt: at } };
  c.saving = true;
  let html = view(u);
  assert.match(html, /<p class="hdl-quiz-save" role="status">Saving…<\/p>/);
  assert.doesNotMatch(html, /data-hdl-quiz="start"/, 'no Start while it resends');
  c.saving = false;
  c.failed = true;
  html = view(u);
  assert.match(html, /data-hdl-quiz="retry"/, 'a failed resend offers Try Again');
  M.checkAction('retry');
  assert.equal(state().twoDone, true, 'Try Again sends the same pass');
  assert.equal(state().twoAt, at);
  assert.equal(c.resend, null);
  html = view(u);
  assert.doesNotMatch(html, /Saving…|didn’t save/);
  assert.match(html, /data-hdl-quiz="start"/);
  M.screen = null;
}

async function testLock() {
  const u = user('lock');
  fresh(u);
  let html = view(u);
  assert.match(html, /data-hdl-lock[\s\S]*Finish Start Here first\./, 'Module Home shows the lock message');
  assert.match(html, /data-hdl-go="its99-start">Go to 9\.0 · Start Here/, 'with a way to Start Here');
  const steps = M.stepsOf(u);
  assert.equal(steps[0].label, 'Up Next', 'Start Here stays open');
  assert.deepEqual(plain(steps.slice(1).map((s) => s.label)), ['Locked', 'Locked', 'Locked', 'Locked', 'Locked']);
  // A link to a closed lesson or check: Module Home and the message.
  await M.show(1);
  assert.equal(M.player, null, 'a link never opens a closed lesson');
  await M.screenShow('one');
  assert.equal(M.screen, null, 'or a closed check');
  assert.match(view(u), /role="alert"[^>]*>\s*<p><i class="ri-lock-line"/, 'the message is announced');
  // A saved place or history entry for a closed lesson (a reload, Back).
  ctx.history.state = { its99: { who: LabRuntime.anonymousStudentId(u), reading: 1, page: 0, n: 1 } };
  M.loadedFor = null;
  html = view(u);
  assert.equal(M.player, null, 'a saved place never opens a closed lesson');
  assert.doesNotMatch(html, /Alpha Page One/);
  ctx.history.state = { its99screen: 'two', who: LabRuntime.anonymousStudentId(u) };
  M.loadedFor = null;
  view(u);
  assert.equal(M.screen, null, 'a history entry never opens a closed check');
  await M.pop({ state: { its99: { who: LabRuntime.anonymousStudentId(u), reading: '2b', page: 0, n: 5 } } });
  assert.equal(M.player, null, 'nor does Back or Forward');
  ctx.history.state = null;
  // Next after a lesson or check never opens a closed step either.
  await M.showOnHome(M.stepsOf(u)[3]);
  assert.equal(M.screen, null, 'Next never opens a closed check');
  assert.match(view(u), /role="alert"/);
  // Start Here itself opens.
  await M.show('start');
  assert.equal(M.player && M.player.reading, 'start');
  await M.show(null);
  // Staff view is never locked.
  const staff = user('lock-staff', { isInstructor: true });
  fresh(staff);
  assert.equal(M.stepsOf(staff).filter((s) => s.label === 'Locked').length, 0, 'an instructor is never locked');
  assert.doesNotMatch(view(staff), /data-hdl-lock/);
  // The saved state opens it, without a reload.
  fresh(u);
  setState(u, { startDone: true });
  assert.equal(M.stepsOf(u).filter((s) => s.label === 'Locked').length, 0, 'saved Start Here opens every step');
  await M.show(1);
  assert.equal(M.player && M.player.reading, 1);
  await M.show(null);
}

function testNoMinutes() {
  const u = user('minutes');
  fresh(u, { startDone: true });
  const html = view(u);
  assert.doesNotMatch(html, /minutes/, 'no time when steps have no about');
  assert.match(html, /Module 9 · 1 Hour · Week 5/, 'the header still shows the filed hours');
}

function testParts() {
  const u = user('parts');
  fresh(u, { startDone: true });
  const k = M.kit;
  M.ui = { 'pipe-current': '1', pipe: ['0', '1'] };
  const pipe = k.pipeline('pipe', 'Click a step.', [{ name: 'Ask', detail: 'Ask what changed.' }, { name: 'Test', detail: 'Test one idea.' }, { name: 'Fix', detail: 'Fix it.' }], { from: 1, label: 'Not it? Go back to step 1.' });
  assert.match(pipe, /Test one idea\./, 'the chosen step shows its detail');
  assert.match(pipe, /2 of 3 steps explored/);
  assert.equal((pipe.match(/Go back to step 1/g) || []).length, 1, 'the loop note sits under its step');
  const flow = k.verifyFlow('Verify first.', [{ title: 'Call back', block: { p: 'Use the number on file.' } }, { text: 'Then act.', tone: 'go' }]);
  assert.match(flow, /Use the number on file\.[\s\S]*Then act\./, 'every word of the flow shows');
  assert.match(flow, /hdl-flow-node is-go/);
  M.ui = { 'hub-current': '0', hub: ['0'] };
  const hub = k.hub('hub', 'Who owns it?', [{ name: 'Desk', owns: 'Calls', row: 2, col: 2, hub: true }, { name: 'Network', owns: 'Wi-Fi', row: 1, col: 1 }]);
  assert.match(hub, /--hdl-row:2;--hdl-col:2/);
  assert.match(hub, /<b>Owns:<\/b> Calls/);
  assert.match(hub, /1 of 2 groups explored/);
  M.ui = { list: ['1'] };
  const list = k.checklist('list', 'Tick each one.', ['Inbox', 'Calendar']);
  assert.match(list, /aria-pressed="false"><span class="hdl-tick-box" aria-hidden="true"><\/span><span>Inbox/);
  assert.match(list, /aria-pressed="true"[\s\S]*Calendar/);
  assert.equal(k.ticked('list'), 1, 'a gate can count the ticks');
  M.ui = {};
}

// Put in Order (kit.order, 2026-12-29): Move Up and Move Down, then Check Order.
function testOrder() {
  const u = user('order');
  fresh(u, { startDone: true });
  const lines = ['Know', 'Contain', 'Clean', 'Teach'];
  const draw = () => M.kit.order('sort', 'Put these in order.', lines, { after: ['A', 'B', 'C', 'D'] });
  const act = (value) => {
    const button = { dataset: { hdlOrder: 'sort', value } };
    M.player = { reading: '2b', page: 0 };
    M.playerClick({ target: { closest: (selector) => (selector === '[data-hdl-order]' ? button : null) } });
  };
  const shown = () => [...draw().matchAll(/<li><span>(.*?)<\/span>/g)].map((m) => m[1]);
  M.ui = {};
  // The test's random source keeps every shuffle in order, so the kit rotates it.
  assert.deepEqual(shown(), ['Contain', 'Clean', 'Teach', 'Know'], 'never starts solved');
  let html = draw();
  assert.match(html, /data-value="up:1" data-k="sort:up:1" aria-label="Move Up: Contain" disabled/, 'the top tile cannot move up');
  assert.match(html, /data-value="down:0" data-k="sort:down:0" aria-label="Move Down: Know" disabled/, 'the bottom tile cannot move down');
  act('up:1');
  assert.deepEqual(shown(), ['Contain', 'Clean', 'Teach', 'Know'], 'a move off the end does nothing');
  act('check');
  assert.match(draw(), /<strong>Not quite\.<\/strong> 0 of 4 lines are in the right place\./, 'a count, never which');
  assert.doesNotMatch(draw(), /<strong>A<\/strong>/, 'no label before the right order');
  ['up:0', 'up:0', 'up:0'].forEach(act);
  assert.deepEqual(shown(), lines);
  assert.match(draw(), /Now line 1 of 4\./, 'each move is announced');
  act('check');
  html = draw();
  assert.match(html, /<strong>Right\.<\/strong> All 4 lines are in order\./);
  assert.match(html, /Know<\/span> <strong>A<\/strong><\/li>/, 'each line’s label shows');
  assert.doesNotMatch(html, /data-hdl-order=/, 'the list is locked');
  act('down:0');
  assert.deepEqual(shown(), lines);
  M.ui = {};
  M.player = null;
}

// page.parts: a practice page that shows no block of the reading draws its parts.
// A page with blocks draws them first, then its parts.
function testPageParts() {
  const u = user('pageparts');
  fresh(u, { startDone: true });
  const pages = M.config.player['2b'];
  const parts = M.config.parts;
  parts.hello = (blocks) => `<p>Part sees ${blocks.length} blocks.</p>`;
  parts.bye = () => '<p>Last part.</p>';
  pages.push({ title: 'Practice Page', at: [], parts: ['hello', 'bye'] }, { title: 'Mixed Page', at: [1], parts: ['bye'] });
  try {
    M.player = { reading: '2b', page: 1 };
    let html = view(u);
    assert.match(html, /<h2[^>]*data-hdl-page-title>Practice Page<\/h2>/);
    assert.match(html, /<p>Part sees 2 blocks\.<\/p><p>Last part\.<\/p>/, 'the parts draw in order, given the reading’s blocks');
    assert.doesNotMatch(html, /Beta block/, 'no block of the reading on a page with at: []');
    M.player = { reading: '2b', page: 2 };
    html = view(u);
    assert.match(html, /Beta block two\.<\/p>[\s\S]*<p>Last part\.<\/p>/, 'blocks first, then the parts');
  } finally {
    pages.length = 1;
    delete parts.hello;
    delete parts.bye;
    M.player = null;
  }
}

// `...` in the data shows as inline code in text, tables and page checks;
// it runs on escaped text, so no markup gets in.
function testInlineCode() {
  const k = M.kit;
  assert.equal(k.text('Run `sfc /scannow` **now** <b>'), 'Run <code class="hdl-code">sfc /scannow</code> <strong>now</strong> &lt;b&gt;');
  assert.match(k.table({ caption: 'Tools', head: ['`cmd` Tool'], rows: [['Services (`services.msc`)']] }), /<th scope="col"><code class="hdl-code">cmd<\/code> Tool<\/th>[\s\S]*<td>Services \(<code class="hdl-code">services\.msc<\/code>\)<\/td>/);
}

// A Knowledge Check choice shows inline code, on its question and in the
// results, like the question itself (2026-12-17).
function testCheckChoiceCode() {
  const u = user('choice-code');
  fresh(u, { startDone: true });
  const question = run('fixture.config.checks.one.data.questions[0]');
  const before = question.choices[2];
  const beforeWhy = question.why;
  question.choices[2] = 'Run `ipconfig /all` <b>';
  question.why = 'That shows `ipconfig /all` output.';
  try {
    M.screen = 'one';
    M.checkAction('start');
    const code = /<code class="hdl-code">ipconfig \/all<\/code> &lt;b&gt;/;
    assert.match(view(u), code, 'the choice shows code, and other markup stays escaped');
    M.checkChoose(2);
    M.checkAction('next');
    M.checkChoose(1);
    M.checkAction('submit');
    const results = view(u);
    assert.match(results, new RegExp(`Your answer: <strong>Run ${code.source}</strong>`), 'the results show the code too');
    assert.match(results, /That shows <code class="hdl-code">ipconfig \/all<\/code> output\./, 'and so does the why line');
  } finally {
    question.choices[2] = before;
    question.why = beforeWhy;
    M.screen = null;
  }
}

// The Prove It screen's "what opens next" line: a plain next module opens on
// submit; the capstone opens only when Modules 1 to 11 are complete and
// approved (2026-12-17).
function testNextModuleLine() {
  const hd = run("PROGRAMS.find((p) => p.slug === 'it-support')");
  const screen = (key, extra = {}) => {
    const mod = run(`HdeskLearn.get('${key}')`);
    // Every Practice It lab submitted, so the Prove It screen opens (2026-12-26 lock); extra attempts go on top.
    const labs = mod.config.steps.filter((step) => step.section === 'practice').map((step) => [step.labKey, { completedAt: '2026-12-20T10:00:00Z', reviewedAt: null, redoRequested: false, supersededAt: null }]);
    const u = user(`next-${key}`, { ...extra, latestLabAttemptByKey: { ...Object.fromEntries(labs), ...extra.latestLabAttemptByKey } });
    mod.view(u, hd);
    mod.screen = 'prove';
    try { return mod.view(u, hd); } finally { mod.screen = null; }
  };
  const ten = screen('its-08');
  assert.match(ten, /Once you submit, Module 11 opens, even before it’s graded\./);
  assert.doesNotMatch(ten, /the capstone/);
  const eleven = screen('its-09');
  assert.match(eleven, /Module 12, the capstone, opens once every task in Modules 1 to 11 is complete and your instructor has approved your Prove Its\./);
  assert.doesNotMatch(eleven, /Once you submit, Module 12 opens/);
  // 2026-12-17: an EARLIER returned Prove It (Module 4, key its-02) changes the
  // line; a returned LATER one (Module 11, key its-09) does not.
  const returned = { completedAt: '2026-12-17T10:00:00Z', reviewedAt: '2026-12-17T11:00:00Z', redoRequested: true, supersededAt: null, score: 64 };
  const back = (key) => ({ latestLabAttemptByKey: Object.fromEntries(run('moduleRequiredLabKeys')(hd, key, user('keys')).map((lab) => [lab, returned])) });
  const tenBehind = screen('its-08', back('its-02'));
  assert.match(tenBehind, /Once you resubmit your Module 4 Prove It and submit this one, Module 11 opens\./);
  assert.doesNotMatch(tenBehind, /even before it’s graded/);
  assert.match(screen('its-08', back('its-09')), /Once you submit, Module 11 opens, even before it’s graded\./);
  assert.match(screen('its-02', back('its-02')), /Once you submit, Module 5 opens, even before it’s graded\./, 'its own return keeps the plain line');
}

// itsStillSignedIn: a late save keeps the page only for the student still signed in.
async function testStillSignedIn() {
  const before = ctx.currentUser;
  try {
    ctx.currentUser = async () => ({ userId: 'user-a' });
    assert.equal(await run('itsStillSignedIn')({ userId: 'user-a' }), true);
    assert.equal(await run('itsStillSignedIn')({ userId: 'user-b' }), false, 'another student signed in');
    ctx.currentUser = async () => null;
    assert.equal(await run('itsStillSignedIn')({ userId: 'user-a' }), false, 'signed out');
  } finally {
    ctx.currentUser = before;
  }
}

// A reading's heading block can carry its own "What You'll Learn" and "Coming
// up" (two readings in one filed lesson), and a note can have several
// paragraphs with inline code (Module 9, 2026-12-17).
async function testReadingHeadingExtras() {
  const u = user('head');
  fresh(u, { startDone: true });
  M.player = { reading: '2b', page: 0 };
  const html = M.playerHtml(PROG);
  assert.match(html, /What You’ll Learn<\/h4><ul><li>Name the <strong>Beta<\/strong> page<\/li>/, 'the second reading shows its own list, with bold');
  M.pick(0, 1);
  await flush();
  assert.match(M.playerHtml(PROG), /Coming up in your lab:<\/strong> Beta comes next in the lab\./, 'and its own Coming up once it is done');
  M.player = null;
  const note = M.kit.blocks([{ note: { title: 'Why', text: ['First `ping` idea.', 'Second idea.'] } }]);
  assert.equal((note.match(/<p>/g) || []).length, 2, 'a note with two paragraphs draws two');
  assert.match(note, /<code class="hdl-code">ping<\/code>/);
  assert.equal((M.kit.blocks([{ note: { title: 'One', text: 'Only one.' } }]).match(/<p>/g) || []).length, 1, 'a note with a string still draws one');
  M.ui = { rows: ['0'], 'rows-current': '0', hub: ['0'], 'hub-current': '0' };
  const explore = M.kit.explorer('rows', { caption: 'Tools', head: ['Tool', 'Use', 'Who'], rows: [['**Tap**', 'Copies `traffic`', '']] }, 'Click it.', 'tools');
  assert.match(explore, /<strong>Tap<\/strong>/, 'explorer cells take bold');
  assert.match(explore, /<b>Use:<\/b> Copies <code class="hdl-code">traffic<\/code>/, 'and inline code');
  assert.doesNotMatch(explore, /<b>Who:<\/b>/, 'an empty cell is left out');
  const hub = M.kit.hub('hub', 'Hub.', [{ name: 'Hub', owns: 'The **whole** idea.', label: '', row: 1, col: 1, hub: true }]);
  assert.match(hub, /<p>The <strong>whole<\/strong> idea\.<\/p>/, 'a hub detail with an empty label has no label');
  M.ui = {};
}

// A reading knows whether it is its lesson's last, for comingUpOnLast.
function testLastReading() {
  assert.deepEqual([M.reading(1).last, M.reading('2b').last, M.reading('start').last], [false, true, true]);
  assert.equal(run("HdeskLearn.get('its-10')").config.comingUpOnLast, undefined, 'Module 2 shows Coming up on every reading, as before');
}

// Shuffles (Megan, 2026-12-16), with a seeded random source in place of
// Math.random. A Knowledge Check shows its questions and each question's
// choices in a new order on every attempt, fixed within the attempt and on
// its results; a page check shows a new order each time its page opens, kept
// while the student retries. Answers, saved picks and saved places keep the
// written question and choice numbers.
function seeded(seed) {
  let n = seed;
  return () => { n = (n * 1103515245 + 12345) % 2147483648; return n / 2147483648; };
}
const shownChoices = (html) => [...html.matchAll(/data-hdl-choice="(\d)"/g)].map((m) => Number(m[1]));
const shownLetters = (html) => [...html.matchAll(/<span class="hdl-option-letter" aria-hidden="true">(\w)<\/span>/g)].map((m) => m[1]);
const isOrder = (list, n) => list.length === n && [...list].sort().join() === Array.from({ length: n }, (_, i) => i).join();

function testShuffles() {
  run("HdeskLearn").random = seeded(7);
  try {
    const u = user('shuffle');
    fresh(u, { startDone: true });
    // One attempt: read each question as shown, answer it right by its words.
    const attempt = () => {
      M.screen = 'full';
      M.checkAction(M.checks.full.at === 'results' ? 'retake' : 'start');
      const seen = [];
      for (let i = 0; i < 4; i += 1) {
        const html = view(u);
        const q = Number(/data-hdl-quiz-focus>Color (\d)\?<\/h2>/.exec(html)[1]);
        const choices = shownChoices(html);
        assert.ok(isOrder(choices, 4), 'every choice once');
        assert.deepEqual(shownLetters(html), ['A', 'B', 'C', 'D'], 'letters follow the places on screen');
        assert.match(html, new RegExp(`Question ${i + 1} of 4`));
        seen.push({ q, choices });
        M.checkChoose(q); // the answer to "Color q?" is choice q
        if (i) {
          // Back and forward again: the same question in the same order.
          M.checkAction('back');
          M.checkAction('next');
          assert.deepEqual(shownChoices(view(u)), choices, 'the order stays within an attempt');
        }
        M.checkAction(i < 3 ? 'next' : 'submit');
      }
      return seen;
    };
    const first = attempt();
    assert.ok(isOrder(first.map((x) => x.q), 4), 'every question once');
    let html = view(u);
    assert.match(html, /CONGRATULATIONS!/);
    assert.deepEqual(plain(state().fullPicks), { 0: [0], 1: [1], 2: [2], 3: [3] }, 'saved picks keep the written numbers');
    // Results in the attempt's order, numbered as shown.
    const results = [...html.matchAll(/Question (\d)<\/p>\s*<p class="hdl-result-q">Color (\d)\?/g)].map((m) => [Number(m[1]), Number(m[2])]);
    assert.deepEqual(results, first.map((x, i) => [i + 1, x.q]));
    const second = attempt();
    const key = (seen) => JSON.stringify(seen);
    assert.notEqual(key(second), key(first), 'a retake shuffles again');
    assert.ok([first, second].some((seen) => seen.some((x, i) => x.q !== i || x.choices.join() !== '0,1,2,3')), 'not the written order');
    M.screen = null;

    // A saved pass opens on its results in the written order.
    M.loadedFor = null;
    M.checks.full.order = null;
    view(u);
    M.screen = 'full';
    html = view(u);
    assert.deepEqual([...html.matchAll(/<p class="hdl-result-q">Color (\d)\?/g)].map((m) => Number(m[1])), [0, 1, 2, 3]);
    M.screen = null;

    // A page check: a new order each time the page opens, kept on a retry.
    const picksShown = (h) => [...h.matchAll(/data-hdl-pick="0\.(\d)"/g)].map((m) => Number(m[1]));
    const open = () => { M.player = { reading: 1, page: 1 }; return M.playerHtml(PROG); };
    const orders = new Set();
    for (let i = 0; i < 8; i += 1) {
      const shown = picksShown(open());
      assert.ok(isOrder(shown, 3), 'every option once');
      orders.add(shown.join());
    }
    assert.ok(orders.size > 1, 'opening the page again shows a new order');
    const shown = picksShown(open());
    const wrong = shown.find((c) => c !== 0);
    M.pick(0, wrong);
    const retry = M.playerHtml(PROG);
    assert.deepEqual(picksShown(retry), shown, 'a wrong pick keeps the order for the retry');
    assert.match(retry, new RegExp(`class="its01-choice is-wrong" data-hdl-pick="0\\.${wrong}"`));
    assert.deepEqual(plain(M.picks['1.1.0']), [wrong], 'the pick keeps its written number');
    // The saved place comes back with the written numbers, in any order.
    M.keep(1);
    M.picks = {};
    M.recall(1);
    assert.deepEqual(plain(M.picks['1.1.0']), [wrong]);
    assert.match(open(), new RegExp(`class="its01-choice is-wrong" data-hdl-pick="0\\.${wrong}"`));
    M.player = null;
    M.picks = {};
  } finally {
    run("HdeskLearn").random = () => 0.999999;
  }
}

// A reading save that lands while Module Home is open redraws the step list:
// a keyboard user on a step link keeps focus on the same link.
function testHomeRefreshKeepsFocus() {
  const u = user('focus');
  fresh(u, { startDone: true });
  const control = (name) => ({ name, focused: 0, focus() { this.focused += 1; } });
  const box = (names) => {
    const el = { controls: names.map(control), set innerHTML(html) { el.controls = names.map(control); el.html = html; } };
    el.contains = (node) => el.controls.includes(node);
    el.querySelectorAll = () => el.controls;
    return el;
  };
  const els = { '[data-hdl-boxes]': box([]), '[data-hdl-path]': box(['p1', 'p2']), '[data-hdl-progress]': box([]), '[data-hdl-groups]': box(['g1', 'g2', 'g3']) };
  const realDocument = ctx.document;
  // getElementById: the tasks-left box in Your Modules (not drawn in this fake).
  const fake = { querySelector: (sel) => els[Object.keys(els).find((key) => sel.endsWith(key))], getElementById: () => null, activeElement: els['[data-hdl-groups]'].controls[1] };
  ctx.document = fake;
  try {
    M.refreshHome();
    assert.match(els['[data-hdl-groups]'].html, /hdl-row/, 'the step list is redrawn');
    assert.equal(els['[data-hdl-groups]'].controls[1].focused, 1, 'focus goes back to the same step link');
    fake.activeElement = null;
    M.refreshHome();
    assert.ok(els['[data-hdl-groups]'].controls.every((c) => !c.focused), 'no focus moves when none was in the list');
  } finally {
    ctx.document = realDocument;
  }
}

// Start Here's options (2026-12-17): a source lesson with its own eyebrow,
// heading, breadcrumb and no check count; links and in-page jumps in text; a
// page with no blocks that names a part (page.parts); a step with its own
// circle icon; and a check drawn inside a lesson page (checkBegin, checkSet).
run(`
var fixture2State = { done: false };
var fixture2 = HdeskLearn.register({
  moduleKey: 'its-98', moduleNumber: 8, program: 'it-support',
  keepPrefix: 'its98-player-',
  sections: [{ id: 'learn', title: 'Learn It', icon: 'ri-book-open-line', verb: 'Done' }],
  lessons: [{ title: 'Hello Lesson', learn: [], blocks: [{ p: 'Open [the docs](https://example.test/docs), [jump down](jump:its98-here), [mail us](mailto:help@example.test) and [bad](javascript:alert(1)).' }, { p: 'Second block.' }] }],
  player: { start: [
    { title: 'Welcome', at: [0, 1] },
    { title: 'Last Page', at: [], parts: ['extra'] },
  ] },
  sources: { start: { lesson: 0, isDone: (state) => state.done === true, doneTitle: 'Done Here', doneText: 'Finished.', eyebrow: 'Module 8 · Start Here', heading: 'Start Here · Hello', crumb: 'Start Here', noCount: true } },
  parts: { extra: () => '<p>EXTRA PART TEXT</p>' },
  steps: [{ num: 'Start Here', section: 'learn', icon: 'ri-compass-3-line', circle: 'ri-flag-line', start: 'start', target: 'its98-start', short: 'Hi', title: 'Hello' }],
  objective: 'Say hello.',
  checks: {},
  state: {
    id: 'its98-v1',
    load: (user) => { fixture2State = LabRuntime.loadCaseState('its98-v1', 'its-98', user, { done: false }); return fixture2State; },
    save: (onResult) => { if (onResult) onResult(true); },
    get: () => fixture2State,
  },
});
`);
function testStartHereOptions() {
  const M2 = run('fixture2');
  const prog = { slug: 'it-support', weekGroups: [], modules: { 'its-98': { number: 8, title: 'Fixture Two', durationMinutes: 60 } } };
  const u = user('start-options');
  ctx.localStorage.clear();
  ctx.history.state = null;
  M2.loadedFor = null;
  M2.view(u, prog);
  // The step's own circle icon shows on Module Home.
  assert.match(M2.view(u, prog), /ri-flag-line/);
  M2.player = { reading: 'start', page: 0 };
  let html = M2.view(u, prog);
  assert.match(html, /Module 8 · Start Here/, 'the source’s own eyebrow');
  assert.match(html, />Start Here · Hello<\/h1>/, 'the source’s own heading');
  assert.doesNotMatch(html, /Learn It · Lesson/);
  assert.match(html, /<span aria-current="page">Start Here<\/span>/, 'the source’s own breadcrumb');
  // Links in text: https opens in a new tab, mailto is a link, jump is a button; nothing else.
  assert.match(html, /<a href="https:\/\/example\.test\/docs" target="_blank" rel="noopener noreferrer">the docs<\/a>/);
  assert.match(html, /<a href="mailto:help@example\.test">mail us<\/a>/);
  assert.match(html, /<button type="button" class="hdl-jump" data-hdl-jump="its98-here">jump down<\/button>/);
  assert.doesNotMatch(html, /href="javascript:/, 'no other address becomes a link');
  // A page with no blocks draws its named part, with no check box.
  M2.player = { reading: 'start', page: 1 };
  html = M2.view(u, prog);
  assert.match(html, /EXTRA PART TEXT/);
  assert.doesNotMatch(html, /Check Your Understanding/);
  // The done card counts no checks.
  fixture2Done(u);
  html = M2.view(u, prog);
  assert.match(html, /Done Here[\s\S]*Finished\./);
  assert.doesNotMatch(html, /All \d+ checks? answered/);
  M2.player = null;
}
function fixture2Done(u) {
  LabRuntime.save('its98-v1', u, Object.assign(run('fixture2State'), { done: true }));
}

// A check drawn inside a lesson page: checkBegin starts the attempt once (a new
// shuffle, so a later draw keeps the same order); checkSet records one answer and
// ignores one while it saves or after the results show.
function testCheckInsideAPage() {
  const u = user('inside');
  fresh(u, { startDone: true });
  assert.equal(M.checks.one.at, 'intro');
  M.checkBegin('one');
  assert.equal(M.checks.one.at, 0);
  const order = plain(M.checkOrder('one'));
  M.checkBegin('one');
  assert.deepEqual(plain(M.checkOrder('one')), order, 'a second begin keeps the attempt');
  M.checkSet('one', 0, 2);
  assert.equal(M.checks.one.answers[0], 2);
  M.checks.one.at = 'results';
  M.checkSet('one', 0, 1);
  assert.equal(M.checks.one.answers[0], 2, 'no new answer after the results show');
  M.checks.one.at = 0;
  M.checks.one.saving = true;
  M.checkSet('one', 0, 3);
  assert.equal(M.checks.one.answers[0], 2, 'no new answer while it saves');
  M.checks.one.saving = false;
  M.screen = null;
}

function testModuleTwoUnchanged() {
  // Module 2 registers the same way and keeps its own saved-place prefix.
  const m2 = run("HdeskLearn.get('its-10')");
  assert.equal(m2.config.keepPrefix, 'its10-player-');
  assert.equal(m2.config.lock, undefined, 'Module 2 has no lock');
  assert.equal(m2.config.gates, undefined, 'or gates');
}

// Module 4's opt-in keys (2026-12-17), on a second invented module: a heading
// that names a reading (`headingReadings`), a page titled by an h5 or an h
// block, a hook on part clicks (`onPart`), inline text in an explorer, and a box
// with no title. (A reading's own What You'll Learn: testReadingHeadingExtras.)
function testModuleFourKeys() {
  run(`
  var partCalls = [];
  var fixtureB = HdeskLearn.register({
    moduleKey: 'its-98', moduleNumber: 8, program: 'it-support', keepPrefix: 'its98-player-',
    headingReadings: { '1b': 'Before You Start' },
    onPart: (key, value) => partCalls.push([key, value]),
    lessons: [{ title: 'Fixture B', learn: ['First idea', 'Second idea'], blocks: [
      { h: 'Reading 1 · Alpha' }, { p: 'Alpha text.' },
      { h: 'Before You Start' }, { p: 'Beta text.' }, { h5: 'Titled by block' }, { h: 'Titled by heading' },
    ] }],
    player: { 1: [{ title: 'Alpha Page', at: [0] }], '1b': [{ h: 1, at: [0] }, { h: 2, at: [0] }] },
    steps: [
      { num: '8.1', section: 'learn', icon: 'ri-flag-line', reading: 1, target: 'its98-reading-1', short: 'Alpha', title: 'Alpha' },
      { num: '8.2', section: 'learn', icon: 'ri-flag-line', reading: '1b', target: 'its98-reading-1b', short: 'Beta', title: 'Beta' },
    ],
    state: { id: 'its98-page-v1', load: (user) => LabRuntime.loadCaseState('its98-page-v1', 'its-98', user, {}), save: () => {}, get: () => ({}) },
  });
  `);
  const B = run('fixtureB');
  const u = user('heading');
  // The mapped heading starts reading '1b'; the heading with a "Reading N" number starts reading 1.
  assert.deepEqual(plain(B.reading(1).blocks.map((b) => b.p)), ['Alpha text.'], 'reading 1 ends at the mapped heading');
  assert.deepEqual(plain(B.reading('1b').blocks.map((b) => b.p || b.h5 || b.h)), ['Beta text.', 'Titled by block', 'Titled by heading']);
  assert.match(B.kit.blocks([{ h: 'Before You Start' }]), /<h4 id="its98-reading-1b">Lesson 8\.2 · Before You Start<\/h4>/, 'the heading shows the step number, never Reading');
  assert.match(B.kit.blocks([{ h: 'Not a reading' }]), /<h4>Not a reading<\/h4>/, 'another heading stays as written');
  B.user = u;
  B.player = { reading: '1b', page: 0 };
  let html = B.playerHtml({ slug: 'it-support', weekGroups: [], modules: {} });
  assert.match(html, /<h2[^>]*data-hdl-page-title>Titled by block<\/h2>/, 'a page may be titled by an h5 block');
  B.player = { reading: '1b', page: 1 };
  html = B.playerHtml({ slug: 'it-support', weekGroups: [], modules: {} });
  assert.match(html, /<h2[^>]*data-hdl-page-title>Titled by heading<\/h2>/, 'or by an h block');
  // onPart hears a part click once, with its key and value.
  const button = { dataset: { hdlSet: 'sort0', value: 'IaaS', k: 'sort0:IaaS' }, closest: () => null };
  B.playerClick({ target: { closest: (selector) => (selector.includes('data-hdl-set') ? button : null) } });
  assert.deepEqual(plain(run('partCalls')), [['sort0', 'IaaS']]);
  B.player = null;
  B.ui = {};
  // An explorer shows **bold** and `code` in its labels and details; a box with no title draws no title line.
  const k = B.kit;
  B.ui = { rows: ['0'], 'rows-current': '0' };
  const explorer = k.explorer('rows', { caption: 'Rows', head: ['Name', 'Detail'], rows: [['**Bold** `cmd`', 'a `b` **c**']] }, 'Click a row.', 'rows');
  assert.match(explorer, /<strong><strong>Bold<\/strong> <code class="hdl-code">cmd<\/code><\/strong>/);
  assert.match(explorer, /<b>Detail:<\/b> a <code class="hdl-code">b<\/code> <strong>c<\/strong>/);
  B.ui = {};
  assert.deepEqual(plain(run('HdeskLearn.svg.boxLines')({ text: 'Only words' }, 300, { pad: 12, title: 19, text: 18, lh: 24, charW: 0.56 })), [{ text: 'Only words', cls: 'its01-dg-text' }]);
}

// Module 12's options (2026-12-30), on an invented capstone module. Each is off
// unless a module sets it: the older fixtures above have none of them.
function testCapstoneOptions() {
  run(`
  var fixtureCState = {};
  var fixtureC = HdeskLearn.register({
    moduleKey: 'its-96', moduleNumber: 6, program: 'it-support', keepPrefix: 'its96-player-',
    lessons: [{ title: 'Last', learn: [], blocks: [{ h: 'Reading 1 · Review' }, { quote: ['First **line**.', 'Second line.'] }] }],
    player: { 1: [{ title: 'Review', at: [0] }] },
    sections: [{ id: 'learn', title: 'Learn It', icon: 'ri-book-open-line', verb: 'Done' }, { id: 'prove', title: 'Prove It', icon: 'ri-award-line', verb: 'Passed' }],
    steps: [
      { num: '6.1', section: 'learn', icon: 'ri-book-open-line', reading: 1, target: 'its96-reading-1', short: 'Review', title: 'Review' },
      { num: '6.2', section: 'learn', icon: 'ri-question-line', check: 'one', target: 'its96-check-one', short: 'Check', title: 'Check' },
      { num: '6.3', section: 'prove', icon: 'ri-award-line', labKey: 'lab-its-96-capstone', target: 'its96-capstone', short: 'Capstone', title: 'Capstone' },
    ],
    checks: { one: { data: { title: 'Readiness Check', questions: [
      { q: 'Sky?', choices: ['Red', 'Blue'], answer: 1, why: 'Blue.', ifWrong: ['Look up.', null], topic: 'Colors of the sky', lesson: '6.1' },
      { q: 'Leaf?', choices: ['Green', 'Gray'], answer: 0, why: 'Green.', ifWrong: [null, 'Look again.'] },
    ] }, saved: ['oneDone', 'oneAt', 'onePicks'], passTenths: 7 } },
    prove: { labKey: 'lab-its-96-capstone', name: 'Capstone', needsAll: true, facts: ['Time: 1 hr'], summary: 'One shift.' },
    newPages: { 1: { before: '2026-01-01', text: 'This lesson has new pages.' } },
    state: { id: 'its96-page-v1', load: () => fixtureCState, save: (done) => { if (done) done(true); }, get: () => fixtureCState },
  });
  `);
  const C = run('fixtureC');
  const prog = { slug: 'it-support', weekGroups: [], modules: { 'its-96': { number: 6, title: 'Fixture C', durationMinutes: 60 } } };
  const u = user('capstone-options');
  const reading = (date) => ({ 'its-96-readings-v1': { readings: { 'its-96-reading-1': date } } });
  const fill = (date, checked) => {
    u.remoteCaseState = { 'its-96': reading(date) };
    ctx.localStorage.clear();
    run(`fixtureCState = ${JSON.stringify({ oneDone: checked, oneAt: checked ? '2026-06-01T00:00:00Z' : null, onePicks: checked ? { 0: [1], 1: [0] } : null })}`);
    C.loadedFor = null;
    return C.view(u, prog);
  };
  let html = fill(undefined, false);
  // The Prove It waits for every step before it, Learn It included.
  const last = C.config.steps[2];
  assert.equal(C.locked(last, u), true);
  assert.match(html, /Finish Lesson 6\.1 and Check 6\.2 to unlock your capstone\./);
  // A failed read of the lab attempts doesn't lift this lock.
  assert.equal(C.locked(last, { ...u, labAttemptsLoaded: false }), true);
  assert.equal(C.locked(last, { ...u, isAdmin: true }), false);
  assert.doesNotMatch(html, /new pages/, 'no done mark, no line');

  // Done before the cutoff: the line shows. Done on or after it: no line.
  html = fill('2025-12-31T10:00:00Z', false);
  assert.match(html, /<span class="hdl-row-note">This lesson has new pages\.<\/span>/);
  assert.match(html, /Finish Check 6\.2 to unlock your capstone\./);
  C.player = { reading: 1, page: 0 };
  assert.match(C.playerHtml(prog), /<p class="hdl-new-pages">This lesson has new pages\.<\/p>/);
  C.player = null;
  assert.doesNotMatch(fill('2026-01-01T00:00:00Z', false), /new pages/);

  // Every step done: the Prove It opens, and its screen uses the capstone words.
  html = fill('2026-06-01T00:00:00Z', true);
  assert.equal(C.locked(last, u), false);
  C.screen = 'prove';
  html = C.view(u, prog);
  assert.match(html, /Start the Capstone<\/a>/);
  assert.match(html, /<li>Time: 1 hr<\/li>/);
  assert.doesNotMatch(html, /Start Prove It|Once you submit/);

  // A result names its topic and links to its lesson; a question without one draws as before.
  C.screen = 'one';
  C.checks.one.at = null; // the start screen, not the saved pass's results
  assert.match(C.view(u, prog), /<p>2 questions\. To pass, get 2 right \(70%\)\. You can retake it\.<\/p>/, 'the start screen says how long it is and what passes');
  C.checkAction('start');
  C.checkChoose(0); C.checkAction('next'); C.checkChoose(0); C.checkAction('submit');
  html = C.view(u, prog);
  assert.equal((html.match(/hdl-result-topic/g) || []).length, 1);
  assert.match(html, /Colors of the sky · <button type="button" class="hdl-result-lesson" data-hdl-lesson="6\.1" data-k="lesson:0">Review Lesson 6\.1<\/button>/);
  // A lesson from another module is a link to that module's page.
  C.config.checks.one.data.questions[0].lesson = '4.4';
  assert.match(C.view(u, prog), /Colors of the sky · <a class="hdl-result-lesson" href="#\/program\/it-support\/module\/4" data-hdl-other-lesson="4\.4" data-k="lesson:0">Review Lesson 4\.4<\/a>/);
  C.screen = null;

  assert.match(C.kit.blocks([{ quote: ['First **line**.', 'Second line.'] }]), /^<blockquote class="hdl-quote"><p>First <strong>line<\/strong>\.<\/p><p>Second line\.<\/p><\/blockquote>$/);
}

// Flip cards and the pending announcement (2026-12-17). Each flip card has its
// own live region, so opening one card never repeats another. A redraw of the
// same page before the refill (a save landing) keeps the announcement on the
// region now on the page; a newer pick replaces it; leaving the page cancels it.
async function testFlipCardAnnouncements() {
  run(`
  var fixtureF = HdeskLearn.register({
    moduleKey: 'its-97', moduleNumber: 7, program: 'it-support', keepPrefix: 'its97-player-',
    lessons: [{ title: 'Flips', learn: [], blocks: [{ h: 'Reading 1 · Flips' }, { p: 'Text.' }] }],
    player: { 1: [{ title: 'Cards', at: [0], parts: ['flips'] }, { title: 'Next', at: [] }] },
    parts: { flips: (list, k) => k.cards('flip', [{ name: 'A', front: '', back: '<p>Back A</p>' }, { name: 'B', front: '', back: '<p>Back B</p>' }], 'Open') },
    steps: [{ num: '7.1', section: 'learn', icon: 'ri-flag-line', reading: 1, target: 'its97-reading-1', short: 'Flips', title: 'Flips' }],
    state: { id: 'its97-page-v1', load: (user) => LabRuntime.loadCaseState('its97-page-v1', 'its-97', user, {}), save: () => {}, get: () => ({}) },
  });
  `);
  const F = run('fixtureF');
  F.user = user('flips');
  F.ui = {};
  F.player = { reading: 1, page: 0 };
  // A page whose live regions are rebuilt on every redraw, each keeping its own writes.
  const main = {
    set innerHTML(html) {
      this.html = html;
      this.live = [...html.matchAll(/data-live="([^"]+)"[^>]*>([\s\S]*?)<\/div>/g)].map(([, key, inner]) => {
        const region = { key, inner, writes: [], get innerHTML() { return this.inner; }, set innerHTML(v) { this.inner = v; this.writes.push(v); } };
        return region;
      });
    },
    get innerHTML() { return this.html; },
    querySelector: () => null,
    querySelectorAll(selector) { const key = /data-live="([^"]+)"/.exec(selector)[1]; return this.live.filter((r) => r.key === key); },
    contains: () => false,
  };
  const live = (key) => main.live.find((r) => r.key === key);
  const realDocument = ctx.document;
  ctx.document = { querySelector: (sel) => (sel.endsWith('[data-hdl-main]') ? main : null), activeElement: null };
  const click = (i) => {
    const button = { className: 'hdl-flip', dataset: { hdlAdd: 'flip', value: String(i), k: `flip:${i}` }, closest: () => null };
    F.playerClick({ target: { closest: (selector) => (selector.includes('data-hdl-add') ? button : null) } });
  };
  const wait = () => new Promise((resolve) => setTimeout(resolve, 150));
  try {
    main.innerHTML = F.playerHtml({ slug: 'it-support', weekGroups: [], modules: {} });
    assert.deepEqual(main.live.map((r) => r.key), ['flip:0', 'flip:1'], 'each card has its own live region');
    click(0);
    await wait();
    click(1);
    assert.deepEqual(live('flip:0').writes, [], 'opening card B leaves card A alone');
    assert.deepEqual(live('flip:1').writes, [''], 'card B is cleared for its announcement');
    // A save lands and redraws the same page before the refill.
    const before = live('flip:1');
    F.draw();
    await wait();
    assert.deepEqual(before.writes, [''], 'nothing is written to the region that left the page');
    assert.deepEqual(live('flip:1').writes, ['', '<p>Back B</p>'], 'the region on the page is cleared and refilled');
    assert.deepEqual(live('flip:0').writes, []);
    // A newer pick replaces the pending one.
    click(0);
    click(1);
    await wait();
    assert.deepEqual(live('flip:0').writes, [], 'the replaced announcement is not refilled');
    assert.deepEqual(live('flip:1').writes, ['', '<p>Back B</p>']);
    // Another page, or Module Home, cancels it.
    click(1);
    let cleared = live('flip:1');
    F.player = { reading: 1, page: 1 };
    F.draw();
    F.player = { reading: 1, page: 0 };
    F.draw();
    await wait();
    assert.deepEqual(cleared.writes, [''], 'going to another page cancels the refill');
    assert.deepEqual(live('flip:1').writes, [], 'and coming back announces nothing');
    click(1);
    cleared = live('flip:1');
    F.player = null;
    await wait();
    assert.deepEqual(cleared.writes, [''], 'leaving for Module Home cancels the refill');
  } finally {
    ctx.document = realDocument;
    F.player = null;
  }
}

// "Review Lesson 9.2" in another module opens Module 9 at that lesson, once.
async function testReviewLinkOpensTheLesson() {
  const u = user('review-link');
  fresh(u, { startDone: true });
  const realDocument = ctx.document;
  const realShow = M.show;
  const realHash = ctx.window.location.hash;
  let click;
  ctx.document = Object.create(realDocument, { querySelector: { value: () => ({ addEventListener: (type, fn) => { if (type === 'click' && !click) click = fn; }, querySelector: () => null, querySelectorAll: () => [] }) } });
  try {
    M.wire(() => {});
    const link = { dataset: { hdlOtherLesson: M.stepsOf(u).find((step) => step.reading !== undefined && !M.locked(step)).num } };
    click({ target: { closest: (selector) => (selector === '[data-hdl-other-lesson]' ? link : null) } });
    M.player = null;
    M.wire(() => {});
    assert.ok(M.player, 'the lesson opens when its module draws');
    M.player = null;
    M.wire(() => {});
    assert.equal(M.player, null, 'and only once');
  } finally { ctx.document = realDocument; M.show = realShow; ctx.window.location.hash = realHash; M.player = null; }
}

(async () => {
  testModuleFourKeys();
  await testReviewLinkOpensTheLesson();
  testLessonsAndStringIds();
  testShuffles();
  await testStringIdSaves();
  testGateAndPageWithoutQuestions();
  testSourceLessonDoneByItsModule();
  testChecksSaveToTheirOwnFields();
  testTwoFieldSetsCountWhenBothTrue();
  testFullPassRule();
  await testLastPageSavesWhenGateOpens();
  await testTickOpensLastGate();
  testPlaceVersion();
  testOwnStudentIds();
  testResendWithoutPicks();
  await testLock();
  testNoMinutes();
  testParts();
  testOrder();
  testPageParts();
  testInlineCode();
  testLastReading();
  await testReadingHeadingExtras();
  testStartHereOptions();
  testCheckInsideAPage();
  testCheckChoiceCode();
  await testStillSignedIn();
  await testFlipCardAnnouncements();
  testNextModuleLine();
  testHomeRefreshKeepsFocus();
  testCapstoneOptions();
  testModuleTwoUnchanged();
  console.log('hdesk-learn-engine tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
