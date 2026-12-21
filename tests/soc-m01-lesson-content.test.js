// SOC Module 1 foundation lessons (2026-12-15): saved progress is keyed by
// lesson number and question id, so those must never change. Also checks the
// reading is long enough to answer from, and that each lesson's "Read more"
// points at a real officialReferences entry. Answers are not asserted here.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
ctx.supabaseResponder = () => ({ data: [], error: null });
ctx.moduleOneLoad({ email: 's@example.test', userId: 'student-m01-content', trackCode: 'SOCAN', labAttemptsLoaded: true, latestLabAttemptByKey: {} });
// JSON copy: vm-realm arrays fail deepStrictEqual's prototype check.
const lab = JSON.parse(JSON.stringify(vm.runInContext('MODULE_ONE_ALERT_ORIENTATION', ctx)));

const expectedIds = {
  1: ['l1-q1', 'l1-q2', 'l1-q3', 'l1-q4'],
  2: ['l2-q1', 'l2-q2', 'l2-q3', 'l2-q4', 'l2-q5'],
  3: ['l3-q1', 'l3-q2', 'l3-q3', 'l3-q4', 'l3-q5'],
  4: ['l4-q1', 'l4-q2', 'l4-q3', 'l4-q4'],
  5: ['l5-q1', 'l5-q2', 'l5-q3', 'l5-q4', 'l5-q5'],
  6: ['l6-q1', 'l6-q2', 'l6-q3', 'l6-q4', 'l6-q5'],
  7: ['l7-q1', 'l7-q2', 'l7-q3', 'l7-q4'],
  8: ['l8-q1', 'l8-q2', 'l8-q3', 'l8-q4'],
  9: ['l9-q1', 'l9-q2', 'l9-q3', 'l9-q4'],
};

assert.deepEqual(lab.lessons.map((l) => l.number), [1, 2, 3, 4, 5, 6, 7, 8, 9], 'lesson numbers unchanged');
const refIds = new Set(lab.officialReferences.map((r) => r.id));
for (const lesson of lab.lessons) {
  const label = `lesson ${lesson.number}`;
  const questions = lesson.knowledgeCheck.questions;
  assert.deepEqual(questions.map((q) => q.id), expectedIds[lesson.number], `${label} question ids unchanged`);
  for (const q of questions) {
    assert.deepEqual(q.options.map((o) => o.id), ['a', 'b', 'c'], `${q.id} keeps option ids a/b/c`);
    assert.ok(q.options.some((o) => o.id === q.correctId), `${q.id} correctId is an option`);
    assert.ok(q.feedbackCorrect && q.feedbackIncorrect, `${q.id} has feedback`);
  }
  assert.ok(new Set(questions.map((q) => q.correctId)).size > 1, `${label} does not use one answer letter for every question`);
  const paragraphs = String(lesson.detail).split(/\n\s*\n/);
  const words = String(lesson.detail).trim().split(/\s+/).length;
  assert.ok(paragraphs.length >= 2 && paragraphs.length <= 3, `${label} has 2–3 paragraphs`);
  assert.ok(words >= 150 && words <= 250, `${label} reading is 150–250 words (got ${words})`);
  assert.ok(refIds.has(lesson.readMore), `${label} readMore names an officialReferences id`);
}

const html = vm.runInContext('moduleOneLessons(MODULE_ONE_ALERT_ORIENTATION)', ctx);
assert.equal((html.match(/class="m01-read-more"/g) || []).length, 9, 'each lesson renders a Read more link');
assert.equal((html.match(/class="m01-key-terms"/g) || []).length, 9, 'each lesson renders key terms');
assert.ok((html.match(/class="m01-lesson-para"/g) || []).length >= 18, 'lesson reading renders as paragraphs');
console.log('soc m01 lesson content: passed');
