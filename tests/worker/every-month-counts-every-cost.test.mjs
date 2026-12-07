/* EVERY MONTH COUNTS EVERY COST, AND SAYS WHEN IT COULD NOT (Build 21 audit
   AMV21-05, AMV21-06, AMV21-31).

   05 - Spend booked by speech, web work, texts and indexing (_recordSpend)
        wrote costtotal and featcost one counter each, and from December the
        reader stopped looking there: $1.25 read back as $1.25 in November and
        $0 in December.
   06 - A shard that did not answer became an empty map, summed in and reused
        for thirty seconds: a cheaper month, with nothing to say so.
   31 - The suites that caught it only failed when the calendar moved, so the
        months here are written out, not taken from the clock.

   Driven through the REAL counter class and the real writers. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'econ-months.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') +
  '\nexport { _econAdd, _tallyAdd, _tallyGet, _tallyRead, _recordSpend, monthKey, counter };\n');
const W = await import(harness + '?t=' + Date.now());

/* A namespace of real counter objects; `down` names objects that refuse. */
function world() {
  const objs = new Map(); const down = new Set(); const kv = new Map();
  const get = (n) => {
    if (!objs.has(n)) {
      const store = new Map();
      const state = { storage: { async get(k) { return store.get(k); }, async put(k, v) { store.set(k, v); },
        async delete(k) { store.delete(k); }, async deleteAll() { store.clear(); }, async setAlarm() {}, async deleteAlarm() {} } };
      objs.set(n, new W.AMVCounter(state, {}));
    }
    return objs.get(n);
  };
  const env = {
    AMV_COUNTER: { idFromName: n => n, get: (n) => ({ async fetch(u, init) {
      if (down.has(n)) return new Response('{"error":"down"}', { status: 503 });
      return get(n).fetch(new Request('https://do/c', init));
    } }) },
    AMV_KV: { async get(k) { return kv.has(k) ? kv.get(k) : null; }, async put(k, v) { kv.set(k, v); }, async delete(k) { kv.delete(k); }, async list() { return { keys: [], list_complete: true }; } },
  };
  return { env, down, kv };
}
const near = (a, b) => Math.abs(a - b) < 1e-9;

section('AMV21-05: the same $1.25 reads back as $1.25 in November and in December');
for (const month of ['2026-11', '2026-12']) {
  const { env } = world();
  /* Written the way it was before this change: one counter per figure, the
     way _recordSpend booked speech and web work. */
  await W.counter(env, `featcost:voice:${month}:s3`, { op: 'incr', amount: 1.25 });
  await W.counter(env, `costtotal:${month}:s3`, { op: 'incr', amount: 1.25 });
  ok(near(await W._tallyGet(env, `featcost:voice:${month}`), 1.25), month + ': the feature figure is there', await W._tallyGet(env, `featcost:voice:${month}`));
  ok(near(await W._tallyGet(env, `costtotal:${month}`), 1.25), month + ': and the month total', await W._tallyGet(env, `costtotal:${month}`));
  /* Then a write from today's code joins it, once. */
  await W._tallyAdd(env, `costtotal:${month}`, 'ana@x.com', 0.75, 86400000);
  ok(near(await W._tallyGet(env, `costtotal:${month}`), 2), month + ': old and new add up, neither counted twice', await W._tallyGet(env, `costtotal:${month}`));
}

section('From now on the spend writer lands where the reader reads, in any month');
{
  const { env, kv } = world();
  await W._tallyAdd(env, 'featcost:voice:2027-01', 'ana@x.com', 1.25, 86400000);
  await W._tallyAdd(env, 'costtotal:2027-01', 'ana@x.com', 1.25, 86400000);
  ok(near(await W._tallyGet(env, 'featcost:voice:2027-01'), 1.25) && near(await W._tallyGet(env, 'costtotal:2027-01'), 1.25), 'January: $1.25 written, $1.25 read', true);
  ok(!kv.has('econlegacy:2027-01'), 'and no month was marked as having old-style figures', [...kv.keys()]);
  /* The real writer, end to end, for this month. */
  const mk = W.monthKey();
  await W._recordSpend(env, 'ben@x.com', 1.25, 'voice', mk, null);
  ok(near(await W._tallyGet(env, `featcost:voice:${mk}`), 1.25), 'speech spend through _recordSpend is in the feature figure', await W._tallyGet(env, `featcost:voice:${mk}`));
  ok(near(await W._tallyGet(env, `costtotal:${mk}`), 1.25), 'and in the month total the margin is built on', await W._tallyGet(env, `costtotal:${mk}`));
}

section('When the field store cannot be written, the old place is used AND read');
{
  const { env, down, kv } = world();
  for (let k = 0; k < 16; k++) down.add('econ:2027-02:s' + k);
  await W._tallyAdd(env, 'costtotal:2027-02', 'ana@x.com', 1.25, 86400000);
  ok(kv.get('econlegacy:2027-02') === '1', 'the month is marked where every server can see it', [...kv.keys()]);
  for (let k = 0; k < 16; k++) down.delete('econ:2027-02:s' + k);
  await W._tallyAdd(env, 'costtotal:2027-02', 'ben@x.com', 0.5, 86400000);
  const r = await W._tallyRead(env, 'costtotal:2027-02');
  ok(near(r.value, 1.75) && r.complete, 'the fallback write and the later field write add up, complete', r);
}

section('AMV21-06: a shard that does not answer is said, not summed as zero');
{
  const { env, down } = world();
  const people = ['a@x.com', 'b@x.com', 'c@x.com', 'd@x.com', 'e@x.com', 'f@x.com', 'g@x.com', 'h@x.com'];
  for (const p of people) await W._tallyAdd(env, 'costtotal:2027-03', p, 1, 86400000);
  const full = await W._tallyRead(env, 'costtotal:2027-03');
  ok(near(full.value, 8) && full.complete && full.missing === 0, 'all sixteen answered: complete', full);
  /* One shard that holds something stops answering. */
  let hit = null;
  for (let k = 0; k < 16 && !hit; k++) { const f = await W.counter(env, 'econ:2027-03:s' + k, { op: 'tallyFields' }); if (f.fields && f.fields['costtotal:2027-03']) hit = k; }
  down.add('econ:2027-03:s' + hit);
  /* A complete read is reused for half a minute by the server that made it;
     another server (another env) reads afresh. */
  const env2 = { ...env };
  const track = {};
  const part = await W._tallyRead(env2, 'costtotal:2027-03', { track });
  ok(!part.complete && part.missing === 1, 'one of sixteen unavailable: partial, and how many', { complete: part.complete, missing: part.missing });
  ok(part.value < 8 && part.lastComplete && near(part.lastComplete.value, 8), 'with the last complete total beside the partial one', part);
  ok(track.partial === true && track.missing === 1, 'and a screen reading many figures is told it is partial', track);
  down.delete('econ:2027-03:s' + hit);
  const back = await W._tallyRead(env2, 'costtotal:2027-03');
  ok(near(back.value, 8) && back.complete, 'a partial read is not kept: the next read, a moment later, is whole again', back);
}

section('The hourly check never pays for the old place - and says when it skipped it');
{
  const { env } = world();
  await W.counter(env, 'outcome:chat:2026-12:good:s1', { op: 'incr', amount: 3 });
  const r = await W._tallyRead(env, 'outcome:chat:2026-12:good', { legacy: false });
  ok(r.skippedOld === true && r.complete === false, 'December, cron: the old counters are skipped and the read is marked partial', r);
  const r2 = await W._tallyRead(env, 'outcome:chat:2027-04:good', { legacy: false });
  ok(r2.complete === true && !r2.skippedOld, 'a later, unmarked month: nothing to skip, complete', r2);
}

if (report('every-month-counts-every-cost') > 0) process.exitCode = 1;
done();
