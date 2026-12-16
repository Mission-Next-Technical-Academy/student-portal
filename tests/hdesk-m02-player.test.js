// Module 2's Learn It player (portal/it-support-module-10-player.js).
//
//   - Every block of each reading is on exactly one page (an h5 is its page's
//     title; the "Reading N" heading is the screen's own title).
//   - Pages open one check at a time; a wrong pick never opens the next.
//   - The last right check saves the reading's existing done date, once; a
//     failed save keeps the answers and says so.
//
// Synthetic data only. The portal runs in tests/portal-vm.js.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
ctx.render = () => {};
const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const player = run('ITS10_PLAYER');

const user = (name) => ({
  userId: `user-${name}`, email: `${name}@test.invalid`, trackCode: 'HDESK',
  enrollments: [{ programSlug: 'it-support', status: 'active', accessMode: 'full' }],
  remoteModuleProgress: {}, remoteVerifiedModuleProgress: {}, remoteModuleDetail: {},
  latestLabAttemptByKey: {}, openLabRedoFeedbackByLabKey: {}, openLabRedosByModuleKey: {},
});
async function flush() {
  LabRuntime.flushAllCaseStateWrites();
  for (let i = 0; i < 8; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}
const view = (u) => run(`MODULE_LABS['it-support/2']`).view(u, HD);
const open = (reading, page = 0) => run(`its10Player = { reading: ${reading}, page: ${page} }`);
const pick = (choice, question = 0) => run('its10PlayerPick')(question, choice);
const questionsOf = (page) => [page.check, ...(page.more || [])];
const dateOf = (u, n) => run('itsReadingDate')(u, 'its-10', n);
function fresh(u, responder = () => ({ data: null, error: null })) {
  ctx.localStorage.clear();
  ctx.supabaseResponder = responder;
  run('itsReadingsSaving.clear(); itsReadingsFailed.clear(); its10PlayerReset()');
  view(u);
}
function answerAll(reading) {
  player[reading].forEach((page, i) => { open(reading, i); questionsOf(page).forEach((check, q) => pick(check.answer, q)); });
}

function testCoverage() {
  [1, 2, 3].forEach((reading) => {
    const { blocks } = run('its10PlayerReading')(reading);
    assert.ok(blocks.length > 5 && !blocks.some((b) => b.h), `reading ${reading} segment`);
    const shown = player[reading].flatMap((page) => [...(page.h === undefined ? [] : [page.h]), ...page.at]);
    assert.equal([...shown].sort((a, b) => a - b).join(), Array.from(blocks, (_, i) => i).join(), `reading ${reading}: every block once`);
    player[reading].forEach((page) => {
      assert.ok(page.title || blocks[page.h].h5, 'a page title');
      [...Object.keys(page.swap || {}), ...Object.keys(page.after || {})].forEach((at) => assert.ok(page.at.includes(Number(at)), 'a part sits on a block of its page'));
      questionsOf(page).forEach((check) => assert.ok(check.options[check.answer], 'the answer is an option'));
    });
  });
  assert.equal([1, 2, 3].map((n) => player[n].length).join(), '4,7,5');
  assert.equal([1, 2, 3].map((n) => player[n].map((page) => questionsOf(page).length).join('')).join(), '2321,2232112,23212');
}

function testEveryPageDraws() {
  fresh(user('draw'));
  [1, 2, 3].forEach((reading) => player[reading].forEach((page, i) => {
    open(reading, i);
    const html = view(user('draw'));
    assert.match(html, new RegExp(`Page ${i + 1} of ${player[reading].length}`));
    assert.match(html, /Check Your Understanding/);
    assert.doesNotMatch(html, /undefined|\[object|\*\*/, `reading ${reading} page ${i + 1}`);
  }));
  // Parts built by reading the text: each found what it expected.
  open(2, 0);
  assert.match(view(user('draw')), /Caller 2/);
  open(2, 6);
  const rewrite = view(user('draw'));
  assert.match(rewrite, /its10-ticket is-good[\s\S]*Outlook can’t send – 1 user – Sales/);
  assert.match(rewrite, /0 of 8 found/);
}

async function testGatingAndSave() {
  const u = user('gate');
  fresh(u);
  open(1);
  let html = view(u);
  assert.match(html, /0 of 4 Complete/);
  assert.match(html, /data-its10-page="1" data-k="forward" disabled/);
  assert.match(html, /data-its10-page="1" data-k="page:1" disabled/);
  pick(0);
  html = view(u);
  assert.match(html, /Not quite\./);
  assert.doesNotMatch(html, /A request needs its approval/, 'a wrong pick never shows the right answer’s reason');
  assert.match(html, /data-k="forward" disabled/);
  pick(1);
  assert.match(view(u), /Question 1 of 2[\s\S]*Question 2 of 2/);
  assert.match(view(u), /data-k="forward" disabled/, 'one of two questions right is not enough');
  assert.match(view(u), /0 of 4 Complete/);
  pick(player[1][0].more[0].answer, 1);
  assert.match(view(u), /Correct\.[\s\S]*data-its10-page="1" data-k="forward">Next Page/);
  assert.equal(dateOf(u, 1), '', 'one page is not the reading');

  answerAll(1);
  assert.match(view(u), /Saving…/);
  assert.equal(dateOf(u, 1), '', 'not done until the write is confirmed');
  await flush();
  const saved = dateOf(u, 1);
  assert.match(saved, /^\d{4}-/);
  assert.match(view(u), /You Finished the Lesson[\s\S]*All 8 checks answered[\s\S]*Next: 2\.2 · /);
  // Answering again keeps the first date.
  run('its10PlayerPicks = {}');
  answerAll(1);
  await flush();
  assert.equal(dateOf(u, 1), saved);
  // A done reading has every page open, and no Done card until its last check is right again.
  run('its10PlayerPicks = {}');
  open(1, 3);
  html = view(u);
  assert.match(html, /4 of 4 Complete/);
  assert.doesNotMatch(html, /data-k="page:\d" disabled|You Finished/);
}

async function testFailedSave() {
  const u = user('fail');
  fresh(u, (call) => (call.table === 'module_progress' && ['insert', 'update'].includes(call.op)
    ? { data: null, error: { message: 'offline' } } : { data: null, error: null }));
  const log = ctx.console.error;
  ctx.console.error = () => {};
  answerAll(3);
  await flush();
  ctx.console.error = log;
  assert.equal(dateOf(u, 3), '');
  run('its10Player = null');
  assert.match(view(u), /A lesson didn’t save/, 'Home says so too');
  open(3, 4);
  assert.match(view(u), /That didn’t save, so this lesson is not marked done yet[\s\S]*Try Again/);
  assert.match(view(u), /5 of 5 Complete/, 'the answers are kept');
  ctx.supabaseResponder = () => ({ data: null, error: null });
  run('delete its10PlayerSaves[3]');
  run('its10PlayerSave')(3);
  await flush();
  assert.match(dateOf(u, 3), /^\d{4}-/);
  assert.match(view(u), /Next: 2\.4 · Knowledge Check/);
}

// Picks belong to one student.
function testNewStudentStartsFresh() {
  fresh(user('one'));
  open(1);
  pick(0);
  const html = view(user('two'));
  assert.match(html, /aria-labelledby="its10-title"/);
  assert.equal(run('its10Player'), null);
  assert.equal(Object.keys(run('its10PlayerPicks')).length, 0);
}

function testQuestionsAndNames() {
  const all = [1, 2, 3].flatMap((reading) => player[reading].flatMap(questionsOf));
  all.forEach((check) => assert.ok(check.options.length >= 3, `3 or more options: ${check.q}`));
  // Example names and ticket or article numbers are not the simulator's. INC0010231 is the reading's own.
  const sim = fs.readFileSync(path.join(__dirname, '../ui/helpdesk-data.js'), 'utf8');
  const source = fs.readFileSync(path.join(__dirname, '../portal/it-support-module-10-player.js'), 'utf8');
  const numbers = [...new Set(source.match(/\b(INC|RITM|KB)\d{7}\b/g))].filter((n) => n !== 'INC0010231');
  assert.ok(numbers.length >= 5);
  ['Yusuf', 'Anika Brandt', 'Maren', 'Keisha', 'Callum'].forEach((name) => assert.ok(source.includes(name), `${name} is used`));
  [...numbers, 'Yusuf', 'Anika Brandt', 'Maren', 'Keisha', 'Callum'].forEach((text) => assert.ok(!sim.includes(text), `${text} is not in the simulator data`));
  const explorer = run('ITS10_PARTS').fields(run('its10PlayerReading')(1).blocks);
  const row = run('its10PlayerReading')(1).blocks[5].table.rows.findIndex((cells) => cells[0] === 'Impact');
  run('its10PlayerUi')['fields-current'] = String(row);
  const impact = run('ITS10_PARTS').fields(run('its10PlayerReading')(1).blocks);
  run('its10PlayerReset()');
  assert.match(explorer + impact, /See the Priority Matrix in Lesson 2\.2/, 'the Field Explorer shows the new wording');
  const lessons = JSON.stringify(run('ITS10_LESSONS'));
  assert.doesNotMatch(lessons, /matrix below(?!\.)|See the matrix below|using the matrix below/);
}

// A browser-like history: pushState adds an entry, go() moves and fires popstate.
function fakeHistory() {
  const stack = [null];
  let at = 0;
  const api = {
    get state() { return stack[at]; },
    get depth() { return at; },
    pushState(state) { stack.splice(at + 1); stack.push(state); at += 1; },
    replaceState(state) { stack[at] = state; },
    go(delta) { at = Math.max(0, at + delta); ctx.popped = run('its10PlayerPop')({ state: stack[at] }); },
  };
  return api;
}

function testTitleScrollsIntoView() {
  const calls = [];
  ctx.testTitle = { blur: () => calls.push('blur'), focus: (o) => calls.push(`focus ${o.preventScroll}`) };
  run('var keptDocument = document; document = { querySelector: () => testTitle }');
  run('its10PlayerFocusTitle()');
  run('document = keptDocument');
  assert.deepEqual(calls, ['blur', 'focus false']);
}

async function testPlaceAndBack() {
  const u = user('place');
  fresh(u);
  // The vm's store has no length/key, which Sign Out and the other-student cleanup walk.
  run(`Object.defineProperty(localStorage, 'length', { configurable: true, get() { return Object.keys(this._s).length; } });
    localStorage.key = function (i) { return Object.keys(this._s)[i]; };`);
  const history = fakeHistory();
  ctx.testHistory = history;
  run('history = testHistory');
  ctx.window.location.hash = '#/program/it-support/module/2';
  await run('its10PlayerShow')(1);
  questionsOf(player[1][0]).forEach((check, q) => pick(check.answer, q));
  run('its10PlayerGo')(1);
  pick(2, 1);
  assert.equal(history.depth, 2, 'one entry per page');

  // A reload: page memory is gone, the browser's entry and storage are not.
  run('its10PlayerReset(); its10CheckAnswersUser = null');
  view(u);
  assert.equal(run('its10Player.page'), 1, 'the same page is open');
  assert.ok(run('its10PlayerPicks')['1.1.1'].includes(2), 'the picks are back');
  assert.ok(run('its10PageRight')(1, 0));

  // Back: the page before, then Module Home.
  history.go(-1);
  await ctx.popped;
  assert.equal(run('its10Player.page'), 0);
  history.go(-1);
  await ctx.popped;
  assert.equal(run('its10Player'), null);

  // Opening it again returns to the stored page.
  await run('its10PlayerShow')(1);
  run('its10PlayerGo')(1);
  await run('its10PlayerShow')(null);
  assert.equal(history.depth, 0, 'leaving by a link leaves no lesson entry behind');
  await run('its10PlayerShow')(1);
  assert.equal(run('its10Player.page'), 1);

  // Browser storage fails: the answers on screen survive leaving and reopening the lesson.
  run('its10PlayerReset()');
  ctx.localStorage.removeItem(LabRuntime.storageKey('its10-player-1', u));
  await run('its10PlayerShow')(1);
  run('var keptSetItem = localStorage.setItem; localStorage.setItem = () => { throw new Error("full"); };');
  pick(1);
  await run('its10PlayerShow')(null);
  await run('its10PlayerShow')(1);
  assert.deepEqual(Array.from(run('its10PlayerPicks')['1.0.0']), [1]);
  run('localStorage.setItem = keptSetItem');

  // "Next" into lesson 2, Back to Module Home, then Forward all the way into lesson 2 again.
  await run('its10PlayerShow')(2);
  const top = history.depth;
  history.go(-1);
  await ctx.popped;
  assert.equal(run('its10Player'), null);
  assert.equal(history.depth, 0);
  while (history.depth < top) { history.go(1); await ctx.popped; }
  assert.equal(run('its10Player.reading'), 2);
  await run('its10PlayerShow')(null);
  await run('its10PlayerShow')(1);
  run('its10PlayerGo')(1);

  // Sign Out removes it, and Back on the sign-in screen doesn't write it back.
  run('its10PlayerGo')(2);
  LabRuntime.clearStudentLocalState(u);
  run('its10PlayerForget()');
  history.go(-1);
  await ctx.popped;
  assert.equal(ctx.localStorage.getItem(LabRuntime.storageKey('its10-player-1', u)), null, 'Back after Sign Out stores nothing');
  assert.equal(run('its10Player'), null, 'the same student signs back in to Module Home');
  run('its10PlayerReset(); its10CheckAnswersUser = null');
  history.go(-2);
  view(u);
  await run('its10PlayerShow')(1);
  assert.equal(run('its10Player.page'), 0);
  assert.equal(Object.keys(run('its10PlayerPicks')).length, 0);

  // Another student on this browser removes it.
  run('its10PlayerGo')(0);
  pick(1);
  assert.ok(ctx.localStorage.getItem(LabRuntime.storageKey('its10-player-1', u)));
  view(user('other'));
  assert.equal(ctx.localStorage.getItem(LabRuntime.storageKey('its10-player-1', u)), null);
  view(u);
  await run('its10PlayerShow')(1);

  // Saving the lesson clears the stored place.
  answerAll(1);
  await flush();
  const key = LabRuntime.storageKey('its10-player-1', u);
  assert.equal(ctx.localStorage.getItem(key), null);
  run('history = { replaceState() {}, pushState() {} }');
}

// One "Resolved" rule: Lesson 2.1, the Ticket States picker, the page 3 check,
// the states diagram and the Knowledge Check say the same thing.
function testResolvedRule() {
  const rule = 'In this course, **Resolved** means the fix is done and confirmed, or the no-response policy in Lesson 2.2 has run its course.';
  const { blocks } = run('its10PlayerReading')(1);
  assert.ok(blocks.some((b) => (b.ul || []).includes(rule)), 'Lesson 2.1 states the rule');
  fresh(user('resolved'));
  open(1, 2);
  run("its10PlayerUi = { states: ['Resolved'], 'states-current': 'Resolved' }");
  assert.match(view(user('resolved')), /the fix is done and confirmed, or the no-response policy in Lesson 2\.2 has run its course/, 'the picker shows the rule');
  run('its10PlayerUi = {}');
  const check = player[1][2].more[0];
  assert.equal(check.q, 'In this course, when do you set a ticket to Resolved?');
  assert.equal(check.options[check.answer][0], 'When the fix is done and confirmed, or the no-response policy has run its course');
  assert.equal(check.options.length, 3);
  assert.match(run('ITS10_DIAGRAMS').states.boxes.find((b) => b.title === 'Resolved').text, /no-response policy/);
  assert.match(run('ITS10_CHECK').questions[3].ifWrong[3], /no-response policy/);
}

(async () => {
  testCoverage();
  testResolvedRule();
  testQuestionsAndNames();
  testEveryPageDraws();
  await testGatingAndSave();
  await testFailedSave();
  testNewStudentStartsFresh();
  testTitleScrollsIntoView();
  await testPlaceAndBack();
  console.log('hdesk-m02-player tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
