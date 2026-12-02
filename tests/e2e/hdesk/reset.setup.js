// Help Desk journey step 0 (added 2026-12-02): erase the synthetic Help Desk student's
// progress so every journey run starts from Module 1 with no attempts.
//
// Why: lab_attempts rows are append-only, so a second run would find Module 1 already
// submitted and approved. The only allowed way to clear them is the admin "Reset Progress"
// on an account an admin has flagged as a test account (CLAUDE.md, State & Grading Logic).
// The SQL (admin_reset_test_progress) refuses anything else; this file also checks first.
//
// It drives the portal's own admin UI, so the same code path deletes the attempts and the
// uploaded evidence files. The student's browser-held progress clears on its next load.
const { test, expect } = require('../helpers/fixtures');
const { loadLogins } = require('../helpers/staging');

test.describe.configure({ mode: 'serial' });

test('erase all progress of the synthetic Help Desk test student', async ({ adminPage: page }) => {
  // Loading the full roster and running the reset can take longer than the 30s default.
  test.setTimeout(120000);
  // The portal's student id is the sign-in username (for example 9900000022-HDESK).
  const studentId = (loadLogins().STAGING_STUDENT_EMAIL || '').trim();
  expect(studentId, 'STAGING_STUDENT_EMAIL must be a Help Desk student id ending in -HDESK')
    .toMatch(/^\d+-HDESK$/);

  // The "Test account" checkbox and "Reset Progress" button are only on the All Students
  // roster table (#/admin). The track page (#/admin/track/HDESK) shows cards without them.
  await page.goto('./#/admin');
  const testAccountBox = page.getByLabel(`Test account: ${studentId}`, { exact: true });
  await expect(testAccountBox).toBeVisible({ timeout: 60000 });

  // Never reset an account an admin has not flagged. Stop instead of ticking it here.
  if (!(await testAccountBox.isChecked())) {
    throw new Error(
      `Reset stopped: ${studentId} is not marked "Test account" on staging. ` +
      'An admin must tick it on the staging roster first. This test does not tick it.'
    );
  }

  const row = page.getByRole('row').filter({ has: testAccountBox });
  await row.getByRole('button', { name: 'Reset Progress', exact: true }).click();

  const dialog = page.getByRole('dialog', { name: 'Reset test account progress' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(studentId, { exact: true })).toBeVisible();
  await dialog.getByRole('radio', { name: /Erase all progress/ }).check();
  await dialog.getByLabel('Type RESET to confirm').fill('RESET');
  await dialog.getByRole('button', { name: 'Erase all progress', exact: true }).click();

  // Success closes the dialog. On failure it stays open with the error text.
  await expect(dialog).toBeHidden({ timeout: 60000 });
  // Then the roster redraws and shows the summary ("Erased ..." or "There was no saved
  // progress to erase."). A partial evidence-file failure is reported in the same line.
  const summary = page.getByText(/Erased .*\.|There was no saved progress to erase\./);
  await expect(summary).toBeVisible({ timeout: 30000 });
  await expect(summary).not.toContainText('Could not delete');
});
