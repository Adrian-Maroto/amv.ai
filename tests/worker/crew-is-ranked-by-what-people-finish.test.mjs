/* CREW IS RANKED BY WHAT PEOPLE FINISH (Build 26 audit A057, A058).
   Switching a job on is a hope. Counted here instead: a run that delivered, the
   same person finishing it again on a later day, and the weekday it was - each
   person once per job in eight weeks, per country, with the real counter object
   and the real scheduler. Nothing is published below the floors: 25 different
   people in the country (and on a weekday), three behind a job. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'jobdone.' + process.pid + '.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { DB, runDueAutomations, issueTokens, _jobsFinished, _jobdonePublic, _jobdoneDay };\n');
const W = await import(harness + '?t=' + Date.now());

const store = new Map(), objs = new Map();
const obj = (n) => { if (!objs.has(n)) { const st = new Map(); const o = new W.AMVCounter({ storage: { async get(k) { return structuredClone(st.get(k)); }, async put(k, v) { st.set(k, structuredClone(v)); }, async delete(k) { return st.delete(k); },
  async list({ prefix } = {}) { return new Map([...st].filter(([k]) => !prefix || k.startsWith(prefix)).sort()); }, async setAlarm() {}, async getAlarm() { return null; }, async deleteAlarm() {}, async deleteAll() { st.clear(); }, async transaction(f) { return f(this); } },
  blockConcurrencyWhile: async (f) => f() }, {}); o._st = st; objs.set(n, o); } return objs.get(n); };
const env = { JWT_SECRET: 'a-long-random-secret-at-least-32-chars-xx', APP_URL: 'https://amv.test', ALLOWED_ORIGIN: 'https://amv.test', AMV_MODEL_KEY: 'k', EMAIL_API_KEY: 'e',
  AMV_KV: { async get(k) { return store.has(k) ? store.get(k) : null; }, async put(k, v) { store.set(k, v); }, async delete(k) { store.delete(k); },
    async list({ prefix }) { return { keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
  AMV_COUNTER: { idFromName: n => n, get: n => ({ fetch: (u, init) => obj(n).fetch(new Request(u, init)) }) } };
const ctx = { waitUntil() {}, passThroughOnException() {} };
const DAY = 86400000, MON = Date.UTC(2026, 10, 2, 12);            // a Monday, noon UTC
const finish = (email, src, at, cc = 'ES', tz = 'UTC') => W._jobsFinished(env, email, [{ src, country: cc, sched: { tz } }], at);
const shown = (at, cc = 'ES') => W._jobdonePublic(env, cc, at);
const who = (i) => 'p' + i + '@x.com';

section('Nobody is told anything until 25 different people are behind it');
{
  for (let i = 0; i < 24; i++) await finish(who(i), 'inbox-digest', MON);
  for (let k = 0; k < 30; k++) await finish(who(0), 'inbox-digest', MON + k * 1000);
  const few = await shown(MON);
  ok(few.enough === false && !Object.keys(few.jobs).length && !Object.keys(few.days).length, '24 people, one of them 31 times: nothing is published', few);
  await finish(who(24), 'inbox-digest', MON);
  const now = await shown(MON);
  ok(now.enough && now.jobs['inbox-digest'][0] === 25, 'the 25th person: published, and each counted once', now);
}

section('A job needs three people of its own');
{
  await finish(who(1), 'tax-dates', MON); await finish(who(2), 'tax-dates', MON);
  ok(!('tax-dates' in (await shown(MON)).jobs), 'two people finished it: not named');
  await finish(who(3), 'tax-dates', MON);
  ok((await shown(MON)).jobs['tax-dates'][0] === 3, 'three: named, with three');
}

section('Coming back is a later day, and counts once');
{
  for (const i of [1, 2, 3, 4]) await finish(who(i), 'inbox-digest', MON + 3600000);
  ok((await shown(MON)).jobs['inbox-digest'][1] === 0, 'again the same day is not coming back');
  for (const i of [1, 2]) await finish(who(i), 'inbox-digest', MON + DAY);
  ok((await shown(MON + DAY)).jobs['inbox-digest'][1] === 0, 'two people the next day: too few to say', (await shown(MON + DAY)).jobs['inbox-digest']);
  for (let d = 1; d < 9; d++) for (const i of [1, 2, 3, 4]) await finish(who(i), 'inbox-digest', MON + d * DAY);
  const r = (await shown(MON + 9 * DAY)).jobs['inbox-digest'];
  ok(r[0] === 25 && r[1] === 4, 'four people finishing it every day for a week: 25 finished it, four came back', r);
}

section('Which weekday, on the person’s own clock');
{
  const s = await shown(MON);
  ok(s.days[1] && s.days[1]['inbox-digest'] === 25 && !s.days[2], 'Monday has its own count; Tuesday, with four people, is not published', s.days);
  const late = Date.UTC(2026, 10, 1, 15, 30);          // Sunday in UTC, Monday 00:30 in Tokyo
  ok(W._jobdoneDay('Asia/Tokyo', late).wd === 1 && W._jobdoneDay('UTC', late).wd === 0, 'half past midnight on Monday in Tokyo is Monday, though it is still Sunday in UTC', [W._jobdoneDay('Asia/Tokyo', late), W._jobdoneDay('UTC', late)]);
  ok(W._jobdoneDay('Asia/Tokyo', late).week === W._jobdoneDay('UTC', late).week + 1, 'and it is the week that starts that Monday');
}

section('Eight weeks, then it is gone');
{
  const later = MON + 9 * 7 * DAY;
  ok((await shown(later)).enough === false, 'nine weeks on, what was finished then ranks nothing', await shown(later));
  await finish(who(1), 'inbox-digest', later);
  const kept = [...obj('jobdone:ES')._st.keys()];
  ok(kept.length === 1, 'and the old weeks are deleted, not only ignored', kept);
  const rec = await W.DB.get(env, 'auto', who(1));
  ok(rec.doneJobs['ES:inbox-digest'][3] === 0 && !('ES:tax-dates' in rec.doneJobs), 'the person’s own record starts again too', rec.doneJobs);
}

section('Each country on its own, and only real ones');
{
  await finish(who(1), 'inbox-digest', MON, 'FR'); await finish(who(1), 'inbox-digest', MON, 'QQ'); await finish(who(1), 'inbox-digest', MON, '');
  ok(objs.has('jobdone:FR') && !objs.has('jobdone:QQ') && !objs.has('jobdone:'), 'a made-up country is not counted', [...objs.keys()].filter(k => k.startsWith('jobdone')));
}

section('With the real scheduler: a delivered run counts, a failed one and a waiting one do not');
{
  const ME = 'runner@x.com'; store.set('ent:' + ME, JSON.stringify({ plan: 'ultra' }));
  const pair = await W.issueTokens(env, ME, 'Runner'); let ip = 1;
  const post = async (path, body) => { const r = await W.default.fetch(new Request('https://api.amv.test' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + pair.token, Origin: 'https://amv.test', 'CF-Connecting-IP': '9.9.8.' + (ip++) }, body: JSON.stringify(body) }), env, ctx); return { status: r.status, d: await r.json().catch(() => ({})) }; };
  let mode = 'ok';
  globalThis.fetch = async (u) => { if (/resend/.test(String(u && u.url || u))) return new Response(JSON.stringify({ id: 'em_1' }), { status: 200 });
    return mode === 'fail' ? new Response(JSON.stringify({ error: { message: 'upstream down' } }), { status: 500 })
      : new Response(JSON.stringify({ content: [{ type: 'text', text: 'Three messages need you today.' }], stop_reason: 'end_turn', usage: { input_tokens: 5, output_tokens: 5 } }), { status: 200 }); };
  const count = async (id) => { const w = [...(obj('jobdone:PT')._st.values())].reduce((n, x) => n + ((x.j[id] || [0])[0]), 0); return w; };
  const make = async (srcId, extra) => (await post('/auto/create', Object.assign({ detail: 'Look at the news about ' + srcId + ' and write three lines', repeat: 'daily', firstRunAt: Date.now() + 3600000, approval: 'auto', country: 'PT', srcId }, extra))).d.item;
  const good = await make('morning-news');
  ok(good && good.src === 'morning-news' && good.country === 'PT', 'the job remembers which catalogue job it is, and for which country', good);
  await W.runDueAutomations(env, good.next + 1000);
  ok(await count('morning-news') === 1, 'its run delivered: counted', await count('morning-news'));
  mode = 'fail'; const bad = await make('weather-watch'); await W.runDueAutomations(env, bad.next + 1000);
  ok(await count('weather-watch') === 0, 'a run the engine failed: not counted');
  mode = 'ok'; const held = await make('weekly-letter', { approval: 'require', notify: 'email' }); await W.runDueAutomations(env, held.next + 1000);
  const reject = await make('gift-ideas', { approval: 'require' }); await W.runDueAutomations(env, reject.next + 1000);
  const cards = async () => ((await W.DB.get(env, 'approvals', ME)) || { items: [] }).items;
  await post('/api/approvals/act', { id: ((await cards()).find(a => a.fromJob === reject.id) || {}).id, action: 'reject' });
  ok(await count('gift-ideas') === 0, 'one the person turned down: not counted');
  const waiting = ((await W.DB.get(env, 'approvals', ME)) || { items: [] }).items.find(a => a.fromJob === held.id);
  ok(waiting && await count('weekly-letter') === 0, 'one that waits for approval: not counted yet', { waiting: !!waiting });
  const list = (await post('/api/approvals/list', {})).d, shownCard = (list.items || list.approvals || []).find(a => a.id === waiting.id) || {};
  const act = await post('/api/approvals/act', { id: waiting.id, action: 'approve', digest: shownCard.digest });
  ok(act.status === 200 && act.d.found === true && await count('weekly-letter') === 1, 'approved: counted then', { act, n: await count('weekly-letter') });
}

section('The country’s page is told, above the floors');
{
  const at = Date.now();
  for (let i = 0; i < 26; i++) await finish('it' + i + '@x.com', 'meal-plan', at, 'IT');
  const d = await (await W.default.fetch(new Request('https://api.amv.test/v1/everyday?country=IT', { headers: { 'CF-Connecting-IP': '9.9.9.9' } }), env, ctx)).json().catch(() => ({}));
  ok(d.ranked && d.ranked.finished && d.ranked.finished.jobs['meal-plan'][0] === 26, 'with what people there finished', d.ranked);
}

if (report('crew-is-ranked-by-what-people-finish') > 0) process.exitCode = 1;
done();
