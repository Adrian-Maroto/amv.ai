/* A PRACTICE ORDER FILLS AT THE MARKET'S PRICE (Dec 13; the owner's trading
   video - "all the no have to be yes").

   The practice account, through the real Worker, with the exchange answered
   by this suite:
     · it starts with 100,000 practice dollars and says it is practice;
     · a market buy fills at the price the SERVER read from the exchange - a
       price sent with the order is ignored - less a 0.1% fee;
     · it is read back from what was stored before it is said to be done;
     · positions, average entry, open P&L and equity follow the market;
     · a limit order waits, and fills only when a minute AFTER it was placed
       traded through its price, at the better of the limit and the open;
     · a stop order fires on the way through;
     · cancelling works once; a filled order cannot be cancelled;
     · buying past the cash is refused, and selling past what is held opens
       a short only while the account covers it;
     · pairs not priced in dollars, a zero amount and a limit with no price are
       refused; starting over needs an explicit yes;
     · it is erased with the account. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'paper.' + process.pid + '.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { DB, PER_USER_KINDS };\n');

/* The exchange: one-minute candles ending now, the last close is `px`; `extra` bars are appended. */
let px = 50000, extra = [];
/* The suite's clock starts five seconds into a minute. Its candles are one per
   minute, and a run that crossed a real minute between setting a candle and
   asking for it saw a market nobody had set. */
const realNow = Date.now.bind(Date), t0 = realNow(), inMinute = Math.floor(t0 / 60000) * 60000 + 5000 - t0;
let skew = 0; Date.now = () => realNow() + inMinute + skew;
const minute = () => Math.floor(Date.now() / 60000) * 60;
globalThis.fetch = async (input) => {
  const url = String(input && input.url ? input.url : input);
  if (url.startsWith('https://api.exchange.coinbase.com/')) {
    const t = minute(), rows = [];
    for (let i = 10; i >= 1; i--) rows.push([t - i * 60, px - 5, px + 5, px, px, 3]);
    rows.push([t, px - 5, px + 5, px, px, 3]);
    for (const r of extra) rows.push(r);
    return new Response(JSON.stringify(rows.slice().reverse()), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  throw new Error('unexpected fetch ' + url);
};
globalThis.caches = undefined;
const W = await import(harness + '?t=' + Date.now());

const m = new Map(), vals = new Map();
const env = { JWT_SECRET: 'j', ADMIN_TOKEN: 'a', APP_URL: 'https://amv.test',
  AMV_KV: { async get(k) { return m.has(k) ? m.get(k) : null; }, async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); },
    async list({ prefix } = {}) { return { keys: [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
  AMV_COUNTER: withAuthOps({ idFromName: n => n, get: n => ({ async fetch(_u, init) {
    const b = JSON.parse(init.body || '{}'); const cur = vals.get(n) || 0; const r = (o) => new Response(JSON.stringify(o));
    if (b.op === 'incr') { vals.set(n, cur + Number(b.amount || 0)); return r({ value: vals.get(n) }); }
    if (b.op === 'get') return r({ value: cur });
    return r({ allowed: true, value: cur, count: 1 });
  } }) }) };
const ctx = { waitUntil() {}, passThroughOnException() {} };
let ip = 1;
const post = (path, body, tok) => W.default.fetch(new Request('https://api.amv.test' + path, {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.6.0.' + (ip++ % 200 + 1), ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
  body: JSON.stringify(body || {}) }), env, ctx);
const jsonOf = async (r) => ({ status: r.status, d: await r.json().catch(() => ({})) });
const signup = async (email) => (await (await post('/auth/signup', { email, name: 'T', password: 'A-real-Passw0rd!', captchaToken: 'tok' })).json()).token;
const tok = await signup('paper@example.com');
const near = (a, b, e) => Math.abs(a - b) <= (e || 1e-6);

section('A new account: 100,000 practice dollars, and it says it is practice');
{
  const r = await jsonOf(await post('/v1/paper/account', {}, tok));
  ok(r.status === 200 && r.d.practice === true && r.d.cash === 100000 && r.d.equity === 100000 && r.d.positions.length === 0, 'practice, 100,000 cash, nothing held', r.d);
  ok((await post('/v1/paper/account', {})).status === 401, 'and nobody signed out can read it');
}

section('A market buy fills at the price the server read, not one it was sent');
{
  const r = await jsonOf(await post('/v1/paper/order', { symbol: 'btc-usd', side: 'buy', type: 'market', qty: 0.5, price: 1 }, tok));
  ok(r.status === 200 && r.d.verified === true && r.d.order.status === 'filled' && r.d.order.fillPrice === 50000, 'filled at 50,000 - the exchange’s last price, not the 1 sent with it', r.d.order);
  ok(near(r.d.account.cash, 100000 - 25000 - 25), 'cash down by 25,000 and a 0.1% fee of 25', r.d.account.cash);
  const p = r.d.account.positions[0];
  ok(p.symbol === 'BTC-USD' && p.side === 'long' && p.qty === 0.5 && p.avgEntry === 50000, 'a long position of 0.5 at 50,000', p);
}

section('Positions and P&L follow the market');
{
  px = 52000;
  const r = await jsonOf(await post('/v1/paper/account', {}, tok));
  const p = r.d.positions[0];
  ok(p.last === 52000 && near(p.openPnl, 1000) && near(r.d.equity, 100000 - 25 + 1000) && near(r.d.totalPnl, 975), 'up 1,000 on the position, 975 after the fee', { p, equity: r.d.equity, total: r.d.totalPnl });
}

section('A limit order waits, then fills only on a later minute that trades through it');
{
  const placed = await jsonOf(await post('/v1/paper/order', { symbol: 'BTC-USD', side: 'buy', type: 'limit', qty: 0.1, price: 51000 }, tok));
  ok(placed.status === 200 && placed.d.order.status === 'open' && placed.d.order.price === 51000, 'placed and waiting at 51,000', placed.d.order);
  const still = await jsonOf(await post('/v1/paper/account', {}, tok));
  ok(still.d.openOrders.length === 1, 'still waiting while the price stays above it', still.d.openOrders);
  skew += 120000;
  extra = [[minute() + 60, 50500, 51800, 51700, 51200, 9]];   // [t, low, high, open, close, vol]: traded down to 50,500
  const r = await jsonOf(await post('/v1/paper/account', {}, tok));
  extra = [];
  const f = r.d.recentOrders.find(o => o.id === placed.d.order.id);
  ok(f && f.status === 'filled' && f.fillPrice === 51000, 'filled at 51,000 - the limit, since it opened above it', f);
  ok(r.d.positions[0].qty === 0.6 && near(r.d.positions[0].avgEntry, (50000 * 0.5 + 51000 * 0.1) / 0.6), 'the position grows and its average entry is recomputed', r.d.positions[0]);
}

section('A stop order fires on the way through');
{
  px = 52000;
  const placed = await jsonOf(await post('/v1/paper/order', { symbol: 'BTC-USD', side: 'sell', type: 'stop', qty: 0.6, price: 49000 }, tok));
  skew += 120000;
  extra = [[minute() + 60, 48000, 50500, 50000, 48500, 9]];
  const r = await jsonOf(await post('/v1/paper/account', {}, tok));
  extra = [];
  const f = r.d.recentOrders.find(o => o.id === placed.d.order.id);
  ok(f && f.status === 'filled' && f.fillPrice === 49000 && r.d.positions.length === 0, 'sold at the 49,000 stop, and the position is closed', { f, pos: r.d.positions });
}

section('Cancel once; a filled order cannot be cancelled');
{
  const placed = await jsonOf(await post('/v1/paper/order', { symbol: 'ETH-USD', side: 'buy', type: 'limit', qty: 1, price: 10 }, tok));
  const c1 = await jsonOf(await post('/v1/paper/cancel', { id: placed.d.order.id }, tok));
  const c2 = await jsonOf(await post('/v1/paper/cancel', { id: placed.d.order.id }, tok));
  ok(c1.status === 200 && c1.d.order.status === 'cancelled' && c2.status === 409 && /already cancelled/.test(c2.d.message), 'cancelled, and a second cancel says it already was', [c1.d.order.status, c2.d.message]);
  const acct = await jsonOf(await post('/v1/paper/account', {}, tok));
  const filled = acct.d.recentOrders.find(o => o.status === 'filled');
  const c3 = await jsonOf(await post('/v1/paper/cancel', { id: filled.id }, tok));
  ok(c3.status === 409 && /already filled/.test(c3.d.message), 'a filled order cannot be cancelled', c3.d.message);
}

section('Cash and shorts are bounded');
{
  px = 50000;
  const tooMuch = await jsonOf(await post('/v1/paper/order', { symbol: 'BTC-USD', side: 'buy', type: 'market', qty: 10 }, tok));
  ok(tooMuch.status === 422 && /not enough practice cash/.test(tooMuch.d.message), 'buying past the cash is refused', tooMuch.d.message);
  const short = await jsonOf(await post('/v1/paper/order', { symbol: 'BTC-USD', side: 'sell', type: 'market', qty: 0.2 }, tok));
  ok(short.status === 200 && short.d.account.positions[0].side === 'short' && short.d.account.positions[0].qty === -0.2, 'selling what is not held opens a short', short.d.account.positions[0]);
  const huge = await jsonOf(await post('/v1/paper/order', { symbol: 'BTC-USD', side: 'sell', type: 'market', qty: 5 }, tok));
  ok(huge.status === 422 && /more than the practice account is worth/.test(huge.d.message), 'but not past what the account is worth', huge.d.message);
  px = 45000;
  const r = await jsonOf(await post('/v1/paper/account', {}, tok));
  ok(near(r.d.positions[0].openPnl, 1000), 'a short gains as the price falls', r.d.positions[0]);
}

section('Bad orders are refused, and starting over needs a yes');
{
  for (const [b, code] of [[{ symbol: 'BTC-EUR', side: 'buy', qty: 1 }, 'bad_symbol'], [{ symbol: 'AAPL', side: 'buy', qty: 1 }, 'bad_symbol'], [{ symbol: 'BTC-USD', side: 'buy', qty: 0 }, 'bad_qty'], [{ symbol: 'BTC-USD', side: 'hold', qty: 1 }, 'bad_side'], [{ symbol: 'BTC-USD', side: 'buy', type: 'limit', qty: 1 }, 'bad_price']]) {
    const r = await jsonOf(await post('/v1/paper/order', b, tok));
    ok(r.status === 400 && r.d.error === code, JSON.stringify(b) + ' is refused: ' + code, r.d);
  }
  const no = await jsonOf(await post('/v1/paper/reset', {}, tok));
  const yes = await jsonOf(await post('/v1/paper/reset', { confirm: true }, tok));
  ok(no.status === 400 && yes.status === 200 && yes.d.account.cash === 100000 && yes.d.account.positions.length === 0, 'starting over needs confirm, then it is 100,000 again', [no.d.error, yes.d.account.cash]);
}

section('It is erased with the account');
{
  ok(W.PER_USER_KINDS.includes('paper'), 'the practice account is on the list account deletion walks', W.PER_USER_KINDS.includes('paper'));
}

if (report('a-practice-order-fills-at-the-market-price') > 0) process.exitCode = 1;
done();
