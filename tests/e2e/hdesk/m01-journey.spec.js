// Help Desk Module 1 journey (added 2026-12-02). Source: QA docs "Help Desk Student" and
// "Help Desk Instructor", section A1. Runs on hosted staging after hdesk-reset.
//
// This file holds no answers. Every choice, typed text and expected score is read at run time
// from .e2e-private/answers/hdesk-m01.json (git-ignored: the repo is public).
//
// Order of the journey (the instructor steps are the hand-offs between student blocks):
//   1. student   A1.05-A1.125  tour, Learn It, Lab 1.1, Lab 1.2, first Prove It submit
//   2. instructor A1.02-A1.21  open the attempt and Return it
//   3. student   A1.127-A1.136 read the return, redo and resubmit
//   4. instructor A1.24-A1.32  open the second attempt and Approve it
//   3. student   A1.138-A1.146 read the pass, Module 2 opens, downloads
// Skipped on purpose: sign-in and sign-out steps (the fixtures handle them), steps marked
// "Not built", and student A1.01-A1.04 (they run on the sign-in page, which a saved session skips).
// Failed soft checks are named "ST A1.xx" (student doc) or "IN A1.xx" (instructor doc). The last
// test compares them with KNOWN_PORTAL_DIFFERENCES.
const { test, expect } = require('../helpers/fixtures');
const { loadLogins } = require('../helpers/staging');
const { loadAnswers } = require('../helpers/private');

test.describe.configure({ mode: 'serial' });
// A wrong locator must fail in seconds, not hang until the test timeout.
test.use({ actionTimeout: 20000, navigationTimeout: 30000 });

const A = loadAnswers('hdesk-m01');

// ---- soft checks -----------------------------------------------------------------------------
// A failed check here is NOT loosened or skipped: it is recorded with its step number and the
// last test of this file fails and lists every one. Playwright's own expect.soft would also
// fail the block it sits in, and in serial mode that skips every later hand-off block, so one
// portal difference in the student block would hide all the instructor-side results.
const mismatches = [];
function soft(actual, message) {
  const real = expect(actual, message);
  return new Proxy({}, {
    get: (_, matcher) => async (...args) => {
      try {
        await real[matcher](...args);
      } catch (err) {
        const detail = String(err.message || err).split('\n').filter((l) => /Expected|Received|Locator/.test(l)).slice(0, 3).join(' | ');
        mismatches.push(`${message}${detail ? ` -> ${detail}` : ''}`);
      }
    }
  });
}

// ---- helpers ---------------------------------------------------------------------------------
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const list = (v) => (Array.isArray(v) ? v : [v]);
const choiceName = (t) => new RegExp(`^[A-D]\\s+${esc(t)}$`);
// Visible matches only: the same text can also sit in hidden cards or closed panels.
// The simulator shows the signed-in student's own name where it stores 'Riley Morgan'. Set E2E_STUDENT_NAME
// to the test student's "First Last"; an account with no name on file still shows Riley Morgan.
const TECH_NAME = process.env.E2E_STUDENT_NAME || 'Riley Morgan';
const txt = (p, s) => p.getByText(s).filter({ visible: true }).first();
const shown = (p, s) => p.getByText(s).filter({ visible: true });
const btn = (p, name) => p.getByRole('button', { name });
// The grading sheet can exist twice in the page, once open and once not on screen. Instructor
// steps use only the copy that is on screen, so a hidden copy can never be filled or clicked.
const vis = (loc) => loc.filter({ visible: true });
const points = (p, name) => vis(p.getByLabel(`${name} points`, { exact: true }));
// A tab or a pill may be built as a button or as a tab; accept either.
const control = (p, name) => p.getByRole('tab', { name }).or(p.getByRole('button', { name })).first();
// A check ID is the step plus an optional short name, for example 'A1.141 status'. The text after
// "::" says what was checked. KNOWN_PORTAL_DIFFERENCES is keyed by the part before "::".
const ST = (id, loc, opts) => soft(loc, `ST ${id} :: ${loc}`).toBeVisible(opts);
const IN = (id, loc, opts) => soft(loc, `IN ${id} :: ${loc}`).toBeVisible(opts);
const MODULE_URL = './#/program/it-support/module/1';
const PROGRAM_URL = './#/program/it-support';
const TRACK_URL = './#/admin/track/HDESK';

async function seeAll(check, id, page, items) {
  for (const s of list(items)) await check(id, txt(page, s));
}

// Opens the knowledge-base result whose title matches, and checks that same result now offers
// Close. Each result is a plain block with no label, so the match is by position: the Nth
// "KB-nnnn · title" line belongs to the Nth Open/Close button.
async function openKbArticle(scope, id, title) {
  const titles = await shown(scope, /^KB-\d+ · /).allInnerTexts();
  const at = titles.findIndex((t) => t.includes(title));
  await soft(at >= 0, `ST ${id} kb-card :: a result card holds the article "${title}"`).toBe(true);
  if (at < 0) return;
  const toggles = btn(scope, /^(Open|Close)$/).filter({ visible: true });
  await soft(await toggles.count(), `ST ${id} kb-card :: one Open button per result`).toBe(titles.length);
  await toggles.nth(at).click();
  await soft(toggles.nth(at), `ST ${id} kb-close :: Close shows on the card of "${title}"`).toHaveText('Close');
}

// A quiz question is a role=group named by its prompt (portal/it-support-module-01.js).
async function answerQuiz(page, items, tag) {
  for (const it of items) {
    const id = it.id || tag;
    const group = page.getByRole('group', { name: it.q });
    const item = page.getByRole('listitem').filter({ has: group });
    await group.getByRole('button', { name: choiceName(it.wrong) }).click();
    await soft(item, `ST ${id} wrong pick`).toContainText('Not quite.');
    await soft(item, `ST ${id} wrong pick reason`).toContainText(it.wrongWhy);
    await group.getByRole('button', { name: choiceName(it.correct) }).click();
    await soft(item, `ST ${id} correct pick`).toContainText('Correct.');
    if (it.correctWhy) await soft(item, `ST ${id} correct reason`).toContainText(it.correctWhy);
  }
}
async function answerQuizRight(page, items, tag) {
  for (const it of items) {
    const group = page.getByRole('group', { name: it.q });
    await group.getByRole('button', { name: choiceName(it.correct) }).click();
    await soft(page.getByRole('listitem').filter({ has: group }), `ST ${it.id || tag} correct pick`).toContainText('Correct.');
  }
}

async function tourStep(page, id, title, button = 'Next') {
  await ST(id, txt(page, title));
  await page.getByRole('button', { name: button, exact: true }).click();
}

// One step of a simulator ticket, described in the answers file.
async function runStep(sim, step) {
  const say = (items) => seeAll(ST, step.id, sim, items);
  switch (step.do) {
    case 'press':
      await btn(sim, step.text).first().click();
      if (step.expect) await say(step.expect);
      break;
    case 'pressSoft':
      await soft(btn(sim, step.text).first(), `ST ${step.id} button :: "${step.text}"`).toBeVisible();
      break;
    case 'pressLast':
      await btn(sim, step.text).last().click();
      if (step.expect) await say(step.expect);
      break;
    case 'kb':
      await sim.getByRole('textbox', { name: /e\.g\. locked out/ }).fill(step.search);
      await btn(sim, 'Search').click();
      if (step.open) {
        await ST(step.id, txt(sim, step.open));
        await openKbArticle(sim, step.id, step.open);
      }
      break;
    case 'comment':
      await sim.getByRole('textbox', { name: /^Hi .*…/ }).fill(step.text);
      await btn(sim, 'Add customer comment').click();
      break;
    case 'note':
      await sim.getByRole('textbox', { name: /Reported/ }).fill(step.text);
      await btn(sim, 'Add work note').click();
      break;
    case 'expect':
      await say(step.text);
      break;
    default:
      throw new Error(`Unknown step type "${step.do}" in the answers file.`);
  }
}

// A phase pill toggles its panel; click it only when the panel is closed.
async function openPill(page, name) {
  const pill = btn(page, name);
  if ((await pill.getAttribute('aria-expanded')) !== 'true') await pill.click();
}

async function backToQueue(sim) {
  const back = btn(sim, /← Queue/);
  if (await back.count()) await back.first().click();
  else await txt(sim, 'Ticket Queue').click();
}

// ---- 1. student: first sign-in to the first Prove It submit ----------------------------------
test('student: tour, Learn It, Lab 1.1, Lab 1.2 and first Prove It submit (ST A1.05-A1.125)', async ({ studentPage: page }) => {
  test.setTimeout(1_800_000);
  const g = A.guided;

  // A1.04 result: the portal home after sign-in.
  await page.goto('./');
  await ST('A1.04', txt(page, 'Welcome back'), { timeout: 30000 });
  await seeAll(ST, 'A1.04', page, ['You have 1 active program.', 'My Programs']);

  // A1.05-A1.10: first-login tour. Test setup, not a portal difference: the reset keeps the
  // student's orientation flag (students.academy_orientation_completed_at), so the tour only
  // opens for a student who never finished it. When it does not open, these steps and the
  // module tour (A1.20-A1.24) are skipped and the run says so in its annotations.
  const begin = btn(page, 'Begin Orientation');
  const tourOpen = await begin.waitFor({ state: 'visible', timeout: 15000 }).then(() => true, () => false);
  if (!tourOpen) {
    test.info().annotations.push({ type: 'skipped', description: 'ST A1.05-A1.10 and A1.20-A1.24: test setup, the reset keeps the orientation flag' });
  }
  if (tourOpen) {
    await ST('A1.05', txt(page, 'Your training starts here.'));
    await begin.click();
    await tourStep(page, 'A1.06', 'Getting around the Academy');
    await tourStep(page, 'A1.07', 'Where your coursework lives');
    await tourStep(page, 'A1.08', 'Getting help');
    await ST('A1.09', txt(page, 'This is your program'));
    await ST('A1.09', txt(page, 'Click the highlighted control to continue'));
  }
  await txt(page, 'IT Help Desk & Career Accelerator').click();
  await expect(page).toHaveURL(/#\/program\/it-support$/);
  if (tourOpen) {
    await ST('A1.10', txt(page, 'Your IT Help Desk & Career Accelerator program contains 12 modules completed over 6 weeks, generally 2 each week.'));
    await ST('A1.10', txt(page, 'Coursework is completed in sequence'));
    await page.getByRole('button', { name: 'Next', exact: true }).click();
  }

  // A1.11-A1.16: program page.
  await ST('A1.11', txt(page, '0 of 12 modules'));
  await ST('A1.12', txt(page, 'Green means you passed the module: your instructor approved its Prove It.'));
  await ST('A1.13', txt(page, 'Week 1 — IT Support Foundations & Ticketing'));
  await seeAll(ST, 'A1.14', page, [
    'IT Support Fundamentals & Service Desk Operations', 'Not Started', '3 Hours hands-on',
    '2 Curriculum Blocks', '3 Performance Labs'
  ]);
  await ST('A1.14', page.getByRole('status', { name: /Module not passed yet/ }).first());
  const startModule = page.getByRole('button', { name: 'Start Module' }).or(page.getByRole('link', { name: 'Start Module' })).first();
  await ST('A1.14', startModule);
  const toggle1 = page.getByRole('button', { name: /View curriculum blocks and labs for IT Support Fundamentals/ });
  await toggle1.click();
  await seeAll(ST, 'A1.15', page, ['Skills Developed', 'Curriculum Blocks', 'Technical Parent Mapping', 'Hands-On Labs']);
  await toggle1.click();
  const toggle2 = page.getByRole('button', { name: /View curriculum blocks and labs for Ticketing, Service Management & SLAs/ });
  await toggle2.click();
  await seeAll(ST, 'A1.16', page, ['Locked', 'Complete the previous module to unlock this one.']);
  await toggle2.click();

  // A1.17: start Module 1.
  if (tourOpen) {
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await ST('A1.17', txt(page, 'Your training begins here'));
  }
  await startModule.click();
  await expect(page).toHaveURL(/#\/program\/it-support\/module\/1$/);

  // A1.18-A1.19: top bar and hero.
  await seeAll(ST, 'A1.18', page, ['Back to Modules', 'Message Instructor']);
  // "Signed in as ..." is the top bar's accessible label, not visible text.
  await ST('A1.18', page.getByLabel(/^Signed in as /).first());
  await seeAll(ST, 'A1.19', page, ['Module 01 · 3 Hours · Week 1', 'IT Support Fundamentals & Service Desk Operations', '3 labs · 0 practice complete · 0 passed']);

  // A1.20-A1.24: module tour.
  if (tourOpen) {
    await tourStep(page, 'A1.20', 'Learn It');
    await tourStep(page, 'A1.21', 'Practice It');
    await tourStep(page, 'A1.22', 'Prove It');
    await tourStep(page, 'A1.23', 'Graded work gets reviewed');
    await ST('A1.24', txt(page, "You're ready."));
    await soft(btn(page, 'Skip orientation'), 'ST A1.24 last card has no skip button').toHaveCount(0);
    await btn(page, 'Start Module 1').click();
    await soft(begin, 'ST A1.24 tour closed').toHaveCount(0);
  }

  // A1.25-A1.26: rail.
  if (!(await txt(page, 'Module progress').isVisible())) await btn(page, 'Toggle navigation').click();
  await seeAll(ST, 'A1.25', page, [
    'Module progress', 'Review', 'Orientation check', 'Readings', 'Learn It knowledge check', 'A+ check',
    'Lab 1.1 · Guided Lab', 'Lab 1.2 · Practice tickets', 'Assessment Lab', 'Sources & Further Reading'
  ]);
  // The Practice It and Prove It rail groups start collapsed; open them to reach their rows.
  for (const group of ['Practice It', 'Prove It']) {
    const open = btn(page, `Expand ${group}`);
    if (await open.count()) await open.click();
  }
  await page.getByRole('link', { name: /Lab 1\.2 · Practice tickets/ }).first().click();
  await page.getByRole('link', { name: /Assessment Lab/ }).first().click();

  // A1.27-A1.32: orientation lesson and Acceptable Use Policy.
  await ST('A1.27', txt(page, 'Start here: Program Orientation'));
  await ST('A1.27', txt(page, 'Do this first, before Learn It.'));
  await txt(page, 'Lesson 1.1 · Program Orientation, LMS Navigation & Professional Conduct').click();
  await seeAll(ST, 'A1.28', page, [
    "What You'll Learn", 'Program orientation: how this program runs', 'LMS navigation', 'Technology setup',
    'Getting help and the chain of command', 'Policies you need to know', 'Course calendar', 'Find it in the LMS'
  ]);
  await ST('A1.29', txt(page, 'Before you begin'));
  await seeAll(ST, 'A1.29', page, [
    'Read the Acceptable Use Policy and acknowledge it in the LMS.',
    'Take the orientation check below. You can retake it as often as you like.'
  ]);
  const aupBox = page.getByLabel('Acceptable Use Policy, scroll to read in full');
  const aupTick = page.getByRole('checkbox', { name: 'I have read and acknowledge the Acceptable Use Policy.' });
  await ST('A1.30', aupBox);
  const needsScroll = await aupTick.isDisabled();
  if (needsScroll) {
    await ST('A1.30', txt(page, 'Scroll to the end of the policy text to enable acknowledgment.'));
    await aupBox.evaluate((el) => { el.scrollTop = el.scrollHeight; });
  } else {
    // Doc A1.30: when the whole text fits with no scrollbar the box is enabled at once.
    await ST('A1.30', txt(page, 'Tick the box to acknowledge the policy.'));
  }
  await expect(aupTick).toBeEnabled();
  await ST('A1.31', txt(page, 'Tick the box to acknowledge the policy.'));
  await aupTick.check();
  await soft(aupTick, 'ST A1.32 stays ticked').toBeChecked();
  await soft(aupTick, 'ST A1.32 stays disabled').toBeDisabled();
  await ST('A1.32', txt(page, /Acknowledged on /));

  // A1.33-A1.41: orientation check (wrong first picks, retake, then all right).
  await ST('A1.33', txt(page, 'Six questions on getting help and the Acceptable Use Policy.'));
  await answerQuiz(page, A.orientationCheck, 'A1.34-A1.39');
  await ST('A1.39', txt(page, /Some answers weren.t right\. Press Start again to retake the check\./));
  await btn(page, 'Start again').click();
  await soft(txt(page, 'Not quite.'), 'ST A1.40 every question clears').toHaveCount(0);
  await answerQuizRight(page, A.orientationCheck, 'A1.41');
  await ST('A1.41', txt(page, /Orientation check complete \(/));

  // A1.42-A1.54: readings and Learn It knowledge check (3 readings, 8 questions).
  await ST('A1.42', txt(page, 'Lessons 1.2 to 1.4'));
  const readings = [
    { id: 'A1.43', title: 'Lesson 1.2 · Reading 1. The help desk role and support tiers', questions: A.learnCheck.slice(0, 1),
      see: ['Escalating hands the ticket to the tier with the right access', 'Tier 3', 'Systems teams'] },
    { id: 'A1.46', title: 'Lesson 1.3 · Reading 2. The troubleshooting method and writing it down', questions: A.learnCheck.slice(1, 3),
      see: ['One method for every problem: if a theory fails, loop back', 'How to write it down', 'Example note for the printer ticket'] },
    { id: 'A1.49', title: 'Lesson 1.4 · Reading 3. Verifying callers and using the knowledge base', questions: A.learnCheck.slice(3),
      see: ['No verification, no account change', 'About priority in Module 1', 'Ticket states in Module 1', 'Triage in Module 1', 'Coming up in your lab:'] }
  ];
  for (const r of readings) {
    await txt(page, r.title).click();
    await seeAll(ST, r.id, page, r.see);
    await btn(page, 'Mark as done').first().click();
    await ST(r.id, txt(page, /Done · /));
    await answerQuiz(page, r.questions, r.id);
  }
  await ST('A1.55', txt(page, 'Retake: you need 70%. Press Start again to retake the check.'));
  await btn(page, 'Start again').last().click();
  await answerQuizRight(page, A.learnCheck, 'A1.56');
  await ST('A1.56', txt(page, /Learn It knowledge check complete \(/));

  // A1.57-A1.62: A+ check.
  await ST('A1.57', txt(page, 'Four questions in the style of the A+ exams. It’s complete when 3 of your first answers are right.'));
  await answerQuiz(page, A.aplusCheck, 'A1.58-A1.61');
  await ST('A1.61', txt(page, 'Retake: you need 70%. Press Start again to retake the check.'));
  await btn(page, 'Start again').last().click();
  await answerQuizRight(page, A.aplusCheck, 'A1.62');
  await ST('A1.62', txt(page, /A\+ check complete \(/));

  // A1.63-A1.64: sources and placeholder text.
  await seeAll(ST, 'A1.63', page, ['Further Reading', 'School Catalog v1.2 (effective 2026-08-25)', 'CompTIA A+ Certification']);
  await soft(page.getByText('To be confirmed'), 'ST A1.64 placeholder :: no "To be confirmed" text on the module page').toHaveCount(0);

  // A1.65-A1.66: Lab 1.1 before it is done.
  await ST('A1.65', txt(page, 'Lab 1.1 · Guided Lab: A Day in the Life of an L1 Technician'));
  await ST('A1.65', txt(page, 'Complete the guided walkthrough in the simulator to finish this lab.'));
  await ST('A1.66', txt(page, 'Complete Lab 1.1, the guided lab, first: it prepares you for this.'));

  // A1.67-A1.81: Lab 1.1 coached walkthrough in the simulator.
  const [coach] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Start Lab 1.1 walkthrough' }).click()
  ]);
  await ST('A1.67', txt(coach, /step 1 of 10/), { timeout: 30000 });
  await ST('A1.67', txt(coach, g.ticket));
  await txt(coach, g.ticket).click();
  await btn(coach, 'Assign to me').click();
  await seeAll(ST, 'A1.68', coach, ['In Progress', TECH_NAME]);
  await btn(coach, /I.ve read it/).click();
  await ST('A1.69', txt(coach, 'Pre-set: P3'));
  for (const w of g.verifyWrong) {
    await btn(coach, w.choice).click();
    await ST('A1.70', txt(coach, w.expect));
  }
  await ST('A1.70', txt(coach, 'Not verified'));
  await soft(btn(coach, 'Unlock account'), 'ST A1.71 unlock-disabled :: unlock is disabled before verification').toBeDisabled();
  await ST('A1.71 reason', txt(coach, 'Verify the caller on HD-2150 before you unlock this account.'));
  await btn(coach, g.verifyCorrect).click();
  await seeAll(ST, 'A1.72', coach, ['Verified', g.verified]);
  await btn(coach, g.notAskedChat).click();
  await seeAll(ST, 'A1.73', coach, [g.notAskedTag, g.notAskedLine]);
  for (const q of g.identify) {
    await btn(coach, q.q).click();
    await ST('A1.74', txt(coach, q.a));
  }
  await coach.getByRole('textbox', { name: /e\.g\. locked out/ }).fill(g.kbSearch);
  await btn(coach, 'Search').click();
  await ST('A1.75', txt(coach, g.kbArticle));
  await openKbArticle(coach, 'A1.75', g.kbArticle);
  await btn(coach, 'Unlock account').click();
  await seeAll(ST, 'A1.76', coach, ['Unlocked', 'Account srivera unlocked.']);
  await btn(coach, g.signIn.q).click();
  await ST('A1.77', txt(coach, g.signIn.a));
  await coach.getByRole('textbox', { name: /^Hi .*…/ }).fill(g.comment);
  await btn(coach, 'Add customer comment').click();
  await ST('A1.78', txt(coach, 'Comment says what to do if it happens again'));
  await coach.getByRole('textbox', { name: /Reported/ }).fill(g.note);
  await btn(coach, 'Add work note').click();
  await ST('A1.79', txt(coach, 'Work note: Reported / Tried / Result'));
  await coach.getByLabel(/Resolution code/).selectOption({ label: g.resolutionCode });
  await btn(coach, 'Resolve').click();
  await seeAll(ST, 'A1.80', coach, ['Resolved', 'Your progress', 'Caller verified (KB-0024)', 'Account unlocked after verifying', 'User confirmed they can sign in', 'Resolution code chosen']);
  await btn(coach, 'Finish').click();
  await page.bringToFront();
  await seeAll(ST, 'A1.81', page, [/Lab 1\.1: Complete · /, '3 labs · 1 practice complete · 0 passed']);

  // A1.82-A1.83: review link, Prove It button after Lab 1.1.
  const [review] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Review the walkthrough' }).click()
  ]);
  await ST('A1.82', txt(review, /step 1 of 10/), { timeout: 30000 });
  await review.close();
  await soft(txt(page, 'Complete Lab 1.1, the guided lab, first: it prepares you for this.'), 'ST A1.83 gate line is gone').toHaveCount(0);
  await ST('A1.83', page.getByRole('link', { name: 'Start the Prove It' }));

  // A1.84-A1.106: Lab 1.2 practice tickets.
  await seeAll(ST, 'A1.84', page, ['Lab 1.2 · Practice tickets', 'Practice: not graded. Your answers aren’t sent.', 'Finish all four tickets: resolve, escalate or route each one.']);
  const [practice] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Open the practice tickets' }).click()
  ]);
  for (const t of A.practice.tickets) await ST('A1.85', txt(practice, t.id), { timeout: 30000 });
  for (const ticket of A.practice.tickets) {
    await txt(practice, ticket.id).click();
    for (const step of ticket.steps) await runStep(practice, step);
    if (ticket.id !== A.practice.tickets[A.practice.tickets.length - 1].id) await backToQueue(practice);
  }
  await soft(practice.getByText('Verify caller'), 'ST A1.105 no "Verify caller" card on the printer ticket').toHaveCount(0);
  await backToQueue(practice);
  await ST('A1.106', txt(practice, /You.ve finished every ticket/));
  await ST('A1.106', txt(practice, 'Practice complete (not graded).'), { timeout: 30000 });
  await page.bringToFront();
  await ST('A1.107', txt(page, /Lab 1\.2: Complete · /));
  await ST('A1.107', txt(page, '3 labs · 2 practice complete · 0 passed'));
  await btn(page, 'Back to Modules').or(page.getByRole('link', { name: 'Back to Modules' })).first().click();
  await seeAll(ST, 'A1.108', page, ['Practice Submitted', 'Continue Module']);

  // A1.109-A1.123: Prove It, first (wrong) attempt.
  const p = A.prove;
  await page.goto(MODULE_URL);
  await seeAll(ST, 'A1.109', page, ['Prove It: Independent Ticket', 'Prove It · Assessment Lab · instructor reviewed', 'Press Submit in the simulator when you finish the ticket.']);
  await soft(txt(page, 'See your score and feedback'), 'ST A1.109 no score link yet').toHaveCount(0);
  const [prove] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Start the Prove It' }).click()
  ]);
  await ST('A1.110', txt(prove, 'Ticket Queue'), { timeout: 30000 });
  await seeAll(ST, 'A1.110', prove, [p.ticket, 'Unassigned']);
  await ST('A1.110', prove.getByRole('cell', { name: 'New', exact: true }));
  await txt(prove, p.ticket).click();
  await seeAll(ST, 'A1.111', prove, [
    'Requester statement', 'Ticket replies', 'Knowledge Base', 'Your diagnosis', 'Steps you took', 'Your decision',
    'Work notes', 'Reply to the user', 'Ticket fields', 'Close the ticket', 'Submit', 'Prove It. Work this ticket on your own'
  ]);
  await seeAll(ST, 'A1.112', prove, [...Object.values(p.fields), 'Set for you in Module 1.']);
  const submit = btn(prove, /^(Re)?[Ss]ubmit for faculty review$/);
  await soft(submit, 'ST A1.113 submit is disabled before any work').toBeDisabled();
  await ST('A1.113', txt(prove, 'Still needed: Assign to me, diagnosis, decision, work note, reply to the user, close the ticket.'));
  await ST('A1.114', txt(prove, 'Assign the ticket to yourself first.'));
  await btn(prove, 'Assign to me').click();
  await seeAll(ST, 'A1.115', prove, ['In Progress', TECH_NAME, 'Choose your decision first.']);
  await prove.getByRole('textbox', { name: /e\.g\. locked out/ }).fill(p.kbWrong);
  await btn(prove, 'Search').click();
  const diagnosis = prove.getByRole('combobox').first();
  for (const o of p.diagnosisOptions) await soft(diagnosis.getByRole('option', { name: o }), `ST A1.117 option offered`).toHaveCount(1);
  await diagnosis.selectOption({ label: p.diagnosisWrong });
  for (const s of p.firstSteps) await prove.getByRole('checkbox', { name: s }).check();
  await prove.getByRole('radio', { name: p.firstDecision, exact: true }).check();
  await seeAll(ST, 'A1.119', prove, [p.firstDecision]);
  await prove.getByLabel('Work note').fill(p.firstNote);
  await prove.getByLabel('Reply to the user').fill(p.firstReply);
  await btn(prove, p.firstDecision).last().click();
  await seeAll(ST, 'A1.122', prove, ['Changing your decision reopens the ticket.']);
  await soft(submit, 'ST A1.123 submit is enabled when all work is done').toBeEnabled();
  await submit.click();
  await seeAll(ST, 'A1.123', prove, ['Submitted for faculty review', "Your instructor has your work. This page only shows this browser's copy."]);

  // A1.124-A1.125: course page after the submit.
  await page.bringToFront();
  await ST('A1.124', txt(page, /Prove It submitted .*, waiting for instructor review/), { timeout: 30000 });
  await soft(page.getByRole('link', { name: 'Start the Prove It' }), 'ST A1.124 start link is gone').toHaveCount(0);
  await ST('A1.124', txt(page, '3 labs · 2 practice complete · 1 waiting for review · 0 passed'));
  await btn(page, 'Back to Modules').or(page.getByRole('link', { name: 'Back to Modules' })).first().click();
  await seeAll(ST, 'A1.125', page, ['Submitted for Faculty Review', 'Continue Module', '1 of 1 required lab submitted', 'Prove It: Independent Ticket: waiting on your instructor.', 'The next module unlocks as soon as your instructor approves the remaining lab.', 'Locked']);
});

// ---- 2. instructor: open the attempt and Return it -------------------------------------------
test('instructor: review the first Prove It attempt and Return it (IN A1.02-A1.21)', async ({ instructorPage: page }) => {
  test.setTimeout(600_000);
  const studentId = (loadLogins().STAGING_STUDENT_EMAIL || '').trim();
  const card = () => page.getByRole('article').filter({ hasText: studentId });
  const ins = A.instructor;
  await page.goto(TRACK_URL);
  await IN('A1.01', txt(page, 'Course Dashboard'), { timeout: 30000 });
  for (const n of ['My Programs', 'Message Instructor']) await soft(shown(page, n), `IN A1.02 no "${n}" in the top bar`).toHaveCount(0);
  await soft(page.getByRole('link', { name: 'Admin', exact: true }), 'IN A1.02 no Admin link').toHaveCount(0);
  await IN('A1.02', txt(page, 'Sign Out'));
  await seeAll(IN, 'A1.03', page, ['Monitor progress and support learners in your assigned course.', 'Student Progress', 'Lab Attempts', 'Messages']);
  for (const n of ['Student Activity Monitor', 'Cohorts', 'Archived Students', 'Instructor Guide']) await soft(shown(page, n), `IN A1.03 no "${n}" tab`).toHaveCount(0);

  await control(page, 'Student Progress').click();
  await seeAll(IN, 'A1.04', page, ['Student program progress', 'View details']);
  await soft(txt(page, /Coursework \d+ \/ 12/), 'IN A1.04 coursework count').toBeVisible();
  for (const n of ['Save Progress File']) await soft(shown(page, n), `IN A1.04 no "${n}"`).toHaveCount(0);
  await card().getByRole('button', { name: 'View details' }).click();
  await seeAll(IN, 'A1.05', page, ['IT Support Fundamentals & Service Desk Operations', 'Awaiting review', 'Open attempt']);
  await card().getByRole('button', { name: 'Open attempt' }).first().click();
  await IN('A1.06', txt(page, new RegExp(`Prove It: Independent Ticket · ${esc(studentId)}`)));

  await seeAll(IN, 'A1.07', page, [
    'Lab Attempts', 'awaiting your review.', "Each pill is a module phase's latest attempt — click one to open it.",
    'Under review', 'Passed', 'Returned / failed', 'Not reviewed (replaced)'
  ]);
  const filter = page.getByRole('searchbox', { name: 'Filter by student ID' });
  await filter.fill(studentId);
  await IN('A1.08', txt(page, studentId));
  await filter.fill('');
  await IN('A1.08', txt(page, /\d+ under review · \d+ graded/));
  // Cards here are plain containers, so narrow the tab to the test student for the pills below.
  await filter.fill(studentId);
  for (const n of ['Module 1 · PRACTICE IT', 'Module 1 · PROVE IT']) await IN('A1.09', btn(page, new RegExp(`^${esc(n)}`)));

  await openPill(page, /^Module 1 · PRACTICE IT/);
  await seeAll(IN, 'A1.10', page, ['Module 01 · IT Support Fundamentals & Service Desk Operations · PRACTICE IT', 'Lab 1.2 · Practice tickets', 'Earlier attempts (1)', 'Autograded', 'No score']);
  await txt(page, 'Module 01 · Lab 1.2 · Practice tickets').click();
  await seeAll(IN, 'A1.11', page, ['Submission sheet', 'How to read this sheet', 'Practice completion', 'Tickets finished', 'HD-2151', 'HD-2152', 'SEC-2153', 'HD-2154']);
  await soft(btn(page, 'Approve'), 'IN A1.11 no Approve button on a practice sheet').toHaveCount(0);
  await txt(page, 'Earlier attempts (1)').click();
  // The row in the portal is labelled by phase and attempt; its sheet carries the lab title.
  await shown(page, /Module 1 · PRACTICE IT · Attempt 1 of 1/).last().click();
  // The lab's sheet can be a second closed disclosure under that row; open it if it is closed.
  const sheetTitle = shown(page, 'Module 01 · Guided Ticket Triage').first();
  if ((await sheetTitle.count()) && !(await shown(page, 'What we looked for').count())) await sheetTitle.click();
  await seeAll(IN, 'A1.12', page, [
    'Module 01 · Guided Ticket Triage',
    'This is a recommendation. Your decision below is final.', 'Ticket and evidence · HD-2150', 'Ticket details · HD-2150',
    'Caller verification and unlock · HD-2150', 'Customer comment · HD-2150', 'Work notes · HD-2150',
    'Resolution and history · HD-2150', 'What we looked for', 'Technical record'
  ]);
  await IN('A1.12 guidance', page.getByLabel('Instructor guidance').filter({ visible: true }).first());
  await btn(page, 'Close').first().click();

  await openPill(page, /^Module 1 · PROVE IT/);
  await seeAll(IN, 'A1.13', page, ['Module 01 · IT Support Fundamentals & Service Desk Operations · PROVE IT', 'Attempt 1 of 1', 'Prove It: Independent Ticket']);
  await seeAll(IN, 'A1.14', page, [
    "Student's written work · HD-2125", 'Work note', 'Reply to the user', "Student's choices", 'Diagnosis', 'Decision', 'Assigned to',
    'Steps the student says they took', 'What the student did in the simulator', 'Evidence opened', 'Knowledge base searches', 'Actions in the simulator', 'Commands run', 'Laptop at submit'
  ]);
  await seeAll(IN, 'A1.15', page, ['System rubric (recommendation, your review decides)', /Scored by the system at submit/, 'Triage', 'Investigation', 'Action and decision', 'Documentation and communication']);
  await IN('A1.15', txt(page, ins.returnAutoLine));
  await seeAll(IN, 'A1.16', page, [
    'Each competency can earn partial credit', 'Efficiency feedback (earns no points)', 'Notes to the student (a return needs at least one note)', 'Full raw result'
  ]);
  for (const name of Object.keys(ins.competencyMax)) await IN('A1.16', points(page, name));
  const approve = vis(btn(page, 'Approve'));
  const ret = vis(btn(page, 'Return')).first();
  await soft(approve, 'IN A1.16 Approve is disabled at first').toBeDisabled();

  const critical = vis(page.getByRole('checkbox', { name: 'Critical error' }));
  await critical.check();
  await seeAll(IN, 'A1.17', page, ['A critical error is an automatic zero', 'Reason (required)', 'Critical error: automatic zero']);
  await soft(approve, 'IN A1.17 Approve stays disabled with a critical error').toBeDisabled();
  await critical.uncheck();
  await soft(shown(page, 'Reason (required)'), 'IN A1.17 reason-hides :: reason box hides when unticked').toHaveCount(0);

  for (const [name, val] of Object.entries(ins.returnPoints)) await soft(points(page, name), `IN A1.18 ${name} is pre-filled`).toHaveValue(val);
  for (const [name, val] of Object.entries(ins.returnWriting)) await points(page, name).fill(val);
  await vis(page.getByRole('checkbox', { name: /I have read the student's work note and reply to the user/ })).check();
  await IN('A1.18', txt(page, ins.returnTotalLine));
  await IN('A1.18', txt(page, ins.returnBelowText));
  await soft(approve, 'IN A1.18 Approve stays disabled below 70%').toBeDisabled();
  await soft(ret, 'IN A1.18 Return is enabled').toBeEnabled();

  const notes = vis(page.getByRole('textbox', { name: /Notes to the student/ }));
  await notes.fill(ins.returnNote);
  await soft(notes, 'IN A1.19 note stays').toHaveValue(ins.returnNote);
  await ret.click();
  await IN('A1.20', txt(page, /Returned/), { timeout: 30000 });

  await openPill(page, /^Module 1 · PROVE IT/);
  await seeAll(IN, 'A1.21', page, [`Current decision: Returned ${ins.returnedScore}`, `Official grade: ${ins.returnedScore} · Returned`, 'Notes sent to the student', 'Open redo requests', "Waiting for the student's new attempt."]);
});

// ---- 3. student: read the return, redo and resubmit ------------------------------------------
test('student: read the return, redo the Prove It and resubmit (ST A1.127-A1.136)', async ({ studentPage: page }) => {
  test.setTimeout(900_000);
  const p = A.prove;
  const s = A.student;
  await page.goto(MODULE_URL);
  await ST('A1.127', txt(page, /Prove It returned for revision/), { timeout: 30000 });
  await seeAll(ST, 'A1.127', page, ['Returned for revision: Prove It: Independent Ticket', 'Reopen the Prove It', 'You can resubmit once for each return.', '3 labs · 2 practice complete · 0 passed · 1 returned']);
  await page.getByRole('button', { name: 'See your marked lab' }).or(page.getByRole('link', { name: 'See your marked lab' })).first().click();
  const dialog = page.getByRole('dialog', { name: 'Your marked lab' });
  await ST('A1.128', dialog, { timeout: 30000 });
  await seeAll(ST, 'A1.128', dialog, ['Prove It: Independent Ticket: Returned for revision', s.returnedScoreLine, s.returnedTriage, "Your instructor's feedback", A.instructor.returnNote]);
  await btn(dialog, 'Close').click();
  await btn(page, 'Back to Modules').or(page.getByRole('link', { name: 'Back to Modules' })).first().click();
  await seeAll(ST, 'A1.129', page, ['Returned for Revision', 'Continue Module', 'Prove It: Independent Ticket returned for revision.', 'Locked']);
  await ST('A1.129 counter', txt(page, '1 of 1 required lab submitted'));

  await page.goto(MODULE_URL);
  const [prove] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Reopen the Prove It' }).click()
  ]);
  await ST('A1.130', txt(prove, p.ticket), { timeout: 30000 });
  await txt(prove, p.ticket).click();
  await ST('A1.130', txt(prove, TECH_NAME));
  await ST('A1.130', btn(prove, 'Resubmit for faculty review'));
  await ST('A1.130', txt(prove, 'Your instructor returned this Prove It. Their notes are on your course page.'));
  await soft(prove.getByLabel('Work note'), 'ST A1.130 note is pre-filled').toHaveValue(p.firstNote);
  await soft(prove.getByLabel('Reply to the user'), 'ST A1.130 reply is pre-filled').toHaveValue(p.firstReply);
  await soft(prove.getByRole('combobox').first(), 'ST A1.130 diagnosis is pre-filled').toHaveValue(p.diagnosisWrong);

  await prove.getByRole('textbox', { name: /e\.g\. locked out/ }).fill(p.kbRight);
  await btn(prove, 'Search').click();
  await ST('A1.131', txt(prove, p.kbArticle));
  await openKbArticle(prove, 'A1.131', p.kbArticle);
  await txt(prove, 'Windows Desktop').click();
  await btn(prove, p.settingsButton).first().click();
  await btn(prove, 'Add device').first().click();
  await ST('A1.132', txt(prove, p.printerAdded[0].split(' ')[0]));
  await btn(prove, 'Add device').last().click();
  await seeAll(ST, 'A1.132', prove, p.printerAdded);
  await txt(prove, 'Ticket Queue').click();
  await txt(prove, p.ticket).click();
  await prove.getByRole('combobox').first().selectOption({ label: p.diagnosisRight });
  await prove.getByRole('checkbox', { name: p.untick }).uncheck();
  for (const step of p.secondSteps) await prove.getByRole('checkbox', { name: step }).check();
  await prove.getByRole('radio', { name: p.secondDecision, exact: true }).check();
  await ST('A1.133', txt(prove, 'In Progress'));
  await ST('A1.133', prove.getByLabel('Resolution code'));
  await prove.getByLabel('Work note').fill(p.secondNote);
  await prove.getByLabel('Reply to the user').fill(p.secondReply);
  await prove.getByLabel('Resolution code').selectOption({ index: 1 });
  await btn(prove, p.secondDecision).last().click();
  await ST('A1.134', txt(prove, /Resolved · /));
  await soft(prove.getByLabel('Work note'), 'ST A1.134 note kept').toHaveValue(p.secondNote);
  await soft(prove.getByLabel('Reply to the user'), 'ST A1.134 reply kept').toHaveValue(p.secondReply);
  await btn(prove, 'Resubmit for faculty review').click();
  await seeAll(ST, 'A1.135', prove, ['Submitted for faculty review', "Your instructor has your work. This page only shows this browser's copy."]);

  await page.bringToFront();
  await page.goto(MODULE_URL);
  await ST('A1.136', txt(page, /Prove It submitted .*, waiting for instructor review/), { timeout: 30000 });
  await soft(page.getByRole('link', { name: 'Reopen the Prove It' }), 'ST A1.136 reopen link is gone').toHaveCount(0);
  await soft(txt(page, 'Returned for revision: Prove It: Independent Ticket'), 'ST A1.136 return notice is gone').toHaveCount(0);
});

// ---- 4. instructor: open the second attempt and Approve it -----------------------------------
test('instructor: review the second Prove It attempt and Approve it (IN A1.24-A1.32)', async ({ instructorPage: page }) => {
  test.setTimeout(600_000);
  const studentId = (loadLogins().STAGING_STUDENT_EMAIL || '').trim();
  const card = () => page.getByRole('article').filter({ hasText: studentId });
  const ins = A.instructor;
  await page.goto(TRACK_URL);
  await control(page, /Lab Attempts/).click();
  await page.getByRole('searchbox', { name: 'Filter by student ID' }).fill(studentId);
  await IN('A1.24', txt(page, '1 under review'));
  await IN('A1.24', btn(page, /^Module 1 · PROVE IT/));
  await soft(shown(page, "Waiting for the student's new attempt."), 'IN A1.24 no open redo request').toHaveCount(0);
  await openPill(page, /^Module 1 · PROVE IT/);
  await seeAll(IN, 'A1.25', page, ['Attempt 2 of 2', 'Earlier attempts (1)']);
  await txt(page, 'Earlier attempts (1)').click();
  await IN('A1.25', txt(page, 'Sent back for redo'));
  await IN('A1.26', txt(page, ins.approveAutoLine));
  const approve = vis(btn(page, 'Approve'));
  await soft(approve, 'IN A1.27 Approve is disabled before writing scores').toBeDisabled();
  await IN('A1.27', txt(page, 'Enter the work note and reply to the user scores by hand.'));

  for (const [name, val] of Object.entries(ins.approvePoints)) await soft(points(page, name), `IN A1.28 ${name} is pre-filled`).toHaveValue(val);
  for (const [name, val] of Object.entries(ins.approveWriting)) await points(page, name).fill(val);
  await vis(page.getByRole('textbox', { name: /^Justification \(required below full points\)$/ })).fill(ins.approveWritingWhy);
  await vis(page.getByRole('checkbox', { name: /I have read the student's work note and reply to the user/ })).check();
  await IN('A1.28', txt(page, ins.approveTotalLine));
  await soft(approve, 'IN A1.28 Approve is enabled').toBeEnabled();

  await vis(page.getByRole('textbox', { name: /Notes to the student/ })).fill(ins.approveNote);
  await approve.click();
  await IN('A1.29', txt(page, `Current decision: Approved ${ins.approvedScore}`), { timeout: 30000 });
  await seeAll(IN, 'A1.29', page, [`Official grade: ${ins.approvedScore} · Approved`, ins.approvedDocLine, 'Passed']);

  // Earlier decided attempts can carry the same closed disclosure; use the visible one.
  const again = page.getByText('Return for another attempt').filter({ visible: true }).first();
  await again.click();
  await seeAll(IN, 'A1.30', page, ['Use this if the approval was a mistake.', 'Why you are correcting this decision (kept in the record)', 'Note to the student (required)']);
  await again.click();

  await control(page, 'Student Progress').click();
  await card().getByRole('button', { name: 'View details' }).click();
  await IN('A1.31', txt(page, 'Pass'));
  await control(page, 'Messages').click();
  await IN('A1.32', txt(page, 'Instructor inbox'));
});

// ---- 5. student: read the pass, Module 2 opens, downloads ------------------------------------
test('student: read the pass, open Module 2 and download the records (ST A1.138-A1.146)', async ({ studentPage: page }) => {
  test.setTimeout(300_000);
  const s = A.student;
  await page.goto(MODULE_URL);
  await ST('A1.138', txt(page, s.passedStatus), { timeout: 30000 });
  await seeAll(ST, 'A1.138', page, ['See your score and feedback', '3 labs · 2 practice complete · 1 passed', 'Passed']);
  await page.getByRole('button', { name: 'See your score and feedback' }).or(page.getByRole('link', { name: 'See your score and feedback' })).first().click();
  const dialog = page.getByRole('dialog', { name: 'Your marked lab' });
  await ST('A1.139', dialog, { timeout: 30000 });
  await seeAll(ST, 'A1.139', dialog, ['Prove It: Independent Ticket: Passed', s.passedScoreLine, ...s.passedLines, "Your instructor's feedback", A.instructor.approveNote]);
  await btn(dialog, 'Close').click();
  await btn(page, 'Back to Modules').or(page.getByRole('link', { name: 'Back to Modules' })).first().click();
  await seeAll(ST, 'A1.140', page, ['Passed', 'Prove It: Independent Ticket passed.', 'You passed this module. Open it to review your work.', 'Review Module', s.moduleProgress]);
  await ST('A1.140', page.getByRole('status', { name: /Module Passed: all required labs passed and reviewed by your instructor/ }).first());
  // Module 2's own card. A card has no label or role to find it by (a data-testid on the card
  // would fix that), so each part is matched by its position in the list of cards: the Nth card
  // has the Nth curriculum toggle, the Nth status chip, and, when unlocked, the Nth module link.
  // Both positions are checked against Module 2's own title and link address first.
  const cardToggles = page.getByRole('button', { name: /^View curriculum blocks and labs for / });
  await expect(cardToggles.first()).toBeVisible();
  const cardTitles = await cardToggles.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
  const at2 = cardTitles.findIndex((t) => t.includes('Ticketing, Service Management & SLAs'));
  await soft(at2, 'ST A1.141 card :: Module 2 has its own card on the modules page').toBeGreaterThanOrEqual(0);
  await ST('A1.141', txt(page, 'Ticketing, Service Management & SLAs'));
  const chipNames = ['Not Started', 'In Progress', 'Passed', 'Locked', 'Ready', 'Returned for Revision', 'Awaiting Approval', 'Practice Submitted', 'Draft'];
  const chips = chipNames.map((n) => page.getByText(n, { exact: true })).reduce((all, one) => all.or(one)).filter({ visible: true });
  await soft(await chips.count(), 'ST A1.141 card :: one status chip per card').toBe(cardTitles.length);
  const moduleLinks = page.getByRole('link', { name: /^(Start|Continue|Review) Module$/ });
  const hrefs = await moduleLinks.evaluateAll((els) => els.map((el) => el.getAttribute('href')));
  const link2 = hrefs.findIndex((h) => /\/module\/2$/.test(h));
  await soft(link2, 'ST A1.141 card :: Module 2 card has a module link').toBeGreaterThanOrEqual(0);
  const status2 = chips.nth(at2);
  const action2 = moduleLinks.nth(link2);
  await ST('A1.141 action', action2.filter({ hasText: /^Start Module$/ }));
  await ST('A1.141 status', status2.filter({ hasText: /^Not Started$/ }));
  // Doc says "Start Module"; if the portal shows another label, still open Module 2 and go on.
  await action2.click();
  await expect(page).toHaveURL(/#\/program\/it-support\/module\/2$/);
  await ST('A1.142', txt(page, 'Ticketing, Service Management & SLAs'));
  await page.goto(PROGRAM_URL);

  await page.getByLabel('Open program downloads').click();
  await seeAll(ST, 'A1.143', page, ['Transcript (PDF)', 'Evidence Report (PDF)', 'Progress Data (JSON)']);
  const downloads = [
    ['A1.144', 'Transcript (PDF)', /^transcript-.+\.pdf$/],
    ['A1.145', 'Evidence Report (PDF)', /^evidence-record-.+\.pdf$/],
    ['A1.146', 'Progress Data (JSON)', /^student-record-.+\.json$/]
  ];
  // Only the file name is checked here. The PDF and JSON contents are not read.
  for (const [id, label, pattern] of downloads) {
    if (!(await txt(page, label).isVisible())) await page.getByLabel('Open program downloads').click();
    const [file] = await Promise.all([page.waitForEvent('download'), txt(page, label).click()]);
    await soft(file.suggestedFilename(), `ST ${id} download-name :: download file name`).toMatch(pattern);
    // failure() waits for the download to finish: null means it completed without an error.
    await soft(await file.failure(), `ST ${id} download-done :: download finished without an error`).toBeNull();
  }
});

// ---- result: the steps that differ from the QA docs --------------------------------------------
// Portal differences found on staging and confirmed in the portal code, one per QA step. The
// last test passes only when the run finds exactly these: a new difference fails it, and so
// does a listed one that went away (then remove it here). That lets the Module 2 project run.
const KNOWN_PORTAL_DIFFERENCES = {
  'ST A1.64 placeholder': 'The module page shows the placeholder text "To be confirmed" five times.',
  'ST A1.71 reason': 'The account card says "Verify the caller first (KB-0024)."; the longer sentence only appears in a toast a disabled button cannot trigger.',
  'ST A1.92 button': 'Closing the ticket already shows the feedback card, so the button reads "Check again", not "Check my work".',
  'IN A1.12 guidance': 'The Lab 1.1 sheet sections have no "Instructor guidance" box.',
  'IN A1.17 reason-hides': 'After "Critical error" is unticked the "Reason (required)" row stays visible: its display class overrides the hidden attribute.',
  'ST A1.129 counter': 'A returned Prove It counts as not submitted, so the card reads "0 of 1 required lab submitted".',
  'ST A1.141 status': 'Module 2 shows "In Progress", not "Not Started".',
  'ST A1.141 action': 'Module 2 shows "Continue Module", not "Start Module".'
};

test('the steps that differ from the QA docs are exactly the known portal differences', async () => {
  const found = {};
  for (const m of mismatches) {
    // "ST A1.141 status :: ..." has the ID "ST A1.141 status"; a check with no name has the step.
    const named = m.match(/^((?:ST|IN) A1\.\d+(?: [a-z-]+)?) ::/);
    const id = named ? named[1] : (m.match(/^(?:ST|IN) A1\.\d+/) || [m.slice(0, 40)])[0];
    (found[id] = found[id] || []).push(m);
  }
  const known = Object.keys(KNOWN_PORTAL_DIFFERENCES);
  const added = Object.keys(found).filter((id) => !known.includes(id));
  const gone = known.filter((id) => !found[id]);
  const detail = [
    ...added.map((id) => `NEW difference ${id}:\n  ${found[id].join('\n  ')}`),
    ...gone.map((id) => `GONE ${id}: it now matches the QA doc, so remove it from KNOWN_PORTAL_DIFFERENCES (${KNOWN_PORTAL_DIFFERENCES[id]})`)
  ].join('\n');
  expect(added.length + gone.length, detail).toBe(0);
});
