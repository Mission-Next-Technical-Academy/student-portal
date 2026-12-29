// Help Desk Module 1: Lessons 1.1 to 1.5 on the shared Learn It engine
// (portal/it-support-module-01-player.js). Updated 2026-12-27.
//
//   - Every block of each lesson is on exactly one page, in order, and every
//     page draws all of its words (also the words behind a click).
//   - Every page has one to three Check Your Understanding questions, 3 options
//     each. A wrong pick never shows the right answer; Next waits for every
//     question. Lessons 1.4 and 1.5 open with a warm-up that Next waits for too.
//   - The last right page saves the lesson's existing done date (itsReadingSet),
//     once the account confirms it; a failed save keeps the answers.
//   - The names and numbers in the player data are not the simulator's.
//
// Synthetic data only. The portal runs in tests/portal-vm.js.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
run("var M1 = HdeskLearn.get('its-01')");
ctx.render = () => {};

const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const player = run('ITS01_PLAYER');
const LESSONS = [1, 2, 3, 4, 5];
const STATE_ID = 'its01-lms-validation-v1';
const VERSION = '2026-11-15';
const startDone = { aupReadVersion: VERSION, aupAcknowledged: true, aupVersion: VERSION, aupAcknowledgedAt: '2026-12-01T10:00:00Z', orientationCheckCompleted: true, orientationCheckCompletedAt: '2026-12-01T10:05:00Z' };
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&apos;/g, '’').replace(/&quot;/g, '"').replace(/\s+/g, ' ');
const plainText = (value) => value.replace(/\*\*/g, '').replace(/`/g, '').replace(/'/g, '’').replace(/\s+/g, ' ');

const user = (name) => ({
  userId: `user-${name}`, email: `${name}@test.invalid`, trackCode: 'HDESK',
  enrollments: [{ programSlug: 'it-support', status: 'active', accessMode: 'full' }],
  remoteModuleProgress: {}, remoteVerifiedModuleProgress: {}, remoteModuleDetail: {},
  latestLabAttemptByKey: {}, openLabRedoFeedbackByLabKey: {}, openLabRedosByModuleKey: {},
  remoteCaseState: { 'its-01': { [STATE_ID]: startDone } },
});
async function flush() {
  LabRuntime.flushAllCaseStateWrites();
  for (let i = 0; i < 8; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}
const view = (u) => run(`MODULE_LABS['it-support/1']`).view(u, HD);
const open = (reading, page = 0) => run(`M1.player = { reading: ${reading}, page: ${page} }`);
const pick = (choice, question = 0) => run('M1.pick')(question, choice);
const warmUp = (choice) => run('M1.pickWarm')(choice);
const questionsOf = (page) => [page.check, ...(page.more || [])];
const dateOf = (u, n) => run('itsReadingDate')(u, 'its-01', n);
function fresh(u, responder = () => ({ data: null, error: null })) {
  ctx.localStorage.clear();
  ctx.supabaseResponder = responder;
  run('itsReadingsSaving.clear(); itsReadingsFailed.clear(); M1.reset(); M1.ui = {}; M1.screen = null; M1.player = null; M1.loadedFor = null');
  view(u);
}
function answerAll(reading) {
  player[reading].forEach((page, i) => {
    open(reading, i);
    if (page.warm) warmUp(page.warm.answer);
    questionsOf(page).forEach((check, q) => pick(check.answer, q));
  });
}

function testShape() {
  assert.equal(LESSONS.map((n) => player[n].length).join(), '2,3,5,3,2');
  assert.equal(LESSONS.map((n) => player[n].map((page) => questionsOf(page).length).join('')).join(), '21,111,11111,333,33');
  // One warm-up each, on the first page of Lessons 1.4 and 1.5 only.
  assert.equal(LESSONS.flatMap((n) => player[n].map((page, i) => (page.warm ? `${n}.${i}` : ''))).filter(Boolean).join(), '4.0,5.0');
  const parts = Object.keys(run('ITS01_PARTS'));
  LESSONS.forEach((n) => player[n].forEach((page) => {
    [...Object.values(page.swap || {}), ...Object.values(page.after || {}), ...(page.parts || [])].forEach((name) => assert.ok(parts.includes(name), `part ${name} exists`));
    [...Object.keys(page.swap || {}), ...Object.keys(page.after || {})].forEach((at) => assert.ok(page.at.includes(Number(at)), 'a part sits on a block of its page'));
  }));
  const all = LESSONS.flatMap((n) => player[n].flatMap((page) => questionsOf(page).concat(page.warm || [])));
  assert.equal(all.length, 28);
  all.forEach((check) => {
    assert.ok(check.options.length >= 3, `3 or more options: ${check.q}`);
    assert.ok(check.options[check.answer], 'the answer is an option');
    check.options.forEach(([, line]) => assert.ok(line, 'every option has a feedback line'));
    // A wrong option's feedback never repeats the right option.
    const right = check.options[check.answer][0].replace(/[“”]/g, '');
    check.options.forEach(([, line], i) => { if (i !== check.answer) assert.ok(!line.includes(right), `feedback for a wrong pick names the answer: ${line}`); });
  });
}

// Words behind a click: open every card, step and state.
function openEverything() {
  run("M1.ui = { kb: ['0','1','2','3'], states: ['0','1','2','3','4'] }");
}
function testEveryPageDrawsAllWords() {
  const u = user('draw');
  fresh(u);
  LESSONS.forEach((n) => {
    const { blocks } = run('M1.reading')(n);
    player[n].forEach((page, i) => {
      open(n, i);
      const html = view(u);
      assert.match(html, new RegExp(`Page ${i + 1} of ${player[n].length}`));
      assert.match(html, /Check Your Understanding/);
      assert.doesNotMatch(html, /undefined|\[object|\*\*/, `lesson 1.${n} page ${i + 1}`);
      // Words behind a click show after the click: pipeline detail (lesson 1.2, page 1).
      let shown = text(html);
      if (n === 2 && i === 0) {
        for (let s = 0; s < 7; s += 1) { run(`M1.ui['method-current'] = '${s}'`); shown += text(view(u)); }
      }
      if (n === 3 && i === 2) { run("M1.ui = { kb: ['0','1','2','3'] }"); shown += text(view(u)); }
      if (n === 3 && i === 4) {
        for (let s = 0; s < 5; s += 1) { run(`M1.ui = { 'states-current': '${s}', states: ['${s}'] }`); shown += text(view(u)); }
      }
      // The license table is a button per term (lesson 1.4, page 2).
      if (n === 4 && i === 1) {
        for (let s = 0; s < 7; s += 1) { run(`M1.ui = { 'license-current': '${s}', license: ['${s}'] }`); shown += text(view(u)); }
      }
      if (n === 2 && i === 2) { run("M1.ui = { note: 'example' }"); shown += text(view(u)); }
      page.at.forEach((at) => {
        const b = blocks[at];
        const cells = b.table ? [b.table.caption, ...b.table.rows.flat()] : [];
        const words = [b.p, b.h5, b.ul, b.ol, b.note && b.note.text, b.note && b.note.title, ...cells].flat().filter(Boolean);
        const squash = (s) => s.replace(/\s+/g, '');
        words.forEach((w) => assert.ok(squash(shown).includes(squash(plainText(w))), `lesson 1.${n} page ${i + 1} shows "${w.slice(0, 50)}"`));
      });
      run('M1.ui = {}');
    });
  });
  openEverything();
}

function testParts() {
  const u = user('parts');
  fresh(u);
  open(1, 0);
  let html = view(u);
  assert.match(html, /its01-stack/);
  assert.match(html, /its01-tag[\s\S]*NS-LT-0215/);
  open(1, 1);
  html = view(u);
  assert.match(html, /The ticket is with Tier 1\./);
  run("M1.ui = { tiers: '2' }");
  assert.match(view(u), /The ticket is with Tier 3\./);
  run('M1.ui = {}');
  assert.match(view(u), /Try it: does Tier 1 take it, or does it go up\?/);
  assert.match(view(u), /its01-callout/);
  open(2, 0);
  assert.match(view(u), /Click a step to see it in the example[\s\S]*Loop back[\s\S]*0 of 7 steps explored/);
  open(2, 2);
  html = view(u);
  assert.match(html, /The three parts[\s\S]*Example note/);
  assert.match(text(html), /Reported: what the user said, in their words\./);
  open(3, 2);
  assert.match(text(view(u)), /What do you type into the KB search box\?[\s\S]*Where does the work happen in some articles\?/);
  open(3, 4);
  assert.match(view(u), /0 of 5 states explored/);
  assert.match(view(u), /its01-router/);
  open(4, 0);
  assert.match(view(u), /Warm-Up: From an Earlier Lesson[\s\S]*Try it: which document covers it\?/);
  open(4, 1);
  assert.match(text(view(u)), /Click a term to see its meaning and, for most terms, a ticket it explains\.[\s\S]*0 of 7 terms explored/);
  run("M1.ui = { 'license-current': '1', license: ['1'] }");
  assert.match(text(view(u)), /A ticket it explains: “The setup screen says: free for home use only\.”/);
  open(4, 2);
  run('M1.ui = {}');
  assert.doesNotMatch(view(u), /class="is-lit"/);
  run("M1.ui = { 'regulated-current': '0', regulated: ['0'] }");
  assert.match(view(u), /<tr class="is-lit"><td>Personal government-issued information<\/td>/, '"A passport number" lights its row');
  open(5, 0);
  assert.match(view(u), /Pick the Limit/);
  open(5, 1);
  assert.match(view(u), /Try it: may it go into a public AI tool\?/);
  run('M1.ui = {}');
}

async function testGatingAndSave() {
  const u = user('gate');
  fresh(u);
  open(1);
  let html = view(u);
  assert.match(html, /0 of 2 Complete/);
  assert.match(html, /data-k="forward" disabled/);
  pick(0);
  html = view(u);
  assert.match(html, /Not quite\./);
  assert.doesNotMatch(html, /It is a device that people use\./, 'a wrong pick never shows the right answer’s reason');
  assert.match(html, /data-k="forward" disabled/);
  pick(1);
  assert.match(view(u), /data-k="forward" disabled/, 'one of two questions right is not enough');
  pick(2, 1);
  assert.match(view(u), /Correct\.[\s\S]*data-k="forward">Next Page/);
  assert.equal(dateOf(u, 1), '', 'one page is not the lesson');

  answerAll(1);
  assert.match(view(u), /Saving…/);
  assert.equal(dateOf(u, 1), '', 'not done until the write is confirmed');
  await flush();
  assert.match(dateOf(u, 1), /^\d{4}-/);
  assert.match(text(view(u)), /Next: 1\.2/);
  answerAll(3);
  await flush();
  assert.match(text(view(u)), /Next: 1\.4 · Policies, Licenses and Regulated Data/);
  assert.doesNotMatch(text(view(u)), /Coming up in your lab/, 'the lab preview moved to the last lesson');

  // The warm-up: the three page questions alone do not open the next page.
  open(4, 0);
  player[4][0].check && questionsOf(player[4][0]).forEach((check, q) => pick(check.answer, q));
  html = view(u);
  assert.match(html, /data-k="forward" disabled/);
  assert.match(html, /Answer every question on this page to go on\./);
  warmUp(1);
  assert.match(view(u), /data-k="forward" disabled/, 'a wrong warm-up keeps Next shut');
  assert.doesNotMatch(view(u), /Verification comes before a device is handed over/, 'and never shows the right answer’s reason');
  warmUp(0);
  assert.match(view(u), /data-k="forward">Next Page/);
  // The warm-up picks come back with the saved place, like the page's own.
  run('M1.keep')(4);
  run('M1.picks = {}');
  run('M1.recall')(4);
  assert.deepEqual([...run("M1.picks['4.0.w']")], [1, 0]);

  answerAll(4);
  answerAll(5);
  await flush();
  assert.match(text(view(u)), /Next: 1\.6 · Knowledge Check/);
  assert.match(text(view(u)), /Coming up in your lab:[^.]*\(Lab 1\.8, the guided lab\)/);
}

async function testFailedSave() {
  const u = user('fail');
  fresh(u, (call) => (call.table === 'module_progress' && ['insert', 'update', 'upsert'].includes(call.op) ? { data: null, error: { message: 'offline' } } : { data: null, error: null }));
  open(2);
  answerAll(2);
  await flush();
  const html = text(view(u));
  assert.match(html, /That didn.t save, so this lesson is not marked done yet\. Try again\./);
  assert.equal(dateOf(u, 2), '', 'a failed save is not done');
  assert.ok(Object.keys(run('M1.picks')).length > 0, 'the answers stay');
}

function testNamesAndNumbers() {
  const sim = fs.readFileSync(path.join(__dirname, '../ui/helpdesk-data.js'), 'utf8');
  const source = fs.readFileSync(path.join(__dirname, '../portal/it-support-module-01-player.js'), 'utf8');
  (source.match(/\b(INC|RITM)\d{7}\b/g) || []).forEach((n) => assert.ok(!sim.includes(n), `${n} is not in the simulator data`));
  // The asset tag card reads its ID from the filed lesson. The only tag the
  // player data holds is that lesson's own example, in Lesson 1.5's warm-up.
  const example = /\(for example (NS-[A-Z]{2}-\d{4})\)/.exec(run('ITS01_LESSONS[1].blocks').map((b) => b.p || '').join(' '))[1];
  assert.deepEqual([...source.matchAll(/NS-[A-Z]{2}-\d{4}/g)].map((m) => m[0]), [example]);
  assert.doesNotMatch(String(run('ITS01_PARTS.assetTag')), /NS-[A-Z]{2}-\d{4}/, 'no asset tag in the card');
}

(async () => {
  testShape();
  testEveryPageDrawsAllWords();
  testParts();
  await testGatingAndSave();
  await testFailedSave();
  testNamesAndNumbers();
  console.log('hdesk-m01-lessons: ok');
})().catch((error) => { console.error(error); process.exit(1); });
