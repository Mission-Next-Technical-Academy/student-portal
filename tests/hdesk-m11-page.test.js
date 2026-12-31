// Help Desk Module 11 (key its-09) course page, portal/it-support-module-09.js
// and portal/it-support-module-09.css, on the shared Help Desk Learn It engine
// (it-support-learn-engine.js), as Modules 2 and 5:
//
//   - The catalogue: two filed lessons, Lab 11.15 (12 minutes), Lab 11.16 (8
//     minutes, Practice It) and the Prove It (10 minutes), 120 minutes in all;
//     ITHD-101.8 keeps all 30 lab minutes. The Prove It gates the module since
//     2026-11-29, and Labs 11.15 and 11.16 are Practice It.
//   - Module Home: shown as Module 11 in week 6; ten lessons (11.1 to 11.10)
//     from two filed lesson keys, the two Knowledge Checks (11.11 and 11.12),
//     the two A+ Checks (11.13 and 11.14) and the three labs (11.15 to 11.17);
//     counts from the step list; no minutes; each reading's done mark on its
//     own row; the flashcard deck (24 sets, 162 cards).
//   - The lessons keep their text, with the wording changes that say where a
//     table or diagram is and the customer note.
//   - The diagrams fit their boxes at the engine's text sizes.
//   - The four checks, each its own screen: no feedback until Submit; 70% or
//     more saves "complete" once confirmed; a lower retake, or a pass saved
//     before the move to the engine, keeps the pass; a failed save keeps the
//     results.
//   - The Prove It instructions screen (11.17) opens the simulator shift
//     (?prove=its-09), in its not started, submitted and returned states.
//   - Lab 11.15: the coach's Finish saves an attempt only when SEC-2135 and
//     SEC-2226 are handed over with a note and HD-2232 is Resolved.
//   - Lab 11.16: the practice set's message saves one completion record, and
//     only for the seven tickets the simulator's set reports, with the
//     after-action answers.
//   - The instructor sheets: the lab labels and the Lab 11.16 sheet.
//   - No old Module 11 step or lab number is left.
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
// The check tests here read questions and choices in their written order: a
// random source of 0.999999 keeps every shuffle in that order. The shuffle
// itself is tested in hdesk-learn-engine.test.js (testShuffles).
run('HdeskLearn.random = () => 0.999999');
// Module 11's page memory and player live in the shared Help Desk engine.
run("var M11 = HdeskLearn.get('its-09')");
ctx.render = () => {};
let signedIn = null;
ctx.currentUser = async () => signedIn;

const SIM = new URL(run('SIM_ORIGIN')).origin;
const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const page = () => run(`MODULE_LABS['it-support/11']`);
const studentOf = (user) => LabRuntime.anonymousStudentId(user);
const copy = (value) => JSON.parse(JSON.stringify(value));
const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const STATE_ID = 'its09-page-v1';
const GUIDED = 'lab-its-09-security-incidents';
const PRACTICE = 'lab-its-09-practice-tickets';
const PROVE = 'lab-its-09-prove-it';
const TICKETS = ['SEC-2227', 'SEC-2228', 'SEC-2231', 'HD-2239', 'SEC-2336', 'SEC-2337', 'SEC-2338'];
const AFTER_ACTION = { ticket: 'HD-2239', answers: { well: 'Linked four reports in six minutes.', slowed: 'Nine minutes on one Outlook at 09:12.', differently: 'Search similar tickets first.', change: 'A second person checks DNS lists.' } };
const APLUS_CHECKS = ['measures', 'threats'];
const LAB1_TICKETS = ['SEC-2135', 'SEC-2226', 'HD-2232'];
const DAY = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const PAGE_FILE = path.join(ROOT, 'portal/it-support-module-09.js');
const CSS_FILE = path.join(ROOT, 'portal/it-support-module-09.css');
// What a student must never see on this page. The Prove It case's ids and names
// are built from parts here so this file doesn't spell them out.
const PROVE_CASE_TERMS = [['SEC', '2132'].join('-'), ['SEC', '402'].join('-'), ['nwil', 'liams'].join(''), ['NS', 'LT', '0081'].join('-'), ['Noah', 'Williams'].join(' ')];
const PROVE_CASE = new RegExp(`(?:${PROVE_CASE_TERMS.join('|')})(?![0-9])`, 'i');
const A_PLUS = new RegExp(['A\\+', 'Core [12]', 'Comp' + 'TIA'].join('|'), 'i');
const BANNED = new RegExp(`${PROVE_CASE.source}|${A_PLUS.source}|Cybersecurity|lab VM|virtual machine`, 'i');
// The page and its checks carry A+ wording since 2026-12-30; the catalogue doesn't.
const PAGE_BANNED = new RegExp(`${PROVE_CASE.source}|Cybersecurity|lab VM|virtual machine`, 'i');
// The MFA-fatigue and inbox-rule causes: taught in Lesson 11.3 (and Tables 1, 3
// and 5), never named in a lab or practice card.
const MFA_CAUSE = /MFA fatigue|push bomb|approved|inbox rule|new rule|MFA prompt|approve sign-in/i;
// The build plan's task ids never appear.
const PLAN_ID = /\b(?:[A-KM-Z]\d{2}|TD-\d{3})\b/;
// The labs were 11.1 and 11.2, then 11.8 and 11.9; the Prove It was step 11.10.
const OLD_LAB_NUMBERS = /Labs? 11\.(1|2|8|9|10)\b/;
const OLD_STEP_NAMES = /11\.6 · Knowledge Check|11\.7 · Knowledge Check|11\.8 · Guided|11\.9 · Practice|11\.10 · Assessment/;
const READINGS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

function hdUser(attempts = {}, name = 'm11page') {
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
  run('M11.loadedFor = null; M11.screen = null; M11.player = null; M11.ui = {}');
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
const submitted = (at = '2026-12-17T15:00:00Z') => ({ completedAt: at, reviewedAt: null, redoRequested: false, supersededAt: null });
// A screen as the student sees it: a check ('security', 'escalation') or 'prove'.
function onScreen(user, name) {
  page().view(user, HD);
  run(`M11.screen = '${name}'`);
  const html = page().view(user, HD);
  run('M11.screen = null');
  return html;
}
// Every lesson page, drawn in turn.
function allPages() {
  const html = READINGS.flatMap((reading) => run(`ITS09_PLAYER[${reading}]`).map((_, i) => {
    run(`M11.player = { reading: ${reading}, page: ${i} }`);
    return run('M11.playerHtml')(HD);
  })).join('');
  run('M11.player = null');
  return html;
}
// Answers every question (one choice each) and submits.
function sitCheck(id, choices) {
  const act = run('M11.checkAction');
  act('start', id);
  choices.forEach((choice, i) => { run('M11.checkChoose')(choice, id); act(i < choices.length - 1 ? 'next' : 'submit', id); });
}
const resultCards = (html) => html.split('<li class="hdl-result ').slice(1).map((card) => card.slice(0, card.indexOf('</li>')));
const checks = () => copy(run('({ ...ITS09_CHECKS, measures: ITS09_APLUS_MEASURES, threats: ITS09_APLUS_THREATS })'));
const labTitle = (key) => run(`LABS.find((l) => l.key === '${key}').title`);

/* ------------------------------------------------------------ catalogue */

function testCatalogue() {
  const m = HD.modules['its-09'];
  assert.deepEqual([m.number, m.week, m.durationMinutes, m.lessons, m.labs], [11, 6, 120, 2, 3]);
  assert.equal(m.title, 'Security Fundamentals for IT Support', 'the filed title');
  assert.deepEqual(copy(m.curriculumItems.map((item) => [item.key, item.title, item.durationMinutes, item.parentAllocations.map((a) => [a.code, a.minutes])])), [
    ['its-09-lesson-01', 'Recognizing Phishing & Social Engineering', 45, [['ITHD-101.8', 45]]],
    ['its-09-lesson-02', 'Credential Handling, Least Privilege & MFA Awareness', 45, [['ITHD-101.8', 45]]],
  ], 'the filed lesson keys, titles, minutes and parents');
  const labs = copy(run('LABS').filter((l) => l.module === 'its-09'));
  // Lab 11.15 is Practice It since the Prove It moved the gate (2026-11-29).
  assert.deepEqual(labs.map((l) => [l.key, l.title, l.instructionalMinutes, l.phase || null, l.parentAllocations.map((a) => [a.code, a.minutes])]), [
    [GUIDED, 'Lab 11.15 · Guided Lab: report it, lock it, run the major incident', 12, 'practice', [['ITHD-101.8', 12]]],
    [PRACTICE, 'Lab 11.16 · Practice tickets (not graded)', 8, 'practice', [['ITHD-101.8', 8]]],
    [PROVE, 'Module 11 · Prove It: Independent Ticket', 10, null, [['ITHD-101.8', 10]]],
  ]);
  const parent = labs.reduce((sum, l) => sum + l.parentAllocations.reduce((s, a) => s + a.minutes, 0), 0);
  assert.equal(parent, 30, 'ITHD-101.8 keeps the old lab’s 30 minutes');
  const lessons = m.curriculumItems.reduce((sum, item) => sum + item.durationMinutes, 0);
  assert.equal(lessons + labs.reduce((sum, l) => sum + l.instructionalMinutes, 0), 120, 'lessons and labs total 120');
  const text = JSON.stringify({ labs, summary: m.summary, objectives: m.curriculumItems.map((i) => i.objective), skills: m.skills });
  assert.doesNotMatch(text, BANNED, 'no catalogue text names a banned word');
  assert.doesNotMatch(text, /Windows Server 20\d\d/i);
  // The lab descriptions never name the MFA-fatigue or inbox-rule cause.
  assert.doesNotMatch(JSON.stringify(labs), MFA_CAUSE, 'no lab description names the MFA or inbox-rule cause');
  // The curriculum checker expects the page's two lessons at 60 minutes each.
  assert.match(fs.readFileSync(path.join(ROOT, 'bin/its-curriculum-check.js'), 'utf8'), /'its-09': \[60, 60\]/);
}

/* ----------------------------------------------------------------- page */

function testPageContent() {
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  assert.match(html, /class="hdl-shell its09-shell"/);
  assert.match(html, /Module 11 · 2 Hours · Week 6/, 'the header shows Module 11, 120 minutes, week 6');
  assert.match(html, />Security Fundamentals for IT Support<\/h1>/);
  assert.doesNotMatch(html, /its01-lesson"|data-its-reading-action|munified-nav|its01-hero|its09-hero-status/, 'the old lesson cards, rail and hero are gone');
  assert.doesNotMatch(html, /id="its09-prove-it"|id="its09-check-|\?prove=/, 'Home has no Prove It or check section: they open as screens');
  const shown = words(html);
  assert.doesNotMatch(shown, PLAN_ID, 'no plan task id on the page');
  assert.doesNotMatch(shown, OLD_LAB_NUMBERS, 'no old lab number on Module Home');
  // The objective, word for word, in the header; no internal mapping notes (2026-12-20).
  const objective = run('ITS09_OBJECTIVE');
  assert.ok(shown.includes(objective.replace(/\s+/g, ' ')), 'the header shows the objective');
  assert.match(objective, /do a warm handoff to the Security team/);
  assert.doesNotMatch(objective, /Competencies:|hand off warmly/);
  // One lab count only: from the step list.
  assert.doesNotMatch(html, /Your progress:|Guided labs|Lab progress|<dt>Practice Labs<\/dt>/);

  // Every page together is the reading text a student can see
  // (hdesk-m11-player.test.js checks the block coverage).
  const all = allPages();
  READINGS.forEach((n) => assert.equal((all.match(new RegExp(`>Learn It · Lesson 11\\.${n}<`, 'g')) || []).length, run(`ITS09_PLAYER[${n}]`).length, `Lesson 11.${n} on each of its pages`));
  assert.doesNotMatch(words(all), /Reading \d|lab VM/i, 'students see Lesson 11.N, never Reading N');
  assert.doesNotMatch(words(all), OLD_LAB_NUMBERS, 'no old lab number in the lessons');
  assert.equal((all.match(/<figure /g) || []).length, 5, 'five diagrams');
  ['Why attackers call the help desk', 'Read a message before you trust it', 'Signs an account is in someone else’s hands', 'The first five minutes', 'Running the Tier 1 side of a major incident'].forEach((title, i) => {
    assert.equal(all.split(`role="img" aria-label="Diagram ${i + 1} · ${esc(title)}"`).length - 1, 2, `${title}: a wide and a narrow drawing`);
    assert.ok(all.includes(`<p class="its01-dg-heading">Diagram ${i + 1} · ${esc(title)}</p>`), `${title} is captioned Diagram ${i + 1}`);
  });
  // The text that stays as text on its page shows as written.
  [
    'nobody pays or changes bank details because an email said so.',
    '“When in doubt, escalate” is Northstar’s rule.',
    'even if the update is “still working on it”.',
  ].forEach((text) => assert.ok(words(all).includes(text), `the lessons show: ${text}`));
  // Typed lines render as code, with no stray markers.
  assert.match(all, /<code class="hdl-code">whoami \/groups<\/code>/);
  assert.match(all, /<code class="hdl-code">Get-MpComputerStatus<\/code>/);
  assert.doesNotMatch(words(all), /`/, 'no stray backticks');
  assert.doesNotMatch(words(all), /(?<!\*)\*\*(?!\*)/, 'no stray bold markers');
  // The file the curriculum check reads: two lessons with the filed titles,
  // each its filed 45 minutes plus its share of the labs (60).
  const source = fs.readFileSync(PAGE_FILE, 'utf8');
  const pairs = [...source.matchAll(/title:\s*'((?:[^'\\]|\\.)*)',\s*minutes:\s*(\d+)/g)].map((m) => [m[1].replace(/\\'/g, "'"), Number(m[2])]);
  assert.deepEqual(pairs, [
    ['Recognizing Phishing & Social Engineering', 60],
    ['Credential Handling, Least Privilege & MFA Awareness', 60],
  ]);
  // No banned word or plan id in the page file, comments included.
  assert.doesNotMatch(source, PAGE_BANNED, 'no banned word in the page file');
  assert.doesNotMatch(source, PLAN_ID, 'no plan task id in the page file');
  assert.doesNotMatch(source, /Windows Server 20\d\d|itsRegisterCoachModule|its06|its08/i);
  assert.doesNotMatch(source, OLD_LAB_NUMBERS, 'no old lab number in the page file');
  // The stylesheet: every rule is scoped to this page's own classes.
  const css = fs.readFileSync(CSS_FILE, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const selectors = [...css.matchAll(/(?:^|\})\s*([^{}@]+)\{/g)].map((m) => m[1].trim()).filter(Boolean);
  assert.ok(selectors.length >= 4, 'the stylesheet has rules');
  selectors.forEach((selector) => assert.match(selector, /its09/, `"${selector}" is scoped to Module 11`));
  assert.doesNotMatch(css, PLAN_ID);
}

// The only changes to the readings' text: where a table or diagram is, the
// customer note, and the added sentence.
function testReadingWordingChanges() {
  const text = JSON.stringify(run('ITS09_LESSONS'));
  [
    'Table 8 on page 3 of this lesson', 'Table 1 on page 2 of this lesson', 'Table 2 on page 4 of this lesson, diagram 2',
    'Table 1, on page 2 of this lesson, lists the forms you’ll meet.', 'Table 2 on page 4 of this lesson, Diagram 2 on page 1 of this lesson',
    'Table 3 on page 3 of this lesson', 'Table 7 on page 5 of this lesson', 'Diagram 3 on page 1 of this lesson',
    'Table 4 on page 3 of this lesson', 'Table 5 on page 6 of this lesson',
    'Diagram 4 on page 1 of this lesson). The steps are on the next page.', 'Table 6 on page 3 of this lesson, diagram 5', 'Table 6 on page 3 of this lesson)',
    'Post a **customer note** (Additional comments in ServiceNow) **on the parent**. It reaches every child.',
    'A customer note on the parent (it reaches every child)',
    'Tier 1 reads it in the mail inspector, then scopes it: finds who else got the same message.',
    'every 30 minutes',
  ].forEach((needle) => assert.ok(text.includes(needle), `the lessons say: ${needle}`));
  ['(Table 8)', '(Table 1)', '(Table 2, diagram 2)', '(Table 2, Diagram 2)', '(Diagram 3)', 'additional comment on the parent'].forEach((old) => {
    assert.ok(!text.replace(/Security is physical too \(Table 8\):/, '').includes(old), `the old wording is gone: ${old}`);
  });
  // Each reading's heading carries its own What You'll Learn and Coming up, with the new lab numbers.
  // The A+ lessons (6 to 10) have no Coming up line, and sit after the lessons
  // of their filed lesson key.
  const lessons = copy(run('ITS09_LESSONS'));
  const heads = lessons.flatMap((lesson) => lesson.blocks.filter((b) => b.h));
  const numberOf = (head) => Number(/^Reading (\d+)/.exec(head.h)[1]);
  assert.deepEqual(heads.map(numberOf), [1, 2, 6, 8, 3, 4, 5, 7, 9, 10]);
  heads.forEach((head) => {
    assert.ok(head.learn.length, `${head.h}: What You’ll Learn`);
    if (numberOf(head) <= 5) { assert.equal(head.learn.length, 4); assert.match(head.comingUp, /Lab 11\.1[56]/); } else assert.equal(head.comingUp, undefined);
  });
}

// The MFA-fatigue and inbox-rule causes are taught in Lesson 11.3 (its prose,
// Table 3) and Lesson 11.4 (Table 5), and in no lab or practice card, check
// question or interactive part (the Prove It's cause).
function testMfaAndInboxRuleCauseStaysInTheReadings() {
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  const lessons = copy(run('ITS09_LESSONS'));
  const reading = (n) => { const flat = lessons.flatMap((l) => l.blocks); const start = flat.findIndex((b) => b.h && b.h.startsWith(`Reading ${n}`)); const next = flat.findIndex((b, i) => i > start && b.h); return JSON.stringify(flat.slice(start, next < 0 ? undefined : next)); };
  assert.match(reading(3), /MFA fatigue/);
  assert.match(reading(3), /already approved/);
  assert.match(reading(3), /A new inbox rule they didn’t make/);
  assert.match(reading(4), /Approved an MFA prompt they didn’t start/, 'Table 5 has the approved-prompt row');
  assert.doesNotMatch(reading(1), /MFA fatigue|inbox rule/, 'Lesson 11.1 does not teach it');
  // No lab card, catalogue lab or Prove It screen names it.
  assert.doesNotMatch(words(section(html, 'its09-lab-11-1')), MFA_CAUSE);
  assert.doesNotMatch(words(section(html, 'its09-lab-11-2')), MFA_CAUSE);
  // The engine's capstone line says "approved" about grading, not the case: only that sentence is left out.
  const capstoneLine = 'Module 12, the capstone, opens once every task in Modules 1 to 11 is complete and your instructor has approved your Prove Its.';
  // Both labs submitted, so the Prove It screen opens (2026-12-26 lock).
  const proveWords = words(onScreen(hdUser({ [GUIDED]: submitted(), [PRACTICE]: submitted() }), 'prove'));
  assert.ok(proveWords.includes(capstoneLine), 'the Prove It screen shows the capstone line');
  assert.doesNotMatch(proveWords.replace(capstoneLine, ''), MFA_CAUSE);
  assert.doesNotMatch(JSON.stringify(copy(run('LABS').filter((l) => l.module === 'its-09'))), MFA_CAUSE);
  // No Knowledge Check question or page check is about it.
  const all = checks();
  const said = JSON.stringify(Object.values(all).flatMap((check) => check.questions));
  assert.doesNotMatch(said, /approve sign-in|already approved|approved one|approved by mistake|push bomb|MFA fatigue|inbox rule|new rule|unfamiliar sign-in|laptop was off|approval prompt/i);
  assert.doesNotMatch(`${all.security.intro} ${all.escalation.intro}`, /MFA fatigue|push bomb|inbox rule|approved|prompts you didn’t start|mailbox/i, 'the check intros do not name it');
}

// No diagram line is wider than the box it sits in (0.56 em a character, the
// estimate the drawing code wraps with) at the engine's sizes for that layout.
function testDiagramsFit() {
  const DG = copy(run('HdeskLearn.DG'));
  const missing = {};
  for (const key of ['desk', 'email', 'account', 'first', 'major']) {
    missing[key] = new Set();
    for (const layout of ['wide', 'narrow']) {
      const svg = run(`ITS09_DIAGRAM_DRAW.${key}('${layout}')`);
      const [, w, h] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
      if (layout === 'wide') assert.ok(Number(w) <= 780, `${key} wide: ${w} units wide`);
      else assert.equal(Number(w), 320, `${key} narrow: 320 units wide`);
      const boxes = [...svg.matchAll(/<rect class="its01-dg-box[^"]*" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)].map((m) => m.slice(1).map(Number));
      for (const m of svg.matchAll(/<text class="([^"]+)" x="([\d.]+)" y="([\d.]+)"([^>]*)>([^<]*)</g)) {
        const label = m[5].replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').trim();
        label.split(/\s+/).forEach((word) => { if (!run(`its09DiagramWords('${key}')`).includes(word.replace(/[.,:;]$/, ''))) missing[key].add(word); });
        if (m[4].includes('middle') || m[1].includes('badgetext')) continue;
        const size = m[1] === 'its01-dg-title' ? DG[layout].title : DG[layout].text;
        const [x, y] = [Number(m[2]), Number(m[3])];
        const right = x + m[5].replace(/&[a-z#0-9]+;/g, 'x').length * size * 0.56;
        assert.ok(right <= Number(w) + 1, `${key} ${layout}: "${m[5]}" fits across`);
        assert.ok(y <= Number(h), `${key} ${layout}: "${m[5]}" fits down`);
        const box = boxes.find(([bx, by, bw, bh]) => x >= bx && x <= bx + bw && y > by && y <= by + bh);
        if (box) assert.ok(right <= box[0] + box[2] + 1, `${key} ${layout}: "${m[5]}" fits its box`);
      }
    }
  }
  assert.deepEqual(Object.fromEntries(Object.entries(missing).map(([k, v]) => [k, [...v].sort()])), { desk: [], email: [], account: [], first: [], major: [] }, 'words drawn but missing from the description');
  // The labels the readings name are drawn.
  const drawn = (key) => ['wide', 'narrow'].map((layout) => run(`ITS09_DIAGRAM_DRAW.${key}('${layout}')`).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' '));
  drawn('desk').forEach((text) => ['An attacker', 'a password reset', 'access to a folder', 'an MFA change', 'The Service Desk', 'The company’s data', 'Verify (KB-0024)'].forEach((label) => assert.ok(text.includes(label), `diagram 1 shows ${label}`)));
  drawn('email').forEach((text) => ['From', 'Reply-To', 'Authentication-Results', 'Link', 'Wording', 'Report phishing · keep it · tell the SOC'].forEach((label) => assert.ok(text.includes(label), `diagram 2 shows ${label}`)));
  drawn('account').forEach((text) => ['A prompt you didn’t start', 'A sign-in from somewhere unfamiliar', 'A new rule that moves or deletes mail', 'warm handoff to the SOC'].forEach((label) => assert.ok(text.includes(label), `diagram 3 shows ${label}`)));
  drawn('first').forEach((text) => ['Stop', 'Keep the evidence', 'KB-0050', 'Warm handoff with the eight fields', 'Tell the user what happens next', 'Never power off'].forEach((label) => assert.ok(text.includes(label), `diagram 4 shows ${label}`)));
  drawn('major').forEach((text) => ['Parent ticket', 'Child 1', 'Child 5', 'Propose major incident', 'Owning team', 'Update every 30 minutes', 'problem record'].forEach((label) => assert.ok(text.includes(label), `diagram 5 shows ${label}`)));
  ['wide', 'narrow'].forEach((layout) => assert.match(run(`ITS09_DIAGRAM_DRAW.first('${layout}')`), /class="its01-dg-box its09-dg-gone"/, `diagram 4 ${layout}: the red stop strip`));
}

function testLabCards() {
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  const guided = section(html, 'its09-lab-11-1');
  assert.match(guided, /Lab 11\.15 · Guided Lab: report it, lock it, run the major incident/);
  assert.match(guided, /data-its09-console-launch href="[^"]*\?coach=hd-m09&amp;restart=1&amp;student=/, 'Lab 11.15 launches the hd-m09 coach');
  assert.match(guided, /Start Lab 11\.15 walkthrough/);
  assert.match(guided, /Part A is INC0010538[\s\S]*Part B is INC0010539[\s\S]*Part C is INC0010546/);
  assert.match(guided, /A coach guides you through each step\./, 'no step count');
  assert.match(guided, /Show me the command/);
  assert.ok(words(guided).includes('Practice: not graded. Feedback only, no score.'));
  assert.doesNotMatch(guided, /`|data-its09-lab-minutes/, 'the lab text renders its code, no backticks, and no minutes');
  const practice = section(html, 'its09-lab-11-2');
  assert.match(practice, /Lab 11\.16 · Practice tickets \(not graded\)/);
  assert.match(practice, /\?practice=its-09&amp;student=[^"#]*&amp;parts=2#\/helpdesk\/tickets"/, 'Lab 11.16 opens practice set its-09, with the second set');
  assert.match(practice, /Practice: not graded/);
  assert.match(practice, /records that you completed Lab 11\.16 and keeps your after-action answers, which your instructor can read\./);
  assert.match(practice, /11-A, [\s\S]*11-B, [\s\S]*11-C, [\s\S]*11-D, [\s\S]*11-F, [\s\S]*11-G, [\s\S]*11-H, /);
  assert.doesNotMatch(practice, /11-E|VPN|answers aren’t sent/, '11-E was removed on 2026-12-28');
  assert.match(practice, /“Check my work” feedback and no score/);
  assert.equal(statusLine(html, PRACTICE), 'Finish all seven tickets and the after-action review: work each ticket to its handoff and give it your work note.');
  assert.deepEqual([GUIDED, PRACTICE, PROVE].map(labTitle), [
    'Lab 11.15 · Guided Lab: report it, lock it, run the major incident', 'Lab 11.16 · Practice tickets (not graded)', 'Module 11 · Prove It: Independent Ticket',
  ]);
  ['its09-check-security', 'its09-check-escalation', 'its09-check-measures', 'its09-check-threats', 'its09-lab-11-1', 'its09-lab-11-2', 'its09-prove-it'].forEach((target) => assert.ok(homeRow(html, target), `${target} is always a link`));
  // Lab 11.15 is Practice It: a saved attempt reads Complete at once, with no instructor review.
  const saved = hdUser({ [GUIDED]: submitted() });
  fresh(saved);
  const savedHtml = page().view(saved, HD);
  assert.match(statusLine(savedHtml, GUIDED), /^Lab 11\.15: Complete · .+$/);
  assert.equal(homeRow(savedHtml, 'its09-lab-11-1').ticked, true);
  assert.doesNotMatch(savedHtml, /waiting for instructor review/);
}

/* ----------------------------------------------------------------- home */

function testHome() {
  const user = hdUser();
  fresh(user);
  let html = page().view(user, HD);
  // The counts come from the step list, not typed numbers.
  const steps = copy(run('ITS09_STEPS'));
  assert.equal(steps.filter((s) => s.reading !== undefined).length, 10, 'ten lessons');
  assert.deepEqual(steps.map((s) => s.num), Array.from({ length: 17 }, (_, i) => `11.${i + 1}`));
  const count = (name) => steps.filter((s) => s.section === name).length;
  assert.deepEqual([count('learn'), count('practice'), count('prove')], [14, 2, 1]);
  assert.match(html, new RegExp(`0/${count('learn')} Done[\\s\\S]*0/${count('practice')} Done[\\s\\S]*0/${count('prove')} Passed`), 'the header boxes count Learn It, Practice It and Prove It');
  assert.match(html, /0 of 17 steps done/);
  assert.doesNotMatch(words(html), OLD_STEP_NAMES);
  assert.doesNotMatch(html, /about \d+ minutes|hours? left|minutes left/, 'no row shows minutes');
  assert.ok(steps.every((s) => s.about === undefined));
  assert.equal(homeRow(html, 'its09-reading-1').look, 'next');
  ['its09-reading-2', 'its09-reading-5', 'its09-reading-10', 'its09-check-security', 'its09-check-escalation', 'its09-check-measures', 'its09-check-threats'].forEach((target) => assert.equal(homeRow(html, target).look, 'todo'));
  assert.match(homeRow(html, 'its09-reading-3').text, /11\.3 · Credentials, Least Privilege, MFA, and When an Account Isn’t Theirs Anymore/);
  assert.match(homeRow(html, 'its09-reading-6').text, /11\.6 · /);
  assert.match(homeRow(html, 'its09-check-security').text, /11\.11 · Knowledge Check: Security/);
  assert.match(homeRow(html, 'its09-check-escalation').text, /11\.12 · Knowledge Check: Escalation/);
  assert.match(homeRow(html, 'its09-check-measures').text, /11\.13 · /);
  assert.match(homeRow(html, 'its09-check-threats').text, /11\.14 · /);
  assert.match(homeRow(html, 'its09-lab-11-1').text, /11\.15 · Guided Lab/);
  assert.match(homeRow(html, 'its09-lab-11-2').text, /11\.16 · Practice Tickets/);
  assert.match(homeRow(html, 'its09-prove-it').text, /11\.17 · Assessment Lab/);
  // The flashcard deck, on the shared viewer: 24 sets, 162 cards, every id once,
  // no set over ten cards.
  const deck = copy(run('ITS09_CARDS'));
  assert.deepEqual([deck.sets.length, deck.cards.length], [24, 162]);
  assert.equal(new Set(deck.cards.map((card) => card.id)).size, 162);
  deck.sets.forEach((set) => assert.ok(deck.cards.filter((card) => card.set === set.id).length <= 10, `${set.id}: ten cards at most`));
  deck.cards.forEach((card) => assert.ok(card.front && card.back, card.id));
  assert.doesNotMatch(JSON.stringify(deck), PAGE_BANNED);
  assert.doesNotMatch(JSON.stringify(deck), OLD_LAB_NUMBERS);
  assert.match(words(html), /Flashcards/);

  // Each reading's done mark counts on its own: five saved dates, five Done rows after a reload.
  const state = run('itsReadingsState')(user, 'its-09');
  const readings = Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`its-09-reading-${n}`, `2026-12-17T12:0${n}:00Z`]));
  run('LabRuntime').saveCaseState('its-09-readings-v1', 'its-09', user, { ...state, readings: { 'its-09-reading-1': readings['its-09-reading-1'], 'its-09-reading-3': readings['its-09-reading-3'] } });
  html = page().view(user, HD);
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => homeRow(html, `its09-reading-${n}`).look), ['done', 'next', 'done', 'todo', 'todo']);
  run('LabRuntime').saveCaseState('its-09-readings-v1', 'its-09', user, { ...state, readings });
  html = page().view(user, HD);
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => homeRow(html, `its09-reading-${n}`).look), ['done', 'done', 'done', 'done', 'done']);
  assert.match(html, /5\/14 Done/);

  // Prove It: waiting is not passed; returned shows Returned; only an approval passes.
  const proveRow = (attempt) => {
    const u = hdUser({ [PROVE]: attempt });
    fresh(u);
    const view = page().view(u, HD);
    return { view, row: homeRow(view, 'its09-prove-it') };
  };
  assert.match(proveRow(submitted()).row.text, /In Review/);
  assert.match(proveRow(submitted()).view, /0\/1 Passed/);
  assert.match(proveRow({ ...submitted(), reviewedAt: '2026-12-18T15:00:00Z', redoRequested: true }).row.text, /Returned/);
  assert.match(proveRow({ ...submitted(), reviewedAt: '2026-12-18T15:00:00Z' }).view, /1\/1 Passed/);
}

/* ------------------------------------------------- 11.17 Prove It screen */

function testProveScreen() {
  // Both Practice It labs submitted: the Prove It opens (2026-12-26 lock).
  const user = hdUser({ [GUIDED]: submitted(), [PRACTICE]: submitted() });
  fresh(user);
  const html = onScreen(user, 'prove');
  const card = section(html, 'its09-prove-it');
  assert.match(html, /<li><a href="#\/program\/it-support\/module\/11">Module 11<\/a><\/li>\s*<li><span aria-current="page">11\.17<\/span>/, 'breadcrumb … › Module 11 › 11.17');
  assert.match(card, /Prove It · Graded by Your Instructor/);
  assert.match(card, />Module 11 · Prove It: Independent Ticket<\/h1>/);
  assert.ok(card.includes(esc(run('ITS09_PROVE_SUMMARY'))), 'the old Prove It card text, word for word');
  assert.match(card, /<li>No coach<\/li>/);
  ['Before You Start', 'Work alone. Don’t put any course content into an AI tool.',
    'There are no hints and no right/wrong feedback while you work.', 'Your instructor reviews your work and sets your grade.',
    'Module 12, the capstone, opens once every task in Modules 1 to 11 is complete and your instructor has approved your Prove Its.', 'If your result is under 70%, your instructor will ask you to review and redo it.'].forEach((text) => assert.ok(card.includes(esc(text)), `the card shows ${text}`));
  // Module 12 is the next module by number, and only the Prove It gates Module 11.
  assert.equal(HD.modules['its-12'].number, 12);
  assert.deepEqual(copy(run('moduleRequiredLabKeys')(HD, 'its-09', hdUser())), [PROVE]);
  // With both labs submitted, the opened screen carries no lock line.
  assert.doesNotMatch(card, /locked|Locked/);
  // Start opens the simulator exactly as before; Not Yet goes back to Module Home.
  assert.match(card, /<a class="hdl-continue" data-hdl-prove-launch href="[^"]*\?prove=its-09&amp;student=[^"]*" target="_blank" rel="opener">[\s\S]*?Start Prove It<\/a>/);
  assert.match(card, /<a class="hdl-back" href="#\/program\/it-support\/module\/11">Not Yet<\/a>/);
  assert.match(statusLine(card, PROVE), /Press Submit in the simulator when you finish the ticket\./, 'one ticket, not a queue');
  // Drawing the screen starts nothing.
  assert.equal(inserts().length, 0);

  // The old "work the guided lab first" line is gone (2026-12-26).
  assert.doesNotMatch(card, /the guided lab, first/);
  // Submitted: nothing left to open, no instructions, the status line.
  const proved = hdUser({ [PROVE]: submitted() });
  fresh(proved);
  const sent = section(onScreen(proved, 'prove'), 'its09-prove-it');
  assert.doesNotMatch(sent, /\?prove=|Before You Start|Not Yet/, 'a submitted Prove It opens nothing');
  assert.match(statusLine(sent, PROVE), /waiting for instructor review/);
  // Returned: Reopen, and the redo notice.
  const back = hdUser({ [PROVE]: { ...submitted(), reviewedAt: '2026-12-18T15:00:00Z', redoRequested: true } });
  fresh(back);
  const returned = section(onScreen(back, 'prove'), 'its09-prove-it');
  assert.match(returned, /\?prove=its-09[\s\S]*Reopen the Prove It/);
  assert.match(returned, /Returned for revision/);
}

/* ------------------------------------------------- 11.11 to 11.14 checks */

function testKnowledgeCheckData() {
  const all = checks();
  assert.deepEqual(Object.keys(all), ['security', 'escalation', ...APLUS_CHECKS]);
  assert.deepEqual(APLUS_CHECKS.map((id) => [all[id].title, all[id].questions.length]), [['A+ Check: Security Measures', 12], ['A+ Check: Threats, Evidence and Disposal', 12]]);
  assert.equal(all.security.title, 'Knowledge Check: Security');
  assert.equal(all.escalation.title, 'Knowledge Check: Escalation');
  assert.equal(all.security.questions.length, 8, 'Security: eight questions');
  assert.equal(all.escalation.questions.length, 5, 'Escalation: five questions');
  assert.equal(run('ITS09_CHECK_PASS_TENTHS'), 7, 'the pass mark stays 70%');
  assert.deepEqual(all.security.questions.map((q) => q.answer), [0, 1, 1, 2, 1, 1, 2, 2]);
  assert.deepEqual(all.escalation.questions.map((q) => q.answer), [2, 1, 1, 1, 1]);
  assert.deepEqual(all.security.questions.map((q) => q.choices[q.answer]), [
    'Leave it unscanned, check on a number you look up, and report it',
    'Report phishing, keep the message, and hand it to the SOC',
    'Tailgating',
    'Finance holds the payment and confirms by phone on the number already on file, and you report it to the SOC',
    'That you’re in your everyday account, and that you open it only in the mail inspector',
    'Stop them, explain you’ll never need it, and use the reset or remote-support flow if one is needed',
    'Don’t plug it in anywhere; put it in an envelope with where and when it was found, and give it to the SOC',
    'Collected the pages right away so that nothing sat on the printer',
  ]);
  assert.deepEqual(copy(run('ITS09_CHECK_SAVED')), {
    security: ['securityCheckCompleted', 'securityCheckCompletedAt'], escalation: ['escalationCheckCompleted', 'escalationCheckCompletedAt'],
    measures: ['aplusMeasuresCheckCompleted', 'aplusMeasuresCheckCompletedAt', 'aplusMeasuresCheckPicks'],
    threats: ['aplusThreatsCheckCompleted', 'aplusThreatsCheckCompletedAt', 'aplusThreatsCheckPicks'],
  }, 'the saved fields stay');
  assert.match(all.security.questions[0].q, /^A letter taped by the office door has a square code/);
  assert.match(all.security.questions[7].q, /^Yusra sends a customer list to the shared printer/);
  assert.match(all.security.questions[0].why, /\(Table 1 in Lesson 11\.2\)\.$/);
  assert.match(all.security.questions[7].why, /\(Table 8 in Lesson 11\.1\)\.$/);
  assert.doesNotMatch(all.security.intro, /prompts you didn’t start|mailbox/, 'the intro no longer names the replaced topics');
  for (const [id, check] of Object.entries(all)) {
    check.questions.forEach((q, i) => {
      assert.equal(q.choices.length, 4, `${id} ${i + 1}: four choices`);
      assert.equal(q.ifWrong[q.answer], null, `${id} ${i + 1}: no If wrong line on the answer`);
      q.choices.forEach((_, c) => { if (c !== q.answer) assert.ok(q.ifWrong[c], `${id} ${i + 1} choice ${c}: an If wrong line`); });
      assert.ok(q.why, `${id} ${i + 1}: a Why line`);
      assert.doesNotMatch(q.why, /Reading \d/, `${id} ${i + 1}: Lesson, not Reading`);
      // A choice never depends on where it sits.
      q.choices.forEach((choice) => assert.doesNotMatch(choice, /^(all|both|none) of the above|^both [A-D]/i, `${id} ${i + 1}: "${choice}"`));
      q.ifWrong.forEach((line) => assert.ok(!line || !line.toLowerCase().includes(q.choices[q.answer].toLowerCase()), `${id} ${i + 1}: "${line}" names the answer`));
    });
    assert.doesNotMatch(JSON.stringify(check), APLUS_CHECKS.includes(id) ? PAGE_BANNED : BANNED, `${id}: no banned word`);
    assert.doesNotMatch(JSON.stringify(check), PLAN_ID, `${id}: no plan id`);
    assert.doesNotMatch(JSON.stringify(check), OLD_LAB_NUMBERS);
  }
  // The rewritten If wrong lines no longer hint at the answer.
  assert.equal(all.security.questions[1].ifWrong[2], 'Deleting it protects nobody else who got the same message.');
  assert.equal(all.security.questions[6].ifWrong[1], 'Lost property is for ordinary belongings. Nobody there is looking for a trap.');
  assert.equal(all.security.questions[6].ifWrong[3], 'Throwing it away tells nobody that someone may be targeting Northstar.');
  assert.equal(all.escalation.questions[0].ifWrong[1], 'A scan changes files on the PC and can destroy clues about what happened.');
  assert.equal(all.escalation.questions[0].ifWrong[3], 'Reinstalling wipes the clues about how this got in.');
  assert.equal(all.escalation.questions[2].ifWrong[0], 'With this approach, nobody sees the size of the outage in the first half hour.');
  assert.equal(all.escalation.questions[2].ifWrong[3], 'Restarts cost each person time and tell you nothing about why the network went away.');
  assert.equal(all.escalation.questions[3].ifWrong[2], 'Separate emails take a long time and leave no update on the ticket.');
  assert.match(all.escalation.questions[3].why, /The customer note on the parent reaches every child\./);
  assert.match(all.escalation.questions[2].why, /\(Table 6 in Lesson 11\.5\)\.$/);
}

async function testKnowledgeChecks() {
  const all = checks();
  const user = hdUser();
  fresh(user);
  const act = run('M11.checkAction');
  const screen = (id) => onScreen(user, id);
  const rightOf = (id) => all[id].questions.map((q) => q.answer);
  const wrongOf = (id, i) => (rightOf(id)[i] + 1) % 4;

  for (const [id, num, total, need] of [['security', '11.11', 8, 6], ['escalation', '11.12', 5, 4], ['measures', '11.13', 12, 9], ['threats', '11.14', 12, 9]]) {
    const right = rightOf(id);
    const wrong = (i) => wrongOf(id, i);
    const target = `its09-check-${id}`;
    // Intro: the title, the AI line and Start, nothing else.
    let html = screen(id);
    assert.match(html, new RegExp(`<span aria-current="page">${num.replace('.', '\\.')}</span>`));
    assert.match(html, new RegExp(`>${num.replace('.', '\\.')} · ${all[id].title.replace('+', '\\+')}</h1>`));
    assert.match(html, /Answer without the assistance of AI\. No AI tools for knowledge checks\./);
    assert.match(html, /data-hdl-quiz="start"[^>]*>Start</);
    assert.doesNotMatch(html, /Eight questions|Five questions|first answer|Question 1 of/i, 'the long intro is not shown');

    // A question: no feedback while answering.
    act('start', id);
    html = screen(id);
    assert.match(html, new RegExp(`Question 1 of ${total}`));
    run('M11.checkChoose')(wrong(0), id);
    assert.doesNotMatch(screen(id), /Correct|Incorrect|Not quite/);

    // One under the pass mark: results, no save, no right answer shown.
    const failing = right.map((r, i) => (i < total - need + 1 ? wrong(i) : r));
    sitCheck(id, failing);
    html = screen(id);
    assert.match(html, /You need 70%\. Review the lessons, then retake it\./);
    assert.doesNotMatch(html, /CONGRATULATIONS/);
    assert.match(html, /<a class="hdl-continue" href="#\/program\/it-support\/module\/11"[^>]*>Review Lessons<\/a>/);
    assert.match(html, /Retake the Check/);
    const cards = resultCards(html);
    assert.equal(cards.length, total, 'every result at once');
    assert.match(cards[0], /Incorrect/);
    assert.ok(cards[0].includes(esc(all[id].questions[0].ifWrong[wrong(0)])), 'the first result explains the wrong choice');
    assert.ok(!cards[0].includes(`<strong>${esc(all[id].questions[0].choices[right[0]])}</strong>`) && !cards[0].includes(esc(all[id].questions[0].why)), 'a wrong pick never shows the right answer');
    const [doneField, atField] = copy(run('ITS09_CHECK_SAVED'))[id];
    assert.notEqual(LabRuntime.load(STATE_ID, user, {})[doneField], true, 'a fail saves nothing');
    assert.equal(homeRow(page().view(user, HD), target).ticked, false);

    // Retake at the pass mark: CONGRATULATIONS, saved once confirmed, no answers, no score.
    act('retake', id);
    const passing = right.map((r, i) => (i < total - need ? wrong(i) : r));
    sitCheck(id, passing);
    html = screen(id);
    assert.match(html, /CONGRATULATIONS!/);
    assert.match(html, /Saving…/);
    assert.equal(homeRow(page().view(user, HD), target).ticked, false, 'not Done while it saves');
    await flushSaves();
    html = screen(id);
    assert.match(html, new RegExp(`Saved\\. ${num.replace('.', '\\.')} counts as done on Module 11 Home`));
    const saved = LabRuntime.load(STATE_ID, user, {});
    assert.equal(saved[doneField], true);
    assert.ok(saved[atField]);
    // The Knowledge Checks save no answers; the A+ Checks keep picks, so the results show again.
    assert.deepEqual(Object.keys(saved).filter((k) => /answer|pick/i.test(k) && !/^aplus/.test(k)), [], 'no answers saved');
    assert.deepEqual([saved.score, saved.bestScore], [0, 0], 'no score saved');
    assert.equal(inserts().length, 0, 'the check saves no attempt');
    assert.equal(homeRow(page().view(user, HD), target).ticked, true);
    if (id === 'security') assert.notEqual(saved.escalationCheckCompleted, true, 'the escalation check is still open');

    // A lower retake never undoes the saved pass.
    act('retake', id);
    sitCheck(id, right.map((_, i) => wrong(i)));
    await flushSaves();
    assert.match(screen(id), /Your earlier pass still counts on Module 11 Home/);
    assert.equal(LabRuntime.load(STATE_ID, user, {})[doneField], true);
  }
}

// A pass saved before this page moved to the engine (first picks, no picks
// saved) still counts, and a lower retake doesn't undo it.
async function testOlderPassStillCounts() {
  const user = hdUser({}, 'm11older');
  user.remoteCaseState = { 'its-09': { [STATE_ID]: { labId: STATE_ID, securityCheckCompleted: true, securityCheckCompletedAt: '2026-12-01T10:00:00.000Z', escalationCheckCompleted: false, escalationCheckCompletedAt: null, consoleStarted: false, consoleCompleted: false, savedAt: '2026-12-01T10:00:01.000Z' } } };
  fresh(user);
  assert.equal(homeRow(page().view(user, HD), 'its09-check-security').ticked, true);
  assert.equal(homeRow(page().view(user, HD), 'its09-check-escalation').ticked, false);
  assert.equal(run('M11.checks.security.at'), 'intro', 'no answers to show: the check opens on its intro');
  const right = copy(run('ITS09_CHECKS')).security.questions.map((q) => q.answer);
  sitCheck('security', right.map((answer) => (answer + 1) % 4));
  await flushSaves();
  assert.equal(LabRuntime.load(STATE_ID, user, {}).securityCheckCompleted, true, 'the older pass is kept');
  assert.equal(homeRow(page().view(user, HD), 'its09-check-security').ticked, true);
}

// A save the account refuses: the results stay, nothing says Done, Try Again saves it.
async function testCheckSaveThatFails() {
  const user = hdUser({}, 'm11save');
  fresh(user);
  page().view(user, HD);
  const right = copy(run('ITS09_CHECKS')).escalation.questions.map((q) => q.answer);
  const realPersist = ctx.persistModuleCaseState;
  ctx.persistModuleCaseState = async () => false;
  try {
    sitCheck('escalation', right);
    await quiet(flushSaves);
    const html = onScreen(user, 'escalation');
    assert.equal(LabRuntime.load(STATE_ID, user, {}).escalationCheckCompleted, false, 'a refused save takes the tick off');
    assert.match(html, /Your result didn’t save, so 11\.12 is not marked done yet/);
    assert.match(html, /data-hdl-quiz="retry"/);
    assert.match(html, />100%</, 'the results stay on screen');
    assert.equal(homeRow(page().view(user, HD), 'its09-check-escalation').ticked, false);
  } finally {
    ctx.persistModuleCaseState = realPersist;
  }
  run('M11.checkAction')('retry', 'escalation');
  await flushSaves();
  assert.equal(LabRuntime.load(STATE_ID, user, {}).escalationCheckCompleted, true);
  assert.match(onScreen(user, 'escalation'), /Saved\. 11\.12 counts as done/);
}

/* --------------------------------------------------------- Lab 11.15 save */

const note = { author: 'Tier 1', time: '09:40', text: 'Handed to Security Operations with the evidence.' };
const ticket = (id, status = 'Resolved', notes = []) => ({ id, status, notes, console: { matrix: { impact: '2', urgency: '1', priority: 'P2' } } });
const handed = (id, status = 'Escalated') => ticket(id, status, [note]);
const labWork = (tickets = [handed('SEC-2135'), handed('SEC-2226'), ticket('HD-2232')]) => ({ version: 1, tickets });
const coachMessage = (source, work, student = studentOf(signedIn), id = 'hd-m09') => ({ data: { type: 'mnt-coach-complete', id, nonce: 'c-1', student, work }, origin: SIM, source });

function testLab1CompleteRule() {
  const complete = run('its09Lab1Complete');
  assert.deepEqual(copy(run('ITS09_LAB1_TICKETS')), LAB1_TICKETS);
  assert.equal(complete(labWork()), true, 'A and B handed over with notes, the parent Resolved');
  assert.equal(complete(labWork([handed('SEC-2135', 'In Progress'), handed('SEC-2226', 'Open'), ticket('HD-2232')])), true, 'A and B only have to be not Resolved');
  assert.equal(complete(labWork([ticket('HD-2232'), handed('SEC-2226'), handed('SEC-2135')])), true, 'the order does not matter');
  assert.equal(complete(labWork([handed('SEC-2135'), ticket('SEC-2226', 'Escalated', [note, note]), ticket('HD-2232', 'Resolved', [note])])), true, 'more than one note, and a note on the parent');
  for (const [name, work] of [
    ['A resolved', labWork([ticket('SEC-2135', 'Resolved', [note]), handed('SEC-2226'), ticket('HD-2232')])],
    ['A without a note', labWork([ticket('SEC-2135', 'Escalated'), handed('SEC-2226'), ticket('HD-2232')])],
    ['B without a note', labWork([handed('SEC-2135'), ticket('SEC-2226', 'Escalated'), ticket('HD-2232')])],
    ['B resolved', labWork([handed('SEC-2135'), ticket('SEC-2226', 'Resolved', [note]), ticket('HD-2232')])],
    ['parent not resolved', labWork([handed('SEC-2135'), handed('SEC-2226'), ticket('HD-2232', 'In Progress')])],
    ['parent escalated', labWork([handed('SEC-2135'), handed('SEC-2226'), ticket('HD-2232', 'Escalated')])],
    ['parent missing', labWork([handed('SEC-2135'), handed('SEC-2226')])],
    ['A missing', labWork([handed('SEC-2226'), ticket('HD-2232')])],
    ['B missing', labWork([handed('SEC-2135'), ticket('HD-2232')])],
    ['another module’s tickets', labWork([ticket('HD-2212'), ticket('HD-2213'), ticket('SR-2222', 'Open')])],
    ['no tickets', labWork([])],
    ['no work', null],
    ['no tickets list', { version: 1 }],
  ]) assert.equal(complete(work), false, name);
}

async function testGuidedLabSave() {
  // Unfinished work: nothing saved and the simulator hears why.
  for (const work of [
    labWork([ticket('SEC-2135', 'Resolved', [note]), handed('SEC-2226'), ticket('HD-2232')]),
    labWork([ticket('SEC-2135', 'Escalated'), handed('SEC-2226'), ticket('HD-2232')]),
    labWork([handed('SEC-2135'), ticket('SEC-2226', 'Escalated'), ticket('HD-2232')]),
    labWork([handed('SEC-2135'), ticket('SEC-2226', 'Resolved', [note]), ticket('HD-2232')]),
    labWork([handed('SEC-2135'), handed('SEC-2226'), ticket('HD-2232', 'In Progress')]),
    labWork([handed('SEC-2135'), handed('SEC-2226')]),
    labWork([ticket('HD-2212'), ticket('HD-2213'), ticket('SR-2222', 'Open')]),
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

  // Another student's work, another origin, or another module's coach: nothing saved.
  let user = hdUser();
  fresh(user);
  let catcher = replyCatcher();
  await page().onMessage(coachMessage(catcher.source, labWork(), 'student-someoneelse'));
  assert.equal(inserts().length, 0);
  assert.deepEqual(catcher.replies.map((r) => r.data.reason), ['other-student']);
  await page().onMessage({ ...coachMessage(catcher.source, labWork()), origin: 'https://elsewhere.test' });
  await page().onMessage(coachMessage(catcher.source, labWork(), studentOf(signedIn), 'hd-m08'));
  assert.equal(inserts().length, 0, 'another origin or coach saves nothing');
  assert.equal(catcher.replies.length, 1, 'and gets no reply from this page');

  // Finished work: one Lab 11.15 attempt.
  user = hdUser();
  fresh(user);
  page().view(user, HD);
  catcher = replyCatcher();
  await page().onMessage(coachMessage(catcher.source, labWork()));
  assert.equal(inserts().length, 1, 'only Lab 11.15');
  const row = copy(inserts(GUIDED)[0].payload);
  assert.deepEqual(row.result.parts, LAB1_TICKETS, 'the save names the finished parts');
  assert.deepEqual([row.score, row.track_code], [null, 'HDESK']);
  assert.ok(['complete', 'submitted'].includes(row.state), `a saved state (${row.state})`);
  assert.deepEqual(row.result.work.tickets.map((t) => [t.id, t.status]), [['SEC-2135', 'Escalated'], ['SEC-2226', 'Escalated'], ['HD-2232', 'Resolved']]);
  assert.deepEqual(row.result.work.tickets[0].notes.map((n) => n.text), [note.text], 'the work note is kept');
  assert.deepEqual(catcher.replies.map((r) => r.data.saved), [true]);
  const after = LabRuntime.load(STATE_ID, user, {});
  assert.deepEqual([after.consoleStarted, after.consoleCompleted], [true, true], 'the page records the walkthrough');
  const line = statusLine(page().view(user, HD), GUIDED);
  assert.match(line, /^Lab 11\.15: Complete/);
  assert.doesNotMatch(line, /waiting for instructor review/, 'Lab 11.15 is Practice It: no review wait');
  // The same message again (a duplicate) sends nothing new.
  await page().onMessage(coachMessage(replyCatcher().source, labWork()));
  assert.equal(inserts().length, 1, 'finishing again sends nothing new');

  // The real coach sends nine tickets, in the simulator's own order (seen on
  // hosted staging: the Part A ticket came last). itsCleanCoachWork keeps up to
  // 12, so all nine are kept in whatever order they arrive and it completes.
  user = hdUser();
  fresh(user);
  page().view(user, HD);
  const nine = labWork(['HD-2236', 'HD-2234', 'HD-2238', 'HD-2232', 'HD-2237', 'HD-2235', 'SEC-2226', 'HD-2233', 'SEC-2135'].map((id) => (id.startsWith('SEC') ? handed(id) : ticket(id, id === 'HD-2238' ? 'New' : 'Resolved'))));
  assert.equal(nine.tickets.length, 9);
  catcher = replyCatcher();
  await page().onMessage(coachMessage(catcher.source, nine));
  assert.equal(inserts(GUIDED).length, 1, 'nine tickets complete, whatever order they arrive in');
  assert.deepEqual(catcher.replies.map((r) => r.data.saved), [true]);
  assert.deepEqual(copy(inserts(GUIDED)[0].payload).result.work.tickets.map((t) => t.id), ['HD-2236', 'HD-2234', 'HD-2238', 'HD-2232', 'HD-2237', 'HD-2235', 'SEC-2226', 'HD-2233', 'SEC-2135'], 'all nine are kept');

  // Work over the 48 KB limit: the size trim never takes the last work note of
  // a ticket, so Part A and Part B still count as handed over (and a note that
  // is not the last one can still go).
  const longNote = (n) => ({ author: 'Tier 1', time: '09:4' + n, text: 'n'.repeat(1500) });
  const heavy = labWork(['SEC-2135', 'SEC-2226', 'HD-2232', 'HD-2233', 'HD-2234', 'HD-2235', 'HD-2236', 'HD-2237', 'HD-2238'].map((id) => {
    const entry = ticket(id, id.startsWith('SEC') ? 'Escalated' : 'Resolved', Array.from({ length: 8 }, (_, n) => longNote(n)));
    entry.customerComments = Array.from({ length: 8 }, () => ({ author: 'Riley Morgan', time: '10:10', text: 'c'.repeat(2000) }));
    return entry;
  }));
  assert.ok(JSON.stringify(heavy).length > 48 * 1024, 'the fixture is over the limit');
  const trimmed = run('itsCleanCoachWork')(heavy);
  for (const id of ['SEC-2135', 'SEC-2226']) {
    assert.ok(trimmed.tickets.find((t) => t.id === id).notes.length >= 1, `${id} keeps a work note`);
  }
  assert.equal(run('its09Lab1Complete')(trimmed), true, 'a finished lab with long notes is still complete');
  assert.ok(JSON.stringify(trimmed).length <= 48 * 1024, 'the trimmed work fits the limit');
  assert.ok(trimmed.tickets.every((t) => t.notes.length >= 1 && !t.statusHistory.length && !t.customerComments.length), 'every ticket keeps its last note; history and comments go first');

  // Every ticket's history and customer comments go before any student note:
  // one ticket's long notes stay whole while other tickets' clicks are dropped.
  const clicks = Array.from({ length: 20 }, (_, n) => ({ time: '10:' + String(n).padStart(2, '0'), action: 'a'.repeat(180) }));
  const noisy = labWork([
    ticket('SEC-2135', 'Escalated', Array.from({ length: 8 }, (_, n) => longNote(n))),
    ...['SEC-2226', 'HD-2232', 'HD-2233', 'HD-2234', 'HD-2235', 'HD-2236', 'HD-2237', 'HD-2238'].map((id) => ({ ...(id.startsWith('SEC') ? handed(id) : ticket(id)), statusHistory: clicks })),
  ]);
  noisy.tickets[1].customerComments = Array.from({ length: 3 }, () => ({ author: 'Riley Morgan', time: '10:10', text: 'c'.repeat(2000) }));
  assert.ok(JSON.stringify(noisy).length > 48 * 1024, 'the second fixture is over the limit');
  const kept = run('itsCleanCoachWork')(noisy);
  assert.ok(JSON.stringify(kept).length <= 48 * 1024, 'the second trimmed work fits the limit');
  assert.equal(kept.tickets[0].notes.length, 8, 'the student\'s notes stay whole while history can go');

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

// The coach's own end: the simulator's Lab 11.15 coach sends the nine records
// (the first three are the ones the page checks for) and returns to this page.
function testCoachSendsWhatThePageNeeds() {
  const coaches = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-coaches.js'), 'utf8');
  assert.match(coaches, /'hd-m09': \['SEC-2135', 'SEC-2226', 'HD-2232', 'HD-2233', 'HD-2234', 'HD-2235', 'HD-2236', 'HD-2237', 'HD-2238'\]/);
  assert.match(coaches, /itsPortalUrl\('#\/program\/it-support\/module\/11', 'hd-m09'\)/, 'Finish returns to Module 11’s page');
  // The two coach steps that name the reply say customer note (Additional comments in ServiceNow).
  assert.match(coaches, /title: 'Reply to Grace',\s*instruction: 'Reply to Grace with a <strong>customer note<\/strong> \(Additional comments in ServiceNow\) in plain words\./);
  assert.match(coaches, /title: 'Update Every Child Through the Parent',\s*instruction: 'Post a <strong>customer note \(Additional comments in ServiceNow\) on the parent<\/strong>\./);
}

/* --------------------------------------------------------- Lab 11.16 save */

const practiceMessage = (source, { student = studentOf(signedIn), tickets = TICKETS, afterAction = AFTER_ACTION, origin = SIM, nonce = 'p-1', id = 'its-09' } = {}) => ({
  data: { type: 'mnt-practice-complete', id, nonce, student, tickets, afterAction }, origin, source,
});

async function testPracticeSave() {
  // The page saves exactly the tickets the simulator's set reports as done.
  const simData = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-data.js'), 'utf8');
  const complete = /'its-09': \{ title:'Module 11 practice tickets',[^}]*?complete:\[([^\]]*)\]/.exec(simData);
  assert.ok(complete, 'the its-09 practice set');
  // A parts=2 launch adds the second set's tickets (parts2 on the set).
  const parts2 = /HD_PRACTICE_SETS\['its-09'\]\.parts2 = [\s\S]*?const added = \[([^\]]*)\]/.exec(simData);
  assert.ok(parts2, 'the its-09 second set');
  assert.deepEqual([...complete[1].match(/(?:SEC|HD)-\d+/g), ...parts2[1].match(/(?:SEC|HD)-\d+/g)], TICKETS);
  assert.deepEqual(copy(run('ITS09_PRACTICE_TICKETS')), TICKETS);

  let user = hdUser();
  fresh(user);
  page().view(user, HD);
  const { replies, source } = replyCatcher();
  await page().onMessage(practiceMessage(source));
  assert.equal(inserts().length, 1);
  const row = copy(inserts()[0].payload);
  assert.deepEqual([row.lab_key, row.state, row.score, row.track_code], [PRACTICE, 'complete', null, 'HDESK']);
  assert.deepEqual(row.result, { source: 'mnt-practice-complete', practiceSet: 'its-09', tickets: TICKETS, parts: TICKETS, afterAction: { ticket: 'HD-2239', saved: true, answers: AFTER_ACTION.answers } }, 'completion, ticket ids, parts and the after-action answers');
  assert.deepEqual(replies, [{ data: { type: 'mnt-practice-received', id: 'its-09', nonce: 'p-1', saved: true }, origin: SIM }]);
  const html = page().view(user, HD);
  assert.equal(statusLine(html, PRACTICE), `Lab 11.16: Complete · ${DAY}`);
  assert.equal(homeRow(html, 'its09-lab-11-2').ticked, true);
  await page().onMessage(practiceMessage(source, { nonce: 'p-2' }));
  assert.equal(inserts().length, 1, 'again: answered as saved, nothing inserted');

  // The order the simulator lists them in doesn't matter.
  user = hdUser();
  fresh(user);
  const reordered = replyCatcher();
  await page().onMessage(practiceMessage(reordered.source, { tickets: TICKETS.slice().reverse() }));
  assert.equal(inserts().length, 1);

  // Already in the database (another browser saved it): not saved twice.
  user = hdUser();
  fresh(user);
  ctx.supabaseResponder = (call) => (call.table === 'lab_attempts' && call.op === 'select' ? { data: [{ completed_at: '2026-12-17T15:00:00Z', reviewed_at: null, redo_requested: false, superseded_at: null }], error: null } : { data: null, error: null });
  const known = replyCatcher();
  await page().onMessage(practiceMessage(known.source));
  assert.equal(inserts().length, 0);
  assert.deepEqual(known.replies.map((r) => r.data.saved), [true]);

  // Refused: wrong tickets, another student, signed out.
  for (const [name, fields, reason, setup] of [
    ['an old tab’s four tickets', { tickets: TICKETS.slice(0, 4) }, 'incomplete'],
    ['six of the seven', { tickets: TICKETS.slice(0, 6) }, 'incomplete'],
    ['an extra ticket', { tickets: [...TICKETS, 'HD-2240'] }, 'incomplete'],
    ['one repeated', { tickets: [...TICKETS, 'HD-2239'] }, 'incomplete'],
    ['a set ticket that is not a parent', { tickets: [...TICKETS.slice(0, 6), 'HD-2240'] }, 'incomplete'],
    ['Lab 11.15’s tickets instead', { tickets: LAB1_TICKETS }, 'incomplete'],
    ['no after-action review', { afterAction: null }, 'incomplete'],
    ['another ticket’s review', { afterAction: { ...AFTER_ACTION, ticket: 'SEC-2227' } }, 'incomplete'],
    ['one answer empty', { afterAction: { ticket: 'HD-2239', answers: { ...AFTER_ACTION.answers, change: '   ' } } }, 'incomplete'],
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
  // Module 10's set and another origin are not this page's.
  user = hdUser();
  fresh(user);
  const other = replyCatcher();
  await page().onMessage(practiceMessage(other.source, { id: 'its-08', tickets: ['HD-2223', 'HD-2224', 'HD-2225'] }));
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

  // The read that looks for an earlier record fails: nothing is saved twice blind.
  user = hdUser();
  fresh(user);
  ctx.supabaseResponder = (call) => (call.table === 'lab_attempts' && call.op === 'select' ? { data: null, error: { message: 'read failed' } } : { data: null, error: null });
  const unread = replyCatcher();
  await quiet(() => page().onMessage(practiceMessage(unread.source)));
  assert.equal(inserts().length, 0);
  assert.deepEqual(unread.replies.map((r) => [r.data.saved, r.data.reason]), [[false, 'save-failed']]);
}

// Another student signed in while the save was on its way: the save and the
// reply still happen, but the page is not pointed at them or redrawn (2026-12-17).
async function testLateReceiptOtherStudent() {
  const user = hdUser();
  fresh(user);
  page().view(user, HD);
  const other = hdUser({}, 'm11other');
  let calls = 0;
  ctx.currentUser = async () => (calls++ === 0 ? user : other);
  run('var m11Redraws = 0; var m11RealRerender = M11.rerender; M11.rerender = () => { m11Redraws += 1; }');
  try {
    const { replies, source } = replyCatcher();
    await page().onMessage(practiceMessage(source));
    assert.equal(inserts(PRACTICE).length, 1, 'the save still happens');
    assert.equal(replies[0].data.saved, true, 'and the simulator hears it');
    assert.equal(run('m11Redraws'), 0, 'no redraw for the other student');
    assert.equal(run('M11.user').userId, user.userId, 'the page stays on the first student');
  } finally {
    run('M11.rerender = m11RealRerender');
    ctx.currentUser = async () => signedIn;
  }
}

// The Prove It is open (the full submit is covered by tests/hdesk-m11-prove.test.js).
// Its message wiring: its09OnMessage hands every message to the shared
// itsProveReceiveMessage. A Prove It submit message never reaches the Lab 11.15
// or Lab 11.16 handlers, and one with no usable work saves nothing.
async function testProveMessagesIgnored() {
  const user = hdUser();
  fresh(user);
  page().view(user, HD);
  const catcher = replyCatcher();
  const event = { data: { type: 'mnt-prove-submit', id: 'its-09', nonce: 'prove-nonce-0001', student: studentOf(user), work: {} }, origin: SIM, source: catcher.source };
  await run('its09ReceivePracticeCompletion')(event);
  await run('its09ReceiveCoachCompletion')(event);
  assert.equal(inserts().length, 0, 'the Lab handlers save nothing');
  assert.equal(catcher.replies.length, 0, 'and send no reply');
  // Through the page's own onMessage: the Prove It handler answers, saves nothing.
  const viaPage = replyCatcher();
  await quiet(() => page().onMessage({ ...event, source: viaPage.source }));
  await quiet(flushSaves);
  assert.equal(viaPage.replies.length, 1, 'exactly one reply');
  assert.equal(viaPage.replies[0].data.nonce, 'prove-nonce-0001', 'the reply carries the same nonce');
  assert.equal(viaPage.replies[0].data.saved, false, 'and says nothing was saved');
  assert.equal(inserts().length, 0, 'no lab attempt of any key from an empty Prove It submit');
  assert.ok(viaPage.replies.every((r) => r.data.type !== 'mnt-practice-received'), 'no Lab 11.16 reply');
}

/* ------------------------------------------------------ instructor sheets */

function testInstructorSheets() {
  const sheet = run('AdminSubmissionSheet');
  assert.ok(sheet.has({ lab_key: GUIDED }), 'Lab 11.15 has a sheet');
  assert.ok(sheet.has({ lab_key: PRACTICE }), 'Lab 11.16 has a sheet');
  const base = { track_code: 'HDESK', student_id: 'synthetic', score: null, pass_threshold: 70, completed_at: '2026-12-17T15:00:00Z' };
  // Lab 11.16 is a completion record with the after-action answers.
  const older = sheet.render({ ...base, id: 'm11p-1', lab_key: PRACTICE, result: { source: 'mnt-practice-complete', practiceSet: 'its-09', tickets: TICKETS.slice(0, 4) } });
  assert.match(older, /Module 11 · Lab 11\.16 · Practice tickets \(not graded\)/);
  assert.match(older, /SEC-2227, SEC-2228, SEC-2231, HD-2239/);
  assert.match(words(older), /After-action review Not started/);
  const long = `${'x'.repeat(1100)} <b>end</b>`;
  const html = sheet.render({ ...base, id: 'm11p-2', lab_key: PRACTICE, result: { source: 'mnt-practice-complete', practiceSet: 'its-09', tickets: TICKETS, afterAction: { ticket: 'HD-2239', saved: true, answers: { ...AFTER_ACTION.answers, change: long } } } });
  assert.match(words(html), /After-action review Saved/);
  assert.ok(html.includes(esc(long)), 'a long answer shows in full, escaped');
  Object.values(AFTER_ACTION.answers).slice(0, 3).forEach((answer) => assert.ok(html.includes(esc(answer)), answer));
  // Another module's practice sheet is unchanged.
  const other = sheet.render({ ...base, id: 'm10p-1', lab_key: 'lab-its-08-practice-tickets', result: { source: 'mnt-practice-complete', tickets: ['HD-2223'] } });
  assert.match(other, /No: Practice It, no score and no answers saved/);
  assert.doesNotMatch(other, /After-action/);
  assert.equal(copy(run('adminGradingLabMeta')({ lab_key: PRACTICE, track_code: 'HDESK' })).kind, 'PRACTICE IT');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: PRACTICE, track_code: 'HDESK' }), false, 'Lab 11.16 is never in the review queue');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: GUIDED, track_code: 'HDESK' }), false, 'Lab 11.15 is Practice It since the Prove It moved the gate');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: PROVE, track_code: 'HDESK' }), true, 'the Prove It is too');
  const guided = sheet.render({ ...base, score: 82, id: 'm11g-1', lab_key: GUIDED, result: { source: 'mnt-coach-complete', work: { version: 1, tickets: [] } } });
  assert.match(guided, /Module 11 · Report it, lock it, run the major incident/);
  // The titles for all three lab keys.
  const titles = fs.readFileSync(path.join(ROOT, 'portal/admin-sheets/hdesk.js'), 'utf8');
  [GUIDED, PRACTICE, PROVE].forEach((key) => assert.match(titles, new RegExp(`'${key}': 'Module 11 · `), `${key} has a title`));
  assert.doesNotMatch(titles, OLD_LAB_NUMBERS, 'no old lab number in the instructor sheet');
}

// Anywhere in the app, the simulator and the SQL tests. Migrations and dated
// handoffs keep the numbers of their day.
function testNoOldNumberIsLeft() {
  const files = ['portal', 'portal/admin-sheets', 'ui', 'supabase/tests'].flatMap((dir) => fs.readdirSync(path.join(ROOT, dir))
    .filter((name) => /\.(js|html|sql|css)$/.test(name)).map((name) => `${dir}/${name}`));
  assert.ok(files.includes('portal/data.js') && files.includes('ui/helpdesk-data.js'));
  files.forEach((file) => {
    const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.doesNotMatch(source, OLD_LAB_NUMBERS, `${file}: an old Module 11 lab number`);
    assert.doesNotMatch(source, OLD_STEP_NAMES, `${file}: an old Module 11 step number`);
  });
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin/ci-check.sh'), 'utf8'), /^node tests\/hdesk-m11-page\.test\.js$/m);
}

/* -------------------------------------------------------------------- run */

(async () => {
  const tests = [testCatalogue, testPageContent, testReadingWordingChanges, testMfaAndInboxRuleCauseStaysInTheReadings, testDiagramsFit, testLabCards, testHome, testProveScreen, testKnowledgeCheckData, testKnowledgeChecks, testOlderPassStillCounts, testCheckSaveThatFails, testLab1CompleteRule, testGuidedLabSave, testCoachSendsWhatThePageNeeds, testPracticeSave, testLateReceiptOtherStudent, testProveMessagesIgnored, testInstructorSheets, testNoOldNumberIsLeft, testCiRunsThisFile];
  for (const test of tests) await test();
  console.log(`hdesk-m11-page: ${tests.length} tests passed`);
})().catch((error) => { console.error(error); process.exit(1); });
