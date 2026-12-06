/* A BALANCE IS SHOWN ONLY WHEN IT IS KNOWN (Build 21 audit AMV21-61).

   The Extra usage screen showed a missing, null or malformed balance as
   $0.00 - prepaid money shown as gone. Driven through the real screen with
   the server's answer chosen by the test. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;
await page.evaluate(() => {
  Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true });
  window.__credit = null;
  const real = AMV_API._fetch.bind(AMV_API);
  AMV_API._fetch = async (path, o) => /\/v1\/credit/.test(path)
    ? new Response(JSON.stringify(window.__credit), { status: 200, headers: { 'Content-Type': 'application/json' } })
    : real(path, o);
});
const show = (answer) => page.evaluate(async (answer) => {
  window.__credit = answer;
  try { closeOvr(); } catch (e) {}
  _creditOpen();
  for (let i = 0; i < 60; i++) { const b = document.querySelector('.cr-bal'); if (b) break; await new Promise(r => setTimeout(r, 100)); }
  const b = document.querySelector('.cr-bal');
  return { text: b ? b.textContent.replace(/\s+/g, ' ').trim() : null, retry: !!document.getElementById('cr-retry') };
}, answer);
const base = { ok: true, available: true, eligible: true, mode: 'ask', modeChosen: true, packs: [10, 25] };

section('Only a real number is a balance');
for (const [name, bal] of [['missing', undefined], ['null', null], ['text', 'lots'], ['negative', -5], ['not a number', 'NaN']]) {
  const a = { ...base }; if (bal !== undefined) a.balance = bal;
  const r = await show(a);
  ok(r.text && !/\$0\.00/.test(r.text) && /could not be read/.test(r.text) && r.retry, name + ': said it could not be read, with Try again - never $0.00', r);
}
{
  const r = await show({ ...base, balance: 0 });
  ok(/\$0\.00/.test(r.text) && !r.retry, 'a verified zero is shown as $0.00', r);
}
{
  const r = await show({ ...base, balance: 9 });
  ok(/\$9\.00/.test(r.text), 'a balance of 9 is $9.00', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-balance-is-shown-only-when-it-is-known') > 0) process.exitCode = 1;
done();
