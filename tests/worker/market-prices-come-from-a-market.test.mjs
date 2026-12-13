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
let answer = null;
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = String(input && input.url ? input.url : input);
  if (url.startsWith('https://api.exchange.coinbase.com/')) { asked.push(url); return answer(url); }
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

section('Limited per person');
{
  answer = () => J(good);
  let limited = null;
  for (let i = 0; i < 40 && !limited; i++) { store.clear(); const r = await jsonOf(await call(env, { symbol: 'BTC-USD', tf: '1h' }, tok)); if (r.status === 429) limited = r; }
  ok(limited && /many times in a row/.test(limited.d.message), 'past thirty a minute, it asks them to wait', limited && limited.d);
}

if (report('market-prices-come-from-a-market') > 0) process.exitCode = 1;
done();
