/* RECONNECT BRINGS BACK WHAT THE ACCOUNT COULD DO (Dec 22).

   "This stopped working. Reconnect it, or the jobs using it will keep doing
   nothing" - and pressing it opened the panel as if nothing had been connected:
   one permission ticked, the first. Somebody who pressed Connect there got a
   sign-in that could read mail and no longer the calendar, behind the dead one,
   which stayed in the list and went on being the one the jobs were given.

   It goes straight to the provider now, as Connect does; changing what a working one may do
   is the panel. Pressed here on the real screen: what is asked of the server is exactly what
   the old one could do, naming the one it takes the place of. The server's half
   is in the Worker suite a-job-reads-the-account-it-was-given. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const { page, errors, close } = await bootApp({ tab: 'integrations', user: { name: 'Sam', email: 'sam@example.com', ini: 'S' }, hasTouch: true, viewport: { width: 390, height: 844 } });
await page.evaluate(() => {
  localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove();
  window.__started = [];
  AMV_API.base = 'https://api.amv.test'; AMV_API.token = 't';
  AMV_API.connectStart = async (provider, scopes, redirect, replaces) => { window.__started.push({ provider, scopes, replaces: replaces || '' }); return {}; };   // no address: the page stays
});
const seed = (items) => page.evaluate((items) => {
  _connState = { state: 'ready', err: '', data: { configured: true, items,
    providers: [{ id: 'google', name: 'Google', ready: true, scopes: ['mail.read', 'mail.send', 'calendar.read', 'calendar.write', 'drive.read'] },
                { id: 'microsoft', name: 'Microsoft', ready: true, scopes: ['mail.read', 'mail.send', 'calendar.read', 'calendar.write', 'files.read'] }] } };
  _connPaint(); const s = document.getElementById('conn-sec'); s.hidden = false; s.scrollIntoView();
}, items);
const now = Date.now();
const dead = { id: 'google:dead', provider: 'google', name: 'Google', account: 'sam@gmail.example', scopes: ['mail.read', 'calendar.read'], at: now - 9e8, unattended: true, broken: 'invalid_grant' };

section('Pressing Reconnect');
{
  await seed([dead, { id: 'microsoft:ok', provider: 'microsoft', name: 'Microsoft', scopes: ['mail.read'], at: now - 3e8, unattended: true }]);
  await page.locator('#conn-sec .conn-re').click();
  await page.waitForFunction(() => window.__started.length === 1);
  const s = (await page.evaluate(() => window.__started))[0];
  ok(s.provider === 'google' && s.scopes.join() === 'mail.read,calendar.read' && s.replaces === 'google:dead', 'the sign-in asked for is that one again, with everything it could do, in its place', s);
  ok(await page.evaluate(() => !document.getElementById('conn-go')), 'with nothing of AMV’s in between');
}

section('Allowing less is the person’s choice, under Change');
{
  await page.evaluate(() => { window.__started = []; });
  await seed([{ ...dead, id: 'google:ok', broken: null }]);
  await page.locator('#conn-sec [data-dact="connChange"]').click();
  await page.waitForSelector('#conn-go');
  const panel = await page.evaluate(() => ({ title: document.getElementById('conn-t').textContent, ticked: [...document.querySelectorAll('[data-scope]')].filter(b => b.checked).map(b => b.dataset.scope) }));
  ok(panel.ticked.join() === 'mail.read,calendar.read' && /Google/.test(panel.title), 'the panel says whose it is, and has what it can do today ticked and nothing else', panel);
  await page.locator('[data-scope="calendar.read"]').uncheck();
  await page.locator('#conn-go').click();
  await page.waitForFunction(() => window.__started.length === 1);
  const s = (await page.evaluate(() => window.__started))[0];
  ok(s.scopes.join() === 'mail.read' && s.replaces === 'google:ok', 'only what is ticked is asked for, in place of that one', s);
  await page.locator('#conn-cancel').click();
}

section('Connecting again from a job takes the dead one’s place too');
{
  const run = (items, provider, pick) => page.evaluate(async ([items, provider, pick]) => { window.__started = []; _connState.data.items = items; await _connStartWith(provider, pick); return window.__started[0]; }, [items, provider, pick]);
  ok((await run([{ ...dead, scopes: ['mail.read'] }], 'google', ['mail.read'])).replaces === 'google:dead', 'the one connection that stopped working, for the same permission');
  ok((await run([dead], 'google', ['mail.read'])).replaces === '', 'not one that could also do more: that stays listed until it is reconnected itself');
  ok((await run([{ ...dead, scopes: ['mail.read'] }], 'microsoft', ['mail.read'])).replaces === '', 'nor another company’s');
  ok((await run([{ ...dead, scopes: ['mail.read'], broken: null }], 'google', ['mail.read'])).replaces === '', 'nor one that works');
  ok((await run([{ ...dead, scopes: ['mail.read'] }, { ...dead, id: 'google:dead2', scopes: ['mail.read'] }], 'google', ['mail.read'])).replaces === '', 'nor either of two: which of them it is cannot be told');
}
ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await close();
if (report('reconnecting-brings-back-what-it-had') > 0) process.exitCode = 1;
done();
