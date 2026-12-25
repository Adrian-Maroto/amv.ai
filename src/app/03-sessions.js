/* ============================================================
   UNIFIED WORK SESSIONS  (Dev / Lab / Studio, etc.)
   Anything the user builds in a workspace tool is saved as a
   lightweight, resumable session and shown in Recents alongside
   conversations. Clicking one restores its exact state and jumps
   to the right tool. Stored per-user under amv_sessions.
   ============================================================ */
const SESSION_KINDS = {
  dev:    { label:'Coding', tab:'dev',    icon:'<path d="M16 18l6-6-6-6M8 6l-6 6 6 6"/>' },
  lab:    { label:'Coding', tab:'lab',    icon:'<path d="M10 2h4M12 2v6.5L7 19a1 1 0 0 0 .9 1.5h8.2A1 1 0 0 0 17 19l-5-10.5"/>' },
  studio: { label:'Studio', tab:'studio', icon:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/>' },
};
const _LAB_DEFAULT_CODE = "// AMV Lab - real execution.";  // prefix marker for "untouched" detection
let _SESSIONS = [];          // [{id, kind, title, updated, state}]
let _activeSession = {};     // { dev:id, lab:id, studio:id } - current session per kind
/* One debounce timer PER KIND. This used to be a single shared timer, so
   _sessTouch('studio') followed quickly by _sessTouch('dev') cancelled the
   Studio save entirely - Studio work silently never reached Recents. */
let _sessSaveTimers = {};

function _sessKey(){ const e=S.user&&S.user.email; return e ? 'amv_sessions' : 'amv_sessions_guest'; }
function _loadSessions(){
  try{ const v=load(_sessKey()); _SESSIONS = Array.isArray(v)?v:[]; }catch(e){ _SESSIONS=[]; }
  return _SESSIONS;
}
/* The one way the list is written: a project past a megabyte goes to this
   device's project store, and the list holds its pointer (big-project.js); a
   design keeps its words and its recent pages (_studioTrim), so one saved
   before that was so gets smaller the next time anything is. */
function _sessStore(){
  for(const s of _SESSIONS) if(s && s.kind==='studio') ((s.state||{}).artifacts||[]).forEach(_studioTrim);
  return store(_sessKey(), window._bpOut ? window._bpOut(_SESSIONS) : _SESSIONS);
}
const _SAVED={ at:0, bad:0 };
try{ window._SAVED=_SAVED; }catch(e){}
function _persistSessions(){
  try{
    _SESSIONS.sort((a,b)=>(b.updated||0)-(a.updated||0));
    /* EVERY SESSION IS KEPT (Build 21 audit AMV21-18). This cut the list to
       60, and a session is the work itself - a Dev project's files, a Lab's
       code - not an entry in a recents index, so the 61st save deleted the
       oldest project from this device without a word. Lists that show them
       limit what they DRAW; storage keeps them all. When the device is out of
       room, the save fails loudly (_notifyStorageFull) instead of choosing
       what to throw away. */
    /* When it last worked, and whether the last try did (A084, shown in Coding). */
    if(_sessStore()) _SAVED.at=Date.now(), _SAVED.bad=0; else _SAVED.bad=1;
    // Recents/Dev/Lab aren't AMVState keys, so tell the sync layer explicitly.
    try{ window.dispatchEvent(new Event("amv:sessions-changed")); }catch(e){}
  }catch(e){ if(_isQuotaErr(e)) _notifyStorageFull(); }
}
/* The <title> of what was built, when it names something: the entry page
   first, then any page. Placeholders a template leaves are not names. */
function _sessMadeTitle(project){
  try{
    const paths=Object.keys(project||{}).filter(p=>/\.html?$/i.test(p)).sort((a,b)=>(/(^|\/)index\.html?$/i.test(b)?1:0)-(/(^|\/)index\.html?$/i.test(a)?1:0));
    for(const p of paths){
      const m=/<title[^>]*>([^<]{2,80})<\/title>/i.exec(String((project[p]&&project[p].content)||''));
      const t=m&&m[1].replace(/&amp;/g,'&').replace(/&#39;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
      if(t && !/^(document|untitled|index|home|my\s(app|site|page|website)|react app|vite app|new page)$/i.test(t)) return t.slice(0,42);
    }
  }catch(e){}
  return '';
}
function _sessTitleFor(kind, state, was){
  try{
    if(kind==='dev'){
      /* NAMED BY WHAT WAS MADE (owner, Dec 15, suggestion 23): the page's own
         title once there is one - "Rosa Bakery", not "Make a bakery site
         with a me..." - and the first thing typed until then. A name the
         person gave, or a repository's, still wins. */
      if(state.name) return String(state.name).slice(0,42);
      const made=_sessMadeTitle(state.project);
      if(made) return made;
      /* Past its latest forty turns the first request is no longer here to be
         read, and the project was renamed after whatever came forty turns
         later. It keeps the name it has. */
      if(state.cut>0 && was) return was;
      const firstUser=(state.log||[]).find(l=>l.role==='user'&&l.text);
      if(firstUser) return firstUser.text.slice(0,42);
      if(state.name||state.activePath) return state.name||state.activePath.split('/').pop();
    }
    if(kind==='lab'){
      const c=(state.code||'').split('\n').find(l=>l.trim()&&!l.trim().startsWith('//'));
      if(c) return c.trim().slice(0,42);
    }
    if(kind==='studio'){
      /* As a Coding project is: by its first design's own title, or what was
         first asked for. It took the latest change's words, so a coffee shop
         was called "Add a price list" (found Dec 21). */
      const a=(state.artifacts||[]).find(x=>x&&x.html)||(state.artifacts||[])[0];
      const made=a&&_sessMadeTitle({'index.html':{content:a.html}}); if(made) return made;
      const first=a&&((a.before||[])[0]||(a.history||[])[0]);
      if(first&&first.brief) return first.brief.slice(0,42);
      if(a&&a.brief) return a.brief.slice(0,42);
      if(a&&a.name) return a.name;
    }
  }catch(e){}
  return (SESSION_KINDS[kind]?.label||'Project');
}
/* THE LATEST FORTY TURNS TRAVEL WITH THE PROJECT; the ones before them move to
   this device's project store (big-project.js) and are let go here only once
   they are there (`_DEV.kept`) - so closing the tab in between loses nothing.
   A device whose store does not work keeps 120, and the count of what was let
   go is said above the conversation (Build 26 A083). */
const DEV_TURNS=40, DEV_TURNS_MAX=120;
const _devTurnN=(m)=>(m&&m.gap)||1;   // a gap stands for the turns another device has
function _devTurnsOut(){
  const log=_DEV.log||[]; let k=0, cut=_DEV.logCut|0;
  while(k<log.length-DEV_TURNS && (k<log.length-DEV_TURNS_MAX || cut<(_DEV.kept|0))){ cut+=_devTurnN(log[k]); k++; }
  return { log:log.slice(k), cut };
}
function _devOlderKeep(id){
  const old=(_DEV.log||[]).slice(0,-DEV_TURNS), base=_DEV.logCut|0; if(!old.length) return;
  const to=base+old.reduce((n,m)=>n+_devTurnN(m),0);
  _lazyLoad('big-project.js',()=>!!window._bpTurnsKeep).then(k=>k&&window._bpTurnsKeep(id,base,old)).then(ok=>{ if(ok && _activeSession.dev===id && (_DEV.kept|0)<to) _DEV.kept=to; });
}
const _devChars=(proj)=>{ let n=0; for(const k in proj||{}) n+=String((proj[k]||{}).content||'').length; return n; };
function _sessSnapshot(kind){
  try{
    /* deploySlug is saved WITH the session (Build 20 audit L20-01): it is
       which site this build publishes to, and it belongs to this build only. */
    if(kind==='dev')    return { ..._devTurnsOut(), ...(_DEV.projectRef?{projectRef:_DEV.projectRef}:{}), lang:_DEV.lang, project:_DEV.projectRef?Object.assign({},_DEV.project):_DEV.project, activePath:_DEV.activePath, curCode:_DEV.curCode, curLang:_DEV.curLang,
                                 deploySlug:_DEV.deploySlug||'', deployedOnce:!!_DEV.deployedOnce, name:_DEV.name||'', gh:_DEV.gh||null, fromDesign:_DEV.fromDesign||null, handoff:_DEV.handoff||null, view:Object.assign({},_DEV.view,{panel:_DEV.txPanel||''}) };
    if(kind==='lab')    return { lang:_LAB.lang, code:_LAB.code, files:_LAB.files||[], chat:(_LAB.chat||[]).slice(-30), deploySlug:_LAB.deploySlug||'' };
    if(kind==='studio') return { artifacts:_STUDIO.artifacts, activeId:_STUDIO.activeId, prompt:_STUDIO.prompt };
  }catch(e){}
  return {};
}
function _sessHasContent(kind, snap){
  try{
    if(kind==='dev')    return snap.cut>0 || (snap.log||[]).some(l=>l.role==='user') || Object.keys(snap.project||{}).length>0 || !!snap.curCode;
    if(kind==='lab')    return !!(snap.code && snap.code.trim() && !snap.code.trim().startsWith(_LAB_DEFAULT_CODE));
    if(kind==='studio') return (snap.artifacts||[]).some(a=>a.html || a.brief);
  }catch(e){}
  return false;
}
/* Written down: the one place a workspace becomes a saved session. */
/* `hold`: the first words of a request that waits (waiting.js). A project it belongs to is there from then on, with nothing in it yet. Returns its id. */
function _sessSave(kind, hold){
  /* FILES MADE WHERE THE PROJECT'S OWN ARE NOT ARE A PROJECT OF THEIR OWN
     (found Dec 21). Its files are on another device and only the conversation
     is here; saved over it, one new file would be the newest copy of the whole
     project, and replace the real one on the device that has it. */
  if(kind==='dev' && _DEV.filesAt==='away' && Object.keys(_DEV.project||{}).length){
    const was=_SESSIONS.find(s=>s.id===_activeSession.dev);
    _DEV.name=(String((was&&was.title)||_DEV.name||'').slice(0,38)+' (2)').trim();
    _DEV.projectRef=null; _DEV.filesAt=''; _activeSession.dev='';
    toast(T('Saved as a separate project, so the one on your other device is not changed.'),'info',7000);
  }
  const snap=_sessSnapshot(kind), bare=!_sessHasContent(kind, snap);
  if(bare && !hold) return;
  let id=_activeSession[kind];
  let rec=id ? _SESSIONS.find(s=>s.id===id) : null;
  if(!rec){
    id='sess_'+Date.now().toString(36)+_rid(3);
    rec={ id, kind, title:'', updated:0, state:{} };
    _SESSIONS.push(rec);
    _activeSession[kind]=id;
  }
  rec.state=snap;
  rec.title=rec.userTitle||(bare ? String(hold).slice(0,42) : _sessTitleFor(kind, snap, rec.title));
  rec.updated=Date.now();
  /* A project past a megabyte goes to the device's project store, so what puts
     it there is fetched before it is saved: saved without it, one repository
     filled the five megabytes every chat on this device shares. */
  if(kind==='dev' && !window._bpOut && _devChars(snap.project)>1000000) _lazyLoad('big-project.js',()=>!!window._bpOut).then(_persistSessions);
  else _persistSessions();
  if(kind==='dev') _devOlderKeep(id);
  try{ renderHist(); }catch(e){}
  return id;
}
function _sessTouch(kind){
  if(!SESSION_KINDS[kind]) return;
  clearTimeout(_sessSaveTimers[kind]);
  _sessSaveTimers[kind]=setTimeout(()=>_sessSave(kind), 700);
}
function _sessNew(kind){ _activeSession[kind]=''; }
// Save the active session for a kind RIGHT NOW (no debounce). Used when the
// user navigates away from a tool, so nothing is ever lost mid-debounce.
function _sessFlush(kind){
  if(!SESSION_KINDS[kind]) return;
  clearTimeout(_sessSaveTimers[kind]);   // only this kind's pending save
  try{ _sessSave(kind); }catch(e){ _logErr('sessions.flush', e); }
}
// Called when leaving a workspace tool: flush its work to Recents, then clear
// the active pointer so the NEXT visit starts a fresh session automatically
// (the just-saved work stays available in Recents to resume anytime).
function _sessLeave(kind){
  _sessFlush(kind);
  _activeSession[kind]='';
}
try{ window._sessFlush=_sessFlush; window._sessLeave=_sessLeave; }catch(e){}

/* THE SAVE THAT WAS MISSING WAS THE ONE FOR CLOSING THE TAB.

   _sessTouch debounces at 700ms and _sessFlush runs when you switch tabs, so
   everything was covered except the way people actually stop: closing it. The
   last change made before that goes nowhere - no error, no warning, and no way
   to tell afterwards which edit was the one that did not survive.

   `pagehide` rather than `beforeunload`: beforeunload is unreliable on mobile
   and is not fired when a phone discards a backgrounded tab, which is the
   commonest way a session on a phone ends. `visibilitychange` to hidden is the
   one that always arrives - switching apps, locking the screen, swiping away -
   so both are listened for and the flush is idempotent, writing the same
   snapshot twice rather than risking neither.

   Flushing all three kinds rather than the current tab: state is kept across
   tab switches now, so work can be sitting in a tool nobody is looking at. */
function _sessFlushAll(){
  try{ for(const k of Object.keys(SESSION_KINDS)) _sessFlush(k); }catch(e){}
}
try{ window._sessFlushAll=_sessFlushAll; }catch(e){}
/* THE SYNC PUSH GOES WITH IT, for exactly the reasons written above this.

   `_sessFlushAll` saves to this device. That is half the job: the other half
   is telling the server, and the server is told by a push debounced 1.2
   seconds. Closing the tab or backgrounding the app inside that window meant
   the work was saved here and nowhere else - and the next device to sign in
   saw an account missing whatever was done in the last second and a bit,
   every single time.

   Ordered deliberately: the local save first, then the push, because the push
   collects what the save has just written. */
function _flushEverything(){
  try{ _sessFlushAll(); }catch(e){}
  try{ _streamSaveFlush(); }catch(e){}
  try{ if(typeof AMVSync !== 'undefined' && AMVSync.flush) AMVSync.flush(); }catch(e){}
}
try{ window._flushEverything=_flushEverything; }catch(e){}
try{
  window.addEventListener('pagehide', _flushEverything);
  document.addEventListener('visibilitychange', ()=>{
    if(document.visibilityState==='hidden') _flushEverything();
  });
}catch(e){}
// Reset a tool's live state to empty (after its work was saved to Recents).
let _resumingSession=false;
/* WHAT A RESET MEANS, WRITTEN AS WHAT SURVIVES RATHER THAN WHAT IS CLEARED.

   This used to name the fields to clear, and it drifted the way that always
   drifts: a field added later was simply not in the list, and nothing said so.
   Two real defects came out of exactly that gap.

     - `deploySlug` survived a new session, so building a different app and
       publishing it REPLACED the previous app at its own public address.
     - `lastHTML` survived a sign-out. `_devDeploy` falls back to it when the
       project is empty, so the next person to sign in on that browser could
       press Deploy on a blank screen and publish the PREVIOUS ACCOUNT'S work
       to a public URL - at the previous account's slug, overwriting their site.
       `_wipeAccountState` exists to stop precisely that; it just did not know
       about the field.

   So the defaults are declared, and a reset restores them wholesale. A field
   added tomorrow is cleared by default and has to be added to KEEP on purpose
   to survive - which is the safe direction for it to fail in. Guarded by
   tests/e2e/a-reset-really-resets, which enumerates every field assigned
   anywhere and fails on one that is in neither list. */
const _TOOL_DEFAULTS = {
  /* `compact` is the running brief of THIS session's conversation. A new
     session has no earlier turns, so carrying one over would hand the model a
     summary of work the person has just walked away from and describe it as
     what is going on now. Declared here because the reset check demands every
     field be one or the other, which is how it was caught the day it was
     added rather than as a confused answer months later. */
  /* `atHome` is the same view intent Studio declares below: somebody pressed
     "All builds" and wants the list rather than the project they just left. A
     new build has no project to return to, so it resets with the rest.

     Declared here because the reset check requires every _DEV field to be one
     or the other - and it caught this one within the hour of it being added,
     which is the entire point of that check. */
  /* `queue` is what somebody typed while a build was running and `stop` is the
     flag that ends the current one (`ctrl` cancels its request in the air). All
     three belong to the turn in progress and to
     nothing else: a queued message carried into a new session would be sent at
     work it was never about, and a `stop` left true would end the next build
     the moment it started, looking exactly like a product that does not work.
     The reset check is what required this line, the same hour the fields were
     added. */
  /* `problems` and the three `turn*` fields are what the running preview
     reported and when the last turn began and ended (code-view.js). They are
     about this session's app: carried over, a new build would open with the
     last one's errors and could be told a change broke something it never
     ran. */
  dev: { log:[], project:{}, activePath:'', curCode:'', curLang:'', curRun:null, logCut:0, view:null, txPanel:'',
         /* Where this project's files and its earlier turns are when they are
            not in the page (_devReadBack below). */
         projectRef:null, filesAt:'', older:null, kept:0, opening:null,
         deploySlug:'', deployedOnce:false, lastHTML:'', name:'', files:[], gh:null, fromDesign:null,
         handoff:null, dirHandle:null, usingWorkspace:false, busy:false,
         compact:null, atHome:false, stop:false, ctrl:null,
         problems:[], turnStartedAt:0, turnEndedAt:0, turnNote:null, assets:{}, assetsFor:'' },
  /* `atHome` is the same view intent Dev declares above and Studio below, and
     Lab is the one of the three that did not have it until the sidebar's Build
     entry needed a way home that does not delete somebody's code. A new session
     has nothing to return to, so it resets with the rest - and the reset check
     is what required this line, within the hour of the field being added. */
  lab: { code:'', files:[], chat:[], busy:false, deploySlug:'', atHome:false },
  /* atHome is view intent, not a device setting: it records that somebody
     pressed "Studio home" and wants the hero rather than the canvas they just
     left. A new session has no canvas to return to, so it resets with the
     rest. Declared here because the reset check requires every _STUDIO field
     to be one or the other - which is how this was caught the moment it was
     added, rather than as a stale screen months later. */
  /* `openWip` is the other half of the same intent: a design that has been
     RESUMED is open even though nothing has been generated for it yet. It
     resets with everything else, because a new session has no design in
     progress - and leaving it set would open a canvas for artifacts the next
     session does not have. */
  studio: { artifacts:[], activeId:'', prompt:'', html:'', history:[], atHome:false, openWip:false },
};
/* `lang` is a preference, not work - somebody who writes Python should not have
   to say so again every session. `sessId` is owned by the session machinery,
   which assigns it before this runs. */
const _TOOL_KEEP = { dev:['lang','sessId'], lab:['lang','sessId'], studio:['sessId'] };
function _toolStateObj(kind){
  return kind==='dev' ? (typeof _DEV!=='undefined'?_DEV:null)
       : kind==='lab' ? (typeof _LAB!=='undefined'?_LAB:null)
       : kind==='studio' ? (typeof _STUDIO!=='undefined'?_STUDIO:null) : null;
}
function _resetToolState(kind){
  try{
    const obj = _toolStateObj(kind), def = _TOOL_DEFAULTS[kind];
    if(!obj || !def) return;
    for(const k of Object.keys(def)){
      const v = def[k];
      obj[k] = Array.isArray(v) ? [] : (v && typeof v === 'object') ? {} : v;
    }
  }catch(e){}
}
try{ window._TOOL_DEFAULTS=_TOOL_DEFAULTS; window._TOOL_KEEP=_TOOL_KEEP; }catch(e){}
/* WHAT A CODING SESSION KEEPS IN THIS DEVICE'S PROJECT STORE, READ BACK
   (big-project.js): its files when they are past a megabyte, and the turns
   before its latest forty. `filesAt` says how that went - 'reading', 'away'
   (they are on another device), 'failed' (they could not be read just now) or
   '' - and the note above the conversation says it in words. */
function _devReadBack(id){
  if(_DEV.projectRef) _DEV.filesAt='reading';
  const paint=()=>{ if(_activeSession.dev===id && window._devNotes) window._devNotes(); };
  return (_DEV.opening=_lazyLoad('big-project.js',()=>!!window._bpIn).then(async k=>{
    const at=k ? await window._bpIn(id) : 'failed', older=k ? await window._bpTurnsGet(id) : null;
    if(_activeSession.dev!==id) return;
    _DEV.filesAt=_DEV.projectRef ? at : '';
    _DEV.older=older && older.filter(t=>t.n<_DEV.logCut);
    _DEV.opening=null; paint();
  }).catch(e=>{ _logErr('project.readback', e); if(_activeSession.dev!==id) return; _DEV.filesAt=_DEV.projectRef?'failed':''; _DEV.opening=null; paint(); }));
}
async function _sessStopThenResume(k, id){
  const st = _toolStateObj(k); if(!st) return;
  try{ st.stop = true; }catch(e){}
  try{ if(typeof _agentStop === 'function') _agentStop(); }catch(e){}
  for(let i = 0; i < 100 && (st.busy || (typeof _AGENT !== 'undefined' && _AGENT && _AGENT.running)); i++) await new Promise(r => setTimeout(r, 100));
  if(st.busy){ try{ toast(T('The build has not stopped yet. Try again in a moment.'), 'error', 5000); }catch(e){} return; }
  _sessResume(id);
}
/* `behind`: under the Settings window, after a refresh - it is opened there and Settings stays. */
function _sessResume(id, behind){
  const rec=_SESSIONS.find(s=>s.id===id); if(!rec) return;
  /* Handed-over work: bring in what the other person did since (12-handoff.js). */
  if(rec.ho){ try{ _hoPullInto(id); }catch(e){ try{ console.error('AMV: handed-over work could not be refreshed', e); }catch(_){} } }
  const k=rec.kind, st=rec.state||{};
  /* ONE RUNNING TURN PER WORKSPACE (Build 20 audit B20-C08). A build, a Lab
     turn or a design still being written belongs to the session it started
     in; opening another session of the same kind under it let the late
     result land in the one now open. Until each run carries its own state,
     the switch is refused while one runs, and the person is told why. */
  const _st0 = _toolStateObj(k);
  if(_activeSession[k] !== id && _st0 && (_st0.busy || (k==='studio' && _st0.generating))){
    /* A way through, not a dead end (Build 21 audit AMV21-19, partly): a
       build that can be stopped is offered "Stop it and open this one" - the
       running turn is stopped, its session written down when it has settled,
       and then the other opens. Running two at once needs each run to carry
       its own state; until then this is the honest choice. */
    if(k === 'dev' && typeof confirmDestructive === 'function'){
      confirmDestructive(T('Stop the build that is running?'),
        T('A build is still running in the project that is open. Stop it to open this one - what it has done so far is kept.'),
        () => _sessStopThenResume(k, id), { confirm: T('Stop and open') });
      return;
    }
    try{ toast(T('A build is still running here. Stop it, or wait for it to finish, before opening another.'), 'info', 4500); }catch(e){}
    return;
  }
  /* The session being replaced is written down first, even within one kind
     (L20-02): the 700ms save had not run yet, so its last edit was lost. */
  if(_activeSession[k] && _activeSession[k] !== id){ try{ _sessFlush(k); }catch(e){} }
  // If we're currently in a different workspace tool, save & reset it first so
  // its work isn't lost when we jump away to resume this session.
  try{
    const cur=_wsKind();
    /* Same rule when jumping straight from one tool to another: the one being
       left is written down, not wiped. Resuming somebody's design is no reason
       to throw away the project they had open. */
    if(cur && cur!==k){ _sessFlush(cur); }
  }catch(e){}
  _resumingSession=true;   // prevent setTab's leave-hook from wiping what we restore
  _activeSession[k]=id;
  /* EVERYTHING ELSE STARTS EMPTY (L20-01). Only some fields were restored,
     so the rest - the site the last build published to, its name, its
     problems - carried into this one, and publishing B updated A's site. */
  _resetToolState(k);
  try{
    if(k==='dev'){
      _DEV.deploySlug = st.deploySlug||''; _DEV.deployedOnce = !!st.deployedOnce; _DEV.name = st.name||''; _DEV.gh = st.gh||null; _DEV.fromDesign = st.fromDesign||null; _DEV.handoff = st.handoff||null;
      _DEV.log = Array.isArray(st.log)?st.log:[];
      _DEV.logCut = _DEV.kept = st.cut|0;   // the turns before these: _devReadBack finds them (A083)
      _DEV.lang = st.lang||'js';
      _DEV.project = Object.assign({}, st.project);   // a copy: what is made here reaches the saved one when it is saved
      _DEV.projectRef = st.projectRef||null;
      /* A session saved by a device that did not have its files may have lost
         the pointer to them (before Dec 21 a look on a phone did that), so an
         empty project is looked for as well. `noFiles`: the person removed them. */
      if(st.projectRef || st.cut>0 || (!Object.keys(_DEV.project).length && !st.noFiles)) _devReadBack(id);
      _DEV.activePath = st.activePath||'';
      /* How it was being looked at - panel, place in the conversation, split (A080; code-view.js). */
      _DEV.view = st.view ? Object.assign({}, st.view, { back:1 }) : null; _DEV.txPanel = (st.view && st.view.panel) || '';
      _DEV.curCode = st.curCode||''; _DEV.curLang = st.curLang||'';
    } else if(k==='lab'){
      _LAB.lang = st.lang||'js'; _LAB.deploySlug = st.deploySlug||'';
      if(st.code!=null) _LAB.code = st.code;
      _LAB.files = Array.isArray(st.files)?st.files:[];
      _LAB.chat  = Array.isArray(st.chat)?st.chat:[];
    } else if(k==='studio'){
      _STUDIO.artifacts = Array.isArray(st.artifacts)?st.artifacts:[];
      _STUDIO.activeId = st.activeId||( _STUDIO.artifacts[0]?_STUDIO.artifacts[0].id:'' );
      _STUDIO.prompt = st.prompt||'';
    }
  }catch(e){}
  /* OPENING SOMETHING IS LEAVING HOME.

     Both Dev and Studio have a flag saying "show me the list, not the work",
     and resuming a session restored the work while leaving that flag set - so
     picking a build off the home page loaded it and then kept the home page
     over the top of it. The work was there; the screen said otherwise.

     Studio's own open path has said `atHome=false` since it was written. The
     resume path is a second door into the same room and never learned it. */
  try{
    if(k==='dev' && typeof _DEV!=='undefined') _DEV.atHome=false;
    if(k==='studio' && typeof _STUDIO!=='undefined'){ _STUDIO.atHome=false; _STUDIO.openWip=true; }
    /* Lab has the flag now too, and resuming is the other door into the room. */
    if(k==='lab' && typeof _LAB!=='undefined') _LAB.atHome=false;
  }catch(e){}
  const tab=SESSION_KINDS[k]?.tab||'chat';
  try{ _WS_HOME[k==='studio'?'studio':'script']=false; }catch(e){}
  if(behind && _wsUnder===(k==='studio'?'studio':'script')) renderBuildView(); else setTab(tab);
  _resumingSession=false;
}
/* THE PROJECT STORE IS SHARED BY EVERYBODY WHO USES THIS BROWSER (found Dec
   21: the second person to open Coding erased the first one's large projects,
   and erasing the device left them all behind). It holds, by session id, a
   large project's files, a project's pictures ("a:") and its earlier turns
   ("t:"). These two are here rather than in big-project.js because deleting
   and erasing must not depend on fetching anything.

   Every session any account on this device lists. It throws when a list cannot
   be read, and then nothing may be called a stray. */
function _projLive(){
  const ids=new Set();
  for(let i=0;i<localStorage.length;i++){
    const k=localStorage.key(i);
    /* One kept aside because it would not read names projects nobody else can
       vouch for, so it counts as a list that cannot be read. */
    if(/(^|\|)amv_sessions(_guest)?~unread/.test(k)) throw new Error('a list of projects on this device could not be read');
    if(/(^|\|)amv_sessions(_guest)?$/.test(k)) (JSON.parse(localStorage.getItem(k))||[]).forEach(s=>s&&ids.add(s.id));
  }
  return ids;
}
/* Everything the store holds for the sessions `gone` names, removed. */
function _projDrop(gone){
  return new Promise(res=>{
    if(typeof indexedDB==='undefined'){ res(); return; }
    const r=indexedDB.open('amv-projects',1);
    r.onupgradeneeded=()=>r.transaction.abort();   // nothing was ever kept here, so nothing is made
    r.onerror=e=>{ e.preventDefault(); res(); };
    r.onsuccess=()=>{
      const db=r.result, t=db.transaction('p','readwrite'), o=t.objectStore('p'), q=o.getAllKeys();
      q.onsuccess=()=>q.result.forEach(k=>{ if(gone(String(k).replace(/^[at]:/,''))) o.delete(k); });
      t.oncomplete=()=>{ db.close(); res(); };
      t.onabort=()=>{ db.close(); _logErr('projects.drop', t.error); res(); };
    };
  });
}
/* A project whose only request waited to be sent and was taken out: there is nothing in it to keep. */
function _sessBare(id){
  const s=_SESSIONS.find(x=>x&&x.id===id); if(!s || _waits(id)) return;
  if(_sessHasContent(s.kind, _activeSession[s.kind]===id ? _sessSnapshot(s.kind) : s.state)) return;
  try{ _tombAdd('sessions', [id]); }catch(e){ _logErr('sessions.bare', e); }
  _SESSIONS=_SESSIONS.filter(x=>x!==s); if(_activeSession[s.kind]===id) _activeSession[s.kind]='';
  _persistSessions(); renderHist();
}
function _sessDelete(id){
  /* What waits to be sent in it goes with it. */
  const had=_SESSIONS.find(s=>s.id===id); _waitDrop(id); ((had&&had.state&&had.state.artifacts)||[]).forEach(a=>{ if(a){ _waitDrop(a.id); _studioStop(a.id); } });
  /* Remembered as deleted, so another device's copy cannot bring it back. */
  try{ _tombAdd('sessions', [id]); }catch(e){ _logErr('sessions.forget', e); }
  _SESSIONS = _SESSIONS.filter(s=>s.id!==id);
  _projDrop(x=>x===id);
  /* DELETED MEANS GONE FROM THE SCREEN TOO (Build 20 audit L20-03). The open
     workspace still held the deleted session's work, so the next save - the
     700ms one, or leaving the tab - wrote it straight back under a new id.
     Its pending save is cancelled, a running turn is told to stop, and the
     workspace is emptied, so there is nothing left to write. */
  Object.keys(_activeSession).forEach(k=>{
    if(_activeSession[k]!==id) return;
    _activeSession[k]='';
    try{ clearTimeout(_sessSaveTimers[k]); }catch(e){}
    const o = _toolStateObj(k);
    try{ if(o && o.busy){ o.stop = true; if(o.ctrl && o.ctrl.abort) o.ctrl.abort(); } }catch(e){}
    _resetToolState(k);
    /* Redrawn, so an editor still showing the deleted work cannot be typed
       into and saved back. Same tab: no leave step runs. */
    try{ if(S.tab && SESSION_KINDS[k] && SESSION_KINDS[k].tab === S.tab) setTab(S.tab); }catch(e){}
  });
  _persistSessions();
  try{ renderHist(); }catch(e){}
}
try{ window._sessResume=_sessResume; window._sessDelete=_sessDelete; window._sessNew=_sessNew; window._sessTouch=_sessTouch; }catch(e){}

function chkRate(email) {
  const k = email.toLowerCase();
  const a = _fails[k];
  if (!a||a.n<10) return true;
  const sec = (Date.now()-a.t)/1000;
  if (sec>=60){ _fails[k]={n:0,t:0}; return true; }
  return Math.ceil(60-sec);
}
function logFail(email) { const k=email.toLowerCase(); _fails[k]=_fails[k]||{n:0,t:0}; _fails[k].n++; _fails[k].t=Date.now(); }
function clearFails(email) { delete _fails[email.toLowerCase()]; }

function loginUser(acct) {
  if(_pageTaken(acct)) return;
  S.user = { name:acct.name, email:acct.email, ini:acct.ini, provider:acct.provider||'email' };
  store('amv_user', S.user);
  /* Before anything reads a profile key. These used to be device-wide, so on a
     shared machine the second account inherited the first person's nickname,
     job and custom instructions - and those go into the system prompt. */
  try{ _migrateScopedKeys(acct.email); }catch(e){}
  clearFails(acct.email);
  const uc = loadUserConvs(acct.email);
  if (uc && uc.length) {
    S.convs = uc;
    S.cur = _openingChatId(S.convs);
  } else {
    S.convs = [newConvObj()];
    S.cur = S.convs[0].id;
  }
  S.memory = load('amv_memory')||load('amv_mem')||[];
  _loadSessions();
  S.prompts = load('amv_pl')||getDefaultPrompts();
  S.workspaces = _loadWorkspaces();
  S.mk = loadStr('amv_mk');
  closeOvr();
  goApp();
  // If they typed a message before signing in, send it now automatically.
  _sendPendingMessage();
  // First-run onboarding popup removed per product direction - it read as an
  // intrusive modal on sign-in. Mark onboarded so nothing re-triggers it.
  try{ saveStr('amv_onboarded','1'); }catch(e){}
  // if a backend session exists, pull the user's data from the server and keep it synced
  _syncBootstrap();
  try{ _arrivalReport(); }catch(e){}
  /* A sign-in asked for mid-task: reload what the old session could not
     fetch, and finish the thing that was interrupted. */
  try{ if(typeof connReload==='function' && window.AMV_API && AMV_API.live) connReload(); }catch(e){}
  /* And the apps signed in to by name (Notion, Canva...). That list is asked
     once per account, so a failed ask made before this sign-in - same account,
     same answer to "have I asked?" - was never repeated, and those apps read
     as not connected until the page was reloaded. */
  try{ if(typeof rmcpReload==='function' && window.AMV_API && AMV_API.live) rmcpReload().then(ch=>{ if(ch && typeof _paintIntegrations==='function') _paintIntegrations(); }).catch(()=>{}); }catch(e){}
  try{ _afterSignInAgain(acct.email); }catch(e){}
}
/* SYNC STARTED IN ONE PLACE, AND IT WAS THE WRONG ONE.

   This lived at the end of loginUser, which runs when somebody types their
   password or comes back from Google - and NOWHERE ELSE. A returning visit
   does not go through it: the session is restored straight from storage while
   the app is loading, exactly as the comment in 02-state says. So for every
   ordinary visit after the first, `AMVSync.start()` was never called, nothing
   subscribed to changes, and no pull ever ran.

   That is the whole of "it doesn't save no matter where I log in". Not a
   merge bug and not a server bug: on the visits people actually make, the
   sync layer was never switched on. Work done on the laptop never left it,
   and work done on the phone never arrived - and because it DID work in the
   session where you signed in, it looks intermittent.

   Two things happen here and the order matters.

   PULL first, because it is what merges the two sides; what this device holds
   and what the server holds become one list before either is written back.

   PUSH after, because a push is only ever SCHEDULED by a change, through the
   subscriptions start() installs below. Everything already on this device was
   written before anything was listening, so without this nothing would ever
   send it. On a new account, where the server has nothing, that is the whole
   of somebody's history sitting on one device permanently.

   Called from both doors - a fresh sign-in and a restored session - and it
   runs once per session either way. The flag is cleared on sign-out so the
   next account starts clean. start() is separately idempotent: its
   subscriptions are permanent, and a second set would double every push. */
/* True from opening until the account's copy has answered (Build 26 A180): an
   empty list means nothing yet, not that there is nothing. */
let _syncBooted = false, _syncWaiting = false;
function _syncAnswered(){ if(!_syncWaiting) return; _syncWaiting = false; if(S.tab === 'dashboard') renderDashboard(); }
function _syncBootstrap(){
  try{
    if(_syncBooted) return false;
    if(typeof AMVSync === 'undefined' || !AMVSync.enabled()) return false;
    _syncBooted = _syncWaiting = true;
    AMVSync.pull().then(pulled=>{
      /* The pull repaints what changed itself; a second, unconditional
         repaint here rebuilt the open screen again for nothing. */
      if(pulled){ try{ updateSbUser&&updateSbUser(); }catch(e){} }
      try{ AMVSync.push(); }catch(e){}
    }).catch(e=>{ try{ _logErr('sync.bootstrap', e); }catch(_e){} }).then(_syncAnswered);
    AMVSync.start();
    return true;
  }catch(e){ try{ _logErr('sync.bootstrap', e); }catch(_e){} return false; }
}
try{ window._syncBootstrap=_syncBootstrap; }catch(e){}
function newConvObj(title) {
  return { id:'c'+Date.now()+_rid(4), title:title||'New Conversation', msgs:[], model:'auto', starred:false, created:Date.now() };
}

/* "PLEASE COMPLETE THE VERIFICATION" IS THE WRONG THING TO SAY TO SOMEBODY
   WITH NO VERIFICATION IN FRONT OF THEM.

   The server refuses with `captcha_required` when it wanted a token and got
   none. That refusal is the only moment anything in this system KNOWS a
   verification was expected - which is the fact that separates "this
   deployment has no captcha" from "it has one and this browser could not
   produce a token", and the two are indistinguishable everywhere else.

   So the correction happens here rather than at mount time. Mounting has to
   guess; this does not. If the widget is absent or failed AND the server has
   just said it required one, the person is told what actually happened instead
   of being asked for something that is not on their screen.

   Deliberately narrow: with a working widget on screen the message is left
   exactly as it was, because then "complete the verification" is correct
   advice and there is a box to complete. */
function _captchaUnusable(){
  try{
    const box=document.getElementById('a-turnstile');
    if(!box) return true;                                  // never rendered
    if(box.dataset && box.dataset.failed) return true;     // said so itself
    if(box.style.display==='none') return true;            // hidden: no key
    return !box.dataset || !box.dataset.rendered;          // present but never drew
  }catch(e){ return false; }
}
function showAuthErr(msg, kind, code){
  const e=$('auth-err');
  if(!e) return;
  if(code==='captcha_required' && _captchaUnusable()){
    let why=''; try{ why = (typeof configUnreachable==='function') ? configUnreachable() : ''; }catch(_){}
    msg = T('The check that you are a person could not load.') + (why ? ' (' + T(why) + ')' : '') + ' '
        + T('A network filter, extension or firewall is usually the cause. Try a different network, or a phone on mobile data.');
  }
  /* In the reader's language as it is written: an alert is read out once, and one
     put into another language a moment later is read out twice. The words are looked
     at in English first, for the field that is at fault. */
  const why=(code||'')+' '+msg;
  e.textContent=T(msg);
  e.style.display='block';
  // a success message must not be painted red
  e.classList.toggle('ae-ok', kind==='ok');
  /* HEARD, AND WHERE TO FIX IT (release case T052): the box is an alert, and
     focus goes to the field at fault - marked invalid and described by the
     message - or to the message itself when no one field is. */
  if(kind==='ok') return;
  const f=$(/pass|charact/i.test(why)?'a-pass':/mail|address/i.test(why)?'a-email':/name/i.test(why)?'a-name':'');
  ['a-email','a-pass','a-name'].forEach(i=>{ const x=$(i); if(x) x.removeAttribute('aria-invalid'); });
  if(f && f.offsetParent){ f.setAttribute('aria-invalid','true'); f.setAttribute('aria-describedby','auth-err'); f.focus(); }
  else { e.tabIndex=-1; e.focus(); }
}

/* Mount the Cloudflare Turnstile CAPTCHA widget - ONLY when a site key is
   configured. Until then the container stays empty and auth relies on the
   honeypot + rate limits, so we never show a broken or blank captcha box to
   real users.

   The key arrives from /v1/public-config, which reads TURNSTILE_SITE_KEY from
   the Worker. That is deliberate: the site key is the half of Turnstile that
   is public by design (it appears in the rendered widget's own markup), and
   the Worker is the only place that knows whether this deployment has one.

   It used to come from `window.__AMV_TURNSTILE_SITE_KEY__` alone, which no
   build step, no script and no deploy path ever set - so the box hid itself on
   every page load and no browser ever produced a token. That was harmless
   while TURNSTILE_SECRET was unset, and a site-wide outage the moment an
   operator set it: _verifyCaptcha would refuse every sign-up and every sign-in
   for want of a token that could not exist. The global is still honoured as a
   deploy-time override for anyone injecting it by hand. */
function _mountTurnstile(){
  let siteKey='';
  try{ siteKey=loadStr('amv_turnstile_site')||''; }catch(e){}
  if(!siteKey && typeof window!=='undefined') siteKey=window.__AMV_TURNSTILE_SITE_KEY__||'';
  const box = document.getElementById('a-turnstile');
  if(!box) return;

  /* WHEN THE CHALLENGE CANNOT LOAD, SAY SO RATHER THAN ASKING FOR IT ANYWAY.

     This had an onload and no onerror. If the script never arrives - a school
     or workplace filter, an extension, a dead network - nothing happened at
     all: the box stayed empty, no token was produced, and the server refused
     the sign-up with "Please complete the verification and try again". The
     person is told to complete a verification that is not on the screen and
     cannot be put there, and there is nothing they can do about it. That is
     the worst thing a form can say.

     AMV cannot let them through - the server requires a real token whenever
     the operator has configured one, and a client that waved people past would
     be the captcha not existing. What it can do is stop blaming them, name the
     likely cause, and say who can change it. */
  let failed = false;
  const cannotLoad = (why)=>{
    if(failed) return; failed = true;
    try{
      box.dataset.failed='1';
      box.innerHTML = '<div class="ts-blocked" role="alert">' + escH(T('The check that you are a person could not load.')) + (why ? ' (' + escH(T(why)) + ')' : '') + '<br>'
        + escH(T('A network filter, extension or firewall is usually the cause. Try a different network, or a phone on mobile data.')) + '</div>';
      box.style.display='';
    }catch(e){}
  };
  /* A DIFFERENT FAILURE, AND IT DESERVES ITS OWN SENTENCE.

     The one above is "the challenge script never arrived". This one is "we
     never learned the site key", because the page could not reach its own
     backend - and it is worth distinguishing because the person can act on
     them differently, and because naming the wrong cause sends somebody to
     spend an evening on the wrong problem. */
  const noConfig = (why)=>{
    if(failed) return; failed = true;
    try{
      box.dataset.failed='1';
      box.innerHTML = '<div class="ts-blocked" role="alert">' + escH(T('AMV could not reach its own server, so an account cannot be made from here.')) + (why ? ' (' + escH(T(why)) + ')' : '') + '<br>'
        + escH(T('A network filter, extension or firewall is usually the cause. Try a different network, or a phone on mobile data.')) + '</div>';
      box.style.display='';
    }catch(e){}
  };

  /* WITHOUT A KEY THERE ARE TWO SITUATIONS AND THEY LOOK IDENTICAL.

     Hiding an empty box is right for a deployment that has no captcha
     configured: nothing is expected, nothing is missing, and drawing an error
     would invent a problem. It is exactly wrong when the key exists on the
     server and did not reach the browser - because then _verifyCaptcha WILL
     refuse the sign-up for want of a token, and hiding the box means the
     refusal arrives with no way to satisfy it.

     Both are an empty string here, which is why this shipped hiding both. The
     config loader now records whether its fetch failed, so the difference is
     answerable instead of guessable. */
  if(!siteKey){
    /* ONLY WHEN IT IS CERTAIN.

       The first version of this showed the message whenever the config fetch
       had failed for ANY reason, which over-claims: a 503 or a timeout on a
       deployment that has no captcha at all would announce that a verification
       could not be set up, on a sign-up that works perfectly. That is a false
       alarm on a working form, and it broke a suite that was right to expect
       the box to stay hidden.

       A connect-src violation naming this build's own backend is different in
       kind. It is not an inference about what might be missing - the browser
       refused the origin, so every call AMV makes is refused, and a captcha
       key that lives behind that origin cannot arrive. That one is said out
       loud; everything else waits for the server to state that a verification
       was required, which showAuthErr handles at the moment of refusal. */
    var why=''; try{ why = (typeof configUnreachable==='function') ? configUnreachable() : ''; }catch(e){}
    if(/security policy/i.test(why)){ noConfig(why); return; }
    box.style.display='none'; return;   // nothing certain to say → hide the empty box
  }
  box.style.display='';
  box.setAttribute('data-sitekey', siteKey);
  /* INVISIBLE UNLESS IT HAS TO ASK (owner, Oct 31: "auto click captcha like
     every normal other website"). `interaction-only` keeps the box hidden
     while Cloudflare checks in the background, and shows a checkbox only for
     the rare browser it is not sure about. */
  const render = ()=>{ try{ if(window.turnstile && box && !box.dataset.rendered){ const wid = turnstile.render(box, { sitekey: siteKey, appearance: 'interaction-only' }); box.dataset.rendered='1'; if(wid != null) box.dataset.wid = String(wid); } }catch(e){} };
  /* Loaded but never drew: a filter that answers with something that is not the
     script leaves window.turnstile undefined, and a silent empty box again. */
  const watch = ()=>setTimeout(()=>{ if(!box.dataset.rendered) cannotLoad('timed out'); }, 8000);

  if(window.turnstile){ render(); watch(); return; }
  // load the script once
  if(!document.getElementById('cf-turnstile-js')){
    const s=document.createElement('script');
    s.id='cf-turnstile-js';
    s.src='https://challenges.cloudflare.com/turnstile/v0/api.js';
    s.async=true; s.defer=true;
    s.onload=()=>{ render(); watch(); };
    s.onerror=()=>cannotLoad('blocked');
    document.head.appendChild(s);
  } else {
    setTimeout(render, 400);
    watch();
  }
}
try{ window._mountTurnstile=_mountTurnstile; }catch(e){}

/* Collect the anti-bot fields from the auth form: the honeypot value (should be
   empty for a human) and the Turnstile token if the widget rendered. */
function _authBotFields(){
  const out = {};
  /* An invite code, if they arrived through someone's link. The server decides
     whether it is real, whose it is, and whether it is ever worth anything. */
  try{ const rc = (typeof _refPending==='function') ? _refPending() : ''; if(rc) out.ref = rc; }catch(e){}
  try{ const hp=$('a-company'); if(hp && hp.value) out.company = hp.value; }catch(e){}
  try{ if(window.turnstile && typeof turnstile.getResponse==='function'){ const t=turnstile.getResponse(_turnstileId()); if(t) out.captchaToken=t; } }catch(e){}
  /* A verification token is good for ONE attempt: the server spends it whether
     the password was right or not. The widget went on showing its tick, so the
     next try sent the spent token, the server asked for the verification again,
     and there was nothing on screen to do it with - the person had to reload.
     The token in hand is still valid for the attempt now being sent; the widget
     starts over at once, so the next attempt has a fresh one. */
  _resetTurnstile();
  return out;
}
/* WAIT FOR THE CHECK, RATHER THAN SEND WITHOUT IT.

   The token is spent by every attempt and the widget starts a fresh check at
   once (_authBotFields). Pressing Sign in again before that check finished
   sent no token at all, and the server answered "complete the verification"
   to somebody who had - which is what the owner kept seeing. So a send waits,
   up to ten seconds, for the widget to have a token; with no widget on the
   page there is nothing to wait for. */
async function _captchaReady(btn, label){
  try{
    const box = document.getElementById('a-turnstile');
    if(!window.turnstile || typeof turnstile.getResponse !== 'function' || !box || !box.dataset.rendered || box.style.display === 'none') return;
    if(turnstile.getResponse(_turnstileId())) return;
    if(btn) btn.textContent = T('Checking you\u2019re not a robot\u2026');
    const until = Date.now() + 10000;
    while(Date.now() < until){
      await new Promise(r => setTimeout(r, 150));
      if(turnstile.getResponse(_turnstileId())) break;
    }
    if(btn && label) btn.textContent = label;
  }catch(e){}
}
/* One send, with the check in hand; if the server still asks for it (the
   token expired while the person typed), the check is redone once, quietly,
   instead of putting "complete the verification" in front of them. */
async function _withCaptcha(btn, label, send){
  await _captchaReady(btn, label);
  try{ return await send(_authBotFields()); }
  catch(e){
    if(!(e && e.code === 'captcha_required') || _captchaUnusable()) throw e;
    await _captchaReady(btn, label);
    return await send(_authBotFields());
  }
}
function _turnstileId(){
  try{ const box = document.getElementById('a-turnstile'); return (box && box.dataset.wid) || undefined; }catch(e){ return undefined; }
}
function _resetTurnstile(){
  try{
    const box = document.getElementById('a-turnstile');
    if(window.turnstile && typeof turnstile.reset === 'function' && box && box.dataset.rendered) turnstile.reset(_turnstileId());
  }catch(e){ try{ console.error('AMV: the verification could not be reset', e); }catch(_){} }
}

/* SEE WHAT YOU TYPED (NIST SP 800-63B-4 sec. 3.1.1.2: "the verifier SHOULD
   offer an option to display the password ... while it is entered and until
   it is submitted"; WCAG 2.2 SC 3.3.8). A fifteen-character phrase typed on a
   phone, unseen, is the password that goes wrong - and then a reset, which is
   the most attacked thing there is. One button per field, hidden again before
   the form is sent, so the browser still sees a password field and offers to
   save it. */
function _pwEyeHTML(id){
  return '<button type="button" class="pw-eye" data-dact="pwShow" data-darg="'+escH(id)+'" aria-controls="'+escH(id)+'" aria-pressed="false" aria-label="'+escH(T('Show password'))+'">'+escH(T('Show'))+'</button>';
}
function pwShow(id){
  const i = document.getElementById(String(id||'')); if(!i || i.tagName !== 'INPUT') return;
  const show = i.type === 'password';
  /* Where the cursor was (A196): switching what the field shows is not a
     reason to move somebody to the end of what they were correcting. */
  let a = null, z = null; try{ a = i.selectionStart; z = i.selectionEnd; }catch(e){}
  i.type = show ? 'text' : 'password';
  const b = document.querySelector('.pw-eye[data-darg="'+CSS.escape(String(id))+'"]');
  if(b){ b.setAttribute('aria-pressed', show ? 'true' : 'false'); b.textContent = T(show ? 'Hide' : 'Show'); b.setAttribute('aria-label', T(show ? 'Hide password' : 'Show password')); }
  try{ i.focus(); const n = i.value.length; i.setSelectionRange(a == null ? n : a, z == null ? n : z); }catch(e){ /* a field that cannot take a caret still shows its text */ }
}
function _pwHideAll(){
  for(const b of document.querySelectorAll('.pw-eye[aria-pressed="true"]')) pwShow(b.dataset.darg);
}
try{ window.pwShow = pwShow; window._pwEyeHTML = _pwEyeHTML; }catch(e){}

async function doSignupForm() {
  _pwHideAll();
  const nm=$('a-name')?.value.trim(), em=$('a-email')?.value.trim().toLowerCase(), pw=$('a-pass')?.value;
  if(!nm){showAuthErr('Please enter your full name.');return;}
  if(!em||!em.includes('@')||!em.includes('.')){showAuthErr('Please enter a valid email.');return;}
  /* 15, as the server checks (owner decision #43): a password with nothing
     else guarding the account. The server is the one that decides; this
     only saves a round trip. */
  if(!pw||[...pw].length<15){showAuthErr(T('Use at least 15 characters - a short phrase you will remember works well.'));return;}
  const existing=findAccount(em);
  if(existing){
    // Switch straight to the sign-in form with the email filled in and focus on password.
    openAuth('login');
    const ef=$('a-email'); if(ef) ef.value=em;
    /* An account made with Google has no password to be asked for. */
    showAuthErr(existing.provider==='google' && !existing.pwHash ? 'This email uses Google sign-in. Tap \u201cContinue with Google\u201d above.' : 'You already have an account. Enter your password to sign in.');
    const pf=$('a-pass'); if(pf) pf.focus();
    return;
  }
  const btn=$('auth-submit');
  if(btn){btn.disabled=true;btn.textContent='Creating…';}
  // When a backend is connected, create a real SERVER account + session token.
  if(window.AMV_API && AMV_API.live){
    try{
      let d=await _withCaptcha(btn, T('Creating\u2026'), (bot)=>AMV_API.signup(em, nm, pw, bot));
      /* No session until the address is proved: the emailed code finishes it. */
      if(d&&d.needsCode){ d = await _askForCode(d, em, 'signup'); if(!d) return; }
      if(d&&d.token){
        // The invite has been spent on this account. Leaving it would attach it
        // to the next person who signs up on this browser too.
        try{ if(typeof _refClear==='function') _refClear(); }catch(e){}
        const ini=nm.split(' ').filter(Boolean).map(w=>w[0]).join('').toUpperCase().slice(0,2)||'??';
        // keep a local mirror so offline still recognizes the account
        await createAccount(nm,em,pw);
        closeOvr(); _completeIntroLogin({name:nm,email:em,ini,provider:'email'});
        try{ AEGIS.log('signup_complete',{provider:'email'}); }catch(e){}
        return;
      }
      /* With a server, ONLY the server makes an account. Falling through to the
         local copy below would make one the server never confirmed. */
      throw new Error('AMV could not finish creating your account. Nothing was created. Try again in a moment.');
    }catch(e){
      if((e && e.code === 'account_exists') || /exists/i.test(e.message||'')){
        openAuth('login'); const ef=$('a-email'); if(ef) ef.value=em;
        showAuthErr('You already have an account. Enter your password to sign in.');
        const pf=$('a-pass'); if(pf) pf.focus(); return;
      }
      if(btn){btn.disabled=false;btn.textContent='Create Free Account';}
      showAuthErr(e.message||'Could not create account. Try again.', null, e && e.code); return;
    }
  }
  const acct=await createAccount(nm,em,pw);
  /* SAID, NOT ASSUMED (customer test 4, Dec 20): with no server the account
     exists in this browser only - it does not follow you to another device. */
  if(acct){ closeOvr(); _completeIntroLogin(acct); toast(T('This account is on this device only, because this AMV is not connected to its server.'),'info',9000); try{ AEGIS.log('signup_complete',{provider:'email'}); }catch(e){} }
  else { const b=$('auth-submit');if(b){b.disabled=false;b.textContent='Create Free Account';} showAuthErr('Could not create account. Try again.'); }
}

/* THE EMAILED CODE - THE SECOND HALF OF SIGNING IN ON A NEW DEVICE, AND THE
   WHOLE OF PROVING AN ADDRESS AT SIGN-UP.

   Resolves with the session (as AMV_API.verifyCode returns it) once the code is
   right, or null if the person backs out. Nothing here can produce a session
   without the server accepting the code: there is no client-side shortcut, the
   way there was in the old offline password reset. */
function _askForCode(d, email, kind){
  return new Promise((resolve) => {
    const ovr = $('ovr'); if(!ovr){ resolve(null); return; }
    const challenge = d.challenge;
    const signup = kind === 'signup';
    let busy = false;
    ovr.innerHTML =
      '<div class="share-modal fp-modal" role="dialog" aria-modal="true" aria-labelledby="cv-h">'+
        '<button class="oc" id="cv-x" aria-label="Close">&#215;</button>'+
        '<div class="share-title" id="cv-h">Check your email</div>'+
        /* Whole sentences, with the address on its own line: the page is
           translated text node by text node, and a sentence split around a
           bold address cannot be put in another language's word order. */
        /* Said as it is. "This device is new" was shown every time, and was
           false whenever the device had been trusted before (the server says
           which: d.reason). */
        '<p class="fp-sub">'+(signup ? 'To finish creating your account, enter the 6-digit code we sent to:'
          : d.reason === 'revoked' ? 'Your account was signed out on every device, so this one needs to confirm it is you. Enter the 6-digit code we sent to:'
          : d.reason === 'expired' ? 'It has been a while since this device confirmed it is you. Enter the 6-digit code we sent to:'
          : d.reason === 'unconfirmed' ? 'AMV could not confirm this device just now, so it needs to check it is you. Enter the 6-digit code we sent to:'
          : 'This browser has not confirmed it is you yet. Enter the 6-digit code we sent to:')+'</p>'+
        '<p class="fp-sub cv-to" data-no-i18n><b><bdi>'+escH(d.to || email)+'</bdi></b></p>'+
        '<div id="cv-msg" class="fp-msg" role="status" aria-live="polite"></div>'+
        '<label class="fp-lbl" for="cv-code">Verification code</label>'+
        '<input id="cv-code" class="fp-in fp-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="12" placeholder="000000">'+
        '<button class="btn bp fp-go" id="cv-go">'+(signup ? 'Create account' : 'Sign in')+'</button>'+
        '<div class="fp-alt"><button id="cv-resend">Didn\u2019t get it? Send again</button>'+
        '<button id="cv-back">Use a different email</button></div>'+
        '<p class="fp-sub" style="margin-top:12px;font-size:var(--t-xs)">It expires in 10 minutes. Can\u2019t find it? Check spam. Never share this code - AMV will never ask you for it.</p>'+
      '</div>';
    ovr.classList.add('on');
    const msg = (t, k) => { const e = $('cv-msg'); if(e){ e.textContent = t ? T(t) : ''; e.className = 'fp-msg' + (t ? ' on ' + (k || 'err') : ''); } };
    const done = (v) => { resolve(v); };
    const go = async () => {
      if(busy) return;
      const ci = $('cv-code'); const code = ((ci && ci.value) || '').replace(/\D/g, '');
      if(code.length !== 6){ msg('Enter the 6-digit code.'); return; }
      busy = true; const b = $('cv-go'); if(b){ b.disabled = true; b.textContent = 'Checking\u2026'; }
      msg('');
      try{
        const r = await AMV_API.verifyCode(challenge, code, email);
        done(r);
      }catch(e){
        busy = false; if(b){ b.disabled = false; b.textContent = signup ? 'Create account' : 'Sign in'; }
        msg(e.message || 'That code did not work.');
        if(ci){ ci.value = ''; ci.focus(); }
        /* An expired or used-up challenge cannot be revived here: back to the form. */
        if(e && (e.code === 'code_expired' || e.code === 'code_exhausted')){
          setTimeout(() => { closeOvr(); try{ openAuth(signup ? 'signup' : 'login'); const ef = $('a-email'); if(ef) ef.value = email; showAuthErr(e.message); }catch(_){} done(null); }, 1600);
        }
      }
    };
    on($('cv-go'), 'click', go);
    const ci = $('cv-code');
    on(ci, 'keydown', e => { if(e.key === 'Enter') go(); });
    on(ci, 'input', () => { ci.value = ci.value.replace(/\D/g, '').slice(0, 6); if(ci.value.length === 6) go(); });
    on($('cv-resend'), 'click', async () => {
      try{ await AMV_API.resendCode(challenge); msg('New code sent.', 'ok'); }
      catch(e){ msg(e.message || 'Could not send a new code.'); }
    });
    const back = () => { closeOvr(); try{ openAuth(signup ? 'signup' : 'login'); const ef = $('a-email'); if(ef) ef.value = email; }catch(e){} done(null); };
    on($('cv-back'), 'click', back);
    on($('cv-x'), 'click', back);
    setTimeout(() => { try{ ci && ci.focus(); }catch(e){} }, 60);
  });
}
try{ window._askForCode = _askForCode; }catch(e){}

/* THE AUTHENTICATOR APP'S CODE - the second step for an account that turned
   one on (73-passkeys-and-mfa.js). The same screen as the emailed code, with
   a recovery code as the way out when the phone is not to hand. Resolves with
   the session, or null if they back out. */
function _askForMfa(d, email){
  return new Promise((resolve) => {
    const ovr = $('ovr'); if(!ovr){ resolve(null); return; }
    let busy = false, rec = false;
    ovr.innerHTML =
      '<div class="share-modal fp-modal" role="dialog" aria-modal="true" aria-labelledby="mf-h">'+
        '<button class="oc" id="mf-x" aria-label="'+escH(T('Close'))+'">&#215;</button>'+
        '<div class="share-title" id="mf-h">'+escH(T('Two-step sign-in'))+'</div>'+
        '<p class="fp-sub" id="mf-sub">'+escH(T('Enter the 6-digit code from your authenticator app.'))+'</p>'+
        '<div id="mf-msg" class="fp-msg" role="status" aria-live="polite"></div>'+
        '<label class="fp-lbl" for="mf-code" id="mf-lbl">'+escH(T('Code'))+'</label>'+
        '<input id="mf-code" class="fp-in fp-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="12" placeholder="000000">'+
        '<button class="btn bp fp-go" id="mf-go">'+escH(T('Sign in'))+'</button>'+
        '<div class="fp-alt"><button id="mf-rec">'+escH(T('Use a recovery code instead'))+'</button></div>'+
        /* THE WAY OUT WHEN BOTH ARE GONE (Build 26 audit A197): no phone and no
           codes ended here with nothing to do. Support, from the account's own
           address, and said plainly that it is checked first - never signup. */
        '<p class="fp-sub mf-lost">'+escH(T('Lost your phone and your recovery codes? Write to support from the address on this account. Access is restored only after it is checked to be you.'))+'</p>'+
        (_supportEmail()?supportButton({label:escH(T('Email support')),cls:'btn bs',subject:'Two-step sign-in recovery'}):'')+
      '</div>';
    ovr.classList.add('on');
    const msg = (t) => { const e = $('mf-msg'); if(e){ e.textContent = t ? T(t) : ''; e.className = 'fp-msg' + (t ? ' on err' : ''); } };
    const ci = $('mf-code');
    const go = async () => {
      if(busy) return;
      const v = (ci.value || '').trim();
      if(!rec && !/^\d{6}$/.test(v)){ msg(T('Enter the 6-digit code.')); return; }
      if(rec && v.replace(/[^A-Za-z0-9]/g, '').length < 12){ msg(T('Enter the whole recovery code.')); return; }
      busy = true; const b = $('mf-go'); if(b){ b.disabled = true; b.textContent = T('Checking\u2026'); }
      msg('');
      try{ resolve(await AMV_API.verifyMfa(d.challenge, rec ? { recovery: v } : { code: v }, email)); }
      catch(e){
        busy = false; if(b){ b.disabled = false; b.textContent = T('Sign in'); }
        msg(e.message || T('That code did not work.')); ci.value = ''; ci.focus();
        if(e && (e.code === 'mfa_expired' || e.code === 'mfa_locked'))
          setTimeout(() => { closeOvr(); try{ openAuth('login'); const ef = $('a-email'); if(ef) ef.value = email; showAuthErr(e.message); }catch(_){} resolve(null); }, 1600);
      }
    };
    on($('mf-go'), 'click', go);
    on(ci, 'keydown', e => { if(e.key === 'Enter') go(); });
    on(ci, 'input', () => { if(!rec){ ci.value = ci.value.replace(/\D/g, '').slice(0, 6); if(ci.value.length === 6) go(); } });
    on($('mf-rec'), 'click', () => {
      rec = !rec;
      ci.value = ''; ci.maxLength = rec ? 20 : 12; ci.inputMode = rec ? 'text' : 'numeric'; ci.placeholder = rec ? 'XXXX-XXXX-XXXX' : '000000';
      $('mf-sub').textContent = rec ? T('Enter one of the recovery codes you saved. Each works once.') : T('Enter the 6-digit code from your authenticator app.');
      $('mf-rec').textContent = rec ? T('Use the authenticator app instead') : T('Use a recovery code instead');
      ci.focus();
    });
    on($('mf-x'), 'click', () => { closeOvr(); resolve(null); });
    setTimeout(() => { try{ ci.focus(); }catch(e){} }, 60);
  });
}
try{ window._askForMfa = _askForMfa; }catch(e){}

/* The password way to sign up, one tap from the passkey button. */
function _signupUsePassword(){
  try{
    const w=$('a-pw-wrap'); if(w) w.hidden=false;
    const s=$('auth-submit'); if(s) s.hidden=false;
    const pk=$('pk-signup'); if(pk) pk.classList.remove('bp');
    const u=$('a-use-pw'); if(u && u.parentElement) u.parentElement.hidden=true;
    const pf=$('a-pass'); if(pf) pf.focus();
  }catch(e){}
}
/* SIGN UP WITH A PASSKEY (owner decision #43) - the account and its passkey
   are made together, only once the device's passkey verifies. */
async function signUpWithPasskey(){
  const nm=$('a-name')?.value.trim(), em=$('a-email')?.value.trim().toLowerCase();
  if(!nm){showAuthErr(T('Please enter your full name.'));return;}
  if(!em||!em.includes('@')||!em.includes('.')){showAuthErr(T('Please enter a valid email.'));return;}
  if(!(window.AMV_API && AMV_API.live)){ showAuthErr(T('Passkeys need AMV\u2019s server, and this copy is not connected to one.')); _signupUsePassword(); return; }
  const btn=$('pk-signup'); const label = btn ? btn.textContent : '';
  if(btn){ btn.disabled=true; btn.textContent=T('Creating\u2026'); }
  try{
    const d = await _withCaptcha(btn, T('Creating\u2026'), (bot)=>AMV_API.passkeySignup(em, nm, bot));
    if(d && d.token){
      try{ if(typeof _refClear==='function') _refClear(); }catch(e){}
      const ini=nm.split(' ').filter(Boolean).map(w=>w[0]).join('').toUpperCase().slice(0,2)||'??';
      closeOvr(); _completeIntroLogin({ name:nm, email:em, ini, provider:'passkey' });
      try{ AEGIS.log('signup_complete',{provider:'passkey'}); }catch(e){}
      return;
    }
    throw new Error(T('That passkey did not create an account.'));
  }catch(e){
    if(btn){ btn.disabled=false; btn.textContent=label; }
    if(e && e.code==='account_exists'){ openAuth('login'); const ef=$('a-email'); if(ef) ef.value=em; showAuthErr(T('There is already an account with this email. Sign in instead.')); return; }
    if(e && e.code==='sso_required'){ showAuthErr(T('Your company signs in to AMV through its own system. Taking you there\u2026')); ssoBegin(em); return; }
    /* A closed prompt, or a deployment with passkeys off: say so, and open
       the password way right there - never a dead end. */
    showAuthErr(e && e.name==='NotAllowedError' ? T('The passkey prompt was closed. Try again, or use a password instead.') : ((e && e.message) || T('That passkey did not create an account.')));
    _signupUsePassword();
  }
}
try{ window.signUpWithPasskey=signUpWithPasskey; }catch(e){}

/* ONE BUSY STATE FOR EVERY OTHER WAY IN (Build 26 audit A195). Google, a
   passkey and a company each wait on something outside AMV, and none of them
   said so: the button looked unpressed, and a second press started a second
   try. Now the pressed one says what it is waiting for and cannot be pressed
   again, Cancel sits under it, and what went wrong is said in the form with
   the button ready to try again. It changes nothing about how anybody is
   signed in. */
let _authTry = 0;
async function _authWay(id, doing, run){
  const b = $(id);
  if(!b) return run(new AbortController().signal, () => true);
  if(b.disabled) return;
  const me = ++_authTry, live = () => me === _authTry && b.isConnected, was = [...b.childNodes], ctl = new AbortController();
  const err = $('auth-err'); if(err){ err.textContent = ''; err.style.display = 'none'; }
  const c = document.createElement('button'); c.type = 'button'; c.className = 'auth-stop'; c.textContent = T('Cancel');
  const end = () => { b.disabled = false; b.removeAttribute('aria-busy'); b.replaceChildren(...was); c.remove(); };
  b.disabled = true; b.setAttribute('aria-busy', 'true'); b.textContent = T(doing); b.after(c);
  c.onclick = () => { _authTry++; ctl.abort(); end(); b.focus(); };
  try{ return await run(ctl.signal, live); } finally { if(live()) end(); }
}
/* SIGN IN WITH A PASSKEY - from the sign-in form, where the browser can. */
async function signInWithPasskey(){
  if(!(window.AMV_API && AMV_API.live)){ showAuthErr(T('Passkeys need AMV\u2019s server, and this copy is not connected to one.')); return; }
  return _authWay('pk-btn', 'Waiting for your passkey\u2026', async (signal) => { try{
    const d = await AMV_API.passkeySignin(signal);
    /* Signed in even if Cancel was pressed after the fingerprint: the person
       did approve it, and the server has already opened the session. */
    if(d && d.token && d.email){
      const nm = d.name || d.email.split('@')[0];
      const ini = nm.split(' ').filter(Boolean).map(w => w[0]).join('').toUpperCase().slice(0, 2) || '??';
      closeOvr(); loginUser({ name: nm, email: d.email, ini, provider: 'passkey' });
    }
  }catch(e){
    if(signal.aborted) return;
    showAuthErr(e && e.name === 'NotAllowedError' ? T('The passkey prompt was closed. Try again, or use your password.') : ((e && e.message) || T('That passkey did not sign you in.')));
  } });
}
try{ window.signInWithPasskey = signInWithPasskey; }catch(e){}

/* ══════════════════════════════════════════════════════════════
   FORGOT PASSWORD  -  email, then a 6-digit code, then a new password.

   This used to fire a "reset link" email and tell you to check your inbox
   (even when nothing had been sent, and even though the link 404'd). Now it's
   the flow people actually expect, and every state tells the truth.
   ══════════════════════════════════════════════════════════════ */
const _RESET = { email:'', token:'', step:1, sending:false, local:false };

/* Can we reset this account right here, with no server?

   When no Worker is connected, AMV keeps the account in this browser
   (localStorage, keyed by email). The forgot-password flow used to dead-end in
   that case - "AMV isn't connected to its engine" - and the only way back in
   was to open devtools and run a function by hand. That's not a real answer for
   anyone, and it's the exact situation the owner of this app was stuck in.

   So: if there's no backend AND the account exists on this device, let them set
   a new password directly. This is not a weakening. Anyone who can run this
   already has the browser open, and a local account's data lives in that same
   localStorage - they could read it regardless. The account is device-bound by
   nature, so recovery is device-bound too. */
/* THERE IS NO PASSWORD RESET WITHOUT THE CODE.

   With the server unreachable this used to skip the emailed code and go
   straight to "set a new password" for any account saved in this browser -
   then sign in as it. Anybody at the keyboard could take over every account
   that had ever been used on the machine, which is the opposite of what a
   reset is for. Now a reset always goes through the server and the code; with
   no server, this says so and stops. */
function _localResetPossible(email){
  try{
    if(window.AMV_API && AMV_API.live) return false;   // server is the source of truth
    return 'offline';
  }catch(e){ return 'offline'; }
}

/* `own`: opened from Settings by the person signed in. It is their address, so
   the code goes out at once, no other address is offered, and closing it leaves
   them where they were. */
function openForgot(prefillEmail, own){
  _RESET.own = own === true;
  _RESET.email = (prefillEmail || ($('a-email')?.value || '')).trim().toLowerCase();
  _RESET.token = '';
  _RESET.step = 1;
  _renderForgot();
  if(_RESET.own) _forgotSend();
}

function _forgotMsg(text, kind){
  const e = $('fp-msg');
  if(!e) return;
  e.textContent = text ? T(text) : '';
  e.className = 'fp-msg' + (text ? (' on ' + (kind || 'err')) : '');
}

function _renderForgot(){
  const ovr = $('ovr'); if(!ovr) return;
  const step = _RESET.step, own = _RESET.own, who = '<p class="fp-sub cv-to" data-no-i18n><b><bdi>'+escH(_RESET.email)+'</bdi></b></p>';

  const body =
    step === 1 ? (
      '<p class="fp-sub">'+(own ? 'We send a 6-digit code to:' : 'Enter the email on your account and we\u2019ll send you a 6-digit code.')+'</p>'+
      (own ? who : '<label class="fp-lbl" for="fp-email">Email</label>'+
      '<input id="fp-email" class="fp-in" type="email" autocomplete="email" placeholder="you@example.com" value="'+escH(_RESET.email)+'">')+
      '<button class="btn bp fp-go" id="fp-send">Send code</button>'
    ) : step === 2 ? (
      /* Whole sentences, the address on a line of its own: see _askForCode. */
      '<p class="fp-sub">We sent a 6-digit code to:</p>'+who+'<p class="fp-sub">It expires in 15 minutes.</p>'+
      '<label class="fp-lbl" for="fp-code">Verification code</label>'+
      '<input id="fp-code" class="fp-in fp-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="12" placeholder="000000">'+
      '<button class="btn bp fp-go" id="fp-verify">Verify code</button>'+
      '<div class="fp-alt"><button id="fp-resend">Didn\u2019t get it? Send again</button>'+
      (own ? '' : '<button id="fp-back">Use a different email</button>')+'</div>'
    ) : (
      '<p class="fp-sub">Code confirmed. Choose a new password for:</p>'+who+
      '<label class="fp-lbl" for="fp-pw">New password</label>'+
      '<div class="pw-field"><input id="fp-pw" class="fp-in" type="password" autocomplete="new-password" placeholder="'+escH(T('At least {0} characters').replace('{0}', _RESET.min || 8))+'">'+_pwEyeHTML('fp-pw')+'</div>'+
      '<label class="fp-lbl" for="fp-pw2">Confirm password</label>'+
      '<div class="pw-field"><input id="fp-pw2" class="fp-in" type="password" autocomplete="new-password" placeholder="Type it again">'+_pwEyeHTML('fp-pw2')+'</div>'+
      '<button class="btn bp fp-go" id="fp-save">Set new password</button>'
    );

  ovr.innerHTML =
    '<div class="share-modal fp-modal">'+
      '<button class="oc" id="fp-x">&#215;</button>'+
      '<div class="fp-steps">'+
        '<span class="'+(step>=1?'on':'')+'">1</span><i></i>'+
        '<span class="'+(step>=2?'on':'')+'">2</span><i></i>'+
        '<span class="'+(step>=3?'on':'')+'">3</span>'+
      '</div>'+
      '<div class="share-title">'+(step===1?(own?'Change your password':'Reset your password'):step===2?'Check your email':'Set a new password')+'</div>'+
      '<div id="fp-msg" class="fp-msg"></div>'+
      body+
    '</div>';
  ovr.classList.add('on');

  on($('fp-x'),'click',()=>{ closeOvr(); if(!own) try{ openAuth('login'); }catch(e){} });

  if(step===1){
    const go=()=>_forgotSend();
    on($('fp-send'),'click',go);
    on($('fp-email'),'keydown',e=>{ if(e.key==='Enter') go(); });
    _focusSoon(()=>$('fp-email'),60);
  }
  if(step===2){
    const go=()=>_forgotVerify();
    on($('fp-verify'),'click',go);
    const ci=$('fp-code');
    on(ci,'keydown',e=>{ if(e.key==='Enter') go(); });
    on(ci,'input',()=>{
      ci.value = ci.value.replace(/\D/g,'').slice(0,6);
      if(ci.value.length===6) go();          // auto-submit, like every OTP field
    });
    on($('fp-resend'),'click',()=>{ _RESET.step=1; _forgotSend(true); });
    on($('fp-back'),'click',()=>{ _RESET.step=1; _renderForgot(); });
    setTimeout(()=>ci?.focus(),60);
  }
  if(step===3){
    const go=()=>_forgotSave();
    on($('fp-save'),'click',go);
    on($('fp-pw2'),'keydown',e=>{ if(e.key==='Enter') go(); });
    _focusSoon(()=>$('fp-pw'),60);
  }
}

/* A DEADLINE, BECAUSE THIS IS THE FLOW SOMEBODY IS ALREADY LOCKED OUT IN.

   This was a plain fetch, and a plain fetch only rejects when the connection
   FAILS. One that is accepted and then stalls - a captive portal, a phone
   changing networks, a dead tunnel whose socket is still open - leaves the
   promise pending for ever. All three steps of the password reset go through
   here, and every caller disables its button and sets it to "Sending…",
   "Verifying…" or "Saving…" before awaiting, so the stall showed up as a
   disabled button with no way out and nothing on screen saying anything was
   wrong.

   fetchDeadline already exists for exactly this, and says so in its own comment
   ("every caller waiting on it is stuck with a spinner that will never stop").
   It also throws the right sentence - the server did not answer in time, or you
   appear to be offline - and each caller here already re-enables its button and
   shows e.message, so the honest failure arrives with no other change. */
function _resetApi(path, body){
  if(!(window.AMV_API && AMV_API.live))
    return Promise.reject(new Error('not-connected'));
  return fetchDeadline(AMV_API.base.replace(/\/$/,'')+path, {
    method:'POST', headers:{'Content-Type':'application/json'}, credentials:_authCreds(),
    body: JSON.stringify(body||{})
  }, 20000).then(async r=>{
    const d = await r.json().catch(()=>({}));
    if(!r.ok || d.error) throw new Error(_refusalText(d, 'Something went wrong. Try again.'));
    return d;
  });
}

async function _forgotSend(isResend){
  const em = (($('fp-email')?.value) || _RESET.email || '').trim().toLowerCase();
  if(!em || !em.includes('@')){ _forgotMsg('Enter a valid email address.'); return; }
  _RESET.email = em;

  const btn = $('fp-send');

  /* No server configured. There used to be a reset right here for accounts
     kept on this device, with no code - which is a reset anybody holding the
     device could do. The emailed code is the proof, so no server, no reset. */
  if(_localResetPossible(em) === 'offline'){
    _forgotMsg('This AMV is not connected to its server, so a password cannot be reset here. A reset needs the code AMV emails you, and nothing was changed.','err');
    return;
  }

  if(btn){ btn.disabled=true; btn.textContent='Sending\u2026'; }
  _forgotMsg('');
  try{
    const d = await _resetApi('/auth/reset/code', { email: em, lang: _amvLangTag() });
    if(!d.emailConfigured){
      // Honest. Do NOT tell them to check an inbox that will stay empty.
      _forgotMsg(T('Password reset is not set up here yet, so no email can be sent.')+(_supportEmail()?' '+T('Write to {0} for help.').replace('{0}',()=>_supportEmail()):''),'err');
      if(btn){ btn.disabled=false; btn.textContent='Send code'; }
      return;
    }
    /* NOT SENT, AND SAID SO. The server pauses codes after five requests for
       one address in an hour and says `rateLimited` - the page ignored it and
       said "check your inbox" anyway, so somebody testing their own address
       waited for mail that was never sent. Saying it reveals nothing about
       whether the address has an account: the limit counts the requests, not
       the accounts. The code step still opens, for a code already received. */
    if(d.unavailable){
      _forgotMsg('AMV could not email your code just now. Try again in a minute.','err');
      if(btn){ btn.disabled=false; btn.textContent='Send code'; }
      return;
    }
    _RESET.step = 2;
    _renderForgot();
    if(d.rateLimited) _forgotMsg('No new email was sent: codes for this address are paused after several in an hour. Use the newest one you have, or try again in an hour.','err');
    else if(isResend) _forgotMsg('New code sent.','ok');
  }catch(e){
    if(btn){ btn.disabled=false; btn.textContent='Send code'; }
    _forgotMsg(e.message==='not-connected'
      ? 'This AMV cannot send email yet, so it cannot send you a code. Ask whoever runs it.'
      : e.message, 'err');
  }
}

async function _forgotVerify(){
  const code = (($('fp-code')?.value)||'').replace(/\D/g,'');
  if(code.length !== 6){ _forgotMsg('Enter the 6-digit code.'); return; }
  const btn = $('fp-verify');
  if(btn){ btn.disabled=true; btn.textContent='Verifying\u2026'; }
  _forgotMsg('');
  try{
    const d = await _resetApi('/auth/reset/verify', { email:_RESET.email, code });
    _RESET.token = d.token; _RESET.min = +d.min || 8;
    _RESET.step = 3;
    _renderForgot();
  }catch(e){
    if(btn){ btn.disabled=false; btn.textContent='Verify code'; }
    _forgotMsg(e.message, 'err');
    const ci=$('fp-code'); if(ci){ ci.value=''; ci.focus(); }
  }
}

async function _forgotSave(){
  _pwHideAll();
  const pw  = ($('fp-pw')?.value)||'';
  const pw2 = ($('fp-pw2')?.value)||'';
  /* The server decides the rest (8, with the most-guessed passwords
     refused) and says which. */
  const _min = +(_RESET && _RESET.min) || 8;
  if([...pw].length < _min){ _forgotMsg(T('Use at least {0} characters - a short phrase you will remember works well.').replace('{0}', _min)); return; }
  if(pw !== pw2){ _forgotMsg('Those passwords don\u2019t match.'); return; }

  const btn = $('fp-save');
  if(btn){ btn.disabled=true; btn.textContent='Saving\u2026'; }
  _forgotMsg('');


  try{
    const cd = await _resetApi('/auth/reset/confirm', { token:_RESET.token, password:pw });
    /* The reset code proved this device; it is trusted, so the sign-in below
       needs the new password only. */
    try{ if(cd && cd.deviceToken) _devTokSet(_RESET.email, cd.deviceToken); }catch(e){}
    /* Old sessions the server could not end (Build 21 audit AMV21-14): kept
       as a notice that stays until Sign out everywhere succeeds. */
    const _sopPending = !!(cd && cd.sessionsRevoked === false);
    if(_sopPending){ try{ _signoutPendingSet(_RESET.email); }catch(e){} }
    // Straight into the account - don't make them retype what they just set.
    //
    // NOTE: AMV_API._fetch returns the raw Response, NOT parsed JSON. This code
    // used to do `const r = await _fetch(...); if(r.token)` - a Response has no
    // .token, so the auto sign-in could never fire and silently fell through to
    // the login screen. AMV_API.login() exists for exactly this: it parses the
    // body and stores the tokens properly.
    try{
      const d = await AMV_API.login(_RESET.email, { password: pw, provider:'email' });
      if(d && d.token){
        /* THE SAME MISTAKE THE COMMENT ABOVE DESCRIBES, TWO LINES LATER.

           `/auth/login` answers `{token, refreshToken, email, name}` - the name
           is at the TOP LEVEL. This read `d.user.name`, and there is no `user`
           object on that response, so the fallback ran every single time: after
           resetting their password, Ada Lovelace was signed back in as "ada".

           And it sticks. `_completeIntroLogin` writes `S.user` to storage, so a
           password reset permanently renamed the account on that device, with
           the initial in the sidebar changing to match. A rename nobody asked
           for, at the end of a flow about something else entirely.

           The local account record is the second-best answer, ahead of the
           email prefix: it is what this browser already displayed for them. */
        let known = '';
        try{ const raw = localStorage.getItem(acctKey(_RESET.email));
             if(raw) known = (JSON.parse(raw).name || ''); }catch(e){}
        const nm = d.name || known || _RESET.email.split('@')[0];
        closeOvr();
        if(!_RESET.own) _completeIntroLogin({ name:nm, email:_RESET.email,
                              ini:String(nm)[0].toUpperCase(), provider:'email' });
        if(_sopPending){ try{ _signoutPendingShow(); }catch(e){} }
        else if(typeof toast==='function') toast(T('Password updated - you\u2019re signed in. Every other device was signed out.'),'success',4000);
        return;
      }
    }catch(e){ /* fall through to the sign-in screen below */ }
    closeOvr();
    try{ openAuth('login'); }catch(e){}
    showAuthErr(_sopPending
      ? T('Password updated, but devices that were already signed in could not be signed out yet. Sign in, and AMV will offer Sign out everywhere.')
      : T('Password updated. Sign in with your new password.'), _sopPending ? 'err' : 'ok');
  }catch(e){
    if(btn){ btn.disabled=false; btn.textContent='Set new password'; }
    _forgotMsg(e.message, 'err');
  }
}
try{ window.openForgot=openForgot; }catch(e){}

/* doForgotPassword() removed - replaced by the 3-step code flow (openForgot).
   It produced "Couldn't send the reset email" and emailed a magic link. */

async function doLoginForm() {
  _pwHideAll();
  const em=$('a-email')?.value.trim().toLowerCase(), pw=$('a-pass')?.value;
  if(!em||!em.includes('@')){showAuthErr('Please enter a valid email.');return;}
  if(!pw){showAuthErr('Please enter your password.');return;}
  const rl=chkRate(em);
  if(rl!==true){showAuthErr('Too many attempts. Wait '+rl+'s.');return;}
  const btn=$('auth-submit');
  if(btn){btn.disabled=true;btn.textContent='Signing in…';}
  // When a backend is connected, authenticate against the SERVER for a real session.
  if(window.AMV_API && AMV_API.live){
    try{
      let d=await _withCaptcha(btn, T('Signing in\u2026'), (bot)=>AMV_API.login(em, {password:pw, provider:'email', ...bot}));
      /* Right password, new device: the code emailed to the address finishes it. */
      if(d&&d.needsCode){ d = await _askForCode(d, em, 'signin'); if(!d) return; }
      if(d&&d.needsMfa){ d = await _askForMfa(d, em); if(!d) return; }
      if(d&&d.token){
        clearFails(em);
        const nm=d.name||(findAccount(em)?.name)||em.split('@')[0];
        const ini=nm.split(' ').filter(Boolean).map(w=>w[0]).join('').toUpperCase().slice(0,2)||'??';
        try{ await createAccount(nm,em,pw); }catch(e){}
        loginUser({name:nm,email:em,ini,provider:'email'});
        return;
      }
      /* With a server, ONLY the server signs anybody in. An answer with no
         session in it used to fall through to the password copy kept in this
         browser below - a sign-in the server never agreed to, and no code. */
      throw new Error('AMV could not finish signing you in just now. Nothing was signed in. Try again in a moment.');
    }catch(e){
      if(btn){btn.disabled=false;btn.textContent='Sign In';}
      if(e && e.code==='sso_required'){ showAuthErr('Your company signs in to AMV through its own system. Taking you there\u2026'); ssoBegin(em); return; }
      logFail(em);
      if(/no such|not found|404/i.test(e.message||'')){
        // Account genuinely doesn't exist on the server - carry them into signup
        // with the email filled, rather than leaving them stuck.
        openAuth('signup');
        const ef=$('a-email'); if(ef) ef.value=em;
        const nf=$('a-name'); if(nf) nf.focus();
        showAuthErr('There is no account with that email yet. Create one below.');
        return;
      }
      /* The server gives one answer for a wrong password and an unknown
         address (so nobody can test which addresses have accounts). Said
         plainly, with the way back right under it. */
      const wrong = (e && e.code === 'bad_credentials') || /wrong password|do not match/i.test(e.message||'');
      const msg = wrong ? T('Wrong email or password. Try again, or use \u201cForgot password?\u201d below.') : (e.message||'Sign in failed.');
      showAuthErr(msg, null, e && e.code); const pf=$('a-pass'); if(pf){ pf.value=''; pf.focus(); }
      if(wrong){ try{ const f=document.getElementById('auth-forgot'); if(f){ f.classList.add('af-pulse'); setTimeout(()=>f.classList.remove('af-pulse'), 1600); } }catch(_){} }
      return;
    }
  }
  const exists=findAccount(em);
  if(!exists){
    if(btn){btn.disabled=false;btn.textContent='Sign In';}
    // Don't dead-end with a bare error. This is the "no account for my email"
    // trap: the local record may be missing (cleared storage, different browser)
    // even though they think they signed up. Switch them to signup with the
    // email carried over, so one click gets them an account instead of confusion.
    openAuth('signup');
    const ef=$('a-email'); if(ef) ef.value=em;
    const nf=$('a-name'); if(nf) nf.focus();
    showAuthErr('There is no account with that email yet. Create one below.');
    return;
  }
  // Account exists but only ever used Google (no password) - point them to Google.
  if(!exists.pwHash){ if(btn){btn.disabled=false;btn.textContent='Sign In';} showAuthErr('This email uses Google sign-in. Tap \u201cContinue with Google\u201d above.'); return; }
  const acct=await verifyLogin(em,pw);
  if(!acct){
    logFail(em);
    if(btn){btn.disabled=false;btn.textContent='Sign In';}
    const r=Math.max(0,10-(_fails[em]?.n||0));
    showAuthErr(r<=5 && r>0 ? 'Wrong password. Please try again. ('+r+' attempts left)' : 'Wrong password. Please try again.');
    const pf=$('a-pass'); if(pf){ pf.value=''; pf.focus(); }
    return;
  }
  loginUser(acct);
}

/* ── COMPANY SIGN-IN ──────────────────────────────────────────────────────
   Their company's system decides who they are, so this page only ever sends
   them there and brings back the code: the server checks everything else. */
async function ssoBegin(email){
  const em = String(email || '').trim().toLowerCase();
  if(!em || !em.includes('@')){
    showAuthErr('Put in your work email, then choose \u201cSign in with your company\u201d.');
    try{ $('a-email')?.focus(); }catch(e){}
    return false;
  }
  if(!(window.AMV_API && AMV_API.live)){ showAuthErr('Company sign-in needs AMV\u2019s server, and this copy is not connected to one.'); return false; }
  return (await _authWay('auth-sso', 'Opening your company\u2019s sign-in\u2026', (signal, live) => _ssoGo(em, live))) === true;
}
async function _ssoGo(em, live){
  let d;
  try{ d = await AMV_API.ssoStart(em); }
  catch(e){ if(live()) showAuthErr(e.message || 'Company sign-in is not available right now.'); return false; }
  if(!live()) return false;
  if(!d.sso){
    showAuthErr('Your company has not set up sign-in with AMV. Use your password or Google, or ask whoever runs AMV at your company.');
    return false;
  }
  let u = null; try{ u = new URL(d.url); }catch(e){}
  if(!u || u.protocol !== 'https:'){ showAuthErr('Your company\u2019s sign-in address is not one AMV will open.'); return false; }
  try{ saveStr('amv_sso_email', em); }catch(e){}
  location.assign(u.toString());
  return true;
}
async function ssoComplete(code, state){
  try{
    const d = await AMV_API.ssoFinish(code, state);
    const nm = d.name || String(d.email).split('@')[0];
    const ini = nm.split(' ').filter(Boolean).map(w=>w[0]).join('').toUpperCase().slice(0,2) || '??';
    try{ saveStr('amv_sso_email', ''); }catch(e){}
    closeOvr(); accCk(); S.ck = true;
    document.getElementById('land')?.classList.add('hidden');
    loginUser({ name: nm, email: d.email, ini, provider: 'sso' });
    toast(T('Signed in with {0}.').replace('{0}', () => d.team || T('your company')), 'success', 4000);
  }catch(e){
    openAuth('login');
    const ef = $('a-email'); if(ef) ef.value = loadStr('amv_sso_email') || '';
    showAuthErr(e.message || 'Company sign-in did not finish. Nothing was signed in.');
  }
}

// Google
function parseGJWT(token) {
  try{
    const p=token.split('.')[1];
    const b=p.replace(/-/g,'+').replace(/_/g,'/');
    return JSON.parse(decodeURIComponent(atob(b).split('').map(c=>'%'+('00'+c.charCodeAt(0).toString(16)).slice(-2)).join('')));
  }catch{return null;}
}
async function handleGoogleCred(resp) {
  // SECURE PATH: when a backend is connected, send the Google credential to our
  // own server to VERIFY it with Google (signature, audience, expiry) and mint a
  // real session. Never trust an unverified token client-side for anything
  // sensitive. We still read basic profile for instant UI, but the session of
  // record comes from the server.
  const p=parseGJWT(resp.credential);
  if(!p||!p.email){ showError(T('Google sign-in did not finish. Try again, or use your email.')); return; }

  /* WITH A SERVER, ONLY THE SERVER SIGNS ANYBODY IN (Dec 22) - the rule email
     sign-in already had. "Too many tries", a server in trouble and no connection
     used to fall through to the offline path below: a person who looked signed in,
     with no session, on screens where nothing then worked. */
  if(window.AMV_API && AMV_API.live && AMV_API.base){
      try{ await Promise.race([_loadPublicConfig(), new Promise(r=>setTimeout(r,4000))]); }catch(e){}
      let r=null;
      try{ r=await fetchDeadline(AMV_API.base.replace(/\/$/,'')+'/auth/google', {
        method:'POST', headers:{'Content-Type':'application/json'}, credentials:_authCreds(),
        // The invite code, if they arrived through one, so a Google sign-up is
        // attributed the same way an email one is. The server verifies the
        // credential itself with Google.
        body:JSON.stringify({ credential:resp.credential, ...((typeof _refPending==='function' && _refPending()) ? { ref:_refPending() } : {}),
          ...(_devTok(p.email) ? { deviceToken:_devTok(p.email) } : {}) })
      }); }catch(e){ _googleSay('AMV could not reach its server just now. Check your connection and try again.', 6500); return; }
      if(r.ok){
        let data=await r.json();
        /* An authenticator app on the account: Google proved the address, the
           app's code proves the person. */
        if(data.needsMfa){ data = await _askForMfa(data, p.email); if(!data) return; }
        if(!data || !data.token){ _googleSay('AMV could not finish signing you in just now. Nothing was signed in. Try again in a moment.', 6500); return; }
        // Spent - see doSignupForm for why it must not carry to the next account.
        try{ if(typeof _refClear==='function') _refClear(); }catch(e){}
        // server returns the verified profile + a session token
        const acct=saveGoogleAccount((data.name||p.name||p.email.split('@')[0]), (data.email||p.email));
        /* Through the setter ONLY. The saveStr beside it wrote the token
           straight to disk, past the setter that decides whether it may go
           there - so in cookie mode the one path that is supposed to keep the
           token in memory would have persisted it anyway, quietly, and the
           whole change would have been true everywhere except the screen most
           people sign in from. */
        if(data.token){ try{ AMV_API.token=data.token; }catch(e){} }
        const pic=data.picture||p.picture;
        if(pic&&acct.email){ fetch(pic).then(x=>x.blob()).then(b=>{const rd=new FileReader();rd.onload=e=>{saveStr('amv_pfp_'+acct.email,e.target.result);updateSbUser();};rd.readAsDataURL(b);}).catch(()=>{}); }
        /* accCk, not saveStr: cookie consent is per DEVICE, so it lives in the
           unscoped bucket. saveStr would file it under this account, where the
           banner - which reads the raw key - can never find it again. */
        closeOvr(); accCk(); S.ck=true;
        document.getElementById('land')?.classList.add('hidden');
        loginUser(acct); return;
      }
      const no=await r.json().catch(()=>({}));
      if(no.code==='sso_required'){ _googleSay('Your company signs in to AMV through its own system. Taking you there\u2026', 6500); ssoBegin(p.email); return; }
      const did='Google sign-in did not finish. Try again, or use your email.';
      _googleSay(no.code ? _refusalText(no, did) : did, 6500); return;
  }

  // LOCAL / DEMO PATH (no backend connected): profile is read client-side only.
  // This is the offline/demo experience; it grants no server privileges.
  const acct=saveGoogleAccount(p.name||p.email.split('@')[0], p.email);
  if(p.picture&&acct.email) {
    fetch(p.picture).then(r=>r.blob()).then(b=>{const rd=new FileReader();rd.onload=e=>{saveStr('amv_pfp_'+acct.email,e.target.result);updateSbUser();};rd.readAsDataURL(b);}).catch(()=>{});
  }
  closeOvr();
  accCk(); S.ck=true;   // per device, through the same door the banner reads
  document.getElementById('land')?.classList.add('hidden');
  loginUser(acct);
}
function initGAuth() {
  const cid=loadStr('amv_gauth');
  if(!cid||!window.google?.accounts?.id)return;
  try{ window.google.accounts.id.initialize({client_id:cid,callback:handleGoogleCred,auto_select:false,cancel_on_tap_outside:true}); }catch(e){}
}
/* In the form when it is open, where the button is; a notice otherwise. */
function _googleSay(m, ms){ if($('auth-err')) showAuthErr(m); else toast(T(m), 'info', ms); }
async function triggerGoogle() {
  const cid=loadStr('amv_gauth');
  // Real Google Sign-In: only works with a configured Client ID on a secure origin.
  if(cid && window.google?.accounts?.id){
    return _authWay('g-btn', 'Waiting for Google\u2026', (signal, live) => new Promise(done => {
      signal.addEventListener('abort', () => { try{ window.google.accounts.id.cancel(); }catch(e){} done(); });
      try{
        window.google.accounts.id.prompt(n=>{
          // If Google itself can't show the one-tap (blocked, not on HTTPS, etc.),
          // tell the user plainly instead of asking them to type an email.
          const shut = n && (n.isNotDisplayed?.() || n.isSkippedMoment?.());
          if(shut && live()) _googleSay('Google sign-in is not available here. Use your email instead; it works exactly the same.',5000);
          if(shut || n?.isDismissedMoment?.()) done();
        });
      }catch(e){
        _googleSay('Google sign-in is not available here. Use your email instead; it works exactly the same.',5000); done();
      }
    }));
  }
  /* TWO CAUSES REACH THIS LINE, AND IT USED TO NAME THE WRONG ONE.

     `window.google.accounts.id` is missing either because nobody configured
     Google sign-in, or because the browser could not fetch
     accounts.google.com at all. The second is not rare and not exotic: school
     networks, corporate filtering and whole countries block it, and the GSI
     tag in the head is `async defer`, so the page loads perfectly and the
     object simply never appears.

     Measured, with a client id configured and the host unreachable: the
     script fails with ERR_CONNECTION_RESET after twelve seconds and this
     branch fires - telling somebody whose network is the problem that AMV
     "isn't enabled yet". That is AMV taking the blame for a thing it did
     correctly, and it points the person at a fix that does not exist.

     The client id is what tells them apart. It is configured or it is not,
     and AMV knows which. There is no way to know EARLIER than the tap - a
     script that has not arrived is indistinguishable from one still on its
     way - so the tap is where this belongs, and both messages end at the
     same working door. */
  if(cid){
    _googleSay('Google sign-in could not load: this network is blocking accounts.google.com. Use your email instead; it works exactly the same.',6500);
    return;
  }
  _googleSay('Google sign-in is not switched on yet. Use your email instead; it works exactly the same.',5500);
}


function _wireHdrAuth(){
  const su=document.getElementById('hdr-signup');
  const li=document.getElementById('hdr-login');
  if(su && !su._wired){ su._wired=1; su.addEventListener('click',()=>{ try{ openAuth('signup'); }catch(e){} }); }
  if(li && !li._wired){ li._wired=1; li.addEventListener('click',()=>{ try{ openAuth('login'); }catch(e){} }); }
}
/* THE SCREEN IN THE ADDRESS IS THE FIRST SCREEN DRAWN.

   Boot renders before the later modules have been evaluated, so a section
   named in the address - #/settings, or Integrations on a return from a
   provider - could not be drawn at that moment and was applied on the next
   turn of the loop. That turn came after a paint: a reload on Settings showed
   the chat home screen, animations and all, for a few frames and then jumped.
   Measured, and part of what the owner described as the text moving on every
   refresh. The switch now happens at the end of the same script, before
   anything has been painted; the timer stays only as a fallback, and does
   nothing if the switch has already been made. */
function _showWhenReady(t){
  window.__amvBootTab=t;
  if(window._BUNDLE_READY){ _applyBootTab(); return; }
  setTimeout(_applyBootTab, 0);
}
function _applyBootTab(){
  const t=window.__amvBootTab; if(!t) return;
  window.__amvBootTab=null;
  /* NOT A MOVE ANYBODY MADE. Opened as if going back, so it is not recorded:
     recorded, it put a back arrow in the header pointing at a chat screen that
     was never shown, pushed a browser history entry for it, and the arrow
     appearing after the first paint moved the header along by its own width.
     Closed over rather than re-read from the address, because setTab clears an
     address that does not match the tab it opens. */
  let was=false;
  try{ was=_NAV.popping; _NAV.popping=true; }catch(e){}
  if(t==='integrations') _connTo=_IN0||_connPlacePage();
  /* Opened from Coding or Studio before the refresh: they are drawn first, and it over them. */
  try{ const ws=_OVER_WS.test(t) && S.user && S.user.email && sessionStorage.getItem('amv_over'); if(/^(script|studio)$/.test(ws||'')) setTab(ws); }catch(e){}
  try{ if(S.tab!==t) setTab(t); }catch(e){}
  finally{ try{ _NAV.popping=was; _navPaint(); }catch(e){} }
}
function goApp(){ try{ _wireHdrAuth(); }catch(e){} try{ const cy=document.getElementById('copy-year'); if(cy) cy.textContent=String(new Date().getFullYear()); }catch(e){} document.getElementById('land').classList.add('hidden'); document.getElementById('app').classList.add('on'); updateSbUser(); _initMobileSidebar(); _restoreSidebarState(); try{ _vcSettleObserve(); }catch(e){} try{ _applyReduceMotion(); }catch(e){} /* An address beats a remembered tab: somebody who opened #/billing asked for billing, not for wherever they were last time. But the FIRST goApp() runs at the top level of 12-handoff, while modules 13 and up are still evaluating - so a renderer that reads one of their top-level bindings throws, and `typeof x!=='undefined'` does NOT save it: typeof on a let/const still in its temporal dead zone throws too. Boot therefore always renders the tab it always rendered, and the address is applied on the next turn of the loop, once the bundle is whole. That turn is before the first paint, so there is nothing to see. */  try{ const _u=_tabFromURL(); if(_u){ if(window._BUNDLE_READY) S.tab=_u; else _showWhenReady(_u); } }catch(e){} if(_ghostAt!==null) _ghostAt=''; /* signed in or out: somewhere new */ if(S.user && _idleAs===false) _idleSoon(); setTab(S.tab); _ensureBackendSession(); try{ _applyFontSize(); }catch(e){} try{ _initOfflineWatch(); }catch(e){} try{ _initErrorBoundary(); }catch(e){} try{ syncEntitlement(); _checkUpgradeReturn(); }catch(e){} try{ _loadPartnerEngines(); }catch(e){} try{ _crewPrefetch(); }catch(e){} /* Something shared into AMV, or the icon's New chat - applied on the next turn, once the whole bundle (43-apps) has run. */ setTimeout(()=>{ try{ _applyLaunchIntent(); }catch(e){ _logErr('applyLaunchIntent', e); } try{ _iosInstallHint(); }catch(e){ _logErr('iosInstallHint', e); } },0); /* Whether a bank account is linked is the server's answer, and three different screens read it. Refreshed once on start so Crew and the chat tool are not left showing 'not connected' on a device that simply has an empty cache. */ try{ if(typeof AMVFinance!=='undefined') AMVFinance.refresh(); }catch(e){} try{ _checkTeamInvite(); }catch(e){} try{ _initKeyboardNav(); _initOverlayFocus(); _initA11y(); }catch(e){} try{ _localizePrices(document); }catch(e){} try{ const sbtn=$('sb-status'); if(sbtn) sbtn.addEventListener('click',openStatusPanel); _checkStatus(); }catch(e){} try{ _initI18nObserver(); }catch(e){} try{ _translateUI(); setTimeout(_translateUI,120); }catch(e){ console.error('Translate UI error in goApp', e); } }

/* The sidebar's "More" group was replaced by the tool rail in #sb-tools, so
   the collapsible it managed no longer exists. The function stayed behind,
   returning early on a missing element every time it was called - the same
   silent shape that made the Admin tab unreachable. Removed rather than left
   as a no-op that reads like working code. */
/* BUILD IS NOT COLLAPSED ANY MORE.

   Studio, Dev and Lab used to hide under a tappable header, and the reason was
   written down: keep the default sidebar short "- more room for Chat, Images,
   Video, Crew and Handoff". Images and Video are gone, so the room it was
   buying no longer needs buying, and the cost stayed - three of the surfaces
   AMV is for, behind an arrow, on the screen where somebody decides what this
   product does.

   They sit under a plain "Build" heading now and are always visible. The
   toggle, the remembered open/closed state and the keep-it-open-on-a-build-tab
   sync all went with it rather than being left as machinery with nothing to
   manage. All three still open the one Build surface and pick a mode inside
   it, which is what they have done since the surfaces were merged. */
/* Admin and Team are in the account menu (05-ui-blocks.js), drawn each time
   it opens: there is no tool rail left to inject them into (owner, Dec 15). */
/* On mobile the sidebar is a fixed overlay - start it collapsed so it
   never covers the content on load. On desktop it stays open. */
function _initMobileSidebar(){
  try{
    const isMobile = window.matchMedia('(max-width:720px)').matches;
    const sb=$('sb'), ab=$('abody');
    if(isMobile){
      S.sbOpen=false;
      if(sb) sb.classList.add('cl');
      if(ab) ab.classList.add('sb-collapsed');
    } else {
      S.sbOpen=true;
      if(sb) sb.classList.remove('cl');
      if(ab) ab.classList.remove('sb-collapsed');
    }
    _bnPaint();
  }catch(e){}
  /* The phone layout's first paint has the menu closed already (styles.css,
     html:not(.sb-init)); from the next frame on it slides when it is opened
     and closed, as it always has. A frame later, so the boot state itself is
     never animated. */
  try{ requestAnimationFrame(()=>{ try{ document.documentElement.classList.add('sb-init'); }catch(e){} }); }catch(e){}
}
/* THE PHONE HAS ONE NAVIGATION (owner, Nov 24). It had a bottom bar listing
   New chat, Build and Crew, and the side menu listing them again - and the
   menu's bottom row of tools sat under the bar. The bar is gone: the top bar
   opens the menu, which holds every place, and New chat is in the top bar. */
window._initMobileSidebar=_initMobileSidebar;

/* THE PHONE'S BAR OF FOUR (owner, Nov 25). The two most used assistants both
   moved their phone apps to a bottom bar of four in the week of Nov 19, and
   kept the side menu for history - this is that shape (docs/RESEARCH.md,
   Controls). The four are the places used most; the menu keeps the chats and
   everything else, and on a phone does not list the four again. Built from
   markup in index.html; shown by the stylesheet at phone width only. */
const _BN = [
  { tab:'chat',  label:'Chat',  on:['chat'], svg:'<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>' },
  { tab:'build', label:'Build', on:['build','dev','lab','studio','script'], svg:'<path d="M12 2 2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>' },
  { tab:'crew',  label:'Crew',  on:['crew'], svg:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>' },
  { tab:'tasks', label:'Tasks', on:['tasks'], svg:'<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>' },
];
function _bnPaint(){
  const nav = $('bottom-nav'); if(!nav) return;
  if(!nav.firstChild){
    nav.innerHTML = _BN.map(i => '<button type="button" class="bn-item" data-bntab="'+i.tab+'">'+
      '<span class="bn-ic" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+i.svg+'</svg></span>'+
      '<span class="bn-lbl">'+escH(T(i.label))+'</span></button>').join('');
    nav.addEventListener('click', e => {
      const b = e.target.closest('[data-bntab]'); if(!b) return;
      if(S.sbOpen && window.matchMedia('(max-width:720px)').matches) toggleSb();
      if(b.dataset.bntab === 'build') return _bnBuild(b);
      setTab(b.dataset.bntab);
    });
  }
  nav.querySelectorAll('[data-bntab]').forEach(b => {
    const on = _BN.find(i => i.tab === b.dataset.bntab).on.includes(S.tab);
    b.classList.toggle('on', on);
    if(on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
}
/* Build on the phone's bar offers its two places, as the sidebar does. */
function _bnBuild(at){
  const was = document.getElementById('bn-build'); if(was){ was.remove(); return; }
  const m = document.createElement('div'); m.className = 'ctxm'; m.id = 'bn-build'; m.setAttribute('role', 'menu');
  [['script', 'Coding'], ['studio', 'Studio']].forEach(([t, l]) => {
    const i = document.createElement('button'); i.type = 'button'; i.className = 'ctxi'; i.setAttribute('role', 'menuitem');
    i.textContent = T(l); i.onclick = () => { m.remove(); _wsLibrary(t); }; m.appendChild(i);
  });
  document.body.appendChild(m);
  const r = at.getBoundingClientRect();
  m.style.left = _menuX(r, m.offsetWidth);
  m.style.top = (r.top - m.offsetHeight - 8) + 'px';
  setTimeout(() => document.addEventListener('click', function x(e){ if(!m.contains(e.target)){ m.remove(); document.removeEventListener('click', x); } }), 30);
  try{ m.firstChild.focus(); }catch(e){}
}
try{ window._bnPaint = _bnPaint; }catch(e){}

/* THE LAYOUT WAS DECIDED ONCE, AT BOOT, AND NEVER AGAIN.

   _initMobileSidebar picks phone-or-desktop from the viewport and runs from
   goApp(). Nothing in the product listened for the viewport CHANGING - no
   resize handler, no orientationchange, nothing.

   So: open AMV on a phone held sideways. 844px is over the 720 breakpoint, so
   it boots in desktop mode with the sidebar open. Turn the phone upright and
   the viewport becomes 390px - and the sidebar stays open, sitting on top of
   the conversation. The chat is squeezed into what is left, replies are cut
   off mid-word, and the send button is behind the panel. Which is exactly the
   three things the owner reported as separate faults: "down and side on
   mobile", "no send button showing", and a reply that looks "off centred and
   smushed". One cause.

   matchMedia's change event is the right listener rather than resize: it fires
   when the breakpoint is CROSSED and not on every pixel of a drag, so somebody
   who deliberately collapsed their sidebar on a desktop does not have it
   reopened by nudging the window. */
try{
  const _mqPhone = window.matchMedia && window.matchMedia('(max-width:720px)');
  if(_mqPhone && _mqPhone.addEventListener){
    _mqPhone.addEventListener('change', ()=>{
      try{
        _initMobileSidebar();
        /* A desktop rail preference is only meaningful on a desktop, and
           _initMobileSidebar has just cleared it on the way down. */
        if(typeof _restoreSidebarState==='function') _restoreSidebarState();
      }catch(e){}
    });
  }
}catch(e){}
async function _ensureBackendSession(){
  try{
    /* SAFARI FORGOT WHO WAS SIGNED IN; THE COOKIE DID NOT (LESSONS 553).

       Safari clears a site's storage after seven days without a visit, but
       keeps the cookies its server set. So a weekly visitor arrives with no
       account remembered here and a sign-in cookie still valid - and everything
       below starts from "who is signed in", which is now nobody. The server
       leaves a readable marker beside the cookie (it carries no credential);
       when it is there and nobody is, one renewal is asked for, and the account
       it names is signed in. A refusal clears the marker so it is never asked
       twice; a network failure leaves it for the next visit. */
    if(window.AMV_API && AMV_API.live && !(S.user && S.user.email) && /(?:^|;\s*)amv_si=1/.test(document.cookie || '')){
      AMV_API.cookieAuth = true;
      let ok = false; try{ ok = await AMV_API._doRefresh(); }catch(e){}
      const who = AMV_API._who;
      if(ok && who && who.email && !(S.user && S.user.email)){
        const nm = who.name || who.email.split('@')[0];
        const ini = nm.split(' ').filter(Boolean).map(w=>w[0]).join('').toUpperCase().slice(0,2) || '??';
        loginUser({ name:nm, email:who.email, ini, provider:'email' });
      } else if(!ok){
        AMV_API.cookieAuth = false;
        if(AMV_API._refreshDenied){ try{ document.cookie = 'amv_si=; Max-Age=0; Path=/; Secure; SameSite=Lax'; }catch(e){} }
      }
      return;
    }
    if(window.AMV_API && AMV_API.live && S.user && S.user.email){
      // valid token already? nothing to do.
      if(AMV_API.token && AMV_API.tokenValid()) return;
      // Token missing or expired, but we hold a refresh token → refresh NOW,
      // on boot, so the first authenticated action doesn't eat a 401+retry
      // round-trip. Single-flight in _doRefresh means this is safe to call
      // even if something else triggers a refresh at the same time.
      /* OR THE COOKIE, WHICH THIS SIDE CANNOT SEE.

         The guard was `if(AMV_API.refreshTok)` - correct while the refresh
         token was in storage, and false for every cookie-mode session, where
         the browser holds it and script cannot read it. Left as it was, a
         reload would have restored nothing: no token, no refresh attempted,
         and a person signed out by the act of pressing F5 with a valid session
         sitting in a cookie. */
      if(AMV_API.refreshTok || AMV_API.cookieAuth || _authCreds() === 'include'){
        try{ await AMV_API._doRefresh(); }catch(e){ /* fall through */ }
      }
      // If refresh failed (or there was none), we keep whatever token we have;
      // the proxy will 401 and the user is cleanly asked to sign in again. For
      // password accounts we can't silently re-auth (no stored password).
    }
  }catch(e){ /* backend offline → app falls back to direct mode */ }
  finally{
    /* THE RESTORE IS OVER, whichever way it went. Cleared first - a flag left set would make
       hasSession permanently true and turn a signed-out person into a screen full of controls that
       401. The screen was drawn as somebody signed in and its questions waited (AMV_API.ready), so
       when there is a session it is right as it stands: drawing it again on every refresh was the
       second loader (owner, Dec 23). Again only when it rested on what is not so - there is no
       session after all, or this is the owner's account, which only the token says. */
    try{
      if(window.AMV_API && AMV_API._restoring){
        AMV_API._restoring = false;
        if(S.tab && (!AMV_API.token || (isOwnerMode() && /^(admin|settings|billing|usage|plans|upgrade|spend)$/.test(S.tab)))) setTab(S.tab);
        if(typeof updateSbUser === 'function') updateSbUser();
      }
    }catch(e){ try{ _logErr('session.restored', e); }catch(_e){} }
    /* The server says this device has no session and nothing here can renew
       one: ask for the sign-in now, on this screen, rather than let every
       screen fail one after another with "session expired". */
    try{
      if(window.AMV_API && AMV_API.live && AMV_API._refreshDenied && S.user && S.user.email
         && !(AMV_API.token && AMV_API.tokenValid())) _askToSignInAgain();
    }catch(e){}
    /* The returning visit's door into sync. After the refresh, not before: a
       reload begins with no access token in hand, so asked any earlier this
       reads "no session" and does nothing at all. */
    try{ _syncBootstrap(); }catch(e){}
    try{ _arrivalReport(); }catch(e){}
    /* A connection approved at a provider just before this load finishes now
       that there is a session to finish it with - or asks for one. */
    try{ if(typeof _finishPendingConnect === 'function') _finishPendingConnect(); }catch(e){ try{ console.error('AMV: a pending connection could not be finished', e); }catch(_){} }
  }
}
function toggleSb(){
  const sb=$('sb'); if(!sb) return;
  const ab=$('abody');
  const isMobile=window.matchMedia('(max-width:720px)').matches;
  if(isMobile){
    // Mobile: slide the overlay sidebar in/out
    S.sbOpen=!S.sbOpen;
    S.sbOpen?sb.classList.remove('cl'):sb.classList.add('cl');
    try{ if(ab) ab.classList.toggle('sb-collapsed', !S.sbOpen); }catch(e){}
    try{
      let bd=$('sb-backdrop');
      if(!bd){ bd=document.createElement('div'); bd.id='sb-backdrop'; bd.addEventListener('click',()=>toggleSb()); (ab||document.body).appendChild(bd); }
      bd.classList.toggle('on', S.sbOpen);
    }catch(e){}
    return;
  }
  // Desktop: collapse to a slim icon rail (not fully hidden), remembered.
  const rail=document.body.classList.toggle('sb-rail'); _artRail=false;   // their own choice now, not the open page's
  try{ saveStr('amv_sb_rail', rail?'1':'0'); }catch(e){}
}
/* SWIPE TO OPEN THE MENU ON A PHONE (Dec 8; the leading assistants' phone
   apps open their history with a swipe). A swipe right of 80px or more, begun
   in the left half of the screen, opens it; a swipe left closes it. Not from
   the outer 20px, which is the browser's own back gesture on a phone, and not
   from anything that scrolls sideways itself - code, a table, a text box -
   nor a swipe that is mostly up or down, which is somebody scrolling. */
const _SWIPE_SKIP = 'pre, code, table, input, textarea, select, [contenteditable="true"], .tbl-wrap, [data-noswipe]';
function _swipeScrollsSideways(el){
  for(let n = el, i = 0; n && n !== document.body && i < 8; n = n.parentElement, i++){
    if(n.scrollWidth > n.clientWidth + 4){ const o = getComputedStyle(n).overflowX; if(o === 'auto' || o === 'scroll') return true; }
  }
  return false;
}
let _swipe = null;
function _swipeStart(e){
  _swipe = null;
  if(!window.matchMedia('(max-width:720px)').matches || !e.touches || e.touches.length !== 1) return;
  const t = e.touches[0], el = e.target instanceof Element ? e.target : null;
  if(el && (el.closest(_SWIPE_SKIP) || _swipeScrollsSideways(el))) return;
  const open = !!S.sbOpen;
  if(!open && (t.clientX < 20 || t.clientX > innerWidth / 2)) return;
  _swipe = { x: t.clientX, y: t.clientY, at: Date.now(), open };
}
function _swipeEnd(e){
  const sw = _swipe; _swipe = null;
  if(!sw || !e.changedTouches || !e.changedTouches.length) return;
  const t = e.changedTouches[0], dx = t.clientX - sw.x, dy = Math.abs(t.clientY - sw.y);
  if(Date.now() - sw.at > 800 || dy > Math.abs(dx) * 0.6) return;
  if(!sw.open && dx >= 80 && !S.sbOpen) toggleSb();
  else if(sw.open && dx <= -80 && S.sbOpen) toggleSb();
}
try{ document.addEventListener('touchstart', _swipeStart, { passive: true }); document.addEventListener('touchend', _swipeEnd, { passive: true }); }catch(e){ console.warn('[AMV] swipe to open the menu is unavailable', e); }
// Restore the desktop rail preference on load.
function _restoreSidebarState(){
  try{
    if(!window.matchMedia('(max-width:720px)').matches && loadStr('amv_sb_rail')==='1'){
      document.body.classList.add('sb-rail');
    }
  }catch(e){}
}
try{ window._restoreSidebarState=_restoreSidebarState; }catch(e){}
/* The tabs that have an address of their own. Billing was asked for by name;
   the rest are here because a link to them is a thing somebody would send -
   and because a reload keeps you only where the address says you are.
   Integrations was missing, so pressing F5 there dropped the owner on chat,
   in the middle of connecting apps. Tasks, Spending, Memory and Team were
   missing for the same reason. Build is left out on purpose: it has modes and
   a project inside it, and an address that named only the tab would reopen
   the wrong one. */
/* Every screen somebody works on has an address (owner, Nov 25: "when I
   refresh it should keep me on Build, Handoff..."). A reload on a screen
   that had none fell back to a new chat. */
const _URL_TABS={ billing:'billing', plans:'plans', upgrade:'upgrade',
                  settings:'settings', help:'help', crew:'crew', market:'market',
                  integrations:'integrations', tasks:'tasks', spend:'spending',
                  memory:'memory', team:'team',
                  script:'coding', studio:'studio', build:'build', dev:'code', lab:'lab', handoff:'handoff', handoffs:'handoffs',
                  usage:'usage' };
const _tabForSlug=(slug)=>slug==='design'?'studio':slug==='script'?'script':(Object.keys(_URL_TABS).find(k=>_URL_TABS[k]===slug)||'');

/* DOES THIS HOST SERVE THE APP AT A BARE PATH? ASK THE ADDRESS BAR.

   `/billing` only works if the host is configured to serve index.html for
   every path. Nothing in this repository can see that setting - but the page
   can observe the CONSEQUENCE of it: if this script is running and the address
   is `/billing`, then the host just served index.html for `/billing`, which is
   the whole question. A rewrite that exists proves itself by the app being
   here to ask.

   That is why the path form is never WRITTEN unless it has already been seen
   working. Writing it first is the trap the comment in setTab describes - an
   address that works until somebody refreshes is worse than no address - and
   on a host with no rewrite every one of those links would 404 the moment it
   was shared. */
/* The work the address names (?w=), read once as the page starts - before
   boot draws the remembered tab, which takes it out of the address. Coding
   and Studio open it the first time they are drawn (workspace.js). */
const _W0=(()=>{ try{ return new URLSearchParams(location.search).get('w')||''; }catch(e){ return ''; } })();
/* The category of Connections the address names (?in=), read at the same moment; and the one that is
   about to be opened: whoever opens Connections any other way opens its first page. */
const _IN0=(()=>{ try{ return (/^[a-z]{2,20}$/.exec(new URLSearchParams(location.search).get('in')||'')||[''])[0]; }catch(e){ return ''; } })();
let _connTo='';
let _pathRouting=false;
function _slugFromPath(){
  try{
    const m=/^\/([a-z]+)\/?$/.exec(location.pathname||'');
    return m?m[1]:'';
  }catch(e){ return ''; }
}
/* Read the address on the way in, so the link works and not just the button. */
function _tabFromURL(){
  try{
    const m=/^#\/([a-z]+)$/.exec(location.hash||'');
    /* The address in a family invitation's email. Family is listed in Settings
       only for a family's own members, and somebody just invited is not one
       yet - "go to Settings, then Family" led them to a list without it. */
    if(m && m[1]==='family'){ S.settingsPane='family'; return 'settings'; }
    if(m) return _tabForSlug(m[1]);
    /* No hash. A path we recognise means the host rewrote to get here. */
    const hit=_tabForSlug(_slugFromPath());
    if(hit) _pathRouting=true;
    return hit;
  }catch(e){ return ''; }
}
try{ window._tabFromURL=_tabFromURL; window._URL_TABS=_URL_TABS;
     window._slugFromPath=_slugFromPath;
     window._pathRoutingOn=()=>_pathRouting; }catch(e){}

/* ── WHERE YOU JUST WERE ──────────────────────────────────────────────────

   "Make sure I can always return to where I just was without reclicking
   Settings." AMV remembered exactly one step - the screen before Settings -
   and wrote each new screen over the address with replaceState, so neither a
   back arrow nor the browser's or phone's Back could step back through it:
   Back left the site.

   Now every screen change is remembered (the Settings section included, so
   Back from Team lands on the Settings page you opened Team from), the top
   bar shows a Back arrow whenever there is somewhere to go back to, and each
   change is also a browser history entry, so the phone's Back button walks
   the same path. Both go through `navBack`, which moves without recording -
   otherwise Back would record where you left and Back again would bounce. */
const _NAV = { stack: [], fwd: [], popping: false, going: false, owed: 0, run: Date.now(), MAX: 40 };
/* What an entry of AMV's says: its place in the walk, and which walk. A page that starts, starts its walk
   anew; one from before a refresh had the same numbers, and Back from the next screen did nothing. */
const _navMark = (n) => ({ amvNav: n, amvRun: _NAV.run });
/* A pane is the page inside a tab: the Settings section, Crew's country
   pages (S.crewPage), or a category of Connections (S.connPage). */
function _navPane(t){
  if(t === 'settings') return S.settingsPane || null;
  if(t === 'crew') return S.crewPage || null;
  if(t === 'integrations') return S.connPage || null;
  return null;
}
function _navHere(){
  try{ return { tab: S.tab, pane: _navPane(S.tab), ws: _wsUnder }; }
  catch(e){ return null; }
}
const _navSame = (a, b) => !!(a && b && a.tab === b.tab && (a.pane || null) === (b.pane || null));
function _navRecord(from, to){
  if(_NAV.popping || !from || !from.tab || _navSame(from, to)) return;
  if(_navSame(_NAV.stack[_NAV.stack.length - 1], from)) return;
  /* A new step ends the road ahead, as it does in the browser. */
  _NAV.fwd.length = 0;
  _NAV.stack.push(from);
  if(_NAV.stack.length > _NAV.MAX) _NAV.stack.shift();
  if(_NAV.going) _NAV.owed++;   // the browser is still on its way back: this step is written when it is there
  else try{ history.pushState(_navMark(_NAV.stack.length), '', location.href); }catch(e){}
  _navPaint();
}
/* SETTINGS CLOSED IS A STEP BACK, IN THE BROWSER TOO (Dec 25). Closing it took the steps out of this
   list and left their entries in the browser's: the next press on Back after going on to another
   screen landed on one of those and did nothing but change the address. `n` steps were taken, from the
   entry that said `from`. The browser goes back a moment later, and says so with a popstate. */
function _navDrop(n, from){
  if(!n || !(history.state && +history.state.amvNav === from)) return;
  _NAV.going = true; history.go(-n);
}
function _navLanded(){
  const owed = _NAV.owed, n = _NAV.stack.length - owed; _NAV.going = false; _NAV.owed = 0;
  history.replaceState(_navMark(n), '');
  for(let i = 1; i <= owed; i++) history.pushState(_navMark(n + i), '', location.href);
  _addrPaint(S.tab);
}
function _navGo(to){
  _NAV.popping = true;
  try{
    if(to.tab === 'settings') S.settingsPane = to.pane || null;
    if(to.tab === 'crew') S.crewPage = to.pane || '';
    if(to.tab === 'integrations') _connTo = to.pane || '';
    if(to.ws && _wsHere() !== to.ws) setTab(to.ws);   // it was opened from there: there it is opened again
    setTab(to.tab);
  } finally { _NAV.popping = false; }
  _navPaint();
}
/* The arrow and the browser's Back are the same action. When AMV wrote the
   browser entry, going back through the browser keeps the two in step; the
   popstate handler below does the moving. */
function navBack(){
  if(!_NAV.stack.length) return false;
  let viaBrowser = false;
  try{ viaBrowser = !!(history.state && history.state.amvNav); }catch(e){}
  if(viaBrowser){ try{ history.back(); return true; }catch(e){} }
  _navGo(_NAV.stack.pop());
  return true;
}
function _navPaint(){
  const b = document.getElementById('nav-back');
  /* Only in Coding and Studio, and it goes to the main chat (owner, Dec 15:
     "remove the arrow that retraces my steps"). The browser's own Back still
     walks the path. */
  if(b) b.hidden = !document.body.classList.contains('ws-on');
}
try{
  /* BACK AND FORWARD. Every popstate used to be read as Back, so the browser's
     Forward popped the stack once more and landed on whatever came before -
     Crew, Handoff, Back, Forward went to Chat. Each entry AMV writes carries
     its place in the walk (amvNav, kept by setTab's address rewrites), so the
     entry the browser lands on says which way it moved, and how far. */
  history.replaceState({ ...history.state, ..._navMark(0) }, '');
  window.addEventListener('popstate', () => {
    if(_NAV.going){ _navLanded(); return; }
    const at = (history.state && history.state.amvRun === _NAV.run && +history.state.amvNav) || 0;
    /* AN ADDRESS TYPED OR PASTED OVER THIS ONE (Dec 22) has none of AMV's marks. It was
       read as the first entry of all, so a link to Plans pasted into a tab already on
       AMV opened chat, or changed nothing under an address that said Plans. It is one
       more step of the walk; one that names no screen leaves you where you are. */
    if(location.hash && !(history.state && 'amvNav' in history.state)){
      const from = _navHere(), to = _tabFromURL(), go = !!(to && from && to !== from.tab);
      if(go){ _NAV.fwd.length = 0; _NAV.stack.push(from); }
      history.replaceState(_navMark(_NAV.stack.length), '');
      if(go) _navGo({ tab: to, pane: _navPane(to) });
      return;
    }
    const was = _navHere();
    let cur = was;
    while(at < _NAV.stack.length){ const t = _NAV.stack.pop(); if(cur) _NAV.fwd.push(cur); cur = t; }
    while(at > _NAV.stack.length && _NAV.fwd.length){ const t = _NAV.fwd.pop(); if(cur) _NAV.stack.push(cur); cur = t; }
    if(cur && cur !== was){ _navGo(cur); return; }
    /* An entry from before a refresh: this walk knows nothing of it, and its address says which screen. */
    const to = _tabFromURL() || 'chat';
    if(was && _URL_TABS[was.tab] !== _URL_TABS[to]) _navGo({ tab: to, pane: _navPane(to) });
  });
}catch(e){}
try{ window.navBack = navBack; window._NAV = _NAV; window._navRecord = _navRecord; }catch(e){}

/* WHERE THE KEYBOARD LANDS ON A NEW SCREEN (Nov 30, Build 20 audit A17).
   Upgrade, and every button that opens a screen from inside the one it
   replaces, took its focus away with it: a keyboard or screen-reader user was
   left on the page itself, with Tab starting again from the top. When - and
   only when - focus has fallen to nothing, it goes to the new screen's
   heading, which is read out and is where Tab carries on from. Focus that is
   still on something (a menu item, the sidebar) is left exactly where it is. */
function _focusLandsOnView(){
  const lost = () => { const a = document.activeElement; return !a || a === document.body || a === document.documentElement || !a.isConnected; };
  const go = () => {
    if(!lost()) return;
    if(document.querySelector('#ovr.on, #ovr > *')) return;
    const h = document.querySelector('#vc h1, #vc h2, #app main h1, #app main h2');
    if(!h || !h.getClientRects().length) return;
    if(!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1');
    try{ h.focus({ preventScroll:true }); }catch(e){}
  };
  requestAnimationFrame(() => requestAnimationFrame(go));
}
/* CODING AND STUDIO STAY WHERE THEY ARE (owner, Dec 25: "if I click the profile in Studio or Coding, it
   stays in Studio or Coding. It doesn't show anything else"). Settings is a window over the screen
   somebody is on, but the frame around that screen turned into the main AMV behind it - its side bar, its
   name on top - and back again on closing. What is opened FROM Coding or Studio and belongs to the account
   (Settings, Help) keeps the frame it was opened from, over a refresh too (`amv_over`, read by boot.js). */
const _WS_TABS=/^(script|studio|build|dev|lab)$/, _OVER_WS=/^(settings|help)$/;
let _wsUnder='';
/* 'script', 'studio' or '': the one somebody is in, on its own screens and behind those two. */
function _wsHere(){ return S.tab==='studio' ? 'studio' : _WS_TABS.test(S.tab) ? 'script' : _OVER_WS.test(S.tab) ? _wsUnder : ''; }
/* And closing Settings takes the window away, no more: drawn again, the preview went blank for a moment
   and the page was back at its top. Only when something it is drawn from has changed meanwhile (the
   language, the plan, the projects) is it drawn again. */
let _wsKept=null;
const _wsDrawn=()=>{ const v=$('vc'), ws=_wsHere(); return { ws, el: v && v.firstElementChild, of: [_lang(), loadStr('amv_plan'), JSON.stringify([_activeSession, _WS_HOME]), _SESSIONS.map(s=>s.id+s.title+!!s.pinned+(_WS_HOME[ws]?s.updated:'')).join()].join('|') }; };
try{ window._wsHere=_wsHere; }catch(e){}
function _addrPaint(t){
  /* THE ADDRESS BAR SAYS WHERE YOU ARE - AS A HASH, AND THAT IS DELIBERATE.

     Asked for as "/billing". A bare path cannot be served: what the host
     publishes is the `public/` folder as static files, with no rewrite rule
     anywhere in this repository, so a visitor who reloads on /billing or
     pastes the link gets a 404 from the host before AMV runs at all. A URL
     that only works until somebody refreshes is worse than no URL.

     `#/billing` is the same address in a form that survives both: the host
     always serves index.html, and the hash is read back on boot below. If the
     bare path is wanted, it is one rewrite rule on the host - every request to
     index.html - and that is the owner's to add, not something this file can
     assert from here. */
  try{
    /* The open project or design (?w=, workspace.js) belongs to Coding and
       Studio only; anywhere else it is taken out of the address. So is the
       category of Connections (?in=) that is open. */
    const _q=(()=>{ const q=new URLSearchParams(location.search); if(!_wsHere()) q.delete('w'); if(S.connPage) q.set('in',S.connPage); else q.delete('in'); const s=q.toString(); return s?'?'+s:''; })();
    const _slug=_URL_TABS[t];
    if(_slug){
      /* Paths only once this host has shown it serves them (see _tabFromURL).
         Otherwise the hash, which needs nothing from the host and survives a
         refresh anywhere. */
      if(_pathRouting){
        const want='/'+_slug;
        if(location.pathname!==want) history.replaceState(history.state,'',want+_q);
      } else {
        const want='#/'+_slug;
        if(location.hash!==want) history.replaceState(history.state,'',location.pathname+_q+want);
      }
    } else if(_pathRouting && _slugFromPath()){
      history.replaceState(history.state,'','/'+_q);
    } else if(/^#\/[a-z]+$/.test(location.hash||'')){
      history.replaceState(history.state,'',location.pathname+_q);
    }
    if(location.search!==_q) history.replaceState(history.state,'',location.pathname+_q+location.hash);
  }catch(e){}
}
function setTab(t){
  try{ _focusLandsOnView(); }catch(e){}
  try{ if(t==='settings' && S.tab && S.tab!=='settings') S._preSettingsTab=S.tab; }catch(e){}
  /* Remembered before anything changes, and only when the move is really
     happening - the sign-in gate below can still refuse it, so the record is
     made where S.tab is actually written. */
  const _navFrom = _navHere();
  /* Counted here because this is the one place every surface is opened through,
     so the count cannot drift from what somebody actually did. The nudge itself
     is checked after the view has rendered, never before. */
  try{ if(typeof _habitTouch==='function') _habitTouch(t); }catch(e){}
  // Leaving a workspace tool (Dev/Lab/Studio): save its work to Recents, then
  // reset it so the next visit starts fresh (the work stays saved and resumable).
  // Skip entirely while resuming - _sessResume restores state and then navigates,
  // and we must not save/reset over the freshly restored session.
  try{
    const prev=S.tab, pk=_wsKind(prev);
    if(!_resumingSession && pk && prev!==t){
      /* LEAVING THE ROOM IS NOT THE SAME AS FINISHING.

         This saved the work and then deliberately forgot you had been in it -
         _sessLeave clears the active pointer and _resetToolState wipes the
         tool - so a glance at chat and back put you on "What should we build?"
         with your project sitting in Recents, to be found again by name. The
         comment for it said "the next visit starts fresh", which is true and is
         not what somebody stepping away for ten seconds wants.

         Lab was already exempt, with a comment saying leaving and coming back
         keeps your code and only the "+" button or a page refresh starts fresh.
         That is the right rule and there was never a reason it stopped at Lab.
         So all three keep their state, and the difference between "I looked at
         something else" and "I am done" is drawn where it belongs: the explicit
         new-build control, which still leaves and resets.

         A refresh still lands on the main page, because none of this survives
         in memory - which is the other half of what was asked for. */
      _sessFlush(pk);
    }
  }catch(e){}
  /* Auth gate: a logged-out visitor can browse chat and Crew, but USING any AMV
     feature requires an account.

     Crew is off this list on purpose, and it is the only one. The screen a
     signed-out visitor gets there is the same one somebody on the free plan
     gets - the catalogue, browsable, with every toggle refusing and saying why
     - because the question Crew answers is "what would this do for me", and
     that is asked before signing up, not after. Both things it reads from the
     server are public catalogues with no account behind them: the everyday
     jobs for a country, and the counts of what people run. Nothing on it acts,
     spends or reads anything belonging to anybody.

     The rest stay gated. They are not descriptions of the product, they are
     the product: they write data, spend money, or show something that belongs
     to an account. */
  const _gatedTabs=['build','script','studio','dev','lab','handoff','handoffs','workspaces','memory','team','market','tasks','integrations','apps','extensions','prompts'];
  if((!S.user||!S.user.email) && _gatedTabs.indexOf(t)>=0){
    try{ openAuth('signup', T('Create a free account to use {0}.').replace('{0}', T({script:'Coding',dev:'Coding',integrations:'Connections',apps:'Connections',handoffs:'Handoff',prompts:'Prompt library',extensions:'Extensions'}[t]||t.charAt(0).toUpperCase()+t.slice(1)))); }catch(e){}
    return;
  }
  try{ if(t!=='team'){ sessionStorage.removeItem('amv_team_setup'); if(window.AMVTeam && AMVTeam.stopPresence) AMVTeam.stopPresence(); } }catch(e){}
  /* The connector directory's own page state. A screen somebody left is not
     where they are when they come back. */
  try{ if(t!=='integrations' && typeof _cdirReset==='function') _cdirReset(); }catch(e){}
  /* Crew's country pages are pages of Crew: leaving the tab leaves them, and
     coming back opens Crew's own page. The country chosen on them stays. */
  try{ if(t!=='crew' && S.crewPage) S.crewPage=''; }catch(e){}
  /* Connections is left as it stood, so Back finds the very spot; and it opens on the category that
     was asked for, or on its first page. */
  try{ if(S.tab==='integrations' && window._clKeep) window._clKeep(); }catch(e){}
  S.connPage = t==='integrations' ? _connTo : ''; _connTo='';
  /* The old Build names are Script: moving inside it is not a step to go back through. */
  try{ _navRecord(_navFrom, { tab: /^(dev|lab|build)$/.test(t) ? 'script' : t, pane: _navPane(t) }); }catch(e){}
  const _ws=_wsHere(); let _same=false;
  try{
    if(t==='settings' && S.tab===_ws) _wsKept=_ws ? _wsDrawn() : null;
    else if(S.tab==='settings' && t===_ws && _wsKept){ const now=_wsDrawn(); _same=!!now.el && now.ws===_wsKept.ws && now.el===_wsKept.el && now.of===_wsKept.of; }
  }catch(e){ _logErr('ws.kept', e); }
  if(t!==S.tab) try{ _menuShut(); }catch(e){ _logErr('setTab.menus', e); }
  _wsUnder=_OVER_WS.test(t) ? _ws : '';
  S.tab=t; _artStay();
  /* CHOOSING A PLAN IS A SCREEN OF ITS OWN (Nov 27, the owner: "the billing
     page is centred but when you click on Pro, Ultra etc. it is not"). Billing
     opens in the Settings panel, centred on the window; Plans and Upgrade were
     drawn beside the side menu, so their middle sat 125px right of the
     screen's. They now take the whole window, as a checkout does - the menu
     steps aside while they are open and is back the moment you leave. */
  try{ document.body.classList.toggle('pay-full', t==='plans' || t==='upgrade'); }catch(e){}
  /* The job that sent somebody to the plans is gone back to from there, not from a
     visit to the plans made later from somewhere else. */
  if(!/^(plans|upgrade|billing|settings)$/.test(t)) S.plansFrom=null;
  /* Script and Studio are pages of their own: AMV's sidebar steps aside. */
  try{ document.body.classList.toggle('ws-on', !!_wsHere()); _navPaint(); }catch(e){}
  _addrPaint(t);
  /* New chat is an action, not a place: the open conversation is marked in
     Recents, so this entry is never shown as the one you are on. */
  /* My handoffs lights Handoff (Build 26 A090). */
  document.querySelectorAll('.snb').forEach(b=>b.classList.toggle('on',(b.dataset.tab===t || (t==='handoffs' && b.dataset.tab==='handoff')) && b.dataset.tab!=='chat'));
  try{ _bnPaint(); }catch(e){ console.error('AMV: the phone bar could not be drawn', e); }
  /* (old 'More' section removed - tools now live in the bottom-left row) */
  /* (The page's name used to be repeated in the middle of the top bar, right
     above the page's own title - removed Dec 15, owner-approved suggestion 2.) */
  // On mobile, close the overlay sidebar after picking a destination
  try{
    if(window.matchMedia('(max-width:720px)').matches){
      const sb=$('sb'),ab=$('abody');
      S.sbOpen=false; if(sb)sb.classList.add('cl'); if(ab)ab.classList.add('sb-collapsed');
      const bd=$('sb-backdrop'); if(bd) bd.classList.remove('on');
    }
  }catch(e){}
  if(_same) _settingsLayerClose();
  else {
    renderView();
    if(t !== 'settings') _ghost(t);
    try{ _mountMobilePaneToggle(t); }catch(e){}
    if(t==='help' && _wsHere() && window._wsSideDraw) window._wsSideDraw();   // its left bar: none of its rows is where you are
  }
  try{ if(_lang()!=='auto'&&_lang()!=='en'){ _translateUI(); } }catch(e){}
  try{ _initA11y(); }catch(e){}
  try{ setTimeout(()=>{ if(typeof maybeHabitNudge==='function') maybeHabitNudge(); }, 1200); }catch(e){}
}

/* ── Mobile: stack the workbench panes and toggle between them ──────────────
   Dev and Lab show an input pane and an output pane side by side. On a phone
   that leaves each ~195px wide and the code editor unusably short. On mobile we
   stack them and show one at a time; this injects the Editor/Preview switch and
   drives the .mv-show-out class the mobile CSS keys off. No-op on desktop. */
function _mountMobilePaneToggle(tab){
  const onMobile = window.matchMedia('(max-width:760px)').matches;
  if(tab==='script'||tab==='build') tab=_wsKind('script');

  const spec = tab==='dev'
    ? { shell:'.dev-shell', blank:'dev-blank', inLabel:'Build', outLabel:'Preview', barSel:'.dev-prev-bar' }
    : tab==='lab'
    ? { shell:'.lab-split', blank:null, inLabel:'Editor', outLabel:'Output', barSel:'.lab-out-top' }
    /* Studio was the one Build surface without this (AMV-D007 step 5). Measured
       on a 390px phone: its side panel took 575px of an 844px screen and the
       live preview - the entire point of a design canvas - got a 190px strip.
       Nothing was broken, everything was reachable; it was simply the only one
       of the three that could not give the result the full screen. */
    : tab==='studio'
    ? { shell:'.studio-canvas', blank:null, inLabel:'Design', outLabel:'Preview', barSel:'.studio-frame-bar' }
    : null;
  if(!spec) return;

  const shell = document.querySelector(spec.shell);
  if(!shell) return;

  // clean any stale toggle first (tab re-renders)
  document.querySelectorAll('.mv-toggle').forEach(el=>el.remove());
  shell.classList.remove('mv-show-out');
  if(!onMobile) return;
  if(spec.blank && shell.classList.contains(spec.blank)) return;   // nothing to toggle yet

  const bar = document.createElement('div');
  bar.className = 'mv-toggle';
  /* THE WAY BACK LIVES HERE, NOT IN A PANE.

     Dev has always rendered an "All builds" button, and on a phone it was
     inside `.dev-chat-pane` - which THIS toggle sets to `display:none` the
     moment the output pane is showing. Opening a build calls
     `_mobileShowOutput` straight away, so the button was hidden by the very
     act of arriving, and a descendant of a hidden element cannot be rescued by
     any rule. Lab was worse: it had no way back at all, on any screen.

     This bar is inserted as the shell's first child and is therefore outside
     both panes, which is exactly what makes it the right home for the one
     control that must survive the switch. */
  const backable = tab === 'dev' || tab === 'lab';
  bar.innerHTML =
    (backable
      ? '<button class="mv-back" data-mv="home" aria-label="'+escH(T('Back to your library'))+'">'
        + '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
        + 'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
        + '<path d="M19 12H5M12 19l-7-7 7-7"/></svg>'+escH(T('Library'))+'</button>'
      : '') +
    '<button class="on" data-mv="in">'+escH(spec.inLabel)+'</button>'+
    '<button data-mv="out">'+escH(spec.outLabel)+'</button>';

  // place it at the very top of the shell so it's always reachable
  shell.insertBefore(bar, shell.firstChild);

  const back = bar.querySelector('[data-mv="home"]');
  if(back) on(back, 'click', () => {
    /* Same destination as the desktop button, so "Builds" means one place
       whichever surface you left and whatever size the screen is. */
    /* The same as the desktop button: saved to Recents, then the library. */
    try{ _sessLeave(tab); _resetToolState(tab); }catch(e){}
    try{ _DEV.atHome = true; }catch(e){}
    try{ _wsLibrary('script'); }catch(e){}
  });

  const btns = bar.querySelectorAll('button[data-mv="in"],button[data-mv="out"]');
  const show = which => {
    shell.classList.toggle('mv-show-out', which==='out');
    btns.forEach(b=>b.classList.toggle('on', b.dataset.mv===which));
  };
  btns.forEach(b=> on(b,'click', ()=>show(b.dataset.mv)));
}
try{ window._mountMobilePaneToggle=_mountMobilePaneToggle; }catch(e){}

/* When Dev/Lab produce output, auto-flip to the output pane on mobile so the
   user sees the result without hunting for the toggle. */
function _mobileShowOutput(tab){
  if(!window.matchMedia('(max-width:760px)').matches) return;
  const shell = document.querySelector(tab==='dev' ? '.dev-shell' : tab==='studio' ? '.studio-canvas' : '.lab-split');
  if(!shell) return;
  shell.classList.add('mv-show-out');
  const bar = shell.querySelector('.mv-toggle');
  if(bar) bar.querySelectorAll('button').forEach(b=>b.classList.toggle('on', b.dataset.mv==='out'));
}
try{ window._mobileShowOutput=_mobileShowOutput; }catch(e){}
/* Wipe every scrap of per-account state from memory.
   Storage is already namespaced per account, but the in-memory copies are NOT
   automatically cleared - without this, one account's Recents / Dev project /
   Lab code leak into the next account signed in on the same browser. */
/* The S fields that may legitimately outlive a sign-out: where you were, what
   the sidebar looked like, which model you picked. Anything NOT
   here and not cleared below is a field nobody has classified, and
   tests/e2e/a-reset-really-resets fails on it - which is how _entVerified and
   the admin totals were caught. A view preference crossing accounts is
   untidy; content or an entitlement crossing accounts is a defect. */
const _S_SIGNOUT_KEEP = [
  /* Which Build section you were last in - Studio, Dev or Lab. A view
     preference exactly like `tab` beside it: it says where you were looking,
     never what you were looking at. */
  'buildMode',
  'tab','sbOpen','openTabs','settingsPane','starFilter','busy','ck','se','sp',
  'model','_researchDepth','_researchTier',
  '_adminTab','_mktTab','_setSearch','user',
];
try{ window._S_SIGNOUT_KEEP=_S_SIGNOUT_KEEP; }catch(e){}
/* EMPTYING THE PAGE IS NOT DELETING WHAT IT HELD (Dec 23). Each `S.memory = []` below also wrote
   itself to the device, under whichever account the browser remembers - so when a sign-in had run
   out and somebody else signed in there, the first person's memories on this device were
   overwritten with nothing. */
function _wipeAccountState(){ _persistOff = true; try{ _emptyThePage(); }finally{ _persistOff = false; } }
function _emptyThePage(){
  try{ _SESSIONS.length = 0; }catch(e){ try{ _SESSIONS=[]; }catch(e2){} }
  /* An answer still being written for the account that is leaving stops
     now - named to the server like a Stop - and none is left in the map. */
  try{ _turnsStopAll(); }catch(e){ console.warn('[AMV] could not stop running answers', e); }
  /* Live voice belongs to the account that started it: the microphone, the
     answer it was reading and anything queued to be spoken stop here, before
     anyone else's chats are on screen (Build 21 audit AMV21-144). */
  try{ if(typeof window._liveVoiceOn === 'function' && window._liveVoiceOn()) window._liveVoiceStop(); }catch(e){ console.warn('[AMV] could not stop live voice', e); }
  /* The Python sandbox: the job running for the account that is leaving, the
     ones queued behind it, and the interpreter warmed for its next one.
     (AMV-AUD-016) */
  try{ _pyReset(); }catch(e){ console.warn('[AMV] Python sandbox reset failed', e); }
  /* Signing out clears MORE than a new session does: the same defaults, plus the
     preferences a reset deliberately keeps. Nothing of one account's may still
     be sitting there when the next one signs in on this browser. */
  try{
    _resetToolState('dev'); _DEV.lang='js'; _DEV.sessId=null;
    _resetToolState('lab'); _LAB.lang='js'; _LAB.sessId=null;
    _resetToolState('studio'); _STUDIO.sessId=null;
  }catch(e){}
  try{
    S.memory=[]; S.convs=[]; S.cur=null; S.att=null; _CONV_SHELF=[];
    /* A shopping trip approved by the account that is leaving is not this one's. */
    try{ if(window.amvShop) window.amvShop.reset(); }catch(e){}
    try{ _libForget(); }catch(e){}
    /* Crew's country pages are a place in this account's visit; the next
       account starts on Crew's own page. (The country itself is in storage,
       which is already per account.) */
    S.crewPage=''; S.connPage='';
    /* A job id the Crew screen was about to highlight belongs to this account. */
    S._focusAuto='';
    /* "Back to the job" on Plans points at this account's job. */
    S.plansFrom=null;
    /* Which handoff tab was open, and whether its list failed, were this account's. */
    S._hoInbox=''; S._hoSyncErr=''; S._hoNoSync=false;
    S._chatFiles=[]; S._labFiles=[]; S._preSettingsTab=null;
    /* The screens this account visited are not a path the next one can walk. */
    try{ _NAV.stack.length=0; _navPaint(); }catch(e){}
    S.workspaces=getDefaultWorkspaces(); S.prompts=getDefaultPrompts(); S.mk='';
    /* FOUND BY ENUMERATING WHAT SURVIVED, NOT BY REMEMBERING TO ADD THEM.

       _entVerified is the SERVER'S confirmation of a plan, and verifiedPlan()
       returns it whenever a backend is connected. It outlived the account it
       belonged to: Alice on Ultra signs out, Bob signs in on the same browser,
       and verifiedPlan() answered "ultra" for Bob until the next entitlement
       sync happened to correct it. The server stays the authority on what is
       actually spent, so this was not a way to take Alice's usage - it unlocked
       the paid surfaces for a free account, which is wrong on its own.

       The admin figures are the owner's revenue and payout totals. They render
       only behind isAdmin(), so nobody else would have SEEN them, but leaving
       one account's money in memory for the next one is not a thing to leave. */
    S._entVerified=null;
    /* The same fault as _entVerified above, one field over and worse to leave:
       this is WHEN THE LAST ACCOUNT IS NEXT CHARGED. Alice signs out, Bob signs
       in on the same browser, and the billing screen shows him her renewal date
       and her auto-renew state until a sync happens to correct it. One
       account's billing is not a thing to leave lying about for the next. */
    S.renewal=null; S.bill=null;
    S._admFinance=null; S._admStats=null; S._admStatsError=null;
    S._admFinanceLoading=false; S._admStatsLoading=false;
    S._hoPulledConv=null;
  }catch(e){}
  /* What that account was connected to: its mailbox's address, its bot, the services
     it had signed in to, and the tools chat was offered for them. */
  try{ _connForget(); }catch(e){ console.warn('[AMV] could not forget the connections', e); }
  try{ _CREW_RESULTS.length=0; }catch(e){}
  try{ if(typeof _TASKS!=='undefined' && Array.isArray(_TASKS)) _TASKS.length=0; }catch(e){}

  /* ── THE CAPABILITY HOLDERS, WHICH ARE NOT FIELDS ON `S` ──────────────────

     Everything above resets state that belongs to a screen. These are
     different: each one is a live authority that does not need `S.user` to
     work, so clearing the user left them usable by whatever ran in the tab
     next. An audit enumerated what survived a sign-out and found an
     administrator token, a bridge token and its stored pairing, connector
     credentials, and a granted folder handle - all still there, all still
     good, with the screen saying nobody was signed in.

     The account switch on a shared machine is the ordinary case, not the
     exotic one: a family laptop, a library, a demo on somebody else's desk.

     Each is wrapped on its own. A teardown where one failure skips the rest
     would clear the harmless things and leave the dangerous ones, which is the
     worst order to do this in. */

  /* The administrator token. Synthetic, held in memory, and gated only by
     itself - `isAdmin()` reads it, not the user. */
  try{ if(typeof _clearAdminToken === 'function') _clearAdminToken(); }catch(e){}

  /* The bridge: the token, the stored pairing, and the connectors that were
     running on that machine. Told to end the session rather than just
     forgotten - see `bridgeDisconnect`, which is the same reasoning as the
     Disconnect button and the same reason forgetting alone is not enough.
     Not awaited: sign-out must not wait on a daemon that may be gone, and the
     local half of that call is synchronous. */
  try{
    if(typeof bridgeDisconnect === 'function') bridgeDisconnect().catch(()=>{});
    else if(typeof _bridgeForget === 'function') _bridgeForget();
  }catch(e){}

  /* Connector credentials. They live in sessionStorage so they die with the
     tab - which is right, and is not sign-out. Somebody switching accounts
     keeps the tab. */
  try{
    for(let i = sessionStorage.length - 1; i >= 0; i--){
      const k = sessionStorage.key(i);
      if(k && (k.indexOf('amv_mcp_env_') === 0 || k.indexOf('amv_conn_') === 0 || k.indexOf('amv_crew_') === 0)) sessionStorage.removeItem(k);
    }
  }catch(e){}

  /* The granted folder. A `FileSystemDirectoryHandle` is read-write access to
     a real directory on this computer, granted by the previous account and
     held in memory - so it is not a preference to keep, it is somebody else's
     filesystem. The files read out of it go too: they are that folder's
     contents, sitting in memory under a different account's session. */
  try{
    if(typeof AMVWorkspace !== 'undefined' && AMVWorkspace){
      AMVWorkspace.dirHandle = null;
      if(Array.isArray(AMVWorkspace.files)) AMVWorkspace.files.length = 0;
    }
  }catch(e){}
}
try{ window._wipeAccountState=_wipeAccountState; }catch(e){}

/* Erase everything this device has stored for an account.
   Ordinary sign-out deliberately KEEPS your data so signing back in restores
   your work - right for a personal device. But on a shared or public computer
   (a school library, a family laptop) that leaves chats, memories, purchase
   history and an uploaded resume readable by whoever sits down next. This is
   the explicit "this is not my computer" exit.

   It removes every key namespaced to the account, plus the connection tokens
   that are stored globally. It cannot touch what the SERVER holds - deleting
   the account itself is a separate, server-side action. */
function eraseDeviceData(email){
  const who = String(email || (S.user && S.user.email) || '').toLowerCase();
  if(!who) return 0;
  const prefix = 'u:' + who + '|';
  let removed = 0;
  /* Your files are in their own database, not in localStorage. */
  try{ _libErase(who); }catch(e){}
  /* And the files of messages that waited to be sent (waiting.js). */
  try{ if(window._wq) window._wq.forget(); indexedDB.deleteDatabase('amv_waiting:'+who); }catch(e){ console.warn('[AMV] what waited could not be erased', e); }
  /* And so are the sign-ins AMV's browser kept for you (web-live.js). The
     key goes first - without it what is left can never be read - then every
     record of this account's. Other accounts on the device keep theirs. */
  try{ _webJarErase(who); }catch(e){}
  /* So are large projects, a project's pictures and its earlier turns. Read
     before the lists go: whose they are is only written there. */
  const mine = new Set((Array.isArray(_SESSIONS) ? _SESSIONS : []).map(s => s && s.id));
  ['amv_sessions','amv_sessions_guest'].forEach(k => { try{ (JSON.parse(localStorage.getItem(prefix + k)) || []).forEach(s => s && mine.add(s.id)); }catch(e){ _logErr('erase.sessions', e); } });
  try{
    for(let i = localStorage.length - 1; i >= 0; i--){
      const k = localStorage.key(i);
      if(k && k.indexOf(prefix) === 0){ localStorage.removeItem(k); removed++; }
    }
  }catch(e){}
  /* Everything there that nobody left on this device lists - theirs, and
     anything no list names. If somebody else's list cannot be read, only what
     is known to be theirs. */
  let others = null; try{ others = _projLive(); }catch(e){ _logErr('erase.projects', e); }
  _projDrop(id => others ? !others.has(id) : mine.has(id));
  // Keys that live OUTSIDE the per-account namespace but are still personal to
  // whoever was signed in. Device preferences (theme, accent, language, rail,
  // reduced motion, backend URL, cookie choice) are deliberately NOT here: they
  // belong to the machine, and wiping them would reset the next person's screen
  // for no privacy gain.
  ['amv_gtoken','amv_gtoken_exp','amv_gauth','amv_api_token','amv_api_refresh','amv_token_exp',
   'amv_user','amv_owner','amv_credits','amv_credits_autoreload','amv_nickname','amv_work',
   'amv_instructions','amv_location_opt','amv_improve_opt','amv_cap_websearch','amv_cap_memory','amv_cap_chats',
   'amv_cap_suggestions','amv_skills','amv_active_skills','amv_oauth_return','amv_oauth_state',
   'amv_analytics_id','amv_market_local','amv_market_purchases','amv_market_wallet',
   'amv_market_ratings','amv_market_reviews','amv_market_installed','amv_market_threads']
    .forEach(k => { try{ if(localStorage.getItem(k)!==null){ localStorage.removeItem(k); removed++; } }catch(e){} });
  // account-scoped records that are keyed differently
  try{
    for(let i = localStorage.length - 1; i >= 0; i--){
      const k = localStorage.key(i);
      /* amv_devtok: is this device's proof it entered a sign-in code. Erasing
         the device means it has not, so the next sign-in here asks again. */
      if(k && (k.indexOf('amv_oauthtx_') === 0 || k.indexOf('amv_pfp_' + who) === 0 || k === 'amv_devtok:' + who)){
        localStorage.removeItem(k); removed++;
      }
    }
  }catch(e){}
  // Family links are one shared store because a link belongs to TWO accounts.
  // Prune only the rows this person is part of - deleting the whole key would
  // silently cut the other account's links as collateral damage.
  try{
    const raw = localStorage.getItem('amv_links');
    if(raw){
      const d = JSON.parse(raw) || {};
      const keep = o => o && o.owner !== who && o.grantee !== who;
      const links = (d.links||[]).filter(keep), invites = (d.invites||[]).filter(keep);
      const dropped = ((d.links||[]).length - links.length) + ((d.invites||[]).length - invites.length);
      if(dropped > 0){
        removed += dropped;
        if(links.length || invites.length){
          localStorage.setItem('amv_links', JSON.stringify(Object.assign({}, d, { links, invites })));
        } else { localStorage.removeItem('amv_links'); }
      }
    }
  }catch(e){}
  return removed;
}
try{ window.eraseDeviceData = eraseDeviceData; }catch(e){}

/* Sign out AND wipe this device. Confirmed, because it is irreversible for
   anything that has not synced to the server. */
function signOutAndErase(){
  const who = (S.user && S.user.email) || '';
  const go = () => {
    const n = eraseDeviceData(who);
    signOut({ forgetDevice: true, say:[_tf('Signed out, and {0} items were erased from this device.', n.toLocaleString(_loc())),'success',5000] });
  };
  /* THE RETURN VALUE IS CHECKED, NOT JUST THE TYPE.

     This used to `return` as soon as confirmModal existed. It does now, so that
     was about to become: on any screen without the overlay - an embedded
     context, a partial render - nothing appears and nothing happens, and
     somebody presses a button that silently does nothing. confirmModal answers
     false when it could not draw itself, and the native dialog is still there
     underneath for exactly that case. */
  try{
    confirmDestructive('Erase AMV data on this device?',
      'This removes your chats, memories, projects, files and saved details from THIS device only. Anything synced to your account stays safe. Use this on a shared or public computer.',
      go, { confirm:'Erase this device' });
    return;
  }catch(e){}
}
try{ window.signOutAndErase = signOutAndErase; }catch(e){}

/* KEYS THAT LIVE OUTSIDE THE PER-ACCOUNT NAMESPACE AND STILL BELONG TO A PERSON.

   Most stored data is namespaced per account by _scopeKey, so it cannot cross.
   _GLOBAL_KEYS is the deliberate exception - things that belong to the DEVICE.
   Some of the entries in it belong to whoever was signed in instead, and
   ordinary sign-out left every one of them sitting there for the next account.

   Reproduced before fixing. Alice connects Google, signs out with the button in
   the profile menu, Bob signs in on the same browser, and Bob had:

     - amv_gtoken, Alice's Google ACCESS TOKEN. AMV reads it to reach Gmail,
       Calendar and Drive, and the Integrations screen reads the same key to
       decide Google is connected. Bob's AMV would have used it as his own.
     - amv_owner, the owner flag.
     - amv_credits, her balance.

   The list existed - eraseDeviceData has it, and calls these keys "personal to
   whoever was signed in" in as many words - but that path is only reached by
   "Sign out AND ERASE", which is presented as the thing to use on a shared
   computer. The ordinary button is the one people press.

   Device preferences are deliberately NOT here: theme, accent, language, rail,
   reduced motion, the backend URL, the cookie choice, the Google client id, the
   captcha site key.
   Those belong to the machine, and clearing them would reset the next person's
   screen and their sign-in configuration for no privacy gain.

   Guarded by tests/e2e/a-reset-really-resets, which fails on any _GLOBAL_KEYS
   entry that is in neither list - so a new global key has to be classified. */
const _SIGNOUT_CLEAR_GLOBAL = [
  'amv_gtoken','amv_gtoken_exp','amv_oauth_return','amv_oauth_state',
  'amv_owner','amv_credits','amv_credits_autoreload',
  'amv_pending_invite','amv_pending_join',
  'amv_market_local','amv_market_purchases','amv_market_wallet',
  'amv_market_ratings','amv_market_reviews','amv_market_installed','amv_market_threads',
  /* Which server issued the tokens sign-out just gave up: nothing left to bind. */
  'amv_api_token_origin',
];
/* amv_api_token and amv_api_refresh stay listed even though cookie mode keeps
   neither on disk: a device that ran an older build still has them, and the
   erase test fails on any _GLOBAL_KEYS entry that is in neither list. A key
   that has stopped being written is not a key that has stopped existing. */
const _DEVICE_GLOBAL_KEYS = [
  'amv_user','amv_api_token','amv_api_refresh','amv_token_exp',
  'amv_theme','amv_accent','amv_sb_rail','amv_session_started','amv_reduce_motion',
  'amv_recents_shut','amv_recents_shut_ws',   /* whether the list in the side bar is folded, like the bar itself */
  'amv_mute_chime','amv_api_base','amv_lang','amv_support_email','amv_gauth',
  /* Which auth mode this deployment uses. A fact about the server, not about
     the person, so it survives a sign-out - the next person to sign in on this
     machine meets the same server. */
  'amv_refresh_cookie',
  /* The same fact, learned from the server's public config BEFORE anybody
     signs in, so the first sign-in is already sent with credentials and its
     cookie is kept rather than dropped. */
  'amv_cookie_session',
  /* How wide the preview should be. A fact about the screen in front of you,
     not about who is signed in - the same person on a laptop and a phone wants
     different answers - so it survives a sign-out with the theme and the rail. */
  'amv_dev_split',
  /* The captcha's public site key. It identifies the DEPLOYMENT to the widget
     host, the way the backend URL and the Google client id do - and the form
     that needs it is the SIGNED-OUT one, so clearing it here would delete the
     widget at exactly the moment it has to appear. */
  'amv_turnstile_site',
  'amv_cookie_consent','amv_analytics_id','amv_ref_code','amv_links',
];
try{ window._SIGNOUT_CLEAR_GLOBAL=_SIGNOUT_CLEAR_GLOBAL; window._DEVICE_GLOBAL_KEYS=_DEVICE_GLOBAL_KEYS; }catch(e){}
/* The address too. goApp lets an address beat S.tab, so signing out on #/integrations went straight
   back to Integrations - a screen that needs an account - and its gate opened "Create your account"
   over the sign-out. */
function _addressHome(){
  try{
    if(_pathRouting && _slugFromPath()) history.replaceState(null,'','/'+location.search);
    else if(/^#\/[a-z]+$/.test(location.hash||'')) history.replaceState(null,'',location.pathname+location.search);
  }catch(e){}
}
/* A PAGE BELONGS TO ONE ACCOUNT (Dec 23).

   Measured on the real server with two tabs of one browser: one signed out and somebody else signed in
   there, and the other, still showing the first person, saved the first person's chats into the second
   person's account (_anothers, 01-core.js). And in one tab, whatever the list in _wipeAccountState did
   not name stayed in the page for whoever signed in next: the address of a mailbox, what the jobs had
   found, a limit that had been reached. A list kept by hand is never finished.

   So a page is never handed from one account to another; it ends, and a new one starts with nothing in
   it. Signing out ends it. So does a sign-out or another person's sign-in in any other tab, a renewal
   that answers for somebody else, and signing in as somebody else where a sign-in had run out. */
let _pageOf = String((S.user && S.user.email) || '');
const _sameAccount = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
/* True when a new page is on its way. `say` is told there; `after` is waited for, four seconds at most,
   and what it hands back is told instead. Offline and never installed, no new page would come: this one
   stays, emptied, and ends before anybody else signs in on it. */
function _freshPage(say, after){
  if(AMV_API._over) return true;
  if(navigator.onLine === false && !(navigator.serviceWorker && navigator.serviceWorker.controller)) return false;
  AMV_API._over = true;
  /* The ghost of a screen, as on any opening of AMV, over everything until then. */
  try{
    const m = document.getElementById('vc-load').cloneNode(true); m.id = 'page-over';
    for(const el of document.body.children) el.inert = true;
    document.body.appendChild(m);
  }catch(e){}
  Promise.race([Promise.resolve(after).catch(() => null), new Promise(r => setTimeout(r, after ? 4000 : 0))]).then(s => {
    try{ if(s || say) sessionStorage.setItem('amv_say', JSON.stringify(s || say)); }catch(e){}
    _addressHome(); location.reload();
  });
  return true;
}
/* What the page before this one had to say. */
function _pageSays(){
  let s = null; try{ s = JSON.parse(sessionStorage.getItem('amv_say') || 'null'); sessionStorage.removeItem('amv_say'); }catch(e){}
  if(Array.isArray(s) && s[0]) toast(String(s[0]), s[1], s[2]);
}
/* What was still on its way to this device, under the name of whoever it belongs to. */
function _keepUnsaved(){
  if(!(S.user && S.user.email)) return;
  try{ _sessFlushAll(); _streamSaveFlush(); saveUserConvs(S.user.email, S.convs); }catch(e){ console.warn('[AMV] could not keep what was open', e); }
}
/* The browser is signed in as somebody else, or as nobody. What was unsaved here is kept on the device,
   and nothing of it is sent. */
function _pageIsAnothers(now){
  if(AMV_API._over) return;
  try{ AMV_API.abortAll(); }catch(e){}
  _keepUnsaved();
  if(now && now.email && !_sameAccount((load('amv_user') || {}).email, now.email)) store('amv_user', _whoFrom({ email:now.email, name:now.name || (findAccount(now.email) || {}).name }));
  if(_freshPage()) return;
  _raw.user = null; _wipeAccountState(); S.tab = 'chat'; _ensureConv(); _addressHome(); goApp();
}
const _whoFrom = (a) => { const name = a.name || String(a.email).split('@')[0];
  return { name, email:a.email, ini:a.ini || name.split(' ').filter(Boolean).map(w => w[0]).join('').toUpperCase().slice(0,2) || '??', provider:a.provider || 'email' }; };
/* Signing in on a page that was somebody else's: theirs is kept under their name, and the new account
   gets a page of its own. */
function _pageTaken(acct){
  if(_pageOf && !_sameAccount(_pageOf, acct.email)){
    _keepUnsaved(); _raw.user = null; _wipeAccountState();
    store('amv_user', _whoFrom(acct));
    if(_freshPage()) return true;
  }
  _pageOf = String(acct.email || '');
  return false;
}
/* Another tab signed out, or signed somebody else in. Told by the browser as it happens; asked again
   when this page comes back to the front, for one that was asleep. */
function _pageStillMine(){
  if(!(S.user && S.user.email) || AMV_API._over) return;
  let now; try{ now = JSON.parse(localStorage.getItem('amv_user') || 'null'); }catch(e){ return; }
  if(!now || !_sameAccount(now.email, S.user.email)) _pageIsAnothers(null);
}
window.addEventListener('storage', (e) => { if(e.key === 'amv_user' || e.key === null) _pageStillMine(); });
window.addEventListener('pageshow', (e) => { if(e.persisted) _pageStillMine(); });
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible') _pageStillMine(); });
function signOut(opts){
  /* The "somebody is signed in here" marker goes first and here, not when the
     server answers: until then a reload, or the next screen, would find the
     marker, renew the session the server has not retired yet, and sign the
     person straight back in (LESSONS 553). */
  try{ document.cookie = 'amv_si=; Max-Age=0; Path=/; Secure; SameSite=Lax'; }catch(e){}
  /* Retire THIS device's session server-side, and only this one. This used to
     post to /auth/logout with no body, which revoked every token on the
     account - so signing out of a laptop silently signed out a phone. The
     button says this device; now it means it. */
  /* Cancel what this account still has in the air FIRST - a sync push, a
     retry waiting out its backoff - so none of it lands after the next person
     signs in, and so the logout below is not itself among what is cancelled.
     (AMV-AUD-014) */
  try{ if(window.AMV_API && typeof AMV_API.abortAll === 'function') AMV_API.abortAll(); }catch(e){}
  /* Even with no access token: the cookie is the session. */
  let told = Promise.resolve(null);
  try{ if(window.AMV_API && AMV_API.live) told = Promise.resolve(AMV_API.logout(false, { forgetDevice: !!(opts && opts.forgetDevice) })).then(r => r === 'pending'
    ? [T('Signed out on this device. AMV could not yet confirm the server ended this sign-in - it will refuse it once it can check.'),'info',9000] : null).catch(() => null); }catch(e){}
  /* Disk AND memory. The removeItem calls clear the non-cookie path; in cookie
     mode both halves are held in module variables, and a sign-out that emptied
     storage while leaving a usable token in memory would be a sign-out that
     only looked like one - the next request would still succeed. */
  try{ localStorage.removeItem('amv_api_token'); localStorage.removeItem('amv_api_refresh'); localStorage.removeItem('amv_token_exp'); }catch(e){}
  /* AND EVERYTHING ALREADY IN THE AIR.

     Clearing what is here is not enough while a refresh is in flight: it
     lands afterwards and writes a fresh token back into memory, so the app
     goes on believing somebody is signed in and the next request carries a
     working credential for the account that just asked to leave. Moving the
     generation on makes that answer stale before it arrives, and dropping the
     in-flight promise stops a later caller from awaiting a refresh that
     belongs to the previous session. */
  try{ if(window.AMV_API){
    AMV_API._authGen = (AMV_API._authGen || 0) + 1;
    AMV_API._refreshInFlight = null;
    AMV_API._atMem=''; AMV_API._rtMem=''; AMV_API._restoring=false;
  } }catch(e){}
  /* Everything unscoped that belongs to the person rather than the machine.
     A connected Google account is the one that matters most: leaving its access
     token behind hands the next account somebody's mail. */
  try{ _SIGNOUT_CLEAR_GLOBAL.forEach(k => { try{ localStorage.removeItem(k); }catch(e){} }); }catch(e){}
  _syncBooted = false;   // the next account gets its own pull
  S.user=null; localStorage.removeItem('amv_user');
  _wipeAccountState();                 // clear Recents, Dev project, Lab code, memory - nothing crosses accounts
  const say = (opts && opts.say) || null;
  if(_freshPage(say, told)) return;
  told.then(s => { if(s || say) toast(...(s || say)); });
  // Go straight to a usable no-account chat (no intro wall). Using any AMV feature
  // will prompt sign-up/login via the auth gate.
  if(!S.convs||!S.convs.length){ S.convs=[newConvObj()]; S.cur=S.convs[0].id; }
  document.getElementById('land')?.classList.add('hidden');
  _addressHome();
  S.tab='chat'; goApp();
}


const getCurConv = ()=>S.convs.find(c=>c.id===S.cur);
const getMsgs = ()=>getCurConv()?.msgs||[];
function _ensureConv(){
  let c=getCurConv();
  if(!c){
    c=newConvObj('New chat');
    S.convs.unshift(c);
    S.cur=c.id;
  }
  return c;
}
/* WHAT A CHAT IS CALLED (Build 23 audit B23-01, -02, -03): titles.js, fetched
   with the first message, names it - provisionally from the first message
   that says something, then once by subject after the first answer. A name
   the person typed (titleBy 'you') is never replaced. */
function _autoTitle(c){
  if(!c) return;
  if(window._ttl){ _ttl.auto(c); return; }
  _lazyLoad('titles.js', () => window._ttl).then(ok => { if(ok){ _ttl.auto(c); _autoSave(); renderHist(); } });
}
function _topicTitle(c){ _lazyLoad('titles.js', () => window._ttl).then(ok => { if(ok) _ttl.topic(c); }); }
/* WHAT A MESSAGE SAYS, whatever shape it is stored in (B23-04, -05): what the
   person typed (dtxt, then d without its [file] tag), or the text blocks
   beside a picture - never a file's contents. One reader for the title,
   history search and export. */
function _msgSaid(m){
  const c = m && m.c;
  return m ? String(typeof m.dtxt === 'string' ? m.dtxt : typeof m.d === 'string' ? m.d.replace(/\s*\[[^\]]*\]$/, '') : typeof c === 'string' ? c : Array.isArray(c) ? c.filter(x => x && x.type === 'text').map(x => x.text).join(' ') : '').trim() : '';
}
/* THE CHAT A LIST BELONGS TO, NOT THE ONE ON SCREEN (Build 20 audit B20-C05).
   A turn keeps the message list it started with and calls setMsgs(msgs) as
   the answer streams; both of these wrote it into whichever chat was OPEN at
   that moment, so switching chats mid-answer replaced the other chat's
   messages with this one's. The list is looked up by identity first: the chat
   that holds this very array is the one being written. Only a list no chat
   holds yet (a new turn's first write) goes to the open chat. */
function _convOwning(msgs){
  if(Array.isArray(msgs)){ const own = (S.convs||[]).find(c => c && c.msgs === msgs); if(own) return own; }
  return _ensureConv();
}
function setMsgs(msgs){
  const c=_convOwning(msgs);
  if(_streamSaveT && _streamSaveConv === c){ clearTimeout(_streamSaveT); _streamSaveT=0; _streamSaveConv=null; }
  else if(_streamSaveT && _streamSaveConv){ _streamSaveFlush(); }
  c.msgs=msgs;
  /* Stamp every write. Without it the sync merge can only fall back to
     `created`, so an old chat you just added to would look older than a new
     empty one and could lose to it. */
  c.updated=Date.now();
  _autoTitle(c);
  _autoSave();
  renderHist();
}
/* WHILE AN ANSWER STREAMS, the chat is kept current in memory and saved at
   most every two seconds. setMsgs on every token re-wrote every chat to
   storage and redrew the whole Recents list: measured at 45ms a token with 60
   chats on a phone-speed CPU, with tokens arriving faster than that - the
   lag people felt while AMV answered. Every way a stream ends calls setMsgs,
   and closing the page flushes, so nothing is saved less - only less often. */
let _streamSaveT=0, _streamSaveConv=null;
function _setMsgsStreaming(msgs){
  const c=_convOwning(msgs);
  if(_streamSaveConv && _streamSaveConv !== c) _streamSaveFlush();
  c.msgs=msgs; c.updated=Date.now();
  _streamSaveConv=c;
  if(!_streamSaveT) _streamSaveT=setTimeout(_streamSaveFlush, 2000);
}
function _streamSaveFlush(){
  if(_streamSaveT){ clearTimeout(_streamSaveT); _streamSaveT=0; }
  const c=_streamSaveConv; _streamSaveConv=null;
  if(!c) return;
  _autoTitle(c); _autoSave(); renderHist();
}
function _autoSave(){
  /* Conversations are read back by ONE path: loadUserConvs(email), keyed per
     account. This used to write a second copy to 'amv_convs' as well, and
     nothing has ever read that key.

     It was not merely wasted. It wrote the full, uncapped S.convs including
     every attachment, while saveUserConvs deliberately slims attachments and
     keeps only the last 40 messages precisely to stay inside the quota. So the
     one thing that ignored the budget was the copy nobody could read, and it is
     what pushed a heavy account into a full localStorage - at which point the
     real save fails too. Removing it is the difference between fitting and not. */
  try{
    if(S.user&&S.user.email) saveUserConvs(S.user.email,S.convs);
  }catch(e){ console.warn('AutoSave error:',e); }
  /* Kept apart on purpose: a save that fails must not also stop the history
     list from reflecting what is on screen. */
  try{
    setHistHeader(_histHasRows());
  }catch(e){}
  _rememberTabChat();
}
function newChat(){
  _leaveTempChats(null);
  const c=newConvObj();
  S.convs.unshift(c);
  S.cur=c.id; _rememberTabChat();
  _autoSave();
  setTab('chat');
  renderHist();
}
/* "NEW CHAT", THE WAY EVERY CHAT PRODUCT PEOPLE KNOW DOES IT.

   The sidebar entry said "Chat" and put you back in whatever conversation was
   last open, so coming back from Crew or Build landed somebody in the middle
   of an old thread. It says New chat now and starts one, the way the chat
   products people already use do; an old conversation is one tap away in
   Recents.

   An empty chat that is already open is used as it is, rather than stacking
   another blank one in Recents - which also makes this safe to call twice for
   one press (the sidebar binds its buttons in two places). */
function openFreshChat(){
  const c=(S.convs||[]).find(x=>x&&x.id===S.cur);
  if(c && !(c.msgs||[]).length && !c.wsId && !c.temp && !_waits(c.id)){ setTab('chat'); return; }
  newChat();
}
try{ window.openFreshChat=openFreshChat; }catch(e){}
function loadConv(id){ _leaveTempChats(id); S.cur=id; _rememberTabChat(); setTab('chat'); renderHist();
  /* Handed-over work: bring in what the other person added since. */
  try{ _hoPullInto(id); }catch(e){ try{ console.error('AMV: handed-over work could not be refreshed', e); }catch(_){} } }
/* WHICH CHAT AMV OPENS ON.

   Opening AMV starts a new chat, the way the chat products people already use
   do - the old ones are in Recents. A reload is different: somebody who
   refreshes in the middle of a conversation expects to still be in it. The
   difference is exactly what sessionStorage sees: it survives a reload of the
   tab and nothing else, so the tab remembers its chat there and a new visit
   finds nothing to remember. */
function _rememberTabChat(){ try{ if(S.cur) sessionStorage.setItem('amv_tab_chat', S.cur); }catch(e){} }
function _openingChatId(convs){
  let want=''; try{ want=sessionStorage.getItem('amv_tab_chat')||''; }catch(e){}
  if(want && convs.some(c=>c&&c.id===want)) return want;
  /* A blank chat already saved is reused, so opening AMV ten times does not
     leave ten empty chats behind. */
  const blank=convs.find(c=>c && !(c.msgs||[]).length && !c.wsId && !c.temp && !_waits(c.id));
  if(blank) return blank.id;
  const c=newConvObj(); convs.unshift(c); return c.id;
}
/* Delete moves a chat to Trash, where it stays restorable for 30 days.
   See _CONV_SHELF for why it is marked rather than removed. */
function deleteConv(id){ _shelveConv(id, 'trashed'); }
function starConv(id){
  const c=S.convs.find(x=>x.id===id);
  if(c){ c.starred=!c.starred; _autoSave(); renderHist(); toast(T(c.starred?'Chat pinned':'Unpinned'),'success'); }
}
function addToProject(id){
  const conv=S.convs.find(x=>x.id===id); if(!conv) return;
  const ws=Array.isArray(S.workspaces)?S.workspaces:[];
  const r=$('ovr'); if(!r) return;
  const list = ws.length
    ? ws.map(w=>'<button class="proj-pick" data-wid="'+w.id+'" style="display:flex;align-items:center;gap:10px;width:100%;text-align:start;padding:11px 12px;border:1px solid var(--bd);background:var(--s2);border-radius:var(--r-md);color:var(--tx);cursor:pointer;margin-bottom:8px;font-size:var(--t-md)"><span style="font-size:var(--t-xl)">'+_safeIcon(w.icon||'\uD83D\uDCC1')+'</span>'+escH(w.name||'Project')+'</button>').join('')
    : '<p class="ob-sub">No projects yet. Create one in Projects first.</p>';
  r.innerHTML=
    '<div class="ov" id="ap-bg"><div class="ob">'+
      '<button class="oc" data-dact="closeOvr">\u00d7</button>'+
      '<h2 style="margin-bottom:4px">Add to project</h2>'+
      '<p class="ob-sub">'+escH(T('Move \u201c{0}\u201d into a project.').replace('{0}', ()=>conv.title||T('New chat')))+'</p>'+
      '<div class="af">'+list+'</div>'+
    '</div></div>';
  document.querySelectorAll('.proj-pick').forEach(btn=>{
    on(btn,'click',()=>{
      conv.wsId=btn.dataset.wid; _autoSave(); renderHist();
      const w=ws.find(x=>x.id===btn.dataset.wid);
      toast(T('Added to {0}').replace('{0}', ()=>w?w.name:T('Project')),'success');
      closeOvr();
    });
  });
  onBackdrop($('ap-bg'),closeOvr);
}
window.addToProject=addToProject;
function renameConv(id){
  const conv=S.convs.find(x=>x.id===id); if(!conv) return;
  const r=$('ovr'); if(!r) return;
  r.innerHTML=
    '<div class="ov" id="rn-bg"><div class="ob">'+
      '<button class="oc" data-dact="closeOvr">\u00d7</button>'+
      '<h2 style="margin-bottom:4px">Rename chat</h2>'+
      '<p class="ob-sub">Give this conversation a clear name.</p>'+
      '<div class="af">'+
        '<input type="text" id="rn-input" value="'+escH(conv.title||'')+'" placeholder="Chat name" aria-label="Chat name" style="width:100%">'+
        '<button class="btn bp" id="rn-save" style="width:100%;padding:11px">Save</button>'+
      '</div>'+
    '</div></div>';
  const inp=$('rn-input'); if(inp){ inp.focus(); inp.select(); }
  /* A typed name is the person's: marked so, and timed, so it wins every
     sync and no automatic title replaces it (B23-03). */
  const save=()=>{ const v=(($('rn-input')||{}).value||'').trim(); if(v){ conv.title=v; conv.titleBy='you'; conv.titleAt=Date.now(); _autoSave(); renderHist(); } closeOvr(); };
  on($('rn-save'),'click',save);
  on($('rn-input'),'keydown',ev=>{ if(ev.key==='Enter') save(); });
  onBackdrop($('rn-bg'),closeOvr);
}
/* A MESSAGE AS IT LEAVES AMV - Markdown, a share link, a hosted page
   (B23-05). Its words in order: a caption saved beside a picture was written
   out as "[file]" or "[attachment]" and lost. A picture or document is never
   embedded; it is named as left out, where it was. */
const _msgOut = m => typeof m.c === 'string' ? m.c : Array.isArray(m.c)
  ? m.c.map(b => b && b.type === 'text' ? b.text : '[' + (b && b.type === 'image' ? T('Picture not included') : T('File not included')) + ']').join('\n\n')
  : String(m.d || '');
/* A file name in the title's own letters (B23-06): "Café 营业" was saved as
   "Caf____.md". Only what a file system refuses is taken out. */
const _fileName = t => (Array.from(String(t || '').normalize('NFC').replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 80).join('').replace(/^[.\s]+|[.\s]+$/g, '').replace(/^(con|prn|aux|nul|com\d|lpt\d)$/i, '$1 chat') || 'AMV chat');
function _copyText(text){
  // try modern API, fall back to execCommand for non-secure contexts
  if(navigator.clipboard && window.isSecureContext){
    return navigator.clipboard.writeText(text);
  }
  return new Promise((resolve,reject)=>{
    try{
      const ta=document.createElement('textarea');
      ta.value=text; ta.style.position='fixed'; ta.style.opacity='0';
      document.body.appendChild(ta); ta.focus(); ta.select();
      const ok=document.execCommand('copy'); document.body.removeChild(ta);
      ok?resolve():reject();
    }catch(e){ reject(e); }
  });
}
/* A Copy button that says so once it has, and says so when the browser refused. */
function _copyButton(id, text){
  on($(id),'click',()=>{ _copyText(text).then(()=>{ const b=$(id); if(b){ b.textContent=T('Copied'); setTimeout(()=>{ b.textContent=T('Copy'); },1500); } },
    ()=>toast(T('Your browser blocked copying. Select it and copy it yourself.'),'error')); });
}
function shareConv(id){
  const c=S.convs.find(x=>x.id===id);
  if(!c) return;
  _openShareModal(c);
}
function _buildShareLink(c){
  try{
    const payload={ t:c.title||'', m:(c.msgs||[]).map(m=>({ r:m.r, c:_msgOut(m) })) };
    const b64=btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
    return location.origin+location.pathname+'#share='+b64;
  }catch(e){ _logErr('buildShareLink',e); return ''; }
}
/* AMV-074: a hosted share link, when the backend is connected.

   The fragment link below still works and is still the honest fallback with no
   backend - but a fragment is never sent to a server, so a link pasted into
   Slack or X shows no title and no preview. It reads as a bare URL, which
   reads as spam. A hosted page previews properly and can be revoked. */
async function _createHostedShare(c){
  if(!(window.AMV_API && AMV_API.live && AMV_API.hasSession)) return null;
  try{
    const r = await AMV_API._fetch('/v1/share/create', { method:'POST', body: JSON.stringify({
      title: c.title || 'Shared conversation',
      msgs: (c.msgs||[]).map(m=>({ r:m.r, c:_msgOut(m) }))
    })});
    const d = await r.json().catch(()=>null);
    return (d && d.ok && d.url) ? { url: d.url, id: d.id } : null;
  }catch(e){ return null; }
}
/* Put a shared page into search results, or take it back out. The server owns
   the decision; this only carries it. */
async function _setShareListed(id, listed){
  if(!(window.AMV_API && AMV_API.live && AMV_API.hasSession)) return false;
  try{
    const r = await AMV_API._fetch('/v1/share/visibility', { method:'POST', body: JSON.stringify({ id, listed:!!listed }) });
    const d = await r.json().catch(()=>null);
    return !!(d && d.ok);
  }catch(e){ return false; }
}
try{ window._setShareListed=_setShareListed; }catch(e){}
async function _openShareModal(c, o){
  const ovr=$('ovr'); if(!ovr) return;
  /* The window opens at once; the link is made behind it (owner, Dec 15:
     "it shouldn't take seconds"). Closed meanwhile, it stays closed. */
  const tok={}; _openShareModal._t=tok;
  /* WHAT IT EXPOSES AND TO WHOM, BEFORE ANYTHING EXISTS (Build 26 audit A211).
     The link - a copy on the server - was made the moment this opened, and
     only then did the window say who could read it. It now opens at once on
     what will be shared and who can read it; the copy is made on Create link. */
  c=c||{};
  /* A caller that has already shown what is in it and been told yes (a Crew
     result's own preview, awayShare) goes straight to making the link. */
  if(!(o && o.confirmed)){
  const ms=(c.msgs||[]).filter(m=>m && (m.r==='u'||m.r==='a')), q=ms.find(m=>m.r==='u');
  ovr.innerHTML='<div class="share-modal"><div class="share-title">'+escH(T('Share this conversation'))+'</div>'
    +'<p class="share-sub">'+escH(T('Anyone with the link will be able to read all {0} messages in this conversation, starting with “{1}”.').replace('{0}', ms.length).replace('{1}', String(q ? _msgSaid(q) : c.title || '').replace(/\s+/g,' ').slice(0,80)))+'</p>'
    +'<div class="share-acts"><button class="btn bp" id="share-make">'+escH(T('Create link'))+'</button><button class="btn bs" id="share-cancel">'+escH(T('Cancel'))+'</button></div></div>';
  ovr.classList.add('on');
  on($('share-cancel'),'click',closeOvr);
  await new Promise(res=>on($('share-make'),'click',res));
  if(_openShareModal._t!==tok || !ovr.classList.contains('on')) return;
  }
  ovr.classList.add('on');
  ovr.innerHTML='<div class="share-modal" aria-busy="true"><div class="share-title">'+escH(T('Share this conversation'))+'</div><p class="share-sub share-wait" role="status"><span class="spin"></span> '+escH(T('Making the link\u2026'))+'</p></div>';
  const hosted=await _createHostedShare(c);
  if(_openShareModal._t!==tok || !ovr.classList.contains('on')) return;
  const link=(hosted && hosted.url)||_buildShareLink(c);
  const tooBig=!hosted && link.length>8000;
  ovr.innerHTML=
    '<div class="share-modal">'+
      '<div class="share-title">Share this conversation</div>'+
      '<p class="share-sub">'+(hosted
        ? 'Anyone with the link can read this conversation. Search engines are kept out unless you choose otherwise below, and you can revoke it any time in Settings \u2192 Privacy.'
        : 'Anyone with the link can view a read-only copy. The chat is encoded in the link itself - nothing is stored on a server.')+'</p>'+
      /* Off by default, and the copy says the part that matters: a link can be
         revoked, a search result cannot be un-seen. Anyone who wants the reach
         opts in knowing that; everyone else gets what they assumed. */
      (hosted
        ? '<label class="share-listed"><input type="checkbox" id="share-listed">'+
            '<span><b>Let this page show up in search results</b>'+
            '<em>Off by default. Turning it on can bring people to AMV - but once a page is indexed, revoking the link later does not remove it from search.</em></span>'+
          '</label><div class="share-say" id="share-listed-say" role="status" aria-live="polite"></div>'
        : '')+
      (tooBig?'<div class="share-warn">This conversation is long, so the link is large and may not work in every app. Exporting as a file may work better.</div>':'')+
      '<div class="share-link-row"><input id="share-link" class="inp" readonly aria-label="'+escH(T('Link to this conversation'))+'" value="'+escH(link)+'"><button class="btn bp" id="share-copy">'+escH(T('Copy'))+'</button></div>'+
      '<div class="share-actions">'+
        '<button class="btn bs" id="share-native">'+escH(T('Share via\u2026'))+'</button>'+
        '<button class="btn bs" id="share-md">'+escH(T('Export as Markdown'))+'</button>'+
      '</div>'+
    '</div>';
  ovr.classList.add('on');
  _copyButton('share-copy', link);
  /* The checkbox reflects what the SERVER accepted, not what was clicked - if
     the call fails it goes back, because a tick that did not take is a lie. */
  on($('share-listed'),'change',async function(){
    const say=$('share-listed-say'); const want=this.checked;
    if(say) say.textContent = want ? 'Adding to search\u2026' : 'Removing from search\u2026';
    const ok = hosted && hosted.id ? await _setShareListed(hosted.id, want) : false;
    if(!ok){
      this.checked = !want;
      if(say) say.textContent = 'Could not change that just now - nothing was altered.';
      return;
    }
    if(say) say.textContent = want
      ? 'This page can now appear in search results.'
      : 'This page is hidden from search results again.';
  });
  on($('share-native'),'click',()=>{ if(navigator.share){ navigator.share({title:c.title||T('Shared conversation'),url:link}).catch(()=>{}); } else { _copyText(link).then(()=>toast('Link copied','success')); } });
  on($('share-md'),'click',()=>{ closeOvr(); _exportConvMarkdown(c); });
}
function _exportConvMarkdown(c){
  let md='# '+(c.title||T('Shared conversation'))+'\n\n';
  (c.msgs||[]).forEach(m=>{ md+='**'+(m.r==='u'?T('You'):'AMV')+':** '+_msgOut(m)+'\n\n'; });
  const blob=new Blob([md],{type:'text/markdown'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob);
  a.download=_fileName(c.title)+'.md';
  a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  toast('Exported as Markdown','success');
}
function _checkSharedView(){
  try{
    const m=(location.hash||'').match(/#share=(.+)$/);
    if(!m) return false;
    const data=JSON.parse(decodeURIComponent(escape(atob(m[1]))));
    _renderSharedView(data);
    return true;
  }catch(e){ return _sharedBroken(); }
}
function _renderSharedView(data){
  /* Whoever opens the link may never have seen AMV. Its own few words follow their
     language (_translateUI knows this page, Dec 22); what was said in the chat does not. */
  const home=safeUrl(location.origin+location.pathname), name=data.t||'Shared conversation';
  const msgs=(data.m||[]).map(m=>
    '<div class="shared-msg '+(m.r==='u'?'u':'ai')+'"><div class="shared-role">'+(m.r==='u'?'You':'AMV')+'</div><div class="shared-body" data-no-i18n'+_dirAttr(m.c)+'>'+md(String(m.c||''))+'</div></div>'
  ).join('');
  document.body.innerHTML=
    '<div class="shared-view">'+
      '<div class="shared-head"><div class="shared-brand">AMV.AI</div><a class="btn bp" href="'+escH(home)+'">Try AMV free</a></div>'+
      '<div class="shared-container"><h1 class="shared-h1"'+(data.t?' data-no-i18n'+_dirAttr(data.t):'')+'>'+escH(name)+'</h1>'+
      '<div class="shared-msgs">'+(msgs||'<p>This conversation is empty.</p>')+'</div>'+
      '<div class="shared-foot"><span>Made with AMV.</span> <a href="'+escH(home)+'">Try AMV free</a></div>'+
      '</div>'+
    '</div>';
  document.title=name+' - AMV.AI';
}
/* Manage and revoke hosted share links. The privacy screen already promised
   this; until now the button fell back to a toast because nothing was stored
   anywhere to manage. */
async function openSharedChatsManager(){
  const ovr=$('ovr'); if(!ovr) return;
  const live = !!(window.AMV_API && AMV_API.live && AMV_API.hasSession);
  ovr.innerHTML='<div class="ov" id="shr-bg"><div class="ob">'+
    '<button class="oc" data-dact="closeOvr">&#215;</button>'+
    '<h2>Shared conversations</h2>'+
    '<div id="shr-body">'+_waitRows(3)+'</div></div></div>';
  ovr.classList.add('on');
  onBackdrop($('shr-bg'),closeOvr);
  const body=document.getElementById('shr-body');
  if(!live){
    body.innerHTML='<p class="ob-sub">Links you create right now hold the conversation inside the link itself, so there is nothing stored to revoke - deleting the link is enough. With AMV connected to its server you get pages you can revoke later.</p>';
    return;
  }
  let items=[];
  try{
    const r=await AMV_API._fetch('/v1/share/list', { method:'POST', body:'{}' });
    const d=await r.json().catch(()=>null);
    items=(d&&d.ok&&d.items)||[];
  }catch(e){
    body.innerHTML='<p class="ob-sub">Could not load your shared conversations. Check your connection and try again.</p>';
    return;
  }
  if(!items.length){ body.innerHTML='<p class="ob-sub">You have not shared any conversations.</p>'; return; }
  body.innerHTML='<p class="ob-sub">'+escH(T('Anyone with one of these links can read that conversation. Revoking a link stops it working everywhere within a minute.'))+'</p>'+
    '<ul class="shr-list">'+items.map(i=>
      '<li class="shr-item"><div><div class="shr-t">'+escH(i.title||T('Shared conversation'))+'</div>'+
      '<a class="shr-u" href="'+escH(safeUrl(i.url))+'" target="_blank" rel="noopener noreferrer">'+escH(i.url)+'</a></div>'+
      '<button class="btn bs shr-rev" data-id="'+escH(i.id)+'">Revoke</button></li>').join('')+'</ul>';
  body.querySelectorAll('.shr-rev').forEach(b=>b.addEventListener('click',async()=>{
    b.disabled=true; b.textContent='Revoking\u2026';
    try{
      /* The answer decides. `_fetch` resolves for every status except 401, so
         awaiting it and moving on reported "it no longer works" over a 403, a
         404 or a 500 - and the link is public, so somebody who shared a
         conversation they now want private walks away believing they took it
         back. */
      const r=await AMV_API._fetch('/v1/share/revoke', { method:'POST', body: JSON.stringify({ id: b.dataset.id }) });
      const d=await r.json().catch(()=>({}));
      if(!r.ok || d.error){
        b.disabled=false; b.textContent='Revoke';
        toast('Could not revoke that link, so it is still working. Try again.','error',7000);
        return;
      }
      /* The row stays, saying so, and the words are what is true: the record
         is deleted and read back, but a copy can be served for up to a
         minute (Build 26 audit A212). */
      const li=b.closest('.shr-item');
      if(li){ li.classList.add('shr-gone'); b.remove();
        const at=new Date(d.at||Date.now()).toLocaleTimeString(_loc(), { hour:'numeric', minute:'2-digit' });
        const n=document.createElement('div'); n.className='shr-gone-s'; n.setAttribute('role','status');
        n.textContent=T('Revoked at {0}. Anyone opening it is told it is no longer shared - within a minute everywhere.').replace('{0}', at); li.appendChild(n); }
      toast(T('Link revoked. It stops working everywhere within a minute.'),'success',4000);
    }catch(e){ b.disabled=false; b.textContent='Revoke'; toast('Could not revoke that link, so it is still working. Try again.','error',7000); }
  }));
}
try{ window.openSharedChatsManager=openSharedChatsManager; }catch(e){}
try{ window.shareConv=shareConv; }catch(e){}

