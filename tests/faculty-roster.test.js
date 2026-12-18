// Faculty/admin roster fixes (UAT 2026-10-21, B5/B14/B6).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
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

// A saved capstone review redraws the page; the detail panel then opens the
// same student again instead of staying empty.
const reviewSave = src.slice(src.indexOf("const form = event.target.closest('[data-capstone-review-form]');"));
const afterRender = reviewSave.slice(reviewSave.indexOf('await render({ reuseAdminRoster: false, silent: true, preserveView: true });'), reviewSave.indexOf('\n      });\n'));
assert.match(afterRender, /getElementById\('student-detail-select'\)[\s\S]*select\.value = studentId;[\s\S]*dispatchEvent\(new Event\('change'\)\)/, 'main panel reloads the student');
assert.match(afterRender, /data-admin-progress-detail="\$\{CSS\.escape\(studentId\)\}"\]`\)\?\.click\(\)/, 'a track-card panel reopens the student');

(async () => {
  // Provisional Completion needs the M360 requirement too: the view's
  // "completed" is technical work only.
  ctx.supabaseCalls.length = 0;
  const noM360 = [{ track_code: 'HDESK', status: 'completed', user_id: 'u-m', student_id: 'S-M', program_requirements_complete: false, completionDate: null }];
  await ctx.mergeProvisionalCompletion(noM360);
  assert.equal(noM360[0].status, 'completed', 'M360 not done: no Provisional Completion');
  assert.equal(noM360[0].provisionalCompletion, undefined);
  assert.equal(ctx.supabaseCalls.length, 0, 'no capstone reads for a student who is not a candidate');
  console.log('faculty-roster: ok');
})().catch((err) => { console.error(err); process.exit(1); });
