// The Help Desk capstone gate, browser side (the database side is
// supabase/tests/hdesk_capstone_gate.sql).
//
//   - Module 12 opens only when the server's list loaded and is empty; a failed
//     read, a list with items, or no list at all keeps it locked.
//   - The locked card shows section 8.3's wording, "What's left (n)", one linked
//     line per item, and the Prove It lines for waiting and returned work.
//   - fetchUserDetails reads the list for Help Desk only, and never rejects.
//   - Other Help Desk modules and every other program open as before.
//   - The admin student detail shows the same list.
//   - The seed in the migration matches the pages: every reading heading, every
//     check state id and flag, every lab key a page can save, every Prove It.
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
const program = (slug) => run(`PROGRAMS.find((p) => p.slug === ${JSON.stringify(slug)})`);
const HD = program('it-support');

const item = (extra) => ({ module_number: 4, kind: 'reading', item_key: 'its-02-reading-2', label: 'Reading 2', action: 'Mark as done', link: '#/program/it-support/module/4', sort: 4001, status: 'missing', ...extra });

function hdUser(gate, extra = {}) {
  return {
    userId: 'user-gate', email: 'gate@test.invalid', trackCode: 'HDESK',
    enrollments: [{ programSlug: 'it-support', status: 'active', accessMode: 'full' }],
    remoteModuleProgress: {}, remoteVerifiedModuleProgress: {}, remoteModuleDetail: {},
    openLabRedosByModuleKey: {}, latestLabAttemptByKey: {},
    ...(gate === undefined ? {} : { capstoneGate: gate }),
    ...extra,
  };
}
const everyHdModuleVerified = () => Object.fromEntries(Object.keys(HD.modules).filter((key) => key !== 'its-12').map((key) => [key, true]));

function testAccess() {
  const access = run('hasModuleAccess');
  assert.equal(access(hdUser({ loaded: true, items: [] }), 'it-support', 'its-12'), true, 'an empty list opens it');
  assert.equal(access(hdUser({ loaded: true, items: [item()] }), 'it-support', 'its-12'), false, 'one item keeps it locked');
  assert.equal(access(hdUser({ loaded: false, items: [] }), 'it-support', 'its-12'), false, 'a failed read keeps it locked (fail closed)');
  assert.equal(access(hdUser(), 'it-support', 'its-12'), false, 'no list at all keeps it locked');
  assert.equal(access(hdUser({ loaded: true, items: null }), 'it-support', 'its-12'), false, 'a list that is not a list keeps it locked');
  // Every earlier module verified in the old way is not enough on its own.
  assert.equal(access(hdUser(undefined, { remoteVerifiedModuleProgress: everyHdModuleVerified() }), 'it-support', 'its-12'), false, 'the old rule alone no longer opens it');
  // Not enrolled in it: locked whatever the list says.
  assert.equal(access(hdUser({ loaded: true, items: [] }, { enrollments: [{ programSlug: 'it-support', status: 'active', accessMode: 'partial', modules: ['its-01'] }] }), 'it-support', 'its-12'), false);
  // Other Help Desk modules keep the old rule, and ignore the list.
  assert.equal(access(hdUser({ loaded: true, items: [item()] }), 'it-support', 'its-01'), true, 'Module 1 is open');
  assert.equal(access(hdUser({ loaded: true, items: [] }), 'it-support', 'its-10'), false, 'Module 2 still needs Module 1 verified');
  assert.equal(access(hdUser({ loaded: true, items: [] }, { remoteVerifiedModuleProgress: { 'its-01': true } }), 'it-support', 'its-10'), true, 'and opens when it is');
}

// 2026-12-13: submitting opens the next module. 2026-12-17 (Megan): a returned
// Prove It locks only the modules after the lowest-numbered returned module.
const keyOf = (number) => Object.values(HD.modules).find((module) => module.number === number).key;
const sent = { completedAt: '2026-12-17T10:00:00Z', reviewedAt: null, redoRequested: false, supersededAt: null, score: 82 };
const returned = { ...sent, reviewedAt: '2026-12-17T11:00:00Z', redoRequested: true, score: 64 };
// Every required lab of each listed module (by display number) in one state.
const attemptsFor = (numbers, attempt) => Object.fromEntries(numbers.flatMap((number) => run('moduleRequiredLabKeys')(HD, keyOf(number), hdUser()).map((lab) => [lab, attempt])));
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const openNumbers = (user) => Object.values(HD.modules).filter((module) => run('hasModuleAccess')(user, 'it-support', module.key)).map((module) => module.number).sort((a, b) => a - b);

function testUnlockOnSubmit() {
  const access = run('hasModuleAccess');
  const [one, two] = ['its-01', 'its-10'];
  const user = (attempts, extra) => hdUser({ loaded: true, items: [] }, { latestLabAttemptByKey: attempts, ...extra });
  assert.equal(access(user(attemptsFor([1], sent)), 'it-support', two), true, 'submitted opens the next module');
  assert.deepEqual(openNumbers(user({ ...attemptsFor([1], sent), ...attemptsFor([2], returned) })), [1, 2], 'a returned Module 2 keeps Modules 1 and 2 open');
  assert.equal(access(user(attemptsFor([1, 2], sent)), 'it-support', one), true, 'resubmitting opens the rest');
  // A returned capstone (gate open) stays open, and so does everything before it.
  const capstoneBack = { ...attemptsFor(range(1, 11), sent), ...attemptsFor([12], returned) };
  assert.deepEqual(openNumbers(user(capstoneBack)), range(1, 12), 'a returned capstone locks nothing');
  const gateShut = { capstoneGate: { loaded: true, items: [item()] } };
  assert.deepEqual(openNumbers(user({ ...attemptsFor([12], returned), ...attemptsFor([1], returned) }, gateShut)), [1], 'with Module 1 also returned, only Module 1 opens');
  assert.equal(access(user(attemptsFor([12], returned), gateShut), 'it-support', one), true, 'a shut capstone never locks a student out of everything');
  assert.equal(access(user(attemptsFor([1], { ...sent, supersededAt: sent.completedAt })), 'it-support', two), false, 'a reset attempt does not count');
  assert.equal(access(user(attemptsFor([1], returned), { remoteVerifiedModuleProgress: { [one]: true }, openLabRedosByModuleKey: { [one]: {} } }), 'it-support', two), true, 'an admin override clears it');
}

function testReturnedLocksOnlyLaterModules() {
  // The capstone's gate list has an item here, so it stays shut on its own gate.
  const user = (attempts, extra) => hdUser({ loaded: true, items: [item()] }, { latestLabAttemptByKey: attempts, ...extra });
  // Module 3's key is its-11: it must sort as Module 3, not by key.
  assert.equal(keyOf(3), 'its-11');
  // Modules 1 to 9 submitted, then Module 4 returned: Modules 1 to 4 open; 5 to 12 lock,
  // even 5 and 6, which the student had already submitted.
  const fourBack = { ...attemptsFor(range(1, 9), sent), ...attemptsFor([4], returned) };
  assert.deepEqual(openNumbers(user(fourBack)), [1, 2, 3, 4], 'a returned Module 4 locks Modules 5 to 12');
  // Two returned (Modules 3 and 6): everything from Module 4 on locks.
  const twoBack = { ...attemptsFor(range(1, 9), sent), ...attemptsFor([3, 6], returned) };
  assert.deepEqual(openNumbers(user(twoBack)), [1, 2, 3], 'Modules 3 and 6 returned lock from Module 4 on');
  assert.deepEqual([...run('helpDeskFailedModules')(HD, user(twoBack))].map((module) => module.number), [3, 6], 'the list sorts by display number');
  // Resubmitting Module 3 makes Module 6 the lowest: Modules 1 to 6 open, 7 on stay locked.
  assert.deepEqual(openNumbers(user({ ...twoBack, ...attemptsFor([3], sent) })), [1, 2, 3, 4, 5, 6], 'resubmitting Module 3 opens up to Module 6');
  // Resubmitting both reopens Modules 1 to 10 (Module 11 waits on Module 10's submit; 12 on its gate list).
  assert.deepEqual(openNumbers(user({ ...twoBack, ...attemptsFor([3, 6], sent) })), range(1, 10), 'resubmitting both reopens them');
  // An admin override on the returned module reopens the later ones.
  const overridden = user(fourBack, { remoteVerifiedModuleProgress: { [keyOf(4)]: true } });
  assert.deepEqual(openNumbers(overridden), range(1, 10), 'an override on Module 4 reopens them');
  // An override on a LATER module does not: it stays locked behind Module 4.
  assert.equal(run('hasModuleAccess')(user(fourBack, { remoteVerifiedModuleProgress: { [keyOf(6)]: true } }), 'it-support', keyOf(6)), false, 'an override on Module 6 alone keeps it locked');
  // The capstone stays locked while any earlier Prove It is returned, even with an empty gate list.
  const emptyGate = { capstoneGate: { loaded: true, items: [] } };
  assert.equal(run('hasModuleAccess')(user({ ...attemptsFor(range(1, 11), sent), ...attemptsFor([4], returned) }, emptyGate), 'it-support', 'its-12'), false, 'the capstone stays locked');
  assert.equal(run('hasModuleAccess')(user(attemptsFor(range(1, 11), sent), emptyGate), 'it-support', 'its-12'), true, 'and opens on its gate once nothing is returned');
}

function testReturnedLockMessages() {
  const fourBack = hdUser({ loaded: true, items: [] }, { latestLabAttemptByKey: { ...attemptsFor(range(1, 9), sent), ...attemptsFor([4], returned) } });
  ctx.localStorage.clear();
  const card = (number) => text(run('moduleCard')(HD, keyOf(number), fourBack));
  assert.match(card(6), /Resubmit your Module 4 Prove It to continue\. The modules after it stay locked until you do\./, 'a later card names Module 4');
  assert.doesNotMatch(card(3), /Resubmit your Module/, 'an earlier card has no resubmit line');
  assert.match(card(4), /then open the module to resubmit\. The modules after it stay locked until you do\./, 'the returned card says what it locks');
  const capstoneBack = hdUser({ loaded: true, items: [] }, { latestLabAttemptByKey: { ...attemptsFor(range(1, 11), sent), ...attemptsFor([12], returned) } });
  const capstoneCard = text(run('moduleCard')(HD, 'its-12', capstoneBack));
  assert.match(capstoneCard, /then open the module to resubmit\./);
  assert.doesNotMatch(capstoneCard, /modules after it/, 'nothing comes after the capstone');
  const lockPage = text(run('viewNoAccess')(fourBack, HD, 'module_locked', keyOf(7)));
  assert.match(lockPage, /Resubmit First/);
  assert.match(lockPage, /Resubmit your Module 4 Prove It to continue\./);
  const twoBack = hdUser({ loaded: true, items: [] }, { latestLabAttemptByKey: { ...attemptsFor(range(1, 9), sent), ...attemptsFor([3, 6], returned) } });
  assert.match(text(run('viewNoAccess')(twoBack, HD, 'module_locked', keyOf(8))), /Resubmit your Module 3 Prove It/, 'only the lowest returned module is named');
  // A module locked for the normal reason (no earlier submit) keeps the normal page.
  const normal = text(run('viewNoAccess')(hdUser({ loaded: true, items: [] }), HD, 'module_locked', keyOf(3)));
  assert.match(normal, /Submit the Previous Module First/);
}

function testSocUnchanged() {
  const soc = program('soc-analyst');
  const user = {
    userId: 'user-soc', email: 'soc@test.invalid', trackCode: 'SOCAN',
    enrollments: [{ programSlug: 'soc-analyst', status: 'active', accessMode: 'full' }],
    remoteModuleProgress: {}, remoteVerifiedModuleProgress: Object.fromEntries(Object.keys(soc.modules).filter((key) => key !== 'soc-12').map((key) => [key, true])),
    remoteModuleDetail: {}, openLabRedosByModuleKey: {}, latestLabAttemptByKey: {},
  };
  assert.equal(run('hasModuleAccess')(user, 'soc-analyst', 'soc-12'), true, 'the SOC capstone opens by the old rule, with no list');
  // A returned SOC lab locks nothing new: SOC keeps the approval gate (2026-12-17).
  const socLab = run('moduleRequiredLabKeys')(soc, 'soc-03', user)[0];
  const socBack = { ...user, latestLabAttemptByKey: { [socLab]: { completedAt: '2026-12-17T10:00:00Z', reviewedAt: '2026-12-17T11:00:00Z', redoRequested: true, supersededAt: null, score: 64 } } };
  assert.deepEqual(Object.keys(soc.modules).filter((key) => run('hasModuleAccess')(socBack, 'soc-analyst', key)), Object.keys(soc.modules), 'every verified SOC module stays open');
  assert.equal(run('helpDeskFailedModules')(soc, socBack).length, 0);
  assert.doesNotMatch(text(run('viewNoAccess')(socBack, soc, 'module_locked', 'soc-05')), /Resubmit/);
  assert.equal(run('isCapstoneGateModule')('soc-analyst', soc.modules['soc-12']), false);
  assert.equal(run('isCapstoneGateModule')('it-support', HD.modules['its-12']), true);
  assert.equal(run('isCapstoneGateModule')('it-support', HD.modules['its-10']), false);
}

function cardFor(user) {
  ctx.localStorage.clear();
  return run('moduleCard')(HD, 'its-12', user);
}
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&middot;/g, '·').replace(/&#39;|&#x27;/g, '’').replace(/\s+/g, ' ');

function testLockedCard() {
  const items = [
    item(),
    item({ module_number: 7, kind: 'check', item_key: 'aplusCheckCompleted', label: 'A+ check', action: 'Pass at 70%', link: '#/program/it-support/module/7', sort: 7101 }),
    item({ module_number: 9, kind: 'lab', item_key: 'lab-its-04-practice-tickets', label: 'Lab 9.2 · Practice tickets', action: 'Submit', link: '#/program/it-support/module/9', sort: 9202 }),
    item({ module_number: 10, kind: 'prove', item_key: 'lab-its-08-prove-it', label: 'Prove It', action: null, link: '#/program/it-support/module/10', sort: 10300, status: 'waiting' }),
    item({ module_number: 11, kind: 'prove', item_key: 'lab-its-09-prove-it', label: 'Prove It', action: null, link: '#/program/it-support/module/11', sort: 11300, status: 'returned' }),
    item({ module_number: 2, kind: 'prove', item_key: 'lab-its-10-prove-it', label: 'Prove It', action: null, link: '#/program/it-support/module/2', sort: 2300, status: 'missing' }),
  ];
  const html = cardFor(hdUser({ loaded: true, items }, { remoteVerifiedModuleProgress: everyHdModuleVerified() }));
  const shown = text(html);
  assert.match(shown, /Locked/);
  assert.match(shown, /The capstone opens when every part of Modules 1 to 11 is complete\./);
  assert.match(shown, /What’s left \(6\)|What's left \(6\)/);
  assert.ok(shown.includes('Module 4 · Lesson 4.3 · Finish'));
  assert.ok(shown.includes('Module 7 · A+ check · Pass at 70%'));
  assert.ok(shown.includes('Module 9 · Lab 9.2 · Practice tickets · Submit'));
  assert.ok(shown.includes('Module 10 · Prove It · Waiting for your instructor'));
  assert.ok(shown.includes('Module 11 · Prove It · Not passed yet'));
  assert.ok(shown.includes('Module 2 · Prove It · Not submitted yet'));
  // In module order, whatever order the server sent.
  const order = ['Module 2 ·', 'Module 4 ·', 'Module 7 ·', 'Module 9 ·', 'Module 10 ·', 'Module 11 ·'].map((start) => shown.indexOf(start));
  assert.deepEqual(order.slice().sort((a, b) => a - b), order, 'lines are in module order');
  // Each line is a link to its module's page.
  assert.match(html, /<a href="#\/program\/it-support\/module\/4"[^>]*>Module 4 · Lesson 4.3 · Finish<\/a>/);
  assert.match(html, /<a href="#\/program\/it-support\/module\/11"[^>]*>Module 11 · Prove It · Not passed yet<\/a>/);
  assert.ok(!/Complete the previous module to unlock this one/.test(shown), 'not the generic line');
  assert.ok(!html.includes('data-module-primary-action'), 'no Start button while locked');
}

function testLockedCardFailsClosed() {
  const html = cardFor(hdUser({ loaded: false, items: [] }));
  assert.match(text(html), /Locked/);
  assert.match(text(html), /could not check what is left/i);
  assert.ok(!html.includes('data-capstone-gate-list'), 'no list to show');
  assert.ok(!html.includes('data-module-primary-action'));
}

function testReadyCard() {
  const html = cardFor(hdUser({ loaded: true, items: [] }));
  assert.match(text(html), /Ready/);
  assert.ok(!/Locked/.test(text(html)));
  assert.ok(html.includes('data-module-primary-action'), 'the card opens');
  // An item's label can't inject markup.
  const hostile = cardFor(hdUser({ loaded: true, items: [item({ label: '<img src=x onerror=alert(1)>', link: 'javascript:alert(1)' })] }));
  assert.ok(!hostile.includes('<img src=x'), 'labels are escaped');
  assert.ok(!hostile.includes('javascript:alert'), 'a link outside the portal route is shown as text');
}

async function testFetchReadsTheList() {
  ctx.supabaseCalls.length = 0;
  ctx.supabaseResponder = () => ({ data: [], error: null });
  ctx.supabaseRpcResponder = () => ({ data: [item()], error: null });
  const hd = await run('fetchUserDetails')('user-gate', 'HDESK');
  assert.deepEqual(JSON.parse(JSON.stringify(hd.capstoneGate)), { loaded: true, items: [item()] });
  const call = ctx.supabaseCalls.find((c) => c.rpc === 'hdesk_capstone_gate_missing');
  assert.deepEqual(JSON.parse(JSON.stringify(call.args)), { p_user: 'user-gate' }, 'asks for the signed-in student');

  ctx.supabaseCalls.length = 0;
  const soc = await run('fetchUserDetails')('user-soc', 'SOCAN');
  assert.ok(!ctx.supabaseCalls.some((c) => c.rpc === 'hdesk_capstone_gate_missing'), 'SOC never asks');
  assert.deepEqual(JSON.parse(JSON.stringify(soc.capstoneGate)), { loaded: false, items: [] });

  // A failed read, a thrown one, and an answer with no list all stay "not loaded".
  ctx.supabaseRpcResponder = () => ({ data: null, error: { message: 'boom' } });
  assert.equal((await run('fetchUserDetails')('user-gate', 'HDESK')).capstoneGate.loaded, false);
  ctx.supabaseRpcResponder = () => ({ data: null, error: null });
  assert.equal((await run('fetchUserDetails')('user-gate', 'HDESK')).capstoneGate.loaded, false);
  ctx.supabaseRpcResponder = () => { throw new Error('network'); };
  assert.equal((await run('fetchUserDetails')('user-gate', 'HDESK')).capstoneGate.loaded, false);
  ctx.supabaseResponder = () => ({ data: null, error: null });
  ctx.supabaseRpcResponder = () => ({ data: null, error: null });
}

function testAdminPanel() {
  const row = { student_id: '9900100001-HDESK', user_id: 'user-gate', track_code: 'HDESK', program_slug: 'it-support', modules_complete: 3, modules_total: 12, percent_complete: 25 };
  const render = (gate) => run('renderStudentDetail')(row, [], [], [], null, [], [], [], false, true, gate);
  const items = [item(), item({ module_number: 10, kind: 'prove', item_key: 'lab-its-08-prove-it', label: 'Prove It', action: null, sort: 10300, status: 'waiting' })];
  const shown = text(render({ loaded: true, items }));
  assert.match(shown, /Capstone gate/);
  assert.ok(shown.includes('Module 4 · Lesson 4.3 · Finish'));
  assert.ok(shown.includes('Module 10 · Prove It · Waiting for your instructor'));
  assert.match(shown, /What’s left \(2\)|What's left \(2\)/);
  const html = render({ loaded: true, items });
  const panel = html.slice(html.indexOf('data-admin-capstone-gate'));
  assert.ok(!panel.slice(0, panel.indexOf('</section>')).includes('<a href'), 'no student links in the admin panel');
  assert.match(text(render({ loaded: true, items: [] })), /Ready: every part of Modules 1 to 11 is complete/);
  assert.match(text(render({ loaded: false, items: [] })), /Could not load the list/);
  assert.ok(!render(null).includes('data-admin-capstone-gate'), 'a SOC student has no panel');

  // Every module gets an override line, including ones the student never
  // opened (no module_progress row yet), so an admin can override all 12.
  const oneRow = [{ module_key: 'its-01', state: 'complete', percent: 100, admin_override: true }];
  const overrideHtml = run('renderStudentDetail')(row, oneRow, [], [], null, [], [], [], false, true, null);
  const buttons = [...overrideHtml.matchAll(/data-admin-module-override[\s\S]*?data-module-key="([^"]+)"[\s\S]*?data-override-value="(true|false)"/g)];
  assert.equal(buttons.length, Object.keys(HD.modules).length, 'one override button per Help Desk module');
  assert.deepEqual(buttons.filter((b) => b[1] === 'its-01').map((b) => b[2]), ['false'], 'a recorded override offers Remove');
  assert.deepEqual(buttons.filter((b) => b[1] === 'its-12').map((b) => b[2]), ['true'], 'an unopened module offers Mark complete');
  // Instructors still see no override buttons.
  assert.ok(!run('renderStudentDetail')(row, oneRow, [], [], null, [], [], [], false, false, null).includes('data-admin-module-override'), 'no buttons without admin');
}

// ---- the seed against the pages
const MIGRATIONS = path.join(ROOT, 'supabase', 'migrations');
const SEED_NAME = '20261130180000_hdesk_capstone_gate.sql';
const MIGRATION = fs.readFileSync(path.join(MIGRATIONS, SEED_NAME), 'utf8');
// Later migrations that add gate rows (2026-12-27): every other file ending
// _hdesk_capstone_gate.sql, in name order.
const LATER = fs.readdirSync(MIGRATIONS).filter((name) => name.endsWith('_hdesk_capstone_gate.sql') && name !== SEED_NAME).sort()
  .map((name) => ({ name, sql: fs.readFileSync(path.join(MIGRATIONS, name), 'utf8').replace(/^\s*--.*$/gm, '') }));
const laterRows = LATER.flatMap(({ name, sql }) => [...sql.matchAll(/\('(its-\d\d)',\s*\d+,\s*'(reading|check|lab|prove)',\s*'([^']+)',\s*array\['([^']+)',[^\]]*\]/g)]
  .map((m) => ({ file: name, moduleKey: m[1], kind: m[2], itemKey: m[3], stateId: m[4] })));
const pageFile = (moduleKey) => fs.readFileSync(path.join(ROOT, 'portal', `it-support-module-${moduleKey.slice(4)}.js`), 'utf8');

// Reading numbers per module from the seed's values list.
function seededReadings() {
  const block = MIGRATION.slice(MIGRATION.indexOf('-- 41 readings'), MIGRATION.indexOf('-- 20 checks'));
  const found = {};
  for (const match of block.matchAll(/\('(its-\d\d)',\s*\d+,\s*array\[([^\]]*)\]\)/g)) {
    found[match[1]] = match[2].split(',').map((n) => n.trim().replace(/'/g, ''));
  }
  laterRows.filter((row) => row.kind === 'reading').forEach((row) => found[row.moduleKey].push(row.itemKey.replace(`${row.moduleKey}-reading-`, '')));
  return found;
}
function seededChecks() {
  const block = MIGRATION.slice(MIGRATION.indexOf('-- 20 checks'), MIGRATION.indexOf('-- 24 guided labs'));
  return [...block.matchAll(/\('(its-\d\d)',\s*\d+,\s*'([^']+)',\s*'([^']+)',/g)].map((m) => ({ moduleKey: m[1], stateId: m[2], flag: m[3] }))
    .concat(laterRows.filter((row) => row.kind === 'check').map((row) => ({ moduleKey: row.moduleKey, stateId: row.stateId, flag: row.itemKey })));
}

// Module 1's A+ migration (2026-12-27) adds three rows and corrects four
// values. It touches no other module, and deletes and renames nothing.
function testModuleOneMigration() {
  const own = LATER.find(({ name }) => name.includes('_m01_aplus_'));
  assert.ok(own, 'the Module 1 A+ gate migration');
  assert.deepEqual(laterRows.filter((row) => row.moduleKey === 'its-01').map((row) => row.itemKey), ['its-01-reading-4', 'its-01-reading-5', 'aplusCore2CheckCompleted']);
  assert.equal([...own.sql.matchAll(/'its-\d\d'/g)].filter((m) => m[0] !== "'its-01'").length, 0, 'Module 1 only');
  assert.doesNotMatch(own.sql, /\b(delete|drop|truncate|alter|create)\b/i);
  const updates = own.sql.split(';').map((s) => s.trim()).filter((s) => /^update\b/i.test(s));
  assert.equal(updates.length, 4);
  updates.forEach((s) => {
    assert.match(s, /^update public\.hdesk_capstone_gate_items set (label|action) = '[^']+'\s+where module_key = 'its-01' and kind = '(lab|check)' and item_key = '[^']+'$/, s);
  });
}
function seededLabs() {
  const block = MIGRATION.slice(MIGRATION.indexOf('-- 24 guided labs'), MIGRATION.indexOf('-- 11 Prove Its'));
  return [...block.matchAll(/\('(its-\d\d)',\s*\d+,\s*'(lab-its-[a-z0-9-]+)',/g)].map((m) => ({ moduleKey: m[1], labKey: m[2] }));
}

// Module 5's A+ migration (2026-12-27): nine rows and three labels, Module 5
// only. It deletes and renames nothing.
function testModuleFiveMigration() {
  const own = LATER.find(({ name }) => name.includes('_m05_aplus_'));
  assert.ok(own, 'the Module 5 A+ gate migration');
  assert.deepEqual(laterRows.filter((row) => row.moduleKey === 'its-03').map((row) => row.itemKey),
    [...[4, 5, 6, 7, 8, 9, 10].map((n) => `its-03-reading-${n}`), 'aplusWindowsCheckCompleted', 'aplusOsCheckCompleted']);
  assert.equal([...own.sql.matchAll(/'its-\d\d'/g)].filter((m) => m[0] !== "'its-03'").length, 0, 'Module 5 only');
  assert.doesNotMatch(own.sql, /\b(delete|drop|truncate|alter|create|begin|commit|rollback)\b/i);
  const updates = own.sql.split(';').map((s) => s.trim()).filter((s) => /^update\b/i.test(s));
  assert.equal(updates.length, 3);
  updates.forEach((s) => {
    assert.match(s, /^update public\.hdesk_capstone_gate_items set label = '[^']+'\s+where module_key = 'its-03' and kind = '(lab|check)' and item_key = '[^']+'$/, s);
  });
  // The lab labels carry the numbers the page shows.
  const data = fs.readFileSync(path.join(ROOT, 'portal/data.js'), 'utf8');
  ['Lab 5.14 · Guided', 'Lab 5.15 · Practice'].forEach((label) => assert.ok(own.sql.includes(label) && data.includes(label), label));
}

// Module 2's A+ migration (2026-12-28): four rows and two lab numbers,
// Module 2 only. It deletes and renames nothing.
function testModuleTwoMigration() {
  const own = LATER.find(({ name }) => name.includes('_m02_aplus_'));
  assert.ok(own, 'the Module 2 A+ gate migration');
  assert.deepEqual(laterRows.filter((row) => row.moduleKey === 'its-10').map((row) => [row.kind, row.itemKey, row.stateId]), [
    ...[4, 5, 6].map((n) => ['reading', `its-10-reading-${n}`, 'its-10-readings-v1']), ['check', 'aplusCore2CheckCompleted', 'its10-page-v1'],
  ]);
  // The path is what the page saves, flag and all.
  assert.ok(own.sql.includes("array['its10-page-v1', 'aplusCore2CheckCompleted']"));
  assert.ok(pageFile('its-10').includes("'aplusCore2CheckCompleted'"));
  assert.equal([...own.sql.matchAll(/'its-\d\d'/g)].filter((m) => m[0] !== "'its-10'").length, 0, 'Module 2 only');
  assert.doesNotMatch(own.sql, /\b(delete|drop|truncate|alter|create|begin|commit|rollback)\b/i);
  const updates = own.sql.split(';').map((s) => s.trim()).filter((s) => /^update\b/i.test(s));
  assert.equal(updates.length, 2);
  updates.forEach((s) => {
    assert.match(s, /^update public\.hdesk_capstone_gate_items set label = '[^']+'\s+where module_key = 'its-10' and kind = 'lab' and item_key = '[^']+'$/, s);
  });
  const data = fs.readFileSync(path.join(ROOT, 'portal/data.js'), 'utf8');
  ['Lab 2.9 · Guided', 'Lab 2.10 · Practice'].forEach((label) => assert.ok(own.sql.includes(label) && data.includes(label), label));
}

// Module 3's A+ migration (2026-12-28): three rows and two lab numbers,
// Module 3 only. It deletes and renames nothing.
function testModuleThreeMigration() {
  const own = LATER.find(({ name }) => name.includes('_m03_aplus_'));
  assert.ok(own, 'the Module 3 A+ gate migration');
  assert.deepEqual(laterRows.filter((row) => row.moduleKey === 'its-11').map((row) => [row.kind, row.itemKey, row.stateId]), [
    ['reading', 'its-11-reading-4', 'its-11-readings-v1'], ['reading', 'its-11-reading-5', 'its-11-readings-v1'], ['check', 'aplusCore2CheckCompleted', 'its11-page-v1'],
  ]);
  // The path is what the page saves, flag and all.
  assert.ok(own.sql.includes("array['its11-page-v1', 'aplusCore2CheckCompleted']"));
  assert.ok(pageFile('its-11').includes("'aplusCore2CheckCompleted'"));
  assert.equal([...own.sql.matchAll(/'its-\d\d'/g)].filter((m) => m[0] !== "'its-11'").length, 0, 'Module 3 only');
  assert.doesNotMatch(own.sql, /\b(delete|drop|truncate|alter|create|begin|commit|rollback)\b/i);
  const updates = own.sql.split(';').map((s) => s.trim()).filter((s) => /^update\b/i.test(s));
  assert.equal(updates.length, 2);
  updates.forEach((s) => {
    assert.match(s, /^update public\.hdesk_capstone_gate_items set label = '[^']+'\s+where module_key = 'its-11' and kind = 'lab' and item_key = '[^']+'$/, s);
  });
  const data = fs.readFileSync(path.join(ROOT, 'portal/data.js'), 'utf8');
  ['Lab 3.8 · Guided', 'Lab 3.9 · Practice'].forEach((label) => assert.ok(own.sql.includes(label) && data.includes(label), label));
}

// Module 4's A+ migration (2026-12-28): nine rows and seven corrected values,
// Module 4 only. It deletes and renames nothing.
function testModuleFourMigration() {
  const own = LATER.find(({ name }) => name.includes('_m04_aplus_'));
  assert.ok(own, 'the Module 4 A+ gate migration');
  assert.deepEqual(laterRows.filter((row) => row.file === own.name).map((row) => [row.kind, row.itemKey, row.stateId]), [
    ...[4, 5, 6, 7, 8, 9, 10].map((n) => ['reading', `its-02-reading-${n}`, 'its-02-readings-v1']),
    ['check', 'aplusSetupCheckCompleted', 'its02-lab-state-v1'], ['check', 'aplusHardwareCheckCompleted', 'its02-lab-state-v1'],
  ]);
  assert.equal([...own.sql.matchAll(/'its-\d\d'/g)].filter((m) => m[0] !== "'its-02'").length, 0, 'Module 4 only');
  assert.doesNotMatch(own.sql, /\b(delete|drop|truncate|alter|create|begin|commit|rollback)\b/i);
  const updates = own.sql.split(';').map((s) => s.trim()).filter((s) => /^update\b/i.test(s));
  assert.equal(updates.length, 7);
  updates.forEach((s) => {
    assert.match(s, /^update public\.hdesk_capstone_gate_items set (label|action) = '[^']+'\s+where module_key = 'its-02' and kind = '(lab|check)' and item_key = '[^']+'$/, s);
  });
  const data = fs.readFileSync(path.join(ROOT, 'portal/data.js'), 'utf8');
  ['Lab 4.20 · Guided', 'Lab 4.21 · Practice'].forEach((label) => assert.ok(own.sql.includes(label) && data.includes(label), label));
}

// Module 6's A+ migration (2026-12-29): eight rows and two lab numbers,
// Module 6 only. It deletes and renames nothing.
function testModuleSixMigration() {
  const own = LATER.find(({ name }) => name.includes('_m06_aplus_'));
  assert.ok(own, 'the Module 6 A+ gate migration');
  assert.deepEqual(laterRows.filter((row) => row.moduleKey === 'its-07').map((row) => [row.kind, row.itemKey, row.stateId]), [
    ...[4, 5, 6, 7, 8, 9].map((n) => ['reading', `its-07-reading-${n}`, 'its-07-readings-v1']),
    ['check', 'aplusMalwareCheckCompleted', 'its07-page-v1'], ['check', 'aplusSoftwareCheckCompleted', 'its07-page-v1'],
  ]);
  assert.equal([...own.sql.matchAll(/'its-\d\d'/g)].filter((m) => m[0] !== "'its-07'").length, 0, 'Module 6 only');
  assert.doesNotMatch(own.sql, /\b(delete|drop|truncate|alter|create|begin|commit|rollback)\b/i);
  const updates = own.sql.split(';').map((s) => s.trim()).filter((s) => /^update\b/i.test(s));
  assert.equal(updates.length, 2);
  updates.forEach((s) => {
    assert.match(s, /^update public\.hdesk_capstone_gate_items set label = '[^']+'\s+where module_key = 'its-07' and kind = 'lab' and item_key = '[^']+'$/, s);
  });
  const data = fs.readFileSync(path.join(ROOT, 'portal/data.js'), 'utf8');
  ['Lab 6.13 · Guided', 'Lab 6.14 · Practice'].forEach((label) => assert.ok(own.sql.includes(label) && data.includes(label), label));
}

// Module 7's A+ migration (2026-12-29): nine rows, the old A+ Check's new name
// and two lab numbers, Module 7 (its-05) only. It deletes and renames no key.
function testModuleSevenMigration() {
  const own = LATER.find(({ name }) => name.includes('_m07_aplus_'));
  assert.ok(own, 'the Module 7 A+ gate migration');
  assert.deepEqual(laterRows.filter((row) => row.moduleKey === 'its-05').map((row) => [row.kind, row.itemKey, row.stateId]), [
    ...[6, 7, 8, 9, 10, 11, 12].map((n) => ['reading', `its-05-reading-${n}`, 'its-05-readings-v1']),
    ['check', 'aplusSecurityCheckCompleted', 'its05-page-v1'], ['check', 'aplusChangeCheckCompleted', 'its05-page-v1'],
  ]);
  assert.equal([...own.sql.matchAll(/'its-\d\d'/g)].filter((m) => m[0] !== "'its-05'").length, 0, 'Module 7 only');
  assert.doesNotMatch(own.sql, /\b(delete|drop|truncate|alter|create|begin|commit|rollback)\b/i);
  const updates = own.sql.split(';').map((s) => s.trim()).filter((s) => /^update\b/i.test(s));
  assert.equal(updates.length, 3);
  updates.forEach((s) => {
    assert.match(s, /^update public\.hdesk_capstone_gate_items set label = '[^']+'\s+where module_key = 'its-05' and kind = '(lab|check)' and item_key = '[^']+'$/, s);
  });
  const data = fs.readFileSync(path.join(ROOT, 'portal/data.js'), 'utf8');
  ['Lab 7.17 · Guided', 'Lab 7.18 · Practice'].forEach((label) => assert.ok(own.sql.includes(label) && data.includes(label), label));
}

// Module 11's A+ migration (2026-12-30): seven rows and two lab numbers,
// Module 11 (key its-09) only. It deletes and renames nothing.
function testModuleElevenMigration() {
  const own = LATER.find(({ name }) => name.includes('_m11_aplus_'));
  assert.ok(own, 'the Module 11 A+ gate migration');
  assert.deepEqual(laterRows.filter((row) => row.moduleKey === 'its-09').map((row) => [row.kind, row.itemKey, row.stateId]), [
    ...[6, 7, 8, 9, 10].map((n) => ['reading', `its-09-reading-${n}`, 'its-09-readings-v1']),
    ['check', 'aplusMeasuresCheckCompleted', 'its09-page-v1'], ['check', 'aplusThreatsCheckCompleted', 'its09-page-v1'],
  ]);
  assert.equal([...own.sql.matchAll(/'its-\d\d'/g)].filter((m) => m[0] !== "'its-09'").length, 0, 'Module 11 only');
  assert.doesNotMatch(own.sql, /\b(delete|drop|truncate|alter|create|begin|commit|rollback)\b/i);
  const updates = own.sql.split(';').map((s) => s.trim()).filter((s) => /^update\b/i.test(s));
  assert.equal(updates.length, 2);
  updates.forEach((s) => {
    assert.match(s, /^update public\.hdesk_capstone_gate_items set label = '[^']+'\s+where module_key = 'its-09' and kind = 'lab' and item_key = '[^']+'$/, s);
  });
  const data = fs.readFileSync(path.join(ROOT, 'portal/data.js'), 'utf8');
  ['Lab 11.15 · Guided', 'Lab 11.16 · Practice'].forEach((label) => assert.ok(own.sql.includes(label) && data.includes(label), label));
}

// Module 8's A+ migration (2026-12-30): seven rows and three labels,
// Module 8 only. It deletes and renames nothing.
function testModuleEightMigration() {
  const own = LATER.find(({ name }) => name.includes('_m08_aplus_'));
  assert.ok(own, 'the Module 8 A+ gate migration');
  assert.deepEqual(laterRows.filter((row) => row.moduleKey === 'its-06').map((row) => [row.kind, row.itemKey, row.stateId]), [
    ...[5, 6, 7, 8, 9].map((n) => ['reading', `its-06-reading-${n}`, 'its-06-readings-v1']),
    ['check', 'aplusCloudCheckCompleted', 'its06-page-v1'], ['check', 'aplusPhoneCheckCompleted', 'its06-page-v1'],
  ]);
  assert.equal([...own.sql.matchAll(/'its-\d\d'/g)].filter((m) => m[0] !== "'its-06'").length, 0, 'Module 8 only');
  assert.doesNotMatch(own.sql, /\b(delete|drop|truncate|alter|create|begin|commit|rollback)\b/i);
  const updates = own.sql.split(';').map((s) => s.trim()).filter((s) => /^update\b/i.test(s));
  assert.equal(updates.length, 3);
  updates.forEach((s) => {
    assert.match(s, /^update public\.hdesk_capstone_gate_items set label = '[^']+'\s+where module_key = 'its-06' and kind = '(lab|check)' and item_key = '[^']+'$/, s);
  });
  const data = fs.readFileSync(path.join(ROOT, 'portal/data.js'), 'utf8');
  ['Lab 8.14 · Guided', 'Lab 8.15 · Practice'].forEach((label) => assert.ok(own.sql.includes(label) && data.includes(label), label));
}

// Module 9's A+ migration (2026-12-30): six rows and three labels, Module 9
// only. It deletes and renames nothing.
function testModuleNineMigration() {
  const own = LATER.find(({ name }) => name.includes('_m09_aplus_'));
  assert.ok(own, 'the Module 9 A+ gate migration');
  assert.deepEqual(laterRows.filter((row) => row.moduleKey === 'its-04').map((row) => [row.kind, row.itemKey, row.stateId]), [
    ...[6, 7, 8, 9].map((n) => ['reading', `its-04-reading-${n}`, 'its-04-readings-v1']),
    ['check', 'aplusSpeedsCheckCompleted', 'its04-page-v1'], ['check', 'aplusWindowsNetCheckCompleted', 'its04-page-v1'],
  ]);
  assert.equal([...own.sql.matchAll(/'its-\d\d'/g)].filter((m) => m[0] !== "'its-04'").length, 0, 'Module 9 only');
  assert.doesNotMatch(own.sql, /\b(delete|drop|truncate|alter|create|begin|commit|rollback)\b/i);
  const updates = own.sql.split(';').map((s) => s.trim()).filter((s) => /^update\b/i.test(s));
  assert.equal(updates.length, 3);
  updates.forEach((s) => {
    assert.match(s, /^update public\.hdesk_capstone_gate_items set label = '[^']+'\s+where module_key = 'its-04' and kind = '(lab|check)' and item_key = '[^']+'$/, s);
  });
  // The lab labels carry the numbers the page shows.
  const data = fs.readFileSync(path.join(ROOT, 'portal/data.js'), 'utf8');
  ['Lab 9.14 · Guided', 'Lab 9.15 · Practice'].forEach((label) => assert.ok(own.sql.includes(label) && data.includes(label), label));
}

// Module 10's A+ migration (2026-12-30): four rows and three labels, Module 10
// only. It deletes and renames nothing.
function testModuleTenMigration() {
  const own = LATER.find(({ name }) => name.includes('_m10_aplus_'));
  assert.ok(own, 'the Module 10 A+ gate migration');
  assert.deepEqual(laterRows.filter((row) => row.moduleKey === 'its-08').map((row) => [row.kind, row.itemKey, row.stateId]), [
    ...[4, 5, 6].map((n) => ['reading', `its-08-reading-${n}`, 'its-08-readings-v1']),
    ['check', 'aplusRemoteCheckCompleted', 'its08-page-v1'],
  ]);
  assert.equal([...own.sql.matchAll(/'its-\d\d'/g)].filter((m) => m[0] !== "'its-08'").length, 0, 'Module 10 only');
  assert.doesNotMatch(own.sql, /\b(delete|drop|truncate|alter|create|begin|commit|rollback)\b/i);
  const updates = own.sql.split(';').map((s) => s.trim()).filter((s) => /^update\b/i.test(s));
  assert.equal(updates.length, 3);
  updates.forEach((s) => {
    assert.match(s, /^update public\.hdesk_capstone_gate_items set label = '[^']+'\s+where module_key = 'its-08' and kind = '(check|lab)' and item_key = '[^']+'$/, s);
  });
  const data = fs.readFileSync(path.join(ROOT, 'portal/data.js'), 'utf8');
  ['Lab 10.10 · Guided', 'Lab 10.11 · Practice'].forEach((label) => assert.ok(own.sql.includes(label) && data.includes(label), label));
  assert.ok(own.sql.includes('A+ check: Ports, power and displays') && pageFile('its-08').includes('A+ Check: Ports, Power and Displays'));
}

// The part and ticket rows (2026-12-30): module, number, kind, lab key, ID,
// what students read, order. A page saves an ID in its attempt's result.parts.
const M12_GATE = LATER.find(({ name }) => name.includes('_m12_aplus_'));
const partRows = [...M12_GATE.sql.matchAll(/\('(its-\d\d)',\s*(\d+),\s*'(part|ticket)',\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*(\d+)\)/g)]
  .map((m) => ({ moduleKey: m[1], number: Number(m[2]), kind: m[3], labKey: m[4], id: m[5], name: m[6], pos: Number(m[7]) }));
// What each lab's page saves as result.parts, as page code.
const SAVED_PARTS = {
  'lab-its-10-priority-queue': '[ITS10_LAB1_LAST_TICKET, ITS10_LAB1_PART_B]',
  'lab-its-10-practice-tickets': 'ITS10_PRACTICE_TICKETS',
  'lab-its-11-handoff-documentation': 'ITS11_LAB1_TICKETS',
  'lab-its-11-practice-tickets': 'ITS11_PRACTICE_TICKETS',
  'lab-its-02-vm-build': "its02LabParts('hd-m02-vm', {})",
  'lab-its-02-vm-snapshot-server': "its02LabParts('hd-m02-server', {})",
  'lab-its-02-device-manager': "its02LabParts('hd-m02', { parts: ['C', 'D'] })",
  'lab-its-02-print-spooler': 'ITS02_PRACTICE_PARTS',
  'lab-its-03-blank-desktop': 'ITS03_LAB1_TICKETS',
  'lab-its-03-practice-tickets': 'ITS03_PRACTICE_TICKETS',
  'lab-its-07-app-cert': 'ITS07_LAB1_TICKETS',
  'lab-its-07-practice-tickets': 'ITS07_PRACTICE_TICKETS',
  'lab-its-05-server-ad': "itsPartIds(ITS05_LAB1_TICKETS, ['D'], ['D'])",
  'lab-its-05-practice-tickets': 'ITS05_PRACTICE_TICKETS',
  'lab-its-06-identity-access': 'ITS06_LAB1_TICKETS',
  'lab-its-06-practice-tickets': 'ITS06_PRACTICE_TICKETS',
  'lab-its-04-connectivity': "itsPartIds(['HD-2360'], ITS04_LAB1_TICKETLESS, ITS04_LAB1_TICKETLESS)",
  'lab-its-04-practice-tickets': 'ITS04_PRACTICE_TICKETS',
  'lab-its-08-unfamiliar-problems': "itsPartIds(ITS08_LAB1_TICKETS, ['C'], ['C'])",
  'lab-its-08-practice-tickets': 'ITS08_PRACTICE_TICKETS',
  'lab-its-09-practice-tickets': 'ITS09_PRACTICE_TICKETS',
};

function testModuleTwelveMigration() {
  assert.equal(partRows.filter((row) => row.kind === 'part').length, 18);
  assert.equal(partRows.filter((row) => row.kind === 'ticket').length, 54);
  assert.equal(new Set(partRows.map((row) => `${row.labKey}:${row.id}`)).size, 72, 'no row twice');
  assert.equal(new Set(partRows.map((row) => `${row.moduleKey}:${row.pos}`)).size, 72, 'every row has its own place');
  const labs = seededLabs();
  partRows.forEach((row) => {
    assert.ok(labs.some((lab) => lab.moduleKey === row.moduleKey && lab.labKey === row.labKey), `${row.labKey} is a lab row of ${row.moduleKey}`);
    assert.equal(HD.modules[row.moduleKey].number, row.number, `${row.moduleKey} is Module ${row.number}`);
    assert.ok(row.kind === 'part' || row.name.includes(`(${row.id.replace('-v2', '')})`), `${row.id} is named in its label`);
  });
  assert.deepEqual(laterRows.filter((row) => row.file === M12_GATE.name).map((row) => [row.kind, row.itemKey, row.stateId]),
    [['reading', 'its-02-reading-1b', 'its-02-readings-v1']]);
  // It changes the kind rule and the list function, and removes nothing.
  assert.deepEqual(M12_GATE.sql.match(/\bdrop\b[^;]*/gi), ['drop constraint if exists hdesk_capstone_gate_items_kind_check']);
  assert.doesNotMatch(M12_GATE.sql, /\b(truncate|commit|rollback)\b|\bdelete from\b|\bupdate public\./i);
  // Every ID must be one its page saves, or a student could never finish it.
  partRows.forEach((row) => {
    assert.ok(pageFile(row.moduleKey).includes(`'${row.labKey}'`), `${row.moduleKey}: the page saves ${row.labKey}`);
    assert.ok(run(SAVED_PARTS[row.labKey]).includes(row.id), `${row.labKey}: the page saves ${row.id}`);
  });
}

function testReadingsOnEveryPage() {
  const seeded = seededReadings();
  assert.deepEqual(Object.keys(seeded).sort(), ['its-01', 'its-02', 'its-03', 'its-04', 'its-05', 'its-06', 'its-07', 'its-08', 'its-09', 'its-10', 'its-11']);
  assert.equal(Object.values(seeded).flat().length, 93);
  const byNumber = (a, b) => parseFloat(a) - parseFloat(b) || a.localeCompare(b);
  Object.entries(seeded).forEach(([moduleKey, numbers]) => {
    const source = pageFile(moduleKey);
    // Every reading heading on the page is an item, and every item has a heading.
    const headings = [...source.matchAll(/\bh:\s*['"`]Reading (\d+[a-z]?)(?![A-Za-z0-9])/g)].map((m) => m[1]);
    // A second reading of one lesson is named in headingReadings, not headed
    // "Reading N" (Module 4's 1b).
    headings.push(...[...source.matchAll(/headingReadings:\s*\{\s*'(\d+[a-z])'/g)].map((m) => m[1]));
    // Modules 2, 4, 5, 6, 7, 9, 10 and 11 file a later reading in an earlier lesson: compare by
    // number (Module 4 has a Reading 2b, which stays after 2).
    const sorted = ['its-02', 'its-03', 'its-04', 'its-05', 'its-07', 'its-08', 'its-09', 'its-10'].includes(moduleKey);
    assert.deepEqual([...new Set(sorted ? headings.sort(byNumber) : headings)], sorted ? [...numbers].sort(byNumber) : numbers, `${moduleKey}: the page's reading headings match the gate`);
    // The page registers the shared control (a heading with no control gates nothing).
    assert.ok(/itsReadingsRegister\(\s*['"]its-\d\d['"]/.test(source) || /itsBlocksWithReadings|itsReadingControlHtml/.test(source), `${moduleKey}: has Mark as done`);
    assert.ok(source.includes(`'${moduleKey}'`), `${moduleKey}: the page names its own key`);
  });
}

function testChecksAreWhatPagesSave() {
  const checks = seededChecks();
  assert.equal(checks.length, 38);
  checks.forEach(({ moduleKey, stateId, flag }) => {
    const source = pageFile(moduleKey);
    assert.ok(source.includes(`'${stateId}'`) || source.includes(`"${stateId}"`), `${moduleKey}: the page's state id is ${stateId}`);
    assert.ok(new RegExp(`\\b${flag}\\b`).test(source), `${moduleKey}: the page sets ${flag}`);
  });
}

function testLabsAreSaveTargets() {
  const labs = seededLabs();
  assert.equal(labs.length, 24);
  const catalogue = run('LABS').map((lab) => [lab.key, lab.module, lab.retired === true]);
  labs.forEach(({ moduleKey, labKey }) => {
    assert.ok(pageFile(moduleKey).includes(`'${labKey}'`), `${moduleKey}: the page saves ${labKey}`);
    const record = catalogue.find((entry) => entry[0] === labKey);
    assert.ok(record && record[1] === moduleKey && !record[2], `${labKey} is a live lab of ${moduleKey}`);
  });
  assert.ok(!labs.some((lab) => lab.labKey === 'lab-its-01-lms-validation'), 'the retired lab is not an item');
  // Every live lab of Modules 1 to 11 except the Prove Its is an item: a lab added later must be a decision.
  const itemKeys = new Set(labs.map((lab) => lab.labKey));
  catalogue.filter(([key, module, retired]) => /^its-(0[1-9]|1[01])$/.test(module) && !retired && !key.endsWith('-prove-it'))
    .forEach(([key]) => assert.ok(itemKeys.has(key), `${key} is in the gate`));
  // Each Prove It is the module's lab with the official grade.
  const proveBlock = MIGRATION.slice(MIGRATION.indexOf('-- 11 Prove Its'));
  const proveModules = [...proveBlock.matchAll(/\('(its-\d\d)', \d+\)/g)].map((m) => m[1]);
  assert.equal(proveModules.length, 11);
  proveModules.forEach((moduleKey) => assert.ok(catalogue.some(([key, module]) => key === `lab-${moduleKey}-prove-it` && module === moduleKey), `lab-${moduleKey}-prove-it exists`));
}

// Lock pages (2026-12-20): Modules 2 to 11 say nothing about the capstone; the
// capstone's own lock page names its rule (every part of Modules 1 to 11).
function testLockPages() {
  const page = (moduleKey, user = hdUser({ loaded: true, items: [item()] })) => text(run('viewNoAccess')(user, HD, 'module_locked', moduleKey));
  const two = page('its-10');
  assert.match(two, /Submit the Previous Module First/);
  assert.match(two, /once you submit the Prove It for the one before it\./);
  assert.doesNotMatch(two, /capstone/i, 'Module 2 lock page: no capstone sentence');
  assert.doesNotMatch(page('its-09'), /capstone/i, 'Module 11 lock page: no capstone sentence');
  const twelve = page('its-12');
  assert.match(twelve, /Finish Modules 1 to 11 First/);
  assert.match(twelve, /open the capstone once every part of Modules 1 to 11 is complete: lessons, checks, guided labs, practice labs, and Prove Its\./);
  assert.doesNotMatch(twelve, /Submit the Previous Module First|after every module is approved/);
  // A returned module still wins: the student is told what to resubmit.
  const lab = run('moduleRequiredLabKeys')(HD, 'its-10', hdUser())[0];
  const returned = { completedAt: '2026-12-13T10:00:00Z', reviewedAt: '2026-12-13T11:00:00Z', redoRequested: true, supersededAt: null };
  const back = page('its-12', hdUser({ loaded: true, items: [item()] }, { latestLabAttemptByKey: { [lab]: returned } }));
  assert.match(back, /Resubmit First/);
  // SOC keeps its own wording and is never treated as the Help Desk capstone.
  const soc = program('soc-analyst');
  assert.match(text(run('viewNoAccess')(hdUser(), soc, 'module_locked', 'soc-12')), /Complete the Previous Module First/);
}

// The alert (2026-12-30): opening the locked capstone from the program card or
// "Your Modules", and the same list on the lock page.
function testAlert() {
  const items = [item()];
  const left = hdUser({ loaded: true, items }, { remoteVerifiedModuleProgress: everyHdModuleVerified() });
  const failed = hdUser({ loaded: false, items: [] });
  const open = hdUser({ loaded: true, items: [] });
  const staff = [hdUser({ loaded: true, items }, { isAdmin: true }), hdUser({ loaded: true, items }, { isInstructor: true })];
  const capstone = HD.modules['its-12'];
  const applies = run('capstoneAlertApplies');
  assert.equal(applies(left, 'it-support', capstone), true);
  assert.equal(applies(failed, 'it-support', capstone), true, 'a failed read stays locked and says so');
  assert.equal(applies(open, 'it-support', capstone), false);
  staff.forEach((user) => assert.equal(applies(user, 'it-support', capstone), false, 'never for staff'));
  assert.equal(applies(left, 'it-support', HD.modules['its-10']), false, 'only the capstone');
  assert.equal(applies(left, 'soc-analyst', program('soc-analyst').modules['soc-12']), false, 'never on SOC');

  // The card and the module list carry the trigger; an open gate links instead.
  assert.match(cardFor(left), /<button type="button" data-capstone-alert aria-haspopup="dialog"/);
  assert.doesNotMatch(cardFor(open), /data-capstone-alert/);
  const list = (user) => run("HdeskLearn.get('its-10')").moduleList(user, HD);
  assert.match(list(left), /<button type="button" class="hdl-mod" data-capstone-alert aria-haspopup="dialog" aria-describedby="its10-tasks-its-12">/);
  assert.doesNotMatch(list(open), /data-capstone-alert/);
  assert.match(list(open), /<a class="hdl-mod[^"]*" href="#\/program\/it-support\/module\/12"/);
  staff.forEach((user) => assert.doesNotMatch(list(user), /data-capstone-alert/));

  // A module the student can't open yet is listed without a link, and the list says why.
  const early = run('capstoneGateLeftHtml')(hdUser({ loaded: true, items: [item(), item({ module_number: 1, item_key: 'its-01-reading-1', link: '#/program/it-support/module/1' })] }));
  assert.match(early, /<a href="#\/program\/it-support\/module\/1"/);
  assert.doesNotMatch(early, /module\/4"/);
  assert.match(text(early), /Module 4 · Lesson/);
  assert.match(text(early), /A module without links is still locked/);
  assert.doesNotMatch(run('capstoneGateLeftHtml')(left), /without links/);

  // A direct link or the breadcrumb lands on the lock page, which lists the same items.
  const lockPage = (user) => run('viewNoAccess')(user, HD, 'module_locked', 'its-12');
  assert.match(lockPage(left), /<a href="#\/program\/it-support\/module\/4"[^>]*>Module 4 · Lesson/);
  assert.match(text(lockPage(failed)), /could not check what is left/i);
  staff.forEach((user) => assert.doesNotMatch(lockPage(user), /data-capstone-gate/));

  // The dialog: every item with its link, or that the list could not be read.
  const realDocument = ctx.document;
  const opened = [];
  ctx.document = {
    getElementById: () => null,
    createElement: () => ({ addEventListener() {}, remove() {}, querySelector: () => ({ focus() {} }) }),
    body: { appendChild: (el) => opened.push(el) },
  };
  run('MntModal.open = () => ({ close() {} })');
  try {
    run('showCapstoneGateAlert')(left);
    run('showCapstoneGateAlert')(failed);

    // Closing it returns focus: to the card's button, or to "Your Modules" when that list is shut.
    const focused = [];
    run('window.removeEventListener = window.removeEventListener || (() => {})');
    const control = (name, panel) => ({ isConnected: true, focus: () => focused.push(name), closest: () => panel });
    let click;
    ctx.document.createElement = () => ({ addEventListener: (type, fn) => { click = fn; }, remove() {}, querySelector: () => ({ focus() {} }) });
    ctx.document.querySelector = (selector) => (selector === '[data-menu-toggle][aria-controls="its10-modlist"]' ? control('Your Modules') : null);
    [control('card', null), control('list item', { id: 'its10-modlist' })].forEach((trigger) => {
      run('showCapstoneGateAlert')(left, trigger);
      click({ target: { closest: () => true } });
    });
    assert.deepEqual(focused, ['card', 'Your Modules']);
  } finally { ctx.document = realDocument; }
  assert.match(opened[0].innerHTML, /role="dialog" aria-modal="true"/);
  assert.match(text(opened[0].innerHTML), /Finish Modules 1 to 11 First/);
  assert.match(opened[0].innerHTML, /class="mnt-marked-lab-dialog bg-white /, 'the alert has its own panel, so the page behind never shows through');
  assert.match(opened[0].innerHTML, /<a href="#\/program\/it-support\/module\/4"/);
  assert.match(text(opened[1].innerHTML), /could not check what is left/i);
}

const tests = [testAlert, testAccess, testUnlockOnSubmit, testReturnedLocksOnlyLaterModules, testReturnedLockMessages, testSocUnchanged, testLockPages, testLockedCard, testLockedCardFailsClosed, testReadyCard, testFetchReadsTheList, testAdminPanel,
  testReadingsOnEveryPage, testChecksAreWhatPagesSave, testLabsAreSaveTargets, testModuleOneMigration, testModuleFiveMigration, testModuleTwoMigration, testModuleThreeMigration, testModuleFourMigration, testModuleSixMigration, testModuleSevenMigration, testModuleEightMigration, testModuleNineMigration, testModuleTenMigration, testModuleElevenMigration, testModuleTwelveMigration];
(async () => {
  for (const test of tests) {
    await test();
    console.log(`ok   ${test.name}`);
  }
  console.log(`hdesk-capstone-gate: all ${tests.length} passed`);
})().catch((err) => { console.error(err); process.exit(1); });
