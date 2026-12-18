// Transcript and records text (shared by Help Desk and SOC).
//
//   - The transcript's grade scale names no internal file.
//   - The hours note uses each program's own totals (Help Desk 60 + 12 = 72,
//     SOC 70 + 12 = 82), in US spelling.
//   - The evidence record names the evaluator, or keeps the ID when no name
//     is loaded.
//   - The Help Desk revision label matches the database's hour awards.
//   - Each Help Desk module's lessons/labs counts match what its card counts.
//   - Each Help Desk Prove It title names its module; keys stay the same.
//   - Staff views label an earlier finished attempt; students keep "In progress".
//
// Synthetic values only.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const portal = loadPortal();
const prun = (code) => vm.runInContext(code, portal);
const program = (slug) => prun(`PROGRAMS.find((p) => p.slug === '${slug}')`);
const LAB = 'lab-its-01-prove-it';

function moduleScoresFor(p) {
  return Object.entries(p.modules).map(([moduleKey, m]) => ({ moduleKey, creditMinutes: Number(m.creditMinutes || m.durationMinutes || 0), state: 'not_started', completed: false }));
}

function testHoursNoteUsesEachProgramsTotals() {
  const hours = prun('computeFixedCreditHours');
  const cases = [['it-support', 60, 12, 72], ['soc-analyst', 70, 12, 82]];
  cases.forEach(([slug, technical, career, total]) => {
    const p = program(slug);
    const note = hours(p, moduleScoresFor(p), [], null).reconciliation.note;
    assert.ok(note.includes(`reconcile to ${technical} hours`), `${slug}: ${note}`);
    assert.ok(note.includes(`${career}-hour M360 companion`), `${slug}: ${note}`);
    assert.ok(note.includes(`program baseline to ${total} hours`), `${slug}: ${note}`);
    assert.doesNotMatch(note, /programme/);
  });
  const noCareer = hours({ modules: {}, compliance: {} }, [], [], null).reconciliation.note;
  assert.doesNotMatch(noCareer, /programme/);
}

function testGradeScaleNamesNoFile() {
  const gate = prun('assessProgressGradesCompletion');
  const { gradeScale } = gate(program('it-support'), [], { status: 'not_applicable' }, null);
  assert.equal(gradeScale, '70/100 passing threshold per module');
}

const recordRow = (extra = {}) => ({ id: 'x', lab_key: LAB, state: 'complete', score: null, pass_threshold: 70, started_at: '2026-10-30T09:00:00Z', completed_at: '2026-10-30T10:00:00Z', reviewed_at: '2026-10-30T12:00:00Z', redo_requested: false, official_grade: null, result: {}, ...extra });
const graded = (decision, score, createdBy) => ({ decision, official_score: score, created_at: '2026-10-30T12:00:00Z', created_by: createdBy });

async function evidenceFor(rows, staffLabels = true) {
  const p = program('it-support');
  portal.supabaseResponder = (call) => {
    if (call.table === 'module_progress') return { data: [{ module_key: 'its-01', state: 'complete', percent: 100, started_at: '2026-10-29T09:00:00Z', completed_at: '2026-10-29T10:00:00Z' }], error: null };
    if (call.table === 'lab_attempts') return { data: rows.map((row) => ({ ...row })), error: null };
    if (call.table === 'lab_attempt_grades') return { data: rows.filter((row) => row.official_grade).map((row) => ({ lab_attempt_id: row.id, ...row.official_grade })), error: null };
    return { data: call.table === 'students' ? null : [], error: null };
  };
  const evidence = await prun('buildEvidencePacketData')('sid', { userId: 'u', trackCode: 'HDESK', program: p, staffLabels });
  portal.supabaseResponder = () => ({ data: [], error: null });
  return evidence;
}

async function testEvidenceNamesTheEvaluator() {
  prun(`ACCOUNT_NAMES.byUserId.set('staff-1', { first_name: 'Pat', last_name: 'Example' })`);
  const named = await evidenceFor([recordRow({ id: 'a', official_grade: graded('approved', 83, 'staff-1') })]);
  assert.equal(named.labs.find((lab) => lab.labKey === LAB).evaluatorReviewer, 'Pat Example');
  const unnamed = await evidenceFor([recordRow({ id: 'b', official_grade: graded('approved', 83, 'staff-2') })]);
  assert.equal(unnamed.labs.find((lab) => lab.labKey === LAB).evaluatorReviewer, 'staff-2', 'no loaded name keeps the ID');
  prun(`ACCOUNT_NAMES.byUserId.delete('staff-1')`);
}

function testHelpDeskRevisionMatchesTheDatabase() {
  const revision = '2026-09-25-ithd-hour-map-v1';
  assert.equal(program('it-support').compliance.revision, revision);
  prun(`LABS.filter((lab) => lab.key.startsWith('lab-its-'))`).forEach((lab) => assert.equal(lab.revision, revision, lab.key));
}

function testHelpDeskCountsMatchTheCard() {
  const p = program('it-support');
  const labs = prun('programLabs')(p);
  Object.entries(p.modules).forEach(([key, m]) => {
    assert.equal(m.lessons, m.curriculumItems.length, `${key} lessons`);
    assert.equal(m.labs, labs.filter((lab) => lab.module === key && lab.optional !== true).length, `${key} labs`);
  });
}

function testEachProveItNamesItsModule() {
  const p = program('it-support');
  const proves = prun(`LABS.filter((lab) => /^lab-its-\\d\\d-prove-it$/.test(lab.key))`);
  assert.equal(proves.length, 11);
  proves.filter((lab) => lab.key !== 'lab-its-10-prove-it').forEach((lab) => {
    assert.equal(lab.title, `Module ${p.modules[lab.module].number} · Prove It: Independent Ticket`, lab.key);
  });
  assert.equal(new Set(proves.map((lab) => lab.title)).size, proves.length, 'every title differs');
}

function testEarlierAttemptLabelIsStaffOnly() {
  const record = prun('officialAttemptRecord');
  const standing = prun('officialLabStanding');
  const older = recordRow({ id: 'o', redo_requested: true, official_grade: graded('returned', 58, 'staff-1') });
  const newer = recordRow({ id: 'n', completed_at: '2026-10-30T15:00:00Z', reviewed_at: null });
  const unfinished = recordRow({ id: 'u', completed_at: null, reviewed_at: null });
  const rows = [older, newer, unfinished];
  const s = standing(LAB, rows);
  assert.equal(record(older, s, true).status, "Earlier attempt: doesn't count toward the grade");
  assert.equal(record(older, s, true).score, null);
  assert.equal(record(older, s, false).status, 'In progress', 'student views keep "In progress"');
  assert.equal(record(newer, s, true).status, 'Awaiting review');
  assert.equal(record(unfinished, s, true).status, 'In progress', 'an unfinished row is not an earlier attempt');
  // A newest attempt that was reviewed but did not pass stays "In progress".
  const belowPass = recordRow({ id: 'bp', official_grade: graded('approved', 58, 'staff-1') });
  assert.equal(record(belowPass, standing(LAB, [belowPass]), true).status, 'In progress');
}

(async () => {
  testHoursNoteUsesEachProgramsTotals();
  testGradeScaleNamesNoFile();
  await testEvidenceNamesTheEvaluator();
  testHelpDeskRevisionMatchesTheDatabase();
  testHelpDeskCountsMatchTheCard();
  testEachProveItNamesItsModule();
  testEarlierAttemptLabelIsStaffOnly();
  console.log('transcript-records-text: all checks passed');
})().catch((err) => { console.error(err); process.exit(1); });
