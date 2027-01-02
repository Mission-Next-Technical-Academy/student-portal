// Help Desk capstone (Module 12, key its-12): what the course page does and
// does not do with an attempt, and how the instructor sheet shows an attempt
// saved by the earlier capstone page.
//
//   - The browser never scores the capstone: the page has no scorer, no ticket
//     list, no worksheet, and never calls recordCapstoneSubmission or
//     markModuleLabComplete (CLAUDE.md: never trust a score computed in the
//     browser). Its portfolio artifact holds the student's words, no score.
//   - The card launches the shift once the readings and the check are done, and
//     the page keeps the simulator's Submit (itsProveReceiveMessage). The
//     shared cleaner keeps a capstone package's tickets, order, KB article and
//     after-action review, drops a score the browser sends, and refuses a
//     package without them. The instructor's panel shows all of it.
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

// Module 12's Home, or with screen 'prove' its capstone screen.
function open(user, screen = null) {
  ctx.supabaseCalls.length = 0;
  ctx.localStorage.clear();
  ctx.supabaseResponder = () => ({ data: null, error: null });
  ctx.location.hash = '#/program/it-support/module/12';
  const M = run('its12Learn');
  Object.assign(M, { loadedFor: null, player: null, screen: null });
  const page = run(`MODULE_LABS['it-support/12']`);
  const home = page.view(user, HD);
  if (!screen) return home;
  M.screen = screen;
  return page.view(user, HD);
}
const noGrade = (page, label) => {
  assert.doesNotMatch(page, /\d+\/100|Capstone passed|Provisional|Triage & prioritization/, `${label}: no score, pass mark or breakdown`);
};

function testNoBrowserScorer() {
  ['its12Score', 'ITS12_TICKETS', 'ITS12_RUBRIC', 'itswTicketQueue', 'recordCapstoneSubmission', 'markModuleLabComplete'].forEach((name) => {
    assert.ok(!PAGE.includes(name), `the page never mentions ${name}`);
  });
  assert.equal(run(`typeof its12Score`), 'undefined', 'no browser scorer is defined');
  assert.equal(run(`typeof ITS12_TICKETS`), 'undefined', 'the page holds no tickets');
  // The portfolio artifact keeps the student's own words and choices, never a score.
  const content = run(`its12PortfolioContent(${JSON.stringify(capstonePackage())})`);
  assert.deepEqual(Object.keys(content).sort(), ['afterAction', 'kb', 'order', 'submittedFrom', 'tickets']);
  assert.doesNotMatch(JSON.stringify(content), /score|recommend|critical/i, 'the artifact holds no score');
  assert.equal(content.kb.title, 'Test title');
  assert.equal(content.tickets['XT-1001'].resolutionNote, 'Test note one.');
}

function testCardLaunchesTheShift() {
  const locked = open(hdUser(), 'prove');
  assert.doesNotMatch(locked, /data-hdl-prove-launch/, 'locked until the lessons and the checks are done');
  assert.match(locked, /Finish Lesson 12\.1, Lesson 12\.2, Lesson 12\.3, Check 12\.4, Check 12\.5, and Check 12\.6 to unlock your capstone\./);
  const done = '2026-12-31T10:00:00Z';
  const card = open({ ...hdUser(), remoteCaseState: { 'its-12': {
    'its-12-readings-v1': { readings: { 'its-12-reading-1': done, 'its-12-reading-2': done, 'its-12-reading-3': done } },
    'its12-page-v1': { core1CheckCompleted: true, core2CheckCompleted: true, jobCheckCompleted: true },
  } } }, 'prove');
  assert.match(card, /data-hdl-prove-launch[^>]*\?prove=its-12|\?prove=its-12[^>]*data-hdl-prove-launch/, 'an opened capstone launches the shift');
  assert.match(card, /Start the Capstone/);
  noGrade(card, 'open card');
}

// A synthetic package of the capstone shape: made-up tickets, no key content.
function capstonePackage(changes = {}) {
  const ticket = (number, position, note) => ({
    number, position, arrived: position === 0, fields: { ticketClass: 'Incident', category: 'Test category', impact: '2', urgency: '2', priority: 'P9', group: 'Service Desk (Tier 1)', ci: '' },
    diagnosis: 'Test diagnosis', steps: ['p1'], stepTexts: ['Test step'], decision: 'Resolve', resolutionNote: note, userReply: 'Test reply.', keyFinding: 'Test finding.',
    workNotes: [], comments: [{ author: 'Riley Morgan', time: '09:30', text: 'Test update.' }], assignedTo: 'Riley Morgan', ticketState: 'Resolved', resolutionCode: 'Fixed', parent: '',
    commands: [{ command: 'Get-Date', computer: 'NS-LT-0001', at: '2026-11-30T09:10:00.000Z' }],
    events: [{ type: 'evidence_opened', source: 'test-screen', label: 'Test screen', ticket: 'XT-1001', at: '2026-11-30T09:09:00.000Z' }, { type: 'printer_queue', action: 'resume', printer: 'TEST-PRN', ticket: 'XT-1001' }, { type: 'not_a_real_type', value: 'x' }],
  });
  const tickets = {};
  for (let i = 1; i <= 7; i += 1) tickets[`XT-100${i}`] = ticket(`INC000100${i}`, i, i === 1 ? 'Test note one.' : `Test note ${i}.`);
  return {
    version: 1, kind: 'hdesk-prove', shape: 'capstone', moduleKey: 'its-12', labKey: LAB, rubricVersion: 'it-support-capstone-v4',
    startedAt: '2026-11-30T09:05:00.000Z', rankedAt: '2026-11-30T09:06:00.000Z', elapsedSeconds: 600, shiftClock: '2026-11-30T09:15:00.000Z', advancedMinutes: 0,
    order: Object.keys(tickets), arrivals: [], tickets,
    kb: { source: 'INC0001001', title: 'Test title', symptom: 'Test symptom', cause: 'Test cause', resolution: '1. a 2. b', verification: 'Test check', audience: 'Service Desk (Tier 1)', related: 'XT-1001' },
    afterAction: { best: 'Test best', differently: 'Test different', lostTime: 'Test time', practise: 'Test practise' },
    events: [], state: { printers: { 'TEST-PRN': { status: 'Ready', jobs: 0 } } }, passwordTyped: false, passwordWritten: false, freshFor: '',
    score: 100, recommendedScore: 100,
    ...changes,
  };
}

function testCapstonePackageIsCleanedAndKept() {
  const clean = (input) => run(`itsCleanProveWork(${JSON.stringify(input)}, 'its-12', 'lab-its-12-capstone')`);
  const ok = clean(capstonePackage());
  assert.ok(ok.work, `a capstone package is accepted: ${ok.reason}`);
  const work = ok.work;
  assert.equal(work.shape, 'capstone');
  assert.equal(work.rubricVersion, 'it-support-capstone-v4');
  assert.equal(Object.keys(work.tickets).length, 7);
  assert.deepEqual([...work.order], Object.keys(capstonePackage().tickets));
  assert.equal(work.kb.title, 'Test title');
  assert.equal(work.afterAction.practise, 'Test practise');
  assert.ok(!('score' in work) && !('recommendedScore' in work), 'a score the browser sends is never kept');
  const first = work.tickets['XT-1001'];
  assert.equal(first.fields.priority, 'P3', 'the page works out the priority itself (impact 2 x urgency 2), not the browser');
  assert.equal(first.resolutionNote, 'Test note one.');
  assert.equal(first.commands.length, 1);
  assert.deepEqual([...first.events.map((e) => e.type)], ['evidence_opened', 'printer_queue'], 'only known event types are kept');
  assert.equal(first.events[1].printer, 'TEST-PRN', 'an action keeps its own short values');
  assert.equal(first.events[0].ticket, 'XT-1001', 'and the ticket it was recorded on');
  assert.equal(work.state.printers['TEST-PRN'].status, 'Ready');
  // Refused: no KB article, a missing after-action answer, an order naming another ticket, a one-ticket package, a one-ticket shape.
  assert.equal(clean(capstonePackage({ kb: { ...capstonePackage().kb, symptom: '' } })).reason, 'invalid');
  assert.equal(clean(capstonePackage({ afterAction: { ...capstonePackage().afterAction, best: ' ' } })).reason, 'invalid');
  assert.equal(clean(capstonePackage({ order: ['XT-99'] })).reason, 'invalid');
  assert.equal(clean(capstonePackage({ shape: undefined })).reason, 'invalid', 'a one-ticket package is not a capstone');
  assert.equal(clean(capstonePackage({ rubricVersion: 'it-support-capstone-v3' })).reason, 'invalid', 'the rubric version must be the current one');
  assert.equal(clean(capstonePackage({ kb: { ...capstonePackage().kb, resolution: 'x'.repeat(1501) } })).reason, 'too-large', 'writing that does not fit is refused, never cut');
  const longComment = capstonePackage();
  longComment.tickets['XT-1001'].comments = [{ author: 'Riley Morgan', time: '09:30', text: 'x'.repeat(2001) }];
  assert.equal(clean(longComment).reason, 'too-large', 'a comment that does not fit is refused, never cut');
  // A very long action log is trimmed, oldest first, and says so.
  const heavy = capstonePackage();
  heavy.tickets['XT-1001'].events = Array.from({ length: 250 }, (_, i) => ({ type: 'action_taken', label: 'x'.repeat(120), value: 'y'.repeat(300), source: 'z'.repeat(80), at: `t${i}`, ticket: 'XT-1001' }));
  Object.keys(heavy.tickets).forEach((id) => { heavy.tickets[id].events = heavy.tickets['XT-1001'].events; });
  const trimmed = clean(heavy);
  assert.ok(trimmed.work && trimmed.work.logTrimmed === true, 'a very long action log is trimmed and flagged');
  assert.equal(trimmed.work.tickets['XT-1001'].resolutionNote, 'Test note one.', 'the writing is never trimmed');
}

// A long shift: the remote session's records and the screens opened are never
// dropped by the event window, the window sets the trimmed flag, and the byte
// trim takes the oldest event across all tickets, harmless ones first.
function testLongShiftKeepsWhatMatters() {
  const clean = (input) => run(`itsCleanProveWork(${JSON.stringify(input)}, 'its-12', 'lab-its-12-capstone')`);
  const pkg = capstonePackage();
  const first = pkg.tickets['XT-1001'];
  const remote = [
    { type: 'remote_say', text: 'Test say line', time: '09:11', ticket: 'XT-1001', at: '2026-11-30T09:01:00.000Z' },
    { type: 'remote_ask', id: 'ask1', label: 'Test prompt', answer: 'Test answer', time: '09:12', ticket: 'XT-1001', at: '2026-11-30T09:02:00.000Z' },
    { type: 'remote_session', tool: 'quick-assist', mode: 'attended', control: 'view', computer: 'NS-LT-0001', start: '09:13', allowedBy: 'Test User', ticket: 'XT-1001', at: '2026-11-30T09:03:00.000Z' },
    { type: 'evidence_opened', source: 'early-screen', label: 'Early screen', ticket: 'XT-1001', at: '2026-11-30T09:00:00.000Z' },
  ];
  const noise = Array.from({ length: 450 }, (_, i) => ({ type: 'kb_search', value: `q${i}`, ticket: 'XT-1001', at: `2026-11-30T10:${String(i % 60).padStart(2, '0')}:00.000Z` }));
  first.events = remote.concat(noise);
  const result = clean(pkg);
  assert.ok(result.work, `a long shift still submits: ${result.reason}`);
  const kept = result.work.tickets['XT-1001'].events;
  ['remote_say', 'remote_ask', 'remote_session', 'evidence_opened'].forEach((type) => assert.ok(kept.some((e) => e.type === type), `${type} survives the window`));
  assert.equal(kept.filter((e) => e.type === 'kb_search').length, 400, 'the other events are windowed to the newest 400');
  assert.equal(result.work.logTrimmed, true, 'dropping events sets the flag');
  assert.equal(clean(capstonePackage()).work.logTrimmed, false, 'a short shift is not flagged');
  // The byte trim: oldest first across tickets, and an action that changes something goes last.
  const heavy = capstonePackage();
  const big = (type, at, id) => ({ type, label: 'x'.repeat(120), value: 'y'.repeat(300), source: 'z'.repeat(80), at, ticket: id });
  heavy.tickets['XT-1001'].events = [big('action_taken', '2026-11-30T08:00:00.000Z', 'XT-1001')].concat(Array.from({ length: 300 }, (_, i) => big('kb_search', `2026-11-30T09:${String(i % 60).padStart(2, '0')}:${String(i % 50).padStart(2, '0')}.000Z`, 'XT-1001')));
  Object.keys(heavy.tickets).filter((id) => id !== 'XT-1001').forEach((id) => { heavy.tickets[id].events = Array.from({ length: 300 }, (_, i) => big('kb_search', `2026-11-30T09:${String(i % 60).padStart(2, '0')}:00.000Z`, id)); });
  const trimmed = clean(heavy);
  assert.ok(trimmed.work && trimmed.work.logTrimmed === true, 'the byte trim flags the record');
  assert.ok(trimmed.work.tickets['XT-1001'].events.some((e) => e.type === 'action_taken'), 'the oldest event of a changing kind stays while harmless ones can go');
  Object.keys(heavy.tickets).filter((id) => id !== 'XT-1001').forEach((id) => assert.ok(trimmed.work.tickets[id].events.length > 0, 'the trim does not empty one ticket before touching the next'));
  // Other Prove Its keep their own window (the newest 400 of all, then the type filter).
  const one = run(`itsProveCleanEvents(${JSON.stringify(Array.from({ length: 450 }, (_, i) => ({ type: 'kb_search', value: `q${i}` })))})`);
  assert.equal(one.length, 400);
  assert.equal(one[0].value, 'q50');
}

function testCapstoneReviewPanelShowsRemoteRecordsAndTrimmedLine() {
  const pkg = capstonePackage();
  pkg.tickets['XT-1001'].events = [
    { type: 'remote_ask', id: 'ask1', label: 'Test prompt', answer: 'Test answer', time: '09:12' },
    { type: 'remote_session', tool: 'quick-assist', mode: 'attended', control: 'view', computer: 'NS-LT-0001', start: '09:13', allowedBy: 'Test User' },
    { type: 'remote_session_end', computer: 'NS-LT-0001', end: '09:20', log: 'Test session log line' },
  ];
  const panel = (changes) => run(`itsProveReviewPanel({ id: 'a1', lab_key: ${JSON.stringify(LAB)}, result: ${JSON.stringify({ ...pkg, ...changes })} })`);
  const html = panel({ logTrimmed: false });
  ['Asked: Test prompt', 'Test answer', 'Quick Assist', 'allowed by Test User', 'Test session log line'].forEach((word) => assert.ok(html.includes(word), `the sheet shows ${word}`));
  assert.doesNotMatch(html, /data-its-capstone-trimmed/, 'no trimmed line on a whole record');
  assert.match(panel({ logTrimmed: true }), /Some early actions were trimmed from this record\. Check for critical errors by hand before you decide\./);
}

function testCapstoneReviewPanelShowsEverything() {
  const pkg = capstonePackage();
  pkg.tickets['XT-1001'].workNotes = ['Test earlier note.'];
  const html = run(`itsProveReviewPanel({ id: 'a1', lab_key: ${JSON.stringify(LAB)}, result: ${JSON.stringify({ ...pkg, logTrimmed: false })} })`);
  assert.doesNotMatch(html, /<details[^>]*data-its-capstone-ticket/, 'no ticket has to be expanded to read the writing');
  ['Test earlier note.', 'Test title','Test symptom', 'Test best', 'Test practise', 'Test note one.', 'Test finding.', 'Test reply.', 'Test update.', 'INC0001001'].forEach((word) => assert.ok(html.includes(word), `the panel shows ${word}`));
  assert.match(html, /data-its-capstone-panel/);
  assert.equal((html.match(/data-its-capstone-ticket=/g) || []).length, 7, 'every ticket has its own section');
}

// The simulator's Submit, through the page's own handler: the attempt is saved
// with no score and the v4 rubric version, the portfolio artifact is written
// after it with the student's words and no score, and a refused package saves
// nothing (no attempt and no artifact).
async function testSubmitSavesAttemptThenArtifact() {
  const user = hdUser();
  ctx.currentUser = async () => user;
  ctx.supabaseCalls.length = 0;
  // The artifact insert answers with its id, as the account does.
  ctx.supabaseResponder = (call) => (call.table === 'portfolio_artifacts' && call.op === 'insert' ? { data: { id: 'art-new' }, error: null } : { data: null, error: null });
  const replies = [];
  const source = { postMessage: (data) => replies.push(JSON.parse(JSON.stringify(data))) };
  const student = LabRuntime.anonymousStudentId(user);
  const event = (work) => ({ origin: new URL(run('SIM_ORIGIN')).origin, source, data: { type: 'mnt-prove-submit', id: 'its-12', nonce: 'capstone-nonce-01', student, work } });
  const handler = run(`MODULE_LABS['it-support/12'].onMessage`);
  await handler(event(capstonePackage({ order: ['XT-9999'] })));
  assert.equal(ctx.supabaseCalls.filter((c) => c.table === 'lab_attempts' && c.op === 'insert').length, 0, 'a refused package saves no attempt');
  assert.equal(ctx.supabaseCalls.filter((c) => c.table === 'portfolio_artifacts').length, 0, 'and no artifact');
  assert.equal(replies[replies.length - 1].reason, 'invalid');
  await handler(event(capstonePackage()));
  for (let i = 0; i < 8; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
  const attempt = ctx.supabaseCalls.filter((c) => c.table === 'lab_attempts' && c.op === 'insert');
  assert.equal(attempt.length, 1, 'one attempt is saved');
  assert.equal(attempt[0].payload.lab_key, LAB);
  assert.equal(attempt[0].payload.rubric_version, 'it-support-capstone-v4');
  assert.ok(attempt[0].payload.score == null, 'no score is sent with the attempt');
  assert.equal(attempt[0].payload.result.shape, 'capstone');
  assert.ok(!('score' in attempt[0].payload.result), 'and none inside the package');
  assert.equal(replies[replies.length - 1].saved, true);
  const artifact = ctx.supabaseCalls.filter((c) => c.table === 'portfolio_artifacts' && c.op === 'insert');
  assert.equal(artifact.length, 1, 'one portfolio artifact is written after the attempt');
  assert.equal(artifact[0].payload.lab_key, LAB);
  assert.equal(artifact[0].payload.rubric_version, 'it-support-capstone-v4');
  assert.doesNotMatch(JSON.stringify(artifact[0].payload.content), /score|recommend|critical/i);
  assert.equal(artifact[0].payload.content.afterAction.practise, 'Test practise');
  const order = ctx.supabaseCalls.map((c) => `${c.table}:${c.op}`);
  assert.ok(order.indexOf('lab_attempts:insert') < order.indexOf('portfolio_artifacts:insert'), 'the attempt comes first');
  assert.equal(ctx.supabaseCalls.filter((c) => c.table === 'capstone_submissions').length, 0, 'the browser never writes the capstone record');
  assert.equal(run("itsArtifactChecked.has('user-hdesk:lab-its-12-capstone')"), true, 'a written artifact keeps the marker, so no second one is written');
}

// An artifact write that fails clears the marker, so a later status check can repair it.
async function testFailedArtifactWriteCanBeRepaired() {
  const user = { ...hdUser(), userId: 'user-hdesk-two' };
  ctx.currentUser = async () => user;
  ctx.supabaseCalls.length = 0;
  ctx.supabaseResponder = (call) => (call.table === 'portfolio_artifacts' ? { data: null, error: { message: 'lost' } } : { data: null, error: null });
  const replies = [];
  const source = { postMessage: (data) => replies.push(JSON.parse(JSON.stringify(data))) };
  const student = LabRuntime.anonymousStudentId(user);
  const quiet = console.error; console.error = () => {};
  await run(`MODULE_LABS['it-support/12'].onMessage`)({ origin: new URL(run('SIM_ORIGIN')).origin, source, data: { type: 'mnt-prove-submit', id: 'its-12', nonce: 'capstone-nonce-02', student, work: capstonePackage() } });
  for (let i = 0; i < 8; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
  console.error = quiet;
  assert.equal(replies[replies.length - 1].saved, true, 'the submit itself was kept');
  assert.equal(run("itsArtifactChecked.has('user-hdesk-two:lab-its-12-capstone')"), false, 'a failed artifact write clears the marker');
  ctx.supabaseResponder = () => ({ data: null, error: null });
}

// The instructor's card for a scored capstone (synthetic recommendation, made-up
// criteria): a rollup competency shows each part's subtotal and its criteria, a
// criterion that reads the writing is marked "check this", a judgment part says
// when it was capped, and a critical error keeps what the criteria found.
function testRecommendationCardShowsSubtotals() {
  const crit = (id, points, earned, met, reason) => ({ id, points, earned, met, reason });
  const rec = {
    status: 'scored', critical_error: false, critical_reasons: [], recommended_score: 71, recommended_total: 71, key_rubric_version: 'it-support-capstone-v4', key_revision: 2,
    competencies: [
      { id: 'tickets', label: 'The tickets', points: 65, judgment: false, earned: 40, criteria: [], parts: [
        { id: 't1', label: 'Test ticket one', points: 100, earned: 62, criteria: [crit('a', 40, 40, 'met', 'Made-up screen opened.'), crit('b', 20, 0, 'missing', 'Note has the fields (check this: read the note).')] },
        { id: 't2', label: 'Test ticket two', points: 100, earned: 58, criteria: [crit('c', 58, 58, 'met', 'Made-up decision.')] }] },
      { id: 'kb', label: 'KB article', points: 15, judgment: true, suggested: 8, parts: [
        { id: 'fields', label: 'The fields', points: 14, suggested: 7, capped: 'Made up from the ticket that was passed on: at most 7.', criteria: [crit('k', 14, 14, 'met', 'Fields found (check this).')] }] },
    ],
  };
  const html = run(`itsProveRecommendationHtml({ id: 'a1', reviewed_at: null }, ${JSON.stringify(rec)})`);
  assert.match(html, /Test ticket one: 62 of 100/);
  assert.match(html, /Test ticket two: 58 of 100/);
  assert.match(html, /data-its-prove-rec-part="t1"/);
  assert.match(html, /<li class="text-amber-900" data-its-prove-check-this>[^<]*✗ Note has the fields \(check this/, 'a writing criterion is marked check this');
  assert.doesNotMatch(html.match(/data-its-prove-rec-part="t2"[^]*?<\/div>/)[0], /check-this/, 'and a screen criterion is not');
  assert.match(html, /Capped: Made up from the ticket/);
  assert.match(html, /Suggested: check this\./, 'the KB part is a suggestion to read');
}

function testMessageHandler() {
  const handler = run(`MODULE_LABS['it-support/12'].onMessage`);
  assert.equal(typeof handler, 'function', 'the page receives the simulator\'s Prove It messages');
  assert.ok(/itsProveReceiveMessage/.test(PAGE));
  // A message for another module's Prove It saves nothing here.
  ctx.supabaseCalls.length = 0;
  const event = { origin: new URL(run('SIM_ORIGIN')).origin, data: { type: 'mnt-prove-submit', id: 'its-09', moduleKey: 'its-09', labKey: 'lab-its-09-prove-it', kind: 'hdesk-prove', nonce: 'abcdefgh1234' }, source: { postMessage() {} } };
  run(`(function(){ MODULE_LABS['it-support/12'].onMessage(${JSON.stringify(event)}); })()`);
  assert.equal(ctx.supabaseCalls.filter((c) => c.table === 'lab_attempts' && c.op === 'insert').length, 0, 'nothing is saved for another module');
}

function testStatusLines() {
  const waitingHtml = open(hdUser({ [LAB]: waiting() }), 'prove');
  assert.match(waitingHtml, /waiting for instructor review/);
  noGrade(waitingHtml, 'waiting');
  const returnedHtml = open(hdUser({ [LAB]: returned() }), 'prove');
  assert.match(returnedHtml, /returned for revision/i);
  assert.match(returnedHtml, /Reopen the Capstone/);
  noGrade(returnedHtml, 'returned');
}

function testFinalizedLinksToMarkedLab() {
  const html = open(hdUser({ [LAB]: approved() }), 'prove');
  assert.match(html, /data-action="open-marked-lab" data-lab-key="lab-its-12-capstone"/, 'links to the marked lab');
  assert.doesNotMatch(html, /Start the Capstone|Reopen the Capstone/, 'no new attempt after approval');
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
    testCardLaunchesTheShift,
    testCapstonePackageIsCleanedAndKept,
    testLongShiftKeepsWhatMatters,
    testCapstoneReviewPanelShowsRemoteRecordsAndTrimmedLine,
    testCapstoneReviewPanelShowsEverything,
    testSubmitSavesAttemptThenArtifact,
    testFailedArtifactWriteCanBeRepaired,
    testRecommendationCardShowsSubtotals,
    testMessageHandler,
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
