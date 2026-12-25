/* THE INBOX - the list behind the bell (29b-notifications.js draws the bell).

   What is in it (the owner, Dec 23): what waits for somebody - a draft to accept, edit
   or decline, a job that cannot go on without them, work handed to them, a change to
   their account worth a second look - and what a job made to be read in AMV. A report
   that went out by email is not said a second time here. A job that may act by itself
   does not ring: the number on the bell counts only what waits for somebody, and
   something new to read is a dot without a number.

   Every row opens the thing itself: the draft, the job, the very run. What needs
   somebody is read by the same function Crew's page uses (_crewFlow), so the two can
   never say different things about one job.

   Runs carry the server's read mark, so one read here is read on every device. The rest
   has none there: which of it was looked at is kept on this device.

   A source that could not be read is SAID, never shown as nothing new (Build 21 audit
   AMV21-95): "all caught up" is a claim, and it is only made when every source answered. */
(function(){
  const SEEN = 'amv_notif_seen', SEEN_IDS = 'amv_notif_seen_ids', REST_MAX = 40;
  const seenAt = () => +(loadStr(SEEN) || 0) || 0;
  const seenIds = () => { const v = load(SEEN_IDS); return new Set(Array.isArray(v) ? v : []); };
  const putSeen = (keys) => store(SEEN_IDS, [...new Set(keys.concat([...seenIds()]))].slice(0, 300));
  const live = () => !!(window.AMV_API && AMV_API.live && AMV_API.hasSession);
  const runs = () => (Array.isArray(_AUTO_RESULTS) ? _AUTO_RESULTS : []).filter(Boolean);
  const cache = { handoffs: [], activity: [] };
  let failed = [], draftsAt = 0, asking = null;

  /* THE DRAFTS ARE THE SERVER'S. They were read only when Crew opened, so one a job had just made
     was not on the bell until then. A run that says a draft waits, newer than the last look, is the
     reason to look again; and a press on the bell always asks, because a list read a moment too
     early did not have it yet. */
  const waitsAt = () => Math.max(0, ...runs().filter(r => r.outcome === 'waiting' && !r.cleared).map(r => +r.at || 0));
  function readDrafts(){
    const at = waitsAt();
    return asking || (asking = AMV_API.approvals().then(l => { if(!Array.isArray(l)) throw new Error('no list'); draftsAt = at; _cwSaveApprovals(_apvMerge(l)); }).finally(() => { asking = null; }));
  }
  async function readServer(asked){
    /* Not checked is not empty: with AMV's servers out of reach every source is named as unchecked, and
       what was last read is kept and still shown. */
    if(!live()){ failed = ['Handed to you', 'Security', 'Crew results'].map(k => T(k)); return; }
    const bad = [], look = (name, p) => Promise.resolve(p).catch(e => { bad.push(T(name)); try{ console.warn('[AMV] the Inbox could not read', name, e); }catch(_){} });
    await Promise.all([
      look('Handed to you', AMV_API.listHandoff().then(d => { cache.handoffs = (d && d.incoming) || []; })),
      look('Security', AMV_API.activity().then(d => { if(!d || !Array.isArray(d.events)) throw new Error('no log'); cache.activity = d.events; })),
      look('Crew results', Promise.all([_autoOnce(), _loadCrewView()]).then(([, here]) => {
        const st = window._autoLoadState(); if(!here || st.error) throw new Error(st.error || 'not loaded');
        if(asked || waitsAt() > draftsAt || _cwApprovals().some(a => a && (a.srv || a.digest))) return readDrafts();
      })),
    ]);
    failed = bad;
  }

  const ago = (ts) => ts ? (typeof _crewAgo === 'function' ? _crewAgo(ts) : amvAgo(ts, 'long')) : '';
  const say = (...p) => p.filter(Boolean).join(' \u00b7 ');
  const view = (fn) => _loadCrewView().then(ok => { if(ok) fn(); else toast(T('That could not be loaded. Check your connection and try again.'), 'error'); });
  function rows(){
    const out = [], seen = seenAt(), ids = seenIds(), f = typeof _crewFlow === 'function' ? _crewFlow() : null;
    const add = (o) => { o.unread = o.unread !== false && !ids.has(o.key); out.push(o); };
    /* What stops work comes first. */
    _cwApprovals().forEach(a => { if(!a || !a.id) return; const at = +(a.readyAt || a.at || a.created) || 0;
      add({ need: 4, key: a.id, kind: 'approval', ic: 'letter', t: String(a.title || a.preview || ''), own: true, at, line: say(T('Waiting for your approval'), ago(at)), go: () => view(() => { if(_cwApprovals().some(x => x && x.id === a.id)) apvPreview(a.id); else gone(); }) }); });
    if(f) f.needs.forEach(r => add({ need: 3, key: r.key + '|' + ((r.ids || [])[0] || ''), kind: 'crew', st: r.st, t: r.t, own: r.own, at: r.at, line: r.line, go: () => { if(r.open) window[r.open[0]](r.open[1]); else setTab('crew'); } }));
    cache.activity.forEach(ev => { if(!ev || typeof _actLabel !== 'function') return; const l = _actLabel(ev), at = +ev.at || 0; if(l.tone !== 'warn') return;
      add({ need: 2, key: 'sec:' + at, kind: 'security', ic: 'shield', t: T(l.text), at, unread: at > seen, line: say(ago(at), T('Not you? End every session from Security.')), go: () => { S.settingsPane = 'security'; setTab('settings'); } }); });
    cache.handoffs.forEach(h => { if(!h || h.status === 'done' || h.status === 'declined') return; const at = +h.at || 0;
      add({ need: 1, key: 'ho:' + h.id, kind: 'handoff', ic: 'hand', t: String(h.title || '') || T('Work handed to you'), own: !!h.title, at, unread: at > seen, line: say(_tf('{0} handed you work', String(h.from_email || T('Someone'))), ago(at)), go: () => openHandoff(h.id) }); });
    /* TO READ: what a job made to be read here. Sent by email, answered or put away: not here. */
    runs().forEach(r => {
      if(r.outcome !== 'in-app' || r.cleared || !r.id || (f && _crewAwayIds.has(String(r.id)))) return;
      const x = f && _crewSrvJob(r.autoId), n = x ? _crewTitle(x) : { t: _awaySnippet(r.title || r.detail, 110) || T('Background job'), own: !!(r.title || r.detail) };
      add({ key: 'run:' + r.id, id: String(r.id), kind: 'result', st: 'done', t: n.t, own: n.own, at: +r.at || 0, unread: !r.read, line: ago(r.at), said: _awaySnippet(r.out, 110), go: () => view(() => crewOpenRun(r.id)) });
    });
    return out.sort((a, b) => ((b.need || 0) - (a.need || 0)) || (b.at - a.at));
  }
  function gone(){ toast(T('That item is no longer here - it may have been finished, removed or moved.'), 'info', 5000); }
  /* The very item in the list of handoffs - not the form that sends one - once it is drawn. */
  function openHandoff(id){
    setTab('handoffs'); let n = 0;
    const iv = setInterval(() => {
      const el = [...document.querySelectorAll('[data-ho-id]')].find(x => x.getAttribute('data-ho-id') === String(id) && x.getClientRects().length);
      if(el){ clearInterval(iv); el.classList.add('ntf-target'); el.setAttribute('tabindex', '-1'); try{ el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); }catch(e){} setTimeout(() => el.classList.remove('ntf-target'), 4000); }
      else if(++n > 50){ clearInterval(iv); gone(); }
    }, 100);
  }

  const ICON = {
    hand: '<path d="M5 9l-3 3 3 3"/><path d="M19 9l3 3-3 3"/><path d="M2 12h20"/>',
    letter: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    done: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>'
  };
  const svg = (k, bare) => ICON[k] ? '<svg' + (bare ? '' : ' class="crw-ic"') + ' width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[k] + '</svg>' : _crewIc(k);
  const row = (r, i) => '<li class="crw-row" data-st="' + (r.st || '') + '" data-kind="' + r.kind + '">' + svg(r.ic || r.st) +
    '<button type="button" class="crw-b crw-open ntf-row' + (r.unread ? ' unread' : '') + '" data-ntf="' + i + '"><span class="crw-t ntf-t' + (r.unread ? ' fresh' : '') + '"' + (r.own ? _ownAttr(r.t) : '') + '>' + escH(r.t) + '</span>' +
    '<span class="crw-s ntf-s' + (r.said ? ' crw-s2"><span>' + escH(r.line) + ' \u00b7 </span><span class="crw-said" data-no-i18n' + _dirAttr(r.said) + '>' + escH(r.said) + '</span>' : '">' + escH(r.line)) + '</span>' + (r.unread ? '<span class="sr-only">' + escH(T('Unread')) + '</span>' : '') + '</button>' +
    (r.unread ? '<span class="ntf-dot" aria-hidden="true"></span>' : '') +
    (r.id ? '<span class="crw-end"><button type="button" class="crw-x" data-ntfx="' + i + '" aria-label="' + escH(_tf('Clear {0}', r.t)) + '">' + svg('x', 1) + '</button></span>' : '') + '</li>';

  let shown = [];
  /* Drawn again while somebody is in it: the keyboard stays on the row it was on, or goes to the top
     when that row has gone. */
  function again(panel){
    const at = document.activeElement, had = panel.contains(at), k = had && ['data-ntf', 'data-ntfx'].find(a => at.hasAttribute(a)), was = k && shown[+at.getAttribute(k)];
    paint(panel, false);
    if(had) (was && panel.querySelector('[' + k + '="' + shown.findIndex(r => r.key === was.key) + '"]') || $('ntf-title')).focus();
  }
  function paint(panel, loading){
    /* WHAT NEEDS YOU IS NEVER CROWDED OUT (Build 21 audit AMV21-88): all of it is shown. Only what
       there is to read is cut, and the cut is said. */
    const all = rows(), need = all.filter(r => r.need), rest = all.filter(r => !r.need), list = need.concat(rest.slice(0, REST_MAX)), cut = rest.length - REST_MAX, unread = all.some(r => r.unread);
    shown = list;
    const part = (id, word, l) => l.length ? '<h3 class="crw-pt" id="' + id + '">' + escH(T(word)) + '</h3><ul class="crw-list" aria-labelledby="' + id + '">' + l.map(r => row(r, list.indexOf(r))).join('') + '</ul>' : '';
    panel.innerHTML =
      '<div class="ntf-h"><h2 class="crw-h" id="ntf-title" tabindex="-1">' + escH(T('Inbox')) + '</h2>' + (unread ? '<button type="button" class="crw-link" id="ntf-all">' + escH(T('Mark all as read')) + '</button>' : '') + '</div>' +
      (failed.length && !loading ? '<p class="ntf-warn" role="alert">' + escH(T('Could not check: {0}. What is below may not be everything.').replace('{0}', failed.join(', '))) + '</p>' : '') +
      part('ntf-needs-h', 'Needs you', need) + part('ntf-read-h', 'To read', list.slice(need.length)) +
      (cut > 0 ? '<p class="ntf-more">' + escH(_tf('{0} older updates are not shown here.', cut)) + '</p>' : '') +
      (list.length ? '' : loading ? '<div class="ntf-caught">' + _waitSpin() + '</div>'
        : failed.length ? '' : '<div class="ntf-caught"><b>' + escH(T('You\u2019re all caught up')) + '</b><span>' + escH(T('What your jobs make to be read in AMV arrives here, and so does everything that waits for you.')) + '</span></div>');
    panel.querySelectorAll('[data-ntf]').forEach(b => b.addEventListener('click', () => { const r = list[+b.getAttribute('data-ntf')]; if(!r) return; close(); if(!r.id) putSeen([r.key]); r.go(); _notifPaint(); }));
    /* Put away: gone here at once, on the server and so everywhere, and back with a word if that was refused. */
    panel.querySelectorAll('[data-ntfx]').forEach(b => b.addEventListener('click', () => {
      const i = +b.getAttribute('data-ntfx'), done = _crewAway([{ ids: [list[i].id] }]);
      paint(panel, false); _notifPaint(); (panel.querySelector('[data-ntfx="' + i + '"]') || $('ntf-title')).focus();
      done.then(() => { if(open && open.panel === panel) again(panel); _notifPaint(); });
    }));
    const every = panel.querySelector('#ntf-all');
    if(every) every.addEventListener('click', async () => {
      every.disabled = true; saveStr(SEEN, String(Date.now())); putSeen(all.filter(r => !r.id).map(r => r.key));
      if(runs().some(r => !r.read)) await _autoMarkRead();
      _notifPaint(); paint(panel, false); $('ntf-title').focus();
    });
  }

  let open = null;
  /* `gone`: somebody went on to another screen by a key or Back, so the keyboard is not pulled back to the bell. */
  function close(gone){
    if(!open) return;
    open.panel.remove(); document.removeEventListener('pointerdown', open.out, true); document.removeEventListener('keydown', open.key, true);
    const b = $('notif-btn'); if(b){ b.setAttribute('aria-expanded', 'false'); if(gone !== true) b.focus(); }
    open = null;
  }
  window._notifShut = () => close(true);
  window._notifOpenNow = function(){
    if(open){ close(); return; }
    const btn = $('notif-btn'), panel = document.createElement('div');
    panel.className = 'ntf-panel'; panel.id = 'ntf-panel';
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-labelledby', 'ntf-title');
    document.body.appendChild(panel);
    const out = e => { if(!panel.contains(e.target) && !(btn && btn.contains(e.target))) close(); };
    /* Escape is this list's: nothing behind it should also act on it. */
    const key = e => { if(e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); close(); } };
    document.addEventListener('pointerdown', out, true); document.addEventListener('keydown', key, true);
    open = { panel, out, key };
    if(btn) btn.setAttribute('aria-expanded', 'true');
    paint(panel, true); $('ntf-title').focus();
    readServer(true).then(() => { _notifPaint(); if(open && open.panel === panel) again(panel); });
  };
  /* What the bell shows: how much waits for somebody and was not looked at yet, or that there is
     something new to read. */
  window._notifRead = () => {
    if(live() && !asking && waitsAt() > draftsAt) readDrafts().then(_notifPaint, e => console.warn('[AMV] the drafts could not be read', e));
    const l = rows().filter(r => r.unread);
    return { n: l.filter(r => r.need).length, fresh: l.length > 0 };
  };
  window._notifRefresh = () => readServer().then(_notifPaint);
  /* Read once now (this file is fetched ahead) so the bell is right before anybody presses it. */
  if(S.user) window._notifRefresh();
})();
