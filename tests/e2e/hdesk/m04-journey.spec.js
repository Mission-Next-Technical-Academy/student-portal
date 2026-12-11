// Help Desk Module 4 journey (added 2026-12-03). Source: QA docs "Help Desk Student" and
// "Help Desk Instructor", section A4 (key its-02). On hosted staging, hdesk-m04 runs after admin
// overrides for Modules 1 to 3, and hdesk-chain-m04 runs after their real approvals.
//
// This file holds no answers. Every choice, typed text and expected score is read at run time
// from .e2e-private/answers/hdesk-m04.json (git-ignored: the repo is public).
//
// Order (the instructor steps are the hand-offs between student blocks):
//   1. student    A4.01-A4.91   module page, Learn It, Labs 4.1 to 4.3
//   1b. student   A4.92-A4.135  Lab 4.4 practice tickets, first Prove It submit
//   2. instructor A4.01-A4.19   open the attempt and Return it
//   3. student    A4.137-A4.144 read the return, redo and resubmit
//   4. instructor A4.21-A4.29   open the second attempt and Approve it
//   5. student    A4.146-A4.151 read the pass, Module 5 opens, downloads
// Skipped on purpose: sign-in and sign-out steps (the fixtures handle them).
// Failed soft checks are named "ST A4.xx" (student doc) or "IN A4.xx" (instructor doc). The last
// test compares them with KNOWN_PORTAL_DIFFERENCES.
// The standalone journey takes about 15 minutes. If one command is too long, run hdesk-m04
// in pieces, in order:
//   1. --grep "Learn It and Labs|erase all|unlocks the modules"   (with the setup tests)
//   2. --no-deps --grep "Lab 4.4 practice tickets"
//   3. --no-deps --grep "instructor: review the first|student: read the return"
//   4. --no-deps --grep "instructor: review the second|student: read the pass|steps that differ"
const fs = require('fs');
const path = require('path');
const { test, expect } = require('../helpers/fixtures');
const { loadLogins } = require('../helpers/staging');
const { loadAnswers } = require('../helpers/private');

test.describe.configure({ mode: 'serial' });
test.use({ actionTimeout: 20000, navigationTimeout: 30000 });

const A = loadAnswers('hdesk-m04');

// ---- soft checks (same design as the Module 1 to 3 journeys) ----------------------------------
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

// The whole chain takes about 15 minutes, so it may run in several shorter commands (--no-deps
// --grep). Each test therefore saves its own soft mismatches to a git-ignored file, and the last
// test reads them all. The first test starts the file fresh. Each entry has the time and result of
// its test, so the last test can refuse results that are missing, failed or from an older run.
const REPORT_DIR = path.join(__dirname, '..', '..', '..', 'playwright-report');
const mismatchFile = (project) => path.join(REPORT_DIR, `${project}-mismatches.json`);
const readStore = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return {}; } };
const CHAIN = ['student: Learn It', 'student: Lab 4.4', 'instructor: review the first', 'student: read the return', 'instructor: review the second', 'student: read the pass'];
const OPEN_MODULE_4_ACTION = 'ST A4.02 action :: check 1';
const OPEN_MODULE_5_ACTION = 'ST A4.149 action :: check 1';
const chained = () => test.info().project.name === 'hdesk-chain-m04';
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
// The rail rows are links. The four Practice It rows are all named "Guided Lab" (in lab order).
const RAIL = { 'Foundation lessons': ['Foundation lessons', 0], 'Build the client VM': ['Guided Lab', 0], 'Snapshot and recovery': ['Guided Lab', 1], 'Printers and peripherals': ['Guided Lab', 2], 'Practice tickets': ['Guided Lab', 3], 'Assessment Lab': ['Assessment Lab', 0], 'A+ check': ['A+ check', 0] };
// The Prove It row can stop being a link once it has a status, so read its list item instead.
const railItem = (p, row) => p.getByRole('listitem').filter({ hasText: RAIL[row][0] }).last();
// Once a row has a status its link name reads "<row> <status>", so match the start of the name.
const rail = (p, row) => p.getByRole('link', { name: new RegExp(`^${esc(RAIL[row][0])}`) }).nth(RAIL[row][1]);
// A failed check is named by its step and its order in the step, never by the expected text
// (the text may be an answer, and this file is public).
const seen = {};
const nth = (who, id) => { const k = `${who} ${id}`; seen[k] = (seen[k] || 0) + 1; return `${k} :: check ${seen[k]}`; };
const ST = (id, loc, opts) => soft(loc, nth('ST', id)).toBeVisible(opts);
const IN = (id, loc, opts) => soft(loc, nth('IN', id)).toBeVisible(opts);
const MODULE_URL = './#/program/it-support/module/4';
const PROGRAM_URL = './#/program/it-support';
const TRACK_URL = './#/admin/track/HDESK';
const backLink = (p) => btn(p, 'Back to Modules').or(p.getByRole('link', { name: 'Back to Modules' })).first();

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
// The graded ticket's number, printer, PC and dock come from the answers file: the repo tests forbid them in committed files.
const GRADED = { ticket: A.prove.ticketNo, printer: A.prove.printer, pc: A.prove.pc, dock: A.prove.dockLine };
// The name is kept in a git-ignored file, so a run split into several commands still finds it.
const NAME_FILE = path.join(REPORT_DIR, 'm04-student-name.txt');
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
  // The requester name only shows when the Caller column is on.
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
// The pools page; the coach may already have opened it.
async function openVdi(sim) {
  const restart = sim.getByRole('button', { name: 'Restart pool (Tier 2)' }).first();
  if (!(await restart.waitFor({ state: 'visible', timeout: 3000 }).then(() => true, () => false))) await btn(sim, 'Virtual Desktops').click();
}
// From a tool page the "← <ticket>" button goes back; the coach may already have done it.
async function backToTicket(sim) {
  const back = sim.getByRole('button', { name: /^← (HD|INC)/ }).first();
  if (await back.waitFor({ state: 'visible', timeout: 3000 }).then(() => true, () => false)) await back.click();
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
// The simulator's own message box ("toast") shows for a moment: look for it at once.
const toast = (sim, text) => txt(sim, text);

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
  // The code list stays disabled while the ticket is missing something, so only fill it when it is enabled.
  if (await codeBox.waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false) && await codeBox.isEnabled()) await codeBox.selectOption({ label: code });
  const rn = sim.getByLabel(/^Resolution notes/).first();
  if (await rn.isVisible()) await rn.fill(resolutionNotes);
  await btn(sim, 'Apply state').click();
}
// Resolves a practice ticket: a note, a comment, a state change with a resolution code.
async function resolveTicket(sim, id, notes, comment, code, resolutionNotes, wrong) {
  const assign = exactBtn(sim, 'Assign to me');
  if (await assign.count()) await assign.first().click();
  if (wrong) {
    await noteBox(sim).fill(wrong.note);
    await btn(sim, 'Add work note').click();
    await commentBox(sim).fill(wrong.comment);
    await btn(sim, 'Add customer comment').click();
    await applyResolved(sim, code, resolutionNotes);
    await ST(`${id} resolve-refused`, txt(sim, /Before you resolve this ticket, /));
  }
  await noteBox(sim).fill(notes);
  await btn(sim, 'Add work note').click();
  await commentBox(sim).fill(comment);
  await btn(sim, 'Add customer comment').click();
  await applyResolved(sim, code, resolutionNotes);
  await ST(`${id} resolved`, txt(sim, 'Resolved'));
}
const press = async (sim, id, name, expectText) => {
  await exactBtn(sim, name).or(btn(sim, name)).first().click();
  if (expectText) for (const t of list(expectText)) await ST(id, txt(sim, t));
};

// Windows Desktop, then the endpoint card of one computer.
async function gotoMachine(sim, pc) {
  await nav(sim, 'Windows Desktop').click();
  await btn(sim, new RegExp(esc(pc))).first().click();
}
async function toSettings(sim, pc) {
  await gotoMachine(sim, pc);
  await btn(sim, /Settings › Printers & scanners/).first().click();
}
async function printerRow(sim, printer) {
  // The page lists each printer twice: once by name only, once with its buttons.
  return sim.getByRole('listitem').filter({ hasText: printer }).filter({ has: sim.getByRole('button', { name: 'Open print queue' }) }).first();
}
async function openQueue(sim, pc, printer) {
  await toSettings(sim, pc);
  await (await printerRow(sim, printer)).getByRole('button', { name: 'Open print queue' }).click();
}
async function openProps(sim, pc, printer) {
  await toSettings(sim, pc);
  await (await printerRow(sim, printer)).getByRole('button', { name: 'Printer properties' }).click();
}
const queueToggle = (sim, name) => sim.getByRole('menuitemcheckbox', { name: new RegExp(name) });
const jobRow = (sim, name) => sim.getByRole('row').filter({ hasText: name });

// Opens a lab or the Prove It window. Waits for the popup the link opens.
async function openWindow(page, linkName) {
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: linkName }).first().click()
  ]);
  return popup;
}

// ---- 1. student: module page to the first Prove It submit -------------------------------------
test('student: Learn It and Labs 4.1 to 4.3 (ST A4.01-A4.91)', async ({ studentPage: page }) => {
  test.setTimeout(3_600_000);

  // A4.01-A4.04: program page.
  await page.goto(PROGRAM_URL);
  await useStudentFirstName(page);
  await seeAll(ST, 'A4.01', page, ['Week 2 — Communication, Virtualization & Hardware', 'Customer Service, Documentation & Escalation', 'Review Module']);
  await seeAll(ST, 'A4.02', page, ['Building Your Lab Environment & Supporting Hardware, Devices & Peripherals', 'Learn what virtual machines and the cloud are and build two VMs in the simulator, then support docks, monitors, cameras, batteries and printers the way a Tier 1 technician does.', '11 Hours hands-on', '4 Curriculum Blocks', '5 Performance Labs']);
  await ST('A4.02 dot', page.getByLabel(/^Module not passed yet: complete the module and submit every required lab for review by your instructor/).first());
  const moduleLinks = page.getByRole('link', { name: /^(Start|Continue|Review) Module$/ });
  const hrefs = await moduleLinks.evaluateAll((els) => els.map((el) => el.getAttribute('href')));
  const at = hrefs.findIndex((h) => /\/module\/4$/.test(h));
  expect(at, 'ST A4.02 Module 4 has an unlocked module link').toBeGreaterThanOrEqual(0);
  const moduleLink = moduleLinks.nth(at);
  // The Module 3 journey expands the Module 4 card and later visits the module.
  // The override setup leaves Module 4 unstarted.
  await expect(moduleLink, 'ST A4.02 Module 4 action for this project').toHaveText(chained() ? 'Continue Module' : 'Start Module');
  await soft(moduleLink, OPEN_MODULE_4_ACTION).toHaveText('Start Module');

  const toggle = page.getByRole('button', { name: /View curriculum blocks and labs for Building Your Lab Environment/ });
  await toggle.click();
  await seeAll(ST, 'A4.03', page, ['Skills Developed', 'Virtualization', 'Cloud Models', 'VM Snapshots', 'Device Manager', 'Driver Troubleshooting', 'Print Spooler', 'Technical Parent Mapping', 'Hands-On Labs']);
  await toggle.click();
  await moduleLink.click();
  await expect(page).toHaveURL(/#\/program\/it-support\/module\/4$/);

  // A4.05-A4.07: top bar, hero, rail.
  await seeAll(ST, 'A4.05', page, ['Back to Modules', 'Message Instructor']);
  await ST('A4.05', page.getByLabel(/^Signed in as /).first());
  await seeAll(ST, 'A4.06', page, ['Module 04 · 11 Hours · Week 2', 'Building Your Lab Environment & Supporting Hardware, Devices & Peripherals', 'By Friday you can explain what virtualization and the cloud are', 'A+ Core 1 (220-1201): 1.1, 1.2, 3.1, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 4.1, 4.2, 5.4, 5.6', 'Lessons', 'Guided labs', '5 labs · 0 practice complete · 0 passed']);
  if (!(await txt(page, 'Module progress').isVisible())) await btn(page, 'Toggle navigation').click();
  await seeAll(ST, 'A4.07', page, ['Module progress', 'Review', 'Foundation lessons', 'Build the client VM', 'Snapshot and recovery', 'Printers and peripherals', 'Practice tickets', 'Assessment Lab', 'A+ check', 'Sources & Further Reading']);
  for (const group of ['Practice It', 'Prove It']) {
    const open = btn(page, `Expand ${group}`);
    if (await open.count()) await open.click();
  }
  // A4.08-A4.09: locked and open rail rows.
  await rail(page, 'Snapshot and recovery').click({ force: true });
  await ST('A4.08', txt(page, 'Complete Build the client VM first.'));
  for (const name of ['Assessment Lab', 'A+ check']) await rail(page, name).click();

  // A4.10-A4.12: the lab sections before any lab is done.
  await seeAll(ST, 'A4.10', page, ['Prove It · Assessment Lab · instructor reviewed', 'Work a new ticket on your own in the IT Service Desk simulator: no coach, no hints and no feedback before you submit.', 'Plan on about 20 minutes. Your instructor reviews your work.', 'Work Lab 4.3, the guided printer lab, first: it prepares you for this.', 'Press Submit in the simulator when you finish the ticket.']);
  await seeAll(ST, 'A4.11', page, ['Finish Lab 4.1 in the simulator to complete this lab.', 'Finish Lab 4.2 in the simulator to complete this lab.', 'Complete the guided walkthrough in the simulator to finish this lab.', 'Finish all four tickets in the simulator to complete this lab.']);
  for (const name of ['Start Lab 4.1 in the simulator', 'Start Lab 4.2 in the simulator', 'Start Lab 4.3 walkthrough', 'Open the practice tickets']) await ST('A4.11', page.getByRole('link', { name }).first());
  await seeAll(ST, 'A4.12', page, ['Four lessons', 'Check your understanding', 'Lab 4.1 · Guided Lab: build a Windows client VM (checked, not graded)', 'Lab 4.2 · Guided Lab: snapshot, server and a virtual desktop (checked, not graded)', 'Lab 4.3 · Guided Lab: printers and peripherals', 'Lab 4.4 · Practice tickets (not graded)', 'Prove It: Independent Ticket', 'Sources & Further Reading']);
  await seeAll(ST, 'A4.13', page, ['Four lessons hold the four readings: Reading 1 and the cloud models card sort in Lesson 4.1', 'Open each lesson, then take the A+ check below.', 'Lesson 4.1 · Virtualization Fundamentals & Building Your First VM', 'Lesson 4.2 · VM Snapshots, Recovery & Building a Server Environment', 'Lesson 4.3 · Windows Device & Storage Management', 'Lesson 4.4 · Printer & Peripheral Triage']);

  const lesson = async (title) => { await txt(page, title).click(); };
  const done = btn(page, 'Mark as done');
  const startAgain = () => btn(page, 'Start again');

  // A4.14-A4.20: Lesson 4.1, reading 1 and the card sort.
  await lesson('Lesson 4.1 · Virtualization Fundamentals & Building Your First VM');
  await seeAll(ST, 'A4.14', page, ["What You'll Learn", 'Reading 1 · Virtualization and the cloud: what, why and what it takes', 'Why companies use VMs', 'What a VM needs']);
  await seeAll(ST, 'A4.15', page, ['One real computer, many virtual ones', 'Type 1 (bare-metal)', 'Type 2 (hosted)', 'The vendor manages more →', 'Every guest’s share comes out of the host. In the cloud, the host is someone else’s data centre.']);
  await ST('A4.16', txt(page, 'Put each service in the box that matches how much you manage: pick a box under each card.'));
  for (const [i, c] of A.sort.entries()) {
    const group = page.getByRole('group', { name: c.q });
    const item = page.getByRole('listitem').filter({ has: group });
    await group.getByRole('button', { name: c.wrong, exact: true }).click();
    await soft(item, `ST A4.${16 + i} sort wrong pick`).toContainText('Not this box. Try another.');
    await soft(item, `ST A4.${16 + i} sort wrong pick reason`).toContainText(c.wrongWhy);
    await soft(group.getByRole('button', { name: c.wrong, exact: true }), `ST A4.${16 + i} wrong box is disabled`).toBeDisabled();
    await group.getByRole('button', { name: c.correct, exact: true }).click();
    await soft(item, `ST A4.${16 + i} sort correct pick`).toContainText(`Right box: ${c.correct}.`);
  }
  await ST('A4.18', txt(page, A.sortDone));
  await page.reload();
  await lesson('Lesson 4.1 · Virtualization Fundamentals & Building Your First VM');
  await ST('A4.19', txt(page, A.sortDone));
  const first = A.sort[0];
  await page.getByRole('group', { name: first.q }).getByRole('button', { name: first.wrong, exact: true }).click();
  await startAgain().first().click();
  await soft(page.getByRole('group', { name: first.q }).getByRole('button', { name: first.wrong, exact: true }), 'ST A4.19 Start again clears the cards').toBeEnabled();
  await ST('A4.20', txt(page, 'Build NS-TEST-W11, a Windows client VM, step by step in the simulator (Lab 4.1).'));
  await done.first().click();
  await ST('A4.20', txt(page, /Done · /));

  // A4.21-A4.27: Lesson 4.2.
  await lesson('Lesson 4.2 · VM Snapshots, Recovery & Building a Server Environment');
  await seeAll(ST, 'A4.21', page, ['Before you build: network modes, snapshots and servers', 'Network modes: who can a VM talk to?', 'A line means traffic can flow. Pick the mode for what the VM needs to reach.']);
  await seeAll(ST, 'A4.22', page, ['Your first commands', 'The commands Module 4 uses', 'Command', 'What it tells you or does', 'Changes anything?', 'ping 10.0.5.10', 'Get-Service Spooler', 'Test-NetConnection 10.20.70.20 -Port 9100']);
  await ST('A4.23', txt(page, 'Four questions on virtual machines. Not graded: it’s complete when you’ve worked through all four.'));
  await answerQuiz(page, A.buildCheck, 'A4.23-26', true);
  await ST('A4.26', txt(page, A.buildDone));
  await soft(shown(page, 'Mark as done').filter({ hasNot: page.getByText('Done') }), 'ST A4.27 Lesson 4.2 has no Mark as done button of its own').toHaveCount(0);
  await ST('A4.27', txt(page, 'Snapshot your client VM, build a server VM, ping both ways and help a user on a virtual desktop (Lab 4.2).'));

  // A4.28-A4.40: Lesson 4.3.
  await lesson('Lesson 4.3 · Windows Device & Storage Management');
  await seeAll(ST, 'A4.28', page, ['Reading 2 · Docks, monitors, peripherals and battery safety', 'Everything on the dock is dead? Start where the power comes in', 'Dock light on?', 'Cable and port', 'Monitor input', 'Win + P', 'Settings › Display › Detect', 'Work left to right: each check needs the one before it to be fine.']);
  await done.first().click();
  await ST('A4.29', txt(page, /Done · /));
  await ST('A4.29 reading-2b-not-marked', done.first());
  await seeAll(ST, 'A4.30', page, ['Reading 2b · Inside the computer: parts a Tier 1 technician names and checks', 'When a laptop or phone misbehaves', 'Symptom', 'Likely cause', 'Tier 1 first action', 'Battery drains by midday, device warm', 'Poor or no connectivity']);
  await done.first().click();
  await page.reload();
  await lesson('Lesson 4.3 · Windows Device & Storage Management');
  await soft(await shown(page, /Done · /).count(), 'ST A4.31 both readings of Lesson 4.3 keep their Done state after a reload').toBeGreaterThanOrEqual(2);
  await ST('A4.32', txt(page, 'Eight questions on the parts in Reading 2b and the printer care in Reading 3 (Lesson 4.4, so read it first if you haven’t yet). It’s complete when 6 of your first answers are right. You can do it again as often as you like: the answers move each time.'));
  await answerQuiz(page, A.hardware, 'A4.32-39', true);
  await ST('A4.39', txt(page, A.hardwareRetake));
  await startAgain().last().click();
  await answerQuiz(page, A.hardware, 'A4.40', false);
  await ST('A4.40', txt(page, A.hardwareDone));
  await page.reload();
  await lesson('Lesson 4.3 · Windows Device & Storage Management');
  await ST('A4.40 after-reload', txt(page, A.hardwareDone));

  // A4.41-A4.42: Lesson 4.4.
  await lesson('Lesson 4.4 · Printer & Peripheral Triage');
  await seeAll(ST, 'A4.41', page, ['Reading 3 · Printers: deploy, queue, offline, in the right order', 'How a printer is set up', 'The fix order', 'Where a print job travels, and the order to fix it', 'Print Spooler (on your PC)', 'Keeping printers working', 'Print quality', 'Work left to right. Done backwards, the same broken job is sent again.']);
  await ST('A4.42', txt(page, 'Take the A+ check below, then fix a stuck queue and an offline printer in Lab 4.3.'));
  await done.first().click();
  await ST('A4.42', txt(page, /Done · /));

  // A4.43-A4.51: A+ check.
  await seeAll(ST, 'A4.43', page, ['Choose an answer. A wrong answer tells you why it’s wrong, and you try again; a right one tells you why it’s right. Your first answer to each question is the one that counts. Not graded: your answers aren’t sent to your instructor.', 'Seven questions in the style of the A+ Core 1 exam, on all four lessons. It’s complete when 5 of your first answers are right.']);
  await answerQuiz(page, A.aplus, 'A4.44-50', true);
  await ST('A4.50', txt(page, A.aplusRetake));
  await soft(rail(page, 'A+ check'), 'ST A4.50 rail row A+ check has no tick yet').toHaveClass(/^(?!.*mnav-chip-complete)/);
  await startAgain().last().click();
  await answerQuiz(page, A.aplus, 'A4.51', false);
  await ST('A4.51', txt(page, A.aplusDone));
  await soft(rail(page, 'A+ check'), 'ST A4.51 rail row A+ check shows Complete').toHaveClass(/mnav-chip-complete/);
  await page.reload();
  await ST('A4.51 after-reload', txt(page, A.aplusDone));

  // A4.52-A4.53: sources, placeholder text.
  await seeAll(ST, 'A4.52', page, ['Further Reading', 'Hyper-V technology overview', 'CompTIA A+ Certification']);
  await soft(rail(page, 'Foundation lessons'), 'ST A4.52 rail row Foundation lessons shows Complete').toHaveClass(/mnav-chip-complete/);
  await soft(page.getByText('To be confirmed'), 'ST A4.53 placeholder :: no "To be confirmed" text on the module page').toHaveCount(0);

  // A4.54-A4.64: Lab 4.1.
  const v1 = A.vm1;
  await ST('A4.54', txt(page, 'In the simulator, build a Windows 11 client VM on a simulated host: 4 GB of memory, 2 CPU cores, a 64 GB dynamically allocated disk and NAT networking, then start it. The VM is simulated: nothing is installed on your computer, and it isn’t a real Windows installation. Your VMs are saved to your account.'));
  let coach = await openWindow(page, 'Start Lab 4.1 in the simulator');
  await ST('A4.55', txt(coach, /step 1 of 8/), { timeout: 30000 });
  await ST('A4.55', txt(coach, 'On the host, open Task Manager › Performance › CPU.'));
  // The walkthrough opens on the Task Manager page, so the header button is not always there.
  if (!(await shown(coach, 'NS-SD-TRAIN01').count())) await exactBtn(coach, 'Task Manager').click();
  await ST('A4.56', txt(coach, 'NS-SD-TRAIN01'));
  await control(coach, 'Performance').click();
  await exactBtn(coach, 'CPU').or(coach.getByRole('tab', { name: 'CPU', exact: true })).first().click();
  await seeAll(ST, 'A4.56', coach, v1.cpuLines);
  await ST('A4.56', txt(coach, /step 2 of 8/), { timeout: 15000 });
  // The coach may already have moved to the VM Manager.
  if (!(await exactBtn(coach, 'New').waitFor({ state: 'visible', timeout: 3000 }).then(() => true, () => false))) await nav(coach, 'VM Manager').click();
  await exactBtn(coach, 'New').click();
  await seeAll(ST, 'A4.57', coach, ['Simulated: nothing is installed on your computer, and the guests aren’t real Windows. The lab checks the settings you choose.', 'Host: NS-SD-TRAIN01', '16 GB memory · 8 cores', 'New virtual machine']);
  await ST('A4.57', txt(coach, /step 3 of 8/), { timeout: 15000 });
  // These look up the current simulator window each time, because each lab opens a new one.
  const nameBox = { fill: (v) => coach.getByLabel('Name', { exact: true }).fill(v) };
  const imageBox = { selectOption: (o) => coach.getByLabel(/^Install image/).selectOption(o) };
  await nameBox.fill(v1.wrongName);
  await imageBox.selectOption({ label: v1.wrongImage });
  await nameBox.fill(v1.name);
  await ST('A4.58 hint', txt(coach, v1.imageHint));
  await imageBox.selectOption({ label: v1.image });
  await ST('A4.58', txt(coach, /step 4 of 8/), { timeout: 15000 });
  const memory = { fill: (v) => coach.getByLabel('Memory in GB').fill(v) };
  const cores = { fill: (v) => coach.getByLabel('CPU cores').fill(v) };
  await memory.fill(v1.lowMemory);
  await ST('A4.59', txt(coach, v1.lowMemoryWarning));
  await memory.fill(v1.wrongMemory);
  await cores.fill(v1.wrongCores);
  await seeAll(ST, 'A4.59 hints', coach, v1.wrongMemoryHints);
  await memory.fill(v1.memory);
  await cores.fill(v1.cores);
  await ST('A4.59', txt(coach, v1.hostBar));
  await ST('A4.59', txt(coach, /step 5 of 8/), { timeout: 15000 });
  await coach.getByLabel(/^Disk size/).fill(v1.wrongDisk);
  await coach.getByRole('radio', { name: /^Fixed size/ }).check();
  await seeAll(ST, 'A4.60 hints', coach, v1.wrongDiskHints);
  await coach.getByLabel(/^Disk size/).fill(v1.disk);
  await coach.getByRole('radio', { name: /^Dynamically allocated/ }).check();
  await ST('A4.60', txt(coach, /step 6 of 8/), { timeout: 15000 });
  for (const mode of ['NAT', 'Bridged', 'Internal', 'Host-only']) await exactBtn(coach, mode).click();
  await exactBtn(coach, v1.network).click();
  await ST('A4.61 diagram', txt(coach, v1.natLine));
  await exactBtn(coach, v1.wrongNetwork).click();
  await exactBtn(coach, `Use ${v1.wrongNetwork}`).click();
  await ST('A4.61 wrong-network', txt(coach, v1.wrongNetworkHint));
  await exactBtn(coach, v1.network).click();
  await exactBtn(coach, `Use ${v1.network}`).click();
  await ST('A4.61', btn(coach, `${v1.network} chosen`));
  await exactBtn(coach, 'Create').click();
  await ST('A4.61', txt(coach, v1.listed));
  await ST('A4.61', txt(coach, /step 7 of 8/), { timeout: 15000 });
  await exactBtn(coach, 'Start').click();
  await ST('A4.62 installing', txt(coach, 'Fast-forwarded: a real install takes 20 to 40 minutes.'), { timeout: 3000 });
  await seeAll(ST, 'A4.62', coach, ['Running', 'Your VMs are saved to your course.']);
  await ST('A4.62', txt(coach, /step 8 of 8/), { timeout: 15000 });
  await seeAll(ST, 'A4.63', coach, v1.finishCards);
  await exactBtn(coach, 'Finish').click();
  await page.bringToFront();
  await seeAll(ST, 'A4.63', page, [/Lab 4\.1: Complete · /, '5 labs · 1 practice complete · 0 passed'], { timeout: 30000 });
  await ST('A4.63', page.getByRole('link', { name: 'Review the walkthrough' }).first());
  await soft(rail(page, 'Build the client VM'), 'ST A4.63 rail row Build the client VM shows Complete').toContainText('Complete');
  coach = await openWindow(page, 'Review the walkthrough');
  await ST('A4.64', txt(coach, v1.name), { timeout: 30000 });
  await coach.close();

  // A4.65-A4.78: Lab 4.2.
  const v2 = A.vm2;
  await page.goto(MODULE_URL);
  await ST('A4.65', txt(page, 'In the simulator, snapshot the client VM you built in Lab 4.1, undo a change with it, build a Windows Server VM, put both on an Internal network and ping both ways. Then help a user whose virtual desktop is stuck.'));
  coach = await openWindow(page, 'Start Lab 4.2 in the simulator');
  await ST('A4.65', txt(coach, /step 1 of 13/), { timeout: 30000 });
  await ST('A4.65', txt(coach, v1.name));
  const vmCard = (name) => btn(coach, new RegExp(`^${esc(name)}`)).first();
  await vmCard(v1.name).click();
  const snap = coach.getByLabel('Snapshot name');
  await snap.fill(v2.wrongSnapshot);
  await btn(coach, 'Take snapshot').click();
  await snap.fill(v2.snapshot);
  await btn(coach, 'Take snapshot').click();
  await seeAll(ST, 'A4.66', coach, ['A checkpoint on the same disk, not a backup', v2.snapshot]);
  await ST('A4.66', txt(coach, /step 2 of 13/), { timeout: 15000 });
  await exactBtn(coach, 'Delete').click();
  await ST('A4.67', txt(coach, 'The desktop shortcut is gone.'));
  await coach.getByRole('listitem').filter({ hasText: v2.snapshot }).getByRole('button', { name: 'Restore' }).click();
  await ST('A4.67', txt(coach, v2.shortcut));
  await ST('A4.67', txt(coach, /step 3 of 13/), { timeout: 15000 });
  await exactBtn(coach, 'New').click();
  await nameBox.fill(v2.serverName);
  await imageBox.selectOption({ label: v2.serverImage });
  await memory.fill(v2.lowMemory);
  await ST('A4.68', txt(coach, v2.lowMemoryWarning));
  await memory.fill(v2.memory);
  await cores.fill(v2.cores);
  await coach.getByLabel(/^Disk size/).fill(v2.disk);
  await coach.getByRole('radio', { name: /^Dynamically allocated/ }).check();
  await exactBtn(coach, v2.internal).click();
  await exactBtn(coach, `Use ${v2.internal}`).click();
  await exactBtn(coach, 'Create').click();
  await vmCard(v2.serverName).click();
  await exactBtn(coach, 'Start').click();
  await ST('A4.68', txt(coach, 'Installing Windows Server…'), { timeout: 3000 });
  await seeAll(ST, 'A4.68', coach, v2.serverLines);
  await ST('A4.68', txt(coach, /step 4 of 13/), { timeout: 15000 });
  for (const name of [v1.name, v2.serverName]) {
    await vmCard(name).click();
    await coach.getByLabel(`Network mode for ${name}`).selectOption({ label: v2.internal });
    await ST('A4.69', txt(coach, 'Internal: VMs talk only to each other.'));
  }
  await ST('A4.69', txt(coach, /step 5 of 13/), { timeout: 15000 });
  const runIn = async (name, command) => {
    await vmCard(name).click();
    const box = coach.getByLabel(`Command for ${name}`);
    // The screen can redraw just after a change, which empties the box: type again until the
    // command shows in the console.
    const echoed = shown(coach, new RegExp(`C:\\\\>\\s*${esc(command)}`));
    const before = await echoed.count();
    await expect(async () => {
      await box.fill(command);
      await exactBtn(coach, 'Run').click({ timeout: 3000 });
      await expect(async () => { expect(await echoed.count()).toBeGreaterThan(before); }).toPass({ timeout: 3000 });
    }).toPass({ timeout: 20000 });
  };
  await runIn(v1.name, v2.wrongPing);
  await ST('A4.70', txt(coach, v2.timedOut));
  await runIn(v1.name, v2.pingW11);
  await runIn(v2.serverName, v2.pingSrv);
  await ST('A4.70', txt(coach, /step 6 of 13/), { timeout: 15000 });
  const timedOutBefore = await shown(coach, v2.timedOut).count();
  await vmCard(v1.name).click();
  await coach.getByLabel(`Network mode for ${v1.name}`).selectOption({ label: 'NAT' });
  await runIn(v1.name, v2.pingW11);
  await soft(await shown(coach, v2.timedOut).count(), 'ST A4.71 the NAT ping timed out').toBeGreaterThan(timedOutBefore);
  await vmCard(v1.name).click();
  await coach.getByLabel(`Network mode for ${v1.name}`).selectOption({ label: v2.internal });
  await runIn(v1.name, v2.pingW11);
  await ST('A4.71', txt(coach, /step 7 of 13/), { timeout: 15000 });
  // A4.72: the user's ticket.
  await txt(coach, 'Ticket Queue').click();
  await openTicketTitle(coach, v2.ticket);
  await rate(coach, { ...v2.triage, ...v2.wrongTriage });
  await ST('A4.72 wrong', txt(coach, new RegExp(v2.wrongTriage.priority)));
  await rate(coach, v2.triage);
  await ST('A4.72', txt(coach, new RegExp(v2.triage.priority)));
  await ST('A4.72', txt(coach, /step 8 of 13/), { timeout: 15000 });
  await btn(coach, 'Virtual Desktops').click();
  await seeAll(ST, 'A4.73', coach, [v2.pool, ...v2.poolLines, 'Pools and user sessions']);
  await ST('A4.73', txt(coach, /step 9 of 13/), { timeout: 15000 });
  await backToTicket(coach);
  const kbBox = coach.getByRole('textbox', { name: /e\.g\. locked out/ });
  // The coach bar names the article too, so count the article id before and after each search.
  const kbBase = await shown(coach, v2.kbOpen).count();
  await kbBox.fill(v2.wrongKbSearch);
  await btn(coach, 'Search').click();
  await soft(await shown(coach, v2.kbOpen).count(), 'ST A4.74 wrong search lists no fitting article').toBe(kbBase);
  await kbBox.fill(v2.kbSearch);
  await btn(coach, 'Search').click();
  await expect(async () => { expect(await shown(coach, v2.kbOpen).count()).toBeGreaterThan(kbBase); }).toPass({ timeout: 10000 });
  await exactBtn(coach, 'Open').first().click();
  await ST('A4.74', txt(coach, 'Log off session'));
  await ST('A4.74', txt(coach, /step 10 of 13/), { timeout: 15000 });
  await btn(coach, v2.consent).click();
  await ST('A4.75', txt(coach, v2.consentReply));
  await ST('A4.75', txt(coach, /step 11 of 13/), { timeout: 15000 });
  await openVdi(coach);
  await btn(coach, 'Restart pool (Tier 2)').click();
  await ST('A4.76 wrong', txt(coach, v2.tier2));
  await coach.getByRole('row').filter({ hasText: /leah/i }).getByRole('button', { name: 'Log off session' }).click();
  await ST('A4.76', txt(coach, v2.renewed));
  await backToTicket(coach);
  await btn(coach, v2.reopenQuestion).click();
  await ST('A4.76', txt(coach, v2.loaded));
  await ST('A4.76', txt(coach, /step 12 of 13/), { timeout: 15000 });
  await resolveTicket(coach, 'A4.77', v2.note, v2.comment, A.lab43.code, v2.resolutionNotes, { note: v2.wrongNote, comment: v2.wrongComment });
  await ST('A4.77', txt(coach, /step 13 of 13/), { timeout: 15000 });
  await exactBtn(coach, 'Finish').click();
  await page.bringToFront();
  await seeAll(ST, 'A4.78', page, [/Lab 4\.2: Complete · /, '5 labs · 2 practice complete · 0 passed'], { timeout: 30000 });
  await soft(rail(page, 'Snapshot and recovery'), 'ST A4.78 rail row Snapshot and recovery shows Complete').toContainText('Complete');

  // A4.79-A4.91: Lab 4.3.
  const l3 = A.lab43;
  await page.goto(MODULE_URL);
  await seeAll(ST, 'A4.79', page, ['Work one printer ticket end to end in the IT Service Desk simulator: check the queue, clear a stuck job in the right order, put the printer back online and test it.', 'Practice: not graded. Feedback only, no score.']);
  coach = await openWindow(page, 'Start Lab 4.3 walkthrough');
  await ST('A4.79', txt(coach, /step 1 of 12/), { timeout: 30000 });
  await openTicketTitle(coach, l3.ticket);
  await rate(coach, { ...l3.rating, ...l3.wrongRating });
  await rate(coach, l3.rating);
  await ST('A4.80', txt(coach, new RegExp(l3.rating.priority)));
  await btn(coach, l3.openPc).click();
  await nav(coach, 'PowerShell').click();
  await psRun(coach, l3.wrongCommand);
  for (const c of l3.commands) await psRun(coach, c);
  await seeAll(ST, 'A4.80', coach, ['Running', l3.jobName]);
  await ST('A4.80', txt(coach, /step 2 of 12/), { timeout: 15000 });
  await gotoTicket(coach, l3.ticket);
  // The evidence cards have no name of their own: open every card that is still closed.
  const openBtn = exactBtn(coach, 'Open');
  for (let i = 0; i < 8 && (await openBtn.count()); i++) await openBtn.first().click();
  await seeAll(ST, 'A4.81', coach, ['Event 372', 'Print Spooler']);
  await btn(coach, l3.scope).click();
  await ST('A4.81', txt(coach, l3.scopeReply));
  await btn(coach, l3.consent).click();
  await ST('A4.81', txt(coach, l3.consentReply));
  await ST('A4.81', txt(coach, /step 3 of 12/), { timeout: 15000 });
  await openQueue(coach, 'NS-LT-0094', 'NS-HR-MFP01');
  await jobRow(coach, l3.jobName).getByRole('button', { name: 'Cancel' }).click();
  await ST('A4.82', jobRow(coach, l3.jobName).getByText('Deleting'));
  await btn(coach, 'Clear stuck job').click();
  await ST('A4.82 wrong-order', toast(coach, l3.stuckNote), { timeout: 3000 });
  await nav(coach, 'PowerShell').click();
  await psRun(coach, l3.stopSpooler);
  await openQueue(coach, 'NS-LT-0094', 'NS-HR-MFP01');
  await btn(coach, 'Clear stuck job').click();
  await nav(coach, 'PowerShell').click();
  await psRun(coach, l3.startSpooler);
  await psRun(coach, l3.commands[0]);
  await ST('A4.82', txt(coach, 'Running'));
  await ST('A4.82', txt(coach, /step 4 of 12/), { timeout: 15000 });
  await openQueue(coach, 'NS-LT-0094', 'NS-HR-MFP01');
  await queueToggle(coach, 'Use Printer Offline').click();
  await ST('A4.83', txt(coach, l3.readyStatus));
  await soft(queueToggle(coach, 'Pause Printing'), 'ST A4.83 Pause Printing stays unticked').toHaveAttribute('aria-checked', 'false');
  await ST('A4.83', txt(coach, /step 5 of 12/), { timeout: 15000 });
  await nav(coach, 'PowerShell').click();
  await psRun(coach, l3.portTest);
  await ST('A4.84', txt(coach, l3.portOk));
  await ST('A4.84', txt(coach, /step 6 of 12/), { timeout: 15000 });
  await openQueue(coach, 'NS-LT-0094', 'NS-HR-MFP01');
  await btn(coach, 'Print test page').click();
  await gotoTicket(coach, l3.ticket);
  await btn(coach, l3.confirm).click();
  await ST('A4.85', txt(coach, l3.confirmReply));
  await ST('A4.85', txt(coach, /step 7 of 12/), { timeout: 15000 });
  await toSettings(coach, 'NS-LT-0094');
  await coach.getByLabel('Hostname or IP address').fill(l3.addWrongIp);
  await coach.getByLabel('Printer name').fill(l3.addName);
  // The label of this select also holds the driver names, so find it by role and name.
  await coach.getByRole('combobox', { name: /^Driver/ }).selectOption({ label: l3.addDriver });
  await btn(coach, 'Add printer').click();
  await ST('A4.86 wrong', toast(coach, l3.addWrongIpToast), { timeout: 3000 });
  await coach.getByLabel('Hostname or IP address').fill(l3.addIp);
  await btn(coach, 'Add printer').click();
  await ST('A4.86', toast(coach, l3.addToast), { timeout: 3000 });
  await (await printerRow(coach, l3.addName)).getByRole('button', { name: 'Printer properties' }).click();
  await control(coach, 'Ports').click();
  await seeAll(ST, 'A4.86', coach, [l3.addPort, 'Standard TCP/IP Port', l3.addIp]);
  await nav(coach, 'PowerShell').click();
  await psRun(coach, l3.getPrinter);
  await ST('A4.86', txt(coach, l3.addPort));
  await ST('A4.86', txt(coach, /step 8 of 12/), { timeout: 15000 });
  await gotoTicket(coach, l3.ticket);
  await btn(coach, 'Open NS-LT-0244').click();
  await btn(coach, 'Device Manager').first().click();
  await btn(coach, /Integrated Camera/).first().click();
  await ST('A4.87', txt(coach, 'Integrated Camera Properties'));
  await ST('A4.87', txt(coach, l3.cameraWarning));
  await ST('A4.87', txt(coach, /step 9 of 12/), { timeout: 15000 });
  await control(coach, 'Driver').click();
  await ST('A4.88', txt(coach, 'yesterday'));
  await btn(coach, 'Update Driver').click();
  await soft(btn(coach, 'Roll Back Driver'), 'ST A4.88 Roll Back Driver stays available after Update Driver').toBeEnabled();
  await btn(coach, 'Roll Back Driver').click();
  await control(coach, 'General').click();
  await ST('A4.88', txt(coach, l3.cameraOk));
  await nav(coach, 'Windows Desktop').click();
  await btn(coach, /\sCamera$/).first().click();
  await ST('A4.88', txt(coach, '● Live video'));
  await ST('A4.88', txt(coach, /step 10 of 12/), { timeout: 15000 });
  await nav(coach, 'Windows Desktop').click();
  await btn(coach, /Dock & displays/).first().click();
  await ST('A4.89', txt(coach, 'Dock and displays'));
  await btn(coach, 'Connect the laptop to the dock').click();
  await ST('A4.89', txt(coach, l3.dockLine));
  await exactBtn(coach, l3.wrongDock).click();
  await exactBtn(coach, 'Extend').click();
  await exactBtn(coach, 'Detect').click();
  await seeAll(ST, 'A4.89', coach, l3.displays);
  await ST('A4.89', txt(coach, /step 11 of 12/), { timeout: 15000 });
  await gotoTicket(coach, l3.ticket);
  await resolveTicket(coach, 'A4.90', l3.note, l3.comment, l3.code, l3.resolutionNotes, { note: l3.wrongShortNote, comment: l3.wrongComment });
  await ST('A4.90', txt(coach, /step 12 of 12/), { timeout: 15000 });
  await exactBtn(coach, 'Finish').click();
  await page.bringToFront();
  await seeAll(ST, 'A4.91', page, [/Lab 4\.3: Complete · /, '5 labs · 3 practice complete · 0 passed'], { timeout: 30000 });
  await soft(rail(page, 'Printers and peripherals'), 'ST A4.91 rail row Printers and peripherals shows Complete').toContainText('Complete');
  await soft(txt(page, 'Work Lab 4.3, the guided printer lab, first: it prepares you for this.'), 'ST A4.91 gate line is gone').toHaveCount(0);

});

// ---- 1b. student: Lab 4.4 practice tickets and the first Prove It submit ----------------------
test('student: Lab 4.4 practice tickets and first Prove It submit (ST A4.92-A4.135)', async ({ studentPage: page }) => {
  test.setTimeout(3_600_000);

  // A4.92-A4.107: Lab 4.4 practice tickets.
  const l4 = A.lab44;
  await page.goto(MODULE_URL);
  await ST('A4.92', txt(page, 'Practice: not graded. Your answers aren’t sent. Finish all four tickets; the simulator then tells this page, and your account records that you completed Lab 4.4.'));
  const practice = await openWindow(page, 'Open the practice tickets');
  for (const id of l4.tickets) await ST('A4.92', txt(practice, id), { timeout: 30000 });
  await soft(practice.getByText(/step \d+ of \d+/), 'ST A4.92 no coach bar shows').toHaveCount(0);
  const g = l4.grace;
  await openTicketTitle(practice, g.title);
  await rate(practice, g.wrongRating);
  await ST('A4.93 wrong', txt(practice, new RegExp(g.wrongRating.priority)));
  await rate(practice, g.rating);
  await ST('A4.93', txt(practice, new RegExp(g.rating.priority)));
  await btn(practice, g.lightQ).click();
  await ST('A4.94', txt(practice, g.lightNo));
  await btn(practice, g.brickQ).click();
  await ST('A4.94', txt(practice, g.brickReply));
  await btn(practice, 'Open NS-LT-0205').click();
  await btn(practice, /Dock & displays/).first().click();
  await btn(practice, "Plug in the dock's power").click();
  await ST('A4.95', txt(practice, g.dockLine || 'Dock light: on'));
  await exactBtn(practice, 'DisplayPort').first().click();
  await exactBtn(practice, 'Extend').click();
  await exactBtn(practice, 'Detect').click();
  await ST('A4.95', txt(practice, '2 · Monitor 2'));
  await gotoTicket(practice, g.title);
  await btn(practice, g.wrongAction).click();
  await ST('A4.95 wrong', txt(practice, g.wrongActionMsg));
  await btn(practice, g.lightQ).click();
  await btn(practice, g.bothQ).click();
  await ST('A4.96', txt(practice, g.bothYes));
  await resolveTicket(practice, 'A4.96', g.note, g.comment, l4.code, 'Plugged the dock power back in and set the monitors.');
  await exactBtn(practice, 'Check my work').or(btn(practice, 'Check again')).first().click();
  await ST('A4.96', txt(practice, 'Practice: not graded'));
  await backToQueue(practice);

  const o = l4.omar;
  await openTicketTitle(practice, o.title);
  await rate(practice, o.wrongRating);
  await ST('A4.97 wrong', txt(practice, new RegExp(o.wrongRating.priority)));
  await rate(practice, o.rating);
  await ST('A4.97', txt(practice, new RegExp(o.rating.priority)));
  await btn(practice, o.chargingQ).click();
  await ST('A4.97', txt(practice, o.chargingReply));
  await btn(practice, o.filesQ).click();
  await ST('A4.97', txt(practice, o.filesReply));
  await btn(practice, o.wrongAction1).click();
  await ST('A4.98 wrong-1', txt(practice, o.wrongAction1Msg));
  await btn(practice, o.wrongAction2).click();
  await ST('A4.98 wrong-2', txt(practice, o.wrongAction2Msg));
  await btn(practice, o.safety).click();
  await ST('A4.98', txt(practice, o.safetyReply));
  await btn(practice, o.loaner).click();
  await ST('A4.98', txt(practice, o.loanerMsg));
  await btn(practice, o.offQ).click();
  await ST('A4.99', txt(practice, o.offReply));
  await kbSearch(practice, o.kbSearch, o.kbOpen);
  await practice.getByLabel(/^Assignment group/).selectOption({ label: o.group });
  await btn(practice, 'Assign to group').click();
  await commentBox(practice).fill(o.wrongComment);
  await btn(practice, 'Add customer comment').click();
  await exactBtn(practice, 'Check my work').click();
  await ST('A4.99 wrong-comment', txt(practice, o.wrongCommentMsg));
  await commentBox(practice).fill(o.comment);
  await btn(practice, 'Add customer comment').click();
  await noteBox(practice).fill(o.note);
  await btn(practice, 'Add work note').click();
  await ST('A4.99', txt(practice, o.group));
  await backToQueue(practice);

  const n = l4.ines;
  await openTicketTitle(practice, n.title);
  await btn(practice, n.connectQ).click();
  await ST('A4.100', txt(practice, n.connectReply));
  await btn(practice, n.readyQ).click();
  await ST('A4.100', txt(practice, n.readyReply));
  await btn(practice, n.openPc).click();
  await openQueueFromMachine(practice, n.printer);
  await ST('A4.100', txt(practice, 'Offline'));
  for (let i = 0; i < n.jobs; i++) await jobRow(practice, 'Visitor badge').first().getByRole('button', { name: 'Cancel' }).click();
  await queueToggle(practice, 'Use Printer Offline').click();
  await gotoTicket(practice, n.title);
  await btn(practice, n.printOnceQ).click();
  await ST('A4.101', txt(practice, n.printOnceReply));
  await rate(practice, n.rating);
  await ST('A4.102', txt(practice, new RegExp(n.rating.priority)));
  await resolveTicket(practice, 'A4.102', n.note, n.comment, l4.code, 'Cleared the six jobs, brought the printer online and asked for one print.');
  await exactBtn(practice, 'Check my work').or(btn(practice, 'Check again')).first().click();
  await ST('A4.102', txt(practice, 'Check my work'));
  await backToQueue(practice);

  const a = l4.ana;
  await openTicketTitle(practice, a.title);
  await rate(practice, a.rating);
  await ST('A4.103', txt(practice, new RegExp(a.rating.priority)));
  await btn(practice, a.teamQ).click();
  await ST('A4.103', txt(practice, a.teamReply));
  await btn(practice, 'Virtual Desktops').click();
  await seeAll(ST, 'A4.104', practice, [a.pool, ...a.poolLines]);
  await backToTicket(practice);
  await kbSearch(practice, a.kbSearch, a.kbOpen);
  await btn(practice, a.consent).click();
  await ST('A4.104', txt(practice, a.consentReply));
  await btn(practice, 'Virtual Desktops').click();
  await btn(practice, 'Restart pool (Tier 2)').click();
  await ST('A4.105 wrong', txt(practice, a.tier2));
  await practice.getByRole('row').filter({ hasText: /^ana\./i }).getByRole('button', { name: 'Log off session' }).click();
  await ST('A4.105', txt(practice, 'Active · new session'));
  await backToTicket(practice);
  await btn(practice, a.reopenQ).click();
  await ST('A4.105', txt(practice, a.loaded));
  await resolveTicket(practice, 'A4.105', a.note, a.comment, l4.code, a.resolutionNotes);
  await exactBtn(practice, 'Check my work').or(btn(practice, 'Check again')).first().click();
  await backToQueue(practice);
  await ST('A4.106', txt(practice, l4.banner), { timeout: 30000 });
  await page.bringToFront();
  await seeAll(ST, 'A4.107', page, [/Lab 4\.4: Complete · /, '5 labs · 4 practice complete · 0 passed'], { timeout: 30000 });
  await soft(rail(page, 'Practice tickets'), 'ST A4.107 rail row Practice tickets shows Complete').toContainText('Complete');
  await backLink(page).click();
  await ST('A4.108', txt(page, 'Practice Submitted'), { timeout: 15000 });
  await ST('A4.108', txt(page, 'Continue Module'));
  await soft(page.getByText('To be confirmed'), 'ST A4.53 placeholder program :: no "To be confirmed" text on the program page').toHaveCount(0);

  // A4.109-A4.133: Prove It, first attempt (the wrong work from the answers file).
  const p = A.prove;
  await page.goto(MODULE_URL);
  await ST('A4.109', page.getByRole('link', { name: 'Start the Prove It' }));
  await soft(txt(page, 'Work Lab 4.3, the guided printer lab, first: it prepares you for this.'), 'ST A4.109 gate line is gone').toHaveCount(0);
  await soft(txt(page, 'See your score and feedback'), 'ST A4.109 no score link yet').toHaveCount(0);
  const prove = await openWindow(page, 'Start the Prove It');
  await ST('A4.110', txt(prove, 'Ticket Queue'), { timeout: 30000 });
  await ST('A4.110', txt(prove, p.ticket));
  await ST('A4.110', txt(prove, 'Unassigned'));
  await openTicketTitle(prove, p.ticket);
  await seeAll(ST, 'A4.111', prove, ['Prove It. Work this ticket on your own', 'Requester statement', 'Theo Grant', 'Logistics Coordinator', GRADED.pc, 'Evidence', ...p.evidence, 'Knowledge Base', 'Your diagnosis', 'Steps you took', 'Your decision', 'Work notes', 'Reply to the user', 'Ticket fields', 'Close the ticket', 'Submit']);
  await seeAll(ST, 'A4.112', prove, ['Class', 'Category', 'Impact', 'Urgency', 'Assignment group', 'Not set', "Calculated from Impact × Urgency. You don't type it."]);
  const submit = btn(prove, /^(Re)?[Ss]ubmit for faculty review$/);
  await soft(submit, 'ST A4.113 submit is disabled before any work').toBeDisabled();
  await ST('A4.113', txt(prove, /Time used: 0 min · time box 20 min/));
  await ST('A4.113', txt(prove, /Still needed: Assign to me, class, category, impact, urgency, assignment group, diagnosis, decision, work notes, reply to the user, close the ticket\./));
  await ST('A4.113', txt(prove, 'Assign the ticket to yourself first.'));
  await exactBtn(prove, 'Assign to me').click();
  await seeAll(ST, 'A4.114', prove, ['In Progress', 'Choose your decision first.']);
  await ST('A4.114 technician', txt(prove, assignedTo()));
  // A4.115: first attempt opens only the last card.
  const openCards = async (titles) => {
    const idx = titles.map((t) => p.evidence.indexOf(t));
    const left = p.evidence.slice();
    for (const i of idx) {
      const at = left.indexOf(p.evidence[i]);
      await btn(prove, 'Open').nth(at).click();
      left.splice(at, 1);
      if (p.evidenceText[p.evidence[i]]) await ST('A4.115', txt(prove, p.evidenceText[p.evidence[i]]));
    }
  };
  await openCards(p.wrongOpen);
  await ST('A4.116', prove.getByRole('textbox', { name: /e\.g\. locked out/ }));
  // A4.117-A4.118: commands.
  await gotoMachine(prove, GRADED.pc);
  await seeAll(ST, 'A4.117', prove, ['Endpoints', 'NS-WH-PC08', GRADED.dock, 'Theo Grant']);
  for (const tool of ['Event Viewer', 'PowerShell', 'Directory', 'Remote Support', /Settings › Printers & scanners/, 'Device Manager', 'Camera', /Dock & displays/]) await ST('A4.117', btn(prove, tool).first());
  await nav(prove, 'PowerShell').click();
  for (const c of p.commands) await psRun(prove, c);
  await seeAll(ST, 'A4.118', prove, p.commandOut);
  await toSettings(prove, GRADED.pc);
  await seeAll(ST, 'A4.119', prove, [GRADED.printer, 'Offline']);
  await (await printerRow(prove, GRADED.printer)).getByRole('button', { name: 'Open print queue' }).click();
  await seeAll(ST, 'A4.120', prove, [`${GRADED.printer} · Print queue`, 'Use Printer Offline', 'Pause Printing', ...A.prove.queueLines, 'Clear stuck job']);
  await btn(prove, 'Printer properties').click();
  await control(prove, 'Ports').click();
  await seeAll(ST, 'A4.121', prove, [p.oldPort, p.port, 'In use']);
  await control(prove, 'Advanced').click();
  await ST('A4.122', txt(prove, p.oldDriver));
  await btn(prove, p.driverFirst).click();
  await soft(txt(prove, p.driver), 'ST A4.122 the first driver choice shows no message about right or wrong').toBeVisible();
  await control(prove, 'Printing preferences').click();
  await ST('A4.123', txt(prove, p.oldPaper));
  await btn(prove, 'Print queue').click();
  await btn(prove, 'Print test page').click();
  await ST('A4.124', txt(prove, 'Test Page'));
  await gotoMachine(prove, 'NS-WH-PC08');
  await btn(prove, /Settings › Printers & scanners/).first().click();
  await (await printerRow(prove, GRADED.printer)).getByRole('button', { name: 'Printer properties' }).click();
  await ST('A4.125', txt(prove, `${GRADED.printer} · Printer properties`));
  // A4.126-A4.133: the ticket, wrong work, escalate, submit.
  await gotoTicket(prove, p.ticket);
  await setProveFields(prove, p.wrongFields);
  await ST('A4.126', txt(prove, new RegExp(p.wrongFields.priority)));
  await diagnosisBox(prove).selectOption({ label: p.diagnosis });
  await soft(diagnosisBox(prove), 'ST A4.127 the list offers the correct option').toContainText(p.diagnosis);
  await diagnosisBox(prove).selectOption({ label: p.wrongDiagnosis });
  await soft(diagnosisBox(prove), 'ST A4.127 chosen option stays selected').toHaveValue(p.wrongDiagnosis);
  for (const s of p.wrongSteps) await prove.getByRole('checkbox', { name: s }).check();
  await prove.getByRole('radio', { name: p.wrongDecision }).check();
  await writeProve(prove, { note: p.wrongNote, reply: p.wrongReply });
  await exactBtn(prove, p.wrongDecision).last().click();
  await seeAll(ST, 'A4.132', prove, [p.escalated, 'Changing your decision reopens the ticket.']);
  await soft(submit, 'ST A4.133 submit is enabled when the work is done').toBeEnabled();
  await submit.click();
  await seeAll(ST, 'A4.133', prove, ['Submitted for faculty review', "Your instructor has your work. This page only shows this browser's copy."]);

  // A4.134-A4.135: course page after the submit.
  await page.bringToFront();
  await ST('A4.134', txt(page, /Prove It submitted .*, waiting for instructor review/), { timeout: 30000 });
  await soft(page.getByRole('link', { name: 'Start the Prove It' }), 'ST A4.134 start link is gone').toHaveCount(0);
  await ST('A4.134', txt(page, '5 labs · 4 practice complete · 1 waiting for review · 0 passed'));
  await soft(railItem(page, 'Assessment Lab'), 'ST A4.134 rail row Assessment Lab shows In review').toContainText('In review');
  await backLink(page).click();
  await seeAll(ST, 'A4.135', page, ['Submitted for Faculty Review', 'Continue Module', '1 of 1 required lab submitted', 'Prove It: Independent Ticket: waiting on your instructor.', 'The next module unlocks as soon as your instructor approves the remaining lab.', 'Locked']);
});

// Knowledge base search from a ticket, then open the article.
async function kbSearch(sim, search, article) {
  await sim.getByRole('textbox', { name: /e\.g\. locked out/ }).fill(search);
  await btn(sim, 'Search').click();
  await ST('KB', txt(sim, article));
  await exactBtn(sim, 'Open').first().click();
}
// From a computer's tools: Settings, the printer's queue.
async function openQueueFromMachine(sim, printer) {
  await btn(sim, /Settings › Printers & scanners/).first().click().catch(() => {});
  await (await printerRow(sim, printer)).getByRole('button', { name: 'Open print queue' }).click();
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
  await sim.getByLabel('Work note', { exact: true }).or(sim.getByRole('textbox', { name: /^Work note/ })).first().fill(w.note);
  await sim.getByLabel(/^Reply to the user/).or(sim.getByRole('textbox', { name: /Reply to/ })).first().fill(w.reply);
}

// ---- 2. instructor: open the attempt and Return it -------------------------------------------
test('instructor: review the first Prove It attempt and Return it (IN A4.01-A4.19)', async ({ instructorPage: page }) => {
  test.setTimeout(900_000);
  const studentId = (loadLogins().STAGING_STUDENT_EMAIL || '').trim();
  const card = () => page.getByRole('article').filter({ hasText: studentId });
  const ins = A.instructor;
  await page.goto(TRACK_URL);
  await IN('A4.01', txt(page, 'Course Dashboard'), { timeout: 30000 });
  await control(page, /Lab Attempts/).click();
  await IN('A4.01', txt(page, 'awaiting your review.'));
  const filter = page.getByRole('searchbox', { name: 'Filter by student ID' });
  await filter.fill(studentId);
  await IN('A4.02', txt(page, studentId));
  await filter.fill('zzz-no-such-student');
  await soft(shown(page, studentId), 'IN A4.02 wrong id hides every card').toHaveCount(0);
  await filter.fill(studentId);
  await IN('A4.03', btn(page, /^Module 4 · PRACTICE IT/));
  await IN('A4.03', btn(page, /^Module 4 · PROVE IT.*Under review/));
  const openPill = async (name) => {
    const pill = btn(page, name);
    if ((await pill.getAttribute('aria-expanded')) !== 'true') await pill.click();
  };

  // Practice It sheets.
  await openPill(/^Module 4 · PRACTICE IT/);
  await IN('A4.04', txt(page, 'Module 04 · Building Your Lab Environment & Supporting Hardware, Devices & Peripherals · PRACTICE IT'));
  await IN('A4.04', txt(page, 'Earlier attempts (3)'));
  await txt(page, 'Earlier attempts (3)').click();
  const sheets = [
    { id: 'A4.05', row: 'Lab 4.4 · Practice tickets (not graded)', head: 'Module 04 · Lab 4.4', see: ['Practice completion', 'Tickets finished', 'HD-2169', 'HD-2170', 'HD-2171', 'HD-2172', 'Graded', 'No: Practice It, no score and no answers saved'] },
    { id: 'A4.06', row: 'Lab 4.3 · Guided Lab: printers and peripherals', head: 'Module 04 · Lab 4.3', see: ['This is a recommendation. Your decision below is final.', 'HD-2134', 'Ticket and evidence · HD-2134', 'Ticket details · HD-2134', 'Troubleshooting path · HD-2134', 'Diagnosis · HD-2134', 'Work notes · HD-2134', 'Resolution and history · HD-2134', 'Ticket details were recorded', 'A work note was recorded'] },
    { id: 'A4.07', row: 'Snapshot, Recover & Connect Client to Server', head: 'Module 04 · Lab 4.2', see: ['Practice VMs (checked, not graded)', 'NS-TEST-W11 image', 'NS-TEST-W11 memoryGb', 'NS-TEST-W11 cores', 'NS-TEST-W11 diskGb', 'NS-TEST-W11 diskType', 'Ticket and evidence · HD-2173', 'Ticket details · HD-2173', 'Resolution and history · HD-2173'] },
    { id: 'A4.08', row: 'Build Your Windows Client VM', head: 'Module 04 · Lab 4.1', see: ['Practice VMs (checked, not graded)', 'NS-TEST-W11 image', 'NS-TEST-W11 network', 'Instructor guidance'] }
  ];
  for (const s of sheets) {
    // An earlier attempt is a collapsed row whose lab name only shows once it is open, so find the
    // row (the innermost group) by the lab name it holds and open it by its summary line.
    if (!(await shown(page, s.head).count())) {
      await page.getByRole('group').filter({ has: page.getByText(s.row) }).last().getByText(/Attempt 1 of 1/).first().click();
    }
    await seeAll(IN, s.id, page, s.see);
    await soft(btn(page, 'Approve'), `IN ${s.id} no Approve button on a practice sheet`).toHaveCount(0);
  }
  await btn(page, 'Close').first().click();

  // Prove It review card.
  await openPill(/^Module 4 · PROVE IT/);
  await seeAll(IN, 'A4.09', page, ['Module 04 · Building Your Lab Environment & Supporting Hardware, Devices & Peripherals · PROVE IT', 'Attempt 1 of 1', 'Prove It: Independent Ticket']);
  await seeAll(IN, 'A4.10', page, [`Student Analyst Response · ${GRADED.ticket}`, 'Work note', 'Reply to the user', A.prove.wrongNote, A.prove.wrongReply, "Student's choices", 'Class', 'Category', 'Impact', 'Urgency', 'Priority', 'Assignment group', 'Diagnosis', 'Decision', 'Assigned to', 'Ticket state', 'Time used', 'Steps the student says they took']);
  await seeAll(IN, 'A4.11', page, ['What the student did in the simulator', 'Earlier calls and evidence cards opened', 'Knowledge base searches', 'Actions in the simulator', `(on ${GRADED.pc})`, ins.installedLine, 'Commands run', ...A.prove.commands, 'Print queues at submit']);
  await seeAll(IN, 'A4.12', page, ['System rubric (recommendation, your review decides)', ...ins.systemLines, 'Critical error: automatic zero.', ins.criticalLine, 'Every competency is recommended as 0.', 'Triage', 'Investigation', 'Diagnosis', 'Action and decision', 'Documentation and communication', 'Work note (suggested points: check this)', 'Message to Theo (suggested points: check this)', ins.writingZero]);
  await seeAll(IN, 'A4.13', page, [ins.rubricId, 'Each competency can earn partial credit', 'Efficiency feedback (earns no points)', 'Notes to the student (a return needs at least one note)', ins.finalZeroLine]);
  const critical = vis(page.getByRole('checkbox', { name: 'Critical error', exact: true }));
  await soft(critical, 'IN A4.13 Critical error is already ticked').toBeChecked();
  await soft(points(page, 'Triage'), 'IN A4.13 points boxes are disabled').toBeDisabled();
  const approve = vis(btn(page, 'Approve'));
  const ret = vis(btn(page, 'Return')).first();
  // A4.14: untick and tick again.
  await critical.uncheck();
  await soft(points(page, 'Triage'), 'IN A4.14 points boxes are enabled when unticked').toBeEnabled();
  await critical.check();
  await soft(points(page, 'Triage'), 'IN A4.14 points boxes are disabled when ticked again').toBeDisabled();
  // A4.15: the acknowledgement.
  await soft(approve, 'IN A4.15 Approve is disabled before the tick').toBeDisabled();
  await soft(ret, 'IN A4.15 Return is disabled before the tick').toBeDisabled();
  await IN('A4.15', txt(page, "Tick that you have read the student's writing."));
  await vis(page.getByRole('checkbox', { name: /I have read the student's work note and reply to the user in full/ })).check();
  const reason = vis(page.getByRole('textbox', { name: /^Reason \(required\)/ }));
  if ((await reason.inputValue()) === '') await IN('A4.15', txt(page, ins.reasonNeeded));
  // A4.16: the reason. The box can come with text already in it, so empty it first.
  await reason.fill('');
  await soft(ret, 'IN A4.16 Return stays disabled with the reason empty').toBeDisabled();
  await reason.fill(ins.returnReason);
  await soft(ret, 'IN A4.16 Return is enabled with the reason typed').toBeEnabled();
  await soft(approve, 'IN A4.16 Approve stays disabled').toBeDisabled();
  await IN('A4.16', txt(page, "A critical error can't pass. Use Return."));
  await IN('A4.16', txt(page, ins.returnTotalLine));
  // A4.17: Return with no note first, then with a note. The box can come with text, so empty it.
  await vis(page.getByRole('textbox', { name: /Notes to the student/ })).fill('');
  await ret.click();
  const notSaved = txt(page, 'Not saved: Write at least one note so the student knows what to redo and why.');
  const returnedPill = btn(page, /^Module 4 · PROVE IT.*Returned/);
  await expect(notSaved.or(returnedPill)).toBeVisible({ timeout: 30000 });
  if (await notSaved.isVisible()) {
    await vis(page.getByRole('textbox', { name: /Notes to the student/ })).fill(ins.returnNote);
    await ret.click();
  } else {
    mismatches.push('IN A4.17 empty-note :: Return with an empty note was saved instead of refused with "Not saved: Write at least one note ..."');
  }
  await IN('A4.17', returnedPill, { timeout: 30000 });

  // A4.18: the decided record.
  await openPill(/^Module 4 · PROVE IT/);
  await seeAll(IN, 'A4.18', page, [ins.criticalDecided, 'Official grade: Critical error: automatic zero · Returned', ...ins.zeroBreakdown, 'Critical error:', 'Decided', 'Open redo requests', "Waiting for the student's new attempt. This lab needs an official grade, so it can't be approved here."]);
  await IN('A4.18 notes-sent', txt(page, 'Notes sent to the student'), { timeout: 5000 });

  // A4.19: student progress.
  await control(page, 'Student Progress').click();
  await card().getByRole('button', { name: 'View details' }).click();
  await seeAll(IN, 'A4.19', page, ['Admin override', 'Critical Error - Not Passed', 'Prove It: Independent Ticket']);
  for (const nm of ['Mark complete (override)', 'Remove override', 'Save Progress File']) await soft(shown(page, nm), `IN A4.19 no "${nm}"`).toHaveCount(0);
});

// ---- 3. student: read the return, redo and resubmit ------------------------------------------
test('student: read the return, redo the Prove It and resubmit (ST A4.137-A4.144)', async ({ studentPage: page }) => {
  test.setTimeout(1_200_000);
  const p = A.prove;
  const s = A.student;
  await page.goto(MODULE_URL);
  await useStudentFirstName(page);
  await ST('A4.137', txt(page, /Prove It returned for revision/), { timeout: 30000 });
  await seeAll(ST, 'A4.137', page, ['Returned for revision: Prove It: Independent Ticket', 'See your marked lab', 'Reopen the Prove It, make your changes, then press Resubmit in the simulator. You can resubmit once for each return.', '5 labs · 4 practice complete · 0 passed · 1 returned']);
  await soft(railItem(page, 'Assessment Lab'), 'ST A4.137 rail row Assessment Lab shows Returned').toContainText('Returned');
  await page.getByRole('button', { name: 'See your marked lab' }).or(page.getByRole('link', { name: 'See your marked lab' })).first().click();
  const dialog = page.getByRole('dialog', { name: 'Your marked lab' });
  await ST('A4.138', dialog, { timeout: 30000 });
  await seeAll(ST, 'A4.138', dialog, ['Prove It: Independent Ticket: Returned for revision', s.returnedScoreLine, ...s.markedBreakdown.map((re) => new RegExp(re)), "Your instructor's feedback"]);
  await ST('A4.138 note', txt(dialog, A.instructor.returnNote));
  await btn(dialog, 'Close').click();
  await backLink(page).click();
  await seeAll(ST, 'A4.139', page, ['Returned for Revision', 'Continue Module', '1 of 1 required lab submitted', 'Prove It: Independent Ticket returned for revision.', 'See your marked lab for your instructor’s notes on each section, then open the module to resubmit.', 'Locked']);

  await page.goto(MODULE_URL);
  const prove = await openWindow(page, 'Reopen the Prove It');
  await ST('A4.140', txt(prove, p.ticket), { timeout: 30000 });
  await openTicketTitle(prove, p.ticket);
  await ST('A4.140', btn(prove, 'Resubmit for faculty review'));
  await ST('A4.140', txt(prove, 'Your instructor returned this Prove It. Their notes are on your course page.'));
  await ST('A4.140 technician', txt(prove, assignedTo()));
  // A4.141: the work again.
  await openCards2(prove, p);
  await gotoMachine(prove, GRADED.pc);
  await nav(prove, 'PowerShell').click();
  for (const c of p.commands) await psRun(prove, c);
  await openProps(prove, GRADED.pc, GRADED.printer);
  await control(prove, 'Ports').click();
  await (await prove.getByRole('row').filter({ hasText: p.port }).getByRole('button', { name: 'Use this port' })).click();
  await control(prove, 'Advanced').click();
  await prove.getByRole('row').filter({ hasText: p.driver }).getByRole('button', { name: 'Use this' }).click();
  await ST('A4.141', txt(prove, p.driver));
  await control(prove, 'Printing preferences').click();
  await prove.getByRole('row').filter({ hasText: p.paper }).getByRole('button', { name: 'Use this' }).click();
  await ST('A4.141', txt(prove, p.paper));
  await btn(prove, 'Print queue').click();
  await btn(prove, 'Print test page').click();
  await gotoMachine(prove, 'NS-WH-PC08');
  await btn(prove, /Settings › Printers & scanners/).first().click();
  await (await printerRow(prove, GRADED.printer)).getByRole('button', { name: 'Printer properties' }).click();
  await ST('A4.141', txt(prove, p.port));
  // A4.142: the ticket, correct work.
  await gotoTicket(prove, p.ticket);
  await setProveFields(prove, p.fields);
  await ST('A4.142', txt(prove, new RegExp(p.fields.priority)));
  await diagnosisBox(prove).selectOption({ label: p.diagnosis });
  for (const st of p.steps) await prove.getByRole('checkbox', { name: st }).check();
  await prove.getByRole('radio', { name: p.decision }).check();
  await writeProve(prove, { note: p.note, reply: p.reply });
  await ST('A4.142', txt(prove, 'In Progress'));
  await prove.getByLabel(/^Resolution code/).first().selectOption({ label: p.code });
  await exactBtn(prove, 'Resolve').click();
  await ST('A4.142', txt(prove, new RegExp(`Resolved · ${esc(p.code)}`)));
  await prove.getByRole('button', { name: 'Resubmit for faculty review' }).click();
  await seeAll(ST, 'A4.143', prove, ['Submitted for faculty review', "Your instructor has your work. This page only shows this browser's copy."]);

  await page.bringToFront();
  await page.goto(MODULE_URL);
  await ST('A4.144', txt(page, /Prove It submitted .*, waiting for instructor review/), { timeout: 30000 });
  await soft(page.getByRole('link', { name: 'Reopen the Prove It' }), 'ST A4.144 reopen link is gone').toHaveCount(0);
  await soft(txt(page, 'Returned for revision: Prove It: Independent Ticket'), 'ST A4.144 return notice is gone').toHaveCount(0);
});

// Opens the two cards the key needs; each opened card loses its Open button.
async function openCards2(prove, p) {
  const left = p.evidence.slice();
  for (const title of p.rightOpen) {
    const at = left.indexOf(title);
    await btn(prove, 'Open').nth(at).click();
    left.splice(at, 1);
    if (p.evidenceText[title]) await ST('A4.141', txt(prove, p.evidenceText[title]));
  }
}

// ---- 4. instructor: open the second attempt and Approve it -----------------------------------
test('instructor: review the second Prove It attempt and Approve it (IN A4.21-A4.29)', async ({ instructorPage: page }) => {
  test.setTimeout(900_000);
  const studentId = (loadLogins().STAGING_STUDENT_EMAIL || '').trim();
  const card = () => page.getByRole('article').filter({ hasText: studentId });
  const ins = A.instructor;
  await page.goto(TRACK_URL);
  await control(page, /Lab Attempts/).click();
  await page.getByRole('searchbox', { name: 'Filter by student ID' }).fill(studentId);
  await IN('A4.21', txt(page, '1 under review'));
  await IN('A4.21', btn(page, /^Module 4 · PROVE IT.*Under review/));
  await soft(shown(page, "Waiting for the student's new attempt."), 'IN A4.21 no open redo request').toHaveCount(0);
  const pill = btn(page, /^Module 4 · PROVE IT/);
  if ((await pill.getAttribute('aria-expanded')) !== 'true') await pill.click();
  await seeAll(IN, 'A4.22', page, ['Attempt 2 of 2', 'Earlier attempts (1)']);
  await txt(page, 'Earlier attempts (1)').click();
  await shown(page, /Module 4 · PROVE IT · Attempt 1 of 2/).first().click();
  await seeAll(IN, 'A4.22', page, ['Sent back for redo', ins.criticalDecided]);
  await seeAll(IN, 'A4.23', page, [`Student Analyst Response · ${GRADED.ticket}`, A.prove.note, A.prove.reply, ...A.prove.commands]);
  await soft(shown(page, ins.installedLine), 'IN A4.23 the driver line shows once, so the first attempt\'s list is cleared').toHaveCount(1);
  await IN('A4.24', txt(page, ins.approveAutoLine));
  await seeAll(IN, 'A4.24', page, ['Triage', 'Investigation', 'Diagnosis', 'Action and decision', 'Documentation and communication']);
  await soft(vis(btn(page, 'Approve')), 'IN A4.25 Approve is disabled before writing scores').toBeDisabled();
  await IN('A4.25', txt(page, 'Enter the work note (suggested points: check this) and message to theo (suggested points: check this) scores by hand.'));

  for (const [name, val] of Object.entries(ins.approveWriting)) await points(page, name).fill(val);
  const why = vis(page.getByRole('textbox', { name: /^Justification \(required below full points\)$/ }));
  if (await why.count()) { if (!(await why.first().inputValue())) await why.first().fill(ins.approveWhy); }
  await IN('A4.26', txt(page, "Tick that you have read the student's writing."));
  await soft(vis(btn(page, 'Approve')), 'IN A4.26 Approve stays disabled before the tick').toBeDisabled();
  await vis(page.getByRole('checkbox', { name: /I have read the student's work note and reply to the user in full/ })).check();
  await IN('A4.26', txt(page, ins.approveTotalLine));
  await soft(vis(btn(page, 'Approve')), 'IN A4.26 Approve is enabled').toBeEnabled();

  await vis(page.getByRole('textbox', { name: /Notes to the student/ })).fill(ins.approveNote);
  await vis(btn(page, 'Approve')).click();
  await IN('A4.27', txt(page, `Current decision: Approved ${ins.approvedScore}`), { timeout: 30000 });
  await seeAll(IN, 'A4.27', page, [`Official grade: ${ins.approvedScore} · Approved`, ...ins.approvedCompetency, ins.approvedDocLine]);

  const again = page.getByText('Return for another attempt').filter({ visible: true }).first();
  await again.click();
  await seeAll(IN, 'A4.28', page, ['Use this if the approval was a mistake. The module stops counting as complete and the student gets one new attempt. Hours already awarded don\'t change.', 'Why you are correcting this decision (kept in the record)', 'Note to the student (required)']);
  await again.click();

  await control(page, 'Student Progress').click();
  await card().getByRole('button', { name: 'View details' }).click();
  await IN('A4.29', txt(page, /^Pass$/));
  for (const nm of ['Mark complete (override)', 'Remove override']) await soft(shown(page, nm), `IN A4.29 no "${nm}"`).toHaveCount(0);
});

// ---- 5. student: read the pass, Module 5 opens, downloads ------------------------------------
test('student: read the pass, see Module 5 open and download the records (ST A4.146-A4.151)', async ({ studentPage: page }) => {
  test.setTimeout(600_000);
  const s = A.student;
  await page.goto(MODULE_URL);
  await ST('A4.146', txt(page, s.passedStatus), { timeout: 30000 });
  await seeAll(ST, 'A4.146', page, ['See your score and feedback', '5 labs · 4 practice complete · 1 passed', 'Passed', s.passedProgress]);
  await soft(railItem(page, 'Assessment Lab'), 'ST A4.146 rail row Assessment Lab shows Passed').toContainText('Passed');
  await page.getByRole('button', { name: 'See your score and feedback' }).or(page.getByRole('link', { name: 'See your score and feedback' })).first().click();
  const dialog = page.getByRole('dialog', { name: 'Your marked lab' });
  await ST('A4.147', dialog, { timeout: 30000 });
  await seeAll(ST, 'A4.147', dialog, ['Prove It: Independent Ticket: Passed', s.passedScoreLine, ...s.passedLines, "Your instructor's feedback", A.instructor.approveNote]);
  await btn(dialog, 'Close').click();
  await backLink(page).click();
  await seeAll(ST, 'A4.148', page, ['Passed', 'Prove It: Independent Ticket passed.', 'You passed this module. Open it to review your work.', 'Review Module', s.moduleProgress]);
  await ST('A4.148', page.getByRole('status', { name: /Module Passed: all required labs passed and reviewed by your instructor/ }).first());

  await seeAll(ST, 'A4.149', page, ['Week 3 — Windows Client & Software', 'Windows Operating System Support']);
  const moduleLinks = page.getByRole('link', { name: /^(Start|Continue|Review) Module$/ });
  const hrefs = await moduleLinks.evaluateAll((els) => els.map((el) => el.getAttribute('href')));
  const at5 = hrefs.findIndex((h) => /\/module\/5$/.test(h));
  expect(at5, 'ST A4.149 Module 5 has an unlocked module link').toBeGreaterThanOrEqual(0);
  const nextModuleLink = moduleLinks.nth(at5);
  await expect(nextModuleLink, 'ST A4.149 Module 5 action for this project').toHaveText(chained() ? 'Continue Module' : 'Start Module');
  await soft(nextModuleLink, OPEN_MODULE_5_ACTION).toHaveText('Start Module');

  await page.getByLabel('Open program downloads').click();
  await seeAll(ST, 'A4.150', page, ['Transcript (PDF)', 'Evidence Report (PDF)', 'Progress Data (JSON)']);
  const downloads = [
    ['A4.150', 'Transcript (PDF)', /^transcript-.+\.pdf$/],
    ['A4.151', 'Evidence Report (PDF)', /^evidence-record-.+\.pdf$/]
  ];
  for (const [id, label, pattern] of downloads) {
    if (!(await txt(page, label).isVisible())) await page.getByLabel('Open program downloads').click();
    const [file] = await Promise.all([page.waitForEvent('download'), txt(page, label).click()]);
    await soft(file.suggestedFilename(), `ST ${id} download-name :: download file name`).toMatch(pattern);
    await soft(await file.failure(), `ST ${id} download-done :: download finished without an error`).toBeNull();
  }
});

// ---- result: the steps that differ from the QA docs --------------------------------------------
// Portal differences found on staging, one per QA step. The last test passes only when the run
// finds exactly these: a new difference fails it, and so does a listed one that went away.
// A check is named by its step and its order in that step ("ST A4.92 :: check 2").
const RAIL_NAMES = 'The left rail names all four Practice It rows "Guided Lab", not the lab names the QA doc lists.';
const NO_NOTE = 'Return with the notes box empty is saved (same cause as IN A3.16: a competency justification counts as a note), so the refusal "Write at least one note ..." cannot show.';
const SCORE_67 = 'The second attempt\'s automatic score and final grade are lower than the QA doc says: the system sheet applies two deductions that the attempt\'s own action list does not show. Not confirmed whether they carry over from the first attempt.';
const FOLLOWS_SCORE = 'Follows from the second attempt\'s lower score (see IN A4.24).';
const RETURNED_TEXT = 'The returned lab is named "Critical Error - Not Passed" with "returned for revision" after it, not the wording the QA doc gives.';
const KNOWN_PORTAL_DIFFERENCES = {
  'ST A4.07 :: check 4': RAIL_NAMES,
  'ST A4.07 :: check 5': RAIL_NAMES,
  'ST A4.08 :: check 1': 'The locked-lab line reads "Guided Lab first. Go to Guided Lab", not a line naming the lab to finish first.',
  'ST A4.31 both readings of Lesson 4.3 keep their Done state after a reload': 'Only one "Done ·" line shows for Lesson 4.3 after a reload, not two. Not investigated: the check may be too strict.',
  'ST A4.52 rail row Foundation lessons shows Complete': 'After the Foundation lessons are done their rail row gets no tick (the A+ check row does).',
  'ST A4.61 wrong-network :: check 1': 'After the wrong network mode is chosen the coach shows no callout naming it; the button only reads "<mode> chosen". Pressing Create then builds the VM and removes the mode buttons.',
  'ST A4.77 resolve-refused :: check 1': 'A refused Resolve reads "Choose a resolution code before you resolve this ticket.", not "Before you resolve this ticket, <what is missing>".',
  'ST A4.90 resolve-refused :: check 1': 'A refused Resolve reads "Choose a resolution code before you resolve this ticket.", not "Before you resolve this ticket, <what is missing>".',
  'ST A4.92 :: check 2': 'The practice queue shows INC numbers, not the HD numbers in the QA doc (same cause as ST A3.83).',
  'ST A4.92 :: check 3': 'The practice queue shows INC numbers, not the HD numbers in the QA doc (same cause as ST A3.83).',
  'ST A4.92 :: check 4': 'The practice queue shows INC numbers, not the HD numbers in the QA doc (same cause as ST A3.83).',
  'ST A4.92 :: check 5': 'The practice queue shows INC numbers, not the HD numbers in the QA doc (same cause as ST A3.83).',
  'ST A4.95 :: check 2': 'The display list after Detect counts the built-in display first, so the second monitor has a different number from the one in the QA doc.',
  'ST A4.99 wrong-comment :: check 1': 'After a comment that promises a time, "Check my work" does not show the line about a swap time not being the technician\'s to promise.',
  'ST A4.114 technician :: check 1': 'The ticket\'s Assigned technician shows only "Test Account" (the synthetic account\'s last name), not first and last name.',
  'ST A4.140 technician :: check 1': 'The ticket\'s Assigned technician shows only "Test Account" (the synthetic account\'s last name), not first and last name.',
  'IN A4.08 :: check 4': 'The Lab 4.1 sheet sections have no "Instructor guidance" box (same cause as IN A3.06).',
  'IN A4.17 empty-note :: Return with an empty note was saved instead of refused with "Not saved: Write at least one note ..."': NO_NOTE,
  'IN A4.18 notes-sent :: check 1': 'Follows from IN A4.17: the empty-note Return has no typed note, so the decided record has no "Notes sent to the student" block.',
  'ST A4.137 :: check 1': RETURNED_TEXT,
  'ST A4.137 :: check 2': RETURNED_TEXT,
  'ST A4.138 :: check 2': RETURNED_TEXT,
  'ST A4.138 :: check 3': 'The marked-lab window for a returned lab shows each section\'s feedback as text with no points and no score line.',
  'ST A4.138 :: check 4': 'The marked-lab window for a returned lab shows each section\'s feedback as text with no points and no score line.',
  'ST A4.138 :: check 5': 'The marked-lab window for a returned lab shows each section\'s feedback as text with no points and no score line.',
  'ST A4.138 :: check 6': 'The marked-lab window for a returned lab shows each section\'s feedback as text with no points and no score line.',
  'ST A4.138 note :: check 1': 'Follows from IN A4.17: the student\'s marked-lab window cannot show an instructor note that the portal let the instructor skip.',
  'ST A4.139 :: check 3': 'The program card for a returned lab reads "0 of 1 required lab submitted", not "1 of 1".',
  'ST A4.139 :: check 4': RETURNED_TEXT,
  'IN A4.24 :: check 1': SCORE_67,
  'IN A4.26 :: check 2': SCORE_67,
  'IN A4.27 :: check 1': SCORE_67,
  'IN A4.27 :: check 2': SCORE_67,
  'IN A4.27 :: check 6': SCORE_67,
  'ST A4.146 :: check 1': FOLLOWS_SCORE,
  'ST A4.146 :: check 5': 'After the pass the module progress is lower than the QA doc says.',
  'ST A4.147 :: check 3': FOLLOWS_SCORE,
  'ST A4.147 :: check 7': FOLLOWS_SCORE
};
const CHAIN_PORTAL_DIFFERENCES = {
  [OPEN_MODULE_4_ACTION]: 'The Module 4 card shows "Continue Module" after the Module 3 journey opens it.',
  [OPEN_MODULE_5_ACTION]: 'After Module 4 passes in the full chain, the Module 5 card shows "Continue Module".'
};

test('the steps that differ from the QA docs are exactly the known portal differences', async () => {
  // Every test of the chain must have run and passed, in order, in one run of the chain.
  const saved = readStore(mismatchFile(test.info().project.name));
  const entries = CHAIN.map((prefix) => saved[Object.keys(saved).find((t) => t.startsWith(prefix))]);
  const problems = CHAIN.filter((prefix, i) => !entries[i] || entries[i].status !== 'passed' || (i > 0 && entries[i - 1] && entries[i].at < entries[i - 1].at));
  expect(problems, 'These tests have no passed result in this run of the chain, in order: run them first').toEqual([]);
  const found = {};
  for (const e of entries) for (const id of e.items) found[id] = true;
  const expected = chained() ? { ...KNOWN_PORTAL_DIFFERENCES, ...CHAIN_PORTAL_DIFFERENCES } : KNOWN_PORTAL_DIFFERENCES;
  const known = Object.keys(expected);
  const added = Object.keys(found).filter((id) => !known.includes(id));
  const gone = known.filter((id) => !found[id]);
  const detail = [
    ...added.map((id) => `NEW difference ${id}`),
    ...gone.map((id) => `GONE ${id}: it now matches the QA doc, so update the known differences (${expected[id]})`)
  ].join('\n');
  expect(added.length + gone.length, detail).toBe(0);
});
