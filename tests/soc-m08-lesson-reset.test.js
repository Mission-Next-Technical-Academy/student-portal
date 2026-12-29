const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const source = fs.readFileSync('portal/soc-analyst-module-08.js', 'utf8');
const kc = fs.readFileSync('portal/soc-knowledge-check.js', 'utf8');
const runtime = fs.readFileSync('portal/lab-runtime.js', 'utf8');
const snippet = source.slice(source.indexOf('function moduleEightLessonCheckPassed'), source.indexOf('function moduleEightLessonLoop('))
  + source.slice(source.indexOf('let moduleEightResetNote'), source.indexOf('function moduleEightConfirmReset('));
const store = new Map();
let throwOnUnsynced = false;
const localStorage = {getItem: (k) => store.get(k) ?? null, setItem: (k,v) => { if (throwOnUnsynced && k.endsWith('.unsynced')) { throwOnUnsynced=false; throw new Error('storage unavailable'); } store.set(k,String(v)); }, removeItem: (k) => store.delete(k), key: (i) => [...store.keys()][i], get length() { return store.size; }};
const ctx = vm.createContext({console, localStorage, setTimeout, clearTimeout, server:null, result:true});
vm.runInContext(`${runtime}\n${kc}
const MODULE_EIGHT_LAB_ID='m08-test';
const MODULE_EIGHT_LESSON_LOOPS=[{id:'a',questions:[{correct:1}]},{id:'b',questions:[{correct:1}]},{id:'c',questions:[{correct:1}]},{id:'legacy',questions:[{correct:1}]}];
let moduleEightUser={email:'test@example.invalid'};
let moduleEightState=LabRuntime.loadCaseState(MODULE_EIGHT_LAB_ID,'soc-08',moduleEightUser,{});
moduleEightState.lessonWork={a:{answers:{0:0},checked:true,checkedAnswers:{0:0},qFeedback:{0:{ok:false}},checkSummary:'failed',feedback:['retry'],task:'draft'}, b:{answers:{0:1},checked:true,checkedAnswers:{0:1},task:'passed draft'}, c:{answers:{0:0},taskComplete:true,task:'completed draft'}, legacy:{answers:{0:1},checked:true,task:'legacy draft'}};
moduleEightState.caseRecord={notes:'assessment draft'};
function moduleEightSave(){ LabRuntime.saveCaseState(MODULE_EIGHT_LAB_ID,'soc-08',moduleEightUser,moduleEightState); }
function persistModuleCaseState(_u,_m,_l,state){ if(result === true) server=JSON.parse(JSON.stringify(state)); return Promise.resolve(result); }
${snippet}`,ctx);
(async () => {
  vm.runInContext('moduleEightSave()',ctx);
  let outcome=await vm.runInContext('moduleEightResetQuestions()',ctx);
  assert.equal(outcome.ok,true); assert.equal(outcome.count,1);
  let reloaded=vm.runInContext("LabRuntime.loadCaseState(MODULE_EIGHT_LAB_ID,'soc-08',{email:'test@example.invalid',remoteCaseState:{'soc-08':{'m08-test':server}}},{})",ctx);
  assert.deepEqual(JSON.parse(JSON.stringify(reloaded.lessonWork.a.answers)),{});
  assert.equal(reloaded.lessonWork.a.task,'draft'); assert.equal(reloaded.lessonWork.b.answers[0],1);
  assert.equal(reloaded.lessonWork.legacy.answers[0],1); assert.equal(reloaded.lessonWork.legacy.checked,true);
  assert.equal(reloaded.lessonWork.c.task,'completed draft'); assert.equal(reloaded.caseRecord.notes,'assessment draft');
  vm.runInContext("moduleEightState.lessonWork.a={answers:{0:0},checked:true,checkedAnswers:{0:0},qFeedback:{0:{ok:false}},checkSummary:'failed',task:'draft'}; moduleEightSave()",ctx);
  await vm.runInContext('LabRuntime.flushAllCaseStateWrites()',ctx);
  vm.runInContext('result=false',ctx);
  outcome=await vm.runInContext('moduleEightResetQuestions()',ctx);
  assert.equal(outcome.ok,false);
  reloaded=vm.runInContext("LabRuntime.loadCaseState(MODULE_EIGHT_LAB_ID,'soc-08',{email:'test@example.invalid',remoteCaseState:{'soc-08':{'m08-test':server}}}, {})",ctx);
  assert.equal(reloaded.lessonWork.a.answers[0],0); assert.equal(reloaded.lessonWork.a.checkSummary,'failed');
  assert.equal(reloaded.lessonWork.a.task,'draft'); assert.equal(reloaded.lessonWork.legacy.answers[0],1);
  await vm.runInContext('LabRuntime.flushAllCaseStateWrites()',ctx);
  vm.runInContext('result=true',ctx);
  throwOnUnsynced=true;
  outcome=await vm.runInContext('moduleEightResetQuestions()',ctx);
  assert.equal(outcome.ok,false);
  reloaded=vm.runInContext("LabRuntime.loadCaseState(MODULE_EIGHT_LAB_ID,'soc-08',{email:'test@example.invalid'}, {})",ctx);
  assert.equal(reloaded.lessonWork.a.answers[0],0);
  await vm.runInContext('LabRuntime.flushAllCaseStateWrites()',ctx);
  vm.runInContext("globalThis.flushOriginal=LabRuntime.flushAllCaseStateWrites; LabRuntime.flushAllCaseStateWrites=()=>Promise.reject(new Error('flush failed'))",ctx);
  await assert.rejects(vm.runInContext('moduleEightResetQuestions()',ctx), /flush failed/);
  assert.equal(vm.runInContext('moduleEightState.lessonWork.a.answers[0]',ctx),0);
  vm.runInContext('LabRuntime.flushAllCaseStateWrites=flushOriginal',ctx);
  assert.match(source,/MntModal\.open\(backdrop\.querySelector/);
  console.log('soc-m08-lesson-reset: passed');
})().catch(err=>{console.error(err);process.exitCode=1;});
