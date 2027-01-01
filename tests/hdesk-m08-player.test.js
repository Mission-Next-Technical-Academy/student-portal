// Module 8's Learn It player (portal/it-support-module-06-player.js), on the
// shared Help Desk engine.
//
//   - Every block of each lesson is on exactly one page (an h5 is its page's
//     title; the "Reading N" heading is the screen's own title).
//   - Every check has 3 or more options; Next waits until each one is right.
//   - The last right check saves the lesson's existing done date, once; a
//     failed save keeps the answers and says so. Each lesson shows its own
//     "What You'll Learn" and "Coming up" (8.3 and 8.4 share one filed lesson).
//   - The interactive parts show all the text they cover, after clicks.
//   - New example names never collide with the simulator or other modules,
//     and nothing here rehearses the Prove It ticket (an expired account).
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
run("var M8 = HdeskLearn.get('its-06')");
run('HdeskLearn.random = () => 0.999999');
ctx.render = () => {};
const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const player = run('ITS06_PLAYER');
const copy = (value) => JSON.parse(JSON.stringify(value));
const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const READINGS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const NEW_READINGS = [5, 6, 7, 8, 9]; // Lessons 8.5 to 8.9 (2026-12-29)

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
const view = (u) => run(`MODULE_LABS['it-support/8']`).view(u, HD);
const open = (reading, page = 0) => run(`M8.player = { reading: ${reading}, page: ${page} }`);
const pick = (choice, question = 0) => run('M8.pick')(question, choice);
const questionsOf = (page) => [page.check, ...(page.more || [])];
const dateOf = (u, n) => run('itsReadingDate')(u, 'its-06', n);
const lessons = run('ITS06_ENGINE_LESSONS');
// Each reading's own lines, from the module's source data (Lessons 8.3 and 8.4
// share one filed lesson; their lines sit on each reading's heading block).
const readingOf = (n) => run('ITS06_LESSONS').flatMap((lesson) => lesson.readings).find((r) => r.number === n);
const steps = copy(run('ITS06_STEPS'));
function fresh(u, responder = () => ({ data: null, error: null })) {
  ctx.localStorage.clear();
  ctx.supabaseResponder = responder;
  run('itsReadingsSaving.clear(); itsReadingsFailed.clear(); M8.reset(); M8.ui = {}');
  run('its06SortPicks = {}; its06SortUser = null');
  view(u);
}
function answerAll(reading) {
  player[reading].forEach((page, i) => {
    open(reading, i);
    if (page.warm) run('M8.pickWarm')(page.warm.answer);
    questionsOf(page).forEach((check, q) => pick(check.answer, q));
  });
}
const checkCount = (reading) => player[reading].reduce((sum, page) => sum + questionsOf(page).length + (page.warm ? 1 : 0), 0);

function testCoverage() {
  // The saved lesson keys stay its-06-reading-1..4, and the new ones follow.
  assert.deepEqual(copy(run('itsReadingNumbersIn')(lessons.flatMap((lesson) => lesson.blocks))), READINGS);
  READINGS.forEach((reading) => {
    const { blocks } = run('M8.reading')(reading);
    assert.ok(blocks.length > 5 && !blocks.some((b) => b.h), `lesson ${reading} segment`);
    const shown = player[reading].flatMap((page) => [...(page.h === undefined ? [] : [page.h]), ...page.at]);
    assert.equal(shown.join(), Array.from(blocks, (_, i) => i).join(), `lesson ${reading}: every block once, in order`);
    player[reading].forEach((page) => {
      assert.ok(page.title || blocks[page.h].h5, 'a page title');
      [...Object.keys(page.swap || {}), ...Object.keys(page.after || {})].forEach((at) => assert.ok(page.at.includes(Number(at)), 'a part sits on a block of its page'));
      [...Object.values(page.swap || {}), ...Object.values(page.after || {})].forEach((name) => assert.equal(typeof run(`ITS06_PARTS.${name}`), 'function', `part ${name}`));
      questionsOf(page).forEach((check) => {
        assert.ok(check.options.length >= 3, `"${check.q}" has 3 or more options`);
        assert.ok(check.options[check.answer], 'the answer is an option');
        check.options.forEach(([, line]) => assert.ok(line, 'every option has a feedback line'));
        check.options.forEach(([, line], i) => { if (i !== check.answer) assert.doesNotMatch(line, /\b(correct|right answer|best answer)\b/i, 'a wrong option’s line never gives the answer away'); });
      });
    });
  });
  // Pages and questions per page, as the plan lists them.
  assert.equal(READINGS.map((n) => player[n].length).join(), '5,3,5,5,2,3,3,3,3');
  assert.equal(READINGS.map((n) => player[n].map((page) => questionsOf(page).length).join('')).join(), '12121,221,12121,21211,33,333,333,333,333');
  // The new lessons: 14 pages, 42 page checks, 5 warm-ups, 14 activities.
  const pages = NEW_READINGS.flatMap((n) => player[n]);
  assert.equal(pages.length, 14);
  assert.equal(pages.flatMap(questionsOf).length, 42);
  assert.equal(pages.flatMap(questionsOf).filter((check) => check.options.length === 3).length, 42);
  assert.equal(pages.filter((page) => page.warm).length, 5);
  assert.ok(NEW_READINGS.every((n) => player[n][0].warm && player[n][0].warm.options.length === 3), 'each new lesson opens with a warm-up');
  assert.equal(pages.flatMap((page) => [...Object.values(page.swap || {}), ...Object.values(page.after || {})]).length, 14);
  const titles = (n) => copy(player[n].map((page) => page.title || run('M8.reading')(n).blocks[page.h].h5));
  assert.deepEqual(titles(1), ['Four States That Look Alike', 'Locked Out and Disabled', 'Account Expired and Password Expired', 'The Habit and How Strong the Check Must Be', 'Read, Then Act']);
  assert.deepEqual(titles(2), ['Groups Grant Access', 'Joiners, Movers and Leavers', 'The License Group and Distribution Lists']);
  assert.deepEqual(titles(3), ['One Identity, Two Places', 'Two Consoles, Licenses and Service Health', 'MFA and a Replaced Phone', 'Sign-in Logs and Shared Mailboxes', 'Four Objects That Sound Alike']);
  assert.deepEqual(titles(4), ['How a Phone Connects', 'Company Phone or Personal Phone', 'Compliance, Sync and Data Caps', 'Side by Side', 'Phone Connections and Missing Work Mail']);
  assert.deepEqual(titles(5), ['3G, 4G and 5G', 'Cloud Words on a Microsoft 365 Ticket']);
  assert.deepEqual(titles(6), ['Email and Files', 'Working Together', 'From Active Directory to the Cloud']);
  assert.deepEqual(titles(7), ['Locking the Screen', 'Profiles, Updates and Protection', 'When the Phone Is Gone']);
  assert.deepEqual(titles(8), ['Apps and Updates That Fail', 'Slow, Hot and Restarting', 'Connections and the Screen']);
  assert.deepEqual(titles(9), ['Where Bad Apps Come From', 'Nine Signs on a Phone', 'What You Do, and What the SOC Does']);
}

function testEveryPageDraws() {
  const u = user('draw');
  fresh(u);
  READINGS.forEach((reading) => player[reading].forEach((page, i) => {
    open(reading, i);
    const html = view(u);
    assert.match(html, new RegExp(`Page ${i + 1} of ${player[reading].length}`));
    assert.match(html, new RegExp(`Learn It · Lesson 8\\.${reading}<`));
    assert.match(html, /Check Your Understanding/);
    const text = html.replace(/<[^>]+>/g, ' ');
    assert.doesNotMatch(text, /undefined|\[object|\*\*|`|Reading \d|Lab 8\.[12]\b/, `lesson ${reading} page ${i + 1}`);
    // What You'll Learn: each lesson shows its own list on its first page only
    // (8.3 and 8.4 share one filed lesson but not one list).
    const learn = html.includes('What You’ll Learn');
    assert.equal(learn, i === 0, `lesson ${reading} page ${i + 1}: What You’ll Learn`);
    if (learn) readingOf(reading).learn.forEach((line) => assert.ok(html.includes(esc(line)), line));
  }));
  assert.notDeepEqual(copy(readingOf(3).learn), copy(readingOf(4).learn), '8.3 and 8.4 list different things');
}

async function testGatingAndSave() {
  const u = user('gate');
  fresh(u);
  open(1);
  let html = view(u);
  assert.match(html, new RegExp(`0 of ${player[1].length} Complete`));
  assert.match(html, /data-hdl-page="\d" data-k="forward" disabled/);
  // A page with two questions: one right is not enough.
  open(1, 1);
  pick(0);
  assert.match(view(u), /Not quite\./);
  assert.ok(!view(u).includes(esc(player[1][1].check.options[player[1][1].check.answer][1])), 'a wrong pick never shows the right answer’s line');
  pick(player[1][1].check.answer);
  assert.match(view(u), /data-k="forward" disabled/, 'one of two questions right is not enough');
  pick(player[1][1].more[0].answer, 1);
  assert.match(view(u), /Correct\.[\s\S]*data-hdl-page="\d" data-k="forward">Next Page/);
  assert.equal(dateOf(u, 1), '', 'one page is not the lesson');

  for (const n of READINGS) {
    answerAll(n);
    assert.match(view(u), /Saving…/);
    assert.equal(dateOf(u, n), '', 'not done until the write is confirmed');
    await flush();
    assert.match(dateOf(u, n), /^\d{4}-/, `its-06-reading-${n} has its own saved date`);
    html = view(u);
    assert.match(html, new RegExp(`8\\.${n} · Done[\\s\\S]*You Finished the Lesson[\\s\\S]*All ${checkCount(n)} checks answered`));
    const own = readingOf(n).comingUp;
    if (NEW_READINGS.includes(n)) {
      // The new lessons have no lab line: none of an earlier one shows.
      assert.ok(!html.includes('Coming up in your lab'), `8.${n} shows no Coming up`);
    } else {
      assert.ok(own, `lesson 8.${n} has its own Coming up line`);
      assert.ok(html.includes(esc(own)), `8.${n}’s Done card shows its own Coming up`);
    }
    const next = steps[n];
    assert.match(html, new RegExp(`Next: ${next.num.replace('.', '\\.')} · ${next.title.replace(/[+()]/g, '\\$&')}`));
  }
  assert.notEqual(readingOf(3).comingUp, readingOf(4).comingUp, '8.3 and 8.4 each show their own Coming up');
}

async function testFailedSave() {
  const u = user('fail');
  fresh(u, (call) => (call.table === 'module_progress' && ['insert', 'update'].includes(call.op)
    ? { data: null, error: { message: 'offline' } } : { data: null, error: null }));
  const log = ctx.console.error;
  ctx.console.error = () => {};
  answerAll(4);
  await flush();
  ctx.console.error = log;
  assert.equal(dateOf(u, 4), '');
  open(4, player[4].length - 1);
  assert.match(view(u), /That didn’t save, so this lesson is not marked done yet[\s\S]*Try Again/);
  assert.match(view(u), new RegExp(`${player[4].length} of ${player[4].length} Complete`), 'the answers are kept');
  ctx.supabaseResponder = () => ({ data: null, error: null });
}

/* ---------------------------------------------------- interactive parts */

const words = (html) => html.replace(/<\/?(code|strong|b)[^>]*>/g, '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ');
// A block's text as the page shows it (code and bold marks dropped).
const plain = (text) => words(esc(text).replace(/`|\*\*/g, '')).trim();
// Every state a page's buttons can reach, by clicking each one in turn (as
// the engine does: set keeps one value, add collects), and all the words any
// state shows.
function explore(u, reading, pageIndex) {
  const states = new Set();
  const queue = [{}];
  const seenWords = [];
  while (queue.length && states.size < 400) {
    const ui = queue.shift();
    const key = JSON.stringify(ui);
    if (states.has(key)) continue;
    states.add(key);
    run(`M8.ui = ${key}`);
    open(reading, pageIndex);
    const html = view(u);
    seenWords.push(words(html));
    for (const m of html.matchAll(/data-hdl-(set|add)="([^"]+)" data-value="([^"]*)"/g)) {
      const next = copy(ui);
      if (m[1] === 'set') next[m[2]] = m[3];
      else { next[m[2]] = [...new Set([...(ui[m[2]] || []), m[3]])]; next[`${m[2]}-current`] = m[3]; }
      queue.push(next);
    }
  }
  run('M8.ui = {}');
  return seenWords.join(' ');
}
// The text a block holds, one string a piece.
function blockTexts(block) {
  if (block.p) return [block.p];
  if (block.ul) return block.ul;
  if (block.ol) return block.ol;
  if (block.table) return [...block.table.rows.flat()];
  return [];
}

function testParts() {
  const u = user('parts');
  fresh(u);
  // Every part that swaps a block out shows all that block's text across its
  // states; a part placed after a block only adds to it.
  let swapped = 0;
  READINGS.forEach((reading) => {
    const { blocks } = run('M8.reading')(reading);
    player[reading].forEach((page, i) => {
      const swaps = Object.entries(page.swap || {});
      if (!swaps.length) return;
      const all = explore(u, reading, i);
      swaps.forEach(([at, name]) => {
        if (name === 'cardsort' || name === 'order') return; // the sort has its own test; `order` is checked below
        swapped += 1;
        blockTexts(blocks[at]).forEach((text) => {
          const want = plain(text);
          assert.ok(all.includes(want), `lesson ${reading} page ${i + 1} (${name}): shows "${want.slice(0, 60)}"`);
        });
      });
    });
  });
  assert.ok(swapped >= 9, `${swapped} swapped parts checked`);

  // Opening a page draws no text twice: a swapped block's words appear once at rest.
  const { blocks: r4 } = run('M8.reading')(4);
  open(4, 1);
  run('M8.ui = {}');
  const rest = words(view(u));
  assert.equal(rest.split(plain(r4[3].ul[0])).length - 1, 1, 'the company-phone bullets show once');

  // Lockout: one step shows at first, and the next click adds one.
  open(1, 1);
  let html = view(u);
  const steps1 = run('M8.reading')(1).blocks[4].ul.length;
  assert.match(html, new RegExp(`1 of ${steps1}`));
  assert.match(html, /data-hdl-set="lockout" data-value="2"/);
  run(`M8.ui = { lockout: '${steps1}' }`);
  html = view(u);
  assert.match(html, new RegExp(`${steps1} of ${steps1}`));
  assert.doesNotMatch(html, /data-hdl-set="lockout"/, 'no button once every step shows');
  run('M8.ui = {}');

  // Admin-center sorter: a wrong pick says Not quite and a right pick says Right.
  open(3, 1);
  run("M8.ui = { consoles0: 'entra', consoles1: 'entra' }");
  html = view(u);
  assert.match(html, /<strong>Not quite\.<\/strong> Read the two bullets above again\./);
  assert.match(html, /<strong>Right\.<\/strong> The Entra admin center has sign-in logs\./);
  run('M8.ui = {}');

  // Sign-in row: the button for one part lights that part.
  open(3, 3);
  run("M8.ui = { signin: '2' }");
  html = view(u);
  assert.match(html, /<span class="its06-sample-part is-lit">Office network<\/span>/);
  assert.match(html, /<strong>Office network<\/strong> shows where from\./);
  run('M8.ui = {}');

  // Company or personal phone: the switch shows two bullets for each.
  open(4, 1);
  run("M8.ui = { managed: 'personal' }");
  html = view(u);
  const shownWords = words(html);
  assert.ok(shownWords.includes(plain(r4[3].ul[2])) && shownWords.includes(plain(r4[3].ul[3])), 'personal shows bullets 3 and 4');
  assert.ok(!shownWords.includes(plain(r4[3].ul[0])), 'and not the company phone’s');
  run('M8.ui = {}');

  // Table 5: five labelled rows for the picked kind of phone.
  open(4, 3);
  run("M8.ui = { sides: '1' }");
  html = view(u);
  assert.equal((html.match(/<dt>/g) || []).length, r4[7].table.rows.length, 'every row has its label');
  run('M8.ui = {}');
}

// "When work mail stops…": the four things to check, in the lesson's order.
function testOrderPart() {
  const u = user('order');
  fresh(u);
  const { blocks } = run('M8.reading')(4);
  const all = explore(u, 4, 4);
  assert.ok(all.includes('When work mail stops on a phone but works on the laptop, check in this order:'), 'the sentence’s lead-in');
  assert.match(blocks[10].p, /Service health, the phone’s compliance in Intune, the sign-in log, then the app’s account on the phone\.$/);
  ['Service health', 'compliance in Intune', 'the sign-in log', 'account on the phone'].forEach((name) => assert.ok(all.includes(name), `the order shows ${name}`));
}

/* ------------------------------------------- names and Prove It safety */

// Everything this module's player adds: the questions, options, feedback and
// the parts' own text.
const playerSource = () => fs.readFileSync(path.join(ROOT, 'portal/it-support-module-06-player.js'), 'utf8');

function testNamesDontCollide() {
  const names = ['Nadine', 'Nikhil', 'Mireille', 'Norbert'];
  const added = playerSource();
  names.forEach((name) => assert.match(added, new RegExp(`\\b${name}\\b`), `${name} is used`));
  const sim = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-data.js'), 'utf8');
  const others = ['ui/helpdesk.js', 'ui/helpdesk-coaches.js', ...fs.readdirSync(path.join(ROOT, 'portal')).filter((f) => /^it-support-module-\d+(-player)?\.js$/.test(f) && !/module-06/.test(f)).map((f) => `portal/${f}`)]
    .map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  names.forEach((name) => {
    assert.doesNotMatch(sim, new RegExp(`\\b${name}\\b`), `${name} is not in ui/helpdesk-data.js`);
    assert.doesNotMatch(others, new RegExp(`\\b${name}\\b`), `${name} is not used by another module or the simulator`);
  });
  // No new ticket or article numbers.
  assert.doesNotMatch(added, /\b(INC|RITM)\d{7}\b|\bHD-\d{4}\b|\bSR-\d{4}\b/);
  // An ifWrong or option line never names a table or diagram by number.
  READINGS.forEach((n) => player[n].forEach((page) => questionsOf(page).forEach((check) => check.options.forEach(([, line]) => assert.doesNotMatch(line, /\b(Table|Diagram|Figure) \d/, line)))));
}

// The Prove It is an expired account: no check or part practises it (the
// lesson's own text and the card sort are as written).
function testProveItSafety() {
  const expiry = /account(?:s)? (?:has |have )?expired|expired account|account expiry|extend (?:the|an|his|her) account|sponsor|expires? in/i;
  const asked = READINGS.flatMap((n) => player[n].flatMap(questionsOf));
  assert.doesNotMatch(JSON.stringify(asked), expiry, 'no question is about an expired account');
  const source = playerSource();
  const partsCode = source.slice(source.indexOf('/* ---------------------------------------------------- Interactive parts */'));
  assert.doesNotMatch(partsCode, expiry, 'no part is about an expired account');
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin/ci-check.sh'), 'utf8'), /^node tests\/hdesk-m08-player\.test\.js$/m);
}

(async () => {
  testCoverage();
  testEveryPageDraws();
  await testGatingAndSave();
  await testFailedSave();
  testParts();
  testOrderPart();
  testNamesDontCollide();
  testProveItSafety();
  testCiRunsThisFile();
  console.log('hdesk-m08-player tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
