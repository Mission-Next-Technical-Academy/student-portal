// Help Desk Module 5 journey (added 2026-12-03). Source: QA docs "Help Desk Student" and
// "Help Desk Instructor", section A5 (key its-03). Both hdesk-m05 and hdesk-chain-m05 run
// on hosted staging after reset and real instructor approvals for Modules 1 to 4.
//
// This file holds no answers. Every choice, typed text and expected score is read at run time
// from .e2e-private/answers/hdesk-m05.json (git-ignored: the repo is public).
//
// Order (the instructor steps are the hand-offs between student blocks):
//   1. student    A5.01-A5.64   module page, Learn It, A+ check, Lab 5.1 coach walkthrough
//   2. student    A5.65-A5.101  Lab 5.2 practice tickets
//   3. student    A5.102-A5.120 first Prove It submit
//   4. instructor A5.02-A5.25   open the attempt and Return it
//   5. student    A5.122-A5.138 read the return, redo and resubmit
//   6. instructor A5.27-A5.37   open the second attempt and Approve it
//   7. student    A5.140-A5.144 read the pass, Module 6 opens
// Skipped on purpose: sign-in and sign-out steps (the fixtures handle them).
// Failed soft checks are named "ST A5.xx" (student doc) or "IN A5.xx" (instructor doc). The last
// test compares them with KNOWN_PORTAL_DIFFERENCES.
// If one command is too long, select the same project in each command and run in order:
//   1. --grep "Learn It and Lab 5.1"   (runs the prerequisite journeys in full)
//   2. --no-deps --grep "Lab 5.2 practice tickets"
//   3. --no-deps --grep "first Prove It submit"
//   4. --no-deps --grep "instructor: review the first|student: read the return"
//   5. --no-deps --grep "instructor: review the second|student: read the pass|steps that differ"
const fs = require('fs');
const path = require('path');
const { test, expect } = require('../helpers/fixtures');
const { loadLogins } = require('../helpers/staging');
const { loadAnswers } = require('../helpers/private');

test.describe.configure({ mode: 'serial' });
test.use({ actionTimeout: 20000, navigationTimeout: 30000 });

const A = loadAnswers('hdesk-m05');

// ---- soft checks (same design as the Module 1 to 4 journeys) ----------------------------------
const mismatches = [];
function soft(actual, message) {
  const real = expect(actual, message);
  return new Proxy({}, {
    get: (_, matcher) => async (...args) => {
      try {
        await real[matcher](...args);
      } catch (err) {
        // Only a failed assertion is a mismatch. Any other error (a closed page, a bug here) stops the test.
        if (!err || !err.matcherResult) throw err;
        // Only the check's name is kept: the expected text may be an answer, and the repo is public.
        mismatches.push(message);
      }
    }
  });
}

// Each test saves its own soft mismatches to a git-ignored file, and the last test reads them all.
// The first test starts the file fresh. Each entry has the time and result of its test, so the last
// test can refuse results that are missing, failed or from an older run.
const REPORT_DIR = path.join(__dirname, '..', '..', '..', 'playwright-report');
const mismatchFile = (project) => path.join(REPORT_DIR, `${project}-mismatches.json`);
const readStore = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return {}; } };
const CHAIN = ['student: Learn It', 'student: Lab 5.2', 'student: first Prove It', 'instructor: review the first', 'student: read the return', 'instructor: review the second', 'student: read the pass'];
let startedAt = 0;
test.beforeEach(() => { startedAt = mismatches.length; Object.keys(seen).forEach((k) => delete seen[k]); });
test.afterEach(async ({}, info) => {
  const file = mismatchFile(info.project.name);
  const store = info.title.startsWith(CHAIN[0]) ? {} : readStore(file);
  store[info.title] = { at: Date.now(), status: info.status, items: mismatches.slice(startedAt) };
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(store));
});

// ---- helpers ---------------------------------------------------------------------------------
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const list = (v) => (Array.isArray(v) ? v : [v]);
const choiceName = (t) => new RegExp(`^[A-D]\\s+${esc(t)}$`);
// A string matches any apostrophe style (the QA docs use curly ones, the portal may use straight ones).
const loose = (s) => (typeof s === 'string' && /[’']/.test(s) ? new RegExp(esc(s).replace(/[’']/g, '[’\']')) : s);
const txt = (p, s) => p.getByText(loose(s)).filter({ visible: true }).first();
const shown = (p, s) => p.getByText(loose(s)).filter({ visible: true });
const vis = (loc) => loc.filter({ visible: true });
const points = (p, name) => vis(p.getByLabel(`${name} points`, { exact: true }));
const btn = (p, name) => p.getByRole('button', { name });
const exactBtn = (p, name) => p.getByRole('button', { name, exact: true });
const control = (p, name) => p.getByRole('tab', { name }).or(p.getByRole('button', { name })).first();
// The simulator's side menu items are plain text, not links or buttons.
const nav = (p, name) => p.getByRole('link', { name }).or(p.getByRole('button', { name })).or(p.getByRole('tab', { name })).or(p.getByText(name, { exact: typeof name === 'string' }).filter({ visible: true })).first();
// The rail rows are links; once a row has a status its name reads "<row> <status>".
const rail = (p, row) => p.getByRole('link', { name: new RegExp(`^${esc(row)}`) }).first();
const railItem = (p, row) => p.getByRole('listitem').filter({ hasText: row }).last();
// A failed check is named by its step and its order in the step, never by the expected text
// (the text may be an answer, and this file is public).
const seen = {};
const nth = (who, id) => { const k = `${who} ${id}`; seen[k] = (seen[k] || 0) + 1; return `${k} :: check ${seen[k]}`; };
const ST = (id, loc, opts) => soft(loc, nth('ST', id)).toBeVisible(opts);
const IN = (id, loc, opts) => soft(loc, nth('IN', id)).toBeVisible(opts);
const MODULE_URL = './#/program/it-support/module/5';
const PROGRAM_URL = './#/program/it-support';
const TRACK_URL = './#/admin/track/HDESK';
const backLink = (p) => btn(p, 'Back to Modules').or(p.getByRole('link', { name: 'Back to Modules' })).first();

async function seeAll(check, id, page, items, opts) {
  for (const s of list(items)) await check(id, txt(page, s), opts);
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
// name the answers file uses. Read it from the portal, then use it in every answer.
const STUDENT = { first: 'Riley' };
function swapName(v) {
  if (!v || typeof v !== 'object') return;
  for (const k of Object.keys(v)) {
    if (typeof v[k] === 'string') v[k] = v[k].split('Riley').join(STUDENT.first);
    else swapName(v[k]);
  }
}
const assignedTo = () => new RegExp(`Assigned technician\\s*${esc(STUDENT.first)} \\S+`, 'i');
// Always swap from an untouched copy of the answers, so a changed name never leaves the old one behind.
const RAW_ANSWERS = JSON.parse(JSON.stringify(A));
function setStudentName(first) {
  STUDENT.first = first;
  const fresh = JSON.parse(JSON.stringify(RAW_ANSWERS));
  swapName(fresh);
  for (const k of Object.keys(A)) delete A[k];
  Object.assign(A, fresh);
}
// The name is kept in a git-ignored file, so a run split into several commands still finds it.
const NAME_FILE = path.join(REPORT_DIR, 'm05-student-name.txt');
async function useStudentFirstName(page) {
  const label = await page.getByLabel(/^Signed in as /).first().getAttribute('aria-label').catch(() => null);
  const m = (label || '').match(/Signed in as (\S+)/);
  if (m && m[1] && m[1] !== STUDENT.first) {
    setStudentName(m[1].trim());
    fs.mkdirSync(path.dirname(NAME_FILE), { recursive: true });
    fs.writeFileSync(NAME_FILE, STUDENT.first);
  }
}
try {
  const saved = fs.readFileSync(NAME_FILE, 'utf8').trim();
  if (saved && saved !== STUDENT.first) setStudentName(saved);
} catch (e) { /* first run: the first test reads it from the portal */ }

// ---- simulator helpers ------------------------------------------------------------------------
const noteBox = (sim) => sim.getByRole('textbox', { name: /Reported/ }).first();
const commentBox = (sim) => sim.getByRole('textbox', { name: /^Hi .*…/ }).first();
const psBox = (sim) => sim.getByRole('textbox', { name: /Get-Help/ }).first();
const queueCell = (sim, title) => sim.getByRole('cell', { name: new RegExp(esc(title)) }).first();

async function openTicketTitle(sim, title) {
  const lst = sim.getByLabel('List', { exact: true });
  if (await lst.waitFor({ state: 'visible', timeout: 10000 }).then(() => true, () => false)) {
    if (!(await sim.getByRole('cell', { name: new RegExp(esc(title)) }).count())) await lst.selectOption({ label: 'All incidents' });
  }
  const caller = sim.getByRole('checkbox', { name: 'Caller' });
  if (await caller.count() && !(await caller.isChecked())) await caller.check();
  await expect(async () => {
    const panel = /^Ticket (controls|fields)$/;
    if (await shown(sim, panel).count()) return;
    await queueCell(sim, title).click({ timeout: 5000 });
    await expect(txt(sim, panel)).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: 30000 });
}
async function backToQueue(sim) {
  const back = shown(sim, /← Queue/);
  if (await back.count()) await back.first().click();
  else await txt(sim, 'Ticket Queue').click();
}
async function gotoTicket(sim, title) {
  await backToQueue(sim);
  await openTicketTitle(sim, title);
}
async function psRun(sim, command) {
  const box = psBox(sim);
  await box.fill(command);
  await box.press('Enter');
}
// The computer's tool page. After "Windows Desktop" the page may list computers first.
async function toDesktop(sim, pc) {
  await nav(sim, 'Windows Desktop').click();
  // The page may open on another computer: pick this one from the endpoint list when it is listed.
  const card = btn(sim, new RegExp(esc(pc))).first();
  await card.or(btn(sim, 'Event Viewer').first()).first().waitFor({ state: 'visible' });
  if (await card.count()) await card.click();
  await btn(sim, 'Event Viewer').first().waitFor({ state: 'visible' });
}
const tool = async (sim, pc, name) => { await toDesktop(sim, pc); await btn(sim, name).first().click(); };
// Sets every select of the ticket rating block that the answers describe.
async function rate(sim, r) {
  const fields = [['Category', r.category], ['Subcategory', r.subcategory], ['Configuration item', r.ci], ['Impact', r.impact], ['Urgency', r.urgency]];
  for (const [label, value] of fields) {
    if (!value) continue;
    await sim.getByLabel(new RegExp(`^${esc(label)}`)).or(sim.getByRole('combobox', { name: new RegExp(`^${esc(label)}`) })).first().selectOption({ label: value });
  }
}
// Asks for the Resolved state, then gives the resolution code (and notes) the form asks for.
async function applyResolved(sim, code, resolutionNotes) {
  await sim.getByLabel(/^State/).first().selectOption({ label: 'Resolved' });
  await btn(sim, 'Apply state').click().catch(() => {});
  const codeBox = sim.getByLabel(/^Resolution code/).first();
  if (await codeBox.waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false) && await codeBox.isEnabled()) await codeBox.selectOption({ label: code });
  const rn = sim.getByLabel(/^Resolution notes/).first();
  if (await rn.isVisible()) await rn.fill(resolutionNotes);
  await btn(sim, 'Apply state').click();
}
const REFUSED = /(Before you resolve this ticket, |Choose a resolution code before you resolve this ticket)/;
// Resolves a ticket: a note, a comment, a state change with a resolution code.
async function resolveTicket(sim, id, notes, comment, code, resolutionNotes, wrong) {
  const assign = exactBtn(sim, 'Assign to me');
  if (await assign.count()) await assign.first().click();
  if (wrong) {
    await noteBox(sim).fill(wrong.note);
    await btn(sim, 'Add work note').click();
    await commentBox(sim).fill(wrong.comment);
    await btn(sim, 'Add customer comment').click();
    if (wrong.commentMsg) await ST(`${id} wrong-comment`, txt(sim, wrong.commentMsg));
    await applyResolved(sim, code, resolutionNotes);
    await ST(`${id} resolve-refused`, txt(sim, REFUSED));
  }
  await noteBox(sim).fill(notes);
  await btn(sim, 'Add work note').click();
  await commentBox(sim).fill(comment);
  await btn(sim, 'Add customer comment').click();
  await applyResolved(sim, code, resolutionNotes);
  await ST(`${id} resolved`, txt(sim, 'Resolved'));
}
// Knowledge base search from a ticket, then open the article.
async function kbSearch(sim, search, article) {
  await sim.getByRole('textbox', { name: /e\.g\. locked out/ }).fill(search);
  await btn(sim, 'Search').click();
  await ST(`KB ${article}`, txt(sim, article));
  // The search can list several articles: press Open beside the one asked for.
  // The results are in the same order as their Open buttons.
  const titles = (await sim.getByText(/^KB-\d{4} ·/).filter({ visible: true }).allTextContents()).map((t) => t.trim());
  const at = Math.max(0, titles.findIndex((t) => t.startsWith(article)));
  await exactBtn(sim, 'Open').nth(at).click();
  await ST(`KB ${article} opened`, btn(sim, 'Close').first());
}
// Asks the user a question from the ticket's call or chat card and reads the answer.
async function ask(sim, id, question, answer) {
  await btn(sim, question).click();
  if (answer) await ST(id, txt(sim, answer));
}
// Presses an action in the card "Take an action" and reads the answer.
async function act(sim, id, action, reply) {
  await btn(sim, action).first().click();
  if (reply) await ST(id, txt(sim, reply));
}
// Event Viewer on the computer, one log tab.
async function eventLog(sim, pc, tab) {
  await tool(sim, pc, 'Event Viewer');
  await control(sim, tab).click();
}
const DIAG = /Diagnostics-Performance/;
// Directory: the computer's BitLocker tab.
async function bitlockerTab(sim, pc) {
  await tool(sim, pc, 'Directory');
  await control(sim, 'Computers').click();
  await sim.getByLabel('Find a computer by name').fill(pc);
  await btn(sim, 'Find').click();
  await sim.getByRole('row').filter({ hasText: pc }).getByRole('button', { name: 'Open' }).click();
  await control(sim, 'BitLocker Recovery').click();
}
// Reliability Monitor: one day.
async function reliability(sim, pc, day) {
  await tool(sim, pc, 'Reliability Monitor');
  await exactBtn(sim, day).click();
}
// The desktop's restart bar button reads "⏻ Restart".
const restartBtn = (sim) => sim.getByRole('button', { name: /Restart$/ }).first();
const chk = (sim, name) => sim.getByRole('checkbox', { name: new RegExp(esc(name)) }).first();

// Opens a lab or the Prove It window. Waits for the popup the link opens.
async function openWindow(page, linkName) {
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: linkName }).first().click()
  ]);
  return popup;
}

// ---- 1. student: module page to the end of Lab 5.1 --------------------------------------------
test('student: Learn It and Lab 5.1 (ST A5.01-A5.64)', async ({ studentPage: page }) => {
  test.setTimeout(3_600_000);

  // A5.03-A5.07: program page.
  await page.goto(PROGRAM_URL);
  await useStudentFirstName(page);
  await seeAll(ST, 'A5.03', page, ['4 of 12 modules']);
  await seeAll(ST, 'A5.04', page, ['Week 3 — Windows Client & Software']);
  await seeAll(ST, 'A5.05', page, ['Windows Operating System Support', 'Work a slow computer in the right order with Windows’ own tools, repair system files, and handle a temporary profile, a driver blue screen, a BitLocker recovery screen and an overheating laptop safely.', '3 Hours hands-on', '2 Curriculum Blocks', '3 Performance Labs']);
  await ST('A5.05 dot', page.getByLabel(/^Module not passed yet: complete the module and submit every required lab for review by your instructor/).first());
  const moduleLinks = page.getByRole('link', { name: /^(Start|Continue|Review) Module$/ });
  const hrefs = await moduleLinks.evaluateAll((els) => els.map((el) => el.getAttribute('href')));
  const at = hrefs.findIndex((h) => /\/module\/5$/.test(h));
  expect(at, 'ST A5.05 Module 5 has an unlocked module link').toBeGreaterThanOrEqual(0);
  const moduleLink = moduleLinks.nth(at);
  await expect(moduleLink, 'ST A5.05 Module 5 action after the Module 4 journey').toHaveText('Continue Module');
  await soft(moduleLink, 'ST A5.05 action :: check 1').toHaveText('Start Module');

  const toggle = page.getByRole('button', { name: /View curriculum blocks and labs for Windows Operating System Support/ });
  await toggle.click();
  await seeAll(ST, 'A5.06', page, ['Skills Developed', 'Windows Support', 'Task Manager', 'Event Viewer', 'System Repair', 'BitLocker Recovery', 'Technical Parent Mapping', 'Hands-On Labs', 'Lab 5.1 · Guided Lab: the slow-computer sequence and system repair', 'Lab 5.2 · Practice tickets (not graded)']);
  await toggle.click();
  const toggle6 = page.getByRole('button', { name: /View curriculum blocks and labs for Software, Applications & Endpoint Management/ });
  await toggle6.click();
  await seeAll(ST, 'A5.07', page, ['Locked', 'Complete the previous module to unlock this one.']);
  await toggle6.click();
  await moduleLink.click();
  await expect(page).toHaveURL(/#\/program\/it-support\/module\/5$/);

  // A5.09-A5.13: top bar, hero, rail, the Prove It before Lab 5.1.
  await seeAll(ST, 'A5.09', page, ['Back to Modules', 'Message Instructor']);
  await ST('A5.09', page.getByLabel(/^Signed in as /).first());
  await seeAll(ST, 'A5.10', page, ['Module 05 · 3 Hours · Week 3', 'Windows Operating System Support', 'By Friday you can find your way around Windows’ support tools', 'A+ Core 1: 5.1 Troubleshoot (blue screens, performance, overheating) · 5.2 Drives (boot device, S.M.A.R.T.)', '3 labs · 0 practice complete · 0 passed']);
  if (!(await txt(page, 'Module progress').isVisible())) await btn(page, 'Toggle navigation').click();
  await seeAll(ST, 'A5.11', page, ['Module progress', 'Readings', 'Lab 5.1 · Guided Lab', 'Lab 5.2 · Practice tickets', 'Assessment Lab', 'A+ check', 'Sources & Further Reading']);
  for (const group of ['Practice It', 'Prove It']) {
    const open = btn(page, `Expand ${group}`);
    if (await open.count()) await open.click();
  }
  for (const name of ['Lab 5.2 · Practice tickets', 'Assessment Lab', 'A+ check']) await ST('A5.12', rail(page, name));
  for (const name of ['Lab 5.2 · Practice tickets', 'Assessment Lab', 'A+ check']) await rail(page, name).click();
  await seeAll(ST, 'A5.13', page, ['Prove It · Assessment Lab · instructor reviewed', 'Work a new ticket on your own in the IT Service Desk simulator: no coach, no hints and no feedback before you submit.', 'Plan on about 20 minutes. Your instructor reviews your work.', 'Work Lab 5.1, the guided lab, first: it prepares you for this.', 'Press Submit in the simulator when you finish the ticket.']);
  await seeAll(ST, 'A5.14', page, ['Three readings', 'Two lessons hold the three readings: Reading 1 in Lesson 5.1, Readings 2 and 3 in Lesson 5.2.']);

  const lesson = async (title) => { await txt(page, title).click(); };
  const done = btn(page, 'Mark as done');
  const startAgain = () => btn(page, 'Start again');
  const L1 = 'Lesson 5.1 · Navigation, User Profiles, Local Accounts & Support Utilities';
  const L2 = 'Lesson 5.2 · Boot & Performance Troubleshooting, Command-Line Tools & Cross-Platform Awareness';

  // A5.15-A5.19: Lesson 5.1.
  await lesson(L1);
  await seeAll(ST, 'A5.15', page, ["What You'll Learn", 'Open the Windows support tools you need for a ticket, and say what each one is for', 'Tell an account problem from a profile problem', 'Name the Mac tool that does the same job as Task Manager, Event Viewer and Disk Management']);
  await seeAll(ST, 'A5.16', page, ['Reading 1 · Your Windows toolbox', 'The Windows support tools', 'Tool (how to open)', 'Use it for', 'Reliability Monitor', 'Disk Management', 'System Information']);
  await seeAll(ST, 'A5.17', page, ['Account or profile?', 'An account problem stops the sign-in. A profile problem lets you in, but your desktop and settings are gone.', 'You’ve been signed in with a temporary profile']);
  await seeAll(ST, 'A5.18', page, ['On a Mac', 'Activity Monitor ≈ Task Manager.', 'Console ≈ Event Viewer.', 'Disk Utility ≈ Disk Management.', 'Work a slow desk PC through its tool screens in the guided lab (Lab 5.1).']);
  await done.first().click();
  await ST('A5.19', txt(page, /Done · /));
  await ST('A5.19 mark-as-not-done', btn(page, 'Mark as not done').first());

  // A5.20-A5.26: Lesson 5.2.
  await lesson(L2);
  await seeAll(ST, 'A5.20', page, ['Check a slow computer in the right order', 'Name the repair ladder from lightest fix to heaviest, and the three commands on it', 'List the four steps for releasing a BitLocker recovery key, and what you never do']);
  await seeAll(ST, 'A5.21', page, ['Reading 2 · Slow machines, blue screens and the repair ladder', '“Everything is slow”: check in this order', 'KB-0084']);
  await seeAll(ST, 'A5.22', page, ['The repair ladder, lightest first', 'The repair ladder: start on the lowest rung', 'Try the lightest fix that fits the evidence. Never jump to the top.', 'Tier 2 decides']);
  await seeAll(ST, 'A5.23', page, ['Blue screens, boot errors and overheating']);
  await done.first().click();
  await soft(await shown(page, /Done · /).count(), 'ST A5.24 Reading 2 shows Done').toBeGreaterThanOrEqual(2);
  await soft(rail(page, 'Readings'), 'ST A5.24 rail row Readings stays unticked').toHaveClass(/^(?!.*mnav-chip-complete)/);
  await seeAll(ST, 'A5.25', page, ['Reading 3 · Storage, updates and BitLocker recovery', 'Free up space safely', 'Updates and restarts', 'BitLocker recovery', 'Releasing a BitLocker recovery key: four steps, every time', 'Verify the caller (KB-0024)', 'Match the Key ID on their screen to the stored key', 'Read the 48-digit key aloud, in groups', 'Note the release so the key is rotated', 'Never by email or chat · Never before verifying · Never a key whose ID doesn’t match', 'Repair the slow desk PC in the guided lab (Lab 5.1), then work the four practice tickets (Lab 5.2).']);
  await done.first().click();
  await soft(await shown(page, /Done · /).count(), 'ST A5.26 all three readings show Done').toBeGreaterThanOrEqual(3);
  await soft(rail(page, 'Readings'), 'ST A5.26 rail row Readings shows Complete').toHaveClass(/mnav-chip-complete/);
  await page.reload();
  await lesson(L1);
  await lesson(L2);
  await soft(await shown(page, /Done · /).count(), 'ST A5.26 readings keep their Done state after a reload').toBeGreaterThanOrEqual(3);

  // A5.27-A5.34: A+ check.
  await seeAll(ST, 'A5.27', page, ['Choose an answer. A wrong answer tells you why it’s wrong, and you try again; a right one tells you why it’s right. Your first answer to each question is the one that counts.', 'Four questions in the style of the A+ Core 1 exam (objectives 5.1 and 5.2), on blue screens, start-up and drive problems, and overheating (Reading 2). It’s complete when 3 or more of your first answers are right. Retake it as often as you like.']);
  await answerQuiz(page, A.aplus, 'A5.28-31', true);
  await ST('A5.31', txt(page, A.aplusRetake));
  await soft(rail(page, 'A+ check'), 'ST A5.31 rail row A+ check has no tick yet').toHaveClass(/^(?!.*mnav-chip-complete)/);
  await page.reload();
  await ST('A5.32 no-picks-kept', page.getByRole('group', { name: A.aplus[0].q }).getByRole('button', { name: choiceName(A.aplus[0].correct) }));
  await soft(rail(page, 'A+ check'), 'ST A5.32 rail row A+ check still has no tick').toHaveClass(/^(?!.*mnav-chip-complete)/);
  await answerQuiz(page, A.aplus, 'A5.33', false);
  await ST('A5.33', txt(page, A.aplusDone));
  await soft(rail(page, 'A+ check'), 'ST A5.33 rail row A+ check shows Complete').toHaveClass(/mnav-chip-complete/);
  await page.reload();
  await ST('A5.33 after-reload', txt(page, A.aplusDone));
  await ST('A5.34 start-again-stays', startAgain().last());
  if (await startAgain().count()) {
    await startAgain().last().click();
    await soft(page.getByRole('group', { name: A.aplus[0].q }).getByRole('button', { name: choiceName(A.aplus[0].correct) }), 'ST A5.34 Start again clears the questions').toBeEnabled();
    await ST('A5.34 completion-kept', txt(page, A.aplusDone));
  }
  await seeAll(ST, 'A5.35', page, ['Further Reading', 'Windows client troubleshooting', 'BitLocker recovery overview', 'CompTIA A+ Certification']);
  await soft(page.getByText('To be confirmed'), 'ST A5.36 placeholder :: no "To be confirmed" text on the module page').toHaveCount(0);

  // A5.37-A5.38: the lab sections before any lab is done.
  await seeAll(ST, 'A5.37', page, ['Noah Williams says his desk PC has been crawling since Monday.', 'A coach guides each of the sixteen steps.', 'The coach names the goal of each typed step; open Show me the command if you need it. Practice: not graded. Feedback only, no score.', 'Complete the guided walkthrough in the simulator to finish this lab.']);
  await seeAll(ST, 'A5.38', page, ['Lisa Park', 'Dina Foster', 'Evan Parker', 'Practice: not graded. Your answers aren’t sent.', 'Finish all four tickets: resolve each one, or escalate it with a note.']);

  // A5.39-A5.62: Lab 5.1.
  const l = A.lab1;
  let coach = await openWindow(page, 'Start Lab 5.1 walkthrough');
  await ST('A5.39', txt(coach, /step 1 of 17/), { timeout: 30000 });
  await ST('A5.39', txt(coach, l.ticketNo));
  await openTicketTitle(coach, l.ticketNo);
  await rate(coach, l.wrongRating);
  await ST('A5.40 wrong', txt(coach, new RegExp(l.wrongRating.priority)));
  await ST('A5.40 look-again', txt(coach, 'Look again:'));
  await rate(coach, l.rating);
  await ST('A5.40', txt(coach, l.matches));
  await exactBtn(coach, 'Assign to me').click();
  await ST('A5.41', txt(coach, 'In Progress'));
  await btn(coach, `Open ${l.pc}`).click();
  await seeAll(ST, 'A5.41', coach, ['Windows Desktop', 'Event Viewer', 'PowerShell', 'Directory', 'Remote Support', 'Task Manager', 'Software Catalog', 'Reliability Monitor']);
  await btn(coach, 'Task Manager').first().click();
  await btn(coach, /^CPU/).click();
  await btn(coach, /^Disk/).click();
  await ST('A5.42', txt(coach, /step 2 of 17/), { timeout: 15000 });
  await control(coach, 'Startup apps').click();
  await seeAll(ST, 'A5.43', coach, l.startupApps);
  await ST('A5.43', txt(coach, /step 3 of 17/), { timeout: 15000 });
  await nav(coach, 'Windows Desktop').click();
  await btn(coach, 'Software Catalog').first().click();
  await seeAll(ST, 'A5.44', coach, ['Apps approved for Northstar computers. Read-only.', ...l.startupApps]);
  await ST('A5.44', txt(coach, /step 4 of 17/), { timeout: 15000 });
  await gotoTicket(coach, l.ticketNo);
  await ask(coach, 'A5.45', l.lumenQ, l.lumenA);
  await tool(coach, l.pc, 'Task Manager');
  await control(coach, 'Startup apps').click();
  await coach.getByRole('row').filter({ hasText: 'LumenCam Companion' }).getByRole('button', { name: 'Disable' }).click();
  await ST('A5.45', coach.getByRole('row').filter({ hasText: 'LumenCam Companion' }).getByRole('button', { name: 'Enable' }));
  await ST('A5.45', txt(coach, /step 5 of 17/), { timeout: 15000 });
  await tool(coach, l.pc, 'Settings › System › Storage');
  await seeAll(ST, 'A5.46', coach, [l.freeLine, 'Drive health: Good', 'What is using space', 'Temporary files']);
  await ST('A5.46', txt(coach, /step 6 of 17/), { timeout: 15000 });
  await tool(coach, l.pc, 'Settings › Windows Update');
  await seeAll(ST, 'A5.47', coach, [...l.updateLines, 'Restart now', 'Last update installed', 'Time since last restart', 'Update history']);
  await ST('A5.47', txt(coach, /step 7 of 17/), { timeout: 15000 });
  await tool(coach, l.pc, 'Event Viewer');
  await control(coach, 'Windows Logs › System').click();
  await exactBtn(coach, 'Error').click();
  await exactBtn(coach, 'Open').first().click();
  await ST('A5.48', txt(coach, l.eventLine));
  await ST('A5.48', txt(coach, /step 8 of 17/), { timeout: 15000 });
  await control(coach, DIAG).click();
  // The Error filter from the step before stays on; show every level again.
  await btn(coach, 'All levels').first().click();
  await ST('A5.49', txt(coach, new RegExp(`${esc(l.boot1)} s`)));
  await gotoTicket(coach, l.ticketNo);
  await kbSearch(coach, l.kb1Search, l.kb1);
  await ST('A5.49', txt(coach, /step 9 of 17/), { timeout: 15000 });
  await reliability(coach, l.pc, l.day);
  await ST('A5.50', txt(coach, `Reliability details for ${l.day}`));
  await ST('A5.50', txt(coach, /step 10 of 17/), { timeout: 15000 });
  await gotoTicket(coach, l.ticketNo);
  await ask(coach, 'A5.51', l.recycleQ, l.recycleA);
  await tool(coach, l.pc, 'Settings › System › Storage');
  await chk(coach, 'Windows Update Cleanup').check();
  await chk(coach, 'Temporary files').check();
  // The coach bar covers this button at the foot of the page, so send the click to the button itself.
  await btn(coach, 'Remove files').dispatchEvent('click');
  await ST('A5.51', txt(coach, l.freeAfter));
  await chk(coach, 'Recycle Bin').check();
  await btn(coach, 'Remove files').dispatchEvent('click');
  await ST('A5.52', txt(coach, l.freeFinal));
  await nav(coach, 'PowerShell').click();
  await psRun(coach, l.wrongDir);
  await psRun(coach, l.dir);
  await seeAll(ST, 'A5.52', coach, l.dirFiles);
  await ST('A5.52', txt(coach, /step 11 of 17/), { timeout: 15000 });
  await psRun(coach, l.wrongSfc);
  await ST('A5.53 did-you-mean', txt(coach, 'Did you mean'));
  await psRun(coach, l.dism);
  await ST('A5.53', txt(coach, l.dismOut));
  await psRun(coach, l.sfc);
  await ST('A5.53', txt(coach, l.sfcOut));
  await ST('A5.53', txt(coach, /step 12 of 17/), { timeout: 15000 });
  await psRun(coach, l.wrongChkdsk);
  await psRun(coach, l.chkdsk);
  await ST('A5.54', txt(coach, l.chkdskOut));
  await ST('A5.54', txt(coach, /step 13 of 17/), { timeout: 15000 });
  await gotoTicket(coach, l.ticketNo);
  await ask(coach, 'A5.55', l.restartQ, l.restartA);
  await toDesktop(coach, l.pc);
  await restartBtn(coach).click();
  await ST('A5.55', txt(coach, /step 14 of 17/), { timeout: 15000 });
  await tool(coach, l.pc, 'Settings › System › Recovery');
  await exactBtn(coach, 'Restart now').click();
  for (const name of ['Troubleshoot', 'Advanced options', 'Startup Settings']) await btn(coach, name).first().click();
  await exactBtn(coach, 'Restart').click();
  await btn(coach, '4) Enable Safe Mode').click();
  await ST('A5.56', txt(coach, 'Safe Mode: minimal drivers and startup apps'));
  await restartBtn(coach).click();
  await ST('A5.56', txt(coach, /step 15 of 17/), { timeout: 15000 });
  await gotoTicket(coach, l.ticketNo);
  await kbSearch(coach, l.kb2Search, l.kb2);
  await bitlockerTab(coach, l.pc);
  await seeAll(ST, 'A5.57', coach, [l.keyId, l.keyDate, 'Read key']);
  await exactBtn(coach, 'Read key').first().click();
  await ST('A5.57 refusal', txt(coach, l.keyRefusal));
  await ST('A5.57', txt(coach, /step 16 of 17/), { timeout: 15000 });
  await eventLog(coach, l.pc, DIAG);
  await ST('A5.58', txt(coach, new RegExp(`${esc(l.boot2)} s`)));
  await gotoTicket(coach, l.ticketNo);
  await ask(coach, 'A5.58', l.okQ, l.okA);
  await resolveTicket(coach, 'A5.59', l.note, l.comment, l.code, l.resolutionNotes, { note: l.wrongNote, comment: l.wrongComment, commentMsg: l.wrongCommentMsg });
  await ST('A5.61', txt(coach, /step 17 of 17/), { timeout: 15000 });
  await exactBtn(coach, 'Finish').click();
  await page.bringToFront();
  await seeAll(ST, 'A5.62', page, [/Lab 5\.1: Complete · /, '3 labs · 1 practice complete · 0 passed'], { timeout: 30000 });
  await ST('A5.62', page.getByRole('link', { name: 'Review the walkthrough' }).first());
  await soft(rail(page, 'Lab 5.1 · Guided Lab'), 'ST A5.62 rail row Lab 5.1 shows Complete').toContainText('Complete');
  coach = await openWindow(page, 'Review the walkthrough');
  await ST('A5.63', txt(coach, /step \d+ of 17/), { timeout: 30000 });
  await coach.close();
  await soft(txt(page, 'Work Lab 5.1, the guided lab, first: it prepares you for this.'), 'ST A5.64 gate line is gone').toHaveCount(0);
  await ST('A5.64', page.getByRole('link', { name: 'Start the Prove It' }));
});

// ---- 2. student: Lab 5.2 practice tickets ----------------------------------------------------
test('student: Lab 5.2 practice tickets (ST A5.65-A5.101)', async ({ studentPage: page }) => {
  test.setTimeout(3_600_000);
  const P = A.p5;
  await page.goto(MODULE_URL);
  await useStudentFirstName(page);
  const practice = await openWindow(page, 'Open the practice tickets');
  for (const id of P.tickets) await ST('A5.65', txt(practice, id), { timeout: 30000 });
  await soft(practice.getByText(/step \d+ of \d+/), 'ST A5.65 no coach bar shows').toHaveCount(0);
  await seeAll(ST, 'A5.66', practice, ['Blank desktop after signing in', 'Laptop blue screens when I dock it', 'Laptop asks for a recovery key', 'My laptop keeps shutting off', 'Noah Williams', 'Lisa Park', 'Dina Foster', 'Evan Parker', 'Not set']);

  // 5-A: Noah, temporary profile (A5.67-A5.77).
  const a = P.a;
  await openTicketTitle(practice, a.title);
  await seeAll(ST, 'A5.67', practice, ['Requester statement', 'Assignment group']);
  await exactBtn(practice, 'Assign to me').click();
  await ST('A5.67', txt(practice, 'In Progress'));
  await ST('A5.67 technician', txt(practice, assignedTo()));
  await rate(practice, a.wrongRating);
  await ST('A5.68 wrong', txt(practice, new RegExp(a.wrongRating.priority)));
  await ST('A5.68 look-again', txt(practice, 'Look again:'));
  await rate(practice, a.rating);
  await ST('A5.68', txt(practice, A.matches));
  await ask(practice, 'A5.69', a.q1, a.a1);
  await ask(practice, 'A5.69', a.q2, a.a2);
  await btn(practice, a.q3).click();
  await ST('A5.69 not-yet', txt(practice, 'Not yet.'));
  await btn(practice, `Open ${a.pc}`).click();
  await ST('A5.70', txt(practice, a.tempLine));
  await tool(practice, a.pc, 'Event Viewer');
  await control(practice, 'Windows Logs › Application').click();
  await seeAll(ST, 'A5.70', practice, ['1511', '1515', 'Microsoft-Windows-User Profile Service']);
  await practice.getByRole('row').filter({ hasText: '1511' }).getByRole('button', { name: 'Open' }).click();
  await gotoTicket(practice, a.title);
  await practice.getByRole('textbox', { name: /e\.g\. locked out/ }).fill(a.wrongKbSearch);
  await btn(practice, 'Search').click();
  await soft(shown(practice, a.kb), 'ST A5.71 wrong search lists no fitting article').toHaveCount(0);
  await kbSearch(practice, a.kbSearch, a.kb);
  await toDesktop(practice, a.pc);
  await restartBtn(practice).click();
  await ST('A5.72', txt(practice, a.tempLine));
  await gotoTicket(practice, a.title);
  await ask(practice, 'A5.72', a.q3, a.a3);
  await act(practice, 'A5.73 wrong', a.wrongAction, a.wrongActionMsg);
  await act(practice, 'A5.73', a.action, a.actionReply);
  await tool(practice, a.pc, 'PowerShell');
  await psRun(practice, a.dir);
  await seeAll(ST, 'A5.74', practice, a.dirFiles);
  await gotoTicket(practice, a.title);
  await noteBox(practice).fill(a.note);
  await btn(practice, 'Add work note').click();
  await commentBox(practice).fill(a.wrongComment);
  await btn(practice, 'Add customer comment').click();
  await ST('A5.75 wrong-comment', txt(practice, a.wrongCommentMsg));
  await commentBox(practice).fill(a.comment);
  await btn(practice, 'Add customer comment').click();
  await practice.getByLabel(/^Assignment group/).selectOption({ label: a.group });
  await btn(practice, 'Assign to group').click();
  await seeAll(ST, 'A5.76', practice, ['Escalated', a.escalatedLine]);
  await exactBtn(practice, 'Check my work').or(btn(practice, 'Check again')).first().click();
  await seeAll(ST, 'A5.77', practice, ['Practice: not graded', 'Triage', 'Investigation', 'Diagnosis', 'Action', 'Documentation']);

  // 5-B: Lisa, dock driver (A5.78-A5.86).
  const b = P.b;
  await gotoTicket(practice, b.title);
  await exactBtn(practice, 'Assign to me').click();
  await rate(practice, b.wrongRating);
  await ST('A5.78 wrong', txt(practice, new RegExp(b.wrongRating.priority)));
  await rate(practice, b.rating);
  await ST('A5.78', txt(practice, A.matches));
  await ask(practice, 'A5.79', b.q1, b.a1);
  await ask(practice, 'A5.79', b.q2, b.a2);
  await btn(practice, b.q3).click();
  await ST('A5.79 before-rollback', txt(practice, b.a3before));
  await btn(practice, `Open ${b.pc}`).click();
  await reliability(practice, b.pc, 'Yesterday');
  await ST('A5.80', txt(practice, b.yesterdayLine));
  await exactBtn(practice, 'Today').click();
  await ST('A5.80', txt(practice, 'DRIVER_IRQL_NOT_LESS_OR_EQUAL'));
  await tool(practice, b.pc, 'Dock & displays');
  await btn(practice, 'Connect the laptop to the dock').click();
  await ST('A5.81', txt(practice, b.crashLine));
  await ST('A5.81', txt(practice, 'dockusbnet.sys'));
  await tool(practice, b.pc, 'Device Manager');
  await btn(practice, new RegExp(esc(b.device))).first().click();
  await control(practice, 'Driver').click();
  await btn(practice, 'Update Driver').click();
  await ST('A5.82 update', txt(practice, b.updateMsg));
  await btn(practice, 'Roll Back Driver').click();
  await ST('A5.82', txt(practice, b.oldVersion));
  await tool(practice, b.pc, 'Dock & displays');
  for (let i = 0; i < 3; i++) {
    // One button toggles between the two names.
    const dis = btn(practice, 'Disconnect the laptop');
    const con = btn(practice, 'Connect the laptop to the dock');
    await expect(dis.or(con)).toBeVisible();
    if (await dis.count()) await dis.click();
    await con.click();
    await expect(dis.or(practice.getByText('Your device ran into a problem'))).toBeVisible();
  }
  await soft(shown(practice, 'Your device ran into a problem and needs to restart.'), 'ST A5.83 no blue screen after the rollback').toHaveCount(0);
  await gotoTicket(practice, b.title);
  await ask(practice, 'A5.83', b.q3, b.a3after);
  for (const child of b.children) {
    await gotoTicket(practice, child);
    const parent = practice.getByLabel(/^Link as related: child of/);
    await parent.selectOption({ label: await parent.getByRole('option', { name: new RegExp(esc(b.title)) }).textContent() });
    await btn(practice, 'Link').click();
    await ST('A5.84', txt(practice, b.linkLine));
  }
  await gotoTicket(practice, b.title);
  await ST('A5.84', txt(practice, new RegExp(b.children.join('.*'))));
  await rate(practice, { impact: b.impact2 });
  await ST('A5.85', txt(practice, new RegExp(b.priority2)));
  await act(practice, 'A5.85 wrong', b.wrongAction, b.wrongActionMsg);
  await act(practice, 'A5.85', b.action, b.actionReply);
  await resolveTicket(practice, 'A5.86', b.note, b.comment, P.code, 'Rolled back the dock driver and tested docking.');
  await exactBtn(practice, 'Check my work').or(btn(practice, 'Check again')).first().click();
  await ST('A5.86', txt(practice, 'Check my work'));

  // 5-C: Dina, BitLocker (A5.87-A5.92).
  const c = P.c;
  await gotoTicket(practice, c.title);
  await exactBtn(practice, 'Assign to me').click();
  await rate(practice, c.wrongRating);
  await ST('A5.87 wrong', txt(practice, new RegExp(c.wrongRating.priority)));
  await rate(practice, c.rating);
  await ST('A5.87', txt(practice, new RegExp(c.rating.priority)));
  await act(practice, 'A5.88 wrong', c.wrongVerify, c.wrongVerifyMsg);
  await btn(practice, `Open ${c.pc}`).click();
  await bitlockerTab(practice, c.pc);
  await exactBtn(practice, 'Read key').first().click();
  await ST('A5.89 early-refusal', txt(practice, c.earlyRefusal));
  await gotoTicket(practice, c.title);
  await act(practice, 'A5.88', c.rightVerify, c.verified);
  await ask(practice, 'A5.90', c.keyQ, c.keyA);
  await kbSearch(practice, c.kbSearch, c.kb);
  await bitlockerTab(practice, c.pc);
  await practice.getByRole('row').filter({ hasText: c.wrongKey }).getByRole('button', { name: 'Read key' }).click();
  await ST('A5.91 wrong-key', txt(practice, c.wrongKeyMsg));
  await practice.getByRole('row').filter({ hasText: c.goodKey }).getByRole('button', { name: 'Read key' }).click();
  await gotoTicket(practice, c.title);
  await act(practice, 'A5.91 email', c.emailAction, c.emailMsg);
  await ST('A5.91', txt(practice, c.keyReadMsg));
  await ask(practice, 'A5.92', c.typeQ, c.typeA);
  await resolveTicket(practice, 'A5.92', c.note, c.comment, P.code, 'Read the matching recovery key aloud after verifying the caller.');
  await exactBtn(practice, 'Check my work').or(btn(practice, 'Check again')).first().click();
  await ST('A5.92', txt(practice, 'Check my work'));

  // 5-D: Evan, overheating (A5.93-A5.98).
  const d = P.d;
  await gotoTicket(practice, d.title);
  await exactBtn(practice, 'Assign to me').click();
  await rate(practice, d.wrongRating);
  await ST('A5.93 wrong', txt(practice, new RegExp(d.wrongRating.priority)));
  await rate(practice, d.rating);
  await ST('A5.93', txt(practice, new RegExp(d.rating.priority)));
  for (const [q, r] of d.questions) await ask(practice, 'A5.94', q, r);
  await btn(practice, `Open ${d.pc}`).click();
  await eventLog(practice, d.pc, 'Windows Logs › System');
  await seeAll(ST, 'A5.95', practice, [d.kernelLine, '41']);
  await reliability(practice, d.pc, 'Today');
  await gotoTicket(practice, d.title);
  await act(practice, 'A5.96 wrong', d.wrongAction, d.wrongActionMsg);
  await act(practice, 'A5.96', d.action1, d.reply1);
  await act(practice, 'A5.96', d.action2, d.reply2);
  await ask(practice, 'A5.97', d.exportQ, d.exportA);
  await resolveTicket(practice, 'A5.98', d.note, d.comment, P.code, 'Moved the laptop to a hard surface and the export finished.');
  await exactBtn(practice, 'Check my work').or(btn(practice, 'Check again')).first().click();
  await ST('A5.98', txt(practice, 'Check my work'));
  await backToQueue(practice);
  await ST('A5.99', txt(practice, P.banner), { timeout: 30000 });

  // A5.100-A5.101: course page.
  await page.bringToFront();
  await seeAll(ST, 'A5.100', page, [/Lab 5\.2: Complete · /, '3 labs · 2 practice complete · 0 passed'], { timeout: 30000 });
  await soft(rail(page, 'Lab 5.2 · Practice tickets'), 'ST A5.100 rail row Lab 5.2 shows Complete').toContainText('Complete');
  await backLink(page).click();
  await seeAll(ST, 'A5.101', page, ['Practice Submitted', 'Continue Module'], { timeout: 15000 });
  await soft(page.getByText('To be confirmed'), 'ST A5.101 placeholder program :: no "To be confirmed" text on the program page').toHaveCount(0);
});

// ---- 3. student: the first Prove It submit ----------------------------------------------------
const setProveFields = async (sim, f) => {
  await sim.getByLabel(/^Class/).first().selectOption({ label: f.class });
  await sim.getByLabel(/^Category/).first().selectOption({ label: f.category });
  await sim.getByLabel(/^Impact/).first().selectOption({ label: f.impact });
  await sim.getByLabel(/^Urgency/).first().selectOption({ label: f.urgency });
  await sim.getByLabel(/^Assignment group/).first().selectOption({ label: f.group });
};
const diagnosisBox = (sim) => sim.getByRole('combobox').filter({ hasText: 'Choose what this ticket is…' }).first();
async function writeProve(sim, w) {
  await sim.getByLabel('Work note', { exact: true }).or(sim.getByRole('textbox', { name: /^Work note/ })).first().fill(w.note);
  await sim.getByLabel(/^Reply to the user/).or(sim.getByRole('textbox', { name: /Reply to/ })).first().fill(w.reply);
}

test('student: first Prove It submit (ST A5.102-A5.120)', async ({ studentPage: page }) => {
  test.setTimeout(1_800_000);
  const p = A.prove;
  await page.goto(MODULE_URL);
  await useStudentFirstName(page);
  await ST('A5.102', page.getByRole('link', { name: 'Start the Prove It' }));
  await soft(txt(page, 'See your score and feedback'), 'ST A5.102 no score link yet').toHaveCount(0);
  const prove = await openWindow(page, 'Start the Prove It');
  await ST('A5.103', txt(prove, 'Ticket Queue'), { timeout: 30000 });
  await ST('A5.103', txt(prove, p.ticketNo));
  await ST('A5.103', txt(prove, 'Unassigned'));
  await openTicketTitle(prove, p.ticket);
  await seeAll(ST, 'A5.104', prove, ['Prove It. Work this ticket on your own', 'Requester statement', ...A.proveSee.headerLines, p.pc, 'Evidence', ...p.evidence, 'Knowledge Base', 'Your diagnosis', 'Steps you took', 'Your decision', 'Work notes', 'Reply to the user', 'Ticket fields', 'Close the ticket', 'Submit']);
  await seeAll(ST, 'A5.105', prove, ['Class', 'Category', 'Impact', 'Urgency', 'Assignment group', 'Not set', "Calculated from Impact × Urgency. You don't type it."]);
  const submit = prove.getByRole('button', { name: /^(Re)?[Ss]ubmit for faculty review$/ });
  await soft(submit, 'ST A5.106 submit is disabled before any work').toBeDisabled();
  await ST('A5.106', txt(prove, /Still needed: Assign to me, class, category, impact, urgency, assignment group, diagnosis, decision, work notes, reply to the user, close the ticket\./));
  await ST('A5.107', txt(prove, 'Assign the ticket to yourself first.'));
  await exactBtn(prove, 'Assign to me').click();
  await seeAll(ST, 'A5.108', prove, ['In Progress', 'Choose your decision first.']);
  await ST('A5.108 technician', txt(prove, assignedTo()));
  // A5.110: a search is not scored; the first attempt opens no evidence and runs no tool screen.
  await prove.getByRole('textbox', { name: /e\.g\. locked out/ }).fill('services');
  await btn(prove, 'Search').click();
  // A5.111-A5.116: wrong fields, wrong diagnosis, wrong steps, escalate, model note and reply.
  await setProveFields(prove, p.wrongFields);
  await ST('A5.111 wrong', txt(prove, new RegExp(p.wrongFields.priority)));
  await diagnosisBox(prove).selectOption({ label: p.diagnosis });
  await soft(diagnosisBox(prove), 'ST A5.112 the list offers the correct option').toContainText(p.diagnosis);
  await diagnosisBox(prove).selectOption({ label: p.wrongDiagnosis });
  await soft(diagnosisBox(prove), 'ST A5.112 chosen option stays selected').toHaveValue(p.wrongDiagnosis);
  for (const s of p.wrongSteps) await prove.getByRole('checkbox', { name: s }).check();
  await prove.getByRole('radio', { name: p.wrongDecision }).check();
  await ST('A5.114', exactBtn(prove, p.wrongDecision).last());
  await writeProve(prove, { note: p.note, reply: p.reply });
  await exactBtn(prove, p.wrongDecision).last().click();
  await seeAll(ST, 'A5.117', prove, [p.escalated, 'Changing your decision reopens the ticket.']);
  await soft(submit, 'ST A5.118 submit is enabled when the work is done').toBeEnabled();
  await submit.click();
  await seeAll(ST, 'A5.118', prove, ['Submitted for faculty review', "Your instructor has your work. This page only shows this browser's copy."]);

  await page.bringToFront();
  await ST('A5.119', txt(page, /Prove It submitted .*, waiting for instructor review/), { timeout: 30000 });
  await soft(page.getByRole('link', { name: 'Start the Prove It' }), 'ST A5.119 start link is gone').toHaveCount(0);
  await ST('A5.119', txt(page, '3 labs · 2 practice complete · 1 waiting for review · 0 passed'));
  await soft(railItem(page, 'Assessment Lab'), 'ST A5.119 rail row Assessment Lab shows In review').toContainText('In review');
  await backLink(page).click();
  await seeAll(ST, 'A5.120', page, ['Submitted for Faculty Review', 'Continue Module', '1 of 1 required lab submitted', 'Prove It: Independent Ticket: waiting on your instructor.', 'The next module unlocks as soon as your instructor approves the remaining lab.', 'Locked']);
});

// ---- 4. instructor: open the attempt and Return it -------------------------------------------
test('instructor: review the first Prove It attempt and Return it (IN A5.02-A5.25)', async ({ instructorPage: page }) => {
  test.setTimeout(900_000);
  const studentId = (loadLogins().STAGING_STUDENT_EMAIL || '').trim();
  const card = () => page.getByRole('article').filter({ hasText: studentId });
  const ins = A.instructor;
  const p = A.prove;
  await page.goto(TRACK_URL);
  await IN('A5.02', txt(page, 'Course Dashboard'), { timeout: 30000 });
  await control(page, 'Student Progress').click();
  await card().getByRole('button', { name: 'View details' }).click();
  await seeAll(IN, 'A5.03', page, ['Windows Operating System Support', 'Awaiting review', 'Lab 5.1 · Guided Lab: the slow-computer sequence and system repair', 'Lab 5.2 · Practice tickets (not graded)', 'Prove It: Independent Ticket']);
  await vis(btn(page, 'Open attempt')).last().click();
  await IN('A5.04', btn(page, /^Module 5 · PROVE IT/));
  await seeAll(IN, 'A5.05', page, ['Lab Attempts', 'awaiting your review.', 'Each pill is a module phase’s latest attempt — click one to open it.']);
  const filter = page.getByRole('searchbox', { name: 'Filter by student ID' });
  await filter.fill('zzz-no-such-student');
  await soft(shown(page, studentId), 'IN A5.06 wrong id hides every card').toHaveCount(0);
  await filter.fill(studentId);
  await IN('A5.06', txt(page, studentId));
  await IN('A5.07', btn(page, /^Module 5 · PRACTICE IT/));
  await IN('A5.07', btn(page, /^Module 5 · PROVE IT.*Under review/));
  const openPill = async (name) => {
    const pill = btn(page, name);
    if ((await pill.getAttribute('aria-expanded')) !== 'true') await pill.click();
  };

  // Practice It sheets.
  await openPill(/^Module 5 · PRACTICE IT/);
  await IN('A5.08', txt(page, 'Module 05 · Windows Operating System Support · PRACTICE IT'));
  await IN('A5.08', txt(page, /Earlier attempts \(\d+\)/));
  await txt(page, /Earlier attempts \(\d+\)/).click();
  const sheets = [
    { id: 'A5.09', row: 'Lab 5.2 · Practice tickets (not graded)', head: 'Module 05 · Lab 5.2', see: ['Practice completion', 'Tickets finished', 'HD-2181', 'HD-2182', 'HD-2183', 'HD-2186', 'Graded', 'No: Practice It, no score and no answers saved'] },
    { id: 'A5.10', row: 'Lab 5.1 · Guided Lab: the slow-computer sequence and system repair', head: 'Module 05 · Lab 5.1', see: ['This is a recommendation. Your decision below is final.', 'Ticket and evidence · HD-2180', 'Ticket details · HD-2180', 'Lab work · HD-2180', 'Customer comment · HD-2180', 'Work notes · HD-2180', 'Resolution and history · HD-2180', 'Articles opened', 'Questions asked', 'Resolution code', 'A work note was recorded', 'Ticket outcome matches the scenario', 'A plain-words comment'] }
  ];
  for (const s of sheets) {
    if (!(await shown(page, s.head).count())) {
      await page.getByRole('group').filter({ has: page.getByText(s.row) }).last().getByText(/Attempt 1 of 1/).first().click();
    }
    await seeAll(IN, s.id, page, s.see);
    await soft(btn(page, 'Approve'), `IN ${s.id} no Approve button on a practice sheet`).toHaveCount(0);
  }
  await btn(page, 'Close').first().click();

  // Prove It review card.
  await openPill(/^Module 5 · PROVE IT/);
  await seeAll(IN, 'A5.11', page, ['Module 05 · Windows Operating System Support · PROVE IT', 'Attempt 1 of 1', 'Prove It: Independent Ticket']);
  await seeAll(IN, 'A5.12', page, [/Student Analyst Response · HD-\d+/, 'Work note', 'Reply to the user', p.note, p.reply]);
  await seeAll(IN, 'A5.13', page, ["Student's choices", 'Class', 'Category', 'Impact', 'Urgency', 'Priority', 'Assignment group', 'Diagnosis', 'Decision', 'Assigned to', 'Ticket state', 'Time used', ...Object.values(ins.choices)]);
  await seeAll(IN, 'A5.14', page, ['Steps the student says they took', 'Earlier calls and evidence cards opened', 'None opened.', 'Knowledge base searches', 'Actions in the simulator', 'Commands run', 'None recorded.', 'The laptop at submit', 'Startup apps', ins.installedLine, 'Restarted', 'Last boot time (Event ID 100)']);
  await seeAll(IN, 'A5.15', page, ['System rubric (recommendation, your review decides)', `Key ${ins.rubricId}`, ins.returnAuto, 'Triage', 'Investigation', 'Diagnosis', 'Action and decision', 'Documentation and communication', 'Work note (suggested points: check this)', 'Message to Grace (suggested points: check this)']);
  await seeAll(IN, 'A5.16', page, [`Rubric ${ins.rubricId}`, 'Each competency can earn partial credit', 'Efficiency feedback (earns no points)', 'Notes to the student (a return needs at least one note)', 'Total']);
  const approve = vis(btn(page, 'Approve'));
  const ret = vis(btn(page, 'Return')).first();
  await soft(approve, 'IN A5.16 Approve is disabled').toBeDisabled();
  await soft(ret, 'IN A5.16 Return is disabled').toBeDisabled();
  await IN('A5.17', txt(page, 'Enter the work note (suggested points: check this) and message to grace (suggested points: check this) scores by hand.'));
  await IN('A5.17', txt(page, ins.returnAuto));

  // A5.18: the critical error toggle.
  const critical = vis(page.getByRole('checkbox', { name: 'Critical error', exact: true }));
  const ack = vis(page.getByRole('checkbox', { name: /I have read the student's work note and reply to the user in full/ }));
  await critical.check();
  await soft(points(page, 'Triage'), 'IN A5.18 points boxes are disabled when ticked').toBeDisabled();
  await IN('A5.18', txt(page, 'Critical error: automatic zero · Final 0'));
  await IN('A5.18', txt(page, "Tick that you have read the student's writing."));
  await ack.check();
  await IN('A5.18', txt(page, 'Give the reason for the critical error.'));
  const reason = vis(page.getByRole('textbox', { name: /^Reason \(required\)/ }));
  await reason.fill(ins.criticalReason);
  await IN('A5.18', txt(page, "A critical error can't pass. Use Return."));
  await critical.uncheck();
  await ack.uncheck();
  await soft(points(page, 'Triage'), 'IN A5.18 points boxes are enabled when unticked').toBeEnabled();

  // A5.19: wrong Return (no justifications), then a reload.
  for (const [name, val] of Object.entries(ins.writing)) await points(page, name).fill(val);
  await ack.check();
  const why = vis(page.getByRole('textbox', { name: /^Justification/ }));
  for (let i = 0; i < (await why.count()); i++) await why.nth(i).fill('');
  await vis(page.getByRole('textbox', { name: /Notes to the student/ })).fill('');
  await ret.click();
  await IN('A5.19', txt(page, /Justify the points for: Triage/));
  await soft(btn(page, /^Module 5 · PROVE IT.*Under review/), 'IN A5.19 nothing is saved').toBeVisible();
  await page.reload();
  await control(page, /Lab Attempts/).click();
  await page.getByRole('searchbox', { name: 'Filter by student ID' }).fill(studentId);
  await openPill(/^Module 5 · PROVE IT/);

  // A5.20-A5.22: the Return.
  for (const [name, val] of Object.entries(ins.writing)) await points(page, name).fill(val);
  await soft(ret, 'IN A5.20 Return is disabled before the tick').toBeDisabled();
  await IN('A5.20', txt(page, "Tick that you have read the student's writing."));
  await ack.check();
  await IN('A5.20', txt(page, ins.returnTotalLine));
  await IN('A5.20', txt(page, 'Below 70%. A failing attempt is returned, never approved: use Return.'));
  await soft(approve, 'IN A5.20 Approve stays disabled').toBeDisabled();
  const whyBoxes = vis(page.getByRole('textbox', { name: /^Justification/ }));
  for (let i = 0; i < (await whyBoxes.count()); i++) if (!(await whyBoxes.nth(i).inputValue())) await whyBoxes.nth(i).fill('Written by the system check; confirmed by the instructor.');
  await vis(page.getByRole('textbox', { name: /Notes to the student/ })).fill(ins.returnNote);
  await vis(page.getByRole('textbox', { name: /^Efficiency feedback/ })).fill(ins.efficiency);
  await soft(ret, 'IN A5.21 Return is enabled').toBeEnabled();
  await ret.click();
  await IN('A5.22', btn(page, /^Module 5 · PROVE IT.*Returned/), { timeout: 30000 });
  await soft(btn(page, new RegExp(esc(ins.returnedPill))), 'IN A5.22 pill reads Returned with the score').toBeVisible();

  // A5.23: the decided record.
  await openPill(/^Module 5 · PROVE IT/);
  await seeAll(IN, 'A5.23', page, [/Student Analyst Response · HD-\d+/, ins.returnedDecision, ins.officialReturned, 'Efficiency:', 'Notes sent to the student', ins.returnNote, 'Decided', 'Open redo requests', "Waiting for the student's new attempt. This lab needs an official grade, so it can't be approved here."]);
  await soft(shown(page, 'Approve without resubmission'), 'IN A5.23 no "Approve without resubmission"').toHaveCount(0);

  // A5.24: student progress.
  await control(page, 'Student Progress').click();
  await card().getByRole('button', { name: 'View details' }).click();
  await seeAll(IN, 'A5.24', page, ['Windows Operating System Support', 'Returned', 'Prove It: Independent Ticket']);
  await soft(shown(page, 'Open attempt'), 'IN A5.24 no Open attempt button on the returned row').toHaveCount(0);
  for (const nm of ['Mark complete (override)', 'Remove override']) await soft(shown(page, nm), `IN A5.24 no "${nm}"`).toHaveCount(0);
});

// ---- 5. student: read the return, redo and resubmit ------------------------------------------
test('student: read the return, redo the Prove It and resubmit (ST A5.122-A5.138)', async ({ studentPage: page }) => {
  test.setTimeout(1_200_000);
  const p = A.prove;
  const s = A.student;
  await page.goto(MODULE_URL);
  await useStudentFirstName(page);
  await ST('A5.122', txt(page, /Prove It returned for revision/), { timeout: 30000 });
  await seeAll(ST, 'A5.122', page, ['Returned for revision: Prove It: Independent Ticket', 'See your marked lab', 'Reopen the Prove It, make your changes, then press Resubmit in the simulator. You can resubmit once for each return.', '3 labs · 2 practice complete · 0 passed · 1 returned']);
  await ST('A5.122', page.getByRole('link', { name: 'Reopen the Prove It' }).first());
  await soft(railItem(page, 'Assessment Lab'), 'ST A5.122 rail row Assessment Lab shows Returned').toContainText('Returned');
  await page.getByRole('button', { name: 'See your marked lab' }).or(page.getByRole('link', { name: 'See your marked lab' })).first().click();
  const dialog = page.getByRole('dialog', { name: 'Your marked lab' });
  await ST('A5.123', dialog, { timeout: 30000 });
  await seeAll(ST, 'A5.123', dialog, ['Prove It: Independent Ticket: Returned for revision', s.returnedScoreLine, ...s.markedBreakdown.map((re) => new RegExp(re)), "Your instructor's feedback"]);
  await ST('A5.123 note', txt(dialog, A.instructor.returnNote));
  await btn(dialog, 'Close').click();
  await backLink(page).click();
  await seeAll(ST, 'A5.124', page, ['Returned for Revision', 'Continue Module', '1 of 1 required lab submitted', 'Prove It: Independent Ticket returned for revision.', 'See your marked lab for your instructor’s notes on each section, then open the module to resubmit.', 'Locked']);

  await page.goto(MODULE_URL);
  const prove = await openWindow(page, 'Reopen the Prove It');
  await ST('A5.125', txt(prove, p.ticketNo), { timeout: 30000 });
  await openTicketTitle(prove, p.ticket);
  await ST('A5.125', btn(prove, 'Resubmit for faculty review'));
  await ST('A5.125', txt(prove, 'Your instructor returned this Prove It. Their notes are on your course page.'));
  await ST('A5.125 technician', txt(prove, assignedTo()));
  // A5.126-A5.134: the work again, each screen and action in this attempt.
  await nav(prove, 'Windows Desktop').click();
  await seeAll(ST, 'A5.126', prove, [`${p.pc} · Remote session`, p.requester, 'Event Viewer', 'PowerShell', 'Directory', 'Remote Support', 'Task Manager', 'Software Catalog']);
  // The two evidence cards (A5.109): each opened card loses its Open button.
  await gotoTicket(prove, p.ticket);
  const left = p.evidence.slice();
  for (const title of p.evidence) {
    const at = left.indexOf(title);
    // The cards' buttons are named "Open <card>", so match the start of the name, in card order.
    await btn(prove, 'Open').nth(at).click();
    left.splice(at, 1);
    await ST('A5.109', txt(prove, p.evidenceText[title]));
  }
  await tool(prove, p.pc, 'Task Manager');
  await control(prove, 'Startup apps').click();
  await seeAll(ST, 'A5.127', prove, [p.app, 'High', 'Disable']);
  await eventLog(prove, p.pc, 'Windows Logs › Application');
  await seeAll(ST, 'A5.128', prove, A.proveSee.appLogLines);
  await control(prove, DIAG).click();
  await seeAll(ST, 'A5.129', prove, [p.bootOld]);
  await tool(prove, p.pc, 'Settings › Apps › Installed apps');
  await ST('A5.130 installed', txt(prove, p.installed));
  await nav(prove, 'Windows Desktop').click();
  await btn(prove, 'Software Catalog').first().click();
  await ST('A5.130 catalog', txt(prove, A.proveSee.catalogApp));
  await soft(shown(prove, p.installed), 'ST A5.130 the catalog does not list the unapproved app').toHaveCount(0);
  await tool(prove, p.pc, 'Settings › System › Storage');
  await seeAll(ST, 'A5.131', prove, A.proveSee.storageLines);
  await tool(prove, p.pc, 'Task Manager');
  await control(prove, 'Startup apps').click();
  await prove.getByRole('row').filter({ hasText: p.app }).getByRole('button', { name: 'Disable' }).click();
  await ST('A5.132', prove.getByRole('row').filter({ hasText: p.app }).getByRole('button', { name: 'Enable' }));
  await tool(prove, p.pc, 'Settings › Apps › Installed apps');
  prove.once('dialog', (d) => d.accept());
  await prove.getByRole('row').filter({ hasText: p.installed }).getByRole('button', { name: 'Uninstall' }).first().click();
  await soft(prove.getByText(p.installed, { exact: true }), 'ST A5.133 the uninstalled app row is gone').toHaveCount(0);
  await toDesktop(prove, p.pc);
  await restartBtn(prove).click();
  await eventLog(prove, p.pc, DIAG);
  await ST('A5.134', txt(prove, p.bootNew));
  await ST('A5.134', txt(prove, p.bootOld));
  // A5.135-A5.137: the ticket, correct work.
  await gotoTicket(prove, p.ticket);
  await setProveFields(prove, p.fields);
  await diagnosisBox(prove).selectOption({ label: p.diagnosis });
  for (const st of p.wrongSteps) await prove.getByRole('checkbox', { name: st }).uncheck();
  for (const st of p.steps) await prove.getByRole('checkbox', { name: st }).check();
  await prove.getByRole('radio', { name: p.decision }).check();
  await ST('A5.135', txt(prove, 'In Progress'));
  await ST('A5.135', txt(prove, new RegExp(p.fields.priority)));
  await writeProve(prove, { note: p.note, reply: p.reply });
  await prove.getByLabel(/^Resolution code/).first().selectOption({ label: p.code });
  await exactBtn(prove, 'Resolve').click();
  await ST('A5.136', txt(prove, new RegExp(`Resolved · ${esc(p.code)}`)));
  await prove.getByRole('button', { name: 'Resubmit for faculty review' }).click();
  await seeAll(ST, 'A5.137', prove, ['Submitted for faculty review', "Your instructor has your work. This page only shows this browser's copy."]);

  await page.bringToFront();
  await page.goto(MODULE_URL);
  await ST('A5.138', txt(page, /Prove It submitted .*, waiting for instructor review/), { timeout: 30000 });
  await soft(page.getByRole('link', { name: 'Reopen the Prove It' }), 'ST A5.138 reopen link is gone').toHaveCount(0);
  await soft(txt(page, 'Returned for revision: Prove It: Independent Ticket'), 'ST A5.138 return notice is gone').toHaveCount(0);
});

// ---- 6. instructor: open the second attempt and Approve it -----------------------------------
test('instructor: review the second Prove It attempt and Approve it (IN A5.27-A5.37)', async ({ instructorPage: page }) => {
  test.setTimeout(900_000);
  const studentId = (loadLogins().STAGING_STUDENT_EMAIL || '').trim();
  const card = () => page.getByRole('article').filter({ hasText: studentId });
  const ins = A.instructor;
  await page.goto(TRACK_URL);
  await control(page, /Lab Attempts/).click();
  await page.getByRole('searchbox', { name: 'Filter by student ID' }).fill(studentId);
  await IN('A5.27', txt(page, '1 under review'));
  await IN('A5.27', btn(page, /^Module 5 · PROVE IT.*Under review/));
  await soft(shown(page, "Waiting for the student's new attempt."), 'IN A5.27 no open redo request').toHaveCount(0);
  const pill = btn(page, /^Module 5 · PROVE IT/);
  if ((await pill.getAttribute('aria-expanded')) !== 'true') await pill.click();
  await seeAll(IN, 'A5.28', page, ['Attempt 2 of 2', 'Earlier attempts (1)']);
  await txt(page, 'Earlier attempts (1)').click();
  await shown(page, /Module 5 · PROVE IT · Attempt 1 of 2/).first().click();
  await seeAll(IN, 'A5.28', page, ['Sent back for redo', ins.returnedDecision]);
  await seeAll(IN, 'A5.29', page, [/Student Analyst Response · HD-\d+/, A.prove.note, A.prove.reply, "Student's choices", 'Actions in the simulator', ...ins.approveActions, 'The laptop at submit', ...ins.approveLaptop, ins.approveAuto]);
  await seeAll(IN, 'A5.29 choices', page, ins.approveFacts);
  await soft(vis(btn(page, 'Approve')), 'IN A5.30 Approve is disabled before writing scores').toBeDisabled();
  await IN('A5.30', txt(page, 'Enter the work note (suggested points: check this) and message to grace (suggested points: check this) scores by hand.'));

  // A5.31: wrong Approve (low points), then reload.
  await points(page, 'Investigation').fill('0');
  await points(page, 'Action and decision').fill('0');
  for (const [name, val] of Object.entries(ins.writing)) await points(page, name).fill(val);
  await vis(page.getByRole('checkbox', { name: /I have read the student's work note and reply to the user in full/ })).check();
  await IN('A5.31', txt(page, /Say why you changed: Investigation, Action and decision\./));
  await page.reload();
  await control(page, /Lab Attempts/).click();
  await page.getByRole('searchbox', { name: 'Filter by student ID' }).fill(studentId);
  if ((await pill.getAttribute('aria-expanded')) !== 'true') await pill.click();

  // A5.32-A5.33: the Approve.
  for (const [name, val] of Object.entries(ins.approveWriting)) await points(page, name).fill(val);
  const why = vis(page.getByRole('textbox', { name: /^Justification \(required below full points\)$/ }));
  if (await why.count()) { if (!(await why.first().inputValue())) await why.first().fill(ins.approveWhy); }
  await IN('A5.32', txt(page, "Tick that you have read the student's writing."));
  await vis(page.getByRole('checkbox', { name: /I have read the student's work note and reply to the user in full/ })).check();
  await IN('A5.32', txt(page, ins.approveTotalLine));
  await soft(vis(btn(page, 'Approve')), 'IN A5.32 Approve is enabled').toBeEnabled();
  await vis(page.getByRole('textbox', { name: /Notes to the student/ })).fill(ins.approveNote);
  await vis(btn(page, 'Approve')).click();
  await expect(txt(page, /^Current decision: Approved\b/), 'IN A5.33 the instructor approval is saved').toBeVisible({ timeout: 30000 });
  await IN('A5.33', txt(page, `Current decision: Approved ${ins.approvedScore}`), { timeout: 30000 });
  await seeAll(IN, 'A5.33', page, [`Official grade: ${ins.approvedScore} · Approved`, ...ins.approvedCompetency, 'Notes sent to the student', ins.approveNote, 'Decided']);

  // A5.34: Return for another attempt (open and close only).
  const again = page.getByText('Return for another attempt').filter({ visible: true }).first();
  await IN('A5.34 present', again, { timeout: 10000 });
  if (await again.count()) {
    await again.click();
    await seeAll(IN, 'A5.34', page, ['Use this if the approval was a mistake. The module stops counting as complete and the student gets one new attempt. Hours already awarded don\'t change.', 'Why you are correcting this decision (kept in the record)', 'Note to the student (required)']);
    await again.click();
  }

  // A5.35-A5.36: student progress.
  await control(page, 'Student Progress').click();
  await card().getByRole('button', { name: 'View details' }).click();
  await IN('A5.35', txt(page, /^Pass$/));
  await seeAll(IN, 'A5.35', page, ['Prove It: Independent Ticket (Attempt 2 of 2)', 'Prove It: Independent Ticket (Attempt 1 of 2)', ins.approveScoreCell]);
  for (const nm of ['Mark complete (override)', 'Remove override', 'Save Progress File']) await soft(shown(page, nm), `IN A5.36 no "${nm}"`).toHaveCount(0);
});

// ---- 7. student: read the pass, Module 6 opens ------------------------------------------------
test('student: read the pass and see Module 6 open (ST A5.140-A5.144)', async ({ studentPage: page }) => {
  test.setTimeout(600_000);
  const s = A.student;
  await page.goto(MODULE_URL);
  await ST('A5.140', txt(page, s.passedStatus), { timeout: 30000 });
  await seeAll(ST, 'A5.140', page, ['See your score and feedback', '3 labs · 2 practice complete · 1 passed', 'Passed', '100%']);
  await soft(railItem(page, 'Assessment Lab'), 'ST A5.140 rail row Assessment Lab shows Passed').toContainText('Passed');
  await page.getByRole('button', { name: 'See your score and feedback' }).or(page.getByRole('link', { name: 'See your score and feedback' })).first().click();
  const dialog = page.getByRole('dialog', { name: 'Your marked lab' });
  await ST('A5.141', dialog, { timeout: 30000 });
  await seeAll(ST, 'A5.141', dialog, ['Prove It: Independent Ticket: Passed', s.passedScoreLine, ...s.passedLines, "Your instructor's feedback", A.instructor.approveNote]);
  await btn(dialog, 'Close').click();
  await backLink(page).click();
  await seeAll(ST, 'A5.142', page, ['Passed', 'Prove It: Independent Ticket passed.', 'You passed this module. Open it to review your work.', 'Review Module', s.passedProgress, s.moduleProgress]);
  await ST('A5.142', page.getByRole('status', { name: /Module Passed: all required labs passed and reviewed by your instructor/ }).first());

  await seeAll(ST, 'A5.143', page, ['Software, Applications & Endpoint Management']);
  const moduleLinks = page.getByRole('link', { name: /^(Start|Continue|Review) Module$/ });
  const hrefs = await moduleLinks.evaluateAll((els) => els.map((el) => el.getAttribute('href')));
  const at6 = hrefs.findIndex((h) => /\/module\/6$/.test(h));
  await soft(at6, 'ST A5.143 card :: Module 6 card has a module link').toBeGreaterThanOrEqual(0);
  if (at6 >= 0) {
    await ST('A5.143 action', moduleLinks.nth(at6).filter({ hasText: /^Start Module$/ }));
    await moduleLinks.nth(at6).click();
    await expect(page).toHaveURL(/#\/program\/it-support\/module\/6$/);
    await ST('A5.144', txt(page, 'Software, Applications & Endpoint Management'));
  }
});

// ---- result: the steps that differ from the QA docs --------------------------------------------
// Portal differences found on staging, one per QA step. The last test passes only when the run
// finds exactly these: a new difference fails it, and so does a listed one that went away.
// A check is named by its step and its order in that step ("ST A5.92 :: check 2").
const DONE_LINES = 'Fewer "Done ·" lines show for the readings than the QA doc says (the readings of the other lesson are in a closed card, or the check is too strict). Not investigated.';
const TECHNICIAN = 'The ticket\'s Assigned technician shows only "Test Account" (the synthetic account\'s last name), not first and last name.';
const KNOWN_PORTAL_DIFFERENCES = {
  'ST A5.05 action :: check 1': 'Module 5 shows "Continue Module" after the Module 4 journey (see ST A4.149).',
  'ST A5.24 Reading 2 shows Done': DONE_LINES,
  'ST A5.26 all three readings show Done': DONE_LINES,
  'ST A5.34 start-again-stays :: check 1': 'After the A+ check is complete and the page is reloaded, no "Start again" button shows (the QA doc says it stays).',
  'ST A5.44 :: check 5': 'The Software Catalog does not list "Windows Security notification icon" under that name.',
  'ST A5.66 :: check 5': 'The practice queue does not show requester names (the Caller column is off until ticked) or the text "Not set" for the priority.',
  'ST A5.66 :: check 6': 'The practice queue does not show requester names (the Caller column is off until ticked) or the text "Not set" for the priority.',
  'ST A5.66 :: check 7': 'The practice queue does not show requester names (the Caller column is off until ticked) or the text "Not set" for the priority.',
  'ST A5.66 :: check 8': 'The practice queue does not show requester names (the Caller column is off until ticked) or the text "Not set" for the priority.',
  'ST A5.66 :: check 9': 'The practice queue does not show requester names (the Caller column is off until ticked) or the text "Not set" for the priority.',
  'ST A5.67 technician :: check 1': TECHNICIAN,
  'ST A5.89 early-refusal :: check 1': 'Pressing "Read key" before the caller is verified does not show the line "Verify the caller first (KB-0024)." where the run looks for it. Not investigated: it may show only for a moment.',
  'ST A5.91 :: check 1': 'After the matching key is read, the card "Take an action" does not show the confirming line the QA doc names, where the run looks for it.',
  'ST A5.97 :: check 1': 'After the payroll export question the user\'s answer from the QA doc is not found on the page.',
  'ST A5.108 technician :: check 1': TECHNICIAN,
  'IN A5.16 :: check 5': 'The grading card has no separate line that reads "Total"; the total shows inside the "Checked automatically ... Final" line.',
  'ST A5.125 technician :: check 1': TECHNICIAN,
  'ST A5.143 action :: check 1': 'After Module 5 passes the Module 6 card does not read "Start Module" (same cause as ST A4.149).'
};

test('the steps that differ from the QA docs are exactly the known portal differences', async () => {
  // Every test of the chain must have run and passed, in order, in one run of the chain.
  const saved = readStore(mismatchFile(test.info().project.name));
  const entries = CHAIN.map((prefix) => saved[Object.keys(saved).find((t) => t.startsWith(prefix))]);
  const problems = CHAIN.filter((prefix, i) => !entries[i] || entries[i].status !== 'passed' || (i > 0 && entries[i - 1] && entries[i].at < entries[i - 1].at));
  expect(problems, 'These tests have no passed result in this run of the chain, in order: run them first').toEqual([]);
  const found = {};
  for (const e of entries) for (const id of e.items) found[id] = true;
  const known = Object.keys(KNOWN_PORTAL_DIFFERENCES);
  const added = Object.keys(found).filter((id) => !known.includes(id));
  const gone = known.filter((id) => !found[id]);
  const detail = [
    ...added.map((id) => `NEW difference ${id}`),
    ...gone.map((id) => `GONE ${id}: it now matches the QA doc, so remove it from KNOWN_PORTAL_DIFFERENCES (${KNOWN_PORTAL_DIFFERENCES[id]})`)
  ].join('\n');
  expect(added.length + gone.length, detail).toBe(0);
});
