/* WHAT WAS PAID FOR IS KEPT, AND NO MORE (Dec 21).

   Four faults found by walking a paying customer through ordinary life before
   payments were ever switched on. None of them raised an error, and each was
   proved with the real webhook before it was repaired:

     1. Turning auto-renew off and on opened a fresh month's allowance each
        time. One month's price bought a full allowance every day.
     2. A yearly plan was taken away on day 47: the daily sweep heard nothing
        for forty days, which for a plan paid once a year is how it should be.
     3. A declined card on a BIGGER plan was held against the plan already paid
        for, which was gone a week later.
     4. An account opened at Stripe today sends shapes AMV did not read: auto-
        renew turned off was recorded nowhere, and no renewal date ever showed.

   Every call goes to a Stripe that refuses what Stripe refuses
   (tests/lib/stripe.mjs), and events arrive in both of its shapes. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { strictStripe, movableClock } from '../lib/stripe.mjs';

const __dir = dirname(fileURLToPath(import.meta.url)), ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'kept-and-no-more.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + `
export { stripeWebhook, setEntitlement, runRenewalSweep, stripeSubscribe, stripeAutoRenew, stripeInvoices, stripePortal, stripeCheckout, creditCheckout, reconcilePayments, _pendStart, _packUSD, _creditBuyName, counter, _readinessReport, billingRefund, billingRefundState, publicConfig,
  paypalWebhook, _markPastDue, _billingSubjectOf, _periodKeyFor, _planOf, _planPriceUSD, _renewalState, _stripePeriod, _invoiceLine, _linePrice, _lineEvery, _chargeInvoice, _invoiceSub, DB };
export function __setUser(fn){ requireUser = fn; }
export function __setVerify(fn){ verifyStripeSignature = fn; }
export function __setPaypal(fn){ verifyPaypalWebhook = fn; }
`);
const W = await import(harness + '?t=' + Date.now());
W.__setVerify(async () => true); W.__setPaypal(async () => true);
const clock = movableClock('2026-12-05T12:00:00Z'), ME = 'a@x.com';

let store, env, S, evt;
const audits = []; console.log = (...a) => { const m = /^AUDIT (.*)$/.exec(a.join(' ')); if (m) audits.push(JSON.parse(m[1])); };
function fresh(at = '2026-12-05T12:00:00Z') {
  clock.at(at); store = new Map([['custemail:cus_1', ME], ['stripecust:' + ME, 'cus_1'], ['consent:' + ME, JSON.stringify({ birthYear: 1990, at: 1 })]]);
  S = strictStripe(); evt = 0; audits.length = 0; globalThis.fetch = S.fetch;
  W.__setUser(async () => ({ email: ME, plan: 'pro', billingSubject: ME, customCfg: null }));
  env = { JWT_SECRET: 'x'.repeat(40), STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'w', ALERT_WEBHOOK: 'https://alert.test/hook', APP_URL: 'https://amv.test',
    STRIPE_PRICE_PRO: 'price_pro', STRIPE_PRICE_PRO_YEAR: 'price_pro_y', STRIPE_PRICE_ELITE: 'price_elite', PAYPAL_CLIENT_ID: 'pc', PAYPAL_SECRET: 'ps',
    AMV_KV: { get: async k => store.has(k) ? store.get(k) : null, put: async (k, v) => { store.set(k, String(v)); }, delete: async k => { store.delete(k); },
      list: async ({ prefix } = {}) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix || '')).map(name => ({ name })), list_complete: true }) } };
}
const hook = async (type, object) => (await W.stripeWebhook(new Request('https://x/v1/stripe/webhook', { method: 'POST', headers: { 'Stripe-Signature': 's' },
  body: JSON.stringify({ id: 'evt_' + (++evt), type, created: Math.floor(Date.now() / 1000), data: { object } }) }), env, { waitUntil() {} })).status;
const ent = () => W.DB.get(env, 'ent', ME);
const inForce = async () => W._planOf(await ent());
const key = async () => { const s = await W._billingSubjectOf(env, ME); return W._periodKeyFor(s.renewedAt, s.plan, s.customCfg); };
async function buy(more = {}, shape = 'new') {
  const s = S.subscribe(Object.assign({ id: 'sub_' + (++S.n) }, more)), plan = s.price === 'price_elite' ? 'elite' : 'pro';
  await hook('checkout.session.completed', { id: 'cs_' + s.id, payment_status: 'paid', customer: 'cus_1', subscription: s.id, metadata: { email: ME, plan }, amount_total: s.minor, currency: 'usd' });
  await hook('invoice.paid', S.inv(S.invoices[s.latest], shape)); await hook('customer.subscription.updated', S.sub(s, shape));
  return s;
}
/* The next month, charged and paid: what Stripe sends when a plan renews. */
async function renew(s, shape = 'new') {
  const e = new Date(s.end * 1000); s.start = s.end; if (s.every === 'year') e.setUTCFullYear(e.getUTCFullYear() + 1); else e.setUTCMonth(e.getUTCMonth() + 1); s.end = Math.floor(e.getTime() / 1000);
  const i = S.bill(s, { total: s.minor }); await hook('invoice.paid', S.inv(i, shape)); await hook('customer.subscription.updated', S.sub(s, shape));
}
/* As PayPal sends them (tests/lib/paypal.mjs): a subscription is agreed to and paid
   for, and a payment names the subscription and not the customer. */
const paypal = async (event_type, id, tier) => {
  const P = S.paypal, s = P.subs[id] || P.subscribe({ id, plan_id: 'P-' + tier.toUpperCase(), custom_id: ME + '|' + tier });
  const sale = /ACTIVATED$|SALE\.COMPLETED$/.test(event_type) ? P.pay(id) : null, resource = /SALE/.test(event_type) ? sale : s;
  return (await W.paypalWebhook(new Request('https://x/v1/paypal/webhook', { method: 'POST', body: JSON.stringify({ id: 'pp_' + (++evt), event_type, create_time: new Date().toISOString(), resource }) }), env)).status;
};
const post = (path, body) => new Request('https://x' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });

section('Auto-renew off and on is not a new month');
{
  for (const shape of ['new', 'old']) {
    fresh(); const s = await buy({}, shape), first = await key(), seen = new Set([first]);
    for (let d = 0; d < 20; d++) { clock.days(1); s.off = !s.off; await hook('customer.subscription.updated', S.sub(s, shape)); seen.add(await key()); }
    ok(first === '2026-12-05' && seen.size === 1, 'twenty presses in twenty days, one allowance (' + shape + ' shape)', [...seen]);
    clock.at('2027-01-05T12:00:00Z'); await renew(s, shape);
    ok(await key() === '2027-01-05', 'and the next one begins when the next month is paid for', await key());
  }
  const e = await ent(); ok(e.renewedAt === Date.now() && e.periodAt < e.renewedAt, 'the last proof of payment and the day it is billed from are two facts', [e.periodAt, e.renewedAt]);
  fresh(); await buy(); for (const t of ['pro', 'pro']) { clock.days(2); await W.setEntitlement(env, ME, t, { source: 'stripe', sub: 'sub_1', eventAt: Date.now() }); }
  ok(await key() === '2026-12-05', 'nor is a message that says no day at all', await key());
}

section('The window follows the day Stripe bills on');
{
  /* Billed on the 31st: February's period starts on the 28th, and March's on
     the 31st again. Measured from the 28th, March would open two windows. */
  fresh('2027-01-31T12:00:00Z'); const s = await buy({ every: 'month' }); s.end = Math.floor(Date.parse('2027-02-28T12:00:00Z') / 1000);
  const keys = new Set();
  for (let t = Date.parse('2027-01-31T13:00:00Z'); t < Date.parse('2027-06-15T13:00:00Z'); t += 86400000) {
    clock.at(new Date(t).toISOString());
    for (const [a, b] of [['2027-02-28', '2027-03-31'], ['2027-03-31', '2027-04-30'], ['2027-04-30', '2027-05-31'], ['2027-05-31', '2027-06-30']]) if (new Date(t).toISOString().slice(0, 10) === a) { s.start = Date.parse(a + 'T12:00:00Z') / 1000; s.end = Date.parse(b + 'T12:00:00Z') / 1000; await hook('customer.subscription.updated', S.sub(s)); }
    keys.add(await key());
  }
  ok([...keys].join() === '2027-01-31,2027-02-28,2027-03-31,2027-04-30,2027-05-31', 'five months, five windows, each on the day it is charged', [...keys]);
  /* A plan cancelled and bought again is a new payment, and a new window. */
  fresh(); const a = await buy(); clock.days(9); a.status = 'canceled'; await hook('customer.subscription.deleted', S.sub(a)); clock.days(1); await buy();
  ok(await key() === '2026-12-15', 'buying again starts one', await key());
  /* Stripe can be told to start a new month now, and charges for one when it is. */
  fresh(); const m = await buy(); clock.days(12); m.start = m.anchor = Math.floor(Date.now() / 1000); m.end = m.start + 31 * 86400; await hook('customer.subscription.updated', S.sub(m));
  ok(await key() === '2026-12-17', 'a billing day that moves at Stripe moves here', await key());
  /* A date in the future is not a billing day anything was paid from. */
  fresh(); const b = await buy(); b.anchor = b.start + 40 * 86400; await hook('customer.subscription.updated', S.sub(b));
  ok(await key() === '2026-12-05', 'a day still to come is not where a paid month began', await key());
  fresh(); await W.setEntitlement(env, ME, 'pro', { source: 'paypal', sub: 'I-1', eventAt: Date.now() }); clock.days(5); await W.setEntitlement(env, ME, 'pro', { source: 'paypal', sub: 'I-1', eventAt: Date.now() });
  ok(await key() === '2026-12-05', 'and PayPal’s messages open none either', await key());
}

section('A year paid for is a year kept');
{
  for (const shape of ['new', 'old']) {
    fresh(); const s = await buy({ price: 'price_pro_y', every: 'year', minor: 15000 }, shape), lost = [];
    for (let d = 1; d <= 365; d++) { clock.days(1); await W.runRenewalSweep(env, Date.now()); if (await inForce() !== 'pro') lost.push(d); }
    ok(lost.length === 0 && !(await ent()).pastDueSince, 'swept every day of the year, in force on all of them (' + shape + ' shape)', lost.slice(0, 3));
    clock.days(20); await W.runRenewalSweep(env, Date.now()); ok(!!(await ent()).pastDueSince, 'and a year that was not renewed is still noticed', (await ent()).pastDueSince);
  }
  /* An endpoint that was never set to send subscription changes. */
  fresh(); const s = S.subscribe({ id: 'sub_y', price: 'price_pro_y', every: 'year', minor: 15000 }); await hook('invoice.paid', S.inv(S.invoices[s.latest]));
  clock.days(200); await W.runRenewalSweep(env, Date.now()); ok(await inForce() === 'pro' && !(await ent()).pastDueSince, 'the paid invoice alone says how far it reaches', await ent());
  fresh(); await buy(); clock.days(42); await W.runRenewalSweep(env, Date.now()); ok(!!(await ent()).pastDueSince, 'a month nobody renewed is caught as before', (await ent()).pastDueSince);
}

section('A bigger plan that was declined costs nothing you have');
{
  for (const shape of ['new', 'old']) {
    fresh(); const pro = await buy({}, shape); clock.days(5);
    const el = S.subscribe({ id: 'sub_el', price: 'price_elite', minor: 7500, status: 'incomplete', unpaid: true });
    await hook('invoice.payment_failed', S.inv(S.invoices[el.latest], shape)); el.status = 'past_due'; await hook('customer.subscription.updated', S.sub(el, shape));
    clock.days(9);
    ok(await inForce() === 'pro' && !(await ent()).pastDueSince, 'two weeks on, the plan they paid for is in force (' + shape + ' shape)', await ent());
    ok(audits.some(a => a.event === 'payment_failed_elsewhere' && a.sub === 'sub_el'), 'and the failure is on the record as what it was', audits.filter(a => /failed/.test(a.event)));
    const i = S.bill(pro, { total: 1500, status: 'open' }); await hook('invoice.payment_failed', S.inv(i, shape));
    ok(!!(await ent()).pastDueSince, 'its own renewal failing still counts', (await ent()).pastDueSince);
    i.status = 'paid'; const other = S.bill(el, { total: 7500 }); other.reason = 'manual'; other.lines[0].price = 'price_none';
    await hook('invoice.paid', S.inv(other, shape)); ok(!!(await ent()).pastDueSince, 'paying for something else does not settle it', (await ent()).pastDueSince);
    await hook('invoice.paid', S.inv(i, shape)); ok(!(await ent()).pastDueSince, 'and paying for it does', (await ent()).pastDueSince);
  }
  fresh(); ok(await paypal('BILLING.SUBSCRIPTION.ACTIVATED', 'I-OLD', 'pro') === 200 && await inForce() === 'pro', 'a PayPal plan', await ent());
  clock.days(1); await buy({ price: 'price_elite' }); await paypal('BILLING.SUBSCRIPTION.PAYMENT.FAILED', 'I-OLD', 'pro');
  ok(!(await ent()).pastDueSince, 'that was replaced and fails later costs nothing either', (await ent()).pastDueSince);
  /* The same plan, moved from a card to PayPal: whose it is has to move too, or
     the end of the first is the end of what the second is paying for. */
  fresh(); const c = await buy(); clock.days(3); await paypal('BILLING.SUBSCRIPTION.ACTIVATED', 'I-NEW', 'pro');
  ok((await ent()).subId === 'I-NEW' && c.status === 'canceled', 'the same plan by another way to pay is paid for by that one', [(await ent()).subId, c.status]);
  await hook('customer.subscription.deleted', S.sub(c)); ok(await inForce() === 'pro', 'and does not end with the first', await inForce());
  const at = (await ent()).renewedAt; clock.days(30); await paypal('PAYMENT.SALE.COMPLETED', 'I-NEW', 'pro'); ok(await inForce() === 'pro' && (await ent()).renewedAt >= at, 'and its renewals are heard', await ent());
}

section('What an event says is read in either shape');
{
  for (const shape of ['new', 'old']) {
    fresh(); const s = await buy({}, shape); s.off = true; clock.days(1); await hook('customer.subscription.updated', S.sub(s, shape));
    const r = W._renewalState(await ent());
    ok(r && r.autoRenew === false && r.renewsAt === s.end * 1000 && r.cycle === 'month', 'auto-renew off, and the day it ends (' + shape + ')', r);
    /* A change of plan at Stripe lists what it took back first, at the old price. */
    const i = S.bill(s, { total: 6000, reason: 'subscription_update', lines: [{ amount: -1400, price: 'price_pro', every: 'month', qty: 1, start: s.start, end: s.end, proration: true }, { amount: 7400, price: 'price_elite', every: 'month', qty: 1, start: s.start, end: s.end, proration: true }] });
    s.price = 'price_elite'; await hook('customer.subscription.updated', S.sub(s, shape)); clock.mins(1); await hook('invoice.paid', S.inv(i, shape));
    ok(await inForce() === 'elite', 'the plan an invoice paid for, not the one it took back', await inForce());
    ok(W._lineEvery(W._invoiceLine(S.inv(i, shape))) === 'month' && W._linePrice(W._invoiceLine(S.inv(i, shape))) === 'price_elite', 'and how often it is billed', 1);
  }
  /* An old plan's charge refunded in the newest shape, where a charge no longer names its invoice. */
  fresh(); const old = await buy(); clock.days(3); await buy({ price: 'price_elite', minor: 7500 }); const was = S.invoices[old.latest]; was.refunded = was.cash;
  await hook('charge.refunded', S.charge(was)); ok(await inForce() === 'elite', 'refunding the plan before leaves the plan they have', await inForce());
  ok(W._invoiceSub(await W._chargeInvoice(env, S.charge(was))) === old.id && await W._chargeInvoice(env, { id: 'ch', payment_intent: 'pi_none' }) === null && await W._chargeInvoice(env, null) === null, 'because the charge is followed to its subscription, or to none', (await W._chargeInvoice(env, S.charge(was)) || {}).id);
  ok(JSON.stringify(W._stripePeriod(null)) === '{"start":0,"end":0,"anchor":0}' && W._invoiceLine(null) === null && W._lineEvery(null) === '' && W._lineEvery({ period: { start: 0, end: 7 * 86400 } }) === '', 'what is not said is not guessed', W._stripePeriod(null));
}

section('The card form records whose plan it is');
{
  fresh(); const pro = await buy(); clock.days(10);
  const r = await W.stripeSubscribe(post('/v1/subscribe', { plan: 'elite', payment_method: 'pm_1' }), env), d = await r.json(), e = await ent();
  ok(d.ok && e.plan === 'elite' && e.subId === 'sub_form' && e.renewsAt > Date.now() && await key() === '2026-12-15', 'the plan, the subscription that pays for it, and since when', [d, e.subId, await key()]);
  ok(pro.status === 'canceled' && S.balance('cus_1') < 0, 'the one it replaced ends, with what was not used credited', [pro.status, S.balance('cus_1')]);
  await hook('customer.subscription.deleted', S.sub(pro)); ok(await inForce() === 'elite', 'and its ending is not the end of the plan', await inForce());
  fresh(); S.needsBank = true; const b = await W.stripeSubscribe(post('/v1/subscribe', { plan: 'elite', payment_method: 'pm_1' }), env), bd = await b.json();
  ok(b.status === 402 && bd.code === 'requires_action' && bd.clientSecret === 'pi_secret_1' && !(await ent()), 'a bank that asks first is handed the payment to confirm, and nothing starts', bd);
}

section('Every call names its version and says only what Stripe knows');
{
  fresh(); const s = await buy(); clock.days(2); const answers = {};
  const run = async (name, p) => { const r = await p; answers[name] = [r.status, await r.json()]; };
  await run('auto-renew', W.stripeAutoRenew(post('/v1/stripe/auto-renew', { on: false }), env)); ok(s.off === true && answers['auto-renew'][0] === 200, 'auto-renew', answers['auto-renew']);
  await run('invoices', W.stripeInvoices(new Request('https://x/i'), env)); ok(answers.invoices[1].invoices[0].interval === 'month' && answers.invoices[1].invoices[0].amount === 15, 'invoices, and how often each is billed', answers.invoices);
  await run('portal', W.stripePortal(post('/p'), env)); ok(answers.portal[1].url === 'https://portal.test/s', 'the billing page', answers.portal);
  await run('checkout', W.stripeCheckout(post('/c', { plan: 'elite' }), env)); ok(answers.checkout[1].url === 'https://checkout.test/s', 'the hosted checkout', answers.checkout);
  env.STRIPE_PUBLISHABLE_KEY = 'pk_test_x'; await run('embedded', W.stripeCheckout(post('/c', { plan: 'elite', cycle: 'month', embedded: true }), env)); ok(answers.embedded[1].clientSecret === 'cs_secret', 'and the one inside AMV', answers.embedded);
  await run('prices', W.publicConfig(new Request('https://x/cfg'), env)); ok(answers.prices[1].planPrices.pro.month.amount === 1500, 'the prices', answers.prices[1].planPrices);
  await run('refund state', W.billingRefundState(new Request('https://x/r'), env)); ok(answers['refund state'][1].auto === true, 'whether a refund is due', answers['refund state']);
  await run('refund', W.billingRefund(post('/r', { mode: 'auto' }), env)); ok(answers.refund[1].ok && answers.refund[1].endedAtStripe && await inForce() === 'free', 'and the refund itself', answers.refund);
  ok(S.calls.length > 12 && S.unpinned.length === 0, S.calls.length + ' calls, each naming the version it was written for', S.unpinned);
}

section('A payment nobody told AMV about is found, and is the whole of it');
{
  const lost = (id, more) => { S.sessions[id] = Object.assign({ id, status: 'complete', payment_status: 'paid', customer: 'cus_1', currency: 'usd', created: Math.floor(Date.now() / 1000) }, more); };
  fresh(); env.STRIPE_PRICE_TEAM_SEAT = 'price_seat'; const pro = await buy(); clock.days(10);
  const t = S.subscribe({ id: 'sub_lost', price: 'price_seat', minor: 2000, qty: 20 });
  await W._pendStart(env, 'cs_lost', { provider: 'stripe', kind: 'plan', email: ME, plan: 'team' }); lost('cs_lost', { subscription: 'sub_lost', amount_total: 40000, metadata: { email: ME, plan: 'team', seats: '20' } });
  clock.mins(20); const r = await W.reconcilePayments(env), e = await ent();
  ok(r.rescued === 1 && e.plan === 'team' && e.custom.seats === 20, 'a team of twenty is twenty, not three', [r, e.custom]);
  ok(e.subId === 'sub_lost' && pro.status === 'canceled' && S.balance('cus_1') < 0, 'with the subscription that pays for it, the old plan ended and credited', [e.subId, pro.status, S.balance('cus_1')]);
  const again = await W.reconcilePayments(env); ok(again.checked === 0, 'once', again); void t;
  await W.stripeAutoRenew(post('/v1/stripe/auto-renew', { on: false }), env); ok(S.subs.sub_lost.off === true, 'so auto-renew can be turned off', S.subs.sub_lost.off);
  fresh(); S.paypal.subscribe({ id: 'I-LOST', custom_id: ME + '|pro' }); S.paypal.pay('I-LOST'); await W._pendStart(env, 'I-LOST', { provider: 'paypal', email: ME, plan: 'pro' });
  clock.mins(20); await W.reconcilePayments(env); ok((await ent()).plan === 'pro' && (await ent()).subId === 'I-LOST', 'the same at PayPal', await ent());
  await paypal('BILLING.SUBSCRIPTION.CANCELLED', 'I-LOST', 'pro'); const said = [await inForce(), (await ent()).autoRenew]; clock.days(32); ok(said.join() === 'pro,false' && await inForce() === 'free', 'and ending it there ends it here, on the day it is paid to', [said, await inForce()]);
}

section('A pack is worth what was sold, whatever the total says');
{
  const had = async () => +(await W.counter(env, W._creditBuyName(ME), { op: 'get' })).value || 0;
  const paid = async (n, more, meta = {}) => { fresh(); await hook('checkout.session.completed', Object.assign({ id: 'cs_p' + n, payment_status: 'paid', payment_intent: 'pi_p' + n, currency: 'usd', metadata: Object.assign({ kind: 'usage_credit', subject: ME, email: ME }, meta) }, more)); return had(); };
  ok(await paid(1, { amount_total: 1210, total_details: { amount_tax: 210 } }, { usd: '10' }) === 10, 'with tax on it, $10 of usage and not $12.10', await had());
  ok(await paid(2, { amount_total: 1500, currency: 'jpy' }, { usd: '10' }) === 10, 'shown in yen, $10 and not fifteen hundred', await had());
  ok(await paid(6, { amount_total: 1000 }, { usd: '500' }) === 10, 'never more than was paid, whatever is written on it', await had());
  ok(await paid(3, { amount_total: 1210, total_details: { amount_tax: 210 } }) === 10 && await paid(4, { amount_total: 2500 }) === 25, 'one sold before its size was written: what was paid, less its tax', await had());
  ok(await paid(5, { amount_total: 1500, currency: 'jpy' }) === 0 && S.alerts.some(a => /pack_size_unknown/.test(a)), 'and one whose size cannot be known goes to a person, never guessed', S.alerts);
  fresh(); await W._pendStart(env, 'cs_pk', { provider: 'stripe', kind: 'credit', email: ME, subject: ME }); S.sessions.cs_pk = { id: 'cs_pk', status: 'complete', payment_status: 'paid', payment_intent: 'pi_pk', amount_total: 3025, currency: 'usd', metadata: { kind: 'usage_credit', usd: '25', subject: ME, email: ME }, total_details: { amount_tax: 525 } };
  clock.mins(20); await W.reconcilePayments(env); ok(await had() === 25, 'the same when the sweep finds it', await had());
  const p = await (async () => { await W.creditCheckout(post('/k', { usd: 25 }), env); return S.calls[S.calls.length - 1].p; })(); ok(p.get('metadata[usd]') === '25', 'because the size is written on what is sold', [...p]);
}

section('Tax: added everywhere once it is switched on, and nothing pretends when it is not');
{
  fresh(); await buy(); const last = () => S.calls[S.calls.length - 1].p;
  const go = async (what) => { await (what === 'plan' ? W.stripeCheckout(post('/c', { plan: 'elite' }), env) : what === 'new' ? W.stripeCheckout(post('/c', { plan: 'pro' }), env) : W.creditCheckout(post('/k', { usd: 10 }), env)); clock.mins(31); return last(); };
  for (const v of [undefined, '', 'off', 'yes please']) { env.STRIPE_TAX = v; const p = await go('plan'); ok(![...p.keys()].some(k => /tax|customer_update/.test(k)), 'STRIPE_TAX ' + JSON.stringify(v) + ': the checkout as it was', [...p.keys()]); }
  env.STRIPE_TAX = ' On '; let p = await go('plan');
  ok(p.get('automatic_tax[enabled]') === 'true' && p.get('tax_id_collection[enabled]') === 'true' && p.get('customer_update[address]') === 'auto' && p.get('customer') === 'cus_1', 'on: worked out for where they are, with a company’s number, kept on the customer', [...p]);
  store.delete('stripecust:' + ME); p = await go('new'); ok(p.get('automatic_tax[enabled]') === 'true' && !p.has('customer') && !p.has('customer_update[address]'), 'a first purchase, with no customer yet to keep it on', [...p.keys()]);
  p = await go('pack'); ok(p.get('mode') === 'payment' && p.get('automatic_tax[enabled]') === 'true' && !p.has('tax_id_collection[enabled]'), 'a pack of extra usage too', [...p.keys()]);
  fresh(); env.STRIPE_TAX = 'on'; await W.stripeSubscribe(post('/v1/subscribe', { plan: 'elite', payment_method: 'pm_1' }), env); ok(S.calls.find(c => c.method === 'POST' && c.path === 'subscriptions').p.get('automatic_tax[enabled]') === 'true', 'and the card form', 1);
  const row = (e) => { const r = W._readinessReport(e), all = Object.values(r).filter(Array.isArray).flat(); return all.find(c => c && c.id === 'stripeTax'); };
  ok(row({ STRIPE_SECRET_KEY: 'x' }).on === false && /^NO TAX IS ADDED/.test(row({ STRIPE_SECRET_KEY: 'x' }).turnsOn) && row({ STRIPE_SECRET_KEY: 'x', STRIPE_TAX: 'on' }).on === true, 'the owner’s readiness screen says when none is added', row({ STRIPE_SECRET_KEY: 'x' }));
}
if (report() > 0) process.exitCode = 1;
done();
