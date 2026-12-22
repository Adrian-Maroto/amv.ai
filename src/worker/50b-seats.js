/* ============================================================
   HOW MANY PEOPLE A TEAM PAYS FOR (Dec 22)

   "Change seats" opened Stripe's own page, which lets nobody change a quantity
   unless the operator switches that on - so the button led nowhere. Switched
   on, it was worse: a hundred seats added on the last day of a month cost one
   day each and brought a month's allowance each, and taken off again the days
   came back as credit, whatever had been used.

     MORE SEATS start now. The days left of the paid period are charged to the
     card on file, and what the seats add to the pool is for the same days:
     half a month left, half a month's allowance (_teamPoolSeats).

     FEWER SEATS start at the next renewal. The ones paid for stay until then,
     nothing is credited, and the choice can be taken back until it happens.

     NEVER FEWER THAN THE SEATS IN USE - the people in the team, and the ones
     invited, whose seats are held for them (33b-who-gets-a-seat.js). Somebody
     decides who goes, by name, before the number does.

   The number is the subscription's quantity at Stripe, which is what is billed;
   AMV writes down only what Stripe answers. A card that is declined changes
   nothing: Stripe is told to refuse the change rather than leave it unpaid.
   No answer is not a no: the subscription is read again, and when that cannot
   settle it the person is told it is not known, never that nothing was charged.

   On the plan's own record (`ent.custom`):
     seats   the seats paid for until the period ends
     pool    { seats, until } - the allowance of a window seats were added in
     cut     { to, at } - a smaller number, and the day it starts. _teamSeatCount
             reads the day itself, so it happens with no message from anybody.
   ============================================================ */

/* The pool's size in seats: while `pool` runs, what was paid for in this
   window; otherwise the seats themselves. */
function _teamPoolSeats(cfg) {
  const p = cfg && cfg.pool;
  return p && Date.now() < +p.until && +p.seats > 0 ? +p.seats : _teamSeatCount(cfg);
}

/* The record after Stripe says how many seats there are, for a subscription
   that goes on (setEntitlement). Whoever changed the number - AMV, or Stripe's
   own page - seats that arrive part way through a window bring that part of an
   allowance and no more. */
function _teamSeatsTo(prev, ent, at) {
  const was = prev.custom || {}, held = _teamSeatCount(was), want = _teamSeatCount({ seats: ent.custom.seats });
  const pool = was.pool && at < +was.pool.until ? { pool: was.pool } : {};
  const cut = was.cut && at < +was.cut.at ? was.cut : null;
  if (cut && want === cut.to) return Object.assign({ seats: held, cut }, pool);      // chosen, and waiting for its day
  if (want === held) return Object.assign({ seats: held }, pool);
  const anchor = _periodAnchor(ent), from = Date.parse(_periodStartISO(anchor, at) + 'T00:00:00Z'), until = _periodResetAtFor(anchor, 'team', { seats: held }, at);
  const left = Math.max(0, Math.min(1, (until - at) / Math.max(1, until - from)));
  return { seats: want, pool: { seats: +(_teamPoolSeats(was) + (want - held) * left).toFixed(4), until } };
}

/* Set the quantity at Stripe and read it off the answer. `how` is what happens
   to the days left: 'always_invoice' charges them now, 'none' leaves them. */
async function _seatsAtStripe(env, sub, n, how) {
  const item = sub.items.data[0];
  const body = new URLSearchParams({ 'items[0][id]': item.id, 'items[0][quantity]': String(n), proration_behavior: how });
  if (how === 'always_invoice') body.set('payment_behavior', 'error_if_incomplete');
  const count = (s) => +(s && s.items && s.items.data && s.items.data[0] && s.items.data[0].quantity);
  const r = await fetchDeadline('https://api.stripe.com/v1/subscriptions/' + encodeURIComponent(sub.id), { method: 'POST',
    /* A minute, not a day: a card that was declined is changed and tried again. */
    headers: { 'Authorization': 'Bearer ' + env.STRIPE_SECRET_KEY, 'Content-Type': 'application/x-www-form-urlencoded',
               'Idempotency-Key': ['amv-seats', sub.id, item.quantity, n, how, Math.floor(Date.now() / 60000)].join('-') },
    body: body.toString() }).catch(() => null);
  const d = r ? await r.json().catch(() => ({})) : {};
  if (r && !r.ok && r.status < 500) throw Object.assign(new Error('Stripe refused the change (' + r.status + ')'), { declined: r.status === 402, said: String((d.error && d.error.message) || '').slice(0, 200) });
  if (r && r.ok && count(d) === n) return d;
  const now = await _stripeRead(env, 'subscriptions/' + encodeURIComponent(sub.id)).catch(() => null);
  if (count(now) === n) return now;
  /* A call that never came back may still be on its way, whatever the read says. */
  throw Object.assign(new Error('Stripe did not confirm the change (' + (r ? r.status : 'no answer') + ')'), { unknown: !r || !now });
}
async function _seatsNote(env, email, change) {
  const ent = await _withEnt(env, email, (rec) => { if (!rec || rec.plan !== 'team') return null; rec.custom = Object.assign({}, rec.custom); change(rec.custom); return rec; });
  if (ent) await _refreshTeamPlan(env, email, ent);
}

/* Why the number cannot be changed here just now, or ''. The page is told with
   the team (teamGet), so it does not show a button that would be refused. */
const _SEATS_FIXED = {
  needs_service: ['Payments are not connected on this deployment yet, so seats cannot be changed here.', 503],
  not_here: ['This plan is not billed by card, so its seats cannot be changed here.', 409],
  past_due: ['The last payment for this plan did not go through. Put that right in Billing first.', 409],
};
const _seatsFixed = (env, ent) => !env.STRIPE_SECRET_KEY ? 'needs_service' : ent.lastEventSrc !== 'stripe' || !ent.subId ? 'not_here' : ent.pastDueSince ? 'past_due' : '';

/* POST /team/seats { seats, quote, was } - with `quote`, what it would come to
   and when it would start; without, the change itself. `was` is the number the
   screen was showing: "add three" from a screen that is out of date is not the
   number somebody chose. Only whoever pays. */
async function teamSeats(request, env) {
  const user = await requireUser(request, env);
  if (!user) return json({ error: 'unauthorized' }, 401);
  const b = await request.json().catch(() => ({})), quote = !!(b && b.quote === true), to = b && b.seats;
  const blocked = await guardAction(env, (quote ? 'seatquote:' : 'seatset:') + user.email, quote ? 40 : 6, quote ? 600 : 40, 'seat changes');
  if (blocked) return blocked;
  const no = (code, error, status, more) => json(Object.assign({ ok: false, code, error }, more || {}), status);
  const ent = (await DB.get(env, 'ent', user.email)) || {};
  if (_planOf(ent) !== 'team') return no('not_team_plan', 'Seats are changed by whoever pays for the team.', 403);
  const fixed = _seatsFixed(env, ent);
  if (fixed) return no(fixed, _SEATS_FIXED[fixed][0], _SEATS_FIXED[fixed][1]);
  if (!Number.isInteger(to) || to < TEAM_SEAT_MIN || to > TEAM_SEAT_MAX) return no('bad_request', 'Choose a number from ' + TEAM_SEAT_MIN + ' to ' + TEAM_SEAT_MAX + '.', 400, { min: TEAM_SEAT_MIN, max: TEAM_SEAT_MAX });
  const team = ent.teamId ? await DB.get(env, 'team', ent.teamId) : null, people = team ? (team.members || []).length : 1, taken = team ? _seatsTaken(team) : 1;
  const few = (n) => no('too_few', n + ' seats are in use, counting the people who were invited. Remove somebody or take back an invitation first, or choose ' + n + ' or more.', 409, { taken: n });
  if (to < taken) return few(taken);

  let sub;
  try { sub = await _stripeRead(env, 'subscriptions/' + encodeURIComponent(ent.subId)); }
  catch (e) { audit(env, 'seats_unreadable', { email: user.email, error: String(e.message || e).slice(0, 160) }); return no('stripe_error', 'Stripe could not be reached, so nothing was changed. Try again in a moment.', 502); }
  const cust = await env.AMV_KV.get(`stripecust:${user.email}`), owner = _stripeId(sub && sub.customer);
  if (!sub || (cust && owner && owner !== cust) || sub.status !== 'active' || !(sub.items && sub.items.data && sub.items.data[0])) return no('no_subscription', 'The subscription for this plan could not be found.', 409);

  const at = Date.now(), period = _stripePeriod(sub), price = sub.items.data[0].price || {}, cur = String(price.currency || 'usd').toLowerCase(), exp = _minorDigits(cur);
  const held = _teamSeatCount(ent.custom), cut = ent.custom && ent.custom.cut && at < +ent.custom.cut.at ? ent.custom.cut : null;
  const money = (amount) => Number.isFinite(amount) ? { amount: Math.round(amount), currency: cur, exp } : null;
  const each = Number.isInteger(price.unit_amount) ? price.unit_amount : NaN;      // priced some other way: no figure is made up
  if (quote) {
    const left = Math.max(0, Math.min(1, (period.end - at) / Math.max(1, period.end - period.start)));
    return json({ ok: true, seats: held, to, people, taken, every: price.recurring && price.recurring.interval === 'year' ? 'year' : 'month', each: money(each), diff: money(each * Math.abs(to - held)), total: money(each * to), ends: period.end,
      charge: to > held ? money(each * (to - held) * left) : null, days: Math.max(1, Math.ceil((period.end - at) / 86400000)), from: to < held ? period.end : 0, next: cut, tax: _taxOn(env) });
  }

  if (Number.isInteger(b.was) && b.was !== held) return no('changed', 'The number of seats has changed since this page was opened. Look again before you change it.', 409, { seats: held });
  if (!(await _claimOnce(env, 'teamseats', user.email, 60))) return no('busy', 'The number of seats is being changed already. Give it a moment.', 409);
  try {
    if (to === held && !cut) return json({ ok: true, seats: held, unchanged: true });
    if (to < held) {
      /* The people are counted where people are let in, under the same lock, and
         the smaller number is noted there in the same breath: somebody joining
         at this moment is either counted here, or finds the seat already ending. */
      const room = team ? await _withTeam(env, team.id, (fresh) => {
        const need = fresh ? _seatsTaken(fresh) : 0;
        if (to < need) return { commit: false, need };
        if (fresh) fresh.customCfg = Object.assign({}, fresh.customCfg, { cut: { to, at: period.end } });
        return { need };
      }) : { need: 0 };
      if (to < room.need) return few(room.need);
      /* Written before Stripe is asked: its own message about the smaller number
         can arrive first, and would take the seats away today. */
      await _seatsNote(env, user.email, (c) => { c.cut = { to, at: period.end }; });
      try { await _seatsAtStripe(env, sub, to, 'none'); }
      /* Not known: the note stays, so seats already paid for are not lost if Stripe did change it. */
      catch (e) { if (!e.unknown) await _seatsNote(env, user.email, (c) => { if (cut) c.cut = cut; else delete c.cut; }); throw e; }
      audit(env, 'team_seats_lowered', { email: user.email, sub: sub.id, from: held, to, at: period.end });
      if (team) await _teamAudit(env, team, user.email, 'seats_lowered', { from: held, to });
      return json({ ok: true, seats: held, next: { to, at: period.end } });
    }
    /* Seats already paid for are put back first, or they would be charged again. */
    if (cut) { sub = await _seatsAtStripe(env, sub, held, 'none'); await _seatsNote(env, user.email, (c) => { delete c.cut; }); }
    if (to === held) {
      if (team) await _teamAudit(env, team, user.email, 'seats_kept', { to: held });
      return json({ ok: true, seats: held, kept: true });
    }
    const before = _stripeId(sub.latest_invoice), now = await _seatsAtStripe(env, sub, to, 'always_invoice');
    await setEntitlement(env, user.email, 'team', Object.assign({ source: 'stripe', sub: sub.id, custom: { seats: to }, eventAt: at, periodAt: period.anchor }, _renewalFromSub(now)));
    audit(env, 'team_seats_raised', { email: user.email, sub: sub.id, from: held, to });
    if (team) await _teamAudit(env, team, user.email, 'seats_raised', { from: held, to });
    let paid = null;
    const invId = _stripeId(now.latest_invoice);
    if (invId && invId !== before) { try { const inv = await _stripeRead(env, 'invoices/' + encodeURIComponent(invId)); if (inv && inv.status === 'paid') paid = money(+inv.amount_paid); } catch (e) { /* the seats are theirs; the figure is on the invoice in Billing */ } }
    return json({ ok: true, seats: to, paid });
  } catch (e) {
    audit(env, 'team_seats_failed', { email: user.email, sub: sub.id, from: held, to, error: String((e && e.message) || e).slice(0, 160) });
    return e && e.declined
      ? no('declined', 'Your card was not charged and nothing was changed.' + (e.said ? ' ' + e.said : ''), 402, { said: e.said || '' })
      : e && e.unknown ? no('unknown', 'AMV did not hear back from Stripe, so the seats may or may not have changed. Look again in a minute before you try again.', 504)
      : no('stripe_error', 'The number of seats could not be changed, and nothing was charged. Try again in a moment.', 502);
  } finally { await _releaseClaim(env, 'teamseats', user.email); }
}
