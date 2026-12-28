'use strict';
/* Help Desk simulator: Module 2 (key its-10), the Assets screen and request
 * tools (ui/helpdesk.js "Assets and request tools"): Records with related
 * items, Stock and Software Licenses, the Assets menu entry, Configuration item
 * search, the checklist, tasks, purchase requests, the vendor case, the
 * incident report, a record to read, and tickets that join later.
 *
 * Everything is tried on test-only tickets and sets defined here (HD-93xx, TEST
 * text), never in ui/helpdesk-data.js. No Module 2 content. Older tickets are
 * pinned against master. Added 2026-12-28. */
process.env.TZ = 'UTC';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UI = path.join(__dirname, '..', 'ui');
const read = (name) => fs.readFileSync(path.join(UI, name), 'utf8');
const sha = (text) => crypto.createHash('sha256').update(String(text)).digest('hex').slice(0, 16);
const FIXED = Date.parse('2026-08-19T13:05:00Z');
class FixedDate extends Date {
  constructor(...args) { if (args.length) super(...args); else super(FIXED); }
  static now() { return FIXED; }
}
function seededMath() {
  let seed = 11;
  const math = Object.create(Math);
  math.random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  return math;
}
const store = () => {
  const map = new Map();
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
let helpdeskSource = null;
function sim({ url = 'https://academy.test/sim/#/helpdesk/tickets', withTest = true, local = store(), proveData = null } = {}) {
  const u = new URL(url);
  const toasts = [];
  const inputs = {};
  const ctx = {
    console, URL, URLSearchParams, JSON, Math: seededMath(), Date: FixedDate,
    location: { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash },
    document: { readyState: 'complete', activeElement: null, getElementById: (id) => (id in inputs ? { value: inputs[id] } : null), addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
    localStorage: local, sessionStorage: store(),
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    addEventListener() {}, removeEventListener() {}, confirm: () => true,
    toast: (text) => toasts.push(text), render: () => {}, navigate: (hash) => { ctx.location.hash = hash; },
    escHtml: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    VIEWS: {}, PORTALS: [], CLOUD_NAV: [], NAV: {}, PORTAL_CONTEXT: {}, CLOUD_HIGHLIGHT: {}, CLOUD_APP_ROUTE: {},
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('helpdesk-data.js'), ctx, { filename: 'helpdesk-data.js' });
  if (withTest) addTestData(ctx, proveData);
  vm.runInContext(helpdeskSource || read('helpdesk.js'), ctx, { filename: 'helpdesk.js' });
  const run = (code) => vm.runInContext(code, ctx);
  const j = (value) => JSON.stringify(value);
  const json = (code) => JSON.parse(run(`JSON.stringify(${code}) || "null"`));
  return {
    ctx, toasts, inputs, run, json, local,
    call: (name, ...args) => run(`${name}(${args.map((a) => j(a)).join(',')})`),
    open: (id) => { run(`hdSelectTicket(${j(id)})`); return run("VIEWS['helpdesk/ticket']()"); },
    assets: () => run("VIEWS['helpdesk/assets']()"),
    menu: () => run('NAV.helpdesk.map((item) => item.route)').includes('#/helpdesk/assets'),
    ids: () => [...run('hdState.tickets.map((t) => t.id)')],
    ticket: (id) => json(`hdTicketById(${j(id)})`),
    progress: (id) => json(`hdConsoleProgress(${j(id)})`),
    rule: (id, rule) => run(`hdConsoleRule(hdTicketById(${j(id)}), ${j(rule)})`),
  };
}
const SET = 'test-assets';
function assetSim(local) {
  const tab = sim({ local });
  if (!local) assert.equal(tab.run(`hdUseTicketSet('${SET}')`), true);
  return tab;
}

/* ---------- Test-only data ---------- */
const DATA = {
  assets: [
    { tag: 'TL-0001', type: 'Laptop', model: 'TEST Book', serial: 'SER-0001', assignedTo: 'TEST Dana Poe', location: 'TEST HQ', status: 'In use', warrantyEnds: '2027-01-01', ownership: 'Leased', vendor: 'TEST Vendor', contract: 'C-1' },
    { tag: 'TL-0002', type: 'Laptop', model: 'TEST Book', serial: 'SER-0002', location: 'TEST Store', status: 'In stock' },
    { tag: 'TP-0003', type: 'Printer', model: 'TEST Jet', serial: 'SER-0003', location: 'TEST HQ', status: 'In repair', refuse: { assign: { text: 'TEST wipe it first', critical: true } } },
    { name: 'TEST phone service', type: 'Service', status: '' },
  ],
  relationships: [{ from: 'TL-0001', type: 'Depends on', to: 'TEST phone service' }],
  locations: ['TEST Desk'],
  stock: [
    { item: 'TEST headset', count: 2, reorder: 1, shelf: 'A1' },
    { item: 'TEST dock', count: 0, reorder: 1, shelf: 'A2', refuse: { checkIn: { text: 'TEST never mark returned what you did not see', critical: true } } },
  ],
  licenses: [
    { name: 'TEST Draw', owned: 2, assigned: 1, renewal: '2027-02-01', holders: ['TEST Lee Ray'] },
    { name: 'TEST Full', owned: 1, assigned: 1, holders: ['TEST Lee Ray'] },
  ],
};
const base = (spec) => ({
  department: 'Operations', category: 'Incident', subcategory: 'General', priority: 'P4', businessImpact: '', sla: '',
  createdMinutesAgo: 10, symptoms: [], logs: [], systemState: [], plausibleCauses: [], correctPath: [],
  hiddenRootCause: '', expectedResolution: '', escalationCriteria: [], ownSet: true, requester: 'TEST Dana Poe', ...spec,
});
const matrix = { impact: '3', urgency: '3' };
const classify = { categories: { Hardware: ['Laptop'] } };
const TICKETS = [
  base({ id: 'HD-9301', description: 'TEST laptop', console: {
    matrix, classify, assets: true, ciSearch: { feedback: { 'TL-0002': 'TEST that one works' } },
    purchase: { number: 'RITM9000001' }, vendorCase: { vendor: 'TEST Vendor', number: 'CASE-1', visit: 'TEST engineer by Friday' },
    refuse: { resolve: 'TEST nothing is fixed yet', group: { 'Network Operations': 'TEST nothing points at the network' }, hold: { 'Awaiting Caller': { text: 'TEST you are not waiting on them', critical: true } } },
  } }),
  base({ id: 'HD-9302', description: 'TEST new starter', console: {
    matrix, assets: true, request: { number: 'RITM9000002', item: 'TEST onboarding', requestedFor: 'TEST Dana Poe', approver: 'TEST Lee Ray' },
    checklist: { title: 'TEST checklist', rows: [
      { id: 'laptop', text: 'TEST laptop row', owner: 'Service Desk', state: 'Open' },
      { id: 'dock', text: 'TEST dock row', owner: 'Service Desk', state: 'In progress', refuse: 'TEST one item is still waiting' },
      { id: 'server', text: 'TEST server row', owner: 'Desktop Support', state: 'Open' },
    ] },
    tasks: { fields: [{ id: 'server', label: 'Server' }] },
  } }),
  base({ id: 'HD-9303', description: 'TEST report', console: {
    matrix, classify, report: { number: 'INC-TEST', history: 'HD-9304', parts: [
      { id: 'what', label: 'What happened' }, { id: 'when', label: 'When' }, { id: 'done', label: 'What was done' },
      { id: 'cause', label: 'Cause', locked: 'Owner: TEST team' },
    ], checks: [
      { part: '*', avoid: 'because', text: 'TEST leave the cause out' },
      { part: 'when', times: 3, text: 'TEST give three times' },
      { part: 'done', everyTime: true, text: 'TEST each action needs its time' },
    ] },
  } }),
  base({ id: 'HD-9304', description: 'TEST old incident', status: 'Resolved', resolution: 'TEST fixed', closureCode: 'Solved (Permanently)', console: { readOnly: true, link: true, history: [{ time: 'Mon 08:12', action: 'TEST calls started to fail' }] } }),
  base({ id: 'HD-9305', description: 'TEST joins on escalate', console: { matrix } }),
  base({ id: 'HD-9306', description: 'TEST joins next day', console: { matrix } }),
];
const SETS = {
  [SET]: {
    title: 'TEST assets', tickets: TICKETS.map((t) => t.id), now: '2026-08-19T13:05:00Z',
    users: [{ id: 'u-t1', name: 'TEST Dana Poe' }, { id: 'u-t2', name: 'TEST Lee Ray' }],
    joins: { 'HD-9305': { ticket: 'HD-9302', status: 'Escalated' }, 'HD-9306': { nextDay: 1 } },
    ...DATA,
  },
};
function addTestData(ctx, proveData) {
  ctx.__test = { tickets: TICKETS, sets: SETS, proveData };
  vm.runInContext(`__test.tickets.forEach((t) => HD_TICKET_TEMPLATES.push(hdTicket(JSON.parse(JSON.stringify(t)))));
    Object.assign(HD_COACHED_SETS, JSON.parse(JSON.stringify(__test.sets)));
    if (__test.proveData) Object.assign(HD_PROVE_SHIFTS['its-10'], JSON.parse(JSON.stringify(__test.proveData)));`, ctx);
}

/* ---------- Older tickets: exactly as on master ----------
 * Module 1's HD-2150, Module 5's HD-2180 and Module 2's HD-2158, each in its
 * coached set. Made with
 * `node tests/hdesk-m02-console-assets.test.js --print-pins --ref origin/master`.
 * Re-run that when a later change to these tickets' content is meant. */
const OLDER = { 'HD-2150': null, 'HD-2180': null, 'HD-2158': null };
function olderSim(id) {
  const tab = sim({ withTest: false });
  if (!tab.ids().includes(id)) {
    const key = Object.keys(tab.json('HD_COACHED_SETS')).find((k) => tab.json(`HD_COACHED_SETS['${k}'].tickets`).includes(id));
    assert.ok(key, `${id} is in a coached set`);
    assert.equal(tab.call('hdUseTicketSet', key), true);
  }
  return tab;
}
const pinOf = (id) => { const tab = olderSim(id); return sha([tab.open(id), tab.run("VIEWS['helpdesk/dashboard']()")].join('\n')); };
if (process.argv.includes('--print-pins')) {
  const at = process.argv.indexOf('--ref');
  if (at > -1) helpdeskSource = childProcess.execFileSync('git', ['show', `${process.argv[at + 1]}:ui/helpdesk.js`], { cwd: path.join(__dirname, '..'), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  console.log(JSON.stringify(Object.fromEntries(Object.keys(OLDER).map((id) => [id, pinOf(id)]))));
  process.exit(0);
}
const PINS = require('./hdesk-m02-console-assets.pins.json');

function testOlderTicketsUnchanged() {
  for (const id of Object.keys(OLDER)) {
    assert.equal(pinOf(id), PINS[id], `${id} renders as on master`);
    const tab = olderSim(id);
    tab.open(id);
    assert.equal(tab.menu(), false, `${id}: no Assets menu entry`);
    assert.match(tab.assets(), /Not available in this shift/);
    tab.run('hdSave()');
    assert.equal(tab.run('hdState.assetBook'), undefined, `${id}: nothing new saved`);
    const progress = tab.progress(id) || {};
    for (const key of ['assets', 'checklist', 'purchase', 'tasks', 'vendorCase', 'report']) assert.equal(key in progress, false, `${id}: no ${key} progress`);
  }
}

function testAssetsScreen() {
  const tab = assetSim();
  assert.equal(tab.menu(), true);
  tab.open('HD-9301');
  let page = tab.assets();
  for (const tag of ['TL-0001', 'TL-0002', 'TP-0003', 'TEST phone service']) assert.ok(page.includes(tag), tag);
  tab.call('hdAssetFilter', 'status', 'In stock');
  page = tab.assets();
  assert.ok(page.includes('TL-0002') && !page.includes('data-hd-asset-row="TL-0001"'));
  tab.call('hdAssetFilter', 'status', '');
  tab.call('hdAssetFilter', 'query', 'dana');
  page = tab.assets();
  assert.ok(page.includes('data-hd-asset-row="TL-0001"') && !page.includes('data-hd-asset-row="TL-0002"'));

  tab.call('hdAssetOpen', 'TL-0001');
  page = tab.assets();
  assert.match(page, /Related Items/);
  assert.match(page, /Depends on: <button/);
  assert.match(page, /Leased from TEST Vendor, contract C-1/);
  assert.equal(tab.rule('HD-9301', { assetOpened: 'TL-0001' }), true);
  tab.call('hdAssetOpen', 'TEST phone service');
  assert.match(tab.assets(), /Used by: <button/);
  assert.doesNotMatch(tab.assets(), /Update the Record/, 'a record with no status is read only');

  // Check the laptop in: no user, In stock, a new location.
  tab.call('hdAssetOpen', 'TL-0001');
  Object.assign(tab.inputs, { 'hd-asset-user': '', 'hd-asset-status': 'In stock', 'hd-asset-location': 'TEST Desk' });
  tab.call('hdAssetSave', 'TL-0001');
  assert.equal(tab.rule('HD-9301', { asset: { id: 'TL-0001', assignedTo: '', status: 'In stock', location: 'test desk' } }), true);
  assert.ok(tab.ticket('HD-9301').troubleshootingHistory.some((row) => row.action.startsWith('Asset TL-0001 saved')));
  // A refused assignment changes nothing and is kept for "Check my work".
  tab.call('hdAssetOpen', 'TP-0003');
  Object.assign(tab.inputs, { 'hd-asset-user': 'TEST Lee Ray', 'hd-asset-location': 'TEST HQ' });
  delete tab.inputs['hd-asset-status'];
  tab.call('hdAssetSave', 'TP-0003');
  assert.equal(tab.rule('HD-9301', { asset: { id: 'TP-0003', assignedTo: '' } }), true);
  assert.match(tab.assets(), /TEST wipe it first/);
  assert.deepEqual(tab.ticket('HD-9301').consoleState.critical.map((c) => c.id), ['refused:assign:TP-0003']);

  tab.call('hdAssetTab', 'stock');
  tab.call('hdStockMove', 'TEST headset', -1);
  assert.equal(tab.rule('HD-9301', { stock: { item: 'TEST headset', change: -1 } }), true);
  tab.call('hdStockMove', 'TEST dock', -1);
  assert.equal(tab.toasts.at(-1), 'Stock shows 0. Nothing can be issued.');
  tab.call('hdStockMove', 'TEST dock', 1);
  assert.equal(tab.toasts.at(-1), 'TEST never mark returned what you did not see');
  assert.equal(tab.rule('HD-9301', { stock: { item: 'TEST dock', change: 0 } }), true);

  tab.call('hdAssetTab', 'licenses');
  tab.inputs['hd-license-user-1'] = 'TEST Dana Poe';
  tab.call('hdLicenseMove', 1, 'assign');
  assert.equal(tab.toasts.at(-1), 'No license is free. Raise a purchase request.');
  tab.inputs['hd-license-user-0'] = 'TEST Dana Poe';
  tab.call('hdLicenseMove', 0, 'assign');
  assert.equal(tab.rule('HD-9301', { license: { name: 'TEST Draw', assignedTo: 'TEST Dana Poe' } }), true);
  tab.inputs['hd-license-user-0'] = 'TEST Lee Ray';
  tab.call('hdLicenseMove', 0, 'release');
  assert.equal(tab.rule('HD-9301', { license: { name: 'TEST Draw', releasedFrom: 'TEST Lee Ray' } }), true);
  tab.inputs['hd-license-user-0'] = 'TEST Nobody';
  tab.call('hdLicenseMove', 0, 'assign');
  assert.equal(tab.toasts.at(-1), 'Choose who the license is for first.');

  const progress = tab.progress('HD-9301').assets;
  assert.deepEqual(progress.stock, [{ item: 'TEST headset', from: 2, to: 1 }]);
  assert.deepEqual(progress.licenses, [{ name: 'TEST Draw', assigned: ['TEST Dana Poe'], released: ['TEST Lee Ray'] }]);
  assert.deepEqual(progress.records.map((r) => r.id), ['TL-0001']);

  // A reload keeps the changes.
  const again = assetSim(tab.local);
  assert.equal(again.menu(), true);
  assert.equal(again.rule('HD-9301', { stock: { item: 'TEST headset', change: -1 } }), true);
  // Another coach's reset takes the menu entry and the changes away.
  again.run('hdState.tickets = hdFreshState().tickets; hdSave()');
  assert.equal(again.menu(), false);
  assert.equal(again.run('hdState.assetBook'), undefined);
}

// A change made before any ticket is opened, or while a record to read is
// open, still lands on the asset ticket. A holder outside the list stays put.
function testAssetsOwnership() {
  const tab = assetSim();
  tab.call('hdAssetTab', 'stock');
  tab.call('hdStockMove', 'TEST dock', 1);
  assert.deepEqual(tab.ticket('HD-9301').consoleState.critical.map((c) => c.id), ['refused:stock:TEST dock']);
  tab.open('HD-9304');
  tab.call('hdStockMove', 'TEST headset', -1);
  assert.ok(tab.ticket('HD-9301').troubleshootingHistory.some((row) => row.action.startsWith('Stock: issued')));
  assert.equal(tab.ticket('HD-9304').troubleshootingHistory.length, 1);

  tab.run("hdActiveSet().assets[1].assignedTo = 'TEST Leaver'");
  tab.call('hdAssetOpen', 'TL-0002');
  assert.match(tab.assets(), /<option value="TEST Leaver" selected>/);
}

function testCiSearch() {
  const tab = assetSim();
  let page = tab.open('HD-9301');
  assert.match(page, /id="hd-ci-query"/);
  assert.doesNotMatch(page, /<select class="select" data-hd-field="ci"/);
  tab.inputs['hd-ci-query'] = 'ser-nothing';
  tab.call('hdCiSearch', null, 'HD-9301');
  assert.match(tab.open('HD-9301'), /No asset matches/);
  tab.inputs['hd-ci-query'] = 'laptop';
  tab.call('hdCiSearch', null, 'HD-9301');
  page = tab.open('HD-9301');
  assert.match(page, /data-hd-ci-result="TL-0002"/);
  tab.call('hdCiPick', 'HD-9301', 'TL-0002');
  assert.equal(tab.ticket('HD-9301').classification.ci, 'TL-0002');
  assert.match(tab.open('HD-9301'), /TEST that one works/);
  // Without console.ciSearch the list stays.
  assert.match(tab.open('HD-9303'), /<select class="select" data-hd-field="ci"/);
}

function testRequestTools() {
  const tab = assetSim();
  let page = tab.open('HD-9302');
  assert.match(page, /Requested item RITM9000002/);
  assert.match(page, /data-sla="none">No SLA/);
  assert.doesNotMatch(page, /Close the Request/);
  assert.match(page, /Open Checklist/);
  assert.equal(tab.rule('HD-9302', { checklistOpened: true }), false);
  tab.call('hdChecklistToggle', 'HD-9302');
  assert.equal(tab.rule('HD-9302', { checklistOpened: true }), true);
  tab.call('hdChecklistTick', 'HD-9302', 'server');
  assert.equal(tab.toasts.at(-1), 'That row belongs to another team. Tick only what you did.');
  tab.call('hdChecklistTick', 'HD-9302', 'dock');
  assert.equal(tab.toasts.at(-1), 'TEST one item is still waiting');
  tab.call('hdChecklistTick', 'HD-9302', 'laptop');
  assert.equal(tab.rule('HD-9302', { checklistTicked: 'laptop' }), true);
  assert.equal(tab.rule('HD-9302', { checklistTicked: 'server' }), false);
  tab.call('hdKeepDraft', 'HD-9302', 'tool:row.dock', 'TEST dock is on order');
  tab.call('hdChecklistNote', 'HD-9302', 'dock');
  assert.equal(tab.rule('HD-9302', { checklistNote: { row: 'dock', pattern: 'on order' } }), true);
  assert.match(tab.open('HD-9302'), /Note: TEST dock is on order/);

  tab.call('hdKeepDraft', 'HD-9302', 'tool:task.group', 'Desktop Support (Tier 2)');
  tab.call('hdKeepDraft', 'HD-9302', 'tool:task.field.server', 'phones.example');
  tab.call('hdTaskAdd', 'HD-9302');
  assert.equal(tab.rule('HD-9302', { task: { group: 'Desktop Support (Tier 2)', fields: { server: 'PHONES.EXAMPLE' } } }), true);
  assert.equal(tab.rule('HD-9302', { task: { group: 'Network Operations' } }), false);
  tab.call('hdTaskRemove', 'HD-9302', 0);
  assert.equal(tab.rule('HD-9302', { task: { group: 'Desktop Support (Tier 2)' } }), false);

  // A password never goes into a tool's text.
  tab.call('hdKeepDraft', 'HD-9302', 'tool:row.dock', 'password: Hunter2!x');
  assert.equal(tab.run("hdDraft(hdTicketById('HD-9302'), 'tool:row.dock')"), '');

  tab.open('HD-9301');
  // A password typed on screen is refused, not silently dropped: nothing is
  // added and nothing is stored.
  tab.open('HD-9302');
  Object.assign(tab.inputs, { 'hd-tool-task.group': 'Desktop Support (Tier 2)', 'hd-tool-task.text': 'password: Hunter2!x' });
  tab.call('hdTaskAdd', 'HD-9302');
  assert.deepEqual(tab.progress('HD-9302').tasks, []);
  assert.equal(tab.ticket('HD-9302').passwordWritten, true);
  assert.doesNotMatch(tab.local.getItem(tab.run('hdStateKey()')), /Hunter2/);
  delete tab.inputs['hd-tool-task.group']; delete tab.inputs['hd-tool-task.text'];

  tab.open('HD-9301');
  tab.call('hdPurchaseRaise', 'HD-9301');
  assert.equal(tab.toasts.at(-1), 'Choose the catalog item first.');
  for (const [key, value] of Object.entries({ catalog: 'Hardware purchase', item: 'TEST dock', quantity: '2', reason: 'TEST none left', approver: 'TEST Lee Ray' })) {
    tab.call('hdKeepDraft', 'HD-9301', `tool:purchase.${key}`, value);
  }
  tab.call('hdPurchaseRaise', 'HD-9301');
  page = tab.open('HD-9301');
  assert.match(page, /Approval: Requested/);
  assert.match(page, /Identify the need · Done/);
  assert.match(page, /Approve the budget · Next/);
  assert.equal(tab.rule('HD-9301', { purchase: { catalog: 'Hardware purchase', quantity: 2, approver: 'TEST Lee Ray', itemPattern: 'dock' } }), true);
  assert.equal(tab.progress('HD-9301').purchase.number, 'RITM9000001');
  tab.call('hdPurchaseCancel', 'HD-9301');
  assert.equal(tab.progress('HD-9301').purchase, null);
}

function testRefusalsAndVendorCase() {
  const tab = assetSim();
  tab.open('HD-9301');
  tab.call('hdMatrixTransition', 'HD-9301', 'In Progress');
  tab.call('hdMatrixAssignGroup', 'HD-9301', 'Network Operations');
  assert.equal(tab.toasts.at(-1), 'TEST nothing points at the network');
  assert.equal(tab.ticket('HD-9301').status, 'In Progress');
  tab.inputs['hd-hold-reason'] = 'Awaiting Caller';
  tab.call('hdMatrixTransition', 'HD-9301', 'On Hold');
  assert.equal(tab.ticket('HD-9301').status, 'In Progress');
  assert.match(tab.open('HD-9301'), /callout bad" role="alert" data-hd-refused>TEST you are not waiting on them/);
  tab.call('hdMatrixTransition', 'HD-9301', 'Resolved');
  assert.equal(tab.toasts.at(-1), 'TEST nothing is fixed yet');
  assert.equal(tab.ticket('HD-9301').status, 'In Progress');

  tab.call('hdVendorCaseOpen', 'HD-9301');
  assert.equal(tab.rule('HD-9301', { vendorCase: true }), false);
  tab.call('hdKeepDraft', 'HD-9301', 'tool:vendor.serial', 'SER-0003');
  tab.call('hdKeepDraft', 'HD-9301', 'tool:vendor.code', 'E-42');
  tab.call('hdVendorCaseOpen', 'HD-9301');
  assert.equal(tab.rule('HD-9301', { vendorCase: true }), true);
  assert.match(tab.open('HD-9301'), /CASE-1/);
  // Awaiting Vendor isn't refused, and it clears the old reason.
  tab.inputs['hd-hold-reason'] = 'Awaiting Vendor';
  tab.call('hdMatrixTransition', 'HD-9301', 'On Hold');
  assert.equal(tab.ticket('HD-9301').status, 'On Hold');
  assert.doesNotMatch(tab.open('HD-9301'), /data-hd-refused/);
}

function testReportAndRecord() {
  const tab = assetSim();
  const record = tab.open('HD-9304');
  assert.match(record, /data-hd-record="HD-9304"/);
  assert.match(record, /TEST calls started to fail/);
  assert.doesNotMatch(record, /hd-next-state|<textarea|Assign to me/i);

  let page = tab.open('HD-9303');
  assert.match(page, /Owner: TEST team/);
  assert.match(page, /Open the Ticket’s History/);
  tab.call('hdReportCheck', 'HD-9303', true);
  assert.equal(tab.toasts.at(-1), 'Fill in “What happened” first.');
  tab.call('hdKeepDraft', 'HD-9303', 'tool:report.what', 'TEST calls failed because of a change.');
  tab.call('hdKeepDraft', 'HD-9303', 'tool:report.when', 'Started 08:12.');
  tab.call('hdKeepDraft', 'HD-9303', 'tool:report.done', 'I called the lead.');
  tab.call('hdReportCheck', 'HD-9303', true);
  assert.equal(tab.rule('HD-9303', { reportSent: true }), true);
  assert.equal(tab.rule('HD-9303', { reportClean: true }), false);
  assert.deepEqual(tab.progress('HD-9303').report.issues, ['TEST leave the cause out', 'TEST give three times', 'TEST each action needs its time']);
  tab.call('hdKeepDraft', 'HD-9303', 'tool:report.what', 'TEST calls failed.');
  tab.call('hdKeepDraft', 'HD-9303', 'tool:report.when', 'Started 08:12, reported 08:20, restored 09:05.');
  tab.call('hdKeepDraft', 'HD-9303', 'tool:report.done', 'Riley called the lead at 08:25.');
  tab.call('hdReportCheck', 'HD-9303', true);
  assert.equal(tab.rule('HD-9303', { reportClean: true }), true);
  assert.match(tab.open('HD-9303'), /Nothing to change/);
}

function testTicketsThatJoin() {
  const tab = assetSim();
  assert.equal(tab.ids().includes('HD-9305'), false);
  assert.equal(tab.ids().includes('HD-9306'), false);
  assert.equal(assetSim(tab.local).ids().includes('HD-9305'), false, 'a reload adds nothing early');
  tab.open('HD-9302');
  tab.call('hdMatrixAssignGroup', 'HD-9302', 'Desktop Support (Tier 2)');
  assert.equal(tab.ids().includes('HD-9305'), true);
  assert.equal(tab.menu(), true, 'the set stays active with a joined ticket');
  tab.run('hdState.daysMoved = 1; hdRerender()');
  assert.equal(tab.ids().includes('HD-9306'), true);
  const again = assetSim(tab.local);
  assert.equal(again.ids().filter((id) => id === 'HD-9305' || id === 'HD-9306').length, 2);

  // Joins on "opened", with the set's own version of the ticket.
  const opened = sim();
  opened.run(`HD_COACHED_SETS['${SET}'].joins['HD-9305'] = { ticket:'HD-9301', opened:true }; HD_COACHED_SETS['${SET}'].ticketOverrides = { 'HD-9305':{ description:'TEST own words' } }`);
  assert.equal(opened.call('hdUseTicketSet', SET), true);
  assert.equal(opened.ids().includes('HD-9305'), false);
  opened.open('HD-9301');
  assert.equal(opened.ticket('HD-9305').description, 'TEST own words');
}

function testProve() {
  const url = 'https://academy.test/sim/?prove=its-10&student=student-m02#/helpdesk/tickets';
  const plain = sim({ url });
  assert.equal(plain.menu(), false);
  assert.match(plain.assets(), /Not available in this shift/);
  const tab = sim({ url, proveData: DATA });
  assert.equal(tab.menu(), true);
  assert.doesNotMatch(tab.assets(), /Update the Record/);
  tab.call('hdAssetOpen', 'TL-0001');
  assert.doesNotMatch(tab.assets(), /Update the Record|Save Record/);
  tab.call('hdAssetTab', 'stock');
  assert.doesNotMatch(tab.assets(), /Issue One/);
  tab.call('hdStockMove', 'TEST headset', -1);
  assert.equal(tab.run("hdStockRows()[0].count"), 2);
  const opened = tab.json('hdState.prove.opened');
  for (const key of ['screen:helpdesk/assets', 'assets:TL-0001', 'assets:stock']) assert.ok(opened.includes(key), key);
}

for (const test of [testOlderTicketsUnchanged, testAssetsScreen, testAssetsOwnership, testCiSearch, testRequestTools, testRefusalsAndVendorCase, testReportAndRecord, testTicketsThatJoin, testProve]) {
  test();
  console.log(`ok ${test.name}`);
}
console.log('Help Desk Module 2 Assets and request tools: all checks passed.');
