// Help Desk E2E fast-forward (added 2026-12-02): before one module's journey runs alone, mark
// the modules before it complete as the admin, through the portal's own "Mark complete
// (override)" button. That button calls public.admin_set_module_override(); nothing here
// writes module_progress or calls SQL.
//
// The project that runs this file sets metadata.unlockBefore to the module number (2 to 12).
// The modules are unlocked in course order, 1 to NN-1. The reset (reset.setup.js) deletes the
// student's module_progress rows, so a later Module 1 run starts locked and empty again.
//
// Module number -> module key. Never build a key from the number.
const { test, expect } = require('../helpers/fixtures');
const { loadLogins } = require('../helpers/staging');

test.describe.configure({ mode: 'serial' });

const MODULES = [
  { number: 1, key: 'its-01', title: 'IT Support Fundamentals & Service Desk Operations' },
  { number: 2, key: 'its-10', title: 'Ticketing, Service Management & SLAs' },
  { number: 3, key: 'its-11', title: 'Customer Service, Documentation & Escalation' },
  { number: 4, key: 'its-02', title: 'Building Your Lab Environment & Supporting Hardware, Devices & Peripherals' },
  { number: 5, key: 'its-03', title: 'Windows Operating System Support' },
  { number: 6, key: 'its-07', title: 'Software, Applications & Endpoint Management' },
  { number: 7, key: 'its-05', title: 'Windows Server & Active Directory Administration' },
  { number: 8, key: 'its-06', title: 'Identity, Accounts & Access Management' },
  { number: 9, key: 'its-04', title: 'Networking Fundamentals for Support' },
  { number: 10, key: 'its-08', title: 'Troubleshooting Methodology & Diagnostics' },
  { number: 11, key: 'its-09', title: 'Security Fundamentals for IT Support' },
  { number: 12, key: 'its-12', title: 'IT Support Capstone' }
];

test('admin unlocks the modules before this one for the synthetic Help Desk test student', async ({ adminPage: page }) => {
  const before = Number(test.info().project.metadata.unlockBefore);
  expect(before, 'project metadata.unlockBefore must be a module number from 2 to 12').toBeGreaterThanOrEqual(2);
  test.setTimeout(180000);
  const studentId = (loadLogins().STAGING_STUDENT_EMAIL || '').trim();
  expect(studentId).toMatch(/^\d+-HDESK$/);

  // The portal asks "Mark ... complete?" with a browser confirm box.
  page.on('dialog', (dialog) => dialog.accept());

  await page.goto('./#/admin/track/HDESK');
  const card = page.getByRole('article').filter({ hasText: studentId });
  await expect(card).toBeVisible({ timeout: 60000 });
  await card.getByRole('button', { name: /View details/ }).click();

  for (const mod of MODULES.filter((m) => m.number < before)) {
    // The table redraws after each override, so find the row again every time.
    const row = card.getByRole('row').filter({ hasText: mod.title });
    await expect(row, `Module ${mod.number} must have a row in the admin module table`).toBeVisible({ timeout: 30000 });
    await row.getByRole('button', { name: 'Mark complete (override)' }).click();
    await expect(
      card.getByRole('row').filter({ hasText: mod.title }).getByRole('button', { name: 'Remove override' })
    ).toBeVisible({ timeout: 30000 });
  }
});
