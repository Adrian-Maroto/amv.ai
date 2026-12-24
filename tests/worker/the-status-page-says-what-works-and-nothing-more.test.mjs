/* THE STATUS PAGE SAYS WHAT WORKS, AND NOTHING MORE (Nov 29 2026).

   GET /v1/status is what the Help center's System status card reads, and
   what anybody can open during an outage. It answers from the hourly proof
   (85-synthetics.js) in plain states - working, problem, unchecked - per part
   a person recognises. Checked here, through the real router:
     - with no check yet, only the parts set up here are listed, unchecked;
     - a passing check says working; a failing one says problem, and the
       provider's own words (which name the key or the account) never leave;
     - a check older than two hours is not passed off as current;
     - it is a GET, cached for a minute, and limited per address. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'status.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport {};\n');
const W = await import(harness + '?t=' + Date.now());

const m = new Map(), vals = new Map();
const env = {
  JWT_SECRET: 'j'.repeat(40), APP_URL: 'https://amv.test', AMV_MODEL_KEY: 'k', EMAIL_API_KEY: 'e', RESET_EMAIL_FROM: 'AMV <a@amv.test>',
  AMV_KV: { async get(k){ return m.has(k) ? m.get(k) : null; }, async put(k, v){ m.set(k, v); }, async delete(k){ m.delete(k); },
    async list({ prefix } = {}){ return { keys: [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
  AMV_COUNTER: withAuthOps({ idFromName: n => n, get: n => ({ async fetch(_u, init){
    const b = JSON.parse(init.body || '{}'); const cur = vals.get(n) || 0; const r = (o) => new Response(JSON.stringify(o));
    if (b.op === 'rateCheck'){ vals.set(n, cur + 1); return r({ allowed: cur + 1 <= b.limit, count: cur + 1 }); }
    if (b.op === 'incr'){ vals.set(n, cur + Number(b.amount || 0)); return r({ value: vals.get(n) }); }
    if (b.op === 'get') return r({ value: cur });
    return r({ allowed: true, value: cur, count: 1 });
  } }) }),
};
const ctx = { waitUntil(){}, passThroughOnException(){} };
let ip = 1;
const get = async (fixedIp) => {
  const r = await W.default.fetch(new Request('https://api.amv.test/v1/status', { method: 'GET', headers: { 'CF-Connecting-IP': fixedIp || '10.5.0.' + (ip++ % 200 + 1) } }), env, ctx);
  return { status: r.status, cache: r.headers.get('Cache-Control'), text: await r.clone().text(), d: await r.json().catch(() => ({})) };
};
const byId = (d) => Object.fromEntries((d.parts || []).map(x => [x.id, x.state]));

section('Before any check: only what is set up here, and unchecked');
{
  const r = await get();
  ok(r.status === 200 && r.d.overall === 'unchecked', 'it answers, and says nothing has been checked', r.d);
  const s = byId(r.d);
  ok(s.signin === 'working' && s.chat === 'unchecked' && s.email === 'unchecked', 'sign-in works (this answer read the store); chat and email are set up, unchecked', s);
  ok(!('payments' in s) && !('files' in s) && !('data' in s), 'and what is not set up on this deployment is not listed', s);
  ok(/max-age=60/.test(r.cache || ''), 'cached for a minute', r.cache);
}

section('A passing check says working; a failing one says problem and no more');
{
  m.set('synth:last', JSON.stringify({ at: Date.now() - 5 * 60000, results: { model: { ok: true, ms: 300 }, email: { ok: false, ms: 90, why: 'the provider answered 401 for key re_live_SECRETISH' } }, failed: ['email'] }));
  const r = await get();
  const s = byId(r.d);
  ok(s.chat === 'working' && s.email === 'problem' && r.d.overall === 'problem', 'chat working, email having problems', s);
  /* Without the hour of the check, which is said on purpose: its digits held "401" one night, and a good
     commit was red on main (Dec 24, LESSONS 800). */
  ok(Number.isInteger(r.d.checkedAt) && !/401|re_live|provider|SECRET|ms/i.test(r.text.replace(String(r.d.checkedAt), '')), 'and the provider’s answer, the key and the timings stay private', r.text);
  ok(r.d.checkedAt && Date.now() - r.d.checkedAt < 6 * 60000 + 1000, 'with when it was checked', r.d.checkedAt);
}

section('An old check is not passed off as current');
{
  m.set('synth:last', JSON.stringify({ at: Date.now() - 3 * 3600000, results: { model: { ok: true }, email: { ok: true } }, failed: [] }));
  const r = await get();
  ok(r.d.overall === 'unchecked' && byId(r.d).chat === 'unchecked' && r.d.checkedAt === null, 'three hours old: unchecked, with no time claimed', r.d);
}

section('Limited per address');
{
  let n = 0, limited = false;
  for (; n < 40 && !limited; n++) { const r = await get('10.77.0.1'); if (r.status === 429) limited = true; }
  ok(limited && n <= 31, 'one address asking again and again is told to wait (after ' + n + ')', n);
}

section('With the limiter down, the status page still answers');
{
  const real = env.AMV_COUNTER;
  env.AMV_COUNTER = { idFromName: (n) => n, get: () => ({ async fetch() { throw new Error('counter down'); } }) };
  const r = await get('10.88.0.1');
  env.AMV_COUNTER = real;
  ok(r.status === 200 && Array.isArray(r.d.parts), 'an outage of the limiter is not a reason to hide the status', [r.status, r.d]);
}

report();
done();
