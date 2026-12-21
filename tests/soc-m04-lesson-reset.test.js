// M04 reset preserves drafts and passed work across durable save outcomes.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');
(async () => {
  const ctx = loadPortal();
  const run = (code) => vm.runInContext(code, ctx);
  run(`moduleFourUser = { email: 'm04-reset@example.test', remoteCaseState: {} };
    persistModuleCaseState = () => Promise.resolve(false);
    moduleFourState = SocM04AssessmentState.load(moduleFourUser, MODULE_FOUR_DEFAULT_STATE, SocM04AssessmentData);
    moduleFourState.lessonWork = {
      [MODULE_FOUR_LESSON_LOOPS[0].id]: { answers: {0: 1}, checked: false, task: 'draft', feedback: ['previous'], legacyTag: 'keep' },
      [MODULE_FOUR_LESSON_LOOPS[1].id]: { answers: {0: 2}, checked: true, task: 'passed draft', feedback: ['passed'] },
      [MODULE_FOUR_LESSON_LOOPS[2].id]: { answers: {0: 0}, taskComplete: true, task: 'completed draft' }
    };
    moduleFourSave();`);
  await run('LabRuntime.flushAllCaseStateWrites()');
  const original = JSON.stringify(run('moduleFourState.lessonWork'));
  let result = await run('moduleFourResetQuestions()');
  assert.equal(result.ok, false);
  assert.equal(JSON.stringify(run('moduleFourState.lessonWork')), original);
  await run('LabRuntime.flushAllCaseStateWrites()');
  run(`moduleFourUser = { email: 'm04-reset@example.test', remoteCaseState: {} };
    moduleFourState = SocM04AssessmentState.load(moduleFourUser, MODULE_FOUR_DEFAULT_STATE, SocM04AssessmentData);`);
  assert.equal(JSON.stringify(run('moduleFourState.lessonWork')), original, 'failed reset reload restores prior work');
  await run('LabRuntime.flushAllCaseStateWrites()');
  run('persistModuleCaseState = () => Promise.resolve(undefined)');
  result = await run('moduleFourResetQuestions()');
  assert.equal(result.ok, false, 'unknown save result cannot clear answers');
  assert.equal(JSON.stringify(run('moduleFourState.lessonWork')), original);
  await run('LabRuntime.flushAllCaseStateWrites()');
  run('persistModuleCaseState = () => Promise.resolve(true)');
  result = await run('moduleFourResetQuestions()');
  assert.equal(result.ok, true);
  assert.equal(result.count, 1);
  const state = JSON.parse(JSON.stringify(run('moduleFourState.lessonWork')));
  const ids = run('MODULE_FOUR_LESSON_LOOPS.map((l) => l.id)');
  assert.deepEqual(state[ids[0]].answers, {});
  assert.equal(state[ids[0]].task, 'draft');
  assert.equal(state[ids[0]].legacyTag, 'keep');
  assert.equal(state[ids[1]].checked, true);
  assert.equal(state[ids[1]].answers[0], 2);
  assert.equal(state[ids[2]].taskComplete, true);
  assert.equal(state[ids[2]].answers[0], 0);
  run(`moduleFourUser = { email: 'm04-reset@example.test', remoteCaseState: {} };
    moduleFourState = SocM04AssessmentState.load(moduleFourUser, MODULE_FOUR_DEFAULT_STATE, SocM04AssessmentData);`);
  assert.deepEqual(JSON.parse(JSON.stringify(run('moduleFourState.lessonWork'))), state, 'successful reset reload persists');
  await run('LabRuntime.flushAllCaseStateWrites()');
  let releasePrior;
  let writes = 0;
  ctx.testPersist = () => {
    writes += 1;
    return writes === 1 ? new Promise((resolve) => { releasePrior = resolve; }) : Promise.resolve(true);
  };
  run(`persistModuleCaseState = testPersist;
    moduleFourState.lessonWork[MODULE_FOUR_LESSON_LOOPS[0].id].answers = {0: 1};
    moduleFourSave(); LabRuntime.flushAllCaseStateWrites();`);
  const pendingReset = run('moduleFourResetQuestions()');
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(writes, 1, 'reset waits for an earlier in-flight write');
  releasePrior(true);
  assert.equal((await pendingReset).ok, true);
  assert.equal(writes, 2);
  // Synchronous storage errors and rejected flushes must not erase the draft.
run(`moduleFourState.lessonWork[MODULE_FOUR_LESSON_LOOPS[0].id].answers = {0: 1};
  globalThis.savedCaseWriter = LabRuntime.saveCaseState;
  LabRuntime.saveCaseState = () => { throw new Error('storage unavailable'); };`);
const beforeException = JSON.stringify(run('moduleFourState.lessonWork'));
assert.equal((await run('moduleFourResetQuestions()')).ok, false);
assert.equal(JSON.stringify(run('moduleFourState.lessonWork')), beforeException);
run(`LabRuntime.saveCaseState = savedCaseWriter;
  globalThis.savedFlush = LabRuntime.flushAllCaseStateWrites;
  LabRuntime.flushAllCaseStateWrites = () => Promise.reject(new Error('flush failed'));`);
assert.equal((await run('moduleFourResetQuestions()')).ok, false);
assert.equal(JSON.stringify(run('moduleFourState.lessonWork')), beforeException);
run('LabRuntime.flushAllCaseStateWrites = savedFlush');
console.log('SOC M04 lesson reset: passed');
})().catch((err) => { console.error(err); process.exitCode = 1; });
