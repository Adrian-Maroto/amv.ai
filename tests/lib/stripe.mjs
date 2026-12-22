/* A STRIPE THAT REFUSES WHAT STRIPE REFUSES (Dec 21).

   Every payment suite stood in for Stripe with something that accepted any
   parameter and answered in whatever shape the test's author had in mind. Two
   faults lived behind that: a parameter Stripe has never known (Build 23
   B23-24), and fields it moved years ago that AMV went on reading as if they
   were there. So this one:

     - answers a parameter it does not know with a 400, as Stripe does;
     - answers in the shape of the version AMV names, and records any call that
       names none (S.unpinned - a suite asserts it is empty);
     - keeps real books: a subscription has invoices, an invoice spends the
       customer's credit first, and credit is only what was put there.

   Events can be rendered in either shape (`old` is before 2025-03-31), because
   the version a webhook is sent in belongs to its endpoint and not to AMV.

   Written from the type definitions in Stripe's Node SDK 23.4.0. It is still
   not Stripe: a run with test keys is what proves the real thing. */
import { strictPaypal } from './paypal.mjs';
export const PINNED = '2026-03-25.dahlia';
/* Every parameter a Checkout session takes, from the same definitions. */
const CHECKOUT = ('adaptive_pricing after_expiration allow_promotion_codes allowed_payment_method_types automatic_tax billing_address_collection branding_settings cancel_url client_reference_id consent_collection currency custom_fields custom_text customer customer_account customer_creation customer_email customer_update discounts excluded_payment_method_types expand expires_at integration_identifier invoice_creation line_items locale managed_payments metadata mode name_collection optional_items origin_context payment_intent_data payment_method_collection payment_method_configuration payment_method_data payment_method_options permissions phone_number_collection redirect_on_completion return_url saved_payment_method_options setup_intent_data shipping_address_collection shipping_options submit_type subscription_data success_url tax_id_collection ui_mode wallet_options').split(' ');
const J = (o, status = 200) => new Response(o === null ? null : JSON.stringify(o), { status });
const refuse = (message, status = 400) => J({ error: { message } }, status);

export function strictStripe() {
  const S = { subs: {}, invoices: {}, packs: {}, asked: {}, opened: new Map(), sessions: {}, txns: [], calls: [], unpinned: [], alerts: [], keys: new Map(), n: 0, cash: 0,
              fail: () => 0, lose: () => '', paypal: strictPaypal() };
  const sec = (t) => Math.floor((t === undefined ? Date.now() : t) / 1000);

  S.balance = (cus) => S.txns.filter(t => t.customer === cus).reduce((a, t) => a + t.amount, 0);
  S.txn = (customer, amount, currency, more) => { const t = Object.assign({ id: 'cbtxn_' + (++S.n), object: 'customer_balance_transaction', amount, currency, customer, created: sec(), type: 'adjustment', metadata: {}, description: null }, more || {}); S.txns.unshift(t); return t; };
  /* An invoice for `total`, paid from credit first and then by card. */
  S.bill = (sub, { total, reason = 'subscription_cycle', status = 'paid', start, end, lines }) => {
    const id = 'in_' + (++S.n), have = Math.max(0, -S.balance(sub.customer)), applied = status === 'paid' ? Math.min(have, Math.max(0, total)) : 0;
    if (applied) S.txn(sub.customer, applied, sub.currency, { type: 'applied_to_invoice', invoice: id });
    const cash = status === 'paid' ? Math.max(0, total) - applied : 0; S.cash += cash;
    S.invoices[id] = { id, customer: sub.customer, sub: sub.id, status, total, cash, from: -have, applied, currency: sub.currency, created: sec(), reason, pi: 'pi_' + id, charge: 'ch_' + id, refunded: 0,
      lines: lines || [{ amount: total, price: sub.price, every: sub.every, qty: sub.qty, start: start || sub.start, end: end || sub.end, proration: false }] };
    sub.latest = id; return S.invoices[id];
  };
  S.subscribe = ({ id, customer = 'cus_1', price = 'price_pro', minor = 1500, every = 'month', currency = 'usd', qty = 1, status = 'active', total, unpaid = false, days }) => {
    const start = sec(), e = new Date(start * 1000);
    if (days) e.setUTCDate(e.getUTCDate() + days); else if (every === 'year') e.setUTCFullYear(e.getUTCFullYear() + 1); else e.setUTCMonth(e.getUTCMonth() + 1);
    const s = S.subs[id] = { id, customer, status, created: start, start, end: sec(e.getTime()), anchor: start, price, minor, every, currency, qty, off: false };
    S.bill(s, { total: total === undefined ? minor * qty : total, reason: 'subscription_create', status: unpaid ? 'open' : 'paid' });
    return s;
  };

  /* A Checkout for a one-time payment, finished: the payment it leaves, and the session as
     a message carries it. Whose it is comes from what was asked: a customer named, one made
     for it, or nobody - a payment made as a guest is in no customer's list. */
  S.finish = (id) => {
    const a = S.asked[id], n = ++S.n, currency = a['line_items[0][price_data][currency]'], cash = +a['line_items[0][price_data][unit_amount]'] * (+a['line_items[0][quantity]'] || 1);
    const meta = (at) => Object.fromEntries(Object.entries(a).filter(([k]) => k.startsWith(at + '[')).map(([k, v]) => [k.slice(at.length + 1, -1), v]));
    const x = S.packs['pi_pack_' + n] = { pi: 'pi_pack_' + n, charge: 'ch_pack_' + n, customer: a.customer || (a.customer_creation === 'always' ? 'cus_made_' + n : null), cash, refunded: 0, currency, created: sec(), metadata: meta('payment_intent_data[metadata]') };
    S.cash += cash;
    return S.sessions[id] = { id, object: 'checkout.session', mode: 'payment', status: 'complete', payment_status: 'paid', customer: x.customer, customer_email: a.customer_email || null, payment_intent: x.pi, amount_total: cash, currency, created: x.created, metadata: meta('metadata') };
  };
  const payments = () => [...Object.values(S.invoices), ...Object.values(S.packs)];

  /* ---- one record, two shapes */
  S.sub = (s, shape = 'new') => {
    const item = { id: 'si_' + s.id, quantity: s.qty, price: { id: s.price, unit_amount: s.minor, currency: s.currency, recurring: { interval: s.every } } };
    const o = { id: s.id, object: 'subscription', customer: s.customer, status: s.status, created: s.created, cancel_at_period_end: s.off, billing_cycle_anchor: s.anchor, latest_invoice: s.latest, items: { data: [item] } };
    Object.assign(shape === 'old' ? o : item, { current_period_start: s.start, current_period_end: s.end });
    return o;
  };
  S.inv = (i, shape = 'new', expand = []) => {
    const o = { id: i.id, object: 'invoice', customer: i.customer, status: i.status, total: i.total, amount_paid: i.cash, starting_balance: i.from || 0, ending_balance: (i.from || 0) + (i.applied || 0), currency: i.currency, created: i.created, billing_reason: i.reason, post_payment_credit_notes_amount: 0,
      status_transitions: { paid_at: i.status === 'paid' ? i.created : null }, attempt_count: 1 };
    o.lines = { data: i.lines.map(l => Object.assign({ amount: l.amount, quantity: l.qty, period: { start: l.start, end: l.end } }, shape === 'old'
      ? { price: { id: l.price, recurring: { interval: l.every } }, proration: l.proration }
      : { pricing: { type: 'price_details', price_details: { price: l.price, product: 'prod_1' } }, parent: { type: 'subscription_item_details', subscription_item_details: { proration: l.proration, subscription: i.sub } } })) };
    if (shape === 'old') Object.assign(o, { subscription: i.sub, charge: i.charge, payment_intent: i.pi });
    else o.parent = { type: 'subscription_details', quote_details: null, subscription_details: { subscription: i.sub, metadata: {} } };
    if (expand.includes('data.payments')) o.payments = { data: [{ id: 'inpay_' + i.id, invoice: i.id, status: 'paid', payment: { type: 'payment_intent', payment_intent: i.pi } }] };
    return o;
  };
  S.charge = (i, shape = 'new') => Object.assign({ id: i.charge, object: 'charge', receipt_url: 'https://pay.stripe.com/receipts/' + i.charge, customer: i.customer, payment_intent: i.pi, amount: i.cash, amount_refunded: i.refunded, refunded: i.refunded >= i.cash && i.cash > 0, currency: i.currency, metadata: {} }, shape === 'old' ? { invoice: i.id } : {});

  /* ---- the API: [method, path, the parameters it knows, what it does] */
  const byId = (id) => S.subs[id] ? J(S.sub(S.subs[id])) : refuse('No such subscription', 404);
  const ROUTES = [
    ['GET', /^subscriptions$/, ['status', 'limit', 'customer', 'price', 'starting_after', 'expand'], (m, p) => J({ data: Object.values(S.subs).filter(s => s.customer === p.get('customer') && (p.get('status') === 'all' || s.status === (p.get('status') || 'active'))).map(s => S.sub(s)) })],
    ['POST', /^subscriptions$/, ['customer', 'items', 'expand', 'metadata', 'automatic_tax'], (m, p) => {
      if (/payment_intent/.test(p.get('expand[0]') || '')) return refuse('This property cannot be expanded (payment_intent).');
      const s = S.subscribe({ id: 'sub_form', customer: p.get('customer'), price: p.get('items[0][price]'), minor: 7500, status: S.needsBank ? 'incomplete' : 'active', unpaid: !!S.needsBank });
      return J(Object.assign(S.sub(s), { latest_invoice: Object.assign(S.inv(S.invoices[s.latest]), { confirmation_secret: { type: 'payment_intent', client_secret: 'pi_secret_1' } }) })); }],
    ['GET', /^subscriptions\/([^/]+)$/, ['expand'], (m) => byId(m[1])],
    ['POST', /^subscriptions\/([^/]+)$/, ['cancel_at_period_end', 'metadata', 'items', 'proration_behavior', 'payment_behavior', 'proration_date', 'expand'], (m, p) => {
      const s = S.subs[m[1]]; if (!s) return refuse('No such subscription', 404);
      if (s.status === 'canceled' && [...p.keys()].some(k => !/^(metadata|expand|cancellation_details)/.test(k))) return refuse('A canceled subscription can only update its cancellation_details and metadata.');
      if (p.has('cancel_at_period_end')) s.off = p.get('cancel_at_period_end') === 'true';
      if (p.has('items[0][quantity]')) {
        if (p.get('items[0][id]') !== 'si_' + s.id) return refuse('No such subscription item: ' + p.get('items[0][id]'));
        const n = +p.get('items[0][quantity]'), how = p.get('proration_behavior') || 'create_prorations', left = (s.end - sec()) / (s.end - s.start), owed = Math.round(s.minor * (n - s.qty) * left);
        if (how === 'always_invoice' && owed > 0 && S.decline && p.get('payment_behavior') === 'error_if_incomplete') return J({ error: { type: 'card_error', code: 'card_declined', message: 'Your card was declined.' } }, 402);
        const was = s.qty; s.qty = n;
        if (how === 'always_invoice' && owed) { const l = (amount, qty) => ({ amount, price: s.price, every: s.every, qty, start: sec(), end: s.end, proration: true });
          S.bill(s, { total: owed, reason: 'subscription_update', status: S.decline ? 'open' : 'paid', lines: [l(-Math.round(s.minor * was * left), was), l(Math.round(s.minor * n * left), n)] }); }
      }
      return byId(m[1]); }],
    ['DELETE', /^subscriptions\/([^/]+)$/, ['prorate', 'invoice_now', 'cancellation_details', 'expand'], (m) => { const s = S.subs[m[1]]; if (!s) return refuse('No such subscription', 404); s.status = 'canceled'; return byId(m[1]); }],
    ['GET', /^invoices$/, ['customer', 'limit', 'status', 'subscription', 'created', 'expand', 'starting_after'], (m, p) => J({ data: Object.values(S.invoices).filter(i => (!p.get('subscription') || i.sub === p.get('subscription')) && (!p.get('customer') || i.customer === p.get('customer')) && (!p.get('status') || i.status === p.get('status')) && i.created >= +(p.get('created[gte]') || 0)).reverse().slice(0, +(p.get('limit') || 10)).map(i => S.inv(i, 'new', p.getAll('expand[]'))) })],
    ['GET', /^invoices\/([^/]+)$/, ['expand'], (m) => S.invoices[m[1]] ? J(S.inv(S.invoices[m[1]])) : refuse('No such invoice', 404)],
    ['GET', /^invoice_payments$/, ['payment', 'invoice', 'limit', 'status'], (m, p) => p.get('payment[type]') !== 'payment_intent' ? refuse('Missing required param: payment[type].') : J({ data: Object.values(S.invoices).filter(i => i.pi === p.get('payment[payment_intent]')).map(i => ({ id: 'inpay_' + i.id, object: 'invoice_payment', invoice: i.id, status: 'paid' })) })],
    ['GET', /^charges\/([^/]+)$/, ['expand'], (m) => { const i = payments().find(x => x.charge === m[1]); return i ? J(S.charge(i)) : refuse('No such charge', 404); }],
    ['GET', /^customers\/([^/]+)\/balance_transactions$/, ['limit', 'created', 'invoice', 'expand', 'starting_after'], (m, p) => J({ data: S.txns.filter(t => t.customer === m[1]).slice(0, +(p.get('limit') || 10)) })],
    ['POST', /^customers\/([^/]+)\/balance_transactions$/, ['amount', 'currency', 'description', 'metadata', 'expand'], (m, p, key) => {
      if (key && S.keys.has(key)) return J(S.keys.get(key));
      if (!/^-?\d+$/.test(p.get('amount') || '')) return refuse('Invalid integer: ' + p.get('amount'));
      const t = S.txn(m[1], +p.get('amount'), p.get('currency'), { description: p.get('description'), metadata: Object.fromEntries([...p].filter(([k]) => /^metadata\[/.test(k)).map(([k, v]) => [k.slice(9, -1), v])) });
      if (key) S.keys.set(key, t); return J(t); }],
    ['GET', /^customers\/([^/]+)\/balance_transactions\/([^/]+)$/, ['expand'], (m) => { const t = S.txns.find(x => x.id === m[2] && x.customer === m[1]); return t ? J(S.misread ? Object.assign({}, t, { amount: 0 }) : t) : refuse('No such transaction', 404); }],
    ['GET', /^customers\/([^/]+)$/, ['expand'], (m) => J({ id: m[1], object: 'customer', balance: S.balance(m[1]), currency: 'usd', metadata: {} })],
    ['POST', /^customers(\/[^/]+)?$/, ['email', 'metadata', 'invoice_settings'], (m) => J({ id: m[1] ? m[1].slice(1) : 'cus_1' })],
    ['POST', /^payment_methods\/([^/]+)\/attach$/, ['customer'], (m) => J({ id: m[1] })],
    /* An attempt named by a key is one session however often it is sent, finished or not. */
    ['POST', /^checkout\/sessions$/, CHECKOUT, (m, p, key) => key && S.opened.has(key) ? (S.opened.get(key).p === p.toString() ? J(S.opened.get(key).d) : refuse('Keys for idempotent requests can only be used with the same parameters they were first used with.'))
      : p.has('customer') && p.has('customer_email') ? refuse('You may only specify one of these parameters: customer, customer_email.')
      : [...p.keys()].some(k => /^customer_update\[/.test(k)) && !p.has('customer') ? refuse('`customer_update` can only be used with `customer`.')
      : p.get('automatic_tax[enabled]') === 'true' && p.has('customer') && p.get('customer_update[address]') !== 'auto' ? refuse('Automatic tax calculation in Checkout requires a valid address on the Customer.')
      : p.has('customer_creation') && p.get('mode') === 'subscription' ? refuse('`customer_creation` can only be used in `payment` mode.')
      : (() => { const d = { id: 'cs_' + (++S.n), url: 'https://checkout.test/s', client_secret: 'cs_secret' }; S.asked[d.id] = Object.fromEntries(p); if (key) S.opened.set(key, { p: p.toString(), d }); return J(d); })()],
    ['GET', /^checkout\/sessions\/([^/]+)$/, ['expand'], (m) => S.sessions[m[1]] ? J(S.sessions[m[1]]) : refuse('No such checkout.session', 404)],
    ['POST', /^billing_portal\/sessions$/, ['after_expiration', 'configuration', 'customer', 'customer_account', 'expand', 'flow_data', 'locale', 'on_behalf_of', 'return_url'], () => J({ id: 'bps_1', url: 'https://portal.test/s' })],
    ['GET', /^payment_intents$/, ['created', 'customer', 'customer_account', 'ending_before', 'expand', 'limit', 'starting_after'], (m, p) => {
      const n = +(p.get('limit') || 10), all = payments().filter(x => x.cash > 0 && (!p.get('customer') || x.customer === p.get('customer'))).sort((a, b) => b.created - a.created), open = [...p].some(([k, v]) => /^expand\[/.test(k) && v === 'data.latest_charge');
      if (n < 1 || n > 100) return refuse('Invalid integer: ' + n + ' is not between 1 and 100');
      return J({ object: 'list', has_more: all.length > n, data: all.slice(0, n).map(x => ({ id: x.pi, object: 'payment_intent', customer: x.customer, amount: x.cash, amount_received: x.cash, currency: x.currency, created: x.created, status: 'succeeded', metadata: x.metadata || {}, latest_charge: open ? S.charge(x) : x.charge })) }); }],
    ['GET', /^payment_intents\/([^/]+)$/, ['expand', 'client_secret'], (m) => { const i = payments().find(x => x.pi === m[1]); return i ? J({ id: i.pi, object: 'payment_intent', latest_charge: Object.assign(S.charge(i), { payment_method_details: { card: { fingerprint: 'fpCARD0001' } } }) }) : refuse('No such payment_intent', 404); }],
    ['POST', /^refunds$/, ['amount', 'charge', 'currency', 'customer', 'expand', 'instructions_email', 'metadata', 'origin', 'payment_intent', 'reason', 'refund_application_fee', 'reverse_transfer'], (m, p) => { const i = Object.values(S.invoices).find(x => x.pi === p.get('payment_intent') || x.charge === p.get('charge')); if (!i) return refuse('No such charge', 404); i.refunded = i.cash; return J({ id: 're_' + i.id, status: 'succeeded', amount: i.cash, currency: i.currency }); }],
    ['GET', /^refunds\/re_([^/]+)$/, ['expand'], (m) => J({ id: 're_' + m[1], status: 'succeeded', amount: S.invoices[m[1]].cash, currency: S.invoices[m[1]].currency })],
    ['GET', /^charges$/, ['limit', 'starting_after', 'ending_before', 'created', 'customer', 'payment_intent', 'transfer_group', 'expand'], () => J({ data: Object.values(S.invoices).map(i => S.charge(i)), has_more: false })],
    ['GET', /^prices\/([^/]+)$/, ['expand'], (m) => J({ id: m[1], active: true, type: 'recurring', billing_scheme: 'per_unit', unit_amount: 1500, currency: 'usd', recurring: { interval: /_y$/.test(m[1]) ? 'year' : 'month', interval_count: 1 } })],
  ];
  S.fetch = async (url, opts = {}) => {
    const u = new URL(String(url && url.url ? url.url : url)), method = opts.method || 'GET';
    if (u.host === 'alert.test') { S.alerts.push(String(opts.body)); return J({}); }
    if (/paypal/.test(u.host)) return S.paypal.fetch(u, opts);
    if (u.host !== 'api.stripe.com') return J({});
    const path = decodeURIComponent(u.pathname.replace(/^\/v1\//, '')), h = opts.headers || {};
    const p = method === 'POST' ? new URLSearchParams(String(opts.body || '')) : u.searchParams;
    S.calls.push({ method, path, p, key: h['Idempotency-Key'] || '' });
    if (h['Stripe-Version'] !== PINNED) S.unpinned.push(method + ' ' + path);
    const down = S.fail(method, path); if (down) return refuse('Something went wrong.', down);
    /* A call that never comes back: 'before' Stripe did it, or 'after' - when it
       did, the card was charged, and only the word of it was lost. */
    const lost = S.lose(method, path); if (lost === 'before') throw new TypeError('network lost');
    for (const [mm, re, known, run] of ROUTES) {
      const m = mm === method && re.exec(path); if (!m) continue;
      const odd = [...p.keys()].find(k => !known.includes(k.replace(/\[.*$/, '')));
      const out = odd ? refuse('Received unknown parameter: ' + odd) : run(m, p, h['Idempotency-Key']);
      if (lost) throw new TypeError('network lost');
      return out;
    }
    return refuse('Unrecognized request URL (' + method + ': /v1/' + path + ')', 404);
  };
  return S;
}

/* A clock a suite can move: `at('2026-12-05T12:00:00Z')`. */
export function movableClock(start) {
  const Real = Date; let t = Real.parse(start);
  globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(t); } static now() { return t; } };
  return { at: (iso) => { t = Real.parse(iso); }, days: (n) => { t += n * 86400000; }, mins: (n) => { t += n * 60000; } };
}
