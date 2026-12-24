/* THE JOB HUNT'S OWN SCREENS - fetched the first time somebody opens the
   job hunt profile or the job boards (published as jobhunt-view.js). The
   engine (AMVJobs) stays in the page, in src/app/17-jobhunt.js, because Crew
   reads it to know whether a job hunt has what it needs. */
/* THREE DIFFERENT THINGS, NEVER ONE (Build 26 audit A173): a search AMV keeps
   running, a draft waiting for you, and an application that has gone. AMV does
   not submit by itself, so only you can say one was sent - and that is what the
   last row records. */
function _jhStand(c){
  const t=c.targets||{}, look=[(t.roles||[]).join(', '),(t.locations||[]).join(', ')||(t.remote==='remote'?T('Remote'):'')].filter(Boolean).join(' · ');
  let drafts=0; try{ const mine=_cwJobs().filter(j=>/\bCV\b|job hunt/i.test(String(j.needs||''))||j.id==='job_hunt').map(j=>j.autoId).filter(Boolean); drafts=_cwApprovals().filter(a=>mine.indexOf(a.fromJob)>=0).length; }catch(e){}
  const sent=(c.applied||[]).filter(a=>a&&a.lane==='you');
  const row=(k,v,s)=>'<div class="jh-st"><dt>'+escH(T(k))+'</dt><dd>'+v+(s?'<span class="jh-st-s">'+escH(T(s))+'</span>':'')+'</dd></div>';
  return '<dl class="jh-stand" id="jh-stand">'+
    row('Saved search',escH(look||T('Nothing saved yet')))+
    row('Drafts to review',String(drafts)+(drafts?' <button type="button" class="pl2-link" id="jh-drafts">'+escH(T('Open them in Crew'))+'</button>':''),'Written for you, not sent')+
    row('Applications you sent',String(sent.length),'AMV never submits one by itself. Add each one you send, so it stays counted.')+
    '</dl>'+(sent.length?'<ul class="jh-sent">'+sent.slice(0,5).map(a=>'<li data-no-i18n>'+escH(a.title)+' · '+escH(new Date(a.at).toLocaleDateString(_loc()))+'</li>').join('')+'</ul>':'')+
    '<div class="jh-add"><input id="jh-sent-t" class="inp" maxlength="120" aria-label="'+escH(T('Role and company you applied to'))+'" placeholder="'+escH(T('Role and company you applied to'))+'"><button type="button" class="btn bs" id="jh-sent-go">'+escH(T('Add'))+'</button></div>';
}
function _jhStandWire(){
  const box=$('jh-standing'); if(!box) return;
  box.innerHTML=_jhStand(AMVJobs.cfg());
  on($('jh-drafts'),'click',()=>{ closeOvr(); setTab('crew'); });
  const add=()=>{ const v=$('jh-sent-t').value.trim(); if(!v){ $('jh-sent-t').focus(); return; } AMVJobs.record([{ lane:'you', title:v.slice(0,120), at:Date.now() }]); _jhStandWire(); $('jh-sent-t').focus(); };
  on($('jh-sent-go'),'click',add); on($('jh-sent-t'),'keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); add(); } });
}
/* Open the Job Hunt setup - captures the profile the engine needs. */
function openJobHunt(focus){
  const r=typeof $==='function' && $('ovr'); if(!r) { try{ setTab('crew'); }catch(e){} return; }
  const c=AMVJobs.cfg();
  if(!c.contact.name && S.user) c.contact.name=S.user.name||'';
  if(!c.contact.email && S.user) c.contact.email=S.user.email||'';
  const sites=(c.targets.sites||[]);
  const siteBox=(v,l)=>'<label class="jh-site"><input type="checkbox" class="jh-site-c" value="'+escH(v)+'"'+(sites.indexOf(v)>=0?' checked':'')+'> '+escH(T(l))+'</label>';
  const otherSites=sites.filter(x=>['LinkedIn','Indeed','Glassdoor','local'].indexOf(x)<0).join(', ');
  const val=v=>escH(v==null?'':String(v));
  /* The same centred page as every other step of connecting what a job needs
     (Nov 28) - a job needing this profile opens it the way another job opens
     its mailbox choices. */
  let forJob=null; try{ const id=typeof _cwResumeJob==='function'?_cwResumeJob():''; forJob=id&&typeof _cwFindJob==='function'?_cwFindJob(id):null; }catch(e){}
  r.innerHTML='<div class="ov cwc-ov" id="jh-bg"><div class="cwc cwk jh-page" role="dialog" aria-modal="true" aria-labelledby="jh-h">'+
    '<button class="cwp-x" data-dact="_dismissOvr" aria-label="'+escH(T('Close'))+'">\u2715</button>'+
    '<div class="cwc-inner">'+
    '<h1 class="cwc-t" id="jh-h">'+escH(T('Job hunt profile'))+'</h1>'+
    '<p class="cwc-lead">'+escH(forJob?T('For “{0}”.').replace('{0}', forJob.title)+' ':'')+escH(T('AMV finds roles that match it and prepares each application for you to review and send. Nothing goes to an employer without you.'))+'</p>'+
    '<div class="ml-modal ml-card" id="jh-standing"></div>'+
    '<div class="ml-modal ml-card jh-modal">'+
    '<div class="jh-form" style="display:flex;flex-direction:column;gap:11px">'+
      '<label class="jh-l">Roles to target<input id="jh-roles" class="inp" placeholder="e.g. Product Designer, UX Lead" value="'+val((c.targets.roles||[]).join(', '))+'"></label>'+
      '<label class="jh-l">Locations<input id="jh-loc" class="inp" placeholder="e.g. Remote, London, NYC" value="'+val((c.targets.locations||[]).join(', '))+'"></label>'+
      '<div style="display:flex;gap:10px">'+
        '<label class="jh-l" style="flex:1">Work style<select id="jh-remote" class="sel" aria-label="Work style"><option value="any"'+(c.targets.remote==='any'?' selected':'')+'>Any</option><option value="remote"'+(c.targets.remote==='remote'?' selected':'')+'>Remote</option><option value="onsite"'+(c.targets.remote==='onsite'?' selected':'')+'>On-site</option></select></label>'+
        '<label class="jh-l" style="flex:1">Min salary<input id="jh-sal" class="inp" type="number" placeholder="0" value="'+val(c.targets.salaryMin||'')+'"></label>'+
      '</div>'+
      '<div style="display:flex;gap:10px">'+
        '<label class="jh-l" style="flex:1">Your name<input id="jh-name" class="inp" value="'+val(c.contact.name)+'"></label>'+
        '<label class="jh-l" style="flex:1">Apply-from email<input id="jh-email" class="inp" type="email" value="'+val(c.contact.email)+'"></label>'+
      '</div>'+
      '<label class="jh-l">Common answers (so I do not have to ask): work authorization, earliest start, preferred hours'+
        '<input id="jh-auth" class="inp" placeholder="Work authorization (e.g. citizen, needs visa)" value="'+val(c.prefs.authorization)+'" style="margin-top:6px">'+
        '<input id="jh-start" class="inp" placeholder="Earliest start date" value="'+val(c.prefs.start)+'" style="margin-top:6px">'+
        '<input id="jh-hours" class="inp" placeholder="Preferred hours / availability" value="'+val(c.prefs.hours)+'" style="margin-top:6px">'+
      '</label>'+
      '<label class="jh-l">'+escH(T('Your CV'))+'<textarea id="jh-resume" class="inp" rows="4" placeholder="'+escH(T('Paste your CV'))+'">'+val((c.resumes[0]||{}).text)+'</textarea></label>'+
      '<label class="jh-l">'+escH(T('A cover letter'))+'<textarea id="jh-cover" class="inp" rows="4" placeholder="'+escH(T('Paste a cover letter - AMV tailors it to each posting'))+'">'+val(c.cover)+'</textarea></label>'+
      '<fieldset class="jh-l jh-sites" id="jh-sites"><legend>'+escH(T('Where to search'))+'</legend>'+siteBox('LinkedIn','LinkedIn')+siteBox('Indeed','Indeed')+siteBox('Glassdoor','Glassdoor')+siteBox('local','The job sites people use in my country')+
        '<input id="jh-sites-o" class="inp" aria-label="'+escH(T('Other sites, separated by commas'))+'" placeholder="'+escH(T('Other sites, separated by commas'))+'" value="'+val(otherSites)+'"></fieldset>'+
      '<label class="jh-l">Mode'+
        '<select id="jh-mode" class="sel" aria-label="Apply mode"><option value="ask"'+(c.mode==='ask'?' selected':'')+'>Show me each one before it is sent</option><option value="auto"'+(c.mode==='auto'?' selected':'')+'>Prepare as many as possible for one-tap sending</option></select>'+
      '<span style="font-size:var(--t-sm);color:var(--mu);display:block;margin-top:5px">Either way, nothing reaches an employer until you send it.</span></label>'+
    '</div>'+
    '<div style="display:flex;gap:9px;margin-top:16px"><button class="btn bs" id="jh-cancel" type="button">'+(forJob?'\u2190 '+escH(T('Back to the job')):escH(T('Cancel')))+'</button><button class="btn bp" id="jh-save" type="button" style="flex:1">'+escH(T('Save'))+'</button></div>'+
  '</div></div></div></div>';
  r.classList.add('on');
  _jhStandWire();
  /* Opened from one of the job's rows: straight to that field. */
  try{ const f={resume:'jh-resume',cover:'jh-cover',roles:'jh-roles',where:'jh-loc',sites:'jh-sites'}[focus]; const el=f&&$(f); if(el){ el.scrollIntoView({block:'center'}); (el.matches('fieldset')?el.querySelector('input'):el).focus(); } }catch(e){}
  on($('jh-cancel'),'click',()=>{ if(forJob){ try{ cwPeek(forJob.id); return; }catch(e){} } closeOvr(); });
  onBackdrop($('jh-bg'),_dismissOvr);
  on($('jh-save'),'click',()=>{
    const g=id=>{ const el=$(id); return el?el.value.trim():''; };
    const list=s=>s.split(',').map(x=>x.trim()).filter(Boolean);
    const c2=AMVJobs.cfg();
    c2.targets.roles=list(g('jh-roles')); c2.targets.locations=list(g('jh-loc'));
    c2.targets.remote=g('jh-remote')||'any'; c2.targets.salaryMin=+g('jh-sal')||0;
    c2.contact.name=g('jh-name'); c2.contact.email=g('jh-email');
    c2.prefs.authorization=g('jh-auth'); c2.prefs.start=g('jh-start'); c2.prefs.hours=g('jh-hours');
    const rt=g('jh-resume'); c2.resumes = rt ? [{id:'r1',name:'Resume',text:rt}] : [];
    c2.cover=g('jh-cover');
    c2.targets.sites=[...document.querySelectorAll('#jh-sites .jh-site-c:checked')].map(x=>x.value).concat(list(g('jh-sites-o')));
    c2.mode=g('jh-mode')||'ask';
    AMVJobs.save(c2);
    const miss=AMVJobs.missingInfo({}, c2);
    closeOvr();
    if(typeof toast==='function') toast(miss.length?(_tf('Saved. Still missing: {0}', miss.map(m=>({resume:T('Your CV'),cover:T('A cover letter'),name:T('Name'),email:T('Email'),roles:T('Roles to target'),where:T('Locations'),sites:T('Where to search')})[m.key]||m.key).join(', '))):'Job Hunt saved. Turn it on in Crew to start.','success');
    try{ if(S.tab==='crew') renderCrewView(); }catch(e){}
    /* Opened from a job that needed this profile: back to that job, which
       now shows it ticked and Run where Connect was. */
    if(!miss.length){ try{ if(typeof cwResumeIfAny==='function') cwResumeIfAny(); }catch(e){} }
  });
}
window.openJobHunt=openJobHunt;

/* ═══════════════════════════════════════════════════════════════════════
   JOB BOARDS, BY COUNTRY.

   The job hunt knew American boards. Somebody in Munich, Seoul, Warsaw or
   Mumbai does not use them, so the feature was decoration for most of the
   world. This is the catalogue, grouped by country, with the one thing a
   person actually needs to know about each: whether AMV can finish the
   application or only prepare it.

   That distinction is shown rather than buried, because it is the difference
   between "it applied for me overnight" and "there are twelve applications
   waiting for me to tap send", and finding that out the hard way is how
   somebody misses a deadline.
   ═══════════════════════════════════════════════════════════════════════ */
let _JOBB = null;

async function _jobBoardsLoad(){
  if(_JOBB) return _JOBB;
  try{ _JOBB = await AMV_API.jobBoards(); }catch(e){ _JOBB = null; }
  return _JOBB;
}

async function openJobBoards(){
  const r=$('ovr'); if(!r) return;
  r.innerHTML=_ovShell({ id:'jb', eyebrow:'Job hunt', title:'Job boards',
                         body:_waitRows(4) });
  _ovWire('jb');

  const cat=await _jobBoardsLoad();
  const b=$('jb-body'); if(!b) return;
  if(!cat||!cat.boards){ b.innerHTML='<div class="ml-err">'+escH(T(window.AMV_API&&AMV_API.live?'Could not load the boards. Try again in a moment.':'This needs AMV’s server, and this copy is not connected to one.'))+'</div>'; return; }

  const byC={};
  for(const x of cat.boards){ (byC[x.country]=byC[x.country]||[]).push(x); }
  const codes=Object.keys(byC).sort();
  /* Three words, because this is the whole point of the list. */
  const badge=(x)=> x.autoApply
    ? '<span class="jb-can">'+escH(T('Can go by email, once you approve it'))+'</span>'
    : '<span class="jb-prep">'+escH(T('AMV prepares it, you submit it'))+'</span>';

  b.innerHTML=
    '<p class="mu ml-intro">'+escH(String(cat.boards.length))+' boards across '+escH(String(cat.countries))+' countries. '+
      'Where a posting publishes an address, AMV writes the application and it goes from your own connected mailbox once you approve it. '+
      'Where the board only takes applications through its own form, AMV prepares everything and you submit it there.</p>'+
    '<div class="jb-list">'+codes.map(c=>{
      const list=byC[c];
      return '<div class="jb-c"><div class="jb-c-h">'+escH(list[0].flag+' '+c)+'</div>'+
        list.map(x=>'<div class="jb-row">'+
          /* THROUGH THE ALLOWLIST, like every other link in the product.

             These URLs come from AMV's own board registry, so nothing hostile
             is in them today - and that is exactly the argument that gets a
             guard skipped until the day the data comes from somewhere else.
             safeUrl admits http, https, same-origin paths and mailto, and
             returns empty for anything else, so a javascript: URL cannot be
             one link away from being clickable. */
          '<a class="jb-n" href="'+escH(safeUrl(x.url))+'" target="_blank" rel="noopener noreferrer">'+escH(x.name)+'</a>'+
          badge(x)+
          (x.note?'<div class="jb-note">'+escH(x.note)+'</div>':'')+
        '</div>').join('')+'</div>';
    }).join('')+'</div>'+
    '<div class="ml-foot"><span class="mu" style="font-size:var(--t-xs)">'+_tf('Up to {0} applications a day, so your own address is never treated as bulk mail.', escH(String(cat.dailyCap)))+'</span></div>';
}
window.openJobBoards = openJobBoards;
window._jhView = true;
