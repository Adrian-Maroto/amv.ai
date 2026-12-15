/* APEX ON EVERY PAID PLAN, BY A WEEK THE SERVER COUNTS (owner, Dec 15).

   "Free, $20, $100 and $200. Every paid plan gets AMV Apex: a weekly
   allowance on $20, about five times that on $100, about twenty times on
   $200, then Forge for the rest of the week. No unlimited. People already
   paying keep their current price."

   Driven through the Worker's own /v1/messages with the provider stood in
   for, and a counter that really refuses past its cap:

   - Pro reaches Apex; a free account does not;
   - every Apex answer is counted against the week, and the usage report
     reads the same counter ("Apex: 40 of 50 left this week");
   - once the week is used, a turn asked of Apex is answered by Forge and the
     response says so - never refused, never passed off as Apex;
   - a turn that is refused later on gives its Apex message back;
   - an older price id (STRIPE_PRICE_LEGACY) still grants its plan, a pair
     naming a plan AMV does not sell grants nothing, and neither can take a
     current price's place. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'apexweek.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { DB, ENGINES, PLAN_LIMITS, PLAN_FROM_PRICE, weekKey };\n');
const W = await import(harness + '?t=' + Date.now());

const sse = 'event: message_start\ndata: {"type":"message_start","message":{"usage":{"input_tokens":200,"output_tokens":0}}}\n\n'
  + 'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"hi"}}\n\n'
  + 'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":100}}\n\n'
  + 'event: message_stop\ndata: {"type":"message_stop"}\n\n';
let calls = [], upstream = 'ok';
globalThis.fetch = async (url, init) => {
  if (!/model\.example/.test(String(url))) return new Response('{}', { status: 200 });
  calls.push(JSON.parse(init.body));
  if (upstream === 'down') return new Response(JSON.stringify({ error: { type: 'api_error', message: 'down' } }), { status: 500 });
  return new Response(sse, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
};

function mkEnv(extra) {
  const m = new Map(), vals = new Map();
  return Object.assign({
    AMV_MODEL_KEY: 'k', MODEL_API_URL: 'https://model.example', JWT_SECRET: 'j', ADMIN_TOKEN: 'a', APP_URL: 'https://amv.test',
    GLOBAL_DAILY_USD_CAP: '100000', _vals: vals,
    AMV_KV: { async get(k) { return m.has(k) ? m.get(k) : null; }, async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); },
      async list({ prefix } = {}) { return { keys: [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
    /* A counter that refuses past its cap, as the Durable Object does - the
       weekly allowance is only real if a reservation can be refused. */
    AMV_COUNTER: withAuthOps({ idFromName: n => n, get: n => ({ async fetch(_u, init) {
      const b = JSON.parse(init.body || '{}'); const cur = vals.get(n) || 0; const r = (o) => new Response(JSON.stringify(o));
      if (b.op === 'reserve') { const a = Number(b.amount || 0); if (b.cap > 0 && cur + a > b.cap) return r({ allowed: false, value: cur }); vals.set(n, cur + a); return r({ allowed: true, value: cur + a }); }
      if (b.op === 'incr') { vals.set(n, cur + Number(b.amount || 0)); return r({ value: vals.get(n) }); }
      if (b.op === 'get') return r({ value: cur });
      return r({ allowed: true, value: cur, count: 1 });
    } }) }),
  }, extra || {});
}
const waits = [];
const ctx = { waitUntil(p) { waits.push(Promise.resolve(p).catch(() => {})); }, passThroughOnException() {} };
const settle = async () => { await Promise.all(waits.splice(0)); };
const call = (env, path, body, tok, method) => W.default.fetch(new Request('https://api.amv.test' + path, {
  method: method || 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '8.8.4.4', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
  body: method === 'GET' ? undefined : JSON.stringify(body) }), env, ctx);
async function account(plan) {
  const env = mkEnv(); const email = plan + '-apex@example.com';
  const tok = (await (await call(env, '/auth/signup', { email, name: 'A', password: 'A-real-Passw0rd!' })).json()).token;
  if (plan !== 'free') await W.DB.put(env, 'ent', email, { plan, updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' });
  return { env, tok, email };
}
const ask = (a, model) => call(a.env, '/v1/messages', { model, max_tokens: 1000, messages: [{ role: 'user', content: 'hi' }] }, a.tok);
const apexKey = (a) => 'msgapex:' + a.email + ':' + W.weekKey(Date.now());
const usage = async (a) => (await call(a.env, '/v1/usage', null, a.tok, 'GET')).json();

section('The plans: one, five and twenty times Pro’s Apex, inside the week that holds the money');
{
  const L = W.PLAN_LIMITS;
  ok(W.ENGINES['amv-apex'].minPlan === 'pro', 'Apex opens at Pro', W.ENGINES['amv-apex'].minPlan);
  ok(L.pro.apexMessagesWeek === 50 && L.elite.apexMessagesWeek === 250 && L.ultra.apexMessagesWeek === 1000, '50, 250 and 1,000 a week', [L.pro.apexMessagesWeek, L.elite.apexMessagesWeek, L.ultra.apexMessagesWeek]);
  ok(['pro', 'elite', 'ultra'].every(p => L[p].apexMessagesWeek < L[p].topMessagesWeek), 'each inside its plan’s top-engine week', ['pro', 'elite', 'ultra'].map(p => [L[p].apexMessagesWeek, L[p].topMessagesWeek]));
}

section('Pro reaches Apex, and every Apex answer is counted');
{
  const pro = await account('pro');
  calls = []; upstream = 'ok';
  const r = await ask(pro, 'amv-apex'); await r.text(); await settle();
  ok(r.status === 200 && r.headers.get('X-AMV-Engine') === 'amv-apex', 'Pro gets an answer from Apex', { status: r.status, engine: r.headers.get('X-AMV-Engine') });
  ok(calls.length === 1 && calls[0].model === W.ENGINES['amv-apex'].model, 'and Apex is what ran', calls[0] && calls[0].model);
  ok((pro.env._vals.get(apexKey(pro)) || 0) === 1, 'one Apex message counted for the week', pro.env._vals.get(apexKey(pro)));
  const u = await usage(pro);
  ok(u.apexWeek && u.apexWeek.used === 1 && u.apexWeek.limit === 50 && u.apexWeek.resetAt > Date.now(), 'the usage report reads the same counter: 1 of 50, with when it comes back', u.apexWeek);
  const r2 = await ask(pro, 'amv-forge'); await r2.text(); await settle();
  ok((pro.env._vals.get(apexKey(pro)) || 0) === 1, 'a Forge answer is not counted as Apex', pro.env._vals.get(apexKey(pro)));
}

section('A free account does not reach it');
{
  const free = await account('free');
  calls = [];
  const r = await ask(free, 'amv-apex'); const d = await r.json();
  ok(r.status === 402 && d.code === 'plan_required' && calls.length === 0, 'refused before anything is spent', { status: r.status, code: d.code });
}

section('The week used: Forge answers, and says why');
{
  const pro = await account('pro');
  pro.env._vals.set(apexKey(pro), 50);
  calls = []; upstream = 'ok';
  const r = await ask(pro, 'amv-apex'); const body = await r.text(); await settle();
  ok(r.status === 200 && /hi/.test(body), 'not refused: the person still gets an answer', r.status);
  ok(r.headers.get('X-AMV-Engine') === 'amv-forge' && calls[0] && calls[0].model === W.ENGINES['amv-forge'].model, 'Forge answered it', { engine: r.headers.get('X-AMV-Engine'), model: calls[0] && calls[0].model });
  ok(/Apex/.test(r.headers.get('X-AMV-Engine-Why') || '') && /Forge/.test(r.headers.get('X-AMV-Engine-Why') || ''), 'and the page is told why, so it never passes for Apex', r.headers.get('X-AMV-Engine-Why'));
  ok(pro.env._vals.get(apexKey(pro)) === 50, 'and the Apex week is not counted past its end', pro.env._vals.get(apexKey(pro)));
  const u = await usage(pro);
  ok(u.apexWeek.used === 50 && u.apexWeek.limit === 50, 'the report says none left', u.apexWeek);
}

section('Two turns race for the last Apex message: the loser is told, and loses nothing');
{
  const pro = await account('pro');
  /* The read before routing saw room, the reservation finds none - what a
     second tab sending at the same instant produces. */
  pro.env._vals.set(apexKey(pro), 49);
  const realGet = pro.env.AMV_COUNTER.get;
  let flipped = false;
  pro.env.AMV_COUNTER.get = (n) => { const o = realGet(n); return { async fetch(u, init) { const b = JSON.parse(init.body || '{}');
    if (n === apexKey(pro) && b.op === 'reserve' && !flipped) { flipped = true; pro.env._vals.set(n, 50); }
    return o.fetch(u, init); } }; };
  calls = [];
  const r = await ask(pro, 'amv-apex'); const d = await r.json().catch(() => ({}));
  ok(r.status === 429 && d.code === 'quota_apex_week' && calls.length === 0, 'refused with its own code, before anything ran', { status: r.status, code: d.code });
  const top = [...pro.env._vals.entries()].filter(([k]) => k.startsWith('msgtop:')).reduce((n, [, v]) => n + v, 0);
  ok(top === 0, 'and the top-engine week it had booked is given back', top);
}

section('A refused turn gives its Apex message back');
{
  const pro = await account('pro');
  calls = []; upstream = 'down';
  const r = await ask(pro, 'amv-apex'); await r.text(); await settle();
  upstream = 'ok';
  ok(r.status >= 500, 'the provider failed', r.status);
  ok((pro.env._vals.get(apexKey(pro)) || 0) === 0, 'and the Apex week is as it was', pro.env._vals.get(apexKey(pro)));
}

section('Somebody already paying keeps their price, and their plan');
{
  const env = mkEnv({ STRIPE_PRICE_PRO: 'price_new20', STRIPE_PRICE_ELITE: 'price_new100',
    STRIPE_PRICE_LEGACY: ' pro=price_old15 , elite=price_old75,team=price_oldseat,owner=price_evil, pro=price_new100 ,garbage' });
  const map = W.PLAN_FROM_PRICE(env);
  ok(map.price_new20 === 'pro' && map.price_new100 === 'elite', 'today’s prices grant their plans');
  ok(map.price_old15 === 'pro' && map.price_old75 === 'elite', 'the older prices still grant theirs, so a renewal on one keeps the plan', map);
  ok(!('price_evil' in map), 'a pair naming a plan AMV does not sell grants nothing');
  ok(map.price_new100 === 'elite', 'and an older pair can never take a current price’s place');
  ok(Object.keys(W.PLAN_FROM_PRICE(mkEnv({}))).length === 0, 'with nothing set, nothing is granted');
}

if (report('apex-on-every-paid-plan') > 0) process.exitCode = 1;
done();
