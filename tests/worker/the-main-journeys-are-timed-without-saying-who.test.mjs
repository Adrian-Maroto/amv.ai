/* THE MAIN JOURNEYS ARE TIMED WITHOUT SAYING WHO (Build 26 audit A222).
   Which of five journeys, whether it worked, and which of fourteen lengths of
   time it took - and nothing else reaches the store, whatever is sent with it.
   Driven through the Worker with its real counter object, and read back the way
   the owner's console reads it. (That the page sends nothing without consent is
   in e2e journeys-are-timed-only-with-consent.) */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'journeys.' + process.pid + '.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { _journeyReport, monthKey, issueTokens };\n');
const W = await import(harness + '?t=' + Date.now());
/* The suite's clock starts five seconds into a minute: the limit is per minute. */
{ const real = Date.now.bind(Date), t0 = real(), shift = Math.floor(t0 / 60000) * 60000 + 5000 - t0; Date.now = () => real() + shift; }

const store = new Map(), objs = new Map(); let down = false;
const obj = (n) => { if (!objs.has(n)) { const st = new Map(); const o = new W.AMVCounter({ storage: { async get(k) { return structuredClone(st.get(k)); }, async put(k, v) { st.set(k, structuredClone(v)); }, async delete(k) { return st.delete(k); },
  async list({ prefix } = {}) { return new Map([...st].filter(([k]) => !prefix || k.startsWith(prefix))); }, async setAlarm() {}, async getAlarm() { return null; }, async deleteAlarm() {}, async deleteAll() { st.clear(); } }, blockConcurrencyWhile: async (f) => f() }, {}); o._st = st; objs.set(n, o); } return objs.get(n); };
const env = { JWT_SECRET: 'a-long-random-secret-at-least-32-chars-xx', ADMIN_TOKEN: 'a', APP_URL: 'https://amv.test', ALLOWED_ORIGIN: 'https://amv.test',
  AMV_KV: { async get(k) { return store.has(k) ? store.get(k) : null; }, async put(k, v) { store.set(k, v); }, async delete(k) { store.delete(k); }, async list({ prefix } = {}) { return { keys: [...store.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
  AMV_COUNTER: { idFromName: n => n, get: n => ({ fetch: (u, init) => { if (down && String(n).startsWith('journey:')) throw new Error('down'); return obj(n).fetch(new Request(u, init)); } }) } };
const ctx = { waitUntil() {}, passThroughOnException() {} };
let ip = 1;
const send = async (body, h, from) => { const r = await W.default.fetch(new Request('https://api.amv.test/v1/journey', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://amv.test', 'CF-Connecting-IP': from || '81.2.69.' + (ip++ % 250), ...(h || {}) },
  body: typeof body === 'string' ? body : JSON.stringify(body) }), env, ctx); return { status: r.status, d: await r.json().catch(() => ({})) }; };
const month = W.monthKey(), held = () => { const o = objs.get('journey:' + month); return o ? (o._st.get('t') || { counts: {} }).counts : {}; };

section('A journey is counted as a journey, an outcome and a length of time');
{
  const r = await send({ j: 'output', end: 'ok', ms: 1400 });
  ok(r.status === 200 && r.d.counted === true && JSON.stringify(held()) === '{"output:ok:3":1}', 'one count, under two seconds', held());
}

section('Whoever sends it, nothing about them is kept with it');
{
  const { token } = await W.issueTokens(env, 'ana@example.com', 'Ana');
  await send({ j: 'handoff', end: 'fail', ms: 9000 }, { Authorization: 'Bearer ' + token, 'User-Agent': 'AnasPhone/1.0', Referer: 'https://amv.test/#/crew' }, '203.0.113.77');
  const all = JSON.stringify([...objs.get('journey:' + month)._st]) + JSON.stringify([...store].filter(([k]) => /journey/.test(k)));
  ok(held()['handoff:fail:7'] === 1 && !/ana|203\.0\.113|AnasPhone|crew/i.test(all), 'no account, address, device or page beside the count', all);
}

section('Anything that is not exactly that is refused');
for (const [why, body] of Object.entries({ 'another journey': { j: 'reading', end: 'ok', ms: 5 }, 'another ending': { j: 'output', end: 'maybe', ms: 5 }, 'no time': { j: 'output', end: 'ok' }, 'a time before zero': { j: 'output', end: 'ok', ms: -4 },
  'more than a day': { j: 'output', end: 'ok', ms: 9e7 }, 'something extra with it': { j: 'output', end: 'ok', ms: 5, email: 'ana@example.com' }, 'a name every object has': { j: 'constructor', end: 'ok', ms: 5 }, 'not JSON': 'hello', 'too long': '{"j":"output","end":"ok","ms":5' + ' '.repeat(300) + '}' })) {
  const before = JSON.stringify(held()), r = await send(body);
  ok(r.status === 400 && JSON.stringify(held()) === before, why + ': refused, nothing counted', r);
}

section('One caller cannot fill the figures');
{
  let n = 0; for (let i = 0; i < 80; i++) if ((await send({ j: 'connect', end: 'ok', ms: 100 }, null, '198.51.100.9')).d.counted) n++;
  ok(n === 60, 'sixty a minute from one address are counted, the rest are not', n);
}

section('What the owner reads');
{
  objs.delete('journey:' + month);
  for (let i = 0; i < 9; i++) await send({ j: 'checkout', end: 'ok', ms: 40000 }); await send({ j: 'checkout', end: 'ok', ms: 2000000 }); for (let i = 0; i < 10; i++) await send({ j: 'checkout', end: 'fail', ms: 10 });
  const r = await W._journeyReport(env, month), c = r.find(x => x.id === 'checkout');
  ok(c.n === 20 && c.finishedPct === 50 && c.p50 === 60000 && c.p90 === 60000, 'twenty started, half finished; half of those, and nine in ten, in under a minute', c);
  await send({ j: 'checkout', end: 'ok', ms: 2000000 });
  ok((await W._journeyReport(env, month)).find(x => x.id === 'checkout').p90 === 'over 900000', 'past the longest length it says over, not a made-up number');
  const none = r.find(x => x.id === 'restore');
  ok(none.n === 0 && none.p50 === null && none.finishedPct === null, 'one nobody did has no figure, not a zero', none);
  down = true; const bad = await W._journeyReport(env, month).catch(() => null); down = false;
  ok(bad === null, 'and a counter that cannot be read is not "nobody did it"', bad);
}

if (report('the-main-journeys-are-timed-without-saying-who') > 0) process.exitCode = 1;
done();
