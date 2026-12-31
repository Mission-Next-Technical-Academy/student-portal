// Module 6's Learn It player (portal/it-support-module-07-player.js), on the
// shared Help Desk engine. Lessons 6.4 to 6.9 added 2026-12-29.
//
//   - Every block of each reading is on exactly one page (an h5 is its page's
//     title; the "Reading N" heading is the screen's own title). Readings 1
//     and 4 are the two parts of the filed lesson its-07-lesson-01, the other
//     seven are its-07-lesson-02.
//   - Every check has 3 or more options; Next waits until each one is right,
//     the warm-up on page 1 of 6.4 to 6.9 included.
//   - The last right check saves the reading's existing done date, once; a
//     failed save keeps the answers and says so. A lesson's own "Coming up"
//     shows on its Done card.
//   - The interactive parts show all the text they cover, after clicks, and
//     every sorter and pick line has a right answer among its choices.
//   - Example names don't collide with the simulator or other modules.
//
// Synthetic data only. The portal runs in tests/portal-vm.js.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ROOT = path.join(__dirname, '..');
const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
run("var M6 = HdeskLearn.get('its-07')");
ctx.render = () => {};
const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const player = run('ITS07_PLAYER');
const copy = (value) => JSON.parse(JSON.stringify(value));
const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const user = (name) => ({
  userId: `user-${name}`, email: `${name}@test.invalid`, trackCode: 'HDESK',
  enrollments: [{ programSlug: 'it-support', status: 'active', accessMode: 'full' }],
  remoteModuleProgress: {}, remoteVerifiedModuleProgress: {}, remoteModuleDetail: {},
  latestLabAttemptByKey: {}, openLabRedoFeedbackByLabKey: {}, openLabRedosByModuleKey: {},
});
async function flush() {
  LabRuntime.flushAllCaseStateWrites();
  for (let i = 0; i < 8; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}
const READINGS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const view = (u) => run(`MODULE_LABS['it-support/6']`).view(u, HD);
const open = (reading, page = 0) => run(`M6.player = { reading: ${reading}, page: ${page} }`);
const pick = (choice, question = 0) => run('M6.pick')(question, choice);
const questionsOf = (page) => [page.check, ...(page.more || [])];
const dateOf = (u, n) => run('itsReadingDate')(u, 'its-07', n);
const lessons = run('ITS07_LESSONS');
// Each reading's heading block holds its own learn list and Coming up
// (6.1's learn list is its lesson's).
const headOf = (reading) => lessons.flatMap((lesson) => lesson.blocks).find((b) => b.h && b.h.startsWith(`Reading ${reading} ·`));
const learnOf = (reading) => (reading === 1 ? lessons[0].learn : headOf(reading).learn);
function fresh(u, responder = () => ({ data: null, error: null })) {
  ctx.localStorage.clear();
  ctx.supabaseResponder = responder;
  run('itsReadingsSaving.clear(); itsReadingsFailed.clear(); M6.reset(); M6.ui = {}');
  view(u);
}
function answerAll(reading) {
  player[reading].forEach((page, i) => {
    open(reading, i);
    if (page.warm) run('M6.pickWarm')(page.warm.answer);
    questionsOf(page).forEach((check, q) => pick(check.answer, q));
  });
}

function testCoverage() {
  // The saved reading keys are its-07-reading-1..9.
  const readingBlocks = lessons.flatMap((lesson) => lesson.blocks);
  assert.deepEqual(copy(run('itsReadingNumbersIn')(readingBlocks)).sort((a, b) => a - b), READINGS);
  READINGS.forEach((reading) => {
    const { blocks } = run('M6.reading')(reading);
    assert.ok(blocks.length > 3 && !blocks.some((b) => b.h), `reading ${reading} segment`);
    const shown = player[reading].flatMap((page) => [...(page.h === undefined ? [] : [page.h]), ...page.at]);
    assert.equal(shown.join(), Array.from(blocks, (_, i) => i).join(), `reading ${reading}: every block once, in order`);
    player[reading].forEach((page, i) => {
      assert.ok(page.title || blocks[page.h].h5, 'a page title');
      [...Object.keys(page.swap || {}), ...Object.keys(page.after || {})].forEach((at) => assert.ok(page.at.includes(Number(at)), 'a part sits on a block of its page'));
      [...Object.values(page.swap || {}), ...Object.values(page.after || {})].forEach((name) => assert.equal(typeof run(`ITS07_PARTS.${name}`), 'function', `part ${name}`));
      assert.equal(Boolean(page.warm), reading > 3 && i === 0, `reading ${reading} page ${i + 1}: warm-up`);
      [...questionsOf(page), ...(page.warm ? [page.warm] : [])].forEach((check) => {
        assert.ok(check.options.length >= 3, `"${check.q}" has 3 or more options`);
        assert.ok(check.options[check.answer], 'the answer is an option');
        check.options.forEach(([, line]) => assert.ok(line, 'every option has a feedback line'));
        // The choices move, so none may name a place.
        check.options.forEach(([text]) => assert.doesNotMatch(text, /all of the above|both a/i));
      });
    });
  });
  // Pages and questions per page, as the plan lists them.
  assert.equal(READINGS.map((n) => player[n].length).join(), '4,2,4,3,4,2,4,3,4');
  assert.equal(READINGS.map((n) => player[n].map((page) => questionsOf(page).length).join('')).join(), '2332,22,2122,333,3332,33,3333,333,3333');
  // The page titles students see.
  const titles = (n) => copy(player[n].map((page) => page.title || run('M6.reading')(n).blocks[page.h].h5));
  assert.deepEqual(titles(1), ['Getting Software the Approved Way', 'The Software Catalog, winget and Removing Software', 'When One App Misbehaves', 'Office Safe Mode and the Lightest Fix']);
  assert.deepEqual(titles(2), ['UAC and Admin Rights', 'Least Privilege']);
  assert.deepEqual(titles(3), ['Endpoint Hygiene', 'Unwanted App or Malware?', 'File Synchronization (A+ 4.2)', 'When a File Won’t Sync']);
  assert.deepEqual(titles(4), ['Will It Run? The Computer', 'Graphics, VRAM and Hardware Tokens', 'How Software Arrives, and What It Changes']);
  assert.deepEqual(titles(5), ['Malware That Gets In, Spreads and Hides', 'Malware That Watches, Takes and Nags', 'Tools That Find and Fight Malware', 'People, and the Last Resorts']);
  assert.deepEqual(titles(6), ['What the User Sees', 'What the Browser Shows']);
  assert.deepEqual(titles(7), ['The Whole Procedure, in Order', 'Know and Contain: Lines 1 to 3', 'Clean: Lines 4 to 7', 'Protect and Teach: Lines 8 to 10']);
  assert.deepEqual(titles(8), ['The Whole List, Then Encryption and Passwords', 'Accounts', 'People, and the PC Itself']);
  assert.deepEqual(titles(9), ['Getting, Updating and Extending a Browser', 'Settings That Protect', 'Sync: Your Data Follows Your Sign-In', 'Passwords and Secure Sites']);
}

function testEveryPageDraws() {
  const u = user('draw');
  fresh(u);
  READINGS.forEach((reading) => player[reading].forEach((page, i) => {
    open(reading, i);
    const html = view(u);
    assert.match(html, new RegExp(`Page ${i + 1} of ${player[reading].length}`));
    assert.match(html, new RegExp(`Learn It · Lesson 6\\.${reading}<`));
    assert.match(html, /Check Your Understanding/);
    assert.equal(html.includes('Warm-Up: From an Earlier Lesson'), Boolean(page.warm), `reading ${reading} page ${i + 1}: warm-up`);
    const text = html.replace(/<[^>]+>/g, ' ');
    assert.doesNotMatch(text, /undefined|\[object|\*\*|`|Reading \d/, `reading ${reading} page ${i + 1}`);
    // What You'll Learn: on page 1 of each lesson, from that lesson's own list.
    const learn = html.includes('What You’ll Learn');
    assert.equal(learn, i === 0, `reading ${reading} page ${i + 1}: What You’ll Learn`);
    if (learn) learnOf(reading).forEach((line) => assert.ok(words(html).includes(plain(line).trim()), line));
  }));
  // Commands in a check show as code.
  open(1, 1);
  assert.match(view(u), /<code class="hdl-code">winget search &lt;name&gt;<\/code>/);
}

async function testGatingAndSave() {
  const u = user('gate');
  fresh(u);
  open(1);
  let html = view(u);
  assert.match(html, /0 of 4 Complete/);
  assert.match(html, /data-hdl-page="1" data-k="forward" disabled/);
  const first = player[1][0];
  pick(0);
  html = view(u);
  assert.match(html, /Not quite\./);
  assert.ok(!html.includes(esc(first.check.options[first.check.answer][1])), 'a wrong pick never shows the right answer’s line');
  pick(first.check.answer);
  assert.match(view(u), /data-k="forward" disabled/, 'one of two questions right is not enough');
  pick(first.more[0].answer, 1);
  assert.match(view(u), /Correct\.[\s\S]*data-hdl-page="1" data-k="forward">Next Page/);
  assert.equal(dateOf(u, 1), '', 'one page is not the lesson');

  answerAll(1);
  assert.match(view(u), /Saving…/);
  assert.equal(dateOf(u, 1), '', 'not done until the write is confirmed');
  await flush();
  assert.match(dateOf(u, 1), /^\d{4}-/);
  html = view(u);
  assert.match(html, /6\.1 · Done[\s\S]*You Finished the Lesson[\s\S]*All 10 checks answered/);
  assert.ok(html.includes(esc(headOf(1).comingUp)), '6.1’s Done card shows its Coming up');
  assert.match(html, /Next: 6\.2 · Admin Rights, UAC, and Least Privilege/);

  // 6.2 and 6.3 each show their own Coming up.
  answerAll(2);
  await flush();
  html = view(u);
  assert.match(html, /6\.2 · Done/);
  assert.ok(html.includes(esc(headOf(2).comingUp)), '6.2’s Coming up');
  assert.match(html, /Next: 6\.3 · Endpoint Hygiene and Cloud File Sync/);
  answerAll(3);
  await flush();
  html = view(u);
  assert.match(html, /6\.3 · Done/);
  assert.ok(html.includes(esc(headOf(3).comingUp)), '6.3’s Coming up');
  assert.match(html, /Next: 6\.4 · Installing an App by Its Requirements/);

  // 6.4 waits for its warm-up too, and counts it on the Done card.
  open(4, 0);
  questionsOf(player[4][0]).forEach((check, q) => pick(check.answer, q));
  assert.match(view(u), /data-k="forward" disabled/, 'the warm-up is not answered yet');
  for (const reading of [4, 5, 6, 7, 8, 9]) {
    answerAll(reading);
    await flush();
  }
  assert.match(view(u), /6\.9 · Done[\s\S]*Next: 6\.10 · Knowledge Check/);
  open(4, 2);
  assert.match(view(u), /6\.4 · Done[\s\S]*All 10 checks answered/);

  // Each reading has its own saved date, and they stay after a reload (the state reads back from the saved copy).
  READINGS.forEach((n) => assert.match(dateOf(u, n), /^\d{4}-/, `its-07-reading-${n}`));
  run('M6.reset()');
  READINGS.forEach((n) => assert.match(dateOf(u, n), /^\d{4}-/, `its-07-reading-${n} after a redraw`));
}

async function testFailedSave() {
  const u = user('fail');
  fresh(u, (call) => (call.table === 'module_progress' && ['insert', 'update'].includes(call.op)
    ? { data: null, error: { message: 'offline' } } : { data: null, error: null }));
  const log = ctx.console.error;
  ctx.console.error = () => {};
  answerAll(3);
  await flush();
  ctx.console.error = log;
  assert.equal(dateOf(u, 3), '');
  open(3, 3);
  assert.match(view(u), /That didn’t save, so this lesson is not marked done yet[\s\S]*Try Again/);
  assert.match(view(u), /4 of 4 Complete/, 'the answers are kept');
  ctx.supabaseResponder = () => ({ data: null, error: null });
}

/* ---------------------------------------------------- interactive parts */

const words = (html) => html.replace(/<\/?(code|strong|b)[^>]*>/g, '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ');
// A block's text as the page shows it (code marks dropped).
const plain = (text) => words(esc(text).replace(/`|\*\*/g, ''));
const pageWords = (u, reading, page) => { open(reading, page); return words(view(u)); };
const setUi = (ui) => run(`M6.ui = ${JSON.stringify(ui)}`);

function testParts() {
  const u = user('parts');
  fresh(u);
  const r1 = run('M6.reading')(1).blocks;
  const r3 = run('M6.reading')(3).blocks;

  // Explorer, 6.1 page 1: one button per route; the detail shows the row's cells; the diagram stays.
  open(1, 0);
  let html = view(u);
  assert.match(html, /How software gets onto a Northstar PC\. Click each route\./);
  assert.equal((html.match(/data-hdl-add="routes"/g) || []).length, 3);
  assert.match(html, /0 of 3 routes explored/);
  assert.match(html, /Three approved ways to get software, and one that is never used/, 'the diagram stays');
  assert.doesNotMatch(html, /<table/, 'the table is the explorer');
  r1[3].table.rows.forEach((row, i) => {
    setUi({ routes: ['0', '1', '2'].slice(0, i + 1), 'routes-current': String(i) });
    const text = pageWords(u, 1, 0);
    assert.match(text, new RegExp(`${i + 1} of 3 routes explored`));
    ['Who does it:', 'Admin password?', 'Use it for:'].forEach((label) => assert.ok(text.includes(label), label));
    row.forEach((cell) => assert.ok(text.includes(plain(cell).trim()), `route cell: ${cell}`));
  });

  // Explorer, 6.1 page 2: five commands.
  setUi({});
  open(1, 1);
  html = view(u);
  assert.match(html, /winget quick reference\. Click each command\./);
  assert.equal((html.match(/data-hdl-add="winget"/g) || []).length, 5);
  r1[6].table.rows.forEach((row, i) => {
    setUi({ winget: [String(i)], 'winget-current': String(i) });
    const text = pageWords(u, 1, 1);
    assert.ok(text.includes('What it does:'));
    row.forEach((cell) => assert.ok(text.includes(plain(cell).trim()), `winget cell: ${cell}`));
    assert.match(text, /1 of 5 commands explored/);
  });
  assert.match((setUi({ winget: ['1'], 'winget-current': '1' }), open(1, 1), view(u)), /<code class="hdl-code">winget install --id &lt;ID&gt; -e<\/code>/, 'commands show as code in the detail');

  // Ladder, 6.1 page 4: four rungs, all in order; a click shows Where and What it keeps.
  setUi({});
  open(1, 3);
  html = view(u);
  assert.match(html, /One app misbehaves: lightest fix first\. Click each step\./);
  const rungs = [...html.matchAll(/data-hdl-set="rung" data-value="(\d)"/g)].map((m) => m[1]);
  assert.deepEqual(rungs, ['0', '1', '2', '3'], 'four rungs in order');
  r1[16].table.rows.forEach((row, i) => {
    setUi({ rung: String(i) });
    const text = pageWords(u, 1, 3);
    assert.ok(text.includes('Where:') && text.includes('What it keeps:'));
    row.forEach((cell) => assert.ok(text.includes(plain(cell).trim()), `rung cell: ${cell}`));
  });

  // Sorter, 6.2 page 2: Approved or Not Approved.
  setUi({});
  open(2, 1);
  html = view(u);
  assert.match(html, /Try it: is this the approved way\?/);
  assert.equal((html.match(/data-hdl-set="approved\d"/g) || []).length, 8, 'two buttons on each of four lines');
  setUi({ approved0: 'Approved', approved1: 'Approved', approved2: 'Not Approved', approved3: 'Not Approved' });
  html = view(u);
  assert.match(html, /<strong>Right\.<\/strong> Users install approved software themselves there\./);
  assert.match(html, /<strong>Not quite\.<\/strong> Never use an admin account to install something that isn’t approved\./);
  assert.match(html, /<strong>Not quite\.<\/strong> That software goes through a request for review\./);
  assert.match(html, /<strong>Right\.<\/strong> Local admin rights are never given to users, not even for a day\./);
  setUi({});

  // State picker, 6.3 page 3: four buttons with icons; Meaning and What to do.
  open(3, 2);
  html = view(u);
  assert.match(html, /OneDrive status icons\. Click each icon\./);
  assert.equal((html.match(/data-hdl-set="icons"/g) || []).length, 4);
  ['ri-cloud-line', 'ri-checkbox-circle-line', 'ri-refresh-line', 'ri-close-circle-line'].forEach((icon) => assert.ok(html.includes(icon), icon));
  r3[11].table.rows.forEach((row, i) => {
    setUi({ icons: String(i) });
    const text = pageWords(u, 3, 2);
    assert.ok(text.includes('Meaning:') && text.includes('What to do:'));
    row.forEach((cell) => assert.ok(text.includes(plain(cell).trim()), `icon cell: ${cell}`));
  });

  // Sorter, 6.3 page 4: Syncs or Won't Sync.
  setUi({ syncnames0: 'Syncs', syncnames1: 'Syncs', syncnames2: 'Won’t Sync', syncnames3: 'Won’t Sync' });
  open(3, 3);
  html = view(u);
  assert.match(html, /Try it: will OneDrive sync this file name\?/);
  assert.equal((html.match(/data-hdl-set="syncnames\d"/g) || []).length, 8);
  assert.match(html, /<strong>Right\.<\/strong> Nothing in the name is on the list of characters\./);
  assert.match(html, /<strong>Not quite\.<\/strong> The name contains &lt; and &gt;\./);
  assert.match(html, /<strong>Right\.<\/strong> The name contains \|\./);
  assert.match(html, /<strong>Not quite\.<\/strong> A space and a hyphen are not on the list\./);
  ['Rota week 6.xlsx', 'Rota &lt;week 6&gt;.xlsx', 'Minutes | draft.docx', 'Floor plan - final.pdf'].forEach((name) => assert.ok(html.includes(name), name));
  setUi({});

  // Pages without a part show their blocks only; 6.3 page 2 keeps its table and diagram with no click action.
  [[1, 2], [2, 0], [3, 0], [3, 1]].forEach(([n, i]) => assert.ok(!player[n][i].swap && !player[n][i].after, `6.${n} page ${i + 1} has no interactive part`));
  open(3, 1);
  html = view(u);
  assert.match(html, /<caption>Unwanted app or malware\?<\/caption>/);
  assert.match(html, /Unwanted app or malware\? Who handles it/, 'the diagram shows');
  assert.doesNotMatch(html, /data-hdl-(set|add)=/, 'no click action on this page');
}

// Lessons 6.4 to 6.9.
function testNewParts() {
  const u = user('newparts');
  fresh(u);
  const names = READINGS.filter((n) => n > 3).flatMap((n) => player[n].flatMap((page) => [...Object.values(page.swap || {}), ...Object.values(page.after || {})]));
  assert.equal(names.filter((name) => name !== 'shown').length, 20, 'twenty activities');

  // Will it run: four closed boxes, each one opens.
  let text = pageWords(u, 4, 0);
  assert.match(text, /0 of 4 boxes opened/);
  setUi({ runs: ['0-0', '0-1', '1-0', '1-1'] });
  text = pageWords(u, 4, 0);
  assert.match(text, /4 of 4 boxes opened/);
  assert.match(text, /Does not run\. It needs a 64-bit processor and Windows/);

  // Contain it: one step at a time, six in all.
  setUi({});
  assert.match(pageWords(u, 7, 1), /1 of 6 steps[\s\S]*Show Step 2/);
  setUi({ contain: '6' });
  text = pageWords(u, 7, 1);
  assert.match(text, /6 of 6 steps/);
  assert.doesNotMatch(text, /Show Step/);
  setUi({});

  // The finders show every cell of the tables they cover.
  [[8, 1, [5]], [9, 1, [9, 10, 11]]].forEach(([reading, page, at]) => {
    const { blocks } = run('M6.reading')(reading);
    const shown = pageWords(u, reading, page);
    at.forEach((i) => blocks[i].table.rows.forEach((row) => row.forEach((cell) => assert.ok(shown.includes(plain(cell).trim()), `6.${reading} cell: ${cell}`))));
  });

  // Put in Order uses the reading's own ten lines.
  assert.equal(run('M6.reading')(7).blocks[2].ol.length, 10);

  // Every sorter and pick line has its right answer among its choices.
  const lines = copy(run(`(() => {
    const kit = M6.kit;
    const real = { sorter: kit.sorter, pickLines: kit.pickLines };
    const found = [];
    kit.sorter = (key, heading, rows, values) => { rows.forEach(([line, answer]) => found.push([line, answer, values.map((v) => v[0])])); return ''; };
    kit.pickLines = (key, heading, rows) => { rows.forEach(([line, choices, right]) => found.push([line, right, choices])); return ''; };
    Object.keys(ITS07_PARTS).forEach((name) => { if (/kit\\(\\)\\.(sorter|pickLines)/i.test(String(ITS07_PARTS[name]))) ITS07_PARTS[name]([]); });
    Object.assign(kit, real);
    return found;
  })()`));
  assert.ok(lines.length >= 30, `sorter and pick lines: ${lines.length}`);
  lines.forEach(([line, answer, choices]) => assert.ok(choices.includes(answer), `"${line}" has its answer`));
}

/* ------------------------------------------------------- example names */
// The graded ticket's own story stays out of this module's lessons, checks and
// cards: testNothingFromTheGradedTicket in tests/hdesk-m06-guided-lab.test.js
// scans every Help Desk file for its words (practice first, 2026-12-29).

function testNamesDontCollide() {
  // Not listed: Marguerite and Cornelius. The lesson text is the approved wording,
  // and Modules 7 and 11 have a person with that first name.
  const names = ['Hamish', 'Isolde', 'Gulliver', 'Hyacinth', 'Ignatius', 'Giovanni', 'Hollis', 'Gwendolyn', 'Audacity',
    'Barnaby', 'Clementine', 'Fergus', 'Winifred', 'Gideon', 'Rosalind', 'Ezekiel', 'Henrietta', 'Lucius'];
  const added = fs.readFileSync(path.join(ROOT, 'portal/it-support-module-07-player.js'), 'utf8');
  names.forEach((name) => assert.match(added, new RegExp(`\\b${name}\\b`), `${name} is used`));
  const sim = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-data.js'), 'utf8');
  const read = (list) => list.map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  const others = read(['ui/helpdesk.js', 'ui/helpdesk-coaches.js', ...fs.readdirSync(path.join(ROOT, 'portal')).filter((f) => /^it-support-module-\d+(-player)?\.js$/.test(f) && !/^it-support-module-(07|09)(-player)?\.js$/.test(f)).map((f) => `portal/${f}`)]);
  // Module 11's page (key its-09) has approved wording (2026-12-30) with three of
  // these first names: only those three may appear there.
  const module11 = read(['portal/it-support-module-09.js', 'portal/it-support-module-09-player.js']);
  const inModule11 = ['Ignatius', 'Barnaby', 'Rosalind'];
  [...names, 'Rota week 6', 'Minutes \\| draft', 'Floor plan - final'].forEach((name) => {
    assert.doesNotMatch(sim, new RegExp(`\\b${name}\\b`), `${name} is not in ui/helpdesk-data.js`);
    assert.doesNotMatch(others, new RegExp(`\\b${name}\\b`), `${name} is not used by another module or the simulator`);
    if (!inModule11.includes(name)) assert.doesNotMatch(module11, new RegExp(`\\b${name}\\b`), `${name} is not used on Module 11’s page`);
  });
  // No new ticket or article numbers.
  assert.doesNotMatch(added, /\b(INC|RITM|KB)\d{7}\b|\bHD-\d{4}\b/);
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin/ci-check.sh'), 'utf8'), /^node tests\/hdesk-m06-player\.test\.js$/m);
}

(async () => {
  testCoverage();
  testEveryPageDraws();
  await testGatingAndSave();
  await testFailedSave();
  testParts();
  testNewParts();
  testNamesDontCollide();
  testCiRunsThisFile();
  console.log('hdesk-m06-player tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
