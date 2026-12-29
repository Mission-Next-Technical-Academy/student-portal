// Help Desk Module 6 (key its-07) course page, portal/it-support-module-07.js,
// on the shared Help Desk Learn It engine (it-support-learn-engine.js), as
// Modules 2 and 5:
//
//   - The catalogue: Lab 6.13 (12 min), Lab 6.14 (8 min, Practice It) and the
//     Prove It (10 min); 120 minutes in all, ITHD-101.4. The Prove It gates
//     Module 6, and Labs 6.13 and 6.14 are Practice It.
//   - Module Home: shown as Module 6 in week 3; nine lessons (6.1 to 6.9)
//     from two filed lesson keys; counts from the step list; no minutes; each
//     reading's done mark on its own row. Lessons 6.1 to 6.3 show the five
//     tables (four as interactive parts), three diagrams and the added
//     sentences. No old step or lab number is left (2026-12-29).
//   - The diagrams fit their boxes at the engine's text sizes.
//   - The Knowledge Check (6.10, its own screen): five questions, no feedback
//     until Submit; 3 of 5 fails and shows no right answer; 4 of 5 saves
//     "complete" with the answers once confirmed; a lower retake, or a pass
//     saved before the move to the engine, keeps the pass; a failed save keeps
//     the results.
//   - The two A+ Checks (6.11 and 6.12): twelve questions, four choices, pass
//     at 9 of 12, each with its own saved flag.
//   - The Prove It instructions screen (6.15) opens the simulator shift
//     (?prove=its-07), in its not started, submitted and returned states. It
//     opens once Lab 6.13 and Lab 6.14 are submitted (2026-12-26).
//   - Lab 6.13: the coach's Finish saves an attempt, with its parts, only when
//     HD-2176, HD-2312 and HD-2313 are all resolved.
//   - Lab 6.14: the practice set's message saves one completion record, for
//     all nine tickets only.
//   - The instructor sheets: the new lab labels and the Lab 6.14 sheet.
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
// Module 6's page memory and player live in the shared Help Desk engine.
run("var M6 = HdeskLearn.get('its-07')");
ctx.render = () => {};
let signedIn = null;
ctx.currentUser = async () => signedIn;

const SIM = new URL(run('SIM_ORIGIN')).origin;
const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const page = () => run(`MODULE_LABS['it-support/6']`);
const studentOf = (user) => LabRuntime.anonymousStudentId(user);
const copy = (value) => JSON.parse(JSON.stringify(value));
const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const STATE_ID = 'its07-page-v1';
const GUIDED = 'lab-its-07-app-cert';
const PRACTICE = 'lab-its-07-practice-tickets';
const PROVE = 'lab-its-07-prove-it';
const TICKETS = ['HD-2177', 'HD-2178', 'HD-2179', 'HD-2314', 'HD-2315', 'HD-2316', 'HD-2317', 'HD-2318', 'HD-2319'];
const GUIDED_TICKETS = ['HD-2176', 'HD-2312', 'HD-2313'];
const DAY = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

function hdUser(attempts = {}, name = 'm06page') {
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
  run('M6.loadedFor = null; M6.screen = null; M6.player = null');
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
const submitted = (at = '2026-11-24T15:00:00Z') => ({ completedAt: at, reviewedAt: null, redoRequested: false, supersededAt: null });
// A screen as the student sees it: 6.10 ('check'), 6.11 ('malware'), 6.12
// ('software') or 6.15 ('prove').
function onScreen(user, name) {
  page().view(user, HD);
  run(`M6.screen = '${name}'`);
  const html = page().view(user, HD);
  run('M6.screen = null');
  return html;
}
// Every page of these readings, drawn in turn.
function allPages(readings = [1, 2, 3]) {
  const html = readings.flatMap((reading) => run(`ITS07_PLAYER[${reading}]`).map((_, i) => {
    run(`M6.player = { reading: ${reading}, page: ${i} }`);
    return run('M6.playerHtml')(HD);
  })).join('');
  run('M6.player = null; M6.ui = {}');
  return html;
}
// Answers every question (one choice each) and submits.
function sitCheck(choices) {
  const act = run('M6.checkAction');
  act('start');
  choices.forEach((choice, i) => { run('M6.checkChoose')(choice); act(i < choices.length - 1 ? 'next' : 'submit'); });
}
const resultCards = (html) => html.split('<li class="hdl-result ').slice(1).map((card) => card.slice(0, card.indexOf('</li>')));

/* ------------------------------------------------------------ catalogue */

function testCatalogue() {
  const m = HD.modules['its-07'];
  assert.deepEqual([m.number, m.week, m.durationMinutes, m.lessons, m.labs], [6, 3, 120, 2, 3]);
  assert.equal(m.title, 'Software, Applications & Endpoint Management', 'the filed title');
  assert.deepEqual(copy(m.curriculumItems.map((item) => [item.key, item.title, item.durationMinutes])), [
    ['its-07-lesson-01', 'Installing, Updating & Removing Software', 45],
    ['its-07-lesson-02', 'Diagnosing Application Problems & Endpoint Security Hygiene', 45],
  ], 'the filed lesson keys, titles and minutes');
  const labs = copy(run('LABS').filter((l) => l.module === 'its-07'));
  assert.deepEqual(labs.map((l) => [l.key, l.title, l.instructionalMinutes, l.phase || null]), [
    [GUIDED, 'Lab 6.13 · Guided Lab: Endpoint Check', 12, 'practice'],
    [PRACTICE, 'Lab 6.14 · Practice tickets (not graded)', 8, 'practice'],
    [PROVE, 'Module 6 · Prove It: Independent Ticket', 10, null],
  ]);
  labs.forEach((l) => assert.deepEqual(l.parentAllocations.map((a) => [a.code, a.minutes]), [['ITHD-101.4', l.instructionalMinutes]], `${l.key} allocates to ITHD-101.4`));
  const lessons = m.curriculumItems.reduce((sum, item) => sum + item.durationMinutes, 0);
  assert.equal(lessons + labs.reduce((sum, l) => sum + l.instructionalMinutes, 0), 120, 'lessons and labs still total 120');
  const text = JSON.stringify({ labs, summary: m.summary, objectives: m.curriculumItems.map((i) => i.objective) });
  assert.doesNotMatch(text, /HD-2119|Purchasing App|certificate|lab VM|Module 0?7\b/i, 'no catalogue text names the old lab');
}

/* ----------------------------------------------------------------- page */

function testPageContent() {
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  assert.match(html, /class="hdl-shell its07-shell"/);
  assert.match(html, /Module 6 · 2 Hours · Week 3/, 'the header shows Module 6, 120 minutes, week 3');
  assert.doesNotMatch(html, /its01-lesson"|data-its-reading-action|munified-nav|its01-hero|Guided labs/, 'the old lesson cards, rail and hero are gone');
  assert.doesNotMatch(html, /id="its07-prove-it"|id="its07-checks"|\?prove=/, 'Home has no Prove It or check section: they open as screens');
  const shown = words(html);
  // No old number, old title, old ticket, lab VM or CompTIA in anything a student sees.
  assert.doesNotMatch(shown, /Module 0?7\b|lab VM|CompTIA|Purchasing App|HD-2119/i);
  assert.doesNotMatch(html, /comptia\.org/i);
  // The objective opens like every hero and keeps its A+ line; internal
  // mapping notes (competencies, "the other checks") stay off it (2026-12-20).
  assert.match(shown, /By the end of this module you can install, update, repair, and remove software/);
  assert.match(shown, /A\+ Core 1: 4\.2 \(file synchronization\)\. A\+ Core 2 \(220-1202\): 1\.10, 2\.4, 2\.6, 2\.7, 2\.11, 3\.4\./);
  assert.doesNotMatch(html, /Lab 6\.[567]\b/, 'no old lab number on Module Home');
  assert.doesNotMatch(shown, /Competencies:|By Friday|program Knowledge Checks/);

  // Every page together is the reading text a student can see
  // (hdesk-m06-player.test.js checks the block coverage).
  const all = allPages();
  [1, 2, 3].forEach((n) => assert.equal((all.match(new RegExp(`>Learn It · Lesson 6\\.${n}<`, 'g')) || []).length, run(`ITS07_PLAYER[${n}]`).length, `Lesson 6.${n} on each of its pages`));
  const shownAll = words(all);
  assert.doesNotMatch(shownAll, /Reading \d|Module 0?7\b|lab VM|CompTIA|Purchasing App|HD-2119|approved list/i, 'students see Lesson N.M, never Reading N');
  assert.match(shownAll, /The Software Catalog is the list of approved apps\. The Service Catalog in ServiceNow is something else/, 'the two catalogs are told apart once');
  // What 6-A and 6-C need is taught: a path that is too long, and Default apps.
  assert.match(shownAll, /A path that is too long: shorten a folder name or move the file up a level\./);
  assert.match(shownAll, /Settings › Apps › Default apps/);
  assert.equal((all.match(/<figure /g) || []).length, 3, 'three diagrams');
  ['Three approved ways to get software, and one that is never used', 'A user asks you to type the admin password', 'Unwanted app or malware? Who handles it'].forEach((title) => {
    assert.equal((all.match(new RegExp(`role="img" aria-label="${esc(title).replace(/[?+]/g, '\\$&')}"`, 'g')) || []).length, 2, `${title}: a wide and a narrow drawing`);
  });
  // Four of the five tables are interactive parts; the unwanted app or malware table stays a table.
  assert.equal((all.match(/<table class="its10-table"/g) || []).length, 1, 'one table, as written');
  assert.deepEqual([...all.matchAll(/<caption>([^<]*)<\/caption>/g)].map((m) => m[1]), ['Unwanted app or malware?']);
  // The added sentences, and the reworded one.
  [
    'Office apps have a safe mode of their own. If Outlook, Word or Excel crashes or freezes as it opens, start it in safe mode: hold Ctrl while you open it, or run',
    'Go to File › Options › Add-ins › COM Add-ins › Go, untick one add-in at a time, and restart the app after each.',
    'Defender labels toolbars, search add-ons and bundled “helper” apps as potentially unwanted apps (PUA).',
    // The removal steps are a list, one step per bullet (readings pass, 2026-12-04).
    'Remove the extension from the browser’s Extensions page.',
    'Undo any “Allowed” choice in Windows Security so Defender removes the app.',
    'Run a quick scan.',
    'Tell the user how it got there (KB-0080).',
    'If Defender names malware instead, stop and escalate.',
    'and why you never use an admin account to install something that isn’t approved “to be nice.”',
  ].forEach((text) => assert.ok(all.includes(esc(text)), `the lessons show: ${text}`));
  // The four removal steps keep their order.
  const stepAt = ['Remove the extension from the browser', 'Undo any “Allowed” choice', 'Run a quick scan.', 'Tell the user how it got there'].map((text) => all.indexOf(esc(text)));
  assert.ok(stepAt.every((at, i) => at > (i ? stepAt[i - 1] : -1)), 'the PUA removal steps are in order');
  // Commands render as code, not as backticks; the OneDrive characters show
  // with one backslash.
  assert.match(all, /<code class="hdl-code">outlook\.exe \/safe<\/code>/);
  assert.ok(all.includes('<code class="hdl-code">&quot; * : &lt; &gt; ? / \\ |</code>'), 'the OneDrive characters, one backslash');
  assert.doesNotMatch(shownAll, /`/, 'no stray backticks');
  // Lessons 6.4 to 6.9 draw, with their own lesson numbers and no old lab number.
  const added = allPages([4, 5, 6, 7, 8, 9]);
  [4, 5, 6, 7, 8, 9].forEach((n) => assert.equal((added.match(new RegExp(`>Learn It · Lesson 6\\.${n}<`, 'g')) || []).length, run(`ITS07_PLAYER[${n}]`).length, `Lesson 6.${n} on each of its pages`));
  assert.doesNotMatch(words(added), /Reading \d|Module 0?7\b|lab VM|`/);
  assert.doesNotMatch(all + added, /Lab 6\.[567]\b/, 'no old lab number in a lesson');
  // Lessons 6.1 to 6.3 keep their text word for word (2026-12-29): a hash of
  // their blocks, taken from master before Lessons 6.4 to 6.9 were added.
  const first = [1, 2, 3].map((n) => JSON.parse(run(`JSON.stringify(HdeskLearn.get('its-07').reading(${n}).blocks)`)));
  assert.equal(require('node:crypto').createHash('sha256').update(JSON.stringify(first)).digest('hex').slice(0, 16), '6d23418fc1f4db7e', 'Lessons 6.1 to 6.3 are unchanged');
  // The file the curriculum check reads: two lessons with the filed titles and minutes.
  const source = fs.readFileSync(path.join(ROOT, 'portal/it-support-module-07.js'), 'utf8');
  const pairs = [...source.matchAll(/title:\s*'((?:[^'\\]|\\.)*)',\s*minutes:\s*(\d+)/g)].map((m) => [m[1].replace(/\\'/g, "'"), Number(m[2])]);
  assert.deepEqual(pairs, [['Installing, Updating & Removing Software', 60], ['Diagnosing Application Problems & Endpoint Security Hygiene', 60]]);
}

// No diagram line is wider than the box it sits in (0.56 em a character, the
// estimate the drawing code wraps with) at the engine's sizes for that
// layout, and the red strips are drawn.
function testDiagramsFit() {
  const DG = copy(run('HdeskLearn.DG'));
  for (const key of ['routes', 'uac', 'pua']) {
    for (const layout of ['wide', 'narrow']) {
      const svg = run(`ITS07_DIAGRAM_DRAW.${key}('${layout}')`);
      const [, w, h] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
      // Wide draws about 1:1 at 1,280 px: no wider than Module 2's widest diagram.
      if (layout === 'wide') assert.ok(Number(w) <= 780, `${key} wide: ${w} units wide`);
      else assert.equal(Number(w), 320, `${key} narrow: 320 units wide`);
      const boxes = [...svg.matchAll(/<rect class="its01-dg-box[^"]*" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)].map((m) => m.slice(1).map(Number));
      for (const m of svg.matchAll(/<text class="([^"]+)" x="([\d.]+)" y="([\d.]+)"([^>]*)>([^<]*)</g)) {
        if (m[4].includes('middle')) continue;
        const size = m[1] === 'its01-dg-title' ? DG[layout].title : DG[layout].text;
        const [x, y] = [Number(m[2]), Number(m[3])];
        const right = x + m[5].replace(/&[a-z#0-9]+;/g, 'x').length * size * 0.56;
        assert.ok(right <= Number(w) + 1, `${key} ${layout}: "${m[5]}" fits across`);
        assert.ok(y <= Number(h), `${key} ${layout}: "${m[5]}" fits down`);
        // Text inside a box stays inside that box.
        const box = boxes.find(([bx, by, bw, bh]) => x >= bx && x <= bx + bw && y > by && y <= by + bh);
        if (box) assert.ok(right <= box[0] + box[2] + 1, `${key} ${layout}: "${m[5]}" fits its box`);
      }
      // Every box fits inside the drawing.
      boxes.forEach(([bx, by, bw, bh]) => assert.ok(bx + bw <= Number(w) + 1 && by + bh <= Number(h) + 1, `${key} ${layout}: a box fits`));
    }
  }
  ['wide', 'narrow'].forEach((layout) => {
    assert.match(run(`ITS07_DIAGRAM_DRAW.routes('${layout}')`), /class="its01-dg-box its07-dg-warn"/, `routes ${layout}: the red strip`);
    assert.match(run(`ITS07_DIAGRAM_DRAW.pua('${layout}')`), /class="its01-dg-box its07-dg-warn"/, `pua ${layout}: the red strip`);
    const uac = run(`ITS07_DIAGRAM_DRAW.uac('${layout}')`);
    assert.match(uac, />Yes</);
    assert.match(uac, />No</);
    assert.match(uac, /class="its01-dg-box its01-dg-hl"/, `uac ${layout}: the question is highlighted`);
  });
}

function testLabCards() {
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  const guided = section(html, 'its07-lab-6-5');
  assert.match(guided, /\?coach=hd-m07&amp;restart=1&amp;student=[^"#]*&amp;parts=2#/, 'Lab 6.13 launches the hd-m07 coach with all three parts');
  assert.match(guided, /Start Lab 6\.13 walkthrough/);
  // No step count: the coach's own counter includes triage and Finish.
  assert.match(guided, /Part A\.[\s\S]*Part B\.[\s\S]*Part C\./);
  assert.match(guided, /A coach guides each step of all three parts\./);
  assert.match(guided, /Feedback only, no score/);
  assert.match(guided, /Practice: not graded/, 'Lab 6.13 is Practice It');
  assert.doesNotMatch(guided, /Your instructor reviews/);
  const practice = section(html, 'its07-practice-tickets');
  assert.match(practice, /\?practice=its-07&amp;student=[^"#]*&amp;parts=2#/, 'Lab 6.14 opens practice set its-07 with all nine');
  assert.doesNotMatch(guided + practice, /done=/);
  assert.match(practice, /Practice: not graded/);
  assert.match(practice, /6-A to 6-C[\s\S]*6-D to 6-F[\s\S]*6-G to 6-I/);
  assert.equal(statusLine(html, PRACTICE), 'Finish all nine tickets: resolve each one, convert it to its request, or escalate it.');
  // One lab count only: from the step list, never itsLabCounterText's line.
  assert.doesNotMatch(html, /Your progress:|Guided labs|Lab progress/);
  ['its07-checks', 'its07-aplus-malware', 'its07-aplus-software', 'its07-practice-tickets', 'its07-prove-it'].forEach((target) => assert.ok(homeRow(html, target), `${target} is always a link`));
  // Lab 6.13 is Practice It: a saved attempt reads Complete at once, with no instructor review.
  const saved = hdUser({ [GUIDED]: submitted() });
  fresh(saved);
  const savedHtml = page().view(saved, HD);
  assert.match(statusLine(savedHtml, GUIDED), /^Lab 6\.13: Complete · .+$/);
  assert.equal(homeRow(savedHtml, 'its07-lab-6-5').ticked, true);
  assert.doesNotMatch(savedHtml, /waiting for instructor review/);
}

/* ----------------------------------------------------------------- home */

function testHome() {
  const user = hdUser();
  fresh(user);
  let html = page().view(user, HD);
  // The counts come from the step list, not typed numbers.
  const steps = copy(run('ITS07_STEPS'));
  assert.equal(steps.filter((s) => s.reading !== undefined).length, 9, 'nine lessons');
  assert.deepEqual(steps.map((s) => s.num), Array.from({ length: 15 }, (_, i) => `6.${i + 1}`));
  const count = (name) => steps.filter((s) => s.section === name).length;
  assert.deepEqual([count('learn'), count('practice'), count('prove')], [12, 2, 1]);
  assert.match(html, new RegExp(`0/${count('learn')} Done[\\s\\S]*0/${count('practice')} Done[\\s\\S]*0/${count('prove')} Passed`), 'the header boxes count Learn It, Practice It and Prove It');
  assert.match(html, /0 of 15 steps done/);
  assert.doesNotMatch(html, /about \d+ minutes|hours? left|minutes left|together: 1 Hour/, 'no row shows minutes');
  assert.ok(steps.every((s) => s.about === undefined));
  assert.equal(homeRow(html, 'its07-reading-1').look, 'next');
  ['its07-reading-2', 'its07-reading-3', 'its07-reading-4', 'its07-reading-9', 'its07-checks', 'its07-aplus-malware', 'its07-aplus-software'].forEach((target) => assert.equal(homeRow(html, target).look, 'todo'));
  assert.match(homeRow(html, 'its07-reading-3').text, /6\.3 · Endpoint Hygiene and Cloud File Sync/);
  assert.match(homeRow(html, 'its07-reading-4').text, /6\.4 · Installing an App by Its Requirements/);
  assert.match(homeRow(html, 'its07-reading-9').text, /6\.9 · Browser Security Settings/);
  assert.match(homeRow(html, 'its07-checks').text, /6\.10 · Knowledge Check/);
  assert.match(homeRow(html, 'its07-aplus-malware').text, /6\.11 · A\+ Check: Malware/);
  assert.match(homeRow(html, 'its07-aplus-software').text, /6\.12 · A\+ Check: Software and Hardening/);
  assert.match(homeRow(html, 'its07-lab-6-5').text, /6\.13 · Guided Lab/);
  assert.match(homeRow(html, 'its07-practice-tickets').text, /6\.14 · Practice Tickets/);
  assert.match(homeRow(html, 'its07-prove-it').text, /6\.15 · Assessment Lab/);

  // Each reading's done mark counts on its own: 6.3 done does not make 6.2 done.
  const state = run('itsReadingsState')(user, 'its-07');
  LabRuntime.saveCaseState('its-07-readings-v1', 'its-07', user, { ...state, readings: { 'its-07-reading-1': '2026-12-16T12:00:00Z', 'its-07-reading-3': '2026-12-16T12:30:00Z' } });
  html = page().view(user, HD);
  assert.deepEqual(['its07-reading-1', 'its07-reading-2', 'its07-reading-3'].map((target) => homeRow(html, target).look), ['done', 'next', 'done']);
  assert.match(html, /2\/12 Done/);

  // Prove It: waiting is not passed; returned shows Returned; only an approval passes.
  const proveRow = (attempt) => {
    const u = hdUser({ [PROVE]: attempt });
    fresh(u);
    const view = page().view(u, HD);
    return { view, row: homeRow(view, 'its07-prove-it') };
  };
  assert.match(proveRow(submitted()).row.text, /In Review/);
  assert.match(proveRow(submitted()).view, /0\/1 Passed/);
  assert.match(proveRow({ ...submitted(), reviewedAt: '2026-11-25T15:00:00Z', redoRequested: true }).row.text, /Returned/);
  assert.match(proveRow({ ...submitted(), reviewedAt: '2026-11-25T15:00:00Z' }).view, /1\/1 Passed/);
}

/* ------------------------------------------------ 6.10 and 6.15 screens */

function testProveScreen() {
  // The Prove It opens once both labs are submitted (2026-12-26).
  const user = hdUser({ [GUIDED]: submitted(), [PRACTICE]: submitted() });
  fresh(user);
  const html = onScreen(user, 'prove');
  const card = section(html, 'its07-prove-it');
  assert.match(html, /<li><a href="#\/program\/it-support\/module\/6">Module 6<\/a><\/li>\s*<li><span aria-current="page">6\.15<\/span>/, 'breadcrumb … › Module 6 › 6.15');
  assert.match(card, /Prove It · Graded by Your Instructor/);
  assert.match(card, />Module 6 · Prove It: Independent Ticket<\/h1>/);
  assert.ok(card.includes(esc(run('ITS07_PROVE_SUMMARY'))), 'the old Prove It card text, word for word');
  assert.match(card, /<ul class="hdl-prove-facts"><li>No coach<\/li><\/ul>/, 'no minutes row and no ticket count (the rubric sets none)');
  ['Before You Start', 'Work alone. Don’t put any course content into an AI tool.',
    'There are no hints and no right/wrong feedback while you work.', 'Your instructor reviews your work and sets your grade.',
    'Once you submit, Module 7 opens, even before it’s graded.', 'If your result is under 70%, your instructor will ask you to review and redo it.'].forEach((text) => assert.ok(card.includes(esc(text)), `the card shows ${text}`));
  // Module 7 is the next module by number, and only the Prove It gates Module 6.
  assert.equal(HD.modules['its-05'].number, 7);
  assert.deepEqual(copy(run('moduleRequiredLabKeys')(HD, 'its-07', hdUser())), [PROVE]);
  // With both labs submitted, Start opens the simulator exactly as before. Not Yet goes back to Module Home.
  assert.match(card, /<a class="hdl-continue" data-hdl-prove-launch href="[^"]*\?prove=its-07&amp;student=[^"]*" target="_blank" rel="opener">[\s\S]*?Start Prove It<\/a>/);
  assert.match(card, /<a class="hdl-back" href="#\/program\/it-support\/module\/6">Not Yet<\/a>/);
  assert.match(statusLine(card, PROVE), /Press Submit in the simulator when you finish the ticket\./, 'one ticket, not a queue');
  // Drawing the screen starts nothing.
  assert.equal(inserts().length, 0);

  // The old guided-lab line is gone.
  assert.doesNotMatch(card, /the guided lab, first/);
  // Submitted: nothing left to open, no instructions, the status line.
  const proved = hdUser({ [PROVE]: submitted() });
  fresh(proved);
  const sent = section(onScreen(proved, 'prove'), 'its07-prove-it');
  assert.doesNotMatch(sent, /\?prove=|Before You Start|Not Yet/, 'a submitted Prove It opens nothing');
  assert.match(statusLine(sent, PROVE), /waiting for instructor review/);
  // Returned: Reopen, and the redo notice.
  const back = hdUser({ [PROVE]: { ...submitted(), reviewedAt: '2026-11-25T15:00:00Z', redoRequested: true } });
  fresh(back);
  const returned = section(onScreen(back, 'prove'), 'its07-prove-it');
  assert.match(returned, /\?prove=its-07[\s\S]*Reopen the Prove It/);
  assert.match(returned, /Returned for revision/);
}

function testKnowledgeCheckData() {
  const check = copy(run('ITS07_CHECK'));
  assert.equal(check.title, 'Knowledge Check');
  assert.equal(check.intro, undefined, 'the old intro is gone');
  assert.equal(check.questions.length, 5);
  assert.equal(run('ITS07_CHECK_PASS_TENTHS'), 7, 'the pass mark stays 70%');
  assert.deepEqual(check.questions.map((q) => q.answer), [1, 2, 1, 1, 2]);
  assert.match(check.questions[4].q, /escalate to the SOC/, 'the fifth question is on the SOC');
  check.questions.forEach((q, i) => {
    assert.equal(q.choices.length, 4, `question ${i + 1} has four choices`);
    assert.equal(q.ifWrong[q.answer], null, `question ${i + 1}: no If wrong line on the answer`);
    q.choices.forEach((_, c) => { if (c !== q.answer) assert.ok(q.ifWrong[c], `question ${i + 1} choice ${c}: an If wrong line`); });
    assert.ok(q.why, `question ${i + 1}: a Why line`);
    assert.match(q.why, /\(Lesson 6\.[123]\)\.$/, `question ${i + 1}: Lesson, not Reading`);
    q.ifWrong.forEach((line) => assert.ok(!line || !line.toLowerCase().includes(q.choices[q.answer].toLowerCase()), `question ${i + 1}: "${line}" names the answer`));
    // The choices move, so none may name a place.
    q.choices.forEach((choice) => assert.doesNotMatch(choice, /above|both a|^[A-D]\)/i));
    q.ifWrong.forEach((line) => { if (line) assert.doesNotMatch(line, /^[A-D]\)/); });
  });
}

async function testKnowledgeCheck() {
  const user = hdUser();
  fresh(user);
  const check = copy(run('ITS07_CHECK'));
  const right = check.questions.map((q) => q.answer);
  const wrong = (i) => (right[i] + 1) % 4;
  const act = run('M6.checkAction');
  const screen = () => onScreen(user, 'check');

  // Intro: the title, the AI box and Start, nothing else.
  let html = screen();
  assert.match(html, /<span aria-current="page">6\.10<\/span>/);
  assert.match(html, />6\.10 · Knowledge Check<\/h1>/);
  assert.match(html, /Answer without the assistance of AI\. No AI tools for knowledge checks\./);
  assert.match(html, /data-hdl-quiz="start"[^>]*>Start</);
  assert.doesNotMatch(html, /not graded|first answer|Question 1 of 5/i);

  // A question: no feedback while answering.
  act('start');
  html = screen();
  assert.match(html, /Question 1 of 5/);
  run('M6.checkChoose')(wrong(0));
  assert.doesNotMatch(screen(), /Correct|Incorrect|Not quite/);

  // 3 of 5: results, no save, no right answer shown, Retake and Review Lessons.
  sitCheck([wrong(0), wrong(1), right[2], right[3], right[4]]);
  html = screen();
  assert.match(html, />60%</);
  assert.match(html, /3 of 5 correct/);
  assert.match(html, /You need 70%\. Review the lessons, then retake it\./);
  assert.doesNotMatch(html, /CONGRATULATIONS/);
  assert.match(html, /<a class="hdl-continue" href="#\/program\/it-support\/module\/6"[^>]*>Review Lessons<\/a>/);
  assert.match(html, /Retake the Check/);
  const cards = resultCards(html);
  assert.equal(cards.length, 5, 'all five results at once');
  [0, 1].forEach((i) => {
    assert.match(cards[i], /Incorrect/);
    assert.ok(cards[i].includes(esc(check.questions[i].ifWrong[wrong(i)])), `question ${i + 1} explains the wrong choice`);
    assert.ok(!cards[i].includes(`<strong>${esc(check.questions[i].choices[right[i]])}</strong>`) && !cards[i].includes(esc(check.questions[i].why)), `question ${i + 1} never shows the right answer`);
  });
  assert.notEqual(LabRuntime.load(STATE_ID, user, {}).checkCompleted, true, 'a fail saves nothing');
  assert.equal(homeRow(page().view(user, HD), 'its07-checks').ticked, false);

  // Retake, 4 of 5: CONGRATULATIONS, saved once confirmed, with the answers and no score.
  act('retake');
  sitCheck([wrong(0), right[1], right[2], right[3], right[4]]);
  html = screen();
  assert.match(html, />80%</);
  assert.match(html, /CONGRATULATIONS!/);
  assert.match(html, /Saving…/);
  assert.equal(homeRow(page().view(user, HD), 'its07-checks').ticked, false, 'not Done while it saves');
  await flushSaves();
  html = screen();
  assert.match(html, /Saved\. 6\.10 counts as done on Module 6 Home/);
  assert.match(html, /Next: 6\.11 · A\+ Check: Malware/);
  const saved = LabRuntime.load(STATE_ID, user, {});
  assert.equal(saved.checkCompleted, true);
  assert.ok(saved.checkCompletedAt);
  assert.deepEqual(copy(saved.checkPicks), { 0: [wrong(0)], 1: [right[1]], 2: [right[2]], 3: [right[3]], 4: [right[4]] }, 'only the answers are saved');
  assert.deepEqual([saved.score, saved.bestScore], [0, 0], 'no score saved');
  assert.equal(inserts().length, 0, 'the check saves no attempt');
  assert.equal(homeRow(page().view(user, HD), 'its07-checks').ticked, true);

  // A lower retake never undoes the saved pass.
  act('retake');
  sitCheck(right.map((_, i) => wrong(i)));
  await flushSaves();
  assert.match(screen(), /Your earlier pass still counts on Module 6 Home/);
  assert.equal(LabRuntime.load(STATE_ID, user, {}).checkCompleted, true);
  assert.equal(homeRow(page().view(user, HD), 'its07-checks').ticked, true);
}

// A pass saved before this page moved to the engine (4 of 5 first picks, no
// picks saved) still counts, and a lower retake doesn't undo it.
async function testOlderPassStillCounts() {
  const user = hdUser({}, 'm06older');
  // The account's row, as the old page saved it.
  user.remoteCaseState = { 'its-07': { [STATE_ID]: { labId: STATE_ID, checkCompleted: true, checkCompletedAt: '2026-12-01T10:00:00.000Z', consoleStarted: false, consoleCompleted: false, savedAt: '2026-12-01T10:00:01.000Z' } } };
  fresh(user);
  assert.equal(homeRow(page().view(user, HD), 'its07-checks').ticked, true);
  assert.equal(run('M6.checks.check.at'), 'intro', 'no answers to show: the check opens on its intro');
  const right = copy(run('ITS07_CHECK')).questions.map((q) => q.answer);
  sitCheck(right.map((answer) => (answer + 1) % 4));
  await flushSaves();
  assert.equal(LabRuntime.load(STATE_ID, user, {}).checkCompleted, true, 'the older pass is kept');
  assert.equal(homeRow(page().view(user, HD), 'its07-checks').ticked, true);
}

// A save the account refuses: the results stay, nothing says Done, Try Again saves it.
async function testCheckSaveThatFails() {
  const user = hdUser({}, 'm06save');
  fresh(user);
  page().view(user, HD);
  const right = copy(run('ITS07_CHECK')).questions.map((q) => q.answer);
  const realPersist = ctx.persistModuleCaseState;
  ctx.persistModuleCaseState = async () => false;
  try {
    sitCheck(right);
    await quiet(flushSaves);
    const html = onScreen(user, 'check');
    assert.equal(LabRuntime.load(STATE_ID, user, {}).checkCompleted, false, 'a refused save takes the tick off');
    assert.match(html, /Your result didn’t save, so 6\.10 is not marked done yet/);
    assert.match(html, /data-hdl-quiz="retry"/);
    assert.match(html, />100%</, 'the results stay on screen');
    assert.equal(homeRow(page().view(user, HD), 'its07-checks').ticked, false);
  } finally {
    ctx.persistModuleCaseState = realPersist;
  }
  run('M6.checkAction')('retry');
  await flushSaves();
  assert.equal(LabRuntime.load(STATE_ID, user, {}).checkCompleted, true);
  assert.match(onScreen(user, 'check'), /Saved\. 6\.10 counts as done/);
}

/* ----------------------------------------------------- A+ Checks and deck */

async function testAplusChecks() {
  const checks = [['malware', 'ITS07_APLUS_MALWARE', 'aplusMalwareCheck', 'its07-aplus-malware'], ['software', 'ITS07_APLUS_SOFTWARE', 'aplusSoftwareCheck', 'its07-aplus-software']];
  ['ITS07_APLUS_MALWARE', 'ITS07_APLUS_SOFTWARE'].forEach((name) => copy(run(name)).questions.forEach((q, i) => {
    assert.equal(q.choices.length, 4, `${name} question ${i + 1} has four choices`);
    assert.equal(new Set(q.choices).size, 4, `${name} question ${i + 1}: four different choices`);
    assert.equal(q.ifWrong.length, 4);
    q.ifWrong.forEach((line, c) => assert.equal(Boolean(line), c !== q.answer, `${name} question ${i + 1} choice ${c}`));
    assert.ok(q.why);
    const answer = q.choices[q.answer].toLowerCase();
    const named = new RegExp(`\\b${answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
    q.ifWrong.forEach((line) => assert.ok(!line || !named.test(line.toLowerCase()), `${name} question ${i + 1}: "${line}" names the answer`));
  }));
  for (const [id, data, flag, target] of checks) {
    assert.equal(run(`${data}.questions.length`), 12);
    const user = hdUser({}, `m06${id}`);
    fresh(user);
    assert.equal(homeRow(page().view(user, HD), target).ticked, false);
    const right = copy(run(data)).questions.map((q) => q.answer);
    const sit = (correct) => {
      run(`M6.screen = '${id}'`);
      sitCheck(right.map((answer, i) => (i < correct ? answer : (answer + 1) % 4)));
      run('M6.screen = null');
    };
    // 8 of 12 is under 70%; 9 of 12 passes.
    sit(8);
    await flushSaves();
    assert.notEqual(LabRuntime.load(STATE_ID, user, {})[`${flag}Completed`], true, `${id}: 8 of 12 saves nothing`);
    run(`M6.screen = '${id}'`);
    run('M6.checkAction')('retake');
    sit(9);
    await flushSaves();
    const saved = LabRuntime.load(STATE_ID, user, {});
    assert.equal(saved[`${flag}Completed`], true);
    assert.ok(saved[`${flag}CompletedAt`]);
    assert.equal(Object.keys(saved[`${flag}Picks`]).length, 12);
    assert.notEqual(saved.checkCompleted, true, `${id}: the Knowledge Check keeps its own flag`);
    assert.equal(homeRow(page().view(user, HD), target).ticked, true);
    assert.equal(homeRow(page().view(user, HD), 'its07-checks').ticked, false);
  }
}

function testFlashcards() {
  const deck = copy(run('ITS07_CARDS'));
  assert.deepEqual([deck.sets.length, deck.cards.length, deck.cards.filter((c) => c.exam).length], [32, 241, 11]);
  assert.equal(new Set(deck.cards.map((card) => card.id)).size, 241, 'card ids are unique');
  deck.cards.forEach((card) => assert.ok(card.front && card.back && /^6\.[1-9]$/.test(card.lesson), card.id));
  // Line 2 is not left to the SOC: the PC comes off the network first.
  assert.doesNotMatch(JSON.stringify(deck), /SOC’s call/);
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  assert.ok(html.indexOf('id="its07-flashcards"') > 0 && html.indexOf('id="its07-flashcards"') < html.indexOf('id="its07-sources"'), 'the deck sits just before Sources');
  // The labs were 6.5 and 6.6 until 2026-12-29: those numbers are lessons now,
  // so no file may call them labs.
  ['portal/it-support-module-07.js', 'portal/it-support-module-07-player.js', 'portal/it-support-module-07-cards.js', 'portal/data.js', 'portal/admin-sheets/hdesk.js', 'ui/helpdesk-data.js', 'ui/helpdesk-coaches.js'].forEach((file) => {
    assert.doesNotMatch(fs.readFileSync(path.join(ROOT, file), 'utf8'), /Lab 6\.[1-9]\b|Lab 6\.1[0-2]\b|Assessment Lab \(6\.7\)/, `${file} has an old Module 6 lab number`);
  });
}

/* --------------------------------------------------------- Lab 6.13 save */

const labWork = (status = 'Resolved', id = 'HD-2176') => ({ version: 1, tickets: GUIDED_TICKETS.map((ticketId) => (ticketId === 'HD-2176'
  ? { id, number: 'INC0010486', status, console: { matrix: { impact: '3', urgency: '2', priority: 'P4' } } }
  : { id: ticketId, status: 'Resolved' })) });
const coachMessage = (source, work, student = studentOf(signedIn)) => ({ data: { type: 'mnt-coach-complete', id: 'hd-m07', nonce: 'c-1', student, work }, origin: SIM, source });

async function testGuidedLabSave() {
  // Unfinished work: nothing saved, the simulator hears why, and the page
  // asks the student to finish and resolve the ticket. The old lab's ticket
  // doesn't count.
  const withoutTicket = (id) => ({ version: 1, tickets: labWork().tickets.filter((ticket) => ticket.id !== id) });
  for (const work of [labWork('In Progress'), labWork('New'), labWork('Resolved', 'HD-2119'), withoutTicket('HD-2312'), withoutTicket('HD-2313'), { version: 1, tickets: [] }]) {
    const user = hdUser();
    fresh(user);
    page().view(user, HD);
    const { replies, source } = replyCatcher();
    await page().onMessage(coachMessage(source, work));
    assert.equal(inserts().length, 0);
    assert.deepEqual(replies.map((r) => [r.data.saved, r.data.reason]), [[false, 'incomplete']]);
    assert.match(section(page().view(user, HD), 'its07-lab-6-5'), /all three parts have to be finished\. Close the simulator tab, open the walkthrough again from this page/);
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

  // All three resolved: one Lab 6.13 attempt with the work and its parts, then
  // the page shows it complete (Practice It: no instructor review).
  user = hdUser();
  fresh(user);
  page().view(user, HD);
  catcher = replyCatcher();
  await page().onMessage(coachMessage(catcher.source, labWork()));
  assert.equal(inserts().length, 1, 'only Lab 6.13');
  const row = copy(inserts(GUIDED)[0].payload);
  assert.deepEqual([row.state, row.score, row.track_code], ['complete', null, 'HDESK']);
  assert.deepEqual(row.result.work.tickets.map((ticket) => ticket.id), GUIDED_TICKETS);
  assert.deepEqual(row.result.parts, GUIDED_TICKETS);
  assert.deepEqual(catcher.replies.map((r) => r.data.saved), [true]);
  assert.match(statusLine(page().view(user, HD), GUIDED), /^Lab 6\.13: Complete · /);
  // Finishing again sends nothing new.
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

/* --------------------------------------------------------- Lab 6.14 save */

const practiceMessage = (source, { student = studentOf(signedIn), tickets = TICKETS, origin = SIM, nonce = 'p-1', id = 'its-07' } = {}) => ({
  data: { type: 'mnt-practice-complete', id, nonce, student, tickets }, origin, source,
});

async function testPracticeSave() {
  // The page saves the same tickets the simulator's set needs done.
  const simData = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-data.js'), 'utf8');
  const complete = /'its-07': \{ title:'Module 6 practice tickets',[^}]*?complete:\[([^\]]*)\]/.exec(simData);
  const more = /parts2:\{ \.\.\.HD_ITS07_PRACTICE_EXTRA,[^}]*?complete:\[([^\]]*)\]/.exec(simData);
  assert.ok(complete && more, 'the its-07 practice set and what parts=2 adds');
  assert.deepEqual([complete[1], more[1]].join().match(/HD-\d+/g), TICKETS);

  let user = hdUser();
  fresh(user);
  page().view(user, HD);
  const { replies, source } = replyCatcher();
  await page().onMessage(practiceMessage(source));
  assert.equal(inserts().length, 1);
  const row = copy(inserts()[0].payload);
  assert.deepEqual([row.lab_key, row.state, row.score, row.track_code], [PRACTICE, 'complete', null, 'HDESK']);
  assert.deepEqual(row.result, { source: 'mnt-practice-complete', practiceSet: 'its-07', tickets: TICKETS, parts: TICKETS }, 'completion and ticket ids only');
  assert.deepEqual(replies, [{ data: { type: 'mnt-practice-received', id: 'its-07', nonce: 'p-1', saved: true }, origin: SIM }]);
  let html = page().view(user, HD);
  assert.equal(statusLine(html, PRACTICE), `Lab 6.14: Complete · ${DAY}`);
  assert.equal(homeRow(html, 'its07-practice-tickets').ticked, true);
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

  // Refused: wrong tickets, another student, signed out.
  for (const [name, fields, reason, setup] of [
    ['an old tab’s three tickets', { tickets: TICKETS.slice(0, 3) }, 'incomplete'],
    ['an extra ticket', { tickets: [...TICKETS, 'HD-2176'] }, 'incomplete'],
    ['the lab ticket instead', { tickets: ['HD-2176', ...TICKETS.slice(1)] }, 'incomplete'],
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
  // Module 5's set and another origin are not this page's.
  user = hdUser();
  fresh(user);
  const other = replyCatcher();
  await page().onMessage(practiceMessage(other.source, { id: 'its-03', tickets: ['HD-2181', 'HD-2182', 'HD-2183', 'HD-2186'] }));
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
  assert.ok(sheet.has({ lab_key: PRACTICE }), 'Lab 6.14 has a sheet');
  const base = { track_code: 'HDESK', student_id: 'synthetic', score: null, pass_threshold: 70, completed_at: '2026-11-24T15:00:00Z' };
  const html = sheet.render({ ...base, id: 'm06p-1', lab_key: PRACTICE, result: { source: 'mnt-practice-complete', practiceSet: 'its-07', tickets: TICKETS } });
  assert.match(html, /Module 6 · Lab 6\.14 · Practice tickets \(not graded\)/);
  assert.match(html, /HD-2177, HD-2178, HD-2179, HD-2314/);
  assert.match(html, /No: Practice It, no score and no answers saved/);
  assert.equal(copy(run('adminGradingLabMeta')({ lab_key: PRACTICE, track_code: 'HDESK' })).kind, 'PRACTICE IT');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: PRACTICE, track_code: 'HDESK' }), false, 'Lab 6.14 is never in the review queue');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: GUIDED, track_code: 'HDESK' }), false, 'nor is Lab 6.13, since the Prove It gates the module');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: PROVE, track_code: 'HDESK' }), true, 'the Prove It is');
  const guided = sheet.render({ ...base, id: 'm06g-1', lab_key: GUIDED, result: { source: 'mnt-coach-complete', work: { version: 1, tickets: [] } } });
  assert.match(guided, /Module 6 · Lab 6\.13 · Guided Lab: Endpoint Check/);
}

// The shared module menu fixes that came with this module (keyboard focus
// follows a chosen row; the highlight leaves a chosen row once its section has
// reached the line; a closed drawer is out of the Tab order). The browser
// behaviors are checked on hosted staging; this keeps the code in place.
function testMenuFixes() {
  const app = fs.readFileSync(path.join(ROOT, 'portal/app.js'), 'utf8');
  assert.equal((app.match(/target\.setAttribute\('tabindex', '-1'\); target\.focus\(\{ preventScroll: true \}\)/g) || []).length, 2, 'both menu click handlers move focus to the section');
  assert.match(app, /chosenBox\.bottom > 0 && chosenBox\.top > line\) return;/);
  const css = fs.readFileSync(path.join(ROOT, 'portal/module-labs.css'), 'utf8');
  assert.match(css, /pointer-events: none; visibility: hidden; transition: [^;]*visibility \.18s; \}/);
  assert.match(css, /\.mquick-nav-drawer:not\(\[hidden\]\) \{[^}]*visibility: visible; \}/);
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin/ci-check.sh'), 'utf8'), /^node tests\/hdesk-m06-page\.test\.js$/m);
}

/* -------------------------------------------------------------------- run */

(async () => {
  const tests = [testCatalogue, testPageContent, testDiagramsFit, testLabCards, testHome, testProveScreen, testKnowledgeCheckData, testKnowledgeCheck, testOlderPassStillCounts, testCheckSaveThatFails, testAplusChecks, testFlashcards, testGuidedLabSave, testPracticeSave, testInstructorSheets, testMenuFixes, testCiRunsThisFile];
  for (const test of tests) await test();
  console.log(`hdesk-m06-page: ${tests.length} tests passed`);
})().catch((error) => { console.error(error); process.exit(1); });
