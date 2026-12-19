/* A CONNECTION IS OFFERED ONLY ONCE TESTED (Build 26 audit A001, A009, A040).

   Configured credentials prove an app is registered with a provider; they do
   not prove the sign-in returns, the right account comes back and its first
   read works. So Connections offers a record only when it is configured AND
   the deployment lists its id in CONNECT_VERIFIED - and the server checks the
   same register again where a grant begins, so a page that drew a stale list,
   or a crafted request, starts nothing.
     - nothing listed: publicConfig offers nothing, and no grant starts;
     - listed but not configured: still nothing;
     - listed and configured: offered, with its product, permissions, the read
       that proves it and the host where the person signs in;
     - a wildcard, an unknown id or a malformed one is never an offer;
     - an app's own connector is held to the same list (r:<slug>). */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { authObjectOp, withAuthOnly } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'offered.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { issueTokens, CONN_PROVIDERS, connOffered };\n');
const W = await import(harness + '?t=' + Date.now());

const ctx = { waitUntil() {}, passThroughOnException() {} };
const GOOGLE = { GOOGLE_CLIENT_ID: 'gid', GOOGLE_CLIENT_SECRET: 'gsec' };
function mkEnv(extra) {
  const m = new Map();
  return Object.assign({
    AMV_KV: { async get(k) { return m.has(k) ? m.get(k) : null; }, async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); },
      async list({ prefix } = {}) { return { keys: [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
    AMV_COUNTER: withAuthOnly({ idFromName: (n) => n, get: (n) => ({ async fetch(_u, init) {
      const b = JSON.parse((init && init.body) || '{}'); const a = authObjectOp(n, b); if (a) return a;
      return new Response(JSON.stringify({ allowed: true, value: 0 })); } }) }),
    JWT_SECRET: 'j'.repeat(40), ADMIN_TOKEN: 'a', APP_URL: 'https://amv.test',
    CONNECT_KEY: 'the-secret-this-deployment-seals-connections-with',
  }, extra || {});
}
const call = async (env, method, path, body, t) => {
  const r = await W.default.fetch(new Request('https://api.amv.test' + path, { method,
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '45.45.45.' + (1 + (Date.now() % 200)), ...(t ? { Authorization: 'Bearer ' + t } : {}) },
    body: method === 'GET' ? undefined : JSON.stringify(body || {}) }), env, ctx);
  let d = {}; try { d = await r.json(); } catch (e) {} return { status: r.status, d };
};
const cfg = async (env) => (await call(env, 'GET', '/v1/public-config')).d;
const tok = async (env) => (await W.issueTokens(env, 'sam@example.com', 'sam')).token;
const start = async (env) => call(env, 'POST', '/v1/connect/start', { provider: 'google', scopes: ['mail.read'], redirect: 'https://amv.test/' }, await tok(env));
globalThis.fetch = async () => new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });

section('Nothing tested here: nothing offered, nothing starts');
{
  const env = mkEnv(GOOGLE);
  const c = await cfg(env);
  ok(c.ok && c.connect === undefined, 'the public config offers no connection', c.connect);
  const s = await start(env);
  ok(s.status === 403 && s.d.code === 'not_offered' && !s.d.url, 'and a Google grant is refused where it begins, with nothing to sign in at', s);
  ok(/not offered on this deployment yet/.test(s.d.message || ''), 'saying why in a sentence', s.d.message);
}

section('Listed but not configured: still nothing');
{
  const env = mkEnv({ CONNECT_VERIFIED: 'gmail' });
  const c = await cfg(env);
  ok(c.connect === undefined, 'a tested id whose provider has no credentials here is not offered', c.connect);
}

section('Listed and configured: offered, with what its panel says');
{
  const env = mkEnv(Object.assign({ CONNECT_VERIFIED: 'gmail@2026-12-20, google-calendar' }, GOOGLE));
  const c = await cfg(env);
  const g = (c.connect || []).find(r => r.id === 'gmail');
  ok((c.connect || []).map(r => r.id).join() === 'gmail,google-calendar', 'exactly the two tested ids are offered', c.connect);
  ok(g && g.provider === 'google' && g.product === 'Gmail' && g.grants.join() === 'mail.read' && g.consent === 'accounts.google.com' && g.tested === '2026-12-20',
     'each with its provider, product, permission, the host where the person signs in, and its test date', g);
  ok(g && g.aliases.indexOf('google mail') >= 0 && g.operation, 'and the names people search for it by, and the read that proves it', g);
  const s = await start(env);
  ok(s.status === 200 && /^https:\/\/accounts\.google\.com\//.test(s.d.url || ''), 'and a grant now starts, at Google', s.status);
}

section('A wildcard, an unknown id or a malformed one is never an offer');
{
  const env = mkEnv(Object.assign({ CONNECT_VERIFIED: '*, nosuchapp, GMAIL, gmail@yesterday, ../gmail' }, GOOGLE));
  const c = await cfg(env);
  ok(c.connect === undefined, 'none of them offers anything', c.connect);
  const s = await start(env);
  ok(s.status === 403 && s.d.code === 'not_offered', 'and no grant starts', s.status);
}

section('An app’s own connector is held to the same list');
{
  const env = mkEnv({ CONNECT_VERIFIED: 'gmail' });
  const t = await tok(env);
  const r = await call(env, 'POST', '/v1/remote/start', { app: 'notion', redirect: 'https://amv.test/' }, t);
  ok(r.status === 403 && r.d.code === 'not_offered', 'Notion’s connector is refused when r:notion is not listed', r);
  const env2 = mkEnv({ CONNECT_VERIFIED: 'r:notion' });
  const c = await cfg(env2);
  const n = (c.connect || []).find(x => x.id === 'r:notion');
  ok(n && n.product === 'Notion' && n.consent === 'mcp.notion.com', 'and offered when it is, naming Notion’s own address', n);
}

if (report('a-connection-is-offered-only-once-tested') > 0) process.exitCode = 1;
done();
