/* CLEARING A BROWSER IS NOT CALLED DELETING AN ACCOUNT (Build 24 audit A54).

   With no connection to AMV the dialog was titled "Delete your account" while
   its body said only this browser would be cleared. Offline it is titled and
   labelled for what it does, and says how to delete the account itself;
   connected, it is account deletion as before. Cancel does nothing. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Ana', email: 'ana@x.com', ini: 'A' } });
const { page, errors } = app;
const read = () => page.evaluate(async () => { _confirmDeleteAccount(); await new Promise(r => setTimeout(r, 80));
  const box = document.getElementById('del-bg'); return { h: (box.querySelector('h2') || {}).textContent, btn: (document.getElementById('del-go') || {}).textContent, body: box.innerText }; });

section('Not connected');
{
  const r = await read();
  ok(r.h === 'Clear AMV from this browser' && r.btn === 'Clear this browser', 'titled and labelled as clearing this browser', r);
  ok(/your account is not deleted/.test(r.body) && /sign in again and come back here/.test(r.body), 'and it says the account stays, and how to delete it', r.body.slice(0, 300));
  const before = await page.evaluate(() => localStorage.length);
  await page.evaluate(() => document.querySelector('#del-bg [data-dact="closeOvr"].btn').click());
  ok(await page.evaluate(() => !document.getElementById('del-bg')) && await page.evaluate(() => localStorage.length) === before, 'Cancel closes it and clears nothing');
}
section('Connected');
{
  const r = await page.evaluate(async () => {
    Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => true });
    _confirmDeleteAccount(); await new Promise(x => setTimeout(x, 80));
    const box = document.getElementById('del-bg'); const out = { h: box.querySelector('h2').textContent, btn: document.getElementById('del-go').textContent }; closeOvr(); return out;
  });
  ok(r.h === 'Delete your account' && r.btn === 'Delete account', 'account deletion is called that', r);
}
ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
report();
await app.close();
done();
