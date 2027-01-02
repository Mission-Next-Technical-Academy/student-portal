// Student Detail lists every enrolled student, so an admin can open one with no
// progress and use the override button. Synthetic data only.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm.js');

const ctx = loadPortal();
const ids = (rows) => vm.runInContext(`adminDetailStudents(${JSON.stringify(rows)}).map((r) => r.student_id)`, ctx).join();

assert.equal(ids([
  { student_id: 'c-gone-no-work', enrolled: false },
  { student_id: 'b-gone-with-work', enrolled: false, modules_complete: 2 },
  { student_id: 'a-brand-new', enrolled: true, modules_complete: 0 },
  { student_id: 'd-instructor', enrolled: true, track_code: 'HDINST' },
]), 'a-brand-new,b-gone-with-work', 'enrolled students and anyone with progress');
const detail = vm.runInContext("renderStudentDetail({ student_id: 'a-brand-new', user_id: 'u1', track_code: 'HDESK' }, [], [], [], null, [], [], [], false, true)", ctx);
assert.match(detail, /data-override-value="true"/, 'a brand-new student has override buttons');
console.log('admin student detail list: passed');
