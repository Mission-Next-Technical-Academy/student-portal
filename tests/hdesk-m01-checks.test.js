// Help Desk Module 1: Knowledge Check 1.6 and the A+ Check 1.7, on the shared
// Learn It engine (portal/it-support-module-01.js). Updated 2026-12-27.
//
// 1.6 asks the old Learn It (8) and A+ (4) questions together, in that order.
// It is complete at 70% (9 of 12). A pass saves both old checks' fields, so a
// student who passed both old checks before this change still has 1.6 done.
// 1.7 is new: 12 questions of four choices, 70% to pass, its own saved flag, so
// nobody has it done until they take it. Nothing here records a score, a lab
// attempt or a lab key. The orientation check is tested in
// tests/hdesk-m01-orientation.test.js.
//
// The portal runs in tests/portal-vm.js. Synthetic data only.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
run("var M1 = HdeskLearn.get('its-01')");
// The engine shuffles each attempt; this order keeps the questions and choices as filed.
run('HdeskLearn.random = () => 0.999999');
ctx.render = () => {};

const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const page = () => run("MODULE_LABS['it-support/1']");
const STATE_ID = 'its01-lms-validation-v1';
const VERSION = '2026-11-15';
const plain = (value) => JSON.parse(JSON.stringify(value));
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, '’').replace(/\s+/g, ' ');
const esc = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Start Here is finished, so Module 1's steps are open.
const startDone = { aupReadVersion: VERSION, aupAcknowledged: true, aupVersion: VERSION, orientationCheckCompleted: true, orientationCheckCompletedAt: '2026-12-01T10:05:00Z' };
function student(name, extra = {}) {
  return {
    userId: `user-m01check-${name}`, email: `${name}@test.invalid`, trackCode: 'HDESK',
    enrollments: [{ programSlug: 'it-support', status: 'active', accessMode: 'full' }],
    remoteModuleProgress: {}, remoteVerifiedModuleProgress: {}, remoteModuleDetail: {},
    latestLabAttemptByKey: {}, openLabRedoFeedbackByLabKey: {}, openLabRedosByModuleKey: {},
    remoteCaseState: { 'its-01': { [STATE_ID]: { ...startDone, ...extra } } },
  };
}
function fresh(user) {
  ctx.supabaseCalls.length = 0;
  ctx.supabaseResponder = () => ({ data: null, error: null });
  ctx.localStorage.clear();
  run('M1.reset(); M1.ui = {}; M1.screen = null; M1.player = null; M1.loadedFor = null');
  page().view(user, HD);
}
async function flush() {
  LabRuntime.flushAllCaseStateWrites();
  for (let i = 0; i < 8; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}
const calls = (table) => ctx.supabaseCalls.filter((c) => c.table === table);
function savedState() {
  const writes = calls('module_progress').filter((c) => c.payload && c.payload.case_state && c.payload.case_state[STATE_ID]);
  return writes.length ? plain(writes[writes.length - 1].payload.case_state[STATE_ID]) : null;
}
const onScreen = (user) => {
  run("M1.screen = 'check'");
  const html = page().view(user, HD);
  run('M1.screen = null');
  return html;
};
const homeRow = (html) => {
  const match = /<a class="hdl-row is-(\w+)" href="[^"]*" data-hdl-go="its01-checks">/.exec(html);
  assert.ok(match, 'the 1.6 row on Module Home');
  return match[1];
};
const questions = plain(run('ITS01_KNOWLEDGE_CHECK.questions'));
const right = questions.map((q) => q.answer);
const wrong = (i) => (right[i] + 1) % questions[i].choices.length;
// Answers every question (one choice each) and submits.
function sitCheck(choices) {
  const act = (action) => run('M1.checkAction')(action, 'check');
  act('start');
  choices.forEach((choice, i) => { run('M1.checkChoose')(choice, 'check'); act(i < choices.length - 1 ? 'next' : 'submit'); });
}
// n right answers (the first n questions), the rest wrong.
const picksWith = (n) => right.map((answer, i) => (i < n ? answer : wrong(i)));

function testData() {
  assert.equal(questions.length, 12, 'the 8 Learn It questions, then the 4 A+ questions');
  assert.equal(plain(run('ITS01_KNOWLEDGE_CHECK.title')), 'Knowledge Check');
  assert.equal(plain(run('ITS01_CHECK_PASS_TENTHS')), 7, 'the pass mark stays 70%');
  questions.forEach((q, i) => {
    assert.equal(q.ifWrong.length, q.choices.length, `question ${i + 1}: one line per choice`);
    q.ifWrong.forEach((line, c) => {
      if (c === q.answer) assert.equal(line, null);
      else assert.ok(typeof line === 'string' && line.length > 10, `question ${i + 1}${'ABCD'[c]}: an "If wrong" line`);
    });
    assert.ok(q.why, `question ${i + 1}: a Why`);
    assert.doesNotMatch(q.why, /Lesson 1\.4/, 'the lessons are 1.1 to 1.3 now');
  });
  assert.equal(questions[2].q, 'The caller is a senior executive who says they are in a hurry and asks for a password reset. What do you do?');
  assert.equal(questions[3].q, 'You recognize the caller’s voice and have helped them twice this week. They ask you to unlock their account. What do you do?');
  questions.forEach((q, i) => assert.doesNotMatch(q.q, /KB-0024|0x80070005|Tier 2 only/, `question ${i + 1}: new stem`));
  assert.deepEqual(plain(run('ITS01_CHECKS.learn.questions.length')), 8);
  assert.deepEqual(plain(run('ITS01_CHECKS.aplus.questions.length')), 4);
  assert.doesNotMatch(plain(run('ITS01_CHECKS.aplus.intro')), /CompTIA/);
}

async function testKnowledgeCheckFlow() {
  const user = student('flow');
  fresh(user);
  // Intro: the title and Start.
  let html = onScreen(user);
  assert.match(html, />1\.6 · Knowledge Check<\/h1>/);
  assert.match(html, /data-hdl-quiz="start"/);
  assert.equal(homeRow(page().view(user, HD)), 'todo', 'not done yet');
}

async function testBelowSeventySavesNothing() {
  const user = student('below');
  fresh(user);
  sitCheck(picksWith(8));
  const html = onScreen(user);
  assert.match(html, /8 of 12 correct/);
  assert.doesNotMatch(html, /CONGRATULATIONS/);
  assert.match(html, /Retake the Check/);
  assert.notEqual(LabRuntime.load(STATE_ID, user, {}).learnCheckCompleted, true, 'a fail saves nothing');
  assert.notEqual(LabRuntime.load(STATE_ID, user, {}).aplusCheckCompleted, true);
  assert.notEqual(homeRow(page().view(user, HD)), 'done');
  // A wrong pick never shows the right answer.
  const cards = html.split('<li class="hdl-result ').slice(1).map((card) => card.slice(0, card.indexOf('</li>')));
  assert.equal(cards.length, 12, 'all twelve results at once');
  const first = cards.findIndex((card) => /Incorrect/.test(card));
  assert.ok(first >= 0);
  assert.ok(cards[first].includes(esc(questions[first].ifWrong[wrong(first)])), 'the reason for the wrong choice');
  assert.ok(!cards[first].includes(esc(questions[first].why)), 'the Why of the right answer is not shown');
}

async function testSeventyPercentSavesBothChecks() {
  const user = student('pass');
  fresh(user);
  sitCheck(picksWith(9));
  let html = onScreen(user);
  assert.match(html, /CONGRATULATIONS!/);
  assert.match(html, /Saving…/);
  assert.notEqual(homeRow(page().view(user, HD)), 'done', 'not Done while it saves');
  await flush();
  html = onScreen(user);
  assert.match(html, /Saved\. 1\.6 counts as done on Module 1 Home/);
  const saved = savedState();
  ['learn', 'aplus'].forEach((key) => {
    assert.equal(saved[`${key}CheckCompleted`], true, key);
    assert.ok(!Number.isNaN(Date.parse(saved[`${key}CheckCompletedAt`])), `${key}: with the time`);
  });
  assert.equal(saved.score, 0, 'the runtime default; the page never sets a score');
  assert.equal(calls('lab_attempts').length, 0, 'no lab attempt');
  assert.equal(homeRow(page().view(user, HD)), 'done');
  // A lower retake never undoes the saved pass.
  run("M1.checkAction('retake', 'check')");
  sitCheck(picksWith(0));
  await flush();
  assert.match(onScreen(user), /Your earlier pass still counts on Module 1 Home/);
  assert.equal(homeRow(page().view(user, HD)), 'done');
  // Another browser after sign-in: still done.
  const again = student('pass', { learnCheckCompleted: true, aplusCheckCompleted: true });
  fresh(again);
  assert.equal(homeRow(page().view(again, HD)), 'done');
}

// A student who passed both old checks before this change still has 1.6 done;
// one old check alone does not finish it.
function testOlderPassesStillCount() {
  const both = student('older-both', { learnCheckCompleted: true, learnCheckCompletedAt: '2026-11-20T10:00:00Z', aplusCheckCompleted: true, aplusCheckCompletedAt: '2026-11-20T10:05:00Z' });
  fresh(both);
  assert.equal(homeRow(page().view(both, HD)), 'done');
  const one = student('older-one', { learnCheckCompleted: true, learnCheckCompletedAt: '2026-11-20T10:00:00Z' });
  fresh(one);
  assert.notEqual(homeRow(page().view(one, HD)), 'done');
}

// A save the account refuses: the results stay, nothing says Done, Try Again saves it.
async function testFailedSave() {
  const user = student('fail');
  fresh(user);
  const realPersist = ctx.persistModuleCaseState;
  const log = ctx.console.error;
  ctx.persistModuleCaseState = async () => false;
  ctx.console.error = () => {};
  try {
    sitCheck(right);
    await flush();
    const html = onScreen(user);
    assert.notEqual(LabRuntime.load(STATE_ID, user, {}).learnCheckCompleted, true, 'a refused save takes the tick off');
    assert.match(html, /Your result didn’t save, so 1\.6 is not marked done yet/);
    assert.match(html, /data-hdl-quiz="retry"/);
    assert.notEqual(homeRow(page().view(user, HD)), 'done');
  } finally {
    ctx.persistModuleCaseState = realPersist;
    ctx.console.error = log;
  }
  run('M1.checkAction')('retry', 'check');
  await flush();
  assert.equal(LabRuntime.load(STATE_ID, user, {}).learnCheckCompleted, true);
  assert.equal(LabRuntime.load(STATE_ID, user, {}).aplusCheckCompleted, true);
  assert.match(onScreen(user), /Saved\. 1\.6 counts as done/);
}

/* ------------------------------------------------------- 1.7, the A+ Check */

const aplus = plain(run('ITS01_APLUS_CHECK.questions'));
const aplusPicks = (n) => aplus.map((q, i) => (i < n ? q.answer : (q.answer + 1) % 4));
const aplusScreen = (user) => {
  run("M1.screen = 'aplus'");
  const html = page().view(user, HD);
  run('M1.screen = null');
  return html;
};
const aplusRow = (html) => /<a class="hdl-row is-(\w+)" href="[^"]*" data-hdl-go="its01-aplus-check">/.exec(html)[1];
function sitAplus(choices) {
  const act = (action) => run('M1.checkAction')(action, 'aplus');
  act('start');
  choices.forEach((choice, i) => { run('M1.checkChoose')(choice, 'aplus'); act(i < choices.length - 1 ? 'next' : 'submit'); });
}

function testAplusData() {
  assert.equal(aplus.length, 12);
  assert.equal(plain(run('ITS01_APLUS_CHECK.title')), 'A+ Check');
  aplus.forEach((q, i) => {
    assert.equal(q.choices.length, 4, `question ${i + 1}: four choices`);
    assert.ok(q.why && q.choices[q.answer], `question ${i + 1}: a right answer and its reason`);
    q.ifWrong.forEach((line, c) => (c === q.answer ? assert.equal(line, null) : assert.ok(line.length > 10, `question ${i + 1}${'ABCD'[c]}`)));
  });
  // No question repeats one from the Knowledge Check.
  aplus.forEach((q) => assert.ok(!questions.some((other) => other.q === q.q), q.q));
}

async function testAplusPassAndFail() {
  // Passing the Knowledge Check before this step existed does not finish it.
  const older = student('aplus-older', { learnCheckCompleted: true, aplusCheckCompleted: true });
  fresh(older);
  assert.equal(homeRow(page().view(older, HD)), 'done');
  assert.notEqual(aplusRow(page().view(older, HD)), 'done');

  const user = student('aplus');
  fresh(user);
  assert.match(aplusScreen(user), />1\.7 · A\+ Check<\/h1>/);
  sitAplus(aplusPicks(8));
  let html = aplusScreen(user);
  assert.match(html, /8 of 12 correct/);
  assert.match(html, /You need 70%\./);
  assert.match(html, /Review Lessons/);
  assert.notEqual(LabRuntime.load(STATE_ID, user, {}).aplusCore2CheckCompleted, true, 'a fail saves nothing');

  run("M1.checkAction('retake', 'aplus')");
  sitAplus(aplusPicks(9));
  await flush();
  html = aplusScreen(user);
  assert.match(html, /Saved\. 1\.7 counts as done on Module 1 Home/);
  const saved = savedState();
  assert.equal(saved.aplusCore2CheckCompleted, true);
  assert.ok(!Number.isNaN(Date.parse(saved.aplusCore2CheckCompletedAt)));
  assert.notEqual(saved.learnCheckCompleted, true, '1.7 never finishes 1.6');
  assert.notEqual(saved.aplusCheckCompleted, true);
  assert.equal(calls('lab_attempts').length, 0, 'no lab attempt');
  assert.equal(aplusRow(page().view(user, HD)), 'done');
}

// A new attempt shows the questions in a new order.
function testAplusShuffles() {
  const user = student('aplus-shuffle');
  fresh(user);
  run('HdeskLearn.random = () => 0');
  try {
    run('M1.checkAction')('start', 'aplus');
    assert.ok(!text(aplusScreen(user)).includes(aplus[0].q), 'the first question moved');
  } finally {
    run('HdeskLearn.random = () => 0.999999');
  }
}

(async () => {
  const tests = [testData, testKnowledgeCheckFlow, testBelowSeventySavesNothing, testSeventyPercentSavesBothChecks, testOlderPassesStillCount, testFailedSave, testAplusData, testAplusPassAndFail, testAplusShuffles];
  let failed = 0;
  for (const test of tests) {
    try {
      await test();
      console.log(`ok   ${test.name}`);
    } catch (err) {
      failed += 1;
      console.log(`FAIL ${test.name}\n     ${String(err && err.stack).split('\n').slice(0, 14).join('\n     ')}`);
    }
  }
  if (failed) {
    console.log(`${failed} of ${tests.length} failed`);
    process.exit(1);
  }
  console.log(`hdesk-m01-checks: all ${tests.length} passed`);
})();
