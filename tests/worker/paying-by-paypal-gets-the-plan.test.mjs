/* SOMEBODY PAID BY PAYPAL EVERY MONTH AND STAYED ON THE FREE PLAN.

   The subscribe route created a real recurring subscription at PayPal. The
   webhook verified the signature properly, handled refunds, cancellations and
   failed payments correctly - and on the one event that means "they have paid
   and it is live", called a helper that returns immediately for anybody who is
   not already past due. Which is every new subscriber.

   The only setEntitlement anywhere on the PayPal path set the plan to 'free',
   on cancellation. custom_id had carried the tier since the day it was written
   and the handler destructured it away: `const [email] = custom.split('|')`.

   So: money in, monthly, forever. Nothing out. No error, no log, no alert. The
   customer sees the free plan and concludes the product is broken, and they are
   right - it took their money.

   Nothing caught it because nothing here was ever tested, and because every
   part of it looks correct on its own. The signature check is real. The refund
   path is real. The failure path is real. Only the success path was missing,
   and a success path that does nothing is invisible from every direction except
   the customer's.

   These cases are written from the customer's side: after this sequence of real
   PayPal events, what plan does the account actually have?

   "Real" was not true until Dec 22. Every message here was typed by hand with the
   customer's name on it, and PayPal puts that on a subscription and not on a
   payment - so this passed while the second month of every subscription went
   unheard. They are now sent by a PayPal that keeps books and says what PayPal
   says (tests/lib/paypal.mjs). */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';
import { strictPaypal } from '../lib/paypal.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
const src = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'paypal.harness.mjs');
writeFileSync(harness, src + '\nexport { DB, _paypalTierOf, setEntitlement };\n');
const W = await import(harness + '?t=' + Date.now());
const worker = W.default;

const USER = 'paypaluser@example.com';
const PLAN_PRO = 'P-PRO-123';
const PLAN_ELITE = 'P-ELITE-456';

/* Every call to PayPal, the signature check among them, goes to the stand-in; a
   separate case makes it say the signature is not PayPal's. */
let P = strictPaypal();
const alerts = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  const u = new URL(String(url && url.url ? url.url : url));
  if (/paypal/.test(u.host)) return P.fetch(u, opts);
  if (/hooks\./i.test(u.host)) alerts.push(String((opts && opts.body) || ''));
  return new Response('{}', { status: 200 });
};

function mkEnv() {
  const m = new Map(); alerts.length = 0; P = strictPaypal();
  return {
    AMV_KV: {
      _map: m,
      async get(k) { return m.has(k) ? m.get(k) : null; },
      async put(k, v) { m.set(k, v); },
      async delete(k) { m.delete(k); },
      async list({ prefix, limit } = {}) {
        const keys = [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name }));
        return { keys: limit ? keys.slice(0, limit) : keys, list_complete: true };
      },
    },
    AMV_COUNTER: withAuthOps({ idFromName: (n) => n, get: () => ({ async fetch() { return new Response(JSON.stringify({ allowed: true, value: 0 })); } }) }),
    JWT_SECRET: 'j', ADMIN_TOKEN: 'a', APP_URL: 'https://amv.test',
    PAYPAL_CLIENT_ID: 'cid', PAYPAL_SECRET: 'sec', PAYPAL_WEBHOOK_ID: 'wh',
    PAYPAL_PLAN_PRO: PLAN_PRO, PAYPAL_PLAN_ELITE: PLAN_ELITE,
    ALERT_WEBHOOK: 'https://hooks.example/alert',
  };
}
const ctx = { waitUntil(p) { this._p = this._p || []; if (p) this._p.push(Promise.resolve(p).catch(() => {})); },
              passThroughOnException() {}, async settle() { await Promise.all(this._p || []); } };

/* A real PayPal webhook delivery. */
async function hook(env, event_type, resource) {
  const r = await worker.fetch(new Request('https://api.amv.test/v1/paypal/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '80.80.80.80',
               'paypal-transmission-id': 't1', 'paypal-transmission-time': new Date().toISOString(),
               'paypal-cert-url': 'https://api.paypal.com/cert', 'paypal-auth-algo': 'SHA256withRSA',
               'paypal-transmission-sig': 'sig' },
    body: JSON.stringify({ event_type, resource }),
  }), env, ctx);
  await ctx.settle();
  return r;
}
const planOf = async (env) => ((await W.DB.get(env, 'ent', USER)) || {}).plan || 'free';
const entOf = async (env) => (await W.DB.get(env, 'ent', USER)) || null;

/* Agreed to at PayPal, and the first payment taken. */
const subscribe = (id, plan_id, claim) => { const s = P.subscribe({ id, plan_id, custom_id: USER + '|' + claim }); P.pay(id); return s; };

section('Subscribing and paying gets the plan that was paid for');
{
  /* The assertion the whole file exists for. Before the fix this returned
     'free' - after a real, verified, activated, paid subscription. */
  const env = mkEnv();
  ok((await planOf(env)) === 'free', 'they start on free', await planOf(env));

  await hook(env, 'BILLING.SUBSCRIPTION.ACTIVATED', subscribe('I-SUB1', PLAN_PRO, 'pro'));

  ok((await planOf(env)) === 'pro', 'agreed to and paid for: they are on Pro', await planOf(env));
  const ent = await entOf(env);
  ok(ent.source === 'paypal', 'recorded as a PayPal subscription', ent.source);
  ok(!ent.pastDueSince, 'and not past due', ent.pastDueSince);
}

section('The tier comes from what PayPal is really billing');
{
  /* custom_id round-trips through the client. The plan id is what the money is
     actually against, so where they disagree the charge wins - otherwise a
     tampered checkout claims Ultra and pays for Pro. */
  const env = mkEnv();
  await hook(env, 'BILLING.SUBSCRIPTION.ACTIVATED', subscribe('I-SUB2', PLAN_PRO, 'ultra'));
  ok((await planOf(env)) === 'pro',
     'a claim of Ultra against a Pro billing plan grants Pro', await planOf(env));
}

section('And falls back to the tier they chose when AMV does not know the plan id');
{
  const env = mkEnv(); subscribe('I-S1', 'P-RETIRED', 'elite');
  await hook(env, 'PAYMENT.SALE.COMPLETED', P.pay('I-S1'));
  ok((await planOf(env)) === 'elite', 'the tier they subscribed to is honoured', await planOf(env));
}

section('A tier nobody recognises is never guessed');
{
  /* Guessing high gives product away; guessing low shortchanges somebody who
     paid. Both are worse than saying so and fetching a human. */
  const env = mkEnv();
  await hook(env, 'BILLING.SUBSCRIPTION.ACTIVATED', subscribe('I-SUB3', 'P-SOMETHING-ELSE', ''));
  ok((await planOf(env)) === 'free', 'nothing is granted on a guess', await planOf(env));
  ok(alerts.some(a => /PAID and has NOT been granted/i.test(a)),
     'and somebody is told a customer has paid and received nothing', alerts.length);
}

section('Every renewal keeps the subscription alive');
{
  /* The renewal sweep revokes a plan that stops looking paid-for. A renewal
     that does not move renewedAt would have the sweep cancel a subscription
     the customer is still being charged for. */
  const env = mkEnv();
  await hook(env, 'BILLING.SUBSCRIPTION.ACTIVATED', subscribe('I-SUB4', PLAN_PRO, 'pro'));

  const ent = await entOf(env);
  ent.renewedAt = Date.now() - 40 * 86400000;        // a month and a half ago
  await W.DB.put(env, 'ent', USER, ent);

  const sale = P.pay('I-SUB4');
  ok(!('custom_id' in sale) && !('custom' in sale) && sale.billing_agreement_id === 'I-SUB4', 'the payment names the subscription and not the customer', sale);
  await hook(env, 'PAYMENT.SALE.COMPLETED', sale);
  const after = await entOf(env);
  ok(after.plan === 'pro', 'they are still on Pro', after.plan);
  ok(Date.now() - after.renewedAt < 60000,
     'and the renewal is recorded as just now, so nothing revokes a live subscription',
     Math.round((Date.now() - after.renewedAt) / 1000) + 's ago');
}

section('A failed payment does not buy another month');
{
  const env = mkEnv(), s = subscribe('I-SUB5', PLAN_PRO, 'pro');
  await hook(env, 'BILLING.SUBSCRIPTION.ACTIVATED', s);
  await hook(env, 'BILLING.SUBSCRIPTION.PAYMENT.FAILED', s);
  const ent = await entOf(env);
  ok(!!ent.pastDueSince, 'the account is marked past due', !!ent.pastDueSince);
}

section('And paying again clears it');
{
  const env = mkEnv(), s = subscribe('I-SUB6', PLAN_PRO, 'pro');
  await hook(env, 'BILLING.SUBSCRIPTION.ACTIVATED', s);
  await hook(env, 'BILLING.SUBSCRIPTION.PAYMENT.FAILED', s);
  ok(!!(await entOf(env)).pastDueSince, 'past due first', true);

  await hook(env, 'PAYMENT.SALE.COMPLETED', P.pay('I-SUB6'));
  const ent = await entOf(env);
  ok(!ent.pastDueSince, 'and recovered once they pay', ent.pastDueSince);
  ok(ent.plan === 'pro', 'still on their plan throughout', ent.plan);
}

section('Cancelling still ends it - on the day it is paid to (Dec 22)');
{
  const env = mkEnv(), s = subscribe('I-SUB7', PLAN_ELITE, 'elite');
  await hook(env, 'BILLING.SUBSCRIPTION.ACTIVATED', s);
  ok((await planOf(env)) === 'elite', 'on Elite', await planOf(env));
  s.status = 'CANCELLED'; delete s.billing_info.next_billing_time;
  await hook(env, 'BILLING.SUBSCRIPTION.CANCELLED', s);
  /* It used to be gone the same minute, with weeks paid for. The day itself is
     in cancelling-works-whatever-it-is-paid-with. */
  const kept = await W.DB.get(env, 'ent', USER);
  ok(kept.plan === 'elite' && kept.autoRenew === false && kept.renewsAt > Date.now() + 26 * 86400000 && kept.renewsAt < Date.now() + 32 * 86400000, 'nothing more is taken, and what was paid for goes on to its day', kept);
}

section('A refund takes the plan back too');
{
  const env = mkEnv(), s = P.subscribe({ id: 'I-SUB8', plan_id: PLAN_PRO, custom_id: USER + '|pro' }), sale = P.pay('I-SUB8');
  await hook(env, 'BILLING.SUBSCRIPTION.ACTIVATED', s);
  await hook(env, 'PAYMENT.SALE.REFUNDED', P.refund(sale));
  ok((await planOf(env)) === 'free', 'a refunded payment does not keep the plan', await planOf(env));
}

section('And none of this can be done by forging the webhook');
{
  /* The grant is new, so the thing that stops anybody granting themselves a
     plan by POSTing JSON has to be re-checked against it. */
  const env = mkEnv();
  const s = subscribe('I-FAKE', PLAN_PRO, 'ultra'); P.signed = false;
  const r = await hook(env, 'BILLING.SUBSCRIPTION.ACTIVATED', s);
  ok(r.status === 400, 'an unverified delivery is refused', r.status);
  ok((await planOf(env)) === 'free', 'and grants nothing', await planOf(env));
}

section('The tier mapping itself');
{
  const env = mkEnv();
  ok(W._paypalTierOf(env, PLAN_PRO, null) === 'pro', 'a configured plan id maps to its tier', true);
  ok(W._paypalTierOf(env, null, 'elite') === 'elite', 'a known claimed tier is accepted', true);
  ok(W._paypalTierOf(env, null, 'owner') === null, 'an invented tier is not', W._paypalTierOf(env, null, 'owner'));
  ok(W._paypalTierOf(env, null, null) === null, 'and nothing at all maps to nothing', true);
  /* Unconfigured tiers must not collide into a match - the mapping is built
     from env values that may be undefined. */
  ok(W._paypalTierOf(env, undefined, null) === null, 'an absent plan id does not match an unset secret', true);
  ok(W._paypalTierOf(env, 'P-ULTRA-NOT-SET', null) === null, 'nor does an id for a tier with no secret set', true);
}

section('A redelivered event is not processed a second time');
{
  /* PayPal redelivers until it gets a 200. Stripe's handler has claimed the
     event id since the day it was written; this one processed every redelivery
     again. Most of the handlers happen to be idempotent, but "happens to be" is
     not a guarantee, and the two money paths should not have different ones.

     Observed by changing the record between the two deliveries: if the second
     delivery is processed, it grants the plan again and the change is gone. */
  const env = mkEnv();
  const withId = async (id, event_type, resource) => {
    const r = await worker.fetch(new Request('https://api.amv.test/v1/paypal/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '80.80.80.81',
                 'paypal-transmission-id': 't1', 'paypal-transmission-time': new Date().toISOString(),
                 'paypal-cert-url': 'https://api.paypal.com/cert', 'paypal-auth-algo': 'SHA256withRSA',
                 'paypal-transmission-sig': 'sig' },
      body: JSON.stringify({ id, event_type, resource, create_time: new Date().toISOString() }),
    }), env, ctx);
    await ctx.settle();
    return r;
  };

  const res = subscribe('I-SUB-REPLAY', PLAN_PRO, 'pro');
  const first = await withId('WH-REPLAY-1', 'BILLING.SUBSCRIPTION.ACTIVATED', res);
  ok(first.status === 200, 'the first delivery is accepted', first.status);
  ok(await planOf(env) === 'pro', 'and grants the plan', await planOf(env));

  /* Somebody cancels, or an operator corrects the account by hand. */
  await W.setEntitlement(env, USER, 'free', { source: 'admin' });
  ok(await planOf(env) === 'free', 'the account is changed afterwards', await planOf(env));

  const again = await withId('WH-REPLAY-1', 'BILLING.SUBSCRIPTION.ACTIVATED', res);
  ok(again.status === 200, 'the redelivery is still answered 200, so PayPal stops retrying', again.status);
  ok(await planOf(env) === 'free',
     'but it did not run again and put the plan back', await planOf(env));

  /* A DIFFERENT event still works, or the guard would be a wall. */
  const other = await withId('WH-REPLAY-2', 'BILLING.SUBSCRIPTION.ACTIVATED', res);
  ok(other.status === 200 && await planOf(env) === 'pro',
     'a genuinely new event is processed normally', await planOf(env));
}

globalThis.fetch = realFetch;
if (report('paying-by-paypal-gets-the-plan') > 0) process.exitCode = 1;
done();
