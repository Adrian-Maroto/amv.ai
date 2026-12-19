/* A CONNECTION HOLDS ONLY WHAT WAS GRANTED (Build 23 audit B23-18, P1).

   A provider fixture approved read only, and AMV returned and stored read
   plus send: the capabilities it ASKED for. Settings, Crew and the action
   preflight all read that record, so a mailbox approved for reading looked
   able to send. Now each capability counts only when the provider says it
   granted every scope behind it:
     - Google: the token answer's scope, one capability per scope;
     - Microsoft: Graph scopes come back with their resource prefix, and
       offline_access need not be echoed;
     - Slack: the user token's own scope, comma-joined;
     - Strava: only on the way back (?scope=), which the page passes on;
     - a provider that says nothing granted exactly what was asked (RFC 6749
       sec. 5.1), and a redirect's claim never widens Google's own answer;
     - nothing usable granted: nothing kept, the token handed back, said.
   And the door that opens an account (connUse) refuses the ungranted one. */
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
const harness = join(__dir, '.build', 'granted.harness.mjs');
writeFileSync(harness, src + '\nexport { DB, issueTokens, connSeal, connOpen, CONN_PROVIDERS, CONN_KV, connUse, _connGranted };\n');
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
let sent = [], tokenReply = () => ({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600 });
globalThis.fetch = async (url, init) => {
  const u = String(url && url.url ? url.url : url);
  const h = Object.assign({}, (init && init.headers) || {});
  sent.push({ url: u, method: (init && init.method) || 'GET', headers: h, body: String((init && init.body) || '') });
  if (Object.values(W.CONN_PROVIDERS).some(p => p.token === u)) return new Response(JSON.stringify(tokenReply(u)), { status: 200, headers: { 'Content-Type': 'application/json' } });
  if (Object.values(W.CONN_PROVIDERS).some(p => p.revoke === u)) return new Response('{}', { status: 200 });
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


const G = 'https://www.googleapis.com/auth/';
const listed = async (env, t) => (await call(env, '/v1/connect/list', {}, t)).d;

section('Google: read approved, send refused - only read is held');
{
  const env = mkEnv(), t = await tok(env);
  const { f } = await connect(env, t, 'google', ['mail.read', 'mail.send'], () => ({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600, scope: G + 'gmail.readonly openid' }));
  ok(f.status === 200 && f.d.scopes.join() === 'mail.read' && f.d.missing.join() === 'mail.send', 'the answer says connected for reading, and names what was not allowed', f.d);
  const rec = Object.values(await W.DB.get(env, W.CONN_KV, ME))[0];
  ok(rec.scopes.join() === 'mail.read', 'the stored connection holds reading only', rec.scopes);
  const l = await listed(env, t);
  ok(l.items.length === 1 && l.items[0].scopes.join() === 'mail.read', 'the list Settings and Crew read shows reading only', l.items);
  const send = await W.connUse(env, ME, ['mail.send'], 'chat', { attended: true, provider: 'google' });
  const read = await W.connUse(env, ME, ['mail.read'], 'chat', { attended: true, provider: 'google' });
  ok(!send.ok && read.ok, 'the door that opens the account refuses sending and allows reading', { send: send.code, read: read.ok });
}

section('Google: a redirect cannot claim more than the token answer');
{
  const env = mkEnv(), t = await tok(env);
  const { f } = await connect(env, t, 'google', ['mail.read', 'mail.send'], () => ({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600, scope: G + 'gmail.readonly' }), { scope: G + 'gmail.readonly ' + G + 'gmail.send' });
  ok(f.d.scopes.join() === 'mail.read', 'Google’s own answer decides', f.d.scopes);
}

section('A provider that says nothing granted what was asked');
{
  const env = mkEnv(), t = await tok(env);
  const { f } = await connect(env, t, 'google', ['calendar.read', 'mail.read'], () => ({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600 }));
  ok(f.status === 200 && f.d.scopes.join() === 'calendar.read,mail.read' && f.d.missing.length === 0, 'no scope in the answer means exactly the request', f.d);
}

section('Microsoft: prefixed Graph scopes; offline_access need not come back');
{
  const env = mkEnv(), t = await tok(env);
  const { f } = await connect(env, t, 'microsoft', ['mail.read', 'mail.send', 'calendar.read'], () => ({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600, scope: 'https://graph.microsoft.com/Mail.Read https://graph.microsoft.com/Calendars.Read https://graph.microsoft.com/User.Read' }));
  ok(f.d.scopes.join() === 'mail.read,calendar.read' && f.d.missing.join() === 'mail.send', 'Mail.Read and Calendars.Read count; Mail.Send was not granted', f.d);
}

section('Slack: the user token’s own scope');
{
  const env = mkEnv(), t = await tok(env);
  const read = W.CONN_PROVIDERS.slack.scopes['slack.read'];
  const { f } = await connect(env, t, 'slack', ['slack.read', 'slack.write'], () => ({ ok: true, authed_user: { id: 'U1', access_token: 'xoxp', scope: read } }));
  ok(f.d.scopes.join() === 'slack.read' && f.d.missing.join() === 'slack.write', 'reading only, from authed_user.scope', f.d);
}

section('Strava: what was accepted comes on the way back');
{
  const env = mkEnv(), t = await tok(env);
  const { f } = await connect(env, t, 'strava', ['strava.read', 'strava.write'], () => ({ access_token: 'AT', refresh_token: 'RT', expires_at: 0, expires_in: 21600 }), { scope: 'read,activity:read_all,profile:read_all' });
  ok(f.d.scopes.join() === 'strava.read' && f.d.missing.join() === 'strava.write', 'activity:write was not accepted, so strava.write is not held', f.d);
}

section('Nothing usable granted: not connected, token handed back, said');
{
  const env = mkEnv(), t = await tok(env);
  const { f } = await connect(env, t, 'google', ['mail.send'], () => ({ access_token: 'AT-x', refresh_token: 'RT-x', expires_in: 3600, scope: 'openid ' + G + 'userinfo.email' }));
  const all = (await W.DB.get(env, W.CONN_KV, ME)) || {};
  const revoked = sent.some(x => x.url === W.CONN_PROVIDERS.google.revoke && /RT-x|AT-x/.test(x.body));
  ok(f.status === 400 && f.d.error === 'nothing_granted' && /not connected/.test(f.d.message), 'refused, with a sentence a person can read', f.d);
  ok(Object.keys(all).length === 0 && revoked, 'nothing is kept, and the token is revoked at Google', { kept: Object.keys(all).length, revoked });
}

if (report('a-connection-holds-only-what-was-granted') > 0) process.exitCode = 1;
done();
