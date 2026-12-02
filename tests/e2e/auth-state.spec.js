// Smoke test: the saved Student and Instructor sessions open the portal signed in.
// Each test asks for only its own role's fixture, so `--grep student` works with just student.json.
const { test, expect } = require('./helpers/fixtures');

async function expectSignedIn(page) {
  await page.goto('./');
  await expect(page.getByText('Sign Out').first()).toBeVisible({ timeout: 20000 });
  await expect(page.getByLabel('Password', { exact: true })).toHaveCount(0);
}

test('student saved session opens the portal signed in', async ({ studentPage }) => {
  await expectSignedIn(studentPage);
});

test('instructor saved session opens the portal signed in', async ({ instructorPage }) => {
  await expectSignedIn(instructorPage);
});
