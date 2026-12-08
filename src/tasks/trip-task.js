/* THE TRIP PLANNER AND THE FILE TASK PANEL, fetched when one is opened
   (openTripPlanner, openTaskPanel, amvOpenFile in 14-engine.js). Moved out of
   the page unchanged (Build 23, B23-39): no first visit opens either, and the
   page is at its weight ceiling. Everything is inside this function, so no
   name here can replace one of the page's. */
(function(){
/* ===== DEDICATED TRIP PLANNER (own screen, real form -> AI) ===== */
function trip(){
  const r=$('ovr'); if(!r) return;
  r.innerHTML = `<div class="ov trip-ov" id="trip-bg"><div class="trip-modal">
    <div class="trip-head">
      <div><div class="eyebrow">AMV Travel</div><h2 class="trip-title">Plan a trip</h2></div>
      <button class="trip-x" id="trip-close" aria-label="close">✕</button>
    </div>
    <div id="trip-step1" class="trip-body">
      <p class="trip-sub">Tell AMV what you want. It builds a full itinerary, finds flights & hotels in your budget, and gives you one-tap booking.</p>
      <div class="trip-form">
        <div class="trip-row">
          <label class="trip-f"><span>Destination</span><input id="t-dest" type="text" placeholder="e.g. Lisbon, or 'somewhere warm in Europe'"></label>
          <label class="trip-f"><span>Departing from</span><input id="t-from" type="text" placeholder="e.g. New York (JFK)"></label>
        </div>
        <div class="trip-row">
          <label class="trip-f"><span>Start date</span><input id="t-start" type="date"></label>
          <label class="trip-f"><span>End date</span><input id="t-end" type="date"></label>
        </div>
        <div class="trip-row">
          <label class="trip-f"><span>Travelers</span><input id="t-trav" type="number" min="1" value="1"></label>
          <label class="trip-f"><span>Total budget (USD)</span><input id="t-budget" type="number" min="0" placeholder="e.g. 2000"></label>
        </div>
        <div class="trip-row">
          <label class="trip-f"><span>Trip style</span>
            <select id="t-style"><option>Balanced</option><option>Budget</option><option>Luxury</option><option>Adventure</option><option>Relaxation</option><option>Foodie</option><option>Culture & history</option><option>Family</option></select>
          </label>
          <label class="trip-f"><span>Pace</span>
            <select id="t-pace"><option>Moderate</option><option>Packed</option><option>Slow & easy</option></select>
          </label>
        </div>
        <label class="trip-f full"><span>Anything else? (interests, must-dos, dietary, accessibility)</span><textarea id="t-notes" rows="2" placeholder="e.g. love hiking and seafood, want one beach day, no early flights"></textarea></label>
      </div>
      <div class="trip-foot">
        <span class="trip-hint">AMV will plan everything from these details.</span>
        <button class="btn bp trip-go" id="trip-plan">Plan my trip →</button>
      </div>
    </div>
    <div id="trip-step2" class="trip-body" style="display:none">
      <div id="trip-status" class="trip-planning"><span class="spin"></span> <span id="trip-status-t">Planning your trip…</span></div>
      <div id="trip-result" class="trip-result"></div>
      <div id="trip-actions" class="trip-actions2"></div>
    </div>
  </div></div>`;
  on($('trip-close'),'click',closeTripPlanner);
  onBackdrop($('trip-bg'),closeTripPlanner);
  on($('trip-plan'),'click',_tripPlan);
  // sensible default dates (next month, 5 days)
  const s=new Date(Date.now()+30*864e5), e=new Date(Date.now()+35*864e5);
  const f=d=>d.toISOString().slice(0,10);
  if($('t-start')) $('t-start').value=f(s);
  if($('t-end')) $('t-end').value=f(e);
}
function closeTripPlanner(){ const r=$('ovr'); if(r) r.innerHTML=''; }

async function _tripPlan(){
  const g=id=>{const el=$(id);return el?el.value.trim():'';};
  const dest=g('t-dest');
  if(!dest){ toast('Where do you want to go?','error'); $('t-dest')&&$('t-dest').focus(); return; }
  const data={
    destination:dest, from:g('t-from')||'(flexible)', start:g('t-start'), end:g('t-end'),
    travelers:g('t-trav')||'1', budget:g('t-budget')||'(flexible)', style:g('t-style'), pace:g('t-pace'), notes:g('t-notes')
  };
  // switch to step 2
  $('trip-step1').style.display='none'; $('trip-step2').style.display='block';
  const setStat=t=>{ const el=$('trip-status-t'); if(el) el.textContent=t; };
  try{
    const prompt='Plan a complete trip from these exact details:\n'+JSON.stringify(data,null,2)+
      '\n\nProduce, using markdown:\n## Overview (1-2 lines)\n## Flights - a table: Airline | Route | Times | Est. price (in budget). \n## Where to stay - 3 options with nightly price.\n## Day-by-day itinerary (use the actual dates).\n## Budget breakdown - a table that totals at or under the stated budget for '+data.travelers+' traveler(s).\n## Tips. Be specific and realistic.';
    const out=await aiComplete(prompt,'You are an elite travel planner. Be specific, realistic, and stay within budget. Use markdown headers and tables.',{max_tokens:6000});
    $('trip-status').style.display='none';
    $('trip-result').innerHTML=(typeof md==='function'?md(out):escH(out));
    // real booking handoffs prefilled
    const q=encodeURIComponent((data.from!=='(flexible)'?data.from+' to ':'')+data.destination+' '+data.start+' to '+data.end);
    const hq=encodeURIComponent(data.destination);
    $('trip-actions').innerHTML=
      '<a class="btn bp" target="_blank" rel="noopener noreferrer" href="https://www.google.com/travel/flights?q='+q+'">Search & book flights →</a>'+
      '<a class="btn" target="_blank" rel="noopener noreferrer" href="https://www.booking.com/searchresults.html?ss='+hq+'&checkin='+data.start+'&checkout='+data.end+'">Book hotels →</a>'+
      '<button class="btn" id="trip-redo">Plan another</button>'+
      '<button class="btn" id="trip-save">Save to a chat</button>';
    on($('trip-redo'),'click',trip);
    on($('trip-save'),'click',()=>{ try{ S.cur=null; setMsgs([{r:'u',c:'Plan a trip to '+data.destination},{r:'a',c:out,model:S.model,ts:Date.now()}]); closeTripPlanner(); setTab('chat'); toast('Saved to a new chat','success'); }catch(e){} });
  }catch(err){
    $('trip-status').style.display='none';
    $('trip-result').innerHTML='<div class="trip-err"><b>Couldn\'t plan the trip.</b><br>'+escH(err.message)+(/key/i.test(err.message)?'<br><br>The AMV engine needs to be connected by the workspace owner.':'')+'</div>';
    $('trip-actions').innerHTML='<button class="btn" id="trip-back2">← Back</button>';
    on($('trip-back2'),'click',trip);
  }
}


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
    $('tp-actions').innerHTML='<button class="btn" id="tp-back2">← Back</button>';
    on($('tp-back2'),'click',()=>task(mode));
  }
}


window._tt = { trip, task, file };
})();
