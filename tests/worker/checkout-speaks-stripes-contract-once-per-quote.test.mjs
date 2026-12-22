/* CHECKOUT SPEAKS STRIPE'S CONTRACT, ONCE PER QUOTE (Build 23 audit B23-24, B23-28).

   B23-24 (P1): every subscription Checkout - Pro, Elite, Team, monthly and
   yearly - sent automatic_payment_methods[enabled], a PaymentIntent parameter
   Stripe directs Checkout callers to leave out. The stand-in processor every
   suite used accepted anything, so nothing could see it. This one is strict:
   it answers a parameter Checkout Sessions does not take with Stripe's own
   400, and dynamic payment methods - payment_method_types left out - are what
   offer the dashboard's methods.

   B23-28: Checkout was created with no Idempotency-Key, so a double-click,
   two tabs or a lost response each opened another session. Now the same quote
   carries the same key, and the stand-in answers a repeated key the way
   Stripe does: the same session, and a refusal if the parameters differ.
   A changed plan, cadence or seat count is a new key. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
const src = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'checkout-contract.harness.mjs');
writeFileSync(harness, src + `
export { stripeCheckout, creditCheckout };
export function __setRequireUser(fn){ requireUser = fn; }
`);
const W = await import(harness + '?t=' + Date.now());

const store = new Map();
const env = {
  JWT_SECRET: 'x'.repeat(40), STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_x', APP_URL: 'https://amv.test',
  STRIPE_PRICE_PRO: 'price_pro', STRIPE_PRICE_PRO_YEAR: 'price_pro_y', STRIPE_PRICE_ELITE: 'price_elite', STRIPE_PRICE_ELITE_YEAR: 'price_elite_y',
  STRIPE_PRICE_TEAM_SEAT: 'price_seat', STRIPE_PRICE_TEAM_SEAT_YEAR: 'price_seat_y',
  AMV_KV: {
    async get(k) { return store.has(k) ? store.get(k) : null; },
    async put(k, v) { store.set(k, String(v)); },
    async delete(k) { store.delete(k); },
    async list({ prefix }) { return { keys: [...store.keys()].filter(k => k.startsWith(prefix || '')).map(name => ({ name })), list_complete: true }; },
  },
};
let USER = { email: 'buyer@x.com', plan: 'free', customCfg: null };
W.__setRequireUser(async () => USER);
store.set('consent:buyer@x.com', JSON.stringify({ birthYear: 1990, at: Date.now() }));

/* A strict Checkout Sessions endpoint: the top-level parameters it takes, and
   Stripe's own idempotency behaviour. */
const TAKES = new Set(['mode', 'line_items', 'customer', 'customer_creation', 'customer_email', 'client_reference_id', 'success_url', 'cancel_url',
  'metadata', 'subscription_data', 'payment_intent_data', 'payment_method_types', 'allow_promotion_codes', 'locale', 'expires_at', 'automatic_tax']);
const seen = new Map(); let made = 0; const sent = [];
globalThis.fetch = async (url, opts) => {
  const u = String(url);
  if (!u.includes('/v1/checkout/sessions')) return new Response('{}', { status: 200 });
  const body = String(opts.body || ''), key = (opts.headers || {})['Idempotency-Key'] || '';
  sent.push({ body, key });
  const params = [...new URLSearchParams(body).keys()].map(k => k.split('[')[0]);
  const bad = params.find(p => !TAKES.has(p));
  if (bad) return new Response(JSON.stringify({ error: { type: 'invalid_request_error', code: 'parameter_unknown', param: bad, message: 'Received unknown parameter: ' + bad } }), { status: 400 });
  if (key && seen.has(key)) {
    const was = seen.get(key);
    if (was.body !== body) return new Response(JSON.stringify({ error: { type: 'idempotency_error', message: 'Keys for idempotent requests can only be used with the same parameters they were first used with.' } }), { status: 400 });
    return new Response(JSON.stringify(was.res), { status: 200 });
  }
  const res = { id: 'cs_' + (++made), url: 'https://checkout.stripe.test/' + made };
  if (key) seen.set(key, { body, res });
  return new Response(JSON.stringify(res), { status: 200 });
};
const post = (path, body) => new Request('https://api.amv.dev' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer t' }, body: JSON.stringify(body) });
/* The checkout rate limit (10 in 100 seconds) is its own suite's business;
   each section here starts with a fresh allowance. */
const freshLimits = () => { for (const k of [...store.keys()]) if (!k.startsWith('consent:')) store.delete(k); };
const checkout = async (b) => { const r = await W.stripeCheckout(post('/v1/stripe/checkout', b), env); return { status: r.status, d: await r.json() }; };

section('B23-24: every plan and cadence opens Checkout under Stripe’s strict contract');
for (const [plan, cycle, seats] of [['pro', 'month'], ['pro', 'year'], ['elite', 'month'], ['elite', 'year'], ['team', 'month', 5], ['team', 'year', 5]]) {
  const r = await checkout({ plan, cycle, seats });
  const last = sent[sent.length - 1];
  const q = new URLSearchParams(last.body);
  ok(r.status === 200 && /^https:\/\/checkout\.stripe\.test\//.test(r.d.url), plan + ' ' + cycle + ': a session is created', r);
  ok(!/automatic_payment_methods/.test(last.body) && !q.has('payment_method_types'), plan + ' ' + cycle + ': no PaymentIntent parameter, no fixed method list (the dashboard’s methods are offered)', last.body.slice(0, 120));
  if (plan === 'team') ok(q.get('line_items[0][quantity]') === '5', 'team: five seats on the line', q.get('line_items[0][quantity]'));
}

section('B23-28: the same quote is one session; a different quote is another');
{
  made = 0; seen.clear(); sent.length = 0; freshLimits();
  const a = await checkout({ plan: 'elite', cycle: 'year' });
  const b = await checkout({ plan: 'elite', cycle: 'year' });         // a double-click, a second tab, a retry after a lost answer
  ok(sent.length === 2 && sent[0].key && sent[0].key === sent[1].key && /^amvco_[0-9a-f]{40}$/.test(sent[0].key), 'an identical retry carries the same Idempotency-Key', sent.map(s => s.key));
  ok(a.d.id === b.d.id && made === 1, 'and gets the same session: one checkout, not two', [a.d.id, b.d.id, made]);
  ok(!sent[0].key.includes('buyer'), 'the key carries no address', sent[0].key);
  const c = await checkout({ plan: 'elite', cycle: 'month' });
  const t3 = await checkout({ plan: 'team', cycle: 'month', seats: 5 }), t4 = await checkout({ plan: 'team', cycle: 'month', seats: 6 });
  const keys = sent.map(s => s.key);
  ok(c.status === 200 && c.d.id !== a.d.id && new Set(keys.slice(2)).size === 3 && !keys.slice(2).includes(keys[0]), 'a different cadence, or a different seat count, is a different attempt', keys);
}

section('B23-28: an extra-usage pack is one session per attempt too');
{
  USER = { email: 'buyer@x.com', plan: 'pro', customCfg: null };
  made = 0; seen.clear(); sent.length = 0; freshLimits();
  const one = await W.creditCheckout(post('/v1/credit/checkout', { usd: 10 }), env), two = await W.creditCheckout(post('/v1/credit/checkout', { usd: 10 }), env);
  const d1 = await one.json(), d2 = await two.json();
  const other = await W.creditCheckout(post('/v1/credit/checkout', { usd: 25 }), env); const d3 = await other.json();
  ok(sent.length >= 2 && sent[0].key && sent[0].key === sent[1].key && d1.url === d2.url && made === 2 && d3.url !== d1.url, 'the same pack twice is one session; another pack is its own', { keys: sent.map(s => s.key), made, d1, d2, d3 });
}

section('B23-33: Family is closed to new members; a family already on it can still pay');
{
  env.STRIPE_PRICE_FAMILY = 'price_family'; freshLimits(); sent.length = 0;
  USER = { email: 'buyer@x.com', plan: 'pro', customCfg: null };
  const no = await checkout({ plan: 'family', cycle: 'month' });
  ok(no.status === 410 && no.d.code === 'plan_retired' && /no longer open to new members/.test(no.d.error) && sent.length === 0, 'a new Family purchase is refused, with nothing sent to Stripe', { no, sent: sent.length });
  USER = { email: 'buyer@x.com', plan: 'family', customCfg: null };
  const yes = await checkout({ plan: 'family', cycle: 'month' });
  ok(yes.status === 200 && sent.length === 1, 'an account already on Family can still renew it', yes);
}

if (report('checkout-speaks-stripes-contract-once-per-quote') > 0) process.exitCode = 1;
done();
