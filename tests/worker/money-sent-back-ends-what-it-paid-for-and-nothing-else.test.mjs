/* MONEY SENT BACK ENDS WHAT IT PAID FOR, AND NOTHING ELSE (Dec 22).

   Found before payments were switched on, by asking what a customer is charged
   AFTER a refund. By card: AMV took the plan away and left Stripe charging for it,
   so they were billed again a month later; one press of "renew: off" made Stripe
   report a live subscription, and the refunded plan was back, for the rest of a
   year. Any charge refunded in full ended the plan, an old month's or one added
   seat's included. By PayPal: the second month went unheard, a refund changed
   nothing, and a plan was given for agreeing to pay.

   Every message comes from books that are kept: tests/lib/stripe.mjs and
   tests/lib/paypal.mjs, which refuse what the real ones refuse. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { strictStripe, movableClock } from '../lib/stripe.mjs';

const __dir = dirname(fileURLToPath(import.meta.url)), ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'money-back.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + `
export { billingRefund, billingRefundState, adminRefunds, adminRefundDecide, _refundCredit, counter, stripeAutoRenew, stripeWebhook, paypalWebhook, stripeSubscribe, paypalSubscribe, stripeCheckout, creditCheckout, adminFinance, publicConfig, _paypalPrice, setEntitlement, runRenewalSweep, reconcilePayments, _pendStart, _planOf, _renewalState, _abuseRecord, _paypalNamed, DB };
export function __setUser(fn){ requireUser = fn; }
export function __setVerify(a, b){ verifyStripeSignature = a; verifyPaypalWebhook = b; }
export function __setAdmin(fn){ _adminGate = fn; }
`);
const W = await import(harness + '?t=' + Date.now());
W.__setVerify(async () => true, async () => true); W.__setAdmin(async () => null);
const clock = movableClock('2026-12-05T12:00:00Z'), ME = 'a@x.com', DAY = 86400000;
const audits = []; console.log = (...a) => { const m = /^AUDIT (.*)$/.exec(a.join(' ')); if (m) audits.push(JSON.parse(m[1])); };
const heard = (event) => audits.filter(a => a.event === event);

let store, env, S, P, evt;
function fresh(at = '2026-12-05T12:00:00Z') {
  clock.at(at); store = new Map([['custemail:cus_1', ME], ['stripecust:' + ME, 'cus_1'], ['consent:' + ME, JSON.stringify({ birthYear: 1990 })]]);
  S = strictStripe(); P = S.paypal; evt = 0; audits.length = 0; globalThis.fetch = S.fetch; me('pro');
  P.plans = { 'P-PRO': { value: '15.00' } };          // what this stand-in for Stripe charges for Pro
  env = { JWT_SECRET: 'x'.repeat(40), STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'w', APP_URL: 'https://amv.test', ALERT_WEBHOOK: 'https://alert.test/x', STRIPE_PRICE_PRO: 'price_pro', STRIPE_PRICE_PRO_YEAR: 'price_pro_y', STRIPE_PRICE_ELITE: 'price_elite', STRIPE_PRICE_TEAM_SEAT: 'price_seat',
    PAYPAL_CLIENT_ID: 'pc', PAYPAL_SECRET: 'ps', PAYPAL_WEBHOOK_ID: 'wh', PAYPAL_MODE: 'live', PAYPAL_PLAN_PRO: 'P-PRO', PAYPAL_PLAN_ELITE: 'P-ELITE',
    AMV_KV: { get: async k => store.has(k) ? store.get(k) : null, put: async (k, v) => { store.set(k, String(v)); }, delete: async k => { store.delete(k); }, list: async ({ prefix } = {}) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix || '')).map(name => ({ name })), list_complete: true }) } };
}
const me = (plan) => W.__setUser(async () => ({ email: ME, plan, billingSubject: ME }));
const post = (body) => new Request('https://x/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
const ent = async () => (await W.DB.get(env, 'ent', ME)) || {}, inForce = async () => W._planOf(await ent()), day = (t) => new Date(+t || 0).toISOString().slice(0, 10);
const abuse = async () => (await W.DB.get(env, 'abuse', ME)) || {};
const hook = async (type, object) => (await W.stripeWebhook(new Request('https://x/', { method: 'POST', headers: { 'Stripe-Signature': 's' }, body: JSON.stringify({ id: 'evt_' + (++evt), type, created: Math.floor(Date.now() / 1000), data: { object } }) }), env, { waitUntil() {} })).status;
const pp = async (event_type, resource, more) => (await W.paypalWebhook(new Request('https://x/', { method: 'POST', body: JSON.stringify(Object.assign({ id: 'pp_' + (++evt), event_type, create_time: new Date().toISOString(), resource }, more)) }), env, { waitUntil() {} })).status;

/* A card plan as it starts, and as it is paid for again. */
async function buy(more = {}) {
  const plan = more.price === 'price_seat' ? 'team' : more.price === 'price_elite' ? 'elite' : 'pro', s = S.subscribe(Object.assign({ id: 'sub_' + (++S.n) }, more));
  await hook('checkout.session.completed', { id: 'cs_' + s.id, payment_status: 'paid', customer: 'cus_1', subscription: s.id, metadata: { email: ME, plan, seats: String(s.qty) }, amount_total: s.minor * s.qty, currency: 'usd' });
  await hook('invoice.paid', S.inv(S.invoices[s.latest])); await hook('customer.subscription.updated', S.sub(s)); return s;
}
async function month(s) { clock.days(31); s.start = Math.floor(Date.now() / 1000); s.end = s.start + 31 * 86400; const i = S.bill(s, { total: s.minor * s.qty }); await hook('invoice.paid', S.inv(i)); await hook('customer.subscription.updated', S.sub(s)); return i; }
const refund = async (i, part) => { i.refunded = part === undefined ? i.cash : part; return await hook('charge.refunded', S.charge(i)); };
const dispute = (i, status, more) => Object.assign({ id: 'dp_' + i.id, object: 'dispute', charge: i.charge, payment_intent: i.pi, amount: i.cash, currency: 'usd', status }, more);
/* A PayPal plan as it starts: agreed to, and paid. */
async function buyPaypal(id = 'I-1', plan = 'pro') { const s = P.subscribe({ id, plan_id: 'P-' + plan.toUpperCase(), custom_id: ME + '|' + plan }), sale = P.pay(id); await pp('BILLING.SUBSCRIPTION.ACTIVATED', s); await pp('PAYMENT.SALE.COMPLETED', sale); return { s, sale }; }

section('PayPal: somebody who pays every month has their plan every month');
{
  fresh(); const { s } = await buyPaypal(); ok(await inForce() === 'pro' && day((await ent()).renewsAt) === '2027-01-05', 'the first month', await ent());
  const seen = [];
  for (let m = 0; m < 6; m++) { clock.at(s.billing_info.next_billing_time); const sale = P.pay('I-1'); ok(!m ? !sale.custom_id && !sale.custom : true, 'the payment names no customer, only the subscription', sale); await pp('PAYMENT.SALE.COMPLETED', sale); clock.days(27); await W.runRenewalSweep(env); const e = await ent(); seen.push(W._planOf(e) + (e.pastDueSince ? ' late' : '')); }
  ok(seen.every(x => x === 'pro'), 'and six more, each heard, never called late', seen);
  ok(day((await ent()).renewsAt) === '2027-07-05' && (await ent()).autoRenew === true, 'and the screen knows the next day', day((await ent()).renewsAt));
}

section('By card: refunded, and bought again within the half hour');
{
  /* Two presses are one checkout. The one that was paid for and refunded is finished,
     and was handed back to somebody who had changed their mind and wanted it again. */
  fresh(); me('free'); const press = async () => (await (await W.stripeCheckout(post({ plan: 'pro' }), env)).json()).id;
  const first = await press(); ok(first && first === await press(), 'pressed twice, one checkout', first);
  me('pro'); const s = await buy(); await refund(S.invoices[s.latest]); ok(await inForce() === 'free', 'bought, and refunded', await ent());
  me('free'); clock.mins(3); const next = await press(); ok(next && next !== first, 'the same plan again opens a checkout of its own', [first, next]);
}

section('PayPal: a plan starts with a payment, not with agreeing to one');
{
  fresh(); const s = P.subscribe({ id: 'I-1', custom_id: ME + '|pro' }); await pp('BILLING.SUBSCRIPTION.ACTIVATED', s);
  ok(await inForce() === 'free' && heard('paypal_awaiting_payment').length === 1, 'active, and nothing taken yet: no plan', await ent());
  await pp('BILLING.SUBSCRIPTION.PAYMENT.FAILED', s); ok(await inForce() === 'free', 'the first payment failed: still none, and no week of grace for one never paid for', await ent());
  await pp('PAYMENT.SALE.COMPLETED', P.pay('I-1')); ok(await inForce() === 'pro' && !(await ent()).pastDueSince, 'it was taken on the second try: the plan starts', await ent());
  fresh(); const t = P.subscribe({ id: 'I-1', custom_id: ME + '|pro' }), old = JSON.parse(JSON.stringify(t)); P.pay('I-1'); await pp('BILLING.SUBSCRIPTION.ACTIVATED', old); ok(await inForce() === 'pro', 'paid a moment after the message was written: PayPal is asked, and the plan starts', await ent());
  /* Suspended after failing to pay, then switched on again without paying. */
  clock.at('2027-01-05T12:00:00Z'); await pp('BILLING.SUBSCRIPTION.SUSPENDED', t); clock.days(9); ok(await inForce() === 'free', 'the next month was never paid for: Free after the week of grace', await inForce());
  await pp('BILLING.SUBSCRIPTION.RE-ACTIVATED', t); ok(await inForce() === 'free', 'switched on again with nothing paid: still Free', await ent());
}

section('PayPal: paid for, and nobody told AMV');
{
  const lost = async (over) => { fresh(); const s = P.subscribe({ id: 'I-1', custom_id: ME + '|pro' }); P.pay('I-1'); await W._pendStart(env, 'I-1', { provider: 'paypal', email: ME, plan: 'pro' }); if (over) { s.status = 'CANCELLED'; delete s.billing_info.next_billing_time; } clock.mins(20); return await W.reconcilePayments(env); };
  ok((await lost()).rescued === 1 && await inForce() === 'pro' && (await ent()).autoRenew === true, 'the sweep finds it', await ent());
  const r = await lost(true); ok(r.rescued === 1 && await inForce() === 'pro' && (await ent()).autoRenew === false && day((await ent()).renewsAt) === '2027-01-05', 'and when it was cancelled in the meantime, the month that was paid for is theirs', await ent());
  fresh(); const s = P.subscribe({ id: 'I-1', custom_id: ME + '|pro' }), sale = P.pay('I-1'); await W._pendStart(env, 'I-1', { provider: 'paypal', email: ME, plan: 'pro' }); await pp('PAYMENT.SALE.REFUNDED', P.refund(sale)); clock.mins(20); const z = await W.reconcilePayments(env); ok(z.rescued === 0 && await inForce() === 'free' && s.status === 'CANCELLED', 'but not when the money has been sent back', [z, await ent()]);
}

section('PayPal: old and late messages');
{
  fresh(); const { s, sale } = await buyPaypal(); clock.at('2027-01-05T12:00:00Z'); await pp('BILLING.SUBSCRIPTION.PAYMENT.FAILED', s); const since = (await ent()).pastDueSince;
  await pp('PAYMENT.SALE.COMPLETED', sale); ok(since && (await ent()).pastDueSince === since && heard('paypal_payment_over').length === 1, 'last month’s payment, delivered again, does not pay for this one', await ent());
  fresh(); const t = P.subscribe({ id: 'I-1', custom_id: ME + '|pro' }), first = P.pay('I-1'); clock.mins(5); t.status = 'CANCELLED'; delete t.billing_info.next_billing_time; await pp('BILLING.SUBSCRIPTION.CANCELLED', t);
  ok(await inForce() === 'pro' && (await ent()).autoRenew === false && day((await ent()).renewsAt) === '2027-01-05', 'cancelled before AMV heard it was paid for: the month they paid for is theirs', await ent());
  await pp('PAYMENT.SALE.COMPLETED', first, { create_time: '2026-12-05T12:00:01Z' }); ok((await ent()).autoRenew === false, 'and the payment, heard after it, does not start it again', await ent());
}

section('PayPal: a refund, in full and in part');
{
  fresh(); const { s, sale } = await buyPaypal(); const back = P.refund(sale); ok(back.sale_id === sale.id && !back.billing_agreement_id && !back.custom_id, 'the refund names only the payment', back);
  await pp('PAYMENT.SALE.REFUNDED', back); ok(await inForce() === 'free' && s.status === 'CANCELLED' && P.ended.join() === 'I-1', 'the plan ends, and PayPal is told to take nothing more', [await ent(), s.status]);
  await pp('BILLING.SUBSCRIPTION.CANCELLED', s); ok(await inForce() === 'free', 'PayPal’s message about that does not give it back to its paid day', await ent());
  await pp('PAYMENT.SALE.REFUNDED', back); ok((await abuse()).refunds === 1, 'told twice, counted once', await abuse());
  fresh(); const p = await buyPaypal(); await pp('PAYMENT.SALE.REFUNDED', P.refund(p.sale, 5)); ok(await inForce() === 'pro' && p.s.status === 'ACTIVE' && !(await abuse()).refunds && heard('refund_partial').length === 1, '$5 back on a $20 month is a kindness, not the end of the plan', await ent());
  await pp('PAYMENT.SALE.REFUNDED', P.refund(p.sale, 15)); ok(await inForce() === 'free' && p.s.status === 'CANCELLED', 'the other $15: now all of it is back', await ent());
  fresh(); const q = await buyPaypal(); clock.at('2027-01-05T12:00:00Z'); await pp('PAYMENT.SALE.COMPLETED', P.pay('I-1')); clock.days(2); await pp('PAYMENT.SALE.REFUNDED', P.refund(q.sale));
  ok(await inForce() === 'pro' && q.s.status === 'ACTIVE' && heard('refund_plan_kept').length === 1, 'last month refunded, this month paid: the plan stays', await ent());
  fresh(); const r = await buyPaypal(); await pp('PAYMENT.CAPTURE.REFUNDED', { id: 'R1', amount: { value: '20.00', currency_code: 'USD' }, custom_id: ME + '|pro', links: [] }); ok(await inForce() === 'free' && r.s.status === 'CANCELLED', 'said in PayPal’s other way: the same', await ent());
}

section('A message from before the money went back, delivered after it');
{
  fresh(); const { s, sale } = await buyPaypal(), before = new Date().toISOString(); clock.days(1); await pp('PAYMENT.SALE.REFUNDED', P.refund(sale)); await pp('PAYMENT.SALE.COMPLETED', sale, { create_time: before }); await pp('BILLING.SUBSCRIPTION.ACTIVATED', s);
  ok(await inForce() === 'free' && !(await ent()).renewsAt, 'does not bring the plan back', await ent());
  /* Bought by card, then by PayPal as well, sent back before AMV had heard of it. */
  fresh(); const card = await buy(), p = P.subscribe({ id: 'I-2', plan_id: 'P-ELITE', custom_id: ME + '|elite' }), paid = P.pay('I-2'); await pp('PAYMENT.SALE.REFUNDED', P.refund(paid)); await pp('BILLING.SUBSCRIPTION.CANCELLED', p); await pp('PAYMENT.SALE.COMPLETED', paid); await pp('BILLING.SUBSCRIPTION.ACTIVATED', p);
  ok(await inForce() === 'pro' && (await ent()).subId === card.id && card.status === 'active', 'nor push out the one that is paid for by card', [await ent(), card.status]);
  /* PayPal would not stop, and took another month. */
  fresh(); const q = await buyPaypal(); await pp('PAYMENT.SALE.REFUNDED', P.refund(q.sale)); q.s.status = 'ACTIVE'; P.ended.length = 0; S.alerts.length = 0; clock.at('2027-01-05T12:00:00Z'); await pp('PAYMENT.SALE.COMPLETED', P.pay('I-1'));
  ok(await inForce() === 'free' && P.ended.join() === 'I-1' && S.alerts.some(a => /took a payment from a@x\.com for a plan that had ended/.test(a)), 'PayPal goes on charging for it: it is stopped again, and the owner is told what to send back', [S.alerts, P.ended]);
  fresh(); const c = await buy(), i = S.invoices[c.latest]; await refund(i); await hook('invoice.paid', S.inv(i)); await hook('customer.subscription.updated', Object.assign(S.sub(c), { status: 'active' })); ok(await inForce() === 'free', 'and by card the same', await ent());
}

section('PayPal took the money back');
{
  fresh(); const { s, sale } = await buyPaypal(); await pp('PAYMENT.SALE.REVERSED', P.reverse(sale)); const e = await ent();
  ok(W._planOf(e) === 'free' && s.status === 'CANCELLED' && e.blocked === true && (await abuse()).disputes === 1, 'the plan ends, nothing more is taken, and the account is on hold', [e, await abuse()]);
  ok(S.alerts.some(a => /disputed|took back/i.test(a)), 'and the owner is told', S.alerts);
  fresh(); const b = await buyPaypal(), bare = P.reverse(b.sale); delete bare.billing_agreement_id; bare.links = [{ rel: 'sale', href: 'https://api.paypal.com/v1/payments/sale/' + b.sale.id }]; await pp('PAYMENT.SALE.REVERSED', bare); ok(await inForce() === 'free', 'found by the payment when it does not name the subscription', await ent());
}

section('PayPal: what cannot be matched or asked is never dropped');
{
  fresh(); const { sale } = await buyPaypal(); const back = P.refund(sale); P.down = (m, p) => /payments\/sale/.test(p);
  ok(await pp('PAYMENT.SALE.REFUNDED', back) === 503 && await inForce() === 'pro', 'PayPal cannot be asked: sent again later, and nothing is guessed', await ent());
  P.down = () => false; ok(await pp('PAYMENT.SALE.REFUNDED', back) === 200 && await inForce() === 'free', 'and then it is acted on', await ent());
  fresh(); await buyPaypal(); const st = await pp('PAYMENT.SALE.REFUNDED', { id: 'RX', sale_id: 'NOBODYS', amount: { total: '-20.00', currency: 'USD' } });
  ok(st === 200 && await inForce() === 'pro' && heard('payment_review').some(a => a.why === 'paypal_owner_unknown' && /^pp_/.test(a.about)) && S.alerts.some(a => /PayPal PAYMENT\.SALE\.REFUNDED could not be matched/.test(a)), 'a refund of a payment PayPal does not know: a person is told', S.alerts);
  await pp('PAYMENT.SALE.COMPLETED', { id: 'OTHER', amount: { total: '9.00', currency: 'USD' } }); ok(heard('paypal_not_a_plan').length === 1 && S.alerts.length === 1, 'a payment outside any subscription is not one of AMV’s, and nobody is woken for it', S.alerts.length);
  fresh(); const { s } = await buyPaypal(); P.cancel = 500; const back2 = P.refund(Object.values(P.sales)[0]); ok(await pp('PAYMENT.SALE.REFUNDED', back2) === 503 && await inForce() === 'free' && S.alerts.some(a => /has not confirmed that it stopped charging/.test(a)), 'PayPal will not end it: the plan is off, the owner is told, and it is tried again', S.alerts);
  P.cancel = 204; ok(await pp('PAYMENT.SALE.REFUNDED', back2) === 200 && s.status === 'CANCELLED' && (await abuse()).refunds === 1, 'until it is done, and it still counts once', [s.status, await abuse()]);
}

section('PayPal: the owner’s figures');
{
  fresh(); const { sale } = await buyPaypal(); await pp('PAYMENT.SALE.COMPLETED', sale); clock.at('2027-01-05T12:00:00Z'); const two = P.pay('I-1'); await pp('PAYMENT.SALE.COMPLETED', two); delete env.STRIPE_SECRET_KEY;
  let f = await (await W.adminFinance(new Request('https://x/v1/admin/finance'), env)).json(); ok(f.transactions.length === 2 && f.totals.gross === 40 && f.totals.net === 40, 'two payments, each once', f.totals);
  await pp('PAYMENT.SALE.REFUNDED', P.refund(two)); f = await (await W.adminFinance(new Request('https://x/v1/admin/finance'), env)).json();
  ok(f.totals.gross === 40 && f.totals.refunded === 20 && f.totals.net === 20 && f.transactions.some(t => t.status === 'refunded' && t.amount === 0 && t.refunded === 20), 'and money sent back is not counted as money that came in', [f.totals, f.transactions.map(t => [t.status, t.amount, t.refunded])]);
}

section('By card: a plan that was refunded is not charged for again, and does not come back');
{
  fresh(); const s = await buy({ price: 'price_pro_y', every: 'year', minor: 20000 }); await refund(S.invoices[s.latest]);
  ok(await inForce() === 'free' && s.status === 'canceled', 'the year is refunded: Free, and Stripe charges nothing more', [await ent(), s.status]);
  const r = await W.stripeAutoRenew(post({ on: false }), env); await hook('customer.subscription.updated', S.sub(s)); ok(r.status === 404 && await inForce() === 'free', 'turning renewal off is refused, and the plan does not come back', [r.status, await ent()]);
  fresh(); const t = await buy(); S.fail = (m) => m === 'DELETE' ? 500 : 0; const i = S.invoices[t.latest], st = await refund(i); const again = await W.stripeAutoRenew(post({ on: false }), env);
  ok(st === 500 && await inForce() === 'free' && again.status === 404 && S.alerts.length === 1, 'Stripe could not end it: the plan is off, the owner is told, Stripe sends it again', [st, again.status, S.alerts]);
  S.fail = () => 0; ok(await refund(i) === 200 && t.status === 'canceled' && (await abuse()).refunds === 1, 'and the second time it is done, and counted once', [t.status, await abuse()]);
}

section('By card: only the payment that pays for today ends the plan');
{
  fresh(); const s = await buy(), first = S.invoices[s.latest]; await month(s); await refund(first); ok(await inForce() === 'pro' && s.status === 'active' && !(await abuse()).refunds && heard('refund_plan_kept').some(a => a.why === 'over'), 'last month’s, with this month paid for: nothing changes', [await ent(), s.status]);
  await refund(S.invoices[s.latest]); ok(await inForce() === 'free' && s.status === 'canceled', 'and this month’s: it ends', await ent());
  fresh(); const t = await buy({ price: 'price_seat', minor: 2000, qty: 3 }); clock.days(10); t.qty = 4; const add = S.bill(t, { total: 1300, reason: 'subscription_update' }); await hook('invoice.paid', S.inv(add)); await hook('customer.subscription.updated', S.sub(t)); await refund(add);
  ok(await inForce() === 'team' && t.status === 'active' && heard('refund_plan_kept').some(a => a.why === 'part'), 'one added seat’s: the team keeps its plan', await ent());
  fresh(); const u = await buy(); await refund(S.invoices[u.latest], 500); ok(await inForce() === 'pro' && u.status === 'active', 'and part of a month’s ends nothing', await ent());
}

section('By card: a chargeback stops the charging as well');
{
  fresh(); const s = await buy(), i = S.invoices[s.latest]; await hook('charge.dispute.created', dispute(i, 'needs_response', { evidence_details: { due_by: Math.floor(Date.parse('2026-12-20T00:00:00Z') / 1000) } }));
  ok(await inForce() === 'free' && s.status === 'canceled' && (await ent()).blocked === true, 'the plan ends, the account is on hold, and nobody is billed for either', [await ent(), s.status]);
  ok(S.alerts.some(a => /disputed/.test(a) && /December 20|2026-12-20|20 Dec/.test(a)), 'the owner is told, with the day it must be answered by', S.alerts);
  /* A chargeback on the plan they had before the one they have. */
  fresh(); const a = await buy(), old = S.invoices[a.latest]; clock.days(3); const b = await buy({ price: 'price_elite', minor: 10000 }); await hook('charge.dispute.created', dispute(old, 'needs_response'));
  ok(await inForce() === 'elite' && (await ent()).blocked === true && b.off === true && b.status === 'active', 'an older plan’s: today’s is paid for and stays to its day, and is not charged for again while it cannot be used', [await ent(), b.off]);
}

section('A dispute AMV wins gives back the days that were paid for');
{
  fresh(); const s = await buy({ price: 'price_pro_y', every: 'year', minor: 20000 }), i = S.invoices[s.latest]; await hook('charge.dispute.created', dispute(i, 'needs_response')); await hook('customer.subscription.deleted', S.sub(s)); clock.days(60); await hook('charge.dispute.closed', dispute(i, 'won'));
  const e = await ent(); ok(W._planOf(e) === 'pro' && e.autoRenew === false && day(e.renewsAt) === '2027-12-05' && !e.blocked, 'ten months are left of the year, and can be used', e);
  ok(W._renewalState(e).manageable === false && (await W.stripeAutoRenew(post({ on: true }), env)).status === 404 && (await abuse()).blocked === true, 'to its end and no further, and buying again waits for a person', [W._renewalState(e), await abuse()]);
  clock.at('2027-12-05T12:00:01Z'); ok(await inForce() === 'free', 'and on that day it is over', await ent());
  fresh(); const t = await buy(), j = S.invoices[t.latest]; await hook('charge.dispute.created', dispute(j, 'warning_needs_response')); clock.days(20); await hook('charge.dispute.closed', dispute(j, 'warning_closed'));
  ok(await inForce() === 'pro' && !(await ent()).blocked && (await abuse()).blocked === false && !(await abuse()).disputes, 'a question from the bank that never became a chargeback leaves no mark', [await ent(), await abuse()]);
  fresh(); const u = await buy(), one = S.invoices[u.latest], two = await month(u); await hook('charge.dispute.created', dispute(one, 'needs_response')); await hook('charge.dispute.created', dispute(two, 'needs_response')); await hook('charge.dispute.closed', dispute(one, 'won')); ok((await ent()).blocked === true, 'two of them, one won: still on hold for the other', await abuse());
  await hook('charge.dispute.closed', dispute(two, 'lost')); ok((await ent()).blocked === true && await inForce() === 'free', 'and lost: it stays', [await ent(), await abuse()]);
  fresh(); const w = await buy(), lost = S.invoices[w.latest]; await hook('charge.dispute.closed', dispute(lost, 'lost')); ok(await inForce() === 'free' && w.status === 'canceled' && (await abuse()).disputes === 1 && (await ent()).blocked === true && !S.alerts.some(a => /Answer it there/.test(a)), 'lost, and AMV had never heard it was opened: the same end, and nobody is told to answer what is closed', [await ent(), await abuse(), S.alerts]);
  fresh(); const v = await buy(), k = S.invoices[v.latest]; await hook('charge.dispute.created', dispute(k, 'needs_response')); clock.days(60); await hook('charge.dispute.closed', dispute(k, 'won')); ok(await inForce() === 'free' && heard('dispute_won_nothing_live').length === 1 && !(await ent()).blocked, 'won after the month was over: there is nothing left of it to give, and the account works again', await ent());
}

/* The refund button, as the account it is on. */
const state = async () => (await W.billingRefundState(new Request('https://x/'), env)).json();
const press = async (body = { mode: 'auto' }) => { const r = await W.billingRefund(post(body), env); return { status: r.status, d: await r.json() }; };
const decide = async (body) => { const r = await W.adminRefundDecide(post(body), env); return { status: r.status, d: await r.json() }; };
/* Stripe tells AMV about every refund and the subscription's end, as it does. */
const echo = async (s) => { for (const i of Object.values(S.invoices)) if (i.sub === s.id && i.refunded) await hook('charge.refunded', S.charge(i)); if (s.status === 'canceled') await hook('customer.subscription.deleted', S.sub(s)); };
const owner = async (people = 3) => { const e = await ent(); await W.DB.put(env, 'ent', ME, Object.assign(e, { teamId: 't1' })); await W.DB.put(env, 'team', 't1', { id: 't1', ownerEmail: ME, members: Array.from({ length: people }, (_, i) => ({ email: i ? 'm' + i + '@x.com' : ME, role: i ? 'member' : 'owner' })) });
  W.__setUser(async () => ({ email: ME, plan: 'team', billingSubject: 'team:t1', teamRole: 'owner', teamId: 't1' })); };

section('The refund button: a team gets back all of what it paid');
{
  fresh(); const s = await buy({ price: 'price_seat', minor: 2000, qty: 3 }); await owner(4); clock.days(3); s.qty = 4; const add = S.bill(s, { total: 1800, reason: 'subscription_update' }); await hook('invoice.paid', S.inv(add)); await hook('customer.subscription.updated', S.sub(s));
  const q = await state(); ok(q.ok && q.auto === true && q.charge.amount === 78 && day(q.charge.paidAt) === '2026-12-05' && q.people === 4, 'the owner is offered it: $60 for three seats and $18 for the one added, from the day the plan was paid', q);
  const r = await press(); await echo(s); ok(r.d.ok && r.d.refund.amount === 78 && S.invoices[s.latest].refunded === 1800 && Object.values(S.invoices).every(i => i.refunded === i.cash), 'both are sent back', [r.d, Object.values(S.invoices).map(i => i.refunded)]);
  ok(await inForce() === 'free' && s.status === 'canceled' && (await abuse()).refunds === 1, 'and the plan ends, once', [await ent(), await abuse()]);
  ok(S.calls.filter(c => c.path === 'refunds').map(c => c.key).join() === 'amv-refund-' + add.id + ',amv-refund-' + Object.keys(S.invoices)[0], 'the seat’s first and the plan’s last, each under its own key', S.calls.filter(c => c.path === 'refunds').map(c => c.key));
  /* Stripe refuses the second of the two. */
  fresh(); const t = await buy({ price: 'price_seat', minor: 2000, qty: 3 }); await owner(); clock.days(3); t.qty = 4; S.bill(t, { total: 1800, reason: 'subscription_update' }); await hook('customer.subscription.updated', S.sub(t)); let n = 0; S.fail = (m, p) => m === 'POST' && p === 'refunds' && ++n === 2 ? 500 : 0;
  const half = await press(); ok(half.status === 502 && /Part of the money was sent back and the rest was not/.test(half.d.error) && await inForce() === 'team' && t.status === 'active', 'one of two goes through: it says so, and the plan is still theirs', [half.d, await inForce()]);
  await echo(t); ok(await inForce() === 'team', 'Stripe’s word about the seat’s does not end it either', await ent());
  S.fail = () => 0; const rest = await press(); ok(rest.d.ok && rest.d.refund.amount === 78 && await inForce() === 'free', 'pressing again finishes it, and nothing is sent back twice', rest.d);
}

section('The refund button: whoever pays can press it, and what was credit comes back as credit');
{
  fresh(); const s = await buy(); W.__setUser(async () => ({ email: ME, plan: 'team', billingSubject: 'team:t9', teamRole: 'member' })); const q = await state(); ok(q.ok && q.auto === true && q.charge.amount === 15, 'somebody with a seat who also pays for a plan of their own can have that back', q); void s;
  await W.counter(env, 'cost:team:t9:2026-12-05', { op: 'incr', amount: 500, ttlMs: 9e9 }); ok((await state()).usedPercent === 0, 'and what the team used is not held against it', await state());
  fresh(); const big = await buy({ price: 'price_elite', minor: 10000 }); clock.days(1); S.txn('cus_1', -3000, 'usd'); const p = S.subscribe({ id: 'sub_new', price: 'price_elite', minor: 10000 }), inv = S.invoices[p.latest]; void big;
  await hook('checkout.session.completed', { id: 'cs_n', payment_status: 'paid', customer: 'cus_1', subscription: p.id, metadata: { email: ME, plan: 'elite' }, amount_total: 7000, currency: 'usd' }); await hook('customer.subscription.updated', S.sub(p)); S.txns.length = 0;
  ok(inv.cash === 7000, 'a $100 plan, $30 of it paid with credit', inv); const c = await state(); ok(c.charge.amount === 70 && c.credit.amount === 30, 'the screen says both: $70 to the card and $30 of credit', c);
  const r = await press(); ok(r.d.refund.amount === 70 && r.d.credit.amount === 30 && S.balance('cus_1') === -3000, 'and that is what goes back', [r.d, S.balance('cus_1')]);
  await W._refundCredit(env, ME, { id: 'x', cust: 'cus_1', currency: 'usd', pays: [{ id: inv.id, credit: 3000 }] }); ok(S.balance('cus_1') === -3000, 'once, however often it is asked for', S.balance('cus_1'));
  S.fail = (m, p) => /balance_transactions/.test(p) ? 500 : 0; ok(await W._refundCredit(env, ME, { id: 'y', cust: 'cus_1', currency: 'usd', pays: [{ id: 'in_other', credit: 500 }] }) === 0 && S.alerts.some(a => /5 USD of credit used on in_other could not be put back/.test(a)), 'credit that cannot be put back is the owner’s to put right, and they are told', S.alerts);
}

section('A request, answered late');
{
  fresh(); const free = await buy(); clock.days(20); const whole = S.invoices[free.latest]; whole.cash = 0; whole.from = -1500; whole.applied = 1500; const asked = await press({ mode: 'request', reason: 'Not for me' }), y = await decide({ id: asked.d.request.id, approve: true });
  ok(y.d.ok && y.d.refund.amount === 0 && S.balance('cus_1') === -1500 && await inForce() === 'free' && !S.calls.some(c => c.path === 'refunds'), 'a plan paid for with credit alone: the credit comes back, and no card is asked for anything', [y.d, S.balance('cus_1')]);
  fresh(); const s = await buy(); clock.days(20); const a = await press({ mode: 'request', reason: 'Not for me' }); ok(a.d.ok && a.d.request.id, 'asked for in December', a.d); const inv = S.invoices[s.latest]; await month(s);
  const r = await decide({ id: a.d.request.id, approve: true }); await echo(s); ok(r.d.ok && r.d.planEnded === false && inv.refunded === inv.cash && await inForce() === 'pro' && s.status === 'active', 'approved in January: December’s money goes back, and January, which was paid for, is theirs', [r.d, await inForce()]);
  fresh(); const t = await buy(); clock.days(20); const b = await press({ mode: 'request', reason: 'Not for me' }), yes = await decide({ id: b.d.request.id, approve: true }); ok(yes.d.planEnded === true && await inForce() === 'free' && t.status === 'canceled', 'approved while it still pays for today: the plan ends', yes.d);
}

section('PayPal: asked for here, made there');
{
  fresh(); const { sale } = await buyPaypal(); const q = await state(); ok(q.ok && q.auto === false && q.why.join() === 'paypal' && q.charge.amount === 20 && day(q.charge.paidAt) === '2026-12-05', 'the screen knows what was paid, and offers to ask', q);
  ok((await press()).status === 400, 'one press does not send PayPal’s money back', 1); const a = await press({ mode: 'request', reason: 'Not for me' }); ok(a.d.ok && a.d.request.id, 'asked', a.d);
  const r = await decide({ id: a.d.request.id, approve: true }); ok(r.status === 409 && r.d.code === 'by_hand' && /20 USD made on 2026-12-05 for a@x\.com \(subscription I-1\)/.test(r.d.error) && await inForce() === 'pro', 'the owner is told which payment to send back in PayPal, and nothing is claimed', r.d);
  await pp('PAYMENT.SALE.REFUNDED', P.refund(sale)); const z = await state(); ok(await inForce() === 'free' && z.request === null && z.answered.status === 'approved' && (await (await W.adminRefunds(new Request('https://x/'), env)).json()).requests[0].status === 'approved', 'and when they have, the plan ends and the request is answered', z);
  fresh(); const n = await buyPaypal(); await pp('PAYMENT.SALE.REFUNDED', P.refund(n.sale)); ok((await state()).refunded === true, 'sent back without anybody asking: the screen says it was, and offers nothing', await state());
  fresh(); await buyPaypal(); P.token = false; ok((await state()).code === 'paypal_error', 'PayPal cannot be asked: it says so', await state());
}

section('PayPal retires the older way of looking a payment up');
{
  fresh(); const { s, sale } = await buyPaypal(); const back = P.refund(sale); P.noSales = true; await pp('PAYMENT.SALE.REFUNDED', back); ok(await inForce() === 'free' && s.status === 'CANCELLED', 'it is found the newer way, by the customer’s name on it', [await ent(), s.status]);
}

section('Every way there is to start paying asks the same two things');
{
  const ways = [['the checkout', () => W.stripeCheckout(post({ plan: 'pro' }), env)], ['the card form', () => W.stripeSubscribe(post({ plan: 'pro', payment_method: 'pm_1' }), env)], ['PayPal', () => W.paypalSubscribe(post({ plan: 'pro' }), env)], ['extra usage', () => W.creditCheckout(post({ usd: 10 }), env)]];
  for (const [name, go] of ways) {
    fresh(); me(name === 'extra usage' ? 'pro' : 'free'); await W._abuseRecord(env, ME, 'dispute', {}); let r = await go(), d = await r.json(); ok(r.status === 403 && d.code === 'account_flagged', name + ': not after a chargeback', d);
    ok(!S.calls.some(c => c.method === 'POST') && !P.calls.some(c => c.method === 'POST' && !/oauth2/.test(c.path)), 'and nothing was started', S.calls.concat(P.calls));
    fresh(); me(name === 'extra usage' ? 'pro' : 'free'); store.delete('consent:' + ME); r = await go(); d = await r.json(); ok(r.status === 428 && d.code === 'age_required', name + ': not before their age is known', d);
    store.set('consent:' + ME, JSON.stringify({ birthYear: 2012 })); r = await go(); d = await r.json(); ok(r.status === 403 && d.code === 'age_blocked', name + ': and not by a child', d);
  }
}

section('Test money buys nothing from anybody but the owner');
{
  /* Shaped like a real test key; the fixtures' own are not. */
  const KEY = 'sk_test_' + 'a1B2c3D4'.repeat(3), ways = [['the checkout', () => W.stripeCheckout(post({ plan: 'pro' }), env)], ['the card form', () => W.stripeSubscribe(post({ plan: 'pro', payment_method: 'pm_1' }), env)], ['PayPal', () => W.paypalSubscribe(post({ plan: 'pro' }), env)], ['extra usage', () => W.creditCheckout(post({ usd: 10 }), env)]];
  for (const [name, go] of ways) {
    const set = () => { fresh(); me(name === 'extra usage' ? 'pro' : 'free'); env.STRIPE_SECRET_KEY = KEY; env.PAYPAL_MODE = 'sandbox'; env.OWNER_EMAIL = 'Boss@x.com'; };
    set(); const no = await go(), d = await no.json(); ok(no.status === 503 && d.code === 'payments_testing' && /Nothing has been charged/.test(d.error) && !S.calls.some(c => c.method === 'POST') && !P.calls.some(c => c.method === 'POST' && !/oauth2/.test(c.path)), name + ': anybody else is told payments are not open, and nothing is started', d);
    set(); env.OWNER_EMAIL = ME; const claimed = await (await go()).json(); ok(claimed.code === 'owner_unproved' && /Confirm this address first/.test(claimed.error), 'the owner’s address, not confirmed: told what to do', claimed);
    await W.DB.put(env, 'acct', ME, { email: ME, emailVerifiedAt: Date.now() }); const mine = await (await go()).json().catch(() => ({})); ok(!/payments_testing|owner_unproved/.test(mine.code), 'the owner can try it', mine);
    set(); env.PAY_TEST_OPEN = '1'; const staging = await (await go()).json().catch(() => ({})); ok(staging.code !== 'payments_testing', 'and on a staging copy anybody can', staging);
  }
  fresh(); me('free'); env.STRIPE_SECRET_KEY = KEY.replace('_test_', '_live_'); ok((await (await W.stripeCheckout(post({ plan: 'pro' }), env)).json()).code !== 'payments_testing', 'with the real keys, everybody', 1);
}

section('PayPal is offered where it is right from end to end, and nowhere else');
{
  const offer = async () => (await (await W.publicConfig(new Request('https://x/v1/config', { headers: { 'CF-Connecting-IP': '1.2.3.4' } }), env)).json()).paypal || null;
  const start = async (plan = 'pro') => { const r = await W.paypalSubscribe(post({ plan }), env); return { status: r.status, d: await r.json() }; };
  const set = (more) => { fresh(); me('free'); delete env.STRIPE_SECRET_KEY; P.plans = { 'P-ELITE': { value: '100.00' } }; Object.assign(env, more || {}); };
  set(); let o = await offer(); ok(o && o.plans.join() === 'pro,elite' && o.test === false, 'with its keys, its webhook and the prices the page shows, both plans', o);
  const s = await start(); ok(s.status === 200 && /^https:\/\/www\.paypal\.com\//.test(s.d.url) && P.subs[s.d.id].custom_id === ME + '|pro' && P.subs[s.d.id].status === 'APPROVAL_PENDING', 'and pressing it starts one, under the customer’s name', s.d);
  const none = async (what, more, plans) => { set(more); Object.assign(P.plans, plans || {}); const a = await offer(), b = await start(); ok((!a || !a.plans.includes('pro')) && b.status === 503 && b.d.code === 'paypal_sub_unconfigured' && !P.calls.some(c => c.method === 'POST' && /subscriptions$/.test(c.path)), what, [a, b.d]); return a; };
  await none('no webhook: a payment would be taken and no plan would start', { PAYPAL_WEBHOOK_ID: '' });
  await none('AMV adds tax, which PayPal cannot work out for each buyer', { STRIPE_TAX: 'on' });
  o = await none('PayPal’s plan charges $15 and the page says $20', {}, { 'P-PRO': { value: '15.00' } }); ok(o && o.plans.join() === 'elite' && S.alerts.some(a => /charges 15\.00 USD a month and the page says 20\.00 USD/.test(a)), 'the other is still offered, and the owner is told what to make', S.alerts);
  await none('PayPal’s plan is in another currency', {}, { 'P-PRO': { currency: 'EUR' } });
  await none('PayPal’s plan is gone', {}, { 'P-PRO': null }); await none('or switched off', {}, { 'P-PRO': { status: 'INACTIVE' } });
  const c = P.plan('x').billing_cycles[0], bad = { 'a yearly one': [{ ...c, frequency: { interval_unit: 'YEAR', interval_count: 1 } }], 'every three months': [{ ...c, frequency: { interval_unit: 'MONTH', interval_count: 3 } }], 'a trial first': [{ ...c, tenure_type: 'TRIAL' }, c], 'one that stops after a year': [{ ...c, total_cycles: 12 }], 'no price said': [{ ...c, pricing_scheme: {} }] };
  for (const [what, cycles] of Object.entries(bad)) ok(W._paypalPrice(P.plan('x', { billing_cycles: cycles })) === null, 'not ' + what, what);
  ok(W._paypalPrice(P.plan('x', { payment_preferences: { setup_fee: { value: '5.0' } } })) === null && W._paypalPrice(P.plan('x', { taxes: { percentage: '20', inclusive: false } })) === null && W._paypalPrice(P.plan('x', { taxes: { percentage: '20', inclusive: true } })).amount === 2000 && W._paypalPrice(null) === null, 'nor one with a fee or a tax on top; tax inside the price is the price', 1);
  set(); P.down = (m, p) => /plans/.test(p); ok(await offer() === null && (await start()).d.code === 'unreachable', 'PayPal cannot be asked: not offered, and nothing is started', 1); P.down = () => false; ok((await offer()).plans.length === 2, 'asked again, it is', 1);
  await offer(); await offer(); ok(P.calls.filter(c => /plans/.test(c.path)).length <= 5, 'its prices are kept for an hour, not read for every visitor', P.calls.filter(c => /plans/.test(c.path)).length);
  set({ PAYPAL_MODE: 'sandbox' }); o = await offer(); ok(o.test === true && (await start()).d.code === 'payments_testing', 'in its sandbox the page is told, and only the owner can', o);
}

section('Whose it is, as AMV wrote it');
ok(JSON.stringify(W._paypalNamed('A@x.com|pro')) === '{"email":"a@x.com","claimed":"pro"}' && W._paypalNamed('odd|name@x.com|elite').email === 'odd|name@x.com' && W._paypalNamed('a@x.com').claimed === '' && W._paypalNamed(null).email === '', 'the plan is what follows the last bar', W._paypalNamed('odd|name@x.com|elite'));

if (report('money-sent-back-ends-what-it-paid-for-and-nothing-else') > 0) process.exitCode = 1;
done();
