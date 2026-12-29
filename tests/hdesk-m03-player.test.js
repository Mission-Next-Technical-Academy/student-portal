// Module 3's Learn It player (portal/it-support-module-11-player.js), on the
// shared Help Desk engine.
//
//   - Every block of each reading is on exactly one page, in order (an h5 is
//     its page's title; the "Reading N" heading is the screen's own title). A
//     practice page with no block (`at: []`) draws its `parts` instead.
//   - Every check has 3 or more options; Next waits until each one is right.
//   - The last right check saves the reading's existing done date, once; a
//     failed save keeps the answers and says so. "Coming up" shows on the Done
//     card of the last lesson of each filed lesson (3.1 and 3.3).
//   - The interactive parts show all the text they cover, after clicks.
//   - New example names and ticket numbers never collide with the simulator or
//     other modules, and nothing here rehearses the Prove It ticket.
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
run("var M3 = HdeskLearn.get('its-11')");
ctx.render = () => {};
const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const player = run('ITS11_PLAYER');
const copy = (value) => JSON.parse(JSON.stringify(value));
const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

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
const view = (u) => run(`MODULE_LABS['it-support/3']`).view(u, HD);
const open = (reading, page = 0) => run(`M3.player = { reading: ${reading}, page: ${page} }`);
const pick = (choice, question = 0) => run('M3.pick')(question, choice);
const questionsOf = (page) => [page.check, ...(page.more || [])];
const dateOf = (u, n) => run('itsReadingDate')(u, 'its-11', n);
const lessons = run('ITS11_LESSONS');
const blocksOf = (n) => run('M3.reading')(n).blocks;
function fresh(u, responder = () => ({ data: null, error: null })) {
  ctx.localStorage.clear();
  ctx.supabaseResponder = responder;
  run('itsReadingsSaving.clear(); itsReadingsFailed.clear(); M3.reset(); M3.ui = {}');
  view(u);
}
function answerAll(reading) {
  player[reading].forEach((page, i) => {
    open(reading, i);
    if (page.warm) run('M3.pickWarm')(page.warm.answer);
    questionsOf(page).forEach((check, q) => pick(check.answer, q));
  });
}
const checksIn = (n) => player[n].reduce((sum, page) => sum + questionsOf(page).length + (page.warm ? 1 : 0), 0);

function testCoverage() {
  // The saved reading keys stay its-11-reading-1..3; 4 and 5 were added 2026-12-28.
  assert.deepEqual(copy(run('itsReadingNumbersIn')(lessons.flatMap((lesson) => lesson.blocks))), [1, 2, 3, 4, 5]);
  [1, 2, 3, 4, 5].forEach((reading) => {
    const blocks = blocksOf(reading);
    assert.ok(blocks.length > 5 && !blocks.some((b) => b.h), `reading ${reading} segment`);
    const shown = player[reading].flatMap((page) => [...(page.h === undefined ? [] : [page.h]), ...page.at]);
    assert.equal(shown.join(), Array.from(blocks, (_, i) => i).join(), `reading ${reading}: every block once, in order`);
    player[reading].forEach((page) => {
      assert.ok(page.title || blocks[page.h].h5, 'a page title');
      // A page with no block draws its parts instead (page.parts).
      if (!page.at.length) assert.ok(page.parts && page.parts.length, `"${page.title}" has no block, so it has parts`);
      [...Object.keys(page.swap || {}), ...Object.keys(page.after || {})].forEach((at) => assert.ok(page.at.includes(Number(at)), 'a part sits on a block of its page'));
      [...Object.values(page.swap || {}), ...Object.values(page.after || {}), ...(page.parts || [])].forEach((name) => assert.equal(typeof run(`ITS11_PARTS.${name}`), 'function', `part ${name}`));
      questionsOf(page).forEach((check) => {
        assert.ok(check.options.length >= 3, `"${check.q}" has 3 or more options`);
        assert.ok(check.options[check.answer], 'the answer is an option');
        check.options.forEach(([, line]) => assert.ok(line, 'every option has a feedback line'));
      });
    });
  });
  // Pages and questions per page.
  assert.equal([1, 2, 3, 4, 5].map((n) => player[n].length).join(), '3,4,9,3,3');
  assert.equal([1, 2, 3, 4, 5].map((n) => player[n].map((page) => questionsOf(page).length).join('')).join(), '112,2112,111111222,333,333');
  // Lessons 3.4 and 3.5 open with a warm-up from the lesson before.
  assert.deepEqual([4, 5].map((n) => player[n].map((page) => Boolean(page.warm)).join()), ['true,false,false', 'true,false,false']);
  // The page titles students see.
  const titles = (n) => copy(player[n].map((page) => page.title || blocksOf(n)[page.h].h5));
  assert.deepEqual(titles(1), ['Calm People, Plain Words (The CALM Method)', 'Try the CALM Moves', 'Translate Jargon']);
  assert.deepEqual(titles(2), ['Phone', 'Chat', 'Email', 'VIP Users']);
  assert.deepEqual(titles(3), ['When to Escalate', 'Try It: Escalate or Keep Working', 'A Good Handoff', 'The Handoff Labels', 'The Key Finding and the KB Draft', 'The KB Draft', 'Keep the User Informed', 'Ticket Class', 'Who Owns What: Assignment Groups']);
}

function testEveryPageDraws() {
  const u = user('draw');
  fresh(u);
  [1, 2, 3, 4, 5].forEach((reading) => player[reading].forEach((page, i) => {
    open(reading, i);
    const html = view(u);
    assert.match(html, new RegExp(`Page ${i + 1} of ${player[reading].length}`));
    assert.match(html, new RegExp(`Learn It · Lesson 3\\.${reading}<`));
    assert.match(html, /Check Your Understanding/);
    const text = html.replace(/<[^>]+>/g, ' ');
    assert.doesNotMatch(text, /undefined|\[object|\*\*|`|Reading \d/, `reading ${reading} page ${i + 1}`);
    // What You'll Learn: lesson-01's list on 3.1 page 1, lesson-02's on 3.2 page 1,
    // never on 3.3, and each of 3.4's and 3.5's own on its first page.
    const learn = html.includes('What You’ll Learn');
    assert.equal(learn, i === 0 && reading !== 3, `reading ${reading} page ${i + 1}: What You’ll Learn`);
    if (learn) (run('M3.reading')(reading).head.learn || lessons[reading - 1].learn).forEach((line) => assert.ok(html.includes(esc(line)), line));
  }));
}

async function testGatingAndSave() {
  const u = user('gate');
  fresh(u);
  open(1);
  let html = view(u);
  assert.match(html, /0 of 3 Complete/);
  assert.match(html, /data-hdl-page="1" data-k="forward" disabled/);
  pick(0);
  html = view(u);
  assert.match(html, /Not quite\./);
  assert.ok(!html.includes(esc(player[1][0].check.options[player[1][0].check.answer][1])), 'a wrong pick never shows the right answer’s line');
  pick(player[1][0].check.answer);
  assert.match(view(u), /Correct\.[\s\S]*data-hdl-page="1" data-k="forward">Next Page/);
  // A page of two questions: one right is not enough.
  open(2, 0);
  pick(player[2][0].check.answer);
  assert.match(view(u), /data-k="forward" disabled/, 'one of two questions right is not enough');
  pick(player[2][0].more[0].answer, 1);
  assert.match(view(u), /Correct\.[\s\S]*data-hdl-page="1" data-k="forward">Next Page/);
  assert.equal(dateOf(u, 1), '', 'one page is not the lesson');

  answerAll(1);
  assert.match(view(u), /Saving…/);
  assert.equal(dateOf(u, 1), '', 'not done until the write is confirmed');
  await flush();
  assert.match(dateOf(u, 1), /^\d{4}-/);
  html = view(u);
  assert.match(html, new RegExp(`3\\.1 · Done[\\s\\S]*You Finished the Lesson[\\s\\S]*All ${checksIn(1)} checks answered`));
  assert.ok(html.includes(esc(lessons[0].comingUp)), '3.1’s Done card shows lesson-01’s Coming up');
  assert.match(html, /Next: 3\.2 · Phone, Chat, and Email Etiquette/);

  // 3.2 ends inside the filed lesson its-11-lesson-02: no Coming up yet.
  answerAll(2);
  await flush();
  html = view(u);
  assert.match(html, /3\.2 · Done/);
  assert.doesNotMatch(html, /Coming up in your lab/);
  assert.doesNotMatch(html, new RegExp(esc(lessons[1].comingUp)));
  assert.match(html, /Next: 3\.3 · Escalating Well and Keeping Users Informed/);
  answerAll(3);
  await flush();
  html = view(u);
  assert.match(html, /3\.3 · Done/);
  assert.doesNotMatch(html, /Coming up in your lab/);
  assert.match(html, /Next: 3\.4 · Professional Habits/);
  // 3.4 needs its warm-up too.
  open(4, 0);
  questionsOf(player[4][0]).forEach((check, q) => pick(check.answer, q));
  assert.match(view(u), /Warm-Up: From an Earlier Lesson/);
  assert.match(view(u), /data-k="forward" disabled/, 'the warm-up is not answered yet');
  run('M3.pickWarm')(player[4][0].warm.answer);
  assert.match(view(u), /data-hdl-page="1" data-k="forward">Next Page/);
  answerAll(4);
  await flush();
  assert.match(view(u), /Next: 3\.5 · Clarify, Stay Fair and Follow Through/);
  // 3.5 ends the filed lesson: lesson-02's Coming up, then the Knowledge Check.
  answerAll(5);
  await flush();
  html = view(u);
  assert.match(html, /3\.5 · Done/);
  assert.ok(html.includes(esc(lessons[1].comingUp)), '3.5’s Done card shows lesson-02’s Coming up');
  assert.match(html, /Next: 3\.6 · Knowledge Check/);
  // Each reading has its own saved date.
  [1, 2, 3, 4, 5].forEach((n) => assert.match(dateOf(u, n), /^\d{4}-/, `its-11-reading-${n}`));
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
  open(3, player[3].length - 1);
  assert.match(view(u), /That didn’t save, so this lesson is not marked done yet[\s\S]*Try Again/);
  assert.match(view(u), new RegExp(`${player[3].length} of ${player[3].length} Complete`), 'the answers are kept');
  ctx.supabaseResponder = () => ({ data: null, error: null });
}

/* ---------------------------------------------------- interactive parts */

const words = (html) => html.replace(/<\/?(code|strong)[^>]*>/g, '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ');
// A block's text as the page shows it (code marks dropped).
const plain = (text) => words(esc(text).replace(/`|\*\*/g, '')).trim();
const pageWords = (u, reading, page) => { open(reading, page); return words(view(u)); };
const count = (haystack, needle) => haystack.split(needle).length - 1;

// Every paragraph and list item of a page's blocks shows exactly once, with
// every explorer, hub and list part opened, so no part drops or repeats a word.
function testEveryTextShowsOnce() {
  const u = user('once');
  fresh(u);
  run("M3.ui = { 'jargon-current': '0', jargon: ['0', '1', '2', '3'], 'labels-current': '0', labels: ['0'], 'kb-current': '0', kb: ['0'], 'classes-current': '0', classes: ['0'], 'groups-current': '0', groups: ['0'] }");
  [1, 2, 3, 4, 5].forEach((reading) => {
    const blocks = blocksOf(reading);
    player[reading].forEach((page, i) => {
      // The diagrams repeat some lines in their own words, so they are left out of the count.
      open(reading, i);
      const shown = words(view(u).replace(/<figure[\s\S]*?<\/figure>/g, ''));
      page.at.forEach((at) => {
        const block = blocks[at];
        const texts = block.p ? [block.p] : block.ul || block.ol || [];
        // A part that shows a block shows it as the page's own text; "shown" parts add nothing.
        texts.forEach((text) => {
          if (block.p && block.p.includes('Don’t argue')) return; // covered by the chips test below
          if (block.p && /\.\s+(?=A plain reassignment)/.test(block.p)) return; // two sentences, in the finder test
          assert.equal(count(shown, plain(text)), 1, `reading ${reading} page ${i + 1} block ${at}: "${text}" shows`);
        });
      });
    });
  });
  run('M3.ui = {}');
}

function testParts() {
  const u = user('parts');
  fresh(u);
  const r1 = blocksOf(1);
  const r3 = blocksOf(3);

  // Calm flow and the Don't chips, 3.1 page 1: four moves in order, then three chips.
  let html = (open(1, 0), view(u));
  const flow = /<ol class="hdl-flow">[\s\S]*?<\/ol>/.exec(html)[0];
  [1, 2, 3, 4].forEach((n) => assert.ok(flow.includes(`<strong>Move ${n}</strong>`), `Move ${n}`));
  r1[2].ol.forEach((item) => assert.equal(count(words(flow), plain(item)), 1, `${item} shows once in the flow`));
  assert.match(html, /The four CALM moves, in order/);
  const chips = /<ul class="its11-chips">[\s\S]*?<\/ul>/.exec(html)[0];
  const chipItems = chips.match(/<li>[\s\S]*?<\/li>/g).map((li) => words(li).trim());
  assert.equal(chipItems.length, 3, 'three Don’t chips');
  assert.equal(chipItems.join(' '), plain(r1[3].p), 'the chips say the whole sentence group, nothing added or dropped');
  chipItems.forEach((chip) => assert.match(chip, /^Don’t /));
  assert.equal((html.match(/<figure /g) || []).length, 1, 'the CALM diagram stays');

  // Page 2 has no block: its sorter comes from page.parts, with a verdict on a pick.
  html = (open(1, 1), view(u));
  assert.match(html, /Try it: is each line a CALM move\? Pick one for each\./);
  assert.equal((html.match(/data-hdl-set="calm\d"/g) || []).length, 8, 'two buttons on each of four lines');
  run("M3.ui = { calm1: 'CALM move', calm0: 'CALM move' }");
  html = view(u);
  assert.match(html, /<strong>Not quite\.<\/strong> That blames someone else, and CALM never blames\./);
  assert.match(html, /<strong>Right\.<\/strong> You stay steady and let them finish\./);
  run('M3.ui = {}');

  // Jargon explorer, 3.1 page 3: the detail's label is "User hears:", for every row.
  const table = r1[7].table;
  html = (open(1, 2), view(u));
  table.rows.forEach(([says]) => assert.ok(html.includes(`<strong>${esc(says)}</strong>`), `a button for ${says}`));
  assert.ok(!html.includes('User hears:'), 'nothing is open at first');
  table.rows.forEach(([, hears], i) => {
    run(`M3.ui = { 'jargon-current': '${i}', jargon: ['${i}'] }`);
    const detail = view(u);
    assert.ok(detail.includes(`<b>User hears:</b> ${esc(hears)}`), `row ${i + 1} shows what the user hears`);
    assert.match(detail, new RegExp(`1 of ${table.rows.length} lines explored`));
  });
  run('M3.ui = {}');

  // Hub, 3.3 page 9: seven groups at their grid positions; a click shows what a group owns.
  const groups = r3[22].table;
  const places = { 'Service Desk (Tier 1)': [2, 2], 'Desktop Support (Tier 2)': [2, 1], 'Network Operations': [1, 1], 'Server & Identity': [1, 2], 'Messaging & Collaboration': [1, 3], 'Security Operations (SOC)': [2, 3], Facilities: [3, 2] };
  assert.deepEqual(copy(groups.rows.map((row) => row[0])), Object.keys(places), 'the table’s seven groups, in the hub’s order');
  html = (open(3, 8), view(u));
  assert.equal((html.match(/class="hdl-hub-cell/g) || []).length, 7, 'seven groups');
  assert.match(html, /0 of 7 groups explored/);
  assert.equal((html.match(/class="hdl-hub-cell is-hub"/g) || []).length, 1, 'one hub');
  groups.rows.forEach(([name, owns]) => {
    const [row, col] = places[name];
    assert.ok(html.includes(`<div class="hdl-hub-cell${name === 'Service Desk (Tier 1)' ? ' is-hub' : ''}" style="--hdl-row:${row};--hdl-col:${col}">`), `${name} at row ${row}, column ${col}`);
    assert.ok(!html.includes(`<b>Owns:</b> ${esc(owns)}`), `${name}: closed at first`);
  });
  groups.rows.forEach(([name, owns], i) => {
    run(`M3.ui = { 'groups-current': '${i}', groups: ['${i}'] }`);
    assert.ok(view(u).includes(`<strong>${esc(name)}</strong><p><b>Owns:</b> ${esc(owns)}</p>`), `${name} shows what it owns`);
  });
  run('M3.ui = {}');

  // Checklist, 3.3 page 3: the six things a good handoff holds, ticked one at a time.
  html = (open(3, 2), view(u));
  assert.equal(r3[6].ul.length, 6);
  assert.equal((html.match(/data-hdl-tick="handoff"/g) || []).length, 6, 'six items to tick');
  r3[6].ul.forEach((item) => assert.equal(count(words(html), plain(item)), 1, `${item} shows once`));
  assert.match(html, /0 of 6 ticked/);
  run("M3.ui = { handoff: ['0', '1'] }");
  assert.match(view(u), /2 of 6 ticked/);
  run('M3.ui = {}');

  // Labels explorer and handoff finder, 3.3 page 4: the finder's two sentences, one for each kind of ticket.
  html = (open(3, 3), view(u));
  r3[8].table.rows.forEach(([label]) => assert.ok(html.includes(`<strong>${esc(label)}</strong>`), `a button for ${label}`));
  const sentences = r3[9].p.split(/(?<=\.)\s+/);
  assert.equal(sentences.length, 2, 'two sentences in the finder');
  const lines = /<ul class="hdl-lines">[\s\S]*?<\/ul>/.exec(html)[0].match(/<li[^>]*>[\s\S]*?<\/li>/g).map((li) => words(li).trim());
  assert.deepEqual(lines, sentences.map(plain), 'the finder shows both sentences as written');
  ['An urgent or security ticket', 'A routine ticket'].forEach((name) => assert.ok(html.includes(name), `a button for ${name}`));
  run("M3.ui = { 'fits-current': '0', fits: ['0'] }");
  assert.match(view(u), /<li class="is-lit">[^<]*A warm handoff[\s\S]*Warm handoff\./);
  run("M3.ui = { 'fits-current': '1', fits: ['0', '1'] }");
  assert.match(view(u), /<li class="is-lit">[^<]*A plain reassignment[\s\S]*Plain reassignment\./);
  assert.match(view(u), /2 of 2 found/);
  run('M3.ui = {}');

  // Note builder, 3.3 page 7: the lead-in, then the four parts as steps.
  const parts = r3[17].ol;
  assert.equal(parts.length, 4, 'four parts');
  html = (open(3, 6), view(u));
  assert.ok(html.includes(esc(r3[16].p)), 'the lead-in is the part’s heading');
  const noteFlow = /<ol class="hdl-flow">[\s\S]*?<\/ol>/.exec(html)[0];
  [1, 2, 3, 4].forEach((n, i) => {
    assert.ok(noteFlow.includes(`<strong>Part ${n}</strong>`), `Part ${n}`);
    assert.equal(count(words(noteFlow), plain(parts[i])), 1, `part ${n} shows once`);
  });
  assert.equal(count(words(html), plain(r3[16].p)), 1, 'the lead-in shows once');
  assert.equal((html.match(/<figure /g) || []).length, 1, 'the diagram stays');

  // The practice page with no block, 3.3 page 2: its sorter comes from page.parts.
  html = (open(3, 1), view(u));
  assert.match(html, /Try it: escalate now, or keep working it\? Pick one for each line\./);
  assert.equal((html.match(/data-hdl-set="escalate\d"/g) || []).length, 6, 'two buttons on each of three lines');
  run("M3.ui = { escalate0: 'Escalate', escalate1: 'Escalate' }");
  html = view(u);
  assert.match(html, /<strong>Right\.<\/strong> Anything that touches security goes up\./);
  assert.match(html, /<strong>Not quite\.<\/strong> The approved path is not used up yet\./);
  run('M3.ui = {}');
}

/* ------------------------------------------- names and Prove It safety */

// Everything this module's player and check add: the questions, options,
// feedback and the parts' own text, both checks' questions and the flashcards.
function addedText() {
  return `${read('portal/it-support-module-11-player.js')}\n${read('portal/it-support-module-11-cards.js')}\n${JSON.stringify(copy(run('[ITS11_CHECK, ITS11_APLUS_CHECK]')))}`;
}

function testNamesDontCollide() {
  const names = ['Odile', 'Imogen'];
  const tickets = ['INC0030301', 'INC0030302', 'INC0030305'];
  const added = addedText();
  [...names, ...tickets].forEach((word) => assert.match(added, new RegExp(`\\b${word}\\b`), `${word} is used`));
  const sim = read('ui/helpdesk-data.js');
  const others = ['ui/helpdesk.js', 'ui/helpdesk-coaches.js', ...fs.readdirSync(path.join(ROOT, 'portal')).filter((f) => /^it-support-module-\d+\.js$/.test(f) && f !== 'it-support-module-11.js').map((f) => `portal/${f}`)]
    .map(read).join('\n');
  [...names, ...tickets].forEach((word) => {
    assert.doesNotMatch(sim, new RegExp(`\\b${word}\\b`), `${word} is not in ui/helpdesk-data.js`);
    assert.doesNotMatch(others, new RegExp(`\\b${word}\\b`), `${word} is not used by another module, the simulator or its coaches`);
  });
  // No other new ticket or article numbers.
  const numbers = added.match(/\bINC\d{7}\b/g) || [];
  assert.deepEqual([...new Set(numbers)].sort(), tickets, 'only the two new ticket numbers');
  assert.doesNotMatch(added, /\b(RITM|KB)\d{7}\b|\bHD-\d{4}\b/);
}

// The Prove It is the ticket HD-2133 in ui/helpdesk-data.js. Its own words are
// read from that file here, so this test never repeats them.
function proveItWords() {
  const data = read('ui/helpdesk-data.js');
  const start = data.indexOf("id: 'HD-2133'");
  assert.ok(start >= 0, 'the Prove It ticket is in the simulator data');
  const block = data.slice(start, data.indexOf('diagnosisOptions', start));
  const one = (re) => { const m = re.exec(block); assert.ok(m, `${re} in the ticket`); return m[1]; };
  const requester = one(/requester: '([^']+)'/);
  const found = [
    'HD-2133', one(/number: '([^']+)'/), requester, ...requester.split(' '), one(/device: '([^']+)'/),
    // The application and its runtime: the ticket's camel-case names.
    ...new Set(block.match(/\b[A-Z][A-Za-z0-9]*[A-Z][a-z][A-Za-z0-9]*\b/g) || []),
  ];
  assert.ok(found.length >= 6, 'the ticket gives its id, number, person, device and application');
  return found;
}

function testProveItSafety() {
  const found = proveItWords();
  const checks = [1, 2, 3].flatMap((n) => player[n].flatMap(questionsOf));
  const said = JSON.stringify(checks) + JSON.stringify(copy(run('ITS11_CHECK')));
  const source = read('portal/it-support-module-11-player.js');
  found.forEach((word) => {
    const re = new RegExp(esc(word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    assert.doesNotMatch(source, re, 'the player file never names a word of the Prove It ticket');
    assert.doesNotMatch(said, re, 'no check names a word of the Prove It ticket');
  });
  // The parts' own lines are in the player file, covered above; the Prove It's
  // names also stay out of what each part draws on a page.
  const u = user('safe');
  fresh(u);
  [1, 2, 3].forEach((n) => player[n].forEach((_, i) => {
    const html = (open(n, i), view(u));
    found.slice(0, 5).forEach((word) => assert.ok(!html.includes(word), `no page draws ${word}`));
  }));
}

function testCiRunsThisFile() {
  assert.match(read('bin/ci-check.sh'), /^node tests\/hdesk-m03-player\.test\.js$/m);
}

(async () => {
  testCoverage();
  testEveryPageDraws();
  await testGatingAndSave();
  await testFailedSave();
  testEveryTextShowsOnce();
  testParts();
  testNamesDontCollide();
  testProveItSafety();
  testCiRunsThisFile();
  console.log('hdesk-m03-player tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
