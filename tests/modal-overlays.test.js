// The overlays that use the shared modal stack, plus the simulator's inline dialog cards.
//  1. MntModal scope: everything except the maximized card's ancestor chain goes inert, and is released again.
//  2. A pane opened over a scoped layer keeps working: it is not inert, and Escape closes it first.
//  3. escapeIgnoresFields: Escape inside a text field is left alone.
//  4. The admin test-reset modal, the diploma overlay and Maximize lab view use MntModal and name themselves.
//  5. The simulator's account cards and "Keep these display settings?" box have names; Escape on a card is Cancel only.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');

// 1-3. A small fake page: body > [app > [header, main > card], footer]
function node(name, tag = 'DIV') {
  const attrs = {};
  const el = {
    name, tagName: tag, isConnected: true, hidden: false, offsetParent: {}, children: [], parentElement: null, _focusables: [],
    setAttribute(k, v) { attrs[k] = String(v); }, removeAttribute(k) { delete attrs[k]; },
    hasAttribute: (k) => k in attrs, getAttribute: (k) => attrs[k], attrs,
    querySelectorAll() { return this._focusables; },
    contains(other) { let n = other; while (n) { if (n === el) return true; n = n.parentElement; } return false; },
    focus() { fakeDoc.activeElement = el; }, getClientRects: () => [{}],
    append(child) { child.parentElement = el; el.children.push(child); return child; },
  };
  return el;
}
const body = node('body', 'BODY');
const app = body.append(node('app'));
const header = app.append(node('header'));
const main = app.append(node('main'));
const card = main.append(node('card'));
const sibling = main.append(node('sibling'));
const footer = body.append(node('footer'));
const handlers = {};
const fakeDoc = {
  activeElement: body, body,
  getElementById: (id) => (id === 'app' ? app : null),
  querySelector: () => null,
  addEventListener: (type, fn) => { handlers[type] = fn; },
};
const sandbox = { document: fakeDoc, MutationObserver: class { constructor() {} observe() {} disconnect() {} } };
vm.createContext(sandbox);
vm.runInContext(`${read('portal', 'modal-a11y.js')}\n;this.MntModal = MntModal;`, sandbox);
const { MntModal } = sandbox;
const key = (k, extra = {}) => { let prevented = false; handlers.keydown({ key: k, target: fakeDoc.activeElement, defaultPrevented: false, preventDefault() { prevented = true; }, ...extra }); return prevented; };

const minimize = node('minimize', 'BUTTON'); card._focusables = [minimize];
const log = [];
const layer = MntModal.open(card, { scope: card, onEscape: () => log.push('card'), escapeIgnoresFields: true, restoreFocus: null });
assert.equal(app.hasAttribute('inert'), false, 'a scoped layer does not make #app (which holds the card) inert');
assert.equal(card.hasAttribute('inert'), false, 'the card stays live');
assert.equal(main.hasAttribute('inert'), false, 'the card\'s ancestors stay live');
[header, sibling, footer].forEach((el) => assert.equal(el.hasAttribute('inert'), true, `${el.name} goes inert`));
assert.equal(fakeDoc.activeElement, minimize, 'focus moves into the card');

// 2. A pane (a body child) opened over the card is not inert, and gets Escape first.
const paneEl = body.append(node('pane')); const paneBtn = node('paneBtn', 'BUTTON'); paneEl._focusables = [paneBtn];
const pane = MntModal.open(paneEl, { onEscape: () => log.push('pane'), restoreFocus: null });
assert.equal(app.hasAttribute('inert'), true, 'a plain modal pane makes #app inert');
assert.equal(paneEl.hasAttribute('inert'), false, 'the pane itself is never inert');
key('Escape');
assert.deepEqual(log, ['pane'], 'Escape closes the pane first');
pane.close();
assert.equal(app.hasAttribute('inert'), false, 'closing the pane makes #app live again (the card is inside it)');
assert.equal(header.hasAttribute('inert'), true, 'the page outside the card is still inert');
key('Escape');
assert.deepEqual(log, ['pane', 'card'], 'a second Escape reaches the card');

// 3. Escape inside a text field is left alone.
const field = node('field', 'INPUT'); field.focus();
assert.equal(key('Escape'), false, 'Escape in a text field is not handled');
assert.deepEqual(log, ['pane', 'card']);
minimize.focus();

// A re-render adds a new sibling; refresh covers it. Closing releases everything, twice.
const added = main.append(node('late'));
assert.equal(added.hasAttribute('inert'), false);
MntModal.refresh();
assert.equal(added.hasAttribute('inert'), true, 'refresh covers a node added by a re-render');
layer.close(); layer.close();
[header, sibling, footer, added].forEach((el) => assert.equal(el.hasAttribute('inert'), false, `${el.name} is live again`));
assert.equal(MntModal.isOpen(), false);

// moveFocus: false opens without taking focus.
field.focus();
const quiet = MntModal.open(card, { scope: card, moveFocus: false, restoreFocus: null });
assert.equal(fakeDoc.activeElement, field, 'moveFocus:false leaves focus alone');
quiet.close();

// 4. Portal wiring (source checks).
const appJs = read('portal', 'app.js');
const reset = appJs.slice(appJs.indexOf('async function openTestResetModal'), appJs.indexOf('async function openTestResetModal') + 9000);
assert.match(reset, /MntModal\.open\(pane\.querySelector\('\[role="dialog"\]'\)/, 'the test-reset modal uses MntModal');
assert.match(reset, /layer\.close\(false\)/, 'the test-reset modal releases its layer when it closes');
const diploma = appJs.slice(appJs.indexOf('function closeDiplomaCertificate'), appJs.indexOf('async function loadAdminLazyTab'));
assert.match(diploma, /setAttribute\('role', 'dialog'\)/, 'the diploma overlay has a role');
assert.match(diploma, /setAttribute\('aria-label', 'Diploma preview'\)/, 'the diploma overlay has a name');
assert.match(diploma, /MntModal\.open\(overlay/, 'the diploma overlay uses MntModal');
assert.match(diploma, /diplomaLayer\.close\(true\)/, 'closing the diploma releases the layer and returns focus');
const maxJs = read('portal', 'lab-maximize.js');
assert.match(maxJs, /MntModal\.open\(found, \{[\s\S]*scope: found/, 'a maximized card is a scoped layer');
assert.match(maxJs, /scope: found,\s*base: true/, 'the card layer stays under a pane after a re-render');
assert.match(maxJs, /aria-labelledby/, 'a maximized card is named by its heading');
assert.match(maxJs, /event\.defaultPrevented \|\| layer\) return/, 'the old Escape handler steps aside while the layer handles Escape');
assert.match(maxJs, /const focusLost = !document\.activeElement \|\| document\.activeElement === document\.body;/, 'a re-render that dropped focus to <body> is detected');
assert.match(maxJs, /moveFocus: focusOnOpen \|\| focusLost,/, 'the re-attached card takes focus back only when focus was lost (never from a field)');
const html = read('portal', 'index.html');
assert.ok(html.indexOf('modal-a11y.js') < html.indexOf('lab-maximize.js'), 'modal-a11y.js loads before lab-maximize.js');

// 4b. Without modal-a11y.js (it failed to load), Escape still closes the marked-lab dialog, the
// Message Instructor pane and the tour, and the stand-in handler is removed again on close.
const fallbackFn = /const plainEscapeLayers = \[\];\n[\s\S]*?function plainEscapeLayer[\s\S]*?\n}\n/.exec(appJs);
assert.ok(fallbackFn, 'app.js has the plain Escape fallback');
const listeners = new Set();
const fbDoc = { addEventListener: (t, fn) => listeners.add(fn), removeEventListener: (t, fn) => listeners.delete(fn) };
const fbCtx = vm.createContext({ document: fbDoc });
vm.runInContext(`${fallbackFn[0]}\n;this.plainEscapeLayer = plainEscapeLayer;`, fbCtx);
const dialogEl = { isConnected: true };
let closes = 0;
const fbLayer = fbCtx.plainEscapeLayer(dialogEl, () => { closes += 1; fbLayer.close(false); });
const press2 = (k, extra = {}) => Array.from(listeners).forEach((fn) => fn({ key: k, defaultPrevented: false, preventDefault() {}, ...extra }));
press2('Enter'); assert.equal(closes, 0, 'only Escape closes');
press2('Escape', { defaultPrevented: true }); assert.equal(closes, 0, 'an Escape already handled is left alone');
press2('Escape'); assert.equal(closes, 1, 'Escape closes the dialog');
assert.equal(listeners.size, 0, 'closing removes the handler');
const stale = fbCtx.plainEscapeLayer({ isConnected: false }, () => { closes += 1; });
press2('Escape'); assert.equal(closes, 1, 'a dialog removed some other way is not closed again');
assert.equal(listeners.size, 0, 'and its handler removes itself');
stale.close();
// Two fallback dialogs (a pane opened by keyboard over the marked lab): Escape closes the top one only.
const lowerLog = []; const lower = fbCtx.plainEscapeLayer({ isConnected: true }, () => { lowerLog.push('lower'); lower.close(); });
const upper = fbCtx.plainEscapeLayer({ isConnected: true }, () => { lowerLog.push('upper'); upper.close(); });
press2('Escape'); assert.deepEqual(lowerLog, ['upper'], 'the top dialog gets Escape first');
press2('Escape'); assert.deepEqual(lowerLog, ['upper', 'lower'], 'then the one under it');
assert.equal(listeners.size, 0);
// A top dialog removed some other way does not swallow the next Escape.
const under = fbCtx.plainEscapeLayer({ isConnected: true }, () => { lowerLog.push('under'); under.close(); });
const gone = { isConnected: true }; fbCtx.plainEscapeLayer(gone, () => lowerLog.push('gone'));
gone.isConnected = false;
press2('Escape'); assert.deepEqual(lowerLog.slice(-1), ['under'], 'Escape reaches the dialog still on screen');
assert.equal(listeners.size, 0);
const markedLab = appJs.slice(appJs.indexOf('async function openMarkedLab'), appJs.indexOf('async function openMarkedLab') + 2000);
assert.match(markedLab, /else \{\s*layer = plainEscapeLayer\(backdrop, close\);/, 'the marked-lab dialog has the Escape fallback');
const messagePane = appJs.slice(appJs.indexOf('function openInstructorMessagePane'), appJs.indexOf('function wireStudentMessages'));
assert.match(messagePane, /else \{\s*layer = plainEscapeLayer\(pane, close\);/, 'the Message Instructor pane has the Escape fallback');
const tourJs = read('portal', 'orientation.js');
assert.match(tourJs, /\} else \{[\s\S]{0,900}document\.addEventListener\('keydown', onKey\);\s*els\.layer = \{ close: \(\) => document\.removeEventListener\('keydown', onKey\) \};/, 'the tour has the Escape fallback, removed by teardown');
assert.match(tourJs, /\[aria-modal="true"\][\s\S]{0,80}el !== card/, 'the tour fallback stands down while another dialog is open');

// 5. Simulator cards.
const hd = read('ui', 'helpdesk.js');
assert.match(hd, /role="alertdialog" tabindex="-1" aria-labelledby="hd-keep-title-/, 'the Keep changes box has a name');
['enable', 'reset'].forEach((kind) => assert.match(hd, new RegExp(`role="dialog" aria-modal="false" aria-labelledby="hd-acct-dialog-title" tabindex="-1" data-hd-acct-dialog="${kind}"`), `the ${kind} card has a role and a name`));
const keyFn = /function hdAcctCardKey[\s\S]*?\n}\n/.exec(hd)[0];
assert.doesNotMatch(keyFn, /hdAcctDo|hdAcctResetConfirm/, 'Escape on a card never enables or resets');
const calls = [];
const ctx = vm.createContext({ hdAcctCloseDialog: () => calls.push('close') });
vm.runInContext(`${keyFn}\n;this.hdAcctCardKey = hdAcctCardKey;`, ctx);
const press = (target, extra = {}) => { let stopped = false; ctx.hdAcctCardKey({ key: 'Escape', target, defaultPrevented: false, preventDefault() {}, stopPropagation() { stopped = true; }, ...extra }); return stopped; };
press({ tagName: 'BUTTON' }); assert.deepEqual(calls, ['close'], 'Escape on a button cancels');
press({ tagName: 'INPUT', type: 'checkbox' }); assert.equal(calls.length, 2, 'Escape on a checkbox cancels');
press({ tagName: 'INPUT', type: 'text' }); press({ tagName: 'TEXTAREA' }); press({ tagName: 'SELECT' });
assert.equal(calls.length, 2, 'Escape in a typing field does nothing');
ctx.hdAcctCardKey({ key: 'Enter', target: { tagName: 'BUTTON' }, preventDefault() {}, stopPropagation() {} });
assert.equal(calls.length, 2, 'only Escape closes');
assert.match(hd, /hdFocusSoon\(\['\[data-hd-otp-done\]'/, 'a successful reset keeps keyboard focus');
assert.match(hd, /\[data-hd-acct="reset"\]`, `\$\{pane\} \[data-hd-acct="unlock"\]/, 'a successful enable keeps keyboard focus');
const uiHtml = read('ui', 'index.html');
assert.match(uiHtml, /helpdesk\.js\?v=20261227-windows-settings-screens/, 'helpdesk.js version bumped');
console.log('modal overlays: ok');
