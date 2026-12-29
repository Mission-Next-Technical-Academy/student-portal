// Staff Labs table and Lab Attempts labels: what each row says, never what it stores.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
const src = fs.readFileSync(path.join(__dirname, '..', 'portal', 'app.js'), 'utf8');

// A submitted lab (the generic Assessment Lab saves state 'submitted') reads
// Submitted in a neutral colour, never "Not Started" next to a date.
assert.equal(ctx.adminStateLabel('submitted'), 'Submitted');
assert.notEqual(ctx.adminStateColor('submitted'), ctx.adminStateColor('complete'));
assert.notEqual(ctx.adminStateColor('submitted'), ctx.adminStateColor('not_started'));
assert.equal(ctx.adminStateLabel('complete'), 'Complete', 'module rows and records keep Complete');

// The generic Assessment Lab key reads as its module, by display number
// (its-03 is Module 5), not as the raw key or under "Other labs".
assert.equal(ctx.adminLabLabel('its-03-assessment-module', 'HDESK'), 'Module 5 · Assessment Lab');
assert.equal(ctx.adminLabLabel('its-03-assessment-module'), 'Assessment Lab');
assert.equal(ctx.adminLabLabel('lab-its-10-practice-tickets', 'HDESK'), 'Lab 2.10 · Practice Tickets');
const meta = ctx.adminGradingLabMeta({ lab_key: 'its-03-assessment-module', track_code: 'HDESK' });
assert.equal(meta.itemName, 'Module 5 · Assessment Lab');
assert.match(meta.moduleLabel, /^Module 5 · /);
assert.equal(meta.kind, 'LAB', 'the queue split reads kind; it stays as it was');
// The Assessment Lab still waits on an instructor, as before.
const hdeskRows = [
  { id: 'a1', user_id: 'u1', student_id: 'S-1', track_code: 'HDESK', lab_key: 'its-03-assessment-module', score: null, completed_at: '2026-12-01T10:00:00Z' },
  { id: 'a2', user_id: 'u1', student_id: 'S-1', track_code: 'HDESK', lab_key: 'lab-its-03-prove-it', score: 72, completed_at: '2026-12-01T11:00:00Z' },
];
const split = ctx.normalizeAdminTrackData({ rows: [], activeTrackCode: 'HDESK', activeStudents: [], gradingQueueRows: hdeskRows, openLabRedoRows: [], facultyMessageRows: [] });
assert.deepEqual(Array.from(split.trackGradingQueueRows, (r) => r.id).sort(), ['a1', 'a2']);
// Its pill stays apart from the module's real Prove It pill.
const queueHtml = ctx.adminLabAttemptsPanel({ pendingRows: split.trackGradingQueueRows });
assert.match(queueHtml, /data-attempt-chip="S-1\|Module 5 · Assessment Lab"/);
assert.match(queueHtml, /data-attempt-chip="S-1\|Module 5 · PROVE IT"/);
assert.doesNotMatch(queueHtml, /Other labs/);

// Labs table on the student record: a lab with no official grade reads
// Submitted (not green Complete) under a "Submitted" column, in module order.
const student = { student_id: 'S-1', user_id: 'u1', track_code: 'HDESK' };
const labRows = [
  { id: 'l1', lab_key: 'lab-its-02-vm-build', state: 'complete', score: null, completed_at: '2026-12-02T10:00:00Z' },
  { id: 'l2', lab_key: 'lab-its-10-priority-queue', state: 'complete', score: null, completed_at: '2026-12-01T10:00:00Z' },
  { id: 'l3', lab_key: 'its-03-assessment-module', state: 'submitted', score: null, completed_at: '2026-12-03T10:00:00Z' },
];
const detail = ctx.renderStudentDetail(student, [], labRows, [], null);
const labTable = detail.slice(detail.indexOf('>Lab</th>'));
assert.match(labTable, />Submitted<\/th>/);
assert.doesNotMatch(labTable, />Completed<\/th>/);
assert.doesNotMatch(labTable, /#22c55e/, 'no green without an official pass');
assert.doesNotMatch(labTable, />Not Started</);
assert.doesNotMatch(labTable, /its-03-assessment-module/);
const order = ['Lab 2.9', 'Build Your Windows Client VM', 'Module 5 · Assessment Lab'].map((t) => labTable.indexOf(t));
assert.ok(order.every((i) => i >= 0) && order[0] < order[1] && order[1] < order[2], `labs listed by module number: ${order}`);

// Only Help Desk turns a finished lab without an official grade into
// Submitted. A finished SOC lab keeps green Complete on SOC staff screens.
const socCells = ctx.adminLabRecordCells({ lab_key: 'lab-identity-investigation', state: 'complete', score: 90, completed_at: '2026-12-01T10:00:00Z' }, [], { student_id: 'S-2', track_code: 'SOCAN' });
assert.match(socCells, />Complete</);
assert.match(socCells, /#22c55e/);
const hdPracticeCells = ctx.adminLabRecordCells({ lab_key: 'lab-its-10-practice-tickets', state: 'complete', score: null, completed_at: '2026-12-01T10:00:00Z' }, [], student);
assert.match(hdPracticeCells, />Submitted</);
assert.doesNotMatch(hdPracticeCells, /#22c55e/);

// Lab Attempts: a scoreless practice row is Completed, not Passed. A scored
// one and an approved scoreless Prove It keep Passed.
const practice = { id: 'p1', user_id: 'u1', student_id: 'S-1', track_code: 'HDESK', lab_key: 'lab-its-10-practice-tickets', score: null, completed_at: '2026-12-01T10:00:00Z' };
const practiceHtml = ctx.adminLabAttemptsPanel({ autogradedRows: [practice] });
assert.match(practiceHtml, /Module 2 · PRACTICE IT<\/span><\/span>\s*<span class="flex-shrink-0 tabular-nums">Completed/);
const approved = { ...hdeskRows[0], reviewed_at: '2026-12-02T10:00:00Z', redo_requested: false };
assert.match(ctx.adminLabAttemptsPanel({ gradedRows: [approved] }), /tabular-nums">Passed/);
assert.match(practiceHtml, /Completed \(Practice, No Score\)/, 'the legend names it');
const completedChip = practiceHtml.slice(practiceHtml.indexOf('data-attempt-chip='), practiceHtml.indexOf('</button>'));
assert.doesNotMatch(completedChip, /green/, 'green means passed; Completed is not green');

// Student Progress says Passed, as the rail does.
assert.ok(src.includes("const label = standing.passed ? 'Passed'"), 'module status says Passed');
assert.ok(src.includes("record.state === 'complete' ? 'Passed' : record.status"), 'Labs table says Passed');

// "Open attempt" carries the student's program, so it can open that
// program's Lab Attempts tab when none (or another) is selected.
assert.ok(src.includes('data-admin-open-attempt-track="${esc(student.track_code)}"'), 'Open attempt carries the program');
const handler = src.slice(src.indexOf("const openAttemptBtn = event.target.closest('[data-admin-open-attempt]')")).slice(0, 2500);
assert.ok(handler.includes('resolveAdminTrackCode('), 'the program code is checked before routing');
assert.ok(handler.includes("adminActiveTab = 'grading'") && handler.includes('adminOpenAttemptPanel = key'), 'opens on Lab Attempts');
assert.ok(handler.includes('[data-grading-filter]'), 'clears a filter that hides the card');

// Report preview Cancel changes colour on hover.
assert.ok(src.includes('data-action="admin-cancel-report-preview" class="text-gray-600 hover:text-gray-800'), 'Cancel hover');

console.log('staff-lab-labels: ok');
