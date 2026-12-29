// Orientation tour and the shared modal stack. Synthetic data only.
//  1. Every tour step's target selector matches the page its route renders (dashboard, program page).
//  2. The step ids stay the same (a student mid-tour resumes by id) and "Step N of M" has a fixed M.
//  3. The SOC phase rows exist as a row holding the toggle, so the tour rings the whole row.
//  4. The live refresh counts the open tour as busy.
//  5. MntModal: inert follows modal layers, release is safe twice and when a node is removed
//     another way, Escape goes to the top layer only, Tab stays inside the top modal.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const PORTAL = path.join(__dirname, '..', 'portal');
const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
vm.runInContext('var MutationObserver = class { observe() {} disconnect() {} }; var requestAnimationFrame = () => 0;', ctx);
vm.runInContext(fs.readFileSync(path.join(PORTAL, 'm360-entry.js'), 'utf8'), ctx, { filename: 'm360-entry.js' });

const user = (slug, extra = {}) => ({
  userId: 'u1', email: 'a@test.invalid', firstName: 'Ana', name: 'Ana Test',
  trackCode: slug === 'soc-analyst' ? 'SOCAN' : 'HDESK',
  enrollments: [{ programSlug: slug, status: 'active', accessMode: 'full' }],
  remoteModuleProgress: {}, remoteVerifiedModuleProgress: {}, remoteModuleDetail: {},
  latestLabAttemptByKey: {}, openLabRedoFeedbackByLabKey: {}, openLabRedosByModuleKey: {},
  remoteCaseState: {}, studentMessages: [], ...extra,
});

// A compound selector is present in the html: #id, [attr], [attr="value"], or a tag name.
function compoundPresent(html, compound) {
  const id = compound.match(/^#([\w-]+)$/);
  if (id) return html.includes(`id="${id[1]}"`);
  const attr = compound.match(/^\[([\w-]+)(?:="([^"]*)")?\]$/);
  if (attr) return attr[2] === undefined ? new RegExp(`[\\s<]${attr[1]}(=|\\s|>)`).test(html) : html.includes(`${attr[1]}="${attr[2]}"`);
  if (/^[a-z]+$/.test(compound)) return html.includes(`<${compound}`);
  throw new Error(`test cannot check selector part: ${compound}`);
}
const selectorPresent = (html, selector) => selector.split(/\s+/).every((part) => compoundPresent(html, part));

// 1. targets exist on their route
const hd = user('it-support');
ctx.hd = hd;
const steps = JSON.parse(JSON.stringify(run('AcademyOrientation.stepTargets(hd)')));
const pages = {
  '#/portal': run('viewPortal(hd)'),
  '#/program/it-support': run("viewProgram(hd, 'it-support')"),
};
let checked = 0;
for (const step of steps) {
  if (!step.selectors.length) continue;
  const html = pages[step.hash];
  assert.ok(html, `no rendered page for ${step.id} (${step.hash})`);
  assert.ok(step.selectors.some((sel) => selectorPresent(html, sel)),
    `tour step "${step.id}": none of ${JSON.stringify(step.selectors)} found on ${step.hash}`);
  checked += 1;
}
assert.ok(checked === 6, `expected 6 anchored steps, checked ${checked}`);
// The Message Instructor step points at the header button, the Menu button as the phone fallback.
const help = steps.find((s) => s.id === 'academy-help');
assert.deepEqual(help.selectors, ['header [data-message-instructor]', 'header [data-menu-toggle]']);
// The module step rings the module's own button.
assert.equal(steps.find((s) => s.id === 'module-one').selectors[0], '#sec-curriculum [data-module-card] [data-module-primary-action]');

// 2. ids and the fixed step count per program
assert.deepEqual(steps.map((s) => s.id), [
  'welcome', 'academy-nav', 'academy-programs', 'academy-help', 'program-discovery', 'program-structure',
  'module-one', 'learn-it', 'review-gate', 'done']);
ctx.soc = user('soc-analyst');
const socSteps = JSON.parse(JSON.stringify(run('AcademyOrientation.stepTargets(soc)')));
assert.deepEqual(socSteps.map((s) => s.id), [
  'welcome', 'academy-nav', 'academy-programs', 'academy-help', 'program-discovery', 'program-structure',
  'module-one', 'learn-it', 'practice-it', 'prove-it', 'review-gate', 'done']);
// Click steps stay live and non-modal; only button steps with a dim backdrop are modal.
const modalIds = steps.filter((s) => s.advance === 'button' && s.dim).map((s) => s.id);
assert.deepEqual(modalIds, ['welcome', 'academy-nav', 'academy-programs', 'academy-help']);

// 3. the toggle sits inside .munified-phase-row, so closest('.munified-phase-row') finds the row
const appSource = fs.readFileSync(path.join(PORTAL, 'app.js'), 'utf8');
assert.match(appSource, /<div class="munified-phase-row">[\s\S]{0,400}data-munified-group-toggle data-munified-group-key="\$\{phase\.id\}"/);
assert.ok(socSteps.find((s) => s.id === 'prove-it').selectors[0].includes('data-munified-group-key="prove"'));

// 4. the open tour keeps the live refresh paused (the harness's page stub reports "draft" on its own,
// so silence LiveRefresh first to see the tour's own answer)
run('LiveRefresh.busyState = () => null');
assert.equal(run('(AcademyOrientation.isOpen = () => true, portalLiveBusy())'), 'viewing');

// 4a. Tour wording and style (2026-12-20): Title Case step titles, "Click" only, curly apostrophes and quotes.
const stepTitles = [...tourSourceText().matchAll(/^\s+title: '([^']+)',$/gm)].map((m) => m[1]);
function tourSourceText() { return fs.readFileSync(path.join(PORTAL, 'orientation.js'), 'utf8'); }
for (const title of ['Getting Around the Academy', 'Where Your Coursework Lives', 'Getting Help', 'This Is Your Program',
  'Your Training Begins Here', 'Graded Work Gets Reviewed', 'You’re Ready']) {
  assert.ok(stepTitles.includes(title), `tour step title "${title}"`);
}
const tourText = tourSourceText();
assert.ok(tourText.includes('Skip Orientation</button>'), 'Skip Orientation is Title Case');
assert.ok(tourText.includes('Click the highlighted button to continue.'), 'click hint says button and ends with a period');
assert.doesNotMatch(tourText, /\b(Press|Select) \$\{|Select it|Replies come back|highlighted control/, 'tour steps say Click, not Press or Select');
const copyLines = tourText.split('\n').filter((line) => line.includes('`') && !/^\s*(\/\/|\*|\/\*)/.test(line)).join('\n');
assert.doesNotMatch(copyLines, /"My Programs"|"Redo Requested"|[a-z]'(ll|re|s|t)\b/, 'tour copy uses curly quotes and apostrophes');
assert.match(tourText, /Your program has \$\{ctx\.moduleCount\} modules over \$\{ctx\.weeks\} week/, 'step 6 uses the plain wording');
// Step 4 (2026-12-20) names the dashboard's replies panel, so the dashboard every program's student sees
// (m360-entry.js's viewPortal) must carry it, under the heading the step names. Staff dashboards don't.
assert.match(tourText, /replies appear in “Your Conversations” at the bottom of this dashboard\./, 'step 4 names where replies appear');
assert.match(tourText, /click Message Instructor to send|Click Message Instructor in the account menu/, 'step 4 names Message Instructor in the account menu');
// Step 2 (2026-12-20) names the account menu the same way step 4 does.
assert.ok(tourText.includes('“My Programs” in the account menu always brings'), 'step 2 says "in the account menu"');
assert.ok(!tourText.includes('in the Menu'), 'step 2 no longer says "in the Menu"');
// Both Message Instructor forms (dashboard panel and account-menu pane) carry the plain warning (2026-12-20).
const appText = fs.readFileSync(path.join(PORTAL, 'app.js'), 'utf8');
const plainWarning = 'Don’t include personal information, like your phone number or home address, in your message. It’s against Academy policy.';
assert.equal(appText.split(plainWarning).length - 1, 2, 'both message forms show the plain personal-information warning');
assert.ok(!appText.includes('personally identifiable information (PII)'), 'the old PII warning is gone');
for (const [label, page] of [['Help Desk', pages['#/portal']], ['SOC', run('viewPortal(soc)')]]) {
  assert.ok(page.includes('id="mnt-student-messages"'), `${label} dashboard shows the replies panel`);
  assert.ok(page.includes('>Your Conversations</h2>'), `${label} dashboard panel heading matches step 4`);
}
ctx.staff = user('it-support', { isAdmin: true });
assert.ok(!run('viewPortal(staff)').includes('id="mnt-student-messages"'), 'staff dashboards have no replies panel');
ctx.replied = user('soc-analyst', { studentMessages: [
  { id: 'm1', thread_id: 't1', subject: 'Lab <help>', body: 'Question', sender_role: 'student', created_at: '2026-12-20T10:00:00Z' },
  { id: 'm2', thread_id: 't1', subject: 'Lab <help>', body: 'Reply text', sender_role: 'faculty', track_code: 'SOCAN', created_at: '2026-12-20T11:00:00Z' },
] });
const repliedPage = run('viewPortal(replied)');
assert.ok(repliedPage.includes('Reply text') && repliedPage.includes('Lab &lt;help&gt;'), 'a faculty reply is listed, escaped');
const tourCss = fs.readFileSync(path.join(PORTAL, 'orientation.css'), 'utf8');
assert.doesNotMatch(tourCss, /#475569/, 'tour body text uses a brand token');
const buttonSize = (cls) => new RegExp(`\\.${cls} \\{[^}]*font-size: ([\\d.]+rem)`).exec(tourCss)[1];
assert.equal(buttonSize('mnt-orient-back'), buttonSize('mnt-orient-next'), 'Back and Next are the same size');

// 4b. A target hidden by a resize (still connected, no client rects) is treated as missing: the
// ring hides and the card switches to the centred layout, and back again when it reappears.
const tourSource = fs.readFileSync(path.join(PORTAL, 'orientation.js'), 'utf8');
const placeFn = /const place = \(\) => \{[\s\S]*?\n    \};/.exec(tourSource)[0];
assert.match(placeFn, /const shown = isVisible\(target\);/, 'place() checks visibility, not only isConnected');
assert.match(placeFn, /if \(!shown\) \{\s*const now = resolveTarget\(step\);\s*if \(now && now !== target\) \{ mount\(ctx, steps, index, location\.hash \|\| hash\); return; \}/,
  'a hidden target whose step now has another visible control (the Menu button on a phone) re-mounts the step, so its ring and text match');
assert.match(placeFn, /classList\.toggle\('mnt-orient-card-center', !shown\)/, 'a hidden target centres the card');
assert.match(placeFn, /classList\.toggle\('mnt-orient-card-anchored', shown\)/, 'a visible target anchors the card again');

// 5. MntModal on a small fake page
function fakeEl(name) {
  const attrs = {};
  return {
    name, isConnected: true, hidden: false, offsetParent: {}, _focusables: [],
    setAttribute(k, v) { attrs[k] = String(v); }, removeAttribute(k) { delete attrs[k]; },
    hasAttribute: (k) => k in attrs, getAttribute: (k) => attrs[k], attrs,
    querySelectorAll() { return this._focusables; }, contains(el) { return el === this || this._focusables.includes(el); },
    focus() { fakeDoc.activeElement = this; }, getClientRects: () => [{}],
  };
}
const app = fakeEl('app');
const body = fakeEl('body');
const handlers = {};
const fakeDoc = {
  activeElement: body, body,
  getElementById: (id) => (id === 'app' ? app : null),
  querySelector: () => null,
  addEventListener: (type, fn) => { handlers[type] = fn; },
};
let sweepFn = null;
const sandbox = { document: fakeDoc, MutationObserver: class { constructor(fn) { sweepFn = fn; } observe() {} disconnect() {} } };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(PORTAL, 'modal-a11y.js'), 'utf8') + '\n;this.MntModal = MntModal;', sandbox);
const { MntModal } = sandbox;
assert.match(fs.readFileSync(path.join(PORTAL, 'modal-a11y.js'), 'utf8'), /FOCUSABLE = '[^']*summary'/, 'a <summary> (a collapsed fold in a dialog) is reachable by Tab');
const key = (k, extra = {}) => { let prevented = false; handlers.keydown({ key: k, target: fakeDoc.activeElement, defaultPrevented: false, preventDefault() { prevented = true; }, ...extra }); return prevented; };

const tourCard = fakeEl('tour'); const paneCard = fakeEl('pane');
const log = [];
const tour = MntModal.open(tourCard, { modal: false, onEscape: () => log.push('tour-escape'), restoreFocus: null });
assert.equal(app.hasAttribute('inert'), false, 'a non-modal layer leaves the page live');
const first = fakeEl('first'); const last = fakeEl('last');
paneCard._focusables = [first, last];
const pane = MntModal.open(paneCard, { onEscape: () => log.push('pane-escape'), restoreFocus: null });
assert.equal(app.hasAttribute('inert'), true, 'a modal layer makes #app inert');
assert.equal(fakeDoc.activeElement, first, 'focus moves to the first control');
key('Escape');
assert.deepEqual(log, ['pane-escape'], 'Escape goes to the top layer only');
// Tab at the last control wraps to the first; Shift+Tab at the first wraps to the last.
last.focus(); assert.equal(key('Tab'), true); assert.equal(fakeDoc.activeElement, first);
assert.equal(key('Tab', { shiftKey: true }), true); assert.equal(fakeDoc.activeElement, last);
pane.close(); pane.close(); // twice is safe
assert.equal(app.hasAttribute('inert'), false, 'closing the modal releases inert');
key('Escape');
assert.deepEqual(log, ['pane-escape', 'tour-escape'], 'the tour is the top layer again');
// Escape already handled elsewhere (the header Menu closed) is not acted on again; handled Escape is marked.
const before = log.length;
key('Escape', { defaultPrevented: true });
assert.equal(log.length, before, 'a handled Escape is ignored');
let marked = false; key('Escape', { preventDefault() { marked = true; } });
assert.equal(marked, true, 'MntModal marks the Escape it handled');
// A base layer (the tour) stays under a pane opened earlier.
const under = fakeEl('under'); const over = fakeEl('over'); const logB = [];
const paneFirst = MntModal.open(over, { onEscape: () => logB.push('pane'), restoreFocus: null });
const paneFocus = fakeDoc.activeElement;
const tourBase = MntModal.open(under, { modal: false, base: true, onEscape: () => logB.push('tour'), restoreFocus: null });
assert.equal(fakeDoc.activeElement, paneFocus, 'a base layer opened under a pane does not take focus');
key('Escape');
assert.deepEqual(logB, ['pane'], 'a base layer is not above an open pane');
paneFirst.close(); tourBase.close();
// A modal whose node is removed some other way is released by the sweep.
const stray = fakeEl('stray');
MntModal.open(stray, { restoreFocus: null });
assert.equal(app.hasAttribute('inert'), true);
stray.isConnected = false; sweepFn();
assert.equal(app.hasAttribute('inert'), false, 'a removed dialog cannot leave #app inert');
tour.close();
assert.equal(MntModal.isOpen(), false);
console.log('orientation-tour: ok');
