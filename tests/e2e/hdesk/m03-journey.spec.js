// Help Desk Module 3 journey (added 2026-12-02). Source: QA docs "Help Desk Student" and
// "Help Desk Instructor", section A3 (key its-11). Runs on hosted staging after hdesk-reset
// and the Module 1 and Module 2 journeys.
//
// This file holds no answers. Every choice, typed text and expected score is read at run time
// from .e2e-private/answers/hdesk-m03.json (git-ignored: the repo is public).
//
// Order (the instructor steps are the hand-offs between student blocks):
//   1. student    A3.01-A3.102  module page, Learn It, Lab 3.1, Lab 3.2, first Prove It submit
//   2. instructor A3.01-A3.18   open the attempt and Return it
//   3. student    A3.104-A3.112 read the return, redo and resubmit
//   4. instructor A3.20-A3.28   open the second attempt and Approve it
//   5. student    A3.114-A3.117 read the pass, Module 4 opens
// Skipped on purpose: sign-in and sign-out steps (the fixtures handle them).
// Failed soft checks are named "ST A3.xx" (student doc) or "IN A3.xx" (instructor doc). The last
// test compares them with KNOWN_PORTAL_DIFFERENCES.
const { test, expect } = require('../helpers/fixtures');
const { loadLogins } = require('../helpers/staging');
const { loadAnswers } = require('../helpers/private');

test.describe.configure({ mode: 'serial' });
test.use({ actionTimeout: 20000, navigationTimeout: 30000 });

const A = loadAnswers('hdesk-m03');

// ---- soft checks (same design as the Module 1 and 2 journeys) ---------------------------------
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

const state = { returnedWithoutNote: false, checked: new Set() };
// ---- helpers ---------------------------------------------------------------------------------
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const list = (v) => (Array.isArray(v) ? v : [v]);
const choiceName = (t) => new RegExp(`^[A-D]\\s+${esc(t)}$`);
const txt = (p, s) => p.getByText(s).filter({ visible: true }).first();
const shown = (p, s) => p.getByText(s).filter({ visible: true });
const vis = (loc) => loc.filter({ visible: true });
const points = (p, name) => vis(p.getByLabel(`${name} points`, { exact: true }));
const btn = (p, name) => p.getByRole('button', { name });
const control = (p, name) => p.getByRole('tab', { name }).or(p.getByRole('button', { name })).first();
const ST = (id, loc, opts) => soft(loc, `ST ${id} :: ${loc}`).toBeVisible(opts);
const IN = (id, loc, opts) => soft(loc, `IN ${id} :: ${loc}`).toBeVisible(opts);
const MODULE_URL = './#/program/it-support/module/3';
const PROGRAM_URL = './#/program/it-support';
const TRACK_URL = './#/admin/track/HDESK';
const backLink = (p) => btn(p, 'Back to Modules').or(p.getByRole('link', { name: 'Back to Modules' })).first();

// While the Module 3 Prove It is pending or returned, the Module 4 card must read Locked and must
// have no module link. Every locked module shows a "Locked" chip, so the chip is found by the
// block that holds both the chip and the Module 4 title; the link by its Module 4 address.
async function expectModule4Locked(p, id) {
  await ST(`${id} module4-locked`, p.getByText(/Locked\s*Building Your Lab Environment/));
  const hrefs = await p.getByRole('link', { name: /^(Start|Continue|Review) Module$/ }).evaluateAll((els) => els.map((el) => el.getAttribute('href') || ''));
  await soft(hrefs.filter((h) => /\/module\/4$/.test(h)).length, `ST ${id} module4-link :: Module 4 card has no module link`).toBe(0);
}

async function seeAll(check, id, page, items) {
  for (const s of list(items)) await check(id, txt(page, s));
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

// The portal signs every message with the student's own first name, which is not the placeholder
// name the answers file uses. Read it from the greeting button, then use it in every answer.
const STUDENT = { first: 'Riley' };
// Edits the answers in place: the spec already holds references to their parts.
function swapName(v) {
  if (!v || typeof v !== 'object') return;
  for (const k of Object.keys(v)) {
    if (typeof v[k] === 'string') v[k] = v[k].split('Riley').join(STUDENT.first);
    else swapName(v[k]);
  }
}
// The ticket's "Assigned technician" field must read the student's own first name and a surname
// (the QA doc says "Riley Morgan", the placeholder name; the portal uses the signed-in student's).
const assignedTo = () => new RegExp(`Assigned technician\\s*${esc(STUDENT.first)} \\S+`, 'i');
async function useStudentFirstName(sim) {
  const greet = sim.getByRole('button', { name: /^Northstar Service Desk, this is .+\. May I have/ }).first();
  await greet.waitFor({ state: 'visible', timeout: 20000 });
  const m = (await greet.innerText()).match(/this is (.+?)\. May I have/);
  if (m) {
    STUDENT.first = m[1].trim();
    swapName(A);
  }
}

// ---- simulator helpers ------------------------------------------------------------------------
const noteBox = (sim) => sim.getByRole('textbox', { name: /Reported/ }).first();
const commentBox = (sim) => sim.getByRole('textbox', { name: /^Hi .*…/ }).first();

async function openTicket(sim, id) {
  const lst = sim.getByLabel('List', { exact: true });
  if (await lst.waitFor({ state: 'visible', timeout: 10000 }).then(() => true, () => false)) {
    if (!(await sim.getByRole('cell', { name: new RegExp(`^${id}`) }).count())) await lst.selectOption({ label: 'All incidents' });
  }
  await expect(async () => {
    // A ticket page already open (the coach may open it) counts as done: the queue cell is gone.
    // (the Practice and coached pages say "Ticket controls", the Prove It page "Ticket fields").
    const panel = /^Ticket (controls|fields)$/;
    if (await shown(sim, panel).count()) return;
    await sim.getByRole('cell', { name: new RegExp(`^${id}`) }).first().click({ timeout: 5000 });
    await expect(txt(sim, panel)).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: 30000 });
}
async function backToQueue(sim) {
  const back = shown(sim, /← Queue/);
  if (await back.count()) await back.first().click();
  else await txt(sim, 'Ticket Queue').click();
}

// Sets the follow-up on the shift clock to the given time on the date the portal proposes.
async function setFollowUp(sim, time, id) {
  const field = sim.getByLabel(/^Follow-up \(date and time/).first();
  const base = (await field.inputValue()) || (await field.getAttribute('min')) || '';
  const date = base.slice(0, 10);
  await field.fill(`${date}T${time}`);
  await btn(sim, 'Set follow-up').click();
  await ST(id, txt(sim, /Follow-up: .* · now /));
}

// An expected text is a plain string, or {id, n, t}: a check with its own ID and name.
async function expectEach(id, sim, items) {
  for (const it of list(items)) {
    if (it && typeof it === 'object') await ST(`${it.id} ${it.n}`, txt(sim, it.t));
    else await ST(id, txt(sim, it));
  }
}

// One step of a simulator ticket, described in the answers file.
async function runStep(sim, id, step) {
  switch (step.do) {
    case 'select':
      // A label that wraps its select also holds the option names, so getByLabel can miss it:
      // the select's accessible name ("Requested for Choose…") is matched by role as well.
      await sim.getByLabel(new RegExp(`^${esc(step.label)}`))
        .or(sim.getByRole('combobox', { name: new RegExp(`^${esc(step.label)}`) }))
        .first().selectOption({ label: step.value });
      break;
    case 'press':
      if (step.text === 'Check my work') {
        // Once the ticket is closed out, the portal may already show the feedback card and call
        // the button "Check again" (the same difference as Module 1).
        // After a first check the card is already there, so only the first press must say "Check my work".
        const mine = btn(sim, 'Check my work').first();
        if (!state.checked.has(id)) await soft(mine, `ST ${id} check-button :: the button reads "Check my work"`).toBeVisible({ timeout: 3000 });
        state.checked.add(id);
        await (((await mine.count()) ? mine : btn(sim, 'Check again').first())).click();
      } else {
        await btn(sim, step.text).first().click();      }
      if (step.expect) await expectEach(id, sim, step.expect);
      break;
    case 'open':
      if (step.all) {
        // Evidence cards have no role or label of their own: open every card that is still
        // closed (an opened card loses its Open button, so the first Open is always the next one).
        const openBtn = sim.getByRole('button', { name: 'Open', exact: true });
        for (let i = 0; i < 8 && (await openBtn.count()); i++) await openBtn.first().click();
      } else {
        await btn(sim, 'Open').first().click();
      }
      if (step.expect) await expectEach(id, sim, step.expect);
      break;
    case 'expect':
      await expectEach(id, sim, step.text);
      break;
    case 'kb':
      await sim.getByRole('textbox', { name: /e\.g\. locked out/ }).fill(step.search);
      await btn(sim, 'Search').click();
      await ST(id, txt(sim, step.open));
      await btn(sim, 'Open').first().click();
      break;
    case 'note':
      await noteBox(sim).fill(step.text);
      await btn(sim, 'Add work note').click();
      if (step.expect) await expectEach(id, sim, step.expect);
      break;
    case 'resolution-notes':
      // The portal asks for these before it resolves a ticket; the QA step names only the code.
      await sim.getByLabel(/^Resolution notes/).first().fill(step.text);
      break;
    case 'comment':
      await commentBox(sim).fill(step.text);
      await btn(sim, 'Add customer comment').click();
      if (step.expect) await expectEach(id, sim, step.expect);
      break;
    case 'followup':
      await setFollowUp(sim, step.time, id);
      break;
    default:
      throw new Error(`Unknown step type "${step.do}" in the answers file.`);
  }
}

// The Prove It form: every field of the ticket page, set from one description.
async function setProveFields(sim, f) {
  await sim.getByLabel(/^Class/).first().selectOption({ label: f.class });
  await sim.getByLabel(/^Category/).first().selectOption({ label: f.category });
  await sim.getByLabel(/^Impact/).first().selectOption({ label: f.impact });
  await sim.getByLabel(/^Urgency/).first().selectOption({ label: f.urgency });
  await sim.getByLabel(/^Assignment group/).first().selectOption({ label: f.group });
}
const diagnosisBox = (sim) => sim.getByRole('combobox').filter({ hasText: 'Choose what this ticket is…' }).first();
async function writeProve(sim, w) {
  await sim.getByLabel(/^Key finding/).first().fill(w.keyFinding);
  await sim.getByLabel(/^Handoff note/).first().fill(w.note);
  await sim.getByLabel(/^Customer update/).first().fill(w.update);
  await sim.getByLabel(/^KB draft/).first().fill(w.kb);
}
async function openAllEvidence(sim, p, id) {
  // Each opened entry loses its Open button, so the first Open is always the next entry.
  for (let i = 0; i < p.evidence.length; i++) await btn(sim, 'Open').first().click();
  for (const t of p.evidenceText) await ST(id, txt(sim, t));
}

// ---- 1. student: module page to the first Prove It submit -------------------------------------
test('student: Learn It, Lab 3.1, Lab 3.2 and first Prove It submit (ST A3.01-A3.102)', async ({ studentPage: page }) => {
  test.setTimeout(2_700_000);
  const g = A.guided;

  // A3.01-A3.05: program page.
  await page.goto(PROGRAM_URL);
  await seeAll(ST, 'A3.01', page, ['2 of 12 modules']);
  await seeAll(ST, 'A3.02', page, ['Week 2 — Communication, Virtualization & Hardware']);
  await seeAll(ST, 'A3.03', page, ['Customer Service, Documentation & Escalation', 'Calm a frustrated user, explain a technical problem in plain words, hand a ticket off so nobody repeats work, and keep users updated without promising what you don’t control.', '2 Curriculum Blocks', '3 Performance Labs']);
  const toggle = page.getByRole('button', { name: /View curriculum blocks and labs for Customer Service, Documentation & Escalation/ });
  await toggle.click();
  await seeAll(ST, 'A3.04', page, ['Skills Developed', 'Documentation', 'Knowledge Base', 'Escalation', 'Customer Communication', 'Lab 3.1 · Guided Lab: a frustrated caller', 'Lab 3.2 · Practice tickets', 'Prove It: Independent Ticket']);
  await toggle.click();
  const toggle4 = page.getByRole('button', { name: /View curriculum blocks and labs for Building Your Lab Environment/ });
  await toggle4.click();
  await seeAll(ST, 'A3.05', page, ['Complete the previous module to unlock this one.']);
  await toggle4.click();
  const moduleLinks = page.getByRole('link', { name: /^(Start|Continue|Review) Module$/ });
  const hrefs = await moduleLinks.evaluateAll((els) => els.map((el) => el.getAttribute('href')));
  const at = hrefs.findIndex((h) => /\/module\/3$/.test(h));
  await soft(at, 'ST A3.03 card :: Module 3 card has a module link').toBeGreaterThanOrEqual(0);
  await ST('A3.03 action', moduleLinks.nth(at).filter({ hasText: /^Start Module$/ }));
  await moduleLinks.nth(at).click();
  await expect(page).toHaveURL(/#\/program\/it-support\/module\/3$/);

  // A3.07-A3.10: top bar, hero, rail.
  await seeAll(ST, 'A3.07', page, ['Back to Modules', 'Message Instructor']);
  await ST('A3.07', page.getByLabel(/^Signed in as /).first());
  await seeAll(ST, 'A3.08', page, ['Module 03 · 3 Hours 30 Minutes · Week 2', 'Customer Service, Documentation & Escalation', 'By the end of this module you can calm a frustrated or panicked user', '3 labs · 0 practice complete · 0 passed']);
  if (!(await txt(page, 'Module progress').isVisible())) await btn(page, 'Toggle navigation').click();
  await seeAll(ST, 'A3.09', page, ['Module progress', 'Review', 'Readings', 'Knowledge check', 'Lab 3.1 · Guided Lab', 'Lab 3.2 · Practice tickets', 'Assessment Lab', 'Sources & Further Reading']);
  for (const group of ['Practice It', 'Prove It']) {
    const open = btn(page, `Expand ${group}`);
    if (await open.count()) await open.click();
  }
  for (const name of [/Lab 3\.2 · Practice tickets/, /Assessment Lab/, /Knowledge check/]) {
    await page.getByRole('link', { name }).first().click();
  }

  // A3.11-A3.13: the lab sections before any lab is done.
  await seeAll(ST, 'A3.11', page, ['Prove It · Assessment Lab · instructor reviewed', 'Work Lab 3.1, the guided lab, first: it prepares you for this.']);
  await seeAll(ST, 'A3.12', page, ['Take a call from Wes Turner, whose laptop has been slow for days and who has a deadline today.', 'Practice: not graded. Feedback only, no score.', 'Complete the guided walkthrough in the simulator to finish this lab.']);
  await seeAll(ST, 'A3.13', page, ['Priya Nair', 'Karen Holt', 'Sofia Martin', 'Practice: not graded. Your answers aren’t sent.', 'Finish all three tickets: resolve each one, or hand it on and set a Follow-up.']);

  // A3.14-A3.29: three readings.
  await ST('A3.14', txt(page, 'Three readings'));
  const lessons = [
    { id: 'A3.15', title: 'Lesson 3.1 · Writing Notes the Next Technician Can Actually Use', see: ["What You'll Learn", 'Use the four CALM moves to settle a stressed caller', 'Reading 1 · Calm people, plain words (the CALM method)', 'Translate jargon', 'Technician says', 'User hears', 'Coming up in your lab:'] },
    { id: 'A3.21', title: 'Lesson 3.2 · Escalation Triggers, User Updates & Expectation Setting', see: ['Name the triggers that mean a ticket should be escalated', 'Reading 2 · Phone, chat and email etiquette', 'VIP users', 'Reading 3 · Escalating well and keeping users informed', 'The handoff note', 'The parts of a KB draft', 'Keep the user informed', 'Ticket classes', 'Assignment groups at Northstar'] }
  ];
  const done = btn(page, 'Mark as done');
  for (const [i, l] of lessons.entries()) {
    await txt(page, l.title).click();
    await seeAll(ST, l.id, page, l.see);
    const marks = i === 0 ? ['A3.20'] : ['A3.24', 'A3.29'];
    for (const step of marks) {
      await done.first().click();
      await ST(step, txt(page, /Done · /));
    }
  }

  // A3.30-A3.35: knowledge check, first picks wrong on 1 and 2, then retake all right.
  await seeAll(ST, 'A3.30', page, ['Not graded: your answers aren’t sent to your instructor.', 'Four questions on the two lessons.']);
  await answerQuiz(page, A.quiz, 'A3.31-A3.34', true);
  await ST('A3.34', txt(page, A.quizRetake));
  await btn(page, 'Start again').last().click();
  await answerQuiz(page, A.quiz, 'A3.35', false);
  await ST('A3.35', txt(page, A.quizDone));
  await soft(page.getByText('To be confirmed'), 'ST A3.35 placeholder :: no "To be confirmed" text on the module page').toHaveCount(0);

  // A3.36-A3.58: Lab 3.1 coached walkthrough.
  const [coach] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Start Lab 3.1 walkthrough' }).click()
  ]);
  await ST('A3.36', txt(coach, /step 1 of 9/), { timeout: 30000 });
  await ST('A3.36', txt(coach, g.ticket));
  await openTicket(coach, g.ticket);
  await useStudentFirstName(coach);
  // A3.37-A3.40: greeting, caller details, contact type.
  await btn(coach, g.wrongGreeting).first().click();
  await ST('A3.37', txt(coach, g.wrongGreetingMsg));
  await btn(coach, g.greeting).click();
  await ST('A3.38', txt(coach, g.greetingReply));
  await btn(coach, 'Save caller details').click();
  await ST('A3.39', txt(coach, 'Choose the caller from the directory.'));
  // The label of this field also holds the list of names, so find it by role and accessible name.
  await coach.getByRole('combobox', { name: /^Caller/ }).first().selectOption({ label: g.caller });
  await coach.getByLabel(/^Callback number/).fill('abc');
  await btn(coach, 'Save caller details').click();
  await ST('A3.39', txt(coach, 'Type the number to call back on, for example an extension.'));
  await coach.getByLabel(/^Callback number/).fill(g.callback);
  await btn(coach, 'Save caller details').click();
  await ST('A3.39', txt(coach, g.callerSaved));
  await coach.getByLabel(/^Contact type/).selectOption({ label: g.contactType });
  await ST('A3.40', txt(coach, /step 2 of 9/));
  // A3.41-A3.43: let him finish, then acknowledge.
  await btn(coach, g.earlyReply).first().click();
  await seeAll(ST, 'A3.41', coach, ['Wes Turner is still talking…', g.earlyMsg]);
  for (const m of g.listening) {
    await expect(async () => {
      if (await txt(coach, m).isVisible()) return;
      await btn(coach, 'Keep listening').click({ timeout: 3000 });
      await expect(txt(coach, m)).toBeVisible({ timeout: 6000 });
    }).toPass({ timeout: 60000 });
  }
  // The toast shows for a moment, so press "Keep listening" once more and look for it at once.
  if (await btn(coach, 'Keep listening').count()) await btn(coach, 'Keep listening').first().click();
  await ST('A3.42 finished-toast', txt(coach, 'Wes Turner has finished. Choose your reply.'), { timeout: 3000 });
  await btn(coach, g.wrongReply).first().click();
  await ST('A3.43', txt(coach, g.wrongReplyMsg));
  await btn(coach, g.rightReply).click();
  await ST('A3.43', txt(coach, g.rightReplyMsg));
  await ST('A3.43', txt(coach, /step 3 of 9/));
  // A3.44: reload keeps the conversation and the coach step.
  await coach.reload();
  await ST('A3.44', txt(coach, /step 3 of 9/), { timeout: 30000 });
  // A3.45-A3.46: three questions, then triage.
  if (!(await txt(coach, /← Queue/).isVisible())) await openTicket(coach, g.ticket);
  for (const q of g.questions) {
    await btn(coach, q.q).click();
    await ST('A3.45', txt(coach, q.a));
  }
  const rate = async (r) => {
    await coach.getByLabel(/^Category/).first().selectOption({ label: r.category });
    await coach.getByLabel(/^Subcategory/).first().selectOption({ label: r.subcategory });
    await coach.getByLabel(/^Configuration item/).first().selectOption({ label: r.ci });
    await coach.getByLabel(/^Impact/).first().selectOption({ label: r.impact });
    await coach.getByLabel(/^Urgency/).first().selectOption({ label: r.urgency });
  };
  await rate({ ...g.rating, ...g.wrongRating });
  await ST('A3.46', txt(coach, 'Look again:'));
  await rate(g.rating);
  await seeAll(ST, 'A3.46', coach, [g.ratingOk, g.ratingWhy]);
  await ST('A3.46', txt(coach, /step 4 of 9/));
  // A3.47-A3.49: hold.
  await btn(coach, 'Start hold').click();
  await ST('A3.47', txt(coach, g.holdEarly));
  // QA A3.47 presses the question next. While the hold runs the portal shows only the "come back"
  // button, so the question comes back after the student ends the unasked hold.
  await soft(btn(coach, g.holdAsk), 'ST A3.47 ask-button :: the question is still offered after an unasked hold starts').toBeVisible({ timeout: 3000 });
  if (!(await btn(coach, g.holdAsk).count())) await btn(coach, g.backFromHold).click();
  await btn(coach, g.holdAsk).click();
  await ST('A3.47', txt(coach, g.holdAnswer));
  await btn(coach, 'Start hold').click();
  await btn(coach, 'Open').first().click();
  await seeAll(ST, 'A3.48', coach, [g.healthCard, 'Disk health', g.healthText]);
  await btn(coach, g.backFromHold).click();
  await ST('A3.48', txt(coach, /Back from hold after \d+ seconds/));
  await coach.getByRole('textbox', { name: /e\.g\. locked out/ }).fill('printer colour');
  await btn(coach, 'Search').click();
  await soft(txt(coach, g.kbOpen), 'ST A3.49 wrong search lists no fitting article').toHaveCount(0);
  await coach.getByRole('textbox', { name: /e\.g\. locked out/ }).fill(g.kbSearch);
  await btn(coach, 'Search').click();
  await ST('A3.49', txt(coach, g.kbOpen));
  await btn(coach, 'Open').last().click();
  await ST('A3.49', txt(coach, /step 5 of 9/));
  // A3.50: plain words.
  const say = async (text) => {
    // This text box has no label or placeholder, so it is the one box with an empty name.
    // (Suggested data-testid for the portal: "explain-input".)
    await coach.getByRole('textbox', { name: '', exact: true }).first().fill(text);
    await btn(coach, 'Say it').click();
  };
  await btn(coach, 'Say it').click();
  await ST('A3.50', txt(coach, 'Type what you would say to the caller first.'));
  await say(g.explainWrong);
  await ST('A3.50', txt(coach, g.explainWrongMsg));
  await say(g.explainRight);
  await seeAll(ST, 'A3.50', coach, [g.explainOk, 'You said:']);
  await ST('A3.50', txt(coach, /step 6 of 9/));
  // A3.51-A3.54: hand it to Desktop Support.
  await soft(btn(coach, /^Warm handoff: call the team/), 'ST A3.51 warm handoff starts disabled').toBeDisabled();
  await ST('A3.51', txt(coach, 'Assign it to the other team first.'));
  await coach.getByLabel(/^Assignment group/).selectOption({ label: g.wrongGroup });
  await btn(coach, 'Assign to group').click();
  await coach.getByLabel(/^Assignment group/).selectOption({ label: g.group });
  await btn(coach, 'Assign to group').click();
  await seeAll(ST, 'A3.52', coach, ['Reported', 'Tried', 'Result', 'Next action']);
  await noteBox(coach).fill(g.wrongNote);
  await btn(coach, 'Add work note').click();
  await noteBox(coach).fill(g.note);
  await btn(coach, 'Add work note').click();
  await ST('A3.53', txt(coach, 'Handoff note'));
  await btn(coach, /^Warm handoff: call /).click();
  await ST('A3.54', txt(coach, new RegExp(`Called ${esc(g.group)} at .* \\(warm handoff\\)\\.`)));
  await ST('A3.54', txt(coach, /step 7 of 9/));
  // A3.55-A3.56: tell Wes, set the follow-up.
  await commentBox(coach).fill(g.wrongComment);
  await btn(coach, 'Add customer comment').click();
  await ST('A3.55', txt(coach, g.wrongCommentMsg));
  await commentBox(coach).fill(g.comment);
  await btn(coach, 'Add customer comment').click();
  await ST('A3.55', txt(coach, 'Additional comment (customer-visible) added.'));
  await ST('A3.55', txt(coach, g.commentMood));
  await setFollowUp(coach, g.followUpTime, 'A3.56');
  await ST('A3.56', btn(coach, 'Go to follow-up time'));
  await ST('A3.56', txt(coach, /step 8 of 9/));
  // A3.57: keep the promise.
  await btn(coach, 'Go to follow-up time').click();
  await seeAll(ST, 'A3.57', coach, [g.followUpReached, 'Follow-up time reached.']);
  await commentBox(coach).fill(g.update);
  await btn(coach, 'Add customer comment').click();
  await ST('A3.57', txt(coach, /step 9 of 9/));
  // A3.58: finish.
  await btn(coach, 'Finish').click();
  await page.bringToFront();

  // A3.59-A3.61: course page after Lab 3.1.
  await seeAll(ST, 'A3.59', page, [/Lab 3\.1: Complete · /, '3 labs · 1 practice complete · 0 passed'], { timeout: 30000 });
  await ST('A3.59', page.getByRole('link', { name: 'Review the walkthrough' }));
  await soft(txt(page, 'Work Lab 3.1, the guided lab, first: it prepares you for this.'), 'ST A3.60 gate line is gone').toHaveCount(0);
  await ST('A3.60', page.getByRole('link', { name: 'Start the Prove It' }));
  await backLink(page).click();
  // The card chip is "Practice Submitted" only when both practice labs have a record.
  await ST('A3.61 chip', txt(page, 'Practice Submitted'), { timeout: 15000 });
  await ST('A3.61 chip-text', txt(page, 'In Progress'));
  await ST('A3.61', txt(page, 'Continue Module'));

  // A3.62-A3.81: Lab 3.2 practice tickets.
  await page.goto(MODULE_URL);
  const pr = A.practice;
  const [practice] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Open the practice tickets' }).click()
  ]);
  for (const id of pr.tickets) await ST('A3.62', txt(practice, id), { timeout: 30000 });
  const tickets = [['INC0010447', pr.priya, 'A3.63-A3.68'], ['INC0010455', pr.karen, 'A3.69-A3.75'], ['INC0010388', pr.sofia, 'A3.76-A3.79']];
  for (const [id, steps, tag] of tickets) {
    await openTicket(practice, id);
    for (const step of steps) await runStep(practice, tag, step);
    await backToQueue(practice);
  }
  await ST('A3.80', txt(practice, /You.ve finished every ticket/));
  await ST('A3.80', txt(practice, 'Practice complete (not graded).'), { timeout: 30000 });
  await page.bringToFront();
  await ST('A3.81', txt(page, /Lab 3\.2: Complete · /));
  await ST('A3.81', txt(page, '3 labs · 2 practice complete · 0 passed'));

  // A3.82-A3.101: Prove It, first attempt (strong work, weak writing).
  const p = A.prove;
  await page.goto(MODULE_URL);
  await seeAll(ST, 'A3.82', page, ['Prove It: Independent Ticket', 'Work a new ticket on your own in the IT Service Desk simulator', 'Press Submit in the simulator when you finish the ticket.']);
  await soft(txt(page, 'See your score and feedback'), 'ST A3.82 no score link yet').toHaveCount(0);
  const [prove] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Start the Prove It' }).click()
  ]);
  await ST('A3.83', txt(prove, 'Ticket Queue'), { timeout: 30000 });
  await ST('A3.83', txt(prove, p.ticket));
  await ST('A3.83 ticket-id', txt(prove, 'HD-2133'));
  await openTicket(prove, p.ticket);
  await seeAll(ST, 'A3.84', prove, ['Prove It. Work this ticket on your own', 'Requester statement', 'Earlier calls on this ticket', 'Evidence', 'Your diagnosis', 'Key finding', 'Steps you took', 'Your decision', 'Warm handoff', 'Close the ticket', 'Jordan Bell']);
  const submit = btn(prove, /^(Re)?[Ss]ubmit for faculty review$/);
  await soft(submit, 'ST A3.85 submit is disabled before any work').toBeDisabled();
  await ST('A3.85', txt(prove, /Still needed: Assign to me/));
  await ST('A3.85', txt(prove, /Time used: 0 min/));
  await ST('A3.86', txt(prove, "Calculated from Impact × Urgency. You don't type it."));
  await ST('A3.86', txt(prove, 'Assign the ticket to yourself first.'));
  await ST('A3.87', txt(prove, 'Open an entry to read it.'));
  await btn(prove, 'Assign to me').click();
  await seeAll(ST, 'A3.88', prove, ['In Progress', 'Choose your decision first.']);
  await ST('A3.88 technician', txt(prove, assignedTo()));
  await openAllEvidence(prove, p, 'A3.89');
  await setProveFields(prove, p.wrongFields);
  await ST('A3.90', txt(prove, new RegExp(p.wrongFields.priority)));
  await setProveFields(prove, p.fields);
  await ST('A3.90', txt(prove, new RegExp(p.fields.priority)));
  await diagnosisBox(prove).selectOption({ label: p.wrongDiagnosis });
  await diagnosisBox(prove).selectOption({ label: p.diagnosis });
  await soft(diagnosisBox(prove), 'ST A3.91 chosen option stays selected').toHaveValue(p.diagnosis);
  await prove.getByLabel(/^Key finding/).first().fill(p.keyFinding);
  for (const s of p.steps) await prove.getByRole('checkbox', { name: s }).check();
  await prove.getByRole('radio', { name: p.decision }).check();
  await ST('A3.94', btn(prove, A.prove.decision).last());
  await writeProve(prove, { keyFinding: p.keyFinding, note: p.weakNote, update: p.weakUpdate, kb: p.weakKb });
  await btn(prove, 'Call the assignment group').click();
  await ST('A3.98', txt(prove, new RegExp(`Called ${esc(p.fields.group)} at `)));
  await btn(prove, A.prove.decision).last().click();
  await seeAll(ST, 'A3.99', prove, [A.prove.decisionDone, 'Changing your decision reopens the ticket.']);
  await soft(submit, 'ST A3.100 submit is enabled when the work is done').toBeEnabled();
  await submit.click();
  await seeAll(ST, 'A3.100', prove, ['Submitted for faculty review', "Your instructor has your work. This page only shows this browser's copy."]);

  // A3.101-A3.102: course page after the submit.
  await page.bringToFront();
  await ST('A3.101', txt(page, /Prove It submitted .*, waiting for instructor review/), { timeout: 30000 });
  await soft(page.getByRole('link', { name: 'Start the Prove It' }), 'ST A3.101 start link is gone').toHaveCount(0);
  await ST('A3.101', txt(page, '3 labs · 2 practice complete · 1 waiting for review · 0 passed'));
  await backLink(page).click();
  await seeAll(ST, 'A3.102', page, ['Submitted for Faculty Review', 'Continue Module', '1 of 1 required lab submitted', 'Prove It: Independent Ticket: waiting on your instructor.', 'The next module unlocks as soon as your instructor approves the remaining lab.']);
  await expectModule4Locked(page, 'A3.102');
});

// ---- 2. instructor: open the attempt and Return it -------------------------------------------
test('instructor: review the first Prove It attempt and Return it (IN A3.01-A3.18)', async ({ instructorPage: page }) => {
  test.setTimeout(600_000);
  const studentId = (loadLogins().STAGING_STUDENT_EMAIL || '').trim();
  const card = () => page.getByRole('article').filter({ hasText: studentId });
  const ins = A.instructor;
  const p = A.prove;
  await page.goto(TRACK_URL);
  await IN('A3.01', txt(page, 'Course Dashboard'), { timeout: 30000 });
  await control(page, /Lab Attempts/).click();
  await IN('A3.01', txt(page, 'awaiting your review.'));
  const filter = page.getByRole('searchbox', { name: 'Filter by student ID' });
  await filter.fill(studentId);
  await IN('A3.02', txt(page, studentId));
  await filter.fill('zzz-no-such-student');
  await soft(vis(page.getByRole('article')), 'IN A3.02 wrong id hides every card').toHaveCount(0);
  await filter.fill(studentId);
  await IN('A3.03', btn(page, /^Module 3 · PRACTICE IT/));
  await IN('A3.03', btn(page, /^Module 3 · PROVE IT.*Under review/));
  const openPill = async (name) => {
    const pill = btn(page, name);
    if ((await pill.getAttribute('aria-expanded')) !== 'true') await pill.click();
  };

  // Practice It sheets.
  await openPill(/^Module 3 · PRACTICE IT/);
  await seeAll(IN, 'A3.04', page, ['Module 03 · Customer Service, Documentation & Escalation · PRACTICE IT', 'Autograded', 'No score']);
  // QA A3.04 allows either lab to be the newest row; the other sits in "Earlier attempts (1)".
  const rowHeads = () => shown(page, /Module 3 · PRACTICE IT · Attempt 1 of 1/);
  const showSheet = async (marker) => {
    const n = await rowHeads().count();
    for (let i = 0; i < n && !(await shown(page, marker).count()); i++) await rowHeads().nth(i).click();
  };
  await IN('A3.04 earlier-attempts', txt(page, 'Earlier attempts (1)'), { timeout: 3000 });
  if (await shown(page, 'Earlier attempts (1)').count()) {
    await txt(page, 'Earlier attempts (1)').click();
    await showSheet('Practice completion');
    await seeAll(IN, 'A3.05', page, ['Practice completion', 'Tickets finished', 'HD-2165', 'HD-2166', 'HD-2167']);
    await soft(btn(page, 'Approve'), 'IN A3.05 no Approve button on a practice sheet').toHaveCount(0);
  } else {
    // The portal listed only Lab 3.1: no Lab 3.2 completion row reaches the instructor.
    await IN('A3.05 practice-sheet', txt(page, 'Practice completion'), { timeout: 3000 });
  }
  await showSheet('Caller details taken first');
  await seeAll(IN, 'A3.06', page, ['This is a recommendation. Your decision below is final.', 'HD-2164', 'Caller details taken first', 'KB-0067 opened', 'Priority matches the facts']);
  await IN('A3.06 guidance', txt(page, 'Instructor guidance'), { timeout: 3000 });
  await seeAll(IN, 'A3.07', page, ['Student explanation to the caller', 'Tries before it passed', 'Explained with no flagged terms', 'Assigned to Desktop Support (Tier 2)', 'Handoff note has all four labels', 'Warm handoff logged', 'Follow-up set', 'Update posted at the follow-up time']);
  await btn(page, 'Close').first().click();

  // Prove It review card.
  await openPill(/^Module 3 · PROVE IT/);
  await seeAll(IN, 'A3.08', page, ['Module 03 · Customer Service, Documentation & Escalation · PROVE IT', 'Attempt 1 of 1', 'Prove It: Independent Ticket']);
  await seeAll(IN, 'A3.09', page, ['Student Analyst Response · HD-2133', 'Key finding', 'Handoff note', 'Customer update', 'KB draft', p.weakUpdate, p.weakNote, p.weakKb, p.keyFinding]);
  await seeAll(IN, 'A3.10', page, ["Student's choices", ...p.choicesShown, 'Steps the student says they took', 'What the student did in the simulator', 'Earlier calls and evidence cards opened', ...p.evidenceCards.filter((c) => c !== 'Loaners'), 'Warm handoff']);
  await IN('A3.10 loaners', txt(page, 'Loaners'), { timeout: 3000 });
  await IN('A3.10 loaner-title', txt(page, 'Service Desk loaner pool'));
  await seeAll(IN, 'A3.11', page, ['System rubric (recommendation, your review decides)', /Scored by the system at submit · Key hdesk-its-11-prove-v1/, 'Triage', 'Investigation', 'Diagnosis', 'Action and decision', 'Documentation and communication', /Checked automatically: \d+ of 50 · Writing: suggested \d+ of 50/]);
  await seeAll(IN, 'A3.12', page, ['Rubric hdesk-its-11-prove-v1', 'Each competency can earn partial credit', 'Efficiency feedback (earns no points)', 'Notes to the student (a return needs at least one note)', 'Critical error']);
  const approve = vis(btn(page, 'Approve'));
  const ret = vis(btn(page, 'Return')).first();
  await soft(approve, 'IN A3.12 Approve is disabled at first').toBeDisabled();
  await soft(ret, 'IN A3.12 Return is disabled at first').toBeDisabled();

  // A3.13: write the suggested numbers and read the text beside the buttons.
  await IN('A3.13', txt(page, 'Enter the customer update (suggested points: check this) and handoff note (suggested points: check this) and kb draft (suggested points: check this) scores by hand.'));
  const parts = ['Customer update (suggested points: check this)', 'Handoff note (suggested points: check this)', 'KB draft (suggested points: check this)'];
  for (const name of parts) {
    const line = await txt(page, new RegExp(`${esc(name)}: suggested \\d+ of \\d+`)).innerText();
    const n = (line.match(/suggested (\d+) of/) || [])[1];
    await points(page, name).fill(n);
  }
  const why = vis(page.getByRole('textbox', { name: /^Justification \(required below full points\)$/ }));
  if (await why.count()) { if (!(await why.first().inputValue())) await why.first().fill(ins.returnWhy); }
  const ack = vis(page.getByRole('checkbox', { name: /I have read the student's key finding, handoff note, customer update and KB draft in full/ }));
  await IN('A3.13', txt(page, "Tick that you have read the student's writing."));
  await soft(ret, 'IN A3.13 Return stays disabled until the box is ticked').toBeDisabled();
  await ack.check();
  await IN('A3.14', txt(page, ins.returnTotalLine));
  await IN('A3.14', txt(page, 'Below 70%. A failing attempt is returned, never approved: use Return.'));
  await soft(approve, 'IN A3.14 Approve stays disabled below 70%').toBeDisabled();
  await soft(ret, 'IN A3.14 Return is enabled').toBeEnabled();

  // A3.15: change Triage by one, then put it back.
  const triagePoints = points(page, 'Triage');
  const prefilled = Number(await triagePoints.inputValue());
  await triagePoints.fill(String(prefilled - 1));
  await IN('A3.15', txt(page, `Changed from ${prefilled}: say why in the justification.`));
  await IN('A3.15', txt(page, 'Say why you changed: Triage.'));
  await soft(ret, 'IN A3.15 Return is disabled until the change is explained').toBeDisabled();
  await triagePoints.fill(String(prefilled));
  await IN('A3.15', txt(page, ins.returnTotalLine));
  await soft(ret, 'IN A3.15 Return is enabled again').toBeEnabled();

  // A3.16: Return with no note first, then with a note.
  await ret.click();
  const notSaved = txt(page, 'Not saved: Write at least one note so the student knows what to redo and why.');
  const returnedPill = btn(page, /^Module 3 · PROVE IT.*Returned/);
  await expect(notSaved.or(returnedPill)).toBeVisible({ timeout: 30000 });
  if (await notSaved.isVisible()) {
    await vis(page.getByRole('textbox', { name: /Notes to the student/ })).fill(ins.returnNote);
    await ret.click();
  } else {
    mismatches.push('IN A3.16 empty-note :: Return with an empty note was saved instead of refused with "Not saved: Write at least one note ..."');
    state.returnedWithoutNote = true;
  }
  await IN('A3.16', btn(page, new RegExp(`^Module 3 · PROVE IT.*Returned · ${esc(ins.returnedScore)}`)), { timeout: 30000 });

  // A3.17: the decided record.
  await openPill(/^Module 3 · PROVE IT/);
  await seeAll(IN, 'A3.17', page, [`Current decision: Returned ${ins.returnedScore}`, `Official grade: ${ins.returnedScore} · Returned`, 'Open redo requests', "Waiting for the student's new attempt."]);
  await IN('A3.17 notes-sent', txt(page, 'Notes sent to the student'), { timeout: 5000 });

  // A3.18: student progress.
  await control(page, 'Student Progress').click();
  await card().getByRole('button', { name: 'View details' }).click();
  await seeAll(IN, 'A3.18', page, ['Admin override', 'Returned', 'Prove It: Independent Ticket']);
  for (const n of ['Mark complete (override)', 'Remove override', 'Save Progress File']) await soft(shown(page, n), `IN A3.18 no "${n}"`).toHaveCount(0);
});

// ---- 3. student: read the return, redo and resubmit ------------------------------------------
test('student: read the return, redo the Prove It and resubmit (ST A3.104-A3.112)', async ({ studentPage: page }) => {
  test.setTimeout(900_000);
  const p = A.prove;
  const s = A.student;
  await page.goto(MODULE_URL);
  await ST('A3.104', txt(page, /Prove It returned for revision/), { timeout: 30000 });
  await seeAll(ST, 'A3.104', page, ['Returned for revision: Prove It: Independent Ticket', 'Reopen the Prove It', 'You can resubmit once for each return.', '3 labs · 2 practice complete · 0 passed · 1 returned']);
  await page.getByRole('button', { name: 'See your marked lab' }).or(page.getByRole('link', { name: 'See your marked lab' })).first().click();
  const dialog = page.getByRole('dialog', { name: 'Your marked lab' });
  await ST('A3.105', dialog, { timeout: 30000 });
  await seeAll(ST, 'A3.105', dialog, ['Prove It: Independent Ticket: Returned for revision', s.returnedScoreLine, /Triage: \d+ \/ 11/, /Investigation: \d+ \/ 11/, /Diagnosis: \d+ \/ 11/, /Action and decision: \d+ \/ 17/, /Documentation and communication: \d+ \/ 50/, "Your instructor's feedback"]);
  await ST('A3.105 note', txt(dialog, A.instructor.returnNote));
  await btn(dialog, 'Close').click();
  await backLink(page).click();
  await seeAll(ST, 'A3.106', page, ['Returned for Revision', 'Continue Module', 'Prove It: Independent Ticket returned for revision.']);
  await expectModule4Locked(page, 'A3.106');

  await page.goto(MODULE_URL);
  const [prove] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Reopen the Prove It' }).click()
  ]);
  await ST('A3.107', txt(prove, p.ticket), { timeout: 30000 });
  await openTicket(prove, p.ticket);
  await ST('A3.107', btn(prove, 'Resubmit for faculty review'));
  await ST('A3.107', txt(prove, 'Your instructor returned this Prove It. Their notes are on your course page.'));
  await ST('A3.107 technician', txt(prove, assignedTo()));
  // A3.108-A3.110: the evidence is cleared, so open it again; then set the work and the writing.
  await openAllEvidence(prove, p, 'A3.108');
  await setProveFields(prove, p.fields);
  await ST('A3.109', txt(prove, new RegExp(p.fields.priority)));
  await diagnosisBox(prove).selectOption({ label: p.diagnosis });
  for (const st of p.steps) await prove.getByRole('checkbox', { name: st }).check();
  await prove.getByRole('radio', { name: p.decision }).check();
  await writeProve(prove, p);
  await btn(prove, 'Call the assignment group').click();
  await ST('A3.110', txt(prove, new RegExp(`Called ${esc(p.fields.group)} at `)));
  const escalate = btn(prove, A.prove.decision).last();
  if (await escalate.isVisible()) await escalate.click();
  await ST('A3.110', txt(prove, A.prove.decisionDone));
  await btn(prove, 'Resubmit for faculty review').click();
  await seeAll(ST, 'A3.111', prove, ['Submitted for faculty review', "Your instructor has your work. This page only shows this browser's copy."]);

  await page.bringToFront();
  await page.goto(MODULE_URL);
  await ST('A3.112', txt(page, /Prove It submitted .*, waiting for instructor review/), { timeout: 30000 });
  await soft(page.getByRole('link', { name: 'Reopen the Prove It' }), 'ST A3.112 reopen link is gone').toHaveCount(0);
  await soft(txt(page, 'Returned for revision: Prove It: Independent Ticket'), 'ST A3.112 return notice is gone').toHaveCount(0);
});

// ---- 4. instructor: open the second attempt and Approve it -----------------------------------
test('instructor: review the second Prove It attempt and Approve it (IN A3.20-A3.28)', async ({ instructorPage: page }) => {
  test.setTimeout(600_000);
  const studentId = (loadLogins().STAGING_STUDENT_EMAIL || '').trim();
  const card = () => page.getByRole('article').filter({ hasText: studentId });
  const ins = A.instructor;
  const p = A.prove;
  await page.goto(TRACK_URL);
  await control(page, /Lab Attempts/).click();
  await page.getByRole('searchbox', { name: 'Filter by student ID' }).fill(studentId);
  await IN('A3.20', txt(page, '1 under review'));
  await IN('A3.20', btn(page, /^Module 3 · PROVE IT.*Under review/));
  await soft(shown(page, "Waiting for the student's new attempt."), 'IN A3.20 no open redo request').toHaveCount(0);
  const pill = btn(page, /^Module 3 · PROVE IT/);
  if ((await pill.getAttribute('aria-expanded')) !== 'true') await pill.click();
  await seeAll(IN, 'A3.21', page, ['Attempt 2 of 2', 'Earlier attempts (1)']);
  // Attempt 2 is the open sheet: it must show the writing the student sent on the redo.
  await seeAll(IN, 'A3.22 attempt2', page, [p.keyFinding, p.note, p.update, p.kb]);
  await txt(page, 'Earlier attempts (1)').click();
  // The earlier attempt is a closed row until it is clicked.
  await shown(page, /Module 3 · PROVE IT · Attempt 1 of 2/).first().click();
  await seeAll(IN, 'A3.21', page, ['Sent back for redo', `Current decision: Returned ${ins.returnedScore}`]);
  await seeAll(IN, 'A3.22', page, ['Student Analyst Response · HD-2133', p.keyFinding, ...p.choicesShown]);
  await IN('A3.23', txt(page, ins.approveAutoLine));
  await seeAll(IN, 'A3.23', page, ins.approveSuggested);
  await soft(vis(btn(page, 'Approve')), 'IN A3.24 Approve is disabled before writing scores').toBeDisabled();
  await IN('A3.24', txt(page, 'Enter the customer update (suggested points: check this) and handoff note (suggested points: check this) and kb draft (suggested points: check this) scores by hand.'));

  for (const [name, val] of Object.entries(ins.approveWriting)) await points(page, name).fill(val);
  const why = vis(page.getByRole('textbox', { name: /^Justification \(required below full points\)$/ }));
  if (await why.count()) { if (!(await why.first().inputValue())) await why.first().fill(ins.approveWhy); }
  await IN('A3.25', txt(page, "Tick that you have read the student's writing."));
  await soft(vis(btn(page, 'Approve')), 'IN A3.25 Approve stays disabled before the tick').toBeDisabled();
  await vis(page.getByRole('checkbox', { name: /I have read the student's key finding, handoff note, customer update and KB draft in full/ })).check();
  await IN('A3.25', txt(page, ins.approveTotalLine));
  await soft(vis(btn(page, 'Approve')), 'IN A3.25 Approve is enabled').toBeEnabled();

  await vis(page.getByRole('textbox', { name: /Notes to the student/ })).fill(ins.approveNote);
  await vis(btn(page, 'Approve')).click();
  await IN('A3.26', txt(page, `Current decision: Approved ${ins.approvedScore}`), { timeout: 30000 });
  await seeAll(IN, 'A3.26', page, [`Official grade: ${ins.approvedScore} · Approved`, ...ins.approvedCompetency, ins.approvedDocLine]);

  const again = page.getByText('Return for another attempt').filter({ visible: true }).first();
  await again.click();
  await seeAll(IN, 'A3.27', page, ['Use this if the approval was a mistake.', 'Why you are correcting this decision (kept in the record)', 'Note to the student (required)']);
  await again.click();

  await control(page, 'Student Progress').click();
  await card().getByRole('button', { name: 'View details' }).click();
  await IN('A3.28', txt(page, /^Pass$/));
  for (const n of ['Mark complete (override)', 'Remove override']) await soft(shown(page, n), `IN A3.28 no "${n}"`).toHaveCount(0);
});

// ---- 5. student: read the pass, Module 4 opens -----------------------------------------------
test('student: read the pass and see Module 4 open (ST A3.114-A3.117)', async ({ studentPage: page }) => {
  test.setTimeout(300_000);
  const s = A.student;
  await page.goto(MODULE_URL);
  await ST('A3.114', txt(page, s.passedStatus), { timeout: 30000 });
  await seeAll(ST, 'A3.114', page, ['See your score and feedback', '3 labs · 2 practice complete · 1 passed', 'Passed', s.passedPercent]);
  await page.getByRole('button', { name: 'See your score and feedback' }).or(page.getByRole('link', { name: 'See your score and feedback' })).first().click();
  const dialog = page.getByRole('dialog', { name: 'Your marked lab' });
  await ST('A3.115', dialog, { timeout: 30000 });
  await seeAll(ST, 'A3.115', dialog, ['Prove It: Independent Ticket: Passed', s.passedScoreLine, ...s.passedLines, "Your instructor's feedback", A.instructor.approveNote]);
  await btn(dialog, 'Close').click();
  await backLink(page).click();
  await seeAll(ST, 'A3.116', page, ['Passed', 'Prove It: Independent Ticket passed.', 'You passed this module. Open it to review your work.', 'Review Module', s.moduleProgress]);
  await ST('A3.116', page.getByRole('status', { name: /Module Passed: all required labs passed and reviewed by your instructor/ }).first());

  const moduleLinks = page.getByRole('link', { name: /^(Start|Continue|Review) Module$/ });
  const hrefs = await moduleLinks.evaluateAll((els) => els.map((el) => el.getAttribute('href')));
  const at4 = hrefs.findIndex((h) => /\/module\/4$/.test(h));
  await soft(at4, 'ST A3.117 card :: Module 4 card has a module link').toBeGreaterThanOrEqual(0);
  // Guard for the known difference below: the card must read exactly what it reads today.
  await soft(moduleLinks.nth(at4), 'ST A3.117 action-text :: the Module 4 link reads "Continue Module"').toHaveText('Continue Module');
  await ST('A3.117 action', moduleLinks.nth(at4).filter({ hasText: /^Start Module$/ }));
  // The link must open Module 4.
  await moduleLinks.nth(at4).click();
  await expect(page, 'ST A3.117 the Module 4 link opens the Module 4 route').toHaveURL(/\/module\/4$/);
  await expect(page.getByRole('heading', { name: /Building Your Lab Environment/ }).first(), 'ST A3.117 Module 4 heading').toBeVisible({ timeout: 30000 });
});

// ---- result: the steps that differ from the QA docs --------------------------------------------
// Portal differences found on staging, one per QA step. The last test passes only when the run
// finds exactly these: a new difference fails it, and so does a listed one that went away.
const KNOWN_PORTAL_DIFFERENCES = {
  'ST A3.47 ask-button': 'While a hold runs the Hold card shows only the "Thanks for holding" button, so the question cannot be pressed after an unasked "Start hold" (ui/helpdesk.js hdHoldCard).',
  'ST A3.61 chip': 'After Lab 3.1 alone the Module 3 card reads "In Progress": "Practice Submitted" needs a record for both practice labs (portal/app.js moduleCardState).',
  'ST A3.73 stays-open': 'Once the request is open, the card "Open a request from this incident" is replaced by the request card, so its line "The incident stays open ..." is gone (ui/helpdesk.js hdConvertCard).',
  'ST A3.83 ticket-id': 'The Prove It queue row shows the ticket number INC0010402 only, not HD-2133.',
  'IN A3.06 guidance': 'The Lab 3.1 sheet sections have no "Instructor guidance" box (same as the Lab 1.1 sheet).',
  'IN A3.10 loaners': 'The evidence list names the card "Service Desk loaner pool", not "Loaners".',
  'IN A3.16 empty-note': 'Return with the notes box empty is saved: the database only refuses a Return with no note at all, and a competency justification counts as a note (record_lab_grade, v_has_note), so with points below full the refusal "Write at least one note ..." cannot show.',
  'IN A3.17 notes-sent': 'Follows from A3.16: the empty-note Return was saved with no typed note, so the decided record has no "Notes sent to the student" block.',
  'ST A3.105 note': 'Follows from A3.16: the student\'s marked-lab dialog cannot show the instructor note that the portal let the instructor skip.',
  'ST A3.117 action': 'After Module 3 passes, the Module 4 card shows "Continue Module", not "Start Module" (the same as Module 2 after Module 1).'
};

test('the steps that differ from the QA docs are exactly the known portal differences', async () => {
  const found = {};
  for (const m of mismatches) {
    // A check with its own name ("ST A3.12 parent-label :: ...") has that name as its ID. A check
    // with no name is keyed by its whole description, so one bare step ID never covers several
    // checks: to accept a difference, give that check a name first.
    const named = m.match(/^((?:ST|IN) A3\.\d+ [a-z-]+) ::/);
    const id = named ? named[1] : m.split(' -> ')[0];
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
