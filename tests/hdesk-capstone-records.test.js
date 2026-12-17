// Help Desk capstone (Module 12, key its-12): what the records show.
//
//   - A returned capstone shows no score on the record (never a withdrawn
//     grade); SOC keeps its latest-attempt score fallback.
//   - A withdrawn stage-12 row is listed with a label, not hidden.
//   - A passing, approved Help Desk capstone with no evaluator review recorded
//     reads "Provisional Completion", with no completion date, until the admin
//     records the review. SOC's completion path is unchanged.
//   - The admin roster marks that student, and a diploma isn't offered.
//   - A kept capstone attempt with no portfolio artifact gets one on a later
//     status check, once.
//   - "Module 12 is now open" is said only when the capstone gate is open.
// Synthetic data only.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
ctx.render = () => {};
const plain = (value) => JSON.parse(JSON.stringify(value));

const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const SOC = run(`PROGRAMS.find((p) => p.slug === 'soc-analyst')`);
const LAB = 'lab-its-12-capstone';
const record = (program, attempts, submissions, artifacts = [], reviews = []) => plain(run('computeCapstoneRecord')(program, attempts, submissions, null, artifacts, reviews));

const passRow = { stage: 12, score: 88, submitted_at: '2026-11-30T12:00:00Z', answers: { breakdown: { ranking: 9, tickets: 60, kb: 11, afterAction: 8 }, criticalErrors: [] } };
const withdrawnRow = { stage: 12, score: null, submitted_at: null, answers: { withdrawn: true } };

function testReturnedScoreIsNotShown() {
  const returned = [{ lab_key: LAB, started_at: '2026-11-30T10:00:00Z', score: 55, state: 'complete' }];
  assert.equal(record(HD, returned, []).score, null, 'a returned Help Desk capstone shows no score');
  assert.equal(record(HD, returned, [passRow]).score, 88, 'a standing pass shows its score');
  // SOC keeps its fallback to the latest attempt.
  const socLab = run(`resolveCapstoneModule(PROGRAMS.find((p) => p.slug === 'soc-analyst')).labKey`);
  const socAttempt = [{ lab_key: socLab, started_at: '2026-11-30T10:00:00Z', score: 41, state: 'complete' }];
  assert.equal(record(SOC, socAttempt, []).score, 41, 'SOC is unchanged');
}

function testWithdrawnRowIsLabelled() {
  const stages = record(HD, [], [withdrawnRow, passRow]).stages;
  assert.equal(stages[0].withdrawn, true);
  assert.equal(stages[0].label, 'Withdrawn (returned after approval)');
  assert.equal(stages[0].score, null);
  assert.ok(!('withdrawn' in stages[1]) && !('label' in stages[1]), 'a standing pass has no label');
  assert.equal(record(HD, [], [withdrawnRow]).status, 'not_started', 'a withdrawn pass is not a pass');
}

const modules = [{ moduleKey: 'its-01', title: 'M1', completed: true, bestLabScore: 90, official: { attempted: true, passed: true, critical: false } }];
const hours = { reconciliation: { fullyReconciledForCompletion: true } };
const assess = (program, capstone) => plain(run('assessProgressGradesCompletion')(program, modules, capstone, hours)).programCompletionAssessment;
const artifact = [{ id: 'art-1', lab_key: LAB, title: 'x', submitted_at: '2026-11-30T12:01:00Z', content_sha256: 'abc' }];
const review = (status) => [{ artifact_id: 'art-1', review_status: status, official_outcome: status === 'approved' ? 'approved' : 'changes_requested', reviewed_by: 'u', reviewed_at: '2026-12-01T10:00:00Z' }];

function testProvisionalCompletion() {
  const none = assess(HD, record(HD, [], [passRow], artifact, []));
  assert.equal(none.status, 'provisional_completion');
  assert.match(none.note, /Provisional Completion/);
  assert.match(none.note, /final only after that review/);
  const noArtifact = assess(HD, record(HD, [], [passRow], [], []));
  assert.equal(noArtifact.status, 'provisional_completion', 'no artifact yet: still provisional');
  assert.equal(assess(HD, record(HD, [], [passRow], artifact, review('pending'))).status, 'provisional_completion', 'a pending review is not final');
  assert.equal(assess(HD, record(HD, [], [passRow], artifact, review('approved'))).status, 'all_currently_verifiable_conditions_met', 'the recorded review makes it final');
  assert.equal(assess(HD, record(HD, [], [passRow], artifact, review('changes_requested'))).status, 'incomplete', 'a review that asked for changes is not provisional');
  assert.equal(assess(HD, record(HD, [], [], artifact, [])).status, 'incomplete', 'no passing capstone: incomplete');
  // Every other condition still has to hold.
  const unreconciled = plain(run('assessProgressGradesCompletion')(HD, modules, record(HD, [], [passRow], artifact, []), { reconciliation: { fullyReconciledForCompletion: false } }));
  assert.equal(unreconciled.programCompletionAssessment.status, 'incomplete', 'missing hours: not provisional');
  // A withdrawn pass is not a pass.
  assert.equal(assess(HD, record(HD, [], [withdrawnRow], artifact, [])).status, 'incomplete');
  // SOC: no provisional state, its path is unchanged.
  const socLab = run(`resolveCapstoneModule(PROGRAMS.find((p) => p.slug === 'soc-analyst')).labKey`);
  const socPass = { ...passRow, answers: { criticalErrors: [] } };
  const socArtifact = [{ id: 'art-1', lab_key: socLab }];
  assert.equal(assess(SOC, record(SOC, [], [socPass], socArtifact, [])).status, 'incomplete');
  assert.equal(run('academicStatusLabel')('provisional_completion'), 'Provisional Completion');
  // A review that asked for changes: not final, not provisional, no completion date on the transcript.
  const changes = record(HD, [], [passRow], artifact, review('changes_requested'));
  assert.equal(run('capstoneChangesRequested')(changes), true);
  assert.equal(run('capstoneChangesRequested')(record(HD, [], [passRow], artifact, review('approved'))), false);
  assert.equal(run('capstoneChangesRequested')(record(HD, [], [passRow], artifact, [])), false);
  assert.equal(run('capstoneChangesRequested')(record(SOC, [], [{ ...passRow, answers: {} }], [{ id: 'art-1', lab_key: run(`resolveCapstoneModule(PROGRAMS.find((p) => p.slug === 'soc-analyst')).labKey`) }], review('changes_requested'))), false, 'SOC is unchanged');
}

async function testRosterMarksProvisional() {
  const rows = () => [
    { track_code: 'HDESK', status: 'completed', user_id: 'u-a', student_id: 'S-A', program_requirements_complete: true, completionDate: '2026-11-30', completion_date: '2026-11-30' },
    { track_code: 'HDESK', status: 'completed', user_id: 'u-b', student_id: 'S-B', program_requirements_complete: true, completionDate: '2026-11-30', completion_date: '2026-11-30' },
    { track_code: 'SOCAN', status: 'completed', user_id: 'u-c', student_id: 'S-C', program_requirements_complete: true },
    { track_code: 'HDESK', status: 'active', user_id: 'u-d', student_id: 'S-D' },
    // Resubmitted after a return: the review is on the older artifact only.
    { track_code: 'HDESK', status: 'completed', user_id: 'u-e', student_id: 'S-E', program_requirements_complete: true },
    { track_code: 'HDESK', status: 'completed', user_id: 'u-g', student_id: 'S-G', program_requirements_complete: true },
    { track_code: 'HDESK', status: 'completed', user_id: 'u-h', student_id: 'S-H', program_requirements_complete: true },
  ];
  ctx.supabaseCalls.length = 0;
  ctx.supabaseResponder = (call) => {
    if (call.table === 'portfolio_artifacts') return { data: [{ id: 'art-a', user_id: 'u-a', submitted_at: '2026-11-30T10:00:00Z' }, { id: 'art-b', user_id: 'u-b', submitted_at: '2026-11-30T10:00:00Z' }, { id: 'art-e1', user_id: 'u-e', submitted_at: '2026-11-29T10:00:00Z' }, { id: 'art-e2', user_id: 'u-e', submitted_at: '2026-11-30T10:00:00Z' }], error: null };
    if (call.table === 'capstone_reviews') return { data: [{ artifact_id: 'art-b', user_id: 'u-b', review_status: 'approved' }, { artifact_id: 'art-e1', user_id: 'u-e', review_status: 'approved' }], error: null };
    // u-g was completed by an override: no pass row. u-h's pass was withdrawn.
    if (call.table === 'capstone_submissions') return { data: ['u-a', 'u-b', 'u-e'].map((id) => ({ user_id: id, answers: { breakdown: {} } })).concat([{ user_id: 'u-h', answers: { withdrawn: true } }]), error: null };
    return { data: null, error: null };
  };
  const roster = rows();
  await run('mergeProvisionalCompletion')(roster);
  const [a, b, c, d, e, g, h] = roster;
  assert.equal(g.status, 'completed', 'no standing pass (an override): the view says completed, as before');
  assert.equal(h.status, 'completed', 'a withdrawn pass is not a standing pass');
  assert.equal(e.status, 'provisional_completion', 'an older artifact\'s review does not make a resubmission final');
  assert.equal(a.status, 'provisional_completion');
  assert.equal(a.completionDate, null, 'no final completion date');
  assert.equal(a.program_requirements_complete, false, 'no diploma');
  assert.equal(a.provisionalCompletion, true);
  assert.equal(b.status, 'completed', 'the recorded review makes it final');
  assert.equal(c.status, 'completed', 'SOC is untouched');
  assert.equal(d.status, 'active');
  // The completion report counts them apart and gives no completion date.
  const cohort = plain(run('buildCohortReportData')(roster.map((row) => ({ ...row, percent_complete: 100 })), {}));
  assert.equal(cohort.summary.provisionalCompletion, 2);
  assert.equal(cohort.summary.completed, 4, 'final completions are counted apart (the approved, the SOC student, the override and the withdrawn pass)');
  const first = cohort.students.find((student) => student.studentId === 'S-A');
  assert.equal(first.progressState, 'Provisional Completion');
  assert.equal(first.completionDate, null);
  // A failed read leaves the rows as the view has them.
  ctx.supabaseResponder = (call) => (call.table === 'capstone_reviews' ? { data: null, error: { message: 'nope' } } : { data: [], error: null });
  const failed = rows();
  const quiet = console.error; console.error = () => {};
  await run('mergeProvisionalCompletion')(failed);
  console.error = quiet;
  assert.equal(failed[0].status, 'provisional_completion', 'a failed read fails closed: never final');
  assert.equal(failed[0].completionDate, null);
  assert.equal(failed[0].program_requirements_complete, false);
  assert.equal(failed[2].status, 'completed', 'SOC is still untouched');
  ctx.supabaseResponder = () => ({ data: null, error: null });
}

async function testChangesRequestedIsNotFinal() {
  ctx.supabaseResponder = (call) => {
    if (call.table === 'portfolio_artifacts') return { data: [{ id: 'art-f', user_id: 'u-f', submitted_at: '2026-11-30T10:00:00Z' }], error: null };
    if (call.table === 'capstone_reviews') return { data: [{ artifact_id: 'art-f', user_id: 'u-f', review_status: 'changes_requested' }], error: null };
    if (call.table === 'capstone_submissions') return { data: [{ user_id: 'u-f', answers: {} }], error: null };
    return { data: null, error: null };
  };
  const roster = [{ track_code: 'HDESK', status: 'completed', user_id: 'u-f', student_id: 'S-F', program_requirements_complete: true, completionDate: '2026-11-30' }];
  await run('mergeProvisionalCompletion')(roster);
  assert.equal(roster[0].status, 'active', 'a review that asked for changes is not final and not provisional');
  assert.equal(roster[0].completionDate, null);
  assert.equal(roster[0].program_requirements_complete, false, 'no diploma');
  ctx.supabaseResponder = () => ({ data: null, error: null });
}

async function testMissingArtifactIsWrittenOnce() {
  const work = { shape: 'capstone', tickets: {}, kb: {}, afterAction: {}, order: [] };
  // attempt: when it was completed; artifact: when the newest artifact was saved (null: none).
  const respond = (attemptAt, artifactAt) => (call) => {
    if (call.table === 'lab_attempts') return { data: attemptAt ? [{ completed_at: attemptAt, result: work }] : [], error: null };
    if (call.table === 'portfolio_artifacts') return { data: artifactAt ? [{ submitted_at: artifactAt }] : [], error: null };
    return { data: null, error: null };
  };
  const ensure = run('itsProveEnsureArtifact');
  let written = 0;
  const onSaved = async () => { written += 1; return { id: 'new' }; };
  const T = '2026-11-30T12:00:00Z';
  // Waiting for review: no artifact at all, or none newer than the attempt.
  ctx.supabaseResponder = respond(T, null);
  await ensure({ userId: 'u-1', trackCode: 'HDESK' }, 'its-12', LAB, onSaved, 'waiting');
  assert.equal(written, 1, 'a waiting attempt with no artifact gets one');
  await ensure({ userId: 'u-1', trackCode: 'HDESK' }, 'its-12', LAB, onSaved, 'waiting');
  assert.equal(written, 1, 'and only once per page load');
  ctx.supabaseResponder = respond(T, '2026-11-29T12:00:00Z');
  await ensure({ userId: 'u-2', trackCode: 'HDESK' }, 'its-12', LAB, onSaved, 'waiting');
  assert.equal(written, 2, 'a resubmission whose artifact was lost gets one');
  // Its artifact is there (a few seconds after the attempt, or just before it: clock slack).
  written = 0;
  ctx.supabaseResponder = respond(T, '2026-11-30T12:00:05Z');
  await ensure({ userId: 'u-3', trackCode: 'HDESK' }, 'its-12', LAB, onSaved, 'waiting');
  ctx.supabaseResponder = respond(T, '2026-11-30T11:59:30Z');
  await ensure({ userId: 'u-3b', trackCode: 'HDESK' }, 'its-12', LAB, onSaved, 'waiting');
  assert.equal(written, 0, 'nothing to write when the artifact is there');
  // An approved attempt: never add an artifact newer than one that may carry the review.
  ctx.supabaseResponder = respond(T, '2026-11-29T12:00:00Z');
  await ensure({ userId: 'u-5', trackCode: 'HDESK' }, 'its-12', LAB, onSaved, 'passed');
  assert.equal(written, 0, 'a decided attempt with an older artifact is left alone');
  ctx.supabaseResponder = respond(T, null);
  await ensure({ userId: 'u-6', trackCode: 'HDESK' }, 'its-12', LAB, onSaved, 'passed');
  assert.equal(written, 1, 'a decided attempt with no artifact at all gets one, so the admin can review it');
  // A failed write is tried again on the next check.
  written = 0;
  ctx.supabaseResponder = respond(T, null);
  const failing = async () => { written += 1; return null; };
  await ensure({ userId: 'u-4', trackCode: 'HDESK' }, 'its-12', LAB, failing, 'waiting');
  await ensure({ userId: 'u-4', trackCode: 'HDESK' }, 'its-12', LAB, failing, 'waiting');
  assert.equal(written, 2, 'a failed write is retried');
  ctx.supabaseResponder = () => ({ data: null, error: null });
}

function testLiveMessageWaitsForTheGate() {
  const describe = run('describeLearnerLiveChange');
  // Module keys are not module numbers: find the module that comes right before the capstone.
  const keyOf = (number) => Object.keys(HD.modules).find((key) => HD.modules[key].number === number);
  const before = { decisions: {}, complete: [], facultyMessages: [] };
  const after = { decisions: {}, complete: [keyOf(11)], facultyMessages: [] };
  const closed = { capstoneGate: { loaded: true, items: [{ module_number: 3 }] } };
  const open = { capstoneGate: { loaded: true, items: [] } };
  assert.deepEqual(plain(describe(before, after, closed)), ['Module 11 is complete.'], 'the gate is closed: Module 12 is not open yet');
  assert.deepEqual(plain(describe(before, after, null)), ['Module 11 is complete.'], 'no gate answer: not open');
  assert.deepEqual(plain(describe(before, after, open)), ['Module 12 is now open.']);
  // 2026-12-13: other Help Desk modules opened on submit, so approval only completes.
  assert.deepEqual(plain(describe(before, { ...after, complete: [keyOf(4)] }, closed)), ['Module 4 is complete.']);
}

async function testSavingAReviewSignsItAsTheReviewer() {
  const student = { user_id: 'u-r', track_code: 'HDESK' };
  const base = { artifactId: 'art-1', studentRow: student, reviewStatus: 'approved', officialOutcome: 'approved', reviewerNotes: ' ok ', existingId: '', reviewerId: 'admin-1' };
  ctx.supabaseCalls.length = 0;
  assert.equal(await run('saveCapstoneReview')(base), null);
  const insert = ctx.supabaseCalls.find((c) => c.table === 'capstone_reviews');
  assert.equal(insert.op, 'insert');
  assert.equal(insert.payload.reviewed_by, 'admin-1', 'a decided review is signed as the signed-in reviewer');
  assert.ok(insert.payload.reviewed_at);
  assert.equal(insert.payload.user_id, 'u-r');
  ctx.supabaseCalls.length = 0;
  await run('saveCapstoneReview')({ ...base, reviewStatus: 'changes_requested', existingId: 'rev-9' });
  const update = ctx.supabaseCalls.find((c) => c.table === 'capstone_reviews');
  assert.equal(update.op, 'update');
  assert.equal(update.payload.reviewed_by, 'admin-1');
  assert.equal(update.payload.official_outcome, 'changes_requested');
  ctx.supabaseCalls.length = 0;
  await run('saveCapstoneReview')({ ...base, reviewStatus: 'pending' });
  assert.ok(!('reviewed_by' in ctx.supabaseCalls[0].payload), 'a pending review is not signed');
  // No signed-in reviewer: nothing is written.
  ctx.supabaseCalls.length = 0;
  const refused = await run('saveCapstoneReview')({ ...base, reviewerId: undefined });
  assert.ok(refused && refused.message);
  assert.equal(ctx.supabaseCalls.length, 0);
  // The handler reads the signed-in user itself and redraws after a save.
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'portal', 'app.js'), 'utf8');
  const handler = src.slice(src.indexOf("closest('[data-capstone-review-form]')"));
  const body = handler.slice(0, handler.indexOf('preserveView: true });') + 30);
  assert.ok(!/\buser\.userId\b/.test(body), 'the handler must not read an undefined user');
  assert.match(body, /await currentUser\(\)/);
  assert.match(body, /await render\(\{ reuseAdminRoster: false/, 'the roster is reloaded and redrawn after a save');
}

function testBannerFollowsTheRosterAndAdminOnly() {
  const detail = (row, asAdmin) => run('renderStudentDetail')(row, [], [], [{ stage: 12, score: 88, submitted_at: '2026-11-30T12:00:00Z', answers: { breakdown: {} } }], null, artifact, [], [], false, asAdmin, null);
  const base = { student_id: 'S-P', user_id: 'u-p', track_code: 'HDESK', program_slug: 'it-support', modules_complete: 12, modules_total: 12, percent_complete: 100 };
  const marked = { ...base, provisionalCompletion: true };
  assert.match(detail(marked, true), /data-provisional-completion/, 'the admin sees the banner on a marked row');
  assert.doesNotMatch(detail(marked, false), /data-provisional-completion/, 'an instructor does not');
  assert.doesNotMatch(detail(base, true), /data-provisional-completion/, 'a row the roster does not mark (another requirement is open) has no banner');
}

(async () => {
  const tests = [testReturnedScoreIsNotShown, testWithdrawnRowIsLabelled, testProvisionalCompletion, testRosterMarksProvisional, testChangesRequestedIsNotFinal, testMissingArtifactIsWrittenOnce, testLiveMessageWaitsForTheGate, testSavingAReviewSignsItAsTheReviewer, testBannerFollowsTheRosterAndAdminOnly];
  let failed = 0;
  for (const test of tests) {
    try { await test(); console.log(`ok   ${test.name}`); } catch (err) { failed += 1; console.log(`FAIL ${test.name}\n     ${String(err && err.stack).split('\n').slice(0, 5).join('\n     ')}`); }
  }
  if (failed) { console.log(`${failed} of ${tests.length} failed`); process.exit(1); }
  console.log(`hdesk-capstone-records: all ${tests.length} passed`);
})();
