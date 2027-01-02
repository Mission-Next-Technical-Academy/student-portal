// Generate Diploma: an admin-flagged test account gets a watermarked TEST
// PREVIEW, and a real diploma never carries the watermark. The portal runs in
// tests/portal-vm.js. Synthetic data only.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
const build = run('buildDiplomaCertificateHtml');
const base = { fullName: 'Test Account', diplomaTitle: 'Mission Next: IT Help Desk & Career Accelerator', awardedLine: 'Awarded this 6th day of December, 2026', studentId: '9900100001-HDESK' };

function testRealDiplomaHasNoWatermark() {
  const html = build(base);
  assert.ok(!html.includes('data-diploma-test-preview'), 'no watermark by default');
  assert.ok(!html.includes('NOT A VALID DIPLOMA'));
  assert.ok(html.includes('Mission Next: IT Help Desk &amp; Career Accelerator') || html.includes('Mission Next: IT Help Desk & Career Accelerator'));
}

function testTestPreviewIsWatermarked() {
  const html = build({ ...base, testPreview: true });
  assert.ok(html.includes('data-diploma-test-preview'), 'watermark element present');
  assert.ok(html.includes('TEST PREVIEW · NOT A VALID DIPLOMA'), 'watermark wording');
  // The watermark sits inside the certificate, so it prints with it.
  assert.ok(html.indexOf('data-diploma-test-preview') > html.indexOf('id="diploma-certificate"'), 'inside the certificate');
}

function testHelpDeskTitle() {
  assert.equal(run('DIPLOMA_TITLES_BY_TRACK.HDESK'), 'Mission Next: IT Help Desk & Career Accelerator');
}

// The list: eligible students plus every flagged test account, complete or not.
function testOptionsListTestAccounts() {
  const options = run('diplomaStudentOptionsHtml');
  const rows = [
    { student_id: '9900100001-HDESK', track_code: 'HDESK', program_slug: 'it-support', enrolled: true, program_requirements_complete: true, is_test_account: false },
    { student_id: '9900100002-HDESK', track_code: 'HDESK', program_slug: 'it-support', enrolled: true, program_requirements_complete: false, is_test_account: true },
    { student_id: '9900100003-HDESK', track_code: 'HDESK', program_slug: 'it-support', enrolled: true, program_requirements_complete: false, is_test_account: false },
  ];
  const html = options(rows);
  assert.ok(html.includes('value="9900100001-HDESK"'), 'an eligible student is listed');
  assert.ok(html.includes('value="9900100002-HDESK"'), 'an incomplete test account is listed');
  assert.ok(!html.includes('value="9900100003-HDESK"'), 'an incomplete real student is not');
  assert.match(html, /9900100002-HDESK[^<]*test preview/, 'the test account is labeled');
  assert.ok(!/9900100001-HDESK[^<]*test preview/.test(html), 'the real student is not');
}

// The fresh flag read: true/false when read, null (generate nothing) otherwise.
async function testFreshFlagRead() {
  const read = run('readTestAccountFlag');
  const answer = (response) => { ctx.supabaseResponder = (call) => { lastCall = call; return typeof response === 'function' ? response() : response; }; };
  let lastCall = null;
  answer({ data: { student_id: 'x', is_test_account: true }, error: null });
  assert.equal(await read('9900100002-HDESK'), true);
  assert.equal(lastCall.table, 'students');
  assert.equal(lastCall.op, 'select', 'a read, never a write');
  assert.equal(lastCall.filters.student_id, '9900100002-HDESK');
  answer({ data: { student_id: 'x', is_test_account: false }, error: null });
  assert.equal(await read('9900100001-HDESK'), false);
  answer({ data: null, error: { message: 'permission denied' } });
  assert.equal(await read('9900100001-HDESK'), null, 'a failed read is unknown');
  answer({ data: null, error: null });
  assert.equal(await read('9900100001-HDESK'), null, 'no row is unknown');
  answer(() => { throw new Error('network'); });
  assert.equal(await read('9900100001-HDESK'), null, 'a thrown read is unknown');
  answer({ data: null, error: { message: 'column students.is_test_account does not exist' } });
  assert.equal(await read('9900100001-HDESK'), false, 'no test-account column means no test accounts');
  ctx.supabaseResponder = () => ({ data: null, error: null });
}

function testPlaceholderName() {
  assert.equal(run('DIPLOMA_TEST_PREVIEW_NAME'), 'Test Student');
}

// Exercise the real diploma and roster event handlers with controlled RPCs.
function diplomaView() {
  const local = loadPortal();
  const row = { student_id: base.studentId, track_code: 'HDESK', enrolled: true, program_requirements_complete: true, is_test_account: false };
  const other = { ...row, student_id: '9900100002-HDESK' };
  const opened = [];
  local.accountNameText = () => 'Test Account';
  local.openDiplomaCertificate = (args) => opened.push(args);
  local.confirm = (message) => {
    assert.match(message, /as a test account/);
    return true;
  };
  local.CSS = { escape: (value) => value };

  function mount() {
    let click;
    const button = { isConnected: true, disabled: false, addEventListener(_type, fn) { click = fn; } };
    const select = { value: row.student_id, options: [row, other].map((r) => ({ value: r.student_id })) };
    const status = { textContent: '' };
    const changeHandlers = [];
    const table = {
      addEventListener(type, fn) { if (type === 'change') changeHandlers.push(fn); },
      querySelector() { return null; },
    };
    const elements = { 'diploma-student-select': select, 'admin-generate-diploma-status': status, 'admin-table-body': table };
    local.document = {
      querySelector: (selector) => selector === '[data-action="admin-generate-diploma-submit"]' ? button : null,
      querySelectorAll: () => [],
      getElementById: (id) => elements[id] || null,
    };
    local.wireAdmin([row, other]);

    function edit(studentId, checked) {
      const target = {
        checked,
        getAttribute: () => studentId,
        closest(selector) { return selector === '[data-admin-test-account]' ? this : null; },
      };
      return Promise.all(changeHandlers.map((fn) => fn({ target })));
    }
    return { click, button, status, edit };
  }
  return { local, row, other, opened, mount };
}

function flagReadResult(isTestAccount) {
  return { data: { is_test_account: isTestAccount }, error: null };
}

async function testDelayedLookupDoesNotUseClosedViewOrOverwriteRoster() {
  async function scenario({ disconnected, updateRoster }) {
    const { local, row, opened, mount } = diplomaView();
    const view = mount();
    const read = Promise.withResolvers();
    local.supabaseResponder = () => read.promise;
    const pending = view.click();
    assert.equal(view.button.disabled, true);
    if (updateRoster) row.is_test_account = true;
    if (disconnected) view.button.isConnected = false;
    read.resolve(flagReadResult(false));
    await pending;
    return { row, certificate: opened[0], button: view.button };
  }

  const closed = await scenario({ disconnected: true });
  assert.equal(closed.certificate, undefined, 'a closed admin view cannot open a diploma');
  const concurrentEdit = await scenario({ updateRoster: true });
  assert.equal(concurrentEdit.row.is_test_account, true, 'a newer roster edit survives the old read');
  assert.equal(concurrentEdit.certificate, undefined, 'an account changed during the read must be checked again');
  assert.equal(concurrentEdit.button.disabled, false, 'the active view can submit again');
  const normal = await scenario({});
  assert.equal(normal.certificate.testPreview, false, 'an unchanged view still generates the diploma');
}

async function testPendingEditPreventsLookupAfterRerender() {
  const { local, row, opened, mount } = diplomaView();
  const write = Promise.withResolvers();
  const editView = mount();
  local.supabaseRpcResponder = () => write.promise;
  local.supabaseResponder = () => flagReadResult(row.is_test_account);
  const edit = editView.edit(row.student_id, true);
  editView.button.isConnected = false;
  const diploma = mount();
  await diploma.click();
  assert.equal(local.supabaseCalls.filter((call) => call.table === 'students').length, 0, 'wait for the pending edit before reading the flag');
  assert.match(diploma.status.textContent, /wait/i);
  assert.equal(opened.length, 0);

  write.resolve({ error: null });
  await edit;
  await diploma.click();
  assert.equal(opened.length, 1);
  assert.equal(opened[0].testPreview, true, 'retry opens a watermarked preview');
}

async function testEditDuringLookupInvalidatesRead() {
  for (const editFinishesFirst of [false, true]) {
    const { local, row, opened, mount } = diplomaView();
    const diploma = mount();
    const read = Promise.withResolvers();
    const write = Promise.withResolvers();
    local.supabaseResponder = () => read.promise;
    local.supabaseRpcResponder = () => write.promise;
    const lookup = diploma.click();
    const edit = diploma.edit(row.student_id, true);
    if (editFinishesFirst) {
      write.resolve({ error: { message: 'Save failed' } });
      await edit;
    }
    assert.equal(row.is_test_account, false, 'the roster has not changed');
    read.resolve(flagReadResult(false));
    await lookup;
    assert.equal(opened.length, 0, 'discard a read that overlapped the edit');
    assert.equal(diploma.button.disabled, false, 'the active view can submit again');

    write.resolve({ error: null });
    await edit;
    local.supabaseResponder = () => flagReadResult(row.is_test_account);
    await diploma.click();
    assert.equal(opened[0].testPreview, !editFinishesFirst, 'retry uses the latest flag after the edit settles');
  }
}

async function testUnrelatedEditDoesNotBlockDiploma() {
  const { local, other, opened, mount } = diplomaView();
  const diploma = mount();
  const write = Promise.withResolvers();
  local.supabaseRpcResponder = () => write.promise;
  local.supabaseResponder = () => flagReadResult(false);
  const edit = diploma.edit(other.student_id, true);
  await diploma.click();
  assert.equal(opened[0].testPreview, false);
  write.resolve({ error: null });
  await edit;
}

(async () => {
  const tests = [
    testRealDiplomaHasNoWatermark, testTestPreviewIsWatermarked, testHelpDeskTitle,
    testOptionsListTestAccounts, testFreshFlagRead, testPlaceholderName,
    testDelayedLookupDoesNotUseClosedViewOrOverwriteRoster, testPendingEditPreventsLookupAfterRerender,
    testEditDuringLookupInvalidatesRead, testUnrelatedEditDoesNotBlockDiploma,
  ];
  for (const t of tests) { await t(); console.log(`ok   ${t.name}`); }
  console.log(`diploma-test-preview: all ${tests.length} passed`);
})().catch((err) => { console.error(err); process.exit(1); });
