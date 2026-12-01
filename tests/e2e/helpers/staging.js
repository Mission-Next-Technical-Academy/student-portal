// Shared staging constants and the logins-file reader. Values are never logged.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..', '..');
// Trailing slash matters: Playwright resolves relative URLs against baseURL.
const STAGING_URL = withSlash(process.env.E2E_BASE_URL || 'https://mission-next-technical-academy.github.io/student-portal-staging/');
const WORK_DIR = path.join(ROOT, '.claude', 'work');
const LOGINS_FILE = path.join(WORK_DIR, 'staging-test-logins.env');

function withSlash(url) {
  return url.endsWith('/') ? url : `${url}/`;
}

// Production must never be reachable from these tests, and the sign-in helper types the
// synthetic staging logins into whatever page loads, so the host must match exactly.
const STAGING_ORIGIN = 'https://mission-next-technical-academy.github.io';
const STAGING_PATH = '/student-portal-staging/';

function assertStaging(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch (_) {
    throw new Error(`Refusing to run: "${url}" is not a valid URL.`);
  }
  const isStaging = parsed.origin === STAGING_ORIGIN && parsed.pathname.startsWith(STAGING_PATH);
  const isLoopback = ['http:', 'https:'].includes(parsed.protocol)
    && ['localhost', '127.0.0.1'].includes(parsed.hostname);
  if (!isStaging && !isLoopback) {
    throw new Error(`Refusing to run: ${parsed.origin}${parsed.pathname} is not the hosted staging site.`);
  }
  if (/eokvngifirjgfozzbieu/.test(url)) {
    throw new Error('Refusing to run: URL names the production project.');
  }
}
assertStaging(STAGING_URL);

// Lines may be indented and may carry quotes; blank lines and # comments are skipped.
function loadLogins() {
  if (!fs.existsSync(LOGINS_FILE)) {
    throw new Error(`Missing ${path.relative(ROOT, LOGINS_FILE)}. Ask Megan for the synthetic staging logins.`);
  }
  const out = {};
  for (const raw of fs.readFileSync(LOGINS_FILE, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (!m) continue;
    out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return out;
}

module.exports = { ROOT, STAGING_URL, WORK_DIR, LOGINS_FILE, loadLogins, assertStaging };
