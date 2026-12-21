/* PASSWORD RESET - end to end.

   This flow was completely dead:
     1. No email provider was configured, so nothing ever sent.
     2. The app still said "Reset link sent! Check your inbox." - a lie.
     3. The email linked to <worker>/reset?token=... and that route DID NOT
        EXIST, so even a delivered email led to a 404.

   Nobody could ever recover an account. These tests make sure that can't
   silently happen again. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');

const src = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'reset.harness.mjs');
writeFileSync(harness, src +
  '\nexport { authSignup, authLogin, authReset, authResetConfirm, authAdminReset, authResetStatus, resetPage, authResetCode, authResetVerify, authRefresh, _issuedBeforeReset };\n');
const W = await import(harness + '?t=' + Date.now());

const store = new Map();
const mkEnv = (extra = {}) => ({
  JWT_SECRET: 'test-secret',
  ADMIN_TOKEN: 'admin-secret',
  AMV_KV: {
    async get(k) { return store.has(k) ? store.get(k) : null; },
    async put(k, v) { store.set(k, v); },
    async delete(k) { store.delete(k); },
    async list({ prefix }) {
      return { keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })) };
    }
  },
  ...extra
});

const post = (path, body, env) => new Request('https://api.amv.dev' + path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body)
});
// admin endpoints take the token in the X-Admin-Token HEADER (never the body)
const adminPost = (path, body, adminTok) => new Request('https://api.amv.dev' + path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(adminTok != null ? { 'X-Admin-Token': adminTok } : {}) },
  body: JSON.stringify(body)
});

/* ── Set up a real account ─────────────────────────────────────────────── */
section('Setup: a real account exists');
let env = mkEnv();
let r = await W.authSignup(post('/auth/signup',
  { name: 'Valeria', email: 'amarotovaleria@gmail.com', password: 'originalPass123' }), env);
let d = await r.json();
ok(r.status < 400 && !d.error, 'account created', d.error);

r = await W.authLogin(post('/auth/login',
  { email: 'amarotovaleria@gmail.com', password: 'originalPass123' }), env);
ok((await r.json()).token, 'can log in with the original password');

/* ── The honest failure: no email provider ─────────────────────────────── */
section('No email provider: we must NOT claim an email was sent');

r = await W.authReset(post('/auth/reset', { email: 'amarotovaleria@gmail.com' }), env);
d = await r.json();
ok(d.ok === true, 'the request succeeds (never leaks which emails exist)');
ok(d.sent === false, 'but it reports sent:false - nothing actually went out', d.sent);

const status = await (await W.authResetStatus(post('/auth/reset/status', {}), env)).json();
ok(status.emailConfigured === false, 'the app can ask whether reset even works');

/* ── With a provider configured, an email really sends ─────────────────── */
section('With EMAIL_API_KEY + RESET_EMAIL_FROM: a real email goes out');

const emails = [];
globalThis.fetch = async (url, opts) => {
  emails.push({ url: String(url), body: JSON.parse(opts.body) });
  return { ok: true, status: 200, json: async () => ({ id: 'e1' }) };
};

env = mkEnv({ EMAIL_API_KEY: 'resend-key', RESET_EMAIL_FROM: 'AMV <noreply@amv.ai>' });
r = await W.authReset(post('/auth/reset', { email: 'amarotovaleria@gmail.com' }), env);
d = await r.json();
ok(d.sent === true, 'sent:true - an email genuinely went out', d.sent);
ok(emails.length === 1, 'the email provider was actually called', emails.length);
ok(emails[0].body.to?.[0] === 'amarotovaleria@gmail.com', 'addressed to the right person', emails[0].body.to);

const link = (emails[0].body.text || '').match(/https?:\/\/\S+/)?.[0] || '';
ok(/\/reset\?token=/.test(link), 'the email contains a /reset?token=... link', link);

const st2 = await (await W.authResetStatus(post('/auth/reset/status', {}), env)).json();
ok(st2.emailConfigured === true, 'status reports reset is available');

/* ── The link must actually LOAD (it used to 404) ──────────────────────── */
section('The reset link actually works (it used to 404)');

const token = new URL(link).searchParams.get('token');
ok(!!token, 'a token is present in the link');

const pageResp = await W.resetPage(new Request(link), env);
const pageHtml = await pageResp.text();
ok(pageResp.status === 200, 'GET /reset returns 200 - not a 404', pageResp.status);
ok(/Set a new password/i.test(pageHtml), 'it serves a real "set a new password" page');
ok(pageHtml.includes(token), 'the page carries the token through');
ok(/\/auth\/reset\/confirm/.test(pageHtml), 'and posts to the confirm endpoint');
/* The minimum it states is the server's for THIS account: it said 8 to every
   account while the server refused anything under 15 for a password-only one
   (audit Oct 26 #36). */
ok(/placeholder="At least 15 characters"/.test(pageHtml) && /var MIN\s*=\s*15;/.test(pageHtml),
   'a password-only account is told 15 (owner decision #43) - what the server will check', (pageHtml.match(/placeholder="[^"]*"/) || [''])[0]);
{
  const key = [...store.keys()].find(k => /acct.*amarotovaleria/.test(k));
  const acct = JSON.parse(store.get(key)); acct.totp = { on: true }; store.set(key, JSON.stringify(acct));
  const withApp = await (await W.resetPage(new Request(link), env)).text();
  ok(/placeholder="At least 8 characters"/.test(withApp) && /var MIN\s*=\s*8;/.test(withApp), 'one with an authenticator app is told 8', (withApp.match(/placeholder="[^"]*"/) || [''])[0]);
  delete acct.totp; store.set(key, JSON.stringify(acct));
  const noToken = await (await W.resetPage(new Request('https://api.amv.dev/reset'), env)).text();
  ok(/var MIN\s*=\s*15;/.test(noToken), 'and with no account to look at, the password-only 15 is stated', true);
}

/* ── Completing the reset ──────────────────────────────────────────────── */
section('Setting a new password, and it actually works');

r = await W.authResetConfirm(post('/auth/reset/confirm', { token, password: 'brandNewPass456' }), env);
d = await r.json();
ok(d.ok, 'the password is updated');
/* The link came to the inbox, so this device has proved the address and
   signs straight in. Since Oct 31 (owner decision) another device does too:
   the emailed code is only for an account under a run of wrong passwords. */
const resetDevice = d.deviceToken;

r = await W.authLogin(post('/auth/login', { email: 'amarotovaleria@gmail.com', password: 'brandNewPass456', deviceToken: resetDevice }), env);
ok((await r.json()).token, 'you CAN log in with the new password');
r = await W.authLogin(post('/auth/login', { email: 'amarotovaleria@gmail.com', password: 'brandNewPass456' }), env);
d = await r.json();
ok(d.token && !d.needsCode, 'and another device signs in with the new password too', d);

r = await W.authLogin(post('/auth/login', { email: 'amarotovaleria@gmail.com', password: 'originalPass123' }), env);
ok(!(await r.json()).token, 'the OLD password no longer works');

section('Reset tokens are single-use and bounded');
r = await W.authResetConfirm(post('/auth/reset/confirm', { token, password: 'thirdPass789' }), env);
d = await r.json();
ok(!!d.error, 'the same token cannot be reused', d);

r = await W.authResetConfirm(post('/auth/reset/confirm', { token: 'made-up-token', password: 'whatever123' }), env);
ok(!!(await r.json()).error, 'a forged token is rejected');

r = await W.authResetConfirm(post('/auth/reset/confirm', { token, password: 'short' }), env);
ok(!!(await r.json()).error, 'a weak password is rejected');

section('Build 26 A198: a used or expired link says so first, with one way on');
{
  const withHome = Object.assign({}, env, { APP_URL: 'https://amv.test' });
  const gone = await W.resetPage(new Request('https://api.amv.dev/reset?token=' + token), withHome);
  const html = await gone.text();
  ok(gone.status === 410 && /This reset link has expired/.test(html), 'the used link opens on "This reset link has expired" (410), not on the form', gone.status);
  ok(!/Set a new password/i.test(html) && !/auth\/reset\/confirm/.test(html), 'no password form is offered for a link that cannot work', '');
  const links = html.match(/<a [^>]*href="([^"]*)"[^>]*>([^<]*)</g) || [];
  ok(links.length === 1 && /href="https:\/\/amv\.test\/\?forgot=1"/.test(links[0]) && />Send me a new link</.test(links[0]), 'one button, and it goes straight to asking for a new email', links);
  ok(!/amarotovaleria/.test(html), 'and it names no account', '');
}

section('Build 21 audit AMV21-01: one link, one password change - even when two submissions overlap');
{
  store.set('reset:race-token-1', JSON.stringify({ email: 'amarotovaleria@gmail.com', at: Date.now() }));
  const [a, b] = await Promise.all([
    W.authResetConfirm(post('/auth/reset/confirm', { token: 'race-token-1', password: 'raceWinnerPass-111' }), env),
    W.authResetConfirm(post('/auth/reset/confirm', { token: 'race-token-1', password: 'raceOtherPass-222' }), env),
  ]);
  const da = await a.json(), db = await b.json();
  const oks = [da, db].filter(x => x.ok).length, used = [da, db].filter(x => x.code === 'reset_used').length;
  ok(oks === 1 && used === 1, 'exactly one submission changes the password; the other is told the link was already used', { da, db });
  const winner = da.ok ? 'raceWinnerPass-111' : 'raceOtherPass-222', loser = da.ok ? 'raceOtherPass-222' : 'raceWinnerPass-111';
  const lw = await (await W.authLogin(post('/auth/login', { email: 'amarotovaleria@gmail.com', password: winner, deviceToken: (da.ok ? da : db).deviceToken }), env)).json();
  const ll = await (await W.authLogin(post('/auth/login', { email: 'amarotovaleria@gmail.com', password: loser }), env)).json();
  ok(lw.token && !ll.token, 'the password that took is the one that was confirmed - not whichever came last', { winner: !!lw.token, loser: !!ll.token });
  const again = await (await W.authResetConfirm(post('/auth/reset/confirm', { token: 'race-token-1', password: 'thirdTryPass-333' }), env)).json();
  ok(!again.ok, 'and the spent link stays spent on a later retry', again);
}

section('Build 21 audit AMV21-01: a link in the old format is refused, not honoured unchecked');
{
  store.set('reset:old-format-token', 'amarotovaleria@gmail.com');
  const d0 = await (await W.authResetConfirm(post('/auth/reset/confirm', { token: 'old-format-token', password: 'oldFormatPass-444' }), env)).json();
  ok(!d0.ok && /invalid or has expired/.test(d0.error || ''), 'an old-format record is treated as expired', d0);
}

section('Build 21 audit AMV21-02: a failure tidying up after the change still signs other sessions out');
{
  store.set('reset:cleanup-token', JSON.stringify({ email: 'amarotovaleria@gmail.com', at: Date.now() + 1000 }));
  const flaky = Object.assign({}, env, { AMV_KV: Object.assign({}, env.AMV_KV, {
    async delete(k) { if (String(k).startsWith('reset:')) throw new Error('storage down'); return env.AMV_KV.delete(k); },
  }) });
  const r1 = await W.authResetConfirm(post('/auth/reset/confirm', { token: 'cleanup-token', password: 'afterCleanupPass-555' }), flaky);
  const d1 = await r1.json();
  ok(r1.status === 200 && d1.ok === true && d1.sessionsRevoked === true, 'the change is reported as done, with other sessions signed out', { status: r1.status, d1 });
  const d2 = await (await W.authResetConfirm(post('/auth/reset/confirm', { token: 'cleanup-token', password: 'sneakyPass-666' }), env)).json();
  ok(!d2.ok, 'and the link it could not delete is still spent', d2);
}

section('Build 21 audit AMV21-02: with both revocation stores down, an old session still ends at its next renewal');
{
  /* A session from before the reset, holding a refresh token. */
  const pre = await (await W.authLogin(new Request('https://api.amv.dev/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.42' }, body: JSON.stringify({ email: 'amarotovaleria@gmail.com', password: 'afterCleanupPass-555' }) }), env)).json();
  ok(!!pre.refreshToken, 'a session from before the change, with its renewal token', Object.keys(pre));
  /* The reset, with the token epoch unwritable: revocation fails. */
  store.set('reset:revoke-down', JSON.stringify({ email: 'amarotovaleria@gmail.com', at: Date.now() + 2000 }));
  const down = Object.assign({}, env, { AMV_KV: Object.assign({}, env.AMV_KV, {
    async put(k, v, o) { if (String(k).startsWith('tokepoch:')) throw new Error('storage down'); return env.AMV_KV.put(k, v, o); },
  }) });
  /* From its own address, so the rate limit later sections rely on is untouched. */
  const own = (path, body) => new Request('https://api.amv.dev' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.42' }, body: JSON.stringify(body) });
  const rr = await (await W.authResetConfirm(own('/auth/reset/confirm', { token: 'revoke-down', password: 'afterOutagePass-777' }), down)).json();
  ok(rr.ok === true && rr.sessionsRevoked === false && /could not sign out/.test(rr.note || ''), 'the reset is done and says the sign-out did not complete', rr);
  /* The old session tries to renew, storage now healthy or not. */
  const ref = (t) => new Request('https://api.amv.dev/auth/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: t }) });
  const r1 = await W.authRefresh(ref(pre.refreshToken), env);
  const d1 = await r1.json();
  ok(r1.status === 401 && d1.code === 'password_changed', 'the old session cannot renew: it was issued before the password changed', { status: r1.status, d1 });
  /* A sign-in with the new password renews normally. */
  const post2 = await (await W.authLogin(own('/auth/login', { email: 'amarotovaleria@gmail.com', password: 'afterOutagePass-777', deviceToken: rr.deviceToken }), env)).json();
  const r2 = await W.authRefresh(ref(post2.refreshToken), env);
  const d2 = await r2.json();
  ok(r2.status === 200 && !!(d2.token || d2.accessToken), 'while a sign-in after the change renews as usual', { status: r2.status, keys: Object.keys(d2) });
  /* The same-second rule: a whole-seconds token from the reset's own second is not refused. */
  const at = 1_700_000_000_500;
  ok(W._issuedBeforeReset({ iat: 1_699_999_999 }, { pwResetAt: at }) === true && W._issuedBeforeReset({ iat: 1_700_000_000 }, { pwResetAt: at }) === false
     && W._issuedBeforeReset({ iam: at - 1 }, { pwResetAt: at }) === true && W._issuedBeforeReset({ iam: at + 1 }, { pwResetAt: at }) === false,
     'a token is judged by its milliseconds, or by the end of its second when it carries only seconds', true);
}

/* ── Owner escape hatch ────────────────────────────────────────────────── */
section('Owner escape hatch: you can never be permanently locked out');

r = await W.authAdminReset(adminPost('/auth/admin-reset',
  { email: 'amarotovaleria@gmail.com', password: 'ownerSetPass999' }, 'admin-secret'), env);
ok((await r.json()).ok, 'the owner can set a password directly with ADMIN_TOKEN');

/* Accepted at once - and, where email reaches people, the emailed code still
   follows on a device that has not proved itself, because the operator setting
   a password is not the person proving they hold the inbox. */
r = await W.authLogin(post('/auth/login', { email: 'amarotovaleria@gmail.com', password: 'ownerSetPass999' }), env);
d = await r.json();
ok(r.status === 200 && (d.token || d.needsCode), 'and that password works immediately', d);

r = await W.authAdminReset(adminPost('/auth/admin-reset',
  { email: 'amarotovaleria@gmail.com', password: 'hackerPass123' }, 'WRONG'), env);
/* 403, not 401: every admin-token refusal in the product now answers the
   same way, and it has to be 403 because the app treats a 401 on a
   non-/auth call as an expired session and signs the person out. The
   operator's session is fine; their admin token is not. The reasoning is
   written out once, in admin-security.test.mjs. */
ok(r.status === 403, 'a wrong admin token is rejected', r.status);

r = await W.authAdminReset(adminPost('/auth/admin-reset',
  { email: 'amarotovaleria@gmail.com', password: 'hackerPass123' }), env);
ok(r.status === 403, 'no admin token is rejected', r.status);

/* ═══ THE 6-DIGIT CODE FLOW ══════════════════════════════════════════════ */
section('Code flow: email → 6-digit code → new password');

env = mkEnv({ EMAIL_API_KEY: 'k', RESET_EMAIL_FROM: 'AMV <no@amv.ai>' });
const codeEmails = [];
globalThis.fetch = async (url, opts) => {
  codeEmails.push(JSON.parse(opts.body));
  return { ok: true, status: 200, json: async () => ({ id: 'e' }) };
};

r = await W.authResetCode(post('/auth/reset/code', { email: 'amarotovaleria@gmail.com' }), env);
d = await r.json();
ok(d.ok && d.sent === true, 'a code email is sent', d);
ok(d.emailConfigured === true, 'and it reports email IS configured');

const sentCode = (codeEmails[0].text || '').match(/\b(\d{6})\b/)?.[1];
ok(!!sentCode, 'the email contains a 6-digit code', sentCode);

section('Code flow: wrong codes are rejected and limited');
r = await W.authResetVerify(post('/auth/reset/verify', { email: 'amarotovaleria@gmail.com', code: '000000' }), env);
d = await r.json();
ok(!!d.error && /attempts left/i.test(d.error), 'a wrong code says how many tries remain', d.error);

for (let i = 0; i < 4; i++) {
  r = await W.authResetVerify(post('/auth/reset/verify', { email: 'amarotovaleria@gmail.com', code: '000001' }), env);
}
d = await r.json();
ok(r.status === 429 || /too many/i.test(d.error || ''), 'brute force is cut off after 5 tries', d.error);

section('Code flow: the right code lets you set a new password');
// request a fresh code (the old one was destroyed by the brute-force guard)
codeEmails.length = 0;
await W.authResetCode(post('/auth/reset/code', { email: 'amarotovaleria@gmail.com' }), env);
const good = (codeEmails[0].text || '').match(/\b(\d{6})\b/)[1];

r = await W.authResetVerify(post('/auth/reset/verify', { email: 'amarotovaleria@gmail.com', code: good }), env);
d = await r.json();
ok(d.ok && !!d.token, 'the correct code returns a one-time token');

r = await W.authResetConfirm(post('/auth/reset/confirm', { token: d.token, password: 'codeFlowPass123' }), env);
d = await r.json();
ok(d.ok, 'the new password is set', d);

r = await W.authLogin(post('/auth/login', { email: 'amarotovaleria@gmail.com', password: 'codeFlowPass123', deviceToken: d.deviceToken }), env);
ok((await r.json()).token, 'and you can log in with it');

section('Code flow: a used code cannot be replayed');
r = await W.authResetVerify(post('/auth/reset/verify', { email: 'amarotovaleria@gmail.com', code: good }), env);
ok(!!(await r.json()).error, 'the same code cannot be used twice');

section('Code flow: no account enumeration');
r = await W.authResetCode(post('/auth/reset/code', { email: 'nobody@nowhere.com' }), env);
d = await r.json();
ok(d.ok === true, 'an unknown email still returns ok (cannot be used to discover accounts)', d);

section('Setup: the API KEY alone is enough to get started');

const onlyKey = mkEnv({ EMAIL_API_KEY: 'k' });   // no RESET_EMAIL_FROM
const sentFrom = [];
globalThis.fetch = async (url, opts) => {
  sentFrom.push(JSON.parse(opts.body));
  return { ok: true, status: 200, json: async () => ({ id: 'e' }) };
};
await W.authSignup(post('/auth/signup', { name: 'V', email: 'onlykey@test.com', password: 'pass12345-long-enough' }), onlyKey);
r = await W.authResetCode(post('/auth/reset/code', { email: 'onlykey@test.com' }), onlyKey);
d = await r.json();
ok(d.emailConfigured === true, 'EMAIL_API_KEY alone counts as configured', d);
ok(d.sent === true, 'and the email actually sends', d);
ok(/resend\.dev/.test(sentFrom[0].from || ''), 'it falls back to Resend"s no-setup sender', sentFrom[0].from);
ok(d.usingDefaultSender !== false, 'and reports it is using the default sender');

const st = await (await W.authResetStatus(post('/auth/reset/status', {}), onlyKey)).json();
ok(st.usingDefaultSender === true, 'status flags the default sender (only reaches YOUR address)');

section('Reset requests are rate limited (no inbox bombing)');

const rlEnv = mkEnv({ EMAIL_API_KEY: 'k' });
await W.authSignup(post('/auth/signup', { name: 'V', email: 'rl@test.com', password: 'pass12345' }), rlEnv);
let limited = null;
for (let i = 0; i < 7; i++) {
  const rr = await W.authResetCode(post('/auth/reset/code', { email: 'rl@test.com' }), rlEnv);
  const dd = await rr.json();
  if (dd.rateLimited) { limited = i; break; }
}
ok(limited !== null && limited <= 5, 'it cuts off after ~5 requests per hour', limited);

const rlResp = await (await W.authResetCode(post('/auth/reset/code', { email: 'rl@test.com' }), rlEnv)).json();
ok(rlResp.ok === true, 'even when rate limited it returns ok (no account enumeration)', rlResp);

section('One sender cannot bomb a thousand different inboxes');
{
  /* THE PER-EMAIL LIMIT DOES NOT BOUND THE SENDER, AND ITS COMMENT SAID IT DID.

     "bomb a real person's inbox with reset codes, or burn through your email
     quota" - per-email stops the first and cannot stop the second. A list of
     real addresses is a separate bucket per address, each politely under its
     own cap of five, and every one of them sends. One source, a thousand
     inboxes, no limit ever reached.

     Per-email stays exactly as it was: it is what stops one attacker locking
     every account out of reset by exhausting something shared. This is the
     other dimension, on the sender. */
  const bombEnv = mkEnv({ EMAIL_API_KEY: 'k', RESET_EMAIL_FROM: 'AMV <no@amv.dev>' });
  let sent = 0, refused = 0;
  const fromOneSource = (body) => new Request('https://api.amv.dev/auth/reset/code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.9' },
    body: JSON.stringify(body),
  });
  /* A different address every time, so the per-email limit is never the thing
     that refuses - if it were, this would pass without the new limit existing. */
  for (let i = 0; i < 90; i++) {
    const d = await (await W.authResetCode(fromOneSource({ email: 'victim' + i + '@test.com' }), bombEnv)).json();
    if (d.rateLimited) refused++; else sent++;
  }
  ok(refused > 0, 'a single source is cut off before ninety different inboxes', { sent, refused });
  ok(sent <= 60, 'and stopped at the ceiling rather than somewhere above it', sent);

  /* The refusal must look like every other refusal here. A distinguishable
     answer would turn this limit into the account-enumeration oracle the
     per-email one is careful not to be. */
  const d2 = await (await W.authResetCode(fromOneSource({ email: 'someone-else@test.com' }), bombEnv)).json();
  ok(d2.ok === true, 'and still answers ok, revealing nothing about any address', d2);
  ok(d2.sent === false, 'while being honest that nothing was sent', d2);

  /* A DIFFERENT SENDER IS NOT AFFECTED. A ceiling that leaks across sources is
     a denial of service written by the person adding the rate limit - one
     attacker would lock out password reset for the whole internet. */
  const other = new Request('https://api.amv.dev/auth/reset/code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.7' },
    body: JSON.stringify({ email: 'innocent@test.com' }),
  });
  const d3 = await (await W.authResetCode(other, bombEnv)).json();
  ok(d3.rateLimited !== true, 'somebody else on another address is unaffected', d3);
}

report();
done();
