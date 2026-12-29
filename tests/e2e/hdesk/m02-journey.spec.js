// Help Desk Module 2 journey (added 2026-12-02). Source: QA docs "Help Desk Student" and
// "Help Desk Instructor", section A2 (key its-10). Runs on hosted staging after hdesk-reset
// and the Module 1 journey.
//
// This file holds no answers. Every choice, typed text and expected score is read at run time
// from .e2e-private/answers/hdesk-m02.json (git-ignored: the repo is public).
//
// Order (the instructor steps are the hand-offs between student blocks):
//   1. student    A2.01-A2.103  module page, Learn It, Lab 2.5, Lab 2.6, first Prove It submit
//   2. instructor A2.02-A2.21   open the attempt and Return it
//   3. student    A2.105-A2.112 read the return, redo and resubmit
//   4. instructor A2.23-A2.31   open the second attempt and Approve it
//   5. student    A2.114-A2.118 read the pass, Module 3 opens
// Skipped on purpose: sign-in and sign-out steps (the fixtures handle them).
// Failed soft checks are named "ST A2.xx" (student doc) or "IN A2.xx" (instructor doc). The last
// test compares them with KNOWN_PORTAL_DIFFERENCES.
const { test, expect } = require('../helpers/fixtures');
const { loadLogins } = require('../helpers/staging');
const { loadAnswers } = require('../helpers/private');

test.describe.configure({ mode: 'serial' });
test.use({ actionTimeout: 20000, navigationTimeout: 30000 });

const A = loadAnswers('hdesk-m02');

// ---- soft checks (same design as the Module 1 journey) ---------------------------------------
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

const state = { returnedWithoutNote: false };

// ---- helpers ---------------------------------------------------------------------------------
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const list = (v) => (Array.isArray(v) ? v : [v]);
const choiceName = (t) => new RegExp(`^[A-D]\\s+${esc(t)}$`);
const txt = (p, s) => p.getByText(s).filter({ visible: true }).first();
const shown = (p, s) => p.getByText(s).filter({ visible: true });
// Visible matches only: a closed Module 1 panel can still sit in the page.
const vis = (loc) => loc.filter({ visible: true });
const points = (p, name) => vis(p.getByLabel(`${name} points`, { exact: true }));
const btn = (p, name) => p.getByRole('button', { name });
const control = (p, name) => p.getByRole('tab', { name }).or(p.getByRole('button', { name })).first();
const ST = (id, loc, opts) => soft(loc, `ST ${id} :: ${loc}`).toBeVisible(opts);
const IN = (id, loc, opts) => soft(loc, `IN ${id} :: ${loc}`).toBeVisible(opts);
const MODULE_URL = './#/program/it-support/module/2';
const PROGRAM_URL = './#/program/it-support';
const TRACK_URL = './#/admin/track/HDESK';
// Module 2 has no Back to Modules link: the account menu's Curriculum Home does that.
const accountButton = (p) => p.getByRole('button', { name: /^Menu for / });
async function toProgram(p) {
  await accountButton(p).click();
  await p.getByRole('link', { name: 'Curriculum Home' }).click();
}

async function seeAll(check, id, page, items) {
  for (const s of list(items)) await check(id, txt(page, s));
}

// Like seeAll, but each text is its own named check, for example 'A2.01 hours': a known
// difference then lists the one check that differs, and no other check can hide behind it.
async function seeNamed(check, id, page, pairs) {
  for (const [name, text] of pairs) await check(`${id} ${name}`, txt(page, text));
}

async function answerQuiz(page, items, tag, wrongFirst) {
  for (const it of items) {
    const group = page.getByRole('group', { name: it.q });
    const item = page.getByRole('listitem').filter({ has: group });
    if (wrongFirst && it.wrong) {
      await group.getByRole('button', { name: choiceName(it.wrong) }).click();
      await soft(item, `ST ${tag} wrong pick`).toContainText('Not quite.');
      await soft(item, `ST ${tag} wrong pick reason`).toContainText(it.wrongWhy);
    }
    await group.getByRole('button', { name: choiceName(it.correct) }).click();
    await soft(item, `ST ${tag} correct pick`).toContainText('Correct.');
    if (it.correctWhy) await soft(item, `ST ${tag} correct reason`).toContainText(it.correctWhy);
  }
}

// One step of a simulator ticket, described in the answers file.
// id is the step plus the ticket, for example 'A2.45 inc0010161'; n is the position of the step in
// the ticket. Each expected text is its own check, for example 'A2.45 inc0010161-s12-1'.
async function runStep(sim, id, step, n) {
  const see = async (items) => {
    for (const [k, s] of list(items).entries()) await ST(`${id}-s${n}-${k + 1}`, txt(sim, s));
  };
  switch (step.do) {
    case 'select':
      if (step.optional) {
        // The control may be gone because the portal already moved on; that is recorded, not hidden.
        const there = await sim.getByLabel(new RegExp(`^${esc(step.label)}`)).first().waitFor({ state: 'visible', timeout: 4000 }).then(() => true, () => false);
        if (!there) { mismatches.push(`ST ${id}-s${n}-optional :: "${step.label}" was not offered after the previous press`); break; }
      }
      await sim.getByLabel(new RegExp(`^${esc(step.label)}`)).first().selectOption({ label: step.value });
      break;
    case 'press':
      if (step.optional && !(await btn(sim, step.text).first().isVisible())) {
        if (step.expect) await see(step.expect);
        break;
      }
      await btn(sim, step.text).first().click();
      if (step.expect) await see(step.expect);
      break;
    case 'expect':
      await see(step.text);
      break;
    default:
      throw new Error(`Unknown step type "${step.do}" in the answers file.`);
  }
}

// The queue can redraw while the coach moves to its next step and swallow a click, so click
// until the ticket page (it has the "← Queue" button) shows.
async function openTicket(sim, id) {
  // A ticket you took or escalated leaves "Unassigned"; read it from the "All open" list instead.
  const list = sim.getByLabel('List', { exact: true });
  // Wait for the queue page to draw (a click on "Ticket Queue" redraws it a moment later).
  if (await list.waitFor({ state: 'visible', timeout: 10000 }).then(() => true, () => false)) {
    if (!(await sim.getByRole('cell', { name: new RegExp(`^${id}`) }).count())) await list.selectOption({ label: 'All incidents' });
  }
  await expect(async () => {
    // The cell of a child ticket also names its parent ("Child of INC..."), so match the start.
    await sim.getByRole('cell', { name: new RegExp(`^${id}`) }).first().click({ timeout: 5000 });
    await expect(txt(sim, /← Queue/)).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: 30000 });
}
async function backToQueue(sim) {
  const back = shown(sim, /← Queue/);
  if (await back.count()) await back.first().click();
  else await txt(sim, 'Ticket Queue').click();
}

// Puts the work order in the given order using the "Move INCxxx up" buttons.
async function setOrder(sim, ids) {
  const current = async () => (await btn(sim, /^Move INC\d+ up$/).evaluateAll((els) => els.map((el) => (el.getAttribute('aria-label').match(/INC\d+/) || [''])[0])));
  await btn(sim, /^Move INC\d+ up$/).first().waitFor({ state: 'visible' });
  for (let i = 0; i < ids.length; i++) {
    for (let guard = 0; guard < 12; guard++) {
      const now = await current();
      const at = now.indexOf(ids[i]);
      if (at <= i) break;
      await btn(sim, new RegExp(`^Move ${ids[i]} up$`)).click();
    }
  }
  const final = await current();
  await soft(final.join(','), 'ST work order :: the queue is in the order set').toBe(ids.join(','));
}

// Links the open ticket as a child of the ticket whose option starts with the INC number.
async function linkTo(sim, parentId) {
  const select = sim.getByLabel('Link as related', { exact: false }).first();
  const labels = await select.getByRole('option').allInnerTexts();
  const label = labels.find((l) => l.startsWith(parentId));
  if (!label) throw new Error(`No link option starts with ${parentId}.`);
  await select.selectOption({ label });
  await btn(sim, 'Link').first().click();
}

async function writeFields(sim, short, long) {
  await sim.getByLabel(/^Short description/).first().fill(short);
  await sim.getByLabel(/^Description/).first().fill(long);
}

// ---- 1. student: module page to the first Prove It submit -------------------------------------
test('student: Learn It, Lab 2.5, Lab 2.6 and first Prove It submit (ST A2.01-A2.103)', async ({ studentPage: page }) => {
  test.setTimeout(2_400_000);
  const g = A.guided;

  // A2.01-A2.03: program page, Module 2 card, start.
  await page.goto(PROGRAM_URL);
  await seeNamed(ST, 'A2.01', page, [['title', 'Ticketing, Service Management & SLAs'], ['hours', '3.5 Hours hands-on'], ['module-count', '1 of 12 modules']]);
  const toggle = page.getByRole('button', { name: /View curriculum blocks and labs for Ticketing, Service Management & SLAs/ });
  await toggle.click();
  await seeAll(ST, 'A2.02', page, ['Skills Developed', 'Ticket Management', 'Anatomy of a Ticket: Fields, Categories & Status', 'Impact, Urgency, Priority & SLAs', 'Lab 2.5 · Guided Lab: Queue Shift', 'Lab 2.6 · Practice Tickets', 'Prove It: Queue Shift']);
  await toggle.click();
  const moduleLinks = page.getByRole('link', { name: /^(Start|Continue|Review) Module$/ });
  const hrefs = await moduleLinks.evaluateAll((els) => els.map((el) => el.getAttribute('href')));
  const at = hrefs.findIndex((h) => /\/module\/2$/.test(h));
  await soft(at, 'ST A2.01 card :: Module 2 card has a module link').toBeGreaterThanOrEqual(0);
  await ST('A2.01 action', moduleLinks.nth(at).filter({ hasText: /^Start Module$/ }));
  await moduleLinks.nth(at).click();
  await expect(page).toHaveURL(/#\/program\/it-support\/module\/2$/);

  // A2.04-A2.07: top bar, header card, progress and step groups.
  await ST('A2.04', accountButton(page));
  await accountButton(page).click();
  await seeAll(ST, 'A2.04', page, ['Module Home', 'Curriculum Home', 'Message Instructor', 'Sign Out']);
  await page.keyboard.press('Escape');
  await seeAll(ST, 'A2.05', page, ['Module 2 · 3 Hours 30 Minutes · Week 1', 'Ticketing, Service Management and SLAs', '0/2 Done', '0/1 Passed']);
  await seeAll(ST, 'A2.06', page, ['Your Progress', 'Your Modules', 'Up Next', 'Sources & Further Reading']);
  for (const group of [/^Practice It/, /^Prove It/]) {
    const header = btn(page, group);
    if ((await header.getAttribute('aria-expanded')) === 'false') await header.click();
  }
  for (const name of [/2\.4 · Knowledge Check/, /2\.6 · Practice Tickets/, /2\.7 · Assessment Lab/]) {
    await page.getByRole('link', { name }).click();
  }

  // A2.08-A2.10: the three lab sections before any lab is done.
  await seeAll(ST, 'A2.08', page, ['Prove It · Assessment Lab · instructor reviewed', 'Work Lab 2.5, the guided lab, first: it prepares you for this.', 'Press Submit in the simulator when you finish the queue.']);
  await seeAll(ST, 'A2.09', page, ['Practice: not graded. Feedback only, no score.', 'Complete the guided walkthrough in the simulator to finish this lab.']);
  await seeAll(ST, 'A2.10', page, ['Finish all three tickets: resolve or escalate each one.']);

  // A2.11-A2.31: three readings, one page at a time. Every page's check is
  // answered by trying each option until it says Correct (no answers in here).
  const readings = [
    { id: 'A2.12', row: /2\.1 · A Ticket’s Life in ServiceNow/, pages: ['What a Ticket Is', 'The Fields You Fill In', 'States: Whose Move Is It?', 'Rules for Each State'] },
    { id: 'A2.19', row: /2\.2 · Impact, Urgency, Priority and SLAs/, pages: ['Impact, Urgency and Priority', 'The Priority Matrix', 'SLA Targets', 'SLA Rules for the Simulator', 'Writing a Reason for a Priority', 'Linking Related Tickets (Parent and Child)', 'Rewriting a Weak Ticket'] },
    { id: 'A2.25', row: /2\.3 · Writing for Two Audiences and Using the Knowledge Base/, pages: ['Work Notes and Customer Notes', 'The Northstar Ticket Note Standard', 'Who Owns What: Assignment Groups', 'Incident or Request?', 'Using the Knowledge Base'] },
  ];
  for (const reading of readings) {
    await page.getByRole('link', { name: reading.row }).click();
    for (const [i, title] of reading.pages.entries()) {
      await ST(reading.id, page.getByRole('heading', { level: 2, name: title, exact: true }));
      // One to three questions, each its own group of options.
      const questions = page.getByRole('region', { name: 'Check Your Understanding' }).getByRole('group');
      for (let q = 0; q < await questions.count(); q += 1) {
        const options = questions.nth(q).getByRole('button');
        // Its "Correct." line follows the group, in the same question block.
        for (let o = 0; o < await options.count(); o += 1) {
          await options.nth(o).click();
          // The feedback line is refilled a moment after the click.
          const feedback = page.getByRole('region', { name: 'Check Your Understanding' }).getByText(/^(Correct|Not quite)\.$/).nth(q);
          await expect(feedback).toBeVisible();
          if (await feedback.textContent() === 'Correct.') break;
        }
        await ST(reading.id, page.getByRole('region', { name: 'Check Your Understanding' }).getByText('Correct.').nth(q));
      }
      if (i < reading.pages.length - 1) await btn(page, 'Next Page').click();
    }
    await ST('A2.31', txt(page, 'You Finished the Lesson'));
    await page.getByRole('link', { name: 'Module 2', exact: true }).click();
  }

  // A2.32-A2.40: knowledge check, first picks wrong on 1 and 2, then retake all right.
  await ST('A2.32', txt(page, 'Five questions on the two lessons.'));
  await answerQuiz(page, A.quiz, 'A2.33-A2.37', true);
  await ST('A2.38', txt(page, A.quizRetake));
  await btn(page, 'Start again').last().click();
  await answerQuiz(page, A.quiz, 'A2.40', false);
  await ST('A2.40', txt(page, A.quizDone));

  // A2.41-A2.42: sources and placeholder text.
  await seeAll(ST, 'A2.41', page, ['Further Reading', 'CompTIA A+ Certification']);
  await soft(page.getByText('To be confirmed'), 'ST A2.42 placeholder :: no "To be confirmed" text on the module page').toHaveCount(0);

  // A2.43-A2.69: Lab 2.5 coached walkthrough.
  const [coach] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Start Lab 2.5 walkthrough' }).click()
  ]);
  await ST('A2.43 step-count', txt(coach, /step 1 of 11/), { timeout: 30000 });
  await seeNamed(ST, 'A2.43', coach, [['title', 'See the whole queue'], ['queue-tab', 'Ticket Queue'], ['new-shift', 'Generate new shift']]);
  for (const col of ['Priority', 'SLA due', 'Category', 'Caller', 'Created']) await coach.getByRole('checkbox', { name: col, exact: true }).check();
  await ST('A2.44', txt(coach, /step 2 of 11/));
  for (const t of g.tickets) {
    await openTicket(coach, t.id);
    for (const [n, step] of t.steps.entries()) await runStep(coach, `A2.45 ${t.id.toLowerCase()}`, step, n + 1);
    await backToQueue(coach);
  }
  // Step 4: link INC0010160 under INC0010159, rewrite, then rate it as its parent.
  await openTicket(coach, g.link.child);
  await linkTo(coach, g.link.option);
  await ST('A2.53', txt(coach, `Child of ${g.link.parent}`));
  await btn(coach, 'Remove link').click();
  await ST('A2.53', btn(coach, 'Link').first());
  await linkTo(coach, g.link.option);
  await writeFields(coach, g.rewriteWrong.short, g.rewriteWrong.long);
  await btn(coach, 'Save and check').click();
  await ST('A2.54', txt(coach, g.rewriteWrong.expect));
  await writeFields(coach, g.rewrite.short, g.rewrite.long);
  await btn(coach, 'Save and check').click();
  await ST('A2.54', txt(coach, g.rewrite.expect));
  await coach.getByLabel(/^Impact/).first().selectOption({ label: g.parentRating.impact });
  await coach.getByLabel(/^Urgency/).first().selectOption({ label: g.parentRating.urgency });
  await ST('A2.55', txt(coach, g.parentRating.expect));
  await backToQueue(coach);
  // Step 5: queue order.
  await coach.getByLabel(/^Sort by/).selectOption({ label: 'Priority' });
  await coach.getByLabel('Then sort by', { exact: true }).selectOption({ label: 'SLA due' });
  await ST('A2.56', txt(coach, 'Your work order'));
  await coach.getByLabel(/^Sort by/).selectOption({ label: 'Created' });
  await btn(coach, "Start from the list's sort").click();
  await btn(coach, 'Check order').click();
  await ST('A2.57', txt(coach, g.orderWrongMsg));
  await setOrder(coach, g.orderRight);
  await btn(coach, 'Check order').click();
  await ST('A2.58', txt(coach, g.orderOk));
  // Step 6: SOC.
  await openTicket(coach, 'INC0010163');
  await coach.getByRole('textbox', { name: /Reported/ }).fill('fixed');
  await btn(coach, 'Add work note').click();
  await ST('A2.59 wrong note', txt(coach, g.socNeeds));
  await coach.getByRole('textbox', { name: /Reported/ }).fill(g.socNote);
  await btn(coach, 'Add work note').click();
  await coach.getByLabel(/^Assignment group/).selectOption({ label: g.socGroup });
  await btn(coach, 'Assign to group').click();
  await seeAll(ST, 'A2.59', coach, ['Escalated', g.socGroup]);
  await backToQueue(coach);
  // Step 7 and 8: pause on INC0010162.
  await openTicket(coach, 'INC0010162');
  await coach.getByRole('textbox', { name: /^Hi .*…/ }).fill(g.onHoldComment);
  await btn(coach, 'Add customer comment').click();
  await ST('A2.60', txt(coach, 'Customer comment added.'));
  await btn(coach, 'Assign to me').first().click();
  await seeAll(ST, 'A2.61', coach, ['In Progress', process.env.E2E_STUDENT_NAME || 'Riley Morgan']);
  await btn(coach, 'Apply state').click();
  await ST('A2.61', txt(coach, 'Choose the next state first.'));
  await coach.getByLabel(/^State/).selectOption({ label: 'On Hold' });
  await btn(coach, 'Apply state').click();
  await ST('A2.61', txt(coach, 'Choose an On Hold reason first.'));
  await coach.getByLabel('On Hold reason (only for On Hold)').selectOption({ label: g.holdReason });
  await btn(coach, 'Apply state').click();
  await seeAll(ST, 'A2.61', coach, [g.holdState, 'Paused']);
  await backToQueue(coach);
  // Step 8: knowledge article on INC0010159.
  await openTicket(coach, 'INC0010159');
  await coach.getByRole('textbox', { name: /e\.g\. locked out/ }).fill(g.wifiKb.search);
  await btn(coach, 'Search').click();
  await ST('A2.62', txt(coach, g.wifiKb.open));
  await btn(coach, 'Open').first().click();
  await ST('A2.62', txt(coach, g.wifiKb.text));
  await btn(coach, 'Attach knowledge').click();
  await ST('A2.62', txt(coach, g.wifiKb.open));
  await backToQueue(coach);
  // Step 9: two audiences on INC0010158.
  await openTicket(coach, 'INC0010158');
  await coach.getByRole('textbox', { name: /^Hi .*…/ }).fill(g.badComment);
  await btn(coach, 'Add customer comment').click();
  await ST('A2.63', txt(coach, g.badCommentMsg));
  await coach.getByRole('textbox', { name: /^Hi .*…/ }).fill(g.goodComment);
  await btn(coach, 'Add customer comment').click();
  await ST('A2.63', txt(coach, 'Customer comment added.'));
  await coach.getByRole('textbox', { name: /Reported/ }).fill(g.sam158Note);
  await btn(coach, 'Add work note').click();
  await coach.getByLabel(/^Assignment group/).selectOption({ label: g.p1Group });
  await btn(coach, 'Assign to group').click();
  await seeAll(ST, 'A2.64', coach, ['Escalated', g.p1Group]);
  await backToQueue(coach);
  // Step 10: resolve INC0010162 and write the knowledge draft.
  await openTicket(coach, 'INC0010162');
  await seeAll(ST, 'A2.65', coach, ['Priya Shah', g.reply162]);
  await coach.getByLabel(/^State/).selectOption({ label: 'Resolved' });
  await btn(coach, 'Apply state').click();
  await ST('A2.66', txt(coach, 'Choose a resolution code before you resolve this ticket.'));
  await coach.getByLabel(/Resolution code/).first().selectOption({ label: g.resolutionCode });
  await btn(coach, 'Apply state').click();
  await ST('A2.66', txt(coach, 'Write the resolution notes before you resolve this ticket: why and how it was closed.'));
  await coach.getByLabel('Resolution notes (required to resolve)').fill(g.resolutionNotes);
  await btn(coach, 'Apply state').click();
  await seeAll(ST, 'A2.66', coach, ['Resolved', 'Met / stopped']);
  await btn(coach, 'Create knowledge draft').click();
  await ST('A2.67', txt(coach, 'Give the knowledge draft a title that names the symptom and the fix or workaround.'));
  await coach.getByLabel('Knowledge draft title').fill(g.kbTitle);
  await coach.getByLabel('Symptom').fill(g.kbText);
  await btn(coach, 'Create knowledge draft').click();
  await seeAll(ST, 'A2.67', coach, ['Knowledge draft', g.kbTitle]);
  // Step 11: finish.
  await btn(coach, 'Finish').click();
  await page.bringToFront();
  await seeAll(ST, 'A2.68', page, [/Lab 2\.5: Complete · /, '1/2 Done'], { timeout: 30000 });
  const [review] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Review the walkthrough' }).click()
  ]);
  await ST('A2.69', txt(review, /step 1 of 11/), { timeout: 30000 });
  await review.close();
  await soft(txt(page, 'Work Lab 2.5, the guided lab, first: it prepares you for this.'), 'ST A2.69 gate line is gone').toHaveCount(0);
  await ST('A2.69', page.getByRole('link', { name: 'Start the Prove It' }));

  // A2.70-A2.88: Lab 2.6 practice tickets.
  const pr = A.practice;
  const [practice] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Open the practice tickets' }).click()
  ]);
  for (const id of pr.tickets) await ST('A2.70', txt(practice, id), { timeout: 30000 });
  await seeAll(ST, 'A2.70', practice, ['Shift clock: Wed 13:00', 'Still needs work today:']);
  await soft(btn(practice, 'Next day'), 'ST A2.70 Next day starts disabled').toBeDisabled();

  // INC0010155 (Omar)
  await openTicket(practice, 'INC0010155');
  for (const c of pr.omar.chat) { await btn(practice, c.q).click(); await ST('A2.71', txt(practice, c.a)); }
  await practice.getByRole('textbox', { name: /e\.g\. locked out/ }).fill(pr.omar.kb.search);
  await btn(practice, 'Search').click();
  await ST('A2.72', txt(practice, pr.omar.kb.open));
  await btn(practice, 'Open').first().click();
  await btn(practice, pr.omar.rightAction).click();
  await ST('A2.73', txt(practice, pr.omar.tooEarly));
  await btn(practice, 'Check my work').click();
  await ST('A2.74', txt(practice, pr.omar.criticalMsg));
  await practice.getByLabel(/^Catalog item/).selectOption({ label: pr.omar.catalog });
  await practice.getByLabel(/^Requested for/).selectOption({ label: pr.omar.requestedFor });
  await practice.getByLabel(/^Mailbox/).selectOption({ label: pr.omar.mailbox });
  await practice.getByLabel(/^Permission/).selectOption({ label: pr.omar.permission });
  await btn(practice, 'Convert to Request').click();
  await seeAll(ST, 'A2.75', practice, ['Canceled – Converted', pr.omar.ritm, pr.omar.approve, 'Approval: Approved']);
  await btn(practice, pr.omar.ownerAction).click();
  await ST('A2.76', txt(practice, pr.omar.ownerMsg));
  await btn(practice, pr.omar.rightAction).click();
  await ST('A2.76', txt(practice, pr.omar.rightMsg));
  await practice.getByRole('textbox', { name: /Reported/ }).fill(pr.omar.note);
  await btn(practice, 'Add work note').click();
  await practice.getByRole('textbox', { name: /^Hi .*…/ }).fill(pr.omar.badComment);
  await btn(practice, 'Add customer comment').click();
  await ST('A2.77', txt(practice, pr.omar.kb.open));
  await practice.getByRole('textbox', { name: /^Hi .*…/ }).fill(pr.omar.comment);
  await btn(practice, 'Add customer comment').click();
  await btn(practice, 'Close the request (Closed Complete)').click();
  await ST('A2.77', txt(practice, 'Closed Complete'));
  await backToQueue(practice);

  // INC0010412 (Ines)
  await openTicket(practice, 'INC0010412');
  await ST('A2.78', txt(practice, pr.ines.reply));
  for (const c of pr.ines.chat) { await btn(practice, c.q).click(); await ST('A2.78', txt(practice, c.a)); }
  await writeFields(practice, pr.ines.shortWrong, 'Reception badge printer stuck');
  await btn(practice, 'Save and check').click();
  await ST('A2.79', txt(practice, 'Check that it says'));
  await writeFields(practice, pr.ines.shortRight, 'Reception badge printer stuck again after yesterday’s fix.');
  await btn(practice, 'Save and check').click();
  await ST('A2.79', txt(practice, 'The rewrite has every part:'));
  await practice.getByLabel(/^Assignment group/).selectOption({ label: pr.ines.group });
  await btn(practice, 'Assign to group').click();
  await btn(practice, 'Check my work').click();
  await seeAll(ST, 'A2.80', practice, ['Escalated', pr.ines.missing1, pr.ines.missing2]);
  for (const child of ['INC0010431', 'INC0010433']) {
    await backToQueue(practice);
    await openTicket(practice, child);
    await linkTo(practice, 'INC0010412');
    await ST('A2.81', txt(practice, 'Child of INC0010412'));
    await backToQueue(practice);
    await openTicket(practice, 'INC0010412');
    await btn(practice, /^Check (again|my work)$/).first().click();
  }
  await soft(txt(practice, pr.ines.missing2), 'ST A2.81 both links are made').toHaveCount(0);
  await practice.getByRole('textbox', { name: /Reported/ }).fill(pr.ines.note);
  await btn(practice, 'Add work note').click();
  await practice.getByRole('textbox', { name: /^Hi .*…/ }).fill(pr.ines.comment);
  await btn(practice, 'Add customer comment').click();
  await btn(practice, /^Check (again|my work)$/).first().click();
  await ST('A2.82', txt(practice, 'Escalated'));
  await backToQueue(practice);

  // INC0010377 (Marcus)
  await openTicket(practice, 'INC0010377');
  await seeAll(ST, 'A2.83', practice, [g.holdState, 'Paused', '1 so far']);
  await btn(practice, 'Log contact attempt').click();
  await ST('A2.84', txt(practice, 'Choose how you tried to reach the caller.'));
  await practice.getByLabel('How you tried to reach the caller').selectOption({ label: pr.marcus.attempt2 });
  await btn(practice, 'Log contact attempt').click();
  await ST('A2.84', txt(practice, '2 so far'));
  await backToQueue(practice);
  await ST('A2.85', btn(practice, 'Next day'));
  await soft(btn(practice, 'Next day'), 'ST A2.85 Next day is enabled').toBeEnabled();
  await btn(practice, 'Next day').click();
  await seeAll(ST, 'A2.85', practice, ["It's Thu 13:00.", 'Shift clock: Thu 13:00']);
  await openTicket(practice, 'INC0010377');
  await practice.getByLabel('How you tried to reach the caller').selectOption({ label: pr.marcus.attempt });
  await btn(practice, 'Log contact attempt').click();
  await ST('A2.86', txt(practice, '3 so far'));
  await practice.getByRole('textbox', { name: /Reported/ }).fill(pr.marcus.note);
  await btn(practice, 'Add work note').click();
  await practice.getByRole('textbox', { name: /^Hi .*…/ }).fill(pr.marcus.comment);
  await btn(practice, 'Add customer comment').click();
  await practice.getByLabel(/Resolution code/).first().selectOption({ label: pr.marcus.code });
  await practice.getByLabel('Resolution notes (required to resolve)').fill(pr.marcus.notes);
  await practice.getByLabel(/^State/).selectOption({ label: 'Resolved' });
  await btn(practice, 'Apply state').click();
  await seeAll(ST, 'A2.86', practice, ['Resolved', 'Met / stopped']);
  await backToQueue(practice);
  await ST('A2.87', txt(practice, /You.ve finished every ticket/));
  await ST('A2.87', txt(practice, 'Practice complete (not graded).'), { timeout: 30000 });
  await page.bringToFront();
  await ST('A2.88', txt(page, /Lab 2\.6: Complete · /));
  await ST('A2.88', txt(page, '2/2 Done'));
  await toProgram(page);
  await seeAll(ST, 'A2.89', page, ['Practice Submitted', 'Continue Module']);

  // A2.90-A2.101: Prove It, first (weak) attempt.
  const p = A.prove;
  await page.goto(MODULE_URL);
  await seeAll(ST, 'A2.90', page, ['Prove It: Queue Shift', 'Press Submit in the simulator when you finish the queue.']);
  await soft(txt(page, 'See your score and feedback'), 'ST A2.90 no score link yet').toHaveCount(0);
  const [prove] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Start the Prove It' }).click()
  ]);
  await ST('A2.91', txt(prove, 'Ticket Queue'), { timeout: 30000 });
  await seeAll(ST, 'A2.91', prove, ['Prove It. Work this queue on your own', ...p.queueFirst]);
  await ST('A2.92', txt(prove, 'Your work order'));
  const submit = btn(prove, /^(Re)?[Ss]ubmit for faculty review$/);
  await soft(submit, 'ST A2.92 submit is disabled before any work').toBeDisabled();
  await ST('A2.92', txt(prove, /Still needed:/));
  await openTicket(prove, p.queueFirst[0]);
  await seeAll(ST, 'A2.93', prove, ['Requester statement', 'Ticket replies', 'Reason', 'Ticket fields', 'Monica Hall']);
  await backToQueue(prove);
  const triage = async (sim, id, v) => {
    await openTicket(sim, id);
    await sim.getByLabel(/^Impact/).first().selectOption({ label: v.impact });
    await sim.getByLabel(/^Urgency/).first().selectOption({ label: v.urgency });
    await sim.getByLabel(/^Class/).first().selectOption({ label: v.class });
    if (v.parent) await sim.getByLabel(/^Parent ticket/).selectOption({ label: v.parent });
    await backToQueue(sim);
  };
  // Decision (QA doc is unclear): the student steps A2.95-A2.97 say weak triage, but the instructor
  // steps A2.10, A2.12 and A2.16 describe this same attempt with the right triage (61 of 61, queue
  // table with P1/P2/P4/P5) and weak writing only. The instructor steps are followed.
  const byId = Object.fromEntries(p.triage.map((t) => [t.id, t]));
  for (const id of p.queueFirst.slice(0, 3)) await triage(prove, id, byId[id]);
  await ST('A2.95', txt(prove, 'A new ticket arrived in the queue.'));
  await ST('A2.95', txt(prove, p.newTicket));
  for (const id of [p.newTicket, ...p.queueFirst.slice(3)]) await triage(prove, id, byId[id]);
  await openTicket(prove, 'INC0010465');
  await writeFields(prove, p.weakRewrite.short, p.weakRewrite.long);
  await backToQueue(prove);
  await setOrder(prove, p.order);
  // Weak writing: the weak reason on every ticket the portal asks a reason for.
  for (const id of [p.newTicket, 'INC0010462', 'INC0010465', 'INC0010461']) {
    await openTicket(prove, id);
    await prove.getByLabel(/^Reason/).fill(p.weakReason);
    await backToQueue(prove);
  }
  await soft(submit, 'ST A2.101 submit is enabled when the work is done').toBeEnabled();
  await submit.click();
  await seeAll(ST, 'A2.101', prove, ['Submitted for faculty review', "Your instructor has your work. This page only shows this browser's copy."]);

  // A2.102-A2.103: course page after the submit.
  await page.bringToFront();
  await ST('A2.102', txt(page, /Prove It submitted .*, waiting for instructor review/), { timeout: 30000 });
  await soft(page.getByRole('link', { name: 'Start the Prove It' }), 'ST A2.102 start link is gone').toHaveCount(0);
  await ST('A2.102', txt(page, '0/1 Passed'));
  await toProgram(page);
  await seeAll(ST, 'A2.103', page, ['Submitted for Faculty Review', 'Continue Module', '1 of 1 required lab submitted', 'Prove It: Queue Shift: waiting on your instructor.', 'The next module unlocks as soon as your instructor approves the remaining lab.', 'Locked']);
});

// ---- 2. instructor: open the attempt and Return it -------------------------------------------
test('instructor: review the first Prove It attempt and Return it (IN A2.02-A2.21)', async ({ instructorPage: page }) => {
  test.setTimeout(600_000);
  const studentId = (loadLogins().STAGING_STUDENT_EMAIL || '').trim();
  const card = () => page.getByRole('article').filter({ hasText: studentId });
  const ins = A.instructor;
  await page.goto(TRACK_URL);
  await IN('A2.01', txt(page, 'Course Dashboard'), { timeout: 30000 });
  await control(page, /Lab Attempts/).click();
  await seeAll(IN, 'A2.02', page, ['awaiting your review.', "Each pill is a module phase's latest attempt — click one to open it.", 'Under review', 'Passed', 'Returned / failed', 'Not reviewed (replaced)']);
  const filter = page.getByRole('searchbox', { name: 'Filter by student ID' });
  await filter.fill(studentId);
  await IN('A2.03', txt(page, studentId));
  await filter.fill('zzz-no-such-student');
  await soft(shown(page, studentId), 'IN A2.03 wrong id hides every card').toHaveCount(0);
  await filter.fill(studentId);
  await IN('A2.04', btn(page, /^Module 2 · PRACTICE IT/));
  await IN('A2.04', btn(page, /^Module 2 · PROVE IT/));

  // Practice It sheets (Lab 2.6 and Lab 2.5).
  const openPill = async (name) => {
    const pill = btn(page, name);
    if ((await pill.getAttribute('aria-expanded')) !== 'true') await pill.click();
  };
  await openPill(/^Module 2 · PRACTICE IT/);
  await seeAll(IN, 'A2.05', page, ['Module 02 · Ticketing, Service Management & SLAs · PRACTICE IT', 'Earlier attempts (1)', 'Autograded', 'No score']);
  await txt(page, 'Module 02 · Lab 2.6 · Practice Tickets').or(txt(page, 'Lab 2.6 · Practice Tickets')).first().click();
  await seeAll(IN, 'A2.06', page, ['Submission sheet', 'How to read this sheet', 'Practice completion', 'Tickets finished', 'HD-2155', 'HD-2156', 'HD-2157']);
  await soft(btn(page, 'Approve'), 'IN A2.06 no Approve button on a practice sheet').toHaveCount(0);
  await txt(page, 'Earlier attempts (1)').click();
  await shown(page, /Module 2 · PRACTICE IT · Attempt 1 of 1/).last().click();
  await seeAll(IN, 'A2.07', page, ['This is a recommendation. Your decision below is final.', 'Work order', 'What we looked for', 'Technical record']);
  await btn(page, 'Close').first().click();

  // Prove It review card.
  await openPill(/^Module 2 · PROVE IT/);
  await seeAll(IN, 'A2.08', page, ['Module 02 · Ticketing, Service Management & SLAs · PROVE IT', 'Attempt 1 of 1', 'Prove It: Queue Shift']);
  await seeAll(IN, 'A2.09', page, ["Student's written work · rewrite of INC0010465 (HD-2138)", 'Rewritten short description', 'Rewritten description', "Student's reasons", 'Reason on INC0010464 (HD-2139) (place 1)', 'Reason on INC0010462 (HD-2137) (place 2)']);
  await seeAll(IN, 'A2.10', page, ["Student's queue, in their work order", 'INC0010464 (HD-2139)', 'INC0010462 (HD-2137)', 'INC0010465 (HD-2138)', 'INC0010461 (SEC-2142)', 'INC0010463 (HD-2141)', 'INC0010460 (SR-2140)']);
  await seeAll(IN, 'A2.11', page, ['What the student did in the simulator', 'Time used', 'Work order moves', 'New ticket']);
  await seeAll(IN, 'A2.12', page, ['System rubric (recommendation, your review decides)', /Scored by the system at submit · Key /, 'Triage', 'Documentation and communication']);
  await IN('A2.12', txt(page, ins.returnAutoLine));
  await seeAll(IN, 'A2.13', page, ['Rubric hdesk-its-10-prove-v1', 'Each competency can earn partial credit', 'Efficiency feedback (earns no points)', 'Notes to the student (a return needs at least one note)', 'Full raw result']);
  const approve = vis(btn(page, 'Approve'));
  const ret = vis(btn(page, 'Return')).first();
  await soft(approve, 'IN A2.13 Approve is disabled at first').toBeDisabled();
  await soft(ret, 'IN A2.13 Return is disabled at first').toBeDisabled();

  const critical = vis(page.getByRole('checkbox', { name: 'Critical error' }));
  await critical.check();
  await seeAll(IN, 'A2.14', page, ['A critical error is an automatic zero', 'Reason (required)', 'Critical error: automatic zero']);
  await critical.uncheck();
  await soft(shown(page, 'Reason (required)'), 'IN A2.14 reason-hides :: reason box hides when unticked').toHaveCount(0);
  await IN('A2.15', txt(page, 'Enter the rewritten ticket (seven elements, 3 each) and reasons for the top two (9 each) scores by hand.'));

  const ack = vis(page.getByRole('checkbox', { name: /I have read the student's rewritten ticket and every reason they wrote/ }));
  for (const [name, val] of Object.entries(ins.returnWriting)) await points(page, name).fill(val);
  const why = vis(page.getByRole('textbox', { name: /^Justification \(required below full points\)$/ }));
  if (!(await why.inputValue())) await why.fill(ins.returnWhy);
  await IN('A2.16', txt(page, 'Tick that you have read the student\'s writing.'));
  await soft(ret, 'IN A2.16 Return stays disabled until the box is ticked').toBeDisabled();
  await ack.check();
  await IN('A2.16', txt(page, ins.returnTotalLine));
  await IN('A2.16', txt(page, ins.returnBelow));
  await soft(approve, 'IN A2.16 Approve stays disabled below 70%').toBeDisabled();
  await soft(ret, 'IN A2.16 Return is enabled').toBeEnabled();

  const triagePoints = points(page, 'Triage');
  await triagePoints.fill('70');
  await IN('A2.17', txt(page, "Points must be whole numbers from 0 to each competency's maximum."));
  await soft(ret, 'IN A2.17 Return is disabled with 70').toBeDisabled();
  await triagePoints.fill(ins.returnPoints.Triage);
  await soft(ret, 'IN A2.17 Return is enabled again').toBeEnabled();

  const efficiency = vis(page.getByRole('textbox', { name: /Efficiency feedback/ }));
  await efficiency.fill('You used most of the time box.');
  await soft(efficiency, 'IN A2.18 efficiency text stays').toHaveValue('You used most of the time box.');

  await ret.click();
  const notSaved = txt(page, 'Not saved: Write at least one note so the student knows what to redo and why.');
  const returnedPill = btn(page, /^Module 2 · PROVE IT.*Returned/);
  await expect(notSaved.or(returnedPill)).toBeVisible({ timeout: 30000 });
  if (await notSaved.isVisible()) {
    await vis(page.getByRole('textbox', { name: /Notes to the student/ })).fill(ins.returnNote);
    await ret.click();
  } else {
    // The portal saved the Return with no note. Recorded as a difference; the student block then
    // reads the feedback lines that came from the justification boxes instead of a typed note.
    mismatches.push('IN A2.19 empty-note :: Return with an empty note was saved instead of refused with "Not saved: Write at least one note ..."');
    state.returnedWithoutNote = true;
  }
  await IN('A2.19', txt(page, /Returned/), { timeout: 30000 });
  await IN('A2.19', btn(page, new RegExp(`^Module 2 · PROVE IT.*Returned · ${esc(ins.returnedScore)}`)));

  await openPill(/^Module 2 · PROVE IT/);
  await seeAll(IN, 'A2.20', page, [`Current decision: Returned ${ins.returnedScore}`, `Official grade: ${ins.returnedScore} · Returned`, ...(state.returnedWithoutNote ? [] : ['Notes sent to the student']), 'Open redo requests', "Waiting for the student's new attempt."]);
  await soft(btn(page, 'Approve without resubmission'), 'IN A2.20 no approve-without-resubmission button').toHaveCount(0);

  await control(page, 'Student Progress').click();
  await card().getByRole('button', { name: 'View details' }).click();
  await seeAll(IN, 'A2.21', page, ['Admin override', 'Returned']);
  for (const n of ['Mark complete (override)', 'Remove override', 'Save Progress File']) await soft(shown(page, n), `IN A2.21 no "${n}"`).toHaveCount(0);
});

// ---- 3. student: read the return, redo and resubmit ------------------------------------------
test('student: read the return, redo the Prove It and resubmit (ST A2.105-A2.112)', async ({ studentPage: page }) => {
  test.setTimeout(900_000);
  const p = A.prove;
  const s = A.student;
  await page.goto(MODULE_URL);
  await ST('A2.105', txt(page, /Prove It returned for revision/), { timeout: 30000 });
  await seeAll(ST, 'A2.105', page, ['Returned for revision: Prove It: Queue Shift', 'Reopen the Prove It', 'You can resubmit once for each return.', '0/1 Passed', 'Returned']);
  await page.getByRole('button', { name: 'See your marked lab' }).or(page.getByRole('link', { name: 'See your marked lab' })).first().click();
  const dialog = page.getByRole('dialog', { name: 'Your marked lab' });
  await ST('A2.106', dialog, { timeout: 30000 });
  await seeAll(ST, 'A2.106', dialog, ['Prove It: Queue Shift: Returned for revision', s.returnedScoreLine, s.returnedTriage, "Your instructor's feedback"]);
  if (!state.returnedWithoutNote) await ST('A2.106', txt(dialog, A.instructor.returnNote));
  await btn(dialog, 'Close').click();
  await toProgram(page);
  await seeAll(ST, 'A2.107', page, ['Returned for Revision', 'Continue Module', 'Prove It: Queue Shift returned for revision.', 'Locked']);

  await page.goto(MODULE_URL);
  const [prove] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Reopen the Prove It' }).click()
  ]);
  await ST('A2.108', txt(prove, p.queueFirst[0]), { timeout: 30000 });
  await ST('A2.108', btn(prove, 'Resubmit for faculty review'));
  await ST('A2.108', txt(prove, 'Your instructor returned this Prove It. Their notes are on your course page.'));

  const triage = async (sim, v) => {
    await openTicket(sim, v.id);
    await sim.getByLabel(/^Impact/).first().selectOption({ label: v.impact });
    await sim.getByLabel(/^Urgency/).first().selectOption({ label: v.urgency });
    await sim.getByLabel(/^Class/).first().selectOption({ label: v.class });
    if (v.parent) await sim.getByLabel(/^Parent ticket/).selectOption({ label: v.parent });
    await ST('A2.109 priority', txt(sim, new RegExp(`${v.priority} `)));
    await backToQueue(sim);
  };
  for (const v of p.triage) await triage(prove, v);
  await seeNamed(ST, 'A2.109', prove, [['parent-label', 'Parent of INC0010465'], ['child-label', 'Child of INC0010462']]);

  await setOrder(prove, p.order);
  await openTicket(prove, 'INC0010464');
  await prove.getByLabel(/^Reason/).fill(p.reason464);
  await backToQueue(prove);
  await openTicket(prove, 'INC0010462');
  await prove.getByLabel(/^Reason/).fill(p.reason462);
  await backToQueue(prove);
  for (const id of ['INC0010465', 'INC0010461']) {
    await openTicket(prove, id);
    await prove.getByLabel(/^Reason/).fill(p.reasonOther);
    if (id === 'INC0010465') await writeFields(prove, p.rewrite.short, p.rewrite.long);
    await backToQueue(prove);
  }
  await soft(txt(prove, /Still needed:.*a reason on/), 'ST A2.110 the submit note asks for no more reasons').toHaveCount(0);
  await btn(prove, 'Resubmit for faculty review').click();
  await seeAll(ST, 'A2.111', prove, ['Submitted for faculty review', "Your instructor has your work. This page only shows this browser's copy."]);

  await page.bringToFront();
  await page.goto(MODULE_URL);
  await ST('A2.112', txt(page, /Prove It submitted .*, waiting for instructor review/), { timeout: 30000 });
  await soft(page.getByRole('link', { name: 'Reopen the Prove It' }), 'ST A2.112 reopen link is gone').toHaveCount(0);
  await soft(txt(page, 'Returned for revision: Prove It: Queue Shift'), 'ST A2.112 return notice is gone').toHaveCount(0);
});

// ---- 4. instructor: open the second attempt and Approve it -----------------------------------
test('instructor: review the second Prove It attempt and Approve it (IN A2.23-A2.31)', async ({ instructorPage: page }) => {
  test.setTimeout(600_000);
  const studentId = (loadLogins().STAGING_STUDENT_EMAIL || '').trim();
  const card = () => page.getByRole('article').filter({ hasText: studentId });
  const ins = A.instructor;
  await page.goto(TRACK_URL);
  await control(page, /Lab Attempts/).click();
  await page.getByRole('searchbox', { name: 'Filter by student ID' }).fill(studentId);
  await IN('A2.23', txt(page, '1 under review'));
  await IN('A2.23', btn(page, /^Module 2 · PROVE IT/));
  await soft(shown(page, "Waiting for the student's new attempt."), 'IN A2.23 no open redo request').toHaveCount(0);
  const pill = btn(page, /^Module 2 · PROVE IT/);
  if ((await pill.getAttribute('aria-expanded')) !== 'true') await pill.click();
  await seeAll(IN, 'A2.24', page, ['Attempt 2 of 2', 'Earlier attempts (1)']);
  await txt(page, 'Earlier attempts (1)').click();
  await IN('A2.24', txt(page, 'Sent back for redo'));
  await seeAll(IN, 'A2.25', page, ["Student's written work · rewrite of INC0010465 (HD-2138)", A.prove.rewrite.short]);
  await IN('A2.26', txt(page, ins.approveAutoLine));
  await soft(vis(btn(page, 'Approve')), 'IN A2.27 Approve is disabled before writing scores').toBeDisabled();
  await IN('A2.27', txt(page, 'Enter the rewritten ticket (seven elements, 3 each) and reasons for the top two (9 each) scores by hand.'));

  for (const [name, val] of Object.entries(ins.approveWriting)) await points(page, name).fill(val);
  const why = vis(page.getByRole('textbox', { name: /^Justification \(required below full points\)$/ }));
  if (!(await why.inputValue())) await why.fill(ins.approveWhy);
  await IN('A2.28', txt(page, "Tick that you have read the student's writing."));
  await vis(page.getByRole('checkbox', { name: /I have read the student's rewritten ticket and every reason they wrote/ })).check();
  await IN('A2.28', txt(page, ins.approveTotalLine));
  await soft(vis(btn(page, 'Approve')), 'IN A2.28 Approve is enabled').toBeEnabled();

  await vis(page.getByRole('textbox', { name: /Notes to the student/ })).fill(ins.approveNote);
  await vis(btn(page, 'Approve')).click();
  await IN('A2.29', txt(page, `Current decision: Approved ${ins.approvedScore}`), { timeout: 30000 });
  await seeAll(IN, 'A2.29', page, [`Official grade: ${ins.approvedScore} · Approved`, 'Triage: 61 / 61', ins.approvedDocLine]);

  const again = page.getByText('Return for another attempt').filter({ visible: true }).first();
  await again.click();
  await seeAll(IN, 'A2.30', page, ['Use this if the approval was a mistake.', 'Why you are correcting this decision (kept in the record)', 'Note to the student (required)']);
  await again.click();

  await control(page, 'Student Progress').click();
  await card().getByRole('button', { name: 'View details' }).click();
  await IN('A2.31', txt(page, 'Pass'));
});

// ---- 5. student: read the pass, Module 3 opens -----------------------------------------------
test('student: read the pass and open Module 3 (ST A2.114-A2.118)', async ({ studentPage: page }) => {
  test.setTimeout(300_000);
  const s = A.student;
  await page.goto(MODULE_URL);
  await ST('A2.114', txt(page, s.passedStatus), { timeout: 30000 });
  await seeAll(ST, 'A2.114', page, ['See your score and feedback', '1/1 Passed', 'Passed', '100%']);
  await page.getByRole('button', { name: 'See your score and feedback' }).or(page.getByRole('link', { name: 'See your score and feedback' })).first().click();
  const dialog = page.getByRole('dialog', { name: 'Your marked lab' });
  await ST('A2.115', dialog, { timeout: 30000 });
  await seeAll(ST, 'A2.115', dialog, ['Prove It: Queue Shift: Passed', s.passedScoreLine, ...s.passedLines, "Your instructor's feedback", A.instructor.approveNote]);
  await btn(dialog, 'Close').click();
  await toProgram(page);
  await seeAll(ST, 'A2.116', page, ['Passed', 'Prove It: Queue Shift passed.', 'You passed this module. Open it to review your work.', 'Review Module', s.moduleProgress]);
  await ST('A2.116', page.getByRole('status', { name: /Module Passed: all required labs passed and reviewed by your instructor/ }).first());

  await ST('A2.117', txt(page, 'Customer Service, Documentation & Escalation'));
  const moduleLinks = page.getByRole('link', { name: /^(Start|Continue|Review) Module$/ });
  const hrefs = await moduleLinks.evaluateAll((els) => els.map((el) => el.getAttribute('href')));
  const at3 = hrefs.findIndex((h) => /\/module\/3$/.test(h));
  await soft(at3, 'ST A2.117 card :: Module 3 card has a module link').toBeGreaterThanOrEqual(0);
  await ST('A2.117 action', moduleLinks.nth(at3).filter({ hasText: /^Start Module$/ }));
  await moduleLinks.nth(at3).click();
  await expect(page).toHaveURL(/#\/program\/it-support\/module\/3$/);
  await ST('A2.118', txt(page, 'Customer Service, Documentation & Escalation'));
});

// ---- result: the steps that differ from the QA docs --------------------------------------------
// Portal differences found on staging, one per QA step. The last test passes only when the run
// finds exactly these: a new difference fails it, and so does a listed one that went away.
const KNOWN_PORTAL_DIFFERENCES = {
  'ST A2.01 action': 'Module 2 already shows "Continue Module" after Module 1 (same as Module 1 journey step A1.141).',
  'ST A2.01 hours': 'The Module 2 card does not show the text "3.5 Hours hands-on" (it uses the hours-and-minutes form, as the hero does).',
  'ST A2.43 title': 'The coach bar for step 1 does not show the title "See the whole queue" as visible text.',
  'ST A2.45 inc0010161-s11-1': 'On INC0010161 the second "Convert to Request" press (catalog item only) does not show "Choose who the request is for."; the portal converts at once and the coach returns to the queue.',
  'ST A2.45 inc0010161-s12-optional': 'Because the portal converts at once, the "Requested for" box is never offered.',
  'ST A2.45 inc0010161-s13-1': 'The request card text "Canceled – Converted" is not on screen: the coach has already returned to the queue.',
  'ST A2.45 inc0010161-s13-2': 'The request card text for the RITM number is not on screen: the coach has already returned to the queue.',
  'ST A2.45 inc0010161-s13-3': 'The request card text "Approval: Approved" is not on screen: the coach has already returned to the queue.',
  'ST A2.45 inc0010161-s13-4': 'The approver line (Caleb Wright) is not on screen: the coach has already returned to the queue.',
  'IN A2.14 reason-hides': 'After "Critical error" is unticked the "Reason (required)" row stays visible: its display class overrides the hidden attribute (same as Module 1).',
  'IN A2.19 empty-note': 'Return with an empty "Notes to the student" box is saved, not refused with "Not saved: Write at least one note ...".',
  'ST A2.109 parent-label': 'The queue does not show "Parent of INC0010465" on INC0010462; that text is on the parent ticket\'s own page.'
};

test('the steps that differ from the QA docs are exactly the known portal differences', async () => {
  const found = {};
  for (const m of mismatches) {
    const named = m.match(/^((?:ST|IN) A2\.\d+(?: [a-z0-9-]+)?) ::/);
    const id = named ? named[1] : (m.match(/^(?:ST|IN) A2\.\d+/) || [m.slice(0, 40)])[0];
    (found[id] = found[id] || []).push(m);
  }
  const known = Object.keys(KNOWN_PORTAL_DIFFERENCES);
  const added = Object.keys(found).filter((id) => !known.includes(id));  // 'ST A2.01 action' depends on the run mode (updated 2026-12-03). After the full chain
  // (hdesk-chain-m02) Module 2 already shows "Continue Module": the difference must be found.
  // In the standalone run (hdesk-m02) the admin unlocks Module 1 by override, Module 2 shows
  // "Start Module" (matches the QA doc), so the id must NOT be found. Any other mismatch fails.
  const standalone = test.info().project.name === 'hdesk-m02';
  const expected = standalone ? known.filter((id) => id !== 'ST A2.01 action') : known;
  const gone = expected.filter((id) => !found[id]);
  const wrongMode = standalone && found['ST A2.01 action'] ? ['ST A2.01 action'] : [];
  const detail = [
    ...added.map((id) => `NEW difference ${id}:\n  ${found[id].join('\n  ')}`),
    ...gone.map((id) => `GONE ${id}: it now matches the QA doc, so remove it from KNOWN_PORTAL_DIFFERENCES (${KNOWN_PORTAL_DIFFERENCES[id]})`),
    ...wrongMode.map((id) => `UNEXPECTED in the standalone run ${id}: Module 2 should show "Start Module" here, but the portal differs from the QA doc`)
  ].join('\n');
  expect(added.length + gone.length + wrongMode.length, detail).toBe(0);
});
