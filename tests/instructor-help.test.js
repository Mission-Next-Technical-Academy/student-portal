// Instructor dashboard help (portal/instructor-help.js). Synthetic data only.
//  1. The tour skips steps whose control is not on the page.
//  2. An instructor never gets admin-only steps; an admin does.
//  3. Help text: roster wording, no emails, no student data, no admin-only controls in the instructor text.
//  4. The "?" popover: open, close, Escape returns focus to its button, one open at a time.
//  5. Wiring: app.js hooks, script/link tags in index.html, SOC only (no Help Desk entry).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ROOT = path.join(__dirname, '..');
const ctx = loadPortal();
const run = (code) => vm.runInContext(code, ctx);
const call = (fn, ...args) => { ctx.__args = args; return run(`InstructorHelp.${fn}(...__args)`); };
const plain = (v) => JSON.parse(JSON.stringify(v));

const instructor = { isInstructor: true, isAdmin: false };
const admin = { isAdmin: true, isInstructor: false };
const cfg = () => run('InstructorHelp.TRACKS.SOCAN');
const everything = () => true;
const ids = (user, present) => plain(call('tourSteps', user, cfg(), present)).map((s) => s.id);

// 1. missing controls are skipped
const allIds = ids(instructor, everything);
assert.deepEqual(allIds, ['job', 'open-queue', 'queue', 'open-one', 'decide', 'messages', 'inbox', 'roster', 'detail', 'guide', 'done']);
const without = (...bad) => (sel) => !bad.some((b) => sel.includes(b));
const noPills = ids(instructor, without('data-attempt-chip'));
assert.ok(!noPills.includes('open-one') && !noPills.includes('decide'), 'no submissions: no open/decide steps');
assert.ok(noPills.includes('queue'), 'the queue step stays and explains the empty list');
assert.equal(call('stepBody', plain(call('tourSteps', instructor, cfg(), everything)).find((s) => s.id === 'queue'), without('data-attempt-chip')), 'No submissions waiting. When a student submits a Prove It, it shows up here.');
assert.equal(call('stepBody', plain(call('tourSteps', instructor, cfg(), everything)).find((s) => s.id === 'inbox'), without('data-faculty-message-thread')), 'No messages waiting. When a student writes to you, it shows up here.');
assert.match(call('stepBody', plain(call('tourSteps', instructor, cfg(), everything)).find((s) => s.id === 'roster'), without('program-roster-title')), /^No students yet/);
assert.ok(!ids(instructor, without('data-admin-progress-detail')).includes('detail'), 'empty roster: no detail step');
assert.ok(!ids(instructor, without('data-admin-tab="guide"')).includes('guide'), 'no guide tab: no guide step');
assert.ok(!ids(instructor, without('data-admin-tab="messages"')).includes('messages'), 'no messages tab: no messages step');
assert.deepEqual(ids(instructor, () => false), [], 'nothing on the page: nothing to tour');

// 2. role awareness
assert.ok(!allIds.includes('course-strip'), 'instructor tour has no course-strip (admin) step');
assert.equal(plain(call('tourSteps', instructor, cfg(), everything))[0].body, 'Your main job: review submitted Prove It labs. Approve them, or send them back with a note.');
assert.equal(plain(call('tourSteps', instructor, cfg(), everything)).pop().body, "You're set. Press ? on any section for help, or Take the tour to see this again.");
const adminIds = ids(admin, everything);
assert.ok(adminIds.includes('course-strip'));
assert.deepEqual(ids({ isInstructor: false, isAdmin: false }, everything), [], 'a student gets no tour');
const stepText = (user) => JSON.stringify(plain(call('tourSteps', user, cfg(), everything)));
assert.ok(!/reset|override|create (an )?account|provision/i.test(stepText(instructor)), 'no admin-only controls in the instructor tour');
for (const s of plain(call('tourSteps', instructor, cfg(), everything))) {
  for (const text of [s.body, s.emptyBody].filter(Boolean)) assert.ok(text.split(/(?<=[.!])\s+/).length <= 2, `step ${s.id}: at most two short sentences`);
  if (s.click) assert.match(s.title, /^Try it/, `step ${s.id}: click steps say Try it`);
}
const decide = plain(call('tourSteps', instructor, cfg(), everything)).find((s) => s.id === 'decide');
assert.match(decide.body, /Approve/); assert.match(decide.body, /send it back/); assert.match(decide.body, /official grade/);
// Try-it steps only ever point at tabs, pills and View details: never at Approve, Send back or Send reply.
for (const s of plain(call('tourSteps', instructor, cfg(), everything)).filter((x) => x.click)) {
  assert.ok(!/approve|send-back|submit|reply|rotate|reset/i.test(JSON.stringify(s.target)), `try-it step ${s.id} must not point at a control that changes data`);
}

// 3. help text
const topics = plain(call('topicsFor', instructor, cfg()));
assert.deepEqual(topics.map((t) => t.id), ['summary', 'roster', 'grading', 'messages']);
const roster = topics.find((t) => t.id === 'roster');
assert.match(roster.what, /You see only students in the course you're assigned to\./);
assert.match(roster.what, /disenrolled/i, 'unenrolled students do appear in the instructor roster (faculty_course_student_progress has no enrollment filter)');
assert.match(plain(call('topicsFor', admin, cfg())).find((t) => t.id === 'roster').what, /course strip/);
const allText = JSON.stringify(topics) + stepText(instructor);
assert.ok(!/@|\bSOCAN-?\d|\bpassword\b/i.test(allText), 'no emails or student ids in help text');
assert.ok(!/reset|override|create (an )?account/i.test(JSON.stringify(topics)), 'no admin-only controls in instructor help');

// 4. popover
const fakeButton = () => ({ attrs: {}, focused: 0, setAttribute(k, v) { this.attrs[k] = v; }, focus() { this.focused += 1; } });
const mk = () => { const button = fakeButton(); const panel = { hidden: true }; return { button, panel, api: call('createPopover', button, panel) }; };
const a = mk();
a.button.attrs['aria-expanded'] = 'false';
a.api.toggle();
assert.equal(a.api.isOpen, true); assert.equal(a.panel.hidden, false); assert.equal(a.button.attrs['aria-expanded'], 'true');
assert.equal(a.api.onKeydown('Enter'), false); assert.equal(a.api.isOpen, true, 'only Escape closes it');
assert.equal(a.api.onKeydown('Escape'), true);
assert.equal(a.api.isOpen, false); assert.equal(a.panel.hidden, true); assert.equal(a.button.attrs['aria-expanded'], 'false');
assert.equal(a.button.focused, 1, 'Escape returns focus to the ? button');
assert.equal(a.api.onKeydown('Escape'), false, 'Escape with nothing open does nothing');
a.api.toggle(); a.api.toggle();
assert.equal(a.api.isOpen, false); assert.equal(a.button.focused, 1, 'clicking the button again closes without stealing focus');

// 5. wiring
const appJs = fs.readFileSync(path.join(ROOT, 'portal', 'app.js'), 'utf8');
assert.match(appJs, /InstructorHelp\.mount\(user, activeTrackCode\)/);
assert.match(appJs, /InstructorHelp\.isOpen\(\)/);
const helpJs = fs.readFileSync(path.join(ROOT, 'portal', 'instructor-help.js'), 'utf8');
assert.match(helpJs, /localStorage/, 'auto-start flag is browser-only');
assert.ok(!/mntSupabase|supabase|\.rpc\(|fetch\(|XMLHttpRequest/.test(helpJs), 'no queries from the help code');
const indexHtml = fs.readFileSync(path.join(ROOT, 'portal', 'index.html'), 'utf8');
assert.match(indexHtml, /instructor-help\.css/);
assert.ok(indexHtml.indexOf('instructor-help.js') > indexHtml.indexOf('orientation.js') && indexHtml.indexOf('instructor-help.js') < indexHtml.indexOf('src="app.js'), 'loads after orientation.js and before app.js');
assert.deepEqual(Object.keys(plain(run('InstructorHelp.TRACKS'))), ['SOCAN'], 'SOC only until Help Desk opts in');

console.log('instructor-help tests passed');
