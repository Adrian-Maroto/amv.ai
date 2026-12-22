/* ============================================================
   SERVER-SIDE ACCOUNTS + DATA SYNC
   Accounts (with hashed passwords) and per-user data (chats, memory,
   settings, workspaces) live in KV, so users keep everything across
   devices. Passwords are salted+hashed with PBKDF2-SHA256 at the OWASP-2023
   iteration count. The iteration count is stored ON the account record, so we
   can raise it over time and verify old logins at their original count, then
   transparently re-hash on next successful login - no lockouts.
   (Argon2id would be preferable but isn't available in the Workers runtime.)
   ============================================================ */
/* WHAT THE PLATFORM WILL ACTUALLY DO, WHICH IS NOT WHAT OWASP ASKS FOR.

   This was 210000, citing OWASP's 2023 recommendation for PBKDF2-SHA256. The
   Workers runtime refuses it:

     NotSupportedError: Pbkdf2 failed: iteration counts above 100000 are not
     supported (requested 210000).

   So _hashPassword threw on every single call, and since every sign-up hashes a
   password, NOBODY COULD CREATE AN ACCOUNT on a deployed AMV. Not a rare path,
   not a race - the first thing the first user does, failing for everybody, from
   the first deployment. It surfaced as the generic 500 because that is what the
   top-level catch is for.

   100000 is the platform maximum, so this is not a tuning choice; it is the
   ceiling. Be honest about what that costs: it is a sixth of OWASP's 600000 for
   this algorithm, which means an offline attacker with a stolen hash does a
   sixth of the work. What stands in front of that is unchanged - the hash is
   salted per account, the store is not public, and every route that hashes is
   rate limited per source precisely because hashing is the expensive thing here.

   It can be raised later without a migration and without anybody losing an
   account: every record stores its own `pwIter` and verification uses the
   stored value, so new accounts can move to a higher factor the moment the
   platform allows one, and old ones keep verifying at theirs.

   Chaining several sub-100000 rounds to reach 210000 would preserve the work
   factor and was deliberately not done: it triples the CPU of the most
   expensive operation in the Worker, on a free plan with a hard CPU ceiling
   per request, and a sign-up killed for CPU looks exactly like this bug did. */
const PBKDF2_MAX_ITERATIONS = 100000;   // hard limit in the Workers runtime
const PBKDF2_ITERATIONS = 100000;       // == the cap; see above before raising
// AMV-051: reject the most common / trivially-weak passwords at signup.
const _COMMON_PASSWORDS = new Set(['password','12345678','123456789','1234567890','qwerty123','password1','password123','iloveyou','admin123','welcome1','letmein1','abc12345','11111111','qwertyuiop','1q2w3e4r','sunshine1','football1','baseball1','trustno1','superman1']);

/* THE WORD PEOPLE PUT A NUMBER AFTER.

   A list of exact strings catches exactly the strings on it, and the way these
   passwords are actually chosen is a word plus a year, a word plus "1", a word
   plus "!". `monkey` is on every breach list ever published and `monkey2024`
   is on none of them, while being just as guessable - the attacker's wordlist
   has the same suffix rule this does.

   So the BASE is listed and the decoration is described. Kept to words that
   are GUESSED rather than words that are weak: a base list long enough to
   catch a real passphrase would be a list that refuses good passwords, and a
   password rule people fight is a password rule people defeat with a sticky
   note. */
const _COMMON_BASES = new Set([
  'password','passwort','contrasena','motdepasse','senha','wachtwoord',
  'welcome','letmein','changeme','default','qwerty','azerty','monkey','dragon',
  'master','shadow','sunshine','princess','football','baseball','basketball',
  'soccer','superman','batman','spiderman','starwars','pokemon','minecraft',
  'fortnite','liverpool','arsenal','chelsea','barcelona','juventus','computer',
  'internet','samsung','iphone','android','google','facebook','whatsapp',
  'michael','jennifer','jessica','charlie','daniel','thomas','matthew','joshua',
  'ashley','nicole','amanda','anthony','andrew','robert','william','richard',
  'hunter','killer','ginger','chocolate','freedom','whatever','secret','trustno',
  'iloveyou','admin','administrator','root','guest','test','demo','temp',
  'amv','amvai',
]);

/* Rows of a keyboard, forwards. Reversed and case-folded where they are used,
   so `mnbvcxz` and `POIUYTREWQ` are the same walk as `zxcvbnm` and `qwerty`. */
/* And row after row: "qwertyuiopasdfgh" runs off the end of the top row into
   the next, and is no less a walk for it (found Nov 29, by trying it). */
const _KEY_WALKS = ['qwertyuiop','asdfghjkl','zxcvbnm','azertyuiop','qwertzuiop',
                    '1234567890','1qaz2wsx','2wsx3edc','qazwsxedc','1q2w3e4r5t',
                    'qwertyuiopasdfghjklzxcvbnm','azertyuiopqsdfghjklmwxcvbn','qwertzuiopasdfghjklyxcvbnm',
                    '1234567890qwertyuiop','qazwsxedcrfvtgbyhnujmikolp'];

function _isCommonPassword(pw){
  const p = String(pw||'').toLowerCase();
  if(!p) return false;
  if(_COMMON_PASSWORDS.has(p)) return true;
  if(/^(.)\1+$/.test(p)) return true;                       // all one repeated character
  if(/^(01234567|12345678|abcdefgh|87654321)/.test(p)) return true;   // obvious sequences

  /* A run along a keyboard row, either direction, long enough to be the whole
     idea rather than a coincidence inside a real password. */
  const flat = p.replace(/[^a-z0-9]/g, '');
  if(flat.length >= 6){
    for(const row of _KEY_WALKS){
      const back = row.split('').reverse().join('');
      if(row.indexOf(flat) >= 0 || back.indexOf(flat) >= 0) return true;
    }
  }

  /* A listed word wearing a hat.

     THE DECORATION COMES OFF FIRST, AND THAT ORDER IS THE WHOLE TRICK. The
     first version undid the letter-for-digit swaps before stripping, which
     turned `monkey2024` into `monkey2o2a` - the trailing year was read as part
     of the word and the word stopped being one. Strip first and it is `monkey`
     again; the swaps then apply to the word alone, so `p4ssw0rd!` loses the
     bang, becomes `p4ssw0rd`, and unleets to `password`. Leet digits live
     INSIDE a word, decoration lives outside it, which is what lets one pass
     remove the second without eating the first.

     Only the decoration. A base word buried inside a longer phrase is left
     alone, or "correct horse battery staple" would be refused for containing
     "horse" - and a rule that refuses good passwords is a rule people defeat
     with a sticky note. The spaces are what save it: stripping only touches
     the ends, so the core is still the whole phrase and matches nothing. */
  const bare = p.replace(/^[^a-z]+/,'').replace(/[^a-z]+$/,'');
  /* ONE CHECK, BECAUSE THE SECOND ONE WAS THE FIRST ONE.

     This read the stripped word, and then read it again unleeted. Deleting the
     first line changed nothing any test could see - and that is not a missing
     test, it is arithmetic: every base word is plain letters, and unleeting a
     plain-letter word returns it unchanged. The first check could only ever
     match when the second one would too.

     Left in, it would read as two rules and carry the weight of two, while one
     of them can never be the reason anything is refused. A dead line in a
     password check is worse than a missing one: it is coverage somebody counts
     on that is actually coming from somewhere else. */
  const unleet = bare.replace(/[@4]/g,'a').replace(/3/g,'e').replace(/[1!|]/g,'i')
                     .replace(/0/g,'o').replace(/[$5]/g,'s').replace(/7/g,'t');
  if(unleet && _COMMON_BASES.has(unleet)) return true;
  return false;
}

/* THE PASSWORD THAT IS THE ACCOUNT ITSELF.

   Somebody's own email, the part in front of the @, or their own name. It
   survives every rule above - `jessicamorgan` is nobody's idea of a common
   password - and it is the first thing tried by anyone holding the address,
   which by definition is whoever is attacking the account.

   Separate from _isCommonPassword because it has to know WHO, and the routes
   learn that at different moments. Compared on letters and digits only, so
   `Jessica.Morgan` and `jessicamorgan99` are both caught. */
function _passwordIsPersonal(password, email, name){
  const flat = (v) => String(v||'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const p = flat(password);
  if(p.length < 3) return false;
  const em = String(email||'').toLowerCase().trim();
  for(const c of [flat(em), flat(em.split('@')[0]), flat(name)]){
    if(c.length < 3) continue;
    /* Equal, or that string with a little tacked on. Not "contains", which
       would refuse a long passphrase that happens to include a short name. */
    if(p === c) return true;
    if(p.length <= c.length + 4 && p.indexOf(c) === 0) return true;
  }
  return false;
}
/* AMV-SP-10: A PASSWORD IS A SECRET, NOT A WORKLOAD.

   PBKDF2 is deliberately expensive, and its cost is per BYTE of what it hashes
   as well as per iteration. Signup capped the length at 512 and login capped it
   at nothing at all, so a sign-in attempt could carry a ten megabyte "password"
   and the server would faithfully run six hundred thousand rounds of SHA-256
   over it before deciding it was wrong. That is a request that costs the
   operator seconds of CPU and the sender nothing, on an endpoint that has to be
   open to the world by definition, and the per-email throttle does not help:
   the attacker picks the email.

   One bound, checked before any key derivation anywhere, so a new password
   route cannot be written without it. 512 bytes is far past any real
   passphrase and far short of a weapon. */
const PASSWORD_MAX = 512;
const PASSWORD_MIN = 8;
function _pwChars(password){ return [...String(password == null ? '' : password)].length; }
/* ONE SPELLING OF EACH LETTER (NIST SP 800-63B-4 sec. 3.1.1.2: "the verifier
   SHOULD apply the normalization process for stabilized strings using ...
   NFC"). "é" can arrive as one code point or as "e" plus an accent, depending
   on the keyboard and the system - the same password typed on a Mac and on a
   phone could hash differently and simply not work. New passwords are hashed
   in NFC and the record says so (pwNfc); a record from before is checked as it
   was typed, then in NFC, and rewritten in NFC at its next sign-in. */
function _pwNorm(password){ try{ return String(password == null ? '' : password).normalize('NFC'); }catch(e){ return String(password == null ? '' : password); } }
function _passwordTooLong(password){
  if(String(password == null ? '' : password).length <= PASSWORD_MAX) return null;
  return { error:'That password is longer than ' + PASSWORD_MAX + ' characters, which AMV does not accept. Use a shorter one - length past this point adds nothing.',
           code:'password_too_long' };
}
/* The MAXIMUM is about the server and applies everywhere a password is read.
   The MINIMUM is about the password and applies only where one is being SET -
   enforcing it at sign-in would lock out any account whose password predates
   the rule, which is a rule change turning into an outage for the people least
   able to explain it. */
/* ONE GATE, AND IT IS THE ONE EVERY SET PATH ALREADY CALLS.

   The common-password check used to live in authSignup and only there, as two
   lines of its own. Two other routes set a password - the self-serve reset and
   the admin reset - and both called this function for the length and stopped.
   So a password AMV refused at signup could be set from the reset link, which
   is the easier door to reach: it needs an email you can receive, not an
   account you already have.

   Folding it in here rather than repeating it three times is the whole point.
   Every set path calls this because it has to bound the length before hashing,
   so the strength rules now arrive with it - and the fourth route somebody
   writes gets them without knowing they exist. Same reasoning as PASSWORD_MAX
   above: a rule that has to be remembered is a rule that gets missed.

   Renamed with it, because a name promising one check on a function doing
   three is how the next person reads past it. */
/* HOW LONG, BY WHAT ELSE GUARDS THE ACCOUNT (owner decision, 2026-10-20).
   A password that is the only thing between a stranger and an account has to
   be long: NIST SP 800-63B asks 15 characters of a password used alone, and 8
   of one used with a second factor. So 15 for an account with no passkey and
   no authenticator app - every new account - and 8 once it has one. Only where
   a password is SET; nobody is locked out of a password they already have. */
/* 8, the owner's decision (Oct 26): the same as with a second factor. The
   most-guessed passwords are still refused whatever their length
   (_isCommonPassword), which is what a minimum is really standing in for. */
/* 15 again (owner decision #43, Oct 31, on the production audit): sign-up is
   passkey-first, and a password that is the only thing guarding an account
   has to be long - NIST's 15. 8 once a passkey or authenticator is on it. */
const PASSWORD_MIN_ALONE = 15;
/* The one place the minimum is decided, so every screen that states it - the
   reset page, the in-app reset, sign-up - says what the server will check
   (audit Oct 26 #36: the reset page said 8 to accounts that needed 15). */
function _passwordMinFor(acct){
  const f = acct ? _acctFactors(acct) : null;
  return f && (f.passkeys || f.totp) ? PASSWORD_MIN : PASSWORD_MIN_ALONE;
}
function _passwordProblem(password, acct){
  const tooLong = _passwordTooLong(password);
  if(tooLong) return tooLong;
  /* First, because it is the more useful thing to hear: "that is one of the
     most guessed passwords" teaches something "too short" does not. */
  if(_isCommonPassword(password))
    return { error:'That password is one of the most commonly guessed ones, so it would not protect the account. Please choose another.',
             code:'password_too_common' };
  const min = _passwordMinFor(acct);
  /* Counted in characters, not in the UTF-16 units a JavaScript length counts:
     NIST SP 800-63B-4 sec. 3.1.1.2, "each Unicode code point SHALL be counted
     as a single character". By .length, eight emoji were sixteen and passed a
     fifteen-character minimum with half of it. */
  if(_pwChars(password) < min)
    return { error: 'Use at least ' + min + ' characters - a short phrase you will remember works well.', code:'password_too_short', min };
  return null;
}

async function _hashPassword(password, salt, iterations){
  /* The last line of defence, at the one place every route funnels through. A
     caller that skipped the check above does not get to spend the CPU anyway. */
  if(String(password == null ? '' : password).length > PASSWORD_MAX){
    const e = new Error('password too long');
    e.code = 'password_too_long';
    throw e;
  }
  const enc = new TextEncoder();
  /* Clamped rather than trusted. `iterations` arrives from a stored record for
     verification, and a record written by a future deployment - or edited -
     could name a count this runtime refuses. Throwing there would lock somebody
     out of their own account with a 500; clamping verifies at the highest count
     the platform will run, which for any record written by THIS code is the
     count it was hashed at. */
  const want = iterations || PBKDF2_ITERATIONS;
  const rounds = Math.min(want, PBKDF2_MAX_ITERATIONS);
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name:'PBKDF2', salt: enc.encode(salt), iterations: rounds, hash:'SHA-256' }, keyMaterial, 256);
  return [...new Uint8Array(bits)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
/* A KEY THE STORE DOES NOT HOLD (Oct 31 audit, item 18).

   Argon2id is what the audit asked for and the Workers runtime does not have
   it; PBKDF2 is capped at 100000 rounds (above). What closes the gap that
   matters - somebody walking away with a copy of the store and guessing
   offline - is a pepper: the PBKDF2 result is keyed with HMAC-SHA256 under
   PASSWORD_PEPPER, a Worker secret that lives in Cloudflare's secret store
   and never in KV, a backup or Postgres. A stolen copy of every account
   record then cannot be tested against a single guess, however fast the
   attacker's hardware, because the last step needs a key they do not have.

   Each record names WHICH pepper made it (`pwPep`, a short fingerprint of the
   secret - not the secret), so:
     - with no PASSWORD_PEPPER set nothing changes and nothing breaks;
     - once it is set, every new password is peppered and every existing one
       is upgraded at its owner's next successful sign-in;
     - to rotate, move the old value to PASSWORD_PEPPER_PREVIOUS and set a new
       one: old records still verify, and move to the new key as people sign in.
   A record whose pepper is in neither secret fails CLOSED and says so to the
   owner - a password check that passes when its key is missing is no check.
   Losing the secret means everyone with a peppered password resets it, which
   is why docs/OWNER-DECISIONS.md says to keep a copy offline. */
const _PEP_FPS = new Map();
async function _pepperFp(secret){
  if(_PEP_FPS.has(secret)) return _PEP_FPS.get(secret);
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('amv-pepper-fingerprint:' + secret));
  const fp = [...new Uint8Array(d)].slice(0, 6).map(b=>b.toString(16).padStart(2,'0')).join('');
  _PEP_FPS.set(secret, fp);
  return fp;
}
async function _pepperWrap(secret, hashHex){
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name:'HMAC', hash:'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(hashHex));
  return [...new Uint8Array(sig)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
async function _pepperFor(env, fp){
  for(const s of [env && env.PASSWORD_PEPPER, env && env.PASSWORD_PEPPER_PREVIOUS]){
    if(s && await _pepperFp(String(s)) === fp) return String(s);
  }
  return '';
}
/* The fields a new password is stored as. Spread onto the record with
   _pwApply, which also REMOVES a stale pwPep when no pepper is set, so a
   record can never claim a key its hash was not made with. */
async function _pwRecord(env, password, salt){
  const h = await _hashPassword(_pwNorm(password), salt, PBKDF2_ITERATIONS);
  const pep = String((env && env.PASSWORD_PEPPER) || '');
  if(!pep) return { pwHash: h, pwIter: PBKDF2_ITERATIONS, pwAlgo: 'pbkdf2-sha256', pwNfc: 1 };
  return { pwHash: await _pepperWrap(pep, h), pwIter: PBKDF2_ITERATIONS, pwAlgo: 'pbkdf2-sha256+hmac', pwPep: await _pepperFp(pep), pwNfc: 1 };
}
function _pwApply(rec, r){
  rec.pwHash = r.pwHash; rec.pwIter = r.pwIter; rec.pwAlgo = r.pwAlgo;
  if(r.pwPep) rec.pwPep = r.pwPep; else delete rec.pwPep;
  if(r.pwNfc) rec.pwNfc = 1; else delete rec.pwNfc;
  return rec;
}
async function _pwMatches(env, acct, password){
  if(acct && acct.pwNfc) return _pwMatchesAs(env, acct, _pwNorm(password));
  /* A record from before NFC was hashed as it was typed, which could have been
     either spelling. So: as typed now, then each of the two forms that differs
     from it - at most three tries, and only for a password with an accented
     letter on a record not yet rewritten. */
  const raw = String(password == null ? '' : password);
  const tries = [raw];
  for(const f of ['NFC', 'NFD']){ let v = raw; try{ v = raw.normalize(f); }catch(e){ /* a runtime without normalize: the raw form is tried */ } if(!tries.includes(v)) tries.push(v); }
  for(const t of tries) if(await _pwMatchesAs(env, acct, t)) return true;
  return false;
}
async function _pwMatchesAs(env, acct, password){
  const h = await _hashPassword(password, acct.salt, acct.pwIter || 100000);
  let cand = h;
  if(acct.pwPep){
    const sec = await _pepperFor(env, acct.pwPep);
    if(!sec){
      audit(env, 'password_pepper_missing', { pep: acct.pwPep });
      try{ await alertOnce(env, 'pepper_missing:' + acct.pwPep, 'A password was checked against an account hashed with a pepper (' + acct.pwPep + ') that is neither PASSWORD_PEPPER nor PASSWORD_PEPPER_PREVIOUS, so the check FAILED. If the secret was changed, put the old value back as PASSWORD_PEPPER_PREVIOUS.', 60); }catch(e){ /* logging: it never decides anything */ }
      return false;
    }
    cand = await _pepperWrap(sec, h);
  }
  return timingSafeEqual(new TextEncoder().encode(cand), new TextEncoder().encode(acct.pwHash || ''));
}
async function _pwNeedsUpgrade(env, acct){
  if((acct.pwIter || 100000) < PBKDF2_ITERATIONS) return true;
  if(!acct.pwNfc) return true;
  const pep = String((env && env.PASSWORD_PEPPER) || '');
  return !!pep && acct.pwPep !== await _pepperFp(pep);
}
/* Verify a Cloudflare Turnstile token. Returns true if:
   - Turnstile isn't configured yet (TURNSTILE_SECRET unset) - we don't block
     real users before you've set it up; the honeypot + rate limits still apply.
   - OR Turnstile is only HALF set up (secret without site key), because no
     browser on earth can produce a token in that state - see below.
   - OR the token validates against Cloudflare.
   Returns false only when Turnstile IS fully configured and the token is
   missing or invalid.

   The half-configured case is the one that mattered. The site key is what
   renders the widget; the secret is what checks its answer. Setting only the
   secret - which the go-live checklist invited, calling Turnstile "optional,
   add anytime" - meant every sign-up and every sign-in on the entire site
   started answering "Please complete the verification" about a checkbox that
   was not on the screen and could not be. It reads as a user problem and is
   entirely a configuration one, so it is allowed through and shouted about
   instead: a silent security downgrade is its own failure. */
/* HOW MANY ACCOUNTS ONE ADDRESS MAY MAKE (scale review, Nov 29).

   Five a minute and forty a day, per network address, was the only ceiling.
   That address is shared far more often than it looks: a school or an office
   reaches the internet through one, and a phone carrier puts thousands of
   customers behind each of its own (carrier-grade NAT). The thousand-person
   load run (scripts/load-1000.mjs) measured it - 300 students arriving over a
   morning from one school's address, 40 accounts made, 260 told to try
   tomorrow.

   The ceiling is there because nothing else proved a person was asking. The
   verification (Turnstile) is the thing that does, so when it is switched on
   and passed, the address is a weak signal and the ceiling is the one a large
   school needs: thirty a minute, a thousand a day. Without it, nothing has
   changed - five and forty - because then the address is the only signal
   there is. The verification is checked after the ceiling either way, so a
   flood of attempts costs a counter call, never a call to the verifier.

   CITY SCALE (Build 24 audit A65, owner-approved Dec 16). Thirty a minute
   still turned away a lecture hall signing up together, and a thousand a day
   was one campus's first morning. With the verification on, an address now
   takes three hundred in a minute and five thousand in a day: every one of
   them still has to pass the verification, confirm an email address, and
   draw on the free tier's share of the day's spending ceiling, which is
   where abuse is actually stopped. Without the verification nothing changed.
   An IPv6 address is counted by its /64 (_ipNet), so a device cannot step
   around the ceiling by picking a new address inside its own network. */
const SIGNUP_PER_ADDR = { verified: [300, 5000], unverified: [5, 40] };
async function _signupGate(env, request, body){
  const sIp = (await _ipHash(env, request, true)) || _ipNet(_rlIp(request));
  /* Both halves: with only the secret set, _verifyCaptcha lets everybody
     through unverified (no browser can make a token), so that is not a
     verification and does not earn the higher ceiling. */
  const verified = !!(env.TURNSTILE_SECRET && env.TURNSTILE_SITE_KEY);
  const [perMin, perDay] = verified ? SIGNUP_PER_ADDR.verified : SIGNUP_PER_ADDR.unverified;
  const sBlock = await guardAction(env, (verified ? 'signupv:' : 'signup:') + sIp, perMin, perDay, 'sign-ups');
  if (sBlock) return sBlock;
  if (!(await _verifyCaptcha(env, body && body.captchaToken, request)))
    return json({ error:'Please complete the verification and try again.', code:'captcha_required' }, 400);
  return null;
}
async function _verifyCaptcha(env, token, request){
  if (!env.TURNSTILE_SECRET) {
    /* NOT SET UP. Allowed - demanding a token when no widget exists would
       refuse every sign-up on a fresh deployment, which is the opposite of
       honest degradation. The honeypot and the per-address rate limit still
       apply, and free-tier spend is bounded by its share of the day's ceiling,
       so this is a bounded gap rather than an open door.

       What was missing is that it happened in SILENCE. The half-configured
       case one line down audits and pages; the fully-unset case - which is the
       DEFAULT, and therefore the state AMV is most likely to be in on the day
       it has real users - produced no evidence anywhere that a security
       control had been skipped. If AMV is ever flooded with bot signups, the
       logs need to say that the thing which would have stopped them was not
       switched on. Alerted once a day, not once a signup. */
    audit(env, 'captcha_skipped', { why: 'TURNSTILE_SECRET not set' });
    try { await alertOnce(env, 'turnstile_unset',
      'Turnstile is not configured, so sign-up and sign-in have no captcha. Only the honeypot and the '
      + 'per-address rate limit stand in front of account creation, and every account carries a free '
      + 'allowance and a scheduled job. Set TURNSTILE_SITE_KEY and TURNSTILE_SECRET.', 60 * 24); } catch (e) { /* logging: it never decides anything */ }
    return true;
  }
  if (!env.TURNSTILE_SITE_KEY) {
    /* Half-configured. The browser cannot possibly have produced a token, so
       blocking everybody would be self-inflicted. Allowed, and shouted about,
       because a silent security downgrade is its own failure. */
    audit(env, 'captcha_misconfigured', { why: 'TURNSTILE_SECRET set without TURNSTILE_SITE_KEY' });
    try { await alertOnce(env, 'turnstile_halfset',
      'Turnstile is half-configured: TURNSTILE_SECRET is set but TURNSTILE_SITE_KEY is not, so no browser can produce a token. Captcha is being SKIPPED. Set TURNSTILE_SITE_KEY to switch it on.'); } catch (e) { /* logging: it never decides anything */ }
    return true;
  }
  if (!token) return false;
  try{
    const ip = request.headers.get('CF-Connecting-IP') || '';
    const form = new URLSearchParams();
    form.set('secret', env.TURNSTILE_SECRET);
    form.set('response', String(token));
    if (ip) form.set('remoteip', ip);
    const r = await fetchDeadline('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'}, body: form.toString()
    });
    const d = await r.json().catch(()=>({}));
    return !!d.success;
  }catch(e){ return false; }   // fail closed when configured but verification errors
}

async function authSignup(request, env){
  const body = await request.json().catch(()=>({}));
  const { email, name, password } = body;
  // Bot protection. Two layers:
  //  1. Honeypot: a hidden form field bots tend to fill. Works with zero config.
  //  2. Turnstile (Cloudflare's free CAPTCHA): verified when TURNSTILE_SECRET is
  //     set. Until you configure it, we rely on the honeypot + rate limits.
  if (body.company || body.website) { audit(env,'bot_blocked',{where:'signup_honeypot'}); return json({ error:'That did not work. Try again.' }, 400); }
  /* AMV-191: THIS WAS THE ONE AUTH ROUTE WITH NO CEILING.
     Login and password reset were both bounded; creating an account - the thing
     that makes something which then SPENDS - was not. The comment above claims
     "we rely on the honeypot + rate limits" and only the honeypot existed. The
     captcha does not cover it either: _verifyCaptcha returns true when
     TURNSTILE_SECRET is unset, which is the default.

     An account is not free. Each one carries a real monthly token allowance and
     a weekly autonomous job that runs on a timer, so unlimited sign-ups is
     unlimited spend on AMV's card - and a funnel whose numbers stop describing
     people.

     Keyed per address, generous enough for a household or an office. _ipHash
     returns '' when there is nothing to hash, and keyed on THAT every
     unidentifiable caller would share one bucket - five sign-ups a minute for
     the whole internet, a denial of service written by the person adding the
     rate limit. So it falls back to the address, then to a named bucket. */
  { const g = await _signupGate(env, request, body); if (g) return g; }
  const em = String(email||'').toLowerCase().trim();
  // Strict format: exactly one @, no whitespace/colons/control chars, sane length.
  // Emails go into KV key structures and audit logs - keep them clean by construction.
  if(!em || em.length > 254 || !/^[^\s@:]{1,64}@[^\s@:]+\.[^\s@:]{2,}$/.test(em)) return json({ error:'Enter a valid email address.' }, 400);
  { const sso = await _ssoRequiredFor(env, em); if(sso) return _ssoRequiredJson(sso); }
  // AMV-051: raise the password baseline - 8+ chars and reject the most common
  // passwords so a leaked hash has meaningfully more offline resistance.
  /* Length, commonness and every other strength rule arrive together from the
     one gate now - the separate common-password line that used to sit here is
     exactly why the two reset routes did not have one. */
  /* The bound first (it is about the server); then whether it is their own
     address or name, which says more than "too short" would; then the rest. */
  { const bad = _passwordTooLong(password); if(bad) return json(bad, 400); }
  if(_passwordIsPersonal(password, em, name))
    return json({ error:'That password is your own email address or name, which is the first thing anybody holding your address would try. Please choose another.',
                  code:'password_is_personal' }, 400);
  { const bad = _passwordProblem(password); if(bad) return json(bad, 400); }
  const safeName = String(name||'').slice(0, 80);
  const salt = crypto.randomUUID();
  const pw = await _pwRecord(env, password, salt);
  /* AMV-075: a keyed hash of the signup network, never the address itself. It
     exists for exactly one comparison - "did the inviter and the invited sign up
     from the same place" - and cannot be reversed back into an IP. */
  const sipHash = await _ipHash(env, request);

  /* AMV-017: TWO PEOPLE CANNOT BOTH CREATE THE SAME ACCOUNT.

     This read the account, found nothing, and wrote one - a check followed by a
     decision, with everything the hash costs sitting in the gap. Two signups
     for the same address arriving together both read nothing, both write, and
     the last one wins. Both callers are then handed a valid session for one
     account whose password is the SECOND person's: whoever signed up first has
     a working session on an account somebody else controls, and neither of them
     is told anything is wrong.

     It does not need an attacker. A double-submitted form on a slow connection
     is the ordinary way to produce it, and the PBKDF2 hash above widens the
     window to something a human can hit.

     Decided inside the record lock, where the answer cannot change between
     reading it and acting on it. The mutate returns whether it created the
     account, so the caller can answer honestly without a second read. */
  const acct = _pwApply({ email: em, name: safeName, provider:'email', salt, createdAt: Date.now(), sipHash }, pw);
  /* AMV-031: a record that will not parse is not an address nobody has taken.
     Asked before the lock, because the answer decides whether this is a
     creation at all - and being handed null for a corrupt account record would
     let anybody who knows the address sign up over it with a new password. */
  try {
    await DB.getStrict(env, 'acct', em);
  } catch (e) {
    audit(env, 'signup_blocked_unreadable', { email: em });
    return json({ error: 'AMV could not check that address just now. Please try again in a few minutes.',
                  code: 'account_unreadable' }, 503);
  }
  /* Invite-only beta (86-invite-beta.js): the last check, so a sign-up
     refused above never spends a use, and one that makes nothing hands its
     use back. An address somebody already has is not a new account, so it
     needs no invite and spends none. */
  const inv = (await DB.get(env, 'acct', em)) ? null : await _inviteHold(env, body.ref, 'password');
  if (inv && inv.refusal) return inv.refusal;
  let created = false, unconfirmed = false;
  try {
    await _withKind(env, 'acct', em, (rec) => {
      if (rec && rec.email) {                          // somebody already has it
        unconfirmed = (rec.provider || 'email') === 'email' && !rec.emailVerifiedAt;
        return;
      }
      Object.assign(rec, acct);                        // written by the lock, in place
      created = true;
    }, {});
  } catch (e) { if (inv) await inv.done(false); throw e; }
  if (inv) await inv.done(created);
  if (!created) {
    /* AN ADDRESS NOBODY HAS PROVED IS NOT YET ANYBODY'S.

       The account is written before the code is entered, so signing up with
       somebody else's address and never entering the code left an account in
       their name with the squatter's password - and the real owner, signing up
       later, was told it already existed. Signing up again on an account nobody
       has confirmed now sends the address a code; the new password waits in the
       challenge and is written only when the code comes back, which only the
       inbox can do. A confirmed account is never touched here, and where no
       code can be sent nothing changes hands at all. */
    if (unconfirmed && _codesOn(env)) {
      const pending = { salt, ...pw, sipHash, name: safeName };
      const c = await _startSignInCode(env, request, em, safeName, 'claim', pending, undefined, body.lang);
      if (c) return c;
    }
    return json({ error:'There is already an account with this email. Sign in instead.', code:'account_exists' }, 409);
  }
  return _accountCreated(env, request, em, safeName, body);
}

/* WHAT HAPPENS ONCE AN ACCOUNT EXISTS - by password or by passkey, the same.
   The sign-up counts, the funnel, the activity line, the invite, and the
   first session: one place, so the passkey door cannot quietly skip one. */
async function _accountCreated(env, request, em, safeName, body){
  /* THE DENOMINATOR. Conversion was computed against the number of ENTITLEMENT
     rows, and a free signup never creates one - so the denominator was, near
     enough, "people who have already paid" and the dashboard reported ~100%
     conversion for ever. Measured on a fixture of twenty free accounts and one
     payer it read 100% against a true 4.8%.

     Counted here, at the one place an account comes into existence, so it is
     exact at any size and costs one increment. */
  try{ await _tallyAdd(env, 'popaccounts', em, 1); }catch(e){ /* best-effort: a public count of accounts */ }
  /* `em`, not `email`. The raw body value is whatever was typed - case and
     surrounding whitespace included - and every other record this account
     touches is keyed on the normalised address. Marking the funnel under the
     typed form filed the signup under one identity and the later `paid` step
     under another, so the customer counted as a signup that never converted
     and the conversion rate read low for ever. Sibling of AMV-SP-01: the same
     wrong variable at the same call, throwing in one path and silently
     miscounting in the other. */
  try{ await _recordGrowth(env, 'signup', em); await _funnelMark(env, em, 'signup'); }catch(e){ /* a count for the owner's figures: never decides access or money */ }
  await _userEvent(env, request, em, 'account_created');
  // An invite code, if they arrived through one. Recorded, not yet rewarded.
  try{ await _referralCapture(env, request, em, (body || {}).ref); }catch(e) { /* a count for the owner's figures: never decides access or money */ }
  /* NO EMAIL ON SIGN-UP (the owner's decision, Oct 26): creating an account
     signs the person straight in. The emailed code is for signing in on a
     new device, which is where it protects somebody. The one email kept here
     is above: an address that already has an account nobody confirmed gets a
     code, so a stranger who signed up with it first cannot keep it. */
  return _tokenResponse(env, await issueTokens(env, em, safeName, await _sessOpen(env, request, em)));
}
/* THE EMAILED CODE IS FOR AN ACCOUNT UNDER ATTACK, NOT FOR EVERY NEW DEVICE
   (owner decision, Oct 31).

   A code on every unfamiliar device made every sign-in a trip to the mailbox,
   and on a phone that meant leaving the page, losing the form and coming back
   to a session that was not there. The owner asked for what people expect
   from a site: the right password signs you in, a wrong one says so, and the
   mailbox is brought in only when something is wrong.

   "Something is wrong" is counted per ACCOUNT, across every address and
   network: six wrong passwords in the last hour (a guessing run, from however
   many machines) and the next correct password also needs the code sent to
   the account's address. The count is the account's counter object - atomic,
   so a run of parallel guesses cannot undercount it - and it lapses an hour
   after the last wrong guess. A correct sign-in clears it.

   Unchanged: an authenticator app or passkey, where the person turned one on,
   is still asked for (_mfaAsk); a count that cannot be read is treated as an
   attack (the code is asked for) rather than as "no failures". */
const SIGNIN_CODE_AFTER_FAILS = 6;
const SIGNIN_FAIL_WINDOW_MS = 3600000;
const _signinFailName = (em) => 'signinfail:' + String(em).toLowerCase();
async function _signinFailAdd(env, em) {
  try { await counter(env, _signinFailName(em), { op: 'incr', amount: 1, ttlMs: SIGNIN_FAIL_WINDOW_MS, strict: true }); }
  catch (e) { audit(env, 'signin_fail_uncounted', { email: em, error: String((e && e.message) || e).slice(0, 120) }); }
}
async function _signinFails(env, em) {
  try {
    const r = await counter(env, _signinFailName(em), { op: 'get', strict: true });
    return (r && typeof r.value === 'number') ? r.value : Infinity;
  } catch (e) { return Infinity; }
}
async function _signinFailsClear(env, em) {
  try { await counter(env, _signinFailName(em), { op: 'clear', strict: true }); } catch(e) { /* the run of wrong guesses ages out on its own */ }
}

/* SIGN-IN FROM ONE ADDRESS (scale review, Nov 29).

   Every attempt from one network address counted against thirty a minute and
   six hundred a day, right or wrong. A school, an office or a phone carrier
   puts hundreds of people behind one address, and a morning's sign-ins are
   mostly RIGHT: the thousand-person load run (scripts/load-1000.mjs) has a
   school's first ten minutes at well over thirty a minute.

   What the address limit is for is two things, and they are now two limits:
     - the password hashing is the most expensive thing AMV does on purpose,
       so attempts of any kind are still capped - 120 a minute, 5,000 a day,
       which is at most ten CPU-seconds a minute from one address;
     - guessing is what the address tells us about, and guessing is WRONG
       answers. Those are capped at 100 an hour and 300 a day from one
       address, whichever accounts they were for. 300 is half the 600
       attempts of any kind that used to be allowed, so an attacker working
       from one address gets fewer guesses than before, not more.
   The per-account limits are unchanged: eight wrong from one address locks
   that pair for fifteen minutes, and six wrong anywhere asks for a code. */
const LOGIN_PER_ADDR = { perMin: 120, perDay: 5000 };
const LOGIN_FAILS_PER_ADDR = { perHour: 100, perDay: 300 };
const _loginFailNames = (ip) => {
  const now = Date.now();
  return ['loginfailip:' + ip + ':h' + Math.floor(now / 3600000), 'loginfailip:' + ip + ':d' + todayKey()];
};
/* Over either limit. Unreadable is NOT over: the attempt limit above still
   holds, and refusing every sign-in from an address because a count could not
   be read would lock a whole school out over a storage blip. */
async function _loginFailsAtAddrOver(env, ip) {
  const [h, d] = _loginFailNames(ip);
  try {
    const [a, b] = await Promise.all([counter(env, h, { op: 'get', strict: true }), counter(env, d, { op: 'get', strict: true })]);
    return ((a && a.value) || 0) >= LOGIN_FAILS_PER_ADDR.perHour || ((b && b.value) || 0) >= LOGIN_FAILS_PER_ADDR.perDay;
  } catch (e) { audit(env, 'login_fail_count_unread', {}); return false; }
}
async function _loginFailAtAddr(env, ip) {
  const [h, d] = _loginFailNames(ip);
  try {
    await Promise.all([counter(env, h, { op: 'incr', amount: 1, ttlMs: 3600000 * 2, strict: true }),
                       counter(env, d, { op: 'incr', amount: 1, ttlMs: 86400000 * 2, strict: true })]);
  } catch (e) { audit(env, 'login_fail_uncounted', {}); }
}

async function authLogin(request, env) {
  const body = await request.json().catch(()=>({}));
  const { email, name, password, provider } = body;
  // Honeypot - a hidden field only bots fill.
  if (body.company || body.website) { audit(env,'bot_blocked',{where:'login_honeypot'}); return json({ error:'That did not work. Try again.' }, 400); }
  const em = String(email||'').toLowerCase().trim();
  if (!em) return json({ error: 'Enter a valid email address.' }, 400);
  /* A company that requires its own sign-in: before any hashing, because the
     password is not what decides here. */
  { const sso = await _ssoRequiredFor(env, em); if (sso) return _ssoRequiredJson(sso); }
  // /auth/login is the EMAIL + PASSWORD endpoint ONLY. Turnstile ALWAYS applies:
  // a `provider` value in the request body is attacker-controlled and must never
  // skip verification or stand in for proof of identity. Federated identities
  // (Google, etc.) authenticate through their own server-verified callback
  // (/auth/google), never here.
  {
    const capOk = await _verifyCaptcha(env, body.captchaToken, request);
    if (!capOk) return json({ error:'Please complete the verification and try again.', code:'captcha_required' }, 400);
  }
  const ip = _rlIp(request);

  /* HOW MANY TIMES ONE SOURCE MAY MAKE AMV HASH A PASSWORD.

     The only throttle here counted FAILURES per email+ip, so an attacker
     rotating the address paid nothing: every request bought a PBKDF2 at six
     hundred thousand iterations, which is the most expensive thing this file
     does on purpose. That was already true for addresses that exist.

     AMV-026 made it true for any string. Closing the enumeration hole means a
     missing account does the same hashing as a real one - that is the whole
     point, the clock must not answer what the status code no longer does - and
     it widened the CPU cost from "emails somebody has guessed correctly" to
     "anything at all".

     So the ceiling is on ATTEMPTS from one source, not on failures against one
     address - LOGIN_PER_ADDR above, sized for a school behind one address
     (Nov 29); wrong answers have their own, tighter limit below.

     Unavailable does not refuse, for the reason the Google limiter does not:
     turning a storage blip into "nobody can sign in" is a worse outcome than a
     brief window of unbounded hashing, and nothing irreversible happens on the
     other side of this one. */
  {
    const lim = await limitAction(env, `loginip:${ip}`, LOGIN_PER_ADDR.perMin, LOGIN_PER_ADDR.perDay);
    /* Undecided admits a few from this address on this instance, then
       refuses (Build 17 audit D17-008): the window of unbounded hashing the
       note above accepted is now a bounded one. */
    if (!lim.ok) {
      if (lim.unavailable && _localAdmit('loginip:' + ip, 10)) audit(env, 'login_limit_unavailable', {});
      else {
        audit(env, 'auth_fail', { email: em, reason: 'ip_throttled' });
        return json({ error: 'Too many sign-in attempts from here. Give it a moment.',
                      code: 'rate_limited' }, 429, { 'Retry-After': '60' });
      }
    }
  }

  /* Wrong passwords from this address, whichever accounts they were for. */
  if (await _loginFailsAtAddrOver(env, ip)) {
    audit(env, 'auth_fail', { email: em, reason: 'ip_fail_throttled' });
    return json({ error: 'Too many sign-in attempts from here. Give it a moment.',
                  code: 'rate_limited' }, 429, { 'Retry-After': '600' });
  }

  // brute-force throttle: cap failed password attempts per email+IP
  const rlKey = `authfail:${em}:${ip}`;
  {
    const fails = parseInt(await env.AMV_KV.get(rlKey) || '0', 10);
    if (fails >= 8) { audit(env, 'auth_fail', { email: em, reason: 'throttled' }); return json({ error: 'Too many attempts. Please wait a few minutes and try again.' }, 429); }
  }
  /* AMV-026: ONE ANSWER, WHATEVER IS TRUE ON THIS SIDE.

     "no such account" with a 404 and "wrong password" with a 401 are two
     different answers, and the difference is the whole of the question an
     attacker is asking. Point a list of a million addresses at this endpoint
     and it sorts them into customers and strangers, for free, with no password
     guessed - which is a breach on its own for anybody whose membership here is
     private, and the shortlist for credential stuffing for everybody else.

     Every failure below is now the same status, the same code and the same
     sentence. The reason is still recorded server-side, where an operator can
     see it and an attacker cannot.

     The check on the password's LENGTH moved above the account lookup, because
     it is a fact about the request rather than about the account and answering
     it early keeps it out of the enumeration set. */
  { const bad = _passwordTooLong(password); if(bad) return json(bad, 400); }

  const SAME_ANSWER = { error:'That email and password do not match an account.', code:'bad_credentials' };
  const acct0 = await DB.get(env, 'acct', em);
  if(!acct0){
    await _noteAuthFail(env, rlKey); await _loginFailAtAddr(env, ip);
    audit(env,'auth_fail',{email:em,reason:'no_account'});
    /* The same work, so the CLOCK does not answer the question the status code
       no longer does. Without this a missing account returns in a millisecond
       and a real one takes as long as PBKDF2 does, which is the same disclosure
       measured with a stopwatch instead of read off the screen. */
    await _hashPassword(password, 'absent-account-timing-salt', PBKDF2_ITERATIONS).catch(() => {});
    return json(SAME_ANSWER, 401);
  }
  const acct = acct0;
  // FAIL CLOSED: only a real email-password account with a stored password hash
  // may obtain a token here. A federated account (provider !== 'email', or no
  // pwHash) has no password to check, so it must be rejected - never fall through
  // to issueTokens. This closes both the provider-impersonation bypass and the
  // "any password logs in a federated account" bypass.
  if(acct.provider !== 'email' || !acct.pwHash){
    await _noteAuthFail(env, rlKey); await _loginFailAtAddr(env, ip);
    audit(env,'auth_fail',{email:em,reason:'wrong_method'});
    /* Same reason as above: this branch skipped the hashing entirely, so a
       Google account and a password account were a stopwatch apart. */
    await _hashPassword(password, acct.salt || 'absent-account-timing-salt', acct.pwIter || PBKDF2_ITERATIONS).catch(() => {});
    return json(SAME_ANSWER, 401);   // generic - never reveal the account's provider
  }
  // verify using the iteration count the hash was MADE with (default 100k for
  // pre-upgrade accounts), so raising the global count never locks anyone out
  // and with the pepper it names, if any; compared in constant time
  const ok = await _pwMatches(env, acct, password);
  if(!ok){
    await _noteAuthFail(env, rlKey); await _loginFailAtAddr(env, ip);
    await _signinFailAdd(env, em);
    audit(env,'auth_fail',{email:em,reason:'bad_password'});
    /* Shown to the account owner: a run of these is how someone finds out their
       password is being guessed, which is the single most useful thing an
       activity log can tell them. */
    /* Coalesced to at most one entry per 15 minutes per account. Without that,
       a distributed guessing run against one address is an unbounded write
       amplifier on that account's log - the per-IP throttle above does not
       bound it, because the attacker supplies the IPs. The user still sees a
       run of entries across the hours an attack lasts, which is the signal
       that matters; they do not need one line per guess. */
    try{
      const seen = `alogfail:${em}`;
      if(!(await env.AMV_KV.get(seen))){
        await env.AMV_KV.put(seen, '1', { expirationTtl: 900 });
        await _userEvent(env, request, em, 'sign_in_failed', { reason: 'wrong password' });
      }
    }catch(e){ /* logging must never change the outcome of a sign-in */ }
    return json(SAME_ANSWER, 401);
  }
  // success - clear the failure counter
  try{ await env.AMV_KV.delete(rlKey); }catch(e){ /* cleanup of a record already spent or fenced; it expires or is retried on its own */ }
  // transparent upgrade: below the current count, or not under the current
  // pepper, re-hash now with the password that just proved itself
  if(await _pwNeedsUpgrade(env, acct)){
    try{
      const pw = await _pwRecord(env, password, acct.salt);
      /* AMV-196: under the record lock, re-reading inside it, and ONLY if the
         stored hash is still the one this login verified against.

         Writing the whole record back from a read taken at the top of the
         request is how a password reset gets silently undone: somebody resets
         because they think they are compromised, a login with the OLD password
         is in flight, and it restores the old hash and salt. The reset reports
         success, the new password does not work, and the old one still does.

         An upgrade is a nice-to-have; losing a password change is not. If the
         record moved underneath us, the upgrade is skipped - the next login
         does it. */
      await _withAcct(env, em, (fresh) => {
        if (!fresh || fresh.pwHash !== acct.pwHash || fresh.salt !== acct.salt) return;
        _pwApply(fresh, pw);
      });
    }catch(e){ /* non-fatal - login still succeeds */ }
  }
  /* AN AUTHENTICATOR APP, WHERE THERE IS ONE, IS THE OTHER HALF instead of
     the emailed code: the account's mailbox alone then no longer opens it
     (73-passkeys-and-mfa.js). A device that has proved itself before is
     trusted the same way either way. */
  if (_acctFactors(acct).totp && !(await _deviceTrusted(env, request, body, em)))
    return _mfaAsk(env, em, acct.name || name || '');
  /* THE PASSWORD IS ENOUGH - unless this account has just had a run of wrong
     passwords (SIGNIN_CODE_AFTER_FAILS, above). Then, on a device it has not
     proved itself on, the other half is a code sent to the address - see
     _startSignInCode. */
  let trust = null;
  if (_codesOn(env) && (await _signinFails(env, em)) >= SIGNIN_CODE_AFTER_FAILS) {
    trust = await _deviceTrustState(env, request, body, em);
    if (!trust.trusted) { const c = await _startSignInCode(env, request, em, acct.name || name || '', 'signin', null, trust.reason, body.lang); if (c) return c; }
  }
  await _signinFailsClear(env, em);
  try{ await _markActive(env, em); }catch(e){ /* a count for the owner's figures: never decides access or money */ }
  await _userEvent(env, request, em, 'signed_in');
  /* Trust is counted from the LAST sign-in, not the first code: somebody who
     signs in every week should not be asked for a code every thirty days. */
  if (trust && trust.trusted) return _withDeviceTrust(env, em, _tokenResponse, await issueTokens(env, em, acct.name || name || '', await _sessOpen(env, request, em)));
  return _tokenResponse(env, await issueTokens(env, em, acct.name || name || '', await _sessOpen(env, request, em)));
}

