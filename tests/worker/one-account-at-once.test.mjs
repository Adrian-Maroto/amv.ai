/* ONE ACCOUNT, MANY REQUESTS AT ONCE (Build 20 audit A23).

   The thousand-people run spreads load across accounts. This one puts it all
   on ONE: 10, 50 and 200 chat requests from the same account in the same
   instant - a script, a stuck retry loop, a page open in many tabs - against
   the real counter class, serialised per name the way the platform runs it.

   What must hold, whatever the number:
     - nothing answers 5xx;
     - every request is either served or refused with a reason (no third kind);
     - the provider is asked exactly once per served request and never for a
       refused one;
     - what the account is charged equals what it was served - success counted,
       refusal not, the plan's cap never walked through by arriving together;
     - every answer carries its own request id. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'oneaccount.' + process.pid + '.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { DB };\n');
const W = await import(harness + '?t=' + Date.now());
const quiet = () => {}; console.log = quiet; console.warn = quiet;

const realNow = Date.now; let shift = 0; Date.now = () => realNow() + shift;
const live = new Map();
const KV = {
  async get(k, o) { const v = live.has(k) ? live.get(k) : null; return v != null && (o === 'json' || (o && o.type === 'json')) ? JSON.parse(v) : v; },
  async getWithMetadata(k) { return { value: live.has(k) ? live.get(k) : null, metadata: null }; },
  async put(k, v) { live.set(k, String(v)); }, async delete(k) { live.delete(k); },
  async list({ prefix = '' } = {}) { return { keys: [...live.keys()].filter(k => k.startsWith(prefix)).sort().map(name => ({ name })), list_complete: true }; },
};
/* The real counter class: one instance per name, one request at a time. */
const objects = new Map(), queues = new Map();
const COUNTER = { idFromName: n => n, get: n => ({ fetch: async (u, init) => {
  const run = async () => {
    if (!objects.has(n)) { const st = new Map(); objects.set(n, new W.AMVCounter({ storage: {
      async get(k) { return structuredClone(st.get(k)); }, async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) st.set(a, structuredClone(b)); } else st.set(k, structuredClone(v)); },
      async delete(k) { st.delete(k); }, async deleteAll() { st.clear(); }, async setAlarm() {}, async getAlarm() { return null; }, async deleteAlarm() {}, async list() { return new Map(st); } } }, {})); }
    return objects.get(n).fetch(new Request('https://counter.invalid', init));
  };
  const p = (queues.get(n) || Promise.resolve()).then(run, run); queues.set(n, p.catch(() => {})); return p;
} }) };
let modelCalls = 0;
const sse = 'data: {"type":"message_start","message":{"usage":{"input_tokens":40,"output_tokens":0}}}\n\n'
  + 'data: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}\n\n'
  + 'data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Done."}}\n\n'
  + 'data: {"type":"content_block_stop","index":0}\n\n'
  + 'data: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":20}}\n\n'
  + 'data: {"type":"message_stop"}\n\n';
globalThis.fetch = async (url) => {
  const s = String(url && url.url || url);
  if (/model\.example/.test(s)) { modelCalls++; await new Promise(r => setTimeout(r, 5)); return new Response(sse, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }); }
  return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
};
const env = { JWT_SECRET: 'j'.repeat(48), APP_URL: 'https://amv.test', AMV_MODEL_KEY: 'k', MODEL_API_URL: 'https://model.example', AMV_KV: KV, AMV_COUNTER: COUNTER };
const bg = []; const ctx = { waitUntil(p) { if (p) bg.push(Promise.resolve(p).catch(() => {})); }, passThroughOnException() {} };
const settle = async () => { while (bg.length) await Promise.all(bg.splice(0)); };
const call = async (path, body, tok, ip) => {
  const r = await W.default.fetch(new Request('https://api.amv.test' + path, { method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip, ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) }), env, ctx);
  const text = await r.text(); let d = {}; try { d = JSON.parse(text); } catch (e) {}
  return { status: r.status, d, text, rid: r.headers.get('X-AMV-Request-Id'), lim: +r.headers.get('X-RateLimit-Limit') || 0 };
};

let n = 0;
async function burst(size, plan){
  n++; shift += 3 * 3600e3;
  /* The minute limit counts by calendar minute (the counter's name carries
     it), so a burst that straddles a minute is two windows - which is how a
     fixed window works, not a fault. Each burst starts one second into a
     minute, so a slow machine cannot turn 'exactly the limit' into 'twice'. */
  { const t = Date.now(); shift += (60000 - (t % 60000)) + 1000; }
  const ip = '10.9.' + n + '.1', email = 'burst' + n + '@example.com';
  const tok = (await call('/auth/signup', { email, name: 'B', password: 'a long pass phrase ' + n }, null, ip)).d.token;
  if (plan) await W.DB.put(env, 'ent', email, { plan, updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' });
  await settle();
  { const t = Date.now(); if (t % 60000 > 30000) shift += (60000 - (t % 60000)) + 1000; }
  const before = modelCalls;
  const res = await Promise.all(Array.from({ length: size }, (_, i) =>
    call('/v1/messages', { model: 'amv-core', max_tokens: 256, stream: true, messages: [{ role: 'user', content: 'burst ' + i }] }, tok, ip)));
  await settle();
  const served = res.filter(r => r.status === 200 && /message_stop/.test(r.text)).length;
  const refused = res.filter(r => r.status === 429 || r.status === 402 || r.status === 403);
  const usage = (await call('/v1/usage', undefined, tok, ip)).d;
  return { size, plan: plan || 'free', served, refused: refused.length, codes: [...new Set(refused.map(r => r.d.code || (r.d.error && r.d.error.type) || r.d.error))],
    errors: res.filter(r => r.status >= 500).length, other: res.filter(r => !(r.status === 200 || r.status === 429 || r.status === 402 || r.status === 403)).length,
    unreasoned: refused.filter(r => !(typeof r.d.error === 'string' && r.d.error.length > 10) || !(r.d.retryAfter > 0)).length,
    limit: Math.max(...res.map(r => r.lim)),
    model: modelCalls - before, rids: new Set(res.map(r => r.rid)).size, usage };
}
for (const [size, plan] of [[10], [50], [200], [10, 'pro'], [50, 'pro'], [200, 'pro']]) {
  const r = await burst(size, plan);
  section(`${size} requests at once from one ${r.plan} account`);
  ok(r.errors === 0 && r.other === 0, 'nothing answers 5xx or anything but served or refused', r);
  ok(r.served + r.refused === size, 'every request is served or refused', [r.served, r.refused]);
  ok(r.limit > 0 && r.served === Math.min(size, r.limit), `exactly the plan's ${r.limit} a minute get through, arriving together or not`, [r.served, r.limit]);
  ok(r.refused === 0 || (r.codes.length === 1 && r.codes[0] === 'rate_limited' && r.unreasoned === 0), 'each refusal says why and when to try again', r.codes);
  ok(r.model === r.served, 'the engine is asked once per served request, never for a refused one', [r.model, r.served]);
  ok(r.usage && r.usage.messages && r.usage.messages.used === r.served, 'the account is counted for what it was served - no more, no less', r.usage && r.usage.messages);
  ok(r.usage && r.usage.window5h && r.usage.window5h.used === r.served, 'and so is its five-hour window', r.usage && r.usage.window5h);
  ok(r.rids === size, 'every answer has its own request id', r.rids);
}
if (report('one-account-at-once') > 0) process.exitCode = 1;
done();
