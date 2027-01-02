// Module 10's Learn It player (portal/it-support-module-08-player.js), on the
// shared Help Desk engine.
//
//   - Every block of each reading is on exactly one page ("Reading N" heading
//     is the screen's own title; every page title is new text).
//   - Every check has 3 or more options; Next waits until each one is right.
//   - Each lesson saves its own done date (10.1 to 10.6 separately),
//     once, after its last check; a failed save keeps the answers and says so.
//     Each lesson's Done card shows its own "Coming up in your lab".
//   - The interactive parts show all the text they cover, after clicks.
//   - Every mention of a table or diagram on another page names its location.
//   - Example names never collide with the simulator, and no check or part
//     rehearses the Prove It ticket.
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
run("var M10 = HdeskLearn.get('its-08')");
ctx.render = () => {};
const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const player = run('ITS08_PLAYER');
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
const view = (u) => run(`MODULE_LABS['it-support/10']`).view(u, HD);
const open = (reading, page = 0) => run(`M10.player = { reading: ${reading}, page: ${page} }`);
const pick = (choice, question = 0) => run('M10.pick')(question, choice);
const questionsOf = (page) => [page.check, ...(page.more || [])];
const dateOf = (u, n) => run('itsReadingDate')(u, 'its-08', n);
const lessons = run('ITS08_LESSONS');
const READINGS = [1, 2, 3, 4, 5, 6];
function fresh(u, responder = () => ({ data: null, error: null })) {
  ctx.localStorage.clear();
  ctx.supabaseResponder = responder;
  run('itsReadingsSaving.clear(); itsReadingsFailed.clear(); M10.reset(); M10.ui = {}');
  view(u);
}
function answerAll(reading) {
  player[reading].forEach((page, i) => {
    open(reading, i);
    if (page.warm) run('M10.pickWarm')(page.warm.answer);
    questionsOf(page).forEach((check, q) => pick(check.answer, q));
  });
}
// Each lesson's own "What You'll Learn" list and "Coming up" line.
const head = (n) => run('M10.reading')(n);
const learnOf = (n) => head(n).head.learn || lessons.find((lesson) => lesson.blocks.includes(head(n).head)).learn;
const comingOf = (n) => head(n).head.comingUp || lessons.find((lesson) => lesson.blocks.includes(head(n).head)).comingUp;

function testCoverage() {
  // The saved reading keys: 1 to 3 are unchanged, and 4 sits in Lesson 10.1's blocks.
  assert.deepEqual(copy(run('itsReadingNumbersIn')(lessons.flatMap((lesson) => lesson.blocks))), [1, 4, 2, 3, 5, 6]);
  READINGS.forEach((reading) => {
    const { blocks } = head(reading);
    assert.ok(blocks.length > 5 && !blocks.some((b) => b.h), `reading ${reading} segment`);
    const shown = player[reading].flatMap((page) => page.at);
    assert.equal(shown.join(), Array.from(blocks, (_, i) => i).join(), `reading ${reading}: every block once, in order`);
    player[reading].forEach((page) => {
      assert.ok(page.title, 'a page title');
      assert.ok(Object.keys(page.swap || {}).length + Object.keys(page.after || {}).length > 0 || !page.swap, 'swap is not empty');
      [...Object.keys(page.swap || {}), ...Object.keys(page.after || {})].forEach((at) => assert.ok(page.at.includes(Number(at)), 'a part sits on a block of its page'));
      [...Object.values(page.swap || {}), ...Object.values(page.after || {})].forEach((name) => assert.equal(typeof run(`ITS08_PARTS.${name}`), 'function', `part ${name}`));
      questionsOf(page).forEach((check) => {
        assert.ok(check.options.length >= 3, `"${check.q}" has 3 or more options`);
        assert.ok(check.options[check.answer], 'the answer is an option');
        assert.equal(new Set(check.options.map(([line]) => line)).size, check.options.length, 'options differ');
        check.options.forEach(([, line]) => assert.ok(line, 'every option has a feedback line'));
      });
    });
  });
  assert.equal(READINGS.map((n) => head(n).blocks.length).join(), '19,21,9,30,19,19');
  // Pages and questions per page, as the plan lists them.
  assert.equal(READINGS.map((n) => player[n].length).join(), '5,7,4,4,3,3');
  assert.equal(READINGS.map((n) => player[n].map((page) => questionsOf(page).length).join('')).join(), '12213,1211111,2212,3333,333,333');
  // The page titles students see.
  const titles = (n) => copy(player[n].map((page) => page.title));
  assert.deepEqual(titles(1), ['A Guest on Their Screen', 'Quick Assist and Remote Support', 'The Other Remote Tools', 'Which Tool?', 'The Four Habits, Every Session']);
  assert.deepEqual(titles(2), ['A Problem You’ve Never Seen', 'One Hypothesis at a Time', 'When to Stop', 'Where Does the Clue Point?', 'Something About the Domain', 'Stop, Escalate and Hand Off', 'Commands in This Module']);
  assert.deepEqual(titles(3), ['Symptoms, Safety and Power', 'Power, Heat and the Board', 'Displays and Projectors', 'Display Checks at a Glance']);
  assert.deepEqual(titles(4), ['See the Other Screen: RDP, VNC and SPICE', 'The Road and the Text Tools: VPN, SSH and WinRM', 'RMM and the Tools From Other Companies', 'The Risk in Each One']);
  assert.deepEqual(titles(5), ['When the Power Misbehaves', 'Heat, Damp and Dust', 'Where It Goes When It’s Done']);
  assert.deepEqual(titles(6), ['Before Windows Starts', 'While It Is Running', 'Shape, Size and Dots']);
  // Interactive parts: at most one per page, on exactly the listed pages.
  const parts = READINGS.flatMap((n) => player[n].map((page, i) => [`${n}.${i + 1}`, [...Object.values(page.swap || {}), ...Object.values(page.after || {})].filter((name) => name !== 'shown')]));
  parts.forEach(([where, names]) => assert.ok(names.length <= 1, `${where}: one part at most`));
  assert.equal(parts.filter(([, names]) => names.length).map(([where]) => where).join(), '1.2,1.3,1.4,1.5,2.3,3.3,3.4,4.1,4.2,4.3,4.4,5.1,5.2,5.3,6.1,6.2,6.3');
}

// Where a table or diagram sits on another page, the text says where (the
// pages are 1-based).
function testLocations() {
  const at = (n, kind, number) => {
    const find = kind === 'table' ? (b) => b.table && b.table.caption.startsWith(`Table ${number} ·`) : (b) => b.diagram && run('ITS08_DIAGRAMS')[b.diagram].title.startsWith(`Diagram ${number} ·`);
    const index = head(n).blocks.findIndex(find);
    return player[n].findIndex((page) => page.at.includes(index)) + 1;
  };
  assert.deepEqual([at(1, 'diagram', 2), at(1, 'table', 1), at(1, 'table', 2)], [4, 3, 5]);
  assert.deepEqual([at(2, 'diagram', 3), at(2, 'table', 3), at(2, 'table', 4), at(2, 'diagram', 4), at(2, 'table', 7)], [2, 3, 5, 5, 7]);
  assert.deepEqual([at(3, 'table', 5), at(3, 'diagram', 5), at(3, 'table', 6)], [2, 3, 4]);
  const learn = (n) => learnOf(n).join('\n');
  assert.ok(learn(1).includes('(diagram 2 on page 4 of this lesson)'));
  assert.equal((learn(1).match(/\(Table 1 on page 3 of this lesson\)/g) || []).length, 2);
  assert.ok(learn(1).includes('(Table 2 on page 5 of this lesson)'));
  ['(diagram 3 on page 2 of this lesson)', '(Table 3 on page 3 of this lesson)', '(Table 4 and diagram 4 on page 5 of this lesson)', '(Table 7 on page 7 of this lesson)'].forEach((s) => assert.ok(learn(2).includes(s), s));
  ['(Table 5 on page 2 of this lesson)', '(Table 6 on page 4 of this lesson, diagram 5 on page 3 of this lesson)'].forEach((s) => assert.ok(learn(3).includes(s), s));
  const blocks = (n) => head(n).blocks;
  assert.ok(blocks(2)[10].p.includes('(Table 4 and diagram 4 on page 5 of this lesson)'));
  assert.ok(blocks(2)[17].p.includes('(Table 3 on page 3 of this lesson)'));
  assert.ok(blocks(3)[1].p.includes('(Table 5 on page 2 of this lesson)'));
  assert.ok(blocks(3)[4].p.includes('(Table 6 on page 4 of this lesson, diagram 5)'));
  assert.ok(run('ITS08_DIAGRAMS').loop.out.text.includes('(Table 3 on page 3 of this lesson)'));
  assert.ok(blocks(3)[2].ul.at(-1).includes('(Table 4 in Lesson 10.2)'), 'Reading 3’s last bullet names the table and Lesson 10.2');
  // The guided lab's coach points at Module 10's lessons.
  const coaches = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-coaches.js'), 'utf8');
  ['(Table 2 in Lesson 10.1)', '(diagram 2 in Lesson 10.1)', '(Table 4 in Lesson 10.2)', '(Table 3 in Lesson 10.2)', '(Table 1 in Lesson 10.1; Module 9’s ports)'].forEach((s) => assert.ok(coaches.includes(s), s));
  assert.ok(!coaches.includes('(Module 9; Table 4)'));
}

function testEveryPageDraws() {
  const u = user('draw');
  fresh(u);
  READINGS.forEach((reading) => player[reading].forEach((page, i) => {
    open(reading, i);
    const html = view(u);
    assert.match(html, new RegExp(`Page ${i + 1} of ${player[reading].length}`));
    assert.match(html, new RegExp(`Learn It · Lesson 10\\.${reading}<`));
    assert.match(html, /Check Your Understanding/);
    const text = html.replace(/<[^>]+>/g, ' ');
    assert.doesNotMatch(text, /undefined|\[object|\*\*|`|Reading \d/, `reading ${reading} page ${i + 1}`);
    // What You'll Learn: each lesson's own list, on its page 1 only.
    const learn = html.includes('What You’ll Learn');
    assert.equal(learn, i === 0, `lesson ${reading} page ${i + 1}: What You’ll Learn`);
    if (learn) learnOf(reading).forEach((line) => assert.ok(words(html).includes(plain(line).trim()), line));
  }));
  open(2, 0);
  assert.match(view(u), /<h1[^>]*>10\.2 · The Method on a Problem You’ve Never Seen<\/h1>/);
}

async function testGatingAndSave() {
  const u = user('gate');
  fresh(u);
  open(1);
  let html = view(u);
  assert.match(html, /0 of 5 Complete/);
  assert.match(html, /data-hdl-page="1" data-k="forward" disabled/);
  pick(0);
  html = view(u);
  assert.match(html, /Not quite\./);
  assert.ok(!html.includes(esc(player[1][0].check.options[1][1])), 'a wrong pick never shows the right answer’s line');
  pick(player[1][0].check.answer);
  assert.match(view(u), /Correct\.[\s\S]*data-hdl-page="1" data-k="forward">Next Page/);
  // A page with three checks stays locked until all three are right.
  open(1, 4);
  pick(player[1][4].check.answer, 0);
  pick(player[1][4].more[0].answer, 1);
  assert.match(view(u), /data-k="forward" disabled/, 'two of three right is not enough');
  assert.equal(dateOf(u, 1), '', 'one page is not the lesson');

  answerAll(1);
  assert.match(view(u), /Saving…/);
  assert.equal(dateOf(u, 1), '', 'not done until the write is confirmed');
  await flush();
  assert.match(dateOf(u, 1), /^\d{4}-/);
  html = view(u);
  assert.match(html, /10\.1 · Done[\s\S]*You Finished the Lesson[\s\S]*All 9 checks answered/);
  assert.ok(html.includes(esc(comingOf(1))), '10.1’s Done card shows its own Coming up');
  assert.match(html, /Next: 10\.2 · The Method on a Problem You’ve Never Seen/);

  answerAll(2);
  await flush();
  open(2, 6);
  html = view(u);
  assert.match(html, /10\.2 · Done/);
  assert.ok(html.includes(esc(comingOf(2))), '10.2’s own Coming up');
  assert.ok(!html.includes(esc(comingOf(3))), 'not 10.3’s');
  assert.match(html, /Next: 10\.3 · Power, Heat, and Displays at Tier 1/);
  answerAll(3);
  await flush();
  open(3, 3);
  html = view(u);
  assert.match(html, /10\.3 · Done/);
  assert.ok(html.includes(esc(comingOf(3))), '10.3’s own Coming up');
  assert.match(html, /Next: 10\.4 · Remote Access Methods and Their Risks/);
  for (const n of [4, 5, 6]) {
    answerAll(n);
    await flush();
  }
  open(6, 2);
  assert.match(view(u), /10\.6 · Done[\s\S]*Next: 10\.7 · Knowledge Check/);
  // Each reading has its own saved date.
  READINGS.forEach((n) => assert.match(dateOf(u, n), /^\d{4}-/, `its-08-reading-${n}`));
  // Module Home shows Done for each lesson separately, and after a reload.
  run('M10.reset()');
  const home = view(u);
  READINGS.forEach((n) => assert.match(home, new RegExp(`class="hdl-row is-done" href="[^"]*" data-hdl-go="its08-reading-${n}"`), `10.${n} is Done on Module Home`));
}

// Only one lesson done: the other two rows stay to do.
async function testLessonsSaveSeparately() {
  const u = user('apart');
  fresh(u);
  answerAll(2);
  await flush();
  run('M10.reset()');
  const home = view(u);
  assert.match(home, /class="hdl-row is-done" href="[^"]*" data-hdl-go="its08-reading-2"/);
  assert.doesNotMatch(home, /class="hdl-row is-done" href="[^"]*" data-hdl-go="its08-reading-(1|3|4|5|6)"/);
  assert.match(dateOf(u, 2), /^\d{4}-/);
  assert.equal(dateOf(u, 1), '');
  assert.equal(dateOf(u, 3), '');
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
// A block's text as the page shows it (code and emphasis marks dropped).
const plain = (text) => words(esc(text).replace(/`|\*\*/g, ''));
const pageWords = (u, reading, page) => { open(reading, page); return words(view(u)); };
const all = (n) => JSON.stringify(Array.from({ length: n }, (_, i) => String(i)));
// An explorer: each row's button, and every cell once its row is clicked.
function exploreAll(u, reading, page, key, table, noun, label) {
  run('M10.ui = {}');
  let html = (open(reading, page), view(u));
  assert.ok(words(html).includes(plain(`${table.caption}. ${label}`)), 'the label: caption plus the hint');
  assert.equal((html.match(new RegExp(`data-hdl-add="${key}"`, 'g')) || []).length, table.rows.length, 'one button per row');
  assert.match(html, new RegExp(`0 of ${table.rows.length}${noun ? ` ${noun}` : ''} explored`));
  assert.doesNotMatch(html, /<table class="its10-table/, 'the table shows as buttons');
  table.rows.forEach((row, i) => {
    run(`M10.ui = { ${key}: ${all(table.rows.length)}, '${key}-current': '${i}' }`);
    const shown = pageWords(u, reading, page);
    row.forEach((cell) => assert.ok(shown.includes(plain(cell).trim()), `row ${i + 1} shows ${cell.slice(0, 30)}`));
    table.head.slice(1).forEach((name) => assert.ok(shown.includes(`${name}:`), `the detail names ${name}`));
  });
  assert.match(view(u), new RegExp(`${table.rows.length} of ${table.rows.length}${noun ? ` ${noun}` : ''} explored`));
  run('M10.ui = {}');
}

function testParts() {
  const u = user('parts');
  fresh(u);
  const r1 = head(1).blocks;
  const r2 = head(2).blocks;
  const r3 = head(3).blocks;

  // Flip cards, 10.1 page 2: two fronts, then each back shows its lead-in and its whole list.
  let html = (open(1, 1), view(u));
  ['Quick Assist', 'Remote Support'].forEach((front) => assert.match(html, new RegExp(`<strong>${front}</strong>`)));
  assert.match(html, /Click to see how it works →/);
  [3, 4, 5, 6].forEach((i) => assert.ok(!words(html).includes(plain(r1[i].p || r1[i].ul[0]).trim()), 'backs are closed at first'));
  run("M10.ui = { remote: ['0', '1'] }");
  const cards = pageWords(u, 1, 1);
  [3, 5].forEach((i) => assert.equal(cards.split(plain(r1[i].p).trim()).length - 1, 1, `block ${i + 2} shows once`));
  [4, 6].forEach((i) => r1[i].ul.forEach((item) => assert.equal(cards.split(plain(item).trim()).length - 1, 1, `${item.slice(0, 30)} shows once`)));

  // Explorer over Table 1, 10.1 page 3.
  exploreAll(u, 1, 2, 'tools', r1[10].table, 'tools', 'Click each tool to see what it does and when Northstar uses it.');
  assert.match((open(1, 2), view(u)), /0 of 7 tools explored/);

  // State picker, 10.1 page 4: three buttons, each shows its bullet; diagram 2 stays below.
  run('M10.ui = {}');
  html = (open(1, 3), view(u));
  assert.match(html, /Try it: what state is the PC in\?/);
  ['Signed in', 'Stuck at sign-in', 'Off or not starting'].forEach((name) => assert.match(html, new RegExp(`data-hdl-set="pcState" data-value="\\d" data-k="pcState:\\d" aria-pressed="false">${name}<`)));
  r1[12].ul.forEach((item) => assert.ok(!words(html).includes(plain(item).trim()), 'bullets are hidden at first'));
  r1[12].ul.forEach((item, i) => {
    run(`M10.ui = { pcState: '${i}' }`);
    assert.ok(pageWords(u, 1, 3).includes(plain(item).trim()), `the button shows ${item.slice(0, 30)}`);
  });
  assert.match(view(u), /Diagram 2 · Which tool\?/, 'diagram 2 stays');
  run('M10.ui = {}');

  // Walkthrough, 10.1 page 5: Habit 1 to Habit 4 unlock in order; Table 2 stays a table.
  html = (open(1, 4), view(u));
  assert.match(html, /Walk through one session, one habit at a time\./);
  assert.match(html, /1 of 4 steps/);
  assert.match(html, /data-hdl-set="habits" data-value="2" data-k="habits-next">Habit 2</);
  assert.ok(!words(html).includes(plain(r1[15].ol[1]).trim()), 'the next habit is hidden');
  run("M10.ui = { habits: '4' }");
  const habits = pageWords(u, 1, 4);
  assert.match(habits, /4 of 4 steps/);
  assert.doesNotMatch(view(u), /habits-next/, 'no button once every habit shows');
  r1[15].ol.forEach((item, i) => { assert.ok(habits.includes(plain(item).trim()), `habit: ${item.slice(0, 30)}`); assert.ok(habits.includes(`Habit ${i + 1}`)); });
  assert.match(view(u), /<table class="its10-table/, 'Table 2 stays a plain table');
  run('M10.ui = {}');

  // Explorer over Table 3, 10.2 page 3.
  exploreAll(u, 2, 2, 'stop', r2[9].table, '', 'Click each reason to stop.');
  assert.match((open(2, 2), view(u)), /0 of 5 explored/);

  // Flip cards, 10.3 page 3: nine fronts, each back is its bullet whole.
  html = (open(3, 2), view(u));
  ['No signal', 'Cabling', 'Fuzzy picture', 'No sound', 'Colors and flicker', 'Dim image', 'Burned-out bulb', 'Shuts itself off', 'Dead pixels and burn-in'].forEach((front) => assert.match(html, new RegExp(`<strong>${front}</strong>`)));
  r3[5].ul.forEach((item) => assert.ok(!words(html).includes(plain(item).trim()), 'backs are closed at first'));
  run(`M10.ui = { display: ${all(9)} }`);
  const shown = pageWords(u, 3, 2);
  r3[5].ul.forEach((item) => assert.equal(shown.split(plain(item).trim()).length - 1, 1, `${item.slice(0, 30)} shows once`));
  assert.match(view(u), /Diagram 5 · No picture on the big screen\?/, 'diagram 5 stays');
  run('M10.ui = {}');

  // Explorer over Table 6, 10.3 page 4.
  exploreAll(u, 3, 3, 'symptoms', r3[8].table, 'symptoms', 'Click each symptom to see the likely cause and your checks.');
  assert.match((open(3, 3), view(u)), /0 of 10 symptoms explored/);

  // Pages with no part show Tables 4, 5 and 7 as plain tables.
  [[2, 4, 4], [2, 6, 7], [3, 1, 5]].forEach(([n, i, t]) => assert.match((open(n, i), view(u)), new RegExp(`<caption>Table ${t} ·`)));

  // The two parts that redraw a table in 10.4 and 10.5 still show every cell.
  [[4, 2, 17], [5, 2, 13]].forEach(([n, i, at]) => {
    const redrawn = pageWords(u, n, i);
    head(n).blocks[at].table.rows.flat().forEach((cell) => assert.ok(redrawn.includes(plain(cell).trim()), `10.${n}: ${cell}`));
  });
  // Every cell of the encryption grid opens.
  run(`M10.ui = { encrypted: ${all(5)} }`);
  const grid = pageWords(u, 4, 3);
  ['Yes, always', 'Yes. That is its job', 'Often no. Tunnel it'].forEach((cell) => assert.ok(grid.includes(cell), cell));
  // The projector drawing has words for both states.
  run('M10.ui = {}');
  assert.match(pageWords(u, 6, 2), /Leaning back: the picture is wide at the top/);
  run("M10.ui = { keystone: 'level' }");
  assert.match(pageWords(u, 6, 2), /Level: the same picture is a clean rectangle/);
  run('M10.ui = {}');
}

// Every diagram draws in both layouts with its number and every word, and the
// session and screen diagrams keep their text inside the picture.
function testDiagrams() {
  const u = user('diagrams');
  fresh(u);
  const data = run('ITS08_DIAGRAMS');
  const pages = { session: [1, 0], tool: [1, 3], loop: [2, 1], domain: [2, 4], screen: [3, 2] };
  Object.entries(pages).forEach(([key, [n, i]], k) => {
    const html = (open(n, i), view(u));
    assert.ok(html.includes(`Diagram ${k + 1} · `), `${key} is diagram ${k + 1}`);
    assert.equal((html.match(new RegExp(`<svg class="its01-dg-(wide|narrow)"[^>]*aria-describedby="its08-dg-${key}-desc"`, 'g')) || []).length, 2, `${key}: wide and narrow`);
    const svg = html.slice(html.indexOf(`data-hdl-diagram="${key}"`), html.indexOf('</figure>', html.indexOf(`data-hdl-diagram="${key}"`)));
    assert.doesNotMatch(svg, /undefined|NaN/, key);
    // Every text line sits inside the viewBox.
    [...svg.matchAll(/<svg class="its01-dg-(wide|narrow)" viewBox="0 0 (\d+) (\d+)"[\s\S]*?<\/svg>/g)].forEach((m) => {
      [...m[0].matchAll(/<text[^>]* x="([\d.]+)"[^>]*>([^<]*)<\/text>/g)].forEach((t) => assert.ok(Number(t[1]) < Number(m[2]), `${key} ${m[1]}: "${t[2]}" starts inside`));
    });
  });
  assert.match(run('its08DiagramWords')('loop'), /Stop and escalate \(Table 3 on page 3 of this lesson\)/);
  assert.equal(Object.keys(data).length, 5);
}

/* ------------------------------------------- names and Prove It safety */

function testNamesDontCollide() {
  const source = fs.readFileSync(path.join(ROOT, 'portal/it-support-module-08-player.js'), 'utf8');
  const sim = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-data.js'), 'utf8');
  // No person, device or company name is new, and no ticket or article number.
  assert.doesNotMatch(source, /\b(INC|RITM|KB|SR|WO)-?\d{4,7}\b|\bHD-\d{4}\b/);
  const checks = copy(run('ITS08_CHECKS'));
  const said = JSON.stringify(checks);
  assert.doesNotMatch(said, /\b(INC|RITM)\d{7}\b|\bHD-\d{4}\b/);
  // No person's name from the simulator's data appears in a check or part.
  const firstNames = new Set([...sim.matchAll(/employeeId:'[^']*'[^}]*?\bname:'([A-Z][a-z]+) [A-Z][a-z]+/g)].map((m) => m[1]));
  assert.ok(firstNames.size > 20, 'the simulator’s people were found');
  firstNames.forEach((name) => {
    assert.doesNotMatch(source, new RegExp(`\\b${name}\\b`), `${name} is not in the player`);
  });
  // The words of the player are not added to the simulator's data.
  const examples = [...source.matchAll(/q: '([^']{25,})'/g)].map((m) => m[1]);
  examples.forEach((q) => assert.ok(!sim.includes(q), `"${q.slice(0, 40)}…" is not in ui/helpdesk-data.js`));
}

// No check or part practices these topics. The reading text about them shows as
// written. One approved A+ Check question is exempt, matched by its exact words
// (added 2027-01-02).
const APPROVED_QUESTION = 'A desktop was unplugged in storage for a year. It starts up thinking it is three years ago. After a time sync the clock is right, but the next morning it is wrong again. What is most likely failing?';
function testProveItSafety() {
  const trap = /clock|CMOS|battery|w32tm|time and\/or date|time or date|certificate|secure ?channel|trust relationship|Kerberos|time ?sync|machine account/i;
  // Lessons 10.5 and 10.6, their activities and the 10.9 check use a shorter list.
  const besideBattery = new RegExp(trap.source.replace('battery|', ''), 'i');
  const filterFor = (n) => (n >= 5 ? besideBattery : trap);
  READINGS.forEach((n) => player[n].forEach((page, i) => {
    assert.doesNotMatch(JSON.stringify(questionsOf(page)), filterFor(n), `10.${n} page ${i + 1}`);
    // Lesson 10.4's first warm-up is exempt.
    if (page.warm && `${n}.${i + 1}` !== '4.1') assert.doesNotMatch(JSON.stringify(page.warm), filterFor(n), `10.${n} warm-up`);
  }));
  const { remote, ...others } = copy(run('ITS08_CHECKS'));
  assert.equal(others.aplus.questions.filter((q) => q.q === APPROVED_QUESTION).length, 1, 'the approved question, once');
  others.aplus.questions = others.aplus.questions.filter((q) => q.q !== APPROVED_QUESTION);
  assert.doesNotMatch(JSON.stringify(others), trap);
  assert.doesNotMatch(JSON.stringify(remote), besideBattery);
  Object.keys(run('ITS08_PARTS')).forEach((name) => assert.doesNotMatch(String(run(`ITS08_PARTS.${name}`)), name === 'wasteFinder' ? besideBattery : trap, name));
  // Tables 4, 5 and 7 and the pages around the clock text have no part.
  [[2, 3], [2, 4], [2, 6], [3, 1]].forEach(([n, i]) => assert.ok(!player[n][i].swap && !player[n][i].after, `10.${n} page ${i + 1} has no interactive part`));
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin/ci-check.sh'), 'utf8'), /^node tests\/hdesk-m10-player\.test\.js$/m);
}

(async () => {
  testCoverage();
  testLocations();
  testEveryPageDraws();
  await testGatingAndSave();
  await testLessonsSaveSeparately();
  await testFailedSave();
  testParts();
  testDiagrams();
  testNamesDontCollide();
  testProveItSafety();
  testCiRunsThisFile();
  console.log('hdesk-m10-player tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
