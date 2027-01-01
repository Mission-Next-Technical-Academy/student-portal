// SOC review and release behavior with synthetic server recommendations.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const PORTAL = path.join(__dirname, '..', 'portal');
const ctx = { console: { log() {}, info() {}, warn: console.warn, error: console.error } };
vm.createContext(ctx);
ctx.registerModuleLab = () => {};
for (const file of ['data.js', 'case-record.js', 'admin-submission-sheet.js', 'admin-sheets/soc-review.js', 'admin-sheets/soc-prove-recommendation.js']) {
  vm.runInContext(fs.readFileSync(path.join(PORTAL, file), 'utf8'), ctx, { filename: file });
}
const run = (code) => vm.runInContext(code, ctx);
const clone = (value) => JSON.parse(JSON.stringify(value));
const Sheet = run('AdminSubmissionSheet');
const recommendations = run('socProveRecommendations');
const engines = run('socProveEngines');

const has = (html, pattern, message) => assert.ok(pattern.test(html), `${message}: expected ${pattern}`);
const hasNot = (html, pattern, message) => assert.ok(!pattern.test(html), `${message}: found ${(pattern.exec(html) || [])[0]}`);

// Database-shaped examples contain no submitted marks or assessment answers.
// The private parity suite compares the full instructor definitions.
const labs = new Set([
    'lab-soc-escalation',
    'lab-identity-investigation',
    'lab-siem-triage',
    'lab-detection-rule',
    'lab-endpoint-investigation',
    'lab-threat-hunt-independent',
    'lab-email-triage',
    'lab-network-investigation',
    'lab-network-email-independent',
    'lab-vuln-prioritization',
    'lab-vuln-queue',
    'lab-active-incident',
    'lab-attack-mapping',
    'lab-exec-report',
    'lab-capstone',
  ]);
for (const lab_key of labs) assert.ok(Sheet.has({lab_key}), 'SOC ticket registered');
assert.equal(labs.size, 15);
const samples = new Map([...labs].map((lab_key) => {
  const next = {
    id: 'new-' + lab_key, lab_key, track_code: 'SOCAN', scoring_engine_version: 'prove-engine-v1',
    score: null, pass_threshold: 70, result: { kind: 'soc-prove', case_record: { notes: 'Learner evidence' } },
  };
  const old = { ...next, id: 'old-' + lab_key, score: 78, scoring_engine_version: 'portal-client-scorer-v1' };
  const rec = { lab_attempt_id: next.id, status: 'scored', recommended_score: 81, competencies: [], critical_reasons: [] };
  return [lab_key, { old, next, rec }];
}));

for (const [lab, { old, next, rec }] of samples) {
  // No key, or not loaded: nothing is marked from a guess, and it still renders.
  for (const state of [undefined, null, { status: 'no_key' }, { status: 'version_mismatch' }, { status: 'error' }, { status: 'unavailable' }]) {
    if (state === undefined) recommendations.delete(next.id); else recommendations.set(next.id, state);
    const sheet = Sheet.evaluate(next, {});
    assert.equal(sheet.score, null, `${lab}: no recommendation, no score`);
    assert.equal(sheet.verdict.kind, 'judgment', `${lab}: no recommendation asks for judgment`);
    has(Sheet.render(next, { notesHtml: '<p>buttons</p>' }), /buttons/, `${lab}: still open for a decision`);
  }
  // A score or marks added by the browser are ignored.
  recommendations.set(next.id, { status: 'no_key' });
  const forged = { ...clone(next), score: 100, result: { ...clone(next.result), score: 100, breakdown: [{ id: 'x', label: 'Forged row', points: 100, max: 100 }], critical_errors: [] } };
  assert.equal(Sheet.evaluate(forged, {}).score, null, `${lab}: a sent score is not shown`);
  hasNot(Sheet.render(forged, {}).split('data-sheet-debug')[0], /Forged row|100%/, `${lab}: sent marks are not shown`);
  // The student's marked lab never holds staff-only reasons.
  recommendations.set(next.id, rec);
  const student = Sheet.renderStudent({ ...next, score: 81, reviewed_at: '2027-01-02T00:00:00Z' }, { feedback: [] });
  has(student, /81% \(pass mark 70%\)/, `${lab}: the released score is shown`);
  hasNot(student, /Staff-only reason|Server recommendation/, `${lab}: no staff-only text for the student`);
  // Older attempts keep their score, and say where it came from.
  has(Sheet.render(old, {}), /calculated in the student’s browser/, `${lab}: older attempt is labelled`);
}

(async () => {
  const { next, rec } = samples.get('lab-soc-escalation');
  ctx.mntSupabase = undefined;
  const warn = run('socProveApprovalWarning');
  recommendations.set(next.id, { ...rec, recommended_score: 55, critical_reasons: [] });
  assert.match(await warn([next]), /recommends 55%, below the 70% pass mark[\s\S]*next module stays locked/);
  recommendations.set(next.id, { ...rec, recommended_score: 88, critical_reasons: [{ id: 'a', effect: 'flag', reason: 'Flag text.' }] });
  assert.match(await warn([next]), /flagged: Flag text\./);
  recommendations.set(next.id, { status: 'no_key' });
  assert.match(await warn([next]), /no score for this attempt/);
  recommendations.set(next.id, { ...rec, recommended_score: 88, critical_reasons: [] });
  assert.equal(await warn([next]), '', 'a clean pass needs no warning');
  assert.equal(await warn([samples.get('lab-soc-escalation').old]), '', 'older attempts are unchanged');
  // Another reviewer rescored the work after the sheet cached a pass.
  let latest = { data: [{ ...rec, lab_attempt_id: next.id, recommended_score: 55, critical_reasons: [] }] };
  ctx.mntSupabase = {
    from(table) {
      return { select: () => ({ in: () => table === 'lab_attempts' ? { data: [next] } : latest }) };
    },
  };
  assert.match(await warn([next]), /recommends 55%, below the 70% pass mark/);
  latest = { error: { message: 'Temporary read failure' } };
  assert.match(await warn([next]), /could not verify the current score/i);
  latest = { data: [] };
  assert.match(await warn([next]), /no score for this attempt/);
  ctx.mntSupabase = undefined;
  // The saved label wins over the attempt's shape.
  engines.set(next.id, 'portal-client-scorer-v1');
  assert.equal(run('socProveServerScored')(next), false);
  engines.clear();
  console.log('SOC server review and release checks passed for all 15 labs.');
})().catch((error) => { console.error(error); process.exit(1); });
