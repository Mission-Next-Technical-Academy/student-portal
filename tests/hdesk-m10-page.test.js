// Help Desk Module 10 (key its-08) course page, portal/it-support-module-08.js,
// on the shared Help Desk Learn It engine (it-support-learn-engine.js), as
// Modules 2 and 5 (last changed 2026-12-30):
//
//   - The catalogue: two filed lessons of 45 minutes, three labs (Lab 10.10 12
//     minutes, Lab 10.11 8 minutes, the Prove It 10 minutes), 120 minutes in
//     all; ITHD-101.8 keeps all 30 lab minutes.
//   - Module Home: shown as Module 10 in week 5; six lessons (10.1 to 10.6)
//     from two filed lesson keys; twelve steps and a flashcard deck; the labs
//     are numbered as their step is (Lab 10.10 and Lab 10.11). The player test
//     (hdesk-m10-player.test.js) checks the lesson pages and their parts.
//   - The Knowledge Check (10.7, 6 questions) and the two A+ Checks (10.8 and
//     10.9, 12 questions each), each its own screen: 5 of 6 and 9 of 12 pass
//     and save "complete"; fewer fail, save nothing and show no right answer; a
//     failed save keeps the results.
//   - The clock cause (a wrong clock, the CMOS battery, certificate date
//     warnings) is taught in Lessons 10.2 and 10.3 and never appears in a check,
//     except the one approved CMOS battery question (added 2027-01-02).
//   - Lab 10.10: the coach's Finish saves an attempt only when HD-2255 is
//     Resolved, HD-2110 is not Resolved and has a note, and Part C is finished.
//   - Lab 10.11: the practice set's message saves one completion record, and
//     only for the six tickets the simulator's set reports.
//   - The Prove It screen (10.12) launches the Prove shift; it is open (the
//     Prove It lock is not decided) and submitting opens Module 11.
//   - No old step or lab number is left.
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
// 0.999999 keeps every shuffle in that order (the shuffle itself is tested in
// hdesk-learn-engine.test.js).
run('HdeskLearn.random = () => 0.999999');
run("var M10 = HdeskLearn.get('its-08')");
ctx.render = () => {};
let signedIn = null;
ctx.currentUser = async () => signedIn;

const SIM = new URL(run('SIM_ORIGIN')).origin;
const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const page = () => run(`MODULE_LABS['it-support/10']`);
const studentOf = (user) => LabRuntime.anonymousStudentId(user);
const copy = (value) => JSON.parse(JSON.stringify(value));
const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const STATE_ID = 'its08-page-v1';
const GUIDED = 'lab-its-08-unfamiliar-problems';
const PRACTICE = 'lab-its-08-practice-tickets';
const PROVE = 'lab-its-08-prove-it';
const OLD_TICKETS = ['HD-2223', 'HD-2224', 'HD-2225'];
const TICKETS = [...OLD_TICKETS, 'HD-2372', 'HD-2373', 'HD-2374'];
const DAY = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const PAGE_FILE = path.join(ROOT, 'portal/it-support-module-08.js');
const CSS_FILE = path.join(ROOT, 'portal/it-support-module-08.css');
// What a student must never see. The later Prove It ticket's id is built from
// parts so this file doesn't spell it out.
const LATER_TICKET = ['HD', '21' + '31'].join('-');
const BANNED = new RegExp(`${LATER_TICKET}|(?<!\\()Module 8\\b(?!’s)|lab VM|virtual machine`, 'i');
// The clock cause: taught in Lessons 10.2 and 10.3, never asked (one approved
// exception, APPROVED_CLOCK_QUESTION, added 2027-01-02).
const CLOCK_CAUSE = /clock|CMOS|certificate|time and\/or date|date is wrong|date and time|w32tm|Kerberos/i;
// The build plan's task ids never appear.
const PLAN_ID = /\b(?:[A-KM-Z]\d{2}|TD-\d{3})\b/;

function hdUser(attempts = {}, name = 'm10page') {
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
  run('M10.loadedFor = null; M10.screen = null; M10.player = null');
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
const submitted = (at = '2026-11-26T15:00:00Z') => ({ completedAt: at, reviewedAt: null, redoRequested: false, supersededAt: null });
// A screen as the student sees it: a check id ('learn', 'aplus') or 'prove'.
function onScreen(user, name) {
  page().view(user, HD);
  run(`M10.screen = '${name}'`);
  const html = page().view(user, HD);
  run('M10.screen = null');
  return html;
}
const checks = () => copy(run('ITS08_CHECKS'));
// Answers every question (one choice each) and submits.
function sitCheck(id, choices) {
  const act = (action) => run('M10.checkAction')(action, id);
  act('start');
  choices.forEach((choice, i) => { run('M10.checkChoose')(choice, id); act(i < choices.length - 1 ? 'next' : 'submit'); });
}
const resultCards = (html) => html.split('<li class="hdl-result ').slice(1).map((card) => card.slice(0, card.indexOf('</li>')));
const FIELDS = { learn: ['learnCheckCompleted', 'learnCheckCompletedAt'], aplus: ['aplusCheckCompleted', 'aplusCheckCompletedAt'], remote: ['aplusRemoteCheckCompleted', 'aplusRemoteCheckCompletedAt'] };
const CHECK = {
  learn: { num: '10.7', target: 'its08-check-learn', title: 'Knowledge Check', pass: 5, next: '10.8 · A\\+ Check: Ports, Power and Displays' },
  aplus: { num: '10.8', target: 'its08-check-aplus', title: 'A\\+ Check: Ports, Power and Displays', pass: 9, next: '10.9 · A\\+ Check: Remote Access and Environment' },
  remote: { num: '10.9', target: 'its08-check-remote', title: 'A\\+ Check: Remote Access and Environment', pass: 9, next: '10.10 · Guided Lab' },
};

/* ------------------------------------------------------------ catalogue */

function testCatalogue() {
  const m = HD.modules['its-08'];
  assert.deepEqual([m.number, m.week, m.durationMinutes, m.lessons, m.labs], [10, 5, 120, 2, 3]);
  assert.equal(m.title, 'Troubleshooting Methodology & Diagnostics', 'the filed title');
  assert.deepEqual(copy(m.curriculumItems.map((item) => [item.key, item.title, item.durationMinutes, item.parentAllocations.map((a) => [a.code, a.minutes])])), [
    ['its-08-lesson-01', 'Remote Support Etiquette & Tools', 45, [['ITHD-101.8', 45]]],
    ['its-08-lesson-02', 'Structured Troubleshooting & Stop-and-Escalate Judgment', 45, [['ITHD-101.8', 45]]],
  ], 'the filed lesson keys, titles, minutes and parents');
  const labs = copy(run('LABS').filter((l) => l.module === 'its-08'));
  assert.deepEqual(labs.map((l) => [l.key, l.title, l.instructionalMinutes, l.phase || null, l.parentAllocations.map((a) => [a.code, a.minutes])]), [
    [GUIDED, 'Lab 10.10 · Guided Lab: two remote sessions', 12, 'practice', [['ITHD-101.8', 12]]],
    [PRACTICE, 'Lab 10.11 · Practice tickets (not graded)', 8, 'practice', [['ITHD-101.8', 8]]],
    [PROVE, 'Module 10 · Prove It: Independent Ticket', 10, null, [['ITHD-101.8', 10]]],
  ]);
  const parent = labs.reduce((sum, l) => sum + l.parentAllocations.reduce((s, a) => s + a.minutes, 0), 0);
  assert.equal(parent, 30, 'ITHD-101.8 keeps the old lab’s 30 minutes');
  const lessons = m.curriculumItems.reduce((sum, item) => sum + item.durationMinutes, 0);
  assert.equal(lessons + labs.reduce((sum, l) => sum + l.instructionalMinutes, 0), 120, 'lessons and labs total 120');
  const text = JSON.stringify({ labs, summary: m.summary, objectives: m.curriculumItems.map((i) => i.objective), skills: m.skills });
  assert.doesNotMatch(text, BANNED, 'no catalogue text names a banned word');
  assert.doesNotMatch(text, /Windows Server 20\d\d/i);
  assert.doesNotMatch(text, /CMOS|certificate/i, 'no catalogue text names the clock cause');
  // The curriculum checker expects the page's two lessons at 60 minutes each.
  assert.match(fs.readFileSync(path.join(ROOT, 'bin/its-curriculum-check.js'), 'utf8'), /'its-08': \[60, 60\]/);
}

/* ----------------------------------------------------------------- page */

function testPageContent() {
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  assert.match(html, /class="hdl-shell its08-shell"/);
  assert.match(html, /Module 10 · 2 Hours · Week 5/, 'the header shows Module 10, 120 minutes, week 5');
  assert.match(html, />Troubleshooting Methodology (?:&amp;|and) Diagnostics<\/h1>/);
  assert.doesNotMatch(html, /its01-lesson"|data-its-reading-action|munified-nav|its01-hero/,'the old lesson cards, rail and hero are gone');
  assert.doesNotMatch(html, /id="its08-prove-it"|id="its08-check-|\?prove=/, 'Home has no Prove It or check section: they open as screens');
  const shown = words(html);
  assert.doesNotMatch(shown, BANNED, 'nothing a student sees names a banned word');
  assert.doesNotMatch(shown, PLAN_ID, 'no plan task id on the page');
  assert.doesNotMatch(html, /BitLocker|Remote Desktop Services|Windows Server 20\d\d/i);
  // The objective, word for word.
  assert.ok(shown.includes('A+ Core 1: 2.1 (RDP 3389, SSH 22) · 4.1 (remote and virtual desktops) · 5.1 (motherboard, power and heat symptoms) · 5.3 (display and projector symptoms).'));
  assert.doesNotMatch(shown, /Competencies:/, 'no internal mapping notes on the hero (2026-12-20)');
  assert.ok(shown.includes('By the end of this module you can run a remote session that is safe, consented, and narrated'));
  // The whole file, comments included.
  const source = fs.readFileSync(PAGE_FILE, 'utf8');
  assert.doesNotMatch(source, new RegExp(`${LATER_TICKET}|lab VM`, 'i'));
  // Lessons 10.1 to 10.3 (Readings 1 to 3) say nothing of virtual machines;
  // Lesson 10.4 teaches them (2026-12-30).
  let reading = 0;
  const early = run('ITS08_LESSONS').flatMap((lesson) => lesson.blocks).filter((block) => {
    if (block.h) reading = Number(/^Reading (\d+)/.exec(block.h)[1]);
    return reading <= 3;
  });
  assert.doesNotMatch(JSON.stringify(early), /virtual machine/i);
  assert.doesNotMatch(source, PLAN_ID, 'no plan task id in the page file');
  assert.doesNotMatch(source, /Windows Server 20\d\d|itsRegisterCoachModule|its06|ITS08_PROVE_OPEN/i);
  // No card sort on this page.
  assert.doesNotMatch(html, /cardsort|card sort|its02-sort-card|Name it/i, 'Module 10 has no card sort');
  // The file the curriculum check reads: two lessons with the filed titles,
  // each its filed 45 minutes plus its share of the labs (60).
  const pairs = [...source.matchAll(/title:\s*'((?:[^'\\]|\\.)*)',\s*minutes:\s*(\d+)/g)].map((m) => [m[1].replace(/\\'/g, "'"), Number(m[2])]);
  assert.deepEqual(pairs, [
    ['Remote Support Etiquette & Tools', 60],
    ['Structured Troubleshooting & Stop-and-Escalate Judgment', 60],
  ]);
  // The stylesheet: every rule is scoped to this page's own classes.
  const css = fs.readFileSync(CSS_FILE, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const selectors = [...css.matchAll(/(?:^|\})\s*([^{}@]+)\{/g)].map((m) => m[1].trim()).filter(Boolean);
  assert.ok(selectors.length >= 3, 'the stylesheet has rules');
  selectors.forEach((selector) => assert.match(selector, /its08/, `"${selector}" is scoped to Module 10`));
  assert.doesNotMatch(css, PLAN_ID);
}

// The clock cause is taught in the lessons and nowhere a student is asked
// about it, apart from the one question Megan approved on 2027-01-02.
const APPROVED_CLOCK_QUESTION = 'A desktop was unplugged in storage for a year. It starts up thinking it is three years ago. After a time sync the clock is right, but the next morning it is wrong again. What is most likely failing?';
function testClockCauseStaysOutOfTheChecks() {
  const all = checks();
  assert.equal(all.aplus.questions.filter((q) => q.q === APPROVED_CLOCK_QUESTION).length, 1, 'the approved question, once');
  Object.entries(all).forEach(([id, check]) => check.questions.forEach((q, i) => {
    if (id === 'aplus' && q.q === APPROVED_CLOCK_QUESTION) return;
    assert.doesNotMatch(JSON.stringify(q), CLOCK_CAUSE, `${id} question ${i + 1} never names the clock cause`);
  }));
  // Both labs submitted, so the Prove It screen opens (2026-12-26 lock).
  const user = hdUser({ [GUIDED]: submitted(), [PRACTICE]: submitted() });
  fresh(user);
  const proveScreen = words(onScreen(user, 'prove'));
  assert.match(proveScreen, /Start Prove It/);
  assert.doesNotMatch(proveScreen, CLOCK_CAUSE, 'the Prove It screen names no cause');
  assert.doesNotMatch(run('ITS08_OBJECTIVE'), CLOCK_CAUSE);
  assert.doesNotMatch(run('ITS08_PROVE_SUMMARY'), CLOCK_CAUSE);
}

// No diagram line is wider than the box it sits in (0.56 em a character, the
// estimate the drawing code wraps with) at the engine's sizes for that layout.
function testDiagramsFit() {
  const DG = copy(run('HdeskLearn.DG'));
  for (const key of ['session', 'tool', 'loop', 'domain', 'screen']) {
    for (const layout of ['wide', 'narrow']) {
      const svg = run(`ITS08_DIAGRAM_DRAW.${key}('${layout}')`);
      const [, w, h] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
      assert.ok(Number(w) <= (layout === 'wide' ? 768 : 320), `${key} ${layout}: ${w} units wide`);
      const boxes = [...svg.matchAll(/<rect class="[^"]*" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)].map((m) => m.slice(1).map(Number));
      boxes.forEach(([bx, by, bw, bh]) => assert.ok(bx + bw <= Number(w) + 1 && by + bh <= Number(h) + 1, `${key} ${layout}: a box fits`));
      for (const m of svg.matchAll(/<text class="([^"]+)" x="([\d.]+)" y="([\d.]+)"([^>]*)>([^<]*)</g)) {
        if (m[4].includes('middle') || m[4].includes('"end"') || /num-text/.test(m[1])) continue;
        const size = m[1] === 'its01-dg-title' ? DG[layout].title : DG[layout].text;
        const [x, y] = [Number(m[2]), Number(m[3])];
        const right = x + m[5].replace(/&[a-z#0-9]+;/g, 'x').length * size * 0.56;
        assert.ok(right <= Number(w) + 1, `${key} ${layout}: "${m[5]}" fits across`);
        assert.ok(y <= Number(h), `${key} ${layout}: "${m[5]}" fits down`);
        const box = boxes.find(([bx, by, bw, bh]) => x >= bx && x <= bx + bw && y > by && y <= by + bh);
        if (box) assert.ok(right <= box[0] + box[2] + 1, `${key} ${layout}: "${m[5]}" fits its box`);
      }
      // Every word drawn is in the screen-reader description.
      const said = run(`its08DiagramWords('${key}')`);
      for (const m of svg.matchAll(/<text[^>]*>([^<]+)</g)) {
        const text = m[1].replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').trim();
        text.split(/\s+/).forEach((word) => assert.ok(said.includes(word.replace(/[.,:;]$/, '')), `${key} ${layout}: "${word}" is in the description`));
      }
    }
  }
}

/* ----------------------------------------------------------------- home */

function testHome() {
  const user = hdUser();
  fresh(user);
  let html = page().view(user, HD);
  const steps = copy(run('ITS08_STEPS'));
  assert.deepEqual(steps.map((s) => s.num), ['10.1', '10.2', '10.3', '10.4', '10.5', '10.6', '10.7', '10.8', '10.9', '10.10', '10.11', '10.12']);
  assert.equal(steps.filter((s) => s.reading !== undefined).length, 6, 'six lessons');
  const count = (name) => steps.filter((s) => s.section === name).length;
  assert.deepEqual([count('learn'), count('practice'), count('prove')], [9, 2, 1]);
  assert.match(html, new RegExp(`0/${count('learn')} Done[\\s\\S]*0/${count('practice')} Done[\\s\\S]*0/${count('prove')} Passed`), 'the header boxes count Learn It, Practice It and Prove It');
  assert.match(html, /0 of 12 steps done/);
  assert.doesNotMatch(html, /about \d+ minutes|hours? left|minutes left/, 'no row shows minutes');
  assert.equal(homeRow(html, 'its08-reading-1').look, 'next');
  ['its08-reading-2', 'its08-reading-6', 'its08-check-learn', 'its08-check-aplus', 'its08-check-remote'].forEach((target) => assert.equal(homeRow(html, target).look, 'todo'));
  assert.match(homeRow(html, 'its08-reading-3').text, /10\.3 · Power, Heat, and Displays at Tier 1/);
  assert.match(homeRow(html, 'its08-reading-4').text, /10\.4 · Remote Access Methods and Their Risks/);
  assert.match(homeRow(html, 'its08-check-remote').text, /10\.9 · A\+ Check: Remote Access and Environment/);
  assert.match(homeRow(html, 'its08-lab-10-1').text, /10\.10 · Guided Lab/);
  assert.match(homeRow(html, 'its08-lab-10-2').text, /10\.11 · Practice Tickets/);
  assert.match(homeRow(html, 'its08-prove-it').text, /10\.12 · Assessment Lab/);
  assert.match(html, /Flashcards/, 'the deck is on Module Home');
  // The Curriculum Dashboard card shows the same counts.
  const card = run('moduleCard')(HD, 'its-08', user);
  assert.match(card, /9 Lessons &amp; Checks<\/span>/);
  assert.match(card, /3 Labs<\/span>/);
  assert.match(card, /1 Flashcard Deck<\/span>/);

  // Each lesson's done mark counts on its own.
  const state = run('itsReadingsState')(user, 'its-08');
  LabRuntime.saveCaseState('its-08-readings-v1', 'its-08', user, { ...state, readings: { 'its-08-reading-1': '2026-12-16T12:00:00Z', 'its-08-reading-3': '2026-12-16T12:30:00Z' } });
  html = page().view(user, HD);
  assert.deepEqual(['its08-reading-1', 'its08-reading-2', 'its08-reading-3'].map((target) => homeRow(html, target).look), ['done', 'next', 'done']);
  assert.match(html, /2\/9 Done/);

  // Prove It: waiting is not passed; returned shows Returned; only an approval passes.
  const proveRow = (attempt) => {
    const u = hdUser({ [PROVE]: attempt });
    fresh(u);
    const view = page().view(u, HD);
    return { view, row: homeRow(view, 'its08-prove-it') };
  };
  assert.match(proveRow(submitted()).row.text, /In Review/);
  assert.match(proveRow(submitted()).view, /0\/1 Passed/);
  assert.match(proveRow({ ...submitted(), reviewedAt: '2026-11-27T15:00:00Z', redoRequested: true }).row.text, /Returned/);
  assert.match(proveRow({ ...submitted(), reviewedAt: '2026-11-27T15:00:00Z' }).view, /1\/1 Passed/);
}

function testLabCards() {
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  const guided = section(html, 'its08-lab-10-1');
  assert.match(guided, /\?coach=hd-m08&amp;restart=1&amp;student=[^"#]*&amp;parts=2#/, 'Lab 10.10 launches the hd-m08 coach with Part C');
  assert.match(guided, /Start Lab 10\.10 walkthrough/);
  assert.match(guided, /Part C is Practice Connections/);
  assert.match(guided, /Feedback only, no score/);
  assert.match(guided, /Practice: not graded/, 'Lab 10.10 is Practice It');
  assert.doesNotMatch(guided, /Your instructor reviews/);
  const practice = section(html, 'its08-lab-10-2');
  assert.match(practice, /\?practice=its-08&amp;student=[^"&#]*&amp;parts=2#/, 'Lab 10.11 opens all six tickets');
  assert.doesNotMatch(practice, /done=/);
  assert.match(practice, /Practice: not graded/);
  assert.match(practice, /One ticket stays open for a later check: set its Follow-up/);
  assert.match(statusLine(html, PRACTICE), /Finish all six tickets/);
  assert.doesNotMatch(html, /Your progress:|Guided labs|Lab progress/);
  // Lab 10.10 is Practice It: a saved attempt reads Complete at once, with no instructor review.
  const saved = hdUser({ [GUIDED]: submitted() });
  fresh(saved);
  const savedHtml = page().view(saved, HD);
  assert.match(statusLine(savedHtml, GUIDED), /^Lab 10\.10: Complete · .+$/);
  assert.equal(homeRow(savedHtml, 'its08-lab-10-1').ticked, true);
  assert.doesNotMatch(savedHtml, /waiting for instructor review/);
  // A saved record from the three-ticket set: the link says those are done.
  const old = hdUser({ [PRACTICE]: submitted() });
  fresh(old);
  assert.ok(section(page().view(old, HD), 'its08-lab-10-2').includes(`done=${OLD_TICKETS.join(',')}&amp;parts=2#`));
}

/* ------------------------------------------------ 10.12 Prove It screen */

function testProveScreen() {
  // Both Practice It labs submitted: the Prove It opens (2026-12-26 lock).
  const user = hdUser({ [GUIDED]: submitted(), [PRACTICE]: submitted() });
  fresh(user);
  const html = onScreen(user, 'prove');
  const card = section(html, 'its08-prove-it');
  assert.match(html, /<li><a href="#\/program\/it-support\/module\/10">Module 10<\/a><\/li>\s*<li><span aria-current="page">10\.12<\/span>/, 'breadcrumb … › Module 10 › 10.12');
  assert.match(card, /Prove It · Graded by Your Instructor/);
  assert.match(card, />Module 10 · Prove It: Independent Ticket<\/h1>/);
  assert.ok(card.includes(esc(run('ITS08_PROVE_SUMMARY'))), 'the old Prove It card text, word for word');
  ['Before You Start', 'Work alone. Don’t put any course content into an AI tool.',
    'Your instructor reviews your work and sets your grade.',
    'Once you submit, Module 11 opens, even before it’s graded.'].forEach((text) => assert.ok(card.includes(esc(text)), `the screen shows ${text}`));
  // The Prove It is open: Start opens the simulator, no lock text.
  assert.equal(HD.modules['its-09'].number, 11);
  assert.deepEqual(copy(run('moduleRequiredLabKeys')(HD, 'its-08', hdUser())), [PROVE]);
  assert.match(card, /<a class="hdl-continue" data-hdl-prove-launch href="[^"]*\?prove=its-08&amp;student=[^"]*" target="_blank" rel="opener">[\s\S]*?Start Prove It<\/a>/);
  assert.match(card, /<a class="hdl-back" href="#\/program\/it-support\/module\/10">Not Yet<\/a>/);
  assert.match(statusLine(card, PROVE), /Press Submit in the simulator when you finish the ticket\./);
  assert.equal(inserts().length, 0, 'drawing the screen starts nothing');

  // The old "work the guided lab first" line is gone (2026-12-26).
  assert.doesNotMatch(card, /the guided lab, first/);
  const proved = hdUser({ [PROVE]: submitted() });
  fresh(proved);
  const sent = section(onScreen(proved, 'prove'), 'its08-prove-it');
  assert.doesNotMatch(sent, /\?prove=|Before You Start|Not Yet/, 'a submitted Prove It opens nothing');
  assert.match(statusLine(sent, PROVE), /waiting for instructor review/);
  const back = hdUser({ [PROVE]: { ...submitted(), reviewedAt: '2026-11-27T15:00:00Z', redoRequested: true } });
  fresh(back);
  const returned = section(onScreen(back, 'prove'), 'its08-prove-it');
  assert.match(returned, /\?prove=its-08[\s\S]*Reopen the Prove It/);
  assert.match(returned, /Returned for revision/);
}

/* ------------------------------------------------------ Knowledge Checks */

function testKnowledgeCheckData() {
  const all = checks();
  assert.equal(run('ITS08_CHECK_PASS_TENTHS'), 7, 'the pass mark stays 70%');
  assert.deepEqual([all.learn.questions.length, all.aplus.questions.length, all.remote.questions.length], [6, 12, 12]);
  assert.deepEqual(all.learn.questions.map((q) => q.answer), [1, 1, 1, 1, 1, 1]);
  assert.deepEqual(all.aplus.questions.map((q) => q.answer), [2, 1, 1, 1, 1, 1, 1, 0, 0, 1, 2, 3]);
  assert.deepEqual(all.remote.questions.map((q) => q.answer), [0, 2, 1, 3, 2, 1, 0, 3, 2, 1, 0, 3]);
  assert.deepEqual(Object.values(all).map((check) => check.title), ['Knowledge Check', 'A+ Check: Ports, Power and Displays', 'A+ Check: Remote Access and Environment']);
  for (const [id, check] of Object.entries(all)) {
    check.questions.forEach((q, i) => {
      assert.equal(q.choices.length, 4, `${id} question ${i + 1} has four choices`);
      assert.equal(q.ifWrong[q.answer], null, `${id} question ${i + 1}: no If wrong line on the answer`);
      q.choices.forEach((_, c) => { if (c !== q.answer) assert.ok(q.ifWrong[c], `${id} question ${i + 1} choice ${c}: an If wrong line`); });
      assert.ok(q.why, `${id} question ${i + 1}: a Why line`);
      assert.doesNotMatch(q.why, /Reading \d/, `${id} question ${i + 1}: Lesson, not Reading`);
      q.ifWrong.forEach((line) => assert.ok(!line || !line.toLowerCase().includes(q.choices[q.answer].toLowerCase()), `${id} question ${i + 1}: "${line}" names the answer`));
    });
  }
  // Where a question points a student, the lesson is named.
  assert.match(all.learn.questions[0].why, /\(Table 2 in Lesson 10\.1/);
  assert.match(all.learn.questions[1].ifWrong[0], /privacy breach/);
  assert.equal(all.aplus.questions[6].ifWrong[0], 'This treats a safety problem as one that can wait.');
  assert.equal(all.aplus.questions[6].ifWrong[3], 'This puts a failing part straight back to work.');
  assert.match(all.learn.questions[4].q, /\*\*Audience: Desktop Support\*\*/);
}

async function testKnowledgeChecks() {
  for (const id of Object.keys(CHECK)) {
    const info = CHECK[id];
    const user = hdUser({}, `m10check${id}`);
    fresh(user);
    const check = checks()[id];
    const total = check.questions.length;
    const right = check.questions.map((q) => q.answer);
    const wrong = (i) => (right[i] + 1) % 4;
    const screen = () => onScreen(user, id);
    const act = (action) => run('M10.checkAction')(action, id);

    // Intro: the number, the AI box and Start.
    let html = screen();
    assert.match(html, new RegExp(`<span aria-current="page">${info.num.replace('.', '\\.')}</span>`));
    assert.match(html, new RegExp(`>${info.num.replace('.', '\\.')} · ${info.title}</h1>`));
    assert.match(html, /Answer without the assistance of AI\. No AI tools for knowledge checks\./);
    assert.match(html, /data-hdl-quiz="start"[^>]*>Start</);

    // A question: no feedback while answering.
    act('start');
    run('M10.checkChoose')(wrong(0), id);
    html = screen();
    assert.match(html, new RegExp(`Question 1 of ${total}`));
    assert.doesNotMatch(html, /Correct|Incorrect|Not quite/);

    // One under the pass mark: results, no save, no right answer shown.
    const failing = right.map((answer, i) => (i < total - info.pass + 1 ? wrong(i) : answer));
    sitCheck(id, failing);
    html = screen();
    assert.match(html, /You need 70%\. Review the lessons, then retake it\./);
    assert.doesNotMatch(html, /CONGRATULATIONS/);
    assert.match(html, /<a class="hdl-continue" href="#\/program\/it-support\/module\/10"[^>]*>Review Lessons<\/a>/);
    assert.match(html, /Retake the Check/);
    const cards = resultCards(html);
    assert.equal(cards.length, total, 'every result at once');
    cards.slice(0, total - info.pass + 1).forEach((card, i) => {
      assert.match(card, /Incorrect/);
      assert.ok(card.includes(esc(check.questions[i].ifWrong[wrong(i)])) || card.includes(esc(check.questions[i].ifWrong[wrong(i)]).replace(/&#39;/g, "'")), `question ${i + 1} explains the wrong choice`);
      assert.ok(!card.includes(`<strong>${esc(check.questions[i].choices[right[i]])}</strong>`) && !card.includes(esc(check.questions[i].why)), `question ${i + 1} never shows the right answer`);
    });
    assert.notEqual(LabRuntime.load(STATE_ID, user, {})[FIELDS[id][0]], true, 'a fail saves nothing');
    assert.equal(homeRow(page().view(user, HD), info.target).ticked, false);

    // Retake at the pass mark: CONGRATULATIONS, saved once confirmed.
    act('retake');
    sitCheck(id, right.map((answer, i) => (i === 0 ? wrong(0) : answer)));
    html = screen();
    assert.match(html, /CONGRATULATIONS!/);
    assert.match(html, /Saving…/);
    assert.equal(homeRow(page().view(user, HD), info.target).ticked, false, 'not Done while it saves');
    await flushSaves();
    html = screen();
    assert.match(html, new RegExp(`Saved\\. ${info.num.replace('.', '\\.')} counts as done on Module 10 Home`));
    assert.match(html, new RegExp(`Next: ${info.next}`));
    const saved = LabRuntime.load(STATE_ID, user, {});
    assert.equal(saved[FIELDS[id][0]], true);
    assert.ok(saved[FIELDS[id][1]]);
    assert.equal(inserts().length, 0, 'the check saves no attempt');
    assert.equal(homeRow(page().view(user, HD), info.target).ticked, true);
    // The other checks are untouched.
    Object.keys(CHECK).filter((other) => other !== id).forEach((other) => assert.notEqual(saved[FIELDS[other][0]], true, `${other} is not marked`));

    // A lower retake never undoes the saved pass.
    act('retake');
    sitCheck(id, right.map((_, i) => wrong(i)));
    await flushSaves();
    assert.match(screen(), /Your earlier pass still counts on Module 10 Home/);
    assert.equal(LabRuntime.load(STATE_ID, user, {})[FIELDS[id][0]], true);
    assert.equal(homeRow(page().view(user, HD), info.target).ticked, true);
  }
}

// A pass saved before this page moved to the engine (no picks saved) still
// counts, and a lower retake doesn't undo it.
async function testOlderPassStillCounts() {
  const user = hdUser({}, 'm10older');
  user.remoteCaseState = { 'its-08': { [STATE_ID]: { labId: STATE_ID, learnCheckCompleted: true, learnCheckCompletedAt: '2026-12-01T10:00:00.000Z', aplusCheckCompleted: true, aplusCheckCompletedAt: '2026-12-01T10:05:00.000Z', consoleStarted: false, consoleCompleted: false, savedAt: '2026-12-01T10:06:00.000Z' } } };
  fresh(user);
  const html = page().view(user, HD);
  assert.equal(homeRow(html, 'its08-check-learn').ticked, true);
  assert.equal(homeRow(html, 'its08-check-aplus').ticked, true);
  const right = checks().aplus.questions.map((q) => q.answer);
  sitCheck('aplus', right.map((answer) => (answer + 1) % 4));
  await flushSaves();
  assert.equal(LabRuntime.load(STATE_ID, user, {}).aplusCheckCompleted, true, 'the older pass is kept');
  assert.equal(homeRow(page().view(user, HD), 'its08-check-aplus').ticked, true);
  assert.equal(homeRow(page().view(user, HD), 'its08-check-remote').ticked, false, 'the new check is still to do');
}

// A save the account refuses: the results stay, nothing says Done, Try Again saves it.
async function testCheckSaveThatFails() {
  const user = hdUser({}, 'm10save');
  fresh(user);
  page().view(user, HD);
  const right = checks().learn.questions.map((q) => q.answer);
  const realPersist = ctx.persistModuleCaseState;
  ctx.persistModuleCaseState = async () => false;
  try {
    sitCheck('learn', right);
    await quiet(flushSaves);
    const html = onScreen(user, 'learn');
    assert.equal(LabRuntime.load(STATE_ID, user, {}).learnCheckCompleted, false, 'a refused save takes the tick off');
    assert.match(html, /Your result didn’t save, so 10\.7 is not marked done yet/);
    assert.match(html, /data-hdl-quiz="retry"/);
    assert.match(html, />100%</, 'the results stay on screen');
    assert.equal(homeRow(page().view(user, HD), 'its08-check-learn').ticked, false);
  } finally {
    ctx.persistModuleCaseState = realPersist;
  }
  run('M10.checkAction')('retry', 'learn');
  await flushSaves();
  assert.equal(LabRuntime.load(STATE_ID, user, {}).learnCheckCompleted, true);
  assert.match(onScreen(user, 'learn'), /Saved\. 10\.7 counts as done/);
}

/* --------------------------------------------------------- Lab 10.10 save */

const note = { text: 'Handed to Desktop Support: the port is blocked on their side.' };
const ticket = (id, status = 'Resolved', notes = []) => ({ id, number: `INC${id.slice(3)}`, status, notes });
const labWork = (tickets = [ticket('HD-2255'), ticket('HD-2110', 'Escalated', [note])], parts = ['C']) => ({ version: 1, tickets, parts });
const coachMessage = (source, work, student = studentOf(signedIn), id = 'hd-m08') => ({ data: { type: 'mnt-coach-complete', id, nonce: 'c-1', student, work }, origin: SIM, source });

function testLab1CompleteRule() {
  const complete = (work) => run('its08Lab1Complete')(copy(work));
  assert.equal(complete(labWork()), true);
  assert.equal(complete(labWork([ticket('HD-2255'), ticket('HD-2110', 'In Progress', [note])])), true, 'HD-2110 only has to be not Resolved');
  assert.equal(complete(labWork([ticket('HD-2110', 'Escalated', [note]), ticket('HD-2255')])), true, 'the order does not matter');
  for (const [name, work] of [
    ['HD-2255 not resolved', labWork([ticket('HD-2255', 'In Progress'), ticket('HD-2110', 'Escalated', [note])])],
    ['HD-2110 resolved', labWork([ticket('HD-2255'), ticket('HD-2110', 'Resolved', [note])])],
    ['HD-2110 with no notes', labWork([ticket('HD-2255'), ticket('HD-2110', 'Escalated')])],
    ['HD-2110 missing', labWork([ticket('HD-2255')])],
    ['HD-2255 missing', labWork([ticket('HD-2110', 'Escalated', [note])])],
    ['another module’s tickets', labWork([ticket('HD-2212'), ticket('HD-2213')])],
    ['no tickets', labWork([])],
    ['Part C not finished', labWork(undefined, [])],
    ['no parts list, as a tab from before Part C sends', { version: 1, tickets: labWork().tickets }],
    ['no work', null],
  ]) assert.equal(complete(work), false, name);
}

async function testGuidedLabSave() {
  // Unfinished work: nothing saved and the simulator hears why.
  for (const work of [
    labWork([ticket('HD-2255', 'In Progress'), ticket('HD-2110', 'Escalated', [note])]),
    labWork([ticket('HD-2255'), ticket('HD-2110', 'Resolved', [note])]),
    labWork([ticket('HD-2255'), ticket('HD-2110', 'Escalated')]),
    labWork([ticket('HD-2255')]),
    labWork([]),
    labWork(undefined, []),
  ]) {
    const user = hdUser();
    fresh(user);
    page().view(user, HD);
    const { replies, source } = replyCatcher();
    await page().onMessage(coachMessage(source, work));
    assert.equal(inserts().length, 0);
    assert.deepEqual(replies.map((r) => [r.data.saved, r.data.reason]), [[false, 'incomplete']]);
  }

  // Another student's work, another origin, or another module's coach: nothing saved.
  let user = hdUser();
  fresh(user);
  let catcher = replyCatcher();
  await page().onMessage(coachMessage(catcher.source, labWork(), 'student-someoneelse'));
  assert.equal(inserts().length, 0);
  assert.deepEqual(catcher.replies.map((r) => r.data.reason), ['other-student']);
  await page().onMessage({ ...coachMessage(catcher.source, labWork()), origin: 'https://elsewhere.test' });
  await page().onMessage(coachMessage(catcher.source, labWork(), studentOf(signedIn), 'hd-m04'));
  assert.equal(inserts().length, 0, 'another origin or coach saves nothing');
  assert.equal(catcher.replies.length, 1, 'and gets no reply from this page');

  // All three parts finished: one Lab 10.10 attempt.
  user = hdUser();
  fresh(user);
  page().view(user, HD);
  catcher = replyCatcher();
  await page().onMessage(coachMessage(catcher.source, labWork()));
  assert.equal(inserts().length, 1, 'only Lab 10.10');
  const row = copy(inserts(GUIDED)[0].payload);
  assert.deepEqual([row.score, row.track_code], [null, 'HDESK']);
  assert.ok(['complete', 'submitted'].includes(row.state), `a saved state (${row.state})`);
  assert.deepEqual(row.result.work.tickets.map((t) => [t.id, t.status]), [['HD-2255', 'Resolved'], ['HD-2110', 'Escalated']]);
  assert.deepEqual(row.result.parts, ['HD-2255', 'HD-2110', 'part-C']);
  assert.deepEqual(catcher.replies.map((r) => r.data.saved), [true]);
  const after = LabRuntime.load(STATE_ID, user, {});
  assert.deepEqual([after.consoleStarted, after.consoleCompleted], [true, true], 'the page records the walkthrough');
  const line = statusLine(page().view(user, HD), GUIDED);
  assert.match(line, /^Lab 10\.10: Complete · /);
  assert.doesNotMatch(line, /waiting for instructor review/);
  await page().onMessage(coachMessage(replyCatcher().source, labWork()));
  assert.equal(inserts().length, 1, 'finishing again sends nothing new');
  // An old tab, without Part C, after the lab is recorded: not told it wasn't saved.
  catcher = replyCatcher();
  await page().onMessage(coachMessage(catcher.source, labWork([ticket('HD-2255'), ticket('HD-2110', 'Escalated', [note])], [])));
  assert.deepEqual(catcher.replies.map((r) => r.data.saved), [true]);
  assert.equal(inserts().length, 1);

  // The save fails: not received, nothing shows submitted.
  user = hdUser();
  fresh(user);
  page().view(user, HD);
  ctx.supabaseResponder = (call) => (call.table === 'lab_attempts' && call.op === 'insert' ? { data: null, error: { message: 'network' } } : { data: null, error: null });
  catcher = replyCatcher();
  await quiet(() => page().onMessage(coachMessage(catcher.source, labWork())));
  assert.deepEqual(catcher.replies.map((r) => r.data.saved), [false]);
  assert.doesNotMatch(statusLine(page().view(user, HD), GUIDED), /submitted|waiting for instructor review/);
  assert.notEqual(LabRuntime.load(STATE_ID, user, {}).consoleCompleted, true, 'nothing is marked done after a failed save');
}

// The coach's own end: Lab 10.10's coach sends the two records the page needs.
function testCoachSendsWhatThePageNeeds() {
  const coaches = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-coaches.js'), 'utf8');
  assert.match(coaches, /'hd-m08': \['HD-2255', 'HD-2110'\]/);
  assert.match(coaches, /itsPortalUrl\('#\/program\/it-support\/module\/10', 'hd-m08'\)/, 'Finish returns to Module 10’s page');
}

/* --------------------------------------------------------- Lab 10.11 save */

const practiceMessage = (source, { student = studentOf(signedIn), tickets = TICKETS, origin = SIM, nonce = 'p-1', id = 'its-08' } = {}) => ({
  data: { type: 'mnt-practice-complete', id, nonce, student, tickets }, origin, source,
});

async function testPracticeSave() {
  const simData = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-data.js'), 'utf8');
  const complete = /'its-08': \{ title:'Module 10 practice tickets',[^}]*?complete:\[([^\]]*)\][\s\S]*?parts2:\{[^}]*?complete:\[([^\]]*)\]/.exec(simData);
  assert.ok(complete, 'the its-08 practice set');
  assert.deepEqual(`${complete[1]},${complete[2]}`.match(/HD-\d+/g), TICKETS);
  assert.deepEqual(copy(run('ITS08_PRACTICE_TICKETS')), TICKETS);

  let user = hdUser();
  fresh(user);
  page().view(user, HD);
  const { replies, source } = replyCatcher();
  await page().onMessage(practiceMessage(source));
  assert.equal(inserts().length, 1);
  const row = copy(inserts()[0].payload);
  assert.deepEqual([row.lab_key, row.state, row.score, row.track_code], [PRACTICE, 'complete', null, 'HDESK']);
  assert.deepEqual(row.result, { source: 'mnt-practice-complete', practiceSet: 'its-08', tickets: TICKETS, parts: TICKETS }, 'completion and ticket ids only');
  assert.deepEqual(replies, [{ data: { type: 'mnt-practice-received', id: 'its-08', nonce: 'p-1', saved: true }, origin: SIM }]);
  const html = page().view(user, HD);
  assert.equal(statusLine(html, PRACTICE), `Lab 10.11: Complete · ${DAY}`);
  assert.equal(homeRow(html, 'its08-lab-10-2').ticked, true);
  await page().onMessage(practiceMessage(source, { nonce: 'p-2' }));
  assert.equal(inserts().length, 1, 'again: answered as saved, nothing inserted');

  // The order the simulator lists them in doesn't matter.
  user = hdUser();
  fresh(user);
  await page().onMessage(practiceMessage(replyCatcher().source, { tickets: TICKETS.slice().reverse() }));
  assert.equal(inserts().length, 1);

  // Already in the database (another browser saved it): not saved twice.
  user = hdUser();
  fresh(user);
  ctx.supabaseResponder = (call) => (call.table === 'lab_attempts' && call.op === 'select' ? { data: [{ completed_at: '2026-11-26T15:00:00Z', reviewed_at: null, redo_requested: false, superseded_at: null }], error: null } : { data: null, error: null });
  const known = replyCatcher();
  await page().onMessage(practiceMessage(known.source));
  assert.equal(inserts().length, 0);
  assert.deepEqual(known.replies.map((r) => r.data.saved), [true]);

  // A student already recorded on the old set: a done= launch sends only the
  // new tickets, and is answered as saved with nothing inserted.
  user = hdUser({ [PRACTICE]: submitted() });
  fresh(user);
  const already = replyCatcher();
  await page().onMessage(practiceMessage(already.source, { tickets: TICKETS.slice(3) }));
  assert.equal(inserts().length, 0);
  assert.deepEqual(already.replies.map((r) => r.data.saved), [true]);

  // Refused: wrong tickets, another student, signed out.
  for (const [name, fields, reason, setup] of [
    ['five of the six', { tickets: TICKETS.slice(0, 5) }, 'incomplete'],
    ['the old three only, from an old tab', { tickets: OLD_TICKETS }, 'incomplete'],
    ['an extra ticket', { tickets: [...TICKETS, 'HD-2226'] }, 'incomplete'],
    ['one repeated', { tickets: [...TICKETS.slice(0, 5), 'HD-2223'] }, 'incomplete'],
    ['Lab 10.10’s two tickets', { tickets: ['HD-2255', 'HD-2110'] }, 'incomplete'],
    ['no tickets', { tickets: [] }, 'incomplete'],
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
  // Module 9's set and another origin are not this page's.
  user = hdUser();
  fresh(user);
  const other = replyCatcher();
  await page().onMessage(practiceMessage(other.source, { id: 'its-04', tickets: ['HD-2214', 'HD-2215', 'HD-2219', 'HD-2220', 'HD-2221'] }));
  await page().onMessage(practiceMessage(other.source, { origin: 'https://elsewhere.test' }));
  assert.equal(inserts().length, 0);
  assert.equal(other.replies.length, 0, 'another set or origin gets no reply from this page');

  // A second tab saving at this moment holds the lock: busy, nothing inserted.
  user = hdUser();
  fresh(user);
  ctx.localStorage.setItem(`mnt.practice-save.${user.userId}.${PRACTICE}`, String(Date.now()));
  const busy = replyCatcher();
  await page().onMessage(practiceMessage(busy.source));
  assert.equal(inserts().length, 0);
  assert.deepEqual(busy.replies.map((r) => [r.data.saved, r.data.reason]), [[false, 'busy']]);

  // The save fails: not saved, nothing shows complete, the lock is released.
  user = hdUser();
  fresh(user);
  ctx.supabaseResponder = (call) => (call.table === 'lab_attempts' && call.op === 'insert' ? { data: null, error: { message: 'network' } } : { data: null, error: null });
  const failed = replyCatcher();
  await quiet(() => page().onMessage(practiceMessage(failed.source)));
  assert.deepEqual(failed.replies.map((r) => [r.data.saved, r.data.reason]), [[false, 'save-failed']]);
  assert.doesNotMatch(statusLine(page().view(user, HD), PRACTICE), /Complete/);
  assert.ok(!ctx.localStorage.getItem(`mnt.practice-save.${user.userId}.${PRACTICE}`), 'the lock is released');
}

// A valid Prove It submit (the real type and a valid nonce) belongs to the
// Prove It handler. The Lab 10.10 and Lab 10.11 handlers ignore it.
async function testProveMessagesIgnored() {
  const user = hdUser();
  fresh(user);
  page().view(user, HD);
  const catcher = replyCatcher();
  const event = { data: { type: 'mnt-prove-submit', id: 'its-08', nonce: 'prove-nonce-0001', student: studentOf(user), work: {} }, origin: SIM, source: catcher.source };
  await run('its08ReceivePracticeCompletion')(event);
  await run('its08ReceiveCoachCompletion')(event);
  assert.equal(inserts().length, 0);
  assert.equal(catcher.replies.length, 0);
}

/* ------------------------------------------------------ instructor sheets */

function testInstructorSheets() {
  const sheet = run('AdminSubmissionSheet');
  assert.ok(sheet.has({ lab_key: PRACTICE }), 'Lab 10.11 has a sheet');
  const base = { track_code: 'HDESK', student_id: 'synthetic', score: null, pass_threshold: 70, completed_at: '2026-11-26T15:00:00Z' };
  const html = sheet.render({ ...base, id: 'm10p-1', lab_key: PRACTICE, result: { source: 'mnt-practice-complete', practiceSet: 'its-08', tickets: TICKETS } });
  assert.match(html, /Module 10 · Lab 10\.11 · Practice tickets \(not graded\)/);
  assert.match(html, /HD-2223, HD-2224, HD-2225, HD-2372, HD-2373, HD-2374/);
  assert.match(html, /No: Practice It, no score and no answers saved/);
  assert.equal(copy(run('adminGradingLabMeta')({ lab_key: PRACTICE, track_code: 'HDESK' })).kind, 'PRACTICE IT');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: PRACTICE, track_code: 'HDESK' }), false, 'Lab 10.11 is never in the review queue');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: GUIDED, track_code: 'HDESK' }), false, 'nor is Lab 10.10, now the Prove It gates the module');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: PROVE, track_code: 'HDESK' }), true, 'the Prove It is');
  const guided = sheet.render({ ...base, score: 82, id: 'm10g-1', lab_key: GUIDED, result: { source: 'mnt-coach-complete', work: { version: 1, tickets: [] } } });
  assert.match(guided, /Module 10 · Two remote sessions/);
  const parts = sheet.render({ ...base, id: 'm10g-2', lab_key: GUIDED, result: { source: 'mnt-coach-complete', work: { version: 1, tickets: [] }, parts: ['HD-2255', 'HD-2110', 'part-C'] } });
  assert.match(parts, /Parts finished[\s\S]*?<dd>HD-2255, HD-2110, part-C<\/dd>/, 'Part C has no ticket, so the parts list is its record');
}

// Old numbers, where they were: "Lab 10.6" and "Lab 10.7" were the two labs,
// and the checks were 10.4 and 10.5 (now two lessons, so only the check's
// own words count).
function testNoOldNumbersLeft() {
  const files = ['portal/it-support-module-08.js', 'portal/it-support-module-08-player.js', 'portal/it-support-module-08-cards.js',
    'portal/it-support-shared.js', 'portal/data.js', 'portal/admin-sheets/hdesk.js', 'ui/helpdesk.js', 'ui/helpdesk-data.js', 'ui/helpdesk-coaches.js'];
  for (const file of files) {
    const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.doesNotMatch(source, /Lab 10\.[1-9](?!\d)/, `${file}: an old lab number`);
    assert.doesNotMatch(source, /(?:Knowledge Check|A\+ Check)s? \(?10\.[1-6](?!\d)/i, `${file}: an old check number`);
  }
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin/ci-check.sh'), 'utf8'), /^node tests\/hdesk-m10-page\.test\.js$/m);
}

/* -------------------------------------------------------------------- run */

(async () => {
  const tests = [testCatalogue, testPageContent, testClockCauseStaysOutOfTheChecks, testDiagramsFit, testHome, testLabCards, testProveScreen, testKnowledgeCheckData, testKnowledgeChecks, testOlderPassStillCounts, testCheckSaveThatFails, testLab1CompleteRule, testGuidedLabSave, testCoachSendsWhatThePageNeeds, testPracticeSave, testProveMessagesIgnored, testInstructorSheets, testNoOldNumbersLeft, testCiRunsThisFile];
  for (const test of tests) await test();
  console.log(`hdesk-m10-page: ${tests.length} tests passed`);
})().catch((error) => { console.error(error); process.exit(1); });
