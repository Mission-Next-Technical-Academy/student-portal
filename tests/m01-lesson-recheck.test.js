// QA 2026-12-15 (external review): a wrong foundation-lesson answer must be correctable.
// Wrong -> Check -> change -> stale feedback cleared -> Check again -> lesson complete,
// also across a reload, a failed save, Try again, and a lesson that already passed.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const tick = () => new Promise((resolve) => setTimeout(resolve, 30));

async function main() {
  const ctx = loadPortal();
  ctx.requestAnimationFrame = (fn) => fn();
  ctx.supabaseResponder = () => ({ data: null, error: { code: '500', message: 'down' } });
  const mkUser = (remoteCaseState = {}) => ({ email: 's@example.test', userId: 'student-recheck', trackCode: 'SOCAN', labAttemptsLoaded: true, latestLabAttemptByKey: {}, remoteCaseState });
  const lab = vm.runInContext('MODULE_ONE_ALERT_ORIENTATION', ctx);
  const lesson = lab.lessons[0];
  const questions = lesson.knowledgeCheck.questions;
  const wrongOf = (q) => q.options.find((o) => o.id !== q.correctId).id;
  const S = () => vm.runInContext('moduleOneState', ctx);
  const html = () => ctx.moduleOneLessons(lab);
  const lessonHtml = () => html().split('data-m01-lesson="1"')[1].split('</details>')[0];

  const staleServerCopy = {}; // what the server held before this session
  const user = mkUser({ 'soc-01': { 'm01-first-soc-alert-v2': staleServerCopy } });
  ctx.moduleOneLoad(user);
  assert.match(lessonHtml(), /Check answers/);
  assert.doesNotMatch(lessonHtml(), /Try again/);

  // Wrong -> Check.
  questions.forEach((q) => ctx.moduleOneLessonSetAnswer(1, q.id, wrongOf(q)));
  ctx.moduleOneLessonCheck(1);
  assert.equal(ctx.moduleOneLessonComplete(lesson), false);
  assert.match(lessonHtml(), /Check again/);
  assert.match(lessonHtml(), /Try again/);
  assert.match(lessonHtml(), /is-incorrect/);

  // Change one answer: that question's red box is replaced, the others keep theirs.
  const [first, ...rest] = questions;
  ctx.moduleOneLessonSetAnswer(1, first.id, first.correctId);
  let h = lessonHtml();
  assert.equal((h.match(/is-pending/g) || []).length, 1);
  assert.equal((h.match(/is-incorrect/g) || []).length, rest.length);
  assert.match(h, /Changed, not checked yet/);
  assert.match(h, /Press Check again/);
  // An unchecked change never counts as the lesson passing.
  rest.forEach((q) => ctx.moduleOneLessonSetAnswer(1, q.id, q.correctId));
  assert.equal(ctx.moduleOneLessonComplete(lesson), false, 'unchecked answers are not scored');

  // A failed save keeps the work locally; a reload with a stale server copy still has the new answers.
  await tick();
  const reloaded = mkUser({ 'soc-01': { 'm01-first-soc-alert-v2': staleServerCopy } });
  ctx.moduleOneLoad(reloaded);
  assert.equal(ctx.moduleOneLessonWork(1).answers[first.id], first.correctId, 'in-session answer survives reload');
  assert.equal(ctx.moduleOneLessonComplete(lesson), false);

  // Check again -> complete.
  ctx.moduleOneLessonCheck(1);
  assert.equal(ctx.moduleOneLessonComplete(lesson), true);
  assert.match(lessonHtml(), /Lesson complete/);
  assert.doesNotMatch(lessonHtml(), /Try again/);

  // Try again never touches a lesson that already counts.
  assert.equal(ctx.moduleOneLessonRetry(1), false);
  assert.equal(ctx.moduleOneLessonComplete(lesson), true);

  // Try again on an unpassed lesson clears answers and the check.
  const lesson2 = lab.lessons[1];
  lesson2.knowledgeCheck.questions.forEach((q) => ctx.moduleOneLessonSetAnswer(2, q.id, wrongOf(q)));
  ctx.moduleOneLessonCheck(2);
  assert.equal(ctx.moduleOneLessonRetry(2), true);
  assert.deepEqual({ ...ctx.moduleOneLessonWork(2).answers }, {});
  assert.equal(ctx.moduleOneLessonWork(2).checked, false);
  assert.equal(ctx.moduleOneLessonComplete(lesson2), false);
  assert.equal(ctx.moduleOneLessonComplete(lesson), true, 'other lessons untouched');

  // Guided Lab retry reopens editing without un-completing the lab.
  S().consoleStarted = true;
  S().consoleCompleted = true;
  S().completed = true;
  let pane = ctx.moduleOneCaseConsolePane();
  assert.match(pane, /Retry the Guided Lab/);
  assert.doesNotMatch(pane, /data-m01-practice-check/);
  S().guidedReopened = true;
  pane = ctx.moduleOneCaseConsolePane();
  assert.doesNotMatch(pane, /Retry the Guided Lab/);
  assert.match(pane, /data-m01-practice-check/);
  assert.equal(S().consoleCompleted, true);

  // Prove It submitted panel says plainly what happens next.
  S().lab2.submitted = true;
  assert.match(ctx.moduleOneProveItSubmissionPanel(), /Waiting for your instructor.s review/);
  assert.match(ctx.moduleOneProveItSubmissionPanel(), /Module 2 opens when it.s approved/);
  console.log('m01 lesson re-check: passed');
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
