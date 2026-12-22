/* ══ EXTRA USAGE: PREPAID CREDIT FOR WHEN A PLAN RUNS OUT ════════════════════

   A paying customer who reaches their plan's limit used to have two choices:
   wait, or upgrade a whole tier. Most did neither - they left for the evening,
   and some left for good. Extra usage is the third: a prepaid pack, bought
   once, spent only after the plan's own allowance is used up.

   WHY IT CANNOT LOSE MONEY.
     - It is prepaid. Nothing runs on credit that has not already arrived.
     - It is spent at CREDIT_MARKUP times what the engines cost - the same
       share of revenue the plans themselves are allowed to spend (their
       ceiling is 45% of the price) - so an overflow message earns what an
       ordinary one does.
     - Each message books its cost against the credit BEFORE the model runs,
       atomically, exactly as the plan ceiling is booked, and settles the real
       cost after. A burst of parallel requests cannot spend past the balance.
     - The day's global spending cap still applies to every overflow message.
     - The message ceiling that exists to stop scripts is never bypassed.
     - Paid plans only, and never a family member's account: a child's limit is
       the parent's decision, not something a card can raise.
     - A refund or a chargeback takes the credit back and never touches the
       subscription; a chargeback is recorded as one.

   Money in is read from Stripe's own total, never from what AMV wrote into the
   session - so a session altered on the way can only ever credit what was
   actually paid. */
const CREDIT_PACKS_USD = [10, 25, 50];
const CREDIT_MARKUP = 2.2;
const CREDIT_MAX_USD = 500;
/* CREDIT NEVER EXPIRES (docs/OWNER-DECISIONS.md #12).

   It was CREDIT_TTL_MS = 400 days, and the balance is two counters - bought
   and spent - each with its OWN timer, reset by its own writes. Somebody who
   bought $50 once and used it slowly kept refreshing "spent" and never
   "bought", so 400 days after the purchase "bought" was deleted and the
   balance went to nothing while they were still using it. Money somebody paid
   for is now kept with no expiry at all, and every read of a balance cancels
   the timer a counter written before this change still carries. */
const _creditBuyName = (subject) => `creditbuy:${subject}`;
const _creditSpentName = (subject) => `creditspent:${subject}`;
async function _creditState(env, subject){
  const bought = +((await counter(env, _creditBuyName(subject), { op: 'get', keep: true })).value || 0);
  const spent = +((await counter(env, _creditSpentName(subject), { op: 'get', keep: true })).value || 0);
  /* `left` is exact - it is what decides whether a message may book against
     the credit, and a fraction of a cent paid for is still paid for. `balance`
     is the same rounded to cents, for saying. */
  return { bought, spent, left: Math.max(0, bought - spent), balance: Math.max(0, Math.round((bought - spent) * 100) / 100) };
}
/* The month's allowance is used up, said to whoever it is: a seat has no plan of
   its own to upgrade, and what ran out is everybody's (Dec 22). */
function _allowanceUsedSay(user){
  const from = String((user && user.billingSubject) || '');
  return from.startsWith('team:') ? 'Your team has used its whole allowance. Its owner can add more.'
    : from.startsWith('family:') ? 'Your family has used its whole allowance.'
    : 'You\u2019ve used your full plan allowance for this billing cycle. It resets next month, or upgrade for more.';
}
function _creditEligible(user){
  return !!(user && _planPriceUSD(user.plan, user.customCfg) > 0 && !user.family);
}
/* Credit a paid pack exactly once, however many times it is reported (the
   webhook, its retries, and the reconciliation sweep can all arrive).

   The claim is GIVEN BACK if crediting fails. Taking it and then failing at
   the counter used to leave the payment marked as handled with nothing
   credited: Stripe's retry and the reconciliation sweep both found the claim
   taken and stopped, and somebody who had paid for a pack never got it.
   Marketplace sales already went through _onceOrRetry for exactly this; packs
   now do too. Only the record of the payment and the credit itself are inside
   it - both are safe to run again up to the credit, and the credit is last,
   so a retry can never add it twice.

   `strict`: a failing counter used to fall back to KV, where the credit was
   written to a key the balance is never read from - lost without an error,
   so nothing would ever have retried it. Money is counted where it is read,
   or the attempt fails and says so. */
async function _creditGrant(env, { subject, email, usd, ref, customer }){
  if(!subject || !(usd > 0) || !ref) return false;
  /* First, because it is safe to do twice: when it fails the whole of this is asked again. */
  await _creditCustomer(env, email, customer);
  const once = await _onceOrRetry(env, 'creditref', ref, CLAIM_ONCE_TTL_S, async () => {
    await env.AMV_KV.put('creditpay:' + ref, JSON.stringify({ subject, email, usd, at: Date.now() }));
    await counter(env, _creditBuyName(subject), { op: 'incr', amount: usd, keep: true, strict: true, once: 'buy:' + ref });
  });
  if(!once.claimed) return false;
  /* The Postgres ledger's row for it (04a-control-plane.js), keyed by the
     payment, so a second delivery is the same row. */
  await _pgLedger(env, { email, currency: 'USD', amount: usd, reason: 'purchase', key: 'credit:' + ref, source: 'stripe:' + ref, note: 'subject:' + subject });
  await _recordTxn(env, { provider: 'stripe', email, amount: usd, currency: 'USD', kind: 'credit', status: 'succeeded', ref });
  audit(env, 'credit_bought', { by: email, usd });
  return true;
}
/* A refund or dispute on a pack. True when the payment WAS a pack, so the
   caller does not go on to treat it as the subscription. */
/* ONE AT A TIME PER PACK. This reads how much was already taken back, takes
   the rest and writes the new total - and Stripe sends a refund and a dispute
   as separate events, delivered concurrently. Two arriving together each read
   "nothing taken yet" and each took the whole pack, out of credit the person
   had paid for separately (a-refund-takes-a-pack-back-once). The second waits
   by failing: the webhook answers 500, Stripe retries, and the retry finds
   nothing left to take. A partial refund then a full one still take the
   difference, so this cannot be a once-only claim. */
async function _creditReverse(env, ref, why, refundedUSD){
  if(!ref) return false;
  if(!(await env.AMV_KV.get('creditpay:' + ref))) return false;
  if(!(await _claimOnce(env, 'crevlock', ref, 30))) throw new Error('credit reversal already in progress for this payment');
  let rec, take = 0;
  try{
    rec = _safeJson(await env.AMV_KV.get('creditpay:' + ref));
    if(!rec || !rec.subject) return false;
    /* HOW MUCH WAS ALREADY TAKEN BACK IS ASKED OF THE COUNTER (Build 16 audit
       STATE16-03). It was read from this KV record, which can be stale: a
       partial refund of 10 then one of 20 read "nothing taken yet" the second
       time and took 20 more instead of 10. The total taken back now lives in
       a counter of its own, read strictly - and the KV copy still counts, so
       a pack refunded before this shipped is never taken back twice either:
       a stale copy can only be lower than the truth, so the larger is right. */
    const revName = 'creditrev:' + ref;
    const held = await counter(env, revName, { op: 'get', strict: true });
    const already = Math.max(+rec.reversed || 0, +(held && held.value) || 0);
    const want = Math.min(+rec.usd || 0, refundedUSD > 0 ? refundedUSD : +rec.usd || 0);
    take = Math.max(0, Math.round((want - already) * 100) / 100);
    if(take > 0){
      const total = (already + take).toFixed(2);
      await counter(env, _creditBuyName(rec.subject), { op: 'incr', amount: -take, keep: true, strict: true, once: 'rev:' + ref + ':' + total });
      /* Named by the total too: a retry after the balance moved but before
         this did finds the balance step already done and finishes this one. */
      await counter(env, revName, { op: 'incr', amount: Math.max(0, already + take - (+(held && held.value) || 0)), keep: true, strict: true, once: 'revc:' + total });
      rec.reversed = already + take;
      await env.AMV_KV.put('creditpay:' + ref, JSON.stringify(rec));
      /* Each part taken back is its own row, keyed by how much had been taken
         back once it was done - so a partial refund then a full one are two
         rows, and the same event twice is one. */
      await _pgLedger(env, { email: rec.email, currency: 'USD', amount: -take, reason: why === 'dispute' ? 'dispute' : 'refund',
        key: 'creditrev:' + ref + ':' + rec.reversed.toFixed(2), source: 'stripe:' + ref, note: 'subject:' + rec.subject });
    }
  } finally { await _releaseClaim(env, 'crevlock', ref); }
  audit(env, 'credit_reversed', { by: rec.email, usd: take, why });
  if(why === 'dispute' && rec.email) await _abuseRecord(env, rec.email, 'dispute', { chargeId: ref, amount: Math.round((+rec.usd || 0) * 100) });
  return true;
}

/* WHEN THE PLAN RUNS OUT, WHAT CREDIT DOES - the person's choice.
     auto - it carries on, on credit (what buying a pack has always meant);
     ask  - each time, the app asks first; nothing is spent until they say so;
     stop - credit is never spent: the plan's limit is the limit.
   Per person, not per subject: on a team, each member decides whether their
   own messages may spend it. An API key cannot answer a question, so for a
   key "ask" means stop. */
const CREDIT_MODES = ['auto', 'ask', 'stop'];
/* NOT KNOWING IS NOT PERMISSION (Nov 7 audit USAGE-011). A preference that
   could not be read - the store failed, or the record is unreadable - read as
   "auto", so the one moment AMV could not tell what somebody chose was the
   moment it spent their money without asking. Unknown is now "ask": nothing is
   spent until they say so (and for an API key, which cannot be asked, stop).
   No record at all is still "auto": that is the default people were told. */
async function _creditModeOf(env, email){
  let p = null;
  try { p = await DB.getStrict(env, 'creditpref', String(email || '').toLowerCase()); }
  catch (e) { try { audit(env, 'credit_mode_unknown', { why: String((e && e.message) || e).slice(0, 80) }); } catch(_) { /* logging: it never decides anything */ } return 'ask'; }
  if (!p) return 'auto';
  return CREDIT_MODES.indexOf(p.mode) >= 0 ? p.mode : 'ask';
}
/* Whether the person has ever said - the purchase screen asks before the first
   pack rather than ticking "keep going" for them (audit Oct 26 #15). */
async function _creditModeChosen(env, email){
  try { const p = await DB.get(env, 'creditpref', String(email || '').toLowerCase()); return !!(p && CREDIT_MODES.indexOf(p.mode) >= 0); }
  /* Unknown is "not said yet": the question is asked again rather than
     skipped (failure sweep, Nov 22). */
  catch (e) { return false; }
}
/* POST /v1/credit/mode {mode} */
async function creditSetMode(request, env){
  const user = await requireUser(request, env);
  if(!user || user.via === 'apikey') return json({ error: 'unauthorized' }, 401);
  const body = await request.json().catch(() => ({}));
  const mode = body && body.mode;
  if (CREDIT_MODES.indexOf(mode) < 0) return json({ error: 'Choose auto, ask or stop.', code: 'bad_mode' }, 400);
  await DB.put(env, 'creditpref', user.email, { mode, at: Date.now() });
  const back = await _creditModeOf(env, user.email);
  if (back !== mode) return json({ error: 'That setting could not be saved. Nothing changed - try again.', code: 'not_saved' }, 503);
  return json({ ok: true, mode: back });
}

/* GET /v1/credit - the balance, whether packs can be bought here, and what
   happens when the plan runs out. */
async function creditInfo(request, env){
  const user = await requireUser(request, env);
  if(!user) return json({ error: 'unauthorized' }, 401);
  const subject = user.billingSubject || user.email;
  const st = await _creditState(env, subject);
  return json({ ok: true, balance: st.balance, shared: subject.includes(':') ? subject.split(':')[0] : '', eligible: _creditEligible(user), mode: await _creditModeOf(env, user.email), modeChosen: await _creditModeChosen(env, user.email),
                available: !!(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET), packs: CREDIT_PACKS_USD,
                max: CREDIT_MAX_USD });
}

/* POST /v1/credit/checkout {usd} - a Stripe checkout for one pack. */
async function creditCheckout(request, env){
  const user = await requireUser(request, env);
  if(!user) return json({ error: 'unauthorized' }, 401);
  if(!(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET))
    return json({ error: 'Card payments are not switched on for this deployment yet.', code: 'needs_service' }, 503);
  if(!_creditEligible(user))
    return json({ error: user.family ? 'Extra usage is not available on a family member’s account - whoever manages the family sets its limits.'
                                     : 'Extra usage comes with a paid plan. Upgrade first, then add more whenever you run out.',
                  code: 'plan_required' }, 402);
  const blocked = await guardAction(env, 'creditbuy:' + user.email, 5, 20, 'extra usage purchases');
  if(blocked) return blocked;
  const hold = await _accountHold(env, user, 'credit');
  if(hold) return hold;
  const body = await request.json().catch(() => ({}));
  const usd = +body.usd;
  if(CREDIT_PACKS_USD.indexOf(usd) < 0) return json({ error: 'Choose one of the packs offered.', code: 'bad_pack' }, 400);
  const subject = user.billingSubject || user.email;
  const st = await _creditState(env, subject);
  if(st.balance + usd > CREDIT_MAX_USD)
    return json({ error: 'That would take the balance over $' + CREDIT_MAX_USD + '. Use some first.', code: 'credit_max' }, 400);
  const origin = String(env.APP_URL || '').replace(/\/$/, '');
  if(!origin) return json({ error: 'APP_URL is not set, so there is nowhere to come back to after paying.', code: 'needs_service' }, 503);
  { const no = await _buyerRefused(env, user); if(no) return no; }
  const form = new URLSearchParams();
  form.set('mode', 'payment');
  form.set('line_items[0][quantity]', '1');
  form.set('line_items[0][price_data][currency]', 'usd');
  form.set('line_items[0][price_data][product_data][name]', 'AMV extra usage - $' + usd);
  form.set('line_items[0][price_data][unit_amount]', String(usd * 100));
  const embedded = _payEmbedded(env, body);
  _payReturnTo(form, embedded, origin + '/?credit=1', origin + '/');
  /* THE SAME CUSTOMER THE PLAN IS ON (Dec 22). It was sold to an email address, which
     Stripe files under nobody, so a pack was in no list its buyer could open. Somebody
     with no customer yet - they pay by PayPal, or sit in a team - gets one. */
  const cust = await env.AMV_KV.get(`stripecust:${user.email}`);
  if(cust) form.set('customer', cust);
  else { form.set('customer_email', user.email); form.set('customer_creation', 'always'); }
  form.set('metadata[kind]', 'usage_credit');
  form.set('metadata[subject]', subject);
  form.set('metadata[email]', user.email);
  form.set('metadata[usd]', String(usd));             // what it is worth, whatever tax is added (_packUSD)
  form.set('payment_intent_data[metadata][kind]', 'usage_credit');
  _payTax(env, form);
  /* One session per pack per attempt (B23-28): a double-click buys nothing twice. */
  const r = await fetchDeadline('https://api.stripe.com/v1/checkout/sessions', { method: 'POST',
    headers: { 'Authorization': 'Bearer ' + env.STRIPE_SECRET_KEY, 'Content-Type': 'application/x-www-form-urlencoded',
               'Idempotency-Key': await _checkoutAttemptKey(['credit', user.email, subject, usd, cust || '', st.bought].concat(embedded ? ['embedded'] : [])), ..._payHeaders(embedded) },
    body: form.toString() });
  const d = await r.json().catch(() => ({}));
  if(!r.ok || !(embedded ? d.client_secret : d.url)) return json({ error: (d.error && d.error.message) || 'The payment page could not be opened.', code: 'stripe_error' }, 502);
  await _pendStart(env, d.id, { provider: 'stripe', kind: 'credit', email: user.email, subject });
  audit(env, 'credit_checkout', { by: user.email, usd });
  return embedded ? _payAnswer(env, d, true) : json({ ok: true, url: d.url });
}

/* A PLAN PAID FOR AT CHECKOUT, whoever hears of it first: the webhook, or the
   sweep when the webhook never came (reconcilePayments). One function, because the
   sweep had a shorter copy of its own. It granted the plan and did not say which
   subscription pays for it - so auto-renew could not be changed, the plan it
   replaced went on being billed, and a team of twenty had three seats. */
async function _checkoutPlanPaid(env, obj, at) {
  const email = (obj.metadata?.email || obj.client_reference_id || obj.customer_email || '').toLowerCase();
  const plan = obj.metadata?.plan || 'pro';
  if (!email) return false;
  await _pendDone(env, obj.id);        // finished the normal way
  /* This metadata was written by AMV when it created the session, not by
     the browser, so the seat count here is ours. It grants immediately so
     somebody who just paid is not left waiting on a second event - and
     the subscription event that follows reads the real quantity off
     Stripe and corrects this if they ever diverge. */
  const first = { source: 'stripe', sub: _stripeId(obj.subscription) };
  if (plan === 'team') first.custom = { seats: _teamSeatCount({ seats: obj.metadata?.seats }) };
  /* Bound first, both directions: what is left of a plan this one replaces is
     credited to this customer (_settlePlanLeft). */
  const customer = _stripeId(obj.customer);
  if (customer) await _linkCustomer(env, email, customer);
  await setEntitlement(env, email, plan, { ...first, eventAt: at });
  /* The plan they just bought replaces the one they had. Stripe does not know
     that - a Checkout upgrade is a second subscription, not an edit - so the
     old one has to be stopped here or they pay twice. */
  if (customer) await _cancelSupersededSubs(env, customer, first.sub, email);
  // Record the initial subscription payment so it shows in admin finance
  // even beyond Stripe's own retention window.
  const amt = _fromMinor(obj.amount_total != null ? obj.amount_total : 0, obj.currency);   // minor units of ITS currency (Nov 8 audit FIN-029)
  if (amt > 0) await _recordTxn(env, { provider: 'stripe', email, amount: amt,
    currency: (obj.currency || 'usd').toUpperCase(), kind: plan, status: 'succeeded', ref: first.sub || obj.id || '' });
  return true;
}
/* WHAT A PACK OF EXTRA USAGE IS WORTH: what Stripe says was paid, without its
   tax, and never more than the size AMV sold. It was read from the whole total,
   so tax added at checkout would have come back as usage; and a total shown in
   another currency counted as that many dollars, so there the size AMV wrote on
   the session is what counts, or nothing does and a person looks. */
function _packUSD(o) {
  const sold = Math.min(CREDIT_MAX_USD, +(o && o.metadata && o.metadata.usd) || 0);
  if (String((o && o.currency) || 'usd').toLowerCase() !== 'usd') return sold;
  const paid = _fromMinor(Math.max(0, Math.round(+(o && o.amount_total) || 0) - Math.round(+(o && o.total_details && o.total_details.amount_tax) || 0)), 'usd');
  return sold > 0 ? Math.min(sold, paid) : paid;
}

async function stripeWebhook(request, env, ctx) {
  const sig = request.headers.get('Stripe-Signature') || '';
  const raw = await request.text();
  const ok = await verifyStripeSignature(env.STRIPE_WEBHOOK_SECRET, raw, sig);
  if (!ok) { audit(env, 'forged_webhook', { kind: 'stripe' }); return new Response('bad signature', { status: 400 }); }

  let evt; try { evt = JSON.parse(raw); } catch { return new Response('bad json', { status: 400 }); }
  const type = evt.type;
  const obj = evt.data?.object || {};

  // Exactly-once: ignore a re-delivered/duplicate event so it can't double-credit
  // a sale, double-record a renewal payment, or re-run any side effect. If later
  // processing throws we RELEASE the claim (below) so the provider's retry is
  // allowed to reprocess a genuinely-failed event.
  if (evt.id && !(await _claimOnce(env, 'stripeevt', evt.id, CLAIM_ONCE_TTL_S))) {
    return json({ received: true, duplicate: true });
  }
  /* AMV-200: WHEN this happened, not when it arrived. Stripe gives no ordering
     guarantee and retries a failed delivery for days, so the order events land
     in is not the order they occurred in. `created` is seconds; everything else
     here works in milliseconds. Falling back to now is deliberate: an event
     with no time is treated as the newest thing we know, which applies it
     rather than discarding it. */
  const evtAt = (+evt.created ? +evt.created * 1000 : Date.now());

  try {
    if (type === 'checkout.session.completed' || type === 'checkout.session.async_payment_succeeded') {
      /* A COMPLETED SESSION IS NOT A PAID ONE.

         Dynamic payment methods are on, deliberately, so that the rest of
         the world can pay the way it pays - and two of the methods it turns on
         do not move money when the session completes. OXXO is a voucher the
         customer takes to a shop counter in Mexico and has three days to pay in
         cash. SEPA Direct Debit can take up to fourteen days and can come back
         failed. For both, Stripe fires checkout.session.completed IMMEDIATELY
         with payment_status: 'unpaid', and then, later, either
         async_payment_succeeded or async_payment_failed.

         This branch granted the plan on 'completed' and never looked at
         payment_status. So the way to get AMV free, from any country where
         those methods are enabled, was to choose one at checkout and then
         simply not pay: the plan was granted in full, immediately, on a voucher
         nobody ever redeemed. The marketplace branch was worse - it credited
         the SELLER eighty percent of money that had not arrived, so AMV owed a
         real payout on an imaginary sale.

         Fulfilment now waits for the money. An unpaid session is acknowledged
         (200, so Stripe stops retrying a delivery that was fine) and left in
         the pending ledger, which is what the reconciliation sweep watches -
         so a lost async event still gets picked up. async_payment_succeeded
         arrives here and takes the same path, because a payment that took nine
         days is still a payment and must fulfil exactly once. */
      if (!_stripeSessionPaid(obj)) {
        audit(env, 'payment_awaiting', {
          id: obj.id, status: obj.payment_status || '',
          email: (obj.metadata?.email || obj.client_reference_id || obj.customer_email || '').toLowerCase(),
        });
        return new Response('ok', { status: 200 });
      }

      /* Extra usage: credited from what Stripe says was paid, once. */
      if (obj.metadata?.kind === 'usage_credit') {
        const pack = _packUSD(obj);
        if (!(pack > 0)) await _paymentReview(env, evt, 'pack_size_unknown', { session: obj.id || '', amount: obj.amount_total || 0, currency: obj.currency || '' });
        else await _creditGrant(env, { subject: String(obj.metadata.subject || '').toLowerCase(),
          email: String(obj.metadata.email || obj.customer_email || '').toLowerCase(),
          usd: pack, ref: _stripeId(obj.payment_intent) || obj.id, customer: _stripeId(obj.customer) });
        await _pendDone(env, obj.id);
        return new Response('ok', { status: 200 });
      }
      // Marketplace one-time purchase → grant item + 80/20 split
      if (obj.metadata?.kind === 'market_purchase') {
        await _creditSale(env, {
          itemId: obj.metadata.itemId,
          buyer: (obj.metadata.buyer || obj.customer_email || '').toLowerCase(),
          seller: (obj.metadata.seller || '').toLowerCase(),
          amountCents: obj.amount_total, currency: obj.currency,
          // What a later refund or dispute will arrive quoting.
          ref: obj.payment_intent || obj.id,
        });
        await _pendDone(env, obj.id);          // finished the normal way
        return new Response('ok', { status: 200 });
      }
      await _checkoutPlanPaid(env, obj, evtAt);
    } else if (type === 'checkout.session.async_payment_failed') {
      /* The voucher expired, or the direct debit came back. Nothing was granted
         when the session completed, so there is nothing to take away - what
         matters is closing the pending row so the sweep stops asking Stripe
         about a session that is never going to be paid, and telling the
         operator, because a customer who chose a delayed method and failed is
         somebody who tried to give AMV money and did not manage it. */
      await _pendDone(env, obj.id);
      audit(env, 'payment_async_failed', {
        id: obj.id,
        email: (obj.metadata?.email || obj.client_reference_id || obj.customer_email || '').toLowerCase(),
      });
      await alertOnce(env, 'stripe_async_failed',
        'A customer chose a delayed payment method (voucher or direct debit) and it did not complete. '
        + 'Nothing was granted. If this becomes common, check which methods are enabled in Stripe.', 60);
    } else if (type === 'invoice.payment_failed') {
      /* The renewal was DECLINED. Stripe will keep retrying for weeks; until
         this existed the plan stayed fully granted for all of it. Mark the
         account past due (the plan is kept through the grace period, then
         drops to free by itself) so a broken card cannot buy another month. */
      const email = (obj.metadata?.email || '').toLowerCase() || await _emailFromCustomer(env, obj.customer);
      if (email) await _markPastDue(env, email, { invoice: obj.id || '', attempt: obj.attempt_count || 0, sub: _invoiceSub(obj) });
    } else if (type === 'customer.subscription.updated' || type === 'invoice.paid') {
      // renewal or plan change - re-derive plan from the price
      const email = (obj.metadata?.email || '').toLowerCase() || await _emailFromCustomer(env, obj.customer);
      const line = type === 'invoice.paid' ? _invoiceLine(obj) : null;
      const priceId = line ? _linePrice(line) : obj.items?.data?.[0]?.price?.id;
      const plan = priceId ? PLAN_FROM_PRICE(env)[String(priceId)] : undefined;
      /* Stripe's own status is the authority on whether this subscription is
         paid for. Granting a plan off the price alone re-granted access to
         subscriptions Stripe had already marked unpaid. */
      const status = type === 'customer.subscription.updated' ? (obj.status || '') : 'active';
      /* AMV-007: which subscription this is about. On a subscription event the
         object IS the subscription; on an invoice it names the one it belongs
         to. Passed through so a message from a subscription that no longer owns
         the plan cannot revoke one the customer is currently paying for. */
      const subId = (type === 'customer.subscription.updated' ? obj.id : _invoiceSub(obj)) || '';
      /* The first payment of a NEW subscription: whatever it replaces stops
         here. Checkout does this when its session completes; a subscription
         started from the card form in the page, whose bank asked to confirm
         the payment, is paid only now - and without this the plan it
         replaced went on billing alongside it. A renewal is billed as
         'subscription_cycle' and cancels nothing. */
      if (type === 'invoice.paid' && obj.billing_reason === 'subscription_create' && obj.customer && subId)
        await _cancelSupersededSubs(env, obj.customer, subId, email || '');
      /* 'paused' is a subscription nobody is paying for, the same as the rest. */
      const DEAD = ['unpaid', 'canceled', 'incomplete_expired', 'paused'];
      /* Only these are paid for. 'incomplete' is a subscription whose first
         payment has not happened - the card form leaves one behind while the
         bank asks the person to confirm - and it fell through to the grant
         below, so the plan started before any money had moved, and stayed if
         the confirmation was never finished. It now waits for invoice.paid. */
      const PAID = status === 'active' || status === 'trialing';
      if (email && DEAD.indexOf(status) >= 0) {
        await setEntitlement(env, email, 'free', { source: 'stripe', canceled: true, status, eventAt: evtAt, sub: subId });
      } else if (email && status === 'past_due') {
        await _markPastDue(env, email, { sub: obj.id || '' });
      } else if (email && plan && PAID) {
        /* For the per-seat plan the QUANTITY is the entitlement. Stripe is the
           only thing that knows how many seats are actually being paid for, so
           it is read off the subscription item rather than trusted from a
           client, a metadata field, or a number we stored at checkout and hoped
           stayed true through a seat change. */
        const extra = { source: 'stripe', sub: subId };
        /* Only on a subscription event, because only that object carries them.
           An invoice leaves them alone, so the last known answer stands rather
           than being overwritten with a blank. */
        if (type === 'customer.subscription.updated') {
          const rn = _renewalFromSub(obj);
          if (rn) { extra.autoRenew = rn.autoRenew; extra.renewsAt = rn.renewsAt; if (rn.cycle) extra.cycle = rn.cycle; }
          /* The day it is billed from, which most of these events do not move:
             the allowance is measured from this and not from the event. */
          extra.periodAt = _stripePeriod(obj).anchor;
        } else if (line && line.period && +line.period.end) extra.paidTo = 1000 * +line.period.end;
        if (plan === 'team') {
          const qty = obj.items?.data?.[0]?.quantity ?? (line && line.quantity);
          extra.custom = { seats: _teamSeatCount({ seats: qty }) };
        }
        await setEntitlement(env, email, plan, { ...extra, eventAt: evtAt });   // clears pastDueSince
      }
      // Record each recurring renewal payment (invoice.paid carries amount_paid).
      if (type === 'invoice.paid' && email) {
        await _clearPastDue(env, email, subId);          // a payment landed: current again
        const amt = _fromMinor(obj.amount_paid != null ? obj.amount_paid : 0, obj.currency);
        if (amt > 0) await _recordTxn(env, { provider: 'stripe', email, amount: amt,
          currency: (obj.currency || 'usd').toUpperCase(), kind: (plan || 'renewal'), status: 'succeeded',
          ref: obj.id || subId || '' });
      }
    } else if (type === 'customer.subscription.deleted') {
      // cancellation/expiry - downgrade to free
      const email = await _emailFromCustomer(env, obj.customer);
      if (email) await setEntitlement(env, email, 'free', { source: 'stripe', canceled: true, deleted: true, eventAt: evtAt, sub: obj.id || '' });
    } else if (type === 'charge.dispute.created') {
      /* CHARGEBACK - the customer told their bank to reverse the payment. This
         is the DoorDash method: they keep the compute they already used and get
         the money back. Treat it as fraud: revoke access immediately and flag
         the account so they can't just re-subscribe and do it again. */
      /* A dispute on a MARKETPLACE purchase is a different thing from a
         dispute on a subscription, and treating them the same was wrong in both
         directions (AMV-091): the marketplace sale was never undone, and a
         paying subscriber who charged back a $9 listing had their whole
         subscription revoked for it. */
      const chargeId = typeof obj.charge === 'string' ? obj.charge : (obj.charge && obj.charge.id) || '';
      const mkRef = obj.payment_intent || chargeId || obj.id;
      /* A pack of extra usage disputed: the credit goes, the plan stays. */
      const reversed = (await _creditReverse(env, mkRef, 'dispute', 0)) || await _reverseSale(env, mkRef, 'dispute');
      if (!reversed) {
        const who = await _stripeChargeOwner(env, obj, chargeId);
        if (who.email) await _planPaidBack(env, { email: who.email, src: 'stripe', sub: who.sub, payment: chargeId || obj.id, kind: 'dispute', amount: obj.amount, currency: obj.currency,
          note: { dispute: obj.id || '', by: 'stripe', answerBy: 1000 * (+(obj.evidence_details && obj.evidence_details.due_by) || 0) } });
        else await _paymentReview(env, evt, 'dispute_owner_unknown', { dispute: obj.id || '', charge: chargeId });
      }
    } else if (type === 'charge.dispute.closed') {
      /* HOW A DISPUTE ENDED (Build 23 audit B23-26). Nothing handled this, so
         a dispute AMV won left a paying customer on free, and nothing recorded
         one lost. Won, or an inquiry that closed with no chargeback
         (warning_closed): the plan is restored only if Stripe still has a live
         subscription for it - the present state, never an assumption. Lost:
         the plan stays off. Every outcome is recorded for support to read;
         a pack or a sale that was reversed is left for a person to decide. */
      const chargeId = typeof obj.charge === 'string' ? obj.charge : (obj.charge && obj.charge.id) || '';
      const outcome = String(obj.status || '');
      const who = await _stripeChargeOwner(env, obj, chargeId);
      audit(env, 'dispute_closed', { email: who.email || '', dispute: obj.id || '', charge: chargeId, outcome });
      if (!who.email) await _paymentReview(env, evt, 'dispute_owner_unknown', { dispute: obj.id || '', charge: chargeId, outcome });
      else {
        if ((outcome === 'won' || outcome === 'warning_closed') && who.sub) await _disputeKept(env, { email: who.email, sub: who.sub, outcome });
        /* The same as when it was opened, in case nobody heard of that. */
        else if (outcome === 'lost') await _planPaidBack(env, { email: who.email, src: 'stripe', sub: who.sub, payment: chargeId || obj.id, kind: 'dispute', amount: obj.amount, currency: obj.currency, closed: true });
        await _disputeSettled(env, who.email, String(obj.id || ''), outcome);
      }
    } else if (type === 'charge.refunded' || type === 'refund.created') {
      /* REFUND - revoke the entitlement that was paid for, and only that.
         A single refund is fine (support does them); _abuseRecord only blocks
         on a PATTERN.

         A PARTIAL REFUND IS NOT A CANCELLATION (Build 23 audit B23-27). Any
         refund that fell past the pack and sale handlers set the plan to free -
         a goodwill $5 back on a $15 month took the whole plan away. The plan
         now ends only when the charge is refunded in full, judged on the
         charge's own cumulative amount_refunded in its own currency (a Refund
         object carries only its own amount, so its charge is read from
         Stripe). Stripe sends charge.refunded AND refund.created for one
         refund, so the plan is ended - and the refund counted - once per
         charge. A charge of a subscription that no longer owns the plan
         cannot end the one that does (AMV-007, through `sub`). */
      /* charge.refunded carries the Charge itself; refund.created a Refund. */
      let charge = type === 'charge.refunded' ? obj : null;
      if (!charge) {
        const cid = typeof obj.charge === 'string' ? obj.charge : (obj.charge && obj.charge.id) || '';
        charge = await _stripeCharge(env, cid);
        if (!charge) throw new Error('the refunded charge could not be read from Stripe');
      }
      const ref = charge.payment_intent || charge.id;
      // Same split as a dispute: undo the sale, or fall through to the plan.
      const reversedR = (await _creditReverse(env, ref, 'refund', _fromMinor(Math.round(+(charge.amount_refunded || charge.amount) || 0), charge.currency)))
                     || await _reverseSale(env, ref, 'refund');
      if (!reversedR) {
        const full = charge.refunded === true || (+charge.amount_refunded || 0) >= (+charge.amount || 0);
        const who = await _stripeChargeOwner(env, charge, charge.id), kept = full ? _refundSpares(who.inv) : '';
        const what = { email: who.email, charge: charge.id || '', refunded: charge.amount_refunded || 0, of: charge.amount || 0, currency: charge.currency || '' };
        if (!who.email) await _paymentReview(env, evt, 'refund_owner_unknown', { charge: charge.id || '' });
        else if (!full) audit(env, 'refund_partial', what);
        /* Not what pays for the plan today (50e-money-sent-back.js). */
        else if (kept) audit(env, 'refund_plan_kept', Object.assign(what, { why: kept }));
        else await _planPaidBack(env, { email: who.email, src: 'stripe', sub: who.sub, payment: charge.id, kind: 'refund', amount: charge.amount_refunded || charge.amount, currency: charge.currency });
      }
    }
  } catch (e) {
    audit(env, 'webhook_error', { kind: 'stripe', msg: String(e.message).slice(0, 120) });
    // release the exactly-once claim so Stripe's retry can reprocess this event
    // (it genuinely failed - do NOT swallow it as "already processed"), and
    // return 500 so Stripe knows to retry.
    if (evt.id) await _releaseClaim(env, 'stripeevt', evt.id);
    return new Response('processing error', { status: 500 });
  }
  return json({ received: true });
}

/* AMV-063: bind a Stripe customer to an AMV account, BOTH ways.
   Every webhook after the first payment (renewal, cancellation, chargeback,
   refund) identifies the person only by customer id, so without the reverse
   map they cannot be resolved and NOTHING happens: the cancelled subscriber
   keeps their plan, the chargeback keeps their access, the refund keeps their
   access. The forward map is what lets them reach the billing portal and their
   invoices at all. Both writes must happen wherever a customer id is learned. */
/* One account holds one plan, so one customer holds one subscription.

   An upgrade is a NEW subscription at Stripe, not an edit of the old one. With
   nothing cancelling the old one, the customer paid for both - $15 and $75 at
   the same time - and only the newest was reachable from the billing portal, so
   there was no way to stop the other from inside AMV. The person's remedy was a
   chargeback, which then flags THEIR account for abuse.

   Cancelled rather than left to expire: they are already paying for the plan
   that replaced it. Only subscriptions on the same customer, only ones still
   capable of charging, and never the one that was just created. Every
   cancellation is audited, and a failure raises an alert, because a card still
   being charged is the failure here that costs a real person real money. */
const _SUB_STILL_BILLS = ['active', 'trialing', 'past_due', 'unpaid'];
async function _cancelSupersededSubs(env, customerId, keepSubId, email) {
  if (!customerId || !env.STRIPE_SECRET_KEY) return { cancelled: 0, failed: 0 };
  const sk = { 'Authorization': 'Bearer ' + env.STRIPE_SECRET_KEY,
               'Content-Type': 'application/x-www-form-urlencoded' };
  let cancelled = 0, failed = 0;
  try {
    const ls = await fetchDeadline('https://api.stripe.com/v1/subscriptions?status=all&limit=100&customer=' +
      encodeURIComponent(customerId), { headers: sk });
    const ld = await ls.json().catch(() => ({}));
    /* Only what came BEFORE the one being kept. Two new subscriptions in the
       same moment - two tabs, a retry - each run this; if each cancelled the
       other, somebody who paid would be left with no plan at all. The newer
       one cancels the older, and the older cancels nothing. */
    const kept = ((ld && ld.data) || []).find(s => s && s.id === keepSubId);
    for (const sub of ((ld && ld.data) || [])) {
      if (!sub || !sub.id || sub.id === keepSubId) continue;
      if (kept && Number(sub.created) > Number(kept.created)) continue;
      if (_SUB_STILL_BILLS.indexOf(String(sub.status || '')) < 0) continue;
      try {
        const dr = await fetchDeadline('https://api.stripe.com/v1/subscriptions/' + encodeURIComponent(sub.id),
          { method: 'DELETE', headers: sk });
        if (dr.ok) { cancelled++; audit(env, 'stripe_superseded_cancelled', { email, sub: sub.id, kept: keepSubId || '' }); }
        else failed++;
      } catch { failed++; }
    }
  } catch { failed++; }
  if (failed) {
    /* Audited as well as alerted: alertOnce is a no-op when no ALERT_WEBHOOK is
       configured, and a card still being charged has to leave a trace either
       way. */
    audit(env, 'stripe_supersede_cancel_failed', { email, customer: customerId, failed });
    try {
      await alertOnce(env, 'supersede_cancel_fail_' + email,
        'A superseded subscription could not be cancelled for ' + email +
        '. Cancel it in Stripe now - this customer is being charged for two plans.', 1);
    } catch { /* logging: it never decides anything */ }
  }
  return { cancelled, failed };
}

async function _linkCustomer(env, email, customerId) {
  const em = String(email || '').toLowerCase();
  if (!em || !customerId) return;
  try {
    await env.AMV_KV.put(`stripecust:${em}`, customerId);
    await env.AMV_KV.put(`custemail:${customerId}`, em);
  } catch (e) { /* KV write failure is logged by the caller's audit trail */ }
}

/* The customer a pack was bought as becomes this account's, when it has none. Never in
   place of one a plan is paid through: turning renewal off and cancelling look for the
   plan on the customer kept here, and would refuse the person who is paying for it. */
async function _creditCustomer(env, email, customer) {
  if (!email || !customer || await env.AMV_KV.get(`stripecust:${email}`)) return;
  const ent = (await DB.get(env, 'ent', email)) || {};
  if (ent.subId && ent.lastEventSrc !== 'paypal') return;
  await _linkCustomer(env, email, customer);
}
// resolve email from a Stripe customer id (we store the reverse map at checkout)
/* STRIPE'S OWN RECORDS, READ WHEN AN EVENT DOES NOT CARRY THEM (Build 23
   audit B23-25, -26, -27, -29). Each throws when Stripe cannot be asked, so
   the webhook answers 500 and Stripe delivers the event again - an outage is
   never read as "nobody to act on". */
async function _stripeRead(env, path){
  if (!env.STRIPE_SECRET_KEY) throw new Error('payments are not connected');
  const r = await fetchDeadline('https://api.stripe.com/v1/' + path, { headers: { 'Authorization': 'Bearer ' + env.STRIPE_SECRET_KEY } }, 15000).catch(() => null);
  if (r && r.status === 404) return null;
  if (!r || !r.ok) throw new Error('Stripe could not be read (' + (r ? r.status : 'unreachable') + ')');
  return await r.json();
}
async function _stripeCharge(env, id){ return id ? await _stripeRead(env, 'charges/' + encodeURIComponent(id)) : null; }
/* What a subscription is worth NOW: its plan while Stripe says it is paid
   for (active, trialing), free otherwise. */
async function _stripeSubTruth(env, subId){
  const s = await _stripeRead(env, 'subscriptions/' + encodeURIComponent(subId));
  const status = String((s && s.status) || 'missing');
  const price = s && s.items && s.items.data && s.items.data[0] && s.items.data[0].price && s.items.data[0].price.id;
  /* `was`: the plan its price stands for, whatever its state; `end`: the day it is paid to. */
  const was = (price && PLAN_FROM_PRICE(env)[String(price)]) || 'free', plan = status === 'active' || status === 'trialing' ? was : 'free', period = _stripePeriod(s);
  return { plan, status, was, end: period.end, periodAt: period.anchor, custom: was === 'team' ? { seats: _teamSeatCount({ seats: s.items.data[0].quantity }) } : undefined };
}
/* WHO A DISPUTE OR A REFUND IS ABOUT. A Dispute names a charge and a
   PaymentIntent, never a customer, and its metadata is not AMV's - so the
   subscription fallback that read `customer` and `metadata.email` off the
   dispute found nobody, and a chargeback on a subscription changed nothing.
   It is resolved through the server-owned ids: charge -> customer -> the
   account AMV bound to that customer, and charge -> invoice -> subscription,
   so a charge of a subscription that no longer owns the plan cannot end the
   one that does. */
async function _stripeChargeOwner(env, obj, chargeId){
  let charge = (obj && (obj.object === 'charge' || obj.amount_refunded !== undefined)) ? obj : null;
  /* Stripe cannot be read, but the event names a customer AMV already knows
     (an older API version, a test fixture): act on who it is rather than ask
     Stripe to deliver again - the subscription it belongs to is then unknown,
     so the plan's owner decides as before. Nobody known: let it retry. */
  if (!charge && chargeId) {
    try { charge = await _stripeCharge(env, chargeId); }
    catch (e) { const known = obj && obj.customer && await _emailFromCustomer(env, obj.customer); if (known) return { email: known, sub: '', customer: obj.customer }; throw e; }
  }
  const customer = (charge && (typeof charge.customer === 'string' ? charge.customer : charge.customer && charge.customer.id)) || (obj && obj.customer) || '';
  const email = (customer && await _emailFromCustomer(env, customer)) || String((charge && charge.metadata && charge.metadata.email) || '').toLowerCase();
  const inv = await _chargeInvoice(env, charge);
  return { email, sub: inv ? _invoiceSub(inv) : '', customer, inv };
}
/* An event about money that could not be matched to anybody: recorded where
   support reads the audit log, and the operator alerted - never dropped. */
async function _paymentReview(env, evt, why, detail){
  const type = String((evt && (evt.type || evt.event_type)) || 'event');
  audit(env, 'payment_review', Object.assign({ why, event: (evt && evt.id) || '', type }, detail || {}));
  await alertOnce(env, 'payment_review_' + why, 'A ' + (evt && evt.event_type ? 'PayPal ' : 'Stripe ') + type + ' could not be matched to an AMV account (' + why + '). It is in the audit log as payment_review; a person needs to look.', 60);
}
async function _emailFromCustomer(env, customerId) {
  if (!customerId) return '';
  // we stored stripecust:<email> = customerId; do a tiny reverse lookup via a cust->email key
  const e = await env.AMV_KV.get(`custemail:${customerId}`);
  if (e) return e.toLowerCase();
  /* Fall back to asking Stripe. Customers created before the reverse map was
     written - or if a KV write was lost - would otherwise be unresolvable
     forever, which means their cancellations and chargebacks silently do
     nothing. We set metadata.amv_user at creation, so Stripe itself can tell
     us who this is. Back-fill KV so it is a one-time cost. */
  if (!env.STRIPE_SECRET_KEY) return '';
  try {
    const r = await fetchDeadline('https://api.stripe.com/v1/customers/' + encodeURIComponent(customerId), {
      headers: { 'Authorization': `Bearer ${env.STRIPE_SECRET_KEY}` },
    });
    if (!r.ok) return '';
    const c = await r.json();
    const em = String((c.metadata && c.metadata.amv_user) || c.email || '').toLowerCase();
    if (em) { await _linkCustomer(env, em, customerId); audit(env, 'customer_relinked', { email: em }); }
    return em;
  } catch (e) { return ''; }
}

