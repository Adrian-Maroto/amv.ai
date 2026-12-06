/* A DEAD LETTER IS KEPT UNTIL ITS OUTCOME IS STORED (Build 21 audit AMV21-10).

   The dead-letter handler acknowledged every message whatever happened: a
   rebooking that failed, or a quarantine whose two marks both failed, was
   still reported to the operator as done, and the provider had already
   forgotten the message. Driven through the real handler and the real
   counter class, with the store failing on the paths chosen. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'dead.' + process.pid + '.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { _autoQueueDead, _autoQuarantined };\n');
globalThis.fetch = async () => { throw new Error('the network is not used here'); };
const W = await import(harness + '?t=' + Date.now());
const audits = [];
const real = console.log;
console.log = (...a) => { const s = a.map(String).join(' '); if (s.startsWith('AUDIT ')) { try { audits.push(JSON.parse(s.slice(6))); } catch (e) {} return; } };

function environment() {
  const kv = new Map(), objs = new Map();
  const e = { JWT_SECRET: 'j'.repeat(40), _kv: kv, failPut: () => false, failGet: () => false, failCounter: () => false,
    AMV_KV: {
      async get(k, o) { if (e.failGet(k)) throw new Error('kv get down'); const v = kv.has(k) ? kv.get(k) : null; return (o === 'json' || (o && o.type === 'json')) && v !== null ? JSON.parse(v) : v; },
      async put(k, v) { if (e.failPut(k)) throw new Error('kv put down'); kv.set(k, String(v)); },
      async delete(k) { kv.delete(k); },
      async list({ prefix = '' } = {}) { return { keys: [...kv.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
    AMV_COUNTER: { idFromName: n => n, get: n => ({ async fetch(u, init) {
      if (e.failCounter(n)) return new Response('{"error":"down"}', { status: 503 });
      if (!objs.has(n)) { const st = new Map(); objs.set(n, new W.AMVCounter({ storage: { async get(k) { return st.get(k); }, async put(k, v) { st.set(k, v); }, async delete(k) { st.delete(k); }, async deleteAll() { st.clear(); }, async setAlarm() {}, async deleteAlarm() {} } }, {})); }
      return objs.get(n).fetch(new Request(u, init));
    } }) },
  };
  return e;
}
const msg = (email) => ({ body: { email }, attempts: 5, acked: false, retried: 0, ack() { this.acked = true; }, retry() { this.retried++; } });
const booked = (e, email) => [...e._kv.entries()].some(([k, v]) => k.startsWith('duehour:') && v.includes(email));
const alerts = (e) => [...e._kv.keys()].filter(k => /alert|once/i.test(k));

section('First dead letter: acknowledged only once the second chance is booked');
{
  const e = environment(); const m = msg('a@x.com');
  await W._autoQueueDead({ messages: [m] }, e);
  ok(m.acked && !m.retried && booked(e, 'a@x.com') && e._kv.has('autodead:a@x.com'), 'healthy store: booked, marked, acknowledged', { acked: m.acked, booked: booked(e, 'a@x.com') });

  const f = environment(); f.failPut = (k) => k.startsWith('duehour:');
  const m2 = msg('b@x.com');
  await W._autoQueueDead({ messages: [m2] }, f);
  ok(!m2.acked && m2.retried === 1, 'booking fails: NOT acknowledged - given back to be tried again', { acked: m2.acked, retried: m2.retried });
  ok(!f._kv.has('autodead:b@x.com'), 'and no "had its chance" mark, so the retry is a second chance again, not a quarantine', [...f._kv.keys()]);
  ok(audits.some(a => a.event === 'auto_rebook_not_stored'), 'the log says the rebooking was not stored');
  /* The store comes back; the same message is handled again. */
  f.failPut = () => false;
  await W._autoQueueDead({ messages: [m2] }, f);
  ok(m2.acked && booked(f, 'b@x.com') && !(await W._autoQuarantined(f, 'b@x.com')), 'on the retry it is booked once and not quarantined', { acked: m2.acked });
}

section('Second dead letter: quarantine counts only when a mark is stored');
{
  const both = environment();
  both._kv.set('autodead:c@x.com', '1');
  both.failPut = (k) => k.startsWith('autoquar:'); both.failCounter = (n) => n.startsWith('autoquar:');
  const m = msg('c@x.com');
  await W._autoQueueDead({ messages: [m] }, both);
  ok(!m.acked && m.retried === 1, 'both marks fail: NOT acknowledged, given back', { acked: m.acked, retried: m.retried });
  ok(audits.some(a => a.event === 'auto_quarantine_not_stored') && !audits.some(a => a.event === 'auto_quarantined' && /c@x/.test(JSON.stringify(a))), 'the log says it is not held, and never says quarantined');

  const one = environment();
  one._kv.set('autodead:d@x.com', '1');
  one.failCounter = (n) => n.startsWith('autoquar:');
  const m2 = msg('d@x.com');
  await W._autoQueueDead({ messages: [m2] }, one);
  ok(m2.acked && await W._autoQuarantined(one, 'd@x.com') === true, 'one mark stored (KV): held, and acknowledged', { acked: m2.acked });

  const other = environment();
  other._kv.set('autodead:e@x.com', '1');
  other.failPut = (k) => k.startsWith('autoquar:');
  const m3 = msg('e@x.com');
  await W._autoQueueDead({ messages: [m3] }, other);
  ok(m3.acked && await W._autoQuarantined(other, 'e@x.com') === true, 'the other mark stored (the object): held, and acknowledged', { acked: m3.acked });
}

section('Not knowing which dead letter this is decides nothing');
{
  const e = environment(); e.failGet = (k) => k.startsWith('autodead:');
  const m = msg('f@x.com');
  await W._autoQueueDead({ messages: [m] }, e);
  ok(!m.acked && m.retried === 1 && !booked(e, 'f@x.com'), 'an unreadable history: neither booked nor held, given back', { acked: m.acked, booked: booked(e, 'f@x.com') });
}

console.log = real;
if (report('a-dead-letter-is-kept-until-its-outcome-is-stored') > 0) process.exitCode = 1;
done();
