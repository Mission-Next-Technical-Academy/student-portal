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

const tests = [testRealDiplomaHasNoWatermark, testTestPreviewIsWatermarked, testHelpDeskTitle];
for (const t of tests) { t(); console.log(`ok   ${t.name}`); }
console.log(`diploma-test-preview: all ${tests.length} passed`);
