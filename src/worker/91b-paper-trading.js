/* ══ THE PRACTICE ACCOUNT: orders, positions and P&L with pretend money ═════

   Owner, Dec 13: "all the no have to be yes" - the trading video places an
   order from chat and shows positions, P&L, order history and equity.
   Investing with real money was removed on Nov 15, and a real order moves
   somebody's money under rules AMV is not licensed for. So this is the same
   experience with practice money, and it is honest about being practice:

     · every account starts with 100,000 practice dollars, for pairs priced in
       US dollars (BTC-USD, ETH-USD, ...);
     · THE SERVER IS THE PRICE. A market order fills at the last price the
       server itself reads from the exchange - never a price the page or the
       model sends - with a 0.1% fee, so no fill can be invented;
     · limit and stop orders wait, and are filled the first time the market
       actually traded through their price after they were placed, read from
       each minute's high and low; at the better of the limit and the open,
       as an exchange would;
     · buying needs the practice cash, and selling more than is held opens a
       short only while the account's value covers it;
     · one change at a time per account, under its lock;
     · the chat asks before every order (paper_order is on the consent list),
       and the order is read back from the stored account before it is said
       to have happened.
   The record is per person and erased with the account. */
const PAPER_START = 100000;
const PAPER_FEE = 0.001;
const PAPER_PENDING_MAX = 50;
const PAPER_FILLS_MAX = 500;
const PAPER_SYMBOL = /^[A-Z0-9]{2,10}-USD$/;

function _paperNew(){ return { v: 1, cash: PAPER_START, start: PAPER_START, positions: {}, orders: [], fills: [], createdAt: Date.now() }; }
function _paperId(){ return 'po_' + crypto.randomUUID().replace(/-/g, '').slice(0, 16); }
const _paperRound = (x) => Math.round(x * 1e8) / 1e8;

/* Apply one fill to the account; refused (returns a reason) if it cannot be paid for. */
function _paperFill(acct, o, px, at){
  const qty = o.qty, cost = qty * px, fee = cost * PAPER_FEE, pos = acct.positions[o.symbol] || { qty: 0, avg: 0 };
  if(o.side === 'buy'){
    if(acct.cash < cost + fee) return 'not enough practice cash (' + acct.cash.toFixed(2) + ' left)';
    acct.cash -= cost + fee;
    if(pos.qty >= 0){ pos.avg = (pos.avg * pos.qty + px * qty) / (pos.qty + qty); pos.qty += qty; }
    else { pos.qty += qty; if(pos.qty > 0) pos.avg = px; else if(pos.qty === 0) pos.avg = 0; }
  } else {
    /* Selling past what is held opens a short, only while the account's value covers it. */
    const held = Math.max(0, pos.qty), shortAdd = Math.max(0, qty - held);
    if(shortAdd > 0){
      const value = _paperValueAt(acct, { [o.symbol]: px });
      const shortNow = Object.entries(acct.positions).reduce((a, [s, p]) => a + (p.qty < 0 ? -p.qty * (s === o.symbol ? px : (p.last || p.avg)) : 0), 0);
      if(shortNow + shortAdd * px > value) return 'a short that large is more than the practice account is worth';
    }
    acct.cash += cost - fee;
    if(pos.qty <= 0){ pos.avg = (pos.avg * -pos.qty + px * qty) / (-pos.qty + qty); pos.qty -= qty; }
    else { pos.qty -= qty; if(pos.qty < 0) pos.avg = px; else if(pos.qty === 0) pos.avg = 0; }
  }
  pos.qty = _paperRound(pos.qty); pos.last = px;
  if(pos.qty === 0) delete acct.positions[o.symbol]; else acct.positions[o.symbol] = pos;
  acct.fills.push({ id: o.id, symbol: o.symbol, side: o.side, type: o.type, qty, price: px, fee: _paperRound(fee), at });
  if(acct.fills.length > PAPER_FILLS_MAX) acct.fills = acct.fills.slice(-PAPER_FILLS_MAX);
  return null;
}
function _paperValueAt(acct, prices){
  let v = acct.cash;
  for(const [s, p] of Object.entries(acct.positions)) v += p.qty * (prices[s] != null ? prices[s] : (p.last || p.avg));
  return v;
}
/* Pending orders, checked against each minute since they were placed. */
async function _paperSettle(acct){
  const now = Date.now(), notes = [];
  for(const o of acct.orders.filter(x => x.status === 'open')){
    const got = await _marketFetch(o.symbol, (now - o.placedAt) < 290 * 60e3 ? '1m' : '1h');
    if(got.res) continue;
    for(const r of got.rows){
      /* Only a minute that ended after the order was placed can fill it. */
      const [t, op, hi, lo] = r; if((t + 60) * 1000 <= o.placedAt) continue;
      let px = null;
      if(o.type === 'limit' && o.side === 'buy' && lo <= o.price) px = Math.min(o.price, op);
      if(o.type === 'limit' && o.side === 'sell' && hi >= o.price) px = Math.max(o.price, op);
      if(o.type === 'stop' && o.side === 'buy' && hi >= o.price) px = Math.max(o.price, op);
      if(o.type === 'stop' && o.side === 'sell' && lo <= o.price) px = Math.min(o.price, op);
      if(px == null) continue;
      const why = _paperFill(acct, o, px, t * 1000);
      if(why){ o.status = 'rejected'; o.reason = why; notes.push(o.id + ': ' + why); }
      else { o.status = 'filled'; o.filledAt = t * 1000; o.fillPrice = px; }
      break;
    }
  }
  acct.orders = acct.orders.filter(x => x.status === 'open' || (now - (x.filledAt || x.placedAt) < 30 * 86400e3)).slice(-200);
  return notes;
}
async function _paperPrices(acct){
  const out = {};
  for(const s of Object.keys(acct.positions)){ const g = await _marketFetch(s, '1m'); if(!g.res && g.rows.length) out[s] = g.rows[g.rows.length - 1][4]; }
  return out;
}
function _paperShown(acct, prices){
  const positions = Object.entries(acct.positions).map(([symbol, p]) => {
    const last = prices[symbol] != null ? prices[symbol] : (p.last || p.avg);
    return { symbol, side: p.qty > 0 ? 'long' : 'short', qty: p.qty, avgEntry: p.avg, last, openPnl: _paperRound((last - p.avg) * p.qty) };
  });
  const equity = _paperValueAt(acct, prices);
  return { practice: true, currency: 'USD', cash: _paperRound(acct.cash), equity: _paperRound(equity), start: acct.start, totalPnl: _paperRound(equity - acct.start),
    positions, openOrders: acct.orders.filter(o => o.status === 'open'), recentOrders: acct.orders.filter(o => o.status !== 'open').slice(-20), fills: acct.fills.slice(-20) };
}
async function _withPaper(env, email, mutate){
  const em = String(email || '').toLowerCase();
  for(let i = 0; i < 6; i++){
    const lk = await _claimOnceDetail(env, 'rmut:paper', em, 15);
    if(lk.claimed){
      try{
        const acct = (await DB.get(env, 'paper', em)) || _paperNew();
        const out = await mutate(acct);
        if(out && out.write !== false) await DB.put(env, 'paper', em, acct);
        return out;
      } finally { await _releaseClaim(env, 'rmut:paper', em, lk.owner || null); }
    }
    if(lk.unavailable) break;
    await new Promise(r => setTimeout(r, 40 * (i + 1)));
  }
  return { res: json({ error: 'busy', message: 'The practice account is being changed by another request. Try again in a moment.' }, 409) };
}
async function _paperUser(request, env){
  const user = await requireUser(request, env);
  if(!user) return { res: json({ error: 'unauthorized' }, 401) };
  const lim = await limitAction(env, 'paper:' + user.email, 30, 2000);
  if(!lim.ok) return { res: json({ error: lim.code, message: lim.unavailable ? 'AMV could not check how often this was asked just now. Try again in a moment.' : 'The practice account was asked many times in a row. Wait a minute and try again.' }, lim.unavailable ? 503 : 429) };
  let b = {}; try{ b = await request.json(); }catch(e){ b = {}; }
  return { user, b };
}

async function paperAccount(request, env){
  const u = await _paperUser(request, env); if(u.res) return u.res;
  const out = await _withPaper(env, u.user.email, async (acct) => { const notes = await _paperSettle(acct); const prices = await _paperPrices(acct); return { body: { ..._paperShown(acct, prices), notes } }; });
  return out.res || json(out.body);
}
async function paperOrder(request, env){
  const u = await _paperUser(request, env); if(u.res) return u.res;
  const b = u.b;
  const symbol = String(b.symbol || '').trim().toUpperCase().replace(/[\/_ ]/g, '-');
  const side = b.side === 'sell' ? 'sell' : b.side === 'buy' ? 'buy' : '';
  const type = ['market', 'limit', 'stop'].includes(b.type) ? b.type : 'market';
  const qty = Number(b.qty), price = b.price == null ? null : Number(b.price);
  if(!PAPER_SYMBOL.test(symbol)) return json({ error: 'bad_symbol', message: 'The practice account trades pairs priced in US dollars, such as BTC-USD.' }, 400);
  if(!side) return json({ error: 'bad_side', message: 'Say buy or sell.' }, 400);
  if(!(Number.isFinite(qty) && qty > 0 && qty < 1e9)) return json({ error: 'bad_qty', message: 'Give an amount greater than zero.' }, 400);
  if(type !== 'market' && !(Number.isFinite(price) && price > 0)) return json({ error: 'bad_price', message: 'A ' + type + ' order needs its price.' }, 400);
  /* The price is the server's, read now from the exchange. */
  const got = await _marketFetch(symbol, '1m');
  if(got.res) return got.res;
  const last = got.rows[got.rows.length - 1][4];
  const out = await _withPaper(env, u.user.email, async (acct) => {
    await _paperSettle(acct);
    const o = { id: _paperId(), symbol, side, type, qty: _paperRound(qty), price: type === 'market' ? null : price, placedAt: Date.now(), status: 'open' };
    if(type === 'market'){
      const why = _paperFill(acct, o, last, Date.now());
      if(why) return { write: false, res: json({ error: 'refused', message: 'Not placed: ' + why + '.' }, 422) };
      o.status = 'filled'; o.filledAt = Date.now(); o.fillPrice = last;
    } else {
      if(acct.orders.filter(x => x.status === 'open').length >= PAPER_PENDING_MAX) return { write: false, res: json({ error: 'too_many', message: 'There are already ' + PAPER_PENDING_MAX + ' orders waiting. Cancel some first.' }, 422) };
    }
    acct.orders.push(o);
    return { order: o };
  });
  if(out.res) return out.res;
  /* Read back from what was stored, not from what was meant. */
  const stored = await DB.get(env, 'paper', u.user.email.toLowerCase());
  const seen = stored && stored.orders.find(x => x.id === out.order.id);
  if(!seen) return json({ error: 'not_recorded', message: 'The order could not be confirmed as recorded. Check the practice account before trying again.' }, 500);
  const prices = { [symbol]: last };
  audit(env, 'paper_order', { by: u.user.email, symbol, side, type, status: seen.status });
  return json({ ok: true, verified: true, order: seen, account: _paperShown(stored, prices) });
}
async function paperCancel(request, env){
  const u = await _paperUser(request, env); if(u.res) return u.res;
  const id = String(u.b.id || '');
  const out = await _withPaper(env, u.user.email, async (acct) => {
    await _paperSettle(acct);
    const o = acct.orders.find(x => x.id === id);
    if(!o) return { write: false, res: json({ error: 'not_found', message: 'There is no order with that number.' }, 404) };
    if(o.status !== 'open') return { write: false, res: json({ error: 'not_open', message: 'That order is already ' + o.status + '.', order: o }, 409) };
    o.status = 'cancelled'; o.cancelledAt = Date.now();
    return { order: o };
  });
  return out.res || json({ ok: true, order: out.order });
}
async function paperReset(request, env){
  const u = await _paperUser(request, env); if(u.res) return u.res;
  if(u.b.confirm !== true) return json({ error: 'confirm', message: 'Starting over clears every practice position and order. Send confirm: true to do it.' }, 400);
  /* Under the account's lock, so an order being filled at the same moment
     cannot be written back over the fresh account. */
  const out = await _withPaper(env, u.user.email, async (acct) => { for(const k of Object.keys(acct)) delete acct[k]; Object.assign(acct, _paperNew()); return { body: { ok: true, account: _paperShown(acct, {}) } }; });
  return out.res || json(out.body);
}
