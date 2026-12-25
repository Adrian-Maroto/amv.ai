"use strict";
/* RANDOM IDS FROM THE BROWSER'S CRYPTOGRAPHIC SOURCE (Nov 3 audit SEC-002).
   Conversation, project, file and memory ids are kept and synced: two made
   in the same millisecond on two devices must not collide, and none should be
   guessable. Math.random is neither. Base-36, `n` characters. */
function _rid(n){ const a = new Uint8Array(n); crypto.getRandomValues(a); let s = ''; for (const b of a) s += (b % 36).toString(36); return s; }

const $ = id => document.getElementById(id);
// Bind an event listener. To make setup/render functions safe to run repeatedly
// (e.g. on every tab switch) without stacking duplicate listeners on persistent
// elements, we de-duplicate bindings of the SAME named handler for the same
// event on the same element. Anonymous closures are always bound (they're
// normally attached to freshly-created elements, so there's nothing to stack,
// and skipping the name-based key avoids any chance of two distinct closures
// colliding). This closes the double-fire class by construction with zero risk
// to existing behavior.
const on = (el, ev, fn) => {
  if(!el || typeof fn!=='function') return;
  if(fn.name){
    try{
      const sig = ev+'|'+fn.name;
      el.__amvOn = el.__amvOn || {};
      if(el.__amvOn[sig]) return;   // this named handler is already bound for this event
      el.__amvOn[sig] = true;
    }catch(e){ /* fall through and bind normally */ }
  }
  el.addEventListener(ev, fn);
};

/* CLICKING THE DARK PART CLOSES IT. CLICKING THE PANEL DOES NOT.

   Every overlay in AMV is a backdrop with a panel inside it, and the backdrop's
   click closes the thing. Keeping that click off the panel used to be written
   ON the panel, as onclick="event.stopPropagation()" - thirty-seven times.

   That is the wrong element to put it on, and it broke things. `data-dact` is
   dispatched by ONE listener on `document`, so a stopPropagation anywhere
   inside a panel kills every delegated button underneath it during the bubble.
   A recent-chat row in a project card shipped like that and did nothing at all
   when clicked (LESSONS #5, and the e2e file named after it). It also required
   an inline handler on every panel, which is what kept 'unsafe-inline' in the
   script CSP - so one wrong idiom cost the strongest header we have.

   The question the backdrop is actually asking is "did this click land on ME",
   and only the backdrop can answer it. `e.target === e.currentTarget` answers
   it exactly, needs nothing on the panel, and lets the click keep bubbling to
   the delegated dispatcher where it belongs. */
/* AND NOW THE DARK PART DOES NOT CLOSE IT AT ALL.

   The owner's words: "when I'm signing in and I click out of the sign in tab
   it closes it - make sure it only works when you click X." A click that lands
   a few pixels outside a form is the commonest accident there is, and on a
   sign-in, a payment or a half-written listing it throws away what was typed.
   So a pop-up ends only on purpose: its X, its Cancel, or Escape. A click on
   the backdrop answers with a small nudge of the panel instead, so it is plain
   the click was seen and that the way out is the X.

   Still one helper, still `e.target === e.currentTarget`, and `fn` is still
   taken so the fifty call sites read as what they are - the thing that closes
   this dialog - even though the backdrop no longer calls it. */
const onBackdrop = (el, fn) => {
  if(!el || typeof fn!=='function') return;
  _dirFields(el);                         // what a field opens with reads its own way
  el.addEventListener('click', (e) => {
    if(e.target !== e.currentTarget) return;
    const panel = el.firstElementChild;
    if(!panel) return;
    panel.classList.remove('ov-nudge');
    void panel.offsetWidth;               // restart the animation on a second click
    panel.classList.add('ov-nudge');
    setTimeout(() => { try{ panel.classList.remove('ov-nudge'); }catch(_){} }, 400);
  });
};
try{ window.onBackdrop = onBackdrop; }catch(e){}
/* THE ONE DIRECTIVE A META TAG CANNOT DELIVER.

   The page's CSP carries `frame-ancestors 'none'`, and it has never done
   anything. The spec requires a policy delivered in a <meta> element to DROP
   frame-ancestors, and browsers say so out loud in the console. So the line
   that was supposed to stop AMV being put inside somebody else's page was a
   defence on paper for as long as it has been written down.

   That matters here more than on most sites. This page is where somebody
   approves a payment, confirms a payout, deletes their account and connects a
   bank. Clickjacking is exactly the attack those buttons are worth.

   The API is covered - the Worker sends X-Frame-Options and frame-ancestors as
   real headers, which work. A static file served by the host cannot, so the
   page answers the question itself, in code that runs.

   One frame is legitimate: the embeddable widget IS AMV's own page loaded in an
   iframe on a customer's site, deliberately, with `#embed=1`. It has no signed
   in account and no session to steal, so it is the exception and the only one.

   A cross-origin parent makes reading `top.location` throw, and that throw is
   itself the answer: something is framing us that we cannot see. Treated as
   framed rather than swallowed, because the case where the check breaks is the
   case where it is needed. */
function _framedWithoutPermission(){
  try{
    if(window.top === window.self) return false;                  // nobody is framing us
    if(String(location.hash||'').indexOf('embed=1') >= 0) return false;  // the widget, on purpose
    return true;
  }catch(e){
    /* Reading window.top threw, which only happens cross-origin - so we are
       framed, by someone we are not allowed to look at. */
    return String(location.hash||'').indexOf('embed=1') < 0;
  }
}

/* Refuse to render, and say why in a sentence somebody can act on. Deliberately
   NOT a frame-buster: navigating a page the visitor did not ask to leave is its
   own hostile act, and a sandboxed iframe blocks it anyway. A link they choose
   to click ends up in the same place, honestly. */
function _renderFramedRefusal(){
  try{
    const url = location.origin + location.pathname;
    document.body.className = 'framed-stop';
    document.body.innerHTML =
      '<div class="fstop">' +
        '<div class="fstop-mark">AMV</div>' +
        '<h1 class="fstop-t">AMV does not run inside another site</h1>' +
        '<p class="fstop-p">This page is embedded in a page that is not AMV. ' +
          'Because AMV can approve payments and change your account, it will not ' +
          'load here - a page you cannot see should not be able to sit over those ' +
          'buttons.</p>' +
        '<a class="fstop-b" href="' + escH(url) + '" target="_top" rel="noopener noreferrer">Open AMV directly</a>' +
      '</div>';
  }catch(e){
    try{ document.body.textContent = 'AMV does not run inside another site.'; }catch(_){}
  }
}

/* === per-account storage scoping ===
   Every data key is namespaced by the logged-in user's email so accounts
   on the same browser cannot see each other's data. A small allowlist of
   device-level keys (login record, theme, oauth handoff) stays global. */
/* NOTE: 'amv_links' (linked/family accounts) is deliberately global rather
   than per-user. A link is shared data BETWEEN two accounts - the person being
   asked must be able to see and approve the request from their own session, so
   it cannot live in the requester's private bucket. It is safe because every
   read filters by the signed-in identity (AMVFamily.check/mine), and because
   the server is authoritative for links once the backend is connected. */
const _GLOBAL_KEYS = new Set(['amv_cookie_session','amv_links','amv_user','amv_theme','amv_accent','amv_sb_rail','amv_recents_shut','amv_recents_shut_ws','amv_session_started','amv_credits','amv_credits_autoreload','amv_reduce_motion','amv_mute_chime','amv_oauth_return','amv_oauth_state','amv_gtoken','amv_gtoken_exp','amv_gauth','amv_api_base','amv_api_token','amv_api_refresh','amv_token_exp','amv_refresh_cookie','amv_owner','amv_lang','amv_support_email','amv_dev_split','amv_turnstile_site',
  'amv_market_local','amv_market_purchases','amv_market_wallet','amv_market_ratings','amv_market_reviews','amv_market_installed','amv_market_threads',
  'amv_cookie_consent','amv_analytics_id',
  /* An invite code is captured before anyone is signed in, and belongs to the
     visit rather than to an account - scoping it per-user would file it under
     'guest' and then hide it the moment the account it was meant for existed. */
  'amv_ref_code',
  /* Which server issued this device's tokens. The tokens are per device, so
     the binding is too: scoped, it was filed under 'guest' at sign-up (the
     tokens arrive before the account is on screen) and read back as empty
     once the account was - which disabled the binding and lost the record of
     where the session lived (LESSONS 551). */
  'amv_api_token_origin',
  /* A team invite or join link opened signed out waits for the account it
     brings: scoped, it was filed under 'guest' and read back empty (Dec 19). */
  'amv_pending_invite','amv_pending_join']);
/* These were global, and should never have been. They are one person's
   profile and choices - the nickname AMV calls you, what you do, and the custom
   instructions that go into the system prompt - so on a shared device the
   second account to sign in was greeted by the first person's name, assumed to
   do their job, and answered according to their instructions. Custom
   instructions are exactly where people write things they would not say twice.

   Moved on sign-in rather than simply re-scoped, because re-scoping alone would
   make an existing user's profile appear to vanish. The move is one-off per
   device: whoever signs in first inherits what was already visible to everyone,
   and nobody after them sees it. */
const _MIGRATE_TO_USER = ['amv_nickname','amv_work','amv_instructions',
  'amv_location_opt','amv_improve_opt','amv_cap_websearch','amv_cap_memory','amv_cap_chats',
  'amv_cap_suggestions','amv_skills','amv_active_skills','amv_plugin_web',
  'amv_plugin_code','amv_plugin_canvas','amv_plugin_automations','amv_plugin_vision',
  /* These three were written through raw localStorage, which skips scoping
     entirely - so they were shared by every account on the device. The
     scheduled-jobs list is the serious one: it carries goal text and was
     executed under whoever was signed in. */
  'amv_autosched','amv_autonomy_paused','amv_build_models'];

/* A binding saved before it became per device: adopt it once. The signed-in
   account's copy first, then the one filed under 'guest' at sign-up. */
try{
  if(localStorage.getItem('amv_api_token_origin') === null){
    let who = ''; try{ const u = JSON.parse(localStorage.getItem('amv_user') || 'null'); who = String((u && u.email) || '').toLowerCase(); }catch(e){}
    const keys = (who ? ['u:'+who+'|amv_api_token_origin'] : []).concat(['u:guest|amv_api_token_origin']);
    for(const k of keys){
      const v = localStorage.getItem(k);
      if(v){ localStorage.setItem('amv_api_token_origin', v); break; }
    }
    for(const k of keys) localStorage.removeItem(k);
  }
}catch(e){}

function _migrateScopedKeys(email){
  try{
    const who = String(email||'').toLowerCase(); if(!who) return;
    for(const k of _MIGRATE_TO_USER){
      const scoped = 'u:'+who+'|'+k;
      if(localStorage.getItem(scoped) !== null) continue;   // already theirs
      const old = localStorage.getItem(k);
      if(old === null) continue;
      localStorage.setItem(scoped, old);
      /* Removed, not copied. Leaving it is the leak. */
      localStorage.removeItem(k);
    }
  }catch(e){}
}
try{ window._migrateScopedKeys=_migrateScopedKeys; }catch(e){}

function _scopeKey(k){
  if(_GLOBAL_KEYS.has(k)) return k;
  let who='guest';
  try{ if(typeof S!=='undefined' && S && S.user && S.user.email) who=S.user.email.toLowerCase(); }
  catch(e){}
  if(who==='guest'){ try{ const u=JSON.parse(localStorage.getItem('amv_user')||'null'); if(u&&u.email) who=u.email.toLowerCase(); }catch(e){} }
  return 'u:'+who+'|'+k;
}
/* WHEN SOMETHING HAPPENED, IN THE LANGUAGE THE SCREEN IS IN.

   Four screens each wrote their own "2h ago" / "5 minutes ago" / "yesterday",
   in English, whatever language the person chose. The browser already knows
   how every language says it, so there is one helper and it asks the browser.
   style: 'long' (5 minutes ago), 'short' (5 min. ago), 'narrow' (5m ago).
   Past a week it is a date, which reads better than "23 days ago". A time in
   the future reads "in 5 minutes". */
function amvAgo(ts, style){
  const t = +ts || 0; if(!t) return '';
  const d = (Date.now() - t) / 1000, a = Math.abs(d), sign = d >= 0 ? -1 : 1;
  const lang = _locOf(document.documentElement.lang) || 'en';
  if(a >= 7 * 86400){ try{ return new Date(t).toLocaleDateString(lang, { month:'short', day:'numeric' }); }catch(e){ return new Date(t).toLocaleDateString(_loc()); } }
  try{
    const f = new Intl.RelativeTimeFormat(lang, { numeric:'auto', style: style || 'long' });
    if(a < 60) return f.format(0, 'second');
    if(a < 3600) return f.format(sign * Math.round(a / 60), 'minute');
    if(a < 86400) return f.format(sign * Math.round(a / 3600), 'hour');
    return f.format(sign * Math.round(a / 86400), 'day');
  }catch(e){
    const m = Math.round(a / 60), w = m < 1 ? 'just now' : m < 60 ? m + ' min' : m < 1440 ? Math.round(m / 60) + ' h' : Math.round(m / 1440) + ' d';
    return m < 1 ? w : (sign < 0 ? w + ' ago' : 'in ' + w);
  }
}
try{ window.amvAgo = amvAgo; }catch(e){}

/* ONE WAY TO HAND SOMEBODY A FILE.

   There were fourteen copies of this four-line dance across the app, and they
   had drifted: three append the anchor to the document before clicking it and
   the rest click a detached one. Studio's Download appends; Dev's did not.

   Being straight about the evidence: a detached anchor downloads fine in
   Chromium, which is the only engine testable here, so no failure was
   REPRODUCED. Appending is the pattern browsers have historically required and
   that every serious implementation still uses defensively, and it costs
   nothing - the element is added and removed within one synchronous call and
   never paints. So this is alignment on the safer of two behaviours, not a
   verified bug fix, and it should not be read as one.

   What IS certain is that fourteen copies of anything drift, and these already
   had. AMV-D007 is about exactly that.

   Converted so far: the Build surfaces (Studio and Dev), which is where the
   divergence was found. The remaining sites - chat artifacts, activity log,
   audit log, workspace exports, integrations - are catalogued in
   docs/PLAN-D007-BUILD.md rather than changed in a commit about something else. */
function amvDownload(filename, content, type){
  try{
    const blob = (content instanceof Blob) ? content : new Blob([content], { type: type || 'text/plain' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url;
    a.download = filename || 'download.txt';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    /* Revoked on a timer rather than immediately: some browsers read the blob
       asynchronously after the click returns, and revoking too early gives an
       empty file. */
    setTimeout(() => { try{ URL.revokeObjectURL(url); }catch(e){} }, 2000);
    return true;
  }catch(e){ return false; }
}
try{ window.amvDownload = amvDownload; }catch(e){}

/* The language the page is in, for what the server writes to a person - the
   sign-in and reset emails (76-email-words.js). Sent in the body of those
   requests: a custom header would have to be allowed by every server this
   page can reach, and a page newer than its server would fail every call. */
function _amvLangTag(){ try{ const l=_lang(); return l && l!=='auto' ? l : ''; }catch(e){ return ''; } }
// Detect a storage-quota failure across browsers (name varies by engine).
function _isQuotaErr(e){
  return !!e && (e.name==='QuotaExceededError' || e.name==='NS_ERROR_DOM_QUOTA_REACHED' || e.code===22 || e.code===1014);
}
// One-time, non-nagging notice when local storage is full. We don't auto-evict
// the user's conversations (that would lose their work silently); instead we
// tell them once so they can connect a backend to sync, or clear old chats.
let _quotaNotified=false;
function _notifyStorageFull(){
  if(_quotaNotified) return; _quotaNotified=true;
  try{
    if(typeof toast==='function'){
      toast('This device\u2019s storage is full, so new work may not be kept here. Remove some old chats or files to make room.','error',7000);
    }
  }catch(e){}
}
/* WHAT CANNOT BE READ IS NOT EMPTY (Dec 22). A saved list that would not parse
   came back as null, the same as no list, so its screen started from nothing -
   and the next save wrote that nothing over the only copy there was. The first
   write to such a key now moves what was there aside, whole; where it cannot be
   moved, nothing is written over it. */
const _UNREAD = new Set();
function _unreadAside(at){
  const raw = localStorage.getItem(at); let to = at + '~unread', n = 1;
  while(raw && localStorage.getItem(to) !== null){ if(localStorage.getItem(to) === raw) break; to = at + '~unread' + (++n); }
  /* Taken away first, so there is room for it; put back if it will not go. */
  if(raw){ localStorage.removeItem(at); try{ localStorage.setItem(to, raw); }catch(e){ localStorage.setItem(at, raw); throw e; } }
  _UNREAD.delete(at);
  try{ toast(T('Some saved work on this device could not be read. AMV has kept it aside instead of writing over it, and Export my data includes it.'), 'info', 12000); }catch(e){ console.warn('kept aside', to, e); }
}
const store = (k,v) => { try{ const at=_scopeKey(k); if(_UNREAD.has(at)) _unreadAside(at); localStorage.setItem(at,JSON.stringify(v)); return true;}catch(e){ if(_isQuotaErr(e)) _notifyStorageFull(); else console.warn('localStorage store failed', k, e); } };
const load = k => { let at, raw; try{ at=_scopeKey(k); raw=localStorage.getItem(at); return JSON.parse(raw); }catch(e){ if(raw && /^\s*[[{]/.test(raw)) _UNREAD.add(at); console.warn('localStorage load failed', k, e); return null; } };
const loadStr = k => { try{ return localStorage.getItem(_scopeKey(k))||''; }catch(e){ console.warn('localStorage loadStr failed', k, e); return ''; } };
const saveStr = (k,v) => { try{ localStorage.setItem(_scopeKey(k),v); }catch(e){ if(_isQuotaErr(e)) _notifyStorageFull(); else console.warn('localStorage saveStr failed', k, e); } };
/* ============================================================
   AMV_API - backend client.
   When AMV_API.base is set (to your deployed Worker URL), the app
   talks to the live backend for AI, jobs, approvals, and handoff.
   When it is empty, the app runs in LOCAL mode (per-browser demo,
   using the same storage as before). Flip live by setting the URL
   in Settings (saved to amv_api_base) - no code change needed.
   ============================================================ */
/* AMV-013: only ever attach the bearer token to the exact HTTPS origin that
   issued it. If the configured API base is swapped to another origin (injected
   config, a tricked user, or a future DOM bug), refuse to attach the token so it
   can't be exfiltrated. Re-pointing to a new backend just requires signing in
   again. localhost/127.0.0.1 are allowed for local development. */
/* AMV-061: fetch() with an actual deadline, for the calls that do not go through
   AMV_API._fetch (the AI engine, the connection test, third-party APIs).
   A plain fetch() only rejects when the connection FAILS. A connection that
   stalls - captive portal, phone switching networks, a dead tunnel whose socket
   is still open - leaves the promise pending forever, and every caller waiting
   on it is stuck with a spinner that will never stop. `ms` bounds time to the
   first byte; the body then gets its own grace so a half-delivered response
   cannot hang either. Pass stream:true when the caller reads the body itself. */
/* A CANCEL THAT IS PASSED IN IS A CANCEL THAT HAPPENS.  (AMV-AUD-014)

   Both network wrappers below build their own AbortController for the
   deadline and hand fetch ITS signal - which silently replaced any signal the
   caller had passed. A request somebody cancelled carried on: the model kept
   generating, the provider kept billing, and a retry could start the work
   again after it had been cancelled. An already-cancelled signal was not even
   looked at before the request went out.

   So the caller's signal is linked INTO the deadline's controller: either one
   aborts the request, and the body read that follows with it, since the same
   signal governs the stream. The link is left in place after the headers
   arrive on purpose - the body is read afterwards, and a cancel while it
   streams has to reach it. A cancel is reported as a cancel (`AbortError`),
   never as "the server did not respond", because the two lead to opposite
   next steps: one is retried, the other must not be. */
function _abortError(){
  const e = new Error('Cancelled.');
  e.name = 'AbortError'; e.code = 'cancelled';
  return e;
}
function _isAbort(e){ return !!(e && (e.name === 'AbortError' || e.code === 'cancelled')); }
function _linkSignal(from, ctrl){
  if(!from || !ctrl) return;
  if(from.aborted){ try{ ctrl.abort(); }catch(_){} return; }
  try{ from.addEventListener('abort', () => { try{ ctrl.abort(); }catch(_){} }, { once:true }); }catch(_){}
}
/* A wait that a cancel ends early - for backoff between retries, which is
   exactly where a cancelled request would otherwise be sent again. */
function _abortableWait(ms, signal){
  return new Promise((resolve, reject) => {
    if(signal && signal.aborted) return reject(_abortError());
    const t = setTimeout(resolve, ms);
    const onAbort = () => { clearTimeout(t); reject(_abortError()); };
    if(signal && signal.addEventListener) signal.addEventListener('abort', onAbort, { once:true });
  });
}
try{ window._isAbort=_isAbort; window._abortableWait=_abortableWait; }catch(e){}

async function fetchDeadline(url, init, ms){
  const o = init || {};
  const caller = o.signal || null;
  if(caller && caller.aborted) throw _abortError();
  const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  _linkSignal(caller, ctrl);
  let timedOut = false;
  const arm = t => setTimeout(() => { timedOut = true; try{ ctrl && ctrl.abort(); }catch(_){} }, t);
  const timer = ctrl ? arm(ms || 30000) : null;
  try{
    const r = await fetch(url, ctrl ? Object.assign({}, o, { signal: ctrl.signal }) : o);
    clearTimeout(timer);
    // Deliberately not cleared: harmless once the body is read, and the only
    // thing standing between a stalled body and an infinite wait.
    if(ctrl && !o.stream) arm(o.bodyTimeout || 20000);
    return r;
  }catch(e){
    clearTimeout(timer);
    if(caller && caller.aborted) throw _abortError();
    if(typeof navigator !== 'undefined' && navigator.onLine === false){
      throw new Error('You appear to be offline. Check your connection and try again.');
    }
    if(timedOut) throw new Error('The server did not respond in time. Please try again.');
    throw e;
  }
}
try{ window.fetchDeadline = fetchDeadline; }catch(e){}
function _originOf(u){ try{ return new URL(u).origin; }catch(e){ return ''; } }
function _isSecureApiOrigin(o){ return /^https:\/\/[^/]+$/.test(o) || /^https?:\/\/((?:[a-z0-9-]+\.)*localhost|127\.0\.0\.1)(:\d+)?$/.test(o); }
/* THE BACKEND THIS BUILD SHIPS WITH.

   `base` read localStorage and nothing else, so it was empty for anybody who
   had not typed a Worker URL in themselves. The owner does that once in
   Settings and their own browser is fully live - which is precisely why it
   survived: on the only machine anyone tested, everything worked. For every
   other visitor the app fell back to its local demo permanently. No engine, no
   server account, no checkout. AMV could not take money from a stranger.

   The address now travels with the artifact, in a meta tag written either by
   hand or by `AMV_API_BASE=... node build.mjs`. Read once and cached, and held
   to the same secure-origin rule as a typed one - the access token is bound to
   the origin that issued it, so an http or cross-origin default would simply
   have its Authorization header stripped and fail in a confusing way. */
let _apiBaseDefault=null;
function _defaultApiBase(){
  if(_apiBaseDefault!==null) return _apiBaseDefault;
  _apiBaseDefault='';
  try{
    const m=document.querySelector('meta[name="amv-api-base"]');
    const v=((m&&m.getAttribute('content'))||'').trim().replace(/\/+$/,'');
    if(v && _isSecureApiOrigin(_originOf(v))) _apiBaseDefault=v;
  }catch(e){}
  return _apiBaseDefault;
}
try{ window._defaultApiBase=_defaultApiBase; }catch(e){}

/* THE ADDRESS, RESOLVED - NOT THE PER-DEVICE OVERRIDE.

   `loadStr('amv_api_base')` is the override somebody types in Settings to point
   ONE browser somewhere else. It is empty on every normal visit, because a
   configured deployment carries its address in a meta tag the build writes.

   Twenty-odd places read that key directly and treated an empty answer as "no
   backend": the founder dashboard's Load stats did nothing, the go-live
   readiness panel said connect a backend first, the embed widget fell back to
   its own origin, and the API docs printed a placeholder URL - all on a
   deployment that was correctly configured. Every one of them looked like a
   dead button rather than a wrong lookup.

   This is what they should have been asking. Same resolution as AMV_API.base,
   written standalone so it is safe to call before that object exists. */
function apiBase(){
  try{ return String(loadStr('amv_api_base') || _defaultApiBase() || '').replace(/\/+$/, ''); }
  catch(e){ return ''; }
}
try{ window.apiBase=apiBase; }catch(e){}
/* WHETHER THAT ADDRESS IS THIS DEVICE'S OVERRIDE OR THE DEPLOYMENT'S OWN.

   A different question from `apiBase()`, and Settings needs both: after an
   override is cleared the built-in address reappears in the box, and without
   saying which kind it is that looks like the clear did nothing. Answered HERE
   rather than by reading the key in the pane, because every other module
   reading `amv_api_base` directly is the defect this module exists to end - a
   suite fails the moment one does. */
function apiBaseIsOverride(){
  try{ return !!String(loadStr('amv_api_base') || '').trim(); }catch(e){ return false; }
}
try{ window.apiBaseIsOverride=apiBaseIsOverride; }catch(e){}

/* THE PUBLIC SETTINGS A VISITOR NEEDS, FROM THE BACKEND THAT HAS THEM.

   The Worker holds GOOGLE_CLIENT_ID. The browser did not - so "Continue with
   Google", the first button on the sign-up sheet, was dead for everybody
   except the owner, who had pasted the id into their own Settings once. The
   same shape as the backend URL: config living in one person's localStorage
   that every visitor needs.

   Fetched once on boot and written into the keys the app already reads, so
   nothing downstream changes. A value the owner has set LOCALLY is never
   overwritten - a device pointed at staging keeps its own ids. Only values
   that are public by design are served; see publicConfig in the Worker. */
const _PUBLIC_CONFIG_MAP = {
  googleClientId: 'amv_gauth',
  /* No paypalClientId. It was here for a browser-side PayPal SDK that built
     and captured its own orders, which had to go - the browser stated the
     price and confirmed the capture. PayPal is server-side now, so the client
     id has no consumer in a browser and serving it would be surface with no
     purpose. */
  supportEmail:   'amv_support_email',
  /* The half of Turnstile that is public by design - it appears in the widget's
     own markup. Without a route to the browser the widget can never render, and
     a Worker that has TURNSTILE_SECRET would refuse every sign-up on the site
     for want of a token nobody could produce. */
  turnstileSiteKey: 'amv_turnstile_site',
};
/* DONE MEANS IT HAPPENED, NOT THAT IT WAS ATTEMPTED.

   This set `_publicConfigDone = true` as its second statement - before reading
   the base, before the fetch, before knowing there was anything to do. The page
   calls it exactly once, at boot, so any early return burned the only attempt
   that would ever be made and left every value it fetches permanently absent:
   the Google button dead, and the captcha's site key never arriving, on a
   deployment whose Worker was serving both correctly.

   Two early returns could do it. An empty base - a first paint where the
   address had not resolved yet, or a device with no backend configured - and a
   fetch that simply failed, which on a school or office network is an ordinary
   Tuesday. Neither is a permanent condition, and both were treated as one.
   Worse, it is invisible: there is no error, the values are just missing, and
   reloading looks like it should help while the flag is set again in the same
   place.

   So the flag now means "we have the config", and a separate in-flight flag
   does the job it was accidentally doing - keeping two concurrent calls from
   both fetching. A missing base or a failed request leaves both clear, so the
   next caller gets a real attempt. */
/* WHY THE CONFIG IS MISSING, WHICH IS NOT THE SAME AS IT BEING ABSENT.

   "This deployment has no captcha" and "this deployment has a captcha whose
   key we could not fetch" are the same value downstream - an empty string -
   and they need opposite behaviour. The first should hide the box; the second
   must say so, because the SERVER will still demand a token and the person is
   about to be told to complete a verification that is not on their screen.

   Nothing recorded the difference, so the honest message could not be written
   even though everything needed to write it was known at the time. */
let _publicConfigFail = '';
/* Plans this deployment has a yearly price for. Empty until public config is
   read, and empty forever on a deployment that sells monthly only - which is
   the state every deployment starts in. */
let _YEARLY_PLANS = [];
/* Plans PayPal can be paid for here ({plans, test}), as the server says; null until
   it does, and on a deployment where PayPal is not set up from end to end. In
   PayPal's sandbox only the owner may pay, so nobody else is shown it. */
let _PAYPAL_PLANS = null;
function _paypalOffered(plan){
  const p = _PAYPAL_PLANS;
  return !!p && p.plans.indexOf(String(plan)) >= 0 && (!p.test || (typeof isOwnerMode === 'function' && isOwnerMode()));
}
/* Each plan's price as the processor holds it, {plan:{month|year:{amount
   (minor units), currency}}}, from public config (B23-31). Empty when the
   server could not read them; the plans page then says so. */
let _PLAN_PRICES = {};
/* The processor's quote for a plan and cadence: whole amount, three-letter
   currency, and how many decimals it carries - or null, never a guess. */
function _planQuote(plan, c){
  const q = _PLAN_PRICES && _PLAN_PRICES[plan] && _PLAN_PRICES[plan][c];
  return q && Number.isInteger(q.amount) && q.amount >= 0 && /^[a-z]{3}$/.test(q.currency || '') && Number.isInteger(q.exp) && q.exp >= 0 && q.exp <= 3 ? q : null;
}
/* A quote as money, divided (a year as a month) or multiplied (seats). */
function _quoteText(q, div, times){
  const d = div ? Math.min(2, q.exp) : q.exp, v = q.amount * (times || 1) / Math.pow(10, q.exp) / (div || 1);
  try { return _curOut(new Intl.NumberFormat(_loc(), { style: 'currency', currency: q.currency.toUpperCase(), minimumFractionDigits: d, maximumFractionDigits: d }).format(v)); }
  catch (e) { return q.currency.toUpperCase() + ' ' + v.toFixed(d); }
}
/* An amount in US dollars the way the person's language writes it: "$20", "20 US$", "20 $". Whole when
   it is whole, or with its cents where cents are being counted. One function for every price AMV
   writes: the team card said "20 US$" in Spanish while the plan page beside it said "$20" (Dec 22). */
/* In a line that runs from the right the sign of "US$" came loose from its letters - "$US 20" (Dec 25). */
function _curOut(s){ return s.replace(/^(\u200f.*)US\$$/, '$1\u200eUS$$\u200e'); }
function _usd(n, cents){
  const v = +n || 0, d = cents || v % 1 ? 2 : 0;
  try { return _curOut(new Intl.NumberFormat(_loc(), { style: 'currency', currency: 'USD', minimumFractionDigits: d, maximumFractionDigits: d }).format(v)); }
  catch (e) { return '$' + v.toFixed(d); }
}
/* What n Team seats cost a month: the processor's seat price when it gave
   one (Build 24 audit A28), the plan table's only when it did not. */
function _seatCost(n){
  const q = _planQuote('team', 'month');
  return q ? _quoteText(q, 0, n) : _usd(n * (+((typeof PLANS !== 'undefined' && PLANS.team && PLANS.team.price) || 20)));
}
/* A count grouped the way the reader's language groups it - 1,333,000, not
   1333000 (Build 24 audit A33). */
function _num(v){
  try { return new Intl.NumberFormat(_loc()).format(v); }
  catch (e) { return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
}
/* A size or a measure with its one decimal: "2.3" in English, "2,3" in German. */
function _dec(v){ try{ return new Intl.NumberFormat(_loc(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(v); }catch(e){ return (+v).toFixed(1); } }
/* Server speech, as /v1/public-config describes it. Both false until it says
   otherwise, so nothing is offered that the server has not confirmed. */
let _SPEECH = { listen: false, speak: false };
/* Whether this deployment can score search passages by meaning (79-meaning.js). */
let _MEANING = false;
/* Which connections this deployment offers (publicConfig.connect, 09c), and whether the services of
   the long list can be connected too (connectListed, 12b). */
let _CONN_OFFER = [], _CONN_LISTED = false;
/* And which of AMV's own two ways in work here: 'mail' (a mailbox, with an app password), 'bank'. */
let _CONN_OWN = [];
/* AMV's own hosted browser is switched on here (publicConfig.browser). */
let _WEB_ON = false;
/* Custom is offered only when the server can sell it (publicConfig.customPlan). */
let _CUSTOM_SOLD = false;
function _yearlyAvailable(plan){
  try{ return _YEARLY_PLANS.indexOf(String(plan)) >= 0; }catch(e){ return false; }
}
try{ window._yearlyAvailable=_yearlyAvailable; }catch(e){}
function configUnreachable(){ return _publicConfigFail; }
try{ window.configUnreachable=configUnreachable; }catch(e){}
/* THE SIGN-IN REQUESTS MUST LET THE BROWSER KEEP THE SESSION COOKIE.

   The server sets the refresh token as an HttpOnly cookie on its own host, and
   AMV's page lives on another one (amv.homes and api.amv.homes). A browser
   keeps a cookie from a cross-origin response only when the request was sent
   with credentials: 'include'. Sign-in was not, so the cookie was dropped on
   arrival - and because the reply also said "the refresh token is in a
   cookie", the page stopped keeping its own copy. Result, seen by the owner:
   signed in, fine until the first reload or the first expired access token,
   then "Session expired" on every request, and Connect failed every time.

   'include' only where the server says it uses the cookie. Elsewhere the API
   answers `*`, and a credentialed request to `*` is refused by the browser. */
/* The trusted-device token, for deployments that do not use cookies (where
   they do, it is an HttpOnly cookie and this is never set). Kept per address
   and outside the per-account namespace, because it is read before anybody is
   signed in. It only ever skips the emailed code - the password is still asked. */
function _devTok(email){ try{ return localStorage.getItem('amv_devtok:'+String(email||'').toLowerCase()) || ''; }catch(e){ return ''; } }
function _devTokSet(email, tok){ try{ if(tok) localStorage.setItem('amv_devtok:'+String(email||'').toLowerCase(), tok); }catch(e){} }
function _authCreds(){
  try{
    if(window.AMV_API && AMV_API.cookieAuth) return 'include';
    return loadStr('amv_cookie_session') === '1' ? 'include' : 'same-origin';
  }catch(e){ return 'same-origin'; }
}
try{ window._authCreds=_authCreds; }catch(e){}
let _publicConfigDone=false, _publicConfigInFlight=false, _publicConfigP=null;
/* Callers that need the answer can wait for it; the ones that only want it
   loaded eventually still just call and move on. */
function _loadPublicConfig(){
  if(_publicConfigDone) return Promise.resolve();
  if(_publicConfigInFlight && _publicConfigP) return _publicConfigP;
  _publicConfigP = _loadPublicConfigOnce();
  return _publicConfigP;
}
async function _loadPublicConfigOnce(){
  if(_publicConfigDone || _publicConfigInFlight) return;
  const base=(AMV_API && AMV_API.base) || '';
  if(!base) return;
  _publicConfigInFlight=true;
  try{
    const r=await fetchDeadline(base.replace(/\/$/,'')+'/v1/public-config',{method:'GET'},8000);
    if(!r.ok){ _publicConfigFail = _publicConfigFail || ('the server answered ' + r.status); return; }
    const d=await r.json().catch(()=>null);
    if(!d || !d.ok){ _publicConfigFail = _publicConfigFail || 'the server sent something unreadable'; return; }
    _publicConfigDone=true;
    _publicConfigFail='';
    /* Recorded every time, both ways: a deployment can switch the cookie on
       or off, and a stale "yes" would send credentials to a `*` API. */
    try{ saveStr('amv_cookie_session', d.cookieSession ? '1' : ''); }catch(e){}
    Object.keys(_PUBLIC_CONFIG_MAP).forEach(k=>{
      const key=_PUBLIC_CONFIG_MAP[k];
      const val=String(d[k]||'').trim();
      if(!val) return;
      /* Local wins. Somebody testing against a different Google project has
         typed that id in deliberately. */
      let have=''; try{ have=loadStr(key)||''; }catch(e){}
      if(!have){ try{ saveStr(key, val); }catch(e){} }
    });
    /* WHICH PLANS THIS DEPLOYMENT SELLS BY THE YEAR.

       Not a secret and not stored: a list of plan NAMES, kept in memory for as
       long as the page is open. It decides whether the monthly/yearly choice is
       drawn at all - a toggle that leads to "yearly is not switched on" is a
       toggle that should not have been there, and offering a cheaper-looking
       option that cannot be bought is the worst version of that. */
    try{ _YEARLY_PLANS = Array.isArray(d.yearlyPlans) ? d.yearlyPlans.slice(0,8).map(String) : []; }catch(e){}
    try{ _PLAN_PRICES = (d.planPrices && typeof d.planPrices === 'object') ? d.planPrices : {}; }catch(e){}
    try{ _PAYPAL_PLANS = (d.paypal && Array.isArray(d.paypal.plans)) ? { plans: d.paypal.plans.slice(0,8).map(String), test: d.paypal.test === true } : null; }catch(e){}
    /* Which halves of server speech this deployment has. In memory, like the
       yearly plans: a fact about the server, re-read on every load. */
    try{ _SPEECH = { listen: !!(d.speech && d.speech.listen), speak: !!(d.speech && d.speech.speak) }; }catch(e){}
    _MEANING = d.meaning === true;
    _CONN_OFFER = Array.isArray(d.connect) ? d.connect.slice(0, 200) : []; _CONN_LISTED = d.connectListed === true;
    _CONN_OWN = Array.isArray(d.connectOwn) ? d.connectOwn.slice(0, 8).map(String) : [];
    _WEB_ON = d.browser === true;
    _CUSTOM_SOLD = d.customPlan === true;
    try{ if(S.tab==='integrations') _paintIntegrations(); }catch(e){}

    /* Google's library is initialised at load with whatever id existed then,
       which was nothing on a first visit. Re-run it now one has arrived. */
    try{ if(typeof initGAuth==='function') initGAuth(); }catch(e){}
    /* Same for the captcha - if the sign-up sheet is already open it was drawn
       before the site key existed, and the box hid itself. */
    try{ if(typeof _mountTurnstile==='function') _mountTurnstile(); }catch(e){}
  }catch(e){
    /* A refusal that never left the browser and a server that is down look
       identical here. The policy listener below names the first one properly
       when it happens, so this is only the fallback wording - and it does not
       overwrite a reason already recorded, because that one is better. */
    _publicConfigFail = _publicConfigFail || 'the request could not be sent';
  }
  finally{ _publicConfigInFlight=false; }
}
try{ window._loadPublicConfig=_loadPublicConfig; }catch(e){}
/* What is asked in nobody's name: what the server tells anybody, and signing in itself (AMV_API.ready). */
const _OPEN_ASK = /^\/(v1\/(engines|where|everyday|connectors)|crew\/popular|auth\/(login|signup|google|sso|reset|logout|passkey\/(options|signin)))(\/|\?|$)/;
const AMV_API = {
  /* A URL saved in Settings wins, so one device can be pointed at a staging
     Worker without rebuilding. Clearing it falls back to what shipped. */
  get base(){ try{ return loadStr('amv_api_base')||_defaultApiBase(); }catch(e){ return _defaultApiBase(); } },
  /* ── CHANGING THE BACKEND INVALIDATES THE CREDENTIALS ─────────────────────

     `_fetch` already refused to attach the bearer token when the request
     origin did not match the one the token was issued for. `_doRefresh` did
     not: it posted the refresh token to `this.base + '/auth/refresh'`
     whatever `this.base` had become. So pointing AMV at a different backend
     withheld the short-lived credential and then offered the long-lived one
     to the new destination on the next 401 - which is the wrong way round,
     because a refresh token is weeks valid and a copy of it is a copy of the
     account.

     Guarding `_doRefresh` alone would leave a bundle in memory that belongs to
     nobody: an access token for one origin, a refresh token that may not be
     used, a cookie-auth flag set by a server that is no longer being talked
     to. So the whole bundle goes, and the authentication generation moves -
     which is what makes any refresh already in flight land as stale rather
     than writing a token back for the origin that has just been left.

     Only on a real CHANGE. Re-saving the same URL, which Settings does on
     every test-connection press, must not sign somebody out. */
  set base(v){
    try{
      const val=(v||'').trim();
      if(val && !_isSecureApiOrigin(_originOf(val))){ try{ toast('Backend URL must be a valid https:// address','error'); }catch(e){} return; }
      const wasOrigin = _originOf(this.base);
      saveStr('amv_api_base', val);
      const nowOrigin = _originOf(this.base);
      if(wasOrigin !== nowOrigin) this._dropCredentials();
    }catch(e){}
  },
  /* Everything that authenticates, in one place, so a caller cannot drop half
     of it. Used by the base setter; sign-out has its own path because it also
     has a server call to make and state to wipe. */
  _dropCredentials(){
    /* What was in the air was addressed to the backend being left. */
    try{ this.abortAll(); }catch(e){}
    try{
      this.token = '';
      this.refreshTok = '';
      this.cookieAuth = false;
      this._authGen = (this._authGen || 0) + 1;
      /* A refresh already running answered for the previous origin. The
         generation above makes it drop its result; this stops a later caller
         awaiting a promise that belongs to a backend nobody is using. */
      this._refreshInFlight = null;
      saveStr('amv_api_token_origin', '');
    }catch(e){}
  },
  /* AMV-019 PART TWO: THE SHORT-LIVED HALF LEAVES STORAGE TOO.

     Part one put the REFRESH token in an HttpOnly cookie, which was the half
     worth the most: weeks valid, and a copy of it is a copy of the account.
     This is the access token, and it is worth being precise about what moving
     it does and does not buy, because the sentence "the session token is no
     longer in localStorage" sounds like more than it is.

     It does NOT stop an injected script that is running on this page right now.
     Script that can read localStorage can read a module variable just as
     easily - they are both in reach of code executing in the page, and anything
     claiming otherwise is describing a different threat.

     What it does stop is everything that reads storage WITHOUT executing here:
     an extension enumerating localStorage, a shared or stolen machine, a disk
     image, a browser profile copied off a laptop - and the plain fact that a
     token in localStorage outlives the tab, so a page closed on Friday leaves a
     working credential on that machine. A token in memory dies with the page.
     That is a real and bounded win, and it is the same reasoning that took the
     Google token off disk.

     ONLY IN COOKIE MODE, and that is not a hedge. Without the cookie there is
     nothing to re-mint from, so a memory-only access token would mean signing
     in again on every reload - the feature would be "more secure" by being
     broken. A deployment with no configured origin keeps the old path and keeps
     working, which is honest degradation rather than a compromise. */
  get token(){
    if(this.cookieAuth) return this._atMem||'';
    try{ return loadStr('amv_api_token')||''; }catch(e){ return ''; }
  },
  set token(v){
    if(this.cookieAuth){
      this._atMem = v||'';
      /* Anything an earlier build left behind goes on the way past. Leaving it
         would mean this change protects new sessions only, and every existing
         one keeps the exposure it was supposed to lose. */
      try{ localStorage.removeItem('amv_api_token'); }catch(e){}
      try{ localStorage.removeItem('amv_token_exp'); }catch(e){}
      return;
    }
    try{ saveStr('amv_api_token', v||''); }catch(e){}
  },
  /* IS THERE A SESSION - which on a fresh tab is NOT "is a token in hand".

     In cookie mode a reload starts with an empty memory and a valid session in
     a cookie the page cannot read. For the few hundred milliseconds before the
     first mint, `token` is correctly empty and every screen that asked
     `AMV_API.live && AMV_API.token` would have rendered as signed out and then
     never corrected itself.

     That is the same mistake this codebase has made repeatedly in the other
     direction: one question standing in for another. "May I make a request
     right now" is `token`. "Is this person signed in" is this. The thirty-one
     places that only ever wanted the second one ask for it by name.

     `_restoring` is set synchronously at load, before anything renders, so it
     is never briefly false while a session is being restored. */
  get hasSession(){
    try{ return !!this.token || !!this._restoring; }catch(e){ return false; }
  },
  _restoring: false,
  /* AMV-019: the refresh token is the long-lived half of a session - weeks
     valid, and it mints access tokens on demand, so a copy of it is a copy of
     the account. Written to localStorage it was readable by anything that ended
     up running on the page.

     When the server holds it in an HttpOnly cookie it says so, and nothing is
     kept here at all: script cannot read the cookie, so the same injection that
     used to walk off with a month-long credential gets nothing.

     The fallback is not a compromise, it is honest degradation. A deployment
     with no configured origin cannot use a cross-origin cookie - the browser
     refuses it - so the old path stays for those, and the session keeps working
     rather than silently failing to survive a reload. */
  /* GLOBAL, NOT PER-ACCOUNT, and it was per-account - which broke the whole
     feature in a way nothing noticed.

     Everything else here is filed under the signed-in account by _scopeKey.
     This is not about a person: it is "does the server on this deployment put
     the refresh token in a cookie", which is the same answer for everybody who
     opens this build.

     Scoped, the sequence was fatal. Signing up writes it while nobody is signed
     in yet, so it lands under the anonymous scope; a moment later the account
     is created and the scope changes; and from then on cookieAuth reads a
     DIFFERENT key, finds nothing, and answers false. So the client believed it
     was holding its own refresh token, the getter went to localStorage where
     nothing had been written, and a reload restored no session at all. On the
     deployment the cookie was built for, pressing F5 signed you out.

     It was invisible because the two halves were tested apart: the Worker
     tests proved the cookie is set with the right flags, and the client tests
     read the source of the setter. Neither signed in and reloaded. Correct at
     both ends, not joined in the middle - for the sixth time in this codebase,
     and the reason a suite now does the whole round trip. */
  get cookieAuth(){ try{ return loadStr('amv_refresh_cookie')==='1'; }catch(e){ return false; } },
  set cookieAuth(v){ try{ saveStr('amv_refresh_cookie', v?'1':''); }catch(e){} },
  get refreshTok(){
    if(this.cookieAuth) return this._rtMem||'';
    try{ return loadStr('amv_api_refresh')||''; }catch(e){ return ''; }
  },
  set refreshTok(v){
    if(this.cookieAuth){
      /* Held for this page only, so a tab that has just signed in can refresh
         before the cookie has been round-tripped. It never reaches storage. */
      this._rtMem = v||'';
      try{ localStorage.removeItem('amv_api_refresh'); }catch(e){}
      return;
    }
    try{ saveStr('amv_api_refresh', v||''); }catch(e){}
  },
  get live(){ return !!this.base; },
  /* ASKED ONCE (Dec 23, the owner about a refresh: "a loader and then another loader"). A refresh
     begins with no token in hand, and the first screen asked the server at once: ten questions were
     refused, and when the sign-in had been renewed the whole screen was drawn a second time to ask
     them again. What needs the account waits for the renewal here; what anybody may ask does not
     (_OPEN_ASK). "There is no session" answers every question that waited, so none of them is sent. */
  async ready(){
    if(!this._restoring || this.token) return;
    await this._doRefresh();
    if(this._over) throw _abortError();
    if(!this.token && this._refreshDenied) throw new Error(_SESSION_OVER);
  },

  async _fetch(path, opts, _retried){
    /* This page is over (_freshPage, 03-sessions.js): nothing more goes out in the name of whoever it was. */
    if(this._over) throw _abortError();
    /* Where the token is kept on the device (no renewal cookie), its tabs share that too. */
    if(this.token && this._anothers({ token:this.token })) throw _abortError();
    /* NO SERVER IS NOT A SUCCESS (customer test 79, Dec 20): with no server
       address the request went to the page's own host, which answers with a
       page - so a caller reading r.ok said "Telegram connected" for a token
       that was never sent anywhere. It stops here, saying why. */
    if(!this.base) throw Object.assign(new Error('AMV is not connected to a backend on this device.'),{code:'no_backend'});
    const o = opts||{};
    /* The caller's cancel, and the session's: signing out cancels what the
       account that is leaving still had in the air, so a request it started
       cannot land - or retry - after the next person is signed in. */
    const caller = o.signal || null;
    const session = this._inflight || (this._inflight = (typeof AbortController !== 'undefined') ? new AbortController() : null);
    const cancelled = () => !!((caller && caller.aborted) || (session && session.signal.aborted));
    if(!_OPEN_ASK.test(path)) await this.ready();
    /* A SIGN-IN AFTER THE RENEWAL, NOT BESIDE IT (Dec 25). A renewal of the session that has ended was still under
       way when somebody signed in: its refusal came back last, asked them to sign in once more, and could take
       the new session's cookie with it. So the sign-in waits for its end - a few seconds at most. */
    if(this._refreshInFlight && /^\/auth\//.test(path) && !/^\/auth\/logout/.test(path)) await Promise.race([this._refreshInFlight, new Promise(res=>setTimeout(res, 4000))]);
    if(cancelled()) throw _abortError();
    if(!o.credentials && /^\/auth\//.test(path)) o.credentials = _authCreds();
    o.headers = Object.assign({'Content-Type':'application/json'}, o.headers||{});
    // AMV-013: attach the bearer token ONLY to the secure origin it was issued for.
    const _reqOrigin = _originOf(this.base.replace(/\/$/,'') + path);
    const _boundOrigin = (loadStr('amv_api_token_origin')||'');
    if(this.token && _isSecureApiOrigin(_reqOrigin) && (!_boundOrigin || _boundOrigin===_reqOrigin)){
      o.headers['Authorization'] = 'Bearer '+this.token;
    } else { delete o.headers['Authorization']; }
    const _with = this.token;

    // --- Retry/backoff for transient failures (auditor #6) ---
    // Retries network errors and 5xx/429 with exponential backoff + jitter.
    // We DO NOT retry: auth endpoints, streaming, or anything caller marks
    // non-idempotent (payments), to avoid double-charging or replaying.
    const url = this.base.replace(/\/$/,'') + path;
    /* WHICH REQUESTS MAY BE SENT TWICE.

       This was a roster: a list of paths that must not be retried, extended
       each time somebody noticed another one. Rosters go stale silently, and
       this one had. /auto/create, /v1/keys/create, /v1/share/create,
       /team/create, /v1/market/message and /v1/feedback were all missing, so a
       5xx raised AFTER the write went through would send them again - leaving
       up to three live API keys the person never saw, three public share URLs
       where revoking the one they know about leaves two live, or three
       scheduled jobs quietly spending money forever.

       So the default is inverted. A mutation is not retried unless it is named
       here as safe to repeat, and "safe to repeat" means doing it twice is the
       same as doing it once: setting a value, reading through a POST, or a
       write the server makes idempotent itself. A new endpoint added tomorrow
       is not retried until somebody has thought about it, which is the way
       round that fails safely.

       GET and HEAD are always retryable - they change nothing by definition. */
    const method = String((o && o.method) || 'GET').toUpperCase();
    const mutating = method !== 'GET' && method !== 'HEAD';

    /* Safe to repeat, each because doing it twice is doing it once.

       - sync/pull, keys/list, share/list, link/list, team/get, team/audit,
         market/(threads|mylistings|purchases|earnings), family/get: reads that
         are POSTs because they take a body. Nothing is created.
       - sync/push, spend/(set|limits), widget/config, market/status,
         thread/read, approvals/edit, auto/update, team/(presence|tasks):
         they SET a value. The second write stores what the first one did.
       - the AI proxy is metered and carries its own idempotency. */
    const REPEATABLE = /\/(v1\/(chat|messages|proxy)|sync\/(pull|push)|keys\/list|share\/(list|visibility)|team\/(get|audit|presence|tasks)|market\/(threads|mylistings|purchases|earnings|status|thread\/read|unlist|rate)|family\/get|spend\/(set|limits)|widget\/config|approvals\/edit|auto\/update|remote\/(list|tools))(\/|$|\?)/;

    const noRetry = o.noRetry
      || /^\/auth\//.test(path)
      || (mutating && !REPEATABLE.test(path));
    const MAX = noRetry ? 0 : 2;        // up to 2 retries (3 total attempts)

    /* AMV-061: a request with no deadline can hang forever.
       fetch() only REJECTS when the connection fails outright. A stalled
       connection - a captive portal that swallows packets, a phone moving from
       wifi to cellular, a tunnel that died with the socket still open - leaves
       the promise pending indefinitely. The retry loop below never runs, and
       every caller awaiting it is stuck: the spinner spins, "Saving..." never
       finishes, and the user has no idea whether it worked.
       So every attempt gets a hard deadline. headerMs covers time-to-first-byte;
       once the response arrives we allow a further bodyMs to read it, which also
       catches a body that stalls halfway. Callers streaming a response pass
       stream:true and take over the deadline themselves. */
    const headerMs = ('timeout' in o) ? o.timeout : (/^\/v1\/messages/.test(path) ? 120000 : 20000);
    const bodyMs = ('bodyTimeout' in o) ? o.bodyTimeout : 20000;
    let attempt = 0, r, lastErr;
    while (true) {
      if (cancelled()) throw _abortError();
      const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      _linkSignal(caller, ctrl);
      _linkSignal(session && session.signal, ctrl);
      let timedOut = false;
      const arm = ms => setTimeout(() => { timedOut = true; try{ ctrl && ctrl.abort(); }catch(_){} }, ms);
      let timer = (ctrl && headerMs > 0) ? arm(headerMs) : null;
      try {
        r = await fetch(url, ctrl ? Object.assign({}, o, { signal: ctrl.signal }) : o);
        clearTimeout(timer);
        /* Not cleared on purpose: if the caller reads the body promptly this
           fires against an already-consumed response and does nothing. If the
           body stalls, it turns an infinite hang into a real error. */
        if (ctrl && !o.stream && bodyMs > 0) arm(bodyMs);
      } catch (netErr) {
        clearTimeout(timer);
        if (cancelled()) throw _abortError();
        lastErr = netErr;
        // Offline is not transient-in-the-next-400ms. Say so immediately rather
        // than making the user watch three silent retries first.
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          throw new Error('You appear to be offline. Check your connection and try again.');
        }
        if (attempt < MAX) { await this._backoff(attempt++, 0, caller, session); continue; }
        if (timedOut) throw new Error('The server did not respond in time. Please try again.');
        throw new Error('Network error - please check your connection and try again.');
      }
      // retry on transient server errors
      if ((r.status === 500 || r.status === 502 || r.status === 503 || r.status === 504 || r.status === 529 || r.status === 429) && attempt < MAX && !noRetry) {
        // honor Retry-After if present, else exponential backoff
        const ra = parseInt(r.headers.get('Retry-After')||'0', 10);
        await this._backoff(attempt++, ra ? ra*1000 : 0, caller, session);
        continue;
      }
      break;
    }

    // On 401 for an authenticated call, try a one-time silent refresh, then retry.
    if(r.status===401 && !/^\/auth\//.test(path) && !cancelled()){
      /* Cookie mode has no refresh token on this side to test for, and that
         is the whole point of it - the browser carries one. Without this the
         401 retry never fired for exactly the deployments the cookie is for. */
      /* Refused with a pass that has been replaced meanwhile: asked again with the one in hand. */
      if(!_retried && this.token && this.token !== _with) return this._fetch(path, opts||{}, true);
      if(!_retried && (this.refreshTok || this.cookieAuth || _authCreds() === 'include')){
        const refreshed = await this._doRefresh();
        if(refreshed){
          // re-run through _fetch so the token is re-attached under the origin guard
          return this._fetch(path, opts||{}, true);
        }
        /* Nothing left on this device to renew with: ask for the sign-in here,
           once, rather than leaving every screen to fail with a message. */
        if(this._refreshDenied){ try{ if(typeof _askToSignInAgain === 'function') _askToSignInAgain(); }catch(e){} }
      }
      throw new Error(_SESSION_OVER);
    }
    return r;
  },
  // exponential backoff with jitter; optional floor (e.g. from Retry-After)
  _backoff(attempt, floorMs, caller, session){
    const base = Math.min(8000, 400 * Math.pow(2, attempt));   // 400ms, 800ms, 1600ms...
    const jitter = Math.random() * 300;
    const wait = Math.max(floorMs||0, base + jitter);
    /* Cancellable: the wait between attempts is where a cancelled request
       would otherwise be sent again. */
    return Promise.race([_abortableWait(wait, caller), _abortableWait(wait, session && session.signal)]);
  },
  /* Cancel every request this tab has in the air, and start a fresh scope for
     the ones that follow. Called when an account signs out, BEFORE its logout
     request is sent, so the logout itself is not among what is cancelled. */
  abortAll(){
    try{ if(this._inflight) this._inflight.abort(); }catch(e){}
    this._inflight = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  },

  // sign in -> get a real server-issued access + refresh token pair
  async login(email, opts){
    if(!this.live) return null;
    const o = opts||{};
    const body = { email, name:o.name||'', password:o.password||'', provider:o.provider||'email' };
    if(o.company!=null) body.company = o.company;
    if(o.captchaToken) body.captchaToken = o.captchaToken;
    /* A device that has entered a code before says so - by cookie where the
       deployment uses one, else by the token it was given (_devTok). */
    try{ const dt = _devTok(email); if(dt) body.deviceToken = dt; }catch(e){}
    /* Whether to ask the browser to keep the session cookie is in the public
       config; a sign-in sent before it arrives would lose the cookie. */
    try{ await Promise.race([_loadPublicConfig(), new Promise(r=>setTimeout(r,4000))]); }catch(e){}
    body.lang = _amvLangTag();
    const r = await this._fetch('/auth/login', {method:'POST', body:JSON.stringify(body)});
    const d = await r.json().catch(()=>({}));
    /* A trusted sign-in hands back a renewed device token: kept, so trust runs
       from the last sign-in and survives a browser that dropped the cookie. */
    if(d.token){ if(d.deviceToken) _devTokSet(email, d.deviceToken); this._setTokens(d); return d; }
    /* Right password on a device this account has not proved itself on: no
       session yet - the caller asks for the code that was just emailed. */
    if(d.needsCode && d.challenge) return d;
    /* Right password, new device, an authenticator app on the account: the
       caller asks for its code (or a recovery code) instead. */
    if(d.needsMfa && d.challenge) return d;
    /* The CODE, not only the sentence. `captcha_required` is the moment the
       server states that a verification was expected - the one fact that
       separates "this deployment has no captcha" from "it has one and the
       browser could not produce a token". keyCreate already carries the code
       through for the same reason. */
    { const e=new Error(_refusalText(d, 'That did not work. Try again.')); if(d.code) e.code=d.code; throw e; }
  },
  /* COMPANY SIGN-IN. Where to send somebody who typed their work address -
     {sso:false} when their company has not set it up - and then the code
     their company's system sent them back with. */
  async ssoStart(email){
    try{ await Promise.race([_loadPublicConfig(), new Promise(r=>setTimeout(r,4000))]); }catch(e){}
    const r = await this._fetch('/auth/sso/start', {method:'POST', body:JSON.stringify({ email })});
    const d = await r.json().catch(()=>({}));
    if(!r.ok){ const e=new Error(_refusalText(d, 'Company sign-in is not available right now.')); if(d.code) e.code=d.code; throw e; }
    return { sso: d.sso === true, url: String(d.url || ''), team: String(d.team || '') };
  },
  async ssoFinish(code, state){
    try{ await Promise.race([_loadPublicConfig(), new Promise(r=>setTimeout(r,4000))]); }catch(e){}
    const r = await this._fetch('/auth/sso/finish', {method:'POST', body:JSON.stringify({ code, state })});
    const d = await r.json().catch(()=>({}));
    if(r.ok && d.token){ this._setTokens(d); return d; }
    { const e=new Error(_refusalText(d, 'AMV could not finish signing you in just now. Nothing was signed in. Try again in a moment.')); if(d.code) e.code=d.code; throw e; }
  },
  _setTokens(d){
    /* A session is in hand: whatever the server said about the last one is over. */
    this._refreshDenied = false; this._sessions = (this._sessions || 0) + 1;
    _sessionEndedAsk = false;
    /* Set BEFORE the token is stored: the setter below reads it to decide
       whether the refresh token may touch storage at all. */
    if(d && d.refreshInCookie) this.cookieAuth = true;
    this.token = d.token||'';
    if(d.refreshToken) this.refreshTok = d.refreshToken;
    /* Who the server says this session is - read when the page itself has
       forgotten (see _ensureBackendSession). */
    if(d.email) this._who = { email: String(d.email), name: String(d.name || '') };
    // AMV-013: bind these tokens to the origin that issued them.
    try{ saveStr('amv_api_token_origin', _originOf(this.base)); }catch(e){}
    this._storeTokenMeta(d.token);
    /* Signing in again finishes a connection held while there was no session. */
    try{ setTimeout(()=>{ try{ if(typeof _finishPendingConnect === 'function') _finishPendingConnect(); }catch(e){ try{ console.error('AMV: a pending connection could not be finished', e); }catch(_){} } }, 0); }catch(e){}
  },
  // exchange refresh token for a fresh pair; returns true on success.
  // Single-flight: if a refresh is already in progress, concurrent callers
  // await the same promise instead of each firing their own request (which
  // would race and, with refresh-token rotation, invalidate each other).
  /* WHICH SESSION IS THIS TOKEN FOR.

     A refresh takes a moment, and a person can press Sign out inside that
     moment - on a slow connection, easily. When they did, signOut cleared
     every token it could see and the refresh then landed and put a fresh one
     back in memory. Measured, not theorised: the token was gone immediately
     after signOut and present 300ms later, and the stack on the write named
     _doRefresh called from _fetch's 401 path.

     Nothing on disk, so it survived nothing - but `hasSession` reads memory,
     so the app went on believing somebody was signed in, and the next request
     would have carried a working bearer token for an account whose owner had
     just asked to be signed out. That is the whole meaning of the button.

     A counter is enough. Every sign-out moves it on; work that was started
     under an older number is stale by definition and does not get to write.
     Cheaper than cancelling the request and correct even if it is already
     past the point of cancelling. */
  _authGen: 0,
  /* WHOSE SESSION IT IS (Dec 23). The cookie that renews one belongs to the browser, not to this tab.
     With two tabs open, one signed out and somebody else signed in there; this one, still showing the
     first person, renewed and was given the second person's session - and its next save put the first
     person's chats into the second person's account. A renewal is for the person on the screen or it
     is not taken, and the page starts again as whoever the browser is signed in as. */
  _anothers(d){
    const on = S.user && S.user.email, who = d.email || this._emailIn(d.token);
    if(!on || !who || _sameAccount(on, who)) return false;
    _pageIsAnothers({ email:who, name:d.name });
    return true;
  },
  _emailIn(token){
    try{ return String(JSON.parse(atob(String(token).split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).email || ''); }catch(e){ return ''; }
  },
  async _doRefresh(){
    if(this._refreshInFlight) return this._refreshInFlight;
    const _gen = this._authGen || 0, _nth = this._sessions || 0;
    this._refreshInFlight = (async()=>{
      // Hard timeout so a hung/stalled network request can never leave the
      // single-flight lock stuck (which would block all future refreshes).
      const ctrl = (typeof AbortController!=='undefined') ? new AbortController() : null;
      const to = setTimeout(()=>{ try{ ctrl && ctrl.abort(); }catch(_){} }, 12000);
      try{
        /* In cookie mode the browser carries the token and this side may have
           nothing - which is the point, and is not a reason to give up. */
        this._refreshDenied = false;
        if(!this.refreshTok && !this.cookieAuth && _authCreds() !== 'include') return false;
        /* THE SAME BINDING `_fetch` APPLIES, APPLIED HERE TOO.

           `_fetch` refused to attach the bearer token to an origin it was not
           issued for; this function sent the REFRESH token - weeks valid, a
           copy of the account - to whatever `this.base` had become. The base
           setter now drops the whole bundle on an origin change, so this
           should be unreachable. It is checked anyway, because the setter is
           one way the base changes and a stored value edited elsewhere is
           another, and the credential this protects is the expensive one. */
        const _refreshOrigin = _originOf(this.base);
        const _bound = (loadStr('amv_api_token_origin') || '');
        if(this.refreshTok && _bound && _bound !== _refreshOrigin) return false;
        const send = () => fetch(this.base.replace(/\/$/,'')+'/auth/refresh', {
          method:'POST', headers:{'Content-Type':'application/json'},
          /* Sends the cookie. Only honoured cross-origin when the server
             answers with a concrete Allow-Origin and Allow-Credentials, which
             is exactly the deployment that sets the cookie in the first place. */
          credentials: _authCreds(),
          body: JSON.stringify(this.refreshTok ? { refreshToken: this.refreshTok } : {}),
          signal: ctrl ? ctrl.signal : undefined
        });
        let r = await send();
        /* 503 is the server saying it could not check the token just now - a
           restart during a deploy, usually - and that nothing was used up. One
           quiet retry, so a moment's hiccup is not a sign-in screen. */
        if(r.status === 503){ await new Promise(res=>setTimeout(res, 1500)); r = await send(); }
        /* THE SERVER SAID THERE IS NO SESSION - which is a different fact from
           "the server could not be reached", and the screen answers it
           differently: it asks for a sign-in on the spot instead of saying
           "sign out and back in". A network failure never sets this, so an
           outage cannot put a sign-in sheet in front of anybody. */
        /* Signed in while this was in flight: what is refused here is the session before that one. */
        if(!r.ok && this.token && (this._sessions || 0) !== _nth) return true;
        if((r.status === 400 || r.status === 401) && !this.refreshTok && await this._carryOver(_gen)) return true;
        if(!r.ok){
          this._refreshDenied = (r.status === 400 || r.status === 401 || r.status === 403);
          /* Ended by the team's rule, not by anything going wrong: say so, so
             the sign-in sheet that follows is not a mystery. */
          if(r.status === 401){ try{ const d = await r.clone().json(); if(d && d.code === 'session_expired' && typeof toast === 'function')
            toast(_refusalText(d), 'info', 8000); }catch(e){} }
          return false;
        }
        const d = await r.json().catch(()=>({}));
        /* Signed out while this was in flight: the answer is real, and it is
           for a session that no longer exists. Dropped rather than applied. */
        if((this._authGen || 0) !== _gen) return false;
        if(d.token){ if(this._anothers(d)) return false; this._setTokens(d); return true; }
        return false;
      }catch(e){ return false; }
      finally{ clearTimeout(to); }
    })();
    try{ return await this._refreshInFlight; }
    finally{ this._refreshInFlight = null; }
  },
  /* A SESSION FROM THE SERVER'S OLD ADDRESS (LESSONS 550).

     The server moved from its own host to the site's own address under /api,
     so its cookies are first party and Safari stops expiring them weekly. The
     renewal cookie everyone already has belongs to the old host, which the new
     address cannot read - so without this, the move would sign every person
     out once.

     Instead, when the new address has no session for a page whose tokens were
     issued by the old one, the old host is asked for a fresh pair (its cookie
     goes with the request) and the new address is handed the renewal token it
     returns, which sets the first-party cookie. Two ordinary renewals, so
     rotation and reuse detection apply exactly as they always do.

     Only ever FROM a host under this site's own name and only ever TO this
     page's own origin: the token is never offered anywhere the page itself
     does not already live. */
  async _carryOver(gen){
    try{
      const from = loadStr('amv_api_token_origin') || '';
      const to = _originOf(this.base);
      if(!from || from === to || to !== location.origin) return false;
      if(!_isSecureApiOrigin(from)) return false;
      if(!new URL(from).hostname.endsWith('.' + location.hostname)) return false;
      const post = (url, body, creds) => fetch(url, { method:'POST', headers:{'Content-Type':'application/json'},
        credentials: creds, body: JSON.stringify(body) });
      /* A one-use carry code, never the long-lived token (Build 16 audit
         SEC-03): the old address keeps its renewal in its own cookie. */
      const old = await post(from + '/auth/refresh', { carry: true }, 'include');
      /* The old host has nothing either: there is no session to carry, now or
         later, so stop asking it. */
      if(old.status === 400 || old.status === 401){ try{ saveStr('amv_api_token_origin', ''); }catch(e){} return false; }
      if(!old.ok) return false;
      const d1 = await old.json().catch(()=>({}));
      const carried = d1.carry ? { carryCode: d1.carry } : (d1.refreshToken ? { refreshToken: d1.refreshToken } : null);
      if(!carried || (this._authGen || 0) !== gen) return false;
      const now = await post(this.base.replace(/\/$/,'') + '/auth/refresh', carried, _authCreds());
      if(!now.ok) return false;
      const d2 = await now.json().catch(()=>({}));
      if(!d2.token || (this._authGen || 0) !== gen || this._anothers(d2)) return false;
      this._setTokens(d2);
      return true;
    }catch(e){ return false; }
  },
  // decode exp from the JWT PAYLOAD (second segment, base64url) and remember it
  _storeTokenMeta(token){
    try{
      const seg=token.split('.')[1];
      const b64=seg.replace(/-/g,'+').replace(/_/g,'/');
      const json=decodeURIComponent(escape(atob(b64.padEnd(b64.length+(4-b64.length%4)%4,'='))));
      const body=JSON.parse(json);
      if(body.exp) saveStr('amv_token_exp', String(body.exp*1000)); // exp is in seconds
    }catch(e){}
  },
  tokenValid(){
    if(!this.token) return false;
    try{ const exp=parseInt(loadStr('amv_token_exp')||'0',10); if(exp && Date.now()>exp) return false; }catch(e){}
    return true;
  },

  // streaming AI call through the backend (same shape the app already uses)
  async messages(body){
    // stream:true - the caller reads the SSE body itself, so _fetch must not
    // arm a deadline against a response that is meant to arrive slowly.
    return this._fetch('/v1/messages', {method:'POST', body:JSON.stringify(body), stream:true});
  },

  // ---- server-side data sync ----
  // The server revision this client last saw. Echoed on push so the server can
  // tell an up-to-date client (whose deletions should stick) from a stale one
  // (whose list must be merged, never allowed to delete).
  get syncRev(){ try{ return +(loadStr('amv_sync_rev')||0) || 0; }catch(e){ return 0; } },
  set syncRev(v){ try{ saveStr('amv_sync_rev', String(+v||0)); }catch(e){} },

  /* WHETHER THE SAVE WE JUST MADE WAS ACTUALLY GUARANTEED.

     `DB.putIfRev` is a compare-and-set on D1 - the write lands only if the
     revision is still the one we read, so a device that lost the race is told
     to pull rather than allowed to overwrite. KV has no conditional write at
     all, so there it degrades to a plain put and says so by returning
     `guarded:false`. The server passes that through on every push for exactly
     one reason: so the caller can be honest about which guarantee it has.

     This client was throwing it away. Both answers arrived as `{ok:true}` and
     both were treated as "saved", so a deployment where two devices can
     silently overwrite each other's work was indistinguishable, from in here,
     from one where they cannot. The readiness screen reports the missing D1
     binding, but only to an operator who opens it; nothing ever observed the
     condition happening. Now it does, once. */
  syncGuarded: true,
  _syncUnguardedTold: false,

  async syncPull(){
    if(!this.live || !this.hasSession) return null;
    try{ const r = await this._fetch('/sync/pull', {method:'POST', body:'{}'}); const d = await r.json();
      if(d && d.ok){ this.syncRev = d.rev || 0; this.retention = d.retention || null; return d.data; }
      return null; }
    catch(e){ return null; }
  },
  async syncPush(data, _retried){
    if(!this.live || !this.hasSession) return false;
    try{ const r = await this._fetch('/sync/push', {method:'POST', body:JSON.stringify({data, baseRev:this.syncRev, of:_pageOf})}); const d = await r.json();
      if(d && d.code === 'other_account'){ _pageIsAnothers(null); return false; }
      if(d && d.ok){
        this.syncRev = d.rev || 0;
        if(d.retention !== undefined) this.retention = d.retention || null;
        /* Known here, and said to the OPERATOR by the server - once a week,
           through the alert channel - not reported as an error from every
           visitor's browser on every page load. That was one Sentry issue
           growing an event per visit, about a property of the deployment that
           no visitor can do anything about; and its advice ("bind DB") was the
           one step that would have hidden every existing account (see
           syncPush on the server). */
        if(d.guarded === false) this.syncGuarded = false;
        /* The server merged because another device had written. Our in-memory
           copy is now behind what the server holds, so pull it back rather than
           carrying on from a stale list and pushing the same conflict again.

           AWAITED, which it was not. Fire-and-forget meant syncPush resolved
           "saved" while the reconciliation was still in flight, so the next
           debounced push - 1.2 seconds later, and there is always one, because
           the pull repaints - could collect the SAME unreconciled list and
           push the identical conflict again. On a deployment with no
           conditional write that is the loop that loses work: every round
           re-asserts a state the server has already moved past. */
        if(d.merged && typeof AMVSync !== 'undefined'){ try{ await AMVSync.pull(); }catch(e){} }
        return true;
      }
      /* AMV-078: the server refused to write over a version it had not shown us
         - another device landed a push mid-flight. Pull what actually won, then
         push once more on top of it. One retry only: past that the honest
         answer is that this attempt did not save, and the next autosave will. */
      if(d && d.code === 'sync_busy' && !_retried && typeof AMVSync !== 'undefined'){
        try{ await AMVSync.pull(); }catch(e){}
        try{ return await this.syncPush(AMVSync.collect(), true); }catch(e){ return false; }
      }
      return false; }
    catch(e){ return false; }
  },
  async signup(email, name, password, extra){
    if(!this.live) return null;
    const body = {email,name,password, ...(extra||{})};
    /* Whether to ask the browser to keep the session cookie is in the public
       config; a sign-in sent before it arrives would lose the cookie. */
    try{ await Promise.race([_loadPublicConfig(), new Promise(r=>setTimeout(r,4000))]); }catch(e){}
    body.lang = _amvLangTag();
    const r = await this._fetch('/auth/signup', {method:'POST', body:JSON.stringify(body)});
    const d = await r.json().catch(()=>({}));
    if(d.token){ this._setTokens(d); return d; }
    if(d.needsCode && d.challenge) return d;     // the emailed code finishes it
    { const e=new Error(_refusalText(d, 'That did not work. Try again.')); if(d.code) e.code=d.code; throw e; }
  },

  /* The emailed code that finishes a sign-in or sign-up (/auth/login/verify).
     Only this returns a session for a device that has not proved itself. */
  async verifyCode(challenge, code, email){
    if(!this.live) return null;
    const r = await this._fetch('/auth/login/verify', {method:'POST', body:JSON.stringify({challenge, code})});
    const d = await r.json().catch(()=>({}));
    if(d.token){ if(d.deviceToken) _devTokSet(email, d.deviceToken); this._setTokens(d); return d; }
    { const e=new Error(_refusalText(d, 'That code did not work.')); if(d.code) e.code=d.code; throw e; }
  },
  /* The authenticator app's code, or a recovery code, that finishes a sign-in
     the password (or Google) started (/auth/login/mfa). */
  async verifyMfa(challenge, answer, email){
    if(!this.live) return null;
    const r = await this._fetch('/auth/login/mfa', {method:'POST', body:JSON.stringify(Object.assign({challenge}, answer))});
    const d = await r.json().catch(()=>({}));
    if(d.token){ if(d.deviceToken) _devTokSet(email, d.deviceToken); this._setTokens(d); return d; }
    { const e=new Error(_refusalText(d, 'That code did not work.')); if(d.code) e.code=d.code; throw e; }
  },
  /* Sign in with a passkey: the server's challenge, the device's fingerprint
     or PIN, the server's check. No password and no email code. */
  /* The device's passkey answering a challenge AMV minted for `purpose`:
     { cid, credential } as the server reads it. 'stepup' proves it is the
     signed-in person, for something that cannot be undone. */
  async passkeyGet(purpose, signal){
    const b = (s) => { const t = String(s).replace(/-/g, '+').replace(/_/g, '/'); const x = atob(t + '='.repeat((4 - t.length % 4) % 4)); const u = new Uint8Array(x.length); for(let i = 0; i < x.length; i++) u[i] = x.charCodeAt(i); return u.buffer; };
    const e = (buf) => { let s = ''; for(const x of new Uint8Array(buf)) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
    const o = await (await this._fetch('/auth/passkey/options', {method:'POST', body:JSON.stringify({purpose})})).json().catch(()=>({}));
    if(!o.cid){ const er=new Error(_refusalText(o, 'Passkeys are not available here yet.')); er.code=o.code; throw er; }
    const pk = Object.assign({}, o.publicKey, { challenge: b(o.publicKey.challenge) });
    if(Array.isArray(o.publicKey.allowCredentials)) pk.allowCredentials = o.publicKey.allowCredentials.map(c => ({ type: c.type, id: b(c.id) }));
    const c = await navigator.credentials.get(signal ? { publicKey: pk, signal } : { publicKey: pk });
    const res = c.response;
    return { cid: o.cid, credential: { id:c.id, type:c.type, response:{ clientDataJSON:e(res.clientDataJSON), authenticatorData:e(res.authenticatorData),
      signature:e(res.signature), userHandle: res.userHandle ? e(res.userHandle) : '' } } };
  },
  /* SIGN UP WITH A PASSKEY (owner decision #43). The server mints a challenge
     for this address, the device makes the passkey, and the server creates
     the account and the passkey together - so a closed prompt leaves nothing
     behind. `bot` carries the verification token and the hidden field. */
  async passkeySignup(email, name, bot){
    if(!this.live) return null;
    const b = (s) => { const t = String(s).replace(/-/g, '+').replace(/_/g, '/'); const x = atob(t + '='.repeat((4 - t.length % 4) % 4)); const u = new Uint8Array(x.length); for(let i = 0; i < x.length; i++) u[i] = x.charCodeAt(i); return u.buffer; };
    const e = (buf) => { let s = ''; for(const x of new Uint8Array(buf)) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
    const o = await (await this._fetch('/auth/passkey/options', {method:'POST', body:JSON.stringify(Object.assign({ purpose:'signup', email, name }, bot || {}))})).json().catch(()=>({}));
    if(!o.cid){ const er=new Error(_refusalText(o, 'Passkeys are not available here yet.')); er.code=o.code; throw er; }
    const p = o.publicKey;
    const c = await navigator.credentials.create({ publicKey: Object.assign({}, p, { challenge: b(p.challenge),
      user: Object.assign({}, p.user, { id: b(p.user.id) }), excludeCredentials: [] }) });
    const res = c.response;
    const credential = { id:c.id, type:c.type, response:{ clientDataJSON:e(res.clientDataJSON), attestationObject:e(res.attestationObject) } };
    const r = await this._fetch('/auth/passkey/register', {method:'POST', body:JSON.stringify({ signup:true, email, cid:o.cid, credential, ref:(bot && bot.ref) || undefined })});
    const d = await r.json().catch(()=>({}));
    if(d.token){ this._setTokens(d); return d; }
    { const er=new Error(_refusalText(d, 'That passkey did not create an account.')); if(d.code) er.code=d.code; throw er; }
  },
  async passkeySignin(signal){
    if(!this.live) return null;
    const r = await this._fetch('/auth/passkey/signin', {method:'POST', body:JSON.stringify(await this.passkeyGet('signin', signal))});
    const d = await r.json().catch(()=>({}));
    if(d.token){ if(d.deviceToken && d.email) _devTokSet(d.email, d.deviceToken); this._setTokens(d); return d; }
    { const er=new Error(_refusalText(d, 'That passkey did not sign you in.')); if(d.code) er.code=d.code; throw er; }
  },
  async resendCode(challenge){
    if(!this.live) return null;
    const r = await this._fetch('/auth/login/resend', {method:'POST', body:JSON.stringify({challenge, lang:_amvLangTag()})});
    const d = await r.json().catch(()=>({}));
    if(d.ok) return d;
    { const e=new Error(_refusalText(d, 'Could not send a new code.')); if(d.code) e.code=d.code; throw e; }
  },

  /* Programmatic access to this account. The key is returned exactly once, at
     creation - the server never stores it and cannot show it again. */
  async keysList(){
    if(!this.live || !this.hasSession) return null;
    const r = await this._fetch('/v1/keys/list', {method:'POST', body:'{}'});
    return await r.json().catch(()=>null);
  },
  async keyCreate(name){
    if(!this.live || !this.hasSession) return null;
    const r = await this._fetch('/v1/keys/create', {method:'POST', body:JSON.stringify({name})});
    const d = await r.json().catch(()=>null);
    if(!r.ok || !d || !d.ok){ const e=new Error((d&&d.error)||'could not create a key'); if(d&&d.code) e.code=d.code; throw e; }
    return d;
  },
  async keyRevoke(id){
    if(!this.live || !this.hasSession) return false;
    const r = await this._fetch('/v1/keys/revoke', {method:'POST', body:JSON.stringify({id})});
    const d = await r.json().catch(()=>null);
    return !!(d && d.ok);
  },

  /* The allowance the SERVER actually enforces, which is the only one that can
     stop a request. Everything the Usage screen showed before this came from
     device-local counters that the server has never seen. */
  async usage(){
    if(!this.live || !this.hasSession) return null;
    const r = await this._fetch('/v1/usage');
    return await r.json().catch(()=>null);
  },

  /* This account's own security history. Read-only, and the server is the only
     thing that writes it - nothing here can add, edit or hide an entry. */
  /* `hasSession`, not `token` (Nov 25), here and in the seven reads beside
     it. Right after a reload the sign-in is still being restored from its
     cookie and the page holds no token yet; asking for one returned null
     before anything was sent, and the bell said "Could not check: Security"
     on every page load. A request without one gets a 401, which _fetch
     answers by renewing from the cookie and asking again. */
  async activity(){
    if(!this.live || !this.hasSession) return null;
    const r = await this._fetch('/v1/activity');
    return await r.json().catch(()=>null);
  },
  /* Where this account is signed in, and ending one of them. The answer is the
     server's: a list it could not read comes back as null, never as empty. */
  /* What can answer right now, including partner engines the partner has
     confirmed. Public: no session needed. */
  async engines(){
    if(!this.live) return null;
    const r = await this._fetch('/v1/engines');
    if(!r.ok) return null;
    return await r.json().catch(()=>null);
  },
  async sessions(){
    if(!this.live || !this.hasSession) return null;
    const r = await this._fetch('/v1/sessions');
    if(!r.ok) return null;
    return await r.json().catch(()=>null);
  },
  async endSession(id){
    if(!this.live || !this.hasSession) return { ok:false, error:'Not connected to the AMV server.' };
    const r = await this._fetch('/v1/sessions/end', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ id }) });
    const d = await r.json().catch(()=>({}));
    return r.ok ? { ok:true } : { ok:false, error: d.error || _tf('The server answered {0}.', r.status) };
  },
  /* Sign out. `everywhere` kills every session on the account; without it this
     device's refresh token is retired and the others are left alone. */
  async logout(everywhere, opts){
    /* No access token is not "nothing to sign out of": the sign-in cookie can
       outlive it by weeks, and the server ends the session from that alone. */
    if(!this.live) return false;
    try{
      /* In cookie mode this side has no refresh token to name, so the cookie
         has to travel or the server cannot tell WHICH session is signing out -
         and its only safe reading of an unscoped sign-out is to end every
         session on every device. Sending the cookie is what keeps an ordinary
         sign-out about this device. */
      const r = await this._fetch('/auth/logout', {method:'POST',
        credentials: _authCreds(),
        body: JSON.stringify(Object.assign(everywhere ? {everywhere:true} : (this.refreshTok ? {refreshToken: this.refreshTok} : {}),
                                           (opts && opts.forgetDevice) ? {forgetDevice:true} : {}))});
      /* Whatever the answer, this device is signed out here. */
      this._rtMem = '';
      const d = await r.json().catch(()=>({}));
      /* 'pending' (Build 17 audit D17-003): the browser is signed out, but
         the server could not yet confirm the sign-in ended - not the same as
         done, and not the same as nothing happening. */
      if(d && d.pending) return 'pending';
      return !!(d && d.ok);
    }catch(e){ return false; }
  },

  /* WHAT BROUGHT THIS PERSON BACK. One arrival a day for a signed-in page,
     with the channel when the link said one (a notification, a result email).
     It is the only thing that marks a person active when they stay signed in
     - sign-in alone missed everybody who never signs out. */
  async arrival(via){
    if(!this.live) return false;
    const r = await this._fetch('/v1/arrival', {method:'POST', body:JSON.stringify({via: via || ''})});
    const d = await r.json().catch(()=>null);
    return !!(d && d.ok);
  },

  /* Which starting chip this person clicked first (only its name),
     so the owner learns which first goal keeps people. Never fails a click. */
  async firstGoal(goal){
    if(!this.live) return false;
    try{ const r = await this._fetch('/v1/firstgoal', {method:'POST', body:JSON.stringify({goal})}); const d = await r.json().catch(()=>null); return !!(d && d.ok); }
    catch(e){ return false; }
  },

  /* This account's invite link and what it has earned. The server is the only
     source of these numbers - nothing about a referral is decided here. */
  async referral(){
    if(!this.live) return null;
    const r = await this._fetch('/v1/referral');
    return await r.json().catch(()=>null);
  },

  /* THE ANSWER HAS TO BE READ, NOT JUST WAITED FOR.

     `_fetch` resolves with the Response for every status except 401 - that is
     deliberate, because callers need the status. The cost is that `await
     this._fetch(...)` on its own succeeds just as happily on a 429, a 403, a
     400 or a 500 that outlived its retries as it does on a 200. Four writes
     were written that way, and each one then told somebody it had happened.

     The worst of them was the autonomy kill switch, whose caller was already
     careful: it waits, it has a failure branch, and that branch says "anything
     scheduled to run in the background is STILL RUNNING." It could only ever
     fire on a dropped connection. A server that answered "no" resolved, and the
     emergency stop reported "nothing runs until you resume" over jobs that were
     still running.

     One place decides what an answer means, so a write cannot be added later
     that forgets to look. */
  async _wrote(path, body, what){
    const r = await this._fetch(path, {method:'POST', body:JSON.stringify(body)});
    const d = await r.json().catch(()=>({}));
    if(!r.ok || d.error){
      /* THE SENTENCE, NOT THE CODE.

         The Worker's convention is `error` for a machine-readable code and
         `message` for the sentence a person reads - "That return address is not
         this deployment", "This account is on hold". This threw d.error, so
         every one of those routes showed somebody `bad_redirect` or
         `action_failed` and kept the sentence written for them in the response
         body, unread.

         Older routes send only `error` and send it as prose, so that is still
         the fallback. Preferring `message` when it exists costs those nothing
         and stops the newer ones speaking in codes. */
      /* One with a name in it comes with its pattern, or no other language could
         say it (_refusalText). */
      const e = new Error(Array.isArray(d.errorT) ? _refusalText(d) : (d.message || d.error || what || 'That did not go through. Try again.'));
      e.code = d.code || (r.status===429 ? 'rate_limited' : 'failed');
      e.status = r.status; e.is = typeof d.error === 'string' ? d.error : '';
      throw e;
    }
    return d;
  },

  // jobs / approvals / handoff
  async jobs(){ const r=await this._fetch('/api/jobs'); return (await r.json()).jobs||[]; },
  async toggleJob(id,on){ return this._wrote('/api/jobs',{id,on},'That switch could not be saved.'); },
  async approvals(){ const r=await this._fetch('/api/approvals'), d=await r.json().catch(()=>({})); if(!Array.isArray(d.approvals)) throw new Error(_refusalText(d, T('What is waiting for you could not be read just now.'))); this.sendWays = Array.isArray(d.ways) ? d.ways : []; return d.approvals; },
  /* `via` is the account named on the button: a draft that goes out from the
     person's own Slack or mailbox says which (26a-send-as-you.js). */
  async draftLetter(result,index){ return this._wrote('/api/approvals/letter',{result,index},'That letter could not be opened.'); },
  async actApproval(id,action,digest,via){ return this._wrote('/api/approvals/act',{id,action,digest,via:via||undefined}); },
  async pauseAutonomy(paused){ return this._wrote('/auto/pause',{paused:!!paused},'The server did not accept that.'); },
  /* Public on purpose, and unauthenticated: it is an aggregate count of a
     public catalogue. No token is attached because none is needed, and one
     less endpoint that reads a session is one less endpoint to get wrong. */
  async crewPopular(){ const r=await this._fetch('/crew/popular'); return await r.json(); },
  /* CONNECTED ACCOUNTS. Note what is absent: there is no method here that
     fetches a provider token, because no route on the server returns one. The
     browser can start a connection, finish one, list what exists as metadata,
     and remove one. It can never hold the credential. */
  async connectStart(provider, scopes, redirect, replaces){
    return this._wrote('/v1/connect/start', { provider, scopes, redirect, replaces: replaces || undefined },
      'That connection could not be started.');
  },
  async connectFinish(code, state, scope){
    return this._wrote('/v1/connect/finish', { code, state, scope: scope || undefined },
      'That connection could not be completed.');
  },
  /* Status checked, not assumed. A refused or failed request used to become
     "data": a 401's {error:'unauthorized'} read as "connecting is not switched
     on", and an HTML error page threw a parse error nobody could read. Each
     now arrives as a reason the screen can say. */
  async connectList(){
    let r;
    try{ r=await this._fetch('/v1/connect/list'); }
    catch(e){
      const m=String((e&&e.message)||'');
      if(/session expired|sign in again/i.test(m)) throw Object.assign(new Error('your sign-in on this device has ended - sign in to continue'), { code:'unauthorized' });
      throw new Error('AMV could not reach its server just now. Check your connection and try again.');
    }
    const d=await r.json().catch(()=>null);
    if(r.status===401) throw Object.assign(new Error('your sign-in on this device has ended - sign in to continue'), { code:'unauthorized' });
    if(!r.ok || !d || d.error) throw new Error((d&&(d.message||d.error)) || ('the server answered '+r.status));
    return d;
  },
  /* APP CONNECTORS (Notion, Canva, Linear...). The same rule as Connected
     accounts: the page starts a sign-in, finishes one, lists what exists, and
     asks the server to list an app's tools or run one. No token ever comes
     here - the server holds it and makes the call. */
  /* One call to a connected app's API (Slack, Spotify, Dropbox...), made by the
     server with the token it holds. The page never sees the token. */
  async connectApi(provider, method, path, query, body){
    /* A change carries a key of its own, so a retry is not a second change. */
    const m = String(method || 'GET').toUpperCase();
    const idempotencyKey = m === 'GET' ? undefined : 'a' + Date.now().toString(36) + '-' + _randToken(15);
    return this._wrote('/v1/connect/api', { provider, method, path, query: query || undefined, body: body === undefined ? undefined : body, idempotencyKey },
      'That app did not complete the request.');
  },
  async remoteList(){ return this._wrote('/v1/remote/list', {}, 'The list of connected apps could not be read.'); },
  async remoteStart(app, redirect){ return this._wrote('/v1/remote/start', { app, redirect }, 'That connection could not be started.'); },
  async remoteFinish(code, state, iss){ return this._wrote('/v1/remote/finish', { code, state, iss: iss || '' }, 'That connection could not be completed.'); },
  async remoteRemove(app){ return this._wrote('/v1/remote/remove', { app }, 'That could not be disconnected.'); },
  async remoteTools(app){ return this._wrote('/v1/remote/tools', { app }, 'That app\u2019s tools could not be listed.'); },
  async remoteCall(app, tool, args){ return this._wrote('/v1/remote/call', { app, tool, args: args || {} }, 'That app did not complete the action.'); },
  async connectRemove(id){
    return this._wrote('/v1/connect/remove', { id }, 'That could not be disconnected.');
  },
  /* ACT on a connected account. Note what this does NOT do: it does not fetch a
     token and then use it. It asks the server to do the thing, and the answer
     is the result. That is the whole difference between this system and the one
     it replaces - the credential never comes here, so nothing that gets a
     foothold on this page can take it, and the same call works when the tab is
     shut because it was never the tab doing it. */
  async connectAct(action, args){
    /* ONE KEY FOR THIS ONE WRITE (Nov 1 audit TASK-012). If the answer is
       lost on the way back - the connection drops after the account was
       changed - it is asked for once more under the same key, and the server
       hands back the first answer instead of doing it again. Only a request
       that got no answer at all is asked again; any answer is final. */
    const idempotencyKey = 'w' + Date.now().toString(36) + '-' + _randToken(15);
    const body = { action, args: args || {}, idempotencyKey };
    try{ return await this._wrote('/v1/connect/act', body, 'That could not be done on your connected account.'); }
    catch(e){
      if(e && e.status) throw e;
      return this._wrote('/v1/connect/act', body, 'That could not be done on your connected account.');
    }
  },
  /* Take back one thing AMV did, with the signed ticket its receipt carried. */
  async connectUndo(token){
    return this._wrote('/v1/connect/undo', { token }, 'That could not be undone.');
  },
  /* Your files, kept in the account (see src/worker/68-cloud-library.js).
     `configured:false` is an answer, not an error: the deployment keeps files
     on each device and the library says so. */
  async libraryList(){ const r=await this._fetch('/v1/library'); return await r.json(); },
  async libraryPut(f){ return this._wrote('/v1/library/put', f, 'That file could not be kept in your account.'); },
  async libraryGet(id){
    const r=await this._fetch('/v1/library/get?id='+encodeURIComponent(id));
    const d=await r.json().catch(()=>({}));
    if(!r.ok || d.error){ const e=new Error(d.message||'That file could not be opened.'); e.status=r.status; throw e; }
    return d;
  },
  /* What the account's files SAY, searched by meaning (87-file-index.js). */
  /* A search that could not run is not a search that found nothing (Build 21
     audit AMV21-126): a refusal comes back marked failed, with why. */
  async librarySearch(query){ const r=await this._fetch('/v1/library/search', {method:'POST', body:JSON.stringify({query})}); const d=await r.json().catch(()=>({})); return (r.ok && !d.error) ? d : { results: [], failed: true, status: r.status, code: String(d.code||''), message: String((typeof d.error==='string' && d.error) || d.message || '') }; },
  async libraryDelete(ids){ return this._wrote('/v1/library/delete', { ids }, 'Those files could not be deleted.'); },
  async libraryMove(ids, folder){ return this._wrote('/v1/library/move', { ids, folder }, 'Those files could not be moved.'); },
  /* SERVER SPEECH (69-speech.js). Both spend, so neither is ever retried: a
     recording sent twice is heard - and charged - twice. A long recording is
     a long upload, so the deadline is the server's own two minutes plus room. */
  async transcribeAudio(blob, seconds, lang){
    const q = '?seconds=' + encodeURIComponent(Math.max(0.1, Math.min(1800, +seconds || 0)).toFixed(1))
            + (/^[a-z]{2}$/.test(String(lang||'')) ? '&lang=' + lang : '');
    const r = await this._fetch('/v1/audio/transcribe' + q, { method:'POST', body: blob, noRetry: true,
      headers: { 'Content-Type': String(blob.type || 'audio/webm').split(';')[0] }, timeout: 180000, bodyTimeout: 60000 });
    const d = await r.json().catch(()=>({}));
    if(!r.ok || d.error){ const e = new Error(_refusalText(d, 'That did not go through. Try again.')); e.status = r.status; e.code = d.code || ''; throw e; }
    return d;
  },
  async speakText(text, signal){
    const r = await this._fetch('/v1/audio/speak', { method:'POST', body: JSON.stringify({ text }), noRetry: true, stream: true, signal, timeout: 30000 });
    if(!r.ok){ const d = await r.json().catch(()=>({})); const e = new Error(_refusalText(d, 'That did not go through. Try again.')); e.status = r.status; e.code = d.code || ''; throw e; }
    return r;
  },
  async createHandoff(h){ return this._wrote('/api/handoff',h,'That handoff was not accepted.'); },
  async listHandoff(){ const r=await this._fetch('/api/handoff'); return await r.json(); },
  async actHandoff(id,action,note){ return this._wrote('/api/handoff/act',note?{id,action,note}:{id,action},'That could not be updated.'); },
  /* The shared copy of handed-over work (26-crew-sync.js). A save answers
     { ok, v }, or { stale:true, item } when the other person saved first. */
  async handoffItem(id,as){ const r=await this._fetch('/api/handoff/item',{method:'POST',body:JSON.stringify(as?{id,as}:{id})}); const d=await r.json().catch(()=>({})); if(!r.ok||!d.item) throw new Error(d.message||'That work could not be opened.'); return d.item; },
  async handoffItemSave(id,base,data){ const r=await this._fetch('/api/handoff/item/save',{method:'POST',body:JSON.stringify({id,base,data})}); const d=await r.json().catch(()=>({}));
    if(r.status===409&&d.item) return { stale:true, item:d.item };
    if(!r.ok||!d.ok) throw new Error(d.message||d.error||'That could not be saved.'); return d; },

  // ---- PAYMENTS (secure backend) ----
  /* ASKED ONCE, NOT WALLED OUT.

     The server gates money on age, and for every account that existed before
     that gate it answers `age_required` - which means nobody has ever asked,
     not that the answer was no. Left to itself that is a customer who presses
     Upgrade, is refused, and has no idea what to do about it. So the question
     is asked HERE, at the moment it matters, and the call is retried - the
     same shape the marketplace's buy has used all along. Declining leaves them
     exactly where they were, with a sentence saying why. */
  async _withAge(run){
    let d = await run();
    if(d && d.code === 'age_required' && typeof _askBirthYear === 'function'){
      const got = await _askBirthYear();
      if(!got){ const e=new Error('AMV has to know your year of birth before it can take a payment.'); e.code='age_required'; throw e; }
      d = await run();
    }
    return d;
  },
  /* `cycle` is 'year' or nothing. It picks between prices the operator
     configured and can never name an amount - the server treats anything that
     is not exactly "year" as a month. */
  async stripeCheckout(plan,email,seats,cycle){
    const d=await this._withAge(async()=>{
      const r=await this._fetch('/v1/stripe/checkout',{method:'POST',body:JSON.stringify({plan,email,seats,cycle})});
      const j=await r.json(); j._ok=r.ok; return j;
    });
    if(!d._ok||!d.url){ const e=new Error(_refusalText(d, 'checkout failed')); e.code=d.code; throw e; }
    return d.url;
  },
  /* There is deliberately no paypalCreate/paypalCapture here. Those routes
     back a one-time ORDER, and the browser flow that used them built the order
     with a client-stated amount and captured it client-side - so a plan could
     be bought for a price the payer chose, and a payment AMV's server never
     confirmed still unlocked a monthly plan. AMV sells subscriptions, and
     paypalSubscribe below is how: PayPal states the price from the plan the
     server registered, and the webhook is what grants anything. */
  async paypalSubscribe(plan,email){
    const d=await this._withAge(async()=>{
      const r=await this._fetch('/v1/paypal/subscribe',{method:'POST',body:JSON.stringify({plan,email})});
      const j=await r.json(); j._ok=r.ok; return j;
    });
    if(!d._ok||!d.url){ const e=new Error(_refusalText(d, 'subscribe failed')); e.code=d.code; throw e; }
    return d.url;
  },
  /* A bug report that reaches a person. Returns what really happened - `ok`
     that it is stored server-side, and `notified` separately, because those
     are different promises and only one of them is always true. */
  async support(kind, text, ctx){
    if(!this.live) throw new Error('AMV is not connected to a backend on this device.');
    const r = await this._fetch('/v1/support', {method:'POST',
      body: JSON.stringify(Object.assign({ kind, text }, ctx||{}))});
    const d = await r.json().catch(()=>({}));
    if(!r.ok || !d.ok) throw new Error(_refusalText(d, 'That did not go through. Try again.'));
    return d;
  },
  async entitlement(email){ const r=await this._fetch('/v1/entitlement?email='+encodeURIComponent(email||'')); return await r.json(); },
  /* Family (AMV-102). The parent's controls; there is deliberately no method
     here for reading a child's conversations, because no such route exists. */
  /* "Email me when AMV is done". {probe:true} only asks whether this AMV can
     send email; {ok} reports how the work ended. The server picks the address
     and the words - see notifyDone. */
  async notifyDone(body){ const r=await this._fetch('/v1/notify/done',{method:'POST',body:JSON.stringify(Object.assign({ lang:_lang() }, body))}); const d=await r.json(); if(d.error) throw new Error(_refusalText(d)); return d; },
  async familyGet(){ const r=await this._fetch('/v1/family/get',{method:'POST',body:'{}'}); const d=await r.json(); if(d.error) throw new Error(_refusalText(d)); return d; },
  async familyLimits(child,limits){ const r=await this._fetch('/v1/family/limits',{method:'POST',body:JSON.stringify({child,limits})}); const d=await r.json(); if(d.error) throw new Error(_refusalText(d)); return d; },
  async familyLeave(){ const r=await this._fetch('/v1/family/leave',{method:'POST',body:'{}'}); const d=await r.json(); if(d.error) throw new Error(_refusalText(d)); return d; },
  async familyRemove(child){ const r=await this._fetch('/v1/family/remove',{method:'POST',body:JSON.stringify({child})}); const d=await r.json(); if(d.error) throw new Error(_refusalText(d)); return d; },
  /* Joining a family. The invitation is a code emailed to the person being
     added; they find it on any device through familyPending and redeem it
     with familyAccept. There is no other kind of link any more. */
  async familyInvite(email){ const r=await this._fetch('/v1/link/invite',{method:'POST',body:JSON.stringify({owner:email,scopes:['family']})}); const d=await r.json().catch(()=>({})); if(d.error) throw new Error(_refusalText(d)); return d; },
  async familyPending(){ const r=await this._fetch('/v1/family/pending',{method:'POST',body:'{}'}); const d=await r.json(); if(d.error) throw new Error(_refusalText(d)); return d; },
  async familyAccept(id,code){ const r=await this._fetch('/v1/link/accept',{method:'POST',body:JSON.stringify({id,code})}); const d=await r.json().catch(()=>({})); if(d.error) throw new Error(_refusalText(d)); return d; },
  async familyDecline(id){ const r=await this._fetch('/v1/family/decline',{method:'POST',body:JSON.stringify({id})}); const d=await r.json().catch(()=>({})); if(d.error) throw new Error(_refusalText(d)); return d; },

  /* Spending limits live on the server, because the browser copy is the
     editable one. These are the only way the screen should read or write them. */
  async spendLimits(){ const r=await this._fetch('/v1/spend/limits',{method:'POST',body:'{}'}); const d=await r.json(); if(d.error) throw new Error(_refusalText(d)); return d; },
  async spendSet(limits){ const r=await this._fetch('/v1/spend/set',{method:'POST',body:JSON.stringify({limits})}); const d=await r.json(); if(d.error) throw new Error(_refusalText(d)); return d; },

  /* THE THINGS PEOPLE ALREADY DO, WHERE THEY LIVE.
     A GET, because the catalogue is public and the answer for a country is the
     same for everybody who asks - so the browser and the edge can both cache
     it, and somebody clicking through five countries costs five cached reads
     rather than five calls. */
  /* The country this visitor is in, as the network edge reports it - country
     level only, no prompt. Empty when the edge does not know. */
  async where(){ const r=await this._fetch('/v1/where'); const d=await r.json().catch(()=>({})); if(!r.ok) throw new Error(_refusalText(d, 'That is temporarily unavailable. Please try again in a moment.')); return { country:String(d.country||''), name:String(d.name||'') }; },
  async everyday(country){ const r=await this._fetch('/v1/everyday?country='+encodeURIComponent(country||'')); const d=await r.json().catch(()=>({})); if(!r.ok) throw new Error(_refusalText(d, 'That is temporarily unavailable. Please try again in a moment.')); return d; },
  /* The public connector directory. The whole query is in the URL because the
     answer is a catalogue rather than anything of this account's - which is
     what lets the edge cache it and what makes it readable without an account
     at all. The error message is the server's own where there is one: "the
     directory could not be reached" and "there is nothing matching that" are
     different facts and the screen says which. */
  async connectors(q, cursor, limit){
    const r=await this._fetch('/v1/connectors?q='+encodeURIComponent(q||'')
      +'&cursor='+encodeURIComponent(cursor||'')
      +'&limit='+encodeURIComponent(String(limit||24)));
    const d=await r.json().catch(()=>({}));
    /* `ok:false` in the body, not a 5xx status: a third party being unreachable
       is not this server falling over, so the route answers 200 and says what
       happened. Both shapes are still refused here, because a caller that only
       checked the status would render "nothing matches" over an outage. */
    if(!r.ok || (d && d.ok === false)) throw new Error(_refusalText(d, 'That is temporarily unavailable. Please try again in a moment.'));
    return d;
  },
  /* WHAT AMV DOES, PER COUNTRY. Computed on the server from the same
     registries the features use, so this can never claim more than exists. */
  async coverage(){ const r=await this._fetch('/v1/coverage',{method:'POST',body:'{}'}); const d=await r.json().catch(()=>({})); if(!r.ok) throw new Error(_refusalText(d, 'That is temporarily unavailable. Please try again in a moment.')); return d; },
  async telegramStatus(){ const r=await this._fetch('/v1/telegram/status',{method:'POST',body:'{}'}); return await r.json().catch(()=>({})); },
  async telegramConnect(b){ const r=await this._fetch('/v1/telegram/connect',{method:'POST',body:JSON.stringify(b)}); const d=await r.json().catch(()=>({})); if(!r.ok) throw Object.assign(new Error(_refusalText(d, 'That did not go through. Try again.')),{code:d.code}); return d; },
  async telegramDisconnect(){ return this._wrote('/v1/telegram/disconnect', {}, 'Telegram could not be disconnected.'); },
  async telegramSend(text){ const r=await this._fetch('/v1/telegram/send',{method:'POST',body:JSON.stringify({text})}); const d=await r.json().catch(()=>({})); if(!r.ok) throw Object.assign(new Error(_refusalText(d, 'That did not go through. Try again.')),{code:d.code}); return d; },
  /* GLOBAL JOB BOARDS. The apply call is the one that was missing entirely:
     the job hunt has always described an email application as something AMV
     submits end to end, and there was no route behind it. */
  async jobBoards(){ const r=await this._fetch('/v1/jobs/boards',{method:'POST',body:'{}'}); const d=await r.json().catch(()=>({})); if(!r.ok) throw new Error(_refusalText(d, 'That is temporarily unavailable. Please try again in a moment.')); return d; },
  async jobApply(body){ const r=await this._fetch('/v1/jobs/apply',{method:'POST',body:JSON.stringify(body)}); const d=await r.json().catch(()=>({})); if(!r.ok) throw Object.assign(new Error(_refusalText(d, 'That did not go through. Try again.')),{code:d.code}); return d; },
  /* GLOBAL MAIL - the same shape as every other call here.

     `password` goes up and never comes back: the server encrypts it, stores
     the ciphertext and returns only what a person needs to see. Nothing in
     this file keeps a copy, so a person's mailbox password never sits in
     localStorage the way an integration token does. */
  async mailProviders(){ const r=await this._fetch('/v1/mail/providers',{method:'POST',body:'{}'}); const d=await r.json().catch(()=>({})); if(!r.ok) throw new Error(_refusalText(d, 'That is temporarily unavailable. Please try again in a moment.')); return d; },
  async mailStatus(){ const r=await this._fetch('/v1/mail/status',{method:'POST',body:'{}'}); return await r.json().catch(()=>({})); },
  async mailConnect(body){ const r=await this._fetch('/v1/mail/connect',{method:'POST',body:JSON.stringify(body)}); const d=await r.json().catch(()=>({})); if(!r.ok) throw Object.assign(new Error(_refusalText(d, 'That did not go through. Try again.')),{code:d.code}); return d; },
  async mailDisconnect(){ return this._wrote('/v1/mail/disconnect', {}, 'The mailbox could not be disconnected.'); },
  async mailInbox(limit){ const r=await this._fetch('/v1/mail/inbox',{method:'POST',body:JSON.stringify({limit:limit||20})}); const d=await r.json().catch(()=>({})); if(!r.ok) throw Object.assign(new Error(_refusalText(d, 'That is temporarily unavailable. Please try again in a moment.')),{code:d.code}); return d; },
  async mailMessage(uid){ const r=await this._fetch('/v1/mail/message',{method:'POST',body:JSON.stringify({uid})}); const d=await r.json().catch(()=>({})); if(!r.ok) throw Object.assign(new Error(_refusalText(d, 'That is temporarily unavailable. Please try again in a moment.')),{code:d.code}); return d; },
  async mailSend(body){ const r=await this._fetch('/v1/mail/send',{method:'POST',body:JSON.stringify(body)}); const d=await r.json().catch(()=>({})); if(!r.ok) throw Object.assign(new Error(_refusalText(d, 'That did not go through. Try again.')),{code:d.code}); return d; },
  /* Turn auto-renew off, or back on. One boolean, and the server answers with
     what the subscription IS afterwards - not with what was asked - so the
     screen can only ever show a state that was read back. */
  /* Refunds (68-refunds.js). The state is the server's decision - whether
     this charge can be refunded in one press, and why not - never the page's. */
  async refundState(){ const r=await this._fetch('/v1/billing/refund',{method:'GET'}); const d=await r.json().catch(()=>({})); if(!r.ok) throw Object.assign(new Error(_refusalText(d, 'That is temporarily unavailable. Please try again in a moment.')),{code:d.code}); return d; },
  async refund(body){ const r=await this._fetch('/v1/billing/refund',{method:'POST',body:JSON.stringify(body||{})}); const d=await r.json().catch(()=>({})); if(!r.ok) throw Object.assign(new Error(_refusalText(d, 'The refund did not go through.')),{code:d.code,why:d.why}); return d; },
  async autoRenew(on){ const r=await this._fetch('/v1/stripe/auto-renew',{method:'POST',body:JSON.stringify({on:!!on})}); const d=await r.json().catch(()=>({})); if(!r.ok) throw Object.assign(new Error(_refusalText(d, 'That did not go through. Try again.')),{code:d.code}); return d; },
  /* Calendars that are not Google or Outlook - a subscription, not a login.
     The link is never returned by the server after it is stored, so nothing
     here ever holds one. */
  async calFeeds(){ const r=await this._fetch('/v1/cal/feeds',{method:'POST',body:'{}'}); const d=await r.json().catch(()=>({})); if(!r.ok) throw Object.assign(new Error(_refusalText(d, 'That is temporarily unavailable. Please try again in a moment.')),{code:d.code}); return d; },
  async calFeedAdd(url,label){ const r=await this._fetch('/v1/cal/feeds/add',{method:'POST',body:JSON.stringify({url,label})}); const d=await r.json().catch(()=>({})); if(!r.ok) throw Object.assign(new Error(_refusalText(d, 'Could not add that calendar.')),{code:d.code}); return d; },
  async calFeedRemove(id){ const r=await this._fetch('/v1/cal/feeds/remove',{method:'POST',body:JSON.stringify({id})}); const d=await r.json().catch(()=>({})); if(!r.ok) throw Object.assign(new Error(_refusalText(d, 'Could not remove that calendar.')),{code:d.code}); return d; },
  async calEvents(days){ const r=await this._fetch('/v1/cal/events',{method:'POST',body:JSON.stringify({days:days||7})}); const d=await r.json().catch(()=>({})); if(!r.ok) throw Object.assign(new Error(_refusalText(d, 'That is temporarily unavailable. Please try again in a moment.')),{code:d.code}); return d; },
  /* Ends what this account pays for, whoever takes the payment (50c-cancelling.js). */
  async cancelPlan(){ const r=await this._fetch('/v1/billing/cancel',{method:'POST',body:'{}'}); const d=await r.json().catch(()=>({})); if(!r.ok||!d.ok) throw Object.assign(new Error(_refusalText(d)),{code:d.code}); return d; },
  async portal(customer){ const r=await this._fetch('/v1/stripe/portal',{method:'POST',body:JSON.stringify({customer})}); const d=await r.json(); if(!r.ok||!d.url) throw new Error(_refusalText(d, 'That is temporarily unavailable. Please try again in a moment.')); return d.url; },
};
window.AMV_API = AMV_API;

/* SET BEFORE ANYTHING RENDERS, AND SET SYNCHRONOUSLY.

   In cookie mode a reload begins with no access token in hand and a live
   session in a cookie this page cannot read. If `_restoring` were set later -
   inside the boot refresh, say - there would be a window where hasSession
   answered false while a perfectly good session was being restored, and every
   screen that rendered in that window would have drawn itself signed out.

   The condition is deliberately "cookie mode AND somebody was signed in here",
   not cookie mode alone: a first-time visitor has no session to restore and
   must not be told they have one. `amv_user` is a name and an address, not a
   credential, which is why it is still on disk and can be asked. */
try{
  AMV_API._restoring = !!(AMV_API.cookieAuth && loadStr('amv_user'));
}catch(e){ AMV_API._restoring = false; }
/* CAN THIS PAGE EVEN TALK TO THAT HOST?

   connect-src is fixed when the page is built, so a backend typed in here can
   be perfectly correct and still unreachable - the browser refuses the request
   before it leaves, and every call comes back "Failed to fetch". Indis-
   tinguishable, from the outside, from a server that is down or a URL with a
   typo, and somebody would reasonably spend an evening on the wrong problem.

   The policy is readable from the page, so this is answerable rather than
   guessable. Returns null when it cannot be read, and the caller says nothing
   in that case: a warning invented from an unknown is worse than silence. */
function _cspReachable(origin){
  try{
    var m=document.querySelector('meta[http-equiv="Content-Security-Policy"]');
    if(!m || !m.content) return null;
    var d=(m.content.match(/connect-src\s([^;]*);/)||[,''])[1];
    if(!d) return null;
    var toks=d.split(/\s+/).filter(Boolean);
    if(toks.indexOf('*')>=0 || toks.indexOf('https:')>=0) return true;
    if(origin===location.origin && toks.indexOf("'self'")>=0) return true;
    for(var i=0;i<toks.length;i++){
      var t=toks[i];
      if(t===origin) return true;
      if(t.indexOf('https://*.')===0 && origin.slice(-(t.length-9))===t.slice(9)) return true;
    }
    return false;
  }catch(e){ return null; }
}
function amvSaveBackend(){
  var v=(document.getElementById('be-url')||{}).value||'';
  AMV_API.base=v.trim();
  /* "CLEARED - LOCAL MODE" WAS SAID WHILE REQUESTS KEPT GOING OUT. (AMV-AUD-013)

     Clearing removes this device's OVERRIDE, and the getter then falls back to
     the address the deployment was built with - which is the intended meaning
     ("clearing it falls back to what shipped"). So on any configured
     deployment, "local mode" was false: the backend was still live and still
     being talked to. Somebody who cleared it to stop talking to a server was
     told they had.

     So the sentence is decided by where requests actually go now. Local mode is
     only claimed when there genuinely is no backend left. */
  if(!v.trim()){
    var eff=''; try{ eff=AMV_API.base||''; }catch(e){}
    if(eff){
      var host=''; try{ host=new URL(eff).host; }catch(e){ host=eff; }
      toast('Cleared your override - AMV now uses this deployment’s own backend ('+host+').','info',7000);
    } else {
      toast('Cleared - there is no backend now, so AMV is in local mode.','info');
    }
  }
  else {
    var origin=''; try{ origin=new URL(v.trim()).origin; }catch(e){}
    var reach=origin?_cspReachable(origin):null;
    if(reach===false){
      toast('Saved, but this page is not allowed to contact '+origin+'. Its security policy is '
           +'fixed when AMV is built, so a backend on a new host has to be built in with '
           +'AMV_API_BASE - otherwise every request is refused before it is sent.','error',9000);
    } else {
      toast('Backend URL saved','info');
    }
  }
  if(typeof renderSetPane==='function') renderSetPane();
}
async function amvBackendLogin(){ var em=(document.getElementById('be-email')||{}).value||''; var pw=(document.getElementById('be-pass')||{}).value||''; if(!em.trim()){ toast('Enter your email','error'); return; } if(!pw){ toast('Enter your password','error'); return; } if(!AMV_API.live){ toast('Set the backend URL first','error'); return; } try{ await AMV_API.login(em.trim(), {name:(S.user&&S.user.name)||'', password:pw}); var p=document.getElementById('be-pass'); if(p) p.value=''; toast('Connected to backend','info'); if(typeof renderSetPane==='function') renderSetPane(); }catch(e){ toast(e.message||'Login failed','error'); } }
window.amvSaveBackend=amvSaveBackend; window.amvBackendLogin=amvBackendLogin;



function escH(t) {
  return (t||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
/* Zero em/en dashes anywhere AMV produces text - so nothing reads as
   AI-generated and the site uses only a plain hyphen. */
function _noDash(t){ return (t==null?'':String(t)).replace(/[\u2014\u2013]/g,'-'); }
/* THE HOUSE RULE IS FOR AMV'S OWN PROSE (Build 24 audit D14). Applied to a
   whole reply it also rewrote code, and words inside quotation marks - a
   quote that said "a—b" came back saying something else. Code (fenced and
   inline) and quoted passages keep every character; the rest follows the
   rule as before. */
function _noDashProse(t){
  const keep = [];
  const s = (t==null?'':String(t)).replace(/```[\s\S]*?```|`[^`\n]+`|"[^"\n]{1,400}"|\u201c[^\u201d\n]{1,400}\u201d|\u00ab[^\u00bb\n]{1,400}\u00bb/g, m => { keep.push(m); return '\u0001' + (keep.length - 1) + '\u0001'; });
  return _noDash(s).replace(/\u0001(\d+)\u0001/g, (_, i) => keep[+i]);
}

/* ============================================================
   A URL THAT CAME FROM SOMEWHERE ELSE, ON ITS WAY INTO A LINK

   escH stops a value from breaking OUT of an attribute. It says nothing about
   whether the value is safe INSIDE one, and those are different questions.
   `javascript:alert(1)` contains not one character escH touches, so it passes
   through untouched and runs when the link is clicked. A browser enforcing the
   CSP would refuse it too, now that script-src no longer allows inline script -
   but that is a second line, not this one. It depends on the header arriving,
   on the browser honouring it, and on nobody widening the directive later.

   The URLs that reach an href, a src, or window.open in this app are not all
   ours. They come from web search results, an image or video provider's CDN,
   an artifact somebody shared by link, a payment processor's redirect. Each of
   those is a place where a wrong string becomes an executable one.

   So a scheme allowlist, in one place: only what fetches. Everything else
   returns empty, which renders as a dead link instead of a live hazard, and a
   dead link is a bug somebody reports rather than an account somebody loses.
   ============================================================ */
function safeUrl(u){
  const s = String(u == null ? '' : u).trim();
  if(!s) return '';
  if(/^https?:\/\//i.test(s)) return s;
  if(/^\/(?!\/)/.test(s)) return s;        // same-origin path, but not //evil.com
  if(/^mailto:[^\s<>"']+$/i.test(s)) return s;
  return '';
}
/* Images and video may additionally be a base64 data URL, because a provider
   can answer with the bytes rather than a link. Held to an exact shape - a
   known media type and a base64 payload - rather than "starts with data:",
   which would also admit data:text/html. */
function safeMediaSrc(u){
  const s = String(u == null ? '' : u).trim();
  if(/^data:(image\/(png|jpeg|jpg|gif|webp|avif)|video\/(mp4|webm));base64,[A-Za-z0-9+/=]+$/i.test(s)) return s;
  /* And an object URL this page made itself (a photo attached here): only one
     of this origin's own, with the exact shape the browser gives them. */
  try{ if(/^blob:/i.test(s) && new RegExp('^blob:' + location.origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/[0-9a-f-]{36}$', 'i').test(s)) return s; }catch(e){}
  return safeUrl(s);
}
try{ window.safeUrl=safeUrl; window.safeMediaSrc=safeMediaSrc; }catch(e){}

/* ============================================================
   AVATARS - one shared source of truth so the default is identical
   everywhere. If a user hasn't set a photo, they get the generic AMV
   avatar (a branded SVG mark on the brand gradient). They can change
   it in Settings; once set, amv_pfp_<email> holds their image.
   ============================================================ */
/* ── AMV signature mark ────────────────────────────────────────
   The brand monogram: an abstract ascending "A" built from a rising
   chevron + a spark, in the signature periwinkle→violet gradient.
   It's the one ownable visual idea, reused at every size. Pass a size
   (px) and optional {glow, id} - id keeps the gradient defs unique so
   multiple marks on one page don't collide. */
let _amvMarkSeq = 0;
function amvMark(size, opts){
  opts = opts || {};
  const s = size || 28;
  const gid = 'amvMk' + (opts.id || (++_amvMarkSeq));
  // glow softens strokes at tiny sizes - keep small marks crisp automatically
  const glow = (opts.glow !== false) && s >= 24;
  // viewBox 0..40. The mark: a bold upward chevron (the peak of an "A"),
  // its left leg extended, and a small detached spark at the apex - reads
  // as momentum/craft. Rounded joins keep it friendly at small sizes.
  return (
    '<svg class="amv-mark" width="'+s+'" height="'+s+'" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="display:block">'+
      '<defs>'+
        '<linearGradient id="'+gid+'" x1="6" y1="34" x2="34" y2="6" gradientUnits="userSpaceOnUse">'+
          '<stop stop-color="#5784da"/><stop offset="1" stop-color="#3f6bc4"/>'+
        '</linearGradient>'+
        (glow?'<filter id="'+gid+'f" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="1.1" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>':'')+
      '</defs>'+
      '<g'+(glow?' filter="url(#'+gid+'f)"':'')+' stroke="url(#'+gid+')" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round">'+
        // the A: left leg rising to apex, then down the right - an open peak
        '<path d="M9 32 L20 10 L31 32" fill="none"/>'+
        // the crossbar, offset for a distinctive asymmetric cut
        '<path d="M14.5 24 L23.5 24" fill="none"/>'+
      '</g>'+
      // apex spark - a small detached mark that gives the logo its signature
      '<circle cx="20" cy="6.2" r="2.4" fill="url(#'+gid+')"/>'+
    '</svg>'
  );
}
try{ window.amvMark = amvMark; }catch(e){}

// The generic AMV profile picture - same for everyone until they change it.
function _defaultAvatarSVG(letter){
  // Unique gradient id per call - two avatars on one page must not share an id
  // (a duplicate SVG def id makes the second reference the first, misrendering).
  const g='amvAvG'+(++_amvMarkSeq);
  const ch=escH(String(letter||'A').slice(0,1));
  return '<svg viewBox="0 0 40 40" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" style="display:block">'+
    '<defs><linearGradient id="'+g+'" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5784da"/><stop offset="1" stop-color="#3f6bc4"/></linearGradient></defs>'+
    '<rect width="40" height="40" fill="url(#'+g+')"/>'+
    '<text x="20" y="26" text-anchor="middle" font-family="Inter,Segoe UI,sans-serif" font-size="15" font-weight="800" letter-spacing="-1" fill="#fff">'+ch+'</text>'+
  '</svg>';
}
// The stored photo for an email, or '' if none.
function _pfpFor(email){ try{ return email?loadStr('amv_pfp_'+String(email).toLowerCase()):''; }catch(e){ return ''; } }
// Inner avatar markup: the photo if set, else the generic AMV avatar.
// (Caller provides the round container; this fills it.)
/* WHOSE AVATAR (Nov 28). Without a photo every person was the same "A" -
   the account menu said "Sam Rivera" beside an A, and a marketplace page of
   reviewers and sellers was a row of identical As nobody could tell apart.
   Now it is the person's initial: their name when it is known (the signed-in
   account, or `name` from the caller), else their address. "A" is kept for
   AMV itself and for nobody in particular. */
function _avatarLetter(email, name){
  const e=String(email||'').toLowerCase();
  let n=String(name||'');
  if(!n && e && typeof S!=='undefined' && S.user && String(S.user.email||'').toLowerCase()===e) n=String(S.user.name||'');
  const pick=(n.trim()||(e && e!=='amv' && e.indexOf('@')>0 ? e : '')).match(/[\p{L}\p{N}]/u);
  return pick ? pick[0].toUpperCase() : 'A';
}
function _avatarInner(email, name){
  const pfp=_pfpFor(email);
  /* Always a data:image URL this browser made with FileReader, so in practice
     it is safe - but "in practice" is what every one of these was before it
     was not, and a stored value is a stored value. It goes through the same
     allowlist as every other picture, and anything the allowlist will not
     vouch for falls back to the generic mark rather than to a broken image
     icon: a picture that cannot be shown is not a reason to show nothing. */
  const safePfp = pfp ? safeMediaSrc(pfp) : '';
  if(safePfp) return '<img src="'+escH(safePfp)+'" alt="" style="width:100%;height:100%;border-radius:50%;object-fit:cover;display:block">';
  return _defaultAvatarSVG(_avatarLetter(email, name));
}
// A complete round avatar element of a given pixel size.
function _avatarHTML(email, size, name){
  size=size||32;
  return '<div class="amv-av" style="width:'+size+'px;height:'+size+'px;border-radius:var(--r-2xs);overflow:hidden;flex-shrink:0;background:var(--accent)">'+_avatarInner(email, name)+'</div>';
}


/* NOTHING IN AMV SAID ANYTHING OUT LOUD.

   Swept the whole product for live regions and found zero. Not "not enough" -
   none. Every toast, every status change, and every answer AMV streamed back
   was silent to a screen reader: the page changed and nothing announced it, so
   somebody using one had no way to know a thing had happened.

   One region, polite, off-screen but not display:none - a hidden element is not
   announced, so it has to be positioned away rather than removed. Polite rather
   than assertive because these are confirmations, not alarms, and assertive
   interrupts whatever the reader is in the middle of.

   The text is cleared first and set on the next frame. Assigning the same string
   twice in a row is not a change, so a repeated message ("Copied", "Copied")
   would be announced once and then never again. */
function announce(msg){
  try{
    const r = $('sr-live'); if(!r || !msg) return;
    r.textContent = '';
    requestAnimationFrame(()=>{ r.textContent = String(msg).slice(0, 300); });
  }catch(e){}
}
try{ window.announce = announce; }catch(e){}

/* WHAT A REFUSAL SAYS, IN WORDS.

   The server answers a refusal two ways: a sentence in `error`, or a code in
   `error` ("credentials_in_detail", "reconnect", "bad_folder") with the
   sentence in `message`. Callers read `error`, so every refusal of the second
   kind reached the person as its code. This picks the sentence: the message
   when the error is only a code, a plain sentence for the codes that never
   carry one, and the caller's own words when there is nothing better. */
/* Said in one place, because the net under every request looks for it by name. */
var _SESSION_OVER = 'Your session has ended. Sign in again to carry on.';
const _ERR_SAY = {
  unauthorized: _SESSION_OVER,
  forbidden: 'You do not have permission to do that.',
  not_found: 'That could not be found. It may have been removed.',
  busy: 'That is being changed somewhere else right now. Try again in a moment.',
  too_large: 'That is larger than AMV accepts here.',
  not_connected: 'That account is not connected. Connect it in Connections.',
  reconnect: 'That account needs signing in again. Reconnect it in Connections.',
  bad_request: 'AMV could not read that request. Try again.',
  not_configured: 'That is not set up on this deployment yet.',
};
function _refusalText(d, fallback){
  const e = d && d.error, m = d && d.message, p = d && d.errorT;
  /* A sentence with a name in it comes with its pattern (_say on the server). */
  if(Array.isArray(p) && typeof p[0] === 'string') return _tf(...p);
  const code = typeof e === 'string' && /^[a-z][a-z0-9_]*$/.test(e);
  if(code && typeof m === 'string' && m.trim()) return m;
  if(code) return _ERR_SAY[e] ? T(_ERR_SAY[e]) : (fallback || T('That did not work. Try again.'));
  if(typeof e === 'string' && e.trim()) return e;
  if(typeof m === 'string' && m.trim()) return m;
  return fallback || T('That did not work. Try again.');
}
try{ window._refusalText = _refusalText; }catch(e){}
/* THE REASON, AFTER THE SENTENCE IT BELONGS TO, in the person's language (Dec 22).
   It used to be glued into the middle - "could NOT be registered (reason), so for
   now..." - which made one sentence no dictionary could hold. A browser's own
   words for a lost connection explain nothing to anybody and are left out. */
function _whySaid(e){
  const m=String((e && e.message) || (typeof e==='string' ? e : '')).trim();
  return !m || m==='not-connected' || /^(failed to fetch|load failed|network ?error\b.*|aborted)$/i.test(m) ? '' : ' '+T(m.slice(0,300));
}

/* ONE LOADER FOR THE PARTS OF THE APP FETCHED ON DEMAND (audit #40).
   `here()` says whether the file has arrived - a function it declares, a
   flag it sets - so a file is fetched once, a failed fetch can be tried
   again, and a caller never runs code that is not there yet. */
const _LAZY = {};
function _lazyLoad(file, here){
  try{ if(here()) return Promise.resolve(true); }catch(e){}
  if(_LAZY[file]) return _LAZY[file];
  return (_LAZY[file] = new Promise(res => {
    const s = document.createElement('script');
    s.src = file;
    s.onload = () => { let ok = false; try{ ok = !!here(); }catch(e){} if(!ok) delete _LAZY[file]; res(ok); };
    s.onerror = () => { delete _LAZY[file]; s.remove(); res(false); };
    document.head.appendChild(s);
  }));
}
/* A SCREEN THAT LIVES IN ONE OF THOSE FILES. Its renderer in the page is a
   stand-in that calls this with itself: the screen says it is loading, the
   file is fetched, and the file's real renderer - which replaces the
   stand-in as it loads - draws it. A failed fetch says so, with a way to try
   again; a screen left meanwhile is not drawn over. */
/* `title`, when given, is drawn as the screen's heading while its file
   arrives - so a press lands on the screen it named at once, not on a bare
   "Loading" (in a browser with no idle time to prefetch it, WebKit, the file
   is often not here yet when the button is pressed). */
/* ONE LOADING SHAPE FOR A LIST THAT IS ON ITS WAY (Build 26 audit A207):
   quiet rows where the rows will be, so the box opens near its final height
   instead of a word that is then replaced by a list. */
function _waitRows(n){ return '<div class="dlg-wait" role="status"><span class="sr-only">' + escH(T('Loading\u2026')) + '</span><div class="skel dlg-wait-l"></div>' + '<div class="skel"></div>'.repeat(n || 3) + '</div>'; }
/* One small thing on its way: a ring. The word is for a screen reader; on the page a grey
   "Loading" read as text that belonged there (owner, Dec 22, queue 41). */
function _waitSpin(){ return '<span class="wait-spin" role="status"><span class="spin" aria-hidden="true"></span><span class="sr-only">' + escH(T('Loading\u2026')) + '</span></span>'; }
/* THE GHOST OF A SCREEN (owner, Dec 22: "so it's clear that it refreshed or you went to a new tab";
   Dec 23, of the mark and the blue line that said so: "I mean like the ghost things ... like the
   whole screen"). Quiet blocks where the screen's title, box and rows will be, on the first screen of
   a visit and on every one after it. The screen itself is drawn FIRST, under it, and can be pressed.
   On a refresh the shape is chosen before the app is here (src/boot/boot.js): from the address, and for
   the chat, which has none, from what is left here on the way out (`amv_gh`). The two must agree.

   ONE, AND THEN THE SCREEN (owner, Dec 23: "a loader and then another loader"). It is for arriving
   somewhere: a screen drawn again where somebody already is has none. And it stands until the screen
   under it is whole - its file is here, and its words and tiles - so that nothing grey comes after it.
   What the server is still being asked is given a moment and then has rows of its own (_waitRows); what
   is further down than anybody can see holds nothing up. */
let _ghostAt = null;   // where somebody is; null until AMV has drawn its first screen
const _ghostPlace = t => t === 'chat' ? 'chat ' + (S.cur || '') : t;
const _ON_ITS_WAY = '.skel,.lz-wait,.wait-spin,.cj-chip-wait';
function _ghostShape(t){
  const ws = /^(script|studio|build|dev|lab)$/.test(t) && (t === 'studio' ? 'studio' : 'script');
  if(t === 'chat') return !_isTempChat() && ((getCurConv() || {}).msgs || []).length ? 'talk' : _homePool().length ? 'again' : 'home';
  /* Coding and Studio: their library, the start of something new, or the work that is open. */
  if(ws) return _WS_HOME[ws] ? 'cards' : !_activeSession[_wsKind(t)] ? 'home' : ws === 'studio' ? 'work' : 'talk';
  return /^(crew|extensions|integrations|tasks)$/.test(t) ? 'cards' : t === 'plans' ? t : t === 'settings' ? 'win' : 'rows';
}
function _ghHTML(){ return '<div class="gh" aria-hidden="true">' + '<i></i>'.repeat(12) + '</div>'; }
/* `least` is how long it is there at any rate, `most` how long it waits for a part of the screen, in
   milliseconds. A screen that is not here at all (data-wait) is waited for: it comes, or it says it could not. */
function _ghostRun(g, over, least, most){
  if(!g || !g.animate || !over) return;
  const from = performance.now(), run = g._run = {}, still = !!(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches);
  const gone = () => { if(g._run === run) g.classList.remove('on', 'whole'); };
  const coming = () => { const end = g.getBoundingClientRect().bottom;
    return [...over.querySelectorAll(_ON_ITS_WAY)].some(e => { const r = e.getBoundingClientRect(); return r.height && r.top < end; }); };
  const look = () => {
    if(g._run !== run) return;
    const t = performance.now() - from;
    if(t < least) return void setTimeout(look, least - t);
    if((t < 15000 && over.querySelector('[data-wait]')) || (t < most && (!_i18nPackHere() || coming()))) return void setTimeout(look, 40);
    if(still) return gone();
    g.animate([{ opacity:1 }, { opacity:0 }], { duration:120 }).onfinish = gone;
  };
  g.getAnimations().forEach(a => a.cancel()); g.classList.add('on'); look();
}
function _ghost(t){
  const at = _ghostPlace(t || S.tab);
  if(_ghostAt === null || at === _ghostAt) return;
  _ghostAt = at; document.documentElement.dataset.gh = _ghostShape(t || S.tab); _ghostRun($('vc-load'), $('vc'), 160, 700);
}
/* The first screen is here. Its ghost has been there since the first paint: a quarter of a second in
   all is no flash of one. Settings is a window over the chat, and so is its ghost. */
function _ghostFirst(){
  const win = $('set-modal'), g = win ? $('set-gh') : $('vc-load'), land = $('app'); _ghostAt = _ghostPlace(win ? _wsHere() || 'chat' : S.tab);
  /* What this tab comes back to: the conversation it is in, whichever way that was opened. A temporary
     one is not kept, so there a new chat comes. */
  window.addEventListener('pagehide', () => { try{ _rememberTabChat(); if(AMV_API._over) sessionStorage.removeItem('amv_gh'); else sessionStorage.setItem('amv_gh', _ghostShape('chat')); sessionStorage.setItem('amv_over', _OVER_WS.test(S.tab) ? _wsHere() : ''); }catch(e){} });
  if(!g || !land || !land.classList.contains('on') || !$('vc').firstElementChild) return;
  if(win) g.classList.add('whole');
  const p = performance.getEntriesByType('paint')[0], been = p ? performance.now() - p.startTime : 0; _ghostRun(g, win || $('vc'), 240 - been, 1400 - been);
}
try{ window._ghost = _ghost; window._waitSpin = _waitSpin; }catch(e){}
function _lazyScreen(file, standIn, name, title){
  const vc = $('vc'); if(!vc) return;
  const tag = 'lz' + _rid(6);
  /* A spinner that shows only if the wait passes a third of a second - a
     quick arrival flashes nothing (owner, Dec 15, queue 38). */
  const ph = '<div class="lab-placeholder lz-wait" data-wait data-lazy="' + tag + '" role="status" aria-live="polite"><span class="spin" aria-hidden="true"></span><span class="sr-only">' + escH(T('Loading\u2026')) + '</span></div>';
  /* With a title, the rows-to-come are drawn as quiet placeholder lines
     (the .int-wait shape the screens use while their data arrives). */
  vc.innerHTML = title ? '<div class="sv fi"><div class="vi" aria-busy="true"><h2>' + escH(T(title)) + '</h2>'
      + '<div class="int-wait" data-wait data-lazy="' + tag + '" role="status" aria-label="' + escH(T('Loading\u2026')) + '">' + '<div class="skel"></div>'.repeat(6) + '</div></div></div>' : ph;
  _lazyLoad(file, () => window[name] !== standIn).then(ok => {
    const ph = vc.querySelector('[data-lazy="' + tag + '"]'); if(!ph) return;
    if(ok){ window[name](); return; }
    ph.classList.remove('lz-wait'); ph.removeAttribute('data-wait');
    ph.innerHTML = escH(T('That could not be loaded. Check your connection and try again.')) + ' <button class="btn bs" type="button" data-lazy-retry="1">' + escH(T('Try again')) + '</button>';
    on(ph.querySelector('[data-lazy-retry]'), 'click', () => window[name]());
  });
}
/* ONE NOTICE PER THING, AND NOT A PILE OF THEM (Build 26 audit A205).
   A button pressed five times while it fails stacked five copies of the same
   sentence. The same message while it is still showing now keeps that one
   and restarts its time - and is still said again, because a second save is
   a second thing that happened (the-page-says-things-out-loud). Past three at
   once the oldest plain notice goes first, an error only after those, and one
   carrying an Undo is never pushed out. */
function _toastOut(t){ clearTimeout(t._tm); t.classList.add('out'); setTimeout(() => t.remove(), 200); }
/* A NOTICE IS LOOKED UP HERE, once, for all of them (Dec 22). Each caller had to
   remember T(), most did not, and the box they are drawn in was outside the part of
   the page the translator walks - so "Link copied" was English in every language,
   with its translation sitting in the dictionary. */
const _sayT = m => { try{ return T(m); }catch(e){ return m; } };   // before the dictionary's own module has run there is only English
function toast(msg, type='info', dur=3000) {
  const wrap = $('toast-wrap');
  if (!wrap) return;
  msg = _sayT(msg);
  const live = [...wrap.children].filter(x => !x.classList.contains('out'));
  const same = live.find(x => x._msg === msg && x._type === type);
  if (same){ clearTimeout(same._tm); same._tm = setTimeout(() => _toastOut(same), dur); announce(msg); return; }
  if (live.length >= 3){
    const old = live.find(x => !x.classList.contains('toast-act') && !x.classList.contains('error')) || live.find(x => !x.classList.contains('toast-act'));
    if (old) _toastOut(old);
  }
  const icons = {success:'✓', error:'✕', info:'ℹ'};
  const t = document.createElement('div');
  t.className = 'toast ' + type; t._msg = msg; t._type = type;
  t.innerHTML = '<div class="ticon">' + (icons[type]||'ℹ') + '</div><span>' + escH(msg) + '</span>';
  wrap.appendChild(t);
  /* Toasts are the product's main feedback channel, so this is most of the fix. */
  announce(msg);
  t._tm = setTimeout(() => _toastOut(t), dur);
}
/* A toast with a single action button (e.g. "Undo"). The action fires once,
   then the toast dismisses. Used so a Reject/Delete is recoverable. */
function toastAction(msg, actionLabel, fn, dur=6000){
  const wrap=$('toast-wrap'); if(!wrap){ return; }
  msg=_sayT(msg); actionLabel=_sayT(actionLabel);
  const t=document.createElement('div'); t.className='toast info toast-act';
  t.innerHTML='<div class="ticon">↩</div><span>'+escH(msg)+'</span><button class="toast-btn">'+escH(actionLabel)+'</button>';
  wrap.appendChild(t);
  announce(msg + ' ' + actionLabel);
  let done=false;
  const kill=()=>{ if(done) return; done=true; t.classList.add('out'); setTimeout(()=>t.remove(),200); };
  t.querySelector('.toast-btn').addEventListener('click',()=>{ try{ fn(); }catch(e){} kill(); });
  setTimeout(kill, dur);
}
window.toastAction=toastAction;

/* Everything in an overlay that a keyboard can actually land on.

   Not just "focusable": the sign-up sheet carries a honeypot input that is
   aria-hidden and tabindex="-1" precisely so no human ever reaches it, and
   handing focus to it would put a keyboard user in an invisible field with no
   way to know why. Anything hidden from assistive technology is hidden from
   this list too. */
function _ovrFocusables(root){
  if(!root) return [];
  const sel = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]';
  return [...root.querySelectorAll(sel)].filter(el=>{
    if(el.getAttribute('tabindex')==='-1') return false;
    if(el.closest('[aria-hidden="true"]')) return false;
    if(el.hidden) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 || r.height > 0;
  });
}

/* WHERE A KEYBOARD USER WAS BEFORE THE MODAL OPENED.

   Nothing moved focus into an overlay when it opened, and nothing put it back
   when it closed. There is a Tab trap, but a trap only helps once focus is
   ALREADY inside - before that a keyboard user tabs through the page behind
   the modal, filling in a form they cannot see. And closing dropped them
   wherever the app happened to focus next, which measured as the chat box: not
   an error, just no way back to what they were doing.

   Handled centrally rather than in each of the dozens of functions that write
   into #ovr, because the one that gets forgotten is the one that matters. */
let _ovrReturnFocus = null;
/* A DIALOG A SCREEN READER CAN TELL IS A DIALOG.

   Focus moved in, and Tab was kept inside - but most of what opens here was
   plain markup with no role, so a screen reader announced a button called
   "Close" and nothing to say a dialog had opened or what it was about. That
   included the one that asks before AMV acts on somebody's connected account.
   Given here, centrally, for the same reason focus is: the one that gets
   forgotten is the one that matters. A dialog that already says what it is
   (an alertdialog for a destructive confirm) is left alone. */
let _ovrDlgSeq = 0;
function _ovrDialogRole(ovr){
  try{
    /* A dialog that already says what it is keeps its role; it is only named
       here if it has no name (the command palette had the role and nothing to
       call it). */
    const have = ovr.querySelector('[role=dialog],[role=alertdialog]');
    const top = ovr.firstElementChild; if(!top) return;
    /* WHICH ELEMENT IS THE DIALOG. It used to fall back to the top element's
       FIRST CHILD - which, for a panel written straight into #ovr, is its
       title: "My live sites" was the dialog and the panel around it was not,
       so the name was empty and the controls sat outside it (OPS-010). The
       panel is a known panel class; failing that, the one child of a
       full-screen backdrop; failing that, the top element itself. */
    const backdrop = (el) => { try{ const cs = getComputedStyle(el); return (cs.position === 'fixed' || cs.position === 'absolute') && el.offsetWidth >= innerWidth * 0.9 && el.offsetHeight >= innerHeight * 0.9; }catch(e){ return false; } };
    const box = have || top.querySelector('.ob, .modal, .cmdk, [class*="-modal"], [class*="-box"], [class*="sheet"]')
      || (backdrop(top) && top.children.length === 1 ? top.firstElementChild : top);
    if(!have){ box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); }
    if(box.getAttribute('aria-label') || box.getAttribute('aria-labelledby')) return;
    /* A real heading first; then something styled as a title; then the first
       short line set in bold, which is how a dozen of these title themselves.
       One selector list would take whichever came first on the page. */
    let h = box.querySelector('h1, h2, h3') || box.querySelector('[class*="title"], [class$="-t"], [class$="-h"]');
    if(!h || !(h.textContent || '').trim()){
      h = null;
      for(const el of box.querySelectorAll('div, p, span, strong, b, label')){
        const t = (el.textContent || '').trim();
        if(!t || t.length > 80 || el.children.length > 1) continue;
        if(+getComputedStyle(el).fontWeight >= 600){ h = el; break; }
      }
    }
    if(h && (h.textContent || '').trim()){
      if(!h.id) h.id = 'ovr-dlg-t' + (++_ovrDlgSeq);
      box.setAttribute('aria-labelledby', h.id);
      return;
    }
    /* No title at all - the command palette is a search box and nothing else.
       Its field says what it is for, so the dialog says the same. */
    const f = box.querySelector('input, textarea');
    const fl = f && (f.getAttribute('aria-label') || f.getAttribute('placeholder'));
    if(fl) box.setAttribute('aria-label', fl);
  }catch(e){}
}
function _initOverlayFocus(){
  try{
    const ovr=$('ovr'); if(!ovr || typeof MutationObserver==='undefined') return;
    /* The field that had focus in the window. While it is still there, a change
       inside the window is not a lost focus: Chrome reports no focus at all for
       a moment as a time field takes its value, and this used to send the
       person to the X mid-time (queue item 26). */
    let last=null; ovr.addEventListener('focusin',e=>{ last=e.target; });
    new MutationObserver(()=>{
      if(!ovr.children.length) return;
      _ovrDialogRole(ovr);
      if(ovr.contains(document.activeElement) || (last && last.isConnected && ovr.contains(last))) return;   // it already has focus
      const cur=document.activeElement;
      if(!_ovrReturnFocus && cur && cur!==document.body) _ovrReturnFocus=cur;
      const f=_ovrFocusables(ovr)[0];
      if(f){ try{ f.focus(); }catch(e){} }
    }).observe(ovr,{childList:true,subtree:true});

  }catch(e){}
}

/* THE CURSOR STAYS WHERE THE PERSON PUT IT (Dec 23). A window puts the cursor in its first field a
   moment after it opens. On a busy phone that moment can come late - after somebody has pressed
   into another field and begun to type, and the rest of their words went into the first one: a
   letter's text ended up in its title. So a field of the same window that already has the cursor
   keeps it. `find` is asked when the moment comes. */
/* A button pressed while its box is empty. Five of them only put the caret in the box, where it already stood, so
   nothing happened and nothing was said. The box is marked until something is typed, and the reason is in words. */
function _needWords(el){
  if(!el) return;
  el.setAttribute('aria-invalid','true'); el.classList.add('need'); el.focus();
  el.addEventListener('input',()=>{ el.removeAttribute('aria-invalid'); el.classList.remove('need'); },{ once:true });
  toast('This box is empty. Write something in it first.','info',4000);
}
function _focusSoon(find, ms){
  setTimeout(()=>{
    const el=find(), cur=document.activeElement; if(!el||el===cur) return;
    const box=el.closest('#ovr,[role="dialog"]');
    if(cur&&box&&box.contains(cur)&&(cur.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(cur.tagName))) return;
    el.focus();
  }, ms==null?30:ms);
}

/* Set while "Sign in to continue" is the question on screen - see
   _askToSignInAgain. The PERSON closing that question without signing in is
   an answer; code closing it on the way to something else is not. So this is
   read by the two things a person closes it with - its X and Escape - through
   _dismissOvr, and never by closeOvr, which everything calls. */
var _sessionEndedAsk = false;
function _dismissOvr(){
  const ended = _sessionEndedAsk && !!document.getElementById('auth-bg');
  /* A step of connecting what a job needs, put aside by the person on Crew itself: they went
     nowhere, so there is nothing to come back to and the job does not open itself again (Dec 23). */
  if(S.tab==='crew' && document.querySelector('#ovr .cwc')) _cwResumeJob('');
  if($('cv-bg') && window._cvShut){ window._cvShut(); return; }   /* Crew's conversation: AMV stops answering, and it waits */
  closeOvr();
  if(ended) setTimeout(()=>{ try{ _sessionEndedSettle(); }catch(e){ try{ console.error('AMV: could not settle an ended sign-in', e); }catch(_){} } }, 0);
}
function closeOvr() {
  try{ if(typeof _AUTO!=='undefined' && _AUTO.running && typeof stopAutonomous==='function') stopAutonomous(); }catch(e){}
  const r=$('ovr'); if(r){ r.classList.remove('on'); r.innerHTML=''; }
  /* Put them back. Deferred by a tick because closing often triggers a render
     that focuses something of its own, and the last write wins. */
  const back=_ovrReturnFocus; _ovrReturnFocus=null; if(!back) return;
  /* On a busy machine a press gets in before that tick, and the box they pressed is then theirs. One
     the page itself goes to on closing (chat's) is not. */
  let went=false; const press=()=>{ went=true; }; document.addEventListener('pointerdown',press,true);
  setTimeout(()=>{
    document.removeEventListener('pointerdown',press,true);
    /* Another window took its place: the keyboard is in that one, and goes back when it closes. */
    if(r && r.firstElementChild){ _ovrReturnFocus=_ovrReturnFocus||back; return; }
    if(went && document.activeElement!==document.body) return;
    /* The list behind it was drawn again meanwhile: the button that does the same thing. */
    const a=back.isConnected?'':back.getAttribute('data-dact'), g=a&&back.getAttribute('data-darg');
    const to=back.isConnected?back:a&&[...document.querySelectorAll('[data-dact]')].find(e=>e.getAttribute('data-dact')===a&&e.getAttribute('data-darg')===g);
    if(to) to.focus();
  },0);
}

/* CONFIRM SOMETHING DESTRUCTIVE, IN AMV'S OWN LANGUAGE.

   Three places asked for this - erasing this device's data, removing a link,
   signing out everywhere - each guarded by `typeof confirmModal === 'function'`
   with a native window.confirm() underneath. The guard was permanently false,
   because confirmModal was never written. So the fallback was not a fallback:
   it was the only path, and three destructive actions were confirmed in the
   browser's grey box while the rest of the product has a modal of its own.

   Nothing was broken - a native confirm does confirm - so this is not a bug
   fix. It is the difference between a product and a page: these are exactly the
   moments somebody should be able to read what is about to happen, and the
   native dialog cannot show a second line, cannot be styled, cannot be
   dismissed with the backdrop, and looks like the browser rather than like AMV.

   Same overlay, same classes, same focus handling as every other modal here.
   The destructive button is `bd2`, which is what the account-deletion dialog
   uses, so the colour means the same thing everywhere.

   THE FALLBACK STAYS AT EACH CALL SITE. If the overlay is missing - an embedded
   context, a partial render - this returns false rather than throwing, and the
   caller's window.confirm still runs. A confirmation that silently does not
   happen is worse than an ugly one. */
function _confirmRender(title, body, opts){
  const o = opts || {};
  const ovr = $('ovr');
  if(!ovr) return null;
  ovr.innerHTML =
    '<div class="ov" id="cfm-bg"><div class="ob" role="alertdialog" aria-modal="true" aria-labelledby="cfm-t">'+
      '<button class="oc" id="cfm-x" aria-label="Close">&#215;</button>'+
      '<h2 id="cfm-t">'+escH(title||'Are you sure?')+'</h2>'+
      (body ? '<p class="ob-sub">'+escH(body)+'</p>' : '')+
      '<div style="display:flex;gap:9px;margin-top:14px">'+
        '<button class="btn bs" id="cfm-no" style="flex:1">'+escH(o.cancel||'Cancel')+'</button>'+
        '<button class="btn '+(o.safe ? 'bp' : 'bd2')+'" id="cfm-yes" style="flex:1">'+escH(o.confirm||'Continue')+'</button>'+
      '</div>'+
    '</div></div>';
  ovr.classList.add('on');
  return ovr;
}

/* THE SAME DIALOG, AWAITED.

   Half the destructive actions in AMV live inside `async` click handlers and
   read as `if (!confirmed) return;`. Rewriting each into a callback would move
   a screenful of logic into a closure at every site, so the dialog is offered
   in both shapes off one renderer - one markup, one set of ids, no chance of
   the two drifting into different-looking questions.

   WHY THE OVERLAY IS WATCHED RATHER THAN THE BUTTONS. Cancel, the backdrop and
   the close button all resolve here directly. Escape does not: it is handled by
   the global key listener, which takes the overlay down knowing nothing about
   this promise - so a promise that trusted only its own buttons would never
   settle, and the handler awaiting it would hang forever holding a disabled
   button. Watching for the dialog leaving covers every route out, including any
   added later. A yes settles synchronously in its own handler, before the
   observer's microtask can run, so pressing Continue cannot be read as a
   cancel.

   No overlay to draw into: ask in the browser's dialog, and if there is not one
   of those either, refuse and say so. Never proceed unasked.                   */
function _askDestructive(title, body, confirmLabel, opts){
  const o = Object.assign({}, opts || {}, confirmLabel ? { confirm: confirmLabel } : {});
  return new Promise(resolve => {
    let settled = false, obs = null;
    const done = v => {
      if(settled) return; settled = true;
      try{ if(obs) obs.disconnect(); }catch(e){}
      resolve(v);
    };
    const ovr = _confirmRender(title, body, o);
    if(!ovr){
      if(typeof confirm === 'function'){
        try{ return done(!!confirm(title + (body ? '\n\n' + body : ''))); }catch(e){}
      }
      try{ toast('AMV could not show a confirmation for that, so nothing was changed. Reload the page and try again.','error',6500); }catch(e){}
      return done(false);
    }
    const no = () => { closeOvr(); done(false); };
    onBackdrop($('cfm-bg'), no);
    on($('cfm-no'), 'click', no);
    on($('cfm-x'), 'click', no);
    on($('cfm-yes'), 'click', () => { closeOvr(); done(true); });
    /* A DOUBLE CLICK IS NOT A YES (Build 26 audit A206). The second half of a
       double click on the button that opened this lands wherever the pointer
       is, and when the dialog draws Continue there, that was a yes nobody
       gave. For its first 400ms Continue takes no pointer events, so that
       click falls through to the panel and does nothing; a person moving to
       it takes longer than that. Cancel has the keyboard focus, so a held
       Enter cancels. */
    try{ const y=$('cfm-yes'); y.classList.add('cfm-arming'); setTimeout(()=>{ try{ y.classList.remove('cfm-arming'); }catch(e){} }, 400); }catch(e){}
    try{
      obs = new MutationObserver(() => { if(!document.getElementById('cfm-yes')) done(false); });
      obs.observe(ovr, { childList:true, subtree:true, attributes:true, attributeFilter:['class'] });
    }catch(e){}
    /* Cancel is focused, not Continue. Somebody who arrives here and presses
       Enter out of habit should not have destroyed anything. */
    setTimeout(() => { try{ const n=$('cfm-no'); if(n) n.focus(); }catch(e){} }, 0);
  });
}

function confirmModal(title, body, onConfirm, opts){
  if(!$('ovr')) return false;
  _askDestructive(title, body, null, opts).then(yes => {
    if(!yes) return;
    /* After the overlay is down, so a handler that opens its own modal is not
       fighting the one being closed. */
    setTimeout(() => { try{ if(typeof onConfirm==='function') onConfirm(); }catch(e){} }, 0);
  });
  return true;
}
try{ window.confirmModal = confirmModal; }catch(e){}
try{ window._askDestructive = _askDestructive; }catch(e){}

/* ASK - AND IF ASKING IS IMPOSSIBLE, DO NOT DO IT.

   Every destructive action here was guarded by one of two shapes:

       if(typeof confirm !== 'function' || confirm(msg)) go();
       if(typeof confirm === 'function' && !confirm(msg)) return;

   Both PROCEED when `confirm` is unavailable. Read them again: the first runs
   `go()` on a page with no confirm, and the second falls through to the action.
   So the guard written to make somebody think twice was, in exactly the
   conditions it was written for, the thing that skipped asking - leaving a
   team, revoking an API key, disconnecting a bank account, signing every device
   out, all one tap and no question.

   It is not a hypothetical shape either: a page inside a sandboxed frame gets a
   window.confirm that returns false without drawing anything, and an embedded
   or partially-rendered context may not have the overlay to draw AMV's own
   dialog into. Those are the cases the guard existed for, and they were the
   cases it failed in.

   The order here is AMV's dialog, then the browser's, then refuse. A
   destructive action that cannot be confirmed does not happen, and the person
   is told why rather than left wondering whether their tap registered.

   Returns whether it managed to ask. `onConfirm` runs only on a real yes.     */
function confirmDestructive(title, body, onConfirm, opts){
  const run = () => { try{ if(typeof onConfirm === 'function') onConfirm(); }catch(e){} };
  try{ if(confirmModal(title, body, run, opts)) return true; }catch(e){}
  if(typeof confirm === 'function'){
    try{ if(confirm(title + (body ? '\n\n' + body : ''))) run(); return true; }catch(e){}
  }
  try{ toast('AMV could not show a confirmation for that, so nothing was changed. Reload the page and try again.','error',6500); }catch(e){}
  return false;
}
try{ window.confirmDestructive = confirmDestructive; }catch(e){}

/* Reusable polished empty state: icon + title + subtitle + optional action.
   emptyState({icon,title,sub,btn:{label,act,arg}}) -> HTML string */
function emptyState(o){
  o=o||{};
  const btn = o.btn ? '<button class="btn bp es-btn" data-dact="'+(o.btn.act||'')+'" data-darg="'+(o.btn.arg||'')+'">'+escH(o.btn.label||'Get started')+'</button>' : '';
  /* A drawing in the line style of the rest, or none: never an emoji (Dec 22). */
  return '<div class="empty-state es-aura">'+
    (o.svg ? '<div class="es-icon es-icon-svg"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+o.svg+'</svg></div>' : '')+
    '<div class="es-title">'+escH(o.title||'Nothing here yet')+'</div>'+
    (o.sub?'<div class="es-sub">'+escH(o.sub)+'</div>':'')+
    btn+
  '</div>';
}

/* Empty-state CTA helpers - guide a new user to their first action. */
function _focusMemInput(){ const i=$('mem-inp'); if(i){ i.focus(); i.scrollIntoView({behavior:'smooth',block:'center'}); } }
window._focusMemInput=_focusMemInput;
function _newPromptCTA(){ try{ createPromptModal(); }catch(e){} }
window._newPromptCTA=_newPromptCTA;

/* ============================================================
   ACCESSIBILITY - ARIA labels, roles, and full keyboard navigation.
   Runs after render so it covers dynamically-created controls too.
   Enterprise buyers audit this; it also helps every keyboard user.
   ============================================================ */
const _TAB_LABELS={dashboard:'Dashboard',chat:'Chat',workspaces:'Projects',memory:'Memory',team:'Team',usage:'Usage',billing:'Billing',plans:'Plans',upgrade:'Upgrade',settings:'Settings',help:'Help Center',apps:'Connections',tasks:'Tasks',integrations:'Connections',crew:'Crew',build:'Build',script:'Coding',dev:'Coding',lab:'Coding',studio:'Studio',handoff:'Handoff',handoffs:'My handoffs',market:'Marketplace'};
function _initA11y(){
  try{
    // landmark roles
    const sb=$('sb'); if(sb){ sb.setAttribute('role','navigation'); sb.setAttribute('aria-label','Main navigation'); }
    const main=$('vc'); if(main){ main.setAttribute('role','main'); }
    const app=$('app'); if(app) app.setAttribute('role','application');
    // label every icon-only button from its title / data-tab / id
    document.querySelectorAll('button:not([aria-label])').forEach(b=>{
      const hasText=(b.textContent||'').trim().length>0 && !b.querySelector('svg,img') || (b.textContent||'').trim().length>2;
      let label=b.getAttribute('title')||'';
      if(!label && b.dataset.tab) label=_TAB_LABELS[b.dataset.tab]||b.dataset.tab;
      if(!label && b.dataset.dact) label=b.dataset.dact.replace(/([A-Z])/g,' $1');
      if(!label && b.id) label=b.id.replace(/[-_]/g,' ');
      if(label && !hasText) b.setAttribute('aria-label',label.trim());
    });
    // nav buttons: mark current
    document.querySelectorAll('.snb').forEach(b=>{
      /* Build opens and closes the two under it: a disclosure, not a place. */
      if(b.hasAttribute('aria-expanded')) return;
      b.setAttribute('role','tab');
      b.setAttribute('aria-selected', b.classList.contains('on')?'true':'false');
      if(!b.getAttribute('aria-label')&&b.dataset.tab) b.setAttribute('aria-label',_TAB_LABELS[b.dataset.tab]||b.dataset.tab);
    });
    /* Inputs WITHOUT labels get a name from their placeholder - and only
       those (Build 21 audit AMV21-26). This ran on every field, and an
       aria-label outranks a <label>, so a field with a visible label was
       announced by its placeholder ("teammate@email.com - or type: crew")
       instead of "Hand off to". */
    document.querySelectorAll('input:not([aria-label]):not([aria-labelledby]),textarea:not([aria-label]):not([aria-labelledby])').forEach(i=>{
      if(i.labels && i.labels.length) return;
      const ph=i.getAttribute('placeholder'); if(ph) i.setAttribute('aria-label',ph);
    });
    // overlay, when populated, is a dialog
    const ovr=$('ovr');
    if(ovr && ovr.children.length){ ovr.setAttribute('role','dialog'); ovr.setAttribute('aria-modal','true'); }
  }catch(e){}
}
/* Focus trap + Escape handling for modals, and arrow-key nav for the sidebar. */
function _initKeyboardNav(){
  try{
    document.addEventListener('keydown',(e)=>{
      // Escape closes any open overlay
      if(e.key==='Escape'){
        const ovr=$('ovr');
        /* A DIALOG MAY REFUSE ESCAPE, AND ONE OF THEM HAS TO.

           This closed anything sitting in #ovr, which is right for every
           dialog that can be reopened. The new-API-key sheet cannot: the key
           exists in the browser for that one moment, the server keeps only a
           hash, and its own comment claimed it "does not close by accident"
           while a stray Escape closed it. Measured before this: pressing
           Escape removed the only copy.

           Opt-in by marker rather than by naming that sheet here, so the next
           show-once secret is covered by adding the attribute and not by
           remembering this line exists. The dialog still closes - through the
           button that says what closing means. */
        if(ovr && ovr.children.length && ovr.querySelector('[data-keep-open]')){ e.preventDefault(); return; }
        if(ovr && ovr.children.length){ _dismissOvr(); e.preventDefault(); return; }
        const pop=document.querySelector('.menu.on,.ctx-menu'); if(pop){ pop.classList.remove('on'); }
      }
      // Cmd/Ctrl+K opens the command palette
      if((e.metaKey||e.ctrlKey)&&e.key==='k'){ e.preventDefault(); try{ openCommandPalette(); }catch(err){} }
      // Arrow up/down to move through sidebar nav when focus is in the sidebar
      const inNav=document.activeElement&&document.activeElement.classList&&document.activeElement.classList.contains('snb');
      if(inNav && (e.key==='ArrowDown'||e.key==='ArrowUp')){
        e.preventDefault();
        const btns=[...document.querySelectorAll('.snb')];
        const i=btns.indexOf(document.activeElement);
        const next=e.key==='ArrowDown'?Math.min(btns.length-1,i+1):Math.max(0,i-1);
        btns[next] && btns[next].focus();
      }
    });
    // focus trap inside an open overlay
    document.addEventListener('keydown',(e)=>{
      if(e.key!=='Tab') return;
      const ovr=$('ovr'); if(!ovr||!ovr.children.length) return;
      /* The same list the opener uses, so the trap and the entry point cannot
         disagree about what is reachable - and neither can land on a honeypot
         that exists to be invisible. */
      const f=_ovrFocusables(ovr);
      if(!f.length) return;
      const first=f[0], last=f[f.length-1];
      if(e.shiftKey && document.activeElement===first){ e.preventDefault(); last.focus(); }
      else if(!e.shiftKey && document.activeElement===last){ e.preventDefault(); first.focus(); }
    });
  }catch(e){}
}

/* Respect the user's reduced-motion preference in JS-driven effects too. */
const _reduceMotion = (()=>{ try{ return window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(e){ return false; } })();
function prefersReducedMotion(){ try{ return (loadStr('amv_reduce_motion')==='1') || (window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches); }catch(e){ return false; } }
// Apply the combined reduced-motion state (in-app toggle OR OS setting) as a
// class the CSS keys off, so the toggle genuinely reduces motion app-wide.
function _applyReduceMotion(){
  try{ document.documentElement.classList.toggle('reduce-motion', prefersReducedMotion()); }catch(e){}
}
try{ window._applyReduceMotion=_applyReduceMotion; }catch(e){}
try{ if(_reduceMotion) document.documentElement.classList.add('reduce-motion'); }catch(e){}
try{ const _mq=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)'); if(_mq&&_mq.addEventListener) _mq.addEventListener('change',e=>{ document.documentElement.classList.toggle('reduce-motion', e.matches); }); }catch(e){}

/* ============================================================
   TRUST / STATUS SURFACE (#17)
   A status indicator + panel that transparently shows service
   health, connection state, and security/privacy posture.
   ============================================================ */
let _statusState='ok'; // ok | degraded | off | offline
const _stTxt=s=>s==='ok'?'All systems operational':s==='degraded'?'Some services degraded':s==='off'?'AMV is not connected yet':'You\u2019re offline';
function _setStatusIndicator(state){
  _statusState=state;
  const dot=$('sb-status-dot'), txt=$('sb-status-txt'), btn=$('sb-status');
  if(dot) dot.className='sb-status-dot '+state;
  if(txt) txt.textContent = _stTxt(state);
  /* A line saying everything is fine, always, is a line nobody reads - so the
     day it says something is not, nobody reads that either. It appears only
     when there is something to say. */
  if(btn) btn.hidden = state==='ok';
}
// Lightweight, non-blocking health check. Backend reachability defines "ok".
async function _checkStatus(){
  if(!navigator.onLine){ _setStatusIndicator('offline'); return {net:false}; }
  let backend='unknown';
  try{
    if(window.AMV_API && AMV_API.base){
      const ctrl=new AbortController(); const to=setTimeout(()=>ctrl.abort(),4000);
      /* /v1/health, which is the route the Worker actually serves. This asked
         for /health and got a 404 from every healthy deployment there has ever
         been, so `r.ok` was false, so the indicator whose entire job is to say
         whether the backend is fine sat permanently on "Some services
         degraded". Settings has always used the right path, which is why the
         two screens disagreed and nobody chased it. */
      const r=await fetch(AMV_API.base.replace(/\/$/,'')+'/v1/health',{signal:ctrl.signal}).catch(()=>null);
      clearTimeout(to);
      backend = (r && r.ok) ? 'ok' : (r ? 'degraded' : 'unreachable');
    }
  }catch(e){ backend='unreachable'; }
  /* A backend that cannot be reached at all used to map to "All systems
     operational" - only an answering-but-unhappy one counted as degraded. So
     the two states were the wrong way round: a Worker that was up and
     answering read as broken, and a Worker that was gone read as perfect.
     Direct mode, where no backend is CONFIGURED, is genuinely operational and
     is the 'unknown' case below. */
  /* NOT CONFIGURED AND NO ENGINE IS NOT "OPERATIONAL" (customer walk, Dec
     20): with no backend set up and no engine connected, chat answers "AMV
     isn't connected yet" - and this said all systems were operational. It
     asks the same question chat asks. */
  const state = (backend==='degraded' || backend==='unreachable') ? 'degraded' : (backend==='unknown' && !_aiBackendReady()) ? 'off' : 'ok';
  _setStatusIndicator(state);
  return { net:true, backend };
}
function openStatusPanel(){
  const r=$('ovr'); if(!r) return;
  if($('status-modal-bg')) return;
  const online=navigator.onLine;
  const svc=(label,ok,note)=>'<div class="st-svc"><span class="st-svc-dot '+(ok?'ok':'down')+'"></span>'+
    '<span class="st-svc-name">'+escH(label)+'</span>'+
    '<span class="st-svc-state">'+escH(note||(ok?'Operational':'Unavailable'))+'</span></div>';
  const trust=(svg,title,sub)=>'<div class="st-trust"><span class="st-trust-ic"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+svg+'</svg></span>'+
    '<div><div class="st-trust-t">'+escH(title)+'</div><div class="st-trust-s">'+escH(sub)+'</div></div></div>';
  r.insertAdjacentHTML('beforeend',
    '<div class="ov" id="status-modal-bg"><div class="status-modal">'+
      '<div class="st-head"><div class="st-head-l"><span class="sb-status-dot '+_statusState+'" style="width:11px;height:11px"></span>'+
        '<span id="st-head-txt">'+_stTxt(_statusState)+'</span></div>'+
        '<button class="art-x" id="st-x" aria-label="Close"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>'+
      '<div class="st-body">'+
        '<div class="st-sec-h">Services</div>'+
        '<div class="st-svcs" id="st-svcs">'+
          svc('AMV chat & agents', online, online?'Checking\u2026':'Offline')+
          /* Image generation was listed here as a service with its own status
             dot long after it was removed from the product. A status page
             reporting a feature that does not exist as "Operational" is the
             one page that must never do that. */
          svc('Your connection', online, online?'Connected':'Offline')+
        '</div>'+
        '<div class="st-sec-h">Your data & security</div>'+
        trust('<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>','Encrypted in transit','All traffic uses HTTPS/TLS. Your API keys stay server-side and are never exposed to the browser.')+
        trust('<path d="M12 2 4 5v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V5z"/>','Server-enforced limits','Usage limits, billing, and access are verified on the server - they can\u2019t be bypassed from the client.')+
        trust('<path d="M20 6 9 17l-5-5"/>','You control your data','Conversations are stored to your account. Analytics are opt-in and off unless you allow them.')+
        '<div class="st-foot"><button class="btn bp" id="st-recheck">Re-check status</button></div>'+
      '</div>'+
    '</div></div>');
  $('st-x')?.addEventListener('click',closeStatusPanel);
  onBackdrop($('status-modal-bg'),closeStatusPanel);
  $('st-recheck')?.addEventListener('click',async()=>{ await _refreshStatusPanel(); });
  _refreshStatusPanel();
}
async function _refreshStatusPanel(){
  const box=$('st-svcs'); if(!box) return;
  const res=await _checkStatus();
  const online=navigator.onLine;
  const backendOk = res.backend==='ok' || (res.backend==='unknown' && _aiBackendReady());
  const svc=(label,ok,note)=>'<div class="st-svc"><span class="st-svc-dot '+(ok?'ok':'down')+'"></span>'+
    '<span class="st-svc-name">'+escH(label)+'</span>'+
    '<span class="st-svc-state">'+escH(note)+'</span></div>';
  box.innerHTML=
    svc('AMV chat & agents', online&&backendOk, online?(backendOk?'Operational':_statusState==='off'?'Not connected':'Degraded'):'Offline')+
    svc('Your connection', online, online?'Connected':'Offline');
  const ht=$('st-head-txt'); if(ht) ht.textContent=_stTxt(_statusState);
  const hd=document.querySelector('#status-modal-bg .sb-status-dot'); if(hd) hd.className='sb-status-dot '+_statusState;
}
function closeStatusPanel(){ const el=$('status-modal-bg'); if(el) el.remove(); }
try{ window.openStatusPanel=openStatusPanel; }catch(e){}

/* THE PAGE-LEVEL STATUS BAR, AND THE TWO THINGS IT HAS TO SAY.

   One bar, because a person meets one page. The reasons are different in kind
   and must not be treated alike:

     - OFFLINE is transient. The connection is expected back, and coming back
       online is exactly the event that clears it.
     - A BACKEND THIS NETWORK REFUSES is not transient. A policy on the origin
       refuses every call AMV makes, so being online has nothing to do with it,
       and clearing this one on an `online` event would erase the only
       explanation the person has while nothing works.

   Sticky is therefore a property of the notice rather than of the bar, and
   `hide` honours it. Both share the markup, the styles and the dismiss
   control, so there is one component to get right rather than two that drift.

   The dismiss button matters more than it looks: this is a FIXED element, and
   a fixed element with no way to close it is one that can cover something on a
   small screen with no recourse. */
function _statusBar(){
  let bar=$('offline-bar');
  if(!bar){
    bar=document.createElement('div');
    bar.id='offline-bar'; bar.className='offline-bar';
    bar.setAttribute('role','status');
    bar.setAttribute('aria-live','polite');
    document.body.appendChild(bar);
  }
  return bar;
}
function _showStatusBar(msg, opts){
  const o = opts || {};
  try{
    const bar=_statusBar();
    /* A PASSING PROBLEM DOES NOT GET TO ERASE A STANDING ONE.

       Found by the suite for this, not by reading it back: going offline while
       a blocked-backend notice was up replaced the message AND cleared its
       sticky flag, so the next `online` event hid the whole thing. The person
       is left with everything failing and the one explanation they had gone -
       which is the exact failure this bar was added to end.

       Offline is real too, and it is the less useful of the two: the blocked
       notice already says nothing will work and why. So the standing notice
       holds the bar until it is dismissed. */
    if(!o.sticky && bar.dataset && bar.dataset.sticky) return;
    bar.innerHTML='';
    const m=document.createElement('span');
    m.className='offline-bar-msg';
    m.textContent='\u26A0 '+_sayT(msg);   // outside #app, so looked up here, as a notice is
    bar.appendChild(m);
    const x=document.createElement('button');
    x.type='button'; x.className='offline-bar-x';
    x.setAttribute('aria-label',_sayT('Dismiss this message'));
    x.textContent='\u2715';
    /* Dismissing clears the sticky flag too - the person has read it and said
       so, and a notice that comes straight back is not a dismiss. */
    x.addEventListener('click',()=>{ try{ delete bar.dataset.sticky; }catch(e){} bar.classList.remove('show'); });
    bar.appendChild(x);
    bar.classList.toggle('net-blocked', !!o.sticky);
    if(o.sticky) bar.dataset.sticky='1'; else { try{ delete bar.dataset.sticky; }catch(e){} }
    bar.classList.add('show');
  }catch(e){}
}
function _hideStatusBar(){
  try{
    const bar=$('offline-bar');
    if(!bar) return;
    if(bar.dataset && bar.dataset.sticky) return;   // not something being online fixes
    bar.classList.remove('show');
  }catch(e){}
}
/* AMV cannot reach its own server because something between the two refuses
   the connection. Said once, at page level, because the alternative is what
   was shipped: every feature failing in its own private way - a dead Load
   stats, a captcha that never appears, a sign-in that says nothing - and
   nowhere saying the one thing they have in common. */
function _netBlockedNotice(){
  _showStatusBar('This network\u2019s security policy is blocking AMV from reaching its own server, so signing in and anything that needs your account will not work here. '
    + 'A school or office filter is the usual cause. Try a different network, or a phone on mobile data, to confirm.', { sticky:true });
}
try{ window._netBlockedNotice=_netBlockedNotice; window._showStatusBar=_showStatusBar; window._hideStatusBar=_hideStatusBar; }catch(e){}
/* Global offline indicator - shows a banner when the connection drops. */
function _initOfflineWatch(){
  const show=()=>{
    try{ _setStatusIndicator('offline'); }catch(e){}
    _showStatusBar('You\u2019re offline. Changes are saved on this device and will sync when you\u2019re back online.');
  };
  const hide=()=>{ _hideStatusBar(); try{ _checkStatus(); }catch(e){} };
  try{
    window.addEventListener('offline',show);
    window.addEventListener('online',()=>{ hide(); try{ if(window.AMVSync&&AMVSync.enabled()) AMVSync.push(); }catch(e){} });
    if(navigator.onLine===false) show();
  }catch(e){}
}

/* PWA: a real manifest and a real service worker, both served as files.

   THIS NEVER WORKED, AND SAID SO IN ITS OWN COMMENT. The previous version built
   both out of Blobs, explaining that it was done that way "so the single-file
   app needs no extra files on the server". A service worker script cannot be a
   blob: URL - every browser refuses it outright:

       Failed to register a ServiceWorker: The URL protocol of the script
       ('blob:https://...') is not supported.

   and the registration ended in `.catch(()=>{})`, so the refusal was swallowed
   on every page load since the feature was written. A blob manifest is not
   installable either. So there was no offline support and no install prompt -
   `beforeinstallprompt` needs both halves and therefore never fired, which is
   why the install chip nobody ever saw was not obviously broken. The changelog
   advertised "Install AMV as an app on your phone or desktop (PWA)".

   The build emits `sw.js` and `manifest.webmanifest` beside index.html now,
   because that is the only shape a PWA can have.

   The service worker is deliberately NETWORK-FIRST for the page itself. A
   cache-first worker over a single-file app means every returning visitor runs
   the previous build - so the deploy that fixes a broken checkout does not
   reach the person hitting it - and a bad cache is the one bug that survives
   redeploying. Network first, cache as the fallback, gives real offline with
   none of that. */
function _initPWA(){
  try{
    const mLink=document.createElement('link');
    mLink.rel='manifest'; mLink.href='/manifest.webmanifest';
    document.head.appendChild(mLink);
    const aicon=document.createElement('link');
    aicon.rel='apple-touch-icon'; aicon.href='/icon-192.png';
    document.head.appendChild(aicon);

    if('serviceWorker' in navigator && (location.protocol==='https:' || location.hostname==='localhost')){
      /* A failure is REPORTED, not swallowed. Silence is what let a feature
         that could never work look like one that did. */
      navigator.serviceWorker.register('/sw.js').catch(e=>{
        try{ _logErr('serviceWorker.register', e); }catch(_){}
      });
    }

    window.addEventListener('beforeinstallprompt',(e)=>{ e.preventDefault(); window._amvInstallEvt=e; _showInstallHint(); });
    window.addEventListener('appinstalled',()=>{ window._amvInstallEvt=null; try{ toast('AMV installed - launch it from your home screen anytime','success'); }catch(_){} });
  }catch(e){ _logErr('initPWA',e); }
}
function _showInstallHint(){
  // subtle, one-time install chip (dismissible), never nags
  try{
    if(loadStr('amv_install_dismissed')==='1'||document.getElementById('amv-install-chip')) return;
    const chip=document.createElement('div'); chip.id='amv-install-chip'; chip.className='install-chip';
    chip.innerHTML='<span>Install AMV as an app</span><button id="ic-yes">Install</button><button id="ic-no" aria-label="dismiss">\u00d7</button>';
    document.body.appendChild(chip);
    setTimeout(()=>chip.classList.add('show'),50);
    on($('ic-yes'),'click',async()=>{ const ev=window._amvInstallEvt; if(ev){ ev.prompt(); try{ await ev.userChoice; }catch(_){} window._amvInstallEvt=null; } chip.remove(); });
    on($('ic-no'),'click',()=>{ saveStr('amv_install_dismissed','1'); chip.remove(); });
  }catch(e){}
}
try{ window._initPWA=_initPWA; }catch(e){}

/* Global error boundary - catches unexpected JS errors and unhandled promise
   rejections so a single failure never leaves the user with a frozen screen.
   It shows a brief, non-alarming recovery toast and keeps the app usable.
   (auditor #6 - graceful degradation) */
let _errBoundaryArmed=false, _lastErrToast=0;
function _initErrorBoundary(){
  if(_errBoundaryArmed) return; _errBoundaryArmed=true;
  const softNotify=(where)=>{
    const now=Date.now();
    if(now-_lastErrToast < 4000) return;   // don't spam on cascading errors
    _lastErrToast=now;
    try{ if(typeof toast==='function') toast('Something hiccuped, but your work is safe. If anything looks stuck, refresh the page.','info',5000); }catch(e){}
    try{ if(window.AEGIS&&AEGIS.log) AEGIS.log('uncaught',{where:String(where).slice(0,60)}); }catch(e){}
  };
  try{
    window.addEventListener('error',(ev)=>{
      // ignore benign resource load errors (images, etc.)
      if(ev && ev.target && (ev.target.tagName==='IMG'||ev.target.tagName==='SCRIPT'||ev.target.tagName==='LINK')) return;
      softNotify(ev && ev.message);
      try{ _errQueue('uncaught', (ev&&ev.filename)||'window', (ev&&ev.error)||{message:ev&&ev.message}); }catch(e){}
    }, true);
    window.addEventListener('unhandledrejection',(ev)=>{
      const msg = ev && ev.reason && (ev.reason.message || ev.reason);
      // session-expiry is already handled with its own UX; don't double-toast
      if(String(msg).indexOf(_SESSION_OVER)>=0) return;
      softNotify(msg);
      try{ _errQueue('rejection', 'promise', (ev&&ev.reason)||{message:String(msg)}); }catch(e){}
    });
  }catch(e){}
}

/* Observability for HANDLED errors. Use in catch blocks that matter (AI calls,
   data saves, backend ops, render paths) so a failure surfaces instead of
   vanishing - console in dev, plus the AEGIS ring buffer that feeds the admin
   error view. Trivial catches (localStorage setters, DOM cleanup, optional
   ops) intentionally stay silent to avoid noise. Never throws. */
/* ── Error reporting ────────────────────────────────────────────────────
   Errors used to land in a localStorage ring buffer and die there: a user hit
   a crash, saw a toast, and left. You never found out. Now they're batched and
   sent to the Worker, grouped by fingerprint.

   PRIVACY: we send the error, where it happened, and coarse environment.
   Never message contents, prompts, code, or the user's email (only a hash). */
/* A stable, non-reversible per-user id, so we can count how many people a bug
   affects without ever transmitting who they are. */
let _errUidCache = null;
function _errUid(){
  try{
    if(_errUidCache) return _errUidCache;
    const email = (typeof S!=='undefined' && S.user && S.user.email) ? S.user.email : '';
    if(!email) return '';
    // FNV-1a - deterministic, one-way for our purposes, no async needed.
    let h = 2166136261;
    const src = 'amv:' + email;
    for(let i=0;i<src.length;i++){ h ^= src.charCodeAt(i); h = Math.imul(h, 16777619); }
    _errUidCache = (h >>> 0).toString(16).padStart(8,'0');
    return _errUidCache;
  }catch(e){ return ''; }
}

const _ERR_QUEUE = [];
let _errFlushTimer = null;
let _errSentCount = 0;
const ERR_MAX_PER_SESSION = 25;      // never spam ourselves or the user's network
const ERR_BUILD = (typeof AMV_BUILD !== 'undefined') ? AMV_BUILD : '';

function _errQueue(kind, where, err, extra){
  try{
    if(_errSentCount >= ERR_MAX_PER_SESSION) return;
    const msg = (err && (err.message || String(err))) || 'unknown';
    if(!msg || msg === 'unknown') return;
    // Ignore noise we can't act on
    if(/ResizeObserver loop|Script error\.?$|Load failed|NetworkError|Failed to fetch/i.test(msg)) return;

    _ERR_QUEUE.push({
      kind: String(kind||'error'),
      msg: String(msg).slice(0,300),
      where: String(where||'').slice(0,120),
      stack: String((err && err.stack) || '').slice(0,1200),
      tab: String((typeof S!=='undefined' && S.tab) || ''),
      ua: String(navigator.userAgent||'').slice(0,120),
      ver: ERR_BUILD,
      // Hash the email BEFORE it leaves the browser. The server only ever needs
      // to count DISTINCT users, never to know who they are. Sending the raw
      // address would put it on the wire and into Worker logs.
      uid: _errUid()
    });
    if(_ERR_QUEUE.length >= 5) _errFlush();
    else if(!_errFlushTimer) _errFlushTimer = setTimeout(_errFlush, 8000);
  }catch(e){}
}

async function _errFlush(){
  clearTimeout(_errFlushTimer); _errFlushTimer = null;
  if(!_ERR_QUEUE.length) return;
  if(!(window.AMV_API && AMV_API.live)) { _ERR_QUEUE.length = 0; return; }   // nowhere to send
  const events = _ERR_QUEUE.splice(0, 20);
  _errSentCount += events.length;
  try{
    await fetchDeadline(AMV_API.base.replace(/\/$/,'') + '/errors', {
      method:'POST',
      headers:{ 'Content-Type':'application/json' },
      body: JSON.stringify({ events }),
      keepalive: true            // still sends if the tab is closing
    });
  }catch(e){ /* reporting must never throw */ }
}
try{
  window.addEventListener('pagehide', ()=>{ try{ _errFlush(); }catch(e){} });
}catch(e){}

function _logErr(where, err){
  try{
    const msg = (err && (err.message || String(err))) || 'unknown';
    if(typeof console!=='undefined' && console.warn) console.warn('[AMV] '+where+':', msg);
    if(window.AEGIS && AEGIS.log) AEGIS.log('error',{ where:String(where).slice(0,80), msg:String(msg).slice(0,200) });
    _errQueue('handled', where, err);
  }catch(e){}
}
try{ window._errQueue=_errQueue; window._errFlush=_errFlush; }catch(e){}
try{ window._logErr=_logErr; }catch(e){}

/* WHEN THE HEADER REFUSES SOMETHING, SAY SO.

   script-src no longer allows inline script: it names the three scripts AMV
   ships, by hash, and refuses everything else. That is the point - an injected
   script is not on the list and does not run.

   The failure mode of getting it wrong is the worst kind there is. A hash that
   no longer matches, or a third party that starts injecting an inline script
   of its own, does not throw and does not appear in any log; the browser
   declines quietly and a feature is simply absent. Payments, the bot check and
   sign-in with Google are all third-party scripts on this page.

   The browser will tell us, if anybody listens. `securitypolicyviolation`
   fires on every refusal with the directive and the blocked source, so a
   mistake in this header arrives as a reported error with a name on it rather
   than as a customer saying a button does nothing.

   Rate-limited to the first few, because a page that violates once usually
   violates in a loop and the sink is a shared resource. */
let _cspSeen = 0;
try{
  document.addEventListener('securitypolicyviolation', (e) => {
    try{
      if(_cspSeen >= 5) return;
      _cspSeen++;
      /* The blocked URI only - never e.sample, which is a slice of the source
         that was refused and can quote whatever was in scope. */
      _logErr('csp.' + String(e.violatedDirective || 'unknown').slice(0, 40),
              new Error(String(e.blockedURI || 'inline').slice(0, 120)));
      /* AND WHEN WHAT WAS REFUSED IS AMV'S OWN BACKEND, THAT IS NOT A LOG LINE.

         A console entry nobody reads was the entire visible consequence of a
         page that cannot reach its own server. Everything downstream then
         degraded as though the deployment were simply unconfigured - the
         captcha hid its empty box, and the sign-up came back "please complete
         the verification", blaming the person for their network.

         This is the one violation AMV can name exactly: the blocked address is
         the backend the build shipped, so the cause is not a mystery and not
         the visitor's fault. Recorded here so the surfaces that go quiet can
         say which of the two things happened. */
      var blocked = String(e.blockedURI || '');
      if(blocked && String(e.violatedDirective||'').indexOf('connect-src')===0){
        var ab=''; try{ ab = (typeof apiBase==='function') ? apiBase() : ''; }catch(_e){}
        if(ab && blocked.indexOf(ab)===0){
          _publicConfigFail = "this network's security policy blocked it";
          /* Page level, not just the sign-up form. If the origin is refused
             then chat, Crew, payments and sign-in are all refused with it, and
             each of those was failing in its own private way. */
          _netBlockedNotice();
        }
      }
    }catch(_){}
  });
}catch(e){}

/* Lightweight pagination for data-heavy lists. Renders items in pages and adds
   a "Show more" button so a user with hundreds of memories/images/etc. gets a
   fast, small DOM instead of thousands of nodes at once. State is kept per-key
   so each list remembers how much it's shown. */
const _PAGE = {};
function _paginate(key, total, pageSize){
  pageSize = pageSize || 30;
  if(_PAGE[key]===undefined) _PAGE[key]=pageSize;
  const shown = Math.min(_PAGE[key], total);
  return { shown, hasMore: shown < total, remaining: total - shown, pageSize };
}
function _pageMore(key, pageSize){ _PAGE[key] = (_PAGE[key]||30) + (pageSize||30); }
function _showMoreBtn(key, remaining){
  return '<button class="show-more-btn" data-pagemore="'+key+'">'+escH(T('Show more'))+' <span class="show-more-count">'+remaining.toLocaleString(_loc())+'</span></button>';
}
/* SHOW MORE ADDS (Dec 22). Four lists drew every row again on each press, the old
   ones with the new: three thousand rows in, a press took a second on a fast
   machine and longer on a phone, and the button just pressed was thrown away, which
   sent a keyboard back to the top of the page. The new rows go in after the last
   one; the button stays while there is `left`, and a keyboard moves on to the first
   new row. False when the last row is not the one the list now has there (`id`: a job
   switched on since moves to the front), and the caller draws the list afresh. `id`
   null is a list that cannot have changed. */
function _moreRows(list, id, btn, html, left){
  const last = list && list.lastElementChild, at = last && (last.matches('[data-darg]') ? last : last.querySelector('[data-darg]'));
  if(!list || !btn || (id !== null && (!at || at.dataset.darg !== String(id)))) return false;
  const from = list.children.length, held = document.activeElement === btn;
  list.insertAdjacentHTML('beforeend', html);
  if(held){ const k = list.children[from], b = k && (k.matches('button') ? k : k.querySelector('button,a[href]')); if(b) b.focus({ preventScroll:true }); }
  if(left > 0){ const n = btn.querySelector('.cj-n'); if(n) n.textContent = left.toLocaleString(_loc()); }
  else btn.parentElement.remove();
  return true;
}
try{ window._paginate=_paginate; window._pageMore=_pageMore; }catch(e){}


/* `figure`: { src, x, y } - a picture shown under the text, with a mark at
   x,y (fractions of its width and height). Used where the consent is about a
   PLACE: "click here" is only consent if somebody can see where here is. */
function _showModalAsync({title, body, okText='OK', cancelText, placeholder, defaultValue='', figure}){
  return new Promise(resolve=>{
    const r=$('ovr'); if(!r){ resolve(null); return; }
    r.innerHTML=
      '<div class="ov" id="modal-bg"><div class="ob" id="modal-box" style="max-width:520px;min-width:320px;cursor:auto;position:relative">'+
        '<button class="oc" id="modal-close" aria-label="Close" style="position:absolute;top:10px;inset-inline-end:10px">×</button>'+
        (title?'<h2 style="margin-bottom:10px">'+escH(title)+'</h2>':'')+
        '<div class="ob-sub" style="margin-bottom:16px;white-space:pre-wrap;line-height:1.5">'+escH(body)+'</div>'+
        (figure && /^data:image\//.test(String(figure.src||'')) && safeMediaSrc(figure.src)
          ? '<div class="modal-fig"><img src="'+escH(safeMediaSrc(figure.src))+'" alt="'+escH(T('Your screen'))+'">'+
            (Number.isFinite(figure.x) && Number.isFinite(figure.y)
              ? '<span class="modal-fig-mark" style="left:'+(Math.max(0,Math.min(1,figure.x))*100).toFixed(2)+'%;top:'+(Math.max(0,Math.min(1,figure.y))*100).toFixed(2)+'%"></span>' : '')+
            '</div>' : '')+
        (placeholder!==undefined?'<input id="modal-input" type="text" value="'+escH(defaultValue||'')+'" placeholder="'+escH(placeholder||'')+'" style="width:100%;margin-bottom:16px;padding:12px;border-radius:var(--r-lg);border:1px solid var(--bd);font-size:var(--t-base)">':'')+
        '<div style="display:flex;gap:10px;justify-content:flex-end">'+
          (cancelText?'<button class="btn bs" id="modal-cancel" style="padding:10px 16px;font-size:var(--t-base)">'+escH(cancelText)+'</button>':'')+
          '<button class="btn bp" id="modal-ok" style="padding:10px 16px;font-size:var(--t-base)">'+escH(okText)+'</button>'+ 
        '</div>'+ 
      '</div></div>';
    /* ESCAPE USED TO HANG THIS FOR EVER.

       Three routes out resolved - the close button, cancel, and the backdrop -
       and Escape did not. Escape is handled by the global keydown listener in
       _initKeyboardNav, which calls closeOvr() directly and knows nothing about
       this promise, so the dialog vanished from the screen and the awaiting
       caller was left holding a promise that would never settle. Measured: 1.2
       seconds after Escape, still pending, while the cancel button settled
       false immediately.

       Thirty-one call sites await this, and they are not small ones - cancelling
       a subscription, pausing the entire service for every user, disconnecting a
       mailbox, typing a six-digit code, and the approval
       gate that stands in front of a real action on somebody's connected
       account. Pressing Escape on any of them stopped the flow silently and
       left nothing on screen to say so, so the natural next move is to press the
       button again and wonder why nothing happens.

       So the overlay itself is watched, which covers every route out including
       any added later. Each resolve below happens synchronously before its
       closeOvr can deliver a mutation record, so a real answer always wins the
       race against the watcher - the same ordering _askDestructive depends on. */
    let settled = false, obs = null;
    const done = (v) => {
      if(settled) return; settled = true;
      try{ if(obs) obs.disconnect(); }catch(e){}
      resolve(v);
    };
    on($('modal-close'),'click',()=>{ closeOvr(); done(null); });
    if(cancelText) on($('modal-cancel'),'click',()=>{ closeOvr(); done(null); });
    on($('modal-ok'),'click',()=>{ const hasInput=!!$('modal-input'); const val=hasInput?$('modal-input').value:true; closeOvr(); done(val); });
    onBackdrop($('modal-bg'),()=>{ closeOvr(); done(null); });
    try{
      obs = new MutationObserver(()=>{ if(!document.getElementById('modal-ok')) done(null); });
      obs.observe(r, { childList:true, subtree:true, attributes:true, attributeFilter:['class'] });
    }catch(e){}
    /* ENTER SAVES (customer test 45, Dec 20): typing a name or a code and
       pressing Enter did nothing - in every one of the dialogs built here. */
    const input=$('modal-input'); if(input){ input.focus(); input.select(); on(input,'keydown',e=>{ if(e.key==='Enter'&&!e.isComposing){ e.preventDefault(); $('modal-ok').click(); } }); }
  });
}
async function showConfirmAsync(message){
  const result = await _showModalAsync({title:'Confirm', body:message, okText:'Confirm', cancelText:'Cancel'});
  return !!result;
}
async function showTextPromptAsync(message, defaultValue=''){
  return await _showModalAsync({title:'Input required', body:message, placeholder:'Enter text here', defaultValue, okText:'Save', cancelText:'Cancel'});
}
function showError(message){ toast(message,'error',5000); }


/* ── AMV WILL NOT TAKE YOUR PASSWORD ─────────────────────────────────────────

   The owner's ask was that a Crew job have a box where somebody "puts account
   details passwords etc so AMV can act". The box already existed - every job
   with an `asks` prompt writes what you type into the job's detail, and that
   detail is POSTed to the server, stored in KV against the job, and sent to
   the model on every single run for as long as the job is on.

   So the feature was already half built, in the worst possible direction:
   nothing stopped anybody pasting their bank password into it, and if they had,
   it would have been persisted server-side and shipped to a model provider
   every morning, forever, in plain text.

   The right version of what was asked for is not a nicer box. It is:

     - the account is CONNECTED (a real sign-in the person controls and can
       revoke), which AMV already does for Google and is the only safe shape;
     - or AMV does everything up to the credential and hands that one step
       back, which is worth almost as much and cannot leak anything.

   So this refuses. It runs before anything is sent anywhere, it never logs or
   transmits the text it matched, and it names what it saw so the person can
   remove that line rather than guessing which of six lines was the problem.

   It is deliberately conservative about what counts. "Reset my password on the
   supplier site" is an instruction and must go through; "password: hunter2" is
   a credential and must not. The difference is a separator and a value.        */

/* Luhn, so a sixteen digit order reference is not mistaken for a card. */
function _luhnOk(digits){
  let sum = 0, alt = false;
  for(let i = digits.length - 1; i >= 0; i--){
    let n = digits.charCodeAt(i) - 48;
    if(n < 0 || n > 9) return false;
    if(alt){ n *= 2; if(n > 9) n -= 9; }
    sum += n; alt = !alt;
  }
  return digits.length >= 13 && sum % 10 === 0;
}

const _SECRET_RULES = [
  ['a private key',        /-----BEGIN[ A-Z]*PRIVATE KEY-----/],
  ['an API key or token',  /\b(?:sk-[A-Za-z0-9_-]{16,}|sk_live_[A-Za-z0-9]{10,}|rk_live_[A-Za-z0-9]{10,}|ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35})\b/],
  ['an authorization header', /\bBearer\s+[A-Za-z0-9._-]{20,}/i],
  /* Label, separator, value. The separator is what makes it a credential being
     handed over rather than a sentence about one. */
  ['a password',           /\b(?:password|passwd|pass\s?word|passphrase|pwd)\b\s*(?:is|=|:)\s*\S/i],
  /* THE SAME THING WITHOUT THE SEPARATOR, which is how people actually type it.

     The rule above requires `is`, `=` or `:` after the label, on the reasoning
     that the separator is what marks a credential being handed over rather than
     a sentence about one. Sound, and far too narrow. Tested against what
     somebody would really put in the Crew requirements box, BOTH of these were
     allowed straight through and written to the server:

         "my LinkedIn login is adrian@x.com password Hunter2!"
         "Point72 portal user amaroto pass Tr@d3r2024"

     The second is the worse one: `pass` was not in the list at all. So the box
     promised "AMV does not store them" while storing them, and a standing job
     re-reads its instructions on every run - meaning a work password would sit
     in KV for as long as the job was on.

     Widened by requiring the VALUE to look like a credential rather than like
     the next word of a sentence: six or more characters containing a digit or a
     symbol. "reset my password today" and "boarding pass yesterday" do not
     match, because English words are letters. Real passwords almost always are
     not.

     False positives are the acceptable direction here. Being asked to rephrase
     costs somebody ten seconds; the other error puts a plaintext password to
     someone's employer in a database. */
  ['a password',           /\b(?:password|passwd|pass\s?word|passphrase|pwd|pass)\b\s+(?=\S*[0-9!@#$%^&*()_+=\[\]{}|<>?~\/\\-])(\S{6,})/i],
  /* The pairing, which is how a sign-in is usually written down: a name and
     then a password label, on one line, whatever punctuation is between them.
     Catches "user amaroto pass ..." and "login adrian@x.com / Hunter2". */
  ['a sign-in',            /\b(?:user(?:name)?|login|log\s?in|acct|account|email)\b[^\n]{0,60}?\b(?:pass(?:word|wd)?|pwd|pin)\b/i],
  /* The abbreviated form, which is how anybody writes a pair down in a hurry:
     "u: amaroto p: whatever". No credential-shaped value is required here,
     because the SHAPE is the giveaway - a one-letter label, a value, another
     one-letter label. Nothing in an ordinary sentence looks like that. */
  ['a sign-in',            /(?:^|[\s,;(])u(?:ser)?\s*[:=]\s*\S+\s*[,;|\/]?\s*p(?:ass|w|wd)?\s*[:=]\s*\S/i],
  /* An address followed by a slash or a pipe and a value. Writing
     "adrian@x.com / Hunter2!" is handing over a sign-in whatever words are
     around it, and there is no ordinary sentence that takes that shape. */
  ['a sign-in',            /\b[\w.+-]+@[\w-]+\.[A-Za-z]{2,}\s*[\/|]\s*\S{4,}/],
  ['a PIN or passcode',    /\b(?:pin|passcode|pass\s?code)\b\s*(?:is|=|:)\s*[0-9A-Za-z]/i],
  ['a one-time code',      /\b(?:otp|one[\s-]?time\s?(?:code|password)|2fa\s?code|verification\s?code|security\s?code|auth\s?code)\b\s*(?:is|=|:)\s*[0-9A-Za-z]/i],
  ['a card security code', /\b(?:cvv|cvc|cv2|card\s?(?:security|verification)\s?(?:code|value))\b\s*(?:is|=|:)\s*\d{3,4}/i],
  ['a secret or token',    /\b(?:api[\s_-]?key|secret[\s_-]?key|client[\s_-]?secret|access[\s_-]?token|refresh[\s_-]?token|auth[\s_-]?token|private[\s_-]?key)\b\s*(?:is|=|:)\s*\S{8,}/i],
  ['bank account details', /\b(?:sort[\s-]?code|routing[\s-]?number|iban|account[\s-]?number|acct[\s.-]?(?:no|number)|swift|bic)\b\s*(?:is|=|:)\s*[0-9A-Z]/i],
  ['a national ID number', /\b(?:social[\s-]?security(?:\s?number)?|ssn|national[\s-]?insurance(?:\s?number)?|nino|tax[\s-]?id|tin)\b\s*(?:is|=|:)\s*[0-9A-Z]/i],
  ['a recovery phrase',    /\b(?:seed|recovery|mnemonic)\s?phrase\b\s*(?:is|=|:)?\s*(?:\b[a-z]{3,10}\b[\s,]+){11,}/i],
  ['a security answer',    /\b(?:mother'?s\s?maiden\s?name|security\s?(?:question|answer)|memorable\s?(?:word|information))\b\s*(?:is|=|:)\s*\S/i],
];

/* Returns a short list of WHAT was found, never the text that matched it.
   Nothing here may be logged, sent or shown back - naming the kind is enough
   for somebody to find their own line, and is all AMV should ever hold. */
function findSecrets(text){
  const t = String(text || '');
  if(!t) return [];
  const found = [];
  for(const [label, rx] of _SECRET_RULES){
    try{ if(rx.test(t) && found.indexOf(label) < 0) found.push(label); }catch(_e){}
  }
  /* Card numbers are structure rather than a label: 13 to 19 digits, spaced or
     dashed however somebody typed them, that satisfy Luhn. */
  try{
    const runs = t.match(/\b(?:\d[ -]?){12,22}\d\b/g) || [];
    for(const r of runs){
      const d = r.replace(/[^0-9]/g, '');
      if(d.length >= 13 && d.length <= 19 && _luhnOk(d)){
        if(found.indexOf('a card number') < 0) found.push('a card number');
        break;
      }
    }
  }catch(_e){}
  return found;
}

/* The refusal, said once and in one place so every surface says the same
   thing. Returns true when the text is safe to send. */
function refuseSecrets(text, whereFor){
  const found = findSecrets(text);
  if(!found.length) return true;
  let what = found.map(k => T(k)); try{ what = new Intl.ListFormat(_loc()).format(what); }catch(e){ what = what.join(', '); }
  try{
    /* Recorded as a COUNT and a KIND. Never the text, never a fragment of it. */
    if(typeof AEGIS !== 'undefined' && AEGIS.log)
      AEGIS.log('secret_refused', { kinds: found.length, where: String(whereFor || '').slice(0, 24) });
  }catch(_e){}
  /* WHICH SERVICE THEY WERE TRYING TO HAND OVER.

     Named only so the way out can be specific. A refusal that says "use
     Integrations" leaves somebody to work out which of forty rows they need;
     one that says "connect Gmail" is the same refusal with the next step
     already taken. Matched on the service word alone - never on anything
     next to it, because the whole point is that this text is not kept. */
  let service = '';
  try{
    const t = String(text||'').toLowerCase();
    const known = [['gmail','Gmail'],['google','Google'],['outlook','Microsoft 365'],
                   ['microsoft','Microsoft 365'],['slack','Slack'],['github','GitHub'],
                   ['linkedin','LinkedIn'],['dropbox','Dropbox'],['notion','Notion'],
                   ['calendar','Google Calendar'],['drive','Google Drive']];
    for(const [k,label] of known){ if(t.indexOf(k)>=0){ service = label; break; } }
  }catch(_e){}
  try{
    if(typeof _showModalAsync === 'function'){
      /* The primary button DOES the safe thing rather than describing it. The
         refusal is unchanged - nothing is saved either way - but the person
         who came here to get a job done leaves with it moving instead of with
         a paragraph telling them where to look. */
      _showModalAsync({ title:'AMV will not store that',
        okText: service ? _tf('Connect {0}', service) : 'Connect an account',
        cancelText:'Not now', body:
        _tf('That looks like it contains {0}. AMV does not keep passwords, card numbers or security codes. A job\u2019s instructions stay on the server and are read on every run, so anything written here would be stored with them.', what)+'\n\n'+
        T('Nothing was saved and nothing was sent.')+'\n\n'+
        T('Connect the account instead: a real sign-in that you control and can take back at any time, and the password never reaches AMV. Where there is nothing to connect, describe the task without it - AMV does everything up to the sign-in and hands that one step to you.') })
        .then(go => { if(go && typeof _mcGoConnect === 'function') _mcGoConnect(); })
        .catch(() => {});
    } else if(typeof toast === 'function'){
      toast(_tf('AMV will not store {0}. Nothing was saved. Remove it and try again.', what), 'error', 9000);
    }
  }catch(_e){}
  return false;
}
try{ window.findSecrets = findSecrets; window.refuseSecrets = refuseSecrets; }catch(e){}
