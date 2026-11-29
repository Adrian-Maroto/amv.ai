/* SIGNING IN MEETS THE PUBLISHED STANDARD (NIST SP 800-63B-4, final, July
   2025; read from its published source on Nov 29 2026).

   Each section is one rule of the standard, attacked through the Worker's
   real router - not read off the code. The rules that were already met are
   held here too, so the next change cannot quietly drop one:

     3.1.1.2  15 characters for a password used alone; counted in characters
              (code points); no composition rules; long phrases, spaces and
              any script accepted; the most guessed passwords refused WITH the
              reason; NFC, so one password typed on two keyboards is one
              password;
     3.2.2    failed attempts limited, and the answer to a wrong password is
              the answer to an unknown address;
     4.6      a change to how the account is protected is sent to the
              account's address, with what to do if it was not them and how
              to reach AMV - in the reader's language, with no secret in it. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'standard.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8')
  + '\nexport { DB, _hashPassword, _securityNoticeMail, SECURITY_NOTICE_KINDS, SECURITY_WORDS, EMAIL_LANGS };\n');
const W = await import(harness + '?t=' + Date.now());

const m = new Map(), vals = new Map();
const env = {
  JWT_SECRET: 'j'.repeat(40), APP_URL: 'https://amv.test', CONNECT_KEY: 'c'.repeat(44),
  AMV_KV: { async get(k){ return m.has(k) ? m.get(k) : null; }, async put(k, v){ m.set(k, v); }, async delete(k){ m.delete(k); },
    async list({ prefix } = {}){ return { keys: [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
  AMV_COUNTER: withAuthOps({ idFromName: n => n, get: n => ({ async fetch(_u, init){
    const b = JSON.parse(init.body || '{}'); const cur = vals.get(n) || 0; const r = (o) => new Response(JSON.stringify(o));
    if (b.op === 'clear') return r({ ok: true });
    if (b.op === 'claim'){ if (vals.get(n)) return r({ claimed: false }); vals.set(n, 1); return r({ claimed: true, owner: n }); }
    if (b.op === 'release'){ vals.delete(n); return r({ ok: true }); }
    if (b.op === 'incr'){ vals.set(n, cur + Number(b.amount || 0)); return r({ value: vals.get(n) }); }
    if (b.op === 'get') return r({ value: cur });
    /* A reserve with a cap is the email budget: refused past the cap, as the
       Durable Object does. */
    if (b.op === 'reserve' && b.cap != null){ if (cur + (b.amount || 0) > b.cap) return r({ allowed: false, value: cur }); vals.set(n, cur + (b.amount || 0)); return r({ allowed: true, value: vals.get(n) }); }
    return r({ allowed: true, value: cur, count: 1 });
  } }) }),
};
const ctx = { waitUntil(){}, passThroughOnException(){} };
let ip = 1;
const call = async (path, body, tok, headers, fixedIp) => {
  const r = await W.default.fetch(new Request('https://api.amv.test' + path, { method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': fixedIp || ('10.7.0.' + (ip++ % 200 + 1)),
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
      ...(tok ? { Authorization: 'Bearer ' + tok } : {}), ...(headers || {}) },
    body: JSON.stringify(body || {}) }), env, ctx);
  return { status: r.status, d: await r.json().catch(() => ({})) };
};
const signup = (email, password) => call('/auth/signup', { email, name: 'Sam', password });

section('3.1.1.2 - fifteen characters, counted as characters');
{
  const r14 = await signup('a14@example.com', 'river stone 42');
  ok(r14.status === 400 && r14.d.code === 'password_too_short' && r14.d.min === 15, 'fourteen characters is refused, and the answer says fifteen', [r14.status, r14.d.code, r14.d.min]);
  /* Eight emoji are sixteen UTF-16 units and eight characters. */
  const emoji8 = '🦊🌲🦉🍄🌙🐝🪵🌾';
  ok(emoji8.length === 16, 'eight emoji are sixteen units by .length (the trap)', emoji8.length);
  const r8 = await signup('emoji8@example.com', emoji8);
  ok(r8.status === 400 && r8.d.code === 'password_too_short', 'and eight of them are eight characters, so refused', [r8.status, r8.d.code]);
  const r15 = await signup('emoji15@example.com', emoji8 + '🦊🌲🦉🍄🌙🐝🪵');
  ok(r15.status === 200, 'fifteen of them are accepted', [r15.status, r15.d.code]);
}

section('3.1.1.2 - no composition rules; long, spaced and any script accepted');
{
  const plain = await signup('plain@example.com', 'correct horse battery staple');
  ok(plain.status === 200, 'lowercase words and spaces, nothing else - accepted', [plain.status, plain.d.code]);
  const long = await signup('long@example.com', 'a quiet morning by the river with tea and a long book to read'.padEnd(64, '.'));
  ok(long.status === 200, 'sixty-four characters accepted', [long.status, long.d.code]);
  const script = await signup('script@example.com', 'мой длинный пароль для работы');
  ok(script.status === 200, 'Cyrillic accepted', [script.status, script.d.code]);
  const cjk = await signup('cjk@example.com', '春眠不覚暁処処聞啼鳥夜来風雨声花落');
  ok(cjk.status === 200, 'and Japanese, counted by character', [cjk.status, cjk.d.code]);
}

section('3.1.1.2 - the most guessed passwords are refused, with the reason');
{
  for (const pw of ['password1234567890', 'qwertyuiopasdfgh', 'aaaaaaaaaaaaaaaaa', 'Football!2024!2024']) {
    const r = await signup('guess-' + pw.length + pw[0] + '@example.com', pw);
    ok(r.status === 400 && r.d.code === 'password_too_common' && /commonly guessed/.test(r.d.error || ''), JSON.stringify(pw) + ' is refused and the answer says why', [r.status, r.d.code]);
  }
}

section('3.1.1.2 - NFC: one password typed two ways is one password');
{
  const composed = 'café au lait every morning', decomposed = 'café au lait every morning';
  ok(composed !== decomposed && composed.normalize('NFC') === decomposed.normalize('NFC'), 'the two spellings differ as strings and are the same text');
  const s = await signup('cafe@example.com', composed);
  ok(s.status === 200, 'signed up typed one way', s.status);
  const l = await call('/auth/login', { email: 'cafe@example.com', password: decomposed });
  ok(l.status === 200 && !!l.d.token, 'signs in typed the other way', [l.status, l.d.code]);
  const acct = await W.DB.get(env, 'acct', 'cafe@example.com');
  ok(acct && acct.pwNfc === 1, 'and the record says it was hashed in NFC', acct && acct.pwNfc);

  /* A record from before: hashed exactly as it was typed, decomposed. */
  const salt = 'legacy-salt-0001';
  const raw = await W._hashPassword(decomposed, salt, 100000);
  await W.DB.put(env, 'acct', 'legacy@example.com', { email: 'legacy@example.com', name: 'Old', provider: 'email', salt, pwHash: raw, pwIter: 100000, pwAlgo: 'pbkdf2-sha256', createdAt: Date.now() - 864e5 });
  const asTyped = await call('/auth/login', { email: 'legacy@example.com', password: decomposed });
  ok(asTyped.status === 200, 'an older record still opens with the password as it was typed', [asTyped.status, asTyped.d.code]);
  const after = await W.DB.get(env, 'acct', 'legacy@example.com');
  ok(after.pwNfc === 1 && after.pwHash !== raw, 'and is rewritten in NFC by that sign-in', [after.pwNfc, after.pwHash === raw]);
  const other = await call('/auth/login', { email: 'legacy@example.com', password: composed });
  ok(other.status === 200, 'after which the other spelling opens it too', [other.status, other.d.code]);
  /* And an older record opened FIRST with the other spelling - before any
     sign-in has rewritten it. */
  await W.DB.put(env, 'acct', 'legacy2@example.com', { email: 'legacy2@example.com', name: 'Old', provider: 'email', salt, pwHash: raw, pwIter: 100000, pwAlgo: 'pbkdf2-sha256', createdAt: Date.now() - 864e5 });
  const first = await call('/auth/login', { email: 'legacy2@example.com', password: composed });
  ok(first.status === 200, 'an older record opens with the other spelling too, the first time', [first.status, first.d.code]);
  const wrong = await call('/auth/login', { email: 'legacy@example.com', password: 'cafe au lait every morning' });
  ok(wrong.status === 401, 'while the same words without the accent do not', wrong.status);
}

section('3.2.2 - a wrong password and an unknown address get the same answer, and attempts are limited');
{
  const wrong = await call('/auth/login', { email: 'plain@example.com', password: 'not the right phrase at all' });
  const none = await call('/auth/login', { email: 'nobody-here@example.com', password: 'not the right phrase at all' });
  ok(wrong.status === none.status && JSON.stringify(wrong.d) === JSON.stringify(none.d), 'the same status and the same words for both', [wrong.status, none.status, wrong.d, none.d]);
  let limited = 0, n = 0;
  for (; n < 30 && !limited; n++) {
    const r = await call('/auth/login', { email: 'plain@example.com', password: 'guess number ' + n + ' of many' }, null, null, '10.66.0.1');
    if (r.status === 429) limited = n + 1;
  }
  ok(limited > 0 && limited <= 100, 'one source guessing one account is stopped (after ' + limited + ' tries; the standard allows at most 100)', limited);
  const right = await call('/auth/login', { email: 'plain@example.com', password: 'correct horse battery staple' }, null, null, '10.66.0.1');
  ok(right.status === 429, 'and the right password from that source waits too - the limit is not a way to test guesses', right.status);
}

section('4.6 - a change to how the account is protected is mailed to its owner');
{
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    if (/api\.resend\.com/.test(String(url))) { sent.push(JSON.parse(String(opts.body))); return new Response('{"id":"em"}', { status: 200 }); }
    return realFetch(url, opts);
  };
  env.EMAIL_API_KEY = 'em-key'; env.RESET_EMAIL_FROM = 'AMV <no-reply@amv.test>';
  env.ADMIN_TOKEN = 'admin-secret-for-this-suite-only-0123456789';
  const adm = { 'X-Admin-Token': env.ADMIN_TOKEN, Authorization: 'Bearer ' + env.ADMIN_TOKEN };
  const r = await call('/auth/admin-reset', { email: 'plain@example.com', password: 'a brand new phrase for sam' }, null, adm);
  ok(r.status === 200, 'the operator resets a password', [r.status, r.d]);
  const mail = sent.find(x => (x.to || []).includes('plain@example.com'));
  ok(!!mail && /AMV support reset your password/.test(mail.subject), 'and the person it belongs to is mailed, saying so', mail && mail.subject);
  ok(mail && /Forgot password\?/.test(mail.text) && /Settings → Account/.test(mail.text) && /Sign out everywhere/.test(mail.text),
     'naming, in the app\'s own words, what to press if it was not them', mail && mail.text);
  ok(mail && /Need help\?/.test(mail.text), 'and how to reach AMV', mail && mail.text);
  ok(mail && !/a brand new phrase/.test(mail.text + mail.html) && !/token=|code:/i.test(mail.text), 'carrying no password, link token or code', true);
  const acct = await W.DB.get(env, 'acct', 'plain@example.com');
  const log = JSON.parse(m.get('alog:plain@example.com') || '[]');
  ok(log.some(e => e.kind === 'password_reset_admin'), 'and it is on their own activity list too', log.map(e => e.kind));
  /* With a support address set, the mail gives it. */
  env.SUPPORT_EMAIL = 'help@amv.test'; sent.length = 0;
  await call('/auth/admin-reset', { email: 'plain@example.com', password: 'and another new phrase' }, null, adm);
  ok(sent[0] && /help@amv\.test/.test(sent[0].text), 'a support address, where one is set, is in the mail', sent[0] && sent[0].text);
  /* Notices have their own budget: a burst of them - somebody with a stolen
     session adding and removing passkeys - cannot spend the budget a reset
     code needs, so the owner can still get back in that day. */
  for (let i = 0; i < 14; i++) await call('/auth/admin-reset', { email: 'plain@example.com', password: 'yet another new phrase ' + i }, null, adm);
  sent.length = 0;
  const rr = await call('/auth/reset', { email: 'plain@example.com' });
  ok(rr.status === 200 && sent.some(x => (x.to || []).includes('plain@example.com') && !/security alert/i.test(x.subject)),
     'after sixteen security notices in a day, a reset email still goes out', [rr.status, sent.map(x => x.subject)]);
  globalThis.fetch = realFetch; void acct;
}

section('4.6 - every kind, in every language, reads as a whole sentence');
{
  const bad = [];
  for (const kind of W.SECURITY_NOTICE_KINDS) for (const L of W.EMAIL_LANGS) {
    const mail = W._securityNoticeMail({ APP_URL: 'https://amv.test' }, kind, { at: Date.now(), kind, dev: 'Chrome on Mac', country: 'ES', count: '7' }, L);
    const all = mail.subject + mail.text;
    if (/\{[a-z]+\}/.test(all) || !mail.subject || mail.text.split('\n').filter(Boolean).length < 5) bad.push([kind, L]);
    if (L !== 'en' && W.SECURITY_WORDS['sec.' + kind][L] === W.SECURITY_WORDS['sec.' + kind].en) bad.push([kind, L, 'english']);
  }
  ok(bad.length === 0, W.SECURITY_NOTICE_KINDS.size + ' kinds x ' + W.EMAIL_LANGS.size + ' languages, each filled in and translated', bad.slice(0, 6));
  const keys = Object.keys(W.SECURITY_WORDS).filter(k => Object.keys(W.SECURITY_WORDS[k]).length !== W.EMAIL_LANGS.size);
  ok(keys.length === 0, 'every sentence has all ' + W.EMAIL_LANGS.size + ' languages', keys);
  const ar = W._securityNoticeMail({}, 'mfa_off', { at: 0, kind: 'mfa_off' }, 'ar');
  ok(/dir="rtl"/.test(ar.html), 'Arabic is laid out right to left', true);
  /* Every kind that is mailed is also named on the activity screen. */
  const app = readFileSync(join(ROOT, 'app.js'), 'utf8');
  const missing = [...W.SECURITY_NOTICE_KINDS].filter(k => !new RegExp('\\b' + k + ':\\s*\\[').test(app));
  ok(missing.length === 0, 'and each has a label on the activity screen', missing);
}

report();
done();
