// Every Help Desk reading names the ServiceNow field the first time it says
// "customer note": "Customer notes (Additional comments in ServiceNow)".
// The portal runs in tests/portal-vm.js. Synthetic data only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPortal } = require('./portal-vm');

const ROOT = path.join(__dirname, '..');
const ctx = loadPortal();

const readings = new Map(); // 'file Reading N' -> its strings, in page order
const seen = new Set();
function strings(value, out = []) {
  if (typeof value === 'string') out.push(value);
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => strings(v, out));
  return out;
}
function walk(value, file) {
  if (!value || typeof value !== 'object' || seen.has(value)) return;
  seen.add(value);
  if (Array.isArray(value)) {
    let current = null;
    value.forEach((block) => {
      const match = block && typeof block.h === 'string' && /^Reading \w+/.exec(block.h);
      if (match) { current = []; readings.set(`${file} ${match[0]}`, current); }
      if (current) strings(block, current);
    });
  }
  Object.values(value).forEach((v) => walk(v, file));
}

for (let n = 1; n <= 12; n += 1) {
  const file = `it-support-module-${String(n).padStart(2, '0')}.js`;
  const source = fs.readFileSync(path.join(ROOT, 'portal', file), 'utf8');
  for (const [, name] of source.matchAll(/^(?:const|let|var) (\w+)/gm)) walk(vm.runInContext(name, ctx), file);
}
assert.ok(readings.size >= 40, `found only ${readings.size} readings`);

const missing = [];
for (const [reading, texts] of readings) {
  const first = /customer[ -]notes?( \(Additional comments in ServiceNow\))?/i.exec(texts.join('\n').replace(/\*\*|<[^>]+>/g, ''));
  if (first && !first[1]) missing.push(reading);
}
assert.deepEqual(missing, []);
console.log(`hdesk customer notes first mention: ${readings.size} readings passed`);
