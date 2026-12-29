// The student's name on screen in the Help Desk simulator (display only).
//   - hdNameParts: both names, first only, none, and hostile text.
//   - hdNameSwap / hdNameApplyTree change text nodes and title / aria-label on screen only.
//     State, drafts and the Prove It payload still hold 'Riley Morgan'. Textareas, inputs,
//     value and the student's own note text are never touched.
//   - The simulator block never writes a name to storage, a URL or a payload.
//   - The portal answers the name request only for the simulator origin and the launching
//     student's id, with the signed-in user's first and last name.
// Synthetic data only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'ui', 'helpdesk.js'), 'utf8');
const start = source.indexOf("/* ------------------------------------------------------------------ student's name on screen");
assert.ok(start > 0, 'name block found');
const block = source.slice(start);

// ---- the simulator block, run alone in a vm
const sandbox = { console, setTimeout, clearTimeout, HD_PROVE: null, HD_PRACTICE_SET: null, HD_LAUNCH_STUDENT: 'student-coach1', hdPortalOrigin: () => 'https://academy.test' };
vm.createContext(sandbox);
vm.runInContext(block.replace(/^const /gm, 'var ') + '\nthis.api = { hdNameParts, hdNameSwap, hdNameApplyText, hdNameApplyAttrs, hdNameApplyTree, hdNameShown, hdNameChanged };', sandbox);
const api = sandbox.api;

// parts
assert.deepEqual({ ...api.hdNameParts('Ana', 'Lee') }, { first: 'Ana', full: 'Ana Lee' });
assert.deepEqual({ ...api.hdNameParts('Ana', null) }, { first: 'Ana', full: 'Ana' });
assert.deepEqual({ ...api.hdNameParts('Ana', '') }, { first: 'Ana', full: 'Ana' });
assert.deepEqual({ ...api.hdNameParts(null, 'Lee') }, { first: 'Riley', full: 'Riley Morgan' });
assert.deepEqual({ ...api.hdNameParts(undefined, undefined) }, { first: 'Riley', full: 'Riley Morgan' });
assert.deepEqual({ ...api.hdNameParts(42, {}) }, { first: 'Riley', full: 'Riley Morgan' });
assert.deepEqual({ ...api.hdNameParts('  Ana\n ', ' Lee  ') }, { first: 'Ana', full: 'Ana Lee' });
assert.equal(api.hdNameParts('x'.repeat(200), '').first.length, 80);

// swap: both names, one pass, a name that contains "Riley" is not swapped twice
const ana = { first: 'Ana', full: 'Ana Lee' };
assert.equal(api.hdNameSwap('Assigned to Riley Morgan. – Riley, Northstar Service Desk', ana), 'Assigned to Ana Lee. – Ana, Northstar Service Desk');
assert.equal(api.hdNameSwap('Riley Morgan (Tue)', { first: 'Mo', full: 'Mo Riley' }), 'Mo Riley (Tue)');
assert.equal(api.hdNameSwap('rmorgan riley.morgan@northstar.example Rileyville', ana), 'rmorgan riley.morgan@northstar.example Rileyville');

// text nodes: hostile names stay text (a text node is never parsed as HTML)
const node = (data, parentName = 'DIV') => ({ nodeType: 3, data, parentNode: { nodeName: parentName, parentNode: null } });
api.hdNameShown.first = 'Ana <b>&"\''; api.hdNameShown.full = 'Ana <b>&"\' Lee';
const hostile = node('Assigned technician: Riley Morgan');
api.hdNameApplyText(hostile);
assert.equal(hostile.data, 'Assigned technician: Ana <b>&"\' Lee');
assert.equal(api.hdNameChanged(), true);

// state and payload are untouched by the swap
api.hdNameShown.first = 'Ana'; api.hdNameShown.full = 'Ana Lee';
const state = { tickets: [{ id: 'HD-1', assignedTechnician: 'Riley Morgan', notes: [{ author: 'Riley Morgan', text: 'Reported: x' }], history: ['Assigned to Riley Morgan.'] }] };
const draft = JSON.stringify(state);
const payload = { assignedTo: state.tickets[0].assignedTechnician };
const shown = [node('Assigned to Riley Morgan.'), node('Riley Morgan'), node('hi – Riley')];
shown.forEach(api.hdNameApplyText);
assert.deepEqual(shown.map((n) => n.data), ['Assigned to Ana Lee.', 'Ana Lee', 'hi – Ana']);
assert.equal(JSON.stringify(state), draft);
assert.equal(state.tickets[0].assignedTechnician, 'Riley Morgan');
assert.equal(payload.assignedTo, 'Riley Morgan');
assert.ok(!JSON.stringify(payload).includes('Ana'));

// text that is already swapped is not swapped again
const again = shown[0].data; api.hdNameApplyText(shown[0]); assert.equal(shown[0].data, again);

// textareas, inputs and scripts are skipped
['TEXTAREA', 'INPUT', 'SCRIPT', 'STYLE'].forEach((tag) => {
  const skipped = node('Riley Morgan', tag);
  api.hdNameApplyText(skipped);
  assert.equal(skipped.data, 'Riley Morgan', tag);
});

// an option with no value attribute is its own value: never swapped; one with a value attribute is a label only
const optionNode = (hasValue) => ({ nodeType: 3, data: 'Riley Morgan', parentNode: { nodeName: 'OPTION', hasAttribute: (name) => hasValue && name === 'value', parentNode: { nodeName: 'SELECT', parentNode: null } } });
const bareOption = optionNode(false); api.hdNameApplyText(bareOption); assert.equal(bareOption.data, 'Riley Morgan', 'option without a value stays');
const labelledOption = optionNode(true); api.hdNameApplyText(labelledOption); assert.equal(labelledOption.data, 'Ana Lee', 'option with a value is only a label');

// the student's own note text is never swapped (a student who writes "Riley" sees "Riley")
const ownParent = (tag) => ({ nodeName: tag, hasAttribute: (name) => name === 'data-hd-own-words', parentNode: { nodeName: 'DIV', parentNode: null } });
const own = { nodeType: 3, data: 'Called Riley Morgan back.', parentNode: ownParent('P') };
api.hdNameApplyText(own);
assert.equal(own.data, 'Called Riley Morgan back.', 'own words stay as written');

// title and aria-label are swapped once; value is never touched
const element = (attrs) => {
  const map = new Map(Object.entries(attrs));
  return { nodeType: 1, map, getAttribute: (name) => (map.has(name) ? map.get(name) : null), setAttribute: (name, value) => map.set(name, String(value)) };
};
const labelled = element({ title: 'Assigned to Riley Morgan', 'aria-label': 'Message Riley', value: 'Riley Morgan', 'data-x': 'Riley' });
api.hdNameApplyAttrs(labelled);
assert.equal(labelled.map.get('title'), 'Assigned to Ana Lee');
assert.equal(labelled.map.get('aria-label'), 'Message Ana');
assert.equal(labelled.map.get('value'), 'Riley Morgan', 'value never swapped');
assert.equal(labelled.map.get('data-x'), 'Riley', 'other attributes never swapped');
api.hdNameShown.first = 'Mo'; api.hdNameShown.full = 'Mo Riley';
const mo = element({ title: 'Riley Morgan' });
api.hdNameApplyAttrs(mo); api.hdNameApplyAttrs(mo);
assert.equal(mo.map.get('title'), 'Mo Riley', 'an attribute already swapped is not swapped again');
api.hdNameShown.first = 'Ana'; api.hdNameShown.full = 'Ana Lee';

// with no name the screen is left alone
api.hdNameShown.first = 'Riley'; api.hdNameShown.full = 'Riley Morgan';
assert.equal(api.hdNameChanged(), false);

// the block never stores or sends the name anywhere but the screen
assert.ok(!/localStorage|sessionStorage|location\.(search|hash|href)|history\.|hdSave|fetch\(|XMLHttpRequest/.test(block), 'no storage, URL or network use');
assert.equal((block.match(/postMessage\(/g) || []).length, 1, 'one message, the name request');
assert.ok(/opener\.postMessage\(\{ type:'mnt-hd-name', nonce, student \}, origin\)/.test(block), 'the request carries no name, and always the student id');
assert.ok(/\|\| HD_LAUNCH_STUDENT;/.test(block), 'a coached launch sends its student id too');
assert.ok(/event\.source !== opener \|\| event\.origin !== origin/.test(block), 'source and origin checked');

// ---- the portal answers
const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
const SIM = new URL(run('SIM_ORIGIN')).origin;
const replies = [];
const ANA = { userId: 'u1', trackCode: 'HDESK', firstName: 'Ana', lastName: 'Lee', email: 'ana@test.invalid' };
const anaId = run('LabRuntime').anonymousStudentId(ANA);
assert.match(anaId, /^student-/);
const event = (extra) => ({ origin: SIM, data: { type: 'mnt-hd-name', nonce: 'abc12345-xyz', student: anaId }, source: { postMessage: (m, o) => replies.push([m, o]) }, ...extra });
const asUser = (u) => { ctx.currentUser = async () => u; };
(async () => {
  asUser(ANA);
  await run('itsNameReceiveMessage')(event());
  assert.equal(replies.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(replies[0][0])), { type: 'mnt-hd-name-reply', nonce: 'abc12345-xyz', firstName: 'Ana', lastName: 'Lee' });
  assert.equal(replies[0][1], SIM);
  assert.ok(!JSON.stringify(replies[0][0]).includes('test.invalid'), 'no email in the reply');

  replies.length = 0;
  // A request with no student id, or another student's, gets no name.
  await run('itsNameReceiveMessage')(event({ data: { type: 'mnt-hd-name', nonce: 'abc12345-xyz' } }));
  await run('itsNameReceiveMessage')(event({ data: { type: 'mnt-hd-name', nonce: 'abc12345-xyz', student: '' } }));
  await run('itsNameReceiveMessage')(event({ data: { type: 'mnt-hd-name', nonce: 'abc12345-xyz', student: 'student-00000000' } }));
  assert.equal(replies.length, 0, 'missing or other student id gets no reply');
  await run('itsNameReceiveMessage')(event({ origin: 'https://evil.test' }));
  await run('itsNameReceiveMessage')(event({ data: { type: 'mnt-hd-name', nonce: 'x' } }));
  await run('itsNameReceiveMessage')(event({ data: { type: 'other', nonce: 'abc12345-xyz' } }));
  asUser({ userId: 'u2', trackCode: 'SOCAN', firstName: 'Sam', lastName: 'Kim' });
  await run('itsNameReceiveMessage')(event());
  asUser(null);
  await run('itsNameReceiveMessage')(event());
  assert.equal(replies.length, 0, 'wrong origin, bad nonce, wrong type, another track and signed-out get no reply');
  console.log('hdesk-student-name-display: ok');
})().catch((err) => { console.error(err); process.exit(1); });
