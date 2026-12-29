// M05 question-set compatibility, including a failed initial save and reload.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');
const ctx = loadPortal();
const run = (s) => vm.runInContext(s, ctx);
(async () => {
const handlers = {};
ctx.root = { addEventListener(type, fn) { handlers[type] = fn; } };
run("document = { addEventListener() {}, getElementById: () => root, querySelector: () => null, querySelectorAll: () => [] }; moduleFiveState = { lessonWork: {} }; wireModuleFiveLessons();");
const lessons = run('MODULE_FIVE_LESSON_LOOPS');
assert.equal(lessons.length, 10);
for (const lesson of lessons) assert.equal(lesson.questions[0].options.length, 4);
assert.equal(new Set(lessons.flatMap((l) => l.questions.map((q) => q.prompt))).size, 10);
const html = () => run('moduleFiveLessonLoop(MODULE_FIVE_LESSON_LOOPS[0], 0)');
const legacy = { answers: { 0: 1 }, task: 'draft retained', checked: false, taskComplete: false, feedback: [] };
ctx.savedWork = legacy;
run('moduleFiveState.lessonWork["m05-loop-1"] = savedWork');
assert.ok(html().includes(lessons[0].legacyQuestions[0].prompt));
assert.ok(!html().includes(lessons[0].questions[0].prompt));
assert.equal(run('moduleFiveState.lessonWork["m05-loop-1"].answers[0]'), 1);
run('moduleFiveState.lessonWork["m05-loop-1"].checked = true; moduleFiveState.lessonWork["m05-loop-1"].taskComplete = true');
assert.match(html(), /Complete — reopen to review/);
assert.ok(html().includes(lessons[0].legacyQuestions[0].prompt));
run('moduleFiveState.lessonWork["m05-loop-1"].questionVersion = 2');
assert.ok(html().includes(lessons[0].v2Questions[0].prompt));
run('moduleFiveState.lessonWork["m05-loop-1"].questionVersion = undefined');
// Exercise the real local cache and a failed remote write, then reload with
// the server's older state. The answer and version must travel together.
run(`moduleFiveUser = { email: 'm05-version@example.test', remoteCaseState: {} };
  persistModuleCaseState = () => Promise.resolve(false);
  moduleFiveState = LabRuntime.loadCaseState(MODULE_FIVE_LAB_ID, 'soc-05', moduleFiveUser, MODULE_FIVE_DEFAULT_STATE);`);
const choose = (value) => handlers.change({ target: { closest: (selector) => selector === '[data-m05-lesson-answer]' ? { dataset: { lessonId: 'm05-loop-1', questionIndex: '0' }, value: String(value), closest: () => null } : null } });
choose(1);
await run('LabRuntime.flushAllCaseStateWrites()');
run(`moduleFiveUser = { email: 'm05-version@example.test', remoteCaseState: {} };
  moduleFiveState = LabRuntime.loadCaseState(MODULE_FIVE_LAB_ID, 'soc-05', moduleFiveUser, MODULE_FIVE_DEFAULT_STATE);`);
assert.ok(html().includes(lessons[0].questions[0].prompt));
assert.equal(run('moduleFiveState.lessonWork["m05-loop-1"].answers[0]'), 1);
assert.equal(run('moduleFiveState.lessonWork["m05-loop-1"].questionVersion'), 3);
await run('LabRuntime.flushAllCaseStateWrites()');
// Reset preserves passed work, task drafts, and both question-set identities.
run(`moduleFiveState.lessonWork = {
  'm05-loop-1': { questionVersion: 3, answers: {0: 1}, task: 'new draft', checked: false, feedback: ['old'] },
  'm05-loop-2': { answers: {0: 2}, task: 'legacy draft', checked: false, feedback: ['old'] },
  'm05-loop-3': { answers: {0: 0}, task: 'passed draft', checked: true, taskComplete: false, feedback: ['passed'] }
}; persistModuleCaseState = () => Promise.resolve(false);`);
const beforeReset = JSON.stringify(run('moduleFiveState.lessonWork'));
let result = await run('moduleFiveResetQuestions()');
assert.equal(result.ok, false);
assert.equal(JSON.stringify(run('moduleFiveState.lessonWork')), beforeReset, 'failed reset restores all fields');
await run('LabRuntime.flushAllCaseStateWrites()');
run('persistModuleCaseState = () => Promise.resolve(true)');
result = await run('moduleFiveResetQuestions()');
assert.equal(result.ok, true);
assert.equal(result.count, 2);
assert.deepEqual(JSON.parse(JSON.stringify(run('moduleFiveState.lessonWork["m05-loop-1"].answers'))), {});
assert.deepEqual(JSON.parse(JSON.stringify(run('moduleFiveState.lessonWork["m05-loop-2"].answers'))), {});
assert.equal(run('moduleFiveState.lessonWork["m05-loop-1"].questionVersion'), 3);
assert.equal(run('moduleFiveState.lessonWork["m05-loop-2"].questionVersion'), undefined);
assert.equal(run('moduleFiveState.lessonWork["m05-loop-1"].task'), 'new draft');
assert.equal(run('moduleFiveState.lessonWork["m05-loop-2"].task'), 'legacy draft');
assert.equal(run('moduleFiveState.lessonWork["m05-loop-3"].answers[0]'), 0);
assert.equal(run('moduleFiveState.lessonWork["m05-loop-3"].checked'), true);
// A prior in-flight write settles before the reset write can start.
let releasePrior;
let writeCount = 0;
ctx.testPersist = () => {
  writeCount += 1;
  if (writeCount === 1) return new Promise((resolve) => { releasePrior = resolve; });
  return Promise.resolve(true);
};
run(`persistModuleCaseState = testPersist;
  moduleFiveState.lessonWork['m05-loop-1'].answers = {0: 1};
  moduleFiveSave(); LabRuntime.flushAllCaseStateWrites();`);
const orderedReset = run('moduleFiveResetQuestions()');
await new Promise((resolve) => setTimeout(resolve, 20));
assert.equal(writeCount, 1, 'reset waits for prior write');
releasePrior(true);
result = await orderedReset;
assert.equal(result.ok, true);
assert.equal(writeCount, 2);
// Synchronous storage errors and rejected flushes must not erase the draft.
run(`moduleFiveState.lessonWork[MODULE_FIVE_LESSON_LOOPS[0].id].answers = {0: 1};
  globalThis.savedCaseWriter = LabRuntime.saveCaseState;
  LabRuntime.saveCaseState = () => { throw new Error('storage unavailable'); };`);
const beforeException = JSON.stringify(run('moduleFiveState.lessonWork'));
assert.equal((await run('moduleFiveResetQuestions()')).ok, false);
assert.equal(JSON.stringify(run('moduleFiveState.lessonWork')), beforeException);
run(`LabRuntime.saveCaseState = savedCaseWriter;
  globalThis.savedFlush = LabRuntime.flushAllCaseStateWrites;
  LabRuntime.flushAllCaseStateWrites = () => Promise.reject(new Error('flush failed'));`);
assert.equal((await run('moduleFiveResetQuestions()')).ok, false);
assert.equal(JSON.stringify(run('moduleFiveState.lessonWork')), beforeException);
run('LabRuntime.flushAllCaseStateWrites = savedFlush');
// Native buttons are keyboard-activatable; the modal starts on Cancel and
// Escape closes it and restores focus to its trigger through MntModal.
assert.match(run('moduleFiveResetBar()'), /<button type="button"[^>]*data-m05-reset-questions/);
let modalOptions, closed = false, focused = false;
const cancel = { disabled: false };
const dialog = {};
const backdrop = { innerHTML: '', className: '', addEventListener() {}, remove() {}, querySelector: (selector) => selector === '[role="dialog"]' ? dialog : cancel };
ctx.testDocument = { createElement: () => backdrop, body: { appendChild() {} } };
ctx.testModal = { open: (_dialog, options) => { modalOptions = options; return { close() { closed = true; } }; } };
ctx.testTrigger = { isConnected: true, focus() { focused = true; } };
run('document = testDocument; MntModal.open = testModal.open; moduleFiveConfirmReset(testTrigger)');
assert.equal(modalOptions.initialFocus, cancel);
modalOptions.onEscape();
assert.equal(closed, true);
assert.equal(focused, true);
console.log('SOC M05 lesson version compatibility: passed');

})().catch((error) => { console.error(error); process.exitCode = 1; });
