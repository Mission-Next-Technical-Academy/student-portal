// Help Desk Module 7 (key its-05) course page, portal/it-support-module-05.js,
// on the shared Help Desk Learn It engine (it-support-learn-engine.js), as
// Modules 2 and 5:
//
//   - The catalogue: Lab 7.8 (120 min), Lab 7.9 (90 min, Practice It) and the
//     Prove It (45 min) from the old 255-minute lab; 720 minutes in all, and
//     the parents keep ITHD-101.5 165 and ITHD-101.6 90 lab minutes. The Prove
//     It gates Module 7, and Labs 7.8 and 7.9 are Practice It.
//   - Module Home: shown as Module 7 in week 4; five lessons (7.1 to 7.5) from
//     four filed lesson keys; ten steps, counted from the step list; no
//     minutes; each reading's done mark on its own row. Lab numbers match
//     their step (Lab 7.8, Lab 7.9).
//   - The diagrams fit their boxes at the engine's text sizes, and three of
//     them have a caption.
//   - The two Knowledge Checks (7.6 and 7.7, screens of their own): no
//     feedback until Submit; below 70% fails and shows no right answer; 70%
//     saves its own "complete" flag once confirmed; a lower retake, or a pass
//     saved before the move to the engine, keeps the pass; a failed save keeps
//     the results.
//   - The Prove It instructions screen (7.10) opens the simulator shift
//     (?prove=its-05), in its not started, submitted and returned states.
//   - Lab 7.8: the coach's Finish saves an attempt only when HD-2189 is
//     resolved and HD-2190 was raised from it.
//   - Lab 7.9: the practice set's message saves one completion record.
//   - The instructor sheets: the new lab labels and the Lab 7.9 sheet.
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
const TICKETS = ['HD-2191', 'HD-2192', 'HD-2194', 'HD-2195'];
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
// A screen as the student sees it: 'learn' (7.6), 'aplus' (7.7) or 'prove' (7.10).
function onScreen(user, name) {
  page().view(user, HD);
  run(`M7.screen = '${name}'`);
  const html = page().view(user, HD);
  run('M7.screen = null');
  return html;
}
// Every lesson page, drawn in turn.
function allPages() {
  const html = [1, 2, 3, 4, 5].flatMap((reading) => run(`ITS05_PLAYER[${reading}]`).map((_, i) => {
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
    [GUIDED, 'Lab 7.8 · Guided Lab: the morning server check', 120, 'practice', [['ITHD-101.5', 90], ['ITHD-101.6', 30]]],
    [PRACTICE, 'Lab 7.9 · Practice tickets (not graded)', 90, 'practice', [['ITHD-101.5', 50], ['ITHD-101.6', 40]]],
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
  assert.doesNotMatch(source, /Module 0?5\b|server VM|build a domain|CompTIA|220-1201|HD-2108|HD-2117|Windows Server 20\d\d/i);
  assert.doesNotMatch(source, /five servers|Lab 7\.[12]\b/i, 'no server count and no old lab numbers');
  // The objective: three plain sentences, then A+ Core 1 2.3 and 2.4; no
  // internal mapping notes (2026-12-20).
  assert.match(shown, /By the end of this module you can say what each server role/);
  assert.match(shown, /fix what the Service Desk may fix or escalate it with what you found\./);
  assert.match(shown, /A\+ Core 1: 2\.3 services provided by networked hosts · 2\.4 common network configuration concepts \(DNS, DHCP, VLAN\)/);
  assert.doesNotMatch(shown, /Competencies:|hand on with evidence/);
  assert.doesNotMatch(shown, /\*\*|`/, 'no raw markup in the header text');

  // Every page together is the reading text a student can see
  // (hdesk-m07-player.test.js checks the block coverage).
  const all = allPages();
  [1, 2, 3, 4, 5].forEach((n) => assert.equal((all.match(new RegExp(`>Learn It · Lesson 7\\.${n}<`, 'g')) || []).length, run(`ITS05_PLAYER[${n}]`).length, `Lesson 7.${n} on each of its pages`));
  assert.doesNotMatch(words(all), /Reading \d|Module 0?5\b|server VM|HD-2108|HD-2117/i, 'students see Lesson N.M, never Reading N');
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
    'One scope serves one ',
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
  assert.match(guided, /Lab 7\.8 · Guided Lab: the morning server check/);
  assert.match(guided, /\?coach=hd-m05&amp;restart=1&amp;student=/, 'Lab 7.8 launches the hd-m05 coach');
  assert.match(guided, /Start Lab 7\.8 walkthrough/);
  assert.match(guided, /A coach guides you through each step\./, 'no step count');
  assert.match(guided, /Feedback only, no score/);
  assert.match(guided, /Practice: not graded/, 'Lab 7.8 is Practice It');
  assert.doesNotMatch(guided, /Your instructor reviews/);
  const practice = section(html, 'its05-lab-7-9');
  assert.match(practice, /Lab 7\.9 · Practice tickets \(not graded\)/);
  assert.match(practice, /\?practice=its-05&amp;student=/, 'Lab 7.9 opens practice set its-05');
  assert.match(practice, /Practice: not graded/);
  assert.match(practice, /\(7-A\)[\s\S]*\(7-B\)[\s\S]*\(7-D\)[\s\S]*\(7-E\)/);
  assert.equal(statusLine(html, PRACTICE), 'Finish all four tickets: resolve each one, assign it to the team that owns it, or convert it to its request.');
  // One lab count only: from the step list, never itsLabCounterText's line.
  assert.doesNotMatch(html, /Your progress:|Guided labs|Lab progress|Practice Labs/);
  // The lab cards show the split minutes.
  assert.deepEqual(['lab-its-05-server-ad', 'lab-its-05-practice-tickets', 'lab-its-05-prove-it'].map((k) => run(`LABS.find((l) => l.key === '${k}').instructionalMinutes`)), [120, 90, 45]);
  ['its05-check-learn', 'its05-check-aplus', 'its05-lab-7-9', 'its05-prove-it'].forEach((target) => assert.ok(homeRow(html, target), `${target} is always a link`));
  assert.doesNotMatch(html, /standard-its-05-assessment-module/);

  // Lab 7.8 is Practice It: a saved attempt reads Complete at once, with no instructor review.
  const saved = hdUser({ [GUIDED]: submitted() });
  fresh(saved);
  const savedHtml = page().view(saved, HD);
  assert.match(statusLine(savedHtml, GUIDED), /^Lab 7\.8: Complete · .+$/);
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
  assert.equal(steps.filter((s) => s.reading !== undefined).length, 5, 'five lessons');
  assert.deepEqual(steps.map((s) => s.num), ['7.1', '7.2', '7.3', '7.4', '7.5', '7.6', '7.7', '7.8', '7.9', '7.10']);
  const count = (name) => steps.filter((s) => s.section === name).length;
  assert.deepEqual([count('learn'), count('practice'), count('prove')], [7, 2, 1]);
  assert.match(html, new RegExp(`0/${count('learn')} Done[\\s\\S]*0/${count('practice')} Done[\\s\\S]*0/${count('prove')} Passed`), 'the header boxes count Learn It, Practice It and Prove It');
  assert.match(html, /0 of 10 steps done/);
  assert.doesNotMatch(html, /about \d+ minutes|hours? left|minutes left/, 'no row shows minutes');
  assert.ok(steps.every((s) => s.about === undefined));
  assert.equal(homeRow(html, 'its05-reading-1').look, 'next');
  ['its05-reading-2', 'its05-reading-5', 'its05-check-learn', 'its05-check-aplus'].forEach((target) => assert.equal(homeRow(html, target).look, 'todo'));
  assert.match(homeRow(html, 'its05-reading-3').text, /7\.3 · DNS and DHCP, as Roles/);
  assert.match(homeRow(html, 'its05-check-aplus').text, /7\.7 · A\+ Check \(Core 1: 2\.3, 2\.4\)/);
  assert.match(homeRow(html, 'its05-lab-7-8').text, /7\.8 · Guided Lab/);
  assert.match(homeRow(html, 'its05-lab-7-9').text, /7\.9 · Practice Tickets/);
  assert.match(homeRow(html, 'its05-prove-it').text, /7\.10 · Assessment Lab/);

  // Each reading's done mark counts on its own: 7.3 done does not make 7.2 done.
  const state = run('itsReadingsState')(user, 'its-05');
  LabRuntime.saveCaseState('its-05-readings-v1', 'its-05', user, { ...state, readings: { 'its-05-reading-1': '2026-12-17T12:00:00Z', 'its-05-reading-3': '2026-12-17T12:30:00Z' } });
  html = page().view(user, HD);
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => homeRow(html, `its05-reading-${n}`).look), ['done', 'next', 'done', 'todo', 'todo']);
  assert.match(html, /2\/7 Done/);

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

/* ------------------------------------------------- 7.6, 7.7 and 7.10 screens */

function testProveScreen() {
  // The Prove It opens once both labs are submitted (2026-12-26).
  const user = hdUser({ [GUIDED]: submitted(), [PRACTICE]: submitted() });
  fresh(user);
  const html = onScreen(user, 'prove');
  const card = section(html, 'its05-prove-it');
  assert.match(html, /<li><a href="#\/program\/it-support\/module\/7">Module 7<\/a><\/li>\s*<li><span aria-current="page">7\.10<\/span>/, 'breadcrumb … › Module 7 › 7.10');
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
  assert.deepEqual(Object.keys(all), ['learn', 'aplus']);
  assert.equal(run('ITS05_CHECK_PASS_TENTHS'), 7, 'the pass mark stays 70%');
  assert.equal(all.learn.title, 'Knowledge Check');
  assert.equal(all.aplus.title, 'A+ Check (Core 1: 2.3, 2.4)');
  [all.learn, all.aplus].forEach((check) => assert.equal(check.intro, undefined, 'the old intro is gone'));
  assert.equal(all.learn.questions.length, 6, 'Knowledge Check: six questions');
  assert.equal(all.aplus.questions.length, 8, 'A+ Check: eight questions');
  assert.deepEqual(all.aplus.questions.map((q) => q.choices[q.answer]), ['DHCP', 'A', 'Syslog', 'A reservation', 'Proxy server', 'Database server', 'MX', 'An exclusion']);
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
      // A one-word answer ("Read", "A") shows up in ordinary sentences, so only longer ones are tested.
      if (q.choices[q.answer].length > 12) q.ifWrong.forEach((line) => assert.ok(!line || !line.toLowerCase().includes(q.choices[q.answer].toLowerCase()), `${id} ${i + 1}: "${line}" names the answer`));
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
  for (const [id, step, total, needed, flag, at, next] of [['learn', '7.6', 6, 5, 'learnCheckCompleted', 'learnCheckCompletedAt', '7.7 · A+ Check'], ['aplus', '7.7', 8, 6, 'aplusCheckCompleted', 'aplusCheckCompletedAt', '7.8 · Guided Lab']]) {
    const user = hdUser({}, `m07check${id}`);
    fresh(user);
    const check = checks()[id];
    const right = check.questions.map((q) => q.answer);
    const wrong = (i) => (right[i] + 1) % 4;
    const act = run('M7.checkAction');
    const screen = () => onScreen(user, id);
    const target = `its05-check-${id}`;
    const other = id === 'learn' ? 'aplusCheckCompleted' : 'learnCheckCompleted';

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

    // Retake, one wrong: 70% or more. CONGRATULATIONS, saved once confirmed, with no score.
    act('retake', id);
    sitCheck(id, right.map((answer, i) => (i === 0 ? wrong(0) : answer)));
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
    assert.notEqual(saved[other], true, 'the other check is still open');
    assert.deepEqual(Object.keys(saved).filter((k) => /answer|pick/i.test(k)), [], 'no answers saved');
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
// no picks) still counts, and a lower retake doesn't undo it.
async function testOlderPassStillCounts() {
  const user = hdUser({}, 'm07older');
  user.remoteCaseState = { 'its-05': { [STATE_ID]: { labId: STATE_ID, learnCheckCompleted: true, learnCheckCompletedAt: '2026-12-01T10:00:00.000Z', aplusCheckCompleted: true, aplusCheckCompletedAt: '2026-12-01T10:05:00.000Z', consoleStarted: false, consoleCompleted: false, savedAt: '2026-12-01T10:05:01.000Z' } } };
  fresh(user);
  const html = page().view(user, HD);
  assert.equal(homeRow(html, 'its05-check-learn').ticked, true);
  assert.equal(homeRow(html, 'its05-check-aplus').ticked, true);
  const wrong = checks().learn.questions.map((q) => (q.answer + 1) % 4);
  sitCheck('learn', wrong);
  await flushSaves();
  assert.equal(LabRuntime.load(STATE_ID, user, {}).learnCheckCompleted, true, 'the older pass is kept');
  assert.equal(homeRow(page().view(user, HD), 'its05-check-learn').ticked, true);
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
    assert.match(html, /Your result didn’t save, so 7\.7 is not marked done yet/);
    assert.match(html, /data-hdl-quiz="retry"/);
    assert.match(html, />100%</, 'the results stay on screen');
    assert.equal(homeRow(page().view(user, HD), 'its05-check-aplus').ticked, false);
  } finally {
    ctx.persistModuleCaseState = realPersist;
  }
  run('M7.checkAction')('retry', 'aplus');
  await flushSaves();
  assert.equal(LabRuntime.load(STATE_ID, user, {}).aplusCheckCompleted, true);
  assert.match(onScreen(user, 'aplus'), /Saved\. 7\.7 counts as done/);
}

/* ---------------------------------------------------------- Lab 7.8 save */

const checkTicket = (status = 'Resolved', id = 'HD-2189') => ({ id, number: 'INC0010500', status, console: { matrix: { impact: '3', urgency: '3', priority: 'P5' } } });
const raisedTicket = (raisedFrom = 'HD-2189') => ({ id: 'HD-2190', number: 'INC0010501', status: 'Assigned', ...(raisedFrom ? { raisedFrom } : {}), console: { matrix: { impact: '2', urgency: '2', priority: 'P3' } } });
const labWork = (tickets = [checkTicket(), raisedTicket()]) => ({ version: 1, tickets });
const coachMessage = (source, work, student = studentOf(signedIn)) => ({ data: { type: 'mnt-coach-complete', id: 'hd-m05', nonce: 'c-1', student, work }, origin: SIM, source });

async function testGuidedLabSave() {
  // Unfinished work: nothing saved and the simulator hears why. The check
  // must be resolved, and HD-2190 must have been raised from it.
  for (const work of [
    labWork([checkTicket('In Progress'), raisedTicket()]),
    labWork([checkTicket()]),
    labWork([checkTicket(), raisedTicket(null)]),
    labWork([checkTicket(), raisedTicket('HD-2191')]),
    labWork([checkTicket('Resolved', 'HD-2108'), raisedTicket()]),
    labWork([]),
  ]) {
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
  await page().onMessage(coachMessage(catcher.source, labWork(), 'student-someoneelse'));
  assert.equal(inserts().length, 0);
  assert.deepEqual(catcher.replies.map((r) => r.data.reason), ['other-student']);
  await page().onMessage({ ...coachMessage(catcher.source, labWork()), origin: 'https://elsewhere.test' });
  assert.equal(inserts().length, 0);

  // HD-2189 resolved and HD-2190 raised from it: one Lab 7.8 attempt, then the
  // page shows it complete (Practice It since the Prove It gates Module 7).
  user = hdUser();
  fresh(user);
  page().view(user, HD);
  catcher = replyCatcher();
  await page().onMessage(coachMessage(catcher.source, labWork()));
  assert.equal(inserts().length, 1, 'only Lab 7.8');
  const row = copy(inserts(GUIDED)[0].payload);
  assert.deepEqual([row.state, row.score, row.track_code], ['complete', null, 'HDESK']);
  assert.deepEqual(row.result.work.tickets.map((t) => [t.id, t.raisedFrom || null]), [['HD-2189', null], ['HD-2190', 'HD-2189']]);
  assert.deepEqual(catcher.replies.map((r) => r.data.saved), [true]);
  assert.match(statusLine(page().view(user, HD), GUIDED), /^Lab 7\.8: Complete · /);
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

/* ---------------------------------------------------------- Lab 7.9 save */

const practiceMessage = (source, { student = studentOf(signedIn), tickets = TICKETS, origin = SIM, nonce = 'p-1', id = 'its-05' } = {}) => ({
  data: { type: 'mnt-practice-complete', id, nonce, student, tickets }, origin, source,
});

async function testPracticeSave() {
  // The page saves the same tickets the simulator's set needs done.
  const simData = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-data.js'), 'utf8');
  const complete = /'its-05': \{ title:'Module 7 practice tickets',[^}]*?complete:\[([^\]]*)\]/.exec(simData);
  assert.ok(complete, 'the its-05 practice set');
  assert.deepEqual(complete[1].match(/HD-\d+/g), TICKETS);

  let user = hdUser();
  fresh(user);
  page().view(user, HD);
  const { replies, source } = replyCatcher();
  await page().onMessage(practiceMessage(source));
  assert.equal(inserts().length, 1);
  const row = copy(inserts()[0].payload);
  assert.deepEqual([row.lab_key, row.state, row.score, row.track_code], [PRACTICE, 'complete', null, 'HDESK']);
  assert.deepEqual(row.result, { source: 'mnt-practice-complete', practiceSet: 'its-05', tickets: TICKETS }, 'completion and ticket ids only');
  assert.deepEqual(replies, [{ data: { type: 'mnt-practice-received', id: 'its-05', nonce: 'p-1', saved: true }, origin: SIM }]);
  const html = page().view(user, HD);
  assert.equal(statusLine(html, PRACTICE), `Lab 7.9: Complete · ${DAY}`);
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
    ['three tickets', { tickets: TICKETS.slice(0, 3) }, 'incomplete'],
    ['an extra ticket', { tickets: [...TICKETS, 'HD-2202'] }, 'incomplete'],
    ['the removed ticket with the rest', { tickets: [...TICKETS, 'HD-2193'] }, 'incomplete'],
    ['a related record instead', { tickets: ['HD-2191', 'HD-2192', 'HD-2194', 'HD-2202'] }, 'incomplete'],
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
  assert.ok(sheet.has({ lab_key: PRACTICE }), 'Lab 7.9 has a sheet');
  const base = { track_code: 'HDESK', student_id: 'synthetic', score: null, pass_threshold: 70, completed_at: '2026-11-25T15:00:00Z' };
  // A record saved before ticket 7-C was removed still reads with its five ids.
  const html = sheet.render({ ...base, id: 'm07p-1', lab_key: PRACTICE, result: { source: 'mnt-practice-complete', practiceSet: 'its-05', tickets: ['HD-2191', 'HD-2192', 'HD-2193', 'HD-2194', 'HD-2195'] } });
  assert.match(html, /Module 7 · Lab 7\.9 · Practice tickets \(not graded\)/);
  assert.match(html, /HD-2191, HD-2192, HD-2193, HD-2194, HD-2195/);
  assert.match(html, /No: Practice It, no score and no answers saved/);
  assert.equal(copy(run('adminGradingLabMeta')({ lab_key: PRACTICE, track_code: 'HDESK' })).kind, 'PRACTICE IT');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: PRACTICE, track_code: 'HDESK' }), false, 'Lab 7.9 is never in the review queue');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: GUIDED, track_code: 'HDESK' }), false, 'nor is Lab 7.8, since the Prove It gates the module');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: PROVE, track_code: 'HDESK' }), true, 'the Prove It is reviewed');
  const guided = sheet.render({ ...base, id: 'm07g-1', lab_key: GUIDED, result: { source: 'mnt-coach-complete', work: { version: 1, tickets: [] } } });
  assert.match(guided, /Module 7 · Lab 7\.8 · Guided Lab: the morning server check/);
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin/ci-check.sh'), 'utf8'), /^node tests\/hdesk-m07-page\.test\.js$/m);
}

/* -------------------------------------------------------------------- run */

(async () => {
  const tests = [testCatalogue, testPageContent, testDiagramsFit, testLabCards, testHome, testProveScreen, testKnowledgeCheckData, testKnowledgeChecks, testOlderPassStillCounts, testCheckSaveThatFails, testGuidedLabSave, testPracticeSave, testInstructorSheets, testCiRunsThisFile];
  for (const test of tests) await test();
  console.log(`hdesk-m07-page: ${tests.length} tests passed`);
})().catch((error) => { console.error(error); process.exit(1); });
