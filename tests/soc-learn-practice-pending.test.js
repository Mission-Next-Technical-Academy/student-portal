'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const cases = [
  ['M07', 'moduleSevenPracticeState', 'moduleSevenPracticeChecking', 'moduleSevenPracticeNote', 'moduleSevenUser', 'MODULE_SEVEN_PRACTICE', 'wireModuleSevenPractice', 'm07-learn-practice', 'm07-practice', 'm07PracticeAnswer'],
  ['M09', 'moduleNinePracticeState', 'moduleNinePracticeChecking', 'moduleNinePracticeNote', 'moduleNineUser', 'MODULE_NINE_PRACTICE', 'wireModuleNinePractice', 'm09-learn-practice', 'm09-practice', 'm09PracticeAnswer'],
  ['M10', 'moduleTenLearnPracticeState', 'moduleTenLearnPracticeChecking', 'moduleTenLearnPracticeNote', 'moduleTenUser', 'MODULE_TEN_LEARN_PRACTICE', 'moduleTenWireLearnPractice', 'm10-learn-evidence-practice', 'm10e', 'm10eAnswer'],
  ['M11', 'moduleElevenFormativeState', 'moduleElevenFormativeChecking', 'moduleElevenFormativeNote', 'moduleElevenUser', 'MODULE_ELEVEN_FORMATIVE_QUESTIONS', 'wireModuleElevenFormative', 'm11-formative', 'm11f', 'm11fAnswer'],
  ['M12', 'moduleTwelvePracticeState', 'moduleTwelvePracticeChecking', 'moduleTwelvePracticeNote', 'moduleTwelveUser', 'MODULE_TWELVE_PRACTICE', 'moduleTwelveWirePractice', 'm12-learn-practice', 'm12-practice', 'm12PracticeAnswer'],
];

function target(name, dataset = {}, value = '3') {
  return { dataset, value, closest(selector) { return selector === `[data-${name}]` ? this : null; } };
}

(async () => {
  for (const [label, stateName, busyName, noteName, userName, bankName, wireName, rootId, attr, answerData] of cases) {
    const ctx = loadPortal();
    const run = (code) => vm.runInContext(code, ctx);
    const bank = run(bankName);
    const answers = Object.fromEntries(bank.map(q => [q.id, q.correct]));
    const state = { answers, checks: {}, attempts: 0 };
    ctx.practiceState = state;
    run(`${stateName}=practiceState; ${userName}={userId:'pending-test',trackCode:'SOCAN',remoteCaseState:{}};`);
    let html = '';
    const handlers = {};
    const root = { dataset: {}, addEventListener(type, fn) { handlers[type] = fn; }, set outerHTML(value) { html = value; }, get outerHTML() { return html; } };
    ctx.testDocument = { getElementById: id => id === rootId ? root : null, createElement() { throw new Error('reset dialog opened during pending save'); } };
    run('document = testDocument');
    let writes = 0;
    let complete;
    run('LabRuntime').saveCaseState = (_id, _module, _user, _state, opts) => { writes++; complete = opts.onResult; };
    run('LabRuntime').flushAllCaseStateWrites = async () => {};
    run(`${wireName}()`);
    const check = target(`${attr}-check`);
    const reset = target(`${attr}-reset`);
    const first = bank[0].id;
    const answer = target(`${attr}-answer`, { [answerData]: first });
    const pending = handlers.click({ target: check });
    assert.equal(run(busyName), true, `${label} enters pending state`);
    assert.equal(writes, 1, `${label} starts one check write`);
    await handlers.click({ target: check });
    await handlers.click({ target: reset });
    handlers.change({ target: answer });
    assert.equal(writes, 1, `${label} blocks duplicate check and answer save`);
    assert.equal(state.answers[first], bank[0].correct, `${label} blocks answer edit`);
    assert.equal(html, '', `${label} does not show feedback before save`);
    complete(false);
    await pending;
    assert.equal(run(busyName), false, `${label} leaves pending state`);
    assert.deepEqual(JSON.parse(JSON.stringify(run(`${stateName}.checks`))), {}, `${label} restores checks on failed save`);
    assert.match(run(noteName), /could not be saved/i, `${label} reports failed save`);
    assert.doesNotMatch(html, /Correct\./, `${label} hides unsaved correct feedback`);
    html = '';
    const succeeded = handlers.click({ target: check });
    assert.equal(writes, 2, `${label} allows retry after failure`);
    complete(true);
    await succeeded;
    assert.equal(run(`${stateName}.checks[${JSON.stringify(first)}].ok`), true, `${label} retains confirmed feedback`);
    assert.match(html, /Correct\.|Priority follows impact|An indicator needs context/, `${label} shows feedback after save`);
  }
  console.log('SOC Learn It delayed-save race behavior: passed');
})().catch(err => { console.error(err); process.exitCode = 1; });
