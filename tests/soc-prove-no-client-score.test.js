// SOC Prove It, Modules 1-12: the student's browser sends work, never a score
// (docs/workstreams/SOC_SERVER_ONLY_SCORING_SPRINT.md, Sprints 1 and 3).
//
// Runs each module's real submit in the whole portal and checks that no score,
// rubric result or expected answer is in the lab_attempts row, the draft sent
// to module_progress or browser storage; that a score an older version saved in
// a draft is removed when the draft loads; and that practice scores stay.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const PORTAL = path.join(__dirname, '..', 'portal');
const read = (file) => fs.readFileSync(path.join(PORTAL, file), 'utf8');
const portal = loadPortal();
portal.requestAnimationFrame = () => 0;
const run = (code) => vm.runInContext(code, portal);
const plain = (value) => JSON.parse(JSON.stringify(value));

// The Module 2 console is a closure; re-run it with a hook on its submit.
const m02 = read('soc-analyst-module-02-environment.js');
const m02End = m02.lastIndexOf('}());');
run(`${m02.slice(0, m02End)}globalThis.__m02 = { load, submitProve, get state() { return state; } };\n${m02.slice(m02End)}`);

// These check what is sent, not what is missing.
run('caseRecordMissing = () => []; m03eProveMissing = () => []; attachKqlEditor = () => {};');

// Every key a scorer returned. None may appear anywhere in what is saved.
const FORBIDDEN = new Set(['score', 'bestScore', 'rawScore', 'maxScore', 'passed', 'breakdown', 'feedback', 'criteria', 'review',
  'critical_errors', 'criticalErrors', 'criticalMisses', 'assessmentScore', 'simulator_performance', 'entityIdentity', 'reasoningCredited']);
function scoringFields(value, at = '') {
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, item]) => [
    ...(FORBIDDEN.has(key) && !Array.isArray(value) ? [`${at}.${key}`] : []), ...scoringFields(item, `${at}.${key}`)]);
}

// Presses a submit button wired by event delegation on the module's root.
const press = (wire, selector) => `(() => {
  const handlers = [];
  const root = { innerHTML: '', dataset: {}, querySelector: () => null, querySelectorAll: () => [], addEventListener: (type, fn) => { if (type === 'click') handlers.push(fn); } };
  const real = document; globalThis.document = new Proxy({}, { get: (t, p) => (p === 'getElementById' ? () => root : real[p]) });
  try { ${wire}(); handlers.forEach((fn) => fn({ target: { closest: (s) => (s === '${selector}' ? {} : null) }, preventDefault() {} })); }
  finally { globalThis.document = real; }
})()`;

// scope: the Prove It part of the module's saved draft. Quiz and practice
// scores live outside it.
const MODULES = [
  { n: 1, key: 'soc-01', labs: ['lab-soc-escalation'], draft: 'm01-first-soc-alert-v2', load: 'moduleOneLoad', scope: (s) => s.lab2,
    prepare: `Object.assign(moduleOneState.lab2, { status: 'in-progress', affectedUser: 'u', affectedDevice: 'd', priority: 'p', verdict: 'v', escalation: 'not-required', notes: 'n'.repeat(90),
      reviewedEvidence: MODULE_ONE_ESCALATION_LAB.scenario.evidence.map((item) => item.id) })`, submit: 'moduleOneFinalizeProveIt()' },
  { n: 2, key: 'soc-02', labs: ['lab-identity-investigation'], draft: 'm02-console-guide-v1', load: '__m02.load', scope: (s) => s.practice, submit: '__m02.submitProve()' },
  { n: 3, key: 'soc-03', labs: ['lab-siem-triage'], draft: 'm03-siem-signal-room-v1', load: 'moduleThreeLoad', scope: ({ lessonWork, ...s }) => s, submit: 'm03eSubmitAssessment()' },
  { n: 4, key: 'soc-04', labs: ['lab-detection-rule'], draft: 'm04-detection-enrichment-v1', load: 'moduleFourLoad', scope: ({ lessonWork, ...s }) => s,
    prepare: `moduleFourState.assessment.intelVerdicts = { [SocM04AssessmentData.scenario.verdictIndicators[0].id]: { decision: 'benign', rationale: 'My reasoning.', recordedAt: '2026-12-31T00:00:00Z' } }`,
    submit: press('wireModuleFourAssessmentLab', '[data-m04-submit-case]') },
  { n: 5, key: 'soc-05', labs: ['lab-endpoint-investigation'], draft: 'm05-endpoint-chain-v1', load: 'moduleFiveLoad', scope: ({ lessonWork, ...s }) => s, submit: press('wireModuleFiveAssessmentLab', '[data-m05-submit-case]') },
  { n: 6, key: 'soc-06', labs: ['lab-threat-hunt-independent'], draft: 'm06-hypothesis-hunt-v1', load: 'moduleSixLoad', scope: (s) => s.independentLab, submit: press('wireModuleSixAssessmentLab', '[data-m06-independent-submit-case]') },
  { n: 7, key: 'soc-07', labs: () => run('MODULE_SEVEN_CATALOG_LAB_KEYS'), draft: 'm07-network-email-investigation-v1', load: 'moduleSevenLoad', scope: ({ evidenceDesk, ...s }) => s, submit: 'moduleSevenFinalizeProveIt()' },
  { n: 8, key: 'soc-08', labs: () => run('MODULE_EIGHT_CATALOG_LAB_KEYS'), draft: 'm08-exposure-prioritization-v1', load: 'moduleEightLoad', scope: ({ lessonWork, ...s }) => s, submit: 'moduleEightFinalizeProveIt()' },
  { n: 9, key: 'soc-09', labs: ['lab-active-incident'], draft: 'm09-proportional-response-v1', load: 'moduleNineLoad', scope: (s) => s, submit: 'moduleNineFinalizeProveIt()' },
  { n: 10, key: 'soc-10', labs: () => [run('MODULE_TEN_ASSESSMENT_KEY')], draft: 'm10-assessment-lab-v2', load: 'moduleTenLoad', scope: (s) => s, submit: 'moduleTenFinalizeCase({})' },
  { n: 11, key: 'soc-11', labs: () => [run('MODULE_ELEVEN_REPORT_CATALOG_KEY')], draft: 'm11-executive-report-v1', load: 'moduleElevenLoad', scope: (s) => s, prepare: 'moduleElevenOpsState = SocM11AssessmentState.load(testUser, SocM11AssessmentData)', submit: 'moduleElevenFinalizeCase({})' },
  { n: 12, key: 'soc-12', labs: ['lab-capstone'], draft: run('MODULE_TWELVE_LAB_ID'), load: '__loadTwelve', scope: (s) => s, prepare: `moduleTwelveState.notes = 'My capstone note.'`, submit: '__submitTwelve()' },
];
// Module 12's page needs its program and its page shell.
run(`globalThis.__loadTwelve = (user) => moduleTwelveLoad(user, PROGRAMS.find((p) => p.slug === 'soc-analyst'));
moduleTwelveUnlocked = () => true; moduleTwelveRender = () => {}; moduleTwelveWireLearnIt = () => {}; moduleTwelveWirePractice = () => {};
globalThis.__submitTwelve = () => {
  const handlers = [];
  const shell = { dataset: {}, querySelector: () => null, querySelectorAll: () => [], addEventListener: (type, fn, capture) => { if (type === 'click' && !capture) handlers.push(fn); } };
  const real = document; globalThis.document = new Proxy({}, { get: (t, p) => (p === 'querySelector' ? () => shell : p === 'getElementById' ? () => null : real[p]) });
  try { wireModuleTwelveLab(); handlers.forEach((fn) => fn({ target: { closest: (s) => (s === '[data-m12-submit-case]' ? {} : null) }, preventDefault() {} })); }
  finally { globalThis.document = real; }
};`);

const stored = (draft, user) => JSON.parse(run('localStorage').getItem(run('LabRuntime').storageKey(draft, user)));
function student(n, extra = {}) {
  return { id: `s${n}`, userId: `s${n}`, trackCode: 'SOCAN', email: `s${n}@test.local`, username: `s${n}`, latestLabAttemptByKey: {}, openLabRedosByModuleKey: {}, ...extra };
}
function record() {
  const rows = [], drafts = [], artifacts = [], tables = [];
  portal.supabaseResponder = (call) => {
    if (call.op === 'insert') tables.push(call.table);
    if (call.table === 'portfolio_artifacts' && call.op === 'insert') artifacts.push(plain(call.payload));
    if (call.table === 'lab_attempts' && call.op === 'insert') rows.push(plain(call.payload));
    if (call.table === 'module_progress' && call.op === 'insert' && call.payload.case_state) drafts.push(plain(call.payload.case_state));
    return { data: call.op === 'select' && call.table === 'module_progress' ? null : [], error: null };
  };
  return { rows, drafts, artifacts, tables };
}
const settle = async () => { await new Promise((resolve) => setTimeout(resolve, 0)); await run('LabRuntime').flushAllCaseStateWrites(); };

// What an older version of the portal saved. Values are made up.
const OLD_PAYLOAD = { score: 41, rawScore: 41, maxScore: 100, passed: false, criticalMisses: ['x'], criteria: [{ id: 'x', points: 1 }], review: { total: 41 }, rubricVersion: 1,
  entityIdentity: { affectedUser: 'answer' }, caseId: 'CASE-X', scenarioId: 'SCENARIO-X' };
const OLD_SCORES = { score: 41, bestScore: 41, breakdown: [{ id: 'x' }], feedback: ['x'] };
const oldTicket = (ticket) => ({ ...ticket, notes: 'My old note.', score: 41, reviewPayload: OLD_PAYLOAD });
const OLD_DRAFT = {
  1: (d) => ({ ...d, score: 88, bestScore: 88, breakdown: { verdict: 20 }, lab2: { ...d.lab2, notes: 'My old note.', score: 41, breakdown: { severity: 0 } } }),
  6: (d) => ({ ...d, independentLab: { ...d.independentLab, ...OLD_SCORES, caseRecord: oldTicket(d.independentLab.caseRecord) } }),
  5: (d) => ({ ...d, ...OLD_SCORES, caseRecord: oldTicket(d.caseRecord), assessmentAttempts: [{ ...OLD_PAYLOAD, revision: 1, caseRecord: oldTicket(d.caseRecord) }] }),
  10: (d) => ({ ...d, ...OLD_SCORES, notes: 'My old note.', reviewPayload: OLD_PAYLOAD }),
  11: (d) => ({ ...d, ...OLD_SCORES, notes: 'My old note.', assessmentScore: OLD_PAYLOAD }),
  12: (d) => ({ ...d, ...OLD_SCORES, notes: 'My old note.', criticalErrors: ['x'], reviewPayload: OLD_PAYLOAD }),
};

(async () => {
  for (const module of MODULES) {
    const name = `Module ${module.n}`;
    const labs = plain(typeof module.labs === 'function' ? module.labs() : module.labs);
    const saved = record();
    const user = student(module.n);
    portal.testUser = user;
    run(`${module.load}(testUser)`);
    if (module.prepare) run(module.prepare);
    run(module.submit);
    await settle();

    assert.deepEqual(saved.rows.map((row) => row.lab_key), labs, `${name}: one attempt for each lab key`);
    for (const row of saved.rows) {
      assert.equal(row.score, null, `${name}: no score is sent`);
      assert.equal(row.state, 'complete', name);
      assert.equal(row.scoring_engine_version, 'prove-engine-v1', `${name}: the row does not claim a browser score`);
      assert.match(row.rubric_version, new RegExp(`^soc-m${String(module.n).padStart(2, '0')}-prove-v\\d+$`), name);
      assert.equal(row.result.kind, 'soc-prove', name);
      assert.ok(row.result.case_record || row.result.work, `${name}: the work is sent`);
      assert.deepEqual(scoringFields(row.result), [], `${name}: scoring fields in the submitted attempt`);
    }
    if (module.n === 12) {
      assert.equal(saved.artifacts.length, 1, 'Module 12: the portfolio artifact is saved');
      assert.deepEqual(scoringFields(saved.artifacts[0].content), [], 'Module 12: the artifact holds the work, not a score');
      assert.equal('passedAutomatedGate' in saved.artifacts[0].content, false);
      assert.equal(saved.artifacts[0].scoring_engine_version, 'prove-engine-v1');
      assert.ok(!saved.tables.includes('capstone_submissions'), 'Module 12: the browser never records a capstone pass');
      assert.deepEqual(plain(run('[moduleTwelveState.submitted, moduleTwelveState.completed]')), [true, false], 'Module 12: submitted, not passed');
    }
    const local = stored(module.draft, user);
    assert.deepEqual(scoringFields(module.scope(local)), [], `${name}: scoring fields in browser storage`);
    const sent = saved.drafts.map((state) => state[module.draft]).filter(Boolean);
    assert.ok(sent.length, `${name}: the draft was saved`);
    sent.forEach((draft) => assert.deepEqual(scoringFields(module.scope(draft)), [], `${name}: scoring fields in the saved draft`));

    // A draft an older version saved.
    const again = record();
    const base = plain(local);
    const old = (OLD_DRAFT[module.n] || ((d) => (d.caseRecord ? { ...d, ...OLD_SCORES, caseRecord: oldTicket(d.caseRecord) } : { ...d, ...(module.n === 3 ? OLD_SCORES : {}) })))(base);
    const returning = student(`${module.n}-old`, { remoteCaseState: { [module.key]: { [module.draft]: old } } });
    portal.testUser = returning;
    run(`${module.load}(testUser)`);
    await settle();
    const cleaned = stored(module.draft, returning);
    assert.deepEqual(scoringFields(module.scope(cleaned)), [], `${name}: an old draft's scores are removed on load`);
    if (JSON.stringify(old).includes('My old note.')) assert.ok(JSON.stringify(cleaned).includes('My old note.'), `${name}: the student's own work is kept`);
    if (module.n === 1) assert.deepEqual([cleaned.score, cleaned.bestScore, cleaned.breakdown], [88, 88, { verdict: 20 }], 'Module 1: the practice score is kept');
    if (module.n !== 2) assert.ok(again.drafts.length, `${name}: the cleaned draft is saved`);
    // Loading a clean draft must not write it again.
    const quiet = record();
    portal.testUser = student(`${module.n}-old`, { remoteCaseState: { [module.key]: { [module.draft]: cleaned } } });
    run(`${module.load}(testUser)`);
    await settle();
    assert.equal(quiet.drafts.filter((state) => state[module.draft]).length, 0, `${name}: a clean draft is not saved again on load`);
  }

  // The instructor still gets the facts that came with the old score.
  const rows = record().rows;
  portal.testUser = student('facts');
  run('moduleFourLoad(testUser)');
  run(MODULES[3].prepare);
  run(MODULES[3].submit);
  await settle();
  const verdict = rows[0].result.review_payload.intelligenceVerdicts[0];
  assert.deepEqual([verdict.decision, verdict.rationale, 'assessment' in verdict, 'points' in verdict], ['benign', 'My reasoning.', false, false],
    'Module 4 sends the verdict and reasoning, not whether it is right');

  // Module 1's list of what is missing is unchanged by the split.
  portal.testUser = student('missing');
  run('moduleOneLoad(testUser)');
  assert.deepEqual(plain(run('moduleOneProveItMissing()')), ['Review every piece of evidence', 'Set the status', 'Add the affected user and device', 'Set the severity',
    'Record a disposition', 'Set whether escalation is required', 'Write an analyst work note']);
  run(`Object.assign(moduleOneState.lab2, { escalation: 'required', escalateTo: 'no-such-department' })`);
  assert.ok(run('moduleOneProveItMissing()').includes('Route the case to a department'), 'a department that no longer exists still counts as missing');

  // Module 12 reads as complete only once the database says so.
  portal.testUser = student('twelve');
  run('__loadTwelve(testUser)');
  assert.equal(run(`moduleTwelveGetSections().some((s) => s.id === 'assessment' && s.isComplete)`), false);
  run(`moduleTwelveUser.remoteVerifiedModuleProgress = { 'soc-12': true }`);
  assert.equal(run(`moduleTwelveGetSections().every((s) => s.isComplete)`), true);

  // An approved capstone with no recorded score shows none, not 0.
  const capstone = (score) => run(`computeCapstoneRecord(PROGRAMS.find((p) => p.slug === 'soc-analyst'), [], [{ stage: 12, score: ${score}, answers: { criticalErrors: [] } }], null)`);
  assert.deepEqual([capstone('null').score, capstone('null').status, capstone('88').score], [null, 'passed', 88]);

  // The database cleans the same fields from the same drafts (Sprint 4 migration).
  const migrations = path.join(__dirname, '..', 'supabase', 'migrations');
  const sql = fs.readFileSync(path.join(migrations, fs.readdirSync(migrations).find((name) => name.endsWith('_soc_prove_clean_drafts.sql'))), 'utf8');
  const work = read('soc-prove-work.js');
  for (const list of ['SCORE_FIELDS', 'REVIEW_KEEP', 'VERDICT_KEEP']) {
    const fields = work.match(new RegExp(`${list} = Object\\.freeze\\(\\[([^\\]]+)\\]`))[1];
    assert.ok(sql.includes(fields), `${list}: portal/soc-prove-work.js and the cleanup migration list the same fields`);
  }
  for (const module of MODULES.filter((entry) => entry.n !== 2)) {
    assert.match(sql, new RegExp(`when '${module.key}' then '\\{${module.draft}[,}]`), `Module ${module.n}: the migration names its draft`);
  }

  // No module calls a Prove It scorer.
  for (const file of fs.readdirSync(PORTAL).filter((name) => /^soc-analyst-module-(0\d|1[012])(-environment)?\.js$/.test(name))) {
    assert.doesNotMatch(read(file), /AssessmentScorer\.score\(|= (caseScore|moduleOneProveItPerformance|moduleThreeScoreAssessment)\(/, `${file} does not score a Prove It`);
  }
  console.log('SOC Prove It: Modules 1-12 submit work only; no score in the attempt, draft or browser storage.');
})().catch((error) => { console.error(error); process.exit(1); });
