const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const source = fs.readFileSync('portal/soc-analyst-module-06.js', 'utf8');
const runtime = fs.readFileSync('portal/lab-runtime.js', 'utf8');
const kc = fs.readFileSync('portal/soc-knowledge-check.js', 'utf8');
const snippet = source.slice(source.indexOf('let moduleSixResetNote'), source.indexOf('function moduleSixConfirmReset('));
const store = new Map();
let throwOnUnsynced = false;
const localStorage = {getItem: (k) => store.get(k) ?? null, setItem: (k,v) => { if (throwOnUnsynced && k.endsWith('.unsynced')) { throwOnUnsynced=false; throw new Error('storage unavailable'); } store.set(k,String(v)); }, removeItem: (k) => store.delete(k), key: (i) => [...store.keys()][i], get length() { return store.size; }};
const ctx = vm.createContext({console, localStorage, setTimeout, clearTimeout, server: null, result: true});
vm.runInContext(`${runtime}\n${kc}
const MODULE_SIX_LAB_ID='m06-test';
const MODULE_SIX_LESSONS=[{number:1,questions:[{id:'a',correct:1},{id:'b',correct:1}]},{number:2,questions:[{id:'c',correct:1}]},{number:3,questions:[{id:'d',correct:1}]}];
let moduleSixUser={email:'test@example.invalid'};
let moduleSixState=LabRuntime.loadCaseState(MODULE_SIX_LAB_ID,'soc-06',moduleSixUser,{});
moduleSixState.lessonWork={ '1':{answers:{a:1,b:0},checked:true,checkedAnswers:{a:1,b:0},qFeedback:{b:{ok:false}},taskText:'unfinished draft'}, '2':{answers:{c:1},taskText:'passed draft'}, '3':{answers:{d:0},taskDone:true,taskText:'completed draft'} };
moduleSixState.independentLab={notes:'assessment draft'};
function moduleSixLessonCheckPassed(lesson,work) { return lesson.questions.every(q=>work.answers?.[q.id]===q.correct); }
function moduleSixSave(){ LabRuntime.saveCaseState(MODULE_SIX_LAB_ID,'soc-06',moduleSixUser,moduleSixState); }
function persistModuleCaseState(_u,_m,_l,state){ if(result === true) server=JSON.parse(JSON.stringify(state)); return Promise.resolve(result); }
${snippet}`, ctx);
(async () => {
  vm.runInContext('moduleSixSave()',ctx);
  let outcome = await vm.runInContext('moduleSixResetQuestions()',ctx);
  assert.equal(outcome.ok,true); assert.equal(outcome.count,1);
  let reloaded = vm.runInContext("LabRuntime.loadCaseState(MODULE_SIX_LAB_ID,'soc-06',{email:'test@example.invalid', remoteCaseState:{'soc-06':{'m06-test':server}}},{})",ctx);
  assert.equal(reloaded.lessonWork['1'].answers.a,undefined); assert.equal(reloaded.lessonWork['1'].answers.b,undefined);
  assert.equal(reloaded.lessonWork['1'].taskText,'unfinished draft'); assert.equal(reloaded.lessonWork['2'].answers.c,1);
  assert.equal(reloaded.lessonWork['3'].taskText,'completed draft'); assert.equal(reloaded.independentLab.notes,'assessment draft');
  vm.runInContext("moduleSixState.lessonWork['1'].answers.b=0; moduleSixState.lessonWork['1'].checkedAnswers={a:1,b:0}; moduleSixSave()",ctx);
  await vm.runInContext('LabRuntime.flushAllCaseStateWrites()',ctx);
  vm.runInContext('result=false',ctx);
  outcome = await vm.runInContext('moduleSixResetQuestions()',ctx);
  assert.equal(outcome.ok,false);
  reloaded=vm.runInContext("LabRuntime.loadCaseState(MODULE_SIX_LAB_ID,'soc-06',{email:'test@example.invalid',remoteCaseState:{'soc-06':{'m06-test':server}}}, {})",ctx);
  assert.equal(reloaded.lessonWork['1'].answers.b,0); assert.equal(reloaded.lessonWork['1'].checkedAnswers.b,0);
  assert.equal(reloaded.lessonWork['1'].taskText,'unfinished draft'); assert.equal(reloaded.lessonWork['2'].answers.c,1);
  await vm.runInContext('LabRuntime.flushAllCaseStateWrites()',ctx);
  vm.runInContext('result=true',ctx);
  throwOnUnsynced=true;
  outcome=await vm.runInContext('moduleSixResetQuestions()',ctx);
  assert.equal(outcome.ok,false);
  reloaded=vm.runInContext("LabRuntime.loadCaseState(MODULE_SIX_LAB_ID,'soc-06',{email:'test@example.invalid'}, {})",ctx);
  assert.equal(reloaded.lessonWork['1'].answers.b,0);
  await vm.runInContext('LabRuntime.flushAllCaseStateWrites()',ctx);
  vm.runInContext("globalThis.flushOriginal=LabRuntime.flushAllCaseStateWrites; LabRuntime.flushAllCaseStateWrites=()=>Promise.reject(new Error('flush failed'))",ctx);
  await assert.rejects(vm.runInContext('moduleSixResetQuestions()',ctx), /flush failed/);
  assert.equal(vm.runInContext("moduleSixState.lessonWork['1'].answers.b",ctx),0);
  vm.runInContext('LabRuntime.flushAllCaseStateWrites=flushOriginal',ctx);
  assert.match(source,/MntModal\.open\(backdrop\.querySelector/);
  console.log('soc-m06-lesson-reset: passed');
})().catch(err=>{console.error(err);process.exitCode=1;});
