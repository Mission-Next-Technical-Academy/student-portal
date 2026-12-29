// Help Desk Module 1: Start Here (Program Orientation), on the shared Learn It
// engine (portal/it-support-module-01.js and it-support-module-01-player.js).
// Updated 2026-12-17.
//
//   - Start Here is the filed lesson ITS01_LESSONS[0], shown as nine pages. Every
//     one of its 28 blocks is on exactly one page; blocks 5 and 7 are page titles.
//   - Page 6 holds the Acceptable Use Policy: three parts to open, then a box.
//     The acknowledgement is saved with its version and time, and shows only
//     after the account confirms it. A failed save puts the earlier values back.
//   - Page 9 is the orientation check: six questions, all answered, then Submit.
//     Complete when all six first answers are right, and only after the save lands.
//   - Until both are done, every other step is locked (Module Home, a direct
//     link, Back). Staff are never locked. Neither task records a lab attempt.
//   - Lessons 1.1 to 1.3 keep their diagrams and words.
//
// The portal runs in tests/portal-vm.js. Synthetic data only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
run("var M1 = HdeskLearn.get('its-01')");
ctx.render = () => {};

const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const page = () => run("MODULE_LABS['it-support/1']");
const STATE_ID = 'its01-lms-validation-v1';
const VERSION = '2026-11-15';
const plain = (value) => JSON.parse(JSON.stringify(value));
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, '’').replace(/&quot;/g, '"').replace(/\s+/g, ' ');
const esc = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function hdUser(extra = {}) {
  return {
    userId: '7d1e2f3a-1111-4222-8333-944455556666',
    email: 'hdesk-m01@test.invalid',
    trackCode: 'HDESK',
    enrollments: [{ programSlug: 'it-support', status: 'active', accessMode: 'full' }],
    remoteModuleProgress: {}, remoteVerifiedModuleProgress: {}, remoteModuleDetail: {},
    latestLabAttemptByKey: {}, openLabRedoFeedbackByLabKey: {}, openLabRedosByModuleKey: {},
    remoteCaseState: {},
    ...extra,
  };
}
const startDone = { aupReadVersion: VERSION, aupAcknowledged: true, aupVersion: VERSION, aupAcknowledgedAt: '2026-12-01T10:00:00Z', orientationCheckCompleted: true, orientationCheckCompletedAt: '2026-12-01T10:05:00Z' };
const withState = (state, extra = {}) => hdUser({ remoteCaseState: { 'its-01': { [STATE_ID]: state } }, ...extra });

// A new browser: no storage, no page memory.
function fresh(user, responder = () => ({ data: null, error: null })) {
  ctx.supabaseCalls.length = 0;
  ctx.supabaseResponder = responder;
  ctx.localStorage.clear();
  // loadedFor = null: this tab loads the student again, as after a sign-in.
  run("itsReadingsSaving.clear(); itsReadingsFailed.clear(); M1.reset(); M1.ui = {}; M1.screen = null; M1.player = null; M1.loadedFor = null; its01Progress.userId = null; its01Progress.status = 'idle'");
  page().view(user, HD);
}
const calls = (table, op) => ctx.supabaseCalls.filter((c) => c.table === table && (!op || c.op === op));
async function flush() {
  LabRuntime.flushAllCaseStateWrites();
  for (let i = 0; i < 8; i += 1) await settle();
}
async function quiet(fn) {
  const original = ctx.console.error;
  ctx.console.error = () => {};
  try { return await fn(); } finally { ctx.console.error = original; }
}
// The Module 1 state this browser last sent to the account.
function savedState() {
  const writes = calls('module_progress').filter((c) => c.payload && c.payload.case_state && c.payload.case_state[STATE_ID]);
  return writes.length ? plain(writes[writes.length - 1].payload.case_state[STATE_ID]) : null;
}
const failingWrites = (call) => (call.table === 'module_progress' && ['insert', 'update'].includes(call.op)
  ? { data: null, error: { message: 'offline' } } : { data: null, error: null });

const player = run('ITS01_PLAYER');
const lessons = run('ITS01_LESSONS');
const open = (reading, index = 0) => run(`M1.player = { reading: ${JSON.stringify(reading)}, page: ${index} }`);
const draw = (user) => page().view(user, HD);
const pageHtml = (user, reading, index) => { open(reading, index); return draw(user); };
const stateOf = () => plain(run('its01State'));
const homeRow = (html, target) => {
  const match = new RegExp(`<a class="hdl-row is-(\\w+)" href="[^"]*" data-hdl-go="${target}">([\\s\\S]*?)</a>`).exec(html);
  assert.ok(match, `a Module Home row for ${target}`);
  return { look: match[1], text: text(match[2]).trim() };
};
// One click on the page's own controls, as its01PageClick sees it.
function click(attribute, dataset = {}, attributes = {}) {
  const element = { dataset, disabled: false, getAttribute: (name) => (name in attributes ? attributes[name] : null) };
  let prevented = false;
  run('its01PageClick')({ target: { closest: (selector) => (selector === `[${attribute}]` ? element : null) }, preventDefault() { prevented = true; } });
  return prevented;
}
const openPart = (index) => click('data-its01-aup-part', { its01AupPart: String(index) });
// The box as drawn: aria-disabled when it is locked, saving or saved.
const tick = () => {
  const html = page().view(run('M1.user'), HD);
  const off = /id="its01-aup-checkbox"[^>]*aria-disabled="true"/.test(html);
  return click('data-its01-aup-ack', {}, off ? { 'aria-disabled': 'true' } : {});
};
const oc = (action, data = {}) => click('data-its01-oc', { its01Oc: action, ...data });
const answerOc = (question, choice) => oc('pick', { q: String(question), c: String(choice), k: `oc:${question}.${choice}` });
const ocQuestions = plain(run('ITS01_CHECKS.orientation.questions'));
const ocKey = ocQuestions.map((q) => q.answer);
const answerAllOc = (key = ocKey) => key.forEach((choice, q) => answerOc(q, choice));

/* --------------------------------------------------------------- the data */

function testCoverage() {
  // Start Here is the filed lesson 0: 28 blocks, nine pages, every block once.
  const blocks = lessons[0].blocks;
  assert.equal(blocks.length, 28);
  assert.equal(player.start.length, 9);
  const titled = new Set([5, 7]);
  const shown = player.start.flatMap((p) => p.at);
  assert.deepEqual([...shown, ...titled].sort((a, b) => a - b), plain(blocks.map((_, i) => i)), 'every block once (5 and 7 are page titles)');
  assert.equal(blocks[5].h5 || blocks[5].h, 'Technology Setup');
  assert.equal(blocks[7].h5 || blocks[7].h, 'Acceptable Use Policy');
  assert.deepEqual(plain(player.start.map((p) => p.title)), ['How This Program Runs', 'Find Your Way Around the LMS', 'Technology Setup', 'Getting Help', 'Chain of Command', 'Acceptable Use Policy', 'Attendance, Integrity and AI Tools', 'Grades, Records and Your Calendar', 'Orientation Check']);
  // Pages 1 to 5, 7 and 8 have a check with 3 options; page 6 (the AUP) and 9 (the orientation check) have none.
  player.start.forEach((p, i) => {
    const questions = [p.check, ...(p.more || [])].filter(Boolean);
    assert.equal(questions.length > 0, ![5, 8].includes(i), `page ${i + 1}: Check Your Understanding only where the plan has one`);
    questions.forEach((check) => {
      assert.equal(check.options.length, 3, `"${check.q}" has 3 options`);
      assert.ok(check.options[check.answer], 'the answer is an option');
      check.options.forEach(([, line]) => assert.ok(line, 'every option has a feedback line'));
    });
    [...Object.keys(p.swap || {}), ...Object.keys(p.after || {})].forEach((at) => assert.ok(p.at.includes(Number(at)), `page ${i + 1}: a part sits on a block of its page`));
  });
  const parts = Object.keys(run('ITS01_PARTS')).concat(['aup', 'orientation']);
  player.start.forEach((p) => [...Object.values(p.swap || {}), ...Object.values(p.after || {}), ...(p.parts || [])].filter(Boolean).forEach((name) => assert.ok(parts.includes(name), `part ${name} exists`)));
  // Lessons 1.1 to 1.5 keep every block of their readings.
  [1, 2, 3, 4, 5].forEach((n) => {
    const { blocks: reading } = run('M1.reading')(n);
    assert.equal(player[n].flatMap((p) => p.at).join(), reading.map((_, i) => i).join(), `lesson 1.${n}: every block once, in order`);
  });
  // Saved keys never change.
  assert.deepEqual(plain(run('itsReadingNumbersIn')(lessons[1].blocks)), [1, 2, 3, 4, 5]);
}

function testStartHereWords() {
  const all = JSON.stringify(lessons[0].blocks);
  ['pay all tuition and fees in full',
    'Your score and your instructor’s feedback appear on the module’s card once your instructor has finalized them: open See your marked lab.',
    'Where your live session links come from (if you can’t find them, send your instructor a message).',
    'Office of Student Services', '(850) 974-5763 · info@mntacademy.com',
    '325 West Gaines Street, Suite 1414, Tallahassee, FL 32399-0400, toll-free (888) 224-6684',
    'Each Prove It allows 3 attempts; after a second fail, you meet with your instructor before trying again.',
    'Read the full policy below, then acknowledge it in the LMS.',
    'AI tools.', 'Your instructor gives you the cohort start and end dates',
    'Career Readiness Core (M360-101)', 'Attendance and Identity', 'Academic Integrity', 'Grades and Progress', 'Records, Privacy, Withdrawal and Refunds'].forEach((word) => assert.ok(all.includes(JSON.stringify(word).slice(1, -1)), `Start Here has "${word}"`));
  assert.doesNotMatch(all, /gradebook|Two Logins|sandbox|virtual machine|\bVM\b|lab login|lab-environment|five-step/i);
  assert.doesNotMatch(all, /to be confirmed/i);
  // This describes every module, and lesson counts differ, so it names no number (Megan, 2026-12-27).
  assert.match(all, /Learn It \(short lessons\)/);
  assert.doesNotMatch(all, /(three|five|\d) short lessons/i);
}

// Content recheck (2026-12-28): who HIPAA covers, caller checks, and AI that searches.
function testRecheckWording() {
  const all = JSON.stringify(lessons[1].blocks);
  ['HIPAA, a United States law for health care providers', 'The desk needs nothing more', 'Some AI tools can also search the web']
    .forEach((line) => assert.ok(all.includes(line), line));
}

/* ------------------------------------------------------------ the screens */

// Long paragraphs show as short ones, every word kept (2026-12-17): the AI tools
// rule on page 7 in four, and the grades text after its explorer on page 8 in two.
function testLongParagraphsSplit() {
  const u = withState(startDone);
  fresh(u);
  const flat = (t) => t.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
  const paras = (html) => [...html.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => text(m[1]).replace(/\s+/g, ' ').replace(/ ([:.,;?!])/g, '$1').trim());
  const ai = lessons[0].blocks.find((b) => /^\*\*AI tools/.test(b.p || '')).p;
  const page7 = paras(pageHtml(u, 'start', 6));
  const start = page7.findIndex((p) => p.startsWith('AI tools.'));
  assert.ok(start >= 0, 'page 7 shows the AI tools rule');
  assert.equal(page7.slice(start, start + 4).join(' '), flat(ai), 'in four paragraphs, every word');
  assert.ok(page7[start + 3].startsWith('Not sure?'));
  const page8 = paras(pageHtml(u, 'start', 7));
  const keep = page8.findIndex((p) => p.startsWith('Keep a cumulative grade'));
  assert.ok(keep >= 0 && page8[keep + 1].startsWith('Each Prove It allows 3 attempts'), 'standing, then Prove It attempts');
  run('M1.player = null');
}

function testPagesDraw() {
  const u = withState(startDone);
  fresh(u);
  player.start.forEach((p, i) => {
    const html = pageHtml(u, 'start', i);
    assert.match(html, new RegExp(`Page ${i + 1} of 9`));
    assert.match(html, /Module 1 · Start Here/, 'the eyebrow is Start Here, not a lesson number');
    assert.match(html, />Start Here · Program Orientation<\/h1>/);
    const words = text(html);
    assert.doesNotMatch(words, /undefined|\[object|\*\*|Reading \d|Learn It · Lesson/, `page ${i + 1}`);
    assert.equal(/Check Your Understanding/.test(html), ![5, 8].includes(i), `page ${i + 1}: check box`);
  });
  // Page 3's block 5 is its title; page 6's block 7 is its title.
  assert.match(pageHtml(u, 'start', 2), /Technology Setup/);
  assert.match(pageHtml(u, 'start', 5), /Acceptable Use Policy/);
  [1, 2, 3, 4, 5].forEach((n) => player[n].forEach((p, i) => {
    const html = pageHtml(u, n, i);
    assert.match(html, new RegExp(`Learn It · Lesson 1\\.${n}<`));
    assert.doesNotMatch(text(html), /undefined|\[object|Reading \d/);
  }));
  // Lesson titles are numbered from 1.1 now that Start Here is not a lesson.
  run('M1.player = null');
  assert.match(homeRow(draw(u), 'its01-reading-1').text, /^1\.1 · The Help Desk Role and Support Tiers/);
}

function testReadingsAndDiagrams() {
  const u = withState(startDone);
  fresh(u);
  const all = [1, 2, 3].flatMap((n) => player[n].map((p, i) => pageHtml(u, n, i))).join('');
  // Words behind a click (the example note, a pipeline step, the KB cards): open them too.
  run("M1.ui = { note: 'example', 'method-current': '2' }");
  let opened = pageHtml(u, 2, 2) + pageHtml(u, 2, 0);
  run("M1.ui = { kb: ['0', '1', '2', '3'] }");
  opened += pageHtml(u, 3, 2);
  run('M1.ui = {}');
  const words = text(all + opened);
  for (const phrase of ['How to write it down', 'Example note for the printer ticket', 'About priority in Module 1', 'Ticket states in Module 1', 'Triage in Module 1',
    'Every work note has three parts the next technician can use:', 'Reported: what the user said, in their words.',
    'Every company device has an asset tag', 'Escalating an issue is not failing.', 'Test: open the print queue. The job is stuck, so the theory is confirmed.',
    'and before you hand over or swap a device such as a loaner', 'If the user gives you an error code, search with the exact code']) {
    assert.ok(words.includes(phrase), `Learn It has "${phrase}"`);
  }
  assert.match(all, /<strong>Never ask for, type or write down a user’s password\.<\/strong>/, 'the password rule is emphasized');

  const diagrams = {
    tiers: { title: 'Escalating hands the ticket to the tier with the right access', words: ['User', 'reports it', 'Tier 1 (you)', 'Service Desk', 'Takes every new contact', 'Fixes known problems', 'Documents everything', 'escalates', 'Tier 2', 'Desktop Support', 'Hands-on hardware', 'Reimaging', 'Complex software', 'Tier 3', 'Systems teams', 'Servers', 'Network design', 'Security engineering', 'The ticket and its notes travel with it, so the user never re-explains'] },
    method: { title: 'One method for every problem: if a theory fails, loop back', words: ['Identify the problem', 'Ask what they see, when it started and what changed. Back up first.', 'Establish a theory of probable cause', 'Start with the simple and likely. Check the knowledge base (KB).', 'Test the theory', 'Confirmed: go on to plan the fix. Not confirmed: loop back.', 'Plan the fix', 'Ask who else it affects before you change anything.', 'Implement or escalate', 'Make the fix, or hand it to the tier that can, with your notes.', 'Verify', 'Confirm it works from the user’s side; prevent a repeat if you can.', 'Document', 'Write down what you found, did and confirmed.', 'Not confirmed: form a new theory or escalate'] },
    verify: { title: 'No verification, no account change', words: ['Caller asks for an account action', 'A reset, an unlock or an access change', 'Verify the caller (KB-0024)', 'Call back on the directory number, never a number the caller gives you', 'Confirm the employee ID', 'A name and department are not enough', 'Verified?', 'Verified: follow the KB article', 'Unlock the account, or guide them through the self-service password reset', 'You never ask for or see a password', 'Not verified: make no change', 'Category: Security › Suspicious request', 'Caller: Unverified', 'Assign to Security Operations (SOC)', 'Log their exact words, number and time'] },
  };
  assert.equal((all.match(/<figure /g) || []).length, 3, 'three diagrams');
  for (const [key, spec] of Object.entries(diagrams)) {
    assert.equal((all.match(new RegExp(`role="img" aria-label="${esc(spec.title)}"`, 'g')) || []).length, 2, `${key}: a wide and a phone drawing, named by the title`);
    const wordsDesc = run(`its01DiagramWords('${key}')`);
    for (const layout of ['wide', 'narrow']) {
      const svg = run(`ITS01_DIAGRAM_DRAW.${key}('${layout}')`);
      assert.doesNotMatch(svg, /fill="#|stroke="#|style=/, `${key}: colors come from the stylesheet, not the drawing`);
      const drawn = (svg.match(/<text[^>]*>([^<]*)<\/text>/g) || []).map((t) => t.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/^\s*•\s*/, '').trim()).join(' ').replace(/\s+/g, ' ');
      spec.words.forEach((word) => assert.ok(drawn.includes(word), `${key} ${layout}: "${word}" in the drawing`));
      if (layout === 'narrow') assert.match(svg, /viewBox="0 0 320 /, `${key}: the phone layout is 320 wide`);
    }
    spec.words.forEach((word) => assert.ok(wordsDesc.includes(word), `${key}: "${word}" in the screen-reader description`));
  }
}

/* ------------------------------------------------------------------ gates */

function testPageGates() {
  const u = withState({ aupReadVersion: VERSION });
  fresh(u);
  const forwardOff = (html) => /data-hdl-page="\d+" data-k="forward" disabled/.test(html);
  // Page 2 waits for all six "Find it" ticks as well as its check.
  open('start', 1);
  run('M1.pick')(0, player.start[1].check.answer);
  let html = draw(u);
  assert.ok(forwardOff(html), 'the check is right, but the six ticks are missing');
  run("M1.ui.find = ['0', '1', '2', '3', '4']");
  assert.ok(forwardOff(draw(u)), 'five of six is not enough');
  run("M1.ui.find = ['0', '1', '2', '3', '4', '5']");
  assert.ok(!forwardOff(draw(u)), 'all six ticks and the check open the next page');
  // Page 6 (the AUP) waits for the acknowledgement.
  open('start', 5);
  assert.ok(forwardOff(draw(u)), 'page 6 is closed until the policy is acknowledged');
}

/* ------------------------------------------------ Acceptable Use Policy */

async function testPolicyAcknowledgement() {
  const u = hdUser();
  fresh(u);
  let html = pageHtml(u, 'start', 5);
  assert.match(html, /id="its01-aup-checkbox"[^>]*aria-disabled="true"/, 'off until all three parts are open');
  assert.match(text(html), /Open all three parts first \(0 of 3 read\)\./);
  assert.match(text(html), /Updated Nov 15, 2026/);
  assert.equal(tick(), true, 'a click on the locked box is refused (default prevented)');
  assert.notEqual(stateOf().aupAcknowledged, true);

  openPart(0); openPart(1);
  assert.match(text(draw(u)), /\(2 of 3 read\)/);
  assert.notEqual(stateOf().aupReadVersion, VERSION, 'two parts are not the policy');
  openPart(2);
  assert.equal(stateOf().aupReadVersion, VERSION, 'the third part marks the policy read');
  html = draw(u);
  assert.doesNotMatch(html, /id="its01-aup-checkbox"[^>]*aria-disabled/, 'on once read');
  ['Use the simulator and course materials only for coursework.', 'Credentials: keep your LMS login to yourself.', 'Confidentiality: the people, company and data in the labs are fictional.'].forEach((line) => assert.ok(text(html).includes(line), line));

  // Ticking: Saving…, locked, and the check stays shut until the account confirms.
  assert.equal(tick(), false);
  html = draw(u);
  assert.match(text(html), /Saving…/);
  assert.equal(run('its01AupConfirmed()'), false, 'not confirmed while saving');
  assert.equal(run('its01StartDone()'), false);
  assert.doesNotMatch(text(html), /Acknowledged on/);
  await flush();
  html = draw(u);
  assert.match(text(html), /Acknowledged on [A-Z][a-z]{2} \d{1,2}, \d{4}\. The orientation check is now unlocked\./);
  assert.match(html, /id="its01-aup-checkbox"[^>]*checked[^>]*aria-disabled="true"/, 'stays ticked and cannot be unticked');
  const saved = savedState();
  assert.equal(saved.aupAcknowledged, true);
  assert.equal(saved.aupVersion, VERSION);
  assert.ok(!Number.isNaN(Date.parse(saved.aupAcknowledgedAt)), 'with the time');
  assert.equal(calls('lab_attempts').length, 0, 'no lab attempt: it is an orientation task');
  assert.equal(calls('storage:lab-evidence').length, 0);
  assert.equal(tick(), true, 'a saved box stays as it is');

  // Another browser after signing back in: only the account's copy exists.
  const again = withState(saved);
  fresh(again);
  html = pageHtml(again, 'start', 5);
  assert.match(html, /id="its01-aup-checkbox"[^>]*checked/);
  assert.match(text(html), /Acknowledged on/);
  assert.doesNotMatch(text(html), /saved to your account/i, 'the page never claims the account write finished');
}

async function testFailedAcknowledgementPutsEarlierValuesBack() {
  // Nothing was acknowledged before: the box comes off and says so.
  const u = hdUser();
  fresh(u, failingWrites);
  pageHtml(u, 'start', 5);
  openPart(0); openPart(1); openPart(2);
  await quiet(async () => { tick(); await flush(); });
  let html = draw(u);
  assert.match(text(html), /That didn’t save\. Try again\./);
  assert.notEqual(stateOf().aupAcknowledged, true, 'unticked');
  assert.equal(run('its01AupConfirmed()'), false);
  assert.doesNotMatch(html, /id="its01-aup-checkbox"[^>]*checked/);
  assert.doesNotMatch(text(html), /Acknowledged on/);
  // Try again: the box is open again, and this time the save lands.
  ctx.supabaseResponder = () => ({ data: null, error: null });
  tick();
  await flush();
  assert.equal(run('its01AupConfirmed()'), true);
  assert.doesNotMatch(text(draw(u)), /didn’t save/);

  // An older acknowledgement stays as it was after a failed save of the new one.
  const old = { aupReadVersion: '2026-11-10', aupAcknowledged: true, aupVersion: '2026-11-10', aupAcknowledgedAt: '2026-11-12T10:00:00Z' };
  const o = withState(old);
  fresh(o, failingWrites);
  pageHtml(o, 'start', 5);
  openPart(0); openPart(1); openPart(2);
  await quiet(async () => { tick(); await flush(); });
  assert.equal(stateOf().aupVersion, '2026-11-10', 'the earlier version is back');
  assert.equal(stateOf().aupAcknowledgedAt, '2026-11-12T10:00:00Z');
}

async function testEarlierAcknowledgementAsksAgain() {
  // Saved by the old validation lab page: no version.
  const u = withState({ aupScrolled: true, aupAcknowledged: true });
  fresh(u);
  let html = pageHtml(u, 'start', 5);
  assert.match(text(html), /The Acceptable Use Policy changed on Nov 15, 2026\. Read it again and acknowledge the new version\./);
  assert.match(html, /id="its01-aup-checkbox"[^>]*aria-disabled="true"/, 'reading the old text doesn’t count');
  // An acknowledgement of the 2026-11-10 text asks again too.
  const nov10 = withState({ aupAcknowledged: true, aupVersion: '2026-11-10', aupReadVersion: '2026-11-10', aupAcknowledgedAt: '2026-11-12T10:00:00Z' });
  fresh(nov10);
  html = pageHtml(nov10, 'start', 5);
  assert.match(text(html), /changed on Nov 15, 2026/);
  assert.match(html, /id="its01-aup-checkbox"[^>]*aria-disabled="true"/, 'the new text must be read first');
  openPart(0); openPart(1); openPart(2);
  tick();
  await flush();
  assert.equal(savedState().aupVersion, VERSION);
  assert.doesNotMatch(text(draw(nov10)), /changed on Nov 15, 2026/);
}

/* ------------------------------------------------------ orientation check */

function testOrientationData() {
  assert.equal(ocQuestions.length, 6);
  assert.deepEqual(ocKey, [1, 2, 2, 1, 2, 2], 'the plan’s answers: B, C, C, B, C, C');
  ocQuestions.forEach((q, i) => {
    assert.equal(q.choices.length, 4, `question ${i + 1}: four choices`);
    assert.equal(q.ifWrong.length, 4);
    q.ifWrong.forEach((line, c) => {
      if (c === q.answer) assert.equal(line, null, 'no "If wrong" line on the answer');
      else assert.ok(typeof line === 'string' && line.length > 10, `question ${i + 1}${'ABCD'[c]}: a reason`);
      if (c !== q.answer) assert.ok(!line.includes(q.choices[q.answer]), 'a wrong pick never names the right choice');
    });
  });
  assert.equal(run('ITS01_CHECK_PASS_TENTHS'), 7);
  // The Knowledge Check (step 1.6): the 8 and the 4.
  assert.equal(plain(run('ITS01_KNOWLEDGE_CHECK.questions.length')), 12);
  assert.equal(plain(run('ITS01_KNOWLEDGE_CHECK.title')), 'Knowledge Check');
  // Lesson numbers in the Why lines follow the new numbering (1.1 to 1.3).
  run('ITS01_KNOWLEDGE_CHECK.questions').forEach((q) => assert.doesNotMatch(q.why, /Lesson 1\.4/));
}

async function testOrientationCheckFlow() {
  const u = hdUser();
  fresh(u);
  // Locked until the policy is acknowledged.
  let html = pageHtml(u, 'start', 8);
  assert.match(text(html), /Checking your saved progress/, 'the account is asked before the lock shows');
  await flush();
  html = draw(u);
  assert.match(text(html), /Acknowledge the AUP to unlock this check \(page 6\)\./);
  assert.doesNotMatch(html, /data-its01-oc="pick"/, 'no answer to pick while locked');
  assert.match(text(html), /Answer without the assistance of AI\. No AI tools for this check\./);

  // Acknowledge the policy.
  openPart(0); openPart(1); openPart(2);
  tick();
  await flush();
  html = draw(u);
  assert.equal((html.match(/data-its01-oc="pick"/g) || []).length, 24, 'all six questions at once, four choices each');
  assert.match(html, /<button type="button" class="hdl-continue" data-its01-oc="submit" data-k="oc-submit" disabled>/, 'Submit waits for all six');
  assert.match(text(html), /Answer all six to submit\./);
  assert.doesNotMatch(text(html), /Right\.|Not quite\./, 'no feedback before Submit');
  // The order is shuffled per attempt, and every choice is there once.
  ocQuestions.forEach((q, i) => assert.equal((html.match(new RegExp(`data-q="${i}" data-c="\\d"`, 'g')) || []).length, 4));

  // Five right and one wrong, then Submit: a result, a reason, never the answer.
  answerAllOc([...ocKey.slice(0, 5), 0]);
  html = draw(u);
  assert.doesNotMatch(html, /data-its01-oc="submit" data-k="oc-submit" disabled/);
  oc('submit');
  html = draw(u);
  const words = text(html);
  assert.match(words, /5 of 6 right/);
  assert.ok(words.includes(ocQuestions[5].ifWrong[0]), 'the wrong pick’s own reason');
  assert.ok(!words.includes(ocQuestions[5].choices[ocQuestions[5].answer] + '.'), 'the right answer is not shown');
  assert.equal((words.match(/Right\./g) || []).length, 5);
  assert.notEqual(stateOf().orientationCheckCompleted, true);
  assert.equal(run('its01StartDone()'), false);
  assert.match(html, /data-its01-oc="retake"/);
  assert.doesNotMatch(words, /score|%/i, 'no percentage or score word');

  // Retake: a clean attempt; all six right; pass shows only after the save lands.
  oc('retake');
  html = draw(u);
  assert.doesNotMatch(text(html), /5 of 6 right/);
  answerAllOc();
  oc('submit');
  html = draw(u);
  assert.match(text(html), /Saving…/, 'not "complete" until the account confirms');
  assert.doesNotMatch(text(html), /CONGRATULATIONS/);
  assert.equal(run('its01StartDone()'), false);
  await flush();
  html = draw(u);
  assert.match(text(html), /CONGRATULATIONS! Orientation complete\./);
  assert.match(text(html), /Lesson 1\.1 is now unlocked\./);
  assert.equal(run('its01StartDone()'), true);
  const saved = savedState();
  assert.equal(saved.orientationCheckCompleted, true);
  assert.ok(!Number.isNaN(Date.parse(saved.orientationCheckCompletedAt)));
  assert.ok(!JSON.stringify(saved).match(/answers|picks/i), 'no answers saved');
  assert.equal(calls('lab_attempts').length, 0, 'no lab attempt');
  assert.equal(saved.score, 0, 'the runtime default; the page never sets a score');

  // After a reload, still complete, and it can be retaken.
  const again = withState(saved);
  fresh(again);
  html = pageHtml(again, 'start', 8);
  assert.match(text(html), /Orientation check complete \([A-Z][a-z]{2} \d{1,2}, \d{4}\)\./);
  assert.match(html, /data-its01-oc="retake"/);
  // A failed retake never unticks the saved completion.
  oc('retake');
  draw(again);
  answerAllOc([0, 0, 0, 0, 0, 0]);
  oc('submit');
  html = draw(again);
  assert.match(text(html), /0 of 6 right/);
  assert.equal(run('its01StartDone()'), true, 'still complete');
}

async function testOrientationCheckFailedSave() {
  const u = withState({ aupReadVersion: VERSION, aupAcknowledged: true, aupVersion: VERSION, aupAcknowledgedAt: '2026-12-01T10:00:00Z' });
  fresh(u, failingWrites);
  pageHtml(u, 'start', 8);
  answerAllOc();
  await quiet(async () => { oc('submit'); await flush(); });
  let html = draw(u);
  assert.match(text(html), /Your result didn’t save/);
  assert.match(html, /data-its01-oc="retry"/, 'Try Again');
  assert.doesNotMatch(text(html), /CONGRATULATIONS/);
  assert.equal(run('its01StartDone()'), false, 'a failed save is never complete');
  assert.equal((html.match(/aria-pressed="true"/g) || []).length, 6, 'the answers are kept');
  // Try Again, and this time the save lands.
  ctx.supabaseResponder = () => ({ data: null, error: null });
  oc('retry');
  await flush();
  html = draw(u);
  assert.match(text(html), /CONGRATULATIONS! Orientation complete\./);
  assert.equal(run('its01StartDone()'), true);
}

// A progress read that fails must not show the AUP lock to a student who
// already acknowledged (2026-12-18): it says so and offers Try Again, and the
// check opens only once the account itself says "acknowledged".
async function testFailedProgressReadShowsRetry() {
  const u = hdUser();
  const serverState = { aupReadVersion: VERSION, aupAcknowledged: true, aupVersion: VERSION, aupAcknowledgedAt: '2026-12-01T10:00:00Z' };
  const progressReads = () => calls('module_progress', 'select').length;
  fresh(u, (call) => (call.table === 'module_progress' ? { data: null, error: { message: 'timeout' } } : { data: null, error: null }));
  await quiet(async () => { pageHtml(u, 'start', 8); await flush(); });
  let html = draw(u);
  assert.match(text(html), /We couldn’t load your progress\. Try again\./);
  assert.doesNotMatch(text(html), /Acknowledge the AUP/, 'not the lock message');
  assert.match(html, /data-its01-oc="reload"/, 'a Try Again button');
  assert.doesNotMatch(html, /data-its01-oc="pick"/, 'never unlocked on a failed read');
  assert.equal(run('its01StartDone()'), false);
  const reads = progressReads();
  draw(u);
  await flush();
  assert.equal(progressReads(), reads, 'a redraw does not read again');

  // Try Again while still failing: asks again and still shows the retry.
  await quiet(async () => { oc('reload', { k: 'oc-reload' }); await flush(); });
  assert.ok(progressReads() > reads, 'Try Again reads again');
  assert.match(text(draw(u)), /We couldn’t load your progress/);

  // Try Again when the account answers: it says acknowledged, so the check opens.
  ctx.supabaseResponder = (call) => (call.table === 'module_progress' && call.op === 'select'
    ? { data: [{ case_state: { [STATE_ID]: serverState } }], error: null } : { data: null, error: null });
  oc('reload', { k: 'oc-reload' });
  await flush();
  // Before any full view: the page state itself now holds the account's copy.
  assert.equal(run('its01AupConfirmed()'), true, 'the account’s acknowledgement is taken in without a reload');
  html = draw(u);
  assert.equal((html.match(/data-its01-oc="pick"/g) || []).length, 24, 'the check is open');
  assert.doesNotMatch(text(html), /couldn’t load your progress|Acknowledge the AUP/);

  // An answered read with nothing acknowledged keeps the lock.
  const other = hdUser({ userId: '9f3a4b5c-3333-4444-8555-b66677778888', email: 'hdesk-m01c@test.invalid' });
  fresh(other, (call) => (call.table === 'module_progress' ? { data: [], error: null } : { data: null, error: null }));
  pageHtml(other, 'start', 8);
  await flush();
  html = draw(other);
  assert.match(text(html), /Acknowledge the AUP to unlock this check \(page 6\)\./);
  assert.doesNotMatch(html, /data-its01-oc="reload"|data-its01-oc="pick"/);
}

async function testSecondStudentSeesNoAnswers() {
  const first = withState({ aupReadVersion: VERSION, aupAcknowledged: true, aupVersion: VERSION });
  fresh(first);
  pageHtml(first, 'start', 8);
  answerOc(0, 0);
  assert.match(draw(first), /aria-pressed="true"/);
  const second = withState({ aupReadVersion: VERSION, aupAcknowledged: true, aupVersion: VERSION }, { userId: '8e2f3a4b-2222-4333-8444-a55566667777', email: 'hdesk-m01b@test.invalid' });
  const html = draw(second);
  assert.doesNotMatch(html, /aria-pressed="true"/, 'no answers from the first student');
}

/* ----------------------------------------------------------------- the lock */

function testLock() {
  const closed = (html, target) => assert.equal(homeRow(html, target).look, 'locked', `${target} is locked`);
  // A new student: only Start Here is open.
  const u = hdUser();
  fresh(u);
  let home = draw(u);
  const startRow = homeRow(home, 'its01-start');
  assert.notEqual(startRow.look, 'locked');
  assert.match(startRow.text, /^Start Here · Program Orientation/);
  ['its01-reading-1', 'its01-reading-2', 'its01-reading-3', 'its01-reading-4', 'its01-reading-5', 'its01-checks', 'its01-aplus-check', 'its01-lab-1-2', 'its01-practice-tickets', 'its01-prove-it'].forEach((target) => closed(home, target));
  assert.match(text(home), /Finish Start Here first: acknowledge the Acceptable Use Policy \(AUP\) and pass the orientation check\./);
  // Nothing opened yet: the Learn It group reads Not Started, not In Progress,
  // and keeps its "next" color (2026-12-20).
  assert.match(text(home), /Learn It 0 of 8 done Not Started/);
  assert.match(home, /<div class="hdl-group is-next">/);
  // The lab sections below Home say so too, and offer no launch link.
  assert.doesNotMatch(home, /data-its01-console-launch|data-its01-practice-launch/);
  assert.match(text(home), /Lab 1\.8 · Guided Lab/);
  assert.match(text(home), /Lab 1\.9 · Practice tickets/);
  // A direct link and a saved place land on Home, not on a locked lesson.
  open(1, 0);
  home = draw(u);
  assert.doesNotMatch(home, /Learn It · Lesson 1\.1</, 'a locked lesson does not open');
  run("M1.screen = 'check'");
  assert.doesNotMatch(draw(u), /Question 1 of 12/, 'a locked check does not open');
  run('M1.screen = null; M1.player = null');
  // Start Here itself opens.
  assert.match(pageHtml(u, 'start', 0), /Page 1 of 9/);

  // Finished: every step opens, but the Prove It still waits for its labs (2026-12-26).
  const done = withState(startDone);
  fresh(done);
  home = draw(done);
  ['its01-reading-1', 'its01-reading-4', 'its01-reading-5', 'its01-checks', 'its01-aplus-check', 'its01-lab-1-2', 'its01-practice-tickets'].forEach((target) => assert.notEqual(homeRow(home, target).look, 'locked', target));
  closed(home, 'its01-prove-it');
  assert.match(homeRow(home, 'its01-prove-it').text, /Finish Lab 1\.8 and Lab 1\.9 to unlock your Prove It\./);
  assert.equal(homeRow(home, 'its01-start').look, 'done');
  assert.match(home, /data-its01-console-launch/);
  assert.match(pageHtml(done, 1, 0), /Learn It · Lesson 1\.1</);

  // Only the AUP, or only the check, is not enough. An older policy is not enough.
  [{ aupReadVersion: VERSION, aupAcknowledged: true, aupVersion: VERSION },
    { orientationCheckCompleted: true },
    { ...startDone, aupVersion: '2026-11-10', aupReadVersion: '2026-11-10' }].forEach((state) => {
    const half = withState(state);
    fresh(half);
    closed(draw(half), 'its01-reading-1');
  });

  // Staff are never locked.
  const staff = hdUser({ isInstructor: true });
  fresh(staff);
  assert.notEqual(homeRow(draw(staff), 'its01-reading-1').look, 'locked');
  const admin = hdUser({ isAdmin: true });
  fresh(admin);
  assert.notEqual(homeRow(draw(admin), 'its01-prove-it').look, 'locked');
}

async function testUnlocksWithoutAReload() {
  const u = hdUser();
  fresh(u);
  assert.equal(homeRow(draw(u), 'its01-reading-1').look, 'locked');
  pageHtml(u, 'start', 5);
  openPart(0); openPart(1); openPart(2);
  tick();
  run('M1.player = null');
  assert.equal(homeRow(draw(u), 'its01-reading-1').look, 'locked', 'saving: still locked');
  await flush();
  pageHtml(u, 'start', 8);
  answerAllOc();
  oc('submit');
  await flush();
  run('M1.player = null');
  const home = draw(u);
  assert.notEqual(homeRow(home, 'its01-reading-1').look, 'locked', 'open at once, with no reload');
  assert.equal(homeRow(home, 'its01-start').look, 'done');
  assert.equal(calls('lab_attempts').length, 0);
}

// The labs moved from 1.5 and 1.6 to 1.8 and 1.9 (2026-12-27). An old number
// left in one place sends a student to the wrong step.
function testNoOldLabNumbers() {
  const root = path.join(__dirname, '..');
  ['portal/it-support-module-01.js', 'portal/it-support-module-01-player.js', 'portal/it-support-module-01-cards.js', 'portal/it-support-module-11.js', 'portal/data.js', 'portal/app.js', 'portal/admin-sheets/hdesk.js', 'ui/helpdesk.js', 'ui/coach.js', 'ui/helpdesk-data.js'].forEach((file) => {
    const stale = fs.readFileSync(path.join(root, file), 'utf8').split('\n')
      // The review sheet's dated history of which ticket each lab used stays as written.
      .filter((line) => !/^\s*\/\/.*HD-2101|^\s*\/\/ HD-2150 \(Lab 1\.5 from 2026-11-09\)/.test(line))
      // Old lab numbers, and the old numbers of the check and lab steps.
      .filter((line) => /Lab 1\.[1-7]\b|Knowledge Check 1\.[1-5]\b|1\.4 · Knowledge|1\.5 · Guided|1\.6 · Practice|1\.7 · Assessment/.test(line));
    assert.deepEqual(stale, [], file);
  });
}

function testStepNumbers() {
  const u = withState(startDone);
  fresh(u);
  const home = draw(u);
  const rows = [['its01-start', /^Start Here · Program Orientation/], ['its01-reading-1', /^1\.1 · The Help Desk Role and Support Tiers/], ['its01-reading-2', /^1\.2 · The Troubleshooting Method and Writing It Down/],
    ['its01-reading-3', /^1\.3 · Verifying Callers and Using the Knowledge Base/], ['its01-reading-4', /^1\.4 · Policies, Licenses and Regulated Data/], ['its01-reading-5', /^1\.5 · AI at the Help Desk/],
    ['its01-checks', /^1\.6 · Knowledge Check/], ['its01-aplus-check', /^1\.7 · A\+ Check/], ['its01-lab-1-2', /^1\.8 · Guided Lab/],
    ['its01-practice-tickets', /^1\.9 · Practice Tickets/], ['its01-prove-it', /^1\.10 · Assessment Lab/]];
  rows.forEach(([target, pattern]) => assert.match(homeRow(home, target).text, pattern));
  // The order on Home.
  assert.deepEqual(rows.map(([target]) => home.indexOf(`data-hdl-go="${target}"`)).every((at, i, list) => at > 0 && (i === 0 || at > list[i - 1])), true);
  assert.match(text(home), /By the end of this module you can explain what a Tier 1 technician does/);
  assert.match(text(home), /Learn It 1 of 8 done In Progress/, 'one step done: the group is In Progress');
  assert.match(text(home), /Software, Applications, and Endpoint Management/, 'module titles get the serial comma');
  assert.doesNotMatch(text(home), /Lab 1\.[1-7] ·/, 'no old lab numbers');
}

// Start Here is done: the done card says so and points to Lesson 1.1.
async function testDoneCard() {
  const u = withState(startDone);
  fresh(u);
  open('start', 8);
  const html = draw(u);
  assert.doesNotMatch(text(html), /All \d+ checks answered/, 'Start Here counts no checks');
  run('M1.player = null');
}

(async () => {
  const tests = [
    testCoverage, testStartHereWords, testLongParagraphsSplit, testPagesDraw, testReadingsAndDiagrams, testPageGates,
    testPolicyAcknowledgement, testFailedAcknowledgementPutsEarlierValuesBack, testEarlierAcknowledgementAsksAgain,
    testOrientationData, testOrientationCheckFlow, testOrientationCheckFailedSave, testFailedProgressReadShowsRetry, testSecondStudentSeesNoAnswers,
    testLock, testUnlocksWithoutAReload, testNoOldLabNumbers, testStepNumbers, testDoneCard,
    testRecheckWording,
  ];
  let failed = 0;
  for (const test of tests) {
    try {
      await test();
      console.log(`ok   ${test.name}`);
    } catch (err) {
      failed += 1;
      console.log(`FAIL ${test.name}\n     ${String(err && err.stack).split('\n').slice(0, 45).join('\n     ')}`);
    }
  }
  if (failed) {
    console.log(`${failed} of ${tests.length} failed`);
    process.exit(1);
  }
  console.log(`hdesk-m01-orientation: all ${tests.length} passed`);
})();
