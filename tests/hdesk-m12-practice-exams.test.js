// Module 12's two practice exams (portal/it-support-practice-exam.js,
// portal/it-support-module-12-exams.js) and its flashcard links. Added 2027-01-02.
//
//   - 90 questions each, four performance-based ones first, with at least four
//     choices; no wrong choice's line names the right answer.
//   - Practice only: saved in the browser, gone at Sign Out, nothing sent to the
//     server, no step and no task. The clock cuts nothing off.
//   - Resources links to each module's own deck, Modules 1 to 11, in order.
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
// The test storage has no length or key(), which Sign Out lists keys with.
Object.defineProperty(ctx.localStorage, 'length', { get() { return Object.keys(this._s).length; } });
ctx.localStorage.key = function key(i) { return Object.keys(this._s)[i]; };

const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const Exam = run('HdPracticeExam');
const LabRuntime = run('LabRuntime');
const EXAMS = JSON.parse(JSON.stringify(run('ITS12_EXAMS')));
const items = (id) => JSON.parse(JSON.stringify(Exam.itemsOf(id)));
const plain = (value) => JSON.parse(JSON.stringify(value));
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

const student = (name) => ({
  userId: `user-exam-${name}`, email: `${name}@test.invalid`, trackCode: 'HDESK',
  enrollments: [{ programSlug: 'it-support', status: 'active', accessMode: 'full' }],
  remoteModuleProgress: {}, remoteVerifiedModuleProgress: {}, remoteModuleDetail: {},
  latestLabAttemptByKey: {}, openLabRedoFeedbackByLabKey: {}, openLabRedosByModuleKey: {},
  remoteCaseState: {},
});
const page = (user, number = 12) => run(`MODULE_LABS['it-support/${number}']`).view(user, HD);
const pick = (value) => Exam.change({ target: { dataset: { pxChoice: '' }, value: String(value) } });
const pickRow = (row, value) => Exam.change({ target: { dataset: { pxPrompt: String(row) }, value: String(value) } });

// Answers the question on screen, right or wrong.
function answer(id, right) {
  const a = Exam.attempt(id);
  const item = items(id)[a.order[a.at]];
  if (!item.prompts) pick(right ? item.answer : (item.answer + 1) % item.choices.length);
  else item.prompts.forEach((prompt, i) => pickRow(i, right ? i : (i + 1) % item.prompts.length));
}

function testQuestions() {
  const domains = { core1: [12, 21, 22, 10, 25], core2: [25, 25, 21, 19] };
  const lessons = new Set(Object.keys(HD.modules).flatMap((key) => run(`(HdeskLearn.get('${key}') || { config: { steps: [] } }).config.steps`)
    .filter((step) => step.reading !== undefined).map((step) => step.num)));
  Object.keys(domains).forEach((id) => {
    const list = items(id);
    assert.equal(list.length, 90, `${id}: 90 questions`);
    assert.equal(EXAMS[id].items.length, 4);
    assert.ok(list.slice(0, 4).every((item) => item.prompts) && list.slice(4).every((item) => !item.prompts));
    assert.deepEqual(Object.keys(EXAMS[id].domains).map((n) => list.filter((item) => item.tag.split('.')[0] === n).length), domains[id]);
    assert.equal(new Set(list.map((item) => item.q)).size, 90, `${id}: no question twice`);
    list.forEach((item) => {
      const where = `${id}: ${item.q}`;
      assert.match(item.tag, /^\d+\.\d+( \d+\.\d+)?$/, where);
      assert.ok(item.topic && lessons.has(item.lesson), `${where}: lesson ${item.lesson}`);
      const choices = item.prompts ? item.options : item.choices;
      assert.ok(choices.length >= 4, `${where}: at least four choices`);
      assert.equal(new Set(choices).size, choices.length, `${where}: no choice twice`);
      if (item.prompts) return;
      assert.ok(item.why, where);
      const right = item.choices[item.answer].toLowerCase().replace(/^(a|an|the) /, '').replace(/[.?]$/, '');
      const named = new RegExp(`(^|[^a-z0-9])${right.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'i');
      item.ifWrong.forEach((line, i) => {
        if (i === item.answer) return;
        assert.ok(line, `${where}: a line for each wrong choice`);
        assert.ok(!named.test(line), `${where}: "${line}" names the right answer`);
      });
    });
  });
}

function testResources() {
  const user = student('resources');
  const home = page(user);
  assert.match(home, /id="its12-resources"/);
  assert.match(text(home), /Practice Exam: Core 1 90 questions .*Practice Exam: Core 2 90 questions/);
  assert.ok(home.includes(Exam.INTRO));
  const numbers = [...home.matchAll(/data-hdl-other-deck="(\d+)"/g)].map((match) => Number(match[1]));
  assert.deepEqual(numbers, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  numbers.forEach((number) => {
    assert.ok(home.includes(`href="#/program/it-support/module/${number}"`));
    const key = Object.keys(HD.modules).find((k) => HD.modules[k].number === number);
    const section = `id="${key.replace('-', '')}-flashcards"`;
    assert.ok(page(user, number).includes(section), `Module ${number} has a flashcard deck`);
  });
  // Resources is no step, so nothing counts it and the capstone doesn't wait for it.
  assert.equal(run('ITS12_STEPS').length, 7);
  assert.ok(plain(run('ITS12_STEPS')).every((step) => !/practice|resources/i.test(`${step.title} ${step.target}`)));
  assert.equal(run("HdeskLearn.get('its-12')").config.flashcards, undefined);
}

// A deck link opens that module at its flashcards.
function testDeckLink() {
  const user = student('deck-link');
  const real = { document: ctx.document, setTimeout: ctx.setTimeout };
  const shown = [];
  const listeners = {};
  const shell = { addEventListener: (type, fn) => { listeners[type] = fn; }, querySelector: () => null, querySelectorAll: () => [] };
  const stub = (own) => ({
    querySelector: (selector) => (selector === own ? shell : null),
    querySelectorAll: () => [],
    getElementById: (id) => ({ setAttribute() {}, focus() {}, scrollIntoView() { shown.push(id); } }),
    addEventListener() {},
  });
  page(user);
  ctx.document = stub('.its12-shell');
  run("MODULE_LABS['it-support/12']").wire();
  const link = { dataset: { hdlOtherDeck: '1' } };
  listeners.click({ preventDefault() {}, target: { closest: (selector) => (selector === '[data-hdl-other-deck]' ? link : null) } });
  page(user, 1);
  ctx.document = stub('.its01-shell');
  ctx.setTimeout = (fn) => fn();
  run("HdeskLearn.get('its-01')").wire();
  assert.deepEqual(shown, ['its01-flashcards']);
  Object.assign(ctx, real);
}

function testAttempt() {
  const user = student('attempt');
  const calls = ctx.supabaseCalls.length;
  run('HdeskLearn.random = () => 0.999999');
  page(user);
  Exam.show('core1');
  // The second click of a double click on the exam button can land on a choice.
  let stopped = false;
  Exam.click({ preventDefault() { stopped = true; }, target: { closest: (selector) => (selector === '.px-choice' ? {} : null) } });
  assert.equal(stopped, true);
  assert.ok(page(user).includes(Exam.INTRO));
  assert.match(text(page(user)), /Start Exam/);
  Exam.act('start');
  const a = Exam.attempt('core1');
  assert.deepEqual(plain(a.order).slice(0, 5), [0, 1, 2, 3, 4], 'this random source keeps the written order');
  assert.notDeepEqual(plain(a.shown[2][0]), [0, 1, 2, 3, 4], 'steps never arrive already in order');
  assert.match(text(page(user)), /Question 1 of 90/);
  assert.match(page(user), /<select data-px-prompt=/);

  // Every question right but five Networking ones, so that domain falls below 80%.
  let missed = 0;
  for (let n = 0; n < 90; n += 1) {
    const at = Exam.attempt('core1');
    const item = items('core1')[at.order[at.at]];
    const miss = item.tag.startsWith('2.') && !item.prompts && missed < 5;
    if (miss) missed += 1;
    answer('core1', !miss);
    Exam.act('next');
  }
  // Leaving the student and coming back reads the attempt from the browser.
  page(student('other'));
  assert.equal(Exam.attempt('core1'), null, 'another student starts fresh');
  page(user);
  assert.equal(Object.keys(Exam.attempt('core1').answers).length, 90);
  assert.match(text(page(user)), /In progress: question 90 of 90/);
  Exam.show('core1');
  Exam.act('submit');
  const done = Exam.attempt('core1');
  assert.equal(done.done, true);
  const score = plain(Exam.score('core1', done));
  assert.deepEqual([score.got, score.percent], [85, 94]);
  assert.deepEqual(score.domains.filter((d) => d.weak).map((d) => [d.name, d.percent]), [['Networking', 76]]);
  const results = page(user);
  assert.match(text(results), /Results 94% 85 of 90 right\. Score by Domain/);
  assert.match(text(results), /Review Next Networking Start Again/);
  assert.equal([...results.matchAll(/class="hdl-result-q"/g)].length, 90);
  assert.equal([...results.matchAll(/data-hdl-other-lesson="\d+\.\d+"/g)].length, 90);
  assert.equal([...results.matchAll(/ri-close-line/g)].length, 5);
  // The page still reads progress; the exam writes nothing.
  assert.equal(ctx.supabaseCalls.slice(calls).filter((call) => call.op !== 'select').length, 0, 'nothing is sent to the server');

  // Submit with gaps warns once, then marks them wrong.
  Exam.act('start');
  Exam.act('submit');
  Exam.act('submit');
  assert.equal(Exam.attempt('core1').done, false, 'a second Submit Exam does not finish with gaps');
  // The second click of a double click can land on Submit Anyway.
  const anyway = { dataset: { pxAct: 'finish' } };
  Exam.click({ preventDefault() {}, target: { closest: (selector) => (selector === '[data-px-act]' ? anyway : null) } });
  assert.equal(Exam.attempt('core1').done, false);
  assert.match(text(page(user)), /90 questions have no answer\./);
  // One line of a performance question filled: wrong, not blank.
  pickRow(0, 0);
  // Carrying on drops the warning, so the next Submit warns again.
  Exam.act('next');
  assert.doesNotMatch(text(page(user)), /no answer\./);
  Exam.act('submit');
  assert.equal(Exam.attempt('core1').done, false);
  Exam.act('finish');
  assert.equal(Exam.score('core1', Exam.attempt('core1')).got, 0);
  assert.match(text(page(user)), /Not Answered/);
  assert.equal([...page(user).matchAll(/ri-close-line/g)].length, 1);

  // A damaged saved attempt is dropped, not thrown.
  const broken = student('broken');
  LabRuntime.save('its12-exam-core1', broken, { labId: 'its12-exam-core1', anonymousStudentId: LabRuntime.anonymousStudentId(broken), order: Array.from({ length: 90 }, (_, i) => i), shown: Array(90).fill(null), answers: {}, at: 0 });
  page(broken);
  assert.equal(Exam.attempt('core1'), null);
  page(user);

  // Sign Out removes it.
  LabRuntime.clearStudentLocalState(user);
  page(student('other'));
  page(user);
  assert.equal(Exam.attempt('core1'), null);
}

function testShuffleAndClock() {
  const user = student('shuffle');
  run('HdeskLearn.random = () => 0');
  page(user);
  Exam.show('core2');
  Exam.act('start');
  const a = Exam.attempt('core2');
  assert.deepEqual(plain(a.order).slice(0, 4).sort(), [0, 1, 2, 3], 'performance items stay first');
  assert.notDeepEqual(plain(a.order), Array.from({ length: 90 }, (_, i) => i));
  assert.notDeepEqual(plain(a.shown[10]), [0, 1, 2, 3], 'choices shuffle');

  assert.equal(Exam.clockText(0, 0), '1:30:00 left');
  assert.equal(Exam.clockText(0, 61000), '1:28:59 left');
  assert.match(Exam.clockText(0, Exam.SECONDS * 1000 + 5000), /^Time is up\. Nothing is cut off/);
  a.startedAt = Date.now() - Exam.SECONDS * 2000;
  Exam.act('next');
  assert.equal(a.done, false, 'no submit when time runs out');
  assert.match(text(page(user)), /Question 2 of 90 Time is up/);
  assert.doesNotMatch(page(user), /data-px-clock hidden/);
  Exam.act('clock');
  assert.match(page(user), /data-px-clock hidden/);
  assert.match(text(page(user)), /Show Clock/);
}

// No promise about the real exam: only the one line that says it predicts nothing.
// And no planning labels in what ships (the guard hdesk-m12-page.test.js uses).
function testWording() {
  const user = student('wording');
  const source = (name) => fs.readFileSync(path.join(__dirname, '..', 'portal', name), 'utf8');
  const runner = source('it-support-practice-exam.js');
  const resources = page(user).split('id="its12-resources"')[1].split('</section>')[0];
  [runner, resources].forEach((part) => {
    assert.doesNotMatch(part.split(Exam.INTRO).join(''), /voucher|guarantee|predict|\bpass(ed|ing)?\b|exam[- ]ready|ready for the exam/i);
  });
  [runner, source('it-support-module-12-exams.js'), source('it-support-practice-exam.css'), resources].forEach((part) => {
    assert.doesNotMatch(part, /\b(?:[A-KM-Z]\d{2}|TD-\d{3})\b/);
  });
}

testQuestions();
testResources();
testDeckLink();
testAttempt();
testShuffleAndClock();
testWording();
console.log('hdesk-m12-practice-exams: ok');
