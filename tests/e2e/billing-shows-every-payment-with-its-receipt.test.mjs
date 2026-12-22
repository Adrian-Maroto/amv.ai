/* BILLING SHOWS EVERY PAYMENT, WITH ITS RECEIPT (Dec 22).

   The list was a plan's invoices, and only while somebody was on a plan paid for
   by card. Extra usage was in no list at all; a refunded month went on saying
   Paid; somebody back on Free, who needs last year's receipts as much as anybody,
   was told "No invoices yet"; and so was everybody while the server was down.
   The server's side is tests/worker/billing-lists-every-payment-somebody-made. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const D = 86400000, now = Date.UTC(2026, 11, 20, 12);
const plan = (id, days, status = 'paid') => ({ id, number: 'AMV-' + id, date: now - days * D, amount: 20, total: 20, currency: 'USD', exp: 2, status, pdf: 'https://invoice.stripe.com/i/' + id, reason: 'subscription_cycle', interval: 'month' });
const pack = (id, days, usd, status = 'paid') => ({ id, kind: 'credit', number: '', date: now - days * D, amount: usd, total: usd, currency: 'USD', exp: 2, status, pdf: 'https://pay.stripe.com/receipts/' + id, reason: '', interval: '' });

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 900 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
await app.connect();
const draw = (o) => page.evaluate(async (o) => {
  document.getElementById('cookie-consent-banner')?.remove();
  const real = window.__real || (window.__real = fetchDeadline); window.__asked = 0;
  fetchDeadline = (u, x, ms) => { if (!/\/v1\/stripe\/invoices$/.test(String(u))) return real(u, x, ms); window.__asked++; return Promise.resolve(new Response(JSON.stringify(o.body), { status: o.status || 200, headers: { 'Content-Type': 'application/json' } })); };
  _invAsked = null; _setPlan(o.plan || 'free', ''); S.bill = o.by ? { by: o.by } : {}; S.renewal = null;
  S.tab = 'billing'; renderBillingView(); await new Promise(r => setTimeout(r, 350));
  const box = document.getElementById('bill-invoices'), card = box.closest('.bill-tx');
  return { asked: window.__asked, shown: !card.hidden && card.offsetHeight > 0, text: box.innerText.replace(/\s+/g, ' ').trim(),
    rows: [...box.querySelectorAll('.bill-inv-row')].map(r => [r.querySelector('.bill-inv-num').textContent, r.querySelector('.bill-inv-amt').textContent, r.querySelector('.bill-inv-status').textContent, (r.querySelector('a') || {}).textContent || '', (r.querySelector('a') || {}).href || ''].join(' | ')),
    wide: document.documentElement.scrollWidth - innerWidth, pay: (document.querySelector('.bill-pm-none') || {}).textContent || '' };
}, o);

section('A plan by card, and extra usage bought beside it');
{
  const r = await draw({ plan: 'pro', by: 'stripe', body: { ok: true, partial: false, invoices: [pack('p2', 1, 50), plan('002', 3), pack('p1', 9, 10, 'part_returned'), plan('001', 33, 'returned')] } });
  ok(r.rows[0] === 'Extra usage | USD 50.00 | Paid | Receipt | https://pay.stripe.com/receipts/p2', 'extra usage by its name, what was paid, and Stripe’s receipt for it', r.rows[0]);
  ok(r.rows[1] === 'AMV-002 | USD 20.00 | Paid | Download | https://invoice.stripe.com/i/002', 'a month by its number, with its invoice', r.rows[1]);
  ok(/\| Partly refunded \| Receipt/.test(r.rows[2]) && /\| Refunded \| Download/.test(r.rows[3]), 'and what went back says so, all of it or part of it', r.rows.slice(2));
}

section('Somebody who is not on a plan they pay for by card');
{
  let r = await draw({ plan: 'free', body: { ok: true, invoices: [plan('001', 400)] } });
  ok(r.shown && /^AMV-001/.test(r.rows[0] || ''), 'back on Free, last year’s invoice is still there', r);
  ok(/You are on Free, so there is nothing to pay\./.test(r.pay) && !/nothing stored|No card/.test(r.pay), 'and nothing is claimed about a card that the payment company may still hold', r.pay);
  r = await draw({ plan: 'free', body: { ok: true, invoices: [] } });
  ok(r.shown && /^No invoices yet/.test(r.text), 'never having paid, it says so', r.text);
  r = await draw({ plan: 'pro', by: 'paypal', body: { ok: true, invoices: [pack('p1', 2, 10)] } });
  ok(r.shown && r.rows.length === 1 && /^Extra usage/.test(r.rows[0]), 'paying by PayPal, extra usage bought with a card is listed', r);
  r = await draw({ plan: 'pro', by: 'paypal', body: { ok: true, invoices: [] } });
  ok(!r.shown, 'and with none there is no empty list beside "your receipts are in your PayPal account"', r);
}

section('Opened once, asked once');
{
  /* The screen is drawn again when the account's plan arrives. Each time asked for the
     list again, and showed it loading again. */
  const r = await draw({ plan: 'pro', by: 'stripe', body: { ok: true, invoices: [plan('002', 3)] } });
  const again = await page.evaluate(async () => { const was = window.__asked; renderBillingView(); const box = document.getElementById('bill-invoices'); await new Promise(r => setTimeout(r, 0)); const at0 = box.innerText.trim(); await new Promise(r => setTimeout(r, 250));
    return { was, now: window.__asked, at0, rows: box.querySelectorAll('.bill-inv-row').length }; });
  ok(r.rows.length === 1 && again.now === again.was && again.rows === 1 && /AMV-002/.test(again.at0), 'drawn again, the list is there at once, from the same answer', again);
}

section('What could not be loaded is not called nothing');
{
  let r = await draw({ plan: 'pro', by: 'stripe', status: 502, body: { error: 'stripe error' } });
  ok(/could not be loaded/.test(r.text) && !/No invoices yet/.test(r.text), 'the server is down: it says that, not "No invoices yet"', r.text);
  r = await draw({ plan: 'pro', by: 'stripe', body: { ok: true, partial: true, invoices: [plan('002', 3)] } });
  ok(r.rows.length === 1 && /Payments for extra usage could not be loaded/.test(r.text), 'a list that is not all of it says which part is missing', r.text);
  r = await draw({ plan: 'pro', by: 'stripe', body: { ok: true, partial: true, invoices: [] } });
  ok(/Payments for extra usage could not be loaded/.test(r.text) && !/No invoices yet/.test(r.text), 'also when it is all there is to say', r.text);
}

section('On a phone, in the reader’s language');
{
  await page.setViewportSize({ width: 360, height: 780 });
  await page.evaluate(async () => { saveStr('amv_lang', 'es'); _translateUI(); for (let i = 0; i < 80 && T('Refunded') === 'Refunded'; i++) await new Promise(r => setTimeout(r, 100)); });
  const r = await draw({ plan: 'pro', by: 'stripe', body: { ok: true, partial: true, invoices: [pack('p2', 1, 50, 'part_returned'), plan('001', 33, 'returned')] } });
  ok(/^Uso adicional \| USD 50\.00 \| Reembolsado en parte \| Recibo/.test(r.rows[0]) && /Reembolsado \| /.test(r.rows[1]) && /No se han podido cargar los pagos de uso adicional/.test(r.text), 'every word of it', r.rows);
  ok(r.wide <= 0, 'and nothing sticks out of the screen', r.wide);
}

section('Nothing threw');
ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
report();
done();
