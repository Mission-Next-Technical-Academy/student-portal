// D2 (PR #85): the anonymous student id derives from the Supabase account id,
// not the email. Covers derivation, dual-read migration of lab state and
// engagement, re-stamping of server case_state that carries the legacy id,
// and sign-out/reset clearing both ids. M360's key stays on the legacy id.
// Synthetic data only.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
const LR = run('LabRuntime');
// The shared VM store has no length/key()/enumerable keys; sign-out and reset
// enumerate storage, so use a browser-like store here.
run(`localStorage = (() => {
  const m = new Map();
  const api = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); }, clear: () => m.clear(), key: (i) => Array.from(m.keys())[i] ?? null };
  return new Proxy(api, {
    get: (t, p) => (p === 'length' ? m.size : t[p]),
    ownKeys: () => Array.from(m.keys()),
    getOwnPropertyDescriptor: (t, p) => (m.has(p) ? { value: m.get(p), enumerable: true, configurable: true } : undefined),
    has: (t, p) => m.has(p) || p in t,
  });
})()`);
const ls = run('localStorage');
const USER = { userId: '7d1e2f3a-1111-4222-8333-944455550077', email: 'd2-student@test.invalid', trackCode: 'SOCAN' };
const OTHER = { userId: '0a0a0a0a-2222-4333-8444-111122223333', email: 'd2-student@test.invalid', trackCode: 'SOCAN' };
const LOCAL = { email: 'local@test.invalid' };
const NEW = LR.anonymousStudentId(USER);
const OLD = LR.legacyAnonymousStudentId(USER);

// Derivation
assert.match(NEW, /^student-[0-9a-f]{16}$/);
assert.match(OLD, /^student-[0-9a-f]{8}$/);
assert.notEqual(NEW, OLD);
assert.equal(LR.anonymousStudentId(USER), NEW, 'stable');
assert.notEqual(LR.anonymousStudentId(OTHER), NEW, 'same email, different account -> different id');
assert.equal(LR.anonymousStudentId(OTHER).includes(OLD.slice(8)), false);
assert.equal(LR.anonymousStudentId(LOCAL), LR.legacyAnonymousStudentId(LOCAL), 'no userId falls back to legacy');
assert.deepEqual(Array.from(LR.studentIdsFor(USER)), [NEW, OLD]);
assert.deepEqual(Array.from(LR.studentIdsFor(LOCAL)), [LR.anonymousStudentId(LOCAL)]);
assert.ok(!NEW.includes(USER.userId) && !NEW.includes('d2-student'));
const seen = new Set();
for (let i = 0; i < 20000; i += 1) seen.add(LR.anonymousStudentId({ userId: `u-${i}` }));
assert.equal(seen.size, 20000, 'no collisions in 20k ids');

const LAB = 'aim01-d2-v1';
const lab = (id, extra = {}) => ({ anonymousStudentId: id, labId: LAB, attempts: 2, notes: 'kept', ...extra });

// New writes use the new id
ls.clear();
LR.save(LAB, USER, lab(NEW));
assert.ok(ls.getItem(`mnt-portal.lab-state.v1.${LAB}.${NEW}`));

// Dual-read: legacy local state (and unsynced marker) migrates, old keys removed
ls.clear();
ls.setItem(`mnt-portal.lab-state.v1.${LAB}.${OLD}`, JSON.stringify(lab(OLD, { savedAt: '2026-12-01T00:00:00.000Z' })));
ls.setItem(`mnt-portal.lab-state.v1.${LAB}.${OLD}.unsynced`, '2026-12-01T00:00:00.000Z');
let loaded = LR.load(LAB, USER, {});
assert.equal(loaded.notes, 'kept');
assert.equal(loaded.attempts, 2);
assert.equal(loaded.anonymousStudentId, NEW);
assert.equal(ls.getItem(`mnt-portal.lab-state.v1.${LAB}.${OLD}`), null);
assert.equal(ls.getItem(`mnt-portal.lab-state.v1.${LAB}.${OLD}.unsynced`), null);
assert.equal(ls.getItem(`mnt-portal.lab-state.v1.${LAB}.${NEW}.unsynced`), '2026-12-01T00:00:00.000Z');
assert.equal(JSON.parse(ls.getItem(`mnt-portal.lab-state.v1.${LAB}.${NEW}`)).anonymousStudentId, NEW);

// Retire a duplicate only if its content matches after the ID change.
ls.clear();
ls.setItem(`mnt-portal.lab-state.v1.${LAB}.${NEW}`, JSON.stringify(lab(NEW, { notes: 'new' })));
ls.setItem(`mnt-portal.lab-state.v1.${LAB}.${OLD}`, JSON.stringify(lab(OLD, { notes: 'new' })));
assert.equal(LR.load(LAB, USER, {}).notes, 'new');
assert.equal(ls.getItem(`mnt-portal.lab-state.v1.${LAB}.${OLD}`), null);

// Conflicting unsynced work must survive load and sign-out.
const legacyKey = `mnt-portal.lab-state.v1.${LAB}.${OLD}`;
const draft = JSON.stringify(lab(OLD, { notes: 'unsent' }));
ls.setItem(legacyKey, draft);
assert.equal(LR.load(LAB, USER, {}).notes, 'new');
assert.equal(ls.getItem(legacyKey), draft, 'different offline copies stay intact even without a marker');
ls.setItem(legacyKey + '.unsynced', 'pending');
assert.equal(LR.load(LAB, USER, {}).notes, 'new');
LR.clearStudentLocalState(USER);
assert.equal(ls.getItem(legacyKey), draft);
assert.equal(ls.getItem(legacyKey + '.unsynced'), 'pending');

// A damaged legacy copy still belongs to recovery.
ls.clear();
ls.setItem(legacyKey, '{');
ls.setItem(legacyKey + '.unsynced', 'pending');
LR.load(LAB, USER, {});
assert.equal(ls.getItem(legacyKey), '{');
assert.equal(ls.getItem(legacyKey + '.unsynced'), 'pending');

// Reject an unrelated record before re-stamping its owner.
ls.clear();
ls.setItem(legacyKey, JSON.stringify(lab('student-deadbeef')));
assert.equal(LR.load(LAB, USER, {}).notes, '');
assert.equal(ls.getItem(`mnt-portal.lab-state.v1.${LAB}.${NEW}`), null);

// Another account's state is not adopted
ls.clear();
ls.setItem(`mnt-portal.lab-state.v1.${LAB}.${NEW}`, JSON.stringify(lab('student-deadbeef')));
assert.equal(LR.load(LAB, USER, {}).notes, '');

// Server case_state carrying the legacy id is re-stamped, progress kept
ls.clear();
const remoteUser = { ...USER, remoteCaseState: { 'module-x': { [LAB]: lab(OLD, { notes: 'from server', savedAt: '2026-12-02T00:00:00.000Z' }) } } };
const hydrated = LR.loadCaseState(LAB, 'module-x', remoteUser, {});
assert.equal(hydrated.notes, 'from server');
assert.equal(hydrated.anonymousStudentId, NEW);
assert.equal(LR.load(LAB, USER, {}).notes, 'from server', 'persisted cache survives load()');

// Engagement migrates
const engKey = (id) => `mnt-portal.module-engagement.v1.${id}`;
ls.clear();
ls.setItem(engKey(OLD), JSON.stringify({ openedModules: ['p:m1'], completedLabs: ['p:m1:l'] }));
const eng = run('loadModuleEngagement')(USER);
assert.deepEqual(JSON.parse(JSON.stringify(eng.openedModules)), ['p:m1']);
assert.equal(ls.getItem(engKey(OLD)), null);
assert.ok(ls.getItem(engKey(NEW)));

// A tab still using the older id can record activity after migration.
ls.setItem(engKey(OLD), JSON.stringify({ openedModules: ['p:m1', 'p:m2'], completedLabs: ['p:m2:l'] }));
const write = ls.setItem;
ls.setItem = () => { throw new Error('storage full'); };
try {
  assert.deepEqual([...run('loadModuleEngagement')(USER).openedModules], ['p:m1']);
  assert.ok(ls.getItem(engKey(OLD)), 'failed migration keeps the source for retry');
} finally {
  ls.setItem = write;
}
const combined = run('loadModuleEngagement')(USER);
assert.deepEqual([...combined.openedModules], ['p:m1', 'p:m2']);
assert.deepEqual([...combined.completedLabs], ['p:m1:l', 'p:m2:l']);
assert.equal(ls.getItem(engKey(OLD)), null);
const combinedRaw = ls.getItem(engKey(NEW));
ls.setItem(engKey(OLD), '{');
run('loadModuleEngagement')(USER);
assert.equal(ls.getItem(engKey(OLD)), '{', 'keep unreadable legacy activity');
assert.equal(ls.getItem(engKey(NEW)), combinedRaw);
ls.setItem(engKey(OLD), combinedRaw);
ls.setItem(engKey(NEW), '{');
run('loadModuleEngagement')(USER);
assert.equal(ls.getItem(engKey(OLD)), combinedRaw, 'keep activity when the destination is unreadable');
assert.equal(ls.getItem(engKey(NEW)), '{');

// M360 key is untouched by D2 (still the legacy id)
assert.equal(run('m360ProgressKey')(USER), `mnt.m360-101.progress.v1.${OLD}`);

// Sign-out clears both ids (synced state only), keeps unsynced and others
ls.clear();
const synced = (id, lab2) => ls.setItem(`mnt-portal.lab-state.v1.${lab2}.${id}`, JSON.stringify(lab(id, { savedAt: 'x' })));
synced(NEW, 'a'); synced(OLD, 'b'); synced('student-11111111', 'c'); synced(NEW, 'd');
ls.setItem(`mnt-portal.lab-state.v1.d.${NEW}.unsynced`, 'x');
LR.clearStudentLocalState(USER);
assert.equal(ls.getItem(`mnt-portal.lab-state.v1.a.${NEW}`), null);
assert.equal(ls.getItem(`mnt-portal.lab-state.v1.b.${OLD}`), null);
assert.ok(ls.getItem('mnt-portal.lab-state.v1.c.student-11111111'));
assert.ok(ls.getItem(`mnt-portal.lab-state.v1.d.${NEW}`), 'unsynced kept');

// Admin reset clears both ids' keys and engagement, not other students'
ls.clear();
synced(NEW, 'aim01x'); synced(OLD, 'aim01y'); synced('student-11111111', 'aim01z');
ls.setItem(engKey(NEW), '{}'); ls.setItem(engKey(OLD), '{}');
ls.setItem(`defender-lab.helpdesk.prove.v1.m1.${OLD}`, '1');
ls.setItem(`defender-lab.helpdesk.prove.v1.m1.${NEW}`, '1');
ls.setItem('defender-lab.helpdesk.prove.v1.m1.student-11111111', '1');
ls.setItem(`mnt.m360-101.progress.v1.${OLD}`, '{"completedItems":[1]}');
ls.setItem('mnt.coach.resume', JSON.stringify({ student: OLD }));
ls.setItem(legacyKey + '.unsynced', 'pending');
run('clearLocalProgressForReset')(USER, null);
assert.equal(ls.getItem(legacyKey + '.unsynced'), null);
assert.equal(ls.getItem(`mnt-portal.lab-state.v1.aim01x.${NEW}`), null);
assert.equal(ls.getItem(`mnt-portal.lab-state.v1.aim01y.${OLD}`), null);
assert.ok(ls.getItem('mnt-portal.lab-state.v1.aim01z.student-11111111'));
assert.equal(ls.getItem(engKey(NEW)), null);
assert.equal(ls.getItem(engKey(OLD)), null);
assert.equal(ls.getItem(`defender-lab.helpdesk.prove.v1.m1.${OLD}`), null);
assert.equal(ls.getItem(`defender-lab.helpdesk.prove.v1.m1.${NEW}`), null);
assert.ok(ls.getItem('defender-lab.helpdesk.prove.v1.m1.student-11111111'));
assert.ok(ls.getItem(`mnt.m360-101.progress.v1.${OLD}`), 'M360 key not cleared');
assert.equal(ls.getItem('mnt.coach.resume'), null);

console.log('anonymous-student-id: all checks passed');
