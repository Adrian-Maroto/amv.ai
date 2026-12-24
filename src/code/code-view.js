/* ═════════════════════════════════════════════════
   THE CODE WORKSPACE SCREEN - published as code-view.js (see build.mjs) and
   fetched the first time the workspace is drawn, or when the browser is idle.

   Moved out of the page, unchanged, by following what the rest of the app
   calls (audit #40): everything here is reached only from the workspace
   itself. What other parts of the app call stays in
   src/app/11b-code-workspace.js, beside a stand-in renderCodeView that this
   file's real one replaces when it loads. A classic script, like the page.
   ═════════════════════════════════════════════════ */
/* A starting point is a card, the same .dsn-tile Design's are (Nov 23: the
   owner found the pills too small to read and hit). The prompt it fills is
   unchanged; the card adds a line saying what it makes. */
function _devChip(prompt,label,ic,desc){
  return '<button class="dsn-tile dev-start" type="button" data-dq="'+escH(prompt)+'">'
    + '<span class="dsn-tile-ic" aria-hidden="true">'+_lineIcon(ic)+'</span> '
    + '<span class="dsn-tile-body"><span class="dsn-tile-t">'+escH(label)+'</span> <span class="dsn-tile-d">'+escH(desc)+'</span></span>'
    + '</button>';
}

function renderCodeView(){
  const vc=$('vc'); if(!vc) return;
  /* `atHome` is what makes "All builds" mean anything. Without it the only
     states were "no work" and "the work", so the way out of a project was to
     start a new one - which does not open the old one, it replaces it. Studio
     has had this since it was built; Dev is catching up. */
  const blank = _devIsHome();
  vc.innerHTML = `<div class="dev-shell${blank?' dev-blank':''}" id="dev-shell">
    <div class="dev-chat-pane">
      ${_buildEntryHeadHTML('dev','What should we code?')}
      ${/* Always rendered, hidden by the class. `_devRenderLog()` drops
            `dev-blank` when the first reply lands, so a button gated on the
            render-time value was absent for the whole session that followed. */ ''}
      ${_buildBarHTML('code', true, blank)}

      <div id="dev-hero" class="dev-hero">
        <div class="dsn-starts dev-starts" id="dev-hero-chips">
          ${_devChip('A landing page for a coffee brand - hero, pricing, and a signup form','Landing page','monitor','Hero, pricing and a signup form')}
          ${_devChip('A to-do app with add, complete, delete, and saved state','To-do app','check','Add, complete and delete, saved as you go')}
          ${_devChip('A snake game I can play with the arrow keys','Snake game','game','Play it with the arrow keys')}
          ${_devChip('A dashboard with a revenue chart and summary cards','Dashboard','chart','A revenue chart and summary cards')}
        </div>
        <div class="dev-hero-upload">
          <button class="dev-upload-btn" id="dev-hero-add">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
            Upload files, a folder or a .zip
          </button>
          <span class="dev-hero-or">to work on code you already have</span>
        </div>
        ${_ownedMarketHTML('dev')}
      </div>

      <div id="dev-log" class="dev-log" data-no-i18n></div>

      <div id="dev-proj"></div>
      <div id="ctx-dev"></div>
      <div class="dev-input dev-input-v2">
        <select id="dev-lang" class="lab-sel" style="display:none"><option value="js">JavaScript</option><option value="python">Python</option></select>
        <div class="dvq" id="dev-queue" hidden></div>
        <div class="bx-files" data-bxf="dev" hidden></div>
        <textarea id="dev-msg" rows="1" placeholder="Describe what to build\u2026"></textarea>
        <div class="dvp" id="dev-paste-offer" hidden></div>
        ${_devComposerBarHTML()}
        <input type="file" id="dev-files" multiple style="display:none">
        <input type="file" id="dev-folderinput" webkitdirectory directory multiple style="display:none">
      </div>
    </div>

    <div class="dev-split" id="dev-split" role="separator" tabindex="0"
         aria-orientation="vertical" aria-label="Resize the preview"
         title="Drag to resize \u00b7 double-click to reset"></div>

    <div class="dev-preview">
      ${/* Dec 11 (owner): while working, the result offers Preview, Code,
            Download and GitHub, and nothing else. */ ''}
      ${_resultBarHTML({ id:'dev-rb', statusId:'dev-prev-s',
        tabs:[{id:'dev-tab-prev',key:'preview',label:'Preview'},
              {id:'dev-tab-code',key:'code',label:'Code'}],
        actions: `<button class="dev-openext" id="dev-download-proj" title="${escH(T('Download the project: a .zip copy for your computer. Nothing is published.'))}" aria-label="Download the project"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg></button>
          <button class="dev-openext" id="dev-github" title="Push this project to GitHub" aria-label="Push this project to GitHub"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.56-1.11-4.56-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.5 9.5 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2z"/></svg></button>` })}
      <div id="dev-prev-body" class="dev-prev-body"><div class="lab-placeholder">Your live result appears here.</div></div>
      <div id="dev-code-body" class="dev-code-body" style="display:none"><div class="dev-code-layout"><div class="dev-tree" id="dev-tree"></div><div class="dev-code-main" id="dev-code-main"><div class="lab-placeholder">The code appears here as AMV writes it.</div></div></div></div>
    </div>
  </div>`;
  // hero chips fill the composer
  vc.querySelectorAll('#dev-hero-chips [data-dq]').forEach(c=>on(c,'click',()=>{
    const t=$('dev-msg'); if(t){ t.value=c.dataset.dq; t.focus(); t.style.height='auto'; t.style.height=Math.min(t.scrollHeight,140)+'px'; }
  }));
  _devRenderQueue();
  _devRenderLog();
  _devRenderProject();
  const ta=$('dev-msg');
  on(ta,'input',()=>{ ta.style.height='auto'; ta.style.height=Math.min(ta.scrollHeight,140)+'px';
    /* The offer goes away as soon as what it describes does. */
    if(!_looksLikeCode(ta.value)){ const h=$('dev-paste-offer'); if(h && !h.hidden){ h.innerHTML=''; h.hidden=true; } }
  });
  /* Read AFTER the paste has landed, so this sees the text rather than the
     clipboard - which is also the only way it works for drag-and-drop and
     for a middle-click paste. */
  on(ta,'paste',()=>{ setTimeout(()=>_devOfferPaste(ta.value), 0); });
  on(ta,'keydown',e=>{ if(e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); _devSend(); } });
  on($('dev-send'),'click',_devSend);
  /* Settings folds the three choices (changes, engine, effort) into one
     control: three dropdowns in a row read as a form before anything is typed. */
  on($('dev-opts'),'click',function(){
    const bar=this.closest('.dvi-bar'); if(!bar) return;
    const open=bar.classList.toggle('opts-open');
    this.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  /* Whichever turn is running. The agent's stop lands between steps; the
     in-browser one lands between continuations. Both say so on the busy line
     rather than appearing to do nothing until the current piece of work is
     over, because a Stop with no acknowledgement gets pressed again. */
  on($('dev-stop'),'click',()=>{
    _DEV.stop=true;
    /* And the round in the air: named to the server, then cut (_aiStopLink). */
    try{ if(_DEV.ctrl) _DEV.ctrl.abort(); }catch(e){}
    try{ if(typeof _AGENT!=='undefined' && _AGENT && _AGENT.running) _agentStop(); }catch(e){}
    try{ _devBusy(true,'Stopping'); }catch(e){}
    try{ _devRenderQueue(); }catch(e){}
  });
  /* The two composer decisions that are not the message itself. Both persist,
     because somebody who has said "just apply it" once should not have to say
     it again every time they open Build. */
  on($('dev-apply-mode'),'change',function(){
    const m=_devSetApplyMode(this.value);
    toast(m==='auto' ? 'Changes will be applied as soon as they are ready.'
                     : 'You will be asked before any change is applied.','info',3000);
  });
  on($('dev-effort'),'change',function(){ _devSetEffort(this.value); });
  on($('dev-lang'),'change',()=>{ _DEV.lang=$('dev-lang').value; });
  $('dev-lang').value=_DEV.lang;
  // section model picker + live usage note
  const devUsage=()=>{ const n=$('dev-usage-note'); if(n){ n.textContent=''; } };
  devUsage();
  on($('dev-model'),'change',function(){ _setSectionModel('code', this.value); devUsage(); toast('Code model set to '+MODELS[this.value].label,'info',2500); });
  // Code/Preview toggle (Terminal removed - Dev is a build-and-preview surface)
  /* Selection state and aria live in _wireResultTabs now, so this only does the
     part that is Dev's: which body is on screen. */
  const showPV=(pv)=>{ const pb=$('dev-prev-body'),cb=$('dev-code-body');
    if(cb) cb.style.display = pv==='code' ? 'block' : 'none';
    if(pb) pb.style.display = pv==='code' ? 'none' : 'flex';
    /* Switching TO the preview is somebody asking to see it, which is the
       moment it has to be there - not the moment a run happens to end.

       AND THE SAME IS TRUE OF THE CODE, which it was not. Only a build turn
       ever filled the code pane, so arriving at Code with a project already
       loaded - from an upload, from a restored session, from a paste - gave
       you "The code appears here as AMV writes it" above a project full of
       files. The file is right there; the pane just never asked for it. */
    if(pv==='code'){ try{ _devRenderTree(); _devShowActive(); }catch(e){} }
    else { try{ _devPaintPreview(); }catch(e){} } };
  _wireResultTabs('dev-rb', showPV);
  /* And on arrival, so re-opening Build with a project already in it shows the
     project rather than an empty promise - on both panes, for the same
     reason. */
  try{ _devPaintPreview(); }catch(e){}
  try{ if(_devProjectFiles().length){ _devRenderTree(); _devShowActive(); } }catch(e){}
  /* Open in a new tab and Refresh were removed with the rest on Dec 11. */
  _wireSplit('dev-split', 'dev-shell');
  /* The chat keeps a readable width beside the panel (queue item 7) until
     the person sets the split themselves - then theirs wins, however big
     they want the preview (a split they set is saved, so it holds later). */
  { const sh0 = $('dev-shell'), dv = $('dev-split'); const own = () => sh0 && sh0.classList.add('dev-split-own');
    try{ if(loadStr('amv_dev_split')) own(); }catch(e){}
    if(dv){ dv.addEventListener('pointerdown', own); dv.addEventListener('keydown', own); } }
  /* Back to the page that lists the builds. The work is already saved and stays
     listed, so this is a navigation rather than a discard - which is the
     difference between it and the new-build control beside it. */
  /* LEAVE, NOT JUST SAVE. This called `_sessFlush`, which writes the work to
     Recents and LEAVES IT BOUND as the active session, and it never cleared the
     working state. So the next thing you built carried the last conversation
     with it: "go back then go to build again and make another - it should not
     be part of the same chat". It was, and it also wrote itself over the
     session you had just left.

     `_sessLeave` is the primitive that already meant this - flush, then unbind -
     and the state is reset behind it so the next build starts empty. Nothing is
     lost: the flush happens first, the session is listed, and opening it from
     Recents restores it exactly. */
  on($('bld-home'),'click',()=>{
    try{ _sessLeave('dev'); }catch(e){}
    try{ _resetToolState('dev'); }catch(e){}
    _DEV.atHome=true;
    _wsLibrary('script');
  });
  on($('dev-download-proj'),'click',()=>_devDownloadProject());
  on($('dev-deploy'),'click',()=>_devDeploy());
  on($('dev-github'),'click',()=>_devPushToGitHub());
  /* New is a new session: the one open is saved to Recents first, then the
     workspace starts empty on the new-session screen (owner, Dec 10). */
  on($('dev-new'),'click',()=>{ _wsNew('script'); });
  // ---- Add code: single dropdown → files / folder / connect ----
  const connectFolderFlow=async()=>{
    if(!AMVWorkspace.supported()||!window.isSecureContext){ toast('Saving back to a folder needs Chrome or Edge on the live (https) site. Use Files or Folder instead - works everywhere.','info',6000); return; }
    try{
      await AMVWorkspace.connectFolder();
      _DEV.usingWorkspace=true; _DEV.project={}; _DEV.activePath='';
      /* The second door onto the same folder. A Dev project is sent to the
         engine on every build, so pulling every file in here would post the
         credentials the workspace itself holds back - the guard has to be on
         what leaves, not on one route to it. AMVWorkspace.sends is that test. */
      const held=[];
      AMVWorkspace.files.forEach(f=>{
        if(!f.isText||f.text==null) return;
        if(!AMVWorkspace.sends(f)){ held.push(f.path); return; }
        _devSetFile(f.path, f.text);
      });
      _DEV.activePath=_devEntryFile(); _devRenderTree(); _devShowActive(); const sv=$('dev-save'); if(sv) sv.style.display='';
      _devPushSys('Project connected - '+_devProjectFiles().length+' files. I can edit any of them and save straight back.'
        +(held.length?(' '+held.length+' file'+(held.length>1?'s were':' was')+' left out because '+(held.length>1?'they look':'it looks')+' like credentials: '+held.join(', ')+'.'):'')); _devRenderLog();
      toast(held.length
        ? ('Connected - '+_devProjectFiles().length+' files. '+held.length+' left out as credentials.')
        : ('Connected - '+_devProjectFiles().length+' files'),'success',held.length?6000:4000);
    }catch(e){ if(e.message==='cancelled') return; toast('Couldn’t open that folder. Try Files or Folder instead.','error',5000); }
  };
  /* A .zip IS OPENED HERE, ON THE DEVICE (owner, Dec 10: "I can't upload my
     zip"). It was refused as "not text". Its text files now join the project
     with their folder paths, through the same reader that opens Office files
     (_zipOpen, 05b-file-reader.js); folders that are installed rather than
     written are left out and said, and so is anything over the project's
     size. Paths that climb out of the archive are never written. */
  /* The upload report is sentences with blanks, each translated (owner rule:
     every sentence on the screen in all 17 languages). */
  const tf=(s,...v)=>v.reduce((a,x,i)=>a.split('{'+i+'}').join(x),T(s));
  const pl=(n,one,many,...v)=>n===1?tf(one,'1',...v):tf(many,Number(n).toLocaleString(_loc()),...v);
  const ZIP_SKIP=/(^|\/)(node_modules|\.git|__MACOSX|\.next|\.venv|venv|__pycache__)\//;
  const unzip=async(file, said)=>{
    let z;
    try{ z=_zipOpen(await file.arrayBuffer()); }
    catch(e){ said.push(tf(e&&e.code==='locked'?'{0} (it is password-protected)':e&&e.code==='too_big'?'{0} (it is too large to open)':'{0} (it could not be opened)', file.name)); return []; }
    const out=[]; let vendored=0;
    for(const e of z.list){
      const n=e.name;
      if(!n || n.endsWith('/') || /(^|\/)\.DS_Store$/.test(n)) continue;
      if(ZIP_SKIP.test(n)){ vendored++; continue; }
      if(n.split('/').some(seg=>seg==='..') || /^[a-z]:/i.test(n)) continue;
      out.push({ name:n.split('/').pop(), webkitRelativePath:n, size:e.usize, type:'',
                 text:async()=>new TextDecoder().decode(await _zipEntry(z, e)),
                 arrayBuffer:async()=>(await _zipEntry(z, e)).slice().buffer });
    }
    if(vendored) said.push(pl(vendored,'1 file in folders that are installed rather than written (node_modules, .git)','{0} files in folders that are installed rather than written (node_modules, .git)'));
    return out;
  };
  /* The kept pictures go beside the project on this device once the session
     has its id (it is saved a moment after the files arrive). */
  const saveAssets=()=>{
    const go=(n)=>{ const id=_activeSession.dev; if(!id){ if(n<30) setTimeout(()=>go(n+1),500); return; }
      _lazyLoad('big-project.js',()=>!!window._bpAssetsPut).then(k=>k&&window._bpAssetsPut(id,_DEV.assets)).then(ok=>{ if(ok) _DEV.assetsFor=id; }).catch(()=>{ toast(T('The pictures show in this tab, but could not be kept on this device for later.'),'info',6000); }); };
    go(0);
  };
  const ingestFiles=async(fileList)=>{
    const said=[];
    let list=[];
    let zipName='';
    for(const f of Array.from(fileList||[])){ if(/\.zip$/i.test(f.name)){ zipName=zipName||f.name.replace(/\.zip$/i,''); list=list.concat(await unzip(f, said)); } else list.push(f); }
    /* A project holds up to CTX_MAX_FILES files and DEV_MAX_PROJECT_CHARS
       characters: what fits is loaded and the rest is named, rather than the
       whole upload refused. Past a megabyte it is kept in IndexedDB
       (big-project.js), so a repository the size of AMV's own opens and stays. */
    const DEV_MAX_PROJECT_CHARS=120000000;
    const have=Object.keys(_DEV.project||{}).length, room=Math.max(0, CTX_MAX_FILES-have);
    const num=(n)=>Number(n).toLocaleString(_loc());
    if(!room){
      toast('This project already has '+num(have)+' files, the most one holds. Remove some, or start a new project.','error',6500);
      return;
    }
    let chars=Object.values(_DEV.project||{}).reduce((n,f)=>n+((f&&f.content)||'').length,0);
    let added=0, over=0, full=0; const tooBig=[], notText=[], bigAsset=[];
    /* PICTURES, FONTS AND SOUND ARE KEPT FOR THE PREVIEW (queue item 5): a
       site's logo and photos are part of what it looks like. They are not
       project files - AMV is never sent them and they are not counted - and
       they are kept beside the project on this device (big-project.js). */
    const ASSET=/\.(png|jpe?g|gif|webp|avif|ico|bmp|woff2?|ttf|otf|mp3|wav|ogg|mp4|webm)$/i, AS_ONE=10e6, AS_ALL=60e6;
    if(!_DEV.assets) _DEV.assets={};
    /* A PDF or an Office file given by itself is not code: it goes with the next request, where AMV reads
       it. One inside a project stays what it was there: named as left out. */
    const read=Array.from(fileList||[]).filter(f=>!f.webkitRelativePath && /\.(pdf|docx?|docm|xlsx?|xlsm|pptx?|pptm)$/i.test(f.name)); list=list.filter(f=>!read.includes(f));
    if(read.length) _boxTake('dev', read);
    if(!list.length && !said.length) return;
    let kept=0, keptBytes=Object.values(_DEV.assets).reduce((n,d)=>n+d.length*0.75,0);
    const asDataUrl=(buf, name)=>new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>res(r.result); r.onerror=()=>rej(r.error);
      r.readAsDataURL(new Blob([buf],{ type:(window._wsMime&&window._wsMime(name))||'application/octet-stream' })); });
    for(const file of list){
      const isText=/\.(txt|md|csv|json|js|mjs|cjs|ts|jsx|tsx|html|htm|css|py|java|kt|swift|c|h|cpp|cs|go|rs|rb|php|sql|sh|xml|yml|yaml|toml|ini|env\.example|vue|svelte|scss|less|gitignore|ipynb|svg)$/i.test(file.name)||(file.type||'').startsWith('text');
      if(!isText){
        if(ASSET.test(file.name) && (file.size||0)<=AS_ONE && keptBytes+(file.size||0)<=AS_ALL){
          try{ const path=file.webkitRelativePath||file.name; _DEV.assets[path]=await asDataUrl(await file.arrayBuffer(), file.name); keptBytes+=file.size||0; kept++; continue; }catch(e){ /* named below as left out */ }
        }
        (ASSET.test(file.name)?bigAsset:notText).push(file.name); continue;
      }
      if(file.size>=DEV_MAX_FILE_BYTES){ tooBig.push(file.name); continue; }
      if(added>=room){ over++; continue; }
      if(chars+(file.size||0)>DEV_MAX_PROJECT_CHARS){ full++; continue; }
      const text=await file.text(); const path=file.webkitRelativePath||file.name; _devSetFile(path, text); added++; chars+=text.length;
    }
    _DEV.activePath=_DEV.activePath||_devEntryFile(); _devRenderTree(); _devShowActive();
    /* An uploaded project is saved to Recents now, not at the first message:
       leaving straight after an upload lost it (found Dec 14). */
    /* A project uploaded whole is named for its folder (or its .zip), so
       Recents says "site", not the name of whichever file opened first. */
    if(added && !_DEV.name && !have){ const tops=new Set(list.map(f=>String(f.webkitRelativePath||'').split('/')).filter(p=>p.length>1).map(p=>p[0]));
      const top=tops.size===1 ? [...tops][0] : zipName; if(top) try{ _devSetName(top); }catch(e){} }
    if(added||kept) try{ _sessTouch('dev'); }catch(e){ console.error('AMV: the project could not be saved', e); }
    /* Uploading a site and seeing it is one action, not two. */
    try{ _devPaintPreview(); }catch(e){}
    if(chars>1000000) _lazyLoad('big-project.js',()=>!!window._bpOut).then(k=>{ try{ _sessTouch('dev'); }catch(e){} if(!k) toast('This project is open, but too big to keep on this device after the tab closes.','error',8000); });
    const total=_devProjectFiles().length;
    const ex=(a)=>' ('+a.slice(0,3).join(', ')+(a.length>3?', …':'')+')';
    const skipped=[];
    if(notText.length) skipped.push(pl(notText.length,'1 file of a kind AMV does not open','{0} files of a kind AMV does not open')+ex(notText));
    if(bigAsset.length) skipped.push(pl(bigAsset.length,'1 picture, font or sound too large to keep','{0} pictures, fonts and sounds too large to keep')+ex(bigAsset));
    if(tooBig.length) skipped.push(pl(tooBig.length,'1 file over {1} MB','{0} files over {1} MB each',Math.round(DEV_MAX_FILE_BYTES/1e6))+ex(tooBig));
    if(over) skipped.push(pl(over,'1 file past the {1} a project holds','{0} files past the {1} a project holds',num(CTX_MAX_FILES)));
    if(full) skipped.push(pl(full,'1 file past the {1} MB of text a project holds','{0} files past the {1} MB of text a project holds',Math.round(DEV_MAX_PROJECT_CHARS/1e6)));
    skipped.push(...said);
    const opened=added?pl(added,'Opened 1 file.','Opened {0} files.')+(total>added?' '+tf('The project now has {0} files.',num(total)):''):kept?'':T('Nothing was opened.');
    const pics=kept?(opened?' ':'')+pl(kept,'A picture, font or sound is kept for the preview only.','{0} pictures, fonts and sounds are kept for the preview only.'):'';
    const out=(list)=>list.length?' '+tf('Left out: {0}.',list.join('; ')):'';
    if(kept) saveAssets();
    if(added||kept||skipped.length){ _devPushSys(opened+pics+out(skipped)); _devRenderLog(); }
    /* The toast names what was left out too: it is where people look. */
    const left=skipped.slice(0,2).concat(skipped.length>2?['…']:[]);
    toast(opened+(added?'':pics)+out(left), (added||kept)?(skipped.length?'info':'success'):'error', skipped.length?7000:3500);
  };
  window._devIngest=ingestFiles; _boxDraw('dev');
  const addMenu=$('dev-add-menu');
  on($('dev-add'),'click',(e)=>{ e.stopPropagation();
    if(!addMenu) return;
    const open = addMenu.style.display==='none';
    addMenu.style.display = open ? 'block' : 'none';
    /* The button says whether the menu is open, so a screen reader is not
       told there is a menu and left to guess. */
    try{ e.currentTarget.setAttribute('aria-expanded', open ? 'true' : 'false'); }catch(_e){}
  });
  // The hero's obvious upload button opens the same menu.
  on($('dev-hero-add'),'click',(e)=>{ e.stopPropagation(); if(addMenu) addMenu.style.display=addMenu.style.display==='none'?'block':'none'; });
  /* ONE listener, not one per render.

     This added an anonymous document-level handler every time the Dev view
     rendered, and removed none of them - so switching to Dev fifty times left
     fifty handlers running on every click in the product for the rest of the
     session. Named and de-duplicated: the handler closes over nothing but the
     id, so a single one does the job for every render. */
  if(!window._devAddMenuCloser){
    window._devAddMenuCloser=()=>{ const mnu=document.getElementById('dev-add-menu'); if(mnu) mnu.style.display='none'; };
    document.addEventListener('click',window._devAddMenuCloser);
  }
  if(addMenu){ addMenu.querySelectorAll('[data-add]').forEach(b=>on(b,'click',(e)=>{ e.stopPropagation(); addMenu.style.display='none'; const k=b.dataset.add; if(k==='files') $('dev-files')&&$('dev-files').click(); else if(k==='folder') $('dev-folderinput')&&$('dev-folderinput').click(); else connectFolderFlow(); })); }
  // Drag & drop files straight onto Dev.
  const devShell=$('dev-shell');
  if(devShell){
    on(devShell,'dragover',(e)=>{ e.preventDefault(); devShell.classList.add('dev-drop'); });
    on(devShell,'dragleave',(e)=>{ if(e.target===devShell) devShell.classList.remove('dev-drop'); });
    on(devShell,'drop',async(e)=>{
      e.preventDefault(); devShell.classList.remove('dev-drop');
      const fs=e.dataTransfer&&e.dataTransfer.files;
      if(fs&&fs.length) await ingestFiles(fs);
    });
  }
  on($('dev-files'),'change',async function(){ await ingestFiles(this.files); this.value=''; });
  on($('dev-folderinput'),'change',async function(){ await ingestFiles(this.files); this.value=''; });
  on($('dev-save'),'click',async()=>{
    if(!AMVWorkspace.dirHandle){ let n=0; const proj=_devProjectName(); _devProjectFiles().forEach(p=>{ try{ const blob=new Blob([_DEV.project[p].content],{type:'text/plain'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); // name downloads after the project so they are identifiable
      a.download=(proj?proj+'-':'')+p.split('/').pop(); a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),800); n++; }catch(e){} }); toast('Downloaded '+n+' files'+(proj?' ('+proj+')':''),'info'); return; }
    let n=0; for(const p of _devProjectFiles()){ try{ await AMVWorkspace.writeFile(p, _DEV.project[p].content); n++; }catch(e){} }
    toast('Saved '+n+' files to your folder','success',4000);
  });
  _devRenderTree();
  if(_devProjectFiles().length){ const sv=$('dev-save'); if(sv&&AMVWorkspace.dirHandle) sv.style.display=''; _devShowActive(); }
  else if(_DEV.curCode) _devShowResult(_DEV.curCode,_DEV.curLang,_DEV.curRun);
  if(document.body.classList.contains('ws-on')) _devTranscript();
  /* The phone's Build / Preview switch belongs to the screen it switches, so
     every drawing of the screen puts it back: it was added only when the
     screen first opened, and any later drawing (an upload, a session opened
     from the library) left a phone with no way to its Preview or Code. */
  try{ _mountMobilePaneToggle('dev'); }catch(e){ console.error('AMV: the phone switch could not be drawn', e); }
  /* A project's kept pictures come back with it (queue item 5). */
  const sid=_activeSession.dev;
  if(sid && _DEV.assetsFor!==sid){ _DEV.assetsFor=sid;
    _lazyLoad('big-project.js',()=>!!window._bpAssetsGet).then(k=>k?window._bpAssetsGet(sid):null).then(a=>{ if(a && _activeSession.dev===sid){ _DEV.assets=a; try{ _devPaintPreview(); }catch(e){} } }).catch(()=>{}); }
}

/* SCRIPT READS LIKE A TRANSCRIPT (owner, Dec 10; the reference was a coding
   agent's web screen). On Script's page the session is one centred column:
   what was asked, each step the agent took as a quiet line, what it said, and
   the composer at the bottom. The result - preview, code, problems - is a
   panel opened from the session's header, not half the screen from the start.
   The engine, effort and how changes are applied sit as a quiet row under the
   composer instead of behind a Settings button. Built with DOM calls; the
   panel's last state is kept for the tab. */
function _devTranscript(){
  const sh = $('dev-shell'); if(!sh) return;
  sh.classList.add('dev-tx');
  const tabs = { preview: 'dev-tab-prev', code: 'dev-tab-code' };
  const bar = sh.querySelector('.dev-bar-r'), seg = document.createElement('div');
  seg.className = 'dev-tx-seg';
  const btns = {};
  const paint = () => { const open = sh.classList.contains('dev-tx-open');
    Object.keys(btns).forEach(k => btns[k].setAttribute('aria-pressed', open && _DEV.txPanel === k ? 'true' : 'false')); };
  const close = () => { sh.classList.remove('dev-tx-open'); _DEV.txPanel = ''; paint(); };
  const open = (k) => {
    if(sh.classList.contains('dev-tx-open') && _DEV.txPanel === k){ close(); return; }
    sh.classList.add('dev-tx-open'); _DEV.txPanel = k; paint();
    try{ $(tabs[k]).click(); }catch(e){}
  };
  Object.keys(tabs).forEach(k => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'dev-tx-b';
    b.setAttribute('data-tx', k); b.setAttribute('aria-controls', 'dev-rb');
    b.textContent = T(k === 'preview' ? 'Preview' : 'Code');
    b.addEventListener('click', () => open(k)); btns[k] = b; seg.appendChild(b);
  });
  if(bar) bar.insertBefore(seg, bar.firstChild);
  /* Download and GitHub beside Preview and Code, so on a computer the four
     things a session offers are all in its header (owner, Dec 11). A phone
     keeps them in its result view. */
  if(bar && matchMedia('(min-width:721px)').matches){
    const dl = $('dev-download-proj'), gh = $('dev-github');
    if(dl && gh){ dl.classList.add('dev-tx-act'); gh.classList.add('dev-tx-act'); seg.after(dl); dl.after(gh); }
  }
  /* The panel's own way shut, beside its other controls. */
  const acts = sh.querySelector('.dev-preview .rb-acts, .dev-preview .rb-r') || sh.querySelector('.dev-preview');
  const x = document.createElement('button'); x.type = 'button'; x.className = 'dev-openext dev-tx-x';
  x.setAttribute('aria-label', T('Close the panel')); x.title = T('Close the panel');
  const NS = 'http://www.w3.org/2000/svg', ic = document.createElementNS(NS, 'svg');
  [['width','14'],['height','14'],['viewBox','0 0 24 24'],['fill','none'],['stroke','currentColor'],['stroke-width','2'],['stroke-linecap','round'],['aria-hidden','true']].forEach(([k, v]) => ic.setAttribute(k, v));
  const pth = document.createElementNS(NS, 'path'); pth.setAttribute('d', 'M6 6l12 12M18 6 6 18'); ic.appendChild(pth); x.appendChild(ic);
  x.addEventListener('click', close);
  if(acts) acts.appendChild(x);
  sh.querySelector('.dev-preview')?.addEventListener('keydown', (e) => { if(e.key === 'Escape'){ e.stopPropagation(); close(); try{ btns.preview.focus(); }catch(_e){} } });
  /* The three choices, as a quiet row in the composer's own bottom bar, beside
     the + - where the Settings button that folded them away used to be. In
     the box, not under it, so they take no height and the new-session heading
     sits where Studio's does. The selects keep their ids and listeners. */
  const row = document.createElement('div'); row.className = 'dev-tx-row';
  ['dev-model', 'dev-effort', 'dev-apply-mode'].forEach(id => { const n = $(id); if(n) row.appendChild(n); });
  const opts = $('dev-opts'); if(opts) opts.remove();
  const left = sh.querySelector('.dvi-l'); if(left) left.appendChild(row);
  sh.querySelector('.dvi-bar')?.classList.add('opts-open');
  /* Each is as wide as the choice it shows, not its longest option. */
  const cv = document.createElement('canvas').getContext('2d');
  const snug = (sel) => { try{ const cs = getComputedStyle(sel); cv.font = cs.fontSize + ' ' + cs.fontFamily;
    const t = sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].text : '';
    sel.style.setProperty('width', Math.ceil(cv.measureText(t).width + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 2) + 'px', 'important'); }catch(e){} };
  /* THE CHOICES FIT THE BOX (queue item 7): each in the person's language,
     and in a short form when the box is narrow (a panel open beside it) -
     never cut off, never pushed out of sight. The full wording stays on the
     choice's tooltip and in its list. */
  const tf = (s, v) => T(s).split('{0}').join(v);
  /* Each label is built from the choice's VALUE, never from its text: the
     page translates option text as it appears, so the text may already be in
     the person's language. */
  const lab = (sel, tight) => [...sel.options].forEach(o => { const v = o.value; let full, short;
    if(sel.id === 'dev-model'){ const t = window._wsModelText ? window._wsModelText(o) : { full: o.text, short: o.text.split(' \u00b7 ')[0] }; full = t.full; short = t.short; }
    else if(sel.id === 'dev-effort'){ const e = _DEV_EFFORTS.find(x => x[0] === v), plan = o.disabled && _DEV_EFFORT_PLAN[v] ? ' \u00b7 ' + _DEV_EFFORT_PLAN[v] : '';
      full = (e ? tf('Effort: {0}', T(e[1])) : T('Effort: engine default')) + plan; short = (e ? T(e[1]) : T('Effort')) + plan; }
    else { full = T(v === 'auto' ? 'Apply automatically' : 'Ask before changes'); short = T(v === 'auto' ? 'Auto-apply' : 'Ask first'); }
    o.dataset.full = full; o.text = tight ? short : full;
  });
  const dbar = sh.querySelector('.dvi-bar');
  /* When even the short forms do not fit (a long language beside an open
     panel), the choices fold behind one button and open above the box. */
  const more = document.createElement('button'); more.type = 'button'; more.className = 'dev-tx-more';
  more.setAttribute('aria-label', T('Settings')); more.title = T('Settings'); more.setAttribute('aria-expanded', 'false');
  { const NS = 'http://www.w3.org/2000/svg', g = document.createElementNS(NS, 'svg'), at = (n, o) => { Object.entries(o).forEach(([k, v]) => n.setAttribute(k, v)); return n; };
    at(g, { width: '16', height: '16', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'aria-hidden': 'true' });
    g.append(at(document.createElementNS(NS, 'path'), { d: 'M4 7h16M4 17h16' }), at(document.createElementNS(NS, 'circle'), { cx: '9', cy: '7', r: '2.2', fill: 'var(--s2)' }), at(document.createElementNS(NS, 'circle'), { cx: '15', cy: '17', r: '2.2', fill: 'var(--s2)' }));
    more.appendChild(g); }
  row.before(more);
  const shut = () => { if(dbar) dbar.classList.remove('dev-tx-shown'); more.setAttribute('aria-expanded', 'false'); };
  more.addEventListener('click', (e) => { e.stopPropagation(); const on = !dbar.classList.contains('dev-tx-shown');
    dbar.classList.toggle('dev-tx-shown', on); more.setAttribute('aria-expanded', on ? 'true' : 'false'); if(on){ const f = row.querySelector('select'); if(f) f.focus(); } });
  document.addEventListener('click', (e) => { if(dbar && dbar.classList.contains('dev-tx-shown') && !row.contains(e.target) && e.target !== more) shut(); });
  row.addEventListener('keydown', (e) => { if(e.key === 'Escape' && dbar.classList.contains('dev-tx-shown')){ e.stopPropagation(); shut(); more.focus(); } });
  const fit = () => { const sels = [...row.querySelectorAll('select')]; if(!dbar) return;
    shut(); dbar.classList.remove('dev-tx-folded'); dbar.style.minHeight = '';
    const over = () => row.scrollWidth > row.clientWidth + 1;
    sels.forEach(x => lab(x, false)); sels.forEach(snug);
    if(over()){ sels.forEach(x => lab(x, true)); sels.forEach(snug);
      /* The bar keeps the height it had, so folding moves nothing. */
      if(over()){ dbar.style.minHeight = dbar.offsetHeight + 'px'; sels.forEach(x => lab(x, false)); dbar.classList.add('dev-tx-folded'); requestAnimationFrame(() => sels.forEach(snug)); } }
    sels.forEach(x => { const o = x.options[x.selectedIndex]; x.title = o ? o.dataset.full : ''; });
    /* The hint is one line: a shorter one when the long one would be cut. */
    /* The page's translator remembers each hint's English and re-applies it,
       so it is told which English this one now is. */
    const ta = $('dev-msg'); if(ta){ try{ const cs = getComputedStyle(ta), long = 'Describe a task or ask about the code'; cv.font = cs.fontSize + ' ' + cs.fontFamily;
      const en = cv.measureText(T(long)).width <= ta.clientWidth - 4 ? long : 'Describe a task';
      ta._i18nPhSrc = en; ta._i18nKey = en; ta.placeholder = T(en); }catch(e){} } };
  row.querySelectorAll('select').forEach(x => x.addEventListener('change', () => { const folded = dbar && dbar.classList.contains('dev-tx-folded'); fit(); if(folded) more.focus(); }));
  let fitting = 0;
  if(dbar && window.ResizeObserver) new ResizeObserver(() => { if(!fitting) fitting = requestAnimationFrame(() => { fitting = 0; fit(); }); }).observe(dbar);
  requestAnimationFrame(fit);
  /* The panel's own tabs move the header's mark with them. */
  const ids = { 'dev-tab-prev': 'preview', 'dev-tab-code': 'code', 'dev-tab-prob': 'problems', 'dev-tab-next': 'next' };
  sh.querySelectorAll('#dev-rb .rb-tab').forEach(t => t.addEventListener('click', () => { if(sh.classList.contains('dev-tx-open') && ids[t.id]){ _DEV.txPanel = ids[t.id]; paint(); } }));
  if(_DEV.txPanel){ const k = _DEV.txPanel; _DEV.txPanel = ''; open(k); } else paint();
}
/* Open the current live preview in a real new browser tab. Uses a Blob URL
   (never a custom protocol, so it can't blank the page). Falls back to a
   helpful toast if there's nothing built yet or the tab is blocked. */
/* ── PROBLEMS: what went wrong in the running preview ─────────────────────
   preview.html passes each uncaught error, failed promise and console.error
   of the page it shows; they are accepted here only from the frame in the
   preview pane, kept as text (never markup), and cleared when a new page is
   mounted. "Fix this" sends the error to AMV as the next message - through
   the same send as typing it, so it queues behind a turn that is running. */
function _devProblemsReset(){ _DEV.problems = []; }
if(!window.__devProbListen){
  window.__devProbListen = true;
  window.addEventListener('message', e => {
    const d = e && e.data; if(!d || d.__amv !== 'preview-error') return;
    const f = document.querySelector('#dev-prev-body .dev-prev-frame');
    if(!f || e.source !== f.contentWindow) return;
    const m = String(d.m || '').slice(0, 600).trim(); if(!m) return;
    const list = _DEV.problems || (_DEV.problems = []);
    const had = list.find(p => p.m === m);
    if(had){ had.n++; had.last = Date.now(); } else if(list.length < 50) list.push({ m, n: 1, at: Date.now() });
    if(!_DEV.busy && _DEV.turnEndedAt && Date.now() - _DEV.turnEndedAt < DEV_AFTER_TURN_MS) _devNoteProblems();
  });
}
/* "DONE" MEANS THE APP RUNS CLEAN. When a turn ends, the running preview is
   asked: anything it has reported - or reports in the next fifteen seconds,
   while the new page starts - is said once in the conversation, so a change
   that broke the app is never left reading as finished. Said, not acted on:
   fixing it is another turn, which is the person's to start. */
const DEV_AFTER_TURN_MS = 15000;
function _devNoteProblems(){
  /* Only what the app reported since this turn began - an old error the
     turn never touched is not news about this change. */
  const since = _DEV.turnStartedAt || 0;
  const fresh = (_DEV.problems || []).filter(p => (p.last || p.at) >= since);
  const n = fresh.length;
  if(!n) return;
  /* Dec 11: the Problems tab is gone (owner: a session shows Preview, Code,
     Download and GitHub only), so the note carries the error itself and says
     what to do about it. */
  const first = String(fresh[0].m).slice(0, 160);
  const text = n === 1
    ? T('After this change the running app reported a problem: {0}. Ask AMV to fix it.').replace('{0}', first)
    : T('After this change the running app reported {0} problems, the first: {1}. Ask AMV to fix them.').replace('{0}', String(n)).replace('{1}', first);
  /* One note per turn, kept up to date as the page goes on reporting - a
     page that throws three times is three problems, not a first one. */
  const note = _DEV.turnNote && _DEV.log.includes(_DEV.turnNote) ? _DEV.turnNote : null;
  if(note){ if(note.text === text) return; note.text = text; }
  else { _DEV.turnNote = { role: 'sys', text }; _DEV.log.push(_DEV.turnNote); }
  try{ _devRenderLog(); }catch(e){ console.error('AMV: the conversation could not be redrawn', e); }
}
function _devAfterTurn(){
  _DEV.turnEndedAt = Date.now(); _DEV.turnNote = null;
  _devNoteProblems();
}
/* RESTORE THIS VERSION (the button is on the change card, 34-dev-changes.js;
   the card exists only inside this workspace, so the work lives here). */
function _devRestoreVersion(id){
  const t = _DEVCHG.turns[id]; if(!t || t.machine || t.staged) return;
  const before = _devSnapshot();
  const rows = _devChangeSet(before, t.after);
  if(!rows.length){ try{ toast(T('The project is already at this version.'), 'info', 3000); }catch(e){} return; }
  _devRestore(t.after);
  _DEV.log.push({ role:'ai', text:T('Restored the project to how it was after that change.'), changes:rows, chgId:_devRecordTurn(before, _devSnapshot()) });
  try{ _devRenderLog(); }catch(e){}
  try{ _devRenderTree(); }catch(e){}
  try{ _devShowActive(); }catch(e){}
  try{ _devPaintPreview(); }catch(e){}
}
/* The Problems and Next steps screens were removed on Dec 11 (owner: a
   session shows Preview, Code, Download and GitHub only). What the running
   app reports is still collected above: a change that breaks it says so in
   the conversation, and the agent's repair pass reads it. */
try{ Object.assign(window, { _devProblemsReset, _devAfterTurn, _devRestoreVersion }); }catch(e){}

/* Open in a new tab went with Coding's other extra controls on Dec 11. */
// Download the whole project. Single file → that file; multiple → a combined
// bundle the user can split, plus each file offered. Keeps it dependency-free.
function _devDownloadProject(){
  const files=_DEV.project||{};
  const paths=Object.keys(files);
  if(!paths.length){ toast('Build something first - then you can download the project.','info',3500); return; }
  try{
    if(paths.length===1){
      const p=paths[0], f=files[p];
      const name=p.split('/').pop()||'file.txt';
      amvDownload(name, f.content||'', 'text/plain');
      toast('Downloaded '+name,'success',2500); return;
    }
    /* Multiple files: a real .zip with a manifest, every path kept inside it,
       and anything that looks like a key asked about first (zip-export.js). */
    const name=(_DEV.name||(_DEV.gh&&_DEV.gh.repo&&_DEV.gh.repo.split('/')[1])||'amv-project');
    _lazyLoad('zip-export.js',()=>typeof window._amvZipExport==='function').then(ok=>{
      if(!ok){ toast(T('The download could not be prepared. Check your connection and try again.'),'error',5000); return; }
      return window._amvZipExport({ name, kind:'project', files:paths.map(p=>({ path:p, text:files[p].content||'' })) }).then(r=>{
        if(!r||!r.ok){ if(r&&r.reason==='cancelled') return; toast(T('The download could not be prepared. Check your connection and try again.'),'error',5000); return; }
        toast(r.left.length ? T('Downloaded {0} - {1} files, with {2} left out.').replace('{0}',r.file).replace('{1}',r.files).replace('{2}',r.left.length)
                            : T('Downloaded {0} - {1} files.').replace('{0}',r.file).replace('{1}',r.files),'success',4000);
      });
    });
  }catch(e){ toast('Couldn\u2019t download the project.','error',3000); }
}

/* THE MOMENT SOMEBODY MOST WANTS TO PAY.

   Publishing to a live URL is an Elite feature, and the server enforces that
   with code:'plan_required'. The client turned that into "Deploy failed: ..."
   in a red error toast - which is wrong twice. It is not a failure, and the
   person hitting it has just finished building something and wants it on the
   internet. That is the highest-intent second in the whole product, and it was
   being answered with an error and no way forward.

   So a plan refusal is answered as a tier, with the way to lift it one tap
   away. Everything else stays an error, because everything else IS one - and
   the two are told apart by the machine-readable code rather than by matching
   on prose, which is how that goes wrong the first time the wording changes. */
function _deployRefusal(e, what){
  const code = e && e.code;
  if(code === 'plan_required'){
    const msg = String((e && e.message) || 'Publishing to a live URL is part of Elite.');
    try{ toastAction(msg, 'See plans', ()=>{ try{ setTab('plans'); }catch(_){} }, 9000); }
    catch(_){ toast(msg, 'info', 7000); }
    return true;
  }
  if(e && e.message === 'not-connected'){
    toast('Connect the AMV engine in Settings to publish a live URL. You can still download '+(what||'it')+'.','error',6000);
    return true;
  }
  return false;
}
try{ window._deployRefusal = _deployRefusal; }catch(e){}

async function _devDeploy(){
  let html='';
  try{ html=_devProjectPreviewHTML()||_DEV.lastHTML||''; }catch(e){ html=_DEV.lastHTML||''; }
  if(!html||!html.trim()){ toast('Build something first - then Deploy puts it live at a real URL.','info',4000); return; }

  const title=(_DEV.activePath?_DEV.activePath.split('/').pop().replace(/\.\w+$/,''):'My app')||'My app';

  if(!(window.AMV_API && AMV_API.live && AMV_API.hasSession)){
    toast('Connect the AMV engine in Settings to publish a live URL. You can still download the file.','error',6000);
    return;
  }

  const btn=$('dev-deploy'); const old=btn?btn.innerHTML:'';
  if(btn){ btn.disabled=true; btn.textContent='Publishing\u2026'; }
  try{
    const d = await _deployApi('/deploy', { html, title, slug:_DEV.deploySlug||undefined });
    _DEV.deploySlug = d.slug;                       // re-deploys update the same URL
    _showDeployed(d.url, title, !!_DEV.deployedOnce);
    _DEV.deployedOnce = true;
    try{ _sessTouch('dev'); }catch(e){}
  }catch(e){
    if(!_deployRefusal(e, 'the file')) toast('Deploy failed: '+e.message,'error',5000);
  }finally{
    if(btn){ btn.disabled=false; btn.innerHTML=old; }
  }
}
window._devDownloadProject=_devDownloadProject;
window._devDeploy=_devDeploy;
window.renderCodeView=renderCodeView;

/* ═════════════════════════════════════════════════
   REVIEWING A CHANGE LINE BY LINE (Dec 12: the leading coding agent shows
   each change as a diff and lets you comment on a line, and the comments go
   back to it as the next request).

   Each file on a change card gets a Changes toggle; on a proposed change the
   row itself shows the diff instead of the whole file. The diff is computed
   here from the turn's own before and after snapshots - nothing is
   estimated - with three lines of context around each change. Any line can
   take a comment; comments are kept until "Add to message" writes them into
   the box, where they are read and sent like anything else typed. Text goes
   in by textContent only: this is somebody's code, very often HTML.
   ═════════════════════════════════════════════════ */
(function(){
  if(window.__devReviewOn) return; window.__devReviewOn = true;
  const tr = (s) => (typeof T === 'function' ? T(s) : s);
  const fill = (s, v) => tr(s).replace('{0}', v);
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if(cls) n.className = cls; if(text != null) n.textContent = String(text); return n; };
  const CELLS = 3e6, ROWS = 2000, CTX = 3;
  const notes = window._devReviewNotes = window._devReviewNotes || [];

  /* A line diff: common ends off first, then the longest common subsequence
     of the middle. Past CELLS the middle is shown as all out, all in - a true
     description of two files that far apart. */
  function lineDiff(before, after){
    const A = before ? String(before).split('\n') : [], B = after ? String(after).split('\n') : [];
    let s = 0; while(s < A.length && s < B.length && A[s] === B[s]) s++;
    let e = 0; while(e < A.length - s && e < B.length - s && A[A.length - 1 - e] === B[B.length - 1 - e]) e++;
    const a = A.slice(s, A.length - e), b = B.slice(s, B.length - e), N = a.length, M = b.length, ops = [];
    for(let i = 0; i < s; i++) ops.push({ t: ' ', o: i + 1, n: i + 1, s: A[i] });
    if(N * M > CELLS){
      a.forEach((x, i) => ops.push({ t: '-', o: s + i + 1, s: x }));
      b.forEach((x, j) => ops.push({ t: '+', n: s + j + 1, s: x }));
    } else {
      const W = M + 1, L = new Uint32Array((N + 1) * W);
      for(let i = N - 1; i >= 0; i--) for(let j = M - 1; j >= 0; j--)
        L[i * W + j] = a[i] === b[j] ? L[(i + 1) * W + j + 1] + 1 : Math.max(L[(i + 1) * W + j], L[i * W + j + 1]);
      let i = 0, j = 0;
      while(i < N || j < M){
        if(i < N && j < M && a[i] === b[j]){ ops.push({ t: ' ', o: s + i + 1, n: s + j + 1, s: a[i] }); i++; j++; }
        else if(i < N && (j >= M || L[(i + 1) * W + j] >= L[i * W + j + 1])){ ops.push({ t: '-', o: s + i + 1, s: a[i] }); i++; }
        else { ops.push({ t: '+', n: s + j + 1, s: b[j] }); j++; }
      }
    }
    const oO = A.length - e, oN = B.length - e;
    for(let k = 0; k < e; k++) ops.push({ t: ' ', o: oO + k + 1, n: oN + k + 1, s: A[oO + k] });
    return ops;
  }
  try{ window._devLineDiff = lineDiff; }catch(e){}

  function drawBar(){
    const box = document.querySelector('#dev-shell .dev-input'); if(!box) return;
    let bar = document.getElementById('dev-review-bar');
    if(!notes.length){ if(bar) bar.remove(); return; }
    if(!bar){ bar = mk('div', 'dvr-bar'); bar.id = 'dev-review-bar'; box.before(bar); }
    bar.replaceChildren();
    bar.appendChild(mk('span', 'dvr-bar-t', notes.length === 1 ? tr('1 comment on the changes') : fill('{0} comments on the changes', notes.length)));
    const clear = mk('button', 'dvr-bar-x', tr('Clear')); clear.type = 'button';
    clear.addEventListener('click', () => { notes.length = 0; document.querySelectorAll('.dvr-note').forEach(n => n.remove()); drawBar(); });
    const add = mk('button', 'dvr-bar-go', tr('Add to message')); add.type = 'button'; add.id = 'dev-review-add';
    add.addEventListener('click', () => {
      const ta = document.getElementById('dev-msg'); if(!ta) return;
      const lines = notes.map(n => '- ' + tr(n.side === '-' ? '{0}, removed line {1}' : '{0}, line {1}').replace('{0}', n.path).replace('{1}', n.line) + (n.code.trim() ? ' (`' + n.code.trim().slice(0, 80).replace(/`/g, "'") + '`)' : '') + ': ' + n.text);
      const msg = tr('Please change these lines:') + '\n' + lines.join('\n');
      ta.value = ta.value.trim() ? ta.value.trim() + '\n\n' + msg : msg;
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      notes.length = 0; document.querySelectorAll('.dvr-note').forEach(n => n.remove()); drawBar();
      ta.focus();
    });
    bar.append(clear, add);
  }

  function noteRow(n){
    const r = mk('div', 'dvr-note');
    r.appendChild(mk('span', 'dvr-note-t', n.text));
    const x = mk('button', 'dvr-note-x', '×'); x.type = 'button'; x.setAttribute('aria-label', tr('Remove this comment'));
    x.addEventListener('click', () => { const i = notes.indexOf(n); if(i >= 0) notes.splice(i, 1); r.remove(); drawBar(); });
    r.appendChild(x);
    return r;
  }

  function openForm(row, op, path){
    const next = row.nextElementSibling;
    if(next && next.classList.contains('dvr-form')){ next.querySelector('textarea').focus(); return; }
    const f = mk('div', 'dvr-form');
    const ta = mk('textarea'); ta.rows = 2; ta.placeholder = tr('What should change here?');
    ta.setAttribute('aria-label', fill('Comment on line {0}', op.n || op.o));
    const acts = mk('div', 'dvr-form-a');
    const cancel = mk('button', 'dvr-form-x', tr('Cancel')); cancel.type = 'button';
    const save = mk('button', 'dvr-form-go', tr('Add comment')); save.type = 'button';
    const done = () => { f.remove(); const c = row.querySelector('.dvr-c'); if(c) c.focus(); };
    cancel.addEventListener('click', done);
    const keep = () => {
      const text = ta.value.trim().slice(0, 2000); if(!text) { ta.focus(); return; }
      const n = { path, line: op.t === '-' ? op.o : op.n, side: op.t === '-' ? '-' : '+', code: op.s || '', text };
      notes.push(n); f.replaceWith(noteRow(n)); drawBar();
    };
    save.addEventListener('click', keep);
    ta.addEventListener('keydown', (e) => {
      if(e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); done(); }
      else if(e.key === 'Enter' && (e.metaKey || e.ctrlKey)){ e.preventDefault(); keep(); }
    });
    acts.append(cancel, save); f.append(ta, acts);
    row.after(f); ta.focus();
  }

  function diffView(before, after, path){
    const ops = lineDiff(before, after);
    const wrap = mk('div', 'dvr'); wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-label', fill('Changes to {0}', path));
    const keepIx = new Uint8Array(ops.length);
    ops.forEach((o, i) => { if(o.t !== ' ') for(let k = Math.max(0, i - CTX); k <= Math.min(ops.length - 1, i + CTX); k++) keepIx[k] = 1; });
    let shown = 0, gap = 0;
    const flushGap = () => { if(gap){ wrap.appendChild(mk('div', 'dvr-gap', gap === 1 ? tr('1 unchanged line') : fill('{0} unchanged lines', gap))); gap = 0; } };
    for(let i = 0; i < ops.length; i++){
      if(!keepIx[i]){ gap++; continue; }
      flushGap();
      if(shown++ >= ROWS){ wrap.appendChild(mk('div', 'dvr-gap', fill('Showing the first {0} lines of this change.', ROWS))); break; }
      const o = ops[i];
      const row = mk('div', 'dvr-l ' + (o.t === '+' ? 'dvr-add' : o.t === '-' ? 'dvr-del' : 'dvr-ctx'));
      row.appendChild(mk('span', 'dvr-o', o.o || ''));
      row.appendChild(mk('span', 'dvr-n', o.n || ''));
      row.appendChild(mk('span', 'dvr-m', o.t === ' ' ? '' : o.t === '+' ? '+' : '−'));
      row.appendChild(mk('span', 'dvr-s', o.s));
      const c = mk('button', 'dvr-c', '+'); c.type = 'button';
      c.setAttribute('aria-label', fill('Comment on line {0}', o.n || o.o));
      c.addEventListener('click', (e) => { e.stopPropagation(); openForm(row, o, path); });
      row.appendChild(c);
      /* On a touch screen the whole line is the target: a 44px button on
         every line of code would make the diff unreadable. */
      row.addEventListener('click', () => { if(matchMedia('(hover:none)').matches) openForm(row, o, path); });
      wrap.appendChild(row);
      const side = o.t === '-' ? '-' : '+', line = o.t === '-' ? o.o : o.n;
      notes.filter(n => n.path === path && n.side === side && n.line === line).forEach(n => wrap.appendChild(noteRow(n)));
    }
    flushGap();
    if(!ops.some(o => o.t !== ' ')) wrap.appendChild(mk('div', 'dvr-gap', tr('No lines changed.')));
    return wrap;
  }

  function toggle(btn, item, turnId, path){
    const openNow = item.querySelector(':scope > .dvr');
    if(openNow){ openNow.remove(); btn.setAttribute('aria-expanded', 'false'); return; }
    const t = typeof _DEVCHG !== 'undefined' && _DEVCHG.turns ? _DEVCHG.turns[turnId] : null; if(!t) return;
    const b = t.before ? t.before[path] : undefined, a = t.after ? t.after[path] : undefined;
    item.appendChild(diffView(b == null ? '' : b, a == null ? '' : a, path));
    btn.setAttribute('aria-expanded', 'true');
  }

  const wire0 = window._devWireChangeCards;
  if(typeof wire0 !== 'function') return;
  window._devWireChangeCards = function(root){
    wire0(root);
    if(!root || !root.querySelectorAll) return;
    root.querySelectorAll('.dvc').forEach(card => {
      const turnBtn = card.querySelector('[data-dvc-undo],[data-dvc-apply],[data-dvc-peek]');
      const turnId = turnBtn ? (turnBtn.getAttribute('data-dvc-undo') || turnBtn.getAttribute('data-dvc-apply') || turnBtn.getAttribute('data-dvc-turn')) : null;
      if(!turnId) return;
      card.querySelectorAll('.dvc-item').forEach(item => {
        const peek = item.querySelector('[data-dvc-peek]');
        if(peek){
          /* A proposed change: the row shows the diff instead of the file. */
          const fresh = peek.cloneNode(true); peek.replaceWith(fresh);
          fresh.addEventListener('click', () => toggle(fresh, item, turnId, fresh.getAttribute('data-dvc-peek')));
          return;
        }
        const row = item.querySelector('[data-dvc-open]'); if(!row || item.querySelector('.dvr-t')) return;
        const path = row.getAttribute('data-dvc-open');
        const b = mk('button', 'dvr-t', tr('Changes')); b.type = 'button'; b.setAttribute('aria-expanded', 'false');
        b.setAttribute('aria-label', fill('Show the changes to {0}', path));
        b.addEventListener('click', () => toggle(b, item, turnId, path));
        row.after(b);
      });
    });
    drawBar();
  };

  if(!document.getElementById('dvr-css')){
    const st = document.createElement('style'); st.id = 'dvr-css';
    st.textContent = [
      '.dvc .dvc-item{flex-direction:row;flex-wrap:wrap;align-items:center}',
      '.dvc .dvc-item>.dvc-row{flex:1 1 0;min-width:0}',
      '.dvr-t{flex:none;min-height:28px;margin:0 var(--sp-3) 0 var(--sp-1);padding:0 var(--sp-2);border:1px solid var(--bd);border-radius:var(--r-sm);background:none;color:var(--mu);font:inherit;font-size:var(--t-xs);cursor:pointer}',
      '.dvr-t:hover,.dvr-t[aria-expanded="true"]{color:var(--tx);background:var(--s2)}',
      '.dvr{flex:1 1 100%;min-width:0;max-height:420px;overflow:auto;margin:0 var(--sp-3) var(--sp-3);border:1px solid var(--bd);border-radius:var(--r-md);background:var(--bg);font-family:var(--mn);font-size:var(--t-xs);line-height:1.6}',
      '.dvr-l{position:relative;display:grid;grid-template-columns:3.2em 3.2em 1.4em 1fr 28px;align-items:start;min-width:max-content}',
      '.dvr-o,.dvr-n{padding:0 6px;text-align:right;color:var(--dim);user-select:none}',
      '.dvr-m{text-align:center;color:var(--mu);user-select:none}',
      '.dvr-s{white-space:pre;padding-right:var(--sp-3);color:var(--tx)}',
      '.dvr-add{background:color-mix(in srgb,var(--grn) 14%,transparent)}',
      '.dvr-add .dvr-m{color:var(--grn)}',
      '.dvr-del{background:color-mix(in srgb,var(--red) 14%,transparent)}',
      '.dvr-del .dvr-m{color:var(--red)}',
      '.dvr-c{position:sticky;right:0;width:22px;height:20px;margin:0 3px;padding:0;border:0;border-radius:var(--r-xs);background:var(--accent);color:#fff;font:inherit;font-weight:500;line-height:1;cursor:pointer;opacity:0}',
      '.dvr-l:hover .dvr-c,.dvr-c:focus-visible{opacity:1}',
      '@media (hover:none){.dvr-c{opacity:.55}}',
      '.dvr-c:focus-visible{outline:2px solid var(--accent);outline-offset:1px}',
      '.dvr-gap{padding:2px var(--sp-3);color:var(--mu);background:var(--s1);font-family:var(--fn);font-size:var(--t-xs)}',
      '.dvr-form,.dvr-note{position:sticky;left:0;display:flex;gap:var(--sp-2);margin:4px var(--sp-2);padding:var(--sp-2);border:1px solid var(--bd);border-radius:var(--r-md);background:var(--s1);font-family:var(--fn);font-size:var(--t-sm);max-width:calc(100% - 2*var(--sp-2));box-sizing:border-box}',
      '.dvr-form{flex-direction:column}',
      '.dvr-form textarea{width:100%;box-sizing:border-box;resize:vertical;min-height:52px;padding:var(--sp-2);border:1px solid var(--bd);border-radius:var(--r-sm);background:var(--bg);color:var(--tx);font:inherit}',
      '.dvr-form-a{display:flex;justify-content:flex-end;gap:var(--sp-2)}',
      '.dvr-form-a button,.dvr-bar button{min-height:30px;padding:0 var(--sp-3);border:1px solid var(--bd);border-radius:var(--r-md);background:var(--s2);color:var(--tx);font:inherit;font-size:var(--t-sm);cursor:pointer}',
      '.dvr-form-go,.dvr-bar-go{border-color:var(--accent)!important;background:var(--accent)!important;color:#fff!important}',
      '.dvr-note{align-items:flex-start;border-inline-start:3px solid var(--accent)}',
      '.dvr-note-t{flex:1;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--tx)}',
      '.dvr-note-x{flex:none;width:24px;height:24px;border:0;border-radius:50%;background:none;color:var(--mu);font-size:16px;line-height:1;cursor:pointer}',
      '.dvr-note-x:hover{background:var(--s3);color:var(--tx)}',
      '.dvr-bar{display:flex;align-items:center;gap:var(--sp-2);margin:0 0 var(--sp-2);padding:var(--sp-2) var(--sp-3);border:1px solid var(--bd);border-radius:var(--r-lg);background:var(--s1);font-size:var(--t-sm);color:var(--tx)}',
      '.dvr-bar-t{flex:1;min-width:0}',
      '@media (max-width:760px){.dvr-bar{margin-left:var(--sp-4);margin-right:var(--sp-4)}}',
      '.dvr-form-a button:focus-visible,.dvr-bar button:focus-visible,.dvr-t:focus-visible,.dvr-note-x:focus-visible{outline:2px solid var(--accent);outline-offset:1px}',
      '@media (pointer:coarse){.dvr-t,.dvr-form-a button,.dvr-bar button{min-height:44px}.dvr-note-x{width:44px;height:44px}}',
      '.dvr .dvr-c{min-height:0!important;min-width:0!important;height:20px!important;width:22px!important}',
      '@media (hover:none){.dvr-l{cursor:pointer}}'
    ].join('\n');
    document.head.appendChild(st);
  }
})();

/* ═════════════════════════════════════════════════
   CODING STARTS FROM A REPOSITORY (Dec 12: the leading coding agent's new
   session names a repository and a branch).

   Repository, beside the box on a new session and in the + menu, lists the
   repositories the GitHub connection can write to, then their branches;
   the files at that branch's current commit open as the project
   (/v1/github/snapshot - read only, every file not taken named). The
   session remembers the repository, branch and commit it started from
   (`_DEV.gh`, saved with the session), so sending back sends only what
   changed since then, deletions included, as a NEW branch built on that
   exact commit - nothing lands on work the session never saw.
   ═════════════════════════════════════════════════ */
(function(){
  if(window.__devRepoOn) return; window.__devRepoOn = true;
  const tr = (s) => (typeof T === 'function' ? T(s) : s);
  const fill = (s, ...v) => v.reduce((o, x, i) => o.replace('{' + i + '}', x), tr(s));
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if(cls) n.className = cls; if(text != null) n.textContent = String(text); return n; };
  /* A content fingerprint: enough to tell "changed since it was opened". */
  const sum = (s) => { s = String(s); let h = 0x811c9dc5; for(let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16) + ':' + s.length; };
  try{ window._devRepoSum = sum; }catch(e){}
  const ghIcon = () => {
    const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg');
    s.setAttribute('width', '15'); s.setAttribute('height', '15'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.9'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
    for(const d of ['M6 3v12', 'M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', 'M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', 'M18 9a9 9 0 0 1-9 9']){ const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); s.appendChild(p); }
    return s;
  };
  async function api(path, body){
    let r, d;
    try{ r = await AMV_API._fetch(path, { method: 'POST', body: JSON.stringify(body), timeout: 120000 }); d = await r.json().catch(() => ({})); }
    catch(e){ throw new Error(tr('GitHub could not be reached. Nothing was opened.')); }
    if(!r.ok || !d.ok) throw new Error(String(d.message || d.error || tr('GitHub could not be reached. Nothing was opened.')));
    return d;
  }
  function pickBranch(repo, names, def){
    return new Promise((resolve) => {
      let settled = false; const finish = (v) => { if(settled) return; settled = true; resolve(v); };
      _ghModal(fill('Which branch of {0}?', repo),
        '<p class="ob-sub">' + escH(tr('The files open as they are on this branch now. Sending back later makes a new branch from the same point.')) + '</p>'
        + '<div class="dev-repo-br"></div>'
        + '<div class="ghp-acts"><button class="btn bs" id="ghp-no" type="button">' + escH(tr('Cancel')) + '</button><button class="btn bp" id="ghp-go" type="button">' + escH(tr('Open')) + '</button></div>',
        (root) => {
          const host = root.querySelector('.dev-repo-br');
          const sel = mk('select', 'dvi-sel'); sel.id = 'dev-repo-branch'; sel.setAttribute('aria-label', tr('Branch'));
          names.forEach(n => { const o = mk('option', '', n === def ? fill('{0} (default)', n) : n); o.value = n; if(n === def) o.selected = true; sel.appendChild(o); });
          host.appendChild(sel);
          on($('ghp-no'), 'click', () => { closeOvr(); finish(null); });
          on($('ghp-go'), 'click', () => { const v = sel.value; closeOvr(); finish(v); });
          on($('ghp-x'), 'click', () => finish(null));
          try{ onBackdrop($('ghp-bg'), () => finish(null)); }catch(e){}
          setTimeout(() => sel.focus(), 0);
        });
    });
  }
  function load(snap){
    if(_devProjectFiles().length || (_DEV.log && _DEV.log.length)){
      try{ window._wsNew('script'); }catch(e){}
      if(_devProjectFiles().length){ toast(tr('Finish what is running here first, then start from the repository.'), 'info', 5000); return false; }
    }
    const maxFiles = (typeof CTX_MAX_FILES === 'number' ? CTX_MAX_FILES : 100), maxBytes = (typeof DEV_MAX_FILE_BYTES === 'number' ? DEV_MAX_FILE_BYTES : 1e6);
    const sums = {}, notTaken = (snap.skipped || []).slice(), already = Number(snap.skippedCount || 0) - (snap.skipped || []).length;
    let n = 0;
    for(const f of snap.files || []){
      const path = String(f.path || ''), text = String(f.text == null ? '' : f.text);
      if(!path || path.split('/').some(x => x === '..')) continue;
      if(n >= maxFiles){ notTaken.push({ path, why: 'past the limit of what AMV copies' }); continue; }
      if(text.length >= maxBytes){ notTaken.push({ path, why: 'larger than a project file can be' }); continue; }
      _devSetFile(path, text); sums[path] = sum(text); n++;
    }
    _DEV.gh = { repo: snap.repo, ref: snap.ref, base: snap.base, sums };
    _DEV.name = snap.repo.split('/')[1] || snap.repo; _DEV.atHome = false;
    _DEV.activePath = _devEntryFile();
    try{ _devRenderTree(); _devShowActive(); }catch(e){}
    try{ _devPaintPreview(); }catch(e){}
    _devPushSys(fill('Opened {0} on {1} at {2}: {3} files. Ask AMV for a change; sending it back makes a new branch from this commit.', snap.repo, snap.ref, String(snap.base).slice(0, 7), n));
    const more = notTaken.length + Math.max(0, already);
    if(more) _devPushSys(fill('Not opened ({0}): {1}', more, notTaken.slice(0, 5).map(x => x.path + ' - ' + tr(x.why)).join('; ') + (more > 5 ? '; …' : '')));
    _devRenderLog();
    try{ _sessTouch('dev'); }catch(e){}
    paintTag();
    return true;
  }
  let busy = false;
  async function startFromRepo(){
    if(busy) return; busy = true;
    const btn = document.getElementById('dev-repo'); if(btn) btn.setAttribute('aria-busy', 'true');
    try{
      const conn = await _ghConnection();
      if(!conn.ok){ toast(_ghNotReadyMessage(conn.why), 'info', 7000); return; }
      let repos = [];
      try{ repos = await _connActRun('github.repos'); }
      catch(e){ toast(e.message || tr('Could not read your repositories.'), 'error', 6000); return; }
      if(!repos || !repos.length){ toast(tr('No repository on your account can be opened from AMV.'), 'info', 6000); return; }
      const repo = await _devPickRepo(repos, tr('Start from which repository?'));
      if(!repo) return;
      let ref = repo.branch;
      try{
        const b = await api('/v1/github/branches', { repo: repo.full });
        ref = b.default || repo.branch;
        if(Array.isArray(b.branches) && b.branches.length > 1){ ref = await pickBranch(repo.full, b.branches, ref); if(!ref) return; }
      }catch(e){ toast(e.message, 'error', 7000); return; }
      toast(fill('Opening {0}…', repo.full + ' · ' + ref), 'info', 4000);
      let snap;
      try{ snap = await api('/v1/github/snapshot', { repo: repo.full, ref }); }
      catch(e){ toast(e.message, 'error', 8000); return; }
      if(load(snap)) toast(fill('{0} is open.', snap.repo), 'success', 4000);
    } finally { busy = false; if(btn) btn.removeAttribute('aria-busy'); }
  }
  try{ window._devStartFromRepo = startFromRepo; }catch(e){}

  /* Which repository this session came from, beside Library. */
  function paintTag(){
    const left = document.querySelector('#dev-shell .dev-bar-l'); if(!left) return;
    let tag = document.getElementById('dev-repo-tag');
    const g = _DEV.gh;
    if(!g || !g.repo){ if(tag) tag.remove(); return; }
    if(!tag){ tag = mk('span', 'dev-repo-tag'); tag.id = 'dev-repo-tag'; left.appendChild(tag); }
    tag.replaceChildren(ghIcon(), mk('span', 'dev-repo-tag-t', g.repo + ' · ' + g.ref));
    tag.title = fill('Started from {0} on {1} at {2}', g.repo, g.ref, String(g.base).slice(0, 7));
  }
  function decorate(){
    const left = document.querySelector('#dev-shell .dvi-l');
    if(left && !document.getElementById('dev-repo')){
      const b = mk('button', 'dev-repo'); b.type = 'button'; b.id = 'dev-repo';
      b.setAttribute('aria-label', tr('Start from a GitHub repository')); b.title = tr('Start from a GitHub repository');
      b.append(ghIcon(), mk('span', '', tr('Repository')));
      b.addEventListener('click', startFromRepo);
      const add = left.querySelector('.dev-addwrap'); if(add) add.after(b); else left.prepend(b);
    }
    const menu = document.getElementById('dev-add-menu');
    if(menu && !menu.querySelector('[data-add-gh]')){
      const m = mk('button'); m.type = 'button'; m.setAttribute('data-add-gh', '1');
      m.append(mk('b', '', tr('GitHub repository')), mk('span', '', tr('Its files at a branch, sent back as a new branch')));
      m.addEventListener('click', (e) => { e.stopPropagation(); menu.style.display = 'none'; startFromRepo(); });
      menu.appendChild(m);
      /* Your own computer, from here rather than from a button over the box. */
      const pc = mk('button'); pc.type = 'button'; pc.setAttribute('data-add-pc', '1');
      pc.append(mk('b', '', tr('Your computer')), mk('span', '', tr('AMV works in a folder on it')));
      pc.addEventListener('click', (e) => { e.stopPropagation(); menu.style.display = 'none';
        try{ _connMachineOpen = true; }catch(e){ /* the panel opens closed instead */ }
        setTab('integrations');
        setTimeout(() => { const d = document.querySelector('details.conn-machine'); if(d){ d.open = true; d.scrollIntoView({ block: 'start' }); } }, 250);
      });
      menu.appendChild(pc);
    }
    paintTag();
    paintEnv();
  }
  /* WHERE THIS RUNS, ABOVE THE BOX (owner, Dec 15, queue 34), once it is
     somewhere that matters: your own computer and which folder, or AMV's cloud
     computer - and the repository and branch when the session came from one.
     With nothing connected there is no row: it said "Run on your computer",
     which the owner took off the screen (Dec 21). Connecting one is in the
     plus menu and on Connections; where each turn ran is said on that turn
     (A072, _devFold). */
  function paintEnv(){
    const box = document.querySelector('#dev-shell .dev-chat-pane > .dev-input'); if(!box) return;
    let row = document.getElementById('dev-env-row');
    if(!bridgeLocal() && !BRIDGE.cloud){ if(row) row.remove(); return; }
    if(!row){
      row = mk('div', 'dev-env-row'); row.id = 'dev-env-row';
      const b = mk('span', 'dev-env'); b.id = 'dev-env';
      row.appendChild(b);
    }
    if(row.nextElementSibling !== box) box.before(row);
    const b = row.firstChild, g = _DEV.gh, cloud = !!BRIDGE.cloud;
    const folder = String(BRIDGE.folder || '').split(/[\\/]/).filter(Boolean).pop() || '';
    const where = cloud ? tr('AMV’s cloud computer') : folder ? fill('Your computer · {0}', folder) : tr('Your computer');
    const ns = 'http://www.w3.org/2000/svg', ic = document.createElementNS(ns, 'svg');
    ic.setAttribute('width', '14'); ic.setAttribute('height', '14'); ic.setAttribute('viewBox', '0 0 24 24'); ic.setAttribute('aria-hidden', 'true'); ic.setAttribute('fill', 'none'); ic.setAttribute('stroke', 'currentColor'); ic.setAttribute('stroke-width', '1.9'); ic.setAttribute('stroke-linecap', 'round'); ic.setAttribute('stroke-linejoin', 'round');
    const d = document.createElementNS(ns, 'path'); d.setAttribute('d', cloud ? 'M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 0 0 4.5 13 3 3 0 0 0 6 19z' : 'M3 5h18v11H3zM8 20h8M12 16v4'); ic.appendChild(d);
    const parts = [ic, mk('span', 'dev-env-w', where)];
    if(g && g.repo) parts.push(mk('span', 'dev-env-r', g.repo + ' · ' + g.ref));
    b.replaceChildren(...parts);
    b.title = where;
  }
  try{ window._devPaintEnv = paintEnv; }catch(e){}
  const render0 = window.renderCodeView;
  if(typeof render0 === 'function'){
    window.renderCodeView = function(){ const r = render0.apply(this, arguments); try{ decorate(); }catch(e){ console.error('[AMV] repository control', e); } try{ _devViewKeep(); _devSavedPaint(); }catch(e){} return r; };
  }
  try{ decorate(); }catch(e){}

  /* Sending back from a session that started from a repository. */
  const push0 = window._devPushToGitHubInner;
  if(typeof push0 === 'function'){
    window._devPushToGitHubInner = async function(paths, given, say){
      const g = _DEV.gh;
      if(given || !g || !g.base || !g.sums) return push0.apply(this, arguments);
      const files = [], deletes = [];
      for(const p of paths){ const f = _DEV.project[p]; if(f && g.sums[p] !== sum(f.content)) files.push({ path: p, content: f.content }); }
      for(const p of Object.keys(g.sums)) if(!_DEV.project[p]) deletes.push(p);
      if(!files.length && !deletes.length){ toast(fill('Nothing has changed since {0} was opened.', g.repo), 'info', 5000); return; }
      const conn = await _ghConnection();
      if(!conn.ok){ toast(_ghNotReadyMessage(conn.why), 'info', 7000); return; }
      const branch = _ghBranchName();
      const rows = files.map(f => '<li class="ghp-f"><span class="ghp-p">' + escH(f.path) + '</span><span class="ghp-n">' + escH(g.sums[f.path] ? tr('changed') : tr('new')) + '</span></li>').join('')
        + deletes.map(p => '<li class="ghp-f"><span class="ghp-p">' + escH(p) + '</span><span class="ghp-n">' + escH(tr('removed')) + '</span></li>').join('');
      _ghModal(fill('Send {0} changes to {1}?', files.length + deletes.length, g.repo),
        '<p class="ob-sub">' + escH(tr('AMV creates a NEW branch from the commit this session started from. Nothing is merged - a pull request is how you decide that.')) + '</p>'
        + '<div class="ghp-meta"><b>' + escH(g.repo) + '</b><span>' + escH(tr('branch')) + ' <code>' + escH(branch) + '</code> ' + escH(tr('from')) + ' <code>' + escH(String(g.base).slice(0, 7)) + '</code></span></div>'
        + '<ul class="ghp-l">' + rows + '</ul>'
        + '<div class="ghp-acts"><button class="btn bs" id="ghp-no" type="button">' + escH(tr('Cancel')) + '</button><button class="btn bp" id="ghp-go" type="button">' + escH(tr('Send')) + '</button></div>',
        () => {
          on($('ghp-no'), 'click', closeOvr);
          on($('ghp-go'), 'click', async () => {
            closeOvr();
            const tell = say || ((m) => { _DEV.log.push(m); _devRenderLog(); });
            try{
              const r = await _connActRun('github.push', { repo: g.repo, base: g.ref, branch, baseSha: g.base,
                message: fill('Changes from AMV Coding ({0} files)', files.length + deletes.length), files, deletes });
              tell({ role: 'ai', text: fill('Sent {0} changes to **{1}** on branch `{2}`, built on {3}. Nothing was merged - open a pull request when you want it to land.', files.length + deletes.length, r.repo, r.branch, String(g.base).slice(0, 7)),
                gh: { repo: r.repo, branch: r.branch, base: g.ref, url: r.url } });
            }catch(e){
              tell({ role: 'ai', text: '', _snag: (e && e.message) || tr('The changes could not be sent. Nothing was changed on GitHub.') });
            }
          });
        });
    };
  }

  if(!document.getElementById('dev-repo-css')){
    const st = document.createElement('style'); st.id = 'dev-repo-css';
    st.textContent = [
      '#dev-shell .dev-repo{display:inline-flex;align-items:center;gap:6px;min-height:34px;padding:0 var(--sp-3);border:1px solid var(--bd);border-radius:var(--r-pill);background:none;color:var(--mu);font:inherit;font-size:var(--t-sm);cursor:pointer;white-space:nowrap}',
      '#dev-shell .dev-repo:hover{color:var(--tx);background:var(--s2)}',
      '#dev-shell .dev-repo:focus-visible{outline:2px solid var(--accent);outline-offset:2px}',
      '#dev-shell .dev-repo[aria-busy="true"]{opacity:.6;cursor:progress}',
      '#dev-shell:not(.dev-blank) .dev-repo{display:none}',
      '#dev-shell .dev-repo-tag{display:inline-flex;align-items:center;gap:6px;min-width:0;max-width:280px;margin-left:var(--sp-2);padding:0 var(--sp-2);min-height:28px;border:1px solid var(--bd);border-radius:var(--r-pill);color:var(--mu);font-size:var(--t-xs)}',
      '#dev-shell .dev-repo-tag-t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dev-repo-br{margin:var(--sp-3) 0}',
      '.dev-repo-br select{width:100%}',
      '@media (max-width:1024px){#dev-shell .dev-repo{justify-content:center;width:34px;padding:0}#dev-shell .dev-repo span{display:none}}',
      '@media (pointer:coarse){#dev-shell .dev-repo{min-height:44px;min-width:44px}}'
    ].join('\n');
    document.head.appendChild(st);
  }
})();

/* FIND IN PROJECT (Dec 12, research F034). Every file of the open project,
   searched for the words typed (case-insensitive) or, between slashes, a
   pattern; each hit is its file, its line and that line, and opens the file
   there. The header says what was searched: the project as it is now, and
   the repository commit it came from when it came from one. */
(function(){
  const MAX = 200;
  /* @name: where a name is DEFINED, not every place it is mentioned (Dec 12,
     research F035). By pattern per kind of file - not a parser - so the
     dialog says "definitions". */
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function defs(name){
    const n = esc(name), out = [];
    const by = {
      js: [new RegExp('\\b(?:function\\*?|class)\\s+' + n + '\\b'), new RegExp('\\b(?:const|let|var)\\s+' + n + '\\s*='), new RegExp('^\\s*(?:async\\s+)?' + n + '\\s*\\([^)]*\\)\\s*\\{'), new RegExp('\\b' + n + '\\s*:\\s*(?:async\\s*)?(?:function|\\()')],
      py: [new RegExp('^\\s*(?:async\\s+)?def\\s+' + n + '\\b'), new RegExp('^\\s*class\\s+' + n + '\\b'), new RegExp('^' + n + '\\s*=')],
      css: [new RegExp('[.#]' + n + '(?![\\w-])[^{]*\\{')],
      html: [new RegExp('\\bid=["\']' + n + '["\']')],
    };
    const kind = (p) => /\.(m?js|cjs|jsx|ts|tsx)$/i.test(p) ? 'js' : /\.py$/i.test(p) ? 'py' : /\.(css|scss)$/i.test(p) ? 'css' : /\.html?$/i.test(p) ? 'html' : '';
    for (const p of Object.keys(_DEV.project || {}).sort()) {
      const k = kind(p); if (!k) continue;
      const lines = String((_DEV.project[p] || {}).content || '').split('\n');
      for (let i = 0; i < lines.length && out.length < MAX; i++) if (by[k].some(re => re.test(lines[i]))) out.push({ p, n: i + 1, t: lines[i].trim().slice(0, 200) });
    }
    return { hits: out.map(h => ({ ...h, d: 1 })), files: new Set(out.map(h => h.p)).size, defs: true };
  }
  /* ...and where it is USED (research F035: "every mention", not only the
     definition): each place the name stands as code, read with the same
     tokenizer that colours code (code-colour.js), so a mention inside a
     string or a comment is not counted, and a definition is not counted
     twice. JavaScript, TypeScript and Python; a CSS class or id is used where
     an HTML class or id attribute names it. */
  function uses(name, d){
    /* Not after a dot: `item.price` is a property, not a use of a name. */
    const out = [], seen = new Set(d.hits.map(h => h.p + ':' + h.n)), word = new RegExp('(^|[^\\w$.])' + esc(name) + '(?![\\w$-])');
    /* A name defined only as a CSS class or id is used only where HTML names it. */
    const styleOnly = d.hits.length > 0 && d.hits.every(h => /\.(css|scss|html?)$/i.test(h.p));
    const lang = (p) => /\.(m?js|cjs|jsx)$/i.test(p) ? 'js' : /\.tsx?$/i.test(p) ? 'ts' : /\.py$/i.test(p) ? 'py' : /\.html?$/i.test(p) ? 'html' : '';
    const tok = window._codeTokens;
    for (const p of Object.keys(_DEV.project || {}).sort()) {
      const L = lang(p); if (!L || out.length >= MAX || (styleOnly && L !== 'html')) continue;
      const text = String((_DEV.project[p] || {}).content || ''), lines = text.split('\n');
      const hit = new Set();
      if (L === 'html') {
        lines.forEach((ln, i) => { for (const m of ln.matchAll(/\b(?:class|id)\s*=\s*["']([^"']*)["']/gi)) if (m[1].split(/\s+/).includes(name)) hit.add(i); });
      } else if (typeof tok === 'function') {
        let toks = null; try { toks = tok(text, L); } catch (e) { toks = null; }
        if (!toks) continue;
        let line = 0;
        for (const [cls, t] of toks) {
          if (cls !== 't-str' && cls !== 't-com') t.split('\n').forEach((part, k) => { if (word.test(part)) hit.add(line + k); });
          /* Inside a template string, the ${...} parts are code. */
          else if (cls === 't-str' && t[0] === '`') {
            let depth = 0, from = -1, ln = line;
            for (let i = 0; i < t.length; i++) {
              if (t[i] === '\n') ln++;
              if (depth === 0 && t[i] === '$' && t[i + 1] === '{') { depth = 1; from = i + 2; i++; continue; }
              if (depth > 0) { if (t[i] === '{') depth++; else if (t[i] === '}' && --depth === 0 && word.test(t.slice(from, i))) hit.add(ln); }
            }
          }
          line += (t.match(/\n/g) || []).length;
        }
      }
      for (const i of [...hit].sort((a, b) => a - b)) { if (out.length >= MAX) break; if (!seen.has(p + ':' + (i + 1))) out.push({ p, n: i + 1, t: lines[i].trim().slice(0, 200) }); }
    }
    return out;
  }
  function search(q){
    if (/^@[A-Za-z_$][\w$-]*$/.test(q)) { const d = defs(q.slice(1)), u = uses(q.slice(1), d); return { hits: d.hits.concat(u), defN: d.hits.length, useN: u.length, files: new Set(d.hits.concat(u).map(h => h.p)).size, defs: true }; }
    const files = Object.keys(_DEV.project || {}).sort(), hits = [];
    let re = null, m = /^\/(.+)\/([a-z]*)$/.exec(q);
    try { re = m ? new RegExp(m[1], m[2].replace(/[^imsu]/g, '').replace('i', '') + 'i') : null; } catch (e) { return { bad: true, hits }; }
    const low = q.toLowerCase();
    for (const p of files) {
      const lines = String((_DEV.project[p] || {}).content || '').split('\n');
      for (let i = 0; i < lines.length && hits.length < MAX; i++) {
        const L = lines[i];
        if (re ? re.test(L) : L.toLowerCase().indexOf(low) >= 0) hits.push({ p, n: i + 1, t: L.trim().slice(0, 200) });
      }
      if (hits.length >= MAX) break;
    }
    return { hits, files: new Set(hits.map(h => h.p)).size };
  }
  function openAt(p, n){
    _DEV.activePath = p;
    try {
      const sh = document.getElementById('dev-shell');
      const t = sh && sh.classList.contains('dev-tx') && !(sh.classList.contains('dev-tx-open') && _DEV.txPanel === 'code') ? sh.querySelector('.dev-tx-b[data-tx="code"]') : document.getElementById('dev-tab-code');
      if (t) t.click();
    } catch (e) { /* the file is still made the open one below */ }
    _devRenderTree(); _devShowActive();
    /* After the panel has drawn: opening it redraws the editor. */
    setTimeout(() => {
      const ed = document.getElementById('dev-code-ed'); if (!ed || _DEV.activePath !== p) return;
      const lines = ed.value.split('\n'), start = lines.slice(0, n - 1).join('\n').length + (n > 1 ? 1 : 0);
      ed.focus(); ed.setSelectionRange(start, start + (lines[n - 1] || '').length);
      const lh = parseFloat(getComputedStyle(ed).lineHeight) || 18; ed.scrollTop = Math.max(0, (n - 4) * lh);
    }, 80);
  }
  window._devFind = function(){
    if (!Object.keys(_DEV.project || {}).length) { toast(T('There are no files to search yet.'), 'info', 3500); return; }
    _ghModal(T('Find in project'), '', (root) => {
      const ob = root.querySelector('.ob'); if (!ob) return;
      ob.classList.add('dev-find-ob');
      const where = _DEV.gh && _DEV.gh.base ? T('Searches the project as it is now: {0} at commit {1}, with your changes.').replace('{0}', _DEV.gh.repo).replace('{1}', String(_DEV.gh.base).slice(0, 7))
        : T('Searches the project as it is now.');
      const sub = document.createElement('p'); sub.className = 'ob-sub'; sub.textContent = where; ob.appendChild(sub);
      const inp = document.createElement('input'); inp.className = 'inp dev-find-in'; inp.id = 'dev-find-in'; inp.type = 'search';
      inp.placeholder = T('Words, /a pattern/, or @name for where it is defined and used'); inp.setAttribute('aria-label', T('Find in project')); inp.autocomplete = 'off'; inp.spellcheck = false;
      ob.appendChild(inp);
      const n = document.createElement('p'); n.className = 'dev-find-n'; n.setAttribute('role', 'status'); ob.appendChild(n);
      const list = document.createElement('ol'); list.className = 'dev-find-list'; list.setAttribute('data-no-i18n', ''); ob.appendChild(list);
      let tmr = 0;
      const run = async () => {
        const q = inp.value.trim(); list.replaceChildren();
        if (!q) { n.textContent = ''; return; }
        /* Uses are read with the code tokenizer, fetched the first time. */
        if (q[0] === '@' && typeof window._codeTokens !== 'function') await _lazyLoad('code-colour.js', () => typeof window._codeTokens === 'function');
        if (inp.value.trim() !== q) return;
        const r = search(q);
        if (r.bad) { n.textContent = T('That pattern is not valid.'); return; }
        n.textContent = !r.hits.length ? (r.defs ? T('Not defined or used in this project.') : T('Nothing found.'))
          : (r.defs ? T('{0} definitions and {2} uses in {1} files').replace('{0}', r.defN).replace('{2}', r.useN) : T('{0} lines in {1} files').replace('{0}', r.hits.length + (r.hits.length >= MAX ? '+' : ''))).replace('{1}', r.files);
        for (const h of r.hits) {
          const li = document.createElement('li'); const b = document.createElement('button'); b.type = 'button'; b.className = 'dev-find-hit';
          const w = document.createElement('span'); w.className = 'dev-find-at'; w.textContent = h.p + ':' + h.n + (r.defs ? ' · ' + (h.d ? T('defined') : T('used')) : '');
          const c = document.createElement('code'); c.textContent = h.t;
          b.append(w, c); b.addEventListener('click', () => { closeOvr(); openAt(h.p, h.n); });
          li.appendChild(b); list.appendChild(li);
        }
      };
      inp.addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(run, 120); });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const f = list.querySelector('.dev-find-hit'); if (f) f.click(); } });
      setTimeout(() => inp.focus(), 0);
    });
  };
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'F' || e.key === 'f') && document.getElementById('dev-shell') && !document.querySelector('#ovr.on')) { e.preventDefault(); window._devFind(); }
  });
})();

/* ITS CHECKS, AS GITHUB REPORTS THEM (Dec 12, research F039). Read every 30
   seconds for up to 20 minutes; the status line follows them and the log
   says once how they ended. "No checks" is said only after two minutes of
   none, because GitHub takes a moment to queue them. */
window._devWatchChecks = async function _devWatchChecks(gh, stat){
  const t0=Date.now(); let last='';
  for(let n=0; Date.now()-t0 < 20*60000; n++){
    await new Promise(r=>setTimeout(r, n ? 30000 : 5000));
    let c; try{ c=await _connActRun('github.checks', { repo: gh.repo, ref: gh.branch }); }catch(e){ c=null; }
    if(!c){ if(n>2) break; continue; }
    if(c.state==='none' && Date.now()-t0 < 120000) continue;
    const line = c.state==='passing' ? T('All {0} checks passed.').replace('{0}', c.total)
      : c.state==='failing' ? T('{0} of {1} checks failed:').replace('{0}', c.failed.length).replace('{1}', c.total)+' '+c.failed.join(', ')+'.'
      : c.state==='running' ? T('Checks running: {0} of {1} still going.').replace('{0}', c.running).replace('{1}', c.total)
      : T('This repository runs no checks on this branch.');
    if(stat && stat.isConnected) stat.textContent = line;
    if(c.state!=='running'){ if(line!==last){ _DEV.log.push({ role:'ai', text: line+(c.state==='failing'?' '+c.url:'') }); _devRenderLog(); } return c; }
    last=line;
  }
  _DEV.log.push({ role:'ai', text: T('AMV stopped watching the checks; open the pull request to see them.') }); _devRenderLog();
  return null;
}

/* CODE VIEW: THE LIST, THEN A FILE (owner, Dec 13, queue item 4). With many
   files the panel was a narrow column of cut-off paths beside the code. Now
   pressing Code shows every file across the panel - its name first, its
   folder quietly after - and choosing one opens its code in the same place,
   with "Files" to go back to the list. A project of one file opens straight
   to it. The page's own list and file drawers are wrapped, not rewritten, so
   everything that already calls them (a build, an upload, Find) keeps working. */
;(function(){
  if(window._cvWrapped) return;
  window._cvWrapped = true;
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if(cls) e.className = cls; if(text != null) e.textContent = text; return e; };
  const layout = () => document.querySelector('#dev-code-body .dev-code-layout');
  const many = () => _devProjectFiles().length > 1;
  const paint = () => {
    const l = layout(); if(!l) return;
    const list = _DEV.cvMode !== 'file' && many();
    l.classList.toggle('cv-list', list); l.classList.toggle('cv-file', !list);
  };
  const decorate = () => {
    document.querySelectorAll('#dev-tree .dev-tree-f').forEach(f => {
      if(f.dataset.cv) return;
      f.dataset.cv = '1';
      const p = decodeURIComponent(f.dataset.path || ''), i = p.lastIndexOf('/');
      const txt = [...f.childNodes].find(n => n.nodeType === 3);
      if(txt) txt.replaceWith(mk('span', 'cv-name', p.slice(i + 1)), mk('span', 'cv-dir', i > 0 ? p.slice(0, i) : ''));
      f.setAttribute('role', 'button'); f.tabIndex = 0; f.setAttribute('aria-label', p);
    });
  };
  const back = () => {
    const h = document.querySelector('#dev-code-main .dev-code-h');
    if(!h || !many() || h.querySelector('.cv-back')) return;
    const b = mk('button', 'cv-back'); b.type = 'button';
    /* The arrow is drawn, not typed: AMV's icons are SVG, and a typed arrow
       depends on the device having a font with it. */
    const NS = 'http://www.w3.org/2000/svg', ic = document.createElementNS(NS, 'svg');
    [['width','14'],['height','14'],['viewBox','0 0 24 24'],['fill','none'],['stroke','currentColor'],['stroke-width','2'],['stroke-linecap','round'],['stroke-linejoin','round'],['aria-hidden','true']].forEach(([k, v]) => ic.setAttribute(k, v));
    const pa = document.createElementNS(NS, 'path'); pa.setAttribute('d', 'M19 12H5M12 19l-7-7 7-7'); ic.appendChild(pa);
    b.append(ic, mk('span', '', T('Files')));
    b.setAttribute('aria-label', T('Back to the list of files'));
    b.addEventListener('click', () => {
      _DEV.cvMode = 'list'; paint();
      const on = document.querySelector('#dev-tree .dev-tree-f.on') || document.querySelector('#dev-tree .dev-tree-f');
      if(on){ try{ on.focus(); on.scrollIntoView({ block: 'nearest' }); }catch(e){} }
    });
    h.insertBefore(b, h.firstChild);
  };
  /* Copy is the usual icon - two overlapping squares - not the word (owner,
     Dec 13, queue item 6), and it says it worked with a check for a moment.
     The page's own button is replaced, not relabelled: its handler writes the
     words "copied" and "copy" back into it. */
  const ico = (d) => { const NS = 'http://www.w3.org/2000/svg', v = document.createElementNS(NS, 'svg');
    [['width','16'],['height','16'],['viewBox','0 0 24 24'],['fill','none'],['stroke','currentColor'],['stroke-width','2'],['stroke-linecap','round'],['stroke-linejoin','round'],['aria-hidden','true']].forEach(([k, x]) => v.setAttribute(k, x));
    d.forEach(([t, a]) => { const e = document.createElementNS(NS, t); for(const k in a) e.setAttribute(k, a[k]); v.appendChild(e); }); return v; };
  const COPY = [['rect', { x: 9, y: 9, width: 12, height: 12, rx: 2 }], ['path', { d: 'M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1' }]];
  const DONE = [['path', { d: 'M20 6 9 17l-5-5' }]];
  const FIND = [['circle', { cx: 11, cy: 11, r: 7 }], ['path', { d: 'm20 20-3.5-3.5' }]];
  /* Find is in the list's header; with the list out of the way while a file
     is open, the file's own bar carries it too, so it is one press away in
     both views. */
  const findIcon = () => {
    const h = document.querySelector('#dev-code-main .dev-code-h');
    if(!h || h.querySelector('.cv-find') || typeof window._devFind !== 'function') return;
    const b = mk('button', 'cv-ic cv-find'); b.type = 'button';
    b.setAttribute('aria-label', T('Find in project')); b.title = T('Find in project'); b.appendChild(ico(FIND));
    b.addEventListener('click', () => window._devFind());
    const c = h.querySelector('.cv-copy'); if(c) c.before(b); else h.appendChild(b);
  };
  const copyIcon = () => {
    document.querySelectorAll('#dev-code-body .dev-code-h .dev-copy').forEach(old => {
      const b = mk('button', 'cv-ic cv-copy'); b.type = 'button';
      b.setAttribute('aria-label', T('Copy')); b.title = T('Copy'); b.appendChild(ico(COPY));
      b.addEventListener('click', async () => {
        const text = (document.getElementById('dev-code-ed') || {}).value ?? decodeURIComponent(old.dataset.code || '');
        try { await navigator.clipboard.writeText(text); } catch (e) { toast(T('Copying was blocked by the browser. Select the code and copy it yourself.'), 'error', 5000); return; }
        b.classList.add('done'); b.replaceChildren(ico(DONE)); b.setAttribute('aria-label', T('Copied'));
        setTimeout(() => { if(b.isConnected){ b.classList.remove('done'); b.replaceChildren(ico(COPY)); b.setAttribute('aria-label', T('Copy')); } }, 1400);
      });
      old.replaceWith(b);
    });
    findIcon();
  };
  const tree0 = window._devRenderTree, show0 = window._devShowActive;
  if(typeof tree0 === 'function') window._devRenderTree = function(){ const r = tree0.apply(this, arguments); try{ decorate(); paint(); }catch(e){ /* the list is drawn; only its looks are missing */ } return r; };
  /* Pressing Code shows the list; anything else that opens a file - a click
     on it, Find, AMV opening what it changed - shows that file. */
  let listing = false;
  if(typeof show0 === 'function') window._devShowActive = function(){ if(!listing) _DEV.cvMode = 'file'; const r = show0.apply(this, arguments); try{ back(); copyIcon(); paint(); }catch(e){ /* the file is drawn; only the way back is missing */ } return r; };
  /* Choosing a file opens it; pressing Code shows the list. Caught before the
     page's own handlers run, so the state is right when they draw. */
  /* Only a press by a person means "show me the list": Find and AMV's own
     steps switch to the Code tab by clicking it in code, and they are there
     to show a file. A project of one file has no list: its file opens. */
  const one = () => { const f = _devProjectFiles(); if(f.length === 1){ if(_DEV.activePath !== f[0]) _DEV.activePath = f[0]; _DEV.cvMode = 'file'; show0 && show0(); back(); copyIcon(); paint(); } };
  document.addEventListener('click', (e) => {
    const t = e.target && e.target.closest ? e.target : null; if(!t) return;
    if(t.closest('#dev-tree [data-path]')) _DEV.cvMode = 'file';
    else if(e.isTrusted && t.closest('#dev-tab-code, .dev-tx-b[data-tx="code"]')){
      _DEV.cvMode = 'list'; listing = true;
      setTimeout(() => { listing = false; if(many()){ _DEV.cvMode = 'list'; paint(); } else one(); }, 0);
    }
  }, true);
  document.addEventListener('keydown', (e) => {
    const f = e.target && e.target.closest && e.target.closest('#dev-tree .dev-tree-f');
    if(f && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); f.click(); setTimeout(() => { const b = document.querySelector('#dev-code-main .cv-back'); if(b) b.focus(); }, 0); }
  });
})();

/* Moved here from the page (Dec 16): only this view draws the composer bar. */
function _devComposerBarHTML(){
  const mode = _devApplyMode();
  const eff = _devEffort();
  const effOpts = '<option value=""' + (eff ? '' : ' selected') + '>Effort: engine default</option>'
    + _DEV_EFFORTS.map(([v, label]) => {
        /* The steps that cost more are the ones a plan can withhold, and
           each says which plan it needs. Quick and Balanced are always
           selectable because asking for less can only reduce the bill. */
        const locked = !_devEffortAllowed(v);
        return '<option value="' + v + '"' + (v === eff ? ' selected' : '') + (locked ? ' disabled' : '') + '>'
          + 'Effort: ' + label + (locked ? ' · ' + _DEV_EFFORT_PLAN[v] : '') + '</option>';
      }).join('');
  return '<div class="dvi-bar">'
    + '<div class="dvi-l">'
      + '<div class="dev-addwrap">'
        + '<button class="dvi-plus" id="dev-add" type="button" aria-label="Add files, a folder or a .zip" aria-haspopup="true" aria-expanded="false" title="Add files, a folder or a .zip">'
          + '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>'
        + '</button>'
        + '<div class="dev-add-menu" id="dev-add-menu" style="display:none">'
          + '<button data-add="files" type="button"><b>Files or a .zip</b><span>A few files, or a whole project zipped</span></button>'
          + '<button data-add="folder" type="button"><b>Folder</b><span>A whole project</span></button>'
          + '<button data-add="connect" type="button"><b>Connect folder</b><span>Also save edits back &middot; Chrome/Edge</span></button>'
        + '</div>'
      + '</div>'
      + '<button class="dvi-optbtn" id="dev-opts" type="button" aria-expanded="false" aria-controls="dev-apply-mode dev-model dev-effort">'
        + '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="9" cy="7" r="2.2" fill="var(--s1)"/><circle cx="15" cy="17" r="2.2" fill="var(--s1)"/></svg>'
        + '<span>Settings</span></button>'
      + '<select id="dev-apply-mode" class="dvi-sel" aria-label="What happens to the changes">'
        + '<option value="ask"' + (mode === 'ask' ? ' selected' : '') + '>Ask before changes</option>'
        + '<option value="auto"' + (mode === 'auto' ? ' selected' : '') + '>Apply automatically</option>'
      + '</select>'
    + '</div>'
    + '<div class="dvi-r">'
      + '<span class="dvi-busy" id="dev-busy" role="status" aria-live="polite" hidden>'
        + '<span class="dvi-spin" aria-hidden="true"></span><span class="dvi-busy-t"></span></span>'
      + _sectionModelSelect('code', 'dev-model')
      + '<select id="dev-effort" class="dvi-sel" aria-label="How hard the engine thinks">' + effOpts + '</select>'
      + '<button class="dev-send" id="dev-send" type="button" title="Build (Enter)" aria-label="Build">'
        + '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>'
      + '</button>'
      /* Hidden until a turn is running, and it REPLACES Send rather than
         sitting beside it: a Send button that does nothing while AMV works is
         a control lying about being available. */
      + _agentStopBtnHTML()
    + '</div>'
  + '</div>';
}
try{ window._devComposerBarHTML=_devComposerBarHTML; }catch(e){}

/* HOW A PROJECT WAS BEING LOOKED AT COMES BACK WITH IT (Build 26 A080).
   The open file and panel were already saved; the place in the conversation
   and the split were not, so reopening a project put you at the bottom of
   its conversation in the last project's split. _DEV.view is saved with the
   project (03-sessions); this keeps it current and, once after a project is
   reopened, puts it back. */
function _devViewKeep(){
  const v = _DEV.view || (_DEV.view = {});
  const sh = $('dev-shell'), lg = $('dev-log'), dv = $('dev-split');
  if(!sh || !lg) return;
  _devNotes();
  if(!lg._viewBound){
    lg._viewBound = 1;
    let q = 0;
    lg.addEventListener('scroll', () => { if(q) return; q = requestAnimationFrame(() => { q = 0;
      (_DEV.view || (_DEV.view = {})).y = lg.scrollHeight - lg.scrollTop - lg.clientHeight < 8 ? -1 : Math.round(lg.scrollTop); }); }, { passive: true });
    const keepSplit = () => { const n = parseFloat(getComputedStyle(sh).getPropertyValue('--dev-split')); if(isFinite(n)) (_DEV.view || (_DEV.view = {})).split = n; };
    if(dv){ dv.addEventListener('pointerup', keepSplit); dv.addEventListener('keyup', keepSplit); }
  }
  if(!v.back) return;
  delete v.back;
  if(v.split){ _splitApply('dev-shell', v.split); sh.classList.add('dev-split-own'); }
  if(typeof v.y === 'number' && v.y >= 0) requestAnimationFrame(() => { lg.scrollTop = v.y; });
}

/* WHAT OF THIS PROJECT IS NOT ON THE SCREEN, SAID ABOVE IT. Its files, when
   they are still being read, are on another device, or could not be read; and
   the turns before the ones shown (Build 26 A083) - with a way to show the
   ones this device kept, and a count of any it did not. Nothing is said while
   that is still being looked up: "not kept", then a button, is a wrong answer
   first. */
function _devNotes(){
  const lg = $('dev-log'); if(!lg) return;
  const rows = [], id = _activeSession.dev;
  if(_DEV.filesAt === 'reading') rows.push([T('Opening this project’s files…')]);
  else if(_DEV.filesAt === 'away') rows.push([T('This project’s files are kept on the device that opened them, so they are not here. Open it on that device, or upload the files again.')]);
  else if(_DEV.filesAt === 'failed') rows.push([T('This project’s files could not be read just now.'), T('Try again'), () => _devReadBack(id)]);
  if((_DEV.older || []).length || (_DEV.logCut > 0 && !_DEV.older && !_DEV.opening)) rows.push(['', T('Show earlier messages'), _devOlderShow]);
  else if(_DEV.logCut > 0 && _DEV.older) rows.push([_devCutText(_DEV.logCut)]);
  let box = document.getElementById('dev-cut');
  if(!rows.length){ if(box) box.remove(); return; }
  if(!box){ box = document.createElement('div'); box.className = 'dev-cut'; box.id = 'dev-cut'; box.setAttribute('role', 'status'); }
  box.replaceChildren(...rows.map(([text, label, go]) => {
    const p = document.createElement('p'); if(text) p.textContent = text + (label ? ' ' : '');
    if(label){ const b = document.createElement('button'); b.type = 'button'; b.className = 'dev-cut-b'; b.textContent = label; b.addEventListener('click', go); p.appendChild(b); }
    return p;
  }));
  if(lg.previousElementSibling !== box) lg.before(box);
}
try{ window._devNotes = _devNotes; }catch(e){}
/* Forty at a time, put above the ones already here without moving what is
   being read. They join the conversation, so the count, the saved session and
   the engine all see one list. */
async function _devOlderShow(){
  if(!_DEV.older){ await _devReadBack(_activeSession.dev); if(!_DEV.older){ toast(T('The earlier messages could not be loaded. Check your connection and try again.'), 'error', 5000); return; } }
  const take = _DEV.older.splice(-DEV_TURNS), lg = $('dev-log');
  if(take.length){
    const add = []; let n = take[0].n;
    for(const t of take){ if(t.n > n) add.push({ role: 'sys', gap: t.n - n }); add.push(t.m); n = t.n + 1; }
    if(_DEV.logCut > n) add.push({ role: 'sys', gap: _DEV.logCut - n });
    _DEV.log = add.concat(_DEV.log); _DEV.logCut = take[0].n;
    if(lg){
      const under = lg.scrollHeight - lg.scrollTop, folds = [..._devFoldOpen];
      _devFoldOpen.clear(); lg._devHtml = null; lg.replaceChildren(); _devRenderLog();
      /* Folds are numbered from the top, so the ones that were open are further down now. */
      const all = [...lg.querySelectorAll('details.dev-fold')], f = all.filter(d => [...lg.children].indexOf(d.closest('[data-k]')) < add.length).length;
      folds.forEach(k => { _devFoldOpen.add(k + f); if(all[k + f]) all[k + f].open = true; });
      lg.scrollTop = lg.scrollHeight - under;
      /* Somewhere to go on from for a keyboard: the first turn just shown. */
      const first = lg.firstElementChild; if(first){ first.tabIndex = -1; first.focus({ preventScroll: true }); }
    }
  }
  _devNotes();
}

/* WHEN IT WAS LAST SAVED, AND WHAT TO DO IF IT WAS NOT (Build 26 A084).
   A full device used to say so once, in a toast, and then every later change
   failed to save in silence. Coding now says when the project was last saved
   on this device; if the last save failed it says so, and offers the
   project's download so nothing has to be lost. */
function _devSavedPaint(){
  const left = document.querySelector('#dev-shell .dev-bar-l'); if(!left) return;
  const sv = window._SAVED || {};
  let el = document.getElementById('dev-saved');
  if(!el){ el = document.createElement('span'); el.id = 'dev-saved'; el.className = 'dev-saved'; el.setAttribute('role', 'status'); left.appendChild(el); }
  el.replaceChildren();
  el.classList.toggle('bad', !!sv.bad);
  if(sv.bad){
    el.appendChild(document.createTextNode(T('Not saved on this device - its storage is full.') + ' '));
    const b = document.createElement('button'); b.type = 'button'; b.className = 'dev-saved-dl'; b.textContent = T('Download it');
    b.addEventListener('click', () => { try{ _devDownloadProject(); }catch(e){} });
    el.appendChild(b);
  } else if(sv.at){
    const m = Math.floor((Date.now() - sv.at) / 60000);
    el.textContent = m < 1 ? T('Saved just now') : m === 1 ? T('Saved 1 minute ago') : T('Saved {0} minutes ago').replace('{0}', Math.min(m, 59) + (m > 59 ? '+' : ''));
  }
}
try{ window._devSavedPaint = _devSavedPaint;
  window.addEventListener('amv:sessions-changed', () => { if(S.tab === 'script') _devSavedPaint(); });
  setInterval(() => { if(S.tab === 'script' && !document.hidden) _devSavedPaint(); }, 30000); }catch(e){}
