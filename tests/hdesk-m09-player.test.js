// Module 9's Learn It player (portal/it-support-module-04-player.js), on the
// shared Help Desk engine.
//
//   - Every block of each of the five readings is on exactly one page, in
//     order (the "Reading N" heading is the screen's own title).
//   - Every page check has 3 or more options and exactly one right choice, and
//     its feedback never names the right choice. Next waits until each one is
//     right.
//   - The last right check saves the reading's existing done date, once; a
//     failed save keeps the answers and says so. Readings 1 and 2 share one
//     filed lesson but each keeps its own done line, and both survive a reload.
//   - Each reading shows its own "What You'll Learn" on its first page and its
//     own "Coming up" on its Done card.
//   - The interactive parts show all the text they cover, after clicks.
//   - New example names never collide with the simulator or other modules, and
//     nothing here rehearses the Prove It ticket.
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
// Questions and choices come in their written order.
run('HdeskLearn.random = () => 0.999999');
run("var M9 = HdeskLearn.get('its-04')");
ctx.render = () => {};
const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const player = run('ITS04_PLAYER');
const copy = (value) => JSON.parse(JSON.stringify(value));
const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const READINGS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
// The order the lessons file holds them in: 9.6 to 9.9 (added 2026-12-30) sit
// inside the four filed lessons.
const FILED_ORDER = [1, 2, 6, 3, 4, 8, 5, 7, 9];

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
const view = (u) => run(`MODULE_LABS['it-support/9']`).view(u, HD);
const open = (reading, page = 0) => run(`M9.player = { reading: ${reading}, page: ${page} }`);
const pick = (choice, question = 0) => run('M9.pick')(question, choice);
const questionsOf = (page) => [page.check, ...(page.more || [])];
const dateOf = (u, n) => run('itsReadingDate')(u, 'its-04', n);
const lessons = run('ITS04_ENGINE_LESSONS');
const readingHeads = lessons.flatMap((lesson) => lesson.blocks.filter((block) => block.h));
const headOf = (reading) => readingHeads[FILED_ORDER.indexOf(reading)];
function fresh(u, responder = () => ({ data: null, error: null })) {
  ctx.localStorage.clear();
  ctx.supabaseResponder = responder;
  run('itsReadingsSaving.clear(); itsReadingsFailed.clear(); M9.reset(); M9.ui = {}');
  view(u);
}
function answerAll(reading) {
  player[reading].forEach((page, i) => { open(reading, i); if (page.warm) run('M9.pickWarm')(page.warm.answer); questionsOf(page).forEach((check, q) => pick(check.answer, q)); });
}

/* -------------------------------------------------------------- coverage */

function testCoverage() {
  // The saved reading keys its-04-reading-1..5 are unchanged; 6 to 9 are new.
  assert.deepEqual(copy(run('itsReadingNumbersIn')(lessons.flatMap((lesson) => lesson.blocks))), FILED_ORDER);
  assert.deepEqual([...FILED_ORDER].sort((a, b) => a - b), READINGS);
  READINGS.forEach((reading) => {
    const { blocks } = run('M9.reading')(reading);
    assert.ok(blocks.length > 5 && !blocks.some((b) => b.h), `reading ${reading} segment`);
    const shown = player[reading].flatMap((page) => [...(page.h === undefined ? [] : [page.h]), ...page.at]);
    assert.equal(shown.join(), Array.from(blocks, (_, i) => i).join(), `reading ${reading}: every block once, in order`);
    player[reading].forEach((page) => {
      assert.ok(page.title, 'a page title: no Module 9 reading has an h5');
      [...Object.keys(page.swap || {}), ...Object.keys(page.after || {})].forEach((at) => assert.ok(page.at.includes(Number(at)), 'a part sits on a block of its page'));
      [...Object.values(page.swap || {}), ...Object.values(page.after || {})].forEach((name) => assert.equal(typeof run(`ITS04_PARTS.${name}`), 'function', `part ${name}`));
      [page.warm, ...questionsOf(page)].filter(Boolean).forEach((check) => {
        assert.ok(check.options.length >= 3, `"${check.q}" has 3 or more options`);
        assert.ok(check.options[check.answer], 'the answer is an option');
        assert.ok(check.answer >= 0, `"${check.q}" has exactly one ✓`);
        check.options.forEach(([choice, line], i) => {
          assert.ok(choice && line, 'every option has a choice and a feedback line');
          // A wrong choice's feedback never says what the right choice is.
          if (i !== check.answer) assert.ok(!line.toLowerCase().includes(check.options[check.answer][0].toLowerCase()), `"${line}" names the right choice`);
        });
      });
    });
  });
  // A question written with two ✓ (or none) has no answer, so the check above fails on it.
  const its04Q = run('its04Q');
  assert.equal(its04Q('Q?', '✓ A — a', '✓ B — b', '✗ C — c').answer, -1, 'two ✓ is refused');
  assert.equal(its04Q('Q?', '✗ A — a', '✗ B — b', '✗ C — c').answer, -1, 'no ✓ is refused');
  assert.equal(its04Q('Q?', '✗ A — a', '✓ B — b', '✗ C — c').answer, 1, 'one ✓ is the answer');
  // Pages and questions per page, as the plan lists them.
  assert.equal(READINGS.map((n) => player[n].length).join(), '10,4,8,7,4,4,4,2,3');
  assert.equal(READINGS.map((n) => player[n].map((page) => questionsOf(page).length).join('')).join(), '1121111111,1111,11211211,1111121,1111,3333,3333,33,333');
  assert.equal(READINGS.reduce((sum, n) => sum + player[n].reduce((s, page) => s + questionsOf(page).length, 0), 0), 76, '76 page checks in all');
  const titles = (n) => copy(player[n].map((page) => page.title));
  assert.deepEqual(titles(1), ['The Path to the Router', 'Power, Wi-Fi and the Router', 'How the Internet Arrives, and Network Sizes', 'Cables and Their Connectors', 'Who Does the Physical Work', 'The Boxes on the Way Out', 'Cables and Connectors at a Glance', 'Tools You’ll Hear About', 'Connections and Network Types', 'The Whole Path, and Name It']);
  assert.deepEqual(titles(2), ['Four Numbers Every Device Needs', 'Private, Public and IPv6', 'How an Address Arrives', 'Read an Address']);
  assert.deepEqual(titles(3), ['The Six Questions', 'Problems That Aren’t “Down”', 'Ports, TCP and UDP', 'Two Rules and Your Fixes', 'The Checklist at a Glance', 'Read the Output', 'Ports You’ll Meet', 'The Commands']);
  assert.deepEqual(titles(4), ['The Three Bands', 'Settings, Standards and Short Range', 'Northstar’s Two Networks', 'DHCP from the Desk', 'DNS from the Desk', 'Bands and Standards at a Glance', 'Networks, Radios and Names']);
  assert.deepEqual(titles(5), ['The VPN', 'Joining the Domain', 'Saying It Plainly', 'When a Join Fails']);
  assert.deepEqual(titles(6), ['Copper Cable: How Fast, How Far', 'Fiber, USB and Thunderbolt', 'Wi-Fi by Letter, and Power Down the Cable', 'Test Yourself First, Then the Network']);
  assert.deepEqual(titles(7), ['Domain or Workgroup, and What Is Shared', 'The Four Numbers, Set by Hand or Automatically', 'Four Ways to Connect, and the Metered Switch', 'Trust: Network Profile, Firewall and Proxy']);
  assert.deepEqual(titles(8), ['WPA2, WPA3, TKIP and AES', 'Who Checks the Sign-In']);
  assert.deepEqual(titles(9), ['Router Settings', 'Wireless Settings', 'Firewall Settings: Which Doors Are Open']);
}

function testEveryPageDraws() {
  const u = user('draw');
  fresh(u);
  READINGS.forEach((reading) => player[reading].forEach((page, i) => {
    open(reading, i);
    const html = view(u);
    assert.match(html, new RegExp(`Page ${i + 1} of ${player[reading].length}`));
    assert.match(html, new RegExp(`Learn It · Lesson 9\\.${reading}<`));
    assert.match(html, /Check Your Understanding/);
    const text = html.replace(/<[^>]+>/g, ' ');
    // (The `***` in the nslookup output on 9.3 page 6 is real text, not a bold mark.)
    assert.doesNotMatch(text, /undefined|\[object|(?<!\*)\*\*(?!\*)|`|Reading \d/, `reading ${reading} page ${i + 1}`);
    // Each reading's own What You'll Learn shows on its first page, never later.
    const learn = html.includes('What You’ll Learn');
    assert.equal(learn, i === 0, `reading ${reading} page ${i + 1}: What You’ll Learn`);
    if (learn) headOf(reading).learn.forEach((line) => assert.ok(words(html).includes(plain(line)), line));
  }));
  // Commands in a page show as code.
  open(3, 7);
  assert.match(view(u), /<code class="hdl-code">ipconfig \/all<\/code>/);
}

/* ------------------------------------------------- gating, saving, reload */

async function testGatingAndSave() {
  const u = user('gate');
  fresh(u);
  open(1);
  let html = view(u);
  assert.match(html, /0 of 10 Complete/);
  assert.match(html, /data-hdl-page="1" data-k="forward" disabled/);
  pick(0);
  html = view(u);
  assert.match(html, /Not quite\./);
  assert.ok(!html.includes(esc(player[1][0].check.options[1][1])), 'a wrong pick never shows the right answer’s line');
  assert.match(view(u), /data-k="forward" disabled/, 'a wrong pick does not open the next page');
  pick(player[1][0].check.answer);
  assert.match(view(u), /Correct\.[\s\S]*data-hdl-page="1" data-k="forward">Next Page/);
  assert.equal(dateOf(u, 1), '', 'one page is not the lesson');

  // Page 3 has two questions: one right is not enough.
  open(1, 2);
  pick(player[1][2].check.answer, 0);
  assert.match(view(u), /data-k="forward" disabled/, 'one of two questions right is not enough');
  pick(player[1][2].more[0].answer, 1);
  assert.match(view(u), /data-k="forward">Next Page/);

  answerAll(1);
  assert.match(view(u), /Saving…/);
  assert.equal(dateOf(u, 1), '', 'not done until the write is confirmed');
  await flush();
  assert.match(dateOf(u, 1), /^\d{4}-/);
  html = view(u);
  assert.match(html, /9\.1 · Done[\s\S]*You Finished the Lesson[\s\S]*All 11 checks answered/);
  assert.ok(html.includes(esc(headOf(1).comingUp)), '9.1’s Done card shows its own Coming up');
  assert.match(html, /Next: 9\.2 · Addresses/);
  assert.equal(dateOf(u, 2), '', '9.2 is not done by finishing 9.1: one filed lesson, two readings');

  answerAll(2);
  await flush();
  html = view(u);
  assert.match(html, /9\.2 · Done/);
  assert.ok(html.includes(esc(headOf(2).comingUp)), '9.2’s Done card shows its own Coming up');
  assert.ok(!html.includes(esc(headOf(1).comingUp)), 'and not 9.1’s');
  assert.match(html, /Next: 9\.3 · The Connectivity Checklist/);
  READINGS.slice(2).forEach((n) => { answerAll(n); });
  // The saves queue behind each other: seven need more turns than one flush gives.
  for (let i = 0; i < 4; i += 1) await flush();
  READINGS.forEach((n) => assert.match(dateOf(u, n), /^\d{4}-/, `its-04-reading-${n}`));
  html = (open(5, 3), view(u));
  assert.match(html, /9\.5 · Done/);
  assert.match(html, /Next: 9\.6 · Speeds, Distances and Power/);
  html = (open(9, 2), view(u));
  assert.match(html, /9\.9 · Done/);
  assert.match(html, /Next: 9\.10 · Knowledge Check/);
}

// Readings 1 and 2 are one filed lesson (its-04-lesson-01): each reading
// keeps its own done line on Module Home, and both survive a reload.
async function testBothReadingsSurviveReload() {
  const u = user('reload');
  fresh(u);
  answerAll(1);
  answerAll(2);
  await flush();
  run('M9.reset(); M9.loadedFor = null; M9.screen = null; M9.player = null');
  const home = view(u);
  const row = (n) => new RegExp(`<a class="hdl-row is-(\\w+)" href="[^"]*" data-hdl-go="its04-reading-${n}">`).exec(home)[1];
  assert.deepEqual(READINGS.map(row), ['done', 'done', 'next', 'todo', 'todo', 'todo', 'todo', 'todo', 'todo'], 'both lines of the shared lesson stay Done after a reload');
  assert.match(dateOf(u, 1), /^\d{4}-/);
  assert.match(dateOf(u, 2), /^\d{4}-/);
  assert.match(home, /2\/13 Done/);
}

async function testFailedSave() {
  const u = user('fail');
  fresh(u, (call) => (call.table === 'module_progress' && ['insert', 'update'].includes(call.op)
    ? { data: null, error: { message: 'offline' } } : { data: null, error: null }));
  const log = ctx.console.error;
  ctx.console.error = () => {};
  answerAll(5);
  await flush();
  ctx.console.error = log;
  assert.equal(dateOf(u, 5), '');
  open(5, 3);
  assert.match(view(u), /That didn’t save, so this lesson is not marked done yet[\s\S]*Try Again/);
  assert.match(view(u), /4 of 4 Complete/, 'the answers are kept');
  ctx.supabaseResponder = () => ({ data: null, error: null });
}

/* ---------------------------------------------------- interactive parts */

const words = (html) => html.replace(/<\/?(code|strong)[^>]*>/g, '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ');
// A block's text as the page shows it (code and bold marks dropped).
const plain = (text) => words(esc(text).replace(/`|(?<!\*)\*\*(?!\*)/g, '')).trim();

// The page memory each part needs to show every click's text, one state at a
// time: a part's buttons show one detail, so each state is drawn in turn.
const current = (key, n) => Array.from({ length: n }, (_, i) => ({ [`${key}-current`]: String(i), [key]: [String(i)] }));
const allOpen = (key, n) => [{ [key]: Array.from({ length: n }, (_, i) => String(i)) }];
const PART_STATES = {
  pipeline: () => current('pipeline', 4),
  power: () => allOpen('power', 3),
  sizes: () => [{ sizes: '6' }],
  boxes: () => current('boxes', 8),
  cables: () => current('cables', 9),
  tools: () => current('tools', 8),
  numbers: () => current('numbers', 5),
  steps: () => [{ steps: '6' }],
  problems: () => allOpen('problems', 6),
  output: () => current('output', 12),
  commands: () => current('commands', 9),
  bands: () => [0, 1, 2].map((i) => ({ band: String(i) })),
  bandGrid: () => [1, 2, 3].flatMap((x) => [0, 1, 2, 3].map((y) => ({ grid: `${y}.${x}` }))),
  join: () => current('join', 4),
  voice: () => [{ voice: 'tech' }, { voice: 'user' }],
  errors: () => current('errors', 3),
  settings: () => current('settings', 4),
};
// Everything the page shows, over every state its part can be in.
function pageWords(u, reading, page) {
  const part = Object.values(player[reading][page].swap || {}).find((name) => PART_STATES[name]);
  const states = part ? [{}, ...PART_STATES[part]()] : [{}];
  const out = states.map((state) => { run(`M9.ui = ${JSON.stringify(state)}`); open(reading, page); return words(view(u)); });
  run('M9.ui = {}');
  return out.join(' ');
}
// The text units of a block: paragraphs, list items, note paragraphs and table cells.
// An explorer names each row by its first cell, so the first column's heading is not drawn.
function unitsOf(block, explored) {
  if (block.p) return [block.p];
  if (block.ul || block.ol) return block.ul || block.ol;
  if (block.note) return [block.note.title, ...[].concat(block.note.text)];
  if (block.table) return [block.table.caption, ...block.table.head.slice(explored ? 1 : 0), ...block.table.rows.flat()].filter(Boolean);
  return [];
}

// Every block's text shows after the part's clicks, and on a page with no part it shows once.
function testPartsShowAllText() {
  const u = user('parts');
  fresh(u);
  READINGS.forEach((reading) => {
    const { blocks } = run('M9.reading')(reading);
    player[reading].forEach((page, i) => {
      const all = pageWords(u, reading, i);
      // A paragraph may show a sentence or clause at a time (the pipeline's steps, the DHCP flow's
      // two branches): every piece must show.
      const shows = (unit) => all.includes(plain(unit)) || unit.split(/[.;] /).every((sentence) => all.includes(plain(sentence)));
      page.at.forEach((at) => unitsOf(blocks[at], Boolean(page.swap && page.swap[at])).forEach((unit) => assert.ok(shows(unit), `reading ${reading} page ${i + 1} block ${at}: shows "${unit}"`)));
      if (page.swap) return;
      const once = (open(reading, i), words(view(u)));
      page.at.forEach((at) => { if (blocks[at].p || blocks[at].ul || blocks[at].ol) unitsOf(blocks[at]).forEach((unit) => assert.equal(once.split(plain(unit)).length - 1, 1, `reading ${reading} page ${i + 1}: "${unit}" shows once`)); });
    });
  });
}

function testParts() {
  const u = user('parts2');
  fresh(u);
  const r1 = run('M9.reading')(1).blocks;
  const r3 = run('M9.reading')(3).blocks;
  const r4 = run('M9.reading')(4).blocks;

  // Pipeline, 9.1 page 1: four steps, details closed until clicked, blocks 3 and 4 as written.
  open(1, 0);
  let html = view(u);
  ['Network interface card (NIC)', 'Wall jack', 'Patch panel', 'Switch'].forEach((name) => assert.ok(html.includes(`<span>${name}</span>`), `step ${name}`));
  assert.match(html, /Follow the cable out of the PC\. Click each step\./);
  assert.ok(!html.includes(esc(r1[1].p.split('. ')[0])), 'details are closed at first');
  assert.match(html, /0 of 4 steps explored/);

  // Flip cards, 9.1 page 2: three fronts; the backs are blocks 7 to 9 word for word.
  open(1, 1);
  html = view(u);
  ['Power over Ethernet \\(PoE\\)', 'Access point \\(AP\\)', 'Router and firewall'].forEach((front) => assert.match(html, new RegExp(`<strong>${front}</strong>`)));
  [5, 6, 7].forEach((i) => assert.ok(!html.includes(esc(r1[i].p)), 'backs are closed at first'));

  // Ladder, 9.1 page 3: one size at a time, smallest first; the list item is word for word.
  open(1, 2);
  html = view(u);
  assert.match(html, /1 of 6 sizes/);
  assert.match(html, /data-hdl-set="sizes" data-value="2" data-k="sizes-next">Climb to size 2</);
  assert.ok(!words(html).includes(plain(r1[13].ul[1])), 'the next size is hidden');
  run("M9.ui = { sizes: '6' }");
  html = view(u);
  assert.match(html, /6 of 6 sizes/);
  assert.doesNotMatch(html, /data-hdl-set="sizes" data-value="7"/, 'no climb button once every size shows');
  assert.match(html, /<button type="button" class="hdl-continue" aria-disabled="true" data-k="sizes-next">All 6 shown</, 'a switched-off button keeps keyboard focus');
  assert.ok(html.includes('its04-ladder'), 'the sizes climb from the bottom');
  r1[13].ul.forEach((item) => assert.ok(words(html).includes(plain(item)), `size: ${item}`));

  // Explorers: a click shows the row's other cells with their column names.
  run("M9.ui = { boxes: ['0'], 'boxes-current': '0' }");
  html = (open(1, 5), view(u));
  assert.match(html, /Table 1 · The boxes on the way out\. Click each box to see what it does and what you notice at Tier 1\./);
  assert.match(html, /<b>What it does:<\/b> The port in the PC; its <strong>MAC address<\/strong> is its hardware ID \(<code class="hdl-code">ipconfig \/all<\/code> › Physical Address\)/, 'bold and code show as marked');
  assert.match(html, /1 of 8 boxes explored/);
  // An empty cell (Table 2's closet row) is left out, not drawn as an empty line.
  run("M9.ui = { cables: ['4'], 'cables-current': '4' }");
  html = (open(1, 6), view(u));
  assert.doesNotMatch(html, /<b>Connectors:<\/b> <\/p>/);
  assert.match(html, /<b>Know this:<\/b> Network Operations’ work/);

  // Walkthrough, 9.3 page 1: six questions open in order.
  run('M9.ui = {}');
  html = (open(3, 0), view(u));
  assert.match(html, /1 of 6 steps opened/);
  assert.match(html, /data-hdl-set="steps" data-value="2" data-k="steps-next">Open question 2</);
  assert.ok(!words(html).includes(plain(r3[1].ol[1])), 'the next question is hidden');
  run("M9.ui = { steps: '6' }");
  html = (open(3, 0), view(u));
  r3[1].ol.forEach((item) => assert.ok(words(html).includes(plain(item)), `question: ${item}`));

  // Flip cards, 9.3 page 2: six fronts; each back is one list item.
  run('M9.ui = {}');
  html = (open(3, 1), view(u));
  ['Slow speeds', 'Jitter', 'Intermittent', 'Limited connectivity', 'Port flapping', 'Authentication failures'].forEach((front) => assert.match(html, new RegExp(`<strong>${front}</strong>`)));
  r3[4].ul.forEach((item) => assert.ok(!words(html).includes(plain(item)), 'backs are closed at first'));
  run("M9.ui = { problems: ['0', '1', '2', '3', '4', '5'] }");
  html = (open(3, 1), words(view(u)));
  r3[4].ul.forEach((item) => assert.equal(html.split(plain(item)).length - 1, 1, `${item} shows once`));

  // The note under Table 8 has three paragraphs, each its own <p>.
  run('M9.ui = {}');
  html = (open(3, 5), view(u));
  const note = /<div class="its01-note[^"]*"[\s\S]*?<\/div>/.exec(html) || /<aside[\s\S]*?<\/aside>/.exec(html);
  assert.ok(note, 'the note is drawn');
  r3[14].note.text.forEach((paragraph) => assert.ok(note[0].includes(`<p>${esc(paragraph).replace(/`([^`]+)`/g, '<code class="hdl-code">$1</code>')}</p>`), `a paragraph of its own: ${paragraph.slice(0, 30)}`));
  assert.equal((note[0].match(/<p>/g) || []).length, 3, 'three paragraphs');

  // Band picker, 9.4 page 1: nothing picked at first; a pick shows its list item and lights its ring.
  html = (open(4, 0), view(u));
  assert.equal((html.match(/is-lit/g) || []).length, 0, 'no ring lit at first');
  run("M9.ui = { band: '2' }");
  html = view(u);
  assert.ok(words(html).includes(plain(r4[1].ul[2])), 'the 6 GHz line');
  assert.equal((html.match(/its04-ring is-lit/g) || []).length, 1, 'one ring lit');

  // Decision flow, 9.4 page 4: block 12, the first half of block 13, then two branches.
  run('M9.ui = {}');
  html = (open(4, 3), view(u));
  const flow = words(/<ol class="hdl-flow">[\s\S]*?<\/ol>/.exec(html)[0]);
  assert.ok(flow.includes(plain(r4[10].p)), 'block 12');
  assert.ok(flow.includes(plain(r4[11].p.split('; ')[0])), 'the first half of block 13');
  assert.ok(flow.includes(plain(r4[11].p.split('; ')[1])), 'the rest of block 13');
  assert.ok(flow.includes(plain(r4[12].p)), 'block 14');
  assert.match(flow, /Renew says it can’t contact the DHCP server/);
  assert.match(flow, /A whole area has no addresses/);

  // Grid, 9.4 page 6: click a cell to read it with its row and column.
  run("M9.ui = { grid: '3.2' }");
  html = (open(4, 5), view(u));
  assert.match(words(html), /Channel width · 5 GHz 20 to 160 MHz: wider is faster, but overlaps neighbors more/);
  assert.match(html, /<table class="its10-table"/, 'Table 12 stays a plain table');

  // Voice switch, 9.5 page 3: the technician's note or the user's.
  run("M9.ui = { voice: 'user' }");
  html = (open(5, 2), view(u));
  assert.match(words(html), /The user reads “Your computer hadn’t picked up its network address/);
  assert.doesNotMatch(words(html), /The technician writes “DHCP failed/);
  run('M9.ui = {}');
}

// The parts added for Lessons 9.6 to 9.9 (2026-12-30).
function testNewParts() {
  const u = user('parts3');
  fresh(u);
  // 9.8 page 2's sign-in table: six boxes, closed until opened.
  run('M9.ui = {}');
  let html = (open(8, 0), view(u));
  assert.match(html, /0 of 6 boxes opened/);
  assert.ok(!words(html).includes('One shared passphrase'), 'closed at first');
  run("M9.ui = { wpa: ['0-1', '2-0'] }");
  html = (open(8, 0), view(u));
  assert.match(html, /2 of 6 boxes opened/);
  assert.ok(words(html).includes('One shared passphrase') && words(html).includes('An authentication server'));
  // 9.9 page 2's toggle: the factory settings, then the same router set up.
  run('M9.ui = {}');
  html = (open(9, 1), view(u));
  assert.match(words(html), /ROUTER-5F20/);
  assert.doesNotMatch(words(html), /Guest on, kept apart/);
  run("M9.ui = { setup: 'after' }");
  html = (open(9, 1), view(u));
  assert.match(words(html), /Guest on, kept apart/);
  // 9.7 page 2's settings explorer names one ticket for each setting.
  run("M9.ui = { settings: ['0'], 'settings-current': '0' }");
  html = (open(7, 1), view(u));
  assert.match(words(html), /I moved desks and nothing works/);
  // Each new lesson opens with one warm-up, and Next waits for it too.
  assert.deepEqual([6, 7, 8, 9].map((n) => player[n].filter((page) => page.warm).length), [1, 1, 1, 1], 'one warm-up each');
  open(6, 0);
  questionsOf(player[6][0]).forEach((check, q) => pick(check.answer, q));
  assert.match(view(u), /data-k="forward" disabled/, 'the warm-up is not answered yet');
  run('M9.pickWarm')(player[6][0].warm.answer);
  assert.match(view(u), /data-k="forward">Next Page/);
  // Every new part draws on some page of the player.
  const used = [6, 7, 8, 9].flatMap((n) => player[n].flatMap((page) => [...Object.values(page.swap || {}), ...Object.values(page.after || {}), ...(page.parts || [])]));
  ['copper', 'thunderbolt', 'poe', 'symptoms', 'whose', 'settings', 'metered', 'proxy', 'wifiGrid', 'radius', 'routerSort', 'factory', 'routerOrder'].forEach((name) => assert.ok(used.includes(name), `${name} is on a page`));
  run('M9.ui = {}');
}

/* ------------------------------------------- names and Prove It safety */

// Everything this module's player adds: the questions, options, feedback and
// the parts' own text.
function addedText() {
  return fs.readFileSync(path.join(ROOT, 'portal/it-support-module-04-player.js'), 'utf8');
}

function testNamesDontCollide() {
  const names = ['Ottoline', 'Perpetua'];
  const added = addedText();
  names.forEach((name) => assert.match(added, new RegExp(`\\b${name}\\b`), `${name} is used`));
  const sim = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-data.js'), 'utf8');
  const others = ['ui/helpdesk.js', 'ui/helpdesk-coaches.js', ...fs.readdirSync(path.join(ROOT, 'portal')).filter((f) => /^it-support-module-\d+(-player)?\.js$/.test(f) && !f.startsWith('it-support-module-04')).map((f) => `portal/${f}`)]
    .map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  names.forEach((name) => {
    assert.doesNotMatch(sim, new RegExp(`\\b${name}\\b`), `${name} is not in ui/helpdesk-data.js`);
    assert.doesNotMatch(others, new RegExp(`\\b${name}\\b`), `${name} is not used by another module or the simulator`);
  });
  // No new ticket or article numbers.
  assert.doesNotMatch(added, /\b(INC|RITM|KB)\d{7}\b|\bHD-\d{4}\b|\bKB-\d{4}\b/);
}

// The Prove It's cause (a static address left from another network) is
// taught in Lesson 9.2 as written; no check or part practices it.
function testProveItSafety() {
  const CAUSE = /static address|from another network|DHCP Enabled: No|192\.168\.0\.20|guest Wi-Fi|Edit IP settings/i;
  const checks = [1, 2, 3, 4, 5].flatMap((n) => player[n].flatMap(questionsOf));
  checks.forEach((check) => assert.doesNotMatch(JSON.stringify(check), CAUSE, `"${check.q}" never names the Prove It cause`));
  // Lessons 9.6 to 9.9 (2026-12-30) are the addendum's wording: a wrong choice
  // may name a static address or the guest network, the question and its right
  // answer never do, and none of them is the leftover-from-another-network case.
  [6, 7, 8, 9].flatMap((n) => player[n].flatMap((page) => [page.warm, ...questionsOf(page)])).filter(Boolean).forEach((check) => {
    assert.doesNotMatch(JSON.stringify([check.q, check.options[check.answer]]), CAUSE, `"${check.q}" never names the Prove It cause`);
    assert.doesNotMatch(JSON.stringify(check), /from another network|DHCP Enabled: No|192\.168\.0\.20/i, `"${check.q}"`);
  });
  // The parts' own lines too (the reading text they show is as written).
  const source = addedText();
  const partsCode = source.slice(source.indexOf('/* ---------------------------------------------------- Interactive parts */'));
  assert.doesNotMatch(partsCode, CAUSE);
  // Lesson 9.2's page 3 (how an address arrives) is the one that teaches it: no part.
  assert.ok(!player[2][2].swap && !player[2][2].after, '9.2 page 3 has no interactive part');
  // No part or check covers the blocks that teach it (9.2 blocks 9 to 17) or 9.5 block 5.
  const covered = player[2].flatMap((page) => [...Object.keys(page.swap || {}), ...Object.keys(page.after || {})].map(Number));
  assert.ok(!covered.some((at) => at >= 6 && at <= 15), 'no part on 9.2’s blocks that teach it');
  assert.ok(!Object.keys(player[5][0].swap || {}).length, '9.5 page 1 has no part');
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin/ci-check.sh'), 'utf8'), /^node tests\/hdesk-m09-player\.test\.js$/m);
}

(async () => {
  testCoverage();
  testEveryPageDraws();
  await testGatingAndSave();
  await testBothReadingsSurviveReload();
  await testFailedSave();
  testPartsShowAllText();
  testParts();
  testNewParts();
  testNamesDontCollide();
  testProveItSafety();
  testCiRunsThisFile();
  console.log('hdesk-m09-player tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
