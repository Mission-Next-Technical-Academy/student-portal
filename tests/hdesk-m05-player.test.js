// Module 5's Learn It player (portal/it-support-module-03-player.js), on the
// shared Help Desk engine.
//
//   - Every block of each reading is on exactly one page (an h5 is its page's
//     title; the "Reading N" heading is the screen's own title).
//   - Every check has 3 or more options; Next waits until each one is right.
//   - The last right check saves the reading's existing done date, once; a
//     failed save keeps the answers and says so. "Coming up" shows on the
//     Done card of the last lesson of each filed lesson (5.1 and 5.3).
//   - The interactive parts show all the text they cover, after clicks.
//   - New example names never collide with the simulator or other modules,
//     and nothing here rehearses the Prove It ticket (HD-2126).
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
run("var M5 = HdeskLearn.get('its-03')");
ctx.render = () => {};
const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const player = run('ITS03_PLAYER');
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
const view = (u) => run(`MODULE_LABS['it-support/5']`).view(u, HD);
const open = (reading, page = 0) => run(`M5.player = { reading: ${reading}, page: ${page} }`);
const pick = (choice, question = 0) => run('M5.pick')(question, choice);
const questionsOf = (page) => [page.check, ...(page.more || [])];
const dateOf = (u, n) => run('itsReadingDate')(u, 'its-03', n);
const lessons = run('ITS03_LESSONS');
function fresh(u, responder = () => ({ data: null, error: null })) {
  ctx.localStorage.clear();
  ctx.supabaseResponder = responder;
  run('itsReadingsSaving.clear(); itsReadingsFailed.clear(); M5.reset(); M5.ui = {}');
  view(u);
}
function answerAll(reading) {
  player[reading].forEach((page, i) => { open(reading, i); questionsOf(page).forEach((check, q) => pick(check.answer, q)); });
}

function testCoverage() {
  // The saved reading keys stay its-03-reading-1..3.
  assert.deepEqual(copy(run('itsReadingNumbersIn')(lessons.flatMap((lesson) => lesson.blocks))), [1, 2, 3]);
  [1, 2, 3].forEach((reading) => {
    const { blocks } = run('M5.reading')(reading);
    assert.ok(blocks.length > 5 && !blocks.some((b) => b.h), `reading ${reading} segment`);
    const shown = player[reading].flatMap((page) => [...(page.h === undefined ? [] : [page.h]), ...page.at]);
    assert.equal(shown.join(), Array.from(blocks, (_, i) => i).join(), `reading ${reading}: every block once, in order`);
    player[reading].forEach((page) => {
      assert.ok(page.title || blocks[page.h].h5, 'a page title');
      [...Object.keys(page.swap || {}), ...Object.keys(page.after || {})].forEach((at) => assert.ok(page.at.includes(Number(at)), 'a part sits on a block of its page'));
      [...Object.values(page.swap || {}), ...Object.values(page.after || {})].forEach((name) => assert.equal(typeof run(`ITS03_PARTS.${name}`), 'function', `part ${name}`));
      questionsOf(page).forEach((check) => {
        assert.ok(check.options.length >= 3, `"${check.q}" has 3 or more options`);
        assert.ok(check.options[check.answer], 'the answer is an option');
        check.options.forEach(([, line]) => assert.ok(line, 'every option has a feedback line'));
      });
    });
  });
  // Pages and questions per page, as the plan lists them.
  assert.equal([1, 2, 3].map((n) => player[n].length).join(), '3,4,3');
  assert.equal([1, 2, 3].map((n) => player[n].map((page) => questionsOf(page).length).join('')).join(), '221,2123,213');
  // The page titles students see.
  const titles = (n) => copy(player[n].map((page) => page.title || run("M5.reading")(n).blocks[page.h].h5));
  assert.deepEqual(titles(1), ['The Windows Support Tools', 'Account or Profile?', 'On a Mac']);
  assert.deepEqual(titles(2), ['“Everything is slow”: Check in This Order', 'One App or the Whole System', 'The Repair Ladder, Lightest First', 'Blue Screens, Boot Errors and Overheating']);
  assert.deepEqual(titles(3), ['Free Up Space Safely', 'Updates and Restarts', 'BitLocker Recovery']);
}

function testEveryPageDraws() {
  const u = user('draw');
  fresh(u);
  [1, 2, 3].forEach((reading) => player[reading].forEach((page, i) => {
    open(reading, i);
    const html = view(u);
    assert.match(html, new RegExp(`Page ${i + 1} of ${player[reading].length}`));
    assert.match(html, new RegExp(`Learn It · Lesson 5\\.${reading}<`));
    assert.match(html, /Check Your Understanding/);
    const text = html.replace(/<[^>]+>/g, ' ');
    assert.doesNotMatch(text, /undefined|\[object|\*\*|`|Reading \d/, `reading ${reading} page ${i + 1}`);
    // What You'll Learn: lesson-01's list on 5.1 page 1, lesson-02's on 5.2 page 1, never on 5.3.
    const learn = html.includes('What You’ll Learn');
    assert.equal(learn, i === 0 && reading !== 3, `reading ${reading} page ${i + 1}: What You’ll Learn`);
    if (learn) lessons[reading - 1].learn.forEach((line) => assert.ok(html.includes(esc(line)), line));
  }));
  // Commands in a check show as code.
  open(1, 0);
  assert.match(view(u), /System Information \(<code class="hdl-code">msinfo32<\/code>\)/);
}

async function testGatingAndSave() {
  const u = user('gate');
  fresh(u);
  open(1);
  let html = view(u);
  assert.match(html, /0 of 3 Complete/);
  assert.match(html, /data-hdl-page="1" data-k="forward" disabled/);
  pick(1);
  html = view(u);
  assert.match(html, /Not quite\./);
  assert.ok(!html.includes(esc(player[1][0].check.options[0][1])), 'a wrong pick never shows the right answer’s line');
  pick(0);
  assert.match(view(u), /data-k="forward" disabled/, 'one of two questions right is not enough');
  pick(player[1][0].more[0].answer, 1);
  assert.match(view(u), /Correct\.[\s\S]*data-hdl-page="1" data-k="forward">Next Page/);
  assert.equal(dateOf(u, 1), '', 'one page is not the lesson');

  answerAll(1);
  assert.match(view(u), /Saving…/);
  assert.equal(dateOf(u, 1), '', 'not done until the write is confirmed');
  await flush();
  assert.match(dateOf(u, 1), /^\d{4}-/);
  html = view(u);
  assert.match(html, /5\.1 · Done[\s\S]*You Finished the Lesson[\s\S]*All 5 checks answered/);
  assert.ok(html.includes(esc(lessons[0].comingUp)), '5.1’s Done card shows lesson-01’s Coming up');
  assert.match(html, /Next: 5\.2 · Slow Machines, Blue Screens and the Repair Ladder/);

  // 5.2 ends inside the filed lesson its-03-lesson-02: no Coming up yet.
  answerAll(2);
  await flush();
  html = view(u);
  assert.match(html, /5\.2 · Done/);
  assert.doesNotMatch(html, /Coming up in your lab/);
  assert.match(html, /Next: 5\.3 · Storage, Updates and BitLocker Recovery/);
  // 5.3 ends it: lesson-02's Coming up, then the Knowledge Check.
  answerAll(3);
  await flush();
  html = view(u);
  assert.match(html, /5\.3 · Done/);
  assert.ok(html.includes(esc(lessons[1].comingUp)));
  assert.match(html, /Next: 5\.4 · Knowledge Check/);
  // Each reading has its own saved date.
  [1, 2, 3].forEach((n) => assert.match(dateOf(u, n), /^\d{4}-/, `its-03-reading-${n}`));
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
  open(3, 2);
  assert.match(view(u), /That didn’t save, so this lesson is not marked done yet[\s\S]*Try Again/);
  assert.match(view(u), /3 of 3 Complete/, 'the answers are kept');
  ctx.supabaseResponder = () => ({ data: null, error: null });
}

/* ---------------------------------------------------- interactive parts */

const words = (html) => html.replace(/<\/?(code|strong)[^>]*>/g, '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ');
// A block's text as the page shows it (code marks dropped).
const plain = (text) => words(esc(text).replace(/`|\*\*/g, ''));
const pageWords = (u, reading, page) => { open(reading, page); return words(view(u)); };

function testParts() {
  const u = user('parts');
  fresh(u);
  const r1 = run('M5.reading')(1).blocks;
  const r2 = run('M5.reading')(2).blocks;
  const r3 = run('M5.reading')(3).blocks;

  // Sorter, 5.1 page 2: a pick says Right or Not quite, and the rule.
  open(1, 1);
  let html = view(u);
  assert.match(html, /Try it: is it the account or the profile\?/);
  assert.equal((html.match(/data-hdl-set="account\d"/g) || []).length, 6, 'two buttons on each of three lines');
  run("M5.ui = { account0: 'Profile', account1: 'Profile' }");
  html = view(u);
  assert.match(html, /<strong>Not quite\.<\/strong> The account is the sign-in: your username and password\./);
  assert.match(html, /<strong>Right\.<\/strong> The profile holds the desktop, documents and settings\./);
  assert.ok(html.includes(esc(r1[3].p).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code class="hdl-code">$1</code>')), 'blocks 5 and 6 stay as text');

  // Flip cards, 5.1 page 3: the fronts, then the three list items word for word.
  run('M5.ui = {}');
  html = view(u);
  open(1, 2);
  html = view(u);
  ['What is running?', 'What went wrong?', 'Disks and drives'].forEach((front) => assert.match(html, new RegExp(`<strong>${front.replace('?', '\\?')}</strong>`)));
  r1[8].ul.forEach((item) => assert.ok(!html.includes(esc(item)), 'backs are closed at first'));
  run("M5.ui = { mac: ['0', '1', '2'] }");
  html = view(u);
  r1[8].ul.forEach((item) => assert.ok(html.includes(esc(item)), `the card shows ${item}`));

  // Walkthrough, 5.2 page 3: one rung at a time, then the diagram below.
  run('M5.ui = {}');
  open(2, 2);
  html = view(u);
  assert.match(html, /Try it: climb the ladder from the bottom\./);
  assert.match(html, /1 of 7 rungs/);
  assert.match(html, /data-hdl-set="ladder" data-value="2" data-k="ladder-next">Climb to Rung 2</);
  assert.ok(!html.includes(esc(r2[10].ol[1]).replace(/\.$/, '')), 'the next rung is hidden');
  run("M5.ui = { ladder: '7' }");
  const climbed = pageWords(u, 2, 2);
  assert.match(climbed, /7 of 7 rungs/);
  assert.doesNotMatch(view(u), /ladder-next/, 'no button once every rung shows');
  r2[10].ol.forEach((item) => assert.ok(climbed.includes(plain(item).trim()), `rung: ${item}`));
  assert.match(view(u), /The repair ladder: start on the lowest rung/, 'the diagram stays');

  // Flip cards, 5.2 page 4: four fronts; the backs are blocks 15 to 19 word for word.
  run('M5.ui = {}');
  html = (open(2, 3), view(u));
  ['Blue screen', 'No boot device found', 'A clicking drive', 'Random shutdowns'].forEach((front) => assert.match(html, new RegExp(`<strong>${front}</strong>`)));
  assert.ok(!html.includes(esc(r2[17].p)), 'nothing shows twice: the backs are closed');
  run("M5.ui = { signs: ['0', '1', '2', '3'] }");
  const signs = pageWords(u, 2, 3);
  [13, 14, 15, 16, 17].forEach((i) => assert.equal(signs.split(plain(r2[i].p).trim()).length - 1, 1, `block ${i} shows once`));

  // Sorter, 5.3 page 1.
  run("M5.ui = { space1: 'OK' }");
  html = (open(3, 0), view(u));
  assert.match(html, /Try it: may you do this\?/);
  assert.match(html, /<strong>Not quite\.<\/strong> Never delete a user’s files without their consent\./);

  // Flow, 5.3 page 3: block 28 leads in, block 29's two checks are the
  // decisions with both answers, then "Read the key."; blocks 30, 31 and the
  // diagram stay.
  run('M5.ui = {}');
  const flow = pageWords(u, 3, 2);
  assert.ok(flow.includes(plain(r3[7].p)), 'the lead-in');
  const flowPart = words(/<ol class="hdl-flow">[\s\S]*?<\/ol>/.exec(view(u))[0]);
  r3[8].ul.forEach((item) => assert.equal(flowPart.split(plain(item).trim()).length - 1, 1, `${item} shows once in the flow`));
  assert.equal((flow.match(/If No Release nothing\./g) || []).length, 2, 'each check’s No ends at Release nothing');
  assert.match(flow, /If Yes to Both Read the key\./);
  [9, 10].forEach((i) => assert.ok(flow.includes(plain(r3[i].p).trim()), `block ${i + 21} as written`));
  assert.match(view(u), /Releasing a BitLocker recovery key: four steps, every time/);
  run('M5.ui = {}');
}

/* ------------------------------------------- names and Prove It safety */

// Everything this module's player and check add: the questions, options,
// feedback, the parts' own text and the fifth check question.
function addedText() {
  const source = fs.readFileSync(path.join(ROOT, 'portal/it-support-module-03-player.js'), 'utf8');
  const check = copy(run('ITS03_CHECK')).questions[4];
  return `${source}\n${JSON.stringify(check)}`;
}

function testNamesDontCollide() {
  const names = ['Farid', 'Delphine', 'Dmitri', 'Eszter', 'Ferran', 'Elodie', 'Fiona', 'Esme'];
  const added = addedText();
  names.forEach((name) => assert.match(added, new RegExp(`\\b${name}\\b`), `${name} is used`));
  const sim = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-data.js'), 'utf8');
  const others = ['ui/helpdesk.js', 'ui/helpdesk-coaches.js', ...fs.readdirSync(path.join(ROOT, 'portal')).filter((f) => /^it-support-module-\d+\.js$/.test(f) && f !== 'it-support-module-03.js').map((f) => `portal/${f}`)]
    .map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  names.forEach((name) => {
    assert.doesNotMatch(sim, new RegExp(`\\b${name}\\b`), `${name} is not in ui/helpdesk-data.js`);
    assert.doesNotMatch(others, new RegExp(`\\b${name}\\b`), `${name} is not used by another module or the simulator`);
  });
  // No new ticket or article numbers.
  assert.doesNotMatch(added, /\b(INC|RITM|KB)\d{7}\b|\bHD-\d{4}\b/);
}

// HD-2126 (a slow start-up from an unapproved startup app) is the Prove It:
// no check or part practices it.
function testProveItSafety() {
  const checks = [1, 2, 3].flatMap((n) => player[n].flatMap(questionsOf));
  const said = JSON.stringify(checks) + JSON.stringify(copy(run('ITS03_CHECK')).questions[4]);
  assert.doesNotMatch(said, /startup|start-up|Software Catalog|uninstall|replace(ment)? app|boot time|slow start|Event ID 100\b|Event ID 1000|\bHR\b/i);
  // The parts' own lines too (the reading text they show is as written).
  const parts = fs.readFileSync(path.join(ROOT, 'portal/it-support-module-03-player.js'), 'utf8');
  const partsCode = parts.slice(parts.indexOf('/* ---------------------------------------------------- Interactive parts */'));
  assert.doesNotMatch(partsCode, /startup|Software Catalog|uninstall|boot time|Event ID 100\b|Event ID 1000|\bHR\b/i);
  // The two pages that name startup apps have no part (5.1 page 1, 5.2 pages 1 and 2).
  [[1, 0], [2, 0], [2, 1]].forEach(([n, i]) => assert.ok(!player[n][i].swap && !player[n][i].after, `5.${n} page ${i + 1} has no interactive part`));
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin/ci-check.sh'), 'utf8'), /^node tests\/hdesk-m05-player\.test\.js$/m);
}

(async () => {
  testCoverage();
  testEveryPageDraws();
  await testGatingAndSave();
  await testFailedSave();
  testParts();
  testNamesDontCollide();
  testProveItSafety();
  testCiRunsThisFile();
  console.log('hdesk-m05-player tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
