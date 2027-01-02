// Help Desk Module 12 (key its-12) course page, on the shared Learn It engine
// (2026-12-30): portal/it-support-module-12.js, -12-player.js and -12.css.
//
//   - The catalogue: one filed lesson of 30 minutes and the capstone lab of
//     210, 240 in all, keys and minutes unchanged; the page still carries the
//     filed 240 the curriculum checker reads.
//   - Seven steps: Lessons 12.1 to 12.3 (5, 4 and 3 pages), three readiness
//     checks and the capstone. Lesson 12.1's last page is today's lesson, word
//     for word.
//   - The checks: 27, 36 and 18 questions of four choices, answer places
//     balanced, no wrong line naming the right answer, pass at 19, 26 and 13,
//     each saved to its own fields, a failed save takes the tick off.
//   - Today's saved marks stay; the old check's pass counts for no new check.
//   - The capstone opens only after all six steps before it.
//   - Nothing the repository must not publish: no capstone ticket, fixture or
//     expected answer.
// The portal runs in tests/portal-vm.js. Synthetic data only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ROOT = path.join(__dirname, '..');
const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
ctx.render = () => {};
ctx.currentUser = async () => null;
// A random source of 0.999999 keeps every shuffle in the written order; the
// shuffle test below puts its own source in.
const WRITTEN_ORDER = '() => 0.999999';
run(`HdeskLearn.random = ${WRITTEN_ORDER}`);

const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const M = run('its12Learn');
const copy = (value) => JSON.parse(JSON.stringify(value));

const STATE_ID = 'its12-page-v1';
const LAB = 'lab-its-12-capstone';
const SOURCE = fs.readFileSync(path.join(ROOT, 'portal/it-support-module-12.js'), 'utf8');
const PLAYER_SOURCE = fs.readFileSync(path.join(ROOT, 'portal/it-support-module-12-player.js'), 'utf8');
// Capstone tickets, fixtures and causes are built from parts here so this file
// doesn't spell them out. None may appear on the page or in its files.
const NOT_PUBLISHED = new RegExp([
  ['SEC', '2143'], ['SR', '2144'], ['HD', '2145'], ['HD', '2146'], ['HD', '2147'], ['HD', '2148'], ['HD', '2149'],
  ['HD', '2252'], ['HD', '2253'], ['HD', '2254'], ['RITM', '0010165'], ['NS', 'APP02'], ['NS', 'AP', 'CONFB'], ['NS', 'PAY', 'SECURE'],
  ['North', 'Sched'], ['svc', 'northsched'], ['Quick', 'PDF'], ['Harbor', 'Packaging'], ['Grace', 'Kimball'], ['Ava', 'Robinson'], ['Owen', 'Brooks'], ['Theo', 'Grant'],
].map((parts) => parts.join(parts.length > 1 && /^[A-Z]{2,4}$/.test(parts[0]) ? '-' : ' ').replace(/ /g, '[ -]?')).join('|'), 'i');
// A certification body's name appears in one approved sentence of Lesson 12.1
// and nowhere else.
const CERT_BODY = new RegExp('Comp' + 'TIA', 'gi');
const KEY_SHOWN = /\bits-12\b/;
// The build plan's task ids never appear.
const PLAN_ID = /\b(?:[A-KM-Z]\d{2}|TD-\d{3})\b/;

const CHECKS = [
  { id: 'core1', num: '12.4', count: 27, need: 19, places: [7, 7, 7, 6], data: 'ITS12_CORE1', fields: ['core1CheckCompleted', 'core1CheckCompletedAt', 'core1CheckPicks'] },
  { id: 'core2', num: '12.5', count: 36, need: 26, places: [9, 9, 9, 9], data: 'ITS12_CORE2', fields: ['core2CheckCompleted', 'core2CheckCompletedAt', 'core2CheckPicks'] },
  { id: 'job', num: '12.6', count: 18, need: 13, places: [4, 5, 5, 4], data: 'ITS12_JOB', fields: ['jobCheckCompleted', 'jobCheckCompletedAt', 'jobCheckPicks'] },
];
const questionsOf = (check) => copy(run(check.data)).questions;
const PAGES = { 1: 5, 3: 4, 2: 3 };

function hdUser(name, extra = {}) {
  return {
    userId: `user-${name}`, email: `${name}@test.invalid`, trackCode: 'HDESK',
    enrollments: [{ programSlug: 'it-support', status: 'active', accessMode: 'full' }],
    remoteModuleProgress: {}, remoteVerifiedModuleProgress: {}, remoteModuleDetail: {},
    latestLabAttemptByKey: {}, openLabRedoFeedbackByLabKey: {}, openLabRedosByModuleKey: {}, ...extra,
  };
}
function fresh(user) {
  ctx.supabaseCalls.length = 0;
  ctx.supabaseResponder = () => ({ data: null, error: null });
  ctx.localStorage.clear();
  ctx.history.state = null;
  ctx.location.hash = '#/program/it-support/module/12';
  M.loadedFor = null;
  M.player = null;
  M.screen = null;
  M.ui = {};
  return M.view(user, HD);
}
async function flush() {
  LabRuntime.flushAllCaseStateWrites();
  for (let i = 0; i < 8; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}
async function quiet(fn) {
  const original = ctx.console.error;
  ctx.console.error = () => {};
  try { return await fn(); } finally { ctx.console.error = original; }
}
const words = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ');
const lessonPage = (reading, page) => { M.player = { reading, page }; const html = M.playerHtml(HD); M.player = null; return html; };
const lessonHtml = (reading) => Array.from({ length: PAGES[reading] }, (_, i) => lessonPage(reading, i)).join('\n');
const saved = (user) => LabRuntime.load(STATE_ID, user, {});
// Takes a check with the first `right` questions answered right and the rest wrong.
function take(check, right) {
  M.screen = check.id;
  M.checkAction('start');
  const questions = questionsOf(check);
  questions.forEach((q, i) => {
    M.checkChoose(i < right ? q.answer : (q.answer + 1) % 4);
    M.checkAction(i < questions.length - 1 ? 'next' : 'submit');
  });
}
// A student whose account holds these lesson marks and this page state.
function userWith(name, readingNumbers, pageState = {}) {
  const readings = {};
  readingNumbers.forEach((n) => { readings[`its-12-reading-${n}`] = '2026-12-31T10:00:00Z'; });
  return hdUser(name, { remoteCaseState: { 'its-12': { 'its-12-readings-v1': { readings }, [STATE_ID]: pageState } } });
}
const passed = (check) => ({ [check.fields[0]]: true, [check.fields[1]]: '2026-12-31T10:00:00Z' });

/* ------------------------------------------------------------ catalogue */

function testCatalogue() {
  const m = HD.modules['its-12'];
  assert.deepEqual([m.number, m.week, m.durationMinutes, m.lessons, m.labs, m.isCapstone], [12, 6, 240, 1, 1, true]);
  assert.deepEqual(copy(m.curriculumItems.map((item) => [item.key, item.title, item.durationMinutes, item.parentAllocations.map((a) => [a.code, a.minutes])])), [
    ['its-12-lesson-01', 'Your Capstone: What to Expect', 30, [['ITHD-101.9', 30]]],
  ], 'the filed lesson key, title, minutes and parent are unchanged');
  const labs = copy(run('LABS').filter((l) => l.module === 'its-12'));
  assert.deepEqual(labs.map((l) => [l.key, l.instructionalMinutes, l.isCapstone === true, l.parentAllocations.map((a) => [a.code, a.minutes])]), [[LAB, 210, true, [['ITHD-101.9', 210]]]]);
  const text = JSON.stringify({ labs, summary: m.summary, objectives: m.curriculumItems.map((i) => i.objective) });
  assert.doesNotMatch(text, NOT_PUBLISHED, 'no catalogue text names a capstone ticket or fixture');
  assert.doesNotMatch(text, new RegExp(CERT_BODY.source, 'i'));
  assert.doesNotMatch(JSON.stringify({ summary: m.summary, objectives: m.curriculumItems.map((i) => i.objective) }), KEY_SHOWN);
  assert.match(fs.readFileSync(path.join(ROOT, 'bin/its-curriculum-check.js'), 'utf8'), /'its-12': \[240\]/, 'the filed 240 is unchanged');
  // The page's lesson entry carries the filed 240 on one line.
  assert.match(SOURCE, /title: 'Your Capstone: What to Expect', minutes: 240,/);
}

/* ----------------------------------------------------------------- page */

function testHome() {
  const html = fresh(hdUser('m12home'));
  assert.match(html, /class="hdl-shell its12-shell"/);
  M.config.steps.forEach((step) => assert.ok(html.includes(`data-hdl-go="${step.target}"`), `a row for ${step.num}`));
  assert.deepEqual(copy(M.config.steps.map((s) => s.num)), ['12.1', '12.2', '12.3', '12.4', '12.5', '12.6', '12.7']);
  const shown = words(html);
  ['Core 1 Review: The Exam’s Five Domains', 'Core 2 Review: The Exam’s Four Domains', 'How the Capstone Works',
    'Readiness Check: Core 1', 'Readiness Check: Core 2', 'Readiness Check: On-the-Job Skills', 'Capstone: One Support Shift']
    .forEach((title) => assert.ok(shown.includes(title), title));
  assert.ok(shown.includes('Competencies: all nine · A+ Core 1 and Core 2 (review).'));
  const facts = copy(run(`HdeskLearn.homeFacts('its-12', PROGRAMS.find((p) => p.slug === 'it-support').modules['its-12'])`));
  assert.deepEqual([facts.lessons, facts.labs, facts.decks], [6, 1, undefined], 'the card: six lessons and checks, one lab, no flashcards');
}

function testLessons() {
  const user = hdUser('m12lessons');
  const home = fresh(user);
  const lessons = { 1: lessonHtml(1), 3: lessonHtml(3), 2: lessonHtml(2) };
  const all = [home, lessons[1], lessons[3], lessons[2]].join('\n');
  const shown = words(all);
  assert.doesNotMatch(shown, KEY_SHOWN, 'no module key in the words a student reads');
  assert.doesNotMatch(all, NOT_PUBLISHED, 'no capstone ticket, fixture or cause on the page');
  assert.doesNotMatch(SOURCE + PLAYER_SOURCE, NOT_PUBLISHED, 'nor in the page files');
  assert.doesNotMatch(shown, PLAN_ID, 'no plan task id on the page');
  assert.doesNotMatch(SOURCE + PLAYER_SOURCE, PLAN_ID, 'no plan task id in the page files');
  assert.doesNotMatch(SOURCE + PLAYER_SOURCE, /Windows Server 20\d\d/i);
  assert.equal((all.match(CERT_BODY) || []).length, 1, 'the certification body is named once');
  assert.equal(((SOURCE + PLAYER_SOURCE).match(CERT_BODY) || []).length, 1);
  assert.match(words(lessonPage(1, 4)), new RegExp(`${CERT_BODY.source} lists these as symptoms`, 'i'), 'in the approved sentence');
  // One warm-up opens each review lesson; every review page has its activity and checks.
  [1, 3].forEach((reading) => {
    assert.ok(M.config.player[reading][0].warm, `reading ${reading} opens with a warm-up`);
    M.config.player[reading].forEach((page, i) => {
      assert.match(lessonPage(reading, i), /Which Would You Do First\?/, `reading ${reading} page ${i + 1} has the activity`);
      assert.ok(page.check, `reading ${reading} page ${i + 1} has a check`);
      const qs = [page.check, ...(page.more || []), ...(page.warm ? [page.warm] : [])];
      qs.forEach((q) => {
        assert.equal(q.options.length, 3, `${page.title}: page checks have three choices`);
        q.options.forEach(([choice, why], n) => {
          assert.ok(choice && why, `${page.title}: every choice has feedback`);
          if (n !== q.answer) assert.ok(!why.toLowerCase().includes(q.options[q.answer][0].toLowerCase()), `${page.title}: wrong feedback doesn’t name the right answer`);
        });
      });
    });
  });
  // Lesson 12.3: the capstone's page, three tables in all, two diagrams.
  assert.match(lessons[1], /Table 1 · A\+ domain 5\.0 review/);
  assert.match(lessons[2], /Table 2 · How the capstone is scored/);
  assert.match(lessons[2], /Table 3 · The KB article template/);
  assert.match(lessons[2], /<td[^>]*>10<\/td>[^]*<td[^>]*>65<\/td>[^]*<td[^>]*>15<\/td>[^]*<td[^>]*>10<\/td>/, 'Table 2’s points add to 100');
  assert.match(lessonPage(1, 4), /Diagram 1 · Symptom to first action/);
  assert.match(lessons[2], /Diagram 2 · One capstone shift/);
  assert.match(lessonPage(1, 4), /<svg class="its01-dg-wide"[^]*<svg class="its01-dg-narrow"/);
  const capstone = words(lessons[2]);
  assert.match(capstone, /Plan about three and a half hours\./);
  assert.match(capstone, /Critical Error - Not Passed/);
  assert.match(capstone, /seven tickets are waiting, plus up to three more that arrive during the shift/);
  assert.match(capstone, /The order of tickets inside a band is not scored/);
  assert.match(capstone, /Fix or workaround is now Resolution/);
  assert.match(capstone, /The three readiness checks come next\. When all three lessons are marked done and all three checks are passed, the capstone shift opens\./);
  assert.doesNotMatch(capstone, /ranking a P1 ticket below a P3/, 'no list of critical-error triggers');
  // Today's "coming up" line shows once Lesson 12.1 is done and its last page's
  // checks are right.
  fresh(userWith('m12done', [1]));
  const last = M.config.player[1][4];
  [last.check, ...(last.more || [])].forEach((q, i) => { M.picks[`1.4.${i}`] = [q.answer]; });
  assert.match(words(lessonPage(1, 4)), /You’ll use these habits on every ticket in the capstone shift\. Nothing in the shift is new\./);
  M.picks = {};
}

// Page 5 of Lesson 12.1 is the lesson that was there before, word for word.
function testTodaysLessonIsPageFive() {
  fresh(hdUser('m12today'));
  const html = lessonPage(1, 4);
  const shown = words(html.replace(/<\/?(strong|b|em)>/g, ''));
  [
    'Every module from 4 to 10 taught you part of hardware and network troubleshooting. This page puts it together. Nothing here is new: each row names where you learned it.',
    'The method doesn’t change:',
    'Ask what the user sees and what changed.',
    'Check the simple and likely thing first.',
    'Change one thing at a time.',
    'Stop when the next step needs a part, a tool or an account you don’t have.',
    'At that point you escalate with evidence: what you saw, when it started, what you tried and what happened.',
    'Two rules come before any table:',
    'If something smells of burning, smokes or swells, keep people away, and switch off and unplug only if that is safe, then escalate.',
    'If a drive might be failing, back up before you change anything.',
    'No power, no lights, no fans', 'Fans run, beeps, no picture', 'Random shutdowns or restarts under load', 'Burning smell, smoke, swollen parts',
    'Blue screen', 'Clicking drive, S.M.A.R.T. warning, slow file access', 'RAID “degraded” or one disk “failed”', '“No signal”, fuzzy or cut-off picture',
    'Dim screen, flicker, dead pixels, touch in the wrong place', 'Battery drains fast, phone hot, swollen case',
    'No, limited or intermittent network; slow; calls break up', 'Printer streaks, smears, jams, garbled pages',
    'When you’re not sure which row fits, ask: does it happen for one person or many? Many people at once usually means something shared',
  ].forEach((line) => assert.ok(shown.includes(line), line));
  assert.equal((html.match(/<th scope="row"|<tr>/g) || []).length >= 12, true, 'the twelve rows');
}

function testActivity() {
  fresh(hdUser('m12activity'));
  assert.doesNotMatch(lessonPage(1, 0), /Not first\./, 'nothing is judged before a pick');
  M.ui['first-1-0'] = '1';
  const html = words(lessonPage(1, 0));
  assert.match(html, /Not first\. Power and water together do the most harm\./);
  assert.match(html, /Leave it off, and bring it in/, 'the other choices stay');
  M.ui['first-1-0'] = '0';
  assert.match(words(lessonPage(1, 0)), /Right\. Power is what ruins a wet board\./);
}

/* ----------------------------------------------------------- the checks */

function testCheckContent() {
  const seen = [];
  CHECKS.forEach((check) => {
    const questions = questionsOf(check);
    assert.equal(questions.length, check.count, `${check.id}: ${check.count} questions`);
    assert.equal(Math.ceil((check.count * 7) / 10), check.need);
    assert.deepEqual([0, 1, 2, 3].map((p) => questions.filter((q) => q.answer === p).length), check.places, `${check.id}: right answers by place`);
    questions.forEach((q, i) => {
      const at = `${check.id} question ${i + 1}`;
      assert.ok(q.choices.length >= 4, `${at} has at least four choices`);
      assert.equal(new Set(q.choices).size, q.choices.length, `${at}: no choice twice`);
      assert.ok(q.why && q.why.length > 10, `${at} has a why`);
      assert.equal(q.ifWrong.length, q.choices.length);
      q.ifWrong.forEach((line, k) => {
        if (k === q.answer) return assert.equal(line, null, `${at}: no line on the right answer`);
        assert.ok(line && line.length > 5, `${at}: a line for choice ${k + 1}`);
        assert.ok(!line.toLowerCase().includes(q.choices[q.answer].toLowerCase().replace(/[“”".]/g, '')), `${at}: wrong line ${k + 1} doesn’t name the right answer`);
        // The choices are shuffled, so no line leans on a letter.
        assert.doesNotMatch(line, /(^|[\s(])[A-D]\)|\b(choice|option) [A-D]\b/, `${at}: no letter in an if-wrong line`);
        return undefined;
      });
      assert.ok(q.topic && /^\d+\.\d+$/.test(q.lesson), `${at} names its topic and lesson`);
      seen.push(q.q);
    });
    assert.doesNotMatch(JSON.stringify(questions), NOT_PUBLISHED, 'no question names a capstone ticket or fixture');
    assert.doesNotMatch(JSON.stringify(questions), new RegExp(CERT_BODY.source, 'i'));
  });
  assert.equal(new Set(seen).size, 81, 'no question repeats another');
  // One question for each job competency, twice over.
  const tags = questionsOf(CHECKS[2]).map((q) => q.tag).sort();
  assert.deepEqual(tags, ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9'].flatMap((c) => [c, c]));
  // Every A+ objective once.
  assert.equal(new Set(questionsOf(CHECKS[0]).map((q) => q.tag)).size, 27);
  assert.equal(new Set(questionsOf(CHECKS[1]).map((q) => q.tag)).size, 36);
}

// Every "Review Lesson M.N" on a result is a real lesson of that module. These
// ones are added by the open lesson pull requests for Modules 7 to 11 (checked
// on their branches, 2026-12-30), which merge before this page does.
const PENDING_LESSONS = ['7.9', '7.10', '7.11', '7.12', '8.6', '8.7', '8.8', '8.9', '9.6', '9.7', '9.8', '9.9', '10.4', '10.5', '11.6', '11.8', '11.10'];
function testLessonLinksExist() {
  const lessons = new Set();
  Object.keys(HD.modules).forEach((key) => {
    const config = run(`(HdeskLearn.get('${key}') || { config: null }).config`);
    if (config) config.steps.filter((s) => s.reading !== undefined).forEach((s) => lessons.add(s.num));
  });
  const absent = [...new Set(CHECKS.flatMap((check) => questionsOf(check).map((q) => q.lesson)))].filter((n) => !lessons.has(n));
  assert.deepEqual(absent.filter((n) => !PENDING_LESSONS.includes(n)), [], 'every lesson a result points at is on the page of its module');
  if (absent.length) console.log(`     NOT ON THIS BRANCH YET (arrives with the Module 7 to 11 lessons): ${absent.join(', ')}`);
}

function testResultsNameTopicAndLesson() {
  const user = hdUser('m12results');
  fresh(user);
  take(CHECKS[0], 0);
  const html = M.view(user, HD);
  const questions = questionsOf(CHECKS[0]);
  assert.equal((html.match(/hdl-result-topic/g) || []).length, 27);
  assert.match(html, /Network server roles · <a class="hdl-result-lesson" href="#\/program\/it-support\/module\/7" data-hdl-other-lesson="7\.1" data-k="lesson:0">Review Lesson 7\.1<\/a>/);
  questions.forEach((q) => assert.ok(!words(html).includes(`(${q.tag})`) && !words(html).includes(`[${q.tag}]`), `${q.tag} is not shown`));
  assert.ok(words(html).includes(questions[0].ifWrong[(questions[0].answer + 1) % 4]), 'a wrong answer says why it is wrong');
  assert.ok(!words(html).includes(questions[0].why), 'and not why the right one is right');
  M.screen = null;
}

function testShufflesEveryAttempt() {
  run('HdeskLearn.random = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })()');
  try {
    const orders = [];
    ['m12shuffle-a', 'm12shuffle-b'].forEach((name) => {
      fresh(hdUser(name));
      M.screen = 'core1';
      M.checkAction('start');
      orders.push(copy(M.checks.core1.order));
    });
    assert.notDeepEqual(orders[0], orders[1], 'two attempts, two orders');
    orders[0].c.forEach((order) => assert.deepEqual([...order].sort(), [0, 1, 2, 3], 'a permutation of the four choices'));
    assert.ok(orders[0].c.some((order) => order.join('') !== '0123'), 'choices move');
  } finally {
    run(`HdeskLearn.random = ${WRITTEN_ORDER}`);
    M.screen = null;
  }
}

function testPassMarksAndOwnFlags() {
  CHECKS.forEach((check) => {
    let user = hdUser(`m12under-${check.id}`);
    fresh(user);
    take(check, check.need - 1);
    assert.notEqual(saved(user)[check.fields[0]], true, `${check.id}: ${check.need - 1} of ${check.count} is not a pass`);
    assert.equal(M.checkCompleted(check.id), false);

    user = hdUser(`m12pass-${check.id}`);
    fresh(user);
    take(check, check.need);
    const state = saved(user);
    assert.equal(state[check.fields[0]], true, `${check.id}: ${check.need} of ${check.count} passes`);
    assert.ok(state[check.fields[1]]);
    assert.equal(Object.keys(state[check.fields[2]]).length, check.count, 'the answers are kept');
    CHECKS.filter((other) => other !== check).forEach((other) => assert.notEqual(state[other.fields[0]], true, `${check.id} leaves ${other.id} alone`));
    assert.deepEqual([state.score, state.bestScore], [0, 0], 'no score saved');
    assert.equal(ctx.supabaseCalls.filter((c) => c.table === 'lab_attempts').length, 0, 'a check saves no lab attempt');
  });
  M.screen = null;
}

async function testSaveThatFailsTakesTheTickOff() {
  const user = hdUser('m12save', { remoteCaseState: {} });
  fresh(user);
  ctx.supabaseResponder = (call) => (call.op === 'select' ? { data: { case_state: {} }, error: null } : { data: null, error: { message: 'write failed' } });
  take(CHECKS[2], CHECKS[2].count);
  await quiet(flush);
  const html = M.view(user, HD);
  assert.match(words(html), /didn’t save/);
  assert.match(html, /data-hdl-quiz="retry"/);
  assert.equal(M.checkCompleted('job'), false, 'a pass that did not save does not count');
  ctx.supabaseResponder = (call) => (call.op === 'select' ? { data: { case_state: {} }, error: null } : { data: [{ module_key: 'its-12' }], error: null });
  ctx.supabaseCalls.length = 0;
  M.checkAction('retry');
  await flush();
  const writes = ctx.supabaseCalls.filter((c) => c.table === 'module_progress' && c.payload && c.payload.case_state);
  assert.ok(writes.some((w) => w.payload.case_state[STATE_ID] && w.payload.case_state[STATE_ID].jobCheckCompleted === true), 'the retry sends the pass to the account');
  assert.equal(M.checkCompleted('job'), true);
  M.screen = null;
}

/* --------------------------------------------------- today's saved marks */

function testTodaysSavedMarksStay() {
  const user = hdUser('m12old', {
    remoteCaseState: { 'its-12': {
      'its-12-readings-v1': { readings: { 'its-12-reading-1': '2026-12-01T10:00:00Z', 'its-12-reading-2': '2026-12-01T11:00:00Z' } },
      [STATE_ID]: { readinessCheckCompleted: true, readinessCheckCompletedAt: '2026-12-01T12:00:00Z' },
    } },
  });
  const html = fresh(user);
  const states = Object.fromEntries(M.config.steps.map((s) => [s.num, new RegExp(`data-hdl-go="${s.target}">[\\s\\S]*?<span class="hdl-chip">([^<]+)<`).exec(html)[1]]));
  assert.equal(states['12.1'], 'Done', 'the saved first reading is Lesson 12.1');
  assert.equal(states['12.3'], 'Done', 'the saved second reading is Lesson 12.3');
  assert.notEqual(states['12.2'], 'Done');
  ['12.4', '12.5', '12.6'].forEach((num) => assert.notEqual(states[num], 'Done', 'the old check counts for no new one'));
  assert.equal(states['12.7'], 'Locked');
  assert.match(html, /Finish Lesson 12\.2, Check 12\.4, Check 12\.5, and Check 12\.6 to unlock your capstone\./);
  assert.match(html, /<span class="hdl-row-note">This lesson has four new pages\.<\/span>/);
  // A new pass keeps the old record beside it.
  take(CHECKS[0], CHECKS[0].count);
  assert.equal(saved(user).readinessCheckCompleted, true, 'the old pass stays in the saved state');
  assert.equal(saved(user).core1CheckCompleted, true);
  M.screen = null;
}

/* ------------------------------------------------------- the capstone */

async function testCapstoneOpensAfterAllSix() {
  const capstone = M.config.steps[6];
  const readings = [1, 3, 2];
  const setUp = (name, skip) => {
    const state = {};
    CHECKS.forEach((check) => { if (check.num !== skip) Object.assign(state, passed(check)); });
    const user = userWith(name, readings.filter((_, i) => `12.${i + 1}` !== skip), state);
    return { user, html: fresh(user) };
  };
  ['12.1', '12.2', '12.3', '12.4', '12.5', '12.6'].forEach((num) => {
    const { user, html } = setUp(`m12need-${num}`, num);
    assert.equal(M.locked(capstone, user), true, `locked without ${num}`);
    const name = `${Number(num.split('.')[1]) <= 3 ? 'Lesson' : 'Check'} ${num}`;
    assert.ok(html.includes(`Finish ${name} to unlock your capstone.`), `the lock names ${name}; it says: ${(/Finish [^<]* to unlock your capstone\./.exec(html) || ['nothing'])[0]}`);
    M.screen = 'prove';
    assert.doesNotMatch(M.view(user, HD), /data-hdl-prove-launch/, `no launch without ${num}`);
    M.screen = null;
  });
  const { user } = setUp('m12open', null);
  assert.equal(M.locked(capstone, user), false, 'all six done: open');
  M.screen = 'prove';
  const html = M.view(user, HD);
  assert.match(html, /href="[^"]*\?prove=its-12[^"]*"[^>]*data-hdl-prove-launch|data-hdl-prove-launch[^>]*href="[^"]*\?prove=its-12/);
  assert.match(html, /Start the Capstone<\/a>/);
  assert.match(html, />Capstone · Graded by Your Instructor</, 'the heading says Capstone, like the button');
  assert.ok(words(html).includes(`Time: ${run('formatInstructionalMinutes(210)')} (about 3½ hours)`));
  assert.match(words(html), /There are no coaches, no hints and no feedback before you submit\./);
  M.screen = null;
}

// The capstone review sheet's objectives table (added 2026-12-30).
const OBJECTIVES = copy(run('HDESK_OBJECTIVES'));
// Guided Lab parts that arrive with the open pull requests for Modules 7 to 10
// (each checked on its branch, 2026-12-30), as module number then part letter.
const PENDING_PARTS = ['7B', '7C', '7D', '8C', '8D', '9D', '9E', '10C'];

function testObjectiveRows() {
  assert.equal(OBJECTIVES.core1.length, 27);
  assert.equal(OBJECTIVES.core2.length, 36);
  [['core1', 0], ['core2', 1]].forEach(([core, index]) => {
    const codes = OBJECTIVES[core].map((row) => row[0]);
    assert.deepEqual([...codes].sort(), questionsOf(CHECKS[index]).map((q) => q.tag).sort(), `${core}: one row for each objective the check asks about`);
    OBJECTIVES[core].forEach((row) => assert.ok(row.length === 3 && row.every((cell) => cell.trim() && !/[<>&]/.test(cell)), `${core} ${row[0]} is plain text`));
  });
}

function testObjectiveNamesExist() {
  const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
  const pageOf = (number) => {
    const key = Object.keys(HD.modules).find((k) => HD.modules[k].number === number);
    return read(`portal/it-support-module-${key.slice(4)}.js`);
  };
  const tickets = read('ui/helpdesk-data.js');
  // "4-C to 4-J" names every letter between, in the table and in the sources.
  const expand = (value) => value.replace(/\b(\d+)-([A-L]) to \1-([A-L])\b/g, (all, module, from, to) => (
    Array.from({ length: to.charCodeAt(0) - from.charCodeAt(0) + 1 }, (_, i) => `${module}-${String.fromCharCode(from.charCodeAt(0) + i)}`).join(', ')));
  const sources = expand(tickets + read('ui/helpdesk-coaches.js') + Array.from({ length: 11 }, (_, i) => pageOf(i + 1)).join('\n'));
  const absentParts = [];
  [...OBJECTIVES.core1, ...OBJECTIVES.core2].forEach(([code, , performed]) => {
    // Tickets go by their letter: a number here could be a graded ticket's.
    assert.doesNotMatch(performed, /\b(?:HD|SEC|SR)-\d{4}\b/, `${code} names no ticket number`);
    (expand(performed).match(/\b\d+-[A-L]\b/g) || []).forEach((name) => assert.match(sources, new RegExp(`\\b${name}\\b`), `${code}: ticket ${name} exists`));
    // "Module 4, Parts A and D": each part is on that module's page.
    performed.split(';').forEach((clause) => {
      const module = Number((clause.match(/Module (\d+)/) || [])[1]);
      if (!module) return;
      (clause.match(/Parts? [A-E](?: and (?:Part )?[A-E])*/g) || []).forEach((named) => {
        (named.match(/\b[A-E]\b/g) || []).forEach((letter) => {
          // Module 4's page writes "Part B" and on, and leaves Part A unnamed.
          const written = module === 4 && letter === 'A' ? '(?:[A-E](?:, | and ))*[AB]' : `(?:[A-E](?:, | and ))*${letter}`;
          if (!new RegExp(`Parts? ${written}\\b`).test(pageOf(module))) absentParts.push(`${module}${letter}`);
        });
      });
    });
  });
  const absent = [...new Set(absentParts)];
  const unknown = absent.filter((part) => !PENDING_PARTS.includes(part));
  assert.ok(!unknown.length, `every part named is on its module page (missing: ${unknown.join(', ')})`);
  if (absent.length) console.log(`     PARTS NOT ON THIS BRANCH YET (module and letter): ${absent.join(', ')}`);
}

function testObjectivesAreStaffOnly() {
  const row = {
    id: 'attempt-m12', lab_key: LAB, track_code: 'HDESK', student_id: 'synthetic-hdesk', score: 74, pass_threshold: 70,
    completed_at: '2026-12-30T10:00:00Z', result: { kind: 'hdesk-prove' },
  };
  const Sheet = run('AdminSubmissionSheet');
  const staff = Sheet.render(row);
  assert.match(staff, /<details class="ass-reference" data-capstone-objectives><summary>A\+ objectives/, 'folded: no open attribute');
  assert.equal((staff.match(/<th scope="row">/g) || []).length, 63);
  assert.ok(staff.includes('<th scope="row">Core 1 2.3</th><td>Module 7 · Lesson 7.1</td><td>Module 7, server tickets</td><td>Readiness Check: Core 1</td>'));
  assert.ok(staff.includes('<td>Readiness Check: Core 2</td>'));
  assert.doesNotMatch(staff, /, question \d/, 'no question number: every attempt shuffles them');
  // The card where a waiting capstone is graded carries it too.
  const grading = run('itsProveGradingCard')({ lead: row, name: 'Synthetic Student', labTitles: ['Capstone'] }, false);
  assert.match(grading, /data-its-prove-grade=/);
  assert.equal((grading.match(/data-capstone-objectives/g) || []).length, 1);
  assert.doesNotMatch(run('itsProveGradingCard')({ lead: { ...row, lab_key: 'lab-its-04-prove-it' }, name: 'Synthetic Student', labTitles: ['Prove It'] }, false), /data-capstone-objectives/);
  assert.doesNotMatch(staff, /In the capstone/);
  const student = Sheet.renderStudent({ ...row, reviewed_at: '2026-12-30T11:00:00Z' });
  assert.ok(student.includes('Your marked lab'));
  assert.doesNotMatch(student, /data-capstone-objectives|Reviewed by|Readiness Check/);
}

(async () => {
  const tests = [
    testCatalogue, testHome, testLessons, testTodaysLessonIsPageFive, testActivity,
    testCheckContent, testLessonLinksExist, testResultsNameTopicAndLesson, testShufflesEveryAttempt, testPassMarksAndOwnFlags,
    testSaveThatFailsTakesTheTickOff, testTodaysSavedMarksStay, testCapstoneOpensAfterAllSix,
    testObjectiveRows, testObjectiveNamesExist, testObjectivesAreStaffOnly,
  ];
  let failed = 0;
  for (const test of tests) {
    try {
      await test();
      console.log(`ok   ${test.name}`);
    } catch (err) {
      failed += 1;
      console.log(`FAIL ${test.name}\n     ${String(err && err.stack).split('\n').slice(0, 8).join('\n     ')}`);
    }
  }
  if (failed) { console.log(`${failed} of ${tests.length} failed`); process.exit(1); }
  console.log(`all ${tests.length} passed`);
  process.exit(0);
})();
