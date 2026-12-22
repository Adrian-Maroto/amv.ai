/* ══════════════════════════════════════════════════════════════════════
   THE RENEWAL SWEEP - so a plan cannot outlive the money paying for it.

   Everything that revokes a plan is a webhook: invoice.payment_failed,
   customer.subscription.updated, BILLING.SUBSCRIPTION.CANCELLED. Grants are
   webhooks too, but a grant that never arrives is visible immediately - the
   customer pays and shouts. A REVOCATION that never arrives is silent: the
   subscription ends, nothing tells us, and the account keeps a paid plan for
   ever. If STRIPE_WEBHOOK_SECRET is unset, or the endpoint is deleted, or
   Stripe disables it after enough failures, that is the state of every account
   at once and nothing in the product would say so.

   So an entitlement has to be RE-CONFIRMED, not just granted. renewedAt is
   stamped whenever a processor tells us money is behind the plan; past
   RENEWAL_MAX_AGE_MS with no such word, the plan is no longer known to be paid
   for.

   The dangerous half is what to do about it. "No renewal seen" has two causes
   and they call for opposite actions:

     - their subscription really ended and we missed the event  -> revoke
     - OUR webhook is broken and they are paying fine           -> revoking is
       cancelling a paying customer's service over our own bug

   The two are told apart by how many at once. Cards fail one at a time;
   plumbing fails for everybody simultaneously. So when a large share of paid
   accounts go stale together, the sweep touches NOBODY, and pages the operator
   instead - loudly, because that state is also silently un-revoking every
   cancellation in the meantime.

   When it is isolated, the account is marked past due rather than dropped:
   that is the existing pipeline, and it gives seven days of full access and a
   message that says we could not CONFIRM the renewal, which is the only thing
   we actually know. */
const RENEWAL_MAX_AGE_MS = 40 * 24 * 60 * 60 * 1000;   // a month, plus retries, plus room
const RENEWAL_LATE_MS = 9 * 24 * 60 * 60 * 1000;       // the same room, past a date Stripe gave
const SWEEP_SYSTEMIC_FRACTION = 0.25;                  // this much at once is not coincidence
const SWEEP_SYSTEMIC_MIN = 3;                          // and below this there is no pattern to see
const SWEEP_SCAN_LIMIT = 2000;

/* ---- IS THE HEAVY SHARE STILL SMALL ENOUGH FOR THE CAP TO BE SAFE ----

   The caps are set beyond what a person can reach, which is only safe while
   the accounts that behave that way stay rare. This is the check that says
   whether that is still true, and it is the difference between a cap that is
   safe by observation and one that is safe by assumption.

   Two counters, no scan. Nothing here reads an account, so the cost does not
   grow with the number of customers - which is what keeps a measurement alive
   long enough to be useful.

   It reports rather than acts. Nothing is throttled, nothing is billed, no
   account is touched: the answer is a number for the owner, because what to do
   about a rising heavy share is a pricing decision and pricing is not
   something a cron job should be making at four in the morning. */
async function runCohortCheck(env, now = Date.now()) {
  const period = new Date(now).toISOString().slice(0, 7);          // the calendar month
  const active = await _tallyGet(env, `cohort:active:${period}`);
  const heavy  = await _tallyGet(env, `cohort:heavy:${period}`);

  /* A share computed from a handful of accounts is noise. Three heavy out of
     five is sixty percent and means nothing at all, and an alarm that fires on
     a number that means nothing is an alarm somebody turns off. */
  if (active < COHORT_MIN_ACCOUNTS) return { ran: true, active, heavy, share: null, reason: 'too few accounts to judge' };

  const share = heavy / active;
  if (share < COHORT_HEAVY_SHARE_ALARM) return { ran: true, active, heavy, share: +share.toFixed(4) };

  /* Once per month, because this is a trend and not an incident - it will
     still be true tomorrow, and paging somebody daily about a number that
     moves slowly is how the next real page gets ignored. */
  await alertOnce(env, 'cohort_heavy:' + period,
    Math.round(share * 100) + '% of paying accounts are past the point where they pay for themselves ('
    + heavy + ' of ' + active + ' this month). The message caps are set beyond what a person can reach, '
    + 'which is safe while that share stays under ' + Math.round(COHORT_HEAVY_SHARE_ALARM * 100) + '%. '
    + 'Past it the margin goes quickly: at 2% there is almost none left and at 5% every subscriber is '
    + 'losing money. Nothing has been changed automatically - what to do about it is a pricing decision. '
    + 'Check the usage report for the real cost per message before moving a price: if replies have got '
    + 'longer, that is the cause rather than the customers.',
    24 * 60);
  audit(env, 'cohort_heavy_alarm', { period, active, heavy, share: +share.toFixed(4) });
  return { ran: true, active, heavy, share: +share.toFixed(4), alarmed: true };
}

/* A PASS OVER EVERY ENTITLEMENT, A FEW PAGES PER TICK.

   This used to read the first SWEEP_SCAN_LIMIT entitlements once a day and
   page somebody when there were more - so past two thousand paying accounts
   the same ones beyond the cut were never examined for a lapsed payment
   again, and a plan nobody was paying for kept its access for ever. Alerting
   about that was honest; it did not fix it.

   Now a pass starts once a day and goes through the whole namespace a page
   at a time, SWEEP_SCAN_LIMIT records per tick, from where the last tick
   stopped (`renewsweep:pass`). Nothing is marked until the pass has seen
   everyone, because the decision needs the whole picture: a quarter of all
   paid accounts stale at once is AMV's webhook, not their cards, and then
   nobody is touched. A deployment smaller than one tick's share finishes in
   one call, with the same answer as before. Two ticks never work on one pass
   at once (`renewpage`). */
const SWEEP_PAGE = 500;
const SWEEP_STALE_KEEP = 20000;
async function runRenewalSweep(env, now = Date.now()) {
  const day = todayKey();
  if (!(await _claimOnce(env, 'renewpage', 'tick', 120))) return { ran: false, reason: 'a sweep is already running' };
  try {
    let pass = null;
    try { pass = JSON.parse((await env.AMV_KV.get('renewsweep:pass')) || 'null'); } catch (e) { pass = null; }
    if (!pass) {
      /* Once a day, atomically, so overlapping 5-minute ticks cannot start two. */
      if (!(await _claimOnce(env, 'renewsweep', day, 3 * 86400))) return { ran: false, reason: 'already swept today' };
      pass = { day, cursor: null, paid: 0, stale: [], staleCount: 0 };
    }
    let read = 0;
    const unsettled = [], ended = [];
    /* Within the storage calls one run may make (_opsPerRun, Build 16 audit
       OPS-07): a record read is one call, and a fifth is left for the claims,
       the pass and what the decision writes. The pass carries on next tick. */
    const limit = Math.max(100, Math.min(SWEEP_SCAN_LIMIT, Math.floor(_opsPerRun(env) * 0.8) - 20));
    while (read < limit) {
      const pg = await DB.page(env, 'ent', pass.cursor, Math.min(SWEEP_PAGE, limit - read));
      read += pg.rows.length + (pg.unreadable || []).length;
      /* Counted, kept by name (Build 17 audit D17-005): a plan that would not
         read was never examined, and the pass says so rather than finishing
         as if it had seen every paying account. */
      if ((pg.unreadable || []).length) {
        pass.unreadable = (+pass.unreadable || 0) + pg.unreadable.length;
        pass.unreadableIds = (pass.unreadableIds || []).concat(pg.unreadable).slice(0, 50);
      }
      for (const row of pg.rows) {
        const e = row.value || {};
        /* A change of plan whose old half is still open (50a-plan-change.js). */
        if (unsettled.length < 10 && _planLeftWaiting(e, now - 3600000)) unsettled.push(row.id);
        if (_paidOut(e)) { if (ended.length < 200) ended.push(row.id); continue; }      // cancelled, and its day has come: not a payment that failed
        if (_planPriceUSD(e.plan, e.custom) <= 0) continue;   // nothing is being paid for
        /* Comped, negotiated and owner accounts are granted by a person, not by a
           subscription, so there is no renewal to wait for and never will be. */
        if (e.source === 'admin') continue;
        pass.paid++;
        if (e.pastDueSince) continue;                         // already in the pipeline
        /* updatedAt as the fallback so records written before renewedAt existed
           are covered rather than silently exempt - an exemption is exactly where
           this class of defect hides. */
        const lastSeen = e.renewedAt || e.updatedAt || 0;
        if (!lastSeen) continue;                              // cannot judge; do not guess
        /* PAID FOR UNTIL WHEN (Dec 21). A yearly plan has one payment a year,
           so forty days of silence is how it is meant to look - and this took
           it for a payment that never came: past due on day 41, Free a week
           later, with ten and a half months paid for. A plan is late against
           the date it was paid to, where Stripe has given one. */
        const paidTo = Math.max(+e.renewsAt || 0, +e.paidTo || 0);
        if (now - lastSeen > RENEWAL_MAX_AGE_MS && now > paidTo + RENEWAL_LATE_MS) {
          pass.staleCount++;
          if (pass.stale.length < SWEEP_STALE_KEEP) pass.stale.push({ email: row.id, plan: e.plan, lastSeen });
        }
      }
      pass.cursor = pg.next;
      if (!pg.next) break;
    }
    for (const em of unsettled) await _settlePlanLeft(env, em);
    for (const em of ended) await setEntitlement(env, em, 'free', { source: 'paid_out', canceled: true });
    if (pass.cursor) {
      await env.AMV_KV.put('renewsweep:pass', JSON.stringify(pass), { expirationTtl: 7 * 86400 });
      return { ran: true, partial: true, paid: pass.paid, stale: pass.staleCount, truncated: false };
    }
    try { await env.AMV_KV.delete('renewsweep:pass'); } catch (e) { /* cleanup of a record already spent or fenced; it expires or is retried on its own */ }
    const paid = pass.paid, truncated = false;
    /* Held back a share of the list for memory, so the decision uses the count. */
    const stale = pass.stale;
    if (pass.staleCount > stale.length) {
      audit(env, 'renewal_sweep_overflow', { stale: pass.staleCount, kept: stale.length, paid });
    }
    const out = await _renewalDecide(env, day, paid, stale, pass.staleCount, truncated);
    if (pass.unreadable) {
      audit(env, 'renewal_sweep_incomplete', { unreadable: pass.unreadable });
      try { await alertOnce(env, 'renewal_sweep_unreadable', 'THE RENEWAL SWEEP COULD NOT READ ' + pass.unreadable + ' PLAN RECORD(S): '
        + (pass.unreadableIds || []).slice(0, 5).join(', ') + '. Those accounts were not checked for a lapsed payment today; repair the records '
        + '(record_corrupt in the audit log names each key).', 12 * 60); } catch (e) { /* logging: it never decides anything */ }
      return Object.assign({}, out, { complete: false, unreadable: pass.unreadable });
    }
    return out;
  } finally { await _releaseClaim(env, 'renewpage', 'tick'); }
}
async function _renewalDecide(env, day, paid, stale, staleCount, truncated) {
  if (!staleCount) return { ran: true, paid, stale: 0, truncated };

  const share = paid ? staleCount / paid : 1;
  if (staleCount >= SWEEP_SYSTEMIC_MIN && share >= SWEEP_SYSTEMIC_FRACTION) {
    /* Everybody at once. That is us, not them. Touch nothing. */
    audit(env, 'renewal_sweep_systemic', { stale: staleCount, paid, share: +share.toFixed(2) });
    try {
      await alertOnce(env, 'renewal_systemic:' + day,
        'RENEWALS ARE NOT ARRIVING. ' + staleCount + ' of ' + paid + ' paid accounts have had no renewal '
        + 'confirmed in over ' + Math.round(RENEWAL_MAX_AGE_MS / 86400000) + ' days. That is almost certainly the '
        + 'payment webhook, not that many cards failing at once - so NO account has been touched. While this lasts, '
        + 'cancellations and failed payments are also not reaching AMV, so plans are not being revoked either. '
        + 'Check STRIPE_WEBHOOK_SECRET and the endpoint in the Stripe dashboard (and PAYPAL_WEBHOOK_ID).',
        6 * 60);
    } catch(e) { /* logging: it never decides anything */ }
    return { ran: true, paid, stale: staleCount, systemic: true, marked: 0, truncated };
  }

  /* At most SWEEP_STALE_KEEP a pass; any beyond it are still stale tomorrow,
     and tomorrow's pass marks them. */
  for (const s of stale) {
    await _markPastDue(env, s.email, { reason: 'no_renewal_seen', lastSeen: s.lastSeen, plan: s.plan });
  }
  audit(env, 'renewal_sweep', { marked: stale.length, paid });
  try {
    await alertOnce(env, 'renewal_stale:' + day,
      stale.length + ' subscription(s) have had no renewal confirmed in over '
      + Math.round(RENEWAL_MAX_AGE_MS / 86400000) + ' days and are now past due: '
      + stale.map(s => s.email).slice(0, 10).join(', ')
      + '. They keep full access for the grace period and are told we could not confirm the renewal, not that their '
      + 'card failed - because we do not know that.', 12 * 60);
  } catch(e) { /* logging: it never decides anything */ }
  return { ran: true, paid, stale: stale.length, marked: stale.length, truncated };
}

/* A payment succeeded - the account is current again. `sub` is what was paid,
   where it is known: paying for something else does not settle the plan. */
async function _clearPastDue(env, email, sub) {
  const em = String(email || '').toLowerCase(); if (!em) return;
  /* AMV-202: under the record's lock, so clearing the mark cannot write back a
     plan that changed while this was being read. */
  const ent = await _withEnt(env, em, (e) => {
    if (!e || !e.pastDueSince) return null;
    if (sub && e.subId && String(sub) !== String(e.subId)) return null;
    delete e.pastDueSince;
    return e;
  });
  if (!ent) return;
  await _refreshTeamPlan(env, em, ent);
  audit(env, 'payment_recovered', { email: em, plan: ent.plan });
}

// Read current entitlement (for the app to reflect the real plan).
async function getEntitlement(request, env) {
  const user = await requireUser(request, env);
  if (!user) return json({ error: 'unauthorized' }, 401);
  /* AMV-075: the invited account opening the app is the natural moment to check
     whether it has now earned its referral. Gated on a marker that is already
     in the record requireUser just read, so an account that was never invited -
     which is almost all of them - does no extra work at all. Best-effort: a
     failure here must never stop someone seeing their plan. */
  let converted = null;
  const ent0 = (await DB.get(env, 'ent', user.email)) || { plan: 'free' };
  if (ent0.refPending) { try { converted = await _referralMaybeConvert(env, user.email); } catch (e) { /* a count for the owner's figures: never decides access or money */ } }
  const ent = converted ? ((await DB.get(env, 'ent', user.email)) || { plan: 'free' }) : ent0;
  /* THE PLAN THIS PERSON IS ON, which is not always one they bought (Dec 22).
     Somebody sitting in a team's paid seat was told their own record's plan -
     Free - so their screen offered them upgrades and locked the engines the seat
     includes, while the server gave them the team's. It is the plan every request
     is measured by (_billingSubjectOf), with who pays for it (`via`: '' is
     themselves) and what they still pay for on their own (`own`). `sold`,
     `billing` and `renewal` are about that last one. */
  const on = await _billingSubjectOf(env, user.email, ent);
  const via = on.subject === user.email || on.subject === 'family:' + user.email || on.teamRole === 'owner' ? '' : on.subject.split(':')[0];
  const shown = Object.assign({}, ent, { plan: on.plan, via, own: _planOf(ent), sold: ent.plan || 'free' });
  delete shown.planLeft;                          // the server's own notes on an old plan
  return json({ ok: true, entitlement: shown,
                billing: _billingState(ent),
                renewal: _renewalState(ent),
                bonusTokens: _bonusTokens(ent),
                teamEngines: user.teamEngines || null,
                referralEarned: converted && converted.paidJoiner ? converted.tokens : 0 });
}

// ---- Stripe: create a Checkout Session (subscription) ----
async function stripeCheckout(request, env) {
  const user = await requireUser(request, env);
  if (!user) return json({ error: 'unauthorized' }, 401);
  /* Every call creates a Checkout Session at Stripe. Unbounded, one signed-in
     account can burn the whole platform's Stripe API rate limit and take
     checkout down for every real customer - so the damage is to revenue, not to
     the person doing it. Generous enough that a human clicking Upgrade a few
     times never sees it. */
  const sc = await guardAction(env, `stripeco:${user.email}`, 10, 100, 'checkout attempts');
  if (sc) return sc;
  /* NOT CONFIGURED IS A SENTENCE SOMEBODY READS, NOT A LOG LINE.
     This said 'payments not configured' with no code, and the client renders a
     rejected checkout straight into a toast - so pressing Upgrade on a
     deployment with no Stripe key produced "Card: payments not configured".
     The subscribe route a few hundred lines up already does this properly; it
     is the same fact and gets the same words. The code lets the sheet show the
     honest panel instead of a red toast. */
  if (!env.STRIPE_SECRET_KEY)
    return json({ error: 'Payments are not connected on this deployment yet, so checkout cannot open. Nothing has been charged.',
                  code: 'needs_service' }, 503);


  /* An account flagged for chargeback/refund abuse cannot start a new paid plan.
     This is what stops the loop: charge back, then just subscribe again and do
     it once more. They keep a working free account; a human can clear the flag. */
  if (!(await _abuseCheckoutAllowed(env, user.email))) {
    audit(env, 'abuse_checkout_blocked', { email: user.email });
    return json({ error: 'This account can\u2019t start a new subscription. Please contact support.', code: 'account_flagged' }, 403);
  }

  const body = await request.json().catch(() => ({}));
  const plan = body.plan;
  { const no = _familyClosed(user, plan) || _seatCovers(user, plan); if (no) return no; }
  /* Anything that is not the word "year" is a month. A cycle arriving from a
     browser decides only WHICH configured price is used, never an amount, so
     the worst a bad value can do is sell the monthly plan. */
  const cycle = String(body.cycle || '') === 'year' ? 'year' : 'month';
  const price = _stripePriceId(env, plan, cycle);
  if (!price) return _planUnsellable(plan, cycle);
  /* Seats are only meaningful for the per-seat plan, and the server decides the
     number - a client that asks for 1 seat at the 3-seat minimum gets 3, and one
     that asks for a million gets the cap. */
  const seats = plan === 'team' ? _teamSeatCount({ seats: body.seats }) : 1;
  /* THE PAYMENT STEP INSIDE AMV (owner, Dec 11). With the processor's
     publishable key configured, the same session is created for Stripe's
     embedded Checkout: it is shown in AMV's own page, card details are typed
     into Stripe's frame and never reach AMV, and it offers exactly the methods
     this account has switched on for the buyer's country - so "we accept" is
     never a list somebody keeps by hand. Without the key it is the hosted page,
     as before. The embedded call pins the API release whose Stripe.js the page
     loads (STRIPE_EMBED_VERSION, ui_mode embedded_page), because each named
     Stripe.js release only accepts sessions of its own release. */
  const embedded = _payEmbedded(env, body);

  // AMV-025 / AMV-SP-09: the server-configured origin is authoritative for
  // payment redirects, and there is no fallback to the request Origin.
  const origin = _paymentReturnOrigin(env);
  if (!origin) return _paymentOriginMissing();
  /* AFTER every configuration refusal above, on purpose. If this deployment
     cannot take a payment - no processor key, no price for the plan, nowhere
     to return to - then "confirm your age" asks somebody for their birth year
     under false pretences: they answer, and only then find out there is no
     checkout. A configuration failure is about the deployment and is the
     operator's to read; the age question is the person's to answer, and it is
     only worth asking once the answer can lead somewhere.

     A minor cannot form a binding contract, which is exactly why their
     purchases come back as chargebacks - and a subscription is the longest one
     this product sells. `age_required` is a QUESTION, not a refusal: it means
     nobody has ever asked, which is true of every account that existed before
     the gate did. The client asks and retries, the same way buying already
     does, so an existing customer is asked once rather than walled out of
     renewing. 428 says "answer this first"; 403 is the actual no. */
  {
    const ageBad = await _moneyAgeGate(env, user.email);
    if (ageBad) return json(ageBad, ageBad.code === 'age_required' ? 428 : 403);
  }
  const form = new URLSearchParams();
  /* HOW THE REST OF THE WORLD PAYS.

     Checkout offered cards and nothing else. That is fine in the United
     States and it quietly excludes an enormous number of people everywhere
     AMV was just translated for: iDEAL is the majority of Dutch online
     payments, BLIK is how Poland pays, PIX is instant and universal in
     Brazil, OXXO is cash at a shop counter in Mexico, and SEPA Direct Debit
     is the ordinary way a European pays for something monthly. Somebody in
     Warsaw could read a page in Polish, browse boards in Polish, connect a
     Polish mailbox, and then find the only way to subscribe was a card.

     Stripe's answer is dynamic payment methods: a Checkout Session that
     names no `payment_method_types` offers the methods enabled in the Stripe
     dashboard that are available in the buyer's country AND valid for this
     kind of payment, so a subscription is offered SEPA rather than a one-off
     method that cannot recur. That is why there is no hand-kept list of
     method names here - a list would be wrong the first time Stripe added a
     market, and wrong in the direction of a failed payment.

     NOT `automatic_payment_methods` (Build 23 audit B23-24). That is a
     PaymentIntent parameter, and this sent it to /v1/checkout/sessions for
     every subscription, individual and Team: Stripe's documentation directs
     Checkout callers to leave it out, a strict API answers an unknown
     parameter with a 400, and the stand-in processor every suite used
     accepted anything, so nothing here could see it. Leaving
     payment_method_types out is what turns the dashboard's methods on. */
  form.set('mode', 'subscription');
  form.set('line_items[0][price]', price);
  form.set('line_items[0][quantity]', String(seats));
  /* Reuse the Stripe customer this account is already bound to.

     With `customer_email` and no `customer`, Stripe creates a NEW Customer for
     every completed session. So upgrading a plan - the most ordinary paid
     action there is after signing up - produced a second customer carrying a
     second subscription, and _linkCustomer then repointed us at it. The first
     subscription went on billing forever on a customer the billing portal no
     longer opened, so there was no way to stop it from inside AMV.

     Stripe rejects a session that carries both fields, so it is one or the
     other. */
  const knownCust = await env.AMV_KV.get(`stripecust:${user.email}`);
  if (knownCust) form.set('customer', knownCust);
  else form.set('customer_email', user.email);
  form.set('client_reference_id', user.email);       // so the webhook knows who paid
  _payReturnTo(form, embedded, `${origin}?upgraded=1`, `${origin}?canceled=1`);
  form.set('metadata[email]', user.email);
  form.set('metadata[plan]', plan);
  if (plan === 'team') {
    form.set('metadata[seats]', String(seats));
    // let the customer change the seat count from Stripe's own portal too
    form.set('subscription_data[metadata][email]', user.email);
    form.set('subscription_data[metadata][plan]', 'team');
  }

  _payTax(env, form);
  const r = await fetchDeadline('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${env.STRIPE_SECRET_KEY}`, 'Content-Type': 'application/x-www-form-urlencoded',
               'Idempotency-Key': await _checkoutAttemptKey(['plan', user.email, plan, cycle, seats, price, knownCust || ''].concat(embedded ? ['embedded'] : [])),
               ..._payHeaders(embedded) },
    body: form.toString(),
  });
  const d = await r.json();
  if (!r.ok) {
    // A customer just tried to PAY and Stripe refused. That's lost revenue you
    // need to know about now, not from a support ticket. Throttled so a Stripe
    // outage doesn't spam you.
    await alertOnce(env, 'stripe_checkout_fail', `💳 Stripe checkout failing: ${d.error?.message || 'unknown'} - customers may be unable to subscribe.`, 15);
    return json({ error: d.error?.message || 'stripe error' }, 502);
  }
  /* Remembered until the webhook grants the plan. A dropped delivery would
     otherwise leave somebody who has paid sitting on the free tier with
     nothing watching, so the sweep asks Stripe directly. */
  await _pendStart(env, d.id, { provider:'stripe', kind:'plan', email:user.email, plan });
  return _payAnswer(env, d, embedded);
}
/* The Stripe API release the page's Stripe.js is (js.stripe.com/dahlia). */
const STRIPE_EMBED_VERSION = '2026-03-25.dahlia';
/* THE PAYMENT STEP, THE SAME FOR EVERY PURCHASE (owner, Dec 11: "same
   everywhere AMV takes payment"). Plans, Team seats, extra usage and the
   marketplace all ask for it the same way - `embedded: true` - and get it
   only when the deployment has the publishable key. */
function _payEmbedded(env, body){ return !!(body && body.embedded === true && env.STRIPE_PUBLISHABLE_KEY); }
function _payReturnTo(form, embedded, okUrl, cancelUrl){
  if(embedded){ form.set('ui_mode', 'embedded_page'); form.set('return_url', okUrl + (okUrl.indexOf('?') >= 0 ? '&' : '?') + 'session_id={CHECKOUT_SESSION_ID}'); }
  else { form.set('success_url', okUrl); form.set('cancel_url', cancelUrl); }
}
/* SALES TAX AND VAT (Dec 22). No payment added any, and nothing said so. Tax is
   owed by whoever sells, charged or not: a business outside the EU owes VAT from
   its first sale to a person there, so unadded it comes out of the price. Which
   taxes, and where, is Stripe Tax's to know once the owner has told it where the
   business is registered, so this is a switch and never a table of rates.
   STRIPE_TAX=on: every checkout adds the tax of where the buyer is and a plan's
   checkout takes a company's tax number; renewals and added seats follow the
   subscription. Anything else: exactly as before. Stripe refuses the checkout
   when Stripe Tax is not set up, so a sale is never made without its tax. */
function _taxOn(env){ return String((env && env.STRIPE_TAX) || '').trim().toLowerCase() === 'on'; }
function _payTax(env, form){
  if(!_taxOn(env)) return;
  form.set('automatic_tax[enabled]', 'true');
  if(form.get('mode') === 'subscription') form.set('tax_id_collection[enabled]', 'true');
  if(form.has('customer')){ form.set('customer_update[address]', 'auto'); form.set('customer_update[name]', 'auto'); }
}
function _payHeaders(embedded){ return embedded ? { 'Stripe-Version': STRIPE_EMBED_VERSION } : {}; }
function _payAnswer(env, d, embedded, extra){
  if(embedded){
    if(!d || !d.client_secret) return json({ error: 'stripe error' }, 502);
    return json(Object.assign({ ok: true, embedded: true, clientSecret: d.client_secret, pk: env.STRIPE_PUBLISHABLE_KEY, id: d.id }, extra || {}));
  }
  return json(Object.assign({ url: d.url, id: d.id }, extra || {}));
}

/* ONE CHECKOUT PER QUOTE (Build 23 audit B23-28). Checkout was created with
   no Idempotency-Key, so a double-click, a second tab or a response lost on
   the way back each opened another session. The key is the attempt: who, and
   exactly what they are buying (plan, cadence, seats, the price, the customer
   it is billed to), within a half-hour window - so an identical retry gets
   the same session from Stripe, a changed quote is a different attempt, and
   someone who comes back tomorrow is not handed yesterday's expired page.
   Stripe keeps a key's answer for 24 hours, and it refuses a key reused with
   different parameters, which a changed quote never does because the quote
   is in the key. Hashed, so no address is sent to Stripe as a key. */
async function _checkoutAttemptKey(parts){
  const bucket = Math.floor(Date.now() / (30 * 60 * 1000));
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(parts.map(String).concat(String(bucket)).join('\u0001')));
  return 'amvco_' + [...new Uint8Array(h)].slice(0, 20).map(b => b.toString(16).padStart(2, '0')).join('');
}

// ---- Stripe: customer billing portal (manage/cancel subscription) ----
async function stripePortal(request, env) {
  const user = await requireUser(request, env);
  if (!user) return json({ error: 'unauthorized' }, 401);
  const sp = await guardAction(env, `stripepo:${user.email}`, 10, 100, 'billing portal sessions');
  if (sp) return sp;
  /* Same fact, same words as the checkout route above. */
  if (!env.STRIPE_SECRET_KEY)
    return json({ error: 'Payments are not connected on this deployment yet, so the billing portal cannot open.',
                  code: 'needs_service' }, 503);
  const custId = await env.AMV_KV.get(`stripecust:${user.email}`);
  if (!custId) return json({ error: 'no subscription found' }, 404);
  // AMV-025 / AMV-SP-09: the server-configured origin is authoritative for
  // payment redirects, and there is no fallback to the request Origin.
  const origin = _paymentReturnOrigin(env);
  if (!origin) return _paymentOriginMissing();
  const form = new URLSearchParams({ customer: custId, return_url: origin });
  const r = await fetchDeadline('https://api.stripe.com/v1/billing_portal/sessions', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${env.STRIPE_SECRET_KEY}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  const d = await r.json();
  if (!r.ok) return json({ error: d.error?.message || 'stripe error' }, 502);
  return json({ url: d.url });
}

/* ---- Stripe: turn auto-renew off, or back on ----

   A subscription renews by itself; that is what a subscription is. So "auto
   renew" is really one question - does this one stop at the end of the period
   it is already paid for - and Stripe answers it with a single field,
   `cancel_at_period_end`. This route writes that field and nothing else.

   WHY NOT JUST SEND THEM TO THE PORTAL. The billing portal is there and stays
   there, but it is a page somewhere else that has to be configured in the
   Stripe dashboard before it opens at all, and it cannot answer the question
   on AMV's own screen. This can, and more importantly the result is READ BACK:
   what gets written to the entitlement is what Stripe's response says the
   subscription now is, not what was asked for. An action AMV cannot read back
   is an action AMV cannot claim.

   WHOSE SUBSCRIPTION. `subId` is put on the entitlement by the webhook for
   this account, so it is this account's by construction - but "by
   construction" is how an IDOR gets written. The customer on Stripe's response
   is compared against the customer id stored for this email, and a mismatch is
   refused and audited rather than quietly corrected. Nothing about the
   subscription is taken from the request: the body carries one boolean.

   NOTHING IS CHARGED OR REFUNDED HERE. Turning it off leaves the plan running
   to the end of the period already paid for; turning it back on resumes the
   schedule. That is why off is reversible right up to the last day, and the
   response says when that day is. */
