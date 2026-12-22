/* THE USAGE SCREEN - fetched the first time somebody opens it (_usageLoad in
   07-workspace-memory.js), the way library.js and the sell form are. A classic
   script, so it shares the page's helpers and state. Most visits never open
   Usage, and the page ships to every one of them: moving this out is what kept
   the page under its weight ceiling rather than raising it (the October 24
   audit asked for exactly that). */
/* === USAGE / VALUE DASHBOARD === */
/* Shared usage content - used by the standalone view AND the Settings pane,
   so they never drift. Returns inner HTML (no outer .sv/.vi wrapper). */
function _usageContentHTML(){
  const mc=getMsgs().length;
  const all=AMVValue.stats(null);
  const typeLabel={message:'Conversations',code:'Code tasks',document:'Documents',agent_action:'Autonomous actions',research:'Research',design:'Designs'};
  const breakdown=Object.entries(all.byType).sort((a,b)=>b[1]-a[1]).map(([t,n])=>
    '<div class="vrow"><span>'+escH(T(typeLabel[t]||t))+'</span><span class="vrow-n">'+n+'</span></div>').join('')||'<div class="vrow"><span style="color:var(--mu)">'+escH(T('Nothing yet.'))+'</span></div>';
  // --- Task #7: rolling usage window ---
  const us=AMVUsage.status();
  const srvOwned=_usageServerOwned();
  const planName=(PLANS[loadStr('amv_plan')||'free']&&PLANS[loadStr('amv_plan')||'free'].name)||'Free';
  const barColor = us.pct>=90 ? '#e06464' : (us.pct>=70 ? '#cfa851' : 'var(--accent)');
  const usagePanel=
    '<div class="ss2 usage-panel"><h3>Current usage</h3>'+
      '<div class="usage-head">'+
        '<div><div class="usage-pct">'+(100-us.pct)+'%</div><div class="usage-pct-l">'+escH(T('remaining on your {0} plan').replace('{0}', () => planName))+'</div></div>'+
        '<div class="usage-reset"><div class="usage-reset-n">'+AMVUsage.resetLabel()+'</div><div class="usage-reset-l">until usage resets</div></div>'+
      '</div>'+
      '<div class="usage-meta">'+
        /* ONE UNIT (owner, Dec 15, suggestion 22): a window is counted in
           messages everywhere - Billing, the plan cards and the server's own
           panel - so this says messages too, not a token count beside them. */
        '<span>'+escH(T('{0} messages this window').replace('{0}', us.reqs.toLocaleString(_loc())))+' &middot; '+escH(_tf('resets every {0} hours', us.windowHours))+'</span>'+
      '</div>'+
      (us.pct>=90?'<div class="usage-warn">'+escH(_tf('You\u2019re nearly out for this window. It refreshes in {0}.', AMVUsage.resetLabel()))+' <a data-stab="plans" style="color:var(--accent-txt);cursor:pointer">'+escH(T('Upgrade for more'))+' <span class="flip" aria-hidden="true">&rarr;</span></a></div>':'')+
      '<p class="usage-note">'+escH(T('Counted on this device, because this AMV has no server to count it.'))+'</p>'+
    '</div>';
  // --- 14-day activity trend chart ---
  const _daily=AMVValue.daily(14);
  const _maxDay=Math.max(1,..._daily.map(d=>d.count));
  const _totalDays=_daily.reduce((a,d)=>a+d.count,0);
  const _trendBars=_daily.map(d=>{
    const h=Math.round((d.count/_maxDay)*100);
    const dObj=new Date(d.day+'T00:00:00');
    /* The date in the language AMV is in, not the browser's; the count through
       T, which carries the number into the translation. */
    let label='';
    label=_dateIn(dObj,{month:'short',day:'numeric'});
    return '<div class="trend-col" title="'+escH(label+': '+T(d.count===1?'1 task':d.count+' tasks'))+'"><div class="trend-bar-wrap"><div class="trend-bar" style="height:'+Math.max(h,3)+'%"></div></div><div class="trend-lbl">'+dObj.getDate()+'</div></div>';
  }).join('');
  const trendPanel=
    '<div class="ss2"><h3>Activity over time</h3>'+
      '<p class="vsub" style="margin-bottom:14px">'+escH(_totalDays===1?T('1 task in your last 14 days'):_tf('{0} tasks in your last 14 days',_totalDays))+'</p>'+
      '<div class="trend-chart" role="img" aria-label="'+escH(T('Tasks per day over the last 14 days, {0} in all. The same numbers are in the table below.').replace('{0}', _totalDays))+'">'+_trendBars+'</div>'+
      /* THE NUMBERS BEHIND THE BARS (Build 26 A137): the same fourteen days as
         a table, for reading exactly and for a screen reader - the bars alone
         gave a height, and a date only on hover. */
      '<details class="trend-tbl"><summary>'+escH(T('Show as a table'))+'</summary>'+
        '<table><thead><tr><th scope="col">'+escH(T('Day'))+'</th><th scope="col">'+escH(T('Tasks'))+'</th></tr></thead><tbody>'+
        _daily.map(d=>{ const l=_dateIn(d.day+'T00:00:00',{weekday:'short',month:'short',day:'numeric'});
          return '<tr><th scope="row">'+escH(l)+'</th><td>'+d.count+'</td></tr>'; }).join('')+
        '</tbody></table></details>'+
    '</div>';
  /* The server's own numbers, filled in asynchronously. These are the limits
     that can actually refuse a request; everything else on this screen is a
     device-local tally that the server has never seen. The distinction is
     stated on the panel rather than left for the user to discover when the two
     disagree. */
  const serverPanel = (window.AMV_API && AMV_API.live && AMV_API.hasSession)
    ? '<div class="ss2" id="srv-usage"><h3>Your plan allowance</h3><div class="srv-load">Loading your real usage\u2026</div></div>'
    : '';
  setTimeout(_paintServerUsage, 0);
  return ''+
      serverPanel+
      (srvOwned ? '' : usagePanel)+
      trendPanel+
      '<div class="ss2"><h3>What you\u2019ve used</h3><div class="vbreak">'+breakdown+'</div></div>'+
      /* THIS DEVICE, said as this device.

         It used to read "Messages 12 / 30" and "Images 2 / 4" against numbers
         that are true on no plan at all - the real image cap is 100 a day on
         Pro and 2000 on Ultra. So a paying customer was shown a limit five
         hundred times smaller than the one they had bought, on the screen they
         open to find out what they have left. The real figures are in the
         panel above, from the server; this is a local tally and now says so
         instead of inventing a ceiling. */
      '<div class="ss2"><h3>On this device</h3>'+
        '<p class="vsub" style="margin-bottom:12px">What this browser has done in this session. Your real allowance is above, counted by AMV\u2019s servers.</p>'+
        '<div class="vbreak">'+
          '<div class="vrow"><span>Conversations</span><span class="vrow-n">'+mc+'</span></div>'+
        '</div>'+
        '<button class="btn bp" data-stab="plans" style="margin-top:14px;font-size:var(--t-sm)">See plans &rarr;</button>'+
      '</div>'+
      (isAdmin()? (function(){var u=AEGIS.usage();var cap=AEGIS.cfg.dailyTokenCap;var used=u.inTok+u.outTok;var pct=Math.min(used/cap*100,100);return '<div class="ss2" style="margin-top:18px"><h3>Token usage &amp; cost (today) - operator</h3>'+'<div class="stg" style="margin-bottom:12px">'+'<div class="stc"><div class="stv">'+u.reqs+'</div><div class="stl">API requests</div></div>'+'<div class="stc"><div class="stv">'+u.inTok.toLocaleString(_loc())+'</div><div class="stl">Input tokens</div></div>'+'<div class="stc"><div class="stv">'+u.outTok.toLocaleString(_loc())+'</div><div class="stl">Output tokens</div></div>'+'<div class="stc"><div class="stv">$'+u.costUSD.toFixed(3)+'</div><div class="stl">Est. cost</div></div>'+'</div>'+'<div><div style="display:flex;justify-content:space-between;font-size:var(--t-sm);color:var(--mu);margin-bottom:4px"><span>Daily token cap (this device)</span><span>'+used.toLocaleString(_loc())+' / '+cap.toLocaleString(_loc())+'</span></div><div class="sbb"><div class="sbf2" style="width:'+pct+'%"></div></div></div>'+'<div style="display:flex;gap:8px;margin-top:12px"><button class="btn bs" data-dact="aegisExport" style="font-size:var(--t-sm)">Export audit log</button><button class="btn bs" data-dact="aegisClear" style="font-size:var(--t-sm)">Clear log</button></div>'+'</div>';})() : '');
}
window._usageContentHTML=_usageContentHTML;

/* WHERE IT WENT: this calendar month's tokens by surface and by project, as
   the server counted them. Projects come back as ids; this device names the
   ones it has, says plainly when one lives on another device, and counts the
   rest of the month as outside any project. */
function _whereHTML(B, n){
  const cur = B && B.current;
  if(!cur || !(cur.tokens > 0)) return '';
  const rows = (pairs) => {
    const top = Math.max(1, ...pairs.map(p => p[1]));
    return pairs.map(([lbl, v]) => '<div class="life-mo"><span>'+escH(lbl)+'</span><span class="life-bar"><span style="width:'+Math.round(v / top * 100)+'%"></span></span><span>'+n(v)+'</span></div>').join('');
  };
  const surf = Object.entries(cur.surfaces || {}).filter(e => e[1] > 0).sort((a, b) => b[1] - a[1])
    .map(([k, v]) => [T(_USAGE_SURFACE_LABEL[k] || 'Other'), v]);
  let inProj = 0;
  const proj = Object.entries(cur.projects || {}).filter(e => e[1] > 0).sort((a, b) => b[1] - a[1]).map(([id, v]) => {
    inProj += v;
    if(id === '_other') return [T('Other projects'), v];
    let ws = null; try{ ws = _wsById(id); }catch(e){}
    return [ws && ws.name ? ws.name : T('A project on another device'), v];
  });
  const outside = cur.tokens - inProj;
  if(proj.length && outside > 0) proj.push([T('Not in a project'), outside]);
  const prev = B.previous && B.previous.tokens > 0 ? '<div class="srv-when">'+escH(T('Last month: {0} tokens').replace('{0}', n(B.previous.tokens)))+'</div>' : '';
  return '<h4 class="life-h">'+escH(T('Where it went this month'))+'</h4>'+
    '<div class="srv-when">'+escH(T('Calendar month, UTC'))+'</div>'+
    rows(surf)+prev+
    (proj.length ? '<h4 class="life-h">'+escH(T('By project'))+'</h4>'+rows(proj) : '');
}
/* ALL TIME (docs/OWNER-DECISIONS.md #14): this person's totals since counting
   began, the last twelve months, and which engines did the work. Totals only -
   the server keeps nothing of what was asked to make these. */
function _lifeHTML(L, n){
  if(!L || !(L.messages > 0)) return '';
  let since = '';
  try{ since = L.since ? new Date(L.since).toLocaleDateString(_loc(), { year:'numeric', month:'short', day:'numeric' }) : ''; }catch(e){}
  const top = Math.max(1, ...(L.months || []).map(m => m.tokens || 0));
  const months = (L.months || []).map(m => {
    let lbl = m.month; try{ lbl = new Date(m.month + '-01T00:00:00Z').toLocaleDateString(_loc(), { month:'short', year:'2-digit', timeZone:'UTC' }); }catch(e){}
    return '<div class="life-mo"><span>'+escH(lbl)+'</span><span class="life-bar"><span style="width:'+Math.round((m.tokens||0)/top*100)+'%"></span></span><span>'+n(m.messages)+'</span></div>';
  }).join('');
  const total = Object.values(L.engines || {}).reduce((a, b) => a + (+b || 0), 0) || 1;
  const engines = Object.entries(L.engines || {}).sort((a, b) => b[1] - a[1]).map(([k, v]) =>
    '<div class="srv-lbl"><span>'+escH((typeof ENGINE_LABEL !== 'undefined' && ENGINE_LABEL[k]) || k)+'</span><span>'+Math.round(v / total * 100)+'%</span></div>').join('');
  return '<h4 class="life-h">'+escH(T('All time'))+'</h4>'+
    '<div class="srv-lbl"><span>'+escH(T('Messages'))+'</span><span>'+n(L.messages)+'</span></div>'+
    '<div class="srv-lbl"><span>'+escH(T('Tokens'))+'</span><span>'+n(L.tokens)+'</span></div>'+
    (since ? '<div class="srv-when">'+escH(T('Counted since {0}').replace('{0}', since))+'</div>' : '')+
    (months ? '<h4 class="life-h">'+escH(T('By month (messages)'))+'</h4>'+months : '')+
    (engines ? '<h4 class="life-h">'+escH(T('By engine'))+'</h4>'+engines : '');
}
/* Fills the server-truth panel once the numbers arrive. Kept out of the HTML
   builder so a slow or failed request never delays the rest of the screen. */
function _paintServerUsage(){
  const host = document.getElementById('srv-usage');
  if(!host || !(window.AMV_API && AMV_API.live && AMV_API.hasSession)) return;
  /* THE LAST ANSWER FIRST, THEN THE NEW ONE IN PLACE (owner, Nov 24: Billing
     "shows something and then quickly changes it to something else"). The card
     opened empty and grew into its meters a moment later. The tab already
     holds the last answer it read (_srvUsage, kept per account); that is
     drawn now, and the fresh one replaces it only if it differs. */
  let shown = '';
  const paint = (d) => {
    const key = JSON.stringify(d || null);
    if(key === shown || !host.isConnected) return;
    shown = key;
    draw(d);
  };
  try{ if(typeof _srvUsage !== 'undefined' && _srvUsage && _srvUsage.day && _srvUsage.month
         && _srvUsageWho === ((S && S.user && S.user.email) || '')) paint(_srvUsage); }catch(e){}
  /* OLD FIGURES SAY THEY ARE OLD (Build 26 audit A136). The last answer is
     drawn first; when the fresh one does not come, that answer stayed on
     screen reading as live. It now says when it is from. */
  const stale = () => {
    if(!host.isConnected || host.querySelector('.srv-stale')) return;
    let at = ''; try{ at = _srvUsageAt ? new Date(_srvUsageAt).toLocaleString(_loc(), { month:'short', day:'numeric', hour:'numeric', minute:'2-digit' }) : ''; }catch(e){}
    const p = document.createElement('p'); p.className = 'srv-stale'; p.setAttribute('role', 'status');
    p.textContent = (at ? T('These are AMV’s figures from {0}.').replace('{0}', at) + ' ' : '') + T('They could not be refreshed just now.');
    const h = host.querySelector('h3'); if(h) h.after(p); else host.prepend(p);
  };
  _srvUsageRefresh(true).then(d => { if(d || !shown) paint(d); else stale(); }).catch(()=>{
    if(shown){ stale(); return; }
    host.innerHTML = '<h3>Your plan allowance</h3><div class="srv-off">Could not reach the server, so your real allowance is not shown. The figures below are this device\u2019s own tally.</div>';
  });
  function draw(d){
    if(!d || !d.day || !d.month){
      host.innerHTML = '<h3>Your plan allowance</h3><div class="srv-off">Your real allowance is unavailable right now. The figures below are this device\u2019s own tally.</div>';
      return;
    }
    const bar = (used, cap) => {
      const pct = cap > 0 ? Math.min(100, Math.round((used / cap) * 100)) : 0;
      const col = pct >= 90 ? 'var(--red)' : pct >= 70 ? 'var(--gold)' : 'var(--accent)';
      return '<div class="sbb"><div class="sbf2" style="width:'+pct+'%;background:'+col+'"></div></div>';
    };
    const n = v => (+v || 0).toLocaleString(_loc());
    const bonus = +(d.month.bonus || 0);
    /* The reset as a time and a time zone too, not only "in 3 hours" (A135). */
    const when = at => { let t = ''; try{ t = +at ? new Date(+at).toLocaleString(_loc(), { month:'short', day:'numeric', hour:'numeric', minute:'2-digit', timeZoneName:'short' }) : ''; }catch(e){}
      return '<div class="srv-when">'+escH(_usageResetWords(at))+(t ? ' ('+escH(t)+')' : '')+'</div>'; };
    const inc = d.included || { pct: d.month.limit > 0 ? Math.min(100, Math.round(d.month.used / d.month.limit * 100)) : 0, resetAt: d.month.resetAt };
    const w5 = d.window5h || {}, top = d.topEngineWeek || {}, ax = d.apexWeek || {};
    host.innerHTML =
      '<h3>Your plan allowance</h3>'+
      '<p class="srv-sub">Counted by AMV\u2019s servers - these are the limits that actually apply.</p>'+
      '<div class="srv-row"><div class="srv-lbl"><span>'+escH(T('This month'))+'</span><span>'+escH(T('{0}% used').replace('{0}', inc.pct))+'</span></div>'+bar(inc.pct, 100)+when(inc.resetAt)+
        (inc.by === 'cost' ? '<div class="srv-why">'+escH(T('The engines you used cost more than average, so the month is further along than its token count.'))+'</div>' : '')+'</div>'+
      (w5.limit > 0 ? '<div class="srv-row"><div class="srv-lbl"><span>'+escH(T('5-hour window'))+'</span><span>'+escH(T('{0} of {1} messages').replace('{0}', n(w5.used)).replace('{1}', n(w5.limit)))+'</span></div>'+bar(w5.used, w5.limit)+
        (w5.resetAt ? when(w5.resetAt) : '<div class="srv-when">'+escH(T('Starts with your next message and lasts 5 hours'))+'</div>')+
        (w5.light > 0 ? '<div class="srv-why">'+escH(T('The first {0} use the standard engine; the rest use the lighter one.').replace('{0}', n(w5.standard)))+'</div>' : '')+'</div>' : '')+
      /* A day is a share, as the month is; windows and weeks are messages
         (owner, Dec 15, suggestion 22: one unit for one allowance). The token
         counts stay under Details for anybody comparing carefully. */
      '<div class="srv-row"><div class="srv-lbl"><span>'+escH(T('Today'))+'</span><span>'+escH(T('{0}% used').replace('{0}', d.day.limit > 0 ? Math.min(100, Math.round(d.day.used / d.day.limit * 100)) : 0))+'</span></div>'+bar(d.day.used, d.day.limit)+when(d.day.resetAt)+'</div>'+
      (ax.limit > 0 ? '<div class="srv-row"><div class="srv-lbl"><span>AMV Apex</span><span>'+escH(T('{0} of {1} messages').replace('{0}', n(ax.used)).replace('{1}', n(ax.limit)))+'</span></div>'+bar(ax.used, ax.limit)+when(ax.resetAt)+'</div>' : '')+
      (top.limit > 0 ? '<div class="srv-row"><div class="srv-lbl"><span>'+escH(T('Top engine this week'))+'</span><span>'+escH(T('{0} of {1} messages').replace('{0}', n(top.used)).replace('{1}', n(top.limit)))+'</span></div>'+bar(top.used, top.limit)+when(top.resetAt)+'</div>' : '')+
      '<details class="srv-more"><summary>'+escH(T('Details'))+'</summary>'+
        '<div class="srv-lbl"><span>'+escH(T('Tokens today'))+'</span><span>'+n(d.day.used)+' / '+n(d.day.limit)+'</span></div>'+
        '<div class="srv-lbl"><span>'+escH(T('Tokens this month'))+'</span><span>'+n(d.month.used)+' / '+n(d.month.limit)+'</span></div>'+
        '<div class="srv-lbl"><span>'+escH(T('Messages this month'))+'</span><span>'+n(d.messages && d.messages.used)+'</span></div>'+
        _whereHTML(d.breakdown, n)+
        _lifeHTML(d.lifetime, n)+
      '</details>'+
      (bonus > 0
        ? '<div class="srv-bonus">'+escH(_tf('Includes {0} extra tokens you earned by inviting people.', n(bonus)))+' '+
          '<a data-sp-go="invite" style="color:var(--accent-txt);cursor:pointer">'+escH(T('See your invites'))+' <span class="flip" aria-hidden="true">&rarr;</span></a></div>'
        : '')+
      (d.shared && d.shared.team
        ? '<div class="srv-bonus">'+escH(T('These numbers are your whole team\u2019s, not only yours: a team shares one allowance.'))+' <a data-sp-team="1" style="color:var(--accent-txt);cursor:pointer">'+escH(T('See Team'))+' <span class="flip" aria-hidden="true">&rarr;</span></a></div>'+
          '<div class="srv-when">'+escH(T('Your team\u2019s owner and admins can see how much you use on the team - totals only, never what you asked.'))+'</div>'
        : '')+
      '<p class="srv-note">'+escH(_tf('Your plan is {0}.', _planName(String(d.plan||'free'))))+' '+escH(T('Each limit is separate: running out today does not spend your month. Times are in your time zone.'))+'</p>';
    const go = host.querySelector('[data-sp-go]');
    if(go) on(go,'click',()=>{ S.settingsPane='invite'; S.tab='settings'; setTab('settings'); });
    const tm = host.querySelector('[data-sp-team]');
    if(tm) on(tm,'click',()=>{ S.tab='team'; setTab('team'); });
  }
}
try{ window._paintServerUsage=_paintServerUsage; }catch(e){}
try{ window._usageContentHTML=_usageContentHTML; window._lifeHTML=_lifeHTML; window._whereHTML=_whereHTML; }catch(e){}
