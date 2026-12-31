// Help Desk Module 7 (key its-05) course page, portal/it-support-module-05.js,
// on the shared Help Desk Learn It engine (it-support-learn-engine.js), as
// Modules 2 and 5:
//
//   - The catalogue: Lab 7.17 (120 min), Lab 7.18 (90 min, Practice It) and the
//     Prove It (45 min) from the old 255-minute lab; 720 minutes in all, and
//     the parents keep ITHD-101.5 165 and ITHD-101.6 90 lab minutes. The Prove
//     It gates Module 7, and Labs 7.17 and 7.18 are Practice It.
//   - Module Home: shown as Module 7 in week 4; twelve lessons (7.1 to 7.12)
//     from four filed lesson keys; nineteen steps, counted from the step list;
//     no minutes; each reading's done mark on its own row; the flashcard deck.
//   - The diagrams fit their boxes at the engine's text sizes, and three of
//     them have a caption.
//   - The four checks (7.13 to 7.16, screens of their own): no feedback until
//     Submit; below 70% fails and shows no right answer; 70% saves its own
//     "complete" flag once confirmed (the two newest also keep the answers); a
//     lower retake, or a pass saved before the move to the engine or to twelve
//     questions, keeps the pass; a failed save keeps the results.
//   - The Prove It instructions screen (7.19) opens the simulator shift
//     (?prove=its-05), in its not started, submitted and returned states.
//   - Lab 7.17: the coach's Finish saves an attempt only when all four parts
//     are done.
//   - Lab 7.18: the practice set's message saves one completion record, for
//     all ten tickets.
//   - The instructor sheets: the new lab labels and the Lab 7.18 sheet.
//   - No file still uses the old lab numbers or the old A+ Check title.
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
// Module 7's page memory and player live in the shared Help Desk engine.
run("var M7 = HdeskLearn.get('its-05')");
ctx.render = () => {};
let signedIn = null;
ctx.currentUser = async () => signedIn;

const SIM = new URL(run('SIM_ORIGIN')).origin;
const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const page = () => run(`MODULE_LABS['it-support/7']`);
const studentOf = (user) => LabRuntime.anonymousStudentId(user);
const copy = (value) => JSON.parse(JSON.stringify(value));
const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const STATE_ID = 'its05-page-v1';
const GUIDED = 'lab-its-05-server-ad';
const PRACTICE = 'lab-its-05-practice-tickets';
const PROVE = 'lab-its-05-prove-it';
const TICKETS = ['HD-2191', 'HD-2192', 'HD-2194', 'HD-2195', 'HD-2326', 'HD-2327', 'HD-2328', 'HD-2329', 'HD-2330', 'HD-2331'];
const LAB_TICKETS = ['HD-2189', 'HD-2190', 'HD-2324', 'HD-2325'];
const READINGS = Array.from({ length: 12 }, (_, i) => i + 1);
const DAY = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const PAGE_FILE = path.join(ROOT, 'portal/it-support-module-05.js');

function hdUser(attempts = {}, name = 'm07page') {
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
  run('M7.loadedFor = null; M7.screen = null; M7.player = null');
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
const submitted = (at = '2026-11-25T15:00:00Z') => ({ completedAt: at, reviewedAt: null, redoRequested: false, supersededAt: null });
const checks = () => copy(run('ITS05_CHECKS'));
// A screen as the student sees it: a check id (7.13 to 7.16) or 'prove' (7.19).
function onScreen(user, name) {
  page().view(user, HD);
  run(`M7.screen = '${name}'`);
  const html = page().view(user, HD);
  run('M7.screen = null');
  return html;
}
// Every lesson page, drawn in turn.
function allPages() {
  const html = READINGS.flatMap((reading) => run(`ITS05_PLAYER[${reading}]`).map((_, i) => {
    run(`M7.player = { reading: ${reading}, page: ${i} }`);
    return run('M7.playerHtml')(HD);
  })).join('');
  run('M7.player = null; M7.ui = {}');
  return html;
}
// Answers every question of one check (one choice each) and submits.
function sitCheck(id, choices) {
  const act = run('M7.checkAction');
  act('start', id);
  choices.forEach((choice, i) => { run('M7.checkChoose')(choice, id); act(i < choices.length - 1 ? 'next' : 'submit', id); });
}
const resultCards = (html) => html.split('<li class="hdl-result ').slice(1).map((card) => card.slice(0, card.indexOf('</li>')));

/* ------------------------------------------------------------ catalogue */

function testCatalogue() {
  const m = HD.modules['its-05'];
  assert.deepEqual([m.number, m.week, m.durationMinutes, m.lessons, m.labs], [7, 4, 720, 4, 3]);
  assert.equal(m.title, 'Windows Server & Active Directory Administration', 'the filed title');
  assert.deepEqual(copy(m.curriculumItems.map((item) => [item.key, item.title, item.durationMinutes, item.parentAllocations.map((a) => [a.code, a.minutes])])), [
    ['its-05-lesson-01', 'Windows Server Roles & Server Manager', 120, [['ITHD-101.5', 120]]],
    ['its-05-lesson-02', 'File Sharing, Permissions & DNS/DHCP Role Awareness', 120, [['ITHD-101.5', 120]]],
    ['its-05-lesson-03', 'Logs, Services & Change Discipline', 75, [['ITHD-101.5', 75]]],
    ['its-05-lesson-04', 'Active Directory Structure: Domains, OUs, Users, Groups & Computer Objects', 150, [['ITHD-101.6', 150]]],
  ], 'the filed lesson keys, titles, minutes and parents');
  const labs = copy(run('LABS').filter((l) => l.module === 'its-05'));
  assert.deepEqual(labs.map((l) => [l.key, l.title, l.instructionalMinutes, l.phase || null, l.parentAllocations.map((a) => [a.code, a.minutes])]), [
    [GUIDED, 'Lab 7.17 · Guided Lab: the morning server check', 120, 'practice', [['ITHD-101.5', 90], ['ITHD-101.6', 30]]],
    [PRACTICE, 'Lab 7.18 · Practice tickets (not graded)', 90, 'practice', [['ITHD-101.5', 50], ['ITHD-101.6', 40]]],
    [PROVE, 'Module 7 · Prove It: Independent Ticket', 45, null, [['ITHD-101.5', 25], ['ITHD-101.6', 20]]],
  ]);
  // The parents keep the old lab's 165 and 90 minutes.
  const parent = (code) => labs.reduce((sum, l) => sum + l.parentAllocations.filter((a) => a.code === code).reduce((s, a) => s + a.minutes, 0), 0);
  assert.deepEqual([parent('ITHD-101.5'), parent('ITHD-101.6')], [165, 90]);
  const lessons = m.curriculumItems.reduce((sum, item) => sum + item.durationMinutes, 0);
  assert.equal(lessons + labs.reduce((sum, l) => sum + l.instructionalMinutes, 0), 720, 'lessons and labs still total 720');
  const text = JSON.stringify({ labs, summary: m.summary, objectives: m.curriculumItems.map((i) => i.objective) });
  assert.doesNotMatch(text, /HD-2108|HD-2117|Missing Drive|Vanishing|server VM|create a new OU|Module 0?5\b/i, 'no catalogue text names the old lab');
}

/* ----------------------------------------------------------------- page */

// Never a certification endorsement, partnership or pass guarantee.
function noEndorsement(text, where) {
  assert.doesNotMatch(text, /CompTIA[- ](certified|approved|endorsed|authorized|partner)|(endorsed|approved|certified|authorized) by CompTIA|official CompTIA|guarantee[sd]? (to |you (will |’ll )?)?pass|pass(ing)? (is )?guarantee|you(’ll| will) pass/i, `${where}: no endorsement or pass guarantee`);
}

function testPageContent() {
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  assert.match(html, /class="hdl-shell its05-shell"/);
  assert.match(html, /Module 7 · 12 Hours · Week 4/, 'the header shows Module 7, 720 minutes, week 4');
  assert.match(html, />Windows Server and Active Directory Administration<\/h1>/);
  assert.doesNotMatch(html, /its01-lesson"|data-its-reading-action|munified-nav|its01-hero/, 'the old lesson cards, rail, hero and inline checks are gone');
  assert.doesNotMatch(html, /id="its05-prove-it"|\?prove=/, 'Home has no Prove It section: it opens as a screen');
  const shown = words(html);
  // Nothing a student sees names the old number, a VM, building or CompTIA.
  const banned = /.{0,60}(Module 0?5\b|server VM|build a domain|CompTIA|220-1201|HD-2108|HD-2117).{0,60}/i.exec(shown);
  assert.equal(banned && banned[0], null, 'nothing a student sees names the old module, a VM, building a domain or CompTIA');
  assert.doesNotMatch(shown, /The Missing Drive|Vanishing Free Space/, 'nor the old lab title');
  assert.doesNotMatch(html, /comptia\.org/i);
  // The whole file, comments included.
  const source = fs.readFileSync(PAGE_FILE, 'utf8');
  // Two exceptions since 2026-12-30: the lessons quote the exam's wording
  // ("CompTIA writes …", as Module 6's page does), and Lesson 7.12 points back
  // to Module 5, which teaches net use (key its-03).
  assert.equal(HD.modules['its-03'].number, 5);
  assert.doesNotMatch(source.replace('You typed `net use` in Module 5.', ''), /Module 0?5\b|server VM|build a domain|CompTIA(?!(’s list says| writes| says| lists| calls)\b)|220-1201|HD-2108|HD-2117|Windows Server 20\d\d/i);
  assert.doesNotMatch(source, /five servers|Lab 7\.[12]\b/i, 'no server count and no old lab numbers');
  noEndorsement(source, 'the page file');
  // The player's feedback lines show only after a pick, so scan its source.
  noEndorsement(fs.readFileSync(path.join(ROOT, 'portal/it-support-module-05-player.js'), 'utf8'), 'the player file');
  // The objective: three plain sentences, then A+ Core 1 2.3 and 2.4; no
  // internal mapping notes (2026-12-20).
  assert.match(shown, /By the end of this module you can say what each server role/);
  assert.match(shown, /fix what the Service Desk may fix or escalate it with what you found\./);
  assert.match(shown, /A\+ Core 1: 2\.3 services provided by networked hosts · 2\.4 common network configuration concepts \(DNS, DHCP, VLAN\)\. A\+ Core 2 \(220-1202\): 2\.2, 4\.2, 4\.3, 4\.8\./);
  assert.doesNotMatch(shown, /Competencies:|hand on with evidence/);
  assert.doesNotMatch(shown, /\*\*|`/, 'no raw markup in the header text');

  // Every page together is the reading text a student can see
  // (hdesk-m07-player.test.js checks the block coverage).
  const all = allPages();
  READINGS.forEach((n) => assert.equal((all.match(new RegExp(`>Learn It · Lesson 7\\.${n}<`, 'g')) || []).length, run(`ITS05_PLAYER[${n}]`).length, `Lesson 7.${n} on each of its pages`));
  assert.doesNotMatch(words(all).replace('You typed net use in Module 5.', ''), /Reading \d|Module 0?5\b|server VM|HD-2108|HD-2117/i, 'students see Lesson N.M, never Reading N');
  noEndorsement(`${shown} ${words(all)} ${JSON.stringify(checks())} ${JSON.stringify(copy(run('ITS05_CARDS')))}`, 'what students read');
  // Five diagrams, each a wide and a narrow drawing.
  assert.equal((all.match(/<figure /g) || []).length, 5, 'five diagrams');
  ['One office, its servers, and what each one is responsible for', 'Two permission layers, and the one that wins', 'One person, or everyone?', 'Before you theorize, read what changed', 'How Active Directory is organized'].forEach((title) => {
    assert.equal((all.match(new RegExp(`role="img" aria-label="${esc(title).replace(/[?+]/g, '\\$&')}"`, 'g')) || []).length, 2, `${title}: a wide and a narrow drawing`);
  });
  // A diagram's caption shows once: in its figcaption, not again in the screen-reader text.
  [
    'An OU is where policy is linked. A security group is what grants access. They are not the same thing.',
    'The user gets the more restrictive of the two. Permissions are given to groups, never to one person.',
    'Each server role fails in its own way for users.',
    'Count who is affected before you choose who works it.',
    'Compare the time of a change with the time the symptom started.',
  ].forEach((caption) => assert.equal(all.split(esc(caption)).length - 1, 1, `the caption shows once: ${caption}`));
  // Key sentences from each lesson, as written.
  [
    'You report those; you don’t experiment on them.',
    'The user gets the more restrictive of the two.',
    'A scope serves one network (a subnet).',
    'is a symptom; “System 7034 at 08:12, first in 30 days” is evidence.',
    'Mixing those two up is the most common wrong diagnosis in this whole module.',
    'Security groups do that (Lesson 7.2).',
    'Delete nothing and move nothing',
  ].forEach((text) => assert.ok(all.includes(esc(text)), `the lessons show: ${text}`));
  // Commands and UNC paths render as code with one backslash.
  assert.match(all, /<code class="hdl-code">Test-NetConnection NS-FILE01 -Port 445<\/code>/);
  assert.match(all, /<code class="hdl-code">gpresult \/r<\/code>/);
  assert.ok(all.includes('<code class="hdl-code">\\\\SERVER\\Share</code>'), 'the UNC path, two leading backslashes');
  assert.doesNotMatch(words(all), /`/, 'no stray backticks');
  // The file the curriculum check reads: four lessons with the filed titles,
  // each its filed minutes plus its share of the lab (180, 180, 120, 240).
  const pairs = [...source.matchAll(/title:\s*'((?:[^'\\]|\\.)*)',\s*minutes:\s*(\d+)/g)].map((m) => [m[1].replace(/\\'/g, "'"), Number(m[2])]);
  assert.deepEqual(pairs, [
    ['Windows Server Roles & Server Manager', 180],
    ['File Sharing, Permissions & DNS/DHCP Role Awareness', 180],
    ['Logs, Services & Change Discipline', 120],
    ['Active Directory Structure: Domains, OUs, Users, Groups & Computer Objects', 240],
  ]);
}

// No diagram line is wider than the box it sits in (0.56 em a character, the
// estimate the drawing code wraps with) at the engine's sizes for that
// layout, and the warning items are red.
function testDiagramsFit() {
  const DG = copy(run('HdeskLearn.DG'));
  for (const key of ['servers', 'permissions', 'scope', 'timeline', 'tree']) {
    for (const layout of ['wide', 'narrow']) {
      const svg = run(`ITS05_DIAGRAM_DRAW.${key}('${layout}')`);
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
      boxes.forEach(([x, y, bw, bh]) => assert.ok(x + bw <= Number(w) + 1 && y + bh <= Number(h) + 1, `${key} ${layout}: a box fits`));
    }
  }
  ['wide', 'narrow'].forEach((layout) => {
    ['servers', 'permissions', 'tree'].forEach((key) => {
      assert.match(run(`ITS05_DIAGRAM_DRAW.${key}('${layout}')`), /class="its01-dg-box its05-dg-warn"/, `${key} ${layout}: the warning item is red`);
    });
  });
}

function testLabCards() {
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  const guided = section(html, 'its05-lab-7-8');
  assert.match(guided, /Lab 7\.17 · Guided Lab: the morning server check/);
  assert.match(guided, /\?coach=hd-m05&amp;restart=1&amp;student=[^"#]*&amp;parts=2#/, 'Lab 7.17 launches the hd-m05 coach with all its parts');
  assert.match(guided, /Start Lab 7\.17 walkthrough/);
  assert.match(guided, /A coach guides each step of all four parts\./);
  assert.doesNotMatch(guided, /\b\d+ steps\b/, 'no step count');
  assert.match(guided, /Feedback only, no score/);
  assert.match(guided, /Practice: not graded/, 'Lab 7.17 is Practice It');
  assert.doesNotMatch(guided, /Your instructor reviews/);
  const practice = section(html, 'its05-lab-7-9');
  assert.match(practice, /Lab 7\.18 · Practice tickets \(not graded\)/);
  assert.match(practice, /\?practice=its-05&amp;student=[^"#]*&amp;parts=2#/, 'Lab 7.18 opens practice set its-05 with all ten tickets');
  assert.doesNotMatch(`${guided}${practice}`, /(&amp;|\?)done=/, 'neither link says a ticket is already done');
  assert.match(practice, /Practice: not graded/);
  assert.match(practice, /7-A, 7-B, 7-D and 7-E[\s\S]*7-F to 7-H[\s\S]*7-I to 7-K/);
  assert.equal(statusLine(html, PRACTICE), 'Finish all ten tickets: resolve each one, assign it to the team that owns it, or convert it to its request.');
  // One lab count only: from the step list, never itsLabCounterText's line.
  assert.doesNotMatch(html, /Your progress:|Guided labs|Lab progress|Practice Labs/);
  // The lab cards show the split minutes.
  assert.deepEqual(['lab-its-05-server-ad', 'lab-its-05-practice-tickets', 'lab-its-05-prove-it'].map((k) => run(`LABS.find((l) => l.key === '${k}').instructionalMinutes`)), [120, 90, 45]);
  ['its05-check-learn', 'its05-check-aplus', 'its05-check-aplusSecurity', 'its05-check-aplusChange', 'its05-lab-7-9', 'its05-prove-it'].forEach((target) => assert.ok(homeRow(html, target), `${target} is always a link`));
  assert.doesNotMatch(html, /standard-its-05-assessment-module/);

  // Lab 7.17 is Practice It: a saved attempt reads Complete at once, with no instructor review.
  const saved = hdUser({ [GUIDED]: submitted() });
  fresh(saved);
  const savedHtml = page().view(saved, HD);
  assert.match(statusLine(savedHtml, GUIDED), /^Lab 7\.17: Complete · .+$/);
  assert.equal(homeRow(savedHtml, 'its05-lab-7-8').ticked, true);
  assert.doesNotMatch(savedHtml, /waiting for instructor review/);
}

/* ----------------------------------------------------------------- home */

function testHome() {
  const user = hdUser();
  fresh(user);
  let html = page().view(user, HD);
  // The counts come from the step list, not typed numbers.
  const steps = copy(run('ITS05_STEPS'));
  assert.equal(steps.filter((s) => s.reading !== undefined).length, 12, 'twelve lessons');
  assert.deepEqual(steps.map((s) => s.num), Array.from({ length: 19 }, (_, i) => `7.${i + 1}`));
  const count = (name) => steps.filter((s) => s.section === name).length;
  assert.deepEqual([count('learn'), count('practice'), count('prove')], [16, 2, 1]);
  assert.match(html, new RegExp(`0/${count('learn')} Done[\\s\\S]*0/${count('practice')} Done[\\s\\S]*0/${count('prove')} Passed`), 'the header boxes count Learn It, Practice It and Prove It');
  assert.match(html, /0 of 19 steps done/);
  assert.doesNotMatch(html, /about \d+ minutes|hours? left|minutes left/, 'no row shows minutes');
  assert.ok(steps.every((s) => s.about === undefined));
  assert.equal(homeRow(html, 'its05-reading-1').look, 'next');
  ['its05-reading-2', 'its05-reading-12', 'its05-check-learn', 'its05-check-aplus', 'its05-check-aplusSecurity', 'its05-check-aplusChange'].forEach((target) => assert.equal(homeRow(html, target).look, 'todo'));
  [
    ['its05-reading-3', /7\.3 · DNS and DHCP, as Roles/],
    ['its05-reading-6', /7\.6 · Servers, DNS and DHCP in the Exam’s Words/],
    ['its05-reading-12', /7\.12 · Scripting Basics/],
    ['its05-check-learn', /7\.13 · Knowledge Check/],
    ['its05-check-aplus', /7\.14 · A\+ Check: Servers, DNS and DHCP/],
    ['its05-check-aplusSecurity', /7\.15 · A\+ Check: Windows Security/],
    ['its05-check-aplusChange', /7\.16 · A\+ Check: Change, Backup and Scripting/],
    ['its05-lab-7-8', /7\.17 · Guided Lab/],
    ['its05-lab-7-9', /7\.18 · Practice Tickets/],
    ['its05-prove-it', /7\.19 · Assessment Lab/],
  ].forEach(([target, text]) => assert.match(homeRow(html, target).text, text));
  // The deck sits after the labs and before Sources, and every set names a lesson step.
  const deckAt = html.indexOf('id="its05-flashcards"');
  assert.ok(deckAt > html.indexOf('id="its05-lab-7-9"') && deckAt < html.indexOf('id="its05-sources"'), 'the flashcard deck');
  const deck = copy(run('ITS05_CARDS'));
  assert.deepEqual([deck.sets.length, deck.cards.length], [35, 209]);
  assert.equal(new Set(deck.cards.map((card) => card.id)).size, deck.cards.length, 'card ids are unique');
  deck.sets.forEach((set) => assert.ok(steps.some((s) => s.num === set.lesson && s.reading !== undefined), `set ${set.id}: lesson ${set.lesson}`));

  // Each reading's done mark counts on its own: 7.3 done does not make 7.2 done.
  const state = run('itsReadingsState')(user, 'its-05');
  LabRuntime.saveCaseState('its-05-readings-v1', 'its-05', user, { ...state, readings: { 'its-05-reading-1': '2026-12-17T12:00:00Z', 'its-05-reading-3': '2026-12-17T12:30:00Z' } });
  html = page().view(user, HD);
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => homeRow(html, `its05-reading-${n}`).look), ['done', 'next', 'done', 'todo', 'todo']);
  assert.match(html, /2\/16 Done/);

  // Prove It: waiting is not passed; returned shows Returned; only an approval passes.
  const proveRow = (attempt) => {
    const u = hdUser({ [PROVE]: attempt });
    fresh(u);
    const view = page().view(u, HD);
    return { view, row: homeRow(view, 'its05-prove-it') };
  };
  assert.match(proveRow(submitted()).row.text, /In Review/);
  assert.match(proveRow(submitted()).view, /0\/1 Passed/);
  assert.match(proveRow({ ...submitted(), reviewedAt: '2026-11-25T15:00:00Z', redoRequested: true }).row.text, /Returned/);
  assert.match(proveRow({ ...submitted(), reviewedAt: '2026-11-25T15:00:00Z' }).view, /1\/1 Passed/);
}

/* ---------------------------------------------- 7.13 to 7.16 and 7.19 screens */

function testProveScreen() {
  // The Prove It opens once both labs are submitted (2026-12-26).
  const user = hdUser({ [GUIDED]: submitted(), [PRACTICE]: submitted() });
  fresh(user);
  const html = onScreen(user, 'prove');
  const card = section(html, 'its05-prove-it');
  assert.match(html, /<li><a href="#\/program\/it-support\/module\/7">Module 7<\/a><\/li>\s*<li><span aria-current="page">7\.19<\/span>/, 'breadcrumb … › Module 7 › 7.19');
  assert.match(card, /Prove It · Graded by Your Instructor/);
  assert.match(card, />Module 7 · Prove It: Independent Ticket<\/h1>/);
  assert.ok(card.includes(esc(run('ITS05_PROVE_SUMMARY'))), 'the old Prove It card text, word for word');
  assert.match(card, /<ul class="hdl-prove-facts">(<li>\d+ tickets<\/li>)?<li>No coach<\/li><\/ul>/, 'no minutes row');
  ['Before You Start', 'Work alone. Don’t put any course content into an AI tool.',
    'There are no hints and no right/wrong feedback while you work.', 'Your instructor reviews your work and sets your grade.',
    'Once you submit, Module 8 opens, even before it’s graded.', 'If your result is under 70%, your instructor will ask you to review and redo it.'].forEach((text) => assert.ok(card.includes(esc(text)), `the card shows ${text}`));
  // Module 8 is the next module by number, and only the Prove It gates Module 7.
  assert.equal(HD.modules['its-06'].number, 8);
  assert.deepEqual(copy(run('moduleRequiredLabKeys')(HD, 'its-05', hdUser())), [PROVE]);
  // No module lock (Start Here is Module 1's only); the Prove It's own lock is the engine's.
  assert.equal(run('M7.config.lock'), undefined);
  // Start opens the simulator exactly as before; Not Yet goes back to Module Home.
  assert.match(card, /<a class="hdl-continue" data-hdl-prove-launch href="[^"]*\?prove=its-05&amp;student=[^"]*" target="_blank" rel="opener">[\s\S]*?Start Prove It<\/a>/);
  assert.match(card, /<a class="hdl-back" href="#\/program\/it-support\/module\/7">Not Yet<\/a>/);
  assert.match(statusLine(card, PROVE), /Press Submit in the simulator when you finish the ticket\./, 'one ticket, not a queue');
  // Drawing the screen starts nothing.
  assert.equal(inserts().length, 0);

  // The old guided-lab line is gone.
  assert.doesNotMatch(card, /the guided lab, first/);
  // Submitted: nothing left to open, no instructions, the status line.
  const proved = hdUser({ [PROVE]: submitted() });
  fresh(proved);
  const sent = section(onScreen(proved, 'prove'), 'its05-prove-it');
  assert.doesNotMatch(sent, /\?prove=|Before You Start|Not Yet/, 'a submitted Prove It opens nothing');
  assert.match(statusLine(sent, PROVE), /waiting for instructor review/);
  // Returned: Reopen, and the redo notice.
  const back = hdUser({ [PROVE]: { ...submitted(), reviewedAt: '2026-11-25T15:00:00Z', redoRequested: true } });
  fresh(back);
  const returned = section(onScreen(back, 'prove'), 'its05-prove-it');
  assert.match(returned, /\?prove=its-05[\s\S]*Reopen the Prove It/);
  assert.match(returned, /Returned for revision/);
}

function testKnowledgeCheckData() {
  const all = checks();
  assert.deepEqual(Object.keys(all), ['learn', 'aplus', 'aplusSecurity', 'aplusChange']);
  // Each check's saved fields. The two added on 2026-12-30 also keep the answers.
  assert.deepEqual(copy(run('Object.fromEntries(Object.entries(M7.config.checks).map(([id, c]) => [id, [c.saved, c.passTenths]]))')), {
    learn: [['learnCheckCompleted', 'learnCheckCompletedAt'], 7],
    aplus: [['aplusCheckCompleted', 'aplusCheckCompletedAt'], 7],
    aplusSecurity: [['aplusSecurityCheckCompleted', 'aplusSecurityCheckCompletedAt', 'aplusSecurityCheckPicks'], 7],
    aplusChange: [['aplusChangeCheckCompleted', 'aplusChangeCheckCompletedAt', 'aplusChangeCheckPicks'], 7],
  });
  assert.equal(run('ITS05_CHECK_PASS_TENTHS'), 7, 'the pass mark stays 70%');
  assert.equal(all.learn.title, 'Knowledge Check');
  assert.deepEqual([all.aplus.title, all.aplusSecurity.title, all.aplusChange.title], ['A+ Check: Servers, DNS and DHCP', 'A+ Check: Windows Security', 'A+ Check: Change, Backup and Scripting']);
  Object.values(all).forEach((check) => assert.equal(check.intro, undefined, 'the old intro is gone'));
  assert.equal(all.learn.questions.length, 6, 'Knowledge Check: six questions');
  assert.deepEqual([all.aplus, all.aplusSecurity, all.aplusChange].map((check) => check.questions.length), [12, 12, 12], 'A+ Checks: twelve questions each');
  assert.deepEqual(all.aplus.questions.map((q) => q.choices[q.answer]), ['DHCP', 'A', 'Syslog', 'A reservation', 'Proxy server', 'Database server', 'MX', 'An exclusion', 'Discover', 'It renews its lease about halfway through, every time', 'Kerberos', 'The IPS']);
  assert.deepEqual(all.learn.questions.map((q) => q.choices[q.answer]), ['The security group', 'Read', 'The company policies linked to that OU don’t apply to it', 'The OU that holds the HR computers', 'Escalate with both events and don’t start it again', 'One scope serves one VLAN']);
  for (const [id, check] of Object.entries(all)) {
    check.questions.forEach((q, i) => {
      assert.equal(q.choices.length, 4, `${id} ${i + 1}: four choices`);
      assert.equal(q.ifWrong[q.answer], null, `${id} ${i + 1}: no If wrong line on the answer`);
      q.choices.forEach((_, c) => { if (c !== q.answer) assert.ok(q.ifWrong[c], `${id} ${i + 1} choice ${c}: an If wrong line`); });
      assert.ok(q.why, `${id} ${i + 1}: a Why line`);
      assert.doesNotMatch(q.why, /Reading \d/, `${id} ${i + 1}: Lesson, not Reading`);
      // The letters move with the shuffle, so no line names one.
      [q.why, ...q.ifWrong].forEach((line) => { if (line) assert.doesNotMatch(line, /\b[A-D]\)|\(\*?[A-D]\*?\)|\*[A-D]\*/, `${id} ${i + 1}: no letter in "${line}"`); });
      // Knowledge Check: a one-word answer ("Read") shows up in ordinary sentences, so only longer ones are tested.
      if (id === 'learn') {
        if (q.choices[q.answer].length > 12) q.ifWrong.forEach((line) => assert.ok(!line || !line.toLowerCase().includes(q.choices[q.answer].toLowerCase()), `${id} ${i + 1}: "${line}" names the answer`));
        return;
      }
      // A+ Checks: no wrong choice's line holds the answer. The one-letter
      // answer "A" (the DNS record) is matched as the phrase "A record".
      const answer = q.choices[q.answer].replace(/`/g, '');
      const named = answer === 'A' ? /\bA record\b/
        : new RegExp(`(?<!\\w)${answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\w)`, 'i');
      q.ifWrong.forEach((line) => assert.ok(!line || !named.test(line.replace(/`/g, '')), `${id} ${i + 1}: "${line}" names the answer`));
    });
  }
  // Question 4 of the Knowledge Check is the new one; the others keep their places.
  const q4 = all.learn.questions[3];
  assert.equal(q4.q, 'A new screen-lock rule must reach the HR department’s computers and no others. Where is its policy linked?');
  assert.deepEqual(q4.choices, ['The whole `northstar.example` domain', 'The OU that holds the HR computers', 'The default `CN=Computers` container', 'A distribution group of HR staff']);
  // An OU link puts its computers in scope; it never says the policy applies to everything (2026-12-17).
  assert.equal(q4.why, 'Linking the policy to the HR computers’ OU puts those computers in its scope, and no other department’s.');
  assert.deepEqual(q4.ifWrong, ['A link there puts every computer in the domain in scope, not only one department’s.', null, 'Department policies do not apply to computers in that container.', 'That kind of group is an email list. It does not carry policy.']);
  assert.doesNotMatch(JSON.stringify(all.learn), /shared drive is missing|Can anyone else on your team open it/);
  // The If wrong lines that hinted at the answer, rewritten.
  assert.equal(all.learn.questions[0].ifWrong[2], 'Check what each one is used for before you count both.');
  assert.equal(all.learn.questions[0].ifWrong[3], 'Think about what permissions on a folder are given to.');
  assert.equal(all.learn.questions[2].ifWrong[0], 'The user can sign in. Think about what depends on where the computer object sits.');
  assert.equal(all.learn.questions[2].ifWrong[3], 'Where a computer object sits does matter. Think about what is linked to an OU.');
  assert.equal(all.learn.questions[4].ifWrong[0], 'A second start hides evidence, and the runbook allows only one.');
  assert.equal(all.aplus.questions[1].ifWrong[3], 'An AAAA record holds an IPv6 address.');
}

async function testKnowledgeChecks() {
  for (const [id, step, total, needed, next] of [
    ['learn', '7.13', 6, 5, '7.14 · A+ Check: Servers, DNS and DHCP'],
    ['aplus', '7.14', 12, 9, '7.15 · A+ Check: Windows Security'],
    ['aplusSecurity', '7.15', 12, 9, '7.16 · A+ Check: Change, Backup and Scripting'],
    ['aplusChange', '7.16', 12, 9, '7.17 · Guided Lab'],
  ]) {
    const [flag, at, picks] = [`${id}CheckCompleted`, `${id}CheckCompletedAt`, `${id}CheckPicks`];
    const keepsPicks = id === 'aplusSecurity' || id === 'aplusChange';
    const user = hdUser({}, `m07check${id}`);
    fresh(user);
    const check = checks()[id];
    const right = check.questions.map((q) => q.answer);
    const wrong = (i) => (right[i] + 1) % 4;
    const act = run('M7.checkAction');
    const screen = () => onScreen(user, id);
    const target = `its05-check-${id}`;
    const others = Object.keys(checks()).filter((key) => key !== id).map((key) => `${key}CheckCompleted`);

    // Intro: the title, the AI box and Start, nothing else.
    let html = screen();
    assert.match(html, new RegExp(`<span aria-current="page">${step.replace('.', '\\.')}</span>`));
    assert.match(html, new RegExp(`>${step.replace('.', '\\.')} · ${esc(check.title).replace(/[()+]/g, '\\$&')}</h1>`));
    assert.match(html, /Answer without the assistance of AI\. No AI tools for knowledge checks\./);
    assert.match(html, /data-hdl-quiz="start"[^>]*>Start</);
    assert.doesNotMatch(html, /not graded|first answer|Question 1 of/i);

    // A question: no feedback while answering.
    act('start', id);
    html = screen();
    assert.match(html, new RegExp(`Question 1 of ${total}`));
    run('M7.checkChoose')(wrong(0), id);
    assert.doesNotMatch(screen(), /Correct|Incorrect|Not quite/);

    // Below 70%: results, no save, no right answer shown, Retake and Review Lessons.
    const failing = right.map((answer, i) => (i < total - needed + 1 ? wrong(i) : answer));
    sitCheck(id, failing);
    html = screen();
    assert.match(html, new RegExp(`${total - (total - needed + 1)} of ${total} correct`));
    assert.match(html, /You need 70%\. Review the lessons, then retake it\./);
    assert.doesNotMatch(html, /CONGRATULATIONS/);
    assert.match(html, /<a class="hdl-continue" href="#\/program\/it-support\/module\/7"[^>]*>Review Lessons<\/a>/);
    assert.match(html, /Retake the Check/);
    const cards = resultCards(html);
    assert.equal(cards.length, total, 'all results at once');
    assert.match(cards[0], /Incorrect/);
    assert.ok(cards[0].includes(esc(check.questions[0].ifWrong[wrong(0)])), 'question 1 explains the wrong choice');
    assert.ok(!cards[0].includes(`<strong>${esc(check.questions[0].choices[right[0]])}</strong>`) && !cards[0].includes(esc(check.questions[0].why)), 'question 1 never shows the right answer');
    assert.notEqual(LabRuntime.load(STATE_ID, user, {})[flag], true, 'a fail saves nothing');
    assert.equal(homeRow(page().view(user, HD), target).ticked, false);

    // Retake with exactly the pass mark (5 of 6, 9 of 12): CONGRATULATIONS, saved once confirmed, with no score.
    act('retake', id);
    const passing = right.map((answer, i) => (i < total - needed ? wrong(i) : answer));
    sitCheck(id, passing);
    html = screen();
    assert.match(html, /CONGRATULATIONS!/);
    assert.match(html, /Saving…/);
    assert.equal(homeRow(page().view(user, HD), target).ticked, false, 'not Done while it saves');
    await flushSaves();
    html = screen();
    assert.match(html, new RegExp(`Saved\\. ${step.replace('.', '\\.')} counts as done on Module 7 Home`));
    assert.ok(html.includes(esc(`Next: ${next}`)) || html.includes(`Next: ${next}`.replace('&', '&amp;')), `next step: ${next}`);
    const saved = LabRuntime.load(STATE_ID, user, {});
    assert.equal(saved[flag], true);
    assert.ok(saved[at]);
    others.forEach((other) => assert.notEqual(saved[other], true, `${other} is still open`));
    assert.deepEqual(Object.keys(saved).filter((k) => /answer|pick/i.test(k) && saved[k] !== null), keepsPicks ? [picks] : [], 'only the two newest checks save answers');
    if (keepsPicks) assert.deepEqual(copy(saved[picks]), Object.fromEntries(passing.map((choice, i) => [i, [choice]])));
    assert.deepEqual([saved.score, saved.bestScore], [0, 0], 'no score saved');
    assert.equal(inserts().length, 0, 'the check saves no attempt');
    assert.equal(homeRow(page().view(user, HD), target).ticked, true);

    // A lower retake never undoes the saved pass.
    act('retake', id);
    sitCheck(id, right.map((_, i) => wrong(i)));
    await flushSaves();
    assert.match(screen(), new RegExp(`Your earlier pass still counts on Module 7 Home`));
    assert.equal(LabRuntime.load(STATE_ID, user, {})[flag], true);
    assert.equal(homeRow(page().view(user, HD), target).ticked, true);
  }
}

// A pass saved before this page moved to the engine (the flag and its time,
// no picks), when the A+ Check had eight questions, still counts, and a lower
// retake doesn't undo it.
async function testOlderPassStillCounts() {
  const user = hdUser({}, 'm07older');
  user.remoteCaseState = { 'its-05': { [STATE_ID]: { labId: STATE_ID, learnCheckCompleted: true, learnCheckCompletedAt: '2026-12-01T10:00:00.000Z', aplusCheckCompleted: true, aplusCheckCompletedAt: '2026-12-01T10:05:00.000Z', consoleStarted: false, consoleCompleted: false, savedAt: '2026-12-01T10:05:01.000Z' } } };
  fresh(user);
  const html = page().view(user, HD);
  assert.equal(homeRow(html, 'its05-check-learn').ticked, true);
  assert.equal(homeRow(html, 'its05-check-aplus').ticked, true);
  for (const id of ['learn', 'aplus']) {
    assert.equal(run(`M7.checks.${id}.at`), 'intro', `${id}: no answers to show, so the check opens on its intro`);
    sitCheck(id, checks()[id].questions.map((q) => (q.answer + 1) % 4));
    await flushSaves();
    assert.equal(LabRuntime.load(STATE_ID, user, {})[`${id}CheckCompleted`], true, `${id}: the older pass is kept`);
    assert.equal(homeRow(page().view(user, HD), `its05-check-${id}`).ticked, true);
  }
}

// A save the account refuses: the results stay, nothing says Done, Try Again saves it.
async function testCheckSaveThatFails() {
  const user = hdUser({}, 'm07save');
  fresh(user);
  page().view(user, HD);
  const right = checks().aplus.questions.map((q) => q.answer);
  const realPersist = ctx.persistModuleCaseState;
  ctx.persistModuleCaseState = async () => false;
  try {
    sitCheck('aplus', right);
    await quiet(flushSaves);
    const html = onScreen(user, 'aplus');
    assert.equal(LabRuntime.load(STATE_ID, user, {}).aplusCheckCompleted, false, 'a refused save takes the tick off');
    assert.match(html, /Your result didn’t save, so 7\.14 is not marked done yet/);
    assert.match(html, /data-hdl-quiz="retry"/);
    assert.match(html, />100%</, 'the results stay on screen');
    assert.equal(homeRow(page().view(user, HD), 'its05-check-aplus').ticked, false);
  } finally {
    ctx.persistModuleCaseState = realPersist;
  }
  run('M7.checkAction')('retry', 'aplus');
  await flushSaves();
  assert.equal(LabRuntime.load(STATE_ID, user, {}).aplusCheckCompleted, true);
  assert.match(onScreen(user, 'aplus'), /Saved\. 7\.14 counts as done/);
}

/* --------------------------------------------------------- Lab 7.17 save */

const checkTicket = (status = 'Resolved', id = 'HD-2189') => ({ id, number: 'INC0010500', status, console: { matrix: { impact: '3', urgency: '3', priority: 'P5' } } });
const raisedTicket = (raisedFrom = 'HD-2189') => ({ id: 'HD-2190', number: 'INC0010501', status: 'Assigned', ...(raisedFrom ? { raisedFrom } : {}), console: { matrix: { impact: '2', urgency: '2', priority: 'P3' } } });
const partTickets = () => [{ id: 'HD-2324', status: 'Resolved' }, { id: 'HD-2325', status: 'Closed' }];
// A finished walkthrough. Each unfinished case below breaks exactly one thing.
const labWork = (tickets = [checkTicket(), raisedTicket(), ...partTickets()], parts = ['B', 'C', 'D']) => ({ version: 1, tickets, parts });
const coachMessage = (source, work, student = studentOf(signedIn)) => ({ data: { type: 'mnt-coach-complete', id: 'hd-m05', nonce: 'c-1', student, work }, origin: SIM, source });

async function testGuidedLabSave() {
  // Unfinished work: nothing saved and the simulator hears why. The check
  // must be resolved, HD-2190 must have been raised from it, the tickets of
  // Parts B and C must be there and the coach must have seen B, C and D done.
  for (const [name, work] of [
    ['the check not resolved', labWork([checkTicket('In Progress'), raisedTicket(), ...partTickets()])],
    ['nothing raised', labWork([checkTicket(), ...partTickets()])],
    ['not raised from a ticket', labWork([checkTicket(), raisedTicket(null), ...partTickets()])],
    ['raised from another ticket', labWork([checkTicket(), raisedTicket('HD-2191'), ...partTickets()])],
    ['the old lab’s ticket', labWork([checkTicket('Resolved', 'HD-2108'), raisedTicket(), ...partTickets()])],
    ['no HD-2324', labWork([checkTicket(), raisedTicket(), partTickets()[1]])],
    ['no HD-2325', labWork([checkTicket(), raisedTicket(), partTickets()[0]])],
    ['Part B not done', labWork(undefined, ['C', 'D'])],
    ['Part C not done', labWork(undefined, ['B', 'D'])],
    ['Part D not done', labWork(undefined, ['B', 'C'])],
    ['an old tab’s Part A only', { version: 1, tickets: [checkTicket(), raisedTicket()] }],
    ['no tickets', labWork([])],
  ]) {
    const user = hdUser();
    fresh(user);
    page().view(user, HD);
    const { replies, source } = replyCatcher();
    await page().onMessage(coachMessage(source, work));
    assert.equal(inserts().length, 0, name);
    assert.deepEqual(replies.map((r) => [r.data.saved, r.data.reason]), [[false, 'incomplete']], name);
    assert.match(section(page().view(user, HD), 'its05-lab-7-8'), /all four parts have to be finished/, name);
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

  // All four parts finished: one Lab 7.17 attempt, then the page shows it
  // complete (Practice It since the Prove It gates Module 7).
  user = hdUser();
  fresh(user);
  page().view(user, HD);
  catcher = replyCatcher();
  await page().onMessage(coachMessage(catcher.source, labWork()));
  assert.equal(inserts().length, 1, 'only Lab 7.17');
  const row = copy(inserts(GUIDED)[0].payload);
  assert.deepEqual([row.state, row.score, row.track_code], ['complete', null, 'HDESK']);
  assert.deepEqual(row.result.work.tickets.map((t) => [t.id, t.raisedFrom || null]), LAB_TICKETS.map((id) => [id, id === 'HD-2190' ? 'HD-2189' : null]));
  assert.deepEqual(row.result.parts, [...LAB_TICKETS, 'part-D'], 'Part D has no ticket, so it is saved as part-D');
  assert.deepEqual(catcher.replies.map((r) => r.data.saved), [true]);
  assert.match(statusLine(page().view(user, HD), GUIDED), /^Lab 7\.17: Complete · /);
  await page().onMessage(coachMessage(replyCatcher().source, labWork()));
  assert.equal(inserts().length, 1, 'finishing again sends nothing new');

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

/* --------------------------------------------------------- Lab 7.18 save */

const practiceMessage = (source, { student = studentOf(signedIn), tickets = TICKETS, origin = SIM, nonce = 'p-1', id = 'its-05' } = {}) => ({
  data: { type: 'mnt-practice-complete', id, nonce, student, tickets }, origin, source,
});

async function testPracticeSave() {
  // The page saves the same tickets the simulator's set needs done.
  const simData = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-data.js'), 'utf8');
  const complete = /'its-05': \{ title:'Module 7 practice tickets',[^}]*?complete:\[([^\]]*)\]/.exec(simData);
  const more = /'its-05': \{ title:'Module 7 practice tickets',[\s\S]*?parts2:\{ tickets:\[[^\]]*\], complete:\[([^\]]*)\]/.exec(simData);
  assert.ok(complete && more, 'the its-05 practice set and what parts=2 adds');
  assert.deepEqual([complete[1], more[1]].join().match(/HD-\d+/g), TICKETS);

  let user = hdUser();
  fresh(user);
  page().view(user, HD);
  const { replies, source } = replyCatcher();
  await page().onMessage(practiceMessage(source));
  assert.equal(inserts().length, 1);
  const row = copy(inserts()[0].payload);
  assert.deepEqual([row.lab_key, row.state, row.score, row.track_code], [PRACTICE, 'complete', null, 'HDESK']);
  assert.deepEqual(row.result, { source: 'mnt-practice-complete', practiceSet: 'its-05', tickets: TICKETS, parts: TICKETS }, 'completion and ticket ids only');
  assert.deepEqual(replies, [{ data: { type: 'mnt-practice-received', id: 'its-05', nonce: 'p-1', saved: true }, origin: SIM }]);
  const html = page().view(user, HD);
  assert.equal(statusLine(html, PRACTICE), `Lab 7.18: Complete · ${DAY}`);
  assert.equal(homeRow(html, 'its05-lab-7-9').ticked, true);
  await page().onMessage(practiceMessage(source, { nonce: 'p-2' }));
  assert.equal(inserts().length, 1, 'again: answered as saved, nothing inserted');

  // Already in the database (another browser saved it): not saved twice.
  user = hdUser();
  fresh(user);
  ctx.supabaseResponder = (call) => (call.table === 'lab_attempts' && call.op === 'select' ? { data: [{ completed_at: '2026-11-25T15:00:00Z', reviewed_at: null, redo_requested: false, superseded_at: null }], error: null } : { data: null, error: null });
  const known = replyCatcher();
  await page().onMessage(practiceMessage(known.source));
  assert.equal(inserts().length, 0);
  assert.deepEqual(known.replies.map((r) => r.data.saved), [true]);

  // Refused: wrong tickets, another student, signed out.
  for (const [name, fields, reason, setup] of [
    ['an old tab’s four tickets', { tickets: TICKETS.slice(0, 4) }, 'incomplete'],
    ['nine tickets', { tickets: TICKETS.slice(0, 9) }, 'incomplete'],
    ['an extra ticket', { tickets: [...TICKETS, 'HD-2202'] }, 'incomplete'],
    ['the removed ticket with the rest', { tickets: [...TICKETS, 'HD-2193'] }, 'incomplete'],
    ['a related record instead', { tickets: [...TICKETS.slice(0, 9), 'HD-2202'] }, 'incomplete'],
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
  // Module 6's set and another origin are not this page's.
  user = hdUser();
  fresh(user);
  const other = replyCatcher();
  await page().onMessage(practiceMessage(other.source, { id: 'its-07', tickets: ['HD-2177', 'HD-2178', 'HD-2179'] }));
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
  assert.doesNotMatch(statusLine(page().view(user, HD), PRACTICE), /Complete/);
}

/* ------------------------------------------------------ instructor sheets */

function testInstructorSheets() {
  const sheet = run('AdminSubmissionSheet');
  assert.ok(sheet.has({ lab_key: PRACTICE }), 'Lab 7.18 has a sheet');
  const base = { track_code: 'HDESK', student_id: 'synthetic', score: null, pass_threshold: 70, completed_at: '2026-11-25T15:00:00Z' };
  // A record saved before ticket 7-C was removed still reads with its five ids.
  const html = sheet.render({ ...base, id: 'm07p-1', lab_key: PRACTICE, result: { source: 'mnt-practice-complete', practiceSet: 'its-05', tickets: ['HD-2191', 'HD-2192', 'HD-2193', 'HD-2194', 'HD-2195'] } });
  assert.match(html, /Module 7 · Lab 7\.18 · Practice tickets \(not graded\)/);
  assert.match(html, /HD-2191, HD-2192, HD-2193, HD-2194, HD-2195/);
  assert.match(html, /No: Practice It, no score and no answers saved/);
  assert.equal(copy(run('adminGradingLabMeta')({ lab_key: PRACTICE, track_code: 'HDESK' })).kind, 'PRACTICE IT');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: PRACTICE, track_code: 'HDESK' }), false, 'Lab 7.18 is never in the review queue');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: GUIDED, track_code: 'HDESK' }), false, 'nor is Lab 7.17, since the Prove It gates the module');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: PROVE, track_code: 'HDESK' }), true, 'the Prove It is reviewed');
  const guided = sheet.render({ ...base, id: 'm07g-1', lab_key: GUIDED, result: { source: 'mnt-coach-complete', work: { version: 1, tickets: [] } } });
  assert.match(guided, /Module 7 · Lab 7\.17 · Guided Lab: the morning server check/);
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin/ci-check.sh'), 'utf8'), /^node tests\/hdesk-m07-page\.test\.js$/m);
}

/* ------------------------------------------------------- the change request */

// Part C's change request has 18 fields, typed ones up to 300 characters. The
// saved work keeps all of them: attempts are never updated, so a cut is for good.
function testChangeRequestIsKept() {
  const fields = Array.from({ length: 18 }, (_, i) => ({ id: `f${i}`, label: `Field ${i}`, value: 'x'.repeat(300) }));
  const approval = 'Pre-approved (standard change)';
  const work = run('itsCleanCoachWork')({ version: 1, tickets: [{ id: 'HD-2325', console: { request: { item: 'Network device reservation', requestedFor: 'Ben Ortiz', approval, state: 'Closed Complete', fields } } }] });
  const saved = copy(work.tickets[0].console.request);
  assert.equal(saved.approval, approval);
  assert.deepEqual(saved.fields, fields);
}

/* ------------------------------------------------------------- old labels */

// Module 7's labs were numbered 8 and 9 and its A+ Check had the objective
// numbers in its title until 2026-12-30. The strings are built from pieces so
// this file never matches itself.
function testNoOldLabelsLeft() {
  const old = [new RegExp(['Lab 7', '[89](?!\\d)'].join('\\.')), new RegExp(['A\\+ Check \\(Core 1', ' 2\\.3, 2\\.4\\)'].join(':'))];
  const skip = new Set(['portal/imported-labs', 'tests/e2e', 'docs/handoffs']);
  const hits = [];
  const walk = (dir) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).forEach((entry) => {
    const file = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      if (!skip.has(file) && entry.name !== 'node_modules') walk(file);
    } else if (entry.isFile()) {
      const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
      if (source.includes('\0')) return; // binary
      source.split('\n').forEach((line, i) => {
        if (old.some((pattern) => pattern.test(line))) hits.push(`${file}:${i + 1}`);
      });
    }
  });
  ['portal', 'ui', 'tests', 'supabase/tests', 'bin', 'docs'].forEach(walk);
  assert.deepEqual(hits, [], 'an old Module 7 label is left');
}

/* -------------------------------------------------------------------- run */

(async () => {
  const tests = [testCatalogue, testPageContent, testDiagramsFit, testLabCards, testHome, testProveScreen, testKnowledgeCheckData, testKnowledgeChecks, testOlderPassStillCounts, testCheckSaveThatFails, testGuidedLabSave, testPracticeSave, testInstructorSheets, testChangeRequestIsKept, testCiRunsThisFile, testNoOldLabelsLeft];
  for (const test of tests) await test();
  console.log(`hdesk-m07-page: ${tests.length} tests passed`);
})().catch((error) => { console.error(error); process.exit(1); });
