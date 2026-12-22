/* A PLAN PAGE SAYS WHAT BECOMES OF THE PLAN YOU HAVE (Build 26 audit A124, Dec 21).

   It said "Prorated at checkout" to somebody already paying, and nothing was:
   the new plan was charged in full and the old one's days were gone. Now the
   amount due today is the whole price, and beside it is what they have not
   used, as the server works it out (GET /v1/billing/left) - or, where there is
   nothing, why. Whatever is not known is not given a figure.

   Billing then shows the credit for as long as it is there to be spent, and a
   month partly paid from it still says what the plan costs. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Ada', email: 'ada@amv.dev', ini: 'A' } });
const { page, errors } = app;
await page.evaluate(async () => {
  Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true });
  Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => true });
  window.__asked = []; window.__left = null; window.__hold = null;
  const real = AMV_API._fetch.bind(AMV_API);
  AMV_API._fetch = async (path, o) => {
    if (path !== '/v1/billing/left') return real(path, o);
    const left = window.__left;                    // the answer to THIS question, however late it comes
    window.__asked.push(path); if (window.__hold) await window.__hold;
    if (left === 'down') throw new Error('offline');
    return new Response(JSON.stringify(left), { status: left && left.status || 200, headers: { 'Content-Type': 'application/json' } });
  };
  _PLAN_PRICES = { pro: { month: { amount: 2000, currency: 'usd', exp: 2 } }, elite: { month: { amount: 10000, currency: 'usd', exp: 2 } }, ultra: { month: { amount: 20000, currency: 'usd', exp: 2 } } }; _YEARLY_PLANS = [];
  await _lazyLoad('settings-panes.js', () => typeof window._renderSetPaneInner === 'function');
});
const read = () => page.evaluate(() => {
  const t = (s) => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; };
  return { row: t('#upg2-left'), figure: t('#upg2-left dd'), say: t('#upg2-left-say'), today: t('.upg2-total dd'), page: (document.querySelector('.upg2') || document.getElementById('vc')).textContent, wide: document.documentElement.scrollWidth - innerWidth };
});
const open = async (plan, now, left) => {
  await page.evaluate(async ([plan, now, left]) => { window.__left = left; window.__asked = []; saveStr('amv_plan', now); S.plan = now; openUpgrade(plan, undefined, 'month'); await new Promise(r => setTimeout(r, 250)); }, [plan, now, left]);
  return read();
};
const credit = (amount, currency = 'usd', exp = 2) => ({ ok: true, credit: { amount, currency, exp }, plan: 'pro' });

section('Somebody already paying: all of the new price today, and what they have not used');
{
  const r = await open('elite', 'pro', credit(1355));
  ok(r.today === '$100.00', 'the amount due today is the whole price', r.today);
  ok(r.row === 'Left on Proabout $13.55', 'beside it, what is left of the plan they have', r.row);
  ok(r.say === 'Your Pro plan ends when Elite starts. What you have not used of it comes off your next payment.', 'and what will happen to it, in one sentence', r.say);
  ok(!/[Pp]rorat/.test(r.page), 'nothing on the page says prorated', (r.page.match(/.{20}[Pp]rorat.{20}/) || [])[0]);
  const y = await open('elite', 'pro', credit(1200, 'jpy', 0)); ok(y.figure === 'about ¥1,200', 'in the currency it was paid in', y.figure);
}

section('Where there is nothing, it says why, and shows no figure');
{
  const cases = {
    used: /^You have used all of what Pro includes this month, so nothing is left to carry over\. It ends when Elite starts\.$/,
    paypal: /^Your Pro plan is paid through PayPal\. It ends when Elite starts, and what is left of it cannot be carried over\.$/,
    past_due: /^Your Pro plan is past due, so nothing is left of it to carry over\. It ends when Elite starts\.$/,
    none: /^Your Pro plan ends when Elite starts\.$/,
  };
  for (const [why, say] of Object.entries(cases)) { const r = await open('elite', 'pro', { ok: true, credit: null, why }); ok(r.row === null && say.test(r.say), why, r); }
  for (const why of ['team_member', 'no_plan']) { const r = await open('elite', 'pro', { ok: true, credit: null, why }); ok(r.row === null && r.say === null, why + ': not theirs to carry, so nothing is said', r); }
}

section('What is not known is not given a figure');
{
  for (const [name, left] of [['the server could not ask Stripe', { ok: true, credit: null, why: 'unreadable' }], ['the server is unreachable', 'down'], ['the server refused', { status: 500 }], ['an amount that is not a whole number', credit('lots')], ['nothing at all', null]]) {
    const r = await open('elite', 'pro', left);
    ok(r.figure === 'Off your next payment' && r.today === '$100.00' && /ends when Elite starts/.test(r.say || ''), name + ': the words stand, without one', r);
  }
}

section('Nobody else is asked, and a late answer lands nowhere');
{
  const r = await open('elite', 'free', credit(1355));
  ok(r.row === null && r.say === null && await page.evaluate(() => window.__asked.length) === 0, 'somebody on the free plan has no old plan to hear about', r);
  /* Elite is picked, then Ultra, before Elite's answer comes. */
  await page.evaluate(async () => { let go; window.__hold = new Promise(r => { go = r; }); window.__left = { ok: true, credit: null, why: 'used' }; saveStr('amv_plan', 'pro'); S.plan = 'pro'; openUpgrade('elite', undefined, 'month'); await new Promise(r => setTimeout(r, 80)); window.__hold = null; window.__left = { ok: true, credit: { amount: 700, currency: 'usd', exp: 2 }, plan: 'pro' }; openUpgrade('ultra', undefined, 'month'); await new Promise(r => setTimeout(r, 150)); go(); await new Promise(r => setTimeout(r, 150)); });
  const u = await read();
  ok(/\$7\.00/.test(u.figure) && /when Ultra starts/.test(u.say), 'the plan on screen keeps its own answer', u);
}

section('In somebody’s own language, and on a phone');
{
  const speak = (code) => page.evaluate(async (code) => { saveStr('amv_lang', code); _translateUI(); for (let i = 0; i < 60 && T('Off your next payment') === 'Off your next payment' && code !== 'en'; i++) await new Promise(r => setTimeout(r, 100)); }, code);
  await page.setViewportSize({ width: 390, height: 844 });
  const p = await open('elite', 'pro', credit(1355));
  ok(p.wide <= 0, 'nothing runs off a phone', p.wide);
  await speak('es'); const es = await open('elite', 'pro', credit(1355));
  ok(es.figure.replace(/\u00a0/g, ' ') === 'unos 13,55 US$' && /^Tu plan Pro termina cuando empieza Élite\. Lo que no hayas usado/.test(es.say), 'Spanish', [es.figure, es.say]);
  const n = await open('elite', 'pro', { ok: true, credit: null, why: 'used' }); ok(/^Has usado todo lo que Pro incluye este mes/.test(n.say), 'and the reason too', n.say);
  await speak('en'); await page.setViewportSize({ width: 1280, height: 860 });
}

section('Billing shows the credit while there is some, and what the plan costs');
{
  const bill = async (answer, plan = 'pro') => page.evaluate(async ([answer, plan]) => {
    saveStr('amv_plan', plan); S.plan = plan; const was = window.fetch; AMV_API.base = 'https://api.stub.test'; AMV_API.token = 't'; _invAsked = null;
    window.fetch = async (u, o) => /\/v1\/stripe\/invoices/.test(String(u)) ? new Response(JSON.stringify(answer), { status: 200, headers: { 'Content-Type': 'application/json' } }) : new Response('{}', { status: 503 });
    try { const el = document.getElementById('vc'); renderBillingView(el); await new Promise(r => setTimeout(r, 400)); await _loadInvoices(); await new Promise(r => setTimeout(r, 60)); } finally { window.fetch = was; AMV_API.base = ''; AMV_API.token = ''; }
    const t = (s) => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; };
    return { credit: t('#bill-given'), lines: document.querySelectorAll('#bill-given').length, price: t('.bill-sum-p'), rows: [...document.querySelectorAll('.bill-inv-amt')].map(e => e.textContent) };
  }, [answer, plan]);
  const inv = (more) => Object.assign({ id: 'in_1', number: 'A-1', date: Date.now(), amount: 20, total: 20, exp: 2, currency: 'USD', status: 'paid', pdf: null, reason: 'subscription_cycle', interval: 'month' }, more);
  let r = await bill({ ok: true, invoices: [inv()], credit: { amount: 1355, currency: 'usd', exp: 2 } });
  ok(r.credit === 'Credit on your account: $13.55. It comes off your next payment.' && r.lines === 1, 'the credit, once however often it is read', r);
  r = await bill({ ok: true, invoices: [inv({ amount: 86.45, total: 100 })], credit: null }, 'elite');
  ok(r.credit === null && /^\$100 ?\/ month$/.test(r.price) && r.rows[0] === 'USD 86.45', 'spent: gone; the month cost $86.45 and the plan is still $100', r);
  r = await bill({ ok: true, invoices: [inv({ amount: 2000, total: 2000, currency: 'JPY', exp: 0 })], credit: { amount: 'x' } });
  ok(r.rows[0] === 'JPY 2000' && r.credit === null, 'yen without decimals, and a credit that is not a number is not shown', r);
}

section('PayPal cannot take it off, and says so before it is paid');
{
  const pp = async (left, plan = 'pro') => page.evaluate(async ([left, plan]) => {
    window.__left = left; saveStr('amv_plan', plan); S.plan = plan; openPaymentSheet('elite', 'month'); _payRenderMethod('paypal', 'elite', 'month'); await new Promise(r => setTimeout(r, 200));
    const p = document.getElementById('pay-pp-left'), out = { shown: !!p && !p.hidden, text: p && p.textContent }; closePaySheet(); return out; }, [left, plan]);
  let r = await pp(credit(1355)); ok(r.shown && /^PayPal cannot take off what you have not used of your current plan\. It stays on your account/.test(r.text), 'with something to lose, it is said', r);
  r = await pp({ ok: true, credit: null, why: 'paypal' }); ok(!r.shown, 'with nothing to carry, it is not', r);
  r = await pp(credit(1355), 'free'); ok(!r.shown, 'nor on the free plan', r);
}
ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report() > 0) process.exitCode = 1;
done();
