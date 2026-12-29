const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { loadPortal } = require('./portal-vm');
const ctx = loadPortal(); const run = (s) => vm.runInContext(s, ctx);
const program = { modules: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`soc-${String(i + 1).padStart(2, '0')}`, { title: `Module ${i + 1}`, durationMinutes: 1 }])) };
const user = () => ({ userId: 'm12-practice-runtime', trackCode: 'SOCAN', remoteCaseState: {}, labAttemptsLoaded: true, latestLabAttemptByKey: {}, remoteVerifiedModuleProgress: { 'soc-12': true } });
(async () => {
  ctx.supabaseResponder = () => ({ data: null, error: null });
  ctx.moduleTwelveLoad(user(), program);
  const positions = JSON.parse(JSON.stringify(run('MODULE_TWELVE_PRACTICE.map((q, i) => moduleTwelvePracticeOptions(q, i).indexOf(q.correct))')));
  assert.ok(new Set(positions).size > 1, 'correct options occupy varied display positions');
  assert.equal(positions[0], 0);
  const state = run('moduleTwelvePracticeState'); state.answers = { context: 0, query: 0, correlation: 0 }; state.checks = { context: { ok: true }, query: { ok: true }, correlation: { ok: false } };
  const runtime = run('LabRuntime'); const originalFlush = runtime.flushAllCaseStateWrites; let persisted;
  ctx.persistModuleCaseState = async (_u, _m, _l, value) => { persisted = JSON.parse(JSON.stringify(value)); return true; };
  assert.equal(await ctx.moduleTwelvePracticeReset(), true);
  assert.equal(JSON.stringify(run('moduleTwelvePracticeState.answers')), JSON.stringify({ context: 0, query: 0 }));
  const reloaded = user(); reloaded.remoteCaseState = { 'soc-12': { [run('MODULE_TWELVE_PRACTICE_ID')]: persisted } }; ctx.moduleTwelveLoad(reloaded, program);
  assert.equal(JSON.stringify(run('moduleTwelvePracticeState.checks')), JSON.stringify({ context: { ok: true }, query: { ok: true } }));
  for (const result of [false, undefined]) { ctx.persistModuleCaseState = async () => result; run("moduleTwelvePracticeState.answers.correlation=0; moduleTwelvePracticeState.checks.correlation={ok:false};"); assert.equal(await ctx.moduleTwelvePracticeReset(), false); assert.equal(run('moduleTwelvePracticeState.checks.correlation.ok'), false); }
  ctx.persistModuleCaseState = () => { throw new Error('down'); }; assert.equal(await ctx.moduleTwelvePracticeReset(), false);
  runtime.flushAllCaseStateWrites = async () => { throw new Error('flush'); }; assert.equal(await ctx.moduleTwelvePracticeReset(), false); runtime.flushAllCaseStateWrites = originalFlush;
  assert.match(fs.readFileSync('portal/soc-analyst-module-12.js', 'utf8'), /MntModal\.open/);
  console.log('SOC M12 practice runtime persistence: passed');
})().catch((err) => { console.error(err); process.exitCode = 1; });
