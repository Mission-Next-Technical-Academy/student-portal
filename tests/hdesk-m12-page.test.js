// Help Desk Module 12 (key its-12) course page, portal/it-support-module-12.js
// and portal/it-support-module-12.css, on the Module 11 page pattern:
//
//   - The catalogue: one filed lesson of 30 minutes and the capstone lab of
//     210, 240 in all, keys and minutes unchanged; the page still carries the
//     filed 240 the curriculum checker reads, and shows the lesson as 30.
//   - The page: shown as Module 12 in week 6, two reading cards (Readings 1 and
//     2 of Lesson 12.1) with "Mark as done" keys its-12-reading-1 and -2, three
//     tables, two numbered diagrams, all nine competencies and A+ 5.1 to 5.6.
//   - The Capstone Readiness Check: 27 questions (9 + 18), answer positions
//     balanced in the data and shuffled on every attempt, complete at 19 of 27
//     (18 is not), a failed save takes the tick off, a save still on its way
//     doesn't count.
//   - The capstone card: locked until both readings are done and the check is
//     complete; no launch button and no message handling until the capstone is
//     scored.
//   - Nothing the repository must not publish: no capstone ticket, fixture or
//     expected answer, and no letter in an "if wrong" line.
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

const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const page = () => run(`MODULE_LABS['it-support/12']`);
const copy = (value) => JSON.parse(JSON.stringify(value));

const STATE_ID = 'its12-page-v1';
const LAB = 'lab-its-12-capstone';
const PAGE_FILE = path.join(ROOT, 'portal/it-support-module-12.js');
const CSS_FILE = path.join(ROOT, 'portal/it-support-module-12.css');
const SOURCE = fs.readFileSync(PAGE_FILE, 'utf8');
// Capstone tickets, fixtures and causes are built from parts here so this file
// doesn't spell them out. None may appear on the page or in its file.
const NOT_PUBLISHED = new RegExp([
  ['SEC', '2143'], ['SR', '2144'], ['HD', '2145'], ['HD', '2146'], ['HD', '2147'], ['HD', '2148'], ['HD', '2149'],
  ['HD', '2252'], ['HD', '2253'], ['HD', '2254'], ['RITM', '0010165'], ['NS', 'APP02'], ['NS', 'AP', 'CONFB'], ['NS', 'PAY', 'SECURE'],
  ['North', 'Sched'], ['svc', 'northsched'], ['Quick', 'PDF'], ['Harbor', 'Packaging'], ['Grace', 'Kimball'], ['Ava', 'Robinson'], ['Owen', 'Brooks'], ['Theo', 'Grant'],
].map((parts) => parts.join(parts.length > 1 && /^[A-Z]{2,4}$/.test(parts[0]) ? '-' : ' ').replace(/ /g, '[ -]?')).join('|'), 'i');
// A certification body's name never appears; no module key shows to a student.
const BANNED = new RegExp('Comp' + 'TIA', 'i');
const KEY_SHOWN = /\bits-12\b/;
// The build plan's task ids never appear.
const PLAN_ID = /\b(?:[A-KM-Z]\d{2}|TD-\d{3})\b/;

function hdUser(name = 'm12page') {
  return {
    userId: `user-${name}`, email: `${name}@test.invalid`, trackCode: 'HDESK',
    enrollments: [{ programSlug: 'it-support', status: 'active', accessMode: 'full' }],
    remoteModuleProgress: {}, remoteVerifiedModuleProgress: {}, remoteModuleDetail: {},
    latestLabAttemptByKey: {}, openLabRedoFeedbackByLabKey: {}, openLabRedosByModuleKey: {},
  };
}
function fresh() {
  ctx.supabaseCalls.length = 0;
  ctx.supabaseResponder = () => ({ data: null, error: null });
  ctx.localStorage.clear();
  run('its12CheckAnswers = {}; its12CheckPicks = {}; its12CheckAttempt = 0; its12CheckSaveFailed = false; its12CheckSaving = false; its12CheckAnswersUser = null;');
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
const check = () => copy(run('ITS12_CHECK'));
const readingCard = (html, n) => {
  const start = html.indexOf(`data-its12-reading="${n}"`);
  assert.ok(start >= 0, `Reading ${n}`);
  const open = html.lastIndexOf('<details', start);
  return html.slice(open, html.indexOf('</details>', start) + '</details>'.length);
};
const figures = (html) => html.split('<figure ').slice(1).map((piece) => piece.slice(0, piece.indexOf('</figure>')));
const section = (html, id) => {
  const start = html.indexOf(`id="${id}"`);
  assert.ok(start >= 0, `section ${id}`);
  return html.slice(start, html.indexOf('</section>', start));
};
function markReadings(user, numbers = [1, 2]) {
  const readings = {};
  numbers.forEach((n) => { readings[`its-12-reading-${n}`] = '2026-11-30T10:00:00Z'; });
  LabRuntime.saveCaseState('its-12-readings-v1', 'its-12', user, { readings }, {});
}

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
  assert.doesNotMatch(text, BANNED);
  assert.doesNotMatch(JSON.stringify({ summary: m.summary, objectives: m.curriculumItems.map((i) => i.objective) }), KEY_SHOWN);
  assert.match(fs.readFileSync(path.join(ROOT, 'bin/its-curriculum-check.js'), 'utf8'), /'its-12': \[240\]/, 'the filed 240 is unchanged');
  // The page's lesson entry carries the filed 240 on one line, and shows 30.
  assert.match(SOURCE, /title: 'Your Capstone: What to Expect', minutes: 240,/);
  assert.equal(run('ITS12_LESSON_MINUTES'), 30);
}

/* ----------------------------------------------------------------- page */

function testPageContent() {
  const user = hdUser();
  fresh();
  const html = page().view(user, HD);
  assert.match(html, /class="its12-shell"/);
  assert.match(html, /Module 12 · 4 Hours · Week 6/, 'the hero shows Module 12, 240 minutes, week 6');
  assert.match(html, /<dt>Lessons<\/dt><dd>1<\/dd>/);
  assert.match(html, /<dt>Readings<\/dt><dd>2<\/dd><\/div><div><dt>Prove It<\/dt><dd>1<\/dd>/);
  Object.values(vm.runInContext('ITS12_DIAGRAMS', ctx)).filter((d) => d.caption).forEach((d) => assert.equal(html.split(vm.runInContext('esc', ctx)(d.caption)).length - 1, 1, `a diagram caption shows once: ${d.caption}`));
  const shown = words(html);
  assert.doesNotMatch(html, BANNED, 'no banned word on the page');
  assert.doesNotMatch(shown, KEY_SHOWN, 'no module key in the words a student reads');
  assert.doesNotMatch(html, NOT_PUBLISHED, 'no capstone ticket, fixture or cause on the page');
  assert.doesNotMatch(SOURCE, NOT_PUBLISHED, 'nor in the page file');
  assert.doesNotMatch(SOURCE, BANNED, 'nor a banned word in the page file');
  assert.doesNotMatch(shown, PLAN_ID, 'no plan task id on the page');
  assert.doesNotMatch(SOURCE, PLAN_ID, 'no plan task id in the page file');
  assert.doesNotMatch(SOURCE, /Windows Server 20\d\d/i);
  assert.ok(shown.includes('Competencies: all nine · A+ Core 1 5.1 to 5.6 (review).'), 'competencies and the A+ review range are shown');
  // The old page is gone.
  assert.doesNotMatch(html, /itsw-ticket-form|data-its12-submit|Triage & Prioritization|Technical Accuracy|data-its12-reset/);
  // Two readings in one lesson.
  assert.match(html, /Lesson 12\.1 · Capstone Preparation/);
  const r1 = readingCard(html, 1);
  const r2 = readingCard(html, 2);
  assert.match(r1, /Lesson 12\.1 · Reading 1 · A\+ Domain 5\.0 Review: From Symptom to First Action/);
  assert.match(r2, /Lesson 12\.1 · Reading 2 · How the Capstone Works/);
  assert.ok(r1.includes(`Lesson 12.1 (Readings 1 and 2 together): ${run('formatInstructionalMinutes(30)')}`), 'the cards show the lesson’s 30 minutes');
  assert.equal((r1.match(/data-its-reading="its-12-reading-1"/g) || []).length, 1, 'Reading 1 has its Mark as done');
  assert.equal((r2.match(/data-its-reading="its-12-reading-2"/g) || []).length, 1, 'Reading 2 has its Mark as done');
  assert.deepEqual(copy(run('ITS12_READING_NUMBERS')), [1, 2]);
  // Tables 1 to 3 and diagrams 1 and 2, in the right readings.
  assert.match(r1, /Table 1 · A\+ domain 5\.0 review/);
  assert.equal((r1.match(/<tr>/g) || []).length, 13, 'Table 1 has a header and twelve rows');
  assert.match(r2, /Table 2 · How the capstone is scored/);
  assert.match(r2, /Table 3 · The KB article template/);
  assert.equal((html.match(/<table class="its10-table"/g) || []).length, 3, 'three tables');
  const figs = figures(html);
  assert.equal(figs.length, 2, 'two diagrams');
  assert.match(figs[0], /Diagram 1 · Symptom to first action/);
  assert.match(figs[0], /Burning smell, smoke, swelling: power off first\./);
  assert.match(figs[1], /Diagram 2 · One capstone shift/);
  assert.match(figs[1], /New tickets may arrive\./);
  figs.forEach((figure, i) => {
    assert.match(figure, /<svg class="its01-dg-wide"/);
    assert.match(figure, /<svg class="its01-dg-narrow"/);
    assert.match(figure, new RegExp(`aria-describedby="its12-dg-${i === 0 ? 'symptoms' : 'shift'}-desc"`));
  });
  // Reading 2's wording: the critical errors are generic and the plan is 3½ hours.
  assert.match(shown, /Plan about three and a half hours\./);
  assert.match(shown, /Critical Error - Not Passed/);
  assert.match(shown, /Critical errors are unsafe or harmful actions, and they score zero\./);
  assert.doesNotMatch(shown, /ranking a P1 ticket below a P3/, 'no list of critical-error triggers');
  assert.match(shown, /seven tickets are waiting, plus up to three more that arrive during the shift/);
  assert.match(shown, /The order of tickets inside a band is not scored/);
  assert.doesNotMatch(shown, /exceeds/);
  assert.match(shown, /An example KB article/);
  assert.match(shown, /An example after-action review/);
  // Table 2's points add to 100.
  assert.match(r2, /<td>10<\/td>[^]*<td>65<\/td>[^]*<td>15<\/td>[^]*<td>10<\/td>/);
  // The page file has CSS.
  assert.ok(fs.readFileSync(CSS_FILE, 'utf8').includes('.its12-shell'));
}

/* ----------------------------------------------------------- the check */

function testCheckContent() {
  const c = check();
  assert.equal(c.questions.length, 27, '27 questions');
  assert.equal(c.parts.length, 2);
  assert.deepEqual(c.parts.map((p) => p.first), [0, 9], 'Part 1 is questions 1 to 9; Part 2 is 10 to 27');
  const tags = c.questions.map((q) => q.tag);
  assert.deepEqual(tags.slice(0, 9), ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9'], 'one question for each competency');
  // Part 2 by the exam's domain weights: 5.0 five, 3.0 five, 2.0 four, 1.0 two, 4.0 two.
  const domains = {};
  tags.slice(9).forEach((tag) => { domains[tag[0]] = (domains[tag[0]] || 0) + 1; });
  assert.deepEqual(copy(domains), { 1: 2, 2: 4, 3: 5, 4: 2, 5: 5 });
  // Every question: four choices, a why, an if-wrong line for each wrong choice and none for the right one.
  c.questions.forEach((q, i) => {
    assert.equal(q.choices.length, 4, `question ${i + 1} has four choices`);
    assert.ok(q.why && q.why.length > 10, `question ${i + 1} has a why`);
    assert.equal(q.ifWrong.length, 4);
    q.ifWrong.forEach((line, k) => {
      if (k === q.answer) assert.equal(line, null, `question ${i + 1}: no line on the right answer`);
      else {
        assert.ok(line && line.length > 5, `question ${i + 1}: a line for choice ${k}`);
        // The choices are shuffled, so no line leans on a letter.
        assert.doesNotMatch(line, /(^|[\s(])[A-D]\)|\b(choice|option) [A-D]\b|\b(A|B|C|D) and (A|B|C|D)\b/, `question ${i + 1}: no letter in an if-wrong line`);
      }
    });
    assert.doesNotMatch(q.why, /(^|[\s(])[A-D]\)/);
  });
  // The authored answer positions are balanced: 7 A, 7 B, 7 C, 6 D.
  const positions = [0, 1, 2, 3].map((p) => c.questions.filter((q) => q.answer === p).length);
  assert.deepEqual(positions, [7, 7, 7, 6]);
  // No question repeats another.
  assert.equal(new Set(c.questions.map((q) => q.q)).size, 27);
  assert.doesNotMatch(JSON.stringify(c), NOT_PUBLISHED, 'no question names a capstone ticket or fixture');
  assert.doesNotMatch(JSON.stringify(c), BANNED);
}

function testTagsNeverShown() {
  const user = hdUser();
  fresh();
  const html = page().view(user, HD);
  const block = section(html, 'its12-lessons');
  assert.doesNotMatch(block, /data-tag|class="its12-tag"/);
  // No question shows its competency number or A+ objective (the tags are staff-only).
  const stems = words(block);
  check().questions.forEach((q) => assert.ok(!stems.includes(`(${q.tag})`) && !stems.includes(`[${q.tag}]`), `${q.tag} is not shown`));
  assert.ok(!/q\.tag|question\.tag/.test(SOURCE.replace(/\/\*[^]*?\*\//g, '')), 'the page code never draws a tag');
}

function testChoicesShuffleAcrossAttemptsAndStudents() {
  fresh();
  const a = hdUser('m12shuffle-a');
  const b = hdUser('m12shuffle-b');
  page().view(a, HD);
  const orders = (user) => { run(`its12User = ${JSON.stringify(user)}`); return Array.from({ length: 27 }, (_, i) => copy(run(`its12ChoiceOrder(${i})`))); };
  const first = orders(a);
  assert.deepEqual(orders(a), first, 'the same attempt always shows the same order');
  first.forEach((order) => assert.deepEqual([...order].sort(), [0, 1, 2, 3], 'a permutation of the four choices'));
  run('its12CheckAttempt = 1');
  const retake = orders(a);
  assert.notDeepEqual(retake, first, 'a retake shows the choices in a new order');
  run('its12CheckAttempt = 0');
  assert.notDeepEqual(orders(b), first, 'another student sees a different order');
  // Where the right answer shows: all four places turn up, none dominates.
  const answers = check().questions.map((q) => q.answer);
  const places = [0, 0, 0, 0];
  first.forEach((order, i) => { places[order.indexOf(answers[i])] += 1; });
  assert.ok(places.every((n) => n >= 3), `every place shows the right answer at least 3 times (${places})`);
  assert.ok(places.every((n) => n <= 12), `no place shows it more than 12 times (${places})`);
}

function testCompleteAtNineteenOfTwentySeven() {
  assert.equal(run('its12CheckNeeded()'), 19, 'the pass mark is 19 of 27');
  const answer = run('its12Answer');
  const questions = check().questions;
  const wrong = (q) => (q.answer + 1) % 4;
  const saved = (user) => LabRuntime.load(STATE_ID, user, {});

  // 19 first picks right (8 wrong first) completes it and saves only a flag and a time.
  let user = hdUser('m12pass');
  fresh();
  page().view(user, HD);
  [0, 1, 2, 3, 4, 5, 6, 7].forEach((i) => answer(i, wrong(questions[i])));
  questions.forEach((q, i) => answer(i, q.answer));
  let state = saved(user);
  assert.equal(state.readinessCheckCompleted, true, '19 of 27 is a pass');
  assert.ok(state.readinessCheckCompletedAt);
  assert.deepEqual(Object.keys(state).filter((k) => /answer|pick/i.test(k)), [], 'no answers saved');
  assert.deepEqual([state.score, state.bestScore], [0, 0], 'no score saved');
  assert.equal(ctx.supabaseCalls.filter((c) => c.table === 'lab_attempts').length, 0, 'the check saves no lab attempt');

  // 18 of 27 (66.7%) is a retake and saves nothing.
  user = hdUser('m12fail');
  fresh();
  page().view(user, HD);
  [0, 1, 2, 3, 4, 5, 6, 7, 8].forEach((i) => answer(i, wrong(questions[i])));
  questions.forEach((q, i) => answer(i, q.answer));
  state = saved(user);
  assert.notEqual(state.readinessCheckCompleted, true, '18 of 27 is not a pass');
  const html = page().view(user, HD);
  assert.match(html, /\d+ of 27 first answers right; you need 19\./);
  // Start again clears the picks; a clean pass then completes it.
  run('its12ResetCheck()');
  assert.doesNotMatch(page().view(user, HD), /first answers right|Not quite\./);
  questions.forEach((q, i) => answer(i, q.answer));
  assert.equal(saved(user).readinessCheckCompleted, true, 'a clean retake completes it');
}

// A failed retake after a saved pass says the earlier completion still counts.
async function testFailedRetakeKeepsEarlierCompletion() {
  const questions = check().questions;
  const answer = run('its12Answer');
  const user = hdUser('m12retake');
  fresh();
  page().view(user, HD);
  questions.forEach((q, i) => answer(i, q.answer));
  await flush();
  assert.equal(LabRuntime.load(STATE_ID, user, {}).readinessCheckCompleted, true);
  run('its12ResetCheck()');
  questions.forEach((q, i) => answer(i, i < 9 ? (q.answer + 1) % 4 : q.answer));
  const html = page().view(user, HD);
  assert.match(html, /\d+ of 27 first answers right; you need 19\.[^<]*Your earlier completion still counts\./);
  assert.equal(LabRuntime.load(STATE_ID, user, {}).readinessCheckCompleted, true, 'the saved completion stays');
}

async function testSaveThatFailsTakesTheTickOff() {
  const user = { ...hdUser('m12save'), remoteCaseState: {} };
  fresh();
  ctx.supabaseResponder = (call) => (call.op === 'select' ? { data: { case_state: {} }, error: null } : { data: null, error: { message: 'write failed' } });
  page().view(user, HD);
  check().questions.forEach((q, i) => run('its12Answer')(i, q.answer));
  assert.equal(run('its12CheckCompleted()'), false, 'a save still on its way doesn’t count as complete');
  await quiet(flush);
  const html = page().view(user, HD);
  assert.match(html, /Your result didn’t save\. Try again\./);
  assert.match(html, /data-its12-check-retry/);
  assert.notEqual(LabRuntime.load(STATE_ID, user, {}).readinessCheckCompleted, true, 'the tick comes off');
  assert.equal(run('its12CheckCompleted()'), false);
  ctx.supabaseResponder = (call) => (call.op === 'select' ? { data: { case_state: {} }, error: null } : { data: [{ module_key: 'its-12' }], error: null });
  ctx.supabaseCalls.length = 0;
  run('its12RetryCheckSave()');
  await flush();
  // The retry sends one save of the completion to the account, not only the local tick.
  const writes = ctx.supabaseCalls.filter((c) => c.table === 'module_progress' && c.op === 'update' && c.payload && c.payload.case_state);
  assert.equal(writes.length, 1, 'one write of the saved check');
  assert.equal(writes[0].payload.case_state[STATE_ID].readinessCheckCompleted, true);
  assert.doesNotMatch(page().view(user, HD), /didn’t save/);
  assert.equal(LabRuntime.load(STATE_ID, user, {}).readinessCheckCompleted, true);
}

/* ------------------------------------------------------ the capstone card */

async function testCapstoneCardOpensOnReadingsAndCheck() {
  const user = hdUser('m12card');
  fresh();
  let html = page().view(user, HD);
  const locked = /Opens when you’ve marked both readings done and passed the Capstone Readiness Check\./;
  assert.match(section(html, 'its12-capstone'), locked, 'locked at the start');
  assert.doesNotMatch(section(html, 'its12-capstone'), /data-its12-prove-launch/, 'no launch control while locked');
  assert.match(section(html, 'its12-capstone'), /Capstone: One Support Shift/);
  assert.match(section(html, 'its12-capstone'), /about 3½ hours/);
  assert.ok(words(section(html, 'its12-capstone')).includes(run('formatInstructionalMinutes(210)')), 'the card shows the 210 minutes');

  // Readings alone don't open it.
  markReadings(user);
  html = page().view(user, HD);
  assert.match(section(html, 'its12-capstone'), locked, 'both readings are not enough');
  assert.doesNotMatch(section(html, 'its12-capstone'), /data-its12-prove-launch/, 'no launch control with readings alone');

  // Only one reading, even with the check, doesn't open it.
  run('its12State.readinessCheckCompleted = true');
  fresh();
  const other = hdUser('m12card2');
  page().view(other, HD);
  markReadings(other, [1]);
  check().questions.forEach((q, i) => run('its12Answer')(i, q.answer));
  await flush();
  const oneReading = section(page().view(other, HD), 'its12-capstone');
  assert.match(oneReading, locked, 'one reading and the check are not enough');
  assert.doesNotMatch(oneReading, /data-its12-prove-launch/, 'no launch control with one reading and the check');
  markReadings(other, [1, 2]);
  html = page().view(other, HD);
  assert.doesNotMatch(section(html, 'its12-capstone'), locked, 'both readings and the check open the card');
  assert.match(section(html, 'its12-capstone'), /data-its12-prove-launch/, 'open: the card launches the shift');
  assert.match(html, /\?prove=its-12/, 'the launch link opens the capstone shift');
}

function testRailRows() {
  const user = hdUser('m12rail');
  fresh();
  const html = page().view(user, HD);
  ['its12-lessons', 'its12-check', 'its12-capstone'].forEach((id) => assert.match(html, new RegExp(`href="#${id}"`), `a rail row for ${id}`));
  assert.doesNotMatch(html, /href="#its12-lab/, 'no guided lab or practice rows');
}

(async () => {
  const tests = [
    testCatalogue, testPageContent, testCheckContent, testTagsNeverShown, testChoicesShuffleAcrossAttemptsAndStudents,
    testCompleteAtNineteenOfTwentySeven, testFailedRetakeKeepsEarlierCompletion, testSaveThatFailsTakesTheTickOff, testCapstoneCardOpensOnReadingsAndCheck, testRailRows,
  ];
  let failed = 0;
  for (const test of tests) {
    try {
      await test();
      console.log(`ok   ${test.name}`);
    } catch (err) {
      failed += 1;
      console.log(`FAIL ${test.name}\n     ${String(err && err.stack).split('\n').slice(0, 4).join('\n     ')}`);
    }
  }
  if (failed) { console.log(`${failed} of ${tests.length} failed`); process.exit(1); }
  console.log(`all ${tests.length} passed`);
})();
