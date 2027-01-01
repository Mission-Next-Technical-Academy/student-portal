// The public site serves every file in portal/. SOC scoring rules and instructor
// review definitions must not be among them, and the practice feedback that used
// to share those files must still work without them.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto, createHash } = require('node:crypto');
const { loadPortal } = require('./portal-vm');

const PORTAL = path.join(__dirname, '..', 'portal');
const files = fs.readdirSync(PORTAL, { recursive: true }).map(String);

// ---- retired files stay retired
const retired = files.filter((file) => /(^|\/)soc-(assessment-scorer|m\d\d-assessment-(rubric|scorer)|capstone-traceability)\.js$/.test(file)
  || /(^|\/)admin-sheets\/soc-m\d\d\.js$/.test(file));
assert.deepEqual(retired, [], 'no SOC scorer, rubric or instructor sheet file is served');
for (const file of files.filter((name) => /\.(js|html)$/.test(name) && !name.startsWith('vendor'))) {
  const source = fs.readFileSync(path.join(PORTAL, file), 'utf8');
  const stale = source.match(/\bSocM\d\dAssessment(Scorer|Rubric)\b|\bmoduleThreeScoreAssessment\b|\bM03E_RUBRIC\b|\bmoduleOneProveItPerformance\b/);
  assert.equal(stale, null, `${file} still uses ${stale?.[0]}`);
}

// ---- graded case data carries no answers (guided cases may: practice is scored at once)
const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
for (const module of ['04', '05', '06', '07', '08', '09', '10', '11', '12']) {
  const data = run(`SocM${module}AssessmentData`);
  for (const holder of [data, data.scenario || {}]) {
    for (const key of ['truth', 'expectedTruth', 'expectedPriority', 'expectedResponseTruth']) {
      assert.equal(holder[key], undefined, `Module ${module} graded case has no ${key}`);
    }
  }
}

// ---- Module 9 practice: workflow feedback works without the graded rubric
const sound = run('moduleNineGuidedWorkflowSound');
const edge = (from, to) => ({ from, to });
const nodes = ['preserve', 'approval', 'isolate'];
assert.equal(sound({ workflowDesigns: [{ id: 'a', nodes, edges: [edge('preserve', 'approval'), edge('approval', 'isolate')] }] }), true);
assert.equal(sound({ workflowDesigns: [{ id: 'b', nodes, edges: [edge('isolate', 'approval'), edge('preserve', 'approval')] }] }), false);
assert.equal(sound({}), false);

// ---- Module 12: rules and alerts carry the records their query matched, for the database to check
{
  const State = run('SocM12AssessmentState');
  const source = fs.readFileSync(path.join(PORTAL, 'soc-m12-assessment-state.js'), 'utf8');
  assert.ok(State.TYPES.includes('rule-save'));
  assert.match(source, /type==='rule-save'[\s\S]{0,260}d\.matchedEvidence=evaluated\.matchedEvidence/);
  assert.match(source, /state\.generatedAlerts\.push\([\s\S]{0,500}matchedEvidence:\[\.\.\.d\.matchedEvidence\]/);
}

// ---- instructor review: only the exact reviewed release is ever imported
(async () => {
  const load = async (reply, digest) => {
    const warnings = [];
    let imports = 0;
    const box = {
      console: { warn: (text) => warnings.push(text) }, TextEncoder, crypto: webcrypto, Blob,
      URL: { createObjectURL: () => { imports += 1; return 'data:text/javascript,'; }, revokeObjectURL() {} },
      AdminSubmissionSheet: { register() {}, forgetRendered() {} },
    };
    let source = fs.readFileSync(path.join(PORTAL, 'admin-sheets/soc-review.js'), 'utf8');
    if (digest) source = source.replace(/const digest = '[0-9a-f]{64}'/, `const digest = '${digest}'`);
    vm.runInNewContext(`${source}\nglobalThis.review = SocReview;`, box);
    const query = { select: () => query, eq: () => query, maybeSingle: async () => reply };
    await box.review.load({ from: () => query });
    return { warnings, imports };
  };
  const source = 'export function install() {}';
  for (const reply of [{ data: null, error: null }, { data: null, error: { message: 'denied' } }, { data: { source }, error: null }]) {
    const result = await load(reply);
    assert.equal(result.imports, 0, 'missing, refused or different content is never imported');
    assert.equal(result.warnings.length, 1, 'staff are told the sheets are unavailable');
  }
  const matching = await load({ data: { source }, error: null }, createHash('sha256').update(source).digest('hex'));
  assert.equal(matching.imports, 1, 'content with the expected digest reaches the import');
  console.log('SOC public scoring files: none served; practice feedback and the review loader pass.');
})().catch((error) => { console.error(error); process.exit(1); });
