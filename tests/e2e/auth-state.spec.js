// Smoke test: the saved Student and Instructor sessions open the portal signed in.
const { test, expect } = require('./helpers/fixtures');

for (const role of ['student', 'instructor']) {
  test(`${role} saved session opens the portal signed in`, async ({ studentPage, instructorPage }) => {
    const page = role === 'student' ? studentPage : instructorPage;
    await page.goto('./');
    await expect(page.getByText('Sign Out').first()).toBeVisible({ timeout: 20000 });
    await expect(page.locator('#login-form')).toHaveCount(0);
  });
}
