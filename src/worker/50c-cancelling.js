/* ============================================================
   CANCELLING, WHATEVER IT IS PAID WITH (Dec 22)

   "Cancel subscription" opened the payment company's own page. Stripe's is not
   there until somebody switches it on in the Stripe account, so the first
   customer who wanted to leave would have read "could not open billing"; and
   whoever pays through PayPal has no Stripe page at all. Cancelling at PayPal
   itself ended the plan the same minute, though the Billing screen and the
   Terms both say it goes on to the end of what was paid for.

   So it is done here, in one press. Whoever takes the payment is told to stop,
   what they answer is read, and only that is shown:

     STRIPE has "at the end of the period", and that is what is asked for. It can
     be undone until the day. EXCEPT when the last payment failed: Stripe goes on
     trying the card until the period ends, so somebody could be charged after
     they had cancelled. Nothing is paid for then, so it ends at once.

     PAYPAL has no such thing: a cancelled subscription is over there and then,
     for good. Nothing more is taken, and AMV keeps the plan going to the day it
     is paid to. The same when it is cancelled on PayPal's own site.
   ============================================================ */

/* The day a PayPal plan is paid to: what PayPal says, else a month after the
   last payment PayPal or AMV knows of (what is sold through PayPal is monthly),
   on the same day of the month, as PayPal bills. 0 when nobody can say. */
function _paypalPaidTo(sub, ent) {
  const b = (sub && sub.billing_info) || {}, at = (t) => Date.parse(t || '') || 0, next = at(b.next_billing_time);
  if (next) return next;
  const last = at(b.last_payment && b.last_payment.time) || +(ent && ent.renewedAt) || 0;
  if (!last) return 0;
  const d = new Date(last), day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d.getTime();
}
/* What a PayPal payment says about the next one. */
const _paypalRenews = (sub, paidAt) => ({ autoRenew: true, renewsAt: _paypalPaidTo(sub, { renewedAt: paidAt }), cycle: 'month' });
/* Cancelled at PayPal, or given back only to its paid day (`endsThen`, 50e), and
   that day has come. _planOf asks this on
   every read, so the plan ends on its day whether or not anything runs that day;
   the daily sweep tidies the record. */
const _paidOut = (ent) => !!ent && ent.autoRenew === false && (ent.lastEventSrc === 'paypal' || ent.endsThen === true) && +ent.renewsAt > 0 && Date.now() >= +ent.renewsAt;

/* PayPal takes nothing more for `subId`: the plan goes on to `paidTo`, or ends now
   when that is not ahead, or when the last payment failed. */
async function _paypalStopped(env, email, subId, paidTo, eventAt) {
  let keeps = 0;
  await _withEnt(env, email, (e) => {
    if (!e || e.lastEventSrc !== 'paypal' || e.subId !== subId || e.pastDueSince || !(_planPriceUSD(e.plan, e.custom) > 0)) return null;
    if (e.autoRenew === false && +e.renewsAt > Date.now()) { keeps = +e.renewsAt; return null; }      // noted when it was cancelled here
    if (!(paidTo > Date.now())) return null;
    e.autoRenew = false; e.renewsAt = keeps = paidTo; e.cycle = 'month';
    return e;
  });
  if (keeps) audit(env, 'paypal_plan_ends_on_its_day', { email, sub: subId, on: keeps });
  else await setEntitlement(env, email, 'free', { source: 'paypal', canceled: true, eventAt, sub: subId });
  return keeps;
}

/* One of PayPal's own records as it is now, null when there is none; it throws
   when PayPal could not be asked. */
async function _paypalGet(env, path) {
  const token = env.PAYPAL_CLIENT_ID && env.PAYPAL_SECRET ? await _paypalToken(env) : null;
  if (!token) throw new Error('PayPal could not be asked');
  const r = await fetchDeadline(_paypalBase(env) + '/' + path, { headers: { 'Authorization': `Bearer ${token}` } });
  if (r.status === 404 || r.status === 410) return null;
  if (!r.ok) throw new Error('PayPal answered ' + r.status);
  return await r.json();
}
const _paypalSub = (env, id) => _paypalGet(env, 'v1/billing/subscriptions/' + encodeURIComponent(id));
const _PAYPAL_OVER = new Set(['CANCELLED', 'EXPIRED']);

/* The same four things can go wrong with either of them, said the same way. */
const _PAY_SAY = {
  away: 'Our payment processor could not be reached, so nothing was changed. Try again in a moment.',
  refused: 'Our payment processor did not make the change, so nothing was changed. Try again in a moment.',
  unknown: 'AMV could not confirm whether this was done. Open this page again in a few minutes and look before you press it again.',
};

/* Stripe told to renew, or not to. Returns { sub } as Stripe now has it, or
   { ended: true }, or a refusal: { code, error, status }. */
async function _stripeRenews(env, email, subId, on) {
  const no = (code, error, status, more) => Object.assign({ code, error, status }, more);
  const custId = await env.AMV_KV.get(`stripecust:${email}`);
  const theirs = (s) => { const c = _stripeId(s && s.customer); return !!(custId && c && custId !== c); };
  const stranger = (s, when) => {
    audit(env, 'autorenew_customer_mismatch', { email, sub: subId, expected: custId, got: _stripeId(s && s.customer), when });
    return no('forbidden', 'That subscription does not belong to this account.', 403);
  };
  const path = 'subscriptions/' + encodeURIComponent(subId);
  const ask = (method, body) => fetchDeadline('https://api.stripe.com/v1/' + path, { method, body,
    headers: { 'Authorization': 'Bearer ' + env.STRIPE_SECRET_KEY, 'Content-Type': 'application/x-www-form-urlencoded' } }).catch(() => null);

  /* ASKED BEFORE IT IS TOUCHED, NOT AFTER. This check used to run on the answer
     to the UPDATE - which refused, having already written to whosever
     subscription it was. A record of ours is recoverable; somebody else's
     cancelled subscription is not. */
  let cur;
  try { cur = await _stripeRead(env, path); }
  catch (e) { return no('stripe_error', _PAY_SAY.away, 502); }
  if (!cur) return no('no_subscription', 'The subscription for this plan could not be found.', 404);
  if (theirs(cur)) return stranger(cur, 'before');

  /* The card is being tried again, and would be until the period ends. */
  const now = !on && (cur.status === 'past_due' || cur.status === 'unpaid');
  const done = (s) => now ? !s || s.status === 'canceled' : !!s && !s.cancel_at_period_end === on;
  const r = now ? await ask('DELETE') : await ask('POST', new URLSearchParams({ cancel_at_period_end: on ? 'false' : 'true' }).toString());
  const d = r ? await r.json().catch(() => null) : null;
  if (r && !r.ok && r.status < 500) { audit(env, 'autorenew_refused', { email, sub: subId, say: String((d && d.error && d.error.message) || r.status).slice(0, 200) }); return no('stripe_error', _PAY_SAY.refused, 502); }
  let sub = r && r.ok ? d : null;
  /* No answer is not a no (LESSONS 728): what it is now is asked. */
  if (!sub) {
    try { sub = await _stripeRead(env, path); }
    catch (e) { return no('unknown', _PAY_SAY.unknown, 504); }
    if (!done(sub)) return no('stripe_error', _PAY_SAY.refused, 502);
  }
  if (sub && theirs(sub)) return stranger(sub, 'after');
  return now ? { ended: true } : { sub };
}

/* POST /v1/billing/cancel - whoever pays, for the plan they pay for. */
async function billingCancel(request, env) {
  const user = await requireUser(request, env);
  if (!user) return json({ error: 'unauthorized' }, 401);
  const sp = await guardAction(env, `cancelplan:${user.email}`, 6, 40, 'cancellations');
  if (sp) return sp;
  const no = (code, error, status) => json({ ok: false, code, error }, status);
  const ent = (await DB.get(env, 'ent', user.email)) || {}, subId = String(ent.subId || '');
  if (!(_planPriceUSD(_planOf(ent), ent.custom) > 0) && !ent.pastDueSince) return no('no_plan', 'There is no plan on this account that is paid for here, so there is nothing to cancel.', 404);
  if (!subId || (ent.lastEventSrc !== 'stripe' && ent.lastEventSrc !== 'paypal')) return no('not_here', 'There is no plan on this account that is paid for here, so there is nothing to cancel.', 409);
  if (!(ent.lastEventSrc === 'stripe' ? env.STRIPE_SECRET_KEY : env.PAYPAL_CLIENT_ID && env.PAYPAL_SECRET)) return no('needs_service', 'Payments are not connected here yet, so nothing can be charged and your plan has not changed.', 503);
  /* PayPal's cannot be started again, so what is written here is how it is. A
     card's can, from Stripe's own page, so Stripe is asked every time. */
  if (ent.autoRenew === false && ent.lastEventSrc === 'paypal') return json({ ok: true, already: true, renewal: _renewalState(ent) });
  const told = async (what) => { audit(env, 'plan_cancelled', Object.assign({ email: user.email, sub: subId, by: ent.lastEventSrc }, what)); await _userEvent(env, request, user.email, 'plan_cancelled', what); };

  if (ent.lastEventSrc === 'stripe') {
    const out = await _stripeRenews(env, user.email, subId, false);
    if (out.code) return no(out.code, out.error, out.status);
    return await _stripeRenewsNoted(env, user.email, subId, false, out, told);
  }

  const out = await _paypalCancels(env, user.email, ent, 'Cancelled in AMV');
  if (out.code) return no(out.code, out.error, out.status);
  await told(out.keeps ? { until: out.keeps } : { ended: true });
  return json({ ok: true, ended: !out.keeps, renewal: out.keeps ? { autoRenew: false, renewsAt: out.keeps, cycle: 'month', manageable: false } : null });
}

/* PayPal told to take nothing more: { keeps }, the day the plan goes on to and 0
   when it ended now, or a refusal like the one above. */
async function _paypalCancels(env, email, ent, reason) {
  const no = (code, error, status) => ({ code, error, status }), subId = String(ent.subId || '');
  let sub;
  try { sub = await _paypalSub(env, subId); }
  catch (e) { return no('unreachable', _PAY_SAY.away, 502); }
  const owner = _paypalNamed(sub && sub.custom_id).email;
  if (owner && owner !== email) { audit(env, 'paypal_cancel_mismatch', { email, sub: subId }); return no('forbidden', 'That subscription does not belong to this account.', 403); }
  /* Read first: PayPal drops the next payment's date with the subscription. */
  const paidTo = _paypalPaidTo(sub, ent);
  if (sub && !_PAYPAL_OVER.has(sub.status)) {
    const how = await _endPaypalSub(env, subId, reason);
    let after; try { after = await _paypalSub(env, subId); } catch (e) { after = undefined; }
    if (after === undefined && how === 'failed') return no('unknown', _PAY_SAY.unknown, 504);
    if (after && !_PAYPAL_OVER.has(after.status)) return no('not_cancelled', _PAY_SAY.refused, 502);
  }
  return { keeps: await _paypalStopped(env, email, subId, paidTo, Date.now()) };
}

/* What Stripe answered, written down as it is - never as it was asked for. */
async function _stripeRenewsNoted(env, email, subId, on, out, told) {
  if (out.ended) {
    await setEntitlement(env, email, 'free', { source: 'stripe', canceled: true, deleted: true, eventAt: Date.now(), sub: subId });
    await told({ ended: true });
    return json({ ok: true, ended: true, renewal: null });
  }
  const rn = _renewalFromSub(out.sub), renews = !out.sub.cancel_at_period_end;
  await _withEnt(env, email, (e) => {
    if (!e || e.subId !== subId) return null;
    e.autoRenew = renews;
    if (rn) { e.renewsAt = rn.renewsAt; if (rn.cycle) e.cycle = rn.cycle; }
    return e;
  });
  await told({ on: renews, until: rn ? rn.renewsAt : 0 });
  return json({ ok: true, ended: false, renewal: Object.assign({ autoRenew: renews, renewsAt: 0, cycle: '' }, rn, { manageable: true }) });
}
