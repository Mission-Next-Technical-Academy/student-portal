// Browser tests against HOSTED STAGING only (CLAUDE.local.md: no local browser testing).
// Run with: npx playwright test -c playwright.e2e.config.js
// There is deliberately no root playwright.config.js: the M360 workflow runs
// `npx playwright test tests/m360-runtime.spec.js` and must keep its own defaults.
const { defineConfig } = require('@playwright/test');
const { STAGING_URL } = require('./tests/e2e/helpers/staging');

module.exports = defineConfig({
  testDir: './tests/e2e',
  // helpers/ holds plain modules, not tests.
  testIgnore: ['**/helpers/**'],
  retries: 1,
  reporter: [['list']],
  use: {
    baseURL: STAGING_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure'
  }
});
