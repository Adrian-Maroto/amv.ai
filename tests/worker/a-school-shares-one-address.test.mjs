/* A SCHOOL SHARES ONE ADDRESS (scale review, Nov 29 2026).

   The thousand-person load run (scripts/load-1000.mjs) found that the limits
   keyed on a network address were sized for one household: five sign-ups a
   minute and forty a day, thirty sign-ins a minute and six hundred a day,
   right or wrong. A school, an office or a phone carrier puts hundreds of
   people behind one address. Driven here through the real Worker and the real
   counter object (serialized per name, as the platform runs it):
     - without the verification switched on, sign-up from one address is as
       strict as before - the address is the only signal there is;
     - with it on, a school's morning of sign-ups gets through, and only
       verified ones;
     - a morning of RIGHT sign-ins from one address gets through;
     - WRONG passwords from one address are capped (100 an hour), across
       accounts, more tightly than attempts ever were - and that cap lets
       nobody in from there until the hour turns, a correct password included;
     - the per-account limit still holds on its own.
   And two counter fixes found by the same run:
     - a hundred requests arriving as the switchboard's answer runs out ask the
       one object once, not a hundred times;
     - releasing a lock while the counter object is bound writes nothing to KV. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'oneaddr.' + process.pid + '.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + `
export { _switchesStrong, _claimOnceDetail, _releaseClaim, LOGIN_FAILS_PER_ADDR, SIGNUP_PER_ADDR, _ipNet };
export function __resetSwitches(){ _swStrongAsked = 0; _swStrong = { at: 0, map: null }; _swStrongPending = null; }
`);
const W = await import(harness + '?t=' + Date.now());
const log = console.log; console.log = (...a) => { if (!/^AUDIT|"event"/.test(String(a[0]))) log(...a); };

const realNow = Date.now; let shift = 0; Date.now = () => realNow() + shift;

function fixture(extra = {}) {
  const f = { live: new Map(), objects: new Map(), queues: new Map(), kvWrites: [], doCalls: new Map() };
  f.env = Object.assign({ JWT_SECRET: 'x'.repeat(48), APP_URL: 'https://amv.test' }, extra);
  f.env.AMV_KV = {
    async get(k) { return f.live.has(k) ? f.live.get(k) : null; },
    async put(k, v) { f.kvWrites.push(k); f.live.set(k, String(v)); },
    async delete(k) { f.kvWrites.push('delete ' + k); f.live.delete(k); },
    async list({ prefix = '' } = {}) { return { keys: [...f.live.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; },
  };
  f.env.AMV_COUNTER = { idFromName: n => n, get: n => ({ fetch: async (u, init) => {
    f.doCalls.set(n, (f.doCalls.get(n) || 0) + 1);
    const run = async () => {
      if (!f.objects.has(n)) { const store = new Map(); f.objects.set(n, new W.AMVCounter({ storage: {
        async get(k) { return structuredClone(store.get(k)); }, async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) store.set(a, b); } else store.set(k, structuredClone(v)); },
        async delete(k) { store.delete(k); }, async deleteAll() { store.clear(); }, async setAlarm() {}, async getAlarm() { return null; }, async deleteAlarm() {},
        async list() { return new Map(store); } } }, {})); }
      return f.objects.get(n).fetch(new Request('https://counter.invalid', init));
    };
    const prev = f.queues.get(n) || Promise.resolve(); const pending = prev.then(run, run); f.queues.set(n, pending.catch(() => {}));
    return pending;
  } }) };
  return f;
}
let captchaOk = true;
globalThis.fetch = async (url) => {
  if (/challenges\.cloudflare\.com/.test(String(url))) return new Response(JSON.stringify({ success: captchaOk }), { status: 200 });
  return new Response('{}', { status: 200 });
};
const ctx = { waitUntil() {}, passThroughOnException() {} };
const SCHOOL = '203.0.113.7';
const call = async (f, path, body, ip = SCHOOL) => {
  const r = await W.default.fetch(new Request('https://api.amv.test' + path, { method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip }, body: JSON.stringify(body) }), f.env, ctx);
  let d = {}; try { d = await r.json(); } catch (e) {}
  return { status: r.status, d };
};
const signup = (f, i, extra = {}) => call(f, '/auth/signup', Object.assign({ email: 'student' + i + '@school.example', name: 'S' + i, password: 'a long pass phrase ' + i, captchaToken: 'tok' }, extra));
const login = (f, i, pw) => call(f, '/auth/login', { email: 'student' + i + '@school.example', password: pw || ('a long pass phrase ' + i), captchaToken: 'tok' });
const morning = async (n, spreadMs, fn) => { const base = shift, out = []; for (let i = 0; i < n; i++) { shift = base + Math.floor(i * spreadMs / n); out.push(await fn(i)); } shift = base + spreadMs + 1000; return out; };
const made = (rs) => rs.filter(r => r.status === 200 || r.status === 201).length;

section('Without the verification, one address makes no more accounts than before');
{
  const f = fixture();
  const rs = await morning(60, 3 * 3600e3, (i) => signup(f, i));
  ok(made(rs) === W.SIGNUP_PER_ADDR.unverified[1], 'forty a day, as before', made(rs));
  const last = rs[rs.length - 1];
  ok(last.status === 429 && last.d.code === 'daily_limit', 'and then a daily limit that says so', last);
}

section('Half switched on is not switched on');
{
  const f = fixture({ TURNSTILE_SECRET: 's' });
  const rs = await morning(60, 3 * 3600e3, (i) => signup(f, i));
  ok(made(rs) === W.SIGNUP_PER_ADDR.unverified[1], 'the secret alone lets nobody be verified, so the strict ceiling holds', made(rs));
}

section('With the verification on, a school\'s morning of sign-ups gets through');
let f1;
{
  f1 = fixture({ TURNSTILE_SECRET: 's', TURNSTILE_SITE_KEY: 'k' });
  captchaOk = true;
  const rs = await morning(300, 3 * 3600e3, (i) => signup(f1, i));
  ok(made(rs) === 300, 'three hundred students, one address, three hours: all of them', made(rs));
  captchaOk = false;
  const bot = await signup(f1, 9999);
  ok(bot.status === 400 && bot.d.code === 'captcha_required', 'and one that fails the verification is still refused', bot);
  captchaOk = true;
  shift += 60000 - (Date.now() % 60000) + 50;   // the start of a fresh minute
  /* A lecture hall at once (A65, owner-approved Dec 16): three hundred in
     one minute from one address all get through, and the minute ceiling is
     still there just past them. */
  const burst = []; for (let i = 0; i < W.SIGNUP_PER_ADDR.verified[0] + 5; i++) burst.push(await signup(f1, 5000 + i));
  ok(W.SIGNUP_PER_ADDR.verified[0] === 300 && made(burst) === 300 && burst[burst.length - 1].status === 429,
     'three hundred inside one minute all sign up, and the minute ceiling is still there after them', made(burst));
  ok(W.SIGNUP_PER_ADDR.verified[1] === 5000 && W.SIGNUP_PER_ADDR.unverified[0] === 5 && W.SIGNUP_PER_ADDR.unverified[1] === 40,
     'five thousand a day with the verification on; five and forty without it, unchanged', W.SIGNUP_PER_ADDR);
}

section('An IPv6 home or phone is one address, whichever address its device picks');
{
  const n = W._ipNet;
  const cases = [
    ['2001:db8:1:2::1', '2001:db8:1:2::/64'], ['2001:0db8:0001:0002:abcd:ef01:2345:6789', '2001:db8:1:2::/64'],
    ['2001:DB8:1:2:ffff::9', '2001:db8:1:2::/64'], ['2001:db8::1', '2001:db8:0:0::/64'], ['::1', '0:0:0:0::/64'],
    ['203.0.113.7', '203.0.113.7'], ['::ffff:203.0.113.7', '203.0.113.7'], ['not an address', 'not an address'], ['1:2:3:4:5:6:7:8:9', '1:2:3:4:5:6:7:8:9'],
  ];
  const wrong = cases.filter(([a, want]) => n(a) !== want).map(([a, want]) => [a, n(a), want]);
  ok(wrong.length === 0, 'every form of an IPv6 address reads as its /64; IPv4 is unchanged; anything else is used as given', wrong);
  const f = fixture();
  const rs = await morning(45, 3 * 3600e3, (i) => call(f, '/auth/signup', { email: 'v6-' + i + '@home.example', name: 'H' + i, password: 'a long pass phrase ' + i }, '2001:db8:aa:bb:' + (i + 1).toString(16) + '::' + (i * 7 + 3).toString(16)));
  ok(made(rs) === W.SIGNUP_PER_ADDR.unverified[1], 'a new device address inside the same /64 for every sign-up still meets the ceiling', made(rs));
  const next = await call(f, '/auth/signup', { email: 'v6-other@home.example', name: 'O', password: 'a long pass phrase other' }, '2001:db8:aa:cc::1');
  ok(next.status === 200 || next.status === 201, 'and the next network along is its own', next.status);
}

section('The next morning, all of them sign in within ten minutes');
{
  shift += 18 * 3600e3;
  const rs = await morning(300, 10 * 60e3, (i) => login(f1, i));
  ok(rs.filter(r => r.status === 200).length === 300, 'three hundred right passwords from one address, all signed in', rs.filter(r => r.status !== 200).slice(0, 2));
}

section('Wrong passwords from one address are capped, across accounts');
{
  shift += 2 * 3600e3;
  const cap = W.LOGIN_FAILS_PER_ADDR.perHour;
  const wrong = [];
  for (let i = 0; i < cap; i++) wrong.push(await login(f1, i % 290, 'not the password at all'));
  ok(wrong.every(r => r.status === 401), cap + ' wrong guesses, each told only that it is wrong', wrong.filter(r => r.status !== 401).slice(0, 2));
  const after = await login(f1, 295);
  ok(after.status === 429, 'after that, nobody signs in from that address this hour - a right password included', after);
  ok(cap * 24 > W.LOGIN_FAILS_PER_ADDR.perDay && W.LOGIN_FAILS_PER_ADDR.perDay <= 300,
     'and the day allows fewer wrong guesses (300) than the 600 attempts of any kind it replaced', W.LOGIN_FAILS_PER_ADDR);
  shift += 3600e3;
  const nextHour = await login(f1, 296);
  ok(nextHour.status === 200, 'the next hour, the school signs in again', nextHour);
  const elsewhere = await call(f1, '/auth/login', { email: 'student297@school.example', password: 'a long pass phrase 297', captchaToken: 'tok' }, '198.51.100.20');
  ok(elsewhere.status === 200, 'and an address that guessed nothing was never affected', elsewhere);
}

section('The per-account limit still holds on its own');
{
  shift += 2 * 3600e3;
  let last = null;
  for (let k = 0; k < 9; k++) last = await call(f1, '/auth/login', { email: 'student1@school.example', password: 'wrong ' + k, captchaToken: 'tok' }, '198.51.100.30');
  ok(last.status === 429, 'eight wrong for one account from one address still locks that pair', last);
}

section('The switchboard is asked once, however many requests arrive as its answer expires');
{
  const f = fixture();
  W.__resetSwitches();
  const all = await Promise.all(Array.from({ length: 100 }, () => W._switchesStrong(f.env)));
  ok((f.doCalls.get('switchboard') || 0) === 1, 'a hundred at once: one call', f.doCalls.get('switchboard'));
  ok(all.every(m => m === all[0]), 'and every one of them got the same answer', null);
  shift += 6000;
  await W._switchesStrong(f.env);
  ok(f.doCalls.get('switchboard') === 2, 'after the hold runs out, the next request asks again', f.doCalls.get('switchboard'));
  /* A failure reaches everybody who was waiting, and is not remembered. */
  W.__resetSwitches();
  const broken = { idFromName: n => n, get: () => ({ fetch: async () => { throw new Error('object down'); } }) };
  const g = Object.assign({}, f.env, { AMV_COUNTER: broken });
  const outs = await Promise.allSettled(Array.from({ length: 5 }, () => W._switchesStrong(g)));
  ok(outs.every(o => o.status === 'rejected'), 'an object that cannot answer fails every waiting request, as it would have each alone', outs.map(o => o.status));
  await W._switchesStrong(f.env);
  ok(f.doCalls.get('switchboard') === 3, 'and the next request asks again rather than inheriting the failure', f.doCalls.get('switchboard'));
}

section('Releasing a lock while the object is bound writes nothing to KV');
{
  const f = fixture();
  const lk = await W._claimOnceDetail(f.env, 'rmut:duehour', '2026-11-29T09:3', 15);
  ok(lk.claimed === true, 'the lock is taken in the object', lk);
  const before = f.kvWrites.length;
  await W._releaseClaim(f.env, 'rmut:duehour', '2026-11-29T09:3', lk.owner);
  ok(f.kvWrites.length === before, 'and given back there, with no KV delete', f.kvWrites.slice(before));
  const again = await W._claimOnceDetail(f.env, 'rmut:duehour', '2026-11-29T09:3', 15);
  ok(again.claimed === true, 'so the next writer can take it straight away', again);
  /* Without the object, the KV claim is still cleaned up. */
  const g = fixture(); delete g.env.AMV_COUNTER;
  await W._claimOnceDetail(g.env, 'rmut:x', 'y', 15);
  await W._releaseClaim(g.env, 'rmut:x', 'y');
  ok(!g.live.has('rmut:x:y'), 'and with no object bound, the KV claim it fell back to is deleted', [...g.live.keys()]);
}

Date.now = realNow;
report();
done();
