/* DISPUTES AND REFUNDS SETTLE ON STRIPE'S OWN RECORDS (Build 23 audit
   B23-25, B23-26, B23-27, B23-29; owner-approved, test mode).

   B23-25 (P1): a Dispute names a charge, never a customer, and its metadata
          is not AMV's - so a chargeback on a subscription found nobody and
          changed nothing. Now: charge -> customer -> account. Nobody to match:
          recorded for review and the operator alerted. Stripe unreachable: a
          500, so Stripe delivers again.
   B23-26 (P1): nothing handled a dispute closing. Won: the plan comes back if
          Stripe still bills a live subscription for it. Lost: it stays off.
   B23-27 (P1): any refund set the plan to free. Only a full refund does now,
          on the charge's cumulative total, and it is counted once even though
          Stripe sends two events for it.
   B23-29: two conflicting events stamped the same second ended however they
          arrived. Now Stripe's present state decides, in either order. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { codeOnly } from '../lib/source.mjs';
import { withAuthOnly } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
const src = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'disputes.harness.mjs');
writeFileSync(harness, src + '\nexport { DB, setEntitlement };\n');
const W = await import(harness + '?t=' + Date.now());
const worker = W.default;

const SECRET = 'whsec_test_secret_value';

function mkEnv() {
  const m = new Map(); const vals = new Map();
  return {
    JWT_SECRET: 'j', ADMIN_TOKEN: 'admintok', APP_URL: 'https://amv.test',
    STRIPE_SECRET_KEY: 'sk_test', STRIPE_WEBHOOK_SECRET: SECRET,
    STRIPE_PRICE_PRO: 'price_pro', STRIPE_PRICE_ELITE: 'price_elite', ALERT_WEBHOOK: 'https://alerts.test/hook',
    AMV_KV: {
      _map: m,
      async get(k) { return m.has(k) ? m.get(k) : null; },
      async put(k, v) { m.set(k, v); },
      async delete(k) { m.delete(k); },
      async list({ prefix, limit, cursor } = {}) {
        const all = [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name }));
        const from = cursor ? +cursor : 0;
        const page = all.slice(from, from + (limit || 1000));
        return { keys: page, list_complete: from + page.length >= all.length, cursor: String(from + page.length) };
      },
    },
    AMV_COUNTER: withAuthOnly({
      idFromName: (n) => n,
      get: (n) => ({ async fetch(_u, init) {
        const b = JSON.parse(init.body); const cur = vals.get(n) || 0;
        if (b.op === 'claim') {
          if (vals.has('c:' + n)) return new Response(JSON.stringify({ claimed: false }));
          vals.set('c:' + n, 1); return new Response(JSON.stringify({ claimed: true }));
        }
        if (b.op === 'release') { vals.delete('c:' + n); return new Response(JSON.stringify({ ok: true })); }
        if (b.op === 'incr') { vals.set(n, cur + (b.amount || 0)); return new Response(JSON.stringify({ value: vals.get(n) })); }
        return new Response(JSON.stringify({ allowed: true, value: cur }));
      } }),
    }),
  };
}

const ctx = { waitUntil(p) { this._p = this._p || []; if (p) this._p.push(Promise.resolve(p).catch(() => {})); },
              passThroughOnException() {}, async settle() { await Promise.all(this._p || []); } };

async function sign(payload, t) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(SECRET),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${payload}`));
  return Array.from(new Uint8Array(mac)).map(b => b.toString(16).padStart(2, '0')).join('');
}

/* A real signed Stripe event, so this exercises the whole path rather than the
   handler in isolation. */

/* A Stripe that answers from its own records: one customer, charges, an
   invoice per charge, subscriptions. */
let STRIPE = {}, DOWN = false;
const logs = []; const realLog = console.log;
console.log = (...a) => { logs.push(a.join(' ')); };
globalThis.fetch = async (url, opts) => {
  const u = String(url && url.url ? url.url : url);
  if (u.startsWith('https://alerts.test')) { logs.push('ALERT ' + String(opts && opts.body)); return new Response('{}', { status: 200 }); }
  const m = u.match(/^https:\/\/api\.stripe\.com\/v1\/(charges|invoices|subscriptions|customers)\/([^?]+)/);
  if (m) {
    if (DOWN) return new Response('{"error":{"message":"down"}}', { status: 503 });
    const rec = (STRIPE[m[1]] || {})[decodeURIComponent(m[2])];
    return rec ? new Response(JSON.stringify(rec), { status: 200 }) : new Response('{"error":{"message":"No such"}}', { status: 404 });
  }
  return new Response('{}', { status: 200 });
};
const ME = 'buyer@x.com';
async function sendAt(env, type, object, created) {
  const body = JSON.stringify({ id: 'evt_' + Math.random().toString(36).slice(2), type, created, data: { object } });
  const t = Math.floor(Date.now() / 1000), sig = await sign(body, t);
  const r = await worker.fetch(new Request('https://api.amv.test/v1/stripe/webhook', { method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Stripe-Signature': `t=${t},v1=${sig}` }, body }), env, ctx);
  await ctx.settle(); return r.status;
}
const plan = async (env) => ((await W.DB.get(env, 'ent', ME)) || {}).plan;
const abuse = async (env) => (await W.DB.get(env, 'abuse', ME)) || {};
/* A paying Pro subscriber on sub_1, bound to cus_1, with one $15 charge. */
async function subscriber() {
  const env = mkEnv();
  await env.AMV_KV.put('custemail:cus_1', ME); await env.AMV_KV.put('stripecust:' + ME, 'cus_1');
  STRIPE = {
    charges: { ch_1: { id: 'ch_1', object: 'charge', customer: 'cus_1', invoice: 'in_1', amount: 1500, amount_refunded: 0, refunded: false, currency: 'usd', payment_intent: 'pi_1', metadata: {} },
               ch_x: { id: 'ch_x', object: 'charge', customer: 'cus_unknown', invoice: null, amount: 900, amount_refunded: 0, refunded: false, currency: 'usd', payment_intent: 'pi_x', metadata: {} } },
    invoices: { in_1: { id: 'in_1', subscription: 'sub_1' } },
    subscriptions: { sub_1: { id: 'sub_1', status: 'active', customer: 'cus_1', items: { data: [{ price: { id: 'price_pro' } }] } } },
    customers: { cus_unknown: { id: 'cus_unknown', metadata: {} } },
  };
  await sendAt(env, 'customer.subscription.updated', STRIPE.subscriptions.sub_1, Math.floor(Date.now() / 1000) - 100);
  return env;
}
const now = () => Math.floor(Date.now() / 1000);
const dispute = (extra) => Object.assign({ id: 'dp_1', object: 'dispute', charge: 'ch_1', payment_intent: 'pi_1', amount: 1500, currency: 'usd', metadata: {} }, extra || {});

section('B23-25: a chargeback is matched through the charge it names');
{
  const env = await subscriber();
  ok(await plan(env) === 'pro', 'the subscriber starts on Pro', await plan(env));
  const st = await sendAt(env, 'charge.dispute.created', dispute(), now());
  ok(st === 200 && await plan(env) === 'free', 'a dispute with no customer and no metadata still ends the plan', { st, plan: await plan(env) });
  ok((await abuse(env)).disputes === 1, 'and is recorded against the right account, once', await abuse(env));
}
{
  const env = await subscriber(); logs.length = 0;
  await sendAt(env, 'charge.dispute.created', dispute({ id: 'dp_x', charge: 'ch_x', payment_intent: 'pi_x' }), now());
  ok(await plan(env) === 'pro', 'a dispute on somebody else’s charge leaves this account alone', await plan(env));
  ok(logs.some(l => /payment_review/.test(l) && /dispute_owner_unknown/.test(l)) && logs.some(l => /^ALERT /.test(l)), 'one nobody can be matched to is recorded for review and the operator alerted', logs.filter(l => /payment_review|ALERT/.test(l)).slice(0, 2));
}
{
  const env = await subscriber(); DOWN = true;
  const st = await sendAt(env, 'charge.dispute.created', dispute({ id: 'dp_2' }), now()); DOWN = false;
  ok(st === 500 && await plan(env) === 'pro', 'Stripe unreachable: 500, so Stripe delivers it again - not read as nobody to act on', { st, plan: await plan(env) });
}

section('B23-26: how a dispute ends is applied from Stripe’s present state');
{
  const env = await subscriber();
  await sendAt(env, 'charge.dispute.created', dispute(), now() - 50);
  await sendAt(env, 'charge.dispute.closed', dispute({ status: 'won' }), now());
  ok(await plan(env) === 'pro', 'won, with the subscription still live at Stripe: Pro is back', await plan(env));
}
{
  const env = await subscriber();
  await sendAt(env, 'charge.dispute.created', dispute(), now() - 50);
  STRIPE.subscriptions.sub_1.status = 'canceled';
  await sendAt(env, 'charge.dispute.closed', dispute({ status: 'won' }), now());
  ok(await plan(env) === 'free', 'won, but nothing live is billed any more: it stays free', await plan(env));
}
{
  const env = await subscriber(); logs.length = 0;
  await sendAt(env, 'charge.dispute.created', dispute(), now() - 50);
  await sendAt(env, 'charge.dispute.closed', dispute({ status: 'lost' }), now());
  ok(await plan(env) === 'free' && logs.some(l => /dispute_closed/.test(l) && /lost/.test(l)), 'lost: the plan stays off, and the outcome is recorded', await plan(env));
}

section('B23-27: only a full refund ends the plan, and it counts once');
{
  const env = await subscriber();
  await sendAt(env, 'charge.refunded', Object.assign({}, STRIPE.charges.ch_1, { amount_refunded: 500 }), now());
  ok(await plan(env) === 'pro' && !(await abuse(env)).refunds, 'a $5 goodwill refund on a $15 month keeps Pro and records no refund against them', { plan: await plan(env), abuse: await abuse(env) });
  STRIPE.charges.ch_1.amount_refunded = 1500; STRIPE.charges.ch_1.refunded = true;
  await sendAt(env, 'charge.refunded', STRIPE.charges.ch_1, now() + 1);
  await sendAt(env, 'refund.created', { id: 're_2', object: 'refund', charge: 'ch_1', amount: 1000, currency: 'usd' }, now() + 1);
  ok(await plan(env) === 'free' && (await abuse(env)).refunds === 1, 'refunded in full: the plan ends, counted once though Stripe sent two events', { plan: await plan(env), abuse: await abuse(env) });
}
{
  const env = await subscriber();
  await sendAt(env, 'refund.created', { id: 're_1', object: 'refund', charge: 'ch_1', amount: 500, currency: 'usd' }, now());
  ok(await plan(env) === 'pro', 'a partial Refund object is judged on its charge, read from Stripe', await plan(env));
}

section('B23-29: a same-second conflict ends on Stripe’s word, in either order');
for (const order of [['active', 'canceled'], ['canceled', 'active']]) {
  const env = await subscriber();
  const at = now() + 5;
  STRIPE.subscriptions.sub_1 = { id: 'sub_1', status: 'active', customer: 'cus_1', items: { data: [{ price: { id: 'price_elite' } }] } };
  const ev = (status) => ({ id: 'sub_1', object: 'subscription', status, customer: 'cus_1', items: { data: [{ price: { id: 'price_elite' } }] } });
  await sendAt(env, 'customer.subscription.updated', ev(order[0]), at);
  await sendAt(env, 'customer.subscription.updated', ev(order[1]), at);
  ok(await plan(env) === 'elite', order.join(' then ') + ': Stripe says the subscription is active on Elite, so Elite', await plan(env));
}

/* A cancellation in the same second as a payment needs no settling: a
   deleted subscription can never be paid again, so it wins in either order -
   and it does not wait on Stripe, which is down here. Taking a plan away must
   never depend on the network (the revenue loop on the real runtime found a
   cancellation refused with 500 because the read could not reach Stripe). */
section('A same-second cancellation ends the plan in either order, with Stripe unreachable');
for (const first of ['paid', 'deleted']) {
  const env = await subscriber();
  const at = now() + 5;
  const sub = { id: 'sub_1', object: 'subscription', status: 'active', customer: 'cus_1', items: { data: [{ price: { id: 'price_elite' } }] } };
  DOWN = true;
  const paid = () => sendAt(env, 'customer.subscription.updated', sub, at);
  const deleted = () => sendAt(env, 'customer.subscription.deleted', Object.assign({}, sub, { status: 'canceled' }), at);
  const r1 = await (first === 'paid' ? paid() : deleted());
  const r2 = await (first === 'paid' ? deleted() : paid());
  DOWN = false;
  const codes = [r1, r2];
  if (first === 'paid') ok(codes[1] === 200, 'paid then deleted: the cancellation is accepted without reading Stripe', codes);
  /* Deleted first, a payment claiming the same second is a grant that needs
     Stripe's word; Stripe is down, so it is handed back to be delivered again
     - nothing is granted on a subscription that was just deleted. */
  else ok(codes[0] === 200 && codes[1] === 500, 'deleted then paid: the grant waits for Stripe rather than undoing the cancellation', codes);
  ok(await plan(env) === 'free', first + ' first: the account ends on free', await plan(env));
}

console.log = realLog;
if (report('disputes-and-refunds-settle-on-stripes-own-records') > 0) process.exitCode = 1;
done();
