/* A REFUSED BOOKING IS WRITTEN AGAIN (Build 24 audit A63).

   The store takes one write a second to the same key. A burst of Crew jobs
   saved in the same second shares sixteen due-work buckets, so most of their
   bookings were refused - counted, audited, and left for the hourly sweep,
   which ran them up to an hour late. A refused booking is now held, merged
   with any others refused in the same bucket, and written again after a wait.
   Driven through the real booking function, with the store refusing writes
   as chosen and the waits shortened. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'rebook.' + process.pid + '.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { _autoBucketAddMany, _autoShardOf, _autoHourKey };\n');
globalThis.fetch = async () => { throw new Error('the network is not used here'); };
/* The waits are real in the Worker (over a second, so the store's window has
   passed); here they are a hundredth of that, so the suite takes a moment. */
const realTimeout = globalThis.setTimeout;
const waits = [];
globalThis.setTimeout = (fn, ms, ...a) => { if (ms >= 1000) waits.push(ms); return realTimeout(fn, ms >= 1000 ? Math.ceil(ms / 100) : ms, ...a); };
const W = await import(harness + '?t=' + Date.now());
const audits = [];
console.log = (...a) => { const s = a.map(String).join(' '); if (s.startsWith('AUDIT ')) { try { audits.push(JSON.parse(s.slice(6))); } catch (e) {} } };

function environment(refuse) {
  const kv = new Map(), objs = new Map(), puts = [];
  const e = { JWT_SECRET: 'j'.repeat(40), _kv: kv, puts,
    AMV_KV: {
      async get(k, o) { const v = kv.has(k) ? kv.get(k) : null; return (o === 'json' || (o && o.type === 'json')) && v !== null ? JSON.parse(v) : v; },
      async put(k, v) {
        if (k.startsWith('duehour:')) { const n = puts.filter(p => p.k === k).length + 1; puts.push({ k, n, v: String(v) }); if (refuse(n)) throw new Error('KV PUT failed: 429 Too Many Requests'); }
        kv.set(k, String(v));
      },
      async delete(k) { kv.delete(k); },
      async list({ prefix = '' } = {}) { return { keys: [...kv.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
    AMV_COUNTER: { idFromName: n => n, get: n => ({ async fetch(u, init) {
      if (!objs.has(n)) { const st = new Map(); objs.set(n, new W.AMVCounter({ storage: { async get(k) { return st.get(k); }, async put(k, v) { st.set(k, v); }, async delete(k) { st.delete(k); }, async deleteAll() { st.clear(); }, async setAlarm() {}, async deleteAlarm() {} } }, {})); }
      return objs.get(n).fetch(new Request(u, init));
    } }) },
  };
  return e;
}
/* Accounts that land in the same bucket, as a burst does. */
const same = []; for (let i = 0; same.length < 4 && i < 5000; i++) { const em = 'p' + i + '@x.com'; if (W._autoShardOf(em) === W._autoShardOf('p0@x.com')) same.push(em); }
const when = Date.now() + 3600e3;
const key = 'duehour:' + W._autoHourKey(when) + ':' + W._autoShardOf(same[0]);
const inBucket = (e) => { try { return JSON.parse(e._kv.get(key) || '{"emails":[]}').emails; } catch (_) { return []; } };
const settle = async (test, ms = 3000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (test()) return true; await new Promise(r => realTimeout(r, 10)); } return test(); };

section('Bookings refused in a burst are written again, merged into one write');
{
  /* The store accepts the first write to the key and refuses the next two -
     the shape of three people saving in the same second. */
  const e = environment(n => n === 2 || n === 3);
  const results = await Promise.all(same.slice(0, 3).map(em => W._autoBucketAddMany(e, [{ email: em, next: when }])));
  const told = results.map(r => r.unbooked);
  ok(told.filter(n => n === 1).length === 2 && told.filter(n => n === 0).length === 1, 'the two refused callers are still told their booking was refused, so a caller that keeps its own copy can book again', told);
  const all = await settle(() => same.slice(0, 3).every(em => inBucket(e).includes(em)));
  ok(all, 'all three accounts end up in the bucket, without waiting for the hourly sweep', inBucket(e));
  const after = e.puts.filter(p => p.k === key && p.n > 3);
  ok(after.length === 1, 'the two refused bookings went back in ONE write, not a second burst', after.map(p => p.n));
  ok(waits.length && waits.every(ms => ms > 1000), 'the wait before writing again is longer than the store\'s one-second window', waits);
  ok(audits.some(a => a.event === 'auto_bucket_rebooked' && a.count === 2), 'the log says two bookings were written again', audits.filter(a => /auto_bucket/.test(a.event)));
}

section('A store that refuses every time: given up after a few tries, and said');
{
  audits.length = 0;
  const e = environment(() => true);
  const r = await W._autoBucketAddMany(e, [{ email: same[3], next: when }]);
  ok(r.unbooked === 1, 'the caller is told', r);
  const gave = await settle(() => audits.some(a => a.event === 'auto_bucket_retry_gave_up'));
  ok(gave, 'after the last try the log says how many were given up (the hourly sweep still finds them)', audits.filter(a => /auto_bucket/.test(a.event)));
  const tries = e.puts.filter(p => p.k === key).length;
  ok(tries === 6, 'one first write and five tries - it does not keep going', { tries });
  ok(!inBucket(e).includes(same[3]), 'and nothing claims it was booked', inBucket(e));
}

section('Booking an account already in the bucket changes nothing');
{
  const e = environment(() => false);
  await W._autoBucketAddMany(e, [{ email: same[0], next: when }]);
  await W._autoBucketAddMany(e, [{ email: same[0], next: when }]);
  ok(inBucket(e).filter(x => x === same[0]).length === 1, 'listed once', inBucket(e));
}

report();
done();
