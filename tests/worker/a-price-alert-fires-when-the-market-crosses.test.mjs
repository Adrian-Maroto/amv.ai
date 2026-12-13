/* A PRICE ALERT FIRES WHEN THE MARKET CROSSES (Dec 13; the owner's trading
   video's "New Price Alert").

   Through the real Worker and its five-minute check, with the exchange
   answered by this suite:
     · an alert above the price waits for the market to trade up to it - one
       set on the wrong side does not fire for being set there;
     · a spike between two checks still counts: every minute's high and low
       since the last look is read;
     · "once" fires and switches off; "every time" re-arms when the price
       goes back across, and fires again;
     · firing sends a notification in the device's language and is recorded
       on the alert for the app;
     · pause, remove, at most twenty, bad input refused; signed in only;
     · erased with the account. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'palert.' + process.pid + '.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + `
export { DB, PER_USER_KINDS, runPriceAlerts, _pushWords };
export function __setPush(fn){ _pushSend = fn; }
`);

let px = 50000, spikes = [];
const realNow = Date.now.bind(Date); let skew = 0; Date.now = () => realNow() + skew;
const minute = () => Math.floor(Date.now() / 60000) * 60;
globalThis.fetch = async (input) => {
  const url = String(input && input.url ? input.url : input);
  if (url.startsWith('https://api.exchange.coinbase.com/')) {
    const t = minute(), rows = [];
    for (let i = 20; i >= 1; i--) rows.push([t - i * 60, px - 5, px + 5, px, px, 3]);
    for (const [ago, lo, hi] of spikes) rows[rows.length - ago] = [t - ago * 60, lo, hi, px, px, 3];
    rows.push([t, px - 5, px + 5, px, px, 3]);
    return new Response(JSON.stringify(rows.slice().reverse()), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  throw new Error('unexpected fetch ' + url);
};
globalThis.caches = undefined;
const W = await import(harness + '?t=' + Date.now());
const pushed = [];
W.__setPush(async (env, email, note) => { pushed.push({ email, note }); return { sent: 1 }; });

const m = new Map(), vals = new Map();
const env = { JWT_SECRET: 'j', ADMIN_TOKEN: 'a', APP_URL: 'https://amv.test',
  AMV_KV: { async get(k) { return m.has(k) ? m.get(k) : null; }, async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); },
    async list({ prefix, cursor } = {}) { return { keys: [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
  AMV_COUNTER: withAuthOps({ idFromName: n => n, get: n => ({ async fetch(_u, init) {
    const b = JSON.parse(init.body || '{}'); const cur = vals.get(n) || 0; const r = (o) => new Response(JSON.stringify(o));
    if (b.op === 'incr') { vals.set(n, cur + Number(b.amount || 0)); return r({ value: vals.get(n) }); }
    if (b.op === 'get') return r({ value: cur });
    return r({ allowed: true, value: cur, count: 1 });
  } }) }) };
const ctx = { waitUntil() {}, passThroughOnException() {} };
let ip = 1;
const post = (path, body, tok) => W.default.fetch(new Request('https://api.amv.test' + path, {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.5.0.' + (ip++ % 200 + 1), ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
  body: JSON.stringify(body || {}) }), env, ctx);
const jsonOf = async (r) => ({ status: r.status, d: await r.json().catch(() => ({})) });
const tok = (await (await post('/auth/signup', { email: 'alerts@example.com', name: 'A', password: 'A-real-Passw0rd!', captchaToken: 'tok' })).json()).token;
const list = async () => (await jsonOf(await post('/v1/alerts/list', {}, tok))).d.alerts;
const tick = async (mins) => { skew += (mins || 5) * 60000; return W.runPriceAlerts(env); };

section('Set above the price, it waits for the market to come up');
{
  ok((await post('/v1/alerts/add', { symbol: 'BTC-USD', cond: 'above', price: 52000 })).status === 401, 'signed in only');
  const r = await jsonOf(await post('/v1/alerts/add', { symbol: 'btc/usd', cond: 'above', price: 52000 }, tok));
  ok(r.status === 200 && r.d.alert.armed === true && r.d.alert.symbol === 'BTC-USD' && r.d.now === 50000 && r.d.note === null, 'set at 52,000 with the price at 50,000: armed', r.d);
  const t = await tick();
  ok(t.fired === 0 && pushed.length === 0, 'nothing happens while the price stays under it', t);
}

section('A spike between two checks still counts');
{
  spikes = [[3, 49990, 52100]];   // three minutes ago a minute traded up to 52,100, then fell back
  const t = await tick(); spikes = [];
  const a = (await list())[0];
  ok(t.fired === 1 && a.fired === 1 && a.active === false && a.firedAt > 0, 'it fired on that minute, and "once" switched it off', { t, a });
  ok(pushed.length === 1 && pushed[0].email === 'alerts@example.com' && pushed[0].note.kind === 'alert' && /BTC-USD/.test(pushed[0].note.name), 'a notification went to the person, naming the alert', pushed[0]);
  ok(W._pushWords('es', pushed[0].note).startsWith('Alerta de precio: BTC-USD') && W._pushWords('en', pushed[0].note).startsWith('Price alert: BTC-USD'), 'in the device’s own language', [W._pushWords('es', pushed[0].note), W._pushWords('en', pushed[0].note)]);
}

section('Set on the wrong side, it does not fire for being set there');
{
  const r = await jsonOf(await post('/v1/alerts/add', { symbol: 'BTC-USD', cond: 'above', price: 49000, freq: 'every' }, tok));
  ok(r.d.alert.armed === false && /already at or above 49000/.test(r.d.note), 'already above: not armed, and it says so', r.d);
  const t = await tick();
  ok(t.fired === 0, 'nothing fires while the price just sits above it', t);
}

section('"Every time" re-arms when the price goes back across, and fires again');
{
  px = 48000; await tick();
  let a = (await list()).find(x => x.price === 49000);
  ok(a.armed === true && a.fired === 0, 'back under 49,000: armed', a);
  px = 49500; await tick();
  a = (await list()).find(x => x.price === 49000);
  ok(a.fired === 1 && a.active === true && a.armed === false, 'up through it: fired, and still on', a);
  px = 48500; await tick(); px = 49200; await tick();
  a = (await list()).find(x => x.price === 49000);
  ok(a.fired === 2, 'down and up again: fired a second time', a.fired);
}

section('Below works the other way');
{
  px = 50000;
  await post('/v1/alerts/add', { symbol: 'ETH-USD', cond: 'below', price: 49000 }, tok);
  spikes = [[2, 48800, 50010]];
  const t = await tick(); spikes = [];
  const a = (await list()).find(x => x.symbol === 'ETH-USD');
  ok(a.fired === 1 && a.active === false && t.fired >= 1, 'a dip to 48,800 fires the alert below 49,000', a);
}

section('Pause, remove, bounds and bad input');
{
  const a = (await list()).find(x => x.price === 49000);
  const p = await jsonOf(await post('/v1/alerts/change', { id: a.id, active: false }, tok));
  ok(p.status === 200 && p.d.alerts.find(x => x.id === a.id).active === false, 'paused', true);
  const rm = await jsonOf(await post('/v1/alerts/change', { id: a.id, remove: true }, tok));
  ok(rm.status === 200 && !rm.d.alerts.some(x => x.id === a.id), 'removed', rm.d.alerts.length);
  for (const [b, code] of [[{ symbol: 'AAPL', cond: 'above', price: 1 }, 'bad_symbol'], [{ symbol: 'BTC-USD', cond: 'sideways', price: 1 }, 'bad_cond'], [{ symbol: 'BTC-USD', cond: 'above', price: -5 }, 'bad_price']]) {
    const r = await jsonOf(await post('/v1/alerts/add', b, tok));
    ok(r.status === 400 && r.d.error === code, JSON.stringify(b) + ': ' + code, r.d);
  }
  let last;
  for (let i = 0; i < 22; i++) last = await jsonOf(await post('/v1/alerts/add', { symbol: 'BTC-USD', cond: 'above', price: 60000 + i }, tok));
  ok(last.status === 422 && /already 20 alerts/.test(last.d.message), 'at most twenty on at once', last.d.message);
  ok(W.PER_USER_KINDS.includes('palert'), 'and they are erased with the account');
}

if (report('a-price-alert-fires-when-the-market-crosses') > 0) process.exitCode = 1;
done();
