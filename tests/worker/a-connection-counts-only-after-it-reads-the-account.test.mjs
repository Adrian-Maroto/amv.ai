/* A CONNECTION COUNTS ONLY AFTER IT READS THE ACCOUNT (Build 26 A035, A038).

   A connection was recorded - and shown as Connected - the moment the
   provider handed over a token. Now one harmless read is made with it first,
   using only what was granted, and the provider's answer names the account.
   A failed read keeps nothing and hands the token back; a Google token issued
   to a different app is refused; the label is plain text, and it is listed. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { authObjectOp } from '../lib/auth-object.mjs';
import { withAuthOnly } from '../lib/auth-object.mjs';
import { allIds } from '../lib/offer.mjs';
/* Every register id tested on this deployment (Build 26 audit A009): this suite
   is about what a connection does once it is offered. */
const VERIFIED = await allIds();

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
const src = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'reads-back.harness.mjs');
writeFileSync(harness, src + '\nexport { DB, issueTokens, connSeal, connOpen, CONN_PROVIDERS, CONN_KV, connUse, _connGranted, _CONN_PROBES };\n');
const W = await import(harness + '?t=' + Date.now());

const ME = 'alex@example.com';
const ctx = { waitUntil() {}, passThroughOnException() {} };
const SECRETS = {};
for (const k of Object.keys(W.CONN_PROVIDERS)) { const p = W.CONN_PROVIDERS[k]; SECRETS[p.idEnv] = k + '-id'; SECRETS[p.secretEnv] = k + '-secret'; }
function mkEnv() {
  const m = new Map(), claims = new Set();
  return Object.assign({
    AMV_KV: { _map: m, async get(k) { return m.has(k) ? m.get(k) : null; }, async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); },
      async list({ prefix } = {}) { return { keys: [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
    AMV_COUNTER: withAuthOnly({ idFromName: (n) => n, get: (n) => ({ async fetch(_u, init) {
      const b = JSON.parse((init && init.body) || '{}');
      const a = authObjectOp(n, b); if (a) return a;
      /* A claim is held once, as the real object holds it. */
      if (b.op === 'claim') { if (claims.has(n)) return new Response(JSON.stringify({ claimed: false })); claims.add(n); return new Response(JSON.stringify({ claimed: true, owner: n })); }
      if (b.op === 'release') { claims.delete(n); return new Response(JSON.stringify({ ok: true })); }
      return new Response(JSON.stringify({ allowed: true, value: 0 })); } }) }),
    JWT_SECRET: 'j'.repeat(40), ADMIN_TOKEN: 'a', APP_URL: 'https://amv.test',
    CONNECT_KEY: 'the-secret-this-deployment-seals-connections-with',
    CONNECT_VERIFIED: VERIFIED,
  }, SECRETS);
}
const call = async (env, path, body, t) => {
  const r = await W.default.fetch(new Request('https://api.amv.test' + path, { method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '44.44.44.44', ...(t ? { Authorization: 'Bearer ' + t } : {}) },
    body: JSON.stringify(body || {}) }), env, ctx);
  let d = {}; try { d = await r.json(); } catch (e) {} return { status: r.status, d };
};
const tok = async (env) => (await W.issueTokens(env, ME, 'alex')).token;

/* Every provider endpoint, answered here and recorded. */
let probe = () => null;
let sent = [], tokenReply = () => ({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600 });
globalThis.fetch = async (url, init) => {
  const u = String(url && url.url ? url.url : url);
  const h = Object.assign({}, (init && init.headers) || {});
  sent.push({ url: u, method: (init && init.method) || 'GET', headers: h, body: String((init && init.body) || '') });
  if (Object.values(W.CONN_PROVIDERS).some(p => p.token === u)) return new Response(JSON.stringify(tokenReply(u)), { status: 200, headers: { 'Content-Type': 'application/json' } });
  if (Object.values(W.CONN_PROVIDERS).some(p => p.revoke === u)) return new Response('{}', { status: 200 });
  const pr = probe(u, init || {});
  if (pr) return pr;
  return new Response(JSON.stringify({ ok: true, echo: u }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
const form = (b) => Object.fromEntries(new URLSearchParams(b));

async function connect(env, t, provider, scopes, reply, back) {
  if (reply) tokenReply = reply;
  const s = await call(env, '/v1/connect/start', { provider, scopes, redirect: 'https://amv.test/' }, t);
  const u = new URL(s.d.url);
  sent = [];
  const f = await call(env, '/v1/connect/finish', Object.assign({ code: 'code-1', state: u.searchParams.get('state') }, back || {}), t);
  const ex = sent.find(x => x.url === W.CONN_PROVIDERS[provider].token);
  tokenReply = () => ({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600 });
  return { u, f, ex };
}



const json = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json' } });
const G = 'https://www.googleapis.com/auth/';
const listed = async (env, t) => (await call(env, '/v1/connect/list', {}, t)).d;

section('A Google connection is read back, and named by its address');
{
  const env = mkEnv(); const t = await tok(env);
  let asked = null;
  probe = (u) => { if (u.startsWith('https://oauth2.googleapis.com/tokeninfo')) { asked = u; return json({ aud: 'google-id', email: 'alex@gmail.com', scope: G + 'gmail.readonly' }); } return null; };
  const { f } = await connect(env, t, 'google', ['mail.read'], () => ({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600, scope: G + 'gmail.readonly' }));
  ok(f.status === 200 && f.d.ok && f.d.account === 'alex@gmail.com', 'connected, as alex@gmail.com', f.d);
  ok(asked && /access_token=AT/.test(asked), 'the read used the token just granted', asked);
  const l = await listed(env, t);
  ok((l.items || []).some(i => i.provider === 'google' && i.account === 'alex@gmail.com'), 'and the list says which account it is', (l.items || []).map(i => i.account));
}

section('A Google token issued to somebody else’s app is refused, and nothing is kept');
{
  const env = mkEnv(); const t = await tok(env);
  probe = (u) => u.startsWith('https://oauth2.googleapis.com/tokeninfo') ? json({ aud: 'another-app', email: 'alex@gmail.com' }) : null;
  const { f } = await connect(env, t, 'google', ['mail.read'], () => ({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600, scope: G + 'gmail.readonly' }));
  ok(f.status === 400 && f.d.code === 'read_failed' && /different app/.test(f.d.message), 'refused, saying why', f.d);
  ok(sent.some(x => x.url === W.CONN_PROVIDERS.google.revoke), 'the token is handed back', sent.map(x => x.url));
  ok(!((await listed(env, t)).items || []).length, 'and no connection is listed', (await listed(env, t)).items);
}

section('A read the provider refuses means not connected, said in words');
{
  const env = mkEnv(); const t = await tok(env);
  probe = (u) => u === 'https://api.github.com/user' ? json({ message: 'Bad credentials' }, 401) : null;
  const { f } = await connect(env, t, 'github', ['repo.read'], () => ({ access_token: 'AT', scope: 'repo' }));
  ok(f.status === 400 && f.d.code === 'read_failed' && /could not read your GitHub account/.test(f.d.message), 'GitHub 401: not connected', f.d);
  ok(!((await listed(env, t)).items || []).length, 'nothing kept', 0);
}

section('Slack answers 200 with ok:false - that is a refusal too');
{
  const env = mkEnv(); const t = await tok(env);
  probe = (u) => u === 'https://slack.com/api/auth.test' ? json({ ok: false, error: 'invalid_auth' }) : null;
  const { f } = await connect(env, t, 'slack', ['slack.read'], () => ({ authed_user: { access_token: 'AT', scope: 'channels:read,channels:history,groups:read,groups:history,im:read,im:history,users:read,search:read' } }));
  ok(f.status === 400 && f.d.code === 'read_failed', 'not connected', f.d);
}

section('A read that succeeds names the account; a label is plain text');
{
  const env = mkEnv(); const t = await tok(env);
  let auth = '';
  probe = (u, init) => { if (u === 'https://api.github.com/user') { auth = (init.headers || {}).Authorization || ''; return json({ login: 'alex<b>dev</b>' }); } return null; };
  const { f } = await connect(env, t, 'github', ['repo.read'], () => ({ access_token: 'AT', scope: 'repo' }));
  ok(f.status === 200 && f.d.account === 'alexbdev/b', 'connected; angle brackets never reach the label', f.d.account);
  ok(auth === 'Bearer AT', 'the token went in the Authorization header, not the address', auth);
}

section('Microsoft: the read follows the grant');
{
  const env = mkEnv(); const t = await tok(env);
  let hit = '';
  probe = (u) => { if (u.startsWith('https://graph.microsoft.com/v1.0/me/calendar')) { hit = u; return json({ owner: { address: 'alex@outlook.com' } }); } return null; };
  const { f } = await connect(env, t, 'microsoft', ['calendar.read'], () => ({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600, scope: 'https://graph.microsoft.com/Calendars.Read offline_access' }));
  ok(f.status === 200 && f.d.account === 'alex@outlook.com' && hit, 'a calendar grant is read from the calendar', { d: f.d, hit });
}

section('The provider unreachable: not connected, never assumed');
{
  const env = mkEnv(); const t = await tok(env);
  probe = (u) => { if (u === 'https://api.github.com/user') throw new TypeError('network'); return null; };
  const { f } = await connect(env, t, 'github', ['repo.read'], () => ({ access_token: 'AT', scope: 'repo' }));
  ok(f.status === 400 && f.d.code === 'read_failed', 'not connected', f.d);
}

section('Every provider has a read');
{
  const missing = Object.keys(W.CONN_PROVIDERS).filter(k => !W._CONN_PROBES[k]);
  ok(missing.length === 0, 'no provider can be connected without one', missing);
}

report();
done();
