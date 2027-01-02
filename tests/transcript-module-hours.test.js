// A transcript module row shows the hours awarded, not just "complete": an
// override can complete a module without adding hours. Synthetic data only.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm.js');

const ctx = loadPortal();
const rows = vm.runInContext(`computeFixedCreditHours({}, [
  { moduleKey: 'its-02', completed: true, state: 'complete', creditMinutes: 300 },
  { moduleKey: 'its-03', completed: true, state: 'complete', creditMinutes: 300 },
], [{ course_key: 'its-03', classification: 'technical', credit_minutes: 240 }], null).modules.map((m) => m.creditedHours)`, ctx);
assert.equal([...rows].join(), '0,4', 'no award gives no hours; an award gives its own minutes');
// No "Completed" and no date while an override still owes hours (2027-01-02).
const status = (owed) => vm.runInContext(`(() => { const s = deriveStudentEnrollmentStatus(
  { is_enrolled: true, enrollment_date: '2027-01-01', completion_date: '2027-01-02' },
  [{ completed: true, completedAt: '2027-01-02' }], ${owed}); return s.status + ',' + s.completionDate; })()`, ctx);
assert.equal(status(false), 'completed,2027-01-02');
assert.equal(status(true), 'active,null');

// A later module with its own submitted work stays open when an earlier one reopens.
const open = (slug, attempts, moduleKey) => vm.runInContext(`(() => {
  const program = PROGRAMS.find((p) => p.slug === '${slug}');
  const key = (n) => Object.values(program.modules).find((m) => m.number === n).key;
  const user = { trackCode: '${slug === 'it-support' ? 'HDESK' : 'SOCAN'}', remoteVerifiedModuleProgress: {},
    requiredLabsByModuleKey: { [key(4)]: ['lab-four'] }, latestLabAttemptByKey: ${JSON.stringify(attempts)} };
  isModuleEntitled = () => true;
  return hasModuleAccess(user, '${slug}', key(${moduleKey}));
})()`, ctx);
for (const slug of ['it-support', 'soc-analyst']) {
  assert.equal(open(slug, { 'lab-four': { completedAt: 'x' } }, 4), true, `${slug}: own work keeps Module 4 open`);
  assert.equal(open(slug, {}, 4), false, `${slug}: without work Module 4 locks again`);
  assert.equal(open(slug, { 'lab-four': { completedAt: 'x', supersededAt: 'y' } }, 4), false, `${slug}: superseded work does not count`);
  assert.equal(open(slug, { 'lab-four': { completedAt: 'x' } }, 5), false, `${slug}: Module 5 has no work of its own`);
}
// A returned Prove It on an earlier module still closes later ones, own work or not.
vm.runInContext('const realFailed = helpDeskFailedModules; helpDeskFailedModules = () => [{ number: 3 }];', ctx);
assert.equal(open('it-support', { 'lab-four': { completedAt: 'x' } }, 4), false, 'the returned lock wins');
vm.runInContext('helpDeskFailedModules = realFailed;', ctx);
assert.equal(vm.runInContext("overrideReasonIsEnough('a b c d e f g h i')", ctx), false, 'spaces do not count');
assert.equal(vm.runInContext("overrideReasonIsEnough('ten letters')", ctx), true);
console.log('transcript module hours: passed');
