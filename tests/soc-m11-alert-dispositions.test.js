#!/usr/bin/env node
//   node tests/soc-m11-alert-dispositions.test.js   (exit 0 = all pass)
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const PORTAL = path.join(__dirname, '..', 'portal');
const read = (f) => fs.readFileSync(path.join(PORTAL, f), 'utf8');

const saved = []; let stored = null;
const context = { console, esc: (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
  LabRuntime: { loadCaseState: () => stored, saveCaseState: (key, mod, user, state) => { saved.push(state); return state; } } };
vm.createContext(context);
for (const f of ['soc-m11-assessment-data.js', 'soc-m11-assessment-state.js', 'soc-m11-assessment-metrics.js']) {
  vm.runInContext(read(f), context, { filename: f });
}
const fixture = vm.runInContext('SocM11AssessmentData', context);
const api = vm.runInContext('SocM11AssessmentState', context);
const plain = (v) => JSON.parse(JSON.stringify(v));

let failures = 0;
const t = (name, fn) => { try { fn(); console.log(`  ok   ${name}`); } catch (e) { failures++; console.log(`  FAIL ${name}\n       ${e.message}`); } };

const REASON = { Q02: 'I reviewed the records and documented a decision.', Q03: 'Evidence requires a second review.', NI: 'I need the remaining event records.' };
const SAMPLE = [['Q-13', 'needs_investigation', REASON.Q02]];
const withDispositions = (calls, base = api.normalize({}, fixture)) => calls.reduce((state, [id, d, reason]) => api.recordDisposition(state, fixture, id, d, reason), base);
console.log('Fixture: Q-13');
t('Q-13 is a consistent queue item inside the endpoint collector lag window', () => {
  const q = fixture.scenario.queue.find((x) => x.id === 'Q-13');
  assert.ok(q && q.kind === 'alert' && q.host === 'ws-231' && q.ruleId === 'R-03' && q.slaMinutes === 30);
  assert.ok(fixture.scenario.rules.some((r) => r.id === q.ruleId));
  assert.ok(fixture.scenario.analysts.some((a) => a.id === q.assigneeId));
  assert.strictEqual(q.recordedDisposition, null, 'open items carry no recorded verdict');
  const lag = fixture.scenario.operations.collectors.find((c) => c.host === 'edr-collector-01' && c.status === 'Lagging');
  assert.strictEqual(lag.time, '2026-09-27T10:00:00Z');
  const recovering = fixture.scenario.operations.supplemental.heartbeats.find((c) => c.host === 'edr-collector-01' && c.status === 'Recovering');
  assert.ok(q.createdAt > lag.time && q.createdAt < recovering.time, 'created while the endpoint collector was lagging');
  assert.match(q.evidenceNote, /partial endpoint record/);
});
t('state rejects bad input but never reveals correctness', () => {
  const s0 = api.normalize({}, fixture);
  assert.throws(() => api.recordDisposition(s0, fixture, 'Q-05', 'true_positive', REASON.Q02), /unknown id/, 'closed items cannot be dispositioned');
  assert.throws(() => api.recordDisposition(s0, fixture, 'Q-13', 'maybe', REASON.NI), /disposition must be/);
  assert.throws(() => api.recordDisposition(s0, fixture, 'Q-13', 'needs_investigation', 'short'), /reasoning/);
  const wrong = api.recordDisposition(s0, fixture, 'Q-13', 'true_positive', REASON.Q03);
  assert.deepStrictEqual(plain(wrong.dispositions['Q-13']), { disposition: 'true_positive', reason: REASON.Q03 });
  assert.ok(!JSON.stringify(wrong).match(/correct|supported|expected/i), 'saved state carries no correctness signal');
});

t('the submit sends the work and no score', () => {
  const src = read('soc-analyst-module-11.js');
  const payload = src.match(/result: \{\s*(kind: 'soc-prove',[^}]+)\}/);
  assert.ok(payload, 'the saved result is a work package');
  assert.match(payload[1], /rubricVersion: 2/);
  assert.match(payload[1], /action_history: moduleElevenOpsState\.actionHistory/);
  assert.match(payload[1], /work: SocProveWork\.copyWork\(moduleElevenOpsState\)/);
  assert.doesNotMatch(src, /SocM11AssessmentScorer/, 'the module never scores: the database does');
});
t('old saved state (no dispositions key) loads cleanly and replays', () => {
  const old = plain(api.normalize({}, fixture)); delete old.dispositions;
  const n = plain(api.normalize(old, fixture));
  assert.deepStrictEqual(n.dispositions, {}); assert.strictEqual(n.actionHistory.length, old.actionHistory.length);
});
t('dispositions survive a Postgres-jsonb style key reorder through normalize()', () => {
  const state = plain(withDispositions(SAMPLE));
  const reorder = (v) => (Array.isArray(v) ? v.map(reorder) : v && typeof v === 'object'
    ? Object.fromEntries(Object.keys(v).sort((a, b) => b.length - a.length || (a < b ? 1 : -1)).map((k) => [k, reorder(v[k])])) : v);
  const shuffled = reorder(state);
  assert.notStrictEqual(JSON.stringify(shuffled), JSON.stringify(state), 'the fixture really reorders keys');
  const n = plain(api.normalize(shuffled, fixture));
  assert.deepStrictEqual(n.dispositions, plain(state.dispositions));
});
t('load() does not rewrite saved state that differs only by key order', () => {
  const state = plain(withDispositions(SAMPLE));
  const reordered = Object.fromEntries(Object.entries(state).reverse());
  saved.length = 0; stored = reordered;
  api.load({ email: 'x@example.test' }, fixture);
  assert.strictEqual(saved.length, 0, 'structurally equal state is not re-saved');
  stored = { actionHistory: [] };
  api.load({ email: 'x@example.test' }, fixture);
  assert.strictEqual(saved.length, 1, 'genuinely different state is normalized and saved');
});

console.log('Prove It surface');
const sliceFn = (src, from, to) => src.slice(src.indexOf(from), src.indexOf(to));
t('the Operations tab offers the four dispositions with learner labels and no answer cues', () => {
  const src = read('soc-analyst-module-11.js');
  vm.runInContext(sliceFn(src, 'function moduleElevenOpsHtml(', 'function moduleElevenReportingHtml('), context);
  context.fx = fixture; context.st = api.normalize({}, fixture);
  const html = vm.runInContext('moduleElevenOpsHtml(fx, st)', context);
  const form = html.slice(html.indexOf('data-m11-operation="disposition"'), html.indexOf('data-m11-operation="assign"'));
  ['True positive', 'Benign positive', 'False positive', 'Needs investigation'].forEach((label) => assert.ok(form.includes(label), label));
  ['true_positive', 'benign_positive', 'false_positive', 'needs_investigation'].forEach((v) => assert.ok(form.includes(`value="${v}"`), v));
  assert.ok(!/selected|hint|correct|supported|recommended|not yet arrived|has not arrived/i.test(form), 'no answer-revealing cue');
  assert.ok(form.includes('Q-13'), 'open items are listed');
  assert.ok(!form.includes('Q-05 ·'), 'closed items are not offered');
  const after = vm.runInContext('moduleElevenOpsHtml(fx, st2)', Object.assign(context, { st2: withDispositions([SAMPLE[0]]) }));
  assert.ok(after.includes('Q-13') && after.includes(REASON.Q02), 'shows the learner’s own reasoning');
});

console.log(failures ? `\n${failures} failing` : '\nall passing');
process.exit(failures ? 1 : 0);
