/* =====================================================================
   AMV-095  IS IT ANY GOOD?

   Cost, latency, margin, abuse and growth are all instrumented. Answer
   QUALITY is not measured anywhere at all - which means a routing change, a
   prompt edit or a model swap could make AMV materially worse and every
   dashboard would stay green. The one number that decides whether people stay
   is the one nobody can see.

   So a rating on an answer is counted, per engine, per month. What is NOT
   stored is the important part: no message text, no prompt, no answer, not a
   snippet. Storing conversations to measure quality would trade the thing
   being measured for the measurement. Engine, feature, a coarse reason and a
   timestamp is enough to answer "did that change make it worse", and is not
   worth stealing.
   ===================================================================== */

/* wrong_sources and out_of_date are asked only under a researched answer
   (Dec 9): they say which half of research failed - the reading or the
   finding - which "wrong" alone cannot. */
const FEEDBACK_REASONS = new Set(['wrong', 'incomplete', 'ignored_instructions', 'too_slow', 'wrong_sources', 'out_of_date', 'other']);

/* ══════════════════════════════════════════════════════════════════════
   PUBLIC CONFIG - the handful of values a VISITOR's browser needs.

   The Worker holds GOOGLE_CLIENT_ID, and the browser did not - so "Continue
   with Google", the first button on the sign-up sheet, was dead for everybody
   except the owner, who had pasted the id into their own Settings. Same shape
   as the backend URL: configuration that lived in one person's localStorage
   while every visitor needed it.

   ONLY values that are public by design go in here. A Google client id, a
   Turnstile SITE key and a support address all appear in plain sight in
   ordinary use - in the OAuth URL, in the captcha widget's own markup, on the
   contact page. And only values a browser actually USES: the PayPal client id
   was served here until the browser-side PayPal SDK was removed, and an
   unused public value is still surface for nothing. Nothing
   that could sign, spend or authenticate is served: not STRIPE_SECRET_KEY, not
   TURNSTILE_SECRET, not GOOGLE_CLIENT_SECRET, not JWT_SECRET. A missing value
   is simply absent, so this also cannot be used to enumerate which secrets a
   deployment has - that is the admin readiness endpoint's job, behind a token.
   ══════════════════════════════════════════════════════════════════════ */
const PUBLIC_CONFIG_KEYS = [
  ['googleClientId',  'GOOGLE_CLIENT_ID'],
  ['supportEmail',    'SUPPORT_EMAIL'],
  /* A Turnstile SITE key is public by design - it sits in the HTML of every
     site that uses one. The SECRET is the other half and never leaves here.
     Without this the widget cannot render, no token is produced, and
     _verifyCaptcha refuses every sign-up and sign-in the moment
     TURNSTILE_SECRET is set. */
  ['turnstileSiteKey','TURNSTILE_SITE_KEY'],
];
/* ══════════════════════════════════════════════════════════════════════
   THE TOP OF THE FUNNEL - people who arrive and never sign up.

   _funnelMark already answers everything from signup onwards: signed up,
   got value, came back, paid. It cannot see the largest group there is, the
   people who looked at the page and left, so the one number that decides
   whether any of the marketing works - visitors who become accounts - was not
   computable from anything AMV held.

   The obvious fix was to serve an analytics endpoint to the browser and let
   `track()` beacon to it. That means a third party receiving a record of every
   visitor, a CSP widened to let it, and somebody else's cookie policy becoming
   AMV's problem. For ONE number.

   So this is first-party and deliberately impoverished. It increments a daily
   COUNTER. There is no identifier of any kind in it - no id, no address, no
   user agent, no referrer, nothing that could later be joined to a person -
   which is why it needs no consent banner to be honest and no processor
   agreement to be lawful. It cannot answer "who", only "how many", and how
   many is the entire question.

   Rate limited per IP because it is unauthenticated, and one visit per session
   is enforced by the browser rather than trusted from it - a caller who lies
   inflates a number that only they read. */
async function recordVisit(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || '';
  if (ip) {
    /* Generous: a person opening AMV in several tabs is normal. Bounded:
       an unauthenticated counter is otherwise free to inflate. */
    const r = await limitAction(env, `visit:${ip}`, 10, 200);
    if (!r.ok) return json({ ok: true, counted: false });
  }
  try { await _recordGrowth(env, 'visit'); } catch (e) {}
  return json({ ok: true, counted: true });
}

/* HOW LONG THE FIVE MAIN JOURNEYS TAKE, AND WHETHER THEY FINISH (Build 26
   audit A222; the owner's approval of Dec 21).

   POST /v1/journey { j, end, ms } from the page's journey() (02-state.js),
   which sends nothing unless the person accepted analytics. Counted here as a
   journey, an outcome and one of fourteen lengths of time, by month: there is
   no account, address, device or content in it, so nothing kept could be
   turned back into a person. Its body is checked to be exactly that. The
   address is used only to stop one caller inflating the figures, and is not
   stored with them. */
const JOURNEYS = { connect: 'Connecting an account', output: 'First words of an answer', restore: 'Work back after a refresh', checkout: 'Paying for a plan', handoff: 'Handing work to somebody' };
const JOURNEY_MS = [250, 500, 1000, 2000, 3000, 5000, 8000, 15000, 30000, 60000, 120000, 300000, 900000];
async function recordJourney(request, env){
  const lim = await limitAction(env, 'journey:' + _rlIp(request), 60, 2000);
  if(!lim.ok) return json({ ok: true, counted: false });
  const raw = await request.text().catch(() => '');
  let b = null; try{ b = raw.length <= 200 ? JSON.parse(raw) : null; }catch(e){ b = null; }
  const ms = b && Number(b.ms);
  if(!b || Object.keys(b).sort().join() !== 'end,j,ms' || !Object.prototype.hasOwnProperty.call(JOURNEYS, String(b.j)) || (b.end !== 'ok' && b.end !== 'fail') || !Number.isFinite(ms) || ms < 0 || ms > 86400000)
    return json({ error: 'That is not a journey.', code: 'bad_journey' }, 400);
  if(!env.AMV_COUNTER) return json({ ok: true, counted: false });
  let i = JOURNEY_MS.findIndex(x => ms < x); if(i < 0) i = JOURNEY_MS.length;
  try{ await _jobuseTally(env, 'journey:' + monthKey(), { op: 'tally', id: b.j + ':' + b.end + ':' + i, cap: 200 }); }
  catch(e){ return json({ ok: true, counted: false }); }
  return json({ ok: true, counted: true });
}
/* For the owner's console: how many, how many finished, and how long the
   finished ones took - "under N", as fine as the lengths that counted them. */
async function _journeyReport(env, month){
  if(!env.AMV_COUNTER) return [];
  const c = (await _jobuseTally(env, 'journey:' + month, { op: 'tallyGet' })).counts || {};
  return Object.keys(JOURNEYS).map(j => {
    const at = (end) => Array.from({ length: JOURNEY_MS.length + 1 }, (_, i) => c[j + ':' + end + ':' + i] | 0);
    const ok = at('ok'), sum = (a) => a.reduce((x, y) => x + y, 0), done = sum(ok), n = done + sum(at('fail'));
    const under = (q) => { if(!done) return null; let seen = 0; for(let i = 0; i < ok.length; i++){ seen += ok[i]; if(seen >= Math.ceil(q * done)) return i < JOURNEY_MS.length ? JOURNEY_MS[i] : Infinity; } return null; };
    const p = (q) => { const v = under(q); return v === Infinity ? 'over ' + JOURNEY_MS[JOURNEY_MS.length - 1] : v; };
    return { id: j, what: JOURNEYS[j], n, finishedPct: n ? +(done / n * 100).toFixed(1) : null, p50: p(0.5), p90: p(0.9) };
  });
}

/* THE PROCESSOR'S PRICES, NOT THE PAGE'S (Build 23 audit B23-31). Each
   configured plan price is read from Stripe - amount in minor units, currency,
   interval - and kept for six hours, so a plan page quotes what will actually
   be charged. Read only when the copy is missing, with a short deadline; if
   Stripe cannot be read, nothing is published and the page says the price is
   shown at checkout, as before. Prices are public facts (they are on every
   checkout page); the ids are not sent. */
const PLAN_PRICES_KEY = 'cfg:planprices:v2';
/* HOW MANY DECIMALS A CURRENCY'S AMOUNT CARRIES (Build 24 audit A25). Stripe
   sends amounts in the currency's smallest unit, and that is not always a
   hundredth: 2000 JPY is ¥2,000, not ¥20. Stripe's own lists of zero- and
   three-decimal currencies (docs.stripe.com/currencies); a currency on
   neither list and not a common two-decimal one is not published, and the
   page says the price is shown at checkout instead of guessing. */
const CUR_EXP0 = new Set(['bif','clp','djf','gnf','jpy','kmf','krw','mga','pyg','rwf','ugx','vnd','vuv','xaf','xof','xpf']);
const CUR_EXP3 = new Set(['bhd','jod','kwd','omr','tnd']);
const CUR_EXP2 = new Set(['usd','eur','gbp','cad','aud','nzd','chf','sek','nok','dkk','pln','czk','huf','ron','bgn','mxn','brl','inr','sgd','hkd','zar','aed','sar','ils','thb','myr','php','idr','try','cny','twd','cop','pen','ars','egp','ngn','kes','pkr','bdt','lkr']);
function _curExp(c){ return CUR_EXP0.has(c) ? 0 : CUR_EXP3.has(c) ? 3 : CUR_EXP2.has(c) ? 2 : null; }
/* ONE LOOKUP AT A TIME NO LONGER, AND A NEW PRICE SEEN AT ONCE (Build 24
   audit A66, A67). The prices were read one after another - eight at up to
   three seconds each on a cold start - and kept six hours under one key, so a
   plan moved to a new price kept quoting the old one until it expired. They
   are read together now, a refresh already under way is shared, and the copy
   is filed under a fingerprint of the configured price ids: a different id
   is a different key, read fresh. (A Stripe price's amount cannot be edited;
   a new amount is a new id.) */
let _planPricesFlight = null;
function _planPriceIds(env){
  const ids = [];
  for (const plan of ['pro', 'elite', 'ultra', 'team']) for (const cycle of ['month', 'year']) { const id = _stripePriceId(env, plan, cycle); if (id) ids.push([plan, cycle, id]); }
  return ids;
}
async function _planPricesCached(env) {
  if (!env.STRIPE_SECRET_KEY) return null;
  const ids = _planPriceIds(env);
  if (!ids.length) return null;
  let h = 2166136261 >>> 0; const sig = ids.map(x => x.join(':')).join('|');
  for (let i = 0; i < sig.length; i++) { h ^= sig.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  const key = PLAN_PRICES_KEY + ':' + h.toString(36);
  try { const hit = await env.AMV_KV.get(key); if (hit) return JSON.parse(hit); } catch (e) { /* an unreadable copy is read again from Stripe below */ }
  if (_planPricesFlight && _planPricesFlight.key === key) return _planPricesFlight.p;
  const p = (async () => {
    const out = {};
    await Promise.all(ids.map(async ([plan, cycle, id]) => {
      try {
        const r = await fetchDeadline('https://api.stripe.com/v1/prices/' + encodeURIComponent(id), { headers: { 'Authorization': 'Bearer ' + env.STRIPE_SECRET_KEY } }, 3000);
        if (!r || !r.ok) return;
        const pr = await r.json();
        /* ONLY A PRICE THAT CAN BE QUOTED AS IT IS (Build 24 audit A26, A29).
           A null unit_amount became 0 here and the page said Ultra renews at
           $0.00; a quarterly price was quoted as monthly and an archived one
           as yearly. Published only when active, per unit, one interval of
           the cadence asked for, with a whole amount actually present. */
        const rec = pr && pr.recurring, currency = String((pr && pr.currency) || '').toLowerCase(), exp = _curExp(currency);
        if (!pr || pr.active === false || pr.unit_amount === null || pr.unit_amount === undefined || !Number.isInteger(pr.unit_amount) || pr.unit_amount < 0) return;
        if ((pr.billing_scheme && pr.billing_scheme !== 'per_unit') || (pr.type && pr.type !== 'recurring') || !rec || rec.interval !== cycle || (rec.interval_count != null && rec.interval_count !== 1)) return;
        if (!/^[a-z]{3}$/.test(currency) || exp === null) return;
        (out[plan] = out[plan] || {})[cycle] = { amount: pr.unit_amount, currency, exp };
      } catch (e) { /* this one price is left out; the page says checkout shows it */ }
    }));
    if (!Object.keys(out).length) return null;
    try { await env.AMV_KV.put(key, JSON.stringify(out), { expirationTtl: 6 * 3600 }); } catch (e) { /* not kept: read again next time */ }
    return out;
  })();
  _planPricesFlight = { key, p };
  try { return await p; } finally { if (_planPricesFlight && _planPricesFlight.p === p) _planPricesFlight = null; }
}
/* THE PLANS PAYPAL SELLS HERE (Dec 22), { pro: { amount, currency, exp } } or null.
   Its keys were enough to call it ready, and nothing on the page led to it. Now it is
   offered, and only where it is right from end to end:
     - its keys, a plan of its own for the tier, and the webhook: without that one a
       payment is taken and no plan ever starts;
     - it charges by the month, with nothing before it and no end, exactly the price
       the page shows. That number lives in PayPal, so it is read from there: somebody
       agrees to one amount and is charged that one. Where they differ it is not
       offered and the owner is told;
     - AMV is not adding tax. PayPal has one rate for everybody and cannot work out a
       buyer's, so with tax on, every sale through it would leave the owner owing it.
   Kept for an hour, under the ids it was read for. */
const PAYPAL_PLANS_TTL_S = 3600;
function _paypalPrice(p) {
  const cycles = (p && p.billing_cycles) || [], c = cycles[0] || {}, f = c.frequency || {}, m = (c.pricing_scheme || {}).fixed_price || {}, tax = p && p.taxes;
  if (!p || p.status !== 'ACTIVE' || cycles.length !== 1 || c.tenure_type !== 'REGULAR' || f.interval_unit !== 'MONTH' || (+f.interval_count || 1) !== 1 || +c.total_cycles) return null;
  if (+(((p.payment_preferences || {}).setup_fee || {}).value) > 0 || (tax && +tax.percentage > 0 && tax.inclusive !== true)) return null;
  const currency = String(m.currency_code || '').toLowerCase(), exp = _curExp(currency), amount = Math.round(+m.value * Math.pow(10, exp || 0));
  return exp !== null && amount > 0 ? { amount, currency, exp } : null;
}
async function _paypalPlans(env) {
  const ids = [['pro', env.PAYPAL_PLAN_PRO], ['elite', env.PAYPAL_PLAN_ELITE], ['ultra', env.PAYPAL_PLAN_ULTRA]].filter(x => x[1]);
  if (!(env.PAYPAL_CLIENT_ID && env.PAYPAL_SECRET && env.PAYPAL_WEBHOOK_ID) || !ids.length || _taxOn(env)) return null;
  const key = 'cfg:paypalplans:' + (env.PAYPAL_MODE === 'live' ? 'live' : 'test') + ':' + ids.map(x => x.join('=')).join(',');
  let have = null;
  try { have = JSON.parse((await env.AMV_KV.get(key)) || 'null'); } catch (e) { /* an unreadable copy is read again from PayPal below */ }
  if (!have) {
    have = {};
    for (const [plan, id] of ids) { const price = _paypalPrice(await _paypalGet(env, 'v1/billing/plans/' + encodeURIComponent(id))); if (price) have[plan] = price; }
    await env.AMV_KV.put(key, JSON.stringify(have), { expirationTtl: PAYPAL_PLANS_TTL_S });
  }
  const shown = (await _planPricesCached(env)) || {}, out = {};
  for (const [plan] of ids) {
    const pays = have[plan], says = (shown[plan] || {}).month || { amount: Math.round(_planPriceUSD(plan) * 100), currency: 'usd', exp: 2 };
    if (pays && pays.amount === says.amount && pays.currency === says.currency) { out[plan] = pays; continue; }
    const say = (p) => (p.amount / Math.pow(10, p.exp)).toFixed(p.exp) + ' ' + p.currency.toUpperCase();
    await alertOnce(env, 'paypal_price_' + plan, 'PayPal is not offered for ' + plan + ': ' + (pays ? 'its plan there charges ' + say(pays) + ' a month and the page says ' + say(says) : 'its plan there is missing, switched off, or is not a plain monthly price')
      + '. Make one in PayPal for ' + say(says) + ' a month, with no trial, no setup fee and no tax, and put its id in PAYPAL_PLAN_' + plan.toUpperCase() + '.', 1440);
  }
  return Object.keys(out).length ? out : null;
}
async function publicConfig(request, env) {
  /* Unauthenticated by necessity - it is read before anybody has an account -
     so it is bounded per IP like the other open endpoints. */
  const ip = request.headers.get('CF-Connecting-IP') || 'anon';
  const blocked = await guardAction(env, `pubcfg:${ip}`, 30, 2000, 'config reads');
  if (blocked) return blocked;

  const out = { ok: true };
  /* WHICH PLANS CAN BE BOUGHT BY THE YEAR, so the page can offer the choice
     only where it will work. A toggle that leads to "not configured" is a
     toggle that should not have been drawn.

     The plan NAMES, never the price ids: the client needs to know the option
     exists, not what it is called at Stripe. */
  try{
    const yearly = [];
    for (const p of ['pro', 'family', 'elite', 'ultra', 'team']) {
      if (_stripePriceId(env, p, 'year')) yearly.push(p);
    }
    if (yearly.length) out.yearlyPlans = yearly;
    /* What each plan really costs, as Stripe holds it (Build 23 audit
       B23-31): the page drew $15/month from its own table beside a yearly
       choice whose price it could only call "shown at checkout". */
    const prices = await _planPricesCached(env);
    if (prices) out.planPrices = prices;
  }catch(e){}
  /* Which plans can be paid for with PayPal. In its sandbox only the owner may
     (_buyerRefused), so the page is told and shows it to nobody else. */
  try{
    const pp = await _paypalPlans(env);
    if (pp) out.paypal = { plans: Object.keys(pp), test: env.PAYPAL_MODE !== 'live' };
  }catch(e){ /* PayPal could not be asked: not offered now, asked again on the next read */ }
  for (const [field, secret] of PUBLIC_CONFIG_KEYS) {
    const v = String((env && env[secret]) || '').trim();
    if (v) out[field] = v;
  }
  /* WHETHER THE SESSION TRAVELS IN A COOKIE, said before anybody signs in.

     The refresh token is set as a cookie on the API's own host, and a browser
     keeps a cookie from a cross-origin response only if the request asked it
     to (credentials: 'include'). The page cannot ask for that on a deployment
     without the cookie - there the API answers `*`, and a credentialed request
     to `*` is refused outright - so it has to know which kind this is BEFORE
     the sign-in request, not from the sign-in response. Not a secret: it is
     the same fact the CORS headers already state. */
  if (_cookieAuthOn(env)) out.cookieSession = true;
  /* Which halves of server speech are switched on, so the page offers
     transcription and spoken answers only where they will work, and keeps the
     browser's own voice where they will not. Never the supplier or a price. */
  if (_speechListenOn(env) || _speechSpeakOn(env)) out.speech = { listen: _speechListenOn(env), speak: _speechSpeakOn(env) };
  /* Whether searches can score passages by meaning too (79-meaning.js). */
  if (_meaningOn(env)) out.meaning = true;
  /* AMV's hosted browser (72-web-takeover.js): chat is offered it only where there is one. */
  if (env.BROWSER) out.browser = true;
  /* WHICH CONNECTIONS ARE OFFERED HERE (09c): what is set up on this deployment and not
     switched off. The page draws Connect from this and nothing else; `connectListed` says
     whether the services of the list (12b) can be connected too. A server that cannot read
     its switches offers what is set up - a press asks the switch again. */
  { let sw = {};
    try{ sw = await _switches(env); }catch(e){ audit(env, 'offer_switches_unread', { why: String((e && e.message) || '').slice(0, 80) }); }
    const offered = connOffered(env, sw); if (offered.length) out.connect = offered;
    if (connListedOffered(env, sw)) out.connectListed = true;
    const ways = connOwnOffered(env, sw); if (ways.length) out.connectOwn = ways; }
  /* WHETHER A CUSTOM PLAN CAN BE BOUGHT (Build 26 audit A114, A115). The page
     offers Custom only when checkout would accept it: an offer that ends in
     "unknown plan" is worse than no offer. It turns on by itself once custom
     is priced here and added to SELLABLE_PLANS. */
  if (SELLABLE_PLANS.has('custom')) out.customPlan = true;
  /* Built directly rather than through json(), which takes only a body and a
     status - a third argument would have been silently ignored and the cache
     header would never have been sent. Five minutes is long enough to spare
     the Worker a request per page load and short enough that rotating a client
     id takes effect while you are still watching. */
  return new Response(JSON.stringify(out), { status: 200, headers: {
    'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300',
    ...CORS, ...SECURITY_HEADERS } });
}

async function feedbackRecord(request, env) {
  const user = await requireUser(request, env);
  if (!user) return json({ error: 'unauthorized' }, 401);
  // Cheap to send and easy to spam, so it is bounded like anything else.
  const blocked = await guardAction(env, `fb:${user.email}`, 30, 300, 'ratings');
  if (blocked) return blocked;

  const body = await request.json().catch(() => ({}));
  const rating = body.rating === 'up' ? 'up' : (body.rating === 'down' ? 'down' : null);
  if (!rating) return json({ error: 'rating must be up or down' }, 400);
  const engine = ENGINES[body.engine] ? body.engine : (RAW_TO_KEY[body.engine] || 'unknown');
  const feature = String(body.feature || 'chat').replace(/[^a-z_]/gi, '').slice(0, 24) || 'chat';
  const reason = FEEDBACK_REASONS.has(body.reason) ? body.reason : '';

  const mk = monthKey();
  await counter(env, `qual:${engine}:${rating}:${mk}`, { op: 'incr', amount: 1, ttlMs: 86400000 * 400 });
  await counter(env, `qualfeat:${feature}:${rating}:${mk}`, { op: 'incr', amount: 1, ttlMs: 86400000 * 400 });
  if (rating === 'down' && reason) {
    await counter(env, `qualwhy:${reason}:${mk}`, { op: 'incr', amount: 1, ttlMs: 86400000 * 400 });
  }
  /* Deliberately not audited with any content. The event itself is the record. */
  return json({ ok: true });
}

