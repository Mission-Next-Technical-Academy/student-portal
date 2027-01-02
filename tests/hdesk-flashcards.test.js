// The shared Help Desk flashcard viewer (portal/it-support-learn-engine.js) and
// Module 1's deck (portal/it-support-module-01-cards.js). Added 2026-12-27.
//
//   - The deck: 93 cards in 11 sets, unique ids, each on a real Module 1 lesson.
//   - One side at a time; Got It and Still Learning; Swap Sides; Mixed Review.
//   - Marks stay in the browser, per student and module, and go at Sign Out.
//     Nothing is sent to the server: no score, no completion.
//   - Locked while Start Here is. The arrow keys work only inside the deck.
//
// Synthetic data only. The portal runs in tests/portal-vm.js.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
run("var M1 = HdeskLearn.get('its-01')");
// The engine shuffles; this order keeps everything as filed.
run('HdeskLearn.random = () => 0.999999');
ctx.render = () => {};
// The test storage has no length or key(), which Sign Out lists keys with.
Object.defineProperty(ctx.localStorage, 'length', { get() { return Object.keys(this._s).length; } });
ctx.localStorage.key = function key(i) { return Object.keys(this._s)[i]; };

const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const deck = JSON.parse(JSON.stringify(run('ITS01_CARDS')));
const STATE_ID = 'its01-lms-validation-v1';
const VERSION = '2026-11-15';
const startDone = { aupReadVersion: VERSION, aupAcknowledged: true, aupVersion: VERSION, orientationCheckCompleted: true, orientationCheckCompletedAt: '2026-12-01T10:05:00Z' };
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

const student = (name, extra = {}, state = startDone) => ({
  userId: `user-deck-${name}`, email: `${name}@test.invalid`, trackCode: 'HDESK',
  enrollments: [{ programSlug: 'it-support', status: 'active', accessMode: 'full' }],
  remoteModuleProgress: {}, remoteVerifiedModuleProgress: {}, remoteModuleDetail: {},
  latestLabAttemptByKey: {}, openLabRedoFeedbackByLabKey: {}, openLabRedosByModuleKey: {},
  remoteCaseState: { 'its-01': { [STATE_ID]: state } }, ...extra,
});
const page = () => run("MODULE_LABS['it-support/1']");
function signIn(user) {
  run('M1.reset(); M1.ui = {}; M1.screen = null; M1.player = null; M1.loadedFor = null');
  return page().view(user, HD);
}
const act = (name, value) => run('M1.deckAction')(name, value);
const screen = () => run('M1.deckHtml()');
const marks = (user) => LabRuntime.load('its01-flashcards', user).marks || {};
const card = (id) => deck.cards.find((c) => c.id === id);

function testDeck() {
  assert.equal(deck.sets.length, 11);
  assert.equal(deck.cards.length, 93);
  assert.equal(new Set(deck.cards.map((c) => c.id)).size, 93, 'ids are unique');
  assert.deepEqual(deck.sets.map((s) => deck.cards.filter((c) => c.set === s.id).length), [9, 8, 5, 7, 10, 6, 10, 10, 10, 8, 10]);
  const lessons = JSON.parse(JSON.stringify(run('ITS01_STEPS'))).filter((s) => s.reading !== undefined).map((s) => s.num);
  deck.cards.forEach((c) => {
    assert.ok(c.front && c.back, c.id);
    assert.match(c.id, new RegExp(`^${c.set}-\\d+$`));
    assert.equal(c.lesson, deck.sets.find((s) => s.id === c.set).lesson, `${c.id}: its set's lesson`);
    assert.ok(lessons.includes(c.lesson), `${c.id}: a Module 1 lesson`);
  });
  assert.deepEqual(deck.cards.filter((c) => c.exam).map((c) => c.id), ['s07-4', 's08-6', 's08-7', 's09-3', 's09-6', 's10-3', 's11-1', 's11-2']);
}

// Module 2's deck (portal/it-support-module-10-cards.js, 2026-12-28).
function testModuleTwoDeck() {
  const two = JSON.parse(JSON.stringify(run('ITS10_CARDS')));
  assert.equal(two.sets.length, 14);
  assert.equal(two.cards.length, 133);
  assert.equal(new Set(two.cards.map((c) => c.id)).size, 133, 'ids are unique');
  assert.deepEqual(two.sets.map((s) => two.cards.filter((c) => c.set === s.id).length), [10, 9, 10, 10, 8, 9, 10, 9, 10, 10, 9, 9, 10, 10]);
  const lessons = JSON.parse(JSON.stringify(run('ITS10_STEPS'))).filter((s) => s.reading !== undefined).map((s) => s.num);
  assert.deepEqual(lessons, ['2.1', '2.2', '2.3', '2.4', '2.5', '2.6']);
  two.cards.forEach((c) => {
    assert.ok(c.front && c.back, c.id);
    assert.match(c.id, new RegExp(`^${c.set}-\\d+$`));
    assert.equal(c.lesson, two.sets.find((s) => s.id === c.set).lesson, `${c.id}: its set's lesson`);
    assert.ok(lessons.includes(c.lesson), `${c.id}: a Module 2 lesson`);
  });
  assert.equal(two.cards.filter((c) => c.exam).length, 14, 'the cards whose exam name differs');
  // Module Home counts one deck and links to it.
  const facts = JSON.parse(JSON.stringify(run("HdeskLearn.homeFacts('its-10', PROGRAMS.find((p) => p.slug === 'it-support').modules['its-10'])")));
  assert.deepEqual([facts.lessons, facts.labs, facts.decks], [8, 3, 1]);
}

function testLockedUntilStartHere() {
  const user = student('locked', {}, {});
  const home = signIn(user);
  assert.match(home, /id="its01-flashcards"/);
  assert.match(text(screen()), /Finish Start Here first/);
  assert.match(screen(), /Go to Start Here/);
  assert.doesNotMatch(screen(), /data-hdl-deck-act/);
  act('set', 's01');
  assert.equal(run('M1.deck'), null, 'no run starts while locked');
  // Staff are never locked.
  signIn(student('staff', { isInstructor: true }, {}));
  assert.match(screen(), /data-hdl-deck-act="mixed"/);
}

function testPicker() {
  const home = signIn(student('picker'));
  assert.match(home, /<h2 id="its01-flashcards-title" tabindex="-1">Flashcards<\/h2>/);
  assert.match(home, /Flashcards are optional and are not graded\./);
  assert.match(home, /data-hdl-jump="its01-flashcards"/, 'Module Home links to the deck');
  assert.ok(home.indexOf('id="its01-flashcards"') < home.indexOf('id="its01-sources"'));
  assert.match(screen(), />Mixed Review · 10 cards</);
  assert.equal(screen().match(/data-hdl-deck-act="set"/g).length, 11);
  assert.match(text(screen()), /Lesson 1\.1 · The Help Desk Role and Support Tiers The Company and the Tiers 9 cards/);
  assert.match(text(screen()), /Lesson 1\.5 · AI at the Help Desk/);
}

function testRunASet() {
  const user = student('run');
  signIn(user);
  const writes = ctx.supabaseCalls.length;
  act('set', 's03');
  assert.match(text(screen()), /^Card 1 of 5 Reported Flip Card/);
  assert.ok(!screen().includes(card('s03-1').back), 'the answer is not on the page before the flip');
  act('flip');
  assert.match(text(screen()), /What the user said, in their words\. From Lesson 1\.2/);
  assert.doesNotMatch(screen(), /hdl-deck-term/);
  ['got', 'learning', 'got', 'got', 'learning'].forEach((mark) => act(mark));
  assert.match(text(screen()), /^You marked 3 of 5 Got It\. Run Still Learning Cards Again Back to Sets$/);
  act('again');
  assert.match(text(screen()), /^Card 1 of 2 Tried/);
  act('got');
  act('got');
  assert.match(text(screen()), /^You marked 2 of 2 Got It\. Every card is Got It\. Back to Sets$/);
  act('sets');
  assert.match(text(screen()), /Work Notes 5 cards · 5 marked Got It/);
  assert.equal(ctx.supabaseCalls.length, writes, 'nothing is sent to the server');
}

function testSwapExamAndShuffle() {
  signIn(student('swap'));
  act('set', 's07');
  act('next');
  act('next');
  act('next');
  assert.match(text(screen()), /Logon banner or legal notice On the Exam: Splash screen/);
  act('flip');
  assert.doesNotMatch(screen(), /On the Exam/, 'the exam name sits with the term');
  act('prev');
  assert.match(text(screen()), /^Card 3 of 10/);
  act('swap');
  assert.match(screen(), /aria-pressed="true">Swap Sides/);
  assert.match(text(screen()), /From Lesson 1\.4/, 'the meaning shows first');
  act('flip');
  assert.match(screen(), /hdl-deck-term/);
  const before = [...run('M1.deck.cards')].sort();
  run('HdeskLearn.random = () => 0');
  act('shuffle');
  run('HdeskLearn.random = () => 0.999999');
  assert.deepEqual([...run('M1.deck.cards')].sort(), before, 'the same cards');
  assert.equal(run('M1.deck.at'), 0);
}

function testMixedReview() {
  signIn(student('mixed'));
  run('HdeskLearn.random = () => 0');
  act('mixed');
  run('HdeskLearn.random = () => 0.999999');
  const cards = [...run('M1.deck.cards')];
  assert.equal(cards.length, 10);
  assert.equal(new Set(cards).size, 10);
  assert.ok(cards.some((i) => i >= 10), 'drawn from the whole deck');
}

function testMarksPerStudentAndSignOut() {
  const first = student('first');
  signIn(first);
  act('set', 's01');
  act('got');
  assert.equal(marks(first)['s01-1'], 'got');
  const second = student('second');
  signIn(second);
  assert.equal(run('M1.deck'), null, 'another student starts at the picker');
  assert.deepEqual(Object.keys(marks(second)), []);
  assert.doesNotMatch(screen(), /marked Got It/);
  assert.equal(LabRuntime.load('its10-flashcards', first).marks, undefined, 'per module');
  LabRuntime.clearStudentLocalState(first);
  assert.deepEqual(Object.keys(marks(first)), [], 'Sign Out removes them');
}

// The wired page: a click starts a set; arrow keys turn cards only in the deck.
function testClickAndArrowKeys() {
  signIn(student('keys'));
  const listeners = {};
  // The test document ignores assignments, so swap the whole object.
  const real = ctx.document;
  ctx.document = {
    querySelector: (selector) => (selector === '.its01-shell' ? { addEventListener: (type, fn) => { listeners[type] = fn; }, querySelector: () => null, querySelectorAll: () => [] } : null),
    querySelectorAll: () => [], getElementById: () => null,
  };
  try {
    run('M1.wire')(() => {});
    listeners.click({ preventDefault() {}, target: { closest: (s) => (s === '[data-hdl-deck-act]' ? { dataset: { hdlDeckAct: 'set', value: 's01' } } : null) } });
    assert.equal(run('M1.deck.cards.length'), 9);
    const key = (name, inDeck, extra = {}) => listeners.keydown({ key: name, preventDefault() {}, target: { closest: (s) => (inDeck && s === '.hdl-deck' ? {} : null) }, ...extra });
    key('ArrowRight', false);
    assert.equal(run('M1.deck.at'), 0, 'outside the deck the keys do nothing');
    key('ArrowRight', true);
    assert.equal(run('M1.deck.at'), 1);
    key('ArrowLeft', true, { altKey: true });
    assert.equal(run('M1.deck.at'), 1, 'the browser’s Back shortcut is left alone');
    key('ArrowLeft', true);
    assert.equal(run('M1.deck.at'), 0);
  } finally {
    ctx.document = real;
  }
}

// Module 3's deck (2026-12-28): 98 cards in 13 sets, on its five lessons.
function testModuleThreeDeck() {
  const three = JSON.parse(JSON.stringify(run('ITS11_CARDS')));
  assert.equal(three.sets.length, 13);
  assert.equal(three.cards.length, 98);
  assert.equal(new Set(three.cards.map((c) => c.id)).size, 98, 'ids are unique');
  assert.deepEqual(three.sets.map((s) => three.cards.filter((c) => c.set === s.id).length), [6, 5, 9, 6, 8, 8, 7, 9, 8, 10, 7, 7, 8]);
  const lessons = JSON.parse(JSON.stringify(run('ITS11_STEPS'))).filter((s) => s.reading !== undefined).map((s) => s.num);
  assert.deepEqual(lessons, ['3.1', '3.2', '3.3', '3.4', '3.5']);
  three.cards.forEach((c) => {
    assert.ok(c.front && c.back, c.id);
    assert.match(c.id, new RegExp(`^${c.set}-\\d+$`));
    assert.equal(c.lesson, three.sets.find((s) => s.id === c.set).lesson, `${c.id}: its set's lesson`);
    assert.ok(lessons.includes(c.lesson), `${c.id}: a Module 3 lesson`);
  });
  assert.deepEqual(three.cards.filter((c) => c.exam).map((c) => c.id), ['s06-3', 's09-2', 's10-8', 's13-7']);
  assert.equal(run("HdeskLearn.get('its-11').config.flashcards"), run('ITS11_CARDS'), 'registered');
}

// Module 10's deck (2026-12-30): 140 cards in 19 sets, on its six lessons.
function testModuleTenDeck() {
  const ten = JSON.parse(JSON.stringify(run('ITS08_CARDS')));
  assert.equal(ten.sets.length, 19);
  assert.equal(ten.cards.length, 140);
  assert.equal(new Set(ten.cards.map((c) => c.id)).size, 140, 'ids are unique');
  assert.deepEqual(ten.sets.map((s) => ten.cards.filter((c) => c.set === s.id).length), [9, 6, 6, 7, 5, 7, 8, 5, 9, 7, 10, 8, 8, 10, 6, 7, 8, 8, 6]);
  const lessons = JSON.parse(JSON.stringify(run('ITS08_STEPS'))).filter((s) => s.reading !== undefined).map((s) => s.num);
  assert.deepEqual(lessons, ['10.1', '10.2', '10.3', '10.4', '10.5', '10.6']);
  ten.cards.forEach((c) => {
    assert.ok(c.front && c.back, c.id);
    assert.match(c.id, new RegExp(`^${c.set}-\\d+$`));
    assert.equal(c.lesson, ten.sets.find((s) => s.id === c.set).lesson, `${c.id}: its set's lesson`);
    assert.ok(lessons.includes(c.lesson), `${c.id}: a Module 10 lesson`);
  });
  assert.deepEqual(ten.cards.filter((c) => c.exam).map((c) => c.id), ['n07-1', 'n07-4', 'n07-6', 'n08-3', 'n12-4', 'n14-1', 'n15-3', 'n16-1', 'n16-6']);
  assert.equal(run("HdeskLearn.get('its-08').config.flashcards"), run('ITS08_CARDS'), 'registered');
  // Module Home counts one deck.
  const facts = JSON.parse(JSON.stringify(run("HdeskLearn.homeFacts('its-08', PROGRAMS.find((p) => p.slug === 'it-support').modules['its-08'])")));
  assert.deepEqual([facts.lessons, facts.labs, facts.decks], [9, 3, 1]);
}

const tests = [testDeck, testModuleTwoDeck, testModuleThreeDeck, testModuleTenDeck,testLockedUntilStartHere, testPicker, testRunASet, testSwapExamAndShuffle, testMixedReview, testMarksPerStudentAndSignOut, testClickAndArrowKeys];
tests.forEach((test) => test());
console.log(`hdesk-flashcards: all ${tests.length} passed`);
