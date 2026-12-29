const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');
const ctx = loadPortal();
const run = (x) => vm.runInContext(x, ctx);
const user = { id: 'm10-practice-test', email: 'm10-practice-test@example.invalid', remoteCaseState: {} };
let persisted = null;
ctx.persistModuleCaseState = async (_u, _m, _l, state) => { persisted = JSON.parse(JSON.stringify(state)); return ctx.persistResult; };
(async () => {
  ctx.persistResult = true;
  run(`moduleTenUser=${JSON.stringify(user)};moduleTenLearnPracticeState={answers:{'m10e-01':1,'m10e-02':1},checks:{'m10e-01':{ok:true},'m10e-02':{ok:true},'m10e-03':{ok:false}}}`);
  await run('moduleTenLearnPracticeSave();LabRuntime.flushAllCaseStateWrites()');
  assert.equal(persisted.answers['m10e-01'], 1);
  await run('moduleTenLearnPracticeReset()');
  const saved = JSON.parse(JSON.stringify(run('moduleTenLearnPracticeState')));
  assert.deepEqual(saved.answers, {'m10e-01':1,'m10e-02':1});
  assert.deepEqual(saved.checks, {'m10e-01':{ok:true},'m10e-02':{ok:true}});
  const reload = run(`LabRuntime.loadCaseState('m10-learn-evidence-practice-v1','soc-10',moduleTenUser,{answers:{},checks:{}})`);
  assert.deepEqual(JSON.parse(JSON.stringify(reload)).answers, saved.answers);
  assert.deepEqual(JSON.parse(JSON.stringify(reload)).checks, saved.checks);
  run(`moduleTenLearnPracticeState={answers:{'m10e-01':1,'m10e-03':2},checks:{'m10e-01':{ok:true},'m10e-03':{ok:false}}}`);
  for (const result of [false, undefined]) { ctx.persistResult=result; assert.equal(await run('moduleTenLearnPracticeReset()'), false); assert.equal(run("moduleTenLearnPracticeState.answers['m10e-03']"),2); }
  ctx.persistModuleCaseState = async () => { throw new Error('storage'); };
  assert.equal(await run('moduleTenLearnPracticeReset()'), false);
  const source = require('node:fs').readFileSync('portal/soc-analyst-module-10.js','utf8');
  assert.match(source,/MntModal\.open/); assert.match(source,/busy/); assert.match(source,/aria-modal/);
  console.log('soc m10 learn practice behavioral: passed');
})().catch((e) => { console.error(e); process.exitCode=1; });
