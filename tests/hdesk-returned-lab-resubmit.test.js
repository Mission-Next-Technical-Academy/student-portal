// Help Desk: a lab faculty returned for revision can be resubmitted, and a
// resubmission sends exactly one new lab_attempts row.
//
//   - Evidence labs (Module 1's retired validation lab, Module 4 (its-02) Labs 4.9/4.10): an explicit
//     "Resubmit" button, disabled until the student has added or replaced at
//     least one evidence file since the lab was returned.
//   - Guided walkthrough labs (Module 1 Lab 1.5, Module 4 (its-02) Labs 4.11/4.12,
//     Modules 3-11): finishing the walkthrough again resubmits only the
//     returned lab(s); waiting or approved labs send nothing.
//   - Every Help Desk module page shows the instructor's return notes,
//     including Module 12 (notice only).
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);

// The page re-render and the signed-in user are app.js concerns; stub both.
ctx.render = () => {};
let signedIn = null;
ctx.currentUser = async () => signedIn;

const SIM = new URL(run('SIM_ORIGIN')).origin;
const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
// moduleLab(n) is the page for module key its-NN (Help Desk display numbers
// differ from key order: its-10 is Module 2), so look up the key's number.
const moduleLab = (n) => run(`MODULE_LABS['it-support/' + PROGRAMS.find((p) => p.slug === 'it-support').modules['its-${String(n).padStart(2, '0')}'].number]`);
// Saved lab state only loads back with LabRuntime's own labId/student stamp.
const seed = (labId, user, state) => LabRuntime.save(labId, user, { ...LabRuntime.load(labId, user, {}), ...state });
// Sent with the signed-in student's launch id, as the simulator sends it.
// Module 1 saves only a finished HD-2150 (tests/hdesk-m01-guided-lab.test.js).
const M01_FINISHED_WORK = { version: 1, tickets: [{ id: 'HD-2150', status: 'Resolved', console: {
  outcomes: { verified: true, unlocked: true, confirmed: true, comment: true, note: true, code: true } } }] };
// Module 4's Lab 4.20 too: HD-2134 and HD-2300 resolved, Parts C and D done.
const M02_FINISHED_WORK = { version: 1, tickets: [{ id: 'HD-2134', status: 'Resolved' }, { id: 'HD-2300', status: 'Resolved' }], parts: ['C', 'D'] };
// Module 11's Lab 11.15 too: SEC-2135 and SEC-2226 handed off with a note, HD-2232 resolved.
const handedOff = (id) => ({ id, status: 'Escalated', notes: [{ author: 'Student', time: '10:00', text: 'Handed to Security Operations.' }] });
const M11_FINISHED_WORK = { version: 1, tickets: [handedOff('SEC-2135'), handedOff('SEC-2226'), { id: 'HD-2232', status: 'Resolved' }] };
const FINISHED_WORK = { 'hd-m01': M01_FINISHED_WORK, 'hd-m02': M02_FINISHED_WORK, 'hd-m09': M11_FINISHED_WORK };
const coachDone = (id) => ({ data: { type: 'mnt-coach-complete', id, student: vm.runInContext('LabRuntime', ctx).anonymousStudentId(signedIn), ...(FINISHED_WORK[id] ? { work: FINISHED_WORK[id] } : {}) }, origin: SIM });

const SUBMITTED = '2026-10-01T10:00:00Z';
const REVIEWED = '2026-10-02T10:00:00Z';
const waiting = () => ({ completedAt: SUBMITTED, reviewedAt: null, redoRequested: false, supersededAt: null });
const approved = () => ({ ...waiting(), reviewedAt: REVIEWED });
const returned = () => ({ ...waiting(), reviewedAt: REVIEWED, redoRequested: true });
const note = (comment) => [{ item_label: 'Evidence', comment }];
// A picked file as itswReadEvidenceFile returns it (only .file is read), and
// a lab state entry from before files were uploaded when picked (no path).
const file = (name, uploadedAt) => ({ name, sizeLabel: '1.0 KB', uploadedAt, file: { name, size: 1024, type: 'image/png' } });

function hdUser({ attempts = {}, feedback = {} } = {}) {
  return {
    userId: 'user-hdesk',
    email: 'hdesk@test.invalid',
    trackCode: 'HDESK',
    enrollments: [{ programSlug: 'it-support', status: 'active', accessMode: 'full' }],
    remoteModuleProgress: {},
    remoteVerifiedModuleProgress: {},
    remoteModuleDetail: {},
    latestLabAttemptByKey: attempts,
    openLabRedoFeedbackByLabKey: feedback,
    openLabRedosByModuleKey: {},
  };
}

function fresh(user) {
  ctx.supabaseCalls.length = 0;
  ctx.localStorage.clear();
  signedIn = user;
}

const inserts = (labKey) => ctx.supabaseCalls.filter((c) => c.table === 'lab_attempts' && c.op === 'insert'
  && (!labKey || c.payload.lab_key === labKey));
const resubmitButton = (html, labKey) => (new RegExp(`<button[^>]*data-its-resubmit="${labKey}"[^>]*>`).exec(html) || [null])[0];
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/* ------------------------------------------------ Module 4 (its-02), Lab 4.18 (evidence) */

const LAB21 = 'lab-its-02-vm-build';
const LAB22 = 'lab-its-02-vm-snapshot-server';
const LAB23 = 'lab-its-02-device-manager';
const LAB24 = 'lab-its-02-print-spooler';
const ITS02_STATE_ID = 'its02-lab-state-v1';
const lab21Done = () => ({
  evDesktop: file('desktop.png', SUBMITTED), evVmSettings: file('settings.png', SUBMITTED), lab21Complete: true,
  evSnapshot: null, evPing1: null, evPing2: null, lab22Complete: false, consoleStarted: false, consoleCompleted: false,
});

async function testReturnedEvidenceLabResubmitsOnce() {
  const user = hdUser({ attempts: { [LAB21]: returned() }, feedback: { [LAB21]: note('Show the RAM setting in the screenshot.') } });
  fresh(user);
  seed(ITS02_STATE_ID, user, lab21Done());

  let html = moduleLab(2).view(user, HD);
  assert.match(html, /Show the RAM setting in the screenshot\./, 'the return note is on the Module 2 page');
  const before = resubmitButton(html, LAB21);
  assert.ok(before, 'a returned Lab 4.18 shows a Resubmit button');
  assert.match(before, /disabled/, 'Resubmit is disabled until a file is added or replaced');

  // No new file since the return: the button does nothing.
  await run('its02ResubmitLab')(LAB21);
  assert.equal(inserts().length, 0, 'no new file -> no save');

  // Replacing a file alone never resubmits.
  await run('its02AddEvidence')('its02-ev-desktop', file('desktop-v2.png', '2026-10-03T09:00:00Z'));
  await settle();
  assert.equal(inserts().length, 0, 'uploading a file does not resubmit by itself');

  // The earlier files belong to the returned attempt, so a resubmission
  // needs every file added again, not just the replaced one.
  html = moduleLab(2).view(user, HD);
  assert.match(resubmitButton(html, LAB21), /disabled/, 'disabled until every file is added again');
  await run('its02AddEvidence')('its02-ev-vmsettings', file('settings.png', '2026-10-03T09:00:00Z'));

  html = moduleLab(2).view(user, HD);
  assert.doesNotMatch(resubmitButton(html, LAB21), /disabled/, 'Resubmit is enabled after a replaced file');

  // Two quick presses send one attempt.
  await Promise.all([run('its02ResubmitLab')(LAB21), run('its02ResubmitLab')(LAB21)]);
  assert.equal(inserts(LAB21).length, 1, 'exactly one new attempt for Lab 4.18');
  assert.equal(inserts().length, 1, 'no other lab is submitted');
  assert.equal(inserts(LAB21)[0].payload.state, 'complete');

  // Afterwards the lab is waiting on faculty: no notice, no button, no more saves.
  html = moduleLab(2).view(user, HD);
  assert.equal(resubmitButton(html, LAB21), null, 'no Resubmit button once resubmitted');
  assert.doesNotMatch(html, /Show the RAM setting in the screenshot\./, 'the return note clears after resubmitting');
  await run('its02ResubmitLab')(LAB21);
  assert.equal(inserts(LAB21).length, 1, 'still exactly one attempt');
}

async function testReturnedEvidenceLabWithNewFileAfterReturn() {
  // A file added (not replaced) after the return also enables Resubmit: the
  // student was missing the VM settings screenshot on this device.
  const user = hdUser({ attempts: { [LAB21]: returned() } });
  fresh(user);
  seed(ITS02_STATE_ID, user, { ...lab21Done(), evVmSettings: null, lab21Complete: false });
  let html = moduleLab(2).view(user, HD);
  assert.match(resubmitButton(html, LAB21), /disabled/, 'disabled while a required file is missing');
  await run('its02AddEvidence')('its02-ev-vmsettings', file('settings-v2.png', '2026-10-03T09:00:00Z'));
  // The desktop screenshot from before the return must be added again
  // too: a resubmission has its own full set of files.
  await run('its02AddEvidence')('its02-ev-desktop', file('desktop.png', '2026-10-03T09:00:00Z'));
  await settle();
  assert.equal(inserts().length, 0, 'completing the evidence set does not auto-submit a returned lab');
  html = moduleLab(2).view(user, HD);
  assert.doesNotMatch(resubmitButton(html, LAB21), /disabled/);
  await run('its02ResubmitLab')(LAB21);
  assert.equal(inserts(LAB21).length, 1);
}

async function testWaitingOrApprovedEvidenceLabCannotResubmit() {
  for (const [name, attempt] of [['waiting', waiting()], ['approved', approved()]]) {
    const user = hdUser({ attempts: { [LAB21]: attempt } });
    fresh(user);
    seed(ITS02_STATE_ID, user, lab21Done());
    const html = moduleLab(2).view(user, HD);
    assert.equal(resubmitButton(html, LAB21), null, `${name}: no Resubmit button`);
    await run('its02AddEvidence')('its02-ev-desktop', file('desktop-v2.png', '2026-10-03T09:00:00Z'));
    await run('its02ResubmitLab')(LAB21);
    assert.equal(inserts().length, 0, `${name}: no new attempt`);
  }
}

async function testFirstSubmissionUsesSubmitButton() {
  // Never submitted: adding both files sends nothing; Submit Lab 4.18 sends
  // one attempt, the same explicit pattern as Resubmit.
  const user = hdUser();
  fresh(user);
  moduleLab(2).view(user, HD);
  await run('its02AddEvidence')('its02-ev-desktop', file('desktop.png', SUBMITTED));
  await run('its02AddEvidence')('its02-ev-vmsettings', file('settings.png', SUBMITTED));
  await settle();
  assert.equal(inserts().length, 0, 'adding files never submits');
  await run('its02SubmitLab')(LAB21);
  assert.equal(inserts(LAB21).length, 1, 'Submit Lab 4.18 sends one attempt');
  assert.equal(resubmitButton(moduleLab(2).view(user, HD), LAB21), null, 'no Resubmit button for a first submission');
}

// Module Home's summary is redrawn after each saved submit or resubmit of
// Lab 4.18 or 4.10, never after a failed write (2026-12-17).
async function testEvidenceSubmitRefreshesHome() {
  run('var homeRefreshes = 0; var realRefreshHome = its02Learn.refreshHome; its02Learn.refreshHome = () => { homeRefreshes += 1; }');
  try {
    // A failed write leaves Module Home as it was.
    let user = hdUser();
    fresh(user);
    moduleLab(2).view(user, HD);
    await run('its02AddEvidence')('its02-ev-desktop', file('desktop.png', SUBMITTED));
    await run('its02AddEvidence')('its02-ev-vmsettings', file('settings.png', SUBMITTED));
    await settle();
    ctx.supabaseResponder = (call) => (call.table === 'lab_attempts' && call.op === 'insert' ? { data: null, error: { message: 'network' } } : { data: null, error: null });
    assert.equal(await run('its02SubmitLab')(LAB21), false);
    assert.equal(run('homeRefreshes'), 0, 'no refresh after a failed submit');
    // A saved first submit refreshes it once.
    ctx.supabaseResponder = () => ({ data: null, error: null });
    assert.ok(await run('its02SubmitLab')(LAB21));
    assert.equal(run('homeRefreshes'), 1, 'one refresh after a saved submit');
    // A saved resubmit of a returned lab refreshes it too.
    user = hdUser({ attempts: { [LAB21]: returned() } });
    fresh(user);
    seed(ITS02_STATE_ID, user, lab21Done());
    moduleLab(2).view(user, HD);
    await run('its02AddEvidence')('its02-ev-desktop', file('desktop-v2.png', '2026-10-03T09:00:00Z'));
    await run('its02AddEvidence')('its02-ev-vmsettings', file('settings.png', '2026-10-03T09:00:00Z'));
    await settle();
    run('homeRefreshes = 0');
    assert.equal(await run('its02ResubmitLab')(LAB21), true);
    assert.equal(run('homeRefreshes'), 1, 'one refresh after a saved resubmit');
  } finally {
    run('its02Learn.refreshHome = realRefreshHome');
  }
}

/* -------------------------------------- Module 4 (its-02), Labs 4.20/4.21 (walkthrough) */

async function testWalkthroughResubmitsOnlyReturnedLab() {
  const user = hdUser({ attempts: { [LAB23]: returned(), [LAB24]: approved() }, feedback: { [LAB23]: note('Restart the spooler before clearing the queue.') } });
  fresh(user);
  seed(ITS02_STATE_ID, user, { ...lab21Done(), consoleStarted: true, consoleCompleted: true });
  const html = moduleLab(2).view(user, HD);
  assert.match(html, /Restart the spooler before clearing the queue\./, 'walkthrough return note shown');
  assert.match(html, /Redo the walkthrough/, 'launch button invites a redo');

  // The simulator can post its completion twice; still one attempt.
  await Promise.all([run('its02ReceiveCoachCompletion')(coachDone('hd-m02')), run('its02ReceiveCoachCompletion')(coachDone('hd-m02'))]);
  assert.equal(inserts(LAB23).length, 1, 'the returned lab is resubmitted once');
  assert.equal(inserts(LAB24).length, 0, 'the approved lab is not resubmitted');
}

/* ------------------------------------------ Modules 3-11 (walkthrough labs) */

// Module 11 (key its-09), Lab 11.15, is the example walkthrough lab.
async function testModuleElevenWalkthroughResubmit() {
  const LAB = 'lab-its-09-security-incidents';
  const user = hdUser({ attempts: { [LAB]: returned() }, feedback: { [LAB]: note('Check the sender address before you escalate the message.') } });
  fresh(user);
  seed('its09-page-v1', user, { consoleStarted: true, consoleCompleted: true });
  let html = moduleLab(9).view(user, HD);
  assert.match(html, /Check the sender address before you escalate the message\./, 'Module 11 shows the return note');
  assert.match(html, /Redo the walkthrough/);

  await moduleLab(9).onMessage(coachDone('hd-m09'));
  assert.equal(inserts(LAB).length, 1, 'finishing again resubmits once');
  await moduleLab(9).onMessage(coachDone('hd-m09'));
  assert.equal(inserts(LAB).length, 1, 'finishing while waiting on faculty sends nothing');

  html = moduleLab(9).view(user, HD);
  assert.doesNotMatch(html, /Check the sender address before you escalate the message\./, 'note clears after resubmitting');
  assert.doesNotMatch(html, /Redo the walkthrough/);

  // Every Modules 3-11 page shows its own return note.
  for (let n = 3; n <= 11; n += 1) {
    const key = `its-${String(n).padStart(2, '0')}`;
    const labKeys = run('LABS').filter((l) => l.module === key).map((l) => l.key);
    const u = hdUser({ attempts: Object.fromEntries(labKeys.map((k) => [k, returned()])), feedback: Object.fromEntries(labKeys.map((k) => [k, note(`Note for ${key}`)])) });
    fresh(u);
    assert.match(moduleLab(n).view(u, HD), new RegExp(`Note for ${key}`), `Module ${n} shows its return note`);
  }
}

async function testNoNoticeWhenNothingReturned() {
  for (const n of [1, 2, 3, 12]) {
    const user = hdUser();
    fresh(user);
    assert.doesNotMatch(moduleLab(n).view(user, HD), /Returned for revision/, `Module ${n}: no notice without a return`);
  }
}

/* ------------------------------------------------------------------ Module 1 */

async function testModuleOne() {
  const LAB1 = 'lab-its-01-lms-validation';
  const LAB2 = 'lab-its-01-ticket-triage';
  const user = hdUser({ attempts: { [LAB1]: returned(), [LAB2]: returned() }, feedback: { [LAB1]: note('Upload the sandbox screenshot, not the LMS one.'), [LAB2]: note('Unlock the account before resetting.') } });
  fresh(user);
  // Start Here is done (the module's labs are open); the old validation lab is retired.
  const version = run('ITS01_AUP_VERSION');
  seed('its01-lms-validation-v1', user, { aupReadVersion: version, aupAcknowledged: true, aupVersion: version, orientationCheckCompleted: true, consoleStarted: true, consoleCompleted: true });
  const html = moduleLab(1).view(user, HD);
  assert.match(html, /Unlock the account before resetting\./);
  // The old validation lab is off the page: an old returned attempt shows no notice and no Resubmit.
  assert.doesNotMatch(html, /Upload the sandbox screenshot/);
  assert.equal(resubmitButton(html, LAB1), null);

  await moduleLab(1).onMessage(coachDone('hd-m01'));
  await moduleLab(1).onMessage(coachDone('hd-m01'));
  assert.equal(inserts(LAB2).length, 1, 'Lab 1.5: exactly one new attempt');
  assert.equal(inserts(LAB1).length, 0, 'nothing is ever saved for the old validation lab');
}

/* ------------------------------------------------------------------ Module 12 */

async function testModuleTwelveNotice() {
  const LAB = 'lab-its-12-capstone';
  const user = hdUser({ attempts: { [LAB]: returned() }, feedback: { [LAB]: note('Escalate the phishing ticket <first>.') } });
  fresh(user);
  // As on Modules 1 to 11 (2026-12-30): Module Home marks the capstone
  // Returned, and the notice with the notes is on the capstone's own screen.
  const M = run('its12Learn');
  Object.assign(M, { loadedFor: null, player: null, screen: null });
  assert.match(moduleLab(12).view(user, HD), /data-hdl-go="its12-capstone"[\s\S]*?<span class="hdl-chip">Returned</);
  M.screen = 'prove';
  const html = moduleLab(12).view(user, HD);
  M.screen = null;
  assert.match(html, /Returned for revision/, 'Module 12 shows the return notice');
  assert.match(html, /Escalate the phishing ticket &lt;first&gt;\./, 'notes are HTML-escaped');
}

(async () => {
  const tests = [
    testReturnedEvidenceLabResubmitsOnce,
    testReturnedEvidenceLabWithNewFileAfterReturn,
    testWaitingOrApprovedEvidenceLabCannotResubmit,
    testFirstSubmissionUsesSubmitButton,
    testEvidenceSubmitRefreshesHome,
    testWalkthroughResubmitsOnlyReturnedLab,
    testModuleElevenWalkthroughResubmit,
    testNoNoticeWhenNothingReturned,
    testModuleOne,
    testModuleTwelveNotice,
  ];
  let failed = 0;
  for (const test of tests) {
    try {
      await test();
      console.log(`ok   ${test.name}`);
    } catch (err) {
      failed += 1;
      console.log(`FAIL ${test.name}\n     ${String(err && err.message).split('\n')[0]}`);
    }
  }
  if (failed) {
    console.log(`${failed} of ${tests.length} failed`);
    process.exit(1);
  }
  console.log(`all ${tests.length} passed`);
})();
