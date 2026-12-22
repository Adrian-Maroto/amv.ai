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
  ok(tabs.some(t => /^Pro\s?¥2,000 \/ month/.test(t)) && tabs.some(t => /^Elite\s?€75\.00 \/ month/.test(t)), 'the plan tabs show the same quotes as the summary - not $20 beside ¥2,000 (A27)', tabs);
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

section('Build 24 audit A31: the renewal date is the processor’s for a subscriber, and an estimate for a purchase');
{
  const renewFor = (plan, cycle, now, renewal) => page.evaluate(async ([plan, cycle, now, renewal]) => {
    _PLAN_PRICES = {}; _YEARLY_PLANS = ['pro', 'elite']; S.plan = now; saveStr('amv_plan', now); S.renewal = renewal;
    await _lazyLoad('settings-panes.js', () => typeof window._renderSetPaneInner === 'function');
    openUpgrade(plan, undefined, cycle); await new Promise(r => setTimeout(r, 200));
    const e = document.querySelector('.upg2-renew'); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null;
  }, [plan, cycle, now, renewal]);
  const at = Date.UTC(2031, 6, 9, 12);   /* 9 July 2031, midway through somebody's cycle */
  let r = await renewFor('pro', 'month', 'pro', { autoRenew: true, renewsAt: at, cycle: 'month', manageable: true });
  ok(/^Your plan renews automatically on Jul 9, 2031\.$/.test(r || ''), 'a subscriber reads the processor’s date, not one counted from today', r);
  r = await renewFor('pro', 'month', 'pro', { autoRenew: false, renewsAt: at, cycle: 'month', manageable: true });
  ok(/^Your plan ends on Jul 9, 2031 and will not renew\.$/.test(r || ''), 'with auto-renew off it says the plan ends then', r);
  r = await renewFor('pro', 'month', 'pro', null);
  ok(r === 'Manage billing shows the date your plan renews.', 'with no billing period on record no date is made up', r);
  await page.clock.setFixedTime(new Date(2031, 0, 31, 10));
  r = await renewFor('pro', 'month', 'free', null);
  ok(/on Feb 28, 2031\./.test(r || '') && /counted from today; checkout confirms it/.test(r || ''), 'bought on 31 January: 28 February, called an estimate', r);
  await page.clock.setFixedTime(new Date(2032, 1, 29, 10));
  r = await renewFor('pro', 'year', 'free', null);
  ok(/on Feb 28, 2033\./.test(r || ''), 'bought on 29 February: a year on is 28 February, not 1 March', r);
}

section('Build 24 audit A33: Custom’s figures and seat totals are grouped in the reader’s language');
{
  const r = await page.evaluate(async () => {
    await _lazyLoad('settings-panes.js', () => typeof window.openCustomPlan === 'function');
    const read = () => [...document.querySelectorAll('.cp-stat-n')].map(e => e.textContent);
    const out = {};
    _CUSTOM_SOLD = true; /* as the server says once Custom can be sold */
    saveStr('amv_custom_cfg', ''); store('amv_custom_cfg', { price: 40 }); openCustomPlan(); await new Promise(x => setTimeout(x, 80));
    out.at40 = read(); const sl = document.getElementById('cp-slider'); out.vt40 = sl && sl.getAttribute('aria-valuetext');
    sl.value = '500'; sl.dispatchEvent(new Event('input')); out.at500 = read(); out.vt500 = sl.getAttribute('aria-valuetext');
    out.tab = getComputedStyle(document.querySelector('.cp-stat-n')).fontVariantNumeric;
    closeOvr();
    _PLAN_PRICES = {}; out.seats500 = _seatCost(500);
    const was = loadStr('amv_lang'); saveStr('amv_lang', 'de'); out.de = _num(1333000); saveStr('amv_lang', was || 'auto');
    return out;
  });
  const grouped = (v) => !/\d{4}/.test(v.replace(/^~/, ''));
  ok(r.at40.length === 4 && r.at40.every(grouped) && r.at500.every(grouped), 'no figure shows four digits in a row, at $40 or $500', r);
  ok(r.vt40 === '$40 a month' && r.vt500 === '$500 a month', 'the slider says its value as money, and follows it', [r.vt40, r.vt500]);
  ok(r.seats500 === '$10,000', '500 seats at the table price read $10,000, not $10000', r.seats500);
  ok(r.de === '1.333.000', 'and German groups the German way', r.de);
  ok(/tabular-nums/.test(r.tab || ''), 'with digits of one width, so the line does not shift while dragging', r.tab);
}

section('Build 24 audit A34: no plan claims a price comparison nobody here measures');
{
  const r = await page.evaluate(() => ['free', 'pro', 'elite', 'ultra'].map(k => { const p = _planPitch(k) || {}; return k + ': ' + [p.anchor, ...(p.feats || []), p.reassure].join(' | '); }));
  const claim = /lowest price|cheapest|nobody charges|anyone charges|less than (anyone|any other)|best price|unbeatable/i;
  ok(r.every(x => !claim.test(x)), 'no pitch says it is the cheapest anywhere', r.filter(x => claim.test(x)));
  ok(/Apex/.test(r[1]), 'Pro leads with what it gives: Apex', r[1].slice(0, 120));
}

section('The plan somebody already has: Manage billing, never a second checkout');
{
  const r = await open('pro', 'month', PRICES, 'pro');
  ok(!r.pay && !r.other && r.manage === 'Manage billing' && /already on this plan/.test(r.current || ''), 'no Continue to payment, no other ways to pay - Manage billing, and why', r);
  const y = await open('pro', 'year', PRICES, 'pro');
  ok(!y.pay && y.manage === 'Manage billing', 'switching it to yearly is done in Manage billing too, which shows the price first', y);
}

section('Build 26 audit A114/A115: Custom is not offered while it cannot be bought');
{
  const r = await page.evaluate(async () => {
    _CUSTOM_SOLD = false; const said = []; const t = window.toast; window.toast = (m) => said.push(String(m));
    setTab('plans'); await new Promise(x => setTimeout(x, 400));
    const row = !!document.querySelector('.pl2-row[data-dact="openCustomPlan"]');
    openPlanCompare('pro'); await new Promise(x => setTimeout(x, 100));
    const col = !!document.querySelector('[data-pcgo="custom"]'); closeOvr();
    openCustomPlan(); await new Promise(x => setTimeout(x, 300));
    const builder = !!document.querySelector('.cp-modal');
    window.toast = t;
    return { row, col, builder, said, tab: S.tab };
  });
  ok(!r.row && !r.col, 'no Custom row on Plans and no Custom column in the comparison', r);
  ok(!r.builder && r.tab === 'plans' && r.said.some(m => /not on sale yet/.test(m)), 'an old link to it says so and shows the plans that can be bought', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-plan-page-quotes-what-will-be-charged') > 0) process.exitCode = 1;
done();
