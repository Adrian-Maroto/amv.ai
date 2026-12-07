/* A SECURITY PANEL NEVER GIVES AN ALL-CLEAR IT DID NOT CHECK (Build 21 audit
   AMV21-94).

   With the backend unavailable and an empty local log, the Security tab
   showed its "live" label and "No active security alerts". The real owner
   console. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'settings' });
const { page, errors } = app;
await page.evaluate(() => {
  S.user = { name: 'Owner', email: OWNER_EMAIL, ini: 'O', provider: 'email' };
  store('amv_user', S.user);
});
const show = () => page.evaluate(async () => {
  await _loadAdmin(); S.tab = 'admin'; S._adminTab = 'security'; renderAdminView();
  const cards = [...document.querySelectorAll('#adm-body .ss2')];
  const c = cards.find(x => /Security alerts/.test(x.textContent));
  return { text: c ? c.textContent : '', live: !!(c && c.querySelector('.adm-live')) };
});

section('Backend not connected, nothing in this browser\'s log');
{
  await page.evaluate(() => { try { localStorage.removeItem(_scopeKey('amv_aegis_log')); } catch (e) {} S._admStats = null; });
  const r = await show();
  ok(!/No active security alerts/.test(r.text), 'no all-clear', r.text);
  ok(!r.live, 'and no "live" label', r);
  ok(/this browser/i.test(r.text) && /not a check of the service/.test(r.text) && /not connected/.test(r.text), 'it says whose events these are and that the service was not checked', r.text);
}
ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
