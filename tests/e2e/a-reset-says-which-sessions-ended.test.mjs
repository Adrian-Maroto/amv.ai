/* A RESET SAYS WHICH SESSIONS ENDED (Build 21 audit AMV21-14).

   The hosted reset page (the link in the email) showed "Password updated"
   and moved on to the app whatever the server said - including when it said
   the sessions already signed in could NOT be ended. Driven in a real
   browser: the page is the Worker's own HTML, and the server's answer is
   chosen by the test. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { BROWSER, LAUNCH } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'resetpage.' + process.pid + '.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { resetPage };\n');
const W = await import(harness + '?t=' + Date.now());
/* A link that is still good: an unknown token opens the expired page (Build 26 A198). */
const env = { APP_URL: 'https://app.example.test', JWT_SECRET: 'x'.repeat(40),
  AMV_KV: { get: async (k) => k === 'reset:tok123' ? JSON.stringify({ email: 'reader@x.com', at: Date.now() }) : null, put: async () => {}, delete: async () => {} } };
const html = await (await W.resetPage(new Request('https://api.example.test/reset?token=tok-123'), env)).text();

const browser = await BROWSER.launch(LAUNCH);
async function run(answer) {
  const page = await browser.newPage();
  let navigated = null;
  await page.route('https://api.example.test/reset**', r => r.fulfill({ status: 200, contentType: 'text/html', body: html }));
  await page.route('https://api.example.test/auth/reset/confirm', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(answer) }));
  await page.route('https://app.example.test/**', r => { navigated = r.request().url(); return r.fulfill({ status: 200, contentType: 'text/html', body: '<p>app</p>' }); });
  await page.goto('https://api.example.test/reset?token=tok-123');
  await page.fill('#pw', 'a-new-Long-passphrase-9');
  await page.fill('#pw2', 'a-new-Long-passphrase-9');
  await page.click('#go');
  await page.waitForTimeout(3000);
  const out = { url: page.url(), navigated,
    msg: await page.locator('#msg').textContent().catch(() => null),
    cls: await page.locator('#msg').getAttribute('class').catch(() => null),
    link: await page.locator('.foot a').getAttribute('href').catch(() => null) };
  await page.close();
  return out;
}

section('The sessions already signed in were ended');
{
  const r = await run({ ok: true, sessionsRevoked: true });
  ok(/Every device that was signed in has been signed out/.test(r.msg || '') || r.navigated, 'it says every other device was signed out', r);
  ok(!!r.navigated, 'and goes on to the app', r);
}

section('They could not be ended');
{
  const r = await run({ ok: true, sessionsRevoked: false, note: 'Your password was changed, but AMV could not sign out sessions that were already open.' });
  ok(/could not sign out sessions/.test(r.msg || '') && /Sign out everywhere/.test(r.msg || ''), 'it says so, and what to do', r.msg);
  ok(/\bwarn\b/.test(r.cls || ''), 'as a warning, not a success', r.cls);
  ok(!r.navigated && /api\.example\.test\/reset/.test(r.url), 'and stays on screen: no automatic redirect past it', r);
  ok(/#signout-pending$/.test(r.link || ''), 'the way on to AMV carries the follow-up there', r.link);
}

await browser.close();
if (report('a-reset-says-which-sessions-ended') > 0) process.exitCode = 1;
done();
