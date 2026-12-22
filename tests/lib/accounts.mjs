/* ONE PERSON'S AMV WITH REAL CONNECTED ACCOUNTS, for the Worker suites.

   The connections are made through the Worker's own routes, the jobs are run by
   its own schedule, and every company on the other side refuses a sign-in that is
   not one of its own - which is what the stand-ins here never did, and how a
   Microsoft sign-in went to Google at every run without a test noticing (Dec 22).
   `handed` lists every sign-in and who it was shown to; `astray()` is the ones
   that went to somebody else.

   What each stand-in answers is what the real one does: Gmail files a sent message
   under SENT; Slack says no with a 200 and a code; Microsoft answers a sent email
   with 202 and nothing; a mail server says 250. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { withAuthOps } from './auth-object.mjs';
import { makeGraph } from './graph.mjs';
import { allIds } from './offer.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const J = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'Content-Type': 'application/json' } });
const issuer = (t) => t.startsWith('MS-') ? 'graph.microsoft.com' : t.startsWith('G-') ? 'googleapis.com' : t.startsWith('S-') ? 'slack.com' : '';

/* What a letter says to the program that opens it: its headers decoded the way a
   mail app does, and its text. */
export function openLetter(raw) {
  const at = raw.indexOf('\r\n\r\n'), head = raw.slice(0, at), body = raw.slice(at + 4), h = {};
  for (const line of head.replace(/\r\n[ \t]+/g, ' ').split('\r\n')) { const c = line.indexOf(':'); h[line.slice(0, c).toLowerCase()] = line.slice(c + 1).trim(); }
  const word = (s) => String(s || '').replace(/\?=\s+=\?/g, '?==?').replace(/=\?UTF-8\?B\?([^?]*)\?=/gi, (_, d) => Buffer.from(d, 'base64').toString('utf8'));
  const text = /base64/i.test(h['content-transfer-encoding'] || '') ? Buffer.from(body.replace(/\s/g, ''), 'base64').toString('utf8')
    : /^[\x00-\x7f]*$/.test(raw) || h['mime-version'] ? body : Buffer.from(body, 'utf8').toString('latin1');       // no MIME header: read as plain letters, garbled
  return { to: h.to || '', from: h.from || '', subject: word(h.subject), text: text.replace(/\r\n/g, '\n'), head };
}

export async function accounts(name, more) {
  const VERIFIED = await allIds();
  mkdirSync(join(ROOT, 'tests', 'worker', '.build'), { recursive: true });
  const file = join(ROOT, 'tests', 'worker', '.build', name + '.harness.mjs');
  writeFileSync(file, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + `
export { runDueAutomations, issueTokens, DB, connUse, CONN_PROVIDERS, CONN_ACTIONS, CONN_KV, _autoConnected, _autoNeedsFor${more ? ', ' + more : ''} };
export function __setMailConnector(fn){ _mailConnector = fn; }
`);
  const W = await import(file + '?t=' + Date.now());
  const SECRETS = {};
  for (const k of Object.keys(W.CONN_PROVIDERS)) { const p = W.CONN_PROVIDERS[k]; SECRETS[p.idEnv] = k + '-id'; SECRETS[p.secretEnv] = k + '-secret'; }
  const ctx = { waitUntil() {}, passThroughOnException() {} };
  let now = null;

  async function world(email, extraEnv) {
    const store = new Map(), vals = new Map(), claims = new Set();
    const w = { email, store, claims, graph: makeGraph({ tokens: ['MS-AT'] }), gmail: [], gcal: [], letters: [], mailbox: [], own: [], prompts: [], systems: [], handed: [],
      dead: new Set(), said: 'Here is your summary.', gmailSend: null, ownMail: null,
      slack: { channels: { team: { id: 'C0000TEAM1', in: true }, general: { id: 'C0000GEN01', in: true }, private: { id: 'C0000PRIV1', in: false }, old: { id: 'C0000OLD01', in: true, archived: true } }, posts: [], lose: 0, down: 0 } };
    w.env = Object.assign({ JWT_SECRET: 'a-long-random-secret-at-least-32-chars-xx', APP_URL: 'https://amv.test', ALLOWED_ORIGIN: 'https://amv.test', ADMIN_TOKEN: 'a',
      AMV_MODEL_KEY: 'k', CONNECT_KEY: 'the-secret-this-deployment-seals-connections-with', CONNECT_VERIFIED: VERIFIED,
      AMV_KV: {
        async get(k) { return store.has(k) ? store.get(k) : null; }, async put(k, v) { store.set(k, v); }, async delete(k) { store.delete(k); },
        async list({ prefix } = {}) { return { keys: [...store.keys()].filter(k => !prefix || k.startsWith(prefix)).map(n => ({ name: n })), list_complete: true }; } },
      AMV_COUNTER: withAuthOps({ idFromName: (n) => n, get: (n) => ({ async fetch(_u, init) {
        const b = JSON.parse(init.body), cur = vals.get(n) || 0, R = (o) => new Response(JSON.stringify(o));
        if (b.op === 'claim') { if (claims.has(n)) return R({ claimed: false }); claims.add(n); return R({ claimed: true, owner: n }); }
        if (b.op === 'release') { claims.delete(n); return R({ ok: true }); }
        if (b.op === 'reserve') { vals.set(n, cur + b.amount); return R({ allowed: true, value: vals.get(n) }); }
        if (b.op === 'incr') { vals.set(n, cur + (b.amount || 0)); return R({ value: vals.get(n) }); }
        return R({ allowed: true, ok: true, value: cur });
      } }) }),
    }, SECRETS, extraEnv || {});
    store.set('ent:' + email, JSON.stringify({ plan: 'ultra', renewedAt: Date.now() }));
    w.token = (await W.issueTokens(w.env, email, 'Alex')).token;
    let ip = 1;
    w.call = async (method, path, body, headers) => {
      now = w;
      const r = await W.default.fetch(new Request('https://api.amv.test' + path, { method,
        headers: Object.assign({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + w.token, Origin: 'https://amv.test', 'CF-Connecting-IP': '9.8.4.' + (ip++ % 250) }, headers || {}),
        ...(method === 'GET' ? {} : { body: JSON.stringify(body || {}) }) }), w.env, ctx);
      return { status: r.status, d: await r.json().catch(() => ({})) };
    };
    w.post = (path, body, headers) => w.call('POST', path, body, headers);
    w.connect = async (provider, scopes, grant) => {
      w.grant = Object.assign({ access_token: { google: 'G-AT', microsoft: 'MS-AT', slack: 'S-AT' }[provider], refresh_token: 'R-' + provider, expires_in: 3600 }, grant || {});
      if (provider === 'slack') w.grant = { ok: true, authed_user: { access_token: w.grant.access_token, scope: scopes.map(s => W.CONN_PROVIDERS.slack.scopes[s]).join(',') } };
      const s = await w.post('/v1/connect/start', { provider, scopes, redirect: 'https://amv.test/' });
      const f = await w.post('/v1/connect/finish', { code: 'c', state: new URL(s.d.url).searchParams.get('state') });
      if (!f.d.ok) throw new Error('could not connect ' + provider + ': ' + JSON.stringify(f.d));
      return f.d.id;
    };
    w.job = async (detail, opts) => {
      const r = await w.post('/auto/create', Object.assign({ detail, repeat: '10min', approval: 'auto' }, opts || {}));
      if (r.status !== 200) throw new Error('job refused: ' + JSON.stringify(r.d));
      return r.d.item;
    };
    w.rec = () => JSON.parse(store.get('auto:' + email) || '{"items":[],"results":[]}');
    w.tick = async () => { now = w; w.prompts = []; w.systems = []; const r = w.rec(); const due = Math.max(...r.items.filter(i => i.active).map(i => i.next || 0), Date.now()); await W.runDueAutomations(w.env, due + 1000); return w.rec(); };
    w.waiting = async () => (await w.call('GET', '/api/approvals')).d;
    w.act = (id, action, o) => w.post('/api/approvals/act', Object.assign({ id, action }, o || {}));
    /* Every sign-in that reached a company it does not belong to. */
    w.astray = () => w.handed.filter(h => !(h.host === issuer(h.token) || h.host.endsWith('.' + issuer(h.token))));
    w.here = () => { now = w; };
    now = w;
    return w;
  }

  globalThis.fetch = async (url, init) => {
    const u = new URL(String(url && url.url ? url.url : url)), w = now, method = String((init && init.method) || 'GET').toUpperCase();
    const token = String(((init && init.headers) || {}).Authorization || '').replace(/^Bearer /, '');
    if (issuer(token)) w.handed.push({ host: u.hostname, path: u.pathname, token });
    for (const id of ['google', 'microsoft', 'slack']) if (W.CONN_PROVIDERS[id].token === u.href) {
      const f = new URLSearchParams(String(init.body || ''));
      if (f.get('grant_type') === 'refresh_token') return w.dead.has(f.get('refresh_token')) ? J({ error: 'invalid_grant' }, 400) : J({ access_token: { google: 'G-AT', microsoft: 'MS-AT', slack: 'S-AT' }[id], expires_in: 3600 });
      return J(w.grant);
    }
    if (u.href.startsWith('https://oauth2.googleapis.com/revoke')) return J({});
    if (u.href.startsWith('https://oauth2.googleapis.com/tokeninfo')) return J({ aud: 'google-id', email: w.gname || 'alex@gmail.example' });
    if (u.hostname === 'api.resend.com') { if (w.ownMail) return w.ownMail(); w.own.push(JSON.parse(init.body)); return J({ id: 'own' + w.own.length }); }
    if (u.hostname === 'graph.microsoft.com') { const r = w.graph.handle(u.href, init); return r; }
    if (u.hostname === 'slack.com') return slack(w, u, token, init);
    if (/googleapis\.com$/.test(u.hostname)) return google(w, u, token, method, init);
    let b = {}; try { b = JSON.parse(String((init && init.body) || '{}')); } catch (e) { /* not a model call */ }
    const m = (b.messages || [])[0];
    if (m) { w.systems.push(String(b.system || '')); w.prompts.push(typeof m.content === 'string' ? m.content : JSON.stringify(m.content)); return J({ content: [{ text: typeof w.said === 'function' ? w.said(b) : w.said }], usage: { input_tokens: 900, output_tokens: 40 }, stop_reason: w.stop || 'end_turn' }); }
    return J({ ok: true });
  };
  function google(w, u, token, method, init) {
    if (!token.startsWith('G-')) return J({ error: { code: 401, message: 'Invalid Credentials' } }, 401);
    if (u.pathname.includes('/calendar/')) return J({ items: w.gcal });
    if (u.pathname.endsWith('/messages/send')) {
      if (w.gmailSend) { const r = w.gmailSend(); if (r) return r; }
      w.letters.push(Object.assign({ via: 'Gmail' }, openLetter(Buffer.from(JSON.parse(init.body).raw, 'base64url').toString('utf8'))));
      return J({ id: 'sent' + w.letters.length, labelIds: ['SENT'] });
    }
    if (u.pathname.endsWith('/messages')) {
      const q = u.searchParams.get('q') || '', a = /after:(\d+)/.exec(q), b = /before:(\d+)/.exec(q);
      const lo = a ? +a[1] * 1000 : 0, hi = b ? +b[1] * 1000 : Infinity;
      return J({ messages: w.gmail.filter(x => x.at > lo && x.at < hi).sort((x, y) => y.at - x.at).slice(0, 25).map(x => ({ id: x.id })) });
    }
    const m = w.gmail.find(x => x.id === decodeURIComponent(u.pathname.split('/').pop()));
    return m ? J({ id: m.id, internalDate: String(m.at), snippet: m.preview || '', labelIds: ['INBOX', 'UNREAD'], payload: { headers: [{ name: 'From', value: m.from }, { name: 'Subject', value: m.subject }, { name: 'Date', value: new Date(m.at).toUTCString() }] } }) : J({}, 404);
  }
  /* Slack answers 200 to nearly everything and says no in the body. */
  function slack(w, u, token, init) {
    const s = w.slack, path = u.pathname.replace('/api/', ''), b = init && init.body ? JSON.parse(init.body) : {};
    if (!token.startsWith('S-')) return J({ ok: false, error: 'invalid_auth' });
    if (path === 'auth.test') return J({ ok: true, user: 'alex', team: 'Shelves Ltd' });
    if (s.down) return J({ ok: false }, s.down);
    if (path === 'chat.postMessage') {
      const ch = Object.entries(s.channels).find(([n, c]) => b.channel === '#' + n || b.channel === n || b.channel === c.id);
      if (!ch) return J({ ok: false, error: 'channel_not_found' });
      if (ch[1].archived) return J({ ok: false, error: 'is_archived' });
      if (!ch[1].in) return J({ ok: false, error: 'not_in_channel' });
      if (String(b.text || '').length > 40000) return J({ ok: false, error: 'msg_too_long' });
      const ts = '17' + (s.posts.length + 1) + '.000100';
      s.posts.push({ channel: ch[0], id: ch[1].id, text: b.text, ts });
      if (s.lose) { s.lose--; throw new Error('the answer was lost'); }
      return J({ ok: true, channel: ch[1].id, ts });
    }
    if (path === 'chat.getPermalink') {
      const p = s.posts.find(x => x.id === u.searchParams.get('channel') && x.ts === u.searchParams.get('message_ts'));
      return J(p ? { ok: true, permalink: 'https://shelves.slack.example/archives/' + p.id + '/p' + p.ts.replace('.', '') } : { ok: false, error: 'message_not_found' });
    }
    if (path === 'chat.delete') { const i = s.posts.findIndex(x => x.id === b.channel && x.ts === b.ts); if (i < 0) return J({ ok: false, error: 'message_not_found' }); s.posts.splice(i, 1); return J({ ok: true }); }
    return J({ ok: false, error: 'unknown_method' });
  }
  /* A mail server that speaks SMTP to whoever connects: every letter it takes is in
     `mailbox`, and `after` is what it does once it has one. */
  W.__setMailConnector(async () => {
    const w = now, enc = new TextEncoder(), dec = new TextDecoder(), queue = ['220 ready\r\n'];
    let data = null, wake = null, closed = false;
    const say = (s) => { queue.push(s); if (wake) { const f = wake; wake = null; f(); } };
    const hear = (t) => {
      if (data !== null) { data += t; if (data.endsWith('\r\n.\r\n')) { const raw = data.slice(0, -5).replace(/\r\n\.\./g, '\r\n.'); data = null;
        const how = w.smtpAfter; if (how === 'refuse') return say('554 5.7.1 Message rejected\r\n');
        w.mailbox.push(Object.assign({ via: 'SMTP' }, openLetter(raw)));
        if (how === 'silence') { closed = true; if (wake) wake(); return; }
        return say('250 2.0.0 queued\r\n'); } return; }
      if (/^EHLO/.test(t)) return say('250-mail\r\n250 AUTH LOGIN\r\n');
      if (/^AUTH LOGIN/.test(t)) return say('334 VXNlcm5hbWU6\r\n');
      if (/^MAIL FROM|^RCPT TO/.test(t)) return say(w.smtpAfter === 'nobody' && /^RCPT/.test(t) ? '550 5.1.1 No such user\r\n' : '250 ok\r\n');
      if (/^DATA/.test(t)) { data = ''; return say('354 go on\r\n'); }
      if (/^QUIT/.test(t)) return;
      w._auth = (w._auth || 0) + 1; return say(w._auth % 2 ? '334 UGFzc3dvcmQ6\r\n' : w.smtpAfter === 'badpass' ? '535 5.7.8 bad password\r\n' : '235 ok\r\n');
    };
    return {
      readable: { getReader: () => ({ async read() { while (!queue.length) { if (closed) return { value: undefined, done: true }; await new Promise(r => { wake = r; }); } return { value: enc.encode(queue.shift()), done: false }; } }) },
      writable: { getWriter: () => ({ async write(bytes) { hear(dec.decode(bytes)); }, async close() { closed = true; } }) },
      close() { closed = true; },
    };
  });
  return { W, world };
}
