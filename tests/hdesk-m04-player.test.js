// Module 4's Learn It player (portal/it-support-module-02-player.js), on the
// shared Help Desk engine.
//
//   - Every block of each reading is on exactly one page, or is a Knowledge
//     Check step (an h or h5 named by `h` is its page's title; the "Reading N"
//     heading is the screen's own title).
//   - Every check has 3 or more options and one right answer; Next waits until
//     each one is right.
//   - The last right check saves the reading's existing done date, once, under
//     its own key (its-02-reading-1, 1b, 2, 2b, 3); a failed save keeps the
//     answers and says so. "Coming up" shows on the Done card of the last
//     lesson of each filed lesson (4.1, 4.2, 4.4 and 4.5).
//   - The interactive parts show all the text they cover, after clicks.
//   - New example names never collide with the simulator or other modules,
//     and nothing here rehearses the Prove It ticket.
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
run("var M4 = HdeskLearn.get('its-02')");
// Read questions and choices in their written order (the shuffle is tested in
// hdesk-learn-engine.test.js).
run('HdeskLearn.random = () => 0.999999');
ctx.render = () => {};
const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const player = run('ITS02_PLAYER');
const copy = (value) => JSON.parse(JSON.stringify(value));
const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const READINGS = [1, '1b', 2, '2b', 3, 4, 5, 6, 7, 8, 9, 10];
const NEW_READINGS = READINGS.slice(5);
const NUM = { 1: '4.1', '1b': '4.2', 2: '4.3', '2b': '4.4', 3: '4.5', 4: '4.6', 5: '4.7', 6: '4.8', 7: '4.9', 8: '4.10', 9: '4.11', 10: '4.12' };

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
const view = (u) => run(`MODULE_LABS['it-support/4']`).view(u, HD);
const open = (reading, page = 0) => run(`M4.player = { reading: ${JSON.stringify(reading)}, page: ${page} }`);
const pick = (choice, question = 0) => run('M4.pick')(question, choice);
const questionsOf = (page) => [page.check, ...(page.more || [])];
const withWarm = (page) => [...(page.warm ? [page.warm] : []), ...questionsOf(page)];
const dateOf = (u, n) => run('itsReadingDate')(u, 'its-02', n);
const lessons = run('ITS02_LESSONS');
// A reading's heading block ("Reading N · …"); 4.2's heading has no number.
const headingOf = (n) => lessons.flatMap((lesson) => lesson.blocks).find((b) => b.h && b.h.startsWith(n === '1b' ? 'Before You Build' : `Reading ${n} ·`));
function fresh(u, responder = () => ({ data: null, error: null })) {
  ctx.localStorage.clear();
  ctx.supabaseResponder = responder;
  run('itsReadingsSaving.clear(); itsReadingsFailed.clear(); M4.reset(); M4.ui = {}');
  view(u);
}
function answerAll(reading) {
  player[reading].forEach((page, i) => {
    open(reading, i);
    if (page.warm) run('M4.pickWarm')(page.warm.answer);
    questionsOf(page).forEach((check, q) => pick(check.answer, q));
  });
}

function testCoverage() {
  // The saved reading keys, in the order the filed lessons hold them: each from its heading, 1b from the mapped heading.
  assert.deepEqual(copy(run('itsReadingNumbersIn')(lessons.flatMap((lesson) => lesson.blocks))), [1, 4, 5, 2, '2b', 6, 7, 8, 9, 3, 10]);
  assert.deepEqual(Object.keys(player).sort(), READINGS.map(String).sort());
  READINGS.forEach((reading) => {
    const { blocks } = run('M4.reading')(reading);
    // Block 16 of Lesson 4.2 (the build check) is Knowledge Check step 4.6, not a page.
    const drawn = blocks.map((b, i) => [b, i]).filter(([b]) => !b.check).map(([, i]) => i);
    assert.ok(drawn.length > 5, `reading ${reading} segment`);
    const shown = player[reading].flatMap((page) => [...(page.h === undefined ? [] : [page.h]), ...page.at]);
    assert.equal(shown.join(), drawn.join(), `reading ${reading}: every block once, in order`);
    player[reading].forEach((page) => {
      assert.ok(page.title || blocks[page.h].h5 || blocks[page.h].h, 'a page title');
      [...Object.keys(page.swap || {}), ...Object.keys(page.after || {})].forEach((at) => assert.ok(page.at.includes(Number(at)), 'a part sits on a block of its page'));
      [...Object.values(page.swap || {}), ...Object.values(page.after || {})].forEach((name) => assert.equal(typeof run(`ITS02_PARTS.${name}`), 'function', `part ${name}`));
      withWarm(page).forEach((check) => {
        assert.ok(check.options.length >= 3, `"${check.q}" has 3 or more options`);
        assert.ok(check.options[check.answer], 'the answer is an option');
        assert.equal(new Set(check.options.map(([name]) => name)).size, check.options.length, 'no repeated option');
        check.options.forEach(([name, line]) => {
          assert.ok(line, 'every option has a feedback line');
          assert.ok(check.options[check.answer][0] === name || !line.toLowerCase().includes(check.options[check.answer][0].toLowerCase().replace(/[`.]/g, '')) || check.options[check.answer][0].length < 6, `"${line}" must not name the answer`);
        });
      });
    });
  });
  // The block in Lesson 4.2 the page leaves out is the build check.
  assert.deepEqual(copy(run('M4.reading')('1b').blocks[14]), { check: 'build' });
  // Pages and questions per page, as the plan and the addendum list them.
  assert.equal(READINGS.map((n) => player[n].length).join(), '5,4,4,7,5,2,4,2,4,2,2,3');
  assert.equal(READINGS.slice(0, 5).map((n) => player[n].map((page) => questionsOf(page).length).join('')).join(), '22222,2222,2222,2221222,12221');
  // 47 questions in the first five lessons; 52 page checks and 7 warm-ups in the new seven.
  assert.equal(READINGS.slice(0, 5).flatMap((n) => player[n].flatMap(questionsOf)).length, 47);
  assert.equal(NEW_READINGS.flatMap((n) => player[n].flatMap(questionsOf)).length, 52);
  // Each new lesson opens with one warm-up; the first five have none.
  READINGS.forEach((n) => player[n].forEach((page, i) => assert.equal(Boolean(page.warm), i === 0 && NEW_READINGS.includes(n), `reading ${n} page ${i + 1}: warm-up`)));
  // The page titles students see.
  const titles = (n) => copy(player[n].map((page) => page.title || (({ ...run('M4.reading')(n).blocks[page.h] }).h5 || run('M4.reading')(n).blocks[page.h].h)));
  assert.deepEqual(titles(1), ['What a Virtual Machine Is', 'Why Companies Use VMs', 'What a VM Needs', 'The Cloud', 'Who Shares the Cloud, and Who Fixes It']);
  assert.deepEqual(titles('1b'), ['Network Modes', 'Snapshots and Servers', 'Your First Commands', 'The Commands Module 4 Uses']);
  assert.deepEqual(titles(2), ['Docks and Monitors', 'Monitors: No Signal and Display Symptoms', 'Webcams, Headsets and Bluetooth', 'Battery Safety']);
  assert.deepEqual(titles('2b'), ['The Board and the Brain', 'Memory', 'Storage', 'Power', 'Displays', 'Laptop and Phone Parts', 'When a Laptop or Phone Misbehaves']);
  assert.deepEqual(titles(3), ['How a Printer Is Set Up', 'Drivers, Multifunction Devices and Settings', 'The Fix Order', 'Keeping Printers Working', 'Print Quality']);
  assert.deepEqual(NEW_READINGS.flatMap(titles), [
    'What Virtual Machines Are For', 'Seven Cloud Characteristics',
    'Boot Methods: Where Setup Starts From', 'Types of Installations', 'Partitions and Formatting', 'Before an Upgrade, and Feature Updates',
    'Static and Power', 'Your Body, the Desk and the Law',
    'The Board: Sizes and Connectors', 'Sockets and Processors', 'Firmware Settings and Encryption', 'Expansion Cards and Cooling',
    'Choosing a Power Supply', 'Memory and Storage: The Missing Pieces',
    'Connections, Accessories and Two Display Words', 'The Rest of the Mobile Symptom List',
    'Deploying a Printer or Multifunction Device', 'Caring for Each Kind of Printer', 'Reading a Bad Page',
  ]);
}

function testEveryPageDraws() {
  const u = user('draw');
  fresh(u);
  READINGS.forEach((reading) => player[reading].forEach((page, i) => {
    open(reading, i);
    const html = view(u);
    assert.match(html, new RegExp(`Page ${i + 1} of ${player[reading].length}`));
    assert.match(html, new RegExp(`Learn It · Lesson ${NUM[reading].replace('.', '\\.')}<`));
    assert.match(html, /Check Your Understanding/);
    const text = html.replace(/<[^>]+>/g, ' ');
    assert.doesNotMatch(text, /undefined|\[object|\*\*|`|Reading \d|NaN/, `reading ${reading} page ${i + 1}`);
    assert.equal(html.includes('What You’ll Learn'), i === 0, `reading ${reading} page ${i + 1}: What You’ll Learn`);
  }));
  // What You'll Learn: each lesson's own lines; Lessons 4.3 and 4.4 split the filed lesson's four.
  const learnOn = (reading) => { open(reading, 0); return view(u); };
  lessons[0].learn.forEach((line) => assert.ok(learnOn(1).includes(esc(line))));
  lessons[1].learn.forEach((line) => assert.ok(learnOn('1b').includes(esc(line))));
  // Lessons 4.3 and 4.4 share one filed lesson: each shows the lines on its own heading block.
  const own = (n) => lessons[2].blocks.find((b) => b.h && b.h.startsWith(`Reading ${n} ·`)).learn;
  assert.equal(own(2).length, 3);
  assert.equal(own('2b').length, 1);
  own(2).forEach((line) => assert.ok(learnOn(2).includes(esc(line))));
  assert.ok(!learnOn(2).includes(esc(own('2b')[0])), 'Lesson 4.4\'s line is not on Lesson 4.3');
  assert.ok(learnOn('2b').includes(esc(own('2b')[0])));
  assert.ok(!learnOn('2b').includes(esc(own(2)[0])));
  lessons[3].learn.forEach((line) => assert.ok(learnOn(3).includes(esc(line))));
  // Each new lesson shows the lines on its own heading block.
  NEW_READINGS.forEach((n) => headingOf(n).learn.forEach((line) => assert.ok(learnOn(n).includes(esc(line)), `4.${n + 2}: ${line}`)));
  // Commands in a check show as code.
  open('1b', 2);
  assert.match(view(u), /<code class="hdl-code">Get-Process<\/code>/);
  // Lesson 4.2's own heading is the screen's title: "4.2 · ...", with no "Reading".
  open('1b', 0);
  assert.match(view(u), /<h1 id="its02-title">4\.2 · Before You Build: Network Modes, Snapshots, and Servers<\/h1>/);
}

async function testGatingAndSave() {
  const u = user('gate');
  fresh(u);
  open(1);
  let html = view(u);
  assert.match(html, /0 of 5 Complete/);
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
  assert.match(html, /4\.1 · Done[\s\S]*You Finished the Lesson[\s\S]*All 10 checks answered/);
  assert.ok(html.includes(esc(headingOf(1).comingUp)), '4.1’s Done card shows its Coming up');
  assert.match(html, /Next: 4\.2 · /);

  // 4.2 saves its own reading key, its-02-reading-1b, and shows its own Coming up.
  answerAll('1b');
  await flush();
  html = view(u);
  assert.match(dateOf(u, '1b'), /^\d{4}-/, 'its-02-reading-1b');
  assert.match(html, /4\.2 · Done/);
  assert.ok(html.includes(esc(headingOf('1b').comingUp)));
  assert.match(html, /Next: 4\.3 · /);

  // 4.3 has no Coming up of its own.
  answerAll(2);
  await flush();
  html = view(u);
  assert.match(html, /4\.3 · Done/);
  assert.doesNotMatch(html, /In Lab 4\.20, fix camera/);
  assert.match(html, /Next: 4\.4 · /);
  answerAll('2b');
  await flush();
  html = view(u);
  assert.match(html, /4\.4 · Done/);
  assert.ok(html.includes(esc(headingOf('2b').comingUp)));
  assert.match(html, /Next: 4\.5 · /);
  // 4.5 to 4.11 lead straight on, with no Coming up: the checks come after 4.12.
  for (const [n, next] of [[3, 6], [4, 7], [5, 8], [6, 9], [7, 10], [8, 11], [9, 12]]) {
    answerAll(n);
    await flush();
    html = view(u);
    assert.ok(html.includes(`${NUM[n]} · Done`), `${NUM[n]} done`);
    assert.ok(!html.includes(esc(lessons[3].comingUp)), `${NUM[n]}: not the last lesson`);
    assert.ok(html.includes(`Next: 4.${next} · `), `${NUM[n]} leads to 4.${next}`);
  }
  answerAll(10);
  await flush();
  html = view(u);
  assert.match(html, /4\.12 · Done/);
  assert.ok(html.includes(esc(lessons[3].comingUp)), '4.12’s Done card shows lesson-04’s Coming up');
  assert.match(html, /Next: 4\.13 · Knowledge Check: Virtual Machines/);
  // Each reading has its own saved date: 4.3 and 4.4 share a filed lesson but not a done mark.
  READINGS.forEach((n) => assert.match(dateOf(u, n), /^\d{4}-/, `its-02-reading-${n}`));
}

async function testSeparateDoneMarks() {
  const u = user('apart');
  fresh(u);
  answerAll('2b');
  await flush();
  assert.match(dateOf(u, '2b'), /^\d{4}-/);
  assert.equal(dateOf(u, 2), '', '4.4 done does not make 4.3 done');
  assert.equal(dateOf(u, '1b'), '');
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
  open(3, 4);
  assert.match(view(u), /That didn’t save, so this lesson is not marked done yet[\s\S]*Try Again/);
  assert.match(view(u), /5 of 5 Complete/, 'the answers are kept');
  ctx.supabaseResponder = () => ({ data: null, error: null });
}

/* ---------------------------------------------------- interactive parts */

const words = (html) => html.replace(/<\/?(code|strong)[^>]*>/g, '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ');
// A block's text as the page shows it (code marks dropped).
const plain = (text) => words(esc(text).replace(/`|\*\*/g, '')).trim();
const pageWords = (u, reading, page, ui = {}) => { run(`M4.ui = ${JSON.stringify(ui)}`); open(reading, page); return words(view(u)); };
const has = (shownText, text, message) => assert.ok(shownText.includes(plain(text)), message || `shows: ${text}`);
const hasNot = (shownText, text, message) => assert.ok(!shownText.includes(plain(text)), message || `does not show yet: ${text}`);
const sentences = (text) => text.replace(/\.\s+/g, '.\n').split('\n');
const all = (count) => Array.from({ length: count }, (_, i) => String(i));

function testParts() {
  const u = user('parts');
  fresh(u);
  const r1 = run('M4.reading')(1).blocks;
  const r1b = run('M4.reading')('1b').blocks;
  const r2 = run('M4.reading')(2).blocks;
  const r2b = run('M4.reading')('2b').blocks;
  const r3 = run('M4.reading')(3).blocks;
  let text;

  // 4.1 page 1: Type 1 and Type 2 flip cards.
  text = pageWords(u, 1, 0);
  assert.match(text, /Type 1/);
  hasNot(text, r1[2].ul[0]);
  text = pageWords(u, 1, 0, { types: ['0', '1'] });
  r1[2].ul.forEach((item) => has(text, item));
  has(text, r1[1].p, 'the lead-in stays');

  // 4.1 page 2: five uses.
  text = pageWords(u, 1, 1);
  ['Testing', 'Risky files', 'Old software', 'Many servers', 'Desktops'].forEach((front) => assert.ok(text.includes(front), front));
  hasNot(text, r1[4].ul[0]);
  text = pageWords(u, 1, 1, { whyuse: all(5) });
  r1[4].ul.forEach((item) => has(text, item));

  // 4.1 page 3: the first sentence always shows; "Too little" the second; "Too much" the third.
  const share = sentences(r1[6].p);
  assert.equal(share.length, 3);
  text = pageWords(u, 1, 2);
  has(text, share[0]);
  hasNot(text, share[1]);
  hasNot(text, share[2]);
  ['Too little', 'Just the share', 'Too much'].forEach((name) => assert.ok(text.includes(name), name));
  text = pageWords(u, 1, 2, { share: ['0'], 'share-current': '0' });
  has(text, share[1]);
  hasNot(text, share[2]);
  assert.match(run('M4.playerHtml')(HD), /its02-host is-little/);
  text = pageWords(u, 1, 2, { share: ['0', '1', '2'], 'share-current': '2' });
  share.forEach((line) => has(text, line));
  assert.match(run('M4.playerHtml')(HD), /its02-host is-much/);
  has(pageWords(u, 1, 2), r1[7].p, 'the next block stays');

  // 4.1 page 4: the ladder; each rung opens its list item.
  text = pageWords(u, 1, 3);
  assert.ok(text.includes('The vendor manages more'));
  ['IaaS', 'PaaS', 'SaaS'].forEach((name, i) => {
    const shown = pageWords(u, 1, 3, { cloud: [String(i)], 'cloud-current': String(i) });
    has(shown, r1[11].ul[i]);
    assert.match(shown, /1 of 3 steps explored/);
  });
  assert.match(run('M4.playerHtml')(HD), /its01-dg|<figure /, 'the cloud diagram stays');

  // 4.1 page 5: the card sort, three cards with a toggle each; a wrong box shows only its line.
  const sort = copy(run('ITS02_CARD_SORT'));
  text = pageWords(u, 1, 4);
  sort.cards.forEach((card) => assert.ok(text.includes(card.label), card.label));
  const first = sort.cards[0];
  const wrongBox = sort.buckets.find((b) => b !== first.answer);
  text = pageWords(u, 1, 4, { sort0: wrongBox });
  has(text, first.ifWrong[wrongBox]);
  hasNot(text, first.why);
  assert.doesNotMatch(run('M4.playerHtml')(HD), /is-answer/, 'the right box is never marked');
  text = pageWords(u, 1, 4, { sort0: first.answer, sort1: sort.cards[1].answer, sort2: sort.cards[2].answer });
  sort.cards.forEach((card) => has(text, card.why));
  assert.match(text, /3 of 3 in the right box/);
  [14, 15].forEach((i) => has(pageWords(u, 1, 4), r1[i].p, `block ${i + 2} stays`));

  // 4.2 page 1: the four modes.
  text = pageWords(u, '1b', 0);
  ['NAT', 'Bridged', 'Internal', 'Host-only'].forEach((name) => assert.ok(text.includes(name), name));
  hasNot(text, r1b[2].ul[0]);
  r1b[2].ul.forEach((item, i) => has(pageWords(u, '1b', 0, { modes: [String(i)], 'modes-current': String(i) }), item));
  assert.match(run('M4.playerHtml')(HD), /<figure /, 'the modes diagram stays');

  // 4.2 page 2: the disk. Disk Works by default; Disk Fails grays both; the paragraph always shows.
  text = pageWords(u, '1b', 1);
  has(text, r1b[5].p);
  assert.match(run('M4.playerHtml')(HD), /its02-disk is-works/);
  text = pageWords(u, '1b', 1, { disk: 'fails' });
  has(text, r1b[5].p);
  assert.match(run('M4.playerHtml')(HD), /its02-disk is-fails[\s\S]*VM[\s\S]*Snapshot/);
  assert.match(run('M4.playerHtml')(HD), /aria-pressed="true"[^>]*>Disk Fails</);

  // 4.2 page 3: seven buttons; all seven items stay visible.
  text = pageWords(u, '1b', 2);
  ['What it is', 'Reads or changes', 'Parameter', 'Pipe', 'Evidence', 'First command', 'Simulator'].forEach((name) => assert.ok(text.includes(name), name));
  r1b[9].ul.forEach((item) => has(text, item));
  pageWords(u, '1b', 2, { first: ['3'], 'first-current': '3' });
  assert.match(run('M4.playerHtml')(HD), /<li class="is-lit">The pipe/);
  // The commands table (page 4) is left as written.
  text = pageWords(u, '1b', 3);
  assert.match(run('M4.playerHtml')(HD), /<caption>The commands Module 4 uses<\/caption>/);
  has(text, r1b[11].p);
  has(text, r1b[13].p);

  // 4.3 page 2: four display cards.
  text = pageWords(u, 2, 1);
  hasNot(text, r2[8].ul[1]);
  text = pageWords(u, 2, 1, { display: all(4) });
  r2[8].ul.forEach((item) => has(text, item));
  ['Dim', 'Flicker', 'Dots', 'Touch'].forEach((name) => assert.ok(text.includes(name), name));
  [5, 6, 7, 9].forEach((i) => has(text, r2[i].p || r2[i].ol[0], `block ${i + 2} stays`));

  // 4.3 page 3: three steps in order, one sentence each.
  const camera = sentences(r2[11].p);
  assert.equal(camera.length, 3);
  text = pageWords(u, 2, 2);
  has(text, camera[0]);
  hasNot(text, camera[1]);
  assert.match(text, /1 of 3 steps/);
  assert.match(run('M4.playerHtml')(HD), /data-hdl-set="camera" data-value="2"/);
  text = pageWords(u, 2, 2, { camera: '3' });
  camera.forEach((line) => has(text, line));
  assert.doesNotMatch(run('M4.playerHtml')(HD), /data-k="camera-next"/, 'no button once every step shows');
  ['Shutter and Key', 'Windows Settings', 'Device Manager'].forEach((name) => assert.ok(text.includes(name), name));
  [12, 13].forEach((i) => has(text, r2[i].p, `block ${i + 2} stays`));

  // 4.3 page 4: Spot It (two sentences), Make It Safe (one), Replace It (two).
  const battery = sentences(r2[15].p);
  assert.equal(battery.length, 5);
  text = pageWords(u, 2, 3);
  has(text, `${battery[0]} ${battery[1]}`);
  hasNot(text, battery[2]);
  text = pageWords(u, 2, 3, { battery: '2' });
  has(text, battery[2]);
  hasNot(text, battery[3]);
  text = pageWords(u, 2, 3, { battery: '3' });
  battery.forEach((line) => has(text, line));
  ['Spot It', 'Make It Safe', 'Replace It'].forEach((name) => assert.ok(text.includes(name), name));
  has(text, r2[16].p);

  // 4.4 page 1: the board; each button lights a part; all six items list below.
  text = pageWords(u, '2b', 0);
  r2b[2].ul.forEach((item) => has(text, item));
  ['Motherboard', 'Sizes', 'CPU', 'Expansion', 'Firmware', 'CMOS battery'].forEach((name) => assert.ok(text.includes(name), name));
  pageWords(u, '2b', 0, { board: ['2'], 'board-current': '2' });
  assert.match(run('M4.playerHtml')(HD), /its02-board-part is-lit">CPU socket/);
  assert.match(run('M4.playerHtml')(HD), /<li class="is-lit">The \*\*CPU\*\*|<li class="is-lit">The <strong>CPU<\/strong>/);
  pageWords(u, '2b', 0, { board: ['0'], 'board-current': '0' });
  assert.match(run('M4.playerHtml')(HD), /its02-board is-lit/);

  // 4.4 page 2: six memory cards.
  text = pageWords(u, '2b', 1, { memory: all(6) });
  r2b[4].ul.forEach((item) => has(text, item));
  ['RAM', 'Shapes', 'Generations', 'ECC', 'Pairs', 'Running out'].forEach((name) => assert.ok(text.includes(name), name));
  hasNot(pageWords(u, '2b', 1), r2b[4].ul[2]);

  // 4.4 page 3: RAID 0, 1, 5, 6, 10 are buttons; the other seven items stay a list in place.
  const storage = r2b[6].ul;
  text = pageWords(u, '2b', 2);
  [0, 1, 2, 3, 9, 10, 11].forEach((i) => has(text, storage[i], `item ${i + 1} stays plain`));
  [4, 5, 6, 7, 8].forEach((i) => hasNot(text, storage[i]));
  ['RAID 0', 'RAID 1', 'RAID 5', 'RAID 6', 'RAID 10'].forEach((name) => assert.ok(text.includes(name), name));
  [4, 5, 6, 7, 8].forEach((i) => {
    text = pageWords(u, '2b', 2, { raid: [String(i - 4)], 'raid-current': String(i - 4) });
    has(text, storage[i]);
    [0, 1, 2, 3, 9, 10, 11].forEach((plainItem) => has(text, storage[plainItem], 'the plain items stay'));
  });

  // 4.4 page 4: power, as written.
  has(pageWords(u, '2b', 3), r2b[8].ul[3]);

  // 4.4 page 5: LCD, OLED and Mini-LED are buttons; items 4 to 6 stay plain.
  const panels = r2b[10].ul;
  text = pageWords(u, '2b', 4);
  [3, 4, 5].forEach((i) => has(text, panels[i]));
  [0, 1, 2].forEach((i) => hasNot(text, panels[i]));
  text = pageWords(u, '2b', 4, { panels: all(3) });
  [0, 1, 2].forEach((i) => assert.ok(text.includes('Try it') && !text.includes('undefined')));
  [0, 1, 2].forEach((i) => has(pageWords(u, '2b', 4, { panels: [String(i)], 'panels-current': String(i) }), panels[i]));

  // 4.4 page 6: items 1 and 2 plain; item 3 in five steps, then whole.
  const replace = r2b[12].ul;
  text = pageWords(u, '2b', 5);
  has(text, replace[0]);
  has(text, replace[1]);
  hasNot(text, replace[2]);
  assert.match(text, /1 of 5 steps/);
  text = pageWords(u, '2b', 5, { replace: '5' });
  has(text, replace[2], 'the full item shows when the last step opens');
  ['Power off', 'Unplug', 'Disconnect the battery', 'ESD protection', 'Maker’s guide'].forEach((name) => assert.ok(text.includes(name), name));
  assert.equal((text.match(/Before any replacement: power off/g) || []).length, 2, 'the first piece and the whole item');

  // 4.4 page 7: the explorer, one button per row.
  text = pageWords(u, '2b', 6);
  assert.ok(text.includes('Click each symptom.'));
  assert.match(text, /0 of 7 symptoms explored/);
  r2b[14].table.rows.forEach((row) => has(text, row[0]));
  text = pageWords(u, '2b', 6, { symptoms: all(7), 'symptoms-current': '3' });
  assert.match(text, /7 of 7 symptoms explored/);
  r2b[14].table.rows[3].slice(1).forEach((cell) => has(text, cell));
  assert.ok(text.includes('Likely cause:') && text.includes('Tier 1 first action:'));
  has(text, r2b[13].p);

  // 4.5 page 1 and 3 stay plain (printer ports; the fix order has its diagram).
  [0, 2].forEach((i) => assert.ok(!player[3][i].swap, `4.5 page ${i + 1} has no part`));
  assert.ok(!player['1b'][3].swap, '4.2 page 4 has no part');

  // 4.5 page 4: the lead sentence, then seven steps; then three printer cards.
  text = pageWords(u, 3, 3);
  has(text, r3[14].p);
  has(text, 'Laser printers make a page in seven steps:');
  ['Processing', 'Charging', 'Exposing', 'Developing', 'Transferring', 'Fusing', 'Cleaning'].forEach((name) => assert.ok(text.includes(name), name));
  assert.match(text, /0 of 7 steps explored/);
  has(text, r3[16].ul[0]);
  hasNot(text, r3[17].ul[0]);
  ['Inkjet', 'Thermal', 'Impact'].forEach((name) => assert.ok(text.includes(name), name));
  text = pageWords(u, 3, 3, { printers: all(3) });
  r3[17].ul.forEach((item) => has(text, item));
  run('M4.ui = {}');
}

/* ------------------------------------------- names and Prove It safety */

// Everything this module's player adds: the questions, options, feedback and
// the parts' own text.
function addedText() {
  return fs.readFileSync(path.join(ROOT, 'portal/it-support-module-02-player.js'), 'utf8');
}

function testNamesDontCollide() {
  const names = ['Anouk', 'Casimir', 'Brisa', 'Corwin', 'Bronagh', 'Anselm', 'Cosima', 'Bertil', 'Aoife', 'INC0030401'];
  const added = addedText();
  names.forEach((name) => assert.match(added, new RegExp(`\\b${name}\\b`), `${name} is used`));
  const sim = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-data.js'), 'utf8');
  const others = ['ui/helpdesk.js', 'ui/helpdesk-coaches.js', ...fs.readdirSync(path.join(ROOT, 'portal')).filter((f) => /^it-support-module-\d+\.js$/.test(f) && f !== 'it-support-module-02.js').map((f) => `portal/${f}`)]
    .map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  names.forEach((name) => {
    assert.doesNotMatch(sim, new RegExp(`\\b${name}\\b`), `${name} is not in ui/helpdesk-data.js`);
    assert.doesNotMatch(others, new RegExp(`\\b${name}\\b`), `${name} is not used by another module or the simulator`);
  });
  // No other new ticket or article numbers.
  assert.doesNotMatch(added.replace(/INC0030401/g, ''), /\b(INC|RITM|KB)\d{7}\b|\bHD-\d{4}\b/);
}

// The Prove It is a printer ticket: no check or part practices a label
// printer, shipping, a printer that says Ready while the PC says Offline, a
// driver or port change from an update, WSD against Standard TCP/IP, a
// manufacturer's driver download, paper size or deleting queued jobs.
function testProveItSafety() {
  const checks = READINGS.flatMap((n) => player[n].flatMap(withWarm));
  // Approved word for word for Lessons 4.7 and 4.12 (2026-12-28): these three lines only.
  const approved = [
    'Before guiding a user to clean a label printer’s heating element, what do you have them do first?',
    'Ready to upgrade tonight?',
    'Ready. Say so in the ticket, with what you checked.',
  ];
  const without = (text) => approved.reduce((rest, line) => rest.split(line).join(''), text);
  const said = without(JSON.stringify(checks));
  const banned = /label printer|warehouse|shipping|WSD|manufacturer|paper size|Letter vs A4|driver download|delet(e|ing) (the |all )?(queued )?jobs?|after an update/i;
  const source = addedText();
  const partsCode = without(source.slice(source.indexOf('/* ---------------------------------------------------- Interactive parts */')));
  [said, partsCode].forEach((where) => {
    assert.doesNotMatch(where, banned);
    // "Ready" as a printer status (capital R), not the word "ready".
    assert.doesNotMatch(where, /\bReady\b/);
  });
  // The page of ports, WSD and drivers has no part (4.5 page 1 and 2).
  [0, 1].forEach((i) => assert.ok(!player[3][i].swap && !player[3][i].after, `4.5 page ${i + 1} has no interactive part`));
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin/ci-check.sh'), 'utf8'), /^node tests\/hdesk-m04-player\.test\.js$/m);
}

(async () => {
  testCoverage();
  testEveryPageDraws();
  await testGatingAndSave();
  await testSeparateDoneMarks();
  await testFailedSave();
  testParts();
  testNamesDontCollide();
  testProveItSafety();
  testCiRunsThisFile();
  console.log('hdesk-m04-player tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
