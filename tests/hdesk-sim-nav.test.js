'use strict';
// Help Desk simulator navigation, ticket data and labels (Part F of the UI fixes):
//
//   - the "back to ticket" chip on every screen while a ticket is open
//   - the SLA target a student reads agrees with the countdown
//   - the created time is the shift's time, not the browser's
//   - the practice queue lists the most urgent ticket first
//   - fields that had no label have one
//   - the left navigation can be used from the keyboard
//
// The simulator runs in a Node vm with a small fake DOM. Synthetic data only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UI = path.join(__dirname, '..', 'ui');
const SCRIPTS = ['coach-data.js', 'helpdesk-data.js', 'helpdesk.js', 'helpdesk-coaches.js'];
const SOURCES = SCRIPTS.map((name) => [name, fs.readFileSync(path.join(UI, name), 'utf8')]);
const SIM_URL = 'https://academy.test/sim/';

const store = () => {
  const map = new Map();
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
function element(id) {
  return {
    id, hidden: false, innerHTML: '', className: '', dataset: {}, value: '', listeners: {},
    classList: { add() {}, remove() {}, contains: () => false, toggle() {} },
    addEventListener() {}, querySelector: () => element(''), querySelectorAll: () => [], setAttribute() {}, focus() {},
  };
}

function sim(url, route = 'helpdesk/tickets') {
  const u = new URL(url);
  const location = { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash };
  const byId = new Map();
  const loaded = [];
  const body = element('body');
  body.appendChild = (el) => { if (el.id) byId.set(el.id, el); };
  const document = {
    readyState: 'loading', body, activeElement: null,
    addEventListener: (type, fn) => { if (type === 'DOMContentLoaded') loaded.push(fn); },
    getElementById: (id) => byId.get(id) || null, createElement: () => element(''),
    querySelector: () => null, querySelectorAll: () => [],
  };
  const state = { route };
  const ctx = {
    console, URL, URLSearchParams, JSON, Math, Date, location, document,
    history: { state: null, replaceState: (s, t, next) => { const n = new URL(next, u.origin); location.pathname = n.pathname; location.search = n.search; location.hash = n.hash; } },
    localStorage: store(), sessionStorage: store(),
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    opener: null, closed: false, close() {}, focus() {}, confirm: () => true,
    addEventListener() {}, removeEventListener() {},
    toast() {}, render: () => {}, currentRoute: () => state.route,
    escHtml: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    VIEWS: new Proxy({}, { get: (views, name) => views[name] || (() => '') }),
    PORTALS: [], CLOUD_NAV: [], NAV: {}, PORTAL_CONTEXT: {}, CLOUD_HIGHLIGHT: {}, CLOUD_APP_ROUTE: {},
  };
  ctx.window = ctx;
  ctx.navigate = (hash) => { location.hash = hash; };
  vm.createContext(ctx);
  for (const [name, source] of SOURCES) vm.runInContext(source, ctx, { filename: name });
  loaded.forEach((fn) => fn());
  const run = (code) => vm.runInContext(code, ctx);
  return { run, state, view: (name) => run(`VIEWS[${JSON.stringify(name)}]()`) };
}
const practice = () => sim(`${SIM_URL}?practice=its-01&student=student-simnav01#/helpdesk/tickets`);

// A fake page: a header with an optional actions box. insertAdjacentHTML records what was added.
function fakeMain(actionsHtml) {
  const added = [];
  const actions = actionsHtml === null ? null : { innerHTML: actionsHtml, insertAdjacentHTML: (where, html) => added.push(['actions', where, html]) };
  const header = { querySelector: () => actions, insertAdjacentHTML: (where, html) => added.push(['header', where, html]) };
  return { main: { querySelector: (sel) => (sel === '.page-header' ? header : null) }, added };
}

function testChip() {
  const s = practice();
  // No ticket opened yet: no chip.
  let page = fakeMain('');
  s.run('hdAfterMount')(page.main);
  assert.equal(page.added.length, 0, 'no chip before a ticket is opened');

  s.run("hdSelectTicket('HD-2152')");
  s.state.route = 'helpdesk/windows';
  page = fakeMain('<button>x</button>');
  s.run('hdAfterMount')(page.main);
  assert.equal(page.added.length, 1);
  assert.match(page.added[0][2], /data-hd-ticket-chip onclick="hdTicketChipGo\('HD-2152'\)"/);
  // The chip returns without clearing a state choice the student has not applied.
  s.run("hdPendingState = { status:'Resolved' }; hdTicketChipGo('HD-2152')");
  assert.equal(s.run('hdPendingState.status'), 'Resolved');
  assert.equal(s.run('hdState.selectedTicketId'), 'HD-2152');
  // A screen's own back button (hdSelectTicket) keeps it too, but another ticket starts clean.
  s.run("hdSelectTicket('HD-2152')");
  assert.equal(s.run('hdPendingState.status'), 'Resolved', 'same ticket keeps the choice');
  s.run("hdSelectTicket('HD-2151')");
  assert.equal(s.run('Object.keys(hdPendingState).length'), 0, 'another ticket clears it');
  s.run("hdSelectTicket('HD-2152')");
  assert.match(page.added[0][2], /← HD-2152<\/button>/);
  assert.equal(page.added[0][1], 'afterbegin', 'the chip comes first in the actions');

  // A screen with no actions box gets one.
  page = fakeMain(null);
  s.run('hdAfterMount')(page.main);
  assert.equal(page.added[0][0], 'header');
  assert.match(page.added[0][2], /class="page-actions"/);

  // A SOC screen gets none, even with a Help Desk ticket open.
  s.state.route = 'defender/home';
  page = fakeMain('');
  s.run('hdAfterMount')(page.main);
  assert.equal(page.added.length, 0, 'none outside Help Desk');
  s.state.route = 'helpdesk/windows';

  // The ticket itself, and a screen that already has its own button back, get no second one.
  s.state.route = 'helpdesk/ticket';
  page = fakeMain('');
  s.run('hdAfterMount')(page.main);
  assert.equal(page.added.length, 0, 'none on the ticket');
  s.state.route = 'helpdesk/event-viewer';
  page = fakeMain(`<button onclick="hdSelectTicket('HD-2152')">← HD-2152</button>`);
  s.run('hdAfterMount')(page.main);
  assert.equal(page.added.length, 0, 'no second button back to the same ticket');

  // It changes nothing the lab records.
  assert.equal(s.run('hdState.openedTicketId'), 'HD-2152');
}

// The back arrow moves into its own span; the button still reads the same, and runs only once.
function testBackArrowAccent() {
  const text = { nodeType: 3, data: '← Queue' };
  const nodes = [text];
  const button = {
    get firstChild() { return nodes[0]; },
    ownerDocument: { createElement: () => ({ nodeType: 1 }) },
    insertBefore: (node) => nodes.unshift(node),
  };
  const main = { querySelectorAll: () => [button] };
  const accent = practice().run('hdAccentArrows');
  accent(main);
  accent(main);
  assert.equal(nodes.length, 2);
  assert.equal(nodes[0].className, 'hd-arrow');
  assert.equal(nodes[0].textContent + text.data, '← Queue');
}

function testSlaTargetAgreesWithCountdown() {
  const s = practice();
  const check = (id, priority, text, minutes) => {
    const ticket = s.run(`hdTicketById('${id}')`);
    assert.equal(ticket.priority, priority, `${id} priority`);
    assert.equal(s.run(`hdSlaTargetText(hdTicketById('${id}'))`), text, `${id} target text`);
    assert.equal(s.run(`hdSlaMinutes(hdTicketById('${id}'))`), minutes, `${id} countdown uses the same number`);
  };
  check('SEC-2153', 'P2', '8 hours', 480);
  check('HD-2152', 'P3', '2 business days', 1080);
  check('HD-2151', 'P4', '5 business days', 2700);
  // The saved record keeps the ticket's own text.
  assert.equal(s.run("hdTicketById('SEC-2153').sla"), '8 hours');
  // No priority yet: the old text, never an invented target.
  assert.equal(s.run("hdSlaTargetText({ priority:'', sla:'' })"), 'Not set');
  assert.equal(s.run("hdSlaTargetText({ priority:'P1', sla:'' })"), '4 hours');
}

function testTicketScreenShowsShiftTimeAndSla() {
  const s = practice();
  s.run("hdSelectTicket('SEC-2153')");
  const html = s.view('helpdesk/ticket');
  assert.match(html, /<span>SLA target<\/span><strong>8 hours<\/strong>/);
  // The countdown counts down from the same 8 hours (created 4 minutes before the shift start).
  assert.match(html, /hd-badge ok">7h \d+m left</, 'countdown starts from 8 hours');
  assert.match(html, /<span>Created<\/span><strong>(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d\d:\d\d<\/strong>/, 'shift time, not the browser locale');
}

function testQueueMostUrgentFirst() {
  const s = practice();
  const html = s.view('helpdesk/tickets');
  // Each row names its ticket twice (click and Enter); keep the first, in row order.
  const ids = [...new Set([...html.matchAll(/hdSelectTicket\('([^']+)'\)/g)].map((m) => m[1]))];
  assert.ok(ids.length >= 4, 'the queue lists the set');
  const rank = (id) => ({ P1: 1, P2: 2, P3: 3, P4: 4, P5: 5 })[s.run(`hdTicketById('${id}').priority`)] || 9;
  for (let i = 1; i < ids.length; i += 1) assert.ok(rank(ids[i - 1]) <= rank(ids[i]), `${ids[i - 1]} before ${ids[i]}`);
  assert.equal(ids[0], 'SEC-2153', 'the P2 ticket is on top');
  // Display only: the saved ticket order is untouched.
  assert.equal(JSON.stringify(s.run('hdState.tickets.map(t => t.id)').slice().sort()), JSON.stringify(ids.slice().sort()));
}

function testFieldsHaveLabels() {
  const s = practice();
  s.run("hdSelectTicket('HD-2152')");
  const html = s.view('helpdesk/ticket');
  for (const id of ['hd-note-input', 'hd-diagnosis']) {
    assert.ok(html.includes(`id="${id}"`), `${id} is on the screen`);
    assert.ok(new RegExp(`<label class="hd-sr-label" for="${id}">[^<]+</label>`).test(html), `${id} has a label`);
  }
  // The simulator's search box in the top bar has a name too.
  const indexHtml = fs.readFileSync(path.join(UI, 'index.html'), 'utf8');
  assert.match(indexHtml, /<input id="global-search"[^>]*aria-label="[^"]+"/);
  // Every label that points at a field points at one that exists.
  for (const m of html.matchAll(/<label class="hd-sr-label" for="([^"]+)"/g)) assert.ok(html.includes(`id="${m[1]}"`), `${m[1]} exists`);
}

function testLeftNavIsKeyboardReachable() {
  const app = fs.readFileSync(path.join(UI, 'app.js'), 'utf8');
  // Both nav builders give each item a role, a tab stop and Enter / Space.
  assert.equal((app.match(/role="link" tabindex="0" aria-label="[^"]*" onkeydown="navItemKey\(event/g) || []).length, 2, 'cloud pane items and nav items');
  // The name stays when the rail is collapsed and the visible label is hidden.
  assert.equal((app.match(/role="link" tabindex="0" aria-label="\$\{escHtml\(item\.label\)\}"/g) || []).length, 2, 'both builders name the item');
  // The message box exists, empty, before the first message.
  assert.match(app, /function toastRegion\(\)/);
  assert.match(app, /hdAfterMount\(main\);\s*toastRegion\(\);/);
  assert.match(app, /function navItemKey\(event, route\)[\s\S]*event\.key !== 'Enter' && event\.key !== ' '/);
  // The nav is redrawn on every page change, so focus is given back to the same item.
  assert.match(app, /restoreNavFocus\(pane, focusedRoute\)/);
  const css = fs.readFileSync(path.join(UI, 'styles.css'), 'utf8');
  assert.match(css, /\.pane-list li\[tabindex\]:focus-visible/);
}

function testCourseworkIsInTheTopBar() {
  const coach = fs.readFileSync(path.join(UI, 'coach.js'), 'utf8');
  assert.match(coach, /querySelector\('#topbar \.topbar-right'\)/);
  assert.match(coach, /mnt-exit-topbar/);
  assert.match(coach, /#mnt-corner-dock, #mnt-exit-btn/, 'the coach lock still lets the button work');
  // The lock also holds for Enter and Space on a nav item.
  assert.match(coach, /addEventListener\('keydown', guardNavKey, true\)/);
  assert.match(coach, /function guardNavKey[\s\S]*li\[role="link"\][\s\S]*guardClick\(event\)/);
}

function testPhoneNoticeReturnsToCourseModule() {
  for (const [coach, module] of [['hd-m10', 2], ['hd-m11', 3], ['hd-m02-server', 4]]) {
    const s = sim(`${SIM_URL}?coach=${coach}#/helpdesk/tickets`);
    assert.equal(s.run('hdPhoneNoticeBackHref()'), `https://academy.test/#/program/it-support/module/${module}`, coach);
  }
  assert.equal(practice().run('hdPhoneNoticeBackHref()'), 'https://academy.test/#/program/it-support/module/1');
  const unknown = sim(`${SIM_URL}?coach=hd-m99#/helpdesk/tickets`);
  assert.equal(unknown.run('hdPhoneNoticeBackHref()'), 'https://academy.test/#/program/it-support');
}

function testPhoneNoticeEscapesRequiredCoachLock() {
  const coach = fs.readFileSync(path.join(UI, 'coach.js'), 'utf8');
  const start = coach.indexOf('  function guardClick(event) {');
  const end = coach.indexOf('  // Enter or Space', start);
  assert.ok(start !== -1 && end > start, 'coach click guard found');
  const context = { requiredStep: () => ({ require: true, target: '#required' }) };
  vm.createContext(context);
  vm.runInContext(`${coach.slice(start, end)}\nthis.guardClick = guardClick;`, context);
  function click(isNotice) {
    let prevented = false;
    const target = { nodeType: 1, closest: (selector) => isNotice && selector.includes('.hd-phone-notice') ? {} : null };
    context.guardClick({ target, preventDefault() { prevented = true; }, stopPropagation() {} });
    return prevented;
  }
  assert.equal(click(true), false, 'the phone notice Back link remains usable');
  assert.equal(click(false), true, 'other controls remain locked during a required step');
}

// The SOC course shares the simulator; its labs are not blocked.
function testPhoneNoticeLeavesSocLabsAlone() {
  const s = sim(`${SIM_URL}?coach=m01#/entra/sign-in-logs`, 'entra/sign-in-logs');
  assert.equal(s.run(`(() => {
    let shown = 0;
    document.body.appendChild = () => { shown += 1; };
    window.matchMedia = () => ({ matches: true });
    hdPhoneNoticeMount();
    return shown;
  })()`), 0);
}

// On a phone a lab tab shows only the notice and its button; the rest is hidden.
function testPhoneNoticeBlocksTheLab() {
  const s = sim(`${SIM_URL}?practice=its-01#/windows/desktop`, 'windows/desktop');
  const out = s.run(`(() => {
    const node = () => ({ attrs: {}, hasAttribute(n) { return n in this.attrs; }, setAttribute(n, v) { this.attrs[n] = v; }, removeAttribute(n) { delete this.attrs[n]; }, querySelector: () => null });
    let shown;
    const classes = new Set();
    document.documentElement = { classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) } };
    window.scrollTo = () => {};
    document.body.appendChild = (el) => { shown = el; };
    document.createElement = node;
    let asked;
    window.matchMedia = (query) => { asked = query; return { matches: true }; };
    hdPhoneNoticeMount();
    return { asked, html: shown.innerHTML, blocked: classes.has('hd-phone-blocked') };
  })()`);
  assert.ok(out.blocked, 'the page is marked blocked');
  assert.equal(out.asked, '(max-width: 767px)', 'width only, so a tablet or laptop never gets the message');
  const css = fs.readFileSync(path.join(UI, 'styles.css'), 'utf8');
  assert.match(css, /html\.hd-phone-blocked body > :not\(\.hd-phone-notice\)[^{]*\{ display: none !important; \}/, 'the lab itself is hidden');
  assert.match(css, /html\.hd-phone-blocked body \{[^}]*overflow: hidden/, 'scrolling is locked');
  assert.match(out.html, />Labs Need a Laptop or Desktop<\/h2><p>Labs are completed on a laptop or desktop\. Open it on a laptop or desktop to work through this lab\.<\/p>/);
  assert.equal(out.html.match(/<(a|button|input)\b/g).length, 1, 'one control only');
  assert.match(out.html, />Return to Module<\/a>/);
}

const tests = { testPhoneNoticeLeavesSocLabsAlone, testPhoneNoticeBlocksTheLab, testChip, testBackArrowAccent,testSlaTargetAgreesWithCountdown, testTicketScreenShowsShiftTimeAndSla, testQueueMostUrgentFirst, testFieldsHaveLabels, testLeftNavIsKeyboardReachable, testCourseworkIsInTheTopBar, testPhoneNoticeReturnsToCourseModule, testPhoneNoticeEscapesRequiredCoachLock };
let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log(`ok - ${name}`); } catch (error) { failed += 1; console.log(`not ok - ${name}`); console.log(error && error.stack ? error.stack : error); }
}
if (failed) { console.log(`${failed} of ${Object.keys(tests).length} failed`); process.exit(1); }
console.log(`hdesk-sim-nav: ${Object.keys(tests).length} tests passed`);
