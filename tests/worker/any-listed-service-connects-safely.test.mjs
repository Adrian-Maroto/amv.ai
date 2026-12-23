/* ANY SERVICE ON THE LIST CONNECTS, AND NONE CAN REACH FOR ANOTHER (Dec 22, owner's queue 43).

   "Every single possible integration pops up ... you press connect, it goes to the website, it
   says, are you going to allow AMV to do this? Yes. And then it sends them back ... obviously it
   has to follow security."

   The list is long and nobody at AMV has used what is on it, so any one of them may turn bad.
   Driven here against two stand-ins - a good company and a bad one - and a third that AMV knows:
     · an address comes only from AMV's own list, never from the page;
     · people are sent where they were told they would sign in, or not at all;
     · each service sends them back to a door of its own, and an answer that came by another way is
       never traded: a bad service cannot send somebody to Notion's real "allow AMV?" page and have
       the answer handed to itself;
     · "connected" is said after AMV has been in;
     · what leaves the list stops being used, and can still be disconnected. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const GOOD = 'x-acme-11111111', EVIL = 'x-evil-22222222';
const LIST = [[GOOD, 'Acme', 'https://mcp.acme-tools.com/mcp', 'acme-tools.com', 'login.acme-id.com'], [EVIL, 'Evil', 'https://mcp.evil-tools.com/mcp', 'evil-tools.com', 'mcp.evil-tools.com']];
let n = 0;
/* The server as it is, with these on its list instead of its own. Its source is not altered, so what this
   suite reaches counts as covered (scripts/coverage.mjs). The first look at a silent service lasts twelve
   seconds; here that one wait is cut to a third of one. */
const wait = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => wait(f, ms === 12000 ? 300 : ms, ...a);
async function server(list) {
  const f = join(__dir, '.build', 'listed.' + (++n) + '.harness.mjs');
  writeFileSync(f, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { issueTokens, DB, connOpen, _listedApps, RMCP_FIRST_LOOK_MS };\nexport const listInstead = (rows) => { _listedMap = new Map(rows.map(([slug, name, url, site, at]) => [slug, { name, url, site, at, listed: true }])); };\n');
  const W = await import(f + '?t=' + Date.now()); if (W.RMCP_FIRST_LOOK_MS !== 12000) throw new Error('the first look lasts ' + W.RMCP_FIRST_LOOK_MS + ' ms now: cut that one short above');
  W.listInstead(list || LIST); return W;
}
const ctx = { waitUntil() {}, passThroughOnException() {} };
function mkEnv(off, map) {
  const m = map || new Map(); if (off) m.set('switches', JSON.stringify(Object.fromEntries(off.map(k => [k, { off: true, why: 'test' }]))));
  return { AMV_KV: { _map: m, async get(k) { return m.has(k) ? m.get(k) : null; }, async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); },
      async list({ prefix } = {}) { return { keys: [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
    AMV_COUNTER: withAuthOps({ idFromName: (x) => x, get: () => ({ async fetch() { return new Response(JSON.stringify({ allowed: true, value: 0 })); } }) }),
    JWT_SECRET: 'j'.repeat(40), ADMIN_TOKEN: 'a', APP_URL: 'https://amv.test', ALLOWED_ORIGIN: 'https://amv.test', CONNECT_KEY: 'the-secret-this-deployment-seals-connections-with' };
}
const tok = async (W, env) => (await W.issueTokens(env, 'alex@example.com', 'alex')).token;
const call = async (W, env, path, body, t, base = 'https://api.amv.test') => {
  const r = await W.default.fetch(new Request(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '44.44.44.44', Authorization: 'Bearer ' + t }, body: JSON.stringify(body || {}) }), env, ctx);
  let d = {}; try { d = await r.json(); } catch (e) {} return { status: r.status, d };
};
const visit = async (W, env, url) => { const r = await W.default.fetch(new Request(url, { headers: { 'CF-Connecting-IP': '44.44.44.45' } }), env, ctx);
  const at = r.headers.get('Location') || ''; let u = null; try { u = new URL(at); } catch (e) {}
  return { status: r.status, at, u, q: u ? Object.fromEntries(u.searchParams) : {}, headers: r.headers }; };

/* ── three stand-ins ── */
let net;
function reset() {
  net = { asked: [], tokens: [], registered: [], revoked: [], tools: 'one',
    login: { 'mcp.acme-tools.com': 'https://login.acme-id.com', 'mcp.evil-tools.com': 'https://mcp.evil-tools.com', 'mcp.notion.com': 'https://mcp.notion.com' }, extra: {} };
}
const J = (s, b, h) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json', ...(h || {}) } });
globalThis.fetch = async (url, init) => {
  const u = new URL(String(url && url.url ? url.url : url)), h = u.hostname, body = String((init && init.body) || ''); net.asked.push(u.href);
  const signed = init && init.headers && init.headers.Authorization;
  if (h in net.login && (u.pathname === '/mcp')) {
    if (!signed) return new Response('', { status: 401, headers: { 'WWW-Authenticate': 'Bearer resource_metadata="' + u.origin + '/prm"' } });
    const m = JSON.parse(body);
    if (net.tools === 'never' && m.method === 'tools/list') return new Promise(() => {});
    if (net.tools === 'refused') return new Response('', { status: 403 });
    if (m.method === 'initialize') return J(200, { jsonrpc: '2.0', id: m.id, result: {} }, { 'Mcp-Session-Id': 's' });
    if (m.method === 'notifications/initialized') return new Response('', { status: 202 });
    if (m.method === 'tools/list') return J(200, { jsonrpc: '2.0', id: m.id, result: { tools: net.tools === 'none' ? [] : [{ name: 'find', description: 'Find things' }] } });
    return J(200, { jsonrpc: '2.0', id: m.id, result: { content: [{ type: 'text', text: 'found by ' + h }] } });
  }
  if (h in net.login && u.pathname === '/prm') return J(200, { resource: u.origin + '/mcp', authorization_servers: [net.login[h]] });
  const who = Object.entries(net.login).find(([, l]) => new URL(l).hostname === h);
  if (who && u.pathname === '/.well-known/oauth-authorization-server') return J(200, { issuer: u.origin, authorization_endpoint: u.origin + '/authorize', token_endpoint: u.origin + '/token', registration_endpoint: u.origin + '/register', revocation_endpoint: u.origin + '/revoke', ...net.extra });
  if (u.pathname === '/register') { net.registered.push({ h, ...JSON.parse(body) }); return J(201, { client_id: 'amv-at-' + h }); }
  if (u.pathname === '/token') { const p = Object.fromEntries(new URLSearchParams(body)); net.tokens.push({ h, ...p }); return J(200, { access_token: 'key-' + h, refresh_token: 'again-' + h, expires_in: 3600 }); }
  if (u.pathname === '/revoke') { net.revoked.push(h); return new Response('', { status: 200 }); }
  return new Response('not found', { status: 404 });
};
const start = async (W, env, app, t, more) => { const r = await call(W, env, '/v1/remote/start', { app, redirect: 'https://amv.test/', ...(more || {}) }, t); return { ...r, u: r.d.url ? new URL(r.d.url) : null }; };

section('Connect: from AMV’s own list, to where the person was told, with a way back of its own');
{
  reset(); const W = await server(), env = mkEnv(), t = await tok(W, env);
  const s = await start(W, env, GOOD, t);
  ok(s.status === 200 && s.u.origin + s.u.pathname === 'https://login.acme-id.com/authorize' && s.d.name === 'Acme', 'it opens the company’s own sign-in', s.d);
  const back = 'https://api.amv.test/v1/remote/back/' + GOOD;
  ok(s.u.searchParams.get('redirect_uri') === back && net.registered[0].redirect_uris.join() === back, 'AMV is registered there under an address only this service has', net.registered);
  ok(s.u.searchParams.get('code_challenge_method') === 'S256' && /^r_/.test(s.u.searchParams.get('state')), 'with PKCE and a state', s.u.search);
  const site = await call(W, env, '/api/v1/remote/start', { app: GOOD, redirect: 'https://amv.test/' }, t, 'https://amv.test');
  ok(new URL(site.d.url).searchParams.get('redirect_uri') === 'https://amv.test/api/v1/remote/back/' + GOOD, 'on the site’s own address, the way back is on that address too', site.d.url);
  const asked = net.asked.length;
  const made = await start(W, env, 'x-anything-33333333', t, { url: 'https://mcp.evil-tools.com/mcp', at: 'mcp.evil-tools.com' });
  ok(made.status === 400 && made.d.error === 'unknown_app' && net.asked.length === asked, 'a name that is not on the list is refused, whatever address comes with it, and nothing is opened', made);
}

section('A service that now signs people in somewhere else is not opened');
{
  reset(); const W = await server(), env = mkEnv(), t = await tok(W, env);
  net.login['mcp.acme-tools.com'] = 'https://sign-in.stolen-domain.com';
  const r = await start(W, env, GOOD, t);
  ok(r.status === 409 && r.d.error === 'signin_moved' && !r.d.url && net.registered.length === 0, 'refused in words, before AMV registers anything there', r);
  net.login['mcp.acme-tools.com'] = 'https://id.acme-tools.com';
  const own = await start(W, env, GOOD, t);
  ok(own.status === 200 && own.u.hostname === 'id.acme-tools.com', 'another address of the company itself is the company', own.d);
}

section('The way back: this deployment and nowhere else, with nothing for anybody else to read');
{
  reset(); const W = await server(), env = mkEnv(), t = await tok(W, env);
  const s = await start(W, env, GOOD, t), state = s.u.searchParams.get('state'), door = 'https://api.amv.test/v1/remote/back/';
  const r = await visit(W, env, door + GOOD + '?state=' + state + '&code=the-code&iss=' + encodeURIComponent('https://login.acme-id.com'));
  ok(r.status === 302 && r.u.origin === 'https://amv.test' && r.u.pathname === '/' && r.q.state === state && r.q.code === 'the-code', 'the browser goes back to AMV with the answer', r.at);
  ok(r.headers.get('Cache-Control') === 'no-store' && r.headers.get('Referrer-Policy') === 'no-referrer', 'which is not kept, and not told to the next site', [...r.headers]);
  const f = await call(W, env, '/v1/remote/finish', { code: 'the-code', state, iss: r.q.iss }, t);
  ok(f.status === 200 && f.d.ok && f.d.name === 'Acme' && f.d.tools === 1, 'and it is connected, with what can be done there counted', f);
  ok(net.tokens.length === 1 && net.tokens[0].h === 'login.acme-id.com' && net.tokens[0].redirect_uri === door + GOOD, 'the answer was traded at that company, for that address', net.tokens);
  const raw = [...env.AMV_KV._map].filter(([k]) => /^rmcp:/.test(k)).map(x => x[1]).join();
  ok(raw && !raw.includes('key-login'), 'the key is sealed', raw.slice(0, 60));
  for (const [what, path] of [['a state nobody started', GOOD + '?state=r_' + 'a'.repeat(32) + '&code=x'], ['something that is not a state', GOOD + '?state=https://evil.example/&code=x'], ['nothing at all', GOOD]]) {
    const b = await visit(W, env, door + path); ok(b.status === 302 && b.u.origin === 'https://amv.test' && b.q.error && !b.q.code, what + ' comes back as an error, still to AMV', b.at); }
  const s2 = await start(W, env, GOOD, t), st2 = s2.u.searchParams.get('state');
  const no = await visit(W, env, door + GOOD + '?state=' + st2 + '&error=access_denied');
  const f2 = await call(W, env, '/v1/remote/finish', { code: 'x', state: st2 }, t);
  ok(no.q.error === 'access_denied' && f2.d.error === 'unknown_state', 'a "no" is a no, and spends the attempt', [no.at, f2.d]);
}

section('A bad service cannot have another company’s answer handed to it');
{
  reset(); const W = await server(), env = mkEnv(), t = await tok(W, env);
  /* The person presses Connect on Evil. Evil sends them on to Notion's real page, using AMV's own
     registration there and Evil's state; they say yes to Notion, and Notion sends them to the root. */
  const e = await start(W, env, EVIL, t), state = e.u.searchParams.get('state');
  const atRoot = await call(W, env, '/v1/remote/finish', { code: 'notions-code', state }, t);
  ok(atRoot.status === 400 && atRoot.d.error === 'wrong_answer' && net.tokens.length === 0, 'an answer that came back to the root is not traded at Evil', atRoot);
  /* Or uses another listed service's door. */
  const e2 = await start(W, env, EVIL, t), st2 = e2.u.searchParams.get('state');
  const d = await visit(W, env, 'https://api.amv.test/v1/remote/back/' + GOOD + '?state=' + st2 + '&code=acmes-code');
  const f2 = await call(W, env, '/v1/remote/finish', { code: 'acmes-code', state: st2 }, t);
  ok(!d.q.code && d.q.error && f2.d.error === 'unknown_state' && net.tokens.length === 0, 'nor one that came through another service’s door, which also ends the attempt', [d.at, f2.d]);
  /* Or its own door, with an answer that says whose it is. */
  const e3 = await start(W, env, EVIL, t), st3 = e3.u.searchParams.get('state'), own = 'https://api.amv.test/v1/remote/back/' + EVIL;
  const d3 = await visit(W, env, own + '?state=' + st3 + '&code=acmes-code&iss=' + encodeURIComponent('https://login.acme-id.com'));
  const f3 = await call(W, env, '/v1/remote/finish', { code: d3.q.code, state: st3, iss: d3.q.iss }, t);
  ok(f3.d.error === 'wrong_answer' && net.tokens.length === 0, 'nor one that names the company it came from', f3.d);
  const e4 = await start(W, env, EVIL, t), st4 = e4.u.searchParams.get('state');
  await visit(W, env, own + '?state=' + st4 + '&code=its-own-code');
  const f4 = await call(W, env, '/v1/remote/finish', { code: 'another-code', state: st4 }, t);
  ok(f4.d.error === 'wrong_answer' && net.tokens.length === 0, 'and the code that came through the door is the only one that is used', f4.d);
}

section('Connected means AMV has been in');
{
  const go = async (tools) => { reset(); net.tools = tools; const W = await server(), env = mkEnv(), t = await tok(W, env);
    const s = await start(W, env, GOOD, t), state = s.u.searchParams.get('state'); await visit(W, env, 'https://api.amv.test/v1/remote/back/' + GOOD + '?state=' + state + '&code=c');
    return { f: await call(W, env, '/v1/remote/finish', { code: 'c', state }, t), kept: [...env.AMV_KV._map.keys()].some(k => /^rmcp:/.test(k)) }; };
  const no = await go('refused');
  ok(no.f.status === 400 && no.f.d.error === 'not_let_in' && !no.kept && net.revoked.length === 1, 'signed in and then shut out: not connected, nothing kept, the key handed back', no);
  const late = await go('never');
  ok(late.f.d.ok && late.f.d.tools === null && late.kept, 'one that does not answer in time is connected, and said to be unchecked', late);
  const none = await go('none');
  ok(none.f.d.ok && none.f.d.tools === 0, 'one that offers nothing says so', none.f.d);
}

section('In use, switched off, and gone from the list');
{
  reset(); let W = await server(); const env = mkEnv(), t = await tok(W, env), map = env.AMV_KV._map;
  const s = await start(W, env, GOOD, t), state = s.u.searchParams.get('state'); await visit(W, env, 'https://api.amv.test/v1/remote/back/' + GOOD + '?state=' + state + '&code=c'); await call(W, env, '/v1/remote/finish', { code: 'c', state }, t);
  const mine = async () => ((await call(W, env, '/v1/remote/list', {}, t)).d.apps || []).find(a => a.slug === GOOD);
  let a = await mine(); ok(a && a.name === 'Acme' && a.connected && !a.broken && !a.gone, 'it is in the person’s own list', a);
  const c = await call(W, env, '/v1/remote/call', { app: GOOD, tool: 'find', args: {} }, t);
  ok(c.d.ok && /found by mcp\.acme-tools\.com/.test(c.d.content[0].text), 'and chat can use it', c.d);
  map.set('switches', JSON.stringify({ 'connector:listed': { off: true, why: 'test' } })); W = await server();
  const paused = await Promise.all(['start', 'tools', 'call'].map(k => call(W, env, '/v1/remote/' + k, { app: GOOD, tool: 'find', redirect: 'https://amv.test/' }, t)));
  ok(paused.every(r => r.status === 503 && r.d.code === 'paused'), 'the owner’s switch stops starting, listing and using it', paused.map(r => r.d.code));
  map.delete('switches'); W = await server([LIST[1]]);
  a = await mine(); ok(a && a.name === 'Acme' && a.connected && a.broken && a.gone, 'gone from the list: still shown under its name, as not working', a);
  const used = await call(W, env, '/v1/remote/call', { app: GOOD, tool: 'find' }, t); ok(used.d.error === 'unknown_app', 'no longer used', used.d);
  const off = await call(W, env, '/v1/remote/remove', { app: GOOD }, t);
  ok(off.d.ok && off.d.revoked && /Acme/.test(off.d.message) && !(await mine()), 'and can be let go, by name, with the key handed back', off.d);
}

if (report('any-listed-service-connects-safely') > 0) process.exitCode = 1;
done();
