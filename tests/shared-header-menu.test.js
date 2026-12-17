// Shared header and module top bar (added 2026-12-03): below 1,024 px they show one Menu
// button, and the controls that already existed move into a panel. Slices the render functions
// out of portal/app.js and runs them in a vm, so no browser is needed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const src = fs.readFileSync('portal/app.js', 'utf8');
// Top-level functions in app.js close with a "}" at column 0.
const grab = (start) => {
  const from = src.indexOf(start);
  assert.ok(from >= 0, `found ${start}`);
  return src.slice(from, src.indexOf('\n}\n', from) + 3);
};
const code = [
  src.slice(src.indexOf('const esc = '), src.indexOf('/* ---', src.indexOf('const esc = '))),
  // Stubs: the name lookup and the progress numbers come from other parts of app.js.
  'function accountNameText(p) { return (p && p.fullName) || ""; }',
  'function programProgress(user, program) { return program.progress; }',
  grab('function accountChipHtml'), grab('function accountInitials'),
  src.slice(src.indexOf('const HEADER_MENU_ITEM'), src.indexOf('function headerMenuToggleHtml')),
  grab('function headerMenuToggleHtml'), grab('function headerMenuPanelHtml'),
  grab('function headerMenuUserHtml'), grab('function headerMenuItemsHtml'),
  grab('function header(user, options = {})'),
  grab('function moduleTopbarHdeskV2'), grab('function moduleTopbarModule'), grab('function moduleTopbarTitle'), grab('function moduleTopbar(user'),
].join('\n');
const ctx = vm.createContext({ location: { hash: '#/program/it-support/module/1' } });
vm.runInContext(code, ctx, { filename: 'app.js(slice)' });
const header = (u, o) => vm.runInContext('header', ctx)(u, o);
const topbar = (u, p, o) => vm.runInContext('moduleTopbar', ctx)(u, p, o);

const program = {
  slug: 'it-support', title: 'IT Help Desk', modules: {},
  progress: { done: 3, total: 12, percent: 25 },
};
const student = { username: '7226425008-HDESK', name: '7226425008-HDESK', fullName: 'Test Account', isAdmin: false, isInstructor: false };
const instructor = { username: '8816362175-HDINST', isAdmin: false, isInstructor: true, instructorTrackCodes: ['HDESK'] };
const admin = { username: 'admin', isAdmin: true, isInstructor: false };
const count = (html, re) => (html.match(re) || []).length;
const panelOf = (html) => html.match(/<div id="[a-z-]+-menu" data-menu-panel[^>]*>/)[0];

// Header, student on the program page: wide row first, then one Menu button and one hidden panel.
{
  const html = header(student, { program });
  assert.equal(count(html, /data-menu-toggle/g), 1, 'one Menu button');
  assert.equal(count(html, /data-menu-panel/g), 1, 'one panel');
  assert.equal(count(html, /data-action="signout"/g), 2, 'Sign Out in the wide row and in the panel');
  // The wide row's Sign Out comes first, so a test that takes the first one still gets a visible button.
  assert.ok(html.indexOf('data-action="signout"') < html.indexOf('data-menu-panel'));
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /aria-controls="mnt-header-menu"/);
  const panel = panelOf(html);
  assert.ok(/class="([^"]*)"/.exec(panel)[1].split(/\s+/).includes('hidden'), 'panel starts closed (plain hidden class)');
  // Never a display utility next to `hidden` (.claude/rules/ui-frontend.md).
  assert.doesNotMatch(panel, /\b(flex|inline-flex|block|grid)\b/);
  // Existing controls only.
  const menu = html.slice(html.indexOf('data-menu-panel'));
  for (const label of ['My Programs', 'Message Instructor', 'Transcript (PDF)', 'Evidence Report (PDF)', 'Progress Data (JSON)', 'Sign Out', '7226425008-HDESK', 'Test Account']) {
    assert.ok(menu.includes(label), `menu has ${label}`);
  }
  assert.doesNotMatch(menu, /Admin<|Course Dashboard/);
  // No duplicate element IDs between the wide Downloads list and the menu copy.
  assert.equal(count(html, /id="student-transcript-pdf-btn"/g), 1);
  assert.equal(count(html, /id="student-evidence-pdf-btn"/g), 1);
  // The wide row stays off phones; the Menu button stays off wide screens.
  // On the program page the wide row also holds Downloads, so it switches at 1,280 px (xl).
  assert.match(html, /class="hidden xl:flex items-center gap-2"/);
  assert.match(html, /data-menu-toggle[^>]*class="inline-flex xl:hidden/);
  assert.match(panelOf(html), /class="hidden xl:hidden /);
}

// Header without a program: no Downloads group. Instructor and admin get their own links, no student links.
{
  const plain = header(student);
  assert.match(plain, /class="hidden lg:flex items-center gap-2"/, 'other pages switch at 1,024 px (lg)');
  assert.match(plain, /data-menu-toggle[^>]*class="inline-flex lg:hidden/);
  assert.doesNotMatch(plain.slice(plain.indexOf('data-menu-panel')), /Downloads/);
  const ins = header(instructor);
  const insMenu = ins.slice(ins.indexOf('data-menu-panel'));
  assert.match(insMenu, /Course Dashboard/);
  assert.doesNotMatch(insMenu, /My Programs|Message Instructor/);
  const adm = header(admin);
  const admMenu = adm.slice(adm.indexOf('data-menu-panel'));
  assert.match(admMenu, />Admin</);
  assert.doesNotMatch(admMenu, /My Programs|Message Instructor/);
  assert.equal(count(header(null), /data-menu-/g), 0, 'signed-out header has no menu');
}

// Module top bar: one row on wide screens (no wrap), Menu on phones, progress bar labeled from the same numbers.
{
  const html = topbar(student, program);
  assert.doesNotMatch(html.slice(0, html.indexOf('data-menu-toggle')), /flex-wrap/, 'wide row never wraps');
  assert.equal(count(html, /data-menu-toggle/g), 1);
  assert.equal(count(html, /data-action="signout"/g), 2);
  assert.ok(html.indexOf('data-action="signout"') < html.indexOf('data-menu-panel'));
  assert.equal(count(html, /Program 3 \/ 12/g), 2, 'label in the wide row and in the menu');
  assert.match(html, /aria-label="Program progress: 3 of 12 modules, 25% complete"/);
  assert.match(html, />25%</);
  const menu = html.slice(html.indexOf('data-menu-panel'));
  for (const label of ['Message Instructor', 'Sign Out', '7226425008-HDESK']) assert.ok(menu.includes(label), `menu has ${label}`);
  assert.doesNotMatch(panelOf(html), /\b(flex|inline-flex|block|grid)\b/);
  // Sign Out matches the dashboard's size.
  assert.match(html, /text-sm font-semibold px-5 py-2 rounded-xl[^"]*"[^>]*>\s*Sign Out/);
  assert.match(topbar(student, program, { backHref: '#/x', backLabel: 'Back to Module 01' }), /Back to Module 01/);
}

// Wiring, run against a small fake DOM: the Menu button opens and closes the panel, Escape closes it even
// when focus is elsewhere, a click outside closes it, a click on a button inside returns focus to the Menu
// button, and Message Instructor does not steal focus.
assert.match(src, /querySelectorAll\('\[data-action="signout"\]'\)/);
assert.doesNotMatch(src, /querySelector\('\[data-action="signout"\]'\)/);
assert.match(src, /openInstructorMessagePane\(menuToggle \|\| messageInstructor\)/);
{
  const makeEl = (props = {}) => {
    const classes = new Set(props.classes || []);
    const attrs = { ...(props.attrs || {}) };
    const el = {
      id: props.id, tagName: props.tagName || 'DIV', listeners: {}, children: [],
      classList: {
        contains: (c) => classes.has(c),
        add: (c) => classes.add(c),
        toggle: (c, force) => { if (force === undefined ? !classes.has(c) : force) classes.add(c); else classes.delete(c); },
      },
      getAttribute: (k) => (k in attrs ? attrs[k] : null),
      setAttribute: (k, v) => { attrs[k] = String(v); },
      hasAttribute: (k) => k in attrs,
      addEventListener: (type, fn) => { (el.listeners[type] = el.listeners[type] || []).push(fn); },
      contains: (other) => other === el || el.children.includes(other),
      closest: () => el,
      focus: () => { doc.focused = el; },
    };
    return el;
  };
  const toggle = makeEl({ tagName: 'BUTTON', attrs: { 'aria-controls': 'p1', 'aria-expanded': 'false', 'data-menu-toggle': '' } });
  const panel = makeEl({ id: 'p1', classes: ['hidden', 'lg:hidden'], attrs: { 'data-menu-panel': '', 'data-menu-min': '1024' } });
  const download = makeEl({ tagName: 'BUTTON' });
  download.closest = (sel) => (/data-menu-panel/.test(sel) ? panel : download); // focus inside the panel
  const wideSignOut = makeEl({ tagName: 'BUTTON', attrs: { 'data-action': 'signout' } });
  wideSignOut.offsetParent = {};
  const message = makeEl({ tagName: 'BUTTON', attrs: { 'data-message-instructor': '' } });
  const link = makeEl({ tagName: 'A', attrs: { href: '#/program/it-support' } });
  const sameLink = makeEl({ tagName: 'A', attrs: { href: '#/portal' } });
  panel.children = [download, message, link, sameLink];
  const outside = makeEl();
  const doc = {
    listeners: {}, focused: null,
    addEventListener: (type, fn) => { (doc.listeners[type] = doc.listeners[type] || []).push(fn); },
    getElementById: (id) => (id === 'p1' ? panel : null),
    querySelectorAll: (sel) => {
      if (sel === '[data-menu-toggle]') return [toggle];
      if (sel === '[data-menu-panel]:not(.hidden)') return panel.classList.contains('hidden') ? [] : [panel];
      // Each panel carries its own breakpoint (data-menu-min).
      const byMin = sel.match(/^\[data-menu-panel\]\[data-menu-min="(\d+)"\]:not\(\.hidden\)$/);
      if (byMin) return panel.classList.contains('hidden') || panel.getAttribute('data-menu-min') !== byMin[1] ? [] : [panel];
      if (sel === 'header a[href="#/portal"], [data-action="signout"]') return [wideSignOut];
      throw new Error(`unexpected selector ${sel}`);
    },
    querySelector: (sel) => (sel === '[data-menu-toggle][aria-controls="p1"]' ? toggle : null),
  };
  const mediaListeners = [];
  const win = { requestAnimationFrame: (fn) => fn(), matchMedia: (q) => ({ media: q, addEventListener: (type, fn) => { if (type === 'change') mediaListeners.push({ q, fn }); } }) };
  const wctx = vm.createContext({ document: doc, location: { hash: '#/portal' }, window: win, requestAnimationFrame: (fn) => fn() });
  vm.runInContext([
    'let headerMenuDocumentWired = false;', 'let headerMenuFocusPanelId = null;', grab('function closeHeaderMenus'), grab('function wireHeaderMenus'),
  ].join('\n'), wctx);
  const wire = vm.runInContext('wireHeaderMenus', wctx);
  wire();
  assert.equal(doc.listeners.click.length, 1);
  assert.equal(doc.listeners.keydown.length, 1);
  const fire = (target, type, extra = {}) => {
    const ev = { type, target, key: extra.key };
    (target.listeners[type] || []).forEach((fn) => fn(ev));
    // Events bubble from a control up to its panel, then to the document.
    if (panel.children.includes(target)) (panel.listeners[type] || []).forEach((fn) => fn(ev));
    if (type === 'click' || type === 'keydown') (doc.listeners[type] || []).forEach((fn) => fn(ev));
  };
  const isOpen = () => !panel.classList.contains('hidden');

  fire(toggle, 'click');
  assert.ok(isOpen(), 'Menu button opens the panel');
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  fire(toggle, 'click');
  assert.ok(!isOpen(), 'Menu button closes it again');
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');

  fire(toggle, 'click');
  doc.focused = outside;
  fire(outside, 'keydown', { key: 'Escape' });
  assert.ok(!isOpen(), 'Escape closes the menu even with focus elsewhere');
  assert.equal(doc.focused, toggle, 'Escape returns focus to the Menu button');
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');

  fire(toggle, 'click');
  fire(outside, 'click');
  assert.ok(!isOpen(), 'a click outside closes the menu');

  fire(toggle, 'click');
  doc.focused = null;
  fire(download, 'click');
  assert.ok(!isOpen(), 'choosing a button closes the menu');
  assert.equal(doc.focused, toggle, 'focus returns to the Menu button');

  fire(toggle, 'click');
  doc.focused = null;
  fire(message, 'click');
  assert.ok(!isOpen(), 'Message Instructor closes the menu');
  assert.equal(doc.focused, null, 'Message Instructor does not take focus (its pane does)');

  fire(toggle, 'click');
  doc.focused = null;
  fire(link, 'click');
  assert.ok(!isOpen(), 'a link closes the menu');
  assert.equal(doc.focused, null, 'a link to another page leaves the page; no focus move');

  // A link to the page you are already on (#/portal while on #/portal) changes no hash, so nothing re-renders:
  // focus must go back to the Menu button.
  fire(toggle, 'click');
  doc.focused = sameLink;
  fire(sameLink, 'click');
  assert.ok(!isOpen(), 'a link to the current page closes the menu');
  assert.equal(doc.focused, toggle, 'a link to the current page returns focus to the Menu button');

  fire(outside, 'keydown', { key: 'Enter' });
  assert.ok(!isOpen());

  // Widening the screen past a menu breakpoint closes only the menu whose own breakpoint (data-menu-min) was
  // crossed and resets aria-expanded, so the live-refresh "viewing" check does not stay on. This panel's
  // line is 1,024 px (the program-page header uses 1,280 px).
  assert.deepEqual(mediaListeners.map((m) => m.q), ['(min-width: 1024px)', '(min-width: 1280px)']);
  for (const m of mediaListeners) {
    fire(toggle, 'click');
    assert.equal(toggle.getAttribute('aria-expanded'), 'true');
    m.fn({ matches: true });
    if (m.q.includes('1024')) {
      assert.ok(!isOpen(), `crossing ${m.q} closes the menu`);
      assert.equal(toggle.getAttribute('aria-expanded'), 'false', `crossing ${m.q} resets aria-expanded`);
    } else {
      assert.ok(isOpen(), `crossing ${m.q} leaves a 1,024 px menu open`);
      fire(toggle, 'click');
    }
  }

  // Focus inside the panel when the window widens moves to a visible header control, not lost.
  fire(toggle, 'click');
  (doc.listeners.focusin || []).forEach((fn) => fn({ target: download }));
  doc.activeElement = download;
  doc.focused = null;
  mediaListeners[0].fn({ matches: true });
  assert.equal(doc.focused, wideSignOut, 'focus moves to a visible header control');
  // Focus elsewhere: nothing moves.
  fire(toggle, 'click');
  (doc.listeners.focusin || []).forEach((fn) => fn({ target: outside }));
  doc.focused = null;
  mediaListeners[0].fn({ matches: true });
  assert.equal(doc.focused, null, 'focus outside the panel is left alone');

  // wireCommon runs again on every render (on a fresh header): the document listeners must not pile up.
  wire();
  assert.equal(doc.listeners.click.length, 1);
  assert.equal(doc.listeners.keydown.length, 1);
  assert.equal(mediaListeners.length, 2, 'breakpoint listeners are added once');
}

console.log('ok   shared header and module top bar menu');

// Help Desk Module 2's opt-in bar (2026-12-12): the logo, one account button and four menu items.
{
  const html = topbar(student, program, { variant: 'hdesk-v2', moduleNumber: 2 });
  assert.equal(count(html, /data-menu-toggle/g), 1);
  assert.equal(count(html, /data-menu-panel/g), 1);
  assert.ok(/class="([^"]*)"/.exec(panelOf(html))[1].split(/\s+/).includes('hidden'));
  assert.match(html, /href="#\/program\/it-support\/module\/2"[^>]*>.*Module Home/);
  assert.match(html, /href="#\/program\/it-support"[^>]*>.*Curriculum Home/);
  assert.equal(count(html, /data-message-instructor/g), 1);
  assert.equal(count(html, /data-action="signout"/g), 1);
  assert.doesNotMatch(html, /Back to Modules|Program \d/);
  assert.match(html, /<strong>Test Account<\/strong><span>7226425008-HDESK<\/span>/);
}
console.log('hdesk-v2 top bar: ok');

// Two menus on one page (Module 2: the account menu and Your Modules): the click that opens one
// must not close it again because the other was open.
{
  const make = (id, open) => {
    const classes = new Set(open ? [] : ['hidden']);
    const attrs = { 'aria-controls': id, 'aria-expanded': String(open) };
    const panel = { id, contains: () => false, classList: { contains: (c) => classes.has(c), add: (c) => classes.add(c) } };
    const toggle = { contains: (el) => el === toggle, getAttribute: (k) => attrs[k], setAttribute: (k, v) => { attrs[k] = v; } };
    return { panel, toggle };
  };
  const [first, second] = [make('a', true), make('b', true)];
  const clicks = [];
  const doc = {
    addEventListener: (type, fn) => { if (type === 'click') clicks.push(fn); },
    querySelectorAll: (sel) => (sel === '[data-menu-panel]:not(.hidden)' ? [first, second].map((m) => m.panel).filter((p) => !p.classList.contains('hidden')) : []),
    querySelector: (sel) => (sel.includes('"a"') ? first : second).toggle,
  };
  const wctx = vm.createContext({ document: doc, window: {} });
  vm.runInContext(['let headerMenuDocumentWired = false;', 'let headerMenuFocusPanelId = null;', grab('function wireHeaderMenus')].join('\n'), wctx);
  vm.runInContext('wireHeaderMenus()', wctx);
  clicks[0]({ target: second.toggle });
  assert.ok(first.panel.classList.contains('hidden'), 'the other menu closes');
  assert.equal(first.toggle.getAttribute('aria-expanded'), 'false');
  assert.ok(!second.panel.classList.contains('hidden'), 'the menu just opened stays open');
}
console.log('two menus on one page: ok');
