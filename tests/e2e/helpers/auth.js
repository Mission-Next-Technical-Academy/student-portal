// Signs in to hosted staging as a synthetic Student, Instructor or Admin and saves the
// browser storage state, so tests can start already signed in:
//   const { test, expect } = require('./helpers/fixtures');   // gives studentPage / instructorPage / adminPage
//
// The admin session is used only by tests/e2e/hdesk/reset.setup.js, to erase the synthetic
// Help Desk student's progress before each Help Desk journey run (added 2026-12-02).
//
// The portal keeps its Supabase session in sessionStorage only (no cookies, no auth key
// in localStorage), and sessionStorage is per tab. Playwright's own storageState cannot
// carry it, so the state file also holds a "sessionStorage" map that fixtures.js puts
// back into every new page.
//
// Run once (or when a state expires):
//   node tests/e2e/helpers/auth.js            # every role
//   node tests/e2e/helpers/auth.js student    # one role
//
// State files hold live session tokens. They live in .claude/work/ (git-ignored).
// We do NOT click Sign Out after saving: that would end the session the file holds.
// If a later sign-in says "Maximum active sessions", sign that account out by hand.
const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');
const { STAGING_URL, WORK_DIR, loadLogins } = require('./staging');

const ROLES = {
  student: { prefix: 'STAGING_STUDENT', file: path.join(WORK_DIR, 'student.json') },
  instructor: { prefix: 'STAGING_INSTRUCTOR', file: path.join(WORK_DIR, 'instructor.json') },
  admin: { prefix: 'STAGING_ADMIN', file: path.join(WORK_DIR, 'admin.json') }
};
const STATE_FILES = Object.fromEntries(Object.entries(ROLES).map(([role, cfg]) => [role, cfg.file]));

async function saveAuthState(role) {
  const cfg = ROLES[role];
  if (!cfg) throw new Error(`Unknown role "${role}". Use ${Object.keys(ROLES).join(', ')}.`);
  const logins = loadLogins();
  const username = logins[`${cfg.prefix}_EMAIL`];
  const password = logins[`${cfg.prefix}_PASSWORD`];
  if (!username || !password) {
    throw new Error(`${cfg.prefix}_EMAIL / ${cfg.prefix}_PASSWORD missing from the staging logins file.`);
  }

  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ baseURL: STAGING_URL });
    const page = await context.newPage();
    await page.goto('./');
    await page.getByLabel('Username', { exact: true }).fill(username);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();

    // The portal swaps the form for a loader while it signs in, so a missing form does not
    // mean success. Signed in = "Sign Out" is visible. Rejected (bad login, "Maximum active
    // sessions", blocked location) = the restored form shows #login-error.
    // One try only: never retry a rejected login (it can lock the account).
    const outcome = await Promise.race([
      page.getByText('Sign Out').first().waitFor({ state: 'visible', timeout: 30000 }).then(() => 'ok'),
      page.locator('#login-error:not(.hidden)').waitFor({ timeout: 30000 }).then(() => 'rejected')
    ]).catch(() => 'timeout');
    if (outcome !== 'ok') {
      const msg = outcome === 'rejected'
        ? (await page.locator('#login-error-text').innerText()).trim()
        : 'No sign-in result within 30 seconds.';
      throw new Error(`${role} sign-in failed: ${msg}`);
    }

    await writeStateFromPage(role, context, page);
    return cfg.file;
  } finally {
    await browser.close();
  }
}

// Saves the signed-in page's cookies, localStorage and Supabase session (sessionStorage).
// Also used by global-setup.js to write back tokens the portal renewed on load, because
// refresh-token rotation makes the old refresh token unsafe to reuse.
async function writeStateFromPage(role, context, page) {
  const cfg = ROLES[role];
  fs.mkdirSync(WORK_DIR, { recursive: true });
  // The portal writes the session a moment after the form goes away.
  await page.waitForFunction(
    () => Object.keys(sessionStorage).some((k) => /^sb-.*-auth-token$/.test(k)),
    null,
    { timeout: 20000 }
  ).catch(() => {});
  const state = await context.storageState();
  state.sessionStorage = await page.evaluate(() => {
    const items = {};
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const key = sessionStorage.key(i);
      if (/^sb-.*-auth-token$/.test(key)) items[key] = sessionStorage.getItem(key);
    }
    return items;
  });
  if (!Object.keys(state.sessionStorage).length) {
    throw new Error(`${role} signed in but no Supabase session key was found in sessionStorage.`);
  }
  // Write to a temp file, then rename, so a crash never leaves a half-written state file.
  const tmp = `${cfg.file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state), { mode: 0o600 });
  fs.renameSync(tmp, cfg.file);
}

// The portal shows this text when an account is at its open-session cap
// (docs/SESSION_SECURITY_SPEC.md: 2 for students and instructors, 4 for admins).
function isSessionCapError(err) {
  return /Maximum active sessions/i.test(String(err && err.message));
}

module.exports = { saveAuthState, writeStateFromPage, isSessionCapError, STATE_FILES, ROLE_NAMES: Object.keys(ROLES) };

if (require.main === module) {
  const wanted = process.argv.slice(2);
  const roles = wanted.length ? wanted : Object.keys(ROLES);
  (async () => {
    for (const role of roles) {
      const file = await saveAuthState(role);
      console.log(`${role}: saved ${path.relative(process.cwd(), file)}`);
    }
  })().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
