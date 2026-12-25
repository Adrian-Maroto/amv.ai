/* === SETTINGS VIEW === */

/* AMV-D009: EIGHTEEN PANES, AND A GROUP CALLED "THE REST".

   Measured before anything moved. The groups already existed and did no work:
   General held TWELVE of the eighteen user panes and Workspace held one. A
   group holding two-thirds of everything is a list with a title on it.

   Five merges, each of two panes that answer the same question:

     privacy    + security    -> Privacy & security
     billing    + usage       -> Plan & usage
     capabilities + skills    -> What AMV can do
     appearance + language    -> Appearance & language
     invite     -> teamset       (180 characters and no controls at all: it was
                                  a button on the Team pane with its own address)

   Eighteen panes to thirteen, and no group holding more than three.

   NOTHING IS DELETED. A merge is two sections on one pane, both rendered, each
   under its own heading. And every retired id still works: `S.settingsPane` is
   set by name from at least six places in the product - Mission Control's
   "connect", the marketplace's pay button, the team invite flow, the profile
   menu - so an id that stopped resolving would be a dead link somewhere nobody
   would think to look. They resolve through this table instead, and the pane
   scrolls to the half that was asked for. */
/* THIRTEEN PANES WAS TOO MANY, AND THE GROUPS WERE ALREADY THE ANSWER.

   Reported as "settings is too much very overwhelming simplify". It was
   thirteen user-facing panes in six labelled groups - and the groups were
   right, so the fix was not to invent a new structure but to let the groups BE
   the panes. Five more merges take it to eight, and each of the eight is a
   thing somebody would actually go looking for.

   Nothing was deleted. Every merged pane renders under its own heading inside
   its new home, every retired id still resolves, and a deep link to one still
   scrolls to it - the machinery for that already existed for the first five
   merges and is unchanged. What moved is where you find it, not what it says.

   Why each one:
     family     -> account       both are "who this account is and who shares it"
     spending   -> billing       a limit on money belongs with the money
     investing  -> capabilities  it is a feature switch, not a bill
     api        -> integrations  an API key is how a developer connects a thing
     projects   -> teamset       both are the shared workspace */
const SET_MERGED_INTO = {
  security: 'privacy',
  /* `usage` is its own tab again (Build 26 audit A130): what you pay and what
     you have used are two questions. */
  skills: 'integrations',
  language: 'appearance',
  invite: 'account',
  /* The six-section Settings (see USER_SET_SECTIONS). Family is a section of
     its own again, so it is not here. */
  teamset: 'account',
  about: 'account',
  capabilities: 'privacy',
  /* `spending` is NOT here any more. It is its own section, so a request for
     it has to render it rather than being redirected to Billing and scrolled
     to an anchor that no longer exists - which is exactly what happened when
     it was added to the list above and left in this map: pressing Spending
     opened Plan & usage and landed on "Usage". Promoting a merged pane is two
     edits, and this is the second one. */
  investing: 'capabilities',
  api: 'integrations',
  projects: 'account',
};
/* The pane that actually renders for a requested id. */
function _setPaneFor(id){ return SET_MERGED_INTO[id] || id; }
/* FAMILY IS FOR FAMILIES ALREADY ON IT (owner, Build 23 audit B23-33): the
   plan is closed to new members, so its pane is listed only for an account on
   the Family plan, in a family, or holding family links on this device -
   they keep managing it. Opened by name it still opens. */
function _inFamily(){
  try{ return loadStr('amv_plan') === 'family' || !!(S.user && S.user.family) || (load('amv_links') || []).length > 0; }catch(e){ return false; }
}
const _userSets = () => USER_SET_SECTIONS.filter(s => s.id !== 'family' || _inFamily());
try{ window._inFamily=_inFamily; }catch(e){}
/* The half of a merged pane a retired id was asking for, or ''. */
function _setSectionFor(id){ return SET_MERGED_INTO[id] ? id : ''; }
try{ window._setPaneFor=_setPaneFor; window._setSectionFor=_setSectionFor;
     window.SET_MERGED_INTO=SET_MERGED_INTO; }catch(e){}

const USER_SET_SECTIONS=[
  /* SIX, AND NO HEADINGS OVER THEM.

     "Fix settings. WAY TOO MUCH." It was nine sections under four headings,
     several with other screens merged into their bottoms - and the owner chose
     six short ones: who you are, what you pay, your family, what AMV connects
     to, what it may keep, how it looks. Six items need no headings; a heading
     over two is a label read twice.

     Nothing a person could do was removed. Team, invites and About are part of
     Account; usage is part of Plan & billing; skills and API keys are part of
     Connectors; security and the web-search, memory and answer-block switches
     are part of Privacy; language is part of Appearance. Spending has its own
     tab. Every old id still opens where its content now lives (SET_MERGED_INTO).

     `find` is what search matches besides the name: six names cannot answer
     "password" or "language", so each section lists the words of what is in
     it - and a suite renders every pane and fails on a word it does not show,
     so search never sends anybody to a section that is not about it. `was` is
     what the section used to be called, here or in other assistants: found by
     search, though the pane itself says only the current name. */
  {id:'account',label:'Account',find:['name','photo','profile','instructions','email','notifications','email me when amv is done','team','invite','seats','projects','about','terms','support','keyboard shortcuts','sign out'],icon:'<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>'},
  {id:'billing',label:'Plan & billing',find:['plan','plans','payment','invoices'],icon:'<rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/>'},
  {id:'usage',label:'Usage',find:['usage','messages','reset','activity'],icon:'<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>'},
  {id:'family',label:'Family',find:['family','invitation'],icon:'<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'},
  {id:'integrations',label:'Connections',find:['skills','api keys','presets'],was:['connectors','integrations'],icon:'<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7"/><line x1="6" y1="9" x2="6" y2="21"/>'},
  {id:'privacy',label:'Privacy',find:['export','import','calendar','delete','memory','clear chats','password','security','account activity','web search','analytics','location','sign out'],icon:'<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'},
  {id:'appearance',label:'Appearance',find:['theme','dark','light','accent','font size','motion','sound','language'],icon:'<circle cx="12" cy="12" r="10"/><path d="M12 8v4l3 3"/>'},
];
/* OWNER-ONLY - platform controls. Hidden from end users entirely. */
const ADMIN_SET_SECTIONS=[
  {id:'dashboard',label:'Founder Dashboard',icon:'<rect x="3" y="3" width="7" height="9"/><rect x="14" y="3" width="7" height="5"/><rect x="14" y="12" width="7" height="9"/><rect x="3" y="16" width="7" height="5"/>'},
  {id:'apikeys',label:'AI Connection',icon:'<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/>'},
  {id:'backend',label:'Live / Backend',icon:'<path d="M5 12h14M12 5l7 7-7 7"/>'},
  {id:'widget',label:'Website Widget',icon:'<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>'},
  {id:'platform',label:'Platform',icon:'<rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>'},
];

/* EVERY id the pane chain below actually renders - the merged ids included,
   because renderSetPane(only) is called with them directly and bypasses
   SET_MERGED_INTO. Anything not here falls back to Account rather than
   rendering nothing at all. */
const _KNOWN_SET_PANES=['about','account','api','apikeys','appearance','backend','billing',
  'capabilities','dashboard','family','integrations','investing','invite','language','platform',
  'privacy','projects','security','skills','spending','teamset','usage','widget'];



// Leave settings and go back where you came from - the last screen that was
// not Settings, however many Settings sections were opened on the way.
function closeSettings(){
  let back=null, cur=_navHere();
  const from=_NAV.stack.length;
  /* Kept for Forward, as Back keeps them. */
  while(_NAV.stack.length){
    const e=_NAV.stack.pop(); _NAV.fwd.push(cur); cur=e;
    if(e && e.tab && e.tab!=='settings'){ back=e; break; }
  }
  S.settingsPane=null;
  const tab=back ? back.tab : ((S._preSettingsTab && S._preSettingsTab!=='settings') ? S._preSettingsTab : 'chat');
  _navGo(back || { tab });   // to the page inside it too: one of Crew's, or a category of Connections
  _navDrop(from-_NAV.stack.length, from);
}
try{ window.closeSettings=closeSettings; }catch(e){}

/* The mobile settings picker: a single button showing the current section,
   which opens a popup list. Hidden on desktop (the full sidebar shows there). */
function _curSetSection(){
  const admin=isAdmin()?ADMIN_SET_SECTIONS:[];
  const all=[..._userSets(),...admin].filter(s=>s.id);
  return all.find(s=>s.id===_setPaneFor(S.settingsPane)) || all[0];
}
function _settingsPickerBtnHTML(){
  const s=_curSetSection(); if(!s) return '';
  return '<button class="set-picker" id="set-picker" type="button" aria-haspopup="true">'+
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+s.icon+'</svg>'+
    '<span class="set-picker-lbl">'+escH(T(s.label))+'</span>'+
    '<svg class="set-picker-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>'+
  '</button>';
}
/* Whether a press is in progress anywhere: a background redraw of Settings
   waits for it to end (renderSettingsView). */
let _setPtrDown=false;
try{
  document.addEventListener('pointerdown', () => { _setPtrDown=true; }, true);
  document.addEventListener('pointerup', () => { _setPtrDown=false; }, true);
  document.addEventListener('pointercancel', () => { _setPtrDown=false; }, true);
}catch(e){}
/* The phone's section button names the section that is open: brought up to
   date in place (its label, and the icon copied from that section's row). */
function _setPickerSync(){
  try{
    const p=$('set-picker'), s=_curSetSection(); if(!p || !s) return;
    const l=p.querySelector('.set-picker-lbl'); if(l) l.textContent=T(s.label);
    const ic=document.querySelector('.sn-btn[data-sp="'+String(s.id).replace(/["\\]/g,'')+'"] svg'), old=p.querySelector('svg:not(.set-picker-chev)');
    if(ic && old) old.replaceWith(ic.cloneNode(true));
  }catch(e){ _logErr('settings.picker', e); }
}
function _openSettingsPicker(){
  const r=$('ovr'); if(!r) return;
  const adminExtra=isAdmin()?[{group:'Operator'},...ADMIN_SET_SECTIONS]:[];
  const sections=[..._userSets(),...adminExtra];
  const rows=sections.map(s=>{
    if(s.group!==undefined) return s.group?'<div class="setpick-group">'+escH(T(s.group))+'</div>':'';
    if(s.type==='div') return '';
    return '<button class="setpick-row '+(s.id===_setPaneFor(S.settingsPane)?'on':'')+'" data-setpick="'+s.id+'" data-lbl="'+escH([(s.label||''),T(s.label||'')].concat(s.find||[],s.was||[]).join(' ').toLowerCase())+'">'+
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+s.icon+'</svg>'+
      '<span>'+escH(T(s.label))+'</span></button>';
  }).join('');
  r.innerHTML='<div class="ov" id="setpick-bg"><div class="ob setpick-modal" style="max-width:460px">'+
    '<button class="oc" data-dact="closeOvr" aria-label="Close">×</button>'+
    '<h2 style="margin:0 0 12px;font-size:var(--t-xl)">Settings</h2>'+
    '<div class="set-search-wrap setpick-searchwrap"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>'+
      '<input id="setpick-search" class="set-search" type="search" name="amv-settings-search" placeholder="Search settings…" autocomplete="off"></div>'+
    '<div class="setpick-list" id="setpick-list">'+rows+'</div></div></div>';
  onBackdrop($('setpick-bg'),closeOvr);
  r.querySelectorAll('[data-setpick]').forEach(b=>on(b,'click',()=>{
    S.settingsPane=b.dataset.setpick; closeOvr(); renderSettingsView();
    try{ const c=document.querySelector('.settings-content'); if(c) c.scrollTop=0; }catch(e){}
  }));
  // Filter as you type. No autofocus - opening straight to the keyboard was the
  // old complaint; the list is visible first, tap search only if you want it.
  const si=$('setpick-search');
  if(si) on(si,'input',()=>{
    const query=si.value.toLowerCase().trim();
    r.querySelectorAll('.setpick-row').forEach(row=>{ row.style.display=(!query||(row.dataset.lbl||'').includes(query))?'':'none'; });
    r.querySelectorAll('.setpick-group').forEach(g=>{ g.style.display=query?'none':''; });
  });
}
window._openSettingsPicker=_openSettingsPicker;

/* SETTINGS OPENS OVER YOUR WORK, NOT INSTEAD OF IT.

   Asked for: "when you click it, it opens in the middle", with search at the
   top of its list. It used to replace the page - the tab you were on vanished
   and Settings took the whole width. It is a centred panel now, drawn into its
   own layer on top of the page, which stays where it was underneath, dimmed.
   Still a tab as far as routing goes (#/settings, Back, Esc, every
   setTab('settings')), so nothing that opens or closes it had to change; the
   router removes the layer the moment any other tab is drawn. A phone gets the
   whole screen, as before. It closes on X or Esc, never a click beside it. */
let _setLayerFrom=null, _setLayerFresh=false;
const _SET_UNDER=['anav','abody'];
/* Which section a search finds, and by what: its own name first, else the
   first of its contents the words typed name ("dark mode" finds Appearance by
   "dark"). Null when it is not about that at all. */
function _setSearchHit(s,q){
  if(!q) return {};
  const lbl=(s.label||'').toLowerCase(), tl=String(T(s.label||'')).toLowerCase();
  if(lbl.includes(q) || tl.includes(q)) return {};
  const k=[...(s.find||[]),...(s.was||[])].find(f=>f.includes(q) || (q.length>=3 && q.includes(f)));
  return k ? {by:k} : null;
}
function _settingsLayer(){
  let host=$('set-modal');
  if(!host){
    host=document.createElement('div');
    host.id='set-modal'; host.className='set-modal'+(_ghostAt===null?' here':'');   // a refresh: it was open already
    host.setAttribute('role','dialog'); host.setAttribute('aria-modal','true'); host.setAttribute('aria-label','Settings');
    /* A dialog takes the keyboard with it and gives it back: focus goes into
       the panel when it opens and returns to whatever opened it on close. */
    _setLayerFrom=document.activeElement; _setLayerFresh=true;
    ($('app')||document.body).appendChild(host);
    try{ document.body.classList.add('set-open'); }catch(e){}
    /* The page underneath is a picture while the panel is up: Tab and a
       screen reader stay inside the dialog instead of wandering behind it. */
    _SET_UNDER.forEach(id=>{ const e=$(id); if(e) e.inert=true; });
    /* Opened straight from a link there is no page under it yet: draw the chat
       home there, so the panel is over AMV and not over nothing. */
    try{ const v=$('vc'); if(v && !v.firstElementChild && typeof renderChatView==='function') renderChatView(); }catch(e){}
  }
  return host;
}
function _settingsLayerClose(){
  const m=$('set-modal'); if(!m) return;
  m.remove();
  try{ document.body.classList.remove('set-open'); }catch(e){}
  _SET_UNDER.forEach(id=>{ const e=$(id); if(e) e.inert=false; });
  try{ const f=_setLayerFrom; _setLayerFrom=null; if(f && f.isConnected && f.focus) f.focus({preventScroll:true}); }catch(e){}
}
try{ window._settingsLayerClose=_settingsLayerClose; }catch(e){}
function renderSettingsView(){
  if(!$('vc')) return;
  /* Spending and investing have their own tab now, not a Settings section. An
     address that still asks for them - a link, an error message, an older
     build - opens that tab rather than landing on Account. */
  if(S.settingsPane==='spending' || S.settingsPane==='investing'){
    const inv=S.settingsPane==='investing';
    S.settingsPane=null;
    setTab('spend');
    /* Investing is not on Spending any more; the account link has a dialog. */
    if(inv){ try{ openBankLink(); }catch(e){} }
    return;
  }
  const vc=_settingsLayer();
  const adminExtra=isAdmin()?[{group:'Operator'},...ADMIN_SET_SECTIONS]:[];
  const visibleSections=[..._userSets(),...adminExtra];
  const q=(S._setSearch||'').toLowerCase().trim();
  const navHtml=visibleSections.map(s=>{
    if(s.group!==undefined){
      if(q) return '';                       // hide group headers while searching
      return s.group?'<div class="sn-group">'+escH(s.group)+'</div>':'<div class="sn-div"></div>';
    }
    if(s.type==='div') return q?'':'<div class="sn-div"></div>';
    const hit=_setSearchHit(s,q);
    if(!hit) return '';   // filter
    return '<button class="sn-btn '+(s.id===_setPaneFor(S.settingsPane)?'on':'')+'" data-sp="'+s.id+'"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+s.icon+'</svg>'+T(s.label)+
      (hit.by?'<span class="sn-hit" data-no-i18n>'+escH(hit.by)+'</span>':'')+'</button>';
  }).join('');
  const noMatch = q && !visibleSections.some(s=>s.id && _setSearchHit(s,q));
  /* A REDRAW THAT CHANGES NOTHING DOES NOT REPLACE THE MENU (Nov 27, the
     owner: "I click something and it doesn't do it, and I have to click it
     again"). A sync pull, the end of a session restore and the plan arriving
     each call renderView(), which drew all of Settings again - every menu
     button replaced, so a press that began on the old button ended on a new
     one and the browser fired no click; and the open section was drawn twice.
     When the menu would come out the same, it stays: the highlighted row and
     the section are brought up to date, and nothing under the pointer moves. */
  const pickerHtml=_settingsPickerBtnHTML();
  const navKey=navHtml.replace(/sn-btn on"/g,'sn-btn "')+'|'+(noMatch?1:0)+'|'+(pickerHtml?1:0)+'|'+(typeof _lang==='function'?_lang():'');
  if(vc._setNavKey===navKey && vc.querySelector(':scope > .settings-shell')){
    const cur=_setPaneFor(S.settingsPane);
    vc.querySelectorAll('.sn-btn').forEach(b=>b.classList.toggle('on',b.dataset.sp===cur));
    _setPickerSync();
    /* And the open section is not redrawn under a press either: held until
       the pointer is lifted, so the press inside it lands first. */
    if(_setPtrDown) document.addEventListener('pointerup', () => setTimeout(() => { try{ if($('set-pane')) renderSetPane(); }catch(e){ _logErr('settings.redraw', e); } }, 0), { once:true, capture:true });
    else renderSetPane();
    return;
  }
  vc._setNavKey=navKey;
  const gh=vc.querySelector('#set-gh.on');   // its loader is still there: it stays, over the new menu
  vc.innerHTML=
    '<div class="settings-shell">'+
      '<button class="set-close" id="set-close" title="Close settings (Esc)" aria-label="Close settings">'+
        '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>'+
        '<span class="set-close-w">'+escH(T('Close'))+'</span>'+
      '</button>'+
      '<div class="settings-nav">'+
        pickerHtml+
        '<div class="set-search-wrap"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>'+
          '<input id="set-search" class="set-search" type="search" name="amv-settings-search" placeholder="Search settings\u2026" value="'+escH(S._setSearch||'')+'" autocomplete="off">'+
        '</div>'+
        '<div class="settings-nav-list">'+navHtml+(noMatch?'<div class="sn-empty">'+escH(_tf('No settings match \u201c{0}\u201d',q))+'</div>':'')+'</div>'+
      '</div>'+
      '<div class="settings-content"><div class="set-pane" id="set-pane"></div><div class="scr-ghost" id="set-gh">'+_ghHTML()+'</div></div>'+
    '</div>';
  if(gh) $('set-gh').replaceWith(gh);
  vc.querySelectorAll('.sn-btn').forEach(btn=>{
    btn.addEventListener('click',()=>{
      const target=btn.dataset.sp;
      /* A section is a place too: Back from it returns to the one before. */
      try{ _navRecord(_navHere(), { tab:'settings', pane: target }); }catch(e){}
      S.settingsPane=target; _setPaneShown=null;   // pressed: go there, even from further down it
      vc.querySelectorAll('.sn-btn').forEach(b=>b.classList.toggle('on',b===btn));
      _setPickerSync();
      renderSetPane();
    });
  });
  // Mobile: the picker button opens the section list as a popup.
  on($('set-picker'),'click',_openSettingsPicker);
  // Close settings: the X button or Esc - never a stray click beside the panels.
  on($('set-close'),'click',closeSettings);
  const si=$('set-search');
  if(si){
    on(si,'input',()=>{ S._setSearch=si.value; const pos=si.selectionStart; renderSettingsView(); const s2=$('set-search'); if(s2){ s2.focus(); try{ s2.setSelectionRange(pos,pos); }catch(e){} } });
    // Enter opens the first section the search found.
    on(si,'keydown',e=>{ if(e.key==='Enter'){ const b=vc.querySelector('.sn-btn'); if(b){ e.preventDefault(); b.click(); } } });
  }
  renderSetPane();
  /* Search where the list is visible; on a phone, where the list is behind
     the picker, the picker - never a field that would raise the keyboard. */
  if(_setLayerFresh){
    _setLayerFresh=false;
    try{ const t=(si && si.offsetParent) ? si : ($('set-picker') && $('set-picker').offsetParent ? $('set-picker') : $('set-close')); if(t) t.focus({preventScroll:true}); }catch(e){}
  }
}

/* === SETTINGS PANE RENDERER === */

/* ---------------- Website Widget config pane (owner/admin) ----------------
   Loads the owner's widget config from the backend, lets them customize it,
   generates the copy-paste embed snippet, and (when saved) the widget goes
   live on their site. Requires the backend to be connected - the config and
   the public site key live server-side. */
let _WIDGET_CFG=null;
function _renderWidgetPane(pane){
  const live=!!(window.AMV_API && AMV_API.live && AMV_API.hasSession);
  const base=(apiBase()||'').replace(/\/+$/,'');
  if(!live){
    pane.innerHTML=
      '<h2 class="set-title">Website widget</h2>'+
      '<div class="set-sub">Add an AMV chat bubble to any website with one line of code.</div>'+
      '<div class="wb">'+escH(T('Sign in to AMV to set up your widget. Its settings are kept in your account.'))+'</div>';
    return;
  }
  pane.innerHTML=
    '<h2 class="set-title">Website widget</h2>'+
    '<div class="set-sub">Add an AMV chat bubble to any website with one line of code. Your visitors chat with an AI you control - no account needed on their end.</div>'+
    '<div id="wg-body"><div class="lab-placeholder">Loading your widget\u2026</div></div>';

  const body=$('wg-body');
  (async()=>{
    let cfg=null;
    try{
      const r=await AMV_API._fetch('/v1/widget/config',{method:'POST',body:'{}'});
      const d=await r.json();
      if(d&&d.config) cfg=d.config;
    }catch(e){}
    if(!cfg){ body.innerHTML='<div class="wb">'+escH(T('The widget settings could not be loaded. Check your connection and try again.'))+'</div>'; return; }
    _WIDGET_CFG=cfg;
    if(!(await _widgetFormLoad())){ body.innerHTML='<div class="wb">'+escH(T('The widget settings could not be loaded. Check your connection and try again.'))+'</div>'; return; }
    window._paintWidgetForm(body, cfg, base);
  })();
}
/* The form lives in widget-form.js, fetched when this pane is first opened. */
let _widgetFormP = null;
function _widgetFormLoad(){
  if(typeof window._paintWidgetForm === 'function') return Promise.resolve(true);
  if(!_widgetFormP) _widgetFormP = new Promise(res => {
    const sc = document.createElement('script');
    sc.src = 'widget-form.js';
    sc.onload = () => res(typeof window._paintWidgetForm === 'function');
    sc.onerror = () => { _widgetFormP = null; sc.remove(); res(false); };
    document.head.appendChild(sc);
  });
  return _widgetFormP;
}

/* A REJECTED TOKEN IS DROPPED, EVERYWHERE IT IS KEPT.

   Platform stats already did this. Go-live status, payouts and reports did
   not: they showed "rejected" and kept the token - in memory and in the
   dashboard's token field - so the next attempt sent the same one, and the
   box to paste another never came back. After rotating ADMIN_TOKEN that is a
   screen that can only ever say "rejected" until the tab is reloaded. */
function _forgetRejectedAdminToken(){
  try{ if(typeof _clearAdminToken==='function') _clearAdminToken(); }catch(e){}
  try{ const f=$('fd-token'); if(f) f.value=''; }catch(e){}
}
try{ window._forgetRejectedAdminToken=_forgetRejectedAdminToken; }catch(e){}

