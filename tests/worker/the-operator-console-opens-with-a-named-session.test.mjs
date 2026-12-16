/* THE OPERATOR CONSOLE OPENS WITH A NAMED SESSION (Build 24 audit A72,
   owner-approved Dec 16).

   The console asked the owner to paste the Worker's ADMIN_TOKEN - one broad
   secret in a form, with no name on what was done with it. Now the owner
   signs in, confirms it is them, and gets a 30-minute session tied to their
   email; staff in STAFF_READ_EMAILS get one that can only read. Through the
   real Worker: who may start one, with what proof, what it may do, when it
   ends, and that the token still works as the break-glass. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'opsession.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { DB };\n');
const W = await import(harness + '?t=' + Date.now());

const m = new Map(), vals = new Map(), audits = [];
const env = {
  JWT_SECRET: 'j'.repeat(40), APP_URL: 'https://amv.test', ADMIN_TOKEN: 'a'.repeat(48), OWNER_EMAIL: 'owner@example.com', STAFF_READ_EMAILS: 'staff@example.com, nope',
  AMV_KV: { async get(k){ return m.has(k) ? m.get(k) : null; }, async put(k, v){ m.set(k, v); if (/^audit/.test(k)) audits.push(v); }, async delete(k){ m.delete(k); },
    async list({ prefix } = {}){ return { keys: [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
  AMV_COUNTER: withAuthOps({ idFromName: n => n, get: n => ({ async fetch(_u, init){
    const b = JSON.parse(init.body || '{}'); const cur = vals.get(n) || 0; const r = (o) => new Response(JSON.stringify(o));
    if (b.op === 'claim'){ if (vals.get(n)) return r({ claimed: false }); vals.set(n, 1); return r({ claimed: true, owner: n }); }
    if (b.op === 'release'){ vals.delete(n); return r({ ok: true }); }
    if (b.op === 'incr'){ vals.set(n, cur + Number(b.amount || 0)); return r({ value: vals.get(n) }); }
    if (b.op === 'get') return r({ value: cur });
    return r({ allowed: true, value: cur, count: 1 });
  } }) }),
};
const ctx = { waitUntil(){}, passThroughOnException(){} };
let ip = 1;
const call = async (path, body, tok, method) => {
  const r = await W.default.fetch(new Request('https://api.amv.test' + path, { method: method || 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.8.0.' + (ip++ % 200 + 1), ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
    ...(method === 'GET' ? {} : { body: JSON.stringify(body || {}) }) }), env, ctx);
  return { status: r.status, d: await r.json().catch(() => ({})) };
};
const PW = 'correct horse battery staple';
const user = async (email) => { await call('/auth/signup', { email, name: email.split('@')[0], password: PW }); return (await call('/auth/login', { email, password: PW })).d.token; };
const owner = await user('owner@example.com'), staff = await user('staff@example.com'), other = await user('mallory@example.com');

section('Who may open one, and with what proof');
{
  const none = await call('/v1/admin/session', {}, owner);
  ok(none.status === 403 && none.d.code === 'stepup_failed', 'the owner’s session alone is not enough', [none.status, none.d.code]);
  const wrong = await call('/v1/admin/session', { proof: { password: 'not the password at all' } }, owner);
  ok(wrong.status === 403 && !wrong.d.token, 'a wrong password opens nothing', wrong.status);
  const stranger = await call('/v1/admin/session', { proof: { password: PW } }, other);
  ok(stranger.status === 403 && stranger.d.code === 'not_operator' && !stranger.d.token, 'an account that is neither owner nor staff is refused, even with its own password', [stranger.status, stranger.d.code]);
  const anon = await call('/v1/admin/session', { proof: { password: PW } });
  ok(anon.status === 401, 'nobody signed in is refused', anon.status);
}

const os = (await call('/v1/admin/session', { proof: { password: PW } }, owner)).d;
const ss = (await call('/v1/admin/session', { proof: { password: PW } }, staff)).d;
section('The owner’s session');
{
  ok(/^amvop_/.test(os.token || '') && os.role === 'owner' && os.expiresAt - Date.now() <= 30 * 60e3 + 5e3 && os.expiresAt - Date.now() > 29 * 60e3, 'a 30-minute owner session', { role: os.role, mins: Math.round((os.expiresAt - Date.now()) / 60e3) });
  ok(![...m.values()].some(v => String(v).includes(os.token)), 'the session is stored only as a hash');
  const read = await call('/v1/admin/stats', null, os.token, 'GET');
  ok(read.status === 200, 'it reads the platform figures', read.status);
  const kill = await call('/v1/admin/kill', { on: false }, os.token);
  ok(kill.status !== 403, 'and may act (the kill switch answers, not refuses)', kill.status);
}
section('A staff session can only read');
{
  ok(ss.role === 'read', 'staff get a read-only session', ss.role);
  const read = await call('/v1/admin/stats', null, ss.token, 'GET');
  ok(read.status === 200, 'staff read the figures', read.status);
  for (const [path, body] of [['/v1/admin/kill', { on: true }], ['/admin/backup/export', {}], ['/v1/admin/switch', { id: 'x', on: true }]]) {
    const w = await call(path, body, ss.token);
    ok(w.status === 403 && w.d.code === 'admin_read_only', path + ' is refused: read-only', [w.status, w.d.code]);
  }
}
section('It ends, and the token still works');
{
  const anonEnd = await call('/v1/admin/session/end', {});
  ok(anonEnd.status === 403, 'ending needs a session that is still good: nobody else can call it', anonEnd.status);
  const end = await call('/v1/admin/session/end', {}, os.token);
  const after = await call('/v1/admin/stats', null, os.token, 'GET');
  ok(end.status === 200 && after.status === 403, 'ended, it opens nothing', after.status);
  const k = [...m.keys()].find(x => x.startsWith('adminsess:') && JSON.parse(m.get(x)).role === 'read');
  const rec = JSON.parse(m.get(k)); rec.exp = Date.now() - 1; m.set(k, JSON.stringify(rec));
  const old = await call('/v1/admin/stats', null, ss.token, 'GET');
  ok(old.status === 403 && old.d.code === 'admin_session_expired', 'past 30 minutes it says it has ended', [old.status, old.d.code]);
  const forged = await call('/v1/admin/stats', null, 'amvop_' + 'x'.repeat(43), 'GET');
  ok(forged.status === 403, 'a made-up session opens nothing', forged.status);
  const glass = await call('/v1/admin/stats', null, env.ADMIN_TOKEN, 'GET');
  ok(glass.status === 200, 'the ADMIN_TOKEN still opens it, as the break-glass', glass.status);
}
report();
done();
