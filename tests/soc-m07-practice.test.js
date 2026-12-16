const assert = require('assert');
const fs = require('fs');

const source = fs.readFileSync('portal/soc-analyst-module-07.js', 'utf8');

assert.match(source, /const MODULE_SEVEN_PRACTICE_ID = 'm07-learn-practice-v1'/);
const bank = source.match(/const MODULE_SEVEN_PRACTICE = \[([\s\S]*?)\n\];/);
assert(bank, 'M07 practice bank is present');
assert.strictEqual((bank[1].match(/\{ id: '/g) || []).length, 7, 'M07 has seven practice questions');
assert.strictEqual((bank[1].match(/options: \[/g) || []).length, 7, 'each practice question has options');
assert.strictEqual((bank[1].match(/options: \[[^\]]*\]/g) || []).every((options) => (options.match(/'/g) || []).length >= 8), true, 'each question has four text options');
assert.match(source, /data-m07-practice-check/);
assert.match(source, /data-m07-practice-reset/);
assert.match(source, /LabRuntime\.saveCaseState\(MODULE_SEVEN_PRACTICE_ID/);
assert.match(source, /async function moduleSevenPracticeReset/);
assert.match(source, /await LabRuntime\.flushAllCaseStateWrites\(\)/);
assert.match(source, /try \{ await LabRuntime\.flushAllCaseStateWrites\(\); \} catch \(_\) \{ return false; \}/);
assert.match(source, /if \(result !== true\)/);
assert.match(source, /moduleSevenPracticeState\.checks\[input\.dataset\.m07PracticeAnswer\]/);
assert.match(source, /MntModal\.open/);
assert.match(source, /aria-labelledby="m07-reset-title"/);
assert.match(source, /your earlier work was restored/);
assert.match(source, /moduleSevenPracticeState\.checks = Object\.fromEntries/);
console.log('SOC M07 Learn It practice: passed');

