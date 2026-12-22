/* ============================================================
   WHAT PAYPAL SAYS, AND WHAT IT MEANS FOR A PLAN (Dec 22)

   Every message was read for the customer in one place: `custom_id`, the name
   AMV writes on a SUBSCRIPTION. A payment does not promise to carry it. It names
   the subscription it was taken under, and a refund names only the payment. So
   the first month worked, because an activation is a message about the
   subscription, and from the second nobody was listening: somebody paying every
   month was told on day 43 that the renewal could not be confirmed, was on Free a
   week later, and was still being charged. A refund, or money PayPal took back,
   changed nothing at all.

   So each message is followed back to its subscription, as PayPal has it now:
   that says whose it is, which plan, and what has been paid. And two rules:

     A PLAN STARTS WITH A PAYMENT, NOT WITH A STATUS. PayPal calls a subscription
     active as soon as it is agreed to; the first payment is taken after that, and
     can fail. The plan was given on the word "active", with a week of grace after
     the failure, to anybody who agreed with nothing in their account.

     MONEY SENT BACK is one rule for cards and PayPal (50e-money-sent-back.js).

   What cannot be matched is written down and the owner is told: never dropped.
   Not yet run against a live PayPal account.
   ============================================================ */

/* AMV's name for whoever a subscription is for: "email|plan". */
function _paypalNamed(custom) {
  const s = String(custom || ''), cut = s.lastIndexOf('|');
  return { email: (cut < 0 ? s : s.slice(0, cut)).trim().toLowerCase(), claimed: cut < 0 ? '' : s.slice(cut + 1) };
}
/* An amount, and a payment, in either of the two shapes PayPal keeps them in. */
const _paypalSum = (a) => ({ amount: Math.abs(+((a && (a.total || a.value)) || 0)), currency: String((a && (a.currency || a.currency_code)) || 'USD') });
const _paypalPayment = (p) => p && Object.assign({ id: String(p.id || ''), sub: String(p.billing_agreement_id || ''), custom: p.custom_id || p.custom || '',
  allBack: /^refunded$/i.test(p.state || p.status || ''), at: Date.parse(p.create_time || '') || 0 }, _paypalSum(p.amount));

/* The payment for one month of a subscription, by a name both sides can work out. */
const _paypalChargeId = (sub, at) => 'paypal:' + sub + ':' + new Date(at).toISOString().slice(0, 7);
/* Whether a payment taken `at` still pays for today, and when the last one that
   does was taken; 0 when none does. */
const _paypalCovers = (at) => at > 0 && _paypalPaidTo(null, { renewedAt: at }) > Date.now();
function _paypalPaidAt(sub) {
  const at = Date.parse((((sub && sub.billing_info) || {}).last_payment || {}).time || '') || 0;
  return _paypalCovers(at) ? at : 0;
}

/* What a message is about: { id, sub, of, email, claimed }. `of` is the payment a
   refund was for. Throws when PayPal cannot be asked, so it is sent again. */
async function _paypalAbout(env, type, r) {
  if (/^BILLING\.SUBSCRIPTION\./.test(type)) {
    const sub = r.custom_id ? r : (r.id && await _paypalSub(env, r.id)) || r;
    return Object.assign({ id: String(r.id || ''), sub, of: null }, _paypalNamed(sub.custom_id));
  }
  const link = (rel) => String(((r.links || []).find(l => l && l.rel === rel) || {}).href || ''), last = (href) => href.split('?')[0].split('/').pop();
  let of = null;
  if (!/COMPLETED|DENIED/.test(type)) {
    const up = link('up'), sale = r.sale_id || last(link('sale')) || (type === 'PAYMENT.SALE.REVERSED' && !r.billing_agreement_id ? r.id : '');
    const path = sale ? 'v1/payments/sale/' + encodeURIComponent(sale) : /\/v2\/payments\/captures\//.test(up) ? 'v2/payments/captures/' + encodeURIComponent(last(up)) : '';
    /* The first is being retired by PayPal, and the second does not name the
       subscription: it still names the customer. */
    of = path ? _paypalPayment((await _paypalGet(env, path)) || (sale && await _paypalGet(env, 'v2/payments/captures/' + encodeURIComponent(sale)))) : null;
  }
  const id = String(r.billing_agreement_id || (of && of.sub) || ''), sub = id ? await _paypalSub(env, id) : null;
  return Object.assign({ id, sub, of }, _paypalNamed((sub && sub.custom_id) || r.custom_id || r.custom || (of && of.custom)));
}

/* A payment that pays for today: the plan it was for starts, or goes on; false when
   AMV cannot tell which. `at` is when the message was written, `paidAt` when the
   money was taken. */
async function _paypalPaid(env, { id, sub, email, claimed }, at, paidAt, what) {
  const planId = String((sub && sub.plan_id) || ''), tier = _paypalTierOf(env, planId, claimed);
  if (!tier) {
    /* Paid, and AMV cannot tell what for. Never guess a tier - guessing high
       gives away product and guessing low shortchanges somebody who paid. It is
       a real failure and it needs a human. */
    audit(env, 'paypal_unmapped_plan', { email, planId, claimed });
    await alertOnce(env, 'paypal_unmapped', 'A PayPal payment arrived for a plan AMV cannot map to a tier (plan_id: ' + (planId || 'none')
      + '). The customer has PAID and has NOT been granted anything. Check PAYPAL_PLAN_PRO / _ELITE / _ULTRA match the billing plans in PayPal.', 60);
    return false;
  }
  const next = _paypalRenews(sub, paidAt), cur = await DB.get(env, 'ent', email);
  /* One whose plan has ended for good. Mostly an old message; if PayPal is still
     taking money for it, that is stopped again and what it took is the owner's to
     send back. */
  if (id && ((cur && cur.retiredSubs) || []).includes(id)) {
    audit(env, 'payment_for_an_ended_plan', { email, sub: id, event: what });
    await _pendDone(env, id);
    if (sub && sub.status === 'ACTIVE') {
      await alertOnce(env, 'paypal_ended_' + id, 'PayPal took a payment from ' + email + ' for a plan that had ended (' + id + '). AMV is telling it to stop. Send that payment back in PayPal.', 1440);
      await _stopCharging(env, { email, src: 'paypal', sub: id, why: 'ended' });
    }
    return true;
  }
  /* Paid by something else until now: this subscription takes the plan over, or
     the end of the old one would end what this one pays for. */
  if (!cur || cur.plan !== tier || cur.pastDueSince || (id && cur.subId !== id)) await setEntitlement(env, email, tier, Object.assign({ source: 'paypal', eventAt: at, sub: id }, next));
  /* AMV-202: a renewal touch-up is still an entitlement write, and a webhook is
     exactly when another one is likely to be in flight. */
  else await _withEnt(env, email, (rec) => {
    if (!rec) return null;
    rec.renewedAt = Date.now();
    delete rec.pastDueSince;
    if (rec.autoRenew !== false) Object.assign(rec, next);      // a late message never revives a cancelled one
  });
  audit(env, 'paypal_grant', { email, plan: tier, event: what });
  await _clearPastDue(env, email, id);
  await _pendDone(env, id);          // finished the normal way: the sweep has nothing to chase
  return true;
}

/* A payment sent back, by the owner (`refund`) or by PayPal (`dispute`). A card's
   rule: only all of the payment that pays for today ends the plan. */
async function _paypalBack(env, { id, of, email }, r, kind, plan) {
  const back = _paypalSum(r.amount), what = Object.assign({ provider: 'paypal', email, sub: id }, back);
  await _recordTxn(env, Object.assign({ id: 'pp_' + r.id, provider: 'paypal', email, kind: plan, status: 'returned', ref: String(r.id || '') }, back));
  if (kind === 'refund') await _refundAnswered(env, email, Object.assign({ id: String(r.id || ''), status: 'succeeded' }, back));
  if (kind === 'refund' && of && !of.allBack && back.amount < of.amount) return audit(env, 'refund_partial', Object.assign(what, { of: of.amount }));
  if (kind === 'refund' && of && of.at && !_paypalCovers(of.at)) return audit(env, 'refund_plan_kept', Object.assign(what, { why: 'over' }));
  await DB.put(env, 'refunddone', _paypalChargeId(id, (of && of.at) || Date.now()), { at: Date.now(), email, refund: String(r.id || ''), why: 'paypal' });
  await _pendDone(env, id);
  await _planPaidBack(env, { email, src: 'paypal', sub: id, payment: (of && of.id) || String(r.id || ''), kind, amount: Math.round(back.amount * Math.pow(10, _minorDigits(back.currency))), currency: back.currency, note: { by: 'paypal' } });
}

/* One message, acted on. `at` is when PayPal wrote it. */
const _PAYPAL_HEARD = /^(BILLING\.SUBSCRIPTION\.(ACTIVATED|RE-ACTIVATED|CANCELLED|EXPIRED|SUSPENDED|PAYMENT\.FAILED)|PAYMENT\.SALE\.(COMPLETED|DENIED|REFUNDED|REVERSED)|PAYMENT\.CAPTURE\.REFUNDED)$/;
async function _paypalSays(env, evt, at) {
  const what = String(evt.event_type || ''), r = evt.resource || {};
  if (!_PAYPAL_HEARD.test(what)) return;
  const a = await _paypalAbout(env, what, r), { id, email } = a;
  if (!email) {
    /* AMV sells nothing at PayPal outside a subscription, so a payment that names
       none is somebody else's business. Anything more is a person's to look at. */
    if (!id && /COMPLETED|DENIED/.test(what)) return audit(env, 'paypal_not_a_plan', { payment: String(r.id || '') });
    return await _paymentReview(env, evt, 'paypal_owner_unknown', { sub: id, payment: String(r.sale_id || r.id || '') });
  }
  const plan = _paypalTierOf(env, a.sub && a.sub.plan_id, a.claimed) || 'plan';

  if (what === 'PAYMENT.SALE.COMPLETED') {
    const paid = _paypalPayment(r);
    if (paid.amount) await _recordTxn(env, { id: 'pp_' + paid.id, provider: 'paypal', email, amount: paid.amount, currency: paid.currency, kind: plan, status: 'succeeded', ref: paid.id });
    /* An old message about an old payment does not pay for today. */
    const now = _paypalCovers(paid.at || at) ? paid.at || at : _paypalPaidAt(a.sub);
    return now ? await _paypalPaid(env, a, at, now, what) : audit(env, 'paypal_payment_over', { email, sub: id, payment: paid.id });
  }
  if (/ACTIVATED$/.test(what)) {
    if (!_paypalPaidAt(a.sub)) a.sub = (await _paypalSub(env, id)) || a.sub;      // it may have been taken since this was written
    const now = _paypalPaidAt(a.sub);
    return now ? await _paypalPaid(env, a, at, now, what) : audit(env, 'paypal_awaiting_payment', { email, sub: id });
  }
  if (/REFUNDED$/.test(what)) return await _paypalBack(env, a, r, 'refund', plan);
  if (/REVERSED$/.test(what)) return await _paypalBack(env, a, r, 'dispute', plan);
  if (/CANCELLED$/.test(what) && id) {
    const ent = await DB.get(env, 'ent', email), now = _paypalPaidAt(a.sub);
    if (now && !(ent && ent.subId === id)) await _paypalPaid(env, a, at, now, what);      // cancelled before AMV had heard it was paid for
    /* Nothing more is taken, and what was paid for is kept to its day. */
    return await _paypalStopped(env, email, id, _paypalPaidTo(a.sub, await DB.get(env, 'ent', email)), at);
  }
  if (/CANCELLED$|EXPIRED$/.test(what)) return await setEntitlement(env, email, 'free', { source: 'paypal', canceled: true, eventAt: at, sub: id });
  /* A payment that failed, or did not clear, does not buy another month: the same
     rule as a card's. */
  await _markPastDue(env, email, { provider: 'paypal', event: what, sub: id });
}
