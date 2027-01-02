const assert = require('node:assert/strict');
const { loadPortal } = require('./portal-vm');

async function main() {
  const ctx = loadPortal();
  const user = { userId: 'student-1', trackCode: 'SOCAN', latestLabAttemptByKey: {} };
  const states = [];
  ctx.supabaseResponder = (call) => {
    if (call.table === 'lab_attempts' && call.op === 'insert') states.push(call.payload.state);
    return { data: [], error: null };
  };
  await ctx.recordLabAttempt(user, 'lab-soc-escalation', { state: 'complete', score: 69 });
  await ctx.recordLabAttempt(user, 'lab-soc-escalation', { state: 'complete', score: 70 });
  await ctx.recordLabAttempt(user, 'lab-soc-escalation', { state: 'complete', score: null });
  assert.deepEqual(states, ['submitted', 'complete', 'complete']);

  let event;
  ctx.CustomEvent = function (type, options) { this.type = type; this.detail = options.detail; };
  ctx.window.dispatchEvent = (value) => { event = value; };
  ctx.supabaseResponder = (call) => call.table === 'lab_attempts'
    ? { data: null, error: { code: '23514', message: 'rejected' } }
    : { data: [], error: null };
  assert.equal(await ctx.recordLabAttempt(user, 'lab-soc-escalation', { state: 'complete', score: 40 }), false);
  assert.equal(event.type, 'mnt:lab-attempt-save-failed');
  // A database refusal carries its own words, so nobody is told to check the connection (2027-01-01).
  assert.deepEqual({ ...event.detail }, { labKey: 'lab-soc-escalation', code: '23514', message: 'rejected', refusal: 'The server did not accept this submission, so it was not saved. Message your instructor.' });
  ctx.supabaseResponder = (call) => {
    if (call.table === 'lab_attempts') throw Object.assign(new Error('offline'), { code: 'NETWORK' });
    return { data: [], error: null };
  };
  assert.equal(await ctx.recordLabAttempt(user, 'lab-soc-escalation', { state: 'complete', score: 40 }), false);
  assert.deepEqual({ ...event.detail }, { labKey: 'lab-soc-escalation', code: 'NETWORK', message: 'offline' });

  // The banner for a SOC failure: the same words as before, one at a time (2026-12-27).
  const realDocument = ctx.document;
  const added = [];
  let shown = null;
  ctx.document = { querySelector: () => shown, body: { insertAdjacentHTML: (_, html) => added.push(html) } };
  ctx.showLabSaveFailed(event);
  assert.match(added[0], /Your submission did not reach your instructor\. Nothing was lost on this page: check your connection and submit again\./);
  shown = { textContent: '' };
  ctx.showLabSaveFailed(event);
  assert.equal(added.length, 1, 'no second banner');
  assert.match(shown.textContent, /check your connection/);
  ctx.document = realDocument;

  // Load-time unstick: only when the sign-in read of lab_attempts succeeded.
  const loaded = (id, attempts = {}) => ({ userId: id, trackCode: 'SOCAN', labAttemptsLoaded: true, latestLabAttemptByKey: attempts });
  const state = { lab2: { submitted: true, completed: true, submittedAt: 'stale' } };
  assert.equal(ctx.moduleOneUnstickMissingAttempt(state, loaded('student-2')), true);
  assert.deepEqual({ ...state.lab2 }, { submitted: false, completed: false, submittedAt: '' });
  const saved = { lab2: { submitted: true, completed: true } };
  assert.equal(ctx.moduleOneUnstickMissingAttempt(saved, loaded('student-2', { 'lab-soc-escalation': { completedAt: 'now' } })), false);
  assert.equal(saved.lab2.submitted, true);
  const unread = { lab2: { submitted: true, completed: true } };
  assert.equal(ctx.moduleOneUnstickMissingAttempt(unread, { userId: 'student-2', latestLabAttemptByKey: {} }), false, 'a failed lab_attempts read never reopens a case');
  // An insert already made in this tab (here student-1's) is never "stale",
  // even if a route refresh reloaded the attempts before it landed.
  assert.equal(ctx.proveItLatchIsStale(loaded('student-1'), 'lab-soc-escalation'), false);
  assert.equal(ctx.proveItLatchIsStale(loaded('student-3'), ['lab-a', 'lab-b']), true);
  assert.equal(ctx.proveItLatchIsStale(loaded('student-3', { 'lab-a': {}, 'lab-b': {} }), ['lab-a', 'lab-b']), false);

  // recordProveItAttempt(): a failed save restores the previous review entry
  // and runs the module's rollback; a good save keeps the new entry.
  const returned = { completedAt: 'earlier', reviewedAt: 'r', redoRequested: true };
  const student = loaded('student-4', { 'lab-x': returned });
  let rolledBack = 0;
  ctx.supabaseResponder = (call) => call.table === 'lab_attempts' ? { data: null, error: { code: '500', message: 'down' } } : { data: [], error: null };
  const pending = ctx.recordProveItAttempt(student, 'lab-x', { state: 'complete', score: 50 }, () => { rolledBack += 1; });
  assert.equal(student.latestLabAttemptByKey['lab-x'].redoRequested, false, 'shows under review while saving');
  assert.equal(await pending, false);
  assert.equal(rolledBack, 1);
  assert.equal(student.latestLabAttemptByKey['lab-x'], returned);
  assert.equal(ctx.proveItLatchIsStale(loaded('student-4'), 'lab-x'), true, 'a failed insert does not count as saved');
  ctx.supabaseResponder = () => ({ data: [], error: null });
  assert.equal(await ctx.recordProveItAttempt(student, ['lab-x', 'lab-y'], { state: 'complete', score: 90 }, () => { rolledBack += 1; }), true);
  assert.equal(rolledBack, 1);
  assert.equal(student.latestLabAttemptByKey['lab-y'].reviewedAt, null);
  // Part-way failure of a multi-key submit: the resubmit sends only the key
  // that has no pending attempt (the server refuses a second pending one).
  const multi = loaded('student-5');
  let failKey = 'lab-n';
  const sent = [];
  ctx.supabaseResponder = (call) => {
    if (call.table !== 'lab_attempts') return { data: [], error: null };
    sent.push(call.payload.lab_key);
    return call.payload.lab_key === failKey ? { data: null, error: { code: '500', message: 'down' } } : { data: [], error: null };
  };
  assert.equal(await ctx.recordProveItAttempt(multi, ['lab-m', 'lab-n'], { state: 'complete', score: 90 }, () => {}), false);
  assert.equal(multi.latestLabAttemptByKey['lab-n'], undefined);
  failKey = null; sent.length = 0;
  assert.equal(await ctx.recordProveItAttempt(multi, ['lab-m', 'lab-n'], { state: 'complete', score: 90 }, () => {}), true);
  assert.deepEqual([...sent], ['lab-n']);
  ctx.supabaseResponder = () => ({ data: [], error: null });
  // No session: nothing was sent, so nothing is rolled back.
  assert.equal(await ctx.recordProveItAttempt({ latestLabAttemptByKey: {} }, 'lab-x', { state: 'complete', score: 90 }, () => { rolledBack += 1; }), false);
  assert.equal(rolledBack, 1);
  // Retry markers (#283, 2026-12-20). A failed save over an older attempt
  // that allows a retry reopens on reload while that row is still the newest.
  const failInsert = (call) => call.table === 'lab_attempts' && call.op === 'insert'
    ? { data: null, error: { code: '500', message: 'down' } } : { data: [], error: null };
  const belowPassApproved = { id: 'att-old', completedAt: 'earlier', reviewedAt: 'r', redoRequested: false, supersededAt: null, belowPass: true };
  ctx.supabaseResponder = failInsert;
  assert.equal(await ctx.recordProveItAttempt(loaded('student-6', { 'lab-o': belowPassApproved }), 'lab-o', { state: 'complete', score: 55 }, () => {}), false);
  assert.equal(ctx.proveItLatchIsStale(loaded('student-6', { 'lab-o': { ...belowPassApproved } }), 'lab-o'), true, 'prior attempt still newest after a failed retry');
  assert.equal(ctx.proveItLatchIsStale(loaded('student-6', { 'lab-o': { ...belowPassApproved } }), 'lab-o'), true, 'checking twice does not clear the marker');
  // The marker is per student, per track and per lab.
  assert.equal(ctx.proveItLatchIsStale({ ...loaded('student-6', { 'lab-o': { ...belowPassApproved } }), trackCode: 'HDESK' }, 'lab-o'), false, 'other track');
  assert.equal(ctx.proveItLatchIsStale(loaded('student-7', { 'lab-o': { ...belowPassApproved } }), 'lab-o'), false, 'unmarked older record is left alone');
  // A newer row means the write landed but its reply was lost: keep the
  // server status and drop the marker.
  assert.equal(ctx.proveItLatchIsStale(loaded('student-6', { 'lab-o': { id: 'att-new', completedAt: 'later', reviewedAt: null } }), 'lab-o'), false, 'newer pending row keeps its status');
  assert.equal(ctx.proveItLatchIsStale(loaded('student-6', { 'lab-o': { ...belowPassApproved } }), 'lab-o'), false, 'marker cleared once the newer row was seen');
  // Returned prior: the same recovery.
  const returnedPrior = { id: 'ret-1', completedAt: 'e', reviewedAt: 'r', redoRequested: true, supersededAt: null };
  assert.equal(await ctx.recordProveItAttempt(loaded('student-8', { 'lab-r': returnedPrior }), 'lab-r', { state: 'complete', score: 72 }, () => {}), false);
  assert.equal(ctx.proveItLatchIsStale(loaded('student-8', { 'lab-r': { ...returnedPrior } }), 'lab-r'), true);
  // A failed sign-in read never reopens, even with a marker.
  assert.equal(ctx.proveItLatchIsStale({ userId: 'student-8', trackCode: 'SOCAN', latestLabAttemptByKey: { 'lab-r': { ...returnedPrior } } }, 'lab-r'), false, 'failed read');
  // The recorded row changed to a state that refuses a retry: no reopen.
  assert.equal(ctx.proveItLatchIsStale(loaded('student-8', { 'lab-r': { ...returnedPrior, supersededAt: 's' } }), 'lab-r'), false, 'superseded row');
  // No marker over a pending review or a passing approval.
  const passApproved = { id: 'pass-1', completedAt: 'e', reviewedAt: 'r', redoRequested: false, supersededAt: null, belowPass: false };
  assert.equal(await ctx.recordProveItAttempt(loaded('student-9', { 'lab-p': passApproved }), 'lab-p', { state: 'complete', score: 88 }, () => {}), false);
  assert.equal(ctx.proveItLatchIsStale(loaded('student-9', { 'lab-p': { ...passApproved } }), 'lab-p'), false, 'passing approval keeps its status');
  const pendingPrior = { id: 'pend-1', completedAt: 'e', reviewedAt: null, redoRequested: false, supersededAt: null };
  assert.equal(await ctx.recordProveItAttempt(loaded('student-9', { 'lab-q': pendingPrior }), 'lab-q', { state: 'complete', score: 88 }, () => {}), false);
  assert.equal(ctx.proveItLatchIsStale(loaded('student-9', { 'lab-q': { ...pendingPrior } }), 'lab-q'), false, 'pending review keeps its status');
  // A pending save in this tab is never stale, even with a marker.
  const slow = loaded('student-10', { 'lab-s': { ...returnedPrior, id: 'ret-s' } });
  let release;
  ctx.supabaseResponder = (call) => call.table === 'lab_attempts' && call.op === 'insert'
    ? new Promise((resolve) => { release = () => resolve({ data: [], error: null }); }) : { data: [], error: null };
  const inFlight = ctx.recordProveItAttempt(slow, 'lab-s', { state: 'complete', score: 64 }, () => {});
  assert.equal(ctx.proveItLatchIsStale(loaded('student-10', { 'lab-s': { ...returnedPrior, id: 'ret-s' } }), 'lab-s'), false, 'pending write');
  while (typeof release !== 'function') await new Promise((r) => setImmediate(r));
  release();
  assert.equal(await inFlight, true);
  // A successful save clears the marker; the tab's confirmed save also wins.
  assert.equal(ctx.proveItLatchIsStale(loaded('student-10', { 'lab-s': { ...returnedPrior, id: 'ret-s' } }), 'lab-s'), false, 'confirmed save');
  // Two tabs: tab A's failed retry left a marker; tab B's save landed. On the
  // next load the newer row wins.
  ctx.supabaseResponder = failInsert;
  assert.equal(await ctx.recordProveItAttempt(loaded('student-11', { 'lab-t': { ...returnedPrior, id: 'ret-t' } }), 'lab-t', { state: 'complete', score: 61 }, () => {}), false);
  assert.equal(ctx.proveItLatchIsStale(loaded('student-11', { 'lab-t': { id: 'tab-b', completedAt: 'later', reviewedAt: null } }), 'lab-t'), false, 'second tab saved');

  // M07/M08 partial save: a retry sends only the missing or returned keys.
  const partial = loaded('student-12', { 'lab-m1': { id: 'm1-new', completedAt: 'x', reviewedAt: null }, 'lab-m2': { ...returnedPrior, id: 'm2-ret' } });
  const partialSent = [];
  ctx.supabaseResponder = (call) => { if (call.table === 'lab_attempts' && call.op === 'insert') partialSent.push(call.payload.lab_key); return { data: [], error: null }; };
  assert.equal(await ctx.recordProveItAttempt(partial, ['lab-m1', 'lab-m2'], { state: 'complete', score: 75 }, () => {}), true);
  assert.deepEqual([...partialSent], ['lab-m2']);

  // one_pending_submission: recheck the lab by id and review status only.
  const refused = { data: null, error: { code: 'P0001', message: 'This lab already has a submission awaiting instructor review.', hint: 'one_pending_submission' } };
  const pend = loaded('student-13', { 'lab-d': { ...returnedPrior, id: 'd-old' } });
  let pendRolledBack = 0;
  const checks = [];
  ctx.supabaseResponder = (call) => {
    if (call.table !== 'lab_attempts') return { data: [], error: null };
    if (call.op === 'insert') return refused;
    checks.push(call);
    return { data: [{ id: 'd-new', lab_key: 'lab-d', completed_at: 'later', reviewed_at: null, redo_requested: false, superseded_at: null }], error: null };
  };
  assert.equal(await ctx.recordProveItAttempt(pend, 'lab-d', { state: 'complete', score: 52 }, () => { pendRolledBack += 1; }), 'already-pending', 'confirmed pending is not a new save');
  assert.equal(pendRolledBack, 0, 'stays locked');
  assert.equal(pend.latestLabAttemptByKey['lab-d'].id, 'd-new');
  assert.equal(pend.latestLabAttemptByKey['lab-d'].reviewedAt, null);
  assert.equal(checks.length, 1);
  assert.doesNotMatch(checks[0].columns, /score|pass_threshold|result/, 'the recheck never reads scores');
  assert.equal(checks[0].filters.lab_key, 'lab-d');
  assert.equal(checks[0].filters['superseded_at:is'], null);
  // M07/M08: a confirmed duplicate survives rollback of a sibling write.
  const mixed = loaded('student-mixed', {});
  const keys = ['lab-pending', 'lab-failed'];
  const mixedSent = [];
  let rollbacks = 0;
  let offline = true;
  ctx.supabaseResponder = (call) => {
    if (call.table !== 'lab_attempts') return { data: [], error: null };
    if (call.op === 'insert') {
      mixedSent.push(call.payload.lab_key);
      if (call.payload.lab_key === keys[0]) return refused;
      return offline ? { data: null, error: { code: '500', message: 'write failed' } } : { data: [], error: null };
    }
    assert.equal(call.filters.lab_key, keys[0]);
    return { data: [{ id: 'existing', lab_key: keys[0], completed_at: 'later', reviewed_at: null }], error: null };
  };
  const submitMixed = () => ctx.recordProveItAttempt(mixed, keys, { state: 'complete', score: 76 }, () => { rollbacks += 1; });
  assert.equal(await submitMixed(), false);
  assert.equal(rollbacks, 1);
  assert.deepEqual(mixedSent, keys, 'no automatic resend');
  assert.equal(mixed.latestLabAttemptByKey[keys[0]].id, 'existing');
  assert.equal(mixed.latestLabAttemptByKey[keys[1]], undefined);
  offline = false;
  assert.equal(await submitMixed(), true);
  assert.deepEqual(mixedSent, [...keys, keys[1]], 'retry only the failed lab');
  assert.equal(rollbacks, 1);

  // Recheck fails: edits kept (rollback), banner asks for a status check, no resend.
  const unsure = loaded('student-14', { 'lab-u': { ...returnedPrior, id: 'u-old' } });
  let unsureRolledBack = 0;
  let inserts = 0;
  ctx.supabaseResponder = (call) => {
    if (call.table !== 'lab_attempts') return { data: [], error: null };
    if (call.op === 'insert') { inserts += 1; return refused; }
    return { data: null, error: { code: '500', message: 'down' } };
  };
  assert.equal(await ctx.recordProveItAttempt(unsure, 'lab-u', { state: 'complete', score: 52 }, () => { unsureRolledBack += 1; }), false);
  assert.equal(unsureRolledBack, 1);
  assert.equal(inserts, 1, 'never resends automatically');
  assert.equal(event.detail.statusUnknown, true);
  // Recheck finds a reviewed row (not pending): same as a failed check.
  ctx.supabaseResponder = (call) => call.table === 'lab_attempts' && call.op === 'insert' ? refused
    : { data: [{ id: 'u-old', reviewed_at: 'r', completed_at: 'e', redo_requested: true, superseded_at: null }], error: null };
  assert.equal(await ctx.recordProveItAttempt(loaded('student-14', { 'lab-u': { ...returnedPrior, id: 'u-old' } }), 'lab-u', { state: 'complete', score: 52 }, () => {}), false);
  // Plain recordLabAttempt callers (Help Desk) keep the old result on a refusal.
  ctx.supabaseResponder = (call) => call.table === 'lab_attempts' && call.op === 'insert' ? refused : { data: [], error: null };
  assert.equal(await ctx.recordLabAttempt(loaded('student-15'), 'hdesk-lab-1-1', { state: 'complete', score: 50 }), false);

  // Module 1 counts only a new save, never a confirmed pending one.
  ctx.supabaseResponder = (call) => {
    if (call.table !== 'lab_attempts') return { data: [], error: null };
    if (call.op === 'insert') return refused;
    return { data: [{ id: 'm1-pending', reviewed_at: null, completed_at: 'later', redo_requested: false, superseded_at: null }], error: null };
  };
  let counted = 0;
  const realCount = ctx.moduleOneCountProveItSubmit;
  ctx.moduleOneCountProveItSubmit = () => { counted += 1; };
  const resolvedTo = await ctx.recordProveItAttempt(loaded('student-16', { 'lab-soc-escalation': { ...returnedPrior, id: 'm1-ret' } }), 'lab-soc-escalation', { state: 'complete', score: 52 }, () => {})
    .then((saved) => { if (saved === true) ctx.moduleOneCountProveItSubmit(); return saved; });
  ctx.moduleOneCountProveItSubmit = realCount;
  assert.equal(resolvedTo, 'already-pending');
  assert.equal(counted, 0);
  console.log('below-pass Prove It: assertions passed');
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
