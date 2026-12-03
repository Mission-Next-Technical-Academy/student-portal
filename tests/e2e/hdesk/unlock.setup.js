// Help Desk E2E fast-forward (added 2026-12-02): before one module's journey runs alone, the
// admin marks the modules before it complete. The admin's signed-in page calls the RPC
// public.admin_set_module_override() through the portal's own Supabase client. This is the same
// function the admin screen's "Mark complete (override)" button calls. The server checks
// is_admin() and inserts the row when the student has none (the admin screen's button can't
// reach a freshly reset student). Nothing here writes a table directly or uses a service key.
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
  { number: 1, key: 'its-01' },
  { number: 2, key: 'its-10' },
  { number: 3, key: 'its-11' },
  { number: 4, key: 'its-02' },
  { number: 5, key: 'its-03' },
  { number: 6, key: 'its-07' },
  { number: 7, key: 'its-05' },
  { number: 8, key: 'its-06' },
  { number: 9, key: 'its-04' },
  { number: 10, key: 'its-08' },
  { number: 11, key: 'its-09' },
  { number: 12, key: 'its-12' }
];

// Waits until the portal's own Supabase client exists on the page.
async function openPortal(page) {
  await page.goto('./');
  await page.waitForFunction(() => typeof mntSupabase !== 'undefined', null, { timeout: 60000 });
}

test('admin unlocks the modules before this one for the synthetic Help Desk test student', async ({ adminPage, studentPage }) => {
  const before = Number(test.info().project.metadata.unlockBefore);
  expect(before, 'project metadata.unlockBefore must be a module number from 2 to 12').toBeGreaterThanOrEqual(2);
  test.setTimeout(240000);
  const studentId = (loadLogins().STAGING_STUDENT_EMAIL || '').trim();
  expect(studentId).toMatch(/^\d+-HDESK$/);
  const earlier = MODULES.filter((m) => m.number < before);

  await openPortal(adminPage);

  // Read the student's user id (a read the admin is already allowed to do).
  const userId = await adminPage.evaluate(async (sid) => {
    const { data, error } = await mntSupabase.from('students').select('user_id').eq('student_id', sid).single();
    if (error) throw new Error('students read failed: ' + error.message);
    return data.user_id;
  }, studentId);
  expect(userId, 'the admin must be able to read the test student\'s user id').toMatch(/^[0-9a-f-]{36}$/);

  for (const mod of earlier) {
    const error = await adminPage.evaluate(async (args) => {
      const { error: rpcError } = await mntSupabase.rpc('admin_set_module_override', {
        p_user_id: args.userId,
        p_track_code: 'HDESK',
        p_module_key: args.key,
        p_override: true,
        p_note: args.note
      });
      return rpcError ? rpcError.message : null;
    }, { userId, key: mod.key, note: `E2E: unlock before Module ${before}` });
    expect(error, `admin_set_module_override failed for Module ${mod.number} (${mod.key})`).toBeNull();
  }

  // Check as the student: Modules 1 to NN-1 read complete (the same view the portal uses to
  // unlock the next module in order, so Module NN is open).
  await openPortal(studentPage);
  const complete = await studentPage.evaluate(async () => {
    const { data, error } = await mntSupabase
      .from('student_verified_module_progress')
      .select('module_key, complete')
      .eq('track_code', 'HDESK');
    if (error) throw new Error('progress read failed: ' + error.message);
    return data.filter((r) => r.complete).map((r) => r.module_key);
  });
  for (const mod of earlier) {
    expect(complete, `student must see Module ${mod.number} (${mod.key}) complete after the unlock`).toContain(mod.key);
  }
  const target = MODULES.find((m) => m.number === before);
  expect(complete, `Module ${before} must not be complete yet`).not.toContain(target.key);
});
