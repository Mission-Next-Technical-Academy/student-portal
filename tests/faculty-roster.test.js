// Faculty/admin roster fixes (UAT 2026-10-21, B5/B14/B6).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
const base = { student_id: '4437023872-SOCAN', user_id: 'u1', track_code: 'SOCAN', is_enrolled: true, enrolled: true };

// B5: the faculty view has no work_items_* columns; the card must fall back to
// the technical figures instead of "0 / 18".
const facultyRow = ctx.normalizeAdminProgramProgressRows([{ ...base, technical_completed: 12, technical_required: 12, technical_percent: 100 }]);
let html = ctx.adminProgramRoster(facultyRow);
assert.match(html, /Coursework 12 \/ 12/);
assert.doesNotMatch(html, /\/ 18/);
const partial = ctx.normalizeAdminProgramProgressRows([{ ...base, student_id: '1600192140-SOCAN', user_id: 'u2', technical_completed: 1, technical_required: 12, technical_percent: 8.3 }]);
assert.match(ctx.adminProgramRoster(partial), /Coursework 1 \/ 12/);
const cohortRows = ctx.normalizeAdminProgramProgressRows([
  { ...base, student_id: 'SOC-COHORT-A', cohort_id: 'cohort-a', cohort_name: 'SOC Fall' },
  { ...base, student_id: 'SOC-COHORT-B', cohort_id: 'cohort-b', cohort_name: 'SOC Spring' },
  { ...base, student_id: 'SOC-NO-COHORT', cohort_id: null, cohort_name: null },
]);
const cohortHtml = ctx.adminProgramRoster(cohortRows, { cohortFilter: true });
assert.match(cohortHtml, /data-admin-roster-cohort-filter/);
assert.match(cohortHtml, /SOC Fall/);
assert.match(cohortHtml, /SOC Spring/);
assert.match(cohortHtml, /No cohort assigned/);
assert.match(cohortHtml, /data-roster-cohort="cohort-a"/);
const selectedCohortHtml = ctx.adminProgramRoster(cohortRows, { cohortFilter: true, selectedCohort: 'cohort-a' });
assert.match(selectedCohortHtml, /data-roster-cohort="cohort-b" hidden/);
// The admin view still reports its own work-item totals (technical + M360).
const adminRow = ctx.normalizeAdminProgramProgressRows([{ ...base, technical_completed: 12, technical_required: 12, technical_percent: 100, m360_required: true, work_items_completed: 12, work_items_required: 18, work_items_percent: 66.7 }]);
assert.match(ctx.adminProgramRoster(adminRow), /Coursework 12 \/ 18/);

// B6: override button only for global admins; blank percent shows a dash.
const detail = (can, percent) => ctx.renderStudentDetail({ ...base, track_code: 'SOCAN' }, [{ module_key: 'soc-m01', state: 'in_progress', percent, admin_override: false }], [], [], null, [], [], [], false, can);
assert.doesNotMatch(detail(false, null), /data-admin-module-override|Mark complete \(override\)/);
assert.match(detail(true, 40), /data-admin-module-override/);
assert.match(detail(false, null), /text-gray-600">—<\/td>/);
assert.match(detail(true, 40), /40%/);
// The 9th argument is master's canEditName; it alone must not show the override.
assert.doesNotMatch(ctx.renderStudentDetail({ ...base, track_code: 'SOCAN' }, [{ module_key: 'soc-m01', state: 'in_progress', percent: 40, admin_override: false }], [], [], null, [], [], [], true), /data-admin-module-override/);

// B14: grading decisions must re-read the roster rather than reuse the snapshot.
const src = fs.readFileSync(path.join(__dirname, '..', 'portal', 'app.js'), 'utf8');
const fn = src.slice(src.indexOf('async function submitGradingDecision'));
const body = fn.slice(0, fn.indexOf('\n  }\n'));
assert.match(body, /render\(\{ reuseAdminRoster: false \}\)/);
assert.doesNotMatch(body, /reuseAdminRoster: true/);

// The test-account checkbox and Reset Progress sit in the student-ID cell, so
// they are on screen without scrolling the roster sideways.
const rosterRow = src.slice(src.indexOf('<tr class="border-b border-gray-100 hover:bg-gray-50 transition-colors admin-table-row'));
const idCell = rosterRow.slice(0, rosterRow.indexOf('</td>'));
assert.match(idCell, /\$\{testAccountRosterControlsHtml\(row, instructorDashboard\)\}/, 'test-account controls in the student-ID cell');
assert.equal(src.split('${testAccountRosterControlsHtml(row, instructorDashboard)}').length, 2, 'and only there');

(async () => {
  // Provisional Completion needs the M360 requirement too: the view's
  // "completed" is technical work only.
  // The view still gives such a student a completion date: it must go either way.
  const hd = (id, m360) => ({ track_code: 'HDESK', status: 'completed', user_id: id, student_id: `S-${id}`, program_requirements_complete: m360, completionDate: '2026-11-30', completion_date: '2026-11-30' });
  ctx.supabaseResponder = (call) => {
    if (call.table === 'portfolio_artifacts') return { data: ['u-m', 'u-r', 'u-p'].map((id) => ({ id: `art-${id}`, user_id: id, submitted_at: '2026-11-30T10:00:00Z' })), error: null };
    if (call.table === 'capstone_reviews') return { data: [{ artifact_id: 'art-u-r', user_id: 'u-r', review_status: 'changes_requested' }], error: null };
    if (call.table === 'capstone_submissions') return { data: ['u-m', 'u-r', 'u-p'].map((id) => ({ user_id: id, answers: {} })), error: null };
    return { data: null, error: null };
  };
  const [noM360, returned, provisional] = [hd('u-m', false), hd('u-r', false), hd('u-p', true)];
  await ctx.mergeProvisionalCompletion([noM360, returned, provisional]);
  assert.equal(noM360.status, 'active', 'M360 not done: not Provisional Completion');
  assert.equal(noM360.provisionalCompletion, undefined);
  assert.equal(noM360.completionDate, null, 'and no completion date');
  assert.equal(noM360.completion_date, null);
  assert.equal(returned.status, 'active', 'a returned capstone without M360 is still active');
  assert.equal(returned.capstoneChangesRequested, true);
  assert.equal(returned.completionDate, null);
  assert.equal(provisional.status, 'provisional_completion', 'M360 done: still Provisional Completion');
  // A failed read fails closed: no date, never final, and no Provisional without M360.
  ctx.supabaseResponder = (call) => (call.table === 'capstone_reviews' ? { data: null, error: { message: 'nope' } } : { data: [], error: null });
  const failed = hd('u-f', false);
  const quiet = console.error; console.error = () => {};
  await ctx.mergeProvisionalCompletion([failed]);
  console.error = quiet;
  assert.equal(failed.status, 'active');
  assert.equal(failed.completionDate, null);
  ctx.supabaseResponder = () => ({ data: null, error: null });

  // The real review-save handler, run with stubs: after the redraw the same
  // student opens again (main panel or track card); a student no longer listed
  // leaves the main select empty, which clears the panel.
  const saveStart = src.indexOf("      detailPanel.addEventListener('submit', async (event) => {");
  const saveEnd = src.indexOf('\n    });\n  }\n}', saveStart);
  assert.ok(saveStart !== -1 && saveEnd > saveStart, 'review-save handler found');
  async function saveReview({ panelId, listed }) {
    const local = loadPortal();
    const log = [];
    let handler;
    local.detailPanel = { id: panelId, addEventListener: (type, fn) => { if (type === 'submit') handler = fn; } };
    local.activeStudents = [{ student_id: 'S-1', user_id: 'u-1', track_code: 'HDESK' }];
    local.currentUser = async () => ({ userId: 'staff-1' });
    local.saveCapstoneReview = async () => { log.push('save'); return null; };
    local.render = async () => { log.push('render'); };
    let selectValue = 'S-1';
    const select = {
      get value() { return selectValue; },
      set value(v) { selectValue = listed.includes(v) ? v : ''; log.push(`select=${selectValue}`); },
      dispatchEvent: (e) => { log.push(`dispatch:${e.type}`); },
    };
    local.document = {
      getElementById: (id) => (id === 'student-detail-select' ? select : null),
      querySelector: (sel) => (sel === '[data-admin-progress-detail="S-1"]' && listed.includes('S-1') ? { click: () => log.push('card-click') } : null),
    };
    local.CSS = { escape: (s) => s };
    local.Event = class { constructor(type) { this.type = type; } };
    vm.runInContext(src.slice(saveStart, saveEnd), local);
    const attrs = { 'data-artifact-id': 'art-1', 'data-student-id': 'S-1', 'data-review-id': '' };
    const form = {
      getAttribute: (name) => attrs[name],
      querySelector: () => ({ textContent: '' }),
      elements: { review_status: { value: 'approved' }, official_outcome: { value: 'pass' }, reviewer_notes: { value: '' } },
    };
    await handler({ target: { closest: () => form }, preventDefault() {} });
    return log;
  }
  assert.deepEqual(await saveReview({ panelId: 'student-detail-panel', listed: ['S-1'] }), ['save', 'render', 'select=S-1', 'dispatch:change'], 'main panel: the same student loads again after the redraw');
  assert.deepEqual(await saveReview({ panelId: 'student-detail-panel', listed: [] }), ['save', 'render', 'select=', 'dispatch:change'], 'student no longer listed: the select is empty, so the panel clears');
  assert.deepEqual(await saveReview({ panelId: '', listed: ['S-1'] }), ['save', 'render', 'card-click'], 'track card: the same student opens again');
  console.log('faculty-roster: ok');
})().catch((err) => { console.error(err); process.exit(1); });
