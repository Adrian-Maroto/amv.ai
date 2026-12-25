/* BILLING STATES THE PRICE YOU PAY (owner, Dec 15: Pro $20, Elite $100, and
   "people already paying keep their current price").

   Billing's summary used to print the plan's list price. Somebody who
   subscribed to Pro at $15 keeps paying $15, and being shown $20 on the page
   about their money is the kind of mistake that starts a dispute. The price
   on the summary is now the newest full monthly charge from Stripe's own
   invoices; a prorated change, a yearly charge or a refund-shaped zero is
   never read as "the month". With no such invoice, the list price stands.
   Phone and computer, light and dark. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const inv = (amount, reason, interval, status) => ({ id: 'in_' + amount + reason, number: 'A-' + amount, date: Date.now() - 86400000, amount, currency: 'USD', status: status || 'paid', pdf: null, reason, interval });
const CASES = [
  ['kept $15 from before the change', [inv(15, 'subscription_cycle', 'month'), inv(15, 'subscription_create', 'month')], '$15'],
  ['today’s price, the list price', [inv(20, 'subscription_cycle', 'month')], '$20'],
  ['a prorated upgrade is not the month', [inv(3.4, 'subscription_update', 'month')], '$20'],
  ['a yearly charge is not the month', [inv(150, 'subscription_cycle', 'year')], '$20'],
  ['an unpaid invoice is not what you pay', [inv(15, 'subscription_cycle', 'month', 'open')], '$20'],
];
for (const [vp, theme] of [[{ width: 1280, height: 860 }, 'dark'], [{ width: 390, height: 844 }, 'light']]) {
  section('Billing on a ' + (vp.width === 390 ? 'phone' : 'computer') + ', ' + theme);
  for (const [what, invoices, want] of CASES) {
    const app = await bootApp({ tab: 'chat', viewport: vp, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
    const { page, errors } = app;
    await page.evaluate(({ t, invoices }) => {
      localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove();
      _themeApply(t); saveStr('amv_plan', 'pro');
      apiBase = () => 'https://api.example'; AMV_API.token = 't';
      const real = fetchDeadline;
      fetchDeadline = (u, o, ms) => /\/v1\/stripe\/invoices$/.test(String(u))
        ? Promise.resolve(new Response(JSON.stringify({ ok: true, invoices }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
        : real(u, o, ms);
      setTab('billing');
    }, { t: theme, invoices });
    /* With no backend in this harness the screen draws without asking for
       invoices; the same loader the live screen calls is called here. */
    await page.waitForFunction(() => document.querySelector('.bill-sum-p') && typeof _loadInvoices === 'function', null, { timeout: 8000 });
    await page.evaluate(() => _loadInvoices());
    await page.waitForFunction(() => document.querySelector('.bill-inv-list, .bill-inv-empty'), null, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(300);
    const shown = await page.evaluate(() => (document.querySelector('.bill-sum-p') || {}).textContent || '');
    ok(shown.trim().startsWith(want + ' '), what + ': the summary says ' + want, shown);
    if (what.startsWith('kept')) if (process.env.AMV_SHOTS) await page.screenshot({ path: process.env.AMV_SHOTS + '/bill-kept-' + vp.width + '.png' });
    ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
    await app.close();
  }
}
if (report('billing-states-the-price-you-pay') > 0) process.exitCode = 1;
done();
