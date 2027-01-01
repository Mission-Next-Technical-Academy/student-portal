// Instructor Submission Sheets for SOC Prove Its the database scored
// (docs/workstreams/SOC_SERVER_ONLY_SCORING_SPRINT.md, Sprint 2).
//
// Takes every SOC case in tests/admin-sheets, removes the score its browser
// sent, supplies the same result as a database recommendation, and checks that
// the sheet comes out the same: every section, the verdict and the score. Then:
// no recommendation, a forged score, the student's view, the older-attempt
// label and the warning before approval.
//
// The recommendations are built from each case's own scorer output. No answer
// key is involved.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const PORTAL = path.join(__dirname, '..', 'portal');
const ctx = { console: { log() {}, info() {}, warn: console.warn, error: console.error } };
vm.createContext(ctx);
ctx.registerModuleLab = () => {};
const sheets = fs.readdirSync(path.join(PORTAL, 'admin-sheets')).filter((file) => /^soc-m\d\d\.js$/.test(file)).sort();
for (const file of ['data.js', 'case-record.js', 'admin-submission-sheet.js', ...sheets.map((file) => `admin-sheets/${file}`), 'admin-sheets/soc-prove-recommendation.js']) {
  vm.runInContext(fs.readFileSync(path.join(PORTAL, file), 'utf8'), ctx, { filename: file });
}
const run = (code) => vm.runInContext(code, ctx);
const clone = (value) => JSON.parse(JSON.stringify(value));
const Sheet = run('AdminSubmissionSheet');
const recommendations = run('socProveRecommendations');
const engines = run('socProveEngines');

const SCORE_KEYS = ['score', 'rawScore', 'maxScore', 'passed', 'breakdown', 'criteria', 'feedback', 'review', 'critical_errors', 'criticalErrors', 'criticalMisses', 'simulator_performance', 'safetyCap', 'unsafeExecution'];
// Short failures: a whole sheet is too long to print.
const has = (html, pattern, message) => assert.ok(pattern.test(html), `${message}: expected ${pattern}`);
const hasNot = (html, pattern, message) => assert.ok(!pattern.test(html), `${message}: found ${(pattern.exec(html) || [])[0]}`);
const without = (value, keys) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)));
const crit = (id, points, earned) => ({ id, points, earned, met: points < 0 ? (earned ? 'met' : 'missing') : earned >= points ? 'met' : earned > 0 ? 'partial' : 'missing', reason: `Staff-only reason: ${id}.` });

// Module 3: one criterion for each rubric item, partial-credit variants folded in.
function moduleThree(result) {
  ctx.__result = result;
  const scored = clone(run("AdminSubmissionSheet._registry.get('lab-siem-triage').scorer(__result, {})"));
  const rubric = run('M03E_RUBRIC');
  const incidents = run('M03E_CHILD_INCIDENTS');
  return { scored, competencies: scored.competencies.map((comp) => {
    if (comp.id === 'incident-resolution') {
      const has = (start) => comp.evidence.some((line) => line.startsWith(start));
      return { id: comp.id, label: comp.label, points: comp.max, earned: comp.earned, criteria: [
        ...incidents.map((incident) => crit(`${incident.id.toLowerCase()}-resolved`, 2, has(`${incident.id} resolved with supported`) ? 2 : 0)),
        ...incidents.map((incident) => crit(`${incident.id.toLowerCase()}-unsupported`, -2, comp.deductions.some((line) => line.includes(incident.id)) ? -2 : 0)),
        crit('children-resolved', 1, has('Parent case') ? 1 : 0)] };
    }
    const items = rubric.competencies.find((entry) => entry.id === comp.id).items;
    const tag = (item) => (item.pts > 0 ? `${item.level ? `[${item.level}] ` : ''}${item.label} (+${item.pts})` : `${item.label} (${item.pts})`);
    const hit = (item) => (item.pts > 0 ? comp.evidence : comp.deductions).includes(tag(item));
    return { id: comp.id, label: comp.label, points: comp.max, earned: comp.earned, criteria: Array.from(items).map((item, index) => {
      if (item.variant) return null;
      const variant = items[index + 1] && items[index + 1].variant ? items[index + 1] : null;
      return crit(`item-${index}`, item.pts, hit(item) ? item.pts : variant && hit(variant) ? variant.pts : 0);
    }).filter(Boolean) };
  }) };
}

// The recommendation the database would hold for this case.
function recommendationFor(row) {
  const result = row.result || {};
  const payload = result.review_payload || result.reviewPayload || {};
  let competencies;
  let critical = [...(result.critical_errors || result.criticalMisses || [])].map((reason, index) => ({ id: `rule-${index}`, effect: 'cap', cap: 69, reason: String(reason) }));
  if (row.lab_key === 'lab-siem-triage') {
    const three = moduleThree(result);
    competencies = three.competencies;
    critical = Array.from(run('M03E_RUBRIC').critical).filter((rule) => three.scored.criticalMisses.includes(rule.label)).map((rule) => ({ id: rule.id, effect: 'cap', cap: 69, reason: rule.label }));
  } else {
    const list = [result.breakdown, result.criteria, payload.criteria].find((value) => Array.isArray(value) && value.length);
    const known = Array.isArray(payload.criteria) ? payload.criteria : [];
    if (list) {
      competencies = list.map((c) => {
        const id = c.id || (known.find((entry) => entry.label === c.label) || {}).id;
        const points = Number(c.points ?? c.score);
        const comp = { id, label: c.label, points: Number(c.max), earned: points, criteria: [crit(id, Number(c.max), points)] };
        if (id === 'intelligence-verdicts' && payload.intelligenceVerdicts) {
          comp.criteria = payload.intelligenceVerdicts.flatMap((verdict) => {
            const key = String(verdict.indicatorId).toLowerCase();
            const right = verdict.assessment === 'correct';
            return [crit(`${key}-verdict`, verdict.max - 1, right ? verdict.max - 1 : 0), crit(`${key}-reasoning`, 1, right && verdict.points >= verdict.max ? 1 : 0),
              crit(`${key}-contradicted`, -2, verdict.assessment === 'contradicted' ? -2 : 0)];
          });
        }
        return comp;
      });
    } else if (result.breakdown && typeof result.breakdown === 'object') {
      competencies = Object.entries(result.breakdown).map(([id, points]) => ({ id, label: id, points: 100, earned: Number(points), criteria: [crit(id, 100, Number(points))] }));
    } else return null;
  }
  return { lab_attempt_id: row.id, status: 'scored', competencies, critical_reasons: critical, recommended_total: row.score, recommended_score: row.score, scored_on: 'submit', key_rubric_version: 'test', key_revision: 1 };
}

// The same attempt as Sprint 1's portal sends it: work only, no score.
function workOnly(row) {
  const next = clone(row);
  const payloadKey = next.result.reviewPayload ? 'reviewPayload' : 'review_payload';
  const payload = next.result[payloadKey];
  next.result = { ...without(next.result, SCORE_KEYS), kind: 'soc-prove' };
  if (payload) {
    next.result[payloadKey] = without(payload, SCORE_KEYS);
    if (payload.intelligenceVerdicts) next.result[payloadKey].intelligenceVerdicts = payload.intelligenceVerdicts.map((verdict) => without(verdict, ['assessment', 'points', 'max', 'reasoningCredited', 'miss']));
  }
  if (row.lab_key === 'lab-capstone') delete next.result[payloadKey]; // Module 12 sends the ticket and its state only
  next.score = null;
  next.scoring_engine_version = 'prove-engine-v1';
  delete next.reviewed_at;
  return next;
}

const env = { run, AdminSubmissionSheet: Sheet, clone };
const labs = new Set();
let compared = 0;
const differences = [];
const samples = new Map();
for (const file of fs.readdirSync(path.join(__dirname, 'admin-sheets')).filter((name) => /^soc-m\d\d\.cases\.js$/.test(name)).sort()) {
  for (const entry of require(path.join(__dirname, 'admin-sheets', file))(env)) {
    const row = clone(entry.row);
    if (row.score === null || row.score === undefined || !row.result || !row.id) continue;
    // A damaged older attempt with its criterion ids stripped. The database always
    // returns ids, so there is nothing to compare. The same for an older Module
    // 12 attempt with its case record stripped: new ones always carry it.
    if (/neither criterion ids nor an evidence record|only the review artifact/.test(entry.name)) continue;
    const rec = recommendationFor(row);
    if (!rec) continue;
    const options = { item: { lead: row, rows: [row], ids: [row.id] } };
    const before = Sheet.evaluate(row, options);
    const next = workOnly(row);
    recommendations.set(next.id, rec);
    const after = Sheet.evaluate(next, { item: { lead: next, rows: [next], ids: [next.id] } });
    const name = `${file} · ${entry.name}`;
    before.sections.forEach((section, index) => {
      if (after.sections[index].status !== section.status) differences.push(`${name} · ${section.id}: ${section.status} -> ${after.sections[index].status}`);
    });
    if (after.score !== before.score) differences.push(`${name}: score ${before.score} -> ${after.score}`);
    if (after.verdict.kind !== before.verdict.kind) differences.push(`${name}: verdict ${before.verdict.kind} -> ${after.verdict.kind}`);
    const html = Sheet.render(next, { notesHtml: '<p>buttons</p>' });
    hasNot(html, /<dt[^>]*>System score<|data-sheet-rubric /, `${name}: one score, from the server`);
    labs.add(row.lab_key);
    compared += 1;
    if (!samples.has(row.lab_key)) samples.set(row.lab_key, { old: row, next, rec });
  }
}
assert.deepEqual(differences, [], `sheets differ from the older ones:\n${differences.join('\n')}`);
assert.equal(new Set([...labs].map((key) => Sheet._registry.get(key))).size, 12, `all 12 modules compared (${[...labs].join(', ')})`);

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
  // The saved label wins over the attempt's shape.
  engines.set(next.id, 'portal-client-scorer-v1');
  assert.equal(run('socProveServerScored')(next), false);
  engines.clear();
  console.log(`SOC server-scored sheets: ${compared} attempts across ${labs.size} labs match the older sheets.`);
})().catch((error) => { console.error(error); process.exit(1); });
