/* THE FILE TASK PANEL, fetched when it is opened (the opener stays in
   14-engine.js). Moved out of the page unchanged (Build 23, B23-39): no
   first visit opens it, and the
   page is at its weight ceiling. Everything is inside this function, so no
   name here can replace one of the page's. */
(function(){
/* ===== TASK DETAIL PANEL (file / custom) + RECURRING AUTOMATION ===== */
let _PENDING_FILE=null, _PENDING_FILE_CONTENT=null, _PENDING_FILE_KIND=null;

// File cards call this: read file, then open the detail panel
function file(f,kind){
  if(!f) return;
  _PENDING_FILE=f; _PENDING_FILE_KIND=kind;
  const reader=new FileReader();
  const isText = kind!=='image' && (f.type.startsWith('text')||/\.(txt|md|csv|tsv|json|js|ts|py|html|css|xml|yml|yaml|java|c|cpp|go|rb|php|sql)$/i.test(f.name)||f.size<200000);
  reader.onload=()=>{ _PENDING_FILE_CONTENT=reader.result; task('file'); };
  reader.onerror=()=>{ if(typeof toast==='function') toast('Could not read '+f.name,'error'); };
  if(kind==='image'||!isText) reader.readAsDataURL(f); else reader.readAsText(f);
}

function task(mode){
  const r=$('ovr'); if(!r) return;
  const isFile = mode==='file';
  const title = isFile ? 'Work on a file' : 'Custom task';
  const fileLine = isFile && _PENDING_FILE ? '<div class="tp-file">📎 '+escH(_PENDING_FILE.name)+' <span>'+Math.round(_PENDING_FILE.size/1024)+' KB</span></div>' : '';
  const ph = isFile ? "e.g. 'find the bugs and fix them', 'summarize the key points', 'clean this data and chart revenue by month'"
                    : "Describe exactly what you want AMV to do. Be specific - it will actually do it and show the result.";
  r.innerHTML = `<div class="ov tp-ov" id="tp-bg"><div class="tp-modal">
    <div class="tp-head"><div><div class="eyebrow">AMV Task</div><h2 class="tp-title">${title}</h2></div><button class="tp-x" id="tp-close" aria-label="Close">✕</button></div>
    <div class="tp-body" id="tp-step1">
      ${fileLine}
      <label class="tp-f"><span>What should AMV do?</span><textarea id="tp-detail" rows="4" placeholder="${escH(ph)}"></textarea></label>
      <div class="tp-recur">
        <label class="tp-f"><span>Repeat this task</span>
          <select id="tp-repeat">
            <option value="none">Just once</option>
            <option value="hourly">Every hour</option>
            <option value="daily">Every day</option>
            <option value="weekly">Every week</option>
          </select>
        </label>
        <div class="tp-recur-note" id="tp-recur-note"></div>
      </div>
      <div class="tp-foot"><span class="tp-hint">AMV does it now and shows the result here.</span><button class="btn bp" id="tp-run">Do it →</button></div>
    </div>
    <div class="tp-body" id="tp-step2" style="display:none">
      <div id="tp-status" class="tp-planning"><span class="spin"></span> <span id="tp-status-t">Working…</span></div>
      <div id="tp-result" class="tp-result"></div>
      <div id="tp-actions" class="tp-actions2"></div>
    </div>
  </div></div>`;
  on($('tp-close'),'click',closeTaskPanel);
  onBackdrop($('tp-bg'),closeTaskPanel);
  on($('tp-run'),'click',()=>_taskRun(mode));
  const rep=$('tp-repeat'), note=$('tp-recur-note');
  on(rep,'change',()=>{ note.textContent = rep.value==='none' ? '' :
    'Runs '+rep.value+' while AMV is open. Connect the AMV backend to run it 24/7 even when you\'re away.'; });
}
function closeTaskPanel(){ const r=$('ovr'); if(r) r.innerHTML=''; }

async function _taskRun(mode){
  const detail=($('tp-detail')?$('tp-detail').value.trim():'');
  if(!detail){ toast('Tell AMV what to do first','error'); $('tp-detail')&&$('tp-detail').focus(); return; }
  const repeat=$('tp-repeat')?$('tp-repeat').value:'none';
  $('tp-step1').style.display='none'; $('tp-step2').style.display='block';
  const setStat=t=>{const el=$('tp-status-t'); if(el) el.textContent=t;};
  try{
    let prompt, sys='You are AMV, a highly capable assistant. Actually complete the task now and present the finished result with markdown. Do not say you will do it later.';
    if(mode==='file' && _PENDING_FILE){
      const isImg=_PENDING_FILE_KIND==='image';
      prompt = isImg
        ? 'The user uploaded an image named '+_PENDING_FILE.name+'. Task: '+detail+'\n(Describe what you would do and produce any text-based result you can.)'
        : 'File: '+_PENDING_FILE.name+'\n\nContents:\n```\n'+String(_PENDING_FILE_CONTENT).slice(0,14000)+'\n```\n\nTask: '+detail+'\n\nDo it and show the result.';
    } else {
      prompt = detail;
    }
    const out=await aiComplete(prompt, sys, {max_tokens:5000});
    $('tp-status').style.display='none';
    $('tp-result').innerHTML=(typeof md==='function'?md(out):escH(out));
    let acts='<button class="btn" id="tp-again">New task</button><button class="btn" id="tp-save">Save to a chat</button>';
    if(repeat!=='none'){ _scheduleTask({mode, detail, repeat, fileName:_PENDING_FILE?_PENDING_FILE.name:null}); acts='<span class="tp-sched">✓ Scheduled '+escH(repeat)+'</span>'+acts; }
    $('tp-actions').innerHTML=acts;
    on($('tp-again'),'click',()=>task(mode));
    on($('tp-save'),'click',()=>{ try{ S.cur=null; setMsgs([{r:'u',c:detail},{r:'a',c:out,model:S.model,ts:Date.now()}]); closeTaskPanel(); setTab('chat'); toast('Saved','success'); }catch(e){} });
  }catch(err){
    $('tp-status').style.display='none';
    $('tp-result').innerHTML='<div class="tp-err"><b>Could not complete.</b><br>'+escH(err.message)+(/key/i.test(err.message)?'<br><br>The AMV engine needs to be connected by the workspace owner.':'')+'</div>';
    $('tp-actions').innerHTML='<button class="btn" id="tp-back2"><span class="flip" aria-hidden="true">←</span> Back</button>';
    on($('tp-back2'),'click',()=>task(mode));
  }
}


window._tt = { task, file };
})();
