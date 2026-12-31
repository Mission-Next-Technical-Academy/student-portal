// CR-172-5 (decision D1): two sessions of one student must not overwrite each
// other's case_state (portal/app.js persistModuleCaseState,
// mergeCaseLabState; supabase/migrations/20261231051640_*).
//
//   - Three-way merge: different activities both survive; an undone reading
//     stays undone (cf. itsReadingSet in it-support-shared.js, which deletes
//     the key); one the other session removed stays removed; both changed the
//     same value: this session wins; arrays and scalars take the changed side.
//   - Save: the first save (revision unknown) conflicts, merges against the
//     copy loaded at sign-in and retries; a later conflict reloads, merges
//     and retries; at most four attempts, then false.
//   - RPC not deployed (PGRST202, 42883, 404): the old read-merge-write path
//     runs and the missing RPC is not asked again.
//
// Runs in tests/portal-vm.js. Synthetic data only.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
const persist = run('persistModuleCaseState');
const merge = run('mergeCaseLabState');
const plain = (v) => JSON.parse(JSON.stringify(v));
let n = 0;
const user = () => { n += 1; return { userId: `00000000-0000-4000-8000-00000000000${n}`, trackCode: 'HDESK', remoteCaseState: {} }; };
const quiet = async (fn) => {
  const original = ctx.console.error;
  ctx.console.error = () => {};
  try { return await fn(); } finally { ctx.console.error = original; }
};
const rpcCalls = () => ctx.supabaseCalls.filter((c) => c.rpc);
const seed = (u, moduleKey, caseState) => run(`seedCaseStateBases(${JSON.stringify(u.userId)}, 'HDESK', ${JSON.stringify([{ module_key: moduleKey, case_state: caseState }])})`);
function setup(rpc, table) {
  ctx.supabaseCalls.length = 0;
  ctx.supabaseRpcResponder = rpc;
  ctx.supabaseResponder = table || (() => ({ data: null, error: null }));
  run('caseStateRpcMissing = false');
}

/* ------------------------------------------------------------ the merge */

const R = (...keys) => Object.fromEntries(keys.map((k) => [k, `date-${k}`]));

assert.deepEqual(plain(merge({ readings: R(1) }, { readings: R(1, 2) }, { readings: R(1, 3) })), { readings: R(1, 2, 3) },
  'readings marked in two sessions are both kept');
assert.deepEqual(plain(merge({ checks: { a: 1 } }, { checks: { a: 1, b: 2 } }, { checks: { a: 1, c: 3 } })), { checks: { a: 1, b: 2, c: 3 } },
  'different activities both preserved');
assert.deepEqual(plain(merge({ readings: R(1, 2) }, { readings: R(1) }, { readings: R(1, 2, 3) })), { readings: R(1, 3) },
  'an undone reading stays undone while the other session\'s new reading is kept');
assert.deepEqual(plain(merge({ readings: R(1, 2) }, { readings: R(1, 2) }, { readings: R(1) })), { readings: R(1) },
  'a reading the other session undid stays undone');
assert.deepEqual(plain(merge({}, { readings: R(1) }, { readings: R(1) })), { readings: R(1) }, 'nothing to merge');
assert.deepEqual(plain(merge(undefined, { a: 1 }, { b: 2 })), { a: 1, b: 2 }, 'no base: additions from both sides kept');
assert.deepEqual(plain(merge({ k: 'old' }, { k: 'mine' }, { k: 'theirs' })), { k: 'mine' }, 'both changed: this session wins');
assert.deepEqual(plain(merge({ k: 'old' }, { k: 'old' }, { k: 'theirs' })), { k: 'theirs' }, 'only the other session changed it');
assert.deepEqual(plain(merge({ list: [1] }, { list: [1, 2] }, { list: [1] })), { list: [1, 2] }, 'a changed array is taken whole');
assert.deepEqual(plain(merge({ k: 'old' }, { k: 'mine' }, {})), { k: 'mine' }, 'changed here, removed there: changed value kept');
assert.deepEqual(plain(merge({ readings: R(1) }, { readings: {} }, { readings: R(1) })), { readings: {} }, 'undo of the only reading');

/* ------------------------------------------------------------ the save */

(async () => {
  // Conflict on first save (revision unknown): merged against the loaded copy.
  {
    const u = user();
    seed(u, 'its-01', { 'lab-a': { readings: R(1, 2) } });
    const server = { 'lab-a': { readings: R(1, 2, 3) }, 'lab-b': { done: true } };
    let rev = 5;
    setup((name, args) => {
      if (args.p_expected_rev !== rev) return { data: { ok: false, conflict: true, rev, case_state: server }, error: null };
      server['lab-a'] = args.p_state; rev += 1;
      return { data: { ok: true, rev }, error: null };
    });
    // This session undid reading 2 (it had seen 1 and 2; session B added 3).
    assert.equal(await persist(u, 'its-01', 'lab-a', { readings: R(1) }), true, 'saved after one conflict');
    const calls = rpcCalls();
    assert.equal(calls.length, 2, 'probe, then merged retry');
    assert.equal(calls[0].args.p_expected_rev, null, 'first save does not know the revision');
    assert.deepEqual(plain(calls[1].args.p_state), { readings: R(1, 3) }, 'undo stays undone, reading 3 from the other session kept');
    assert.equal(calls[1].args.p_expected_rev, 5);
    assert.deepEqual(plain(server['lab-b']), { done: true }, 'the sibling lab is never sent');
    assert.equal(ctx.supabaseCalls.some((c) => c.table === 'module_progress'), false, 'no table read/write when the RPC is there');

    // Next save knows the revision: no probe, one call.
    ctx.supabaseCalls.length = 0;
    assert.equal(await persist(u, 'its-01', 'lab-a', { readings: R(1, 4) }), true);
    assert.equal(rpcCalls().length, 1, 'known revision saves in one call');
    assert.equal(rpcCalls()[0].args.p_expected_rev, 6);
    assert.deepEqual(plain(rpcCalls()[0].args.p_state), { readings: R(1, 3, 4) },
      'the next save from the stale tab still keeps the other session’s reading 3');

    // Another session removes 3 and adds 9 between saves: reload, merge, retry.
    server['lab-a'] = { readings: R(1, 4, 9) }; rev = 8;
    ctx.supabaseCalls.length = 0;
    assert.equal(await persist(u, 'its-01', 'lab-a', { readings: R(1, 4, 5) }), true);
    assert.deepEqual(plain(server['lab-a']), { readings: R(1, 4, 5, 9) }, 'concurrent different readings both preserved');
  }

  // Saving a sibling lab obtains the whole module revision. The next write
  // must still preserve both a remote addition and a remote undo in lab-b.
  {
    const u = user();
    seed(u, 'its-01', { 'lab-b': { readings: R(1, 2) } });
    const server = { 'lab-b': { readings: R(1, 3) } };
    let rev = 7;
    setup((name, args) => {
      if (args.p_expected_rev !== rev) return { data: { conflict: true, rev, case_state: plain(server) }, error: null };
      server[args.p_lab_id] = args.p_state;
      return { data: { ok: true, rev: ++rev }, error: null };
    });
    assert.equal(await persist(u, 'its-01', 'lab-a', { done: true }), true);
    assert.equal(await persist(u, 'its-01', 'lab-b', { readings: R(1, 2, 4) }), true);
    assert.deepEqual(plain(server['lab-b']), { readings: R(1, 3, 4) });
    assert.deepEqual(plain(server['lab-a']), { done: true });
  }

  // After a refresh shows the other session's reading, undoing it sticks. A
  // lab with unconfirmed work keeps its old base, so nothing remote is lost.
  for (const unsynced of [false, true]) {
    const u = user();
    seed(u, 'its-01', { 'lab-a': { readings: R(1) } });
    const server = { 'lab-a': { readings: R(1, 3) } };
    let rev = 7;
    setup((name, args) => {
      if (args.p_expected_rev !== rev) return { data: { conflict: true, rev, case_state: plain(server) }, error: null };
      server[args.p_lab_id] = plain(args.p_state);
      return { data: { ok: true, rev: ++rev }, error: null };
    });
    assert.equal(await persist(u, 'its-01', 'lab-a', { readings: R(1, 4) }), true);
    assert.deepEqual(plain(server['lab-a']), { readings: R(1, 3, 4) });
    u.remoteCaseState = { 'its-01': plain(server) };
    const runtime = run('LabRuntime');
    const original = runtime.isCaseStateUnsynced;
    runtime.isCaseStateUnsynced = () => unsynced;
    try { run('adoptRefreshedCaseStateBases')(u); } finally { runtime.isCaseStateUnsynced = original; }
    assert.equal(await persist(u, 'its-01', 'lab-a', { readings: R(1, 4) }), true);
    assert.deepEqual(plain(server['lab-a']), { readings: unsynced ? R(1, 3, 4) : R(1, 4) });
  }

  // Never settles: gives up after four attempts and reports false.
  {
    const u = user();
    setup(() => ({ data: { ok: false, conflict: true, rev: 1, case_state: {} }, error: null }));
    assert.equal(await quiet(() => persist(u, 'its-01', 'lab-a', { a: 1 })), false);
    assert.equal(rpcCalls().length, 4, 'bounded retries');
  }

  // A refusal that is not a conflict is not retried.
  {
    const u = user();
    setup(() => ({ data: { ok: false, error: 'not_written' }, error: null }));
    assert.equal(await quiet(() => persist(u, 'its-01', 'lab-a', { a: 1 })), false);
    assert.equal(rpcCalls().length, 1);
  }

  // RPC not deployed: fall back to the old path, and stop asking.
  for (const error of [{ code: 'PGRST202', message: 'Could not find the function public.save_module_case_lab' }, { code: '42883', message: 'function does not exist' }, { status: 404, message: 'Not Found' }]) {
    const u = user();
    setup(() => ({ data: null, error }), (call) => (call.op === 'select' ? { data: { case_state: { 'lab-b': { x: 1 } } }, error: null } : { data: [{ module_key: 'its-01' }], error: null }));
    assert.equal(await persist(u, 'its-01', 'lab-a', { a: 1 }), true, `fallback saves (${error.code || error.status})`);
    const update = ctx.supabaseCalls.find((c) => c.op === 'update');
    assert.deepEqual(plain(update.payload.case_state), { 'lab-b': { x: 1 }, 'lab-a': { a: 1 } }, 'old merge-by-lab write');
    ctx.supabaseCalls.length = 0;
    assert.equal(await persist(u, 'its-01', 'lab-a', { a: 2 }), true);
    assert.equal(rpcCalls().length, 0, 'the missing RPC is not asked again');
  }

  // An invalid reply or a missing database dependency must never switch
  // subsequent saves to the unconditional legacy write.
  for (const trackCode of ['HDESK', 'SOCAN']) {
    const moduleKey = trackCode === 'HDESK' ? 'its-01' : 'soc-02';
    for (const response of [
      { error: { code: '42703', message: 'column case_rev does not exist' } },
      { data: null, error: null },
      { data: { ok: false } },
      { data: { ok: true } },
      { data: { conflict: true, rev: 5 } },
    ]) {
      const u = { ...user(), trackCode };
      setup(() => response, () => ({ data: [{ module_key: moduleKey }], error: null }));
      assert.equal(await quiet(() => persist(u, moduleKey, 'lab-a', { a: 1 })), false, JSON.stringify(response));
      assert.equal(ctx.supabaseCalls.length, 1, 'no legacy read or write');
      ctx.supabaseRpcResponder = () => ({ data: { ok: true, rev: 6 } });
      assert.equal(await persist(u, moduleKey, 'lab-a', { a: 2 }), true);
      assert.equal(rpcCalls().length, 2, 'the next save still uses the RPC');
    }
  }

  // Another RPC error is a failed save, not a fallback.
  {
    const u = user();
    setup(() => ({ data: null, error: { code: '42501', message: 'denied' } }));
    assert.equal(await quiet(() => persist(u, 'its-01', 'lab-a', { a: 1 })), false);
    assert.equal(ctx.supabaseCalls.some((c) => c.op === 'update'), false);
  }
  console.log('case-state-concurrency: ok');
})().catch((err) => { console.error(err); process.exit(1); });
