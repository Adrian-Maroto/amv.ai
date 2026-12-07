/* QUEUED WORK SURVIVES A KEY ROTATION (Build 21 audit AMV21-11).

   A queue message names its account by a sealed reference. The key was
   derived from JWT_SECRET alone and the message did not say which key sealed
   it, so rotating the secret turned every message already on the queue into
   an empty identity, acknowledged without a word.

   Driven through the real consumer: a message sealed before the rotation
   reaches the same account once while the previous value is kept; a message
   no key opens is reported to the operator, never dropped silently. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'queue-rotate.' + process.pid + '.harness.mjs');
let src = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');
const head = 'async function _autoRunAccount(env, email, rec, now, deadline){';
if (!src.includes(head)) throw new Error('the run function moved - update this harness');
src = src.replace(head, head + ' if (globalThis.__run) return globalThis.__run(email);');
writeFileSync(harness, src + '\nexport { _autoQueueConsume, _qSeal, _qOpen, DB };\n');
globalThis.fetch = async () => { throw new Error('the network is not used here'); };
const W = await import(harness + '?t=' + Date.now());
const logs = [];
console.log = (...a) => logs.push(a.map(String).join(' '));
console.error = (...a) => logs.push(a.map(String).join(' '));

const OLD = 'old-signing-secret-'.repeat(3), NEW = 'new-signing-secret-'.repeat(3);
const kv = new Map();
const base = {
  AUDIT_ID_KEY: 'k'.repeat(32),
  AMV_KV: { async get(k, o) { const v = kv.has(k) ? kv.get(k) : null; return (o === 'json' || (o && o.type === 'json')) && v !== null ? JSON.parse(v) : v; },
    async put(k, v) { kv.set(k, String(v)); }, async delete(k) { kv.delete(k); },
    async list({ prefix = '' } = {}) { return { keys: [...kv.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
};
const ADDR = 'ana.lopez@example.com';
kv.set('auto:' + ADDR, JSON.stringify({ items: [{ id: 'j1', on: true }] }));
const runs = [];
globalThis.__run = async (email) => { runs.push(email); return { scanned: 1, ran: 1, failed: 0 }; };
const msgOf = (ref) => ({ id: 'm-' + Math.random(), body: { ref }, attempts: 1, acked: false, retried: false, ack() { this.acked = true; }, retry() { this.retried = true; } });
async function consume(env, ref) { const m = msgOf(ref); await W._autoQueueConsume({ messages: [m] }, env); await new Promise(r => setTimeout(r, 20)); return m; }
async function errorGroups(env) { const idx = await W.DB.get(env, 'errors', 'index'); return Object.values((idx && idx.groups) || {}).filter(g => /unreadable_ref/.test(g.where)); }

section('A message sealed before the sign-in secret rotated');
{
  const before = { ...base, JWT_SECRET: OLD };
  const ref = await W._qSeal(before, ADDR);
  ok(/^q2\.[0-9a-f]{8}\./.test(ref), 'names the key that sealed it', ref);
  const after = { ...base, JWT_SECRET: NEW, JWT_SECRET_PREV: OLD };
  runs.length = 0;
  const m = await consume(after, ref);
  ok(runs.length === 1 && runs[0] === ADDR && m.acked, 'still reaches the same account, once, while the previous value is kept', runs);
  const fresh = await W._qSeal(after, ADDR);
  ok(fresh.split('.')[1] !== ref.split('.')[1], 'and new messages are sealed with the new key', [fresh.split('.')[1], ref.split('.')[1]]);
  ok(await W._qOpen({ ...base, JWT_SECRET: NEW }, fresh) === ADDR, 'which opens once the previous value is removed');
}

section('The queue can have a key of its own, so rotating sign-in does not touch it');
{
  const env1 = { ...base, JWT_SECRET: OLD, AMV_QUEUE_KEY: 'queue-own-key-'.repeat(3) };
  const ref = await W._qSeal(env1, ADDR);
  const env2 = { ...base, JWT_SECRET: NEW, AMV_QUEUE_KEY: 'queue-own-key-'.repeat(3) };
  ok(await W._qOpen(env2, ref) === ADDR, 'a message opens after JWT_SECRET changed, with no previous value set');
}

section('A message no key opens is raised, not acknowledged as nobody');
{
  const ref = await W._qSeal({ ...base, JWT_SECRET: OLD }, ADDR);
  const env = { ...base, JWT_SECRET: NEW };
  runs.length = 0; logs.length = 0;
  const m = await consume(env, ref);
  ok(runs.length === 0, 'it runs nothing for anyone', runs);
  const groups = await errorGroups(env);
  ok(groups.length === 1 && groups[0].count === 1, 'the operator\'s error register holds it', groups.map(g => [g.where, g.count]));
  ok(groups.length && groups[0].samples[0].kid === ref.split('.')[1], 'naming which key sealed it', groups[0] && groups[0].samples[0]);
  ok(!JSON.stringify(groups).includes(ADDR) && !logs.join('\n').includes(ADDR), 'and no address anywhere');
  ok(m.acked, 'then it is acknowledged: retrying cannot help, a restored key can');
}

section('Older messages sealed the old way are still read');
{
  /* The q1 format: AES-GCM under SHA-256("amv-queue-ref\n" + secret), no key id. */
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode('amv-queue-ref\n' + OLD)), { name: 'AES-GCM' }, false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(ADDR)));
  const b64 = (u) => Buffer.from(u).toString('base64');
  const q1 = 'q1.' + b64(iv) + '.' + b64(ct);
  ok(await W._qOpen({ ...base, JWT_SECRET: NEW, JWT_SECRET_PREV: OLD }, q1) === ADDR, 'a q1 reference opens with the previous value');
  ok(await W._qOpen({ ...base, JWT_SECRET: OLD }, q1) === ADDR, 'and with the current one');
}

if (report('queued-work-survives-a-key-rotation') > 0) process.exitCode = 1;
done();
