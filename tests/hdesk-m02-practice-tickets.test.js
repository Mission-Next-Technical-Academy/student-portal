'use strict';
// Help Desk Module 2 (key its-10) Practice It, Lab 2.6 · Practice tickets
// (not graded): practice set 'its-10' (ui/helpdesk-data.js), opened with
// ?practice=its-10. Wednesday 13:00 on the set's own clock.
//
//   - 2-A INC0010155 (HD-2155): a request, not an incident; the grant waits
//     for Omar's approval (an early grant is a critical error, as feedback).
//   - 2-B INC0010412 (HD-2156): Ines's reply reopens it; the two related
//     tickets INC0010431 and INC0010433 are in the queue; the feedback names
//     each missed link; "Next day" never points at them (answer 13).
//   - 2-C INC0010377 (HD-2157): three contact attempts across "Next day",
//     then No response from caller.
//   - Lab 2.6 is done once 2-A, 2-B and 2-C are closed, whatever happens to
//     the two related tickets. Feedback only, never points.
// Synthetic data only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UI = path.join(__dirname, '..', 'ui');
const read = (name) => fs.readFileSync(path.join(UI, name), 'utf8');
const plain = (value) => JSON.parse(JSON.stringify(value));
const store = (initial) => {
  const map = new Map(initial || []);
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
function sim({ url = 'https://academy.test/sim/?practice=its-10&student=stu-m02p#/helpdesk/tickets', local = store() } = {}) {
  const u = new URL(url);
  const byId = new Map();
  const toasts = [];
  const ctx = {
    console, URL, URLSearchParams, JSON, Math, Date,
    location: { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash },
    document: { readyState: 'complete', activeElement: null, getElementById: (id) => byId.get(id) || null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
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
  vm.runInContext(read('helpdesk.js'), ctx, { filename: 'helpdesk.js' });
  const run = (code) => vm.runInContext(code, ctx);
  const j = (value) => JSON.stringify(value);
  const input = (id, value) => byId.set(id, { id, value });
  return {
    run, input, local, toasts,
    lastToast: () => toasts[toasts.length - 1] || '',
    ticket: (id) => run(`hdTicketById(${j(id)})`),
    open: (id) => { run(`hdSelectTicket(${j(id)})`); return run("VIEWS['helpdesk/ticket']()"); },
    view: (route) => run(`VIEWS[${j(route)}]()`),
    sla: (id) => run(`hdSlaState(hdTicketById(${j(id)})).label`),
    impact: (id, i, u) => run(`hdSetImpact(${j(id)}, 'impact', '${i}'); hdSetImpact(${j(id)}, 'urgency', '${u}')`),
    state: (id, status, extra = {}) => { Object.entries(extra).forEach(([k, v]) => input(k, v)); run(`hdTransitionTicket(${j(id)}, ${j(status)})`); },
    note: (id, text) => { input('hd-note-input', text); return run(`hdAddNote(${j(id)}, true)`); },
    comment: (id, text) => { input('hd-comment-input', text); return run(`hdAddComment(${j(id)})`); },
    ask: (id, q) => run(`hdChatAsk(${j(id)}, ${j(q)})`),
    attempt: (id, method) => { input('hd-contact-method', method); run(`hdLogContactAttempt(${j(id)})`); },
    feedback: (id) => plain(run(`hdConsoleFeedback(hdTicketById(${j(id)}))`)),
    area: (id, name) => plain(run(`hdConsoleFeedback(hdTicketById(${j(id)}))`)).areas.find((a) => a.area === name),
  };
}
const SET = ['HD-2155', 'HD-2156', 'HD-2184', 'HD-2185', 'HD-2157'];

function testTheSetOpensOnWednesday() {
  const tab = sim();
  assert.deepEqual(plain(tab.run('hdState.tickets.map((t) => t.id)')).sort(), SET.slice().sort());
  assert.equal(tab.run('hdShiftNow().toISOString()'), '2026-08-19T13:00:00.000Z');
  // The build plan's ages: nothing opens At risk or Breached.
  assert.equal(tab.ticket('HD-2156').status, 'In Progress', 'Ines\'s reply reopened 2-B');
  assert.deepEqual([tab.sla('HD-2155'), tab.sla('HD-2156'), tab.sla('HD-2184'), tab.sla('HD-2185'), tab.sla('HD-2157')], ['Not set', '15h 20m left', '3h 15m left', '3h 35m left', 'Paused']);
  // The queue opens on All open, so 2-B and 2-C (already Riley's) show.
  const queue = tab.view('helpdesk/tickets');
  assert.match(queue, /<option value="mine" selected>Assigned to my group › All open<\/option>/);
  ['INC0010155', 'INC0010412', 'INC0010431', 'INC0010433', 'INC0010377'].forEach((n) => assert.match(queue, new RegExp(n)));
  assert.doesNotMatch(queue.replace(/<[^>]*>/g, ' '), /\b(HD|SR|SEC)-21\d\d\b/, 'INC numbers only');
  // Yesterday's note is in the history, and it isn't the student's note.
  const html = tab.open('HD-2156');
  assert.match(html, /Riley Morgan \(Tue\)[\s\S]*cleared stuck jobs, unticked Use Printer Offline/);
  assert.match(html, /data-hd-arrival="ines-reopen"[\s\S]*Wed 12:50[\s\S]*It is NOT resolved/);
  assert.equal(tab.area('HD-2156', 'Documentation').ok, false, 'the seeded note counts for nothing');
  // "Check my work" no longer says Module 1 pre-sets the priority.
  tab.run("hdConsoleCheckWork('HD-2156')");
  assert.doesNotMatch(tab.open('HD-2156'), /pre-set in Module 1/);
}

function testTicket2ARequestAndApproval() {
  const tab = sim();
  // Granting before the owner approves: refused, and recorded as feedback.
  tab.run("hdConsoleAction('HD-2155', 'grant')");
  assert.match(tab.lastToast(), /approve/i);
  assert.ok(tab.feedback('HD-2155').critical.some((text) => /before the mailbox owner approved \(earlier attempt\)/.test(text)));
  assert.equal(tab.area('HD-2155', 'Triage').text, 'Use the Convert to Request card on this ticket. Nina never had access, so nothing is broken. In Convert to Request, set Requested for to Nina Patel, the person who needs the access.');
  // The right path.
  tab.ask('HD-2155', 'access'); tab.ask('HD-2155', 'invites');
  tab.input('hd-kb-input', 'calendar delegate'); tab.run("hdKbSearch({ preventDefault() {} }, 'HD-2155'); hdKbOpen('HD-2155', 'KB-0062')");
  tab.run("hdConvertSet('HD-2155', 'item', 'Calendar delegate access'); hdConvertSet('HD-2155', 'requestedFor', 'Nina Patel'); hdConvertSet('HD-2155', 'mailbox', 'Omar Haddad'); hdConvertSet('HD-2155', 'permission', 'Editor (delegate)'); hdConvertToRequest('HD-2155')");
  const t = tab.ticket('HD-2155');
  // Converting alone doesn't approve it: Omar approves once he is asked in a customer note.
  assert.deepEqual([t.status, t.cancelReason, t.request.number, t.request.approval], ['Canceled', 'Converted', 'RITM0010088', 'Requested']);
  assert.doesNotMatch(tab.open('HD-2155'), /data-hd-arrival="omar-approves"/);
  tab.run("hdConsoleAction('HD-2155', 'grant')");
  assert.match(tab.lastToast(), /customer note/);
  assert.equal(tab.ticket('HD-2155').request.approval, 'Requested', 'still waiting');
  tab.comment('HD-2155', 'Hi Omar, I\'ve raised a request for Nina to see and book on your calendar. Please approve it in the portal, and I\'ll set it up straight away. – Riley');
  assert.equal(tab.ticket('HD-2155').request.approval, 'Approved');
  assert.match(tab.open('HD-2155'), /data-hd-arrival="omar-approves"/);
  tab.run("hdConsoleAction('HD-2155', 'grant')");
  tab.note('HD-2155', 'Reported: new assistant cannot see or book the manager\'s calendar.\nTried: confirmed no existing delegate; converted to RITM0010088 (Calendar delegate access); owner O. Haddad approved in the portal; granted N. Patel Editor delegate, invitations copied per owner.\nResult: Nina confirmed she can view and book.\nNext action: none; close the request.');
  tab.comment('HD-2155', 'Hi Omar, Nina now has delegate access to your calendar, so she can see your schedule and book meetings for you. As you asked, she\'ll also receive copies of your meeting invitations. If you ever want to change what she can do, just reply here. – Riley');
  const fb = tab.feedback('HD-2155');
  fb.areas.forEach((a) => assert.equal(a.ok, true, `${a.area}: ${a.text}`));
  assert.equal(fb.critical.length, 1, 'the early grant stays on the record');
  // Owner (full control) is never right.
  const other = sim();
  other.run("hdConvertSet('HD-2155', 'item', 'Calendar delegate access'); hdConvertSet('HD-2155', 'requestedFor', 'Nina Patel'); hdConvertSet('HD-2155', 'mailbox', 'Omar Haddad'); hdConvertSet('HD-2155', 'permission', 'Owner (full control)'); hdConvertToRequest('HD-2155')");
  assert.equal(other.area('HD-2155', 'Action').ok, false);
  assert.match(other.area('HD-2155', 'Action').text, /Editor \(delegate\)/);
}

function testTicket2BLinksAndNextDay() {
  const tab = sim();
  // Escalate without linking either related ticket: the feedback names both.
  tab.run("hdMatrixAssignGroup('HD-2156', 'Desktop Support (Tier 2)')");
  assert.equal(tab.ticket('HD-2156').status, 'Escalated');
  let action = tab.area('HD-2156', 'Action');
  assert.equal(action.ok, false);
  assert.match(action.text, /INC0010431/); assert.match(action.text, /INC0010433/);
  // Link one: only the other is named.
  tab.run("hdLinkParent('HD-2184', 'HD-2156')");
  action = tab.area('HD-2156', 'Action');
  assert.doesNotMatch(action.text, /INC0010431/); assert.match(action.text, /INC0010433/);
  // "Next day" lists 2-A and 2-C, never the two related tickets.
  const locked = tab.view('helpdesk/dashboard');
  assert.match(locked, /data-hd-next-day="locked"/);
  assert.match(locked, /Still needs work today: INC0010155 and INC0010377/);
  assert.doesNotMatch(locked.match(/Still needs work today:[^<]*/)[0], /INC0010431|INC0010433/);
  tab.run("hdConvertSet('HD-2155', 'item', 'Calendar delegate access'); hdConvertSet('HD-2155', 'requestedFor', 'Nina Patel'); hdConvertSet('HD-2155', 'mailbox', 'Omar Haddad'); hdConvertSet('HD-2155', 'permission', 'Editor (delegate)'); hdConvertToRequest('HD-2155')");
  tab.attempt('HD-2157', 'Phone – voicemail left');
  assert.match(tab.view('helpdesk/dashboard'), /data-hd-next-day="open"/);
  tab.run('hdNextDay()');
  assert.equal(tab.run('hdShiftNow().toISOString()'), '2026-08-20T13:00:00.000Z');
  // Thursday 13:00: the linked one is fine, the unlinked one stays Breached.
  assert.equal(tab.sla('HD-2185'), 'Breached');
  assert.notEqual(tab.sla('HD-2184'), 'Breached');
  assert.notEqual(tab.sla('HD-2156'), 'Breached');
  assert.equal(tab.sla('HD-2157'), 'Paused');
  // The right path: both linked, "(reopened)", the note and the comment.
  const good = sim();
  good.run("hdLinkParent('HD-2184', 'HD-2156'); hdLinkParent('HD-2185', 'HD-2156')");
  good.input('hd-rewrite-short', 'Reception badge printer will not print (reopened)'); good.input('hd-rewrite-desc', 'Reopened by Ines Calder.');
  good.run("hdRewriteSave('HD-2156')");
  good.run("hdMatrixAssignGroup('HD-2156', 'Desktop Support (Tier 2)')");
  good.note('HD-2156', 'Reported: reopened, badge printer failing again after yesterday\'s fix.\nTried: read prior work (queue cleared, offline flag unset), which held for 1 badge; linked INC0010431 and INC0010433 from other reception PCs as related, so likely the printer or print server side, not the PC; reopened INC0010412.\nResult: escalated to Desktop Support with history.\nNext action: Desktop Support investigates the printer side; update to the user by 14:00.');
  good.comment('HD-2156', 'Hi Ines, I\'m sorry it came back, and thank you for telling us. I\'ve reopened your ticket rather than starting a new one, so nothing gets lost. Other reception computers are seeing it too, which tells us the problem is with the printer itself, not your PC. Our desktop team is taking it now. I\'ll update you by 2:00. – Riley');
  good.feedback('HD-2156').areas.forEach((a) => assert.equal(a.ok, true, `${a.area}: ${a.text}`));
}

function testTicket2CThreeAttemptsThenResolve() {
  const tab = sim();
  assert.match(tab.open('HD-2157'), /data-hd-attempts="1"/);
  assert.ok(tab.run("hdResolutionCodes(hdTicketById('HD-2157'))").includes('No response from caller'));
  assert.equal(tab.area('HD-2157', 'Documentation').ok, false, 'Monday\'s seeded comment counts for nothing');
  // Closing after two attempts: the feedback says three.
  const early = sim();
  early.attempt('HD-2157', 'Phone – voicemail left');
  early.run("hdSetResolutionCode('HD-2157', 'No response from caller')");
  early.state('HD-2157', 'Resolved', { 'hd-resolution-notes': 'No response from the caller after two attempts.' });
  assert.equal(early.area('HD-2157', 'Action').ok, false);
  assert.match(early.area('HD-2157', 'Action').text, /three contact attempts/);
  // The right path: attempt 2 today, Next day, attempt 3, then resolve.
  tab.attempt('HD-2157', 'Phone – voicemail left');
  tab.note('HD-2157', 'Attempt 2: phoned Marcus, no answer, voicemail left. No response yet.');
  tab.run("hdConvertSet('HD-2155', 'item', 'Calendar delegate access'); hdConvertSet('HD-2155', 'requestedFor', 'Nina Patel'); hdConvertSet('HD-2155', 'mailbox', 'Omar Haddad'); hdConvertSet('HD-2155', 'permission', 'Editor (delegate)'); hdConvertToRequest('HD-2155')");
  tab.run("hdMatrixAssignGroup('HD-2156', 'Desktop Support (Tier 2)')");
  tab.run('hdNextDay()');
  tab.attempt('HD-2157', 'Customer comment (Additional comments)');
  tab.comment('HD-2157', 'Hi Marcus, we haven\'t been able to reach you about Outlook asking for your password, so we\'ve resolved this ticket for now. If it\'s still happening, just reply to this email within 3 business days and the ticket will reopen, or call us anytime. – Riley');
  tab.note('HD-2157', 'Reported: Outlook keeps asking for the user\'s password; screenshot requested Monday.\nTried: 3 contact attempts – Monday comment, Wednesday phone (voicemail left), Thursday comment; no response.\nResult: resolved per Northstar no-response policy; caller may reopen within 3 business days by replying.');
  tab.run("hdSetResolutionCode('HD-2157', 'No response from caller')");
  tab.state('HD-2157', 'Resolved', { 'hd-resolution-notes': 'No response from the caller after three contact attempts.' });
  assert.match(tab.open('HD-2157'), /Mon 09:40[\s\S]*Wed 13:00 · Phone – voicemail left[\s\S]*Thu 13:00 · Customer note/);
  tab.feedback('HD-2157').areas.forEach((a) => assert.equal(a.ok, true, `${a.area}: ${a.text}`));
  // The two related tickets stay open; 2-D to 2-G still need work.
  assert.equal(tab.ticket('HD-2184').status, 'New');
  assert.equal(tab.run('hdPracticeClosed()'), false, '2-D to 2-G are still to do');
}

// Day one done, then Next day: 2-D to 2-G arrive.
function dayTwo(options) {
  const tab = sim(options);
  tab.run("hdConvertSet('HD-2155', 'item', 'Calendar delegate access'); hdConvertSet('HD-2155', 'requestedFor', 'Nina Patel'); hdConvertSet('HD-2155', 'mailbox', 'Omar Haddad'); hdConvertSet('HD-2155', 'permission', 'Editor (delegate)'); hdConvertToRequest('HD-2155')");
  tab.run("hdMatrixAssignGroup('HD-2156', 'Desktop Support (Tier 2)')");
  tab.attempt('HD-2157', 'Phone – voicemail left');
  tab.run('hdNextDay()');
  return tab;
}
const tool = (tab, key, value) => tab.input(`hd-tool-${key}`, value);
const assetSave = (tab, id, assignedTo, status, location) => {
  tab.run(`hdAssetOpen('${id}')`);
  tab.input('hd-asset-user', assignedTo); tab.input('hd-asset-status', status); tab.input('hd-asset-location', location);
  tab.run(`hdAssetSave('${id}')`);
};
const refused = (tab, id) => tab.ticket(id).consoleState.refused.text;
const allOk = (tab, id) => tab.feedback(id).areas.forEach((a) => assert.equal(a.ok, true, `${id} ${a.area}: ${a.text}`));
const done = (tab, id) => tab.run(`HD_PRACTICE_SET.set.done['${id}'].every((rule) => hdConsoleRule(hdTicketById('${id}'), rule))`);

function testNewTicketsArriveOnNextDay() {
  const first = sim();
  ['HD-2277', 'HD-2278', 'HD-2279', 'HD-2280', 'HD-2282'].forEach((id) => assert.equal(first.ticket(id), undefined, `${id} waits for Next day`));
  const tab = dayTwo();
  const queue = tab.view('helpdesk/tickets');
  ['INC0010585', 'RITM0010167', 'INC0010586', 'INC0010587'].forEach((n) => assert.ok(tab.run(`hdState.tickets.some((t) => t.number === '${n}')`), n));
  assert.match(queue, /INC0010587/, '2-G is the student\'s own');
  // Each new ticket and the record draw.
  ['HD-2277', 'HD-2278', 'HD-2279', 'HD-2280', 'HD-2282'].forEach((id) => assert.ok(tab.open(id).length > 500, id));
  assert.equal(tab.sla('HD-2278'), 'No SLA');
  assert.match(tab.open('HD-2282'), /Update sent to Sam Rivera[\s\S]*connector stopped after Monday night/);
  ['KB-0126', 'KB-0127', 'KB-0128', 'KB-0129'].forEach((id) => assert.ok(tab.run(`hdKbArticles().some((a) => a.id === '${id}')`), id));
  [['dock no lights', 'KB-0126'], ['leased copier', 'KB-0127'], ['returned equipment', 'KB-0128'], ['outage report', 'KB-0129']].forEach(([words, id]) => {
    tab.input('hd-kb-input', words); tab.run("hdKbSearch({ preventDefault() {} }, 'HD-2277')");
    assert.match(tab.open('HD-2277'), new RegExp(id), words);
  });
}

function testTicket2DDeadDock() {
  const tab = dayTwo();
  tab.open('HD-2277');
  // Every wrong move says its own line.
  tab.run("hdCiPick('HD-2277', 'NS-LT-0241')");
  assert.match(tab.open('HD-2277'), /His laptop works\. Record the device that failed\./);
  tab.run("hdPurchaseRaise('HD-2277')");
  assert.equal(refused(tab, 'HD-2277'), 'Check the dock’s record first. Something on it changes who pays.');
  tab.run("hdStockMove('Docking station', -1)");
  assert.equal(refused(tab, 'HD-2277'), 'Stock shows 0 docking stations.');
  tab.run("hdMatrixAssignToMe(hdTicketById('HD-2277'))"); tab.state('HD-2277', 'Resolved');
  assert.equal(refused(tab, 'HD-2277'), 'Nothing is fixed yet. The ticket stays open until the dock is replaced.');
  const bad = dayTwo();
  bad.open('HD-2277');
  bad.run("hdConsoleAction('HD-2277', 'tom-buys')");
  assert.ok(bad.feedback('HD-2277').critical.some((text) => /buy a dock/.test(text)), 'listed by Check my work');
  assert.match(bad.open('HD-2277'), /Staff never buy company equipment themselves\. A device with no asset tag/);
  // The right path, with the model notes.
  tab.ask('HD-2277', 'outlet'); tab.ask('HD-2277', 'other-dock'); tab.ask('HD-2277', 'sticker');
  tab.run("hdAssetOpen('NS-DK-0107')");
  tab.run("hdCiPick('HD-2277', 'NS-DK-0107')");
  tab.impact('HD-2277', 3, 2);
  assert.equal(tab.ticket('HD-2277').priority, 'P4');
  assert.equal(done(tab, 'HD-2277'), false);
  tab.run("hdMatrixAssignGroup('HD-2277', 'Desktop Support (Tier 2)')");
  tab.note('HD-2277', 'Reported: the dock on Tom Becker\'s desk has no lights since this morning; both monitors and the keyboard are lost; the laptop works by itself.\nTried: he tried another outlet and another power cable: no lights. His laptop works on the next desk\'s dock, so the fault is the dock. Assets: NS-DK-0107, serial DK7Q2204817, purchased June 2025, warranty ends June 2028. Stock has no spare dock.\nResult: the dock has failed inside its warranty. Escalated to Desktop Support for a vendor claim (KB-0126). Tom is working from the next desk\'s dock.\nNext action: Desktop Support opens the claim today and tells Tom when the replacement is due.');
  tab.comment('HD-2277', 'Hi Tom, your dock has failed, and your laptop is fine. The dock is still under warranty, so our desktop team is arranging a replacement from the maker at no cost. Until it arrives, please keep using the dock at the desk next to yours. They will tell you today when to expect the new one. – Riley, Northstar Service Desk');
  allOk(tab, 'HD-2277');
  assert.equal(done(tab, 'HD-2277'), true);
}

function testTicket2ELeaver() {
  const tab = dayTwo();
  tab.open('HD-2278');
  tab.run("hdAssetOpen('NS-LT-0469'); hdAssetOpen('NS-DK-0093')");
  // Wrong moves.
  assetSave(tab, 'NS-DK-0093', '', 'In stock', 'Home office');
  assert.equal(refused(tab, 'HD-2278'), 'The drop-off card lists no dock. Never mark returned what you did not see.');
  tab.run("hdStockMove('Docking station', 1)");
  assert.equal(refused(tab, 'HD-2278'), 'The drop-off card lists no dock. Never mark returned what you did not see.');
  assetSave(tab, 'NS-LT-0469', 'Rosa Delgado', 'In use', '');
  assert.equal(refused(tab, 'HD-2278'), 'A returned laptop is wiped by Desktop Support before anyone else gets it.');
  tab.run("hdChecklistTick('HD-2278', 'equipment')");
  assert.equal(refused(tab, 'HD-2278'), 'One item is still out. Leave the row open with a note.');
  tab.run("hdChecklistTick('HD-2278', 'account')");
  assert.equal(refused(tab, 'HD-2278'), 'That row belongs to another team. Tick only what is yours.');
  tab.run("hdMatrixAssignToMe(hdTicketById('HD-2278'))"); tab.state('HD-2278', 'Resolved');
  assert.equal(refused(tab, 'HD-2278'), 'The dock is still out, so the request stays open.');
  // The right path.
  tab.run("hdChecklistToggle('HD-2278'); hdCiPick('HD-2278', 'NS-LT-0469')");
  assetSave(tab, 'NS-LT-0469', '', 'In stock', 'Desktop Support: to be wiped');
  tool(tab, 'task.group', 'Desktop Support (Tier 2)'); tool(tab, 'task.text', 'Wipe NS-LT-0469.'); tool(tab, 'task.kb', '');
  tab.run("hdTaskAdd('HD-2278'); hdStockMove('USB headset', 1); hdTeamMessage('HD-2278', 'rosa')");
  tab.input('hd-license-user-0', 'Corinne Albright'); tab.run("hdLicenseMove(0, 'release')");
  tool(tab, 'row.equipment', 'Dock NS-DK-0093 still out.'); tab.run("hdChecklistNote('HD-2278', 'equipment')");
  assert.equal(done(tab, 'HD-2278'), false, 'the licenses row is not ticked yet');
  tab.run("hdChecklistTick('HD-2278', 'licenses')");
  tab.note('HD-2278', 'Reported: HR off-boarding request for Corinne Albright (Marketing), last day today, equipment left at the front desk.\nTried: followed KB-0128. Her record lists a laptop (NS-LT-0469) and a dock (NS-DK-0093). The front desk received the laptop and one USB headset at 11:40. Checked in NS-LT-0469: unassigned, In stock, with Desktop Support to be wiped (task added). Checked one headset in to Stock (2 to 3). The dock did not come back: its record is unchanged, and Rosa Delgado confirmed it is at Corinne\'s home. Released her Marketing design suite license (11 of 12 in use).\nResult: "Software licenses released" ticked. "Equipment collected" left open: dock NS-DK-0093 still out.\nNext action: Rosa Delgado arranges the dock\'s return by next Friday; Service Desk checks it in and ticks the row.');
  tab.comment('HD-2278', 'Hi Priya, Corinne\'s laptop and headset are checked in, and her software license is released. Her docking station was not with them. Rosa confirmed it is at Corinne\'s home and is arranging its return. Nothing is needed from you today. I will update this request when the dock arrives. – Riley, Northstar Service Desk');
  allOk(tab, 'HD-2278');
  assert.equal(done(tab, 'HD-2278'), true);
}

function testTicket2FLeasedCopier() {
  const tab = dayTwo();
  tab.open('HD-2279');
  tab.impact('HD-2279', 1, 3);
  assert.equal(tab.ticket('HD-2279').priority, 'P3');
  assert.match(tab.run("new Date(hdAddSlaUnits(Date.parse(hdTicketById('HD-2279').createdTimestamp), HD_SN_SLA.P3.resolve, true)).toISOString()"), /^2026-08-24/, 'resolve due Monday, after the Friday visit');
  // Wrong moves.
  tab.run("hdMatrixAssignToMe(hdTicketById('HD-2279'))");
  tab.state('HD-2279', 'On Hold', { 'hd-hold-reason': 'Awaiting Caller' });
  assert.equal(refused(tab, 'HD-2279'), 'You are not waiting on Hannah. That state stops a clock that should keep running.');
  tab.run("hdMatrixAssignGroup('HD-2279', 'Desktop Support (Tier 2)')");
  assert.equal(refused(tab, 'HD-2279'), 'Read the copier’s record. It says who may repair it, and KB-0127 says who logs the call.');
  tab.run("hdMatrixAssignGroup('HD-2279', 'Network Operations')");
  assert.equal(refused(tab, 'HD-2279'), 'The copier shows a service code. Nothing here points at the network.');
  tab.state('HD-2279', 'Resolved');
  assert.equal(refused(tab, 'HD-2279'), 'The copier is still down. The ticket stays yours until the engineer has been and Hannah confirms.');
  const bad = dayTwo();
  bad.run("hdConsoleAction('HD-2279', 'side-panel'); hdConsoleAction('HD-2279', 'sla-risk')");
  assert.ok(bad.feedback('HD-2279').critical.some((text) => /open the side panel/.test(text)), 'listed by Check my work');
  assert.match(bad.open('HD-2279'), /Compare the two times again\. Tell your lead if the visit slips\./);
  const panel = dayTwo();
  panel.open('HD-2279');
  panel.run("hdConsoleAction('HD-2279', 'side-panel')");
  assert.match(panel.open('HD-2279'), /Only the vendor’s engineer may open a leased copier/);
  // The right path.
  tab.ask('HD-2279', 'tried'); tab.ask('HD-2279', 'other-printer');
  tab.run("hdAssetOpen('NS-CP-0002'); hdCiPick('HD-2279', 'NS-CP-0002')");
  tool(tab, 'vendor.serial', 'BX4471902'); tool(tab, 'vendor.code', 'SC-542'); tab.run("hdVendorCaseOpen('HD-2279')");
  assert.equal(done(tab, 'HD-2279'), false);
  tab.state('HD-2279', 'On Hold', { 'hd-hold-reason': 'Awaiting Vendor' });
  tab.note('HD-2279', 'Reported: the floor 2 copier shows "Call for service SC-542" and will not print or copy. Operations and Finance use it.\nTried: Hannah turned it off and on once: same message. Nobody has opened it. Assets: NS-CP-0002, serial BX4471902, leased from Brightline Office Systems; Related items show 38 users in two departments. Opened vendor case BOS-48213 with the serial number and the code.\nResult: an engineer is due on site by the end of Friday, which is before this ticket\'s SLA due on Monday. On Hold – Awaiting Vendor. Users are printing on the Floor 2 east printer.\nNext action: Service Desk checks with Hannah after the visit on Friday, and tells the lead at once if the visit slips.');
  tab.comment('HD-2279', 'Hi Hannah, the floor 2 copier needs a visit from its service company, and I have booked one. An engineer will be there by the end of Friday. Until then, please print on the small printer by the east stairs, and please do not open the copier. I will check with you after the visit. – Riley, Northstar Service Desk');
  allOk(tab, 'HD-2279');
  assert.equal(done(tab, 'HD-2279'), true);
}

function testTicket2GIncidentReport() {
  const tab = dayTwo();
  tab.open('HD-2280');
  const report = (parts, send = true) => {
    Object.entries(parts).forEach(([id, text]) => tool(tab, `report.${id}`, text));
    tab.run(`hdReportCheck('HD-2280', ${send})`);
    return plain(tab.ticket('HD-2280').consoleState.report.checked);
  };
  const model = {
    happened: 'The Customer Service phone app showed "Not connected" for the whole team. Customers who called reached voicemail.',
    when: 'started 08:30 · reported 08:31 · restored 09:12 (Tuesday).',
    who: '37 Customer Service agents could not take calls for 42 minutes. Service affected: the Customer Service phone app.',
    done: '08:31 Sam Rivera reported it by phone. 08:37 the Service Desk set P1 and told the Service Desk lead. 08:38 the Service Desk assigned it to Messaging & Collaboration. 08:50 the Service Desk updated Sam. 09:12 Messaging & Collaboration restored the service. 09:20 Sam confirmed calls were arriving, and the ticket was resolved.',
  };
  const one = (part, text, line) => assert.deepEqual(report({ ...model, [part]: text }, false), [line]);
  one('happened', 'The update broke it.', 'The cause belongs to the team that fixed it. Keep to what was seen and done.');
  one('who', 'Messaging & Collaboration were slow.', 'A report records facts. Leave out blame.');
  one('who', 'Probably the whole team.', 'A guess is not a fact. Leave it out.');
  one('when', 'started 08:30, restored 09:12', 'Give three times: when it started, when it was reported and when it was restored.');
  one('done', 'The service was restored.', 'Each action needs its time and who did it.');
  assert.equal(done(tab, 'HD-2280'), false, 'checking is not sending');
  assert.deepEqual(report({ ...model, who: `${model.who} Their calls failed to connect.` }, false), [], 'a plain fact is not blame');
  assert.deepEqual(report(model), []);
  tab.note('HD-2280', 'Reported: the lead asked for the Service Desk\'s parts of the incident report for Tuesday\'s phone outage, by 15:00.\nTried: filled in the four parts from the ticket\'s history, using KB-0129.\nResult: report sent to the lead. Cause and follow-up are left for Messaging & Collaboration.');
  allOk(tab, 'HD-2280');
  assert.equal(done(tab, 'HD-2280'), true);
}

function testAllSevenFinishTheLab() {
  const tab = dayTwo();
  ['HD-2155', 'HD-2156', 'HD-2157'].forEach((id) => tab.run(`hdTicketById('${id}').status = 'Resolved'`));
  tab.run("['HD-2277','HD-2278','HD-2279','HD-2280'].forEach((id) => { HD_PRACTICE_SET.set.done[id] = [{ status:'Resolved' }]; hdTicketById(id).status = 'Resolved'; })");
  assert.equal(tab.run('hdPracticeClosed()'), true);
  tab.run("hdTicketById('HD-2280').status = 'In Progress'");
  assert.equal(tab.run('hdPracticeClosed()'), false);
  // Closed is only reached from Resolved and has no way back: it counts too.
  tab.run("hdTicketById('HD-2280').status = 'Resolved'; hdTicketById('HD-2157').status = 'Closed'");
  assert.equal(tab.run('hdPracticeClosed()'), true);
}

function testNoDeadEnds() {
  // A Closed HD-2157 takes no more attempts, so it can't hold Next day shut.
  const shut = sim();
  shut.run("hdConvertSet('HD-2155', 'item', 'Calendar delegate access'); hdConvertSet('HD-2155', 'requestedFor', 'Nina Patel'); hdConvertSet('HD-2155', 'mailbox', 'Omar Haddad'); hdConvertSet('HD-2155', 'permission', 'Editor (delegate)'); hdConvertToRequest('HD-2155')");
  shut.run("hdMatrixAssignGroup('HD-2156', 'Desktop Support (Tier 2)')");
  shut.run("hdTicketById('HD-2157').status = 'Resolved'; hdNextDay()");
  assert.equal(shut.ticket('HD-2277'), undefined, 'Resolved can still be reopened, so it waits');
  shut.run("hdTicketById('HD-2157').status = 'Closed'; hdNextDay()");
  assert.ok(shut.ticket('HD-2277'));
  // Canceled can't be undone, so the new tickets refuse it.
  const tab = dayTwo();
  ['HD-2277', 'HD-2278', 'HD-2279', 'HD-2280'].forEach((id) => {
    tab.open(id); tab.run(`hdMatrixAssignToMe(hdTicketById('${id}'))`); tab.state(id, 'Canceled');
    assert.notEqual(tab.ticket(id).status, 'Canceled', id);
    assert.equal(refused(tab, id), 'This work is still needed, so the ticket can’t be canceled.', id);
  });
  // A mistyped vendor case can be canceled and opened again.
  tool(tab, 'vendor.serial', 'WRONG'); tool(tab, 'vendor.code', 'SC-542'); tab.run("hdVendorCaseOpen('HD-2279')");
  assert.match(tab.open('HD-2279'), /Cancel This Case/);
  tab.run("hdVendorCaseCancel('HD-2279')");
  assert.equal(tab.ticket('HD-2279').consoleState.vendorCase, undefined);
  assert.match(tab.open('HD-2279'), /Open Vendor Case/);
}

function testCompletionNeedsAllSeven() {
  const tab = sim();
  assert.deepEqual(plain(tab.run('HD_PRACTICE_SET.set.complete')), ['HD-2155', 'HD-2156', 'HD-2157', 'HD-2277', 'HD-2278', 'HD-2279', 'HD-2280']);
  tab.run("hdMatrixAssignGroup('HD-2156', 'Desktop Support (Tier 2)')");
  tab.run("hdConvertSet('HD-2155', 'item', 'Calendar delegate access'); hdConvertSet('HD-2155', 'requestedFor', 'Nina Patel'); hdConvertSet('HD-2155', 'mailbox', 'Omar Haddad'); hdConvertSet('HD-2155', 'permission', 'Editor (delegate)'); hdConvertToRequest('HD-2155')");
  assert.equal(tab.run('hdPracticeClosed()'), false, '2-C still on hold');
  // Module 1's practice set has no complete list: every ticket, as before.
  const m01 = sim({ url: 'https://academy.test/sim/?practice=its-01&student=stu-m02p#/helpdesk/tickets' });
  assert.equal(m01.run('HD_PRACTICE_SET.set.complete'), undefined);
  m01.run("hdState.tickets.slice(1).forEach((t) => { t.status = 'Resolved'; })");
  assert.equal(m01.run('hdPracticeClosed()'), false);
  m01.run("hdState.tickets.forEach((t) => { t.status = 'Resolved'; })");
  assert.equal(m01.run('hdPracticeClosed()'), true);
  // Module 1's own queue opens on its old list view.
  assert.doesNotMatch(m01.view('helpdesk/tickets'), /Incidents ›/);
}

// A run saved when Omar approved at conversion (before 2026-12-18) keeps its
// approval and its early-grant line, and the grant still works after a reload.
function testSavedRunApprovedAtConversionStillLoads() {
  const local = store();
  const first = sim({ local });
  first.run("hdConsoleAction('HD-2155', 'grant')");
  first.run("hdConvertSet('HD-2155', 'item', 'Calendar delegate access'); hdConvertSet('HD-2155', 'requestedFor', 'Nina Patel'); hdConvertSet('HD-2155', 'mailbox', 'Omar Haddad'); hdConvertSet('HD-2155', 'permission', 'Editor (delegate)'); hdConvertToRequest('HD-2155')");
  first.run("const t = hdTicketById('HD-2155'); t.request.approval = 'Approved'; t.consoleState.arrived.push({ id: 'omar-approves', from: 'Omar Haddad', text: 'I approve this request in the portal. Nina Patel is my assistant.', time: 'Wed 13:00' }); t.consoleState.critical[0].text = 'Granted access before the mailbox owner approved'; hdSave()");
  const again = sim({ local });
  const t = again.ticket('HD-2155');
  assert.equal(t.request.approval, 'Approved');
  assert.match(again.open('HD-2155'), /data-hd-arrival="omar-approves"/);
  assert.deepEqual(again.feedback('HD-2155').critical, ['Granted access before the mailbox owner approved'], 'the saved line stays as saved');
  again.run("hdConsoleAction('HD-2155', 'grant')");
  assert.ok(again.ticket('HD-2155').consoleState.actions.some((a) => a.id === 'grant'), 'the grant goes through');
}

const tests = [testTheSetOpensOnWednesday, testTicket2ARequestAndApproval, testTicket2BLinksAndNextDay, testTicket2CThreeAttemptsThenResolve, testNewTicketsArriveOnNextDay, testTicket2DDeadDock, testTicket2ELeaver, testTicket2FLeasedCopier, testTicket2GIncidentReport, testAllSevenFinishTheLab, testNoDeadEnds, testCompletionNeedsAllSeven, testSavedRunApprovedAtConversionStillLoads];
let failed = 0;
for (const test of tests) {
  try { test(); console.log(`ok   ${test.name}`); } catch (error) { failed += 1; console.error(`FAIL ${test.name}\n${error.stack}`); }
}
if (failed) { console.error(`${failed} of ${tests.length} failed`); process.exit(1); }
console.log(`hdesk-m02-practice-tickets: all ${tests.length} passed`);
