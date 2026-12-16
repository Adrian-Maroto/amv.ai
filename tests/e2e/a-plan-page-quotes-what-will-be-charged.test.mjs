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

const PRICES = { pro: { month: { amount: 1500, currency: 'usd', exp: 2 }, year: { amount: 15000, currency: 'usd', exp: 2 } }, elite: { month: { amount: 7500, currency: 'eur', exp: 2 } } };

section('Yearly, with Stripe’s price: the amount for a year, everywhere it is said');
{
  const r = await open('pro', 'year', PRICES, 'free');
  ok(/\$150\.00 \/ year/.test(r.year) && /about \$12\.50 a month/.test(r.year), 'the yearly choice shows the year’s price and what it comes to a month', r.year);
  ok(r.rows[0] === '$150.00' && r.rows[1] === '$150.00' && r.rows[3] === '$150.00', 'the line, the subtotal and the estimate today are the yearly amount, not $15', r.rows);
  const lbl = await page.evaluate(() => (document.querySelector('.upg2-total dt') || {}).textContent);
  ok(lbl === 'Estimated today, before tax', 'and the last line is called an estimate before tax, not the total (Build 24 audit A30)', lbl);
  ok(/You will be charged \$150\.00 each year/.test(r.renew) && /the amount above now and again every year/.test(r.agree), 'the renewal and what is agreed to name it', { renew: r.renew, agree: r.agree });
}

section('In the processor’s currency');
{
  const r = await open('elite', 'month', PRICES, 'free');
  ok(/€75\.00/.test(r.month) && r.rows[0] === '€75.00', 'Elite quoted in euros, as Stripe holds it', { month: r.month, rows: r.rows });
}

section('Build 24 audit A25 and A27: yen in whole yen, and one quote on every part of the page');
{
  const r = await open('pro', 'month', { pro: { month: { amount: 2000, currency: 'jpy', exp: 0 } }, elite: { month: { amount: 7500, currency: 'eur', exp: 2 } } }, 'free');
  ok(/¥2,000/.test(r.month) && r.rows[0] === '¥2,000' && !/¥20(?!,)/.test(r.month), '2000 JPY reads ¥2,000 (A25)', { month: r.month, rows: r.rows });
  const tabs = await page.evaluate(() => [...document.querySelectorAll('.upg-pick')].map(b => b.textContent.replace(/\s+/g, ' ').trim()));
  ok(tabs.some(t => /^Pro\s?¥2,000\/mo/.test(t)) && tabs.some(t => /^Elite\s?€75\.00\/mo/.test(t)), 'the plan tabs show the same quotes as the summary - not $20 beside ¥2,000 (A27)', tabs);
}
{
  const r = await open('pro', 'month', { pro: { month: { amount: 2000, currency: 'jpy' } } }, 'free');
  ok(/\$20\.00/.test(r.month), 'a quote that does not say how many decimals it carries is not used', r.month);
}

section('No price read: nothing invented');
{
  const r = await open('pro', 'year', {}, 'free');
  ok(/Price shown at checkout/.test(r.year) && r.rows[0] === 'Shown at checkout' && /the yearly price each year/.test(r.renew), 'the yearly figure says it is shown at checkout', r);
}

section('Build 24 audit A28: a Team seat costs what the processor says, times the people chosen');
{
  const r = await page.evaluate(async () => {
    _PLAN_PRICES = { team: { month: { amount: 1800, currency: 'usd', exp: 2 } } }; saveStr('amv_team_cycle', 'month'); saveStr('amv_seat_pick', '3');
    try{ sessionStorage.removeItem('amv_team_setup'); }catch(e){}
    const vc = document.getElementById('vc'); renderTeamView(); await new Promise(r => setTimeout(r, 200));
    const t = (s) => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; };
    const out = { each: t('.team-plan-price'), three: t('#seat-total') };
    const el = document.getElementById('seat-n'); if (el) { el.value = '8'; el.dispatchEvent(new Event('input')); }
    out.eight = t('#seat-total');
    await _lazyLoad('settings-panes.js', () => typeof window._teamSetupPage === 'function');
    saveStr('amv_seat_pick', '3'); window._teamSetupPage(vc); await new Promise(r => setTimeout(r, 100));
    out.setupEach = t('#tsu-line-r'); out.setupThree = t('#tsu-total');
    const n = document.getElementById('tsu-n'); if (n) { n.value = '8'; n.dispatchEvent(new Event('input')); n.dispatchEvent(new Event('change')); }
    out.setupEight = t('#tsu-total');
    _PLAN_PRICES = {}; renderTeamView(); await new Promise(r => setTimeout(r, 100));
    saveStr('amv_seat_pick', '3'); renderTeamView(); await new Promise(r => setTimeout(r, 100));
    out.none = t('#seat-total');
    return out;
  });
  ok(/\$18\.00/.test(r.each || '') && !/\$20/.test(r.each || ''), 'the Team card says $18.00 a person, as the processor quoted - not the table’s $20', r.each);
  ok(/^\$54\.00 a month for 3 people, before tax$/.test(r.three || ''), 'three people: $54.00 a month, before tax', r.three);
  ok(/^\$144\.00 a month for 8 people, before tax$/.test(r.eight || ''), 'eight people: $144.00, recalculated on the change', r.eight);
  ok(/\$18\.00 each a month/.test(r.setupEach || '') && /^\$54\.00 a month, before tax$/.test(r.setupThree || ''), 'the setup step says the same', { each: r.setupEach, three: r.setupThree });
  ok(/^\$144\.00 a month, before tax$/.test(r.setupEight || ''), 'and recalculates there too', r.setupEight);
  ok(/^\$60 a month for 3 people, before tax$/.test(r.none || ''), 'with no quote it falls back to the plan table, still marked before tax', r.none);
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
