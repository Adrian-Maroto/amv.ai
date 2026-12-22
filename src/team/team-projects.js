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
function _tpWhen(ts){ try{ return ts ? new Date(ts).toLocaleString([], { month:'short', day:'numeric', hour:'numeric', minute:'2-digit' }) : ''; }catch(e){ return ''; } }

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
  const roleName={ owner:T('Owner'), admin:T('Admin'), member:T('Member'), viewer:T('Viewer') };
  /* Seats come from the server, which is the only thing that knows what the
     plan currently pays for. A downgrade quietly stops covering whoever joined
     last, and the owner is the only person who can fix it - so it is named
     here rather than discovered when somebody's work stops working. */
  const seats=team.seats||null;
  const over=seats?seats.over:0;
  const onSeatPlan=(team.plan||'')==='team';
  const seatPrice=((typeof PLANS!=='undefined'&&PLANS.team)||{price:20}).price;
  const free=seats?Math.max(0,seats.limit-seats.used):0;
  /* On a plan paid by the seat, the owner's own card says all of this below. */
  const seatNote=seats&&!(isOwner&&onSeatPlan)
    ? '<p class="vsub">'+seats.used+' of '+seats.limit+' seat'+(seats.limit===1?'':'s')+' used'+
      (over>0?' \u00b7 <b style="color:var(--gold-txt)">'+over+' over your plan</b>':'')+
      ' \u00b7 '+(onSeatPlan
        ? 'every seat adds its own allowance to the shared pool.'
        : 'everyone shares one allowance.')+'</p>'
    : '';
  /* WHAT THE TEAM PAYS FOR, AND CHANGING IT (owner, Dec 22: "it should be $20 a
     seat, and you should only be able to add how many you can actually add").
     The first box held the new total, so a 10 read as ten more seats, and the
     button held the part of a month, so three seats looked like $27. Now the
     facts come first - seats, people, free - and the free ones are offered
     before any more are sold. The server says what a number comes to. */
  const invited=(team.invites||[]).filter(r=>r.state==='pending').length;
  const fact=(k,v,s,id)=>'<div class="set-fact"'+(id?' id="'+id+'"':'')+'><div class="set-fact-k">'+escH(T(k))+'</div><div class="set-fact-v">'+escH(String(v))+'</div><div class="set-fact-s">'+escH(s||'')+'</div></div>';
  const seatFacts=(isOwner&&seats)
    ? '<div class="set-facts seat-facts">'+
        fact('Seats',seats.limit,onSeatPlan?T('{0} each a month').replace('{0}',()=>_seatPrice(1)):T('Included with {0}').replace('{0}',()=>(PLANS[team.plan]||{}).name||team.plan||T('your plan')),'tseat-seats')+
        fact('People',seats.used)+
        (invited?fact('Invited',invited,T('not answered yet')):'')+
        fact('Free seats',free,free&&onSeatPlan?T('already paid for'):'','tseat-free')+
        (onSeatPlan?fact('You pay',T('{0} a month').replace('{0}',()=>_seatPrice(seats.limit)),'','tseat-pay'):'')+
      '</div>'
    : '';
  const seatManage=(isOwner&&seats)
    ? '<div class="ss2 seat-card"><h3>'+escH(T('Seats and billing'))+'</h3>'+seatFacts+
      (onSeatPlan
        ? '<p class="tseat-why">'+escH(T('Every seat adds its own allowance to the shared pool.')+' '+
            (over>0?'':T(!free?'Every seat is taken. Add seats to invite more people.':free>invited?'Invite people to fill the free seats. It costs nothing extra.':'Every free seat is for somebody you have invited. Add seats to invite more people.')))+'</p>'+
          (seats.next?'<p class="tseat-next"><span id="tseat-coming">'+escH(T('Going down to {0} seats on {1}.').replace('{0}',seats.next.to).replace('{1}',()=>_seatDay(seats.next.at)))+'</span> <button class="btn bs" id="tseat-keep" type="button">'+escH(T('Keep {0} seats').replace('{0}',seats.limit))+'</button></p>':'')+
          '<div class="tseat-acts" id="tseat-acts">'+
            (free>invited?'<button class="btn bp" id="tseat-invite" type="button">'+escH(T('Invite people'))+'</button>':'')+
            '<button class="btn '+(free>invited?'bs':'bp')+'" data-tseat-open="add" type="button">'+escH(T('Add seats'))+'</button>'+
            '<button class="btn bs" data-tseat-open="less" type="button">'+escH(T('Remove seats'))+'</button>'+
          '</div>'+
          '<div class="tseat-box" id="tseat-box" hidden>'+
            '<div class="tseat-q"><label for="tseat-n" id="tseat-l"></label><div class="seat-pick">'+
              '<button class="btn bs seat-step" type="button" data-tseat="-1" aria-label="'+escH(T('One fewer'))+'">\u2212</button>'+
              '<input id="tseat-n" class="inp seat-n" type="number" inputmode="numeric" min="1" aria-describedby="tseat-hint">'+
              '<button class="btn bs seat-step" type="button" data-tseat="1" aria-label="'+escH(T('One more'))+'">+</button>'+
            '</div></div>'+
            '<p class="tseat-note" id="tseat-hint"></p>'+
            '<div id="tseat-say" role="status" aria-live="polite"></div>'+
            '<div class="tseat-acts"><button class="btn bp" id="tseat-go" type="button" disabled></button><button class="btn bs" id="tseat-no" type="button">'+escH(T('Cancel'))+'</button></div>'+
          '</div>'
        : '<p class="tseat-why">'+
          'Need a different number? Teams is priced per person at $'+seatPrice+'/month, '+
          'and every seat brings its own allowance rather than dividing this one.</p>'+
          '<button class="btn bs" data-stab="plans" style="font-size:var(--t-sm)">See Teams pricing</button>')+
      '</div>'
    : '';
  const overBanner=over>0
    ? '<div class="ss2" style="border-color:var(--gold-txt);background:rgba(245,158,11,.07)">'+
      '<h3>'+over+' '+(over===1?'person is':'people are')+' not covered by your plan</h3>'+
      '<p style="font-size:var(--t-base);color:var(--tx);line-height:1.6;margin:0 0 10px">'+
      'Your plan includes '+seats.limit+' seat'+(seats.limit===1?'':'s')+' and the team has '+seats.used+' member'+(seats.used===1?'':'s')+'. '+
      'The '+(over===1?'member':'members')+' marked below are using their own plan instead of the team\u2019s, '+
      'so they have their own limits and lose the shared allowance. '+(onSeatPlan?'Add seats':'Upgrade')+' to cover them, or remove them.</p>'+
      (isOwner?(onSeatPlan?'<button class="btn bp" id="tseat-cover" type="button">'+escH(T('Add seats'))+'</button>':'<button class="btn bp" data-stab="plans" style="font-size:var(--t-sm)">See plans &rarr;</button>'):
       '<p style="font-size:var(--t-sm);color:var(--mu);margin:0">Only the owner can change the plan.</p>')+
      '</div>'
    : '';
  /* When somebody came by an invitation, their own row says so (A189). */
  const joinedLine=(em)=>{ const r=(team.invites||[]).find(x=>x.state==='accepted'&&x.email===em);
    return r?'<span class="team-when">'+escH(T('Joined on {0}, invited by {1}.').replace('{0}',()=>_teamDay(r.done)).replace('{1}',()=>r.by||T('the team')))+'</span>':''; };
  const memberRows=(team.members||[]).map(m=>
    '<div class="vrow"><span>'+escH(m.email)+(m.email===myEmail?' <span style="color:var(--mu)">(you)</span>':'')+
    (m.seated===false?' <span class="team-role" style="background:rgba(245,158,11,.14);color:var(--gold-txt)">no seat</span>':'')+
    joinedLine(m.email)+'</span>'+
    '<span style="display:flex;align-items:center;gap:10px">'+
    // the owner sets anyone else's role; everybody else sees it
    (isOwner&&m.role!=='owner'
      ? '<select class="sel team-role-sel" data-team-setrole="'+escH(m.email)+'" aria-label="'+escH(T('Role for {0}').replace('{0}', m.email))+'">'
        +['admin','member','viewer'].map(r=>'<option value="'+r+'"'+(r===m.role?' selected':'')+'>'+escH(roleName[r])+'</option>').join('')+'</select>'
      : '<span class="team-role team-role-'+escH(m.role)+'">'+escH(roleName[m.role]||m.role)+'</span>')+
    (canManage&&m.role!=='owner'?'<button class="team-x" data-team-remove="'+escH(m.email)+'" title="Remove">\u00d7</button>':'')+'</span></div>'
  ).join('');
  vc.innerHTML='<div class="sv fi"><div class="vi">'+
    '<span class="eyebrow">'+escH(T('My Team'))+'</span><h2>'+escH(team.name)+'</h2>'+
    '<p class="vsub">'+(team.members||[]).length+' member'+((team.members||[]).length===1?'':'s')+' \u00b7 you\u2019re '+(role==='owner'?'the owner':'a '+role)+'.</p>'+
    (role==='viewer'?'<p class="vsub">'+escH(T('As a viewer you can read everything the team shares and its projects. Ask an owner or admin if you need to change them.'))+'</p>':'')+
    seatNote+
    overBanner+
    seatManage+
    '<div class="team-presence" id="team-presence"></div>'+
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
    (canManage?'<div class="ss2"><h3>Invite a teammate</h3><div class="sf" style="max-width:480px"><div class="team-inv-row"><div class="team-inv-mail"><label class="lbl">Email</label><input type="email" id="team-invite-email" placeholder="teammate@company.com" autocomplete="off"></div><div><label class="lbl">Role</label><select id="team-invite-role" class="sel"><option value="member">'+escH(T('Member'))+'</option><option value="admin">'+escH(T('Admin'))+'</option><option value="viewer">'+escH(T('Viewer'))+'</option></select></div><button class="btn bp" id="team-invite-btn" style="font-size:var(--t-sm)">Invite</button></div></div><div id="team-invite-result"></div></div>':'')+
    (canManage?'<div class="ss2" id="team-joinlink"><h3>'+escH(T('Join link for a whole school or company'))+'</h3><div id="tjl-body" aria-live="polite"><div style="color:var(--mu);font-size:var(--t-sm);padding:6px 0">'+escH(T('Loading\u2026'))+'</div></div></div>':'')+
    '<div class="ss2"><h3>Members</h3><div class="vbreak">'+memberRows+'</div><div class="vbreak" id="team-invites"></div></div>'+
    (canManage?'<div class="ss2"><h3>'+escH(T('Usage this month'))+'</h3>'+
      '<p style="font-size:var(--t-sm);color:var(--mu);line-height:1.6;margin:0 0 10px">'+escH(T('Totals only, never what anybody asked. Counted from what the team pays for, by calendar month (UTC).'))+'</p>'+
      '<div id="team-usage"><div style="color:var(--mu);font-size:var(--t-sm);padding:8px 0">'+escH(T('Loading\u2026'))+'</div></div></div>':'')+
    _teamEnginesHTML(team, canManage)+
    _teamSsoHTML(isOwner)+
    '<div class="ss2"><h3>Assigned work <span style="font-weight:400;color:var(--mu);font-size:var(--t-xs)">(assign tasks to teammates and track them)</span></h3>'+
      (canWork?'<div class="sf" style="max-width:560px;margin-bottom:14px"><div style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap">'+
        '<div style="flex:1;min-width:180px"><label class="lbl">Task</label><input type="text" id="tt-title" placeholder="e.g. Draft the launch email" autocomplete="off"></div>'+
        '<div><label class="lbl">Assign to</label><select id="tt-assignee" class="sel"><option value="">Unassigned</option>'+(team.members||[]).filter(m=>m.role!=='viewer').map(m=>'<option value="'+escH(m.email)+'">'+escH(m.email)+'</option>').join('')+'</select></div>'+
        '<div><label class="lbl">Priority</label><select id="tt-priority" class="sel"><option value="normal">Normal</option><option value="high">High</option><option value="low">Low</option></select></div>'+
        '<button class="btn bp" id="tt-add" style="font-size:var(--t-sm)">Assign</button>'+
      '</div></div>':'')+
      '<div id="tt-board"><div style="color:var(--mu);font-size:var(--t-sm);padding:8px 0">Loading tasks\u2026</div></div>'+
    '</div>'+
    (isOwner?'':'<div class="ss2"><h3>Leave this team</h3>'+
      '<p style="font-size:var(--t-sm);color:var(--mu);line-height:1.6;margin:0 0 10px">'+
      'You go back to your own plan and your own allowance. Anything you shared with the team stays with the team.</p>'+
      '<button class="btn bs" id="team-leave" style="font-size:var(--t-sm);color:var(--red-txt);border-color:var(--red-txt)">Leave team</button></div>')+
    (canManage?'<div class="ss2"><h3>Activity log <span style="font-weight:400;color:var(--mu);font-size:var(--t-xs)">(who did what)</span></h3><div id="team-audit"><div style="color:var(--mu);font-size:var(--t-sm);padding:8px 0">Loading\u2026</div></div></div>':'')+
  '</div></div>';
  if(canManage){ _teamUsageLoad(); _teamJoinLinkLoad(isOwner); _teamInvitesDraw(team.invites, (em, r)=>sendInvite(em, r)); }
  on($('team-invite-btn'),'click',()=>{
    const email=$('team-invite-email')?.value.trim(); const r=$('team-invite-role')?.value||'member';
    if(!email){ toast('Enter an email','error'); return; }
    sendInvite(email, r);
  });
  async function sendInvite(email, r){
    const btn=$('team-invite-btn'); if(btn){btn.disabled=true;btn.textContent='Inviting\u2026';}
    try{
      const d=await AMVTeam.invite(email,r);
      _teamInvitesDraw(d.invites, (em, r2)=>sendInvite(em, r2));
      const link=location.origin+location.pathname+(d.inviteLink||'');
      const res=$('team-invite-result');
      /* The link is passed to the handler through a closure rather than
         interpolated into an inline onclick. The old version built a JS string
         literal out of location.pathname, which is attacker-influenced, and
         relied on one quote-escape to stay safe. */
      if(res){
        res.innerHTML='<div class="team-invite-link">Invite link for '+escH(email)+':<br><code>'+escH(link)+'</code>'+
          '<button class="btn bs" id="team-invite-copy" style="font-size:var(--t-xs);margin-top:8px">Copy link</button></div>';
        on($('team-invite-copy'),'click',async()=>{
          try{ await navigator.clipboard.writeText(link); toast('Link copied','success'); }
          catch(_){ toast('Copy was blocked by your browser - select the link above and copy it.','info',6000); }
        });
      }
      if(btn){btn.disabled=false;btn.textContent='Invite';}
      if($('team-invite-email')) $('team-invite-email').value='';
      if(res) res.scrollIntoView({block:'nearest'});
    }catch(e){
      if(btn){btn.disabled=false;btn.textContent='Invite';}
      /* Running out of seats is not an error the user did something wrong to
         cause, and a toast that disappears cannot be acted on. It gets the
         inline slot, with the one control that resolves it. */
      const res=$('team-invite-result');
      if(e.code==='seat_limit'&&res){
        res.innerHTML='<div class="team-invite-link" style="border-color:var(--gold-txt)">'+escH(onSeatPlan&&isOwner?T('Every seat is taken. Add seats to invite more people.'):e.message)+
          (isOwner?'<br>'+(onSeatPlan?'<button class="btn bp" id="tseat-more" type="button">'+escH(T('Add seats'))+'</button>':'<button class="btn bp" data-stab="plans" style="font-size:var(--t-xs);margin-top:8px">See plans</button>'):'')+'</div>';
        on($('tseat-more'),'click',()=>openSeats('add'));
        return;
      }
      toast(e.message||'Invite failed','error');
    }
  }
  const openSeats=_seatBoxWire(team);
  on($('tseat-cover'),'click',()=>openSeats('add',over));
  on($('team-leave'),'click',async()=>{
    if(!await _askDestructive('Leave '+team.name+'?',
        'You go back to your own plan and lose access to everything shared with the team.',
        'Leave team')) return;
    const btn=$('team-leave'); if(btn){ btn.disabled=true; btn.textContent='Leaving\u2026'; }
    try{ await AMVTeam.leave(); toast('You have left the team','info'); renderTeamView(); }
    catch(e){ if(btn){ btn.disabled=false; btn.textContent='Leave team'; } toast(e.message||'Could not leave the team','error',6000); }
  });
  vc.querySelectorAll('[data-team-remove]').forEach(b=>on(b,'click',async()=>{
    if(!await showConfirmAsync('Remove '+b.dataset.teamRemove+' from the team?\n\nThey lose access to everything shared with the team. You can invite them again later.')) return;
    try{ await AMVTeam.remove(b.dataset.teamRemove); toast('Member removed','info'); renderTeamView(); }
    catch(e){ toast(e.message||'Could not remove','error'); }
  }));
  vc.querySelectorAll('[data-team-setrole]').forEach(b=>on(b,'change',async()=>{
    try{ await AMVTeam.setRole(b.dataset.teamSetrole, b.value); toast(T('Role updated'),'success'); renderTeamView(); }
    catch(e){ toast(e.message||T('Could not change role'),'error'); renderTeamView(); }
  }));
  // ── Presence: who's active now (heartbeat) ──
  const drawPresence=(present)=>{
    const el=$('team-presence'); if(!el) return;
    const list=(present&&present.length)?present:(team.members||[]).map(m=>({email:m.email,name:m.email.split('@')[0],active:m.email===(S.user?.email||'').toLowerCase()}));
    el.innerHTML=list.map(p=>{
      const nm=p.name||p.email.split('@')[0]; const ini=(nm[0]||'?').toUpperCase();
      return '<span class="pres-chip'+(p.active?' on':'')+'" title="'+escH(p.email)+(p.active?' \u00b7 active now':' \u00b7 offline')+'"><span class="pres-av">'+escH(ini)+'</span>'+escH(nm)+(p.active?'<span class="pres-dot"></span>':'')+'</span>';
    }).join('');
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
      '<div class="tsr-main"><b>'+escH(s.title)+'</b><span>'+escH(s.kind)+' \u00b7 by '+escH(s.byName||(s.by||'').split('@')[0])+'</span></div>'+
      '<button class="btn bs tsr-use" data-tsr-use="'+s.id+'" style="font-size:var(--t-xs)">Use</button>'+
      '<button class="team-x" data-tsr-del="'+s.id+'" title="Remove">\u00d7</button></div>').join('')+'</div>';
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
      try{ const ns=await AMVTeam.unshare(b.dataset.tsrDel); drawShared(ns); toast('Removed','info'); }catch(e){ toast(e.message||'Could not remove','error'); }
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
        escH((e&&e.message)||'Could not load the shared library.')+
        ' Everything the team shared is still there - <button class="tt-mini" id="tsr-retry">try again</button></div>';
      on($('tsr-retry'),'click',()=>{ AMVTeam.shared().then(drawShared).catch(()=>{}); });
      try{ _logErr('team.shared', e); }catch(_){}
    });
  } else { drawShared([]); }
  const _sharePicker=(kind)=>{
    const items = kind==='prompt' ? (S.prompts||[]) : (S.workspaces||[]);
    if(!items.length){ toast('You have no '+(kind==='prompt'?'prompts':'projects')+' to share yet','info'); return; }
    const r=$('ovr'); if(!r) return;
    r.innerHTML='<div class="ov" id="shp-bg"><div class="ob" style="max-width:440px"><button class="oc" data-dact="closeOvr">\u00d7</button>'+
      '<h2 style="margin-bottom:4px">'+escH(kind==='project'?T('Share a copy of a project'):'Share a prompt')+'</h2><p class="ob-sub" style="margin-bottom:14px">'+escH(kind==='project'?T('Each teammate who uses it gets their own copy, and their changes stay theirs. To edit one project together, open it and choose “Share with my team for editing”.'):T('Each teammate who uses it gets their own copy.'))+'</p>'+
      '<div class="shp-list">'+items.map((it,i)=>'<button class="shp-item" data-shp="'+i+'">'+escH(it.title||it.name||('Untitled '+kind))+'</button>').join('')+'</div></div></div>';
    onBackdrop($('shp-bg'),closeOvr);
    r.querySelectorAll('[data-shp]').forEach(b=>on(b,'click',async()=>{
      const it=items[+b.dataset.shp]; closeOvr();
      try{ const ns=await AMVTeam.share(kind, it); drawShared(ns); toast('Shared with your team','success'); }
      catch(e){ toast(e.message||'Could not share','error'); }
    }));
  };
  on($('team-share-project'),'click',()=>_sharePicker('project'));
  on($('team-share-prompt'),'click',()=>_sharePicker('prompt'));

  // load + wire the assigned-work board
  _loadTeamTasks(team, role, myEmail);
}
/* ── WHO USED HOW MUCH (owners and admins) ──────────────────────────────
   One row per member, heaviest first: this month's tokens against the
   heaviest member's, messages, the surfaces it went to, and last month's
   figure to compare. A member whose count could not be read says so, and a
   list that could not be read at all is never shown as nobody using it. */
function _teamUsageLoad(){
  const el = $('team-usage'); if(!el) return;
  const n = v => (+v || 0).toLocaleString();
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
      escH((err && err.message) || T('Team usage could not be loaded.'))+' '+escH(T('This is not a record of nothing being used.'))+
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
    kids.push(mk('p', 'tjl-say', T('Anyone with a confirmed {0} address can join, up to {1} seats ({2} used).').replace('{0}', j.domain).replace('{1}', j.seats.limit).replace('{2}', j.seats.used)));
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
  const blocked = info.refusal ? info.refusal.error : (info.full ? T('This team is full right now. Ask its owner to free a seat or add more.') : '');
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
        const v = S._entVerified, planNow = v && v.at >= t0 && v.plan && v.plan !== 'free' && PLANS[v.plan] ? PLANS[v.plan].name : '';
        h.textContent = T('Welcome to {0}').replace('{0}', name);
        p.textContent = planNow ? T('Congratulations - you are in. Your account is now on {0}, through the team.').replace('{0}', planNow)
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
/* HOW MANY PEOPLE THE TEAM PAYS FOR (Dec 22). Nothing is worked out here: the
   server says what a number comes to and the day it starts. The number in the
   box is how many are being added or removed, never the new total, and it stops
   at what can really be added or removed. The price on the button is the
   seats' own; what the card is charged today has a line of its own above it.
   More seats start now; fewer start at the next renewal, and can be taken back
   until then. */
let _seatAsk = 0;
/* The year only when the day is far enough away to need it. */
const _seatDay = (t) => { try{ const c = _lang(); return new Date(+t).toLocaleDateString(c && c !== 'auto' ? c : undefined, Object.assign({ day: 'numeric', month: 'short' }, +t - Date.now() > 180 * 86400000 ? { year: 'numeric' } : {})); }catch(e){ return new Date(+t).toDateString(); } };
/* "$20", not "$20.00"; "$27.10" as it is. */
const _seatMoney = (q) => { const whole = q.amount / Math.pow(10, q.exp); return Number.isInteger(whole) ? _quoteText({ amount: whole, currency: q.currency, exp: 0 }) : _quoteText(q); };
const _seatPrice = (n) => { const q = _planQuote('team', 'month'); return q ? _seatMoney(Object.assign({}, q, { amount: q.amount * n })) : _seatCost(n); };
function _seatWhyNot(d){
  const no = { too_few: () => T('The team has {0} people, so it needs at least {0} seats.').replace(/\{0\}/g, d.people),
    declined: () => T('Your card was not charged and nothing was changed.') + (d.said ? ' ' + d.said : ''),
    past_due: () => T('The last payment for this plan did not go through. Put that right in Billing first.'),
    unknown: () => T('AMV did not hear back, so the seats may or may not have changed. Look again in a minute before you try again.') }[d && d.code];
  return no ? no() : T('The number of seats could not be changed just now. Nothing was charged.');
}
function _seatBoxWire(team){
  const box = $('tseat-box'); if(!box) return () => {};
  const el = $('tseat-n'), say = $('tseat-say'), hint = $('tseat-hint'), go = $('tseat-go'), acts = $('tseat-acts'), next = team.seats.next;
  const [minus, plus] = box.querySelectorAll('[data-tseat]');
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if(cls) n.className = cls; if(text) n.textContent = text; return n; };
  const per = (q, m) => T(q.every === 'year' ? '{0} a year' : '{0} a month').replace('{0}', () => _seatMoney(m));
  let held = team.seats.limit, people = (team.members || []).length, mode = '', timer = 0;
  const least = () => Math.max(TEAM_SEAT_MIN, people), most = () => mode === 'add' ? TEAM_SEAT_MAX - held : held - least();
  const num = () => Math.max(1, Math.min(most(), Math.floor(+el.value || 0) || 1));
  const target = () => mode === 'add' ? held + num() : held - num();
  /* The lines of the sum, and one sentence under them. */
  const show = (rows, note, label) => {
    const sum = rows.length ? [mk('dl', 'tseat-sum')] : [];
    rows.forEach(([k, v]) => { const r = mk('div'); r.append(mk('dt', '', k), mk('dd', '', v)); sum[0].append(r); });
    say.replaceChildren(...sum, ...(note ? [mk('p', 'tseat-note', note)] : [])); if(sum.length) box.scrollIntoView({ block: 'nearest' });
    box.removeAttribute('aria-busy'); go.textContent = label || T(mode === 'add' ? 'Add seats' : 'Remove seats'); go.disabled = !label;
  };
  /* The facts, with the processor's own price and period: a yearly plan is
     priced by the year, and a number changed somewhere else is put right. */
  const facts = () => AMVTeam.seats(held, true).then(q => {
    if(!q || !q.ok || !q.total || !q.each || !box.isConnected) return;
    const put = (id, v, s) => { const f = $(id); if(f){ f.children[1].textContent = v; f.children[2].textContent = s; } };
    const left = Math.max(0, held - q.people);
    put('tseat-seats', held, T(q.every === 'year' ? '{0} each a year' : '{0} each a month').replace('{0}', () => _seatMoney(q.each)));
    put('tseat-free', left, left ? T('already paid for') : '');
    put('tseat-pay', per(q, q.total), next ? '' : T('renews on {0}').replace('{0}', () => _seatDay(q.ends)));
  }).catch(e => _logErr('seatPrice', e));
  const moved = (d) => { held = d.seats; if(d.people) people = d.people; facts(); };
  const paint = async () => {
    clearTimeout(timer); const mine = ++_seatAsk;
    if(most() < 1){
      box.querySelector('.tseat-q').hidden = true; hint.textContent = '';
      return show([], mode === 'add' ? T('A team can have up to {0} seats.').replace('{0}', _num(TEAM_SEAT_MAX)) : people >= held ? T('Every seat is in use. Remove somebody from the team first, then their seat.') : T('A Team plan has at least {0} seats.').replace('{0}', TEAM_SEAT_MIN), '');
    }
    const n = num(), to = target(); box.querySelector('.tseat-q').hidden = false;
    minus.disabled = n <= 1; plus.disabled = n >= most();
    hint.textContent = mode === 'add' ? (n >= most() ? T('A team can have up to {0} seats.').replace('{0}', _num(TEAM_SEAT_MAX)) : '')
      : (people > TEAM_SEAT_MIN ? T('Up to {0}. The other seats are in use.') : T('Up to {0}. A Team plan has at least {1} seats.')).replace('{0}', most()).replace('{1}', TEAM_SEAT_MIN);
    if(next && to === next.to) return show([], $('tseat-coming') ? $('tseat-coming').textContent : '', '');
    go.disabled = true; box.setAttribute('aria-busy', 'true');
    if(!say.firstChild) show([], T('Working out what that comes to…'), '');
    let q; try{ q = await AMVTeam.seats(to, true); }catch(e){ q = { ok: false }; }
    if(mine !== _seatAsk || !box.isConnected) return;          // another number was chosen, or the screen was left
    if(q.ok && q.seats !== held){ moved(q); return paint(); }
    if(!q.ok) return show([], _seatWhyNot(q), '');
    if(!q.each || !q.diff || !q.total || (mode === 'add' && !q.charge)) return show([], _seatWhyNot(null), '');    // no figure, no button that takes money
    const then = [T('From {0}: {1} seats').replace('{0}', () => _seatDay(q.ends)).replace('{1}', to), per(q, q.total)], tax = q.tax ? ' ' + T('Tax is added where it applies.') : '';
    if(mode === 'less') return show([then], T('You keep every seat until then, and nothing is charged now.'), n === 1 ? T('Remove 1 seat') : T('Remove {0} seats').replace('{0}', n));
    const price = per(q, q.diff);
    show([[(n === 1 ? T('1 seat at {1}') : T('{0} seats at {1} each')).replace('{0}', n).replace('{1}', () => _seatMoney(q.each)), price],
      [(q.days === 1 ? T('Today, for the day until {1}') : T('Today, for the {0} days until {1}')).replace('{0}', q.days).replace('{1}', () => _seatDay(q.ends)), T('about {0}').replace('{0}', () => _seatMoney(q.charge))], then],
      T('The new seats’ allowance today is for the same days.') + tax,
      (n === 1 ? T('Add 1 seat for {1}') : T('Add {0} seats for {1}')).replace('{0}', n).replace('{1}', () => price));
  };
  const open = (how, n) => {
    mode = how; say.replaceChildren(); $('tseat-l').textContent = T(how === 'add' ? 'Seats to add' : 'Seats to remove');
    box.hidden = false; acts.hidden = true;
    el.value = String(Math.max(1, Math.min(most(), n || (how === 'less' && next ? held - next.to : 1)))); el.max = String(most());
    paint(); box.scrollIntoView({ block: 'nearest' }); (most() < 1 ? $('tseat-no') : plus.disabled ? minus : plus).focus({ preventScroll: true });
  };
  const close = () => { _seatAsk++; clearTimeout(timer); box.hidden = true; acts.hidden = false; const b = acts.querySelector('[data-tseat-open="' + mode + '"]'); if(b) b.focus({ preventScroll: true }); };
  const change = async (to, button) => {
    button.disabled = true; el.disabled = true; _seatAsk++;
    let d; try{ d = await AMVTeam.seats(to, false, held); }catch(e){ d = { ok: false, code: 'unknown' }; }
    if(!box.isConnected) return;
    el.disabled = false;
    if(!d.ok){
      if(d.code === 'changed'){ toast(T('The number of seats has changed since this page was opened. Look again before you change it.'), 'info', 7000); return renderTeamView(); }
      if(box.hidden){ button.disabled = false; return toast(_seatWhyNot(d), 'error', 7000); }
      say.querySelectorAll('p').forEach(p => p.remove()); say.append(mk('p', 'tseat-note tseat-bad', _seatWhyNot(d)));
      button.disabled = d.code === 'unknown'; return;
    }
    toast(d.next ? T('The team has {0} seats from {1}. Nothing changes until then.').replace('{0}', d.next.to).replace('{1}', () => _seatDay(d.next.at))
      : d.kept ? T('You keep {0} seats.').replace('{0}', d.seats)
      : d.paid ? T('You have {0} seats. {1} was charged.').replace('{0}', d.seats).replace('{1}', () => _seatMoney(d.paid)) : T('You have {0} seats.').replace('{0}', d.seats), 'success', 6000);
    renderTeamView();
  };
  const step = () => { clearTimeout(timer); _seatAsk++; go.disabled = true; timer = setTimeout(paint, 250); };
  on(el, 'input', step);
  on(el, 'change', () => { el.value = String(num()); paint(); });
  [minus, plus].forEach(b => on(b, 'click', () => { el.value = String(Math.max(1, Math.min(most(), num() + (+b.dataset.tseat)))); minus.disabled = num() <= 1; plus.disabled = num() >= most(); step(); }));
  on(go, 'click', () => change(target(), go));
  on($('tseat-no'), 'click', close);
  on(box, 'keydown', (e) => { if(e.key === 'Escape'){ e.stopPropagation(); close(); } });
  acts.querySelectorAll('[data-tseat-open]').forEach(b => on(b, 'click', () => open(b.dataset.tseatOpen)));
  on($('tseat-keep'), 'click', (e) => change(held, e.currentTarget));
  on($('tseat-invite'), 'click', () => { const m = $('team-invite-email'); if(m){ m.scrollIntoView({ block: 'center' }); m.focus({ preventScroll: true }); } });
  facts();
  return (how, n) => { if(box.hidden || mode !== how) open(how, n); box.scrollIntoView({ block: 'center' }); };
}
const _teamDay = (t) => { try{ const c = _lang(); return new Date(+t).toLocaleDateString(c && c !== 'auto' ? c : undefined, { day: 'numeric', month: 'short' }); }catch(e){ return ''; } };
const _TEAM_INV = { pending: 'Invited', declined: 'Declined', expired: 'Expired', withdrawn: 'Withdrawn' };
function _teamInvitesDraw(rows, again){
  const box = $('team-invites'); if(!box || !Array.isArray(rows)) return;
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if(cls) n.className = cls; if(text != null) n.textContent = String(text); return n; };
  const say = (r) => r.state === 'pending' ? T('Invited by {0} on {1}. The link works until {2}.').replace('{0}', () => r.by || T('the team')).replace('{1}', () => _teamDay(r.at)).replace('{2}', () => _teamDay(r.ends))
    : r.state === 'expired' ? T('The link stopped working on {0}.').replace('{0}', () => _teamDay(r.ends))
    : T(r.state === 'declined' ? 'Declined on {0}.' : 'Withdrawn on {0}.').replace('{0}', () => _teamDay(r.done));
  /* One line a person: the newest thing that happened to their invitation. */
  const seen = new Set();
  const shown = rows.filter(r => { if(!_TEAM_INV[r.state] && r.state !== 'accepted') return false; if(seen.has(r.email)) return false; seen.add(r.email); return r.state !== 'accepted'; });
  box.replaceChildren(...shown.map(r => {
    const row = mk('div', 'vrow team-inv'), left = mk('span', '', r.email), right = mk('span', 'team-inv-r');
    row.dataset.state = r.state;
    left.appendChild(mk('span', 'team-when', say(r)));
    right.append(mk('span', 'team-inv-s', T({ admin: 'Admin', viewer: 'Viewer' }[r.role] || 'Member')), mk('span', 'team-inv-s team-inv-st', T(_TEAM_INV[r.state])));
    const b = mk('button', 'btn bs', T(r.state === 'pending' ? 'Withdraw' : 'Invite again')); b.type = 'button';
    b.setAttribute('aria-label', b.textContent + ': ' + r.email);
    b.addEventListener('click', async () => {
      if(r.state !== 'pending'){ again(r.email, r.role); return; }
      b.disabled = true;
      try{ const d = await AMVTeam.withdraw(r.id); toast(T('Withdrawn. The link you sent no longer works.'), 'success', 5000); _teamInvitesDraw(d.invites, again); }
      catch(e){ b.disabled = false; toast(e.message, 'error', 6000); }
    });
    right.appendChild(b); row.append(left, right); return row;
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
  acts.append(no, yes); ob.append(x, h, p, acts); ov.appendChild(ob);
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
      const v = S._entVerified, planNow = v && v.at >= t0 && v.plan && v.plan !== 'free' && PLANS[v.plan] ? PLANS[v.plan].name : '';
      h.textContent = T('Welcome to {0}').replace('{0}', name);
      p.textContent = planNow
        ? T('Congratulations - you are in. Your account is now on {0}, through the team.').replace('{0}', planNow)
        : T('Congratulations - you are in. Your plan shows here as soon as AMV confirms it.');
      const goAmv = mk('button', 'btn bp', T('Go to AMV')); goAmv.type = 'button'; goAmv.id = 'ti-go';
      goAmv.addEventListener('click', () => { closeOvr(); try{ setTab('chat'); }catch(e){} });
      acts.replaceChildren(goAmv); x.remove();
      setTimeout(() => goAmv.focus(), 0);
    }
    catch(e){ yes.disabled = no.disabled = false; toast((e && e.message) || T('That invite could not be used. Ask for a new one.'), 'error', 6000); }
  });
  no.addEventListener('click', async () => {
    if(settled) return; yes.disabled = no.disabled = true;
    try{ await post('/team/invite/decline'); settled = true; closeOvr(); toast(T('You declined the invitation to {0}.').replace('{0}', name), 'info', 5000); }
    catch(e){ yes.disabled = no.disabled = false; toast(e.message, 'error', 6000); }
  });
  setTimeout(() => yes.focus(), 0);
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
    return '<div class="ss2"><h3>Engines</h3><p class="vsub" style="margin:0">Your team uses '+escH(names.join(', '))+
      '. The owner or an admin chooses these.</p></div>';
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
