/* ============================================================
   CHANGING PLANS: WHAT HAPPENS TO WHAT WAS ALREADY PAID (Dec 21)

   The plan page said "Prorated at checkout". An upgrade is a NEW subscription
   at full price, and the one it replaced was ended with whatever was left of
   it gone. A plan paid through PayPal was worse: replaced, it was never ended
   at all, so both were billed.

   WHAT IS CREDITED: THE PART NOT USED - ITS DAYS OR ITS ALLOWANCE, WHICHEVER
   IS LESS. Stripe can credit the days by itself (`prorate`), and that was the
   first version of this. It would have been the most expensive line in AMV: a
   plan's cost is the AI it runs, and a new plan starts a new allowance, so
   somebody could use the whole of Elite on the first day, change to Pro and
   get ninety-seven percent of Elite back, then change up again, for ever. So
   the days are held against what the server's own meter says was used - the
   same counter the plan's ceiling and the refund rule read - and AMV states
   the amount itself, as credit on the Stripe customer, which Stripe takes off
   their next invoice.

   THE ORDER, chosen for what goes wrong halfway:
     1. what is owed is written on the entitlement in the same write that moves
        the plan (setEntitlement), so neither can be kept without the other;
     2. then, off the lock, the old plan is ended wherever it is billed, the
        credit is made, and it is read back from Stripe;
     3. anything that did not finish stays owed. The next event for the account
        tries again, and so does the daily sweep; after that the owner is told.

   A payment later disputed or refunded takes back the credit it became, and a
   dispute that is won gives it again.

   A partial refund made by hand in Stripe is not subtracted: it is the owner's
   own act on one invoice. PayPal cannot carry anything over, and the page says
   so before anything is paid. Not yet run against a live Stripe account.
   ============================================================ */
const PLAN_LEFT_KEEP = 6;                       // changes kept on the record, newest last
const PLAN_LEFT_TELL_AFTER = 3;                 // tries before the owner is told

function _planLeftWaiting(ent, before) {
  return !!(ent && Array.isArray(ent.planLeft)) && ent.planLeft.some(o => o && o.state === 'owed' && (+o.at || 0) < before);
}

/* WHERE A PLAN'S USE IS COUNTED: the counter its ceiling is held against, and
   the window that counter is for. The payer's own plan, so a seat on somebody
   else's team is not it; a team's owner spends from the team. */
async function _planMeter(env, em, ent, at) {
  const plan = _planOf(ent), custom = (ent && ent.custom) || null;
  const team = ent && ent.teamId ? await DB.get(env, 'team', ent.teamId) : null;
  const owns = !!team && String(team.ownerEmail || '').toLowerCase() === em;
  const subject = owns ? 'team:' + team.id : plan === 'family' ? 'family:' + em : em;
  const anchor = _periodAnchor(ent);
  return { key: 'cost:' + subject + ':' + _periodKeyFor(anchor, plan, custom), cap: +_monthlyCeilingUSD({ plan, customCfg: custom }) || 0,
           from: Date.parse(_periodStartISO(anchor || at, at) + 'T00:00:00Z'), to: _periodResetAtFor(anchor, plan, custom, at) };
}
/* What is to be settled for the plan `prev` was. Runs inside the entitlement's
   lock, so it reads AMV's own storage and nothing else. `carried`: both plans
   are counted on the same counter - a change on the day the period began - so
   what was used still counts against the new plan and is not taken twice. */
async function _planLeftOwed(env, em, prev, next) {
  const at = Date.now(), was = await _planMeter(env, em, prev, at), now = await _planMeter(env, em, next, at);
  return Object.assign({ sub: String(prev.subId), src: prev.lastEventSrc || 'stripe', at, state: 'owed', carried: was.key === now.key }, was);
}

/* The share of a paid period that was not used, 0..1. A month's allowance is
   worth its days or what is unspent of it, whichever is less; a yearly plan's
   later months have not begun, and are worth all of themselves. Days are timed
   from the minute it was paid, not from the midnight an allowance opens at, or
   changing your mind after five minutes would cost up to a day. */
function _planUnused(period, o, used) {
  const MONTH = 30.4375 * 86400000;
  const months = Math.max(1, Math.round((period.end - period.start) / MONTH));
  const from = months === 1 ? period.start : Math.max(period.start, o.from), to = months === 1 ? period.end : o.to;
  const later = Math.max(0, Math.min(months - 1, Math.round((period.end - to) / MONTH)));
  const days = Math.max(0, Math.min(1, (to - o.at) / Math.max(1, to - from)));
  return (later + Math.min(days, Math.max(0, 1 - used))) / months;
}

/* What is left of `sub`, in its currency's smallest unit: { amount, currency,
   why }. What was paid is read from Stripe's own invoices for this period, so
   a discount, a plan past due or one never paid for is worth what it was. */
async function _planLeftAmount(env, sub, o) {
  const period = _stripePeriod(sub);
  if (!(period.end > period.start)) throw new Error('Stripe did not say what period the plan is paid for');
  const list = await _stripeRead(env, 'invoices?' + new URLSearchParams({ subscription: sub.id, status: 'paid', limit: '100',
    'created[gte]': String(Math.floor(period.start / 1000) - 3600) }).toString());
  let paid = 0, currency = '';
  for (const inv of (list && list.data) || []) {
    paid += (+inv.total || 0) - (+inv.post_payment_credit_notes_amount || 0);
    currency = currency || String(inv.currency || '').toLowerCase();
  }
  if (!(paid > 0) || !currency) return { amount: 0, currency, why: 'unpaid' };
  const spent = o.carried || !(o.cap > 0) ? 0 : (+((await counter(env, o.key, { op: 'get' })).value) || 0) / o.cap;
  /* Rounded down, and to a ten where the currency has three decimals, which is
     what Stripe takes. */
  const step = _minorDigits(currency) === 3 ? 10 : 1;
  const amount = Math.floor(paid * _planUnused(period, o, spent) / step) * step;
  return { amount: Math.max(0, amount), currency, why: amount > 0 ? '' : 'used', used: Math.min(1, spent) };
}

/* Put `minor` on a Stripe customer's balance - below zero is credit - once for
   each `mark`, and read it back. A key Stripe forgets after a day is not
   enough for something tried again tomorrow, so what is already there is
   looked at first. */
async function _balanceMove(env, cust, minor, currency, mark, description) {
  const path = 'customers/' + encodeURIComponent(cust) + '/balance_transactions';
  const list = await _stripeRead(env, path + '?limit=100');
  let id = _stripeId(((list && list.data) || []).find(t => t && t.metadata && t.metadata.amv_mark === mark));
  if (!id) {
    const r = await fetchDeadline('https://api.stripe.com/v1/' + path, { method: 'POST',
      headers: { 'Authorization': 'Bearer ' + env.STRIPE_SECRET_KEY, 'Content-Type': 'application/x-www-form-urlencoded', 'Idempotency-Key': 'amv-' + mark },
      body: new URLSearchParams({ amount: String(minor), currency, description, 'metadata[amv_mark]': mark }).toString() });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.id) throw new Error('Stripe did not take the credit (' + r.status + ')');
    id = d.id;
  }
  const back = await _stripeRead(env, path + '/' + encodeURIComponent(id));
  if (!back || +back.amount !== minor) throw new Error('the credit did not read back');
  return id;
}

/* End one PayPal subscription: 'ended', 'already' (PayPal answers 422 when it
   is no longer billing, which is what was asked for) or 'failed'. */
async function _endPaypalSub(env, subId, reason) {
  if (!env.PAYPAL_CLIENT_ID || !env.PAYPAL_SECRET) return 'failed';
  try {
    const token = await _paypalToken(env);
    if (!token) return 'failed';
    const r = await fetchDeadline(`${_paypalBase(env)}/v1/billing/subscriptions/${encodeURIComponent(subId)}/cancel`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    });
    return r.ok ? 'ended' : r.status === 422 ? 'already' : 'failed';
  } catch (e) { return 'failed'; }
}

/* Settle one change: the old plan stops billing, and what is left of it is
   credited. Throws when it could not be finished; what it returns is written
   over the entry. */
async function _planLeftSettleOne(env, em, o) {
  if (o.src === 'paypal') {
    const how = await _endPaypalSub(env, o.sub, 'Replaced by another AMV plan');
    if (how === 'failed') throw Object.assign(new Error('PayPal did not end the plan'), { billing: true });
    audit(env, 'paypal_superseded_cancelled', { email: em, sub: o.sub, how });
    return { state: 'none', why: 'paypal' };
  }
  const sub = await _stripeRead(env, 'subscriptions/' + encodeURIComponent(o.sub));
  if (!sub) return { state: 'none', why: 'gone' };
  if (_SUB_STILL_BILLS.indexOf(String(sub.status || '')) >= 0) {
    const dr = await fetchDeadline('https://api.stripe.com/v1/subscriptions/' + encodeURIComponent(o.sub), { method: 'DELETE', headers: { 'Authorization': 'Bearer ' + env.STRIPE_SECRET_KEY } });
    if (!dr.ok) throw Object.assign(new Error('Stripe did not end the plan (' + dr.status + ')'), { billing: true });
    audit(env, 'stripe_superseded_cancelled', { email: em, sub: o.sub, kept: '' });
  }
  const left = await _planLeftAmount(env, sub, o);
  if (!(left.amount > 0)) return { state: 'none', why: left.why };
  const cust = (await env.AMV_KV.get(`stripecust:${em}`)) || _stripeId(sub.customer);
  const txn = await _balanceMove(env, cust, -left.amount, left.currency, 'left-' + o.sub, 'What was not used of your last plan');
  audit(env, 'plan_change_credited', { email: em, sub: o.sub, minor: left.amount, currency: left.currency });
  return { state: 'credited', amount: left.amount, currency: left.currency, cust, txn, moves: 1 };
}
async function _settlePlanLeft(env, email) {
  const em = String(email || '').toLowerCase();
  const ent = await DB.get(env, 'ent', em);
  for (const o of (ent && ent.planLeft) || []) {
    if (!o || o.state !== 'owed') continue;
    if (!(await _claimOnce(env, 'planleft', o.sub, 120))) continue;      // another event is settling it now
    let done = null, failed = null;
    try { done = await _planLeftSettleOne(env, em, o); }
    catch (e) { failed = e; }
    try {
      await _withEnt(env, em, (rec) => {
        const mine = ((rec && rec.planLeft) || []).find(x => x && x.sub === o.sub && x.state === 'owed');
        if (!mine) return null;
        if (done) { Object.assign(mine, done); for (const k of ['key', 'cap', 'from', 'to', 'carried']) delete mine[k]; }
        else mine.tries = (+mine.tries || 0) + 1;
        return rec;
      });
    } finally { await _releaseClaim(env, 'planleft', o.sub); }
    if (!failed) continue;
    const tries = (+o.tries || 0) + 1;
    audit(env, 'plan_change_unsettled', { email: em, sub: o.sub, tries, error: String((failed && failed.message) || failed).slice(0, 160) });
    /* Two plans billing at once is told at once. A credit is tried again first. */
    if (failed.billing || tries >= PLAN_LEFT_TELL_AFTER) {
      await alertOnce(env, 'plan_left_' + o.sub, failed.billing
        ? 'The plan ' + o.sub + ' of ' + em + ' was replaced but could not be ended at ' + (o.src === 'paypal' ? 'PayPal' : 'Stripe') + '. AMV tries again each day; end it there now if you can - this customer is being charged for two plans.'
        : em + ' changed plans and was told that what they had not used of the old one comes off their next payment, but the credit for ' + o.sub + ' has not gone through after ' + tries + ' tries (' + String(failed.message).slice(0, 120) + '). Check it in Stripe and add it by hand.', 1440);
    }
  }
}

/* The payment behind a credit was taken back (a dispute, a full refund), so
   the credit is; or a dispute was won, so it is given again. `to` is the state
   it should end in, so an event delivered twice changes nothing. */
async function _planLeftMove(env, email, sub, to) {
  const em = String(email || '').toLowerCase();
  if (!sub) return;
  const ent = await DB.get(env, 'ent', em);
  const o = ((ent && ent.planLeft) || []).find(x => x && x.sub === sub);
  if (!o) return;
  if (o.state === 'owed' && to === 'back') {
    await _withEnt(env, em, (rec) => { const m = rec.planLeft.find(x => x && x.sub === sub); if (!m || m.state !== 'owed') return null; m.state = 'none'; m.why = 'taken_back'; return rec; });
    return;
  }
  if (!(o.amount > 0) || o.state === to || (to === 'credited' && o.state !== 'back')) return;
  const n = (+o.moves || 1) + 1;
  await _balanceMove(env, o.cust, to === 'back' ? o.amount : -o.amount, o.currency, 'left-' + sub + '-' + n,
    to === 'back' ? 'Credit taken back: the payment behind it was returned' : 'Credit given again: the dispute was settled');
  await _withEnt(env, em, (rec) => { const m = rec.planLeft.find(x => x && x.sub === sub); if (!m) return null; m.state = to; m.moves = n; return rec; });
  audit(env, to === 'back' ? 'plan_credit_taken_back' : 'plan_credit_given_again', { email: em, sub, minor: o.amount, currency: o.currency });
}

/* GET /v1/billing/left - what is left of the plan this account pays for now,
   worked out the way it will be if they change this minute. Reads only. */
async function planLeft(request, env) {
  const user = await requireUser(request, env);
  if (!user) return json({ error: 'unauthorized' }, 401);
  /* How many people are on this plan with them: the others lose it when it ends. */
  const team = user.teamId && user.teamRole === 'owner' ? await DB.get(env, 'team', user.teamId) : null;
  const people = team ? (team.members || []).length : 1;
  const none = (why) => json({ ok: true, credit: null, why, people });
  const ent = (await DB.get(env, 'ent', user.email)) || {};
  const subId = String(ent.subId || '');
  /* A seat-holder may be paying for a plan of their own as well. */
  if (!subId || !(_planPriceUSD(_planOf(ent), ent.custom) > 0)) return none(user.teamId && user.teamRole !== 'owner' ? 'team_member' : 'no_plan');
  if (ent.lastEventSrc === 'paypal') return none('paypal');
  if (!env.STRIPE_SECRET_KEY) return none('needs_service');
  const blocked = await guardAction(env, `planleft:${user.email}`, 20, 200, 'plan quotes');
  if (blocked) return blocked;
  try {
    const sub = await _stripeRead(env, 'subscriptions/' + encodeURIComponent(subId));
    const cust = await env.AMV_KV.get(`stripecust:${user.email}`), owner = _stripeId(sub && sub.customer);
    if (!sub || (cust && owner && owner !== cust)) return none('no_plan');
    if (sub.status !== 'active') return none(sub.status === 'past_due' || sub.status === 'unpaid' ? 'past_due' : 'no_plan');
    const at = Date.now(), m = await _planMeter(env, user.email, ent, at);
    /* A new plan's window opens today, so a period that began today is the same one. */
    const left = await _planLeftAmount(env, sub, Object.assign({ at, carried: m.key.endsWith(':' + new Date(at).toISOString().slice(0, 10)) }, m));
    if (!(left.amount > 0)) return none(left.why === 'used' ? 'used' : 'none');
    /* The shape the plan page's own quotes have (public config `prices`). */
    return json({ ok: true, credit: { amount: left.amount, currency: left.currency, exp: _minorDigits(left.currency) }, plan: _planOf(ent) });
  } catch (e) {
    audit(env, 'plan_left_unreadable', { email: user.email, error: String((e && e.message) || e).slice(0, 160) });
    return none('unreadable');
  }
}
