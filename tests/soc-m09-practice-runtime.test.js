// M09 formative practice: exercise the reset state machine against LabRuntime's save contract.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');
const ctx = loadPortal();
const run = (s) => vm.runInContext(s, ctx);
const user = () => ({ userId: 'm09-practice-reset-test', trackCode: 'SOCAN', remoteCaseState: {}, labAttemptsLoaded: true, latestLabAttemptByKey: {} });

(async () => {
  ctx.supabaseResponder = () => ({ data: null, error: null });
  ctx.moduleNineLoad(user());
  const state = run('moduleNinePracticeState');
  state.answers = { priority: 1, evidence: 0, containment: 1 };
  state.checks = { priority: { ok: true }, evidence: { ok: true }, containment: { ok: false } };
  const runtime = run('LabRuntime');
  const originalFlush = runtime.flushAllCaseStateWrites;
  let persisted = null;
  ctx.persistModuleCaseState = async (_user, _module, _lab, state) => { persisted = JSON.parse(JSON.stringify(state)); return true; };
  assert.equal(await ctx.moduleNinePracticeReset(), true);
  assert.equal(JSON.stringify(run('moduleNinePracticeState.answers')), JSON.stringify({ priority: 1, evidence: 0 }));
  assert.equal(JSON.stringify(run('moduleNinePracticeState.checks')), JSON.stringify({ priority: { ok: true }, evidence: { ok: true } }));
  assert.match(run('MODULE_NINE_PRACTICE_ID'), /^m09-/);
  await run('LabRuntime.flushAllCaseStateWrites()');
  const reloaded = user(); reloaded.remoteCaseState = { 'soc-09': { [run('MODULE_NINE_PRACTICE_ID')]: persisted } };
  ctx.moduleNineLoad(reloaded);
  assert.equal(JSON.stringify(run('moduleNinePracticeState.answers')), JSON.stringify({ priority: 1, evidence: 0 }), 'successful reset reloads');

  const baseline = JSON.stringify(run('moduleNinePracticeState'));
  for (const mode of ['failed', 'unknown', 'throw']) {
    run("moduleNinePracticeState.answers.priority = 1; moduleNinePracticeState.checks.priority = { ok: true }; moduleNinePracticeState.answers.containment = 1; moduleNinePracticeState.checks.containment = { ok: false };");
    if (mode === 'failed') ctx.persistModuleCaseState = async () => false;
    if (mode === 'unknown') ctx.persistModuleCaseState = async () => undefined;
    if (mode === 'throw') ctx.persistModuleCaseState = () => { throw new Error('storage unavailable'); };
    assert.equal(await ctx.moduleNinePracticeReset(), false, `${mode} save failure rolls back`);
    assert.equal(run('moduleNinePracticeState.checks.containment.ok'), false);
  }
  ctx.persistModuleCaseState = async () => true;
  runtime.flushAllCaseStateWrites = async () => { throw new Error('flush failed'); };
  assert.equal(await ctx.moduleNinePracticeReset(), false, 'flush rejection leaves state');
  runtime.flushAllCaseStateWrites = originalFlush;
  assert.match(fsSource(), /MntModal\.open/);
  console.log('SOC M09 practice runtime persistence: passed');
})().catch((err) => { console.error(err); process.exitCode = 1; });

function fsSource() { return require('node:fs').readFileSync('portal/soc-analyst-module-09.js', 'utf8'); }
