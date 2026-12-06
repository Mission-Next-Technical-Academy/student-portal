// Generate Diploma: an admin-flagged test account gets a watermarked TEST
// PREVIEW, and a real diploma never carries the watermark. The portal runs in
// tests/portal-vm.js. Synthetic data only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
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

// Exercise the real event handler with a delayed lookup, so changes during
// the request are observable without any real accounts or database writes.
async function testDelayedLookupDoesNotUseClosedViewOrOverwriteRoster() {
  const source = fs.readFileSync(path.join(__dirname, '../portal/app.js'), 'utf8');
  const start = source.indexOf('  const generateDiplomaSubmitBtn =');
  const end = source.indexOf('  /* "Generate New User"', start);
  assert.ok(start !== -1 && end > start, 'diploma handler found');

  async function scenario({ disconnected, updateRoster }) {
    const local = loadPortal();
    const row = { student_id: 'test-id', track_code: 'HDESK', enrolled: true, program_requirements_complete: true, is_test_account: false };
    let resolveRead, click, opened;
    const button = { isConnected: true, disabled: false, addEventListener(_type, fn) { click = fn; } };
    const select = { value: row.student_id };
    const status = { textContent: '' };
    local.document = {
      querySelector: () => button,
      getElementById: (id) => id === 'diploma-student-select' ? select : status,
    };
    local.dashboardRows = [row];
    local.readTestAccountFlag = () => new Promise((resolve) => { resolveRead = resolve; });
    local.accountNameText = () => 'Test Account';
    local.openDiplomaCertificate = (args) => { opened = args; };
    vm.runInContext(source.slice(start, end), local);
    const pending = click();
    assert.equal(button.disabled, true);
    if (updateRoster) row.is_test_account = true;
    if (disconnected) button.isConnected = false;
    resolveRead(false);
    await pending;
    return { row, opened, button };
  }

  const closed = await scenario({ disconnected: true });
  assert.equal(closed.opened, undefined, 'a closed admin view cannot open a diploma');
  const concurrentEdit = await scenario({ updateRoster: true });
  assert.equal(concurrentEdit.row.is_test_account, true, 'a newer roster edit survives the old read');
  assert.equal(concurrentEdit.opened, undefined, 'an account changed during the read must be checked again');
  assert.equal(concurrentEdit.button.disabled, false, 'the active view can submit again');
  const normal = await scenario({});
  assert.equal(normal.opened.testPreview, false, 'an unchanged view still generates the diploma');
}

(async () => {
  const tests = [testRealDiplomaHasNoWatermark, testTestPreviewIsWatermarked, testHelpDeskTitle, testOptionsListTestAccounts, testFreshFlagRead, testPlaceholderName, testDelayedLookupDoesNotUseClosedViewOrOverwriteRoster];
  for (const t of tests) { await t(); console.log(`ok   ${t.name}`); }
  console.log(`diploma-test-preview: all ${tests.length} passed`);
})().catch((err) => { console.error(err); process.exit(1); });
