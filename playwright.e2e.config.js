// Browser tests against HOSTED STAGING only (CLAUDE.local.md: no local browser testing).
// Run with: npx playwright test -c playwright.e2e.config.js
// There is deliberately no root playwright.config.js: the M360 workflow runs
// `npx playwright test tests/m360-runtime.spec.js` and must keep its own defaults.
const { defineConfig } = require('@playwright/test');
const { STAGING_URL } = require('./tests/e2e/helpers/staging');

// Help Desk journey order (added 2026-12-02). The QA journey alternates roles inside each
// module (student submits -> instructor returns -> student resubmits -> instructor approves),
// and each module unlocks only after the one before it is approved.
// Each module's spec is tests/e2e/hdesk/mNN-<anything>.spec.js and runs its steps in order
// (test.describe.configure({ mode: 'serial' })). If a project fails, every later one is skipped.
// Help Desk project entry points (updated 2026-12-06):
//   hdesk-m01                         reset, then Module 1.
//   hdesk-m02 through hdesk-m04       reset, then admin overrides for the earlier modules, then the target.
//   hdesk-m05 through hdesk-m12       reset, then real approvals for the earlier modules, then the target.
//   hdesk-chain-mNN                   reset, then every real journey 1 to NN in order.
// From Module 5 onward the completion integrity guard can reject approval after an override-only
// setup: the overrides add completed modules without adding passing lab attempts.
// No retries here: a retry would resubmit work and break the journey's expected state.
// Run one project at a time: they share one test student, so two at once would collide.
const HDESK_MODULES = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];
const OVERRIDE_SETUP_MODULES = ['02', '03', '04'];
const specFor = (nn) => new RegExp(`hdesk[\\\\/]m${nn}-[^\\\\/]*\\.spec\\.js$`);
const hdeskProjects = [
  {
    name: 'hdesk-reset',
    testMatch: /hdesk[\\/]reset\.setup\.js$/,
    retries: 0
  },
  ...OVERRIDE_SETUP_MODULES.map((nn) => ({
    name: `hdesk-unlock-m${nn}`,
    testMatch: /hdesk[\\/]unlock\.setup\.js$/,
    metadata: { unlockBefore: Number(nn) },
    dependencies: ['hdesk-reset'],
    retries: 0
  })),
  ...HDESK_MODULES.map((nn, i) => ({
    name: `hdesk-m${nn}`,
    testMatch: specFor(nn),
    dependencies: [i === 0 ? 'hdesk-reset'
      : OVERRIDE_SETUP_MODULES.includes(nn) ? `hdesk-unlock-m${nn}`
      : `hdesk-chain-m${HDESK_MODULES[i - 1]}`],
    retries: 0
  })),
  ...HDESK_MODULES.map((nn, i) => ({
    name: `hdesk-chain-m${nn}`,
    testMatch: specFor(nn),
    dependencies: [i === 0 ? 'hdesk-reset' : `hdesk-chain-m${HDESK_MODULES[i - 1]}`],
    retries: 0
  }))
];

module.exports = defineConfig({
  testDir: './tests/e2e',
  // helpers/ holds plain modules, not tests.
  testIgnore: ['**/helpers/**'],
  // Reuses or refreshes the saved Student, Instructor and Admin sessions before each run.
  // Only this config has it: the M360 workflow (default config) is not affected.
  globalSetup: require.resolve('./tests/e2e/helpers/global-setup.js'),
  retries: 1,
  reporter: [['list']],
  use: {
    baseURL: STAGING_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure'
  },
  projects: [
    // Everything outside tests/e2e/hdesk/, for example auth-state.spec.js.
    { name: 'smoke', testIgnore: ['**/helpers/**', '**/hdesk/**'] },
    ...hdeskProjects
  ]
});
