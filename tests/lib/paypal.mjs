/* A PAYPAL THAT SAYS WHAT PAYPAL SAYS (Dec 22).

   Every suite wrote PayPal's messages by hand, and each put AMV's own name for
   the customer (`custom_id`) on a PAYMENT. PayPal promises that on a
   subscription. A payment names the subscription it was taken under, and a
   refund names only the payment - so suites that passed said nothing about the
   second month, which nobody was listening for.

   This one keeps books: a subscription has payments, a payment can be sent back
   in part or whole. Its messages carry what PayPal documents and nothing that
   merely would have been convenient:

     BILLING.SUBSCRIPTION.*   the subscription, with custom_id, plan_id and what has been paid
     PAYMENT.SALE.COMPLETED   the payment: its own id, the amount, billing_agreement_id
     PAYMENT.SALE.REFUNDED    the refund: its own id, sale_id, an amount below zero
     PAYMENT.SALE.REVERSED    money PayPal took back

   Written from PayPal's published reference for Subscriptions and for v1 sales.
   It is not PayPal: a run in their sandbox is what proves the real thing. */
const J = (o, status = 200) => new Response(o === null ? null : JSON.stringify(o), { status });
const no = (status, name) => J({ name }, status);
const iso = (t) => new Date(t === undefined ? Date.now() : t).toISOString().replace(/\.\d+Z$/, 'Z');
/* The same day next month, or its last day: how PayPal bills. */
const monthOn = (t) => { const d = new Date(t), day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate())); return d.getTime(); };

export function strictPaypal() {
  const P = { plans: {}, subs: {}, sales: {}, ended: [], calls: [], token: true, cancel: 204, lose: '', down: () => false, signed: true, n: 0 };
  const price = new Map();

  P.subscribe = ({ id = 'I-' + (++P.n), plan_id = 'P-PRO', custom_id = '', value = '20.00', currency = 'USD', status = 'ACTIVE' } = {}) => {
    price.set(id, { value, currency });
    return P.subs[id] = { id, status, plan_id, custom_id, quantity: '1', create_time: iso(), start_time: iso(),
      billing_info: { outstanding_balance: { currency_code: currency, value: '0.0' }, cycle_executions: [{ tenure_type: 'REGULAR', sequence: 1, cycles_completed: 0 }], next_billing_time: iso(), failed_payments_count: 0 } };
  };
  P.plan = (id, more = {}) => Object.assign({ id, status: 'ACTIVE', billing_cycles: [{ frequency: { interval_unit: 'MONTH', interval_count: 1 }, tenure_type: 'REGULAR', sequence: 1, total_cycles: 0,
    pricing_scheme: { fixed_price: { value: more.value || '20.0', currency_code: more.currency || 'USD' } } }], payment_preferences: { setup_fee: { value: '0.0', currency_code: 'USD' } } }, more);
  /* A payment taken now under `id`. */
  P.pay = (id) => {
    const s = P.subs[id], p = price.get(id) || { value: '20.00', currency: 'USD' }, sale = 'SALE' + (++P.n);
    s.billing_info = Object.assign({}, s.billing_info, { last_payment: { amount: { currency_code: p.currency, value: p.value }, time: iso() }, next_billing_time: iso(monthOn(Date.now())) });
    return P.sales[sale] = { id: sale, state: 'completed', amount: { total: p.value, currency: p.currency, details: { subtotal: p.value } }, payment_mode: 'INSTANT_TRANSFER',
      protection_eligibility: 'ELIGIBLE', transaction_fee: { value: '1.20', currency: p.currency }, billing_agreement_id: id, create_time: iso(), update_time: iso(),
      links: [{ href: 'https://api.paypal.com/v1/payments/sale/' + sale, rel: 'self', method: 'GET' }, { href: 'https://api.paypal.com/v1/payments/sale/' + sale + '/refund', rel: 'refund', method: 'POST' }] };
  };
  /* `value` of a payment sent back, or all of it. The refund is what comes back. */
  P.refund = (sale, value) => {
    const s = P.sales[sale.id || sale], total = +s.amount.total, had = +(s.back || 0), back = value === undefined ? total - had : +value;
    Object.defineProperty(s, 'back', { value: had + back, writable: true, configurable: true });
    s.state = s.back >= total ? 'refunded' : 'partially_refunded'; s.update_time = iso();
    return { id: 'REF' + (++P.n), sale_id: s.id, state: 'completed', amount: { total: (-back).toFixed(2), currency: s.amount.currency }, refund_from_transaction_fee: { value: '1.20', currency: s.amount.currency }, create_time: iso(), update_time: iso(),
      links: [{ href: 'https://api.paypal.com/v1/payments/refund/REF' + P.n, rel: 'self', method: 'GET' }, { href: 'https://api.paypal.com/v1/payments/sale/' + s.id, rel: 'sale', method: 'GET' }] };
  };
  /* Taken back by PayPal: its own entry, below zero, under the same subscription. */
  P.reverse = (sale) => { const s = P.sales[sale.id || sale]; return { id: 'REV' + (++P.n), state: 'completed', amount: { total: '-' + s.amount.total, currency: s.amount.currency }, billing_agreement_id: s.billing_agreement_id, create_time: iso(), update_time: iso(), links: [] }; };

  P.fetch = async (u, opts = {}) => {
    const method = opts.method || 'GET', at = (re) => re.exec(decodeURIComponent(u.pathname));
    P.calls.push({ method, path: u.pathname });
    if (u.pathname === '/v1/oauth2/token') return P.token ? J({ access_token: 'T' }) : J({}, 401);
    if (P.down(method, u.pathname)) return no(503, 'SERVICE_UNAVAILABLE');
    if (!/^Bearer ./.test((opts.headers || {}).Authorization || '')) return no(401, 'AUTHENTICATION_FAILURE');
    let m;
    if (method === 'POST' && u.pathname === '/v1/notifications/verify-webhook-signature') {
      const b = JSON.parse(opts.body || '{}'), need = ['auth_algo', 'cert_url', 'transmission_id', 'transmission_sig', 'transmission_time', 'webhook_id', 'webhook_event'].filter(k => !b[k]);
      return need.length ? no(400, 'INVALID_REQUEST') : J({ verification_status: P.signed ? 'SUCCESS' : 'FAILURE' });
    }
    if (method === 'GET' && (m = at(/^\/v1\/payments\/sale\/([^/]+)$/))) return P.noSales ? no(410, 'GONE') : P.sales[m[1]] ? J(P.sales[m[1]]) : no(404, 'INVALID_RESOURCE_ID');
    /* The newer shape of the same payment: the customer's name, and no subscription. */
    if (method === 'GET' && (m = at(/^\/v2\/payments\/captures\/([^/]+)$/))) { const s = P.sales[m[1]], sub = s && P.subs[s.billing_agreement_id];
      return s ? J({ id: s.id, status: { completed: 'COMPLETED', refunded: 'REFUNDED', partially_refunded: 'PARTIALLY_REFUNDED' }[s.state], amount: { value: s.amount.total, currency_code: s.amount.currency }, custom_id: sub && sub.custom_id, create_time: s.create_time }) : no(404, 'RESOURCE_NOT_FOUND'); }
    /* A plan nobody described is a plain monthly one for $20. */
    if (method === 'GET' && (m = at(/^\/v1\/billing\/plans\/([^/]+)$/))) return P.plans[m[1]] === null ? no(404, 'RESOURCE_NOT_FOUND') : J(P.plan(m[1], P.plans[m[1]]));
    if (method === 'POST' && u.pathname === '/v1/billing/subscriptions') {
      const b = JSON.parse(opts.body || '{}'); if (!b.plan_id || P.plans[b.plan_id] === null) return no(404, 'RESOURCE_NOT_FOUND');
      if (String(b.custom_id || '').length > 127) return no(400, 'INVALID_REQUEST');
      const s = P.subscribe({ plan_id: b.plan_id, custom_id: b.custom_id, status: 'APPROVAL_PENDING' });
      return J({ id: s.id, status: s.status, links: [{ href: 'https://www.paypal.com/webapps/billing/subscriptions?ba_token=BA-' + s.id, rel: 'approve', method: 'GET' }] }, 201);
    }
    if (method === 'GET' && (m = at(/^\/v1\/billing\/subscriptions\/([^/]+)$/))) return P.subs && P.subs[m[1]] ? J(P.subs[m[1]]) : no(404, 'RESOURCE_NOT_FOUND');
    if (method === 'POST' && (m = at(/^\/v1\/billing\/subscriptions\/([^/]+)\/cancel$/))) {
      /* A reason is required, 1 to 128 characters. Over is over: PayPal answers
         422 to a second cancellation, and the next payment's date goes with the
         subscription. */
      const why = String((JSON.parse(opts.body || '{}')).reason || ''); if (!why || why.length > 128) return no(400, 'INVALID_REQUEST');
      const rec = P.subs && P.subs[m[1]]; if (P.lose === 'before') throw new TypeError('network lost');
      if (rec && rec.status === 'CANCELLED') return no(422, 'UNPROCESSABLE_ENTITY');
      if (P.cancel === 204) { P.ended.push(m[1]); if (rec) { rec.status = 'CANCELLED'; if (rec.billing_info) delete rec.billing_info.next_billing_time; } }
      if (P.lose === 'after') throw new TypeError('network lost');
      return J(P.cancel === 204 ? null : {}, P.cancel);
    }
    return no(404, 'RESOURCE_NOT_FOUND');
  };
  return P;
}
