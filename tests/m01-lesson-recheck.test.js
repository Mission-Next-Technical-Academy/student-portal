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

  // The first answer and its version are written together to the local cache.
  // A failed server save followed by reload must still use the new questions.
  const firstQuestion = questions[0];
  ctx.moduleOneLessonSetAnswer(1, firstQuestion.id, wrongOf(firstQuestion));
  const runtime = vm.runInContext('LabRuntime', ctx);
  const cachedFirst = runtime.load('m01-first-soc-alert-v2', user, {});
  assert.equal(cachedFirst.lessonWork['1'].questionVersion, 2);
  assert.equal(cachedFirst.lessonWork['1'].answers[firstQuestion.id], wrongOf(firstQuestion));
  await runtime.flushAllCaseStateWrites();
  assert.equal(vm.runInContext('moduleOneLessonSaveFailed', ctx), true, 'failed first save is reported');
  ctx.moduleOneLoad(mkUser({ 'soc-01': { 'm01-first-soc-alert-v2': staleServerCopy } }));
  assert.equal(ctx.moduleOneLessonWork(1).questionVersion, 2, 'new question version survives failed-save reload');
  assert.equal(ctx.moduleOneLessonWork(1).answers[firstQuestion.id], wrongOf(firstQuestion));
  assert.ok(lessonHtml().includes(firstQuestion.prompt), 'reload retains the rewritten question');

  // Wrong -> Check.
  questions.slice(1).forEach((q) => ctx.moduleOneLessonSetAnswer(1, q.id, wrongOf(q)));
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

  // A4: Reset questions clears unpassed lessons only; passed lessons, deck and open state stay.
  S().learnItStep = 4;
  const l3 = lab.lessons[2];
  l3.knowledgeCheck.questions.forEach((q) => ctx.moduleOneLessonSetAnswer(3, q.id, wrongOf(q)));
  ctx.moduleOneLessonCheck(3);
  ctx.moduleOneLessonWork(3).open = true;
  assert.equal(ctx.moduleOneLessonsResettable().length, 1, 'only the unpassed lesson 3');
  assert.match(ctx.moduleOneResetBar(), /id="m01-reset-questions" >/, 'button enabled when a lesson has unpassed answers');
  ctx.supabaseResponder = () => ({ data: null, error: { code: '500', message: 'down' } });
  let failed = await ctx.moduleOneResetQuestions();
  assert.equal(failed.ok, false);
  assert.ok(Object.keys(ctx.moduleOneLessonWork(3).answers).length > 0, 'failed write rolls back');
  assert.equal(ctx.moduleOneLessonWork(3).checked, true);
  ctx.supabaseResponder = () => ({ data: null, error: null });
  const done = await ctx.moduleOneResetQuestions();
  assert.deepEqual({ ok: done.ok, count: done.count }, { ok: true, count: 1 });
  assert.deepEqual({ ...ctx.moduleOneLessonWork(3).answers }, {});
  assert.equal(ctx.moduleOneLessonWork(3).checked, false);
  assert.equal(ctx.moduleOneLessonWork(3).open, true, 'open state kept');
  assert.equal(ctx.moduleOneLessonComplete(lesson), true, 'passed lesson stays passed');
  assert.equal(ctx.moduleOneLessonWork(1).checked, true);
  assert.equal(S().learnItStep, 4, 'Learn It deck untouched');
  // Server evidence is never cleared and counts as passed.
  ctx.moduleOneUser = undefined;
  const evUser = mkUser({});
  evUser.remoteModuleEvidence = { 'soc-01': { 'lesson-5': true } };
  ctx.moduleOneLoad(evUser);
  ctx.moduleOneLessonSetAnswer(5, lab.lessons[4].knowledgeCheck.questions[0].id, 'x');
  assert.ok(!ctx.moduleOneLessonsResettable().some((l) => l.number === 5), 'evidence-passed lesson not resettable');
  await ctx.moduleOneResetQuestions();
  assert.equal(evUser.remoteModuleEvidence['soc-01']['lesson-5'], true);
  // Nothing to reset: disabled and says so.
  assert.equal(ctx.moduleOneLessonsResettable().length, 0);
  assert.match(ctx.moduleOneResetBar(), /disabled/);
  assert.match(ctx.moduleOneResetBar(), /Nothing to reset/);
  // Reload keeps the reset.
  const reloadUser = mkUser({ 'soc-01': { 'm01-first-soc-alert-v2': JSON.parse(JSON.stringify(S())) } });
  reloadUser.remoteModuleEvidence = evUser.remoteModuleEvidence;
  ctx.moduleOneLoad(reloadUser);
  assert.equal(ctx.moduleOneLessonsResettable().length, 0);
  assert.equal(S().learnItStep, 4);
  // Before-submit line: optional, only before submitting, off by default (shared helper).
  const spec = { saveAttr: 'a', submitAttr: 'b', panelId: 'p', hasMissing: false };
  assert.doesNotMatch(ctx.caseRecordActions(spec), /m01-before-submit-note/);
  assert.match(ctx.caseRecordActions({ ...spec, beforeSubmitNote: 'Check first.' }), /<p class="m01-before-submit-note"[^>]*>Check first\.<\/p>/);
  assert.doesNotMatch(ctx.caseRecordActions({ ...spec, submitted: true, beforeSubmitNote: 'Check first.' }), /Check first/);

  // A learner who completed the original questions must not be regraded
  // against the rewritten ones when those reuse the same question/option ids.
  S().lessonWork['1'] = { checked: true, answers: { 'l1-q1': 'b', 'l1-q2': 'b', 'l1-q3': 'c', 'l1-q4': 'c' } };
  assert.equal(ctx.moduleOneLessonComplete(lesson), true, 'original perfect answers still pass without remote evidence');
  assert.match(lessonHtml(), /Which of these scenarios best demonstrates a threat to confidentiality/);
  assert.match(lessonHtml(), /questions you started earlier/);
  assert.doesNotMatch(lessonHtml(), /Not complete yet/);
  assert.equal(ctx.moduleOneLessonRetry(1), false, 'original passed work cannot be reset');

  // An old partially answered lesson retains its original question set even
  // after Try again removes the answers and after a reload of the saved state.
  S().lessonWork['2'] = { checked: true, answers: { 'l2-q1': 'c' } };
  assert.equal(ctx.moduleOneLessonRetry(2), true);
  assert.equal(ctx.moduleOneLessonWork(2).questionVersion, 1);
  assert.deepEqual({ ...ctx.moduleOneLessonWork(2).answers }, {});
  const savedOldWork = JSON.parse(JSON.stringify(S()));
  const legacyReloadUser = mkUser({ 'soc-01': { 'm01-first-soc-alert-v2': savedOldWork } });
  ctx.moduleOneLoad(legacyReloadUser);
  assert.equal(ctx.moduleOneLessonWork(2).questionVersion, 1);
  assert.match(ctx.moduleOneLessons(lab).split('data-m01-lesson="2"')[1].split('</details>')[0], /questions you started earlier/);
  S().lessonWork['4'] = { checked: false, answers: { 'l4-q1': 'b' } };
  const resetOld = await ctx.moduleOneResetQuestions();
  assert.equal(resetOld.ok, true);
  assert.equal(ctx.moduleOneLessonWork(4).questionVersion, 1, 'reset does not reinterpret an old lesson as new');
  assert.deepEqual({ ...ctx.moduleOneLessonWork(4).answers }, {});

  // Untouched lessons use the new questions and retain that version after the
  // first answer, instead of mistaking new saved work for an old lesson.
  S().lessonWork['3'] = {};
  const newQuestion = lab.lessons[2].knowledgeCheck.questions[0];
  ctx.moduleOneLessonSetAnswer(3, newQuestion.id, newQuestion.correctId);
  assert.equal(ctx.moduleOneLessonWork(3).questionVersion, 2);
  assert.match(ctx.moduleOneLessons(lab).split('data-m01-lesson="3"')[1].split('</details>')[0], new RegExp(newQuestion.prompt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  console.log('m01 lesson re-check: passed');
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
