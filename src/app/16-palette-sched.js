/* ============================================================
   COMMAND PALETTE (#7)  - ⌘K / Ctrl+K
   Fuzzy launcher for navigation + actions. Keyboard-first:
   type to filter, ↑/↓ to move, Enter to run, Esc to close.
   ============================================================ */
function _paletteCommands(){
  const nav=(id,label,tab,kw)=>({id,label,group:'Go to',kw:kw||label.toLowerCase(),run:()=>setTab(tab),icon:'nav'});
  const setNav=(id,label,pane,kw)=>({id,label,group:'Settings',kw:kw||label.toLowerCase(),run:()=>{ S.settingsPane=pane; setTab('settings'); },icon:'nav'});
  const cmds=[
    // Actions first (most common)
    {id:'new-chat',label:'New chat',group:'Actions',kw:'new chat conversation start',icon:'plus',run:()=>{ try{ newChat(); }catch(e){} }},
    {id:'new-dev',label:'New code project',group:'Actions',kw:'new coding script dev build code app session project',icon:'code',run:()=>{ _wsStart('script'); }},
    {id:'new-design',label:'New design',group:'Actions',kw:'new design studio page poster paint',icon:'nav',run:()=>{ _wsStart('studio'); }},
    {id:'toggle-theme',label:'Toggle light / dark theme',group:'Actions',kw:'theme dark light mode toggle appearance',icon:'theme',run:()=>{ _themeFlip(); }},
    {id:'errors',label:'Errors - what\u2019s breaking for your users',group:'Actions',kw:'errors bugs crashes reports monitoring bugs dashboard',icon:'nav',run:()=>{ try{ openErrors(); }catch(e){} }},
    {id:'mysites',label:'My live sites - view or take down',group:'Actions',kw:'sites deploy live url hosting published apps',icon:'nav',run:()=>{ try{ openMySites(); }catch(e){} }},
    {id:'handoffs',label:'Context handoffs - download or resume',group:'Actions',kw:'handoff context download resume paste transfer continue new chat',icon:'nav',run:()=>{ try{ openHandoffManager(); }catch(e){} }},
    /* THE DOOR THE METER USED TO BE. Carrying a chat into a fresh one was
       reached from a button on the "this chat is full" warning, and that
       warning is gone - chats compact in place now instead of ending. The
       flow itself is still worth having for moving a session to another
       device, so it keeps a way in rather than becoming code nothing can
       reach. */
    {id:'carry-over',label:'Carry this chat into a fresh one',group:'Actions',kw:'handoff carry over compress summarize start fresh new chat transfer device',icon:'nav',run:()=>{ try{ _ctxHandoffFlow('chat'); }catch(e){} }},
    {id:'shortcuts',label:'Keyboard shortcuts',group:'Actions',kw:'keyboard shortcuts cheat sheet hotkeys help keys',icon:'nav',run:()=>{ try{ openShortcutSheet(); }catch(e){} }},
    // Navigation
    nav('go-chat','Chat','chat','chat home talk'),
    nav('go-studio','Studio','studio','studio design page website'),
    nav('go-dev','Coding','script','coding script dev build code app engineer lab run'),
    nav('go-crew','Crew','crew','crew agents team autonomous'),
    nav('go-tasks','Tasks','tasks','tasks todo schedule automation'),
    nav('go-projects','Projects','workspaces','projects workspace files'),
    nav('go-memory','Memory','memory','memory remember facts'),
    nav('go-team','Team','team','team seats members invite colleagues shared workspace collaborate'),
    nav('go-plans','Plans','plans','plans pricing upgrade subscription'),
    nav('go-help','Help','help','help support docs guide'),
    // Settings panes (deep links)
    setNav('set-account','Settings: Account','account','account profile name instructions'),
    setNav('set-privacy','Settings: Privacy','privacy','privacy data export delete location'),
    setNav('set-billing','Settings: Plan & billing','billing','billing invoices credits payment subscription'),
    setNav('set-usage','Settings: Usage','usage','usage limits tokens'),
    setNav('set-capabilities','Settings: Privacy - web search and memory','capabilities','capabilities web search memory toggles'),
    setNav('set-spending','Settings: Spending','spending','spending limits money budget purchases cap allowance'),
    setNav('set-api','Settings: Connections - API keys','api','api key developer integration programmatic token'),
    setNav('set-invite','Settings: Account - Invite','invite','invite referral refer friend share link bonus tokens'),
    ...(_inFamily() ? [setNav('set-family','Settings: Family','family','family parent child kids spending limits invite')] : []),
    setNav('set-appearance','Settings: Appearance','appearance','appearance theme accent font motion'),
    setNav('set-skills','Settings: Connections - Skills','skills','skills presets instructions'),
    setNav('set-connectors','Settings: Connections','integrations','connectors integrations connect apps gmail drive github'),
  ];
  return cmds;
}
let _palSel=0, _palList=[];
function openCommandPalette(){
  const r=$('ovr'); if(!r) return;
  if(document.getElementById('cmdk-bg')){ return; } // already open
  r.insertAdjacentHTML('beforeend',
    '<div class="ov cmdk-ov" id="cmdk-bg"><div class="cmdk">'+
      '<div class="cmdk-inp-wrap">'+
        '<svg class="cmdk-search-ic" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>'+
        '<input id="cmdk-inp" class="cmdk-inp" placeholder="Search commands\u2026 (type a page or action)" autocomplete="off" spellcheck="false">'+
        '<kbd class="cmdk-esc">esc</kbd>'+
        '<button class="cmdk-x" id="cmdk-x" type="button" aria-label="Close">\u2715</button>'+
      '</div>'+
      '<div class="cmdk-results" id="cmdk-results"></div>'+
    '</div></div>');
  _palSel=0;
  _renderPalette('');
  const inp=$('cmdk-inp');
  inp.addEventListener('input',()=>{ _palSel=0; _renderPalette(inp.value); });
  inp.addEventListener('keydown',e=>{
    if(e.key==='ArrowDown'){ e.preventDefault(); _palSel=Math.min(_palList.length-1,_palSel+1); _highlightPalette(); }
    else if(e.key==='ArrowUp'){ e.preventDefault(); _palSel=Math.max(0,_palSel-1); _highlightPalette(); }
    else if(e.key==='Enter'){ e.preventDefault(); _runPalette(_palSel); }
    else if(e.key==='Escape'){ e.preventDefault(); closeCommandPalette(); }
  });
  onBackdrop($('cmdk-bg'),closeCommandPalette);
  on($('cmdk-x'),'click',closeCommandPalette);
  setTimeout(()=>inp.focus(),30);
}
function closeCommandPalette(){ const el=$('cmdk-bg'); if(el) el.remove(); }
function _fuzzyScore(q, kw, label){
  q=q.toLowerCase().trim(); if(!q) return 1;
  const hay=(label+' '+kw).toLowerCase();
  if(hay.includes(q)) return 100 - hay.indexOf(q);   // substring match ranks high
  // subsequence match (fuzzy)
  let qi=0; for(let i=0;i<hay.length&&qi<q.length;i++){ if(hay[i]===q[qi]) qi++; }
  return qi===q.length ? 20 : -1;
}
function _renderPalette(query){
  /* CHATS AND PROJECTS TOO, EACH SAYING WHAT IT IS (Build 26 audit A179). The
     palette found only commands, so typing a chat's name answered "No
     commands match". With something typed, chats and projects are searched
     beside them and labelled Chat and Project, like Settings and Go to. */
  const q=String(query||'').trim(), all=_paletteCommands();
  if(q.length>1){
    (S.convs||[]).filter(c=>c && !c.temp && c.title).slice(0,300).forEach(c=>all.push({label:c.title, kw:'', group:T('Chat'), icon:'nav', run:()=>loadConv(c.id)}));
    (S.workspaces||[]).filter(w=>w && w.name).forEach(w=>all.push({label:w.name, kw:'', group:T('Project'), icon:'nav', run:()=>openWorkspace(w.id)}));
  }
  _palList = all.map(c=>({c,s:_fuzzyScore(query,c.kw,c.label)}))
                .filter(x=>x.s>=0)
                .sort((a,b)=>b.s-a.s)
                .map(x=>x.c);
  const box=$('cmdk-results'); if(!box) return;
  if(!_palList.length){ box.innerHTML='<div class="cmdk-empty">'+escH(T('Nothing matches “{0}”').replace('{0}', query))+'</div>'; return; }
  const ic=(k)=>({
    plus:'<path d="M12 5v14M5 12h14"/>',
    code:'<path d="M16 18l6-6-6-6M8 6l-6 6 6 6"/>',
    lab:'<path d="M10 2h4M12 2v6.5L7 19a1 1 0 0 0 .9 1.5h8.2A1 1 0 0 0 17 19l-5-10.5"/>',
    theme:'<circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/>',
    nav:'<path d="M5 12h14M13 6l6 6-6 6"/>'
  }[k]||'<circle cx="12" cy="12" r="9"/>');
  box.innerHTML=_palList.map((c,i)=>
    '<button class="cmdk-item'+(i===_palSel?' on':'')+'" data-pi="'+i+'">'+
      '<span class="cmdk-item-ic"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+ic(c.icon)+'</svg></span>'+
      '<span class="cmdk-item-label">'+escH(c.label)+'</span>'+
      '<span class="cmdk-item-group">'+escH(c.group)+'</span>'+
    '</button>').join('');
  box.querySelectorAll('[data-pi]').forEach(b=>{
    b.addEventListener('click',()=>_runPalette(parseInt(b.dataset.pi)));
    b.addEventListener('mousemove',()=>{ _palSel=parseInt(b.dataset.pi); _highlightPalette(); });
  });
}
function _highlightPalette(){
  const box=$('cmdk-results'); if(!box) return;
  box.querySelectorAll('.cmdk-item').forEach((el,i)=>el.classList.toggle('on',i===_palSel));
  const on=box.querySelector('.cmdk-item.on'); if(on) on.scrollIntoView({block:'nearest'});
}
function _runPalette(i){
  const c=_palList[i]; if(!c) return;
  closeCommandPalette();
  try{ c.run(); }catch(e){}
}
try{ window.openCommandPalette=openCommandPalette; window.closeCommandPalette=closeCommandPalette; }catch(e){}

/* ============================================================
   KEYBOARD SHORTCUT CHEAT SHEET (#19)  - press ?
   ============================================================ */
const _SHORTCUTS=[
  { group:'General', items:[
    { keys:['⌘','K'], alt:['Ctrl','K'], label:'Open command palette' },
    { keys:['?'], label:'Show this cheat sheet' },
    { keys:['Esc'], label:'Stop generating / focus the message box' },
    { keys:['⌘',','], alt:['Ctrl',','], label:'Open settings' },
    { keys:['⌘','/'], alt:['Ctrl','/'], label:'Open help' },
  ]},
  { group:'Actions', items:[
    { keys:['⌘','⇧','O'], alt:['Ctrl','⇧','O'], label:'New chat' },
    { keys:['⌘','⇧','L'], alt:['Ctrl','⇧','L'], label:'Toggle light / dark theme' },
    /* Bound in setupKeyboard and absent from this list, so the sheet that is
       meant to BE the list did not mention a shortcut that works. Two keys do
       the same thing; both are documented rather than one quietly omitted. */
    { keys:['⌘','B'], alt:['Ctrl','B'], label:'Collapse / expand sidebar' },
    { keys:['⌘','⇧','D'], alt:['Ctrl','⇧','D'], label:'Collapse / expand sidebar' },
    { keys:['⌘','⇧','V'], alt:['Ctrl','⇧','V'], label:'Toggle voice mode' },
  ]},
  { group:'Chat', items:[
    { keys:['Enter'], label:'Send message' },
    { keys:['⌘','Enter'], alt:['Ctrl','Enter'], label:'Send (even from a new line)' },
    { keys:['⇧','Enter'], label:'New line' },
  ]},
];
function _isMac(){ try{ return /Mac|iPhone|iPad/.test(navigator.platform)||/Mac/.test(navigator.userAgent); }catch(e){ return false; } }
/* The same list as flat rows, for the About screen - which had its own
   hand-written copy of six of these, with Ctrl printed on Macs. One list, two
   presentations, so a binding cannot be documented two different ways. */
function _shortcutRowsHTML(){
  const mac=_isMac();
  return _SHORTCUTS.map(sec=>sec.items.map(it=>{
    const keys=(!mac && it.alt) ? it.alt : it.keys;
    return '<div class="kbsr"><span>'+escH(it.label)+'</span><div>'+
      keys.map(k=>'<kbd>'+escH(k)+'</kbd>').join('+')+'</div></div>';
  }).join('')).join('');
}
try{ window._shortcutRowsHTML=_shortcutRowsHTML; }catch(e){}
function openShortcutSheet(){
  const r=$('ovr'); if(!r) return;
  if($('ksheet-bg')) { closeShortcutSheet(); return; }
  const mac=_isMac();
  const kbd=(keys)=>keys.map(k=>'<kbd class="ks-key">'+escH(k)+'</kbd>').join('<span class="ks-plus">+</span>');
  const sections=_SHORTCUTS.map(sec=>
    '<div class="ks-sec"><div class="ks-sec-h">'+escH(sec.group)+'</div>'+
      sec.items.map(it=>{
        const keys = (!mac && it.alt) ? it.alt : it.keys;
        return '<div class="ks-row"><span class="ks-label">'+escH(it.label)+'</span><span class="ks-keys">'+kbd(keys)+'</span></div>';
      }).join('')+
    '</div>'
  ).join('');
  r.insertAdjacentHTML('beforeend',
    '<div class="ov cmdk-ov" id="ksheet-bg"><div class="ksheet">'+
      '<div class="ks-head"><div class="ks-title">Keyboard shortcuts</div>'+
        '<button class="art-x" id="ks-x" aria-label="Close"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>'+
      '<div class="ks-body">'+sections+'</div>'+
      /* One sentence with its keys in slots, so a language pack can match it -
         "Press" + key + "anytime to open this." was three pieces. */
      '<div class="ks-foot">'+escH(T('Press {0} anytime to open this. {1} to close.')).replace('{0}','<kbd class="ks-key">?</kbd>').replace('{1}','<kbd class="ks-key">Esc</kbd>')+'</div>'+
    '</div></div>');
  $('ks-x')?.addEventListener('click',closeShortcutSheet);
  onBackdrop($('ksheet-bg'),closeShortcutSheet);
  const esc=(ev)=>{ if(ev.key==='Escape'){ closeShortcutSheet(); document.removeEventListener('keydown',esc); } };
  document.addEventListener('keydown',esc);
}
function closeShortcutSheet(){ const el=$('ksheet-bg'); if(el) el.remove(); }
try{ window.openShortcutSheet=openShortcutSheet; }catch(e){}

/* ============================================================
   AUTO APPROVE  (Phase 3) - visible during task setup, never buried
   in Settings. The user chooses, before the task begins, whether AMV
   must wait for approval or may complete the final action on its own,
   scoped by run, risk level, and an optional end date. Consequences are
   always stated explicitly; high-risk actions still stop and ask unless
   the risk cap is set to "Any".
   ============================================================ */
/* The risk cap is no longer something the user sets.

   It used to be three buttons - Low / Medium / Any - with warnings underneath
   like "this task could spend money". That reads as a threat at exactly the
   moment somebody is deciding to trust the product, and it asked them to make a
   safety decision they have no way to evaluate. It also let them choose "Any",
   which is the one setting that could actually cost them money.

   The rule is now fixed and simply true: anything that spends money, deletes
   information, publishes, or sends on your behalf ALWAYS stops and asks. There
   is nothing to configure, so there is nothing to warn about, and no way to
   turn the protection off by accident. */
const AUTO_APPROVE_RISK_CAP = 'low';
let _AUTOAPP={mode:'require', run:'every', risk:AUTO_APPROVE_RISK_CAP, until:null, cap:5};
/* The goal-text risk classifier lived here and only ever fed the warning
   banners. The real protection was never this regex - it is the approval gate
   on the server, which stops on the ACTION being taken rather than on a guess
   about what the user typed. Guessing from the wording produced both false
   alarms and false calm, so it is gone rather than kept as a second, weaker
   opinion sitting next to the real one. */
function _aaRefresh(){
  const cfg=document.getElementById('aa-config'); if(!cfg) return;
  const on=_AUTOAPP.mode==='auto';
  cfg.style.display=on?'block':'none';
  if(!on) return;
  const permit=document.getElementById('aa-permit');
  const when = (typeof _SCHED!=='undefined' && _SCHED.cad!=='once') ? _schedHuman().toLowerCase() : 'each time it runs';
  const capRow=document.getElementById('aa-cap-row');
  if(capRow) capRow.style.display = _AUTOAPP.run==='capped' ? '' : 'none';
  /* Each branch carries its own connector. "for at most 5 runs a day" is the
     kind of sentence that comes out of gluing a noun phrase onto a fixed
     preposition, and this paragraph is the one place the person is told what
     they are agreeing to - it has to read like somebody wrote it. */
  const runTxt=_AUTOAPP.run==='once' ? 'for the first run only'
             : _AUTOAPP.run==='capped' ? ('at most '+_aaCapOf(_AUTOAPP.cap)+' times a day')
             : 'for every run';
  const untilTxt=_AUTOAPP.until?(' until '+new Date(_AUTOAPP.until+'T00:00:00').toLocaleDateString(_loc())):'';
  /* One calm sentence about what will happen, and one about what will not.
     No warnings that change as the user types - a box that starts flashing at
     the word "buy" makes the product feel dangerous rather than careful. */
  if(permit) permit.innerHTML='<b>Auto Approve enabled.</b> AMV may finish this '+escH(when)+
    ' on its own - '+runTxt+untilTxt+'. Anything that spends money, deletes, publishes or sends '+
    'on your behalf still comes to you first. Turn this off anytime in Mission Control.';
}
function _aaInit(){
  _AUTOAPP={mode:'require', run:'every', risk:AUTO_APPROVE_RISK_CAP, until:null, cap:5};
  document.querySelectorAll('input[name="aa-mode"]').forEach(r=>on(r,'change',()=>{ _AUTOAPP.mode=r.value; document.querySelectorAll('.aa-opt').forEach(o=>o.classList.remove('on')); const l=r.closest('.aa-opt'); if(l) l.classList.add('on'); _aaRefresh(); }));
  document.querySelectorAll('#aa-run button').forEach(b=>on(b,'click',()=>{ document.querySelectorAll('#aa-run button').forEach(x=>x.classList.remove('on')); b.classList.add('on'); _AUTOAPP.run=b.dataset.aarun; _aaRefresh(); }));
  const cap=document.getElementById('aa-cap');
  if(cap) on(cap,'input',()=>{ _AUTOAPP.cap=_aaCapOf(cap.value); _aaRefresh(); });
  const u=document.getElementById('aa-until'); if(u) on(u,'change',()=>{ _AUTOAPP.until=u.value||null; _aaRefresh(); });
  const uc=document.getElementById('aa-until-clear'); if(uc) on(uc,'click',()=>{ _AUTOAPP.until=null; if(u) u.value=''; _aaRefresh(); });
  _aaRefresh();
}

function openCowork(){
  const r=$('ovr'); if(!r) return;
  r.innerHTML = `<div class="ov tp-ov" id="cw-bg"><div class="tp-modal cowork-modal">
    <div class="tp-head"><div><div class="eyebrow">AMV Autonomous</div><h2 class="tp-title">Give AMV an outcome</h2></div><button class="tp-x" id="cw-close" aria-label="Close">✕</button></div>
    <div class="tp-body" id="cw-step1">
      <p class="trip-sub">Describe the result you want - not the steps. AMV plans the work, executes each step itself, and brings back a finished deliverable. You approve anything that sends or shares.</p>
      <label class="tp-f"><span>What outcome do you want?</span><textarea id="cw-goal" rows="4" placeholder="e.g. 'Analyze the sales numbers in this file and write an executive summary with the top 3 insights' or 'Rename and sort every file in this folder, then write a summary of what's inside'"></textarea></label>
      <div class="tp-f"><span>Add files <span class="cw-opt-tag">Optional</span></span>
        <div class="cw-ws" id="cw-ws">
          <div class="cw-ws-lead">AMV can do this with or without files. Adding files (a spreadsheet, PDF, doc - anything) just lets it work on your actual content. <b>Not sure? Skip this</b> - just describe what you want above.</div>
          <div class="cw-ws-actions">
            <button type="button" class="btn bs" id="cw-upload">📎 Add files</button>
            <button type="button" class="btn bs" id="cw-folder">📁 Use a whole folder</button>
            <input type="file" id="cw-files" multiple style="display:none">
          </div>
          <div class="cw-ws-note" id="cw-ws-note"></div>
          <div class="cw-ws-list" id="cw-ws-list"></div>
        </div>
      </div>
      <div class="sched-panel">
        <div class="sched-label">Schedule</div>
        <div class="sched-cad" id="cw-cad">
          ${['once','later','daily','weekly','monthly'].map(v=>`<button type="button" class="sched-cad-b${v==='once'?' on':''}" data-cad="${v}">${({once:'Now',later:'Later',daily:'Daily',weekly:'Weekly',monthly:'Monthly'})[v]}</button>`).join('')}
        </div>
        <div class="sched-days" id="cw-days" style="display:none">
          <span class="sched-sub">On these days</span>
          <div class="sched-dayrow">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((d,i)=>`<button type="button" class="sched-day${i===0?' on':''}" data-day="${(i+1)%7}">${d}</button>`).join('')}</div>
        </div>
        <div class="sched-dom" id="cw-dom" style="display:none">
          <span class="sched-sub">Day of month</span>
          <select id="cw-dom-sel">${Array.from({length:28},(_,i)=>`<option value="${i+1}">${i+1}</option>`).join('')}</select>
        </div>
        <div class="sched-date" id="cw-date" style="display:none">
          <label class="sched-sub" for="cw-date-in">On</label>
          <input type="date" id="cw-date-in">
        </div>
        <div class="sched-time" id="cw-time" style="display:none">
          <span class="sched-sub">At</span>
          <select id="cw-hour">${Array.from({length:24},(_,h)=>`<option value="${h}"${h===9?' selected':''}>${((h%12)||12)}:00 ${h<12?'AM':'PM'}</option>`).join('')}</select>
        </div>
        <div class="cw-freq-note" id="cw-freq-note"></div>
      </div>
      <div class="aa-panel">
        <div class="sched-label">Final action</div>
        <div class="aa-opts">
          <label class="aa-opt on"><input type="radio" name="aa-mode" value="require" checked><span class="aa-radio"></span><span class="aa-opt-b"><b>Require my approval</b><span>AMV does the work, then waits. Nothing sends, publishes, or changes until you approve it.</span></span></label>
          <label class="aa-opt"><input type="radio" name="aa-mode" value="auto"><span class="aa-radio"></span><span class="aa-opt-b"><b>Auto approve &amp; complete automatically</b><span>AMV finishes and performs the final action itself - no approval each time.</span></span></label>
        </div>
        <div class="aa-config" id="aa-config" style="display:none">
          <div class="aa-permit" id="aa-permit"></div>
          <div class="aa-scope">
            <div class="aa-scope-row"><span class="aa-scope-k">Applies to</span><div class="aa-seg" id="aa-run"><button type="button" data-aarun="every" class="on">Every run</button><button type="button" data-aarun="capped">At most</button><button type="button" data-aarun="once">First run only</button></div></div>
            <div class="aa-scope-row" id="aa-cap-row" style="display:none"><span class="aa-scope-k">Each day</span><input type="number" id="aa-cap" class="aa-date" min="1" max="50" step="1" value="5" aria-label="Automatic runs allowed each day"><span class="aa-cap-note">runs, then it asks</span></div>
            <div class="aa-scope-row"><span class="aa-scope-k">Until</span><input type="date" id="aa-until" class="aa-date"><button type="button" class="aa-clear" id="aa-until-clear">No end date</button></div>
          </div>
        </div>
      </div>
      <div class="tp-foot"><span class="tp-hint">AMV works continuously until the goal is met.</span><button class="btn bp" id="cw-go">Start working →</button></div>
    </div>
    <div class="tp-body" id="cw-step2" style="display:none">
      <div class="rr">
        <div class="rr-top">
          <div class="rr-status"><span class="rr-dot" id="rr-dot"></span><span id="auto-status" class="auto-status">Working…</span></div>
          <div class="rr-prog"><div class="rr-prog-bar"><span id="rr-bar"></span></div><span id="rr-prog-lbl"></span></div>
          <div class="rr-controls">
            <button type="button" id="rr-pause" data-dact="_rrTogglePause">⏸ Pause</button>
            <button type="button" id="rr-add" data-dact="_rrAddInstruction">Add instruction</button>
            <button type="button" class="btn" id="auto-stop">Cancel</button>
          </div>
        </div>
        <div class="rr-stages" id="rr-stages"></div>
        <div class="rr-artifacts" id="rr-artifacts"></div>
        <div class="rr-approve" id="rr-approve"></div>
        <details class="rr-activity"><summary>Activity</summary><div id="auto-feed" class="auto-feed"></div></details>
      </div>
      <div id="auto-deliverable" class="auto-deliverable" style="display:none"></div>
    </div>
  </div></div>`;
  on($('cw-close'),'click',()=>{ stopAutonomous(); const x=$('ovr'); if(x) x.innerHTML=''; });
  onBackdrop($('cw-bg'),()=>{ if(!_AUTO.running){ const x=$('ovr'); if(x) x.innerHTML=''; } });
  on($('cw-go'),'click',_coworkStart);
  _SCHED={cad:'once', days:[1], dom:1, hour:9, date:_schedDayKey(Date.now()+864e5)};
  { const di=$('cw-date-in'); if(di){ di.value=_SCHED.date; di.min=_schedDayKey(Date.now()); di.max=_schedDayKey(Date.now()+365*864e5); } }
  const updNote=()=>{ const n=$('cw-freq-note'); if(!n) return;
    n.textContent = _SCHED.cad==='once' ? ''
      : _SCHED.cad==='later' ? (_schedHuman()+' - once, on AMV\u2019s servers, with this closed. You still approve any send/post step.')
      : (_schedHuman()+' - runs automatically when due while AMV is open. You still approve any send/post step.'); };
  const showFor=cad=>{ $('cw-days').style.display = cad==='weekly'?'block':'none'; $('cw-dom').style.display = cad==='monthly'?'block':'none'; $('cw-time').style.display = cad==='once'?'none':'block'; $('cw-date').style.display = cad==='later'?'block':'none';
    const go=$('cw-go'); if(go) go.textContent = cad==='later' ? 'Schedule it \u2192' : 'Start working \u2192'; };
  on($('cw-date-in'),'change',()=>{ _SCHED.date=$('cw-date-in').value; updNote(); });
  document.querySelectorAll('#cw-cad .sched-cad-b').forEach(btn=>on(btn,'click',()=>{ document.querySelectorAll('#cw-cad .sched-cad-b').forEach(b=>b.classList.remove('on')); btn.classList.add('on'); _SCHED.cad=btn.dataset.cad; showFor(_SCHED.cad); updNote(); }));
  document.querySelectorAll('#cw-days .sched-day').forEach(btn=>on(btn,'click',()=>{ const d=+btn.dataset.day; btn.classList.toggle('on'); if(btn.classList.contains('on')){ if(!_SCHED.days.includes(d)) _SCHED.days.push(d); } else { _SCHED.days=_SCHED.days.filter(x=>x!==d); } updNote(); }));
  on($('cw-dom-sel'),'change',()=>{ _SCHED.dom=+$('cw-dom-sel').value; updNote(); });
  on($('cw-hour'),'change',()=>{ _SCHED.hour=+$('cw-hour').value; updNote(); });
  on($('auto-stop'),'click',stopAutonomous);
  // ---- workspace wiring ----
  AMVWorkspace.clear();
  const drawWs=()=>{
    const el=$('cw-ws-list'); const note=$('cw-ws-note'); if(!el) return;
    if(!AMVWorkspace.files.length){ el.innerHTML=''; if(note) note.innerHTML=''; return; }
    const n=AMVWorkspace.files.length;
    const held=AMVWorkspace.withheld().length;
    if(note) note.innerHTML='<span class="cw-ws-ok">✓ AMV can see '+n+' file'+(n>1?'s':'')+' - it’ll use '+(n>1?'them':'it')+' for this task.</span> <button type="button" class="cw-ws-clear" id="cw-ws-clear">Remove all</button>'+
      /* Shown rather than assumed. Holding a file back quietly would be the same
         kind of dishonesty as sending it quietly. */
      (held?'<div class="cw-ws-held">'+held+' file'+(held>1?'s':'')+' look'+(held>1?'':'s')+' like credentials, so '+(held>1?'their':'its')+' contents stay on this device. Tap “Send anyway” on one if the task needs it.</div>':'');
    el.innerHTML=AMVWorkspace.files.slice(0,40).map(f=>{
      const hold=f.secret&&f.secretOk!==true;
      return '<div class="cw-ws-file'+(hold?' held':'')+'"><span class="sl-file-ic">'+_fileIcon(f.type,f.name)+'</span>'+
        '<span class="sl-file-n">'+escH(f.path)+'</span>'+
        (f.secret?('<button type="button" class="cw-ws-hold" data-ws-allow="'+escH(f.path)+'" title="'+(hold?'Its contents are not being sent':'Its contents will be sent')+'">'+(hold?'Held back · Send anyway':'Being sent · Hold back')+'</button>'):'')+
        '<span class="sl-file-sz">'+_fmtBytes(f.size||0)+'</span></div>';
    }).join('')+
      (n>40?'<div class="cw-ws-more">+'+(n-40)+' more</div>':'');
    el.querySelectorAll('[data-ws-allow]').forEach(b=>on(b,'click',()=>{
      const p=b.dataset.wsAllow, f=AMVWorkspace.files.find(x=>x.path===p);
      AMVWorkspace.allowSecret(p, !(f&&f.secretOk===true)); drawWs();
    }));
    const clr=$('cw-ws-clear'); if(clr) on(clr,'click',()=>{ AMVWorkspace.clear(); drawWs(); });
  };
  on($('cw-folder'),'click',async()=>{
    if(!AMVWorkspace.supported()){ toast('Folder access needs Chrome or Edge on desktop. Use “Upload files” instead - it works everywhere.','info',6000); return; }
    if(!window.isSecureContext){ toast('Folder access needs a secure (https) page. Use “Upload files” instead - same result.','info',7000); return; }
    try{ await AMVWorkspace.connectFolder(); drawWs(); toast('Folder connected - AMV can read and write these files.','success',4000); }
    catch(e){ if(e.message==='cancelled') return; if(e.message==='insecure'){ toast('Folder access needs a secure (https) page. Use “Upload files” instead.','info',7000); return; } toast('Could not open that folder. Try “Upload files” instead.','error',5000); }
  });
  on($('cw-upload'),'click',()=>$('cw-files')&&$('cw-files').click());
  on($('cw-files'),'change',async function(){ const before=AMVWorkspace.files.length; await AMVWorkspace.addUploads(this.files); drawWs(); const added=AMVWorkspace.files.length-before; this.value=''; if(added>0) toast('Added '+added+' file'+(added>1?'s':'')+' - AMV will use '+(added>1?'them':'it'),'success',3000); });
  _aaInit();
}
let _coworkClarified=false;
/* Show clarifying questions inside the cowork modal before the run starts. */
function _cwShowClarify(questions){
  const host=$('cw-step1'); if(!host) return;
  let panel=$('cw-clarify');
  if(!panel){ panel=document.createElement('div'); panel.id='cw-clarify'; panel.className='cw-clarify'; const foot=host.querySelector('.tp-foot'); if(foot) host.insertBefore(panel, foot); else host.appendChild(panel); }
  panel.innerHTML='<div class="cw-clarify-h">Before I start, a couple of details so I get it right:</div>'+
    '<ul class="cw-clarify-qs">'+questions.map(q=>'<li>'+escH(q)+'</li>').join('')+'</ul>'+
    '<textarea id="cw-clarify-input" rows="2" placeholder="Answer here"></textarea>'+
    '<div class="cw-clarify-act"><button class="btn bp" id="cw-clarify-go">Continue</button></div>';
  _coworkClarified=true;   // a second Start-working click (or Continue) proceeds
  on($('cw-clarify-go'),'click',()=>{ const a=($('cw-clarify-input')||{}).value||''; if(a.trim()){ const g=$('cw-goal'); if(g) g.value=(g.value.trim()+'\n\nDetails: '+a.trim()); } panel.remove(); _coworkStart(); });
  const inp=$('cw-clarify-input'); if(inp) inp.focus();
}
async function _coworkStart(){
  const goal=$('cw-goal')?$('cw-goal').value.trim():'';
  if(!goal){ toast('Describe the outcome you want','error'); $('cw-goal')&&$('cw-goal').focus(); return; }
  // Scan for missing details and ask BEFORE any work starts.
  if(!_coworkClarified){
    const goBtn=$('cw-go'); if(goBtn){ goBtn.disabled=true; goBtn.textContent='Reading…'; }
    let c={ok:true,questions:[]};
    try{ c=await _clarifyCheck(goal); }catch(e){}
    if(goBtn){ goBtn.disabled=false; goBtn.textContent='Start working →'; }
    if(!c.ok){ _cwShowClarify(c.questions); return; }
  }
  _coworkClarified=false;   // reset for the next task
  const cad=(_SCHED&&_SCHED.cad)||'once';
  if(cad==='later'){ await _coworkScheduleLater(goal); return; }
  let _schedId=null;
  if(cad!=='once'){ _schedId=_scheduleAuto2(goal, Object.assign({},_SCHED), {approval:(_AUTOAPP&&_AUTOAPP.mode)||'require', scope:_AUTOAPP?{run:_AUTOAPP.run,risk:_AUTOAPP.risk,until:_AUTOAPP.until,cap:_aaCapOf(_AUTOAPP.cap)}:null}); }
  $('cw-step1').style.display='none'; $('cw-step2').style.display='block';
  if(cad!=='once'){ _autoLog('<div class="auto-ev plan"><b>Scheduled</b><div>'+_schedHuman()+'. Running the first one now.</div></div>'); }
  const ws=AMVWorkspace.files.length?AMVWorkspace:null;
  if(ws){ _autoLog('<div class="auto-ev plan"><b>Workspace</b><div>Working across '+ws.files.length+' file'+(ws.files.length>1?'s':'')+(ws.dirHandle?' in your connected folder. Results will be written back to disk.':'. Results will be offered as downloads.')+'</div></div>'); }
  runAutonomous(goal, Object.assign({ schedId:_schedId }, ws?{ workspace:ws, fileContent:ws.contextText() }:{}));
}
/* ONCE, LATER: "do this on Friday at 9". It runs on the server, at that
   instant, with AMV closed - so it is only offered as done when the server
   took it. Without a server there is nothing that would wake up on Friday, and
   saying it was scheduled would be the lie this panel exists to avoid. */
function _laterAt(s){
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String((s&&s.date)||''));
  if(!m) return 0;
  return new Date(+m[1], +m[2]-1, +m[3], +(s.hour||0), +(s.minute||0), 0, 0).getTime();
}
async function _coworkScheduleLater(goal){
  const at=_laterAt(_SCHED);
  if(!at || at < Date.now()+60e3){ toast(T('Pick a day and time that is still to come.'),'error',5000); return; }
  if(at > Date.now()+365*864e5){ toast(T('AMV schedules up to a year ahead. Pick an earlier day.'),'error',5000); return; }
  const goBtn=$('cw-go'); if(goBtn){ goBtn.disabled=true; goBtn.textContent=T('Scheduling\u2026'); }
  const res=await _mcScheduleServer({ goal, freq:'once', firstRunAt:at, approval:(_AUTOAPP&&_AUTOAPP.mode)||'require' });
  if(goBtn){ goBtn.disabled=false; goBtn.textContent=T('Schedule it')+' \u2192'; }
  if(!res.ok){
    toast(res.code==='needs_service'
      ? T('Scheduling for later needs AMV\u2019s servers, which are not connected here. Nothing was scheduled. Pick Now to run it while you watch.')
      : T('That was not scheduled.')+_whySaid(res.error),'error',9000);
    return;
  }
  const when=new Date(at).toLocaleString(_pageLang(), { weekday:'long', month:'short', day:'numeric', hour:'numeric', minute:'2-digit' });
  toast(_tf('Scheduled for {0}. It runs once on AMV\u2019s servers, even with this closed, and shows up in Crew.', when),'success',7000);
  try{ if(typeof _crewSynced==='function') _crewSynced(); }catch(e){}
  const x=$('ovr'); if(x) x.innerHTML='';
}
function _freqNext(f, from){
  const d=new Date(from||Date.now());
  if(f==='hourly') return from+36e5;
  if(f==='daily'||f==='weekdays'){ d.setDate(d.getDate()+1); d.setHours(8,0,0,0); if(f==='weekdays'){ while(d.getDay()===0||d.getDay()===6) d.setDate(d.getDate()+1); } return d.getTime(); }
  if(f==='weekly') return from+6048e5;
  if(f==='weekly_mon'){ d.setDate(d.getDate()+((8-d.getDay())%7||7)); d.setHours(8,0,0,0); return d.getTime(); }
  return from+864e5;
}
/* _scheduleAuto lived here. Its only caller was the chat intent router, which
   created a recurring background job from a regex on the user's sentence with
   nobody asked and the raw message as the instruction - see the note where that
   branch used to be. Chat now lets the model use crew_add instead, which writes
   a real instruction and shows what will run before it runs.

   Deleted rather than left orphaned: a function that quietly creates recurring
   spend from a string, sitting unused next to the schedulers that are in use,
   is the sort of thing that gets wired back up by somebody looking for exactly
   that signature. _scheduleAuto2 below is a different function and is live. */
/* load/store, not raw localStorage: raw bypasses _scopeKey, so this list was
   shared by every account on the device. Signing in as somebody else showed
   their scheduled jobs - goals that often carry personal detail - and
   _runDueAuto then executed them under whoever happened to be signed in,
   spending their quota on another person's work. */
function _loadSched(){ try{ const v = load('amv_autosched'); return Array.isArray(v) ? v : []; }catch(e){ return []; } }
function _saveSched(l){ try{ store('amv_autosched', l); }catch(e){} }
/* THE TWO BOUNDS THE USER SET, WHICH NOTHING HAD EVER READ.

   Auto Approve stores its scope at creation - `{run:'once'|'every', until}` -
   and the modal says so in as many words: "AMV may finish this every day on
   its own - for the first run only until 12/03/2026."

   `scope` was written, copied into the sync payload, and read by nothing. Both
   bounds were fiction: a job set to auto-approve ONCE, UNTIL A DATE, approved
   every run for ever. The promise was in the copy and not in the code, which
   is the shape this repository keeps finding (LESSONS 363-365).

   Worse, the first version of the policy wiring below read `t.until` - a field
   that does not exist on the record, because the date lives at
   `t.scope.until`. An undefined date is a falsy date, so the expiry check
   passed silently and always allowed. Three layers of the same mistake.

   The engine already knew how to enforce both: `max_runs` against `runs_used`,
   and `expires_at`. This hands it the numbers the user actually chose. */
function _aaCapOf(v){
  const n = Math.floor(Number(v));
  /* A cap that is not a number is not a cap. Falling back to 1 rather than to
     "unlimited" means a broken value costs somebody one automatic run, not
     every automatic run they would ever have had. */
  if(!Number.isFinite(n) || n < 1) return 1;
  return Math.min(50, n);
}

/* WHICH DAY THE RUNS WERE SPENT ON.

   A per-day budget needs a period, and the period has to be the user's day
   rather than UTC - somebody in Madrid setting "5 a day" means their day. The
   local date string is the period key; when it changes, the count starts
   again. Storing the key rather than a timestamp means a device that wakes up
   a week later resets once instead of trying to reconstruct six missed days. */
function _schedDayKey(now){
  const d = new Date(now || Date.now());
  return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
}

/* How many automatic runs this job has already spent against its bound. Two
   different questions depending on the bound: "the first run only" is a
   LIFETIME budget, "at most N a day" is a budget that refills. */
function _schedRunsUsed(t, now){
  const sc = (t && t.scope) || {};
  if(sc.run === 'capped')
    return (t.autoDay === _schedDayKey(now)) ? (Number(t.autoToday) || 0) : 0;
  return Number(t.autoRuns) || 0;
}

function _schedRuleOf(t){
  const sc = (t && t.scope) || {};
  const until = sc.until ? Date.parse(sc.until + 'T23:59:59') : 0;
  const rule = { name: _recurTitle(t), tools: ['crew.run'], max_risk: 'R2' };
  /* "The first run only" is a budget of one, for ever. "At most N a day" is a
     budget of N that refills at midnight. Both land on the same `max_runs` the
     engine already enforces - what differs is the number handed to
     `runs_used`, which is what `_schedRunsUsed` decides. */
  if(sc.run === 'once') rule.max_runs = 1;
  else if(sc.run === 'capped') rule.max_runs = _aaCapOf(sc.cap);
  if(until) rule.expires_at = until;
  return rule;
}
async function _runDueAuto(){
  if(typeof _autonomyPaused==='function' && _autonomyPaused()) return;
  const list=_loadSched(); if(!list.length) return;
  const now=Date.now(); let changed=false; let ranAny=false;
  // If the AI backend isn't connected, scheduled work can't actually run.
  // Roll overdue tasks forward silently (no misleading "running" toast).
  const canRun = (typeof _aiBackendReady==='function') ? _aiBackendReady() : false;
  /* THE SAME WINDOW THE SERVER HOLDS FOR, ASKED ONCE PER TICK.

     This list is the work the cron never sees - scheduled before a backend was
     connected, or by an account whose plan cannot schedule server-side - and it
     runs from here while the tab is open. Without this, "don't run jobs
     overnight" held the server's jobs and let these ones through, so somebody
     who left a laptop open still got the 3am run from the half of the system
     that was never told. */
  const inQuiet = (typeof _mcQuietNow === 'function') && _mcQuietNow(now);
  const quietEnd = inQuiet && (typeof _mcQuietEndsAt === 'function') ? _mcQuietEndsAt(now) : 0;
  for(const t of list){
    if(t.paused) continue;
    /* ONE JOB, ONE RUN. An entry with `autoId` is a job the SERVER runs - the
       Crew box registers it there and keeps this copy only so the row can be
       shown and edited. This loop used to run it too, so anybody with AMV open
       at 8 got the job twice: two model calls against their allowance and two
       drafts or deliveries. The screen already showed it as one row
       (_mcLocalOnly); the runner never asked the same question. Its next time
       still moves, so the row reads right, but only the server runs it. */
    if(t.autoId){
      if(t.next<=now){ t.next=(t.sched?_schedNext(t.sched,now):_freqNext(t.freq,now)); changed=true; }
      continue;
    }
    if(t.next<=now){
      /* HELD, NOT SKIPPED - and held BEFORE lastRun is stamped, because it did
         not run. `next` moves to the far side of the window rather than staying
         in the past, so the job goes when the window closes instead of the
         instant it does, and `heldUntil` is what the row reads to say so. */
      if(inQuiet && quietEnd){
        t.next = quietEnd; t.heldUntil = quietEnd; changed = true;
        continue;
      }
      /* NO ENGINE, NO RUN - AND NOTHING SAYS IT RAN (Build 24 audit D35). It
         used to stamp lastRun and move next on before asking whether it could
         run at all. Now a due job with no engine is marked as waiting, keeps
         this missed time and its last real run, and runs once when the
         engine is back - a reload included, since the mark is saved. */
      if(!canRun){ if(!t.blocked){ t.blocked='engine'; t.blockedAt=now; changed=true; } continue; }
      t.lastRun=now; t.next=(t.sched?_schedNext(t.sched,now):_freqNext(t.freq,now)); changed=true;
      t.heldUntil = 0; delete t.blocked; delete t.blockedAt;
      ranAny=true;
      try{
        /* THE WHOLE AUTONOMY DECISION USED TO BE `t.approval==='auto'`.

           One string comparison on a client-side record, deciding whether a
           scheduled job runs and sends on somebody's behalf. It was not wrong -
           the server gate behind it is the real protection - but it was the
           only thing standing here, and it could not see the autonomy pause,
           a risk ceiling, an expiry, or a run budget.

           It goes through the trust plane now. The user's own "auto" setting IS
           the rule, so somebody who switched a job to autonomous still gets
           what they asked for; what is new is that the rule is checked rather
           than assumed. ALLOW runs it. Anything else prepares a draft and asks,
           which is what this path already did for every other job. */
        const auto = t.approval === 'auto';
        const rule = auto ? _schedRuleOf(t) : null;
        let mayRun = false;
        try{
          const decision = amvPolicyEvaluate(amvActionContract({
            goal: t.goal || 'scheduled job', tool: 'crew.run',
            required_scope: 'crew.run', risk_class: 'R2',
            reversible: false, user_id: (S.user && S.user.email) || 'local',
          }), {
            now, granted_scopes: ['crew.run'],
            autonomy_level: auto ? AMV_AUTONOMY.BOUNDED : AMV_AUTONOMY.NOTIFY,
            user_paused: (typeof _autonomyPaused==='function') && _autonomyPaused(),
            rule, runs_used: _schedRunsUsed(t, now),
          });
          mayRun = decision.decision === AMV_DECISION.ALLOW;
        }catch(e){ mayRun = false; }   /* a decision that cannot be made is a no */
        if(mayRun){
          /* Counted BEFORE the run, not after. "For the first run only" has to
             hold even when the run throws - otherwise a job that keeps failing
             keeps getting free automatic attempts for ever. */
          const day = _schedDayKey(now);
          if(t.autoDay !== day){ t.autoDay = day; t.autoToday = 0; }
          t.autoRuns = (Number(t.autoRuns) || 0) + 1;
          t.autoToday = (Number(t.autoToday) || 0) + 1;
          changed = true;
          await runAutonomous(t.goal,{silent:true});   // autonomous: runs and (backend) sends
        }
        else { await _recurMakeApproval(t); }          // ask-first: prepare a fresh draft to approve
      }catch(e){ _logErr('scheduledTask', e); }
    }
  }
  if(ranAny && typeof toast==='function') toast('A running job just ran','info',2500);
  if(changed) _saveSched(list);
}
/* Short, clean title for a job's generated draft. */
function _recurTitle(t){ const g=(t.goal||'Task').replace(/\s+/g,' ').trim(); return g.length>60?g.slice(0,60).trim()+'…':g; }
/* An "ask first" running job just came due: generate the finished content and
   drop it into "Needs your approval" so the user reviews a fresh draft each run.
   Nothing is sent until they approve. */
async function _recurMakeApproval(t){
  const emailMatch=(t.goal||'').match(/[\w.+-]+@[\w-]+\.[\w.-]+/);
  const to = emailMatch?emailMatch[0]:'';
  const sys=_AMVSYS+' Produce the finished result exactly as it should be sent, with flawless spelling, grammar, and punctuation. No placeholders. If it is an email, write only the body (no subject line).';
  let body='';
  try{ body=_noDash(await aiComplete((t.goal||'')+'\n\nProduce the finished, ready-to-send result now.', sys, {max_tokens:1500})); }catch(e){ body=''; }
  if(!body) return;
  const title=_recurTitle(t);
  const schedLabel = t.sched ? _schedSaid(t.sched) : _everySaid(t.freq);
  const ap=_cwApprovals();
  ap.unshift({
    id:'a'+Date.now(), icon: to?'📧':'📄',
    title,
    actionType: to?'send':'review',
    resultType: to?'email':'doc',
    destination: to||'', recipients: to?1:null,
    account:(S.user&&S.user.email)||'', autoApprove:false,
    /* THE SAME SHAPE THE SERVER WRITES.

       This builder and `_enqueueApproval` produce the same card, and they had
       drifted: this one carried the recipient and the job, that one carried
       the deadline and whether it can be undone. A card is only as honest as
       the poorer of the two paths that can create it, so both now carry all
       of it. A suite compares them, because two builders of one thing drift
       the moment somebody adds a field to whichever they happened to open. */
    expiresAt: Date.now() + 7*86400000,
    reversible: !to,
    readyAt:Date.now(), fromJob:t.id, jobTitle:title, jobSchedule:schedLabel,
    result: to?{type:'email',from:(S.user&&S.user.email)||'',to,subject:title,body}:{type:'doc',body}
  });
  _cwSaveApprovals(ap);
  if(S.tab==='crew'){ try{ renderCrewView(); }catch(e){} }
  if(typeof toast==='function') toast(T('A running job prepared a draft for your approval'),'info',4200);
}
/* ============================================================
   SCHEDULED AUTONOMOUS MANAGEMENT  (Phase 5)
   A real control surface for recurring work: cadence, next/last run,
   approval mode, and per-task pause/resume - plus switching a task
   between "require approval" and "auto-approve" without recreating it.
   All values are real (from the schedule record); nothing is invented.
   ============================================================ */
/* Refresh whichever surface the job list is showing: the manager modal if it's
   open, and the Crew page if that's the current tab. Never pops the modal open
   when it wasn't already. */
function _schedRefreshViews(){ if($('sm-bg')) openSchedManager(); if(S.tab==='crew'){ try{ renderCrewView(); }catch(e){} } }
/* THE SERVER'S COPY MOVES WITH THIS ONE.

   A job made in the browser is registered on the server too (see
   _scheduleAuto2 and the Crew box), and it is the server's copy that runs.
   Cancel, pause and "make autonomous" here used to change only this copy - so
   somebody cancelled a job, read "Job cancelled", and the server went on
   running it every morning. Each control now changes the server first and
   this copy only once the server has; if the server cannot be reached,
   nothing changes and they are told. A job the server no longer has is
   already gone, which is what cancel wanted. */
async function _schedServer(t, action, extra){
  if(!t || !t.autoId) return true;
  if(typeof _autoApi !== 'function') return false;
  try{ await _autoApi('/auto/update', Object.assign({ id: t.autoId, action }, extra || {})); return true; }
  catch(e){ return action === 'delete' && /not found/i.test(String((e && e.message) || '')); }
}
const _SCHED_OFFLINE = 'AMV\u2019s server could not be reached, so nothing was changed - the job still runs there. Try again in a moment.';
async function _schedTogglePause(id){
  const l=_loadSched(); const t=l.find(x=>x.id===id);
  if(t){
    if(!await _schedServer(t, t.paused ? 'resume' : 'pause')){ if(typeof toast==='function') toast(T(_SCHED_OFFLINE),'error',7000); _schedRefreshViews(); return; }
    t.paused=!t.paused; _saveSched(l); if(typeof toast==='function') toast(T(t.paused?'Job paused':'Job resumed'),'info');
  }
  _schedRefreshViews();
}
async function _schedToggleApproval(id){
  const l=_loadSched(); const t=l.find(x=>x.id===id);
  if(t){
    const to=(t.approval==='auto')?'require':'auto';
    if(!await _schedServer(t, 'edit', { approval: to })){ if(typeof toast==='function') toast(T(_SCHED_OFFLINE),'error',7000); _schedRefreshViews(); return; }
    t.approval=to; _saveSched(l); if(typeof toast==='function') toast(T(t.approval==='auto'?'AMV finishes it and gives you the result each time, without asking.':'AMV prepares it and waits for you in Needs your approval, each time.'),'info',4200); }
  _schedRefreshViews();
}
async function _schedCancel(id){
  const t=_loadSched().find(x=>x.id===id);
  if(t && !await _schedServer(t, 'delete')){ if(typeof toast==='function') toast(T(_SCHED_OFFLINE),'error',7000); _schedRefreshViews(); return; }
  _saveSched(_loadSched().filter(t=>t.id!==id)); if(typeof toast==='function') toast(T('Job cancelled'),'info');
  _schedRefreshViews();
}
try{ window._schedServer=_schedServer; }catch(e){}
window._schedTogglePause=_schedTogglePause; window._schedToggleApproval=_schedToggleApproval; window._schedCancel=_schedCancel;

/* Full editor for a scheduled task: change what it does, how often, when, and
   its approval mode. Saving recomputes the next run and persists the record
   (and the backend schedule when connected), so the edit is really in effect. */
function _schedEdit(id, drawn){
  const l=_loadSched(); const t=l.find(x=>x.id===id); if(!t){ if(typeof toast==='function') toast(T('That task is no longer scheduled'),'info'); return; }
  /* Where its work goes is a field the Crew file draws. Opened before that file is
     here, the form waits for it, or the place would be missing without a word. */
  if(t.autoId && !window._sendToField && !drawn){ _loadCrewView().then(()=>_schedEdit(id, true)); return; }
  const r=$('ovr'); if(!r) return;
  /* WHAT IS SAVED IS WHAT WAS THERE, UNLESS IT WAS CHANGED (Build 24 audit
     D32-D34): midnight stays midnight, the job's own minute and time zone are
     shown and kept, and an older "weekdays" job opens as Monday to Friday -
     it was opened as every day, and saving made it one. */
  const cad = t.sched ? t.sched.cad : ({daily:'daily',weekdays:'weekly',weekly:'weekly',weekly_mon:'weekly',hourly:'hourly'}[t.freq]||'daily');
  const hour = (t.sched&&t.sched.hour!=null)?t.sched.hour:8, minute = (t.sched&&+t.sched.minute)||0;
  let tz = (t.sched&&t.sched.tz)||_myTimeZone()||'UTC', zones = [];
  try{ zones = Intl.supportedValuesOf('timeZone'); }catch(e){}
  if(!zones.includes(tz)) zones = [tz].concat(zones);
  const days = (t.sched&&t.sched.days)?t.sched.days:(t.freq==='weekdays'?[1,2,3,4,5]:[1]);
  const dom = (t.sched&&t.sched.dom)||1;
  const appr = t.approval==='auto'?'auto':'require', cur=(((typeof _AUTOS!=='undefined'&&_AUTOS)||[]).find(x=>x&&x.id===t.autoId)||{}).sendTo||null;
  const hourOpts = Array.from({length:24},(_,h)=>`<option value="${h}"${h===hour?' selected':''}>${escH(new Date(2024,0,7,h).toLocaleTimeString(_pageLang(),{hour:'numeric',minute:'2-digit'}))}</option>`).join('');
  const dayChk = _DOWNAMES.map((d,i)=>`<label class="ape-day"><input type="checkbox" data-schday="${i}"${days.includes(i)?' checked':''}> ${escH(new Date(2024,0,7+i).toLocaleDateString(_pageLang(),{weekday:'short'}))}</label>`).join('');
  /* 29 to 31 run on a shorter month's last day, as the server runs them (D36). */
  const domOpts = Array.from({length:31},(_,i)=>`<option value="${i+1}"${(i+1)===dom?' selected':''}>${i>=28?escH(_tf('{0} (or the month\u2019s last day)', i+1)):i+1}</option>`).join('');
  r.innerHTML=`<div class="ov ape-ov" id="sce-bg"><div class="ape" role="dialog" aria-modal="true" aria-label="${escH(T('Edit this job'))}">
    <header class="ape-top">
      <button class="pvw-back ape-back" data-dact="apvClose" aria-label="${escH(T('Back'))}"><span class="flip" aria-hidden="true">←</span> <span>${escH(T('Back'))}</span></button>
      <div class="ape-top-t">${escH(T('Edit this job'))}</div>
    </header>
    <div class="ape-body">
      <label class="ape-f"><span>${escH(T('What AMV should do'))}</span><textarea id="sce-goal" rows="4">${escH(t.goal||'')}</textarea></label>
      <label class="ape-f"><span>${escH(T('How often'))}</span><select id="sce-cad">
        ${['daily','weekly','monthly','hourly'].map(c=>`<option value="${c}"${cad===c?' selected':''}>${escH(_everySaid(c))}</option>`).join('')}
      </select></label>
      <div class="ape-f" id="sce-hour-f"><span>${escH(T('Time'))}</span><div class="ape-time"><select id="sce-hour" aria-label="${escH(T('Hour'))}">${hourOpts}</select><select id="sce-min" aria-label="${escH(T('Minute'))}">${Array.from({length:60},(_,m)=>m).filter(m=>m%5===0||m===minute).map(m=>`<option value="${m}"${m===minute?' selected':''}>:${String(m).padStart(2,'0')}</option>`).join('')}</select></div></div>
      <label class="ape-f" id="sce-tz-f"><span>${escH(T('Time zone'))}</span><select id="sce-tz">${zones.map(z=>`<option${z===tz?' selected':''}>${escH(z)}</option>`).join('')}</select></label>
      <div class="ape-f" id="sce-days-f"><span>${escH(T('Days'))}</span><div class="ape-days">${dayChk}</div></div>
      <label class="ape-f" id="sce-dom-f"><span>${escH(T('Day of month'))}</span><select id="sce-dom">${domOpts}</select></label>
      <p class="ape-next" id="sce-next" role="status"></p>
      <label class="ape-f"><span>${escH(T('What to do with the result'))}</span><select id="sce-appr">
        <option value="require"${appr==='require'?' selected':''}>${escH(T('Wait for my approval'))}</option>
        <option value="auto"${appr==='auto'?' selected':''}>${escH(T('Give it to me without asking'))}</option>
      </select></label>
      ${/* Where it goes once approved (26a-send-as-you.js), kept by the server's copy. */ ''}${t.autoId&&window._sendToField?window._sendToField(cur,T('To me')):''}
    </div>
    <footer class="ape-foot">
      <button class="btn ape-del" data-dact="_schedEditDelete" data-darg="${escH(t.id)}">${escH(T('Delete'))}</button>
      <div class="ape-foot-r">
        <button class="btn pvw-approve ape-save" data-dact="_schedEditSave" data-darg="${escH(t.id)}">${escH(T('Save'))}</button>
      </div>
    </footer>
  </div></div>`;
  onBackdrop($('sce-bg'),apvClose);
  if($('sto-by')) window._sendToWire(r);
  const sync=()=>{ const c=$('sce-cad').value; const hf=$('sce-hour-f'),df=$('sce-days-f'),mf=$('sce-dom-f'),zf=$('sce-tz-f'); if(hf)hf.style.display=(c==='hourly')?'none':'flex'; if(zf)zf.style.display=(c==='hourly')?'none':'flex'; if(df)df.style.display=(c==='weekly')?'block':'none'; if(mf)mf.style.display=(c==='monthly')?'flex':'none';
    /* The next run, in the job's own zone, before anything is saved. */
    const s=_schedEditRead(t), n=$('sce-next'); if(n) n.textContent = s ? _tf('Next run: {0} ({1})', new Date(_schedNext(s, Date.now())).toLocaleString(_pageLang(),{timeZone:s.tz,weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}), s.tz) : ''; };
  r.querySelectorAll('select,input').forEach(x=>on(x,'change',sync)); sync();
  setTimeout(()=>{ try{ $('sce-goal').focus(); }catch(e){} },30);
}
/* The calendar as the form shows it: an hour 0-23 and a minute 0-59 read
   as numbers (0 is midnight, not "missing"), the zone chosen, and what the
   job already had wherever the form has no field for it. */
function _schedEditRead(t){
  const cad=($('sce-cad')||{}).value||'daily'; if(cad==='hourly') return null;
  const n=(id, lo, hi, dflt)=>{ const v=parseInt(($(id)||{}).value,10); return Number.isInteger(v)&&v>=lo&&v<=hi ? v : dflt; };
  const was=t.sched||{}, s={ cad, hour:n('sce-hour',0,23,was.hour!=null?was.hour:8), minute:n('sce-min',0,59,+was.minute||0), tz:($('sce-tz')||{}).value||was.tz||_myTimeZone() };
  if(cad==='weekly'){ s.days=[...document.querySelectorAll('[data-schday]:checked')].map(x=>+x.dataset.schday); if(!s.days.length) s.days=[1]; }
  if(cad==='monthly') s.dom=n('sce-dom',1,31,was.dom||1);
  return s;
}
function _schedEditSave(id){
  const l=_loadSched(); const t=l.find(x=>x.id===id); if(!t){ apvClose(); return; }
  const to=window._sendToRead?window._sendToRead():undefined;
  const goal=$('sce-goal'); if(goal) t.goal=goal.value.trim()||t.goal;
  const cad=($('sce-cad')||{}).value||'daily';
  t.approval=($('sce-appr')||{}).value==='auto'?'auto':'require';
  if(cad==='hourly'){ delete t.sched; t.freq='hourly'; t.next=_freqNext('hourly',Date.now()); }
  else{ const s=_schedEditRead(t); t.sched=s; delete t.freq; t.next=_schedNext(s,Date.now()); }
  _saveSched(l);
  apvClose();
  /* The server keeps its own copy and runs from it. This edit was sent and
     forgotten, and "Schedule updated" went out regardless - so somebody who
     moved a daily job to weekly, or changed the hour it runs, was told it had
     changed while the server carried on with the old one. */
  (async()=>{
    let res = { ok:false, code:'needs_service' };
    if(window.AMV_API && AMV_API.live && typeof AMV_API._fetch==='function'){
      /* A job only exists on the server if it was registered there, and the id
         it was given is the only way to name it. Without one there is nothing
         to edit remotely, and saying "updated" would be a claim about a job the
         server has never heard of. */
      if(!t.autoId){ res = { ok:false, code:'local_only' }; }
      else{
        try{
          const r = await AMV_API._fetch('/auto/update',{method:'POST',
            /* The calendar too. Sending the rhythm alone made the server drop
               the time it had ("a new cadence with no new time drops the old
               calendar"), so "every day at 6" ran a day from whenever it was
               saved. */
            body:JSON.stringify({ id:t.autoId, action:'edit', detail:t.goal,
              repeat:(typeof _mcRepeatFor==='function'?_mcRepeatFor(t):'daily'),
              sched:(t.sched ? Object.assign({ minute:0 }, t.sched) : null),
              tz:(t.sched&&t.sched.tz)||(typeof _myTimeZone==='function'?_myTimeZone():''),
              approval:t.approval, sendTo:to })});
          const d = await r.json().catch(()=>({}));
          res = (!r.ok || d.error) ? { ok:false, code:'failed', error:_refusalText(d) } : { ok:true };
          if(res.ok && typeof _autoRefresh==='function') _autoRefresh();
        }catch(e){ res = { ok:false, code:'failed', error:(e&&e.message)||'' }; }
      }
    }
    if(typeof toast!=='function') return;
    if(res.ok){ toast(T('Schedule updated'),'success'); return; }
    if(res.code==='needs_service'){ toast(T('Updated on this device. It applies to background runs once AMV is connected to a backend.'),'info',6000); return; }
    if(res.code==='local_only'){ toast(T('Updated. This job only ever ran while AMV is open, so there is nothing on the server to change.'),'info',6000); return; }
    toast(T('Updated here, but the server was NOT told, so it is still running on the old schedule. Try again.')+_whySaid(res.error),'error',7000);
  })();
  if(S.tab==='crew'){ try{ renderCrewView(); }catch(e){} }
}
async function _schedEditDelete(id){ if(!await showConfirmAsync(T('Delete this scheduled task?')+'\n\n'+T('It stops running from now on. Anything it has already produced is kept.'))) return; apvClose(); _schedCancel(id); }
window._schedEdit=_schedEdit; window._schedEditSave=_schedEditSave; window._schedEditDelete=_schedEditDelete;

function _smRow(t){
  const cadence = t.sched ? _schedSaid(t.sched) : _everySaid(t.freq);
  let nextTxt='';
  try{ nextTxt = t.paused ? T('Paused') : new Date(t.next).toLocaleString(_pageLang(), {weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}); }catch(e){ nextTxt = t.paused?T('Paused'):''; }
  const lastTxt = t.lastRun ? new Date(t.lastRun).toLocaleString(_pageLang(), {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}) : T('Not run yet');
  if(t.blocked && !t.paused) nextTxt = T('Waiting - AMV is not connected, so this has not run. It runs once it is.');
  const auto = t.approval==='auto';
  const mode = t.paused
    ? '<span class="mc-sched-mode paused">'+escH(T('Paused'))+'</span>'
    : '<span class="mc-sched-mode '+(auto?'auto':'req')+'">'+escH(T(auto?'Autonomous - results are delivered for you':'Ask first - each result waits for your approval'))+'</span>';
  return `<div class="smr${t.paused?' paused':''}">
    <div class="smr-top"><div class="smr-goal">${escH(t.goal||T('Running job'))}</div>${mode}</div>
    <div class="smr-meta">
      <span><b>${escH(T('How often'))}</b> ${escH(cadence)}</span>
      <span><b>${escH(T('Next run'))}</b> ${escH(nextTxt)}</span>
      <span><b>${escH(T('Last run'))}</b> ${escH(lastTxt)}</span>
      ${t.localOnly?'<span class="smr-local">'+escH(T('Runs while AMV is open'))+'</span>':''}
    </div>
    <div class="smr-act">
      <button class="btn mc-mini ghost" data-dact="_schedEdit" data-darg="${escH(t.id)}">${escH(T('Edit'))}</button>
      <button class="btn mc-mini ghost" data-dact="_schedTogglePause" data-darg="${escH(t.id)}">${escH(T(t.paused?'Resume':'Pause'))}</button>
      <button class="btn mc-mini ${auto?'ghost':'bp'}" data-dact="_schedToggleApproval" data-darg="${escH(t.id)}">${escH(T(auto?'Make me approve first':'Make autonomous'))}</button>
      <button class="btn mc-mini ghost smr-cancel" data-dact="_schedCancel" data-darg="${escH(t.id)}">${escH(T('Remove'))}</button>
    </div>
  </div>`;
}

/* Scheduled work manager */
function openSchedManager(){
  const r=$('ovr'); if(!r) return;
  const list=_loadSched();
  const anyPaused = (typeof _autonomyPaused==='function') && _autonomyPaused();
  const rows = list.length ? list.map(_smRow).join('') : '<div class="lab-placeholder">'+escH(T('No running jobs yet. Tell Crew what to do and how often.'))+'</div>';
  r.innerHTML=`<div class="ov tp-ov" id="sm-bg"><div class="tp-modal">
    <div class="tp-head"><div><h2 class="tp-title">${escH(T('Running jobs'))}</h2></div><button class="tp-x" id="sm-close" aria-label="${escH(T('Close'))}">\u2715</button></div>
    <div class="tp-body">
      <p class="trip-sub">${escH(T('Work AMV does again and again for you. Each job either gives you the result by itself, or waits in Needs your approval first. You can pause, change or remove one at any time.'))}</p>
      ${anyPaused?'<div class="mc-paused-banner" style="margin-bottom:14px"><b>'+escH(T('Autonomous work is paused.'))+'</b> '+escH(T('Scheduled and standing jobs won\u2019t run until you resume. Anything already waiting still needs your approval.'))+'</div>':''}
      <div class="sched-list">${rows}</div>
    </div>
  </div></div>`;
  on($('sm-close'),'click',()=>{ const x=$('ovr'); if(x) x.innerHTML=''; });
  onBackdrop($('sm-bg'),()=>{ const x=$('ovr'); if(x) x.innerHTML=''; });
  setTimeout(()=>{ try{ $('sm-close').focus(); }catch(e){} },30);
}
window.openSchedManager=openSchedManager;
window.openCowork=openCowork; window.runAutonomous=runAutonomous;


setTimeout(function(){ try{ if(typeof _runDueAuto==="function") _runDueAuto(); }catch(e){} }, 3500);
// Localize any prices on the landing page for logged-out visitors, too.
setTimeout(function(){ try{ if(typeof _localizePrices==="function") _localizePrices(document); }catch(e){} }, 400);

let _SCHED={cad:'once', days:[1], dom:1, hour:9};
function _hourLabel(h, m){ return ((h%12)||12)+':'+String(m||0).padStart(2,'0')+' '+(h<12?'AM':'PM'); }
const _DOWNAMES=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
function _schedHuman(){
  const t='at '+_hourLabel(_SCHED.hour);
  if(_SCHED.cad==='later'){ const at=_laterAt(_SCHED); return at ? new Date(at).toLocaleDateString(_loc(), { weekday:'long', month:'short', day:'numeric' })+' '+t : '(pick a day)'; }
  if(_SCHED.cad==='daily') return 'Every day '+t;
  if(_SCHED.cad==='weekly'){ const ds=_SCHED.days.slice().sort().map(d=>_DOWNAMES[d]); return (ds.length?ds.join(', '):'(pick days)')+' '+t; }
  if(_SCHED.cad==='monthly') return 'Day '+_SCHED.dom+' of each month '+t;
  return '';
}
/* ONE CALENDAR FOR THE PREVIEW AND THE RUN (Build 24 audit D36, D37). The
   next run was worked out here in this device's zone, and the 31st after
   January became 3 March while the server ran it on 28 February. These
   three are the Worker's own (13-schedules-and-approvals.js), the same text,
   held so by a suite: the job's zone, its minute, short months, clock gaps. */
/* The calendar in a zone at an instant: date, time and weekday. */
function _zoneParts(tz, ms){
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric',
    day: 'numeric', hour: 'numeric', minute: 'numeric', weekday: 'short' });
  const p = {}; for(const x of f.formatToParts(new Date(ms))) p[x.type] = x.value;
  return { y: +p.year, mo: +p.month, d: +p.day, h: (+p.hour) % 24, mi: +p.minute,
           wd: { Sun:0, Mon:1, Tue:2, Wed:3, Thu:4, Fri:5, Sat:6 }[p.weekday] };
}
/* The instant the clock in `tz` reads that date and time (Build 24 audit
   D37). The zone's offset is read a day before and a day after, giving two
   candidates. One that the clock really shows is the answer - in an hour
   that repeats in autumn, the first of the two, so it runs once. When
   neither exists (the hour skipped in spring) it is the later one: read
   with the offset from before the gap, so moved forward by the gap's length
   (the iCalendar rule, RFC 5545) - never before it. 02:00 in Madrid on 29
   March 2026 runs at 03:00, where the old correction had settled on 01:00. */
function _zoneInstant(tz, y, mo, d, h, mi){
  const want = Date.UTC(y, mo - 1, d, h, mi);
  const wall = (t) => { const p = _zoneParts(tz, t); return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi); };
  const a = want - (wall(want - 864e5) - (want - 864e5)), b = want - (wall(want + 864e5) - (want + 864e5));
  const real = [a, b].filter(t => wall(t) === want);
  return real.length ? Math.min.apply(null, real) : Math.max(a, b);
}
/* The first time after `afterMs` that the schedule is due. Walks the
   person's calendar a day at a time - bounded, so a schedule that somehow
   never matches still returns something. */
function _schedNextAt(sc, afterMs){
  const tz = sc.tz || 'UTC';
  const base = _zoneParts(tz, afterMs);
  for(let i = 0; i <= 62; i++){
    const day = new Date(Date.UTC(base.y, base.mo - 1, base.d + i));
    const y = day.getUTCFullYear(), mo = day.getUTCMonth() + 1, d = day.getUTCDate(), wd = day.getUTCDay();
    if(sc.cad === 'weekly' && sc.days.indexOf(wd) < 0) continue;
    /* "The 31st" in a thirty-day month is its last day, not a skipped month. */
    if(sc.cad === 'monthly' && d !== Math.min(sc.dom, new Date(Date.UTC(y, mo, 0)).getUTCDate())) continue;
    const t = _zoneInstant(tz, y, mo, d, sc.hour, sc.minute || 0);
    if(t > afterMs) return t;
  }
  return afterMs + 864e5;
}
function _schedNext(s, from){
  let tz = (s && s.tz) || ''; try{ tz = tz || _myTimeZone() || 'UTC'; new Intl.DateTimeFormat('en-US', { timeZone: tz }); }catch(e){ tz = 'UTC'; }
  return _schedNextAt(Object.assign({ days: [1], minute: 0, dom: 1 }, s, { tz }), from || Date.now());
}


function _scheduleAuto2(goal, s, appr){
  appr=appr||{};
  const list=_loadSched();
  const id='a'+Date.now();
  list.push({id, goal, sched:s, next:_schedNext(s, Date.now()), created:Date.now(), lastRun:null, approval:appr.approval||'require', scope:appr.scope||null});
  _saveSched(list);
  /* AND ON THE SERVER, SO IT RUNS WITH THIS CLOSED.

     This path saved the job in the browser and nowhere else, so an automation
     made here ran only while AMV was open - on a deployment whose server runs
     scheduled work all night. It is registered where the cron runs it, with
     the time and zone, exactly as the Crew box does; once the server has it,
     this copy is only the row (the local runner skips anything with autoId).
     If the server refuses - a plan without scheduling, or no server at all -
     the copy here is what runs, and the log says which. */
  if(typeof _mcScheduleServer==='function'){
    const cal = /^(daily|weekly|monthly)$/.test(String(s && s.cad)) ? s : null;
    _mcScheduleServer({ goal, sched: cal, freq: (s && s.cad) || 'daily', approval: appr.approval || 'require' })
      .then(res => {
        if(res && res.id){ const l=_loadSched(); const me=l.find(x=>x.id===id); if(me){ me.autoId=res.id; _saveSched(l); } }
        try{ if(typeof _autoLog==='function') _autoLog('<div class="auto-ev plan"><b>'+(res && res.ok ? 'Runs on AMV\u2019s servers' : 'Runs while AMV is open')+'</b><div>'
          + (res && res.ok ? 'It runs at its time with this window closed and your computer off.'
                           : (typeof _mcWhereItRuns==='function' ? escH(_mcWhereItRuns(res)) : 'The server did not take it, so it runs from here while AMV is open.'))
          + '</div></div>'); }catch(e){}
      })
      .catch(()=>{});
  }
  const modeTxt=(appr.approval==='auto')?' · Auto-approve':'';
  if(typeof toast==='function') toast('Scheduled - '+_schedHumanOf(s)+modeTxt,'success');
  /* Returned so the run that starts immediately afterwards can be TAGGED with
     the job it belongs to. Without that link a finished run looks exactly like
     a finished job, which is how a daily 9am check ended up filed under
     "Completed" while it was still running every morning. */
  return id;
}
function _schedHumanOf(s){
  const t='at '+_hourLabel(s.hour, s.minute);
  if(s.cad==='daily') return 'Every day '+t;
  if(s.cad==='weekly'){
    const ds=(s.days||[]).slice().sort((a,b)=>a-b);
    if(ds.join()==='1,2,3,4,5') return 'Every weekday '+t;
    if(ds.join()==='0,6') return 'Every weekend day '+t;
    return 'Every '+ds.map(d=>_DOWNAMES[d]).join(', ')+' '+t;
  }
  if(s.cad==='monthly') return 'Day '+s.dom+' of each month '+t;
  return s.cad;
}
try{ window._schedHumanOf=_schedHumanOf; }catch(e){}
/* THE SAME, FOR A PERSON TO READ (Dec 22): in the page's language, with the
   weekdays and the clock the browser gives for it. `_schedHumanOf` stays for the
   engine, which reads English. '' for no schedule. */
function _schedSaid(s){
  if(!s || !s.cad) return '';
  const L=_pageLang(), at=new Date(2024,0,7,+s.hour||0,+s.minute||0).toLocaleTimeString(L,{hour:'numeric',minute:'2-digit'});
  if(s.cad==='daily') return _tf('Every day at {0}', at);
  if(s.cad==='monthly') return _tf('Day {0} of each month at {1}', s.dom||1, at);
  const ds=[...new Set(s.days||[])].sort((a,b)=>a-b);
  if(ds.join()==='1,2,3,4,5') return _tf('Every weekday at {0}', at);
  if(ds.join()==='0,6') return _tf('Every weekend day at {0}', at);
  /* One day has a sentence of its own: "every" changes with the day's gender in
     Russian, and Tamil joins the two into one word. */
  if(ds.length===1 && _EVERY_DAY_AT[ds[0]]) return _tf(_EVERY_DAY_AT[ds[0]], at);
  return ds.length ? _tf('Every {0} at {1}', _daysSaid(ds, 'long'), at) : T('Every week');
}
const _EVERY_DAY_AT=['Every Sunday at {0}','Every Monday at {0}','Every Tuesday at {0}','Every Wednesday at {0}','Every Thursday at {0}','Every Friday at {0}','Every Saturday at {0}'];
/* Weekdays by name in the page's language, in the order given: "Monday and
   Friday". 7 January 2024 was a Sunday. */
function _daysSaid(ds, width){
  const L=_pageLang(), names=(ds||[]).map(d=>new Date(2024,0,7+(+d)).toLocaleDateString(L,{weekday:width||'long'}));
  try{ return new Intl.ListFormat(L,{type:'conjunction',style:width==='short'?'narrow':'long'}).format(names); }catch(e){ return names.join(', '); }
}
/* How often, when there is no time of day. */
function _everySaid(r){ r=String(r||''); return T({once:'Runs once','10min':'Every 10 minutes','30min':'Every 30 minutes',hourly:'Every hour',daily:'Every day',weekly:'Every week',monthly:'Every month',weekdays:'Every weekday',weekly_mon:'Every Monday morning'}[r]||'On a schedule'); }


function openCoworkWith(goal){ openCowork(); setTimeout(()=>{ const g=$('cw-goal'); if(g){ g.value=goal; g.focus(); } const wk=document.querySelector('[data-cad="weekly"]'); }, 60); }
window.openCoworkWith=openCoworkWith;