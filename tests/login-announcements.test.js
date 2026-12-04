// The login page: the error box is a live region from the start, the fields can be marked invalid,
// the help line is plain text outside any alert, and the form helper fills only the text.
const assert = require('node:assert/strict');
const { loadPortal } = require('./portal-vm');

const ctx = loadPortal();
const html = ctx.viewLogin();

// Error box: role from the start, empty, in the page (no hidden class or attribute).
const errorBox = html.match(/<p id="login-error"[^>]*>(.*?)<\/p>/s);
assert.ok(errorBox, 'login error box exists');
assert.match(errorBox[0], /role="alert"/);
assert.doesNotMatch(errorBox[0], /\bhidden\b/);
assert.match(errorBox[1], /^<span id="login-error-text"[^>]*><\/span>$/, 'the box is empty until a sign-in fails');
assert.match(html, /#login-error-text:not\(:empty\)\s*\{\s*margin-top/, 'spacing only while there is text');
assert.doesNotMatch(html, /\[&:/, 'the vendored Tailwind (3.0) has no arbitrary variants');
assert.equal((html.match(/aria-describedby="login-error"/g) || []).length, 2, 'both fields point at the error');

// Placeholder and mobile eyebrow.
assert.match(html, /placeholder="Enter your password"/);
assert.doesNotMatch(html, /placeholder="•+"/);
assert.match(html, /<p class="hidden lg:block[^"]*">Mission Next<\/p>/);

// Help line: plain text with one mailto link, outside the alert box and any status box.
const help = html.match(/Need Help Signing In\?\s*<a href="mailto:techsupport@mntacademy\.com[^"]*"[^>]*>techsupport@mntacademy\.com<\/a>/);
assert.ok(help, 'help line with mailto link');
assert.ok(html.indexOf(help[0]) > html.indexOf('</form>'), 'help line sits under the form');
assert.doesNotMatch(errorBox[0], /techsupport/);
assert.doesNotMatch(html, /role="status"/);
assert.match(html, /text-center/, 'help line is centered');
assert.match(html, /py-3 -my-3/, 'link has a 44 px tap area');

// setFormMessage fills only the text and clears it on an empty value.
const el = { textContent: 'old' };
ctx.setFormMessage(el, 'New text');
assert.equal(el.textContent, 'New text');
ctx.setFormMessage(el, '');
assert.equal(el.textContent, '');
ctx.setFormMessage(null, 'ignored');

// A later clear cancels a deferred fill, so a stale error cannot come back.
const late = { textContent: '' };
ctx.setFormMessage(late, 'Stale error', { defer: true });
ctx.setFormMessage(late, '');
setTimeout(() => assert.equal(late.textContent, '', 'deferred text was cancelled'), 250);

// aria-invalid is set on both fields and removed again.
const field = () => { const a = {}; return { setAttribute(k, v) { a[k] = v; }, removeAttribute(k) { delete a[k]; }, a }; };
const form = { email: field(), password: field() };
ctx.setLoginFieldsInvalid(form, true);
assert.equal(form.email.a['aria-invalid'], 'true');
assert.equal(form.password.a['aria-invalid'], 'true');
ctx.setLoginFieldsInvalid(form, false);
assert.deepEqual(form.email.a, {});
assert.deepEqual(form.password.a, {});

// The message forms keep an empty error box (role alert) next to an empty status box (role status).
const fs = require('node:fs');
const path = require('node:path');
const appSource = fs.readFileSync(path.join(__dirname, '..', 'portal', 'app.js'), 'utf8');
for (const name of ['student-message', 'instructor-message-pane']) {
  assert.match(appSource, new RegExp(`<p data-${name}-status[^>]*role="status"></p>`), `${name} status box`);
  assert.match(appSource, new RegExp(`<p data-${name}-error[^>]*role="alert"></p>`), `${name} error box`);
}
assert.match(appSource, /data-faculty-message-error[^>]*role="alert"/);

console.log('login announcements: ok');
