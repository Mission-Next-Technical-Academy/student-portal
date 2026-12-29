// Help Desk Module 3 (key its-11) course page, portal/it-support-module-11.js,
// on the shared Help Desk Learn It engine (it-support-learn-engine.js), as
// Modules 2 and 5:
//
//   - The catalogue: Lab 3.8 (25 min), Lab 3.9 (20 min, Practice It) and the
//     Prove It (30 min) from the old 75-minute lab; 210 minutes in all,
//     ITHD-101.2. Since the Prove It part (2026-11-22) the Prove It gates
//     Module 3, and Labs 3.8 and 3.9 are Practice It.
//   - Module Home: shown as Module 3 in week 2; five lessons (3.1 to 3.5)
//     from two filed lesson keys; counts from the step list; no minutes; each
//     reading's done mark on its own row. The lessons show three diagrams and
//     the added sentences; no "Module 11".
//   - The diagrams fit their boxes at the engine's text sizes.
//   - The Knowledge Check (3.6, its own screen): four questions, no feedback
//     until Submit; 2 of 4 fails and shows no right answer; 3 of 4 saves
//     "complete" with the answers once confirmed; a lower retake, or a pass
//     saved before the move to the engine, keeps the pass; a failed save keeps
//     the results.
//   - The A+ Check (3.7, 2026-12-28): twelve questions, pass at 9, saved apart
//     from the Knowledge Check.
//   - The Prove It instructions screen (3.10) opens the simulator shift
//     (?prove=its-11), in its not started, submitted and returned states.
//   - Lab 3.8: the coach's Finish saves an attempt only for finished work, both
//     the call and the desk visit.
//   - Lab 3.9: the practice set's message saves one completion record.
//   - The instructor sheets: the new lab labels and the Lab 3.9 sheet.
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
// Module 3's page memory and player live in the shared Help Desk engine.
run("var M3 = HdeskLearn.get('its-11')");
ctx.render = () => {};
let signedIn = null;
ctx.currentUser = async () => signedIn;

const SIM = new URL(run('SIM_ORIGIN')).origin;
const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const page = () => run(`MODULE_LABS['it-support/3']`);
const studentOf = (user) => LabRuntime.anonymousStudentId(user);
const copy = (value) => JSON.parse(JSON.stringify(value));
const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const STATE_ID = 'its11-page-v1';
const GUIDED = 'lab-its-11-handoff-documentation';
const PRACTICE = 'lab-its-11-practice-tickets';
const PROVE = 'lab-its-11-prove-it';
const TICKETS = ['HD-2165', 'HD-2166', 'HD-2167', 'HD-2289', 'HD-2290'];
const DAY = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

function hdUser(attempts = {}, name = 'm03page') {
  return {
    userId: `user-${name}`, email: `${name}@test.invalid`, trackCode: 'HDESK',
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
  run('M3.loadedFor = null; M3.screen = null; M3.player = null');
  signedIn = user;
}
const inserts = (labKey) => ctx.supabaseCalls.filter((c) => c.table === 'lab_attempts' && c.op === 'insert' && (!labKey || c.payload.lab_key === labKey));
function replyCatcher() {
  const replies = [];
  return { replies, source: { postMessage: (data, origin) => replies.push(copy({ data, origin })) } };
}
async function quiet(fn) {
  const original = ctx.console.error;
  ctx.console.error = () => {};
  try { return await fn(); } finally { ctx.console.error = original; }
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
const flushSaves = async () => { LabRuntime.flushAllCaseStateWrites(); await settle(); };
function statusLine(html, labKey) {
  const match = new RegExp(`data-its-lab-status="${labKey}"[^>]*>[\\s\\S]*?<span>([\\s\\S]*?)</span>`).exec(html);
  assert.ok(match, `a status line for ${labKey}`);
  return match[1];
}
// A step's row in Module Home's step groups (which replaced the rail).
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
const submitted = (at = '2026-11-22T15:00:00Z') => ({ completedAt: at, reviewedAt: null, redoRequested: false, supersededAt: null });
// A screen as the student sees it: 3.6 ('check'), 3.7 ('aplus') or 3.10 ('prove').
function onScreen(user, name) {
  page().view(user, HD);
  run(`M3.screen = '${name}'`);
  const html = page().view(user, HD);
  run('M3.screen = null');
  return html;
}
// Every lesson page, drawn in turn, with the explorers open on a row, so the
// text the clicks show is there.
function allPages() {
  run("M3.ui = { 'labels-current': '3', labels: ['3'], 'groups-current': '5', groups: ['5'], 'jargon-current': '0', jargon: ['0'] }");
  const html = [1, 2, 3, 4, 5].flatMap((reading) => run(`ITS11_PLAYER[${reading}]`).map((_, i) => {
    run(`M3.player = { reading: ${reading}, page: ${i} }`);
    return run('M3.playerHtml')(HD);
  })).join('');
  run('M3.player = null; M3.ui = {}');
  return html;
}
// Answers every question (one choice each) and submits.
function sitCheck(choices) {
  const act = run('M3.checkAction');
  act('start');
  choices.forEach((choice, i) => { run('M3.checkChoose')(choice); act(i < choices.length - 1 ? 'next' : 'submit'); });
}
const resultCards = (html) => html.split('<li class="hdl-result ').slice(1).map((card) => card.slice(0, card.indexOf('</li>')));

/* ------------------------------------------------------------ catalogue */

function testCatalogue() {
  const m = HD.modules['its-11'];
  assert.deepEqual([m.number, m.week, m.durationMinutes, m.lessons, m.labs], [3, 2, 210, 2, 3]);
  assert.equal(m.title, 'Customer Service, Documentation & Escalation', 'the filed title');
  assert.deepEqual(copy(m.curriculumItems.map((item) => [item.key, item.title, item.durationMinutes])), [
    ['its-11-lesson-01', 'Writing Notes the Next Technician Can Actually Use', 60],
    ['its-11-lesson-02', 'Escalation Triggers, User Updates & Expectation Setting', 75],
  ], 'the filed lesson keys, titles and minutes');
  const labs = copy(run('LABS').filter((l) => l.module === 'its-11'));
  assert.deepEqual(labs.map((l) => [l.key, l.title, l.instructionalMinutes, l.phase || null]), [
    [GUIDED, 'Lab 3.8 · Guided Lab: a frustrated caller and a desk visit', 25, 'practice'],
    [PRACTICE, 'Lab 3.9 · Practice tickets', 20, 'practice'],
    [PROVE, 'Module 3 · Prove It: Independent Ticket', 30, null],
  ]);
  labs.forEach((l) => assert.deepEqual(l.parentAllocations.map((a) => [a.code, a.minutes]), [['ITHD-101.2', l.instructionalMinutes]], `${l.key} allocates to ITHD-101.2`));
  const lessons = m.curriculumItems.reduce((sum, item) => sum + item.durationMinutes, 0);
  assert.equal(lessons + labs.reduce((sum, l) => sum + l.instructionalMinutes, 0), 210, 'lessons and labs still total 210');
  assert.doesNotMatch(JSON.stringify(labs), /HD-2113|HD-2124/, 'no lab text names the old tickets');
  assert.doesNotMatch(JSON.stringify(labs), /Lab 3\.[1-7]\b/, 'no lab title keeps the old lab numbers');
}

/* ----------------------------------------------------------------- page */

function testPageContent() {
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  assert.match(html, /class="hdl-shell its11-shell"/);
  assert.match(html, /<p class="hdl-eyebrow">Module 3 · 3 Hours 30 Minutes · Week 2<\/p>/, 'the header shows Module 3, 210 minutes, week 2');
  assert.match(html, />Customer Service, Documentation, and Escalation<\/h1>/);
  assert.doesNotMatch(html, /its01-lesson"|data-its-reading-action|munified-nav|its01-hero|its11-check"|data-its11-answer/, 'the old lesson cards, rail, hero and check are gone');
  assert.doesNotMatch(html, /id="its11-prove-it"|id="its11-checks"|\?prove=/, 'Home has no Prove It or check section: they open as screens');
  const shown = words(html);
  // No old number and no plan label in anything a student sees.
  assert.doesNotMatch(shown, /Module 0?11\b|\b1-C\b|\b3-[ABC]\b|Overview tab/i);
  const labText = run('LABS').filter((l) => l.module === 'its-11').map((l) => `${l.title} ${l.objective} ${l.description}`).join(' ');
  assert.doesNotMatch(`${labText} ${HD.modules['its-11'].summary} ${HD.modules['its-11'].curriculumItems.map((i) => i.objective).join(' ')}`, /Module 0?11\b|\b1-C\b|\b3-[ABC]\b/);

  // Every page together is the reading text a student can see
  // (hdesk-m03-player.test.js checks the block coverage).
  const all = allPages();
  [1, 2, 3, 4, 5].forEach((n) => assert.equal((all.match(new RegExp(`>Learn It · Lesson 3\\.${n}<`, 'g')) || []).length, run(`ITS11_PLAYER[${n}]`).length, `Lesson 3.${n} on each of its pages`));
  assert.doesNotMatch(words(all), /Reading \d|Module 0?11\b/i, 'students see Lesson N.M, never Reading N');
  assert.equal((all.match(/<figure /g) || []).length, 3, 'three diagrams');
  ['CALM: four moves when a caller is stressed', 'Three ways users reach you, one standard', 'Escalating well: decide, hand off, tell the user'].forEach((title) => {
    assert.equal((all.match(new RegExp(`role="img" aria-label="${esc(title)}"`, 'g')) || []).length, 2, `${title}: a wide and a narrow drawing`);
  });
  // Sentences added to the readings (spec section 8.5).
  [
    'You don’t need to know what DHCP or a spooler is yet.',
    'Need the priority matrix or the SLA table? They’re in Module 2, Lesson 2.2.',
    'as you practiced in Lab 1.9 with the caller from the CFO’s office',
    'The exact ask: which team, what you need them to do, by when, and when you told the user they’ll hear back',
    'Security Operations (SOC)',
  ].forEach((text) => assert.ok(all.includes(esc(text)), `the lessons show: ${text}`));
  // No typed command is asked for anywhere in the module.
  assert.doesNotMatch(words(all + html), /Get-[A-Z]\w+|ipconfig|cmdkey/);
  assert.doesNotMatch(words(all), /`/, 'no stray backticks');
  // The file the curriculum check reads: two lessons with the filed titles.
  const source = fs.readFileSync(path.join(ROOT, 'portal/it-support-module-11.js'), 'utf8');
  const pairs = [...source.matchAll(/title:\s*'((?:[^'\\]|\\.)*)',\s*minutes:\s*(\d+)/g)].map((m) => [m[1].replace(/\\'/g, "'"), Number(m[2])]);
  assert.deepEqual(pairs, [['Writing Notes the Next Technician Can Actually Use', 90], ['Escalation Triggers, User Updates & Expectation Setting', 120]]);
}

// Which question narrows the scope (CompTIA 4.7, 2026-12-28): Lesson 3.5 and
// flashcard set s11 say a focused open question, not closed questions.
function testNarrowingQuestionWording() {
  const lesson = fs.readFileSync(path.join(ROOT, 'portal/it-support-module-11.js'), 'utf8');
  const cards = fs.readFileSync(path.join(ROOT, 'portal/it-support-module-11-cards.js'), 'utf8');
  assert.ok(lesson.includes('Narrow it down: a more focused open question first (“What happens when you print from another program?”), then closed questions for single facts.'));
  assert.ok(lesson.includes('If a question asks which kind of question narrows the scope, the exam’s answer is an open-ended one.'));
  assert.ok(cards.includes('Start open, narrow with focused questions, restate, verify.'));
  assert.doesNotMatch(lesson + cards, /narrow with closed questions/i);
}

// No diagram line is wider than the box it sits in (0.56 em a character, the
// estimate the drawing code wraps with) at the engine's sizes for that layout.
function testDiagramsFit() {
  const DG = copy(run('HdeskLearn.DG'));
  for (const key of ['calm', 'channels', 'escalate']) {
    for (const layout of ['wide', 'narrow']) {
      const svg = run(`ITS11_DIAGRAM_DRAW.${key}('${layout}')`);
      const [, w, h] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
      if (layout === 'wide') assert.ok(Number(w) <= 780, `${key} wide: ${w} units wide`);
      else assert.equal(Number(w), 320, `${key} narrow: 320 units wide`);
      const boxes = [...svg.matchAll(/<rect class="its01-dg-box[^"]*" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)].map((m) => m.slice(1).map(Number));
      for (const m of svg.matchAll(/<text class="([^"]+)" x="([\d.]+)" y="([\d.]+)"([^>]*)>([^<]*)</g)) {
        if (m[4].includes('middle') || m[1] === 'its01-dg-num-text') continue;
        const size = m[1] === 'its01-dg-title' ? DG[layout].title : DG[layout].text;
        const [x, y] = [Number(m[2]), Number(m[3])];
        const right = x + m[5].replace(/&[a-z#0-9]+;/g, 'x').length * size * 0.56;
        assert.ok(right <= Number(w) + 1, `${key} ${layout}: "${m[5]}" fits across`);
        assert.ok(y <= Number(h), `${key} ${layout}: "${m[5]}" fits down`);
        // Text inside a box stays inside that box.
        const box = boxes.find(([bx, by, bw, bh]) => x >= bx && x <= bx + bw && y > by && y <= by + bh);
        if (box) assert.ok(right <= box[0] + box[2] + 1, `${key} ${layout}: "${m[5]}" fits its box`);
      }
    }
  }
}

function testLabCards() {
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  const guided = section(html, 'its11-lab-3-1');
  assert.match(guided, /\?coach=hd-m11&amp;restart=1&amp;student=[^"]*&amp;parts=2/, 'Lab 3.8 launches the hd-m11 coach with its desk visit');
  assert.match(guided, /Start Lab 3\.8 walkthrough/);
  assert.match(guided, /Feedback only, no score/);
  assert.match(guided, /Practice: not graded/, 'Lab 3.8 is Practice It');
  assert.doesNotMatch(guided, /instructor reviews/i);
  const practice = section(html, 'its11-practice-tickets');
  assert.match(practice, /\?practice=its-11&amp;student=[^"]*&amp;parts=2#/, 'Lab 3.9 opens practice set its-11 with all five');
  assert.match(practice, /Practice: not graded/);
  // Students first use this control in Lab 3.9: where it is, and when to use it.
  assert.match(words(practice), /a Message another team card, you’ll find it just above Work notes; use it when another team owns the next step and you need their answer or a time\./);
  assert.equal(statusLine(html, PRACTICE), 'Finish all five tickets: resolve each one, or hand it on and set a Follow-up.');
  // One lab count only: from the step list, never itsLabCounterText's line.
  assert.doesNotMatch(html, /Your progress:|Guided labs|Lab progress/);
  ['its11-checks', 'its11-practice-tickets', 'its11-prove-it'].forEach((target) => assert.ok(homeRow(html, target), `${target} is always a link`));
  // Lab 3.8 is Practice It: a saved attempt reads Complete at once, with no instructor review.
  const saved = hdUser({ [GUIDED]: submitted() });
  fresh(saved);
  const savedHtml = page().view(saved, HD);
  assert.match(statusLine(savedHtml, GUIDED), /^Lab 3\.8: Complete · .+$/);
  assert.equal(homeRow(savedHtml, 'its11-lab-3-1').ticked, true);
  assert.doesNotMatch(savedHtml, /waiting for instructor review/);
}

/* ----------------------------------------------------------------- home */

function testHome() {
  const user = hdUser();
  fresh(user);
  let html = page().view(user, HD);
  // The counts come from the step list, not typed numbers.
  const steps = copy(run('ITS11_STEPS'));
  assert.equal(steps.filter((s) => s.reading !== undefined).length, 5, 'five lessons');
  assert.deepEqual(steps.map((s) => s.num), ['3.1', '3.2', '3.3', '3.4', '3.5', '3.6', '3.7', '3.8', '3.9', '3.10']);
  const count = (name) => steps.filter((s) => s.section === name).length;
  assert.deepEqual([count('learn'), count('practice'), count('prove')], [7, 2, 1]);
  assert.match(html, new RegExp(`0/${count('learn')} Done[\\s\\S]*0/${count('practice')} Done[\\s\\S]*0/${count('prove')} Passed`), 'the header boxes count Learn It, Practice It and Prove It');
  assert.match(html, /0 of 10 steps done/);
  assert.doesNotMatch(html, /about \d+ minutes|hours? left|minutes left/, 'no row shows minutes');
  assert.ok(steps.every((s) => s.about === undefined));
  assert.equal(homeRow(html, 'its11-reading-1').look, 'next');
  ['its11-reading-2', 'its11-reading-3', 'its11-reading-4', 'its11-reading-5', 'its11-checks', 'its11-aplus'].forEach((target) => assert.equal(homeRow(html, target).look, 'todo'));
  assert.match(homeRow(html, 'its11-reading-1').text, /3\.1 · Calm People, Plain Words/);
  assert.match(homeRow(html, 'its11-reading-3').text, /3\.3 · Escalating Well and Keeping Users Informed/);
  assert.match(homeRow(html, 'its11-reading-4').text, /3\.4 · Professional Habits/);
  assert.match(homeRow(html, 'its11-reading-5').text, /3\.5 · Clarify, Stay Fair and Follow Through/);
  assert.match(homeRow(html, 'its11-checks').text, /3\.6 · Knowledge Check/);
  assert.match(homeRow(html, 'its11-aplus').text, /3\.7 · A\+ Check/);
  assert.match(homeRow(html, 'its11-lab-3-1').text, /3\.8 · Guided Lab/);
  assert.match(homeRow(html, 'its11-practice-tickets').text, /3\.9 · Practice Tickets/);
  assert.match(homeRow(html, 'its11-prove-it').text, /3\.10 · Assessment Lab/);

  // Each reading's done mark counts on its own: 3.3 done does not make 3.2 done.
  const state = run('itsReadingsState')(user, 'its-11');
  run('LabRuntime').saveCaseState('its-11-readings-v1', 'its-11', user, { ...state, readings: { 'its-11-reading-1': '2026-12-16T12:00:00Z', 'its-11-reading-3': '2026-12-16T12:30:00Z' } });
  html = page().view(user, HD);
  assert.deepEqual(['its11-reading-1', 'its11-reading-2', 'its11-reading-3'].map((target) => homeRow(html, target).look), ['done', 'next', 'done']);
  assert.match(html, /2\/7 Done/);

  // Prove It: waiting is not passed; returned shows Returned; only an approval passes.
  const proveRow = (attempt) => {
    const u = hdUser({ [PROVE]: attempt });
    fresh(u);
    const view = page().view(u, HD);
    return { view, row: homeRow(view, 'its11-prove-it') };
  };
  assert.match(proveRow(submitted()).row.text, /In Review/);
  assert.match(proveRow(submitted()).view, /0\/1 Passed/);
  assert.match(proveRow({ ...submitted(), reviewedAt: '2026-11-25T15:00:00Z', redoRequested: true }).row.text, /Returned/);
  assert.match(proveRow({ ...submitted(), reviewedAt: '2026-11-25T15:00:00Z' }).view, /1\/1 Passed/);
}

/* ------------------------------------------ 3.6, 3.7 and 3.10 screens */

function testProveScreen() {
  // The Prove It opens once both labs are submitted (2026-12-26).
  const user = hdUser({ [GUIDED]: submitted(), [PRACTICE]: submitted() });
  fresh(user);
  const html = onScreen(user, 'prove');
  const card = section(html, 'its11-prove-it');
  assert.match(html, /<li><a href="#\/program\/it-support\/module\/3">Module 3<\/a><\/li>\s*<li><span aria-current="page">3\.10<\/span>/, 'breadcrumb … › Module 3 › 3.10');
  assert.match(card, /Prove It · Graded by Your Instructor/);
  assert.match(card, />Module 3 · Prove It: Independent Ticket<\/h1>/);
  assert.ok(card.includes(esc(run('ITS11_PROVE_SUMMARY'))), 'the old Prove It card text, word for word');
  assert.match(card, /<ul class="hdl-prove-facts"><li>No coach<\/li><\/ul>/, 'no minutes row and no ticket count (the rubric sets none)');
  ['Before You Start', 'Work alone. Don’t put any course content into an AI tool.',
    'There are no hints and no right/wrong feedback while you work.', 'Your instructor reviews your work and sets your grade.',
    'Once you submit, Module 4 opens, even before it’s graded.', 'If your result is under 70%, your instructor will ask you to review and redo it.'].forEach((text) => assert.ok(card.includes(esc(text)), `the card shows ${text}`));
  // Only the Prove It gates Module 3.
  assert.deepEqual(copy(run('moduleRequiredLabKeys')(HD, 'its-11', hdUser())), [PROVE]);
  // Start opens the simulator exactly as before; Not Yet goes back to Module Home.
  assert.match(card, /<a class="hdl-continue" data-hdl-prove-launch href="[^"]*\?prove=its-11&amp;student=[^"]*" target="_blank" rel="opener">[\s\S]*?Start Prove It<\/a>/);
  assert.match(card, /<a class="hdl-back" href="#\/program\/it-support\/module\/3">Not Yet<\/a>/);
  assert.doesNotMatch(card, /Opens soon/);
  assert.match(statusLine(card, PROVE), /Press Submit in the simulator when you finish the ticket\./, 'one ticket, not a queue');
  // Drawing the screen starts nothing.
  assert.equal(inserts().length, 0);

  // The old guided-lab line is gone: the open screen offers Start.
  assert.match(card, /Start Prove It/);
  assert.doesNotMatch(card, /the guided lab, first/);
  // Submitted: nothing left to open, no instructions, the status line.
  const proved = hdUser({ [PROVE]: submitted() });
  fresh(proved);
  const sent = section(onScreen(proved, 'prove'), 'its11-prove-it');
  assert.doesNotMatch(sent, /\?prove=|Before You Start|Not Yet/, 'a submitted Prove It opens nothing');
  assert.match(statusLine(sent, PROVE), /waiting for instructor review/);
  // Returned: Reopen, and the redo notice.
  const back = hdUser({ [PROVE]: { ...submitted(), reviewedAt: '2026-11-25T15:00:00Z', redoRequested: true } });
  fresh(back);
  const returned = section(onScreen(back, 'prove'), 'its11-prove-it');
  assert.match(returned, /\?prove=its-11[\s\S]*Reopen the Prove It/);
  assert.match(returned, /Returned for revision/);
}

function testKnowledgeCheckData() {
  const check = copy(run('ITS11_CHECK'));
  assert.equal(check.title, 'Knowledge Check');
  assert.equal(check.intro, undefined, 'the old intro is gone');
  assert.equal(check.questions.length, 4);
  assert.equal(run('ITS11_CHECK_PASS_TENTHS'), 7, 'the pass mark stays 70%');
  assert.deepEqual(check.questions.map((q) => q.answer), [1, 1, 1, 2]);
  check.questions.forEach((q, i) => {
    assert.equal(q.choices.length, 4, `question ${i + 1} has four choices`);
    assert.equal(q.ifWrong[q.answer], null, `question ${i + 1}: no If wrong line on the answer`);
    q.choices.forEach((_, c) => { if (c !== q.answer) assert.ok(q.ifWrong[c], `question ${i + 1} choice ${c}: an If wrong line`); });
    assert.ok(q.why, `question ${i + 1}: a Why line`);
    assert.doesNotMatch(q.why, /Reading \d/, `question ${i + 1}: Lesson, not Reading`);
    q.ifWrong.forEach((line) => assert.ok(!line || !line.toLowerCase().includes(q.choices[q.answer].toLowerCase()), `question ${i + 1}: "${line}" names the answer`));
  });
  // The reworded If wrong lines.
  assert.equal(check.questions[0].ifWrong[3], 'A stressed caller isn’t a reason to escalate. This call is yours to handle.');
  assert.equal(check.questions[2].ifWrong[0], 'Calling the next team for each ticket slows both teams.');
  assert.equal(check.questions[2].ifWrong[2], 'The kind of record doesn’t decide it.');
  assert.equal(check.questions[2].ifWrong[3], 'There are times when a warm handoff is expected.');
}

async function testKnowledgeCheck() {
  const user = hdUser();
  fresh(user);
  const check = copy(run('ITS11_CHECK'));
  const right = check.questions.map((q) => q.answer);
  const wrong = (i) => (right[i] + 1) % 4;
  const act = run('M3.checkAction');
  const screen = () => onScreen(user, 'check');

  // Intro: the title, the AI box and Start, nothing else.
  let html = screen();
  assert.match(html, /<span aria-current="page">3\.6<\/span>/);
  assert.match(html, />3\.6 · Knowledge Check<\/h1>/);
  assert.match(html, /Answer without the assistance of AI\. No AI tools for knowledge checks\./);
  assert.match(html, /data-hdl-quiz="start"[^>]*>Start</);
  assert.doesNotMatch(html, /not graded|first answer|Question 1 of 4/i);

  // A question: no feedback while answering.
  act('start');
  html = screen();
  assert.match(html, /Question 1 of 4/);
  run('M3.checkChoose')(wrong(0));
  assert.doesNotMatch(screen(), /Correct|Incorrect|Not quite/);

  // 2 of 4: results, no save, no right answer shown, Retake and Review Lessons.
  sitCheck([wrong(0), wrong(1), right[2], right[3]]);
  html = screen();
  assert.match(html, />50%</);
  assert.match(html, /2 of 4 correct/);
  assert.match(html, /You need 70%\. Review the lessons, then retake it\./);
  assert.doesNotMatch(html, /CONGRATULATIONS/);
  assert.match(html, /<a class="hdl-continue" href="#\/program\/it-support\/module\/3"[^>]*>Review Lessons<\/a>/);
  assert.match(html, /Retake the Check/);
  const cards = resultCards(html);
  assert.equal(cards.length, 4, 'all four results at once');
  [0, 1].forEach((i) => {
    assert.match(cards[i], /Incorrect/);
    assert.ok(cards[i].includes(esc(check.questions[i].ifWrong[wrong(i)])), `question ${i + 1} explains the wrong choice`);
    assert.ok(!cards[i].includes(`<strong>${esc(check.questions[i].choices[right[i]])}</strong>`) && !cards[i].includes(esc(check.questions[i].why)), `question ${i + 1} never shows the right answer`);
  });
  assert.notEqual(LabRuntime.load(STATE_ID, user, {}).checkCompleted, true, 'a fail saves nothing');
  assert.equal(homeRow(page().view(user, HD), 'its11-checks').ticked, false);

  // Retake, 3 of 4: CONGRATULATIONS, saved once confirmed, with the answers and no score.
  act('retake');
  sitCheck([wrong(0), right[1], right[2], right[3]]);
  html = screen();
  assert.match(html, />75%</);
  assert.match(html, /CONGRATULATIONS!/);
  assert.match(html, /Saving…/);
  assert.equal(homeRow(page().view(user, HD), 'its11-checks').ticked, false, 'not Done while it saves');
  await flushSaves();
  html = screen();
  assert.match(html, /Saved\. 3\.6 counts as done on Module 3 Home/);
  assert.match(html, /Next: 3\.7 · A\+ Check/);
  const saved = LabRuntime.load(STATE_ID, user, {});
  assert.equal(saved.checkCompleted, true);
  assert.ok(saved.checkCompletedAt);
  assert.deepEqual(copy(saved.checkPicks), { 0: [wrong(0)], 1: [right[1]], 2: [right[2]], 3: [right[3]] }, 'only the answers are saved');
  assert.deepEqual([saved.score, saved.bestScore], [0, 0], 'no score saved');
  assert.equal(inserts().length, 0, 'the check saves no attempt');
  assert.equal(homeRow(page().view(user, HD), 'its11-checks').ticked, true);

  // A lower retake never undoes the saved pass.
  act('retake');
  sitCheck(right.map((_, i) => wrong(i)));
  await flushSaves();
  assert.match(screen(), /Your earlier pass still counts on Module 3 Home/);
  assert.equal(LabRuntime.load(STATE_ID, user, {}).checkCompleted, true);
  assert.equal(homeRow(page().view(user, HD), 'its11-checks').ticked, true);
}

// A pass saved before this page moved to the engine (3 of 4 first picks, no
// picks saved) still counts, and a lower retake doesn't undo it.
async function testOlderPassStillCounts() {
  const user = hdUser({}, 'm03older');
  // The account's row, as the old page saved it.
  user.remoteCaseState = { 'its-11': { [STATE_ID]: { labId: STATE_ID, checkCompleted: true, checkCompletedAt: '2026-12-01T10:00:00.000Z', consoleStarted: false, consoleCompleted: false, savedAt: '2026-12-01T10:00:01.000Z' } } };
  fresh(user);
  assert.equal(homeRow(page().view(user, HD), 'its11-checks').ticked, true);
  assert.equal(run('M3.checks.check.at'), 'intro', 'no answers to show: the check opens on its intro');
  const right = copy(run('ITS11_CHECK')).questions.map((q) => q.answer);
  sitCheck(right.map((answer) => (answer + 1) % 4));
  await flushSaves();
  assert.equal(LabRuntime.load(STATE_ID, user, {}).checkCompleted, true, 'the older pass is kept');
  assert.equal(homeRow(page().view(user, HD), 'its11-checks').ticked, true);
}

// A save the account refuses: the results stay, nothing says Done, Try Again saves it.
async function testCheckSaveThatFails() {
  const user = hdUser({}, 'm03save');
  fresh(user);
  page().view(user, HD);
  const right = copy(run('ITS11_CHECK')).questions.map((q) => q.answer);
  const realPersist = ctx.persistModuleCaseState;
  ctx.persistModuleCaseState = async () => false;
  try {
    sitCheck(right);
    await quiet(flushSaves);
    const html = onScreen(user, 'check');
    assert.equal(LabRuntime.load(STATE_ID, user, {}).checkCompleted, false, 'a refused save takes the tick off');
    assert.match(html, /Your result didn’t save, so 3\.6 is not marked done yet/);
    assert.match(html, /data-hdl-quiz="retry"/);
    assert.match(html, />100%</, 'the results stay on screen');
    assert.equal(homeRow(page().view(user, HD), 'its11-checks').ticked, false);
  } finally {
    ctx.persistModuleCaseState = realPersist;
  }
  run('M3.checkAction')('retry');
  await flushSaves();
  assert.equal(LabRuntime.load(STATE_ID, user, {}).checkCompleted, true);
  assert.match(onScreen(user, 'check'), /Saved\. 3\.6 counts as done/);
}

// 3.7: eight of twelve saves nothing; nine saves under its own fields.
async function testAPlusCheck() {
  const user = hdUser({}, 'm03aplus');
  fresh(user);
  const questions = copy(run('ITS11_APLUS_CHECK')).questions;
  assert.equal(questions.length, 12);
  assert.deepEqual(questions.map((q) => q.answer), [2, 0, 3, 1, 0, 2, 3, 1, 2, 0, 3, 1]);
  questions.forEach((q, i) => {
    assert.equal(q.choices.length, 4, `question ${i + 1} has four choices`);
    q.ifWrong.forEach((line, c) => assert.equal(Boolean(line), c !== q.answer, `question ${i + 1} choice ${c}: an If wrong line on each wrong one only`));
    assert.ok(q.why, `question ${i + 1}: a Why line`);
  });
  assert.match(onScreen(user, 'aplus'), />3\.7 · A\+ Check<\/h1>/);
  const sit = (rightCount) => {
    const act = run('M3.checkAction');
    act('start', 'aplus');
    questions.forEach((q, i) => {
      run('M3.checkChoose')(i < rightCount ? q.answer : (q.answer + 1) % 4, 'aplus');
      act(i < questions.length - 1 ? 'next' : 'submit', 'aplus');
    });
  };
  run(`M3.screen = 'aplus'`);
  sit(8);
  await flushSaves();
  assert.notEqual(LabRuntime.load(STATE_ID, user, {}).aplusCore2CheckCompleted, true, '8 of 12 saves nothing');
  run(`M3.screen = 'aplus'`);
  run('M3.checkAction')('retake', 'aplus');
  sit(9);
  await flushSaves();
  const saved = LabRuntime.load(STATE_ID, user, {});
  assert.equal(saved.aplusCore2CheckCompleted, true);
  assert.ok(saved.aplusCore2CheckCompletedAt);
  assert.equal(Object.keys(saved.aplusCore2CheckPicks).length, 12);
  assert.notEqual(saved.checkCompleted, true, 'the Knowledge Check is its own step');
  assert.equal(inserts().length, 0, 'the check saves no attempt');
  run('M3.screen = null');
  assert.equal(homeRow(page().view(user, HD), 'its11-aplus').ticked, true);
  assert.equal(homeRow(page().view(user, HD), 'its11-checks').ticked, false);
}

/* ---------------------------------------------------------- Lab 3.8 save */

const KEPT = { at: '2026-08-19T11:30:00.000Z', visited: true, updated: true, kept: true };
// followUp: Part A's (HD-2164); visit: Part B's (HD-2288), null for none.
const finishedWork = (followUp = KEPT, id = 'HD-2164', visit = KEPT) => ({ version: 1, tickets: [
  { id, number: 'INC0010440', status: 'Escalated', console: { matrix: { impact: '3', urgency: '1', priority: 'P3', assignmentGroup: 'Desktop Support (Tier 2)' }, followUp } },
  ...(visit ? [{ id: 'HD-2288', number: 'INC0010588', status: 'In Progress', console: { followUp: visit } }] : []),
] });
const coachMessage = (source, work, student = studentOf(signedIn)) => ({ data: { type: 'mnt-coach-complete', id: 'hd-m11', nonce: 'c-1', student, work }, origin: SIM, source });

async function testGuidedLabSave() {
  // Unfinished work: nothing saved, the simulator hears why, and the page's
  // message doesn't ask for a ticket that stays open to be resolved.
  const unfinished = [
    finishedWork({ at: '2026-08-19T11:30:00.000Z', visited: true, updated: false, kept: false }),
    finishedWork({ at: '', visited: false, updated: false }),
    finishedWork(undefined, 'HD-2113'),
    finishedWork(KEPT, 'HD-2164', null),
    finishedWork(KEPT, 'HD-2164', { at: '2026-08-21T10:00:00.000Z', visited: false, updated: false, kept: false }),
    { version: 1, tickets: [] },
  ];
  for (const work of unfinished) {
    const user = hdUser();
    fresh(user);
    page().view(user, HD);
    const { replies, source } = replyCatcher();
    await page().onMessage(coachMessage(source, work));
    assert.equal(inserts().length, 0);
    assert.deepEqual(replies.map((r) => [r.data.saved, r.data.reason]), [[false, 'incomplete']]);
    const guided = section(page().view(user, HD), 'its11-lab-3-1');
    assert.match(guided, /the call and the desk visit aren’t both finished yet/);
    assert.doesNotMatch(guided, /resolve it/);
  }
  // Module 1's shared message keeps its own words.
  assert.match(run(`itsIncompleteWalkthroughs.add('u|hd-m01'); itsWalkthroughNoticeHtml({ userId: 'u' }, 'hd-m01', [], 'Start')`), /Finish every part of the ticket there, resolve it, then press Finish again\./);

  // Another student's work, or another origin: nothing saved.
  let user = hdUser();
  fresh(user);
  let catcher = replyCatcher();
  await page().onMessage(coachMessage(catcher.source, finishedWork(), 'student-someoneelse'));
  assert.equal(inserts().length, 0);
  assert.deepEqual(catcher.replies.map((r) => r.data.reason), ['other-student']);
  await page().onMessage({ ...coachMessage(catcher.source, finishedWork()), origin: 'https://elsewhere.test' });
  assert.equal(inserts().length, 0);

  // Finished work (also with a second follow-up set after the update): one
  // Lab 3.8 attempt with the work and both parts, then the page shows it complete.
  for (const work of [finishedWork(), finishedWork({ at: '2026-08-19T13:00:00.000Z', visited: true, updated: false, kept: true })]) {
    user = hdUser();
    fresh(user);
    page().view(user, HD);
    catcher = replyCatcher();
    await page().onMessage(coachMessage(catcher.source, work));
    assert.equal(inserts().length, 1, 'only Lab 3.8');
    const row = copy(inserts(GUIDED)[0].payload);
    assert.deepEqual([row.state, row.score, row.track_code], ['complete', null, 'HDESK']);
    assert.equal(row.result.work.tickets[0].console.followUp.kept, true);
    assert.deepEqual(row.result.parts, ['HD-2164', 'HD-2288']);
    assert.deepEqual(catcher.replies.map((r) => r.data.saved), [true]);
    // Practice It: complete once saved, no instructor review.
    assert.match(statusLine(page().view(user, HD), GUIDED), /^Lab 3\.8: Complete/);
  }

  // The save fails: not received, nothing shows submitted.
  user = hdUser();
  fresh(user);
  page().view(user, HD);
  ctx.supabaseResponder = (call) => (call.table === 'lab_attempts' && call.op === 'insert' ? { data: null, error: { message: 'network' } } : { data: null, error: null });
  catcher = replyCatcher();
  await quiet(() => page().onMessage(coachMessage(catcher.source, finishedWork())));
  assert.deepEqual(catcher.replies.map((r) => r.data.saved), [false]);
  assert.doesNotMatch(statusLine(page().view(user, HD), GUIDED), /submitted/);
}

/* ---------------------------------------------------------- Lab 3.9 save */

const practiceMessage = (source, { student = studentOf(signedIn), tickets = TICKETS, origin = SIM, nonce = 'p-1', id = 'its-11' } = {}) => ({
  data: { type: 'mnt-practice-complete', id, nonce, student, tickets }, origin, source,
});

async function testPracticeSave() {
  // The page saves the same tickets the simulator's set needs done.
  const simData = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-data.js'), 'utf8');
  const complete = /'its-11': \{ title:'Module 3 practice tickets',[^}]*?complete:\[([^\]]*)\][\s\S]*?parts2:\{[^}]*?complete:\[([^\]]*)\]/.exec(simData);
  assert.ok(complete, 'the its-11 practice set');
  assert.deepEqual(`${complete[1]},${complete[2]}`.match(/HD-\d+/g), TICKETS);

  let user = hdUser();
  fresh(user);
  page().view(user, HD);
  const { replies, source } = replyCatcher();
  await page().onMessage(practiceMessage(source));
  assert.equal(inserts().length, 1);
  const row = copy(inserts()[0].payload);
  assert.deepEqual([row.lab_key, row.state, row.score, row.track_code], [PRACTICE, 'complete', null, 'HDESK']);
  assert.deepEqual(row.result, { source: 'mnt-practice-complete', practiceSet: 'its-11', tickets: TICKETS, parts: TICKETS }, 'completion and ticket ids only');
  assert.deepEqual(replies, [{ data: { type: 'mnt-practice-received', id: 'its-11', nonce: 'p-1', saved: true }, origin: SIM }]);
  let html = page().view(user, HD);
  assert.equal(statusLine(html, PRACTICE), `Lab 3.9: Complete · ${DAY}`);
  assert.equal(homeRow(html, 'its11-practice-tickets').ticked, true);
  // Again: answered as saved, nothing inserted.
  await page().onMessage(practiceMessage(source, { nonce: 'p-2' }));
  assert.equal(inserts().length, 1);

  // Already in the database (another browser saved it): shown, not saved twice.
  user = hdUser();
  fresh(user);
  ctx.supabaseResponder = (call) => (call.table === 'lab_attempts' && call.op === 'select' ? { data: [{ completed_at: '2026-11-22T15:00:00Z', reviewed_at: null, redo_requested: false, superseded_at: null }], error: null } : { data: null, error: null });
  const known = replyCatcher();
  await page().onMessage(practiceMessage(known.source));
  assert.equal(inserts().length, 0);
  assert.deepEqual(known.replies.map((r) => r.data.saved), [true]);

  // Refused: wrong tickets, another student, signed out.
  for (const [name, fields, reason, setup] of [
    ['the first three only', { tickets: TICKETS.slice(0, 3) }, 'incomplete'],
    ['an extra ticket', { tickets: [...TICKETS, 'HD-2164'] }, 'incomplete'],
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
  // Module 2's set and another origin are not this page's.
  user = hdUser();
  fresh(user);
  const other = replyCatcher();
  await page().onMessage(practiceMessage(other.source, { id: 'its-10', tickets: ['HD-2155', 'HD-2156', 'HD-2157'] }));
  await page().onMessage(practiceMessage(other.source, { origin: 'https://elsewhere.test' }));
  assert.equal(inserts().length, 0);
  assert.equal(other.replies.length, 0, 'another set or origin gets no reply from this page');

  // The save fails: not saved, nothing shows complete.
  user = hdUser();
  fresh(user);
  ctx.supabaseResponder = (call) => (call.table === 'lab_attempts' && call.op === 'insert' ? { data: null, error: { message: 'network' } } : { data: null, error: null });
  const failed = replyCatcher();
  await quiet(() => page().onMessage(practiceMessage(failed.source)));
  assert.deepEqual(failed.replies.map((r) => [r.data.saved, r.data.reason]), [[false, 'save-failed']]);
  html = page().view(user, HD);
  assert.doesNotMatch(statusLine(html, PRACTICE), /Complete/);
}

/* ------------------------------------------------------ instructor sheets */

function testInstructorSheets() {
  const sheet = run('AdminSubmissionSheet');
  assert.ok(sheet.has({ lab_key: PRACTICE }), 'Lab 3.9 has a sheet');
  const base = { track_code: 'HDESK', student_id: 'synthetic', score: null, pass_threshold: 70, completed_at: '2026-11-22T15:00:00Z' };
  const html = sheet.render({ ...base, id: 'm03p-1', lab_key: PRACTICE, result: { source: 'mnt-practice-complete', practiceSet: 'its-11', tickets: TICKETS } });
  assert.match(html, /Module 3 · Lab 3\.9 · Practice tickets/);
  assert.match(html, /HD-2165, HD-2166, HD-2167, HD-2289, HD-2290/);
  assert.match(html, /No: Practice It, no score and no answers saved/);
  assert.equal(copy(run('adminGradingLabMeta')({ lab_key: PRACTICE, track_code: 'HDESK' })).kind, 'PRACTICE IT');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: PRACTICE, track_code: 'HDESK' }), false, 'Lab 3.9 is never in the review queue');
  // Since 2026-11-22 the Prove It gates Module 3: Lab 3.8 is Practice It and
  // leaves the review queue; the Prove It is in it.
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: GUIDED, track_code: 'HDESK' }), false, 'Lab 3.8 is not in the review queue');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: PROVE, track_code: 'HDESK' }), true, 'the Prove It is in the review queue');
  const guided = sheet.render({ ...base, id: 'm03g-1', lab_key: GUIDED, result: { source: 'mnt-coach-complete', work: { version: 1, tickets: [] } } });
  assert.match(guided, /Module 3 · Lab 3\.8 · Guided Lab: a frustrated caller and a desk visit/);
  // Both parts saved: the desk visit's sections follow the call's, with the
  // student's own writing.
  const visit = { id: 'HD-2288', number: 'INC0010588', status: 'In Progress', writing: { description: 'The number pad keys 4 to 9 do nothing.' }, notes: [{ author: 'Riley Morgan', time: '14:20', text: 'Reported: synthetic work note.' }], console: { kbOpened: ['KB-0130'], chatAsked: [], resolutionCode: '', lastCommentJargon: [], explain: { text: 'I will bring the loaner back to you today.' }, followUp: KEPT }, customerComments: [{ time: '14:30', text: 'You have a loaner keyboard.' }] };
  const work = finishedWork(KEPT, 'HD-2164', null);
  Object.assign(work.tickets[0].console, { kbOpened: [], chatAsked: [] });
  work.tickets.push(visit);
  const row = { ...base, id: 'm03g-2', lab_key: GUIDED, result: { source: 'mnt-coach-complete', work } };
  const ids = copy(sheet.evaluate(row).sections.map((s) => s.id));
  assert.deepEqual(ids.slice(-3), ['visit-writing-hd-2288', 'lab-work-hd-2288', 'customer-comment-hd-2288']);
  const both = sheet.render(row);
  ['The number pad keys 4 to 9 do nothing.', 'I will bring the loaner back to you today.', 'Reported: synthetic work note.', 'You have a loaner keyboard.'].forEach((line) => assert.ok(both.includes(line), line));
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin/ci-check.sh'), 'utf8'), /^node tests\/hdesk-m03-page\.test\.js$/m);
}

/* -------------------------------------------------------------------- run */

(async () => {
  const tests = [testCatalogue, testPageContent, testNarrowingQuestionWording, testDiagramsFit, testLabCards, testHome, testProveScreen, testKnowledgeCheckData, testKnowledgeCheck, testOlderPassStillCounts, testCheckSaveThatFails, testAPlusCheck, testGuidedLabSave, testPracticeSave, testInstructorSheets, testCiRunsThisFile];
  for (const test of tests) await test();
  console.log(`hdesk-m03-page: ${tests.length} tests passed`);
})().catch((error) => { console.error(error); process.exit(1); });
