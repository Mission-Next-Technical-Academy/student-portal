// Module card states on the program page.
//
// Two contracts:
//   1. Programs without `truthfulModuleStates` (AI/ML, Electrical) render
//      exactly what they rendered before that flag existed. Their card HTML is
//      compared with the existing snapshot. SOC entries cover the reviewed states.
//      Regenerate only on purpose: UPDATE_LEGACY_SNAPSHOT=1 node tests/module-card-state.test.js
//   2. Opted-in programs (Help Desk and SOC) derive every card state from database
//      data alone; browser storage never changes the result.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPortal } = require('./portal-vm');

const SNAPSHOT = path.join(__dirname, 'fixtures', 'module-card-legacy-snapshot.json');
const ctx = loadPortal();
const run = (code) => require('node:vm').runInContext(code, ctx);
const program = (slug) => run(`PROGRAMS.find((p) => p.slug === ${JSON.stringify(slug)})`);

function makeUser(slug, trackCode, data = {}) {
  return {
    userId: `user-${slug}`,
    email: `${slug}@test.invalid`,
    trackCode,
    enrollments: [{ programSlug: slug, status: 'active', accessMode: 'full' }],
    remoteModuleProgress: {},
    remoteVerifiedModuleProgress: {},
    remoteModuleDetail: {},
    openLabRedosByModuleKey: {},
    latestLabAttemptByKey: {},
    ...data,
  };
}

const finished = (extra = {}) => ({ completedAt: '2026-10-01T10:00:00Z', reviewedAt: null, redoRequested: false, ...extra });
const approved = (extra = {}) => finished({ reviewedAt: '2026-10-02T10:00:00Z', ...extra });

function setEngagement(user, engagement) {
  ctx.localStorage.clear();
  if (engagement) ctx.localStorage.setItem(run('moduleEngagementKey')(user), JSON.stringify(engagement));
}

/* ------------------------------------------------- 1. non-opted-in programs */

function legacyScenarios() {
  const out = {};
  const cases = [
    ['soc-analyst', 'SOCAN', ['soc-01', 'soc-02'], { required: 'lab-soc-escalation', practice: 'lab-soc-environment' }],
    ['ai-ml', 'AIENG', ['aim-01', 'aim-02'], { required: 'lab-aim-01-cli-utility' }],
  ];
  cases.forEach(([slug, track, [first, second], labs]) => {
    const p = program(slug);
    const scenarios = {
      fresh: {},
      openedInThisBrowser: { engagement: { openedModules: [`${slug}:${first}`], completedLabs: [] } },
      labDoneInThisBrowser: { engagement: { openedModules: [], completedLabs: [`${slug}:${first}:${labs.required}`] } },
      remoteInProgressRow: { data: { remoteModuleProgress: { [first]: 'in_progress' } } },
      requiredSubmitted: { data: { latestLabAttemptByKey: { [labs.required]: finished() } } },
      requiredApprovedNotVerified: { data: { latestLabAttemptByKey: { [labs.required]: approved() } } },
      redo: { data: {
        latestLabAttemptByKey: { [labs.required]: finished({ reviewedAt: '2026-10-02T10:00:00Z', redoRequested: true }) },
        openLabRedosByModuleKey: { [first]: { labKey: labs.required, labTitle: 'Returned lab', feedback: [{ item_label: 'Notes', comment: 'Add the log line.' }] } },
      } },
      redoNoNotes: { data: { openLabRedosByModuleKey: { [first]: { labKey: labs.required, labTitle: 'Returned lab', feedback: [] } } } },
      verifiedComplete: { data: { remoteVerifiedModuleProgress: { [first]: true }, latestLabAttemptByKey: { [labs.required]: approved() } } },
      verifiedCompleteWithRedo: { data: {
        remoteVerifiedModuleProgress: { [first]: true },
        openLabRedosByModuleKey: { [first]: { labKey: labs.required, labTitle: 'Returned lab', feedback: [] } },
      } },
      secondModuleSubmitted: { data: {
        remoteVerifiedModuleProgress: { [first]: true },
        latestLabAttemptByKey: Object.fromEntries(run('LABS').filter((l) => l.module === second).map((l) => [l.key, finished()])),
      } },
    };
    if (labs.practice) scenarios.practiceSubmittedOnly = { data: { latestLabAttemptByKey: { [labs.practice]: finished() } } };
    Object.entries(scenarios).forEach(([name, scenario]) => {
      const user = makeUser(slug, track, scenario.data);
      setEngagement(user, scenario.engagement);
      [first, second].forEach((key) => {
        out[`${slug}/${name}/${key}`] = run('moduleCard')(p, key, user);
      });
    });
  });
  const electrical = program('electrical');
  const elecUser = makeUser('electrical', 'ELECT');
  setEngagement(elecUser, null);
  out['electrical/fresh/elec-01'] = run('moduleCard')(electrical, Object.keys(electrical.modules)[0], elecUser);
  ctx.localStorage.clear();
  return out;
}

{
  const actual = legacyScenarios();
  if (process.env.UPDATE_LEGACY_SNAPSHOT === '1') {
    fs.mkdirSync(path.dirname(SNAPSHOT), { recursive: true });
    fs.writeFileSync(SNAPSHOT, `${JSON.stringify(actual, null, 2)}\n`);
    console.log(`wrote ${Object.keys(actual).length} legacy card snapshots`);
  } else {
    const expected = JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8'));
    assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort());
    Object.keys(expected).forEach((key) => assert.equal(actual[key], expected[key], `legacy card changed: ${key}`));
  }
}

/* ------------------------------------------- 2. opted-in programs (Help Desk and SOC) */

const HD = program('it-support');
assert.equal(HD.truthfulModuleStates, true, 'Help Desk opts in');
assert.equal(program('soc-analyst').truthfulModuleStates, true, 'SOC opts in (PR #60 decision D3)');
['soc-analyst', 'ai-ml', 'electrical'].forEach((slug) => {
  if (slug !== 'soc-analyst') assert.notEqual(program(slug).truthfulModuleStates, true, `${slug} does not opt in`);
  assert.equal(program(slug).stateLabels, undefined, `${slug} keeps the default labels`);
});
assert.equal(run('STATE_STYLES').complete.label, 'Complete', 'default labels unchanged');

// Module 1's Practice It labs: the practice tickets (students see Lab 1.9)
// and the guided lab (students see Lab 1.8). The old validation lab, LMS &
// Environment Validation, is retired: kept in LABS for its past attempts.
const LAB_1 = 'lab-its-01-practice-tickets';
const LAB_2 = 'lab-its-01-ticket-triage';
const RETIRED = 'lab-its-01-lms-validation';
const PROVE = 'lab-its-01-prove-it';
const TITLE_1 = 'Lab 1.9 · Practice tickets';
const TITLE_2 = 'Lab 1.8 · Guided Lab: A Day in the Life of an L1 Technician';
const PROVE_TITLE = 'Module 1 · Prove It: Independent Ticket';
// course_module_labs rows with gates_completion as loaded by fetchUserDetails
// (same rows as the migrations): every catalogued lab except Practice It ones.
const REGISTRY = Object.fromEntries(Object.keys(HD.modules).map((key) => [key, run('LABS').filter((l) => l.module === key && l.phase !== 'practice').map((l) => l.key)]));
// A module with two required labs, for the per-lab card mechanics below
// (Module 1's registry before its Prove It gated completion).
const TWO_LABS = { ...REGISTRY, 'its-01': [LAB_1, LAB_2] };

const hdUser = (data = {}) => makeUser('it-support', 'HDESK', { requiredLabsByModuleKey: REGISTRY, openLabRedoFeedbackByLabKey: {}, ...data });
const hdUser2 = (data = {}) => hdUser({ requiredLabsByModuleKey: TWO_LABS, ...data });
const pill = (html) => (/<i class="ri-[^"]+"><\/i>([^<]+)\n/.exec(html) || [])[1];
const dot = (html) => /mnt-module-completion-dot[^>]*aria-label="([^"]*)"/.exec(html)[1];
const panel = (html) => (/<div [^>]*data-module-lab-status>[\s\S]*?<\/div>/.exec(html) || [''])[0];
const lines = (html) => [...panel(html).matchAll(/<li data-lab-status="([a-z_]+)">([^<]*)/g)].map((m) => [m[1], m[2].replace(/&amp;/g, '&').trim()]);
function card(user, key = 'its-01', prog = HD, engagement = null) {
  setEngagement(user, engagement);
  const html = run('moduleCard')(prog, key, user);
  const state = run('moduleCardState')(prog, key, user, run('hasModuleAccess')(user, prog.slug, key)).state;
  ctx.localStorage.clear();
  return { html, state, label: pill(html), dot: dot(html), panel: panel(html), lines: lines(html) };
}

const PASSED_DOT = 'Module Passed: all required labs passed and reviewed by your instructor.';
const NOT_PASSED_DOT = 'Module not passed yet: complete the module and submit every required lab for review by your instructor.';

// Not Started: no rows anywhere.
{
  const c = card(hdUser());
  assert.deepEqual([c.state, c.label, c.dot, c.panel], ['not_started', 'Not Started', NOT_PASSED_DOT, '']);
  assert.match(c.html, /data-module-primary-action>Start Module</);
}

// Browser data alone never changes a state: engagement flags and a LabRuntime
// coach record with no database rows still read Not Started.
{
  const user = hdUser();
  run('LabRuntime').save('its-coach-its-01-v1', user, { consoleStarted: true, consoleCompleted: true });
  const c = card(user, 'its-01', HD, {
    openedModules: ['it-support:its-01'],
    completedLabs: [`it-support:its-01:${LAB_1}`, `it-support:its-01:${LAB_2}`],
  });
  assert.deepEqual([c.state, c.label], ['not_started', 'Not Started']);
  ctx.localStorage.clear();
}

// "New device": a module_progress row with empty browser storage is In Progress.
{
  const c = card(hdUser({ remoteModuleProgress: { 'its-01': 'in_progress' } }));
  assert.deepEqual([c.state, c.label, c.panel], ['in_progress', 'In Progress', '']);
  assert.match(c.html, /data-module-primary-action>Continue Module</);
}

// Any lab attempt for the module (here a Learn It knowledge check) is In Progress.
{
  const c = card(hdUser({ latestLabAttemptByKey: { 'its-01-knowledge-check': finished() } }));
  assert.equal(c.state, 'in_progress');
}

// One of two required labs submitted: In Progress with the count and per-lab
// lines, and no promise that approval alone unlocks the next module.
{
  const c = card(hdUser2({ remoteModuleProgress: { 'its-01': 'in_progress' }, latestLabAttemptByKey: { [LAB_1]: finished() } }));
  assert.deepEqual([c.state, c.label], ['in_progress', 'In Progress']);
  assert.match(c.panel, /1 of 2 required labs submitted/);
  assert.deepEqual(c.lines, [['waiting', `${TITLE_1}: waiting on your instructor.`], ['not_submitted', `${TITLE_2}: not submitted yet.`]]);
  assert.match(c.panel, /The next module unlocks once every required lab is submitted\./);
  assert.doesNotMatch(c.panel, /as soon as/);
}

// Every required lab submitted, none reviewed: Submitted for Faculty Review.
{
  const c = card(hdUser2({ latestLabAttemptByKey: { [LAB_1]: finished(), [LAB_2]: finished() } }));
  assert.deepEqual([c.state, c.label], ['awaiting_approval', 'Submitted for Faculty Review']);
  assert.match(c.panel, /2 of 2 required labs submitted/);
  assert.match(c.panel, /You can keep going while your instructor reviews\./);
}

// One approved, one waiting: still Submitted for Faculty Review; singular promise.
{
  const c = card(hdUser2({ latestLabAttemptByKey: { [LAB_1]: approved(), [LAB_2]: finished() } }));
  assert.equal(c.state, 'awaiting_approval');
  assert.deepEqual(c.lines, [['passed', `${TITLE_1} passed.`], ['waiting', `${TITLE_2}: waiting on your instructor.`]]);
  assert.match(c.panel, /You can keep going while your instructor reviews\./);
}

// A superseded latest attempt does not count as submitted.
{
  const c = card(hdUser2({ latestLabAttemptByKey: { [LAB_1]: finished(), [LAB_2]: finished({ supersededAt: '2026-10-03T00:00:00Z' }) } }));
  assert.equal(c.state, 'in_progress');
  assert.deepEqual(c.lines.map((l) => l[0]), ['waiting', 'not_submitted']);
}

// Returned for Revision beats Submitted for Faculty Review; the line links to
// the marked lab (notes beside each section) and counts the notes.
{
  const c = card(hdUser2({
    latestLabAttemptByKey: { [LAB_1]: finished(), [LAB_2]: finished({ reviewedAt: '2026-10-02T10:00:00Z', redoRequested: true }) },
    openLabRedoFeedbackByLabKey: { [LAB_2]: [{ item_label: 'Evidence', comment: 'Attach the Event Viewer entry.' }] },
  }));
  assert.deepEqual([c.state, c.label], ['needs_redo', 'Returned for Revision']);
  assert.deepEqual(c.lines, [['waiting', `${TITLE_1}: waiting on your instructor.`], ['returned', `${TITLE_2} returned for revision.`]]);
  assert.match(c.panel, new RegExp(`data-action="open-marked-lab" data-lab-key="${LAB_2}">See your marked lab`));
  assert.match(c.panel, /\(1 note from your instructor\)/);
  assert.doesNotMatch(c.panel, /Attach the Event Viewer entry/, 'the card does not repeat the notes');
  assert.match(c.panel, /1 of 2 required labs submitted/);
  assert.doesNotMatch(c.html, /Redo requested/);
}

// Passed: verified record complete, every lab approved.
{
  const c = card(hdUser2({ remoteVerifiedModuleProgress: { 'its-01': true }, latestLabAttemptByKey: { [LAB_1]: approved(), [LAB_2]: approved() } }));
  assert.deepEqual([c.state, c.label, c.dot], ['complete', 'Passed', PASSED_DOT]);
  // A passed module keeps a link to each marked lab.
  assert.deepEqual(c.lines.map((l) => l[0]), ['passed', 'passed']);
  assert.match(c.panel, new RegExp(`data-lab-key="${LAB_1}">See your marked lab`));
  assert.match(c.html, /data-module-primary-action>Review Module</);
  // A passed module says so, not that steps remain.
  assert.match(c.panel, /You passed this module\. Open it to review your work\./);
  assert.doesNotMatch(c.panel, /Every required lab is approved|finish its remaining steps/);
  // Module 2 (its-10, in course order) unlocks once Module 1 has passed;
  // its-02 is Module 4 and stays locked until Modules 2 and 3 are done.
  assert.equal(card(hdUser2({ remoteVerifiedModuleProgress: { 'its-01': true } }), 'its-10').state, 'not_started');
  assert.equal(card(hdUser2({ remoteVerifiedModuleProgress: { 'its-01': true } }), 'its-02').state, 'locked');
}

// Returned for Revision beats a verified complete record.
{
  const c = card(hdUser2({ remoteVerifiedModuleProgress: { 'its-01': true }, latestLabAttemptByKey: { [LAB_1]: approved(), [LAB_2]: finished({ reviewedAt: 'x', redoRequested: true }) } }));
  assert.equal(c.state, 'needs_redo');
}

// Every lab approved but the record is not complete yet: In Progress, no promise.
{
  const c = card(hdUser2({ latestLabAttemptByKey: { [LAB_1]: approved(), [LAB_2]: approved() } }));
  assert.equal(c.state, 'in_progress');
  assert.match(c.panel, /Every required lab is approved\. Open the module to finish its remaining steps\./);
  assert.doesNotMatch(c.panel, /You passed this module/);
}

// Locked beats everything, including a returned lab on the locked module.
{
  const lab = run('LABS').find((l) => l.module === 'its-02').key;
  const c = card(hdUser({ latestLabAttemptByKey: { [lab]: finished({ redoRequested: true }) } }), 'its-02');
  assert.deepEqual([c.state, c.label], ['locked', 'Locked']);
}

// The required list comes from course_module_labs, not the LABS catalogue...
{
  const c = card(hdUser({ requiredLabsByModuleKey: { ...REGISTRY, 'its-01': [LAB_2] }, latestLabAttemptByKey: { [LAB_2]: finished() } }));
  assert.equal(c.state, 'awaiting_approval');
  assert.match(c.panel, /1 of 1 required lab submitted/);
}
// ...and falls back to the catalogue's non-practice labs only when that read failed.
{
  assert.deepEqual([...run('moduleRequiredLabKeys')(HD, 'its-01', { requiredLabsByModuleKey: null })], [PROVE]);
  assert.deepEqual([...run('moduleRequiredLabKeys')(HD, 'its-02', { requiredLabsByModuleKey: null })], [...REGISTRY['its-02']]);
}

// Module 1 gates on its Prove It only. Its two Practice It labs (phase
// 'practice' in LABS; the practice tickets have no course_module_labs row, the
// guided lab's has gates_completion false) still save and count as activity,
// but never pass the module.
{
  assert.deepEqual([...REGISTRY['its-01']], [PROVE]);
  // In course order: the guided lab (Lab 1.8), then the practice tickets (Lab 1.9).
  assert.deepEqual([...run('modulePracticeLabKeys')(HD, 'its-01')], [LAB_2, LAB_1]);
  // Both Practice It labs in, no Prove It: Practice Submitted.
  assert.deepEqual([card(hdUser({ latestLabAttemptByKey: { [LAB_1]: finished(), [LAB_2]: finished() } })).state,
    card(hdUser({ latestLabAttemptByKey: { [LAB_1]: finished(), [LAB_2]: finished() } })).label], ['practice_submitted', 'Practice Submitted']);
  // One Practice It lab in: In Progress.
  assert.equal(card(hdUser({ latestLabAttemptByKey: { [LAB_1]: finished() } })).state, 'in_progress');
  // Both Practice It labs approved, no Prove It: not passed, Module 2 (its-10) locked.
  const practiceApproved = hdUser({ latestLabAttemptByKey: { [LAB_1]: approved(), [LAB_2]: approved() } });
  assert.notEqual(card(practiceApproved).state, 'complete');
  assert.equal(card(practiceApproved, 'its-10').state, 'locked');
  // Prove It submitted: waiting on the instructor, one required lab.
  const waiting = card(hdUser({ latestLabAttemptByKey: { [LAB_1]: approved(), [LAB_2]: approved(), [PROVE]: finished() } }));
  assert.equal(waiting.state, 'awaiting_approval');
  assert.match(waiting.panel, /1 of 1 required lab submitted/);
  assert.deepEqual(waiting.lines, [['waiting', `${PROVE_TITLE}: waiting on your instructor.`]]);
  // Prove It approved and verified: Passed, Module 2 (its-10) opens; Module 4 (its-02) does not.
  const passed = hdUser({ remoteVerifiedModuleProgress: { 'its-01': true }, latestLabAttemptByKey: { [PROVE]: approved() } });
  assert.equal(card(passed).state, 'complete');
  assert.equal(card(passed, 'its-10').state, 'not_started');
  assert.equal(card(passed, 'its-02').state, 'locked');
  // Modules 1 to 3 done: Module 4 (its-02) opens.
  const firstThree = hdUser({ remoteVerifiedModuleProgress: { 'its-01': true, 'its-10': true, 'its-11': true } });
  assert.equal(card(firstThree, 'its-02').state, 'not_started');
}

// The retired validation lab: out of the program's lab lists, but its past
// attempts still count as Module 1 activity and still look up by key.
{
  const labs = run('programLabs')(HD).map((l) => l.key);
  assert.ok(!labs.includes(RETIRED), 'a retired lab is not one of the program\'s labs');
  assert.ok(labs.includes(LAB_1), 'the practice tickets are');
  const record = run('LABS').find((l) => l.key === RETIRED);
  assert.deepEqual([record.title, record.module, record.retired, record.instructionalMinutes, record.parentAllocations.length], ['LMS & Environment Validation', 'its-01', true, 0, 0]);
  // Only an old validation lab attempt: still In Progress, not Not Started.
  assert.equal(card(hdUser({ latestLabAttemptByKey: { [RETIRED]: finished() } })).state, 'in_progress');
  // An old validation lab waiting (or returned) changes nothing: the two live
  // Practice It labs alone give Practice Submitted.
  assert.equal(card(hdUser({ latestLabAttemptByKey: { [RETIRED]: finished(), [LAB_1]: finished(), [LAB_2]: finished() } })).state, 'practice_submitted');
  assert.equal(card(hdUser({ latestLabAttemptByKey: { [RETIRED]: finished({ reviewedAt: 'x', redoRequested: true }), [LAB_1]: finished(), [LAB_2]: finished() } })).state, 'practice_submitted');
  // The old lab never stands in for the new one.
  assert.equal(card(hdUser({ latestLabAttemptByKey: { [RETIRED]: finished(), [LAB_2]: finished() } })).state, 'in_progress');
  // No other program has a retired lab: their lab lists are the whole catalogue.
  ['soc-analyst', 'ai-ml', 'electrical'].forEach((slug) => {
    const prog = program(slug);
    const keys = new Set(Object.keys(prog.modules || {}));
    assert.deepEqual([...run('programLabs')(prog).map((l) => l.key)], [...run('LABS').filter((l) => keys.has(l.module)).map((l) => l.key)], `${slug} lab list unchanged`);
  });
  assert.deepEqual([...run('LABS').filter((l) => l.retired === true).map((l) => l.key)], [RETIRED], 'only the old Help Desk validation lab is retired');
}

// The Passed text never claims module content was checked, even for soc-01
// (whose record does check content) when SOC opts in.
{
  const soc = { ...program('soc-analyst'), truthfulModuleStates: true };
  const user = makeUser('soc-analyst', 'SOCAN', { requiredLabsByModuleKey: { 'soc-01': ['lab-soc-escalation'] },
    remoteVerifiedModuleProgress: { 'soc-01': true }, latestLabAttemptByKey: { 'lab-soc-escalation': approved() } });
  const c = card(user, 'soc-01', soc);
  assert.deepEqual([c.state, c.label, c.dot], ['complete', 'Complete', PASSED_DOT]);
  assert.doesNotMatch(c.html, /module content/);
  // SOC's practice-lab submission no longer reads as awaiting review once opted in.
  const practiceOnly = makeUser('soc-analyst', 'SOCAN', { requiredLabsByModuleKey: { 'soc-01': ['lab-soc-escalation'] }, latestLabAttemptByKey: { 'lab-soc-environment': finished() } });
  assert.equal(card(practiceOnly, 'soc-01', soc).state, 'in_progress');
}

// SOC truthful card states (decision D3): the six unrequired labs are optional,
// so the registry-failure fallback equals the real required labs; an approval
// below the pass mark is not a pass; a multi-lab module counts per lab.
{
  const soc = program('soc-analyst');
  const UNREQUIRED = ['lab-soc-environment', 'lab-endpoint-independent', 'lab-threat-hunt', 'lab-independent-response', 'lab-evidence-collection', 'lab-soc-metrics'];
  UNREQUIRED.forEach((key) => assert.equal(run('LABS').find((l) => l.key === key).optional, true, `${key} is optional`));
  const REQUIRED = { 'soc-01': ['lab-soc-escalation'], 'soc-05': ['lab-endpoint-investigation'], 'soc-06': ['lab-threat-hunt-independent'],
    'soc-07': ['lab-email-triage', 'lab-network-investigation', 'lab-network-email-independent'], 'soc-08': ['lab-vuln-prioritization', 'lab-vuln-queue'],
    'soc-09': ['lab-active-incident'], 'soc-10': ['lab-attack-mapping'], 'soc-11': ['lab-exec-report'] };
  // course_module_labs failed to load: the fallback is the LABS catalogue and
  // must not demand an unrequired lab, so a submitted Prove It shows Submitted.
  Object.entries({ 'soc-01': 'lab-soc-escalation', 'soc-05': 'lab-endpoint-investigation', 'soc-06': 'lab-threat-hunt-independent',
    'soc-09': 'lab-active-incident', 'soc-10': 'lab-attack-mapping', 'soc-11': 'lab-exec-report' }).forEach(([mod, key]) => {
    assert.deepEqual([...run('moduleRequiredLabKeys')(soc, mod, makeUser('soc-analyst', 'SOCAN'))], [key], `${mod} fallback requires only its Prove It`);
    const c = run('moduleCardState')(soc, mod, makeUser('soc-analyst', 'SOCAN', { latestLabAttemptByKey: { [key]: finished() } }), true);
    assert.equal(c.state, 'awaiting_approval', `${mod} shows submitted when the registry read failed`);
  });
  ['soc-07', 'soc-08'].forEach((mod) => assert.deepEqual([...run('moduleRequiredLabKeys')(soc, mod, makeUser('soc-analyst', 'SOCAN'))].sort(), [...REQUIRED[mod]].sort(), `${mod} fallback keeps its required labs`));
  // An attempt on an unrequired lab never reads as awaiting approval.
  UNREQUIRED.forEach((key) => {
    const mod = run('LABS').find((l) => l.key === key).module;
    const user = makeUser('soc-analyst', 'SOCAN', { requiredLabsByModuleKey: REQUIRED, latestLabAttemptByKey: { [key]: finished() } });
    assert.equal(run('moduleCardState')(soc, mod, user, true).state, 'in_progress', `${key} attempt is only activity`);
  });
  // Approved below the pass mark reads not passed, and legacy rows cannot show "passed".
  const below = makeUser('soc-analyst', 'SOCAN', { requiredLabsByModuleKey: REQUIRED, latestLabAttemptByKey: { 'lab-soc-escalation': approved({ belowPass: true }) } });
  const b = card(below, 'soc-01', soc);
  assert.equal(b.state, 'needs_redo');
  assert.deepEqual(b.lines.map((l) => l[0]), ['returned']);
  assert.equal(b.dot, NOT_PASSED_DOT);
  const atPass = makeUser('soc-analyst', 'SOCAN', { requiredLabsByModuleKey: REQUIRED, latestLabAttemptByKey: { 'lab-soc-escalation': approved({ belowPass: false }) } });
  assert.deepEqual(card(atPass, 'soc-01', soc).lines.map((l) => l[0]), ['passed']);
  // Help Desk's card keeps its own behaviour: belowPass does not change it.
  const hdBelow = hdUser({ latestLabAttemptByKey: { [PROVE]: approved({ belowPass: true }) } });
  assert.equal(run('moduleCardState')(HD, 'its-01', hdBelow, true).labs.find((l) => l.key === PROVE).status, 'passed', 'Help Desk card status unchanged by belowPass');
  // M07: one Prove It submitted of three reads per lab, not "all submitted".
  const m07 = makeUser('soc-analyst', 'SOCAN', { requiredLabsByModuleKey: REQUIRED, latestLabAttemptByKey: { 'lab-email-triage': finished() } });
  const c7 = run('moduleCardState')(soc, 'soc-07', m07, true);
  assert.notEqual(c7.state, 'awaiting_approval');
  assert.deepEqual(c7.labs.map((l) => l.status), ['waiting', 'not_submitted', 'not_submitted']);
}

// Lab Attempts: Module 1's Practice It labs and its Prove It are separate
// items under Module 1, so a Prove It never hides a Practice It attempt.
{
  const meta = (labKey, track = 'HDESK') => run('adminGradingLabMeta')({ lab_key: labKey, track_code: track });
  assert.deepEqual([meta(LAB_1).itemName, meta(LAB_2).itemName, meta(PROVE).itemName],
    ['Module 1 · PRACTICE IT', 'Module 1 · PRACTICE IT', 'Module 1 · PROVE IT']);
  assert.equal(meta(PROVE).labTitle, PROVE_TITLE);
  // Every other Help Desk lab, and SOC, keep their labels.
  // Module 10's Lab 10.6 too, since its Prove It moved the gate.
  assert.equal(meta('lab-its-08-unfamiliar-problems').kind, 'PRACTICE IT');
  assert.equal(meta('lab-its-08-prove-it').kind, 'PROVE IT');
  // Module 11's Lab 11.15 is Practice It since its Prove It moved the gate.
  assert.equal(meta('lab-its-09-security-incidents').kind, 'PRACTICE IT');
  assert.equal(meta('lab-its-09-prove-it').kind, 'PROVE IT');
  // Module 4's older labs, Module 5's Lab 5.14 and Module 6's Lab 6.13 are
  // Practice It since their Prove Its moved the gate.
  assert.equal(meta('lab-its-02-vm-build').kind, 'PRACTICE IT');
  assert.equal(meta('lab-its-03-blank-desktop').kind, 'PRACTICE IT');
  assert.equal(meta('lab-its-03-prove-it').kind, 'PROVE IT');
  assert.equal(meta('lab-its-07-app-cert').kind, 'PRACTICE IT');
  assert.equal(meta('lab-its-07-prove-it').kind, 'PROVE IT');
  // Module 7's Lab 7.17 too, since its Prove It moved the gate.
  assert.equal(meta('lab-its-05-server-ad').kind, 'PRACTICE IT');
  assert.equal(meta('lab-its-05-prove-it').kind, 'PROVE IT');
  // Module 8's Lab 8.7 too, since its Prove It moved the gate.
  assert.equal(meta('lab-its-06-identity-access').kind, 'PRACTICE IT');
  assert.equal(meta('lab-its-06-prove-it').kind, 'PROVE IT');
  // Module 9's Lab 9.8 too, since its Prove It moved the gate.
  assert.equal(meta('lab-its-04-connectivity').kind, 'PRACTICE IT');
  assert.equal(meta('lab-its-04-prove-it').kind, 'PROVE IT');
  assert.equal(meta('lab-its-12-capstone').kind, 'PROVE IT');
  assert.equal(meta('lab-soc-environment', 'SOCAN').kind, 'PRACTICE IT');
  assert.equal(meta('lab-soc-escalation', 'SOCAN').kind, 'PROVE IT');
}

/* ---------------------------------- 3. database reads and the "opened" write */

const flush = () => new Promise((resolve) => setImmediate(resolve));

(async () => {
  // fetchUserDetails loads course_module_labs and superseded_at.
  ctx.supabaseResponder = (call) => {
    if (call.table === 'course_module_labs') {
      // Only the rows that gate completion; Practice It rows are left out.
      assert.equal(call.filters.gates_completion, true, 'required labs read filters on gates_completion');
      return { data: [{ module_key: 'its-01', lab_key: PROVE }], error: null };
    }
    if (call.table === 'lab_attempts') return { data: [
      { id: 'a2', lab_key: LAB_1, completed_at: '2026-10-02T00:00:00Z', reviewed_at: null, redo_requested: false, superseded_at: null },
      { id: 'a1', lab_key: LAB_1, completed_at: '2026-10-01T00:00:00Z', reviewed_at: null, redo_requested: false, superseded_at: '2026-10-02T00:00:00Z' },
    ], error: null };
    return { data: [], error: null };
  };
  let details = await run('fetchUserDetails')('u1', 'HDESK');
  assert.deepEqual(JSON.parse(JSON.stringify(details.requiredLabsByModuleKey)), { 'its-01': [PROVE] });
  assert.equal(details.latestLabAttemptByKey[LAB_1].supersededAt, null, 'latest attempt per lab is kept');
  ctx.supabaseResponder = (call) => (call.table === 'course_module_labs' ? { data: null, error: { message: 'boom' } } : { data: [], error: null });
  const errors = [];
  const originalError = console.error;
  console.error = (...args) => errors.push(args.join(' '));
  try { details = await run('fetchUserDetails')('u1', 'HDESK'); } finally { console.error = originalError; }
  assert.equal(details.requiredLabsByModuleKey, null, 'a failed registry read falls back to the catalogue');
  assert.ok(errors.some((e) => e.includes('course_module_labs fetch failed')));

  // The "opened" write fires whenever the database has no row, even though
  // this browser already remembers opening the module.
  const opened = async (remoteModuleProgress, rowState) => {
    const user = hdUser({ remoteModuleProgress });
    ctx.localStorage.clear();
    ctx.localStorage.setItem(run('moduleEngagementKey')(user), JSON.stringify({ openedModules: ['it-support:its-01'], completedLabs: [] }));
    ctx.supabaseCalls.length = 0;
    ctx.supabaseResponder = (call) => {
      if (call.table !== 'module_progress') return { data: null, error: null };
      if (call.op === 'select') return { data: rowState ? { state: rowState } : null, error: null };
      // The conditional update matches only while the row still says not_started.
      if (call.op === 'update') return { data: call.filters.state === rowState ? [{ state: 'in_progress' }] : [], error: null };
      return { data: null, error: null };
    };
    run('markModuleContentOpened')(user, 'it-support', 'its-01');
    for (let i = 0; i < 5; i += 1) await flush();
    ctx.localStorage.clear();
    // Copy out of the vm realm so deepEqual compares plain values.
    return { user, calls: JSON.parse(JSON.stringify(ctx.supabaseCalls.filter((c) => c.table === 'module_progress'))) };
  };
  let result = await opened({}, null);
  assert.deepEqual(result.calls.map((c) => c.op), ['select', 'upsert']);
  assert.equal(result.calls[0].filters.track_code, 'HDESK', 'the read is scoped to the track');
  assert.equal(result.calls[1].payload.state, 'in_progress');
  assert.equal(result.calls[1].options.ignoreDuplicates, true, 'no row yet: insert only, never overwrite a racing tab');
  assert.equal(result.user.remoteModuleProgress['its-01'], 'in_progress', 'session copy updated after the write');
  result = await opened({}, 'complete');
  assert.deepEqual(result.calls.map((c) => c.op), ['select'], 'a complete row is never regressed');
  result = await opened({}, 'in_progress');
  assert.deepEqual(result.calls.map((c) => c.op), ['select'], 'an in_progress row keeps its started_at');
  // A not_started row (e.g. from an admin override) is promoted with an update
  // that only matches while it still says not_started.
  result = await opened({}, 'not_started');
  assert.deepEqual(result.calls.map((c) => c.op), ['select', 'update']);
  assert.equal(result.calls[1].filters.state, 'not_started', 'the update only matches a row still not_started');
  assert.equal(result.calls[1].payload.state, 'in_progress');
  assert.ok(result.calls[1].payload.started_at);
  assert.equal(result.user.remoteModuleProgress['its-01'], 'in_progress', 'session copy updated after the update');
  // Two tabs both read the row while it says not_started. The first tab's
  // update moves it on; the second tab's update then matches no row, so the
  // first tab's started_at is kept.
  {
    let row = { state: 'not_started', started_at: null };
    ctx.supabaseResponder = (call) => {
      if (call.table !== 'module_progress') return { data: null, error: null };
      if (call.op === 'select') return { data: { state: 'not_started' }, error: null }; // both tabs' reads
      if (call.op === 'update') {
        if (call.filters.state !== row.state) return { data: [], error: null };
        row = { state: call.payload.state, started_at: call.payload.started_at };
        return { data: [{ state: row.state }], error: null };
      }
      return { data: null, error: null };
    };
    // Each tab is its own page with its own session copy and in-flight set,
    // so run the write path once per tab.
    const firstSaved = await run('markModuleInProgressRemote')(hdUser({ remoteModuleProgress: {} }), 'its-01');
    const firstStartedAt = row.started_at;
    const secondSaved = await run('markModuleInProgressRemote')(hdUser({ remoteModuleProgress: {} }), 'its-01');
    assert.equal(firstSaved, true);
    assert.equal(secondSaved, false, 'the second tab\'s update matches no row');
    assert.equal(row.state, 'in_progress');
    assert.equal(row.started_at, firstStartedAt, 'the first tab\'s started_at is kept');
  }
  result = await opened({ 'its-01': 'in_progress' }, null);
  assert.deepEqual(result.calls, [], 'no round trip when this session already has the row');

  // Non-opted-in programs: opening a module, including the new database write
  // and its in-session copy, renders exactly master's "opened" card.
  {
    const expected = JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8'));
    for (const [slug, track, key] of [['ai-ml', 'AIENG', 'aim-01']]) {
      const user = makeUser(slug, track);
      ctx.localStorage.clear();
      ctx.supabaseResponder = () => ({ data: null, error: null });
      run('markModuleContentOpened')(user, slug, key);
      for (let i = 0; i < 5; i += 1) await flush();
      assert.equal(user.remoteModuleProgress[key], 'in_progress', 'the write landed');
      assert.equal(run('moduleCard')(program(slug), key, user), expected[`${slug}/openedInThisBrowser/${key}`], `${slug} card after open matches master`);
      ctx.localStorage.clear();
    }
  }

  // A saved Help Desk submit updates the card's copy without a reload; SOC's
  // copy is updated too now that SOC opts in (decision D3).
  ctx.supabaseResponder = () => ({ data: null, error: null });
  const hd = hdUser();
  assert.equal(await run('recordLabAttempt')(hd, LAB_1, { state: 'complete' }), true);
  assert.equal(card(hd).state, 'in_progress');
  assert.ok(hd.latestLabAttemptByKey[LAB_1].completedAt);
  const socUser = makeUser('soc-analyst', 'SOCAN');
  await run('recordLabAttempt')(socUser, 'lab-soc-escalation', { state: 'complete' });
  assert.deepEqual(Object.keys(socUser.latestLabAttemptByKey), ['lab-soc-escalation'], 'SOC is opted in: a saved submit updates the card copy');

  // Curriculum legend: opted-in programs (Help Desk) describe a passed
  // module; others keep the old text.
  const OLD_LEGEND = 'Green means the content was opened and every module lab was completed';
  const NEW_LEGEND = 'Green means you passed this module: your instructor approved your Prove It.';
  const helpDeskPage = run('viewProgram')({ ...hdUser(), name: 'Test Student' }, 'it-support');
  assert.ok(helpDeskPage.includes(NEW_LEGEND));
  assert.ok(!helpDeskPage.includes(OLD_LEGEND));
  assert.ok(helpDeskPage.includes('Learn to Support. Troubleshoot. Resolve.'), 'Help Desk hero tagline');
  assert.ok(helpDeskPage.includes('Mission Next: IT Help Desk &amp; Career Accelerator'), 'full catalog name in the hero');

  // Help Desk cards show their Module Home's own title, description and
  // numbers (2026-12-20): Learn It steps, Practice It + Prove It labs, hours.
  const hdCard = (key) => run('moduleCard')(HD, key, hdUser());
  Object.keys(HD.modules).forEach((key) => {
    assert.ok(run('helpDeskHomeFacts')(HD, key), `${key} card reads its Module Home`);
    assert.ok(!hdCard(key).includes('hands-on'), `${key} card says Hours, not Hours hands-on`);
  });
  // Module 1: Start Here, five lessons and two checks, and the flashcard deck
  // (2026-12-27). A module with no deck shows none.
  const m1 = hdCard('its-01');
  assert.match(m1, /8 Lessons &amp; Checks<\/span>/);
  assert.match(m1, /3 Labs<\/span>/);
  assert.match(m1, /1 Flashcard Deck<\/span>/);
  // Module 3: five lessons and two checks, and its deck (2026-12-28).
  const m3 = hdCard('its-11');
  assert.match(m3, /7 Lessons &amp; Checks<\/span>/);
  assert.match(m3, /3 Labs<\/span>/);
  assert.match(m3, /1 Flashcard Deck<\/span>/);
  assert.match(m3, /3 Hours 30 Minutes<\/span>/);
  // Module 6: nine lessons and three checks, and its deck (added 2026-12-29).
  const m6 = hdCard('its-07');
  assert.match(m6, /12 Lessons &amp; Checks<\/span>/);
  assert.match(m6, /3 Labs<\/span>/);
  assert.match(m6, /1 Flashcard Deck<\/span>/);
  assert.match(m6, /2 Hours<\/span>/);
  // Module 7 (key its-05): twelve lessons and four checks, and its deck (2026-12-30).
  const m7 = hdCard('its-05');
  assert.match(m7, /16 Lessons &amp; Checks<\/span>/);
  assert.match(m7, /3 Labs<\/span>/);
  assert.match(m7, /1 Flashcard Deck<\/span>/);
  assert.match(m7, /12 Hours<\/span>/);
  // Module 11 (key its-09): ten lessons and four checks, and its deck (added 2026-12-30).
  const m11 = hdCard('its-09');
  assert.match(m11, /14 Lessons &amp; Checks<\/span>/);
  assert.match(m11, /3 Labs<\/span>/);
  assert.match(m11, /1 Flashcard Deck<\/span>/);
  assert.match(m11, /2 Hours<\/span>/);
  const m4 = hdCard('its-02');
  // Module 4: twelve lessons and five checks, and its deck (added 2026-12-28).
  assert.match(m4, /1 Flashcard Deck<\/span>/);
  assert.match(m4, /17 Lessons &amp; Checks<\/span>/);
  assert.match(m4, /5 Labs<\/span>/);
  assert.match(m4, /11 Hours<\/span>/);
  assert.match(m4, />Building Your Lab Environment and Supporting Hardware, Devices, and Peripherals<\/h3>/, "the card title matches the Module Home title, serial comma included");
  const m2 = hdCard('its-10');
  assert.match(m2, />Ticketing, Service Management, and SLAs<\/h3>/);
  assert.match(m2, /3 Hours 30 Minutes<\/span>/);
  assert.ok(m2.includes(run('HdeskLearn.text(ITS10_OBJECTIVE)')), 'Module 2 card shows the Module Home description');
  const m12 = hdCard('its-12');
  assert.match(m12, /3 Lessons &amp; Checks<\/span>/);
  assert.match(m12, /1 Lab<\/span>/);
  assert.match(m12, /4 Hours<\/span>/);
  assert.ok(m12.includes(run('its12Text(ITS12_OBJECTIVE)')), 'Module 12 card shows the Module 12 page description');
  for (const [slug, trackCode] of [['ai-ml', 'AIENG'], ['electrical', 'ELECT']]) {
    const page = run('viewProgram')(makeUser(slug, trackCode, { name: 'Test Student' }), slug);
    assert.ok(page.includes(OLD_LEGEND), `${slug} keeps the old legend`);
    assert.ok(!page.includes(NEW_LEGEND), `${slug} does not show the new legend`);
  }

  // Security+ note (2026-12-20): the SOC curriculum page only.
  const SECURITY_NOTE = 'Secondary CompTIA Security+ Alignment';
  const socPage = run('viewProgram')(makeUser('soc-analyst', 'SOCAN', { name: 'Test Student' }), 'soc-analyst');
  assert.ok(socPage.includes(NEW_LEGEND), 'SOC shows the reviewed module legend');
  assert.ok(!socPage.includes(OLD_LEGEND), 'SOC no longer uses the activity legend');
  assert.ok(socPage.includes(SECURITY_NOTE), 'SOC page keeps the Security+ note');
  assert.ok(socPage.includes('CompTIA Security+ certification is not required for program completion.'));
  // portal/m360-entry.js deletes #sec-career-readiness on every program page, so the note must sit before it.
  assert.ok(socPage.indexOf(SECURITY_NOTE) < socPage.indexOf('id="sec-career-readiness"'), 'the note is outside the career readiness section');
  assert.ok(!helpDeskPage.includes(SECURITY_NOTE), 'Help Desk page has no Security+ note');
  assert.ok(!helpDeskPage.includes('Security+'), 'Help Desk page never names Security+');

  // Lab status panel (2026-12-20): no capstone wording on any Help Desk card
  // from Modules 1 to 11, in any state the panel shows.
  Object.entries(HD.modules).filter(([, m]) => !m.isCapstone).forEach(([key]) => {
    ['needs_redo', 'awaiting_approval', 'in_progress', 'complete'].forEach((state) => {
      const lab = (status) => ({ key: 'x', title: 'Prove It', status, feedback: [], criticalError: false });
      const panelHtml = run('truthfulLabStatusPanel')({ state, required: 1, submitted: 1, waiting: state === 'awaiting_approval' ? 1 : 0, labs: [lab(state === 'complete' ? 'passed' : state === 'needs_redo' ? 'returned' : 'waiting')] }, { capstone: false });
      assert.ok(panelHtml.includes('data-module-lab-status'), `${key} ${state}: panel shows`);
      assert.doesNotMatch(panelHtml, /capstone/i, `${key} ${state}: panel has no capstone sentence`);
    });
    assert.doesNotMatch(hdCard(key), /capstone/i, `${key} card has no capstone wording`);
  });

  // Live Lesson line: only an https:// URL becomes a link; anything else is the muted
  // line, which must not show a pointer (the card's click handler skips it).
  const liveLine = run('liveLessonLine');
  assert.match(liveLine('https://example.com/live'), /<a data-live-lesson href="https:\/\/example\.com\/live"/);
  ['', 'https://', 'example.com/live', 'http://example.com/live', 'javascript:alert(1)'].forEach((url) => {
    const html = liveLine(url);
    assert.doesNotMatch(html, /<a /, `"${url}" is not a link`);
    assert.match(html, /Link coming soon/);
    assert.match(html, /cursor-default/, 'the muted line shows no pointer');
  });

  console.log('module-card-state: ok');
})().catch((error) => { console.error(error); process.exit(1); });
