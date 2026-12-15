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
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { PER_USER_KINDS, TASKUSE_SLUGS };\n');
const W = await import(harness + '?t=' + Date.now());

const m = new Map(), vals = new Map(), tallies = new Map();
const fault = { tally: false, staleRecord: false, only: null };
const env = {
  JWT_SECRET: 'j'.repeat(40), APP_URL: 'https://amv.test',
  AMV_KV: { async get(k){ if (fault.staleRecord && k.startsWith('taskuse:')) return null; return m.has(k) ? m.get(k) : null; }, async put(k, v){ m.set(k, v); }, async delete(k){ m.delete(k); },
    async list({ prefix } = {}){ return { keys: [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
  AMV_COUNTER: withAuthOps({ idFromName: n => n, get: n => ({ async fetch(_u, init){
    const b = JSON.parse(init.body || '{}'); const cur = vals.get(n) || 0; const r = (o) => new Response(JSON.stringify(o));
    if (b.op === 'tally' && fault.only && n.startsWith(fault.only)) return new Response(JSON.stringify({ error: 'unavailable' }), { status: 503 });
    if (b.op === 'tally' && fault.tally) return new Response(JSON.stringify({ error: 'unavailable' }), { status: 503 });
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
  await used(toks[25], 'find-cheap-flights', 'ES');
  await used(toks[24], 'find-cheap-flights', 'ES');
  for (let i = 0; i < 3; i++) await used(toks[i], 'lower-my-phone-bill', 'ES');
  const p = await popular('ES');
  ok(p.enough === true && p.people === 26, 'twenty-six people: a ranking', p.people);
  ok(p.counts['improve-my-cv'] === 25 && p.counts['lower-my-phone-bill'] === 3, 'with each task\'s number of people', p.counts);
  ok(!('find-cheap-flights' in p.counts), 'and a task only two people started is not shown', p.counts);
  const fr = await popular('FR');
  ok(fr.enough === false, 'one person in France is not a ranking for France', fr);
}

section('An answer that came is the second step, counted on its own (Build 21 audit AMV21-56)');
{
  const done = async (tok, task, country) => { const r = await call('/v1/tasks/used', { task, country, stage: 'done' }, tok); return { status: r.status, d: await r.json().catch(() => ({})) }; };
  const a = await done(toks[0], 'improve-my-cv', 'ES');
  ok(a.status === 200 && a.d.counted === true && a.d.stage === 'done', 'a finished answer counts once', a);
  let again = 0; for (let k = 0; k < 5; k++) if ((await done(toks[0], 'improve-my-cv', 'ES')).d.counted) again++;
  ok(again === 0, 'and never again for the same person and task', again);
  const bad = await done(toks[0], 'not-a-task-at-all', 'ES');
  ok(bad.status === 400, 'only the catalogue’s tasks', bad.status);
  for (let i = 1; i < 3; i++) await done(toks[i], 'improve-my-cv', 'ES');
  await done(toks[3], 'lower-my-phone-bill', 'ES');
  const p = await popular('ES');
  ok(p.done && p.done['improve-my-cv'] === 3 && !('lower-my-phone-bill' in p.done), 'published per task above the same floor: three people, not one', p.done);
  ok(p.counts['improve-my-cv'] === 25, 'and the sends are unchanged by it', p.counts['improve-my-cv']);
  const rec = JSON.parse(m.get('taskuse:p0@example.com'));
  ok(JSON.stringify(rec.done) === '["ES:improve-my-cv"]', 'the person’s own record holds it, for export and erasure', rec.done);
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

section('Only the catalogue\'s tasks are counted (Build 20 audit L20-10)');
{
  const made = await used(toks[5], 'not-a-catalog-task-zzzz', 'ES');
  ok(made.status === 400 && made.d.code === 'bad_task', 'a well-formed name that is no task is refused', made);
  ok(!('not-a-catalog-task-zzzz' in ((tallies.get('taskuse:ES') || {}).counts || {})), 'and takes no place in the ranking', tallies.get('taskuse:ES'));
  const { catalogueSlugs } = await import('../../scripts/task-slugs.mjs');
  const want = catalogueSlugs(), have = [...W.TASKUSE_SLUGS].sort();
  ok(JSON.stringify(want) === JSON.stringify(have), 'the server\'s list is exactly the catalogue\'s (run node scripts/task-slugs.mjs after changing CC_LEADS)', { want: want.length, have: have.length });
}

section('A stale record cannot count one person twice (L20-08)');
{
  fault.staleRecord = true;
  const before = (tallies.get('taskpeople:DE') || { total: 0 }).total;
  const a = await used(toks[6], 'improve-my-cv', 'DE'), b = await used(toks[6], 'improve-my-cv', 'DE');
  fault.staleRecord = false;
  ok(a.d.counted === true && b.d.counted === false, 'with every record read stale, the second start is still a repeat', [a.d, b.d]);
  ok((tallies.get('taskpeople:DE') || { total: 0 }).total === before + 1, 'and one person is one person', tallies.get('taskpeople:DE'));
}

section('A refused tally is not reported as counted, and the next start repairs it (L20-09)');
{
  fault.tally = true;
  const a = await used(toks[7], 'write-a-professional-email', 'IT');
  fault.tally = false;
  ok(a.status === 200 && a.d.counted === false, 'the counter refused: the answer says not counted', a.d);
  ok(!((tallies.get('taskuse:IT') || { counts: {} }).counts['write-a-professional-email']), 'and nothing was tallied', tallies.get('taskuse:IT'));
  const b = await used(toks[7], 'write-a-professional-email', 'IT');
  ok(b.d.counted === true && tallies.get('taskuse:IT').counts['write-a-professional-email'] === 1, 'the next start counts it, once', [b.d, tallies.get('taskuse:IT')]);
  ok(tallies.get('taskpeople:IT').total === 1, 'with the person counted once too', tallies.get('taskpeople:IT'));
}

section('One tally failing alone is repaired exactly once (Build 21 audit AMV21-22)');
{
  /* The people tally fails, the task tally succeeds. */
  fault.only = 'taskpeople:';
  const a = await used(toks[8], 'write-a-professional-email', 'PT');
  fault.only = null;
  ok(a.d.counted === false, 'not reported as counted', a.d);
  ok((tallies.get('taskuse:PT') || { counts: {} }).counts['write-a-professional-email'] === 1 && !(tallies.get('taskpeople:PT') || {}).total, 'the task counted, the person did not', [tallies.get('taskuse:PT'), tallies.get('taskpeople:PT')]);
  await used(toks[8], 'write-a-professional-email', 'PT');
  ok(tallies.get('taskuse:PT').counts['write-a-professional-email'] === 1, 'the retry does not add to the task again', tallies.get('taskuse:PT'));
  ok(tallies.get('taskpeople:PT').total === 1, 'and does add the person, once', tallies.get('taskpeople:PT'));

  /* The task tally fails, the people tally succeeds. */
  fault.only = 'taskuse:';
  const b = await used(toks[9], 'improve-my-cv', 'NL');
  fault.only = null;
  ok(b.d.counted === false && (tallies.get('taskpeople:NL') || {}).total === 1 && !((tallies.get('taskuse:NL') || { counts: {} }).counts['improve-my-cv']), 'the person counted, the task did not', [tallies.get('taskuse:NL'), tallies.get('taskpeople:NL')]);
  const c = await used(toks[9], 'improve-my-cv', 'NL');
  ok(c.d.counted === true && tallies.get('taskuse:NL').counts['improve-my-cv'] === 1, 'the retry counts the task once', [c.d, tallies.get('taskuse:NL')]);
  ok(tallies.get('taskpeople:NL').total === 1, 'and the person stays at one', tallies.get('taskpeople:NL'));
}

section('The pairs are the person\'s own record');
{
  ok(W.PER_USER_KINDS.includes('taskuse'), 'exported and erased with the account');
  const own = [...m.keys()].filter(k => k.startsWith('taskuse:'));
  ok(own.length >= 25 && own.every(k => /^taskuse:p\d+@example\.com$/.test(k)), 'one record per person', own.slice(0, 3));
  const rec = JSON.parse(m.get('taskuse:p0@example.com'));
  ok(JSON.stringify(rec.counted) === '["ES:improve-my-cv","FR:improve-my-cv","ES:lower-my-phone-bill"]', 'holding only country and task', rec.counted);
}

section('The page counts a press and orders by the ranking');
{
  const view = readFileSync(join(ROOT, 'src', 'integrations', 'integrations-view.js'), 'utf8');
  ok(/function launchTask\(key\)\{[\s\S]{0,200}_tkCountStart\(key\)/.test(view) && /_tkOnSend/.test(view), 'a started task is counted when it is sent (tests/e2e/a-task-counts-when-it-is-sent)');
  /* Dec 15 (owner, queue 36): one list for everyone - the counts no longer
     reorder Tasks for a country. */
  ok(!/\/v1\/tasks\/popular/.test(view) && !/_tkMeasure/.test(view), 'and the list is the same for everyone - no country\u2019s counts reorder it');
}

report();
done();
