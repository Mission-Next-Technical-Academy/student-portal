// Help Desk Module 11 (key its-09) course page, portal/it-support-module-09.js
// and portal/it-support-module-09.css, on the Module 10 page pattern:
//
//   - The catalogue: two filed lessons of 45 minutes, three labs (Lab 11.1 12
//     minutes, Lab 11.2 8 minutes, the Prove It 10 minutes), 120 minutes in
//     all; ITHD-101.8 keeps all 30 lab minutes. Lab 11.1 is Practice It
//     (the Prove It gates completion since 2026-11-29).
//   - The page: shown as Module 11 in week 6, five reading cards (Lesson 11.1
//     holds Readings 1 and 2; Lesson 11.2 holds Readings 3, 4 and 5), eight
//     tables, five numbered diagrams. No card sort, no Sources section, and no
//     A+ wording.
//   - The two checks: Security (8 questions) and Escalation (5), both after
//     Reading 5, choices shuffled per student and per attempt; 6 of 8 and 4 of
//     5 first picks right save "complete", 5 of 8 and 3 of 5 do not; a failed
//     save takes the tick off again.
//   - The MFA-fatigue and inbox-rule causes are taught in the readings and
//     appear in no lab or practice card description.
//   - Lab 11.1: the coach's Finish saves an attempt only when SEC-2135 and
//     SEC-2226 are handed over with a note and HD-2232 is Resolved.
//   - Lab 11.2: the practice set's message saves one completion record, and
//     only for the five tickets the simulator's set reports.
//   - The Prove It card launches the its-09 Prove shift (open since 2026-11-29).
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
const page = () => run(`MODULE_LABS['it-support/11']`);
const studentOf = (user) => LabRuntime.anonymousStudentId(user);
const copy = (value) => JSON.parse(JSON.stringify(value));
// The page's own escaping (it turns an apostrophe into &#39; too).
const esc = run('esc');

const STATE_ID = 'its09-page-v1';
const GUIDED = 'lab-its-09-security-incidents';
const PRACTICE = 'lab-its-09-practice-tickets';
const PROVE = 'lab-its-09-prove-it';
const TICKETS = ['SEC-2227', 'SEC-2228', 'SEC-2231', 'HD-2239', 'HD-2245'];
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
// The MFA-fatigue and inbox-rule causes: taught in Reading 3 (and Tables 1, 3
// and 5), never named in a lab or practice card.
const MFA_CAUSE = /MFA fatigue|push bomb|approved|inbox rule|new rule|MFA prompt|approve sign-in/i;
// The build plan's task ids never appear.
const PLAN_ID = /\b(?:[A-KM-Z]\d{2}|TD-\d{3})\b/;

function hdUser(attempts = {}, name = 'm11page') {
  return {
    userId: `user-${name}`, email: `${name}@test.invalid`, trackCode: 'HDESK',
    enrollments: [{ programSlug: 'it-support', status: 'active', accessMode: 'full' }],
    remoteModuleProgress: {}, remoteVerifiedModuleProgress: {}, remoteModuleDetail: {},
    latestLabAttemptByKey: attempts, openLabRedoFeedbackByLabKey: {}, openLabRedosByModuleKey: {},
  };
}
function resetChecks() {
  run(`['security', 'escalation'].forEach((k) => { its09CheckAnswers[k] = {}; its09CheckPicks[k] = {}; its09CheckAttempt[k] = 0; its09CheckSaveFailed[k] = false; its09CheckSaving[k] = false; });`);
}
function fresh(user) {
  ctx.supabaseCalls.length = 0;
  ctx.supabaseResponder = () => ({ data: null, error: null });
  ctx.localStorage.clear();
  run('itsUnrecordedWalkthroughs.clear(); itsBlockedWalkthroughs.clear(); itsIncompleteWalkthroughs.clear()');
  resetChecks();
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
function statusLine(html, labKey) {
  const match = new RegExp(`data-its-lab-status="${labKey}"[^>]*>[\\s\\S]*?<span>([\\s\\S]*?)</span>`).exec(html);
  assert.ok(match, `a status line for ${labKey}`);
  return match[1];
}
function railRow(html, scrollId) {
  const match = new RegExp(`<a href="#${scrollId}" class="munified-row ([^"]*)"[^>]*>([\\s\\S]*?)</a>`).exec(html);
  assert.ok(match, `a rail row for ${scrollId}`);
  return { ticked: match[1].includes('mnav-chip-complete'), locked: match[1].includes('mnav-chip-locked'), text: match[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() };
}
const section = (html, id) => {
  const start = html.indexOf(`id="${id}"`);
  assert.ok(start >= 0, `section ${id}`);
  return html.slice(start, html.indexOf('</section>', start));
};
// One check's block, from its opening tag to its footer.
const checkBlock = (html, checkId) => {
  const start = html.indexOf(`id="its09-check-${checkId}"`);
  assert.ok(start >= 0, `check ${checkId}`);
  const footer = html.indexOf(`data-its09-check-footer="${checkId}"`, start);
  return html.slice(start, html.indexOf('</div>', footer));
};
const words = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ');
const submitted = (at = '2026-11-26T15:00:00Z') => ({ completedAt: at, reviewedAt: null, redoRequested: false, supersededAt: null });
const checks = () => copy(run('ITS09_CHECKS'));
// One reading's card, from its <details> to its end.
const readingCard = (html, n) => {
  const start = html.indexOf(`data-its09-reading="${n}"`);
  assert.ok(start >= 0, `Reading ${n}`);
  const open = html.lastIndexOf('<details', start);
  return html.slice(open, html.indexOf('</details>', start) + '</details>'.length);
};
const figures = (html) => html.split('<figure ').slice(1).map((piece) => piece.slice(0, piece.indexOf('</figure>')));
const minutesOf = (key) => run(`LABS.find((l) => l.key === '${key}').instructionalMinutes`);
const minutesText = (minutes) => run(`formatInstructionalMinutes(${minutes})`);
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
  // Lab 11.1 is Practice It since the Prove It moved the gate (2026-11-29).
  assert.deepEqual(labs.map((l) => [l.key, l.title, l.instructionalMinutes, l.phase || null, l.parentAllocations.map((a) => [a.code, a.minutes])]), [
    [GUIDED, 'Lab 11.1 · Guided Lab: report it, lock it, run the major incident', 12, 'practice', [['ITHD-101.8', 12]]],
    [PRACTICE, 'Lab 11.2 · Practice tickets (not graded)', 8, 'practice', [['ITHD-101.8', 8]]],
    [PROVE, 'Prove It: Independent Ticket', 10, null, [['ITHD-101.8', 10]]],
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
  assert.match(html, /class="its09-shell"/);
  assert.match(html, /Module 11 · 2 Hours · Week 6/, 'the hero shows Module 11, 120 minutes, week 6');
  assert.match(html, /<dt>Lessons<\/dt><dd>2<\/dd>/, 'the hero counts the two filed lessons');
  assert.match(html, /<dt>Practice labs<\/dt><dd>2<\/dd><\/div><div><dt>Prove It<\/dt><dd>1<\/dd>/);
  assert.doesNotMatch(html, /Guided labs/);
  Object.values(run('ITS09_DIAGRAMS')).filter((d) => d.caption).forEach((d) => assert.equal(html.split(run('esc')(d.caption)).length - 1, 1, `a diagram caption shows once: ${d.caption}`));
  const shown = words(html);
  const banned = new RegExp(`.{0,60}(${BANNED.source}).{0,60}`, 'i').exec(shown);
  assert.equal(banned && banned[0], null, 'nothing a student sees names a banned word');
  assert.doesNotMatch(html, BANNED, 'nor does the markup');
  assert.doesNotMatch(html, /BitLocker|Windows Server 20\d\d/i);
  assert.doesNotMatch(shown, PLAN_ID, 'no plan task id on the page');
  // The whole file, comments included.
  const source = fs.readFileSync(PAGE_FILE, 'utf8');
  assert.doesNotMatch(source, BANNED, 'no banned word in the page file');
  assert.doesNotMatch(source, PLAN_ID, 'no plan task id in the page file');
  assert.doesNotMatch(source, /Windows Server 20\d\d|itsRegisterCoachModule|its06|its08/i);
  // No card sort and no Sources section on this page.
  assert.doesNotMatch(html, /cardsort|card sort|its02-sort-card|Name it/i, 'Module 11 has no card sort');
  assert.doesNotMatch(source, /cardSort|CARD_SORT|its09Sort/);
  assert.doesNotMatch(html, /its09-sources|msources-title-text|>Sources</, 'no Sources section');
  assert.doesNotMatch(source, /its09-sources/);
  // The objective, word for word, ends the hero lede with the competencies line.
  const objective = run('ITS09_OBJECTIVE');
  assert.ok(shown.includes(objective.replace(/\s+/g, ' ')), 'the hero shows the objective');
  assert.match(objective, /Competencies: 8 Security hygiene and escalation \(proved\) · 3 Ticketing \(proved\) · 7 Communication \(proved\) · 9 Triage and escalation \(proved\) · 1 AD basics \(practised\) · 4 Identity and sign-in logs \(practised\)\.$/, 'the lede ends with the competencies line');
  assert.match(html, /<p class="its01-lede">[^]*Competencies:[^<]*\.<\/p>/);
  assert.ok(shown.includes('Security Operations (SOC)'));
  // Two filed lessons as five reading cards.
  assert.deepEqual([...html.matchAll(/<strong>Lesson (11\.\d) · Reading (\d) · /g)].map((m) => `${m[1]}/${m[2]}`), ['11.1/1', '11.1/2', '11.2/3', '11.2/4', '11.2/5']);
  assert.deepEqual([...html.matchAll(/data-its09-lesson="([^"]+)"/g)].map((m) => m[1]), ['its-09-lesson-01', 'its-09-lesson-01', 'its-09-lesson-02', 'its-09-lesson-02', 'its-09-lesson-02']);
  const sixty = minutesText(60);
  assert.deepEqual([...html.matchAll(/<small>(Reading time:[^<]*)<\/small>/g)].map((m) => m[1]), [
    `Reading time: about 8 minutes · Lesson 11.1 (Readings 1 and 2 together): ${sixty}`,
    `Reading time: about 10 minutes · Lesson 11.1 (Readings 1 and 2 together): ${sixty}`,
    `Reading time: about 10 minutes · Lesson 11.2 (Readings 3, 4 and 5 together): ${sixty}`,
    `Reading time: about 10 minutes · Lesson 11.2 (Readings 3, 4 and 5 together): ${sixty}`,
    `Reading time: about 7 minutes · Lesson 11.2 (Readings 3, 4 and 5 together): ${sixty}`,
  ], 'each card shows its reading time; the readings of a lesson share its minutes');
  [1, 2, 3, 4, 5].forEach((n) => assert.equal((html.match(new RegExp(`<h4>Reading ${n} · `, 'g')) || []).length, 1, `Reading ${n}`));
  assert.equal((html.match(/<h4>Reading \d · /g) || []).length, 5, 'five readings only');
  // The reading headings match the spec's titles.
  assert.deepEqual([...html.matchAll(/<h4>Reading (\d) · ([^<]*)<\/h4>/g)].map((m) => m[2]), [
    'Tier 1 is a security control',
    'Social engineering, phishing and business email compromise',
    'Credentials, least privilege, MFA, and when an account isn’t theirs any more',
    'Escalation: the first five minutes of a security incident',
    'Major incidents: the Tier 1 job',
  ].map(esc));
  assert.deepEqual([...html.matchAll(/<strong>Lesson 11\.\d · Reading \d · ([^<]*)<\/strong>/g)].map((m) => m[1]), [
    'Tier 1 is a security control',
    'Social engineering, phishing and business email compromise',
    'Credentials, least privilege, MFA, and when an account isn’t theirs any more',
    'Escalation: the first five minutes of a security incident',
    'Major incidents: the Tier 1 job',
  ].map(esc), 'each card’s summary carries the same heading');
  // Five "What You'll Learn" lists and five Coming-up lines.
  const lists = [...html.matchAll(/<h4>What You'll Learn<\/h4>\s*<ul>([\s\S]*?)<\/ul>/g)].map((m) => [...m[1].matchAll(/<li>([\s\S]*?)<\/li>/g)].length);
  assert.deepEqual(lists, [4, 4, 4, 4, 4]);
  assert.equal((html.match(/<strong>Coming up in your lab:<\/strong>/g) || []).length, 5);
  // Five diagrams, each a wide and a narrow drawing, each with a visible number.
  assert.equal((html.match(/<figure /g) || []).length, 5, 'five diagrams');
  ['Why attackers call the help desk', 'Read a message before you trust it', 'Signs an account is in someone else’s hands', 'The first five minutes', 'Running the Tier 1 side of a major incident'].forEach((title, i) => {
    assert.equal(html.split(`role="img" aria-label="${esc(title)}"`).length - 1, 2, `${title}: a wide and a narrow drawing`);
    assert.ok(html.includes(`<p class="its01-dg-heading">Diagram ${i + 1} · ${esc(title)}</p>`), `${title} is captioned Diagram ${i + 1}`);
  });
  assert.deepEqual([...html.matchAll(/data-its09-diagram="([^"]+)"/g)].map((m) => m[1]), ['desk', 'email', 'account', 'first', 'major']);
  [1, 2, 3, 4, 5].forEach((n) => assert.match(shown, new RegExp(`diagram ${n}\\b`, 'i'), `a reading points at diagram ${n}, which is on the page`));
  figures(html).forEach((figure) => {
    assert.match(figure, /<p class="its01-sr-only" id="its09-dg-[a-z]+-desc">[^<]{40,}/, 'alt text');
    assert.equal((figure.match(/aria-describedby="its09-dg-[a-z]+-desc"/g) || []).length, 2, 'both drawings point at the alt text');
  });
  // One diagram sits in each reading card, the one that points at it.
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => (readingCard(html, n).match(/<figure /g) || []).length), [1, 1, 1, 1, 1]);
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => (/data-its09-diagram="([^"]+)"/.exec(readingCard(html, n)) || [])[1]), ['desk', 'email', 'account', 'first', 'major']);
  // Eight tables, numbered by reading: R1 Table 8; R2 Tables 1, 2; R3 Tables 3, 7; R4 Tables 4, 5; R5 Table 6.
  const captions = [...html.matchAll(/<caption>([^<]*)<\/caption>/g)].map((m) => m[1]);
  assert.deepEqual(captions.map((c) => (/^Table (\d+)/.exec(c) || [])[1]), ['8', '1', '2', '3', '7', '4', '5', '6']);
  assert.equal(captions.length, 8, 'eight tables');
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => [...readingCard(html, n).matchAll(/<caption>Table (\d)/g)].map((m) => m[1])), [['8'], ['1', '2'], ['3', '7'], ['4', '5'], ['6']]);
  assert.equal((html.match(/<table /g) || []).length, 8);
  assert.equal((html.match(/<div class="its10-table-wrap" tabindex="0" role="region" aria-label="Table \d/g) || []).length, 8, 'each table is a labelled, scrollable region');
  assert.doesNotMatch(html, /Table (?:9|10|11|12)\b/);
  // Key sentences, from the readings.
  [
    'nobody pays or changes bank details because an email said so.',
    '“When in doubt, escalate” is Northstar’s rule.',
    'Lock your screen whenever you stand up (Win + L).',
    'and **leave the computer on**'.replace(/\*\*/g, ''),
    'even if the update is “still working on it”.',
    'An incident restores the service; a problem finds the cause.',
  ].forEach((text) => assert.ok(shown.includes(text), `the page shows: ${text}`));
  // Typed lines render as code, with no stray markers.
  assert.match(html, /<code class="its09-code">spf=fail<\/code>/);
  assert.match(html, /<code class="its09-code">whoami \/groups<\/code>/);
  assert.match(html, /<code class="its09-code">Get-MpComputerStatus<\/code>/);
  assert.doesNotMatch(shown, /`/, 'no stray backticks');
  assert.doesNotMatch(shown, /(?<!\*)\*\*(?!\*)/, 'no stray bold markers');
  // The file the curriculum check reads: two lessons with the filed titles,
  // each its filed 45 minutes plus its share of the labs (60).
  const pairs = [...source.matchAll(/title:\s*'((?:[^'\\]|\\.)*)',\s*minutes:\s*(\d+)/g)].map((m) => [m[1].replace(/\\'/g, "'"), Number(m[2])]);
  assert.deepEqual(pairs, [
    ['Recognizing Phishing & Social Engineering', 60],
    ['Credential Handling, Least Privilege & MFA Awareness', 60],
  ]);
  // The stylesheet: every rule is scoped to this page's own classes.
  const css = fs.readFileSync(CSS_FILE, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const selectors = [...css.matchAll(/(?:^|\})\s*([^{}@]+)\{/g)].map((m) => m[1].trim()).filter(Boolean);
  assert.ok(selectors.length >= 6, 'the stylesheet has rules');
  selectors.forEach((selector) => assert.match(selector, /its09/, `"${selector}" is scoped to Module 11`));
  assert.doesNotMatch(css, PLAN_ID);
  assert.doesNotMatch(css, BANNED);
}

// The MFA-fatigue (approved-prompt) and inbox-rule causes are taught in Reading
// 3 (its prose, Table 3) and Reading 4 (Table 5), and in no lab or practice card
// description on the page. Of the check questions, only Security question 1
// (prompts the user didn't start: "Approve one so they stop" is a wrong choice)
// and Security question 8 (a new rule that deletes mail is the right answer)
// touch them; no question tests an already-approved prompt.
function testMfaAndInboxRuleCauseStaysInTheReadings() {
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  const three = readingCard(html, 3);
  const threeText = words(three);
  assert.match(threeText, /MFA fatigue/);
  assert.match(threeText, /already approved/);
  assert.match(threeText, /A new inbox rule they didn’t make/);
  assert.match(words(three.slice(three.indexOf('<caption>Table 3'), three.indexOf('<caption>Table 7'))), /Tell a user to deny a prompt they didn’t start/, 'Table 3 teaches deny');
  const four = readingCard(html, 4);
  assert.match(words(four.slice(four.indexOf('<caption>Table 5'))), /Approved an MFA prompt they didn’t start[\s\S]*Tell them to deny any more[\s\S]*Reset their MFA yourself and close/, 'Table 5 has the approved-prompt row');
  assert.match(words(readingCard(html, 2)), /MFA fatigue \(push bombing\)/, 'Table 1 names the form');
  assert.doesNotMatch(words(readingCard(html, 1)), /MFA fatigue|inbox rule/, 'Reading 1 does not teach it');
  // No lab or practice card description names it.
  for (const id of ['its09-lab-11-1', 'its09-lab-11-2', 'its09-prove-it']) {
    assert.doesNotMatch(words(section(html, id)), MFA_CAUSE, `${id} never names the cause`);
  }
  assert.doesNotMatch(JSON.stringify(copy(run('LABS').filter((l) => l.module === 'its-09'))), MFA_CAUSE);
  // The checks: exactly Security 1 and Security 8 touch it, as the data stands.
  const all = checks();
  const touches = /approve|rule/i;
  const hits = [];
  Object.entries(all).forEach(([id, check]) => check.questions.forEach((q, i) => { if (touches.test(JSON.stringify({ q: q.q, choices: q.choices }))) hits.push(`${id}/${i + 1}`); }));
  assert.deepEqual(hits, ['security/1', 'security/8']);
  const q1 = all.security.questions[0];
  assert.equal(q1.choices[q1.answer], 'Deny every one, and that you’re reporting it to Security Operations now', 'Q1’s right answer is deny and report');
  assert.ok(q1.choices.includes('Approve one so they stop') && q1.choices.indexOf('Approve one so they stop') !== q1.answer, '“approve one so they stop” is a wrong choice');
  const q8 = all.security.questions[7];
  assert.match(q8.choices[q8.answer], /A new rule the person didn’t make, deleting every message from the bank/, 'Q8’s right answer is the new rule');
  // No question tests an approved MFA prompt, push bombing or MFA fatigue by name.
  [...all.security.questions, ...all.escalation.questions].forEach((q, i) => assert.doesNotMatch(JSON.stringify({ q: q.q, choices: q.choices }), /already approved|approved one|approved by mistake|push bomb|MFA fatigue|inbox rule/i, `question ${i + 1} does not test an approved prompt`));
  assert.doesNotMatch(`${all.security.intro} ${all.escalation.intro}`, /MFA fatigue|push bomb|inbox rule|approved/i, 'the check intros do not name it');
}

// No diagram line is wider than the drawing (0.56 em a character, the
// estimate the drawing code wraps with), and every box fits.
function testDiagramsFit() {
  const missing = { desk: new Set(), email: new Set(), account: new Set(), first: new Set(), major: new Set() };
  for (const key of ['desk', 'email', 'account', 'first', 'major']) {
    for (const layout of ['wide', 'narrow']) {
      const svg = run(`ITS09_DIAGRAM_DRAW.${key}('${layout}')`);
      const [, w, h] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
      assert.ok(Number(w) <= (layout === 'wide' ? 768 : 320), `${key} ${layout}: width`);
      for (const m of svg.matchAll(/<text class="([^"]+)" x="([\d.]+)" y="([\d.]+)"([^>]*)>([^<]*)</g)) {
        if (m[4].includes('middle') || m[4].includes('"end"')) continue;
        const size = m[1] === 'its01-dg-title' ? 15 : 13;
        const right = Number(m[2]) + m[5].replace(/&[a-z#0-9]+;/g, 'x').length * size * 0.56;
        assert.ok(right <= Number(w) + 1, `${key} ${layout}: "${m[5]}" fits across`);
        assert.ok(Number(m[3]) <= Number(h), `${key} ${layout}: "${m[5]}" fits down`);
      }
      for (const m of svg.matchAll(/<rect class="[^"]*" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)) {
        assert.ok(Number(m[1]) + Number(m[3]) <= Number(w) + 1 && Number(m[2]) + Number(m[4]) <= Number(h) + 1, `${key} ${layout}: a box fits`);
      }
      // Every word drawn is in the screen-reader description.
      const said = run(`its09DiagramWords('${key}')`);
      for (const m of svg.matchAll(/<text[^>]*>([^<]+)</g)) {
        const text = m[1].replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').trim();
        text.split(/\s+/).forEach((word) => { if (!said.includes(word.replace(/[.,:;]$/, ''))) missing[key].add(word); });
      }
    }
  }
  // Module 10's rule: every word drawn is in the screen-reader description.
  assert.deepEqual(Object.fromEntries(Object.entries(missing).map(([k, v]) => [k, [...v].sort()])), {
    desk: [], email: [], account: [], first: [], major: [],
  }, 'words drawn but missing from the description');
  // The labels the readings name are drawn.
  const drawn = (key) => ['wide', 'narrow'].map((layout) => run(`ITS09_DIAGRAM_DRAW.${key}('${layout}')`).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' '));
  drawn('desk').forEach((text) => ['An attacker', 'a password reset', 'access to a folder', 'an MFA change', 'The Service Desk', 'The company’s data', 'Verify (KB-0024)'].forEach((label) => assert.ok(text.includes(label), `diagram 1 shows ${label}`)));
  drawn('email').forEach((text) => ['From', 'Reply-To', 'Authentication-Results', 'spf=fail dkim=none dmarc=fail', 'Link', 'Wording', 'Report phishing · keep it · tell the SOC'].forEach((label) => assert.ok(text.includes(label), `diagram 2 shows ${label}`)));
  drawn('account').forEach((text) => ['A prompt you didn’t start', 'A sign-in from somewhere unfamiliar', 'A new rule that moves or deletes mail', 'warm handoff to the SOC'].forEach((label) => assert.ok(text.includes(label), `diagram 3 shows ${label}`)));
  drawn('first').forEach((text) => ['Stop', 'Keep the evidence', 'KB-0050', 'Warm handoff with the eight fields', 'Tell the user what happens next', 'Never power off'].forEach((label) => assert.ok(text.includes(label), `diagram 4 shows ${label}`)));
  drawn('major').forEach((text) => ['Parent ticket', 'Child 1', 'Child 5', 'Propose major incident', 'Owning team', 'Update every 30 minutes', 'problem record'].forEach((label) => assert.ok(text.includes(label), `diagram 5 shows ${label}`)));
}

function testLabCardsAndRail() {
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  const guided = section(html, 'its09-lab-11-1');
  assert.match(guided, /Lab 11\.1 · Guided Lab: report it, lock it, run the major incident/);
  assert.match(guided, /data-its09-console-launch href="[^"]*\?coach=hd-m09&amp;restart=1&amp;student=/, 'Lab 11.1 launches the hd-m09 coach');
  assert.match(guided, /Start Lab 11\.1 walkthrough/);
  assert.match(guided, /Part A is SEC-2135[\s\S]*Part B is SEC-2226[\s\S]*Part C is HD-2232/);
  assert.match(guided, /A coach guides you through each step\./, 'no step count');
  assert.match(guided, /Show me the command/);
  assert.ok(words(guided).includes('Practice: not graded. Feedback only, no score.'));
  assert.doesNotMatch(guided, /`/, 'the lab text renders its code, no backticks');
  const practice = section(html, 'its09-lab-11-2');
  assert.match(practice, /Lab 11\.2 · Practice tickets \(not graded\)/);
  assert.match(practice, /\?practice=its-09&amp;student=/, 'Lab 11.2 opens practice set its-09');
  assert.match(practice, /Practice: not graded/);
  assert.match(practice, /11-A, [\s\S]*11-B, [\s\S]*11-C, [\s\S]*11-D, [\s\S]*11-E, /);
  assert.match(practice, /“Check my work” feedback and no score/);
  assert.match(practice, /Five tickets/);
  assert.equal(statusLine(html, PRACTICE), 'Finish all five tickets: work each to its handoff and give it your work note.');
  // The Prove It is open (2026-11-29): its card has a launch link.
  assert.equal(run('ITS09_PROVE_OPEN'), true);
  const prove = section(html, 'its09-prove-it');
  assert.match(prove, /Prove It: Independent Ticket/);
  assert.match(prove, /Prove It · Assessment Lab · instructor reviewed/);
  assert.ok(!words(prove).includes('The Prove It opens soon.'), 'the card no longer says it opens soon');
  assert.match(prove, /data-its09-prove-launch href="[^"]*\?prove=its-09&amp;student=/, 'the card launches the its-09 Prove shift');
  assert.match(words(prove), /Work Lab 11\.1, the guided lab, first/, 'Lab 11.1 first, until it is done');
  assert.ok(words(prove).includes('Work one new security ticket on your own in the IT Service Desk simulator: no coach, no hints and no feedback before you submit. Set the ticket fields, talk to the user, do what is Tier 1’s to do, and write a key finding, a work note and a reply. Your work in the simulator, including anything you type, is part of your evidence. Plan on about 20 minutes. Your instructor reviews your work.'), 'the Prove card shows the approved wording');
  assert.equal((html.match(/data-its09-prove-launch/g) || []).length, 1, 'one Prove It launch on the page');
  // The lab cards' exact labels and minutes: 12 / 8 / 10.
  assert.deepEqual([GUIDED, PRACTICE, PROVE].map(labTitle), [
    'Lab 11.1 · Guided Lab: report it, lock it, run the major incident', 'Lab 11.2 · Practice tickets (not graded)', 'Prove It: Independent Ticket',
  ]);
  assert.deepEqual([...html.matchAll(/<h2 id="its09-(?:lab-11-1|lab-11-2|prove-it)-title">([^<]*)</g)].map((m) => m[1]), [GUIDED, PRACTICE, PROVE].map(labTitle).map(esc));
  assert.deepEqual([...html.matchAll(/data-its09-lab-minutes>Time: ([^<]+)</g)].map((m) => m[1]), [GUIDED, PRACTICE, PROVE].map((k) => minutesText(minutesOf(k))));
  assert.deepEqual([GUIDED, PRACTICE, PROVE].map(minutesOf), [12, 8, 10]);
  // The page's own Assessment Lab row, not the platform's generic box.
  assert.doesNotMatch(html, /standard-its-09-assessment-module/);
  // The rail: readings, Lab 11.1, Lab 11.2, Assessment Lab, both checks; no Sources row.
  assert.deepEqual([...html.matchAll(/<a href="#(its09-[^"]+)" class="munified-row/g)].map((m) => m[1]), [
    // The rail groups by phase: both checks are Learn It rows, so they follow the readings.
    'its09-lessons', 'its09-check-security', 'its09-check-escalation', 'its09-lab-11-1', 'its09-lab-11-2', 'its09-prove-it',
  ]);
  assert.match(railRow(html, 'its09-lessons').text, /Readings/);
  assert.match(railRow(html, 'its09-lab-11-1').text, /Lab 11\.1 · Guided Lab/);
  assert.match(railRow(html, 'its09-lab-11-2').text, /Lab 11\.2 · Practice tickets/);
  assert.match(railRow(html, 'its09-prove-it').text, /Assessment Lab/);
  assert.match(railRow(html, 'its09-check-security').text, /Security check/);
  assert.match(railRow(html, 'its09-check-escalation').text, /Escalation check/);
  assert.doesNotMatch(html, /href="#its09-sources"|href="#its09-cardsort"/);
  // Both checks and the practice lab are never locked.
  ['its09-check-security', 'its09-check-escalation', 'its09-lab-11-2', 'its09-prove-it', 'its09-lab-11-1'].forEach((id) => assert.equal(railRow(html, id).locked, false, `${id} is not locked`));

  // Lab 11.1 is Practice It: a saved walkthrough shows Complete, no review wait.
  const saved = hdUser({ [GUIDED]: submitted() });
  fresh(saved);
  const line = statusLine(page().view(saved, HD), GUIDED);
  assert.match(line, /^Lab 11\.1: Complete/);
  assert.doesNotMatch(line, /waiting for instructor review/, `Lab 11.1 doesn't wait for review (${line})`);
}

/* --------------------------------------------------------------- checks */

const shownOrder = (html, checkId, q) => [...html.matchAll(new RegExp(`data-its09-answer data-check="${checkId}" data-q="${q}" data-choice="(\\d)"`, 'g'))].map((m) => Number(m[1]));
const shownLetters = (html, checkId, q) => [...html.matchAll(new RegExp(`data-its09-answer data-check="${checkId}" data-q="${q}"[^>]*><span>([A-D])</span>`, 'g'))].map((m) => m[1]);

function testCheckContent() {
  const all = checks();
  assert.deepEqual(Object.keys(all), ['security', 'escalation']);
  assert.equal(all.security.questions.length, 8, 'Security: eight questions');
  assert.equal(all.escalation.questions.length, 5, 'Escalation: five questions');
  assert.equal(all.security.title, 'Security check');
  assert.equal(all.escalation.title, 'Escalation check');
  assert.match(all.security.intro, /6 of your first answers/);
  assert.match(all.escalation.intro, /4 of your first answers/);
  assert.deepEqual(all.security.questions.map((q) => q.answer), [1, 1, 1, 2, 1, 1, 2, 1]);
  assert.deepEqual(all.escalation.questions.map((q) => q.answer), [2, 1, 1, 1, 1]);
  assert.deepEqual(all.security.questions.map((q) => q.choices[q.answer]), [
    'Deny every one, and that you’re reporting it to Security Operations now',
    'Report phishing, keep the message, and hand it to the SOC',
    'Tailgating',
    'Finance holds the payment and confirms by phone on the number already on file, and you report it to the SOC',
    'That you’re in your everyday account, and that you open it only in the mail inspector',
    'Stop them, explain you’ll never need it, and use the reset or remote-support flow if one is needed',
    'Don’t plug it in anywhere; put it in an envelope with where and when it was found, and give it to the SOC',
    'A new rule the person didn’t make, deleting every message from the bank',
  ]);
  for (const [id, check] of Object.entries(all)) {
    check.questions.forEach((q, i) => {
      assert.equal(q.choices.length, 4, `${id} ${i + 1}: four choices`);
      assert.equal(q.ifWrong[q.answer], null, `${id} ${i + 1}: no If wrong line on the answer`);
      q.choices.forEach((_, c) => { if (c !== q.answer) assert.ok(q.ifWrong[c], `${id} ${i + 1} choice ${c}: an If wrong line`); });
      assert.ok(q.why, `${id} ${i + 1}: a Why line`);
      // The letters move with the shuffle, so no line names one.
      [q.why, ...q.ifWrong].forEach((line) => { if (line) assert.doesNotMatch(line, /\b[A-D]\)|\(\*?[A-D]\*?\)|\*[A-D]\*/, `${id} ${i + 1}: no letter in "${line}"`); });
    });
    assert.doesNotMatch(JSON.stringify(check), BANNED, `${id}: no banned word`);
    assert.doesNotMatch(JSON.stringify(check), PLAN_ID, `${id}: no plan id`);
  }
  // Both checks sit after Reading 5, in order, before the labs.
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  const at = (needle) => html.indexOf(needle);
  assert.ok(at('<h4>Reading 5 · ') < at('id="its09-check-security"') && at('id="its09-check-security"') < at('id="its09-check-escalation"'), 'Security check after Reading 5, then Escalation');
  assert.ok(at('id="its09-check-escalation"') < at('id="its09-lab-11-1"'), 'both checks before the labs');
  assert.ok(!readingCard(html, 5).includes('its09-check-'), 'a check sits outside its reading card');
}

// Options are shuffled on each attempt. Each student gets their own order, the
// same on every redraw, and a new one after Start again.
function testChoicesShuffled() {
  const all = checks();
  const names = ['m11order1', 'm11order2', 'm11order3', 'm11order4', 'm11order5'];
  const orders = {};
  for (const name of names) {
    const user = hdUser({}, name);
    fresh(user);
    const html = page().view(user, HD);
    orders[name] = {};
    for (const [id, check] of Object.entries(all)) {
      orders[name][id] = check.questions.map((_, q) => shownOrder(html, id, q));
      check.questions.forEach((_, q) => {
        assert.deepEqual([...orders[name][id][q]].sort(), [0, 1, 2, 3], `${name} ${id} ${q + 1}: every choice once`);
        assert.deepEqual(shownLetters(html, id, q), ['A', 'B', 'C', 'D'], 'letters follow the place shown');
      });
    }
    const again = page().view(user, HD);
    for (const [id, check] of Object.entries(all)) check.questions.forEach((_, q) => assert.deepEqual(shownOrder(again, id, q), orders[name][id][q], `${name} ${id} ${q + 1}: stable`));
  }
  assert.notDeepEqual(orders.m11order1, orders.m11order2, 'two students see different orders');
  const places = new Set();
  names.forEach((name) => Object.entries(all).forEach(([id, check]) => check.questions.forEach((question, q) => places.add(orders[name][id][q].indexOf(question.answer)))));
  assert.equal(places.size, 4, 'the right answer lands in every place');
  const user = hdUser({}, 'm11order1');
  fresh(user);
  page().view(user, HD);
  run('its09Answer')('escalation', 0, all.escalation.questions[0].answer);
  run('its09ResetCheck')('escalation');
  const retake = page().view(user, HD);
  assert.notDeepEqual(all.escalation.questions.map((_, q) => shownOrder(retake, 'escalation', q)), orders.m11order1.escalation, 'a retake reshuffles');
  assert.deepEqual(all.security.questions.map((_, q) => shownOrder(retake, 'security', q)), orders.m11order1.security, 'the other check keeps its order');
  assert.doesNotMatch(checkBlock(retake, 'escalation'), /Correct\.|Not quite\./, 'Start again clears the picks');
}

function testChecksCompleteAtSeventyPercent() {
  const all = checks();
  const answer = run('its09Answer');
  const wrong = (q) => (q.answer + 1) % q.choices.length;
  const saved = (user) => LabRuntime.load(STATE_ID, user, {});
  // The pass mark is 70% in whole numbers: 6 of 8 and 4 of 5.
  assert.deepEqual([run(`its09CheckNeeded('security')`), run(`its09CheckNeeded('escalation')`), run('ITS09_CHECK_PASS_TENTHS')], [6, 4, 7]);

  // A wrong first pick shows its If wrong line only, never the Why.
  let user = hdUser();
  fresh(user);
  page().view(user, HD);
  const q0 = all.security.questions[0];
  answer('security', 0, wrong(q0));
  let block = checkBlock(page().view(user, HD), 'security');
  assert.ok(block.includes(esc(q0.ifWrong[wrong(q0)])));
  assert.equal(q0.ifWrong.filter((line) => line && block.includes(esc(line))).length, 1);
  assert.ok(!block.includes(esc(q0.why)));
  assert.match(block, /Not quite\./);
  assert.doesNotMatch(block, /is-answer/, 'nothing marks the right answer');
  assert.match(block, /data-its09-check-reset="security"/, 'Start again is offered once a question is answered');
  answer('security', 0, q0.answer);
  assert.ok(checkBlock(page().view(user, HD), 'security').includes(esc(q0.why)), 'the right pick shows the Why');

  // Security: 6 of 8 first picks right (questions 1 and 2 wrong first) completes
  // it, saves only its own flag and time, and ticks only its rail row.
  answer('security', 1, wrong(all.security.questions[1]));
  all.security.questions.forEach((q, i) => answer('security', i, q.answer));
  let state = saved(user);
  assert.equal(state.securityCheckCompleted, true, '6 of 8 is a pass');
  assert.ok(state.securityCheckCompletedAt);
  assert.notEqual(state.escalationCheckCompleted, true, 'the Escalation check is still open');
  assert.deepEqual(Object.keys(state).filter((k) => /answer|pick/i.test(k)), [], 'no answers saved');
  assert.deepEqual([state.score, state.bestScore], [0, 0], 'no score saved (the runtime’s own fields stay 0)');
  let html = page().view(user, HD);
  assert.match(checkBlock(html, 'security'), /Security check complete/);
  assert.equal(railRow(html, 'its09-check-security').ticked, true);
  assert.equal(railRow(html, 'its09-check-escalation').ticked, false);

  // Escalation: 4 of 5 completes it.
  answer('escalation', 0, wrong(all.escalation.questions[0]));
  all.escalation.questions.forEach((q, i) => answer('escalation', i, q.answer));
  state = saved(user);
  assert.equal(state.escalationCheckCompleted, true, '4 of 5 is a pass');
  assert.ok(state.escalationCheckCompletedAt);
  html = page().view(user, HD);
  assert.match(checkBlock(html, 'escalation'), /Escalation check complete/);
  assert.equal(railRow(html, 'its09-check-escalation').ticked, true);
  assert.equal(inserts().length, 0, 'the checks save no lab attempt');

  // Another student: 5 of 8 (62.5%) and 3 of 5 (60%) are retakes, nothing saved.
  user = hdUser({}, 'm11page2');
  fresh(user);
  html = page().view(user, HD);
  assert.doesNotMatch(html, /Not quite\.|Correct\./, 'another student starts fresh');
  [0, 1, 2].forEach((i) => answer('security', i, wrong(all.security.questions[i])));
  all.security.questions.forEach((q, i) => answer('security', i, q.answer));
  [0, 1].forEach((i) => answer('escalation', i, wrong(all.escalation.questions[i])));
  all.escalation.questions.forEach((q, i) => answer('escalation', i, q.answer));
  state = saved(user);
  assert.notEqual(state.securityCheckCompleted, true, '5 of 8 is not a pass');
  assert.notEqual(state.escalationCheckCompleted, true, '3 of 5 is not a pass');
  html = page().view(user, HD);
  assert.match(checkBlock(html, 'security'), /\d of 8 first answers right; you need 6\./);
  assert.match(checkBlock(html, 'escalation'), /\d of 5 first answers right; you need 4\./);
  assert.equal(railRow(html, 'its09-check-security').ticked, false);
  assert.equal(railRow(html, 'its09-check-escalation').ticked, false);
  // Start again clears the picks and a clean pass then completes it.
  run('its09ResetCheck')('security');
  assert.doesNotMatch(checkBlock(page().view(user, HD), 'security'), /first answers right|Not quite\./);
  all.security.questions.forEach((q, i) => answer('security', i, q.answer));
  assert.equal(saved(user).securityCheckCompleted, true, 'a clean retake completes it');
}

async function testCheckSaveThatFails() {
  const user = { ...hdUser({}, 'm11save'), remoteCaseState: {} };
  fresh(user);
  ctx.supabaseResponder = (call) => (call.op === 'select' ? { data: { case_state: {} }, error: null } : { data: null, error: { message: 'write failed' } });
  page().view(user, HD);
  checks().escalation.questions.forEach((q, i) => run('its09Answer')('escalation', i, q.answer));
  assert.equal(railRow(page().view(user, HD), 'its09-check-escalation').ticked, true, 'ticked at once');
  await quiet(flush);
  let html = page().view(user, HD);
  assert.match(checkBlock(html, 'escalation'), /Your result didn’t save\. Try again\./);
  assert.match(html, /data-its09-check-retry="escalation"/);
  assert.equal(railRow(html, 'its09-check-escalation').ticked, false, 'the tick comes off');
  assert.notEqual(LabRuntime.load(STATE_ID, user, {}).escalationCheckCompleted, true);
  ctx.supabaseResponder = (call) => (call.op === 'select' ? { data: { case_state: {} }, error: null } : { data: [{ module_key: 'its-09' }], error: null });
  run('its09RetryCheckSave')('escalation');
  await flush();
  html = page().view(user, HD);
  assert.doesNotMatch(html, /didn’t save/);
  assert.match(checkBlock(html, 'escalation'), /Escalation check complete \(/);
  const write = ctx.supabaseCalls.filter((c) => c.op === 'update' && c.payload && c.payload.case_state).pop();
  assert.equal(copy(write.payload.case_state[STATE_ID]).escalationCheckCompleted, true);
}

// A small stand-in for the page, so focus can be followed: the check block, its
// footer and status line, the Start again button and one answer button. Writing
// the block's outerHTML (a redraw) removes the answer button, as a real one does.
function fakePage(checkId) {
  const original = ctx.document;
  const status = { focused: false, focus() { status.focused = true; } };
  const answer = { removed: false };
  const reset = { disabled: true };
  const footer = { contains: (el) => el === status || el === reset };
  const block = { set outerHTML(html) { answer.removed = true; } };
  const selectors = {
    [`.its09-shell [data-its09-check="${checkId}"]`]: block,
    [`.its09-shell [data-its09-check-footer="${checkId}"]`]: footer,
    [`.its09-shell [data-its09-check-footer="${checkId}"] .its01-check-status`]: status,
    [`.its09-shell [data-its09-check-reset="${checkId}"]`]: reset,
  };
  const fake = new Proxy({
    activeElement: answer,
    querySelector: (selector) => (selector in selectors ? selectors[selector] : original.querySelector(selector)),
    contains: (el) => !(el && el.removed),
  }, { get: (t, p) => (p in t ? t[p] : original[p]) });
  ctx.document = fake;
  return { status, answer, reset, restore() { ctx.document = original; } };
}

// A failed save redraws the check. A focused answer button the redraw removed
// sends focus to the status line; Start again is off while the save is on its
// way (so a failed save can still offer Try again) and works once it settles.
async function testCheckFocusAndStartAgainWhileSaving() {
  const user = { ...hdUser({}, 'm11focus'), remoteCaseState: {} };
  fresh(user);
  page().view(user, HD);
  const dom = fakePage('security');
  try {
    ctx.supabaseResponder = (call) => (call.op === 'select' ? { data: { case_state: {} }, error: null } : { data: null, error: { message: 'write failed' } });
    checks().security.questions.forEach((q, i) => run('its09Answer')('security', i, q.answer));
    assert.equal(run('its09CheckSaving.security'), true, 'the save is on its way');
    assert.match(run('its09CheckFooter')('security'), /data-its09-check-reset="security" disabled/, 'Start again is off');
    run('its09ResetCheck')('security');
    assert.equal(Object.keys(copy(run('its09CheckAnswers.security'))).length, checks().security.questions.length, 'Start again did nothing: the answers are kept');
    await quiet(flush);
    assert.equal(run('its09CheckSaving.security'), false, 'the save has settled');
    assert.equal(run('its09CheckSaveFailed.security'), true, 'the failed save offers Try again');
    assert.equal(dom.answer.removed, true, 'the redraw removed the answer button');
    assert.equal(dom.status.focused, true, 'focus went to the status line');
    assert.doesNotMatch(run('its09CheckFooter')('security'), /data-its09-check-reset="security" disabled/);
    run('its09ResetCheck')('security');
    assert.equal(Object.keys(copy(run('its09CheckAnswers.security'))).length, 0, 'Start again works after the save settled');
  } finally { dom.restore(); }

  // A save that lands also gives Start again back, without a redraw.
  const ok = { ...hdUser({}, 'm11focus2'), remoteCaseState: {} };
  fresh(ok);
  page().view(ok, HD);
  const dom2 = fakePage('escalation');
  try {
    ctx.supabaseResponder = (call) => (call.op === 'select' ? { data: { case_state: {} }, error: null } : { data: [{ module_key: 'its-09' }], error: null });
    checks().escalation.questions.forEach((q, i) => run('its09Answer')('escalation', i, q.answer));
    assert.equal(run('its09CheckSaving.escalation'), true);
    await quiet(flush);
    assert.equal(run('its09CheckSaving.escalation'), false);
    assert.equal(dom2.reset.disabled, false, 'Start again is back');
    assert.equal(dom2.status.focused, false, 'a saved check does not move focus');
  } finally { dom2.restore(); }
}

/* ---------------------------------------------------------- Lab 11.1 save */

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

  // Finished work: one Lab 11.1 attempt.
  user = hdUser();
  fresh(user);
  page().view(user, HD);
  catcher = replyCatcher();
  await page().onMessage(coachMessage(catcher.source, labWork()));
  assert.equal(inserts().length, 1, 'only Lab 11.1');
  const row = copy(inserts(GUIDED)[0].payload);
  assert.deepEqual([row.score, row.track_code], [null, 'HDESK']);
  assert.ok(['complete', 'submitted'].includes(row.state), `a saved state (${row.state})`);
  assert.deepEqual(row.result.work.tickets.map((t) => [t.id, t.status]), [['SEC-2135', 'Escalated'], ['SEC-2226', 'Escalated'], ['HD-2232', 'Resolved']]);
  assert.deepEqual(row.result.work.tickets[0].notes.map((n) => n.text), [note.text], 'the work note is kept');
  assert.deepEqual(catcher.replies.map((r) => r.data.saved), [true]);
  const after = LabRuntime.load(STATE_ID, user, {});
  assert.deepEqual([after.consoleStarted, after.consoleCompleted], [true, true], 'the page records the walkthrough');
  const line = statusLine(page().view(user, HD), GUIDED);
  assert.match(line, /^Lab 11\.1: Complete/);
  assert.doesNotMatch(line, /waiting for instructor review/, 'Lab 11.1 is Practice It: no review wait');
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

// The coach's own end: the simulator's Lab 11.1 coach sends the nine records
// (the first three are the ones the page checks for) and returns to this page.
function testCoachSendsWhatThePageNeeds() {
  const coaches = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-coaches.js'), 'utf8');
  assert.match(coaches, /'hd-m09': \['SEC-2135', 'SEC-2226', 'HD-2232', 'HD-2233', 'HD-2234', 'HD-2235', 'HD-2236', 'HD-2237', 'HD-2238'\]/);
  assert.match(coaches, /itsPortalUrl\('#\/program\/it-support\/module\/11', 'hd-m09'\)/, 'Finish returns to Module 11’s page');
}

/* ---------------------------------------------------------- Lab 11.2 save */

const practiceMessage = (source, { student = studentOf(signedIn), tickets = TICKETS, origin = SIM, nonce = 'p-1', id = 'its-09' } = {}) => ({
  data: { type: 'mnt-practice-complete', id, nonce, student, tickets }, origin, source,
});

async function testPracticeSave() {
  // The page saves exactly the tickets the simulator's set reports as done.
  const simData = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-data.js'), 'utf8');
  const complete = /'its-09': \{ title:'Module 11 practice tickets',[^}]*?complete:\[([^\]]*)\]/.exec(simData);
  assert.ok(complete, 'the its-09 practice set');
  assert.deepEqual(complete[1].match(/(?:SEC|HD)-\d+/g), TICKETS);
  assert.deepEqual(copy(run('ITS09_PRACTICE_TICKETS')), TICKETS);

  let user = hdUser();
  fresh(user);
  page().view(user, HD);
  const { replies, source } = replyCatcher();
  await page().onMessage(practiceMessage(source));
  assert.equal(inserts().length, 1);
  const row = copy(inserts()[0].payload);
  assert.deepEqual([row.lab_key, row.state, row.score, row.track_code], [PRACTICE, 'complete', null, 'HDESK']);
  assert.deepEqual(row.result, { source: 'mnt-practice-complete', practiceSet: 'its-09', tickets: TICKETS }, 'completion and ticket ids only');
  assert.deepEqual(replies, [{ data: { type: 'mnt-practice-received', id: 'its-09', nonce: 'p-1', saved: true }, origin: SIM }]);
  const html = page().view(user, HD);
  assert.equal(statusLine(html, PRACTICE), `Lab 11.2: Complete · ${DAY}`);
  assert.equal(railRow(html, 'its09-lab-11-2').ticked, true);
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
  ctx.supabaseResponder = (call) => (call.table === 'lab_attempts' && call.op === 'select' ? { data: [{ completed_at: '2026-11-26T15:00:00Z', reviewed_at: null, redo_requested: false, superseded_at: null }], error: null } : { data: null, error: null });
  const known = replyCatcher();
  await page().onMessage(practiceMessage(known.source));
  assert.equal(inserts().length, 0);
  assert.deepEqual(known.replies.map((r) => r.data.saved), [true]);

  // Refused: wrong tickets, another student, signed out.
  for (const [name, fields, reason, setup] of [
    ['four of the five', { tickets: TICKETS.slice(0, 4) }, 'incomplete'],
    ['two of the five', { tickets: TICKETS.slice(0, 2) }, 'incomplete'],
    ['an extra ticket', { tickets: [...TICKETS, 'HD-2246'] }, 'incomplete'],
    ['one repeated', { tickets: ['SEC-2227', 'SEC-2228', 'SEC-2231', 'HD-2239', 'HD-2239'] }, 'incomplete'],
    ['a set ticket that is not a parent', { tickets: ['SEC-2227', 'SEC-2228', 'SEC-2231', 'HD-2239', 'HD-2240'] }, 'incomplete'],
    ['Lab 11.1’s tickets instead', { tickets: LAB1_TICKETS }, 'incomplete'],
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

// The Prove It is open (ITS09_PROVE_OPEN is true; the full submit is covered by
// tests/hdesk-m11-prove.test.js). Its message wiring: its09OnMessage hands every
// message to the shared itsProveReceiveMessage. What this test asserts here:
//   1. A Prove It submit message never reaches the Lab 11.1 or Lab 11.2
//      handlers: no reply and no lab_attempts insert from them.
//   2. Through the page's full onMessage, a Prove It submit with no usable work
//      (the {} the shared handler refuses) saves no lab_attempts row at all,
//      for any lab key, and the Prove It's own handler answers "not saved".
// It does NOT assert that a Prove It submit with valid work is refused while the
// card is closed: the shared handler would save it (see the report).
async function testProveMessagesIgnored() {
  const user = hdUser();
  fresh(user);
  page().view(user, HD);
  assert.equal(run('ITS09_PROVE_OPEN'), true, 'the Prove It is open');
  const catcher = replyCatcher();
  const event = { data: { type: 'mnt-prove-submit', id: 'its-09', nonce: 'prove-nonce-0001', student: studentOf(user), work: {} }, origin: SIM, source: catcher.source };
  await run('its09ReceivePracticeCompletion')(event);
  await run('its09ReceiveCoachCompletion')(event);
  assert.equal(inserts().length, 0, 'the Lab handlers save nothing');
  assert.equal(catcher.replies.length, 0, 'and send no reply');
  // Through the page's own onMessage: the Prove It handler answers, saves nothing.
  const viaPage = replyCatcher();
  await quiet(() => page().onMessage({ ...event, source: viaPage.source }));
  // The page does not await the Prove It handler: wait for its reply.
  await quiet(flush);
  assert.equal(viaPage.replies.length, 1, 'exactly one reply');
  assert.equal(viaPage.replies[0].data.nonce, 'prove-nonce-0001', 'the reply carries the same nonce');
  assert.equal(viaPage.replies[0].data.saved, false, 'and says nothing was saved');
  assert.equal(inserts().length, 0, 'no lab attempt of any key from an empty Prove It submit');
  assert.ok(viaPage.replies.every((r) => r.data.saved === false), 'nothing is reported saved');
  assert.ok(viaPage.replies.every((r) => r.data.type !== 'mnt-practice-received'), 'no Lab 11.2 reply');
}

/* ------------------------------------------------------ instructor sheets */

function testInstructorSheets() {
  const sheet = run('AdminSubmissionSheet');
  assert.ok(sheet.has({ lab_key: GUIDED }), 'Lab 11.1 has a sheet');
  assert.ok(sheet.has({ lab_key: PRACTICE }), 'Lab 11.2 has a sheet');
  const base = { track_code: 'HDESK', student_id: 'synthetic', score: null, pass_threshold: 70, completed_at: '2026-11-26T15:00:00Z' };
  // Lab 11.2 is registered as a completion record only.
  const html = sheet.render({ ...base, id: 'm11p-1', lab_key: PRACTICE, result: { source: 'mnt-practice-complete', practiceSet: 'its-09', tickets: TICKETS } });
  assert.match(html, /Module 11 · Lab 11\.2 · Practice tickets \(not graded\)/);
  assert.match(html, /SEC-2227, SEC-2228, SEC-2231, HD-2239, HD-2245/);
  assert.match(html, /No: Practice It, no score and no answers saved/);
  assert.equal(copy(run('adminGradingLabMeta')({ lab_key: PRACTICE, track_code: 'HDESK' })).kind, 'PRACTICE IT');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: PRACTICE, track_code: 'HDESK' }), false, 'Lab 11.2 is never in the review queue');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: GUIDED, track_code: 'HDESK' }), false, 'Lab 11.1 is Practice It since the Prove It moved the gate');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: PROVE, track_code: 'HDESK' }), true, 'the Prove It is too');
  const guided = sheet.render({ ...base, score: 82, id: 'm11g-1', lab_key: GUIDED, result: { source: 'mnt-coach-complete', work: { version: 1, tickets: [] } } });
  assert.match(guided, /Module 11 · Report it, lock it, run the major incident/);
  // The titles for all three lab keys.
  const titles = fs.readFileSync(path.join(ROOT, 'portal/admin-sheets/hdesk.js'), 'utf8');
  [GUIDED, PRACTICE, PROVE].forEach((key) => assert.match(titles, new RegExp(`'${key}': 'Module 11 · `), `${key} has a title`));
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin/ci-check.sh'), 'utf8'), /^node tests\/hdesk-m11-page\.test\.js$/m);
}

/* -------------------------------------------------------------------- run */

(async () => {
  const tests = [testCatalogue, testPageContent, testMfaAndInboxRuleCauseStaysInTheReadings, testDiagramsFit, testLabCardsAndRail, testCheckContent, testChoicesShuffled, testChecksCompleteAtSeventyPercent, testCheckSaveThatFails, testCheckFocusAndStartAgainWhileSaving, testLab1CompleteRule, testGuidedLabSave, testCoachSendsWhatThePageNeeds, testPracticeSave, testProveMessagesIgnored, testInstructorSheets, testCiRunsThisFile];
  for (const test of tests) await test();
  console.log(`hdesk-m11-page: ${tests.length} tests passed`);
})().catch((error) => { console.error(error); process.exit(1); });
