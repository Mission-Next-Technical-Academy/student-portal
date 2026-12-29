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
assert.deepEqual(allIds, ['welcome', 'job', 'open-queue', 'queue', 'open-one', 'decide', 'stuck', 'capabilities', 'messages', 'inbox', 'roster', 'cohort-filter', 'detail', 'help', 'guide', 'done']);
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
assert.equal(plain(call('tourSteps', instructor, cfg(), everything))[1].body, 'Your main job: review submitted Prove It labs. Approve them, or send them back with a note.');
assert.equal(plain(call('tourSteps', instructor, cfg(), everything)).pop().body, "You're set. Press ? on any section for help, or Take the tour to see this again.");
const adminIds = ids(admin, everything);
assert.ok(adminIds.includes('course-strip'));
assert.ok(!adminIds.includes('cohort-filter'), 'cohort filter tour step is only for SOC Analyst instructors');
assert.deepEqual(ids({ isInstructor: false, isAdmin: false }, everything), [], 'a student gets no tour');
const stepText = (user) => JSON.stringify(plain(call('tourSteps', user, cfg(), everything)).filter((s) => s.id !== 'stuck'));
assert.ok(!/reset|override|create (an )?account|provision/i.test(stepText(instructor)), 'no admin-only controls in the instructor tour');
for (const s of plain(call('tourSteps', instructor, cfg(), everything))) {
  for (const text of [s.body, s.emptyBody].filter(Boolean)) assert.ok(text.split(/(?<=[.!])\s+/).length <= 2, `step ${s.id}: at most two short sentences`);
  if (s.click) assert.doesNotMatch(s.title, /^Try it/, `step ${s.id}: titles are plain, like the student tour (the card adds the click hint)`);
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
assert.match(roster.what, /This roster includes current and past students from that course/);
assert.match(roster.what, /past students who were disenrolled/);
assert.match(roster.what, /academy admin selects your SOC Analyst course/);
assert.match(roster.what, /Use the Cohort menu to focus on one group/);
assert.match(plain(call('topicsFor', admin, cfg())).find((t) => t.id === 'roster').what, /switch course rosters/);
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

// B3: tour mirrors the student tour. Opening, order, wording, finish.
{
  const steps = plain(call('tourSteps', instructor, cfg(), everything));
  assert.equal(steps[0].id, 'welcome'); assert.equal(steps[0].cta, 'Begin Tour'); assert.match(steps[0].body, /about 2 minutes/);
  assert.equal(call('stepBody', steps[0], everything), steps[0].body);
  assert.equal(steps[steps.length - 1].id, 'done'); assert.ok(steps[steps.length - 1].final);
  const order = steps.map((s) => s.id);
  assert.ok(order.indexOf('job') < order.indexOf('queue') && order.indexOf('queue') < order.indexOf('open-one') && order.indexOf('open-one') < order.indexOf('decide') && order.indexOf('decide') < order.indexOf('stuck') && order.indexOf('stuck') < order.indexOf('capabilities') && order.indexOf('capabilities') < order.indexOf('messages') && order.indexOf('messages') < order.indexOf('roster') && order.indexOf('roster') < order.indexOf('cohort-filter') && order.indexOf('cohort-filter') < order.indexOf('detail') && order.indexOf('detail') < order.indexOf('help') && order.indexOf('help') < order.indexOf('guide'), 'instructor job order');
  const capabilities = steps.find((s) => s.id === 'capabilities').body;
  assert.match(capabilities, /view your course roster and each learner's progress/); assert.match(capabilities, /review and approve Prove It labs/); assert.match(capabilities, /message students/); assert.match(capabilities, /enrollment, and account changes are admin tasks/);
  const roster = steps.find((s) => s.id === 'roster').body;
  assert.match(roster, /current and past students from one course/); assert.match(roster, /disenrolled are dimmed/); assert.match(roster, /instructors can filter their assigned SOC Analyst roster by cohort/);
  const cohort = steps.find((s) => s.id === 'cohort-filter');
  assert.match(cohort.body, /focus the roster on that SOC Analyst group/); assert.match(cohort.body, /All cohorts/);
  const stuck = steps.find((s) => s.id === 'stuck').body;
  assert.match(stuck, /moves to the next module after meeting the requirements and receiving your Prove It approval/); assert.match(stuck, /send it back with a clear note/i); assert.match(stuck, /message them/i);
  assert.ok(!/admin|unlock|override|skip|re-enrol|reset/i.test(stuck), 'the tour offers no unlock or admin-override path');
assert.ok(!/unlock|override|skip a module/i.test(JSON.stringify(topics) + stepText(instructor)), 'no unlock/override wording anywhere in the help');
  // The card is the student tour's card: same classes, same positioning function.
  const helpSrc = fs.readFileSync(path.join(ROOT, 'portal', 'instructor-help.js'), 'utf8');
  const orientSrc = fs.readFileSync(path.join(ROOT, 'portal', 'orientation.js'), 'utf8');
  for (const cls of ['mnt-orient-card', 'mnt-orient-count', 'mnt-orient-eyebrow', 'mnt-orient-title', 'mnt-orient-body', 'mnt-orient-actions', 'mnt-orient-next', 'mnt-orient-back', 'mnt-orient-skip', 'mnt-orient-ring', 'mnt-orient-backdrop']) {
    assert.ok(helpSrc.includes(cls) && orientSrc.includes(cls), `card class ${cls} shared with the student tour`);
  }
  assert.match(helpSrc, /AcademyOrientation\.positionCard/);
}

// E1: an instructor's dashboard never renders the enrollment toggle or other admin tools in the course workspace.
{
  const base = (i, extra) => ({ student_id: `D-${i}-SOCAN`, user_id: `u${i}`, track_code: 'SOCAN', is_enrolled: true, technical_completed: 3, technical_required: 12, technical_percent: 25, ...extra });
  ctx.__rows = run('normalizeAdminProgramProgressRows')([base(1), base(2, { is_enrolled: false })]);
  const render = (u, track) => { ctx.__u = u; return run(`viewAdmin(__u, __rows, null, [], { activeTrackCode: ${JSON.stringify(track)}, facultyMessageTrackCodes: ['SOCAN'] })`); };
  const inst = { isInstructor: true, isAdmin: false, instructorTrackCodes: ['SOCAN'], userId: 'x' };
  const adm = { isInstructor: false, isAdmin: true, userId: 'a' };
  const adminOnly = /data-admin-enrollment|data-admin-reset-progress|data-admin-module-override|data-can-rotate|id="gen-user|id="gen-cohort|diploma-student-select|data-admin-tab="(activity|cohorts|archived)"/;
  assert.doesNotMatch(render(inst, 'SOCAN'), adminOnly, 'instructor course workspace has no admin-only controls');
  assert.doesNotMatch(render(inst, null), /data-admin-enrollment/, 'instructor never gets the enrollment toggle, even on the all-students table');
  assert.match(render(adm, null), /data-admin-enrollment/, 'admins keep the enrollment toggle');
}
