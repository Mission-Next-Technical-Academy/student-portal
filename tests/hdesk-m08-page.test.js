// Help Desk Module 8 (key its-06) course page, portal/it-support-module-06.js,
// on the shared Help Desk Learn It engine (it-support-learn-engine.js), as
// Modules 2 and 5:
//
//   - The catalogue: Lab 8.7 (55 min), Lab 8.8 (50 min, Practice It) and the
//     Prove It (30 min) from the old 135-minute lab; 360 minutes in all, and
//     ITHD-101.6 keeps all 135 lab minutes. The three filed lessons keep their
//     keys, titles and 75 minutes.
//   - Module Home: shown as Module 8 in week 4; four lessons (8.1 to 8.4) from
//     three filed lesson keys; the two checks are 8.5 and 8.6, the labs 8.7 and
//     8.8, the Prove It 8.9; counts from the step list; no minutes; each
//     lesson's done mark on its own row.
//   - The lessons: four diagrams, each a wide and a narrow drawing, that fit
//     their boxes at the engine's text sizes; no "Module 6", "server VM" or
//     "CompTIA"; "account expired" only inside Lesson 8.1.
//   - The account-status card sort (inside Lesson 8.1): a wrong box says why,
//     the right box settles the card; all four right saves "complete".
//   - The Knowledge Check (8.5, 6 questions) and the A+ Check (8.6, 8
//     questions), each its own screen: no feedback until Submit; 70% passes
//     (5 of 6, 6 of 8) and saves "complete" once confirmed; a fail shows no
//     right answer; a lower retake, or a pass saved before the move to the
//     engine, keeps the pass; a failed save keeps the results.
//   - The Prove It instructions screen (8.9) opens the simulator shift
//     (?prove=its-06), in its not started, submitted and returned states.
//   - Lab 8.7: the coach's Finish saves an attempt only when HD-2196 and
//     HD-2197 are resolved and the request SR-2207 is in the work.
//   - Lab 8.8: the practice set's message saves one completion record.
//   - The optional extension is a plain link to hd-m06-ext and saves nothing.
//   - The instructor sheets: the lab labels and the Lab 8.8 sheet.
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
// Questions and choices are read in their written order: a random source of
// 0.999999 keeps every shuffle in that order (hdesk-learn-engine.test.js
// tests the shuffle itself).
run('HdeskLearn.random = () => 0.999999');
// Module 8's page memory and player live in the shared Help Desk engine.
run("var M8 = HdeskLearn.get('its-06')");
ctx.render = () => {};
let signedIn = null;
ctx.currentUser = async () => signedIn;

const SIM = new URL(run('SIM_ORIGIN')).origin;
const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const page = () => run(`MODULE_LABS['it-support/8']`);
const studentOf = (user) => LabRuntime.anonymousStudentId(user);
const copy = (value) => JSON.parse(JSON.stringify(value));
const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const STATE_ID = 'its06-page-v1';
const GUIDED = 'lab-its-06-identity-access';
const PRACTICE = 'lab-its-06-practice-tickets';
const PROVE = 'lab-its-06-prove-it';
const TICKETS = ['HD-2198', 'HD-2199', 'HD-2200', 'HD-2201', 'HD-2350', 'HD-2351', 'HD-2352', 'HD-2353', 'HD-2354', 'HD-2355', 'HD-2356', 'HD-2357'];
const LAB_TICKETS = ['HD-2196', 'HD-2197', 'HD-2348', 'HD-2349'];
const DAY = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const PAGE_FILE = path.join(ROOT, 'portal/it-support-module-06.js');
// "Account expired" is Module 8's Prove It cause: before the Prove It a
// student reads it only in Lesson 8.1.
const EXPIRED = /account(?:s)? (?:has |have )?expired|expired account|account expiry|extend (?:the|an|his|her) account/i;

function hdUser(attempts = {}, name = 'm08page') {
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
  run('M8.loadedFor = null; M8.screen = null; M8.player = null; M8.ui = {}');
  run('its06SortPicks = {}; its06SortUser = null; its06SortSaving = false; its06SortSaveFailed = false');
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
// A step's row in Module Home's step groups.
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
// A screen as the student sees it: 'learn' (8.5), 'aplus' (8.6) or 'prove' (8.9).
function onScreen(user, name) {
  page().view(user, HD);
  run(`M8.screen = '${name}'`);
  const html = page().view(user, HD);
  run('M8.screen = null');
  return html;
}
// Every page of one lesson, drawn in turn.
function lessonPages(reading) {
  const html = run(`ITS06_PLAYER[${reading}]`).map((_, i) => {
    run(`M8.player = { reading: ${reading}, page: ${i} }`);
    return run('M8.playerHtml')(HD);
  }).join('');
  run('M8.player = null');
  return html;
}
// Answers every question (one choice each) and submits.
function sitCheck(id, choices) {
  const act = run('M8.checkAction');
  act('start', id);
  choices.forEach((choice, i) => { run('M8.checkChoose')(choice, id); act(i < choices.length - 1 ? 'next' : 'submit', id); });
}
const resultCards = (html) => html.split('<li class="hdl-result ').slice(1).map((card) => card.slice(0, card.indexOf('</li>')));
const checks = () => copy(run('ITS06_CHECKS'));

/* ------------------------------------------------------------ catalogue */

function testCatalogue() {
  const m = HD.modules['its-06'];
  assert.deepEqual([m.number, m.week, m.durationMinutes, m.lessons, m.labs], [8, 4, 360, 3, 3]);
  assert.equal(m.title, 'Identity, Accounts & Access Management', 'the filed title');
  assert.deepEqual(copy(m.curriculumItems.map((item) => [item.key, item.title, item.durationMinutes, item.parentAllocations.map((a) => [a.code, a.minutes])])), [
    ['its-06-lesson-01', 'Password Resets, Account Unlocks & Reading Account Status Correctly', 75, [['ITHD-101.6', 75]]],
    ['its-06-lesson-02', 'Group Membership & Access Troubleshooting', 75, [['ITHD-101.6', 75]]],
    ['its-06-lesson-03', 'Introductory Entra ID & M365 Identity Scenarios', 75, [['ITHD-101.6', 75]]],
  ], 'the filed lesson keys, titles, minutes and parents');
  const labs = copy(run('LABS').filter((l) => l.module === 'its-06'));
  assert.deepEqual(labs.map((l) => [l.key, l.title, l.instructionalMinutes, l.phase || null, l.parentAllocations.map((a) => [a.code, a.minutes])]), [
    [GUIDED, 'Lab 8.14 · Guided Lab: an identity morning', 55, 'practice', [['ITHD-101.6', 55]]],
    [PRACTICE, 'Lab 8.15 · Practice tickets (not graded)', 50, 'practice', [['ITHD-101.6', 50]]],
    [PROVE, 'Module 8 · Prove It: Independent Ticket', 30, null, [['ITHD-101.6', 30]]],
  ]);
  const parent = labs.reduce((sum, l) => sum + l.parentAllocations.reduce((s, a) => s + a.minutes, 0), 0);
  assert.equal(parent, 135, 'ITHD-101.6 keeps the old lab’s 135 minutes');
  const lessons = m.curriculumItems.reduce((sum, item) => sum + item.durationMinutes, 0);
  assert.equal(lessons + labs.reduce((sum, l) => sum + l.instructionalMinutes, 0), 360, 'lessons and labs still total 360');
  const text = JSON.stringify({ labs, summary: m.summary, objectives: m.curriculumItems.map((i) => i.objective) });
  assert.doesNotMatch(text, /SR-2107|HD-2118|Restoring Access|server VM|Module 0?6\b|CompTIA/i, 'no catalogue text names the old lab');
  assert.doesNotMatch(text, EXPIRED, 'no catalogue text names the Prove It’s cause');
  assert.doesNotMatch(text, /Lab 8\.[12]\b/, 'no old lab number');
}

/* ----------------------------------------------------------------- page */

function testPageContent() {
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  assert.match(html, /class="hdl-shell its06-shell"/);
  assert.match(html, /Module 8 · 6 Hours · Week 4/, 'the header shows Module 8, 360 minutes, week 4');
  assert.match(html, />Identity, Accounts, and Access Management<\/h1>/, 'the engine writes "and" for "&", with the serial comma');
  assert.doesNotMatch(html, /its01-lesson"|data-its-reading-action|munified-nav|its01-hero|its06-hero|id="its06-check-/, 'the old lesson cards, rail, hero and inline checks are gone');
  assert.doesNotMatch(html, /\?prove=/, 'Home has no Prove It launch: it opens as a screen');
  const shown = words(html);
  const banned = /.{0,60}(Module 0?6\b|server VM|CompTIA|220-1201|SR-2107|HD-2118|Restoring Access the Right Way).{0,60}/i.exec(shown);
  assert.equal(banned && banned[0], null, 'nothing a student sees names the old module, a VM or CompTIA');
  assert.doesNotMatch(html, /comptia\.org/i);
  assert.doesNotMatch(shown, /Lab 8\.[12]\b|Reading \d/, 'no old lab number, never Reading N');
  assert.match(shown, /A\+ Core 1: 1\.3 mobile device network connectivity and application support · 4\.2 cloud models and SaaS \(reinforced\)\. A\+ Core 2 \(220-1202\): 1\.11 cloud-based productivity tools · 2\.8 securing mobile devices · 3\.2 mobile OS and app problems · 3\.3 mobile security problems\./);
  // Three plain sentences, no internal mapping notes (2026-12-20).
  assert.match(shown, /fix it, or escalate it to Tier 2 with what you found\./);
  assert.doesNotMatch(shown, /Competencies:|when it is Tier 2’s/);

  // The lessons: Lesson 8.N on each of its pages; 8.3 and 8.4 are one filed lesson.
  const all = [1, 2, 3, 4].map((n) => lessonPages(n));
  [1, 2, 3, 4].forEach((n) => assert.equal((all[n - 1].match(new RegExp(`>Learn It · Lesson 8\\.${n}<`, 'g')) || []).length, run(`ITS06_PLAYER[${n}]`).length, `Lesson 8.${n} on each of its pages`));
  const every = all.join('');
  assert.doesNotMatch(words(every), /Reading \d|Module 0?6\b|server VM|CompTIA|220-1201|SR-2107|HD-2118/i, 'students see Lesson N.M, never Reading N');
  assert.equal((every.match(/<figure /g) || []).length, 4, 'four diagrams');
  ['Read, then act', 'Joiner, mover, leaver', 'One identity, two places', 'Two kinds of phone'].forEach((title) => {
    assert.equal((every.match(new RegExp(`role="img" aria-label="${esc(title)}"`, 'g')) || []).length, 2, `${title}: a wide and a narrow drawing`);
  });
  // Lessons 8.5 to 8.9 (2026-12-29). Their On the Exam lines name CompTIA.
  const added = [5, 6, 7, 8, 9].map((n) => lessonPages(n));
  [5, 6, 7, 8, 9].forEach((n, i) => assert.equal((added[i].match(new RegExp(`>Learn It · Lesson 8\\.${n}<`, 'g')) || []).length, run(`ITS06_PLAYER[${n}]`).length, `Lesson 8.${n} on each of its pages`));
  assert.doesNotMatch(words(added.join('')), /Reading \d|Module 0?6\b|server VM|220-1201|`/);
  assert.doesNotMatch(added.join(''), /<figure /, 'no diagrams in the new lessons');
  // "Account expired" only in Lesson 8.1 (its text, Table 1 and diagram 1); never on Home.
  assert.match(words(all[0]), /Account expired/);
  const outside = /.{0,60}(?:account(?:s)? (?:has |have )?expired|expired account).{0,60}/i.exec(words(all.slice(1).join('') + added.join('') + html));
  assert.equal(outside && outside[0], null, 'no "account expired" outside Lesson 8.1');
  assert.doesNotMatch(words(every), /`/, 'no stray backticks');
  // Lessons 8.1 to 8.4 keep their text word for word (2026-12-29): a hash of
  // their blocks, which Lessons 8.5 to 8.9 did not touch.
  const first = [1, 2, 3, 4].map((n) => JSON.parse(run(`JSON.stringify(M8.reading(${n}).blocks)`)));
  assert.equal(require('node:crypto').createHash('sha256').update(JSON.stringify(first)).digest('hex').slice(0, 16), '07bfb306bd4a3db6', 'Lessons 8.1 to 8.4 are unchanged');
  const source = fs.readFileSync(PAGE_FILE, 'utf8');
  assert.doesNotMatch(source, /Module 0?6\b|server VM|220-1201|Windows Server 20\d\d|\?prove=/i);
  // The file the curriculum check reads: three lessons with the filed titles,
  // each its filed 75 minutes plus its 45-minute share of the lab.
  const pairs = [...source.matchAll(/title:\s*'((?:[^'\\]|\\.)*)',\s*minutes:\s*(\d+)/g)].map((m) => [m[1].replace(/\\'/g, "'"), Number(m[2])]);
  assert.deepEqual(pairs, [
    ['Password Resets, Account Unlocks & Reading Account Status Correctly', 120],
    ['Group Membership & Access Troubleshooting', 120],
    ['Introductory Entra ID & M365 Identity Scenarios', 120],
  ]);
}

// No diagram line is wider than the box it sits in (0.56 em a character, the
// estimate the drawing code wraps with) at the engine's sizes for that layout.
function testDiagramsFit() {
  const DG = copy(run('HdeskLearn.DG'));
  for (const key of ['status', 'jml', 'hybrid', 'phones']) {
    for (const layout of ['wide', 'narrow']) {
      const svg = run(`ITS06_DIAGRAM_DRAW.${key}('${layout}')`);
      const [, w, h] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
      if (layout === 'wide') assert.ok(Number(w) <= 780, `${key} wide: ${w} units wide`);
      else assert.equal(Number(w), 320, `${key} narrow: 320 units wide`);
      const boxes = [...svg.matchAll(/<rect class="[^"]*" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)].map((m) => m.slice(1).map(Number));
      boxes.forEach(([bx, by, bw, bh]) => assert.ok(bx + bw <= Number(w) + 1 && by + bh <= Number(h) + 1, `${key} ${layout}: a box fits`));
      for (const m of svg.matchAll(/<text class="([^"]+)" x="([\d.]+)" y="([\d.]+)"([^>]*)>([^<]*)</g)) {
        if (m[4].includes('middle')) continue;
        const size = m[1].includes('its01-dg-title') ? DG[layout].title : DG[layout].text;
        const [x, y] = [Number(m[2]), Number(m[3])];
        const right = x + m[5].replace(/&[a-z#0-9]+;/g, 'x').length * size * 0.56;
        assert.ok(right <= Number(w) + 1, `${key} ${layout}: "${m[5]}" fits across`);
        assert.ok(y <= Number(h), `${key} ${layout}: "${m[5]}" fits down`);
        const box = boxes.find(([bx, by, bw, bh]) => x >= bx && x <= bx + bw && y > by && y <= by + bh);
        if (box) assert.ok(right <= box[0] + box[2] + 1, `${key} ${layout}: "${m[5]}" fits its box`);
      }
      // Every word drawn is in the screen-reader description.
      const said = run(`its06DiagramWords('${key}')`);
      for (const m of svg.matchAll(/<text[^>]*>([^<]+)</g)) {
        const text = m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').trim();
        text.split(/\s+/).forEach((word) => assert.ok(said.includes(word.replace(/[.,:;]$/, '')), `${key} ${layout}: "${word}" is in the description`));
      }
    }
  }
}

function testLabCards() {
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  const guided = section(html, 'its06-lab-8-1');
  assert.match(guided, /Lab 8\.14 · Guided Lab: an identity morning/);
  assert.match(guided, /data-its06-console-launch href="[^"]*\?coach=hd-m06&amp;restart=1&amp;student=[^"#]*&amp;parts=2#/, 'Lab 8.14 launches the hd-m06 coach with all four parts');
  assert.doesNotMatch(guided, /done=/);
  assert.match(guided, /Start Lab 8\.14 walkthrough/);
  assert.match(guided, /HD-2196[\s\S]*HD-2197[\s\S]*SR-2207[\s\S]*HD-2348[\s\S]*HD-2349/);
  assert.match(guided, /A coach guides you through each step\./, 'no step count');
  assert.match(guided, /Feedback only, no score/);
  assert.match(guided, /Practice It · coached/);
  assert.match(guided, /Practice: not graded/);
  assert.doesNotMatch(guided, /instructor reviews/i);
  // The optional extension: a plain link to its own coach, outside the record.
  assert.match(guided, /Optional extension \(not part of your lab record\)/);
  assert.match(guided, /data-its06-extension-launch href="[^"]*\?coach=hd-m06-ext&amp;restart=1&amp;student=[^"]*" target="_blank" rel="noopener"/);
  const practice = section(html, 'its06-lab-8-2');
  assert.match(practice, /Lab 8\.15 · Practice tickets \(not graded\)/);
  assert.match(practice, /\?practice=its-06&amp;student=[^"#]*&amp;parts=2#/, 'Lab 8.15 opens practice set its-06 with all twelve');
  assert.match(practice, /Practice: not graded/);
  assert.match(practice, new RegExp('ABCDEFGHIJKL'.split('').map((letter) => `\\(8-${letter}\\)`).join('[\\s\\S]*')));
  assert.doesNotMatch(practice, /expired/i, 'ticket 8-L is named by what the user sees, not the cause');
  assert.equal(statusLine(html, PRACTICE), 'Finish all twelve tickets: resolve or escalate each one and give it your work note.');
  // No "Time:" lines: the minutes stay in the catalogue only.
  assert.doesNotMatch(html, /data-its06-lab-minutes|Time: \d/);
  assert.doesNotMatch(html, /Your progress:|Guided labs|Lab progress|standard-its-06-assessment-module/);
  // Lab 8.14 is Practice It: a saved walkthrough is complete at once, with no instructor review.
  const saved = hdUser({ [GUIDED]: submitted() });
  fresh(saved);
  const savedHtml = page().view(saved, HD);
  assert.match(statusLine(savedHtml, GUIDED), /^Lab 8\.14: Complete · /);
  assert.doesNotMatch(statusLine(savedHtml, GUIDED), /waiting for instructor review/);
  assert.equal(homeRow(savedHtml, 'its06-lab-8-1').ticked, true);
}

/* ----------------------------------------------------------------- home */

function testHome() {
  const user = hdUser();
  fresh(user);
  let html = page().view(user, HD);
  const steps = copy(run('ITS06_STEPS'));
  assert.deepEqual(steps.map((s) => s.num), Array.from({ length: 16 }, (_, i) => `8.${i + 1}`));
  assert.equal(steps.filter((s) => s.reading !== undefined).length, 9, 'nine lessons');
  const count = (name) => steps.filter((s) => s.section === name).length;
  assert.deepEqual([count('learn'), count('practice'), count('prove')], [13, 2, 1]);
  assert.match(html, /id="its06-flashcards"/, 'Module Home has the deck');
  assert.equal(run('ITS06_CARDS').cards.length, 168);
  assert.equal(run('ITS06_CARDS').sets.length, 25);
  assert.match(html, new RegExp(`0/${count('learn')} Done[\\s\\S]*0/${count('practice')} Done[\\s\\S]*0/${count('prove')} Passed`), 'the header boxes count Learn It, Practice It and Prove It');
  assert.match(html, /0 of 16 steps done/);
  assert.doesNotMatch(html, /about \d+ minutes|hours? left|minutes left/, 'no row shows minutes');
  assert.ok(steps.every((s) => s.about === undefined));
  assert.equal(homeRow(html, 'its06-reading-1').look, 'next');
  ['its06-reading-2', 'its06-reading-9', 'its06-checks', 'its06-aplus-check', 'its06-aplus-cloud', 'its06-aplus-phone'].forEach((target) => assert.equal(homeRow(html, target).look, 'todo'));
  assert.match(homeRow(html, 'its06-checks').text, /8\.10 · Knowledge Check/);
  assert.match(homeRow(html, 'its06-aplus-check').text, /8\.11 · A\+ Check: Phone Networks and Cloud/);
  assert.match(homeRow(html, 'its06-aplus-cloud').text, /8\.12 · A\+ Check: Cloud Tools and Securing Phones/);
  assert.match(homeRow(html, 'its06-aplus-phone').text, /8\.13 · A\+ Check: Phone Troubleshooting/);
  assert.match(homeRow(html, 'its06-lab-8-1').text, /8\.14 · Guided Lab/);
  assert.match(homeRow(html, 'its06-lab-8-2').text, /8\.15 · Practice Tickets/);
  assert.match(homeRow(html, 'its06-prove-it').text, /8\.16 · Assessment Lab/);

  // Each lesson's done mark counts on its own: 8.3 done does not make 8.2 done.
  const state = run('itsReadingsState')(user, 'its-06');
  LabRuntime.saveCaseState('its-06-readings-v1', 'its-06', user, { ...state, readings: { 'its-06-reading-1': '2026-12-17T12:00:00Z', 'its-06-reading-3': '2026-12-17T12:30:00Z' } });
  html = page().view(user, HD);
  assert.deepEqual([1, 2, 3, 4].map((n) => homeRow(html, `its06-reading-${n}`).look), ['done', 'next', 'done', 'todo']);
  assert.match(html, /2\/13 Done/);

  // Prove It: waiting is not passed; returned shows Returned; only an approval passes.
  const proveRow = (attempt) => {
    const u = hdUser({ [PROVE]: attempt });
    fresh(u);
    const view = page().view(u, HD);
    return { view, row: homeRow(view, 'its06-prove-it') };
  };
  assert.match(proveRow(submitted()).row.text, /In Review/);
  assert.match(proveRow(submitted()).view, /0\/1 Passed/);
  assert.match(proveRow({ ...submitted(), reviewedAt: '2026-11-26T15:00:00Z', redoRequested: true }).row.text, /Returned/);
  assert.match(proveRow({ ...submitted(), reviewedAt: '2026-11-26T15:00:00Z' }).view, /1\/1 Passed/);
}

/* ------------------------------------------------------ card sort */

function testCardSort() {
  const sort = copy(run('ITS06_CARD_SORT'));
  assert.deepEqual(sort.buckets, ['Locked', 'Disabled', 'Password expired', 'Active'], 'four boxes, none for an expired account');
  assert.deepEqual(sort.cards.map((c) => [c.name, c.answer]), [['Wes Turner', 'Locked'], ['Kofi Mensah', 'Disabled'], ['Ruth Adeyemi', 'Password expired'], ['Dev Raman', 'Active']]);
  const dev = sort.cards.find((c) => c.id === 'dev');
  assert.deepEqual(dev.fields.find(([name]) => name === 'Account expires'), ['Account expires', 'in 9 days'], 'Dev’s end date is 9 days away');
  assert.deepEqual(dev.fields.find(([name]) => name === 'Sponsor'), ['Sponsor', 'Leah Brooks']);
  sort.buckets.forEach((b) => assert.ok(sort.whyNot[b], `a why-not line for ${b}`));
  sort.cards.forEach((c) => sort.buckets.filter((b) => b !== c.answer).forEach((b) => assert.ok(!sort.whyNot[b].includes(c.answer), `${b}'s line never names ${c.answer}`)));

  const user = hdUser({}, 'm08sort');
  fresh(user);
  page().view(user, HD);
  // The sort sits on the last page of Lesson 8.1.
  const lastPage = run('ITS06_PLAYER[1]').length - 1;
  const block = () => {
    run(`M8.player = { reading: 1, page: ${lastPage} }`);
    const html = run('M8.playerHtml')(HD);
    run('M8.player = null');
    const start = html.indexOf('id="its06-cardsort"');
    assert.ok(start >= 0, 'the card sort is in Lesson 8.1');
    return html.slice(start, html.indexOf('</div>', html.indexOf('data-its06-sort-footer', start)));
  };
  // Each pick asks the engine to announce that card's explanation again (focus stays on the button).
  run('var sortLive = []; var sortRefresh = its06Learn.refresh; its06Learn.refresh = (live) => { sortLive.push(live); return sortRefresh(live); }');
  const pick = run('its06Sort');
  pick('dev', 'Locked');
  let html = block();
  assert.ok(html.includes(esc(sort.whyNot.Locked)));
  // Every engine card sort uses the same words (2026-12-17): "Not quite." and "Right.".
  assert.match(html, /<strong>Not quite\.<\/strong> Try another\./);
  assert.match(html, /id="its06-sort-dev-feedback"[^>]*data-live="sort-dev" aria-live="polite"/, 'the explanation is the live region the pick names');
  assert.ok(!html.includes(esc(dev.why)));
  assert.notEqual(LabRuntime.load(STATE_ID, user, {}).cardSortCompleted, true);
  pick('dev', 'Active');
  pick('wes', 'Locked');
  pick('kofi', 'Disabled');
  assert.ok(block().includes(esc(dev.why)), 'the right box shows the card’s line');
  assert.match(block(), /<strong>Right\.<\/strong><\/p>/);
  assert.notEqual(LabRuntime.load(STATE_ID, user, {}).cardSortCompleted, true, 'three of four is not done');
  pick('ruth', 'Password expired');
  const state = LabRuntime.load(STATE_ID, user, {});
  assert.equal(state.cardSortCompleted, true);
  assert.ok(state.cardSortCompletedAt);
  assert.deepEqual(Object.keys(state).filter((k) => /answer|pick|bucket/i.test(k)), [], 'no picks saved');
  assert.match(block(), /Account-status card sort complete/);
  assert.deepEqual(copy(run('sortLive')), ['sort-dev', 'sort-dev', 'sort-wes', 'sort-kofi', 'sort-ruth'], 'a wrong pick and a right pick are both announced');
  run('its06Learn.refresh = sortRefresh');
  assert.equal(inserts().length, 0, 'the card sort saves no lab attempt');
}

/* --------------------------------------------------- 8.5, 8.6 and 8.9 screens */

function testCheckData() {
  const all = checks();
  assert.deepEqual(Object.keys(all), ['learn', 'aplus', 'aplusCloud', 'aplusPhone']);
  assert.deepEqual(copy(run('ITS06_STEPS')).filter((s) => s.check).map((s) => s.check), Object.keys(all), 'every check has its step');
  assert.deepEqual(Object.values(all).map((c) => c.title), ['Knowledge Check', 'A+ Check: Phone Networks and Cloud', 'A+ Check: Cloud Tools and Securing Phones', 'A+ Check: Phone Troubleshooting']);
  assert.deepEqual(Object.values(all).map((c) => c.questions.length), [6, 12, 12, 12]);
  // The new checks' right answers fall 3/3/3/3, and the four added to 8.11 one in each place.
  const places = (questions) => [0, 1, 2, 3].map((c) => questions.filter((q) => q.answer === c).length);
  assert.deepEqual(places(all.aplusCloud.questions), [3, 3, 3, 3]);
  assert.deepEqual(places(all.aplusPhone.questions), [3, 3, 3, 3]);
  assert.deepEqual(all.aplus.questions.slice(8).map((q) => q.answer), [0, 1, 2, 3]);
  assert.equal(run('ITS06_CHECK_PASS_TENTHS'), 7, 'the pass mark stays 70%');
  assert.deepEqual(all.aplus.questions.map((q) => q.choices[q.answer]), [
    'Mobile device management (MDM)', 'App protection for the work apps (MAM)',
    'Enter the PIN from the headset’s guide (often 0000), then test with a call',
    'Install the update on the phone, then tap Check status in Company Portal',
    'Set OneDrive to upload on Wi-Fi only', 'GPS is precise outdoors; indoors the phone falls back to cellular location',
    'SaaS', 'Hybrid', 'The IMEI', 'eSIM', 'IaaS', 'Metered utilization',
  ]);
  assert.deepEqual(all.learn.questions.map((q) => q.choices[q.answer]), [
    'Read Lockout details for the source before you unlock it',
    'Leave it disabled; re-enabling a leaver is HR’s decision, so send the manager to HR',
    'Add the Finance groups and remove the Sales groups',
    'They haven’t signed out and back in',
    'Verify Priya through the directory and open the ticket under her real account; don’t act on the email',
    'Send as',
  ]);
  for (const [id, check] of Object.entries(all)) {
    assert.equal(check.intro, undefined, `${id}: the old intro is gone`);
    check.questions.forEach((q, i) => {
      assert.equal(q.choices.length, 4, `${id} ${i + 1}: four choices`);
      assert.equal(q.ifWrong[q.answer], null, `${id} ${i + 1}: no If wrong line on the answer`);
      q.choices.forEach((_, c) => { if (c !== q.answer) assert.ok(q.ifWrong[c], `${id} ${i + 1} choice ${c}: an If wrong line`); });
      assert.ok(q.why, `${id} ${i + 1}: a Why line`);
      assert.doesNotMatch(q.why, /Reading \d|Lab 8\.[12]\b/, `${id} ${i + 1}: Lesson, not Reading`);
      [q.why, ...q.ifWrong].forEach((line) => { if (line) assert.doesNotMatch(line, /\b[A-D]\)|\(\*?[A-D]\*?\)|\*[A-D]\*/, `${id} ${i + 1}: no letter in "${line}"`); });
      q.ifWrong.forEach((line) => assert.ok(!line || !line.toLowerCase().includes(q.choices[q.answer].toLowerCase()), `${id} ${i + 1}: "${line}" names the answer`));
    });
    assert.doesNotMatch(JSON.stringify(check), EXPIRED, `${id}: the checks never name the Prove It’s cause`);
  }
}

async function testChecks() {
  const all = checks();
  const wrong = (id, i) => (all[id].questions[i].answer + 1) % 4;
  const right = (id) => all[id].questions.map((q) => q.answer);
  const user = hdUser();
  fresh(user);
  const screen = (id) => onScreen(user, id);

  // Intro: the title, the AI box and Start, nothing else.
  let html = screen('learn');
  assert.match(html, /<span aria-current="page">8\.10<\/span>/);
  assert.match(html, />8\.10 · Knowledge Check<\/h1>/);
  assert.match(html, /Answer without the assistance of AI\. No AI tools for knowledge checks\./);
  assert.match(html, /data-hdl-quiz="start"[^>]*>Start</);
  assert.doesNotMatch(html, /not graded|first answer|Question 1 of/i);
  assert.match(screen('aplus'), />8\.11 · A\+ Check: Phone Networks and Cloud<\/h1>/);

  // No feedback while answering.
  run('M8.checkAction')('start', 'learn');
  html = screen('learn');
  assert.match(html, /Question 1 of 6/);
  run('M8.checkChoose')(wrong('learn', 0), 'learn');
  assert.doesNotMatch(screen('learn'), /Correct|Incorrect|Not quite/);

  // 4 of 6 fails: no save, no right answer shown, Retake and Review Lessons.
  sitCheck('learn', right('learn').map((a, i) => (i < 2 ? wrong('learn', i) : a)));
  html = screen('learn');
  assert.match(html, />67%</);
  assert.match(html, /4 of 6 correct/);
  assert.match(html, /You need 70%\. Review the lessons, then retake it\./);
  assert.doesNotMatch(html, /CONGRATULATIONS/);
  assert.match(html, /<a class="hdl-continue" href="#\/program\/it-support\/module\/8"[^>]*>Review Lessons<\/a>/);
  assert.match(html, /Retake the Check/);
  const cards = resultCards(html);
  assert.equal(cards.length, 6, 'all six results at once');
  [0, 1].forEach((i) => {
    const q = all.learn.questions[i];
    assert.match(cards[i], /Incorrect/);
    assert.ok(cards[i].includes(esc(q.ifWrong[wrong('learn', i)])), `question ${i + 1} explains the wrong choice`);
    assert.ok(!cards[i].includes(`<strong>${esc(q.choices[q.answer])}</strong>`) && !cards[i].includes(esc(q.why)), `question ${i + 1} never shows the right answer`);
  });
  assert.notEqual(LabRuntime.load(STATE_ID, user, {}).learnCheckCompleted, true, 'a fail saves nothing');
  assert.equal(homeRow(page().view(user, HD), 'its06-checks').ticked, false);

  // Retake, 5 of 6: CONGRATULATIONS, saved once confirmed, with no answers and no score.
  run('M8.checkAction')('retake', 'learn');
  sitCheck('learn', right('learn').map((a, i) => (i === 0 ? wrong('learn', 0) : a)));
  html = screen('learn');
  assert.match(html, />83%</);
  assert.match(html, /CONGRATULATIONS!/);
  assert.match(html, /Saving…/);
  assert.equal(homeRow(page().view(user, HD), 'its06-checks').ticked, false, 'not Done while it saves');
  await flushSaves();
  html = screen('learn');
  assert.match(html, /Saved\. 8\.10 counts as done on Module 8 Home/);
  assert.match(html, /Next: 8\.11 · A\+ Check: Phone Networks and Cloud/);
  let saved = LabRuntime.load(STATE_ID, user, {});
  assert.equal(saved.learnCheckCompleted, true);
  assert.ok(saved.learnCheckCompletedAt);
  assert.notEqual(saved.aplusCheckCompleted, true, 'the A+ Check is still open');
  assert.deepEqual(Object.keys(saved).filter((k) => /answer|pick/i.test(k) && !/^aplus(Cloud|Phone)CheckPicks$/.test(k)), [], 'no answers saved for the older checks');
  assert.deepEqual([saved.score, saved.bestScore], [0, 0], 'no score saved');
  assert.equal(inserts().length, 0, 'the checks save no attempt');
  assert.equal(homeRow(page().view(user, HD), 'its06-checks').ticked, true);
  assert.equal(homeRow(page().view(user, HD), 'its06-aplus-check').ticked, false);

  // A lower retake never undoes the saved pass.
  run('M8.checkAction')('retake', 'learn');
  sitCheck('learn', right('learn').map((_, i) => wrong('learn', i)));
  await flushSaves();
  assert.match(screen('learn'), /Your earlier pass still counts on Module 8 Home/);
  assert.equal(LabRuntime.load(STATE_ID, user, {}).learnCheckCompleted, true);

  // Each A+ Check: 8 of 12 fails, 9 of 12 passes and saves only its own flag.
  for (const [id, flag, target] of [
    ['aplus', 'aplusCheckCompleted', 'its06-aplus-check'],
    ['aplusCloud', 'aplusCloudCheckCompleted', 'its06-aplus-cloud'],
    ['aplusPhone', 'aplusPhoneCheckCompleted', 'its06-aplus-phone'],
  ]) {
    sitCheck(id, right(id).map((a, i) => (i < 4 ? wrong(id, i) : a)));
    html = screen(id);
    assert.match(html, /8 of 12 correct/);
    assert.notEqual(LabRuntime.load(STATE_ID, user, {})[flag], true, `${id}: 8 of 12 is not a pass`);
    run('M8.checkAction')('retake', id);
    sitCheck(id, right(id).map((a, i) => (i < 3 ? wrong(id, i) : a)));
    await flushSaves();
    assert.match(screen(id), /CONGRATULATIONS!/);
    saved = LabRuntime.load(STATE_ID, user, {});
    assert.equal(saved[flag], true);
    assert.ok(saved[`${flag}At`]);
    assert.equal(homeRow(page().view(user, HD), target).ticked, true);
  }
}

// A pass saved before this page moved to the engine (no answers saved) still
// counts, and a lower retake doesn't undo it.
async function testOlderPassStillCounts() {
  const user = hdUser({}, 'm08older');
  user.remoteCaseState = { 'its-06': { [STATE_ID]: { labId: STATE_ID, learnCheckCompleted: true, learnCheckCompletedAt: '2026-12-01T10:00:00.000Z', aplusCheckCompleted: false, consoleStarted: false, consoleCompleted: false, savedAt: '2026-12-01T10:00:01.000Z' } } };
  fresh(user);
  assert.equal(homeRow(page().view(user, HD), 'its06-checks').ticked, true);
  assert.equal(run('M8.checks.learn.at'), 'intro', 'no answers to show: the check opens on its intro');
  sitCheck('learn', checks().learn.questions.map((q) => (q.answer + 1) % 4));
  await flushSaves();
  assert.equal(LabRuntime.load(STATE_ID, user, {}).learnCheckCompleted, true, 'the older pass is kept');
  assert.equal(homeRow(page().view(user, HD), 'its06-checks').ticked, true);
}

// A save the account refuses: the results stay, nothing says Done, Try Again saves it.
async function testCheckSaveThatFails() {
  const user = hdUser({}, 'm08save');
  fresh(user);
  page().view(user, HD);
  const realPersist = ctx.persistModuleCaseState;
  ctx.persistModuleCaseState = async () => false;
  try {
    sitCheck('learn', checks().learn.questions.map((q) => q.answer));
    await quiet(flushSaves);
    const html = onScreen(user, 'learn');
    assert.equal(LabRuntime.load(STATE_ID, user, {}).learnCheckCompleted, false, 'a refused save takes the tick off');
    assert.match(html, /Your result didn’t save, so 8\.10 is not marked done yet/);
    assert.match(html, /data-hdl-quiz="retry"/);
    assert.match(html, />100%</, 'the results stay on screen');
    assert.equal(homeRow(page().view(user, HD), 'its06-checks').ticked, false);
  } finally {
    ctx.persistModuleCaseState = realPersist;
  }
  run('M8.checkAction')('retry', 'learn');
  await flushSaves();
  assert.equal(LabRuntime.load(STATE_ID, user, {}).learnCheckCompleted, true);
  assert.match(onScreen(user, 'learn'), /Saved\. 8\.10 counts as done/);
}

function testProveScreen() {
  // Both Practice It labs submitted: the Prove It opens (2026-12-26 lock).
  const user = hdUser({ [GUIDED]: submitted(), [PRACTICE]: submitted() });
  fresh(user);
  const html = onScreen(user, 'prove');
  const card = section(html, 'its06-prove-it');
  assert.match(html, /<li><a href="#\/program\/it-support\/module\/8">Module 8<\/a><\/li>\s*<li><span aria-current="page">8\.16<\/span>/, 'breadcrumb … › Module 8 › 8.16');
  assert.match(card, /Prove It · Graded by Your Instructor/);
  assert.match(card, />Module 8 · Prove It: Independent Ticket<\/h1>/);
  assert.ok(card.includes(esc(run('ITS06_PROVE_SUMMARY'))), 'the old Prove It card text, word for word');
  assert.match(card, /<ul class="hdl-prove-facts"><li>No coach<\/li><\/ul>/);
  ['Before You Start', 'Work alone. Don’t put any course content into an AI tool.',
    'There are no hints and no right/wrong feedback while you work.', 'Your instructor reviews your work and sets your grade.',
    'Once you submit, Module 9 opens, even before it’s graded.', 'If your result is under 70%, your instructor will ask you to review and redo it.'].forEach((text) => assert.ok(card.includes(esc(text)), `the card shows ${text}`));
  assert.equal(Object.values(HD.modules).filter((m) => m.number === 9).length, 1, 'Module 9 exists');
  assert.deepEqual(copy(run('moduleRequiredLabKeys')(HD, 'its-06', hdUser())), [PROVE]);
  // The Prove It is open (no lock on the step): Start opens the simulator; Not Yet goes back to Module Home.
  assert.match(card, /<a class="hdl-continue" data-hdl-prove-launch href="[^"]*\?prove=its-06&amp;student=[^"]*" target="_blank" rel="opener">[\s\S]*?Start Prove It<\/a>/);
  assert.match(card, /<a class="hdl-back" href="#\/program\/it-support\/module\/8">Not Yet<\/a>/);
  assert.match(statusLine(card, PROVE), /Press Submit in the simulator when you finish the ticket\./);
  assert.equal(inserts().length, 0, 'drawing the screen starts nothing');

  // The old "Work Lab 8.7, the guided lab, first" line is gone (2026-12-26).
  assert.match(card, /Start Prove It/);
  assert.doesNotMatch(card, /the guided lab, first/);
  const proved = hdUser({ [PROVE]: submitted() });
  fresh(proved);
  const sent = section(onScreen(proved, 'prove'), 'its06-prove-it');
  assert.doesNotMatch(sent, /\?prove=|Before You Start|Not Yet/, 'a submitted Prove It opens nothing');
  assert.match(statusLine(sent, PROVE), /waiting for instructor review/);
  const back = hdUser({ [PROVE]: { ...submitted(), reviewedAt: '2026-11-26T15:00:00Z', redoRequested: true } });
  fresh(back);
  const returned = section(onScreen(back, 'prove'), 'its06-prove-it');
  assert.match(returned, /\?prove=its-06[\s\S]*Reopen the Prove It/);
  assert.match(returned, /Returned for revision/);
}

/* ---------------------------------------------------------- Lab 8.7 save */

const ticket = (id, status = 'Resolved') => ({ id, status, console: { matrix: { impact: '3', urgency: '2', priority: 'P4' } } });
const labWork = (tickets = [...LAB_TICKETS.map((id) => ticket(id)), ticket('SR-2207', 'Open')]) => ({ version: 1, tickets });
const coachMessage = (source, work, student = studentOf(signedIn), id = 'hd-m06') => ({ data: { type: 'mnt-coach-complete', id, nonce: 'c-1', student, work }, origin: SIM, source });

async function testGuidedLabSave() {
  for (const work of [
    labWork([ticket('HD-2196', 'In Progress'), ticket('HD-2197'), ticket('SR-2207', 'Open')]),
    labWork([ticket('HD-2196'), ticket('HD-2197', 'In Progress'), ticket('SR-2207', 'Open')]),
    labWork([ticket('HD-2196'), ticket('HD-2197')]),
    labWork([ticket('HD-2196'), ticket('SR-2207', 'Open')]),
    // An old tab's two parts, and each new part missing (2026-12-29).
    labWork([ticket('HD-2196'), ticket('HD-2197'), ticket('SR-2207', 'Open')]),
    labWork([ticket('HD-2196'), ticket('HD-2197'), ticket('HD-2348'), ticket('SR-2207', 'Open')]),
    labWork([ticket('HD-2196'), ticket('HD-2197'), ticket('HD-2349'), ticket('SR-2207', 'Open')]),
    labWork([ticket('HD-2196'), ticket('HD-2197'), ticket('HD-2348'), ticket('HD-2349', 'In Progress'), ticket('SR-2207', 'Open')]),
    labWork([ticket('SR-2107'), ticket('HD-2118')]),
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

  // Another student's work, another origin, or the extension's coach: nothing saved.
  let user = hdUser();
  fresh(user);
  let catcher = replyCatcher();
  await page().onMessage(coachMessage(catcher.source, labWork(), 'student-someoneelse'));
  assert.equal(inserts().length, 0);
  assert.deepEqual(catcher.replies.map((r) => r.data.reason), ['other-student']);
  await page().onMessage({ ...coachMessage(catcher.source, labWork()), origin: 'https://elsewhere.test' });
  await page().onMessage(coachMessage(catcher.source, labWork(), studentOf(signedIn), 'hd-m06-ext'));
  assert.equal(inserts().length, 0, 'the extension saves nothing');

  // All four resolved, with SR-2207: one Lab 8.14 attempt, then the page shows it complete.
  user = hdUser();
  fresh(user);
  page().view(user, HD);
  catcher = replyCatcher();
  await page().onMessage(coachMessage(catcher.source, labWork()));
  assert.equal(inserts().length, 1, 'only Lab 8.14');
  const row = copy(inserts(GUIDED)[0].payload);
  assert.deepEqual([row.state, row.score, row.track_code], ['complete', null, 'HDESK']);
  assert.deepEqual(row.result.work.tickets.map((t) => [t.id, t.status]), [...LAB_TICKETS.map((id) => [id, 'Resolved']), ['SR-2207', 'Open']]);
  assert.deepEqual(row.result.parts, LAB_TICKETS);
  assert.deepEqual(catcher.replies.map((r) => r.data.saved), [true]);
  assert.match(statusLine(page().view(user, HD), GUIDED), /^Lab 8\.14: Complete · /);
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

// The coach's own end: the simulator's Lab 8.7 coach sends the same three
// records the page checks for.
function testCoachSendsWhatThePageNeeds() {
  const coaches = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-coaches.js'), 'utf8');
  // The three the page checks for today stay first; parts=2 adds two more (2026-12-29).
  assert.match(coaches, /'hd-m06': [^\n]*\['HD-2196', 'HD-2197', 'SR-2207'\] :/);
}

/* ---------------------------------------------------------- Lab 8.8 save */

const practiceMessage = (source, { student = studentOf(signedIn), tickets = TICKETS, origin = SIM, nonce = 'p-1', id = 'its-06' } = {}) => ({
  data: { type: 'mnt-practice-complete', id, nonce, student, tickets }, origin, source,
});

async function testPracticeSave() {
  const simData = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-data.js'), 'utf8');
  const complete = /'its-06': \{ title:'Module 8 practice tickets',[^}]*?complete:\[([^\]]*)\]/.exec(simData);
  assert.ok(complete, 'the its-06 practice set');
  const added = /'its-06': \{ title:'Module 8 practice tickets',[\s\S]*?parts2:\{[\s\S]*?complete:\[([^\]]*)\]/.exec(simData);
  assert.deepEqual([...complete[1].match(/HD-\d+/g), ...added[1].match(/HD-\d+/g)], TICKETS, 'the set and its parts=2 tickets');

  let user = hdUser();
  fresh(user);
  page().view(user, HD);
  const { replies, source } = replyCatcher();
  await page().onMessage(practiceMessage(source));
  assert.equal(inserts().length, 1);
  const row = copy(inserts()[0].payload);
  assert.deepEqual([row.lab_key, row.state, row.score, row.track_code], [PRACTICE, 'complete', null, 'HDESK']);
  assert.deepEqual(row.result, { source: 'mnt-practice-complete', practiceSet: 'its-06', tickets: TICKETS, parts: TICKETS }, 'completion, ticket ids and parts only');
  assert.deepEqual(replies, [{ data: { type: 'mnt-practice-received', id: 'its-06', nonce: 'p-1', saved: true }, origin: SIM }]);
  const html = page().view(user, HD);
  assert.equal(statusLine(html, PRACTICE), `Lab 8.15: Complete · ${DAY}`);
  assert.equal(homeRow(html, 'its06-lab-8-2').ticked, true);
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
    ['an old tab’s four', { tickets: TICKETS.slice(0, 4) }, 'incomplete'],
    ['one short', { tickets: TICKETS.slice(0, -1) }, 'incomplete'],
    ['an extra ticket', { tickets: [...TICKETS, 'HD-2202'] }, 'incomplete'],
    ['a lab ticket instead', { tickets: [...TICKETS.slice(0, -1), 'HD-2196'] }, 'incomplete'],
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
  // Module 7's set and another origin are not this page's.
  user = hdUser();
  fresh(user);
  const other = replyCatcher();
  await page().onMessage(practiceMessage(other.source, { id: 'its-05', tickets: ['HD-2191', 'HD-2192', 'HD-2194', 'HD-2195'] }));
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
  assert.ok(sheet.has({ lab_key: PRACTICE }), 'Lab 8.15 has a sheet');
  const base = { track_code: 'HDESK', student_id: 'synthetic', score: null, pass_threshold: 70, completed_at: '2026-11-25T15:00:00Z' };
  const html = sheet.render({ ...base, id: 'm08p-1', lab_key: PRACTICE, result: { source: 'mnt-practice-complete', practiceSet: 'its-06', tickets: TICKETS } });
  assert.match(html, /Module 8 · Lab 8\.15 · Practice tickets \(not graded\)/);
  assert.match(html, new RegExp(TICKETS.join(', ')));
  assert.match(html, /No: Practice It, no score and no answers saved/);
  assert.equal(copy(run('adminGradingLabMeta')({ lab_key: PRACTICE, track_code: 'HDESK' })).kind, 'PRACTICE IT');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: PRACTICE, track_code: 'HDESK' }), false, 'Lab 8.8 is never in the review queue');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: GUIDED, track_code: 'HDESK' }), false, 'nor is Lab 8.7, now the Prove It gates the module');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: PROVE, track_code: 'HDESK' }), true, 'the Prove It is');
  const guided = sheet.render({ ...base, id: 'm08g-1', lab_key: GUIDED, result: { source: 'mnt-coach-complete', work: { version: 1, tickets: [] } } });
  assert.match(guided, /Module 8 · Lab 8\.14 · Guided Lab: an identity morning/);
}

// No old step or lab number is left anywhere students or staff read it
// (2026-12-29). Lessons 8.7 to 8.9 are real steps now, so this looks for the
// old lab numbers and the old checks' numbers with their names.
function testNoOldNumbers() {
  const old = /Labs? 8\.[5-9]\b|8\.5 · Knowledge Check|8\.6 · A\+ Check|8\.9 · Assessment Lab/;
  for (const file of ['portal/it-support-module-06.js', 'portal/it-support-module-06-player.js', 'portal/it-support-module-06-cards.js', 'portal/data.js', 'portal/admin-sheets/hdesk.js', 'ui/helpdesk-data.js', 'ui/helpdesk-coaches.js', 'ui/helpdesk.js']) {
    const found = old.exec(fs.readFileSync(path.join(ROOT, file), 'utf8'));
    assert.equal(found && found[0], null, `${file} has an old Module 8 number`);
  }
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin/ci-check.sh'), 'utf8'), /^node tests\/hdesk-m08-page\.test\.js$/m);
}

/* -------------------------------------------------------------------- run */

(async () => {
  const tests = [testCatalogue, testPageContent, testDiagramsFit, testLabCards, testHome, testCardSort, testCheckData, testChecks, testOlderPassStillCounts, testCheckSaveThatFails, testProveScreen, testGuidedLabSave, testCoachSendsWhatThePageNeeds, testPracticeSave, testInstructorSheets, testNoOldNumbers, testCiRunsThisFile];
  for (const test of tests) await test();
  console.log(`hdesk-m08-page: ${tests.length} tests passed`);
})().catch((error) => { console.error(error); process.exit(1); });
