/* ============================================================
   MONEY SENT BACK (Dec 22)

   A refund in full and a chargeback both end the plan the money was for. That
   much was there for cards. Four things around it were wrong:

     THE SUBSCRIPTION WENT ON. AMV took the plan away and left the payment
     company charging for it, so whoever had been given their money back was
     charged again a month later. And because it was still alive there, turning
     renewal off made Stripe report a live subscription, which gave the plan
     back: a year, refunded and then free.

     ANY CHARGE SENT BACK IN FULL ENDED THE PLAN - an old month's, or the one
     for a seat added by mistake - while the plan itself was paid for.

     A CHARGEBACK PUTS THE ACCOUNT ON HOLD, and a newer plan on it went on
     charging somebody who could use none of it.

     A DISPUTE THAT AMV WON gave nothing back once the subscription had ended,
     though the money for those days had been kept.

   One rule, whoever takes the payment: a plan ends when the payment that pays
   for it NOW is sent back, and what is not given is not charged for.
   ============================================================ */

/* What a card payment that was sent back had paid for: '' for the plan as it is
   now, 'over' for a month or a year that has ended, 'part' for seats added in
   the middle of one. An invoice nobody can read is taken for the plan's. */
function _refundSpares(inv) {
  if (!inv) return '';
  if (inv.billing_reason === 'subscription_update') return 'part';
  const end = 1000 * (+((_invoiceLine(inv) || {}).period || {}).end || 0);
  return end && end <= Date.now() ? 'over' : '';
}

/* Stop `sub` being charged for, now. Throws when that is not certain: whoever
   told AMV about the payment then delivers it again, and this runs again. */
async function _stopCharging(env, { email, src, sub, why }) {
  let over = false;
  try {
    if (src === 'paypal') over = (await _endPaypalSub(env, sub, 'The payment was returned')) !== 'failed';
    else {
      const s = await _stripeRead(env, 'subscriptions/' + encodeURIComponent(sub));
      over = !s || _SUB_STILL_BILLS.indexOf(String(s.status || '')) < 0;
      if (!over) over = (await fetchDeadline('https://api.stripe.com/v1/subscriptions/' + encodeURIComponent(sub), { method: 'DELETE', headers: { 'Authorization': 'Bearer ' + env.STRIPE_SECRET_KEY } })).ok;
    }
  } catch (e) { audit(env, 'charging_not_stopped', { email, sub, error: String((e && e.message) || e).slice(0, 160) }); }
  if (over) { audit(env, 'charging_stopped', { email, sub, by: src, why }); return; }
  await alertOnce(env, 'not_stopped_' + sub, 'The money for ' + sub + ' of ' + email + ' was sent back and their plan has ended, but ' + (src === 'paypal' ? 'PayPal' : 'Stripe')
    + ' has not confirmed that it stopped charging them. AMV tries again; end it there now if you can.', 360);
  throw new Error('the subscription could not be ended');
}

/* Nothing more is taken for the plan this account has; it goes on to the day it
   is paid to. */
async function _planNotRenewed(env, email) {
  const ent = (await DB.get(env, 'ent', email)) || {}, sub = String(ent.subId || ''), paypal = ent.lastEventSrc === 'paypal';
  if (!sub || ent.autoRenew === false || !(_planPriceUSD(_planOf(ent), ent.custom) > 0)) return;
  const out = paypal ? await _paypalCancels(env, email, ent, 'The account is on hold') : await _stripeRenews(env, email, sub, false);
  if (out.code && out.code !== 'no_subscription') throw new Error('renewal could not be turned off (' + out.code + ')');
  if (!paypal && !out.code) await _stripeRenewsNoted(env, email, sub, false, out, async () => {});
  audit(env, 'renewal_stopped_on_hold', { email, sub });
}

/* The payment that pays for a plan was sent back: `kind` is 'refund' or
   'dispute', `payment` what it is counted under, once. It is timed now and not
   when the message was written: what the payment had paid for was just asked, so
   a message in between cannot outrank it. Every step can be done twice, because a
   step that fails has the message delivered again. */
async function _planPaidBack(env, { email, src, sub, payment, kind, amount, currency, note, closed }) {
  const had = (await DB.get(env, 'ent', email)) || {};
  const now = await setEntitlement(env, email, 'free', { source: src, [kind === 'dispute' ? 'disputed' : 'refunded']: true, eventAt: Date.now(), ...(sub ? { sub } : {}) });
  /* It may not speak again: a message from before the money went back, delivered
     late, gave the plan back - or took over one bought somewhere else since. */
  if (sub) await _withEnt(env, email, (e) => {
    const was = (e && e.retiredSubs) || [];
    if (!e || was.includes(sub)) return null;
    e.retiredSubs = was.concat(sub).slice(-ENT_MAX_RETIRED);
    return e;
  });
  await _planLeftMove(env, email, sub, 'back');
  await _onceOrRetry(env, 'plan' + kind, payment, CLAIM_ONCE_TTL_S, async () => {
    await _abuseRecord(env, email, kind, Object.assign({ chargeId: payment, amount }, note));
    audit(env, kind === 'dispute' ? 'chargeback' : 'refund', Object.assign({ email, amount, charge: payment }, note));
    /* Nobody answers a dispute for the owner, and one left alone is lost. */
    const by = +(note && note.answerBy) || 0;
    if (kind === 'dispute' && !closed) await alertOnce(env, 'disputed_' + payment, email + ' disputed a payment of ' + _fromMinor(amount, currency) + ' ' + String(currency || 'usd').toUpperCase() + ' at ' + (src === 'paypal' ? 'PayPal' : 'Stripe')
      + '. Their plan has ended, nothing more is charged and the account is on hold. Answer it there' + (by ? ' by ' + new Date(by).toISOString().slice(0, 10) : '') + ', or the money is lost.', 1440);
  });
  /* A charge that does not name its subscription ends the plan the account has. */
  const stop = sub || (now && now.plan === 'free' && had.lastEventSrc === src ? had.subId : '');
  if (stop) await _stopCharging(env, { email, src, sub: stop, why: kind });
  if (((await DB.get(env, 'ent', email)) || {}).blocked) await _planNotRenewed(env, email);
}

/* A DISPUTE THAT AMV WON, or a question from the bank that never became one: the
   money was kept, so the days it paid for are given back - to their end and no
   further, because the subscription ended with the dispute. */
async function _disputeKept(env, { email, sub, outcome }) {
  await _planLeftMove(env, email, sub, 'credited');
  const truth = await _stripeSubTruth(env, sub);
  const live = truth.plan !== 'free', left = !live && truth.was !== 'free' && truth.end > Date.now();
  if (!live && !left) return audit(env, 'dispute_won_nothing_live', { email, sub, status: truth.status });
  await _withEnt(env, email, (e) => { if (!e || !(e.retiredSubs || []).includes(sub)) return null; e.retiredSubs = e.retiredSubs.filter(x => x !== sub); return e; });
  await setEntitlement(env, email, live ? truth.plan : truth.was, Object.assign({ source: 'stripe', sub, eventAt: Date.now(), periodAt: truth.periodAt, custom: truth.custom, reinstated: 'dispute_' + outcome },
    left ? { autoRenew: false, renewsAt: truth.end, endsThen: true } : {}));
  audit(env, 'dispute_won_reinstated', { email, plan: live ? truth.plan : truth.was, sub, until: left ? truth.end : 0 });
}
/* The hold a dispute put on the account, once it is settled. Lifted when AMV kept
   the money and nothing else is open or lost, so that what was paid for can be
   used. Buying again still waits for a person - unless the bank only asked, which
   was never a chargeback. */
async function _disputeSettled(env, email, id, outcome) {
  const kept = outcome === 'won' || outcome === 'warning_closed';
  let lift = false;
  await _withKind(env, 'abuse', email, (r) => {
    if (!r) return null;
    r.open = (r.open || []).filter(x => x !== id);
    if (outcome === 'lost') r.lost = (+r.lost || 0) + 1;
    if (outcome === 'warning_closed') r.disputes = Math.max(0, (+r.disputes || 0) - 1);
    r.events = (r.events || []).concat({ kind: 'dispute_' + outcome, at: Date.now(), dispute: id }).slice(-50);
    lift = kept && !r.open.length && !r.lost;
    if (lift && r.blockedReason === 'chargeback' && r.disputes < ABUSE_DISPUTE_BLOCK) { r.blocked = false; r.clearedAt = Date.now(); }
    return r;
  });
  if (!lift) return;
  await _withEnt(env, email, (e) => {
    if (!e || e.blockedReason !== 'chargeback') return null;
    delete e.blocked; delete e.blockedReason; delete e.blockedAt;
    return e;
  });
  audit(env, 'hold_lifted', { email, dispute: id, outcome });
}
