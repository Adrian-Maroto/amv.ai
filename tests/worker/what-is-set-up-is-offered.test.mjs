/* WHAT IS SET UP IS OFFERED (owner, Dec 22, queue 43).

   "It says no connections are offered here yet. I don't know why." A connection
   used to wait until somebody had tried it by hand and written its name in a list
   (CONNECT_VERIFIED); nobody had, so nine providers with their keys set and
   thirty-five services that needed none were shown to nobody. Now:
     - what can really be started here is offered, and nothing else: a provider
       whose app is registered, a service that registers AMV by itself, and both
       only where there is a key to seal the sign-in with and an address to come
       back to;
     - what cannot be started is not offered, and is refused if asked for;
     - the owner's switch takes one card, one provider, one service or the whole
       long list off the screen and stops it being started, without a deploy;
     - AMV's own two ways in, a mailbox with an app password and a bank, are
       offered where this deployment can keep the key to them safe, and only there. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { authObjectOp, withAuthOnly } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'offered.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { issueTokens, REMOTE_APPS, CONN_REGISTRY, _listedApps };\n');
/* A server of its own each time: the switches are remembered for ten seconds. */
let n = 0; const server = () => import(harness + '?t=' + Date.now() + '-' + (++n));

const ctx = { waitUntil() {}, passThroughOnException() {} };
const GOOGLE = { GOOGLE_CLIENT_ID: 'gid', GOOGLE_CLIENT_SECRET: 'gsec' };
function mkEnv(extra, off) {
  const m = new Map(off ? [['switches', JSON.stringify(Object.fromEntries(off.map(k => [k, { off: true, why: 'test' }])))]] : []);
  return Object.assign({
    AMV_KV: { async get(k) { return m.has(k) ? m.get(k) : null; }, async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); },
      async list({ prefix } = {}) { return { keys: [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
    AMV_COUNTER: withAuthOnly({ idFromName: (x) => x, get: (x) => ({ async fetch(_u, init) {
      const b = JSON.parse((init && init.body) || '{}'); const a = authObjectOp(x, b); if (a) return a;
      return new Response(JSON.stringify({ allowed: true, value: 0 })); } }) }),
    JWT_SECRET: 'j'.repeat(40), ADMIN_TOKEN: 'a', APP_URL: 'https://amv.test',
    CONNECT_KEY: 'the-secret-this-deployment-seals-connections-with',
  }, extra || {});
}
const call = async (W, env, method, path, body, t) => {
  const r = await W.default.fetch(new Request('https://api.amv.test' + path, { method,
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '45.45.45.' + (1 + (++n % 200)), ...(t ? { Authorization: 'Bearer ' + t } : {}) },
    body: method === 'GET' ? undefined : JSON.stringify(body || {}) }), env, ctx);
  let d = {}; try { d = await r.json(); } catch (e) {} return { status: r.status, d };
};
const cfg = async (W, env) => (await call(W, env, 'GET', '/v1/public-config')).d;
const tok = async (W, env) => (await W.issueTokens(env, 'sam@example.com', 'sam')).token;
const google = async (W, env) => call(W, env, 'POST', '/v1/connect/start', { provider: 'google', scopes: ['mail.read'], redirect: 'https://amv.test/' }, await tok(W, env));
const service = async (W, env, app) => call(W, env, 'POST', '/v1/remote/start', { app, redirect: 'https://amv.test/' }, await tok(W, env));
globalThis.fetch = async () => new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
const ids = (c) => (c.connect || []).map(r => r.id);

section('A new deployment, with no provider’s keys: never an empty screen');
{
  const W = await server(), env = mkEnv(), c = await cfg(W, env);
  ok(ids(c).length === Object.keys(W.REMOTE_APPS).length && ids(c).every(i => /^r:/.test(i)), 'every service that registers AMV by itself is offered', ids(c).length);
  ok(c.connectListed === true, 'and so is the long list', c.connectListed);
  const g = await google(W, env);
  ok(g.status === 503 && g.d.error === 'provider_not_configured' && !g.d.url, 'Google is not, and is refused when asked for', g);
}

section('With a provider’s keys: its products, with what their windows say');
{
  const W = await server(), env = mkEnv(GOOGLE), c = await cfg(W, env), g = c.connect.find(r => r.id === 'gmail');
  const want = Object.keys(W.CONN_REGISTRY).filter(k => W.CONN_REGISTRY[k].provider === 'google');
  ok(want.length >= 8 && want.every(i => ids(c).includes(i)) && !ids(c).includes('outlook-and-hotmail'), 'all of Google’s, and nobody else’s', ids(c).filter(i => !/^r:/.test(i)));
  ok(g && g.provider === 'google' && g.product === 'Gmail' && g.grants.join() === 'mail.read' && g.consent === 'accounts.google.com' && g.aliases.includes('google mail'),
     'each with its product, its permission, the host where the person signs in and its other names', g);
  const n1 = c.connect.find(r => r.id === 'r:notion');
  ok(n1 && n1.product === 'Notion' && n1.consent === 'mcp.notion.com' && !('grants' in n1), 'a service’s own connector names its own address, and no permission it does not have', n1);
  const s = await google(W, env);
  ok(s.status === 200 && /^https:\/\/accounts\.google\.com\//.test(s.d.url || ''), 'and a sign-in starts, at Google', s.status);
}

section('With nowhere to keep a key, or to come back to, nothing is offered');
{
  for (const [what, env] of [['no key to seal a sign-in with', mkEnv({ ...GOOGLE, CONNECT_KEY: '' })], ['no address to come back to', mkEnv({ ...GOOGLE, APP_URL: '' })]]) {
    const W = await server(), c = await cfg(W, env);
    ok(c.ok && c.connect === undefined && c.connectListed === undefined, what, { connect: ids(c).length, listed: c.connectListed });
    const s = await google(W, env); ok(s.status === 503 && !s.d.url, 'and nothing starts', s);
  }
}

section('The owner’s switch takes it off the screen, and stops it being started');
{
  const one = async (off) => { const W = await server(), env = mkEnv(GOOGLE, off); return { W, env, c: await cfg(W, env) }; };
  let r = await one(['connector:gmail']);
  ok(!ids(r.c).includes('gmail') && ids(r.c).includes('google-drive'), 'one card: Gmail goes, Google Drive stays', ids(r.c).slice(0, 6));
  r = await one(['connector:google']);
  ok(!ids(r.c).some(i => /^(g|youtube)/.test(i) && !/^github/.test(i)) && ids(r.c).includes('r:notion'), 'one provider: all of Google goes, Notion stays', ids(r.c).slice(0, 4));
  let s = await google(r.W, r.env);
  ok(s.status === 503 && s.d.code === 'paused' && !s.d.url, 'and a Google sign-in is paused, not started', s);
  r = await one(['connector:notion']);
  s = await service(r.W, r.env, 'notion');
  ok(!ids(r.c).includes('r:notion') && s.d.code === 'paused', 'one service', s);
  r = await one(['connector:listed']);
  const any = [...r.W._listedApps().keys()][0];
  ok(r.c.connectListed === undefined && ids(r.c).includes('r:notion'), 'the whole long list goes, the services read by hand stay', r.c.connectListed);
  if (any) { s = await service(r.W, r.env, any); ok(s.d.code === 'paused', 'and none of it is started', s); }
}

section('A mailbox and a bank: where their key can be kept safe, and only there');
{
  const STRONG = 'suite-only-7Qm2xV9cRt4LpZ8w', BANK = { FINANCE_CLIENT_ID: 'fid', FINANCE_SECRET: 'fsec' };
  const own = async (extra, off) => { const W = await server(), env = mkEnv(extra, off), c = await cfg(W, env); return { W, env, own: c.connectOwn || [] }; };
  const mail = async (r) => (await call(r.W, r.env, 'POST', '/v1/mail/connect', { provider: 'yahoo', email: 'sam@yahoo.com', password: 'abcd efgh ijkl mnop' }, await tok(r.W, r.env))).d;
  const bank = async (r) => (await call(r.W, r.env, 'POST', '/v1/finance/link/start', { country: 'US' }, await tok(r.W, r.env))).d;
  let r = await own({}); ok(!r.own.length, 'neither, on a deployment that has set neither up', r.own);
  ok((await mail(r)).code === 'needs_service' && (await bank(r)).code === 'needs_service', 'and both are refused there when asked for');
  r = await own({ MAIL_CRED_KEY: 'password' }); ok(!r.own.length, 'a guessable key is no key: no mailbox boxes', r.own);
  r = await own({ MAIL_CRED_KEY: STRONG, ...BANK }); ok(r.own.join() === 'mail,bank', 'both, with their keys set', r.own);
  r = await own({ MAIL_CRED_KEY: STRONG, ...BANK }, ['connector:mail']); let d = await mail(r); ok(r.own.join() === 'bank' && d.code === 'paused', 'the switch for mailboxes takes them off and stops one being connected', { own: r.own, d });
  r = await own({ MAIL_CRED_KEY: STRONG, ...BANK }, ['connector:bank']); d = await bank(r); ok(r.own.join() === 'mail' && d.code === 'paused', 'and the switch for the bank does the same', { own: r.own, d });
}

if (report('what-is-set-up-is-offered') > 0) process.exitCode = 1;
done();
