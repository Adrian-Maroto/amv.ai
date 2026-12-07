/* NOTIFICATIONS - the list behind the bell (see 29b-notifications.js).

   Four sources, each read from where it already lives:
     · Crew results    - _AUTO_RESULTS, with the server's read flag; "Mark all
                         as read" tells the server (/auto/read), so a result
                         read here is read on every device.
     · Handed to you   - the Handoff inbox, from the server.
     · Waiting on you  - approvals a Crew job is holding for (this device).
     · Security        - the account's own event log, only the events worth a
                         second look (the toned ones on the Security screen).
   The last three have no read flag on the server, so they are read up to a
   moment kept on this device (amv_notif_seen) - which this list says, rather
   than pretending one device's "read" is everyone's.

   A source that could not be read is SAID, never shown as nothing new: "all
   caught up" is a claim, and it is only made when every source answered. */
(function(){
  const SEEN = 'amv_notif_seen', SEEN_IDS = 'amv_notif_seen_ids';
  const seenAt = () => +(loadStr(SEEN) || 0) || 0;
  /* Approvals carry no time, so the ones already looked at are kept by id. */
  const seenIds = () => { const v = load(SEEN_IDS); return new Set(Array.isArray(v) ? v : []); };
  let cache = { handoffs: null, activity: null, at: 0 }, failed = [];

  async function readServer(){
    failed = [];
    /* NOT CHECKED IS NOT EMPTY (Build 21 audit AMV21-95). With AMV's servers
       unreachable nothing was read, the failure list was cleared, and an
       empty panel said "You're all caught up". Every server source is now
       named as unchecked; what was last read is kept and still shown. */
    if(!(window.AMV_API && AMV_API.live && AMV_API.hasSession)){ failed = [T('Handed to you'), T('Security'), T('Crew results')]; return; }
    const jobs = [];
    jobs.push(AMV_API.listHandoff().then(d => { cache.handoffs = (d && d.incoming) || []; })
      .catch(() => { failed.push(T('Handed to you')); }));
    jobs.push(AMV_API.activity().then(d => { if(!d || !Array.isArray(d.events)) throw new Error('no log'); cache.activity = d.events; })
      .catch(() => { failed.push(T('Security')); }));
    if(typeof _autoRefresh === 'function' && !_AUTO_LOADED) jobs.push(Promise.resolve(_autoRefresh()).then(() => {
      try{ const st = typeof window._autoLoadState === 'function' ? window._autoLoadState() : null; if(st && st.error) failed.push(T('Crew results')); }catch(e){}
    }, () => { failed.push(T('Crew results')); }));
    await Promise.all(jobs);
    cache.at = Date.now();
  }

  const OUTCOME = {
    emailed:      { title: 'A Crew report was emailed to you', action: 'View result', icon: 'done' },
    'in-app':     { title: 'A Crew report is ready', action: 'View result', icon: 'done' },
    waiting:      { title: 'A Crew job is waiting for your OK', action: 'Review', icon: 'wait' },
    suggested:    { title: 'Crew has a suggestion (not run)', action: 'Review', icon: 'crew' },
    needs_access: { title: 'A Crew job needs your permission', action: 'Review', icon: 'wait' },
    failed:       { title: 'A Crew job did not complete', action: 'See what happened', icon: 'warn' },
    _unknown:     { title: 'A Crew job ended - outcome unconfirmed', action: 'See what happened', icon: 'warn' },
  };
  /* Open the very item, after checking it is still there; if it is not, say
     so rather than leaving someone on a generic screen to search. */
  function openObj(r){
    const o = r.obj || {}, id = String(o.id || '');
    setTab(r.go);
    if(!id) return;
    const sel = o.kind === 'handoff' ? '[data-ho-id]' : o.kind === 'approval' ? '[data-apv-id]' : '[data-auto-id]';
    const attr = o.kind === 'handoff' ? 'data-ho-id' : o.kind === 'approval' ? 'data-apv-id' : 'data-auto-id';
    let n = 0;
    const iv = setInterval(() => {
      const el = [...document.querySelectorAll(sel)].find(x => x.getAttribute(attr) === id && x.getClientRects().length);
      if(el){ clearInterval(iv); el.classList.add('ntf-target'); el.setAttribute('tabindex', '-1'); try{ el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); }catch(e){} setTimeout(() => { try{ el.classList.remove('ntf-target'); }catch(e){} }, 4000); }
      else if(++n > 50){ clearInterval(iv); toast(T('That item is no longer here - it may have been finished, removed or moved.'), 'info', 5000); }
    }, 100);
  }

  function rows(){
    const out = [], seen = seenAt(), ids = seenIds();
    /* WHAT HAPPENED, NOT "FINISHED" (Build 21 audit AMV21-86). Every Crew
       result read "Crew finished a job" - a failure and a run waiting for an
       OK included. The title, the action and the label come from the run's
       own outcome; one this page does not know is said as unconfirmed.
       Each item keeps WHICH run it is (AMV21-87), so opening it lands on it. */
    (Array.isArray(_AUTO_RESULTS) ? _AUTO_RESULTS : []).forEach(r => {
      if(!r) return;
      const o = OUTCOME[String(r.outcome || '')] || (r.kind === 'failed' ? OUTCOME.failed : OUTCOME._unknown);
      out.push({ at: +r.at || 0, unread: !r.read, kind: 'crew', icon: o.icon,
        title: T(o.title), action: T(o.action), sub: _awaySnippet(r.detail || r.out || '', 110), go: 'crew', obj: { kind: 'run', id: r.autoId || '' } });
    });
    (cache.handoffs || []).forEach(h => {
      if(!h || h.status === 'done' || h.status === 'declined') return;
      out.push({ at: +h.at || 0, unread: (+h.at || 0) > seen, kind: 'handoff', icon: 'handoff',
        title: T('{0} handed you work').replace('{0}', String(h.from_email || T('Someone'))), action: T('Open it'), sub: String(h.title || ''), go: 'handoff', obj: { kind: 'handoff', id: h.id || '' } });
    });
    (typeof _cwApprovals === 'function' ? _cwApprovals() : []).forEach(a => {
      if(!a || !a.id) return;
      /* Waiting on you sorts first: it is the only kind that stops work. */
      out.push({ at: +(a.at || a.readyAt || a.created) || 0, pri: 2, id: a.id, unread: !ids.has(a.id), kind: 'approval', icon: 'wait',
        title: T('A job is waiting for your OK'), action: T('Review'), sub: String(a.title || a.preview || ''), go: 'crew', obj: { kind: 'approval', id: a.id } });
    });
    (cache.activity || []).forEach(ev => {
      if(!ev || typeof _actLabel !== 'function') return;
      const l = _actLabel(ev); if(l.tone !== 'warn') return;
      out.push({ at: +ev.at || 0, pri: 1, unread: (+ev.at || 0) > seen, kind: 'security', icon: 'shield',
        title: T(l.text), sub: T('Not you? End every session from Security.'), go: 'security' });
    });
    /* WHAT NEEDS YOU IS NEVER CROWDED OUT (Build 21 audit AMV21-88). Approvals
       sorted as "infinitely new" and the list was cut at 40, so a backlog of
       approvals pushed a security notice off the end. Every item keeps its real
       time; security notices and approvals are a group shown whole, newest
       first, what stops work (approvals) on top; the rest are cut, and the cut is said. Unread
       counts come from everything, not the drawn part. */
    return out.sort((a, b) => ((b.pri || 0) - (a.pri || 0)) || (b.at - a.at));
  }
  const NTF_REST_MAX = 40;
  function shown(all){
    const pri = all.filter(r => r.pri), rest = all.filter(r => !r.pri);
    return { list: pri.concat(rest.slice(0, NTF_REST_MAX)), hidden: Math.max(0, rest.length - NTF_REST_MAX) };
  }

  function count(){
    try{ _NOTIF_OTHER = rows().filter(r => r.unread && r.kind !== 'crew').length; }catch(e){ _NOTIF_OTHER = 0; }
    _notifPaint();
  }

  const ICON = {
    crew: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/>',
    handoff: '<path d="M5 9l-3 3 3 3"/><path d="M19 9l3 3-3 3"/><path d="M2 12h20"/>',
    wait: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    done: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    warn: '<path d="M12 3 2 21h20z"/><path d="M12 10v4M12 18h.01"/>'
  };
  const svg = k => '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICON[k] || '') + '</svg>';

  function paint(panel, loading){
    const allRows = rows(), sh = shown(allRows), list = sh.list, unread = allRows.filter(r => r.unread).length;
    const body = loading && !list.length
      ? '<div class="ntf-empty" role="status">' + escH(T('Loading…')) + '</div>'
      : list.length
        ? '<ul class="ntf-list">' + list.map((r, i) =>
            '<li><button type="button" class="ntf-row' + (r.unread ? ' unread' : '') + '" data-ntf="' + i + '" aria-label="' + escH([r.title, r.sub, r.action].filter(Boolean).join('. ')) + '">' +
              '<span class="ntf-ic ' + r.kind + '">' + svg(r.icon) + '</span>' +
              '<span class="ntf-tx"><span class="ntf-t">' + escH(r.title) + '</span>' +
              (r.sub ? '<span class="ntf-s">' + escH(r.sub) + '</span>' : '') +
              (r.at ? '<span class="ntf-w">' + escH(amvAgo(r.at, 'long')) + '</span>' : '') +
              (r.action ? '<span class="ntf-act">' + escH(r.action) + '</span>' : '') + '</span>' +
              (r.unread ? '<span class="ntf-dot" aria-label="' + escH(T('Unread')) + '"></span>' : '') +
            '</button></li>').join('') + '</ul>' +
          (sh.hidden ? '<p class="ntf-more">' + escH(T('{0} older updates are not shown here.').replace('{0}', sh.hidden)) + '</p>' : '')
        : '';
    const caught = !loading && !unread && !failed.length;
    panel.innerHTML =
      '<div class="ntf-h"><h2 id="ntf-title">' + escH(T('Notifications')) + '</h2>' +
        '<button type="button" class="ntf-all" id="ntf-all"' + (unread ? '' : ' disabled') + '>' + escH(T('Mark all as read')) + '</button></div>' +
      (failed.length ? '<p class="ntf-warn" role="alert">' + escH(T('Could not check: {0}. What is below may not be everything.').replace('{0}', failed.join(', '))) + '</p>' : '') +
      (caught ? '<div class="ntf-caught">' + svg('done') + '<b>' + escH(T('You’re all caught up')) + '</b>' +
        '<span>' + escH(list.length ? T('Nothing new since you last looked.') : T('Results from Crew, work handed to you and security alerts appear here.')) + '</span></div>' : '') +
      body;
    panel.querySelectorAll('[data-ntf]').forEach(b => b.addEventListener('click', () => {
      const r = list[+b.getAttribute('data-ntf')]; if(!r) return;
      close();
      if(r.go === 'security'){ S.settingsPane = 'security'; setTab('settings'); return; }
      openObj(r);
    }));
    const all = panel.querySelector('#ntf-all');
    if(all) all.addEventListener('click', async () => {
      all.disabled = true;
      saveStr(SEEN, String(Date.now()));
      store(SEEN_IDS, allRows.filter(r => r.id).map(r => r.id).concat([...seenIds()]).slice(0, 300));
      if((Array.isArray(_AUTO_RESULTS) ? _AUTO_RESULTS : []).some(r => r && !r.read) && typeof _autoMarkRead === 'function') await _autoMarkRead();
      count(); paint(panel, false);
    });
  }

  let open = null;
  function close(){
    if(!open) return;
    open.panel.remove(); document.removeEventListener('pointerdown', open.out, true); document.removeEventListener('keydown', open.key, true);
    const b = $('notif-btn'); if(b){ b.setAttribute('aria-expanded', 'false'); b.focus(); }
    open = null;
  }
  window._notifOpenNow = function(){
    if(open){ close(); return; }
    const btn = $('notif-btn');
    const panel = document.createElement('div');
    panel.className = 'ntf-panel'; panel.id = 'ntf-panel';
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-labelledby', 'ntf-title');
    document.body.appendChild(panel);
    const out = e => { if(!panel.contains(e.target) && !(btn && btn.contains(e.target))) close(); };
    /* Escape is this list's: nothing behind it should also act on it. */
    const key = e => { if(e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); close(); } };
    document.addEventListener('pointerdown', out, true); document.addEventListener('keydown', key, true);
    open = { panel, out, key };
    if(btn) btn.setAttribute('aria-expanded', 'true');
    paint(panel, true);
    readServer().then(() => { count(); if(open && open.panel === panel) paint(panel, false); });
    const first = panel.querySelector('button:not([disabled])'); if(first) first.focus();
  };
  /* Read once now (the file is fetched ahead at idle) so the number on the bell
     is right before anybody presses it. */
  window._notifRecount = count;
  window._notifRefresh = () => readServer().then(count, count);
  readServer().then(count, count);
})();
