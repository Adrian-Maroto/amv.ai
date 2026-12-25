/* ============================================================
   CODE  - AI coding workspace entry
   ============================================================ */
/* WHAT AMV KNOWS ABOUT THIS PROJECT, ON THE SCREEN WHERE IT IS USED.

   Collapsed by default, and absent entirely when there is no connected
   folder, because a memory of nothing is a heading over nothing. The reason
   it is visible at all is that it goes into a prompt: something AMV believes
   about your project that you cannot see and cannot correct is how a helpful
   memory becomes a confidently wrong one. */
function _devRenderProject(){
  const el = $('dev-proj'); if(!el) return;
  try{
    el.innerHTML = (typeof projPanelHTML === 'function') ? projPanelHTML() : '';
    if(typeof projWirePanel === 'function') projWirePanel(el);
  }catch(e){ el.innerHTML = ''; }
}
try{ window._devRenderProject=_devRenderProject; }catch(e){}

// Live build progress - shows Dev writing past a single response's limit.
function _devProgress(p){
  try{
    const el=$('dev-prev-s'); if(!el) return;
    if(p.round>1 || p.truncated){
      el.innerHTML='<span class="dev-gen">'+_tf('Writing… {0} lines', p.lines.toLocaleString(_loc()))+'</span>';
    } else {
      el.innerHTML='<span class="dev-gen">Writing\u2026 '+p.lines.toLocaleString(_loc())+' lines</span>';
    }
  }catch(e){}
}
/* ONE ANSWER TO "IS DEV SHOWING ITS HOME PAGE".

   There were two. renderCodeView decided it when building the markup, and the
   log renderer decided it again on every turn with `!_DEV.log.length` - so the
   moment anything re-rendered the log, the second one overwrote the first.
   That is how "All builds" appeared to do nothing: the flag was set, the view
   was rebuilt correctly, and then the class was recomputed from the log alone
   and put straight back.

   Two places computing the same fact will disagree eventually. This is the
   fact; both ask it. */
function _devIsHome(){
  return !_DEV.log.length || !!_DEV.atHome;
}
try{ window._devIsHome=_devIsHome; }catch(e){}
/* AMV IN VS CODE. The dialog lives in api-keys.js beside the download it
   offers (`_vscDialog`), fetched the first time somebody asks - most people
   never do, so the page does not carry it. */
function _devConnectVSCode(){
  return _apiKeysLoad().then(ok => {
    if(ok && typeof window._vscDialog === 'function'){ window._vscDialog(); return true; }
    toast(T('The extension could not be loaded. Check your connection and try again.'), 'error', 6000);
    return false;
  });
}
const _DEV={ log:[], lang:'js', busy:false, curCode:'', curLang:'', curRun:null,
  // multi-file project: files keyed by path. activePath = file shown in Code pane.
  project:{}, activePath:'', usingWorkspace:false,
  name:'' };   // the project's name - exports and saved files are named after it
// project helpers
function _devProjectFiles(){ return Object.keys(_DEV.project).sort(); }

/* The project name. Everything AMV exports is named after the project rather
   than a generic "file1", so a build you come back to is identifiable. */
function _devProjectName(){
  /* The name belongs to the session (saved with it). A device-wide copy used
     to fill in a NEW session's empty name, so every project took the last
     one's name - in Recents, downloads and its published address. */
  return _DEV.name||'';
}
function _devSetName(name){
  const clean=String(name||'').trim().replace(/[^\w\s-]/g,'').replace(/\s+/g,'-').toLowerCase().slice(0,48);
  if(!clean) return _DEV.name;
  _DEV.name=clean;
  return clean;
}
/* Derive a project name from what the user asked for, the first time they build.
   "build me a portfolio site for a photographer" -> "portfolio-site". */
function _devDeriveName(request){
  if(_devProjectName()) return _DEV.name;
  const t=String(request||'').toLowerCase()
    .replace(/^(build|make|create|write|generate|code)\s+(me\s+)?(a|an|the)?\s*/,'')
    .replace(/\b(app|site|website|page|tool|for|with|that|using|in|please)\b.*$/,'$&');
  const words=(t.match(/[a-z0-9]+/g)||[]).filter(w=>!/^(a|an|the|me|for|with|that|using|in|please|and|to|of)$/.test(w));
  const name=words.slice(0,3).join('-')||'project';
  return _devSetName(name);
}
window._devProjectName=_devProjectName; window._devSetName=_devSetName;
function _devSetFile(path, content, lang){ path=_safePath(path)||('file'+Date.now()); _DEV.project[path]={ content, lang:lang||_devLangFor(path), ts:Date.now() }; /* AN ACTIVE PATH THAT NAMES NOTHING IS WORSE THAN NONE.

     This only claimed the path when there was no active one, so a project
     cleared and refilled - which is what "New session" and every import does -
     left activePath pointing at a file that no longer exists. Everything that
     reads the active file then gets undefined and behaves as if the project is
     empty: "Send to Lab" refuses with "Build something first, then send it to
     Lab" while a file sits in the list beside it.

     So: claim it when nothing is active, and also when whatever IS active is
     no longer in the project. */
  if(!_DEV.activePath || !_DEV.project[_DEV.activePath]) _DEV.activePath=path; try{ _sessTouch('dev'); }catch(e){} }
function _devLangFor(path){ const e=(path.split('.').pop()||'').toLowerCase(); return ({js:'js',mjs:'js',jsx:'js',ts:'js',tsx:'js',py:'python',html:'html',css:'css',json:'json',md:'md'})[e]||'txt'; }
function _devEntryFile(){
  const files=_devProjectFiles();
  return files.find(p=>/index\.html$/i.test(p)) || files.find(p=>/\.html$/i.test(p)) ||
         files.find(p=>/(index|main|app)\.(js|mjs|py)$/i.test(p)) || files.find(p=>/\.(js|py)$/i.test(p)) || files[0] || '';
}
/* WHAT THE MODEL ACTUALLY GETS TO READ.

   Two things were wrong here, and together they meant a large file was
   uploaded, accepted, confirmed on screen - and then not read at all.

   THE BUDGET. 16,000 characters is about 4,000 tokens. The product declares a
   usable context of 180,000 tokens and draws the user a meter against that
   number, so this was spending two per cent of the budget it advertises. It
   is derived from the same constant now, so the two cannot drift apart.

   THE ALL-OR-NOTHING. Each file was one chunk, and a chunk that did not fit
   was not shortened - the loop appended "[...truncated...]" and BROKE. So a
   single file bigger than the budget contributed nothing whatsoever, and
   every file after it was dropped too. Measured on a 544KB upload that had
   just been confirmed as loaded: the model received 71 characters, which was
   the file list and the word truncated.

   A file too big to include whole now contributes its beginning and says how
   much was left out, which is what somebody reading a large file would do. */
function _devProjectContext(maxChars){
  /* Derived, not restated: a bit over half the declared budget goes to the
     project, leaving the rest for the conversation, memory and the request. */
  maxChars = maxChars || Math.floor(CTX_LIMIT_TOKENS * 0.55) * 4;
  const files=_devProjectFiles();
  if(!files.length) return '';
  let out='CURRENT PROJECT ('+files.length+' files):\n'+files.map(p=>'- '+p).join('\n')+'\n\nFILE CONTENTS:\n';
  let shown=0;
  for(const p of files){
    const room = maxChars - out.length;
    /* Not enough left for a header and anything under it, so stop and say how
       many files never made it rather than implying the list was complete. */
    if(room < 300){ out += '\n[...'+(files.length-shown)+' more file(s) not included - the project is larger than one request can carry...]\n'; break; }
    const body = String((_DEV.project[p] && _DEV.project[p].content) || '');
    const head = '\n===== '+p+' =====\n';
    if(head.length + body.length + 1 <= room){ out += head + body + '\n'; }
    else {
      const keep = Math.max(0, room - head.length - 140);
      out += head + body.slice(0, keep)
          + '\n[...'+(body.length-keep).toLocaleString('en-US')+' more characters of this file not included...]\n';
    }
    shown++;
  }
  return out;
}
function _devPushSys(t){ _DEV.log.push({role:'sys',text:t}); }
// render the file tree in the Code pane
function _devRenderTree(){
  const el=$('dev-tree'); if(!el) return;
  const files=_devProjectFiles();
  if(!files.length){ el.innerHTML='<div class="dev-tree-empty">No project files yet.<br>Build something, open a folder, or upload files.</div>'; return; }
  /* Changed or new since the repository commit it came from (Dec 12,
     research F033), by the same checksum Send uses. */
  const g=_DEV.gh, sumOf=window._devRepoSum, mark=(p)=>!g||!g.sums||!sumOf?'':!g.sums[p]?'A':g.sums[p]!==sumOf((_DEV.project[p]||{}).content)?'M':'';
  const nCh=files.filter(p=>mark(p)).length;
  el.innerHTML='<div class="dev-tree-h">'+escH(_devProjectName()||'Files')+'<span class="dev-tree-n">'+escH(T(files.length===1?'1 file':'{0} files').replace('{0}',files.length))+'</span>'+(nCh?'<span class="dev-tree-n dev-tree-ch">'+escH(T('{0} changed').replace('{0}',nCh))+'</span>':'')+'<button class="dev-find-b" id="dev-find-b" type="button" title="'+escH(T('Find in project'))+'" aria-label="'+escH(T('Find in project'))+'">&#x2315;</button></div>'+files.map(p=>{ const m=mark(p); return '<div class="dev-tree-f'+(p===_DEV.activePath?' on':'')+'" data-path="'+encodeURIComponent(p)+'"><span class="dev-tree-ic">'+_fileIcon('',p)+'</span>'+escH(p)+(m?'<span class="dev-tree-m" title="'+escH(m==='A'?T('new'):T('changed'))+'" aria-label="'+escH(m==='A'?T('new'):T('changed'))+'">'+m+'</span>':'')+'</div>'; }).join('');
  el.querySelectorAll('[data-path]').forEach(f=>on(f,'click',()=>{ _DEV.activePath=decodeURIComponent(f.dataset.path); _devRenderTree(); _devShowActive(); }));
  const fb=$('dev-find-b'); if(fb) on(fb,'click',()=>{ if(window._devFind) window._devFind(); });
}
// show the active file's code in the Code pane
/* THE CODE PANE IS WHERE YOUR CODE IS, SO IT IS WHERE YOU EDIT IT.

   This was a `<pre>`. You could read the file AMV wrote and copy it, and to
   change one character you had to ask the model to do it for you - which
   costs a turn, costs money, and can come back having rewritten three other
   things. A build surface whose code you cannot touch is a demo of a build
   surface.

   Edits go straight into the project and the preview follows them, debounced
   so a fast typist is not re-assembling the whole page on every keystroke.
   No changelist card: this change is the person's own, they are looking
   right at it, and a card telling somebody what they just typed is noise. */
let _devEditTimer = null;
function _devShowActive(){
  const main=$('dev-code-main'); if(!main) return;
  const p=_DEV.activePath; const f=p&&_DEV.project[p];
  if(!f){ main.innerHTML='<div class="lab-placeholder">'+escH(T('Select a file.'))+'</div>'; return; }
  main.innerHTML='<div class="dev-code-wrap"><div class="dev-code-h">'+escH(p)
    +'<span class="dev-code-saved" id="dev-code-saved" role="status" aria-live="polite"></span>'
    +'<button class="dev-copy" data-code="'+encodeURIComponent(f.content)+'">'+escH(T('Copy'))+'</button></div>'
    +'<textarea class="dev-code-ed" id="dev-code-ed" spellcheck="false" autocapitalize="off" autocorrect="off"'
    +' aria-label="'+_tf('{0} - editable', escH(p))+'"></textarea></div>';
  const ed=$('dev-code-ed');
  /* Set as a VALUE, never as markup: this is somebody's file and it is very
     often HTML. */
  if(ed){ ed.value=f.content; _lazyLoad('code-colour.js',()=>!!window._codeEditor).then(k=>{ k&&window._codeEditor(ed,p); /\.ipynb$/i.test(p)&&_lazyLoad('notebook.js',()=>!!window._nbView).then(n=>n&&window._nbView(ed,p)); }); }
  main.querySelectorAll('.dev-copy').forEach(btn=>on(btn,'click',()=>{navigator.clipboard&&navigator.clipboard.writeText(decodeURIComponent(btn.dataset.code));btn.textContent=T('Copied');setTimeout(()=>btn.textContent=T('Copy'),1200);}));
  on(ed,'input',()=>{
    const path=_DEV.activePath; const file=path&&_DEV.project[path];
    if(!file) return;
    file.content=ed.value; file.ts=Date.now();
    const note=$('dev-code-saved'); if(note) note.textContent=T('Editing\u2026');
    clearTimeout(_devEditTimer);
    _devEditTimer=setTimeout(async ()=>{
      try{ _devPaintPreview(); }catch(e){}
      try{ _sessTouch('dev'); _devRenderTree(); }catch(e){}
      /* A connected folder is a folder somebody expects to match what they
         see. Leaving hand edits out of it is how the two drift apart. */
      let saved=false;
      try{
        if(AMVWorkspace.dirHandle){ await AMVWorkspace.writeFile(path, file.content); saved=true; }
      }catch(e){}
      const n=$('dev-code-saved'); if(n) n.textContent=T(saved?'Saved to the folder':'Preview updated');
      setTimeout(()=>{ const x=$('dev-code-saved'); if(x) x.textContent=''; }, 2200);
    }, 300);
  });
}
// Deploy: publish the built app as a branded, shareable live page (reuses the
// share-artifact infrastructure so it opens as a clean hosted-looking page).
/* Deploy = publish to a REAL, live, public URL.
   This used to base64 the page into a URL fragment ("nothing is stored on a
   server"), which isn't a deployment and broke past ~18KB. Now it actually
   hosts the site and returns a shareable link that works for anyone. */
/* AMV-188: this was a byte-for-byte copy of _autoApi with one difference, and
   the difference was the bug.

   That one carries `code` and `status` onto the error, with a comment saying
   why: a caller has to be able to tell "this needs a paid plan" from "the
   network failed", and matching on prose breaks the first time the wording
   changes. This copy threw a bare Error, so every deploy failure arrived
   indistinguishable - a plan limit, a quota, a dead connection, all the same
   sentence with nothing to branch on.

   The fix was applied to one of the two copies. That is what duplication does,
   and it had already happened here with the reasoning written down next to the
   half that got it. One definition now. */
async function _deployApi(path, body){
  const d = await _autoApi(path, body);
  /* A first publish comes back with a way to take it down again, from every
     surface that publishes - the code workspace, Dev's own tools and chat all
     come through here. An update says it cannot be, and offers nothing. */
  const u = path === '/deploy' && d && d.receipt && d.receipt.undo;
  if(u && u.slug){
    try{
      toastAction(T('Page published'), T('Undo'), async () => {
        try{
          await _autoApi('/deploy/delete', { slug: u.slug });
          if(_DEV && _DEV.deploySlug === u.slug) _DEV.deploySlug = null;
          toast(T('Page taken down'), 'success', 5000);
        }catch(e){ toast(e.message || T('That could not be undone.'), 'error', 8000); }
      }, 30000);
    }catch(e){}
  }
  return d;
}

/* One card for "this is a tier, not a fault", wherever the refusal surfaces.
   The button is `data-stab`, the delegated route to a tab that already exists,
   so it keeps working inside panes that are re-rendered wholesale. */
function _planUpsellCardHTML(title, msg){
  return '<div class="deploy-tier"><b>'+escH(title||'Part of Elite')+'</b>'+
         '<p>'+escH(String(msg||''))+'</p>'+
         '<button class="btn bp" data-stab="plans">See plans \u2192</button></div>';
}
try{ window._planUpsellCardHTML = _planUpsellCardHTML; }catch(e){}

/* The "it's live" moment - a real URL they can open and share. */
function _showDeployed(url, title, wasUpdate){
  const ovr=$('ovr'); if(!ovr) return;
  ovr.innerHTML=
    '<div class="share-modal deploy-modal">'+
      '<div class="deploy-live"><span class="deploy-dot"></span>'+(wasUpdate?'Updated':'Live')+'</div>'+
      '<div class="share-title">'+_tf('{0} is live', escH(title))+'</div>'+
      '<p class="share-sub">Anyone with this link can open it - it\u2019s hosted, not a temporary preview. Deploying again updates this same URL.</p>'+
      '<div class="share-link-row"><input id="dep-url" class="inp" readonly value="'+escH(url)+'"><button class="btn bp" id="dep-copy">'+escH(T('Copy'))+'</button></div>'+
      '<div class="share-actions">'+
        '<button class="btn bs" id="dep-open">Open site</button>'+
        '<button class="btn bs" id="dep-sites">My sites</button>'+
        '<button class="btn bs" id="dep-close">Done</button>'+
      '</div>'+
    '</div>';
  ovr.classList.add('on');
  _copyButton('dep-copy', url);
  on($('dep-open'),'click',()=>window.open(url,'_blank','noopener'));
  on($('dep-sites'),'click',()=>{ closeOvr(); openMySites(); });
  on($('dep-close'),'click',closeOvr);
}

/* "Host multiple live apps" - the place you manage them. */
async function openMySites(){
  const ovr=$('ovr'); if(!ovr) return;
  ovr.innerHTML='<div class="share-modal"><div class="share-title">My live sites</div>'+_waitRows(3)+'</div>';
  ovr.classList.add('on');
  let sites=[];
  try{ const d=await _deployApi('/deploy/list',{}); sites=d.sites||[]; }
  catch(e){
    ovr.innerHTML='<div class="share-modal"><div class="share-title">My live sites</div>'+
      '<p class="share-sub">'+(e.message==='not-connected'?'AMV isn\u2019t connected yet. Turn on the AMV engine in Settings to start.':escH(e.message))+'</p>'+
      '<div class="share-actions"><button class="btn bs" id="ms-close">Close</button></div></div>';
    on($('ms-close'),'click',closeOvr); return;
  }
  const rows = sites.length
    ? sites.map(s=>'<div class="site-row">'+
        '<div class="site-l"><div class="site-t">'+escH(s.title||s.slug)+'</div>'+
          '<a class="site-u" href="'+escH(safeUrl(s.url))+'" target="_blank" rel="noopener noreferrer">'+escH(String(s.url||'').replace(/^https?:\/\//,''))+'</a>'+
          '<div class="site-m">'+(s.views==null ? escH(T('Views could not be counted just now')) : escH(s.views===1?T('1 view'):_tf('{0} views',_num(s.views))))+' \u00b7 '+fmtSize(s.bytes||0)+'</div></div>'+
        '<div class="site-r">'+
          '<button class="btn bs" data-open="'+escH(s.url)+'">Open</button>'+
          '<button class="btn bs site-del" data-del="'+escH(s.slug)+'">Delete</button>'+
        '</div></div>').join('')
    : '<p class="share-sub">'+escH(T('No live sites yet. Build something in Coding, then press Deploy.'))+'</p>';
  ovr.innerHTML='<div class="share-modal"><div class="share-title">My live sites</div>'+
    '<div class="site-list">'+rows+'</div>'+
    '<div class="share-actions"><button class="btn bs" id="ms-close">Close</button></div></div>';
  ovr.querySelectorAll('[data-open]').forEach(b=>on(b,'click',()=>{ const u=safeUrl(b.dataset.open); if(u) window.open(u,'_blank','noopener'); }));
  ovr.querySelectorAll('[data-del]').forEach(b=>on(b,'click',async()=>{
    b.disabled=true; b.textContent='\u2026';
    try{ await _deployApi('/deploy/delete',{slug:b.dataset.del}); toast('Site taken down.','success',3000); openMySites(); }
    catch(e){ toast(_tf('Could not delete: {0}', e.message),'error',4000); b.disabled=false; b.textContent='Delete'; }
  }));
  on($('ms-close'),'click',closeOvr);
}
try{ window.openMySites=openMySites; }catch(e){}

/* ── Error dashboard: what is actually breaking for your users ──────────── */
async function openErrors(){
  const ovr=$('ovr'); if(!ovr) return;
  // In memory for this tab only (AMV-082) - it used to be written to disk.
  const token = (typeof _adminToken==='function') ? _adminToken() : '';
  ovr.innerHTML='<div class="share-modal err-modal"><div class="share-title">Errors</div>'+_waitRows(3)+'</div>';
  ovr.classList.add('on');

  if(!(window.AMV_API && AMV_API.live)){
    ovr.innerHTML='<div class="share-modal err-modal"><div class="share-title">Errors</div>'+
      '<p class="share-sub">AMV isn\u2019t connected yet. Turn on the AMV engine in Settings to start.</p>'+
      '<div class="share-actions"><button class="btn bs" id="er-x">Close</button></div></div>';
    on($('er-x'),'click',closeOvr); return;
  }
  if(!token){ _errAskToken(); return; }

  let data=null;
  try{
    const r=await fetchDeadline(AMV_API.base.replace(/\/$/,'')+'/errors/list',{
      method:'POST', headers:{'Content-Type':'application/json','X-Admin-Token':token},
      body: JSON.stringify({})
    });
    data = await r.json();
    if(data.error) throw new Error(_refusalText(data));
  }catch(e){
    if(/unauthorized/i.test(e.message||'')){ try{ _clearAdminToken(); }catch(_){} _errAskToken('That admin token was rejected.'); return; }
    ovr.innerHTML='<div class="share-modal err-modal"><div class="share-title">Errors</div>'+
      '<p class="share-sub">Couldn\u2019t load: '+escH(e.message)+'</p>'+
      '<div class="share-actions"><button class="btn bs" id="er-x">Close</button></div></div>';
    on($('er-x'),'click',closeOvr); return;
  }

  const groups=data.groups||[];
  const ago=(t)=>{ const s=Math.floor((Date.now()-t)/1000);
    if(s<60) return s+'s ago'; if(s<3600) return Math.floor(s/60)+'m ago';
    if(s<86400) return Math.floor(s/3600)+'h ago'; return Math.floor(s/86400)+'d ago'; };

  const rows = groups.length
    ? groups.map(g=>'<div class="err-row" data-fp="'+escH(g.fp)+'">'+
        '<div class="err-main">'+
          '<div class="err-msg">'+escH(g.msg)+'</div>'+
          '<div class="err-meta">'+
            '<span class="err-tag '+(g.kind==='worker'?'srv':'')+'">'+escH(g.kind)+'</span>'+
            '<span>'+escH(g.where||'unknown')+'</span>'+
            '<span>\u00b7 last '+ago(g.last)+'</span>'+
          '</div>'+
        '</div>'+
        '<div class="err-nums">'+
          '<div class="err-count">'+g.count+'</div>'+
          '<div class="err-users">'+(g.users||0)+' user'+((g.users||0)===1?'':'s')+'</div>'+
        '</div>'+
        '<button class="btn bs err-fix" data-fix="'+escH(g.fp)+'">Resolve</button>'+
      '</div>').join('')
    : '<div class="err-none"><b>No errors reported</b><span>Nothing has broken for your users. This is the good outcome.</span></div>';

  ovr.innerHTML='<div class="share-modal err-modal">'+
    '<div class="share-title">Errors</div>'+
    '<div class="err-stats">'+
      '<div><b>'+(data.distinct||0)+'</b><span>distinct bugs</span></div>'+
      '<div><b>'+(data.total||0)+'</b><span>total events</span></div>'+
      '<div><b>'+(data.active24h||0)+'</b><span>active today</span></div>'+
    '</div>'+
    '<div class="err-list">'+rows+'</div>'+
    '<div class="share-actions">'+
      '<button class="btn bs" id="er-refresh">Refresh</button>'+
      (groups.length?'<button class="btn bs" id="er-all">Resolve all</button>':'')+
      '<button class="btn bs" id="er-x">Close</button>'+
    '</div></div>';

  ovr.querySelectorAll('[data-fix]').forEach(b=>on(b,'click',async()=>{
    b.disabled=true; b.textContent='\u2026';
    try{
      await fetchDeadline(AMV_API.base.replace(/\/$/,'')+'/errors/resolve',{
        method:'POST', headers:{'Content-Type':'application/json','X-Admin-Token':token},
        body: JSON.stringify({ fp:b.dataset.fix })});
      openErrors();
    }catch(e){ b.disabled=false; b.textContent='Resolve'; }
  }));
  on($('er-all'),'click',async()=>{
    try{ await fetchDeadline(AMV_API.base.replace(/\/$/,'')+'/errors/resolve',{
      method:'POST', headers:{'Content-Type':'application/json','X-Admin-Token':token},
      body: JSON.stringify({ all:true })}); openErrors(); }catch(e){}
  });
  on($('er-refresh'),'click',openErrors);
  on($('er-x'),'click',closeOvr);
}

function _errAskToken(msg){
  const ovr=$('ovr'); if(!ovr) return;
  ovr.innerHTML='<div class="share-modal err-modal">'+
    '<div class="share-title">Admin access</div>'+
    '<p class="share-sub">'+(msg?escH(msg)+' ':'')+'Enter your ADMIN_TOKEN (the secret you set on the Worker) to see what\u2019s breaking for your users.</p>'+
    '<input id="er-tok" class="inp" type="password" placeholder="ADMIN_TOKEN" autocomplete="new-password">'+
    '<p class="share-sub" style="margin-top:8px;font-size:var(--t-xs)">Kept in memory for this tab only - never written to this device.</p>'+
    '<div class="share-actions">'+
      '<button class="btn bp" id="er-go">View errors</button>'+
      '<button class="btn bs" id="er-x">Cancel</button>'+
    '</div></div>';
  ovr.classList.add('on');
  on($('er-go'),'click',()=>{
    const v=($('er-tok')||{}).value||'';
    if(!v.trim()) return;
    // Session memory, not localStorage - a secret at rest is a secret an
    // injected script can read tomorrow (AMV-082).
    _setAdminToken(v);
    openErrors();
  });
  on($('er-x'),'click',closeOvr);
}
try{ window.openErrors=openErrors; }catch(e){}
// build a runnable preview from the whole project (bundles html+css+js)
/* A saved project can be bundled too (Coding's library draws each one). */
/* A project as one page for its preview: built by workspace.js, which every
   Coding screen has loaded (queue item 5, Dec 14). */
function _devProjectPreviewHTML(proj){ return window._wsPreviewHTML ? window._wsPreviewHTML(proj) : null; }

/* A PREVIEW THAT ACTUALLY RUNS THE THING.

   Every preview in the product was an <iframe srcdoc>, and every one of them
   silently refused to run a single line of the app's JavaScript. An iframe
   whose document comes from a local scheme - about:srcdoc, blob:, data: -
   INHERITS the embedding page's Content-Security-Policy, and AMV's policy
   pins script-src to three hashes on purpose. So the browser answered every
   generated app with "Refused to execute inline script".

   Styling was unaffected, which is what made it so confusing to report: a
   page with its CSS inline looked almost right and did nothing, and a page
   that builds its own content in JavaScript - a to-do app, a game, a
   dashboard, most of what "build an app" produces - drew as a white page with
   black text. That is exactly how it was described, and it was not a styling
   bug at all.

   Measured before deciding: srcdoc and blob: are refused identically, because
   the inheritance rule covers both. A document fetched from a REAL URL gets
   its own policy instead, so previews now load preview.html - a real file,
   carrying no policy of its own - and receive the page by postMessage.

   The frame stays sandboxed WITHOUT allow-same-origin, so the preview runs in
   an opaque origin and cannot reach AMV's cookies, storage or DOM even though
   the file is served from AMV's origin. The only CSP change is 'self' added
   to frame-src, which lets AMV frame AMV and nothing else; frame-ancestors
   stays 'none', so nobody can frame AMV. script-src is untouched. */
const PREVIEW_DOC = 'preview.html';
/* Handed the html up front, and posted when the document that asked for it says it is listening.
   A fresh src per render because the preview document becomes the page it was given - the listener
   goes with it, and a reload is what "show me this instead" honestly means.

   EACH HAND-OVER HAS A NAME (Dec 25). It was posted on the frame's load, and a frame has more than one
   of those: the page written into it fires its own. Drawn twice in quick succession, the second page was
   posted to the first one's document, which was on its way out, and the frame stayed blank - or both were
   posted to one document, which takes the first it gets, and the older design stood there. The address
   carries the name, the greeting gives it back, and whichever document asks is given the newest page:
   a frame sent somewhere while it is just arriving elsewhere may never go (measured in Chrome). */
const _PREV_TURN = new WeakMap(), _PREV_HAD = new WeakSet(); let _prevNo = 0;   // _PREV_HAD: frames a page was handed to before
function _previewSend(frame, html, extra){
  if(!frame) return frame;
  const body = String(html == null ? '' : html);
  /* A frame can be handed a second page later. Clear any note an earlier
     degraded render left beside it, or they stack up one per render. */
  try{
    const h = frame.parentNode;
    if(h){
      [...h.querySelectorAll('.prev-degraded')].forEach(n => n.remove());
      h.classList.remove('prev-degraded-host');
    }
  }catch(e){}
  const send = (r) => { _PREV_HAD.add(frame); try{ frame.contentWindow.postMessage(Object.assign({}, extra, { __amv:'preview', r, html:body }), '*'); }catch(e){} };
  /* IF THE PREVIEW DOCUMENT IS NOT THERE, SAY SO.

     preview.html is a second file, and a host that answers an unknown path
     with index.html would frame AMV inside AMV - which looks like a bizarre
     rendering bug rather than a missing file, and would have been very hard
     to diagnose from a screenshot. The document announces itself on load, so
     its silence is the signal: no greeting, no preview, and a sentence naming
     the file instead of a picture of the app looking at itself. */
  const turn = Date.now().toString(36) + '-' + (++_prevNo).toString(36), before = _PREV_TURN.get(frame); if(before) before();
  let settled = false, given = false, grace = 0, most = 0, again = _PREV_HAD.has(frame) ? 3 : 0;
  const hear = (e) => {
    if(!frame.contentWindow || e.source !== frame.contentWindow) return;
    if(e.data && e.data.__amv === 'preview-ready'){ if(!given){ given = true; clearTimeout(grace); clearTimeout(most); most = setTimeout(over, 8000); } send(e.data.r); }
  };
  /* A load with nobody asking, in a frame that held a page: what stood there before, arriving - and writing it
     stops whatever the frame was on its way to, this hand-over too. Whose load it is cannot be told (the empty
     document has one, the page written into it another), so the frame is sent on its way again, three times at
     most. One that asks after all is answered as long as this hand-over is the newest. */
  const landed = () => { if(given) return; clearTimeout(grace); if(again-- > 0){ frame.src = PREVIEW_DOC + '?r=' + turn; return; } grace = setTimeout(degrade, 1500); };
  const over = () => { settled = true; clearTimeout(grace); clearTimeout(most); window.removeEventListener('message', hear); frame.removeEventListener('load', landed); if(_PREV_TURN.get(frame) === over) _PREV_TURN.delete(frame); };
  _PREV_TURN.set(frame, over);
  window.addEventListener('message', hear);
  const degrade = () => {
    if(settled) return;
    over(); if(given) return;
    /* FALL BACK TO WHAT WORKED YESTERDAY, AND SAY WHAT IS MISSING.

       An error message and nothing else would make a hosting mistake worse
       than the bug it replaced: before today the preview at least DREW the
       page, it only refused to run it. So the old path is still here as the
       degraded one - srcdoc, which renders the markup and the styling under
       the page's own policy - with one line saying scripts are not running
       and naming the file that would fix it.

       Honest rather than quiet: somebody gets a preview, and knows exactly
       why it is the lesser one.

       THE SAME FRAME, NOT A REPLACEMENT. An earlier version emptied the host
       and appended a fresh iframe, which quietly threw away everything the
       rest of the product had attached to the element: Studio finds its
       canvas by id, and the viewport switcher styles the element it finds -
       so a degraded preview silently broke the phone and tablet buttons. The
       degradation is about where the page comes from, and nothing else about
       the frame should change. */
    try{
      const host = frame.parentNode; if(!host) return;
      const note = document.createElement('div');
      note.className = 'prev-degraded';
      note.textContent = T('This preview runs without scripts, so anything the page builds or does in JavaScript will not run here.');
      /* Both hosts are flex ROWS, so a plain sibling lands beside the frame
         rather than above it. The class lets them wrap for as long as they
         are degraded; the note claims a whole line. */
      try{ host.classList.add('prev-degraded-host'); }catch(_e){}
      host.insertBefore(note, frame);
      frame.removeAttribute('src');
      frame.srcdoc = body;
    }catch(e){}
  };
  /* WHEN TO STOP WAITING, AND WHY IT TAKES TWO ANSWERS.

     The only real signal is the greeting: preview.html says hello, or nothing
     is serving it. Everything else here is a deadline, and the deadline was
     a flat four seconds - a guess about how fast somebody else's machine and
     network are, which on a slow connection declares a preview missing while
     it is still on its way.

     Arming from the frame's own load is the better question, and on its own
     it is not enough. Measured rather than assumed: a host that answers an
     unknown path with the app itself frames a 1.3MB document whose load event
     waits on its subresources, and in that case load had not fired after five
     seconds - so a load-only rule leaves an empty rectangle for as long as
     that takes.

     So both. A short grace after load answers quickly in the common case,
     where whatever came back instead is small and lands immediately, and a
     ceiling covers the case where the wrong document is heavy or the response
     never completes at all. Whichever comes first. */
  frame.addEventListener('load', landed);
  most = setTimeout(degrade, 8000);
  frame.removeAttribute('srcdoc');
  frame.src = PREVIEW_DOC + '?r=' + turn;
  return frame;
}
/* Fills a host element with a preview frame. Replaces innerHTML the way the
   old srcdoc line did, so call sites read the same. */
function _previewMount(host, html, cls){
  if(!host) return null;
  host.innerHTML='';
  const f=document.createElement('iframe');
  f.className=cls||'dev-prev-frame';
  /* Set through the property, which is what every other frame in the codebase
     uses and what the sandbox check reads - and set BEFORE any src, because
     assigning it afterwards is too late in some browsers. */
  f.sandbox='allow-scripts';
  host.appendChild(f);
  /* A new page starts with no problems of its own (code-view.js). */
  try{ if(cls==='dev-prev-frame' && window._devProblemsReset) window._devProblemsReset(); }catch(e){ console.error('AMV: the problems list could not be reset', e); }
  return _previewSend(f, html);
}
/* SOME PREVIEWS ARE BUILT AS HTML STRINGS, NOT AS ELEMENTS.

   The live cards in chat are assembled into a string and dropped into the
   document, so there is no element to hand a page to at the time it is
   written. They carry the page in data-amv-preview instead, and this turns
   each one into a real preview once it is in the DOM.

   An observer rather than a call after each render, because the cards are
   written from several places and a hydrator wired into four of five is the
   same silent half-failure this whole change is about. */
function _previewHydrate(root){
  let list=[];
  try{ list=(root||document).querySelectorAll('iframe[data-amv-preview]'); }catch(e){ return; }
  list.forEach(f=>{
    const html=f.getAttribute('data-amv-preview')||'';
    f.removeAttribute('data-amv-preview');
    _previewSend(f, html);
  });
}
try{
  const _mo=new MutationObserver(()=>{ try{ _previewHydrate(document); }catch(e){} });
  const _start=()=>{ try{ _mo.observe(document.body,{ childList:true, subtree:true }); _previewHydrate(document); }catch(e){} };
  if(document.body) _start(); else document.addEventListener('DOMContentLoaded', _start, { once:true });
}catch(e){}
try{ window._previewMount=_previewMount; window._previewSend=_previewSend; window._previewHydrate=_previewHydrate; }catch(e){}

/* SHOW THE PREVIEW OF WHAT IS ALREADY HERE, NOT ONLY OF WHAT WAS JUST RUN.

   The preview pane was filled in exactly one place - the tail of
   _devShowResult, guarded by `if(pb && run)`. So it appeared only as the
   result of a run, and never from code that was simply present. Open a
   project, upload a folder, click Preview: the pane said "Your live result
   appears here" and went on saying it, with a complete web page sitting in
   the project three feet away.

   The maddening part is that the machinery was already finished.
   _devProjectPreviewHTML bundles the html, css and js into one document, and
   BOTH "Open in browser" and "Deploy" already call it - so the same project
   would open correctly in a new tab and deploy correctly to a real URL while
   showing nothing at all on the screen somebody is looking at. Correct at
   both ends, never joined in the middle.

   It refuses to overwrite the output of a run: a Python file's stdout is the
   result for that file, and repainting a web page over it would be losing the
   answer. And a project with no page in it says so, rather than leaving a
   promise that nothing is going to keep. */
function _devPaintPreview(){
  const pb=$('dev-prev-body'); if(!pb) return false;
  /* A run's own output stays. Only a placeholder or an existing frame is
     replaced, which is read off the DOM rather than tracked in a flag that
     could drift out of step with what is on screen. */
  if(pb.querySelector('.dev-prev-out')) return false;
  let html='';
  try{ html=_devProjectPreviewHTML()||_DEV.lastHTML||''; }catch(e){ html=_DEV.lastHTML||''; }
  if(html && html.trim()){
    _previewMount(pb, html, 'dev-prev-frame');
    return true;
  }
  let files=[]; try{ files=_devProjectFiles(); }catch(e){}
  pb.innerHTML = window._wsPreviewWhy ? '<div class="lab-placeholder">'+escH(window._wsPreviewWhy)+'</div>' : files.length
    ? '<div class="lab-placeholder">'+T('There is no web page in these files, so there is nothing for a browser to draw. Run them and the output appears here.')+'</div>'
    : '<div class="lab-placeholder">Your live result appears here.</div>';
  return false;
}
try{ window._devPaintPreview=_devPaintPreview; }catch(e){}
function _devShowResult(code,lang,run){
  // remember the latest runnable HTML so "Open in browser" can use it
  try{ if(run && run.html) _DEV.lastHTML = run.html; }catch(e){}
  // Code pane
  const cb=$('dev-code-body');
  if(cb){ cb.innerHTML='<div class="dev-code-wrap"><div class="dev-code-h">'+escH(lang||'code')+'<button class="dev-copy" data-code="'+encodeURIComponent(code)+'">'+escH(T('Copy'))+'</button></div><pre>'+escH(code)+'</pre></div>'; cb.querySelectorAll('.dev-copy').forEach(btn=>on(btn,'click',()=>{navigator.clipboard&&navigator.clipboard.writeText(decodeURIComponent(btn.dataset.code));btn.textContent=T('Copied');setTimeout(()=>btn.textContent=T('Copy'),1200);})); }
  // Preview pane
  const pb=$('dev-prev-body');
  if(pb && run){
    if(run.html){ _previewMount(pb, run.html, 'dev-prev-frame'); }
    else pb.innerHTML='<div class="dev-prev-out '+(run.ok?'ok':'err')+'"><pre>'+escH(run.ok?(run.stdout||run.result||'(no output)'):run.stderr)+'</pre></div>';
  }
}
function _devFold(m, inner){
  const st=m.steps||[], cmds=st.filter(x=>x.name==='run_command').length;
  const files=(m.changes||[]).length||new Set(st.filter(x=>x.name==='write_file').map(x=>x.input&&x.input.path)).size;
  const reads=new Set(st.filter(x=>x.name==='read_file'||x.name==='list_dir').map(x=>x.input&&x.input.path)).size;
  const bad=st.filter(x=>x.ok===false).length+(m.run&&!m.run.ok?1:0)+((m.verify&&m.verify.checks||[]).filter(c=>!c.ok).length);
  const t=m.chgId&&typeof _DEVCHG!=='undefined'?_DEVCHG.turns[m.chgId]:null, waiting=!!(t&&t.staged&&!t.discarded&&!t.applied);
  const bits=[];
  if(cmds) bits.push(T(cmds===1?'Ran 1 command':'Ran {0} commands').replace('{0}',cmds));
  else if(m.run) bits.push(T('Ran it'));
  if(files) bits.push(T(files===1?'changed 1 file':'changed {0} files').replace('{0}',files));
  else if(m.code&&!cmds) bits.push(T('Wrote the code'));
  if(!bits.length&&reads) bits.push(T(reads===1?'Read 1 file':'Read {0} files').replace('{0}',reads));
  if(!bits.length) bits.push(T('Details'));
  let sum=bits.join(', ');
  sum=sum.charAt(0).toUpperCase()+sum.slice(1);
  /* WHERE IT RAN, ON THE TURN THAT RAN IT (Build 26 A072): this browser's
     sandbox, your computer (and which folder), or AMV's cloud computer -
     recorded when it ran, so connecting a computer later does not relabel it. */
  if((cmds||m.run) && m.where && window._devWhereWords) sum+=' · '+window._devWhereWords(m.where);
  if(bad) sum+=' · '+T(bad===1?'1 did not work':'{0} did not work').replace('{0}',bad);
  if(waiting) sum+=' · '+T('waiting for you to apply');
  /* A fold somebody opened stays open when the transcript redraws (an Undo
     inside it redraws it). Folds are counted in order, and the log only grows
     at the end, so the count names the same fold each time. */
  const k=_devFoldN++, open=bad||waiting||_devFoldOpen.has(k);
  return '<details class="dev-fold'+(bad?' dev-fold-bad':'')+'" data-fold="'+k+'"'+(open?' open':'')+'><summary class="dev-fold-s">'+escH(sum)+'</summary><div class="dev-fold-b">'+inner+'</div></details>';
}
let _devFoldN=0, _devKeySeq=0;
/* What a turn changed, read from the files themselves, for one whose engine
   said nothing (it used to say "Updated the project." or "Done."). */
function _devMade(rows){
  const of=k=>rows.filter(r=>r.kind===k).map(r=>r.path.split('/').pop()), line=(k,l)=>l.length?T(k).replace('{0}',()=>_listWords(l)):'';
  const did=[line('I added {0}.',of('added')),line('I changed {0}.',of('edited')),line('I took out {0}.',of('removed'))].filter(Boolean).join(' ');
  return did?did+' '+T('Do you want anything different?'):T('I changed no files.');
}
const _devCutText=(n)=>n===1?T('1 earlier message of this project is not kept on this device.'):T('{0} earlier messages of this project are not kept on this device.').replace('{0}',n);
const _devFoldOpen=new Set();
function _devRenderLog(){
  try{ const sh=$('dev-shell'); if(sh){ const wasBlank=sh.classList.contains('dev-blank'); const nowBlank=_devIsHome(); sh.classList.toggle('dev-blank', nowBlank); if(wasBlank && !nowBlank){ try{ _mountMobilePaneToggle('dev'); }catch(e){} } } }catch(e){}
  try{ _ctxRenderMeter('ctx-dev','dev'); }catch(e){}
  const el=$('dev-log'); if(!el) return;
  try{ if(window._logJumpBind) window._logJumpBind(el); }catch(e){}
  /* Which folds are open is read from the screen before it is redrawn: the
     browser reports a press on a fold a moment later, so a redraw in that
     moment (one arrives with every streamed word) closed it again. */
  const keep=d=>_devFoldOpen[d.open?'add':'delete'](+d.dataset.fold);
  el.querySelectorAll('details.dev-fold').forEach(keep);
  _devFoldN=0;
  /* EACH TURN BY ITS OWN KEY, ONLY WHAT CHANGED REDRAWN (Build 26 audit
     A059, A061). The whole transcript was rebuilt with every streamed word
     and the view forced to the bottom: open folds flickered, a selection was
     lost, and somebody reading an earlier turn was pulled away from it. Each
     turn now keeps a key, is drawn to a string, and is replaced only when its
     string differs; the view follows new output only when the reader was
     already at the bottom, or has just sent something. */
  const near=!el._devHtml || el.scrollHeight-el.scrollTop-el.clientHeight<120;
  const keys=_DEV.log.map(m=>m._k||(m._k='t'+(++_devKeySeq).toString(36)+_rid(3)));
  const html=_DEV.log.map(m=>{
    if(m.role==='user') return '<div class="dev-msg-u">'+escH(m.text)+'</div>';
    if(m.role==='sys') return '<div class="dev-msg-sys">'+escH(m.gap?_devCutText(m.gap):m.text)+'</div>';
    if(m._snag){
      /* Retry answers a hiccup. A plan boundary gets the plan, on the same
         card, because retrying a tier is a loop with no exit. */
      const r=m._snagRoute||'';
      const act = r==='plans' ? '<button class="ai-snag-retry" data-stab="plans" type="button">See plans</button>'
                : r==='team'  ? '<button class="ai-snag-retry" data-stab="team" type="button">Manage seats</button>'
                :               '<button class="ai-snag-retry" data-dev-retry="1" type="button">Retry</button>';
      return '<div class="dev-msg-ai"><div class="ai-snag'+(r?' ai-snag-tier':'')+'"><div class="ai-snag-row"><span class="ai-snag-ic"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg></span><span class="ai-snag-msg">'+escH(m._snag)+'</span></div>'+act+'</div></div>';
    }
    let h='<div class="dev-msg-ai">';
    const prose=(t)=>'<div class="dev-ai-txt">'+(typeof md==='function'?md(t):escH(t))+'</div>';
    /* Said while working, then what it ran: in the order it happened. */
    const said=Array.isArray(m.said)?m.said:[];
    const joins=Array.isArray(m.steps)?m.steps.some(x=>x&&x.name==='_joined'):false;
    if((said.length||joins) && Array.isArray(m.steps)){
      /* Steps fold between remarks; a message the person typed while it
         worked shows where it joined, as their own words in the chat. */
      let from=0;
      const fold=(to)=>{
        let g=[];
        for(const x of m.steps.slice(from,to)){
          if(x&&x.name==='_joined'){ if(g.length) h+=_devFold({ steps: g }, _agentStepsHTML({ steps: g, why: '' })); g=[];
            h+='<div class="dev-msg-u ags-joined" data-no-i18n>'+escH(String(x.detail||'').slice(0,400))+'</div>'; }
          else g.push(x);
        }
        if(g.length) h+=_devFold({ steps: g }, _agentStepsHTML({ steps: g, why: '' }));
        from=to;
      };
      for(const x of said){ fold(Math.min(x.at, m.steps.length)); h+=prose(x.text); }
      if(!said.length) fold(m.steps.length);
      const lastSaid=said.length?said[said.length-1].text:'', rest=m.steps.slice(from);
      /* The steps after the last remark keep the turn's own summary (why it
         stopped) and fold with the changes below. */
      if(m.text && m.text.trim()!==lastSaid) h+=prose(m.text);
      m={ ...m, steps: rest, text: '' };
    }
    if(m.text) h+=prose(m.text);
    /* Tool results carry a rendered card - the image that was generated, the
       tier card when publishing needs a plan. Callers have been pushing `html`
       onto the log since Dev learned to use tools; this renderer never read it,
       so every one of those cards was built and thrown away. It is our own
       markup, same provenance as md(m.text) on the line above. */
    if(m.html) h+='<div class="dev-ai-embed">'+m.html+'</div>';
    /* WHAT IT DID, FOLDED (owner, Dec 12: "it should just be like a chat -
       you see that it is working, then the preview changes at the end").
       The commands, the code, the check and the changed files sit behind
       one quiet line instead of a report after every run. It starts open
       only when something needs the person: a step that failed, a check that
       did not pass, or changes waiting to be applied. */
    let fold='';
    if(m.code) fold+='<div class="dev-code"><div class="dev-code-h">'+escH(m.lang||'code')+' <button class="dev-copy" data-code="'+encodeURIComponent(m.code)+'">'+escH(T('Copy'))+'</button></div><pre>'+escH(m.code.length>800?m.code.slice(0,800)+'\n…':m.code)+'</pre></div>';
    if(m.run) fold+='<div class="dev-run '+(m.run.ok?'ok':'err')+'"><div class="dev-run-h">'+(m.run.ok?_tf('✓ ran ({0}ms)', m.run.ms):'✗ error')+'</div><pre>'+escH(m.run.ok?(m.run.stdout||m.run.result||'(no output)'):m.run.stderr)+'</pre></div>';
    /* The changelist goes last, under whatever was said about the change,
       which is the order somebody reads it in: what happened, then what
       moved, then the way back. */
    /* Through safeUrl, like every other attribute in the product. The value
       comes from AMV's own server and is built from a repo name AMV
       validated - but "it is ours" is exactly the reasoning that puts an
       unchecked value in an href, and this one crosses two systems on its
       way here. */
    if(m.gh) h+='<div class="ghd"><a class="ghd-l" href="'+escH(safeUrl(m.gh.url))+'" target="_blank" rel="noopener noreferrer">'
      +escH(m.gh.repo)+' &middot; '+escH(m.gh.branch)+'</a>'
      +'<button class="ghd-pr" type="button" data-ghpr="'+encodeURIComponent(JSON.stringify(m.gh))+'">Open a pull request</button></div>';
    /* What it did on the machine goes ABOVE what changed, because the
       commands are the story and the files are the result. */
    if(m.steps && m.steps.length) fold+=_agentStepsHTML(m);
    if(m.verify) fold+=_devVerifyHTML(m);
    if(m.changes) fold+=_devChangeCardHTML(m);
    if(fold) h+=_devFold(m, fold);
    /* UNFINISHED, SAID OUTSIDE THE FOLD, WITH A WAY ON (Build 26 A069). What
       the turn did stays above and can be undone; why it stopped is one small
       line; Keep going asks for the rest - on the latest turn only. */
    if(m.why && window._devUnfinHTML) h+=window._devUnfinHTML(m, m===_DEV.log[_DEV.log.length-1]);
    h+='</div>'; return h;
  }).map((h,i)=>h.replace(/^<div /,'<div data-k="'+keys[i]+'" '));
  /* Compared without which folds are open: that is already on the screen,
     and redrawing for it would drop a selection in the turn. */
  const bare=h=>h.replace(/(<details class="dev-fold[^"]*" data-fold="\d+") open/g,'$1');
  const prev=el._devHtml||[], kids=[...el.children], fresh=[];
  html.forEach((h,i)=>{
    const cur=kids[i];
    if(cur && prev[i]===bare(h) && cur.dataset.k===keys[i]) return;
    const t=document.createElement('template'); t.innerHTML=h;
    const n=t.content.firstElementChild; if(!n) return;
    /* Only a row that was not there before fades in (A068); one redrawn in
       place, or a transcript opened whole, does not. */
    if(cur) el.replaceChild(n,cur); else { if(prev.length) n.classList.add('row-in'); el.appendChild(n); }
    fresh.push(n);
  });
  while(el.children.length>html.length) el.lastElementChild.remove();
  el._devHtml=html.map(bare);
  const sent=fresh.length && _DEV.log.length && _DEV.log[_DEV.log.length-1].role==='user' && fresh[fresh.length-1].dataset.k===keys[keys.length-1];
  for(const n of fresh){
  try{ _devWireChangeCards(n); }catch(e){}
  if(window._devUnfinWire) window._devUnfinWire(n);
  n.querySelectorAll('details.dev-fold').forEach(d=>on(d,'toggle',()=>keep(d)));
  n.querySelectorAll('[data-ghpr]').forEach(b=>on(b,'click',()=>{
    let gh=null; try{ gh=JSON.parse(decodeURIComponent(b.dataset.ghpr)); }catch(e){}
    b.disabled=true; _devOpenPR(gh);
  }));
  n.querySelectorAll('.dev-copy').forEach(btn=>on(btn,'click',()=>{navigator.clipboard&&navigator.clipboard.writeText(decodeURIComponent(btn.dataset.code));btn.textContent=T('Copied');}));
  n.querySelectorAll('[data-dev-retry]').forEach(btn=>on(btn,'click',()=>{
    // drop the snag entry, resend the most recent user message
    const lastUser=[..._DEV.log].reverse().find(x=>x.role==='user');
    _DEV.log=_DEV.log.filter(x=>!x._snag);
    if(lastUser){ const ta=$('dev-msg'); if(ta){ ta.value=lastUser.text; _devSend(); } }
    _devRenderLog();
  }));
  }
  if(near || sent) el.scrollTop=el.scrollHeight;
  if(window._amvBoxGrow) window._amvBoxGrow($('dev-msg'));
}
/* Does this Dev request want a TOOL - shipping it - rather than code? Dev used
   to be able to do neither: you had to leave and find another tab.

   There was a second branch here returning 'image'. Nothing read it after image
   generation came out, so it matched a request, named an intent, and the caller
   below fell through to writing code anyway. A classifier whose answer nobody
   acts on is worse than no classifier: it reads as a decision being made. */
function _devToolIntent(msg){
  const t=String(msg||'').toLowerCase();
  if(/\b(deploy|publish|ship it|put it live|go live|make it live|host it|give me a (live )?(url|link))\b/.test(t)) return 'deploy';
  return null;
}

/* WHAT HAPPENS AFTER FILES LAND, WHEREVER THEY LANDED FROM.

   An automatic turn and an approved one have to do the same thing next -
   repaint the preview, run the entry script for a project that is not a
   page, and save to a connected folder. Having that written out twice is
   how the approved path comes to quietly skip the folder save. */
async function _devAfterWrite(changed, stat){
  /* Returns what it DID, because the verification line above the changelist
     may only report things that really happened, and the only place that
     knows is here. */
  const out={ previewed:false, run:null, saved:false };
  const previewHTML=_devProjectPreviewHTML();
  const pb=$('dev-prev-body');
  if(pb){
    if(previewHTML){ _previewMount(pb, previewHTML, 'dev-prev-frame'); out.previewed=true; }
    else {
      const entryP=_devEntryFile(); const lang=_devLangFor(entryP);
      if((lang==='js'||lang==='python') && _DEV.project[entryP]){
        const run=await runCode(_DEV.project[entryP].content, lang, s=>{ if(stat) stat.textContent=s; });
        out.run=run;
        pb.innerHTML='<div class="dev-prev-out '+(run.ok?'ok':'err')+'"><pre>'+escH(run.ok?(run.stdout||run.result||'(no output)'):run.stderr)+'</pre></div>';
        if(stat) stat.textContent=run.ok?'\u2713 ran':'\u2717 error';
      }
    }
  }
  if(AMVWorkspace.dirHandle && changed && changed.length){
    for(const p of changed){ try{ if(_DEV.project[p]) await AMVWorkspace.writeFile(p, _DEV.project[p].content); }catch(e){} }
    out.saved=true;
    if(stat) stat.textContent='\u2713 saved to folder';
  }
  return out;
}
try{ window._devAfterWrite=_devAfterWrite; }catch(e){}

/* WORDS TYPED WHILE AMV IS ALREADY WORKING wait over the box (src/chat/waiting.js): a turn here can run for a
   minute and rewrite a project, and two turns at once would edit the same files. An agent turn takes them at its
   next step; after any other they go when it ends. */
/* Stop, whichever turn is running. The agent's lands between steps, the in-browser one between continuations; both
   say so on the busy line, because a Stop with no acknowledgement gets pressed again. */
function _devStop(){
  _DEV.stop=true;
  /* And the round in the air: named to the server, then cut (_aiStopLink). */
  try{ if(_DEV.ctrl) _DEV.ctrl.abort(); }catch(e){}
  try{ if(typeof _AGENT!=='undefined' && _AGENT && _AGENT.running) _agentStop(); }catch(e){}
  try{ _devBusy(true,'Stopping'); }catch(e){}
  _waitDraw();
}
/* While it works, the button is Stop. What is typed meanwhile gets one of its own beside it. */
function _devSendAfter(){
  const send=$('dev-send'), stop=$('dev-stop'), ta=$('dev-msg'); if(!send || !stop) return;
  const on=!stop.hidden, say=T(on ? 'Send after this answer' : 'Build');
  send.hidden=on && !((ta && ta.value.trim()) || _boxFiles.dev.length);
  if(send.getAttribute('aria-label')!==say){ send.setAttribute('aria-label', say); send.title=on ? say : T('Build (Enter)'); }
}

/* ONE PLACE DECIDES A TURN IS OVER.

   Five call sites set `_DEV.busy=false` and cleared the busy line. What waits,
   told by four of them, would hang on the fifth, so they all go through here. */
function _devIdle(){
  /* How it ended decides whether what waits goes now or is held: after a Stop, a computer that went away and an error it is held. */
  const last=(_DEV.log||[])[(_DEV.log||[]).length-1]||{}, id=_activeSession.dev||'';
  const how={ stopped:_DEV.stop===true || /^(stopped|disconnected)$/.test(last.why||''), failed:!!last._snag };
  _DEV.busy=false;
  _DEV.stop=false;
  try{ _devBusy(false); }catch(e){}
  /* Only when nothing else is running - the agent path owns the button while
     it is going, and taking it down under a live agent turn would leave Stop
     unavailable for the one turn that most needs it. */
  try{ if(!(typeof _AGENT!=='undefined' && _AGENT && _AGENT.running)) _devShowStop(false); }catch(e){}
  _waitOver('dev', id, how);
}
try{ window._devIdle=_devIdle; }catch(e){}

/* Refused because the allowance ran out, with nothing done: the request goes back to what waits, whole. */
async function _devRefused(err, mine, text, files, given){
  if(!_outOfUsage(err) || _DEV.log[_DEV.log.length-1]!==mine || !(await _waitFile())) return false;
  _DEV.log.pop();
  const to=_sessSave('dev', text || T('Use the attached file.')) || _activeSession.dev || '', q=given && given.taken ? given : {};
  window._wq.again({ where:'dev', to, text, files, tries:q.tries|0, id:q.id, at:q.at }, { at:+err.resetAt||0 });
  _devRenderLog(); return true;
}

async function _devSend(given){
  const ta=$('dev-msg');
  /* Words, or words with the files that came with them. One that waited (waiting.js) is told when it is taken. */
  const own = typeof given === 'string' || !!(given && Array.isArray(given.files)), waited = !!(given && given.taken);
  const said = (typeof given === 'string' ? given : own ? given.text : ta ? ta.value : '').trim();
  if(!said && !(own ? given.files || [] : _boxFiles.dev).length) return;
  if(_DEV.busy || quotaLocked()){
    if(waited) return;
    if(!_DEV.busy) _renderQuotaNotice();
    const brought = own ? given.files || [] : _boxFiles.dev.slice(), to = _activeSession.dev || _sessSave('dev', said || T('Use the attached file.'));
    if(!(await _waitPut({ where:'dev', to, text:said, files:brought })) || own) return;
    if(ta && ta.isConnected && ta.value.trim() === said){ ta.value=''; ta.style.height='auto'; ta.dispatchEvent(new Event('input', { bubbles:true })); }
    brought.forEach(f => { const i=_boxFiles.dev.indexOf(f); if(i>=0) _boxFiles.dev.splice(i, 1); });
    _boxDraw('dev');
    return;
  }
  const files = own ? given.files || [] : _boxGive('dev');
  if(!own && ta){ ta.value=''; ta.style.height='auto'; }
  if(waited) given.taken();
  const msg=_boxMsg(said || T('Use the attached file.'), files);
  /* Cleared at the START of a turn, not the end: a Stop pressed during the
     previous one must not silently cancel this one. */
  _DEV.stop=false;
  _DEV.ctrl=(typeof AbortController!=='undefined') ? new AbortController() : null;
  /* THIS TURN'S IDENTITY (Build 20 audit B20-C08, L20-01). Every write after
     an await checks it is still the turn in this workspace: a session that
     was deleted, or a workspace reset, replaces the controller, and a late
     answer for it then writes nothing here. */
  const _myTurn=_DEV.ctrl || {};
  if(!_DEV.ctrl) _DEV.ctrl=_myTurn;
  const _gone=()=>_DEV.ctrl!==_myTurn;
  /* Asking for something is leaving home, the same way opening a design is in
     Studio - otherwise the hero would stay up over the answer. */
  _DEV.atHome=false;
  const mine={role:'user',text:msg}, along=files.length ? files : _boxLast(_DEV.log); if(files.length) _boxKept.set(mine, files);
  _DEV.log.push(mine); _devRenderLog(); _DEV.busy=true;
  try{ _devBusy(true,'Building'); }catch(e){}
  /* A project still being read back is read first: asked a moment after it was
     opened, AMV was sent a project with no files in it. */
  if(_DEV.opening){ await _DEV.opening; if(_gone()) return; }
  try{ _sessTouch('dev'); }catch(e){}
  const blocks=along.length ? await _boxBlocks(along) : []; if(_gone()) return;
  const stat=$('dev-prev-s'); if(stat) stat.textContent='building…';
  /* THERE IS A COMPUTER CONNECTED, SO THE COMPUTER IS THE PROJECT.

     Not a mode somebody picks. When a bridge is paired, the folder it was
     started in is the real thing being worked on, and building a copy of it
     in a browser tab beside it would leave two versions of every file and
     no answer to which one is true. */
  if(_agentReady()){
    try{ await _devSendAgent(msg, stat, blocks); }
    catch(err){
      if(!(await _devRefused(err, mine, said, files, given))){
        _DEV.log.push({role:'ai',text:'',_snag:_errText(err),
                       _snagRoute:(typeof _refusalRoute==='function'?_refusalRoute(err&&err.code):'')});
        _devRenderLog();
      }
      try{ _agentSetRunning(false); }catch(e){}
    }
    if(stat) stat.textContent='';
    _devIdle();
    return;
  }
  /* The agent path raises this itself through _agentSetRunning; this is the
     in-browser turn, which had no Stop at all - Send was simply disabled and
     there was nothing to press for however long the run took. */
  try{ _devShowStop(true); }catch(e){}
  const hasProject=_devProjectFiles().length>0;
  /* Taken before anything is written, so the changelist at the end of the
     turn is measured rather than assembled from what the model claimed. */
  const before=_devSnapshot();

  // ── Dev can now use AMV's real tools, not just write code ──
  const intent=_devToolIntent(msg);
  if(intent==='deploy' && hasProject){
    try{
      if(stat) stat.textContent='publishing…';
      const html=_devProjectPreviewHTML()||_DEV.lastHTML||'';
      if(!html.trim()) throw new Error('nothing to publish yet');
      const title=(_DEV.activePath?_DEV.activePath.split('/').pop().replace(/\.\w+$/,''):'My app')||'My app';
      const d=await _deployApi('/deploy',{ html, title, slug:_DEV.deploySlug||undefined });
      if(_gone()) return;
      _DEV.deploySlug=d.slug;
      _DEV.log.push({role:'ai',text:_tf('Published it. It’s live at **{0}** - anyone with the link can open it. Deploying again updates this same URL.', d.url)});
      _devRenderLog();
      if(stat) stat.textContent='live';
      try{ _showDeployed(d.url, title, false); }catch(e){}
    }catch(e){
      /* Third deploy caller, third place a plan limit can land. This one goes
         through _deployApi and DOES throw, so the code arrives on the error. */
      const isPlan = !!(e && e.code === 'plan_required');
      const why = isPlan
        ? String(e.message||'Publishing to a live URL is part of Elite.')
        : e.message==='not-connected'
          ? 'AMV isn\u2019t connected yet. Turn on the AMV engine in Settings to start.'
          : _tf('Couldn’t publish: {0}', e.message);
      _DEV.log.push({ role:'ai', text:why,
                      html: isPlan ? _planUpsellCardHTML('Publishing is part of Elite', why) : '' });
      _devRenderLog();
      if(stat) stat.textContent='';
    }
    _devIdle();
    return;
  }
  try{
    if(hasProject){
      // ---- MULTI-FILE PROJECT MODE ----
      const sys='You are AMV Forge - a principal-level software engineer working in a multi-file project. '+
        'Make the requested change with production quality: complete, correct, secure, performant, well-structured. '+
        'You may create or edit ANY files. For EACH file you write, output a fenced block whose FIRST line is "WRITE_FILE: <path>" followed by the COMPLETE file contents (never fragments/diffs). '+
        'Only include files you actually changed or added. Before the file blocks, write your reply to the person; if they only asked a question, that is the whole answer. '+
        (_devApplyMode()==='ask'?'They look at the change before it is applied, so say what it does ("This adds a price list"), not that it is done. ':'')+
        'When starting a NEW project, scaffold it as a REAL multi-file project the way a senior engineer would - separate files for markup, styles, scripts, components, config and a README - rather than cramming everything into one file. Use clear, conventional paths (index.html, styles/main.css, scripts/app.js, components/<name>.js). '+
        'If any UI is involved, it must look like a top design agency built it.'+_REPLY_RULE+_QUALITY_CODE+_QUALITY_UI+_userStyle();
      const _isUI=Object.keys(_DEV.project).some(p=>/\.(html|css|jsx|tsx)$/i.test(p))||/\b(html|css|ui|page|component|design|frontend)\b/i.test(msg);
      /* The conversation, which Dev never sent. Without it "make the button
         bigger" arrives as a request about a button the model has never
         heard of. */
      const _hist=await _ctxDevHistory();
      const prompt=(_isUI?dnaPromptBlock()+'\n\nApply the DESIGN DNA above to any UI.\n\n':'')+_hist+_devProjectContext()+'\n\nCHANGE REQUEST: '+msg;
      let _howM='complete';
      const resp=await aiCompleteLong(prompt, sys+_handoffContext('dev'), {max_tokens:16000, model:_sectionModel('code'), files:blocks,
        effort:_devEffort(),
        onOutcome:(o)=>{ _howM=o; },
        /* Stop is real on this path too: a long completion is a run of
           continuations, so this is asked between them. See aiCompleteLong. */
        shouldStop:()=>_DEV.stop===true,
        signal:_DEV.ctrl ? _DEV.ctrl.signal : undefined,
        onProgress:(p)=>_devProgress(p)});
      if(_gone()) return;
      /* THE WRITES ARE PARSED ONCE, AND THE PATH IS SETTLED THERE.

         Both the card and the apply step have to agree about which file a
         block names, and `_devSetFile` sanitises the path on the way in. So
         it is sanitised here, once, and the same list is what gets measured
         and what gets written - rather than the card describing one path and
         the write landing on another. */
      const writes=[...resp.matchAll(/```[a-z]*\s*\n?WRITE_FILE:\s*([^\n`]+)\n([\s\S]*?)```/gi)]
        .map(m=>{ const raw=m[1].trim();
                  return { path:(typeof _safePath==='function' ? (_safePath(raw)||raw) : raw),
                           body:m[2].replace(/\n$/,'') }; })
        .filter(w=>!!w.path);
      const summary=resp.split('```')[0].trim();
      try{ _devDeriveName(msg); }catch(e){}   // name the project from the first request
      /* THE TURN ENDS WITH A CHANGELIST, MEASURED RATHER THAN CLAIMED.

         The list of paths used to be appended to the summary as a sentence,
         which says which files moved and nothing about how much, whether
         they were created, or how to put them back. This diffs the proposed
         project against what it was before the turn, so a file the model
         rewrote byte-identically does not appear - it was not changed, and
         counting it pads the number people are trusting. */
      const proposed=Object.assign({}, before);
      for(const w of writes) proposed[w.path]=w.body;
      const rows=_devChangeSet(before, proposed);
      const entry={role:'ai',text:(summary||(rows.length && _devApplyMode()==='ask' ? T('Here is the change, to look at before it is applied.') : _devMade(rows)))
        /* A file block left open when the run ran out is not written (the
           pattern needs its closing fence); the log says the turn is partial. */
        + (_howM==='incomplete' ? '\n\n'+T('It reached the length limit before it finished, so only the files it completed were changed. Ask for the rest.')
          : (_howM!=='complete' && _howM!=='stopped') ? '\n\n'+T(_howM==='declined' ? 'The engine declined this request, so nothing was changed.' : 'The answer did not finish, so only the files it completed were changed. Try again.') : '')};
      /* ASK BEFORE CHANGES MEANS NOTHING HAS MOVED YET.

         Not a confirmation on top of a change that already happened - the
         files are untouched, the preview still shows what it showed, and the
         card carries Apply. That is the whole difference between a setting
         that means something and a label. */
      if(rows.length && _devApplyMode()==='ask'){
        entry.changes=rows;
        entry.chgId=_devStageTurn(before, proposed, writes);
        _DEV.log.push(entry); _devRenderLog();
        if(stat) stat.textContent='waiting for you';
        _devIdle();
        return;
      }
      for(const w of writes) _devSetFile(w.path, w.body);
      if(writes.length) _DEV.activePath=writes[0].path;
      const after=_devSnapshot();
      const rows2=_devChangeSet(before, after);
      if(rows2.length){ entry.changes=rows2; entry.chgId=_devRecordTurn(before, after); }
      _DEV.log.push(entry); _devRenderLog(); _devRenderTree(); _devShowActive();
      const outcome=await _devAfterWrite(rows2.map(r=>r.path), stat);
      /* Attached AFTER the work, from what the work reported. Written before
         it would be a claim rather than a result. */
      entry.verify=_devVerify(rows2.map(r=>r.path), outcome);
      _devRenderLog();
      _devIdle();
      return;
    }
    // ---- SINGLE-FILE MODE (unchanged behavior) ----
    const hasCurrent=!!_DEV.curCode;
    const sys='You are AMV Forge - a principal-level '+_DEV.lang+' engineer in a live code workspace. Your code must be the best version possible: production-ready, complete error handling, performance-aware, secure by default, elegantly structured. '+
      (hasCurrent?'You are EDITING existing code. Apply the user\u2019s requested change to the current code and return the COMPLETE updated program - never a fragment. ':'Write complete, runnable '+_DEV.lang+' code for the request. ')+
      'If the request is UI, it must look like a top design agency built it - real hierarchy, deliberate spacing, polished interactions. First write your reply to the person, then give ONE fenced '+_DEV.lang+' code block with the full program. Keep it self-contained so it runs directly. If they only asked a question, reply in words alone, with no code block.'+_REPLY_RULE+_QUALITY_CODE+(/\b(html|css|ui|page|site|landing|component|button|form|layout|design|style|frontend|dashboard)\b/i.test(msg)?_QUALITY_UI:'')+_userStyle();
    const _isUI=/\b(html|css|ui|page|site|landing|component|button|form|card|layout|design|style|frontend|web ?app|dashboard)\b/i.test(msg)||/html/i.test(_DEV.curLang||'');
    const prompt=(_isUI?dnaPromptBlock()+'\n\nApply the DESIGN DNA above to any UI/visual output.\n\n':'')+await _ctxDevHistory()+
      (hasCurrent?('Current '+(_DEV.curLang||_DEV.lang)+' code:\n```\n'+_DEV.curCode+'\n```\n\nChange request: '+msg+'\n\nReturn the full updated program.'):msg);
    let _how='complete';
    let resp=await aiCompleteLong(prompt, sys+_handoffContext('dev'), {max_tokens:16000, model:_sectionModel('code'), files:blocks,
      effort:_devEffort(),
      onOutcome:(o)=>{ _how=o; },
      shouldStop:()=>_DEV.stop===true,
      signal:_DEV.ctrl ? _DEV.ctrl.signal : undefined,
      onProgress:(p)=>_devProgress(p)});
    if(_gone()) return;
    /* Stopped part way: a program cut off mid-block is not a program, so it is
       neither run nor shown as code - the log says it was stopped instead. */
    /* Ran out of room the same way (B20-C09): neither run nor saved as code. */
    if(_DEV.stop===true || (_how!=='complete' && _how!=='stopped')){
      if(((resp.match(/```/g)||[]).length % 2) === 1) resp=resp.slice(0, resp.lastIndexOf('```')).trim();
      resp=(resp ? resp+'\n\n' : '')+(_how==='incomplete' ? T('It reached the length limit before it finished, so nothing was run. Ask for a smaller change, or for the rest.')
        : _how==='declined' ? T('The engine declined this request, so nothing was run.')
        : _DEV.stop===true || _how==='stopped' ? 'Stopped before it finished.' : T('The answer did not finish, so nothing was run. Try again.'));
    }
    const code=extractCode(resp,_DEV.lang)||extractCode(resp);
    const txt=resp.replace(/```[\s\S]*?```/g,'').trim();
    const entry={role:'ai',text:txt,code:code,lang:_DEV.lang};
    if(code){
      _DEV.curCode=code; _DEV.curLang=_DEV.lang;
      const run=await runCode(code,_DEV.lang,s=>{ if(stat) stat.textContent=s; });
      entry.run=run; entry.where=window._devWhereNow&&window._devWhereNow(); _DEV.curRun=run;
      _devShowResult(code,_DEV.lang,run);
      if(stat) stat.textContent=run.ok?_tf('✓ ran ({0}ms)', run.ms):'✗ error';
    } else { if(stat) stat.textContent=''; }
    _DEV.log.push(entry); _devRenderLog();
  }catch(err){
    if(_gone()) return;
    if(!(await _devRefused(err, mine, said, files, given))){ _DEV.log.push({role:'ai',text:'',_snag:_errText(err),_snagRoute:(typeof _refusalRoute==='function'?_refusalRoute(err&&err.code):'')}); _devRenderLog(); }
    if(stat) stat.textContent='';
  }
  if(_gone()) return;
  _devIdle();
}

/* codeStart lived here, exported and referenced by nothing. */

/* ── THE WORKSPACE SCREEN ARRIVES WHEN IT IS OPENED ──────────────────────
   Drawing the code workspace - the project view, preview, deploy and the
   export buttons - is in src/code/code-view.js (published as code-view.js,
   audit #40). What stays here is what the rest of the app reaches without
   the screen open: the project files, the log, the preview channel. This
   renderCodeView is the stand-in; the file declares the real one, which
   replaces it as it loads. */
function renderCodeView(){ _lazyScreen('code-view.js', renderCodeView, 'renderCodeView'); }
