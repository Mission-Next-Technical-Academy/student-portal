// Issue #282: every browser read of lab_attempts goes to lab_attempts_readable
// (unreviewed scores removed); inserts and staff updates stay on the table.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const app = fs.readFileSync(path.join(__dirname, '../portal/app.js'), 'utf8');
const source = fs.readFileSync(path.join(__dirname, '../portal/lab-attempt-reads.js'), 'utf8');
const routeLabAttemptReads = new Function(`${source}; return routeLabAttemptReads;`)();

const calls = [];
const client = routeLabAttemptReads({
  from(relation) {
    const log = (verb) => (...args) => { calls.push([relation, verb, ...args]); return { relation }; };
    return { select: log('select'), insert: log('insert'), update: log('update') };
  },
});
client.from('lab_attempts').select('id, score', { count: 'exact' });
client.from('lab_attempts').insert({ a: 1 });
client.from('lab_attempts').update({ b: 2 });
client.from('module_progress').select('*');
assert.deepEqual(calls, [
  ['lab_attempts_readable', 'select', 'id, score', { count: 'exact' }],
  ['lab_attempts', 'insert', { a: 1 }],
  ['lab_attempts', 'update', { b: 2 }],
  ['module_progress', 'select', '*'],
]);
// The vendored library and the real config, in page order: the URLs the browser requests.
const read = (file) => fs.readFileSync(path.join(__dirname, '../portal', file), 'utf8');
const vm = require('node:vm');
const urls = [];
const fetchStub = async (url, options) => { urls.push(`${options.method} ${new URL(url).pathname}`); return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } }); };
const context = vm.createContext({ console, URL, URLSearchParams, Headers, Request, Response, fetch: fetchStub, setTimeout, clearTimeout, setInterval, clearInterval, TextEncoder, TextDecoder, AbortController, WebSocket: class {}, crypto: globalThis.crypto, navigator: {}, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
context.window = context; context.self = context; context.globalThis = context;
['vendor/supabase.js', 'lab-attempt-reads.js', 'supabase-config.js'].forEach((file) => vm.runInContext(read(file), context, { filename: file }));
const index = fs.readFileSync(path.join(__dirname, '../portal/index.html'), 'utf8');
const at = (file) => index.indexOf(`src="${file}?`);
assert.ok(at('vendor/supabase.js') > 0 && at('vendor/supabase.js') < at('lab-attempt-reads.js') && at('lab-attempt-reads.js') < at('supabase-config.js'));

// The database no longer lets the browser select artifact content.
const columns = app.match(/PORTFOLIO_ARTIFACT_COLUMNS = '([^']+)'/)[1].split(', ');
assert.ok(!columns.includes('content') && columns.includes('content_sha256'));
assert.ok(!/from\('portfolio_artifacts'\)\s*\.select\('\*'\)/.test(app));
vm.runInContext(`Promise.all([mntSupabase.from('lab_attempts').select('id').eq('lab_key', 'x'), mntSupabase.from('lab_attempts').insert({ a: 1 }), mntSupabase.from('lab_attempts').update({ a: 1 }).eq('id', 1)])`, context).then(() => {
  assert.deepEqual(urls.sort(), ['GET /rest/v1/lab_attempts_readable', 'PATCH /rest/v1/lab_attempts', 'POST /rest/v1/lab_attempts']);
  console.log('lab attempt read routing: ok');
  process.exit(0);
}).catch((error) => { console.error(error); process.exit(1); });
