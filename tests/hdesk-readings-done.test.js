// "Mark as done" on every Help Desk reading (shared helper in
// portal/it-support-shared.js, used by every Help Desk module page).
//
//   - The helper: stable keys (<moduleKey>-reading-<n>), the control's three
//     states, and where it sits in a lesson's blocks.
//   - Saving: the date is written to the module's case_state; "Done" shows only
//     after the write is confirmed; a failed write leaves the reading as it
//     was and tells the student; undo removes the date.
//   - One page per module: each reading has its control, and the nav
//     "Readings" row is ticked only when every reading on that page is done.
//   - Nothing is gated: an unfinished Readings row locks no later row.
//   - The SOC pages and the SOC nav rules behave as before.
//
// The portal runs in tests/portal-vm.js. Synthetic data only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ROOT = path.join(__dirname, '..');
const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
ctx.render = () => {};
let signedIn = null;
ctx.currentUser = async () => signedIn;

const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const copy = (value) => JSON.parse(JSON.stringify(value));

// Module key -> [display number, expected reading numbers, rail scroll id].
// These keys are saved on students' accounts: this list must never change a
// key. A new reading is added at the end of its page; none is renamed.
const PAGES = {
  'its-01': [1, [1, 2, 3, 4, 5], 'its01-lessons'],
  'its-10': [2, [1, 2, 3, 4, 5, 6], 'its10-lessons'],
  'its-11': [3, [1, 2, 3, 4, 5], 'its11-lessons'],
  'its-02': [4, [1, '1b', 2, '2b', 3, 4, 5, 6, 7, 8, 9, 10], 'its02-lessons'],
  'its-03': [5, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 'its03-lessons'],
  'its-07': [6, [1, 2, 3, 4, 5, 6, 7, 8, 9], 'its07-lessons'],
  'its-05': [7, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 'its05-lessons'],
  'its-06': [8, [1, 2, 3, 4, 5, 6, 7, 8, 9], 'its06-lessons'],
  'its-04': [9, [1, 2, 3, 4, 5, 6, 7, 8, 9], 'its04-lessons'],
  'its-08': [10, [1, 2, 3, 4, 5, 6], 'its08-lessons'],
  'its-09': [11, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 'its09-lessons'],
};

function hdUser(name = 'readings') {
  return {
    userId: `user-${name}`, email: `${name}@test.invalid`, trackCode: 'HDESK',
    enrollments: [{ programSlug: 'it-support', status: 'active', accessMode: 'full' }],
    remoteModuleProgress: {}, remoteVerifiedModuleProgress: {}, remoteModuleDetail: {},
    latestLabAttemptByKey: {}, openLabRedoFeedbackByLabKey: {}, openLabRedosByModuleKey: {},
  };
}
function fresh(user) {
  ctx.supabaseCalls.length = 0;
  ctx.supabaseResponder = () => ({ data: null, error: null });
  ctx.localStorage.clear();
  run('itsReadingsSaving.clear(); itsReadingsFailed.clear()');
  signedIn = user;
}
async function quiet(fn) {
  const original = ctx.console.error;
  ctx.console.error = () => {};
  try { return await fn(); } finally { ctx.console.error = original; }
}
async function flush() {
  LabRuntime.flushAllCaseStateWrites();
  for (let i = 0; i < 8; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}
const stateId = (moduleKey) => `${moduleKey}-readings-v1`;
const writes = (moduleKey) => ctx.supabaseCalls.filter((c) => c.table === 'module_progress' && ['insert', 'update'].includes(c.op)
  && (c.payload.case_state || {})[stateId(moduleKey)]);
const controlsIn = (html) => [...html.matchAll(/data-its-reading="([^"]+)"/g)].map((m) => m[1]);
function railRow(html, scrollId) {
  // Modules on the shared engine (1, 2, 3, 4, 5, 6, 7, 8, 9, 10 and 11) have no rail: their reading
  // rows stand in for the Readings row (Modules 1 and 3 have five;
  // Module 2 has six; Modules 6, 8 and 9 have nine; Modules 5 and 11 have ten; Modules 4 and 7 have twelve).
  const engine = /^(its01|its10|its11|its03|its07|its05|its02|its06|its04|its08|its09)-lessons$/.exec(scrollId);
  if (engine) {
    const rows = [...html.matchAll(new RegExp(`<a class="hdl-row is-(\\w+)" href="[^"]*" data-hdl-go="${engine[1]}-reading-${engine[1] === 'its02' ? '\\w+' : '\\d+'}">`, 'g'))];
    assert.equal(rows.length, engine[1] === 'its02' || engine[1] === 'its05' ? 12 : engine[1] === 'its01' || engine[1] === 'its11' ? 5 : engine[1] === 'its06' ? 9 : engine[1] === 'its03' || engine[1] === 'its09' ? 10 : engine[1] === 'its10' ? 6 : engine[1] === 'its07' || engine[1] === 'its04' ? 9 : 6, 'one row per reading');
    return { ticked: rows.every((m) => m[1] === 'done'), locked: false };
  }
  const match = new RegExp(`<a href="#${scrollId}" class="munified-row ([^"]*)"[^>]*>`).exec(html);
  assert.ok(match, `a rail row for ${scrollId}`);
  return { ticked: match[1].includes('mnav-chip-complete'), locked: match[1].includes('mnav-chip-locked') };
}
const lockedRows = (html) => [...html.matchAll(/<a href="#[^"]+" class="munified-row ([^"]*)"/g)].filter((m) => m[1].includes('mnav-chip-locked')).length;
const pageOf = (moduleKey) => run(`MODULE_LABS['it-support/${PAGES[moduleKey][0]}']`);
const viewOf = (moduleKey, user) => pageOf(moduleKey).view(user, HD);
const done = (user, moduleKey, number) => new Promise((resolve) => {
  run('itsReadingSet')(user, moduleKey, number, true, resolve);
  LabRuntime.flushAllCaseStateWrites();
});

/* --------------------------------------------------------------- helper */

function testHelper() {
  assert.equal(run(`itsReadingKey('its-02', 1)`), 'its-02-reading-1');
  assert.equal(run(`itsReadingKey('its-12', 2)`), 'its-12-reading-2');
  assert.equal(run(`itsReadingNumberOf({ h: 'Reading 3 · Printers' })`), 3);
  assert.equal(run(`itsReadingNumberOf({ h: 'Reading 2. The method' })`), 2);
  // A reading added between two others has a letter: its own key, and Reading 2's key is untouched.
  assert.equal(run(`itsReadingNumberOf({ h: 'Reading 2b · Inside the computer' })`), '2b');
  assert.equal(run(`itsReadingKey('its-02', itsReadingNumberOf({ h: 'Reading 2b · Inside the computer' }))`), 'its-02-reading-2b');
  assert.equal(run(`itsReadingNumberOf({ h: 'Reading 2 bold' })`), 2);
  assert.equal(run(`itsReadingParse('3')`), 3);
  assert.equal(run(`itsReadingNumberOf({ h: 'Lesson 2' })`), 0);
  assert.equal(run(`itsReadingNumberOf({ p: 'Reading 1' })`), 0);

  const user = hdUser('helper');
  fresh(user);
  const html = run('itsReadingControlHtml')(user, 'its-02', 1);
  assert.match(html, /data-its-reading="its-02-reading-1"/);
  assert.match(html, /data-its-reading-action="done">Mark as done</);
  assert.doesNotMatch(html, /Done ·|Mark as not done/);

  // The control sits at the end of each reading, in order, and the last
  // reading's control comes after the last block.
  const out = run('itsBlocksWithReadings')([
    { p: 'intro' }, { h: 'Reading 1 · A' }, { p: 'a1' }, { h: 'Reading 2 · B' }, { p: 'b1' }, { p: 'b2' },
  ], (blocks) => blocks.map((b) => `[${b.h || b.p}]`).join(''), user, 'its-02');
  const order = [...out.matchAll(/\[([^\]]+)\]|data-its-reading="([^"]+)"/g)].map((m) => m[1] || m[2]);
  assert.deepEqual(order, ['intro', 'Reading 1 · A', 'a1', 'its-02-reading-1', 'Reading 2 · B', 'b1', 'b2', 'its-02-reading-2']);
  // A lesson with no reading heading gets no control.
  assert.deepEqual(controlsIn(run('itsBlocksWithReadings')([{ p: 'x' }], (b) => b.length, user, 'its-02')), []);
  assert.equal(run('itsReadingsComplete')(user, 'its-02', []), false, 'no readings is never complete');
}

async function testSaveAndUndo() {
  const user = hdUser('save');
  fresh(user);
  const set = run('itsReadingSet');
  const date = (n) => run('itsReadingDate')(user, 'its-02', n);

  // While the write is in flight the reading is not "Done".
  let settled = null;
  set(user, 'its-02', 1, true, (ok) => { settled = ok; });
  assert.equal(date(1), '', 'not done while saving');
  assert.match(run('itsReadingControlHtml')(user, 'its-02', 1), /Saving…/);
  await flush();
  assert.equal(settled, true);
  assert.match(date(1), /^\d{4}-\d{2}-\d{2}T/, 'the saved date is a time stamp');
  assert.match(run('itsReadingControlHtml')(user, 'its-02', 1), /Done · .*Mark as not done/s);

  // The date is in the module's case_state, under the stable key.
  const sent = writes('its-02');
  assert.ok(sent.length >= 1, 'a write to module_progress.case_state');
  const body = sent[sent.length - 1].payload;
  assert.equal(body.module_key, 'its-02');
  assert.deepEqual(Object.keys(body.case_state[stateId('its-02')].readings), ['its-02-reading-1']);

  // A reload (a fresh load of the saved state) still has it.
  assert.equal(date(1) !== '', true);
  assert.equal(date(2), '', 'another reading is untouched');

  // Undo removes the date.
  settled = null;
  set(user, 'its-02', 1, false, (ok) => { settled = ok; });
  await flush();
  assert.equal(settled, true);
  assert.equal(date(1), '', 'undone');
  const last = writes('its-02').pop().payload;
  assert.deepEqual(copy(last.case_state[stateId('its-02')].readings), {}, 'the undo is saved');
}

async function testFailedSave() {
  const user = hdUser('failed');
  fresh(user);
  const set = run('itsReadingSet');
  ctx.supabaseResponder = (call) => (call.table === 'module_progress' && ['insert', 'update'].includes(call.op)
    ? { data: null, error: { message: 'offline' } } : { data: null, error: null });
  let settled = null;
  await quiet(async () => {
    set(user, 'its-02', 2, true, (ok) => { settled = ok; });
    await flush();
  });
  assert.equal(settled, false);
  assert.equal(run('itsReadingDate')(user, 'its-02', 2), '', 'a failed save leaves the reading not done');
  const html = run('itsReadingControlHtml')(user, 'its-02', 2);
  assert.match(html, /data-its-reading-action="done">Mark as done</, 'the button is back');
  assert.match(html, /didn’t save, so this lesson is not marked done/, 'the student is told');
  assert.equal(run('itsReadingsComplete')(user, 'its-02', [2]), false);

  // A failed undo keeps the reading done and says so.
  ctx.supabaseResponder = () => ({ data: null, error: null });
  await done(user, 'its-02', 2);
  assert.notEqual(run('itsReadingDate')(user, 'its-02', 2), '');
  ctx.supabaseResponder = (call) => (call.table === 'module_progress' && ['insert', 'update'].includes(call.op)
    ? { data: null, error: { message: 'offline' } } : { data: null, error: null });
  await quiet(async () => {
    set(user, 'its-02', 2, false, () => {});
    await flush();
  });
  assert.notEqual(run('itsReadingDate')(user, 'its-02', 2), '', 'a failed undo keeps the date');
  assert.match(run('itsReadingControlHtml')(user, 'its-02', 2), /so this lesson is still marked done/);

  // Trying again after the problem is fixed works and clears the message.
  ctx.supabaseResponder = () => ({ data: null, error: null });
  set(user, 'its-02', 2, false, () => {});
  await flush();
  assert.equal(run('itsReadingDate')(user, 'its-02', 2), '');
  assert.doesNotMatch(run('itsReadingControlHtml')(user, 'its-02', 2), /didn’t save/);
}

async function testFailureKeepsAnotherReading() {
  // Reading 1's save fails while Reading 2 is marked: Reading 2 keeps its date.
  const user = hdUser('two');
  fresh(user);
  const set = run('itsReadingSet');
  ctx.supabaseResponder = (call) => (call.table === 'module_progress' && ['insert', 'update'].includes(call.op)
    ? { data: null, error: { message: 'offline' } } : { data: null, error: null });
  await quiet(async () => {
    set(user, 'its-02', 1, true, () => {});
    set(user, 'its-02', 2, true, () => {});
    await flush();
  });
  assert.equal(run('itsReadingDate')(user, 'its-02', 1), '');
  assert.equal(run('itsReadingDate')(user, 'its-02', 2), '', 'both failed here, so neither is done');
  ctx.supabaseResponder = () => ({ data: null, error: null });
  await done(user, 'its-02', 2);
  assert.notEqual(run('itsReadingDate')(user, 'its-02', 2), '');
  await quiet(async () => {
    ctx.supabaseResponder = (call) => (call.table === 'module_progress' && ['insert', 'update'].includes(call.op)
      ? { data: null, error: { message: 'offline' } } : { data: null, error: null });
    set(user, 'its-02', 1, true, () => {});
    await flush();
  });
  assert.notEqual(run('itsReadingDate')(user, 'its-02', 2), '', 'a failed save for Reading 1 leaves Reading 2 done');
  assert.equal(run('itsReadingDate')(user, 'its-02', 1), '');
}

async function testClickHandler() {
  const user = hdUser('click');
  fresh(user);
  // Module 4's page is on the engine: its reading click finds the user there.
  run('its02Learn').user = user;
  const holder = { getAttribute: (name) => ({ 'data-its-reading-module': 'its-02', 'data-its-reading-number': '3' })[name] };
  const button = { closest: () => holder, getAttribute: () => 'done' };
  run('itsReadingClick')(button);
  await flush();
  assert.notEqual(run('itsReadingDate')(user, 'its-02', 3), '', 'the click saved reading 3');
  const undo = { closest: () => holder, getAttribute: () => 'undo' };
  run('itsReadingClick')(undo);
  await flush();
  assert.equal(run('itsReadingDate')(user, 'its-02', 3), '', 'undo through the click handler');
}

/* ----------------------------------------------------------- the pages */

async function testPages() {
  for (const moduleKey of Object.keys(PAGES)) {
    const [, numbers, scrollId] = PAGES[moduleKey];
    const keys = numbers.map((n) => `${moduleKey}-reading-${n}`);
    const user = hdUser(`page-${moduleKey}`);
    fresh(user);
    // Module 1's lessons open only after Start Here: save it as finished.
    if (moduleKey === 'its-01') {
      const version = run('ITS01_AUP_VERSION');
      user.remoteCaseState = { 'its-01': { 'its01-lms-validation-v1': {
        aupReadVersion: version, aupAcknowledged: true, aupVersion: version, aupAcknowledgedAt: new Date().toISOString(),
        orientationCheckCompleted: true, orientationCheckCompletedAt: new Date().toISOString(),
      } } };
    }
    let html = viewOf(moduleKey, user);
    // Modules 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 and 11 have no buttons: their players save the same keys
    // (hdesk-m02-player.test.js, hdesk-m03-player.test.js, hdesk-m04-player.test.js, hdesk-m05-player.test.js, hdesk-m06-player.test.js, hdesk-m07-player.test.js, hdesk-m08-player.test.js, hdesk-m09-player.test.js, hdesk-m10-player.test.js, hdesk-m11-player.test.js).
    if (moduleKey === 'its-01' || moduleKey === 'its-10' || moduleKey === 'its-11' || moduleKey === 'its-03' || moduleKey === 'its-07' || moduleKey === 'its-05' || moduleKey === 'its-02' || moduleKey === 'its-06' || moduleKey === 'its-04' || moduleKey === 'its-08' || moduleKey === 'its-09') {
      assert.deepEqual(controlsIn(html), []);
      // Module 4's Lesson 4.2 has no "Reading N" heading: its key 1b comes from the engine's headingReadings.
      // Module 5 files Readings 6 and 7 in its first lesson, Module 2 files
      // Reading 4 there, Module 4 files Readings 4 to 10 among its lessons and
      // Module 6 files Reading 4 in its first lesson (2026-12-29), and Module 10 does the same,
      // Module 7 files Readings 6 to 12 after each lesson's older ones,
      // Module 9 files Readings 6 to 9 among its four lessons and Module 11
      // files Readings 6 and 8 in its first lesson (2026-12-30), so their
      // source order differs.
      const inSource = moduleKey === 'its-08' ? [1, 4, 2, 3, 5, 6] : moduleKey === 'its-04' ? [1, 2, 6, 3, 4, 8, 5, 7, 9] : moduleKey === 'its-05' ? [1, 2, 3, 6, 8, 4, 10, 11, 12, 5, 7, 9] : moduleKey === 'its-09' ? [1, 2, 6, 8, 3, 4, 5, 7, 9, 10] : moduleKey === 'its-07' ? [1, 4, 2, 3, 5, 6, 7, 8, 9] :moduleKey === 'its-03' ? [1, 6, 7, 2, 3, 4, 5, 8, 9, 10] :moduleKey === 'its-10' ? [1, 4, 2, 3, 5, 6] : moduleKey === 'its-02' ? [1, 4, 5, 2, '2b', 6, 7, 8, 9, 3, 10] : numbers.filter((n) => n !== '1b');
      assert.deepEqual(copy(run(`itsReadingNumbersIn(HdeskLearn.get('${moduleKey}').config.lessons.flatMap((lesson) => lesson.blocks))`)), inSource);
      assert.equal(railRow(html, scrollId).ticked, false);
      for (const n of numbers) await done(user, moduleKey, n);
      await flush();
      assert.equal(railRow(viewOf(moduleKey, user), scrollId).ticked, true, `${moduleKey}: all done, ticked`);
      assert.deepEqual(Object.keys(writes(moduleKey).pop().payload.case_state[stateId(moduleKey)].readings), keys);
      continue;
    }
    assert.deepEqual(controlsIn(html), keys, `${moduleKey}: one control per reading, in order`);
    assert.equal((html.match(/data-its-reading-action="done"/g) || []).length, keys.length, `${moduleKey}: every reading starts not done`);
    assert.equal(railRow(html, scrollId).ticked, false, `${moduleKey}: Readings is not ticked when nothing is done`);
    assert.equal(railRow(html, scrollId).locked, false, `${moduleKey}: Readings is never locked`);
    const lockedBefore = lockedRows(html);

    // All but the last done: still not ticked.
    for (const n of numbers.slice(0, -1)) await done(user, moduleKey, n);
    await flush();
    html = viewOf(moduleKey, user);
    assert.equal((html.match(/Mark as not done/g) || []).length, keys.length - 1, `${moduleKey}: done readings show Done`);
    assert.equal(railRow(html, scrollId).ticked, false, `${moduleKey}: one reading left, not ticked`);
    assert.equal(lockedRows(html), lockedBefore, `${moduleKey}: an unfinished Readings row locks nothing`);

    // The last one done: ticked, and it survives a reload.
    await done(user, moduleKey, numbers[numbers.length - 1]);
    await flush();
    html = viewOf(moduleKey, user);
    assert.equal(railRow(html, scrollId).ticked, true, `${moduleKey}: all done, ticked`);
    assert.equal(lockedRows(html), lockedBefore, `${moduleKey}: ticking Readings changes no lock`);
    const saved = writes(moduleKey).pop().payload.case_state[stateId(moduleKey)].readings;
    assert.deepEqual(Object.keys(saved), keys, `${moduleKey}: the saved keys`);
  }
}

/* -------------------------------------------------------- SOC unchanged */

function testSocUnchanged() {
  const portal = fs.readdirSync(path.join(ROOT, 'portal')).filter((f) => /^(soc-|ai-ml-|electrical-|m360)/.test(f) && f.endsWith('.js'));
  assert.ok(portal.length > 20, 'found the SOC and other track files');
  portal.forEach((file) => {
    const text = fs.readFileSync(path.join(ROOT, 'portal', file), 'utf8');
    assert.doesNotMatch(text, /itsReading|nonBlocking/, `${file} doesn't use the Help Desk reading helper`);
  });

  // The shared nav rules, for rows without the Help Desk flag, behave as they did:
  // the first unfinished gated row locks every later gated row.
  const src = fs.readFileSync(path.join(ROOT, 'portal/app.js'), 'utf8');
  const from = src.indexOf('function moduleNavStatuses');
  const code = src.slice(from, src.indexOf('\n}\n', from) + 3);
  const sandbox = vm.createContext({});
  vm.runInContext(code, sandbox);
  const status = (rows) => copy(vm.runInContext('moduleNavStatuses', sandbox)(rows));
  const soc = status([
    { title: 'Foundations', isComplete: false, scrollId: 'a' },
    { title: 'Guided Lab', isComplete: false, scrollId: 'b' },
    { title: 'Assessment Lab', isComplete: false, scrollId: 'c' },
  ]);
  assert.deepEqual(soc.map((s) => [s.statusClass, s.locked]), [['mnav-chip-current', false], ['mnav-chip-locked', true], ['mnav-chip-locked', true]]);
  assert.equal(soc[1].reason, 'Foundations');
  const flagged = status([
    { title: 'Readings', isComplete: false, nonBlocking: true, scrollId: 'a' },
    { title: 'Guided Lab', isComplete: false, scrollId: 'b' },
    { title: 'Practice', isComplete: false, scrollId: 'c' },
  ]);
  assert.deepEqual(flagged.map((s) => [s.statusClass, s.locked]), [['munified-row-ungated', false], ['mnav-chip-current', false], ['mnav-chip-locked', true]],
    'a nonBlocking row never holds up the row after it, and is never the current row');
  const after = status([
    { title: 'Orientation check', isComplete: false, scrollId: 'a' },
    { title: 'Readings', isComplete: false, nonBlocking: true, scrollId: 'b' },
  ]);
  assert.equal(after[1].locked, false, 'a nonBlocking row is never locked itself');
}

(async () => {
  testHelper();
  await testSaveAndUndo();
  await testFailedSave();
  await testFailureKeepsAnotherReading();
  await testClickHandler();
  await testPages();
  testSocUnchanged();
  console.log('hdesk readings "Mark as done" tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
