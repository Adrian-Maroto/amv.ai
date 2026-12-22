/* BILLING LISTS EVERY PAYMENT SOMEBODY MADE (Dec 22).

   The list was the plan's invoices. Extra usage is a payment of its own with no
   invoice, and it was sold to an email address, which Stripe files under nobody:
   a person who bought $50 of it had the charge on their card, the balance in AMV,
   and nothing anywhere in AMV that said they had paid. And an invoice whose money
   had gone back went on saying Paid, because to Stripe it was.

   Everything is bought here the way it is bought: AMV opens the checkout, the
   stand-in finishes it as AMV asked for it, and its message comes back. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { strictStripe, movableClock } from '../lib/stripe.mjs';

const __dir = dirname(fileURLToPath(import.meta.url)), ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'every-payment.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + `
export { stripeInvoices, stripeWebhook, creditCheckout, reconcilePayments, _creditState, DB };
export function __setUser(fn){ requireUser = fn; }
export function __setVerify(a){ verifyStripeSignature = a; }
`);
const W = await import(harness + '?t=' + Date.now());
W.__setVerify(async () => true);
const clock = movableClock('2026-12-05T12:00:00Z'), ME = 'a@x.com';
console.log = () => {};

let store, env, S, evt;
function fresh(link = true) {
  clock.at('2026-12-05T12:00:00Z'); store = new Map([['consent:' + ME, JSON.stringify({ birthYear: 1990 })]]);
  if (link) { store.set('stripecust:' + ME, 'cus_1'); store.set('custemail:cus_1', ME); }
  S = strictStripe(); evt = 0; globalThis.fetch = S.fetch;
  W.__setUser(async () => ({ email: ME, plan: 'pro', billingSubject: ME }));
  env = { JWT_SECRET: 'x'.repeat(40), STRIPE_SECRET_KEY: 'sk_live_x', STRIPE_WEBHOOK_SECRET: 'w', APP_URL: 'https://amv.test', ALERT_WEBHOOK: 'https://alert.test/x',
    STRIPE_PRICE_PRO: 'price_pro', AMV_KV: { get: async k => store.has(k) ? store.get(k) : null, put: async (k, v) => { store.set(k, String(v)); }, delete: async k => { store.delete(k); },
      list: async ({ prefix } = {}) => ({ keys: [...store.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) } };
}
const post = (body) => new Request('https://x/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
const hook = async (type, object) => (await W.stripeWebhook(new Request('https://x/', { method: 'POST', headers: { 'Stripe-Signature': 's' }, body: JSON.stringify({ id: 'evt_' + (++evt), type, created: Math.floor(Date.now() / 1000), data: { object } }) }), env, { waitUntil() {} })).status;
const list = async () => (await W.stripeInvoices(post(), env)).json();
/* A pack, from the button to the balance. `heard` false: the message never came. */
async function pack(usd, heard = true) {
  const r = await W.creditCheckout(post({ usd }), env), d = await r.json(); if (!r.ok) return d;
  const id = Object.keys(S.asked).pop(), cs = S.finish(id); if (heard) await hook('checkout.session.completed', cs);
  return Object.assign({ asked: S.asked[id] }, cs);
}
const balance = async () => (await W._creditState(env, ME)).balance;
const row = (v) => [v.kind || 'plan', v.amount, v.status].join(' ');

section('A plan and two packs: three payments, newest first');
{
  fresh(); const s = S.subscribe({ id: 'sub_1' });
  clock.days(2); const a = await pack(10); clock.days(3); await pack(50);
  const d = await list();
  ok(d.ok && d.partial === false && d.invoices.map(row).join(', ') === 'credit 50 paid, credit 10 paid, plan 15 paid', 'all of them, in the order they were made', d.invoices.map(row));
  const p = d.invoices[1];
  ok(/^https:\/\/pay\.stripe\.com\/receipts\//.test(p.pdf) && p.currency === 'USD' && p.exp === 2 && p.date === a.created * 1000 && p.interval === '', 'a pack comes with Stripe’s own receipt, its day and its currency', p);
  ok(a.asked.customer === 'cus_1' && !a.asked.customer_email && !a.asked.customer_creation, 'it is bought as the customer the plan is on', a.asked);
  ok(await balance() === 60, 'and the balance is what it was before any of this', await balance());
  ok(d.invoices.every(v => v.id !== undefined && !('metadata' in v)) && !JSON.stringify(d).includes('cus_1'), 'nothing of Stripe’s own bookkeeping goes with it', d.invoices[0]);
  const other = S.packs[a.payment_intent]; S.packs.pi_x = Object.assign({}, other, { pi: 'pi_x', customer: 'cus_2', cash: 99900 }); S.packs.pi_y = Object.assign({}, other, { pi: 'pi_y', metadata: {}, cash: 12300 });
  ok((await list()).invoices.length === 3, 'somebody else’s payment is not in it, nor one that is not a pack and has no invoice', (await list()).invoices.map(row));
  void s;
}

section('Money that went back says so, for a plan and for a pack');
{
  fresh(); const s = S.subscribe({ id: 'sub_1' }); clock.days(1); const a = await pack(25); clock.days(1); const b = await pack(10);
  S.invoices[s.latest].refunded = S.invoices[s.latest].cash; S.packs[a.payment_intent].refunded = 1000; S.packs[b.payment_intent].refunded = 1000;
  ok((await list()).invoices.map(row).join(', ') === 'credit 10 returned, credit 25 part_returned, plan 15 returned', 'all of it, and part of it, are two different things to be told', (await list()).invoices.map(row));
  const i = S.bill(S.subs.sub_1, { total: 1500, status: 'open' });
  ok((await list()).invoices.find(v => v.id === i.id).status === 'open', 'one that was never paid is not called refunded', '');
}

section('Somebody with no customer yet: they pay by PayPal, or sit in a team');
{
  fresh(false); const a = await pack(10);
  ok(a.asked.customer_email === ME && a.asked.customer_creation === 'always' && !a.asked.customer, 'one is made for them', a.asked);
  ok(store.get('stripecust:' + ME) === a.customer && store.get('custemail:' + a.customer) === ME, 'and is theirs from then on', [...store].filter(([k]) => /cust/.test(k)));
  ok((await list()).invoices.map(row).join() === 'credit 10 paid', 'so the payment is in their list', (await list()).invoices);
  const b = await pack(25);
  ok(b.asked.customer === a.customer && (await list()).invoices.length === 2, 'and the next is bought as the same one', b.asked);
}
{
  /* Turning renewal off and cancelling look for the plan on the customer kept here, so the
     one a pack made must never take the place of the one a plan is paid through. */
  fresh(false); await W.creditCheckout(post({ usd: 10 }), env); const id = Object.keys(S.asked).pop();
  await W.DB.put(env, 'ent', ME, { plan: 'pro', subId: 'sub_9', lastEventSrc: 'stripe' }); await hook('checkout.session.completed', S.finish(id));
  ok(!store.has('stripecust:' + ME) && await balance() === 10, 'a plan by card began meanwhile: the pack is credited, and does not claim the customer', [...store].filter(([k]) => /cust/.test(k)));
  fresh(false); await W.creditCheckout(post({ usd: 10 }), env); const late = Object.keys(S.asked).pop();
  store.set('stripecust:' + ME, 'cus_1'); await hook('checkout.session.completed', S.finish(late));
  ok(store.get('stripecust:' + ME) === 'cus_1' && await balance() === 10, 'nor in place of one kept while the payment was being made', store.get('stripecust:' + ME));
  fresh(false); await W.DB.put(env, 'ent', ME, { plan: 'pro', subId: 'I-1', lastEventSrc: 'paypal' }); const c = await pack(10);
  ok(store.get('stripecust:' + ME) === c.customer, 'a plan by PayPal is no reason not to', store.get('stripecust:' + ME));
}
{
  /* The message never came: the sweep finds the payment, and does the same. */
  fresh(false); const a = await pack(10, false); ok(await balance() === 0, 'nothing heard, nothing credited', '');
  clock.mins(30); await W.reconcilePayments(env);
  ok(await balance() === 10 && store.get('stripecust:' + ME) === a.customer && (await list()).invoices.length === 1, 'the sweep credits it, and it is in the list too', { b: await balance(), c: store.get('stripecust:' + ME) });
}

section('The same pack again, once the first is paid for');
{
  /* Two presses are one checkout, so nobody pays twice. A finished one is not the next one:
     somebody who had used up a pack was handed it back, and could not pay for another. */
  fresh(); const press = async () => (await (await W.creditCheckout(post({ usd: 10, embedded: true }), env)).json()), open = () => Object.keys(S.asked).length;
  await press(); await press(); ok(open() === 1, 'pressed twice, one checkout', open());
  await hook('checkout.session.completed', S.finish(Object.keys(S.asked)[0])); clock.mins(2);
  const d = await press(); ok(!d.error && open() === 2, 'paid for, the next press opens a new one, two minutes later', { d, open: open() });
  await hook('checkout.session.completed', S.finish(Object.keys(S.asked)[1]));
  ok(await balance() === 20 && (await list()).invoices.length === 2, 'and that is paid for as well', await balance());
  /* Opened, left, and a plan bought by card before coming back: the pack would now be sold to
     that customer, and Stripe refuses a key it knows with anything else in it. */
  fresh(false); await press(); store.set('stripecust:' + ME, 'cus_1'); const again = await press();
  ok(!again.error && open() === 2, 'nor is one left open in the way once there is a customer', again);
}

section('What could not be read is not called nothing');
{
  fresh(); S.subscribe({ id: 'sub_1' }); await pack(10); S.fail = (m, p) => p === 'payment_intents' ? 500 : 0;
  const d = await list(); ok(d.ok && d.partial === true && d.invoices.map(row).join() === 'plan 15 paid', 'the invoices are there, and it says the list is not all of it', d);
  S.fail = (m, p) => p === 'invoices' ? 500 : 0; const r = await W.stripeInvoices(post(), env);
  ok(r.status === 502, 'without the invoices it is a failure, not an empty list', r.status);
  fresh(false); S.calls.length = 0; const none = await list();
  ok(none.ok && none.invoices.length === 0 && S.calls.length === 0, 'and somebody who never paid costs no question to Stripe', S.calls.length);
}

section('Nothing Stripe would refuse');
ok(S.unpinned.length === 0, 'every call names the version', S.unpinned);

report();
done();
