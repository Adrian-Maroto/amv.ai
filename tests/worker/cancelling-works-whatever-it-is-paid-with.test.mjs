/* CANCELLING WORKS, WHATEVER IT IS PAID WITH (Dec 22).

   "Cancel subscription" opened the payment company's own page. Stripe's does
   not exist until somebody switches it on in the Stripe account, and whoever
   pays through PayPal has none - so the two answers a customer could get were
   "could not open billing" and nothing. Three things were wrong with the money
   too: cancelling at PayPal ended a plan the same minute, weeks before the day
   it was paid to; after a card had failed, "at the end of the period" let Stripe
   go on trying it, so somebody could be charged after they had cancelled; and an
   answer that never came was not told apart from a no.

   Written from the customer's side: what is taken after this, and until when do
   I keep what I paid for? Every call goes to a Stripe and a PayPal that refuse
   what they refuse (tests/lib/stripe.mjs). */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { strictStripe, movableClock } from '../lib/stripe.mjs';

const __dir = dirname(fileURLToPath(import.meta.url)), ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'cancelling.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + `
export { billingCancel, stripeAutoRenew, stripeWebhook, paypalWebhook, setEntitlement, runRenewalSweep, _planOf, _renewalState, _paypalPaidTo, _markPastDue, DB };
export function __setUser(fn){ requireUser = fn; }
export function __setVerify(a, b){ verifyStripeSignature = a; verifyPaypalWebhook = b; }
`);
const W = await import(harness + '?t=' + Date.now());
W.__setVerify(async () => true, async () => true);
const clock = movableClock('2026-12-05T12:00:00Z'), ME = 'a@x.com', DAY = 86400000;
const audits = []; console.log = (...a) => { const m = /^AUDIT (.*)$/.exec(a.join(' ')); if (m) audits.push(JSON.parse(m[1])); };

let store, env, S, evt;
function fresh(at = '2026-12-05T12:00:00Z') {
  clock.at(at); store = new Map([['custemail:cus_1', ME], ['stripecust:' + ME, 'cus_1']]); S = strictStripe(); evt = 0; audits.length = 0; globalThis.fetch = S.fetch; S.paypal.subs = {};
  W.__setUser(async () => ({ email: ME, plan: 'pro', billingSubject: ME }));
  env = { JWT_SECRET: 'x'.repeat(40), STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'w', APP_URL: 'https://amv.test', STRIPE_PRICE_PRO: 'price_pro', STRIPE_PRICE_PRO_YEAR: 'price_pro_y', PAYPAL_CLIENT_ID: 'pc', PAYPAL_SECRET: 'ps', PAYPAL_PLAN_PRO: 'P-PRO',
    AMV_KV: { get: async k => store.has(k) ? store.get(k) : null, put: async (k, v) => { store.set(k, String(v)); }, delete: async k => { store.delete(k); }, list: async ({ prefix } = {}) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix || '')).map(name => ({ name })), list_complete: true }) } };
}
const post = (body) => new Request('https://x/v1/billing/cancel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
const cancel = async () => { const r = await W.billingCancel(post(), env); return { status: r.status, d: await r.json() }; };
const ent = () => W.DB.get(env, 'ent', ME), inForce = async () => W._planOf(await ent()), day = (t) => new Date(t).toISOString().slice(0, 10);
const hook = async (type, object) => (await W.stripeWebhook(new Request('https://x/', { method: 'POST', headers: { 'Stripe-Signature': 's' }, body: JSON.stringify({ id: 'evt_' + (++evt), type, created: Math.floor(Date.now() / 1000), data: { object } }) }), env, { waitUntil() {} })).status;
const pp = async (event_type, resource, at) => (await W.paypalWebhook(new Request('https://x/', { method: 'POST', body: JSON.stringify({ id: 'pp_' + (++evt), event_type, create_time: at || new Date().toISOString(), resource }) }), env, { waitUntil() {} })).status;
async function buyStripe(more) { const s = S.subscribe(Object.assign({ id: 'sub_1' }, more)); await hook('checkout.session.completed', { id: 'cs_1', payment_status: 'paid', customer: 'cus_1', subscription: s.id, metadata: { email: ME, plan: 'pro' }, amount_total: s.minor, currency: 'usd' }); await hook('customer.subscription.updated', S.sub(s)); return s; }
/* A PayPal plan as PayPal keeps it: paid today, the next payment a month on. */
async function buyPaypal(id = 'I-1') { const now = new Date(), next = new Date(now); next.setUTCMonth(next.getUTCMonth() + 1); const sub = S.paypal.subs[id] = { id, status: 'ACTIVE', plan_id: 'P-PRO', custom_id: ME + '|pro', billing_info: { next_billing_time: next.toISOString(), last_payment: { time: now.toISOString() } } }; await pp('BILLING.SUBSCRIPTION.ACTIVATED', JSON.parse(JSON.stringify(sub))); return sub; }

section('Stripe: one press, nothing more is charged, and it goes on to its day');
{
  fresh(); const s = await buyStripe(), r = await cancel();
  ok(r.status === 200 && r.d.ok && !r.d.ended && r.d.renewal.autoRenew === false && day(r.d.renewal.renewsAt) === '2027-01-05' && r.d.renewal.manageable, 'it says the day', r.d);
  ok(s.off === true && s.status === 'active' && !S.calls.some(c => /portal/.test(c.path)), 'Stripe has it as ending then, and no page of Stripe’s was needed', s);
  ok(await inForce() === 'pro' && (await ent()).autoRenew === false, 'still Pro today', await ent());
  const again = await cancel(); ok(again.d.ok && !again.d.ended && again.d.renewal.autoRenew === false && day(again.d.renewal.renewsAt) === '2027-01-05' && s.off === true && s.status === 'active', 'pressed again: the same day', again.d);
  s.off = false; const back = await cancel(); ok(back.d.renewal.autoRenew === false && s.off === true, 'started again on Stripe’s own page, and AMV never heard: Cancel still stops it', [back.d, s.off]);
  await W.stripeAutoRenew(post({ on: true }), env); ok(s.off === false && (await ent()).autoRenew === true, 'and until then it can be undone', s.off);
  await cancel(); clock.at('2027-01-05T12:00:01Z'); s.status = 'canceled'; await hook('customer.subscription.deleted', S.sub(s)); ok(await inForce() === 'free' && S.cash === 1500, 'on the day it is Free, and one month was paid for', [await inForce(), S.cash]);
  ok(audits.some(a => a.event === 'plan_cancelled' && a.by === 'stripe'), 'it is written down', audits.map(a => a.event).slice(-6));
}

section('After a card has failed, cancelling is not "at the end of the period"');
{
  fresh(); const s = await buyStripe(); clock.at('2027-01-05T12:00:00Z'); s.status = 'past_due'; await W._markPastDue(env, ME, { provider: 'stripe', sub: 'sub_1' });
  const r = await cancel(); ok(r.d.ok && r.d.ended === true && r.d.renewal === null && s.status === 'canceled', 'it ends now, so the card is not tried again', [r.d, s.status]);
  ok(await inForce() === 'free' && !(await ent()).pastDueSince, 'and the account is Free, with nothing owed on the screen', await ent());
  fresh(); const t = await buyStripe(); t.status = 'past_due'; await W._markPastDue(env, ME, { provider: 'stripe', sub: 'sub_1' }); const off = await (await W.stripeAutoRenew(post({ on: false }), env)).json();
  ok(off.ended === true && t.status === 'canceled', 'turning auto-renew off is the same thing, and does the same', off);
}

section('Stripe did not answer: what happened is found out, never assumed');
{
  const lose = async (when) => { fresh(); const s = await buyStripe(); S.lose = (m, p) => m === 'POST' && /^subscriptions/.test(p) ? when : ''; const r = await cancel(); return { r, s, e: await ent() }; };
  const after = await lose('after'); ok(after.r.d.ok && after.s.off && after.e.autoRenew === false, 'Stripe had done it: it says so', after.r.d);
  const before = await lose('before'); ok(before.r.status === 502 && before.r.d.code === 'stripe_error' && !before.s.off && before.e.autoRenew !== false, 'Stripe had not: it says so, and nothing is recorded', before.r.d);
  fresh(); const s = await buyStripe(); let dead = false; S.lose = (m, p) => { if (m === 'POST' && /^subscriptions/.test(p)) dead = true; return dead ? 'after' : ''; }; const r = await cancel();
  ok(r.status === 504 && r.d.code === 'unknown' && (await ent()).autoRenew !== false && s.off, 'nobody can say: neither yes nor no', r.d);
  fresh(); await buyStripe(); S.fail = () => 500; const down = await cancel(); ok(down.status === 502 && /nothing was changed/.test(down.d.error), 'not reachable at all: nothing was changed', down.d);
}

section('PayPal: told to stop, and the plan goes on to the day it is paid to');
{
  fresh(); await buyPaypal(); const had = await ent(); ok(had.autoRenew === true && day(had.renewsAt) === '2027-01-05' && W._renewalState(had).manageable === false, 'the screen knows the day, and offers no switch PayPal does not have', W._renewalState(had));
  clock.days(3); const r = await cancel(); ok(r.d.ok && !r.d.ended && day(r.d.renewal.renewsAt) === '2027-01-05' && S.paypal.ended.join() === 'I-1' && S.paypal.subs['I-1'].status === 'CANCELLED', 'cancelled there, kept here until January 5', r.d);
  await pp('BILLING.SUBSCRIPTION.CANCELLED', { id: 'I-1', custom_id: ME + '|pro', status: 'CANCELLED', billing_info: { last_payment: { time: '2026-12-05T12:00:00Z' } } }); ok(await inForce() === 'pro' && day((await ent()).renewsAt) === '2027-01-05', 'PayPal’s own message about it changes nothing', await ent());
  await pp('PAYMENT.SALE.COMPLETED', { id: 'S-1', billing_agreement_id: 'I-1', custom_id: ME + '|pro' }, '2026-12-05T12:00:01Z'); ok((await ent()).autoRenew === false && day((await ent()).renewsAt) === '2027-01-05', 'nor does an old message about a payment bring it back', await ent());
  clock.at('2027-01-05T11:59:00Z'); const eve = await inForce(); clock.at('2027-01-05T12:00:00Z'); ok(eve === 'pro' && await inForce() === 'free', 'Pro to the last minute, Free on the day, whether or not anything runs', [eve, await inForce()]);
  await W.runRenewalSweep(env); const e = await ent(); ok(e.plan === 'free' && !e.pastDueSince && e.renewsAt === undefined && e.autoRenew === undefined, 'the daily check tidies it up, and never calls it a payment that failed', e);
}

section('Cancelled on PayPal’s own site');
{
  fresh(); await buyPaypal(); clock.days(10); delete S.paypal.subs['I-1'].billing_info.next_billing_time; await pp('BILLING.SUBSCRIPTION.CANCELLED', { id: 'I-1', custom_id: ME + '|pro', status: 'CANCELLED', billing_info: { last_payment: { time: '2026-12-05T12:00:00Z' } } });
  ok(await inForce() === 'pro' && (await ent()).autoRenew === false && day((await ent()).renewsAt) === '2027-01-05', 'three weeks are paid for, and three weeks are left', await ent());
  const r = await cancel(); ok(r.d.already && day(r.d.renewal.renewsAt) === '2027-01-05', 'pressing Cancel here afterwards says the same day', r.d);
  fresh('2027-01-31T09:00:00Z'); await buyPaypal('I-2'); const jan = await ent(); ok(W._paypalPaidTo({ billing_info: { last_payment: { time: '2027-01-31T09:00:00Z' } } }, null) === Date.parse('2027-02-28T09:00:00Z'), 'paid on the 31st: a month is to the 28th', jan.renewsAt);
  ok(W._paypalPaidTo(null, null) === 0 && W._paypalPaidTo({ billing_info: {} }, { renewedAt: Date.parse('2026-12-05T00:00:00Z') }) === Date.parse('2027-01-05T00:00:00Z'), 'and with nothing from PayPal, a month from the last payment AMV saw', 1);
}

section('PayPal, when the last payment failed or PayPal cannot be asked');
{
  fresh(); await buyPaypal(); clock.at('2027-01-06T12:00:00Z'); await W._markPastDue(env, ME, { provider: 'paypal', sub: 'I-1' }); const r = await cancel();
  ok(r.d.ok && r.d.ended && await inForce() === 'free' && S.paypal.ended.join() === 'I-1', 'nothing is paid for, so it ends now and PayPal stops trying', r.d);
  fresh(); await buyPaypal(); S.paypal.token = false; const out = await cancel(); ok(out.status === 502 && out.d.code === 'unreachable' && /nothing was changed/.test(out.d.error) && await inForce() === 'pro' && (await ent()).autoRenew === true, 'not reachable: nothing was changed, and it says so', out.d);
  fresh(); await buyPaypal(); S.paypal.cancel = 500; const no = await cancel(); ok(no.status === 502 && no.d.code === 'not_cancelled' && (await ent()).autoRenew === true, 'PayPal refused: it says it is still being paid', no.d);
  fresh(); await buyPaypal(); S.paypal.lose = 'after'; const lost = await cancel(); ok(lost.d.ok && (await ent()).autoRenew === false, 'done, but the answer was lost: read back, and it says done', lost.d);
  fresh(); await buyPaypal(); S.paypal.lose = 'before'; const never = await cancel(); ok(never.d.code === 'not_cancelled' && (await ent()).autoRenew === true, 'never got there: read back, and it says so', never.d);
}

section('Buying again is not ended by the old plan’s day');
{
  fresh(); await buyPaypal('I-1'); await cancel(); clock.days(5); await buyPaypal('I-2'); const e = await ent();
  ok(e.subId === 'I-2' && e.autoRenew === true && day(e.renewsAt) === '2027-01-10', 'with PayPal again: its own day, and it renews', e);
  clock.at('2027-01-06T12:00:00Z'); ok(await inForce() === 'pro', 'the first plan’s day passes and nothing happens', await inForce());
  await pp('BILLING.SUBSCRIPTION.CANCELLED', { id: 'I-1', custom_id: ME + '|pro' }); ok(await inForce() === 'pro' && (await ent()).autoRenew === true, 'nor does a late word about the first one', await ent());
  fresh(); await buyPaypal('I-1'); await cancel(); clock.days(5); await buyStripe(); clock.at('2027-01-06T12:00:00Z'); ok(await inForce() === 'pro' && (await ent()).lastEventSrc === 'stripe', 'with a card instead: the same', await ent());
}

section('Only whoever pays, and only what they pay for');
{
  fresh(); const none = await cancel(); ok(none.status === 404 && none.d.code === 'no_plan', 'nothing to cancel', none.d);
  await W.setEntitlement(env, ME, 'pro', { source: 'admin' }); const given = await cancel(); ok(given.status === 409 && given.d.code === 'not_here' && await inForce() === 'pro', 'a plan somebody was given is not a subscription', given.d);
  fresh(); await buyPaypal(); S.paypal.subs['I-1'].custom_id = 'somebody@else.com|pro'; const theirs = await cancel(); ok(theirs.status === 403 && !S.paypal.ended.length && await inForce() === 'pro', 'a PayPal subscription that is somebody else’s is not touched', theirs.d);
  fresh(); const s = await buyStripe(); s.customer = 'cus_other'; const cus = await cancel(); ok(cus.status === 403 && !s.off && !S.calls.some(c => c.method !== 'GET'), 'nor one at Stripe', cus.d);
  fresh(); await buyStripe(); env.STRIPE_SECRET_KEY = ''; const off = await cancel(); ok(off.status === 503 && off.d.code === 'needs_service', 'without the key it says payments are not connected', off.d);
  W.__setUser(async () => null); ok((await cancel()).status === 401, 'and nobody signed out can', 1);
  fresh(); ok(S.unpinned.length === 0, 'every call to Stripe names its version', S.unpinned);
}

report('cancelling works, whatever it is paid with');
done();
