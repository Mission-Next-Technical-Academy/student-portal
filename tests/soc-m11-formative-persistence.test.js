'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync('portal/soc-analyst-module-11.js', 'utf8');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

assert.match(source, /MODULE_ELEVEN_FORMATIVE_ID = 'm11-learn-formative-v1'/);
assert.match(source, /LabRuntime\.loadCaseState\(MODULE_ELEVEN_FORMATIVE_ID/);
assert.match(source, /await LabRuntime\.flushAllCaseStateWrites\(\)/);
assert.match(source, /if \(ok !== true\) throw/);
assert.match(source, /catch \(_\).*moduleElevenFormativeState = before/s);
assert.match(source, /const passed = Object\.fromEntries/);
assert.match(source, /MntModal\.open/);
assert.match(source, /MntModal\.open\(backdrop\.querySelector\('\[role=\"dialog\"\]'\)/);
assert.match(source, /assessment/g);
// Exercise the real cache/runtime contract used by the formative key.
(async () => {
  const portal = loadPortal();
  const runtime = vm.runInContext('LabRuntime', portal);
  const user = { userId: 'm11-formative-test', trackCode: 'SOCAN', remoteCaseState: {} };
  const state = { answers: { 'queue-priority': 0 }, checks: { 'queue-priority': { ok: true } } };
  portal.supabaseResponder = () => ({ data: null, error: null });
  runtime.saveCaseState('m11-learn-formative-v1', 'soc-11', user, state);
  await runtime.flushAllCaseStateWrites();
  const reloaded = runtime.loadCaseState('m11-learn-formative-v1', 'soc-11', user, {});
  assert.equal(reloaded.answers['queue-priority'], 0);

  // Exercise reset ordering and rollback through the real module function.
  vm.runInContext("moduleElevenUser = { userId: 'm11-reset-test', trackCode: 'SOCAN' }; moduleElevenFormativeState = { answers: {'queue-priority': 0, owner: 1}, checks: {'queue-priority': {ok: true}, owner: {ok: false}}, passed: {}, attempts: 2 };", portal);
  const originalFlush = runtime.flushAllCaseStateWrites;
  runtime.flushAllCaseStateWrites = async () => { throw new Error('pending write failed'); };
  assert.equal(await vm.runInContext('moduleElevenFormativeReset()', portal), false);
  assert.deepEqual(JSON.parse(JSON.stringify(vm.runInContext('moduleElevenFormativeState', portal))), { answers: {'queue-priority': 0, owner: 1}, checks: {'queue-priority': {ok: true}, owner: {ok: false}}, passed: {}, attempts: 2 }, 'flush failure leaves formative state unchanged');
  runtime.flushAllCaseStateWrites = originalFlush;
  portal.persistModuleCaseState = async () => false;
  assert.equal(await vm.runInContext('moduleElevenFormativeReset()', portal), false);
  assert.equal(vm.runInContext("moduleElevenFormativeState.checks.owner.ok", portal), false, 'save failure rolls back');
  console.log('SOC M11 formative persistence contract: passed');
})().catch((err) => { console.error(err); process.exitCode = 1; });
