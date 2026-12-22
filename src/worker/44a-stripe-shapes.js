/* ============================================================
   WHAT STRIPE SENDS, IN EITHER SHAPE (Dec 21)

   A Stripe account answers in the version it was opened with unless a call
   names another, and an account opened today is several breaking versions past
   the shapes AMV was written against. Four things it reads had moved:

     the paid period      off the subscription, onto its item
     the subscription     off an invoice, into invoice.parent
     the price            off an invoice line, into line.pricing
     the invoice          off a charge, into a list of invoice payments

   Nothing failed. A missing field is `undefined`, so turning auto-renew off
   was recorded nowhere, the renewal date never showed, and a refund of an old
   charge could not say which subscription it was for.

   Two halves. Every call AMV makes names one version (STRIPE_EMBED_VERSION,
   added in fetchDeadline), so an answer has one shape whatever the account's
   own is. A webhook is sent in the version its endpoint was made with, which
   AMV does not choose, so what an EVENT carries is read through the functions
   here, which know both. Checked against Stripe's own type definitions (its
   Node SDK 23.4.0), not yet against a live account.
   ============================================================ */
function _stripeId(x) { return typeof x === 'string' ? x : (x && x.id) || ''; }

/* When a subscription's paid period runs, and the day it is billed from, in
   milliseconds; 0 for what the object does not say. The billing day is
   `billing_cycle_anchor` where it is in the past, because a plan billed on the
   31st has a period that starts on Feb 28 and is still a plan of the 31st. */
function _stripePeriod(sub) {
  const it = (sub && sub.items && sub.items.data && sub.items.data[0]) || {};
  const start = +(sub && sub.current_period_start) || +it.current_period_start || 0;
  const end = +(sub && sub.current_period_end) || +it.current_period_end || 0;
  const day = +(sub && sub.billing_cycle_anchor) || 0;
  return { start: start * 1000, end: end * 1000, anchor: 1000 * (day && (!start || day <= start) ? day : start) };
}
function _invoiceSub(inv) {
  const p = inv && inv.parent && inv.parent.subscription_details;
  return _stripeId(inv && inv.subscription) || _stripeId(p && p.subscription);
}
/* The payment behind an invoice: its own payment intent, or the first of its payments. */
function _invoicePI(inv) {
  const pay = ((inv && inv.payments && inv.payments.data) || [])[0];
  return _stripeId(inv && inv.payment_intent) || _stripeId(pay && pay.payment && pay.payment.payment_intent);
}
function _linePrice(line) {
  const d = line && line.pricing && line.pricing.price_details;
  return _stripeId(line && line.price) || _stripeId(d && d.price);
}
/* The line that says which plan an invoice paid for. An invoice raised by a
   change of plan or seats lists what it took back first, at the old price, so
   the first line named the plan somebody had just left. */
function _invoiceLine(inv) {
  const lines = (inv && inv.lines && inv.lines.data) || [];
  const part = (l) => !!(l.proration || (l.parent && ((l.parent.subscription_item_details || {}).proration || (l.parent.invoice_item_details || {}).proration)));
  return lines.find(l => l && !part(l) && _linePrice(l)) || lines.find(l => l && +l.amount > 0 && _linePrice(l)) || lines[0] || null;
}
/* 'month', 'year' or '' - a line's own price says, or how long it covers. */
function _lineEvery(line) {
  const r = line && line.price && line.price.recurring && line.price.recurring.interval;
  if (r) return String(r);
  const p = line && line.period, days = p ? (+p.end - +p.start) / 86400 : 0;
  return days > 300 ? 'year' : days > 26 && days < 33 ? 'month' : '';
}
/* The invoice a charge paid, null when it paid none. */
async function _chargeInvoice(env, charge) {
  let inv = _stripeId(charge && charge.invoice);
  const pi = _stripeId(charge && charge.payment_intent);
  if (!inv && pi) {
    const q = new URLSearchParams({ 'payment[type]': 'payment_intent', 'payment[payment_intent]': pi, limit: '1' });
    const list = await _stripeRead(env, 'invoice_payments?' + q.toString());
    inv = _stripeId(list && list.data && list.data[0] && list.data[0].invoice);
  }
  return inv ? await _stripeRead(env, 'invoices/' + encodeURIComponent(inv)) : null;
}
