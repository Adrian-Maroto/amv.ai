/* HANDOFF'S SCREEN - fetched the first time Handoff is drawn (published as
   handoff-view.js). The page keeps four small stand-ins in src/app/12-handoff.js:
   renderHandoffView (replaced by this file's, on purpose), and the three
   entry points the rest of the app calls - sync, save back, bring in - which
   do nothing at all unless this device holds handed-over work. */
/* What the sender is told about each one. A raw status token told them nothing,
   and "waiting" for something that never left the device was the wrong word
   entirely - waiting implies it is with the other person. */
const _HO_STATUS = {
  sending:  'Sending…',
  waiting:  'Not opened yet',
  not_sent: 'Not delivered - AMV is not connected to a server',
  failed:   'Not delivered',
  crew:     'With Crew',
  seen:     'Opened',
  done:     'Done',
};
/* The states where the work is still sitting here, and a retry is meaningful. */
const _HO_UNSENT = ['not_sent','failed'];
/* "SENT" ONLY WITH A RECEIPT (Build 21 audit AMV21-92). An undelivered card
   was headed "Sent" over "Not delivered" and "Send again". The heading now
   follows the receipt: Sent once the server has it, otherwise Outgoing. */
function _hoDirLabel(h, dir){
  if(dir === 'in') return 'Incoming';
  if(h && h.status === 'crew') return 'Sent';
  return (h && (h.status === 'sending' || _HO_UNSENT.indexOf(h.status) >= 0)) ? 'Outgoing' : 'Sent';
}

/* A handed-over note's preview (Build 21 audit AMV21-29): cut on the ORIGINAL
   text, by characters rather than UTF-16 units (an emoji or an accented
   letter is never split), marked with an ellipsis when cut, and only then
   escaped - so "&" and "<" cost one character each, like any other. */
const HO_EXCERPT_MAX = 180;
function _hoExcerpt(text){
  const cs = Array.from(String(text || ''));
  return cs.length > HO_EXCERPT_MAX ? cs.slice(0, HO_EXCERPT_MAX).join('').replace(/\s+$/, '') + '…' : cs.join('');
}
function _hoOut(){ return load('amv_handoffs_out') || []; }
function _hoIn(){ return load('amv_handoffs_in') || []; }
function _hoSaveOut(a){ store('amv_handoffs_out', a); }
function _hoSaveIn(a){ store('amv_handoffs_in', a); }

/* ONE TRANSFER, THE SAME IN BOTH DIRECTIONS (Build 21 audit AMV21-89). The
   refresh rebuilt each card from a few server fields: a sent card lost its
   note, and both lost their time. The server's record is mapped whole -
   note, original time, status, the work - and what only this device knows
   (the manifest, the link to the local work) is kept by transfer id. A
   failed refresh leaves the last snapshot as it was. */
function _hoFromServer(h, dir, prev){
  prev = prev || {};
  const at = +h.at || +prev.at || 0;
  const base = { id: h.id, title: h.title, context: h.context != null ? String(h.context) : (prev.context || ''), status: h.status || prev.status || '',
    at, when: at ? new Date(at).toLocaleDateString(_loc()) : (prev.when || ''), item: h.item || prev.item || null };
  if(dir === 'in') base.from = h.from_email || prev.from || '';
  else base.to = h.to_email || prev.to || '';
  /* When it was opened and done, and how it was resolved (Dec 9). */
  if(+h.openedAt) base.openedAt = +h.openedAt; else if(prev.openedAt) base.openedAt = prev.openedAt;
  /* A reopened one (A105) is not done: its old date and note live in history,
     never carried over from this device's last copy. */
  const isDone = base.status === 'done';
  if(+h.doneAt) base.doneAt = +h.doneAt; else if(isDone && prev.doneAt) base.doneAt = prev.doneAt;
  if(h.resolution) base.resolution = String(h.resolution).slice(0, 500); else if(isDone && prev.resolution) base.resolution = prev.resolution;
  if(Array.isArray(h.history)) base.history = h.history.slice(-10);
  if(+h.reopenedAt) base.reopenedAt = +h.reopenedAt;
  if(prev.manifest) base.manifest = prev.manifest;
  if(prev.work) base.work = prev.work;
  return base;
}
async function _hoSyncNow(){
  if(!(window.AMV_API && AMV_API.live)) return;
  const before = JSON.stringify([load('amv_handoffs_in') || [], load('amv_handoffs_out') || []]);
  try{ const d=await AMV_API.listHandoff();
    if(d.incoming){ const prevIn={}; _hoIn().forEach(h=>{ if(h&&h.id) prevIn[h.id]=h; });
      store('amv_handoffs_in', d.incoming.map(h=>_hoFromServer(h,'in',prevIn[h.id]))); }
    if(d.sent){
      /* Merged, not replaced. A handoff that never reached the server is not IN
         the server's list, so overwriting wholesale deleted the undelivered
         ones - taking the pasted work with them, and leaving nothing to retry
         and no sign anything had been lost. Those are kept; everything the
         server knows about is its version. */
      const keep=_hoOut().filter(h=>h && (_HO_UNSENT.indexOf(h.status)>=0 || h.status==='crew'));
      const prevOut={}; _hoOut().forEach(h=>{ if(h&&h.id) prevOut[h.id]=h; });
      const fromServer=d.sent.map(h=>_hoFromServer(h,'out',prevOut[h.id]));
      const seen=new Set(fromServer.map(h=>h.id));
      store('amv_handoffs_out', fromServer.concat(keep.filter(h=>!seen.has(h.id))));
    }
    /* Only if they are still on it - see _crewSyncLive - AND only if the sync
       actually changed something. Polling that returns the same two lists is
       the common case, and redrawing the whole screen to display what is
       already on it is the entire complaint this round started with. */
    const after = JSON.stringify([load('amv_handoffs_in') || [], load('amv_handoffs_out') || []]);
    const hadErr = !!S._hoSyncErr; S._hoSyncErr = '';
    if((after !== before || hadErr) && S.tab === 'handoff') _reRenderSoon(renderHandoffView, 'handoff');
    if((after !== before || hadErr) && S.tab === 'handoffs') _reRenderSoon(renderHandoffInbox, 'handoffs');
  }catch(e){
    /* A list that could not be fetched is not an empty one (A096). */
    S._hoSyncErr = String((e && e.message) || 'failed').slice(0, 120);
    if(S.tab === 'handoffs') _reRenderSoon(renderHandoffInbox, 'handoffs');
  }
}
/* What the RECIPIENT sees about something handed to them (owner, Dec 9:
   "see like approved or no"). An incoming card had no status at all, and
   kept offering Mark done after it was done. */
const _hoAt = (h) => +(h && h.at) || 0;
const _hoDay = (t) => t ? new Date(t).toLocaleDateString(_loc(), { month:'short', day:'numeric' }) : '';
/* HANDOFF IN THREE GROUPS (owner, Dec 9): what was sent to you; what you
   sent that is not resolved; what you sent that is - each newest first, and
   the resolved ones saying who resolved it, when, and their own words on how.
   "Opened" is said only when the other person really opened it (openedAt,
   stamped by the server when they do), for done and not-done alike. Every
   hook the suites rely on is kept: ho-card, data-ho-id, ho-when, ho-ctx,
   ho-status, the ho- fields and the data-dact names. */
/* ONE ROW, FOR BOTH SCREENS (Build 26 audit A091-A094, A102-A105): who it is
   from or for, what it is (a chat, a design, a project), its status in plain
   words - To do or Done for what was sent to you, Waiting or Done for what you
   sent - and when it last changed. Pressing it opens the work; opening is
   never completing it. */
const _hoLast = (h) => Math.max(_hoAt(h), +(h && h.openedAt) || 0, +(h && h.doneAt) || 0, +(h && h.reopenedAt) || 0);
function _hoChip(cls, text){ return `<span class="ho-status ho-status-${escH(cls)}">${escH(text)}</span>`; }
function _hoStatusOf(h, dir){
  if(h.status==='done') return _hoChip('done', T('Done'));
  if(dir==='out'&&(h.status==='crew'||h.status==='sending'||_HO_UNSENT.indexOf(h.status)>=0)) return _hoChip(h.status, T(_HO_STATUS[h.status]));
  return _hoChip('open', dir==='in' ? T('To do') : T('Waiting'));
}
function _hoCard(h, dir){
  const opens = dir==='in' || !!h.item;
  const kind = h.item && _HO_KIND[h.item.kind] ? T(_HO_KIND[h.item.kind]) : T('Note');
  const last = _hoLast(h);
  const hist = (Array.isArray(h.history) ? h.history : []).map(x => `<li>${escH(T('Done {0}').replace('{0}', _hoDay(x.doneAt)))}${x.resolution?' - <span data-no-i18n>'+escH(x.resolution)+'</span>':''} · ${escH(T('reopened {0}').replace('{0}', _hoDay(x.reopenedAt)))}</li>`).join('');
  return `<div class="ho-card${h.status==='done'?' is-done':''}${opens?' ho-opens':''}" data-ho-id="${escH(String(h.id||''))}"${opens?` role="button" tabindex="0" data-dact="hoOpen" data-darg="${escH(h.id)}" aria-label="${escH(T('Open {0}').replace('{0}', h.title||''))}"`:''}>
      <div class="ho-h">
        <span class="ho-dir ${dir}">${escH(T(_hoDirLabel(h,dir)))}</span>
        <span class="ho-to">${dir==='in'?(escH(T('from'))+' <span data-no-i18n>'+(h.from?escH(h.from):escH(T('someone')))+'</span>'):(escH(T('to'))+' <span data-no-i18n>'+escH(h.to)+'</span>')}</span>
        <span class="ho-kind">${escH(kind)}</span>
        <span class="ho-when" data-no-i18n${last?' title="'+escH(new Date(last).toLocaleString(_loc()))+'"':''}>${escH(last?_hoDay(last):(h.when||''))}</span>
        ${_hoStatusOf(h,dir)}
      </div>
      <div class="ho-t" data-no-i18n>${escH(h.title)}</div>
      ${h.item?_hoWorkCardHTML(h.item, h.id):''}
      ${dir==='out'&&h.manifest&&h.status!=='done'?`<p class="ho-manifest">${escH(h.manifest)}</p>`:''}
      ${h.context?`<div class="ho-ctx" data-no-i18n>${escH(_hoExcerpt(h.context))}</div>`:''}
      ${h.status==='done'?`<div class="ho-res"><div class="ho-res-h">${escH(dir==='in'?T('You marked it done'):T('Marked done by {0}').replace('{0}', h.to||T('them')))}${h.doneAt?' · '+escH(_hoDay(h.doneAt)):''}</div>${h.resolution?`<blockquote class="ho-res-note" data-no-i18n>${escH(h.resolution)}</blockquote>`:`<div class="ho-res-none">${escH(T('No note on how.'))}</div>`}${dir==='out'&&h.item?`<div class="ho-res-more">${escH(T('Press it to see what they added.'))}</div>`:''}</div>`:''}
      ${hist?`<ul class="ho-hist" aria-label="${escH(T('Earlier'))}">${hist}</ul>`:''}
      ${dir==='in'&&h.status!=='done'?`<div class="ho-act"><button class="btn bs" data-dact="hoDone" data-darg="${escH(h.id)}">${escH(T('Mark as done'))}</button></div>`
        :dir==='in'&&h.status==='done'?`<div class="ho-act"><button class="btn bs" data-dact="hoReopen" data-darg="${escH(h.id)}">${escH(T('Reopen'))}</button></div>`
        :dir==='out'&&_HO_UNSENT.indexOf(h.status)>=0?`<div class="ho-act"><button class="btn bs" data-dact="hoResend" data-darg="${escH(h.id)}">${escH(T('Send again'))}</button></div>`
        :dir==='out'&&h.item&&h.status!=='sending'?`<div class="ho-act"><button class="btn bs" data-dact="hoAsSent" data-darg="${escH(h.id)}">${escH(T('As it was sent'))}</button></div>`:''}
    </div>`;
}
function renderHandoffView(){
  const vc=$('vc'); if(!vc) return;
  const fresh = _hoIn().filter(h => h.status !== 'done').length;
  /* SEE MY HANDOFFS BESIDE THE TITLE (Build 26 audit A089, A090): the list was
     under the form, below the bottom of every screen measured. It is its own
     screen now, a press away from the top. */
  vc.innerHTML=`<div class="sv fi"><div class="vi ho-page">
      <div class="ho-top">
        <div><h2 id="ho-h" tabindex="-1">Handoff</h2></div>
        <button type="button" class="btn bs ho-see" data-dact="setTab" data-darg="handoffs">${escH(T('See my handoffs'))}${fresh ? ` <span class="cw-badge">${fresh}</span>` : ''}</button>
      </div>
      <p class="vsub">${escH(T('Send a chat, a design or a project to someone, with a note. They pick it up in AMV and send it back.'))}</p>
      <div class="ho-sec ho-new" id="ho-new">
        <h3>Hand something off</h3>
        <div class="ho-form">
          <div><label class="lbl" for="ho-title">What are you handing off?</label>
            <input id="ho-title" class="ho-in" placeholder="e.g. Finish the Q3 report intro"></div>
          <div><label class="lbl" for="ho-ctx">${escH(T('The work'))}</label>
            <div id="ho-work">${S._hoPulled?_hoWorkCardHTML(S._hoPulled, '', true):''}</div>
            <p id="ho-manifest" class="ho-manifest" aria-live="polite" hidden></p>
            <textarea id="ho-ctx" class="ho-in ho-area" aria-describedby="ho-ctx-help" placeholder="${escH(T('Notes for them - or paste the draft, code, data or thread'))}"></textarea>
            <div class="ho-pull">
              <button class="btn bs" data-dact="_hoPickChat">Pull in your work…</button>
              <span>${escH(T('a conversation, a design, a project or some code - it goes across as itself, and opens in AMV for them'))}</span></div>
            <div id="ho-ctx-help" class="ho-help">${escH(T('Anything they need to carry on.'))}</div></div>
          <div><label class="lbl" for="ho-to">Hand off to</label>
            <input id="ho-to" class="ho-in" placeholder="teammate@email.com - or type: crew"></div>
          <p id="ho-sum" class="ho-help" role="status" aria-live="polite" hidden></p>
          <button class="btn bp" data-dact="hoSend" style="align-self:flex-start">Send handoff</button>
        </div>
      </div>
    </div></div>`;
  try{ on($('ho-to'),'input',_hoShowManifest); on($('ho-title'),'input',_hoShowSum); _hoShowManifest(); }catch(e){}
  _hoDraftWire();
}
/* MY HANDOFFS (Build 26 audit A090-A096). Its own screen and address.
   Received is everything sent to you; To do and Done divide it; Sent is what
   you sent. To do opens first while something is unfinished, and a tab you
   chose is remembered. A list that could not be fetched says so and offers
   Try again - it never reads as everything being finished. */
const HO_INBOX_TABS = [['received','Received'],['todo','To do'],['done','Done'],['sent','Sent']];
function renderHandoffInbox(){
  const vc=$('vc'); if(!vc) return;
  /* Unfinished first, then done, each newest first (owner, Dec 9 and 13). */
  const byNew=(a,b)=>((a.status==='done')-(b.status==='done')) || (_hoLast(b)-_hoLast(a));
  const inb=_hoIn().slice().sort(byNew), out=_hoOut().slice().sort(byNew);
  const lists={ received:inb, todo:inb.filter(h=>h.status!=='done'), done:inb.filter(h=>h.status==='done'), sent:out };
  let tab = S._hoInbox || loadStr('amv_ho_inbox') || '';
  if(!lists[tab]) tab = lists.todo.length ? 'todo' : 'received';
  S._hoInbox = tab;
  const empty={ received:'Nothing has been handed to you yet.', todo:'Nothing handed to you is waiting.', done:'Nothing handed to you is done yet.', sent:'You have not handed anything off yet.' };
  const err = S._hoSyncErr, list = lists[tab];
  const tabs = HO_INBOX_TABS.map(([k,label]) => `<button type="button" role="tab" class="ho-tab" id="ho-tab-${k}" data-dact="hoInboxTab" data-darg="${k}" aria-selected="${tab===k}" aria-controls="ho-panel" tabindex="${tab===k?0:-1}">${escH(T(label))} <span class="cw-badge">${lists[k].length}</span></button>`).join('');
  const body = err && !list.length
    ? `<div class="ho-err" role="alert"><p>${escH(T('Your handoffs could not be loaded just now, so this list may not be complete.'))}</p><button type="button" class="btn bs" data-dact="hoInboxRetry">${escH(T('Try again'))}</button></div>`
    : (err ? `<p class="ho-err-line" role="status">${escH(T('Your handoffs could not be refreshed just now - this is what this device last had.'))} <button type="button" class="mc-sec-link" data-dact="hoInboxRetry">${escH(T('Try again'))}</button></p>` : '')
      + (list.length ? list.map(h => _hoCard(h, tab==='sent'?'out':'in')).join('') : `<div class="cw-empty">${escH(T(empty[tab]))}</div>`);
  vc.innerHTML=`<div class="sv fi"><div class="vi ho-page">
      <div class="ho-top">
        <div><h2 id="ho-inbox-h" tabindex="-1">${escH(T('My handoffs'))}</h2></div>
        <button type="button" class="btn bs ho-see" data-dact="setTab" data-darg="handoff">${escH(T('Hand something off'))}</button>
      </div>
      <div class="ho-tabs" role="tablist" aria-label="${escH(T('My handoffs'))}">${tabs}</div>
      <div id="ho-panel" role="tabpanel" aria-labelledby="ho-tab-${tab}">${body}</div>
    </div></div>`;
  try{ $('ho-panel').closest('.ho-page').querySelector('.ho-tabs').addEventListener('keydown', (e) => {
    if(e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; e.preventDefault();
    const ks = HO_INBOX_TABS.map(x => x[0]), i = ks.indexOf(S._hoInbox);
    hoInboxTab(ks[(i + (e.key === 'ArrowRight' ? 1 : ks.length - 1)) % ks.length]);
  }); }catch(e){}
}
/* Whichever Handoff screen is open is the one redrawn - the form is never
   drawn over My handoffs. */
function _hoRedraw(){ if(S.tab === 'handoffs') renderHandoffInbox(); else if(S.tab === 'handoff') renderHandoffView(); }
function hoInboxTab(k){
  S._hoInbox = k; try{ saveStr('amv_ho_inbox', k); }catch(e){}
  renderHandoffInbox();
  try{ const b=$('ho-tab-' + k); if(b) b.focus({ preventScroll:true }); }catch(e){}
}
async function hoInboxRetry(){ await _hoSyncNow(); renderHandoffInbox(); }
async function hoReopen(id){
  const b=document.querySelector('.ho-card[data-ho-id="'+(window.CSS&&CSS.escape?CSS.escape(String(id)):String(id))+'"] [data-dact="hoReopen"]');
  if(b){ b.disabled=true; }
  if(window.AMV_API && AMV_API.live){
    try{ await AMV_API.actHandoff(id,'reopen'); }
    catch(e){ if(b) b.disabled=false; toast(T('That was NOT reopened - it is still done for both of you. Try again.')+(e&&e.message?' ('+e.message+')':''),'error',7000); return; }
  }
  const re=(x)=>{ if(!x || x.id!==id || x.status!=='done') return x; const { doneAt, resolution, ...rest } = x; const now=Date.now();
    return Object.assign(rest, { status:'seen', reopenedAt:now, history:(Array.isArray(x.history)?x.history:[]).concat([{ doneAt:+doneAt||0, resolution:resolution||'', reopenedAt:now }]).slice(-10) }); };
  _hoSaveIn(_hoIn().map(re));
  toast(T('Reopened - it is back in To do.'),'info',3000);
  _hoRedraw();
}
/* MARK AS DONE FROM THE WORK ITSELF (Build 26 audit A102). A chat, project
   or design handed to you, opened and not yet done, carries one small bar:
   who it is from, and Mark as done. Opening it is never completing it. The
   bar follows what is open - another chat, another tab, or done, and it goes. */
function _hoOpenRec(){
  try{
    if(S.tab === 'chat') return (S.convs || []).find(c => c && c.id === S.cur && c.ho) || null;
    if(S.tab === 'script' || S.tab === 'studio'){
      const id = _activeSession[S.tab === 'studio' ? 'studio' : _wsKind('script')];
      return id ? ((typeof _SESSIONS !== 'undefined' && _SESSIONS) || []).find(x => x && x.id === id && x.ho) || null : null;
    }
  }catch(e){}
  return null;
}
function _hoBarSync(){
  const rec = _hoOpenRec(), h = rec && rec.ho && rec.ho.role === 'to' ? _hoIn().find(x => x && x.id === rec.ho.id) : null;
  let bar = document.getElementById('ho-bar');
  if(!h || h.status === 'done'){ if(bar) bar.remove(); return; }
  if(bar && bar.dataset.id === String(h.id)) return;
  if(bar) bar.remove();
  bar = document.createElement('div'); bar.id = 'ho-bar'; bar.className = 'ho-bar'; bar.dataset.id = String(h.id);
  bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', T('Handed to you'));
  const t = document.createElement('span'); t.className = 'ho-bar-t'; t.textContent = T('From {0}').replace('{0}', h.from || T('someone'));
  const b = document.createElement('button'); b.type = 'button'; b.className = 'btn bs ho-bar-b'; b.dataset.dact = 'hoBarDone'; b.textContent = T('Mark as done');
  bar.append(t, b);
  document.body.appendChild(bar);
}
async function hoBarDone(){
  const bar = $('ho-bar'); if(!bar) return;
  const b = bar.querySelector('button'); if(b){ b.disabled = true; b.textContent = T('Marking as done…'); }
  await _hoDoneNow(bar.dataset.id, '');
  const left = _hoIn().find(x => x && String(x.id) === bar.dataset.id);
  if(left && left.status !== 'done' && b){ b.disabled = false; b.textContent = T('Mark as done'); }
  _hoBarSync();
}
let _hoBarQ = 0;
try{ new MutationObserver(() => { if(_hoBarQ) return; _hoBarQ = requestAnimationFrame(() => { _hoBarQ = 0; _hoBarSync(); }); })
  .observe(document.getElementById('vc') || document.body, { childList: true, subtree: true }); }catch(e){}
setTimeout(_hoBarSync, 0);
window.hoBarDone = hoBarDone; window._hoBarSync = _hoBarSync;
window.renderHandoffInbox=renderHandoffInbox; window.hoInboxTab=hoInboxTab; window.hoInboxRetry=hoInboxRetry; window.hoReopen=hoReopen;
/* AN UNSENT HANDOFF WAITS FOR YOU (Build 24 audit A45). Leaving for Chat and
   coming back emptied the title, the notes and who it was for. They are kept
   as they are typed - for this account only, through the same per-account
   storage the chat box's drafts use - put back whenever the form is drawn
   again, and cleared once the handoff is sent. */
const HO_DRAFT = 'amv_ho_draft';
function _hoDraftWire(){
  let d = {}; try{ d = JSON.parse(loadStr(HO_DRAFT) || '{}') || {}; }catch(e){}
  const f = { title: $('ho-title'), ctx: $('ho-ctx'), to: $('ho-to') };
  for(const k in f){ const el = f[k]; if(!el) continue;
    if(!el.value && typeof d[k] === 'string') el.value = d[k];
    on(el, 'input', () => { _hoFieldOk(el); const o = {}; for(const j in f) if(f[j]) o[j] = f[j].value; saveStr(HO_DRAFT, (o.title || o.ctx || o.to) ? JSON.stringify(o) : ''); });
  }
  try{ _hoShowManifest(); }catch(e){}
}
/* A missing field says so beside itself, is marked invalid, and gets the
   focus - not a passing toast with focus left on the heading (A46). */
function _hoFieldErr(el, msg){
  if(!el) return; el.setAttribute('aria-invalid', 'true');
  let p = document.getElementById(el.id + '-err');
  if(!p){ p = document.createElement('p'); p.id = el.id + '-err'; p.className = 'ho-err'; el.insertAdjacentElement('afterend', p); }
  p.textContent = msg; el.setAttribute('aria-describedby', p.id); el.focus();
}
function _hoFieldOk(el){
  if(!el || el.getAttribute('aria-invalid') !== 'true') return;
  el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby');
  const p = document.getElementById(el.id + '-err'); if(p) p.remove();
}
/* What was just sent is shown where it now lives: the list under the form. */
/* Handoff in the sidebar always lands on Handoff itself, at the top - from
   work opened out of a handoff too (owner, Dec 13). The arrow keys move
   between the two tabs, as tabs do. And the look of the list, the tabs and
   the loader, in this screen's own file. */
;(function(){
  if(window._hoChrome) return; window._hoChrome = true;
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('#sb [data-tab="handoff"], [data-stab="handoff"]'); if(b){ S._hoView = 'new'; } }, true);
  document.addEventListener('keydown', (e) => {
    const c = e.target; if(c && c.classList && c.classList.contains('ho-opens') && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); c.click(); return; }
  });
  const st = document.createElement('style'); st.id = 'ho-css';
  st.textContent = `
.ho-page .ho-tab:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.ho-page .ho-list{margin-top:var(--sp-7);scroll-margin-top:var(--sp-4)}
.ho-page .ho-list>h3{margin:0}
.ho-page .ho-list>h3:focus{outline:none}
.ho-page .ho-tabs{display:flex;gap:var(--sp-1);margin:var(--sp-2) 0 var(--sp-4);border-bottom:1px solid var(--bd)}
.ho-page .ho-tab{display:inline-flex;align-items:center;gap:var(--sp-2);min-height:40px;padding:0 var(--sp-4);margin-bottom:-1px;border:0;border-bottom:2px solid transparent;background:none;color:var(--mu);font:inherit;font-size:var(--t-md);font-weight:500;cursor:pointer}
.ho-page .ho-tab[aria-selected="true"]{color:var(--tx);border-bottom-color:var(--tx)}
.ho-page .ho-tab:hover{color:var(--tx)}
.ho-page #ho-g-in-done .ho-card.is-done{opacity:.6}
.ho-page .ho-card.ho-opens{cursor:pointer;transition:border-color .12s,background-color .12s}
.ho-page .ho-card.ho-opens:hover{border-color:var(--bdl);background:var(--s2)}
.ho-page .ho-card.ho-opens:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.ho-page .ho-res-more{margin-top:var(--sp-1);color:var(--mu);font-size:var(--t-sm)}
.ho-page .ho-status-open{color:var(--tx)}
/* The tabs are big enough to press on any screen (the touch rule above this
   one was never closed, so it never applied). */
.ho-page .ho-tab{min-height:44px}
.ho-page .ho-tabs{flex-wrap:wrap}
.ho-page .ho-top{display:flex;align-items:center;justify-content:space-between;gap:var(--sp-3);flex-wrap:wrap}
.ho-page .ho-see{min-height:44px}
.ho-page .ho-kind{font-size:var(--t-xs);color:var(--mu);border:1px solid var(--bd);border-radius:var(--r-pill);padding:1px 8px}
.ho-page .ho-hist{margin:var(--sp-2) 0 0;padding-inline-start:var(--sp-4);color:var(--mu);font-size:var(--t-sm)}
.ho-page .ho-err{padding:var(--sp-4);border:1px solid var(--bd);border-radius:var(--r-md);display:flex;gap:var(--sp-3);align-items:center;flex-wrap:wrap}
.ho-page .ho-err p{margin:0}
.ho-page .ho-err-line{color:var(--mu);font-size:var(--t-sm);margin:0 0 var(--sp-3)}
.ho-bar{position:fixed;top:calc(var(--nav-h,56px) + 8px);left:50%;transform:translateX(-50%);z-index:40;display:flex;align-items:center;gap:var(--sp-3);max-width:calc(100vw - 32px);padding-block:4px;padding-inline:var(--sp-4) 4px;border:1px solid var(--bd);border-radius:var(--r-pill);background:var(--s1);box-shadow:var(--sh-md);font-size:var(--t-sm);color:var(--tx)}
.ho-bar-t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ho-bar .ho-bar-b{flex:none;min-height:44px;border-radius:var(--r-pill)}
/* On a phone the four tabs sit two by two, in even columns. */
@media (max-width:520px){.ho-page .ho-tabs{display:grid;grid-template-columns:1fr 1fr;gap:0}.ho-page .ho-tab{justify-content:center;padding:0 var(--sp-2)}}
`;
  document.head.appendChild(st);
})();
/* Pick ANY of your chats to hand off (not just the last one). Selecting one
   pulls its content into the handoff and remembers which conversation it is, so
   whoever opens the handoff continues on that same chat. */
/* ONE ACCOUNT OF WHAT GOES, FOR EVERY DESTINATION (Build 21 audit AMV21-53).
   A person was sent every message with each file replaced by a marker; Crew
   was sent the last 20 as text with the file silently gone. Both now take the
   same messages (_hoChatMsgs) with the same named markers, and the manifest
   below - which messages, which files stay behind, where to resume - is shown
   before sending, saved on the sent record, and heads the text Crew reads. */
const _HO_CREW_CHARS = 6500;
/* What one Crew job may carry: the server's own limit (CREW_DETAIL_MAX). */
const _HO_JOB_CHARS = 8000;
function _hoFileName(b, m){
  const n = b && (b.title || b.name || (b.source && b.source.filename));
  if(n) return String(n).slice(0, 120);
  const d = m && typeof m.d === 'string' ? m.d.match(/\[(?:PDF|File|Image|Picture)[^:\]]*:\s*([^\]]+)\]/i) : null;
  return d ? d[1].trim().slice(0, 120) : '';
}
function _hoMsgFiles(m){
  return Array.isArray(m && m.c) ? m.c.filter(b => b && (b.type === 'image' || b.type === 'document'))
    .map(b => ({ kind: b.type === 'image' ? 'picture' : 'file', name: _hoFileName(b, m) })) : [];
}
function _hoMarker(f){ return '[' + f.kind + (f.name ? ' "' + f.name + '"' : '') + ' not handed over]'; }
function _hoMsgPlain(m){
  if(typeof m.c === 'string') return m.c;
  if(!Array.isArray(m.c)) return typeof m.d === 'string' ? m.d : '';
  return m.c.map(b => !b ? '' : (b.type === 'image' || b.type === 'document') ? _hoMarker({ kind: b.type === 'image' ? 'picture' : 'file', name: _hoFileName(b, m) }) : (b.text || '')).filter(Boolean).join(' ');
}
/* What a destination receives from a chat. A person gets every message (the
   server refuses, and says so, past its size limit); Crew reads text, so it
   gets whole messages from the end up to _HO_CREW_CHARS and is told where
   that starts. */
function _hoConvPack(conv, dest){
  const msgs = _hoChatMsgs(conv);
  const lines = msgs.map((m, i) => '#' + (i + 1) + ' ' + (m.r === 'u' ? 'You: ' : 'AMV: ') + _hoMsgPlain(m));
  let from = 0;
  if(dest === 'crew'){ let n = 0; from = lines.length; while(from > 0 && n + lines[from - 1].length + 2 <= _HO_CREW_CHARS){ n += lines[from - 1].length + 2; from--; } if(from === lines.length && from > 0) from--; }
  const files = []; msgs.forEach((m, i) => _hoMsgFiles(m).forEach(f => files.push(Object.assign({ msg: i + 1 }, f))));
  return { total: msgs.length, from: from + 1, to: msgs.length, files, lines: lines.slice(from) };
}
function _hoManifestText(p, dest){
  if(!p || !p.total) return '';
  const who = dest === 'crew' ? T('Crew reads') : T('They get');
  const range = p.from === 1 ? T('all {0} messages').replace('{0}', p.total) : T('messages {0}-{1} of {2} (the earliest left out to fit)').replace('{0}', p.from).replace('{1}', p.to).replace('{2}', p.total);
  const left = p.files.length ? ' ' + T('Not handed over: {0} - files stay on your device; paste what matters into the notes.').replace('{0}', p.files.map(f => (f.name ? '"' + f.name + '"' : (f.kind === 'picture' ? T('a picture') : T('a file'))) + ' (#' + f.msg + ')').join(', ')) : '';
  return who + ' ' + range + '.' + left;
}
function _hoConvText(conv){
  const p = _hoConvPack(conv, 'crew');
  if(!p.total) return '';
  const last = p.lines[p.lines.length - 1] || '';
  return '[Handoff manifest] ' + _hoManifestText(p, 'crew') + '\n' +
    '[Resume point] Continue from message #' + p.to + ': ' + last.replace(/^#\d+ /, '').slice(0, 300) + '\n\n' +
    p.lines.join('\n\n');
}
/* The manifest for whatever is pulled in, for whoever is typed in "Hand off to". */
function _hoManifestFor(work, to){
  if(!work || work.kind !== 'chat') return '';
  const conv = _hoLocalByRef('chat', work.ref); if(!conv) return '';
  const dest = String(to || '').trim().toLowerCase() === 'crew' ? 'crew' : 'person';
  return _hoManifestText(_hoConvPack(conv, dest), dest);
}
function _hoShowManifest(){
  const el = $('ho-manifest');
  if(el){ const t = S._hoPulled ? _hoManifestFor(S._hoPulled, ($('ho-to') || {}).value) : ''; el.textContent = t; el.hidden = !t; }
  _hoShowSum();
}
/* WHO GETS WHAT, SAID BEFORE SEND (Build 26 A097). One line above the
   button, as the form is filled in: the recipient, the title, and the piece
   of work that goes with it - so a handoff is checked where it is sent, not
   discovered in Sent afterwards. Nothing is said until there is a valid
   recipient. */
function _hoShowSum(){
  const el = $('ho-sum'); if(!el) return;
  const to = String(($('ho-to') || {}).value || '').trim(), title = String(($('ho-title') || {}).value || '').trim();
  const ok = /^crew$/i.test(to) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to);
  if(!ok){ el.hidden = true; el.textContent = ''; return; }
  const who = /^crew$/i.test(to) ? T('Your Crew agent') : to;
  const w = S._hoPulled;
  const what = (title || T('Untitled')) + (w ? ' · ' + T(_HO_KIND[w.kind] || 'Work') + ': ' + (w.title || T('Untitled')) : '');
  el.textContent = T('{0} will get: {1}').replace('{0}', who).replace('{1}', what);
  el.hidden = false;
}
/* ============================================================
   AMV-103  HAND OFF THE ACTUAL WORK.

   Handoff's whole premise is "do not describe the work, hand over the work" -
   and it could only reach conversations. A design in Studio, a project in Dev, a
   script in Lab: all of it had to be copied out by hand and pasted back in,
   which is exactly the retyping the feature exists to avoid.

   Everything AMV saves as a session is now pullable, and each kind is turned
   into text the person on the other end can actually use: a design comes with
   its brief and its markup, a project with its file list and their contents, a
   script with the code and what was said about it.
   ============================================================ */
function _hoSessText(rec){
  const st=(rec&&rec.state)||{};
  const cap=(v,n)=>String(v||'').slice(0,n);
  if(rec.kind==='studio'){
    const arts=(st.artifacts||[]).filter(a=>a&&(a.html||a.brief));
    const a=arts.find(x=>x.id===st.activeId)||arts[0];
    if(!a) return '';
    return '[Design]\n'+
      (st.prompt?('What was asked for:\n'+cap(st.prompt,600)+'\n\n'):'')+
      (a.brief?('Brief:\n'+cap(a.brief,800)+'\n\n'):'')+
      (a.html?('Markup:\n'+cap(a.html,12000)):'');
  }
  if(rec.kind==='dev'){
    const files=Object.keys(st.project||{});
    const asked=(st.log||[]).filter(l=>l&&l.role==='user').slice(-4).map(l=>'- '+cap(l.text,200)).join('\n');
    const body=files.slice(0,12).map(f=>{
      const c=(st.project[f]&&st.project[f].content)||'';
      return '--- '+f+' ---\n'+cap(c,4000);
    }).join('\n\n');
    return '[App]\n'+
      (asked?('What was asked for:\n'+asked+'\n\n'):'')+
      (files.length?('Files ('+files.length+'):\n'+files.join(', ')+'\n\n'+body):cap(st.curCode,8000));
  }
  if(rec.kind==='lab'){
    const said=(st.chat||[]).slice(-4).map(m=>(m.role==='user'?'You: ':'AMV: ')+cap(m.text||m.content,200)).join('\n');
    return '[Code'+(st.lang?' - '+st.lang:'')+']\n'+
      (said?('What was discussed:\n'+said+'\n\n'):'')+
      'Code:\n'+cap(st.code,12000);
  }
  return '';
}

function _hoPickChat(){
  /* One picker for everything handable, grouped by what it is. Separate buttons
     per kind would have meant four buttons that are empty most of the time. */
  const convs=(S.convs||[]).filter(c=>c&&c.msgs&&c.msgs.length);
  const sess=((typeof _SESSIONS!=='undefined'&&_SESSIONS)||[])
    .filter(x=>x&&['studio','dev','lab'].indexOf(x.kind)>=0 && _hoSessText(x))
    .slice().sort((a,b)=>(b.updated||0)-(a.updated||0));

  if(!convs.length && !sess.length){
    toast(T('Nothing to hand off yet. Start a chat, a design, a project or some code first.'),'info',4500);
    return;
  }
  const r=$('ovr'); if(!r) return;

  const KIND={studio:'Design',dev:'Project',lab:'Code'};
  const chatRows=convs.map(c=>{
    const last=c.msgs[c.msgs.length-1];
    const prev=(typeof last.c==='string'?last.c:(Array.isArray(last.c)?last.c.map(x=>x&&x.text?x.text:'').join(' '):'')).replace(/\s+/g,' ').trim().slice(0,90);
    return '<button class="hopick-row" data-hopick="'+escH(c.id)+'"><div class="hopick-t">'+escH(c.title||T('Untitled chat'))+'</div><div class="hopick-p">'+escH(prev||T('(no messages)'))+'</div></button>';
  }).join('');
  const sessRows=sess.map(x=>{
    const prev=_hoSessText(x).replace(/\s+/g,' ').replace(/^\[[^\]]*\]\s*/,'').trim().slice(0,90);
    return '<button class="hopick-row" data-hosess="'+escH(x.id)+'">'+
      '<div class="hopick-t"><span class="hopick-kind">'+escH(T(KIND[x.kind]||x.kind))+'</span>'+escH(x.title||T('Untitled'))+'</div>'+
      '<div class="hopick-p">'+escH(prev||T('(empty)'))+'</div></button>';
  }).join('');

  r.innerHTML='<div class="ov" id="hopick-bg"><div class="ob hopick-modal" style="max-width:520px">'+
    '<button class="oc" data-dact="closeOvr" aria-label="'+escH(T('Close'))+'">×</button>'+
    '<h2 style="margin:0 0 4px">'+escH(T('Pull in your work'))+'</h2>'+
    '<p style="font-size:var(--t-sm);color:var(--mu);margin:0 0 14px">'+escH(T('A conversation, a design, a project or some code. The actual content comes across, not a description of it.'))+'</p>'+
    (sessRows?'<div class="hopick-h">'+escH(T('Designs, projects and code'))+'</div><div class="hopick-list">'+sessRows+'</div>':'')+
    (chatRows?'<div class="hopick-h">'+escH(T('Conversations'))+'</div><div class="hopick-list">'+chatRows+'</div>':'')+
    '</div></div>';
  onBackdrop($('hopick-bg'),closeOvr);
  r.querySelectorAll('[data-hopick]').forEach(b=>on(b,'click',()=>{ _hoPullConv(b.dataset.hopick); closeOvr(); }));
  r.querySelectorAll('[data-hosess]').forEach(b=>on(b,'click',()=>{ _hoPullSession(b.dataset.hosess); closeOvr(); }));
}

/* PULLED IN AS ITSELF (owner, Nov 24: "it doesn't just pull in text ... it
   pulls in a link, so when you click it it goes on the chat"). Pulling a chat
   or a design attaches it to the handoff as a card; sending stores it once on
   the server, shared by exactly the two people, and each side opens it as the
   real thing. The notes box stays for what they need to know. */
function _hoPullSession(id){
  const rec=((typeof _SESSIONS!=='undefined'&&_SESSIONS)||[]).find(x=>x&&x.id===id);
  if(!rec){ toast(T('That work could not be found.'),'error'); return; }
  if(!_hoSessText(rec)){ toast(T('There is nothing in that yet.'),'info'); return; }
  S._hoPulled={ kind:rec.kind, ref:rec.id, title:rec.title||T('Untitled') };
  _hoShowPulled();
  if($('ho-title') && !$('ho-title').value) $('ho-title').value=rec.title||T('Continue this work');
  toast(T('Attached “{0}”').replace('{0}', () => rec.title||T('Untitled')),'success');
}
try{ window._hoPullSession=_hoPullSession; window._hoSessText=_hoSessText; }catch(e){}
function _hoPullConv(convId){
  const conv=(S.convs||[]).find(c=>c.id===convId); if(!conv){ toast(T('That work could not be found.'),'error'); return; }
  S._hoPulled={ kind:'chat', ref:convId, title:conv.title||T('Chat') };
  _hoShowPulled();
  if($('ho-title') && !$('ho-title').value) $('ho-title').value=conv.title||T('Continue this conversation');
  toast(T('Attached “{0}”').replace('{0}', () => conv.title||T('Chat')),'success');
}
function _hoShowPulled(){
  const w=$('ho-work'); if(!w) return;
  w.innerHTML=S._hoPulled?_hoWorkCardHTML(S._hoPulled,'',true):'';
  _hoShowManifest();
}
function hoUnpull(){ S._hoPulled=null; _hoShowPulled(); }
window.hoUnpull=hoUnpull;
window._hoPickChat=_hoPickChat; window._hoPullConv=_hoPullConv;
/* Pull the most recent conversation's content into the handoff context, so a
   user can hand off real work - not just retype notes. */
/* hoFromChat lived here, exported and referenced by nothing. */

/* Update one sent handoff in place. */
function _hoSetStatus(id, status){
  const out=_hoOut(); const rec=out.find(x=>x.id===id);
  if(rec){ rec.status=status; _hoSaveOut(out); }
  return rec;
}
/* The delivery itself. Returns the status the record should now carry, so the
   caller never has to guess whether it arrived. */
async function _hoDeliver(rec){
  if(!(window.AMV_API && AMV_API.live)) return { status:'not_sent', code:'needs_service' };
  /* The work, read from where it lives NOW - a retry sends what is there at
     the retry, not a copy frozen when the first attempt failed. */
  if(rec.work && !(await _hoLoad(rec.work.kind, _hoLocalByRef(rec.work.kind, rec.work.ref)))) return { status:'failed', error:T('This project’s files are not on this device. Hand it over from the device that has them.') };
  const work = rec.work ? _hoWorkData(rec.work) : null;
  if(rec.work && !work) return { status:'failed', error:T('The attached work is no longer on this device.') };
  try{
    /* The same key on every try of this send, so a retry after a lost answer
       is the same handoff on the server, never a second one (AMV21-92). */
    const d = await AMV_API.createHandoff({ title:rec.title, context:rec.context, to:rec.to, key: rec.key || String(rec.id).replace(/[^A-Za-z0-9_-]/g,'').slice(0,64),
      ...(work ? { item:{ kind:rec.work.kind, title:rec.work.title, data:work } } : {}) });
    /* Your own copy is now linked to the shared one: what they do comes back
       to it, and what you do goes to them. */
    if(work && d && d.id) _hoLink(rec.work, d.id, 1, 'from');
    return { status:'waiting', id:d && d.id };
  }catch(e){ return { status:'failed', error:(e&&e.message)||'' }; }
}

/* One send at a time. The button stays on screen while the request is in
   flight, and a second click would hand the same work over twice. */
let _HO_SENDING=false;
/* A recipient is crew or one email address; anything else would be sent nowhere. */
function _hoToOk(to){ to=String(to||'').trim(); return /^crew$/i.test(to) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to); }
async function hoSend(){
  if(_HO_SENDING) return;
  const t=($('ho-title')||{}).value, ctx=($('ho-ctx')||{}).value, to=($('ho-to')||{}).value;
  if(!t||!t.trim()){ _hoFieldErr($('ho-title'), T('Add a title for the handoff')); return; }
  if(!to||!to.trim()){ _hoFieldErr($('ho-to'), T('Who are you handing off to? An email address, or crew.')); return; }
  /* An address, or crew - nothing else is saved as a recipient (customer
     test 67, Dec 20): "not an email" was kept as one, waiting to be sent. */
  if(!_hoToOk(to)){ _hoFieldErr($('ho-to'), T('That is not an email address. Type one, or crew.')); return; }
  const work=S._hoPulled||null;
  const _k='h'+Date.now().toString(36)+_rid(8);
  const rec={ id:_k, key:_k, title:t.trim(), context:(ctx||'').trim(), to:to.trim(),
    from:(S.user&&S.user.email)||'you', when:new Date().toLocaleDateString(_loc()), at:Date.now(), status:'sending',
    ...(work ? { work:{ kind:work.kind, ref:work.ref, title:work.title }, item:{ kind:work.kind, title:work.title } } : {}) };
  if(work){ const mf=_hoManifestFor(work, to); if(mf) rec.manifest=mf; }
  const cleared=()=>{ try{ S._hoPulled=null; }catch(e){} saveStr(HO_DRAFT, ''); };
  /* HANDED TO CREW MEANS CREW IS WORKING ON IT (Dec 22). This put a card in
     "Needs your approval" and said "Handed off to your Crew agent" - nothing ever
     read it, approving it did nothing, and the next look at the server's list
     removed it. It is a one-time job on AMV's servers now, the same as one typed
     into Crew. Until the server has it, nothing leaves the form. */
  if(to.trim().toLowerCase()==='crew'){
    if(!(S.user&&S.user.email)){ toast(T('Sign in to hand work to Crew. It runs on AMV\u2019s servers.'),'info',6000); return; }
    let txt='';
    /* An agent reads text, so the attached work goes to it as text. */
    if(work){ await _hoLoad(work.kind, _hoLocalByRef(work.kind, work.ref)); txt=_hoWorkText(work); }
    const goal=[rec.title, rec.context, txt].filter(Boolean).join('\n\n');
    if(goal.length>_HO_JOB_CHARS){ toast(_tf('That is {0} characters, and Crew takes up to {1} at a time. Hand over less, or shorten the notes.', goal.length.toLocaleString(_pageLang()), _HO_JOB_CHARS.toLocaleString(_pageLang())),'error',9000); return; }
    _HO_SENDING=true;
    let res; try{ res=await _mcScheduleServer({ goal, freq:'once', firstRunAt:Date.now(), approval:'auto', notify:'app' }); }finally{ _HO_SENDING=false; }
    if(!res.ok){
      toast((res.code!=='needs_service' && _whySaid(res.error).trim()) || T('Crew could not take it just now, so nothing was handed over. Everything is still in the form.'),'error',9000);
      return;
    }
    cleared();
    rec.status='crew'; rec.job=res.id||''; if(txt) rec.context=(rec.context?rec.context+'\n\n':'')+txt;
    const out=_hoOut(); out.unshift(rec); _hoSaveOut(out);
    try{ _crewSynced(); }catch(e){}
    toast(T('Crew is working on it. The result arrives in Crew.'),'success',6000);
    S._hoInbox='sent'; S._hoNoSync=true; setTab('handoffs');
    return;
  }
  cleared();

  /* Saved BEFORE the attempt, so the work somebody just pasted survives a
     failure, and updated after with what actually happened. It used to say
     "Handoff sent to <person>" unconditionally - with the server call fired and
     forgotten, and with no backend connected nothing was delivered at all. The
     one thing a handoff must never do is tell you the baton was passed when
     nobody has it. */
  const out=_hoOut(); out.unshift(rec); _hoSaveOut(out);
  /* Shown where it now lives, so its status - sending, then sent or not - is
     in front of the person who just sent it. */
  S._hoInbox='sent'; S._hoNoSync=true; setTab('handoffs');

  _HO_SENDING=true; journey('handoff');
  let r;
  try{ r=await _hoDeliver(rec); }finally{ _HO_SENDING=false; }
  journey('handoff', r.status==='waiting' ? 'ok' : 'fail');
  _hoSetStatus(rec.id, r.status);
  if(r.id){ const o=_hoOut(); const x=o.find(y=>y.id===rec.id); if(x){ x.id=r.id; _hoSaveOut(o); } }
  _hoRedraw();

  if(r.status==='waiting'){ toast(_tf('Handoff sent to {0}', rec.to),'success'); }
  else if(r.code==='needs_service'){
    toast(_tf('Saved here, but not delivered - handing work to another person needs the AMV backend connected. Nothing was sent to {0}.', rec.to),'info',7000);
  } else {
    toast(T('That handoff was NOT delivered. It is saved here - use Send again when you are back online.')+_whySaid(r.error),'error',7000);
  }
}
/* Retry a handoff that never left. */
async function hoResend(id){
  const rec=_hoOut().find(x=>x.id===id); if(!rec) return;
  _hoSetStatus(id,'sending'); _hoRedraw();
  const r=await _hoDeliver(rec);
  _hoSetStatus(id, r.status);
  /* Linked to the server's copy once it arrives, as a first send is. */
  if(r.id){ const o=_hoOut(); const x=o.find(y=>y.id===id); if(x){ x.id=r.id; _hoSaveOut(o); } }
  _hoRedraw();
  if(r.status==='waiting') toast(_tf('Handoff sent to {0}', rec.to),'success');
  else if(r.code==='needs_service') toast(T('AMV is still not connected to a server, so nothing was sent.'),'info',5000);
  else toast(T('Still not delivered.')+_whySaid(r.error),'error',6000);
}
window.hoResend=hoResend;
/* Opening something handed to you tells the sender it was opened (Dec 9):
   nothing called the server's "seen" before, so "Opened" could never show. */
function _hoMarkOpened(id){
  const h=_hoIn().find(x=>x.id===id); if(!h || h.status==='done' || h.openedAt) return;
  _hoSaveIn(_hoIn().map(x=>x && x.id===id ? Object.assign({}, x, { status:'seen', openedAt:Date.now() }) : x));
  if(window.AMV_API && AMV_API.live) Promise.resolve(AMV_API.actHandoff(id,'seen')).catch(e=>console.warn('[AMV] could not tell the sender this was opened', e));
}
function hoOpen(id){
  _hoMarkOpened(id);
  /* Work that came with it opens as itself - for whoever received it, and
     for whoever sent it, to see what came back. */
  const hw=_hoIn().find(x=>x.id===id) || _hoOut().find(x=>x.id===id);
  if(hw && hw.item){ _hoOpenItem(id); return; }
  const h=_hoIn().find(x=>x.id===id);
  // If the handoff points at a real conversation you have, continue on that
  // SAME chat instead of starting a new one.
  if(h && h.convId && typeof loadConv==='function'){
    const conv=(S.convs||[]).find(c=>c.id===h.convId);
    if(conv){ loadConv(h.convId); toast(T('Continuing on the same chat'),'success'); return; }
  }
  setTab('chat'); setTimeout(()=>{ const ta=$('mta'); if(ta&&h){ ta.value=_tf('Continuing a handoff: {0}', h.title)+'\n\n'+(h.context||''); ta.focus(); } },120);
}
/* Marking one done tells the SENDER it is finished. Fired and forgotten, a
   failed call left it gone from this inbox and still showing as waiting on the
   other person's screen, with nothing to say so. */
/* MARK DONE ANSWERS AT ONCE AND STAYS DONE (owner, Dec 9: "it has a delay
   and it doesn't actually mark done"). It waited on the server with nothing
   on screen, then deleted the card - and the next sync brought it back from
   the server's list, where it is kept as done, still offering Mark done. Now
   the button says it is working the moment it is pressed, the card is set to
   Done (kept, so the history stays), and a refusal puts it back as it was. */
/* Mark done asks, in the card, how it was resolved - one optional line the
   sender will read under "Resolved" (Dec 9) - and Enter or Done sends it. */
function hoDone(id){
  const card=document.querySelector('.ho-card[data-ho-id="'+(window.CSS&&CSS.escape?CSS.escape(String(id)):String(id))+'"]');
  if(!card || card.querySelector('.ho-done-row')) return _hoDoneNow(id, '');
  const row=document.createElement('div'); row.className='ho-done-row';
  const inp=document.createElement('input'); inp.className='ho-in'; inp.maxLength=500; inp.placeholder=T('How was it resolved? (optional)'); inp.setAttribute('aria-label', T('How was it resolved? (optional)'));
  const go=document.createElement('button'); go.className='btn bp'; go.type='button'; go.textContent=T('Mark as done');
  const no=document.createElement('button'); no.className='btn bs'; no.type='button'; no.textContent=T('Cancel');
  go.onclick=()=>{ row.remove(); _hoDoneNow(id, inp.value); };
  no.onclick=()=>{ row.remove(); const b=card.querySelector('[data-dact="hoDone"]'); if(b) b.focus(); };
  inp.addEventListener('keydown', e=>{ if(e.key==='Enter'){ e.preventDefault(); go.click(); } else if(e.key==='Escape'){ no.click(); } });
  /* Typing in the note, or pressing its buttons, is not a press on the card. */
  row.addEventListener('click', e=>e.stopPropagation());
  row.append(inp, go, no); card.querySelector('.ho-act').after(row); inp.focus();
}
async function _hoDoneNow(id, note){
  note=String(note||'').trim().slice(0,500);
  const b=document.querySelector('.ho-card[data-ho-id="'+(window.CSS&&CSS.escape?CSS.escape(String(id)):String(id))+'"] [data-dact="hoDone"]');
  if(b){ b.disabled=true; b.textContent=T('Marking as done…'); }
  let res = { ok:false, code:'needs_service' };
  if(window.AMV_API && AMV_API.live){
    try{ await AMV_API.actHandoff(id,'done',note); res = { ok:true }; }
    catch(e){ res = { ok:false, code:'failed', error:(e&&e.message)||'' }; }
  }
  if(!res.ok && res.code==='failed'){
    if(b){ b.disabled=false; b.textContent=T('Mark as done'); }
    toast(T('That was NOT marked done - whoever sent it still sees it as to do. Try again.')+_whySaid(res.error),'error',7000);
    return;
  }
  const fin=Object.assign({ status:'done', doneAt:Date.now() }, note?{ resolution:note }:{});
  _hoSaveIn(_hoIn().map(x=>x && x.id===id ? Object.assign({}, x, fin) : x));
  /* Handed to yourself: the sent copy on this device says done at once,
     without waiting for the next sync to bring the server's word back. */
  if(res.ok){ const o=_hoOut(); if(o.some(x=>x && x.id===id)) _hoSaveOut(o.map(x=>x && x.id===id ? Object.assign({}, x, fin) : x)); }
  toast(res.ok ? T('Marked as done')
              : T('Marked as done here. Whoever sent it will see that once AMV is connected to a server.'),
        'info', res.ok?2500:6000);
  _hoRedraw();
}
window.hoSend=hoSend;window.hoOpen=hoOpen;window.hoDone=hoDone;


/* ============================================================
   HANDED-OVER WORK, LIVE ON BOTH SIDES (owner, Nov 24).

   A handoff with work attached stores it once on the server (hoitem,
   26-crew-sync.js), shared by the sender and the recipient only. Each side
   holds an ordinary chat or design on their own device, linked to that copy
   by `ho = { id, v, role, sig }`:
     · opening it (from the card, or by opening the chat) fetches the copy and
       brings in what the other person added;
     · a change saves back a moment later, as version v+1 on top of v;
     · if the other person saved first, the save is refused with their copy -
       a chat is merged by message (both people's messages kept, in order) and
       saved again; a design or code takes their newer version, and yours is
       kept beside it as "your version", so nothing is lost without a word.
   ============================================================ */
const _HO_KIND = { chat:'Chat', studio:'Design', dev:'Project', lab:'Code' };
const _HO_ICON = { chat:'default', studio:'palette', dev:'app', lab:'code' };
function _hoWorkCardHTML(item, hid, removable){
  const k = (item && item.kind) || 'chat';
  const ic = k === 'chat'
    ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>'
    : _lineIcon(_HO_ICON[k]||'default');
  return '<div class="ho-work">'+
    '<span class="ho-work-ic" aria-hidden="true">'+ic+'</span>'+
    '<span class="ho-work-b"><span class="ho-work-k">'+escH(T(_HO_KIND[k]||'Work'))+'</span>'+
    ((item && item.title) ? '<span class="ho-work-t" data-no-i18n>'+escH(item.title)+'</span></span>' : '<span class="ho-work-t">'+escH(T('Untitled'))+'</span></span>')+
    (removable ? '<button type="button" class="ho-work-x" data-dact="hoUnpull" aria-label="'+escH(T('Remove the attached work'))+'">×</button>' : '')+
  '</div>';
}
/* The local record a piece of work is: a chat in S.convs, or a design,
   project or code in _SESSIONS. */
function _hoLocalByRef(kind, ref){
  if(kind === 'chat') return (S.convs||[]).find(c => c && c.id === ref) || null;
  return ((typeof _SESSIONS !== 'undefined' && _SESSIONS) || []).find(x => x && x.id === ref) || null;
}
function _hoFindLocal(hid){
  const c = (S.convs||[]).find(x => x && x.ho && x.ho.id === hid);
  if(c) return { kind:'chat', rec:c };
  const s = ((typeof _SESSIONS !== 'undefined' && _SESSIONS) || []).find(x => x && x.ho && x.ho.id === hid);
  return s ? { kind:s.kind, rec:s } : null;
}
/* Every message carries an id, so two people's copies merge by message. */
function _hoMsgId(m){ if(m && !m.id) m.id = 'm' + Date.now().toString(36) + _rid(5); return m.id; }
/* What goes to the server: text and the document's own blocks, with pictures
   left out - a picture is large, and the other person cannot use the device
   file it came from anyway. */
function _hoMsgOut(m){
  _hoMsgId(m);
  let c = m.c;
  if(Array.isArray(c)) c = c.map(b => (b && (b.type === 'image' || b.type === 'document') ? { type:'text', text:_hoMarker({ kind: b.type === 'image' ? 'picture' : 'file', name: _hoFileName(b, m) }) } : b));
  const o = { id:m.id, r:m.r, c };
  if(m.d != null && typeof m.d === 'string') o.d = m.d;
  if(m.by) o.by = m.by;
  /* THE SOURCES GO WITH THE CLAIM (Build 21 audit AMV21-121): a sourced
     answer handed over kept its words and lost its citations, so the
     teammate could not check it. Only the citation fields themselves. */
  if(Array.isArray(m.cites) && m.cites.length){
    o.cites = m.cites.filter(c => c && /^https?:\/\//i.test(String(c.url || ''))).slice(0, 40)
      .map(c => ({ url: String(c.url).slice(0, 2000), title: String(c.title || '').slice(0, 160), quote: String(c.quote || '').slice(0, 300), claim: String(c.claim || '').slice(0, 240) }));
    if(!o.cites.length) delete o.cites;
  }
  return o;
}
function _hoChatMsgs(conv){ return (conv.msgs||[]).filter(m => m && (m.r === 'u' || m.r === 'a') && !m.streaming && !m._quota); }
function _hoDataOf(kind, rec){
  if(!rec) return null;
  if(kind === 'chat'){ const msgs = _hoChatMsgs(rec).map(_hoMsgOut); return msgs.length ? { msgs } : null; }
  return rec.state ? { state: rec.state } : null;
}
function _hoWorkData(work){ return _hoDataOf(work.kind, _hoLocalByRef(work.kind, work.ref)); }
/* A PROJECT GOES WITH ITS FILES (found Dec 21). A large one is saved as a
   pointer to files in this device's project store (big-project.js); sent as it
   was saved, the other person got an empty project and this side was told it
   had been handed over. Read back first; false when they are not here. */
async function _hoLoad(kind, rec){
  if(kind !== 'dev' || !rec || !(rec.state || {}).projectRef) return true;
  const w = (await _lazyLoad('big-project.js', () => !!window._bpWhole)) ? await window._bpWhole(rec) : null;
  if(!w) return false;
  rec.state = w.state; return true;
}
function _hoWorkText(work){
  const r = _hoLocalByRef(work.kind, work.ref); if(!r) return '';
  return work.kind === 'chat' ? _hoConvText(r) : _hoSessText(r);
}
/* What the copy looks like now, to tell whether it changed since it was saved.

   EVERY MESSAGE, EVERY CHARACTER (Build 21 audit AMV21-51). The signature was
   the count, the last message's id and the last message's LENGTH - so
   correcting an earlier message, or a same-length change to the last one,
   looked like no change at all and was never sent. It now covers each
   message's content, and each message keeps the hash it had when the two
   copies last agreed (ho.mh), which is what the merge below decides from. */
function _hoHash(str){ let h = 2166136261; for(let i = 0; i < str.length; i++){ h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36) + ':' + str.length; }
function _hoMH(m){ try{ return _hoHash(JSON.stringify([m.r, m.c, m.d == null ? null : m.d])); }catch(e){ return ''; } }
function _hoSig(kind, rec){
  if(kind === 'chat'){
    const m = _hoChatMsgs(rec);
    return m.length + ':' + _hoHash(m.map(x => (x.id || '') + '=' + _hoMH(x)).join('|'));
  }
  return String(rec.updated || 0);
}
function _hoAgreed(rec){
  const mh = {}; _hoChatMsgs(rec).forEach(m => { if(m.id) mh[m.id] = _hoMH(m); });
  return mh;
}
function _hoSave(kind){ if(kind === 'chat'){ try{ _autoSave(); }catch(e){} } else { try{ _persistSessions(); }catch(e){} } }
function _hoLink(work, hid, v, role){
  const rec = _hoLocalByRef(work.kind, work.ref); if(!rec) return;
  if(work.kind === 'chat') _hoChatMsgs(rec).forEach(_hoMsgId);
  rec.ho = { id:hid, v, role, sig:'' };
  rec.ho.sig = _hoSig(work.kind, rec);
  if(work.kind === 'chat') rec.ho.mh = _hoAgreed(rec);
  _hoSave(work.kind);
}
/* Bring the shared copy into a local one. Returns { changed, ahead } - ahead
   means this side still has work the server has not got. */
function _hoApply(kind, rec, item){
  const ho = rec.ho || {};
  if(kind === 'chat'){
    const mine = _hoChatMsgs(rec); mine.forEach(_hoMsgId);
    const theirs = (item.data && item.data.msgs) || [];
    const ids = new Set(theirs.map(m => m.id));
    const byId = new Map(mine.map(m => [m.id, m]));
    /* The same message on both sides: whoever changed it since the copies
       last agreed wins; if both did, yours stays and theirs is kept beside it,
       labelled, so neither edit is lost silently. (Mine always won before.) */
    const base = ho.mh || {};
    let ahead = mine.some(m => !ids.has(m.id));
    const merged = [];
    for(const t of theirs){
      const m = byId.get(t.id);
      if(!m){ merged.push(Object.assign({}, t)); continue; }
      const hm = _hoMH(m), ht = _hoMH(t), hb = base[t.id];
      if(hm === ht || ht === hb){ merged.push(m); if(hm !== ht) ahead = true; continue; }
      if(hm === hb || !hb){ const u = Object.assign({}, m, { r:t.r, c:t.c, d:t.d }); if(t.cites) u.cites = t.cites; merged.push(u); continue; }
      const lbl = T('Their version:');
      merged.push(m, Object.assign({}, t, { id:t.id + '~' + _rid(4), _conflict:true,
        c: typeof t.c === 'string' ? lbl + '\n\n' + t.c : t.c, d: lbl + ' ' + (typeof t.c === 'string' ? t.c : (t.d || '')) }));
      ahead = true;
    }
    merged.push(...mine.filter(m => !ids.has(m.id)));
    const changed = merged.length !== mine.length || merged.some((m, i) => m !== mine[i]);
    if(changed){ const extra = (rec.msgs||[]).filter(m => m && (m.streaming || m._quota)); rec.msgs = merged.concat(extra); }
    rec.ho = Object.assign({}, ho, { v:item.v });
    /* What both copies now share is the server's version. */
    const agreed = {}; theirs.forEach(t => { agreed[t.id] = _hoMH(t); }); rec.ho.mh = agreed;
    if(!ahead) rec.ho.sig = _hoSig('chat', rec);
    return { changed, ahead };
  }
  if(+item.v <= +(ho.v || 0)) return { changed:false, ahead: ho.sig !== _hoSig(kind, rec) };
  const dirty = ho.sig && ho.sig !== _hoSig(kind, rec);
  if(dirty){
    /* Both changed it: theirs becomes this one, yours is kept beside it. */
    const copy = { id:'sess_' + Date.now().toString(36) + _rid(3), kind, title:T('{0} (your version)').replace('{0}', rec.title || 'Untitled'),
                   updated:Date.now(), state: rec.state };
    try{ _SESSIONS.push(copy); }catch(e){}
    toast(T('They saved a newer version, so that is the one here now. Yours is kept as “{0}”.').replace('{0}', copy.title), 'info', 8000);
  }
  rec.state = (item.data && item.data.state) || rec.state;
  rec.updated = Date.now();
  rec.ho = Object.assign({}, ho, { v:item.v });
  rec.ho.sig = _hoSig(kind, rec);
  return { changed:true, ahead:false };
}
function _hoShowIfOpen(kind, rec){
  try{
    if(kind === 'chat'){ if(S.tab === 'chat' && S.cur === rec.id) setTab('chat'); }
    else if(typeof _activeSession !== 'undefined' && _activeSession[kind] === rec.id) _sessResume(rec.id);
  }catch(e){ try{ console.error('AMV: handed-over work could not be redrawn', e); }catch(_){} }
}
const _hoWho = item => (item && item.by && item.by !== ((S.user && S.user.email) || '')) ? item.by : '';

/* Open handed-over work as itself. */
/* WORK THAT CANNOT BE OPENED SAYS SO ON ITS CARD, WITH A WAY ON (Build 26
   A106). A toast said "That work could not be opened" and was gone; the card
   looked as openable as before. Now the card itself says why it may be -
   removed, no longer shared with you, or the connection - and offers Try
   again, and asking the sender to hand it over again. */
function _hoGone(hid){
  const card = document.querySelector('.ho-card[data-ho-id="' + CSS.escape(String(hid)) + '"]');
  const h = (_hoIn().concat(_hoOut())).find(x => x && x.id === hid) || {};
  const who = h.from || h.to || '';
  const say = T('AMV could not open this work. It may have been removed or no longer be shared with you, or the connection dropped.') + (who ? ' ' + T('You can ask {0} to hand it over again.').replace('{0}', who) : '');
  if(!card){ toast(say, 'error', 7000); return; }
  let box = card.querySelector('.ho-gone');
  if(!box){ box = document.createElement('div'); box.className = 'ho-gone'; box.setAttribute('role', 'alert'); card.appendChild(box); }
  box.replaceChildren(document.createTextNode(say + ' '));
  const b = document.createElement('button'); b.type = 'button'; b.className = 'btn bs'; b.textContent = T('Try again');
  b.addEventListener('click', (e) => { e.stopPropagation(); box.remove(); _hoOpenItem(hid); });
  box.appendChild(b);
}
/* The work, put on this device as itself: a chat, or a design or project. */
function _hoMakeLocal(item, title){
  let rec;
  if(item.kind === 'chat'){
    rec = newConvObj(title);
    rec.msgs = ((item.data && item.data.msgs) || []).map(m => Object.assign({}, m));
    S.convs.unshift(rec);
  } else {
    rec = { id:'sess_' + Date.now().toString(36) + _rid(3), kind:item.kind, title:title || 'Untitled', updated:Date.now(),
            state:(item.data && item.data.state) || {} };
    _SESSIONS.push(rec);
  }
  return rec;
}
/* AS IT WAS SENT (Build 26 audit A100). Opening a sent handoff opens the work
   as it is now, with everything both people did since - and there was no way to
   see what had actually been handed over. This opens that version as the
   sender's own copy: it has no link back, so nothing done to it reaches the
   shared work, and pressing again opens the same copy. */
async function hoAsSent(hid){
  const conv = (S.convs||[]).find(c => c && c.hoWas === hid), sess = ((typeof _SESSIONS !== 'undefined' && _SESSIONS) || []).find(x => x && x.hoWas === hid);
  if(conv){ loadConv(conv.id); return; }
  if(sess){ _sessResume(sess.id); return; }
  let item;
  try{ item = await AMV_API.handoffItem(hid, 'sent'); }
  catch(e){ toast((e && e.message) || T('That work could not be opened.'), 'error', 6000); return; }
  const day = _hoDay(+item.at || 0);
  const rec = _hoMakeLocal(item, T('{0} (as sent {1})').replace('{0}', () => item.title || T('Untitled')).replace('{1}', () => day));
  rec.hoWas = hid;
  _hoSave(item.kind);
  toast(T('This is your own copy of what you sent on {0}. Changing it does not change the shared work.').replace('{0}', () => day), 'info', 6000);
  if(item.kind === 'chat') loadConv(rec.id); else _sessResume(rec.id);
}
window.hoAsSent = hoAsSent;
async function _hoOpenItem(hid){
  let found = _hoFindLocal(hid);
  let item = null;
  if(window.AMV_API && AMV_API.live){
    try{ item = await AMV_API.handoffItem(hid); }
    catch(e){ if(!found){ _hoGone(hid); return; } }
  } else if(!found){
    toast(T('Opening handed-over work needs AMV’s server, and this copy is not connected to one.'), 'info', 6000); return;
  }
  const me = (S.user && S.user.email) || '';
  if(!found && item){
    const role = item.from === me ? 'from' : 'to';
    const rec = _hoMakeLocal(item, item.title);
    rec.ho = { id:hid, v:item.v, role, sig:'' };
    rec.ho.sig = _hoSig(item.kind, rec);
    _hoSave(item.kind);
    found = { kind:item.kind, rec };
  } else if(found && item){
    await _hoLoad(found.kind, found.rec);
    const r = _hoApply(found.kind, found.rec, item);
    if(r.changed){ _hoSave(found.kind); if(_hoWho(item)) toast(T('Updated with {0}’s latest work').replace('{0}', _hoWho(item)), 'success'); }
    if(r.ahead) _hoPushSoon(true);
  }
  if(!found) return;
  if(found.kind === 'chat') loadConv(found.rec.id);
  else _sessResume(found.rec.id);
}
window._hoOpenItem = _hoOpenItem;

/* Opening a linked chat or design, or coming back to AMV: bring in what the
   other person did since. Quiet when nothing changed. */
async function _hoPullIntoNow(localId){
  if(!(window.AMV_API && AMV_API.live)) return;
  const c = (S.convs||[]).find(x => x && x.id === localId && x.ho);
  const s = c ? null : ((typeof _SESSIONS !== 'undefined' && _SESSIONS) || []).find(x => x && x.id === localId && x.ho);
  const rec = c || s; if(!rec) return;
  const kind = c ? 'chat' : s.kind;
  let item; try{ item = await AMV_API.handoffItem(rec.ho.id); }catch(e){ return; }
  if(!(+item.v > +(rec.ho.v || 0))) return;
  await _hoLoad(kind, rec);
  const r = _hoApply(kind, rec, item);
  if(r.changed){ _hoSave(kind); _hoShowIfOpen(kind, rec); if(_hoWho(item)) toast(T('Updated with {0}’s latest work').replace('{0}', _hoWho(item)), 'success'); }
  if(r.ahead) _hoPushSoon(true);
}
window._hoPullIntoNow = _hoPullIntoNow;

/* Save back what changed, a moment after it changed. Called whenever the
   history list redraws (after every chat turn and every design save); does
   nothing at all when no handed-over work is on this device. */
let _hoPushT = null, _hoPushing = false, _hoLastPull = 0;
function _hoPushSoon(now){
  if(!(window.AMV_API && AMV_API.live)) return;
  const any = (S.convs||[]).some(c => c && c.ho) || ((typeof _SESSIONS !== 'undefined' && _SESSIONS) || []).some(x => x && x.ho);
  if(!any) return;
  clearTimeout(_hoPushT);
  _hoPushT = setTimeout(_hoPushAll, now ? 50 : 1500);
}
async function _hoPushAll(){
  if(_hoPushing) return; _hoPushing = true;
  try{
    const linked = (S.convs||[]).filter(c => c && c.ho).map(c => ({ kind:'chat', rec:c }))
      .concat(((typeof _SESSIONS !== 'undefined' && _SESSIONS) || []).filter(x => x && x.ho).map(x => ({ kind:x.kind, rec:x })));
    for(const { kind, rec } of linked){
      if(kind === 'chat' && (rec.msgs||[]).some(m => m && m.streaming)) continue;
      if(rec.ho.sig === _hoSig(kind, rec)) continue;
      await _hoPushOne(kind, rec, 0);
    }
    /* And, at most once a minute, what the other person did. */
    if(Date.now() - _hoLastPull > 60000){
      _hoLastPull = Date.now();
      for(const { rec } of linked){ try{ await _hoPullIntoNow(rec.id); }catch(e){} }
    }
  } finally { _hoPushing = false; }
}
const HO_MAX_CHARS = 900000;   // what one shared copy holds on the server (HOITEM_MAX_BYTES)
async function _hoPushOne(kind, rec, depth){
  if(!(await _hoLoad(kind, rec))) return;
  /* A project that outgrew what can be shared is said once, instead of being
     refused by the server on every change with nobody told. */
  const big = kind === 'dev' && _devChars((rec.state || {}).project) > HO_MAX_CHARS;
  if(big !== !!rec.ho.big){
    rec.ho = Object.assign({}, rec.ho, { big }); _hoSave(kind);
    if(big) toast(T('“{0}” has grown too large to share, so your changes from here on stay with you. Hand over a smaller part to keep working on it together.').replace('{0}', () => rec.title || T('Untitled')), 'info', 10000);
  }
  if(big) return;
  const data = _hoDataOf(kind, rec); if(!data) return;
  /* THE SNAPSHOT THAT WAS SENT is what the server acknowledges (Build 21
     audit AMV21-52). The signature used to be taken when the answer came
     back - by then a message written meanwhile was in it, so that message was
     marked synchronised without ever having been uploaded. */
  const sentSig = _hoSig(kind, rec);
  const sentMH = kind === 'chat' ? _hoAgreed(rec) : null;
  let r;
  try{ r = await AMV_API.handoffItemSave(rec.ho.id, rec.ho.v, data); }
  catch(e){ try{ console.warn('AMV: handed-over work was not saved back yet - it will be tried again', e); }catch(_){} return; }
  if(r && r.stale){
    const a = _hoApply(kind, rec, r.item);
    _hoSave(kind); if(a.changed) _hoShowIfOpen(kind, rec);
    if(a.ahead && depth < 2) await _hoPushOne(kind, rec, depth + 1);
    return;
  }
  rec.ho = Object.assign({}, rec.ho, { v:r.v });
  rec.ho.sig = sentSig;
  if(sentMH) rec.ho.mh = sentMH;
  _hoSave(kind);
  /* Written while that save was out: still to go, as its own save. */
  if(sentSig !== _hoSig(kind, rec)) _hoPushSoon();
}
window._hoPushSoon = _hoPushSoon; window._hoSyncNow = _hoSyncNow;

// The handoff manager: download past handoffs, or paste one in to resume.
function openHandoffManager(){
  const r=$('ovr'); if(!r) return;
  const all=(()=>{ try{ return load('amv_handoffs')||[]; }catch(e){ return []; } })();
  const rows = all.length
    ? all.map(h=>'<div class="ho-row">'+
        '<div class="ho-row-l"><div class="ho-row-t">'+escH(h.title||T('Untitled'))+'</div>'+
          '<div class="ho-row-m">'+escH(T(h.kind==='dev'?'Coding':'Chat'))+' \u00b7 '+new Date(h.at).toLocaleString(_pageLang(),{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+'</div></div>'+
        '<div class="ho-row-r">'+
          '<button class="btn bs" data-ho-dl="'+escH(h.id)+'" style="font-size:var(--t-sm)">'+escH(T('Download'))+'</button>'+
          '<button class="btn bp" data-ho-use="'+escH(h.id)+'" style="font-size:var(--t-sm)">'+escH(T('Resume'))+'</button>'+
        '</div></div>').join('')
    : '<div class="ho-empty">'+escH(T('No handoffs yet. When a chat or a Coding session fills up, AMV makes one by itself.'))+'</div>';
  r.innerHTML='<div class="ov" id="ho-bg"><div class="ob" style="max-width:560px">'+
    '<div style="font-size:var(--t-lg);font-weight:600;margin-bottom:4px">'+escH(T('Context handoffs'))+'</div>'+
    '<div style="font-size:var(--t-sm);color:var(--mu);line-height:1.6;margin-bottom:16px">'+escH(T('A handoff is a compressed snapshot of a conversation: the goal, every decision, the current state and the next steps. Load one into a fresh chat and AMV picks up where you left off.'))+'</div>'+
    '<div class="ho-list">'+rows+'</div>'+
    '<div class="ho-paste">'+
      '<label class="lbl" for="ho-paste-in">'+escH(T('Paste a handoff'))+'</label>'+
      '<textarea id="ho-paste-in" rows="3" placeholder="'+escH(T('Paste the handoff here. It starts with AMVCTX1.'))+'" style="width:100%;resize:vertical;font-family:var(--mn,monospace);font-size:var(--t-sm)"></textarea>'+
      /* Translated as they are drawn, and allowed to wrap and stack on a narrow
         screen (Build 24 audit D48, D50). */
      '<div class="ho-paste-acts">'+
        '<button class="btn bs" id="ho-file-btn" style="font-size:var(--t-sm)">'+escH(T('Load a .amvctx file'))+'</button>'+
        '<button class="btn bp" id="ho-paste-go" style="font-size:var(--t-sm)">'+escH(T('Resume from this handoff'))+'</button>'+
      '</div>'+
      '<input type="file" id="ho-file" accept=".amvctx,.txt" style="display:none">'+
    '</div>'+
    '<div style="display:flex;justify-content:flex-end;margin-top:16px"><button class="btn bs" id="ho-close" style="font-size:var(--t-sm)">'+escH(T('Close'))+'</button></div>'+
  '</div></div>';
  r.classList.add('on');
  on($('ho-close'),'click',closeOvr);
  onBackdrop($('ho-bg'),closeOvr);
  r.querySelectorAll('[data-ho-dl]').forEach(b=>on(b,'click',()=>{
    const h=all.find(x=>x.id===b.dataset.hoDl); if(h) _ctxDownload(h.token, h.title);
  }));
  r.querySelectorAll('[data-ho-use]').forEach(b=>on(b,'click',()=>{
    const h=all.find(x=>x.id===b.dataset.hoUse); if(!h) return;
    const decoded=_ctxDecode(h.token);
    if(!decoded){ toast(T('That handoff is damaged and cannot be opened.'),'error',4000); return; }
    closeOvr(); _ctxResume(decoded, decoded.kind||'chat', h.token);
  }));
  // paste a handoff
  on($('ho-paste-go'),'click',()=>{
    const raw=($('ho-paste-in')?.value||'').trim();
    if(!raw){ toast(T('Paste a handoff first.'),'error',3000); return; }
    const decoded=_ctxDecode(raw);
    if(!decoded || !decoded.summary){ toast(T('That doesn\u2019t look like an AMV handoff.'),'error',4500); return; }
    closeOvr(); _ctxResume(decoded, decoded.kind||'chat', raw);
  });
  // load from a file
  on($('ho-file-btn'),'click',()=>$('ho-file')?.click());
  on($('ho-file'),'change',function(){
    const f=this.files&&this.files[0]; if(!f) return;
    const rd=new FileReader();
    rd.onload=(e)=>{ const t=$('ho-paste-in'); if(t) t.value=String(e.target.result||'').trim(); };
    rd.readAsText(f);
    this.value='';
  });
}
window.openHandoffManager=openHandoffManager;

