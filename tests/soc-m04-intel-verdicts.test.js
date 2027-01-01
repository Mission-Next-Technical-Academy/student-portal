#!/usr/bin/env node
// Module 04 indicator verdicts (capstone skill backfill, gap A): Practice It guidance, Prove It isolation,
// persistence, backward compatibility, and the instructor review card. Plain assert script like its siblings.
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const portal = path.join(__dirname, '..', 'portal');
const read = (file) => fs.readFileSync(path.join(portal, file), 'utf8');
const context = { URL, FormData };
vm.createContext(context);
for (const file of ['soc-m04-assessment-data.js', 'soc-m04-practice-feedback.js', 'soc-m04-assessment-state.js', 'soc-m04-assessment-actions.js', 'soc-m04-intelligence-ui.js']) {
  vm.runInContext(read(file), context, { filename: file });
}
const get = (name) => vm.runInContext(name, context);
const ui = get('SocM04IntelligenceUi');
const stateApi = get('SocM04AssessmentState');
const fixture = get('SocM04AssessmentData');
const local = (value) => JSON.parse(JSON.stringify(value));
const stamp = '2026-09-24T09:30:00Z';

assert.strictEqual(ui.campaignForEdit({ sourceReportId: 'M04-R-002', campaign: '' }, fixture.scenario.reports),
  'Northstar Spray Cluster (reported)', 'editing an IOC inherits the campaign displayed from its linked report');
assert.strictEqual(ui.campaignForEdit({ sourceReportId: 'M04-R-002', campaign: 'Analyst campaign' }, fixture.scenario.reports),
  'Analyst campaign', 'an IOC-specific campaign remains the editable value');

const RATIONALE = Object.fromEntries(fixture.scenario.verdictIndicators.map((item) =>
  [item.id, 'My notes explain why I selected this indicator decision.']));
const SAVED = Object.fromEntries(fixture.scenario.verdictIndicators.map((item) => [item.id, 'unknown']));
const verdicts = (decisions, rationales = RATIONALE) => Object.fromEntries(Object.entries(decisions).map(([id, decision]) => [id, { decision, rationale: rationales[id] ?? RATIONALE[id], recordedAt: stamp }]));
// ---- Data contract ----------------------------------------------------------------------------------------------
{
  assert.equal(fixture.scenario.truth, undefined);
  assert(fixture.scenario.verdictIndicators.every((i) => i.value && i.type && i.origin && i.context));
  assert.strictEqual(fixture.scenario.iocs.length, 3, 'the feed IOC list itself is unchanged');
}

// ---- recordVerdict ------------------------------------------------------------------------------------------------
{
  const a = {};
  assert.throws(() => ui.recordVerdict(a, fixture, 'nope', 'malicious', RATIONALE['M04-I-001'], stamp), /indicator/i);
  assert.throws(() => ui.recordVerdict(a, fixture, 'M04-I-001', 'guilty', RATIONALE['M04-I-001'], stamp), /malicious, benign, or unknown/);
  assert.throws(() => ui.recordVerdict(a, fixture, 'M04-I-001', 'malicious', 'too short', stamp), /at least 25/);
  assert.throws(() => ui.recordVerdict(a, fixture, 'M04-I-001', 'malicious', 'x'.repeat(1001), stamp), /under 1000/);
  assert.throws(() => ui.recordVerdict(a, fixture, 'M04-I-001', 'malicious', RATIONALE['M04-I-001'], 'not a date'), /timestamp/);
  assert.deepStrictEqual(local(a.intelVerdicts || {}), {}, 'rejected input records nothing');
  ui.recordVerdict(a, fixture, 'M04-I-001', 'unknown', RATIONALE['M04-I-002'], stamp);
  ui.recordVerdict(a, fixture, 'M04-I-001', 'malicious', `  ${RATIONALE['M04-I-001']}  `, stamp);
  assert.strictEqual(a.intelVerdicts['M04-I-001'].decision, 'malicious', 'a later record replaces the earlier verdict');
  assert.strictEqual(a.intelVerdicts['M04-I-001'].rationale, RATIONALE['M04-I-001'], 'rationale is trimmed');
  assert.deepStrictEqual(local(a.actionHistory.map((e) => e.type)), ['intel_verdict', 'intel_verdict']);
  assert.deepStrictEqual(local(a.actionHistory[1].details), { indicatorId: 'M04-I-001', decision: 'malicious' });
  assert.equal(a.actionHistory.length, 2);
}

// ---- Persistence: jsonb key reorder -------------------------------------------------------------------------------------
{
  const reversed = (obj) => Object.fromEntries(Object.entries(obj).reverse());
  const stored = {
    caseRecord: { notes: 'keep', submitted: true },
    assessment: {
      intelHints: reversed({ 'M04-I-001': 2, 'M04-C-001': 1 }),
      intelVerdicts: reversed(Object.fromEntries(Object.entries(verdicts(SAVED)).map(([id, v]) => [id, reversed(v)]))),
      actionHistory: [], nextActionSequence: 1,
    },
  };
  const first = stateApi.normalize(stored, fixture).assessment;
  for (const [id, decision] of Object.entries(SAVED)) {
    assert.strictEqual(first.intelVerdicts[id].decision, decision);
    assert.strictEqual(first.intelVerdicts[id].rationale, RATIONALE[id]);
    assert.strictEqual(first.intelVerdicts[id].recordedAt, stamp);
  }
  assert.strictEqual(first.intelHints['M04-I-001'], 2);
  assert.strictEqual(first.intelHints['M04-C-001'], 1);
  // Idempotent, and a second reorder of the normalized result changes nothing that is read by key.
  const second = stateApi.normalize(JSON.parse(JSON.stringify({ assessment: reversed(first) })), fixture).assessment;
  assert.deepStrictEqual(Object.keys(second.intelVerdicts).sort(), Object.keys(SAVED).sort());
  for (const id of Object.keys(SAVED)) assert.deepStrictEqual(local(second.intelVerdicts[id]), local(first.intelVerdicts[id]));
  // Legacy and malformed values degrade to empty / dropped, never throw.
  assert.deepStrictEqual(local(stateApi.normalize({ assessment: { selectedIocIds: [] } }, fixture).assessment.intelVerdicts), {});
  const dirty = stateApi.normalize({ assessment: { intelVerdicts: { a: null, b: { decision: 'guilty', rationale: 'x' }, c: { decision: 'benign' }, d: { decision: 'benign', rationale: 'a valid rationale for this one' }, e: [] }, intelHints: { a: -1, b: 'x', c: 2, d: 99 } } }, fixture).assessment;
  assert.deepStrictEqual(Object.keys(dirty.intelVerdicts), ['d']);
  assert.deepStrictEqual(local(dirty.intelHints), { c: 2 });
  assert.deepStrictEqual(local(stateApi.normalize({ assessment: { intelVerdicts: [1, 2] } }, fixture).assessment.intelVerdicts), {});
}

// ---- Rendering: Prove It has no guidance, Practice It has hints and instant feedback ------------------------------------------
{
  const a = { intelVerdicts: verdicts({ 'M04-C-001': 'malicious' }, { 'M04-C-001': 'Looks hostile to me given the repeated failures here.' }) };
  const prove = ui.renderVerdicts(a, fixture);
  assert.strictEqual((prove.match(/data-m04-verdict-form/g) || []).length, 4, 'one control per indicator');
  assert(prove.includes('value="malicious"') && prove.includes('value="benign"') && prove.includes('value="unknown"'));
  assert(prove.includes('data-m04-verdict-recorded="M04-C-001"'), 'the learner sees their own recorded verdict');
  assert(!/data-m04-verdict-hint|data-m04-verdict-feedback|m04-ti-verdict-hints/.test(prove), 'Prove It: no hints and no answer feedback');
  assert(!/unknown is the right answer|supported|contradict/i.test(prove), 'Prove It copy does not reveal how to answer');
  assert.strictEqual(ui.renderVerdicts(a, fixture, { guided: false }), prove);
  assert.strictEqual(ui.renderVerdicts({}, { scenario: {} }), '', 'consoles without verdict indicators (later modules) render nothing');
  const escaped = ui.renderVerdicts({ intelVerdicts: { 'M04-I-001': { decision: 'malicious', rationale: '<img src=x onerror=alert(1)> and more words to pass', recordedAt: stamp } } }, fixture);
  assert(!escaped.includes('<img src=x'));

  // Practice It, driven by the real guided fixture block in soc-analyst-module-04.js.
  const source = read('soc-analyst-module-04.js');
  const block = source.slice(source.indexOf('// Practice It indicator verdicts'), source.indexOf('MODULE_FOUR_GUIDED_FIXTURE.scenario.reports[0].summary'));
  assert(block.length > 500, 'guided verdict block found');
  const g = { MODULE_FOUR_GUIDED_FIXTURE: { scenario: { truth: {} } } };
  vm.createContext(g);
  vm.runInContext(block, g);
  const gf = vm.runInContext('MODULE_FOUR_GUIDED_FIXTURE', g);
  const gt = gf.scenario.truth;
  assert.strictEqual(gf.scenario.verdictIndicators.length, 4);
  const decisions = Object.values(gt.indicatorDecisions);
  assert(decisions.includes('malicious') && decisions.includes('benign') && decisions.filter((d) => d === 'unknown').length >= 1);
  assert.strictEqual(Object.values(gt.indicatorPoints).reduce((n, x) => n + x, 0), 10);
  for (const tokens of Object.values(gt.indicatorEvidence)) for (const token of tokens) assert(source.includes(`'${token}'`) || source.includes(`"${token}"`), `guided evidence token ${token} appears in the guided data`);
  for (const indicator of gf.scenario.verdictIndicators) {
    assert.strictEqual(gf.scenario.verdictHints[indicator.id].length, 3, 'three progressive hints per indicator');
    assert(gf.scenario.verdictFeedback[indicator.id].why && gf.scenario.verdictFeedback[indicator.id].nudge);
  }
  const ga = {};
  const startGuided = ui.renderVerdicts(ga, gf, { guided: true });
  assert(startGuided.includes('data-m04-verdict-hint="GL4-I-301"') && !startGuided.includes('m04-ti-verdict-hints'), 'hints are offered but not shown until asked');
  assert.strictEqual(ui.revealHint(ga, gf, 'GL4-I-301'), 1);
  assert.strictEqual(ui.revealHint(ga, gf, 'GL4-I-301'), 2);
  assert.strictEqual(ui.revealHint(ga, gf, 'GL4-I-301'), 3);
  assert.strictEqual(ui.revealHint(ga, gf, 'GL4-I-301'), 3, 'hints stop at the last one');
  const hinted = ui.renderVerdicts(ga, gf, { guided: true });
  assert.strictEqual((hinted.match(/<li>/g) || []).length, 3);
  assert(/data-m04-verdict-hint="GL4-I-301"[^>]*disabled/.test(hinted));
  const fb = (id, decision, rationale) => ui.verdictFeedback(gf, id, { decision, rationale });
  assert.strictEqual(fb('GL4-I-301', 'malicious', 'Three accounts failed and acct-62 then signed in (GL4-A-104).').tone, 'good');
  assert.strictEqual(fb('GL4-I-301', 'malicious', 'This is obviously the attacker so call it hostile now.').tone, 'close', 'right verdict, no cited record');
  assert.strictEqual(fb('GL4-I-301', 'benign', 'Looks like a normal address to me, nothing special there.').tone, 'wrong');
  assert.strictEqual(fb('GL4-I-301', 'unknown', 'Not sure about this one at the moment, need more.').tone, 'close');
  assert.strictEqual(fb('GL4-C-401', 'benign', 'acct-67 failures follow the CR-288 credential refresh change.').tone, 'good');
  assert.strictEqual(fb('GL4-C-401', 'malicious', 'Repeated failures from acct-67 look like a spray attack.').tone, 'wrong');
  assert.strictEqual(fb('GL4-I-302', 'unknown', 'No record in this case mentions this address at all.').tone, 'good', 'unknown is the supported answer when the case is silent');
  assert.strictEqual(fb('GL4-I-302', 'malicious', 'It is listed against a phishing cluster so it is hostile.').tone, 'wrong');
  ui.recordVerdict(ga, gf, 'GL4-I-302', 'unknown', 'No record in this case mentions this address at all.', stamp);
  const withFeedback = ui.renderVerdicts(ga, gf, { guided: true });
  assert(withFeedback.includes('data-m04-verdict-feedback="GL4-I-302"') && withFeedback.includes('is-good'));
  assert(!ui.renderVerdicts(ga, gf, {}).includes('data-m04-verdict-feedback'), 'feedback never appears outside Practice It');

  // The new guide steps point at the verdict cards on the Threat Intelligence tab and cover each verdict kind.
  const stepsSource = source.slice(source.indexOf('const MODULE_FOUR_GUIDED_SPRAY_QUERY'), source.indexOf('function moduleFourGuidedDebrief'));
  const steps = vm.runInContext(`${stepsSource}; moduleFourGuidedSteps()`, vm.createContext({}));
  const verdictSteps = steps.filter((step) => step.tab === 'intelligence');
  assert.strictEqual(verdictSteps.length, 3);
  assert(verdictSteps.every((step) => step.title && step.body && step.lookFor && step.task && /data-m04-verdict-card="GL4-/.test(step.target)));
  assert.deepStrictEqual(local(verdictSteps.map((s) => s.target.match(/GL4-[A-Z]-\d+/)[0])), ['GL4-I-301', 'GL4-C-401', 'GL4-I-302']);
  // U21: the guide builds and runs the detection first, then enriches its alert.
  assert(steps.findIndex((s) => s.tab === 'intelligence') > steps.findIndex((s) => s.id === 'alert'), 'verdicts come after the rule has raised and the learner reviewed its alert');
}

// ---- Console wiring --------------------------------------------------------------------------------------------------------
{
  const tools = read('soc-console-tools.js');
  assert(tools.includes('renderVerdicts(ctx.assessment(), ctx.fixture, { guided: ctx.guided === true })'));
  assert(tools.includes("data-m04-verdict-form") && tools.includes('SocM04IntelligenceUi.recordVerdict('));
  assert(tools.includes('verdictHint && ctx.guided === true'), 'hints are wired for Practice It only');
  const source = read('soc-analyst-module-04.js');
  const proveCtx = source.slice(source.indexOf("const MODULE_FOUR_CONSOLE = SocConsoleTools.mount('m04'"), source.indexOf('// Practice It uses a separately persisted case root'));
  assert(!proveCtx.includes('guided'), 'the Prove It console pack is not given the guided flag');
  assert(source.includes("MODULE_FOUR_GUIDED_CONSOLE = SocConsoleTools.mount('m04-guided'"));
  assert(/packs: \[\{ id: 'm04', ctx: \{ guided: true, assessment: moduleFourGuidedAssessment/.test(source));
}


console.log('M04 indicator verdict tests passed.');
