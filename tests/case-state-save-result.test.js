// The case-state save reports its result (portal/app.js persistModuleCaseState,
// portal/lab-runtime.js saveCaseState's optional onResult). Module 1's checks,
// which take their tick off when the account says the save failed, are tested
// in tests/hdesk-m01-orientation.test.js and tests/hdesk-m01-checks.test.js
// (2026-12-17: Module 1 moved to the engine).
//
//   - persistModuleCaseState resolves to true once the row holds the state,
//     and to false on bad arguments, a failed read, a failed write, a throw,
//     and on the duplicate-row retry (error 23505) when its second read or
//     its update fails. It never rejects.
//   - saveCaseState still returns the state, so callers that pass no
//     callback (SOC, Help Desk modules 2 and 10) behave as before. A newer
//     save that replaces a waiting one reports to the waiting one's callback.
//   - Module 1: a failed save unticks the check in the page, this browser's
//     copy and the session's copy of the row, saves the untick, and shows
//     "Your result didn't save. Try again." with a Try again button. An
//     unknown result (an old cached app.js) leaves the tick.
//   - The rail: Help Desk rows say "Complete" (Practice It, checks) or
//     "Passed" (a passed Prove It) next to the tick; SOC rows are unchanged.
//
// The portal runs in tests/portal-vm.js. Synthetic data only.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
ctx.render = () => {};

const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const persist = run('persistModuleCaseState');
const page = () => run("MODULE_LABS['it-support/1']");
const STATE_ID = 'its01-lms-validation-v1';
const plain = (value) => JSON.parse(JSON.stringify(value));
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const quiet = async (fn) => {
  const original = ctx.console.error;
  ctx.console.error = () => {};
  try { return await fn(); } finally { ctx.console.error = original; }
};

function user(extra = {}) {
  return {
    userId: '7d1e2f3a-1111-4222-8333-944455550077',
    email: 'case-state-result@test.invalid',
    trackCode: 'HDESK',
    enrollments: [{ programSlug: 'it-support', status: 'active', accessMode: 'full' }],
    remoteModuleProgress: {}, remoteVerifiedModuleProgress: {}, remoteModuleDetail: {},
    latestLabAttemptByKey: {}, openLabRedoFeedbackByLabKey: {}, openLabRedosByModuleKey: {},
    remoteCaseState: {},
    ...extra,
  };
}
function fresh(responder = () => ({ data: null, error: null })) {
  ctx.supabaseCalls.length = 0;
  ctx.supabaseResponder = responder;
  ctx.localStorage.clear();
}
async function flush() {
  LabRuntime.flushAllCaseStateWrites();
  for (let i = 0; i < 8; i += 1) await settle();
}
// The row exists; an update returns the changed row (persistModuleCaseState
// asks for it with .select('module_key')).
const changedRow = { data: [{ module_key: 'its-01' }], error: null };
const existingRow = (call) => (call.op === 'select' ? { data: { case_state: {} }, error: null } : call.op === 'update' ? changedRow : { data: null, error: null });

/* ------------------------------------------------- persistModuleCaseState */

async function testPersistReportsItsResult() {
  const u = user();
  let selects = 0;
  fresh(existingRow);
  assert.equal(await persist(u, 'its-01', 'lab-a', { a: 1 }), true, 'update lands');
  await quiet(async () => {
    // An update that matched no row (the row went away after the read, or
    // the update was refused) saved nothing.
    fresh((call) => (call.op === 'select' ? { data: { case_state: {} }, error: null } : { data: [], error: null }));
    assert.equal(await persist(u, 'its-01', 'lab-a', { a: 1 }), false, 'zero-row update');
    fresh((call) => (call.op === 'select' ? { data: { case_state: {} }, error: null } : { data: null, error: null }));
    assert.equal(await persist(u, 'its-01', 'lab-a', { a: 1 }), false, 'update with no row back');
  });
  fresh(() => ({ data: null, error: null }));
  assert.equal(await persist(u, 'its-01', 'lab-a', { a: 1 }), true, 'insert lands');

  assert.equal(await persist(null, 'its-01', 'lab-a', {}), false, 'no user');
  assert.equal(await persist(u, '', 'lab-a', {}), false, 'no module');

  await quiet(async () => {
    fresh((call) => (call.op === 'select' ? { data: null, error: { message: 'read failed' } } : { data: null, error: null }));
    assert.equal(await persist(u, 'its-01', 'lab-a', {}), false, 'read error');
    fresh((call) => (call.op === 'select' ? { data: { case_state: {} }, error: null } : { data: null, error: { message: 'write failed' } }));
    assert.equal(await persist(u, 'its-01', 'lab-a', {}), false, 'write error');
    fresh(() => { throw new Error('network'); });
    assert.equal(await persist(u, 'its-01', 'lab-a', {}), false, 'a throw resolves false, never rejects');

    // Duplicate row (23505): another lab inserted the row after our read.
    let selects = 0;
    fresh((call) => {
      if (call.op === 'select') { selects += 1; return selects === 1 ? { data: null, error: null } : { data: null, error: { message: 'second read failed' } }; }
      if (call.op === 'insert') return { data: null, error: { code: '23505', message: 'duplicate' } };
      return { data: null, error: null };
    });
    assert.equal(await persist(u, 'its-01', 'lab-a', {}), false, '23505, then the second read fails');
    selects = 0;
    fresh((call) => {
      if (call.op === 'select') { selects += 1; return { data: selects === 1 ? null : { case_state: { other: 1 } }, error: null }; }
      if (call.op === 'insert') return { data: null, error: { code: '23505', message: 'duplicate' } };
      return { data: null, error: { message: 'update failed' } };
    });
    assert.equal(await persist(u, 'its-01', 'lab-a', {}), false, '23505, then the update fails');
  });
  selects = 0;
  fresh((call) => {
    if (call.op === 'select') { selects += 1; return { data: selects === 1 ? null : { case_state: { other: 1 } }, error: null }; }
    if (call.op === 'insert') return { data: null, error: { code: '23505', message: 'duplicate' } };
    return changedRow;
  });
  assert.equal(await persist(u, 'its-01', 'lab-a', { a: 2 }), true, '23505, then the merge lands');
  const merged = ctx.supabaseCalls.filter((c) => c.op === 'update').pop();
  assert.deepEqual(plain(merged.payload.case_state), { other: 1, 'lab-a': { a: 2 } });
}

/* ------------------------------------------------- saveCaseState onResult */

async function testSaveCaseStateResult() {
  const u = user();
  // No callback: returns the state and writes as before.
  fresh(existingRow);
  const state = { x: 1 };
  assert.equal(LabRuntime.saveCaseState('lab-b', 'soc-01', u, state), state);
  await flush();
  assert.equal(ctx.supabaseCalls.filter((c) => c.op === 'update').length, 1);

  // A callback hears true on success, false on failure.
  const heard = [];
  fresh(existingRow);
  LabRuntime.saveCaseState('lab-b', 'its-01', u, { x: 2 }, { onResult: (ok) => heard.push(ok) });
  await flush();
  assert.deepEqual(heard, [true]);
  await quiet(async () => {
    fresh((call) => (call.op === 'select' ? { data: { case_state: {} }, error: null } : { data: null, error: { message: 'write failed' } }));
    LabRuntime.saveCaseState('lab-b', 'its-01', u, { x: 3 }, { onResult: (ok) => heard.push(ok) });
    await flush();
  });
  assert.deepEqual(heard, [true, false]);

  // A newer save replaces a waiting one and reports to both callbacks.
  const both = [];
  fresh(existingRow);
  LabRuntime.saveCaseState('lab-b', 'its-01', u, { x: 4 }, { onResult: (ok) => both.push(['first', ok]) });
  LabRuntime.saveCaseState('lab-b', 'its-01', u, { x: 5 });
  LabRuntime.saveCaseState('lab-b', 'its-01', u, { x: 6 }, { onResult: (ok) => both.push(['third', ok]) });
  await flush();
  assert.equal(ctx.supabaseCalls.filter((c) => c.op === 'update').length, 1, 'one write');
  assert.deepEqual(both, [['first', true], ['third', true]]);
}

/* ------------------------------------------------------------- The rail */

// Module 1's own check saves (failed save, Try Again, an unknown result) moved
// to the shared Learn It engine with Start Here (the two tests named at the top).
function railRow(html, scrollId) {
  const match = new RegExp(`<a href="#${scrollId}" class="munified-row ([^"]*)"[^>]*>([\\s\\S]*?)</a>`).exec(html);
  assert.ok(match, `a rail row for ${scrollId}`);
  return { cls: match[1], text: text(match[2]).trim() };
}


function testRailLabels() {
  const nav = run('moduleUnifiedNav');
  // Help Desk: rows that set doneLabel show it next to the tick.
  const hd = nav([
    { id: 'a', title: 'Lab 1.5 · Guided Lab', type: 'lab', phase: 'practice', isComplete: true, doneLabel: 'Complete', scrollId: 'row-a' },
    { id: 'b', title: 'Assessment Lab', navTitle: 'Prove It', type: 'review', isComplete: true, doneLabel: 'Passed', scrollId: 'row-b' },
    { id: 'c', title: 'Lab 1.6', type: 'lab', phase: 'practice', isComplete: false, doneLabel: 'Complete', reviewState: 'review', scrollId: 'row-c' },
  ], { moduleKey: 'its01' });
  assert.match(railRow(hd, 'row-a').text, /Complete$/);
  assert.match(railRow(hd, 'row-b').text, /Passed$/);
  assert.match(railRow(hd, 'row-c').text, /In review$/, 'not complete: no done label');
  assert.doesNotMatch(railRow(hd, 'row-c').text, /Complete/);

  // SOC rows set no doneLabel: complete rows show only the tick, as before.
  const socSections = [
    { id: 'lab', title: 'Lab 1.1 · Alert triage', type: 'lab', phase: 'practice', isComplete: true, scrollId: 'soc-lab' },
    { id: 'prove', title: 'Assessment Lab', type: 'review', isComplete: true, scrollId: 'soc-prove' },
  ];
  const soc = nav(socSections, { moduleKey: 'm01' });
  ['soc-lab', 'soc-prove'].forEach((id) => {
    const row = railRow(soc, id);
    assert.doesNotMatch(row.text, /Complete|Passed/, `${id}: no label`);
    assert.doesNotMatch(soc, /munified-row-sub">(Complete|Passed)</);
  });

  // itsLabRail sets the label from the lab's standing.
  const rail = run('itsLabRail');
  const practiceKey = 'lab-its-01-practice-tickets';
  const proveKey = 'lab-its-01-prove-it';
  const done = { completedAt: '2026-11-19T10:00:00Z', reviewedAt: '2026-11-19T11:00:00Z', redoRequested: false, score: 90, passThreshold: 70 };
  const withAttempt = (key, attempt) => user({ latestLabAttemptByKey: { [key]: attempt } });
  assert.equal(rail(withAttempt(practiceKey, { completedAt: '2026-11-19T10:00:00Z' }), [practiceKey]).doneLabel, 'Complete');
  assert.equal(rail(user(), [practiceKey]).doneLabel, undefined);
  assert.equal(rail(withAttempt(proveKey, { completedAt: '2026-11-19T10:00:00Z' }), [proveKey]).doneLabel, undefined, 'waiting: no label');
  const passed = rail(withAttempt(proveKey, done), [proveKey]);
  assert.deepEqual([passed.isComplete, passed.doneLabel], [true, 'Passed']);
  const returned = rail(withAttempt(proveKey, { ...done, redoRequested: true }), [proveKey]);
  assert.deepEqual([returned.isComplete, returned.doneLabel, returned.reviewState], [false, undefined, 'returned']);
}

(async () => {
  const tests = [testPersistReportsItsResult, testSaveCaseStateResult, testRailLabels];
  let failed = 0;
  for (const test of tests) {
    try { await test(); console.log(`ok   ${test.name}`); } catch (error) { failed += 1; console.log(`FAIL ${test.name}`); console.log(error); }
  }
  if (failed) { console.log(`${failed} of ${tests.length} failed`); process.exit(1); }
  console.log(`case-state-save-result: all ${tests.length} passed`);
})();
