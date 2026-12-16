// Module 2's Learn It player (portal/it-support-module-10-player.js).
//
//   - Every block of each reading is on exactly one page (an h5 is its page's
//     title; the "Reading N" heading is the screen's own title).
//   - Pages open one check at a time; a wrong pick never opens the next.
//   - The last right check saves the reading's existing done date, once; a
//     failed save keeps the answers and says so.
//
// Synthetic data only. The portal runs in tests/portal-vm.js.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
ctx.render = () => {};
const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const player = run('ITS10_PLAYER');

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
const view = (u) => run(`MODULE_LABS['it-support/2']`).view(u, HD);
const open = (reading, page = 0) => run(`its10Player = { reading: ${reading}, page: ${page} }`);
const pick = (choice, question = 0) => run('its10PlayerPick')(question, choice);
const questionsOf = (page) => [page.check, ...(page.more || [])];
const dateOf = (u, n) => run('itsReadingDate')(u, 'its-10', n);
function fresh(u, responder = () => ({ data: null, error: null })) {
  ctx.localStorage.clear();
  ctx.supabaseResponder = responder;
  run('itsReadingsSaving.clear(); itsReadingsFailed.clear(); its10PlayerReset()');
  view(u);
}
function answerAll(reading) {
  player[reading].forEach((page, i) => { open(reading, i); questionsOf(page).forEach((check, q) => pick(check.answer, q)); });
}

function testCoverage() {
  [1, 2, 3].forEach((reading) => {
    const { blocks } = run('its10PlayerReading')(reading);
    assert.ok(blocks.length > 5 && !blocks.some((b) => b.h), `reading ${reading} segment`);
    const shown = player[reading].flatMap((page) => [...(page.h === undefined ? [] : [page.h]), ...page.at]);
    assert.equal([...shown].sort((a, b) => a - b).join(), Array.from(blocks, (_, i) => i).join(), `reading ${reading}: every block once`);
    player[reading].forEach((page) => {
      assert.ok(page.title || blocks[page.h].h5, 'a page title');
      [...Object.keys(page.swap || {}), ...Object.keys(page.after || {})].forEach((at) => assert.ok(page.at.includes(Number(at)), 'a part sits on a block of its page'));
      questionsOf(page).forEach((check) => assert.ok(check.options[check.answer], 'the answer is an option'));
    });
  });
  assert.equal([1, 2, 3].map((n) => player[n].length).join(), '4,7,5');
  assert.equal([1, 2, 3].map((n) => player[n].map((page) => questionsOf(page).length).join('')).join(), '2321,2232112,23212');
}

function testEveryPageDraws() {
  fresh(user('draw'));
  [1, 2, 3].forEach((reading) => player[reading].forEach((page, i) => {
    open(reading, i);
    const html = view(user('draw'));
    assert.match(html, new RegExp(`Page ${i + 1} of ${player[reading].length}`));
    assert.match(html, /Check Your Understanding/);
    assert.doesNotMatch(html, /undefined|\[object|\*\*/, `reading ${reading} page ${i + 1}`);
  }));
  // Parts built by reading the text: each found what it expected.
  open(2, 0);
  assert.match(view(user('draw')), /Caller 2/);
  open(2, 6);
  const rewrite = view(user('draw'));
  assert.match(rewrite, /its10-ticket is-good[\s\S]*Outlook can’t send – 1 user – Sales/);
  assert.match(rewrite, /0 of 8 found/);
}

async function testGatingAndSave() {
  const u = user('gate');
  fresh(u);
  open(1);
  let html = view(u);
  assert.match(html, /0 of 4 Complete/);
  assert.match(html, /data-its10-page="1" data-k="forward" disabled/);
  assert.match(html, /data-its10-page="1" data-k="page:1" disabled/);
  pick(1);
  html = view(u);
  assert.match(html, /Not quite\./);
  assert.doesNotMatch(html, /A request needs its approval/, 'a wrong pick never shows the right answer’s reason');
  assert.match(html, /data-k="forward" disabled/);
  pick(0);
  assert.match(view(u), /Question 1 of 2[\s\S]*Question 2 of 2/);
  assert.match(view(u), /data-k="forward" disabled/, 'one of two questions right is not enough');
  assert.match(view(u), /0 of 4 Complete/);
  pick(0, 1);
  assert.match(view(u), /Correct\.[\s\S]*data-its10-page="1" data-k="forward">Next Page/);
  assert.equal(dateOf(u, 1), '', 'one page is not the reading');

  answerAll(1);
  assert.match(view(u), /Saving…/);
  assert.equal(dateOf(u, 1), '', 'not done until the write is confirmed');
  await flush();
  const saved = dateOf(u, 1);
  assert.match(saved, /^\d{4}-/);
  assert.match(view(u), /You Finished the Reading[\s\S]*All 8 checks answered[\s\S]*Next: 2\.2 · /);
  // Answering again keeps the first date.
  run('its10PlayerPicks = {}');
  answerAll(1);
  await flush();
  assert.equal(dateOf(u, 1), saved);
  // A done reading has every page open, and no Done card until its last check is right again.
  run('its10PlayerPicks = {}');
  open(1, 3);
  html = view(u);
  assert.match(html, /4 of 4 Complete/);
  assert.doesNotMatch(html, /data-k="page:\d" disabled|You Finished/);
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
  run('its10Player = null');
  assert.match(view(u), /A reading didn’t save/, 'Home says so too');
  open(3, 4);
  assert.match(view(u), /That didn’t save, so this reading is not marked done yet[\s\S]*Try Again/);
  assert.match(view(u), /5 of 5 Complete/, 'the answers are kept');
  ctx.supabaseResponder = () => ({ data: null, error: null });
  run('delete its10PlayerSaves[3]');
  run('its10PlayerSave')(3);
  await flush();
  assert.match(dateOf(u, 3), /^\d{4}-/);
  assert.match(view(u), /Next: 2\.4 · Knowledge Check/);
}

// Picks belong to one student.
function testNewStudentStartsFresh() {
  fresh(user('one'));
  open(1);
  pick(0);
  const html = view(user('two'));
  assert.match(html, /aria-labelledby="its10-title"/);
  assert.equal(run('its10Player'), null);
  assert.equal(Object.keys(run('its10PlayerPicks')).length, 0);
}

(async () => {
  testCoverage();
  testEveryPageDraws();
  await testGatingAndSave();
  await testFailedSave();
  testNewStudentStartsFresh();
  console.log('hdesk-m02-player tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
