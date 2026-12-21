// Test-account progress reset (portal/app.js): the admin RPC calls, the
// roster flag merge, and the student-side clearing of browser-held progress
// after an admin reset. SQL rules are covered by
// supabase/tests/test_account_progress_reset.sql.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

function freshStores(ctx) {
  // Browser-like Storage: stored keys are own enumerable properties, the
  // methods are not, so Object.keys(localStorage) lists keys as in Chrome.
  vm.runInContext(`(() => {
    const proto = {
      getItem(k) { return Object.prototype.hasOwnProperty.call(this, k) ? this[k] : null; },
      setItem(k, v) { this[k] = String(v); },
      removeItem(k) { delete this[k]; },
    };
    localStorage = Object.create(proto);
    sessionStorage = Object.create(proto);
  })()`, ctx);
  return { local: vm.runInContext('localStorage', ctx), session: vm.runInContext('sessionStorage', ctx) };
}

async function main() {
  const ctx = loadPortal();
  const slug = vm.runInContext('TRACK_CODE_TO_PROGRAM_SLUG', ctx).HDESK;
  assert.equal(slug, 'it-support');
  const user = { userId: 'u-test', trackCode: 'HDESK', username: '9900000022-HDESK', email: 'test@x.local' };
  const other = { userId: 'u-other', trackCode: 'HDESK', username: '9900000023-HDESK', email: 'other@x.local' };
  const anon = vm.runInContext('LabRuntime', ctx).anonymousStudentId(user);
  const otherAnon = vm.runInContext('LabRuntime', ctx).anonymousStudentId(other);

  function seed(local, session) {
    local[`mnt-portal.lab-state.v1.its01-ticket-v1.${anon}`] = '{}';
    local[`mnt-portal.lab-state.v1.its02-vm-build-v1.${anon}`] = '{}';
    local[`mnt-portal.lab-state.v1.its02-vm-build-v1.${otherAnon}`] = '{}';
    // Module 1's old "Lesson 1.1 closed" memory, per student (user id, not the anonymous id).
    local['its01-lesson-closed:u-test'] = '1';
    local['its01-lesson-closed:u-other'] = '1';
    // Simulator keys as ui/helpdesk.js names them: <prefix>.<module or set>.<student id from the launch>.
    local[`defender-lab.helpdesk.prove.v1.its-01.${anon}`] = '{}';
    local[`defender-lab.helpdesk.prove.v1.its-02.${anon}`] = '{}';
    session[`defender-lab.helpdesk.prove.v1.its-02.${anon}`] = '{}';
    local[`defender-lab.helpdesk.practice.v1.its-01.${anon}`] = '{}';
    // Another student's own drafts on the same browser.
    local[`defender-lab.helpdesk.prove.v1.its-02.${otherAnon}`] = '{"other":1}';
    session[`defender-lab.helpdesk.prove.v1.its-02.${otherAnon}`] = '{"other":1}';
    local[`defender-lab.helpdesk.practice.v1.its-01.${otherAnon}`] = '{"other":1}';
    // Shared simulator state (no student id), Help Desk and SOC.
    local['defender-lab.helpdesk.state.v1'] = '{}';
    local['defender-lab.sentinel.rules.created'] = '[]';
    session['defender-lab.helpdesk.practice.student.its-01'] = anon;
    local['mission_next_progress_ext'] = JSON.stringify({ 'guest_learner_its-01': { a: 1 }, 'guest_learner_its-02': { b: 1 } });
    local['mnt.coach.resume'] = JSON.stringify({ id: 'its-03-walkthrough', step: 2, student: anon });
    ctx.saveModuleEngagement(user, {
      openedModules: [`${slug}:its-01`, `${slug}:its-02`, `${slug}:its-12`],
      completedLabs: [`${slug}:its-01:lab-its-01-prove-it`, `${slug}:its-02:lab-its-02-vm-build`],
    });
  }

  // ------------------------------------------------ module reset (its-02)
  let { local, session } = freshStores(ctx);
  seed(local, session);
  ctx.clearLocalProgressForReset(user, ['its-02']);
  assert.ok(local[`mnt-portal.lab-state.v1.its01-ticket-v1.${anon}`], 'its-01 lab state kept');
  assert.ok(local['its01-lesson-closed:u-test'], 'a reset of another module keeps Module 1’s closed-lesson memory');
  assert.equal(local[`mnt-portal.lab-state.v1.its02-vm-build-v1.${anon}`], undefined, 'its-02 lab state cleared');
  assert.ok(local[`mnt-portal.lab-state.v1.its02-vm-build-v1.${otherAnon}`], "another account's lab state on this browser is kept");
  assert.ok(local[`defender-lab.helpdesk.prove.v1.its-01.${anon}`], 'its-01 Prove It state kept');
  assert.equal(local[`defender-lab.helpdesk.prove.v1.its-02.${anon}`], undefined, 'its-02 Prove It state cleared');
  assert.equal(session[`defender-lab.helpdesk.prove.v1.its-02.${anon}`], undefined, 'its-02 session state cleared');
  assert.ok(local[`defender-lab.helpdesk.practice.v1.its-01.${anon}`], 'its-01 practice state kept');
  assert.ok(local[`defender-lab.helpdesk.prove.v1.its-02.${otherAnon}`], "another student's its-02 Prove It draft is kept");
  assert.ok(session[`defender-lab.helpdesk.prove.v1.its-02.${otherAnon}`], "another student's its-02 session draft is kept");
  assert.ok(local['defender-lab.helpdesk.state.v1'] && local['defender-lab.sentinel.rules.created'],
    'shared simulator state that names no module is kept by a module reset');
  assert.deepEqual(Object.keys(JSON.parse(local['mission_next_progress_ext'])), ['guest_learner_its-01'], 'only the its-02 imported-lab bucket cleared');
  const engagement = ctx.loadModuleEngagement(user);
  assert.deepEqual([...engagement.openedModules], [`${slug}:its-01`, `${slug}:its-12`]);
  assert.deepEqual([...engagement.completedLabs], [`${slug}:its-01:lab-its-01-prove-it`]);
  assert.ok(local['mnt.coach.resume'], 'module reset leaves the coach resume marker');

  // ------------------------------------------------ erase all
  ({ local, session } = freshStores(ctx));
  seed(local, session);
  ctx.clearLocalProgressForReset(user, null);
  assert.deepEqual(Object.keys(local).sort(), [
    `defender-lab.helpdesk.practice.v1.its-01.${otherAnon}`,
    `defender-lab.helpdesk.prove.v1.its-02.${otherAnon}`,
    `mnt-portal.lab-state.v1.its02-vm-build-v1.${otherAnon}`,
    'its01-lesson-closed:u-other',
  ].sort(), "erase all clears this account's browser progress and shared state, and keeps only the other student's own");
  assert.deepEqual(Object.keys(session), [`defender-lab.helpdesk.prove.v1.its-02.${otherAnon}`]);
  // A Module 1 reset clears this student's old closed-lesson memory, and only theirs.
  ({ local, session } = freshStores(ctx));
  seed(local, session);
  ctx.clearLocalProgressForReset(user, ['its-01']);
  assert.equal(local['its01-lesson-closed:u-test'], undefined, 'Module 1 reset clears the closed-lesson memory');
  assert.ok(local['its01-lesson-closed:u-other'], "another student's closed-lesson memory is kept");

  // SOC lab ids drop the program prefix (soc-01 -> m01-…): a SOC Module 1 reset
  // must clear them and their unsynced marker, or the next load uploads the
  // old work again (Guided Lab complete, Prove It prefilled after a reset).
  const soc = { userId: 'u-soc', trackCode: 'SOCAN', username: '9900000031-SOCAN', email: 'soc@x.local' };
  const socAnon = vm.runInContext('LabRuntime', ctx).anonymousStudentId(soc);
  ({ local, session } = freshStores(ctx));
  local[`mnt-portal.lab-state.v1.m01-first-soc-alert-v2.${socAnon}`] = '{"completed":true}';
  local[`mnt-portal.lab-state.v1.m01-first-soc-alert-v2.${socAnon}.unsynced`] = '2026-12-01T00:00:00Z';
  local[`mnt-portal.lab-state.v1.m02-trust-path-review-v1.${socAnon}`] = '{}';
  local[`mnt-portal.lab-state.v1.m01-first-soc-alert-v2.${otherAnon}`] = '{}';
  ctx.clearLocalProgressForReset(soc, ['soc-01']);
  const labStateKeys = () => Object.keys(local).filter((k) => k.startsWith('mnt-portal.lab-state.v1.')).sort();
  assert.deepEqual(labStateKeys(), [
    `mnt-portal.lab-state.v1.m01-first-soc-alert-v2.${otherAnon}`,
    `mnt-portal.lab-state.v1.m02-trust-path-review-v1.${socAnon}`,
  ].sort(), 'SOC Module 1 reset clears its lab state and marker, keeps Module 2 and the other student');
  ctx.clearLocalProgressForReset(soc, null);
  assert.deepEqual(labStateKeys(), [`mnt-portal.lab-state.v1.m01-first-soc-alert-v2.${otherAnon}`], 'erase all clears every SOC lab');

  // The coach resume record is cleared only when it is this account's or names no one.
  ({ local, session } = freshStores(ctx));
  local['mnt.coach.resume'] = JSON.stringify({ id: 'its-03-walkthrough', step: 2, student: otherAnon });
  ctx.clearLocalProgressForReset(user, null);
  assert.ok(local['mnt.coach.resume'], "another student's coach resume record is kept");
  local['mnt.coach.resume'] = JSON.stringify({ id: 'its-03-walkthrough', step: 2, student: '' });
  ctx.clearLocalProgressForReset(user, null);
  assert.equal(local['mnt.coach.resume'], undefined, 'a resume record that names no student is cleared');

  // The student id the reset matches is the one every simulator launch sends
  // (student=), so this account's own drafts can never be left behind.
  const launchStudent = (href) => decodeURIComponent((/[?&]student=([^&#]*)/.exec(href) || [])[1] || '');
  const launchIds = [
    ctx.itsProveLaunchHref('its-02', user),
    ctx.its01PracticeTicketsHref(user),
    ctx.itsCoachLaunchHref('its-03-walkthrough', user),
  ].map(launchStudent);
  assert.ok(launchIds.every((id) => /^student-/.test(id)), 'every launch sends a student- id');
  assert.deepEqual(launchIds, [anon, anon, anon], 'Prove It, practice and coach launches send the same id');
  ({ local, session } = freshStores(ctx));
  local[`defender-lab.helpdesk.prove.v1.its-02.${launchIds[0]}`] = '{}';
  local[`defender-lab.helpdesk.practice.v1.its-01.${launchIds[1]}`] = '{}';
  local['mnt.coach.resume'] = JSON.stringify({ id: 'its-03-walkthrough', step: 2, student: launchIds[2] });
  ctx.clearLocalProgressForReset(user, null);
  assert.deepEqual(Object.keys(local), [], 'keys named from the launch ids are all cleared by an erase-all reset');

  // ------------------------------------------------ applied once per reset
  ({ local, session } = freshStores(ctx));
  seed(local, session);
  let resetRow = { progress_reset_at: '2026-11-10T12:00:00+00:00', progress_reset_modules: ['its-02'] };
  ctx.supabaseResponder = (call) => (call.table === 'students' ? { data: resetRow, error: null } : { data: [], error: null });
  await ctx.applyPendingProgressReset(user);
  assert.equal(local[`mnt-portal.lab-state.v1.its02-vm-build-v1.${anon}`], undefined, 'pending reset applied');
  assert.equal(local['mnt-portal.progress-reset-seen.v1.u-test'], resetRow.progress_reset_at, 'marker stored');
  local[`mnt-portal.lab-state.v1.its02-vm-build-v1.${anon}`] = '{"new":"work after the reset"}';
  await ctx.applyPendingProgressReset(user);
  assert.ok(local[`mnt-portal.lab-state.v1.its02-vm-build-v1.${anon}`], 'the same reset is not applied twice');

  // Admins/instructors are never reset; a missing-column DB is a quiet no-op.
  ctx.supabaseCalls.length = 0;
  await ctx.applyPendingProgressReset({ ...user, isAdmin: true });
  assert.equal(ctx.supabaseCalls.length, 0);
  ctx.supabaseResponder = () => ({ data: null, error: { code: '42703', message: 'column students.progress_reset_at does not exist' } });
  await ctx.applyPendingProgressReset({ ...user, userId: 'u-other' });
  assert.equal(local['mnt-portal.progress-reset-seen.v1.u-other'], undefined);

  // ------------------------------------------------ roster flag merge
  const rows = [{ student_id: '9900000022-HDESK' }, { student_id: '9900000023-HDESK' }, { student_id: '9900000024-HDINST' }, { student_id: '9900000025-ADMIN' }];
  ctx.supabaseResponder = () => ({ data: [
    { student_id: '9900000022-HDESK', is_test_account: true, is_admin: false, is_instructor: false },
    { student_id: '9900000023-HDESK', is_test_account: false, is_admin: false, is_instructor: false },
    { student_id: '9900000024-HDINST', is_test_account: false, is_admin: false, is_instructor: true },
    { student_id: '9900000025-ADMIN', is_test_account: false, is_admin: true, is_instructor: false },
  ], error: null });
  await ctx.mergeTestAccountFlags(rows);
  assert.deepEqual(rows.map((r) => r.is_test_account), [true, false, false, false]);
  assert.deepEqual(rows.map((r) => r.is_staff_account), [false, false, true, true], 'admin and instructor rows are staff');
  assert.equal(vm.runInContext('TEST_ACCOUNTS.available', ctx), true);

  // ------------------------------------------------ RPC arguments
  const rpcCalls = [];
  ctx.supabaseRpcResponder = (name, args) => { rpcCalls.push({ name, args }); return { data: { deleted: { module_progress: 2, lab_attempts: 3 } }, error: null }; };
  const row = { student_id: '9900000022-HDESK', user_id: 'u-test', track_code: 'HDESK', program_slug: slug };

  await ctx.resetTestProgressRemote(row, null);
  assert.equal(rpcCalls[0].name, 'admin_reset_test_progress');
  assert.equal(rpcCalls[0].args.p_module_keys, null, 'erase all sends no module list');
  assert.equal(rpcCalls[0].args.p_include_capstone, false);

  await ctx.resetTestProgressRemote(row, ['its-02']);
  assert.deepEqual([...rpcCalls[1].args.p_module_keys], ['its-02']);
  assert.equal(rpcCalls[1].args.p_include_capstone, false);
  const labs = vm.runInContext('LABS', ctx).filter((l) => l.module === 'its-02').map((l) => l.key);
  assert.ok(labs.length > 0 && labs.every((k) => rpcCalls[1].args.p_lab_keys.includes(k)), 'module lab keys from LABS are sent');

  await ctx.resetTestProgressRemote(row, ['its-11', 'its-12']);
  assert.equal(rpcCalls[2].args.p_include_capstone, true, 'selecting the capstone module includes capstone submissions');

  assert.equal(ctx.testResetSummaryText({ deleted: { module_progress: 2, lab_attempts: 3, sim_state: 0 } }), 'Erased 2 module records, 3 lab attempts.');
  assert.equal(ctx.testResetSummaryText({ deleted: {} }), 'There was no saved progress to erase.');

  // ------------------------------------------------ evidence files
  const paths = Array.from({ length: 150 }, (_, i) => `HDESK/u-test/its-02/lab-its-02-vm-build/a/${i}.png`);
  let evidenceArgs = null;
  ctx.supabaseRpcResponder = (name, args) => {
    if (name === 'admin_test_evidence_paths') { evidenceArgs = args; return { data: paths, error: null }; }
    return { data: null, error: null };
  };
  ctx.supabaseCalls.length = 0;
  ctx.supabaseResponder = (call) => (call.op === 'remove' ? { data: call.payload.map((name) => ({ name })), error: null } : { data: [], error: null });
  let evidence = await ctx.removeTestEvidenceFiles(row, ['its-02']);
  assert.deepEqual([...evidenceArgs.p_module_keys], ['its-02'], 'module mode lists only those modules');
  const removes = ctx.supabaseCalls.filter((c) => c.op === 'remove');
  assert.deepEqual([...removes].map((c) => c.table), ['storage:lab-evidence', 'storage:lab-evidence']);
  assert.deepEqual([...removes].map((c) => c.payload.length), [100, 50], 'removed in batches of 100');
  assert.deepEqual({ ...evidence }, { found: 150, removed: 150, error: null });

  await ctx.removeTestEvidenceFiles(row, null);
  assert.equal(evidenceArgs.p_module_keys, null, 'erase all lists every evidence file');

  // A Storage failure part-way is reported, not thrown.
  let batch = 0;
  ctx.supabaseResponder = (call) => (call.op === 'remove'
    ? (batch++ === 0 ? { data: call.payload.map((name) => ({ name })), error: null } : { data: null, error: { message: 'denied' } })
    : { data: [], error: null });
  evidence = await ctx.removeTestEvidenceFiles(row, ['its-02']);
  assert.equal(evidence.removed, 100);
  assert.equal(evidence.error.message, 'denied');
  assert.equal(
    ctx.testResetSummaryText({ deleted: { lab_attempts: 1 }, evidence }),
    'Erased 1 lab attempt, 100 evidence files. Could not delete 50 uploaded evidence files (denied); run Reset Progress again to retry.',
  );
  assert.equal(ctx.testResetSummaryText({ deleted: { module_progress: 1, capstone_reviews: 1, sim_state: 2 } }),
    'Erased 1 module record, 1 capstone review, 2 saved lab environments.', 'one of a kind is singular');
  assert.equal(
    ctx.testResetSummaryText({ deleted: { lab_attempts: 2 }, evidence: { found: 1, removed: 1, error: null } }),
    'Erased 2 lab attempts, 1 evidence file.',
  );

  // ------------------------------------------------ confirm word
  assert.equal(ctx.testResetConfirmed('RESET'), true, 'RESET enables Erase progress');
  assert.equal(ctx.testResetConfirmed(' RESET '), true, 'surrounding spaces are ignored');
  ['reset', 'Reset', 'RESE', 'RESETX', 'RE SET', '', null, undefined, '9900000022-HDESK'].forEach((value) => {
    assert.equal(ctx.testResetConfirmed(value), false, `${JSON.stringify(value)} keeps Erase progress disabled`);
  });

  // ------------------------------------------------ no automatic progress file
  const modalSource = String(vm.runInContext('openTestResetModal', ctx));
  assert.doesNotMatch(modalSource, /downloadStudentSnapshot|buildStudentSnapshotRecord|downloadJsonFile/,
    'the reset no longer downloads a progress file');
  assert.match(modalSource, /TEST_RESET_WARNING/, 'the dialog shows the shared warning');
  assert.doesNotMatch(modalSource, /<input type="radio" name="scope"[^>]*checked/, 'no scope is preselected: the admin must choose');
  assert.match(modalSource, /hasTarget = scope\(\) === 'all' \|\| \(scope\(\) === 'modules' &&/, 'Erase stays disabled until a scope is chosen');
  // Signed out (the Reset Progress button left the page) while the module read ran: no dialog.
  const realDocument = ctx.document;
  let dialogsBuilt = 0;
  ctx.document = { getElementById: () => null, querySelectorAll: () => [], body: realDocument.body,
    createElement: () => { dialogsBuilt += 1; return realDocument.createElement('div'); } };
  ctx.supabaseResponder = () => ({ data: [], error: null });
  const resetTarget = { student_id: '9900000022-HDESK', user_id: 'u-test', track_code: 'HDESK', program_slug: slug };
  try {
    await ctx.openTestResetModal(resetTarget, { isConnected: false, focus() {} }, null);
    assert.equal(dialogsBuilt, 0, 'a roster that went away during the read opens no dialog');
    // The stub page can't finish drawing the dialog; it only has to start.
    await ctx.openTestResetModal(resetTarget, { isConnected: true, focus() {} }, null).catch(() => {});
    assert.equal(dialogsBuilt, 1, 'a roster still on the page opens the dialog');
  } finally {
    ctx.document = realDocument;
  }
  assert.equal(vm.runInContext('TEST_RESET_WARNING', ctx),
    "This can't be undone. To keep a copy first, use Save Progress File on the roster. Uploaded evidence screenshots are deleted too. Progress saved in the student's own browser is cleared the next time they open the portal.");

  // ------------------------------------------------ roster controls
  const resetButton = (html) => (html.match(/<button[^>]*data-admin-reset-progress[^>]*>/) || [null])[0];
  vm.runInContext('TEST_ACCOUNTS.available = true', ctx);
  const testHtml = ctx.testAccountRosterControlsHtml({ student_id: '9900000022-HDESK', is_test_account: true }, false);
  const realHtml = ctx.testAccountRosterControlsHtml({ student_id: '9900000023-HDESK', is_test_account: false }, false);
  const testBtn = resetButton(testHtml);
  const realBtn = resetButton(realHtml);
  assert.ok(testBtn && realBtn, 'every admin roster row has the button, so the checkbox can show it at once');
  assert.ok(!/\shidden[\s>]/.test(testBtn), 'test account: Reset Progress is shown');
  assert.match(realBtn, /\shidden[\s>]/, 'real student: Reset Progress is hidden');
  assert.match(testBtn, /data-admin-reset-progress="9900000022-HDESK"/);
  assert.match(testBtn, /bg-\[#b91c1c\]/, 'solid red background');
  assert.match(testBtn, /text-white/);
  assert.match(testBtn, /hover:bg-\[#991b1b\]/, 'darker red on hover');
  assert.match(testBtn, /focus-visible:ring-2/, 'visible focus ring');
  assert.doesNotMatch(testBtn, /class="[^"]*(?:^|\s)(?:inline-flex|inline-block|flex|block|grid)(?:\s|")/,
    'no display class, which would override the hidden attribute');
  assert.match(testHtml, /data-admin-test-account="9900000022-HDESK" checked/);
  assert.doesNotMatch(realHtml, /data-admin-test-account="9900000023-HDESK" checked/);
  assert.equal(ctx.testAccountRosterControlsHtml({ student_id: '9900000022-HDESK', is_test_account: true }, true), '',
    'instructor dashboard: no test-account controls');
  // The database refuses the flag on staff accounts, so their rows show no checkbox.
  assert.equal(ctx.testAccountRosterControlsHtml({ student_id: '9900000024-HDINST', track_code: 'HDINST', is_staff_account: true }, false), '',
    'instructor row: no test-account controls');
  assert.equal(ctx.testAccountRosterControlsHtml({ student_id: '9900000025-ADMIN', is_staff_account: true }, false), '',
    'admin row (flag only): no test-account controls');
  ['ADMIN', 'SOCANINST', 'HDINST'].forEach((track) => assert.equal(ctx.testAccountRosterControlsHtml({ student_id: `9900000026-${track}`, track_code: track }, false), '',
    `${track} row (track code only): no test-account controls`));
  assert.match(ctx.testAccountRosterControlsHtml({ student_id: '9900000027-SOCAN', track_code: 'SOCAN', is_staff_account: false }, false), /data-admin-test-account="9900000027-SOCAN"/,
    'a SOC student row keeps the checkbox');
  vm.runInContext('TEST_ACCOUNTS.available = false', ctx);
  assert.equal(ctx.testAccountRosterControlsHtml({ student_id: '9900000022-HDESK', is_test_account: true }, false), '',
    'database without the migration: no test-account controls');

  // ------------------------------------------------ ticking "Test account" asks first
  // Runs the real roster change handler from app.js with stubs.
  const appSource = fs.readFileSync(path.join(__dirname, '..', 'portal', 'app.js'), 'utf8');
  const toggleStart = appSource.indexOf("    tableBody.addEventListener('change', async (event) => {\n      const testToggle");
  const toggleEnd = appSource.indexOf("    tableBody.addEventListener('change', async (event) => {\n      const toggle = event.target.closest('[data-admin-enrollment]')");
  assert.ok(toggleStart !== -1 && toggleEnd > toggleStart, 'test-account handler found');
  async function tick({ checked, answer }) {
    const local = loadPortal();
    const studentRow = { student_id: '9900000022-HDESK', is_test_account: !checked };
    const calls = { confirm: [], remote: [], focused: false };
    let handler;
    local.tableBody = { addEventListener: (_type, fn) => { handler = fn; }, querySelector: () => null };
    local.dashboardRows = [studentRow];
    local.confirm = (text) => { calls.confirm.push(text); return answer; };
    local.setTestAccountRemote = async (id, value) => { calls.remote.push(value); return null; };
    local.document = { getElementById: () => null };
    local.CSS = { escape: (s) => s };
    vm.runInContext(appSource.slice(toggleStart, toggleEnd), local);
    const toggle = { checked, disabled: false, getAttribute: () => studentRow.student_id, focus() { calls.focused = true; }, closest: () => null };
    await handler({ target: { closest: (sel) => (sel === '[data-admin-test-account]' ? toggle : null) } });
    return { calls, toggle, studentRow };
  }
  const cancelled = await tick({ checked: true, answer: false });
  assert.equal(cancelled.calls.confirm.length, 1, 'ticking asks for confirmation');
  assert.match(cancelled.calls.confirm[0], /9900000022-HDESK/, 'the question names the student');
  assert.equal(cancelled.toggle.checked, false, 'cancel unticks the box');
  assert.equal(cancelled.calls.focused, true, 'focus goes back to the checkbox');
  assert.deepEqual(cancelled.calls.remote, [], 'cancel saves nothing');
  assert.equal(cancelled.studentRow.is_test_account, false);
  const accepted = await tick({ checked: true, answer: true });
  assert.deepEqual(accepted.calls.remote, [true], 'OK saves the flag');
  assert.equal(accepted.studentRow.is_test_account, true);
  const unticked = await tick({ checked: false, answer: false });
  assert.equal(unticked.calls.confirm.length, 0, 'unticking stays one click');
  assert.deepEqual(unticked.calls.remote, [false]);

  // ------------------------- sign-in through the login form also clears
  // signIn() builds the user itself (no page reload), so it must run the
  // same reset check as buildUserFromSession, before details are read.
  const signInCalls = [];
  const saved = vm.runInContext(`({
    fetch: typeof fetch === 'undefined' ? undefined : fetch,
    setSession: mntSupabase.auth.setSession,
    buildCoreUserFromSession, applyPendingProgressReset, fetchUserDetails,
  })`, ctx);
  ctx.__signInCalls = signInCalls;
  vm.runInContext(`
    fetch = async () => ({ ok: true, json: async () => ({ access_token: 'a', refresh_token: 'r' }) });
    mntSupabase.auth.setSession = async () => ({ data: { session: { user: { id: 'u-test' } } }, error: null });
    buildCoreUserFromSession = async () => { __signInCalls.push('core'); return { userId: 'u-test', trackCode: 'HDESK', isAdmin: false, isInstructor: false }; };
    applyPendingProgressReset = async (core) => { __signInCalls.push('reset:' + core.userId); };
    fetchUserDetails = async () => { __signInCalls.push('details'); return {}; };
  `, ctx);
  try {
    const signedIn = await ctx.signIn('9900000022-HDESK', 'pw');
    assert.equal(signedIn && signedIn.userId, 'u-test');
    assert.deepEqual(signInCalls, ['core', 'reset:u-test', 'details'],
      'signIn() checks for a pending reset after building the user and before reading details');
  } finally {
    ctx.__saved = saved;
    vm.runInContext(`
      if (__saved.fetch !== undefined) fetch = __saved.fetch;
      mntSupabase.auth.setSession = __saved.setSession;
      buildCoreUserFromSession = __saved.buildCoreUserFromSession;
      applyPendingProgressReset = __saved.applyPendingProgressReset;
      fetchUserDetails = __saved.fetchUserDetails;
      _cachedUser = null;
      _cachedUserPromise = null;
    `, ctx);
  }

  console.log('test-account-reset: all checks passed');
}

main().catch((err) => { console.error(err); process.exit(1); });
