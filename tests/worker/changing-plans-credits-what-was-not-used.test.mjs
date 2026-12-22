/* CHANGING PLANS CREDITS WHAT WAS NOT USED, AND NOT A CENT MORE (Dec 21, A124).

   The plan page said "Prorated at checkout" and nothing was: the new plan was
   charged in full and what was left of the old one was gone; a replaced PayPal
   plan was never ended, so both were billed.

   The first repair credited the DAYS left, which is what Stripe does when it
   is asked. This suite is here because of what that would have cost: a plan is
   paid for by its allowance, and a new plan starts a new one, so the days
   alone would have let one payment be spent for ever (the third section).

   Driven through the real webhook, against a Stripe that refuses what Stripe
   refuses and keeps real balances (tests/lib/stripe.mjs). */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { strictStripe, movableClock } from '../lib/stripe.mjs';

const __dir = dirname(fileURLToPath(import.meta.url)), ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'plan-change.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + `
export { stripeWebhook, setEntitlement, planLeft, runRenewalSweep, getEntitlement, _billingSubjectOf, _periodKeyFor, _monthlyCeilingUSD, _planPriceUSD, _planUnused, counter, DB };
export function __setUser(fn){ requireUser = fn; }
export function __setVerify(fn){ verifyStripeSignature = fn; }
`);
const W = await import(harness + '?t=' + Date.now());
W.__setVerify(async () => true);
const clock = movableClock('2026-12-05T12:00:00Z');
const ME = 'a@x.com', PRICE = { pro: 'price_pro', elite: 'price_elite', ultra: 'price_ultra' };
const minor = (plan) => Math.round(W._planPriceUSD(plan) * 100);

let store, env, S, evt;
const audits = []; console.log = (...a) => { const m = /^AUDIT (.*)$/.exec(a.join(' ')); if (m) audits.push(JSON.parse(m[1])); };
const heard = (name) => audits.filter(a => a.event === name);
function fresh(at = '2026-12-05T12:00:00Z') {
  clock.at(at); store = new Map(); S = strictStripe(); evt = 0; audits.length = 0;
  globalThis.fetch = S.fetch;
  env = { JWT_SECRET: 'x'.repeat(40), STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'w', ALERT_WEBHOOK: 'https://alert.test/hook', APP_URL: 'https://amv.test',
    STRIPE_PRICE_PRO: PRICE.pro, STRIPE_PRICE_ELITE: PRICE.elite, STRIPE_PRICE_ULTRA: PRICE.ultra, PAYPAL_CLIENT_ID: 'pc', PAYPAL_SECRET: 'ps',
    AMV_KV: { get: async k => store.has(k) ? store.get(k) : null, put: async (k, v) => { store.set(k, String(v)); }, delete: async k => { store.delete(k); },
      list: async ({ prefix } = {}) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix || '')).map(name => ({ name })), list_complete: true }) } };
}
const hook = async (type, object) => (await W.stripeWebhook(new Request('https://x/v1/stripe/webhook', { method: 'POST', headers: { 'Stripe-Signature': 's' },
  body: JSON.stringify({ id: 'evt_' + (++evt), type, created: Math.floor(Date.now() / 1000), data: { object } }) }), env, { waitUntil() {} })).status;
const ent = () => W.DB.get(env, 'ent', ME);
/* Somebody pays for a plan: the subscription and its invoice at Stripe, then
   the events, in the order Stripe happened to send them. */
const ORDERS = { checkoutFirst: ['checkout', 'invoice', 'sub'], invoiceFirst: ['invoice', 'sub', 'checkout'], subFirst: ['sub', 'checkout', 'invoice'] };
async function buy(plan, more = {}, order = 'checkoutFirst') {
  const s = S.subscribe(Object.assign({ id: 'sub_' + plan + '_' + (++S.n), price: PRICE[plan], minor: minor(plan) }, more));
  if (!store.has('custemail:cus_1')) { store.set('custemail:cus_1', ME); store.set('stripecust:' + ME, 'cus_1'); }
  for (const e of ORDERS[order]) {
    if (e === 'checkout') await hook('checkout.session.completed', { id: 'cs_' + s.id, payment_status: 'paid', customer: 'cus_1', subscription: s.id, metadata: { email: ME, plan }, amount_total: minor(plan), currency: 'usd' });
    if (e === 'invoice') await hook('invoice.paid', S.inv(S.invoices[s.latest], more.shape));
    if (e === 'sub') await hook('customer.subscription.updated', S.sub(s, more.shape));
  }
  return s;
}
/* Where this account's use is counted now, and spending a share of the plan. */
async function meter() { const s = await W._billingSubjectOf(env, ME); return { key: 'cost:' + s.subject + ':' + W._periodKeyFor(s.renewedAt, s.plan, s.customCfg), cap: W._monthlyCeilingUSD({ plan: s.plan, customCfg: s.customCfg }) }; }
let compute = 0;
async function use(share) { const m = await meter(); const had = +(await W.counter(env, m.key, { op: 'get' })).value || 0, add = Math.max(0, Math.min(m.cap * share, m.cap - had)); compute += add; await W.counter(env, m.key, { op: 'incr', amount: add }); return add; }
const near = (a, b, within = 2) => Math.abs(a - b) <= within;
const credit = () => -S.balance('cus_1');

section('Ten days in and hardly used: the days left come back');
{
  fresh(); const pro = await buy('pro'); await use(0.1); clock.days(10);
  await buy('elite');
  const e = await ent(), left = e.planLeft[0];
  ok(pro.status === 'canceled' && e.plan === 'elite', 'the old plan ends and the new one is on', [pro.status, e.plan]);
  ok(near(credit(), minor('pro') * (21 / 31)), 'twenty-one days of thirty-one are credited', [credit(), minor('pro')]);
  ok(left.state === 'credited' && left.amount === credit() && !left.key, 'and the account’s own record says the same', left);
  ok(S.txns.find(t => t.id === left.txn).metadata.amv_mark === 'left-' + pro.id, 'under a mark that names the plan it is for', left.txn);
  ok(S.cash === minor('pro') + minor('elite'), 'both plans were charged in full, as the page says', S.cash);
  clock.days(31); const s2 = Object.values(S.subs).find(s => s.price === PRICE.elite), c = credit(); const bill = S.bill(s2, { total: minor('elite') });
  ok(bill.cash === minor('elite') - c && credit() === 0, 'the next payment is smaller by exactly that', [bill.cash, c]);
  ok(S.unpinned.length === 0, 'and every call named the version it was written for', S.unpinned);
}

section('Only this month’s payment is worth anything');
{
  fresh(); const pro = await buy('pro');
  for (let m = 0; m < 3; m++) { clock.at(new Date(pro.end * 1000).toISOString()); const e = new Date(pro.end * 1000); pro.start = pro.end; e.setUTCMonth(e.getUTCMonth() + 1); pro.end = Math.floor(e.getTime() / 1000); await hook('invoice.paid', S.inv(S.bill(pro, { total: minor('pro') }))); await hook('customer.subscription.updated', S.sub(pro)); }
  clock.days(10); await buy('elite');
  ok(near(credit(), minor('pro') * (21 / 31), 20), 'four months paid for, ten days into the fourth: part of one', [credit(), minor('pro')]);
}

section('Used more than the days that passed: only what is unspent comes back');
{
  fresh(); await buy('pro'); await use(0.9); clock.days(3); await buy('elite');
  ok(near(credit(), minor('pro') * 0.1), 'three days in with 90% spent: a tenth', [credit(), minor('pro')]);
  fresh(); await buy('pro'); await use(1); clock.days(10); await buy('elite');
  ok(credit() === 0 && (await ent()).planLeft[0].why === 'used', 'all of it spent: nothing, and it is settled', (await ent()).planLeft);
}

section('One payment cannot be spent twice by changing back and forth');
{
  /* Every day for a month: use everything, change down, use everything, change
     up. On days alone each change gave back nearly all of the last payment. */
  fresh(); compute = 0; await buy('elite');
  for (let i = 0; i < 30; i++) { await use(1); await buy(i % 2 ? 'elite' : 'pro'); clock.days(1); }
  await use(1);
  ok(S.cash / 100 > compute * 2, 'thirty changes cost more than twice what they used', { paid: S.cash / 100, used: +compute.toFixed(2) });
  ok(credit() === 0, 'and left no credit behind', credit());
  /* The same with nothing used is worth what was paid: nobody loses by it. */
  fresh(); await buy('elite'); for (let i = 0; i < 4; i++) { clock.mins(5); await buy(i % 2 ? 'elite' : 'pro'); }
  ok(near(S.cash - credit(), minor('elite'), 10), 'five changes in twenty minutes, nothing used: out of pocket by one plan', { paid: S.cash, credit: credit(), plan: minor('elite') });
}

section('A change on the day it began: what was used goes with them');
{
  fresh(); await buy('pro'); const spent = await use(0.5), before = (await meter()).key; clock.mins(60); await buy('elite');
  const m = await meter();
  ok(m.key === before && near(+(await W.counter(env, m.key, { op: 'get' })).value, spent, 1e-6), 'the same day is the same counter, so it still counts', [before, m.key]);
  ok(near(credit(), minor('pro'), 5), 'so it is not taken off the credit as well', [credit(), minor('pro')]);
}

section('A year: the months not begun are whole');
{
  fresh(); await buy('pro', { every: 'year', minor: 15000 }); await use(1); clock.days(40);
  await use(1); await buy('elite');
  ok(near(credit(), 15000 * 10 / 12, 5), 'ten of twelve, the month in progress being spent', credit());
  fresh(); await buy('pro', { every: 'year', minor: 15000 }); clock.days(40); await buy('elite');
  ok(credit() > 15000 * 10 / 12 && credit() < 15000 * 11 / 12, 'and part of this one when it is not', credit());
  fresh(); await buy('pro', { every: 'year', minor: 15000 }); clock.mins(5); await buy('elite');
  ok(near(credit(), 15000, 3), 'and five minutes in, all of it', credit());
}

section('It is worth what was paid, not what it is listed at');
{
  fresh(); await buy('pro', { total: 300 }); clock.mins(1); await use(0.5); clock.days(1); await buy('elite');
  ok(near(credit(), 150), 'half of a discounted $3, not half of the list price', credit());
  fresh(); await buy('pro', { total: 0 }); clock.days(1); await buy('elite');
  ok(credit() === 0 && (await ent()).planLeft[0].why === 'unpaid', 'a free first month gives nothing back', (await ent()).planLeft);
  /* Late with the renewal: this month was never paid for. */
  fresh(); const p = await buy('pro'); clock.days(32); p.start = p.end; p.end = p.start + 31 * 86400; p.status = 'past_due'; S.bill(p, { total: minor('pro'), status: 'open' });
  await hook('customer.subscription.updated', S.sub(p)); await buy('elite');
  ok(credit() === 0 && p.status === 'canceled', 'nor does a month past due, and it stops being billed', [credit(), p.status]);
  fresh(); await buy('pro', { currency: 'kwd', minor: 4567 }); clock.days(2); await buy('elite');
  ok(credit() > 0 && credit() % 10 === 0, 'a currency with three decimals is given in the tens Stripe takes', credit());
}

section('Whatever order Stripe tells it in, and however often: once');
{
  const seen = [];
  for (const order of Object.keys(ORDERS)) for (const shape of ['new', 'old']) {
    fresh(); await buy('pro', { shape }, order); clock.days(10); await buy('elite', { shape }, order);
    seen.push(credit() + ' ' + (await ent()).planLeft.length + ' ' + S.txns.length);
  }
  ok(new Set(seen).size === 1 && /^\d+ 1 1$/.test(seen[0]), 'six ways, the same single credit', seen);
  /* Two of them handled at the same moment, while the credit is being made. */
  fresh(); await buy('pro'); clock.days(10); { const n = S.subscribe({ id: 'sub_both', price: PRICE.elite, minor: minor('elite') }); await Promise.all([hook('customer.subscription.updated', S.sub(n)), hook('invoice.paid', S.inv(S.invoices[n.latest])), hook('customer.subscription.updated', S.sub(n))]); }
  ok(S.txns.length === 1 && credit() > 0 && (await ent()).planLeft.length === 1, 'and three at the same moment make one', [S.txns.length, (await ent()).planLeft]);
  const s = Object.values(S.subs).find(x => x.status === 'active'), had = credit();
  await Promise.all([1, 2, 3].map(() => hook('customer.subscription.updated', S.sub(s))));
  ok(credit() === had, 'and three more messages at once add nothing', [had, credit()]);
}

section('What did not go through is tried again, and nobody is credited twice');
{
  /* Stripe takes the old plan down and then refuses the credit. */
  fresh(); await buy('pro'); clock.days(10);
  let down = true; S.fail = (m, p) => down && m === 'POST' && /balance_transactions/.test(p) ? 500 : 0;
  const el = await buy('elite');
  ok((await ent()).plan === 'elite' && (await ent()).planLeft[0].state === 'owed' && credit() === 0, 'they have the plan they paid for, and the credit is still owed', (await ent()).planLeft[0]);
  clock.days(3); down = false; await use(0.3); await W.runRenewalSweep(env, Date.now());
  ok(near(credit(), minor('pro') * (21 / 31)), 'the daily pass gives it, for the day they changed and not the day it ran', credit());
  await W.runRenewalSweep(env, Date.now() + 1); await hook('customer.subscription.updated', S.sub(el));
  ok(S.txns.length === 1, 'once', S.txns.length);
  /* The credit went through and the answer was lost; Stripe forgets a key after a day. */
  fresh(); await buy('pro'); clock.days(10); S.misread = true; await buy('elite');
  ok(S.txns.length === 1 && (await ent()).planLeft[0].state === 'owed', 'a credit that does not read back is not claimed', (await ent()).planLeft[0]);
  S.misread = false; S.keys.clear(); clock.days(2); await W.runRenewalSweep(env, Date.now());
  ok(S.txns.length === 1 && (await ent()).planLeft[0].state === 'credited', 'and is found, not made again', S.txns.length);
}

section('What keeps failing reaches the owner');
{
  fresh(); await buy('pro'); clock.days(10); S.fail = (m, p) => /balance_transactions/.test(p) ? 500 : 0; const el = await buy('elite', {}, 'subFirst');
  ok(S.alerts.length === 1 && /credit for sub_pro/.test(S.alerts[0]) && /3 tries/.test(S.alerts[0]), 'a credit, after the three messages one purchase brings', S.alerts);
  fresh(); await buy('pro'); clock.days(10); S.fail = (m, p) => m === 'DELETE' ? 500 : 0;
  await hook('customer.subscription.updated', S.sub(S.subscribe({ id: 'sub_two', price: PRICE.elite, minor: minor('elite') })));
  ok(S.alerts.length === 1 && /charged for two plans/.test(S.alerts[0]), 'a plan still billing, at the first message', S.alerts);
  ok((await ent()).planLeft[0].state === 'owed' && credit() === 0, 'and nothing is credited for a plan that has not ended', credit());
  S.fail = () => 0; clock.days(1); await W.runRenewalSweep(env, Date.now());
  ok((await ent()).planLeft[0].state === 'credited', 'it is finished when Stripe answers again', (await ent()).planLeft[0]);
}

section('A plan paid through PayPal ends when another replaces it');
{
  const grant = (plan, sub, source, t) => W.setEntitlement(env, ME, plan, { source, sub, eventAt: Date.now() + (t || 0) });
  fresh(); await grant('pro', 'I-OLD', 'paypal'); await grant('pro', 'I-OLD', 'paypal', 1000);
  ok(S.paypal.ended.length === 0, 'a first plan and its renewal end nothing', S.paypal.ended);
  clock.days(5); await buy('elite');
  ok(S.paypal.ended.join() === 'I-OLD' && (await ent()).plan === 'elite', 'a card plan taken over it ends it at PayPal', S.paypal.ended);
  ok(credit() === 0, 'and carries nothing over, as the page says before anything is paid', credit());
  fresh(); await grant('pro', 'I-A', 'paypal'); await grant('elite', 'I-B', 'paypal', 1000);
  ok(S.paypal.ended.join() === 'I-A', 'one PayPal plan replacing another ends the first, not itself', S.paypal.ended);
  fresh(); await grant('pro', 'I-A', 'paypal'); await grant('free', 'I-A', 'paypal', 1000); clock.days(1); await buy('elite');
  ok(S.paypal.ended.length === 0, 'one they had already cancelled is left alone', S.paypal.ended);
  fresh(); S.paypal.cancel = 422; await grant('pro', 'I-A', 'paypal'); clock.days(1); await buy('elite');
  ok(S.alerts.length === 0 && (await ent()).planLeft[0].state === 'none', 'already ended is what was asked for', S.alerts);
  for (const [why, set] of [['PayPal refuses', () => { S.paypal.cancel = 500; }], ['PayPal will not sign AMV in', () => { S.paypal.token = false; }]]) {
    fresh(); set(); await grant('pro', 'I-A', 'paypal'); clock.days(1); await buy('elite');
    ok(S.alerts.length === 1 && /I-A/.test(S.alerts[0]) && /PayPal/.test(S.alerts[0]), why + ': the owner is told at once, and once', S.alerts);
    S.paypal.cancel = 204; S.paypal.token = true; clock.days(1); await W.runRenewalSweep(env, Date.now());
    ok(S.paypal.ended.join() === 'I-A', 'and it is ended the next day without anybody', S.paypal.ended);
  }
  fresh(); const card = await buy('pro'); clock.days(10); await grant('elite', 'I-B', 'paypal');
  ok(card.status === 'canceled' && credit() > 0, 'a card plan ends when a PayPal one takes over, and its credit waits on the account', [card.status, credit()]);
}

section('A payment taken back takes back the credit it became');
{
  const dispute = (inv, status) => ({ id: 'dp_1', object: 'dispute', charge: inv.charge, payment_intent: inv.pi, amount: inv.cash, currency: 'usd', status });
  fresh(); const p = await buy('elite', { every: 'year', minor: 75000 }); clock.days(2); await buy('pro'); const had = credit(), paid = S.invoices[p.latest];
  ok(had > 60000, 'a year, changed on the second day, is a large credit', had);
  await hook('charge.dispute.created', dispute(paid, 'needs_response'));
  ok(credit() === 0 && (await ent()).planLeft[0].state === 'back', 'the bank takes the payment back, and the credit goes with it', credit());
  await hook('charge.dispute.created', dispute(paid, 'needs_response'));
  ok(credit() === 0 && S.txns.length === 2, 'told twice, taken once', S.txns.map(t => t.amount));
  await hook('charge.dispute.closed', dispute(paid, 'won'));
  ok(credit() === had, 'a dispute that is won gives it again', credit());
  await hook('charge.dispute.closed', dispute(paid, 'won')); ok(credit() === had, 'once', credit());
  fresh(); const q = await buy('elite', { every: 'year', minor: 75000 }); clock.days(2); await buy('pro'); const i = S.invoices[q.latest]; i.refunded = i.cash;
  await hook('charge.refunded', S.charge(i, 'old'));
  ok(credit() === 0 && (await ent()).plan === 'pro', 'a full refund of the old plan takes it too, and leaves the plan they have now', [credit(), (await ent()).plan]);
  /* Taken back before the credit was ever made. */
  fresh(); S.fail = (m, pth) => /balance_transactions/.test(pth) ? 500 : 0; const r = await buy('elite'); clock.days(1); await buy('pro'); await hook('charge.dispute.created', dispute(S.invoices[r.latest], 'needs_response'));
  S.fail = () => 0; clock.days(1); await W.runRenewalSweep(env, Date.now());
  ok(credit() === 0 && (await ent()).planLeft[0].state === 'none', 'one still owed is no longer owed', (await ent()).planLeft[0]);
}

section('A team’s plan is measured on the team, a personal one on the person');
{
  const team = (ownerEmail, members) => JSON.stringify({ id: 'team_1', name: 'T', ownerEmail, plan: 'elite', renewedAt: Date.now(), members: members.map((email, i) => ({ email, role: email === ownerEmail ? 'owner' : 'member', joinedAt: i + 1 })) });
  fresh(); await buy('elite'); store.set('team:team_1', team(ME, [ME, 'b@x.com'])); const e = await ent(); e.teamId = 'team_1'; await W.DB.put(env, 'ent', ME, e);
  ok((await meter()).key.startsWith('cost:team:team_1:'), 'the owner spends from the team', (await meter()).key);
  await use(0.8); clock.days(3); await buy('ultra');
  ok(near(credit(), minor('elite') * 0.2), 'so the team’s use is what counts', [credit(), minor('elite')]);
  ok((await meter()).key === 'cost:team:team_1:2026-12-08', 'and the team is measured from the new plan’s day', (await meter()).key);
  fresh(); await buy('pro'); store.set('team:team_1', team('boss@x.com', ['boss@x.com', ME])); const e2 = await ent(); e2.teamId = 'team_1'; await W.DB.put(env, 'ent', ME, e2);
  await use(1); clock.days(10); await buy('ultra');
  ok(near(credit(), minor('pro') * (21 / 31)), 'somebody on another company’s seat had not used their own plan at all', credit());
}

section('What the page is told before anything is paid is what then happens');
{
  const ask = async (u) => { W.__setUser(async () => u === undefined ? { email: ME, plan: 'pro', billingSubject: ME } : u); const r = await W.planLeft(new Request('https://x/v1/billing/left'), env); return Object.assign({ status: r.status }, await r.json()); };
  for (const [name, spend, days] of [['the days', 0.1, 10], ['the use', 0.7, 3]]) {
    fresh(); await buy('pro'); await use(spend); clock.days(days); const q = await ask(), calls = S.calls.length, wrote = S.calls.filter(c => c.method !== 'GET').length;
    await buy('elite');
    ok(q.credit && q.credit.amount === credit() && q.credit.currency === 'usd' && q.credit.exp === 2, 'by ' + name + ', to the cent', [q.credit, credit()]);
    ok(wrote === 0 && calls > 0, 'and asking changed nothing', wrote);
  }
  fresh(); await buy('pro', { currency: 'jpy', minor: 2000 }); clock.days(1); ok((await ask()).credit.exp === 0, 'yen have no decimals', await ask());
  fresh(); await buy('pro'); await use(1); clock.days(1); ok((await ask()).why === 'used', 'nothing left because it was used says so', await ask());
  fresh(); const p = await buy('pro'); await use(1); ok((await ask()).credit, 'on the day it began, what was used goes with them instead', await ask());
  p.status = 'past_due'; ok((await ask()).why === 'past_due', 'past due has nothing left', await ask());
  p.status = 'active'; p.customer = 'cus_2'; ok((await ask()).why === 'no_plan', 'another customer’s plan is never quoted', await ask());
  p.customer = 'cus_1'; S.fail = () => 500; ok((await ask()).why === 'unreadable', 'no answer from Stripe, no figure', await ask());
  S.fail = () => 0; env.STRIPE_SECRET_KEY = ''; ok((await ask()).why === 'needs_service', 'nor with no payments connected', await ask());
  fresh(); ok((await ask()).why === 'no_plan', 'nor on the free plan', await ask());
  await W.setEntitlement(env, ME, 'pro', { source: 'paypal', sub: 'I-A', eventAt: Date.now() }); ok((await ask()).why === 'paypal', 'PayPal has none to carry', await ask());
  const SEAT = { email: ME, plan: 'elite', teamId: 't', teamRole: 'member', billingSubject: 'team:t' };
  ok((await ask(SEAT)).why === 'paypal', 'in a team’s seat, what they pay for themselves is still theirs to hear about', await ask(SEAT));
  fresh(); ok((await ask(SEAT)).why === 'team_member', 'and with nothing of their own, a seat is the team’s to change', await ask(SEAT));
  await W.DB.put(env, 'team', 't', { id: 't', members: [{ email: ME, role: 'owner' }, { email: 'b@x.co', role: 'member' }, { email: 'c@x.co', role: 'member' }] });
  ok((await ask({ email: ME, plan: 'team', teamId: 't', teamRole: 'owner', billingSubject: 'team:t' })).people === 3 && (await ask({ email: ME, plan: 'pro', billingSubject: ME })).people === 1, 'an owner is told how many people are on the plan with them', 1);
  ok((await ask(null)).status === 401, 'and nobody is told without signing in', 1);
  fresh(); await buy('pro'); clock.days(1); await buy('elite'); W.__setUser(async () => ({ email: ME, plan: 'elite', billingSubject: ME }));
  const shown = await (await W.getEntitlement(new Request('https://x/v1/entitlement'), env)).json();
  ok(shown.entitlement.plan === 'elite' && !('planLeft' in shown.entitlement), 'the server’s notes on the old plan are not sent to the page', Object.keys(shown.entitlement));
}

section('The arithmetic, at its edges');
{
  const D = 86400000, month = { start: 0, end: 31 * D }, o = (at, to = 31 * D, from = 0) => ({ at, from, to });
  ok(W._planUnused(month, o(0), 0) === 1 && W._planUnused(month, o(31 * D), 0) === 0, 'all of it at the start, none at the end', 1);
  ok(W._planUnused({ start: D / 2, end: 31.5 * D }, o(D / 2), 0) === 1, 'paid at noon is all of it at noon', W._planUnused({ start: D / 2, end: 31.5 * D }, o(D / 2), 0));
  ok(W._planUnused(month, o(40 * D), 0) === 0 && W._planUnused(month, o(-5 * D), 0) === 1, 'never below nothing or above everything', 1);
  ok(W._planUnused(month, o(0), 3) === 0, 'over the allowance is nothing, not a debt', W._planUnused(month, o(0), 3));
  let most = 0; for (let at = 0; at <= 365; at += 5) for (const u of [0, 0.5, 1]) { const start = Math.floor(at / 30.4375) * 30.4375 * D; most = Math.max(most, W._planUnused({ start: 0, end: 365 * D }, { at: at * D, from: start, to: start + 30.4375 * D }, u)); }
  ok(most <= 1, 'and a year is never worth more than a year', most);
}
if (report() > 0) process.exitCode = 1;
done();
