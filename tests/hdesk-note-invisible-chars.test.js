'use strict';
// The work note check, browser side (ui/helpdesk.js hdNoteMissingParts), on
// notes with invisible characters beside a label. JavaScript's \s counts
// U+FEFF as white space; Postgres's \s (the server copy, prove_note_missing)
// counts U+0085 and U+001C to U+001F instead. Both checks now turn these six
// characters into a space first, so they agree on them.
//
// The same 11 notes, with the same expected parts, are in
// supabase/tests/prove_it_auto_scoring.sql ("invisible characters"). Change
// both together. Synthetic notes only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UI = path.join(__dirname, '..', 'ui');
const store = () => {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
const ctx = {
  console, URL, URLSearchParams, JSON, Math, Date,
  location: { protocol: 'https:', hostname: 'academy.test', origin: 'https://academy.test', pathname: '/sim/', search: '', hash: '#/helpdesk/tickets' },
  document: { readyState: 'complete', activeElement: null, getElementById: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
  localStorage: store(), sessionStorage: store(),
  setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
  addEventListener() {}, removeEventListener() {}, confirm: () => true, toast() {}, render() {}, navigate() {},
  escHtml: (s) => String(s), VIEWS: {}, PORTALS: [], CLOUD_NAV: [], NAV: {}, PORTAL_CONTEXT: {}, CLOUD_HIGHLIGHT: {}, CLOUD_APP_ROUTE: {},
};
ctx.window = ctx;
vm.createContext(ctx);
for (const name of ['helpdesk-data.js', 'helpdesk.js']) vm.runInContext(fs.readFileSync(path.join(UI, name), 'utf8'), ctx, { filename: name });
const missing = (text, parts) => [...vm.runInContext(`hdNoteMissingParts(${JSON.stringify(text)}${parts ? `, ${JSON.stringify(parts)}` : ''})`, ctx)];

const FOUR = ['reported', 'tried', 'result', 'next'];
// [what it checks, note, parts (default Reported / Tried / Result), expected missing parts]
const CASES = [
  ['U+FEFF between a label and its colon', 'Reported\uFEFF: locked out this morning.\nTried: unlocked it per the article.\nResult: signed in on the call.', null, []],
  ['U+0085 between a label and its colon', 'Reported\u0085: locked out this morning.\nTried: unlocked it per the article.\nResult: signed in on the call.', null, []],
  ['U+001C between a label and its colon', 'Reported: locked out this morning.\nTried\u001C: unlocked it per the article.\nResult: signed in on the call.', null, []],
  ['U+001F between a label and its colon', 'Reported: locked out this morning.\nTried: unlocked it per the article.\nResult\u001F: signed in on the call.', null, []],
  ['U+FEFF inside "Next action"', 'Reported: laptop dropped today.\nTried: offered a loaner per the article.\nResult: escalated to the desktop team.\nNext\uFEFFaction: Desktop Support repairs it.', FOUR, []],
  ['U+001D inside "Next action"', 'Reported: laptop dropped today.\nTried: offered a loaner per the article.\nResult: escalated to the desktop team.\nNext\u001Daction: Desktop Support repairs it.', FOUR, []],
  ['U+FEFF is not counted as a character', 'Reported: locked out this morning.\nTried: \uFEFF\uFEFFab\uFEFF\uFEFF\uFEFF\uFEFF\uFEFF\uFEFF\nResult: signed in on the call.', null, ['Tried']],
  ['U+0085 is not counted as a character', 'Reported: locked out this morning.\nTried: ab\u0085\u0085\u0085\u0085\u0085\u0085\nResult: signed in on the call.', null, ['Tried']],
  ['U+001E is not counted as a character', 'Reported: locked out this morning.\nTried: unlocked it per the article.\nResult: ok\u001E\u001E\u001E\u001E\u001E\u001E', null, ['Result']],
  ['U+FEFF at the start of the note, before a dash label', '\uFEFFReported - locked out this morning.\nTried - unlocked it per the article.\nResult - signed in on the call.', null, []],
  ['U+0085 after a full stop, before a dash label', 'Reported - locked out this morning.\u0085Tried - unlocked it per the article.\u0085Result - signed in on the call.', null, []],
];

const INVISIBLE = /[\u001C-\u001F\u0085\uFEFF]/g;
let failed = 0;
for (const [label, text, parts, expected] of CASES) {
  try {
    assert.deepEqual(missing(text, parts), expected, label);
    // The six characters act exactly like a plain space.
    assert.deepEqual(missing(text, parts), missing(text.replace(INVISIBLE, ' '), parts), `${label}: same as a space`);
    console.log(`ok   ${label}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${label}\n${error.message}`);
  }
}
if (failed) { console.error(`${failed} of ${CASES.length} failed`); process.exit(1); }
console.log(`hdesk-note-invisible-chars: all ${CASES.length} passed`);
