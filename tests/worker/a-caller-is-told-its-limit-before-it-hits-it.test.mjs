import { withAuthOnly } from '../lib/auth-object.mjs';
/* A PROGRAM CALLING AMV IS TOLD ITS LIMIT ON EVERY ANSWER (Nov 29 2026).

   The per-minute request limit was said only on the refusal - a 429 with
   Retry-After - so a program learnt the limit by hitting it. The large APIs
   say it on every answer, so a client can pace itself first. /v1/messages now
   sends X-RateLimit-Limit, X-RateLimit-Remaining and X-RateLimit-Reset (the
   start of the next minute, seconds since 1970) on the stream and on the 429,
   exposes them to a browser caller, and sends none when the counter could not
   be reached, since a count it does not have is not a count. Driven through
   the worker; the counter below counts the way the real one does. */
const env_down = { on: false };
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
const src = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'ratelimit-head.harness.mjs');
writeFileSync(harness, src + '\nexport { DB };\n');
const W = await import(harness + '?t=' + Date.now());
const worker = W.default;
/* The suite's clock starts five seconds into a minute: the limit is per minute,
   and eighty requests that ran across a real one began counting again. */
{ const realNow = Date.now.bind(Date), t0 = realNow(), shift = Math.floor(t0 / 60000) * 60000 + 5000 - t0; Date.now = () => realNow() + shift; }

const USER = 'dev@example.com';
const PW = 'A-real-Passw0rd!';

let upstreamCalls = 0;
const sse = () => 'data: {"type":"message_start","message":{"usage":{"input_tokens":10,"output_tokens":0}}}\n\n'
                + 'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"ok"}}\n\n'
                + 'data: {"type":"message_delta","usage":{"output_tokens":10}}\n\n'
                + 'data: {"type":"message_stop"}\n\n';
globalThis.fetch = async (url) => {
  if (!/model\.example/.test(String(url))) return { ok: true, status: 200, json: async () => ({}) };
  upstreamCalls++;
  return new Response(sse(), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
};

function mkEnv() {
  const m = new Map(); const vals = new Map(); upstreamCalls = 0;
  return {
    AMV_MODEL_KEY: 'k', MODEL_API_URL: 'https://model.example',
    JWT_SECRET: 'j', ADMIN_TOKEN: 'admin-secret', APP_URL: 'https://amv.test',
    _vals: vals,
    AMV_KV: {
      async get(k) { return m.has(k) ? m.get(k) : null; },
      async put(k, v) { m.set(k, v); },
      async delete(k) { m.delete(k); },
      async list({ prefix, limit } = {}) {
        const keys = [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name }));
        return { keys: limit ? keys.slice(0, limit) : keys, list_complete: true };
      },
    },
    AMV_COUNTER: withAuthOnly({
      idFromName: (n) => n,
      get: (n) => ({ async fetch(_u, init) {
        const b = JSON.parse(init.body);
        const cur = vals.get(n) || 0;
        if (b.op === 'reserve') { vals.set(n, cur + b.amount); return new Response(JSON.stringify({ allowed: true, value: cur + b.amount })); }
        if (b.op === 'incr') { vals.set(n, cur + b.amount); return new Response(JSON.stringify({ value: vals.get(n) })); }
        if (b.op === 'checkCap') return new Response(JSON.stringify({ allowed: true, value: cur }));
        if (b.op === 'rateCheck') {
          if (env_down.on) throw new Error('counter unreachable');
          if (cur >= b.limit) return new Response(JSON.stringify({ allowed: false, count: cur }));
          vals.set(n, cur + 1); return new Response(JSON.stringify({ allowed: true, count: cur + 1 }));
        }
        if (b.op === 'claim') return new Response(JSON.stringify({ claimed: true }));
        return new Response(JSON.stringify({ allowed: true, value: cur }));
      } }),
    }),
  };
}
const ctx = { waitUntil(p) { this._p = this._p || []; if (p) this._p.push(Promise.resolve(p).catch(() => {})); },
              passThroughOnException() {}, async settle() { await Promise.all(this._p || []); } };

const call = (env, path, body, headers) => worker.fetch(new Request('https://api.amv.test' + path, {
  method: 'POST',
  headers: Object.assign({ 'Content-Type': 'application/json', 'CF-Connecting-IP': '40.40.40.40' }, headers || {}),
  body: JSON.stringify(body),
}), env, ctx);

async function signedIn(env) {
  const r = await call(env, '/auth/signup', { email: USER, name: 'D', password: PW });
  const tok = (await r.json()).token;
  await W.DB.put(env, 'ent', USER, { plan: 'ultra', updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' });
  return tok;
}
const ask = (env, tok, extra) => call(env, '/v1/messages',
  Object.assign({ model: 'amv-core', max_tokens: 128, messages: [{ role: 'user', content: 'hello' }] }, extra || {}),
  { 'Authorization': 'Bearer ' + tok });
const booked = (env) => [...env._vals.entries()].filter(([k]) => k.startsWith('usg:')).reduce((n, [, v]) => n + v, 0);


const H = (r) => ({ limit: r.headers.get('X-RateLimit-Limit'), left: r.headers.get('X-RateLimit-Remaining'), reset: r.headers.get('X-RateLimit-Reset'),
                    retry: r.headers.get('Retry-After'), expose: r.headers.get('Access-Control-Expose-Headers') || '' });

section('Every answer says the limit, what is left of it, and when it resets');
let rpm = 0;
{
  const env = mkEnv();
  const tok = await signedIn(env);
  const a = await ask(env, tok); await ctx.settle();
  const h1 = H(a);
  rpm = Number(h1.limit);
  ok(a.status === 200 && rpm > 1, 'the stream carries the limit', h1);
  ok(Number(h1.left) === rpm - 1, 'and one fewer left after the first request', h1);
  const now = Math.floor(Date.now() / 1000), reset = Number(h1.reset);
  ok(reset > now && reset <= now + 60 && reset % 60 === 0, 'and the reset is the start of the next minute', [now, reset]);
  ok(/X-RateLimit-Remaining/.test(h1.expose) && /Retry-After/.test(h1.expose), 'readable from a browser, not only from a server', h1.expose);
  const b = await ask(env, tok); await ctx.settle();
  ok(Number(H(b).left) === rpm - 2, 'the next answer counts down', H(b));
}

section('The refusal says it too, and how long to wait');
{
  const env = mkEnv();
  const tok = await signedIn(env);
  let last = null;
  for (let i = 0; i < rpm + 1; i++) { last = await ask(env, tok); await ctx.settle(); if (last.status === 429) break; }
  const h = H(last);
  ok(last.status === 429, 'past the limit, a refusal', last.status);
  ok(h.left === '0' && Number(h.limit) === rpm, 'saying none are left of the same limit', h);
  ok(Number(h.retry) >= 1 && Number(h.retry) <= 60 && Number(h.reset) - Math.floor(Date.now() / 1000) <= 61, 'with the wait and the reset agreeing', h);
}

section('With the counter unreachable, no numbers it does not have');
{
  const env = mkEnv();
  const tok = await signedIn(env);
  env_down.on = true;
  const r = await ask(env, tok); await ctx.settle();
  env_down.on = false;
  ok(H(r).limit === null && H(r).left === null && H(r).reset === null, 'no rate-limit headers are made up', [r.status, H(r)]);
  const d = JSON.parse(await r.text() || '{}');
  ok(r.status === 503 && d.code === 'limit_unavailable' && !/slow down/i.test(d.error || ''), 'and the refusal says it is AMV, not the caller going too fast', [r.status, d]);
  ok(upstreamCalls === 0, 'nothing reached the model', upstreamCalls);
}

section('The app retries it, as it retried the 429 it replaced');
/* limit_unavailable is a passing fault, like the rate_limited it replaces on
   this path - and the app retries only codes on its list. Left off, a counter
   blip would end the turn at once where it used to be retried. Read from the
   source: the list is a literal in both places a chat turn is sent. */
{
  const app = readFileSync(join(ROOT, 'app.js'), 'utf8');
  const lists = app.match(/\^\(provider_error\|[a-z_|]+\)\$/g) || [];
  ok(lists.length >= 2 && lists.every(l => /limit_unavailable/.test(l)), 'every retry list in the app includes it', lists);
}

section('The page a key holder reads says so');
{
  const docs = readFileSync(join(ROOT, 'src', 'api', 'api-keys.js'), 'utf8');
  ok(/X-RateLimit-Remaining/.test(docs) && /X-RateLimit-Reset/.test(docs) && /seconds since 1970/.test(docs), 'the API keys pane names the headers and what the reset means');
}

report();
done();
