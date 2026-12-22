/* PAYPAL CAN BE PRESSED, WHERE IT IS SET UP (Dec 22).

   The readiness screen said PayPal's keys turn on "a second way to pay". Since the
   checkout became a page (Nov 23) no button led to it: the only one left was in a
   box that opened for a plan the server does not sell. So its keys could have been
   put in, and nothing on the screen would have changed.

   The server says which plans it may be offered for (_paypalPlans). Held here: the
   button is there then and only then, asks for the same agreement as a card, leaves
   for PayPal's own page and nowhere else, and says what went wrong when it does not. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', apiBase: 'https://backend.example.workers.dev', viewport: { width: 390, height: 844 }, user: { name: 'A', email: 'a@x.com', ini: 'A' } });
const { page, errors } = app;
/* The plan page as the server's answer makes it; `left` is what /v1/billing/left says. */
const draw = (o) => page.evaluate(async (o) => {
  try { Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => true }); } catch (e) {}
  if (o.lang) { saveStr('amv_lang', o.lang); _translateUI(); for (let i = 0; i < 100 && T('Pay with PayPal') === 'Pay with PayPal'; i++) await new Promise(r => setTimeout(r, 50)); }
  _setPlan(o.had || 'free', ''); _PAYPAL_PLANS = o.paypal === undefined ? { plans: ['pro', 'elite'], test: false } : o.paypal; _YEARLY_PLANS = ['pro'];
  const f = AMV_API._fetch0 = AMV_API._fetch0 || AMV_API._fetch; AMV_API._fetch = async (u, x) => /billing\/left/.test(u) ? new Response(JSON.stringify(o.left || { ok: true, credit: null, why: 'no_plan', people: 1 })) : f.call(AMV_API, u, x);
  window.__asked = []; window.__went = []; AMV_API.paypalSubscribe = async (p) => { window.__asked.push(p); if (o.fails) { const e = new Error(o.fails); e.code = o.code; throw e; } return o.url || 'https://www.paypal.com/webapps/billing/subscriptions?ba_token=BA-1'; };
  window.__go = window.__go || _payGo; _payGo = (u) => { window.__went.push(_payUrl(u) || 'refused'); };
  _upgradeFor = o.plan || 'pro'; _upgradeCycle = o.cycle || 'month'; S.tab = 'upgrade'; renderUpgradeView(); await new Promise(r => setTimeout(r, 350));
  const b = document.getElementById('upg-pp'), n = document.getElementById('upg-pp-left'), r = b && b.getBoundingClientRect();
  return { there: !!b, text: b ? b.textContent : '', tall: r ? Math.round(r.height) : 0, inside: r ? r.left >= 0 && r.right <= innerWidth : null, note: !!n && !n.hidden && n.textContent, order: b ? !!(document.getElementById('upg-pay').compareDocumentPosition(b) & 4) : null };
}, o);
const press = (tick = true) => page.evaluate(async (tick) => {
  const a = document.getElementById('upg-agree'); if (a.checked !== tick) a.click(); document.getElementById('upg-pp').click(); await new Promise(r => setTimeout(r, 200));
  return { asked: window.__asked, went: window.__went, note: document.getElementById('upg-note').textContent.trim(), text: document.getElementById('upg-pp').textContent, focus: document.activeElement && document.activeElement.id };
}, tick);

section('Where the server says so, and nowhere else');
{
  let r = await draw({}); ok(r.there && r.text === 'Pay with PayPal' && r.order && r.tall >= 44 && r.inside, 'it stands under the card’s button, big enough for a finger', r);
  r = await draw({ paypal: null }); ok(!r.there, 'PayPal is not set up here: no button', r);
  r = await draw({ plan: 'ultra' }); ok(!r.there, 'nor for a plan it is not set up for', r);
  r = await draw({ cycle: 'year' }); ok(!r.there, 'nor by the year, which it cannot do', r);
  r = await draw({ paypal: { plans: ['pro'], test: true } }); ok(!r.there, 'in its sandbox, a customer is not shown a button that would refuse them', r);
  r = await page.evaluate(async () => { const was = isOwnerMode; isOwnerMode = () => true; renderUpgradeView(); await new Promise(x => setTimeout(x, 100)); const there = !!document.getElementById('upg-pp'); isOwnerMode = was; return there; }); ok(r === true, 'and the owner is, to try it', r);
}

section('Pressed');
{
  await draw({}); let r = await press(false); ok(!r.asked.length && /Tick the box above/.test(r.note) && r.focus === 'upg-agree', 'without the tick it says what is missing, like the card’s', r);
  r = await press(true); ok(r.asked.join() === 'pro' && r.went.join() === 'https://www.paypal.com/webapps/billing/subscriptions?ba_token=BA-1' && r.text === 'Opening PayPal…', 'with it, this tab goes to PayPal’s page', r);
  await draw({ url: 'https://evil.example/pay' }); r = await press(); ok(!r.went.length && /PayPal could not open/.test(r.note), 'an address that is not a payment page is not followed', r);
  await draw({ fails: 'This account can’t start a new subscription. Please contact support.', code: 'account_flagged' }); r = await press(); ok(/can’t start a new subscription/.test(r.note) && r.text === 'Pay with PayPal', 'a refusal says why, and the button comes back', r);
  await draw({ fails: 'x' }); r = await press(); ok(/PayPal could not open\. Nothing was charged/.test(r.note), 'anything else: it did not open, and nothing was charged', r);
}

section('Somebody who has credit is told where it can be spent, before paying');
{
  let r = await draw({ had: 'pro', plan: 'elite', left: { ok: true, credit: { amount: 1200, currency: 'usd', exp: 2 }, why: '', people: 1 } }); ok(/PayPal cannot take off what you have not used/.test(r.note), 'with something left of the plan they have', r);
  r = await draw({ had: 'pro', plan: 'elite', left: { ok: true, credit: null, why: 'used', people: 1 } }); ok(!r.note, 'and not without', r);
}

section('In the reader’s language');
{ const r = await draw({ lang: 'de' }); ok(r.text === 'Mit PayPal bezahlen' && r.inside, 'the button', r); }

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('paypal-can-be-pressed-where-it-is-set-up') > 0) process.exitCode = 1;
done();
