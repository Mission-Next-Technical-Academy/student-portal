// QA 2026-12-15 (follow-up to the Module 1 fix, #262): SOC M02-M06 and M08
// lesson knowledge checks can be corrected and retried. Wrong -> Check ->
// change -> stale verdict replaced by "Changed, not checked yet" -> Check again
// -> pass, plus Try again (never on a passed lesson) and a failed-save note.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
ctx.requestAnimationFrame = (fn) => fn();
const run = (code) => vm.runInContext(code, ctx);
const KC = run('SocKnowledgeCheck');
const user = (n) => ({ email: `kc${n}@example.test`, userId: `student-kc-${n}`, trackCode: 'SOCAN', labAttemptsLoaded: true, latestLabAttemptByKey: {}, remoteCaseState: {} });
// document stub: element lookups by id/selector, everything else inert.
const setDoc = (byId = {}, bySelector = {}) => {
  ctx.__byId = byId; ctx.__bySel = bySelector;
  run(`document = { addEventListener() {}, removeEventListener() {}, visibilityState: 'visible', hidden: false, getElementById: (id) => __byId[id] || null, querySelector: (s) => __bySel[s] || null, querySelectorAll: () => [] }`);
};
const fakeRoot = (handlers) => new Proxy({ addEventListener: (type, fn) => { handlers[type] = fn; }, querySelector: () => null, querySelectorAll: () => [] }, {
  get: (t, p) => (p in t ? t[p] : (typeof p === 'symbol' ? undefined : () => null)), set: () => true });
const pending = (html) => (html.match(/is-pending/g) || []).length;

// Module table: how each module names its pieces and what "correct" means.
const MODULES = [
  { name: 'M03', n: 'Three', pfx: 'm03', load: 'moduleThreeLoad', wire: 'wireModuleThreeLessons', loops: 'MODULE_THREE_LESSON_LOOPS', render: 'moduleThreeLessonLoop', root: 'm03-lessons', correct: (q) => q.correct },
  { name: 'M04', n: 'Four', pfx: 'm04', load: 'moduleFourLoad', wire: 'wireModuleFourLessons', loops: 'MODULE_FOUR_LESSON_LOOPS', render: 'moduleFourLessonLoop', root: 'm04-lessons', correct: (q) => q.correct },
  { name: 'M05', n: 'Five', pfx: 'm05', load: 'moduleFiveLoad', wire: 'wireModuleFiveLessons', loops: 'MODULE_FIVE_LESSON_LOOPS', render: 'moduleFiveLessonLoop', root: 'm05-lesson-loops', correct: (q) => q.options.findIndex((o) => o.correct) },
];

function walkStandard(m) {
  const handlers = {};
  const root = { addEventListener: (type, fn) => { handlers[type] = fn; } };
  setDoc({ [m.root]: root });
  run(`${m.load}(${JSON.stringify(user(m.name))})`);
  run(`${m.wire}()`);
  const lessons = run(m.loops);
  const state = () => run(`module${m.n}State`);
  const lessonHtml = (i) => run(`${m.render}(${m.loops}[${i}], ${i})`);
  let replaced = '';
  const details = { open: true, set outerHTML(v) { replaced = v; }, querySelector: () => null };
  const click = (attr, dataKey, id) => handlers.click({ target: { closest: (sel) => (sel === attr ? { dataset: { [dataKey]: id }, closest: () => details } : null) } });
  const choose = (lesson, qi, value) => handlers.change({ target: { closest: (sel) => (sel === `[data-${m.pfx}-lesson-answer]` ? { dataset: { lessonId: lesson.id, questionIndex: String(qi) }, value: String(value), closest: () => details } : null) } });
  const check = (lesson) => click(`[data-${m.pfx}-lesson-check]`, `${m.pfx}LessonCheck`, lesson.id);
  const retry = (lesson) => click('[data-soc-kc-retry]', 'socKcRetry', lesson.id);
  const wrongOf = (q) => (m.correct(q) === 0 ? 1 : 0);

  const [l1, l2] = lessons;
  assert.match(lessonHtml(0), /Check this lesson/, `${m.name}: first label`);
  assert.doesNotMatch(lessonHtml(0), /Try again/, `${m.name}: no retry before a check`);

  // Wrong -> Check.
  l1.questions.forEach((q, i) => choose(l1, i, wrongOf(q)));
  check(l1);
  let h = lessonHtml(0);
  assert.equal(state().lessonWork[l1.id].checked, false, `${m.name}: not passed`);
  assert.match(h, /Check again/, `${m.name}: button reads Check again`);
  assert.match(h, /Try again/, `${m.name}: Try again offered`);
  assert.equal((h.match(/is-incorrect/g) || []).length, l1.questions.length, `${m.name}: every wrong answer marked`);

  // Change one answer: only that question's verdict is replaced.
  choose(l1, 0, m.correct(l1.questions[0]));
  h = lessonHtml(0);
  assert.match(h, /Changed, not checked yet/, `${m.name}: stale verdict cleared`);
  assert.equal((h.match(/Changed, not checked yet/g) || []).length, 1);
  assert.equal((h.match(/is-incorrect/g) || []).length, l1.questions.length - 1, `${m.name}: other verdicts kept`);
  assert.match(h, /Press Check again/);
  assert.equal(state().lessonWork[l1.id].checked, false, `${m.name}: an unchecked change never passes`);

  // Check again with everything right -> passed, no Try again.
  l1.questions.forEach((q, i) => choose(l1, i, m.correct(q)));
  check(l1);
  h = lessonHtml(0);
  assert.equal(state().lessonWork[l1.id].checked, true, `${m.name}: passed after Check again`);
  assert.doesNotMatch(h, /Try again/, `${m.name}: no retry on a passed check`);
  assert.equal(pending(h), 0);

  // Try again never clears a passed check.
  retry(l1);
  assert.equal(Object.keys(state().lessonWork[l1.id].answers).length, l1.questions.length, `${m.name}: passed answers kept`);
  assert.equal(state().lessonWork[l1.id].checked, true);

  // Try again on an unpassed lesson clears answers and the check, keeps the task text.
  l2.questions.forEach((q, i) => choose(l2, i, wrongOf(q)));
  state().lessonWork[l2.id].task = 'my applied task draft';
  check(l2);
  retry(l2);
  const w2 = state().lessonWork[l2.id];
  assert.deepEqual({ ...w2.answers }, {}, `${m.name}: answers cleared`);
  assert.equal(w2.checked, false);
  assert.equal(w2.checkedAnswers, undefined);
  assert.equal(w2.task, 'my applied task draft');
  assert.match(replaced, /Check this lesson/, `${m.name}: re-rendered fresh`);
  assert.doesNotMatch(lessonHtml(1), /Try again/);

  // Old saved state (feedback list, no snapshot) still shows its message.
  state().lessonWork[l2.id].feedback = ['Q1: older saved message.'];
  assert.match(lessonHtml(1), /older saved message/, `${m.name}: legacy feedback still shown`);
  console.log(`${m.name} knowledge check re-check: passed`);
}
MODULES.forEach(walkStandard);

// Failed save shows a visible note; a good save hides it again.
KC.saveOptions().onResult(false);
assert.doesNotMatch(KC.actionsHtml({}, { lessonId: 'x', checkAttr: 'data-x', firstLabel: 'Check' }), /data-soc-kc-save-note hidden/);
KC.saveOptions().onResult(true);
assert.match(KC.actionsHtml({}, { lessonId: 'x', checkAttr: 'data-x', firstLabel: 'Check' }), /data-soc-kc-save-note hidden/);

// M06: live per-lesson feedback; Try again clears an unpassed lesson only.
{
  const handlers = {};
  const shell = fakeRoot(handlers);
  setDoc({}, { '.m06-shell': shell });
  run(`moduleSixLoad(${JSON.stringify(user('M06'))})`);
  try { run('wireModuleSix()'); } catch (error) { assert.fail(`M06 wire threw: ${error.message}`); }
  const lessons = run('MODULE_SIX_LESSONS');
  const state = () => run('moduleSixState');
  const html = () => run('moduleSixLessonLoops(1)');
  const lesson = lessons[0];
  const q0 = lesson.questions[0];
  const wrong = q0.correct === 0 ? 1 : 0;
  const ans = (qid, value) => handlers.change({ target: { closest: (sel) => (sel === '[data-m06-lesson-answer]' ? { dataset: { lesson: String(lesson.number), question: qid }, value: String(value) } : null) } });
  assert.doesNotMatch(html(), /Try again/);
  ans(q0.id, wrong);
  assert.match(html(), /Try again/);
  ans(q0.id, q0.correct);
  assert.equal(state().lessonWork[String(lesson.number)].answers[q0.id], q0.correct, 'M06: changed answer replaces the old one');
  lesson.questions.forEach((q) => ans(q.id, q.correct));
  assert.doesNotMatch(html(), /Try again/, 'M06: no retry once every answer is right');
  handlers.click({ target: { closest: (sel) => (sel === '[data-soc-kc-retry]' ? { dataset: { socKcRetry: String(lesson.number) } } : null) } });
  assert.equal(Object.keys(state().lessonWork[String(lesson.number)].answers).length, lesson.questions.length, 'M06: passed answers kept');
  ans(q0.id, wrong);
  handlers.click({ target: { closest: (sel) => (sel === '[data-soc-kc-retry]' ? { dataset: { socKcRetry: String(lesson.number) } } : null) } });
  assert.deepEqual({ ...state().lessonWork[String(lesson.number)].answers }, {}, 'M06: Try again clears the lesson');
  console.log('M06 knowledge check re-check: passed');
}

// M08: any check used to freeze the verdict; now the same recheck flow.
{
  const handlers = {};
  const root = fakeRoot(handlers);
  setDoc({}, { '.m08-shell': root });
  run(`moduleEightLoad(${JSON.stringify(user('M08'))})`);
  const lessons = run('MODULE_EIGHT_LESSON_LOOPS');
  const state = () => run('moduleEightState');
  const html = (i) => run(`moduleEightLessonLoop(MODULE_EIGHT_LESSON_LOOPS[${i}], ${i})`);
  // M08 wires its handlers on the module root inside wireModuleEightLab.
  run('wireModuleEightLab()');
  assert.ok(handlers.click && handlers.change, 'M08 lab handlers wired');
  const details = { open: true, querySelector: () => null };
  const [l1] = lessons;
  const wrongOf = (q) => (q.correct === 0 ? 1 : 0);
  const choose = (qi, value) => handlers.change({ target: { matches: (s) => s === '[data-m08-lesson-answer]', closest: () => null, dataset: { lessonId: l1.id, questionIndex: String(qi) }, value: String(value) } });
  const clickOn = (sel, extra) => handlers.click({ target: { closest: (s) => (s === sel ? extra : null) } });
  const check = () => clickOn('[data-m08-lesson-check]', { dataset: { m08LessonCheck: l1.id } });
  l1.questions.forEach((q, i) => choose(i, wrongOf(q)));
  check();
  let h = html(0);
  assert.match(h, /Check again/);
  assert.match(h, /Try again/);
  assert.equal((h.match(/is-incorrect/g) || []).length, l1.questions.length);
  choose(0, l1.questions[0].correct);
  h = html(0);
  assert.match(h, /Changed, not checked yet/);
  assert.equal((h.match(/is-incorrect/g) || []).length, l1.questions.length - 1);
  l1.questions.forEach((q, i) => choose(i, q.correct));
  check();
  h = html(0);
  assert.doesNotMatch(h, /Try again/, 'M08: no retry once the check passed');
  clickOn('[data-soc-kc-retry]', { dataset: { socKcRetry: l1.id } });
  assert.equal(Object.keys(state().lessonWork[l1.id].answers).length, l1.questions.length, 'M08: passed answers kept');
  const l2 = lessons[1];
  l2.questions.forEach((q, i) => handlers.change({ target: { matches: (s) => s === '[data-m08-lesson-answer]', closest: () => null, dataset: { lessonId: l2.id, questionIndex: String(i) }, value: String(wrongOf(q)) } }));
  clickOn('[data-m08-lesson-check]', { dataset: { m08LessonCheck: l2.id } });
  clickOn('[data-soc-kc-retry]', { dataset: { socKcRetry: l2.id } });
  assert.deepEqual({ ...state().lessonWork[l2.id].answers }, {}, 'M08: Try again clears an unpassed lesson');
  assert.equal(state().lessonWork[l2.id].checkedAnswers, undefined);
  console.log('M08 knowledge check re-check: passed');
}

// M02 (the live view is the environment file; its helpers are private to an
// IIFE, so run the knowledge-check section on its own).
{
  const src = fs.readFileSync(path.join(__dirname, '..', 'portal', 'soc-analyst-module-02-environment.js'), 'utf8');
  const qStart = src.indexOf('  const KNOWLEDGE_QUESTIONS = [');
  const qEnd = src.indexOf('\n  ];', qStart) + 5;
  const hStart = src.indexOf('  const KNOWLEDGE_KEYS');
  const hEnd = src.indexOf('  // ---------------------------------------------------------- Assessment Lab');
  assert.ok(qStart > 0 && hStart > qStart && hEnd > hStart, 'M02 knowledge section found');
  const m02 = vm.createContext({ SocKnowledgeCheck: KC, esc: (v) => String(v ?? '').replace(/[&<>"']/g, '_'), state: { learn: { knowledgeAnswers: {}, knowledgeScored: false, knowledgeCheck: {} } } });
  vm.runInContext(`${src.slice(qStart, qEnd)}\n${src.slice(hStart, hEnd)}`, m02);
  const m = (code) => vm.runInContext(code, m02);
  const qs = m('KNOWLEDGE_QUESTIONS');
  const wrong = (q) => q.options.find((o) => o.id !== q.correct).id;
  const answer = (q, v) => { m02.__q = q.id; m02.__v = v; m('state.learn.knowledgeAnswers[__q] = __v'); };
  assert.match(m('knowledgePanel()'), /Check my answers/);
  assert.doesNotMatch(m('knowledgePanel()'), /Try again/);
  qs.forEach((q) => answer(q, wrong(q)));
  m('knowledgeRecordCheck()');
  let h = m('knowledgePanel()');
  assert.match(h, /Check again/);
  assert.match(h, /Try again/);
  assert.equal((h.match(/is-incorrect/g) || []).length, qs.length);
  answer(qs[0], qs[0].correct);
  h = m('knowledgePanel()');
  assert.match(h, /Changed, not checked yet/);
  assert.equal((h.match(/is-incorrect/g) || []).length, qs.length - 1, 'M02: other verdicts kept');
  assert.equal(m('state.learn.knowledgeScored'), true, 'M02: old verdicts are not wiped by a change');
  qs.forEach((q) => answer(q, q.correct));
  m('knowledgeRecordCheck()');
  h = m('knowledgePanel()');
  assert.doesNotMatch(h, /Try again/, 'M02: no retry once everything is right');
  assert.equal(m('knowledgeRetry()'), false, 'M02: Try again never clears a passed check');
  assert.equal(Object.keys(m('state.learn.knowledgeAnswers')).length, qs.length);
  qs.forEach((q) => answer(q, wrong(q)));
  m('knowledgeRecordCheck()');
  assert.equal(m('knowledgeRetry()'), true);
  assert.deepEqual({ ...m('state.learn.knowledgeAnswers') }, {});
  assert.equal(m('state.learn.knowledgeScored'), false);
  assert.doesNotMatch(m('knowledgePanel()'), /Try again|is-incorrect/);
  // State saved before the snapshot existed still reads as scored.
  m('state.learn.knowledgeCheck = {}; state.learn.knowledgeScored = true');
  qs.forEach((q) => answer(q, wrong(q)));
  assert.match(m('knowledgePanel()'), /is-incorrect/, 'M02: legacy scored state keeps its verdicts');
  console.log('M02 knowledge check re-check: passed');
}
console.log('SOC knowledge check retry: passed');
