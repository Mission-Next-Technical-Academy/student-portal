// Module 7's Learn It player (portal/it-support-module-05-player.js), on the
// shared Help Desk engine.
//
//   - Every block of each reading is on exactly one page, in order (the
//     "Reading N" heading is the screen's own title).
//   - Every check has 3 or more options; Next waits until each one is right,
//     and on page 1 of Lessons 7.6 to 7.12 the warm-up too.
//   - The last right check saves the reading's existing done date, once; a
//     failed save keeps the answers and says so. "Coming up" shows on the
//     Done card of every lesson but 7.2, from the reading's own heading.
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
run('HdeskLearn.random = () => 0.999999');
run("var M7 = HdeskLearn.get('its-05')");
ctx.render = () => {};
const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const player = run('ITS05_PLAYER');
const copy = (value) => JSON.parse(JSON.stringify(value));
const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const READINGS = Array.from({ length: 12 }, (_, i) => i + 1);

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
const view = (u) => run(`MODULE_LABS['it-support/7']`).view(u, HD);
const open = (reading, page = 0) => run(`M7.player = { reading: ${reading}, page: ${page} }`);
const pick = (choice, question = 0) => run('M7.pick')(question, choice);
const questionsOf = (page) => [page.check, ...(page.more || [])];
const dateOf = (u, n) => run('itsReadingDate')(u, 'its-05', n);
const lessons = run('ITS05_LESSONS');
// Each reading's heading block holds its own Coming up.
const headOf = (reading) => lessons.flatMap((lesson) => lesson.blocks).find((b) => b.h && b.h.startsWith(`Reading ${reading} ·`));
function fresh(u, responder = () => ({ data: null, error: null })) {
  ctx.localStorage.clear();
  ctx.supabaseResponder = responder;
  run('itsReadingsSaving.clear(); itsReadingsFailed.clear(); M7.reset(); M7.ui = {}');
  view(u);
}
// Lesson 7.10's two reworded questions keep their right answers (2026-12-30).
{
  const skipped = player[10].flatMap(questionsOf).find((check) => check.q.includes('Which check was skipped?'));
  assert.equal(skipped.answer, 1);
  assert.equal(skipped.options[1][0], 'End-user acceptance');
}
function answerAll(reading) {
  player[reading].forEach((page, i) => {
    open(reading, i);
    if (page.warm) run('M7.pickWarm')(page.warm.answer);
    questionsOf(page).forEach((check, q) => pick(check.answer, q));
  });
}

function testCoverage() {
  // The saved reading keys are its-05-reading-1..12; the first five stay. The
  // newer readings are filed after each lesson's older ones.
  assert.deepEqual(copy(run('itsReadingNumbersIn')(lessons.flatMap((lesson) => lesson.blocks))), [1, 2, 3, 6, 8, 4, 10, 11, 12, 5, 7, 9]);
  READINGS.forEach((reading) => {
    const { blocks } = run('M7.reading')(reading);
    assert.ok(blocks.length > 5 && !blocks.some((b) => b.h), `reading ${reading} segment`);
    const shown = player[reading].flatMap((page) => [...(page.h === undefined ? [] : [page.h]), ...page.at]);
    assert.equal(shown.join(), Array.from(blocks, (_, i) => i).join(), `reading ${reading}: every block once, in order`);
    player[reading].forEach((page) => {
      assert.ok(page.title || blocks[page.h].h5, 'a page title');
      [...Object.keys(page.swap || {}), ...Object.keys(page.after || {})].forEach((at) => assert.ok(page.at.includes(Number(at)), 'a part sits on a block of its page'));
      [...Object.values(page.swap || {}), ...Object.values(page.after || {})].forEach((name) => assert.equal(typeof run(`ITS05_PARTS.${name}`), 'function', `part ${name}`));
      assert.equal(Boolean(page.warm), reading > 5 && page === player[reading][0], `reading ${reading}: warm-up on page 1 of 7.6 to 7.12`);
      [...questionsOf(page), ...(page.warm ? [page.warm] : [])].forEach((check) => {
        assert.ok(check.options.length >= 3, `"${check.q}" has 3 or more options`);
        assert.ok(check.options[check.answer], 'the answer is an option');
        check.options.forEach(([, line]) => assert.ok(line, 'every option has a feedback line'));
      });
    });
  });
  // Pages and questions per page, as the plan lists them.
  assert.equal(READINGS.map((n) => player[n].length).join(), '5,4,4,5,4,2,3,3,3,3,3,2');
  assert.equal(READINGS.map((n) => player[n].map((page) => questionsOf(page).length).join('')).join(), '22221,2121,2222,22211,1212,23,322,233,323,332,323,33');
  const titles = (n) => copy(player[n].map((page) => page.title || run('M7.reading')(n).blocks[page.h].h5));
  assert.deepEqual(titles(1)[0], 'Server Roles');
  assert.deepEqual(titles(1)[1], 'The Role Table');
  assert.deepEqual(READINGS.slice(5).map(titles), [
    ['How a Lease Is Won', 'Roles in the Exam’s Words'],
    ['Whose Account Is It?', 'Sign-In Options', 'UAC and Run as Administrator'],
    ['Defender Antivirus', 'Windows Defender Firewall', 'BitLocker, BitLocker To Go and EFS'],
    ['Attributes and Inheritance', 'What an Account Carries', 'Joining, Moving and Redirecting'],
    ['Three Kinds of Change', 'The Request Form', 'Review, Approval and Proof'],
    ['Four Kinds of Backup', 'Putting It Back', 'Proof, Frequency and Rotation'],
    ['Six File Types', 'What Scripts Are For, and What Can Go Wrong'],
  ]);
  READINGS.forEach((n) => titles(n).forEach((title) => assert.ok(title && !/Reading \d/.test(title), `lesson 7.${n}: a page title`)));
}

function testEveryPageDraws() {
  const u = user('draw');
  fresh(u);
  READINGS.forEach((reading) => player[reading].forEach((page, i) => {
    open(reading, i);
    const html = view(u);
    assert.match(html, new RegExp(`Page ${i + 1} of ${player[reading].length}`));
    assert.match(html, new RegExp(`Learn It · Lesson 7\\.${reading}<`));
    assert.match(html, /Check Your Understanding/);
    assert.equal(html.includes('Warm-Up: From an Earlier Lesson'), Boolean(page.warm), `reading ${reading} page ${i + 1}: warm-up`);
    const text = html.replace(/<[^>]+>/g, ' ');
    assert.doesNotMatch(text, /undefined|\[object|\*\*|`|Reading \d/, `reading ${reading} page ${i + 1}`);
    // What You'll Learn: on page 1 of every lesson but 7.3 (7.1, 7.2, 7.4 and 7.5 use their filed lesson's list, 7.6 to 7.12 their own).
    const learn = html.includes('What You’ll Learn');
    assert.equal(learn, i === 0 && reading !== 3, `reading ${reading} page ${i + 1}: What You’ll Learn`);
    if (i === 0 && reading > 5) headOf(reading).learn.forEach((line) => assert.ok(words(html).includes(plain(line).trim()), line));
  }));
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
  assert.match(html, /7\.1 · Done[\s\S]*You Finished the Lesson/);
  assert.ok(html.includes(esc(headOf(1).comingUp)), '7.1’s Done card shows its Coming up');
  assert.match(html, /Next: 7\.2 · /);

  // 7.2 has no Coming up of its own: 7.3 carries its labs.
  answerAll(2);
  await flush();
  html = view(u);
  assert.match(html, /7\.2 · Done/);
  assert.doesNotMatch(html, /Coming up in your lab/);
  assert.match(html, /Next: 7\.3 · /);
  answerAll(3);
  await flush();
  html = view(u);
  assert.match(html, /7\.3 · Done/);
  assert.ok(html.includes(esc(headOf(3).comingUp)), '7.3’s Coming up');
  assert.match(html, /Next: 7\.4 · /);
  answerAll(4);
  answerAll(5);
  await flush();
  assert.match(view(u), /Next: 7\.6 · Servers, DNS and DHCP in the Exam’s Words/);
  // 7.6 waits for its warm-up too.
  open(6, 0);
  questionsOf(player[6][0]).forEach((check, q) => pick(check.answer, q));
  assert.match(view(u), /data-k="forward" disabled/, 'the warm-up is not answered yet');
  for (const reading of READINGS.slice(5)) {
    answerAll(reading);
    await flush();
    assert.ok(view(u).includes(esc(headOf(reading).comingUp)), `7.${reading}’s Coming up`);
  }
  assert.match(view(u), /Next: 7\.13 · Knowledge Check/);
  // Each reading has its own saved date.
  READINGS.forEach((n) => assert.match(dateOf(u, n), /^\d{4}-/, `its-05-reading-${n}`));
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

const words = (html) => html.replace(/<\/?(code|strong)[^>]*>/g, '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ');
// A block's text as the page shows it (code and bold marks dropped).
const plain = (text) => words(esc(text).replace(/`|\*\*/g, ''));
const part = (name, reading) => words(run(`ITS05_PARTS.${name}`)(run('M7.reading')(reading).blocks));

function testParts() {
  const u = user('parts');
  fresh(u);
  const r1 = run('M7.reading')(1).blocks;
  const r2 = run('M7.reading')(2).blocks;
  const r4 = run('M7.reading')(4).blocks;
  const r5 = run('M7.reading')(5).blocks;

  // Hub, 7.1 page 1: a click shows the whole list item; all five show every item.
  run('M7.ui = {}');
  assert.equal(r1[1].ul.length, 5);
  r1[1].ul.forEach((item) => assert.ok(!part('roles', 1).includes(plain(item).trim()), 'closed at first'));
  r1[1].ul.forEach((item, i) => {
    run(`M7.ui = { 'roles-current': '${i}', roles: ['${i}'] }`);
    assert.ok(part('roles', 1).includes(plain(item).trim()), `the hub shows ${item}`);
  });

  // Flip cards: every back shows once all are open.
  [['nameRoles', 1, 4], ['edgeRoles', 1, 6], ['leaseCards', 3, 4], ['events', 4, 5], ['gpos', 5, 3]].forEach(([name, reading, block]) => {
    run('M7.ui = {}');
    const ul = run('M7.reading')(reading).blocks[block].ul;
    ul.forEach((item) => assert.ok(!part(name, reading).includes(plain(item).trim()), `${name}: backs are closed at first`));
    run(`M7.ui = { ${name}: [${ul.map((_, i) => `'${i}'`).join(',')}] }`);
    ul.forEach((item) => assert.ok(part(name, reading).includes(plain(item).trim()), `${name}: shows ${item}`));
  });

  // Group kind, 7.2: one kind at a time, each block word for word.
  run('M7.ui = {}');
  const r2b = run('M7.reading')(2).blocks;
  assert.ok(!part('groupKind', 2).includes(plain(r2b[6].p).trim()));
  run("M7.ui = { groupKind: 'security' }");
  assert.ok(part('groupKind', 2).includes(plain(r2b[6].p).trim()));
  run("M7.ui = { groupKind: 'distribution' }");
  assert.ok(part('groupKind', 2).includes(plain(r2b[7].p).trim()));

  // May and never, 7.4: ten lines; the table shows only once all ten are right.
  run('M7.ui = {}');
  const table = r4[16].table;
  let shown = part('mayNever', 4);
  assert.match(shown, /0 of 10 right/);
  assert.ok(!shown.includes(plain(table.rows[0][0]).trim() + ' ' + plain(table.rows[0][1]).trim()), 'no table yet');
  const order = copy(run('ITS05_MAY_NEVER_ORDER'));
  const wrongAt = {};
  order.forEach(([, col], i) => { wrongAt[`mayNever${i}`] = col === 0 ? 'never' : 'may'; });
  run(`M7.ui = ${JSON.stringify(wrongAt)}`);
  shown = part('mayNever', 4);
  assert.match(shown, /0 of 10 right/);
  assert.match(shown, /Not quite\. Read the earlier pages of this lesson again\./);
  const rightAt = {};
  order.forEach(([, col], i) => { rightAt[`mayNever${i}`] = col === 0 ? 'may' : 'never'; });
  run(`M7.ui = ${JSON.stringify(rightAt)}`);
  shown = part('mayNever', 4);
  assert.match(shown, /10 of 10 right/);
  assert.match(shown, /Right\./);
  assert.ok(run('ITS05_PARTS.mayNever')(r4).includes('<table'), 'the table shows once all ten are right');
  // One wrong keeps the table hidden.
  run(`M7.ui = ${JSON.stringify({ ...rightAt, mayNever0: wrongAt.mayNever0 })}`);
  assert.ok(!run('ITS05_PARTS.mayNever')(r4).includes('<table'), 'nine of ten keeps the table hidden');

  // Where the computer sits, 7.5: starts on the second state; both states are reachable.
  run('M7.ui = {}');
  assert.match(part('where', 5), /CN=Computers/);
  run("M7.ui = { where: 'ou' }");
  assert.match(part('where', 5), /It is in scope for the policies linked to that OU\./);

  // Steps, 7.5: one at a time; all three show at the end.
  run('M7.ui = {}');
  assert.match(part('apply', 5), /1 of 3 steps/);
  assert.doesNotMatch(run('ITS05_PARTS.apply')(r5), /data-live="apply"/, 'nothing to announce before a click');
  // Step 2 is announced: it is its own live region, and the button keeps focus.
  run("M7.ui = { apply: '2' }");
  assert.match(run('ITS05_PARTS.apply')(r5), /<li data-live="apply" aria-live="polite"><strong>Step 2 · Apply again<\/strong>/);
  assert.match(run('ITS05_PARTS.apply')(r5), /<button[^>]*data-k="apply-next">Go to Step 3</);
  // Step 3 replaces the button, so it takes focus (the button's data-k).
  run("M7.ui = { apply: '3' }");
  assert.match(run('ITS05_PARTS.apply')(r5), /<li tabindex="-1" data-k="apply-next"><strong>Step 3 · Say what you found<\/strong>/);
  const steps = part('apply', 5);
  assert.match(steps, /3 of 3 steps/);
  [r5[10].ul[0], r5[10].ul[1], r5[11].p].forEach((line) => assert.ok(steps.includes(plain(line).trim()), `step: ${line}`));
  assert.doesNotMatch(run('ITS05_PARTS.apply')(r5), /<button[^>]*data-k="apply-next"/, 'no button once every step shows');
  // Role explorers, 7.6 page 2: each takes a table's place, one row at a time.
  [['rolesUse', 7], ['rolesBehind', 8], ['rolesEdge', 9]].forEach(([name, block]) => {
    run('M7.reading')(6).blocks[block].table.rows.forEach((row, i) => {
      run(`M7.ui = { '${name}-current': '${i}' }`);
      row.forEach((cell) => assert.ok(part(name, 6).includes(plain(cell).trim()), `${name}: shows ${cell}`));
    });
  });

  assert.equal(run('ITS05_PARTS.shown')(), '');
  assert.ok(r2.length > 0);
  run('M7.ui = {}');
}

/* ------------------------------------------- names and Prove It safety */

// Everything this module's player adds: its source, with the checks.
function addedText() {
  const source = fs.readFileSync(path.join(ROOT, 'portal/it-support-module-05-player.js'), 'utf8');
  const checks = JSON.stringify(copy(run('ITS05_CHECKS')));
  return `${source}\n${checks}`;
}

function testNamesDontCollide() {
  const added = addedText();
  // The example service and account the 7.4 sample row uses.
  ['Northstar Sample Service', 'svc-sample'].forEach((name) => assert.ok(added.includes(name), `${name} is used`));
  const sim = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-data.js'), 'utf8');
  const others = ['ui/helpdesk.js', 'ui/helpdesk-coaches.js', ...fs.readdirSync(path.join(ROOT, 'portal')).filter((f) => /^it-support-module-\d+(-player)?\.js$/.test(f) && !/^it-support-module-05(-player)?\.js$/.test(f)).map((f) => `portal/${f}`)]
    .map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  ['Northstar Sample Service', 'svc-sample'].forEach((name) => {
    assert.doesNotMatch(sim, new RegExp(name), `${name} is not in ui/helpdesk-data.js`);
    assert.doesNotMatch(others, new RegExp(name), `${name} is not used by another module or the simulator`);
  });
  // No new ticket or article numbers.
  assert.doesNotMatch(added, /\b(INC|RITM|KB)\d{7}\b|\bHD-\d{4}\b/);
}

// Prove It safety: no check or part in any lesson may match these phrases.
function testProveItSafety() {
  const checks = READINGS.flatMap((n) => player[n].flatMap((page) => [...questionsOf(page), ...(page.warm ? [page.warm] : [])]));
  const said = JSON.stringify(checks);
  assert.doesNotMatch(said, /HD-2128|permission change|changed the (share|NTFS)|share-layer/i);
  // The parts' own lines too (the reading text they show is as written).
  const source = fs.readFileSync(path.join(ROOT, 'portal/it-support-module-05-player.js'), 'utf8');
  const partsCode = source.slice(source.indexOf('const ITS05_PARTS'));
  assert.doesNotMatch(partsCode, /HD-2128|permission change|share-layer/i);
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin/ci-check.sh'), 'utf8'), /^node tests\/hdesk-m07-player\.test\.js$/m);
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
  console.log('hdesk-m07-player tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
