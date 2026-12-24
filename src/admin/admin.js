/* AMV's owner console - the Command Center, its fraud review and its user
   list, and the owner's cards in Settings - fetched the first time the owner opens it (_loadAdmin), the way the
   Office exporter and the spreadsheet editor are. Every visitor used to
   download it with the page: about 11KB gzipped that only one person reads.

   It is a classic script, so these function declarations land on window just
   as they did inside the page. The admin token helpers stay in the page
   (08-admin-fraud.js): the dashboard and design surfaces use them too. */
function _fraudAct(arg){
  const s=String(arg); const i=s.indexOf('::'); if(i<0) return;
  const id=s.slice(0,i), action=s.slice(i+2);
  AMVFraud.resolve(id, action);
  try{ if(typeof toast==='function') toast('Recorded: '+(AMVFraud.ACTION_LABEL[action]||action),'info'); }catch(e){}
  try{ if(S.tab==='admin') renderAdminView(); }catch(e){}
}
window._fraudAct=_fraudAct;

/* Render one full fraud assessment as an operator card. */
function _fraudCard(a){
  const rc={low:'#5bb37f',medium:'var(--mu)',high:'#ff8c42',critical:'#e06464'};
  const chips=(arr)=>arr.map(x=>'<span class="fr-chip">'+escH(x)+'</span>').join('');
  const linkRows=[];
  const L=a.linked||{};
  [['accounts','Accounts'],['devices','Devices'],['payments','Payments'],['addresses','Addresses'],['transactions','Transactions']].forEach(([k,lbl])=>{
    if(L[k]&&L[k].length) linkRows.push('<div class="fr-link"><span class="fr-link-l">'+lbl+'</span><span class="fr-link-v">'+chips(L[k])+'</span></div>');
  });
  const resolved=a.resolution;
  const acts=['allow','request_verification','restrict','temporary_hold','escalate'];
  const actBtns=acts.map(x=>'<button class="fr-actbtn'+(x===a.action?' rec':'')+(resolved&&resolved.action===x?' chosen':'')+'" data-dact="_fraudAct" data-darg="'+a.id+'::'+x+'">'+escH(AMVFraud.ACTION_LABEL[x])+(x===a.action?' ★':'')+'</button>').join('');
  return '<div class="fr-card">'+
    '<div class="fr-top">'+
      '<span class="fr-risk" style="background:'+rc[a.risk]+'">'+escH(a.riskLabel)+' risk</span>'+
      '<span class="fr-cat">'+escH(a.categoryLabel)+'</span>'+
      '<span class="fr-grp">'+escH(AMVFraud.GROUPS[a.group]||a.group)+'</span>'+
      '<span class="fr-conf">'+Math.round(a.confidence*100)+'% confidence</span>'+
      (a.humanReview?'<span class="fr-human">Human review</span>':'')+
    '</div>'+
    '<div class="fr-meta">Subject: <b>'+escH(a.subject)+'</b> · '+escH(a.type)+(a.amount?' · $'+a.amount:'')+' · '+_admAgo(new Date(a.ts).toISOString())+'</div>'+
    (a.insufficientEvidence?'<div class="fr-insuf">'+escH(a.insufficientStatement)+'</div>':'')+
    (a.signals.length?'<div class="fr-sec"><div class="fr-sec-h">Triggering signals</div><ul class="fr-list">'+a.signals.map(s=>'<li>'+escH(s.label)+'</li>').join('')+'</ul></div>':'')+
    (a.context.length?'<div class="fr-sec"><div class="fr-sec-h">Context (not scored)</div><ul class="fr-list">'+a.context.map(s=>'<li>'+escH(s.label)+'</li>').join('')+'</ul></div>':'')+
    (linkRows.length?'<div class="fr-sec"><div class="fr-sec-h">Linked entities</div><div class="fr-links">'+linkRows.join('')+'</div></div>':'')+
    '<div class="fr-sec"><div class="fr-sec-h">Legitimate explanations</div><ul class="fr-list ok">'+a.legitimate.map(x=>'<li>'+escH(x)+'</li>').join('')+'</ul></div>'+
    '<div class="fr-sec"><div class="fr-sec-h">Minimum evidence to decide</div><ul class="fr-list">'+a.minEvidence.map(x=>'<li>'+escH(x)+'</li>').join('')+'</ul></div>'+
    '<div class="fr-rec">Recommended: <b>'+escH(a.actionLabel)+'</b>'+(a.humanReview?' - send to a person, do not auto-enforce.':'')+'</div>'+
    '<div class="fr-acts">'+actBtns+'</div>'+
    '<div class="fr-sec"><div class="fr-sec-h">Who has it</div>'+(resolved?'Decided by you':a.humanReview?'Waiting for your decision':'Open - AMV took no action by itself')+'</div>'+
    '<div class="fr-sec"><div class="fr-sec-h">Timeline</div><ol class="fr-list fr-time">'+[[a.ts,'Flagged: '+a.categoryLabel]].concat(resolved?[[resolved.ts,'You chose: '+resolved.label]]:[]).map(x=>'<li><time datetime="'+new Date(x[0]).toISOString()+'">'+escH(new Date(x[0]).toLocaleString())+'</time> '+escH(x[1])+'</li>').join('')+'</ol></div>'+
  '</div>';
}

function _adminAbuseSignals(){
  // derive anomaly signals from the AEGIS event ring buffer
  const log=(typeof AEGIS!=='undefined'&&AEGIS._loadLog)?AEGIS._loadLog():[];
  const now=Date.now(); const HOUR=3600000;
  const recent=log.filter(e=>{ const t=Date.parse(e.ts||0); return t && (now-t)<HOUR; });
  const errors=recent.filter(e=>e.event==='api_error'||e.event==='exception');
  const blocks=recent.filter(e=>e.event==='ratelimit_block');
  const authFails=log.filter(e=>e.event==='auth_fail').slice(-50);
  const reqs=recent.filter(e=>e.event==='request');
  const signals=[];
  if(reqs.length>120) signals.push({sev:'warn', title:'High request volume', detail:reqs.length+' requests in the last hour - watch for a runaway loop or heavy user.'});
  if(errors.length>=8) signals.push({sev:'crit', title:'Error-rate spike', detail:errors.length+' errors in the last hour. Check the AI backend and recent changes.'});
  if(blocks.length>=3) signals.push({sev:'warn', title:'Rate-limit blocks firing', detail:blocks.length+' requests were blocked by guardrails this hour.'});
  if(authFails.length>=5) signals.push({sev:'warn', title:'Repeated failed sign-ins', detail:authFails.length+' recent failed logins - possible credential-stuffing.'});
  return { signals, errors:errors.length, blocks:blocks.length, reqs:reqs.length, authFails:authFails.length };
}
/* ============================================================
   ADMIN COMMAND CENTER (operator-only) - full executive + ops
   dashboard. Tabbed: Overview · Users · Revenue · AI & Usage ·
   Infrastructure · Security · Product · Growth. Real data where
   we have it (usage, cost, users, errors, models, features);
   backend-fed panels where production infra is required (clearly
   labeled - never fabricated numbers).
   ============================================================ */
/* AMV-090: the operator had two homes. Money owed to sellers, the weekly
   digest and go-live readiness lived only under Settings; everything else lived
   here. Nothing said which screen to use, so half the operator's job was
   somewhere they had no reason to look.

   Rather than deleting either surface, the three that were stranded are
   rendered HERE too, from the same functions - so there is one place to run the
   business, and Settings keeps working for anyone already using it. */
const _ADMIN_TABS=[
  ['overview','Overview'],['business','Business'],['users','Users'],['finance','Finance'],['refunds','Refunds'],['revenue','Revenue'],
  ['ai','AI & Usage'],['infra','Infrastructure'],['security','Security'],['fraud','Fraud Monitor'],
  ['product','Product'],['growth','Growth']
];
function _admMetrics(){
  // gather everything we can from real local/AEGIS data
  const u=(typeof AEGIS!=='undefined')?AEGIS.usage():{reqs:0,inTok:0,outTok:0,costUSD:0,errors:0};
  const log=(typeof AEGIS!=='undefined'&&AEGIS._loadLog)?AEGIS._loadLog():[];
  const now=Date.now();
  const since=(ms)=>log.filter(e=>{const t=Date.parse(e.ts||0);return t&&(now-t)<ms;});
  const modelUse={};
  log.filter(e=>e.event==='usage').forEach(e=>{ const m=e.model||(e.data&&e.data.model)||'unknown'; modelUse[m]=(modelUse[m]||0)+1; });
  const featureUse={};
  log.filter(e=>e.event==='feature').forEach(e=>{ const f=e.name||(e.data&&e.data.name)||'other'; featureUse[f]=(featureUse[f]||0)+1; });
  return { u, log, since, modelUse, featureUse,
    reqs1h:since(3600000).filter(e=>e.event==='request').length,
    reqs24h:since(86400000).filter(e=>e.event==='request').length,
    errors24h:since(86400000).filter(e=>e.event==='api_error'||e.event==='exception'||e.event==='error').length,
    authFails24h:since(86400000).filter(e=>e.event==='auth_fail').length };
}
/* WHAT A FIGURE COVERS, ON EVERY CARD (Build 26 audit A219): the period, the
   currency when there is money, and where it came from - with the exact time
   when that is the server. A number without them cannot be acted on. */
/* A bucket's upper edge, in words: "under 2 s". */
function _admUnder(v){
  if(v==null) return '-';
  const over=/^over /.test(String(v)), n=+String(v).replace(/^over /,'');
  return (over?'over ':'under ')+(n<1000?n+' ms':n<60000?(n/1000)+' s':(n/60000)+' min');
}
function _admCovers(period, money, src){
  const at=t=>t?new Date(t).toISOString().slice(0,16).replace('T',' ')+' UTC':'';
  const from=src==='here'?'this browser only':src&&src.at?'as of '+at(src.at):'';
  return [period, money?'US dollars':'', from].filter(Boolean).join(' \u00b7 ');
}
/* A LIST OF CASES (Build 26 audit A221): which filter is on and how many it
   leaves, an empty state that says whether there are none or none like this,
   and a way back to all. Rows are drawn by the caller. */
function _admCases(host, o){
  if(!host) return;
  let f=o.start||o.filters[0][0], q='';
  const paint=()=>{
    const flt=o.filters.find(x=>x[0]===f), term=q.trim().toLowerCase();
    const hits=o.items.filter(x=>flt[2](x)&&(!term||String(o.text(x)).toLowerCase().includes(term)));
    host.querySelectorAll('[data-admf]').forEach(b=>{ const on=b.dataset.admf===f; b.setAttribute('aria-pressed',on); b.classList.toggle('on',on); });
    host.querySelector('.adm-cases-n').textContent=hits.length+' of '+o.items.length+' '+o.noun+(flt[0]==='all'?'':', '+flt[1].toLowerCase())+(term?', matching \u201c'+q.trim()+'\u201d':'');
    host.querySelector('.adm-cases-l').innerHTML=hits.length?hits.slice(0,o.max||200).map(o.row).join('')
      : '<div class="adm-empty" role="status">'+escH(o.items.length?'None like this.':o.none)+(o.items.length?' <button type="button" class="pl2-link" data-admall="1">Show all</button>':'')+'</div>';
  };
  host.innerHTML='<div class="adm-cases-h"><div class="adm-cases-f" role="group" aria-label="Filter">'+o.filters.map(x=>'<button type="button" class="cj-chip" data-admf="'+x[0]+'">'+escH(x[1])+' '+o.items.filter(x[2]).length+'</button>').join('')+'</div>'+
    (o.items.length>5?'<input type="search" id="'+o.id+'-q" class="inp" aria-label="Search" placeholder="Search">':'')+'<span class="adm-cases-n" role="status"></span></div><div class="adm-cases-l '+(o.cls||'')+'"></div>';
  host.onclick=e=>{ const b=e.target.closest('[data-admf],[data-admall]'); if(!b) return; if(b.dataset.admall){ f=o.filters.find(x=>x[0]==='all')[0]; q=''; const i=$(o.id+'-q'); if(i) i.value=''; } else f=b.dataset.admf; paint(); };
  const i=$(o.id+'-q'); if(i) on(i,'input',()=>{ q=i.value; paint(); });
  paint();
}
/* WHAT EACH COUNTRY'S LISTS RANK BY (Build 26 audit A047): the source, the month of the visits, the
   day the list was made, the market and the category, beside how many it holds - read from the very
   file the page draws from. The lists are built by the country-data workflow and never by hand. */
function _admListsHTML(){
  const all = window.CW_WORLD_COUNTRIES || [['US','United States']];
  return '<div><label for="adm-lists-cc">Market</label> <select id="adm-lists-cc" class="inp">'+all.map(([c,n]) => '<option value="'+c+'"'+(c === 'US' ? ' selected' : '')+'>'+escH(n)+'</option>').join('')+'</select><div id="adm-lists" role="status" aria-live="polite">'+_waitRows(4)+'</div></div>';
}
function _admWireLists(){
  const sel = $('adm-lists-cc'); if(!sel) return;
  const paint = async () => {
    const cc = sel.value, box = $('adm-lists'); if(!box) return;
    try{
      const r = await fetch('countries/'+cc+'.json'); if(sel.value !== cc) return;
      if(r.status === 404){ box.innerHTML = '<div class="adm-empty">AMV holds no list of its own for this country.</div>'; return; }
      if(!r.ok) throw new Error('status '+r.status);
      const d = await r.json(); if(sel.value !== cc || !document.body.contains(box)) return;
      const month = String((/\((\d{6})\)/.exec(d.source || '') || [])[1] || '').replace(/^(\d{4})(\d\d)$/, '$1-$2'), rows = Object.entries(d.kinds || {}).sort((a,b) => b[1].length - a[1].length);
      box.innerHTML = '<p class="vsub">'+escH(d.source || 'No source is recorded in this file.')+'</p><div class="adm-fin-table-wrap"><table class="adm-fin-table"><thead><tr><th scope="col">Category</th><th scope="col">Market</th><th scope="col">Entries</th><th scope="col">With visits there</th><th scope="col">Visits of</th><th scope="col">Made on</th></tr></thead><tbody>'+
        rows.map(([k,l]) => '<tr><td>'+escH(k)+'</td><td>'+escH(d.cc || cc)+'</td><td>'+l.length+'</td><td>'+l.filter(x => x.r).length+'</td><td>'+escH(month || 'not recorded')+'</td><td>'+escH(d.generated || 'not recorded')+'</td></tr>').join('')+'</tbody></table></div>';
    }catch(e){ if(sel.value === cc && document.body.contains(box)) box.innerHTML = '<div class="adm-empty">That country\u2019s file could not be read ('+escH(String(e.message || e))+'). Choose it again to retry.</div>'; }
  };
  on(sel,'change',paint); paint();
}
function _admStat(v,l,accent){ return '<div class="adm-stat"><div class="adm-stat-v"'+(accent?' style="color:'+accent+'"':'')+'>'+v+'</div><div class="adm-stat-l">'+l+'</div></div>'; }
function _admCard(title, body, sub, subCls){ return '<div class="ss2"><h3>'+title+(sub?' <span class="'+(subCls||'adm-live')+'">'+sub+'</span>':'')+'</h3>'+body+'</div>'; }
function _admPending(what){ return '<div class="adm-pending"><span class="adm-pending-dot"></span>'+escH(what)+' - populates live once the backend is connected.</div>'; }
function _admBars(obj, emptyMsg){
  const keys=Object.keys(obj); if(!keys.length) return '<div class="adm-empty">'+(emptyMsg||'No data yet.')+'</div>';
  const max=Math.max(...keys.map(k=>obj[k]));
  return '<div class="adm-barlist">'+keys.sort((a,b)=>obj[b]-obj[a]).map(k=>'<div class="adm-brow"><span class="adm-brow-l">'+escH(k)+'</span><div class="adm-brow-track"><div class="adm-brow-fill" style="width:'+Math.max(4,obj[k]/max*100)+'%"></div></div><span class="adm-brow-v">'+obj[k]+'</span></div>').join('')+'</div>';
}

/* The prompt the Command Center shows when it has no token yet. Rendered into
   the page rather than a modal so it cannot be missed behind other UI. */
/* CONFIRM IT IS YOU, NOT PASTE A SECRET (Build 24 audit A72). The owner -
   or staff named on the Worker, read-only - confirms with the account's own
   password or authenticator code, and the server opens a 30-minute operator
   session in their name. The Worker's ADMIN_TOKEN still works, behind a
   link, for the day signing in is what is broken. */
function _admTokenPromptHTML(msg){
  return '<div class="adm-tokwrap">'+
    '<div class="adm-tokmsg">'+escH(msg || T('Confirm it is you to open the platform figures. The session lasts 30 minutes and everything done in it is recorded under your name.'))+'</div>'+
    '<div class="adm-tokrow">'+
      '<label class="sr-only" for="adm-pw">'+escH(T('Your password or authenticator code'))+'</label>'+
      '<input id="adm-pw" type="password" autocomplete="current-password" class="inp" placeholder="'+escH(T('Your password or authenticator code'))+'">'+
      '<button class="btn bp" id="adm-pw-go" type="button">'+escH(T('Confirm'))+'</button>'+
    '</div>'+
    '<div class="adm-toknote"><button type="button" class="lnk-inline" id="adm-tok-show" aria-expanded="false" aria-controls="adm-tok-box">'+escH(T('Use the Worker token instead'))+'</button>'+
      '<div id="adm-tok-box" style="display:none"><div class="adm-tokrow">'+
        '<label class="sr-only" for="adm-tok">Admin token</label>'+
        '<input id="adm-tok" type="password" autocomplete="new-password" class="inp" placeholder="Admin token">'+
        '<button class="btn bs" id="adm-tok-go" type="button">Load</button>'+
      '</div>Kept in memory for this tab only - never written to this device.</div></div>'+
  '</div>';
}
async function _admSessionStart(){
  const v = ((document.getElementById('adm-pw') || {}).value || '').trim();
  if(!v) return;
  const proof = /^\d{6}$/.test(v) ? { totp: v } : { password: v };
  S._admStatsError = '';
  try{
    const r = await AMV_API._fetch('/v1/admin/session', { method: 'POST', body: JSON.stringify({ proof }) });
    const d = await r.json().catch(() => ({}));
    if(r.ok && d.token){ _setAdminToken(d.token); S._admRole = d.role; _admFetchStats(); return; }
    S._admStatsError = d.code === 'not_operator' ? T('This account is not an operator of this AMV.') : (d.error || T('That did not confirm it is you.'));
  }catch(e){ S._admStatsError = T('Could not reach the backend.'); }
  try{ if(S.tab==='admin') renderAdminView(); }catch(e){}
}
function _wireAdmTokenPrompt(root){
  const go = () => {
    const v = (document.getElementById('adm-tok') || {}).value || '';
    if(!v.trim()){ return; }
    _setAdminToken(v);
    S._admStatsError = '';
    _admFetchStats();
  };
  const b = (root || document).querySelector('#adm-tok-go'); if(b) on(b,'click',go);
  const pb = (root || document).querySelector('#adm-pw-go'); if(pb) on(pb,'click',_admSessionStart);
  const sh = (root || document).querySelector('#adm-tok-show'), bx = (root || document).querySelector('#adm-tok-box');
  if(sh && bx) on(sh,'click',()=>{ const open = bx.style.display === 'none'; bx.style.display = open ? '' : 'none'; sh.setAttribute('aria-expanded', String(open)); if(open){ const i = document.getElementById('adm-tok'); if(i) i.focus(); } });
  const pi = (root || document).querySelector('#adm-pw');
  if(pi) on(pi,'keydown',(e)=>{ if(e.key==='Enter'){ e.preventDefault(); _admSessionStart(); } });
  const i = (root || document).querySelector('#adm-tok');
  if(i) on(i,'keydown',(e)=>{ if(e.key==='Enter'){ e.preventDefault(); go(); } });
}

function renderAdminView(){
  const vc=$('vc'); if(!vc) return;
  if(!isAdmin()){ vc.innerHTML='<div class="sv fi"><div class="vi"><h2>Admin</h2><p class="vsub">This area is for the workspace operator.</p></div></div>'; return; }
  const tab=S._adminTab||'overview';
  const backendLive=_aiBackendReady();
  const live=S._admStats;  // real cross-user platform stats (from backend), if loaded
  // pull real platform-wide stats when backend is live. Re-fetch if stale (>3 min)
  // so the dashboard keeps reflecting current cross-user activity.
  const stale = S._admStats && (Date.now()-(S._admStats.generatedAt||0) > 180000);
  /* Only fetch when there is a token to fetch WITH. Firing without one used to
     produce a guaranteed 403 that surfaced as "network error". */
  if((apiBase()||'') && _adminToken() && (!S._admStats || stale) && !S._admStatsLoading){ _admFetchStats(); }
  vc.innerHTML='<div class="sv fi"><div class="vi">'+
    '<span class="eyebrow">Operator</span>'+
    '<h2>Command Center</h2>'+
    '<p class="vsub">Everything running your platform - live metrics, revenue, infrastructure, security. '+
      (live?'<span class="adm-livebadge">● Live · all users</span> updated '+_admAgo(live.generatedAt)+' <time datetime="'+escH(new Date(live.generatedAt||0).toISOString())+'">('+escH(new Date(live.generatedAt||0).toISOString().slice(0,16).replace('T',' '))+' UTC)</time>':
       backendLive?(S._admStatsLoading?'Loading live platform data…':'<button class="adm-refresh" data-admrefresh="1">Load live platform data</button>'):
       'Local metrics (this device). Connect the backend for platform-wide data.')+'</p>'+
    '<div class="adm-tabs">'+_ADMIN_TABS.map(t=>'<button class="adm-tab'+(t[0]===tab?' on':'')+'" data-atab="'+t[0]+'">'+t[1]+'</button>').join('')+'</div>'+
    /* Gated on a backend URL, not on being signed in. The admin token is a
       separate credential from the user session - requiring a session here
       would hide the prompt from an operator who has one but not the other. */
    ((apiBase()||'') && !live && !S._admStatsLoading ? _admTokenPromptHTML(S._admStatsError) : '')+
    /* UNKNOWN IS NOT ZERO (Build 24 audit A58). Without the platform's data
       every figure below is this browser's own log, and $0 spend or 0.0%
       errors from it said nothing about production while looking healthy. */
    (live ? '' : '<div class="fp-warn" role="status" style="margin:12px 0"><b>Not the platform\u2019s figures.</b> '+(backendLive ? 'Live data has not loaded yet' : 'AMV\u2019s servers are not connected')+
      ', so what follows is this browser\u2019s own log. A zero here does not mean nothing happened; a dash means it is not known.</div>')+
    '<div id="adm-body"></div>'+
  '</div></div>';
  vc.querySelectorAll('[data-atab]').forEach(b=>on(b,'click',()=>{ S._adminTab=b.dataset.atab; renderAdminView(); }));
  const rb=vc.querySelector('[data-admrefresh]'); if(rb) on(rb,'click',()=>{
    // No token, no request - ask for one rather than firing a call that cannot pass.
    if(!_adminToken()){ const i=document.getElementById('adm-tok'); if(i) i.focus(); return; }
    _admFetchStats();
  });
  _wireAdmTokenPrompt(vc);
  _admRenderTab(tab, backendLive, live);
}
/* Fetch real cross-user platform stats from the backend and cache them. */
async function _admFetchStats(){
  const base=apiBase()||'';
  /* The ADMIN token, not the signed-in user's. These endpoints are gated on the
     Worker's ADMIN_TOKEN secret; sending an access token here was a request
     that could only ever be refused. */
  const tok=_adminToken();
  if(!base || !tok){ S._admStatsError = !base ? 'Connect your backend first (Settings \u2192 Live/Backend).' : ''; return; }
  S._admStatsLoading=true; S._admStatsError='';
  try{ if(S.tab==='admin') renderAdminView(); }catch(e){}
  try{
    const r=await fetchDeadline(base.replace(/\/$/,'')+'/v1/admin/stats',{headers:{'Authorization':'Bearer '+tok}},15000);
    if(r.ok){ S._admStats=await r.json(); }
    else if(r.status===403){
      // A wrong token is a wrong token - say so, and drop it so the next
      // attempt asks again instead of retrying something already rejected.
      _clearAdminToken();
      const d = await r.json().catch(() => ({}));
      S._admStatsError = d.code === 'admin_session_expired' ? T('Your operator session has ended. Confirm it is you again to carry on.') : 'That admin token was rejected.';
    }
    else { _logErr('adminStats', new Error('HTTP '+r.status)); S._admStatsError='Could not load platform stats ('+r.status+').'; }
  }catch(e){ _logErr('adminStats', e); S._admStatsError='Could not reach the backend.'; }
  S._admStatsLoading=false;
  try{ if(S.tab==='admin') renderAdminView(); }catch(e){}
}
/* Fetch the real financial statement (all transactions) from the backend. */
async function _admFetchFinance(){
  const base=apiBase()||''; const tok=_adminToken();
  if(!base || !tok){ return; }
  if(S._admFinanceLoading) return;
  S._admFinanceLoading=true;
  try{
    const r=await fetchDeadline(base.replace(/\/$/,'')+'/v1/admin/finance',{headers:{'Authorization':'Bearer '+tok}},15000);
    if(r.ok){ S._admFinance=await r.json(); S._admFinanceAt=Date.now(); }
    /* A failed answer is not "Stripe isn't connected", which is what this said,
       and a dropped connection said "Loading" for ever. */
    else { _logErr('adminFinance', new Error('HTTP '+r.status)); S._admFinanceErr='The transactions could not be loaded (the server answered '+r.status+').'; }
  }catch(e){ _logErr('adminFinance', e); S._admFinanceErr='The transactions could not be loaded - the server did not answer.'; }
  S._admFinanceLoading=false;
  try{ if(S.tab==='admin') renderAdminView(); }catch(e){}
}
/* Growth block: signups today, WoW trend, conversion, active - plus a 30-day
   signup sparkline. The numbers that tell you if the business is actually
   growing, rendered from the real backend series. */
function _admGrowthBlock(live, backendLive){
  if(!live || !live.growth){
    return backendLive ? '<div class="adm-users-loading">Loading growth data…</div>'
                       : _admPending('Signups over time, conversion rate, active users');
  }
  const g=live.growth, uu=live.users||{};
  const wow = (g.wowGrowthPct==null) ? '-' : (g.wowGrowthPct>=0?'+':'')+g.wowGrowthPct+'%';
  const wowColor = (g.wowGrowthPct==null) ? '' : (g.wowGrowthPct>=0 ? '#5bb37f' : '#ff6b6b');
  const spark=_admSparkline((g.signups30||[]).map(d=>d.count));
  return '<div class="adm-kpi-grid">'+
      _admKpi('Signups today', String(g.signupsToday!=null?g.signupsToday:'-'), 'New accounts')+
      _admKpi('This week', String(g.signups7!=null?g.signups7:'-'), 'Signups (7d)')+
      _admKpi('WoW growth', wow, 'vs previous 7d', wowColor)+
      _admKpi('Conversion', (uu.conversionPct!=null?uu.conversionPct+'%':'-'), 'Free → paid')+
      _admKpi('Active today', String(uu.activeToday!=null?uu.activeToday:'-'), 'Signed-in users')+
      _admKpi('ARPU', (live.revenue&&live.revenue.arpu!=null?'$'+live.revenue.arpu:'-'), 'Avg revenue / paying user')+
      /* The invite loop, measured. A conversion counts only when an invited
         account has actually started using AMV, so this is activation through
         referral - not links clicked. */
      _admKpi('Referrals', String(g.referrals7!=null?g.referrals7:'-'), 'Converted (7d)')+
      _admKpi('Referral share', (g.referralSharePct!=null?g.referralSharePct+'%':'-'), 'Of this week\u2019s signups')+
    '</div>'+
    '<div class="adm-spark-wrap"><div class="adm-spark-lbl">Signups, last 30 days</div>'+spark+'</div>';
}

/* A tiny inline SVG sparkline - no library, scales to the data. */
function _admSparkline(values){
  if(!values || !values.length) return '';
  const w=280, h=44, pad=3;
  const max=Math.max(1, ...values);
  const step=(w-pad*2)/Math.max(1,(values.length-1));
  const pts=values.map((v,i)=>{
    const x=pad+i*step;
    const y=h-pad-(v/max)*(h-pad*2);
    return x.toFixed(1)+','+y.toFixed(1);
  });
  const line=pts.join(' ');
  const area='0,'+h+' '+pts.map(p=>p).join(' ')+' '+w+','+h;
  return '<svg class="adm-spark" viewBox="0 0 '+w+' '+h+'" width="100%" height="'+h+'" preserveAspectRatio="none">'+
    '<polygon points="'+area+'" fill="var(--accent)" opacity="0.12"/>'+
    '<polyline points="'+line+'" fill="none" stroke="var(--accent)" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>'+
  '</svg>';
}

function _admRenderTab(tab, backendLive, live){
  const el=$('adm-body'); if(!el) return;
  if(tab==='refunds'){
    el.innerHTML='<div class="ss2"><h3>Refund requests</h3>'
      +'<p class="adm-fin-note">The policy: within 14 days of a charge, with under 20% of the plan used, people refund themselves once a year. Everything else lands here - approve refunds the charge at Stripe and ends the plan it paid for; decline refunds nothing. The person sees your answer on Billing.</p>'
      +'<div id="adm-rf">'+(backendLive?'<div class="fd-loading">Loading requests\u2026</div>':_admPending('Refund requests'))+'</div></div>';
    if(backendLive) _admRefundsLoad();
    return;
  }
  const m=_admMetrics(); const u=m.u;
  const sev={crit:'#e06464',warn:'var(--mu)',ok:'#5bb37f'};
  const cap=(typeof AEGIS!=='undefined'&&AEGIS.cfg)?AEGIS.cfg.dailyTokenCap:2000000;
  const used=u.inTok+u.outTok; const pct=Math.min(used/cap*100,100);
  const src=live?{at:live.generatedAt}:'';
  const errRate=u.reqs?((u.errors/u.reqs)*100):0;

  if(tab==='business'){
    /* The three operator jobs that used to live only in Settings. Same
       functions, so they can never drift apart from the other screen. */
    el.innerHTML =
      '<div id="fd-payouts"><div class="fd-loading">Checking what is owed\u2026</div></div>'+
      _digestCardHTML()+
      '<div class="ss2"><h3>Go-live status</h3>'+
        '<div class="golive" id="golive-body"><div class="fd-loading">Checking your deployment\u2026</div></div>'+
      '</div>';
    _wireDigestCard(); _loadPayouts(); _loadReadiness();
    return;
  }

  if(tab==='overview'){
    const ab=_adminAbuseSignals();
    el.innerHTML=
      _admCard('Executive summary','<div class="adm-stats">'+
        _admStat('$'+u.costUSD.toFixed(2),'Spend today')+
        _admStat(u.reqs.toLocaleString(),'API requests today')+
        _admStat((used>=1000?(used/1000).toFixed(1)+'k':used),'Tokens today')+
        _admStat(errRate.toFixed(1)+'%','Error rate', errRate>5?sev.crit:'')+
      '</div>'+
      '<div class="adm-stats" style="margin-top:12px">'+
        _admStat(m.reqs24h.toLocaleString(),'Requests (24h)')+
        _admStat(m.errors24h.toLocaleString(),'Errors (24h)', m.errors24h>0?sev.warn:'')+
        _admStat(m.authFails24h.toLocaleString(),'Failed logins (24h)', m.authFails24h>3?sev.warn:'')+
        _admStat((typeof AEGIS!=='undefined'&&AEGIS._loadLog)?AEGIS._loadLog().length:0,'Audit events')+
      '</div>', _admCovers('today and the last 24 hours',1,'here'))+
      _admCard('Safety signals','<div class="adm-mini-signals">'+(ab.signals.length?ab.signals.map(s=>'<div class="adm-signal '+s.sev+'"><span class="adm-signal-dot" style="background:'+sev[s.sev]+'"></span><div><b>'+escH(s.title)+'</b><span>'+escH(s.detail)+'</span></div></div>').join(''):'<div class="adm-allclear"><span class="adm-signal-dot" style="background:'+sev.ok+'"></span> '+(live?'All clear - no anomalies in the last hour.':'Nothing in this browser\u2019s log in the last hour. Platform alerts need the servers.')+'</div>')+'</div>','last hour')+
      _admCard('Live KPIs','<div class="adm-kpi-grid">'+
        _admKpi('MRR', live?'$'+live.revenue.estMRR.toLocaleString():(backendLive?'…':'-'), 'Monthly recurring')+
        _admKpi('ARR', live?'$'+live.revenue.estARR.toLocaleString():(backendLive?'…':'-'), 'Annual recurring')+
        _admKpi('Paying users', live?live.users.paying.toLocaleString():(backendLive?'\u2026':'-'), 'Active subscriptions')+
        _admKpi('Total users', live?live.users.total.toLocaleString():(backendLive?'…':'-'), 'All time')+
      '</div>'+(live?'':backendLive?'':_admPending('Revenue & user totals')), live?_admCovers('right now',1,src):'')+
      _admCard('Growth', _admGrowthBlock(live, backendLive), live&&live.growth?_admCovers('today, last 7 and last 30 days',1,src):'');
  }
  else if(tab==='finance'){
    const f=S._admFinance;
    let totalsHtml;
    if(!f && S._admFinanceErr){
      totalsHtml = '<div class="adm-empty" role="alert">'+escH(S._admFinanceErr)+' <button type="button" class="btn bs" id="adm-fin-again">Try again</button></div>';
    } else if(!f){
      totalsHtml = backendLive
        ? '<div class="adm-users-loading">Loading transactions\u2026</div>'
        : _admPending('Real transactions (all payments, refunds, net) - connect the backend');
    } else if(f.configured===false){
      totalsHtml = '<div class="adm-fin-note">Stripe isn\u2019t connected yet. Set STRIPE_SECRET_KEY to see real transactions here.</div>';
    } else {
      /* Each currency on its own row: a euro and a dollar are not two of
         anything, so nothing here adds them (Nov 7 audit FIN-022). */
      const t=f.totals||{};
      const money=_admMoney;
      const by=f.byCurrency||{ [t.currency||'USD']: t };
      totalsHtml=Object.keys(by).map(cur=>{ const b=by[cur]||{}; return '<div class="adm-stats">'+
        _admStat(escH(money(b.gross,cur)),'Gross received'+(Object.keys(by).length>1?' ('+escH(cur)+')':''))+
        _admStat(escH(money(b.refunded,cur)),'Refunded', '')+
        _admStat(escH(money(b.net,cur)),'Net', '#5bb37f')+
        _admStat((b.count||0).toLocaleString(),'Transactions')+
      '</div>'; }).join('')+(t.scope==='page'?'<p class="adm-note">These totals cover the transactions on this page, not all time.</p>':'');
    }
    let tableHtml='';
    if(f && f.configured!==false && (f.transactions||[]).length){
      tableHtml='<div class="adm-fin-table-wrap"><table class="adm-fin-table"><thead><tr>'+
        '<th>Date</th><th>Customer</th><th>Method</th><th>Amount</th><th>Status</th><th>Card</th><th></th></tr></thead><tbody>'+
        f.transactions.map(tx=>'<tr>'+
          '<td>'+new Date(tx.date).toLocaleDateString()+'</td>'+
          '<td class="adm-fin-email">'+escH(tx.email||'-')+'</td>'+
          '<td><span class="adm-fin-prov p-'+escH(tx.provider||'')+'">'+escH((tx.provider||'-').replace(/^\w/,c=>c.toUpperCase()))+'</span></td>'+
          '<td class="adm-fin-amt">'+escH(_admMoney(tx.amount,tx.currency))+(tx.refunded>0?' <span class="adm-fin-ref">-'+escH(_admMoney(tx.refunded,tx.currency))+'</span>':'')+'</td>'+
          '<td><span class="adm-fin-status s-'+escH(tx.status||'')+'">'+escH(tx.status||'')+'</span></td>'+
          '<td>'+(tx.last4?('\u2022\u2022\u2022\u2022 '+escH(tx.last4)):'-')+'</td>'+
          '<td>'+(safeUrl(tx.receipt)?'<a href="'+escH(safeUrl(tx.receipt))+'" target="_blank" rel="noopener noreferrer" class="adm-fin-rc">Receipt</a>':'')+'</td>'+
        '</tr>').join('')+
      '</tbody></table></div>'+
      (f.hasMore?'<div class="adm-fin-more">Showing the most recent '+f.transactions.length+' transactions.</div>':'');
    } else if(f && f.configured!==false){
      tableHtml='<div class="adm-fin-note">No transactions yet. They\u2019ll appear here as customers pay.</div>';
    }
    el.innerHTML=
      _admCard('Financial statement', totalsHtml, f&&f.configured!==false?_admCovers((f.totals||{}).scope==='page'?'the transactions on this page':'all time',0,{at:S._admFinanceAt})+' \u00b7 each currency on its own row \u00b7 from Stripe':'')+
      (tableHtml?_admCard('All transactions', tableHtml):'');
    if(backendLive && !f && !S._admFinanceErr) _admFetchFinance();
    on($('adm-fin-again'),'click',()=>{ S._admFinanceErr=''; renderAdminView(); });
  }
  else if(tab==='users'){
    el.innerHTML=
      _admCard('User base','<div class="adm-stats">'+
        _admStat(live?live.users.total.toLocaleString():(backendLive?'…':'\u2014'),'Total users')+
        _admStat(live?live.users.paying.toLocaleString():(backendLive?'…':'\u2014'),'Paying users')+
        _admStat(live?('$'+live.margin.estMonthlyCost.toLocaleString()):(backendLive?'…':'\u2014'),'AI cost (mo)')+
        _admStat(live?('$'+live.revenue.estMRR.toLocaleString()):(backendLive?'…':'-'),'MRR')+
      '</div>'+(live?'':backendLive?'':_admPending('Live/daily/monthly user counts, retention cohorts')), live?_admCovers('accounts right now, cost this month',1,src):'')+
      _admCard('Accounts','<div id="adm-users"><div class="adm-users-loading">'+(backendLive?'Loading users\u2026':'Connect the backend to manage all users. Showing this device\u2019s account below.')+'</div></div>')+
      _admCard('Where each country\u2019s lists come from', _admListsHTML())+
      _admCard('Geographic &amp; device distribution', _admPending('Country, language, device (mobile/web/desktop), browser, OS breakdowns'));
    _adminLoadUsers(backendLive);
    _admWireLists();
  }
  else if(tab==='revenue'){
    const bp=live?live.users.byPlan:null;
    const totalUsers=live?Math.max(1,live.users.total):1;
    const tierBar=(label,key)=>{ const n=bp?(bp[key]||0):0; const w=Math.max(2,(n/totalUsers*100)); return '<div class="adm-brow"><span class="adm-brow-l">'+label+'</span><div class="adm-brow-track"><div class="adm-brow-fill" style="width:'+w+'%"></div></div><span class="adm-brow-v">'+(live?n:(key==='free'?'1':'0'))+'</span></div>'; };
    el.innerHTML=
      _admCard('Recurring revenue','<div class="adm-stats">'+
        _admStat(live?'$'+live.revenue.estMRR.toLocaleString():(backendLive?'…':'\u2014'),'MRR')+
        _admStat(live?'$'+live.revenue.estARR.toLocaleString():(backendLive?'…':'\u2014'),'ARR')+
        _admStat(live?'$'+live.margin.estMonthlyCost.toLocaleString():(backendLive?'…':'\u2014'),'AI cost (mo)')+
        _admStat(live?'$'+Math.max(0,live.revenue.estMRR-live.margin.estMonthlyCost).toLocaleString():(backendLive?'…':'\u2014'),'Gross margin (mo)')+
        _admStat(live&&live.margin.grossMarginPct!=null?live.margin.grossMarginPct+'%':(backendLive?'…':'-'),'Gross margin %')+
      '</div>'+(live?'':backendLive?'':_admPending('MRR, ARR, revenue and margin from Stripe')), live?_admCovers('this month, at today\u2019s subscriptions',1,src):'')+
      /* AMV-071: the numbers you steer on. A blended cost figure cannot tell
         you whether a tier is profitable, which accounts cost more than they
         pay, or where the money is actually going. */
      _admCard('Unit economics by tier', live&&live.margin.byPlan&&live.margin.byPlan.length
        ? '<table class="adm-econ"><thead><tr><th>Tier</th><th>Users</th><th>Revenue</th><th>AI cost</th><th>Margin</th><th>%</th><th>Cost/user</th></tr></thead><tbody>'+
          live.margin.byPlan.map(p=>'<tr><td><span class="adm-badge '+(p.plan==='free'?'off':'ok')+'">'+escH(p.plan)+'</span></td>'+
            '<td>'+p.users+'</td><td>$'+p.revenue.toLocaleString()+'</td><td>$'+p.cost.toLocaleString()+'</td>'+
            '<td class="'+(p.grossMargin<0?'adm-neg':'adm-pos')+'">$'+p.grossMargin.toLocaleString()+'</td>'+
            '<td>'+(p.grossMarginPct==null?'-':p.grossMarginPct+'%')+'</td>'+
            '<td>$'+p.costPerUser+'</td></tr>').join('')+'</tbody></table>'+
          '<div class="adm-econ-note">Free users cost <b>$'+(live.margin.freeUserCost||0).toLocaleString()+'</b> this month - that is the price of the funnel.</div>'
        : _admPending('Revenue, AI cost and gross margin for every tier'), live?_admCovers('this month',1,src):'')+
      _admCard('Accounts costing more than they pay', live
        ? (live.margin.unprofitableAccounts&&live.margin.unprofitableAccounts.length
          ? '<div class="adm-loglist">'+live.margin.unprofitableAccounts.map(u=>'<div class="adm-logrow">'+
              '<span class="adm-badge warn">'+escH(u.plan)+'</span><span>'+escH(u.email)+'</span>'+
              '<span class="adm-logtime adm-neg">-$'+u.lossUSD+'</span></div>').join('')+'</div>'
          : '<div class="adm-empty">None. Every paying account is profitable this month.</div>')
        : _admPending('Paying accounts whose AI cost exceeds their subscription'), live?_admCovers('this month',1,src):'')+
      _admCard('Where the money goes', live
        ? (Object.keys(live.margin.featureCost||{}).length
          ? '<div class="adm-barlist">'+(()=>{ const fc=live.margin.featureCost; const max=Math.max(...Object.values(fc));
              return Object.entries(fc).sort((a,b)=>b[1]-a[1]).map(([k,v])=>
                '<div class="adm-brow"><span class="adm-brow-l">'+escH(k)+'</span><div class="adm-brow-track">'+
                '<div class="adm-brow-fill" style="width:'+Math.max(2,(v/max*100))+'%"></div></div>'+
                '<span class="adm-brow-v">$'+v.toLocaleString()+'</span></div>').join(''); })()+'</div>'+
            '<div class="adm-econ-note">Prompt caching saved <b>$'+(live.margin.cacheSavedUSD||0).toLocaleString()+'</b> this month.</div>'
          : '<div class="adm-empty">No spend recorded yet this month.</div>')
        : _admPending('Cost split by feature, and what caching saved'), live?_admCovers('this month',1,src):'')+
      /* COST PER GOOD OUTCOME (Nov 1 audit USAGE-005): by kind of work, how
         much of it came out right and what each good one cost. */
      /* THE SERVICE OBJECTIVES (REL-010), measured from what happened. */
      _admCard('Service objectives this month', live
        ? ((live.slo||[]).length
          ? '<div class="adm-fin-table-wrap"><table class="adm-fin-table"><thead><tr><th>Objective</th><th>Target</th><th>Actual</th><th>Budget spent</th></tr></thead><tbody>'
            + live.slo.map(o=>'<tr><td>'+escH(o.what)+'</td><td>'+o.objective+'%</td><td>'+(o.actualPct==null?'-':o.actualPct+'%')+'</td><td>'
              + (o.status==='too_few'?'too few to judge':(o.budgetUsedPct+'%'+(o.status==='broken'?' - over':o.status==='burning'?' - burning':'')))+'</td></tr>').join('')
            + '</tbody></table></div>'
            /* p50/p95/p99 of the time to the first word, from the histogram -
               "under N ms", as fine as the buckets that counted it. */
            + (()=>{ const f=live.slo.find(o=>o.id==='chat_starts_fast'&&o.p50); return f
                ? '<div class="adm-note">Time to the first word: half of answers '+escH(String(f.p50))+' ms, 95% '+escH(String(f.p95))+' ms, 99% '+escH(String(f.p99))+' ms.</div>' : ''; })()
          : '<div class="adm-empty">Nothing measured yet this month.</div>')
        : _admPending('Each objective, what it actually was, and how much error budget is spent'))+
      /* HOW LONG THE MAIN JOURNEYS TAKE (Build 26 audit A222). */
      _admCard('How long the main journeys take', live
        ? (!Array.isArray(live.journeys) ? '<div class="adm-empty">These could not be read just now. That is not the same as nothing being measured.</div>'
          : !live.journeys.some(j=>j.n) ? '<div class="adm-empty">Nothing measured yet this month. Counted only for people who accept analytics.</div>'
          : '<div class="adm-fin-table-wrap"><table class="adm-fin-table"><thead><tr><th>Journey</th><th>Counted</th><th>Finished</th><th>Half take</th><th>Nine in ten take</th></tr></thead><tbody>'
            + live.journeys.map(j=>'<tr><td>'+escH(j.what)+'</td><td>'+(+j.n||0).toLocaleString()+'</td><td>'+(j.finishedPct==null?'-':j.finishedPct+'%')+'</td><td>'+escH(_admUnder(j.p50))+'</td><td>'+escH(_admUnder(j.p90))+'</td></tr>').join('')
            + '</tbody></table></div><div class="adm-note">Only from people who accepted analytics: a time and whether it worked, with no account and nothing they typed.</div>')
        : _admPending('Connecting, first words, reopening, paying and handing over: how long, and how many finish'))+
      _admCard('Cost per good outcome', live
        ? (Object.keys(live.outcomes||{}).length
          ? '<div class="adm-fin-table-wrap"><table class="adm-fin-table"><thead><tr><th>Work</th><th>Runs</th><th>Good</th><th>Cost</th><th>Per good one</th></tr></thead><tbody>'
            + Object.entries(live.outcomes).sort((a,b)=>(b[1].runs||0)-(a[1].runs||0)).map(([k,o])=>'<tr><td>'+escH(k)+'</td><td>'+(o.runs||0).toLocaleString()+'</td><td>'
              + (o.goodPct==null?'-':o.goodPct+'%')+'</td><td>$'+(o.costUSD||0).toLocaleString()+'</td><td>'+(o.costPerGoodUSD==null?'-':'$'+o.costPerGoodUSD)+'</td></tr>').join('')
            + '</tbody></table></div><div class="adm-econ-note">Good means an answer delivered whole, a background or agent run that produced its result in the form promised, or an action AMV read back as done.</div>'
          : '<div class="adm-empty">No outcomes recorded yet this month.</div>')
        : _admPending('How much of each kind of work came out right, and what each good one cost'), live?_admCovers('this month',1,src):'')+
      _admCard('Subscriptions by tier','<div class="adm-barlist">'+tierBar('Free','free')+tierBar('Pro','pro')+tierBar('Elite','elite')+tierBar('Ultra','ultra')+tierBar('Custom','custom')+'</div>', live?_admCovers('accounts right now',0,src):'')+
      _admCard('Top spenders (margin watch)', live&&live.topSpenders&&live.topSpenders.length?'<div class="adm-loglist">'+live.topSpenders.slice(0,10).map(u=>'<div class="adm-logrow"><span class="adm-badge '+(u.plan==='free'?'off':'ok')+'">'+escH(u.plan)+'</span><span>'+escH(u.email)+'</span><span class="adm-logtime">$'+u.monthCostUSD+'</span></div>').join('')+'</div>':(live?'<div class="adm-empty">No paying users yet.</div>':_admPending('Who costs the most this month - abuse & margin watch')))+
      _admCard('Financial forecast &amp; investor KPIs', _admPending('Growth-based ARR/MRR projections, CAC/LTV, burn, runway'));
  }
  else if(tab==='ai'){
    el.innerHTML=
      _admCard('AI usage','<div class="adm-stats">'+
        _admStat(u.reqs.toLocaleString(),'Requests')+
        _admStat(u.inTok.toLocaleString(),'Input tokens')+
        _admStat(u.outTok.toLocaleString(),'Output tokens')+
        _admStat('$'+u.costUSD.toFixed(3),'Est. cost')+
      '</div>'+
      '<div class="adm-bar-wrap" style="margin-top:14px"><div class="adm-bar-top"><span>Daily token budget</span><span>'+used.toLocaleString()+' / '+cap.toLocaleString()+'</span></div><div class="adm-bar"><div class="adm-bar-fill" style="width:'+pct+'%;background:'+(pct>90?sev.crit:pct>70?sev.warn:'var(--accent)')+'"></div></div></div>', _admCovers('today',1,'here'))+
      _admCard('Requests by model', _admBars(m.modelUse,'No model calls recorded yet this session.'))+
      _admCard('Model ops', _admPending('Avg response time, tokens/day trend, cost per request, queue length, hallucination/error tracking, model version comparison'));
  }
  else if(tab==='infra'){
    const recentErrs=m.log.filter(e=>e.event==='error'||e.event==='api_error'||e.event==='exception'||e.event==='uncaught').slice(-15).reverse();
    el.innerHTML=
      /* A LIVE, TIMED CHECK OR NOTHING (Build 26 audit A218). This card had
         four green badges and three of them checked nothing - "Frontend:
         Operational" was a constant - and "Online" meant only that an address
         was set. It now shows what /v1/health/ready measured, and when. */
      _admCard('System status','<div class="adm-health" id="adm-health" role="status">'+(apiBase()?_waitRows(2):'<div class="adm-empty">No server is set up for this deployment, so nothing is checked.</div>')+'</div>')+
      _admCard('Recent errors', recentErrs.length
        ? '<div class="adm-loglist">'+recentErrs.map(e=>'<div class="adm-logrow"><span class="adm-badge off">'+escH(e.where||e.event||'error')+'</span><span>'+escH(e.msg||e.raw||'-')+'</span><span class="adm-logtime">'+_admAgo(e.ts)+'</span></div>').join('')+'</div>'
        : '<div class="adm-empty" role="status">No errors in this browser\u2019s own log since it opened. This is not a check of the service - the System status card above is.</div>', 'last 15')+
      _admCard('Infrastructure health', _admPending('Uptime, server health, GPU/CPU utilization, database health, storage usage, network latency by region, global server status'))+
      _admCard('Operations', _admPending('Deployment status, version rollout, model deployment, backup status, disaster recovery, incident management, predictive capacity planning'));
    if(apiBase()) _admHealthCheck();
  }
  else if(tab==='security'){
    const ab=_adminAbuseSignals();
    const recentLogins=m.log.filter(e=>e.event==='login'||e.event==='auth_fail').slice(-50).reverse();
    el.innerHTML=
      _admCard('Threat overview','<div class="adm-stats">'+
        _admStat(m.authFails24h.toLocaleString(),'Failed logins (24h)', m.authFails24h>3?sev.warn:'')+
        _admStat(ab.blocks.toLocaleString?ab.blocks:String(ab.blocks),'Rate-limit blocks (1h)')+
        _admStat(ab.errors,'Errors (1h)', ab.errors>=8?sev.crit:'')+
        _admStat(ab.signals.length,'Active alerts', ab.signals.length?sev.warn:sev.ok)+
      '</div>')+
      /* WHAT THESE NUMBERS COVER (Build 21 audit AMV21-94). The alerts are
         derived from THIS browser's own event log. With the platform's data
         not loaded - backend off, unreachable, or not asked yet - the card
         said "live" and "No active security alerts", which an operator reads
         as the whole service being healthy. It now says whose events these
         are, and never gives an all-clear for the service it has not read. */
      _admCard('Security alerts', ab.signals.length?'<div class="adm-signals">'+ab.signals.map(s=>'<div class="adm-signal '+s.sev+'"><span class="adm-signal-dot" style="background:'+sev[s.sev]+'"></span><div><b>'+escH(s.title)+'</b><span>'+escH(s.detail)+'</span></div></div>').join('')+'</div>'
        : (live ? '<div class="adm-allclear"><span class="adm-signal-dot" style="background:'+sev.ok+'"></span> No security alerts from this browser\u2019s events. Platform-wide signals are in the server\u2019s audit log and alerts.</div>'
                : '<div class="adm-empty" role="status">No alerts from this browser\u2019s own events. This is not a check of the service: platform-wide security data is '+(backendLive?'not loaded yet':'unavailable - the backend is not connected')+'.</div>'),
        live ? 'this browser' : 'this browser only', 'pj-note')+
      _admCard('Sign-in history','<div id="adm-logins"></div>', _admCovers('the last 50 in this log',0,'here'))+
      _admCard('Moderation &amp; compliance', _admPending('Moderation queue, flagged conversations, spam/abuse detection, user reports, account verification, data export & privacy requests, compliance dashboard'));
    const who=e=>e.email||(e.data&&e.data.email)||'-';
    _admCases($('adm-logins'),{ id:'adm-lg', noun:'sign-ins', items:recentLogins, cls:'adm-loglist', text:who, none:'No sign-ins in this browser\u2019s log yet.',
      filters:[['all','All',()=>true],['failed','Failed',e=>e.event==='auth_fail'],['ok','Signed in',e=>e.event!=='auth_fail']],
      row:e=>'<div class="adm-logrow"><span class="adm-badge '+(e.event==='auth_fail'?'off':'ok')+'">'+(e.event==='auth_fail'?'failed':'ok')+'</span><span>'+escH(who(e))+'</span><time class="adm-logtime" datetime="'+escH(String(e.ts||''))+'" title="'+escH(new Date(Date.parse(e.ts||0)||0).toLocaleString())+'">'+_admAgo(e.ts)+'</time></div>' });
  }
  else if(tab==='fraud'){
    // ingestScan folds live scan-detected flags into the stored log with stable
    // ids, so their action buttons persist and the same burst never doubles up.
    const flags=AMVFraud.ingestScan();
    const open=flags.filter(f=>!f.resolution);
    const highRisk=flags.filter(f=>f.risk==='high'||f.risk==='critical');
    const needsHuman=open.filter(f=>f.humanReview);
    const total=AMVFraud.CATS.length;
    const onDevice=AMVFraud.CATS.filter(c=>AMVFraud._clientCats.has(c[0])).length;
    const serverLive=_aiBackendReady();

    // coverage panel, grouped
    const byGroup={};
    AMVFraud.CATS.forEach(c=>{ (byGroup[c[2]]=byGroup[c[2]]||[]).push(c); });
    const coverage=Object.keys(byGroup).map(g=>
      '<div class="fr-cov-grp"><div class="fr-cov-h">'+escH(AMVFraud.GROUPS[g]||g)+'</div><div class="fr-cov-list">'+
      byGroup[g].map(c=>{ const onDev=AMVFraud._clientCats.has(c[0]);
        return '<span class="fr-cov-item '+(onDev?'on':'srv')+'">'+escH(c[1])+'<span class="fr-cov-badge">'+(onDev?'on-device':'server-side')+'</span></span>';
      }).join('')+'</div></div>'
    ).join('');

    el.innerHTML=
      _admCard('Fraud overview','<div class="adm-stats">'+
        _admStat(open.length,'Open flags', open.length?sev.warn:sev.ok)+
        _admStat(highRisk.length,'High / critical', highRisk.length?sev.crit:'')+
        _admStat(needsHuman.length,'Awaiting human review', needsHuman.length?sev.warn:'')+
        _admStat(onDevice+' / '+total,'Categories watched here')+
      '</div>'+
      '<p class="fr-fair">Fairness first: no one is scored on nationality, location, language, disability, age, or any protected trait. A refund or chargeback never auto-punishes on its own, high-impact calls go to a person, records are kept for appeal, and every flag lists its legitimate explanations. Full IP, payment-country and identity signals activate server-side once your keys are in'+(serverLive?' - live now.':'.')+'</p>')+
      _admCard('Flags','<div id="adm-flags"></div>', _admCovers('kept on this device',0,'here'))+
      _admCard('Coverage - all '+total+' categories','<div class="fr-cov">'+coverage+'</div>','on-device vs server-side');
    _admCases($('adm-flags'),{ id:'adm-fl', noun:'flags', items:flags, cls:'fr-cards', max:40, row:_fraudCard, start:open.length?'open':'all', text:a=>a.subject+' '+a.categoryLabel+' '+a.type,
      none:'No fraud flags. Money-touching events are assessed as they happen, and only real signals appear here.',
      filters:[['open','Open',f=>!f.resolution],['person','Needs a person',f=>!f.resolution&&f.humanReview],['resolved','Resolved',f=>!!f.resolution],['all','All',()=>true]] });
  }
  else if(tab==='product'){
    el.innerHTML=
      _admCard('Feature usage', _admBars(m.featureUse,'Feature analytics populate as the app is used.'))+
      _admCard('Conversation analytics','<div class="adm-stats">'+
        _admStat((getConvsCount?getConvsCount():(S.convs?S.convs.length:0))||0,'Conversations')+
        _admStat(backendLive?'-':'-','Avg length')+
        _admStat(backendLive?'-':'-','Satisfaction')+
        _admStat(backendLive?'-':'-','Search queries')+
      '</div>'+(backendLive?'':_admPending('Conversation volume, avg length, satisfaction ratings, search queries - platform-wide')))+
      _admCard('Feedback &amp; bug reports', (function(){
        let list=[]; try{ list=JSON.parse(loadStr('amv_feedback')||'[]'); }catch(e){}
        if(!list.length) return _admPending('User bug reports & feature suggestions appear here as they come in');
        return '<div class="adm-fb-list">'+list.slice(0,20).map(f=>{
          const when=new Date(f.ts).toLocaleDateString(undefined,{month:'short',day:'numeric'});
          return '<div class="adm-fb-row"><span class="adm-fb-kind '+(f.kind==='bug'?'bug':'idea')+'">'+(f.kind==='bug'?'Bug':'Idea')+'</span>'+
            '<div class="adm-fb-main"><div class="adm-fb-text">'+escH(f.text)+'</div>'+
            '<div class="adm-fb-meta">'+when+(f.email?' \u00b7 '+escH(f.email):'')+' \u00b7 '+escH((f.context&&f.context.tab)||'')+'</div></div></div>';
        }).join('')+'</div>';
      })());
  }
  else if(tab==='growth'){
    /* FROM THE SERVER, ACROSS EVERYBODY. This tab used to build its funnel
       from the events logged in THIS browser - the owner's own clicks - and
       label it "tracked from real user events". The server has counted the
       real funnel all along (_funnelReport) and the cohorts now (_retentionReport). */
    const f = live && live.funnel, r = live && live.retention;
    const steps = f ? [
      { label: 'Signed up', n: f.signup || 0 },
      { label: 'Got a real answer', n: f.activated || 0, pct: f.activatedPct },
      { label: 'Set something to run again on its own', n: f.habit || 0, pct: f.habitPct },
      { label: 'Came back on another day', n: f.returned || 0, pct: f.returnedPct },
      { label: 'Paid', n: f.paid || 0, pct: f.paidPct },
    ] : [];
    const top = Math.max(1, ...steps.map(x => x.n));
    const funnel = f ? '<div class="adm-funnel">' + steps.map(x =>
      '<div class="adm-fnl-row"><div class="adm-fnl-top"><span>' + escH(x.label) + '</span><span class="adm-fnl-n">' + x.n.toLocaleString()
      + (x.pct != null ? ' <span class="adm-fnl-conv">' + x.pct + '% of sign-ups</span>' : '') + '</span></div>'
      + '<div class="adm-fnl-track"><div class="adm-fnl-fill" style="width:' + Math.max(Math.round(x.n / top * 100), 2) + '%"></div></div></div>').join('') + '</div>'
      + (f.firstAnswer && f.firstAnswer.measured ? '<p class="adm-note">' + (f.firstAnswer.under3MinPct != null ? f.firstAnswer.under3MinPct + '% got their first real answer within three minutes of signing up.' : '') + (f.avgDaysToPay != null ? ' Those who pay take ' + f.avgDaysToPay + ' days on average.' : '') + '</p>' : '')
      : '';
    /* WHICH FIRST STEP KEEPS PEOPLE (Nov 8 audit GROWTH-010): for each
       starting chip, of those who clicked it first, how many got an answer,
       made something recurring, came back and paid. The chips' order is a
       guess until this says otherwise. */
    const g = live && live.firstGoals;
    const gNames = { advice: 'Advice', research: 'Look up', write: 'Edit', build: 'Build', automate: 'Automate' };
    const gPct = (v, n) => n > 0 ? Math.round(v / n * 100) + '%' : '-';
    const goals = g && Object.values(g).some(x => x && x.chose)
      ? '<div class="adm-fin-table-wrap"><table class="adm-fin-table"><thead><tr><th>First chip</th><th>Chose it</th><th>Got an answer</th><th>Made it recurring</th><th>Came back</th><th>Paid</th></tr></thead><tbody>'
        + Object.keys(gNames).map(k => { const x = g[k] || {}; const n = +x.chose || 0;
            return '<tr><td>' + gNames[k] + '</td><td>' + n.toLocaleString() + '</td><td>' + gPct(+x.activated || 0, n) + '</td><td>' + gPct(+x.habit || 0, n) + '</td><td>' + gPct(+x.returned || 0, n) + '</td><td>' + gPct(+x.paid || 0, n) + '</td></tr>'; }).join('')
        + '</tbody></table></div><p class="adm-note">Of the people who clicked each one first. Put the chip that keeps the most people first.</p>'
      : '<div class="adm-empty">Nobody has clicked a starting chip yet.</div>';
    /* Retention by the week people started: the number to steer by. Each cell
       is the share of that week's sign-ups active that many weeks later; a
       week that has not finished yet is left empty, not counted as zero. */
    const shown = [1, 2, 4, 8, 12];
    const cohorts = r && (r.cohorts || []).filter(c => c.size > 0);
    const table = cohorts && cohorts.length
      ? '<div class="adm-fin-table-wrap"><table class="adm-fin-table"><thead><tr><th>Started the week of</th><th>People</th>' + shown.map(n => '<th>Week ' + n + '</th>').join('') + '</tr></thead><tbody>'
        + cohorts.map(c => '<tr><td>' + escH(c.week) + '</td><td>' + c.size.toLocaleString() + '</td>' + shown.map(n => { const w = (c.weeks || []).find(x => x.n === n); return '<td>' + (w && w.pct != null ? w.pct + '%' : '\u2013') + '</td>'; }).join('') + '</tr>').join('')
        + '</tbody></table></div><p class="adm-note">Of the people who started each week, the share who used AMV again that many weeks later. Week 4 above 30% is a product people keep; under 10% is a product people try.</p>'
      : '<div class="adm-empty">No cohort has started yet. The first row appears a week after people start signing up.</div>';
    /* What brought people back this month: a notification or a result email
       opened, by distinct person and day, and how many of those were somebody
       returning rather than on their first day. Sent is not opened. */
    const a = live && live.arrivals;
    const names = { push: 'Notifications', email: 'Result emails' };
    const brought = a
      ? '<div class="adm-fin-table-wrap"><table class="adm-fin-table"><thead><tr><th>Channel</th><th>Opened from it</th><th>Of those, came back</th></tr></thead><tbody>'
        + Object.keys(names).map(k => { const v = a[k] || {}; return '<tr><td>' + names[k] + '</td><td>' + (+v.arrivals || 0).toLocaleString() + '</td><td>' + (+v.returns || 0).toLocaleString() + '</td></tr>'; }).join('')
        + '</tbody></table></div><p class="adm-note">This month, one count per person per day. A channel that is opened but brings nobody back is noise, not a habit.</p>'
      : '<div class="adm-empty">Nothing counted yet this month.</div>';
    /* What one person who is actually here costs: the month's AI spend over
       the distinct people active this month. */
    const mg = live && live.margin;
    const perActive = mg && mg.costPerActiveUser != null
      ? '<div class="adm-stats">' + _admStat((+mg.activeThisMonth || 0).toLocaleString(), 'People active this month')
        + _admStat('$' + mg.costPerActiveUser.toFixed(3), 'AI cost per active person')
        + (live.revenue && mg.activeThisMonth > 0 ? _admStat('$' + (live.revenue.estMRR / mg.activeThisMonth).toFixed(2), 'Revenue per active person') : '')
        /* The north star is work done, not messages (Nov 8 audit GROWTH-011):
           actions on people's accounts that AMV read back and confirmed. */
        + (live.actionOutcomes && mg.activeThisMonth > 0 ? _admStat((((+live.actionOutcomes.verified || 0)) / mg.activeThisMonth).toFixed(2), 'Confirmed actions per active person') : '') + '</div>'
        + '<p class="adm-note">Revenue per active person above cost per active person is a business that gets better as it grows. Below it, every new user is a loss to be paid for.</p>'
      : '<div class="adm-empty">Nobody counted as active this month yet.</div>';
    el.innerHTML =
      _admCard('Who signs up, and who stays', live ? (f ? funnel : '<div class="adm-empty">Nothing counted yet.</div>') : _admPending('Sign-up, first answer, coming back and paying, across everybody'), live?_admCovers('all time',0,src):'')
      + _admCard('Retention by the week they started', live ? table : _admPending('Of each week\u2019s sign-ups, the share still here one, two, four, eight and twelve weeks later'), live?_admCovers('by week',0,src):'')
      + _admCard('What brought people back', live ? brought : _admPending('Opened from a notification or a result email, and how many of those were returns'), live?_admCovers('this month',0,src):'')
      + _admCard('Which first step keeps people', live ? goals : _admPending('For each starting chip, how many who clicked it first got an answer, made it recurring, came back and paid'))
      + _admCard('Invite links', '<p class="adm-note">With SIGNUP_INVITE_ONLY=1, a new account needs one of these or an existing person\u2019s referral link.</p>'
        + '<div class="adm-stats"><label class="adm-note" for="adm-inv-n">How many</label> <input id="adm-inv-n" type="number" min="1" max="200" value="10" style="width:70px"> '
        + '<label class="adm-note" for="adm-inv-u">Uses each</label> <input id="adm-inv-u" type="number" min="1" max="50" value="1" style="width:70px"> '
        + '<button class="btn bp" type="button" id="adm-inv-go">Make links</button> <button class="btn" type="button" id="adm-inv-ls">Show invites</button></div><pre id="adm-inv-out" class="adm-note" style="white-space:pre-wrap"></pre><div id="adm-inv-list"></div>')
      + _admCard('What one active person costs', live ? perActive : _admPending('This month\u2019s AI cost and revenue per person who used AMV'), live?_admCovers('this month',1,src):'');
  }

}
/* An amount in its own currency, written the way that currency is written. */
/* Owner: make invite links for the beta (POST /admin/invites). */
async function _admMakeInvites(){
  const out = document.getElementById('adm-inv-out'); if(!out) return;
  const n = +(document.getElementById('adm-inv-n')||{}).value || 1, u = +(document.getElementById('adm-inv-u')||{}).value || 1;
  out.textContent = 'Making\u2026';
  try{
    const r = await AMV_API._fetch('/admin/invites', { method:'POST', body: JSON.stringify({ count: n, uses: u }) });
    const d = await r.json().catch(()=>({}));
    out.textContent = r.ok && d.ok ? ((d.links && d.links.length ? d.links : d.codes) || []).join('\n') : (d.error || 'The links could not be made.');
  }catch(e){ out.textContent = 'The links could not be made. Check the connection and try again.'; }
}
/* Owner: every invite made, how much of each is spent, and a way to stop one
   (GET /admin/invites/list, POST /admin/invites/revoke). */
async function _admListInvites(){
  const box = document.getElementById('adm-inv-list'); if(!box) return;
  box.textContent = 'Loading\u2026';
  try{
    const r = await AMV_API._fetch('/admin/invites/list', { method:'POST', body: '{}' });
    const d = await r.json().catch(()=>({}));
    if(!r.ok || !d.ok){ box.textContent = d.error || 'The invites could not be read.'; return; }
    const rows = (d.invites || []).map(v => '<tr><td>' + escH(v.code) + '</td><td>' + (v.used == null ? '?' : v.used) + ' / ' + v.uses + '</td><td>'
      + (v.expires ? escH(new Date(v.expires).toLocaleDateString()) : '-') + '</td><td>' + (v.revoked ? 'Revoked' : v.open ? 'Open' : 'Closed') + '</td><td>'
      + (v.revoked ? '' : '<button class="btn" type="button" data-adm-revoke="' + escH(v.code) + '">Revoke</button>') + '</td></tr>').join('');
    box.innerHTML = rows ? '<div class="adm-fin-table-wrap"><table class="adm-fin-table"><thead><tr><th>Code</th><th>Used</th><th>Ends</th><th>State</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' + (d.complete ? '' : '<p class="adm-note">Showing the first part of a long list.</p>') : '<p class="adm-note">No invites made yet.</p>';
  }catch(e){ box.textContent = 'The invites could not be read. Check the connection and try again.'; }
}
async function _admRevokeInvite(code){
  try{
    const r = await AMV_API._fetch('/admin/invites/revoke', { method:'POST', body: JSON.stringify({ code }) });
    const d = await r.json().catch(()=>({}));
    if(!r.ok || !d.ok){ const box = document.getElementById('adm-inv-list'); if(box) box.insertAdjacentText('afterbegin', (d.error || 'That invite could not be revoked.') + ' '); return; }
  }catch(e){ /* the list below is read again and shows what is true */ }
  _admListInvites();
}
document.addEventListener('click', (e) => {
  if(!e.target) return;
  if(e.target.id === 'adm-inv-go') _admMakeInvites();
  if(e.target.id === 'adm-inv-ls') _admListInvites();
  const rv = e.target.getAttribute && e.target.getAttribute('data-adm-revoke'); if(rv) _admRevokeInvite(rv);
});
function _admMoney(n,cur){ try{ return new Intl.NumberFormat(undefined,{style:'currency',currency:String(cur||'USD').toUpperCase()}).format(+n||0); }catch(e){ return String(cur||'')+' '+(+n||0).toLocaleString(); } }
function _admKpi(label,val,sub,color){ return '<div class="adm-kpi"><div class="adm-kpi-v"'+(color?' style="color:'+color+'"':'')+'>'+(val||'-')+'</div><div class="adm-kpi-l">'+label+'</div><div class="adm-kpi-s">'+sub+'</div></div>'; }
function _admAgo(ts){ const t=Date.parse(ts||0); if(!t) return ''; const s=(Date.now()-t)/1000; if(s<60)return Math.floor(s)+'s ago'; if(s<3600)return Math.floor(s/60)+'m ago'; if(s<86400)return Math.floor(s/3600)+'h ago'; return Math.floor(s/86400)+'d ago'; }
function getConvsCount(){ try{ return (S.convs||[]).length; }catch(e){ return 0; } }
/* One page of the admin user list. Returns null rather than throwing, because
   a failed page must leave the screen saying so instead of empty. */
async function _admUsersPage(offset){
  if(!(window.AMV_API && AMV_API.base)) return null;
  const base=AMV_API.base.replace(/\/$/,'');
  const r=await fetchDeadline(base+'/admin/users?offset='+(offset||0)+'&limit=60',
    { headers:{ 'Authorization':'Bearer '+(AMV_API.token||'') } });
  if(!r.ok) return null;
  const d=await r.json().catch(()=>null);
  if(!d) return null;
  return { users:d.users||[], total:d.total||0, hasMore:!!d.hasMore, note:d.note||'' };
}
/* What /v1/admin/user answered, shown as it came back. Every figure here is
   the server's - nothing is derived in the browser, because the point of
   opening this is to see what the server believes. */
function _admShowUser(d){
  const r=$('ovr'); if(!r) return;
  const ent=d.entitlement||{}; const u=d.usage||{}; const t=d.team;
  const row=(k,v)=>'<div class="admu-row"><span>'+escH(k)+'</span><b>'+escH(String(v))+'</b></div>';
  r.innerHTML='<div class="ov" id="admu-bg"><div class="ob admu-ob">'+
    '<button class="oc" id="admu-x" aria-label="Close">&#215;</button>'+
    '<h2>'+escH(d.email||'')+'</h2>'+
    '<p class="ob-sub">Read from the server just now.</p>'+
    '<div class="admu-grid">'+
      row('Plan', ent.plan||'free')+
      (ent.source?row('Set by', ent.source):'')+
      (ent.blocked?row('Blocked','yes'):'')+
      row('Tokens today', (u.dayTokens||0).toLocaleString())+
      row('Tokens this month', (u.monthTokens||0).toLocaleString())+
      row('AI cost this month', '$'+(u.monthCostUSD||0).toFixed(2))+
      (t?row('Team', t.id+' \u00b7 '+(t.role||'')+' \u00b7 '+(t.plan||'')):'')+
      (u.shared?row('Counted against', u.subject||''):'')+
    '</div>'+
    '<p class="admu-note">Changing a plan or signing this account out everywhere is not offered here.</p>'+
  '</div></div>';
  const close=()=>{ r.innerHTML=''; };
  onBackdrop($('admu-bg'),close); on($('admu-x'),'click',close);
}
try{ window._admShowUser=_admShowUser; }catch(e){}

async function _adminLoadUsers(backendLive){
  const el=$('adm-users'); if(!el) return;
  let users=[]; let total=0, hasMore=false, note='', failed=false, flt='all';
  if(backendLive && window.AMV_API && AMV_API.base){
    /* AMV-198: a page at a time. The server does several storage reads per
       account and a Worker has a ceiling on how many it may make in one
       request, so asking for every account at once is a screen that gets
       slower as AMV grows and eventually stops answering. Nothing has been
       removed - the rest is one click away, and the count says so. */
    try{
      const d=await _admUsersPage(0);
      if(d){ users=d.users||[]; total=d.total||users.length; hasMore=!!d.hasMore; note=d.note||''; }
      else failed=true;
    }catch(e){ failed=true; }
  }
  /* A LIST THAT DID NOT LOAD IS NOT A LIST OF ONE: this used to go on to show
     this device's own account, as if AMV had a single user. */
  if(failed){ el.innerHTML='<div class="adm-empty" role="alert">The accounts could not be loaded. <button type="button" class="btn bs" id="adm-users-again">Try again</button></div>';
    on($('adm-users-again'),'click',()=>{ el.innerHTML='<div class="adm-users-loading">Loading users\u2026</div>'; _adminLoadUsers(backendLive); }); return; }
  if(!users.length){
    // local fallback: this device's account
    try{ const me=S.user||{}; if(me.email) users=[{email:me.email,name:me.name||me.email.split('@')[0],plan:(loadStr('amv_plan')||'free'),createdAt:null,local:true}]; }catch(e){}
  }
  if(!users.length){ el.innerHTML='<div class="adm-users-loading">No users to show yet.</div>'; return; }
  const fmtDate=(ts)=>ts?new Date(ts).toLocaleDateString():'-';
  const row=u=>{
    const plan=(u.plan||'free'); const initial=(u.name||u.email||'?').charAt(0).toUpperCase();
    const flag=u.flagged?'<span class="adm-user-flag" title="Flagged for chargeback/refund abuse">\u26a0 flagged</span>':'';
    const detail = u.local?'' :
      '<div class="adm-user-meta">'+
        '<span title="Monthly AI cost">$'+((u.monthCostUSD||0).toFixed(2))+' cost</span>'+
        (u.walletBalance?'<span title="Wallet balance">$'+u.walletBalance.toFixed(2)+' wallet</span>':'')+
        (u.purchases?'<span title="Marketplace purchases">'+u.purchases+' purchases</span>':'')+
        (u.source?'<span title="Payment method">via '+escH(u.source)+'</span>':'')+
        '<span title="Joined">joined '+fmtDate(u.createdAt)+'</span>'+
        (u.admin?'<span class="adm-user-admin">admin</span>':'')+
      '</div>';
    return '<div class="adm-user"><span class="adm-user-av">'+escH(initial)+'</span>'+
      '<div class="adm-user-main"><b>'+escH(u.name||u.email.split('@')[0])+' '+flag+'</b><span>'+escH(u.email)+'</span>'+detail+'</div>'+
      '<span class="adm-plan-tag '+plan+'">'+escH(plan)+'</span>'+
      (u.local?'':'<button class="adm-user-act" data-admuser="'+escH(u.email)+'">Manage</button>')+
    '</div>';
  };
  /* The count says what is ON SCREEN and what exists, separately. "300
     accounts" read off a page that holds the first sixty is a number an
     operator would then go and make decisions with. */
  const shown = () => users.length + (total > users.length ? ' of ' + total : '') + ' account' + (total===1?'':'s');
  const summary = users.length>1 ? '<div class="adm-user-summary">'+shown()+' \u00b7 '+
    users.filter(u=>u.plan&&u.plan!=='free').length+' paying \u00b7 '+
    users.filter(u=>u.flagged).length+' flagged'+
    (note?' \u00b7 <span class="adm-user-note">'+escH(note)+'</span>':'')+'</div>' : '';
  const moreBtn = () => hasMore
    ? '<button class="adm-user-more" id="adm-user-more">Show more accounts</button>'
    : '';
  el.innerHTML=summary+'<div class="adm-user-search"><input id="adm-user-q" aria-label="Search users by name or email" placeholder="Search users by name or email\u2026"></div>'+
    '<div class="adm-cases-f" role="group" aria-label="Filter">'+[['all','All'],['paying','Paying'],['flagged','Flagged'],['free','Free']].map(x=>'<button type="button" class="cj-chip'+(x[0]==='all'?' on':'')+'" data-uf="'+x[0]+'" aria-pressed="'+(x[0]==='all')+'">'+x[1]+'</button>').join('')+'<span class="adm-cases-n" id="adm-user-n" role="status"></span></div>'+
    '<div class="adm-user-list" id="adm-user-list">'+users.map(row).join('')+'</div>'+moreBtn();

  /* Appends the next page in place, so the list the owner was reading does not
     jump back to the top and whatever they typed in the search box still
     applies to everything now loaded. */
  let _repaint=()=>{};
  const wireMore = () => {
    const b=$('adm-user-more'); if(!b) return;
    on(b,'click',async ()=>{
      b.disabled=true; b.textContent='Loading\u2026';
      const d=await _admUsersPage(users.length).catch(()=>null);
      if(!d){ b.disabled=false; b.textContent='That did not load. Try again'; return; }
      users=users.concat(d.users); total=d.total||total; hasMore=d.hasMore; note=d.note||note;
      _repaint();
      const sum=el.querySelector('.adm-user-summary');
      if(sum) sum.innerHTML=shown()+' \u00b7 '+users.filter(u=>u.plan&&u.plan!=='free').length+' paying \u00b7 '+
        users.filter(u=>u.flagged).length+' flagged'+(note?' \u00b7 <span class="adm-user-note">'+escH(note)+'</span>':'');
      if(hasMore){ b.disabled=false; b.textContent='Show more accounts'; } else { b.remove(); }
    });
  };
  wireMore();
  /* MANAGE OPENED NOTHING.

     The button was rendered with data-admuser on it, styled, and given a hover
     state - and no click handler, no reader of that attribute anywhere in the
     bundle. It looked exactly like a control and was a label. On the owner's
     own screen, next to the account it names.

     /v1/admin/user answers three things: inspect by default, setPlan, and
     revoke. This wires the INSPECT, which is what "Manage" can honestly do
     without a decision being made for somebody: entitlement, team and the
     usage counters that account actually spends against.

     setPlan grants a paid plan and revoke signs somebody out of every device.
     Both are real and both are the owner's to switch on deliberately, not
     something to appear under a button because the endpoint happened to
     support it. */
  on(el,'click', async (e)=>{
    const b=e.target.closest('[data-admuser]'); if(!b) return;
    e.stopPropagation();
    const email=b.dataset.admuser||''; if(!email) return;
    if(!(window.AMV_API && AMV_API.base)){
      toast('Account detail is read from the server, and this page is not connected to one.','info',5000);
      return;
    }
    const was=b.textContent; b.disabled=true; b.textContent='Reading\u2026';
    try{
      const base=AMV_API.base.replace(/\/$/,'');
      const r=await fetchDeadline(base+'/v1/admin/user',{ method:'POST',
        headers:{ 'Authorization':'Bearer '+(AMV_API.token||''), 'Content-Type':'application/json' },
        body:JSON.stringify({ email }) });
      const d=await r.json().catch(()=>null);
      if(!r.ok || !d || !d.ok){
        toast('That account could not be read: '+((d&&d.error)||('HTTP '+r.status)),'error',5000);
        return;
      }
      _admShowUser(d);
    }catch(err){
      toast('That account could not be read. Check the connection and try again.','error',5000);
    }finally{ b.disabled=false; b.textContent=was; }
  });
  const q=$('adm-user-q');
  const FLT={ all:()=>true, paying:u=>u.plan&&u.plan!=='free', flagged:u=>u.flagged, free:u=>!u.plan||u.plan==='free' };
  const paint=()=>{ const term=q?q.value.trim().toLowerCase():'';
    const hits=users.filter(u=>FLT[flt](u)&&(u.email+' '+(u.name||'')).toLowerCase().includes(term));
    const list=$('adm-user-list'); if(list) list.innerHTML=hits.map(row).join('')||'<div class="adm-empty" role="status">No account like this among the '+users.length+' loaded.'+(hasMore?' There are more to load below.':'')+' <button type="button" class="pl2-link" data-uf="all">Show all</button></div>';
    const n=$('adm-user-n'); if(n) n.textContent=(flt==='all'&&!term)?'':hits.length+' of '+users.length+' loaded';
    el.querySelectorAll('.cj-chip[data-uf]').forEach(b=>{ const on=b.dataset.uf===flt; b.classList.toggle('on',on); b.setAttribute('aria-pressed',on); }); };
  _repaint=paint;
  if(q) on(q,'input',paint);
  on(el,'click',e=>{ const b=e.target.closest('[data-uf]'); if(!b) return; flt=b.dataset.uf; if(!b.classList.contains('cj-chip')&&q) q.value=''; paint(); });
}

/* REFUNDS (68-refunds.js): every request, open first, with the usage beside
   it - the number the policy turns on. */
const _ADM_PROBE={ kv:'Store', counter:'Usage counter', d1:'Database' };
async function _admHealthCheck(){
  const box=$('adm-health'); if(!box) return;
  const at=t=>{ try{ return new Date(t).toLocaleTimeString([], { hour:'numeric', minute:'2-digit', second:'2-digit' }); }catch(e){ return ''; } };
  const el=(cls,txt)=>{ const n=document.createElement('div'); n.className=cls; if(txt!=null) n.textContent=txt; return n; };
  const row=(name,ok,say)=>{ const r=el('adm-health-row'), a=document.createElement('span'), b=document.createElement('span');
    a.textContent=name; b.className='adm-badge '+(ok?'ok':'off'); b.textContent=say; r.append(a,b); return r; };
  let d=null, asked=Date.now();
  try{
    const r=await fetchDeadline(apiBase().replace(/\/$/,'')+'/v1/health/ready',{},8000);
    d=await r.json().catch(()=>null);
  }catch(e){ d=null; }
  if(!$('adm-health')) return;
  const got=!!(d && d.checks);
  box.replaceChildren(...(!got ? [row('Server',false,'Did not answer'), el('adm-logtime','Asked at '+at(asked))]
    : Object.keys(d.checks).map(k=>{ const c=d.checks[k]||{};
        return row(_ADM_PROBE[k]||k, !!c.ok, c.skipped?'Not set up':c.ok?('Answered in '+c.ms+' ms'):(_tf('Failed: {0}', c.why||'no answer'))); })
      .concat(el('adm-logtime',(d.ready?'Ready':'Not ready')+' - checked by the server at '+at(d.ts||asked)))));
}
async function _admRefundsLoad(){
  const box=$('adm-rf'); if(!box) return;
  const base=apiBase()||''; const tok=_adminToken(); if(!base||!tok) return;
  let d=null;
  try{
    const r=await fetchDeadline(base.replace(/\/$/,'')+'/v1/admin/refunds',{headers:{'Authorization':'Bearer '+tok}},15000);
    d=await r.json().catch(()=>null);
    if(!r.ok){ box.innerHTML='<div class="adm-fin-note">Could not load the requests ('+r.status+').</div>'; return; }
  }catch(e){ _logErr('adminRefunds', e); box.innerHTML='<div class="adm-fin-note">Could not reach the backend.</div>'; return; }
  const rows=(d&&d.requests)||[];
  /* A list cut short, or records that would not read, is said here: an
     empty or short list must never look like every request there is. */
  const warn=(d&&d.truncated?'<div class="adm-fin-note" role="alert">Showing the first '+escH(String(rows.length))+' requests - there are more than this screen reads.</div>':'')
    +(d&&d.unreadable?'<div class="adm-fin-note" role="alert">'+escH(String(d.unreadable))+' request(s) could not be read and are not shown. Check the audit log for record_corrupt.</div>':'');
  if(!rows.length){ box.innerHTML=warn+'<div class="adm-fin-note">No refund requests yet.</div>'; return; }
  const day=t=>{ try{ return new Date(t).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}); }catch(e){ return ''; } };
  box.innerHTML=warn+rows.map(x=>'<div class="adm-rf-row" data-id="'+escH(x.id)+'">'
    +'<div class="adm-rf-h"><b>'+escH(x.email)+'</b> \u00b7 '+escH(_admMoney(x.amount,x.currency))+' charged '+escH(day(x.paidAt))
      +' \u00b7 '+escH(String(x.usedPercent))+'% used \u00b7 asked '+escH(day(x.at))
      +' <span class="adm-rf-s '+escH(x.status)+'">'+escH(x.status)+'</span></div>'
    +'<div class="adm-rf-r">'+escH(x.reason||'')+'</div>'
    +(x.status==='open'
      ? (x.byHand?'<p class="adm-rf-r">'+escH(x.byHand)+'</p>':'')+'<div class="adm-rf-a">'+(x.byHand?'':'<button class="btn bp" type="button" data-rf-approve="'+escH(x.id)+'">Approve and refund</button>')
        +'<button class="btn bs" type="button" data-rf-decline="'+escH(x.id)+'">Decline</button><span class="adm-rf-say" role="status"></span></div>'
      : '')
  +'</div>').join('');
  box.onclick=(e)=>{
    const a=e.target.closest&&e.target.closest('[data-rf-approve],[data-rf-decline]'); if(!a) return;
    const approve=a.hasAttribute('data-rf-approve');
    const id=approve?a.dataset.rfApprove:a.dataset.rfDecline;
    const go=()=>_admRefundDecide(id, approve, a);
    if(!approve) return go();
    /* The exact charge, earlier refunds and where this one stands, before the
       yes (Build 26 audit A220) - it used to ask "Refund this charge?" alone. */
    const x=rows.find(q=>q.id===id)||{};
    const prior=(x.prior||[]).map(p=>(p.kind==='automatic'?'an automatic refund':p.kind==='approved'?'a refund you approved':'a request you declined')+' on '+day(p.at)).join('; ');
    const asked=(typeof confirmModal==='function') && confirmModal('Refund '+_admMoney(x.amount,x.currency)+' to '+(x.email||'this account')+'?',
      'Charged '+day(x.paidAt)+(x.invoice?' on invoice '+x.invoice:'')+'; '+(x.usedPercent!=null?x.usedPercent+'% of it used. ':'')
      +'Earlier on this account: '+(prior||'no refunds')+'. Nothing has been refunded for this request yet. '
      +'The whole charge goes back to their card at Stripe, and the plan it paid for ends. This cannot be undone.', go,
      { confirm:'Refund '+_admMoney(x.amount,x.currency), cancel:'Not yet' });
    if(!asked) toast('Could not open the confirmation, so nothing was changed.','error',5000);
  };
}
async function _admRefundDecide(id, approve, btn){
  const row=btn.closest('.adm-rf-row'); const say=row&&row.querySelector('.adm-rf-say');
  row.querySelectorAll('button').forEach(b=>{ b.disabled=true; });
  if(say) say.textContent=approve?'Refunding\u2026':'Declining\u2026';
  try{
    const r=await fetchDeadline(apiBase().replace(/\/$/,'')+'/v1/admin/refunds/decide',{method:'POST',
      headers:{'Authorization':'Bearer '+_adminToken(),'Content-Type':'application/json'},body:JSON.stringify({id,approve})},20000);
    const d=await r.json().catch(()=>({}));
    if(!r.ok||!d.ok) throw new Error(d.error||('HTTP '+r.status));
    toast(approve?('Refunded'+(d.refund?' '+_admMoney(d.refund.amount,d.refund.currency):'')+' - Stripe says '+((d.refund&&d.refund.status)||'done')+'.'):'Declined. Nothing was refunded.','success',6000);
    _admRefundsLoad();
  }catch(e){
    row.querySelectorAll('button').forEach(b=>{ b.disabled=false; });
    if(say) say.textContent='';
    toast('Could not '+(approve?'refund':'decline')+': '+((e&&e.message)||'try again'),'error',7000);
  }
}

/* WHAT ONLY THE OWNER READS IN SETTINGS TOO (moved out of the page, Dec 24: every visitor downloaded it): what is
   owed to sellers, the weekly digest and what the deployment has switched on. Settings fetches this file before it
   draws them (settings-panes.js). */
/* AMV-089: money owed to sellers. A withdrawal used to zero a seller's balance
   and write a record nothing ever read - so this is the first screen that can
   see it, and the only place it can be settled. It leads the dashboard because
   an unpaid payout is a liability, not a statistic. */
function _payoutCardHTML(){
  return '<div class="ss2" id="fd-payouts"><h3>Payouts owed</h3>'+
    '<div class="fd-loading">Checking what is owed\u2026</div></div>';
}
async function _loadPayouts(){
  const host=$('fd-payouts'); if(!host) return;
  const base=apiBase()||'';
  const tok=($('fd-token')&&$('fd-token').value||'').trim()||((typeof _adminToken==='function')?_adminToken():'');
  if(!base||!tok){ host.innerHTML='<h3>Payouts owed</h3><div class="fd-empty">Enter your admin token to see money owed to sellers.</div>'; return; }
  try{
    const r=await fetchDeadline(base.replace(/\/$/,'')+'/admin/payouts',{headers:{'Authorization':'Bearer '+tok}},15000);
    const d=await r.json().catch(()=>({}));
    if(r.status===403) _forgetRejectedAdminToken();
    if(!r.ok||!d.ok){ host.innerHTML='<h3>Payouts owed</h3><div class="fd-empty">'+(r.status===403?'That admin token was rejected. Enter the current one to try again.':'Could not load payouts.')+'</div>'; return; }
    _payoutsPaint(host, d);
  }catch(e){ host.innerHTML='<h3>Payouts owed</h3><div class="fd-empty">Could not reach the backend, so this would be out of date.</div>'; }
}
function _payoutsPaint(host, d){
  const money=n=>'$'+(+n||0).toFixed(2);
  /* The QUEUE, not the ledger. Payouts AMV cleared by itself are not what
     somebody has to read - showing them here would rebuild the inbox this was
     built to empty, and a queue nobody finishes is one where the dangerous
     rows get the same glance as the rest. What is shown is what has a reason
     against it, WITH the reason, so the operator is deciding rather than
     guessing. */
  const pending=(d.needsReview||(d.payouts||[]).filter(p=>(p.status||'pending')==='pending'));
  const rows=pending.map(p=>
    '<div class="po-row" data-po="'+escH(p.id)+'">'+
      '<div class="po-main"><div class="po-who">'+escH(p.seller||'')+'</div>'+
        '<div class="po-dest">'+escH(p.destination||'no destination given')+'</div></div>'+
      '<div class="po-amt">'+money(p.amount)+
        ((p.reasons&&p.reasons.length)
          ? '<span class="po-why">'+escH(p.reasons.join(' \u00b7 '))+'</span>'
          : '')+'</div>'+
      '<div class="po-acts">'+
        '<button class="btn bs" type="button" data-po-paid="'+escH(p.id)+'">Mark paid</button>'+
        '<button class="btn bs" type="button" data-po-rej="'+escH(p.id)+'">Reject</button>'+
      '</div>'+
    '</div>').join('');
  const auto=+d.approvedCount||0;
  host.innerHTML='<h3>Payouts</h3>'+
    '<div class="po-total'+(d.owed>0?' owe':'')+'">'+money(d.owed)+' owed'+'<span class="po-sub">US dollars \u00b7 all time \u00b7 as of '+new Date().toISOString().slice(0,16).replace('T',' ')+' UTC</span>'+
      '<span class="po-sub">'+money(d.paidTotal)+' paid out so far'+
        (d.reservePct?' \u00b7 '+Math.round(d.reservePct*100)+'% of every sale held '+(d.reserveDays||120)+' days against late disputes':'')+
      '</span></div>'+
    /* The number that says whether this is working: how much cleared without
       anybody reading it. If that figure is not most of them, the thresholds
       are wrong and the queue is about to become an inbox again. */
    '<div class="po-auto">'+auto+' cleared automatically ('+money(d.approvedTotal||0)+')'+
      '<span class="po-sub">under $'+(d.autoMaxUSD||100)+', clean history, identity verified past $'+(d.kycThresholdUSD||600)+'</span></div>'+
    '<div class="po-qh">'+pending.length+' need'+(pending.length===1?'s':'')+' you</div>'+
    (rows||'<div class="fd-empty">Nothing is waiting on you.</div>')+
    '<div class="po-say" id="po-say" role="status" aria-live="polite"></div>'+
    '<div class="po-fine">Rejecting returns the money to the seller\u2019s balance. Marking paid does not send anything - do that with your payment provider first.</div>';
  /* Rejecting CREDITS the seller's wallet, so sending it twice pays the same
     money out twice. The buttons stayed live for the whole round trip, which
     makes a double-click the ordinary way to do it by accident rather than an
     exotic race. Locked here AND on the server - this only stops the accident,
     the server is what makes it impossible. */
  let _poBusy=false;
  const settle=async(id,status)=>{
    if(_poBusy) return;
    const say=$('po-say');
    const what = status==='paid'
      ? 'Mark this payout as already sent? It does not transfer anything - confirm you have paid it.'
      : 'Reject this payout and return the money to the seller\u2019s balance?';
    if(!await _askDestructive(status==='paid' ? 'Mark this payout as already sent?' : 'Reject this payout?',
        what, status==='paid' ? 'Mark as sent' : 'Reject payout')) return;
    _poBusy=true;
    const btns=[...host.querySelectorAll('[data-po-paid],[data-po-rej]')];
    btns.forEach(b=>{ b.disabled=true; });
    if(say) say.textContent='Working\u2026';
    const base=apiBase()||'';
    const tok=($('fd-token')&&$('fd-token').value||'').trim()||((typeof _adminToken==='function')?_adminToken():'');
    try{
      const r=await fetchDeadline(base.replace(/\/$/,'')+'/admin/payouts/mark',{
        method:'POST', headers:{'Authorization':'Bearer '+tok,'Content-Type':'application/json'},
        body:JSON.stringify({ id, status })},15000);
      const d2=await r.json().catch(()=>({}));
      if(!r.ok||!d2.ok){ if(say) say.textContent = d2.error || 'That did not go through - nothing was changed.'; return; }
      if(say) say.textContent = status==='paid' ? 'Marked paid.' : 'Rejected, and the money is back with the seller.';
      _loadPayouts();
    }catch(e){ if(say) say.textContent='Could not reach the backend - nothing was changed.'; }
    finally{
      _poBusy=false;
      /* Re-enable only the ones still on screen: a successful settle repaints
         the card, and these nodes are gone. */
      btns.forEach(b=>{ if(b.isConnected) b.disabled=false; });
    }
  };
  host.querySelectorAll('[data-po-paid]').forEach(b=>on(b,'click',()=>settle(b.dataset.poPaid,'paid')));
  host.querySelectorAll('[data-po-rej]').forEach(b=>on(b,'click',()=>settle(b.dataset.poRej,'rejected')));
}
try{ window._loadPayouts=_loadPayouts; }catch(e){}


/* AMV-081: the weekly digest, on the one screen that already holds the admin
   token. Preview shows exactly what would be sent; sending is a separate,
   explicit action because it puts a message in someone's inbox. */
function _digestCardHTML(){
  return '<div class="ss2" style="margin-top:16px"><h3>Weekly digest</h3>'+
    '<p style="font-size:var(--t-sm);color:var(--mu);line-height:1.6;margin:-4px 0 12px">'+
      'These figures are emailed to the owner once a week, with the change since the week before. '+
      'It needs OWNER_EMAIL and an email provider configured on the Worker.</p>'+
    '<div style="display:flex;gap:8px;flex-wrap:wrap">'+
      '<button class="btn bs" id="fd-digest-preview" type="button" style="font-size:var(--t-sm)">Preview this week</button>'+
      '<button class="btn bs" id="fd-digest-send" type="button" style="font-size:var(--t-sm)">Send it now</button>'+
    '</div>'+
    '<div id="fd-digest-out" class="fd-digest-out" role="status" aria-live="polite"></div>'+
  '</div>';
}
function _wireDigestCard(){
  /* RESOLVED WHEN IT IS WRITTEN TO, FOR THE SAME REASON THE TOKEN IS.

     This captured the output node once, when the card was wired. The business
     tab re-renders itself with `el.innerHTML = ...` - on a stats refresh, or
     on leaving and coming back - which detaches that node and puts a fresh
     empty one in its place. A preview in flight across a re-render then wrote
     its answer into the detached one: the request succeeded, the digest was
     built, and it landed somewhere no longer on the page. From the outside the
     button did nothing at all.

     The comment two lines down was already careful about exactly this for the
     admin token, and this element had the same problem and no guard. */
  const say = (t, kind) => {
    const out = $('fd-digest-out');
    if(out){ out.className = 'fd-digest-out' + (kind ? ' ' + kind : ''); out.textContent = t; }
  };
  /* Read at click time, not captured when the card was built - the operator may
     correct the token after this card exists. */
  const call = async (qs) => {
    const base = apiBase()||'';
    const tok = ($('fd-token') && $('fd-token').value || '').trim()
      || ((typeof _adminToken==='function') ? _adminToken() : '');
    if(!base) throw new Error('connect your backend first');
    if(!tok) throw new Error('enter your admin token above');
    const r = await fetchDeadline(base.replace(/\/$/,'')+'/admin/digest'+qs,
      { headers:{ 'Authorization':'Bearer '+tok } }, 20000);
    const d = await r.json().catch(()=>({}));
    if(!r.ok) throw new Error(d.error || ('failed ('+r.status+')'));
    return d;
  };
  on($('fd-digest-preview'),'click', async ()=>{
    say('Loading\u2026');
    try{
      const d = await call('');
      // The plain-text version IS what gets sent, so showing it is not a mock-up.
      say(d.subject + '\n\n' + d.text);
    }catch(e){ say('Could not build the digest: ' + e.message, 'bad'); }
  });
  on($('fd-digest-send'),'click', async ()=>{
    /* Outward-facing: it puts mail in someone's inbox, so it is confirmed. */
    if(!await _askDestructive('Email this week\u2019s digest to the owner now?',
        'It goes to the owner\u2019s inbox immediately. Mail that has been sent cannot be recalled.',
        'Send it')) return;
    say('Sending\u2026');
    try{
      const d = await call('?send=1');
      say(d.sent ? 'Sent to the owner.' : ('Not sent: ' + (d.reason || 'unknown')), d.sent ? 'good' : 'bad');
    }catch(e){ say('Could not send: ' + e.message, 'bad'); }
  });
}

/* Ask the server what is configured. Needs the admin token, because the shape
   of a deployment is operator information. */
async function _loadReadiness(note){
  const host = $('golive-body'); if(!host) return;
  const base = apiBase()||'';
  const tok = ($('fd-token') && $('fd-token').value || '').trim()
    || ((typeof _adminToken==='function') ? _adminToken() : '');
  if(!base){ host.innerHTML = '<div class="gl-note">Connect your backend first (Settings \u2192 Live / Backend) and this reads your real configuration.</div>'; return; }
  if(!tok){
    /* Ask right here rather than sending the operator to another screen. This
       is the page they are on at the exact moment they are pasting secrets. */
    host.innerHTML =
      (note ? '<div class="gl-note" role="alert">'+escH(note)+'</div>' : '')+
      '<div class="gl-note">Your admin token reads this from the Worker. It is kept in memory for this tab only.</div>'+
      '<div class="adm-tokrow" style="margin-top:10px">'+
        '<label class="sr-only" for="gl-tok">Admin token</label>'+
        '<input id="gl-tok" type="password" autocomplete="new-password" class="inp" placeholder="Admin token">'+
        '<button class="btn bp" id="gl-tok-go" type="button">Check</button>'+
      '</div>';
    const go = () => {
      const v = ($('gl-tok') && $('gl-tok').value || '').trim();
      if(!v) return;
      try{ if(typeof _setAdminToken==='function') _setAdminToken(v); }catch(e){}
      _loadReadiness();
    };
    on($('gl-tok-go'),'click',go);
    on($('gl-tok'),'keydown',(e)=>{ if(e.key==='Enter'){ e.preventDefault(); go(); } });
    return;
  }
  try{
    const r = await fetchDeadline(base.replace(/\/$/,'')+'/admin/readiness', { headers:{ 'Authorization':'Bearer '+tok } }, 15000);
    const d = await r.json().catch(()=>({}));
    if(r.status===403){
      _forgetRejectedAdminToken();
      return _loadReadiness('That admin token was rejected. Paste the current value of ADMIN_TOKEN from Cloudflare - exactly, with no quotes or spaces.');
    }
    if(!r.ok || !d.ok){ host.innerHTML = '<div class="gl-note">'+escH(d.error||'Could not read your configuration.')+'</div>'; return; }
    host.innerHTML = _readinessHTML(d) +
      /* One real send, and the provider's own answer (adminEmailTest): the only
         way to tell an unverified sender from a spam folder. */
      /* Any address, not only the owner's: Gmail taking it says nothing about
         Outlook, Yahoo or iCloud, which check more - so each can be tried. */
      '<div class="gl-note gl-mailtest">'+
        '<label class="sr-only" for="gl-mailto">Send the test to</label>'+
        '<input id="gl-mailto" class="fp-in" type="email" autocomplete="email" placeholder="Any address - leave empty for yours">'+
        '<button class="btn bs" id="gl-mailtest" type="button">Send a test email</button>'+
      '</div>'+
      '<div id="gl-mailsay" class="gl-how" role="status" aria-live="polite"></div>'+
      /* The logs carry u_… for every address (adminAuditPid). To follow one
         person through them, the owner asks here; the lookup is itself on the
         record, under the pseudonym. */
      '<div class="gl-note gl-mailtest">'+
        '<label class="sr-only" for="gl-pidq">Address to find in the logs</label>'+
        '<input id="gl-pidq" class="fp-in" type="email" autocomplete="off" placeholder="An address, to find its lines in the logs">'+
        '<button class="btn bs" id="gl-pidgo" type="button">Find in the logs</button>'+
      '</div>'+
      '<div id="gl-pidsay" class="gl-how" role="status" aria-live="polite"></div>';
    on($('gl-mailtest'),'click',async()=>{
      const say=$('gl-mailsay'); if(say) say.textContent='Sending\u2026';
      const to=(($('gl-mailto')||{}).value||'').trim();
      try{
        const r=await fetchDeadline(base.replace(/\/$/,'')+'/admin/email-test',{method:'POST',headers:{'Authorization':'Bearer '+tok,'Content-Type':'application/json'},body:JSON.stringify(to?{to}:{})},20000);
        const x=await r.json().catch(()=>({}));
        let t = x.ok ? ('Sent to '+x.to+'. '+(x.hint||'')) : ((x.hint||x.error||'Not sent.')+(x.provider?' The provider said: '+x.provider:''));
        /* What Outlook, Hotmail and Yahoo look for on the sending domain. */
        const b=x.inboxes;
        if(b){
          const mark=v=>v===true?'\u2713':(v===false?'missing':'could not check');
          t+='\nEvery-inbox check for '+x.domain+': SPF '+mark(b.spf)+', DKIM '+mark(b.dkim)+', DMARC '+mark(b.dmarc)+'.';
          if(x.fixes && x.fixes.length) t+='\nTo fix: '+x.fixes.join('\n');
          else if(b.spf&&b.dkim&&b.dmarc) t+='\nAll three in place: every major inbox accepts it.';
        }
        if(say) say.textContent=t;
      }catch(e){ if(say) say.textContent='Could not reach your Worker.'; }
    });
    on($('gl-pidgo'),'click',async()=>{
      const say=$('gl-pidsay'); const email=(($('gl-pidq')||{}).value||'').trim();
      if(!email){ if(say) say.textContent='Type the address first.'; return; }
      if(say) say.textContent='Looking up\u2026';
      try{
        const r=await fetchDeadline(base.replace(/\/$/,'')+'/admin/audit/pid',{method:'POST',headers:{'Authorization':'Bearer '+tok,'Content-Type':'application/json'},body:JSON.stringify({email})},15000);
        const x=await r.json().catch(()=>({}));
        if(say) say.textContent = x.ok && x.pid
          ? ('In the logs this person is '+x.pid+'. Search Workers Logs for it. (Keyed by '+x.keyedBy+'; this lookup is on the record.)')
          : (x.error||'Could not look that up.');
      }catch(e){ if(say) say.textContent='Could not reach your Worker.'; }
    });
  }catch(e){
    host.innerHTML = '<div class="gl-note">Could not reach your Worker, so this would be out of date. It will load when you are back online.</div>';
  }
}
try{ window._loadReadiness=_loadReadiness; }catch(e){}

function _readinessHTML(d){
  const rows = (list) => (list||[]).map(i =>
    '<div class="gl-row '+(i.on?'gl-done':(i.blocking?'gl-block':''))+'">'+
      '<span class="gl-ic">'+(i.on?'\u2713':'\u25CB')+'</span>'+
      '<div class="gl-body">'+
        '<div class="gl-label">'+escH(i.name)+
          (i.on?' <span class="gl-tag">live</span>'
              :' <span class="gl-tag '+(i.blocking||(i.problem&&!i.tag)?'req':'off')+'">'+escH(i.tag||(i.problem?'refused':(i.blocking?'required':'not set up')))+'</span>')+
        '</div>'+
        /* Set, and still not working: the provider's own words, ahead of
           the description, because they are the thing to act on. */
        (i.problem?'<div class="gl-how gl-problem" role="status">'+escH(i.problem)+'</div>':'')+
        '<div class="gl-how">'+escH(i.turnsOn)+'</div>'+
        (i.on?'':'<code class="gl-cmd">'+escH(i.how)+'</code>')+
      '</div>'+
    '</div>').join('');
  /* GROUPED, BECAUSE THIRTY-SIX ROWS IN ONE COLUMN IS A WALL.

     The screen used to carry sixteen and read as a list. Every capability the
     Worker can actually switch on has a row now, and an undivided list that
     long is one somebody scrolls past rather than reads - so the money rows,
     the delivery rows and the sign-in rows each get their own heading.

     The server sends the heading order, because it is the server that decides
     which group each row belongs to. A group the server names but sends no
     rows for is skipped rather than rendered empty, and any row whose group
     this browser does not recognise still appears under its own heading rather
     than being dropped - a row that renders in the wrong place is a smaller
     failure than a capability that silently is not on the screen at all. */
  const grouped = (list) => {
    const byGroup = new Map();
    (list||[]).forEach(i => {
      const g = i.group || 'Other';
      if(!byGroup.has(g)) byGroup.set(g, []);
      byGroup.get(g).push(i);
    });
    const order = (d.groupOrder||[]).slice();
    byGroup.forEach((_, g) => { if(order.indexOf(g)<0) order.push(g); });
    return order.filter(g => byGroup.has(g)).map(g =>
      '<div class="gl-sec">'+escH(g)+'</div>'+rows(byGroup.get(g))).join('');
  };
  /* Knobs with working defaults. Reported as "using the default" rather than
     as off, because a red row for a deployment behaving exactly as intended is
     how a screen full of red teaches somebody to stop reading it. The VALUE is
     never shown - a spend ceiling is not a secret, but a screen that prints one
     env var's value is one that will print the next one's. */
  const tune = (d.tuning||[]).map(t =>
    '<div class="gl-tune">'+
      '<div class="gl-label">'+escH(t.name)+
        ' <span class="gl-tag '+(t.set?'':'off')+'">'+(t.set?'set':'default')+'</span></div>'+
      '<div class="gl-how">'+escH(t.effect)+'</div>'+
      '<code class="gl-cmd">wrangler secret put '+escH(t.env)+'</code>'+
    '</div>').join('');
  const s = d.summary || {};
  return '<div class="gl-verdict '+(s.blockingMissing?'bad':'good')+'">'+escH(s.verdict||'')+
           ' <span class="gl-count">'+(s.on||0)+' of '+(s.total||0)+' configured</span></div>'+
         grouped(d.items)+
         '<div class="gl-sec">Storage bindings</div>'+
         rows(d.storage)+
         (tune ? '<div class="gl-sec">Settings with a working default</div>'+tune : '');
}
