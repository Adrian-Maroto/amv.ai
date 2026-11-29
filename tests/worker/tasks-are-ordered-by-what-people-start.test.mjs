/* TASKS ARE ORDERED BY WHAT PEOPLE IN THE COUNTRY ACTUALLY START (Nov 29
   2026; Build 19 audit B19-R-17 / NEW-09). Crew already counted real starts;
   Tasks had only an editorial order. Driven through the Worker with a counter
   that tallies the way the real one does:
     - one person counts once per task per country, however often they press;
     - nothing is published below 25 people in the country, and a task's own
       number only once 3 people are behind it;
     - only signed-in people count, and only real-looking tasks and countries;
     - the pairs are the person's own record: exported and erased with them. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'taskuse.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { PER_USER_KINDS };\n');
const W = await import(harness + '?t=' + Date.now());

const m = new Map(), vals = new Map(), tallies = new Map();
const env = {
  JWT_SECRET: 'j'.repeat(40), APP_URL: 'https://amv.test',
  AMV_KV: { async get(k){ return m.has(k) ? m.get(k) : null; }, async put(k, v){ m.set(k, v); }, async delete(k){ m.delete(k); },
    async list({ prefix } = {}){ return { keys: [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
  AMV_COUNTER: withAuthOps({ idFromName: n => n, get: n => ({ async fetch(_u, init){
    const b = JSON.parse(init.body || '{}'); const cur = vals.get(n) || 0; const r = (o) => new Response(JSON.stringify(o));
    if (b.op === 'tally'){ const t = tallies.get(n) || { counts: {}, total: 0 }; if (b.id && (b.id in t.counts || Object.keys(t.counts).length < (b.cap || 1000))) t.counts[b.id] = (t.counts[b.id] || 0) + 1; t.total++; tallies.set(n, t); return r({ total: t.total }); }
    if (b.op === 'tallyGet') return r(tallies.get(n) || { counts: {}, total: 0 });
    if (b.op === 'claim'){ if (vals.get(n)) return r({ claimed: false }); vals.set(n, 1); return r({ claimed: true, owner: n }); }
    if (b.op === 'release'){ vals.delete(n); return r({ ok: true }); }
    return r({ allowed: true, value: cur, count: 1, ok: true });
  } }) }),
};
globalThis.fetch = async () => new Response('{}', { status: 200 });
const ctx = { waitUntil(){}, passThroughOnException(){} };
let ip = 1;
const call = (path, body, tok, method) => W.default.fetch(new Request('https://api.amv.test' + path, { method: method || 'POST',
  headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.11.' + Math.floor(ip / 200) + '.' + (ip++ % 200 + 1), ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
  body: method === 'GET' ? undefined : JSON.stringify(body || {}) }), env, ctx);
const person = async (i) => (await (await call('/auth/signup', { email: 'p' + i + '@example.com', name: 'P', password: 'a long phrase for p ' + i })).json()).token;
const used = async (tok, task, country) => { const r = await call('/v1/tasks/used', { task, country }, tok); return { status: r.status, d: await r.json().catch(() => ({})) }; };
const popular = async (cc) => (await call('/v1/tasks/popular?country=' + cc, null, null, 'GET')).json();

const toks = [];
for (let i = 0; i < 26; i++) toks.push(await person(i));

section('One person counts once per task, however often they press it');
{
  const first = await used(toks[0], 'improve-my-cv', 'ES');
  ok(first.status === 200 && first.d.counted === true, 'the first press counts', first);
  let again = 0; for (let k = 0; k < 30; k++) if ((await used(toks[0], 'improve-my-cv', 'ES')).d.counted) again++;
  ok(again === 0, 'thirty more presses count nothing', again);
  const elsewhere = await used(toks[0], 'improve-my-cv', 'FR');
  ok(elsewhere.d.counted === true, 'the same task in another country is its own count', elsewhere.d);
}

section('Nothing is published below twenty-five people');
{
  for (let i = 1; i < 24; i++) await used(toks[i], 'improve-my-cv', 'ES');
  const p = await popular('ES');
  ok(p.enough === false && Object.keys(p.counts || {}).length === 0, 'twenty-four people: no ranking, no numbers', p);
}

section('From twenty-five, the ranking - and only tasks three people are behind');
{
  await used(toks[24], 'improve-my-cv', 'ES');
  await used(toks[25], 'book-a-flight', 'ES');
  await used(toks[24], 'book-a-flight', 'ES');
  for (let i = 0; i < 3; i++) await used(toks[i], 'pay-a-bill', 'ES');
  const p = await popular('ES');
  ok(p.enough === true && p.people === 26, 'twenty-six people: a ranking', p.people);
  ok(p.counts['improve-my-cv'] === 25 && p.counts['pay-a-bill'] === 3, 'with each task\'s number of people', p.counts);
  ok(!('book-a-flight' in p.counts), 'and a task only two people started is not shown', p.counts);
  const fr = await popular('FR');
  ok(fr.enough === false, 'one person in France is not a ranking for France', fr);
}

section('Only signed-in people, real tasks and real countries');
{
  ok((await used(null, 'improve-my-cv', 'ES')).status === 401, 'not signed in: not counted');
  ok((await used(toks[3], 'Improve My CV!', 'ES')).status === 400, 'a task that is not a slug is refused');
  ok((await used(toks[3], 'improve-my-cv', 'XX')).status === 400, 'a country AMV does not list is refused');
  ok((await used(toks[3], 'a'.repeat(90), 'ES')).status === 400, 'an overlong task is refused');
  const bad = await popular('ZZ');
  ok(bad.enough === false, 'and a ranking for a country that does not exist is empty', bad);
}

section('The pairs are the person\'s own record');
{
  ok(W.PER_USER_KINDS.includes('taskuse'), 'exported and erased with the account');
  const own = [...m.keys()].filter(k => k.startsWith('taskuse:'));
  ok(own.length >= 25 && own.every(k => /^taskuse:p\d+@example\.com$/.test(k)), 'one record per person', own.slice(0, 3));
  const rec = JSON.parse(m.get('taskuse:p0@example.com'));
  ok(JSON.stringify(rec.counted) === '["ES:improve-my-cv","FR:improve-my-cv","ES:pay-a-bill"]', 'holding only country and task', rec.counted);
}

section('The page counts a press and orders by the ranking');
{
  const view = readFileSync(join(ROOT, 'src', 'integrations', 'integrations-view.js'), 'utf8');
  ok(/function launchTask\(key\)\{[\s\S]{0,200}_tkCountStart\(key\)/.test(view), 'starting a task counts it');
  ok(/\/v1\/tasks\/popular\?country=/.test(view) && /_tkList = lead\(_tkList\)/.test(view), 'and the list is ordered by what the server publishes');
}

report();
done();
