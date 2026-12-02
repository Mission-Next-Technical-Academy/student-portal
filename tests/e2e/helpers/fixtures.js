// Playwright fixtures that open pages already signed in to staging.
// Needs the state files from `node tests/e2e/helpers/auth.js`.
const fs = require('fs');
const base = require('@playwright/test');
const { STATE_FILES } = require('./auth');

function signedInPage(role) {
  return async ({ browser }, use) => {
    const file = STATE_FILES[role];
    if (!fs.existsSync(file)) {
      throw new Error(`Missing ${file}. Run: node tests/e2e/helpers/auth.js ${role}`);
    }
    const { sessionStorage: items = {}, ...storageState } = JSON.parse(fs.readFileSync(file, 'utf8'));
    const context = await browser.newContext({ storageState });
    // Runs before the portal's own scripts on every page load in this context.
    await context.addInitScript((entries) => {
      for (const [key, value] of Object.entries(entries)) {
        if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, value);
      }
    }, items);
    const page = await context.newPage();
    await use(page);
    // No Sign Out here: it would end the session the state file still holds.
    await context.close();
  };
}

exports.test = base.test.extend({
  studentPage: signedInPage('student'),
  instructorPage: signedInPage('instructor'),
  // Admin: only for tests/e2e/hdesk/reset.setup.js (resetting the synthetic test student).
  adminPage: signedInPage('admin')
});
exports.expect = base.expect;
