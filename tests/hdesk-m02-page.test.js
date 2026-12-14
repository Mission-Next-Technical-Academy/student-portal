// Help Desk Module 2 (key its-10) course page, portal/it-support-module-10.js,
// on Module 1's pattern:
//
//   - The catalogue: Lab 2.5 (35 min), Lab 2.6 (20 min, Practice It) and the
//     Prove It (20 min) from the old 75-minute lab; 210 minutes in all,
//     ITHD-101.2. Lab 2.5 still gates Module 2, so it isn't Practice It yet.
//   - The page: shown as Module 2, two lessons (2.1 and 2.2) holding three
//     readings, four reference tables, three diagrams; no "Module 10".
//   - The knowledge check: a wrong pick shows only its If wrong line; 4 of 5
//     first picks right saves "complete" to the case state; 3 of 5 doesn't.
//   - Lab 2.5: the coach's Finish saves an attempt only for finished work.
//   - Lab 2.6: the practice set's message saves one completion record.
//   - The Prove It card opens nothing yet.
//   - The instructor sheets: the new lab labels and the Lab 2.6 sheet.
//
// The portal runs in tests/portal-vm.js. Synthetic data only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ROOT = path.join(__dirname, '..');
const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
ctx.render = () => {};
let signedIn = null;
ctx.currentUser = async () => signedIn;

const SIM = new URL(run('SIM_ORIGIN')).origin;
const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const page = () => run(`MODULE_LABS['it-support/2']`);
const studentOf = (user) => LabRuntime.anonymousStudentId(user);
const copy = (value) => JSON.parse(JSON.stringify(value));

const GUIDED = 'lab-its-10-priority-queue';
const PRACTICE = 'lab-its-10-practice-tickets';
const PROVE = 'lab-its-10-prove-it';
const TICKETS = ['HD-2155', 'HD-2156', 'HD-2157'];
const DAY = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

function hdUser(attempts = {}) {
  return {
    userId: 'user-m02page', email: 'm02page@test.invalid', trackCode: 'HDESK',
    enrollments: [{ programSlug: 'it-support', status: 'active', accessMode: 'full' }],
    remoteModuleProgress: {}, remoteVerifiedModuleProgress: {}, remoteModuleDetail: {},
    latestLabAttemptByKey: attempts, openLabRedoFeedbackByLabKey: {}, openLabRedosByModuleKey: {},
  };
}
function fresh(user) {
  ctx.supabaseCalls.length = 0;
  ctx.supabaseResponder = () => ({ data: null, error: null });
  ctx.localStorage.clear();
  run('itsUnrecordedWalkthroughs.clear(); itsBlockedWalkthroughs.clear(); itsIncompleteWalkthroughs.clear()');
  signedIn = user;
}
const inserts = (labKey) => ctx.supabaseCalls.filter((c) => c.table === 'lab_attempts' && c.op === 'insert' && (!labKey || c.payload.lab_key === labKey));
function replyCatcher() {
  const replies = [];
  return { replies, source: { postMessage: (data, origin) => replies.push(copy({ data, origin })) } };
}
function statusLine(html, labKey) {
  const match = new RegExp(`data-its-lab-status="${labKey}"[^>]*>[\\s\\S]*?<span>([\\s\\S]*?)</span>`).exec(html);
  assert.ok(match, `a status line for ${labKey}`);
  return match[1];
}
// A step's row in the Module 2 home's step groups (which replaced the rail).
function homeRow(html, target) {
  const match = new RegExp(`<a class="its10-row is-(\\w+)" href="[^"]*" data-its10-go="${target}">([\\s\\S]*?)</a>`).exec(html);
  assert.ok(match, `a step row for ${target}`);
  return { ticked: match[1] === 'done', look: match[1], text: match[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() };
}
const section = (html, id) => {
  const start = html.indexOf(`id="${id}"`);
  assert.ok(start >= 0, `section ${id}`);
  return html.slice(start, html.indexOf('</section>', start));
};
const words = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ');
const submitted = (at = '2026-11-19T15:00:00Z') => ({ completedAt: at, reviewedAt: null, redoRequested: false, supersededAt: null });

/* ------------------------------------------------------------ catalogue */

function testCatalogue() {
  const m = HD.modules['its-10'];
  assert.deepEqual([m.number, m.week, m.durationMinutes, m.lessons, m.labs], [2, 1, 210, 2, 3]);
  const labs = copy(run('LABS').filter((l) => l.module === 'its-10'));
  assert.deepEqual(labs.map((l) => [l.key, l.title, l.instructionalMinutes, l.phase || null]), [
    [GUIDED, 'Lab 2.5 · Guided Lab: Queue Shift', 35, 'practice'],
    [PRACTICE, 'Lab 2.6 · Practice Tickets', 20, 'practice'],
    [PROVE, 'Prove It: Queue Shift', 20, null],
  ]);
  labs.forEach((l) => assert.deepEqual(l.parentAllocations.map((a) => [a.code, a.minutes]), [['ITHD-101.2', l.instructionalMinutes]], `${l.key} allocates to ITHD-101.2`));
  const lessons = m.curriculumItems.reduce((sum, item) => sum + item.durationMinutes, 0);
  assert.equal(lessons + labs.reduce((sum, l) => sum + l.instructionalMinutes, 0), 210, 'lessons and labs still total 210');
}

/* ----------------------------------------------------------------- page */

function testPageContent() {
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  assert.match(html, /class="its10-shell"/);
  assert.match(html, /Module 2 · /, 'the hero shows Module 2');
  assert.match(html, /0\/4 Done[\s\S]*0\/2 Done[\s\S]*0\/1 Passed/, 'the header boxes count Learn It, Practice It and Prove It');
  assert.doesNotMatch(html, /Guided labs|Lab progress/);
  Object.values(run('ITS10_DIAGRAMS')).filter((d) => d.caption).forEach((d) => assert.equal(html.split(esc(d.caption)).length - 1, 1, `a diagram caption shows once: ${d.caption}`));
  assert.doesNotMatch(words(html), /Module 10|Module 0?10\b|shift pilot|Overview tab/i, 'no old number or plan label a student sees');
  assert.doesNotMatch(words(html), /payroll|flickering/i, 'Reading 2 uses its own examples');
  assert.deepEqual([...html.matchAll(/<strong>Lesson (2\.\d) · /g)].map((m) => m[1]), ['2.1', '2.2'], 'two lessons, 2.1 and 2.2');
  // Reading 2 teaches linking, then the 8-part rewrite checklist, in that order.
  const linkAt = html.indexOf('Linking Related Tickets (Parent and Child)');
  const rewriteAt = html.indexOf('Rewriting a Weak Ticket');
  assert.ok(linkAt > 0 && rewriteAt > linkAt, 'the linking section comes just before the rewrite section');
  const reading2 = html.slice(linkAt, html.indexOf('Reading 2.3', rewriteAt));
  ['choose the parent and click Link', 'doesn’t change a ticket’s priority', 'Business impact', 'INC0021846'].forEach((text) => assert.ok(reading2.includes(esc(text)) || reading2.includes(text), `Reading 2 shows ${text}`));
  const checklist = html.slice(rewriteAt, html.indexOf('Reading 2.3', rewriteAt)).match(/<ol[\s\S]*?<\/ol>/);
  assert.ok(checklist && (checklist[0].match(/<li/g) || []).length === 8, 'the rewrite checklist has 8 parts');
  assert.doesNotMatch(words(reading2), /warehouse|scanner|printer|shipping/i, 'Reading 2 examples stay in Finance');
  assert.equal((html.match(/<figure /g) || []).length, 3, 'three diagrams');
  assert.ok((html.match(/<table class="its10-table"/g) || []).length >= 4, 'the reference tables');
  ['Configuration item (CI)', 'P1 Critical', 'Respond within', 'Security Operations (SOC)', 'Awaiting Caller'].forEach((text) => assert.ok(html.includes(esc(text)), `the page shows ${text}`));
  // Graded Prove It tickets never appear on the page.
  for (let n = 2137; n <= 2142; n += 1) assert.doesNotMatch(html, new RegExp(`(HD|SR|SEC)-${n}\\b`));
  // The file the curriculum check reads: two lessons with the filed titles.
  const source = fs.readFileSync(path.join(ROOT, 'portal/it-support-module-10.js'), 'utf8');
  const pairs = [...source.matchAll(/title:\s*'((?:[^'\\]|\\.)*)',\s*minutes:\s*(\d+)/g)].map((m) => [m[1].replace(/\\'/g, "'"), Number(m[2])]);
  assert.deepEqual(pairs, [['Anatomy of a Ticket: Fields, Categories & Status', 90], ['Impact, Urgency, Priority & SLAs', 120]]);
}
const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function testLabCardsAndRail() {
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  const guided = section(html, 'its10-lab-2-1');
  assert.match(guided, /\?coach=hd-m10&amp;restart=1&amp;student=/, 'Lab 2.5 launches the hd-m10 coach');
  assert.match(guided, /Start Lab 2\.5 walkthrough/);
  const practice = section(html, 'its10-practice-tickets');
  assert.match(practice, /\?practice=its-10&amp;student=/, 'Lab 2.6 opens practice set its-10');
  assert.equal(statusLine(html, PRACTICE), 'Finish all three tickets: resolve or escalate each one.');
  const prove = section(html, 'its10-prove-it');
  // Since 2026-11-20 the Prove It opens the queue shift.
  assert.match(prove, /\?prove=its-10&amp;student=/, 'the Prove It card opens the queue shift');
  assert.match(prove, /Start the Prove It/);
  assert.doesNotMatch(prove, /Opens soon/);
  assert.match(guided, /Practice: not graded/, 'Lab 2.5 says it is not graded');
  ['its10-checks', 'its10-practice-tickets', 'its10-prove-it'].forEach((target) => assert.ok(homeRow(html, target), `${target} is always a link`));

  // Lab 2.5 is Practice It: a saved attempt is never "waiting for
  // instructor review".
  const waiting = hdUser({ [GUIDED]: submitted() });
  fresh(waiting);
  assert.doesNotMatch(statusLine(page().view(waiting, HD), GUIDED), /waiting for instructor review/);
  // A submitted Prove It has nothing left to open.
  const proved = hdUser({ [PROVE]: submitted() });
  fresh(proved);
  assert.doesNotMatch(section(page().view(proved, HD), 'its10-prove-it'), /\?prove=/, 'a submitted Prove It opens nothing');
}

/* ----------------------------------------------------------------- home */

function testHome() {
  const user = hdUser();
  user.remoteVerifiedModuleProgress = { 'its-01': true };
  user.firstName = 'Synthetic';
  fresh(user);
  run(`itsReadingsState`)(user, 'its-10').readings['its-10-reading-1'] = '2026-12-12T12:00:00Z';
  run('saveModuleEngagement')(user, { openedModules: [], completedLabs: [] });
  const state = run('itsReadingsState')(user, 'its-10');
  run('LabRuntime').saveCaseState('its-10-readings-v1', 'its-10', user, { ...state, readings: { 'its-10-reading-1': '2026-12-12T12:00:00Z' } });
  const html = page().view(user, HD);
  assert.match(html, /<span aria-current="page">Module 2<\/span>/);
  assert.match(html, />Ticketing, Service Management and SLAs<\/h1>/);
  assert.match(html, /1\/4 Done[\s\S]*0\/2 Done[\s\S]*0\/1 Passed/);
  assert.match(html, /1 of 7 steps done · about 2 hours 30 minutes left/);
  assert.match(html, /<h3>2\.2 · Impact, Urgency, Priority and SLAs<\/h3>\s*<p>about 30 minutes<\/p>/);
  assert.match(html, /aria-label="Step 2\.2, Learn It: Impact and SLAs, Up Next"/);
  assert.equal(homeRow(html, 'its10-reading-1').look, 'done');
  assert.equal(homeRow(html, 'its10-reading-2').look, 'next');
  assert.equal(homeRow(html, 'its10-reading-3').look, 'todo');
  assert.deepEqual([...html.matchAll(/data-its10-group="(\w+)" aria-expanded="(\w+)"/g)].map((m) => [m[1], m[2]]),
    [['learn', 'true'], ['practice', 'false'], ['prove', 'false']], 'only the section in progress starts open');
  [1, 2, 3].forEach((n) => assert.ok(html.includes(`id="its10-reading-${n}"`), `reading ${n} has a scroll target`));
  // Your Modules: Module 1 passed and linked, Module 3 named and not a link.
  assert.match(html, /1 of 12 passed/);
  assert.match(html, /<a class="its10-mod is-passed" href="#\/program\/it-support\/module\/1">/);
  assert.match(html, /<span class="its10-mod"><span class="its10-mod-num">3<\/span>[\s\S]{0,200}Opens after Module 2 Prove It/);
  assert.equal((html.match(/class="its10-mod-num"/g) || []).length, 12);
  assert.doesNotMatch(html, /href="#\/program\/it-support\/module\/3"/);

  // Prove It: waiting is not passed; returned is Up Next; only an approval at or above the pass mark passes.
  const proveRow = (attempt) => {
    const u = hdUser({ [PROVE]: attempt });
    fresh(u);
    const view = page().view(u, HD);
    return { view, row: homeRow(view, 'its10-prove-it') };
  };
  assert.match(proveRow(submitted()).row.text, /In Review/);
  assert.match(proveRow(submitted()).view, /0\/1 Passed/);
  assert.match(proveRow({ ...submitted(), redoRequested: true }).row.text, /Returned/);
  const reviewed = { ...submitted(), reviewedAt: '2026-11-20T15:00:00Z' };
  assert.match(proveRow(reviewed).view, /1\/1 Passed/);
  assert.match(proveRow({ ...reviewed, belowPass: true }).view, /0\/1 Passed/);
}

// The page has no rail to restore the scroll, so a redraw after a lab save must keep it.
async function testRedrawKeepsScroll() {
  const calls = [];
  const quiet = ctx.render;
  ctx.render = (options) => calls.push(copy(options || {}));
  try {
    fresh(hdUser());
    run('its10ProveChanged')();
  } finally {
    ctx.render = quiet;
  }
  assert.deepEqual(calls, [{ silent: true, preserveView: true }]);
}

// 2026-12-14: a submitted Prove It opens the next module, so Module 1 waiting on
// its grade must not change what the list says about Module 3.
function testModuleListAfterSubmit() {
  const sent = { completedAt: '2026-12-14T10:00:00Z', reviewedAt: null, redoRequested: false, supersededAt: null };
  const user = hdUser();
  const lab = (key) => run('moduleRequiredLabKeys')(run("PROGRAMS.find((p) => p.slug === 'it-support')"), key, user)[0];
  user.latestLabAttemptByKey = { [lab('its-01')]: sent };
  assert.match(run('its10ModuleList')(user, run("PROGRAMS.find((p) => p.slug === 'it-support')")), /Opens after Module 2 Prove It/);
  user.latestLabAttemptByKey[lab('its-10')] = sent;
  assert.match(run('its10ModuleList')(user, run("PROGRAMS.find((p) => p.slug === 'it-support')")), /href="#\/program\/it-support\/module\/3"/);
}

/* -------------------------------------------------------- knowledge check */

function testKnowledgeCheck() {
  const user = hdUser();
  fresh(user);
  page().view(user, HD);
  const check = copy(run('ITS10_CHECK'));
  assert.equal(check.questions.length, 5);
  check.questions.forEach((q, i) => {
    assert.equal(q.choices.length, 4, `question ${i + 1} has four choices`);
    assert.equal(q.ifWrong[q.answer], null, `question ${i + 1}: no If wrong line on the answer`);
    q.choices.forEach((_, c) => { if (c !== q.answer) assert.ok(q.ifWrong[c], `question ${i + 1} choice ${c}: an If wrong line`); });
    assert.ok(q.why, `question ${i + 1}: a Why line`);
  });
  const wrong = (q) => (q.answer + 1) % q.choices.length;
  const answer = run('its10Answer');
  const view = () => page().view(user, HD);

  // A wrong first pick shows its If wrong line, never the right answer's Why.
  answer(0, wrong(check.questions[0]));
  let html = view();
  assert.ok(html.includes(esc(check.questions[0].ifWrong[wrong(check.questions[0])])));
  assert.ok(!html.includes(esc(check.questions[0].why)));
  assert.match(html, /Not quite\./);
  // Then the right pick shows the Why.
  answer(0, check.questions[0].answer);
  assert.ok(view().includes(esc(check.questions[0].why)));

  // 1 wrong first pick + 4 right = 80%: complete, saved to the case state.
  check.questions.slice(1).forEach((q, i) => answer(i + 1, q.answer));
  let saved = LabRuntime.load('its10-page-v1', user, {});
  assert.equal(saved.checkCompleted, true);
  assert.ok(saved.checkCompletedAt);
  // The runtime's own defaults (score 0, bestScore 0) stay at zero: the page
  // adds checkCompleted(At), the student's own picks and the walkthrough
  // flags, never a score.
  assert.deepEqual(Object.keys(saved).filter((k) => /answer|pick/i.test(k)), ['checkPicks'], 'only the picks are saved');
  assert.deepEqual(copy(saved.checkPicks[0]), [wrong(check.questions[0]), check.questions[0].answer], 'question 1 keeps both picks, in order');
  assert.deepEqual([saved.score, saved.bestScore], [0, 0], 'no score saved');
  html = view();
  assert.match(html, /Knowledge Check complete/);
  assert.equal(homeRow(html, 'its10-checks').ticked, true);
  assert.match(html, /Hide my answers/, 'right after finishing, the answers stay open');

  // A reload (another student on the page, then this one again): the check
  // comes back closed with its answers kept, and Show my answers opens it.
  const reloader = hdUser();
  reloader.userId = 'user-m02page-reload';
  page().view(reloader, HD);
  html = view();
  assert.match(html, /<div id="its10-check-answers" hidden>/, 'the answers are closed after a reload');
  assert.match(html, /Show my answers/);
  assert.match(html, /Right, but not counted/, 'question 1 still shows that its first pick was wrong');
  assert.match(html, /is-wrong/);
  assert.equal(homeRow(html, 'its10-checks').ticked, true);
  run('its10AnswersOpen = true');
  assert.doesNotMatch(view(), /<div id="its10-check-answers" hidden>/);

  // 2 wrong first picks = 60%: a retake, nothing saved.
  const other = hdUser();
  other.userId = 'user-m02page-2';
  fresh(other);
  page().view(other, HD);
  answer(0, wrong(check.questions[0]));
  answer(1, wrong(check.questions[1]));
  check.questions.forEach((q, i) => answer(i, q.answer));
  saved = LabRuntime.load('its10-page-v1', other, {});
  assert.notEqual(saved.checkCompleted, true);
  assert.match(page().view(other, HD), /\d of \d+ first answers right; you need \d+\./);
}

/* --------------------------------------- knowledge check: saves and reload */

const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

async function testKnowledgeCheckSaveEdges() {
  const check = run('ITS10_CHECK');
  const wrong = (q) => (q.answer + 1) % q.choices.length;
  const answer = run('its10Answer');
  const view = (u) => page().view(u, HD);

  // 4 right first picks and a wrong pick left on question 5 is a pass (80%).
  // After a reload the check comes back closed, not as a fresh check.
  const user = hdUser();
  user.userId = 'user-m02page-edge1';
  fresh(user);
  view(user);
  check.questions.slice(0, 4).forEach((q, i) => answer(i, q.answer));
  answer(4, wrong(check.questions[4]));
  assert.equal(LabRuntime.load('its10-page-v1', user, {}).checkCompleted, true, 'four of five first picks right is a pass');
  const other = hdUser();
  other.userId = 'user-m02page-edge1-other';
  view(other);
  const html = view(user);
  assert.match(html, /<div id="its10-check-answers" hidden>/, 'a pass that ends on a wrong pick still comes back closed');
  assert.match(html, /Show my answers/);
  await settle();

  // A save the account refuses: the tick comes off, nothing claims it saved,
  // and Try again shows. A save that was confirmed earlier is not undone by a
  // later failed retake.
  const failing = hdUser();
  failing.userId = 'user-m02page-edge2';
  fresh(failing);
  const realPersist = ctx.persistModuleCaseState;
  ctx.persistModuleCaseState = async () => false;
  view(failing);
  check.questions.forEach((q, i) => answer(i, q.answer));
  LabRuntime.flushAllCaseStateWrites();
  await settle();
  const failedHtml = view(failing);
  assert.equal(LabRuntime.load('its10-page-v1', failing, {}).checkCompleted, false, 'a refused save takes the tick off');
  assert.match(failedHtml, /Your result didn’t save/);
  assert.equal(homeRow(failedHtml, 'its10-checks').ticked, false);
  ctx.persistModuleCaseState = realPersist;
}

/* ---------------------------------------------------------- Lab 2.5 save */

const finishedWork = (status = 'Resolved', kbDraft = 'Review') => ({ version: 1, tickets: [
  { id: 'HD-2158', status: 'Escalated', console: { matrix: { impact: '1', urgency: '1', priority: 'P1' } } },
  { id: 'HD-2162', status, console: { matrix: { impact: '3', urgency: '2', priority: 'P4' }, kbDraft } },
] });
const coachMessage = (source, work, student = studentOf(signedIn)) => ({ data: { type: 'mnt-coach-complete', id: 'hd-m10', nonce: 'c-1', student, work }, origin: SIM, source });

async function testGuidedLabSave() {
  // Unfinished work: nothing saved, the simulator hears why.
  for (const work of [finishedWork('On Hold'), finishedWork('Resolved', ''), { version: 1, tickets: [] }]) {
    const user = hdUser();
    fresh(user);
    page().view(user, HD);
    const { replies, source } = replyCatcher();
    await page().onMessage(coachMessage(source, work));
    assert.equal(inserts().length, 0);
    assert.deepEqual(replies.map((r) => [r.data.saved, r.data.reason]), [[false, 'incomplete']]);
  }
  // Another student's work, or another origin: nothing saved.
  let user = hdUser();
  fresh(user);
  let catcher = replyCatcher();
  await page().onMessage(coachMessage(catcher.source, finishedWork(), 'student-someoneelse'));
  assert.equal(inserts().length, 0);
  assert.deepEqual(catcher.replies.map((r) => r.data.reason), ['other-student']);
  await page().onMessage({ ...coachMessage(catcher.source, finishedWork()), origin: 'https://elsewhere.test' });
  assert.equal(inserts().length, 0);

  // Finished work: one Lab 2.5 attempt with the work, then the page shows it.
  user = hdUser();
  fresh(user);
  page().view(user, HD);
  catcher = replyCatcher();
  await page().onMessage(coachMessage(catcher.source, finishedWork()));
  assert.equal(inserts(GUIDED).length, 1);
  assert.equal(inserts().length, 1, 'only Lab 2.5');
  assert.equal(copy(inserts(GUIDED)[0].payload).result.work.tickets.find((t) => t.id === 'HD-2162').console.kbDraft, 'Review');
  assert.deepEqual(catcher.replies.map((r) => r.data.saved), [true]);
  // Practice It since 2026-11-20: complete once saved, no review wait.
  assert.match(statusLine(page().view(user, HD), GUIDED), /^Lab 2\.5: Complete/);
}

/* ---------------------------------------------------------- Lab 2.6 save */

const practiceMessage = (source, { student = studentOf(signedIn), tickets = TICKETS, origin = SIM, nonce = 'p-1', id = 'its-10' } = {}) => ({
  data: { type: 'mnt-practice-complete', id, nonce, student, tickets }, origin, source,
});

async function testPracticeSave() {
  let user = hdUser();
  fresh(user);
  page().view(user, HD);
  const { replies, source } = replyCatcher();
  await page().onMessage(practiceMessage(source));
  assert.equal(inserts().length, 1);
  const row = copy(inserts()[0].payload);
  assert.deepEqual([row.lab_key, row.state, row.score, row.track_code], [PRACTICE, 'complete', null, 'HDESK']);
  assert.deepEqual(row.result, { source: 'mnt-practice-complete', practiceSet: 'its-10', tickets: TICKETS }, 'completion and ticket ids only');
  assert.deepEqual(replies, [{ data: { type: 'mnt-practice-received', id: 'its-10', nonce: 'p-1', saved: true }, origin: SIM }]);
  let html = page().view(user, HD);
  assert.equal(statusLine(html, PRACTICE), `Lab 2.6: Complete · ${DAY}`);
  assert.equal(homeRow(html, 'its10-practice-tickets').ticked, true);
  // Again: answered as saved, nothing inserted.
  await page().onMessage(practiceMessage(source, { nonce: 'p-2' }));
  assert.equal(inserts().length, 1);

  // Refused: wrong tickets, another student, signed out. Module 1's set is
  // not this page's.
  for (const [name, fields, reason, setup] of [
    ['two tickets', { tickets: TICKETS.slice(0, 2) }, 'incomplete'],
    ['the related tickets too', { tickets: [...TICKETS, 'HD-2184'] }, 'incomplete'],
    ['another student', { student: 'student-someoneelse' }, 'other-student'],
    ['signed out', {}, 'signed-out', () => { signedIn = null; }],
  ]) {
    user = hdUser();
    fresh(user);
    const catcher = replyCatcher();
    const message = practiceMessage(catcher.source, fields);
    if (setup) setup();
    await page().onMessage(message);
    assert.equal(inserts().length, 0, name);
    assert.deepEqual(catcher.replies.map((r) => [r.data.saved, r.data.reason]), [[false, reason]], name);
  }
  user = hdUser();
  fresh(user);
  const other = replyCatcher();
  await page().onMessage(practiceMessage(other.source, { id: 'its-01', tickets: ['HD-2151', 'HD-2152', 'SEC-2153', 'HD-2154'] }));
  await page().onMessage(practiceMessage(other.source, { origin: 'https://elsewhere.test' }));
  assert.equal(inserts().length, 0);
  assert.equal(other.replies.length, 0, 'another set or origin gets no reply from this page');

  // The save fails: not saved, nothing shows complete.
  user = hdUser();
  fresh(user);
  ctx.supabaseResponder = (call) => (call.table === 'lab_attempts' && call.op === 'insert' ? { data: null, error: { message: 'network' } } : { data: null, error: null });
  const failed = replyCatcher();
  const logged = console.error;
  console.error = () => {};
  try { await page().onMessage(practiceMessage(failed.source)); } finally { console.error = logged; }
  assert.deepEqual(failed.replies.map((r) => [r.data.saved, r.data.reason]), [[false, 'save-failed']]);
  html = page().view(user, HD);
  assert.equal(statusLine(html, PRACTICE), 'Finish all three tickets: resolve or escalate each one.');
}

/* ------------------------------------------------------ instructor sheets */

function testInstructorSheets() {
  const sheet = run('AdminSubmissionSheet');
  assert.ok(sheet.has({ lab_key: PRACTICE }), 'Lab 2.6 has a sheet');
  const html = sheet.render({ id: 'm02p-1', lab_key: PRACTICE, track_code: 'HDESK', student_id: 'synthetic', score: null, pass_threshold: 70, completed_at: '2026-11-19T15:00:00Z', result: { source: 'mnt-practice-complete', practiceSet: 'its-10', tickets: TICKETS } });
  assert.match(html, /Module 02 · Lab 2\.6 · Practice Tickets/);
  assert.match(html, /HD-2155, HD-2156, HD-2157/);
  assert.match(html, /No: Practice It, no score and no answers saved/);
  assert.doesNotMatch(html, /Module 1 Prove It/);
  assert.equal(copy(run('adminGradingLabMeta')({ lab_key: PRACTICE, track_code: 'HDESK' })).kind, 'PRACTICE IT');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: PRACTICE, track_code: 'HDESK' }), false, 'Lab 2.6 is never in the review queue');
  const guided = sheet.render({ id: 'm02g-1', lab_key: GUIDED, track_code: 'HDESK', student_id: 'synthetic', score: null, pass_threshold: 70, completed_at: '2026-11-19T15:00:00Z', result: { source: 'mnt-coach-complete', work: { version: 1, tickets: [] } } });
  assert.match(guided, /Module 02 · Lab 2\.5 · Guided Lab: Queue Shift/);
}

// 2026-12-04: Lab 2.5 step 4 must not scroll the page when the Luis ticket opens,
// or the ticket title and the coach heading leave the screen.
function testStepFourKeepsPageInPlace() {
  const coaches = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-coaches.js'), 'utf8');
  const step = coaches.slice(coaches.indexOf("title: 'Link two tickets, rewrite the weak one'") - 400, coaches.indexOf("title: 'Link two tickets, rewrite the weak one'"));
  assert.match(step, /scroll: false/, 'step 4 sets scroll: false');
  const coach = fs.readFileSync(path.join(ROOT, 'ui/coach.js'), 'utf8');
  assert.match(coach, /step\.scroll !== false && targets\[0\]/, 'the coach skips the scroll when a step sets scroll: false');
  // Opening a ticket starts the page at the top, not at the queue's scroll position.
  const desk = fs.readFileSync(path.join(ROOT, 'ui/helpdesk.js'), 'utf8');
  assert.match(desk, /hdTicketOpenAtTop = true;\s*navigate\('#\/helpdesk\/ticket'\);[\s\S]*hdTicketOpenAtTop = true;\s*navigate\('#\/helpdesk\/ticket'\);/, 'both ways of opening a ticket set the flag');
  assert.match(desk, /if \(hdTicketOpenAtTop && [^\n]*main\.scrollTop = 0; hdTicketOpenAtTop = false;/, 'the first mount of the ticket page resets the scroll once');
  // The Help Desk coach bar must not clip its heading when its text is taller than the bar.
  const css = fs.readFileSync(path.join(ROOT, 'ui/styles.css'), 'utf8');
  const hdBar = css.slice(css.indexOf('.coach-panel.coach-bar.coach-bar-hd {'));
  assert.match(hdBar.slice(0, hdBar.indexOf('}')), /align-items: safe center;/, 'the Help Desk coach bar uses safe centering');
}

/* -------------------------------------------------------------------- run */

(async () => {
  const tests = [testCatalogue, testPageContent, testLabCardsAndRail, testHome, testModuleListAfterSubmit, testRedrawKeepsScroll, testKnowledgeCheck, testKnowledgeCheckSaveEdges, testGuidedLabSave, testPracticeSave, testInstructorSheets, testStepFourKeepsPageInPlace];
  for (const test of tests) await test();
  console.log(`hdesk-m02-page: ${tests.length} tests passed`);
})().catch((error) => { console.error(error); process.exit(1); });
