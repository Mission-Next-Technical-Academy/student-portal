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
console.log('transcript module hours: passed');
