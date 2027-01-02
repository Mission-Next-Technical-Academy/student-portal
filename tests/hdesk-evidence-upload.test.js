// Help Desk evidence labs keep their files in the private 'lab-evidence'
// bucket from the moment a file is picked:
//
//   - Only PNG, JPEG or WebP up to 10 MB is accepted, with a clear message.
//   - A refused pick removes that field's earlier file, so the old screenshot
//     can't be submitted in its place, and never counts as a replacement.
//   - A picked file uploads at once to the lab's draft folder
//     <track>/<user>/<module>/<lab>/<draft id>/<field>.<ext>. The lab's state
//     (module_progress.case_state) keeps the draft id and each file's name,
//     size, time and path, never its bytes, so another browser shows the
//     file as added and can open and submit it.
//   - A replacement is delete, then add: nothing stored is ever changed.
//   - A failed upload shows on the tile with Try Again, keeps Submit off and
//     is listed in the Sign Out box.
//   - Submit uploads nothing: it checks that Storage holds every file, then
//     inserts the attempt with the draft id and result.evidence_files. score
//     stays 100. A refused insert keeps the draft files for another try.
//   - While Submit runs, or a file is saving or being removed, that picker
//     is off. An upload that ends after sign-out saves nothing.
//   - Two quick presses send one attempt.
//   - The files show as "Uploaded" only after the attempt is saved.
//   - After an attempt exists the old draft no longer counts: a returned lab
//     needs its own full set in a new folder.
//   - No Help Desk status, readiness or display for Labs 1.2 and 2.x reads
//     consoleCompleted (the coach Finish handlers still save it in this
//     browser only).
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);

ctx.render = () => {};
let signedIn = null;
ctx.currentUser = async () => signedIn;

const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
// moduleLab(n) is the page for module key its-NN (Help Desk display numbers
// differ from key order: its-10 is Module 2), so look up the key's number.
const moduleLab = (n) => run(`MODULE_LABS['it-support/' + PROGRAMS.find((p) => p.slug === 'it-support').modules['its-${String(n).padStart(2, '0')}'].number]`);
const seed = (labId, user, state) => LabRuntime.save(labId, user, { ...LabRuntime.load(labId, user, {}), ...state });

const LAB21 = 'lab-its-02-vm-build';
const BUCKET = 'storage:lab-evidence';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function hdUser(attempts = {}) {
  return {
    userId: '5b0e8f2c-1111-4222-8333-944455556666',
    email: 'hdesk@test.invalid',
    trackCode: 'HDESK',
    enrollments: [{ programSlug: 'it-support', status: 'active', accessMode: 'full' }],
    remoteModuleProgress: {},
    remoteVerifiedModuleProgress: {},
    remoteModuleDetail: {},
    latestLabAttemptByKey: attempts,
    openLabRedoFeedbackByLabKey: {},
    openLabRedosByModuleKey: {},
  };
}

// A new page load on a cleared browser: no storage, no picked files.
function fresh(user) {
  ctx.supabaseCalls.length = 0;
  ctx.supabaseResponder = () => ({ data: null, error: null });
  ctx.localStorage.clear();
  run('itswPickedFiles.clear(); itswEvidenceErrors.clear(); itswUploads.clear(); itsUploadedEvidence.clear(); itsLabSubmitFailures.clear()');
  signedIn = user;
}

const pick = (name, type = 'image/png', size = 2048) => ({ files: [{ name, type, size }] });
const choose = (moduleAdd, inputId, input) => run(moduleAdd)(inputId, run('itswReadEvidenceFile')(input));
// Values made inside the portal's vm context compare by structure only after a JSON round trip.
const plain = (value) => JSON.parse(JSON.stringify(value));
const calls = (table, op) => ctx.supabaseCalls.filter((c) => c.table === table && (!op || c.op === op));
// Waits for a stubbed call to start; fails instead of hanging if it never does.
async function until(ready) {
  for (let i = 0; i < 200 && !ready(); i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
  assert.ok(ready(), 'the expected call never started');
}
// Storage calls that add or remove a file (Submit's check only lists).
const writes = () => calls(BUCKET).filter((c) => c.op !== 'list');
const inserts = (labKey) => calls('lab_attempts', 'insert').filter((c) => !labKey || c.payload.lab_key === labKey);
const statusLine = (html, labKey) => (new RegExp(`data-its-lab-status="${labKey}"[^>]*>[\\s\\S]*?<span>([\\s\\S]*?)</span>`).exec(html) || [null, null])[1];
const section = (html, id) => {
  const start = html.indexOf(`id="${id}"`);
  assert.ok(start >= 0, `section ${id}`);
  return html.slice(start, html.indexOf('</section>', start));
};

// Resolves once both files are stored (or refused).
async function chooseLab21() {
  await choose('its02AddEvidence', 'its02-ev-desktop', pick('desktop.png'));
  await choose('its02AddEvidence', 'its02-ev-vmsettings', pick('settings.jpg', 'image/jpeg', 4096));
}
const lab2State = (user) => LabRuntime.load('its02-lab-state-v1', user, {});
const draftFolder = (user) => `HDESK/${user.userId}/its-02/${LAB21}/${lab2State(user).evidenceDraft[LAB21].id}`;
const submitButton = (html, labKey) => (new RegExp(`<button[^>]*data-its-submit="${labKey}"[^>]*>`).exec(html) || [null])[0];
const tile = (html, id) => {
  const start = html.indexOf(`data-itsw-evidence="${id}"`);
  assert.ok(start >= 0, `tile ${id}`);
  const next = html.indexOf('data-itsw-evidence="', start + 1);
  return html.slice(start, next >= 0 ? next : html.indexOf('</section>', start));
};
const RETURNED = { completedAt: '2026-10-01T10:00:00Z', reviewedAt: '2026-10-02T10:00:00Z', redoRequested: true, supersededAt: null };

// The simulator replaced the screenshot upload: a student with no files and
// nothing returned sees no upload box on either VM lab.
async function testFreshStudentGetsNoUploadBox() {
  const user = hdUser();
  fresh(user);
  const html = moduleLab(2).view(user, HD);
  assert.doesNotMatch(html, /its02-older-evidence/, 'no upload box');
  assert.doesNotMatch(html, /id="its02-ev-(desktop|vmsettings|snapshot|ping1|ping2)"/, 'no upload tiles');
  assert.equal(submitButton(html, LAB21), null, 'no Submit button');

  // One file picked, then a refused replacement empties the field: the box
  // and the refusal message stay so the student can pick again.
  await choose('its02AddEvidence', 'its02-ev-desktop', pick('desktop.png'));
  await choose('its02AddEvidence', 'its02-ev-desktop', pick('photo.heic', 'image/heic'));
  const after = moduleLab(2).view(user, HD);
  assert.match(after, /its02-older-evidence/, 'the box stays after a refused pick');
  assert.match(section(after, 'its02-lab-2-1'), /“photo\.heic” wasn’t added/);
}

async function testRefusesWrongTypeAndSize() {
  const user = hdUser();
  fresh(user);
  moduleLab(2).view(user, HD);

  await choose('its02AddEvidence', 'its02-ev-desktop', pick('desktop.gif', 'image/gif'));
  let html = moduleLab(2).view(user, HD);
  assert.match(section(html, 'its02-lab-2-1'), /“desktop\.gif” wasn’t added: it isn’t a PNG, JPEG or WebP image\. Only PNG, JPEG or WebP up to 10 MB is accepted\. Choose a file again\./);
  assert.doesNotMatch(section(html, 'its02-lab-2-1'), /earlier file/, 'no earlier file to mention');
  assert.match(section(html, 'its02-lab-2-1'), /Not uploaded yet/, 'a refused file is not added');
  assert.ok(!lab2State(user).evDesktop, 'nothing saved for a refused file');

  await choose('its02AddEvidence', 'its02-ev-desktop', pick('desktop.svg', 'image/svg+xml'));
  html = moduleLab(2).view(user, HD);
  assert.match(section(html, 'its02-lab-2-1'), /“desktop\.svg” wasn’t added: it isn’t a PNG, JPEG or WebP image/, 'SVG is refused');

  await choose('its02AddEvidence', 'its02-ev-desktop', pick('huge.png', 'image/png', 10 * 1024 * 1024 + 1));
  html = moduleLab(2).view(user, HD);
  assert.match(section(html, 'its02-lab-2-1'), /“huge\.png” wasn’t added: it is 10\.0 MB\. Only PNG, JPEG or WebP up to 10 MB is accepted\./);
  assert.equal(calls(BUCKET).length, 0, 'a refused file is never sent');

  await choose('its02AddEvidence', 'its02-ev-desktop', pick('ok.webp', 'image/webp', 10 * 1024 * 1024));
  html = moduleLab(2).view(user, HD);
  assert.doesNotMatch(section(html, 'its02-lab-2-1'), /wasn’t added/, 'the message clears once a good file is chosen');
  assert.match(section(html, 'its02-lab-2-1'), /<strong>Added<\/strong> — ok\.webp/);
  assert.match(html, /accept="image\/png,image\/jpeg,image\/webp"/, 'the picker offers only the allowed types');
  assert.equal(calls(BUCKET, 'upload').length, 1, 'the accepted file is uploaded');
}

async function testRefusedReplacementRemovesTheEarlierFile() {
  const user = hdUser();
  fresh(user);
  moduleLab(2).view(user, HD);
  await chooseLab21();
  let html = moduleLab(2).view(user, HD);
  assert.match(html, /data-its-submit="lab-its-02-vm-build"/, 'ready with both files');
  const stored = lab2State(user).evDesktop.path;
  ctx.supabaseCalls.length = 0;

  await choose('its02AddEvidence', 'its02-ev-desktop', pick('photo.heic', 'image/heic'));
  html = moduleLab(2).view(user, HD);
  assert.match(section(html, 'its02-lab-2-1'), /“photo\.heic” wasn’t added: it isn’t a PNG, JPEG or WebP image\. Only PNG, JPEG or WebP up to 10 MB is accepted\. Your earlier file was removed\. Choose a file again\./);
  assert.doesNotMatch(section(html, 'its02-lab-2-1'), /Added<\/strong> — desktop\.png/, 'the earlier file is no longer shown');
  assert.doesNotMatch(html, /data-its-submit="lab-its-02-vm-build"/, 'not ready after a refused replacement');
  assert.equal(statusLine(html, LAB21), 'Finish Lab 4.18 in the simulator to complete this lab.');
  assert.ok(!lab2State(user).evDesktop, 'the earlier file is gone from the saved state');
  assert.equal(await run('its02SubmitLab')(LAB21), false, 'Submit does nothing');
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(plain(calls(BUCKET).map((c) => [c.op, c.payload])), [['remove', [stored]]], 'the earlier draft file is removed from the account');
  assert.equal(inserts().length, 0, 'nothing recorded');

  // A valid pick makes the lab ready again.
  await choose('its02AddEvidence', 'its02-ev-desktop', pick('desktop-v2.png'));
  html = moduleLab(2).view(user, HD);
  assert.doesNotMatch(section(html, 'its02-lab-2-1'), /wasn’t added/);
  assert.match(html, /data-its-submit="lab-its-02-vm-build"/, 'ready again after a valid pick');
  assert.equal(await run('its02SubmitLab')(LAB21), true);
  assert.deepEqual(plain(inserts(LAB21)[0].payload.result.evidence_files.map((file) => file.name)), ['desktop-v2.png', 'settings.jpg'], 'the new file is the one submitted');
}

async function testRefusedPickKeepsResubmitOff() {
  const user = hdUser({ [LAB21]: RETURNED });
  fresh(user);
  seed('its02-lab-state-v1', user, { evDesktop: { name: 'old.png', sizeLabel: '1.0 KB', uploadedAt: '2026-10-01T09:00:00Z' }, evVmSettings: { name: 'old2.png', sizeLabel: '1.0 KB', uploadedAt: '2026-10-01T09:00:00Z' } });
  moduleLab(2).view(user, HD);
  const resubmit = (html) => (/<button[^>]*data-its-resubmit="lab-its-02-vm-build"[^>]*>/.exec(html) || [''])[0];

  // A refused pick alone is not "a file was replaced".
  await choose('its02AddEvidence', 'its02-ev-desktop', pick('photo.heic', 'image/heic'));
  let html = moduleLab(2).view(user, HD);
  assert.match(resubmit(html), /disabled/, 'Resubmit stays off after a refused pick');
  assert.match(section(html, 'its02-lab-2-1'), /Your earlier file was removed\./);

  // Another file validly replaced: still off while the refused field is empty.
  await choose('its02AddEvidence', 'its02-ev-vmsettings', pick('settings-v2.png'));
  html = moduleLab(2).view(user, HD);
  assert.match(resubmit(html), /disabled/, 'still off while a field is empty after a refused pick');
  assert.equal(await run('its02ResubmitLab')(LAB21), false);
  assert.equal(inserts().length, 0);

  await choose('its02AddEvidence', 'its02-ev-desktop', pick('desktop-v2.png'));
  html = moduleLab(2).view(user, HD);
  assert.doesNotMatch(resubmit(html), /disabled/, 'on once every field has a valid file');
}

async function testSavedStateKeepsNoFileBytes() {
  const user = hdUser();
  fresh(user);
  moduleLab(2).view(user, HD);
  await chooseLab21();
  const saved = lab2State(user);
  assert.deepEqual(Object.keys(saved.evDesktop).sort(), ['name', 'path', 'size', 'sizeLabel', 'type', 'uploadedAt']);
  assert.deepEqual(plain(saved.evDesktop), { ...plain(saved.evDesktop), name: 'desktop.png', size: 2048, type: 'image/png', path: `${draftFolder(user)}/evDesktop.png` });
  assert.equal(run('itswPickedFiles.size'), 0, 'a stored file leaves page memory');
}

async function testPickUploadsAndSubmitInsertsWithTheDraftId() {
  const user = hdUser();
  fresh(user);
  moduleLab(2).view(user, HD);

  // While the upload runs the tile says so, its picker is off, and there is no Submit.
  let release;
  ctx.supabaseResponder = (call) => (call.table === BUCKET && call.op === 'upload'
    ? new Promise((resolve) => { release = () => resolve({ data: null, error: null }); }) : { data: null, error: null });
  const first = choose('its02AddEvidence', 'its02-ev-desktop', pick('desktop.png'));
  await new Promise((resolve) => setTimeout(resolve, 0));
  let html = moduleLab(2).view(user, HD);
  assert.match(tile(html, 'its02-ev-desktop'), /Saving “desktop\.png” to your account…/);
  assert.match(tile(html, 'its02-ev-desktop'), /<input type="file"[^>]* disabled/);
  assert.deepEqual(plain(run('itswUnsavedEvidence')(user)), ['Screenshot: Finished Windows desktop'], 'a running upload is not saved yet');
  release();
  assert.equal(await first, true);
  ctx.supabaseResponder = () => ({ data: null, error: null });
  await choose('its02AddEvidence', 'its02-ev-vmsettings', pick('settings.jpg', 'image/jpeg', 4096));

  const folder = draftFolder(user);
  assert.match(folder.split('/').pop(), UUID, 'the draft folder id is a UUID');
  // Nobody may change a stored file: each pick is delete, then add.
  assert.deepEqual(plain(calls(BUCKET).map((c) => [c.op, c.op === 'upload' ? c.payload.path : c.payload])), [
    ['remove', [`${folder}/evDesktop.png`]], ['upload', `${folder}/evDesktop.png`],
    ['remove', [`${folder}/evVmSettings.jpg`]], ['upload', `${folder}/evVmSettings.jpg`],
  ]);
  assert.deepEqual(plain(calls(BUCKET, 'upload').map((c) => c.options)), [{ contentType: 'image/png', upsert: false }, { contentType: 'image/jpeg', upsert: false }]);
  html = moduleLab(2).view(user, HD);
  assert.match(tile(html, 'its02-ev-desktop'), /<strong>Added<\/strong> — desktop\.png/);
  assert.ok(tile(html, 'its02-ev-desktop').includes(`data-its-evidence-open="${folder}/evDesktop.png"`), 'the student can open the stored file');
  assert.equal(inserts().length, 0, 'adding files never submits');
  assert.deepEqual(plain(run('itswUnsavedEvidence')(user)), [], 'nothing unsaved once stored');

  // Replacing with another type removes the old object as well.
  await choose('its02AddEvidence', 'its02-ev-desktop', pick('desktop.webp', 'image/webp'));
  assert.deepEqual(plain(calls(BUCKET, 'remove').pop().payload), [`${folder}/evDesktop.webp`, `${folder}/evDesktop.png`]);
  assert.equal(draftFolder(user), folder, 'the lab keeps one draft folder');

  const before = writes().length;
  assert.equal(await run('its02SubmitLab')(LAB21), true);
  assert.equal(writes().length, before, 'Submit uploads and removes nothing');
  assert.deepEqual(plain(calls(BUCKET, 'list').map((c) => c.payload.folder)), [folder], 'Submit checks the draft folder first');
  const [insert] = inserts(LAB21);
  assert.equal(insert.payload.id, folder.split('/').pop(), 'the attempt carries the draft folder id');
  assert.equal(insert.payload.score, 100, 'the score is unchanged');
  assert.equal(insert.payload.state, 'complete');
  assert.equal(insert.payload.result.evidence, 2, 'the existing count stays');
  assert.deepEqual(plain(insert.payload.result.evidence_files), [
    { field: 'evDesktop', label: 'Finished Windows desktop', path: `${folder}/evDesktop.webp`, name: 'desktop.webp', size: 2048, type: 'image/webp' },
    { field: 'evVmSettings', label: 'VM settings summary', path: `${folder}/evVmSettings.jpg`, name: 'settings.jpg', size: 4096, type: 'image/jpeg' },
  ]);

  html = moduleLab(2).view(user, HD);
  // Practice It since Module 4's Prove It moved the gate: saved reads Complete.
  assert.match(statusLine(html, LAB21), /^Lab 4\.18: Complete · .+$/);
  assert.match(section(html, 'its02-lab-2-1'), /<strong>Uploaded<\/strong> — Finished Windows desktop: desktop\.webp/);
  assert.match(section(html, 'its02-lab-2-1'), /<strong>Uploaded<\/strong> — VM settings summary: settings\.jpg/);
}

async function testFailedUploadShowsTryAgain() {
  const user = student();
  fresh(user);
  const down = (call) => (call.table === BUCKET && call.op === 'upload' && call.payload.path.endsWith('evVmSettings.jpg')
    ? { data: null, error: { message: 'network down' } } : { data: null, error: null });
  ctx.supabaseResponder = down;
  moduleLab(2).view(user, HD);
  await chooseLab21();

  let html = moduleLab(2).view(user, HD);
  assert.match(tile(html, 'its02-ev-vmsettings'), /“settings\.jpg” wasn’t saved to your account\. Check your connection, then press Try Again\./);
  assert.match(tile(html, 'its02-ev-vmsettings'), /<button[^>]*data-itsw-evidence-retry="its02-ev-vmsettings"[^>]*>.*Try Again<\/button>/);
  assert.doesNotMatch(tile(html, 'its02-ev-vmsettings'), /<strong>Added<\/strong>/);
  assert.doesNotMatch(tile(html, 'its02-ev-desktop'), /Try Again/, 'only the failed tile offers Try Again');
  assert.equal(submitButton(html, LAB21), null, 'no Submit without every file stored');
  assert.equal(await run('its02SubmitLab')(LAB21), false);
  assert.equal(inserts().length, 0, 'no attempt without every file stored');
  assert.ok(!lab2State(user).evVmSettings.path, 'no path is saved for a file that was not stored');

  // The Sign Out box lists it (its list comes from itsSaveSimulatorDrafts).
  assert.deepEqual(plain(await run('itsSaveSimulatorDrafts')(user)), ['Screenshot: VM settings summary']);

  // Still failing: Try Again keeps the message.
  assert.equal(await run('its02AddEvidence')('its02-ev-vmsettings'), false);
  assert.match(tile(moduleLab(2).view(user, HD), 'its02-ev-vmsettings'), /Try Again/);

  ctx.supabaseResponder = () => ({ data: null, error: null });
  assert.equal(await run('its02AddEvidence')('its02-ev-vmsettings'), true, 'Try Again stores the same file');
  html = moduleLab(2).view(user, HD);
  assert.match(tile(html, 'its02-ev-vmsettings'), /<strong>Added<\/strong> — settings\.jpg/);
  assert.doesNotMatch(tile(html, 'its02-ev-vmsettings'), /Try Again|wasn’t saved/);
  assert.ok(submitButton(html, LAB21), 'ready once it is stored');
  assert.deepEqual(plain(await run('itsSaveSimulatorDrafts')(user)), [], 'nothing left for the Sign Out box');
}

// Sign Out waits for an upload that is still running before it lists anything.
async function testSignOutWaitsForARunningUpload() {
  const user = student();
  fresh(user);
  moduleLab(2).view(user, HD);
  ctx.supabaseResponder = (call) => (call.table === BUCKET && call.op === 'upload'
    ? new Promise((resolve) => setTimeout(() => resolve({ data: null, error: null }), 40)) : { data: null, error: null });
  const adding = choose('its02AddEvidence', 'its02-ev-desktop', pick('desktop.png'));
  assert.deepEqual(plain(await run('itsSaveSimulatorDrafts')(user)), [], 'the upload finished inside the wait');
  assert.ok(savedCaseState('its-02', LAB2_ID).evDesktop.path, 'and its path reached the account before Sign Out goes on');
  assert.equal(await adding, true);
}

async function testRefusedInsertKeepsTheDraft() {
  const user = hdUser();
  fresh(user);
  moduleLab(2).view(user, HD);
  await chooseLab21();
  const before = writes().length;
  ctx.supabaseResponder = (call) => (call.table === 'lab_attempts' && call.op === 'insert'
    ? { data: null, error: { message: 'insert refused' } } : { data: null, error: null });

  assert.equal(await run('its02SubmitLab')(LAB21), false);
  assert.equal(writes().length, before, 'the draft files are left alone');
  let html = moduleLab(2).view(user, HD);
  assert.equal(statusLine(html, LAB21), 'Lab 4.18 wasn’t submitted. Check your connection, then press Submit Lab 4.18.');
  assert.ok(submitButton(html, LAB21), 'the student can try again');
  assert.doesNotMatch(section(html, 'its02-lab-2-1'), /Uploaded/);

  ctx.supabaseResponder = () => ({ data: null, error: null });
  assert.equal(await run('its02SubmitLab')(LAB21), true);
  assert.deepEqual(plain(inserts(LAB21).map((c) => c.payload.id)), Array(2).fill(draftFolder(user).split('/').pop()), 'the retry sends the same draft');
}

// A file replaced or removed in another tab or on another device is gone
// from Storage while this page still shows it: Submit must not record it.
async function testSubmitRecordsOnlyStoredFiles() {
  const user = hdUser();
  fresh(user);
  moduleLab(2).view(user, HD);
  await chooseLab21();
  const folder = draftFolder(user);

  // The check itself fails: nothing is recorded, and the files still count.
  ctx.supabaseResponder = (call) => (call.op === 'list' ? { data: null, error: { message: 'network down' } } : { data: null, error: null });
  assert.equal(await run('its02SubmitLab')(LAB21), false);
  assert.equal(inserts().length, 0, 'no attempt when the check fails');
  assert.ok(lab2State(user).evDesktop.path, 'a failed check removes nothing from the state');

  ctx.supabaseResponder = () => ({ data: null, error: null });
  run('storageObjects').delete(`lab-evidence/${folder}/evDesktop.png`);
  assert.equal(await run('its02SubmitLab')(LAB21), false);
  assert.equal(inserts().length, 0, 'no attempt while a listed file is not stored');
  assert.ok(!lab2State(user).evDesktop.path, 'the missing file loses its path');
  assert.ok(lab2State(user).evVmSettings.path, 'the stored file keeps its path');
  let html = moduleLab(2).view(user, HD);
  assert.match(tile(html, 'its02-ev-desktop'), /“desktop\.png” is no longer saved to your account\. Choose it again\./);
  assert.equal(submitButton(html, LAB21), null, 'no Submit until it is added again');

  await choose('its02AddEvidence', 'its02-ev-desktop', pick('desktop.png'));
  assert.equal(await run('its02SubmitLab')(LAB21), true);
  assert.equal(inserts(LAB21).length, 1);
}

// While Submit runs, the files it is about to record can't be replaced or removed.
async function testNoPickWhileSubmitting() {
  const user = hdUser();
  fresh(user);
  moduleLab(2).view(user, HD);
  await chooseLab21();
  let release;
  ctx.supabaseResponder = (call) => (call.table === 'lab_attempts' && call.op === 'insert'
    ? new Promise((resolve) => { release = () => resolve({ data: null, error: null }); }) : { data: null, error: null });
  const before = writes().length;
  const submit = run('its02SubmitLab')(LAB21);
  await until(() => release);
  assert.match(tile(run('its02Lab21')(), 'its02-ev-desktop'), /<input type="file"[^>]* disabled/, 'the pickers are off while submitting');
  assert.equal(await choose('its02AddEvidence', 'its02-ev-desktop', pick('other.png')), false, 'a replacement is not taken');
  assert.equal(await choose('its02AddEvidence', 'its02-ev-desktop', pick('photo.heic', 'image/heic')), false, 'nor a refused pick');
  assert.equal(writes().length, before, 'nothing is removed or uploaded');
  release();
  assert.equal(await submit, true);
  assert.equal(inserts(LAB21)[0].payload.result.evidence_files[0].name, 'desktop.png');
}

// A refused pick removes the stored file. Until that ends the picker is off,
// so a late removal can't delete the next file picked for the same path.
async function testRefusedPickRemovalHoldsThePicker() {
  const user = hdUser();
  fresh(user);
  moduleLab(2).view(user, HD);
  await chooseLab21();
  let release;
  ctx.supabaseResponder = (call) => (call.op === 'remove'
    ? new Promise((resolve) => { release = () => resolve({ data: null, error: null }); }) : { data: null, error: null });
  await choose('its02AddEvidence', 'its02-ev-desktop', pick('photo.heic', 'image/heic'));
  await until(() => release);
  assert.match(tile(run('its02Lab21')(), 'its02-ev-desktop'), /<input type="file"[^>]* disabled/);
  assert.equal(await choose('its02AddEvidence', 'its02-ev-desktop', pick('desktop-v2.png')), false, 'no pick while the removal runs');
  release();
  await new Promise((resolve) => setTimeout(resolve, 0));
  ctx.supabaseResponder = () => ({ data: null, error: null });
  assert.doesNotMatch(tile(run('its02Lab21')(), 'its02-ev-desktop'), /<input type="file"[^>]* disabled/, 'on again afterwards');
  assert.equal(await choose('its02AddEvidence', 'its02-ev-desktop', pick('desktop-v2.png')), true);
  assert.ok(run('storageObjects').has(`lab-evidence/${draftFolder(user)}/evDesktop.png`), 'the new file is the one stored');
}

// Sign Out Anyway (or the idle sign-out) while a file is still uploading: the
// upload's late ending must not write the student's state back into the browser.
async function testUploadEndingAfterSignOutSavesNothing() {
  let listener = null;
  ctx.mntSupabase.auth.onAuthStateChange = (callback) => { listener = callback; return { data: { subscription: { unsubscribe() {} } } }; };
  run('itswSignOutWatched = false; itswWatchSignOut()');
  const user = student();
  await newBrowser(user);
  moduleLab(2).view(user, HD);
  let release;
  ctx.supabaseResponder = (call) => (call.op === 'upload'
    ? new Promise((resolve) => { release = () => resolve({ data: null, error: null }); }) : { data: null, error: null });
  const adding = choose('its02AddEvidence', 'its02-ev-desktop', pick('desktop.png'));
  await until(() => release);
  await settle();
  listener('SIGNED_OUT', null);
  ctx.localStorage.clear(); // the portal's sign-out purge
  const before = ctx.supabaseCalls.length;
  release();
  assert.equal(await adding, false);
  await settle();
  assert.deepEqual(Object.keys(ctx.localStorage._s), [], 'nothing is written back into the browser');
  assert.equal(ctx.supabaseCalls.length, before, 'and nothing more is sent');
}

async function testDoubleClickSendsOneAttempt() {
  const user = hdUser();
  fresh(user);
  moduleLab(2).view(user, HD);
  await chooseLab21();
  await Promise.all([run('its02SubmitLab')(LAB21), run('its02SubmitLab')(LAB21), run('its02SubmitLab')(LAB21)]);
  assert.equal(calls(BUCKET, 'upload').length, 2, 'one upload per file');
  assert.equal(inserts(LAB21).length, 1, 'one attempt');
}

// The first submission's draft folder now belongs to its attempt: after a
// return its files no longer count, and new picks go to a new folder.
async function testResubmitUsesANewFolder() {
  const user = hdUser();
  fresh(user);
  moduleLab(2).view(user, HD);
  await chooseLab21();
  const firstFolder = draftFolder(user);
  assert.equal(await run('its02SubmitLab')(LAB21), true);

  user.latestLabAttemptByKey = { [LAB21]: { ...RETURNED, completedAt: user.latestLabAttemptByKey[LAB21].completedAt } };
  ctx.supabaseCalls.length = 0;
  let html = moduleLab(2).view(user, HD);
  assert.match(tile(html, 'its02-ev-desktop'), /Choose “desktop\.png” again\. It isn’t saved to your account for this submission\./);
  assert.equal(await run('its02ResubmitLab')(LAB21), false, 'the submitted files can’t be sent again');
  assert.equal(calls(BUCKET).length, 0);

  await chooseLab21();
  assert.notEqual(draftFolder(user), firstFolder, 'a new draft folder');
  assert.equal(await run('its02ResubmitLab')(LAB21), true);
  const [insert] = inserts(LAB21);
  assert.equal(insert.payload.id, draftFolder(user).split('/').pop());
  assert.ok(calls(BUCKET).every((c) => JSON.stringify(c.payload).includes(`/${insert.payload.id}`)), 'nothing touches the earlier attempt’s folder');
}

/* ---------- Work done before Submit ---------- */

const M1_STATE_ID = 'its01-lms-validation-v1';
const LAB2_ID = 'its02-lab-state-v1';
const fs = require('node:fs');
const path = require('node:path');

// Lets debounced account saves finish.
async function settle() {
  await run('settlePendingCaseStateWrites')();
  await new Promise((resolve) => setTimeout(resolve, 30));
}

// A browser with nothing in it: no storage, no page memory.
async function newBrowser(user) {
  await settle();
  fresh(user);
}

const student = (attempts = {}, extra = {}) => ({ ...hdUser(attempts), remoteCaseState: {}, ...extra });
const otherStudent = () => student({}, { userId: '9c1d2e3f-aaaa-4bbb-8ccc-ddddeeeeffff', email: 'hdesk2@test.invalid' });
// The lab state this browser last sent to the account, by module.
const savedCaseState = (moduleKey, labId) => {
  const writes = calls('module_progress').filter((c) => c.payload && c.payload.case_state && (!c.filters.module_key || c.filters.module_key === moduleKey) && (c.payload.module_key || c.filters.module_key) === moduleKey);
  return writes.length ? plain(writes[writes.length - 1].payload.case_state[labId]) : null;
};
async function testAnotherBrowserShowsAndSubmitsTheDraft() {
  const user = student();
  await newBrowser(user);
  moduleLab(2).view(user, HD);
  await chooseLab21();
  await settle();
  const saved = savedCaseState('its-02', LAB2_ID);
  const folder = draftFolder(user);
  assert.equal(saved.evDesktop.path, `${folder}/evDesktop.png`, 'the path reaches the account');
  assert.equal(saved.evidenceDraft[LAB21].id, folder.split('/').pop(), 'and the draft id');

  // Another device, or this one after Sign Out: nothing in the browser.
  const again = student({}, { remoteCaseState: { 'its-02': { [LAB2_ID]: saved } } });
  await newBrowser(again);
  const html = moduleLab(2).view(again, HD);
  assert.match(tile(html, 'its02-ev-desktop'), /<strong>Added<\/strong> — desktop\.png/);
  assert.ok(tile(html, 'its02-ev-vmsettings').includes(`data-its-evidence-open="${folder}/evVmSettings.jpg"`), 'the file can be opened there');
  assert.ok(submitButton(html, LAB21), 'ready to submit');
  assert.equal(await run('its02SubmitLab')(LAB21), true);
  assert.equal(writes().length, 0, 'no second upload');
  assert.equal(inserts(LAB21)[0].payload.id, folder.split('/').pop(), 'Submit reuses the draft id');
}

async function testBrowserOnlyWorkIsCopiedUp() {
  const user = student();
  await newBrowser(user);
  seed(LAB2_ID, user, { evDesktop: { name: 'desktop.png', sizeLabel: '1.0 KB', uploadedAt: '2026-10-01T09:00:00Z' } });
  moduleLab(2).view(user, HD);
  await settle();
  const saved = savedCaseState('its-02', LAB2_ID);
  assert.ok(saved && saved.evDesktop && saved.evDesktop.name === 'desktop.png', 'work kept only in this browser is copied to the account');
}

// State saved before files were uploaded at pick time has no path.
async function testFileWithNoStoredCopyIsAskedForAgain() {
  const user = student();
  await newBrowser(user);
  seed(LAB2_ID, user, { evVmSettings: { name: 'settings.jpg', sizeLabel: '4.0 KB', uploadedAt: '2026-10-01T09:00:00Z' } });
  const html = moduleLab(2).view(user, HD);
  assert.match(tile(html, 'its02-ev-vmsettings'), /Choose “settings\.jpg” again\. It isn’t saved to your account for this submission\./);
  assert.doesNotMatch(tile(html, 'its02-ev-vmsettings'), /data-its-evidence-open/);
  assert.equal(statusLine(html, LAB21), 'Finish Lab 4.18 in the simulator to complete this lab.');
  assert.equal(submitButton(html, LAB21), null);
}

// A draft folder claimed for another student's path never counts.
async function testAnotherStudentsPathNeverCounts() {
  const user = student();
  await newBrowser(user);
  const id = '11111111-2222-4333-8444-555555555555';
  const theirs = `HDESK/9c1d2e3f-aaaa-4bbb-8ccc-ddddeeeeffff/its-02/${LAB21}/${id}`;
  const file = (name) => ({ name, sizeLabel: '1.0 KB', uploadedAt: '2026-10-01T09:00:00Z', size: 1024, type: 'image/png', path: `${theirs}/${name}` });
  seed(LAB2_ID, user, { evidenceDraft: { [LAB21]: { id, after: null } }, evDesktop: file('evDesktop.png'), evVmSettings: file('evVmSettings.png') });
  const html = moduleLab(2).view(user, HD);
  assert.doesNotMatch(html, /data-its-evidence-open/);
  assert.equal(submitButton(html, LAB21), null);
  assert.equal(await run('its02SubmitLab')(LAB21), false);
  assert.equal(inserts().length, 0);
}

async function testSignOutClearsPageMemory() {
  let listener = null;
  ctx.mntSupabase.auth.onAuthStateChange = (callback) => { listener = callback; return { data: { subscription: { unsubscribe() {} } } }; };
  run('itswSignOutWatched = false; itswWatchSignOut()');
  assert.equal(typeof listener, 'function', 'Help Desk listens for Supabase Auth events');

  const user = student();
  await newBrowser(user);
  ctx.supabaseResponder = (call) => (call.op === 'upload' ? { data: null, error: { message: 'network down' } } : { data: null, error: null });
  moduleLab(2).view(user, HD);
  await chooseLab21();
  listener('TOKEN_REFRESHED', { user: {} });
  listener('INITIAL_SESSION', { user: {} });
  assert.equal(run('itswPickedFiles.size'), 2, 'other events and a signed-in page load keep the files waiting for Try Again');

  listener('SIGNED_OUT', null);
  assert.equal(run('itswPickedFiles.size + itswEvidenceErrors.size + itswUploads.size'), 0, 'signing out clears the page memory');

  await chooseLab21();
  listener('INITIAL_SESSION', null);
  assert.equal(run('itswPickedFiles.size'), 0, 'a page that opens with nobody signed in clears it too');
}

async function testSecondStudentSeesNothingOfTheFirst() {
  const first = student();
  await newBrowser(first);
  ctx.supabaseResponder = (call) => (call.op === 'upload' ? { data: null, error: { message: 'network down' } } : { data: null, error: null });
  moduleLab(2).view(first, HD);
  await chooseLab21();
  await settle();

  // Same browser, no sign-out event (the tab closed), another student.
  const second = otherStudent();
  signedIn = second;
  moduleLab(2).view(second, HD);
  const html = moduleLab(2).view(second, HD);
  assert.doesNotMatch(html, /desktop\.png|settings\.jpg/, 'no file name of the first student');
  assert.doesNotMatch(html, /its02-older-evidence|id="its02-ev-desktop"/, 'a student with no files of their own gets no upload box');
  assert.equal(submitButton(html, LAB21), null);
  assert.deepEqual(plain(run('itswUnsavedEvidence')(second)), [], 'and nothing of the first in their Sign Out box');
}

// The coach Finish handlers still save consoleCompleted in this browser only,
// while the page saves the same record to the account, so the two can
// disagree. Nothing a student or instructor sees may depend on it.
async function testConsoleCompletedChangesNothingShown() {
  const SUBMITTED = { completedAt: '2026-10-01T10:00:00Z', reviewedAt: null, redoRequested: false, supersededAt: null };
  const RETURNED = { completedAt: '2026-10-01T10:00:00Z', reviewedAt: '2026-10-02T10:00:00Z', redoRequested: true, supersededAt: null };
  const PASSED = { completedAt: '2026-10-01T10:00:00Z', reviewedAt: '2026-10-02T10:00:00Z', redoRequested: false, supersededAt: null, score: 100 };
  const cases = [
    {},
    { 'lab-its-01-ticket-triage': SUBMITTED, 'lab-its-02-device-manager': SUBMITTED, 'lab-its-02-print-spooler': SUBMITTED },
    { 'lab-its-01-ticket-triage': RETURNED, 'lab-its-02-device-manager': RETURNED, 'lab-its-02-print-spooler': PASSED },
    { 'lab-its-01-ticket-triage': PASSED, 'lab-its-01-lms-validation': PASSED, 'lab-its-02-device-manager': PASSED, 'lab-its-02-print-spooler': PASSED },
  ];
  const shown = async (attempts, consoleCompleted) => {
    const flags = { consoleStarted: consoleCompleted, consoleCompleted };
    const user = student(attempts, { remoteCaseState: { 'its-01': { [M1_STATE_ID]: flags }, 'its-02': { [LAB2_ID]: flags } } });
    await newBrowser(user);
    seed(M1_STATE_ID, user, flags);
    seed(LAB2_ID, user, flags);
    return plain({
      m1: moduleLab(1).view(user, HD),
      m2: moduleLab(2).view(user, HD),
      cards: ['its-01', 'its-02'].map((key) => run('moduleCompletion')(HD, key, user)),
    });
  };
  for (const attempts of cases) {
    assert.deepEqual(await shown(attempts, true), await shown(attempts, false), `consoleCompleted changes nothing for ${JSON.stringify(Object.keys(attempts))}`);
  }
}

// Source guard: in the Help Desk files, consoleCompleted is only ever a
// default or a value the Finish handlers write. A new read fails here.
async function testConsoleCompletedIsOnlyWrittenNeverRead() {
  const allowed = [/consoleCompleted: false/, /saved\.consoleCompleted = true;/];
  for (const file of ['it-support-module-01.js', 'it-support-module-02.js', 'it-support-shared.js']) {
    const lines = fs.readFileSync(path.join(__dirname, '..', 'portal', file), 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (!line.includes('consoleCompleted')) return;
      assert.ok(allowed.some((rule) => rule.test(line)), `${file}:${i + 1} uses consoleCompleted beyond a default or a Finish write: ${line.trim()}`);
    });
  }
  // app.js reads it only for SOC Module 1.
  const app = fs.readFileSync(path.join(__dirname, '..', 'portal', 'app.js'), 'utf8').split('\n');
  app.forEach((line, i) => {
    if (!/consoleCompleted/.test(line)) return;
    const context = app.slice(Math.max(0, i - 4), i + 1).join('\n');
    assert.match(context, /soc-01/, `app.js:${i + 1} reads consoleCompleted outside SOC Module 1: ${line.trim()}`);
  });
}

(async () => {
  const tests = [
    testFreshStudentGetsNoUploadBox,
    testRefusesWrongTypeAndSize,
    testRefusedReplacementRemovesTheEarlierFile,
    testRefusedPickKeepsResubmitOff,
    testSavedStateKeepsNoFileBytes,
    testPickUploadsAndSubmitInsertsWithTheDraftId,
    testFailedUploadShowsTryAgain,
    testSignOutWaitsForARunningUpload,
    testRefusedInsertKeepsTheDraft,
    testSubmitRecordsOnlyStoredFiles,
    testNoPickWhileSubmitting,
    testRefusedPickRemovalHoldsThePicker,
    testUploadEndingAfterSignOutSavesNothing,
    testDoubleClickSendsOneAttempt,
    testResubmitUsesANewFolder,
    testAnotherBrowserShowsAndSubmitsTheDraft,
    testBrowserOnlyWorkIsCopiedUp,
    testFileWithNoStoredCopyIsAskedForAgain,
    testAnotherStudentsPathNeverCounts,
    testSignOutClearsPageMemory,
    testSecondStudentSeesNothingOfTheFirst,
    testConsoleCompletedChangesNothingShown,
    testConsoleCompletedIsOnlyWrittenNeverRead,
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
