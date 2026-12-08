/* A PLAN PAGE QUOTES WHAT WILL BE CHARGED (Build 23 audit B23-31).

   The yearly Pro page showed "$15/month" from the page's own table beside a
   yearly choice it could only call "shown at checkout", and the plan somebody
   already had still said Proceed to checkout. Now the server reads each
   plan's price from Stripe (public config, planPrices) and the page quotes
   that amount and currency for the cadence chosen - in the summary, the
   renewal sentence and the agreement - and the plan somebody is already on
   offers Manage billing, never a second checkout. Where no price could be
   read, the yearly figure says it is shown at checkout: nothing invented. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;

const open = (plan, cycle, prices, now) => page.evaluate(async ([plan, cycle, prices, now]) => {
  _PLAN_PRICES = prices; _YEARLY_PLANS = ['pro', 'elite']; S.plan = now; saveStr('amv_plan', now);
  await _lazyLoad('settings-panes.js', () => typeof window._renderSetPaneInner === 'function');
  openUpgrade(plan, undefined, cycle); await new Promise(r => setTimeout(r, 300));
  const t = (s) => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; };
  return { year: t('.upg2-cyc[data-cyc="year"]'), month: t('.upg2-cyc[data-cyc="month"]'), rows: [...document.querySelectorAll('.upg2-row dd')].map(d => d.textContent),
    renew: t('.upg2-renew'), agree: t('.upg2-agree'), pay: !!document.getElementById('upg-pay'), manage: t('#upg-manage'), current: t('#upg-current'), other: !!document.getElementById('upg-other') };
}, [plan, cycle, prices, now]);

const PRICES = { pro: { month: { amount: 1500, currency: 'usd' }, year: { amount: 15000, currency: 'usd' } }, elite: { month: { amount: 7500, currency: 'eur' } } };

section('Yearly, with Stripe’s price: the amount for a year, everywhere it is said');
{
  const r = await open('pro', 'year', PRICES, 'free');
  ok(/\$150\.00 \/ year/.test(r.year) && /about \$12\.50 a month/.test(r.year), 'the yearly choice shows the year’s price and what it comes to a month', r.year);
  ok(r.rows[0] === '$150.00' && r.rows[1] === '$150.00' && r.rows[3] === '$150.00', 'the line, the subtotal and the total due today are the yearly amount, not $15', r.rows);
  ok(/You will be charged \$150\.00 each year/.test(r.renew) && /the amount above now and again every year/.test(r.agree), 'the renewal and what is agreed to name it', { renew: r.renew, agree: r.agree });
}

section('In the processor’s currency');
{
  const r = await open('elite', 'month', PRICES, 'free');
  ok(/€75\.00/.test(r.month) && r.rows[0] === '€75.00', 'Elite quoted in euros, as Stripe holds it', { month: r.month, rows: r.rows });
}

section('No price read: nothing invented');
{
  const r = await open('pro', 'year', {}, 'free');
  ok(/Price shown at checkout/.test(r.year) && r.rows[0] === 'Shown at checkout' && /the yearly price each year/.test(r.renew), 'the yearly figure says it is shown at checkout', r);
}

section('The plan somebody already has: Manage billing, never a second checkout');
{
  const r = await open('pro', 'month', PRICES, 'pro');
  ok(!r.pay && !r.other && r.manage === 'Manage billing' && /already on this plan/.test(r.current || ''), 'no Continue to payment, no other ways to pay - Manage billing, and why', r);
  const y = await open('pro', 'year', PRICES, 'pro');
  ok(!y.pay && y.manage === 'Manage billing', 'switching it to yearly is done in Manage billing too, which shows the price first', y);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-plan-page-quotes-what-will-be-charged') > 0) process.exitCode = 1;
done();
