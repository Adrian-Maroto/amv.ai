/* SHARED PROJECTS - a team edits one project together.

   Fetched the first time it is needed (_teamProjLoad in 07b-projects.js): when
   a project page opens for somebody in a team, or the team page is drawn. A
   classic script, so it lands on window and uses the page's own helpers.

   THE MODEL. The server holds the project (teamProjectSave in the Worker): its
   name, instructions and text files, a revision number, and the instructions
   each save replaced. Each member's AMV keeps a MIRROR - an ordinary project
   with `team: { id, rev, synced }` on it - so chats in it read instructions
   and files exactly as they read any project's, with no network on the way.

     - Opening the project fetches the latest and brings the mirror up to date.
     - A change made here (instructions saved, a file added or removed) is
       noticed by comparing the mirror with what was last synced, and sent
       with the revision it was made from.
     - If a colleague saved in between, the server refuses it and says what is
       there now. Both versions are shown and the person chooses: keep theirs,
       or save mine over it - knowingly. Nothing is overwritten unseen.

   What AMV learns in a project's chats stays each person's own; the assistant
   settings (starters, engine) are per person too. Only what the team agreed
   to share - instructions and files - is shared. */
const TP_FILES_MAX = 20, TP_INSTR_MAX = 4000;

async function _tpCall(path, body){
  let r;
  try{ r = await AMV_API._fetch(path, { method:'POST', body: JSON.stringify(body || {}) }); }
  /* Nothing here is queued for later, so nothing promises it is (Build 16
     audit D16-09): the change was not sent, and saying when it will be would
     be a guess. */
  catch(e){ return { ok:false, offline:true, error: T('AMV could not reach the server, so this was not sent. Try again when you are back online.') }; }
  const d = await r.json().catch(() => ({}));
  return Object.assign({ status: r.status }, d, { ok: r.ok && !!d.ok });
}

/* A fingerprint of the files, so "changed since last synced" is a comparison,
   not a guess. */
function _tpHash(s){ let h = 5381; s = String(s || ''); for(let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
function _tpFilesSig(files){ return (files || []).map(f => f.id + ':' + f.name + ':' + String(f.text || '').length + ':' + _tpHash(f.text)).join('|'); }
function _tpDirty(ws){
  const s = ws.team && ws.team.synced; if(!s) return false;
  return String(ws.instructions || '') !== String(s.instructions || '') || _tpFilesSig(_projFiles(ws.id)) !== s.files;
}
function _tpWho(email){ const me = (S.user && S.user.email || '').toLowerCase(); return email && email.toLowerCase() === me ? T('you') : String(email || '').split('@')[0] || T('a teammate'); }
function _tpWhen(ts){ try{ return ts ? new Date(ts).toLocaleString(_loc(), { month:'short', day:'numeric', hour:'numeric', minute:'2-digit' }) : ''; }catch(e){ return ''; } }

/* Make the mirror what the server says, and remember that as synced. */
function _tpAdopt(ws, p){
  ws.name = p.name || ws.name;
  if(p.icon) ws.icon = p.icon;
  ws.instructions = String(p.instructions || '');
  const files = (p.files || []).slice(0, TP_FILES_MAX).map(f => ({ id: f.id, name: f.name, text: f.text, added: f.at || Date.now(), by: f.by }));
  _projSaveFiles(ws.id, files);
  ws.team = { id: p.id, rev: p.rev, by: p.updatedBy, at: p.updated, createdBy: p.createdBy, history: (p.history || []).slice(0, 20),
              synced: { instructions: ws.instructions, files: _tpFilesSig(files) } };
  _wsTouch(ws);
}
function _tpPayload(ws){
  return { instructions: String(ws.instructions || '').slice(0, TP_INSTR_MAX),
           files: _projFiles(ws.id).slice(0, TP_FILES_MAX).map(f => ({ id: f.id, name: f.name, text: String(f.text || ''), by: f.by, at: f.added })) };
}

/* Send what changed here. Returns a state for the panel to show. */
async function _tpPush(ws, force){
  if(!ws.team || (!force && !_tpDirty(ws))) return { state:'synced' };
  const body = Object.assign({ id: ws.team.id, baseRev: ws.team.rev }, _tpPayload(ws));
  const d = await _tpCall('/team/project/save', body);
  if(d.ok){ _tpAdopt(ws, d.project); return { state:'saved' }; }
  if(d.code === 'conflict' && d.project) return { state:'conflict', theirs: d.project };
  if(d.code === 'gone' || d.status === 404) return _tpOrphan(ws, d);
  return { state:'error', error: d.error || T('Your change could not be sent. It is kept here - try again.') };
}
/* Fetch the latest. Local changes nobody has sent yet are sent first, so a
   pull can never quietly replace them. */
async function _tpPull(ws){
  if(!ws.team) return { state:'none' };
  if(_tpDirty(ws)) return _tpPush(ws);
  const d = await _tpCall('/team/project/get', { id: ws.team.id });
  if(d.ok){ if(d.project.rev !== ws.team.rev) _tpAdopt(ws, d.project); return { state:'synced' }; }
  if(d.code === 'gone' || d.status === 404) return _tpOrphan(ws, d);
  return { state:'error', error: d.error || T('The latest version could not be fetched.') };
}
/* The project was removed from the team, or this person left it. Their copy
   stays, as a personal project, and they are told which. */
function _tpOrphan(ws, d){
  delete ws.team; _wsTouch(ws);
  return { state:'orphan', error: d && d.code === 'gone'
    ? T('This project was removed from the team. Your copy stays here as a personal project.')
    : T('You are no longer in the team that shared this project. Your copy stays here as a personal project.') };
}

/* The team section of a project's page. */
async function _tpPanel(ws, el, pre){
  if(!el) return;
  const live = !!(window.AMVTeam && AMVTeam.enabled());
  if(!ws.team){
    if(!live || ws.third){ el.innerHTML = ''; return; }
    el.innerHTML = '<div class="tp-box"><div class="tp-h">' + escH(T('Edit it together')) + '</div>'
      + '<p class="pj-note">' + escH(T('Share this project with your team. Everyone can then edit its instructions and files, and every chat in it - theirs and yours - uses the latest version. What AMV learns in your chats stays yours.')) + '</p>'
      + '<button type="button" class="btn mc-mini" id="tp-share">' + escH(T('Share with my team for editing')) + '</button><span class="pj-note" id="tp-said" role="status" aria-live="polite"></span></div>';
    on($('tp-share'), 'click', async () => {
      const b = $('tp-share'); if(b) b.disabled = true;
      const p = _tpPayload(ws);
      const d = await _tpCall('/team/project/create', { name: ws.name, icon: ws.icon, instructions: p.instructions, files: p.files });
      if(d.ok){ _tpAdopt(ws, d.project); toast(T('Shared. Your team can now edit this project with you.'), 'success', 5000); _tpPanel(ws, el); }
      else { const s = $('tp-said'); if(s) s.textContent = d.error || T('It could not be shared.'); if(b) b.disabled = false; }
    });
    return;
  }
  el.innerHTML = '<div class="tp-box"><div class="tp-h">' + escH(T('Shared with your team')) + '</div><p class="pj-note" role="status">' + escH(T('Checking for changes…')) + '</p></div>';
  const r = pre || await _tpPull(ws);
  if(r.state === 'orphan'){ el.innerHTML = '<div class="tp-box"><p class="pj-note">' + escH(r.error) + '</p></div>'; return; }
  /* Pulling may have changed the instructions and files on this page. */
  if(!pre && r.state !== 'error' && r.state !== 'conflict'){ const ta = $('pj-instr'); if(ta && ta.value !== ws.instructions && document.activeElement !== ta) { _renderProjectPanel(ws.id); return; } }
  if(r.state === 'conflict') return _tpConflict(ws, el, r.theirs);
  const t = ws.team;
  el.innerHTML = '<div class="tp-box"><div class="tp-h">' + escH(T('Shared with your team')) + '</div>'
    + '<p class="pj-note">' + escH(T('Version') + ' ' + t.rev + ' · ' + T('last changed by') + ' ' + _tpWho(t.by) + ', ' + _tpWhen(t.at) + '. '
        + T('Changes to instructions and files go to everyone; what AMV learns in your chats stays yours.')) + '</p>'
    + (r.state === 'error' ? '<p class="pj-note tp-err" role="alert">' + escH(r.error) + ' <button type="button" class="skill-link" id="tp-retry">' + escH(T('Try again')) + '</button></p>' : '')
    + (r.state === 'saved' ? '<p class="pj-note" role="status">' + escH(T('Saved for the whole team.')) + '</p>' : '')
    + ((t.history || []).length ? '<details class="tp-hist"><summary>' + escH(T('Earlier instructions')) + ' (' + t.history.length + ')</summary>'
        + t.history.map((h, i) => '<div class="skill-hist"><div class="skill-hist-h">' + escH(T('Version') + ' ' + h.rev + ' · ' + _tpWho(h.by) + ' · ' + _tpWhen(h.at))
          + ' <button type="button" class="skill-link" data-tp-restore="' + i + '">' + escH(T('Restore')) + '</button></div><pre class="skill-hist-t">' + escH(h.instructions || '') + '</pre></div>').join('') + '</details>' : '')
    + '<button type="button" class="skill-link pl-del" id="tp-remove">' + escH(T('Stop sharing')) + '</button></div>';
  on($('tp-retry'), 'click', () => _tpPanel(ws, el));
  el.querySelectorAll('[data-tp-restore]').forEach(b => on(b, 'click', async () => {
    const h = (ws.team.history || [])[+b.dataset.tpRestore]; if(!h) return;
    ws.instructions = String(h.instructions || ''); _wsTouch(ws);
    const res = await _tpPush(ws);
    _renderProjectPanel(ws.id);
    if(res.state === 'saved') toast(T('Restored as a new version, for the whole team.'), 'success', 4000);
  }));
  on($('tp-remove'), 'click', async () => {
    const yes = await _askDestructive(T('Stop sharing this project?'), T('It is removed from the team for everyone - only whoever shared it or a team admin can do this. Your copy stays here as a personal project.'), T('Stop sharing'));
    if(!yes){ openProjectPanel(ws.id); return; }
    const d = await _tpCall('/team/project/delete', { id: ws.team.id });
    if(d.ok || d.code === 'gone'){ delete ws.team; _wsTouch(ws); toast(T('No longer shared. It is your personal project again.'), 'success', 5000); }
    else toast(d.error || T('It could not be removed.'), 'error', 7000);
    openProjectPanel(ws.id);
  });
}

/* Somebody else saved first. Both versions, side by side, and a choice. */
function _tpConflict(ws, el, theirs){
  const mine = String(ws.instructions || ''), their = String(theirs.instructions || '');
  const filesDiffer = _tpFilesSig(_projFiles(ws.id)) !== _tpFilesSig((theirs.files || []).map(f => ({ id: f.id, name: f.name, text: f.text })));
  el.innerHTML = '<div class="tp-box tp-conflict" role="alert"><div class="tp-h">' + escH(_tpWho(theirs.updatedBy) + ' ' + T('saved a newer version while you were editing')) + '</div>'
    + '<p class="pj-note">' + escH(T('Nothing has been overwritten. Choose which version the team keeps.')) + '</p>'
    + (mine !== their ? '<div class="tp-cols"><div><div class="tp-col-h">' + escH(T('Theirs')) + '</div><pre class="skill-hist-t">' + escH(their) + '</pre></div>'
        + '<div><div class="tp-col-h">' + escH(T('Yours')) + '</div><pre class="skill-hist-t">' + escH(mine) + '</pre></div></div>' : '')
    + (filesDiffer ? '<p class="pj-note">' + escH(T('The files differ too: theirs has') + ' ' + (theirs.files || []).length + ', ' + T('yours has') + ' ' + _projFiles(ws.id).length + '.') + '</p>' : '')
    + '<div class="pl-btns"><button type="button" class="btn bs" id="tp-theirs">' + escH(T('Keep theirs')) + '</button>'
    + '<button type="button" class="btn bp" id="tp-mine">' + escH(T('Save mine over it')) + '</button></div></div>';
  on($('tp-theirs'), 'click', () => { _tpAdopt(ws, theirs); _renderProjectPanel(ws.id); });
  on($('tp-mine'), 'click', async () => {
    ws.team.rev = theirs.rev;   /* knowingly, from the version just shown */
    const res = await _tpPush(ws, true);
    if(res.state === 'conflict') return _tpConflict(ws, el, res.theirs);
    _renderProjectPanel(ws.id);
  });
}

/* The team page: the team's shared projects, each one press from opening. */
async function _tpTeamList(el){
  if(!el) return;
  const d = await _tpCall('/team/project/list', {});
  if(!d.ok){ el.innerHTML = '<p class="pj-note">' + escH(d.error || T('Shared projects could not be loaded.')) + '</p>'; return; }
  const list = d.projects || [];
  el.innerHTML = list.length
    ? '<div class="team-shared-list">' + list.map(p => '<div class="team-shared-row"><span class="tsr-ic">' + _safeIcon(p.icon || '📁') + '</span>'
        + '<div class="tsr-main"><b>' + escH(p.name) + '</b><span>' + escH(T('Version') + ' ' + p.rev + ' · ' + T('changed by') + ' ' + _tpWho(p.updatedBy) + ', ' + _tpWhen(p.updated)) + '</span></div>'
        + '<button class="btn bs tsr-use" data-tp-open="' + escH(p.id) + '" style="font-size:var(--t-xs)">' + escH(T('Open')) + '</button></div>').join('') + '</div>'
    : '<p class="pj-note">' + escH(T('No shared projects yet. Open any project and choose “Share with my team for editing”.')) + '</p>';
  el.querySelectorAll('[data-tp-open]').forEach(b => on(b, 'click', () => _tpOpen(b.dataset.tpOpen, list.find(p => p.id === b.dataset.tpOpen))));
}
/* Open a shared project: this person's mirror of it, made on first open. */
function _tpOpen(id, summary){
  let ws = (S.workspaces || []).find(w => w && w.team && w.team.id === id);
  if(!ws){
    ws = { id: 'w' + Date.now().toString(36) + _rid(4), name: (summary && summary.name) || T('Shared project'),
      icon: (summary && summary.icon) || '📁', instructions: '', memory: [], convs: [], created: Date.now(), updated: Date.now(),
      team: { id, rev: 0, synced: { instructions: '', files: '' } } };
    S.workspaces = [ws].concat(S.workspaces || []);
    _saveWorkspaces(S.workspaces);
  }
  openProjectPanel(ws.id);
}
try{ Object.assign(window, { _tpPanel, _tpTeamList, _tpOpen, _tpPush, _tpPull }); }catch(e){}

/* The team's own screen, moved here from 06-team-market.js (which keeps the
   door, `_renderTeamManage`). It runs in the page's scope, so every helper it
   uses is the page's own. */
function _renderTeamManageNow(vc, team){
  const role=AMVTeam.myRole(team);
  const canManage=role==='owner'||role==='admin';
  const isOwner=role==='owner';
  /* A viewer reads; the server refuses anything else (`contribute`), and the
     page does not offer what would be refused. */
  const canWork=role!=='viewer';
  const myEmail=(S.user?.email||'').toLowerCase();
  /* Nobody else can see it from where they sit: their work has gone back to
     their own plan. */
  const seatless=!isOwner&&(team.members||[]).some(m=>m.email===myEmail&&m.seated===false);
  const youAre={ owner:T('You are the owner.'), admin:T('You are an admin.'), member:T('You are a member.'), viewer:T('You are a viewer.') };
  vc.innerHTML='<div class="sv fi"><div class="vi">'+
    '<span class="eyebrow">'+escH(T('My Team'))+'</span><h2>'+escH(team.name)+'</h2>'+
    '<p class="vsub">'+escH(youAre[role]||'')+'</p>'+
    (role==='viewer'?'<p class="vsub">'+escH(T('As a viewer you can read everything the team shares and its projects. Ask an owner or admin if you need to change them.'))+'</p>':'')+
    (seatless?'<p class="vsub">'+escH(T('There is no seat for you right now, so you are using your own plan. Ask the owner to add one.'))+'</p>':'')+
    '<div class="ss2 seat-card" id="team-card" role="region" aria-label="'+escH(T('Your team'))+'"></div>'+
    (canManage?'<div class="ss2" id="team-joinlink"><h3>'+escH(T('Join link for a whole school or company'))+'</h3><div id="tjl-body" aria-live="polite"><div style="color:var(--mu);font-size:var(--t-sm);padding:6px 0">'+escH(T('Loading\u2026'))+'</div></div></div>':'')+
    '<div class="ss2"><h3>Projects you edit together <span style="font-weight:400;color:var(--mu);font-size:var(--t-xs)">(one copy, kept up to date for everyone)</span></h3>'+
      '<div id="team-projects"><div style="color:var(--mu);font-size:var(--t-sm);padding:6px 0">Loading\u2026</div></div>'+
    '</div>'+
    /* TEMPLATES ARE COPIES; SHARED PROJECTS ARE ONE PROJECT (Build 16 audit
       D16-10). The two sat under names that read alike - "Shared library" with
       "Share a project", and "Projects you edit together" - though one hands
       each teammate a copy and the other is one project everybody edits. The
       work done together comes first, and each says which it is. */
    '<div class="ss2"><h3>'+escH(T('Templates'))+' <span style="font-weight:400;color:var(--mu);font-size:var(--t-xs)">('+escH(T('whoever uses one gets their own copy - their changes are not shared'))+')</span></h3>'+
      (canWork?'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">'+
        '<button class="btn bs" id="team-share-project" style="font-size:var(--t-sm)">'+escH(T('Share a copy of a project'))+'</button>'+
        '<button class="btn bs" id="team-share-prompt" style="font-size:var(--t-sm)">Share a prompt</button></div>':'')+
      '<div id="team-shared"><div style="color:var(--mu);font-size:var(--t-sm);padding:6px 0">Loading\u2026</div></div>'+
    '</div>'+
    (canManage?'<div class="ss2"><h3>'+escH(T('Usage this month'))+'</h3>'+
      '<p style="font-size:var(--t-sm);color:var(--mu);line-height:1.6;margin:0 0 10px">'+escH(T('Totals only, never what anybody asked. Counted from what the team pays for, by calendar month (UTC).'))+'</p>'+
      '<div id="team-usage"><div style="color:var(--mu);font-size:var(--t-sm);padding:8px 0">'+escH(T('Loading\u2026'))+'</div></div></div>':'')+
    _teamEnginesHTML(team, canManage)+
    _teamSsoHTML(isOwner)+
    '<div class="ss2"><h3>Assigned work</h3>'+
      (canWork?'<div class="sf" style="max-width:720px;margin-bottom:14px"><div style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap">'+
        '<div style="flex:1;min-width:180px"><label class="lbl" for="tt-title">Task</label><input type="text" id="tt-title" placeholder="e.g. Draft the launch email" autocomplete="off"></div>'+
        '<div><label class="lbl" for="tt-assignee">Assign to</label><select id="tt-assignee" class="sel"><option value="">Unassigned</option>'+(team.members||[]).filter(m=>m.role!=='viewer').map(m=>'<option value="'+escH(m.email)+'">'+escH(m.email)+'</option>').join('')+'</select></div>'+
        '<div><label class="lbl" for="tt-priority">Task priority</label><select id="tt-priority" class="sel">'+['normal','high','low'].map(k=>'<option value="'+k+'">'+escH(T(_TASK_PRIO[k]))+'</option>').join('')+'</select></div>'+
        '<button class="btn bp" id="tt-add" style="font-size:var(--t-sm)">Assign</button>'+
      '</div></div>':'')+
      '<div id="tt-board"><div style="color:var(--mu);font-size:var(--t-sm);padding:8px 0">Loading\u2026</div></div>'+
    '</div>'+
    (isOwner?'':'<div class="ss2"><h3>Leave this team</h3>'+
      '<p style="font-size:var(--t-sm);color:var(--mu);line-height:1.6;margin:0 0 10px">'+
      'You go back to your own plan and your own allowance, and no longer see what the team shares. What you shared stays with the team.</p>'+
      '<button class="btn bs" id="team-leave" style="font-size:var(--t-sm);color:var(--red-txt);border-color:var(--red-txt)">Leave team</button></div>')+
    (canManage?'<div class="ss2"><h3>Activity log</h3><div id="team-audit"><div style="color:var(--mu);font-size:var(--t-sm);padding:8px 0">Loading\u2026</div></div></div>':'')+
  '</div></div>';
  _teamCard(team, role);
  if(canManage){ _teamUsageLoad(); _teamJoinLinkLoad(isOwner); }
  on($('team-leave'),'click',async()=>{
    if(!await _askDestructive(T('Leave {0}?').replace('{0}',()=>team.name),
        T('You go back to your own plan and your own allowance, and no longer see what the team shares. What you shared stays with the team.'),
        T('Leave team'))) return;
    const btn=$('team-leave'); if(btn) btn.disabled=true;
    try{ await AMVTeam.leave(); toast(T('You have left the team.'),'info'); renderTeamView(); syncEntitlement(); }
    catch(e){ if(btn) btn.disabled=false; toast(e.message||T('That did not work. Try again.'),'error',6000); }
  });
  /* Who is here now: a dot on their own row, and the words for whoever cannot see it. */
  const drawPresence=(present)=>{
    _teamHere=new Set((present||[]).filter(p=>p.active).map(p=>p.email).concat(myEmail));
    document.querySelectorAll('#team-card [data-who]').forEach(_teamDot);
  };
  drawPresence(null);
  if(AMVTeam.enabled()) AMVTeam.startPresence(drawPresence);

  // ── Shared library ──
  const drawShared=(shared)=>{
    const el=$('team-shared'); if(!el) return;
    if(!shared||!shared.length){ el.innerHTML='<div style="color:var(--mu);font-size:var(--t-sm);padding:6px 0">Nothing shared yet. Share a project or prompt so your whole team can use it.</div>'; return; }
    const _tsvg=(p)=>'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+p+'</svg>';
    const kindIc={project:_tsvg('<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9L9.6 3.9A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z"/>'),prompt:_tsvg('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>')};
    el.innerHTML='<div class="team-shared-list">'+shared.map(s=>'<div class="team-shared-row"><span class="tsr-ic">'+(kindIc[s.kind]||_tsvg('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>'))+'</span>'+
      '<div class="tsr-main"><b>'+escH(s.title)+'</b><span>'+escH(T(s.kind==='prompt'?'Prompt from {0}':'Project from {0}').replace('{0}',()=>s.byName||(s.by||'').split('@')[0]))+'</span></div>'+
      '<button class="btn bs tsr-use" data-tsr-use="'+s.id+'" style="font-size:var(--t-xs)">'+escH(T('Use'))+'</button>'+
      (canManage||s.by===myEmail?'<button class="team-x" data-tsr-del="'+s.id+'" aria-label="'+escH(T('Remove')+': '+s.title)+'">\u00d7</button>':'')+'</div>').join('')+'</div>';
    el.querySelectorAll('[data-tsr-use]').forEach(b=>on(b,'click',()=>{
      const s=shared.find(x=>x.id===b.dataset.tsrUse); if(!s) return;
      /* A COPY IS A COPY ALL THE WAY DOWN (Main Chat eval CHAT-E23). The copy
         took the template's own nested lists (Object.assign is one level
         deep), so a file added to one copy appeared in the other until the
         next reload; and its id was the millisecond, which two quick uses can
         share. Each use is now a deep copy with an id of its own. */
      if(s.kind==='prompt' && s.item){ S.prompts=S.prompts||[]; S.prompts.unshift({id:'p'+Date.now().toString(36)+_rid(6),title:s.item.title||s.title,cat:'Shared',text:s.item.body||s.item.text||'',custom:true,ts:Date.now()}); store('amv_pl',S.prompts); toast('Added to your prompts','success'); }
      else if(s.kind==='project' && s.item){ _saveWorkspaces([Object.assign(JSON.parse(JSON.stringify(s.item)),{id:'w'+Date.now().toString(36)+_rid(6)})].concat(S.workspaces||[])); toast(T('A copy is in your projects. What you change in it is yours alone.'),'success',5000); }
    }));
    el.querySelectorAll('[data-tsr-del]').forEach(b=>on(b,'click',async()=>{
      try{ const ns=await AMVTeam.unshare(b.dataset.tsrDel); drawShared(ns); toast(T('Removed.'),'info'); }catch(e){ toast(e.message||T('That did not work. Try again.'),'error'); }
    }));
  };
  // A rejected fetch here used to leave the panel blank with no explanation.
  if(AMVTeam.enabled()){
    AMVTeam.shared().then(drawShared).catch(e=>{
      /* A toast fades and leaves the panel saying the team has shared nothing,
         which is the same false statement with a delay on it. The panel keeps
         the message. */
      const el=$('team-shared');
      if(el) el.innerHTML='<div style="color:var(--mu);font-size:var(--t-sm);padding:8px 0;line-height:1.6">'+
        escH(T((e&&e.message)||'What the team shared could not be loaded.'))+
        ' '+escH(T('Nothing has changed.'))+' <button class="tt-mini" id="tsr-retry">'+escH(T('Try again'))+'</button></div>';
      on($('tsr-retry'),'click',()=>{ AMVTeam.shared().then(drawShared).catch(()=>{}); });
      try{ _logErr('team.shared', e); }catch(_){}
    });
  } else { drawShared([]); }
  const _sharePicker=(kind)=>{
    const items = kind==='prompt' ? (S.prompts||[]) : (S.workspaces||[]);
    if(!items.length){ toast(T(kind==='prompt'?'You have no prompts to share yet.':'You have no projects to share yet.'),'info'); return; }
    const r=$('ovr'); if(!r) return;
    r.innerHTML='<div class="ov" id="shp-bg"><div class="ob" style="max-width:440px"><button class="oc" data-dact="closeOvr">\u00d7</button>'+
      '<h2 style="margin-bottom:4px">'+escH(T(kind==='project'?'Share a copy of a project':'Share a prompt'))+'</h2><p class="ob-sub" style="margin-bottom:14px">'+escH(kind==='project'?T('Each teammate who uses it gets their own copy, and their changes stay theirs. To edit one project together, open it and choose “Share with my team for editing”.'):T('Each teammate who uses it gets their own copy.'))+'</p>'+
      '<div class="shp-list">'+items.map((it,i)=>'<button class="shp-item" data-shp="'+i+'">'+escH(it.title||it.name||T('Untitled'))+'</button>').join('')+'</div></div></div>';
    onBackdrop($('shp-bg'),closeOvr);
    r.querySelectorAll('[data-shp]').forEach(b=>on(b,'click',async()=>{
      const it=items[+b.dataset.shp]; closeOvr();
      try{ const ns=await AMVTeam.share(kind, it); drawShared(ns); toast(T('Shared with your team.'),'success'); }
      catch(e){ toast(e.message||T('That did not work. Try again.'),'error'); }
    }));
  };
  on($('team-share-project'),'click',()=>_sharePicker('project'));
  on($('team-share-prompt'),'click',()=>_sharePicker('prompt'));

  // load + wire the assigned-work board
  _loadTeamTasks(team, role, myEmail);
}
const _TASK_LABEL={todo:'To do',in_progress:'In progress',done:'Done'};
const _TASK_PRIO={high:'High priority',normal:'Normal priority',low:'Low priority'};
const _PRIO_C={high:'var(--red,#e06464)',normal:'var(--mu,#9a9085)',low:'var(--dim,#5f574d)'};
async function _loadTeamTasks(team, role, myEmail){
  const canManage = role==='owner'||role==='admin';
  const board=$('tt-board'); if(!board) return;
  let data;
  try{ data=await AMVTeam.tasks(); }
  catch(e){
    /* An empty board is a statement about the team's work. If it could not be
       read, the board says that instead of claiming there is nothing on it. */
    board.innerHTML='<div class="tt-failed" style="color:var(--mu);font-size:var(--t-sm);padding:8px 0;line-height:1.6">'+
      escH(T((e&&e.message)||'The team’s tasks could not be loaded.'))+
      ' '+escH(T('Nothing has changed.'))+' <button class="tt-mini" id="tt-retry">'+escH(T('Try again'))+'</button></div>';
    on($('tt-retry'),'click',()=>_loadTeamTasks(team, role, myEmail));
    return;
  }
  const tasks=data.tasks||[];
  /* On and back are the way the page is read. */
  const [prev,next]=document.documentElement.dir==='rtl'?['\u2192','\u2190']:['\u2190','\u2192'];
  const render=()=>{
    const el=$('tt-board'); if(!el) return;
    if(!tasks.length){ el.innerHTML='<div style="color:var(--mu);font-size:var(--t-sm);padding:8px 0">'+escH(T(role==='viewer'?'Nothing yet.':'No tasks yet - assign the first one above.'))+'</div>'; return; }
    const cols=['todo','in_progress','done'];
    el.innerHTML='<div class="tt-cols">'+cols.map(st=>{
      const items=tasks.filter(t=>t.status===st);
      return '<div class="tt-col"><div class="tt-col-h">'+escH(T(_TASK_LABEL[st]))+' <span class="tt-count">'+items.length+'</span></div>'+
        (items.length?items.map(t=>{
          const theirs=role!=='viewer'&&t.createdBy===myEmail, canMove=canManage||theirs||(role!=='viewer'&&t.assignee===myEmail), back=st==='done'?'in_progress':'todo';
          return '<div class="tt-card">'+
            '<div class="tt-card-t">'+escH(t.title)+'</div>'+
            (t.notes?'<div class="tt-card-n">'+escH(t.notes)+'</div>':'')+
            '<div class="tt-card-m"><span class="tt-prio" style="color:'+(_PRIO_C[t.priority]||_PRIO_C.normal)+'">\u25cf '+escH(T(_TASK_PRIO[t.priority]||_TASK_PRIO.normal))+'</span>'+
              '<span class="tt-asg">'+escH(t.assignee?t.assignee.split('@')[0]:T('Unassigned'))+'</span></div>'+
            (canMove?'<div class="tt-card-a">'+
              (st!=='todo'?'<button class="tt-mini" data-tt-move="'+t.id+'" data-tt-to="'+back+'" aria-label="'+escH(T('Move back to: {0}').replace('{0}',()=>T(_TASK_LABEL[back])))+'">'+prev+'</button>':'')+
              (st!=='done'?'<button class="tt-mini" data-tt-move="'+t.id+'" data-tt-to="'+(st==='todo'?'in_progress':'done')+'">'+escH(T(st==='todo'?'Start':'Done'))+' '+next+'</button>':'')+
              ((canManage||theirs)?'<button class="tt-mini tt-del" data-tt-del="'+t.id+'" aria-label="'+escH(T('Delete')+': '+t.title)+'">\u00d7</button>':'')+
            '</div>':'')+
          '</div>';
        }).join(''):'<div class="tt-empty">-</div>')+
      '</div>';
    }).join('')+'</div>';
    el.querySelectorAll('[data-tt-move]').forEach(b=>on(b,'click',async()=>{
      try{ const nt=await AMVTeam.taskUpdate(b.dataset.ttMove,{status:b.dataset.ttTo}); tasks.length=0; tasks.push(...nt); render(); }
      catch(e){ toast(e.message||T('That did not work. Try again.'),'error'); }
    }));
    el.querySelectorAll('[data-tt-del]').forEach(b=>on(b,'click',async()=>{
      if(!await showConfirmAsync(T('Delete this task?')+'\n\n'+T('It is removed for everybody on the team and cannot be brought back.'))) return;
      try{ const nt=await AMVTeam.taskUpdate(b.dataset.ttDel,{del:true}); tasks.length=0; tasks.push(...nt); render(); }
      catch(e){ toast(e.message||T('That did not work. Try again.'),'error'); }
    }));
  };
  render();

  on($('tt-add'),'click',async()=>{
    const title=$('tt-title')?.value.trim(), asg=$('tt-assignee')?.value||'', prio=$('tt-priority')?.value||'normal';
    if(!title){ toast(T('Write what the task is.'),'error'); return; }
    const btn=$('tt-add'); if(btn){btn.disabled=true;btn.textContent=T('Saving\u2026');}
    try{
      const nt=await AMVTeam.taskCreate(title,asg,'',prio);
      tasks.length=0; tasks.push(...nt);
      if($('tt-title')) $('tt-title').value='';
      render();
      toast(asg?T('Assigned to {0}.').replace('{0}',()=>asg.split('@')[0]):T('Task added.'),'success');
    }catch(e){ toast(e.message||T('That did not work. Try again.'),'error'); }
    if(btn){btn.disabled=false;btn.textContent=T('Assign');}
  });
  _teamEnginesWire(vc, team);
  _teamSsoLoad(vc, team).catch(()=>{});
  _teamProjLoad().then(ok=>{ const el=$('team-projects'); if(!el) return; if(ok) window._tpTeamList(el); else el.innerHTML='<div style="color:var(--mu);font-size:var(--t-sm)">'+escH(T('Shared projects could not be loaded. Check your connection and open this page again.'))+'</div>'; });
  // load the audit log (managers only)
  if(role==='owner'||role==='admin'){
    AMVTeam.audit().then(log=>{
      const el=$('team-audit'); if(!el) return;
      _teamLogDraw(el, log);
    }).catch(err=>{
      /* This is the record an owner checks after something unexpected happened
         to the team. "No activity yet" for a log that could not be read is the
         one answer it must never give. */
      const el=$('team-audit'); if(!el) return;
      el.innerHTML='<div style="color:var(--mu);font-size:var(--t-sm);padding:8px 0;line-height:1.6">'+
        escH(T((err&&err.message)||'The activity log could not be loaded.'))+
        ' '+escH(T('That does not mean nothing happened.'))+' <button class="tt-mini" id="tal-retry">'+escH(T('Try again'))+'</button></div>';
      on($('tal-retry'),'click',()=>_renderTeamManage(vc, team));
    }).finally(()=>_teamAuditExportWire());
  }
}
/* Download the team's whole activity for a period (Oct 31 audit, item 107),
   as NDJSON - one event per line, the shape a security team's own system
   reads. The same route answers an owner's or admin's API key, so it can be
   pulled on a schedule; the hint says how. */
function _teamAuditExportWire(){
  const el=$('team-audit'); if(!el||$('tal-export')) return;
  const day=(t)=>new Date(t).toISOString().slice(0,10);
  const box=document.createElement('div');
  box.className='team-log-export';
  box.innerHTML='<label>'+escH(T('From'))+' <input type="date" id="tal-from" value="'+day(Date.now()-29*864e5)+'"></label> '+
    '<label>'+escH(T('To'))+' <input type="date" id="tal-to" value="'+day(Date.now())+'"></label> '+
    '<button class="tt-mini" id="tal-export">'+escH(T('Download activity (NDJSON)'))+'</button>'+
    '<div class="team-log-hint">'+escH(T('Up to 92 days at a time, kept for 400 days. A security tool can fetch the same file with an owner\u2019s or admin\u2019s API key from /team/audit/export.'))+'</div>';
  el.parentNode.insertBefore(box, el);
  on($('tal-export'),'click',async()=>{
    const btn=$('tal-export'); btn.disabled=true;
    try{
      const from=($('tal-from')||{}).value||'', to=($('tal-to')||{}).value||'';
      const r=await AMV_API._fetch('/team/audit/export',{method:'POST',body:JSON.stringify({from,to})});
      if(!r.ok){ const d=await r.json().catch(()=>null); throw new Error((d&&d.error)||T('The activity could not be exported.')); }
      const blob=await r.blob();
      const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='amv-team-activity-'+from+'-to-'+to+'.ndjson'; a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),1000);
      const n=Number(r.headers.get('X-AMV-Events')||0);
      toast(n?T('Downloaded {n} events.').replace('{n}',n):T('No activity in that period.'),'success');
    }catch(e){ toast((e&&e.message)||T('The activity could not be exported.'),'error'); }
    btn.disabled=false;
  });
}
/* ── WHICH ENGINES THE TEAM USES ──────────────────────────────────────────
   Pulse and Core are always on: background jobs, chat summaries and the
   automatic router fall back to them, so turning them off would break the
   account rather than limit it. Everything else is the team's choice. */
const _TEAM_BASE_ENGINES=['amv-pulse','amv-core'];
function _teamChoosable(){
  return MODEL_ORDER.filter(k=>k!=='auto' && MODELS[k] && _TEAM_BASE_ENGINES.indexOf(MODELS[k].model)<0);
}
function _teamEngineNames(list){
  if(!list || list==='all') return T('every engine on the plan');
  const ids=String(list).split(',');
  return ids.map(id=>{ const k=MODEL_ORDER.find(x=>MODELS[x]&&MODELS[x].model===id); return k?MODELS[k].label:id; }).join(', ');
}
function _teamEnginesWire(vc, team){
  const list=$('team-eng-list'), save=$('team-eng-save'); if(!save) return;
  const ret=$('team-ret');
  if(ret) on(ret,'change',async()=>{
    ret.disabled=true; const before=(team.policy&&team.policy.retentionDays)||0;
    try{ const v=await AMVTeam.setRetention(+ret.value||null); team.policy=Object.assign({}, team.policy||{}, { retentionDays: v });
      toast(v?T('Saved. Conversations older than {n} days are deleted for every member.').replace('{n}',v):T('Saved. Members\u2019 conversations are kept until they delete them.'),'success',4000); }
    catch(e){ ret.value=String(before||0); toast((e&&e.message)||T('Could not save how long the team keeps conversations.'),'error',5000); }
    ret.disabled=false;
  });
  const dlp=$('team-dlp');
  if(dlp) on(dlp,'change',async()=>{
    dlp.disabled=true;
    try{ const v=await AMVTeam.setDlp(dlp.checked); team.policy=Object.assign({}, team.policy||{}, { dlp: v }); toast(v?T('Saved. Passwords, keys and card numbers are not sent to AMV.'):T('Saved. The rule about private data is off.'),'success',4000); }
    catch(e){ dlp.checked=!dlp.checked; toast((e&&e.message)||T('That did not work. Try again.'),'error',5000); }
    dlp.disabled=false;
  });
  document.querySelectorAll('input[name="team-eng-mode"]').forEach(r=>on(r,'change',()=>{
    if(list) list.hidden = (document.querySelector('input[name="team-eng-mode"]:checked')||{}).value!=='some';
  }));
  on(save,'click',async()=>{
    const mode=(document.querySelector('input[name="team-eng-mode"]:checked')||{}).value;
    const engines = mode==='some'
      ? [...document.querySelectorAll('[data-team-eng]')].filter(x=>x.checked).map(x=>x.dataset.teamEng)
      : null;
    const say=$('team-eng-say');
    save.disabled=true; save.textContent=T('Saving\u2026');
    try{
      const now=await AMVTeam.setPolicy(engines);
      team.policy=Object.assign({}, team.policy||{}, { engines: now ? now.filter(id=>_TEAM_BASE_ENGINES.indexOf(id)<0) : null });
      /* This person's own picker follows at once, without waiting for the
         next entitlement read. */
      _teamEngines = now;
      toast(now?T('Saved. Your team now uses {0}.').replace('{0}',()=>_teamEngineNames(now.join(','))):T('Saved. Your team can use every engine on its plan.'),'success',5000);
      _renderTeamManage(vc, team);
    }catch(e){
      if(say) say.textContent=(e&&e.message)||T('That did not work. Try again.');
      save.disabled=false; save.textContent=T('Save');
    }
  });
}

/* ── COMPANY SIGN-IN, FOR THE OWNER ───────────────────────────────────────
   Read from the server when the team page opens rather than guessed from the
   team record, because the proof and the record to add are the server's. The
   three states are the three things the owner has to do: say which provider,
   prove the domain, then decide whether to require it. */
function _teamSsoHTML(isOwner){
  if(!isOwner) return '';
  return '<div class="ss2 team-sso" id="team-sso"><h3>Company sign-in</h3>'+
    '<p class="vsub">Let your people sign in to AMV with your company’s own system - Okta, Microsoft Entra, '+
      'Google Workspace or anything else that speaks OpenID Connect. They join this team the first time they sign in, as long as a seat is left.</p>'+
    '<div id="team-sso-body">'+_waitRows(3)+'</div></div>';
}
/* The rest of the panel lives in team-sso.js, fetched the first time an owner
   opens the team page: only owners ever see it, so nobody else downloads it. */
let _teamSsoP = null;
function _teamSsoLoad(vc, team){
  if(!$('team-sso-body')) return Promise.resolve(false);
  if(!_teamSsoP) _teamSsoP = new Promise(res => {
    const s = document.createElement('script');
    s.src = 'team-sso.js';
    s.onload = () => res(typeof window._teamSsoStart === 'function');
    s.onerror = () => { _teamSsoP = null; s.remove(); res(false); };
    document.head.appendChild(s);
  });
  return _teamSsoP.then(ok => {
    if(ok) return window._teamSsoStart(vc, team);
    const b = $('team-sso-body');
    if(b) b.innerHTML = '<p class="team-sso-say">'+escH(T('Company sign-in could not be loaded. Check your connection and open this page again.'))+'</p>';
    return false;
  });
}
/* ── WHAT EVERYBODY DID, IN WORDS ─────────────────────────────────────────
   One sentence for each thing the server writes down (_teamAudit). The older
   list named fifteen of them and showed the rest as they are stored -
   "invite_withdrawn" - and a line holding a number stopped the whole list from
   being drawn (found Dec 22, by adding seats). {who} is who it was done to. */
const _TEAM_DID = {
  team_created: 'Created the team.', member_invited: 'Invited {who}.', invite_withdrawn: 'Took back the invitation to {who}.', invite_declined: 'Declined the invitation.',
  member_joined: 'Joined the team.', member_joined_by_link: 'Joined with the link.', member_removed: 'Removed {who}.', member_left: 'Left the team.', role_changed: 'Changed the role of {who} to {to}.', no_seat: 'Could not join. Every seat was taken.',
  seats_raised: 'Added seats: from {from} to {to}.', seats_lowered: 'Chose {to} seats from the next renewal. There are {from} until then.', seats_kept: 'Kept all {to} seats.',
  engines_changed: 'Changed which engines the team uses: {engines}.', session_length_changed: 'Changed how long people stay signed in.', retention_changed: 'Changed how long conversations are kept.', data_rule_changed: 'Changed the rule about private data.', agent_rules_changed: 'Changed the rules for members’ computers.',
  item_shared: 'Shared “{title}”.', project_shared: 'Shared the project “{title}” for editing.', project_edited: 'Edited the project “{title}”.', project_removed: 'Stopped sharing the project “{title}”.',
  task_created: 'Added the task “{title}”.', task_deleted: 'Deleted the task “{title}”.', task_reassigned: 'Gave the task “{title}” to {who}.', task_status: 'Moved the task “{title}” to: {to}.', audit_exported: 'Downloaded the activity log.',
  join_domain_set: 'Chose {domain} for the join link.', join_domain_verified: 'Proved that the team owns {domain}.', join_domain_removed: 'Removed {domain} from the join link.', join_link_created: 'Made a new join link.', join_link_revoked: 'Turned off the join link.',
  sso_set: 'Set up company sign-in for {domain}.', sso_verified: 'Proved that the team owns {domain}.', sso_required: 'Made company sign-in required for {domain}.', sso_optional: 'Made company sign-in optional for {domain}.', sso_removed: 'Turned off company sign-in.',
  scim_token_created: 'Made a token for directory sync.', scim_off: 'Turned off directory sync.', scim_user_added: 'Added {who}.', scim_user_removed: 'Removed {who}.', scim_role_changed: 'Changed the role of {who} to {to}.',
  scim_group_created: 'Added the group “{title}”.', scim_group_deleted: 'Deleted the group “{title}”.', scim_group_changed: 'Changed the group “{title}”.',
};
const _teamWhen = (t) => { const c = _lang(), o = { dateStyle: 'medium', timeStyle: 'short' }; try{ return new Date(+t).toLocaleString(c && c !== 'auto' ? c : undefined, o); }catch(e){ return new Date(+t).toLocaleString(_loc()); } };
const _teamDid = (e) => {
  const to = { owner: 'Owner', admin: 'Admin', member: 'Member', viewer: 'Viewer', todo: 'To do', in_progress: 'In progress', done: 'Done' }[e.to];
  const nobody = e.action === 'task_reassigned' && !/@/.test(e.target || ''), say = nobody ? 'Took the task “{title}” back. It is nobody’s now.' : _TEAM_DID[e.action];
  if(!say) return String(e.action || '').replace(/_/g, ' ');
  const v = { who: e.target || e.invitee || '', from: e.from, to: to ? T(to) : e.to, title: e.title, domain: e.domain, engines: e.action === 'engines_changed' ? _teamEngineNames(e.engines) : '' };
  return T(say).replace(/\{(\w+)\}/g, (_, k) => v[k] === undefined || v[k] === null ? '' : String(v[k]));
};
function _teamLogDraw(el, log){
  const mk = (cls, text) => { const n = document.createElement('span'); n.className = cls; n.textContent = text; return n; };
  if(!log.length){ const p = document.createElement('p'); p.className = 'tseat-note'; p.textContent = T('Nothing yet.'); return el.replaceChildren(p); }
  const box = document.createElement('div'); box.className = 'team-log';
  box.append(...log.slice(0, 30).map(e => { const r = document.createElement('div'); r.className = 'team-log-row'; r.append(mk('team-log-who', e.actor === 'scim' ? T('Company directory') : e.actor || ''), ' ', mk('team-log-what', _teamDid(e)), ' ', mk('team-log-when', _teamWhen(e.t))); return r; }));
  el.replaceChildren(box);
}
/* ── WHO USED HOW MUCH (owners and admins) ──────────────────────────────
   One row per member, heaviest first: this month's tokens against the
   heaviest member's, messages, the surfaces it went to, and last month's
   figure to compare. A member whose count could not be read says so, and a
   list that could not be read at all is never shown as nobody using it. */
function _teamUsageLoad(){
  const el = $('team-usage'); if(!el) return;
  const n = v => (+v || 0).toLocaleString(_loc());
  AMVTeam.usage().then(d => {
    const host = $('team-usage'); if(!host) return;
    if(!(d.total > 0) && !d.unread){ host.innerHTML = '<div style="color:var(--mu);font-size:var(--t-sm);padding:8px 0">'+escH(T('Nobody on the team has used anything yet this month.'))+'</div>'; return; }
    const top = Math.max(1, ...d.members.map(m => m.tokens));
    host.innerHTML = '<div class="srv-lbl" style="margin-bottom:8px"><span>'+escH(T('Team total'))+'</span><span>'+escH(T('{0} tokens').replace('{0}', n(d.total)))+'</span></div>'+
      d.members.map(m => {
        const sum = Object.values(m.surfaces || {}).reduce((a, b) => a + (+b || 0), 0) || 1;
        const where = Object.entries(m.surfaces || {}).filter(e => e[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 3)
          .map(([k, v]) => T(_USAGE_SURFACE_LABEL[k] || 'Other') + ' ' + Math.round(v / sum * 100) + '%').join(' \u00b7 ');
        return '<div class="tu-row" style="padding:8px 0;border-top:1px solid var(--bd)">'+
          '<div class="srv-lbl"><span>'+escH(m.email)+'</span>'+
          '<span>'+escH(!m.read ? T('Could not be read') : m.messages === 1 ? T('{0} tokens \u00b7 1 message').replace('{0}', n(m.tokens))
            : T('{0} tokens \u00b7 {1} messages').replace('{0}', n(m.tokens)).replace('{1}', n(m.messages)))+'</span></div>'+
          '<div class="life-bar" style="display:block;margin:6px 0"><span style="width:'+Math.round(m.tokens / top * 100)+'%"></span></div>'+
          '<div class="srv-when">'+escH([where, m.lastMonth > 0 ? T('Last month: {0} tokens').replace('{0}', n(m.lastMonth)) : ''].filter(Boolean).join(' \u2014 '))+'</div>'+
        '</div>';
      }).join('')+
      (d.unread ? '<div class="srv-why">'+escH(T('Some members\u2019 usage could not be read, so the total is lower than it should be.'))+'</div>' : '');
  }).catch(err => {
    const host = $('team-usage'); if(!host) return;
    host.innerHTML = '<div style="color:var(--mu);font-size:var(--t-sm);padding:8px 0;line-height:1.6">'+
      escH(T((err && err.message) || 'Team usage could not be loaded.'))+' '+escH(T('This is not a record of nothing being used.'))+
      ' <button class="tt-mini" id="tu-retry">'+escH(T('Try again'))+'</button></div>';
    on($('tu-retry'), 'click', _teamUsageLoad);
  });
}
try{ window._renderTeamManageNow = _renderTeamManageNow; }catch(e){}
/* THE JOIN LINK, FOR A WHOLE SCHOOL OR COMPANY (owner, Dec 19). Four states,
   one at a time: choose the domain (the owner), prove it with one DNS record,
   make the link, and then copy it once, make a new one, or turn it off. The
   server (33a-team-join-link.js) decides every one of them; this draws what
   it says. The link itself is shown only when it is made - the server keeps
   only its hash - so a link copied once is copied from here, once. */
let _tjlFresh = '';
async function _teamJoinLinkCall(body){
  const r = await AMV_API._fetch('/team/joinlink', { method: 'POST', body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if(!r.ok || d.error){ const e = new Error(_refusalText(d) || T('That did not work. Try again.')); e.code = d.code; throw e; }
  return d;
}
/* Its styles travel with it, as workspace.js's do: the Team screen is the
   only place they are used, and the page itself is at its size limit. */
function _tjlCss(){
  if(document.getElementById('tjl-css')) return;
  const st = document.createElement('style'); st.id = 'tjl-css';
  st.textContent = `.tjl-say{ font-size:var(--t-sm); color:var(--mu); line-height:1.6; margin:0 0 var(--sp-3); max-width:62ch; }
.tjl-row{ display:grid; gap:var(--sp-2); max-width:480px; }
.tjl-rec{ background:var(--s2); border:1px solid var(--bd); border-radius:var(--r-md); padding:var(--sp-3); display:grid; gap:var(--sp-2); max-width:560px; }
.tjl-rec-l{ display:flex; gap:var(--sp-3); align-items:baseline; flex-wrap:wrap; min-width:0; }
.tjl-rec-k{ color:var(--mu); font-size:var(--t-xs); min-width:52px; }
.tjl-rec-l code{ font-family:var(--mn); font-size:var(--t-sm); color:var(--tx); word-break:break-all; }
.tjl-acts{ display:flex; gap:var(--sp-2); flex-wrap:wrap; margin-top:var(--sp-3); }
.tjl-url{ display:block; font-family:var(--mn); font-size:var(--t-sm); word-break:break-all; margin:var(--sp-2) 0; }
.tjl-msg{ font-size:var(--t-sm); color:var(--tx); margin:var(--sp-2) 0 0; }`;
  document.head.appendChild(st);
}
function _teamJoinLinkDraw(j, isOwner, msg){
  const host = $('tjl-body'); if(!host) return;
  _tjlCss();
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if(cls) n.className = cls; if(text != null) n.textContent = String(text); return n; };
  const btn = (label, cls, fn) => { const b = mk('button', 'btn ' + (cls || 'bs'), label); b.type = 'button'; b.addEventListener('click', async () => {
    b.disabled = true; try{ await fn(); }catch(e){ b.disabled = false; _teamJoinLinkDraw(j, isOwner, (e && e.message) || ''); } }); return b; };
  const act = async (body) => { const d = await _teamJoinLinkCall(body); if(d.link) _tjlFresh = location.origin + location.pathname + d.link; _teamJoinLinkDraw(d.join, isOwner, d.message || ''); };
  const kids = [mk('p', 'tjl-say', T('One link for a class or an office: only people with a confirmed address at your domain can join, up to your seats.'))];
  if(!j.domain){
    if(!isOwner){ kids.push(mk('p', 'tjl-say', T('The team\u2019s owner chooses the domain first.'))); }
    else {
      const row = mk('div', 'sf tjl-row'); const lab = mk('label', 'lbl', T('Your domain, like yourschool.edu')); lab.htmlFor = 'tjl-domain';
      const inp = mk('input'); inp.type = 'text'; inp.id = 'tjl-domain'; inp.autocomplete = 'off'; inp.spellcheck = false; inp.placeholder = 'yourschool.edu';
      row.append(lab, inp, btn(T('Save domain'), 'bp', () => act({ action: 'domain', domain: inp.value.trim() })));
      kids.push(row);
    }
  } else if(!j.verified){
    kids.push(mk('p', 'tjl-say', T('Prove you own {0}: add this TXT record in your domain\u2019s DNS, then press Check.').replace('{0}', j.domain)));
    if(j.record){
      const rec = mk('div', 'tjl-rec');
      for(const [k, v] of [[T('Name'), j.record.name], [T('Value'), j.record.value]]){ const line = mk('div', 'tjl-rec-l'); line.append(mk('span', 'tjl-rec-k', k), mk('code', '', v)); rec.appendChild(line); }
      kids.push(rec);
    }
    const row = mk('div', 'tjl-acts');
    if(isOwner){ row.append(btn(T('Check'), 'bp', () => act({ action: 'verify' })), btn(T('Change domain'), 'bs', () => act({ action: 'forget' }))); }
    else row.appendChild(mk('p', 'tjl-say', T('The team\u2019s owner proves the domain.')));
    kids.push(row);
  } else {
    kids.push(mk('p', 'tjl-say', T('Anyone with a confirmed {0} address can join, as long as a seat is left.').replace('{0}', j.domain) + (j.seats && j.seats.left === 0 ? ' ' + T('Every seat is taken.') : '')));
    const row = mk('div', 'tjl-acts');
    if(j.link && j.link.on){
      if(_tjlFresh){
        const box = mk('div', 'team-invite-link'); box.append(mk('p', 'tjl-say', T('This link is shown once. Copy it now and share it with your class or team.')), mk('code', 'tjl-url', _tjlFresh));
        const copy = mk('button', 'btn bs', T('Copy link')); copy.type = 'button'; const url = _tjlFresh;
        copy.addEventListener('click', async () => { try{ await navigator.clipboard.writeText(url); toast(T('Link copied'), 'success'); }catch(e){ toast(T('Copy was blocked by your browser - select the link above and copy it.'), 'info', 6000); } });
        box.appendChild(copy); kids.push(box);
      } else kids.push(mk('p', 'tjl-say', T('A link is on. AMV shows it only when it is made: make a new one to copy it again.')));
      row.append(btn(T('Make a new link'), 'bs', () => act({ action: 'create' })), btn(T('Turn off'), 'bs', () => { _tjlFresh = ''; return act({ action: 'revoke' }); }));
    } else row.appendChild(btn(T('Make a link'), 'bp', () => act({ action: 'create' })));
    if(isOwner) row.appendChild(btn(T('Change domain'), 'bs', () => { _tjlFresh = ''; return act({ action: 'forget' }); }));
    kids.push(row);
  }
  if(msg){ const m = mk('p', 'tjl-msg', msg); m.setAttribute('role', 'status'); kids.push(m); }
  host.replaceChildren(...kids);
}
async function _teamJoinLinkLoad(isOwner){
  try{ const d = await _teamJoinLinkCall({ action: 'get' }); _teamJoinLinkDraw(d.join, isOwner, ''); }
  catch(e){ const host = $('tjl-body'); if(host) host.textContent = (e && e.message) || T('That could not be loaded. Check your connection and try again.'); }
}

/* JOINING BY A LINK: asked, never joined on load, like an invitation. Who
   the team is and which domain it admits come from the server; a reason it
   cannot work for this person is said in the same window, with nothing to
   press but OK. */
/* From the address or kept through sign-in: a signed-out visitor is asked to
   sign in or create an account first, and the link waits for them. */
window._teamJoinLinkGo = function(){
  let t = '';
  try{ t = new URLSearchParams(location.search).get('join') || loadStr('amv_pending_join') || ''; }catch(e){}
  if(!t) return;
  try{ const u = new URL(location.href); if(u.searchParams.has('join')){ u.searchParams.delete('join'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } }catch(e){}
  if(!AMVTeam.enabled()){
    try{ saveStr('amv_pending_join', t); }catch(e){}
    try{ openAuth('signup', T('Create your account or sign in with your school or work address to join the team.')); }catch(e){}
    return;
  }
  try{ saveStr('amv_pending_join', ''); }catch(e){}
  window._teamJoinLinkAsk(t);
};
window._teamJoinLinkAsk = async function(token){
  const post = async (path) => {
    const r = await AMV_API._fetch(path, { method: 'POST', body: JSON.stringify({ token }) });
    const d = await r.json().catch(() => ({}));
    if(!r.ok || d.error) throw new Error(_refusalText(d) || T('This join link has been turned off or replaced. Ask for the new one.'));
    return d;
  };
  let info;
  try{ info = await post('/team/joinlink/peek'); }
  catch(e){ toast(e.message, 'error', 6000); return; }
  const name = String((info.team && info.team.name) || T('a team'));
  if(info.already){ toast(T('You are already in {0}.').replace('{0}', name), 'info', 5000); return; }
  const ovr = $('ovr'); if(!ovr) return;
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if(cls) n.className = cls; if(text != null) n.textContent = String(text); return n; };
  const ov = mk('div', 'ov'); ov.id = 'tjl-bg';
  const ob = mk('div', 'ob ti-ob'); ob.setAttribute('role', 'dialog'); ob.setAttribute('aria-modal', 'true'); ob.setAttribute('aria-labelledby', 'tjl-t');
  const x = mk('button', 'oc', '\u00d7'); x.type = 'button'; x.setAttribute('aria-label', T('Close'));
  const h = mk('h2', '', T('Join {0}?').replace('{0}', name)); h.id = 'tjl-t';
  const blocked = info.refusal ? T(_refusalText(info.refusal)) : (info.full ? T('Every seat in this team is taken. Ask its owner to add one.') : '');
  const p = mk('p', 'ob-sub', blocked || T('Anyone at {0} can join this team with this link. Teammates see what is shared into the team library - never your chats, what AMV remembers about you, or your connected accounts.').replace('{0}', info.domain));
  const acts = mk('div', 'ghp-acts');
  const close = () => closeOvr();
  x.addEventListener('click', close);
  ov.addEventListener('click', (e) => { if(e.target === e.currentTarget) close(); });
  ob.addEventListener('keydown', (e) => { if(e.key === 'Escape'){ e.preventDefault(); close(); } });
  if(blocked){
    const okb = mk('button', 'btn bp', T('OK')); okb.type = 'button'; okb.id = 'tjl-ok'; okb.addEventListener('click', close); acts.appendChild(okb);
  } else {
    const no = mk('button', 'btn bs', T('Not now')); no.type = 'button'; no.id = 'tjl-no'; no.addEventListener('click', close);
    const yes = mk('button', 'btn bp', T('Join')); yes.type = 'button'; yes.id = 'tjl-yes';
    yes.addEventListener('click', async () => {
      yes.disabled = no.disabled = true;
      try{
        const t0 = Date.now();
        const joined = await post('/team/joinlink/use');
        /* The page's own idea of the team, as an invitation's join sets it. */
        if(joined.team) AMVTeam._cache = joined.team;
        try{ if(typeof syncEntitlement === 'function') await syncEntitlement(); }catch(e){}
        const v = S._entVerified, planNow = v && v.at >= t0 && v.plan && v.plan !== 'free' && PLANS[v.plan] ? _planName(v.plan) : '';
        h.textContent = T('Welcome to {0}').replace('{0}', name);
        p.textContent = planNow ? T('Congratulations - you are in. Your account is now on {0}, through the team.').replace('{0}', planNow) + _planTwiceSay()
                                : T('Congratulations - you are in. Your plan shows here as soon as AMV confirms it.');
        const go = mk('button', 'btn bp', T('Go to AMV')); go.type = 'button'; go.id = 'tjl-go';
        go.addEventListener('click', () => { closeOvr(); try{ setTab('chat'); }catch(e){} });
        acts.replaceChildren(go); setTimeout(() => go.focus(), 0);
      }catch(e){ yes.disabled = no.disabled = false; p.textContent = e.message; }
    });
    acts.append(no, yes);
  }
  ob.append(x, h, p, acts); ov.appendChild(ob);
  ovr.replaceChildren(ov); ovr.classList.add('on');
  setTimeout(() => (acts.querySelector('.bp') || x).focus(), 0);
};


/* ACCEPT OR DECLINE AN INVITATION (owner, Dec 11). An invite link used to
   join the moment the page opened. Now it asks: which team, as what, and
   what teammates will and will not see - then Accept joins, Decline removes
   the invitation (the team's activity log records it), and closing the
   question decides nothing, so it is asked again next time. */
/* WHO WAS ASKED, UNDER WHO IS HERE (Build 26 audit A189). An invitation existed
   only as a link somebody had copied: no list, no answer, no way to take it
   back. The people asked now sit in the same roster as the members, each with
   what became of it and the one thing to do about it. Somebody who joined is a
   member, so their own row says when. Built from text, never markup. */
/* ── THE TEAM, ON ONE CARD (owner, Dec 22) ─────────────────────────────────
   "It says the seats you have, the max seats, who's in your team, and then you
   can invite, you can remove ... it should be so clear." The seats were at the
   top, the people far below and the invitations between them, and the first
   box held the new total: a 10 read as ten more seats, and its button held the
   part of a month, so three seats looked like $27.

   In that order now: what there is, who is in it, what can be done. A button is
   there only when it would work. The number in the box is how many are being
   added or removed; the price on the button is the seats' own; what the card is
   charged today has a line of its own. Nothing is worked out here - the server
   says what a number comes to, and how many seats are left
   (33b-who-gets-a-seat.js), and refuses whatever a page that is out of date, or
   was changed, asks for. */
const _seatDay = (t) => { try{ const c = _lang(); return new Date(+t).toLocaleDateString(c && c !== 'auto' ? c : undefined, Object.assign({ day: 'numeric', month: 'short' }, +t - Date.now() > 180 * 86400000 ? { year: 'numeric' } : {})); }catch(e){ return new Date(+t).toDateString(); } };
/* "$20", not "$20.00"; "$27.10" as it is. */
const _seatMoney = (q) => { const whole = q.amount / Math.pow(10, q.exp); return Number.isInteger(whole) ? _quoteText({ amount: whole, currency: q.currency, exp: 0 }) : _quoteText(q); };
function _seatWhyNot(d){
  const no = { too_few: () => T('{0} seats are in use, counting the people you invited, so it cannot be fewer.').replace('{0}', d.taken),
    declined: () => T('Your card was not charged and nothing was changed.') + (d.said ? ' ' + d.said : ''),
    past_due: () => T('The last payment for this plan did not go through. Put that right in Billing first.'),
    not_here: () => T('This plan is not paid by card, so the number of seats cannot be changed here.'),
    needs_service: () => T('Payments are not switched on here yet, so the number of seats cannot be changed.'),
    unknown: () => T('AMV did not hear back, so the seats may or may not have changed. Look again in a minute before you try again.') }[d && d.code];
  return no ? no() : T('The number of seats could not be changed just now. Nothing was charged.');
}
/* The numbers, from a server that says all of them or one that is a few minutes older. */
function _teamSeatsOf(team){
  const n = (team.members || []).length, s = Object.assign({ used: n, invited: 0, limit: Math.max(1, n), over: 0, next: null }, team.seats);
  if(s.max === undefined) s.max = team.plan === 'team' ? TEAM_SEAT_MAX : s.limit;
  if(s.left === undefined) s.left = Math.max(0, s.limit - s.used - s.invited);
  return s;
}
/* What can be done, and what is said when something cannot. */
function _teamCan(s, role, plan){
  const owner = role === 'owner', manage = owner || role === 'admin', bySeat = plan === 'team', change = owner && bySeat && !s.fixed, inUse = s.used + s.invited, say = [];
  const can = { invite: manage && s.left > 0, add: change && s.limit < s.max, less: change && s.limit > Math.max(TEAM_SEAT_MIN, inUse), keep: change && !!s.next,
    plans: owner && !bySeat, billing: owner && bySeat && s.fixed === 'past_due' };
  if(manage && s.over > 0) say.push((s.over === 1 ? T('1 person has no seat, so they are using their own plan.') : T('{0} people have no seat, so they are using their own plan.')).replace('{0}', s.over));
  else if(manage && s.left < 1 && s.next && inUse < s.limit) say.push(T('To invite more people, keep the {0} seats.').replace('{0}', s.limit));
  else if(manage && s.left < 1) say.push(T('Every seat is taken.'), !owner ? T('Ask the owner to add one.') : can.add ? T('Add seats to invite more people.') : !bySeat ? T('Upgrade to invite more people, or remove somebody first.')
    : s.limit >= s.max ? T('A team can have up to {0} seats.').replace('{0}', _num(s.max)) : '');
  if(owner && bySeat && s.fixed) say.push(_seatWhyNot({ code: s.fixed }));
  return { can, say: say.filter(Boolean).join(' ') };
}
let _seatAsk = 0, _teamOpen = null, _teamHere = new Set();
const _teamDot = (r) => { const on = _teamHere.has(r.dataset.who); r.toggleAttribute('data-on', on); r.querySelector('.team-p-on').textContent = on ? ', ' + T('active now') : ''; };
function _teamCard(team, role){
  const card = $('team-card'); if(!card) return;
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if(cls) n.className = cls; if(text != null) n.textContent = String(text); return n; };
  const press = (cls, text, fn) => { const b = mk('button', 'btn ' + cls, text); b.type = 'button'; on(b, 'click', () => fn(b)); return b; };
  const part = (id) => { const n = mk('div'); n.id = id; card.append(n); return n; };
  const facts = part('team-facts'), who = part('team-people'), foot = part('team-do'), pane = part('team-pane');
  const me = (S.user?.email || '').toLowerCase(), owner = role === 'owner', manage = owner || role === 'admin', bySeat = team.plan === 'team';
  const names = { owner: T('Owner'), admin: T('Admin'), member: T('Member'), viewer: T('Viewer') };
  const per = (every, money) => T(every === 'year' ? '{0} a year' : '{0} a month').replace('{0}', () => money);
  let s = _teamSeatsOf(team), how = '', timer = 0, everybody = false;

  /* 1. WHAT THERE IS. `q` is the processor's own answer, when it has come. */
  const drawFacts = (q) => {
    if(!manage) return;
    const list = [['Seats you have', _num(s.limit), bySeat ? '' : T('Included with {0}').replace('{0}', () => (PLANS[team.plan] || {}).name || team.plan)]];
    if(owner){
      list.push(['Max seats', _num(s.max), '']);
      if(bySeat){
        const p = q ? q.each : _planQuote('team', s.cycle === 'year' ? 'year' : 'month'), each = p ? _seatMoney(p) : s.cycle === 'year' ? '' : _seatCost(1);
        const all = q ? _seatMoney(q.total) : p ? _seatMoney(Object.assign({}, p, { amount: p.amount * s.limit })) : s.cycle === 'year' ? '' : _seatCost(s.limit), day = (q && q.ends) || s.renews;
        list.push(['You pay', all ? per(q ? q.every : s.cycle, all) : '\u2026', each ? T('{0} seats at {1} each').replace('{0}', _num(s.limit)).replace('{1}', () => each) : '']);
        if(day) list.push(['Renews on', _seatDay(day), '']);
      }
    }
    const box = mk('div', 'set-facts seat-facts');
    list.forEach(([k, v, more]) => { const f = mk('div', 'set-fact'); f.append(mk('div', 'set-fact-k', T(k)), mk('div', 'set-fact-v', v), mk('div', 'set-fact-s', more)); box.append(f); });
    facts.replaceChildren(mk('h3', '', T(owner && bySeat ? 'Seats and billing' : 'Seats')), box);
  };

  /* 2. WHO IS IN IT, and who was asked. */
  const person = (m) => {
    const row = mk('div', 'vrow team-p'), left = mk('span', 'team-p-who'), right = mk('span', 'team-p-do'), name = mk('span', 'team-p-n', m.email), face = mk('span', 'team-p-av', (m.email[0] || '?').toUpperCase());
    row.dataset.who = m.email; face.setAttribute('aria-hidden', 'true');
    name.append(mk('span', 'sr-only team-p-on'));
    if(m.email === me) name.append(' ', mk('span', 'team-p-you', T('(you)')));
    if(m.seated === false) name.append(' ', mk('span', 'team-p-none', T('no seat')));
    const asked = (team.invites || []).find(x => x.state === 'accepted' && x.email === m.email);
    if(asked) name.append(mk('span', 'team-when', T('Joined on {0}, invited by {1}.').replace('{0}', () => _teamDay(asked.done)).replace('{1}', () => asked.by || T('the team'))));
    if(owner && m.role !== 'owner'){
      const sel = mk('select', 'sel team-role-sel'); sel.dataset.teamSetrole = m.email; sel.setAttribute('aria-label', T('Role for {0}').replace('{0}', () => m.email));
      ['admin', 'member', 'viewer'].forEach(r => { const o = mk('option', '', names[r]); o.value = r; o.selected = r === m.role; sel.append(o); });
      on(sel, 'change', async () => { try{ await AMVTeam.setRole(m.email, sel.value); toast(T('Role updated'), 'success'); }catch(e){ toast(e.message || T('Could not change role'), 'error'); } renderTeamView(); });
      right.append(sel);
    } else right.append(mk('span', 'team-role team-role-' + m.role, names[m.role] || m.role));
    /* Only the owner may remove an admin, and nobody the owner. */
    if(manage && m.role !== 'owner' && (owner || m.role !== 'admin')){
      const b = press('bs team-p-x', T('Remove'), () => remove(m, b)); b.dataset.teamRemove = m.email; b.setAttribute('aria-label', T('Remove') + ': ' + m.email); right.append(b);
    }
    left.append(face, name); row.append(left, right); _teamDot(row); return row;
  };
  const remove = async (m, b) => {
    const paid = owner && bySeat && !s.fixed;
    if(!await showConfirmAsync(T('Remove {0} from the team?').replace('{0}', () => m.email) + '\n\n' + T('They lose access to everything shared with the team. You can invite them again later.')
      + (paid ? ' ' + T('You keep their seat, for somebody else. To pay less, remove the seat too.') : ''))) return;
    b.disabled = true;
    try{ await AMVTeam.remove(m.email); }catch(e){ b.disabled = false; return toast(e.message || T('Could not remove them.'), 'error', 6000); }
    const gone = T('{0} is no longer in the team.').replace('{0}', () => m.email);
    if(paid && s.limit > TEAM_SEAT_MIN) toastAction(gone, T('Remove the seat too'), () => { if(_teamOpen) _teamOpen('less', 1); }, 9000); else toast(gone, 'info', 5000);
    renderTeamView();
  };
  const drawPeople = () => {
    const all = team.members || [], few = !everybody && all.length > 12 ? all.slice(0, 10) : all, h = mk('h3', 'team-in', T('In your team') + ' '), list = mk('div', 'vbreak'), asked = mk('div', 'vbreak');
    h.append(mk('span', 'team-in-n', _num(all.length) + (s.invited ? ' \u00b7 ' + T('Invited') + ' ' + _num(s.invited) : ''))); list.append(...few.map(person)); asked.id = 'team-invites';
    if(few.length < all.length) list.append(press('bs', T('Show all {0} people').replace('{0}', _num(all.length)), () => { everybody = true; drawPeople(); }));
    who.replaceChildren(h, list, asked);
    if(manage) _teamInvitesDraw(team.invites || [], (em, r) => { open('invite'); invite(em, r); }, team.turned, s.left > 0, took);
  };
  /* An answer that says who is asked now, and what that leaves. */
  const took = (d) => { if(Array.isArray(d.invites)) team.invites = d.invites; if(d.turned) team.turned = d.turned; if(d.seats) s = _teamSeatsOf(Object.assign({}, team, { seats: Object.assign({}, team.seats, d.seats) })); drawFacts(); drawPeople(); drawFoot(); };

  /* 3. WHAT CAN BE DONE. */
  const drawFoot = () => {
    const { can, say } = _teamCan(s, role, team.plan), kids = [], acts = mk('div', 'tseat-acts'), first = can.billing ? 'billing' : can.invite ? 'invite' : can.add ? 'add' : 'plans';
    if(s.next){ const p = mk('p', 'tseat-next'), t = mk('span', '', T('Going down to {0} seats on {1}.').replace('{0}', s.next.to).replace('{1}', () => _seatDay(s.next.at))); p.append(t);
      if(can.keep){ const k = press('bs', T('Keep {0} seats').replace('{0}', s.limit), (b) => change(s.limit, b)); k.id = 'tseat-keep'; p.append(k); } kids.push(p); }
    if(say) kids.push(mk('p', 'tseat-why', say));
    acts.id = 'tseat-acts';
    const kind = (k) => 'btn ' + (k === first ? 'bp' : 'bs');
    if(can.billing){ const b = mk('button', kind('billing'), T('Billing')); b.type = 'button'; b.dataset.stab = 'billing'; acts.append(b); }
    [['invite', 'Invite people'], ['add', 'Add seats'], ['less', 'Remove seats']].forEach(([k, label]) => { if(!can[k]) return; const b = press('', T(label), () => open(k, k === 'add' ? s.over : 0)); b.className = kind(k); b.dataset.tseatOpen = k; acts.append(b); });
    if(can.plans){ const b = mk('button', kind('plans'), T('See plans')); b.type = 'button'; b.dataset.stab = 'plans'; acts.append(b); }
    if(acts.firstChild) kids.push(acts);
    if(can.plans) kids.push(mk('p', 'tseat-note', T('Need more than {0} people? On the Team plan each person is {1} a month, up to {2} people.').replace('{0}', _num(s.limit)).replace('{1}', () => _seatCost(1)).replace('{2}', _num(TEAM_SEAT_MAX))));
    foot.hidden = !!how; foot.replaceChildren(...kids);
  };
  /* One thing at a time: what was pressed takes the place of the buttons. */
  const close = () => { const was = how; how = ''; _seatAsk++; clearTimeout(timer); pane.replaceChildren(); drawFoot(); const b = foot.querySelector('[data-tseat-open="' + was + '"]') || foot.querySelector('button'); if(b) b.focus({ preventScroll: true }); };
  const open = (k, n) => { how = k; _seatAsk++; clearTimeout(timer); foot.hidden = true; const box = k === 'invite' ? invitePane() : seatPane(n); on(box, 'keydown', (e) => { if(e.key === 'Escape'){ e.stopPropagation(); close(); } }); pane.replaceChildren(box); box._start(); box.scrollIntoView({ block: 'nearest' }); };
  _teamOpen = (k, n) => { if(!card.isConnected || !_teamCan(s, role, team.plan).can[k]) return; open(k, n); pane.scrollIntoView({ block: 'center' }); };

  /* Inviting somebody. Their seat is held from the moment it is sent. */
  let invite = null;
  const invitePane = () => {
    const box = mk('div', 'tseat-box team-inv-box'), row = mk('div', 'team-inv-row'), mail = mk('div', 'team-inv-mail'), as = mk('div'), el = mk('input'), sel = mk('select', 'sel'), out = mk('div'), lab = (id, text) => { const l = mk('label', 'lbl', T(text)); l.htmlFor = id; return l; };
    el.type = 'email'; el.id = 'team-invite-email'; el.placeholder = 'teammate@company.com'; el.autocomplete = 'off'; sel.id = 'team-invite-role'; out.id = 'team-invite-result'; out.setAttribute('role', 'status');
    ['member', 'admin', 'viewer'].forEach(r => { const o = mk('option', '', names[r]); o.value = r; sel.append(o); });
    mail.append(lab(el.id, 'Email'), el); as.append(lab(sel.id, 'Role'), sel);
    const go = press('bp', T('Invite'), () => invite(el.value.trim(), sel.value)), done = press('bs', T('Cancel'), close); go.id = 'team-invite-btn';
    const note = mk('p', 'tseat-note', T('A seat is kept for them for 7 days, or until they answer.')), acts = mk('div', 'tseat-acts'); acts.append(done);
    row.append(mail, as, go); box.append(row, note, out, acts);
    on(el, 'keydown', (e) => { if(e.key === 'Enter'){ e.preventDefault(); go.click(); } });
    const tell = (text) => out.replaceChildren(mk('p', 'tseat-note tseat-bad', text));
    invite = async (email, r) => {
      if(!email) return tell(T('Enter their email address.'));
      go.disabled = true; go.textContent = T('Inviting\u2026');
      let d, bad; try{ d = await AMVTeam.invite(email, r); }catch(e){ bad = e; }
      if(!box.isConnected) return;
      go.disabled = false; go.textContent = T('Invite');
      if(bad){
        /* The seats went to somebody else since this was drawn: say so, and offer what can be done about it. */
        if(bad.code === 'seat_limit'){ took({ seats: Object.assign({}, bad.seats, { left: 0 }) }); full(); return; }
        const why = { bad_email: T('That is not an email address.'), already_member: T('{0} is already in the team.').replace('{0}', () => email) }[bad.code];
        return tell(why || bad.message || T('The invitation could not be sent.'));
      }
      /* The link reaches the button through a closure, never through a string of code. */
      const link = location.origin + location.pathname + (d.inviteLink || ''), l = mk('div', 'team-invite-link', T('Invite link for {0}:').replace('{0}', () => email)), copy = press('bs', T('Copy link'), async () => {
        try{ await navigator.clipboard.writeText(link); toast(T('Link copied'), 'success'); }catch(_){ toast(T('Copy was blocked by your browser - select the link above and copy it.'), 'info', 6000); } });
      copy.id = 'team-invite-copy'; l.append(mk('br'), mk('code', '', link), copy); out.replaceChildren(l);
      el.value = ''; done.textContent = T('Close'); took(d); if(s.left < 1) full(true);
      out.scrollIntoView({ block: 'nearest' });
    };
    /* That was the last seat, or there was none: the form goes, what can be done stays. */
    const full = (sent) => { const { can, say } = _teamCan(s, role, team.plan); row.hidden = note.hidden = true; if(!sent) out.replaceChildren(); out.append(mk('p', 'tseat-note', say));
      if(can.add) acts.prepend(press('bp', T('Add seats'), () => open('add', s.over))); done.textContent = T('Close'); };
    box._start = () => { if(!matchMedia('(hover:none)').matches) el.focus({ preventScroll: true }); };
    return box;
  };

  /* Adding or removing seats. */
  const seatPane = (n0) => {
    const box = mk('div', 'tseat-box'), q0 = mk('div', 'tseat-q'), lab = mk('label', '', T(how === 'add' ? 'Seats to add' : 'Seats to remove')), pick = mk('div', 'seat-pick'), el = mk('input', 'inp seat-n'), hint = mk('p', 'tseat-note'), say = mk('div'), acts = mk('div', 'tseat-acts');
    const step = (d, sign, name) => { const b = mk('button', 'btn bs seat-step', sign); b.type = 'button'; b.dataset.tseat = d; b.setAttribute('aria-label', T(name)); on(b, 'click', () => { el.value = String(Math.max(1, Math.min(most(), num() + d))); ends(); wait(); }); return b; };
    const minus = step(-1, '\u2212', 'One fewer'), plus = step(1, '+', 'One more'), go = press('bp', '', () => change(target(), go)), adding = how === 'add';
    box.id = 'tseat-box'; el.id = lab.htmlFor = 'tseat-n'; el.type = 'number'; el.inputMode = 'numeric'; el.min = '1'; hint.id = 'tseat-hint'; el.setAttribute('aria-describedby', hint.id); say.id = 'tseat-say'; say.setAttribute('role', 'status'); say.setAttribute('aria-live', 'polite'); go.id = 'tseat-go'; go.disabled = true;
    const no = press('bs', T('Cancel'), close); no.id = 'tseat-no';
    pick.append(minus, el, plus); q0.append(lab, pick); acts.append(go, no); box.append(q0, hint, say, acts);
    const least = () => Math.max(TEAM_SEAT_MIN, s.used + s.invited), most = () => Math.max(1, adding ? s.max - s.limit : s.limit - least());
    const num = () => Math.max(1, Math.min(most(), Math.floor(+el.value || 0) || 1)), target = () => adding ? s.limit + num() : s.limit - num();
    const ends = () => { minus.disabled = num() <= 1; plus.disabled = num() >= most(); };
    const wait = () => { clearTimeout(timer); _seatAsk++; go.disabled = true; timer = setTimeout(paint, 250); };
    /* The lines of the sum, and one sentence under them. */
    const show = (rows, note, label) => {
      const sum = rows.length ? [mk('dl', 'tseat-sum')] : [];
      rows.forEach(([k, v]) => { const r = mk('div'); r.append(mk('dt', '', k), mk('dd', '', v)); sum[0].append(r); });
      say.replaceChildren(...sum, ...(note ? [mk('p', 'tseat-note', note)] : [])); if(sum.length) box.scrollIntoView({ block: 'nearest' });
      box.removeAttribute('aria-busy'); go.textContent = label || T(adding ? 'Add seats' : 'Remove seats'); go.disabled = !label;
    };
    const paint = async () => {
      clearTimeout(timer); const mine = ++_seatAsk, n = num(), to = target(); el.max = String(most()); ends();
      hint.textContent = adding ? (n >= most() ? T('A team can have up to {0} seats.').replace('{0}', _num(s.max)) : '')
        : (least() > TEAM_SEAT_MIN ? T('Up to {0}. The other seats are in use.') : T('Up to {0}. A Team plan has at least {1} seats.')).replace('{0}', most()).replace('{1}', TEAM_SEAT_MIN);
      if(s.next && to === s.next.to) return show([], T('Going down to {0} seats on {1}.').replace('{0}', to).replace('{1}', () => _seatDay(s.next.at)), '');
      go.disabled = true; box.setAttribute('aria-busy', 'true'); if(!say.firstChild) show([], T('Working out what that comes to…'), '');
      let q; try{ q = await AMVTeam.seats(to, true); }catch(e){ q = { ok: false }; }
      if(mine !== _seatAsk || !box.isConnected) return;          // another number was chosen, or the screen was left
      if(q.ok && q.seats !== s.limit){ s.limit = q.seats; s.left = Math.max(0, s.limit - s.used - s.invited); drawFacts(); price(); return paint(); }
      if(!q.ok) return show([], _seatWhyNot(q), '');
      if(!q.each || !q.diff || !q.total || (adding && !q.charge)) return show([], _seatWhyNot(null), '');    // no figure, no button that takes money
      const then = [T('From {0}: {1} seats').replace('{0}', () => _seatDay(q.ends)).replace('{1}', _num(to)), per(q.every, _seatMoney(q.total))];
      if(!adding) return show([then], T('You keep every seat until then, and nothing is charged now.'), n === 1 ? T('Remove 1 seat') : T('Remove {0} seats').replace('{0}', n));
      const cost = per(q.every, _seatMoney(q.diff));
      show([[(n === 1 ? T('1 seat at {1}') : T('{0} seats at {1} each')).replace('{0}', n).replace('{1}', () => _seatMoney(q.each)), cost],
        [(q.days === 1 ? T('Today, for the day until {1}') : T('Today, for the {0} days until {1}')).replace('{0}', q.days).replace('{1}', () => _seatDay(q.ends)), T('about {0}').replace('{0}', () => _seatMoney(q.charge))], then],
        T('The new seats’ allowance today is for the same days.') + (q.tax ? ' ' + T('Tax is added where it applies.') : ''), (n === 1 ? T('Add 1 seat for {1}') : T('Add {0} seats for {1}')).replace('{0}', n).replace('{1}', () => cost));
    };
    on(el, 'input', wait); on(el, 'change', () => { el.value = String(num()); paint(); });
    box._start = () => { el.value = String(Math.max(1, Math.min(most(), n0 || (!adding && s.next ? s.limit - s.next.to : 1)))); paint(); (plus.disabled ? no : plus).focus({ preventScroll: true }); };
    return box;
  };
  const change = async (to, b) => {
    b.disabled = true; _seatAsk++;
    let d; try{ d = await AMVTeam.seats(to, false, s.limit); }catch(e){ d = { ok: false, code: 'unknown' }; }
    if(!card.isConnected) return;
    if(!d.ok){
      if(d.code === 'changed'){ toast(T('The number of seats has changed since this page was opened. Look again before you change it.'), 'info', 7000); return renderTeamView(); }
      b.disabled = d.code === 'unknown'; const say = $('tseat-say');
      if(!say) return toast(_seatWhyNot(d), 'error', 7000);
      say.querySelectorAll('p').forEach(p => p.remove()); say.append(mk('p', 'tseat-note tseat-bad', _seatWhyNot(d))); return;
    }
    toast(d.next ? T('The team has {0} seats from {1}. Nothing changes until then.').replace('{0}', d.next.to).replace('{1}', () => _seatDay(d.next.at))
      : d.kept ? T('You keep {0} seats.').replace('{0}', d.seats)
      : d.paid ? T('You have {0} seats. {1} was charged.').replace('{0}', d.seats).replace('{1}', () => _seatMoney(d.paid)) : T('You have {0} seats.').replace('{0}', d.seats), 'success', 6000);
    renderTeamView();
  };
  /* The processor's own price, period and day, for the plan this team is on. */
  const price = () => { if(owner && bySeat && !s.fixed) AMVTeam.seats(s.limit, true).then(q => { if(q && q.ok && q.total && q.each && card.isConnected && q.seats === s.limit) drawFacts(q); }).catch(e => _logErr('seatPrice', e)); };
  drawFacts(); drawPeople(); drawFoot(); price();
}
const _teamDay = (t) => { try{ const c = _lang(); return new Date(+t).toLocaleDateString(c && c !== 'auto' ? c : undefined, { day: 'numeric', month: 'short' }); }catch(e){ return ''; } };
const _TEAM_INV = { pending: 'Invited', declined: 'Declined', expired: 'Expired', withdrawn: 'Withdrawn', turned: 'No seat' };
function _teamInvitesDraw(rows, again, turned, room, changed){
  const box = $('team-invites'); if(!box || !Array.isArray(rows)) return;
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if(cls) n.className = cls; if(text != null) n.textContent = String(text); return n; };
  const say = (r) => r.state === 'turned' ? T('Wanted to join on {0}. No seat was left.').replace('{0}', () => _teamDay(r.at)) : r.state === 'pending' ? T('Invited by {0} on {1}. The link works until {2}.').replace('{0}', () => r.by || T('the team')).replace('{1}', () => _teamDay(r.at)).replace('{2}', () => _teamDay(r.ends))
    : r.state === 'expired' ? T('The link stopped working on {0}.').replace('{0}', () => _teamDay(r.ends))
    : T(r.state === 'declined' ? 'Declined on {0}.' : 'Withdrawn on {0}.').replace('{0}', () => _teamDay(r.done));
  /* One line a person: the newest thing that happened to their invitation. */
  const seen = new Set();
  const shown = (turned || []).map(t => ({ email: t.email, at: t.at, role: 'member', state: 'turned' })).concat(rows).filter(r => { if(!_TEAM_INV[r.state] && r.state !== 'accepted') return false; if(seen.has(r.email)) return false; seen.add(r.email); return r.state !== 'accepted'; });
  box.replaceChildren(...shown.map(r => {
    const row = mk('div', 'vrow team-p team-inv'), left = mk('span', 'team-p-who'), name = mk('span', 'team-p-n', r.email), face = mk('span', 'team-p-av', (r.email[0] || '?').toUpperCase()), right = mk('span', 'team-inv-r');
    row.dataset.state = r.state; face.setAttribute('aria-hidden', 'true');
    name.appendChild(mk('span', 'team-when', say(r))); left.append(face, name);
    if(r.state !== 'turned') right.append(mk('span', 'team-inv-s', T({ admin: 'Admin', viewer: 'Viewer' }[r.role] || 'Member')));
    right.append(mk('span', 'team-inv-s team-inv-st', T(_TEAM_INV[r.state])));
    row.append(left, right);
    /* Asking somebody takes a seat, so without one there is nothing to press. */
    if(r.state !== 'pending' && !room) return row;
    const b = mk('button', 'btn bs', T(r.state === 'pending' ? 'Withdraw' : r.state === 'turned' ? 'Invite' : 'Invite again')); b.type = 'button';
    b.setAttribute('aria-label', b.textContent + ': ' + r.email);
    b.addEventListener('click', async () => {
      if(r.state !== 'pending'){ again(r.email, r.role); return; }
      b.disabled = true;
      try{ const d = await AMVTeam.withdraw(r.id); toast(T('Withdrawn. The link you sent no longer works.'), 'success', 5000); changed(d); }
      catch(e){ b.disabled = false; toast(e.message, 'error', 6000); }
    });
    right.appendChild(b); return row;
  }));
}
window._teamInviteAsk = async function(token){
  const post = async (path) => {
    const r = await AMV_API._fetch(path, { method: 'POST', body: JSON.stringify({ token }) });
    const d = await r.json().catch(() => ({}));
    if(!r.ok || d.error) throw new Error(_refusalText(d) || T('That invite could not be used. Ask for a new one.'));
    return d;
  };
  let info;
  try{ info = await post('/team/invite/peek'); }
  catch(e){ toast(e.message, 'error', 6000); return; }
  const name = String((info.team && info.team.name) || T('a team'));
  if(info.already){ toast(T('You are already in {0}.').replace('{0}', name), 'info', 5000); return; }
  const ovr = $('ovr'); if(!ovr) return;
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if(cls) n.className = cls; if(text != null) n.textContent = String(text); return n; };
  const role = { admin: 'an admin', viewer: 'a viewer' }[info.role] || 'a member';
  const ov = mk('div', 'ov'); ov.id = 'ti-bg';
  const ob = mk('div', 'ob ti-ob'); ob.setAttribute('role', 'dialog'); ob.setAttribute('aria-modal', 'true'); ob.setAttribute('aria-labelledby', 'ti-t');
  const x = mk('button', 'oc', '×'); x.type = 'button'; x.setAttribute('aria-label', T('Decide later'));
  const h = mk('h2', '', T('Join {0}?').replace('{0}', name)); h.id = 'ti-t';
  const p = mk('p', 'ob-sub', T('You were invited as {0}. Teammates see what is shared into the team library - never your chats, what AMV remembers about you, or your connected accounts.').replace('{0}', T(role)));
  const acts = mk('div', 'ghp-acts');
  const no = mk('button', 'btn bs', T('Decline')); no.type = 'button'; no.id = 'ti-no';
  const yes = mk('button', 'btn bp', T('Accept')); yes.type = 'button'; yes.id = 'ti-yes';
  /* Accept only where it would work: in another team already, or no seat left,
     it says which, and the invitation goes on waiting. */
  const why = info.refusal ? _refusalText(info.refusal) : info.full ? 'Every seat in this team is taken. Ask its owner to add one.' : '';
  const w = mk('p', 'ob-sub'); w.id = 'ti-why'; w.hidden = true; w.setAttribute('role', 'status');
  const cannot = (text) => { w.textContent = T(text); w.hidden = false; yes.hidden = true; };
  acts.append(no, yes); ob.append(x, h, p, w, acts); if(why) cannot(why);
  ov.appendChild(ob);
  ovr.replaceChildren(ov); ovr.classList.add('on');
  let settled = false;
  const later = () => { if(settled) return; settled = true; try{ saveStr('amv_pending_invite', token); }catch(e){} closeOvr(); };
  x.addEventListener('click', later);
  ov.addEventListener('click', (e) => { if(e.target === e.currentTarget) later(); });
  ob.addEventListener('keydown', (e) => { if(e.key === 'Escape'){ e.preventDefault(); later(); } });
  yes.addEventListener('click', async () => {
    if(settled) return; yes.disabled = no.disabled = true;
    try{
      const t0 = Date.now();
      await AMVTeam.join(token); settled = true;
      /* CONGRATULATIONS, AND THE PLAN AS THE SERVER NOW HAS IT (owner,
         Dec 11). The plan is named only when the server's entitlement says
         so after this join; otherwise it says it will show once confirmed. */
      try{ if(typeof syncEntitlement === 'function') await syncEntitlement(); }catch(e){}
      const v = S._entVerified, planNow = v && v.at >= t0 && v.plan && v.plan !== 'free' && PLANS[v.plan] ? _planName(v.plan) : '';
      h.textContent = T('Welcome to {0}').replace('{0}', name);
      p.textContent = planNow
        ? T('Congratulations - you are in. Your account is now on {0}, through the team.').replace('{0}', planNow) + _planTwiceSay()
        : T('Congratulations - you are in. Your plan shows here as soon as AMV confirms it.');
      const goAmv = mk('button', 'btn bp', T('Go to AMV')); goAmv.type = 'button'; goAmv.id = 'ti-go';
      goAmv.addEventListener('click', () => { closeOvr(); try{ setTab('chat'); }catch(e){} });
      acts.replaceChildren(goAmv); x.remove();
      setTimeout(() => goAmv.focus(), 0);
    }
    catch(e){
      yes.disabled = no.disabled = false;
      /* Two people, one seat, the same moment: the server gave it to the first.
         The other is told here, and the invitation goes on waiting. */
      if(e && e.code === 'seat_limit'){ cannot(e.message); x.focus(); }
      else toast((e && e.message) || T('That invite could not be used. Ask for a new one.'), 'error', 6000);
    }
  });
  no.addEventListener('click', async () => {
    if(settled) return; yes.disabled = no.disabled = true;
    try{ await post('/team/invite/decline'); settled = true; closeOvr(); toast(T('You declined the invitation to {0}.').replace('{0}', name), 'info', 5000); }
    catch(e){ yes.disabled = no.disabled = false; toast(e.message, 'error', 6000); }
  });
  setTimeout(() => (why ? x : yes).focus(), 0);
};

/* Which engines a team allows, drawn only on the team screen in this file -
   kept here rather than on the page every visitor downloads. */
function _teamEnginesHTML(team, canManage){
  const chosen=(team.policy&&Array.isArray(team.policy.engines))?team.policy.engines:null;
  const on=id=>!chosen || chosen.indexOf(id)>=0;
  if(!canManage){
    const dlpLine=(team.policy&&team.policy.dlp==='block')?'<p class="vsub" style="margin:0">Your team does not send credentials or card numbers to AMV.</p>':'';
    if(!chosen) return dlpLine?'<div class="ss2">'+dlpLine+'</div>':'';
    const names=MODEL_ORDER.filter(k=>MODELS[k]&&k!=='auto'&&(_TEAM_BASE_ENGINES.indexOf(MODELS[k].model)>=0||on(MODELS[k].model))).map(k=>MODELS[k].label);
    return '<div class="ss2"><h3>Engines</h3><p class="vsub" style="margin:0">'+
      escH(T('Your team uses {0}. The owner or an admin chooses these.').replace('{0}', () => names.join(', ')))+'</p></div>';
  }
  return '<div class="ss2 team-eng"><h3>Engines</h3>'+
    '<p class="vsub">Choose which engines your team can use. It applies to everyone, you included, '+
      'and AMV refuses the others rather than swapping one in.</p>'+
    '<div class="team-eng-mode" role="radiogroup" aria-label="Which engines">'+
      '<label><input type="radio" name="team-eng-mode" value="all"'+(chosen?'':' checked')+'> Every engine on your plan</label>'+
      '<label><input type="radio" name="team-eng-mode" value="some"'+(chosen?' checked':'')+'> Only the ones ticked</label>'+
    '</div>'+
    '<div class="team-eng-list" id="team-eng-list"'+(chosen?'':' hidden')+'>'+
      MODEL_ORDER.filter(k=>MODELS[k]&&_TEAM_BASE_ENGINES.indexOf(MODELS[k].model)>=0).map(k=>
        '<label class="team-eng-row is-fixed"><input type="checkbox" checked disabled> <b>'+escH(MODELS[k].label)+'</b><span>Always on</span></label>').join('')+
      _teamChoosable().map(k=>
        '<label class="team-eng-row"><input type="checkbox" data-team-eng="'+escH(MODELS[k].model)+'"'+(on(MODELS[k].model)?' checked':'')+'> <b>'+escH(MODELS[k].label)+'</b><span>'+escH(MODELS[k].desc||'')+'</span></label>').join('')+
    '</div>'+
    '<button class="btn bp" id="team-eng-save" style="font-size:var(--t-sm)">Save</button>'+
    '<div class="team-eng-say" id="team-eng-say" role="status" aria-live="polite"></div>'+
    '<label class="team-eng-row"><input type="checkbox" id="team-dlp"'+(team.policy&&team.policy.dlp==='block'?' checked':'')+'> <b>Refuse credentials and card numbers</b><span>A message carrying an access key, a private key or a card number is not sent to AMV.</span></label>'+
    (function(){ const cur=(team.policy&&+team.policy.retentionDays)||0; const o=(v,l)=>'<option value="'+v+'"'+(cur===v||(!cur&&!v)?' selected':'')+'>'+escH(T(l))+'</option>';
      return '<label class="team-eng-row"><b>'+escH(T('Keep members\u2019 conversations'))+'</b> <select class="inp" id="team-ret" style="width:auto">'+o(0,'Forever')+o(365,'1 year')+o(180,'6 months')+o(90,'90 days')+o(30,'30 days')+'</select>'+
        '<span>'+escH(T('Older ones are deleted for every member, on AMV and on their devices. A member can choose a shorter period, never a longer one.'))+'</span></label>'; })()+
  '</div>';
}
try{ window._teamEnginesHTML = _teamEnginesHTML; }catch(e){}
