// Help Desk Module 9 (key its-04) course page, portal/it-support-module-04.js,
// on the shared Help Desk Learn It engine (it-support-learn-engine.js), as
// Modules 2 and 5:
//
//   - The catalogue: Lab 9.8 (75 min, Practice It since the Prove It moved the
//     gate), Lab 9.9 (70 min, Practice It) and the Prove It (35 min) from the
//     old 180-minute lab; 480 minutes in all, and ITHD-101.7 keeps all 180 lab
//     minutes. The four filed lessons keep their keys, titles and 75 minutes.
//   - Module Home: shown as Module 9 in week 5; five lessons (9.1 to 9.5) from
//     four filed lesson keys, then two Knowledge Checks (9.6, 9.7), the two
//     practice labs (9.8, 9.9) and the Prove It (9.10); counts from the step
//     list and from the lab keys; no minutes; each reading's done mark on its
//     own row. The engine's Home replaced the old hero, rail and "3 labs" line.
//   - The lessons: 14 tables numbered 1 to 14 in order, five numbered
//     diagrams, every mention of a table or diagram saying which lesson or
//     page holds it; none of the banned words.
//   - Lesson 9.2's taught-only topic (a static address left from another
//     network) is taught there and never rehearsed: it stays out of the checks,
//     the card sort, the lab cards, the "What You'll Learn" lists, the
//     Coming-up lines, the objective and the catalogue text.
//   - The "Name it" card sort, on page 10 of Lesson 9.1: twelve cards, three
//     boxes, a wrong box says why, the right box settles the card; all twelve
//     right saves "complete" and nothing else.
//   - The two Knowledge Checks (9.6: six questions, 9.7: ten): no feedback
//     until Submit; under 70% fails and shows no right answer; 70% or more
//     saves "complete" once confirmed; a lower retake, or a pass saved before
//     the move to the engine, keeps the pass; a failed save keeps the results.
//   - The Prove It instructions screen (9.10) opens the simulator shift
//     (?prove=its-04), in its not started, submitted and returned states.
//   - Lab 9.8: the coach's Finish saves an attempt only when HD-2212 and
//     HD-2213 are resolved and the request SR-2222 is in the work.
//   - Lab 9.9: the practice set's message saves one completion record, and
//     only for the five tickets the simulator's set reports.
//   - The instructor sheets: the new lab labels and the Lab 9.9 sheet.
//
// The portal runs in tests/portal-vm.js. Synthetic data only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ROOT = path.join(__dirname, '..');
const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
// The check and page tests here read questions and choices in their written
// order: a random source of 0.999999 keeps every shuffle in that order. The
// shuffle itself is tested in hdesk-learn-engine.test.js (testShuffles).
run('HdeskLearn.random = () => 0.999999');
// Module 9's page memory and player live in the shared Help Desk engine.
run("var M9 = HdeskLearn.get('its-04')");
ctx.render = () => {};
let signedIn = null;
ctx.currentUser = async () => signedIn;

const SIM = new URL(run('SIM_ORIGIN')).origin;
const HD = run(`PROGRAMS.find((p) => p.slug === 'it-support')`);
const LabRuntime = run('LabRuntime');
const page = () => run(`MODULE_LABS['it-support/9']`);
const studentOf = (user) => LabRuntime.anonymousStudentId(user);
const copy = (value) => JSON.parse(JSON.stringify(value));
const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const STATE_ID = 'its04-page-v1';
const GUIDED = 'lab-its-04-connectivity';
const PRACTICE = 'lab-its-04-practice-tickets';
const PROVE = 'lab-its-04-prove-it';
// The tickets the simulator's practice set reports as done: 9-B's three linked
// children (HD-2216 to HD-2218) are not part of it. A tab opened before
// 2026-12-30 sends the first five only; with parts=2 it sends all eleven.
const OLD_TICKETS = ['HD-2214', 'HD-2215', 'HD-2219', 'HD-2220', 'HD-2221'];
const TICKETS = [...OLD_TICKETS, 'HD-2361', 'HD-2362', 'HD-2363', 'HD-2364', 'HD-2365', 'HD-2366'];
const DAY = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const PAGE_FILE = path.join(ROOT, 'portal/it-support-module-04.js');
const PLAYER_FILE = path.join(ROOT, 'portal/it-support-module-04-player.js');
const READINGS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const PLAYER = run('ITS04_PLAYER');
// What a student must never see (and the catalogue must never say).
// The Prove It card links ?prove=its-04 since its shift was built.
const BANNED = /Module 0?4\b|lab VM|CompTIA|220-1201|HD-2104|HD-2105|HD-2113|Connected But Nothing Works/i;
// Lesson 9.2's taught-only topic. It teaches it; nothing else practises it.
const CAUSE = /static address|from another network|DHCP Enabled: No|192\.168\.0\.20|guest Wi-Fi/i;
// The practice tickets' causes, which a Coming-up line must not name.
const PRACTICE_CAUSES = /2\.4|microwave|fiber|backup|cellular|guest|VPN|personal phone|static|another network|Enabled: No/i;

function hdUser(attempts = {}, name = 'm09page') {
  return {
    userId: `user-${name}`, email: `${name}@test.invalid`, trackCode: 'HDESK',
    enrollments: [{ programSlug: 'it-support', status: 'active', accessMode: 'full' }],
    remoteModuleProgress: {}, remoteVerifiedModuleProgress: {}, remoteModuleDetail: {},
    latestLabAttemptByKey: attempts, openLabRedoFeedbackByLabKey: {}, openLabRedosByModuleKey: {},
  };
}
function fresh(user) {
  ctx.supabaseCalls.length = 0;
  ctx.supabaseResponder = () => ({ data: null, error: null });
  ctx.localStorage.clear();
  run('itsUnrecordedWalkthroughs.clear(); itsBlockedWalkthroughs.clear(); itsIncompleteWalkthroughs.clear()');
  run('M9.loadedFor = null; M9.screen = null; M9.player = null; M9.ui = {}');
  run('its04SortPicks = {}; its04SortUser = null; its04SortFailed = false; its04SortSaving = false');
  signedIn = user;
}
const inserts = (labKey) => ctx.supabaseCalls.filter((c) => c.table === 'lab_attempts' && c.op === 'insert' && (!labKey || c.payload.lab_key === labKey));
function replyCatcher() {
  const replies = [];
  return { replies, source: { postMessage: (data, origin) => replies.push(copy({ data, origin })) } };
}
async function quiet(fn) {
  const original = ctx.console.error;
  ctx.console.error = () => {};
  try { return await fn(); } finally { ctx.console.error = original; }
}
async function flush() {
  LabRuntime.flushAllCaseStateWrites();
  for (let i = 0; i < 8; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
const flushSaves = async () => { LabRuntime.flushAllCaseStateWrites(); await settle(); };
function statusLine(html, labKey) {
  const match = new RegExp(`data-its-lab-status="${labKey}"[^>]*>[\\s\\S]*?<span>([\\s\\S]*?)</span>`).exec(html);
  assert.ok(match, `a status line for ${labKey}`);
  return match[1];
}
// A step's row in Module Home's step groups (which replaced the rail).
function homeRow(html, target) {
  const match = new RegExp(`<a class="hdl-row is-(\\w+)" href="[^"]*" data-hdl-go="${target}">([\\s\\S]*?)</a>`).exec(html);
  assert.ok(match, `a step row for ${target}`);
  return { ticked: match[1] === 'done', look: match[1], text: match[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() };
}
const section = (html, id) => {
  const start = html.indexOf(`id="${id}"`);
  assert.ok(start >= 0, `section ${id}`);
  return html.slice(start, html.indexOf('</section>', start));
};
const words = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ');
const submitted = (at = '2026-11-26T15:00:00Z') => ({ completedAt: at, reviewedAt: null, redoRequested: false, supersededAt: null });
const checks = () => copy(run('ITS04_CHECKS'));
// A screen as the student sees it: 9.6 ('learn'), 9.7 ('aplus') or 9.10 ('prove').
function onScreen(user, name) {
  page().view(user, HD);
  run(`M9.screen = '${name}'`);
  const html = page().view(user, HD);
  run('M9.screen = null');
  return html;
}
// One lesson page, drawn with its part's page memory as given.
function lessonPage(reading, index, ui = {}) {
  run(`M9.ui = ${JSON.stringify(ui)}; M9.player = { reading: ${reading}, page: ${index} }`);
  const html = run('M9.playerHtml')(HD);
  run('M9.player = null; M9.ui = {}');
  return html;
}
// Every lesson page, drawn in turn, with every card open and the ladder climbed,
// so all the text the clicks show is there.
function allPages() {
  const open = { power: ['0', '1', '2'], problems: ['0', '1', '2', '3', '4', '5'], sizes: '6', steps: '6' };
  return READINGS.flatMap((reading) => PLAYER[reading].map((_, i) => lessonPage(reading, i, open))).join('');
}
// Answers every question (one choice each) and submits.
function sitCheck(id, choices) {
  const act = (action) => run('M9.checkAction')(action, id);
  act('start');
  choices.forEach((choice, i) => { run('M9.checkChoose')(choice, id); act(i < choices.length - 1 ? 'next' : 'submit'); });
}
const resultCards = (html) => html.split('<li class="hdl-result ').slice(1).map((card) => card.slice(0, card.indexOf('</li>')));
// The card sort's block, from its opening tag to its footer.
const sortBlock = (html) => {
  const start = html.indexOf('id="its04-cardsort"');
  assert.ok(start >= 0, 'the card sort');
  const footer = html.indexOf('data-live="sort-status"', start);
  return html.slice(start, html.indexOf('</div>', footer));
};

/* ------------------------------------------------------------ catalogue */

function testCatalogue() {
  const m = HD.modules['its-04'];
  assert.deepEqual([m.number, m.week, m.durationMinutes, m.lessons, m.labs], [9, 5, 480, 4, 3]);
  assert.equal(m.title, 'Networking Fundamentals for Support', 'the filed title');
  assert.deepEqual(copy(m.curriculumItems.map((item) => [item.key, item.title, item.durationMinutes, item.parentAllocations.map((a) => [a.code, a.minutes])])), [
    ['its-04-lesson-01', 'IP Addressing, Subnets & How Networks Talk', 75, [['ITHD-101.7', 75]]],
    ['its-04-lesson-02', 'Diagnostic Commands: ipconfig, ping, tracert & nslookup', 75, [['ITHD-101.7', 75]]],
    ['its-04-lesson-03', 'DHCP, DNS & Recognizing APIPA', 75, [['ITHD-101.7', 75]]],
    ['its-04-lesson-04', 'Domain Joining & Explaining Network Issues in Plain Language', 75, [['ITHD-101.7', 75]]],
  ], 'the filed lesson keys, titles, minutes and parents');
  const labs = copy(run('LABS').filter((l) => l.module === 'its-04'));
  // Since the Prove It moved the gate, Lab 9.8 is Practice It, like the
  // practice tickets. Each lab's number is its step number on Module Home.
  assert.deepEqual(labs.map((l) => [l.key, l.title, l.instructionalMinutes, l.phase || null, l.parentAllocations.map((a) => [a.code, a.minutes])]), [
    [GUIDED, 'Lab 9.14 · Guided Lab: the connectivity checklist', 75, 'practice', [['ITHD-101.7', 75]]],
    [PRACTICE, 'Lab 9.15 · Practice tickets (not graded)', 70, 'practice', [['ITHD-101.7', 70]]],
    [PROVE, 'Module 9 · Prove It: Independent Ticket', 35, null, [['ITHD-101.7', 35]]],
  ]);
  const parent = labs.reduce((sum, l) => sum + l.parentAllocations.reduce((s, a) => s + a.minutes, 0), 0);
  assert.equal(parent, 180, 'ITHD-101.7 keeps the old lab’s 180 minutes');
  const lessons = m.curriculumItems.reduce((sum, item) => sum + item.durationMinutes, 0);
  assert.equal(lessons + labs.reduce((sum, l) => sum + l.instructionalMinutes, 0), 480, 'lessons and labs still total 480');
  const text = JSON.stringify({ labs, summary: m.summary, objectives: m.curriculumItems.map((i) => i.objective), skills: m.skills });
  assert.doesNotMatch(text, BANNED, 'no catalogue text names a banned word');
  assert.doesNotMatch(text, /comptia\.org|RFC|Windows Server 20\d\d/i);
  assert.doesNotMatch(text, CAUSE, 'no catalogue text names the Lesson 9.2 topic');
  assert.doesNotMatch(text, /Lab 9\.([1-9]|1[0-3])\b/, 'no old lab number');
}

/* ----------------------------------------------------------------- page */

function testPageContent() {
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  assert.match(html, /class="hdl-shell its04-shell"/);
  assert.match(html, /Module 9 · 8 Hours · Week 5/, 'the header shows Module 9, 480 minutes, week 5');
  assert.doesNotMatch(html, /its01-lesson"|data-its-reading-action|munified-nav|its01-hero|A\+ check|Guided labs/, 'the old lesson cards, rail, hero and A+ check are gone');
  assert.doesNotMatch(html, /id="its04-prove-it"|id="its04-checks"|\?prove=/, 'Home has no Prove It or check section: they open as screens');
  const shown = words(html);
  const banned = /.{0,60}(Module 0?4\b|lab VM|CompTIA|220-1201|HD-2104|HD-2105|HD-2113|Connected But Nothing Works).{0,60}/i.exec(shown);
  assert.equal(banned && banned[0], null, 'nothing a student sees names a banned word');
  assert.doesNotMatch(html, BANNED, 'nor does the markup');
  assert.doesNotMatch(html, /comptia\.org|rfc-editor|datatracker|\bRFC\b|Windows Server 20\d\d/i);
  // The whole files, comments included.
  const source = fs.readFileSync(PAGE_FILE, 'utf8');
  const player = fs.readFileSync(PLAYER_FILE, 'utf8');
  assert.doesNotMatch(source, BANNED);
  assert.doesNotMatch(player, BANNED);
  assert.doesNotMatch(source, /Windows Server 20\d\d|comptia\.org|itsRegisterCoachModule|its06/i);
  // The objective, word for word, with its marks drawn.
  assert.ok(shown.includes('A+ Core 1: 2.1 TCP and UDP ports and protocols · 2.2 wireless networking technologies · 2.4 network configuration concepts (VPN) · 2.5 networking hardware · 2.6 SOHO network configuration and IP addressing · 2.7 internet connection types and network types · 2.8 networking tools · 3.2 cable types and connectors · 5.5 troubleshoot network issues.'));
  assert.ok(shown.includes('A+ Core 2: 1.7 Windows networking on a client · 2.3 wireless security protocols and authentication · 2.10 SOHO network security.'));
  assert.doesNotMatch(shown, /Competencies:/, 'no internal mapping notes on the hero (2026-12-20)');
  assert.ok(shown.includes('trace a user’s connection from the desk to the internet, check the physical link first'));
  assert.doesNotMatch(shown, /`|(?<!\*)\*\*(?!\*)/, 'no stray marks on Home');

  // Nine lessons (9.1 to 9.9), each page headed "Learn It · Lesson 9.N"; students never see "Reading N".
  const all = allPages();
  READINGS.forEach((n) => assert.equal((all.match(new RegExp(`>Learn It · Lesson 9\\.${n}<`, 'g')) || []).length, PLAYER[n].length, `Lesson 9.${n} on each of its pages`));
  assert.doesNotMatch(words(all + html), /Reading \d|Module 0?4\b/, 'students see Lesson N.M, never Reading N');
  assert.doesNotMatch(all, BANNED);
  assert.doesNotMatch(all, /comptia\.org|rfc-editor|datatracker|\bRFC\b|Windows Server 20\d\d/i);
  // Five diagrams, each a wide and a narrow drawing, each with a visible
  // number the lessons can point at.
  assert.equal((all.match(/<figure /g) || []).length, 5, 'five diagrams');
  ['From the desk to the internet', 'Read an address', 'The checklist', 'Two ways a name gets an address', 'Inside or outside'].forEach((title, i) => {
    assert.equal((all.match(new RegExp(`role="img" aria-label="${esc(title)}"`, 'g')) || []).length, 2, `${title}: a wide and a narrow drawing`);
    assert.ok(all.includes(`<p class="its01-dg-heading">Diagram ${i + 1} · ${esc(title)}</p>`), `${title} is captioned Diagram ${i + 1}`);
  });
  const figures = all.split('<figure ').slice(1).map((piece) => piece.slice(0, piece.indexOf('</figure>')));
  figures.forEach((figure) => {
    assert.match(figure, /<p class="its01-sr-only" id="its04-dg-[a-z]+-desc">[^<]{40,}/, 'alt text');
    assert.equal((figure.match(/aria-describedby="its04-dg-[a-z]+-desc"/g) || []).length, 2, 'both drawings point at the alt text');
  });
  // Tables 1 to 14 in lesson order: the captions, exactly.
  const captions = copy(run('ITS04_ENGINE_LESSONS')).flatMap((lesson) => lesson.blocks.filter((b) => b.table).map((b) => b.table.caption));
  assert.deepEqual(captions.filter((caption) => /^Table \d/.test(caption)), [
    'Table 1 · The boxes on the way out', 'Table 2 · Cables and connectors', 'Table 3 · Tools you’ll hear about', 'Table 4 · Internet connections', 'Table 5 · Network types',
    'Table 6 · Read an address', 'Table 7 · The connectivity checklist (KB-0108; in this order, every time)', 'Table 8 · Read the output', 'Table 9 · Ports you’ll meet (TCP unless marked)',
    'Table 10 · The commands in this module', 'Table 11 · Wi-Fi at Northstar: the three bands', 'Table 12 · Wi-Fi at Northstar: the standards', 'Table 13 · Wi-Fi at Northstar: the two networks', 'Table 14 · When a domain join fails',
  ], 'the captions run 1 to 14, in order, with no repeat');
  // Each numbered table is drawn on its page, as a table or as the part's label.
  captions.filter((caption) => /^Table \d/.test(caption)).forEach((caption) => assert.ok(all.includes(esc(caption)), `${caption} is on a page`));
  // The tables of Lessons 9.6 to 9.9 carry a title and no number.
  const unnumbered = captions.filter((caption) => !/^Table \d/.test(caption));
  assert.deepEqual(unnumbered, [
    'Copper cable categories', 'The two wire orders', 'Thunderbolt by version', 'Fiber: Two Kinds', 'The Older Ones', 'What You See Today', 'PoE standards', 'It Comes and Goes', 'It Is Slow or Uneven', 'It Half Works or Refuses',
    'Protocols and encryption', 'Four ways to check',
    'Domain joined or workgroup', 'What each setting does, and how it fails', 'Four ways to connect', 'Three network profiles',
    'Lock the Router Itself', 'Control What Passes Through', 'Wireless settings', 'Firewall settings',
  ]);
  unnumbered.forEach((caption) => assert.ok(all.includes(esc(caption)), `${caption} is on a page`));
  const plain = (readings) => readings.reduce((sum, n) => sum + PLAYER[n].reduce((s, _, i) => s + (lessonPage(n, i).match(/<caption>/g) || []).length, 0), 0);
  assert.equal(plain([1, 2, 3, 4, 5]), 7, 'seven tables of Lessons 9.1 to 9.5 stay plain tables (the rest are drawn by their part)');
  assert.equal(plain([6, 7, 8, 9]), 19, 'nineteen plain tables in Lessons 9.6 to 9.9');
  assert.doesNotMatch(all, /Priorities in this module|Priorities against/);
  ['Optional, earning the same credit as the screen:', 'Short-range radios:'].forEach((text) => assert.ok(words(all).includes(text), text));
  assert.ok(words(all).includes('TCP sets up a conversation and checks everything arrived'), 'the TCP and UDP line under Table 9');
  // The four replacements for Module 4.
  // These sit in table cells the parts draw, so read them from the lesson data.
  const lessonData = JSON.stringify(copy(run('ITS04_ENGINE_LESSONS')));
  [
    'which you first saw on the docks and monitors earlier in the course (Table 2 on page 7 of this lesson)',
    'The docks and monitors you met earlier use these',
    'A Bluetooth headset (Module 8)',
    'Is that service listening (you met it in Module 7)',
  ].forEach((text) => assert.ok(lessonData.includes(text), text));
  // One key sentence from each lesson.
  [
    'A network is a chain, and a “can’t connect” ticket means one link in the chain is broken.',
    'Changing someone’s settings without writing down the old values is a serious mistake, because they may need them back.',
    'Your fixes are on the user’s side: a cable, a jack, a fresh address, a cleared cache, one setting, the VPN.',
    'a home router or guest Wi-Fi can’t answer for company names.',
    'Leave out addresses, acronyms and team jargon, and never promise a time you can’t keep.',
  ].forEach((text) => assert.ok(all.includes(esc(text)), `the lessons show: ${text}`));
  // Typed lines render as code, with no stray markers.
  assert.match(all, /<code class="hdl-code">ipconfig \/all<\/code>/);
  assert.match(all, /<code class="hdl-code">Test-NetConnection &lt;host&gt; -Port &lt;n&gt;<\/code>/);
  assert.match(all, /<code class="hdl-code">TcpTestSucceeded : True<\/code>/);
  assert.doesNotMatch(words(all), /`|(?<!\*)\*\*(?!\*)/, 'no stray marks');
  // The file the curriculum check reads: four lessons with the filed titles,
  // each its filed 75 minutes plus its 45-minute share of the lab. The new
  // lessons are readings inside these four, so the pairs don't change.
  const pairs = [...source.matchAll(/title:\s*'((?:[^'\\]|\\.)*)',\s*minutes:\s*(\d+)/g)].map((m) => [m[1].replace(/\\'/g, "'"), Number(m[2])]);
  assert.deepEqual(pairs, [
    ['IP Addressing, Subnets & How Networks Talk', 120],
    ['Diagnostic Commands: ipconfig, ping, tracert & nslookup', 120],
    ['DHCP, DNS & Recognizing APIPA', 120],
    ['Domain Joining & Explaining Network Issues in Plain Language', 120],
  ]);
  // Sources: the four Microsoft Learn pages, no RFCs.
  const sources = section(html, 'its04-sources');
  assert.deepEqual([...sources.matchAll(/class="msources-title-text">([^<]*)</g)].map((m) => m[1]), ['ipconfig', 'nslookup', 'Test-NetConnection', 'TCP/IP addressing and subnetting']);
  assert.equal((sources.match(/learn\.microsoft\.com/g) || []).length, 4);
}

// Every mention of a table or diagram says where it is, and says it right:
// the lesson (in Lesson 9.N) or the page ("on page P of this lesson").
function testReferencesSayWhere() {
  const lessons = copy(run('ITS04_ENGINE_LESSONS'));
  // Where each table and diagram sits: its lesson number and page number.
  const tableAt = {};
  const diagramAt = {};
  READINGS.forEach((n) => {
    const { blocks } = copy(run('M9.reading')(n));
    PLAYER[n].forEach((pageData, i) => pageData.at.forEach((at) => {
      const block = blocks[at];
      const numbered = block.table && /^Table (\d+)/.exec(block.table.caption);
      if (numbered) tableAt[Number(numbered[1])] = { lesson: n, page: i + 1 };
      if (block.diagram) diagramAt[block.diagram] = { lesson: n, page: i + 1 };
    }));
  });
  assert.equal(Object.keys(tableAt).length, 14);
  assert.deepEqual(tableAt[5], { lesson: 1, page: 9 });
  assert.deepEqual(tableAt[11], { lesson: 4, page: 6 });
  assert.deepEqual(tableAt[14], { lesson: 5, page: 4 });
  // Every piece of student text that can mention one: lesson blocks, learn and
  // Coming-up lines, the card sort, the checks and the coach step.
  const texts = [];
  const collect = (value) => {
    if (typeof value === 'string') texts.push(value);
    else if (value && typeof value === 'object') Object.entries(value).forEach(([key, v]) => { if (key !== 'caption' && key !== 'h') collect(v); });
  };
  collect(lessons.map((lesson) => lesson.blocks));
  collect(run('ITS04_CARD_SORT'));
  collect(run('ITS04_CHECKS'));
  const coaches = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-coaches.js'), 'utf8');
  assert.ok(coaches.includes('(Table 9 in Lesson 9.3)'), 'the Lab 9.14 coach step points at Table 9 in Lesson 9.3');
  assert.doesNotMatch(coaches.slice(coaches.indexOf("'hd-m04'")), /\(Table 8\)/, 'the old number is gone from the hd-m04 coach');
  let mentions = 0;
  texts.forEach((text) => {
    for (const m of text.matchAll(/\bTable (\d+)\b(?! ·)/g)) {
      const rest = text.slice(m.index + m[0].length);
      const n = Number(m[1]);
      const onPage = /^ \(?on page (\d+)(?: of this lesson| and Table)/.exec(rest);
      const inLesson = /^ in Lesson 9\.(\d)/.exec(rest);
      assert.ok(onPage || inLesson, `"Table ${n}" says where it is: ${text.slice(Math.max(0, m.index - 30), m.index + 60)}`);
      if (onPage) assert.equal(tableAt[n].page, Number(onPage[1]), `Table ${n} is on page ${tableAt[n].page}`);
      if (inLesson) assert.equal(tableAt[n].lesson, Number(inLesson[1]), `Table ${n} is in Lesson 9.${tableAt[n].lesson}`);
      mentions += 1;
    }
  });
  assert.ok(mentions >= 30, `found ${mentions} table mentions`);
  // The old wording is gone, and the diagram mention says where it is.
  assert.ok(texts.some((t) => t.includes('(diagram 5 on page 4 of this lesson)')));
  assert.deepEqual(diagramAt.inside, { lesson: 5, page: 4 });
  assert.ok(texts.some((t) => t.includes('Table 8 (on page 6 of this lesson) shows how to read what comes back')));
  assert.ok(texts.some((t) => t.includes('Table 14 (on page 4 of this lesson) shows the three errors')));
  assert.ok(texts.some((t) => t.includes('(Table 7 on page 5 of this lesson; KB-0108)')));
  assert.ok(texts.some((t) => t.includes('(Table 2 on page 7 and Table 4 on page 9 of this lesson)')));
  texts.forEach((t) => assert.doesNotMatch(t, /\bReading \d/, `Lesson, not Reading: ${t.slice(0, 60)}`));
  // The ten check lines the plan lists, old to new.
  const all = checks();
  const why = (id, i) => all[id].questions[i].why;
  [['learn', 0, '(Table 7 in Lesson 9.3)'], ['learn', 4, '(Lesson 9.4; Table 8 in Lesson 9.3)'], ['aplus', 0, '(Table 6 in Lesson 9.2)'], ['aplus', 2, '(Table 9 in Lesson 9.3; Module 7)'],
    ['aplus', 3, '(Table 11 in Lesson 9.4)'], ['aplus', 4, '(Table 1 in Lesson 9.1)'], ['aplus', 5, '(Table 6 in Lesson 9.2)'], ['aplus', 6, '(Table 4 in Lesson 9.1)'],
    ['aplus', 7, '(Table 3 in Lesson 9.1)'], ['aplus', 8, '(Table 2 in Lesson 9.1)']].forEach(([id, i, text]) => assert.ok(why(id, i).includes(text), `${id} ${i + 1}: ${text}`));
  Object.values(all).forEach((check) => check.questions.forEach((q) => q.ifWrong.forEach((line) => assert.doesNotMatch(line || '', /\bTable \d|[Dd]iagram \d/, 'no If wrong line cites a table or diagram'))));
}

// Lesson 9.2's taught-only topic is taught there and nowhere else it could
// be rehearsed.
function testLessonTwoTopicStaysInLessonTwo() {
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  // It is in Lesson 9.2: what it is, how it shows, why Windows falls back, the fix.
  const two = words(PLAYER[2].map((_, i) => lessonPage(2, i)).join(''));
  assert.match(two, /a static address left from another network/i);
  assert.match(two, /DHCP Enabled: No/);
  assert.match(two, /192\.168\.0\.20/);
  assert.match(two, /guest Wi-Fi/);
  assert.match(two, /write down every value that’s there/);
  assert.match(two, /Edit IP Settings/i);
  assert.match(two, /Automatic \(DHCP\)/);
  // Diagram 2 is the one figure that may show a static address.
  const drawn = (key) => ['wide', 'narrow'].map((layout) => words(run(`ITS04_DIAGRAM_DRAW.${key}('${layout}')`)));
  drawn('address').forEach((text) => {
    assert.match(text, /192\.168\.0\.20/);
    assert.match(text, /An address from another network/);
    assert.match(text, /Edit IP settings Automatic \(DHCP\) Manual/);
  });
  ['path', 'ladder', 'names', 'inside'].forEach((key) => drawn(key).forEach((text) => assert.doesNotMatch(text, CAUSE, `no other diagram (${key}) shows the Lesson 9.2 topic`)));

  // The learn lists and the Coming-up lines.
  const heads = copy(run('ITS04_ENGINE_LESSONS')).flatMap((lesson) => lesson.blocks.filter((b) => b.h));
  // In filed-lesson order: 9.1, 9.2, 9.6, 9.3, 9.4, 9.8, 9.5, 9.7, 9.9.
  assert.deepEqual(heads.map((h) => h.learn.length), [4, 3, 4, 4, 4, 3, 3, 4, 4], 'three or four items for each lesson');
  heads.forEach((h) => h.learn.forEach((item) => assert.doesNotMatch(item, CAUSE, `"${item}" never names the Lesson 9.2 topic`)));
  const comingUp = heads.filter((h) => h.comingUp);
  assert.equal(comingUp.length, 5, 'a Coming-up line for each of Lessons 9.1 to 9.5');
  comingUp.forEach((h) => {
    assert.doesNotMatch(h.comingUp, CAUSE, `"${h.comingUp}" never names the Lesson 9.2 topic`);
    assert.doesNotMatch(h.comingUp, PRACTICE_CAUSES, `"${h.comingUp}" never names a practice ticket’s cause`);
    assert.match(h.comingUp, /Lab 9\.1[45]\b/, 'the lab numbers match their steps');
  });
  // The objective, the card sort, the checks, the page checks and the lab cards.
  assert.doesNotMatch(run('ITS04_OBJECTIVE'), CAUSE);
  assert.doesNotMatch(JSON.stringify(copy(run('ITS04_CARD_SORT'))), CAUSE);
  ['its04-lab-9-1', 'its04-lab-9-2'].forEach((id) => assert.doesNotMatch(words(section(html, id)), CAUSE, `${id} never names the Lesson 9.2 topic`));
  // Both labs submitted, so the Prove It screen opens (2026-12-26 lock).
  const proveScreen = words(onScreen(hdUser({ [GUIDED]: submitted(), [PRACTICE]: submitted() }), 'prove'));
  assert.match(proveScreen, /Start Prove It/);
  assert.doesNotMatch(proveScreen, CAUSE, 'the Prove It screen never names it');
  // The two lab cards alone: the flashcard deck follows them since 2026-12-30.
  const labCards = words(section(html, 'its04-lab-9-1') + section(html, 'its04-lab-9-2'));
  assert.doesNotMatch(labCards, /microwave|2\.4 GHz|fiber|cellular|guest|VPN|personal phone/i, 'the lab cards name no practice cause');
  const all = checks();
  all.learn.questions.forEach((q, i) => assert.doesNotMatch(JSON.stringify(q), CAUSE, `Learn It question ${i + 1} never names the Lesson 9.2 topic`));
  all.aplus.questions.forEach((q, i) => {
    // A+ question 1 is spec wording and stays: its choice "Someone set a
    // static address" and its If wrong line are a distractor about APIPA, not
    // a step that has the student work the topic.
    if (i === 0) {
      assert.equal(q.choices[0], 'Someone set a static address');
      assert.match(q.ifWrong[0], /static address/);
      return;
    }
    assert.doesNotMatch(JSON.stringify(q), CAUSE, `A+ question ${i + 1} never names the Lesson 9.2 topic`);
  });
  // The page checks and parts (hdesk-m09-player.test.js covers them in detail).
  // Lessons 9.6 to 9.9 (2026-12-30) are the addendum's wording, and a wrong
  // choice there may name a static address or the guest network (9.9 teaches
  // one). Their questions and right answers still never do.
  READINGS.forEach((n) => PLAYER[n].forEach((p) => [p.check, ...(p.more || [])].filter(Boolean).forEach((c) => {
    const said = n <= 5 ? JSON.stringify(c) : JSON.stringify([c.q, c.options[c.answer]]);
    assert.doesNotMatch(said, CAUSE, `page check "${c.q}"`);
  })));
  // Their static-address question (which gateway fits a typed address) is the
  // addendum's own; none of them is the Lesson 9.2 case.
  ['aplusSpeeds', 'aplusWindowsNet'].forEach((id) => assert.doesNotMatch(JSON.stringify(all[id]), /from another network|DHCP Enabled: No|192\.168\.0\.20/i, `${id} never names the Lesson 9.2 case`));
}

// No diagram line is wider than the drawing (0.56 em a character, the
// estimate the drawing code wraps with) at the engine's sizes for that
// layout, and every box fits.
function testDiagramsFit() {
  const DG = copy(run('HdeskLearn.DG'));
  for (const key of ['path', 'address', 'ladder', 'names', 'inside']) {
    for (const layout of ['wide', 'narrow']) {
      const svg = run(`ITS04_DIAGRAM_DRAW.${key}('${layout}')`);
      const [, w, h] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
      // Wide draws about 1:1 at 1,280 px: no wider than Module 2's widest diagram.
      if (layout === 'wide') assert.ok(Number(w) <= 780, `${key} wide: ${w} units wide`);
      else assert.equal(Number(w), 320, `${key} narrow: 320 units wide`);
      assert.doesNotMatch(svg, /undefined|NaN/, `${key} ${layout}: no undefined text or number`);
      const boxes = [...svg.matchAll(/<rect class="its01-dg-box[^"]*" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)].map((m) => m.slice(1).map(Number));
      for (const m of svg.matchAll(/<text class="([^"]+)" x="([\d.]+)" y="([\d.]+)"([^>]*)>([^<]*)</g)) {
        if (m[4].includes('middle') || m[4].includes('"end"') || m[1] === 'its01-dg-num-text') continue;
        const size = m[1].includes('its01-dg-title') ? DG[layout].title : DG[layout].text;
        const [x, y] = [Number(m[2]), Number(m[3])];
        const right = x + m[5].replace(/&[a-z#0-9]+;/g, 'x').length * size * 0.56;
        assert.ok(right <= Number(w) + 1, `${key} ${layout}: "${m[5]}" fits across`);
        assert.ok(y <= Number(h), `${key} ${layout}: "${m[5]}" fits down`);
        // Text inside a box stays inside that box.
        const box = boxes.find(([bx, by, bw, bh]) => x >= bx && x <= bx + bw && y > by && y <= by + bh);
        if (box) assert.ok(right <= box[0] + box[2] + 1, `${key} ${layout}: "${m[5]}" fits its box`);
      }
      for (const m of svg.matchAll(/<rect class="[^"]*" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)) {
        assert.ok(Number(m[1]) + Number(m[3]) <= Number(w) + 1 && Number(m[2]) + Number(m[4]) <= Number(h) + 1, `${key} ${layout}: a box fits`);
      }
      // Every word drawn is in the screen-reader description.
      const said = run(`its04DiagramWords('${key}')`);
      for (const m of svg.matchAll(/<text[^>]*>([^<]+)</g)) {
        const text = m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').trim();
        text.split(/\s+/).forEach((word) => assert.ok(said.includes(word.replace(/[.,:;]$/, '')), `${key} ${layout}: "${word}" is in the description`));
      }
    }
  }
  // The labels the spec names are drawn.
  const drawn = (key) => ['wide', 'narrow'].map((layout) => run(`ITS04_DIAGRAM_DRAW.${key}('${layout}')`).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' '));
  drawn('path').forEach((text) => ['MAC', '3C-52-82-…', '2F-15', 'port 2-15', 'NS-SW-2F', 'PoE', 'Fiber', '(primary)', 'Cellular', 'Network Operations’ side'].forEach((label) => assert.ok(text.includes(label), `diagram 1 shows ${label}`)));
  drawn('address').forEach((text) => ['10.20.10.141', '192.168.0.20', '192.168.0.1', 'Automatic (DHCP)', 'Manual', 'private, Northstar’s', 'company DNS', 'dynamic'].forEach((label) => assert.ok(text.includes(label), `diagram 2 shows ${label}`)));
  drawn('ladder').forEach((text) => ['One person, or many?', 'Is there a link?', 'A valid address?', 'Do names work?', 'Is the service up?', 'Fixed? Verify', 'it down.'].forEach((label) => assert.ok(text.includes(label), `diagram 3 shows ${label}`)));
  // The cache box wraps its text, so its pieces are checked one by one.
  drawn('names').forEach((text) => ['DNS cache:', '10.20.0.45', '08:10)', 'dc01 · 10.20.0.10', '10.20.0.50', 'ipconfig /flushdns', 'ping intranet', 'nslookup intranet', 'old server', '2.4 GHz', '5 GHz', '6 GHz'].forEach((label) => assert.ok(text.includes(label), `diagram 4 shows ${label}`)));
  drawn('inside').forEach((text) => ['vpn.northstar.example', 'company DNS', 'file shares', 'intranet', 'On the corporate network', 'The provisioning account', 'The right OU', 'internet'].forEach((label) => assert.ok(text.includes(label), `diagram 5 shows ${label}`)));
}

// A diagram never grows past the lesson card on a phone: the engine's drawing
// rules cap its width, and a note's paragraphs each get their own <p>.
function testPhoneWidthAndNote() {
  const css = fs.readFileSync(path.join(ROOT, 'portal/it-support-module-01.css'), 'utf8');
  assert.match(css, /svg\.its01-dg-narrow\s*\{[^}]*max-width:\s*420px/, 'the phone drawing is capped');
  assert.match(css, /svg\.its01-dg-wide\s*\{[^}]*max-width:\s*780px/, 'the wide drawing is capped');
  assert.match(css, /@container \(max-width: 560px\)/, 'the phone drawing swaps in by card width');
  const user = hdUser();
  fresh(user);
  // 9.3 page 6 holds the note "Why calls break up but email works": three paragraphs.
  const html = lessonPage(3, 5);
  const note = /<div class="its01-note[^"]*"[\s\S]*?<\/div>/.exec(html) || /<aside[\s\S]*?<\/aside>/.exec(html);
  assert.ok(note, 'the note is drawn');
  assert.equal((note[0].match(/<p>/g) || []).length, 3, 'three paragraphs, not one');
  assert.match(note[0], /A Teams call sends audio in a steady stream of small packets/);
  assert.match(note[0], /Email and web pages just retry/);
  assert.match(note[0], /<code class="hdl-code">ping<\/code>/, 'code shows as code inside a note');
}

function testLabCards() {
  const user = hdUser();
  fresh(user);
  const html = page().view(user, HD);
  const guided = section(html, 'its04-lab-9-1');
  assert.match(guided, /Lab 9\.14 · Guided Lab: the connectivity checklist/);
  assert.match(guided, /data-its04-console-launch href="[^"]*\?coach=hd-m04&amp;restart=1&amp;student=[^"]*&amp;parts=2#/, 'Lab 9.14 launches the hd-m04 coach with its new parts');
  assert.match(guided, /Start Lab 9\.14 walkthrough/);
  assert.match(guided, /INC0010523[\s\S]*INC0010524[\s\S]*RITM0010164[\s\S]*INC0010627/);
  assert.match(guided, /Part A[\s\S]*Part B[\s\S]*Part C[\s\S]*Part D[\s\S]*Part E/);
  assert.match(guided, /Jonah Pryce[\s\S]*Farah Qureshi[\s\S]*Kenji Watanabe/);
  assert.ok(words(guided).includes('The lab is complete when all five parts are done.'));
  assert.match(guided, /A coach guides you through each step\./, 'no step count');
  assert.match(guided, /Show me the command/);
  assert.ok(words(guided).includes('Practice: not graded. Feedback only, no score.'));
  // Since the Prove It moved the gate, Lab 9.14 is Practice It.
  assert.match(guided, /Practice It · coached/);
  assert.doesNotMatch(guided, /instructor reviews/i);
  // Module 9 has no optional extension.
  assert.doesNotMatch(guided, /extension|hd-m04-ext/i);
  assert.doesNotMatch(guided, /`/, 'the lab text renders its code, no backticks');
  assert.match(guided, /<code class="hdl-code">ping<\/code>/);
  assert.doesNotMatch(guided, /Time:/, 'no minutes on a lab card');
  const practice = section(html, 'its04-lab-9-2');
  assert.match(practice, /Lab 9\.15 · Practice tickets \(not graded\)/);
  assert.match(practice, /\?practice=its-04&amp;student=[^"]*&amp;parts=2#/, 'Lab 9.15 opens practice set its-04 with its new tickets');
  assert.doesNotMatch(practice, /&amp;done=/, 'a new student has no finished tickets to carry');
  assert.match(practice, /Practice: not graded/);
  assert.match(practice, /9-A, [\s\S]*9-B, [\s\S]*9-C, [\s\S]*9-D, [\s\S]*9-E, [\s\S]*9-F[\s\S]*9-G[\s\S]*9-H[\s\S]*9-I[\s\S]*9-J[\s\S]*9-K/);
  assert.match(practice, /it arrives with three more tickets about it/);
  assert.match(practice, /“Check my work” feedback and no score/);
  assert.match(practice, /completed Lab 9\.15\./);
  assert.equal(statusLine(html, PRACTICE), 'Finish all eleven tickets: work each to Resolved, or hand it to the right team, and give it your work note.');
  // An account that finished the five old tickets shows as submitted, and its
  // link carries them so the simulator opens them as done.
  const finished = hdUser({ [PRACTICE]: submitted() });
  fresh(finished);
  assert.match(section(page().view(finished, HD), 'its04-lab-9-2'), new RegExp(`&amp;done=${OLD_TICKETS.join(',')}&amp;parts=2#`));
  fresh(user);
  // The lab minutes: 75 / 70 / 35.
  assert.deepEqual([GUIDED, PRACTICE, PROVE].map((k) => run(`LABS.find((l) => l.key === '${k}').instructionalMinutes`)), [75, 70, 35]);
  // The page's own Prove It step, not the platform's generic box.
  assert.doesNotMatch(html, /standard-its-04-assessment-module/);
  ['its04-checks', 'its04-checks-2', 'its04-aplus-speeds', 'its04-aplus-windows', 'its04-lab-9-1', 'its04-lab-9-2', 'its04-prove-it'].forEach((target) => assert.ok(homeRow(html, target), `${target} is always a link`));
  assert.doesNotMatch(html, /Your progress:|Guided labs|Lab progress|3 labs/i, 'one lab count only, from the step list');

  // Lab 9.14 is Practice It since the Prove It moved the gate: a saved
  // walkthrough is complete at once, with no instructor review.
  const saved = hdUser({ [GUIDED]: submitted() });
  fresh(saved);
  const savedHtml = page().view(saved, HD);
  const line = statusLine(savedHtml, GUIDED);
  assert.match(line, /^Lab 9\.14: Complete · /);
  assert.doesNotMatch(line, /waiting for instructor review/);
  assert.equal(homeRow(savedHtml, 'its04-lab-9-1').ticked, true);
}

/* ----------------------------------------------------------------- home */

function testHome() {
  const user = hdUser();
  fresh(user);
  let html = page().view(user, HD);
  // The counts come from the step list and the lab keys, not typed numbers.
  // (The engine's Home replaced the old hero, which typed "2" and "1".)
  const steps = copy(run('ITS04_STEPS'));
  assert.equal(steps.filter((s) => s.reading !== undefined).length, 9, 'nine lessons');
  assert.deepEqual(steps.map((s) => s.num), Array.from({ length: 16 }, (_, i) => `9.${i + 1}`));
  const count = (name) => steps.filter((s) => s.section === name).length;
  assert.deepEqual([count('learn'), count('practice'), count('prove')], [13, 2, 1]);
  const keys = copy(run('ITS04_LAB_KEYS'));
  const practiceLabs = keys.filter((k) => run('itsLabIsPractice')(k)).length;
  assert.deepEqual([practiceLabs, keys.length - practiceLabs], [count('practice'), count('prove')], 'the lab counts match the lab keys');
  assert.match(html, new RegExp(`0/${count('learn')} Done[\\s\\S]*0/${count('practice')} Done[\\s\\S]*0/${count('prove')} Passed`), 'the header boxes count Learn It, Practice It and Prove It');
  assert.match(html, /0 of 16 steps done/, 'the progress line counts steps, in the tiles’ words');
  assert.doesNotMatch(html, /3 labs/i);
  assert.doesNotMatch(html, /about \d+ minutes|hours? left|minutes left/, 'no row shows minutes');
  assert.ok(steps.every((s) => s.about === undefined));
  assert.equal(homeRow(html, 'its04-reading-1').look, 'next');
  ['its04-reading-2', 'its04-reading-3', 'its04-checks', 'its04-checks-2'].forEach((target) => assert.equal(homeRow(html, target).look, 'todo'));
  assert.match(homeRow(html, 'its04-reading-3').text, /9\.3 · The Connectivity Checklist/);
  assert.match(homeRow(html, 'its04-reading-6').text, /9\.6 · Speeds, Distances and Power/);
  assert.match(homeRow(html, 'its04-reading-7').text, /9\.7 · /);
  assert.match(homeRow(html, 'its04-reading-8').text, /9\.8 · /);
  assert.match(homeRow(html, 'its04-reading-9').text, /9\.9 · /);
  assert.match(homeRow(html, 'its04-checks').text, /9\.10 · Knowledge Check/);
  assert.match(homeRow(html, 'its04-checks-2').text, /9\.11 · /);
  assert.match(homeRow(html, 'its04-aplus-speeds').text, /9\.12 · /);
  assert.match(homeRow(html, 'its04-aplus-windows').text, /9\.13 · /);
  assert.match(homeRow(html, 'its04-lab-9-1').text, /9\.14 · Guided Lab/);
  assert.match(homeRow(html, 'its04-lab-9-2').text, /9\.15 · Practice Tickets/);
  assert.match(homeRow(html, 'its04-prove-it').text, /9\.16 · Assessment Lab/);

  // Each reading's done mark counts on its own: Lessons 9.1 and 9.2 share one
  // filed lesson, but 9.1 done does not make 9.2 done.
  const state = run('itsReadingsState')(user, 'its-04');
  LabRuntime.saveCaseState('its-04-readings-v1', 'its-04', user, { ...state, readings: { 'its-04-reading-1': '2026-12-17T12:00:00Z', 'its-04-reading-3': '2026-12-17T12:30:00Z' } });
  html = page().view(user, HD);
  assert.deepEqual(READINGS.map((n) => homeRow(html, `its04-reading-${n}`).look), ['done', 'next', 'done', 'todo', 'todo', 'todo', 'todo', 'todo', 'todo']);
  assert.match(html, /2\/13 Done/);

  // Prove It: waiting is not passed; returned shows Returned; only an approval passes.
  const proveRow = (attempt) => {
    const u = hdUser({ [PROVE]: attempt });
    fresh(u);
    const view = page().view(u, HD);
    return { view, row: homeRow(view, 'its04-prove-it') };
  };
  assert.match(proveRow(submitted()).row.text, /In Review/);
  assert.match(proveRow(submitted()).view, /0\/1 Passed/);
  assert.match(proveRow({ ...submitted(), reviewedAt: '2026-11-25T15:00:00Z', redoRequested: true }).row.text, /Returned/);
  assert.match(proveRow({ ...submitted(), reviewedAt: '2026-11-25T15:00:00Z' }).view, /1\/1 Passed/);
}

/* ------------------------------------------------ 9.16 Prove It screen */

function testProveScreen() {
  // Both Practice It labs submitted: the Prove It opens (2026-12-26 lock).
  const user = hdUser({ [GUIDED]: submitted(), [PRACTICE]: submitted() });
  fresh(user);
  const html = onScreen(user, 'prove');
  const card = section(html, 'its04-prove-it');
  assert.match(html, /<li><a href="#\/program\/it-support\/module\/9">Module 9<\/a><\/li>\s*<li><span aria-current="page">9\.16<\/span>/, 'breadcrumb … › Module 9 › 9.16');
  assert.match(card, /Prove It · Graded by Your Instructor/);
  assert.match(card, />Module 9 · Prove It: Independent Ticket<\/h1>/);
  assert.ok(card.includes(esc(run('ITS04_PROVE_SUMMARY'))), 'the old Prove It card text, word for word');
  assert.match(card, /Type the checklist’s commands in PowerShell/);
  assert.match(card, /35 minutes/);
  assert.match(card, /<ul class="hdl-prove-facts"><li>No coach<\/li><\/ul>/, 'no ticket count (the rubric sets none)');
  ['Before You Start', 'Work alone. Don’t put any course content into an AI tool.',
    'There are no hints and no right/wrong feedback while you work.', 'Your instructor reviews your work and sets your grade.',
    'Once you submit, Module 10 opens, even before it’s graded.', 'If your result is under 70%, your instructor will ask you to review and redo it.'].forEach((text) => assert.ok(card.includes(esc(text)), `the card shows ${text}`));
  // With both labs submitted, the opened screen carries no lock line.
  assert.doesNotMatch(card, /locked|Finish .* first to open/i);
  // Module 10 is the next module by number, and only the Prove It gates Module 9.
  assert.equal(Object.values(HD.modules).filter((m) => m.number === 10).length, 1);
  assert.deepEqual(copy(run('moduleRequiredLabKeys')(HD, 'its-04', hdUser())), [PROVE]);
  // Start opens the simulator exactly as before; Not Yet goes back to Module Home.
  assert.match(card, /<a class="hdl-continue" data-hdl-prove-launch href="[^"]*\?prove=its-04&amp;student=[^"]*" target="_blank" rel="opener">[\s\S]*?Start Prove It<\/a>/);
  assert.match(card, /<a class="hdl-back" href="#\/program\/it-support\/module\/9">Not Yet<\/a>/);
  assert.match(statusLine(card, PROVE), /Press Submit in the simulator when you finish the ticket\./, 'one ticket, not a queue');
  // Drawing the screen starts nothing.
  assert.equal(inserts().length, 0);

  // The old "Work the guided lab first" line is gone (2026-12-26).
  assert.match(card, /Start Prove It/);
  assert.doesNotMatch(card, /the guided lab, first/);
  // Submitted: nothing left to open, no instructions, the status line.
  const proved = hdUser({ [PROVE]: submitted() });
  fresh(proved);
  const sent = section(onScreen(proved, 'prove'), 'its04-prove-it');
  assert.doesNotMatch(sent, /\?prove=|Before You Start|Not Yet/, 'a submitted Prove It opens nothing');
  assert.match(statusLine(sent, PROVE), /waiting for instructor review/);
  // Returned: Reopen, and the redo notice.
  const back = hdUser({ [PROVE]: { ...submitted(), reviewedAt: '2026-11-25T15:00:00Z', redoRequested: true } });
  fresh(back);
  const returned = section(onScreen(back, 'prove'), 'its04-prove-it');
  assert.match(returned, /\?prove=its-04[\s\S]*Reopen the Prove It/);
  assert.match(returned, /Returned for revision/);
}

/* ------------------------------------------------------------ card sort */

async function testCardSort() {
  const sort = copy(run('ITS04_CARD_SORT'));
  const NET = 'Network cable or connector', DESK = 'Desk cable or connector', TOOL = 'Tool';
  assert.deepEqual(sort.buckets, [NET, DESK, TOOL], 'three boxes');
  assert.equal(sort.cards.length, 12, 'twelve cards');
  const byBox = (box) => sort.cards.filter((c) => c.answer === box).map((c) => c.name).sort();
  assert.deepEqual(byBox(NET), ['F-type on coax', 'LC fiber', 'RJ11', 'RJ45 on Cat 6']);
  assert.deepEqual(byBox(DESK), ['DisplayPort', 'HDMI', 'Lightning', 'USB-C']);
  assert.deepEqual(byBox(TOOL), ['Cable tester', 'Punchdown tool', 'Toner probe', 'Wi-Fi analyzer']);
  sort.cards.forEach((c) => { assert.ok(c.desc && c.why, `${c.name}: a one-line description and a line for the right box`); });
  sort.buckets.forEach((b) => assert.ok(sort.whyNot[b], `a why-not line for ${b}`));
  sort.cards.forEach((c) => sort.buckets.filter((b) => b !== c.answer).forEach((b) => assert.ok(!sort.whyNot[b].includes(c.answer), `${b}'s line never names ${c.answer}`)));
  assert.doesNotMatch(JSON.stringify(sort), BANNED);

  const user = hdUser({}, 'm09sort');
  fresh(user);
  page().view(user, HD); // loads the student's saved state, as opening the module does
  // Page 10 of Lesson 9.1, after Table 5 and diagram 1; no other page has it.
  let html = lessonPage(1, 9);
  assert.equal(PLAYER[1][9].swap[28], 'cardsort');
  assert.ok(html.indexOf('data-hdl-diagram="path"') < html.indexOf('id="its04-cardsort"'), 'after diagram 1');
  const lessonText = copy(run('M9.reading')(1)).blocks;
  assert.ok(lessonText[26].table.caption.startsWith('Table 5'), 'Table 5 is the last table before diagram 1');
  assert.ok(lessonText[27].diagram === 'path' && lessonText[28].cardsort === true);
  READINGS.forEach((n) => PLAYER[n].forEach((p, i) => { if (!(n === 1 && i === 9)) assert.ok(!lessonPage(n, i).includes('its04-cardsort'), `no card sort on ${n}.${i + 1}`); }));
  assert.equal((html.match(/class="its02-sort-card"/g) || []).length, 12);
  // Every card has a decorative drawing and a line for a wrong box.
  assert.equal((html.match(/<svg class="its04-sort-art"[^>]*aria-hidden="true"/g) || []).length, 12, 'a drawing on each card');
  sort.cards.forEach((c) => assert.ok(sort.really[c.id], `${c.name}: what it really is`));
  const pick = run('its04Sort');
  const dev = sort.cards.find((c) => c.id === 'usbc');
  const draw = () => { run('M9.player = { reading: 1, page: 9 }'); const out = run('M9.playerHtml')(HD); run('M9.player = null'); return out; };
  // A wrong box: its line, nothing settles, nothing saved.
  pick('usbc', TOOL);
  let block = sortBlock(draw());
  assert.ok(block.includes(esc(sort.whyNot[TOOL])));
  assert.ok(block.includes(esc(sort.really.usbc)), 'a wrong box also says what the card really is');
  assert.ok(!block.includes(esc(dev.why)));
  assert.notEqual(LabRuntime.load(STATE_ID, user, {}).cardSortCompleted, true);
  // The right box shows the card's line and settles it.
  pick('usbc', DESK);
  assert.ok(sortBlock(draw()).includes(esc(dev.why)), 'the right box shows the card’s line');
  // Every engine card sort uses the same words (2026-12-17): "Right." and "Not quite.".
  assert.match(sortBlock(draw()), /<strong>Right\.<\/strong><\/p><p class="its01-check-why">/);
  // Eleven of twelve: still not complete.
  sort.cards.filter((c) => c.id !== 'usbc' && c.id !== 'analyzer').forEach((c) => pick(c.id, c.answer));
  assert.notEqual(LabRuntime.load(STATE_ID, user, {}).cardSortCompleted, true, 'eleven of twelve is not done');
  // The twelfth: complete, saved with its time and nothing else.
  pick('analyzer', TOOL);
  await flushSaves();
  const state = LabRuntime.load(STATE_ID, user, {});
  assert.equal(state.cardSortCompleted, true);
  assert.ok(state.cardSortCompletedAt);
  // (The two newer A+ Checks have a field for their own answers, still empty.)
  assert.deepEqual(Object.keys(state).filter((k) => /answer|pick|bucket/i.test(k) && state[k] !== null), [], 'no picks saved');
  block = sortBlock(draw());
  assert.match(block, /Name it card sort complete/);
  assert.match(block, /data-its04-sort-reset/, 'Start again stays');
  assert.equal(inserts().length, 0, 'the card sort saves no lab attempt');
  // Start again: every card goes back to no box.
  run('its04ResetSort')();
  assert.doesNotMatch(sortBlock(draw()), /is-right/);
  // The status line is a stable focus target (Try again goes away once pressed).
  assert.match(sortBlock(draw()), /data-k="sort-status"/);
  // A late save clears "saving" only for the newest save; a failed retry puts
  // focus back on Try again (2026-12-17).
  ctx.heldSaves = [];
  ctx.drawKeys = [];
  run('var realSave = its04Save; var realDraw = its04Learn.draw; its04Save = (cb) => { if (cb) heldSaves.push(cb); }; its04Learn.draw = (k) => drawKeys.push(k)');
  try {
    run('its04SaveSort')();
    run('its04SaveSort')(true);
    ctx.heldSaves[0](true);
    assert.equal(run('its04SortSaving'), true, 'an older save leaves the flag to the newer one');
    ctx.heldSaves[1](false);
    assert.equal(run('its04SortSaving'), false, 'the newest save clears it');
    assert.equal(run('its04SortFailed'), true);
    assert.equal(ctx.drawKeys[ctx.drawKeys.length - 1], 'sort-retry', 'focus back on Try again');
  } finally {
    run('its04Save = realSave; its04Learn.draw = realDraw; its04SortFailed = false; its04SortSaving = false');
  }
}

/* --------------------------------------------------------------- checks */

function testCheckContent() {
  const all = checks();
  assert.deepEqual(Object.keys(all), ['learn', 'aplus', 'aplusSpeeds', 'aplusWindowsNet']);
  assert.equal(all.learn.questions.length, 6, 'Learn It: six questions');
  assert.equal(all.aplus.questions.length, 12, 'A+ Core 1 Networking: twelve questions');
  assert.equal(all.aplusSpeeds.questions.length, 12, 'A+ Speeds: twelve questions');
  assert.equal(all.aplusWindowsNet.questions.length, 12, 'A+ Windows Networking: twelve questions');
  assert.deepEqual(Object.values(all).map((check) => check.title), ['Knowledge Check', 'A+ Check: Core 1 Networking', 'A+ Check: Speeds, Distances and Power', 'A+ Check: Windows Networking and Network Security']);
  Object.entries(all).forEach(([id, check]) => assert.equal(check.intro, undefined, `${id}: no intro`));
  assert.equal(run('ITS04_CHECK_PASS_TENTHS'), 7, 'the pass mark stays 70%');
  // The right answers, by the choice's text. A+ question 10 is the new VPN question.
  assert.deepEqual(all.aplus.questions.slice(0, 10).map((q) => q.choices[q.answer]), [
    'The PC couldn’t get an address from DHCP', 'DNS', '445', 'Connect on the 5 GHz band',
    'Power over Ethernet (a PoE switch or injector)', '172.20.4.10', 'WISP', 'A toner probe', 'Cat 6a', 'An encrypted VPN tunnel to the company',
  ]);
  assert.match(all.aplus.questions[9].q, /^A sales rep will work from a hotel/);
  assert.deepEqual(all.learn.questions.map((q) => q.choices[q.answer]), [
    'Whether there’s a link: the cable, the wall jack and the light next to the network port',
    'Link them to one parent ticket and escalate the parent with the area, the start time and the evidence',
    'Write down what the setting is now and tell the user what you’re about to change',
    'Jitter and high latency',
    'The PC has an old answer cached, so `ipconfig /flushdns` should fix it',
    '“Your computer hadn’t picked up its network address, so it couldn’t reach anything. It has one now, and everything’s working.”',
  ]);
  assert.match(all.learn.questions[5].q, /Customer notes \(Additional comments in ServiceNow\)/);
  // The If wrong lines that no longer hint at the answer.
  assert.equal(all.learn.questions[0].ifWrong[0], 'The checklist asks other questions before this one.');
  assert.equal(all.learn.questions[0].ifWrong[3], 'The checklist asks other questions before this one.');
  for (const [id, check] of Object.entries(all)) {
    check.questions.forEach((q, i) => {
      assert.equal(q.choices.length, 4, `${id} ${i + 1}: four choices`);
      assert.equal(q.ifWrong[q.answer], null, `${id} ${i + 1}: no If wrong line on the answer`);
      q.choices.forEach((_, c) => { if (c !== q.answer) assert.ok(q.ifWrong[c], `${id} ${i + 1} choice ${c}: an If wrong line`); });
      assert.ok(q.why, `${id} ${i + 1}: a Why line`);
      // The letters move with the shuffle, so no line names one.
      [q.why, ...q.ifWrong].forEach((line) => { if (line) assert.doesNotMatch(line, /\b[A-D]\)|\(\*?[A-D]\*?\)|\*[A-D]\*/, `${id} ${i + 1}: no letter in "${line}"`); });
      q.ifWrong.forEach((line) => assert.ok(!line || !line.toLowerCase().includes(q.choices[q.answer].toLowerCase()), `${id} ${i + 1}: "${line}" names the answer`));
    });
    assert.doesNotMatch(JSON.stringify(check), BANNED, `${id}: no banned word`);
  }
  // The steps: the four checks follow the nine lessons, then the labs.
  const steps = copy(run('ITS04_STEPS'));
  assert.deepEqual(steps.filter((s) => s.check).map((s) => [s.num, s.check]), [['9.10', 'learn'], ['9.11', 'aplus'], ['9.12', 'aplusSpeeds'], ['9.13', 'aplusWindowsNet']]);
  // The facts the addendum wants in a check as well as on a page.
  const asked = JSON.stringify([...Object.values(all).map((check) => check.questions), READINGS.map((n) => PLAYER[n])]);
  const taught = READINGS.flatMap((n) => PLAYER[n].map((_, i) => lessonPage(n, i))).join('') + JSON.stringify(copy(run('ITS04_ENGINE_LESSONS')));
  const both = [/127\.0\.0\.1/, /Cat 5\b/, /Cat 7\b/, /Cat 8\b/, /55 m/, /802\.11a\b/, /802\.11b\b/, /802\.11g\b/, /15\.4 W/, /30 W/, /60 W/, /90 W/, /Thunderbolt 2/, /Thunderbolt 3/, /Thunderbolt 4/, /Thunderbolt 5/];
  both.forEach((fact) => {
    assert.match(taught, fact, `${fact} is on a lesson page`);
    assert.match(asked, fact, `${fact} is in a check`);
  });
  // Thunderbolt 1 is taught, and the approved wording gives it no question
  // (reported 2026-12-30; Thunderbolt 5 and 90 W appear only as wrong choices).
  assert.match(taught, /Thunderbolt 1\b|<td>1<\/td>|\["1",/, 'Thunderbolt 1 is on a lesson page');
}

async function testKnowledgeCheck(id, num, nextText, total, pass) {
  const user = hdUser({}, `m09check${id}`);
  fresh(user);
  const check = checks()[id];
  const right = check.questions.map((q) => q.answer);
  const wrong = (i) => (right[i] + 1) % 4;
  const act = (action) => run('M9.checkAction')(action, id);
  const screen = () => onScreen(user, id);
  const doneKey = `${id}CheckCompleted`;
  const row = () => homeRow(page().view(user, HD), { learn: 'its04-checks', aplus: 'its04-checks-2', aplusSpeeds: 'its04-aplus-speeds', aplusWindowsNet: 'its04-aplus-windows' }[id]);
  const percent = (n) => `${Math.round((n / total) * 100)}%`;

  // Intro: the title, the AI box and Start, nothing else.
  let html = screen();
  assert.match(html, new RegExp(`<span aria-current="page">${num.replace('.', '\\.')}</span>`));
  assert.ok(html.includes(`>${num} · ${check.title}</h1>`), 'the check’s own title');
  assert.match(html, /Answer without the assistance of AI\. No AI tools for knowledge checks\./);
  assert.match(html, /data-hdl-quiz="start"[^>]*>Start</);
  assert.doesNotMatch(html, new RegExp(`not graded|first answer|Question 1 of ${total}`, 'i'));

  // A question: no feedback while answering.
  act('start');
  html = screen();
  assert.match(html, new RegExp(`Question 1 of ${total}`));
  run('M9.checkChoose')(wrong(0), id);
  assert.doesNotMatch(screen(), /Correct|Incorrect|Not quite/);

  // One short of passing: results, no save, no right answer shown, Retake and Review Lessons.
  const failChoices = right.map((answer, i) => (i < total - pass + 1 ? wrong(i) : answer));
  sitCheck(id, failChoices);
  html = screen();
  const failed = total - (total - pass + 1);
  assert.ok(html.includes(`>${percent(failed)}<`), `${percent(failed)} shown`);
  assert.ok(html.includes(`${failed} of ${total} correct`));
  assert.match(html, /You need 70%\. Review the lessons, then retake it\./);
  assert.doesNotMatch(html, /CONGRATULATIONS/);
  assert.match(html, /<a class="hdl-continue" href="#\/program\/it-support\/module\/9"[^>]*>Review Lessons<\/a>/);
  assert.match(html, /Retake the Check/);
  const cards = resultCards(html);
  assert.equal(cards.length, total, 'all results at once');
  [0, 1].forEach((i) => {
    assert.match(cards[i], /Incorrect/);
    assert.ok(cards[i].includes(esc(check.questions[i].ifWrong[wrong(i)])), `question ${i + 1} explains the wrong choice`);
    assert.ok(!cards[i].includes(`<strong>${esc(check.questions[i].choices[right[i]])}</strong>`) && !cards[i].includes(esc(check.questions[i].why)), `question ${i + 1} never shows the right answer`);
  });
  assert.notEqual(LabRuntime.load(STATE_ID, user, {})[doneKey], true, 'a fail saves nothing');
  assert.equal(row().ticked, false);

  // Retake, exactly the pass mark: CONGRATULATIONS, saved once confirmed, with no score.
  act('retake');
  sitCheck(id, right.map((answer, i) => (i < total - pass ? wrong(i) : answer)));
  html = screen();
  assert.ok(html.includes(`>${percent(pass)}<`), `${percent(pass)} shown`);
  assert.match(html, /CONGRATULATIONS!/);
  assert.match(html, /Saving…/);
  assert.equal(row().ticked, false, 'not Done while it saves');
  await flushSaves();
  html = screen();
  assert.match(html, new RegExp(`Saved\\. ${num.replace('.', '\\.')} counts as done on Module 9 Home`));
  assert.ok(html.includes(`Next: ${nextText}`));
  const saved = LabRuntime.load(STATE_ID, user, {});
  assert.equal(saved[doneKey], true);
  assert.ok(saved[`${id}CheckCompletedAt`]);
  // The A+ Checks added 2026-12-30 keep a passing sitting's picks, as the newer
  // modules' checks do; the older two save no answers.
  const keepsPicks = id === 'aplusSpeeds' || id === 'aplusWindowsNet';
  assert.deepEqual(Object.keys(saved).filter((k) => /answer|pick/i.test(k) && saved[k] !== null), keepsPicks ? [`${id}CheckPicks`] : [], keepsPicks ? 'the passing picks are saved' : 'no answers saved');
  assert.deepEqual([saved.score, saved.bestScore], [0, 0], 'no score saved');
  assert.equal(inserts().length, 0, 'the check saves no attempt');
  assert.equal(row().ticked, true);
  // The other check is untouched.
  assert.notEqual(saved[id === 'learn' ? 'aplusCheckCompleted' : 'learnCheckCompleted'], true);

  // A lower retake never undoes the saved pass.
  act('retake');
  sitCheck(id, right.map((_, i) => wrong(i)));
  await flushSaves();
  assert.match(screen(), /Your earlier pass still counts on Module 9 Home/);
  assert.equal(LabRuntime.load(STATE_ID, user, {})[doneKey], true);
  assert.equal(row().ticked, true);
}

// A pass saved before this page moved to the engine still counts, and a lower
// retake doesn't undo it.
async function testOlderPassStillCounts() {
  for (const [id, target] of [['learn', 'its04-checks'], ['aplus', 'its04-checks-2']]) {
    const user = hdUser({}, `m09older${id}`);
    // The account's row, as the old page saved it.
    user.remoteCaseState = { 'its-04': { [STATE_ID]: { labId: STATE_ID, [`${id}CheckCompleted`]: true, [`${id}CheckCompletedAt`]: '2026-12-01T10:00:00.000Z', consoleStarted: false, consoleCompleted: false, savedAt: '2026-12-01T10:00:01.000Z' } } };
    fresh(user);
    assert.equal(homeRow(page().view(user, HD), target).ticked, true, `${id}: the earlier pass shows on Home`);
    assert.equal(run('M9.checks')[id].at, 'intro', 'no answers to show: the check opens on its intro');
    const right = checks()[id].questions.map((q) => q.answer);
    sitCheck(id, right.map((answer) => (answer + 1) % 4));
    await flushSaves();
    assert.equal(LabRuntime.load(STATE_ID, user, {})[`${id}CheckCompleted`], true, `${id}: the older pass is kept`);
    assert.equal(homeRow(page().view(user, HD), target).ticked, true);
  }
}

// A save the account refuses: the results stay, nothing says Done, Try Again saves it.
async function testCheckSaveThatFails() {
  const user = hdUser({}, 'm09save');
  fresh(user);
  page().view(user, HD);
  const right = checks().learn.questions.map((q) => q.answer);
  const realPersist = ctx.persistModuleCaseState;
  ctx.persistModuleCaseState = async () => false;
  try {
    sitCheck('learn', right);
    await quiet(flushSaves);
    const html = onScreen(user, 'learn');
    assert.equal(LabRuntime.load(STATE_ID, user, {}).learnCheckCompleted, false, 'a refused save takes the tick off');
    assert.match(html, /Your result didn’t save, so 9\.10 is not marked done yet/);
    assert.match(html, /data-hdl-quiz="retry"/);
    assert.match(html, />100%</, 'the results stay on screen');
    assert.equal(homeRow(page().view(user, HD), 'its04-checks').ticked, false);
  } finally {
    ctx.persistModuleCaseState = realPersist;
  }
  run('M9.checkAction')('retry', 'learn');
  await flushSaves();
  assert.equal(LabRuntime.load(STATE_ID, user, {}).learnCheckCompleted, true);
  assert.match(onScreen(user, 'learn'), /Saved\. 9\.10 counts as done/);
}

/* --------------------------------------------------------- Lab 9.14 save */

const ticket = (id, status = 'Resolved') => ({ id, status, console: { matrix: { impact: '3', urgency: '2', priority: 'P4' } } });
// All five parts: three records resolved, the request, and Part E (no ticket).
const ALL_PARTS = [ticket('HD-2212'), ticket('HD-2213'), ticket('SR-2222', 'Open'), ticket('HD-2360')];
const labWork = (tickets = ALL_PARTS, parts = ['E']) => ({ version: 1, tickets, parts });
const coachMessage = (source, work, student = studentOf(signedIn), id = 'hd-m04') => ({ data: { type: 'mnt-coach-complete', id, nonce: 'c-1', student, work }, origin: SIM, source });

async function testGuidedLabSave() {
  // Unfinished work: nothing saved and the simulator hears why.
  for (const work of [
    ...['HD-2212', 'HD-2213', 'HD-2360'].map((id) => labWork(ALL_PARTS.map((t) => (t.id === id ? ticket(id, 'In Progress') : t)))),
    ...ALL_PARTS.map((left) => labWork(ALL_PARTS.filter((t) => t !== left))),
    // The three records of the lab before 2026-12-30: Parts D and E are missing.
    labWork([ticket('HD-2212'), ticket('HD-2213'), ticket('SR-2222', 'Open')], []),
    // Part E not done.
    labWork(ALL_PARTS, []),
    labWork(ALL_PARTS, ['A']),
    labWork([ticket('HD-2196'), ticket('HD-2197'), ticket('SR-2207', 'Open')]),
    labWork([]),
  ]) {
    const user = hdUser();
    fresh(user);
    page().view(user, HD);
    const { replies, source } = replyCatcher();
    await page().onMessage(coachMessage(source, work));
    assert.equal(inserts().length, 0);
    assert.deepEqual(replies.map((r) => [r.data.saved, r.data.reason]), [[false, 'incomplete']]);
  }

  // Another student's work, another origin, or another module's coach: nothing saved.
  let user = hdUser();
  fresh(user);
  let catcher = replyCatcher();
  await page().onMessage(coachMessage(catcher.source, labWork(), 'student-someoneelse'));
  assert.equal(inserts().length, 0);
  assert.deepEqual(catcher.replies.map((r) => r.data.reason), ['other-student']);
  await page().onMessage({ ...coachMessage(catcher.source, labWork()), origin: 'https://elsewhere.test' });
  await page().onMessage(coachMessage(catcher.source, labWork(), studentOf(signedIn), 'hd-m06'));
  assert.equal(inserts().length, 0, 'another origin or coach saves nothing');
  assert.equal(catcher.replies.length, 1, 'and gets no reply from this page');

  // All five parts: one Lab 9.14 attempt, complete at once (Practice It: no
  // instructor review).
  user = hdUser();
  fresh(user);
  page().view(user, HD);
  catcher = replyCatcher();
  await page().onMessage(coachMessage(catcher.source, labWork()));
  assert.equal(inserts().length, 1, 'only Lab 9.14');
  const row = copy(inserts(GUIDED)[0].payload);
  assert.deepEqual([row.state, row.score, row.track_code], ['complete', null, 'HDESK']);
  assert.deepEqual(row.result.work.tickets.map((t) => [t.id, t.status]), [['HD-2212', 'Resolved'], ['HD-2213', 'Resolved'], ['SR-2222', 'Open'], ['HD-2360', 'Resolved']]);
  ['HD-2212', 'HD-2213', 'SR-2222', 'HD-2360', 'E'].forEach((part) => assert.ok(row.result.parts.some((id) => String(id).endsWith(part)), `result.parts names ${part}`));
  assert.deepEqual(catcher.replies.map((r) => r.data.saved), [true]);
  const html = page().view(user, HD);
  const line = statusLine(html, GUIDED);
  assert.match(line, /^Lab 9\.14: Complete · /);
  assert.doesNotMatch(line, /waiting for instructor review/);
  assert.equal(homeRow(html, 'its04-lab-9-1').ticked, true);
  assert.equal(run('M9.user').userId, user.userId, 'the engine page follows the student the message came from');
  await page().onMessage(coachMessage(replyCatcher().source, labWork()));
  assert.equal(inserts().length, 1, 'finishing again sends nothing new');

  // The save fails: not received, nothing shows submitted.
  user = hdUser();
  fresh(user);
  page().view(user, HD);
  ctx.supabaseResponder = (call) => (call.table === 'lab_attempts' && call.op === 'insert' ? { data: null, error: { message: 'network' } } : { data: null, error: null });
  catcher = replyCatcher();
  await quiet(() => page().onMessage(coachMessage(catcher.source, labWork())));
  assert.deepEqual(catcher.replies.map((r) => r.data.saved), [false]);
  assert.doesNotMatch(statusLine(page().view(user, HD), GUIDED), /submitted/);
}

// The coach's own end: the simulator's Lab 9.14 coach sends the records the
// page checks for.
function testCoachSendsWhatThePageNeeds() {
  const coaches = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-coaches.js'), 'utf8');
  // With parts=2 the coach also sends Part D's HD-2360 (2026-12-29).
  assert.match(coaches, /'hd-m04': typeof HD_PARTS === 'undefined' \|\| !HD_PARTS\.on \? \['HD-2212', 'HD-2213', 'SR-2222'\]/);
}

/* --------------------------------------------------------- Lab 9.15 save */

const practiceMessage = (source, { student = studentOf(signedIn), tickets = TICKETS, origin = SIM, nonce = 'p-1', id = 'its-04' } = {}) => ({
  data: { type: 'mnt-practice-complete', id, nonce, student, tickets }, origin, source,
});

async function testPracticeSave() {
  // The page saves exactly the tickets the simulator's set reports as done:
  // eleven with parts=2, not 9-B's three linked children.
  const simData = fs.readFileSync(path.join(ROOT, 'ui/helpdesk-data.js'), 'utf8');
  const set = /'its-04': \{ title:'Module 9 practice tickets',[\s\S]*?\n {4}parts2:\{ tickets:\[[^\]]*\], complete:\[([^\]]*)\]/.exec(simData);
  assert.ok(set, 'the its-04 practice set and its parts=2 tickets');
  const base = /complete:\[([^\]]*)\]/.exec(set[0])[1];
  assert.deepEqual(`${base},${set[1]}`.match(/HD-\d+/g), TICKETS);

  let user = hdUser();
  fresh(user);
  page().view(user, HD);
  const { replies, source } = replyCatcher();
  await page().onMessage(practiceMessage(source));
  assert.equal(inserts().length, 1);
  const row = copy(inserts()[0].payload);
  assert.deepEqual([row.lab_key, row.state, row.score, row.track_code], [PRACTICE, 'complete', null, 'HDESK']);
  assert.deepEqual(row.result, { source: 'mnt-practice-complete', practiceSet: 'its-04', tickets: TICKETS, parts: TICKETS }, 'completion and ticket ids only');
  assert.deepEqual(replies, [{ data: { type: 'mnt-practice-received', id: 'its-04', nonce: 'p-1', saved: true }, origin: SIM }]);
  const html = page().view(user, HD);
  assert.equal(statusLine(html, PRACTICE), `Lab 9.15: Complete · ${DAY}`);
  assert.equal(homeRow(html, 'its04-lab-9-2').ticked, true);
  await page().onMessage(practiceMessage(source, { nonce: 'p-2' }));
  assert.equal(inserts().length, 1, 'again: answered as saved, nothing inserted');

  // The order the simulator lists them in doesn't matter.
  user = hdUser();
  fresh(user);
  const reordered = replyCatcher();
  await page().onMessage(practiceMessage(reordered.source, { tickets: TICKETS.slice().reverse() }));
  assert.equal(inserts().length, 1);

  // Already in the database (another browser saved it): not saved twice.
  user = hdUser();
  fresh(user);
  ctx.supabaseResponder = (call) => (call.table === 'lab_attempts' && call.op === 'select' ? { data: [{ completed_at: '2026-11-26T15:00:00Z', reviewed_at: null, redo_requested: false, superseded_at: null }], error: null } : { data: null, error: null });
  const known = replyCatcher();
  await page().onMessage(practiceMessage(known.source));
  assert.equal(inserts().length, 0);
  assert.deepEqual(known.replies.map((r) => r.data.saved), [true]);

  // An account already on record as finished sends the old five again: it is
  // answered as saved and nothing more is inserted (no second-attempt saving).
  user = hdUser({ [PRACTICE]: submitted() });
  fresh(user);
  const earlier = replyCatcher();
  await page().onMessage(practiceMessage(earlier.source, { tickets: OLD_TICKETS }));
  assert.equal(inserts().length, 0);
  assert.deepEqual(earlier.replies.map((r) => r.data.saved), [true]);

  // Refused: wrong tickets, another student, signed out.
  for (const [name, fields, reason, setup] of [
    ['an old tab’s five, not yet on record', { tickets: OLD_TICKETS }, 'incomplete'],
    ['ten of the eleven', { tickets: TICKETS.slice(0, 10) }, 'incomplete'],
    ['9-B’s children added', { tickets: [...TICKETS, 'HD-2216', 'HD-2217', 'HD-2218'] }, 'incomplete'],
    ['a child instead of 9-B', { tickets: TICKETS.map((id) => (id === 'HD-2215' ? 'HD-2216' : id)) }, 'incomplete'],
    ['an extra ticket', { tickets: [...TICKETS, 'HD-2216'] }, 'incomplete'],
    ['a lab ticket instead', { tickets: TICKETS.map((id) => (id === 'HD-2221' ? 'HD-2212' : id)) }, 'incomplete'],
    ['no tickets', { tickets: [] }, 'incomplete'],
    ['another student', { student: 'student-someoneelse' }, 'other-student'],
    ['signed out', {}, 'signed-out', () => { signedIn = null; }],
  ]) {
    user = hdUser();
    fresh(user);
    const catcher = replyCatcher();
    const message = practiceMessage(catcher.source, fields);
    if (setup) setup();
    await page().onMessage(message);
    assert.equal(inserts().length, 0, name);
    assert.deepEqual(catcher.replies.map((r) => [r.data.saved, r.data.reason]), [[false, reason]], name);
  }
  // Module 8's set and another origin are not this page's.
  user = hdUser();
  fresh(user);
  const other = replyCatcher();
  await page().onMessage(practiceMessage(other.source, { id: 'its-06', tickets: ['HD-2198', 'HD-2199', 'HD-2200', 'HD-2201'] }));
  await page().onMessage(practiceMessage(other.source, { origin: 'https://elsewhere.test' }));
  assert.equal(inserts().length, 0);
  assert.equal(other.replies.length, 0, 'another set or origin gets no reply from this page');

  // A second tab saving at this moment holds the lock: busy, nothing inserted.
  user = hdUser();
  fresh(user);
  ctx.localStorage.setItem(`mnt.practice-save.${user.userId}.${PRACTICE}`, String(Date.now()));
  const busy = replyCatcher();
  await page().onMessage(practiceMessage(busy.source));
  assert.equal(inserts().length, 0);
  assert.deepEqual(busy.replies.map((r) => [r.data.saved, r.data.reason]), [[false, 'busy']]);

  // The save fails: not saved, nothing shows complete, the lock is released.
  user = hdUser();
  fresh(user);
  ctx.supabaseResponder = (call) => (call.table === 'lab_attempts' && call.op === 'insert' ? { data: null, error: { message: 'network' } } : { data: null, error: null });
  const failed = replyCatcher();
  await quiet(() => page().onMessage(practiceMessage(failed.source)));
  assert.deepEqual(failed.replies.map((r) => [r.data.saved, r.data.reason]), [[false, 'save-failed']]);
  assert.doesNotMatch(statusLine(page().view(user, HD), PRACTICE), /Complete/);
  assert.ok(!ctx.localStorage.getItem(`mnt.practice-save.${user.userId}.${PRACTICE}`), 'the lock is released');
}

// A message that isn't a coach or practice completion (the Prove It is not
// open) gets no reply and saves nothing.
async function testProveMessagesIgnored() {
  const user = hdUser();
  fresh(user);
  page().view(user, HD);
  const catcher = replyCatcher();
  await page().onMessage({ data: { type: 'mnt-prove-submitted', id: 'its-04', nonce: 'x', student: studentOf(user) }, origin: SIM, source: catcher.source });
  assert.equal(inserts().length, 0);
  assert.equal(catcher.replies.length, 0);
}

/* ------------------------------------------------------ instructor sheets */

function testInstructorSheets() {
  const sheet = run('AdminSubmissionSheet');
  assert.ok(sheet.has({ lab_key: PRACTICE }), 'Lab 9.15 has a sheet');
  const base = { track_code: 'HDESK', student_id: 'synthetic', score: null, pass_threshold: 70, completed_at: '2026-11-26T15:00:00Z' };
  const html = sheet.render({ ...base, id: 'm09p-1', lab_key: PRACTICE, result: { source: 'mnt-practice-complete', practiceSet: 'its-04', tickets: TICKETS } });
  assert.match(html, /Module 9 · Lab 9\.15 · Practice tickets \(not graded\)/);
  assert.ok(html.includes(TICKETS.join(', ')), 'the sheet lists the eleven tickets');
  assert.match(html, /No: Practice It, no score and no answers saved/);
  assert.equal(copy(run('adminGradingLabMeta')({ lab_key: PRACTICE, track_code: 'HDESK' })).kind, 'PRACTICE IT');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: PRACTICE, track_code: 'HDESK' }), false, 'Lab 9.15 is never in the review queue');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: GUIDED, track_code: 'HDESK' }), false, 'nor is Lab 9.14, now the Prove It gates the module');
  assert.equal(run('adminNeedsInstructorReview')({ lab_key: PROVE, track_code: 'HDESK' }), true, 'the Prove It is');
  const guided = sheet.render({ ...base, id: 'm09g-1', lab_key: GUIDED, result: { source: 'mnt-coach-complete', work: { version: 1, tickets: [] } } });
  assert.match(guided, /Module 9 · Lab 9\.14 · Guided Lab: the connectivity checklist/);
}

// The deck on the shared viewer (added 2026-12-30).
function testFlashcards() {
  const { sets, cards } = copy(run('ITS04_CARDS'));
  assert.equal(sets.length, 29, '29 sets');
  assert.equal(cards.length, 204, '204 cards');
  assert.equal(new Set(cards.map((card) => card.id)).size, 204, 'every card id is its own');
  assert.ok(cards.every((card) => card.front && card.back), 'every card has two sides');
  assert.ok(cards.some((card) => card.front === 'Metered switch: Wi-Fi or Ethernet'));
  const user = hdUser();
  fresh(user);
  const home = page().view(user, HD);
  assert.match(home, /id="its04-flashcards"/, 'Module Home offers the deck');
  assert.ok(home.indexOf('id="its04-lab-9-2"') < home.indexOf('id="its04-flashcards"') && home.indexOf('id="its04-flashcards"') < home.indexOf('id="its04-sources"'), 'after the labs, before the sources');
  const index = fs.readFileSync(path.join(ROOT, 'portal/index.html'), 'utf8');
  assert.ok(index.indexOf('it-support-module-04-cards.js?v=auto') > 0 && index.indexOf('it-support-module-04-cards.js?v=auto') < index.indexOf('it-support-module-04.js?v='), 'the deck loads before the page');
}

// Labs 9.8 and 9.9 are 9.14 and 9.15 now: no old lab number is left anywhere a
// student or an instructor reads.
function testNoOldLabNumberIsLeft() {
  const files = ['portal', 'portal/admin-sheets', 'ui'].flatMap((dir) => fs.readdirSync(path.join(ROOT, dir)).filter((f) => /\.(js|html)$/.test(f)).map((f) => `${dir}/${f}`));
  files.forEach((file) => {
    const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
    const old = /.{0,50}\bLab 9\.([1-9]|1[0-3])(?!\d).{0,30}/.exec(text);
    assert.equal(old && `${file}: ${old[0]}`, null, 'an old Module 9 lab number');
    // The old step numbers, in the words that named them before 2026-12-30.
    const step = /.{0,40}([Ss]teps 9\.6 and 9\.7|\(step 9\.10\)|\b(learn \(9\.6\)|aplus \(9\.7\))|num: '9\.([67]', section: 'learn', icon: 'ri-question|8', section: 'practice|9', section: 'practice|10', section: 'prove)).{0,30}/.exec(text);
    assert.equal(step && `${file}: ${step[0]}`, null, 'an old Module 9 step number');
  });
}

// Lessons 9.1 to 9.5 are as they were before the A+ lessons joined them: the
// fingerprint of master's blocks on 2026-12-30, their "Coming up" lines (which
// name the lab numbers) left out. A later, intended lesson edit updates it.
const OLD_LESSONS_PRINT = 'd7e00b1aaaeeff8d24d3da24cac6a9e5017ba5f7cc12d842b63712115f444e30';
function oldLessonsPrint(lessons) {
  const old = lessons.flatMap((lesson) => lesson.readings).filter((reading) => reading.number <= 5).sort((a, b) => a.number - b.number)
    .map((reading) => [reading.number, reading.heading, reading.learn, reading.blocks]);
  return require('node:crypto').createHash('sha256').update(JSON.stringify(old)).digest('hex');
}
function testOldLessonsUnchanged() {
  assert.equal(oldLessonsPrint(copy(run('ITS04_LESSONS'))), OLD_LESSONS_PRINT, 'the text of Lessons 9.1 to 9.5 changed');
}

function testCiRunsThisFile() {
  assert.match(fs.readFileSync(path.join(ROOT, 'bin/ci-check.sh'), 'utf8'), /^node tests\/hdesk-m09-page\.test\.js$/m);
}

/* -------------------------------------------------------------------- run */

(async () => {
  const tests = [testCatalogue, testPageContent, testReferencesSayWhere, testLessonTwoTopicStaysInLessonTwo, testDiagramsFit, testPhoneWidthAndNote, testLabCards, testHome, testProveScreen, testCardSort,
    testCheckContent, () => testKnowledgeCheck('learn', '9.10', '9.11 · A+ Check: Core 1 Networking', 6, 5), () => testKnowledgeCheck('aplus', '9.11', '9.12 · A+ Check: Speeds, Distances and Power', 12, 9),
    () => testKnowledgeCheck('aplusSpeeds', '9.12', '9.13 · A+ Check: Windows Networking and Network Security', 12, 9), () => testKnowledgeCheck('aplusWindowsNet', '9.13', '9.14 · Guided Lab', 12, 9),
    testOlderPassStillCounts, testCheckSaveThatFails, testGuidedLabSave, testCoachSendsWhatThePageNeeds, testPracticeSave, testProveMessagesIgnored, testInstructorSheets, testFlashcards, testNoOldLabNumberIsLeft, testOldLessonsUnchanged, testCiRunsThisFile];
  for (const test of tests) await test();
  console.log(`hdesk-m09-page: ${tests.length} tests passed`);
})().catch((error) => { console.error(error); process.exit(1); });
