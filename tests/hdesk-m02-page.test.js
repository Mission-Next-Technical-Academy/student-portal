// Help Desk Module 2 (key its-10) course page, portal/it-support-module-10.js,
// on Module 1's pattern:
//
//   - The catalogue: Lab 2.9 (35 min), Lab 2.10 (20 min, Practice It) and the
//     Prove It (20 min) from the old 75-minute lab; 210 minutes in all,
//     ITHD-101.2. Module 2's Prove It gates it.
//   - The page: shown as Module 2, two filed lessons holding six readings
//     (students see Lessons 2.1 to 2.6), three diagrams; no "Module 10".
//   - The knowledge check (2.7, its own screen): no feedback until Submit;
//     then every result, a wrong one explained without the right answer;
//     4 of 5 saves "complete" to the case state once confirmed; 3 of 5 doesn't.
//   - The A+ Check (2.8): twelve questions, its own saved flag, 9 of 12 passes.
//   - Lab 2.9: the coach's Finish saves an attempt only for finished work.
//   - Lab 2.10: the practice set's message saves one completion record.
//   - The Prove It instructions screen (2.11) opens the queue shift.
//   - The instructor sheets: the new lab labels and the Lab 2.10 sheet.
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
// The check and page tests here read questions and choices in their written
// order: a random source of 0.999999 keeps every shuffle in that order. The
// shuffle itself is tested in hdesk-learn-engine.test.js (testShuffles).
run('HdeskLearn.random = () => 0.999999');
// Module 2's page memory and player live in the shared Help Desk engine.
run("var M2 = HdeskLearn.get('its-10')");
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
const TICKETS = ['HD-2155', 'HD-2156', 'HD-2157', 'HD-2277', 'HD-2278', 'HD-2279', 'HD-2280'];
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
  const match = new RegExp(`<a class="hdl-row is-(\\w+)" href="[^"]*" data-hdl-go="${target}">([\\s\\S]*?)</a>`).exec(html);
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
    [GUIDED, 'Lab 2.9 · Guided Lab: Queue Shift', 35, 'practice'],
    [PRACTICE, 'Lab 2.10 · Practice Tickets', 20, 'practice'],
    [PROVE, 'Assessment Lab', 20, null],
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
  assert.match(html, /class="hdl-shell its10-shell"/);
  assert.match(html, /Module 2 · /, 'the hero shows Module 2');
  assert.match(html, /0\/8 Done[\s\S]*0\/2 Done[\s\S]*0\/1 Passed/, 'the header boxes count Learn It, Practice It and Prove It');
  assert.doesNotMatch(html, /Guided labs|Lab progress/);
  assert.doesNotMatch(words(html), /Module 10|Module 0?10\b|shift pilot|Overview tab/i, 'no old number or plan label a student sees');
  assert.doesNotMatch(html, /its01-lesson"|data-its-reading-action/, 'the old lesson cards and Mark as done buttons are gone');
  // The readings are now one page at a time (hdesk-m02-player.test.js checks the
  // block coverage); every page together is the reading text a student can see.
  const all = [1, 2, 3, 4, 5, 6].flatMap((reading) => run(`ITS10_PLAYER[${reading}]`).map((_, i) => {
    run(`M2.player = { reading: ${reading}, page: ${i} }`);
    return run('M2.playerHtml')(HD);
  })).join('');
  run('M2.player = null');
  assert.doesNotMatch(words(all), /Module 10|Module 0?10\b|shift pilot|Overview tab/i);
  assert.doesNotMatch(words(all), /payroll|flickering/i, 'Reading 2 uses its own examples');
  Object.values(run('ITS10_DIAGRAMS')).filter((d) => d.caption).forEach((d) => assert.equal(all.split(`<figcaption>${esc(d.caption)}</figcaption>`).length - 1, 1, `a diagram caption shows once: ${d.caption}`));
  assert.equal((all.match(/<figure /g) || []).length, 3, 'three diagrams');
  assert.equal((all.match(/<table class="its10-table/g) || []).length, 13, 'the matrix grid, the SLA table and eleven tables in Lessons 2.4 to 2.6 (fields, groups, IDs and the procurement stages are interactive)');
  ['Configuration item (CI)', 'P1 Critical', 'Respond within', 'Security Operations (SOC)', 'Awaiting Caller', 'choose the parent and click Link', 'doesn’t change a ticket’s priority', 'Business impact', 'INC0021846', 'choose Security incident for phishing, malware, a suspicious sign-in or any suspected compromise.'].forEach((text) => assert.ok(all.includes(esc(text)) || all.includes(text), `the readings show ${text}`));
  const checklist = all.slice(all.indexOf('A good rewrite answers 8 things')).match(/<ol[\s\S]*?<\/ol>/);
  assert.ok(checklist && (checklist[0].match(/<li/g) || []).length === 8, 'the rewrite checklist has 8 parts');
  // Graded Prove It tickets never appear on the page.
  for (let n = 2137; n <= 2142; n += 1) assert.doesNotMatch(html + all, new RegExp(`(HD|SR|SEC)-${n}\\b`));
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
  assert.match(guided, /\?coach=hd-m10&amp;restart=1&amp;student=/, 'Lab 2.9 launches the hd-m10 coach');
  assert.match(guided, /Start Lab 2\.9 walkthrough/);
  const practice = section(html, 'its10-practice-tickets');
  assert.match(practice, /\?practice=its-10&amp;student=/, 'Lab 2.10 opens practice set its-10');
  assert.equal(statusLine(html, PRACTICE), 'Finish all seven tickets.');
  // 2.7, 2.8 and 2.11 open as screens of their own, not sections on Home.
  assert.doesNotMatch(html, /id="its10-prove-it"|id="its10-checks"|id="its10-aplus-check"|\?prove=/, 'Home has no Prove It or check section');
  assert.match(guided, /Practice: not graded/, 'Lab 2.9 says it is not graded');
  ['its10-checks', 'its10-aplus-check', 'its10-practice-tickets', 'its10-prove-it'].forEach((target) => assert.ok(homeRow(html, target), `${target} is always a link`));
  // The flashcard deck: on the page, and linked from Module Home.
  assert.ok(section(html, 'its10-flashcards'));

  // Lab 2.9 is Practice It: a saved attempt is never "waiting for
  // instructor review".
  const waiting = hdUser({ [GUIDED]: submitted() });
  fresh(waiting);
  assert.doesNotMatch(statusLine(page().view(waiting, HD), GUIDED), /waiting for instructor review/);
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
  assert.match(html, />Ticketing, Service Management, and SLAs<\/h1>/, 'the title reads "and" with its serial comma');
  assert.match(html, /1\/8 Done[\s\S]*0\/2 Done[\s\S]*0\/1 Passed/);
  // Same progress card as every Module Home: no time left, no step time (2026-12-20).
  assert.match(html, /<p>1 of 11 steps done<\/p>/);
  // Up Next: the title, then only the Prove It lock line (2026-12-26), no step time.
  assert.match(html, /<h3>2\.2 · Impact, Urgency, Priority, and SLAs<\/h3>\s*<p class="hdl-next-lock"><i class="ri-lock-line" aria-hidden="true"><\/i> 2\.11 · Assessment Lab: Locked\. Finish Lab 2\.9 and Lab 2\.10 to unlock your Prove It\.<\/p><\/div>/);
  assert.doesNotMatch(html, /about \d+ minutes|hours? left|minutes left/, 'no row shows minutes');
  assert.match(html, /aria-label="Step 2\.2, Learn It: Impact and SLAs, Up Next"/);
  assert.equal(homeRow(html, 'its10-reading-1').look, 'done');
  assert.equal(homeRow(html, 'its10-reading-2').look, 'next');
  assert.equal(homeRow(html, 'its10-reading-3').look, 'todo');
  assert.deepEqual([...html.matchAll(/data-hdl-group="(\w+)" aria-expanded="(\w+)"/g)].map((m) => [m[1], m[2]]),
    [['learn', 'true'], ['practice', 'false'], ['prove', 'false']], 'only the section in progress starts open');
  // Your Modules: Module 1 passed and linked, Module 3 named and not a link.
  assert.match(html, /1 of 12 passed/);
  assert.match(html, /<a class="hdl-mod is-passed" href="#\/program\/it-support\/module\/1">/);
  assert.match(html, /<span class="hdl-mod"[^>]*><span class="hdl-mod-num">3<\/span>[\s\S]{0,200}Opens after Module 2 Prove It/);
  assert.equal((html.match(/class="hdl-mod-num"/g) || []).length, 12);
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
  // An approval below the pass mark follows helpDeskProveStates (app.js): the
  // Prove It takes an official grade, so the instructor's approval is a pass, on
  // Home and on the Prove It screen alike (2026-12-17). Without an official
  // grade the same approval counts as returned.
  const belowPass = proveRow({ ...reviewed, belowPass: true });
  assert.match(belowPass.view, /1\/1 Passed/);
  assert.equal(belowPass.row.look, 'done');
  // The Prove It screen agrees: passed, no Reopen.
  {
    const u = hdUser({ [PROVE]: { ...reviewed, belowPass: true } });
    fresh(u);
    const engine = run("HdeskLearn.get('its-10')");
    engine.screen = 'prove';
    const screen = page().view(u, HD);
    engine.screen = null;
    assert.match(screen, /data-status="passed"/);
    assert.doesNotMatch(screen, /Reopen the Prove It/);
  }
  const rubric = vm.runInContext(`HDESK_PROVE_RUBRICS['${PROVE}']`, ctx);
  vm.runInContext(`delete HDESK_PROVE_RUBRICS['${PROVE}']`, ctx);
  try {
    const notOfficial = proveRow({ ...reviewed, belowPass: true });
    assert.match(notOfficial.row.text, /Returned/);
    assert.match(notOfficial.view, /0\/1 Passed/);
  } finally {
    ctx.restoreRubric = rubric;
    vm.runInContext(`HDESK_PROVE_RUBRICS['${PROVE}'] = restoreRubric`, ctx);
  }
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
  assert.match(run('M2.moduleList')(user, run("PROGRAMS.find((p) => p.slug === 'it-support')")), /Opens after Module 2 Prove It/);
  user.latestLabAttemptByKey[lab('its-10')] = sent;
  assert.match(run('M2.moduleList')(user, run("PROGRAMS.find((p) => p.slug === 'it-support')")), /href="#\/program\/it-support\/module\/3"/);
}

/* ------------------------------------------ 2.7, 2.8 and 2.11 screens */

// A screen as the student sees it: 2.7 ('check'), 2.8 ('aplus') or 2.11 ('prove').
function onScreen(user, name) {
  page().view(user, HD);
  run(`M2.screen = '${name}'`);
  const html = page().view(user, HD);
  run('M2.screen = null');
  return html;
}

function testProveScreen() {
  // The Prove It opens once both labs are submitted (2026-12-26).
  const user = hdUser({ [GUIDED]: submitted(), [PRACTICE]: submitted() });
  fresh(user);
  const html = onScreen(user, 'prove');
  const card = section(html, 'its10-prove-it');
  assert.match(html, /<li><a href="#\/program\/it-support\/module\/2">Module 2<\/a><\/li>\s*<li><span aria-current="page">2\.11<\/span>/, 'breadcrumb … › Module 2 › 2.11');
  assert.match(card, /Prove It · Graded by Your Instructor/);
  assert.match(card, />Assessment Lab<\/h1>/);
  assert.doesNotMatch(card, /About \d+ minutes/, 'no step time on the card (2026-12-20)');
  ['Plan on about 20 minutes.', '6 tickets', 'No coach', 'Before You Start', 'Work alone. Don’t put any course content into an AI tool.',
    'There are no hints and no right/wrong feedback while you work.', 'Your instructor reviews your work and sets your grade.',
    'Once you submit, Module 3 opens, even before it’s graded.', 'If your result is under 70%, your instructor will ask you to review and redo it.'].forEach((text) => assert.ok(card.includes(esc(text)) || card.includes(text), `the card shows ${text}`));
  // Start opens the simulator exactly as before.
  assert.match(card, /<a class="hdl-continue" data-hdl-prove-launch href="[^"]*\?prove=its-10&amp;student=[^"]*" target="_blank" rel="opener">[\s\S]*?Start Prove It<\/a>/);
  assert.match(card, /<a class="hdl-back" href="#\/program\/it-support\/module\/2">Not Yet<\/a>/);
  // The ticket count is the simulator's Prove It set.
  const data = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-data.js'), 'utf8');
  const set = data.slice(data.indexOf("title: 'Assessment Lab'"));
  assert.equal((set.slice(0, set.indexOf('\n    ],')).match(/^ {6}\{ id: '/gm) || []).length, 6, 'the its-10 Prove It set has 6 tickets');

  // The old guided-lab line is gone: the open screen offers Start.
  assert.match(card, /Start Prove It/);
  assert.doesNotMatch(card, /the guided lab, first/);
  // Submitted: nothing left to open, no instructions, the status line.
  const proved = hdUser({ [PROVE]: submitted() });
  fresh(proved);
  const sent = section(onScreen(proved, 'prove'), 'its10-prove-it');
  assert.doesNotMatch(sent, /\?prove=|Before You Start|Not Yet/, 'a submitted Prove It opens nothing');
  assert.match(statusLine(sent, PROVE), /waiting for instructor review/);
  // Returned: Reopen, and the redo notice.
  const back = hdUser({ [PROVE]: { ...submitted(), redoRequested: true } });
  fresh(back);
  const returned = section(onScreen(back, 'prove'), 'its10-prove-it');
  assert.match(returned, /\?prove=its-10[\s\S]*Reopen the Prove It/);
  assert.match(returned, /Returned for revision/);
  // Passed: the score and feedback link, nothing to start.
  const passed = hdUser({ [PROVE]: { ...submitted(), reviewedAt: '2026-11-20T15:00:00Z' } });
  fresh(passed);
  const done = section(onScreen(passed, 'prove'), 'its10-prove-it');
  assert.match(done, /See your score and feedback/);
  assert.doesNotMatch(done, /\?prove=/);
}

/* -------------------------------------------------------- knowledge check */

function testKnowledgeCheckData() {
  const check = copy(run('ITS10_CHECK'));
  assert.equal(check.questions.length, 5);
  assert.equal(run('ITS10_CHECK_PASS_TENTHS'), 7, 'the pass mark stays 70%');
  check.questions.forEach((q, i) => {
    assert.equal(q.choices.length, 4, `question ${i + 1} has four choices`);
    assert.equal(q.ifWrong[q.answer], null, `question ${i + 1}: no If wrong line on the answer`);
    q.choices.forEach((_, c) => { if (c !== q.answer) assert.ok(q.ifWrong[c], `question ${i + 1} choice ${c}: an If wrong line`); });
    assert.ok(q.why, `question ${i + 1}: a Why line`);
    // A wrong-answer explanation never names the right answer.
    q.ifWrong.forEach((line) => assert.ok(!line || !line.toLowerCase().includes(q.choices[q.answer].toLowerCase()), `question ${i + 1}: "${line}" names the answer`));
  });
  assert.equal(check.questions[3].ifWrong[2], 'Waiting on a vendor doesn’t pause Northstar’s clock.');
  assert.equal(check.questions[4].ifWrong[3], 'P4 would need a lower urgency than a deadline in an hour.');
  // Older saves can hold several picks on a question: the first is the answer.
  const read = run('M2.readSavedPicks');
  const right = check.questions.map((q) => q.answer);
  const wrong = (i) => (right[i] + 1) % 4;
  assert.deepEqual(copy(read({ checkPicks: { 0: [wrong(0), right[0]], 1: [right[1]], 2: [right[2]], 3: [right[3]], 4: [right[4]] } })).answers[0], wrong(0));
  assert.equal(read({ checkPicks: { 0: [wrong(0), right[0]], 1: [wrong(1), right[1]], 2: [right[2]], 3: [right[3]], 4: [right[4]] } }), null, 'first picks below 70% are not a pass');
  assert.equal(read({ checkPicks: { 0: [9] } }), null, 'a damaged save is ignored');
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
const flushSaves = async () => { LabRuntime.flushAllCaseStateWrites(); await settle(); };

// Answers every question (one choice each) and submits.
function sitCheck(choices) {
  const act = run('M2.checkAction');
  act('start');
  choices.forEach((choice, i) => { run('M2.checkChoose')(choice); act(i < choices.length - 1 ? 'next' : 'submit'); });
}
const resultCards = (html) => html.split('<li class="hdl-result ').slice(1).map((card) => card.slice(0, card.indexOf('</li>')));

async function testKnowledgeCheck() {
  const user = hdUser();
  fresh(user);
  const check = copy(run('ITS10_CHECK'));
  const right = check.questions.map((q) => q.answer);
  const wrong = (i) => (right[i] + 1) % 4;
  const act = run('M2.checkAction');
  const screen = () => onScreen(user, 'check');

  // Intro: the title, the AI box and Start, nothing else.
  let html = screen();
  assert.match(html, /<span aria-current="page">2\.7<\/span>/);
  assert.match(html, />2\.7 · Knowledge Check<\/h1>/);
  assert.match(html, /Answer without the assistance of AI\. No AI tools for knowledge checks\./);
  assert.match(html, /data-hdl-quiz="start"[^>]*>Start</);
  assert.doesNotMatch(html, /not graded|first answer|Question 1 of 5/i);

  // A question: a radio group, Next locked until a pick, no feedback after it.
  act('start');
  html = screen();
  assert.match(html, /Question 1 of 5/);
  assert.match(html, /role="radiogroup"/);
  assert.equal((html.match(/role="radio"/g) || []).length, 4);
  assert.match(html, /data-hdl-quiz="next"[^>]*disabled/);
  run('M2.checkChoose')(wrong(0));
  html = screen();
  assert.match(html, /aria-checked="true"/);
  assert.doesNotMatch(html, /data-hdl-quiz="next"[^>]*disabled/);
  assert.doesNotMatch(html, /Correct|Incorrect|Not quite/);
  assert.ok(!html.includes(esc(check.questions[0].ifWrong[wrong(0)])) && !html.includes(esc(check.questions[0].why)), 'no explanation while answering');
  // The answer can change until Submit; the last button is Submit.
  run('M2.checkChoose')(right[0]);
  assert.equal((screen().match(/aria-checked="true"/g) || []).length, 1);
  [1, 2, 3].forEach(() => act('next'));
  assert.equal(run('M2.checks.check.at'), 1, 'Next waits for a pick');

  // 3 of 5: results, no save, Retake and Review Lessons.
  sitCheck([wrong(0), wrong(1), right[2], right[3], right[4]]);
  html = screen();
  assert.match(html, />60%</);
  assert.match(html, /3 of 5 correct/);
  assert.match(html, /You need 70%\. Review the lessons, then retake it\./);
  assert.doesNotMatch(html, /CONGRATULATIONS|Next: 2\.8/);
  assert.match(html, /<a class="hdl-continue" href="#\/program\/it-support\/module\/2"[^>]*>Review Lessons<\/a>/);
  assert.match(html, /Retake the Check/);
  const cards = resultCards(html);
  assert.equal(cards.length, 5, 'all five results at once');
  [0, 1].forEach((i) => {
    assert.match(cards[i], /Incorrect/);
    assert.ok(cards[i].includes(esc(check.questions[i].ifWrong[wrong(i)])), `question ${i + 1} explains the wrong choice`);
    assert.ok(!cards[i].includes(`<strong>${esc(check.questions[i].choices[right[i]])}</strong>`) && !cards[i].includes(esc(check.questions[i].why)), `question ${i + 1} never shows the right answer`);
  });
  assert.match(cards[2], /Correct/);
  assert.ok(cards[2].includes(esc(check.questions[2].why)));
  assert.notEqual(LabRuntime.load('its10-page-v1', user, {}).checkCompleted, true, 'a fail saves nothing');
  assert.equal(homeRow(page().view(user, HD), 'its10-checks').ticked, false);

  // Retake, 4 of 5: CONGRATULATIONS, Saving… until the account confirms, then Done.
  act('retake');
  assert.equal(run('M2.checks.check.at'), 0, 'a retake starts at Question 1');
  assert.doesNotMatch(screen(), /aria-checked="true"/, 'a retake clears the answers');
  sitCheck([wrong(0), right[1], right[2], right[3], right[4]]);
  html = screen();
  assert.match(html, />80%</);
  assert.match(html, /CONGRATULATIONS!/);
  assert.match(html, /Saving…/);
  assert.equal(homeRow(page().view(user, HD), 'its10-checks').ticked, false, 'not Done while it saves');
  await flushSaves();
  html = screen();
  assert.match(html, /Saved\. 2\.7 counts as done on Module 2 Home/);
  assert.match(html, /Retake the Check/, 'one wrong answer: Retake still offered');
  assert.match(html, /Next: 2\.8 · A\+ Check/);
  assert.doesNotMatch(html, /Review Lessons/);
  const saved = LabRuntime.load('its10-page-v1', user, {});
  assert.equal(saved.checkCompleted, true);
  assert.ok(saved.checkCompletedAt);
  assert.deepEqual(copy(saved.checkPicks), { 0: [wrong(0)], 1: [right[1]], 2: [right[2]], 3: [right[3]], 4: [right[4]] }, 'only the answers are saved');
  assert.deepEqual([saved.score, saved.bestScore], [0, 0], 'no score saved');
  assert.equal(homeRow(page().view(user, HD), 'its10-checks').ticked, true);

  // After Retake the screen never says done; Home still does. A lower result saves nothing.
  act('retake');
  html = screen();
  assert.doesNotMatch(html, /Saved\.|CONGRATULATIONS|complete/i);
  assert.equal(homeRow(page().view(user, HD), 'its10-checks').ticked, true, 'the earlier pass still counts');
  sitCheck(right.map((_, i) => wrong(i)));
  await flushSaves();
  assert.match(screen(), /Your earlier pass still counts on Module 2 Home/);
  assert.deepEqual(copy(LabRuntime.load('its10-page-v1', user, {}).checkPicks)[0], [wrong(0)], 'a lower retake never undoes the saved pass');

  // 5 of 5: no Retake.
  sitCheck(right);
  await flushSaves();
  html = screen();
  assert.match(html, />100%</);
  assert.doesNotMatch(html, /Retake the Check/);

  // A reload (another student, then this one again) opens on the saved result.
  const other = hdUser();
  other.userId = 'user-m02page-reload';
  other.email = 'm02page-reload@test.invalid';
  page().view(other, HD);
  assert.equal(run('M2.checks.check.at'), 'intro', 'another student starts fresh');
  page().view(user, HD);
  assert.equal(run('M2.checks.check.at'), 'results');
  assert.match(screen(), />100%</);
}

async function testKnowledgeCheckSaveEdges() {
  const check = copy(run('ITS10_CHECK'));
  const right = check.questions.map((q) => q.answer);
  // A save the account refuses: the results stay, nothing says Done, Try Again shows.
  const failing = hdUser();
  failing.userId = 'user-m02page-edge2';
  fresh(failing);
  page().view(failing, HD);
  const realPersist = ctx.persistModuleCaseState;
  ctx.persistModuleCaseState = async () => false;
  try {
    sitCheck(right);
    await flushSaves();
    const html = onScreen(failing, 'check');
    assert.equal(LabRuntime.load('its10-page-v1', failing, {}).checkCompleted, false, 'a refused save takes the tick off');
    assert.match(html, /Your result didn’t save, so 2\.7 is not marked done yet/);
    assert.match(html, /data-hdl-quiz="retry"/);
    assert.match(html, />100%</, 'the results stay on screen');
    assert.doesNotMatch(html, /Saved\.|Next: 2\.8/);
    assert.equal(homeRow(page().view(failing, HD), 'its10-checks').ticked, false);
  } finally {
    ctx.persistModuleCaseState = realPersist;
  }
  // Try Again saves it.
  run('M2.checkAction')('retry');
  await flushSaves();
  assert.equal(LabRuntime.load('its10-page-v1', failing, {}).checkCompleted, true);
  assert.match(onScreen(failing, 'check'), /Saved\. 2\.7 counts as done/);
  // A passing retake that fails to save says the earlier pass still counts.
  ctx.persistModuleCaseState = async () => false;
  try {
    sitCheck(right.map((answer, i) => (i === 4 ? (answer + 1) % 4 : answer)));
    await flushSaves();
    const html = onScreen(failing, 'check');
    assert.match(html, /This result didn’t save\. Your earlier pass still counts on Module 2 Home\. Try again\./);
    assert.equal(LabRuntime.load('its10-page-v1', failing, {}).checkCompleted, true, 'the earlier pass is kept');
    assert.equal(homeRow(page().view(failing, HD), 'its10-checks').ticked, true);
  } finally {
    ctx.persistModuleCaseState = realPersist;
  }
}

// A reload before the debounced save landed: this browser holds a pass the
// server never confirmed. It shows the answers and "Saving…", not Done, until
// the resend lands; a failed resend shows Try Again. A pass the server already
// holds shows Saved and Done at once.
async function testCheckReloadBeforeSave() {
  const check = copy(run('ITS10_CHECK'));
  const right = check.questions.map((q) => q.answer);
  const STATE = 'its10-page-v1';
  const serverRow = (extra = {}) => ({ labId: STATE, checkCompleted: false, checkCompletedAt: null, checkPicks: null, consoleStarted: false, consoleCompleted: false, savedAt: '2026-12-01T09:00:00.000Z', ...extra });
  const pass = { checkCompleted: true, checkCompletedAt: '2026-12-02T09:00:00.000Z', checkPicks: Object.fromEntries(right.map((answer, i) => [i, [answer]])) };
  // The page as a reload finds it: the server's row, and this browser's newer copy.
  function reload(name, server, local, unsynced) {
    const user = hdUser();
    user.userId = `user-m02page-${name}`;
    user.email = `m02page-${name}@test.invalid`;
    user.remoteCaseState = { 'its-10': { [STATE]: server } };
    fresh(user);
    run('M2.loadedFor = null');
    const savedAt = '2026-12-02T09:00:01.000Z';
    if (local) LabRuntime.save(STATE, user, { anonymousStudentId: LabRuntime.anonymousStudentId(user), ...serverRow(), ...local, savedAt });
    if (unsynced) ctx.localStorage.setItem(`${LabRuntime.storageKey(STATE, user)}.unsynced`, savedAt);
    return user;
  }

  // Unsynced pass: the answers, "Saving…", not Done; then Done once the server confirms.
  let user = reload('reload-pass', serverRow(), pass, true);
  assert.equal(LabRuntime.isCaseStateUnsynced(STATE, user), true);
  let html = onScreen(user, 'check');
  assert.match(html, />100%</, 'the answers show');
  assert.match(html, /<p class="hdl-quiz-save" role="status">Saving…<\/p>/, 'Saving…, not Saved');
  assert.doesNotMatch(html, /Saved\. 2\.7 counts as done|Next: 2\.8/);
  assert.equal(homeRow(page().view(user, HD), 'its10-checks').ticked, false, 'not Done while it resends');
  await flushSaves();
  html = onScreen(user, 'check');
  assert.match(html, /Saved\. 2\.7 counts as done on Module 2 Home/, 'Done once the server confirms');
  assert.equal(homeRow(page().view(user, HD), 'its10-checks').ticked, true);

  // A pass the server holds: Saved and Done at once, also with an unsynced marker for another field.
  user = reload('server-pass', serverRow(pass), { ...pass, consoleStarted: true }, true);
  html = onScreen(user, 'check');
  assert.match(html, /Saved\. 2\.7 counts as done on Module 2 Home/, 'a confirmed pass is Saved at once');
  assert.equal(homeRow(page().view(user, HD), 'its10-checks').ticked, true);
  await flushSaves();

  // The resend fails: Try Again, not Done, and the saved pass is taken back off.
  user = reload('reload-fail', serverRow(), pass, true);
  const realPersist = ctx.persistModuleCaseState;
  ctx.persistModuleCaseState = async () => false;
  try {
    onScreen(user, 'check');
    await flushSaves();
    html = onScreen(user, 'check');
    assert.match(html, /Your result didn’t save, so 2\.7 is not marked done yet\. Try again\./);
    assert.match(html, /data-hdl-quiz="retry"/);
    assert.equal(homeRow(page().view(user, HD), 'its10-checks').ticked, false);
    assert.equal(LabRuntime.load(STATE, user, {}).checkCompleted, false, 'back to the server’s state');
  } finally {
    ctx.persistModuleCaseState = realPersist;
  }
  run('M2.checkAction')('retry');
  await flushSaves();
  assert.match(onScreen(user, 'check'), /Saved\. 2\.7 counts as done/, 'Try Again saves it');

  // A reload while the save is in flight cancels it: that is not a failed
  // save. The pass stays in this browser, unsynced, and the next load resends it.
  user = reload('reload-cancel', serverRow(), null, false);
  page().view(user, HD);
  ctx.persistModuleCaseState = async () => { run('M2.leaving = true'); throw new Error('cancelled by the reload'); };
  try {
    sitCheck(right);
    await flushSaves();
    assert.equal(LabRuntime.load(STATE, user, {}).checkCompleted, true, 'the pass stays in this browser');
    assert.equal(LabRuntime.isCaseStateUnsynced(STATE, user), true, 'marked unsynced for the next load');
  } finally {
    ctx.persistModuleCaseState = realPersist;
    // The real page is gone by now: drop what it held back.
    run('M2.leaving = false; M2.held.length = 0');
  }
  // The reload signs in with a fresh profile: the server still holds the old row.
  user.remoteCaseState = { 'its-10': { [STATE]: serverRow() } };
  run('M2.loadedFor = null');
  html = onScreen(user, 'check');
  assert.match(html, /<p class="hdl-quiz-save" role="status">Saving…<\/p>/, 'the next load resends it');
  await flushSaves();
  assert.match(onScreen(user, 'check'), /Saved\. 2\.7 counts as done/);

  // A beforeunload that doesn't leave (a download link): a failed save is
  // held back, then settled once the page stays, so Try Again shows.
  user = reload('leave-stay', serverRow(), null, false);
  page().view(user, HD);
  ctx.persistModuleCaseState = async () => { run('M2.leaving = true'); return false; };
  try {
    sitCheck(right);
    await flushSaves();
    assert.equal(run('M2.held.length'), 1, 'the failure waits while the page may be closing');
  } finally {
    ctx.persistModuleCaseState = realPersist;
  }
  run('M2.leaving = false; M2.held.splice(0).forEach((settle) => settle())'); // what the 3-second timer does
  html = onScreen(user, 'check');
  assert.match(html, /Your result didn’t save, so 2\.7 is not marked done yet\. Try again\./);
  assert.match(html, /data-hdl-quiz="retry"/);

  // The same, but a redraw meanwhile reads the server's older row and sends
  // this browser's pass again, which saves: the held failure must not undo it.
  user = reload('leave-resent', serverRow(), null, false);
  page().view(user, HD);
  ctx.persistModuleCaseState = async () => { run('M2.leaving = true'); return false; };
  try {
    sitCheck(right);
    await flushSaves();
    assert.equal(run('M2.held.length'), 1);
  } finally {
    ctx.persistModuleCaseState = realPersist;
  }
  user.remoteCaseState = { 'its-10': { [STATE]: serverRow() } };
  page().view(user, HD);
  await flushSaves();
  assert.equal(LabRuntime.isCaseStateUnsynced(STATE, user), false, 'the redraw’s resend saved the pass');
  run('M2.leaving = false; M2.held.splice(0).forEach((settle) => settle())');
  html = onScreen(user, 'check');
  assert.match(html, /Saved\. 2\.7 counts as done/, 'the held failure doesn’t undo the saved pass');
  assert.equal(LabRuntime.load(STATE, user, {}).checkCompleted, true);
}

/* --------------------------------------------------------------- A+ Check */

async function testAplusCheck() {
  const check = copy(run('ITS10_APLUS_CHECK'));
  assert.equal(check.title, 'A+ Check: Documentation and Support Systems');
  assert.equal(check.questions.length, 12);
  check.questions.forEach((q, i) => {
    assert.equal(q.choices.length, 4, `question ${i + 1} has four choices`);
    assert.ok(q.why, `question ${i + 1}: a Why line`);
    q.ifWrong.forEach((line, c) => assert.equal(Boolean(line), c !== q.answer, `question ${i + 1} choice ${c}: an If wrong line only on a wrong choice`));
    q.ifWrong.forEach((line) => assert.ok(!line || !line.toLowerCase().includes(q.choices[q.answer].toLowerCase()), `question ${i + 1}: "${line}" names the answer`));
  });
  const right = check.questions.map((q) => q.answer);
  const misses = (n) => right.map((answer, i) => (i < n ? (answer + 1) % 4 : answer));
  const user = hdUser();
  user.userId = 'user-m02page-aplus';
  user.email = 'm02page-aplus@test.invalid';
  fresh(user);
  page().view(user, HD);
  const act = run("M2.checkAction");
  const sit = (choices) => {
    run("M2.screen = 'aplus'");
    act('start', 'aplus');
    choices.forEach((choice, i) => { run('M2.checkChoose')(choice, 'aplus'); act(i < choices.length - 1 ? 'next' : 'submit', 'aplus'); });
    run('M2.screen = null');
  };
  assert.match(onScreen(user, 'aplus'), />2\.8 · A\+ Check: Documentation and Support Systems<\/h1>/);

  // 8 of 12 is below 70%: nothing saved.
  sit(misses(4));
  await flushSaves();
  assert.notEqual(LabRuntime.load('its10-page-v1', user, {}).aplusCore2CheckCompleted, true);
  // 9 of 12 passes, and saves its own flag, not the Knowledge Check's.
  act('retake', 'aplus');
  sit(misses(3));
  await flushSaves();
  const saved = LabRuntime.load('its10-page-v1', user, {});
  assert.equal(saved.aplusCore2CheckCompleted, true);
  assert.notEqual(saved.checkCompleted, true);
  assert.equal(homeRow(page().view(user, HD), 'its10-aplus-check').ticked, true);
  assert.equal(homeRow(page().view(user, HD), 'its10-checks').ticked, false);
  // A lower retake keeps the pass.
  act('retake', 'aplus');
  sit(misses(12));
  await flushSaves();
  assert.equal(LabRuntime.load('its10-page-v1', user, {}).aplusCore2CheckCompleted, true);
}

/* ---------------------------------------------------------- Lab 2.9 save */

// Part B (2026-12-28): HD-2276 with every result, the request still open.
const partBWork = () => ({ id: 'HD-2276', status: 'New', console: {
  classification: { ci: 'NS-LT-0468' }, comments: 1, noteMissing: [],
  assets: { opened: ['NS-LT-0468'], records: [{ id: 'NS-LT-0468', assignedTo: 'Jada Whitcomb', status: 'In use', location: 'Customer Service, floor 4' }], stock: [{ item: 'USB headset', from: 3, to: 2 }], licenses: [{ name: 'Customer Service phone app', assigned: ['Jada Whitcomb'], released: [] }] },
  checklist: { opened: true, ticked: ['laptop'], notes: { accessories: 'Dock on order.' } },
  purchase: { number: 'RITM0010168', catalog: 'Hardware purchase', item: 'docking station', quantity: 1, approver: 'Celia Morales', approval: 'Requested' },
  tasks: [{ group: 'Desktop Support (Tier 2)', kb: 'KB-0125', fields: { server: 'phones.northstar.example', site: 'HQ-01', queue: 'Customer Service – General' } }],
} });
const finishedWork = (status = 'Resolved', kbDraft = 'Review', partB = partBWork()) => ({ version: 1, tickets: [
  { id: 'HD-2158', status: 'Escalated', console: { matrix: { impact: '1', urgency: '1', priority: 'P1' } } },
  { id: 'HD-2162', status, console: { matrix: { impact: '3', urgency: '2', priority: 'P4' }, kbDraft } },
  ...(partB ? [partB] : []),
] });
// Part B with one result undone at a time.
const PART_B_UNDONE = [
  (t) => { t.console.assets.records = []; },
  (t) => { t.console.classification.ci = 'NS-LT-0467'; },
  (t) => { t.console.assets.stock = []; },
  (t) => { t.console.purchase = null; },
  (t) => { t.console.assets.licenses = []; },
  (t) => { t.console.tasks[0].fields.site = ''; },
  (t) => { t.console.checklist.ticked = []; },
  (t) => { t.console.checklist.notes = {}; },
  (t) => { t.console.noteMissing = ['Next action']; },
  (t) => { t.console.comments = 0; },
  (t) => { t.status = 'Resolved'; },
].map((undo) => { const ticket = partBWork(); undo(ticket); return ticket; });
const coachMessage = (source, work, student = studentOf(signedIn)) => ({ data: { type: 'mnt-coach-complete', id: 'hd-m10', nonce: 'c-1', student, work }, origin: SIM, source });

async function testGuidedLabSave() {
  // Unfinished work: nothing saved, the simulator hears why.
  for (const work of [finishedWork('On Hold'), finishedWork('Resolved', ''), { version: 1, tickets: [] },
    finishedWork('Resolved', 'Review', null), ...PART_B_UNDONE.map((ticket) => finishedWork('Resolved', 'Review', ticket))]) {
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

  // Finished work: one Lab 2.9 attempt with the work, then the page shows it.
  user = hdUser();
  fresh(user);
  page().view(user, HD);
  catcher = replyCatcher();
  await page().onMessage(coachMessage(catcher.source, finishedWork()));
  assert.equal(inserts(GUIDED).length, 1);
  assert.equal(inserts().length, 1, 'only Lab 2.9');
  assert.equal(copy(inserts(GUIDED)[0].payload).result.work.tickets.find((t) => t.id === 'HD-2162').console.kbDraft, 'Review');
  const saved = copy(inserts(GUIDED)[0].payload).result;
  assert.deepEqual(saved.parts, ['HD-2162', 'HD-2276']);
  const partB = saved.work.tickets.find((t) => t.id === 'HD-2276').console;
  assert.deepEqual([partB.assets.stock, partB.checklist.ticked, partB.tasks[0].fields.site, partB.purchase.approver], [[{ item: 'USB headset', from: 3, to: 2 }], ['laptop'], 'HQ-01', 'Celia Morales']);
  // Older work keeps its shape: no asset keys on a ticket that sent none.
  assert.ok(!['assets', 'checklist', 'purchase', 'tasks'].some((key) => key in saved.work.tickets.find((t) => t.id === 'HD-2162').console));
  assert.deepEqual(catcher.replies.map((r) => r.data.saved), [true]);
  // Practice It since 2026-11-20: complete once saved, no review wait.
  assert.match(statusLine(page().view(user, HD), GUIDED), /^Lab 2\.9: Complete/);
}

/* --------------------------------------------------------- Lab 2.10 save */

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
  assert.deepEqual(row.result, { source: 'mnt-practice-complete', practiceSet: 'its-10', tickets: TICKETS, parts: TICKETS }, 'completion and ticket ids only');
  assert.deepEqual(replies, [{ data: { type: 'mnt-practice-received', id: 'its-10', nonce: 'p-1', saved: true }, origin: SIM }]);
  let html = page().view(user, HD);
  assert.equal(statusLine(html, PRACTICE), `Lab 2.10: Complete · ${DAY}`);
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
  assert.equal(statusLine(html, PRACTICE), 'Finish all seven tickets.');
}

/* ------------------------------------------------------ instructor sheets */

function testInstructorSheets() {
  const sheet = run('AdminSubmissionSheet');
  assert.ok(sheet.has({ lab_key: PRACTICE }), 'Lab 2.10 has a sheet');
  const html = sheet.render({ id: 'm02p-1', lab_key: PRACTICE, track_code: 'HDESK', student_id: 'synthetic', score: null, pass_threshold: 70, completed_at: '2026-11-19T15:00:00Z', result: { source: 'mnt-practice-complete', practiceSet: 'its-10', tickets: TICKETS } });
  assert.match(html, /Module 2 · Lab 2\.10 · Practice Tickets/);
  assert.match(html, /HD-2155, HD-2156, HD-2157, HD-2277, HD-2278, HD-2279, HD-2280/);
  assert.match(html, /No: Practice It, no score and no answers saved/);
  assert.doesNotMatch(html, /Module 1 Prove It/);
  assert.equal(copy(run('adminGradingLabMeta')({ lab_key: PRACTICE, track_code: 'HDESK' })).kind, 'PRACTICE IT');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: PRACTICE, track_code: 'HDESK' }), false, 'Lab 2.10 is never in the review queue');
  const guided = sheet.render({ id: 'm02g-1', lab_key: GUIDED, track_code: 'HDESK', student_id: 'synthetic', score: null, pass_threshold: 70, completed_at: '2026-11-19T15:00:00Z', result: { source: 'mnt-coach-complete', work: { version: 1, tickets: [] } } });
  assert.match(guided, /Module 2 · Lab 2\.9 · Guided Lab: Queue Shift/);
  // The Prove It's staff label comes from the catalogue title (2026-12-20): Assessment Lab, Module 2 with no leading zero.
  const proveMeta = copy(run('adminGradingLabMeta')({ lab_key: PROVE, track_code: 'HDESK' }));
  assert.equal(proveMeta.labTitle, 'Assessment Lab');
  assert.match(proveMeta.moduleLabel, /^Module 2 · /);
}

// 2026-12-04: Lab 2.9 step 4 must not scroll the page when the Luis ticket opens,
// or the ticket title and the coach heading leave the screen.
function testStepFourKeepsPageInPlace() {
  const coaches = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-coaches.js'), 'utf8');
  const step = coaches.slice(coaches.indexOf("title: 'Link Two Tickets, Rewrite the Weak One'") - 400, coaches.indexOf("title: 'Link Two Tickets, Rewrite the Weak One'"));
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
  const tests = [testCatalogue, testPageContent, testLabCardsAndRail, testProveScreen, testHome, testModuleListAfterSubmit, testRedrawKeepsScroll, testKnowledgeCheckData, testKnowledgeCheck, testKnowledgeCheckSaveEdges, testCheckReloadBeforeSave, testAplusCheck, testGuidedLabSave, testPracticeSave, testInstructorSheets, testStepFourKeepsPageInPlace];
  for (const test of tests) await test();
  console.log(`hdesk-m02-page: ${tests.length} tests passed`);
})().catch((error) => { console.error(error); process.exit(1); });
