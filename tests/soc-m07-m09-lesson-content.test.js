// SOC Modules 7 and 9 lesson reading (2026-12-15). Mirrors
// tests/soc-m01-lesson-content.test.js: the reading must be long enough to
// learn from, each lesson's "Read more" must point at the module's own source
// list, and the module knowledge-check banks keep their question ids, concept
// order and option ids. Answers are not asserted here.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
const read = (expr) => JSON.parse(JSON.stringify(vm.runInContext(expr, ctx)));
const program = read("PROGRAMS.find((p) => p.modules && p.modules['soc-07'])");

const modules = [
  {
    key: 'soc-07', lessons: 'MODULE_SEVEN_LESSONS', banks: 'MODULE_SEVEN_QUIZ_BANKS', sources: 'MODULE_SEVEN_SOURCES_LIST', render: 'moduleSevenLessons()', prefix: 'm07',
    curriculumLessons: 4,
    ids: {
      'email-authentication': ['m07-q-auth-1', 'm07-q-auth-2', 'm07-q-auth-3', 'm07-q-auth-4'],
      'artifact-inspection': ['m07-q-art-1', 'm07-q-art-2', 'm07-q-art-3', 'm07-q-art-4'],
      'message-trace': ['m07-q-trace-1', 'm07-q-trace-2', 'm07-q-trace-3', 'm07-q-trace-4'],
      'cross-source-correlation': ['m07-q-corr-1', 'm07-q-corr-2', 'm07-q-corr-3', 'm07-q-corr-4'],
      'proportionate-scoping': ['m07-q-scope-1', 'm07-q-scope-2', 'm07-q-scope-3', 'm07-q-scope-4'],
    },
  },
  {
    key: 'soc-09', lessons: 'MODULE_NINE_LESSONS', banks: 'MODULE_NINE_QUIZ_BANKS', sources: 'MODULE_NINE_SOURCES_LIST', render: 'moduleNineLessons()', prefix: 'm09',
    curriculumLessons: 1,
    ids: {
      'cross-source-correlation': ['m09-q-corr-1', 'm09-q-corr-2', 'm09-q-corr-3', 'm09-q-corr-4'],
      'scoping-uncertainty': ['m09-q-scope-1', 'm09-q-scope-2', 'm09-q-scope-3', 'm09-q-scope-4'],
      'response-phase-discipline': ['m09-q-phase-1', 'm09-q-phase-2', 'm09-q-phase-3', 'm09-q-phase-4'],
      'proportionate-severity': ['m09-q-sev-1', 'm09-q-sev-2', 'm09-q-sev-3', 'm09-q-sev-4'],
      'escalation-handoff': ['m09-q-hand-1', 'm09-q-hand-2', 'm09-q-hand-3', 'm09-q-hand-4'],
    },
  },
];

for (const mod of modules) {
  const lessons = read(mod.lessons);
  const banks = read(mod.banks);
  const sourceUrls = new Set(read(mod.sources).map((s) => s.url));
  const moduleData = program.modules[mod.key];
  const curriculumKeys = new Set(moduleData.curriculumItems.map((item) => item.key));

  // Curriculum structure (compliance-controlled) is untouched.
  assert.equal(moduleData.lessons, mod.curriculumLessons, `${mod.key} curriculum lesson count unchanged`);
  assert.equal(moduleData.curriculumItems.length, mod.curriculumLessons, `${mod.key} curriculum items unchanged`);

  // Knowledge-check banks: same concepts, ids, and option ids.
  assert.deepEqual(banks.map((b) => b.conceptId), Object.keys(mod.ids), `${mod.key} concept order unchanged`);
  const letters = {};
  let correctIsLongest = 0;
  let total = 0;
  for (const bank of banks) {
    assert.deepEqual(bank.questions.map((q) => q.id), mod.ids[bank.conceptId], `${bank.conceptId} question ids unchanged`);
    for (const q of bank.questions) {
      assert.deepEqual(q.options.map((o) => o.id), ['a', 'b', 'c', 'd'], `${q.id} keeps option ids a-d`);
      assert.ok(q.options.some((o) => o.id === q.correctId), `${q.id} correctId is an option`);
      assert.ok(q.feedbackCorrect && q.feedbackIncorrect, `${q.id} has feedback`);
      assert.ok(!/\b(both|all|none) of the above\b|\bboth [a-d] and [a-d]\b/i.test(q.options.map((o) => o.text).join(' ')), `${q.id} has no "all/both of the above" option`);
      letters[q.correctId] = (letters[q.correctId] || 0) + 1;
      const lengths = q.options.map((o) => o.text.length);
      const correctLength = q.options.find((o) => o.id === q.correctId).text.length;
      if (correctLength === Math.max(...lengths) && lengths.filter((l) => l === correctLength).length === 1) correctIsLongest += 1;
      total += 1;
    }
  }
  assert.equal(Object.keys(letters).length, 4, `${mod.key} uses every answer letter`);
  assert.ok(Math.max(...Object.values(letters)) <= Math.ceil(total * 0.4), `${mod.key} no answer letter dominates`);
  assert.ok(correctIsLongest <= Math.ceil(total * 0.4), `${mod.key} correct option is not usually the longest (${correctIsLongest}/${total})`);

  // One lesson per bank concept, in the same order, with real reading.
  assert.deepEqual(lessons.map((l) => l.id), Object.keys(mod.ids), `${mod.key} one lesson per knowledge-check concept`);
  for (const lesson of lessons) {
    const label = `${mod.key} lesson ${lesson.id}`;
    const paragraphs = String(lesson.detail).split(/\n\s*\n/);
    const words = String(lesson.detail).trim().split(/\s+/).length;
    assert.ok(paragraphs.length >= 2 && paragraphs.length <= 3, `${label} has 2–3 paragraphs`);
    assert.ok(words >= 150 && words <= 250, `${label} reading is 150–250 words (got ${words})`);
    assert.ok(curriculumKeys.has(lesson.objective), `${label} objective is a ${mod.key} curriculum item`);
    assert.ok(sourceUrls.has(lesson.readMore), `${label} readMore is in the module source list`);
    assert.ok(Array.isArray(lesson.keyTerms) && lesson.keyTerms.length > 0, `${label} has key terms`);
  }
  for (const key of curriculumKeys) {
    assert.ok(lessons.some((l) => l.objective === key), `${key} is supported by at least one lesson`);
  }

  const html = vm.runInContext(mod.render, ctx);
  const count = (cls) => (html.match(new RegExp(`class="${cls}"`, 'g')) || []).length;
  assert.equal(count(`${mod.prefix}-read-more`), lessons.length, `${mod.key} each lesson renders Read more`);
  assert.equal(count(`${mod.prefix}-key-terms`), lessons.length, `${mod.key} each lesson renders key terms`);
  assert.ok(count(`${mod.prefix}-lesson-para`) >= lessons.length * 2, `${mod.key} reading renders as paragraphs`);
  assert.ok(!/undefined|\[object Object\]/.test(html), `${mod.key} lesson markup has no unfilled values`);
}
console.log('soc m07 + m09 lesson content: passed');
