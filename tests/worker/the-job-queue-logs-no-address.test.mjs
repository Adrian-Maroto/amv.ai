/* THE JOB QUEUE LOGS NO ADDRESS (Build 21 audit AMV21-04).

   A queued Crew run that ran or failed wrote `{ email, ... }` to console.log
   as it was - Workers Logs, persistent, full sampling. It goes through the
   scrubbed audit logger now: a stable pseudonym, the counts, nothing else.

   Driven through the real queue consumer; only the account's run itself is
   replaced, so success, refusal (quarantine) and failure can be chosen. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'queue-log.' + process.pid + '.harness.mjs');
let src = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');
const head = 'async function _autoRunAccount(env, email, rec, now, deadline){';
if (!src.includes(head)) throw new Error('the run function moved - update this harness');
src = src.replace(head, head + ' if (globalThis.__run) return globalThis.__run(email);');
writeFileSync(harness, src + '\nexport { _autoQueueConsume };\n');
globalThis.fetch = async () => { throw new Error('the network is not used here'); };
const W = await import(harness + '?t=' + Date.now());

const lines = [];
const real = console.log;
console.log = (...a) => { lines.push(a.map(String).join(' ')); };
const errReal = console.error; console.error = (...a) => { lines.push(a.map(String).join(' ')); };

function environment() {
  const kv = new Map(), objs = new Map();
  return {
    JWT_SECRET: 'local-audit-only-'.repeat(4), AUDIT_ID_KEY: 'k'.repeat(32),
    AMV_KV: { async get(k, o) { const v = kv.has(k) ? kv.get(k) : null; return (o === 'json' || (o && o.type === 'json')) && v !== null ? JSON.parse(v) : v; },
      async put(k, v) { kv.set(k, String(v)); }, async delete(k) { kv.delete(k); },
      async list({ prefix = '' } = {}) { return { keys: [...kv.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
    AMV_COUNTER: { idFromName: n => n, get: n => ({ async fetch(u, init) {
      if (!objs.has(n)) { const st = new Map(); objs.set(n, new W.AMVCounter({ storage: { async get(k) { return st.get(k); }, async put(k, v) { st.set(k, v); }, async delete(k) { st.delete(k); }, async deleteAll() { st.clear(); }, async setAlarm() {}, async deleteAlarm() {} } }, {})); }
      return objs.get(n).fetch(new Request(u, init));
    } }) },
    _kv: kv,
  };
}
const ADDR = 'ana.lopez@example.com';
async function consume(run) {
  const e = environment();
  e._kv.set('auto:' + ADDR, JSON.stringify({ items: [{ id: 'j1', on: true }] }));
  globalThis.__run = run;
  const msg = { body: { email: ADDR }, attempts: 1, acked: false, retried: false, ack() { this.acked = true; }, retry() { this.retried = true; } };
  const from = lines.length;
  await W._autoQueueConsume({ messages: [msg] }, e);
  await new Promise(r => setTimeout(r, 30));
  return { msg, out: lines.slice(from).join('\n') };
}
const pid = (s) => (s.match(/u_[0-9a-f]{16}/) || [])[0];

section('A run that ran, one that was refused, and one that failed');
const okRun = await consume(async () => ({ scanned: 3, ran: 2, failed: 0 }));
const refused = await consume(async () => ({ scanned: 0, ran: 0, failed: 1, quarantined: true }));
const failed = await consume(async () => { throw new Error('provider said no for ' + ADDR); });

for (const [name, r] of [['ran', okRun], ['refused', refused], ['failed', failed]]) {
  ok(r.out.length > 0, name + ': something was logged', r.out.slice(0, 200));
  ok(!/@/.test(r.out), name + ': and no address is in it, in any field or sentence', r.out.slice(0, 300));
}
ok(/"event":"auto_queue_ran"/.test(okRun.out) && /"ran":2/.test(okRun.out) && /"scanned":3/.test(okRun.out), 'the counts are there: scanned 3, ran 2', okRun.out.slice(0, 300));
ok(/"quarantined":true/.test(refused.out), 'a refused run says it was refused', refused.out.slice(0, 300));
ok(/auto_queue_run_failed/.test(failed.out) && failed.msg.retried, 'a failed run is logged and retried', failed.out.slice(0, 300));
const ids = [pid(okRun.out), pid(refused.out), pid(failed.out)];
ok(ids[0] && ids.every(x => x === ids[0]), 'the same person has the same pseudonym every time, so lines still join up', ids);

console.log = real; console.error = errReal;
if (report('the-job-queue-logs-no-address') > 0) process.exitCode = 1;
done();
