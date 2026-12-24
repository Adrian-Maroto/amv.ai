/* ============================================================
   CENTRALIZED STATE STORE
   One source of truth. All app state lives in `S`. Writing to a
   persisted key (see _PERSIST) automatically saves it; subscribers
   are notified on every change so views can react instead of state
   drifting across S / localStorage / the DOM.
     S.tab = 'chat'            -> updates + notifies 'tab' subscribers
     AMVState.subscribe('tab', fn)   -> run fn(newVal) on change
     AMVState.set('model','core')    -> same as S.model='core'
     AMVState.persistedKeys           -> which keys auto-save
   ============================================================ */
const _PERSIST = {            // key on S  ->  storage key
  user:'amv_user', mk:'amv_mk', rl:'amv_rl', sp:'amv_sp', se:'amv_se',
  model:'amv_model', memory:'amv_memory', workspaces:'amv_workspaces',
  prompts:'amv_prompts', settingsPane:null,
};
const _subs = {};   // key -> [fns]
const _AMVState = {
  subscribe(key, fn){ (_subs[key]||(_subs[key]=[])).push(fn); return ()=>{ _subs[key]=(_subs[key]||[]).filter(f=>f!==fn); }; },
  _notify(key, val){ (_subs[key]||[]).forEach(fn=>{ try{ fn(val); }catch(e){ console.warn('state subscriber error', key, e); } }); (_subs['*']||[]).forEach(fn=>{ try{ fn(key,val); }catch(e){} }); },
  set(key, val){ _raw[key]=val; _persist(key,val); this._notify(key,val); },
  get(key){ return _raw[key]; },
  get persistedKeys(){ return Object.keys(_PERSIST); },
};
let _persistOff = false;      // while a page is being emptied (_wipeAccountState)
function _persist(key, val){
  if(_persistOff || !(key in _PERSIST)) return;
  const sk=_PERSIST[key]; if(!sk) return;
  try{
    if(val===undefined||val===null){ /* keep */ }
    if(typeof val==='string') saveStr(sk, val);
    else store(sk, val);
  }catch(e){ console.warn('state persist failed', key, e); }
}
const _raw = {
  tab: 'chat',
  sbOpen: true,
  user: load('amv_user'),
  mk: loadStr('amv_mk'),
  rl: loadStr('amv_rl'),
  sp: loadStr('amv_sp'),
  se: loadStr('amv_se'),
  convs: [],
  cur: null,
  openTabs: [],
  model: loadStr('amv_model')||'auto',
  memory: load('amv_memory')||[],
  prompts: load('amv_prompts')||[],
  workspaces: load('amv_workspaces')||[],
  busy: false,
  att: null,
  streaming: false,
  starFilter: false,
  settingsPane: 'account',
};
/* Move the previously-unscoped keys into this account BEFORE anything reads
   them. Doing it only in loginUser() was wrong: a returning session is restored
   straight from storage above and never calls loginUser, so every existing user
   would have loaded to an empty profile, no custom instructions, and no
   scheduled jobs - the data still on disk under the old key and nothing looking
   there. It is idempotent, so running it here and at sign-in is safe. */
try{ if(_raw.user && _raw.user.email) _migrateScopedKeys(_raw.user.email); }catch(e){}

const S = new Proxy(_raw, {
  set(target, key, val){
    const prev=target[key];
    target[key]=val;
    _persist(key, val);
    _AMVState._notify(key, val);
    if(key==='busy' && prev!==val){ try{ _onBusyChange(!!val, !!prev); }catch(e){} }
    return true;
  },
  get(target, key){ return target[key]; },
});

/* ── Chat "working" presence + completion cue (modern-assistant style) ──
   A quiet bottom-right pill shows while AMV is working; a soft two-note
   chime plays when a longer/background reply finishes. Fully self-contained
   (Web Audio, no assets) and respectful - muteable, and silent on quick
   foreground replies so it never nags. */
let _busyStartedAt=0;
/* ONE ANSWER PER CHAT, ANY NUMBER OF CHATS (Nov 30, Build 20 audit A01/A02).

   A turn was one set of globals - the stream's controller, the Stop flag, the
   turn's id, and S.busy - so a second chat could not answer while the first
   did, and everything that ended a turn cleared all of it. Each chat's turn now
   has its own record here, keyed by the chat. Stop acts on the record of the
   chat on screen; a turn reads only its own record; and S.busy is no longer
   written by a turn - it is whether ANY chat is answering, recomputed from this
   map, which is what the working pill and the finished chime are about. A chat
   still answers one message at a time: sending in a chat that is answering is
   refused, sending in another one starts its own turn. */
const _TURNS = new Map();
function _turnKey(cid){ return cid || '_'; }
function _turnOf(cid){
  const k = _turnKey(cid);
  let t = _TURNS.get(k);
  if(!t){ t = { conv: k, stopped: false, ctrl: null, id: '' }; _TURNS.set(k, t); }
  return t;
}
function _turnsSync(){
  const any = _TURNS.size > 0;
  if(!!S.busy !== any){ S.busy = any; _favBusy(any); }
  try{ _syncSendButton(); }catch(e){}
}
/* THE TAB SAYS WHEN AMV IS WORKING (owner, Dec 8: "little logos when it
   works"). With an answer being written in any chat, the tab's icon is AMV's
   with a small accent dot in its corner, and back to the plain icon when
   every answer is done - so somebody in another tab can see it is still
   going, as the leading assistants' tabs show. The busy icon is drawn once
   from the real one (same origin, so the canvas can be read) and kept. If it
   cannot be drawn the plain icon simply stays: a missing dot is not worth
   an error on anybody's screen, and nothing else depends on it. */
let _favBusyURL = '';
function _favBusy(on){
  const l = document.getElementById('amv-favicon'); if(!l) return;
  if(!l.dataset.idle) l.dataset.idle = l.getAttribute('href') || '/icon-192.png';
  if(!on){ l.setAttribute('href', l.dataset.idle); return; }
  if(_favBusyURL){ l.setAttribute('href', _favBusyURL); return; }
  const img = new Image();
  img.onload = () => {
    try{
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0, 64, 64);
      let accent = '#4d7ef5';
      try{ accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || accent; }catch(e){}
      x.beginPath(); x.arc(50, 50, 13, 0, Math.PI * 2); x.fillStyle = '#fff'; x.fill();
      x.beginPath(); x.arc(50, 50, 9.5, 0, Math.PI * 2); x.fillStyle = accent; x.fill();
      _favBusyURL = c.toDataURL('image/png');
      if(S.busy) l.setAttribute('href', _favBusyURL);
    }catch(e){ console.warn('[AMV] the busy tab icon could not be drawn', e); }
  };
  img.src = l.dataset.idle;
}
function _turnBegin(cid){ const t = _turnOf(cid); _turnsSync(); return t; }
function _turnEnd(cid){
  const k = _turnKey(cid), t = _TURNS.get(k);
  _TURNS.delete(k); _turnsSync();
  /* What was written while it answered goes now, or is held (src/chat/waiting.js). */
  if(t){ const stopped = !!t.stopped, back = !!t.back; setTimeout(() => {
    if(typeof _waitEnded !== 'function' || _TURNS.has(k)) return;
    const c = (S.convs||[]).find(x => x && x.id === cid), m = c && c.msgs && c.msgs[c.msgs.length-1];
    /* `back`: refused for the allowance, so its message went back to what waits, and the last one in the chat is an older turn's. */
    _waitEnded('chat', cid, { stopped, failed: !back && !!(m && m._error) });
  }, 0); }
  /* A task's answer arriving is its second counted step (AMV21-56). */
  if(t){ const stopped = !!t.stopped; setTimeout(() => { try{ if(window._tkOnTurnEnd) window._tkOnTurnEnd(cid, stopped); }catch(e){ /* a count, never a reason to stop anything */ } }, 0); }
}
/* Every turn, stopped: signing out, or anything else that must leave nothing
   running. Each is named to the server like a Stop, then cut. */
function _turnsStopAll(){
  for(const t of _TURNS.values()){
    t.stopped = true;
    const ctrl = t.ctrl, id = t.id;
    if(ctrl){ try{ (typeof _stopTurnThenCut === 'function' ? _stopTurnThenCut : ((x, cut) => cut()))(id, () => { try{ ctrl.abort('user-stop'); }catch(e){} }); }catch(e){} }
  }
  _TURNS.clear(); _turnsSync();
}
/* Is an answer being written in the chat on screen? The Send button is a Stop
   button only there; in any other chat it is Send, and sends. */
function _busyHere(){ return _TURNS.has(_turnKey(S.cur)); }
function _syncSendButton(){
  const snd=document.getElementById('snd');
  if(!snd) return;
  /* Never disabled: while the answer runs here it is the Stop button, and a
     disabled Stop is a Stop nobody can press. */
  snd.disabled=false;
  if(_busyHere()){ snd.classList.add('stop'); snd.title=T('Stop generating'); snd.setAttribute('aria-label',T('Stop generating')); snd.innerHTML='<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>'; }
  else { snd.classList.remove('stop'); snd.title=T('Send'); snd.setAttribute('aria-label',T('Send message')); snd.innerHTML='<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>'; }
  _syncSendAfter();
}
/* While it answers, the round button is Stop. What is typed meanwhile gets a button of its own beside it. */
function _syncSendAfter(){
  const b=$('snd-q'), ta=$('mta');
  if(b) b.hidden=!(_busyHere() && ((ta && ta.value.trim()) || S.att));
}
function _onBusyChange(now, was){
  // swap the send button to a Stop control while generating
  try{ _syncSendButton(); }catch(e){}
  if(now && !was){ _busyStartedAt=Date.now(); _showWorkingPill(true); }
  else if(!now && was){
    const took=Date.now()-_busyStartedAt;
    _showWorkingPill(false);
    try{ _renderSbUsage(); }catch(e){}   // update the sidebar meter after each response
    // chime only if it took a moment OR the tab is in the background
    const backgrounded=(typeof document!=='undefined' && document.hidden);
    if(took>3500 || backgrounded) _playDoneChime();
  }
}
function _showWorkingPill(on){
  try{
    let el=document.getElementById('amv-working');
    if(on){
      if(!el){
        el=document.createElement('div'); el.id='amv-working';
        el.innerHTML='<span class="amv-working-dot"></span><span class="amv-working-tx">'+escH(T('AMV is working…'))+'</span>';
        document.body.appendChild(el);
        requestAnimationFrame(()=>el.classList.add('show'));
      }
    } else if(el){ el.classList.remove('show'); setTimeout(()=>{ try{el.remove();}catch(e){} },260); }
  }catch(e){}
}
let _audioCtx=null;
function _playDoneChime(){
  try{
    if(loadStr('amv_mute_chime')==='1') return;
    const AC=window.AudioContext||window.webkitAudioContext; if(!AC) return;
    _audioCtx=_audioCtx||new AC();
    const ctx=_audioCtx; if(ctx.state==='suspended') ctx.resume();
    const now=ctx.currentTime;
    // soft two-note "done" - E5 then A5, gentle sine, quick fade (not a beep)
    [[659.25,0],[880,0.13]].forEach(([f,t])=>{
      const o=ctx.createOscillator(), g=ctx.createGain();
      o.type='sine'; o.frequency.value=f;
      g.gain.setValueAtTime(0, now+t);
      g.gain.linearRampToValueAtTime(0.12, now+t+0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now+t+0.28);
      o.connect(g); g.connect(ctx.destination);
      o.start(now+t); o.stop(now+t+0.3);
    });
  }catch(e){}
}
try{ window._playDoneChime=_playDoneChime; }catch(e){}
const AMVState = _AMVState;
try{ window.AMVState = AMVState; }catch(e){}

/* ============================================================
   AMVSync - keeps user data on the server so it follows them
   across devices. Local storage is the offline cache; the server
   is the source of truth when a backend + session exist.
     AMVSync.pull()  -> fetch server data, hydrate S + local cache
     AMVSync.push()  -> upload current user data (debounced)
   It auto-pushes whenever synced state keys change.
   ============================================================ */
const _SYNC_KEYS = ['convs','memory','workspaces','prompts','model'];
/* Your actual WORK - Recents (Dev projects, Lab sessions), skills, handoffs,
   profile. These are NOT AMVState keys (_SESSIONS is a module-level array), so
   they're gathered and restored explicitly below. Before this they never left
   the browser: switch device or clear cache and a 10,000-line Dev project was
   simply gone. */
const _SYNC_EXTRA = ['sessions','skills','handoffs','profile','projects'];

/* THE PROFILE SLOT WAS WIRED AT BOTH ENDS AND CONNECTED TO NOTHING.

   `collect()` reads `amv_profile` to push it and `pull()` writes `amv_profile`
   from the server, so the pipe looks complete - it is named in _SYNC_EXTRA, it
   is in the server's sync record, it round-trips. Nothing ever wrote
   `amv_profile` locally, and nothing ever read it back.

   The settings screen saves three separate keys - `amv_nickname`, `amv_work`,
   `amv_instructions` - and `_profileContext` reads those same three when it
   builds the system prompt. So `collect()` always pushed null, the server's
   copy was always empty, and a pull wrote a key no reader consults.

   Which means personalization never left the browser. Your nickname, what you
   do, and the standing instructions that go into EVERY conversation were
   per-device: sign in on a phone and AMV has forgotten who you are and
   everything you told it to always do.

   These two functions are the only place that knows the profile is three keys
   and one record, so the two representations cannot drift. `updatedAt` decides
   a conflict, because two devices with different instructions is a real thing
   that needs a rule rather than whichever pull happened last. */
/* The same ceilings the settings screen applies on save. A value arriving from
   the server is not more trustworthy than one typed here - it may have been
   written by another device running an older build, or be a corrupt record -
   and `instructions` goes into the system prompt of every conversation, so an
   unbounded one is an unbounded request. Bounded on the way IN, where the
   value crosses into this browser, rather than at each of the places that
   later read it. */
/* agentrules: the person's rules for their computer (_agentRules), as JSON. */
const _PROFILE_FIELDS = ['nickname','work','instructions','personality','agentrules'];
const _PROFILE_MAX = { nickname: 60, work: 400, instructions: 2000, personality: 20, agentrules: 12000 };
function _profileSnapshot(){
  const out = { updatedAt: 0 };
  try{ out.updatedAt = +(loadStr('amv_profile_at')||0) || 0; }catch(e){}
  _PROFILE_FIELDS.forEach(f=>{ try{ out[f] = loadStr('amv_'+f)||''; }catch(e){ out[f]=''; } });
  return out;
}
function _profileApply(p){
  if(!p || typeof p !== 'object') return false;
  const theirs = +p.updatedAt || 0;
  const mine = _profileSnapshot().updatedAt;
  /* Not newer is not applied. Without this, a device that has never saved
     anything would push its empty profile over one that was set elsewhere -
     the merge failing in the direction that DELETES, which is the one that
     matters. */
  if(theirs <= mine) return false;
  _PROFILE_FIELDS.forEach(f=>{
    try{ saveStr('amv_'+f, String(p[f]==null?'':p[f]).slice(0, _PROFILE_MAX[f]||2000)); }catch(e){}
  });
  try{ saveStr('amv_profile_at', String(theirs)); }catch(e){}
  return true;
}
try{ window._profileSnapshot=_profileSnapshot; window._profileApply=_profileApply; }catch(e){}
/* Keys whose values are id-bearing lists, so a pull can merge them item by item
   instead of replacing the list. `model` is a scalar and deliberately absent -
   last write genuinely should win on a preference. */
const _SYNC_MERGEABLE = new Set(['convs','memory','workspaces','prompts']);
/* The synced lists whose deletes travel as tombstones (see _tombAdd). */
const _TOMB_KINDS = new Set(['memory','prompts']);
const _syncStamp = it => (it && (it.updated || it.updatedAt || it.ts || it.added || it.created || it.createdAt)) || 0;
/* How much substance an item carries - only breaks a tie, and it is what stops
   an upload that was trimmed to fit the size cap from erasing the full copy. */
function _syncWeight(it){
  if(!it || typeof it!=='object') return 0;
  let w=0;
  if(Array.isArray(it.msgs)) w += it.msgs.length*10;
  if(it.state) w += it.state.projectRef ? 4 : 5;   // a project by its pointer never beats the same one with its files
  if(typeof it.text==='string') w += Math.min(5, it.text.length/500);
  return w;
}
/* The same tie rule and the same kept copy as the Worker's _mergeSyncList
   (Build 24 audit D38, D39): byte for byte the same decisions, so a merge
   here and a merge there land on the same list. */
function _syncDigest(it){
  const s = JSON.stringify(it && (it.msgs || it.state || it.text || it) || '');
  let h = 2166136261 >>> 0;
  for(let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return s.length.toString(36) + '.' + h.toString(36);
}
function _syncConflict(w, o){
  if(!w || !o || w === o || !Array.isArray(w.msgs) || !Array.isArray(o.msgs)) return null;
  if(_syncStamp(w) !== _syncStamp(o) || _syncDigest(w) === _syncDigest(o)) return null;
  if(o.msgs.length < w.msgs.length && JSON.stringify(o.msgs) === JSON.stringify(w.msgs.slice(0, o.msgs.length))) return null;
  const id = String(w.id || w.key || w.name) + '~' + _syncDigest(o);
  return Object.assign({}, o, { id, conflictOf: (w.id || w.key || w.name), title: (o.title || 'Chat') + ' (2)', titleBy: 'auto' });
}
function _mergeById(localList, remoteList){
  const byId=new Map(), loose=[];
  const add=it=>{
    const id=it && (it.id||it.key||it.name);
    if(id==null){ loose.push(it); return; }
    if(!byId.has(id)){ byId.set(id,it); return; }
    const a=byId.get(id);
    const sa=_syncStamp(a), sb=_syncStamp(it);
    const wa=_syncWeight(a), wi=_syncWeight(it);
    let w = sa!==sb ? (sa>sb?a:it) : wa!==wi ? (wi>wa?it:a) : (_syncDigest(a)>=_syncDigest(it)?a:it);
    /* A name typed on either device wins, whichever copy wins the rest, so a
       rename is never undone by an older copy arriving (B23-03). */
    const o = w===a ? it : a;
    if((o.titleAt||0) > (w.titleAt||0)) w = Object.assign({}, w, { title:o.title, titleBy:o.titleBy, titleAt:o.titleAt });
    if(window._designMerge) w = window._designMerge(w, o);   /* design-merge.js */
    const cf=_syncConflict(w, o); if(cf && !byId.has(cf.id)) byId.set(cf.id, cf);
    byId.set(id, w);
  };
  (localList||[]).forEach(add); (remoteList||[]).forEach(add);
  return [...byId.values()].sort((x,y)=>_syncStamp(y)-_syncStamp(x)).concat(loose);
}
try{ window._mergeById=_mergeById; }catch(e){}
const SYNC_SOFT_LIMIT = 3.5 * 1024 * 1024;   // stay under the server's 4MB ceiling
/* Snapshot Recents for upload. Dev projects can be enormous (a 12k-line file is
   ~680KB), and the server caps a sync payload at 4MB - so we upload newest-first
   and drop the heavy `state` blob from older sessions rather than failing the
   whole sync. Titles/ids always survive, so nothing disappears from Recents. */
/* WHAT A RECENT IS, RECOVERED FROM WHAT IT CONTAINS.

   For records that were uploaded by the version this fixes. They went up with
   no kind at all, so the server's copy of somebody's Dev project cannot say it
   is one - and on a new computer it came back as an untyped row and drew as an
   ordinary chat. The shapes are distinct enough to tell apart, and guessing
   from the contents is better than leaving real work mislabelled. */
function _sessKindOf(rec){
  try{
    if(rec && rec.kind && SESSION_KINDS[rec.kind]) return rec.kind;
    const st = (rec && rec.state) || {};
    if(Array.isArray(st.artifacts)) return 'studio';
    if(typeof st.code === 'string' || Array.isArray(st.files)) return 'lab';
    if(Array.isArray(st.log) || (st.project && typeof st.project === 'object')) return 'dev';
  }catch(e){}
  return '';
}
try{ window._sessKindOf=_sessKindOf; }catch(e){}

function _syncSessionList(){
  try{
    const list = (Array.isArray(_SESSIONS) ? _SESSIONS : []).slice()
      .sort((a,b)=>(b.updated||0)-(a.updated||0));
    /* `kind` IS THE FIELD, AND THIS SENT `tool`.

       A session record is {id, kind, title, updated, state}. This mapped
       `tool: s.tool`, which is not a field on it, so every upload carried
       `undefined` and the kind was simply absent from the server's copy.

       Nothing looked broken on the device that made them, because _SESSIONS in
       memory was always right. It only showed when somebody signed in
       somewhere else: their Dev, Lab and Studio work came back with no kind,
       could not be drawn as any of those, and appeared as ordinary chats
       carrying the names they had given them.

       `tool` is still sent, as a copy of kind, so a device still running the
       old build reads something rather than nothing. */
    return list.map(s=>({
      id:s.id, kind:s.kind, tool:s.kind, title:s.title, updated:s.updated,
      created:s.created, state: s.state || null,
      /* The link to handed-over work, so it survives on the next device. */
      ...(s.ho ? { ho: s.ho } : {})
    }));
  }catch(e){ return []; }
}

/* Keep the payload under the server's ceiling. Never sheds chats, memory, or
   session titles.

   THE LARGEST PROJECT GIVES WAY FIRST (found Dec 21). The oldest bodies went
   first, so one repository open in Coding cost every other project its
   contents on the server before it lost its own. A project past a megabyte
   goes by its pointer - its conversation travels, its files stay in this
   device's project store (big-project.js) - largest first, and only as many
   as it takes. One that could never fit is not measured with the rest: that
   is a hundred megabytes of text on every save. */
function _syncTrim(out){
  try{
    const sess = out.sessions || [];
    const big = sess.map((s, i) => [_devChars(s && s.kind === 'dev' && s.state && s.state.project), i]).filter(b => b[0] > 1000000).sort((a, b) => b[0] - a[0]);
    const slim = () => { const i = big.shift()[1]; sess[i] = window._bpOut ? window._bpOut([sess[i]])[0] : { ...sess[i], state:null, _trimmed:true }; };
    while(big.length && big[0][0] > SYNC_SOFT_LIMIT) slim();
    let size = JSON.stringify(out).length;
    while(big.length && size > SYNC_SOFT_LIMIT){ slim(); size = JSON.stringify(out).length; }
    if(size <= SYNC_SOFT_LIMIT) return out;
    // oldest first - those lose their heavy body first
    for(let i = sess.length - 1; i >= 0 && size > SYNC_SOFT_LIMIT; i--){
      if(sess[i] && sess[i].state){
        sess[i] = { ...sess[i], state:null, _trimmed:true };
        size = JSON.stringify(out).length;
      }
    }
    out.sessions = sess;
    if(size > SYNC_SOFT_LIMIT && Array.isArray(out.imgs)){
      out.imgs = out.imgs.slice(-20);   // images are the next-biggest thing
    }
  }catch(e){}
  return out;
}
try{ window._syncSessionList=_syncSessionList; }catch(e){}

/* HOW LONG CONVERSATIONS ARE KEPT, on this device (34a-retention.js on the
   server is the authority; this follows the period it sent). Same rule as
   the server: older than the period by its last change goes, undated stays.
   Returns how many went. */
function _retentionTrimLocal(r){
  if(!r || !(r.days > 0)) return 0;
  const cutoff = Date.now() - r.days * 864e5;
  const old = (it) => { if(!it) return false; const v = it.updated || it.updatedAt || it.ts || it.added || it.created || it.createdAt;
    const n = typeof v === 'number' ? v : Date.parse(v); return Number.isFinite(n) && n > 0 && n < cutoff; };
  let n = 0;
  try{
    if(Array.isArray(_raw.convs)){
      const keep = _raw.convs.filter(c => !old(c)); n += _raw.convs.length - keep.length;
      if(keep.length !== _raw.convs.length){
        if(!keep.length && typeof newConvObj === 'function') keep.push(newConvObj());
        if(_raw.cur && !keep.some(c => c && c.id === _raw.cur)) _raw.cur = keep.length ? keep[0].id : null;
        _raw.convs = keep; _persist('convs', keep);
      }
    }
    if(typeof _SESSIONS !== 'undefined' && Array.isArray(_SESSIONS)){
      const before = _SESSIONS.length; const keep = _SESSIONS.filter(x => !old(x));
      if(keep.length !== before){ n += before - keep.length;
        const gone = new Set(_SESSIONS.map(x => x && x.id)); keep.forEach(x => x && gone.delete(x.id));
        _SESSIONS.length = 0; keep.forEach(x => _SESSIONS.push(x)); _sessStore(); _projDrop(id => gone.has(id)); }
    }
    const h = load('amv_handoffs');
    if(Array.isArray(h)){ const keep = h.filter(x => !old(x)); if(keep.length !== h.length){ n += h.length - keep.length; store('amv_handoffs', keep); } }
  }catch(e){ _logErr('retention.trim', e); }
  return n;
}
const AMVSync = {
  _timer: null,
  enabled(){ try{ return !!(window.AMV_API && AMV_API.live && AMV_API.hasSession && !AMV_API._over); }catch(e){ return false; } },
  /* WHAT THE SCREEN COULD SHOW FROM THE SYNCED DATA, IN A FEW HUNDRED BYTES.

     A pull ended by repainting whatever screen was open, from scratch, every
     time - and a pull follows most pushes ("there is always one, because the
     pull repaints", below). So any change, anywhere, rebuilt Crew, Spending,
     Integrations or Build under the person using it: a flash, a lost scroll
     position, a prompt half typed into Build wiped (Nov 17, the owner: "it
     auto opened Build an app for a second", "glitchy", "lags"). The
     fingerprint says whether anything they could see actually changed. The
     same things in another order are not a change (Dec 23). */
  _fingerprint(){
    const sum = (v) => Array.isArray(v) ? v.map(x => x && typeof x === 'object' ? [x.id, x.updated || x.ts || 0, (x.msgs || []).length, x.title || x.name || ''].join(':') : String(x)).sort().join('|')
      : (v && typeof v === 'object') ? Object.keys(v).length + ':' + JSON.stringify(v).length : String(v);
    try{
      return _SYNC_KEYS.map(k => k + '=' + sum(_raw[k])).join('#') + '#s=' + sum(Array.isArray(_SESSIONS) ? _SESSIONS : [])
        + '#p=' + sum(load('amv_projects') || []);
    }catch(e){ return String(Math.random()); }
  },
  async pull(){
    if(!this.enabled()) return false;
    try{
      const data = await AMV_API.syncPull();
      if(!data) return false;
      const _seenBefore = this._fingerprint();
      /* AMV-069: MERGE, do not overwrite. "Server wins" destroyed anything done
         on this device since its last push - work done offline, or on a device
         that had not synced yet, was simply gone the moment the user signed in.
         Lists are merged by id, newest wins, and on a tie the copy carrying
         more content wins so a trimmed upload can never erase a full one. */
      _SYNC_KEYS.forEach(k=>{
        if(data[k]===undefined) return;
        /* Chats merge WITH their shelf, so a delete made elsewhere (a newer
           marked copy) beats the live copy here, and is split back out. */
        const local = k === 'convs' ? _convsForStore(_raw.convs) : _TOMB_KINDS.has(k) ? _withTombs(k, _raw[k]) : _raw[k];
        if(k === 'convs' && Array.isArray(data[k])) data[k] = data[k].filter(c => !_untouchedChat(c));
        let merged=(Array.isArray(data[k]) && Array.isArray(local) && _SYNC_MERGEABLE.has(k))
          ? _mergeById(local, data[k]) : data[k];
        if(k === 'convs' && Array.isArray(merged)){
          const temp = (_raw.convs || []).filter(c => c && c.temp);
          merged = temp.concat(_shelfSplit(merged));
          /* Every chat may have been deleted elsewhere; there is always one to type into. */
          if(!merged.length && typeof newConvObj === 'function') merged = [newConvObj()];
          if(_raw.cur && !merged.some(c => c && c.id === _raw.cur)) _raw.cur = merged.length ? merged[0].id : null;
        }
        if(_TOMB_KINDS.has(k) && Array.isArray(merged)) merged = _splitTombs(k, merged);
        _raw[k]=merged; _persist(k,merged);
      });

      // Restore the user's actual WORK into memory, not just into storage -
      // otherwise Recents stays empty until a reload.
      if(Array.isArray(data.sessions)){
        if(data.sessions.some(x=>x&&x.kind=='studio')) await _lazyLoad('design-merge.js',()=>window._designMerge);
        try{
          // Same rule for Recents: a Dev project that only exists on this
          // device must survive a pull, not be replaced out of existence.
          const merged=_splitTombs('sessions', _mergeById(_withTombs('sessions', Array.isArray(_SESSIONS)?_SESSIONS.slice():[]), data.sessions));
          /* Deleted on another device: what it kept in this one's project store goes too. */
          const gone=new Set(_SESSIONS.map(x=>x&&x.id)); merged.forEach(x=>x&&gone.delete(x.id));
          if(gone.size) _projDrop(id=>gone.has(id));
          _SESSIONS.length = 0;
          /* Repair on the way in. Anything uploaded before the kind was sent
             has none, and a Recent with no kind is the bug somebody actually
             sees - their Dev project listed as a chat. */
          merged.forEach(x=>{
            if(x && !x.kind){ const k=_sessKindOf(x); if(k) x.kind=k; }
            _SESSIONS.push(x);
          });
          /* As this device saves them itself: a project past a megabyte in the
             project store, not in the few megabytes every chat here shares. */
          if(_SESSIONS.some(x=>x&&x.kind==='dev'&&x.state&&_devChars(x.state.project)>1000000)) await _lazyLoad('big-project.js',()=>!!window._bpOut);
          _sessStore();
        }catch(e){ _logErr('sync.sessions', e); }
      }
      /* Skills and handoffs get the same treatment as Recents. The server
         merges them, so its copy is a union of everything it has SEEN - but a
         skill written on this device since the last push is not in that union,
         and storing the server list over the top would delete it. */
      if(Array.isArray(data.skills)){
        try{ store('amv_skills', _mergeById(load('amv_skills')||[], data.skills)); }catch(e){ _logErr('sync.skills', e); }
      }
      /* Plugins merge the same way; a removed one is a tombstone, newer than
         the copy, so removing it on one device removes it everywhere. */
      if(Array.isArray(data.plugins)){
        try{ store('amv_plugins', _mergeById(load('amv_plugins')||[], data.plugins)); }catch(e){ _logErr('sync.plugins', e); }
      }
      if(Array.isArray(data.handoffs)){
        try{ store('amv_handoffs', _mergeById(load('amv_handoffs')||[], data.handoffs)); }catch(e){ _logErr('sync.handoffs', e); }
      }
      /* The server already trimmed what it sent; this trims what only this
         device still had, so the two agree. */
      if(AMV_API.retention){ const n = _retentionTrimLocal(AMV_API.retention); if(n && typeof renderHist === 'function') try{ renderHist(); }catch(e){} }
      /* What AMV has learned about each project. Merged like the rest, and put
         back into the live object as well as into storage - otherwise the
         facts would only appear after a reload, which on the one screen that
         shows them reads as the feature not working. */
      if(Array.isArray(data.projects)){
        try{
          const merged = _mergeById(load('amv_projects')||[], data.projects);
          store('amv_projects', merged);
          if(typeof PROJ !== 'undefined'){ PROJ.list = merged; }
        }catch(e){ _logErr('sync.projects', e); }
      }
      /* Unpacked into the three keys the app actually reads, rather than
         stored under a name nothing consults. */
      if(data.profile){ try{ _profileApply(data.profile); }catch(e){ _logErr('sync.profile', e); } }

      /* Repaint only what changed, and never under somebody typing: in chat
         the messages (the box keeps what is in it); anywhere else the screen,
         unless a field on it has the cursor - the new data shows the next
         time that screen is drawn. */
      if(this._fingerprint() !== _seenBefore){
        /* Kept here too, or the next opening starts without the chats that came and they arrive late again. */
        if(S.user && S.user.email) saveUserConvs(S.user.email, _raw.convs);
        try{ renderHist && renderHist(); }catch(e){}
        try{
          const vc = document.getElementById('vc'), a = document.activeElement;
          const typing = !!(vc && a && vc.contains(a) && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)));
          if(S.tab === 'chat'){ if(typeof renderChatMsgs === 'function') renderChatMsgs(); }
          else if(S.tab && !typing && typeof renderView === 'function') renderView();
        }catch(e){}
      }
      return true;
    }catch(e){ _logErr('AMVSync.pull', e); return false; }
  },
  collect(){
    const out={};
    _SYNC_KEYS.forEach(k=>{ out[k] = k === 'convs' ? _convsForStore(_raw.convs).filter(c => !_untouchedChat(c)) : _TOMB_KINDS.has(k) ? _withTombs(k, _raw[k]) : _raw[k]; });
    // Recents / Dev projects / Lab sessions live in a module array, not AMVState.
    try{ out.sessions = _withTombs('sessions', _syncSessionList()); }catch(e){ out.sessions = []; }
    try{ out.skills   = load('amv_skills')   || []; }catch(e){}
    try{ out.handoffs = load('amv_handoffs') || []; }catch(e){}
    try{ out.plugins  = load('amv_plugins')  || []; }catch(e){}
    try{ out.projects = load('amv_projects')  || []; }catch(e){}
    /* Built from the keys the settings screen writes, not from a mirror of
       them that nothing maintained. */
    try{ out.profile  = _profileSnapshot(); }catch(e){}
    return _syncTrim(out);
  },
  push(){ // debounced
    if(!this.enabled()) return;
    clearTimeout(this._timer);
    this._pending = true;
    this._timer=setTimeout(()=>{ this._pending=false;
      Promise.resolve(AMV_API.syncPush(this.collect())).catch(e=>_logErr('AMVSync.push', e)); }, 1200);
  },

  /* ── THE PUSH THAT NEVER HAPPENED ────────────────────────────────────────

     Every change schedules a push 1.2 seconds later. Close the tab, switch
     apps, or lock the phone inside that window and the timer never runs: the
     work is saved locally and the server never hears about it. Sign in on
     another device and it is not there - which is exactly what "it doesn't
     save no matter where I log in" looks like from the outside, and why it
     looks intermittent rather than broken.

     The local session store already knew this. `_sessFlushAll` runs on
     `pagehide` and on `visibilitychange`, with a comment explaining that
     beforeunload is unreliable on mobile and that backgrounding an app is the
     commonest way a session ends on a phone. Everything it says is equally
     true of the sync push, and the sync push was not wired to either.

     `keepalive` is what makes a request outlive the page. It is capped at
     64KB across all in-flight keepalive requests, so a large payload cannot
     use it - for those the ordinary request is fired and may or may not
     land, which is strictly better than a timer that certainly will not. The
     next open pushes it either way. */
  flush(){
    if(!this.enabled()) return false;
    if(!this._pending) return false;
    clearTimeout(this._timer);
    this._pending = false;
    try{
      const data = this.collect();
      const body = JSON.stringify({ data, baseRev: AMV_API.syncRev, of: _pageOf });
      /* Under the keepalive ceiling, with room to spare for anything else the
         page is sending as it goes. */
      if(body.length < 56 * 1024 && typeof AMV_API._fetch === 'function'){
        AMV_API._fetch('/sync/push', { method:'POST', body, keepalive:true })
          .catch(()=>{});
        return true;
      }
      Promise.resolve(AMV_API.syncPush(data)).catch(()=>{});
      return true;
    }catch(e){ return false; }
  },
  start(){
    if(!this.enabled()) return;
    /* Subscriptions are permanent - there is no unsubscribe and none is
       wanted, because push() checks enabled() itself and does nothing when
       there is no session. So a second call must not install a second set:
       two doors lead here now, a fresh sign-in and a restored session, and
       double subscriptions mean every change schedules two pushes. */
    if(this._started) return;
    this._started = true;
    // push whenever a synced key changes
    _SYNC_KEYS.forEach(k=>AMVState.subscribe(k, ()=>this.push()));
    // _SESSIONS isn't an AMVState key, so nothing would ever trigger a push for
    // Dev/Lab work. Hook the save path directly.
    try{ window.addEventListener('amv:sessions-changed', ()=>this.push()); }catch(e){}
  },
};
try{ window.AMVSync = AMVSync; }catch(e){}

/* ============================================================
   AMVValue - tracks the value AMV delivers for the user so we can
   show it back to them ("X tasks done, ~Y hours saved this week").
   Quantified value is a top retention + willingness-to-pay driver.
   ============================================================ */
const AMVValue = {
  // minutes a human would plausibly spend doing each thing manually
  _MIN:{ message:4, image:20, video:45, code:35, document:30, agent_action:12, research:25, design:40 },
  _key(){ return 'amv_value'; },
  _load(){ try{ return load(this._key())||{events:[]}; }catch(e){ return {events:[]}; } },
  _save(v){ try{ store(this._key(), v); }catch(e){} },
  /* LIFETIME, KEPT APART FROM THE WINDOW (Build 21 audit AMV21-60). The
     event list keeps the latest 2,000 for the charts; "all time" used to be
     summed from that list, so past 2,000 it quietly became "the latest
     2,000". `life` counts every recorded event and its estimated minutes
     from `since`, and is never trimmed. Only answers that finished without an
     error are recorded (05-ui-blocks.js), so a failed or cancelled request
     adds nothing. The minutes are an ESTIMATE per kind of request, and the
     screen says so. */
  record(type, meta){
    const v=this._load();
    if(!v.life) v.life = { since: (v.events[0] && v.events[0].ts) || Date.now(), total: v.events.length, minutes: v.events.reduce((n, e) => n + (e.min || 0), 0) };
    v.life.total++; v.life.minutes += this._MIN[type]||3;
    v.events.push({ t:type, ts:Date.now(), min:this._MIN[type]||3, meta:meta||null });
    // keep last ~2000 events
    if(v.events.length>2000) v.events=v.events.slice(-2000);
    this._save(v);
    try{ if(S.tab==='usage' && typeof renderUsageView==='function') renderUsageView(); }catch(e){}
  },
  // aggregate over a window (days). null = all time
  stats(days){
    const v=this._load();
    if(!days && v.life){
      const byType={}; v.events.forEach(e=>{ byType[e.t]=(byType[e.t]||0)+1; });
      return { total:v.life.total, byType, minutesSaved:v.life.minutes, hoursSaved:+(v.life.minutes/60).toFixed(1), since:v.life.since, estimate:true };
    }
    const since = days? Date.now()-days*864e5 : 0;
    const ev=v.events.filter(e=>e.ts>=since);
    const byType={}; let minutes=0;
    ev.forEach(e=>{ byType[e.t]=(byType[e.t]||0)+1; minutes+=e.min||0; });
    return { total:ev.length, byType, minutesSaved:minutes, hoursSaved:+(minutes/60).toFixed(1) };
  },
  // per-day counts for the last N days (for the chart)
  daily(days){
    days=days||14;
    const v=this._load();
    const out=[];
    for(let i=days-1;i>=0;i--){
      const day=new Date(Date.now()-i*864e5).toISOString().slice(0,10);
      const count=v.events.filter(e=>new Date(e.ts).toISOString().slice(0,10)===day).length;
      out.push({day, count});
    }
    return out;
  },
};
try{ window.AMVValue = AMVValue; }catch(e){}
/* Analytics - track key product/funnel events (signup, activation, upgrades).
   Privacy-first: fully local by default, and honors the user's opt-out. Data
   never leaves the browser unless the operator connects an analytics backend. */
function track(event, props){
  try{
    if(loadStr('amv_analytics_opt_out')==='1') return;           // user opted out
    if(window.AEGIS && AEGIS.log) AEGIS.log('track', { name:event, ...(props||{}) });
    /* Sent anywhere only with the analytics answer from the cookie choice
       (Build 26 audit A209): "Essential only" used to stop the cookies and
       leave this beacon running, because it read a different switch. */
    const ep=loadStr('amv_analytics_endpoint');                  // operator-configured sink
    const c=_cookieConsent();
    if(ep && c && c.analytics){ try{ navigator.sendBeacon(ep, JSON.stringify({ event, props:props||{}, ts:Date.now(), anon:_anonId() })); }catch(e){} }
  }catch(e){}
}
/* HOW LONG THE FIVE MAIN JOURNEYS TAKE (Build 26 audit A222; owner's approval of
   Dec 21): connecting an account, the first words of an answer, work back after
   a refresh, paying, handing work over. journey(j) starts one; journey(j,'ok')
   or journey(j,'fail') ends it. What leaves is which one, how many milliseconds,
   and whether it worked - no account, no address, nothing anybody typed - and
   only from somebody who accepted analytics; without that nothing is even
   timed. Kept in the tab, so it survives going to a provider and back. */
function journey(j, end, ms){
  try{
    const c=_cookieConsent(), k='amv_jn_'+j;
    if(!c || !c.analytics || loadStr('amv_analytics_opt_out')==='1') return;
    if(!end){ sessionStorage.setItem(k, String(Date.now())); return; }
    const t0=+sessionStorage.getItem(k)||0; sessionStorage.removeItem(k);
    if(ms==null){ if(!t0) return; ms=Date.now()-t0; }
    if(window.AMV_API && AMV_API.base) fetch(AMV_API.base.replace(/\/$/,'')+'/v1/journey',{ method:'POST', keepalive:true, credentials:'omit', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ j, end, ms:Math.round(ms) }) }).catch(()=>{});
  }catch(e){}
}
function _anonId(){ let id=loadStr('amv_anon_id'); if(!id){ id='a_'+_rid(10); saveStr('amv_anon_id',id); } return id; }
try{ window.track=track; window.journey=journey; window._anonId=_anonId; }catch(e){}

/* ============================================================
   AMVUsage - rolling usage window (Task #7)
   Tracks tokens consumed in a rolling window (default 5 hours).
   When the window expires it resets automatically. The Usage page
   shows how much of your plan you have left and when it refreshes.
   ============================================================ */
const AMVUsage = {
  WINDOW_MS: 5*60*60*1000,           // 5-hour rolling window
  KEY: 'amv_usage_window',
  // The per-window token allowance for each plan ("messages per window").
  // Derived from the daily cap so heavier plans get proportionally more.
  _windowCap(){
    try{
      const plan=loadStr('amv_plan')||'free';
      let t=(typeof PLAN_TIERS!=='undefined' && PLAN_TIERS[plan])||null;
      // custom plan: use the saved caps
      if(plan==='custom'){ try{ const c=load('amv_plan_caps'); if(c&&c.dailyTokenCap) t={dailyTokenCap:c.dailyTokenCap}; }catch(e){} }
      const daily=(t&&t.dailyTokenCap)|| (typeof AEGIS!=='undefined'&&AEGIS.cfg&&AEGIS.cfg.dailyTokenCap) || 50000;
      // a day ≈ ~4.8 five-hour windows; give a generous ~1/3 of daily per window
      return Math.max(5000, Math.round(daily/3));
    }catch(e){ return 50000; }
  },
  _win(){
    let w=null; try{ w=load(this.KEY); }catch(e){}
    const now=Date.now();
    if(!w || !w.start || (now - w.start) >= this.WINDOW_MS){
      w={ start:now, used:0, reqs:0 };           // fresh window
      try{ store(this.KEY, w); }catch(e){}
    }
    return w;
  },
  record(tokens){
    const w=this._win();
    w.used += Math.max(0, tokens||0);
    w.reqs += 1;
    try{ store(this.KEY, w); }catch(e){}
    try{ if(S.tab==='usage' && typeof renderUsageView==='function') renderUsageView(); }catch(e){}
    return w;
  },
  // current status: {used, cap, pct, remaining, resetsInMs, resetsAt, reqs}
  status(){
    const w=this._win();
    const cap=this._windowCap();
    const used=Math.min(w.used, cap);
    const remaining=Math.max(0, cap-w.used);
    const resetsAt=w.start + this.WINDOW_MS;
    const resetsInMs=Math.max(0, resetsAt - Date.now());
    return {
      used:w.used, cap, remaining,
      pct: cap>0 ? Math.min(100, Math.round((w.used/cap)*100)) : 0,
      reqs:w.reqs, resetsAt, resetsInMs,
      windowHours: Math.round(this.WINDOW_MS/3600000)
    };
  },
  // human "resets in 4h 12m"
  resetLabel(){
    return _fmtResetIn(this.status().resetsInMs);
  }
};
// Human wording for a reset countdown: "3 hours 12 minutes", "14 minutes", "under a minute".
/* In the reader's own language: "1 hour 59 minutes", "1 hora 59 minutos". */
function _pageLang(){ const c=_lang(); return c&&c!=='auto'?c:'en'; }
function _fmtResetIn(ms){
  const h=Math.floor(ms/3600000), m=Math.floor((ms%3600000)/60000);
  const n=(v,unit)=>new Intl.NumberFormat(_pageLang(),{style:'unit',unit,unitDisplay:'long'}).format(v);
  return h>0 ? new Intl.ListFormat(_pageLang(),{type:'unit',style:'narrow'}).format([n(h,'hour'),n(m,'minute')]) : m>0 ? n(m,'minute') : T('under a minute');
}
/* WHEN IT COMES BACK, IN ONE SENTENCE (Dec 22). The words around the time were
   English in every language, and a month's wait was counted in hours. `say` is
   the sentence for today, `day` the one for a later date. Returns HTML; the part
   a clock keeps up to date is marked. */
function _resetsHTML(at, say, day){
  const ms=at-Date.now();
  return ms<86400000
    ? escH(T(say)).replace('{0}',()=>'<b class="quota-reset-live">'+escH(_fmtResetIn(ms))+'</b>')
    : escH(T(day)).replace('{0}',()=>'<b>'+escH(new Date(at).toLocaleDateString(_pageLang(),{month:'long',day:'numeric'}))+'</b>');
}
/* A plan with nothing above it to buy: more usage is bought on its own. */
function _planTop(){ const p=loadStr('amv_plan')||'free'; return p==='ultra'||p==='custom'||p==='team'; }
try{ window.AMVUsage = AMVUsage; }catch(e){}

/* WHO DECIDES WHETHER YOU MAY SEND: THE SERVER, WHEN THERE IS ONE.

   AMVUsage above is a tally this browser keeps, against a cap it works out for
   itself (a third of the daily allowance per five hours). It never matched
   the server: the server's five-hour limit counts MESSAGES, its windows sit on
   a different clock, and it is per account where this is per device. For a
   signed-in account it still locked the composer - so a Pro customer in a
   long coding chat, re-sending a 30,000-token conversation each turn, was
   stopped after a handful of turns by a limit no server had set, with plenty
   of their real allowance left.

   For a signed-in account on a live server, the server is the only thing that
   refuses (its 429 carries the real reset time, and quotaLock takes it from
   there). The local tally stays for a deployment with no server, where it is
   the only guard there is. */
function _usageServerOwned(){ try{ return !!(window.AMV_API && AMV_API.live && AMV_API.hasSession); }catch(e){ return false; } }
/* The server's last report, so the sidebar and the Usage screen show one set
   of numbers. Refreshed after a reply, at most every 15 seconds. */
let _srvUsage = null, _srvUsageAt = 0, _srvUsageP = null;
let _srvUsageWho = '', _srvUsageTry = 0;
/* A WARNING BEFORE THE WALL, NOT AT IT.

   At 70, 85 and 95% of whichever limit is nearest, once each per window, with
   the moment it reopens - so nobody meets a refusal they had no sight of. Said
   once per threshold per period (remembered on this device), because a notice
   repeated on every reply stops being read. At 95% it says what can be done
   about it; earlier, it only says where things stand. */
const _USAGE_WARN_AT = [95, 85, 70];
function _usageWarn(d){
  if(!d || typeof _usageBinding !== 'function') return;
  const m = _usageBinding(d); if(!m || !m.at) return;
  const step = _USAGE_WARN_AT.find(p => m.pct >= p && m.pct < 100); if(!step) return;
  const key = 'amv_usage_warned', mark = m.k + ':' + m.at + ':' + step;
  let seen = []; try{ seen = JSON.parse(loadStr(key) || '[]'); }catch(e){}
  if(seen.indexOf(mark) >= 0) return;
  seen = seen.filter(x => +String(x).split(':')[1] > Date.now()).concat(mark).slice(-12);
  try{ saveStr(key, JSON.stringify(seen)); }catch(e){}
  const when = _usageResetWords(m.at);
  const said = { session: 'You have used {0}% of this 5-hour window.', day: 'You have used {0}% of today\u2019s usage.', month: 'You have used {0}% of this month\u2019s usage.' }[m.k];
  if(!said) return;
  const msg = T(said).replace('{0}', m.pct) + (when ? ' ' + when + '.' : '')
    + (step >= 95 ? ' ' + T('Switching to a lighter engine makes what is left go further.') : '');
  toast(msg, 'info', step >= 85 ? 9000 : 6000);
}
function _srvUsageRefresh(force){
  if(!_usageServerOwned()) return Promise.resolve(null);
  /* Another account signed in on this tab never sees the last one's numbers. */
  const who = (S && S.user && S.user.email) || '';
  if(who !== _srvUsageWho){ _srvUsage = null; _srvUsageAt = 0; _srvUsageWho = who; }
  if(_srvUsageP) return _srvUsageP;
  _srvUsageTry = Date.now();
  if(!force && _srvUsage && Date.now() - _srvUsageAt < 15000) return Promise.resolve(_srvUsage);
  _srvUsageP = AMV_API.usage().then(d => {
    if(d && d.day && d.month && who === _srvUsageWho){ _srvUsage = d; _srvUsageAt = Date.now(); }
    return _srvUsage;
  }).catch(() => _srvUsage).finally(() => { _srvUsageP = null; try{ _renderSbUsage(); }catch(e){} try{ _usageWarn(_srvUsage); }catch(e){} });
  return _srvUsageP;
}

/* ── Out-of-usage lock ─────────────────────────
   When usage runs out (locally-tracked window OR a server quota_day/month),
   nothing is asked of the engine: a notice with a LIVE countdown stands over the
   box, which stays open - what is written goes into the list there
   (src/chat/waiting.js) and is sent the moment usage resets. */
/* BEING LOCKED AND KNOWING WHEN IT LIFTS ARE TWO DIFFERENT FACTS.

   They were one variable. `_quotaLockUntil` was both "are we locked" and
   "until when", so a refusal carrying no reset time could not be represented -
   and rather than leave the state unrepresentable, the caller invented
   `Date.now() + 1 hour` to fill it. An hour later the timer below fired
   `quotaUnlock`, which says "Your usage has reset - you're good to go" and
   re-enables the composer. For a monthly allowance every word of that was
   false, and the next send was refused again.

   Split, so an unknown reset is a state the code can hold: locked, with no
   countdown, showing what the server actually said. The auto-unlock only fires
   against a reset time somebody real supplied. */
let _quotaLockUntil=0, _quotaLocked=false, _quotaMsg='', _quotaTimer=null, _quotaExact=0;
/* Why: the refusal's code, and what may be done with the extra usage on the balance ('ask', 'stop' or none). */
let _quotaWhy=null;
let _creditBack=0;   // when this page came back from paying for extra usage (_checkPayReturn)
function quotaLock(resetAt, serverMsg, err){
  _quotaLocked=true;
  _quotaLockUntil=Math.max(_quotaLockUntil, +resetAt||0);
  if(serverMsg) _quotaMsg=String(serverMsg);
  if(err) _quotaWhy={ code:String(err.code||''), held:(err.credit&&err.credit.held)||'', short:!!(err.credit&&err.credit.short) };
  _renderQuotaNotice();
  if(window._wq) window._wq.limited();
  /* To the second when the reset is near: what waits goes then, not up to half a minute later. */
  clearTimeout(_quotaExact); const left=_quotaLockUntil-Date.now();
  if(left>0 && left<864e5) _quotaExact=setTimeout(()=>{ if(_quotaLocked && !quotaLocked()) quotaUnlock(); }, left+250);
  if(!_quotaTimer){
    _quotaTimer=setInterval(()=>{
      /* Only a KNOWN reset can expire. Without this guard an unknown one (0)
         is instantly in the past and the lock unlocks itself on the next tick
         - the same false "you're good to go" by a different route. */
      if(_quotaLockUntil>0 && Date.now()>=_quotaLockUntil){ quotaUnlock(); return; }
      _renderQuotaNotice();                       // live countdown tick
      if(_quotaLockUntil>0){
        const card=document.querySelector('.quota-reset-live');
        if(card) card.textContent=_fmtResetIn(_quotaLockUntil-Date.now());
      }
    }, 30000);                                     // update every 30s
  }
}
function quotaUnlock(quiet){
  const day=!quiet && !!_quotaWhy && _quotaWhy.code==='quota_day';   // everybody's day begins at the same moment
  _quotaLockUntil=0; _quotaLocked=false; _quotaMsg=''; _quotaWhy=null; clearTimeout(_quotaExact);
  if(_quotaTimer){ clearInterval(_quotaTimer); _quotaTimer=null; }
  const n=$('quota-notice'); if(n) n.remove();
  _boxNow();
  if(!quiet) toast(T(window._wq && window._wq.goes() ? 'Your usage is back. Sending what waited.' : 'Your usage has reset. You can go on.'),'success',3500);
  if(window._wq) window._wq.free(day);
  /* The card under a refused message now offers to send it (A138). */
  try{ if(S.tab==='chat' && getMsgs().some(m=>m&&m._quota)) renderChatMsgs(); }catch(e){}
}
function quotaLocked(){
  if(!_quotaLocked) return false;
  return _quotaLockUntil<=0 || Date.now()<_quotaLockUntil;
}
/* What a box says while it is empty. The page's translator remembers the English
   of each and writes it back, so a closed box went back to "Ask anything" in
   every other language: it is told which English this one is now.
   Its own words (`own`, kept while it says something else), unless the allowance ran out, or something waits
   for the answer being written: then it says which keys send that now. */
function _boxNow(ta,own){
  ta=ta||_boxHere(); if(!ta || (!own && !ta.dataset.ph && !_quotaLocked && !window._wq)) return;
  own=own||ta.dataset.ph||ta.dataset.i18nPhSrc||ta._i18nPhSrc||ta.placeholder;
  const en=quotaLocked() ? 'Write now. It waits here until your usage is back.' : (window._wq && window._wq.keys()) || own;
  if(en===own) delete ta.dataset.ph; else ta.dataset.ph=own;
  if((ta.dataset.i18nPhSrc||ta._i18nPhSrc||ta.placeholder)===en) return;
  ta.dataset.i18nPhSrc=ta._i18nPhSrc=ta._i18nKey=en; ta.placeholder=T(en);
}
/* A REQUEST REFUSED BECAUSE THE ALLOWANCE RAN OUT, in Coding or Studio: every screen is told, and the
   request goes back to what waits. False when it was refused for something else. */
function _outOfUsage(err){
  if(!err || !/^(quota_(day|month|window)|family_cap)$/.test(err.code||'')) return false;
  quotaLock(+err.resetAt||0, err.message, err); return true;
}
/* The box on screen: chat's, Coding's or Studio's. */
function _boxHere(){ return $('mta')||$('dev-msg')||$('studio-refine'); }
function _renderQuotaNotice(){
  const at=$('chat-q')||$('dev-queue')||$('studio-q'); if(!at) return;
  let n=$('quota-notice');
  if(!n){
    n=document.createElement('div');
    n.id='quota-notice'; n.className='quota-notice';
    at.after(n);
  }
  /* A countdown only when there is something to count down to. Otherwise the
     server's own sentence, which is what it was written for. */
  const known=_quotaLockUntil>Date.now(), why=_quotaWhy||{}, via=why.code==='quota_month' ? _planVia() : '';
  const when=known
    ? _resetsHTML(_quotaLockUntil,'You\u2019re out of usage. It resets in {0}.','You\u2019re out of usage. It resets on {0}.')
    : escH(T('You\u2019re out of usage for now.')+' '+T(_quotaMsg||'Your allowance returns at the start of your next billing period.'));
  /* A cap somebody else set, or an allowance shared with others, is said as that. A cap cannot be bought past. */
  const cap=why.code==='family_cap' && _quotaMsg;
  const say=cap ? escH(T(_quotaMsg))
    : (via ? escH(T(via==='team' ? 'Your team has used its whole allowance. Its owner can add more.' : 'Your family has used its whole allowance.'))+' ' : '')+when
      +(why.short ? ' '+escH(T('Your extra usage balance does not cover this message.')) : why.held==='stop' ? ' '+escH(T('You have extra usage, but it is set never to be used. You can change that in Plan & billing.')) : '');
  const html='<span>'+say+'</span>'+(cap ? ''
    : why.held==='ask' && $('chat-q') ? '<button type="button" class="quota-notice-up" data-dact="creditUse">'+escH(T('Use extra usage'))+'</button>'
    : _planTop() || why.held || why.short ? '<button type="button" class="quota-notice-up" data-dact="_creditOpen">'+escH(T('Add extra usage'))+'</button>'
    : '<button type="button" class="quota-notice-up" data-stab="plans">'+escH(T('Upgrade'))+'</button>');
  if(n._said!==html){ n._said=html; n.innerHTML=html; }   // drawn again only when it says something else, so its button keeps the keyboard
  /* The box stays open: what is written now waits in the list. */
  _boxNow();
}
/* The person's yes to paying for what waits from their extra usage: it goes at once. */
function creditUse(){ _creditConsentGive(_quotaLockUntil); quotaUnlock(true); }
try{ window.quotaLock=quotaLock; window.quotaLocked=quotaLocked; }catch(e){}

/* Budget guard for multi-step runs (autonomous, autoDebug). Each step/iteration
   can burn several thousand tokens, so before starting (and between steps) we
   check the rolling window has enough headroom. Prevents one run from blowing
   your whole quota. Returns {ok, reason, remaining}. */
function _budgetGuard(estPerStep){
  estPerStep = estPerStep || 4000;
  try{
    if(typeof AMVUsage==='undefined' || _usageServerOwned()) return {ok:true};
    const s = AMVUsage.status();
    // need room for at least one more step; warn/stop if under that
    if(s.remaining < estPerStep){
      return { ok:false, remaining:s.remaining,
        reason:_tf('You’re out of usage for this window. It resets in {0}. Upgrade for more, or try again after the reset.', AMVUsage.resetLabel()) };
    }
    return { ok:true, remaining:s.remaining };
  }catch(e){ return {ok:true}; }  // never block on a guard error
}
try{ window._budgetGuard = _budgetGuard; }catch(e){}


/* === OWNER MODE vs USER MODE - the multi-user safety boundary ===
   When connected to a live backend (AMV_API.live), the person is a normal
   END USER: the backend holds the real API key, billing and platform controls.
   Users can ONLY touch their own account - never platform settings, never
   other users. Owner controls appear only in local/self-host mode, and a user
   cannot flip this from the browser (it is derived from backend state). */
/* OWNER MODE - only the platform operator (you) ever sees platform controls
   (AI keys, backend, Stripe, platform stats). A regular user NEVER sees them,
   whether the site is deployed or run locally.

   Owner is granted ONLY to the operator's own account. The operator email is
   the single source of truth: even with the ?owner=1 flag or the localStorage
   key set, owner mode is denied unless the logged-in account matches
   OWNER_EMAIL. This means a curious user setting the flag still gets nothing.
   To transfer ownership, change the OWNER_EMAIL secret on the Worker. When a live
   backend is connected, the server (OWNER_EMAIL env var / admin:true) is the
   authority; the browser flag never grants admin on production. */
/* Operator email. NO PERSONAL ADDRESS IS COMPILED IN: this file ships to every
   visitor, so the operator's own address used to be readable by anyone who
   opened it. Who the operator is comes from the server - its OWNER_EMAIL
   secret, carried as `own` in the signed session the server issued - or from
   a build-time global for a deployment without a server. NOTE: still not read
   from user-settable localStorage. On a live backend the server is the only
   authority; this only decides which screens the page shows, and every owner
   route checks OWNER_EMAIL itself. */
const OWNER_EMAIL = (function(){
  try{ if(typeof window!=='undefined' && typeof window.__AMV_OWNER_EMAIL__==='string' && window.__AMV_OWNER_EMAIL__.includes('@')) return window.__AMV_OWNER_EMAIL__.trim().toLowerCase(); }catch(e){}
  return '';
})();
/* The server marks the operator's session `own:1`. Read from the token the
   server signed, for the account signed in now - never from a stored flag. */
function _sessionSaysOwner(email){
  try{
    const tok = (typeof AMV_API !== 'undefined' && AMV_API && AMV_API.token) || '';
    const seg = String(tok).split('.')[1]; if(!seg) return false;
    const b64 = seg.replace(/-/g,'+').replace(/_/g,'/');
    const body = JSON.parse(decodeURIComponent(escape(atob(b64.padEnd(b64.length+(4-b64.length%4)%4,'=')))));
    return body && body.own === 1 && String(body.email||'').toLowerCase() === String(email||'').trim().toLowerCase();
  }catch(e){ return false; }
}
function _isOwnerEmail(email){
  try{
    if(!email) return false;
    if(OWNER_EMAIL && String(email).trim().toLowerCase() === OWNER_EMAIL) return true;
    return _sessionSaysOwner(email);
  }catch(e){ return false; }
}
function isOwnerMode(){
  // The logged-in account MUST be the operator email. No exceptions in the UI.
  // (This is the single gate - being this email is necessary AND sufficient.)
  return _isOwnerEmail(S.user && S.user.email);
}
function isAdmin(){ return isOwnerMode(); }
/* Recorded for support only - nothing reads it, and nothing should. isOwnerMode
   above is the single gate and it is email-only, so a flag anybody can set by
   typing ?owner=1 grants exactly nothing. Do not wire this into a check. */
try{ if(typeof location!=='undefined' && /[?&]owner=1\b/.test(location.search)){ saveStr('amv_owner','1'); } }catch(e){}
try{ window.OWNER_EMAIL=OWNER_EMAIL; window._isOwnerEmail=_isOwnerEmail; }catch(e){}
// Models
/* `tokens` is the longest answer each engine is ASKED for, and it is the
   server's own ceiling for that engine (maxOut in src/worker/01-config.js).
   It was lower than the server's on three of them - Auto at 6,000 whatever it
   routed to, Pulse at 4,000, Apex at half its 32,000 - so long answers were cut
   off by the page, not by the engine or the plan. Asking for the ceiling costs
   nothing by itself: an answer is billed by what it actually says, and the
   server fits the ceiling to the allowance that is left rather than refusing.
   Auto asks for the most any engine gives; the server clamps it to the one it
   picks. */
const MODELS = {
  auto:   { label:'AMV Auto', desc:'Automatically picks the right model for each task', color:'#5784da', model:'auto', ctx:1000000, tokens:32000, cost:0, rec:'free' },
  fast:   { label:'AMV Pulse', desc:'Fast and efficient for everyday tasks', color:'#5bb37f', model:'amv-pulse', ctx:1000000, tokens:16000, cost:1, rec:'free', search:2 },
  core:   { label:'AMV Core',  desc:'Balanced performance for most work', color:'#5784da', model:'amv-core', ctx:1000000, tokens:16000, cost:2, rec:'free', search:3 },
  swift:  { label:'AMV Swift', desc:'A top engine at its fastest', color:'#22c3e6', model:'amv-swift', ctx:1000000, tokens:32000, cost:3, rec:'pro', search:3 },
  coding: { label:'AMV Forge', desc:'Built for complex coding and engineering', color:'#e06464', model:'amv-forge', ctx:1000000, tokens:32000, cost:3, rec:'pro', search:5 },
  smart:  { label:'AMV Apex',  desc:'The most capable model, for the hardest problems', color:'var(--indigo)', model:'amv-apex', ctx:1000000, tokens:32000, cost:4, rec:'pro', search:5 },
  /* "AMV Vision - Image generation" lived here behind hidden:true, which kept
     it out of the picker and kept it in the product's own idea of what it can
     do. Nothing reads it: MODEL_ORDER never listed it, and the only other
     'image' references are file-type categories and reading an image somebody
     uploads, which is a real feature and stays. */
};
const MODEL_ORDER=['auto','fast','core','swift','coding','smart'];
/* EVERY ENGINE DECLARES ITS SEARCHES (Build 21 audit AMV21-69). The budget
   was a separate table that named four engines, so Swift - web-capable by the
   server's own registry - got none in ordinary Chat. Each engine above now
   carries `search` (its ordinary-chat budget); Research depth sets its own.
   An engine with none (a partner engine) gets a reason, said under the answer. */
const RESEARCH_BUDGET = { normal:5, deep:30, max:60 };
function _webBudgetFor(key, depth){
  if(loadStr('amv_cap_websearch') === '0') return { uses:0, why:'' };   // the person's own switch; Settings says so
  const m = MODELS[key];
  /* A partner engine that cannot search is never given a search budget: its
     adapter drops the tool, so research would be written from memory while
     looking researched (AMV21-38). */
  if(m && m.partner && !(m.caps && m.caps.webSearch))
    return { uses:0, why: T('This engine does not search the web, so this answer is from what it already knows.') };
  if(depth) return { uses: RESEARCH_BUDGET[depth] || 5, why:'' };
  if(m && m.search > 0) return { uses: m.search, why:'' };
  return { uses:0, why: T('This engine does not search the web, so this answer is from what it already knows.') };
}
/* The server's engine keys, in AMV's own names. Used to label a turn that AMV
   Auto routed, so the user can always see which engine answered them. */
const ENGINE_LABEL={ 'amv-pulse':'AMV Pulse', 'amv-core':'AMV Core', 'amv-forge':'AMV Forge', 'amv-apex':'AMV Apex', 'amv-swift':'AMV Swift' };
try{ window.ENGINE_LABEL=ENGINE_LABEL; }catch(e){}
/* PARTNER ENGINES, ADDED WHEN THE SERVER SAYS THEY ARE LIVE.

   Other companies' models AMV sells under its own names. The server lists one
   only after the partner confirms its model exists, so the picker never
   offers an engine nothing can answer for. The plan floor travels with it. */
async function _loadPartnerEngines(){
  try{
    const d = (window.AMV_API && AMV_API.live) ? await AMV_API.engines() : null;
    if(!d || !Array.isArray(d.engines)) return 0;
    let n = 0;
    for(const e of d.engines){
      /* What each engine reads in one request, as the server says - so a
         conversation's history is sized to the engine that will read it. */
      const known = e && MODEL_ORDER.find(k => MODELS[k] && MODELS[k].model === e.key);
      if(known && +e.context >= 8000) MODELS[known].ctx = +e.context;
      /* What it can do, as the router says (MODEL-001). */
      if(known && e.caps && typeof e.caps === 'object') MODELS[known].caps = e.caps;
      if(!e || !e.partner || !/^amv-[a-z0-9-]{2,24}$/.test(String(e.key || '')) || MODELS[e.key]) continue;
      const label = String(e.label || e.key).slice(0, 40);
      /* By its maker's own name when the owner set one (02-partner-engines.js):
         the picker groups it under the maker, and its line says what it can do. */
      const maker = String(e.maker || '').slice(0, 40);
      const caps = (e.caps && typeof e.caps === 'object') ? e.caps : {};
      const can = [caps.vision ? 'Reads pictures' : '', e.thinks ? 'Can think longer' : '', caps.tools ? 'Uses AMV\u2019s tools' : ''].filter(Boolean);
      MODELS[e.key] = { label, maker, thinks: !!e.thinks, descParts: maker && can.length ? can : null,
                        desc: maker ? 'Another model AMV offers' : 'Another engine AMV offers', color:'#a78bfa', model:e.key,
                        ctx: +e.context >= 8000 ? +e.context : 200000, tokens: Math.min(+e.maxOut || 16000, 16000), cost: [1,2,3,4].includes(+e.cost) ? +e.cost : 2,
                        rec: ['free','pro','elite','ultra'].indexOf(e.minPlan) >= 0 ? e.minPlan : 'pro', partner:true,
                        caps: (e.caps && typeof e.caps === 'object') ? e.caps : { vision:false, pdf:false, tools:true, webSearch:false } };
      MODEL_ORDER.push(e.key);
      ENGINE_LABEL[e.key] = label;
      n++;
    }
    return n;
  }catch(e){ return 0; }
}
try{ window._loadPartnerEngines=_loadPartnerEngines; }catch(e){}

/* ===== BUILD-SECTION MODEL PICKER =====
   Lab, Dev, and Studio let the user choose which model runs their work, so they
   control how much usage they spend. The choice is REAL - it's passed straight to
   aiComplete/runCode paths. Persisted per section. */
/* _BUILD_MODEL AND ITS THREE HELPERS LIVED HERE. THE OTHER ONE WON.

   There were two stores for the same preference: this one for the pickers in
   the Build panels, and _sectionModelKey / _setSectionModel for the chip and
   for _sectionModel, which is what aiCompleteLong and the agentic runner are
   actually handed. The comment below still records why that mattered - both
   defaulted to Apex, so both needed the same clamp, and fixing one would have
   moved the failure rather than ended it.

   The picker markup this half served is gone; _sectionModelSelect renders what
   is on screen now, and it writes through _setSectionModel. So _BUILD_MODEL was
   read from disk on every load, clamped by _buildModelAllowed, formatted by
   _buildModelStr, and never written by anything - _saveBuildModels had no
   callers, so a choice made through it could not have persisted anyway.

   Two stores for one preference is how they drift. There is one now.
/* The best engine this plan can actually run, at or below the one chosen.

   Dev, Lab and Studio all defaulted to `smart` - Apex, which needs Elite. A
   free account opening Dev saw "Apex . heaviest" on the chip and got a 402
   plan_required on its first message, because the server enforces minPlan and
   is right to. Three whole surfaces dead on the free tier, with the cause
   printed at the top of the screen in a colour nobody reads as an error.

   The picker still offers everything; a tier above the plan just runs on the
   best one below it rather than failing. Chat has always done this through
   _routeModel - the build sections bypassed it by keeping their own default. */
const _BUILD_FALLBACK = ['smart', 'coding', 'core', 'fast'];
/* Clamp any model key to the best one this plan can actually run. */
function _planAllowedModel(want){
  want = want || 'smart';
  /* AUTO IS NOT AN ENGINE, AND CLAMPING IT COST REAL MONEY.

     PLAN_TIERS[plan].models lists engines - fast, core, coding, smart. 'auto'
     is not one of them and never was, so this function found it missing and
     "clamped" it, walking _BUILD_FALLBACK from the top and handing back the
     HEAVIEST engine the plan allows. On Elite and Ultra that is Apex, the most
     expensive engine in the product, on every Studio, Dev and Lab call from
     anybody who picked "AMV Auto - picks for you".

     The server has routed auto for real since AMV-065: _autoRoute reads the
     turn, picks the cheapest engine that will not visibly do a worse job,
     applies the plan ceiling ITSELF, and reports back which engine answered so
     the interface can name it. All of that was unreachable from the build
     surfaces, because the clamp happened in the browser first.

     So auto passes through. It is the one value here that is a request for
     routing rather than a request for an engine, and the ceiling it needs is
     already enforced on the server, which is where it belongs. */
  if(want === 'auto') return 'auto';
  try{
    const plan = loadStr('amv_plan') || 'free';
    if(plan === 'custom') return want;
    const tier = (typeof PLAN_TIERS !== 'undefined' && PLAN_TIERS[plan]) || null;
    if(!tier || !Array.isArray(tier.models)) return want;
    if(tier.models.indexOf(want) >= 0) return want;
    const from = Math.max(0, _BUILD_FALLBACK.indexOf(want));
    for(const k of _BUILD_FALLBACK.slice(from)){ if(tier.models.indexOf(k) >= 0) return k; }
    return 'core';
  }catch(e){ return want; }
}

/* The per-section model picker that _modelPickerHTML rendered lived here:
   _wireModelPicker bound every [data-mp] select, and _usageDots/_usageWord drew
   the cost meter beside it. The picker markup is gone and _sectionModelSelect is
   what renders now, so the binding matched nothing on every call - a listener
   attached to zero elements, which looks exactly like one that works. */

/* ============================================================
   PER-SECTION MODEL CHOICE - lets users decide which model powers
   each heavy section (Dev/Code, Lab/Debug, Studio/Design) so they
   control how much usage those consume. Stored per section; falls
   back to a sensible default. Every one of these sections calls
   _sectionModel(section) instead of hardcoding a model string.
   ============================================================ */
/* THE DEFAULT IS AUTO, NOT THE DEAREST ENGINE.

   These three sections defaulted to `smart` - Apex, the most expensive engine
   in the product - for everybody who never opened the picker, which is almost
   everybody. A one-line CSS tweak in Build and a "fix this typo" in Lab both
   ran on the heaviest model available.

   The server has routed auto properly since AMV-065: it reads the turn, picks
   the cheapest engine that will not visibly do a worse job, and applies the
   plan ceiling itself. Defaulting to that is what chat already does, and it is
   the single largest lever on model spend in the product. Anybody who wants a
   specific engine still picks one, and their choice is remembered. */
const _SECTION_DEFAULTS = { code:'auto', debug:'auto', design:'auto' };
/* THE ONE STORE, now that the other is gone. It backs the chip and
   _sectionModel, which is what aiCompleteLong and the agentic runner are
   handed. There used to be a second - _BUILD_MODEL, for pickers that no longer
   exist - and both defaulted to Apex, so both needed the same clamp; fixing one
   would have moved the failure rather than ended it. */
function _sectionModelKey(section){
  const k=loadStr('amv_secmodel_'+section);
  return _planAllowedModel((k && MODELS[k]) ? k : (_SECTION_DEFAULTS[section]||'smart'));
}
function _sectionModel(section){ return MODELS[_sectionModelKey(section)].model; }
function _setSectionModel(section, key){ if(MODELS[key]) saveStr('amv_secmodel_'+section, key); }
/* WHAT A MODEL IS FOR, NOT HOW HEAVY IT IS.

   The picker read "Apex \u00b7 heaviest", "Forge \u00b7 higher", "Pulse \u00b7 light". That is
   this file's internal cost ladder shown to somebody who has never seen it, and
   it asks them to translate. "Heaviest" is not a reason to pick something - read
   plainly it sounds slow and expensive, which is exactly the wrong impression of
   the model you reach for when the work is hard.

   The label says what you would choose it FOR. The ladder still exists and still
   decides routing and billing; it is simply not the thing a person is asked to
   reason about.

   (_modelCostLabel used to sit here returning "heaviest usage" and had no
   callers at all - the live labels were built inline below. Removed rather than
   left looking like the thing that produces them.) */
function _modelOutcomeLabel(key){
  const m=MODELS[key]||{};
  if(m.model==='auto') return 'picks for you';
  const c=m.cost||0;
  if(c<=1) return 'fastest';
  if(c<=2) return 'balanced';
  if(c<=3) return 'built for code';
  return 'highest quality';
}
/* Build a <select> of pickable models for a section (excludes hidden/image).

   AN OPTION YOU CAN PICK AND CANNOT GET IS A LIE THE PICKER TELLS.
   Every engine was offered on every plan. Choosing Apex on Free selected it,
   toasted "Design model set to AMV Apex", stored it - and then ran Core,
   because _sectionModelKey clamps on the way back out. Present, chooseable,
   and inert, which is the defect this whole pass keeps finding.

   Now an engine the plan cannot run is disabled and says which plan unlocks it.
   Same information, and it turns a silent downgrade into the one thing a
   refusal should be: an offer. (Auto is never disabled - it is a request for
   routing, and the server routes it within whatever the plan allows.) */
function _sectionModelSelect(section, id){
  const cur=_sectionModelKey(section);
  const plan=loadStr('amv_plan')||'free';
  const tier=(typeof PLAN_TIERS!=='undefined' && PLAN_TIERS[plan])||null;
  const canRun=k=> k==='auto' || plan==='custom' || !tier || !Array.isArray(tier.models)
    || tier.models.indexOf(k)>=0;
  const PLAN_LABEL={free:'Free',pro:'Pro',elite:'Elite',ultra:'Ultra'};
  return '<select id="'+id+'" class="sel secmodel-sel" aria-label="Engine for '+escH(section)+'">'+MODEL_ORDER.map(k=>{
    const m=MODELS[k];
    const teamOn=_teamAllowsModel(k);
    const okk=canRun(k) && teamOn;
    const tail=okk ? _modelOutcomeLabel(k)
      : !teamOn ? 'off for your team'
      : 'on '+(PLAN_LABEL[m.rec]||'a paid plan');
    return '<option value="'+k+'"'+(k===cur?' selected':'')+(okk?'':' disabled')+'>'+
      m.label.replace('AMV ','')+' \u00b7 '+tail+'</option>';
  }).join('')+'</select>';
}

/* RULE 7+8 - cost-aware router. Picks the cheapest model that can do the job.
   Saves money: a trivial question on Pulse costs ~20x less than Apex.
   Respects the user's plan (won't route to a model they can't use). */
/* WHAT THE PERSON SAID, WHATEVER IT ARRIVED IN (Build 21 audit AMV21-37). A
   turn with a PDF or a photo is a list of blocks, and String() of a list is
   "[object Object],..." - so "Compare these legal readings in depth" picked
   the top engine as text and the everyday one beside the PDF it was about.
   The words come from the text blocks; what was attached is noted apart. */
function _routeText(c){
  if(typeof c === 'string') return { text: c, media: false };
  if(Array.isArray(c)){
    const text = c.filter(b => b && b.type === 'text' && typeof b.text === 'string').map(b => b.text).join('\n');
    const media = c.some(b => b && (b.type === 'document' || b.type === 'image'));
    return { text, media };
  }
  return { text: '', media: false };
}
/* WHAT ONE MESSAGE ASKS FOR. The lightest engine answers at low effort, so it
   gets only what is genuinely simple (Dec 9 chat audit): anything under 160
   characters that began "what" or "who" went there, and "What caused the Cold
   War? Distinguish the ideological and geopolitical factors" was answered by
   the cheapest engine - the setting most likely to invent history. A question
   about causes, reasons, interpretation, history or theory, or one with maths
   in it, is at least the everyday engine now; analysis asks for the deep one. */
const _ROUTE_DEEP = /\b(analy\w*|research\w*|compar\w*|strateg\w*|prove|proof|derive|explain in detail|comprehensive\w*|write an essay|essay|in depth|in-depth|close reading|critique|evaluat\w*|assess\w*|argu(e|ment)\w*|thesis)/;
const _ROUTE_THINK = /\b(why|how (does|did|do|can|could|would|is|was)|caus\w*|origin\w*|consequen\w*|impact\w*|significan\w*|interpret\w*|discuss\w*|distinguish\w*|difference between|theme\w*|histor\w*|philosoph\w*|theor\w*|politic\w*|econom\w*|calculat\w*|solve|equation|probabilit\w*|derivative|integral)\b/;
function _routeOne(said, pick){
  const text = said.text, len = text.length, low = text.toLowerCase();
  // complex / coding / building -> premium
  if(/\b(code|debug|function|api|build|app|website|component|algorithm|refactor|sql|regex|compile|deploy)\b/.test(low) || /```/.test(text))
    return pick(['coding','smart','core','fast']);
  // deep reasoning / research / long -> high-tier
  /* Word stems, so "Analyze", "comparing" and "researched" count. */
  if(len>900 || _ROUTE_DEEP.test(low)) return pick(['smart','core','coding','fast']);
  /* A reading or a photo to look at is never the lightest engine's job. */
  if(said.media) return pick(['core','smart','fast']);
  /* Maths in the message - digits with an operator, or a formula. */
  const maths = /\d\s*[-+*\/^=×÷]\s*\d|\\[a-z]+|\$[^$]+\$/.test(text);
  // short factual / quick -> cheapest, only when it really is
  if(len<160 && !/\?.*\?/.test(text) && !maths && !_ROUTE_THINK.test(low) && /\b(what|who|when|where|define|convert|translate|spell|how many|list)\b/.test(low))
    return pick(['fast','core']);
  // default everyday -> balanced
  return pick(['core','fast']);
}
function _routeModel(msgs){
  const users = (msgs || []).filter(m => m && m.r === 'u');
  const plan = loadStr('amv_plan') || 'free';
  const tier = PLAN_TIERS[plan] || PLAN_TIERS.free;
  const can = (k) => plan === 'custom' || tier.models.indexOf(k) >= 0;
  const pick = (prefs) => { for(const k of prefs){ if(can(k)) return k; } return can('core') ? 'core' : 'fast'; };
  const last = _routeText((users[users.length - 1] || {}).c);
  const cur = _routeOne(last, pick);
  /* A FOLLOW-UP KEEPS THE DEPTH OF WHAT IT FOLLOWS. "Why?" or "go deeper" after
     an essay question is short and reads as simple on its own, and it is the
     same question continued - so a short message never routes lower than the
     turn before it. */
  if(users.length > 1 && last.text.length < 100 && !last.media){
    const rank = { fast:0, core:1, smart:2, coding:2 };
    const prev = _routeOne(_routeText(users[users.length - 2].c), pick);
    if((rank[prev] || 0) > (rank[cur] || 0)) return prev;
  }
  return cur;
}
try{ window._routeModel=_routeModel; window._routeText=_routeText; }catch(e){}
const COST_LABEL={0:'Smart - varies',1:'Lowest usage',2:'Low usage',3:'More usage',4:'Most usage'};

// ====================================================================
// AEGIS - client-side guardrails + observability layer
// HONEST SCOPE: This runs in the browser. It deters casual overuse,
// surfaces clear errors, tracks usage, and keeps a local audit log.
// It is NOT a security boundary - the API key is visible in the
// browser, so a determined user can bypass any of these. Real
// enforcement requires the server proxy (see proxy/ folder).
// ====================================================================
const AEGIS = {
  // ---- tunable limits (soft, client-side) ----
  cfg: {
    rpmMax: 12,            // requests per rolling minute
    burstMax: 4,           // requests per 10s window
    dailyTokenCap: 200000, // input+output tokens per day per device
    minGapMs: 800,         // hard floor between sends
  },
  // ---- approx pricing per model (USD per 1M tokens) for usage view ----
  /* Real published rates. These were overstated (Forge at 15/75, Apex at
     20/100) which made the usage view show a cost two to three times what a
     conversation actually cost. */
  /* Keyed by AMV ENGINE, which is also the only thing the browser ever names
     or sends. What each engine runs on is a server decision and stays there. */
  /* THE THIRD COPY OF NUMBERS THAT ALL HAVE TO AGREE.

     The server's engine table is the authority; this exists so the browser can
     show a running cost without asking. When the ladder moved these stayed
     where they were, which would have UNDER-reported the paid floor by half -
     the same defect the note above records, pointing the other way, and the
     worse direction of the two: an overstatement makes somebody stop early, an
     understatement makes them think they can afford what they cannot.

     Checked by the gate now rather than by remembering, because this is the
     third time these numbers have been wrong. */
  price: {
    'amv-apex':  { in: 10.00, out: 50.00 },
    'amv-forge': { in: 10.00, out: 50.00 },
    'amv-swift': { in: 8.00,  out: 40.00 },
    'amv-core':  { in: 2.00,  out: 10.00 },
    'amv-pulse': { in: 0.5,  out: 2.5 },
    /* An auto-routed call is sent as 'auto' and the SERVER decides the engine,
       so the browser does not know which one answered. Without an entry here
       the lookup misses and the call is costed at zero - and this figure is the
       operator's "Spend today", so a growing share of real spend would simply
       not appear on it. Core is the estimate because Core is what the router
       returns for everything it is not sure about, and the two engines it can
       pick instead sit either side of it. Marked estimated, which the label
       already says. */
    'auto':      { in: 2.00,  out: 10.00 },
  },
  _times: [],            // request timestamps (this session)
  _lastSend: 0,
  // ---------- usage (persisted per day) ----------
  _usageKey(){ return 'amv_usage_'+new Date().toISOString().slice(0,10); },
  usage(){
    try{ return JSON.parse(loadStr(this._usageKey())||'') || this._blankUsage(); }
    catch(e){ return this._blankUsage(); }
  },
  _blankUsage(){ return { reqs:0, inTok:0, outTok:0, costUSD:0, errors:0 }; },
  _saveUsage(u){ try{ saveStr(this._usageKey(), JSON.stringify(u)); }catch(e){} },
  recordUsage(model, inTok, outTok){
    const u=this.usage();
    u.reqs+=1; u.inTok+=inTok||0; u.outTok+=outTok||0;
    const p=this.price[model];
    if(p) u.costUSD += ((inTok||0)/1e6)*p.in + ((outTok||0)/1e6)*p.out;
    this._saveUsage(u);
    this.log('usage', { model, inTok, outTok, dayTotal:u.inTok+u.outTok });
    try{ if(typeof renderUsageView==='function' && S.tab==='usage') renderUsageView(); }catch(e){}
    return u;
  },
  recordError(){ const u=this.usage(); u.errors+=1; this._saveUsage(u); },
  // ---------- rate limit gate ----------
  // returns {ok:true} or {ok:false, reason, retryMs}
  check(){
    const now=Date.now();
    if(now - this._lastSend < this.cfg.minGapMs)
      return { ok:false, reason:'Slow down a moment before sending again.', retryMs:this.cfg.minGapMs-(now-this._lastSend) };
    // prune
    this._times = this._times.filter(t=> now - t < 60000);
    const last10 = this._times.filter(t=> now - t < 10000).length;
    if(last10 >= this.cfg.burstMax)
      return { ok:false, reason:'Too many requests in a few seconds. Pause briefly.', retryMs:3000 };
    if(this._times.length >= this.cfg.rpmMax)
      return { ok:false, reason:'Hit the per-minute request limit. Try again shortly.', retryMs:15000 };
    const u=this.usage();
    if(u.inTok+u.outTok >= this.cfg.dailyTokenCap && !_usageServerOwned())
      return { ok:false, reason:'Daily token cap reached for this device. Resets at midnight UTC.', retryMs:null };
    return { ok:true };
  },
  noteSend(){ const now=Date.now(); this._times.push(now); this._lastSend=now; },
  // ---------- observability / structured log ----------
  _logKey:'amv_log',
  _log:null,
  _loadLog(){ if(this._log) return this._log; try{ this._log=JSON.parse(loadStr(this._logKey)||'')||[]; }catch(e){ this._log=[]; } return this._log; },
  log(event, data){
    const L=this._loadLog();
    const entry={ ts:new Date().toISOString(), event, ...data };
    L.push(entry);
    if(L.length>500) L.splice(0, L.length-500); // ring buffer
    try{ saveStr(this._logKey, JSON.stringify(L)); }catch(e){}
    if(window.__AMV_DEBUG) console.debug('[AEGIS]', event, data||'');
    try{ if(typeof _trackEvent==='function') _trackEvent(event, data); }catch(e){}
    return entry;
  },
  exportLog(){
    const blob=new Blob([JSON.stringify(this._loadLog(),null,2)],{type:'application/json'});
    const a=document.createElement('a'); a.href=URL.createObjectURL(blob);
    a.download='amv-audit-log.json'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  },
  clearLog(){ this._log=[]; try{ saveStr(this._logKey,'[]'); }catch(e){} },
};
window.AEGIS = AEGIS;
function aegisExport(){ AEGIS.exportLog(); if(typeof toast==='function') toast('Audit log exported','info'); }
function aegisClear(){ AEGIS.clearLog(); if(typeof toast==='function') toast('Audit log cleared','info'); if(typeof renderUsageView==='function'&&S.tab==='usage') renderUsageView(); }
window.aegisExport=aegisExport; window.aegisClear=aegisClear;

// Map raw API/network failures to clear, actionable messages
function aegisErrorMessage(status, raw){
  const r=(raw||'').toLowerCase();
  if(status===402||(r.includes('plan')&&r.includes('requires'))) return _tf('{0}  →  Open Settings → Plan & billing to upgrade.', T(raw||'This model needs a higher plan.'));
  if(r.includes('daily usage limit')) return 'You’ve hit today’s usage limit. It resets at midnight UTC - or upgrade your plan for much more.';
  if(r.includes('monthly usage limit')) return 'You’ve reached this month’s usage. Upgrade your plan for more room to run.';
  /* Kept as a fallback for callers with no code to go on. The sentence the
     server sent wins when there is one, because "at capacity for FREE accounts,
     paid plans are running normally" and "at capacity for today" are different
     facts and only one of them is true at a time. */
  if(r.includes('at capacity')) return raw || 'AMV is at capacity right now. Please try again shortly.';
  if(status===401||r.includes('authentication')||r.includes('invalid x-api-key')||r.includes('sign in again'))
    return 'Your sign-in on this device has ended - sign in again to continue. (If self-hosting, re-check your API key in Settings.)';
  if(status===403) return 'Access forbidden (403). This key lacks permission for this model or endpoint.';
  if(status===429||r.includes('rate')) return 'Too many requests right now (429). Give it a few seconds and try again.';
  if(status===400||r.includes('invalid_request')) return 'The request was malformed (400). '+(raw||'').slice(0,140);
  if(status===413||r.includes('too large')) return 'The conversation is too long for one request (413). Start a new chat or trim earlier messages.';
  if(status===500||status===529||status===503) return 'The AI service had a temporary error ('+status+'). Please retry in a moment.';
  if(status===0||r.includes('failed to fetch')||r.includes('networkerror'))
    return 'Network error - could not reach the API. Check your connection, ad-blockers, or CORS/extension interference.';
  if(status) return 'API error '+status+(raw?': '+raw.slice(0,160):'');
  return raw||'Unknown error.';
}

/* Turn any raw AI error into one short, human sentence - clean and modern.
   Keeps real actionable info (usage, sign-in, plan) but never dumps stack traces. */
function _aiFriendly(msg){
  const m=String(msg||'').toLowerCase();
  if(/isn.t connected|engine|switch on/.test(m)) return T('AMV isn’t connected yet. Turn on the AMV engine in Settings to start.');
  if(/out of usage|usage limit|daily|window/.test(m)) return msg;   // already friendly + actionable
  if(/rate|429|too many/.test(m)) return T('Too many requests right now. Give it a few seconds and try again.');
  if(/network|failed to fetch|offline|timed out|timeout/.test(m)) return T('AMV couldn’t reach the network. Check your connection and try again.');
  if(/401|auth|sign in|session/.test(m)) return T('Your sign-in on this device has ended - sign in again to continue.');
  if(/413|too long|too large|context/.test(m)) return T('This is a bit too long to process at once. Try trimming it and running again.');
  if(/5\d\d|529|temporary|capacity/.test(m)) return T('AMV had a brief hiccup. Please try again in a moment.');
  return T('AMV hit a snag. Please try again.');
}

/* THE GUESSER IS FOR ERRORS NOBODY WROTE.

   _aiFriendly takes a STRING and rewrites it by keyword, which is right for a
   provider's raw output and wrong for a sentence AMV composed on purpose. The
   tag that tells them apart lives on the ERROR, so every caller that reached
   for _aiFriendly(err.message) threw the tag away one character before it was
   needed - and the sentences being rewritten were AMV's own, because those are
   the ones written deliberately.

   One function, taking the error rather than its message, so the choice is
   made once instead of remembered at each call site. */
function _errText(err){
  if(err && err._saidPlainly && err.message) return String(err.message);
  return _aiFriendly(err && err.message);
}
try{ window._errText=_errText; }catch(e){}

/* _aiFailCard lived here: an inline "hit a snag" card with a Retry button,
   exported on window and rendered by nothing. Its own comment said
   "Consistent everywhere", which was true in the way that costs nothing. */


// Init state
S.memory = load('amv_memory')||load('amv_mem')||[];
S.prompts = load('amv_pl')||getDefaultPrompts();
S.workspaces = _loadWorkspaces();


function getDefaultPrompts() {
  return [
    { id:'p1', title:'Write an Essay', cat:'Writing', text:'Write a complete, well-structured, high-quality essay on the following topic: [TOPIC]. Include an introduction, 3-4 body paragraphs with evidence and analysis, and a strong conclusion.' },
    { id:'p2', title:'Debug My Code', cat:'Coding', text:'I have a bug in my code. Please analyze it carefully, identify the root cause, and provide a fixed version with an explanation of what was wrong:\n\n[CODE]' },
    { id:'p3', title:'Market Analysis', cat:'Business', text:'Write a comprehensive market analysis report for [INDUSTRY/COMPANY] including: market size and growth, key players, competitive dynamics, SWOT analysis, trends, and 5-year forecast.' },
    { id:'p4', title:'Explain Like 5', cat:'Education', text:'Explain the following concept in the simplest possible terms, as if explaining to a 5-year-old: [CONCEPT]' },
    { id:'p5', title:'Interview Prep', cat:'Career', text:'Help me prepare for a [JOB TITLE] interview. Give me the 10 most important questions likely to be asked with detailed model answers using the STAR method.' },
    { id:'p6', title:'Create 3D Model', cat:'3D', text:'Create an interactive, animated 3D model of [SUBJECT] with drag-to-rotate, scroll-to-zoom, and realistic colors and materials.' },
    { id:'p7', title:'Translate Text', cat:'Language', text:'Translate the following text to [TARGET LANGUAGE]. Preserve the tone, style, and nuance. Explain any cultural differences or idioms that required adaptation:\n\n[TEXT]' },
    { id:'p8', title:'Build Full App', cat:'Coding', text:'Build a complete, production-ready [TYPE] application with: frontend UI, backend logic, authentication, database schema, and all necessary code. Make it fully functional with no placeholders.' },
    { id:'p9', title:'Summarize Document', cat:'Analysis', text:'Read the following document and provide: 1) A one-sentence summary, 2) Key points (bullet list), 3) Action items or recommendations, 4) Questions this raises:\n\n[DOCUMENT]' },
    { id:'p10', title:'Generate Ideas', cat:'Creative', text:'Generate 20 creative, diverse, and actionable ideas for [TOPIC]. For each idea, provide a brief explanation of why it would work and how to execute it.' },
    { id:'p11', title:'Solve Math Problem', cat:'Math', text:'Solve the following math problem step by step. Show all working, explain each step clearly, and verify the answer: [PROBLEM]' },
    { id:'p12', title:'Write Story', cat:'Creative', text:'Write a compelling short story (1000-1500 words) with the following elements: Genre: [GENRE], Setting: [SETTING], Main character: [CHARACTER], Core conflict: [CONFLICT]. Make it engaging with vivid descriptions and natural dialogue.' },
  ];
}
function getDefaultWorkspaces() {
  const created = Date.now();   // one moment for the four: lists are put in order by it, and they came back from the account in another one
  return [
    { id:'ws1', name:'Personal', icon:'👤', desc:'Personal projects and conversations', created, convs:[] },
    { id:'ws2', name:'Work', icon:'💼', desc:'Professional tasks and analysis', created, convs:[] },
    { id:'ws3', name:'Research', icon:'🔬', desc:'Deep research and analysis', created, convs:[] },
    { id:'ws4', name:'Creative', icon:'🎨', desc:'Creative writing and brainstorming', created, convs:[] },
  ];
}


/* == SECURE AUTH == */
async function sha256(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join('');
}

/* ── PKCE (Proof Key for Code Exchange) - for the secure OAuth auth-code flow ──
   Generates a high-entropy verifier, stores it for the round-trip, and derives
   the S256 challenge. The verifier NEVER leaves the browser except in the final
   token-exchange call to our own backend; the challenge is what goes to Google.
   This is the production-safe replacement for implicit/token-in-URL flows. */
function _b64url(bytes){
  let s=''; const a=new Uint8Array(bytes); for(let i=0;i<a.length;i++) s+=String.fromCharCode(a[i]);
  return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function _randToken(len){ const a=new Uint8Array(len||32); crypto.getRandomValues(a); return _b64url(a); }
/* AMV-039: each OAuth attempt gets its OWN transaction, keyed by its random
   state and bound to the provider with an expiry. Concurrent flows (two tabs, or
   starting a second provider before finishing the first) can no longer overwrite
   each other's verifier/state, and a callback for one provider can't consume
   another's transaction. */
function _oauthTxPrune(){
  try{ const now=Date.now(); for(let i=localStorage.length-1;i>=0;i--){ const k=localStorage.key(i); if(k && k.indexOf('amv_oauthtx_')>-1){ try{ const t=JSON.parse(localStorage.getItem(k)||'{}'); if(!t.exp||t.exp<now) localStorage.removeItem(k); }catch(e){ localStorage.removeItem(k); } } } }catch(e){}
}
function _oauthTxStart(provider, verifier){
  const state=_randToken(16);
  try{ _oauthTxPrune(); saveStr('amv_oauthtx_'+state, JSON.stringify({ provider:String(provider||''), verifier:verifier||'', exp: Date.now()+10*60*1000 })); }catch(e){}
  return state;
}
function _oauthTxConsume(returnedState, expectedProvider){
  const st=String(returnedState||''); if(!st) return null;
  let tx=null; try{ tx=JSON.parse(loadStr('amv_oauthtx_'+st)||'null'); }catch(e){}
  try{ localStorage.removeItem(_scopeKey('amv_oauthtx_'+st)); }catch(e){}   // single-use
  if(!tx) return null;
  if(tx.exp && tx.exp < Date.now()) return null;                            // expired
  if(expectedProvider && tx.provider && tx.provider !== String(expectedProvider)) return null;  // provider mismatch
  return tx;
}
async function _pkceChallenge(provider){
  const verifier=_randToken(48);                       // 64-char high-entropy verifier
  const digest=await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge=_b64url(digest);
  const state=_oauthTxStart(provider, verifier);
  return { verifier, challenge, state, method:'S256' };
}
function _pkceConsume(returnedState, provider){
  const tx=_oauthTxConsume(returnedState, provider);
  return tx ? { ok:true, verifier:tx.verifier||'', state:String(returnedState||'') } : { ok:false, verifier:'', state:'' };
}
try{ window._pkceChallenge=_pkceChallenge; window._pkceConsume=_pkceConsume; window._oauthTxStart=_oauthTxStart; window._oauthTxConsume=_oauthTxConsume; }catch(e){}

function acctKey(email) {
  try{ return 'amv_a_'+btoa(unescape(encodeURIComponent(email.toLowerCase().trim()))).replace(/=/g,''); }
  catch(e){ return 'amv_a_'+email.toLowerCase().replace(/[^a-z0-9]/g,'_'); }
}
function convKey(email) {
  try{ return 'amv_cv_'+btoa(unescape(encodeURIComponent(email.toLowerCase().trim()))).replace(/=/g,''); }
  catch(e){ return 'amv_cv_'+email.toLowerCase().replace(/[^a-z0-9]/g,'_'); }
}
async function createAccount(name, email, password) {
  const em = email.toLowerCase().trim();
  const key = acctKey(em);
  const pwHash = await sha256(password+'::amv::'+em);
  const ini = name.split(' ').filter(Boolean).map(w=>w[0]).join('').toUpperCase().slice(0,2)||'??';
  const acct = { name, email:em, ini, pwHash, provider:'email', createdAt:Date.now() };
  localStorage.setItem(key, JSON.stringify(acct));
  return acct;
}
function findAccount(email) {
  const em = email.toLowerCase().trim();
  const raw = localStorage.getItem(acctKey(em));
  if (!raw) return null;
  try{ return JSON.parse(raw); }catch{ return null; }
}
async function verifyLogin(email, password) {
  const acct = findAccount(email);
  if (!acct) return null;
  // A password login requires a real password hash on the account. Accounts that
  // only ever signed in with Google have no pwHash - they must use Google (or set
  // a password first), never an arbitrary password through the email form.
  if (!acct.pwHash) return null;
  const hash = await sha256(password+'::amv::'+email.toLowerCase().trim());
  return hash===acct.pwHash ? acct : null;
}
function saveGoogleAccount(name, email) {
  const em = email.toLowerCase().trim();
  const key = acctKey(em);
  const existing = localStorage.getItem(key);
  if (existing) {
    // Same email already has an account (e.g. signed up with email/password).
    // This is the SAME person - link Google to it, don't create a second account.
    try{
      const acct = JSON.parse(existing);
      if(!acct.google){ acct.google = true; localStorage.setItem(key, JSON.stringify(acct)); }
      return acct;
    }catch{}
  }
  const ini = name.split(' ').filter(Boolean).map(w=>w[0]).join('').toUpperCase().slice(0,2)||'GU';
  const acct = { name, email:em, ini, pwHash:null, provider:'google', google:true, createdAt:Date.now() };
  localStorage.setItem(key, JSON.stringify(acct));
  try{ if(typeof AEGIS!=='undefined') AEGIS.log('signup_complete',{provider:'google'}); }catch(e){}
  return acct;
}
/* ── THE SHELF: archived, trashed and deleted chats ──────────────────────────

   Deleting a chat used to remove it from the list, and the list is what is
   synced - merged by id between devices. A chat deleted on the laptop was
   still on the phone, so the phone's next sync merged it straight back, and
   it reappeared everywhere. The server's own note on the merge says a
   deleted item can come back; on this list it always did.

   So a chat leaves the live list by being MARKED, not removed: archived,
   trashed (kept 30 days, restorable) or gone (a tombstone with no content,
   kept 90 days so a device that was offline for a while still learns of the
   delete). The merge already keeps the newest copy of each id, so the mark
   wins over a stale live copy with no new rule.

   Marked chats never sit in S.convs. Every screen that lists chats reads
   S.convs, and there are dozens of them; keeping the shelf apart means none
   of them can show a deleted chat by forgetting a filter. They rejoin the
   list only on the way to storage and sync, and are split off again on the
   way back. */
let _CONV_SHELF = [];
/* ── MEMORY'S TOMBSTONES (Nov 17, the owner: "make sure memory 100 percent
   works") ─────────────────────────────────────────────────────────────────

   The same fault the shelf above fixed for chats, still open on memory: the
   list is merged by id, so a memory deleted on the laptop was still on the
   phone, and the phone's next pull merged it back - then pushed it, as the
   device that had seen the latest version, and it was back everywhere.
   Forgetting something is the one memory action that has to be certain.

   So a deleted memory leaves a tombstone (its id, no text), newer than the
   memory, kept 90 days. Tombstones never sit in S.memory - every reader of it
   sees only what is remembered - and join the list only on the way to sync.
   Written ONLY where a person deletes (the Memory tab, Clear all, asking chat
   to forget), never by noticing the list got shorter: signing out empties it
   too, and that must not forget anything. */
/* The same is true of every list synced this way, so it is one mechanism:
   Recents (a deleted Build or Dev project) and saved prompts came back exactly
   like memory did. `kind` names the list; its tombstones are kept per account
   under amv_<kind>_gone. */
const _TOMB_MS = 90 * 864e5;
function _tombList(kind){
  const now = Date.now(), l = load('amv_' + kind + '_gone');
  return (Array.isArray(l) ? l : []).filter(t => t && t.id && now - (t.updated || 0) < _TOMB_MS);
}
function _tombAdd(kind, ids){
  const set = new Set((ids || []).filter(Boolean)); if(!set.size) return set;
  const now = Date.now();
  const tombs = _tombList(kind).filter(t => !set.has(t.id));
  set.forEach(id => tombs.push({ id, gone: true, text: '', updated: now }));
  try{ store('amv_' + kind + '_gone', tombs.slice(-2000)); }catch(e){ _logErr('sync.forget.' + kind, e); }
  return set;
}
/* The live list plus its tombstones, for the server and for the merge. */
function _withTombs(kind, live){
  const keep = (Array.isArray(live) ? live : []).filter(m => m && !m.gone);
  const ids = new Set(keep.map(m => m.id));
  return keep.concat(_tombList(kind).filter(t => !ids.has(t.id)));
}
/* A merged list in, the live items out; tombstones go back to their store. */
function _splitTombs(kind, list){
  const live = [], gone = [];
  for(const m of (list || [])){ if(!m) continue; (m.gone ? gone : live).push(m); }
  const now = Date.now();
  try{ store('amv_' + kind + '_gone', gone.filter(t => t.id && now - (t.updated || 0) < _TOMB_MS).slice(-2000)); }catch(e){ _logErr('sync.split.' + kind, e); }
  return live;
}
/* Moves on every forgetting, so an extraction that was asked before it is
   not kept after it (Build 16 audit AG-10): a model working from the old
   conversation could otherwise learn back what was just forgotten. */
let _memForgetEpoch = 0;
function _memForget(ids){
  const set = _tombAdd('memory', ids); if(!set.size) return;
  _memForgetEpoch++;
  S.memory = (Array.isArray(S.memory) ? S.memory : []).filter(m => m && !set.has(m.id));
}
try{ window._memForget = _memForget; }catch(e){}
const _SHELF_TRASH_MS = 30 * 864e5, _SHELF_GONE_MS = 90 * 864e5;
function _isShelved(c){ return !!(c && (c.archived || c.trashed || c.gone)); }
function _convTomb(c){ return { id: c.id, gone: true, title: '', msgs: [], created: c.created || 0, updated: Date.now() }; }
function _shelfPrune(list){
  const now = Date.now();
  return (list || []).map(c => (c.trashed && now - c.trashed > _SHELF_TRASH_MS) ? _convTomb(c) : c)
    .filter(c => !(c.gone && now - (c.updated || 0) > _SHELF_GONE_MS));
}
/* A stored or synced list in, the live chats out; the rest becomes the shelf.
   A temporary chat is never in a stored list, so it cannot arrive here. */
function _shelfSplit(list){
  const live = [], shelf = [];
  for(const c of (list || [])){ if(!c) continue; (_isShelved(c) ? shelf : live).push(c); }
  _CONV_SHELF = _shelfPrune(shelf);
  return live;
}
/* The live chats plus the shelf, for storage and sync. Temporary chats are
   left out here - this is the one door to both. */
function _convsForStore(live){
  const keep = (live || []).filter(c => c && !c.temp);
  const ids = new Set(keep.map(c => c.id));
  return keep.concat(_CONV_SHELF.filter(c => c && !ids.has(c.id)));
}
/* A chat nobody has written in, named, pinned or put in a project. It stays on the device that opened
   it: every opening of AMV makes one, they came back from the account by the dozen, and two devices
   that shared one wrote two conversations into it (Dec 23). */
function _untouchedChat(c){ return !!c && !(c.msgs || []).length && !c.updated && !c.titleAt && !c.starred && !c.wsId && !_isShelved(c); }
function loadUserConvs(email) {
  const key = convKey(email.toLowerCase().trim());
  const d = load(key);
  return Array.isArray(d) ? _shelfSplit(d) : null;
}
function saveUserConvs(email, convs) {
  if (!email||!Array.isArray(convs)) return;
  const key = convKey(email.toLowerCase().trim());
  try{
    const slim=_convsForStore(convs).map(cv=>({
      ...cv,
      msgs:(cv.msgs||[]).map(m=>{
        if(typeof m.c==='string') return m;
        return {...m, c:m.d||'[file attachment]'};
      }).slice(-40)
    }));
    store(key, slim);
  }catch(e){ if(_isQuotaErr(e)) _notifyStorageFull(); else console.warn('saveUserConvs error:',e); }
}

const _fails = {};

