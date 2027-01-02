// Help Desk simulator drafts saved to the account on sign-out (2027-01-01).
//
// Contracts:
//   1. signOut() copies this student's drafts to module_progress.case_state
//      before it deletes them from the browser; the idle timer's sign-out goes
//      ahead after one attempt.
//   2. Only what could not be saved is reported (oversized, refused, too slow).
//   3. Restore fills an empty browser and never replaces newer local work.
//   4. Another student's keys are never saved or restored.
//   5. A saved draft is dropped only when the work is recorded or finished,
//      never just because this browser doesn't have it.
//   6. #/signout runs the Sign Out button's flow.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
const plain = (value) => JSON.parse(JSON.stringify(value === undefined ? null : value));

run(`globalThis.requestAnimationFrame = () => 0;
  localStorage = Object.create({
    getItem(k) { return Object.prototype.hasOwnProperty.call(this, k) ? this[k] : null; },
    setItem(k, v) { this[k] = String(v); },
    removeItem(k) { delete this[k]; },
  });
  globalThis.__base = { userId: 'u-1', trackCode: 'HDESK', username: '9900000022-HDESK', email: 'test@x.local' };
  currentUser = async () => __user;
  globalThis.__render = render; render = () => {};`);

// A one-table "database": module_progress case_state by module key.
let rows = {};
let writes = [];
let fail = () => false;
ctx.supabaseResponder = (call) => {
  if (call.table !== 'module_progress') return { data: null, error: null };
  if (call.op === 'select' && !call.filters.module_key) return { data: Object.entries(rows).map(([module_key, state]) => ({ module_key, case_state: plain(state) })), error: null };
  const key = call.filters.module_key || call.payload.module_key;
  if (call.op === 'select') return { data: rows[key] ? { case_state: plain(rows[key]) } : null, error: null };
  if (fail(key)) return { data: null, error: { message: 'expected in this test' } };
  writes.push({ key, draftsStillLocal: Object.keys(run('localStorage')).some((k) => k.startsWith('defender-lab.')) });
  rows[key] = plain(call.payload.case_state);
  return { data: [{ module_key: key }], error: null };
};
console.error = () => {};

const SIM = 'defender-lab.helpdesk';
const ID = 'hdesk-sim-drafts';
const store = () => run('localStorage');
const clearStore = () => Object.keys(store()).forEach((k) => store().removeItem(k));
function reset(extra = {}) {
  clearStore();
  rows = {}; writes = []; fail = () => false;
  ctx.__extra = extra;
  run('globalThis.__user = { ...__base, remoteCaseState: {}, latestLabAttemptByKey: {}, labAttemptsLoaded: true, ...__extra }');
}
run('globalThis.__user = { ...__base }');
const me = run('LabRuntime.anonymousStudentId(__user)');
const other = run(`LabRuntime.anonymousStudentId({ email: 'other@x.local' })`);
const put = (key, value) => store().setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
const proveKey = (mk, who = me) => `${SIM}.prove.v1.${mk}.${who}`;
const practiceKey = (mk, who = me) => `${SIM}.practice.v1.${mk}.${who}`;
const prove = (mk, editedAt, more = {}) => JSON.stringify({ version: 1, mode: 'prove', moduleKey: mk, tickets: [], prove: { editedAt, ...more } });
const practice = (mk, more = {}) => JSON.stringify({ version: 1, practiceSet: mk, tickets: [], ...more });
const shift = JSON.stringify({ version: 1, tickets: [], ticketSet: 'x' });
const save = async () => plain(await run('itsSaveSimulatorDrafts(__user)'));
const restore = () => run('itsRestoreSimulatorDrafts(__user)');
const usedSimulator = (at = Date.now()) => store().setItem('defender-lab.activity', String(at));
// The server's rows as the next sign-in would load them.
const signInElsewhere = (extra) => {
  const saved = rows;
  reset({ remoteCaseState: plain(saved), ...extra });
  rows = saved;
  restore();
};

async function main() {
  // 1 and 4. Sign out: saved first, then purged. Only this student's.
  reset();
  rows = { 'its-01': { 'its01-lms-validation-v1': { keep: true } } };
  put(proveKey('its-01'), prove('its-01', '2027-01-01T10:00:00Z'));
  put(practiceKey('its-10'), practice('its-10'));
  put(`${SIM}.state.v1`, shift);
  put('mnt.coach.resume', { id: 'hd-m02-vm', step: 3, student: me });
  usedSimulator();
  put(proveKey('its-03', other), prove('its-03', '2027-01-01T10:00:00Z'));
  put(practiceKey('its-04', other), practice('its-04'));
  await run(`signOut('idle_timeout')`);
  assert.deepEqual(writes.map((w) => w.key).sort(), ['its-01', 'its-02', 'its-10']);
  assert.ok(writes.every((w) => w.draftsStillLocal), 'saved before the purge');
  assert.equal(Object.keys(store()).filter((k) => k.startsWith('defender-lab.')).length, 0, 'then purged');
  assert.equal(rows['its-01'][ID].prove, prove('its-01', '2027-01-01T10:00:00Z'));
  assert.deepEqual(rows['its-01']['its01-lms-validation-v1'], { keep: true }, 'the module page state is untouched');
  assert.ok(Date.parse(rows['its-10'][ID].practiceAt));
  assert.equal(JSON.parse(rows['its-02'][ID].guided).id, 'hd-m02-vm');

  // 3. An empty browser gets everything back, under the launch id.
  signInElsewhere();
  assert.equal(store().getItem(proveKey('its-01')), prove('its-01', '2027-01-01T10:00:00Z'));
  assert.equal(store().getItem(practiceKey('its-10')), practice('its-10'));
  assert.equal(store().getItem(`${SIM}.state.v1`), shift);
  assert.deepEqual(JSON.parse(store().getItem('mnt.coach.resume')), { id: 'hd-m02-vm', step: 3, student: me });
  assert.equal(store().getItem(proveKey('its-03', other)), null);

  // A newer local draft is kept; an older one is replaced.
  const loaded = plain(run('__user.remoteCaseState'));
  put(proveKey('its-01'), prove('its-01', '2027-01-01T11:00:00Z'));
  put(practiceKey('its-10'), practice('its-10', { local: true }));
  put(`${SIM}.state.v1`, '{"local":true}');
  usedSimulator();
  restore();
  assert.equal(store().getItem(proveKey('its-01')), prove('its-01', '2027-01-01T11:00:00Z'), 'newer Prove It kept');
  assert.equal(store().getItem(practiceKey('its-10')), practice('its-10', { local: true }));
  assert.equal(store().getItem(`${SIM}.state.v1`), '{"local":true}');
  put(proveKey('its-01'), prove('its-01', '2027-01-01T09:00:00Z'));
  restore();
  assert.equal(store().getItem(proveKey('its-01')), prove('its-01', '2027-01-01T10:00:00Z'), 'older Prove It replaced');

  // Local practice and guided copies older than the saved ones are replaced.
  usedSimulator(Date.parse('2026-01-01T00:00:00Z'));
  restore();
  assert.equal(store().getItem(practiceKey('its-10')), practice('its-10'), 'older practice replaced');
  assert.equal(store().getItem(`${SIM}.state.v1`), shift, 'older shift replaced');

  // A shift left from a finished lab, untouched since another device saved:
  // signing out keeps that save.
  reset({ remoteCaseState: loaded });
  rows = plain(loaded);
  put(`${SIM}.state.v1`, shift);
  put(practiceKey('its-10'), practice('its-10', { stale: true }));
  usedSimulator(Date.parse('2026-01-01T00:00:00Z'));
  assert.deepEqual(await save(), []);
  assert.deepEqual(writes, []);

  // No Prove It restore once the lab takes no attempt, or when that is unknown.
  for (const extra of [
    { latestLabAttemptByKey: { 'lab-its-01-prove-it': { completedAt: '2027-01-01T12:00:00Z' } } },
    // Returned, but the saved draft is what was submitted.
    { latestLabAttemptByKey: { 'lab-its-01-prove-it': { completedAt: '2027-01-01T12:00:00Z', redoRequested: true } } },
    { labAttemptsLoaded: false },
  ]) {
    reset({ remoteCaseState: loaded, ...extra });
    restore();
    assert.equal(store().getItem(proveKey('its-01')), null, JSON.stringify(extra));
  }

  // Student-writable rows: junk is not written to the browser.
  reset({ remoteCaseState: {
    'its-01': { [ID]: { prove: 'junk', practice: practice('its-02'), guided: JSON.stringify({ id: 'hd-m05', step: 1, state: shift }), savedAt: '2027' } },
    'its-10': { [ID]: { prove: prove('its-01', '2027-01-01T10:00:00Z'), practice: 7 } },
  } });
  restore();
  assert.deepEqual(Object.keys(store()), []);

  // 5. Missing here is not finished: another device's draft stays saved.
  reset({ remoteCaseState: loaded });
  rows = plain(loaded);
  assert.deepEqual(await save(), []);
  assert.deepEqual(writes, [], 'nothing local: no writes');
  // Finished here is dropped.
  usedSimulator();
  put(practiceKey('its-10'), practice('its-10', { practiceSaved: true }));
  put(`${SIM}.state.v1`, shift); // no resume record: the guided lab finished
  run(`__user.latestLabAttemptByKey = { 'lab-its-01-prove-it': { completedAt: '2027-01-01T12:00:00Z' } }`);
  assert.deepEqual(await save(), []);
  assert.deepEqual(['its-01', 'its-02', 'its-10'].map((mk) => Object.keys(rows[mk][ID]).filter((k) => !k.endsWith('At'))), [['labId'], ['labId'], ['labId']]);

  // A recorded submit, practice completion or walkthrough clears its draft.
  reset({ remoteCaseState: { 'its-01': { [ID]: { labId: ID, prove: 'a', practice: 'b', guided: 'c' } } } });
  rows = plain(run('__user.remoteCaseState'));
  run(`recordLabAttempt = async () => true; itsAnnounceLabReturn = () => {};`);
  for (const [n, source, left] of [[1, 'mnt-prove-submit', 'practice,guided'], [2, 'mnt-practice-complete', 'guided'], [3, 'mnt-coach-complete', '']]) {
    assert.equal(await run(`itsSubmitLabAttempt(__user, 'its-01', 'lab-${n}', { state: 'complete', result: { source: '${source}' } })`), true);
    await run('settlePendingCaseStateWrites()');
    assert.equal(Object.keys(rows['its-01'][ID]).filter((k) => k !== 'labId').join(), left, source);
    assert.equal(Object.keys(run('__user.remoteCaseState')['its-01'][ID]).filter((k) => k !== 'labId').join(), left);
  }

  // 2. Only what did not land is reported.
  reset();
  put(proveKey('its-01'), prove('its-01', '2027-01-01T10:00:00Z'));
  put(practiceKey('its-10'), practice('its-10'));
  put(practiceKey('its-11'), practice('its-11', { pad: 'x'.repeat(run('ITS_SIM_DRAFT_MAX_CHARS')) }));
  fail = (key) => key === 'its-10';
  assert.deepEqual(await save(), ['Module 2 Practice Tickets', 'Module 3 Practice Tickets']);
  assert.ok(rows['its-01'][ID].prove);
  assert.equal(rows['its-11'], undefined, 'oversized: refused');

  // The button's box lists just those; the idle timer signs out after one try.
  run(`globalThis.__asked = []; openSignOutWarning = (list) => { __asked.push([...list]); };`);
  await run('requestSignOut()');
  assert.deepEqual(plain(run('__asked')), [['Module 2 Practice Tickets', 'Module 3 Practice Tickets']]);
  assert.ok(store().getItem(practiceKey('its-10')), 'still signed in, draft kept');
  writes = [];
  let tries = 0;
  fail = (key) => { if (key === 'its-10') tries += 1; return key === 'its-10'; };
  await run(`signOut('idle_timeout')`);
  assert.equal(tries, 1);
  assert.equal(store().getItem(practiceKey('its-10')), null, 'signed out anyway');

  // A stalled save gives up and reports.
  reset();
  put(practiceKey('its-10'), practice('its-10'));
  run(`globalThis.__persist = persistModuleCaseState; persistModuleCaseState = () => new Promise(() => {});
    globalThis.__timeout = setTimeout; setTimeout = (fn) => __timeout(fn, 5);`);
  assert.deepEqual(await save(), ['Module 2 Practice Tickets']);
  run('persistModuleCaseState = __persist; setTimeout = __timeout;');

  // Staff and other tracks write nothing and are still asked.
  reset({ trackCode: 'SOCAN' });
  put(practiceKey('its-10'), practice('its-10'));
  assert.deepEqual(await save(), ['Module 2 Practice Tickets']);
  assert.deepEqual(writes, []);

  // An unsynced VM goes to its account slot, unless the saved one is newer.
  const vmState = (savedAt) => ({ version: 1, lab: 'its-02', vms: [], savedAt });
  for (const [server, expected] of [['2027-01-01T09:00:00Z', '2027-01-01T10:00:00Z'], ['2027-01-01T11:00:00Z', '2027-01-01T11:00:00Z']]) {
    reset({ remoteCaseState: { 'its-02': { 'its02-vm-state-v1': { vm: vmState(server) } } } });
    rows = plain(run('__user.remoteCaseState'));
    put(`${SIM}.vm.v1.its-02.${me}`, vmState('2027-01-01T10:00:00Z'));
    put(`${SIM}.vm.v1.its-02.${me}.unsynced`, '2027-01-01T10:00:00Z');
    assert.deepEqual(await save(), []);
    assert.equal(rows['its-02']?.['its02-vm-state-v1'].vm.savedAt, expected);
  }

  // The server's rows decide, not the copy loaded at sign-in. A failed VM save
  // leaves the session copy looking saved:
  reset({ remoteCaseState: { 'its-02': { 'its02-vm-state-v1': { vm: vmState('2027-01-01T10:00:00Z') } } } });
  put(`${SIM}.vm.v1.its-02.${me}`, vmState('2027-01-01T10:00:00Z'));
  put(`${SIM}.vm.v1.its-02.${me}.unsynced`, '2027-01-01T10:00:00Z');
  assert.deepEqual(await save(), []);
  assert.equal(rows['its-02']['its02-vm-state-v1'].vm.savedAt, '2027-01-01T10:00:00Z');
  // Another device saved a Prove It since sign-in:
  reset();
  rows = { 'its-01': { [ID]: { labId: ID, prove: prove('its-01', '2027-01-01T10:00:00Z') } } };
  put(practiceKey('its-01'), practice('its-01'));
  assert.deepEqual(await save(), []);
  assert.ok(rows['its-01'][ID].prove && rows['its-01'][ID].practice, 'both kept');

  // Two devices: A has newer practice work and never signed out. B then saves a
  // Prove It draft in the same module. A's practice is still the newer one.
  const T = Date.parse('2027-01-01T10:00:00Z');
  reset();
  put(practiceKey('its-01'), practice('its-01', { step: 1 }));
  usedSimulator(T);
  assert.deepEqual(await save(), []);
  const onA = [practiceKey('its-01'), practice('its-01', { step: 2 })];
  const serverRows = rows;
  reset();
  rows = serverRows;
  put(proveKey('its-01'), prove('its-01', '2027-01-01T12:00:00Z'));
  usedSimulator(T + 7200000); // device B
  assert.deepEqual(await save(), []);
  assert.equal(rows['its-01'][ID].practiceAt, new Date(T).toISOString(), 'a Prove It save leaves the practice time');
  clearStore();
  put(...onA);
  usedSimulator(T + 3600000); // device A, before B signed out
  restore();
  assert.equal(store().getItem(onA[0]), onA[1], 'A keeps its practice work');
  assert.deepEqual(await save(), []);
  assert.equal(rows['its-01'][ID].practice, onA[1], 'and saves it');
  assert.ok(rows['its-01'][ID].prove);

  // A submit removes only its kind from what the server holds now.
  reset({ remoteCaseState: { 'its-01': { [ID]: { labId: ID, prove: 'old' } } } });
  rows = { 'its-01': { [ID]: { labId: ID, prove: 'newer', guided: 'other device' } } };
  await run(`itsForgetSavedDraft(__user, 'its-01', 'mnt-prove-submit')`);
  assert.deepEqual(rows['its-01'][ID], { labId: ID, guided: 'other device' });

  // Sign-in through the login form restores too.
  reset();
  rows = { 'its-01': { [ID]: { labId: ID, practice: practice('its-01') } } };
  run(`globalThis.__signInDeps = [buildCoreUserFromSession, fetchUserDetails, applyPendingProgressReset];
    fetch = async () => ({ ok: true, async json() { return {}; } });
    mntSupabase.auth.setSession = async () => ({ data: { session: {} }, error: null });
    buildCoreUserFromSession = async () => ({ ...__base });
    applyPendingProgressReset = async () => {};
    fetchUserDetails = async () => ({ remoteCaseState: __details.rows, caseStateLoaded: __details.loaded, latestLabAttemptByKey: {}, labAttemptsLoaded: true });`);
  ctx.__details = { rows: plain(rows), loaded: true };
  assert.equal((await run(`signIn('test', 'x')`)).userId, 'u-1');
  assert.equal(store().getItem(practiceKey('its-01')), practice('its-01'));

  // The saved copies could not be read at sign-in: a fresh start in this browser
  // replaces none of them, even after the rows can be read again.
  clearStore();
  ctx.__details = { rows: {}, loaded: false };
  await run(`signIn('test', 'x')`);
  put(practiceKey('its-01'), practice('its-01', { fresh: true }));
  usedSimulator();
  ctx.__details = { rows: plain(rows), loaded: true };
  await run(`signIn('test', 'x')`); // as a reload would
  assert.deepEqual(await save(), ['Module 1 Practice Tickets']);
  assert.equal(rows['its-01'][ID].practice, practice('its-01'));
  run('[buildCoreUserFromSession, fetchUserDetails, applyPendingProgressReset] = __signInDeps;');

  // A failed read doesn't hold back later work: after a good sign-in that filled
  // the empty browser, or when the browser already had the draft.
  run(`fetchUserDetails = async () => ({ remoteCaseState: __details.rows, caseStateLoaded: __details.loaded, latestLabAttemptByKey: {}, labAttemptsLoaded: true });
    buildCoreUserFromSession = async () => ({ ...__base });
    applyPendingProgressReset = async () => {};`);
  for (const hadDraft of [false, true]) {
    reset();
    rows = { 'its-01': { [ID]: { labId: ID, practice: practice('its-01') } } };
    if (hadDraft) put(practiceKey('its-01'), practice('its-01'));
    ctx.__details = { rows: {}, loaded: false };
    await run(`signIn('test', 'x')`);
    if (!hadDraft) {
      ctx.__details = { rows: plain(rows), loaded: true };
      await run(`signIn('test', 'x')`);
    }
    put(practiceKey('its-01'), practice('its-01', { edited: true }));
    usedSimulator();
    assert.deepEqual(await save(), [], `had draft: ${hadDraft}`);
    assert.equal(rows['its-01'][ID].practice, practice('its-01', { edited: true }));
  }
  run('[buildCoreUserFromSession, fetchUserDetails, applyPendingProgressReset] = __signInDeps;');

  // The button shows it is working, ignores a second click, and is restored.
  reset();
  run(`globalThis.__outs = []; globalThis.__boxes = []; globalThis.__save = itsSaveSimulatorDrafts;
    globalThis.__realSignOut = signOut; signOut = async () => { __outs.push(1); };
    openSignOutWarning = (list) => { __boxes.push([...list]); };
    itsSaveSimulatorDrafts = () => new Promise((resolve) => { globalThis.__finish = resolve; });`);
  const button = { innerHTML: '<b>Sign Out</b>', textContent: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } };
  ctx.__button = button;
  const first = run('requestSignOut(__button, __button)');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(button.textContent, 'Signing Out…');
  assert.equal(button.attrs['aria-busy'], 'true');
  await run('requestSignOut(__button)');
  run(`__finish(['Guided Lab'])`);
  await first;
  assert.equal(button.innerHTML, '<b>Sign Out</b>');
  assert.deepEqual(button.attrs, {});
  assert.deepEqual(plain(run('[__outs.length, __boxes]')), [0, [['Guided Lab']]]);

  // A save that throws still lists the drafts.
  put(practiceKey('its-10'), practice('its-10'));
  run(`__boxes = []; itsSaveSimulatorDrafts = async () => { throw new Error('expected'); };`);
  await run('requestSignOut()');
  assert.deepEqual(plain(run('[__outs.length, __boxes]')), [0, [['Module 2 Practice Tickets']]]);
  run('itsSaveSimulatorDrafts = __save; signOut = __realSignOut;');

  // Coach ids name their module: hd-mNN is its-NN.
  const coaches = fs.readFileSync(path.join(__dirname, '..', 'ui', 'helpdesk-coaches.js'), 'utf8');
  const pairs = [...coaches.matchAll(/id: '(hd-m\d\d[a-z-]*)', module: (\d+)|id: '(hd-m\d\d)',\s*module: (\d+)/g)].map((m) => [m[1] || m[3], Number(m[2] || m[4])]);
  assert.ok(pairs.length >= 12);
  pairs.forEach(([id, number]) => assert.equal(run(`PROGRAMS.find((p) => p.slug === 'it-support').modules[itsCoachModuleKey('${id}')].number`), number, id));

  // 6. #/signout: runs the button's flow once, and leaves no #/signout behind.
  reset();
  run(`globalThis.__calls = []; requestSignOut = async () => { __calls.push(location.hash); routeRenderGeneration += 1; };
    history.replaceState = (s, t, url) => { location.hash = url; };
    loadAccountNames = async () => {}; beginRouteLoading = () => false; location.hash = '#/signout';`);
  run(`render = globalThis.__render;`);
  await run('render()');
  assert.deepEqual(plain(run('__calls')), ['#/portal']);

  console.log('signout-simulator-drafts: all checks passed');
}

main().catch((err) => { process.stderr.write(`${err.stack || err}\n`); process.exit(1); });
