// Help Desk capstone (Module 12, key its-12): what the course page does and
// does not do with an attempt, and how the instructor sheet shows an attempt
// saved by the earlier capstone page.
//
//   - The browser no longer scores the capstone: the page has no scorer, no
//     ticket list, no worksheet, and never calls recordCapstoneSubmission,
//     markModuleLabComplete or persistPortfolioArtifact (CLAUDE.md: never
//     trust a score computed in the browser).
//   - Until the capstone is scored (ITS12_PROVE_OPEN), the card has no launch
//     button and the page handles no simulator message, so a Prove message
//     for its-12 saves nothing.
//   - A finalized capstone links to the marked lab; a waiting attempt, a
//     returned one and a failed save show the shared status lines. No score
//     or pass mark is shown before the instructor finalizes.
//   - The instructor sheet shows an older-format attempt (six worksheet
//     tickets, a KB article and a reflection) with everything the student
//     wrote, untruncated, and checks nothing.
// Synthetic data only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
ctx.render = () => {};
ctx.requestAnimationFrame = (fn) => fn();

const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const LAB = 'lab-its-12-capstone';
const Sheet = run('AdminSubmissionSheet');
const PAGE = fs.readFileSync(path.join(__dirname, '..', 'portal', 'it-support-module-12.js'), 'utf8');

const SUBMITTED = '2026-10-01T10:00:00Z';
const REVIEWED = '2026-10-02T10:00:00Z';
const waiting = () => ({ completedAt: SUBMITTED, reviewedAt: null, redoRequested: false, supersededAt: null });
const approved = () => ({ ...waiting(), reviewedAt: REVIEWED });
const returned = () => ({ ...waiting(), reviewedAt: REVIEWED, redoRequested: true });

function hdUser(attempts = {}) {
  return {
    userId: 'user-hdesk', email: 'hdesk@test.invalid', trackCode: 'HDESK',
    enrollments: [{ programSlug: 'it-support', status: 'active', accessMode: 'full' }],
    remoteModuleProgress: {}, remoteVerifiedModuleProgress: {}, remoteModuleDetail: {},
    latestLabAttemptByKey: attempts, openLabRedoFeedbackByLabKey: {}, openLabRedosByModuleKey: {},
  };
}

function open(user) {
  ctx.supabaseCalls.length = 0;
  ctx.localStorage.clear();
  ctx.supabaseResponder = () => ({ data: null, error: null });
  return run(`MODULE_LABS['it-support/12']`).view(user, HD);
}
const noGrade = (page, label) => {
  assert.doesNotMatch(page, /\d+\/100|Capstone passed|Provisional|Triage & prioritization/, `${label}: no score, pass mark or breakdown`);
};

function testNoBrowserScorer() {
  ['its12Score', 'ITS12_TICKETS', 'ITS12_RUBRIC', 'itswTicketQueue', 'recordCapstoneSubmission', 'markModuleLabComplete', 'persistPortfolioArtifact'].forEach((name) => {
    assert.ok(!PAGE.includes(name), `the page never mentions ${name}`);
  });
  assert.equal(run(`typeof its12Score`), 'undefined', 'no browser scorer is defined');
  assert.equal(run(`typeof ITS12_TICKETS`), 'undefined', 'the page holds no tickets');
}

function testCardHasNoLaunchBeforeScoring() {
  const user = hdUser();
  // Both readings done and the check complete: the card is open but has no button.
  const html = open(user);
  assert.equal(run('ITS12_PROVE_OPEN'), false);
  assert.doesNotMatch(html, /data-its12-prove-launch|\?prove=/, 'no launch link while the capstone is unscored');
  assert.match(html, /Opens when you’ve marked both readings done and passed the Capstone Readiness Check/);
  run('its12State.readinessCheckCompleted = true');
  [1, 2].forEach((n) => { LabRuntime.saveCaseState('its-12-readings-v1', 'its-12', user, { readings: { 'its-12-reading-1': '2026-11-30T10:00:00Z', 'its-12-reading-2': '2026-11-30T10:00:00Z' } }, {}); });
  const card = run('its12Capstone()');
  assert.doesNotMatch(card, /data-its12-prove-launch|\?prove=/, 'an opened card still has no launch link');
}

function testNoMessageHandler() {
  assert.equal(run(`MODULE_LABS['it-support/12'].onMessage`), undefined, 'the page registers no message handler');
  assert.ok(!/itsProveReceiveMessage/.test(PAGE), 'the page never receives a Prove message');
  ctx.supabaseCalls.length = 0;
  const event = { origin: new URL(run('SIM_ORIGIN')).origin, data: { type: 'mnt-prove-submit', moduleKey: 'its-12', labKey: LAB, kind: 'hdesk-prove' }, source: { postMessage() {} } };
  run(`(function(){ const handler = MODULE_LABS['it-support/12'].onMessage; if (handler) handler(${JSON.stringify(event)}); })()`);
  assert.equal(ctx.supabaseCalls.filter((c) => c.table === 'lab_attempts' && c.op === 'insert').length, 0, 'nothing is saved');
}

function testStatusLines() {
  const waitingHtml = open(hdUser({ [LAB]: waiting() }));
  assert.match(waitingHtml, /waiting for instructor review/);
  noGrade(waitingHtml, 'waiting');
  const returnedHtml = open(hdUser({ [LAB]: returned() }));
  assert.match(returnedHtml, /returned for revision/i);
  noGrade(returnedHtml, 'returned');
}

function testFinalizedLinksToMarkedLab() {
  const html = open(hdUser({ [LAB]: approved() }));
  assert.match(html, /data-action="open-marked-lab" data-lab-key="lab-its-12-capstone"/, 'links to the marked lab');
  assert.doesNotMatch(html, /Start the capstone|Reopen the capstone/, 'no new attempt after approval');
}

function testPracticeLabsKeepHelpDeskVersion() {
  const user = hdUser();
  ctx.supabaseCalls.length = 0;
  ctx.supabaseResponder = () => ({ data: null, error: null });
  return run('itsSubmitLabAttempt')(user, 'its-03', 'lab-its-03-coach', { state: 'complete', result: {} }).then(() => {
    const row = ctx.supabaseCalls.find((c) => c.table === 'lab_attempts' && c.op === 'insert');
    assert.equal(row.payload.rubric_version, 'it-support-practice-v1', 'callers without a version keep the Help Desk default');
  });
}

const sheetFor = (result) => Sheet.evaluate({ lab_key: LAB, track_code: 'HDESK', score: 90, pass_threshold: 70, completed_at: '2026-10-21T10:00:00Z', result });

function testOlderFormatSheetShowsEverythingWritten() {
  const long = `${'The user could not sign in. '.repeat(60)}END`;
  const sheet = sheetFor({
    ticketResponses: { 'OLD-0001': { priority: '1', category: 'security', decision: 'escalate', firstStep: 'Isolate the laptop', reasoning: long } },
    kbArticle: `Symptom: slow. ${long}`, afterAction: 'I would confirm scope sooner.',
  });
  const ids = [...sheet.sections.map((s) => s.id)];
  assert.deepEqual(ids, ['capstone-older-format', 'capstone-old-0001', 'knowledge-article', 'after-action']);
  assert.match(JSON.stringify(sheet.sections[0]), /Older capstone format/);
  const json = JSON.stringify(sheet.sections);
  assert.ok(json.includes('END'), 'the long reasoning is shown untruncated');
  assert.ok(json.includes('I would confirm scope sooner.'));
  // None of the old right-answer checks (priority, category, first step,
  // decision, reasoning, article, reflection) remain.
  assert.doesNotMatch(JSON.stringify(sheet.sections), /Priority reflects|Category fits|First step addresses|Resolve or escalate decision|Reasoning connects|Article includes|Reflection gives/);
}

function testSheetWithoutOldTicketsStillOpens() {
  const sheet = sheetFor({});
  assert.deepEqual([...sheet.sections.map((s) => s.id)], ['knowledge-article', 'after-action'], 'no "older format" line without worksheet answers');
}

(async () => {
  const tests = [
    testNoBrowserScorer,
    testCardHasNoLaunchBeforeScoring,
    testNoMessageHandler,
    testStatusLines,
    testFinalizedLinksToMarkedLab,
    testPracticeLabsKeepHelpDeskVersion,
    testOlderFormatSheetShowsEverythingWritten,
    testSheetWithoutOldTicketsStillOpens,
  ];
  let failed = 0;
  for (const test of tests) {
    try {
      await test();
      console.log(`ok   ${test.name}`);
    } catch (err) {
      failed += 1;
      console.log(`FAIL ${test.name}\n     ${String(err && err.message).split('\n')[0]}`);
    }
  }
  if (failed) { console.log(`${failed} of ${tests.length} failed`); process.exit(1); }
  console.log(`all ${tests.length} passed`);
})();
