// A pre-filled teacher note is sent as the instructor's own feedback only
// after a tick, and "See all labs" is on every Lab Attempts row.
const assert = require('node:assert/strict');
const { loadPortal } = require('./portal-vm');

const portal = loadPortal();

function article(boxes, ticked = false) {
  const tick = { checked: ticked };
  // A ticked row has already named its boxes.
  const row = { hidden: true, dataset: ticked ? { covered: JSON.stringify(boxes.map(([, given]) => given)) } : {}, querySelector: (s) => (s === '[data-prefill-confirm]' ? tick : text) };
  const text = { textContent: '' };
  return {
    row,
    text,
    tick,
    querySelector: () => row,
    querySelectorAll: () => boxes.map(([label, defaultValue, value]) => ({
      defaultValue, value, closest: () => ({ querySelector: () => ({ value: label }) }),
    })),
  };
}

const untouched = article([['Triage', 'Suggested.\nLine.', 'Suggested. Line.'], ['Overall', '', '']]);
assert.equal(portal.adminPrefillUnconfirmed(untouched), true);
assert.equal(untouched.row.hidden, false);
assert.equal(untouched.text.textContent, 'Send the suggested text as my feedback (Triage).');
assert.equal(portal.adminPrefillUnconfirmed(article([['Triage', 'Suggested.', 'Suggested.']], true)), false);
// A note added after the tick (the spelling check does this) needs a new one.
const late = article([['Triage', 'Suggested.', 'Suggested.'], ['Notes', 'Added later.', 'Added later.']], true);
late.row.dataset.covered = JSON.stringify(['Suggested.']);
assert.equal(portal.adminPrefillUnconfirmed(late), true);
assert.equal(late.tick.checked, false);
// Deleting a suggested line, even one the spelling check added, is still suggested text.
assert.equal(portal.adminPrefillUnconfirmed(article([['Triage', 'Red pen.\nCheck your spelling.', 'Red pen.']])), true);
const own = article([['Triage', 'Suggested.', 'My own note.'], ['Overall', '', 'Typed.']]);
assert.equal(portal.adminPrefillUnconfirmed(own), false);
assert.equal(own.row.hidden, true);

for (const track of ['HDESK', 'SOCAN']) {
  const html = portal.adminLabAttemptsPanel({ gradedRows: [{ id: 'g1', user_id: 'u1', student_id: `9900000001-${track}`, track_code: track, lab_key: 'lab-identity-investigation', score: 90, pass_threshold: 70, state: 'complete', result: {}, completed_at: '2026-10-21T10:00:00Z', reviewed_at: '2026-10-21T11:00:00Z' }] });
  assert.match(html, new RegExp(`data-see-all-labs="9900000001-${track}" aria-label="See all labs for 9900000001-${track}"[^>]*>See all labs</button>`));
}
console.log('admin-prefill-confirm tests passed');
