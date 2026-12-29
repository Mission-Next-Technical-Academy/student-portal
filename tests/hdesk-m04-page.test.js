// Help Desk Module 4 (key its-02) course page, portal/it-support-module-02.js,
// on the shared Help Desk Learn It engine (it-support-learn-engine.js), as
// Modules 2 and 5:
//
//   - The catalogue: the four filed lessons unchanged; Lab 4.20 25 min and
//     Lab 4.21 15 min and a 20-minute Prove It, all ITHD-101.4; the two VM labs
//     stay 90 + 90 under ITHD-101.3. 480 + 180 = 660 minutes in all.
//   - Module Home: shown as Module 4 in week 2; five lessons (4.1 to 4.5) from
//     four filed lesson keys, three Knowledge Checks (4.6 to 4.8), four labs
//     (4.9 to 4.12) and the Prove It (4.13); counts from the step list; no
//     minutes. The lessons show the commands table, four diagrams and the
//     cloud card sort; no "Module 2", "VirtualBox install", "D28" or "Oracle".
//   - The diagrams fit their boxes at the engine's text sizes.
//   - The three Knowledge Checks (4.6, 4.7, 4.8, each its own screen): no
//     feedback until Submit; each passes at 70% (3 of 4, 6 of 8, 5 of 7) and
//     saves "complete" once confirmed; a lower retake, or an older saved pass,
//     keeps the pass; a failed save keeps the results.
//   - The card sort in Lesson 4.1 saves "complete", never a pick.
//   - The Prove It instructions screen (4.13) opens the simulator shift
//     (?prove=its-02) and starts nothing by being drawn.
//   - The lab cards (4.9 to 4.12) and the instructor sheets use the new numbers.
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
// Read questions and choices in their written order: a random source of
// 0.999999 keeps every shuffle in that order (hdesk-learn-engine.test.js
// tests the shuffle).
run('HdeskLearn.random = () => 0.999999');
run("var M4 = HdeskLearn.get('its-02')");
ctx.render = () => {};
let signedIn = null;
ctx.currentUser = async () => signedIn;

const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const page = () => run(`MODULE_LABS['it-support/4']`);
const copy = (value) => JSON.parse(JSON.stringify(value));
const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const STATE_ID = 'its02-lab-state-v1';
const LAB41 = 'lab-its-02-vm-build';
const LAB42 = 'lab-its-02-vm-snapshot-server';
const LAB43 = 'lab-its-02-device-manager';
const LAB44 = 'lab-its-02-print-spooler';
const PROVE = 'lab-its-02-prove-it';

function hdUser(attempts = {}, name = 'm04page') {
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
  run('M4.loadedFor = null; M4.screen = null; M4.player = null; M4.ui = {}');
  signedIn = user;
}
const inserts = () => ctx.supabaseCalls.filter((c) => c.table === 'lab_attempts' && c.op === 'insert');
async function quiet(fn) {
  const original = ctx.console.error;
  ctx.console.error = () => {};
  try { return await fn(); } finally { ctx.console.error = original; }
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
const flushSaves = async () => { LabRuntime.flushAllCaseStateWrites(); await settle(); };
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
const submitted = (at = '2026-12-17T15:00:00Z') => ({ completedAt: at, reviewedAt: null, redoRequested: false, supersededAt: null });
// A screen as the student sees it: a check ('build', 'hardware', 'aplus') or the Prove It ('prove').
function onScreen(user, name) {
  page().view(user, HD);
  run(`M4.screen = '${name}'`);
  const html = page().view(user, HD);
  run('M4.screen = null');
  return html;
}
// Every lesson page, drawn in turn with every part open, so all the text the clicks show is there.
function allPages() {
  const open = {
    types: ['0', '1'], whyuse: ['0', '1', '2', '3', '4'], share: ['0', '1', '2'], cloud: ['0', '1', '2'], modes: ['0', '1', '2', '3'],
    display: ['0', '1', '2', '3'], camera: '3', battery: '3', memory: ['0', '1', '2', '3', '4', '5'], raid: ['0', '1', '2', '3', '4'],
    panels: ['0', '1', '2'], replace: '5', symptoms: ['0', '1', '2', '3', '4', '5', '6'], 'symptoms-current': '1', printers: ['0', '1', '2'],
  };
  run(`M4.ui = ${JSON.stringify(open)}`);
  const html = ['1', '1b', '2', '2b', '3', '4', '5', '6', '7', '8', '9', '10'].flatMap((reading) => run(`ITS02_PLAYER['${reading}']`).map((_, i) => {
    run(`M4.player = { reading: ${isNaN(reading) ? JSON.stringify(reading) : reading}, page: ${i} }`);
    return run('M4.playerHtml')(HD);
  })).join('');
  run('M4.player = null; M4.ui = {}');
  return html;
}
// Answers every question (one choice each) and submits.
function sitCheck(id, choices) {
  const act = run('M4.checkAction');
  act('start', id);
  choices.forEach((choice, i) => { run('M4.checkChoose')(choice, id); act(i < choices.length - 1 ? 'next' : 'submit', id); });
}
const resultCards = (html) => html.split('<li class="hdl-result ').slice(1).map((card) => card.slice(0, card.indexOf('</li>')));

/* ------------------------------------------------------------ catalogue */

function testCatalogue() {
  const m = HD.modules['its-02'];
  assert.deepEqual([m.number, m.week, m.durationMinutes, m.creditMinutes, m.lessons, m.labs], [4, 2, 660, 660, 4, 5]);
  assert.equal(m.title, 'Building Your Lab Environment & Supporting Hardware, Devices & Peripherals', 'the filed title');
  assert.deepEqual(copy(m.curriculumItems.map((item) => [item.key, item.title, item.durationMinutes, item.parentAllocations.map((a) => `${a.code}=${a.minutes}`).join()])), [
    ['its-02-lesson-01', 'Virtualization Fundamentals & Building Your First VM', 150, 'ITHD-101.3=150'],
    ['its-02-lesson-02', 'VM Snapshots, Recovery & Building a Server Environment', 150, 'ITHD-101.3=150'],
    ['its-02-lesson-03', 'Windows Device & Storage Management', 60, 'ITHD-101.4=60'],
    ['its-02-lesson-04', 'Printer & Peripheral Triage', 60, 'ITHD-101.4=60'],
  ], 'the filed lesson keys, titles, minutes and parent courses');
  const labs = copy(run('LABS').filter((l) => l.module === 'its-02'));
  assert.deepEqual(labs.map((l) => [l.key, l.instructionalMinutes, l.parentAllocations.map((a) => `${a.code}=${a.minutes}`).join()]), [
    [LAB41, 90, 'ITHD-101.3=90'],
    [LAB42, 90, 'ITHD-101.3=90'],
    [LAB43, 25, 'ITHD-101.4=25'],
    [LAB44, 15, 'ITHD-101.4=15'],
    [PROVE, 20, 'ITHD-101.4=20'],
  ]);
  assert.deepEqual(labs.map((l) => l.title), [
    'Build Your Windows Client VM',
    'Snapshot, Recover & Connect Client to Server',
    'Lab 4.20 · Guided Lab: printers and peripherals',
    'Lab 4.21 · Practice tickets (not graded)',
    'Module 4 · Prove It: Independent Ticket',
  ], 'the two VM labs keep their filed titles; the others carry their step numbers');
  assert.deepEqual(labs.map((l) => l.phase || null), ['practice', 'practice', 'practice', 'practice', null]);
  const byParent = {};
  m.curriculumItems.concat(labs).forEach((item) => item.parentAllocations.forEach((a) => { byParent[a.code] = (byParent[a.code] || 0) + a.minutes; }));
  assert.deepEqual(byParent, { 'ITHD-101.3': 480, 'ITHD-101.4': 180 }, 'filed minutes per parent course unchanged');
  assert.doesNotMatch(JSON.stringify(labs), /HD-2106|HD-2112/, 'no lab text names the old tickets');
}

/* ----------------------------------------------------------------- page */

function testPageContent() {
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  assert.match(html, /class="hdl-shell its02-shell"/);
  assert.match(html, /Module 4 · 11 Hours · Week 2/, 'the header shows Module 4, 660 minutes, week 2');
  assert.ok(html.includes(esc(run('ITS02_OBJECTIVE'))), 'the header shows the weekly objective');
  assert.doesNotMatch(html, /its01-lesson"|data-its-reading-action|munified-nav|its01-hero|data-its02-(check|cardsort|lesson|answer|reset)/, 'the old lesson cards, rail, hero and in-page checks are gone');
  assert.doesNotMatch(html, /id="its02-prove-it"|id="its02-checks"|\?prove=/, 'Home has no Prove It or check section: they open as screens');
  const shown = words(html);
  // No old number, no plan label and nothing that sends a student to install
  // software on their own computer.
  assert.doesNotMatch(shown, /Module 0?2\b|\bD28\b|Oracle|install VirtualBox|VirtualBox install|your computer’s memory/i);
  const m = HD.modules['its-02'];
  const catalogue = `${m.summary} ${m.skills.join(' ')} ${m.curriculumItems.map((i) => `${i.objective} ${i.learn} ${i.practice} ${i.prove}`).join(' ')} ${run('LABS').filter((l) => l.module === 'its-02').map((l) => `${l.title} ${l.objective} ${l.description}`).join(' ')}`;
  assert.doesNotMatch(catalogue, /Module 0?2\b|\bD28\b|Oracle|VirtualBox/);
  // Said once, in plain words: the VM is simulated, not real Windows.
  assert.equal((shown.match(/isn’t a real Windows installation/g) || []).length, 1, 'one plain line that the VM is simulated');

  // Every page together is the reading text a student can see
  // (hdesk-m04-player.test.js checks the block coverage).
  const all = allPages();
  assert.doesNotMatch(words(all), /Reading \d|Module 0?2\b|\bD28\b|Oracle|install VirtualBox|VirtualBox install/i, 'students see Lesson N.M, never Reading N');
  assert.equal((all.match(/<figure /g) || []).length, 4, 'four diagrams');
  ['One real computer, many virtual ones', 'Network modes: who can a VM talk to?', 'Everything on the dock is dead? Start where the power comes in', 'Where a print job travels, and the order to fix it'].forEach((title) => {
    assert.equal((all.match(new RegExp(`role="img" aria-label="${esc(title).replace(/[?+]/g, '\\$&')}"`, 'g')) || []).length, 2, `${title}: a wide and a narrow drawing`);
  });
  Object.values(run('ITS02_DIAGRAMS')).filter((d) => d.caption).forEach((d) => assert.equal(all.split(esc(d.caption)).length - 1, 1, `a diagram caption shows once: ${d.caption}`));
  // Lesson 4.2: "Your First Commands", then the commands table, as written.
  const order = ['Your First Commands', '<caption>The commands Module 4 uses</caption>'].map((s) => all.indexOf(s));
  assert.ok(order[0] > 0 && order[0] < order[1], 'Your First Commands, then the table');
  ['ping 10.0.5.10', 'Get-Service Spooler', 'Get-PrintJob -PrinterName NS-HR-MFP01', 'Stop-Service Spooler', 'Start-Service Spooler', 'Get-Printer -Name NS-HR-LABEL01 | Format-List Name, PortName, DriverName', 'Test-NetConnection 10.20.70.20 -Port 9100']
    .forEach((cmd) => assert.ok(all.includes(`<code class="hdl-code">${esc(cmd)}</code>`), `the table shows ${cmd} as a command`));
  assert.ok(all.includes(esc('Commands are a job skill, and A+ Core 2 tests them. You type its Windows commands in Module 5. Core 1 tests what commands reveal (ports, drivers, connectivity), not the commands themselves.')));
  assert.ok(all.includes('<strong>Power off, don’t charge</strong>'), 'the symptoms table keeps its bold text');
  assert.doesNotMatch(words(all), /`/, 'no stray backticks');
  // The card sort sits in Lesson 4.1; the checks are their own screens.
  assert.ok(all.includes('Cloud models card sort'));
  assert.doesNotMatch(all, /data-its02-check|data-its02-cardsort/);
  // The A+ line.
  assert.ok(html.includes('A+ Core 1 (220-1201): 1.1, 1.2, 3.1, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 4.1, 4.2, 5.4, 5.6'));
  // The file the curriculum check reads: four lessons with the filed titles
  // and page minutes (lesson plus lab).
  const source = fs.readFileSync(path.join(ROOT, 'portal/it-support-module-02.js'), 'utf8');
  // The older upload boxes (shown only to a student who already uploaded) describe the simulated VM, not VirtualBox.
  assert.doesNotMatch([...source.matchAll(/hint: '((?:[^'\\]|\\.)*)'/g)].map((x) => x[1]).join(' '), /VirtualBox/, 'no evidence hint names VirtualBox');
  const pairs = [...source.matchAll(/title:\s*'((?:[^'\\]|\\.)*)',\s*minutes:\s*(\d+)/g)].map((x) => [x[1].replace(/\\'/g, "'"), Number(x[2])]);
  assert.deepEqual(pairs, [
    ['Virtualization Fundamentals & Building Your First VM', 240], ['VM Snapshots, Recovery & Building a Server Environment', 240],
    ['Windows Device & Storage Management', 90], ['Printer & Peripheral Triage', 90],
  ]);
}

// No diagram line is wider than the box it sits in (0.56 em a character, the
// estimate the drawing code wraps with) at the engine's sizes for that
// layout, and nothing falls below the drawing.
function testDiagramsFit() {
  const DG = copy(run('HdeskLearn.DG'));
  for (const key of ['cloud', 'modes', 'dock', 'print']) {
    for (const layout of ['wide', 'narrow']) {
      const svg = run(`ITS02_DIAGRAM_DRAW.${key}('${layout}')`);
      const [, w, h] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
      assert.doesNotMatch(svg, /NaN|undefined/, `${key} ${layout}: every number and word is drawn`);
      // Wide draws about 1:1 at 1,280 px: no wider than Module 2's widest diagram.
      if (layout === 'wide') assert.ok(Number(w) <= 780, `${key} wide: ${w} units wide`);
      else assert.equal(Number(w), 320, `${key} narrow: 320 units wide`);
      const boxes = [...svg.matchAll(/<rect class="its01-dg-box[^"]*" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)].map((m) => m.slice(1).map(Number));
      for (const m of svg.matchAll(/<text class="([^"]+)" x="([\d.]+)" y="([\d.]+)"([^>]*)>([^<]*)</g)) {
        if (m[4].includes('middle') || m[1] === 'its01-dg-num-text') continue;
        const size = m[1] === 'its01-dg-title' ? DG[layout].title : DG[layout].text;
        const [x, y] = [Number(m[2]), Number(m[3])];
        const right = x + m[5].replace(/&[a-z#0-9]+;/g, 'x').length * size * 0.56;
        assert.ok(right <= Number(w) + 1, `${key} ${layout}: "${m[5]}" fits across`);
        assert.ok(y <= Number(h), `${key} ${layout}: "${m[5]}" fits down`);
        // Text inside a box stays inside that box.
        const box = boxes.find(([bx, by, bw, bh]) => x >= bx && x <= bx + bw && y > by && y <= by + bh);
        if (box) assert.ok(right <= box[0] + box[2] + 1, `${key} ${layout}: "${m[5]}" fits its box`);
      }
      for (const m of svg.matchAll(/<rect class="[^"]+" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)) {
        assert.ok(Number(m[1]) + Number(m[3]) <= Number(w) + 1 && Number(m[2]) + Number(m[4]) <= Number(h) + 1, `${key} ${layout}: every box fits`);
      }
    }
  }
  ['wide', 'narrow'].forEach((layout) => assert.match(run(`ITS02_DIAGRAM_DRAW.dock('${layout}')`), /its02-dg-warn/, `dock ${layout}: the red strip`));
  // The words a screen reader hears include each panel's and step's words.
  const modes = run(`its02DiagramWords('modes')`);
  ['NAT: the VM reaches the internet through the host', 'Internal: VMs talk only to each other'].forEach((s) => assert.ok(modes.includes(s)));
  assert.ok(run(`its02DiagramWords('dock')`).includes('Never charge it or press on it.'));
  assert.ok(run(`its02DiagramWords('print')`).includes('step 3: Untick Use Printer Offline'));
}

function testLabCards() {
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  // Each launch link asks the simulator for the Module 4 parts.
  const launch = (coach) => new RegExp(`\\?coach=${coach}&amp;restart=1&amp;student=[^"]*&amp;parts=2`);
  assert.match(section(html, 'its02-lab-2-1'), launch('hd-m02-vm'), 'Lab 4.18 launches the hd-m02-vm coach');
  assert.match(section(html, 'its02-lab-2-1'), /Lab 4\.18 · Guided Lab: build a Windows client VM \(checked, not graded\)/);
  assert.match(section(html, 'its02-lab-2-2'), launch('hd-m02-server'), 'Lab 4.19 launches the hd-m02-server coach');
  assert.match(section(html, 'its02-lab-2-2'), /Lab 4\.19 · Guided Lab: snapshot, server and a virtual desktop \(checked, not graded\)/);
  assert.match(section(html, 'its02-lab-2-3'), launch('hd-m02'), 'Lab 4.20 launches the hd-m02 coach');
  assert.match(section(html, 'its02-lab-2-3'), /Lab 4\.20 · Guided Lab: printers and peripherals/);
  assert.match(section(html, 'its02-lab-2-3'), /Feedback only, no score/);
  const practice = section(html, 'its02-lab-2-4');
  assert.match(practice, /\?practice=its-02&amp;student=[^"]*&amp;parts=2/, 'Lab 4.21 opens practice set its-02');
  assert.match(practice, /Lab 4\.21 · Practice tickets/);
  assert.match(practice, /Practice: not graded/);
  assert.doesNotMatch(html, /Lab 4\.([1-9]|1[0-2])\b/, 'no old lab number on the page');
  assert.doesNotMatch(html, /Your progress:|Guided labs|Lab progress/, 'one lab count only: from the step list');
}

/* ----------------------------------------------------------------- home */

function testHome() {
  const user = hdUser();
  fresh(user);
  let html = page().view(user, HD);
  // The counts come from the step list, not typed numbers.
  const steps = copy(run('ITS02_STEPS'));
  assert.deepEqual(steps.map((s) => s.num), Array.from({ length: 22 }, (_, i) => `4.${i + 1}`));
  assert.equal(steps.filter((s) => s.reading !== undefined).length, 12, 'twelve lessons');
  assert.equal(steps.filter((s) => s.check !== undefined).length, 5, 'five checks');
  const count = (name) => steps.filter((s) => s.section === name).length;
  assert.deepEqual([count('learn'), count('practice'), count('prove')], [17, 4, 1]);
  assert.match(html, new RegExp(`0/${count('learn')} Done[\\s\\S]*0/${count('practice')} Done[\\s\\S]*0/${count('prove')} Passed`), 'the header boxes count Learn It, Practice It and Prove It');
  assert.match(html, /0 of 22 steps done/);
  assert.doesNotMatch(html, /about \d+ minutes|hours? left|minutes left/, 'no row shows minutes');
  assert.ok(steps.every((s) => s.about === undefined));
  assert.equal(homeRow(html, 'its02-reading-1').look, 'next');
  steps.filter((s) => s.section === 'learn').slice(1).forEach((s) => assert.equal(homeRow(html, s.target).look, 'todo', s.target));
  [['its02-reading-1b', /4\.2 · Before You Build/], ['its02-reading-2b', /4\.4 · Inside the Computer/], ['its02-reading-4', /4\.6 · Virtual Machines and the Cloud/],
    ['its02-reading-10', /4\.12 · Printers: Setup, Care and Symptoms/], ['its02-check-build', /4\.13 · Knowledge Check: Virtual Machines/], ['its02-check-hardware', /4\.14 · Knowledge Check: Hardware/],
    ['its02-check-aplus', /4\.15 · A\+ Check: Core 1 Review/], ['its02-check-aplus-setup', /4\.16 · A\+ Check: Operating System Setup and Safety/],
    ['its02-check-aplus-hardware', /4\.17 · A\+ Check: Hardware and Printers/], ['its02-lab-2-1', /4\.18 · Guided Lab/], ['its02-lab-2-3', /4\.20 · Guided Lab/],
    ['its02-lab-2-4', /4\.21 · Practice Tickets/], ['its02-prove-it', /4\.22 · Assessment Lab/]]
    .forEach(([target, text]) => assert.match(homeRow(html, target).text, text, target));

  // Each reading's done mark counts on its own: 4.3 and 4.4 share a filed lesson, not a mark.
  const state = run('itsReadingsState')(user, 'its-02');
  LabRuntime.saveCaseState('its-02-readings-v1', 'its-02', user, { ...state, readings: { 'its-02-reading-1': '2026-12-17T12:00:00Z', 'its-02-reading-1b': '2026-12-17T12:10:00Z', 'its-02-reading-2b': '2026-12-17T12:30:00Z' } });
  html = page().view(user, HD);
  assert.deepEqual(['its02-reading-1', 'its02-reading-1b', 'its02-reading-2', 'its02-reading-2b', 'its02-reading-3'].map((target) => homeRow(html, target).look), ['done', 'done', 'next', 'done', 'todo']);
  assert.match(html, /3\/17 Done/);

  // Prove It: waiting is not passed; returned shows Returned; only an approval passes.
  const proveRow = (attempt) => {
    const u = hdUser({ [PROVE]: attempt });
    fresh(u);
    const view = page().view(u, HD);
    return { view, row: homeRow(view, 'its02-prove-it') };
  };
  assert.match(proveRow(submitted()).row.text, /In Review/);
  assert.match(proveRow(submitted()).view, /0\/1 Passed/);
  assert.match(proveRow({ ...submitted(), reviewedAt: '2026-12-18T15:00:00Z', redoRequested: true }).row.text, /Returned/);
  assert.match(proveRow({ ...submitted(), reviewedAt: '2026-12-18T15:00:00Z' }).view, /1\/1 Passed/);
  // The Prove It waits for all four labs (owner decision, 2026-12-26).
  const lockedRow = homeRow(page().view(hdUser(), HD), 'its02-prove-it');
  assert.equal(lockedRow.look, 'locked');
  assert.match(lockedRow.text, /Finish Lab 4\.18, Lab 4\.19, Lab 4\.20, and Lab 4\.21 to unlock your Prove It\./);
}

/* ------------------------------------------------------ Prove It screen */

function testProveScreen() {
  // The Prove It opens once all four labs are submitted (2026-12-26).
  const user = hdUser({ [LAB41]: submitted(), [LAB42]: submitted(), [LAB43]: submitted(), [LAB44]: submitted() });
  fresh(user);
  const html = onScreen(user, 'prove');
  const card = section(html, 'its02-prove-it');
  assert.match(html, /<li><a href="#\/program\/it-support\/module\/4">Module 4<\/a><\/li>\s*<li><span aria-current="page">4\.22<\/span>/, 'breadcrumb … › Module 4 › 4.22');
  assert.match(card, /Prove It · Graded by Your Instructor/);
  assert.match(card, />Module 4 · Prove It: Independent Ticket<\/h1>/);
  assert.ok(card.includes(esc(run('ITS02_PROVE_SUMMARY'))), 'the old Prove It card text, word for word');
  ['Before You Start', 'Work alone. Don’t put any course content into an AI tool.',
    'There are no hints and no right/wrong feedback while you work.', 'Your instructor reviews your work and sets your grade.',
    'Once you submit, Module 5 opens, even before it’s graded.', 'If your result is under 70%, your instructor will ask you to review and redo it.'].forEach((text) => assert.ok(card.includes(esc(text)), `the card shows ${text}`));
  assert.equal(HD.modules['its-03'].number, 5);
  assert.deepEqual(copy(run('moduleRequiredLabKeys')(HD, 'its-02', hdUser())), [PROVE]);
  // Start opens the simulator exactly as before; Not Yet goes back to Module Home.
  assert.match(card, /<a class="hdl-continue" data-hdl-prove-launch href="[^"]*\?prove=its-02&amp;student=[^"]*" target="_blank" rel="opener">[\s\S]*?Start Prove It<\/a>/);
  assert.match(card, /<a class="hdl-back" href="#\/program\/it-support\/module\/4">Not Yet<\/a>/);
  assert.match(card, /Press Submit in the simulator when you finish the ticket\./);
  // Drawing the screen starts nothing.
  assert.equal(inserts().length, 0);
  // The old guided-lab line is gone: the open screen offers Start.
  assert.match(card, /Start Prove It/);
  assert.doesNotMatch(card, /the guided lab, first/);
  // Submitted: nothing left to open.
  const proved = hdUser({ [PROVE]: submitted() });
  fresh(proved);
  const sent = section(onScreen(proved, 'prove'), 'its02-prove-it');
  assert.doesNotMatch(sent, /\?prove=|Before You Start|Not Yet/, 'a submitted Prove It opens nothing');
  assert.match(sent, /waiting for instructor review/);
  // Returned: Reopen, and the redo notice.
  const back = hdUser({ [PROVE]: { ...submitted(), reviewedAt: '2026-12-18T15:00:00Z', redoRequested: true } });
  fresh(back);
  const returned = section(onScreen(back, 'prove'), 'its02-prove-it');
  assert.match(returned, /\?prove=its-02[\s\S]*Reopen the Prove It/);
  assert.match(returned, /Returned for revision/);
}

/* ---------------------------------------------------------- checks 4.13-4.17 */

// id: [step number, questions, title, the Home row's target]
const CHECKS = {
  build: ['4.13', 4, 'Knowledge Check: Virtual Machines', 'its02-check-build'],
  hardware: ['4.14', 8, 'Knowledge Check: Hardware', 'its02-check-hardware'],
  aplus: ['4.15', 12, 'A+ Check: Core 1 Review', 'its02-check-aplus'],
  aplusSetup: ['4.16', 12, 'A+ Check: Operating System Setup and Safety', 'its02-check-aplus-setup'],
  aplusHardware: ['4.17', 12, 'A+ Check: Hardware and Printers', 'its02-check-aplus-hardware'],
};

function testKnowledgeCheckData() {
  const checks = copy(run('ITS02_CHECKS'));
  assert.equal(run('ITS02_CHECK_PASS_TENTHS'), 7, 'the pass mark is 70%');
  Object.entries(CHECKS).forEach(([id, [, total, title]]) => {
    const check = checks[id];
    assert.equal(check.title, title);
    assert.equal(check.intro, undefined, `${id}: the old intro is gone`);
    assert.equal(check.questions.length, total);
    check.questions.forEach((q, i) => {
      assert.equal(q.choices.length, 4, `${id} ${i + 1}: four choices`);
      assert.equal(q.ifWrong[q.answer], null, `${id} ${i + 1}: no If wrong line on the answer`);
      q.choices.forEach((_, c) => { if (c !== q.answer) assert.ok(q.ifWrong[c], `${id} ${i + 1} choice ${c}: an If wrong line`); });
      assert.ok(q.why, `${id} ${i + 1}: a Why line`);
      assert.doesNotMatch(q.why, /Reading \d/, `${id} ${i + 1}: Lesson, not Reading`);
      q.ifWrong.forEach((line) => assert.ok(!line || !line.toLowerCase().includes(q.choices[q.answer].toLowerCase()), `${id} ${i + 1}: "${line}" names the answer`));
    });
  });
  assert.equal(checks.hardware.questions.map((q) => 'ABCD'[q.answer]).join(''), 'BDCADACB', 'authored hardware answers keep their places');
  // The rewritten If wrong lines no longer point at the answer.
  const wrongLine = (id, q, choice) => checks[id].questions[q].ifWrong[checks[id].questions[q].choices.findIndex((c) => c.startsWith(choice))];
  assert.equal(wrongLine('build', 2, 'Yes, it protects you'), 'Taking a snapshot does not protect you from a failed disk.');
  assert.equal(wrongLine('build', 2, 'Yes, as long as'), 'How often you take one does not change what it can protect you from.');
  assert.equal(wrongLine('build', 2, 'No, it only works'), 'Snapshots work on client VMs and server VMs alike.');
  assert.equal(wrongLine('hardware', 7, 'Factory reset'), 'A reset wipes everything before anyone knows the cause.');
  assert.equal(wrongLine('aplus', 0, 'Type 2'), 'That kind runs as an app, which adds a layer that costs performance.');
  assert.equal(wrongLine('aplus', 3, 'Replace the monitors'), 'New monitors would not explain why other attached things stopped at the same moment.');
  assert.equal(wrongLine('aplus', 4, 'Replace the charger'), 'A different charger does nothing for a case that is already bulging.');
}

async function testKnowledgeChecks() {
  for (const [id, [num, total, title, target]] of Object.entries(CHECKS)) {
    const need = Math.ceil((total * 7) / 10);
    const user = hdUser({}, `m04check${id}`);
    fresh(user);
    const check = copy(run('ITS02_CHECKS'))[id];
    const right = check.questions.map((q) => q.answer);
    const wrong = (i) => (right[i] + 1) % 4;
    const act = run('M4.checkAction');
    const screen = () => onScreen(user, id);
    const fields = [`${id}CheckCompleted`, `${id}CheckCompletedAt`];

    // Intro: the title, the AI box and Start, nothing else.
    let html = screen();
    assert.match(html, new RegExp(`<span aria-current="page">${num.replace('.', '\\.')}</span>`));
    assert.ok(html.includes(`>${num} · ${esc(title)}</h1>`), `${id}: the screen's heading`);
    assert.match(html, /Answer without the assistance of AI\. No AI tools for knowledge checks\./);
    assert.match(html, /data-hdl-quiz="start"[^>]*>Start</);
    assert.doesNotMatch(html, /not graded|first answer/i);

    // A question: no feedback while answering.
    act('start', id);
    html = screen();
    assert.match(html, new RegExp(`Question 1 of ${total}`));
    run('M4.checkChoose')(wrong(0), id);
    assert.doesNotMatch(screen(), /Correct|Incorrect|Not quite/);

    // One short of the pass mark: results, no save, no right answer shown.
    const miss = total - need + 1;
    sitCheck(id, right.map((r, i) => (i < miss ? wrong(i) : r)));
    html = screen();
    assert.match(html, new RegExp(`${need - 1} of ${total} correct`));
    assert.match(html, /You need 70%\. Review the lessons, then retake it\./);
    assert.doesNotMatch(html, /CONGRATULATIONS/);
    assert.match(html, /<a class="hdl-continue" href="#\/program\/it-support\/module\/4"[^>]*>Review Lessons<\/a>/);
    assert.match(html, /Retake the Check/);
    const cards = resultCards(html);
    assert.equal(cards.length, total, 'every result at once');
    assert.match(cards[0], /Incorrect/);
    assert.ok(cards[0].includes(esc(check.questions[0].ifWrong[wrong(0)])), 'a wrong pick explains itself');
    assert.ok(!cards[0].includes(`<strong>${esc(check.questions[0].choices[right[0]])}</strong>`) && !cards[0].includes(esc(check.questions[0].why)), 'and never shows the right answer');
    assert.notEqual(LabRuntime.load(STATE_ID, user, {})[fields[0]], true, 'a fail saves nothing');
    assert.equal(homeRow(page().view(user, HD), target).ticked, false);

    // Retake at the pass mark: CONGRATULATIONS, saved once confirmed, no score.
    act('retake', id);
    sitCheck(id, right.map((r, i) => (i < total - need ? wrong(i) : r)));
    html = screen();
    assert.match(html, /CONGRATULATIONS!/);
    assert.match(html, /Saving…/);
    assert.equal(homeRow(page().view(user, HD), target).ticked, false, 'not Done while it saves');
    await flushSaves();
    html = screen();
    assert.match(html, new RegExp(`Saved\\. ${num.replace('.', '\\.')} counts as done on Module 4 Home`));
    assert.match(html, /Next: 4\.\d+ · /);
    const saved = LabRuntime.load(STATE_ID, user, {});
    assert.equal(saved[fields[0]], true);
    assert.ok(saved[fields[1]]);
    assert.deepEqual([saved.score, saved.bestScore], [0, 0], 'no score saved');
    assert.equal(inserts().length, 0, 'the check saves no attempt');
    assert.equal(homeRow(page().view(user, HD), target).ticked, true);
    Object.keys(CHECKS).filter((other) => other !== id).forEach((other) => assert.notEqual(saved[`${other}CheckCompleted`], true, `${other} is separate`));

    // A lower retake never undoes the saved pass.
    act('retake', id);
    sitCheck(id, right.map((_, i) => wrong(i)));
    await flushSaves();
    assert.match(screen(), /Your earlier pass still counts on Module 4 Home/);
    assert.equal(LabRuntime.load(STATE_ID, user, {})[fields[0]], true);
    assert.equal(homeRow(page().view(user, HD), target).ticked, true);
  }
  // The checks lead on: the first goes to the second.
  const user = hdUser({}, 'm04next');
  fresh(user);
  page().view(user, HD);
  const build = copy(run('ITS02_CHECKS')).build.questions.map((q) => q.answer);
  sitCheck('build', build);
  await flushSaves();
  assert.match(onScreen(user, 'build'), /Next: 4\.14 · Knowledge Check: Hardware/);
}

// The build check was once ungraded (complete after four first answers), and
// a pass saved by an older page still counts; so does a lower retake.
async function testOlderPassStillCounts() {
  const user = hdUser({}, 'm04older');
  user.remoteCaseState = { 'its-02': { [STATE_ID]: { labId: STATE_ID, buildCheckCompleted: true, buildCheckCompletedAt: '2026-12-01T10:00:00.000Z', aplusCheckCompleted: true, aplusCheckCompletedAt: '2026-12-01T10:05:00.000Z', consoleStarted: false, consoleCompleted: false, savedAt: '2026-12-01T10:00:01.000Z' } } };
  fresh(user);
  const html = page().view(user, HD);
  assert.equal(homeRow(html, 'its02-check-build').ticked, true);
  assert.equal(homeRow(html, 'its02-check-aplus').ticked, true);
  assert.equal(homeRow(html, 'its02-check-hardware').ticked, false);
  assert.equal(run('M4.checks.build.at'), 'intro', 'no answers to show: the check opens on its intro');
  const right = copy(run('ITS02_CHECKS')).build.questions.map((q) => q.answer);
  sitCheck('build', right.map((answer) => (answer + 1) % 4));
  await flushSaves();
  assert.equal(LabRuntime.load(STATE_ID, user, {}).buildCheckCompleted, true, 'the older pass is kept');
  assert.equal(homeRow(page().view(user, HD), 'its02-check-build').ticked, true);
}

// A save the account refuses: the results stay, nothing says Done, Try Again saves it.
async function testCheckSaveThatFails() {
  const user = hdUser({}, 'm04save');
  fresh(user);
  page().view(user, HD);
  const right = copy(run('ITS02_CHECKS')).aplus.questions.map((q) => q.answer);
  const realPersist = ctx.persistModuleCaseState;
  ctx.persistModuleCaseState = async () => false;
  try {
    sitCheck('aplus', right);
    await quiet(flushSaves);
    const html = onScreen(user, 'aplus');
    assert.equal(LabRuntime.load(STATE_ID, user, {}).aplusCheckCompleted, false, 'a refused save takes the tick off');
    assert.match(html, /Your result didn’t save, so 4\.15 is not marked done yet/);
    assert.match(html, /data-hdl-quiz="retry"/);
    assert.match(html, />100%</, 'the results stay on screen');
    assert.equal(homeRow(page().view(user, HD), 'its02-check-aplus').ticked, false);
  } finally {
    ctx.persistModuleCaseState = realPersist;
  }
  run('M4.checkAction')('retry', 'aplus');
  await flushSaves();
  assert.equal(LabRuntime.load(STATE_ID, user, {}).aplusCheckCompleted, true);
  assert.match(onScreen(user, 'aplus'), /Saved\. 4\.15 counts as done/);
}

/* ------------------------------------------------------------ card sort */

// The cloud card sort is a part of Lesson 4.1 (page 5): each card's right box
// saves "complete" to the case state, once, never a pick.
async function testCardSort() {
  const user = hdUser({}, 'm04sort');
  fresh(user);
  page().view(user, HD);
  await settle();
  const sort = copy(run('ITS02_CARD_SORT'));
  assert.deepEqual(sort.cards.map((c) => c.answer).sort(), ['IaaS', 'PaaS', 'SaaS']);
  const changed = run('its02SortChanged');
  const ui = {};
  sort.cards.forEach((card, i) => {
    ui[`sort${i}`] = sort.buckets.find((b) => b !== card.answer);
    changed(`sort${i}`, ui[`sort${i}`], ui);
  });
  assert.notEqual(LabRuntime.load(STATE_ID, user, {}).cardSortCompleted, true, 'wrong boxes save nothing');
  sort.cards.slice(0, 2).forEach((card, i) => { ui[`sort${i}`] = card.answer; changed(`sort${i}`, card.answer, ui); });
  assert.notEqual(LabRuntime.load(STATE_ID, user, {}).cardSortCompleted, true, 'not complete with one card left');
  ui.sort2 = sort.cards[2].answer;
  changed('sort2', ui.sort2, ui);
  await flushSaves();
  const saved = LabRuntime.load(STATE_ID, user, {});
  assert.equal(saved.cardSortCompleted, true);
  assert.ok(saved.cardSortCompletedAt);
  // The two newer A+ checks have an empty picks field from the start; the sort fills none.
  assert.deepEqual(Object.keys(saved).filter((k) => saved[k] != null && /pick|answer|sort(?!Completed)/i.test(k) && !/cardSortCompleted/.test(k)), [], 'no picks saved');
  assert.equal(inserts().length, 0, 'the card sort saves no attempt');
  // A key that is not a sort card changes nothing.
  changed('modes', '1', { modes: ['1'] });
}

// The sort's completion doesn't save: the part says so and offers Try again,
// which saves again without changing the picks (2026-12-17).
async function testCardSortSaveFails() {
  const user = hdUser({}, 'm04sortfail');
  fresh(user);
  page().view(user, HD);
  await settle();
  const sort = copy(run('ITS02_CARD_SORT'));
  const sortPage = run('ITS02_PLAYER[1]').findIndex((p) => Object.values(p.swap || {}).includes('cloudSort'));
  const partHtml = () => {
    run(`M4.player = { reading: 1, page: ${sortPage} }`);
    const html = run('M4.playerHtml')(HD);
    run('M4.player = null');
    return html;
  };
  ctx.supabaseResponder = (call) => (call.table === 'module_progress' && call.op !== 'select' ? { data: null, error: { message: 'network' } } : { data: null, error: null });
  const ui = run('M4.ui');
  sort.cards.forEach((card, i) => { ui[`sort${i}`] = card.answer; });
  run('its02SortChanged')('sort2', ui.sort2, ui);
  await flushSaves();
  assert.notEqual(LabRuntime.load(STATE_ID, user, {}).cardSortCompleted, true, 'a failed save takes the tick off');
  let html = partHtml();
  assert.match(html, /3 of 3 in the right box/);
  assert.match(html, /Your result didn’t save\. Try again\./);
  assert.match(html, /data-its02-sort-retry/);
  ctx.supabaseResponder = () => ({ data: null, error: null });
  run('its02SortRetry')();
  await flushSaves();
  assert.equal(LabRuntime.load(STATE_ID, user, {}).cardSortCompleted, true, 'Try again saves it');
  assert.deepEqual(sort.cards.map((card, i) => run('M4.ui')[`sort${i}`]), sort.cards.map((card) => card.answer), 'the picks are unchanged');
  html = partHtml();
  assert.doesNotMatch(html, /didn’t save|data-its02-sort-retry/);
  assert.match(html, /data-k="sort-status"/, 'the status line stays as a focus target');
}

// Same browser, no sign-out: a second student sees none of the first student's
// card sort, check or reading picks.
async function testSecondStudentStartsFresh() {
  const first = hdUser({}, 'm04first');
  fresh(first);
  page().view(first, HD);
  const checks = copy(run('ITS02_CHECKS'));
  sitCheck('aplus', checks.aplus.questions.map((q) => q.answer));
  await flushSaves();
  assert.equal(homeRow(page().view(first, HD), 'its02-check-aplus').ticked, true);

  const second = hdUser({}, 'm04second');
  run('M4.loadedFor = null; M4.screen = null; M4.player = null; M4.ui = {}');
  signedIn = second;
  const html = page().view(second, HD);
  assert.equal(homeRow(html, 'its02-check-aplus').ticked, false, 'no completion of the first student');
  const saved = LabRuntime.load(STATE_ID, second, {});
  assert.notEqual(saved.cardSortCompleted, true);
  assert.notEqual(saved.buildCheckCompleted, true);
  assert.notEqual(saved.aplusCheckCompleted, true);
}

/* ------------------------------------------------------ instructor sheets */

function testInstructorSheets() {
  const sheet = run('AdminSubmissionSheet');
  const base = { track_code: 'HDESK', student_id: 'synthetic', score: null, pass_threshold: 70, completed_at: '2026-12-17T15:00:00Z' };
  // The desk visit has no diagnosis or step checklist, so neither is asked of it.
  const visit = sheet.render({ ...base, id: 'm04g-2', lab_key: LAB43, result: { source: 'mnt-coach-complete', work: { version: 1, tickets: [{ id: 'HD-2300', status: 'Resolved', diagnosisCorrect: null, console: { kbOpened: ['KB-0130', 'KB-0136'], chatAsked: [], noteMissing: [], lastCommentJargon: [] } }] } } });
  assert.match(visit, /Lab work · HD-2300/);
  assert.doesNotMatch(visit, /Troubleshooting path · HD-2300/);
  const practice = sheet.render({ ...base, id: 'm04p-1', lab_key: LAB44, result: { source: 'mnt-practice-complete', practiceSet: 'its-02', tickets: ['HD-2169', 'HD-2170', 'HD-2171', 'HD-2172'] } });
  assert.match(practice, /Module 4 · Lab 4\.21 · Practice tickets/);
  const guided = sheet.render({ ...base, id: 'm04g-1', lab_key: LAB43, result: { source: 'mnt-coach-complete', work: { version: 1, tickets: [] } } });
  assert.match(guided, /Module 4 · Lab 4\.20 · Guided Lab: printers and peripherals/);
  assert.match(sheet.render({ ...base, id: 'm04v-1', lab_key: LAB41, result: { source: 'mnt-coach-complete', work: { version: 1, vm: { vms: [] } } } }), /Module 4 · Lab 4\.18 · Guided Lab: build a Windows client VM/);
  assert.match(sheet.render({ ...base, id: 'm04v-2', lab_key: LAB42, result: { source: 'mnt-coach-complete', work: { version: 1, vm: { vms: [] } } } }), /Module 4 · Lab 4\.19 · Guided Lab: snapshot, server and a virtual desktop/);
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin/ci-check.sh'), 'utf8'), /^node tests\/hdesk-m04-page\.test\.js$/m);
}

/* -------------------------------------------------------------------- run */

(async () => {
  const tests = [testCatalogue, testPageContent, testDiagramsFit, testLabCards, testHome, testProveScreen, testKnowledgeCheckData, testKnowledgeChecks, testOlderPassStillCounts, testCheckSaveThatFails, testCardSort, testCardSortSaveFails, testSecondStudentStartsFresh, testInstructorSheets, testCiRunsThisFile];
  for (const test of tests) await test();
  console.log(`hdesk-m04-page: ${tests.length} tests passed`);
})().catch((error) => { console.error(error); process.exit(1); });
