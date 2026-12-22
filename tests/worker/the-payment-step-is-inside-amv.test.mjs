/* THE PAYMENT STEP IS INSIDE AMV (owner, Dec 11).

   With the processor's publishable key set, Continue to payment asks for an
   embedded Checkout Session and shows it in AMV's page. Against a strict
   stand-in for Stripe's Checkout Sessions endpoint:
   - the embedded session is ui_mode embedded_page with a return_url carrying
     {CHECKOUT_SESSION_ID}, no success/cancel URL, the API release the page's
     Stripe.js is (Stripe-Version), and still no fixed method list - so the
     methods shown are the dashboard's;
   - the answer is the client secret and the publishable key, never a secret
     key, and the payment is remembered for the sweep like any other;
   - it is a different quote from the hosted one, so the two never collide on
     one idempotency key;
   - with no publishable key, or not asked for, it is the hosted page as before;
   - who pays, what it costs and what is granted are still the server's. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
const src = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'pay-embedded.harness.mjs');
writeFileSync(harness, src + `
export { stripeCheckout, creditCheckout, marketBuy, DB };
export function __setRequireUser(fn){ requireUser = fn; }
`);
const W = await import(harness + '?t=' + Date.now());

const store = new Map();
const base = {
  JWT_SECRET: 'x'.repeat(40), STRIPE_SECRET_KEY: 'sk_test_secret_never_shown', STRIPE_WEBHOOK_SECRET: 'whsec_x', APP_URL: 'https://amv.test',
  STRIPE_PRICE_PRO: 'price_pro', STRIPE_PRICE_PRO_YEAR: 'price_pro_y', STRIPE_PRICE_ELITE: 'price_elite',
  AMV_KV: {
    async get(k) { return store.has(k) ? store.get(k) : null; },
    async put(k, v) { store.set(k, String(v)); },
    async delete(k) { store.delete(k); },
    async list({ prefix }) { return { keys: [...store.keys()].filter(k => k.startsWith(prefix || '')).map(name => ({ name })), list_complete: true }; },
  },
};
const withPk = Object.assign({}, base, { STRIPE_PUBLISHABLE_KEY: 'pk_test_public' });
let USER = { email: 'buyer@x.com', plan: 'free', customCfg: null };
W.__setRequireUser(async () => USER);
store.set('consent:buyer@x.com', JSON.stringify({ birthYear: 1990, at: Date.now() }));

const TAKES = new Set(['mode', 'line_items', 'customer', 'customer_creation', 'customer_email', 'client_reference_id', 'success_url', 'cancel_url', 'return_url', 'ui_mode',
  'metadata', 'subscription_data', 'payment_intent_data', 'payment_method_types', 'allow_promotion_codes', 'locale', 'expires_at', 'automatic_tax']);
const sent = []; let made = 0;
globalThis.fetch = async (url, opts) => {
  const u = String(url);
  if (!u.includes('/v1/checkout/sessions')) return new Response('{}', { status: 200 });
  const body = String(opts.body || ''), h = opts.headers || {};
  sent.push({ body, version: h['Stripe-Version'] || '', key: h['Idempotency-Key'] || '' });
  const q = new URLSearchParams(body);
  const bad = [...q.keys()].map(k => k.split('[')[0]).find(p => !TAKES.has(p));
  if (bad) return new Response(JSON.stringify({ error: { message: 'Received unknown parameter: ' + bad } }), { status: 400 });
  /* The release named in Stripe-Version decides which ui_mode values exist. */
  if (q.get('ui_mode') === 'embedded_page' && !/dahlia/.test(h['Stripe-Version'] || ''))
    return new Response(JSON.stringify({ error: { message: 'Invalid ui_mode for this API version' } }), { status: 400 });
  if (q.get('ui_mode') === 'embedded_page' && (q.has('success_url') || q.has('cancel_url') || !q.has('return_url')))
    return new Response(JSON.stringify({ error: { message: 'embedded sessions take return_url, not success_url/cancel_url' } }), { status: 400 });
  made++;
  return new Response(JSON.stringify(q.get('ui_mode') ? { id: 'cs_e' + made, client_secret: 'cs_e' + made + '_secret_abc' } : { id: 'cs_h' + made, url: 'https://checkout.stripe.test/' + made }), { status: 200 });
};
const post = (b) => new Request('https://api.amv.dev/v1/stripe/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer t' }, body: JSON.stringify(b) });
const fresh = () => { for (const k of [...store.keys()]) if (!k.startsWith('consent:')) store.delete(k); };
const checkout = async (env, b) => { const r = await W.stripeCheckout(post(b), env); return { status: r.status, d: await r.json() }; };

section('An embedded session, under Stripe’s contract');
{
  fresh(); sent.length = 0;
  const r = await checkout(withPk, { plan: 'pro', cycle: 'month', embedded: true });
  const last = sent[sent.length - 1], q = new URLSearchParams(last.body);
  ok(r.status === 200 && r.d.embedded === true && r.d.clientSecret === 'cs_e1_secret_abc', 'the client secret comes back', r.d);
  ok(r.d.pk === 'pk_test_public' && !JSON.stringify(r.d).includes('sk_test'), 'with the publishable key, and never the secret one', r.d);
  ok(!r.d.url, 'and no page to leave for', r.d.url);
  ok(q.get('ui_mode') === 'embedded_page' && q.get('return_url') === 'https://amv.test?upgraded=1&session_id={CHECKOUT_SESSION_ID}', 'ui_mode embedded_page, returning to AMV with the session named', { ui: q.get('ui_mode'), ret: q.get('return_url') });
  ok(!q.has('success_url') && !q.has('cancel_url'), 'no success or cancel page', last.body.slice(0, 100));
  ok(last.version === '2026-03-25.dahlia', 'the API release the page’s Stripe.js is', last.version);
  ok(!q.has('payment_method_types') && !/automatic_payment_methods/.test(last.body), 'no fixed method list: the dashboard’s methods are offered', null);
  ok(q.get('line_items[0][price]') === 'price_pro' && q.get('metadata[plan]') === 'pro' && q.get('client_reference_id') === 'buyer@x.com', 'the price and the buyer are still the server’s', null);
  ok([...store.keys()].some(k => /cs_e1/.test(k)), 'the payment is remembered for the sweep, like the hosted one');
}

section('A different quote from the hosted page');
{
  fresh(); sent.length = 0;
  await checkout(withPk, { plan: 'elite', cycle: 'month', embedded: true });
  await checkout(withPk, { plan: 'elite', cycle: 'month' });
  ok(sent.length === 2 && sent[0].key && sent[1].key && sent[0].key !== sent[1].key, 'the embedded and hosted sessions never share an idempotency key', sent.map(s => s.key.slice(0, 12)));
  /* Every call names the one version now, embedded or not (44a-stripe-shapes.js). */
  ok(sent[1].version === '2026-03-25.dahlia' && !new URLSearchParams(sent[1].body).has('ui_mode') && new URLSearchParams(sent[1].body).get('success_url') === 'https://amv.test?upgraded=1', 'not asked for embedded, it is the hosted page as before', sent[1].body.slice(0, 80));
}

section('With no publishable key, the hosted page as before');
{
  fresh(); sent.length = 0;
  const r = await checkout(base, { plan: 'pro', cycle: 'year', embedded: true });
  const q = new URLSearchParams(sent[sent.length - 1].body);
  ok(r.status === 200 && /^https:\/\/checkout\.stripe\.test\//.test(r.d.url) && !r.d.clientSecret, 'a hosted page, no client secret', r.d);
  ok(!q.has('ui_mode') && q.has('success_url') && sent[sent.length - 1].version === '2026-03-25.dahlia', 'and the request is exactly the hosted one', sent[sent.length - 1].body.slice(0, 80));
}

section('Extra usage takes the same payment step');
{
  fresh(); sent.length = 0; USER = { email: 'buyer@x.com', plan: 'pro', customCfg: null };
  const r = await W.creditCheckout(new Request('https://api.amv.dev/v1/credit/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer t' }, body: JSON.stringify({ usd: 10, embedded: true }) }), withPk);
  const d = await r.json(), q = new URLSearchParams(sent[sent.length - 1].body);
  ok(r.status === 200 && d.embedded && d.clientSecret && d.pk === 'pk_test_public', 'a pack of extra usage opens the payment step', d);
  ok(q.get('ui_mode') === 'embedded_page' && q.get('return_url') === 'https://amv.test/?credit=1&session_id={CHECKOUT_SESSION_ID}' && sent[sent.length - 1].version === '2026-03-25.dahlia', 'under the same contract, returning to AMV', q.get('return_url'));
  ok(q.get('line_items[0][price_data][unit_amount]') === '1000', 'for the price the server sets', q.get('line_items[0][price_data][unit_amount]'));
}

section('A marketplace purchase takes it too, and a second press is the same checkout');
{
  fresh(); sent.length = 0; USER = { email: 'buyer@x.com', plan: 'pro', customCfg: null };
  await W.DB.put(withPk, 'market', 'itm7', { id: 'itm7', title: 'A template', price: 12, authorEmail: 'seller@x.com' });
  const buy = async () => { const r = await W.marketBuy(new Request('https://api.amv.dev/v1/market/buy', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer t' }, body: JSON.stringify({ id: 'itm7', embedded: true }) }), withPk); return { status: r.status, d: await r.json() }; };
  const a = await buy(), b = await buy();
  const q = new URLSearchParams((sent[0] || {}).body || '');
  ok(a.status === 200 && a.d.embedded && a.d.clientSecret, 'buying opens the payment step', a.d);
  ok(q.get('ui_mode') === 'embedded_page' && /bought=itm7&session_id=\{CHECKOUT_SESSION_ID\}$/.test(q.get('return_url') || ''), 'returning to AMV with the item named', q.get('return_url'));
  ok(sent.length === 1 && b.d.clientSecret === a.d.clientSecret && b.d.reused === true, 'a second press is handed the same checkout - one session, never two charges', { sessions: sent.length, b: b.d });
}

await report('the-payment-step-is-inside-amv');
done();
