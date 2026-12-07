/* =====================================================================
   SIGNED TOKENS - hardened HS256 JWT
   - Standards-compliant JWT (header.payload.signature), URL-safe base64
   - Constant-time signature comparison (no timing leak)
   - Short-lived ACCESS tokens (default 1h) + long-lived REFRESH tokens (30d)
   - Token versioning (ver) + per-user revocation via KV ("token epoch")
   - Algorithm is pinned to HS256 in verify (prevents alg-confusion / "none")
   ===================================================================== */
const JWT_ALG = 'HS256';
const ACCESS_TTL_MS  = 60 * 60 * 1000;          // 1 hour
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const TOKEN_VER = 1;                             // bump to invalidate all old tokens

// URL-safe base64 (no '+', '/', '=') - proper JWT encoding
function b64urlEncode(bytes) {
  let bin = '';
  const arr = (bytes instanceof Uint8Array) ? bytes : new TextEncoder().encode(bytes);
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlDecodeToString(str) {
  str = str.replace(/-/g, '+').replace(/_/g, '/');
  while (str.length % 4) str += '=';
  const bin = atob(str);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
function b64urlDecodeToBytes(str) {
  str = str.replace(/-/g, '+').replace(/_/g, '/');
  while (str.length % 4) str += '=';
  const bin = atob(str);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}
// Constant-time byte comparison - defeats timing attacks
/* Parse, or say you could not. Used where a throw would be worse than a null:
   a webhook body arriving malformed should become a clean refusal, not an
   exception thrown from inside the signature check before the handler's own
   guarded parse can answer 400. */
function _safeJson(txt) {
  try { return JSON.parse(txt); } catch (e) { return null; }
}

/* BYTES, COMPARED AS BYTES (Build 16 audit SEC-09). This XORed whatever it
   was handed, and SCIM handed it two hex STRINGS: "a" ^ "f" is 0 in
   JavaScript, so every letter compared equal to every other letter, and a
   token whose hash differed only in its letters was accepted. A string is
   now turned into its bytes first, anything that is neither bytes nor text
   is refused, and the comparison runs over byte values only. */
function _tseBytes(v) {
  if (v instanceof Uint8Array) return v;
  if (typeof v === 'string') return new TextEncoder().encode(v);
  if (v instanceof ArrayBuffer) return new Uint8Array(v);
  return null;
}
function timingSafeEqual(a, b) {
  const x = _tseBytes(a), y = _tseBytes(b);
  if (!x || !y || x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
async function _hmacKey(secret) {
  // FAIL CLOSED: never fall back to a public/default signing key. A missing
  // JWT_SECRET must break token signing and verification (no tokens issued, all
  // verification returns null → 401) rather than silently signing with a key an
  // attacker could know and use to forge tokens for any account.
  if (!secret) throw new Error('JWT_SECRET is not configured - refusing to sign or verify tokens');
  return crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']
  );
}
// Per-user token epoch: raising it revokes all that user's tokens.
/* WHERE IT IS HELD. With the Durable Object bound (every real deployment),
   the per-account object 'auth:<email>' is the authority - see authGet in
   07-atomic-counters.js for why KV was not enough. KV is still written, so a
   backup carries the number and a deployment without the object still works,
   and it is read once per account to seed the object. Every failure throws:
   the caller refuses, it never guesses. */
const _authName = (email) => 'auth:' + String(email).toLowerCase();
/* If the revocation object cannot be confirmed, token parsing may retain a
   degraded state for access-reducing operations, but requireUser refuses
   authenticated data and action routes. A stale KV number is not proof that
   a session has not been revoked. This availability tradeoff is intentional. */
/* Both are read, in parallel, every time, and the higher wins. Reading the
   object alone was the first version, and its own test found the hole: a
   revocation made while the object was down lands in KV only, and when the
   object came back it still held the lower number - so the revoked session
   worked again. KV ahead of the object raises the object (authSeed), and the
   KV read costs what verifyToken already paid before the object existed. */
async function _authState(env, email, sid) {
  if (!env.AMV_COUNTER) return { epoch: await _tokenEpochKV(env, email), ended: false };
  const kvP = _tokenEpochKV(env, email);           // throws on failure, as always
  let s = null, why = '';
  try {
    s = await counter(env, _authName(email), { op: 'authGet', sid: sid || '', strict: true });
    if (!s || !Number.isSafeInteger(s.epoch) || s.epoch < 0) { why = 'the revocation object answered without an epoch'; s = null; }
  } catch (e) { why = String((e && e.message) || e); s = null; }
  const kv = await kvP;
  if (!s) {
    try { audit(env, 'revocation_degraded', { error: why.slice(0, 120) }); } catch(_) { /* logging: it never decides anything */ }
    try { await alertOnce(env, 'revocation_degraded', 'The account revocation object could not be read. Authenticated data and action requests are refused until authority recovers; only access-reducing operations remain eligible.', 15); } catch (_) { /* logging: it never decides anything */ }
    return { epoch: kv, ended: false, degraded: true };
  }
  if (!s.seeded || kv > s.epoch) {
    try { await counter(env, _authName(email), { op: 'authSeed', floor: kv, strict: true }); } catch(e) { /* seeded at the next read; the answer below already takes the higher epoch */ }
  }
  return { epoch: Math.max(kv, s.epoch), ended: !!s.ended };
}
/* An unconfirmed session is not authority to read private data or act.
   New routes fail closed by default instead of depending on an ever-growing
   blacklist. Explicit access-reducing actions may remain available. This is
   a deliberate availability tradeoff: an authority outage returns 503 rather
   than trusting a potentially revoked token and a stale KV epoch. */
/* The routes as the router names them (29-router.js). The audit's first
   draft named /auth/sessions/end, which does not exist, so ending a session
   was refused in exactly the outage where somebody most needs to (Nov 15). */
const REVOCATION_ACCESS_REDUCING = new Set(['/auth/logout', '/v1/sessions/end', '/v1/keys/revoke']);
function _revocationRefusal() {
  return Object.assign(new Error('revocation unconfirmed'), { amvRefusal: {
    status: 503, body: { error: 'AMV could not confirm your sign-in is still current. This request was not authorized. Please try again shortly.',
                         code: 'auth_unconfirmed' } } });
}
/* A VERIFIER WHOSE CALLER CANNOT FORGET THE OUTAGE RULE (Build 16 audit
   SEC-04). verifyToken marks a token checked against the KV epoch alone, and
   only requireUser read the mark - the operator's user list, renewing a
   session and device trust called verifyToken directly and took the token
   as good while the revocation object was down. Anything that grants (data,
   a fresh pair, a skipped second step, an undo) goes through this, which
   refuses an unconfirmed token as a short wait rather than a sign-out. Only
   the access-reducing routes (signing out) keep the plain verifier. */
async function verifyCurrentToken(token, secret, env, typ) {
  const data = await verifyToken(token, secret, env, typ);
  if (data && data._revUnconfirmed) throw _revocationRefusal();
  return data;
}
function _revocationMustBeSure(request) {
  try { return !REVOCATION_ACCESS_REDUCING.has(new URL(request.url).pathname); } catch (e) { return true; }
}

async function _tokenEpoch(env, email) { return (await _authState(env, email)).epoch; }
/* One sign-in ended, from the device list, by signing out, or because its
   renewal token was reused. The record goes from KV (the device list) and the
   session is marked ended in the object, which is what verifyToken asks.
   The object failing is said, not swallowed: the KV delete still ends it
   within about a minute, which is how it worked before. */
/* Says whether the ending is CONFIRMED (Build 16 audit SEC-05): `ended` when
   the revocation object recorded it - the one place verifyToken asks - or,
   with no object bound, when the device record was deleted. Anything less is
   `pending`, and the caller must not tell the person it is done. */
async function _sessEnd(env, email, sid) {
  if (!email || !sid) return { ended: false, pending: false };
  let kvGone = true;
  try { await env.AMV_KV.delete(_sessKey(email, sid)); } catch (e) { kvGone = false; }
  if (env.AMV_COUNTER) {
    try {
      const r = await counter(env, _authName(email), { op: 'authEndSession', sid, ttlMs: REFRESH_TTL_MS, floor: await _tokenEpochKV(env, email), strict: true });
      if (!(r && r.ended === true && r.sid === String(sid).slice(0, 64))) throw new Error('the revocation object did not confirm the ending');
      return { ended: true };
    } catch (e) {
      audit(env, 'session_end_slow', { email, error: String((e && e.message) || e).slice(0, 120) });
      return { ended: false, pending: true };
    }
  }
  return kvGone ? { ended: true } : { ended: false, pending: true };
}
async function _tokenEpochKV(env, email) {
  /* A READ THAT FAILED IS NOT THE ANSWER ZERO.

     This used to catch any storage error and return 0. verifyToken compares
     the token's epoch against what comes back, so while the read was failing
     every token issued before the first revocation matched and verified. The
     two things that increment this epoch are a password reset and signing out
     everywhere - which is to say, the window where it fails open is exactly
     the window after somebody's account was compromised, and the sessions
     they had just revoked would be live again.

     So a failure is a failure. It throws, and the caller refuses rather than
     guessing. Refusing on a storage blip signs people out, which is annoying
     and recoverable; the other way round hands a stolen session back, which
     is not. */
  const v = await env.AMV_KV.get(`tokepoch:${email}`);
  return v ? parseInt(v, 10) || 0 : 0;
}
  /* A password that changed and sessions that did not is a half-done job, and
     the half that did not happen is the half that matters after a compromise.
     It is not a reason to fail the reset - the new password is already
     written, and telling them it failed would send them to try again with a
     credential that no longer works. So it is said instead: audited, alerted,
     and named in the answer, so nobody walks away believing the old sessions
     are gone when they are not. */
async function _revokeOrSay(env, email, where) {
  try { await revokeUserTokens(env, email); return true; }
  catch (e) {
    audit(env, 'token_revoke_failed', { email, where, error: String((e && e.message) || e) });
    try { await alertOnce(env, 'token_revoke_failed',
      'A password change could not sign existing sessions out. Storage may be unhealthy; sessions issued before the change are still valid.', 30); } catch (_) { /* logging: it never decides anything */ }
    return false;
  }
}

/* ISSUED BEFORE THE PASSWORD CHANGED (Build 21 audit AMV21-02). A password
   reset raises the token epoch in the revocation object and in KV; with both
   down, every session from before the reset stayed signed in, and nothing
   tried again. The reset's own locked write - which DID happen, or the reset
   would have said so - stamps the account with `pwResetAt`. Renewal reads it:
   a refresh token issued before that moment is refused, so a session that
   outlived a failed revocation ends at its next renewal (an access token
   lives one hour) with no retry queue to lose. The stamp is the record. A
   token that carries only whole seconds is judged by the end of its second,
   so one issued just after the reset, in the same second, is never refused. */
function _issuedBeforeReset(data, acct) {
  const at = acct && +acct.pwResetAt || 0;
  if (!at || !data) return false;
  const ms = Number.isFinite(data.iam) ? data.iam : ((data.iat || 0) + 1) * 1000;
  return ms < at;
}
async function revokeUserTokens(env, email) {
  /* Whether the revocation object took it (Build 17 audit D17-003): the KV
     epoch below is raised either way, but only the object's word is
     confirmation that every sign-in has ended. */
  let confirmed = false;
  if (env.AMV_COUNTER) {
    /* Raised in the object first - that is the moment it takes effect - then
       copied to KV, which is what the fallback reads, so the two agree. If
       the object cannot take it, KV alone is raised (the old behaviour) and
       said - a revocation is never dropped because one store was down. */
    const floor = await _tokenEpochKV(env, email);
    let next = floor + 1;
    try {
      const r = await counter(env, _authName(email), { op: 'authRevokeAll', floor, strict: true });
      if (!r || typeof r.epoch !== 'number' || r.revoked !== true) throw new Error('the revocation object did not confirm the revocation');
      next = r.epoch; confirmed = true;
    } catch (e) {
      audit(env, 'revocation_degraded', { email, where: 'revoke', error: String((e && e.message) || e).slice(0, 120) });
    }
    await env.AMV_KV.put(`tokepoch:${email}`, String(next));
  } else {
    const cur = await _tokenEpochKV(env, email);
    await env.AMV_KV.put(`tokepoch:${email}`, String(cur + 1));
    /* No object bound (a development machine): KV is the only authority. */
    confirmed = true;
  }
  /* The epoch already ends every token; the records go too, so the device list
     does not show sign-ins that can no longer do anything. */
  /* Each of these failing is SAID (Nov 3 audit SEC-001) - the tokens are
     already dead by the epoch above, but a device list, an agent's sign-in or
     a phone still being told is exactly what somebody signing out everywhere
     needs to know about. Agent sign-ins queue their own retry. */
  try { await _sessDropAll(env, email); } catch (e) { audit(env, 'signout_everywhere_partial', { email, what: 'sessions' }); }
  try { const r = await _agentJarForgetAll(env, email); if (r && !r.removed) audit(env, 'signout_everywhere_partial', { email, what: 'agent sign-ins', queued: true }); }
  catch (e) { audit(env, 'signout_everywhere_partial', { email, what: 'agent sign-ins' }); }
  try { await _pushForgetAll(env, email); } catch (e) { audit(env, 'signout_everywhere_partial', { email, what: 'notifications' }); }
  return { confirmed };
}

/* ── WHERE YOU ARE SIGNED IN ───────────────────────────────────────────────
   One record per sign-in, keyed by the session id the tokens carry: the
   browser and system it came from, the country, when it started and when it
   was last renewed. It is what the account's device list shows, and ending one
   deletes its record - after which that browser can neither renew nor use the
   access token it still holds (verifyToken checks the record).

   KV is eventually consistent between locations, so a record written moments
   ago may not be visible everywhere yet. A token issued in the last two
   minutes is therefore not refused for a missing record: refusing it would sign
   people out just after they signed in. That window no longer delays an
   ending: ending a sign-in also marks it in the account's revocation object
   (_sessEnd), which verifyToken asks first and which every location sees at
   once. The record check below is kept as the second way it ends.

   Never backed up (BACKUP_NEVER): restoring one would bring back a sign-in
   somebody ended. Exported and erased with the account's other records. */
const SESS_FRESH_S = 120;
const _sessKey = (email, sid) => 'sess:' + String(email).toLowerCase() + ':' + sid;
async function _sessOpen(env, request, email) {
  const sid = crypto.randomUUID();
  const cf = (request && request.cf) || {};
  const rec = { sid, created: Date.now(), seen: Date.now(), dev: _deviceLabel(request) || '', country: cf.country ? String(cf.country).slice(0, 2) : '' };
  /* A sign-in is never refused because its record could not be written: the
     tokens go out without a session id, as they did before sessions were
     recorded, and are still ended by "sign out everywhere". */
  try { await env.AMV_KV.put(_sessKey(email, sid), JSON.stringify(rec), { expirationTtl: Math.floor(REFRESH_TTL_MS / 1000) }); }
  catch (e) { audit(env, 'session_record_failed', { email }); return ''; }
  return sid;
}
async function _sessTouch(env, request, email, sid) {
  const raw = await env.AMV_KV.get(_sessKey(email, sid));
  if (!raw) return false;
  let rec; try { rec = JSON.parse(raw); } catch (e) { return false; }
  rec.seen = Date.now();
  const dev = _deviceLabel(request); if (dev) rec.dev = dev;
  const cf = (request && request.cf) || {}; if (cf.country) rec.country = String(cf.country).slice(0, 2);
  await env.AMV_KV.put(_sessKey(email, sid), JSON.stringify(rec), { expirationTtl: Math.floor(REFRESH_TTL_MS / 1000) });
  return true;
}
async function _sessList(env, email) {
  const out = [];
  let cursor;
  do {
    const page = await env.AMV_KV.list({ prefix: 'sess:' + String(email).toLowerCase() + ':', cursor });
    for (const k of page.keys) {
      try { const r = JSON.parse(await env.AMV_KV.get(k.name) || 'null'); if (r && r.sid) out.push(r); } catch (e) { /* an unreadable record is treated as absent here, and the caller fails closed on absent */ }
      if (out.length >= 100) break;
    }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor && out.length < 100);
  return out;
}
async function _sessDropAll(env, email) {
  let cursor;
  do {
    const page = await env.AMV_KV.list({ prefix: 'sess:' + String(email).toLowerCase() + ':', cursor });
    for (const k of page.keys) { try { await env.AMV_KV.delete(k.name); } catch (e) { /* cleanup of a record already spent or fenced; it expires or is retried on its own */ } }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
}

/* Sign a JWT. typ is 'access' or 'refresh'. */
async function signToken(payload, secret, opts = {}) {
  const typ = opts.typ || 'access';
  const ttl = opts.ttlMs || (typ === 'refresh' ? REFRESH_TTL_MS : ACCESS_TTL_MS);
  const now = Date.now();
  const header = { alg: JWT_ALG, typ: 'JWT' };
  const fullPayload = {
    ...payload,
    typ,
    ver: TOKEN_VER,
    epoch: opts.epoch || 0,
    iat: Math.floor(now / 1000),
    /* The issue time to the millisecond, so a renewal can tell a token from
       before a password change from one issued just after it (AMV21-02). */
    iam: now,
    nbf: Math.floor(now / 1000),
    exp: Math.floor((now + ttl) / 1000),
    jti: crypto.randomUUID(),
  };
  const headerB64 = b64urlEncode(JSON.stringify(header));
  const payloadB64 = b64urlEncode(JSON.stringify(fullPayload));
  const signingInput = `${headerB64}.${payloadB64}`;
  const key = await _hmacKey(secret);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signingInput));
  const sigB64 = b64urlEncode(new Uint8Array(mac));
  return `${signingInput}.${sigB64}`;
}

/* Issue an access+refresh pair for a user. */
/* AMV-019: THE LONG-LIVED HALF OF THE SESSION, OUT OF REACH OF SCRIPT.

   Both tokens were handed to the browser and both were written to
   localStorage, which is readable by any script that ends up running on the
   page - an injected one, a compromised dependency, an extension. The access
   token is short-lived and has to be readable, because it goes in an
   Authorization header. The REFRESH token is the one worth protecting: it is
   valid for weeks and mints new access tokens on demand, so a copy of it is a
   copy of the account.

   It travels as an HttpOnly cookie now. Script cannot read an HttpOnly cookie
   at all, so the same injection that could previously walk off with a
   month-long credential gets, at worst, one short-lived token.

   Scoped to /auth so it is not attached to every API call - it is only ever
   needed by refresh and logout, and a credential that rides along on requests
   that do not need it is a credential with more chances to leak.

   SameSite=None is required because the app and the API are different origins,
   and that in turn requires Secure and a concrete Allow-Origin - which is why
   this only engages on a deployment that has set ALLOWED_ORIGIN. Without it
   the browser would refuse the cookie and the session would silently stop
   surviving a reload, so the token is still returned in the body and the
   response says which mode is in force rather than leaving the client to
   guess. */
const REFRESH_COOKIE = 'amv_rt';
function _cookieAuthOn(env) { return _corsOrigin(env) !== '*'; }
function _refreshCookie(env, value, maxAgeS) {
  const bits = [`${REFRESH_COOKIE}=${value}`, 'HttpOnly', 'Secure', 'SameSite=None', 'Path=/auth'];
  bits.push('Max-Age=' + Math.max(0, Math.floor(maxAgeS)));
  return bits.join('; ');
}
/* AMV'S COOKIES COUNT ONLY WHEN AMV'S OWN PAGE SENT THEM (scale audit, owner
   yes, Oct 26).

   The renewal and trusted-device cookies are SameSite=None - they have to be,
   because the API can live on a different site from the page - which means a
   browser attaches them to a request ANY page makes. CORS stops that page
   reading the answer; it does not stop the request doing its work. So a
   stranger's page could sign somebody out of every device, or renew their
   sign-in, just by being opened. No worse case was found, and this closes the
   class.

   The browser says who is asking: `Origin` on every cross-origin POST, and
   `Sec-Fetch-Site` on every request from a current browser. A request with
   cookies from anywhere but AMV's own page has the cookies removed and goes
   on as if it had none - so it can still sign in with a password, and cannot
   use somebody's standing sign-in. A request with neither header is not a
   browser, and a forged request needs a browser. Only /auth/* is affected:
   that is the only path the cookies are scoped to. Off while no origin is
   configured (ALLOWED_ORIGIN / APP_URL), because there is then nothing to
   compare against - and the cookie is not issued in that mode either. */
function _cookieRequestFromAmv(request, env) {
  const allowed = [_originOf(env && env.ALLOWED_ORIGIN), _originOf(env && env.APP_URL)].filter(o => o && o !== '*');
  if (!allowed.length) return true;
  try { allowed.push(new URL(request.url).origin); } catch (e) { /* an unparseable URL adds no origin, so less is allowed */ }
  const origin = request.headers.get('Origin');
  if (origin) return allowed.includes(_originOf(origin));
  const site = request.headers.get('Sec-Fetch-Site');
  if (site) return site === 'same-origin' || site === 'same-site' || site === 'none';
  return true;
}
function _cookiesFromAmvOnly(request, env) {
  try {
    if (request.method === 'GET' || request.method === 'HEAD' || request.method === 'OPTIONS') return request;
    if (!request.headers.get('Cookie')) return request;
    if (!new URL(request.url).pathname.startsWith('/auth/')) return request;
    if (_cookieRequestFromAmv(request, env)) return request;
    const h = new Headers(request.headers); h.delete('Cookie');
    try { audit(env, 'cross_site_cookies_ignored', { path: new URL(request.url).pathname, origin: String(request.headers.get('Origin') || request.headers.get('Sec-Fetch-Site') || '').slice(0, 80) }); } catch(e) { /* logging: it never decides anything */ }
    const out = new Request(request, { headers: h });
    if (_mountedAt.has(request)) _mountedAt.set(out, _mountedAt.get(request));
    return out;
  } catch (e) { return null; }
}
function _readRefreshCookie(request) {
  try {
    const raw = request.headers.get('Cookie') || '';
    for (const part of raw.split(';')) {
      const i = part.indexOf('=');
      if (i < 0) continue;
      if (part.slice(0, i).trim() === REFRESH_COOKIE) return part.slice(i + 1).trim();
    }
  } catch(e) { /* a cookie that does not parse is no cookie */ }
  return '';
}
/* The tokens, plus the cookie that carries the long one. Returns a Response so
   every issuing path sets the cookie the same way - four call sites setting a
   header by hand is four chances for one of them to be forgotten, which is the
   shape of most of this week's findings. */
function _tokenResponse(env, tokens, extra) {
  const body = Object.assign({}, tokens, extra || {});
  if (!_cookieAuthOn(env)) return json(body);
  /* The client is told the cookie is authoritative, so it can stop keeping its
     own copy. Saying so explicitly beats having the client infer it from a
     header it cannot read. */
  body.refreshInCookie = true;
  /* AND ONLY IN THE COOKIE (Build 16 audit SEC-03). The body carried the same
     refresh token the HttpOnly cookie was set to keep away from script, so
     the cookie protected nothing: any script on the page could read it from
     the answer. A browser on a cookie deployment never needs it in the body -
     the cookie renews the session - so it is not sent. */
  delete body.refreshToken;
  const res = json(body, 200, { 'Set-Cookie': _refreshCookie(env, tokens.refreshToken, REFRESH_TTL_MS / 1000) });
  res.headers.append('Set-Cookie', _sessionHintCookie(REFRESH_TTL_MS / 1000));
  return res;
}
/* "SOMEBODY IS SIGNED IN ON THIS BROWSER" - AND NOTHING MORE (LESSONS 553).

   Safari deletes a site's script-writable storage after seven days without a
   visit, but not a cookie the server set. The page decided whether to try the
   renewal cookie from what it remembered in storage, so a weekly visitor came
   back to an empty memory, never tried the cookie it still had, and looked
   signed out. This cookie is readable by the page and carries no credential:
   it only says a renewal is worth asking for. Path=/ so the page can see it;
   the session itself stays in the HttpOnly cookie under /auth. */
function _sessionHintCookie(maxAgeS) {
  return ['amv_si=' + (maxAgeS > 0 ? '1' : ''), 'Secure', 'SameSite=Lax', 'Path=/',
          'Max-Age=' + Math.max(0, Math.floor(maxAgeS))].join('; ');
}
function _clearRefreshCookie(env) {
  return _cookieAuthOn(env) ? { 'Set-Cookie': _refreshCookie(env, '', 0) } : undefined;
}

async function issueTokens(env, email, name, sid, expectEpoch) {
  const epoch = await _tokenEpoch(env, email);
  /* A renewal issues under the generation it verified, never a newer one:
     signed out everywhere between the check and this line, the old token
     must not be traded for a pair of the new generation (SEC-04). */
  if (expectEpoch != null && epoch !== expectEpoch)
    throw Object.assign(new Error('signed out meanwhile'), { amvRefusal: { status: 401, body: { error: 'signed out', code: 'signed_out' } } });
  const base = { email, name: name || '' };
  if (sid) base.sid = String(sid);
  /* Tells the page that this is the operator, so it can show the owner's
     screens without a personal address compiled into the app. It decides
     nothing here: every owner route still checks OWNER_EMAIL itself. */
  const owner = String(env.OWNER_EMAIL || '').toLowerCase().trim();
  if (owner && String(email || '').toLowerCase().trim() === owner) base.own = 1;
  const access = await signToken(base, env.JWT_SECRET, { typ: 'access', epoch });
  const refresh = await signToken(base, env.JWT_SECRET, { typ: 'refresh', epoch });
  return { token: access, refreshToken: refresh, email, name: name || '' };
}

/* Verify a JWT. Pins algorithm, checks exp/nbf/ver, constant-time signature.
   When env is provided, also enforces the per-user revocation epoch.
   expectedTyp defaults to 'access' so refresh tokens can't be used as access. */
async function verifyToken(token, secret, env = null, expectedTyp = 'access') {
  try {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;

    // Pin the algorithm - reject 'none' / RS256 confusion attempts.
    const header = JSON.parse(b64urlDecodeToString(headerB64));
    if (!header || header.alg !== JWT_ALG || header.typ !== 'JWT') return null;

    // Recompute signature and compare in constant time.
    const key = await _hmacKey(secret);
    const expectedMac = new Uint8Array(
      await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${headerB64}.${payloadB64}`))
    );
    const givenMac = b64urlDecodeToBytes(sigB64);
    if (!timingSafeEqual(expectedMac, givenMac)) return null;

    const data = JSON.parse(b64urlDecodeToString(payloadB64));
    const nowSec = Math.floor(Date.now() / 1000);
    if (data.ver !== TOKEN_VER) return null;

    /* AMV-054: A CLAIM THAT IS ONLY CHECKED WHEN PRESENT IS NOT A CHECK.

       These read `if (data.exp && ...)` and `if (data.typ && ...)`, so a token
       carrying neither passed every one of them. That is the wrong shape for a
       verifier: what a token DOES NOT SAY is exactly what a verifier must not
       be relaxed about.

       What it bought, if a token without them ever existed: no `exp` is a
       session that never ends - revocation still catches it through the epoch,
       but nothing else does, and "valid for ever unless somebody notices" is
       not a session. No `typ` is worse, because the refresh token and the
       access token differ only in that field: without it the month-long refresh
       token is accepted anywhere the fifteen-minute access token is, which
       undoes the whole reason for having two.

       signToken has always set all three, so this was not reachable today. It
       was reachable by one future issuing path that forgot one field, and it
       would have failed open and silently. Required now, so that path fails
       closed and loudly instead. */
    if (!data.typ || typeof data.typ !== 'string') return null;
    if (expectedTyp && data.typ !== expectedTyp) return null;
    if (!Number.isFinite(data.exp)) return null;
    if (nowSec > data.exp) return null;                            // expired
    if (!Number.isFinite(data.nbf)) return null;
    if (nowSec < data.nbf - 60) return null;                       // not-yet-valid (60s skew)
    if (env && data.email) {                                       // revocation check
      const st = await _authState(env, data.email, data.sid);
      if ((data.epoch || 0) !== st.epoch) return null;
      /* Answered from the KV epoch alone: good enough to chat, not to change
         how the account is protected (_revocationMustBeSure). */
      if (st.degraded) data._revUnconfirmed = true;
      if (data.sid && st.ended) return null;                       // ended from the device list, at once
      /* A sign-in ended from the device list. Fresh tokens are spared while
         their record may still be on its way to this location (SESS_FRESH_S). */
      if (data.sid && nowSec - (data.iat || 0) > SESS_FRESH_S) {
        if (!(await env.AMV_KV.get(_sessKey(data.email, data.sid)))) return null;
      }
    }
    return data;
  } catch { return null; }
}

