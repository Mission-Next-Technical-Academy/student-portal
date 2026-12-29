const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const handlers = {};
const document = { addEventListener(type, handler) { handlers[type] = handler; } };
const context = { document };
vm.runInNewContext(`${fs.readFileSync('portal/soc-formative-practice.js', 'utf8')}\nglobalThis.practice = SocFormativePractice;`, context);
const banks = [{ conceptTitle: 'Evidence & <scope>', questions: [{ id: 'one', prompt: 'Question <one>?', correctId: 'yes', options: [{ id: 'yes', text: 'Correct & supported' }, { id: 'no', text: 'Unsupported' }], feedbackCorrect: 'Good <reason>.', feedbackIncorrect: 'Read again.' }] }];
const html = context.practice.render('soc-04', banks);
assert.match(html, /Practice questions · 1 ungraded questions/);
assert.match(html, /not graded, saved as an assignment, or used to unlock anything/);
assert.match(html, /Evidence &amp; &lt;scope&gt;/);
assert.match(html, /Question &lt;one&gt;\?/);
assert.match(html, /Check answer/);
assert.doesNotMatch(html, /score|graded assignment|quizPassed|submit/i);
assert.equal(context.practice.render('soc-empty', []), '');
assert.equal(typeof handlers.click, 'function');
assert.equal(typeof handlers.change, 'function');

const mountedModules = [2, 3, 4, 5, 6, 8];
for (const n of mountedModules) {
  const source = fs.readFileSync(`portal/soc-analyst-module-${String(n).padStart(2, '0')}.js`, 'utf8');
  assert.match(source, new RegExp(`SocFormativePractice\\.render\\('soc-${String(n).padStart(2, '0')}'`), `M${n} formative bank should appear inside Learn It`);
}
console.log('SOC formative Learn It practice tests passed');
