/* ============================================================
   ACCOUNT ACTIVITY - the Security screen, reading something real.

   What was there before was a single hardcoded row: "This browser - Active
   now", with a green Active badge, wired to nothing. It could not have shown a
   second session, a sign-in from another country, or a run of failed password
   attempts, because it never asked. Someone whose password had leaked would
   have looked at that screen and been reassured by a picture.

   This reads the account's real event log from the server and shows it, with
   the one action that matters when something on it looks wrong: end every
   session on the account, right now.
   ============================================================ */

/* Every kind the server can record, in the user's language. An unknown kind is
   shown as itself rather than hidden - a log that quietly drops events it does
   not recognise is worse than one that shows a raw word. */
const ACT_LABEL = {
  signed_in:              ['Signed in', ''],
  sign_in_failed:         ['Failed sign-in attempt', 'warn'],
  signed_out:             ['Signed out of a device', ''],
  signed_out_everywhere:  ['Signed out of all devices', 'warn'],
  /* Toned: ending one of your sign-ins from another device is exactly what an
     intruder would do to keep a real owner out, so it is worth a second look. */
  session_ended:          ['A sign-in was ended from the device list', 'warn'],
  account_created:        ['Account created', ''],
  email_verified:         ['Email address confirmed', ''],
  password_changed:       ['Password changed', 'warn'],
  /* Toned, every one: adding a passkey or turning two-step off is exactly what
     somebody keeping a stolen account would do, and the owner looking at this
     screen after a scare needs those to stand out. */
  passkey_added:          ['A passkey was added', 'warn'],
  passkey_removed:        ['A passkey was removed', 'warn'],
  mfa_on:                 ['Two-step sign-in was turned on', ''],
  mfa_off:                ['Two-step sign-in was turned off', 'warn'],
  recovery_codes_new:     ['New recovery codes were made', 'warn'],
  /* Toned: a recovery code is how somebody gets in without the authenticator,
     and a reset somebody else made is a change the owner did not make. */
  recovery_code_used:     ['A recovery code was used to sign in', 'warn'],
  password_reset_admin:   ['AMV support reset your password', 'warn'],
  plan_changed:           ['Plan changed', ''],
  /* Toned, because on a compromised account this is how somebody quietly ends
     a subscription - and the person it belongs to finds out when their plan
     stops. The row says which way it went, below. */
  autorenew_changed:      ['Auto-renew changed', 'warn'],
  plan_cancelled:         ['Subscription cancelled', 'warn'],
  refund_auto:            ['Refunded', 'warn'],
  purchase:               ['AMV bought something for you', 'warn'],
  /* The rest of what the server actually records. These were absent, so they
     fell through to the raw-word fallback and rendered as ordinary, untoned
     rows - and they are precisely the events somebody checks this screen to
     find. If an account is taken over, the attacker connects a bank, mints a
     key to keep access after a password change, or attaches the account to a
     "family" they control. Each of those is marked. */
  finance_linked:         ['A bank account was linked', 'warn'],
  /* Toned, because a subscription is a live link to somebody's calendar: it
     reads where they are and who they are with, and an attacker adding one is
     surveillance that outlives the session. Removing one is not, so it is
     untoned - a row nobody needs to worry about should not look like one. */
  /* Toned, and of everything on this list it is the one most worth seeing. A
     trade spends real money and cannot be undone, so somebody scanning this
     screen after a scare needs it to stand out - and the row says which way
     and how much, below, because "a trade was placed" is half an answer. */
  trade_placed:           ['A trade was placed', 'warn'],
  calendar_subscribed:    ['A calendar was connected', 'warn'],
  calendar_unsubscribed:  ['A calendar was disconnected', ''],
  finance_unlinked:       ['A bank account was disconnected', 'warn'],
  api_key_created:        ['An API key was created', 'warn'],
  api_key_revoked:        ['An API key was revoked', ''],
  family_joined:          ['This account joined a family', 'warn'],
  family_left:            ['This account left a family', ''],
  family_member_left:     ['Someone left your family', ''],
  family_limits_changed:  ['Family spending limits changed', 'warn'],
  team_left:              ['Left a team', ''],
  /* Raising a spending limit is the quiet half of taking money out: the
     withdrawal is loud, the permission that allowed it is not. Marked. */
  spend_limits_changed:   ['Spending limits changed', 'warn'],
  /* AMV-024. The number that can text AMV as you IS a way in - somebody who
     takes an account and moves the phone to a handset they hold keeps a channel
     that survives a password change. It is warned for the same reason an API
     key being minted is. The event carries only the last four digits, so this
     row can say which number without putting one on a screen. */
  phone_changed:          ['The phone number for texting was changed', 'warn'],
};
/* How somebody got in, in the words the server records it by. */
const ACT_HOW = { Google:'Signed in with Google', 'company sign-in':'Signed in through your company', passkey:'Signed in with a passkey',
  'recovery code':'Signed in with a recovery code', 'authenticator app':'Signed in with a code from an authenticator app', code:'Signed in with a code AMV emailed' };
/* One sentence for each line, with what it is about in its own slot, so it can be said in
   any language. Glued together from pieces ("Plan changed" + " to " + plan) it could not. */
function _actLabel(ev){
  const m = ACT_LABEL[ev.kind], k = ev.kind;
  let text = m ? T(m[0]) : String(k || 'Activity').replace(/_/g, ' ');
  if(k === 'plan_changed' && ev.plan) text = _tf('Plan changed to {0}', PLANS[ev.plan] ? _planName(ev.plan) : ev.plan);
  /* "Auto-renew changed" is half an answer to "was that me?". Which way it
     went is the other half, and it is the half that says whether a plan is
     about to end. */
  if(k === 'autorenew_changed' && typeof ev.on === 'boolean') text = T(ev.on ? 'Auto-renew turned on' : 'Auto-renew turned off');
  if(k === 'signed_in'){ const h = ACT_HOW[ev.reason || ev.via || ev.with]; if(h) text = T(h); }
  if(k === 'sign_in_failed' && ev.reason) text = T(ev.reason === 'wrong password' ? 'Failed sign-in attempt: wrong password' : 'Failed sign-in attempt: a passkey was used out of order, so it may have been copied');
  if((k === 'passkey_added' || k === 'passkey_removed') && ev.name) text = _tf(k === 'passkey_added' ? 'A passkey was added: {0}' : 'A passkey was removed: {0}', ev.name);
  if(k === 'refund_auto' && ev.amount) text = _tf('Refunded {0}', _actMoney(ev.amount, ev.currency));
  if(k === 'calendar_subscribed' && ev.host) text = _tf('A calendar was connected: {0}', ev.host);
  if(k === 'recovery_code_used' && ev.count != null) text = _tf('A recovery code was used to sign in. Codes left: {0}.', ev.count);
  if(k === 'session_ended' && ev.from && ev.from !== 'a device') text = _tf('A sign-in was ended from the device list: {0}', _devSay(ev.from));
  if(k === 'purchase' && ev.store) text = ev.total ? _tf('AMV bought something for you: {0}, {1}', ev.store, _actMoney(ev.total, ev.currency)) : _tf('AMV bought something for you: {0}', ev.store);
  /* Which number, without putting one on a screen. Somebody reading this row is
     asking "was that me?", and the last four digits is the whole of what they
     need to answer it. */
  if(k === 'phone_changed' && ev.endsWith) text = _tf('The phone number for texting was changed. It now ends in {0}.', ev.endsWith);
  return { text, tone: m ? m[1] : '' };
}
function _actMoney(n, c){ try{ return new Intl.NumberFormat(_loc(), { style:'currency', currency:String(c || 'USD').toUpperCase() }).format(+n); }catch(e){ return n + ' ' + (c || ''); } }
/* "Chrome on Mac", as the server keeps it. */
function _devSay(d){ const m = /^(.+?) on (.+)$/.exec(String(d || '')); return m ? _tf('{0} on {1}', m[1], m[2]) : String(d || ''); }
function _actWhen(ts){
  const diff = Date.now() - ts;
  if(diff < 60000) return T('Just now');
  return diff < 86400000 ? amvAgo(ts) : _dateIn(ts, {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
}
/* A country in the person's language. */
function _regionSay(c){ try{ return c ? new Intl.DisplayNames([_loc() || 'en'], { type:'region' }).of(String(c).toUpperCase()) : ''; }catch(e){ return c || ''; } }
/* The country the edge saw, as a flag and its name. Never invented: if the
   server did not record one, nothing is shown. */
function _actWhere(ev){
  const cc = String(ev.country || '').toUpperCase();
  if(!/^[A-Z]{2}$/.test(cc)) return '';
  let flag = '';
  try{ flag = String.fromCodePoint(...[...cc].map(c => 0x1F1E6 + c.charCodeAt(0) - 65)) + ' '; }catch(e){}
  return flag + _regionSay(cc);
}

function _renderActivityBlock(host){
  host.innerHTML = '<div class="act-load">Loading your account activity…</div>';
  if(!(window.AMV_API && AMV_API.live && AMV_API.hasSession)){
    host.innerHTML = '<div class="act-off">Account activity is recorded on the server. '+
      'Sign in to your AMV account to see where and when it has been used.</div>';
    return;
  }
  AMV_API.activity().then(d=>{
    if(!d || !d.ok){ host.innerHTML = '<div class="act-off">Your activity history is unavailable right now. Please try again shortly.</div>'; return; }
    _actPaint(host, d);
  }).catch(()=>{
    host.innerHTML = '<div class="act-off">Could not reach the server, so this list would be out of date. It will load when you are back online.</div>';
  });
}

function _actPaint(host, d){
  const evs = (d.events || []).slice(0, 40);
  const rows = evs.map(ev=>{
    const L = _actLabel(ev);
    const where = _actWhere(ev);
    const meta = [_devSay(ev.dev), where].filter(Boolean).join(' \u00b7 ');
    return '<div class="act-row'+(L.tone?' '+L.tone:'')+'">'+
      '<div class="act-main"><div class="act-what">'+escH(L.text)+'</div>'+
      (meta ? '<div class="act-meta">'+escH(meta)+'</div>' : '<div class="act-meta act-unknown">Device not recorded</div>')+
      '</div><div class="act-when"><time datetime="'+escH(new Date(ev.at).toISOString())+'">'+escH(_actWhen(ev.at))+'</time></div></div>';
  }).join('');

  const failed = evs.filter(e=>e.kind==='sign_in_failed').length;

  host.innerHTML =
    (failed >= 3 ? '<div class="act-alert" role="alert">'+escH(_tf('There are {0} failed sign-in attempts in this list. If none of them were you, change your password and sign out of all devices.', failed))+'</div>' : '')+
    (rows ? '<div class="act-rows">'+rows+'</div>'
          : '<div class="act-off">Nothing recorded yet. Sign-ins, password changes and plan changes will appear here.</div>')+
    '<div class="act-actions">'+
      '<button class="btn bd2" id="act-signout-all" type="button">Sign out everywhere</button>'+
      '<button class="btn bs" id="act-export" type="button">Download this log</button>'+
    '</div>'+
    '<div class="act-say" id="act-say" role="status" aria-live="polite"></div>'+
    '<div class="act-fine">'+escH(T('AMV records the kind of browser and the country, never your IP address or anything that identifies your device.'))+' '+escH(_tf('The last {0} events are kept for {1} days.', +d.kept||100, +d.retentionDays||400))+'</div>';

  on(document.getElementById('act-signout-all'),'click',()=>_actSignOutEverywhere());
  on(document.getElementById('act-export'),'click',()=>{
    /* The same records, as a file. No server round trip - this is exactly what
       was on screen, so it cannot disagree with it. */
    try{
      const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(),
        account: (S.user && S.user.email) || '', events: d.events || [] }, null, 2)],
        { type:'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'amv-account-activity.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href), 4000);
      const s = document.getElementById('act-say'); if(s) s.textContent = T('Downloaded.');
    }catch(e){
      const s = document.getElementById('act-say'); if(s) s.textContent = T('Your browser blocked the download.');
    }
  });
}

/* End every session on the account. Confirmed, because it signs the user out
   of their own phone too - and that IS the point, so the confirmation says so
   rather than being a reflex "are you sure". */
/* `sayId` names where to write progress. It defaults to this screen's own
   status line, and the Account pane passes its own - one implementation, two
   places that need it, rather than a second copy that drifts. (The Account
   pane's copy was the one that drifted: it wrote a localStorage timestamp and
   claimed every other session had ended.) */
function _actSignOutEverywhere(sayId){
  const go = async ()=>{
    const say = document.getElementById(sayId || 'act-say');
    if(say) say.textContent = 'Ending all sessions…';
    let ok = false;
    try{ ok = await AMV_API.logout(true); }catch(e){}
    if(ok === 'pending'){
      /* This browser is out; the others are not confirmed out. Said as that,
         and this device signs out - the person asked for it to. */
      try{ toast(T('Signed out here. AMV could not yet confirm your other devices are signed out - sign in and try again in a minute.'),'error',9000); }catch(e){}
      signOut();
      return;
    }
    if(!ok){
      if(say) say.textContent = 'Nothing was signed out - your other sessions are STILL SIGNED IN. Please try again.';
      try{ toast('Sign out everywhere failed - nothing was changed','error',5000); }catch(e){}
      return;
    }
    try{ toast('Signed out of all devices','success',3000); }catch(e){}
    _signoutPendingClear();
    signOut();
  };
  /* Same correction as the other two: the return value decides, and the
     fallback ASKS rather than doing it. Signing every device out without a
     confirmation is not a smaller action than the others - it is the one
     somebody reaches for while panicking, on a phone, with a thumb. */
  try{
    confirmDestructive('Sign out of all devices?',
      'Every device signed in to this account is signed out immediately, including this one and your phone. '+
      'Your data is untouched. Do this if you think someone else has access.',
      go, { confirm:'Sign out everywhere' });
    return;
  }catch(e){}
}
try{ window._renderActivityBlock = _renderActivityBlock; window._actSignOutEverywhere = _actSignOutEverywhere; }catch(e){}

/* OLD SESSIONS THAT A PASSWORD RESET COULD NOT END (Build 21 audit
   AMV21-14). The server answers a reset with `sessionsRevoked`; when it is
   false, devices that were signed in before may still be. Both reset paths
   used to show their own "Password updated" and move on. Now the fact is
   kept on this device (`amv_signout_pending`, for that address) and shown as
   a notice with a working Sign out everywhere until that succeeds - it
   survives navigation and reloads, because a toast is gone before somebody
   securing their account has read it. The hosted reset page hands it over
   with #signout-pending. */
const _SOP_KEY = 'amv_signout_pending';
function _signoutPendingSet(email){
  try{ localStorage.setItem(_SOP_KEY, JSON.stringify({ email: String(email||'').toLowerCase(), at: Date.now() })); }catch(e){}
  _signoutPendingShow();
}
function _signoutPendingClear(){
  try{ localStorage.removeItem(_SOP_KEY); }catch(e){}
  const n = document.getElementById('amv-sop'); if(n) n.remove();
}
function _signoutPendingFor(){
  let rec = null; try{ rec = JSON.parse(localStorage.getItem(_SOP_KEY) || 'null'); }catch(e){ rec = null; }
  if(!rec) return null;
  const me = (typeof S!=='undefined' && S && S.user && String(S.user.email||'').toLowerCase()) || '';
  if(!me) return null;
  /* Handed over from the hosted page, the address is not known: it belongs
     to whoever signs in next on this device. */
  if(!rec.email){ rec.email = me; try{ localStorage.setItem(_SOP_KEY, JSON.stringify(rec)); }catch(e){} }
  return rec.email === me ? rec : null;
}
function _signoutPendingShow(){
  const rec = _signoutPendingFor();
  const old = document.getElementById('amv-sop');
  if(!rec){ if(old) old.remove(); return; }
  if(old) return;
  const n = document.createElement('div');
  n.id = 'amv-sop'; n.className = 'amv-sop'; n.setAttribute('role','alert');
  n.innerHTML = '<div class="amv-sop-t"><b>'+escH(T('Your password was changed, but devices that were already signed in may still be signed in.'))+'</b> '
    + escH(T('AMV could not sign them out at the time. Sign out everywhere to end them - this device will be signed out too.'))+'</div>'
    + '<div class="amv-sop-a"><button type="button" class="btn bp" id="amv-sop-go">'+escH(T('Sign out everywhere'))+'</button>'
    + '<span id="amv-sop-say" class="amv-sop-say" aria-live="polite"></span></div>';
  document.body.appendChild(n);
  const go = document.getElementById('amv-sop-go');
  if(go) go.addEventListener('click', ()=>{
    if(!(window.AMV_API && AMV_API.live)){ const say = document.getElementById('amv-sop-say'); if(say) say.textContent = T('Not connected to the AMV backend just now, so nothing was signed out. Try again when you are back online.'); return; }
    _actSignOutEverywhere('amv-sop-say');
  });
}
try{ if(/^#signout-pending$/.test(location.hash||'')){ _signoutPendingSet(''); history.replaceState(null, '', location.pathname + location.search); } }catch(e){}
try{ setTimeout(_signoutPendingShow, 0); }catch(e){}
try{ window._signoutPendingSet = _signoutPendingSet; window._signoutPendingShow = _signoutPendingShow; }catch(e){}
