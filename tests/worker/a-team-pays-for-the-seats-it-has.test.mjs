/* A TEAM PAYS FOR THE SEATS IT HAS, AND HAS THE ONES IT PAID FOR (Dec 22).

   "Change seats" opened Stripe's page, where nobody can change a quantity
   unless the operator has switched it on. Switched on, seats added on the last
   day of a month cost a day and brought a month's allowance, and taken off
   again the days came back whatever had been used.

   Now: more seats start today, charged for the days left and with an allowance
   for the same days; fewer start at the next renewal, and nothing is credited;
   never fewer than the people in the team. Driven through the real route and
   the real webhook, against a Stripe that refuses what Stripe refuses. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { strictStripe, movableClock } from '../lib/stripe.mjs';

const __dir = dirname(fileURLToPath(import.meta.url)), ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'seats.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + `
export { stripeWebhook, setEntitlement, teamSeats, teamGet, _billingSubjectOf, _periodKeyFor, _monthlyCeilingUSD, _baseLimits, _teamSeatCount, _teamPoolSeats, _teamSeatsSold, _claimOnce, _releaseClaim, counter, DB, teamInvite, _teamAddMember, _seatsView };
export function __setUser(fn){ requireUser = fn; }
export function __setVerify(fn){ verifyStripeSignature = fn; }
`);
const W = await import(harness + '?t=' + Date.now());
W.__setVerify(async () => true);
const clock = movableClock('2026-12-05T12:00:00Z'), ME = 'boss@x.com', SEAT = 2000;

let store, env, S, evt; const audits = [];
console.log = (...a) => { const m = /^AUDIT (.*)$/.exec(a.join(' ')); if (m) audits.push(JSON.parse(m[1])); };
function fresh(at = '2026-12-05T12:00:00Z') {
  clock.at(at); store = new Map([['custemail:cus_1', ME], ['stripecust:' + ME, 'cus_1'], ['userteam:' + ME, 'team_1']]); S = strictStripe(); evt = 0; audits.length = 0; globalThis.fetch = S.fetch;
  W.__setUser(async () => ({ email: ME, plan: 'team', billingSubject: 'team:team_1', teamId: 'team_1', teamRole: 'owner' }));
  env = { JWT_SECRET: 'x'.repeat(40), STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'w', ALERT_WEBHOOK: 'https://alert.test/hook', APP_URL: 'https://amv.test',
    STRIPE_PRICE_TEAM_SEAT: 'price_seat', STRIPE_PRICE_TEAM_SEAT_YEAR: 'price_seat_y', STRIPE_PRICE_ELITE: 'price_elite',
    AMV_KV: { get: async k => store.has(k) ? store.get(k) : null, put: async (k, v) => { store.set(k, String(v)); }, delete: async k => { store.delete(k); },
      list: async ({ prefix } = {}) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix || '')).map(name => ({ name })), list_complete: true }) } };
}
const hook = async (type, object) => (await W.stripeWebhook(new Request('https://x/v1/stripe/webhook', { method: 'POST', headers: { 'Stripe-Signature': 's' },
  body: JSON.stringify({ id: 'evt_' + (++evt), type, created: Math.floor(Date.now() / 1000), data: { object } }) }), env, { waitUntil() {} })).status;
const ent = () => W.DB.get(env, 'ent', ME), team = () => W.DB.get(env, 'team', 'team_1');
const people = (n) => W.DB.put(env, 'team', 'team_1', { id: 'team_1', name: 'T', ownerEmail: ME, members: Array.from({ length: n }, (_, i) => ({ email: i ? 'p' + i + '@x.com' : ME, role: i ? 'member' : 'owner', joinedAt: i + 1 })) });
/* A company buys `seats`, and has `n` people on them. */
async function buy(seats, n = 1, more = {}) {
  await people(n); const s = S.subscribe(Object.assign({ id: 'sub_team', price: 'price_seat', minor: SEAT, qty: seats }, more));
  await hook('checkout.session.completed', { id: 'cs_1', payment_status: 'paid', customer: 'cus_1', subscription: s.id, metadata: { email: ME, plan: 'team', seats: String(seats) }, amount_total: SEAT * seats, currency: 'usd' });
  const e = await ent(); e.teamId = 'team_1'; await W.DB.put(env, 'ent', ME, e); await hook('invoice.paid', S.inv(S.invoices[s.latest])); await hook('customer.subscription.updated', S.sub(s)); return s;
}
async function renew(s) { const e = new Date(s.end * 1000); s.start = s.end; e.setUTCMonth(e.getUTCMonth() + 1); s.end = Math.floor(e.getTime() / 1000); clock.at(new Date(s.start * 1000 + 60000).toISOString()); const i = S.bill(s, { total: s.minor * s.qty }); await hook('invoice.paid', S.inv(i)); await hook('customer.subscription.updated', S.sub(s)); return i; }
const seats = async (n, quote) => { const r = await W.teamSeats(new Request('https://x/team/seats', { method: 'POST', body: JSON.stringify(Object.assign({ seats: n }, quote === true ? { quote: true } : quote || {})) }), env); return Object.assign({ status: r.status }, await r.json()); };
const cap = async () => { const s = await W._billingSubjectOf(env, ME); return W._monthlyCeilingUSD({ plan: s.plan, customCfg: s.customCfg }); };
const limits = async () => { const s = await W._billingSubjectOf(env, ME); return W._baseLimits({ plan: s.plan, customCfg: s.customCfg }); };
const meter = async () => { const s = await W._billingSubjectOf(env, ME); return 'cost:' + s.subject + ':' + W._periodKeyFor(s.renewedAt, s.plan, s.customCfg); };
let compute = 0; const useAll = async () => { const k = await meter(), had = +(await W.counter(env, k, { op: 'get' })).value || 0, add = Math.max(0, await cap() - had); compute += add; await W.counter(env, k, { op: 'incr', amount: add }); };
const near = (a, b, within = 1) => Math.abs(a - b) <= within;
const PER = 20 * 0.45;                                  // what one seat's month may cost AMV, in dollars

section('More seats start now, for the days left');
{
  fresh(); const s = await buy(5, 3); clock.at('2026-12-21T00:00:00Z');       // 15.5 days left of 31
  const q = await seats(8, true), wrote = S.calls.filter(c => c.method !== 'GET').length;
  ok(q.ok && q.seats === 5 && q.to === 8 && near(q.charge.amount, 3 * SEAT * (15.5 / 31)) && q.days === 16 && q.total.amount === 8 * SEAT && q.every === 'month' && q.tax === false && wrote === 0, 'asked first: about $30 for three seats and half a month, then $160', q);
  const r = await seats(8);
  ok(r.ok && r.seats === 8 && near(r.paid.amount, q.charge.amount) && s.qty === 8, 'then charged that, now, by Stripe', [r, s.qty]);
  ok(S.calls.some(c => c.method === 'POST' && c.p.get('proration_behavior') === 'always_invoice' && c.p.get('payment_behavior') === 'error_if_incomplete'), 'at once, and not at all if the card will not pay', 1);
  ok(W._teamSeatCount((await ent()).custom) === 8 && (await team()).customCfg.seats === 8, 'eight people can sit down today', (await ent()).custom);
  /* AMV's window is Dec 5 to Jan 5, midnight to midnight: 15 days of 31 left. */
  ok(near(await cap(), PER * (5 + 3 * 15 / 31), 0.02), 'and the pool grew by the part of the month they were paid for', [await cap(), PER * 8]);
  const l = await limits(), one = W._baseLimits({ plan: 'pro' }), part = 5 + 3 * 15 / 31;
  ok(near(l.monthMessages, one.monthMessages * part, 2) && near(l.monthTokens / one.monthTokens, part, 0.01) && l.dayTokens === one.dayTokens * 8 && l.apexMessagesWeek === one.apexMessagesWeek * 8, 'the month’s figures follow, the day’s and the week’s are for eight', [l, part]);
  await hook('invoice.paid', S.inv(S.invoices[s.latest])); await hook('customer.subscription.updated', S.sub(s)); await hook('customer.subscription.updated', S.sub(s));
  ok(near(await cap(), PER * (5 + 3 * 15 / 31), 0.02) && (await ent()).custom.seats === 8, 'Stripe’s own messages about it add nothing twice', (await ent()).custom);
  const i = await renew(s); ok(i.cash === 8 * SEAT && near(await cap(), PER * 8, 0.01), 'next month: eight paid for, eight months’ worth', [i.cash, await cap()]);
  ok(await W._teamSeatsSold(env) === 8, 'and eight are what the owner’s figures count', await W._teamSeatsSold(env));
}

section('A month of somebody trying to get more than they pay for');
{
  /* On the last day: a hundred and fifty more seats, for one day. */
  fresh(); compute = 0; const s = await buy(3); await useAll(); clock.at('2027-01-04T12:00:00Z'); await seats(153); await useAll();
  ok(near(await cap(), PER * (3 + 150 * 0.5 / 31), 0.1) && S.cash / 100 > compute, 'one day of a hundred and fifty seats is one day of allowance', { paid: S.cash / 100, compute: +compute.toFixed(2) });
  await seats(3); await renew(s); await useAll();
  ok(s.qty === 3 && S.balance('cus_1') === 0 && S.cash / 100 > compute * 2, 'dropped again: nothing comes back, and the next month is three', { qty: s.qty, credit: S.balance('cus_1'), paid: S.cash / 100, compute: +compute.toFixed(2) });
  /* The same through Stripe's own page, if quantities were ever switched on there. */
  fresh(); compute = 0; const t = await buy(3); clock.at('2027-01-04T12:00:00Z'); t.qty = 153; await hook('customer.subscription.updated', S.sub(t)); await useAll();
  ok(compute < PER * 6, 'however the number was changed', compute);
}

section('Fewer seats start at the next renewal');
{
  fresh(); const s = await buy(8, 4); clock.days(10); const cash = S.cash;
  const q = await seats(5, true); ok(q.charge === null && q.from === s.end * 1000 && q.total.amount === 5 * SEAT, 'asked first: nothing now, and the day it starts', q);
  const r = await seats(5);
  ok(r.ok && r.seats === 8 && r.next.to === 5 && r.next.at === s.end * 1000 && s.qty === 5, 'Stripe will bill five; the eight paid for stay', r);
  ok(S.calls.some(c => c.method === 'POST' && c.p.get('proration_behavior') === 'none') && S.balance('cus_1') === 0 && S.cash === cash, 'nothing is charged and nothing credited', S.balance('cus_1'));
  await hook('customer.subscription.updated', S.sub(s)); await hook('customer.subscription.updated', S.sub(s));
  ok(W._teamSeatCount((await ent()).custom) === 8 && near(await cap(), PER * 8, 0.01), 'and hearing of it from Stripe takes no seat away today', (await ent()).custom);
  W.__setUser(async () => ({ email: ME, plan: 'team', teamId: 'team_1', teamRole: 'owner' })); const g = await (await W.teamGet(new Request('https://x/team/get'), env)).json();
  ok(g.team.seats.limit === 8 && g.team.seats.next.to === 5, 'the page is told both', g.team.seats);
  clock.at(new Date(s.end * 1000 + 1000).toISOString());
  ok(W._teamSeatCount((await ent()).custom) === 5 && (await (await W.teamGet(new Request('https://x/team/get'), env)).json()).team.seats.next === null, 'on the day, five - with no message from anybody', W._teamSeatCount((await ent()).custom));
  const i = await renew(s); ok(i.cash === 5 * SEAT && !(await ent()).custom.cut && await W._teamSeatsSold(env) === 5, 'five are billed, and counted', [i.cash, (await ent()).custom, await W._teamSeatsSold(env)]);
}

section('A smaller number can be taken back until its day');
{
  fresh(); const s = await buy(8); clock.days(5); await seats(5); const r = await seats(8);
  ok(r.ok && r.kept && s.qty === 8 && !(await ent()).custom.cut && S.cash === 8 * SEAT, 'kept: eight again, at no charge', [r, S.cash]);
  await seats(5); const cash = S.cash, up = await seats(10);
  ok(up.ok && s.qty === 10 && near(S.cash - cash, 2 * SEAT * ((s.end - Date.now() / 1000) / (s.end - s.start))) && !(await ent()).custom.cut, 'or raised past it: only the two new ones are charged for', [S.cash - cash, (await ent()).custom]);
  await seats(6); await seats(4); ok((await ent()).custom.cut.to === 4 && s.qty === 4 && W._teamSeatCount((await ent()).custom) === 10, 'the last number chosen is the one that starts', (await ent()).custom);
}

section('What cannot be done is refused before anything moves');
{
  const ask = seats, limited = []; const seatsAfter = async (n) => { clock.mins(1); return ask(n); };
  fresh(); const s = await buy(6, 5); for (let i = 0; i < 8; i++) limited.push((await ask(6)).status);
  ok(limited.slice(0, 6).every(x => x === 200) && limited[7] === 429, 'eight changes in a minute is not somebody choosing', limited); clock.mins(1);
  { const seats = seatsAfter;
  const few = await seats(4); ok(few.status === 409 && few.code === 'too_few' && few.taken === 5 && /Remove somebody/.test(few.error) && s.qty === 6, 'fewer seats than people', few);
  for (const n of [2, 501, 5.5, '7', null, undefined]) { const r = await seats(n); ok(r.status === 400 && r.min === 3 && r.max === 500, 'not a number of seats: ' + JSON.stringify(n), r); }
  S.decline = true; const dec = await seats(9); S.decline = false;
  ok(dec.status === 402 && dec.code === 'declined' && /not charged/.test(dec.error) && /Your card was declined/.test(dec.said) && s.qty === 6 && W._teamSeatCount((await ent()).custom) === 6, 'a declined card: nothing charged, nothing changed', [dec, s.qty]);
  S.fail = (m) => m === 'POST' ? 500 : 0; const low = await seats(5); ok(low.status === 502 && !(await ent()).custom.cut, 'Stripe refusing a smaller number leaves no trace of it', (await ent()).custom);
  S.fail = () => 500; ok((await seats(7)).status === 502, 'nor is anything guessed when it cannot be reached', 1); S.fail = () => 0;
  s.customer = 'cus_9'; ok((await seats(7)).code === 'no_subscription', 'never another customer’s', 1); s.customer = 'cus_1';
  s.status = 'past_due'; ok((await seats(7)).code === 'no_subscription', 'nor one that is not paid up', 1); s.status = 'active';
  const e = await ent(); await W.DB.put(env, 'ent', ME, Object.assign({}, e, { pastDueSince: Date.now() })); ok((await seats(7)).code === 'past_due', 'a payment that failed is put right first', 1);
  await W.DB.put(env, 'ent', ME, Object.assign({}, e, { lastEventSrc: 'paypal' })); ok((await seats(7)).code === 'not_here', 'a plan not billed by card is not changed here', 1);
  await W.DB.put(env, 'ent', ME, Object.assign({}, e, { plan: 'elite' })); ok((await seats(7)).status === 403, 'nor by somebody whose plan is not a team’s', 1); await W.DB.put(env, 'ent', ME, e);
  env.STRIPE_SECRET_KEY = ''; ok((await seats(7)).code === 'needs_service', 'nor with no payments connected', 1); env.STRIPE_SECRET_KEY = 'sk_test_x';
  W.__setUser(async () => null); ok((await seats(7)).status === 401, 'nor by nobody', 1);
  W.__setUser(async () => ({ email: 'p1@x.com', plan: 'team', teamId: 'team_1', teamRole: 'member', billingSubject: 'team:team_1' })); ok((await seats(7)).status === 403, 'nor by a member of the team', 1);
  }
}

section('No answer is not a no: the card may have been charged and the word lost');
{
  const posts = () => S.calls.filter(c => c.method === 'POST').length;
  fresh(); const s = await buy(5, 2); clock.days(3); let cash = S.cash;
  S.lose = (m) => m === 'POST' ? 'after' : ''; const a = await seats(8); S.lose = () => '';
  ok(a.ok && a.seats === 8 && a.paid.amount === S.cash - cash && s.qty === 8 && W._teamSeatCount((await ent()).custom) === 8, 'charged, and the answer never came: Stripe is asked again, and it is told as it is', [a, s.qty]);
  clock.mins(2); cash = S.cash; S.lose = (m) => m === 'POST' ? 'before' : ''; const b = await seats(9); S.lose = () => '';
  ok(b.status === 504 && b.code === 'unknown' && !/nothing was charged/i.test(b.error) && s.qty === 8 && W._teamSeatCount((await ent()).custom) === 8, 'never came back and nothing has changed yet: not known, and said so', b);
  clock.mins(2); S.lose = () => 'after'; S.fail = () => 0; const e0 = (await ent()).subId; let c; { const real = S.lose; let first = true; S.lose = (m) => m === 'GET' && first ? (first = false, '') : 'after'; c = await seats(9); S.lose = () => ''; }
  ok(c.code === 'unknown' && s.qty === 9 && W._teamSeatCount((await ent()).custom) === 8, 'and when Stripe cannot be asked either, AMV does not claim to know', [c, s.qty]);
  await hook('customer.subscription.updated', S.sub(s)); ok(W._teamSeatCount((await ent()).custom) === 9 && (await ent()).subId === e0, 'then its own message settles it: nine paid for, nine there', (await ent()).custom);
  clock.mins(2); const n = posts(); S.fail = (m) => m === 'POST' ? 500 : 0; const d = await seats(10); S.fail = () => 0;
  ok(d.status === 502 && /nothing was charged/.test(d.error) && s.qty === 9 && posts() === n + 1, 'an error Stripe answered with, and the number read again unchanged: that one is a no', d);
  clock.mins(2); S.lose = (m) => m === 'POST' ? 'after' : ''; const down = await seats(6); S.lose = () => '';
  ok(down.ok && down.next.to === 6 && s.qty === 6 && W._teamSeatCount((await ent()).custom) === 9, 'the same going down', down);
}

section('From a screen that is out of date, nothing is sold');
{
  fresh(); const s = await buy(5); clock.days(2); const cash = S.cash;
  const q = await seats(8, true); ok(q.diff.amount === 3 * SEAT && q.ends === s.end * 1000 && q.taken === 1 && q.people === 1, 'what three more come to a month, and the day it renews', q);
  await seats(7, { was: 5 }); clock.mins(1); const r = await seats(8, { was: 5 });
  ok(r.status === 409 && r.code === 'changed' && r.seats === 7 && s.qty === 7, 'three more than five, when there are seven: asked to look again', r);
  ok((await seats(8, { was: 7 })).ok && s.qty === 8 && S.cash > cash, 'and from the right number, it goes through', s.qty);
}

section('Seats in use are the people, and the ones who were invited');
{
  const invite = async (n) => (await (await W.teamInvite(new Request('https://x/team/invite', { method: 'POST', body: JSON.stringify({ email: n + '@x.com' }) }), env)).json());
  fresh(); const s = await buy(7, 3); clock.days(1); ok((await invite('ann')).ok && (await invite('bob')).ok, 'three people, two asked', 1);
  const no = await seats(4); ok(no.code === 'too_few' && no.taken === 5 && /counting the people who were invited/.test(no.error) && s.qty === 7, 'four would leave somebody who was asked without a seat', no);
  clock.mins(1); const yes = await seats(5); ok(yes.ok && yes.next.to === 5, 'five will do', yes);
  const more = await invite('cat'); ok(more.code === 'seat_limit' && /going down to 5 seats/.test(more.error) && more.seats.left === 0, 'and from that moment nobody is asked to a seat that is ending', more);
  /* The number and the last person at the same moment, whichever comes first. */
  let bad = []; for (let i = 0; i < 6; i++) {
    fresh(); const t = await buy(4, 3); clock.days(1); W.__setUser(async () => ({ email: ME, plan: 'team', teamId: 'team_1', teamRole: 'owner' }));
    const [down, join] = await Promise.all(i % 2 ? [seats(3), W._teamAddMember(env, 'team_1', 'new@x.com', 'member', { action: 'x', via: 'link' })] : [W._teamAddMember(env, 'team_1', 'new@x.com', 'member', { action: 'x', via: 'link' }), seats(3)].reverse());
    const rec = await team(), people = rec.members.length, on = rec.customCfg.cut ? rec.customCfg.cut.to : rec.customCfg.seats; if (people > on || (down.ok && !join.res) || t.qty !== on) bad.push({ people, on, down: down.code || 'ok', join: join.code || 'ok', qty: t.qty }); }
  ok(bad.length === 0, 'one seat fewer and one person more at the same moment: never both', bad);
}

section('The page is told what it needs to show only what works');
{
  const get = async (who = ME, role = 'owner') => { W.__setUser(async () => ({ email: who, plan: 'team', teamId: 'team_1', teamRole: role })); store.set('userteam:' + who, 'team_1'); return (await (await W.teamGet(new Request('https://x/team/get'), env)).json()).team.seats; };
  fresh(); const s = await buy(7, 4); const a = await get();
  ok(a.limit === 7 && a.max === 500 && a.used === 4 && a.left === 3 && a.fixed === '' && a.renews === s.end * 1000 && a.cycle === 'month', 'seats, the most there can be, who is in it, and the day it renews', a);
  const m = await get('p1@x.com', 'member'); ok(!('renews' in m) && !('fixed' in m), 'what it costs and when is for whoever pays', m);
  const e = await ent(); await W.DB.put(env, 'ent', ME, Object.assign({}, e, { pastDueSince: Date.now() })); ok((await get()).fixed === 'past_due', 'a payment to put right first', 1);
  await W.DB.put(env, 'ent', ME, Object.assign({}, e, { lastEventSrc: 'gift' })); ok((await get()).fixed === 'not_here', 'a plan that is not paid by card', 1);
  await W.DB.put(env, 'ent', ME, e); env.STRIPE_SECRET_KEY = ''; ok((await get()).fixed === 'needs_service', 'no payments connected', 1);
}

section('A year, and two presses at once');
{
  fresh(); const s = await buy(4, 1, { price: 'price_seat_y', every: 'year', minor: 20000 }); clock.at('2027-03-20T00:00:00Z');
  const q = await seats(6, true); ok(q.every === 'year' && q.total.amount === 6 * 20000 && near(q.charge.amount, 2 * 20000 * ((s.end - Date.now() / 1000) / (s.end - s.start))), 'charged for what is left of the year', q);
  await seats(6); ok(await cap() > PER * 4 && await cap() < PER * 6, 'with the part of this month', await cap()); clock.at('2027-04-06T00:00:00Z'); ok(near(await cap(), PER * 6, 0.01), 'and whole months after it', await cap());
  fresh(); const t = await buy(4); const both = await Promise.all([seats(6), seats(6)]);
  ok(both.filter(r => r.ok).length >= 1 && t.qty === 6 && Object.values(S.invoices).filter(i => i.reason === 'subscription_update').length === 1, 'pressed twice, charged once', both.map(r => r.code || 'ok'));
  /* While one change is on its way to Stripe, another waits. */
  clock.mins(2); await W._claimOnce(env, 'teamseats', ME, 60); const wait = await seats(9); ok(wait.status === 409 && wait.code === 'busy' && t.qty === 6, 'and one change at a time', wait); await W._releaseClaim(env, 'teamseats', ME); ok((await seats(9)).ok && t.qty === 9, 'then the next', t.qty);
  /* A dispute that is won gives back the team it was, not the smallest one there is. */
  fresh(); const d = await buy(12); const inv = S.invoices[d.latest], dp = { id: 'dp_1', charge: inv.charge, payment_intent: inv.pi, amount: 1, currency: 'usd' };
  await hook('charge.dispute.created', dp); ok((await ent()).plan === 'free', 'a dispute takes the plan away, even in the second it was bought', (await ent()).plan);
  clock.days(1); await hook('charge.dispute.closed', Object.assign({ status: 'won' }, dp)); ok((await ent()).plan === 'team' && W._teamSeatCount((await ent()).custom) === 12, 'twelve seats, not three', (await ent()).custom);
  ok(S.unpinned.length === 0, 'and every call named its version', S.unpinned);
}
if (report() > 0) process.exitCode = 1;
done();
