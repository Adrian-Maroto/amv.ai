/* A PERSON CAN STOP ANY EMAIL THEY ASKED FOR, IN ONE CLICK (Nov 29 2026).

   A leading assistant's Settings > Notifications switches each kind of mail
   off on its own, and Gmail and Yahoo require a one-click unsubscribe
   (RFC 8058) on subscribed mail from bulk senders. Driven through the Worker:
     - optional mail carries List-Unsubscribe + List-Unsubscribe-Post and a
       link at its foot; account and security mail carries neither;
     - opening the link (GET) only asks - link scanners open every link;
     - the one-click POST switches that kind off, and the next one is not sent,
       while security mail still is;
     - the choice reads back in Settings and can be turned on again there;
     - a tampered link, or one naming security mail, changes nothing;
     - mail queued before somebody said stop is not sent after it;
     - the choice is exported with the account and erased with it. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'mailprefs.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8')
  + '\nexport { _sendEmail, _outboxDrain, signToken, DB, PER_USER_KINDS };\n');
const W = await import(harness + '?t=' + Date.now());

const m = new Map(), vals = new Map();
const env = {
  JWT_SECRET: 'j'.repeat(40), APP_URL: 'https://amv.test', EMAIL_API_KEY: 'em', RESET_EMAIL_FROM: 'AMV <no-reply@amv.test>',
  AMV_KV: { async get(k){ return m.has(k) ? m.get(k) : null; }, async put(k, v){ m.set(k, v); }, async delete(k){ m.delete(k); },
    async list({ prefix } = {}){ return { keys: [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name, metadata: null })), list_complete: true }; } },
  AMV_COUNTER: withAuthOps({ idFromName: n => n, get: n => ({ async fetch(_u, init){
    const b = JSON.parse(init.body || '{}'); const cur = vals.get(n) || 0; const r = (o) => new Response(JSON.stringify(o));
    if (b.op === 'claim'){ if (vals.get(n)) return r({ claimed: false }); vals.set(n, 1); return r({ claimed: true, owner: n }); }
    if (b.op === 'release'){ vals.delete(n); return r({ ok: true }); }
    if (b.op === 'reserve'){ vals.set(n, cur + (b.amount || 0)); return r({ allowed: true, value: vals.get(n) }); }
    return r({ allowed: true, value: cur, count: 1, ok: true });
  } }) }),
};
const sent = []; let down = false;
globalThis.fetch = async (url, opts) => {
  if (/api\.resend\.com/.test(String(url))) {
    if (down) return new Response('{"message":"busy"}', { status: 503 });
    sent.push(JSON.parse(String(opts.body))); return new Response('{"id":"x"}', { status: 200 });
  }
  return new Response('{}', { status: 200 });
};
const ctx = { waitUntil(){}, passThroughOnException(){} };
let ip = 1;
const call = (path, body, tok, method, headers) => W.default.fetch(new Request('https://api.amv.test' + path, { method: method || 'POST',
  headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.9.0.' + (ip++ % 200 + 1), ...(tok ? { Authorization: 'Bearer ' + tok } : {}), ...(headers || {}) },
  body: method === 'GET' ? undefined : (typeof body === 'string' ? body : JSON.stringify(body || {})) }), env, ctx);

const EM = 'reader@example.com';
const tok = (await (await call('/auth/signup', { email: EM, name: 'R', password: 'a phrase for the inbox 12' })).json()).token;
const html = '<html lang="es"><body><p>Your job finished.</p></body></html>';
const mail = (cls) => W._sendEmail(env, EM, 'Subject ' + cls, html, 'Your job finished.', cls);

section('Optional mail carries the way out; account mail does not');
let link = '';
{
  sent.length = 0;
  ok(await mail('auto') === true, 'a job result is sent');
  const a = sent[0] || {};
  ok(a.headers && /^<https:\/\/api\.amv\.test\/v1\/email\/unsubscribe\?t=/.test(a.headers['List-Unsubscribe'] || '') && a.headers['List-Unsubscribe-Post'] === 'List-Unsubscribe=One-Click',
     'with the one-click headers (RFC 8058), pointing at this Worker', a.headers);
  ok(/Dejar de recibir los resultados de tus trabajos/.test(a.html || '') && /\/v1\/email\/unsubscribe\?t=/.test(a.text || ''),
     'and a link at its foot, in the language the mail is in', (a.html || '').slice(-260));
  link = (a.headers['List-Unsubscribe'] || '').slice(1, -1);
  sent.length = 0;
  await mail('security');
  ok(sent[0] && !sent[0].headers && !/unsubscribe/i.test(sent[0].html), 'a security email has no unsubscribe at all', sent[0] && sent[0].headers);
}

section('Opening the link only asks');
{
  const u = new URL(link);
  const r = await W.default.fetch(new Request(link, { method: 'GET', headers: { 'Accept-Language': 'fr' } }), env, ctx);
  const page = await r.text();
  ok(r.status === 200 && /<form method="post"/.test(page) && /Se désabonner/.test(page), 'a GET shows the question and a button, in the reader\'s language', page.slice(0, 200));
  ok(/Content-Security-Policy/i.test([...r.headers.keys()].join(' ')) || r.headers.get('Content-Security-Policy'), 'under a strict policy of its own');
  sent.length = 0;
  ok(await mail('auto') === true, 'and nothing changed: the next job result is still sent', u.pathname);
}

section('The one-click POST stops that kind, and only that kind');
{
  const r = await W.default.fetch(new Request(link, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click' }), env, ctx);
  ok(r.status === 200, 'the inbox\'s one-click is accepted', r.status);
  const page = await r.text();
  ok(/<a href="https:\/\/amv\.test\/settings"[^>]*>Open AMV Settings<\/a>/.test(page), 'Build 26 A217: the confirmation has a way back to the email settings, on AMV\u2019s own address', page.slice(-300));
  sent.length = 0;
  ok(await mail('auto') === false && sent.length === 0, 'the next job result is not sent', sent.length);
  ok(await mail('message') === true, 'messages from people still are - only that kind stopped');
  ok(await mail('security') === true, 'and so is security mail');
}

section('It reads back in Settings, and can be turned on again there');
{
  const d = await (await call('/v1/email/prefs', {}, tok)).json();
  ok(d.ok && JSON.stringify(d.off) === '["auto"]' && d.kinds.includes('waitlist'), 'Settings shows job results off', d);
  const on = await (await call('/v1/email/prefs', { kind: 'auto', on: true }, tok)).json();
  ok(on.ok && on.off.length === 0, 'turned back on', on);
  sent.length = 0;
  ok(await mail('auto') === true, 'and job results come again');
  const bad = await call('/v1/email/prefs', { kind: 'security', on: false }, tok);
  ok(bad.status === 400, 'security mail cannot be switched off', bad.status);
  const anon = await call('/v1/email/prefs', {}, null);
  ok(anon.status === 401, 'and nobody else can read or change somebody\'s choices', anon.status);
}

section('A forged or altered link changes nothing');
{
  const t = new URL(link).searchParams.get('t');
  const r1 = await W.default.fetch(new Request(link.replace(t, t.slice(0, -3) + 'abc'), { method: 'POST', body: 'List-Unsubscribe=One-Click' }), env, ctx);
  ok(r1.status === 400, 'an altered token is refused', r1.status);
  const sec = await W.signToken({ email: EM, cls: 'security' }, env.JWT_SECRET, { typ: 'unsub', ttlMs: 60000 });
  const r2 = await W.default.fetch(new Request('https://api.amv.test/v1/email/unsubscribe?t=' + encodeURIComponent(sec), { method: 'POST', body: 'x' }), env, ctx);
  ok(r2.status === 400, 'a validly signed link naming security mail is refused', r2.status);
  const sess = await W.signToken({ email: EM, cls: 'auto' }, env.JWT_SECRET, { typ: 'access', ttlMs: 60000 });
  const r3 = await W.default.fetch(new Request('https://api.amv.test/v1/email/unsubscribe?t=' + encodeURIComponent(sess), { method: 'POST', body: 'x' }), env, ctx);
  ok(r3.status === 400, 'and a sign-in token is not an unsubscribe token', r3.status);
  sent.length = 0;
  ok(await mail('auto') === true, 'job results still come after all three');
}

section('Mail queued before somebody said stop is not sent after');
{
  down = true; sent.length = 0;
  await mail('auto');
  down = false;
  const queued = [...m.keys()].filter(k => k.startsWith('outbox:'));
  ok(queued.length === 1, 'with the provider down, the job result waits in the outbox', queued);
  await W.default.fetch(new Request(link, { method: 'POST', body: 'List-Unsubscribe=One-Click' }), env, ctx);
  const it = JSON.parse(m.get(queued[0])); it.next = 0; m.set(queued[0], JSON.stringify(it));
  await W._outboxDrain(env, Date.now() + 1);
  ok(sent.length === 0 && ![...m.keys()].some(k => k.startsWith('outbox:')), 'then switched off: the queued copy is dropped, not sent', [sent.length, [...m.keys()].filter(k => k.startsWith('outbox:'))]);
}

section('The choice goes with the account');
{
  ok(W.PER_USER_KINDS.includes('mailpref'), 'it is one of the account\'s own records: exported and erased with it');
  ok([...m.keys()].some(k => k.startsWith('mailpref:')), 'and it is stored as one', [...m.keys()].filter(k => k.includes('mailpref')));
}

report();
done();
