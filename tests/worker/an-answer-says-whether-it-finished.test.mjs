/* AN ANSWER SAYS WHETHER IT FINISHED (Build 20 audit L20-04..L20-07, Nov 30).

   Four things an outside audit reproduced with the real functions and
   controlled streams, each checked here the same way - the real meterStream,
   resumeAnswer, aiStop and _stopAwareStream, the real counter object
   (serialized per name), and a store that can be told to read stale:
     - L20-04: a stream that ends without the provider's end of message is
       recovered as complete:false, and the app says it was cut off;
     - L20-05: an answer longer than the recovery buffer comes back marked
       truncated, with its real length, never as the whole answer;
     - L20-06: a Stop recorded while every KV read is stale still stops the
       model - the flag is in the counter object;
     - L20-07: a stream that dies after message_start is charged for the text
       that streamed, not for its input alone. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'finished.' + process.pid + '.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + `
export { meterStream, resumeAnswer, aiStop, _stopAwareStream, RESUME_MAX_CHARS };
export function __setRequireUser(fn){ requireUser = fn; }
`);
const W = await import(harness + '?t=' + Date.now());
const log = console.log; console.log = (...a) => { if (!/^AUDIT|"event"/.test(String(a[0]))) log(...a); };
const EM = 'reader@example.com';
W.__setRequireUser(async () => ({ email: EM, plan: 'pro' }));

function fixture() {
  const f = { live: new Map(), objects: new Map(), queues: new Map(), staleStop: false, effects: [] };
  f.env = { JWT_SECRET: 'x'.repeat(48), APP_URL: 'https://amv.test' };
  f.env.AMV_KV = {
    async get(k) { if (f.staleStop && String(k).startsWith('aistop:')) return null; return f.live.has(k) ? f.live.get(k) : null; },
    async put(k, v) { f.live.set(k, String(v)); }, async delete(k) { f.live.delete(k); },
    async list({ prefix = '' } = {}) { return { keys: [...f.live.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; },
  };
  f.env.AMV_COUNTER = { idFromName: n => n, get: n => ({ fetch: async (u, init) => {
    try { const b = JSON.parse(init.body); if (b.op === 'incr' || b.op === 'reserve') f.effects.push({ name: n, op: b.op, amount: b.amount }); } catch (e) {}
    const run = async () => {
      if (!f.objects.has(n)) { const store = new Map(); f.objects.set(n, new W.AMVCounter({ storage: {
        async get(k) { return structuredClone(store.get(k)); }, async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) store.set(a, b); } else store.set(k, structuredClone(v)); },
        async delete(k) { store.delete(k); }, async deleteAll() { store.clear(); }, async setAlarm() {}, async getAlarm() { return null; }, async deleteAlarm() {},
        async list() { return new Map(store); } } }, {})); }
      return f.objects.get(n).fetch(new Request('https://counter.invalid', init));
    };
    const prev = f.queues.get(n) || Promise.resolve(); const p = prev.then(run, run); f.queues.set(n, p.catch(() => {})); return p;
  } }) };
  return f;
}
const enc = new TextEncoder();
const wire = (evs) => new ReadableStream({ start(c) { for (const ev of evs) c.enqueue(enc.encode('data: ' + JSON.stringify(ev) + '\n\n')); c.close(); } });
const START = { type: 'message_start', message: { usage: { input_tokens: 100, output_tokens: 0 } } };
const ENG = { key: 'amv-core', inCost: 1, outCost: 5, maxOut: 4000 };
const meter = (f, evs, reqId) => W.meterStream(wire(evs), ENG, { dName: 'day:' + reqId, mName: 'month:' + reqId, gName: 'g:' + reqId, costName: 'cost:' + reqId,
  user: { email: EM, plan: 'pro' }, env: f.env, limits: {}, reqMessages: [{ role: 'user', content: 'hello' }], reqId });
const resume = async (f, id) => (await W.resumeAnswer(new Request('https://api.amv.test/v1/resume?id=' + id), f.env)).json();

section('An answer whose stream died says so (L20-04)');
{
  const f = fixture();
  const text = 'unfinished answer '.repeat(25);
  await meter(f, [START, { type: 'content_block_delta', delta: { type: 'text_delta', text } }], 'partial01');
  const r = await resume(f, 'partial01');
  ok(r.ok === true && r.text === text, 'what was written is recovered', r.text && r.text.length);
  ok(r.complete === false, 'and marked as not finished', r);
  const whole = 'finished answer '.repeat(25);
  const g = fixture();
  await meter(g, [START, { type: 'content_block_delta', delta: { type: 'text_delta', text: whole } }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 90 } }, { type: 'message_stop' }], 'whole001');
  const w = await resume(g, 'whole001');
  ok(w.complete === true && w.truncated === false, 'a finished one is marked finished', w);
  const ui = readFileSync(join(ROOT, 'src/app/05-ui-blocks.js'), 'utf8');
  ok(/d\.complete === false \? T\('This answer was cut off before it finished\./.test(ui) && /d\.truncated \? T\('Only the first part/.test(ui),
     'and the app tells the person, rather than showing a part as the whole');
}

section('A long answer is marked truncated, with its real length (L20-05)');
{
  const f = fixture();
  const text = 'x'.repeat(W.RESUME_MAX_CHARS + 5000) + 'END-OF-RESPONSE';
  await meter(f, [START, { type: 'content_block_delta', delta: { type: 'text_delta', text } }, { type: 'message_stop' }], 'length01');
  const r = await resume(f, 'length01');
  ok(r.text.length === W.RESUME_MAX_CHARS && r.truncated === true, 'the kept part is said to be a part', { kept: r.text.length, truncated: r.truncated });
  ok(r.chars === text.length, 'with how long the answer really was', { chars: r.chars, real: text.length });
}

section('A Stop is seen even when every KV read is stale (L20-06)');
{
  const f = fixture(); f.staleStop = true;
  let srcCtl, cancelled = false;
  const source = new ReadableStream({ start(c) { srcCtl = c; }, cancel() { cancelled = true; } });
  const parked = [];
  const ch = W._stopAwareStream(source, f.env, EM, 'stop1234', { waitUntil: p => parked.push(p) });
  const rd = ch.toMeter.getReader(); (async () => { for (;;) { const x = await rd.read(); if (x.done) return; } })();
  const reply = await (await W.aiStop(new Request('https://api.amv.test/v1/stop', { method: 'POST', body: JSON.stringify({ id: 'stop1234' }) }), f.env)).json();
  ok(reply.ok === true && reply.recorded === 'strong', 'the Stop is recorded where it is read back', reply);
  await ch.toClient.cancel();
  ok(ch.stopped() === true && cancelled === true, 'and the model is cancelled although KV read nothing', { stopped: ch.stopped(), cancelled });
  try { srcCtl.close(); } catch (e) {}
  await Promise.all(parked);
  const g = fixture(); g.staleStop = true;
  let gCancelled = false;
  const src2 = new ReadableStream({ start() {}, cancel() { gCancelled = true; } });
  const ch2 = W._stopAwareStream(src2, g.env, EM, 'drop1234', { waitUntil() {} });
  await ch2.toClient.cancel();
  ok(ch2.stopped() === false && gCancelled === false, 'a dropped connection with no Stop still runs to the end, to be recovered', { stopped: ch2.stopped() });
}

section('A stream that died is charged for what streamed (L20-07)');
{
  const f = fixture();
  await meter(f, [START, { type: 'content_block_delta', delta: { type: 'text_delta', text: 'A'.repeat(4000) } }], 'meter001');
  const day = f.effects.filter(e => e.name === 'day:meter001').reduce((n, e) => n + (e.amount || 0), 0);
  ok(day >= 100 + 1000, 'input and the 1,000 tokens 4,000 characters are, not input alone', day);
  const g = fixture();
  await meter(g, [START, { type: 'content_block_delta', delta: { type: 'text_delta', text: 'A'.repeat(4000) } }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 1000 } }, { type: 'message_stop' }], 'meter002');
  const day2 = g.effects.filter(e => e.name === 'day:meter002').reduce((n, e) => n + (e.amount || 0), 0);
  ok(day2 === 1100, 'a finished stream is charged exactly what the provider reported', day2);
}

report();
done();
