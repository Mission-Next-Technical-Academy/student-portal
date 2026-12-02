// Runs once before every `npx playwright test -c playwright.e2e.config.js`.
// Makes sure the saved Student, Instructor and Admin sessions are signed in on hosted staging:
//   - state file exists and the portal opens signed in -> reuse it, no sign-in
//   - state file missing or expired                    -> sign in once, save a new file
// At most ONE sign-in per role per run. Logs show only the role and the outcome:
// never tokens, usernames or passwords. Staging only (staging.js refuses any other URL).
//
// Why no "sign out the old session first": signing out needs a valid session. An expired
// state file has none. The idle sweep (60 minutes) already closed the server side.
const fs = require('fs');
const { chromium } = require('@playwright/test');
const { STAGING_URL } = require('./staging');
const { saveAuthState, writeStateFromPage, isSessionCapError, STATE_FILES, ROLE_NAMES } = require('./auth');

// Admin is here for the Help Desk reset step (tests/e2e/hdesk/reset.setup.js, 2026-12-02).
const ROLES = ROLE_NAMES;

function log(role, message) {
  console.log(`[e2e-auth] ${role}: ${message}`);
}

// Opens the portal with the saved state. Returns true only if it shows signed in.
// When it does, writes back any tokens the portal renewed on load.
async function reuseSavedSession(role, browser) {
  const file = STATE_FILES[role];
  let saved;
  try {
    saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (_) {
    return false;
  }
  const { sessionStorage: items = {}, ...storageState } = saved;
  const context = await browser.newContext({ baseURL: STAGING_URL, storageState });
  try {
    // Same restore as the fixtures: runs before the portal's own scripts on every load.
    await context.addInitScript((entries) => {
      for (const [key, value] of Object.entries(entries)) {
        if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, value);
      }
    }, items);
    const page = await context.newPage();
    await page.goto('./');
    // Signed in = "Sign Out" shows. Signed out = the sign-in form shows.
    // A timeout counts as "not verified", so the caller signs in once.
    const outcome = await Promise.race([
      page.getByText('Sign Out').first().waitFor({ state: 'visible', timeout: 30000 }).then(() => 'in'),
      page.getByLabel('Password', { exact: true }).waitFor({ state: 'visible', timeout: 30000 }).then(() => 'out')
    ]).catch(() => 'unknown');
    if (outcome !== 'in') return false;
    await writeStateFromPage(role, context, page);
    return true;
  } finally {
    await context.close();
  }
}

module.exports = async function globalSetup() {
  const browser = await chromium.launch();
  const needSignIn = [];
  try {
    for (const role of ROLES) {
      if (!fs.existsSync(STATE_FILES[role])) {
        log(role, 'no saved session file');
        needSignIn.push(role);
      } else if (await reuseSavedSession(role, browser)) {
        log(role, 'reusing saved session (no sign-in)');
      } else {
        log(role, 'saved session is expired; it cannot be signed out without a valid session');
        needSignIn.push(role);
      }
    }
  } finally {
    await browser.close();
  }

  for (const role of needSignIn) {
    log(role, 'signing in once');
    try {
      await saveAuthState(role);
    } catch (err) {
      if (isSessionCapError(err)) {
        throw new Error(
          `E2E setup stopped: the ${role} test account is at its open-session limit ` +
          '("Maximum active sessions"). Sign that account out by hand in the staging ' +
          'portal (or wait about an hour for the idle sweep), then run the tests again. ' +
          'The setup did not retry.'
        );
      }
      throw err;
    }
    log(role, 'signed in and saved a new session');
  }
};
