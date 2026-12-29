// The faculty grading sheet for Help Desk Module 1's Prove It, and what the
// student sees once it is decided. The database's own rules are tested in
// supabase/tests/hdesk_faculty_gate.sql; the sheet only says what is missing.
//
//   - The writing comes first, then choices and actions, then the rubric.
//   - The total adds up on its own, and a critical error is an automatic zero.
//   - Approve is unavailable below the pass mark or with a critical error.
//   - Partial credit needs a justification; a return needs only a note.
//   - A failed save keeps the work and says so.
//   - The student sees no score until a decision, and a return shows no pass/fail.
//   - A critical error shows "Critical Error - Not Passed" wherever a score would show.
//   - Records report the official score, on this lab only.
//   - SOC cards and other Help Desk labs keep their existing review card.
//
// Neutral values only: nothing here says which answer earns credit.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const portal = loadPortal();
const prun = (code) => vm.runInContext(code, portal);
portal.render = () => {};
const LAB = 'lab-its-01-prove-it';
const rubric = prun(`HDESK_PROVE_RUBRICS['${LAB}']`);
const state = prun('itsProveGradeState');
const full = { triage: '22', investigation: '11', diagnosis: '11', action: '28', documentation: '28' };
const why = { triage: 'x', investigation: 'x', diagnosis: 'x', action: 'x', documentation: 'x' };

const row = (extra = {}) => ({
  id: 'attempt-1', user_id: 'student-1', student_id: '9900000001-HDESK', track_code: 'HDESK', lab_key: LAB,
  score: null, pass_threshold: 70, completed_at: '2026-10-30T10:00:00Z',
  result: { kind: 'hdesk-prove', ticketId: 'TICKET', resolutionNote: 'Line one.\n\nLine two.', userReply: 'A reply.', fields: { category: 'A', type: 'B', priority: 'C' }, diagnosis: 'D', decision: 'E', stepTexts: ['A step.'], events: [], commands: [], workNotes: ['A note.'], machine: {} },
  ...extra,
});
const item = (lead) => ({ lead, ids: [lead.id], name: 'Module 1 · PROVE IT', labTitles: ['Prove It'] });

function testRubricIsTheApprovedOne() {
  assert.deepEqual(Array.from(rubric.competencies, (c) => [c.label, c.points]), [
    ['Triage', 22], ['Investigation', 11], ['Diagnosis', 11], ['Action and decision', 28], ['Documentation and communication', 28],
  ]);
  assert.equal(rubric.competencies.reduce((sum, c) => sum + c.points, 0), 100);
  assert.deepEqual(Array.from(rubric.formative, (f) => f.id), ['efficiency'], 'efficiency is feedback, with no points');
  assert.equal(rubric.formative[0].points, undefined);
}

function testTotalAndApproveRules() {
  let s = state(rubric, 70, { points: full, why });
  assert.equal(s.total, 100);
  assert.equal(s.canApprove, true);

  s = state(rubric, 70, { points: {}, why: {} });
  assert.equal(s.total, null, 'nothing entered, no total');
  assert.equal(s.entered, false);
  assert.equal(s.canApprove, false, 'an empty score can never be approved');

  s = state(rubric, 70, { points: { ...full, documentation: '26', action: '0' }, why });
  assert.equal(s.total, 70);
  assert.equal(s.canApprove, true, '70 passes');

  s = state(rubric, 70, { points: { ...full, documentation: '25', action: '0' }, why });
  assert.equal(s.total, 69);
  assert.equal(s.canApprove, false, '69 does not');
  assert.match(s.blocked, /Use Return|use Return/);

  s = state(rubric, 70, { points: full, why, critical: true, criticalReason: 'A reason.' });
  assert.equal(s.score, 0, 'a critical error is an automatic zero, whatever the points');
  assert.equal(s.total, 0);
  assert.deepEqual(Array.from(s.rows, (r) => r.earned), [0, 0, 0, 0, 0], 'every competency is 0');
  assert.equal(s.totalLine, 'Critical error: automatic zero · Final 0');
  assert.equal(s.canApprove, false);
  assert.equal(s.canReturn, true);
  assert.match(s.blocked, /critical error/i);

  s = state(rubric, 70, { points: { triage: '5' }, why: {}, critical: true, criticalReason: 'A reason.' });
  assert.equal(s.score, 0, 'typed or missing points are ignored');
  assert.deepEqual(Array.from(s.missingWhy), [], 'the zeroed competencies need no justification');
  assert.equal(s.canReturn, true);

  s = state(rubric, 80, { points: { ...full, documentation: '20' }, why, critical: true });
  assert.equal(s.score, 0);
  assert.equal(s.blocked, 'Give the reason for the critical error.', 'a reason is still required');
  assert.equal(s.canReturn, false);

  s = state(rubric, 70, { points: { ...full, documentation: '20' }, why: { ...why, documentation: '  ' } });
  assert.deepEqual(Array.from(s.missingWhy), ['Documentation and communication'], 'partial credit needs a justification');
  assert.equal(s.canApprove, false);

  for (const bad of ['23', '-1', '1.5', 'abc']) {
    s = state(rubric, 70, { points: { ...full, triage: bad }, why });
    assert.equal(s.invalid, true, bad);
    assert.equal(s.canApprove, false, bad);
    assert.equal(s.total, null, bad);
  }
  s = state(rubric, 70, { points: { triage: '22' }, why });
  assert.equal(s.entered, true);
  assert.equal(s.allScored, false, 'a partly scored rubric has no total');
  assert.equal(s.total, null);

  s = state(rubric, undefined, { points: full, why });
  assert.equal(s.canApprove, false, 'no pass mark from the server, no Approve');
  assert.equal(state(rubric, '', { points: full, why }).canApprove, false, 'nor when it is blank');
}

function testCardOrderAndContent() {
  const html = prun('adminAttemptReviewCard')(item(row()), false);
  const at = (text) => { const i = html.indexOf(text); assert.ok(i >= 0, text); return i; };
  assert.ok(at("Student’s written work") < at("Student’s choices"), 'writing first');
  assert.ok(at("Student’s choices") < at('What the student did in the simulator'), 'then choices and actions');
  assert.ok(at('What the student did in the simulator') < at('Rubric hdesk-its-01-prove-v2'), 'then the rubric');
  assert.ok(at('Rubric hdesk-its-01-prove-v2') < at('Efficiency feedback (earns no points)'));
  assert.ok(at('Efficiency feedback') < at('data-its-prove-critical'));
  assert.ok(at('data-its-prove-critical') < at('data-its-prove-total'));
  assert.ok(at('data-its-prove-total') < at('data-its-prove-decide="approved"'));
  assert.ok(at('data-its-prove-decide="approved"') < at('Full raw result'), 'raw data is last');
  for (const c of rubric.competencies) assert.match(html, new RegExp(`data-its-prove-points="${c.id}"[^>]*/> / ${c.points}<`));
  assert.ok(html.includes('Line one.\n\nLine two.'), 'writing is whole');
  assert.match(html, /data-its-prove-decide="approved" disabled/, 'Approve starts unavailable');
  // Approve is a solid button like Return, so it only looks faded while it
  // is unavailable (disabled:opacity-50 on both).
  const approve = html.match(/<button[^>]*data-its-prove-decide="approved"[^>]*>/)[0];
  const ret = html.match(/<button[^>]*data-its-prove-decide="returned"[^>]*>/)[0];
  assert.match(approve, /bg-green-700 hover:bg-green-800 text-white/);
  assert.doesNotMatch(approve, /bg-green-50\b/);
  [approve, ret].forEach((button) => assert.match(button, /disabled:opacity-50/));
  // Return is red, so it can't be mistaken for Approve.
  assert.match(ret, /bg-red-700 hover:bg-red-800 text-white/);
  assert.doesNotMatch(ret, /mission-blue/);
  // The critical-error Reason row hides by its hidden attribute, so it carries
  // no display class (a display class overrides hidden and keeps it on screen).
  const reasonRow = html.match(/<[^>]*data-its-prove-critical-reason-row[^>]*>/)[0];
  assert.match(reasonRow, / hidden>/);
  assert.doesNotMatch(reasonRow, /\b(block|flex|inline-flex|inline-block|grid)\b/);
  assert.match(html, /data-pass-mark="70"/, 'the pass mark comes from the attempt');
  assert.doesNotMatch(html, /Approve counts as a pass/);
  assert.doesNotMatch(html, /admin-grading-approve|admin-grading-send-back|No score/);
  const hostile = prun('adminAttemptReviewCard')(item(row({ result: { ...row().result, userReply: '<img src=x onerror=1>' } })), false);
  assert.doesNotMatch(hostile.replace(/<pre[\s\S]*?<\/pre>/, ''), /<img/);
  assert.doesNotMatch(hostile, /<img/, 'not in the raw result either');
}

// The sheet heading shows the ticket number when the package sends one (older
// packages send only the id), and a command a view-only session refused is
// marked, not listed as if it ran. The cleaner keeps both; nothing else changes.
function testTicketNumberAndBlockedCommands() {
  const sent = {
    version: 1, kind: 'hdesk-prove', moduleKey: 'its-01', labKey: LAB, rubricVersion: rubric.version, ticketId: 'HD-2125', ticketNumber: 'INC0010001', startedAt: '2026-11-19T10:00:00Z',
    fields: rubric.presetFields, diagnosis: 'd', steps: [], stepTexts: [], decision: 'Resolve', resolutionNote: 'r', userReply: 'u', workNotes: [], events: [], machine: {},
    commands: [{ command: 'read-one', computer: 'PC-1', at: 't1' }, { command: 'write-one', computer: 'PC-1', at: 't2', blocked: true }, { command: 'read-two', computer: 'PC-1', at: 't3', blocked: 'yes' }],
  };
  const { work } = prun('itsCleanProveWork')(sent, 'its-01', LAB);
  assert.equal(work.ticketNumber, 'INC0010001');
  assert.deepEqual(JSON.parse(JSON.stringify(work.commands)), [
    { command: 'read-one', computer: 'PC-1', at: 't1' }, { command: 'write-one', computer: 'PC-1', at: 't2', blocked: true }, { command: 'read-two', computer: 'PC-1', at: 't3' },
  ], 'only a real true is kept');
  assert.equal(prun('itsCleanProveWork')({ ...sent, ticketNumber: '<b>x</b>' }, 'its-01', LAB).work.ticketNumber, undefined, 'a malformed number is dropped');
  const old = { ...sent }; delete old.ticketNumber;
  assert.equal(prun('itsCleanProveWork')(old, 'its-01', LAB).work.ticketNumber, undefined, 'an older package still saves, with no number');

  const panel = prun('itsProveReviewPanel')(row({ result: work }));
  assert.match(panel, /Student’s written work · INC0010001</);
  assert.match(panel, /<li>write-one \(on PC-1\) \(blocked, view-only\)<\/li>/);
  assert.match(panel, /<li>read-one \(on PC-1\)<\/li>/);
  assert.match(prun('itsProveReviewPanel')(row()), /Student’s written work · TICKET</, 'no number: the id, as before');
}

function testOtherLabsKeepTheirCard() {
  for (const lead of [
    row({ lab_key: 'lab-identity-investigation', track_code: 'SOCAN', result: {} }),
    row({ lab_key: 'lab-its-02-vm-build', result: {} }),
  ]) {
    assert.equal(prun('itsProveGradingCard')(item(lead), false), '');
    const html = prun('adminAttemptReviewCard')(item(lead), false);
    assert.match(html, /admin-grading-approve/);
    assert.match(html, /admin-grading-send-back/);
    assert.doesNotMatch(html, /data-its-prove/);
  }
  assert.equal(prun('labTakesOfficialGrade')('lab-identity-investigation'), false);
  assert.equal(prun('labTakesOfficialGrade')(LAB), true);
  const redo = (labKey) => prun('adminOpenRedoRequestsHtml')([{ id: 'x', student_id: 's', lab_key: labKey, track_code: 'HDESK', reviewed_at: '2026-10-30T10:00:00Z' }]);
  assert.match(redo('lab-its-02-vm-build'), /Approve without resubmission/);
  assert.doesNotMatch(redo(LAB), /Approve without resubmission/, 'this lab needs a grade, so a return cannot be approved away');
}

// A stand-in for one grading sheet's elements.
function sheetStub(values = {}) {
  const fields = { points: { ...values.points }, why: { ...values.why } };
  const single = {
    '[data-its-prove-critical]': { checked: values.critical === true },
    '[data-its-prove-critical-reason]': { value: values.criticalReason || '' },
    '[data-its-prove-critical-reason-row]': { hidden: true },
    '[data-its-prove-total]': { textContent: '' },
    '[data-its-prove-decide="approved"]': { disabled: true },
    '[data-its-prove-blocked]': { textContent: '' },
    '[data-grading-status]': { textContent: '' },
    '[data-its-prove-efficiency]': { value: values.efficiency || '' },
    '[data-its-prove-note]': { value: values.note || '' },
  };
  const decide = [{ disabled: false }, { disabled: false }];
  return {
    dataset: { itsProveGrade: 'attempt-1', labKey: LAB, passMark: '70' },
    single,
    decide,
    querySelector: (selector) => single[selector],
    querySelectorAll: (selector) => {
      if (selector === '[data-its-prove-decide]') return decide;
      const attr = selector.slice(1, -1);
      const group = attr === 'data-its-prove-points' ? fields.points : fields.why;
      return Object.entries(group).map(([key, value]) => ({ value, getAttribute: () => key }));
    },
  };
}

async function testSubmitSendsTheGradeOnce() {
  portal.supabaseCalls.length = 0;
  portal.supabaseRpcResponder = () => ({ data: { decision: 'approved' }, error: null });
  let saved = 0;
  const sheet = sheetStub({ points: { ...full, documentation: '20' }, why: { documentation: 'Reason.' }, efficiency: 'Quick.' });
  await prun('itsProveSubmitDecision')(sheet, { dataset: { itsProveDecide: 'approved' } }, async () => { saved += 1; });
  const calls = portal.supabaseCalls.filter((call) => call.rpc === 'record_lab_grade');
  assert.equal(calls.length, 1);
  const args = calls[0].args;
  assert.equal(args.p_attempt_id, 'attempt-1');
  assert.equal(args.p_decision, 'approved');
  assert.equal(args.p_efficiency, 'Quick.');
  assert.equal(args.p_rubric_version, 'hdesk-its-01-prove-v2');
  assert.deepEqual(Array.from(args.p_competencies, (c) => [c.id, c.points, c.earned]), [['triage', 22, 22], ['investigation', 11, 11], ['diagnosis', 11, 11], ['action', 28, 28], ['documentation', 28, 20]]);
  assert.equal(Object.keys(args).includes('p_total'), false, 'the server adds up the total');
  assert.equal(saved, 1);
}

async function testReturnWithNoScoreSendsNone() {
  portal.supabaseCalls.length = 0;
  portal.supabaseRpcResponder = () => ({ data: {}, error: null });
  const sheet = sheetStub({ note: 'Please redo the reply.' });
  await prun('itsProveSubmitDecision')(sheet, { dataset: { itsProveDecide: 'returned' } }, async () => {});
  const args = portal.supabaseCalls.find((call) => call.rpc === 'record_lab_grade').args;
  assert.equal(args.p_decision, 'returned');
  assert.equal(args.p_competencies.length, 0);
  assert.equal(args.p_note, 'Please redo the reply.');
}

async function testIncompleteScoresStayInTheBrowser() {
  portal.supabaseCalls.length = 0;
  const partial = sheetStub({ points: { triage: '22' }, note: 'A note.' });
  await prun('itsProveSubmitDecision')(partial, { dataset: { itsProveDecide: 'returned' } }, async () => { throw new Error('must not save'); });
  assert.match(partial.single['[data-grading-status]'].textContent, /Score every competency/);
  const noWhy = sheetStub({ points: { ...full, action: '1' } });
  await prun('itsProveSubmitDecision')(noWhy, { dataset: { itsProveDecide: 'returned' } }, async () => { throw new Error('must not save'); });
  assert.match(noWhy.single['[data-grading-status]'].textContent, /Justify/);
  assert.equal(portal.supabaseCalls.filter((call) => call.rpc).length, 0);
}

async function testFailedSaveKeepsTheWork() {
  portal.supabaseRpcResponder = () => ({ data: null, error: { message: 'A failing attempt is returned, never approved.' } });
  let saved = 0;
  const sheet = sheetStub({ points: full, why: {} });
  await prun('itsProveSubmitDecision')(sheet, { dataset: { itsProveDecide: 'approved' } }, async () => { saved += 1; });
  assert.equal(saved, 0, 'no refresh, so nothing typed is lost');
  assert.match(sheet.single['[data-grading-status]'].textContent, /Not saved: A failing attempt/);
  assert.equal(sheet.decide[0].disabled, false, 'the instructor can try again');
  assert.equal(sheet.single['[data-its-prove-decide="approved"]'].disabled, false, 'Approve follows the sheet again');
}

function testDecidedRecordAndReturnButton() {
  const grade = { decision: 'approved', official_score: 82, competency_scores: [{ id: 'triage', label: 'Triage', points: 22, earned: 20, justification: 'Close.' }], critical_error: false };
  const panel = prun('itsProveReviewPanel')(row({ official_grade: grade }));
  assert.match(panel, /Official grade: 82%/);
  assert.match(panel, /Triage:<\/strong> 20 \/ 22/);
  assert.match(panel, /Close\./);
  const action = prun('itsProveReturnActionHtml');
  assert.match(action(row({ official_grade: grade }), true), /Return for another attempt/);
  assert.match(action(row({ official_grade: grade }), true).match(/<button[^>]*data-its-prove-correction-submit[^>]*>/)[0], /bg-red-700 hover:bg-red-800 text-white/, 'the correction Return is red too');
  assert.equal(action(row({ official_grade: grade }), false), '', 'only on the newest attempt');
  assert.equal(action(row({ official_grade: { ...grade, decision: 'returned' } }), true), '', 'a returned attempt is already open');
  assert.equal(action(row(), true), '', 'nothing to correct without a grade');
}

function testStudentResult() {
  const marked = prun('itsProveMarkedLabHtml');
  const notes = [{ item_label: 'Overall', comment: 'Good <work>.' }];
  const scores = [{ id: 'triage', label: 'Triage', points: 22, earned: 20 }];
  let html = marked(row({ redo_requested: false }), { decision: 'approved', official_score: 82, competency_scores: scores }, notes);
  assert.match(html, /Passed/);
  assert.match(html, /82%/);
  assert.match(html, /Triage: 20 \/ 22/);
  assert.ok(html.includes('Good &lt;work&gt;.'), 'notes are escaped');

  html = marked(row({ redo_requested: true }), { decision: 'returned', official_score: 60, competency_scores: scores }, notes);
  assert.match(html, /Returned for revision/);
  assert.match(html, /Your instructor’s score: <strong>60%/, 'the instructor’s score, when one was entered');
  assert.doesNotMatch(html, /Passed|Failed|Your score/, 'no pass/fail on a return');

  html = marked(row({ redo_requested: true }), { decision: 'returned', official_score: null, competency_scores: [] }, notes);
  assert.doesNotMatch(html, /score/i, 'no score entered, no score shown');
  assert.match(html, /Good/);

  assert.equal(marked(row(), null, notes), '', 'no grade, no graded view');

  const student = { userId: 's', trackCode: 'HDESK', latestLabAttemptByKey: { [LAB]: { completedAt: '2026-10-30T10:00:00Z', reviewedAt: '2026-10-30T11:00:00Z', redoRequested: false, officialScore: 82 } } };
  assert.match(prun('itsLabStatusHtml')(student, LAB, { label: 'Prove It', prefix: 'its01', pendingText: 'x' }), /Prove It passed · 82%/);
  student.latestLabAttemptByKey[LAB] = { completedAt: '2026-10-30T10:00:00Z', reviewedAt: null, redoRequested: false, supersededAt: null };
  const waiting = prun('itsLabStatusHtml')(student, LAB, { label: 'Prove It', prefix: 'its01', pendingText: 'x' });
  assert.match(waiting, /waiting for instructor review/);
  assert.doesNotMatch(waiting, /%/, 'nothing about a score while it waits');
}

// A critical error: "Critical Error - Not Passed" instead of 0% and the
// competency points, everywhere a student would see a score. The critical
// error's student line and the instructor's notes still show.
const CRITICAL = 'Critical Error - Not Passed';
const criticalGrade = { decision: 'returned', official_score: 0, critical_error: true, critical_error_reason: 'A student-facing critical line.',
  competency_scores: [{ id: 'triage', label: 'Triage', points: 22, earned: 0, justification: 'Check who owns it.' }], created_at: '2026-10-30T11:00:00Z' };
const criticalNotes = [
  { item_label: 'Triage', comment: 'Check who owns it.', created_at: '2026-10-30T11:00:00Z' },
  { item_label: 'Critical error', comment: 'A student-facing critical line.', created_at: '2026-10-30T11:00:00Z' },
  { item_label: 'Overall', comment: 'Redo it the approved way.', created_at: '2026-10-30T11:00:00Z' },
];
const criticalStudent = () => ({ userId: 's', trackCode: 'HDESK',
  latestLabAttemptByKey: { [LAB]: { completedAt: '2026-10-30T10:00:00Z', reviewedAt: '2026-10-30T11:00:00Z', redoRequested: true, supersededAt: null, officialScore: 0, criticalError: true } },
  openLabRedoFeedbackByLabKey: { [LAB]: criticalNotes } });

function testCriticalErrorMarkedLab() {
  const html = prun('itsProveMarkedLabHtml')(row({ redo_requested: true }), criticalGrade, criticalNotes);
  assert.match(html, new RegExp(`: ${CRITICAL}</p>`));
  assert.match(html, /data-its-prove-marked="critical"/);
  assert.doesNotMatch(html, /0%|\d+ \/ \d+|Your instructor’s score|Your score|: Passed</, 'no 0% and no competency points');
  assert.match(html, /Critical error:<\/strong> A student-facing critical line\./, 'the critical error\'s student line');
  assert.match(html, /Triage:<\/strong> Check who owns it\./, 'the instructor\'s notes');
  assert.match(html, /Redo it the approved way\./);
  // Without a critical error, a return is shown as before.
  const plain = prun('itsProveMarkedLabHtml')(row({ redo_requested: true }), { ...criticalGrade, critical_error: false, official_score: 40 }, criticalNotes);
  assert.match(plain, /Returned for revision/);
  assert.match(plain, /Your instructor’s score: <strong>40%/);
  assert.doesNotMatch(plain, new RegExp(CRITICAL));
}

function testCriticalErrorModulePageAndNotice() {
  const user = criticalStudent();
  const status = prun('itsLabStatusHtml')(user, LAB, { label: 'Prove It', prefix: 'its01', pendingText: 'x' });
  assert.match(status, new RegExp(`Prove It: ${CRITICAL}`));
  assert.match(status, /data-status="returned"/);
  assert.doesNotMatch(status, /%/);
  const notice = prun('itsRedoNoticeHtml')(user, [{ key: LAB, action: 'Reopen the Prove It.' }]);
  assert.match(notice, new RegExp(`${CRITICAL}\\. Returned for revision`));
  assert.match(notice, /Critical error:<\/strong> A student-facing critical line\./);
  assert.doesNotMatch(notice, /%/);
  // The Module 1 Prove It screen (the shared Learn It engine draws it).
  const program = prun(`PROGRAMS.find((p) => p.slug === 'it-support')`);
  const page = prun(`MODULE_LABS['it-support/1']`);
  user.enrollments = [{ programSlug: 'it-support', status: 'active', accessMode: 'full' }];
  // Start Here is finished, so the module's steps are open.
  const version = prun('ITS01_AUP_VERSION');
  user.remoteCaseState = { 'its-01': { 'its01-lms-validation-v1': { aupReadVersion: version, aupAcknowledged: true, aupVersion: version, orientationCheckCompleted: true } } };
  page.view(user, program);
  prun(`its01Learn.screen = 'prove'`);
  const screen = page.view(user, program);
  prun('its01Learn.screen = null');
  const from = screen.indexOf('id="its01-prove-it"');
  assert.ok(from >= 0, 'the Prove It card');
  const section = screen.slice(from, screen.indexOf('</section>', from));
  assert.match(section, new RegExp(`Prove It: ${CRITICAL}`));
  assert.match(section, new RegExp(`${CRITICAL}\\. Returned for revision`));
  // The card's "under 70%" line is the pass mark, not this student's score.
  assert.doesNotMatch(section.replace('under 70%', ''), /0%|See your score/);
  // A return without a critical error keeps its wording.
  user.latestLabAttemptByKey[LAB].criticalError = false;
  assert.match(prun('itsLabStatusHtml')(user, LAB, { label: 'Prove It', prefix: 'its01', pendingText: 'x' }), /Prove It returned for revision/);
  assert.match(prun('itsRedoNoticeHtml')(user, [{ key: LAB, action: 'x' }]), /Returned for revision: /);
}

function testCriticalErrorProgramCard() {
  const line = prun('truthfulLabLine');
  assert.match(line({ key: LAB, title: 'Prove It', status: 'returned', criticalError: true }), new RegExp(`Prove It: ${CRITICAL}, returned for revision\\.`));
  assert.match(line({ key: LAB, title: 'Prove It', status: 'returned', criticalError: false }), /Prove It returned for revision\./);
  const program = prun(`PROGRAMS.find((p) => p.slug === 'it-support')`);
  const user = { ...criticalStudent(), requiredLabsByModuleKey: { 'its-01': [LAB] }, remoteModuleProgress: {} };
  const card = prun('moduleCardState')(program, 'its-01', user, true);
  assert.equal(card.state, 'needs_redo');
  assert.equal(card.labs.find((lab) => lab.key === LAB).criticalError, true);
}

async function testCriticalErrorLoadedAtSignIn() {
  portal.supabaseResponder = (call) => {
    if (call.table === 'lab_attempts') return { data: [{ id: 'a1', lab_key: LAB, completed_at: '2026-10-30T10:00:00Z', reviewed_at: '2026-10-30T11:00:00Z', redo_requested: true, superseded_at: null }], error: null };
    if (call.table === 'lab_attempt_grades') return { data: [{ lab_attempt_id: 'a1', decision: 'returned', official_score: 0, critical_error: true, created_at: '2' }], error: null };
    return { data: [], error: null };
  };
  const details = await prun('fetchUserDetails')('student-1', 'HDESK');
  assert.equal(details.latestLabAttemptByKey[LAB].criticalError, true);
  // And when the course page re-reads the newest attempt.
  const user = { userId: 'student-1', trackCode: 'HDESK', latestLabAttemptByKey: {} };
  assert.equal(await prun('itsProveRefreshAttempt')(user, 'its-01', LAB), 'returned');
  assert.equal(user.latestLabAttemptByKey[LAB].criticalError, true);
  portal.supabaseResponder = () => ({ data: [], error: null });
}

async function testCriticalErrorRecords() {
  const { transcript, evidence } = await transcriptFor('it-support', 'HDESK',
    [recordRow({ redo_requested: true, official_grade: graded('returned', 0, '2026-10-30T12:00:00Z', { critical_error: true }) })], [moduleRow]);
  const moduleOne = transcript.modules.find((m) => m.moduleKey === 'its-01');
  assert.equal(moduleOne.grade, CRITICAL);
  assert.equal(moduleOne.score, null, 'no 0 on the transcript');
  assert.equal(moduleOne.completedAt, null);
  const newest = evidence.labs.filter((lab) => lab.labKey === LAB).pop();
  assert.equal(newest.completionStatus, CRITICAL);
  assert.equal(newest.score, null);
  // Never "assessments passed", even if an admin override keeps the module complete.
  const gate = prun('assessProgressGradesCompletion');
  const program = prun(`PROGRAMS.find((p) => p.slug === 'it-support')`);
  const capstone = { status: 'not_applicable' };
  const modules = [{ moduleKey: 'its-01', title: 'M1', completed: true, bestLabScore: null, official: { attempted: true, passed: false, critical: true } }];
  assert.equal(gate(program, modules, capstone, null).programCompletionAssessment.conditions.requiredAssessmentsPassed, false);
  modules[0].official = { attempted: true, passed: true, critical: false };
  modules[0].bestLabScore = 82;
  assert.equal(gate(program, modules, capstone, null).programCompletionAssessment.conditions.requiredAssessmentsPassed, true);
  // A resubmission after the critical error is in progress again.
  const resubmitted = await transcriptFor('it-support', 'HDESK', [
    recordRow({ id: 'old', redo_requested: true, official_grade: graded('returned', 0, '2026-10-30T12:00:00Z', { critical_error: true }) }),
    recordRow({ id: 'new', completed_at: '2026-10-30T15:00:00Z', reviewed_at: null }),
  ], [moduleRow]);
  assert.equal(resubmitted.transcript.modules.find((m) => m.moduleKey === 'its-01').grade, 'In progress');
  // The staff evidence record says the resubmission is awaiting review; the
  // older, replaced attempt says it doesn't count.
  assert.deepEqual(JSON.parse(JSON.stringify(resubmitted.evidence.labs.filter((lab) => lab.labKey === LAB).map((lab) => lab.completionStatus))), ['Earlier attempt: doesn’t count toward the grade', 'Awaiting review'],
    'only the standing (newest) attempt carries the label');
  assert.deepEqual(JSON.parse(JSON.stringify(resubmitted.studentEvidence.labs.filter((lab) => lab.labKey === LAB).map((lab) => lab.completionStatus))), ['In progress', 'In progress'],
    'the student\'s own download keeps "In progress"');
}

// After a correction the student sees only the newest decision's notes.
function testStudentSeesOnlyTheLatestDecisionsNotes() {
  const approved = { lab_attempt_id: 'a', item_label: 'Overall', comment: 'Note on the approval.', created_at: '2026-10-30T10:00:00.100+00:00' };
  const corrected = { lab_attempt_id: 'a', item_label: 'Overall', comment: 'Note on the correction.', created_at: '2026-10-30T11:00:00.200+00:00' };
  const latest = { decision: 'returned', official_score: null, competency_scores: [], created_at: '2026-10-30T11:00:00.200+00:00' };
  const notes = prun('latestDecisionNotes');
  assert.deepEqual(JSON.parse(JSON.stringify(notes([approved, corrected], latest))), [JSON.parse(JSON.stringify(corrected))]);
  assert.equal(notes([approved, corrected], null).length, 2, 'no grade: nothing to compare, nothing hidden');
  const html = prun('itsProveMarkedLabHtml')(row({ redo_requested: true }), latest, [approved, corrected]);
  assert.match(html, /Note on the correction\./);
  assert.doesNotMatch(html, /Note on the approval/);
}

// The instructor's panel: every decision on the attempt, with its notes.
const correctedHistory = () => prun('labDecisionsWithNotes')([
  { decision: 'returned', official_score: null, competency_scores: [], correction_reason: 'Approved by mistake.', created_at: '2026-10-30T11:00:00.200+00:00' },
  { decision: 'approved', official_score: 70, competency_scores: [{ id: 'triage', label: 'Triage', points: 22, earned: 20, justification: 'Close <enough>.' }], critical_error: false, efficiency_feedback: 'Took a while.', created_at: '2026-10-30T10:00:00.100+00:00' },
], [
  { item_label: 'Triage', comment: 'Close <enough>.', created_at: '2026-10-30T10:00:00.100+00:00' },
  { item_label: 'Efficiency', comment: 'Took a while.', created_at: '2026-10-30T10:00:00.100+00:00' },
  { item_label: 'Overall', comment: 'Note on the <approval>.', created_at: '2026-10-30T10:00:00.100+00:00' },
  { item_label: 'Overall', comment: 'Note on the correction.', created_at: '2026-10-30T11:00:00.200+00:00' },
]);

function testPanelShowsEveryDecisionWithItsNotes() {
  const history = correctedHistory();
  assert.deepEqual(JSON.parse(JSON.stringify(history.map((d) => d.notes.map((n) => n.comment)))), [['Note on the correction.'], ['Close <enough>.', 'Took a while.', 'Note on the <approval>.']]);
  const panel = prun('itsProveReviewPanel')(row({ official_grade: history[0], official_grade_history: history }));
  assert.ok(panel.indexOf('Current decision: Returned no score entered, Oct 30') < panel.indexOf('Approved 70%, Oct 30, replaced by a correction'), 'newest first');
  assert.match(panel, /Correction:<\/strong> Approved by mistake\./);
  assert.match(panel, /Note on the correction\./);
  const older = panel.slice(panel.indexOf('<details', panel.indexOf('data-its-prove-decisions')));
  assert.match(older, /^<details [^>]*data-its-prove-older-decision>/, 'the older decision starts collapsed');
  assert.match(older, /Official grade: 70%/);
  assert.match(older, /Triage:<\/strong> 20 \/ 22/);
  assert.match(older, /Efficiency:<\/strong> Took a while\./);
  assert.ok(older.includes('Note on the &lt;approval&gt;.'), 'notes are escaped');
  assert.equal(older.split('Close &lt;enough&gt;.').length, 2, 'a justification shows once, beside its competency');
  assert.equal(older.split('Took a while.').length, 2, 'and so does Efficiency');

  const critical = prun('labDecisionsWithNotes')([{ decision: 'returned', official_score: null, competency_scores: [], critical_error: true, critical_error_reason: 'Reason.', created_at: '2026-10-30T10:00:00Z' }], [{ item_label: 'Critical error', comment: 'Reason.', created_at: '2026-10-30T10:00:00Z' }]);
  const one = prun('itsProveReviewPanel')(row({ official_grade: critical[0], official_grade_history: critical }));
  assert.match(one, /Critical error:<\/strong> Reason\./);
  assert.doesNotMatch(one, /replaced by a correction/, 'one decision, nothing replaced');
  assert.doesNotMatch(one, /data-its-prove-older-decision>/);
}

async function testHistoryReadsOnlyForOfficialGradeLabs() {
  const apply = prun('applyOfficialGradeHistory');
  portal.supabaseCalls.length = 0;
  portal.supabaseResponder = () => ({ data: [], error: null });
  const other = await apply([{ id: 'u', lab_key: 'lab-its-02-vm-build', score: 85, official_grade: null }, { id: 's', lab_key: 'lab-identity-investigation', score: 90 }]);
  assert.equal(portal.supabaseCalls.length, 0, 'other labs make no extra read');
  assert.equal(other[0].official_grade_history, undefined);

  portal.supabaseResponder = (call) => (call.table === 'lab_attempt_grades'
    ? { data: [{ lab_attempt_id: 'p', decision: 'approved', official_score: 82, created_at: '2026-10-30T11:00:00Z' }], error: null }
    : { data: [{ lab_attempt_id: 'p', item_label: 'Overall', comment: 'Good.', created_at: '2026-10-30T11:00:00Z' }], error: null });
  const [loaded] = await apply([{ id: 'p', lab_key: LAB, official_grade: { decision: 'approved', official_score: 82 } }]);
  assert.equal(loaded.official_grade_history[0].notes[0].comment, 'Good.');

  // A failed read: the current grade still shows, and the panel says what's missing.
  portal.supabaseResponder = (call) => (call.table === 'lab_attempt_feedback' ? { data: null, error: { message: 'network' } } : { data: [], error: null });
  const grade = { decision: 'approved', official_score: 82, competency_scores: [] };
  const [failed] = await apply([{ ...row(), official_grade: grade }]);
  assert.equal(failed.official_grade_history, null);
  const panel = prun('itsProveReviewPanel')(failed);
  assert.match(panel, /Official grade: 82%/);
  assert.match(panel, /couldn’t be loaded/);
  portal.supabaseResponder = () => ({ data: [], error: null });
}

// Lab Attempts instructions. The first string is the wording every tab had
// before official grades; it must not change for a tab without one.
function testLabAttemptsInstructions() {
  const unchanged = "Each pill is a module phase's latest attempt — click one to open it. The score is the system's pregrade; your approval is what unlocks the next module.";
  // 2026-12-13: on a Help Desk tab, approval no longer unlocks; a return locks.
  // 2026-12-20: the help text names only the modules after the returned one.
  const helpDeskText = unchanged.replace('your approval is what unlocks the next module', 'returning an attempt locks only the modules after it until the student resubmits');
  const panel = prun('adminLabAttemptsPanel');
  const soc = { id: 's', user_id: 'u', student_id: '9900000002-SOCAN', track_code: 'SOCAN', lab_key: 'lab-identity-investigation', score: 90, pass_threshold: 70, completed_at: '2026-10-30T10:00:00Z' };
  const helpDesk = { ...soc, id: 'h', track_code: 'HDESK', lab_key: 'lab-its-02-vm-build' };
  assert.ok(panel().includes(`Nothing awaiting review. ${unchanged}`), 'no attempts');
  assert.ok(panel({ pendingRows: [soc] }).includes(`1 awaiting your review.</strong> ${unchanged}`), 'SOC');
  assert.ok(panel({ gradedRows: [helpDesk] }).includes(helpDeskText), 'another Help Desk lab');
  assert.doesNotMatch(panel({ pendingRows: [soc] }), /official-grade|grading sheet/);

  const official = row({ pass_threshold: '70.00' });
  const mixed = panel({ pendingRows: [official], gradedRows: [helpDesk] });
  assert.match(mixed, /your grade on the grading sheet is the official score, and Approve is only available at 70 or more with no critical error\./);
  assert.match(mixed, /On every other lab, the score is the system's pregrade; returning an attempt locks only the modules after it until the student resubmits\./);
  // Status key labels are Title Case.
  const key = panel().match(/aria-label="Status key">([\s\S]*?)<\/div>/)[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  assert.equal(key, 'Under Review Passed Completed (Practice, No Score) Returned / Failed Not Reviewed (Replaced)');
  assert.doesNotMatch(mixed, /click one to open it\. The score is the system's pregrade/, 'the old sentence no longer speaks for every lab');
  assert.match(panel({ gradedRows: [row({ pass_threshold: 75 })] }), /available at 75 or more/, 'the mark comes from the attempt, not this file');
}

async function testStudentReadsTheScoreFromTheServerAtSignIn() {
  portal.supabaseCalls.length = 0;
  portal.supabaseResponder = (call) => {
    if (call.table === 'lab_attempts') return { data: [
      { id: 'a1', lab_key: LAB, completed_at: '2026-10-30T10:00:00Z', reviewed_at: '2026-10-30T11:00:00Z', redo_requested: false, superseded_at: null },
      { id: 'a2', lab_key: 'lab-its-01-ticket-triage', completed_at: '2026-10-29T10:00:00Z', reviewed_at: '2026-10-29T11:00:00Z', redo_requested: false, superseded_at: null },
    ], error: null };
    if (call.table === 'lab_attempt_grades') return { data: [
      { lab_attempt_id: 'a1', decision: 'returned', official_score: 60, created_at: '1' },
      { lab_attempt_id: 'a1', decision: 'approved', official_score: 82, created_at: '2' },
    ], error: null };
    return { data: [], error: null };
  };
  const details = await prun('fetchUserDetails')('student-1', 'HDESK');
  assert.equal(details.latestLabAttemptByKey[LAB].officialScore, 82, 'the newest decision');
  assert.equal(details.latestLabAttemptByKey['lab-its-01-ticket-triage'].officialScore, undefined);
  const grades = portal.supabaseCalls.filter((call) => call.table === 'lab_attempt_grades');
  assert.equal(grades.length, 1);
  portal.supabaseCalls.length = 0;
  portal.supabaseResponder = (call) => (call.table === 'lab_attempts'
    ? { data: [{ id: 's1', lab_key: 'lab-identity-investigation', completed_at: '2026-10-29T10:00:00Z', reviewed_at: '2026-10-29T11:00:00Z', redo_requested: false, superseded_at: null }], error: null }
    : { data: [], error: null });
  await prun('fetchUserDetails')('soc-student', 'SOCAN');
  assert.equal(portal.supabaseCalls.filter((call) => call.table === 'lab_attempt_grades').length, 0, 'other labs make no extra read');
}

async function testRecordsReportTheOfficialScore() {
  portal.supabaseResponder = (call) => (call.table === 'lab_attempt_grades'
    ? { data: [{ lab_attempt_id: 'p', decision: 'approved', official_score: 82, created_by: 'staff-1', created_at: '2026-10-30T11:00:00Z' }], error: null }
    : { data: [], error: null });
  const rows = [
    { id: 'p', lab_key: LAB, score: null, state: 'complete', pass_threshold: 70, completed_at: '2026-10-30T10:00:00Z', reviewed_at: '2026-10-30T11:00:00Z', redo_requested: false },
    { id: 'u', lab_key: 'lab-its-02-vm-build', score: 85, state: 'complete' },
    { id: 'w', lab_key: LAB, score: null, state: 'complete' },
  ];
  await prun('applyOfficialLabGrades')(rows);
  assert.equal(rows[0].score, 82);
  assert.equal(rows[0].official_grade.created_by, 'staff-1');
  assert.equal(rows[1].score, 85, 'other labs keep their score');
  assert.equal(rows[1].official_grade, undefined);
  assert.equal(rows[2].score, null, 'no grade, no score');
  const scores = prun('computeModuleScores')(prun(`PROGRAMS.find((p) => p.slug === 'it-support')`), [], rows);
  const moduleOne = scores.find((m) => m.moduleKey === 'its-01');
  assert.equal(moduleOne.bestLabScore, 82, 'Module 1\'s records show the official grade');
}

// Records use the newest standing decision, official-grade labs only.
const recordRow = (extra = {}) => ({ id: 'x', lab_key: LAB, state: 'complete', score: null, pass_threshold: 70, started_at: '2026-10-30T09:00:00Z', completed_at: '2026-10-30T10:00:00Z', reviewed_at: '2026-10-30T12:00:00Z', redo_requested: false, official_grade: null, result: {}, ...extra });
const graded = (decision, score, at = '2026-10-30T12:00:00Z', extra = {}) => ({ decision, official_score: score, created_at: at, ...extra });
const moduleRow = { module_key: 'its-01', state: 'complete', percent: 100, started_at: '2026-10-29T09:00:00Z', completed_at: '2026-10-29T10:00:00Z' };

async function transcriptFor(slug, track, rows, modules) {
  const program = prun(`PROGRAMS.find((p) => p.slug === '${slug}')`);
  portal.supabaseResponder = (call) => {
    if (call.table === 'module_progress') return { data: modules, error: null };
    if (call.table === 'lab_attempts') return { data: rows.map((row) => ({ ...row })), error: null };
    if (call.table === 'lab_attempt_grades') return { data: rows.filter((row) => row.official_grade).map((row) => ({ lab_attempt_id: row.id, ...row.official_grade })), error: null };
    return { data: call.table === 'students' ? null : [], error: null };
  };
  const identity = { userId: 'u', trackCode: track, program };
  const transcript = await prun('buildTranscriptData')('sid', identity);
  // The staff download (staffLabels) and the student's own download.
  const evidence = await prun('buildEvidencePacketData')('sid', { ...identity, staffLabels: true });
  const studentEvidence = await prun('buildEvidencePacketData')('sid', identity);
  portal.supabaseResponder = () => ({ data: [], error: null });
  return { transcript, evidence, studentEvidence };
}

async function testRecordsUseTheStandingDecision() {
  const check = async (rows, expected, label) => {
    const { transcript, evidence, studentEvidence } = await transcriptFor('it-support', 'HDESK', rows, [moduleRow]);
    const row = transcript.modules.find((m) => m.moduleKey === 'its-01');
    // The student's own download never shows the staff labels.
    assert.equal(studentEvidence.labs.filter((lab) => lab.labKey === LAB).pop().completionStatus, expected.grade, `${label}: student download status`);
    assert.equal(row.score, expected.score, `${label}: transcript score`);
    assert.equal(row.grade, expected.grade, `${label}: transcript grade`);
    assert.equal(row.completedAt, expected.date, `${label}: transcript date`);
    const newest = evidence.labs.filter((lab) => lab.labKey === LAB).pop();
    assert.equal(newest.score, expected.score, `${label}: evidence score`);
    // The staff evidence record names a waiting or returned attempt; the
    // transcript keeps "In progress".
    assert.equal(newest.completionStatus, expected.evidence || expected.grade, `${label}: evidence status`);
    assert.equal(newest.completedAt, expected.date, `${label}: evidence date`);
    return row;
  };
  const inProgress = { score: null, grade: 'In progress', date: null };
  const returnedRecord = { ...inProgress, evidence: 'Returned' };
  await check([recordRow({ redo_requested: true, official_grade: graded('returned', 58) })], returnedRecord, 'returned 58');
  await check([recordRow({ official_grade: graded('approved', 83) })], { score: 83, grade: 'Pass', date: '2026-10-30T12:00:00Z' }, 'approved 83');
  await check([recordRow({ redo_requested: true, official_grade: graded('returned', null, '2026-10-30T13:00:00Z', { correction_reason: 'Approved by mistake.' }) })], returnedRecord, 'approved 100, then corrected');
  await check([recordRow({ reviewed_at: null })], { ...inProgress, evidence: 'Awaiting review' }, 'waiting');
  // Never reach back to an older attempt, or a practice lab in the same module.
  await check([
    recordRow({ id: 'old', official_grade: graded('approved', 83) }),
    recordRow({ id: 'new', completed_at: '2026-10-30T15:00:00Z', redo_requested: true, official_grade: graded('returned', 58, '2026-10-30T16:00:00Z') }),
    { id: 'practice', lab_key: 'lab-its-01-ticket-triage', state: 'complete', score: 100, started_at: '2026-10-29T09:00:00Z', completed_at: '2026-10-29T10:00:00Z', result: {} },
  ], returnedRecord, 'older approval, newer return');
  // A higher returned score doesn't beat the newer approval; the older row shows nothing.
  const { evidence } = await transcriptFor('it-support', 'HDESK', [
    recordRow({ id: 'old', redo_requested: true, official_grade: graded('returned', 91) }),
    recordRow({ id: 'new', completed_at: '2026-10-30T15:00:00Z', official_grade: graded('approved', 83, '2026-10-30T16:00:00Z') }),
  ], [moduleRow]);
  const proveRows = evidence.labs.filter((lab) => lab.labKey === LAB);
  assert.deepEqual(JSON.parse(JSON.stringify(proveRows.map((lab) => lab.score))), [null, 83]);
  // A module nobody attempted keeps its existing line: never a Fail.
  const none = await transcriptFor('it-support', 'HDESK', [], []);
  assert.equal(none.transcript.modules.find((m) => m.moduleKey === 'its-01').grade, 'Not attempted');
}

async function testOtherLabsRecordsAreUnchanged() {
  const soc = prun(`PROGRAMS.find((p) => p.slug === 'soc-analyst')`);
  const key = Object.keys(soc.modules)[0];
  const lab = prun(`LABS.find((l) => l.module === ${JSON.stringify(key)})`).key;
  const started = '2026-10-29T09:00:00Z';
  const finished = '2026-10-29T10:00:00Z';
  const { transcript, evidence } = await transcriptFor('soc-analyst', 'SOCAN', [{ id: 's', lab_key: lab, state: 'complete', score: 85, started_at: started, completed_at: finished, result: {} }], [{ module_key: key, state: 'complete', percent: 100, started_at: started, completed_at: finished }]);
  const row = transcript.modules.find((m) => m.moduleKey === key);
  assert.equal(row.title, soc.modules[key].title);
  assert.equal(row.startedAt, started);
  assert.equal(row.completedAt, finished);
  assert.equal(row.progressState, 'Complete');
  assert.equal(row.score, 85);
  assert.equal(row.grade, 'Pass');
  const entry = evidence.labs.find((item) => item.labKey === lab);
  assert.equal(entry.completionStatus, 'Complete');
  assert.equal(entry.score, 85);
  assert.equal(entry.completedAt, finished);
  // A below-pass SOC lab keeps its Fail: only official-grade labs drop it.
  const low = await transcriptFor('soc-analyst', 'SOCAN', [{ id: 's', lab_key: lab, state: 'complete', score: 40, started_at: started, completed_at: finished, result: {} }], [{ module_key: key, state: 'in_progress', percent: 50, started_at: started, completed_at: null }]);
  assert.equal(low.transcript.modules.find((m) => m.moduleKey === key).grade, 'Fail');

  // Student detail keeps its cells word for word on other labs.
  const cells = prun('adminLabRecordCells')({ id: 's', lab_key: lab, state: 'complete', score: 85, completed_at: finished }, []);
  assert.ok(cells.includes('>Complete</span>'));
  assert.ok(cells.includes('85.0'));
  assert.ok(prun('adminModuleStatusHtml')({ module_key: key, state: 'complete' }, []).includes('>Complete</span>'));
}

function testStudentDetailUsesTheStandingDecision() {
  const cells = prun('adminLabRecordCells');
  const returned = recordRow({ redo_requested: true, official_grade: graded('returned', 58), score: 58 });
  const html = cells(returned, [returned]);
  assert.match(html, />Returned</);
  assert.doesNotMatch(html, /58|Complete|Fail|Awaiting review|data-admin-open-attempt/);
  // A submission waiting for its review says so, with a link to its pill on
  // the Lab Attempts tab (key: student id | item name).
  const student = { student_id: 'MNT-HD-0001', track_code: 'HDESK', user_id: 'u' };
  const waiting = recordRow({ id: 'w', reviewed_at: null });
  const waitingHtml = cells(waiting, [waiting], student);
  assert.match(waitingHtml, />Awaiting review</);
  assert.ok(waitingHtml.includes('data-admin-open-attempt="MNT-HD-0001|Module 1 · PROVE IT"'), waitingHtml);
  assert.match(waitingHtml, />Open attempt</);
  assert.doesNotMatch(cells(waiting, [waiting]), /data-admin-open-attempt/, 'no student row, no link');
  // The link's key is the pill the Lab Attempts tab shows for that attempt.
  const panel = prun('adminLabAttemptsPanel')({ pendingRows: [{ ...waiting, user_id: 'u', student_id: 'MNT-HD-0001', track_code: 'HDESK' }] });
  assert.ok(panel.includes('data-attempt-chip="MNT-HD-0001|Module 1 · PROVE IT"'), 'the Lab Attempts tab has the same pill');
  // An older attempt replaced by a newer submission says it doesn't count, with no link.
  const older = recordRow({ id: 'o', redo_requested: true, official_grade: graded('returned', 58) });
  const newer = recordRow({ id: 'n', completed_at: '2026-10-30T15:00:00Z', reviewed_at: null });
  assert.match(cells(older, [older, newer], student), />Earlier attempt: doesn’t count toward the grade</);
  assert.doesNotMatch(cells(older, [older, newer], student), /data-admin-open-attempt/);
  assert.match(cells(newer, [older, newer], student), />Awaiting review</);
  // A critical error keeps its own label.
  const critical = recordRow({ redo_requested: true, official_grade: graded('returned', 0, '2026-10-30T12:00:00Z', { critical_error: true }) });
  assert.match(cells(critical, [critical], student), />Critical Error - Not Passed</);
  const approved = recordRow({ official_grade: graded('approved', 83), score: 83 });
  const passed = cells(approved, [approved]);
  assert.match(passed, />Passed</);
  assert.match(passed, /83\.0/);
  const moduleStatus = prun('adminModuleStatusHtml');
  assert.match(moduleStatus(moduleRow, [returned]), />Returned</);
  assert.match(moduleStatus(moduleRow, [waiting]), />Awaiting review</);
  assert.match(moduleStatus(moduleRow, [critical]), />Critical Error - Not Passed</);
  assert.match(moduleStatus(moduleRow, [approved]), />Passed</);
  assert.match(moduleStatus(moduleRow, []), />Complete</, 'nothing attempted: as before');
}

const tests = [
  testRubricIsTheApprovedOne, testTotalAndApproveRules, testCardOrderAndContent, testTicketNumberAndBlockedCommands, testOtherLabsKeepTheirCard,
  testSubmitSendsTheGradeOnce, testReturnWithNoScoreSendsNone, testIncompleteScoresStayInTheBrowser, testFailedSaveKeepsTheWork,
  testDecidedRecordAndReturnButton, testStudentResult, testStudentSeesOnlyTheLatestDecisionsNotes, testPanelShowsEveryDecisionWithItsNotes, testHistoryReadsOnlyForOfficialGradeLabs, testLabAttemptsInstructions, testRecordsUseTheStandingDecision, testOtherLabsRecordsAreUnchanged, testStudentDetailUsesTheStandingDecision, testStudentReadsTheScoreFromTheServerAtSignIn, testRecordsReportTheOfficialScore,
  testCriticalErrorMarkedLab, testCriticalErrorModulePageAndNotice, testCriticalErrorProgramCard, testCriticalErrorLoadedAtSignIn, testCriticalErrorRecords,
];
(async () => {
  let failed = 0;
  for (const test of tests) {
    try { await test(); console.log(`ok   ${test.name}`); } catch (error) { failed += 1; console.error(`FAIL ${test.name}\n${error.stack}`); }
  }
  if (failed) { console.error(`${failed} of ${tests.length} failed`); process.exit(1); }
  console.log(`all ${tests.length} passed`);
})();
