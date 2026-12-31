// Module 11's Learn It player (portal/it-support-module-09-player.js), on the
// shared Help Desk engine.
//
//   - Every block of each of the ten readings is on exactly one page (the
//     "Reading N" heading is the screen's own title), and every line of every
//     list item shows once.
//   - Every check has 3 or more options; Next waits until each one is right.
//   - The last right check saves the reading's existing done date, once; a
//     failed save keeps the answers and says so. Each reading's Done card shows
//     its own "Coming up".
//   - Every "Table N" and "diagram N" mention says which page it is on.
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
run("var M11 = HdeskLearn.get('its-09')");
// Keep every shuffle in its written order.
run('HdeskLearn.random = () => 0.999999');
ctx.render = () => {};
const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const player = run('ITS09_PLAYER');
const READINGS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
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
const view = (u) => run(`MODULE_LABS['it-support/11']`).view(u, HD);
const open = (reading, page = 0) => run(`M11.player = { reading: ${reading}, page: ${page} }`);
const pick = (choice, question = 0) => run('M11.pick')(question, choice);
const questionsOf = (page) => [page.check, ...(page.more || [])];
const dateOf = (u, n) => run('itsReadingDate')(u, 'its-09', n);
const lessons = copy(run('ITS09_LESSONS'));
function fresh(u, responder = () => ({ data: null, error: null })) {
  ctx.localStorage.clear();
  ctx.supabaseResponder = responder;
  run('itsReadingsSaving.clear(); itsReadingsFailed.clear(); M11.reset(); M11.ui = {}');
  view(u);
}
function answerAll(reading) {
  player[reading].forEach((page, i) => { open(reading, i); if (page.warm) run('M11.pickWarm')(page.warm.answer); questionsOf(page).forEach((check, q) => pick(check.answer, q)); });
}
const words = (html) => html.replace(/<\/?(code|strong)[^>]*>/g, '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ');
// A block's text as the page shows it (code and bold marks dropped).
const plain = (text) => words(esc(text).replace(/`|\*\*/g, '')).trim();
// Letters and digits only: a part may split a line into a label and its text.
const letters = (text) => plain(text).replace(/[^A-Za-z0-9]/g, '');
const linesOf = (block) => [].concat(block.p || [], (block.ul || block.ol || []).flatMap((item) => [].concat(item)));
// What a part must show after the clicks: the block's lines, and every cell of
// a table (its row labels and detail cells), so a table swapped for an
// explorer is checked too (2026-12-17).
const partLinesOf = (block) => [...linesOf(block), ...(block.table ? block.table.rows.flat() : [])];

/* ---------------------------------------------------------------- coverage */

// 'ok' when the pages list blocks 0..count-1 once each, in order.
const coverage = (shown, count) => (shown.join() === Array.from({ length: count }, (_, i) => i).join() ? 'ok' : `got ${shown.join()}`);

function testCoverage() {
  // The saved reading keys are its-09-reading-1..10; each filed lesson key
  // holds its old lessons and then its A+ ones.
  assert.deepEqual(copy(run('itsReadingNumbersIn')(lessons.flatMap((lesson) => lesson.blocks))), [1, 2, 6, 8, 3, 4, 5, 7, 9, 10]);
  READINGS.forEach((reading) => {
    const { blocks } = run('M11.reading')(reading);
    assert.ok(blocks.length > 3 && !blocks.some((b) => b.h), `reading ${reading} segment`);
    const shown = player[reading].flatMap((page) => [...(page.h === undefined ? [] : [page.h]), ...page.at]);
    assert.equal(coverage(shown, blocks.length), 'ok', `reading ${reading}: every block once, in order`);
    player[reading].forEach((page) => {
      assert.ok(page.title, 'a page title');
      [...Object.keys(page.swap || {}), ...Object.keys(page.after || {})].forEach((at) => assert.ok(page.at.includes(Number(at)), 'a part sits on a block of its page'));
      [...Object.values(page.swap || {}), ...Object.values(page.after || {})].forEach((name) => assert.equal(typeof run(`ITS09_PARTS.${name}`), 'function', `part ${name}`));
      questionsOf(page).forEach((check) => {
        assert.ok(check.options.length >= 3, `"${check.q}" has 3 or more options`);
        assert.ok(check.options[check.answer], 'the answer is an option');
        check.options.forEach(([, line]) => assert.ok(line, 'every option has a feedback line'));
      });
    });
  });
  // Pages per reading, and the page titles students see.
  assert.equal(READINGS.map((n) => player[n].length).join(), '3,6,5,6,3,3,3,4,2,3');
  assert.deepEqual(copy(player[1].map((p) => p.title)), ['Why Attackers Call the Help Desk', 'The Habits That Stop a Story', 'Security Is Physical Too']);
  assert.deepEqual(copy(player[2].map((p) => p.title)), ['Tricking a Person', 'Forms of Social Engineering', 'Reading a Phishing Email', 'Tells and Where to Look', 'Business Email Compromise', 'What You Do With a Suspicious Message']);
  assert.deepEqual(copy(player[3].map((p) => p.title)), ['Passwords', 'Least Privilege', 'Do and Don’t', 'Multi-Factor Authentication', 'Warning Signs and the Matrix']);
  assert.deepEqual(copy(player[4].map((p) => p.title)), ['Why the First Minutes Matter', 'The First Five Minutes', 'The Eight Fields', 'Malware Signs', 'Tech-Support Scams', 'First Response by Situation']);
  assert.deepEqual(copy(player[5].map((p) => p.title)), ['What a Major Incident Is', 'The Tier 1 Steps', 'Step by Step']);
  // At least one question on every page.
  READINGS.forEach((n) => player[n].forEach((page) => assert.ok(page.check, `5 readings: reading ${n} page "${page.title}" has a check`)));
}

// Every block that is not behind an interactive part shows once, every line of
// it (the multi-line list items too), on the page the player gives it.
function testEveryBlockShowsOnce() {
  const u = user('once');
  fresh(u);
  READINGS.forEach((reading) => {
    const { blocks } = run('M11.reading')(reading);
    player[reading].forEach((page, i) => {
      open(reading, i);
      const html = view(u);
      assert.match(html, new RegExp(`Page ${i + 1} of ${player[reading].length}`));
      assert.match(html, new RegExp(`Learn It · Lesson 11\\.${reading}<`));
      const text = words(html);
      assert.doesNotMatch(text, /undefined|\[object|\*\*|`|Reading \d/, `reading ${reading} page ${i + 1}`);
      assert.doesNotMatch(text, /[.?!],[A-Za-z]/, `reading ${reading} page ${i + 1}: a multi-line item is never joined by a comma`);
      page.at.forEach((at) => {
        if ((page.swap || {})[at]) return;
        linesOf(blocks[at]).forEach((line) => {
          const wanted = plain(line);
          if (!wanted) return;
          assert.equal(text.split(wanted).length - 1, 1, `reading ${reading} page ${i + 1} block ${at}: "${wanted.slice(0, 60)}" shows once`);
        });
      });
      // A block of another page never shows here (a part's text may repeat a heading).
      READINGS.forEach((other) => {
        if (other === reading) return;
        const heading = lessons.flatMap((l) => l.blocks).find((b) => b.h && b.h.startsWith(`Reading ${other}`));
        assert.ok(!text.includes(plain(heading.h)), `reading ${reading} page ${i + 1} shows no heading of reading ${other}`);
      });
    });
  });
  // The lists with multi-line items (a block's position in its reading).
  [[2, 5], [2, 11], [3, 11], [4, 2], [5, 4]].forEach(([reading, block]) => {
    const b = run('M11.reading')(reading).blocks[block];
    const items = (b.ul || b.ol || []);
    assert.ok(items.some((item) => Array.isArray(item)), `reading ${reading} block ${block} has a multi-line item`);
  });
}

// The guard itself: a missing, doubled or out-of-order block fails it.
function testCoverageGuardCatchesGaps() {
  assert.equal(coverage([0, 1, 2, 3], 4), 'ok');
  assert.notEqual(coverage([0, 1, 3], 4), 'ok', 'a missing block');
  assert.notEqual(coverage([0, 1, 1, 2, 3], 4), 'ok', 'a doubled block');
  assert.notEqual(coverage([0, 2, 1, 3], 4), 'ok', 'a block out of order');
}

/* ------------------------------------------------------------ gating, save */

async function testGatingAndSave() {
  const u = user('gate');
  fresh(u);
  open(1);
  let html = view(u);
  assert.match(html, /0 of 3 Complete/);
  assert.match(html, /data-hdl-page="1" data-k="forward" disabled/);
  pick(player[1][0].check.answer === 0 ? 1 : 0);
  html = view(u);
  assert.match(html, /Not quite\./);
  assert.ok(!html.includes(esc(player[1][0].check.options[player[1][0].check.answer][1])), 'a wrong pick never shows the right answer’s line');
  pick(player[1][0].check.answer);
  assert.match(view(u), /Correct\./);
  assert.equal(dateOf(u, 1), '', 'one page is not the lesson');

  // Each reading ends with its own Done card, its own Coming up and its own date.
  const heads = lessons.flatMap((l) => l.blocks.filter((b) => b.h)).sort((a, b) => Number(a.h.match(/\d+/)[0]) - Number(b.h.match(/\d+/)[0]));
  for (const reading of READINGS) {
    answerAll(reading);
    if (reading === 1) assert.match(view(u), /Saving…/);
    if (reading === 1) assert.equal(dateOf(u, 1), '', 'not done until the write is confirmed');
    await flush();
    html = view(u);
    assert.match(dateOf(u, reading), /^\d{4}-/, `its-09-reading-${reading}`);
    assert.match(html, new RegExp(`11\\.${reading} · Done`));
    assert.match(html, /You Finished the Lesson/);
    const { comingUp } = heads[reading - 1];
    if (comingUp) assert.ok(html.includes(esc(comingUp)), `Lesson 11.${reading}'s Done card shows its own Coming up`);
    assert.equal(Boolean(comingUp), reading <= 5, 'only the first five lessons have one');
    if (reading < 10) assert.match(html, new RegExp(`Next: 11\\.${reading + 1} · `));
    else assert.match(html, /Next: 11\.11 · Knowledge Check: Security/);
  }
  // Every reading's date shows after a reload.
  run('M11.loadedFor = null; M11.player = null');
  READINGS.forEach((n) => assert.match(dateOf(u, n), /^\d{4}-/, `reading ${n} done after reload`));
  // What You'll Learn: each reading's own list on its first page.
  fresh(user('learn'));
  READINGS.forEach((reading) => {
    open(reading, 0);
    const html = view(user('learn'));
    assert.ok(html.includes('What You’ll Learn'), `reading ${reading} page 1`);
    heads[reading - 1].learn.forEach((line) => assert.ok(html.includes(esc(line)), line));
    if (player[reading].length > 1) {
      open(reading, 1);
      assert.ok(!view(user('learn')).includes('What You’ll Learn'), `reading ${reading} page 2`);
    }
  });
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
  open(5, 2);
  assert.match(view(u), /That didn’t save, so this lesson is not marked done yet[\s\S]*Try Again/);
  assert.match(view(u), /3 of 3 Complete/, 'the answers are kept');
  ctx.supabaseResponder = () => ({ data: null, error: null });
}

/* ------------------------------------------------------ table and diagram */

// Every "Table N" or "diagram N" mention in the lessons or the checks says
// where it is when it is not on the same page: "on page N of this lesson", or
// "in Lesson 11.N".
function testCrossReferences() {
  const mention = /\b(?:[Tt]able|[Dd]iagram) \d\b/g;
  const strings = (block) => [].concat(block.h5 || [], block.p || [], (block.ul || block.ol || []).flatMap((i) => [].concat(i)));
  const located = [];
  const bare = [];
  READINGS.forEach((reading) => {
    const { blocks } = run('M11.reading')(reading);
    player[reading].forEach((page, pageNo) => page.at.forEach((at) => {
      strings(blocks[at]).forEach((line) => {
        [...line.matchAll(mention)].forEach((m) => {
          const after = line.slice(m.index + m[0].length, m.index + m[0].length + 30);
          const spot = `R${reading} page ${pageNo + 1}: ${m[0]}`;
          if (/^,? ?(?:on page \d of this lesson|in Lesson 11\.\d)/.test(after)) located.push(spot);
          else bare.push(spot);
        });
      });
    }));
  });
  // A mention with no place is only allowed beside its own table or diagram, on
  // the same page: Table 8 (11.1 page 3), Table 7 (11.3 page 5) and Table 5 (11.4 page 6).
  assert.deepEqual(bare, ['R1 page 3: Table 8', 'R3 page 5: Table 7', 'R4 page 6: Table 5']);
  assert.deepEqual(located, [
    'R2 page 1: Table 1', 'R2 page 3: Table 2', 'R2 page 3: Diagram 2', 'R3 page 5: Diagram 3',
    'R4 page 1: Diagram 4', 'R4 page 2: Table 4', 'R5 page 2: Table 6',
  ]);
  // The page a located mention names holds that table or diagram.
  const text = JSON.stringify(lessons);
  ['Table 1, on page 2 of this lesson', 'Table 2 on page 4 of this lesson', 'Diagram 2 on page 1 of this lesson', 'Diagram 3 on page 1 of this lesson', 'Diagram 4 on page 1 of this lesson', 'Table 4 on page 3 of this lesson', 'Table 6 on page 3 of this lesson']
    .forEach((needle) => assert.ok(text.includes(needle), needle));
  // Each of those pages is where the named table or diagram sits: the table or
  // diagram's reading page has a part or diagram of that number.
  assert.equal(player[2][1].swap[3], 'forms', 'Table 1 is on 11.2 page 2');
  assert.equal(player[2][3].swap[6], 'tells', 'Table 2 is on 11.2 page 4');
  assert.equal(player[4][2].swap[3], 'fields', 'Table 4 is on 11.4 page 3');
  assert.equal(player[5][2].swap[5], 'steps', 'Table 6 is on 11.5 page 3');
}

/* ---------------------------------------------------- interactive parts */

// Clicks every button a page shows, until nothing new opens, then returns the
// words on the page.
function exploreAll(u, reading, page) {
  run('M11.ui = {}');
  open(reading, page);
  // A button that sets one value shows only that value: click each in turn and
  // keep every word seen. A button that adds opens its card for good.
  let seen = '';
  for (let round = 0; round < 8; round += 1) {
    const html = view(u);
    const before = JSON.stringify(run('M11.ui'));
    for (const m of html.matchAll(/data-hdl-(set|add)="([^"]+)" data-value="([^"]*)"/g)) {
      const [, kind, key, value] = m;
      const k = JSON.stringify(key);
      if (kind === 'set') run(`M11.ui[${k}] = ${JSON.stringify(value)}`);
      else run(`M11.ui[${k}] = [...new Set([...(M11.ui[${k}] || []), ${JSON.stringify(value)}])]; M11.ui[${JSON.stringify(`${key}-current`)}] = ${JSON.stringify(value)}`);
      seen += ` ${words(view(u))}`;
    }
    if (JSON.stringify(run('M11.ui')) === before) break;
  }
  return `${seen} ${words(view(u))}`;
}

function testPartsShowTheirText() {
  const u = user('parts');
  fresh(u);
  const failures = [];
  READINGS.forEach((reading) => {
    const { blocks } = run('M11.reading')(reading);
    player[reading].forEach((page, i) => {
      [...Object.keys(page.swap || {}), ...Object.keys(page.after || {})].forEach((key) => {
        if (!(page.swap || {})[key]) return;
        const text = exploreAll(u, reading, i);
        partLinesOf(blocks[key]).forEach((line) => {
          const wanted = letters(line);
          if (wanted && !letters(text).includes(wanted)) failures.push(`reading ${reading} page ${i + 1} block ${key}: ${plain(line).slice(0, 50)}`);
        });
      });
    });
  });
  assert.deepEqual(failures, [], 'after clicks, every part shows all the text it covers');
  run('M11.ui = {}');
}

/* ------------------------------------------- names and Prove It safety */

function addedText() {
  const source = fs.readFileSync(path.join(ROOT, 'portal/it-support-module-09-player.js'), 'utf8');
  return `${source}\n${JSON.stringify(copy(run('ITS09_CHECKS')))}`;
}

function testNamesDontCollide() {
  const names = ['Wendel', 'Ulrike', 'Vesna', 'Yvette', 'Urban', 'Yusra'];
  const added = addedText();
  names.forEach((name) => assert.match(added, new RegExp(`\\b${name}\\b`), `${name} is used`));
  const sim = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-data.js'), 'utf8');
  const others = ['ui/helpdesk.js', 'ui/helpdesk-coaches.js', ...fs.readdirSync(path.join(ROOT, 'portal')).filter((f) => /^it-support-module-\d+(?:-player)?\.js$/.test(f) && !/^it-support-module-09/.test(f)).map((f) => `portal/${f}`)]
    .map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  names.forEach((name) => {
    assert.doesNotMatch(sim, new RegExp(`\\b${name}\\b`), `${name} is not in ui/helpdesk-data.js`);
    assert.doesNotMatch(others, new RegExp(`\\b${name}\\b`), `${name} is not used by another module or the simulator`);
  });
  assert.doesNotMatch(addedText(), /\b(?:INC|RITM|KB)\d{7}\b|\bHD-\d{4}\b/, 'no new ticket numbers');
}

// The Prove It's cause (an approval the user did not start, an unfamiliar
// sign-in, a new inbox rule) is in no check or part; the readings show it as written.
function testProveItSafety() {
  const checks = READINGS.flatMap((n) => player[n].flatMap(questionsOf));
  const said = JSON.stringify(checks);
  const cause = /MFA fatigue|push bomb|approval prompt|approve sign-in|didn’t start|inbox rule|new rule|unfamiliar sign-in|already approved/i;
  assert.doesNotMatch(said, cause, 'no check is about the Prove It’s cause');
  const parts = fs.readFileSync(path.join(ROOT, 'portal/it-support-module-09-player.js'), 'utf8');
  const partsCode = parts.slice(parts.indexOf('const ITS09_PARTS'));
  // The only mention in the parts is Table 1's own MFA row, kept apart as written (no click, no practice).
  const hits = partsCode.split('\n').filter((line) => !/^\s*\/\//.test(line) && cause.test(line)).map((line) => line.trim());
  assert.deepEqual(hits, ['const isMfa = (row) => /^MFA fatigue/.test(row[0]);', 'const mfa = { ...table, caption: `${table.caption} (the MFA fatigue row)`, rows: table.rows.filter(isMfa) };'], 'no part adds text about it');
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin/ci-check.sh'), 'utf8'), /^node tests\/hdesk-m11-player\.test\.js$/m);
}

(async () => {
  testCoverage();
  testEveryBlockShowsOnce();
  testCoverageGuardCatchesGaps();
  await testGatingAndSave();
  await testFailedSave();
  testCrossReferences();
  testPartsShowTheirText();
  testNamesDontCollide();
  testProveItSafety();
  testCiRunsThisFile();
  console.log('hdesk-m11-player tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
