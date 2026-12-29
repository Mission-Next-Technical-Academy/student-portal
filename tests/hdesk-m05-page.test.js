// Help Desk Module 5 (key its-03) course page, portal/it-support-module-03.js,
// on the shared Help Desk Learn It engine (it-support-learn-engine.js), as
// Module 2:
//
//   - The catalogue: Lab 5.14 (25 min), Lab 5.15 (15 min, Practice It) and the
//     Prove It (20 min) from the old 60-minute lab; 180 minutes in all,
//     ITHD-101.4. Since the Prove It part (2026-11-24) the Prove It gates
//     Module 5, and Labs 5.14 and 5.15 are Practice It.
//   - Module Home: shown as Module 5 in week 3; 16 steps (2026-12-27), ten
//     lessons from two filed lesson keys; counts from the step list; no
//     minutes; each reading's done mark on its own row. Lessons 5.1 to 5.3
//     show the toolbox table, three diagrams and the added sentences; no "lab
//     VM", "Module 3", "The Blank Desktop" or HD-2109. No old lab number.
//   - The diagrams fit their boxes at the engine's text sizes.
//   - The Knowledge Check (5.11, its own screen): five questions, no feedback
//     until Submit; 3 of 5 fails and shows no right answer; 4 of 5 saves
//     "complete" with the answers once confirmed; a lower retake, or a pass
//     saved before the move to the engine, keeps the pass; a failed save keeps
//     the results.
//   - The two A+ Checks (5.12, 5.13): 12 questions, four choices, each with
//     its own saved flag.
//   - The flashcard deck: 34 sets, 264 cards, under Module Home.
//   - The Prove It instructions screen (5.16) opens the simulator shift
//     (?prove=its-03), in its not started, submitted and returned states.
//   - Lab 5.14: the coach's Finish saves an attempt only when HD-2180 and
//     HD-2256 are both resolved.
//   - Lab 5.15: the practice set's message saves one completion record once
//     all twelve tickets are done.
//   - The instructor sheets: the new lab labels and the Lab 5.15 sheet.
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
// Module 5's page memory and player live in the shared Help Desk engine.
run("var M5 = HdeskLearn.get('its-03')");
ctx.render = () => {};
let signedIn = null;
ctx.currentUser = async () => signedIn;

const SIM = new URL(run('SIM_ORIGIN')).origin;
const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const page = () => run(`MODULE_LABS['it-support/5']`);
const studentOf = (user) => LabRuntime.anonymousStudentId(user);
const copy = (value) => JSON.parse(JSON.stringify(value));
const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const STATE_ID = 'its03-page-v1';
const GUIDED = 'lab-its-03-blank-desktop';
const PRACTICE = 'lab-its-03-practice-tickets';
const PROVE = 'lab-its-03-prove-it';
const OLD_TICKETS = ['HD-2181', 'HD-2182', 'HD-2183', 'HD-2186'];
const NEW_TICKETS = ['HD-2258', 'HD-2259', 'HD-2260', 'HD-2261', 'HD-2262', 'HD-2263', 'HD-2264', 'HD-2265'];
const TICKETS = [...OLD_TICKETS, ...NEW_TICKETS];
const PARTS = ['HD-2180', 'HD-2256'];
const DAY = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

function hdUser(attempts = {}, name = 'm05page') {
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
  run('M5.loadedFor = null; M5.screen = null; M5.player = null');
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
async function flush() {
  LabRuntime.flushAllCaseStateWrites();
  for (let i = 0; i < 8; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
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
const submitted = (at = '2026-11-24T15:00:00Z') => ({ completedAt: at, reviewedAt: null, redoRequested: false, supersededAt: null });
// A screen as the student sees it: 5.11 ('check'), 5.12, 5.13 or 5.16 ('prove').
function onScreen(user, name) {
  page().view(user, HD);
  run(`M5.screen = '${name}'`);
  const html = page().view(user, HD);
  run('M5.screen = null');
  return html;
}
// Every lesson page, drawn in turn, with every card open and the ladder climbed,
// so all the text the clicks show is there.
function allPages() {
  run("M5.ui = { mac: ['0', '1', '2'], signs: ['0', '1', '2', '3'], ladder: '7' }");
  const html = [1, 2, 3].flatMap((reading) => run(`ITS03_PLAYER[${reading}]`).map((_, i) => {
    run(`M5.player = { reading: ${reading}, page: ${i} }`);
    return run('M5.playerHtml')(HD);
  })).join('');
  run('M5.player = null; M5.ui = {}');
  return html;
}
// Answers every question (one choice each) and submits.
function sitCheck(choices) {
  const act = run('M5.checkAction');
  act('start');
  choices.forEach((choice, i) => { run('M5.checkChoose')(choice); act(i < choices.length - 1 ? 'next' : 'submit'); });
}
const resultCards = (html) => html.split('<li class="hdl-result ').slice(1).map((card) => card.slice(0, card.indexOf('</li>')));

/* ------------------------------------------------------------ catalogue */

function testCatalogue() {
  const m = HD.modules['its-03'];
  assert.deepEqual([m.number, m.week, m.durationMinutes, m.lessons, m.labs], [5, 3, 180, 2, 3]);
  assert.equal(m.title, 'Windows Operating System Support', 'the filed title');
  assert.deepEqual(copy(m.curriculumItems.map((item) => [item.key, item.title, item.durationMinutes])), [
    ['its-03-lesson-01', 'Navigation, User Profiles, Local Accounts & Support Utilities', 60],
    ['its-03-lesson-02', 'Boot & Performance Troubleshooting, Command-Line Tools & Cross-Platform Awareness', 60],
  ], 'the filed lesson keys, titles and minutes');
  const labs = copy(run('LABS').filter((l) => l.module === 'its-03'));
  assert.deepEqual(labs.map((l) => [l.key, l.title, l.instructionalMinutes, l.phase || null]), [
    [GUIDED, 'Lab 5.14 · Guided Lab: the slow-computer sequence and system repair', 25, 'practice'],
    [PRACTICE, 'Lab 5.15 · Practice tickets (not graded)', 15, 'practice'],
    [PROVE, 'Module 5 · Prove It: Independent Ticket', 20, null],
  ]);
  labs.forEach((l) => assert.deepEqual(l.parentAllocations.map((a) => [a.code, a.minutes]), [['ITHD-101.4', l.instructionalMinutes]], `${l.key} allocates to ITHD-101.4`));
  const lessons = m.curriculumItems.reduce((sum, item) => sum + item.durationMinutes, 0);
  assert.equal(lessons + labs.reduce((sum, l) => sum + l.instructionalMinutes, 0), 180, 'lessons and labs still total 180');
  const text = JSON.stringify({ labs, summary: m.summary, objectives: m.curriculumItems.map((i) => i.objective) });
  assert.doesNotMatch(text, /HD-2109|Blank Desktop|lab VM|Module 0?3\b/i, 'no catalogue text names the old lab');
}

/* ----------------------------------------------------------------- page */

function testPageContent() {
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  assert.match(html, /class="hdl-shell its03-shell"/);
  assert.match(html, /Module 5 · 3 Hours · Week 3/, 'the header shows Module 5, 180 minutes, week 3');
  assert.match(html, />Windows Operating System Support<\/h1>/);
  assert.doesNotMatch(html, /its01-lesson"|data-its-reading-action|munified-nav|its01-hero|A\+ check/, 'the old lesson cards, rail, hero and A+ check are gone');
  assert.doesNotMatch(html, /id="its03-prove-it"|id="its03-checks"|\?prove=/, 'Home has no Prove It or check section: they open as screens');
  const shown = words(html);
  // No old number, old title, old ticket or lab VM in anything a student sees.
  assert.doesNotMatch(shown, /Module 0?3\b|lab VM|The Blank Desktop|HD-2109/i);
  // A+ objective numbers from the 220-1201 exam.
  assert.match(shown, /A\+ Core 1: 5\.1 Troubleshoot .* 5\.2 Drives/);
  assert.match(shown, /A\+ Core 2: 1\.1 .* 1\.9 Linux · 3\.1 Troubleshoot Windows/);

  // Every page together is the reading text a student can see
  // (hdesk-m05-player.test.js checks the block coverage).
  const all = allPages();
  [1, 2, 3].forEach((n) => assert.equal((all.match(new RegExp(`>Learn It · Lesson 5\\.${n}<`, 'g')) || []).length, run(`ITS03_PLAYER[${n}]`).length, `Lesson 5.${n} on each of its pages`));
  assert.doesNotMatch(words(all), /Reading \d|Module 0?3\b|lab VM|The Blank Desktop|HD-2109/i, 'students see Lesson N.M, never Reading N');
  assert.equal((all.match(/<figure /g) || []).length, 3, 'three diagrams');
  ['Account or profile? One is the sign-in, the other is your stuff', 'The repair ladder: start on the lowest rung', 'Releasing a BitLocker recovery key: four steps, every time'].forEach((title) => {
    assert.equal((all.match(new RegExp(`role="img" aria-label="${esc(title).replace(/[?+]/g, '\\$&')}"`, 'g')) || []).length, 2, `${title}: a wide and a narrow drawing`);
  });
  assert.equal((all.match(/<table class="its10-table"/g) || []).length, 1, 'the toolbox table, as written');
  // Spec section 8.5's added sentences, in the readings.
  [
    'To measure a slow start, read Event ID 100 in Event Viewer’s Diagnostics-Performance log: it records how long the last boot took.',
    'KB-0084 has the full checklist, including what to do with a startup app that isn’t approved.',
    'To find a stored key, open Active Directory › Computers, find the computer by its name and open its BitLocker Recovery tab. You’ll do this once in the lab before you need it on a ticket.',
    'Check every startup app against the Software Catalog, the list of apps the company has approved.',
    'Tier 1 never asks a user to open the case.',
    'Hardware and drivers (Module 4)',
    'Match the Key ID shown on the user’s screen to the key stored in AD (KB-0083).',
  ].forEach((text) => assert.ok(all.includes(esc(text)), `the lessons show: ${text}`));
  // Module 8 introduces Entra: the BitLocker check names only AD.
  assert.doesNotMatch(all, /Entra/);
  // Commands render as code, not as backticks.
  assert.match(all, /<code class="hdl-code">sfc \/scannow<\/code>/);
  assert.match(all, /<code class="hdl-code">chkdsk C: \/scan<\/code>/);
  assert.match(all, /<td>System Information \(<code class="hdl-code">msinfo32<\/code>\)<\/td>/, 'commands in the table too');
  assert.doesNotMatch(words(all), /`/, 'no stray backticks');
  // No practice recovery Key ID on the page. (The guard in
  // tests/hdesk-m05-guided-lab.test.js keeps the Prove It's names, hashed,
  // out of every committed file, this page included.)
  assert.doesNotMatch(html + all, /8D41B6E0|3A7F9C21/);
  // The file the curriculum check reads: two lessons with the filed titles and minutes.
  const source = fs.readFileSync(path.join(ROOT, 'portal/it-support-module-03.js'), 'utf8');
  const pairs = [...source.matchAll(/title:\s*'((?:[^'\\]|\\.)*)',\s*minutes:\s*(\d+)/g)].map((m) => [m[1].replace(/\\'/g, "'"), Number(m[2])]);
  assert.deepEqual(pairs, [['Navigation, User Profiles, Local Accounts & Support Utilities', 90], ['Boot & Performance Troubleshooting, Command-Line Tools & Cross-Platform Awareness', 90]]);
}

// No diagram line is wider than the box it sits in (0.56 em a character, the
// estimate the drawing code wraps with) at the engine's sizes for that
// layout, and the two coloured boxes are drawn.
function testDiagramsFit() {
  const DG = copy(run('HdeskLearn.DG'));
  for (const key of ['profile', 'ladder', 'bitlocker']) {
    for (const layout of ['wide', 'narrow']) {
      const svg = run(`ITS03_DIAGRAM_DRAW.${key}('${layout}')`);
      const [, w, h] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
      // Wide draws about 1:1 at 1,280 px: no wider than Module 2's widest diagram.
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
  ['wide', 'narrow'].forEach((layout) => {
    assert.match(run(`ITS03_DIAGRAM_DRAW.ladder('${layout}')`), /its03-dg-tier2[\s\S]*Tier 2 decides|Tier 2 decides[\s\S]*its03-dg-tier2/, `ladder ${layout}: the Tier 2 step`);
    assert.match(run(`ITS03_DIAGRAM_DRAW.bitlocker('${layout}')`), /class="its01-dg-box its03-dg-warn"/, `bitlocker ${layout}: the red strip`);
  });
}

function testLabCards() {
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  const guided = section(html, 'its03-lab-5-1');
  assert.match(guided, /\?coach=hd-m03&amp;restart=1&amp;student=[^"#]*&amp;parts=2#\/helpdesk\/tickets"/, 'Lab 5.14 launches the hd-m03 coach with Part B');
  assert.match(guided, /Start Lab 5\.14 walkthrough/);
  assert.match(guided, /Feedback only, no score/);
  assert.match(guided, /Practice: not graded/, 'Lab 5.14 is Practice It');
  assert.match(guided, /Part B\.[\s\S]*Elena Brooks/);
  assert.match(guided, /work Lesson 5\.2’s order on his PC/, 'the card names the lesson, not the reading');
  assert.doesNotMatch(guided, /Your instructor reviews/);
  const practice = section(html, 'its03-practice-tickets');
  assert.match(practice, /\?practice=its-03&amp;student=[^"#]*&amp;parts=2#\/helpdesk\/tickets"/, 'Lab 5.15 opens practice set its-03 with all twelve');
  assert.match(practice, /Practice: not graded/);
  assert.equal(statusLine(html, PRACTICE), 'Finish all twelve tickets: resolve each one, or escalate it with a note.');
  // One lab count only: from the step list, never itsLabCounterText's line.
  assert.doesNotMatch(html, /Your progress:|Guided labs|Lab progress/);
  ['its03-checks', 'its03-aplus-windows', 'its03-aplus-os', 'its03-practice-tickets', 'its03-prove-it'].forEach((target) => assert.ok(homeRow(html, target), `${target} is always a link`));
  // Lab 5.14 is Practice It: a saved attempt reads Complete at once, with no instructor review.
  const saved = hdUser({ [GUIDED]: submitted() });
  fresh(saved);
  const savedHtml = page().view(saved, HD);
  assert.match(statusLine(savedHtml, GUIDED), /^Lab 5\.14: Complete · .+$/);
  assert.equal(homeRow(savedHtml, 'its03-lab-5-1').ticked, true);
  assert.doesNotMatch(savedHtml, /waiting for instructor review/);
}

/* ----------------------------------------------------------------- home */

function testHome() {
  const user = hdUser();
  fresh(user);
  let html = page().view(user, HD);
  // The counts come from the step list, not typed numbers.
  const steps = copy(run('ITS03_STEPS'));
  assert.equal(steps.filter((s) => s.reading !== undefined).length, 10, 'ten lessons');
  // Every step number with what it opens: a step left on an old number fails here.
  assert.deepEqual(steps.map((s) => `${s.num} ${s.title}`), [
    '5.1 Your Windows Toolbox', '5.2 Slow Machines, Blue Screens, and the Repair Ladder', '5.3 Storage, Updates, and BitLocker Recovery',
    '5.4 Operating Systems, Editions and File Systems', '5.5 More Windows and Drive Symptoms', '5.6 Admin Consoles and Task Manager',
    '5.7 Windows Settings and Control Panel', '5.8 The Windows Command Line', '5.9 macOS at the Help Desk', '5.10 Linux at the Help Desk',
    '5.11 Knowledge Check', '5.12 A+ Check: Windows', '5.13 A+ Check: Operating Systems',
    '5.14 Guided Lab', '5.15 Practice Tickets', '5.16 Assessment Lab',
  ]);
  const count = (section) => steps.filter((s) => s.section === section).length;
  assert.deepEqual([count('learn'), count('practice'), count('prove')], [13, 2, 1]);
  assert.match(html, new RegExp(`0/${count('learn')} Done[\\s\\S]*0/${count('practice')} Done[\\s\\S]*0/${count('prove')} Passed`), 'the header boxes count Learn It, Practice It and Prove It');
  assert.match(html, /0 of 16 steps done/);
  // Sixteen steps take two rows of eight; Module 4's twenty-two take two of eleven.
  const rows = (view) => [...view.matchAll(/<ol class="hdl-nodes" style="--hdl-cols:(\d+)">([\s\S]*?)<\/ol>/g)].map((m) => [Number(m[1]), (m[2].match(/<li /g) || []).length]);
  assert.deepEqual(rows(html), [[8, 8], [8, 8]]);
  const four = run(`MODULE_LABS['it-support/4']`).view(user, HD);
  assert.deepEqual(rows(four), [[11, 11], [11, 11]]);
  page().view(user, HD);
  assert.doesNotMatch(html, /about \d+ minutes|hours? left|minutes left/, 'no row shows minutes');
  assert.ok(steps.every((s) => s.about === undefined));
  assert.equal(homeRow(html, 'its03-reading-1').look, 'next');
  ['its03-reading-2', 'its03-reading-3', 'its03-reading-10', 'its03-checks', 'its03-aplus-windows', 'its03-aplus-os'].forEach((target) => assert.equal(homeRow(html, target).look, 'todo'));
  assert.match(homeRow(html, 'its03-reading-3').text, /5\.3 · Storage, Updates, and BitLocker Recovery/);
  assert.match(homeRow(html, 'its03-reading-6').text, /5\.6 · Admin Consoles and Task Manager/);
  assert.match(homeRow(html, 'its03-checks').text, /5\.11 · Knowledge Check/);
  assert.match(homeRow(html, 'its03-lab-5-1').text, /5\.14 · Guided Lab/);
  assert.match(homeRow(html, 'its03-prove-it').text, /5\.16 · Assessment Lab/);

  // Each reading's done mark counts on its own: 5.3 done does not make 5.2 done.
  const state = run('itsReadingsState')(user, 'its-03');
  run('LabRuntime').saveCaseState('its-03-readings-v1', 'its-03', user, { ...state, readings: { 'its-03-reading-1': '2026-12-16T12:00:00Z', 'its-03-reading-3': '2026-12-16T12:30:00Z' } });
  html = page().view(user, HD);
  assert.deepEqual(['its03-reading-1', 'its03-reading-2', 'its03-reading-3'].map((target) => homeRow(html, target).look), ['done', 'next', 'done']);
  assert.match(html, /2\/13 Done/);

  // Prove It: waiting is not passed; returned shows Returned; only an approval passes.
  const proveRow = (attempt) => {
    const u = hdUser({ [PROVE]: attempt });
    fresh(u);
    const view = page().view(u, HD);
    return { view, row: homeRow(view, 'its03-prove-it') };
  };
  assert.match(proveRow(submitted()).row.text, /In Review/);
  assert.match(proveRow(submitted()).view, /0\/1 Passed/);
  assert.match(proveRow({ ...submitted(), reviewedAt: '2026-11-25T15:00:00Z', redoRequested: true }).row.text, /Returned/);
  assert.match(proveRow({ ...submitted(), reviewedAt: '2026-11-25T15:00:00Z' }).view, /1\/1 Passed/);
}

/* ------------------------------------------------ check and prove screens */

function testProveScreen() {
  // The Prove It opens once both labs are submitted (2026-12-26).
  const user = hdUser({ [GUIDED]: submitted(), [PRACTICE]: submitted() });
  fresh(user);
  const html = onScreen(user, 'prove');
  const card = section(html, 'its03-prove-it');
  assert.match(html, /<li><a href="#\/program\/it-support\/module\/5">Module 5<\/a><\/li>\s*<li><span aria-current="page">5\.16<\/span>/, 'breadcrumb … › Module 5 › 5.16');
  assert.match(card, /Prove It · Graded by Your Instructor/);
  assert.match(card, />Module 5 · Prove It: Independent Ticket<\/h1>/);
  assert.ok(card.includes(esc(run('ITS03_PROVE_SUMMARY'))), 'the old Prove It card text, word for word');
  assert.match(card, /<ul class="hdl-prove-facts"><li>No coach<\/li><\/ul>/, 'no minutes row and no ticket count (the rubric sets none)');
  ['Before You Start', 'Work alone. Don’t put any course content into an AI tool.',
    'There are no hints and no right/wrong feedback while you work.', 'Your instructor reviews your work and sets your grade.',
    'Once you submit, Module 6 opens, even before it’s graded.', 'If your result is under 70%, your instructor will ask you to review and redo it.'].forEach((text) => assert.ok(card.includes(esc(text)), `the card shows ${text}`));
  // Module 6 is the next module by number, and only the Prove It gates Module 5.
  assert.equal(HD.modules['its-07'].number, 6);
  assert.deepEqual(copy(run('moduleRequiredLabKeys')(HD, 'its-03', hdUser())), [PROVE]);
  // Start opens the simulator exactly as before; Not Yet goes back to Module Home.
  assert.match(card, /<a class="hdl-continue" data-hdl-prove-launch href="[^"]*\?prove=its-03&amp;student=[^"]*" target="_blank" rel="opener">[\s\S]*?Start Prove It<\/a>/);
  assert.match(card, /<a class="hdl-back" href="#\/program\/it-support\/module\/5">Not Yet<\/a>/);
  assert.match(statusLine(card, PROVE), /Press Submit in the simulator when you finish the ticket\./, 'one ticket, not a queue');
  // Drawing the screen starts nothing.
  assert.equal(inserts().length, 0);

  // The old guided-lab line is gone: the open screen offers Start.
  assert.match(card, /Start Prove It/);
  assert.doesNotMatch(card, /the guided lab, first/);
  // Submitted: nothing left to open, no instructions, the status line.
  const proved = hdUser({ [PROVE]: submitted() });
  fresh(proved);
  const sent = section(onScreen(proved, 'prove'), 'its03-prove-it');
  assert.doesNotMatch(sent, /\?prove=|Before You Start|Not Yet/, 'a submitted Prove It opens nothing');
  assert.match(statusLine(sent, PROVE), /waiting for instructor review/);
  // Returned: Reopen, and the redo notice.
  const back = hdUser({ [PROVE]: { ...submitted(), reviewedAt: '2026-11-25T15:00:00Z', redoRequested: true } });
  fresh(back);
  const returned = section(onScreen(back, 'prove'), 'its03-prove-it');
  assert.match(returned, /\?prove=its-03[\s\S]*Reopen the Prove It/);
  assert.match(returned, /Returned for revision/);
}

function testKnowledgeCheckData() {
  const check = copy(run('ITS03_CHECK'));
  assert.equal(check.title, 'Knowledge Check');
  assert.equal(check.intro, undefined, 'the old intro is gone');
  assert.equal(check.questions.length, 5);
  assert.equal(run('ITS03_CHECK_PASS_TENTHS'), 7, 'the pass mark stays 70%');
  assert.deepEqual(check.questions.map((q) => q.answer), [1, 2, 0, 3, 2]);
  assert.deepEqual(check.questions.slice(0, 4).map((q) => q.choices[q.answer]), [
    'Roll back or update that device’s driver',
    'The drive’s cables and the BIOS/UEFI boot order',
    'Back up the data immediately',
    'Overheating from dust or failed cooling',
  ], 'the four earlier questions keep their places');
  check.questions.forEach((q, i) => {
    assert.equal(q.choices.length, 4, `question ${i + 1} has four choices`);
    assert.equal(q.ifWrong[q.answer], null, `question ${i + 1}: no If wrong line on the answer`);
    q.choices.forEach((_, c) => { if (c !== q.answer) assert.ok(q.ifWrong[c], `question ${i + 1} choice ${c}: an If wrong line`); });
    assert.ok(q.why, `question ${i + 1}: a Why line`);
    assert.doesNotMatch(q.why, /Reading \d/, `question ${i + 1}: Lesson, not Reading`);
    q.ifWrong.forEach((line) => assert.ok(!line || !line.toLowerCase().includes(q.choices[q.answer].toLowerCase()), `question ${i + 1}: "${line}" names the answer`));
  });
  // The rewritten If wrong lines no longer hint at the answer.
  assert.equal(check.questions[0].ifWrong[0], 'Bad memory can cause blue screens, but nothing in this question points at memory.');
  assert.equal(check.questions[0].ifWrong[3], 'That is a costly first step, and nothing here points at the motherboard.');
  assert.equal(check.questions[1].ifWrong[3], 'Memory speed has nothing to do with this message.');
  assert.equal(check.questions[2].ifWrong[2], 'Reinstalling writes heavily to a drive that is already failing.');
  assert.match(check.questions[4].q, /^Elodie’s laptop stops at a BitLocker recovery screen\./);
  assert.match(check.questions[4].why, /\(Lessons 5\.1 and 5\.3\)\.$/);
}

async function testKnowledgeCheck() {
  const user = hdUser();
  fresh(user);
  const check = copy(run('ITS03_CHECK'));
  const right = check.questions.map((q) => q.answer);
  const wrong = (i) => (right[i] + 1) % 4;
  const act = run('M5.checkAction');
  const screen = () => onScreen(user, 'check');

  // Intro: the title, the AI box and Start, nothing else.
  let html = screen();
  assert.match(html, /<span aria-current="page">5\.11<\/span>/);
  assert.match(html, />5\.11 · Knowledge Check<\/h1>/);
  assert.match(html, /Answer without the assistance of AI\. No AI tools for knowledge checks\./);
  assert.match(html, /data-hdl-quiz="start"[^>]*>Start</);
  assert.doesNotMatch(html, /A\+ check|not graded|first answer|Question 1 of 5/i);

  // A question: no feedback while answering.
  act('start');
  html = screen();
  assert.match(html, /Question 1 of 5/);
  run('M5.checkChoose')(wrong(0));
  assert.doesNotMatch(screen(), /Correct|Incorrect|Not quite/);

  // 3 of 5: results, no save, no right answer shown, Retake and Review Lessons.
  sitCheck([wrong(0), wrong(1), right[2], right[3], right[4]]);
  html = screen();
  assert.match(html, />60%</);
  assert.match(html, /3 of 5 correct/);
  assert.match(html, /You need 70%\. Review the lessons, then retake it\./);
  assert.doesNotMatch(html, /CONGRATULATIONS/);
  assert.match(html, /<a class="hdl-continue" href="#\/program\/it-support\/module\/5"[^>]*>Review Lessons<\/a>/);
  assert.match(html, /Retake the Check/);
  const cards = resultCards(html);
  assert.equal(cards.length, 5, 'all five results at once');
  [0, 1].forEach((i) => {
    assert.match(cards[i], /Incorrect/);
    assert.ok(cards[i].includes(esc(check.questions[i].ifWrong[wrong(i)])), `question ${i + 1} explains the wrong choice`);
    assert.ok(!cards[i].includes(`<strong>${esc(check.questions[i].choices[right[i]])}</strong>`) && !cards[i].includes(esc(check.questions[i].why)), `question ${i + 1} never shows the right answer`);
  });
  assert.notEqual(LabRuntime.load(STATE_ID, user, {}).checkCompleted, true, 'a fail saves nothing');
  assert.equal(homeRow(page().view(user, HD), 'its03-checks').ticked, false);

  // Retake, 4 of 5: CONGRATULATIONS, saved once confirmed, with the answers and no score.
  act('retake');
  sitCheck([wrong(0), right[1], right[2], right[3], right[4]]);
  html = screen();
  assert.match(html, />80%</);
  assert.match(html, /CONGRATULATIONS!/);
  assert.match(html, /Saving…/);
  assert.equal(homeRow(page().view(user, HD), 'its03-checks').ticked, false, 'not Done while it saves');
  await flushSaves();
  html = screen();
  assert.match(html, /Saved\. 5\.11 counts as done on Module 5 Home/);
  assert.match(html, /Next: 5\.12 · A\+ Check: Windows/);
  const saved = LabRuntime.load(STATE_ID, user, {});
  assert.equal(saved.checkCompleted, true);
  assert.ok(saved.checkCompletedAt);
  assert.deepEqual(copy(saved.checkPicks), { 0: [wrong(0)], 1: [right[1]], 2: [right[2]], 3: [right[3]], 4: [right[4]] }, 'only the answers are saved');
  assert.deepEqual([saved.score, saved.bestScore], [0, 0], 'no score saved');
  assert.equal(inserts().length, 0, 'the check saves no attempt');
  assert.equal(homeRow(page().view(user, HD), 'its03-checks').ticked, true);

  // A lower retake never undoes the saved pass.
  act('retake');
  sitCheck(right.map((_, i) => wrong(i)));
  await flushSaves();
  assert.match(screen(), /Your earlier pass still counts on Module 5 Home/);
  assert.equal(LabRuntime.load(STATE_ID, user, {}).checkCompleted, true);
  assert.equal(homeRow(page().view(user, HD), 'its03-checks').ticked, true);
}

// A pass saved before this page moved to the engine (3 of 4 first picks, no
// picks saved) still counts, and a lower retake doesn't undo it.
async function testOlderPassStillCounts() {
  const user = hdUser({}, 'm05older');
  // The account's row, as the old page saved it.
  user.remoteCaseState = { 'its-03': { [STATE_ID]: { labId: STATE_ID, checkCompleted: true, checkCompletedAt: '2026-12-01T10:00:00.000Z', consoleStarted: false, consoleCompleted: false, savedAt: '2026-12-01T10:00:01.000Z' } } };
  fresh(user);
  assert.equal(homeRow(page().view(user, HD), 'its03-checks').ticked, true);
  assert.equal(run('M5.checks.check.at'), 'intro', 'no answers to show: the check opens on its intro');
  const right = copy(run('ITS03_CHECK')).questions.map((q) => q.answer);
  sitCheck(right.map((answer) => (answer + 1) % 4));
  await flushSaves();
  assert.equal(LabRuntime.load(STATE_ID, user, {}).checkCompleted, true, 'the older pass is kept');
  assert.equal(homeRow(page().view(user, HD), 'its03-checks').ticked, true);
}

// A save the account refuses: the results stay, nothing says Done, Try Again saves it.
async function testCheckSaveThatFails() {
  const user = hdUser({}, 'm05save');
  fresh(user);
  page().view(user, HD);
  const right = copy(run('ITS03_CHECK')).questions.map((q) => q.answer);
  const realPersist = ctx.persistModuleCaseState;
  ctx.persistModuleCaseState = async () => false;
  try {
    sitCheck(right);
    await quiet(flushSaves);
    const html = onScreen(user, 'check');
    assert.equal(LabRuntime.load(STATE_ID, user, {}).checkCompleted, false, 'a refused save takes the tick off');
    assert.match(html, /Your result didn’t save, so 5\.11 is not marked done yet/);
    assert.match(html, /data-hdl-quiz="retry"/);
    assert.match(html, />100%</, 'the results stay on screen');
    assert.equal(homeRow(page().view(user, HD), 'its03-checks').ticked, false);
  } finally {
    ctx.persistModuleCaseState = realPersist;
  }
  run('M5.checkAction')('retry');
  await flushSaves();
  assert.equal(LabRuntime.load(STATE_ID, user, {}).checkCompleted, true);
  assert.match(onScreen(user, 'check'), /Saved\. 5\.11 counts as done/);
}

/* ------------------------------------------------ A+ Checks and the deck */

async function testAplusChecks() {
  const checks = [['windows', 'ITS03_APLUS_WINDOWS', 'aplusWindowsCheck', 'its03-aplus-windows'], ['os', 'ITS03_APLUS_OS', 'aplusOsCheck', 'its03-aplus-os']];
  ['ITS03_CHECK', 'ITS03_APLUS_WINDOWS', 'ITS03_APLUS_OS'].forEach((name) => copy(run(name)).questions.forEach((q, i) => {
    assert.equal(q.choices.length, 4, `${name} question ${i + 1} has four choices`);
    assert.equal(new Set(q.choices).size, 4, `${name} question ${i + 1}: four different choices`);
    assert.equal(q.ifWrong.length, 4);
    q.ifWrong.forEach((line, c) => assert.equal(Boolean(line), c !== q.answer, `${name} question ${i + 1} choice ${c}`));
    assert.ok(q.why);
  }));
  for (const [id, data, flag, target] of checks) {
    assert.equal(run(`${data}.questions.length`), 12);
    const user = hdUser({}, `m05${id}`);
    fresh(user);
    assert.equal(homeRow(page().view(user, HD), target).ticked, false);
    const right = copy(run(data)).questions.map((q) => q.answer);
    const sit = (correct) => {
      run(`M5.screen = '${id}'`);
      sitCheck(right.map((answer, i) => (i < correct ? answer : (answer + 1) % 4)));
      run('M5.screen = null');
    };
    // 8 of 12 is under 70%; 9 of 12 passes.
    sit(8);
    await flushSaves();
    assert.notEqual(LabRuntime.load(STATE_ID, user, {})[`${flag}Completed`], true, `${id}: 8 of 12 saves nothing`);
    run(`M5.screen = '${id}'`);
    run('M5.checkAction')('retake');
    sit(9);
    await flushSaves();
    const saved = LabRuntime.load(STATE_ID, user, {});
    assert.equal(saved[`${flag}Completed`], true);
    assert.ok(saved[`${flag}CompletedAt`]);
    assert.equal(Object.keys(saved[`${flag}Picks`]).length, 12);
    assert.notEqual(saved.checkCompleted, true, `${id}: the Knowledge Check keeps its own flag`);
    assert.equal(homeRow(page().view(user, HD), target).ticked, true);
    assert.equal(homeRow(page().view(user, HD), 'its03-checks').ticked, false);
  }
}

function testFlashcards() {
  const deck = copy(run('ITS03_CARDS'));
  assert.equal(deck.sets.length, 34);
  assert.equal(deck.cards.length, 264);
  assert.equal(new Set(deck.cards.map((card) => card.id)).size, 264, 'card ids are unique');
  const perLesson = {};
  deck.cards.forEach((card) => {
    assert.ok(card.front && card.back, card.id);
    perLesson[card.lesson] = (perLesson[card.lesson] || 0) + 1;
  });
  assert.deepEqual(perLesson, { '5.1': 13, '5.2': 14, '5.3': 7, '5.4': 35, '5.5': 25, '5.6': 22, '5.7': 41, '5.8': 30, '5.9': 36, '5.10': 41 });
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  assert.ok(html.indexOf('id="its03-flashcards"') > 0 && html.indexOf('id="its03-flashcards"') < html.indexOf('id="its03-sources"'), 'the deck sits just before Sources');
}

// The labs were 5.5 and 5.6 until 2026-12-27: those numbers are lessons now.
function testNoOldLabNumbers() {
  ['portal/it-support-module-03.js', 'portal/it-support-module-03-player.js', 'portal/it-support-module-03-cards.js', 'portal/data.js', 'portal/admin-sheets/hdesk.js', 'ui/helpdesk-data.js', 'ui/helpdesk-coaches.js'].forEach((file) => {
    const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.doesNotMatch(source, /Labs? 5\.(?:[1-9]|1[0-3])\b/, `${file} has an old Module 5 lab number`);
    // The Knowledge Check was step 5.4 and the Assessment Lab step 5.7.
    assert.doesNotMatch(source, /Knowledge Check \(5\.4\)|5\.4 · Knowledge|Step 5\.4\b|5\.7 · Assessment|Assessment Lab \(5\.7\)/, `${file} has an old Module 5 step number`);
  });
}

/* --------------------------------------------------------- Lab 5.14 save */

const labWork = (status = 'Resolved', ids = PARTS) => ({ version: 1, tickets: ids.map((id) => (
  { id, number: 'INC0010480', status, console: { matrix: { impact: '3', urgency: '2', priority: 'P4' } } }
)) });
const coachMessage = (source, work, student = studentOf(signedIn)) => ({ data: { type: 'mnt-coach-complete', id: 'hd-m03', nonce: 'c-1', student, work }, origin: SIM, source });

async function testGuidedLabSave() {
  // Unfinished work: nothing saved, the simulator hears why, and the page
  // asks the student to finish and resolve the ticket.
  // One part alone is unfinished too.
  for (const work of [labWork('In Progress'), labWork('New'), labWork('Resolved', ['HD-2109']), labWork('Resolved', ['HD-2180']), labWork('Resolved', ['HD-2256']),
    { version: 1, tickets: [labWork().tickets[0], { ...labWork().tickets[1], status: 'In Progress' }] }, { version: 1, tickets: [] }]) {
    const user = hdUser();
    fresh(user);
    page().view(user, HD);
    const { replies, source } = replyCatcher();
    await page().onMessage(coachMessage(source, work));
    assert.equal(inserts().length, 0);
    assert.deepEqual(replies.map((r) => [r.data.saved, r.data.reason]), [[false, 'incomplete']]);
    assert.match(section(page().view(user, HD), 'its03-lab-5-1'), /Finish every part of the ticket there, resolve it, then press Finish again\./);
  }

  // Another student's work, or another origin: nothing saved.
  let user = hdUser();
  fresh(user);
  let catcher = replyCatcher();
  await page().onMessage(coachMessage(catcher.source, labWork(), 'student-someoneelse'));
  assert.equal(inserts().length, 0);
  assert.deepEqual(catcher.replies.map((r) => r.data.reason), ['other-student']);
  await page().onMessage({ ...coachMessage(catcher.source, labWork()), origin: 'https://elsewhere.test' });
  assert.equal(inserts().length, 0);

  // Both parts resolved: one Lab 5.14 attempt with the work and the finished
  // parts, then the page shows it complete (Practice It: no instructor review).
  user = hdUser();
  fresh(user);
  page().view(user, HD);
  catcher = replyCatcher();
  await page().onMessage(coachMessage(catcher.source, labWork()));
  assert.equal(inserts().length, 1, 'only Lab 5.14');
  const row = copy(inserts(GUIDED)[0].payload);
  assert.deepEqual([row.state, row.score, row.track_code], ['complete', null, 'HDESK']);
  assert.deepEqual(row.result.work.tickets.map((ticket) => ticket.id), PARTS);
  assert.deepEqual(row.result.parts, PARTS);
  assert.deepEqual(catcher.replies.map((r) => r.data.saved), [true]);
  assert.match(statusLine(page().view(user, HD), GUIDED), /^Lab 5\.14: Complete · /);
  // Finishing again once it is saved sends nothing new.
  await page().onMessage(coachMessage(replyCatcher().source, labWork()));
  assert.equal(inserts().length, 1);

  // The save fails: not received, nothing shows submitted.
  user = hdUser();
  fresh(user);
  page().view(user, HD);
  ctx.supabaseResponder = (call) => (call.table === 'lab_attempts' && call.op === 'insert' ? { data: null, error: { message: 'network' } } : { data: null, error: null });
  catcher = replyCatcher();
  await quiet(() => page().onMessage(coachMessage(catcher.source, labWork())));
  assert.deepEqual(catcher.replies.map((r) => r.data.saved), [false]);
  assert.doesNotMatch(statusLine(page().view(user, HD), GUIDED), /submitted/);
}

/* --------------------------------------------------------- Lab 5.15 save */

const practiceMessage = (source, { student = studentOf(signedIn), tickets = TICKETS, origin = SIM, nonce = 'p-1', id = 'its-03' } = {}) => ({
  data: { type: 'mnt-practice-complete', id, nonce, student, tickets }, origin, source,
});

async function testPracticeSave() {
  // The page saves the same tickets the simulator's set needs done.
  const simData = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-data.js'), 'utf8');
  const complete = /'its-03': \{ title:'Module 5 practice tickets',[^}]*?complete:\[([^\]]*)\]/.exec(simData);
  assert.ok(complete, 'the its-03 practice set');
  assert.deepEqual(complete[1].match(/HD-\d+/g), OLD_TICKETS);
  // parts=2 adds the set's parts2 tickets (HD_ITS03_NEW_PRACTICE).
  assert.deepEqual(/const HD_ITS03_NEW_PRACTICE = \[([^\]]*)\]/.exec(simData)[1].match(/HD-\d+/g), NEW_TICKETS);

  let user = hdUser();
  fresh(user);
  page().view(user, HD);
  const { replies, source } = replyCatcher();
  await page().onMessage(practiceMessage(source));
  assert.equal(inserts().length, 1);
  const row = copy(inserts()[0].payload);
  assert.deepEqual([row.lab_key, row.state, row.score, row.track_code], [PRACTICE, 'complete', null, 'HDESK']);
  assert.deepEqual(row.result, { source: 'mnt-practice-complete', practiceSet: 'its-03', tickets: TICKETS, parts: TICKETS }, 'completion and ticket ids only');
  assert.deepEqual(replies, [{ data: { type: 'mnt-practice-received', id: 'its-03', nonce: 'p-1', saved: true }, origin: SIM }]);
  let html = page().view(user, HD);
  assert.equal(statusLine(html, PRACTICE), `Lab 5.15: Complete · ${DAY}`);
  assert.equal(homeRow(html, 'its03-practice-tickets').ticked, true);
  // Again: answered as saved, nothing inserted.
  await page().onMessage(practiceMessage(source, { nonce: 'p-2' }));
  assert.equal(inserts().length, 1);

  // Already in the database (another browser saved it): shown, not saved twice.
  user = hdUser();
  fresh(user);
  ctx.supabaseResponder = (call) => (call.table === 'lab_attempts' && call.op === 'select' ? { data: [{ completed_at: '2026-11-24T15:00:00Z', reviewed_at: null, redo_requested: false, superseded_at: null }], error: null } : { data: null, error: null });
  const known = replyCatcher();
  await page().onMessage(practiceMessage(known.source));
  assert.equal(inserts().length, 0);
  assert.deepEqual(known.replies.map((r) => r.data.saved), [true]);

  // Refused: wrong tickets (the two related dock tickets don't count),
  // another student, signed out.
  for (const [name, fields, reason, setup] of [
    ['eleven tickets', { tickets: TICKETS.slice(0, 11) }, 'incomplete'],
    ['the old four only', { tickets: OLD_TICKETS }, 'incomplete'],
    ['an extra ticket', { tickets: [...TICKETS, 'HD-2187'] }, 'incomplete'],
    ['a related ticket instead', { tickets: [...TICKETS.slice(0, 11), 'HD-2188'] }, 'incomplete'],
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
  // Module 4's set and another origin are not this page's.
  user = hdUser();
  fresh(user);
  const other = replyCatcher();
  await page().onMessage(practiceMessage(other.source, { id: 'its-02', tickets: ['HD-2169', 'HD-2170', 'HD-2171', 'HD-2172'] }));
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
  assert.ok(sheet.has({ lab_key: PRACTICE }), 'Lab 5.15 has a sheet');
  const base = { track_code: 'HDESK', student_id: 'synthetic', score: null, pass_threshold: 70, completed_at: '2026-11-24T15:00:00Z' };
  const html = sheet.render({ ...base, id: 'm05p-1', lab_key: PRACTICE, result: { source: 'mnt-practice-complete', practiceSet: 'its-03', tickets: TICKETS } });
  assert.match(html, /Module 5 · Lab 5\.15 · Practice tickets \(not graded\)/);
  assert.ok(html.includes(TICKETS.join(', ')), 'the sheet lists all twelve tickets');
  assert.match(html, /No: Practice It, no score and no answers saved/);
  assert.equal(copy(run('adminGradingLabMeta')({ lab_key: PRACTICE, track_code: 'HDESK' })).kind, 'PRACTICE IT');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: PRACTICE, track_code: 'HDESK' }), false, 'Lab 5.15 is never in the review queue');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: GUIDED, track_code: 'HDESK' }), false, 'nor is Lab 5.14, since the Prove It gates the module');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: PROVE, track_code: 'HDESK' }), true, 'the Prove It is');
  const guided = sheet.render({ ...base, id: 'm05g-1', lab_key: GUIDED, result: { source: 'mnt-coach-complete', work: { version: 1, tickets: [] } } });
  assert.match(guided, /Module 5 · Lab 5\.14 · Guided Lab: the slow-computer sequence and system repair/);
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin/ci-check.sh'), 'utf8'), /^node tests\/hdesk-m05-page\.test\.js$/m);
}

/* -------------------------------------------------------------------- run */

(async () => {
  const tests = [testCatalogue, testPageContent, testDiagramsFit, testLabCards, testHome, testProveScreen, testKnowledgeCheckData, testKnowledgeCheck, testOlderPassStillCounts, testCheckSaveThatFails, testAplusChecks, testFlashcards, testNoOldLabNumbers, testGuidedLabSave,testPracticeSave, testInstructorSheets, testCiRunsThisFile];
  for (const test of tests) await test();
  console.log(`hdesk-m05-page: ${tests.length} tests passed`);
})().catch((error) => { console.error(error); process.exit(1); });
