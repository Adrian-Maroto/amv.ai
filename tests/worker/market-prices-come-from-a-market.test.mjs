/* MARKET PRICES COME FROM A MARKET (Dec 13; the owner's trading video).

   POST /v1/market/candles, through the real Worker, with Coinbase Exchange
   answered by this suite:
     · signed in only, and limited per person;
     · a crypto pair is read from the exchange, oldest bar first, as
       [time, open, high, low, close, volume] - the exchange's own order
       (time, low, high, open, close) turned the right way round;
     · a stock, an index or a future is answered with the truth: no provider
       is set up for it, so no price is shown - nothing is invented;
     · an answer that is not a price history (a high under its low, a
       missing number, a repeated time) is refused whole, not half-shown;
     · an unknown pair and an unreachable exchange each say so;
     · a timeframe outside the list is refused;
     · the same chart asked twice in a minute is answered from the cache. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'market.' + process.pid + '.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { _marketRows };\n');

/* The exchange, and a cache that behaves like the runtime's. */
const asked = [];
let answer = null, stockAnswer = null;
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = String(input && input.url ? input.url : input);
  if (url.startsWith('https://api.exchange.coinbase.com/')) { asked.push(url); return answer(url); }
  if (url.startsWith('https://data.alpaca.markets/')) { asked.push({ url, headers: init && init.headers }); return stockAnswer(url, init); }
  return realFetch(input, init);
};
const store = new Map();
globalThis.caches = { default: { async match(k) { const v = store.get(String(k)); return v ? new Response(v) : undefined; }, async put(k, r) { store.set(String(k), await r.text()); } } };
const W = await import(harness + '?t=' + Date.now());

function mkEnv() {
  const m = new Map(), vals = new Map();
  return { JWT_SECRET: 'j', ADMIN_TOKEN: 'a', APP_URL: 'https://amv.test',
    AMV_KV: { async get(k) { return m.has(k) ? m.get(k) : null; }, async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); },
      async list({ prefix } = {}) { return { keys: [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
    AMV_COUNTER: withAuthOps({ idFromName: n => n, get: n => ({ async fetch(_u, init) {
      const b = JSON.parse(init.body || '{}'); const cur = vals.get(n) || 0; const r = (o) => new Response(JSON.stringify(o));
      if (b.op === 'incr') { vals.set(n, cur + Number(b.amount || 0)); return r({ value: vals.get(n) }); }
      if (b.op === 'get') return r({ value: cur });
      /* The minute window, counted for real, so the limit can be seen to hold. */
      if (b.op === 'rateCheck') { const k = n + ':rate'; const c = (vals.get(k) || 0) + 1; vals.set(k, c); return r({ allowed: c <= b.limit, count: c }); }
      return r({ allowed: true, value: cur, count: 1 });
    } }) }) };
}
const ctx = { waitUntil() {}, passThroughOnException() {} };
let ip = 1;
const call = (env, body, tok) => W.default.fetch(new Request('https://api.amv.test/v1/market/candles', {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.7.0.' + (ip++ % 200 + 1), ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
  body: JSON.stringify(body || {}) }), env, ctx);
const jsonOf = async (r) => ({ status: r.status, d: await r.json().catch(() => ({})) });
const env = mkEnv();
const tok = (await (await W.default.fetch(new Request('https://api.amv.test/auth/signup', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.7.1.1' },
  body: JSON.stringify({ email: 'trader@example.com', name: 'T', password: 'A-real-Passw0rd!', captchaToken: 'tok' }) }), env, ctx)).json()).token;
const J = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'Content-Type': 'application/json' } });
/* Coinbase's own shape: [time, low, high, open, close, volume], newest first. */
const day = 86400, T0 = 1767225600;
const good = [[T0 + 2 * day, 98, 103, 100, 102, 12], [T0 + day, 97, 101, 99, 100, 10], [T0, 95, 100, 96, 99, 8]];

section('Signed in only');
{
  answer = () => J(good);
  const r = await jsonOf(await call(env, { symbol: 'BTC-USD', tf: '1d' }));
  ok(r.status === 401 && asked.length === 0, 'refused without a sign-in, and the exchange not asked', r.status);
}

section('A crypto pair is read from the exchange, the right way round');
{
  const r = await jsonOf(await call(env, { symbol: 'btc/usd', tf: '1d' }, tok));
  ok(r.status === 200 && r.d.symbol === 'BTC-USD' && r.d.tf === '1d' && r.d.source === 'Coinbase Exchange' && r.d.asOf > 0, 'BTC-USD, daily, from Coinbase Exchange, with when', { ...r.d, candles: undefined });
  ok(asked.length === 1 && /\/products\/BTC-USD\/candles\?granularity=86400$/.test(asked[0]), 'the daily candles of that pair were asked for', asked);
  ok(JSON.stringify(r.d.candles) === JSON.stringify([[T0, 96, 100, 95, 99, 8], [T0 + day, 99, 101, 97, 100, 10], [T0 + 2 * day, 100, 103, 98, 102, 12]]), 'oldest first, as time, open, high, low, close, volume', r.d.candles);
}

section('Asked again within the minute: from the cache');
{
  const before = asked.length;
  const r = await jsonOf(await call(env, { symbol: 'BTC-USD', tf: '1d' }, tok));
  ok(r.status === 200 && r.d.candles.length === 3 && asked.length === before, 'the same answer, and the exchange not asked again', asked.length - before);
}

section('A stock, an index or a future: the truth, not a price');
for (const s of ['AAPL', 'NQ1!', 'GC1!', 'SPX']) {
  const before = asked.length;
  const r = await jsonOf(await call(env, { symbol: s, tf: '1d' }, tok));
  ok(r.status === 422 && r.d.error === 'no_source' && /Stocks, indices and futures need a market-data provider/.test(r.d.message) && asked.length === before,
     s + ': no provider is set up for it, so no price is shown - and nothing is fetched', r.d.message);
}

section('An answer that is not a price history is refused whole');
{
  const bad = {
    'a high under its low': [[T0, 100, 95, 96, 99, 8]],
    'a missing number': [[T0, 95, 100, 96, null, 8]],
    'a repeated time': [[T0, 95, 100, 96, 99, 8], [T0, 95, 100, 96, 99, 8]],
    'not a list': { message: 'oops' },
    'a close outside the bar': [[T0, 95, 100, 96, 120, 8]],
  };
  for (const [why, body] of Object.entries(bad)) {
    store.clear(); answer = () => J(body);
    const r = await jsonOf(await call(env, { symbol: 'ETH-USD', tf: '1h' }, tok));
    ok(r.status === 502 && r.d.error === 'market_bad_answer' && !r.d.candles, why + ': refused, nothing shown', r.d);
  }
}

section('An unknown pair, an unreachable exchange, a timeframe outside the list');
{
  store.clear(); answer = () => J({ message: 'NotFound' }, 404);
  const u = await jsonOf(await call(env, { symbol: 'ZZZ-USD', tf: '1d' }, tok));
  ok(u.status === 404 && u.d.error === 'unknown_symbol' && /no market called ZZZ-USD/.test(u.d.message), 'an unknown pair is named', u.d);
  answer = () => { throw new Error('down'); };
  const d = await jsonOf(await call(env, { symbol: 'SOL-USD', tf: '1d' }, tok));
  ok(d.status === 502 && d.d.error === 'market_unreachable' && /did not answer\. No prices were shown/.test(d.d.message), 'an exchange that does not answer: said, and no prices', d.d);
  const t = await jsonOf(await call(env, { symbol: 'BTC-USD', tf: '2w' }, tok));
  ok(t.status === 400 && t.d.error === 'bad_timeframe' && /1m, 5m, 15m, 1h, 6h, 1d/.test(t.d.message), 'a timeframe outside the list is refused, with the list', t.d);
  store.clear(); answer = () => J(good);
  const f = await jsonOf(await call(env, { symbol: 'ETH-EUR', tf: '5m' }, tok));
  ok(f.status === 200 && /granularity=300$/.test(asked[asked.length - 1]), 'five-minute bars are asked for as 300 seconds', asked[asked.length - 1]);
}

section('A longer history is read as consecutive windows, each one checked');
{
  /* A market of daily bars that began 700 days before NOW: the exchange's
     own paging - the newest 300 when no window is named, otherwise the bars
     inside [start, end], newest first, at most 300. */
  const NOW = 1765584000, G = 86400, BEGIN = NOW - 699 * G;
  const bar = (t) => [t, 95, 105, 100, 101, 3];
  const marketFrom = (begin) => (url) => {
    const q = new URL(url).searchParams;
    const end = q.get('end') ? Date.parse(q.get('end')) / 1000 : NOW, start = q.get('start') ? Date.parse(q.get('start')) / 1000 : end - 299 * G;
    const out = []; for (let t = end; t >= Math.max(start, begin); t -= G) out.push(bar(t));
    return J(out);
  };
  const market = marketFrom(BEGIN);
  store.clear(); asked.length = 0; answer = market;
  const r = await jsonOf(await call(env, { symbol: 'BTC-USD', tf: '1d', bars: 1500 }, tok));
  const ts = (r.d.candles || []).map(x => x[0]);
  ok(r.status === 200 && ts.length === 700 && ts[0] === BEGIN && ts[ts.length - 1] === NOW, 'asked for 1,500 days of a market 700 days old: all 700, oldest first, ending today', [r.status, ts.length, ts[0], ts[ts.length - 1]]);
  ok(ts.every((t, i) => i === 0 || t - ts[i - 1] === G), 'no hole and no repeat where one window meets the next', ts.slice(295, 305));
  const ends = asked.slice(1).map(u => Date.parse(new URL(u).searchParams.get('end')) / 1000);
  ok(asked.length === 4 && ends[0] === NOW - 300 * G && ends[1] === NOW - 600 * G && ends[2] === BEGIN - G,
    'each window ends one bar before the oldest already held, and the first empty one (before the market began) ends the reading', asked);

  store.clear(); asked.length = 0;
  const one = await jsonOf(await call(env, { symbol: 'BTC-USD', tf: '1d' }, tok));
  ok(one.status === 200 && one.d.candles.length === 300 && asked.length === 1, 'without "bars", one window, as before', [one.d.candles && one.d.candles.length, asked.length]);

  store.clear(); asked.length = 0;
  answer = (url) => /start=/.test(url) ? J([[NOW, 100, 95, 96, 99, 8]]) : market(url);
  const bad = await jsonOf(await call(env, { symbol: 'BTC-USD', tf: '1d', bars: 900 }, tok));
  ok(bad.status === 502 && bad.d.error === 'market_bad_answer' && !bad.d.candles, 'one bad window refuses the whole history - no chart over prices that are not there', bad.d);
  answer = (url) => { if (/start=/.test(url)) throw new Error('down'); return market(url); };
  store.clear();
  const down = await jsonOf(await call(env, { symbol: 'BTC-USD', tf: '1d', bars: 900 }, tok));
  ok(down.status === 502 && down.d.error === 'market_unreachable', 'a window that does not come back: said, nothing shown', down.d);

  store.clear(); asked.length = 0; answer = marketFrom(NOW - 5000 * G);
  const big = await jsonOf(await call(env, { symbol: 'BTC-USD', tf: '1d', bars: 99999 }, tok));
  ok(asked.length === 5 && big.d.candles.length === 1500, 'on a market with 5,000 days, never more than five windows (1,500 bars), whatever is asked for', [asked.length, big.d.candles && big.d.candles.length]);
}

section('US stocks, once the owner adds a stock-price key');
{
  const keyed = mkEnv(); keyed.ALPACA_KEY_ID = 'AKID'; keyed.ALPACA_SECRET_KEY = 'SECRET';
  const tok2 = (await (await W.default.fetch(new Request('https://api.amv.test/auth/signup', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.7.2.1' },
    body: JSON.stringify({ email: 'stocks@example.com', name: 'S', password: 'A-real-Passw0rd!', captchaToken: 'tok' }) }), keyed, ctx)).json()).token;
  const day = (i) => new Date(Date.UTC(2026, 10, 2 + i)).toISOString();
  const page1 = { bars: [0, 1, 2].map(i => ({ t: day(i), o: 200 + i, h: 203 + i, l: 199 + i, c: 202 + i, v: 1000, n: 10, vw: 201 })), symbol: 'AAPL', next_page_token: 'p2' };
  const page2 = { bars: [3, 4].map(i => ({ t: day(i), o: 200 + i, h: 203 + i, l: 199 + i, c: 202 + i, v: 1000, n: 10, vw: 201 })), symbol: 'AAPL', next_page_token: null };
  store.clear(); asked.length = 0; stockAnswer = (url) => J(/page_token=p2/.test(url) ? page2 : page1);
  const r = await jsonOf(await call(keyed, { symbol: 'aapl', tf: '1d' }, tok2));
  ok(r.status === 200 && r.d.candles.length === 5 && r.d.candles[0][0] === Date.parse(day(0)) / 1000 && r.d.candles[4][4] === 206 && /Alpaca \(IEX exchange\)/.test(r.d.source),
    'AAPL: every page of bars, oldest first, as [time, open, high, low, close, volume], with the feed named in the source', r.d);
  const q = new URL(asked[0].url);
  ok(q.pathname === '/v2/stocks/AAPL/bars' && q.searchParams.get('timeframe') === '1Day' && q.searchParams.get('feed') === 'iex' && asked[0].headers['APCA-API-KEY-ID'] === 'AKID' && asked[0].headers['APCA-API-SECRET-KEY'] === 'SECRET',
    'asked the documented way: the bars path, the timeframe, the free feed, the keys in their headers', asked[0]);
  ok(asked.length === 2 && /page_token=p2/.test(asked[1].url), 'and the next page followed by its token', asked.map(a => a.url));
  keyed.ALPACA_FEED = 'sip'; store.clear(); asked.length = 0;
  const sip = await jsonOf(await call(keyed, { symbol: 'NVDA', tf: '1h' }, tok2));
  ok(sip.status === 200 && new URL(asked[0].url).searchParams.get('feed') === 'sip' && new URL(asked[0].url).searchParams.get('timeframe') === '1Hour' && /all US exchanges/.test(sip.d.source), 'a paid feed is used and said when the owner sets it', [asked[0].url, sip.d.source]);

  store.clear(); stockAnswer = () => J({ bars: [{ t: day(0), o: 200, h: 190, l: 199, c: 202, v: 1 }], next_page_token: null });
  const bad = await jsonOf(await call(keyed, { symbol: 'MSFT', tf: '1d' }, tok2));
  ok(bad.status === 502 && bad.d.error === 'market_bad_answer' && !bad.d.candles, 'a bar whose high is under its low refuses the whole answer', bad.d);
  store.clear(); stockAnswer = () => J({ message: 'forbidden' }, 403);
  const key = await jsonOf(await call(keyed, { symbol: 'MSFT', tf: '1d' }, tok2));
  ok(key.status === 502 && key.d.error === 'market_key_refused' && !/SECRET|AKID/.test(JSON.stringify(key.d)), 'a refused key: said, and the key itself is never repeated', key.d);
  store.clear(); stockAnswer = () => J({ bars: null, symbol: 'ZZZZ', next_page_token: null });
  const none = await jsonOf(await call(keyed, { symbol: 'ZZZZ', tf: '1d' }, tok2));
  ok(none.status === 404 && /no recent prices for ZZZZ/.test(none.d.message), 'a ticker with no prices: said, nothing drawn', none.d);
  store.clear(); asked.length = 0;
  const fut = await jsonOf(await call(keyed, { symbol: 'NQ1!', tf: '1d' }, tok2));
  ok(fut.status === 422 && /Indices and futures need another market-data provider/.test(fut.d.message) && asked.length === 0, 'a future, even with stocks set up: the truth, and nothing fetched', fut.d);
  stockAnswer = () => J(page2);
  store.clear(); asked.length = 0;
  const noKey = await jsonOf(await call(env, { symbol: 'AAPL', tf: '1d' }, tok));
  ok(noKey.status === 422 && noKey.d.error === 'no_source' && asked.length === 0, 'without the key, a stock is still answered with the truth and nothing is fetched', noKey.d);
}

section('Every other way a price source fails: said by name, and never a price');
{
  const fresh = async (extra, email, from) => {
    const e = Object.assign(mkEnv(), extra);
    const t = (await (await W.default.fetch(new Request('https://api.amv.test/auth/signup', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': from },
      body: JSON.stringify({ email, name: 'F', password: 'A-real-Passw0rd!', captchaToken: 'tok' }) }), e, ctx)).json()).token;
    return (symbol, tf) => call(e, { symbol, tf: tf || '1d' }, t).then(jsonOf);
  };
  const crypto = await fresh({}, 'fails@example.com', '10.7.3.1');
  const none = (r, status, code, say) => r.status === status && r.d.error === code && say.test(r.d.message) && !('candles' in r.d);
  const html = () => new Response('<html>busy</html>', { status: 200 });
  for (const [why, answers, status, code, say] of [
    ['the exchange is having trouble (500)', () => J({ message: 'internal' }, 500), 502, 'market_500', /would not give prices just now\. No prices were shown/],
    ['the exchange says slow down (429)', () => J({ message: 'slow down' }, 429), 502, 'market_429', /would not give prices just now/],
    ['a web page where prices should be', html, 502, 'market_bad_answer', /not a price history\. Nothing was shown/],
    ['a market with nothing in it', () => J([]), 502, 'market_bad_answer', /not a price history/],
    ['a bar with half its numbers', () => J([[T0, 95, 100]]), 502, 'market_bad_answer', /not a price history/],
    ['a bar whose price is a word', () => J([[T0, 95, 100, 96, 'n/a', 8]]), 502, 'market_bad_answer', /not a price history/],
  ]) { store.clear(); answer = answers; const r = await crypto('ADA-USD'); ok(none(r, status, code, say), why, r); }

  const stocks = await fresh({ ALPACA_KEY_ID: 'AKID', ALPACA_SECRET_KEY: 'SECRET' }, 'stockfails@example.com', '10.7.3.2');
  const b = (i) => ({ t: new Date(Date.UTC(2026, 10, 2 + i)).toISOString(), o: 200, h: 203, l: 199, c: 202, v: 1 });
  for (const [why, answers, status, code, say] of [
    ['the stock source does not answer', () => { throw new Error('down'); }, 502, 'market_unreachable', /Alpaca did not answer\. No prices were shown/],
    ['a ticker it does not know (404)', () => J({ message: 'not found' }, 404), 404, 'unknown_symbol', /no US stock called ABCD/],
    ['a ticker it will not take (422)', () => J({ message: 'invalid' }, 422), 404, 'unknown_symbol', /no US stock called ABCD/],
    ['the stock source is having trouble (503)', () => J({}, 503), 502, 'market_503', /would not give prices just now/],
    ['a web page where stock prices should be', html, 502, 'market_bad_answer', /not a price history/],
    ['bars that are not a list', () => J({ bars: 'soon' }), 502, 'market_bad_answer', /not a price history/],
    ['the same day twice', () => J({ bars: [b(0), b(0)], next_page_token: null }), 502, 'market_bad_answer', /not a price history/],
  ]) { store.clear(); stockAnswer = answers; const r = await stocks('ABCD'); ok(none(r, status, code, say), why, r); }

  store.clear(); asked.length = 0; stockAnswer = () => J({ bars: [b(0), b(1)], next_page_token: null });
  await stocks('IBM'); const again = await stocks('IBM');
  ok(again.status === 200 && again.d.candles.length === 2 && asked.length === 1 && /Alpaca/.test(again.d.source), 'a stock asked again within the minute comes from the cache, its source still named', { asked: asked.length, source: again.d.source });

  /* A cache that is broken costs a request, never an answer. */
  const kept = globalThis.caches;
  globalThis.caches = { default: { async match() { throw new Error('cache down'); }, async put() { throw new Error('cache down'); } } };
  answer = () => J(good);
  const c1 = await crypto('BTC-USD'), s1 = await stocks('IBM');
  Object.defineProperty(globalThis, 'caches', { configurable: true, get() { throw new Error('no cache here'); } });
  const c2 = await crypto('BTC-USD'), s2 = await stocks('IBM');
  Object.defineProperty(globalThis, 'caches', { configurable: true, writable: true, value: kept });
  ok([c1, c2].every(r => r.status === 200 && r.d.candles.length === 3) && [s1, s2].every(r => r.status === 200 && r.d.candles.length === 2), 'with the cache broken or missing, crypto and stocks are still answered from their source', [c1.status, s1.status, c2.status, s2.status]);
}

section('How often it was asked cannot be checked: it says that, not "slow down"');
{
  const e = mkEnv(), t = (await (await W.default.fetch(new Request('https://api.amv.test/auth/signup', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.7.3.3' },
    body: JSON.stringify({ email: 'uncounted@example.com', name: 'U', password: 'A-real-Passw0rd!', captchaToken: 'tok' }) }), e, ctx)).json()).token;
  store.clear(); asked.length = 0;
  const get = e.AMV_COUNTER.get;
  e.AMV_COUNTER.get = (n) => { const o = get(n); return { fetch: async (u, init) => { if (JSON.parse((init && init.body) || '{}').op === 'rateCheck') throw new Error('counter down'); return o.fetch(u, init); } }; };
  const r = await jsonOf(await call(e, { symbol: 'BTC-USD', tf: '1d' }, t));
  ok(r.status === 503 && /could not check how often/.test(r.d.message) && !/many times/.test(r.d.message) && asked.length === 0, 'said as AMV’s own trouble, and nothing fetched', r);
}

section('Limited per person');
{
  answer = () => J(good);
  let limited = null;
  for (let i = 0; i < 40 && !limited; i++) { store.clear(); const r = await jsonOf(await call(env, { symbol: 'BTC-USD', tf: '1h' }, tok)); if (r.status === 429) limited = r; }
  ok(limited && /many times in a row/.test(limited.d.message), 'past thirty a minute, it asks them to wait', limited && limited.d);
}

if (report('market-prices-come-from-a-market') > 0) process.exitCode = 1;
done();
