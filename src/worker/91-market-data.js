/* ══ MARKET DATA: real candles for chat's market charts ═════════════════════

   POST /v1/market/candles { symbol, tf, bars? (up to 1500) } -> { symbol, tf, source, asOf,
   candles: [[time, open, high, low, close, volume], ...] oldest first }

   Owner, Dec 13 (a trading-assistant video): "can AMV do all of this?". The
   chart, the indicators and the signals are only as true as the prices under
   them, so the prices come from a market, never from the model:

     · crypto pairs (BTC-USD, ETH-EUR, ...) from Coinbase Exchange's public
       candles endpoint - no key, documented, the exchange's own trades;
     · stocks and futures need a paid market-data provider, which is the
       owner's choice and contract. Until one is set up the answer says so,
       by name, instead of inventing a price or reaching for an unofficial
       scraper.

   Read only: nothing here can place, change or cancel an order - AMV removed
   investing on Nov 15, and a market chart does not bring it back.

   Signed in, limited per person, every value checked, the provider's answer
   checked row by row (a candle whose high is under its low is not a candle),
   and cached for a minute so a chat that redraws does not ask again. */
const MARKET_TF = { '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '6h': 21600, '1d': 86400 };
const MARKET_SYMBOL = /^[A-Z0-9]{2,10}-[A-Z]{2,5}$/;
const MARKET_SOURCE = 'Coinbase Exchange';

function _marketRows(raw){
  if(!Array.isArray(raw)) return null;
  const rows = [];
  for(const r of raw){
    /* Coinbase: [time, low, high, open, close, volume], newest first. */
    if(!Array.isArray(r) || r.length < 6) return null;
    const [t, lo, hi, op, cl, vol] = r.map(Number);
    if(![t, lo, hi, op, cl, vol].every(Number.isFinite)) return null;
    if(t <= 0 || lo <= 0 || hi < lo || op < lo || op > hi || cl < lo || cl > hi || vol < 0) return null;
    rows.push([t, op, hi, lo, cl, vol]);
  }
  rows.sort((a, b) => a[0] - b[0]);
  for(let i = 1; i < rows.length; i++) if(rows[i][0] === rows[i - 1][0]) return null;
  return rows;
}

/* The candles of one pair, through the minute's cache: { rows } or { res }
   with the answer to give. Shared by the chart and the practice account, so
   an order is filled at exactly the prices the chart shows. */
/* The exchange gives at most 300 candles an answer, so a longer history is
   read as consecutive windows, newest first, each ending where the next
   one starts - up to MARKET_PAGES of them (1,500 bars: about four years of
   days). A window that fails fails the whole answer: a history with a hole
   in it would draw a chart and a backtest over prices that are not there. */
const MARKET_PAGES = 5;
async function _marketPage(symbol, tf, start, end){
  let url = 'https://api.exchange.coinbase.com/products/' + encodeURIComponent(symbol) + '/candles?granularity=' + MARKET_TF[tf];
  if(start != null) url += '&start=' + new Date(start * 1000).toISOString() + '&end=' + new Date(end * 1000).toISOString();
  let r;
  try{ r = await fetchDeadline(url, { headers: { 'Accept': 'application/json', 'User-Agent': 'AMV' } }, 12000); }
  catch(e){ return { res: json({ error: 'market_unreachable', message: MARKET_SOURCE + ' did not answer. No prices were shown.' }, 502) }; }
  if(r.status === 404) return { res: json({ error: 'unknown_symbol', symbol, message: MARKET_SOURCE + ' has no market called ' + symbol + '. Try a pair such as BTC-USD.' }, 404) };
  if(!r.ok) return { res: json({ error: 'market_' + r.status, message: MARKET_SOURCE + ' would not give prices just now. No prices were shown.' }, 502) };
  const rows = _marketRows(await r.json().catch(() => null));
  if(!rows) return { res: json({ error: 'market_bad_answer', message: MARKET_SOURCE + ' answered with something that is not a price history. Nothing was shown.' }, 502) };
  return { rows };
}

async function _marketFetch(symbol, tf, pages){
  pages = Math.max(1, Math.min(MARKET_PAGES, pages | 0 || 1));
  let cache = null;
  try{ cache = (typeof caches !== 'undefined' && caches.default) ? caches.default : null; }catch(e){ cache = null; }
  const key = 'https://amv.cache/market/' + symbol + '/' + tf + (pages > 1 ? '/' + pages : '');
  try{
    if(cache){ const hit = await cache.match(key); if(hit){ const d = await hit.json(); if(d && Array.isArray(d.candles)) return { rows: d.candles, asOf: d.asOf }; } }
  }catch(e){ /* a cache that cannot be read is a cache miss, nothing more */ }
  const first = await _marketPage(symbol, tf, null, null);
  if(first.res) return first;
  let rows = first.rows;
  if(!rows.length) return { res: json({ error: 'market_bad_answer', message: MARKET_SOURCE + ' answered with something that is not a price history. Nothing was shown.' }, 502) };
  const g = MARKET_TF[tf];
  for(let p = 1; p < pages; p++){
    /* The window ending just before the oldest bar held. */
    const end = rows[0][0] - g, start = end - 299 * g;
    const more = await _marketPage(symbol, tf, start, end);
    if(more.res) return more;
    const older = more.rows.filter(x => x[0] < rows[0][0]);
    if(!older.length) break;   /* the market's history begins here */
    rows = older.concat(rows);
  }
  const asOf = Date.now();
  try{ if(cache) await cache.put(key, new Response(JSON.stringify({ candles: rows, asOf }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=60' } })); }
  catch(e){ /* not caching costs one more request next minute, nothing else */ }
  return { rows, asOf };
}

async function marketCandles(request, env){
  const user = await requireUser(request, env);
  if(!user) return json({ error: 'unauthorized' }, 401);
  const lim = await limitAction(env, 'mkt:' + user.email, 30, 3000);
  if(!lim.ok) return json({ error: lim.code, message: lim.unavailable ? 'AMV could not check how often this was asked just now. Try again in a moment.' : 'Market charts were asked for many times in a row. Wait a minute and try again.' }, lim.unavailable ? 503 : 429);
  let b = {}; try{ b = await request.json(); }catch(e){ b = {}; }
  const symbol = String(b.symbol || '').trim().toUpperCase().replace(/[\/_ ]/g, '-');
  const tf = String(b.tf || '1d');
  const bars = Math.max(1, Math.min(MARKET_PAGES * 300, parseInt(b.bars, 10) || 300));
  if(!MARKET_TF[tf]) return json({ error: 'bad_timeframe', message: 'Use one of: ' + Object.keys(MARKET_TF).join(', ') + '.' }, 400);
  if(!MARKET_SYMBOL.test(symbol)){
    return json({ error: 'no_source', symbol,
      message: 'AMV reads live prices for crypto pairs such as BTC-USD or ETH-EUR, from Coinbase Exchange. Stocks, indices and futures need a market-data provider, which is not set up here - so AMV will not show a price for ' + (symbol || 'that') + ' rather than guess one.' }, 422);
  }
  const got = await _marketFetch(symbol, tf, Math.ceil(bars / 300));
  if(got.res) return got.res;
  return new Response(JSON.stringify({ symbol, tf, source: MARKET_SOURCE, asOf: got.asOf, candles: got.rows }), { status: 200, headers: { 'Content-Type': 'application/json' } });
}
