/* An unfinished Coding turn (Build 26 A069): why it stopped, and Keep going
   on the latest turn. Drawn by _devRenderLog, which lives in the page. */
function _devUnfinHTML(m, last){
  const why = { stopped:'You stopped this before it finished.', rounds:'It reached the most steps one request may take.', time:'It reached its time limit.', disconnected:'Your computer stopped answering.' }[m.why];
  if(!why) return '';
  return '<div class="dev-unfin" role="status"><span>' + escH(T(why)) + '</span>'
    + (last ? '<button type="button" class="dev-more" data-dev-more="1">' + escH(T('Keep going')) + '</button>' : '') + '</div>';
}
function _devUnfinWire(n){
  n.querySelectorAll('[data-dev-more]').forEach(b => b.addEventListener('click', () => {
    if(_DEV.busy) return; b.disabled = true; _devSend(T('Keep going with the rest of my last request.'));
  }));
}
try{ window._devUnfinHTML = _devUnfinHTML; window._devUnfinWire = _devUnfinWire; }catch(e){}
/* One Coding redraw per frame while a turn works (Build 26 A065). */
let _devPaintQ = 0;
function _devRenderLogSoon(){
  if(_devPaintQ) return;
  _devPaintQ = requestAnimationFrame(() => { _devPaintQ = 0; try{ _devRenderLog(); }catch(e){} });
}
try{ window._devRenderLogSoon = _devRenderLogSoon; }catch(e){}
/* Where a Coding turn ran (Build 26 A072), used only inside Coding. */
function _devWhereNow(){
  try{
    if(BRIDGE.cloud) return { k:'cloud' };
    if(bridgeLocal()) return { k:'local', f:String(BRIDGE.folder||'').split(/[\\/]/).filter(Boolean).pop()||'' };
  }catch(e){}
  return { k:'browser' };
}
function _devWhereWords(w){
  if(!w) return '';
  if(w.k==='cloud') return T('on AMV’s cloud computer');
  if(w.k==='local') return w.f ? T('in {0} on your computer').replace('{0}', w.f) : T('on your computer');
  return T('in this browser’s sandbox');
}
try{ window._devWhereNow = _devWhereNow; window._devWhereWords = _devWhereWords; }catch(e){}
/* (Lives here, with Coding and Studio, so the page nobody else uses them on
   does not carry it.)
   THE SAME WAY BACK DOWN IN CODING AND STUDIO (Build 26 audit A062). Their
   transcripts follow new output only when the reader is at the bottom (A061),
   so somebody reading an earlier turn needs one quiet way to the latest -
   the arrow chat has, beside the log rather than inside it (both logs are
   redrawn by key, and a stranger among their children would be redrawn away).
   It shows a dot when something new arrived while the reader was up there. */
function _logJumpBind(log){
  if(!log || log._jump) return;
  const w = document.createElement('div'); w.className = 'log-jump-w';
  const b = document.createElement('button'); b.type = 'button'; b.className = 'cm-jump log-jump';
  b.setAttribute('aria-label', T('Jump to the latest message')); b.title = T('Jump to the latest message');
  { const ns = 'http://www.w3.org/2000/svg', ic = document.createElementNS(ns, 'svg'), d = document.createElementNS(ns, 'path');
    [['width','16'],['height','16'],['viewBox','0 0 24 24'],['fill','none'],['stroke','currentColor'],['stroke-width','2.2'],['stroke-linecap','round'],['stroke-linejoin','round'],['aria-hidden','true']].forEach(a => ic.setAttribute(a[0], a[1]));
    d.setAttribute('d', 'M12 5v14M5 12l7 7 7-7'); ic.appendChild(d); b.appendChild(ic); }
  w.appendChild(b); log.after(w);
  let lastH = log.scrollHeight;
  const sync = () => {
    const up = log.scrollHeight - log.scrollTop - log.clientHeight > log.clientHeight / 2;
    if(!up) b.classList.remove('new');
    else if(log.scrollHeight > lastH + 4) b.classList.add('new');
    lastH = log.scrollHeight;
    b.classList.toggle('on', up); b.hidden = !up; b.tabIndex = up ? 0 : -1; b.setAttribute('aria-hidden', up ? 'false' : 'true');
  };
  b.addEventListener('click', () => {
    const far = log.scrollHeight - log.scrollTop - log.clientHeight > log.clientHeight * 4;
    try{ log.scrollTo({ top: log.scrollHeight, behavior: (far || matchMedia('(prefers-reduced-motion: reduce)').matches) ? 'auto' : 'smooth' }); }catch(e){ log.scrollTop = log.scrollHeight; }
  });
  log.addEventListener('scroll', sync, { passive: true });
  try{ new MutationObserver(sync).observe(log, { childList: true, subtree: true, characterData: true }); }catch(e){}
  log._jump = { sync };
  sync();
}
try{ window._logJumpBind = _logJumpBind; }catch(e){}

/* ═════════════════════════════════════════════════
   SCRIPT AND STUDIO - published as workspace.js (see build.mjs) and fetched
   the first time either opens, or when Build's entries are shown.

   Each is a page of its own (owner, Dec 10; docs/SCRIPT-STUDIO.md): AMV's
   sidebar steps aside (`ws-on`, set by setTab in the page), the top-left reads
   "AMV.AI › Script", and this file draws the page's own left bar and its
   library. The session screens are the existing engines - the code workspace
   (renderCodeView, renderLabView) and the design studio (renderDesignView) -
   drawn into the main area beside the left bar, so everything they do is kept.

   Built with DOM calls and textContent only: titles and file contents are the
   person's own text and some of it was written by an engine.
   ═════════════════════════════════════════════════ */
(function(){
  const tr = (s) => (typeof T === 'function' ? T(s) : s);
  const fill = (s, v) => tr(s).replace('{0}', v);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = String(text); return n; };
  const svg = (paths, size) => {
    const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg');
    s.setAttribute('width', size || 16); s.setAttribute('height', size || 16); s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.9');
    s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
    for (const d of paths) { const p = document.createElementNS(ns, d[0]); for (const k in d[1]) p.setAttribute(k, d[1][k]); s.appendChild(p); }
    return s;
  };
  const IC = {
    search: [['circle', { cx: 11, cy: 11, r: 7 }], ['path', { d: 'm20 20-3.5-3.5' }]],
    add: [['path', { d: 'M12 5v14M5 12h14' }]],
    clock: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M12 7v5l3 2' }]],
    down: [['path', { d: 'm6 9 6 6 6-6' }]],
    pin: [['path', { d: 'M12 17v5' }], ['path', { d: 'M9 4h6l-1 6 3 3v2H7v-2l3-3z' }]],
    library: [['path', { d: 'M4 19V5M8 19V5' }], ['path', { d: 'm12 19 4-14 4 14' }]],
    plugins: [['path', { d: 'M9 3v4M15 3v4' }], ['path', { d: 'M6 7h12v4a6 6 0 0 1-12 0z' }], ['path', { d: 'M12 17v4' }]],
    more: [['circle', { cx: 5, cy: 12, r: 1 }], ['circle', { cx: 12, cy: 12, r: 1 }], ['circle', { cx: 19, cy: 12, r: 1 }]],
    grid: [['rect', { x: 4, y: 4, width: 7, height: 7, rx: 1.5 }], ['rect', { x: 13, y: 4, width: 7, height: 7, rx: 1.5 }], ['rect', { x: 4, y: 13, width: 7, height: 7, rx: 1.5 }], ['rect', { x: 13, y: 13, width: 7, height: 7, rx: 1.5 }]],
    list: [['path', { d: 'M9 6h11M9 12h11M9 18h11' }], ['circle', { cx: 4.5, cy: 6, r: 1 }], ['circle', { cx: 4.5, cy: 12, r: 1 }], ['circle', { cx: 4.5, cy: 18, r: 1 }]],
    script: [['polyline', { points: '4 17 10 11 4 5' }], ['line', { x1: 12, y1: 19, x2: 20, y2: 19 }]],
    studio: [['path', { d: 'M12 22a10 10 0 1 1 10-10c0 2.8-2.2 4-4 4h-2a2 2 0 0 0-1.5 3.3A1.7 1.7 0 0 1 12 22z' }]],
  };

  /* Each place: its name, which saved sessions are its own, and its left bar.
     Dec 11 (owner): Script is called Coding and its library Your code; Search
     leaves the bar for the library's own search box at the top right; the
     library stays in the bar so there is always a way back to it. */
  const PLACE = {
    script: { name: 'Coding', kinds: ['dev', 'lab'], lib: 'Your code', empty: 'No code yet.',
              emptySub: 'Describe an app or a change, or bring the code you already have.',
              nav: [['new', 'New project'], ['library', 'Your code'], ['plugins', 'Plugins'], ['more', 'More']] },
    studio: { name: 'Studio', kinds: ['studio'], lib: 'Your designs', empty: 'Nothing painted yet.',
              emptySub: 'Describe a page, a screen or a poster and AMV designs it.',
              nav: [['new', 'New design'], ['library', 'Your designs'], ['plugins', 'Plugins'], ['more', 'More']] },
  };
  const NAV_IC = { search: 'search', new: 'add', library: 'library', plugins: 'plugins', more: 'more' };
  /* What the main area shows when it is not a session: the library, or
     Plugins. Kept per place, in memory only. */
  const ST = { pane: { script: 'library', studio: 'library' }, q: { script: '', studio: '' }, rq: { script: '', studio: '' },
               type: { script: '', studio: '' }, who: { script: '', studio: '' }, sort: 'recent', missing: {} };
  const layout = () => { try { return localStorage.getItem('amv_ws_layout') === 'list' ? 'list' : 'grid'; } catch (e) { return 'grid'; } };

  css();

  function place(){ return _wsHere() === 'studio' ? 'studio' : 'script'; }
  function sessionsOf(p){
    const kinds = PLACE[p].kinds;
    return (Array.isArray(_SESSIONS) ? _SESSIONS : []).filter(s => s && kinds.includes(s.kind))
      .slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.updated || 0) - (a.updated || 0));
  }
  /* Pinned work sits above the rest (owner, Dec 15), the same as chats. */
  function pin(s){
    s.pinned = !s.pinned;
    _persistSessions();
    side(place()); toast(tr(s.pinned ? 'Pinned' : 'Unpinned'), 'success', 2000);
  }
  /* The session the screen holds right now, if any. */
  function openId(p){
    if (_WS_HOME[p]) return '';
    try { return _activeSession[p === 'studio' ? 'studio' : _wsKind('script')] || ''; } catch (e) { return ''; }
  }

  /* ── What a saved session is, read from what it holds ── */
  const LANG = { js: 'JavaScript', mjs: 'JavaScript', jsx: 'JavaScript', ts: 'TypeScript', tsx: 'TypeScript', py: 'Python', html: 'HTML', htm: 'HTML',
                 css: 'CSS', json: 'JSON', md: 'Markdown', go: 'Go', rs: 'Rust', java: 'Java', rb: 'Ruby', php: 'PHP', c: 'C', cpp: 'C++', cs: 'C#',
                 swift: 'Swift', kt: 'Kotlin', sql: 'SQL', sh: 'Shell', yml: 'YAML', yaml: 'YAML' };
  const extOf = (p) => { const m = /\.([a-z0-9]+)$/i.exec(p || ''); return m ? m[1].toLowerCase() : ''; };
  /* Studio's kinds, named once: the kind picker, the library's cards and its
     Type filter all say "Web page", never the stored word "page". */
  const KINDS = { page: 'Web page', slides: 'Slide deck', graphic: 'Poster or graphic', component: 'Component' };
  function facts(s){
    const st = s.state || {};
    if (s.kind === 'studio') {
      const arts = Array.isArray(st.artifacts) ? st.artifacts : [];
      const a = arts.find(x => x && x.id === st.activeId) || arts.find(x => x && x.html) || arts[0] || {};
      return { type: KINDS[a.type] ? tr(KINDS[a.type]) : tr('Design'), html: a.html || '', count: arts.length };
    }
    if (s.kind === 'lab') {
      const lang = st.lang === 'python' ? 'py' : st.lang === 'html' ? 'html' : 'js';
      return { type: LANG[lang], code: String(st.code || ''), lang, files: [], page: lang === 'html' ? String(st.code || '') : '' };
    }
    const files = Object.keys(st.project || {});
    const entry = (st.activePath && files.includes(st.activePath)) ? st.activePath
      : (files.find(f => /(^|\/)index\.html?$/i.test(f)) || files[0] || '');
    const code = entry ? String((st.project[entry] || {}).content || '') : String(st.curCode || '');
    const lang = entry ? extOf(entry) : (st.curLang || st.lang || 'js');
    const ref = !files.length && st.projectRef ? st.projectRef : null;   // kept in the browser's database (big-project.js)
    const type = files.some(f => /\.html?$/i.test(f)) || (ref && ref.web) ? tr('Web app') : (LANG[lang] || tr('Code'));
    let page = '';
    try { page = (typeof _devProjectPreviewHTML === 'function' && files.length) ? (_devProjectPreviewHTML(st.project) || '') : ''; } catch (e) {}
    if (!page && st.lastHTML) page = String(st.lastHTML);
    return { type, code, lang, entry, files, page, ref };
  }

  /* ── The page around the work ── */
  function frame(p){
    /* Coding's code panel and its colours, fetched the moment Coding opens so
       pressing Code is instant (owner, Dec 15, queue 38) - not before: this
       file itself is fetched for everyone when the page is idle. */
    if (p === 'script') { try { _lazyLoad('code-view.js', () => typeof window._devDeploy === 'function'); _lazyLoad('code-colour.js', () => !!window._codeEditor); } catch (e) { console.warn('[AMV] could not prefetch the code panel', e); } }
    document.body.classList.add('ws-on');
    document.body.classList.toggle('ws-studio', p === 'studio');
    const crumb = document.getElementById('nav-crumb');
    if (crumb) crumb.replaceChildren(el('span', 'nav-crumb-t', tr(PLACE[p].name)));
    /* The AMV name is the other way back (owner, Dec 10). */
    const brand = document.getElementById('app-brand');
    if (brand && !brand._ws) {
      brand._ws = true;
      const go = () => { if (document.body.classList.contains('ws-on')) setTab('chat'); };
      brand.addEventListener('click', go);
      brand.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    }
    if (brand) { brand.setAttribute('role', 'link'); brand.tabIndex = 0; brand.setAttribute('aria-label', tr('Back to AMV')); }
    side(p);
  }
  /* Help opened from here (S.tab is 'help') is a page of the same frame: none of its rows is the one you are on. */
  function side(p){
    const nav = document.getElementById('ws-side'); if (!nav) return;
    nav.setAttribute('aria-label', tr(PLACE[p].name));
    const list = el('div', 'ws-nav');
    for (const [k, label] of PLACE[p].nav) {
      const b = el('button', 'ws-nav-i'); b.type = 'button'; b.setAttribute('data-ws', k);
      b.appendChild(svg(IC[NAV_IC[k]], 17)); b.appendChild(el('span', '', tr(label)));
      const here = S.tab !== 'help' && _WS_HOME[p] && (k === 'library' || k === 'plugins') && ST.pane[p] === k;
      if (here) { b.classList.add('on'); b.setAttribute('aria-current', 'page'); }
      b.addEventListener('click', (e) => act(p, k, b, e));
      list.appendChild(b);
    }
    /* SEARCH ONCE THE LIST IS LONG (owner, Dec 15, suggestion 37): past ten,
       a box above Recents narrows them by name as you type - every one this
       device keeps, not only the forty drawn. */
    const all = sessionsOf(p), q = String(ST.rq[p] || '').trim().toLowerCase();
    const rows = (q ? all.filter(s => String(s.title || '').toLowerCase().includes(q)) : all).slice(0, 40);
    const rec = el('div', 'ws-rec');
    if (all.length > 10 || q) {
      const box = el('div', 'ws-rec-q');
      box.appendChild(svg(IC.search, 15));
      const inp = el('input'); inp.type = 'search'; inp.id = 'ws-rec-q-' + p; inp.value = ST.rq[p] || '';
      inp.placeholder = tr(p === 'studio' ? 'Search designs' : 'Search projects'); inp.setAttribute('aria-label', inp.placeholder);
      inp.addEventListener('input', () => { const at = inp.selectionStart; ST.rq[p] = inp.value; side(p); const again = document.getElementById(inp.id); if (again) { again.focus(); try { again.setSelectionRange(at, at); } catch (e) {} } });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Escape' && inp.value) { e.stopPropagation(); ST.rq[p] = ''; side(p); const again = document.getElementById(inp.id); if (again) again.focus(); } });
      box.appendChild(inp); rec.appendChild(box);
    }
    /* One heading over one list, as in chat (owner, Dec 22): it folds, and what is pinned
       is on top of it with a pin, not under a heading of its own. */
    const h = el('button', 'rec-h', tr('Recents')); h.type = 'button'; h.setAttribute('aria-controls', 'ws-rec-l');
    h.appendChild(svg(IC.down, 14));
    h.addEventListener('click', () => { _recentsFlip('amv_recents_shut_ws'); side(p); const again = nav.querySelector('.rec-h'); if (again) again.focus(); });
    rec.appendChild(h);
    const body = el('div', 'ws-rec-l'); body.id = 'ws-rec-l'; body.hidden = _recentsHead(h, 'amv_recents_shut_ws', !!q); rec.appendChild(body);
    if (!rows.length) body.appendChild(el('p', 'ws-rec-none', tr(q ? 'Nothing here matches that.' : 'What you make here is listed here.')));
    const cur = S.tab === 'help' ? '' : openId(p);
    for (const s of rows) {
      const row = el('div', 'ws-rec-row' + (s.id === cur ? ' on' : ''));
      const b = el('button', 'ws-rec-i', s.title || tr('Untitled')); b.type = 'button'; b.title = s.title || '';
      if (s.id === cur) b.setAttribute('aria-current', 'page');
      b.addEventListener('click', () => openSession(s.id));
      const m = el('button', 'ws-rec-m'); m.type = 'button'; m.setAttribute('aria-label', fill('More for {0}', s.title || tr('Untitled')));
      m.appendChild(svg(IC.more, 15));
      m.addEventListener('click', (e) => { e.stopPropagation(); sessMenu(m, s); });
      row.appendChild(b); if (s.pinned) { const pin = svg(IC.pin, 13); pin.classList.add('rec-pin'); pin.removeAttribute('aria-hidden'); pin.setAttribute('role', 'img'); pin.setAttribute('aria-label', tr('Pinned')); row.appendChild(pin); }
      /* Something waits to be sent in it: here, or in one of its designs. */
      if (_waits(s.id) || ((s.state && s.state.artifacts) || []).some(a => a && _waits(a.id))) { const w = svg(IC.clock, 13); w.classList.add('rec-pin', 'rec-wait'); w.removeAttribute('aria-hidden'); w.setAttribute('role', 'img'); w.setAttribute('aria-label', tr('Something waits to be sent here')); row.appendChild(w); }
      row.appendChild(m); body.appendChild(row);
    }
    nav.replaceChildren(list, rec);
  }
  function act(p, k, b){
    closeSide();
    if (k === 'new') return window._wsNew(p);
    /* Leaving work for the library goes the way the old Library button did
       - saved to Recents and let go - now that the button is gone while you
       work (owner, Dec 15). Its handler is the surface's own leave. */
    const home = document.getElementById('bld-home');
    if (k === 'library' && home && !_WS_HOME[p]) { ST.pane[p] = 'library'; home.click(); return; }
    if (k === 'search' || k === 'library') { ST.pane[p] = 'library'; _wsLibrary(p); if (k === 'search') setTimeout(() => { const i = document.getElementById('ws-q'); if (i) i.focus(); }, 0); return; }
    if (k === 'plugins') { ST.pane[p] = 'plugins'; _wsLibrary(p); return; }
    if (k === 'more') return moreMenu(p, b);
  }
  function openSession(id){
    closeSide();
    try { _sessResume(id); } catch (e) { try { console.error('AMV: the session could not be opened', e); } catch (_) {} }
  }

  /* A small menu, built from DOM, closed by a click anywhere else or Escape. */
  function menu(at, items){
    /* A second press on what opened it closes it (owner, Dec 11). */
    const was = document.querySelector('.ws-menu');
    if (was && was._at === at) { was._close(); return; }
    document.querySelectorAll('.ctxm').forEach(m => { if (m._close) m._close(); else m.remove(); });
    const m = el('div', 'ctxm ws-menu'); m.setAttribute('role', 'menu');
    for (const it of items) {
      if (!it) { m.appendChild(el('div', 'ctxd')); continue; }
      const i = el('button', 'ctxi' + (it.danger ? ' danger' : ''), it.label); i.type = 'button'; i.setAttribute('role', 'menuitem');
      i.addEventListener('click', () => { close(); it.go(); });
      m.appendChild(i);
    }
    document.body.appendChild(m);
    const r = at.getBoundingClientRect();
    const left = parseFloat(_menuX(r, m.offsetWidth));
    let top = r.bottom + 4; if (top + m.offsetHeight > innerHeight - 8) top = Math.max(8, r.top - m.offsetHeight - 4);
    m.style.left = left + 'px'; m.style.top = top + 'px';
    m._at = at; m._close = close; at.setAttribute('aria-expanded', 'true');
    /* A press on the opener is left to the opener, which closes it. */
    const out = (e) => { if (!m.contains(e.target) && !at.contains(e.target)) close(); };
    const esc = (e) => { if (e.key === 'Escape') { close(); try { at.focus(); } catch (_) {} } };
    function close(){ m.remove(); at.setAttribute('aria-expanded', 'false'); document.removeEventListener('click', out, true); document.removeEventListener('keydown', esc, true); }
    setTimeout(() => { document.addEventListener('click', out, true); document.addEventListener('keydown', esc, true); }, 0);
    try { m.querySelector('button').focus(); } catch (e) {}
  }
  function sessMenu(at, s){
    menu(at, [
      { label: tr('Open'), go: () => openSession(s.id) },
      { label: tr(s.pinned ? 'Unpin' : 'Pin'), go: () => pin(s) },
      /* RENAME, AS A CHAT CAN BE (customer test 45, Dec 20): a project kept the
         name of its first request or page, with no way to change it. A name
         the person types is theirs and is never recomputed (userTitle). */
      { label: tr('Rename'), go: () => rename(s) },
      null,
      { label: tr('Delete'), danger: true, go: () => {
          const del = () => { try { _sessDelete(s.id); } catch (e) {} if (S.tab === 'script' || S.tab === 'studio') renderBuildView(); toast(tr('Deleted'), 'info', 2000); };
          if (typeof confirmDestructive === 'function') confirmDestructive(tr(s.kind === 'studio' ? 'Delete this design?' : 'Delete this project?'), tr('It is removed from this device and from your account. This cannot be undone.'), del, { confirm: tr('Delete') });
          else del();
        } },
    ]);
  }
  async function rename(s){
    let v = '';
    try { v = await _showModalAsync({ title: tr(s.kind === 'studio' ? 'Rename design' : 'Rename project'), body: '', placeholder: tr('Name'), defaultValue: s.title || '', okText: tr('Save'), cancelText: tr('Cancel') }); } catch (e) { return; }
    v = String(v || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!v || v === s.title) return;
    s.userTitle = v; s.title = v;
    if (s.kind === 'dev') { s.state = Object.assign({}, s.state, { name: v }); try { if (_activeSession.dev === s.id) _DEV.name = v; } catch (e) {} }
    _persistSessions();
    try { renderHist(); } catch (e) {}
    side(place()); if (_WS_HOME[place()]) library(place());
    toast(tr('Renamed'), 'success', 2000);
  }
  function moreMenu(p, at){
    const items = [];
    if (p === 'studio' && typeof openDNA === 'function') items.push({ label: tr('Design DNA'), go: () => openDNA() });
    /* VS Code help lives with Code, not on Connections (Build 26 audit A019):
       the extension and its key, or the whole folder through your computer. */
    if (p === 'script' && typeof _devConnectVSCode === 'function') items.push({ label: tr('AMV in VS Code'), go: () => _devConnectVSCode() });
    items.push({ label: tr('Settings'), go: () => goSettings() });
    if (typeof openShortcuts === 'function') items.push({ label: tr('Keyboard shortcuts'), go: () => openShortcuts() });
    items.push({ label: tr('Help'), go: () => setTab('help') });
    items.push(null, { label: tr('Back to AMV'), go: () => setTab('chat') });
    menu(at, items);
  }

  /* ── The library: this place's own sessions, newest first ── */
  function library(p){
    const vc = document.getElementById('vc'); if (!vc) return;
    const all = sessionsOf(p);
    const root = el('div', 'ws-lib');
    const head = el('header', 'ws-lib-h');
    head.appendChild(el('h1', 'ws-lib-t', tr(PLACE[p].lib)));
    const sw = el('label', 'ws-q');
    sw.appendChild(svg(IC.search, 15));
    const q = el('input'); q.id = 'ws-q'; q.type = 'search'; q.placeholder = tr('Search'); q.value = ST.q[p];
    q.setAttribute('aria-label', fill('Search {0}', tr(PLACE[p].lib)));
    sw.appendChild(q); head.appendChild(sw);
    root.appendChild(head);
    /* A link to work that is not here (Build 26 audit A082): said, with the
       library under it, never a blank screen or somebody else's project. */
    if (ST.missing[p]) {
      const m = el('p', 'ws-missing', tr(p === 'studio' ? 'That design is not on this account or this device, so your designs are shown instead.' : 'That project is not on this account or this device, so your projects are shown instead.'));
      m.setAttribute('role', 'status'); root.appendChild(m); ST.missing[p] = false;
    }

    /* Filters come from what is there, so none of them can ever be empty. */
    const bar = el('div', 'ws-lib-bar');
    const types = [...new Set(all.map(s => facts(s).type).filter(Boolean))].slice(0, 8);
    const tf = select(tr('Type'), [['', tr('All types')]].concat(types.map(t => [t, t])), ST.type[p], (v) => { ST.type[p] = v; draw(); });
    const anyHanded = all.some(s => s.ho);
    const wf = anyHanded ? select(tr('From'), [['', tr('Anyone')], ['me', tr('You')], ['ho', tr('Handed to you')]], ST.who[p], (v) => { ST.who[p] = v; draw(); }) : null;
    const sf = select(tr('Sort'), [['recent', tr('Most recent')], ['name', tr('Name')]], ST.sort, (v) => { ST.sort = v; draw(); });
    const left = el('div', 'ws-lib-l'); left.appendChild(tf); if (wf) left.appendChild(wf); left.appendChild(sf);
    const right = el('div', 'ws-lib-r');
    const seg = el('div', 'ws-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', tr('Layout'));
    for (const [k, label] of [['grid', 'Grid'], ['list', 'List']]) {
      const b = el('button', 'ws-seg-b'); b.type = 'button'; b.setAttribute('aria-label', tr(label)); b.title = tr(label);
      b.setAttribute('aria-pressed', String(layout() === k)); b.appendChild(svg(IC[k], 16));
      b.addEventListener('click', () => { try { localStorage.setItem('amv_ws_layout', k); } catch (e) {} seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); draw(); });
      seg.appendChild(b);
    }
    const nb = el('button', 'btn bp ws-new'); nb.type = 'button';
    nb.appendChild(svg(IC.add, 15)); nb.appendChild(el('span', '', tr(p === 'studio' ? 'New design' : 'New project')));
    nb.addEventListener('click', () => window._wsNew(p));
    right.appendChild(seg); right.appendChild(nb);
    bar.appendChild(left); bar.appendChild(right);
    root.appendChild(bar);

    /* EMPTY IS ONE THING TO DO (Build 26 A073): with nothing made yet there is
       nothing to search, filter, sort or lay out, and a second New button
       beside the one in the empty space is two answers to one question. */
    if (!all.length) { sw.hidden = true; bar.hidden = true; sw.style.display = 'none'; bar.style.display = 'none'; }
    const out = el('div', 'ws-out'); out.setAttribute('aria-live', 'polite');
    root.appendChild(out);
    q.addEventListener('input', () => { ST.q[p] = q.value; draw(); });
    vc.replaceChildren(root);

    function draw(){
      const needle = ST.q[p].trim().toLowerCase();
      let rows = all.filter(s => {
        const f = facts(s);
        if (ST.type[p] && f.type !== ST.type[p]) return false;
        if (ST.who[p] === 'ho' && !s.ho) return false;
        if (ST.who[p] === 'me' && s.ho) return false;
        if (!needle) return true;
        return ((s.title || '') + ' ' + f.type + ' ' + (f.files || []).join(' ')).toLowerCase().includes(needle);
      });
      if (ST.sort === 'name') rows = rows.slice().sort((a, b) => (a.title || '').localeCompare(b.title || ''));
      out.replaceChildren();
      if (!all.length) {
        const e = el('div', 'ws-empty');
        e.appendChild(el('p', 'ws-empty-t', tr(PLACE[p].empty)));
        e.appendChild(el('p', 'ws-empty-s', tr(PLACE[p].emptySub)));
        const b = el('button', 'btn bp', tr(p === 'studio' ? 'New design' : 'New project')); b.type = 'button';
        b.addEventListener('click', () => window._wsNew(p));
        e.appendChild(b); out.appendChild(e); return;
      }
      if (!rows.length) { out.appendChild(el('p', 'ws-none', tr('Nothing matches that.'))); return; }
      const grid = el('div', layout() === 'list' ? 'ws-list' : 'ws-grid');
      for (const s of rows) grid.appendChild(card(s, p));
      out.appendChild(grid);
      thumbs(grid);
      try { if (typeof _codeRender === 'function') _codeRender(grid); } catch (e) {}
    }
    draw();
  }
  function select(label, opts, val, on){
    const w = el('label', 'ws-sel');
    w.appendChild(el('span', 'sr-only', label));
    const s = el('select'); s.setAttribute('aria-label', label);
    for (const [v, t] of opts) { const o = el('option', '', t); o.value = v; if (v === val) o.selected = true; s.appendChild(o); }
    s.addEventListener('change', () => on(s.value));
    w.appendChild(s); return w;
  }
  function card(s, p){
    const f = facts(s);
    const c = el('div', 'ws-card');
    const open = el('button', 'ws-open'); open.type = 'button';
    open.setAttribute('aria-label', fill('Open {0}', s.title || tr('Untitled')));
    open.addEventListener('click', () => openSession(s.id));
    const th = el('div', 'ws-thumb'); th.setAttribute('aria-hidden', 'true');
    if (s.kind === 'studio') {
      if (f.html) { th.classList.add('ws-thumb-page'); th._html = f.html; }
      else th.appendChild(el('span', 'ws-thumb-none', tr('Not generated yet')));
    } else if (f.ref) {
      /* Its files are in the browser's database: the card reads them there,
         and says what it is if they hold no page. */
      th.classList.add('ws-thumb-page'); th._html = ''; th._sid = s.id; th._ref = true; th._kind = String(f.lang || 'code').toUpperCase();
    } else if (f.page) {
      /* The app itself, as its preview draws it (owner, Dec 11: a picture of
         the app, not its source). */
      th.classList.add('ws-thumb-page'); th._html = f.page;
      /* Its pictures are kept beside it on this device (big-project.js):
         the card draws them too once they are read. */
      if (s.kind === 'dev' && s.state && s.state.project) { th._sid = s.id; th._proj = s.state.project; }
    } else {
      /* No page to draw (a script, a notebook): what it is, not its source. */
      const n = el('div', 'ws-thumb-kind');
      n.appendChild(el('span', 'ws-thumb-lang', String(f.lang || 'code').toUpperCase()));
      if (f.entry) n.appendChild(el('span', 'ws-thumb-file', f.entry.split('/').pop()));
      th.appendChild(n);
    }
    const meta = el('div', 'ws-meta');
    meta.appendChild(el('span', 'ws-meta-t', s.title || tr('Untitled')));
    const sub = [fill('Edited {0}', typeof _agoLabel === 'function' ? _agoLabel(s.updated) : ''), f.type];
    if (s.ho) sub.push(tr('Handed to you'));
    meta.appendChild(el('span', 'ws-meta-s', sub.filter(Boolean).join(' · ')));
    open.appendChild(th); open.appendChild(meta);
    const more = el('button', 'ws-card-m'); more.type = 'button';
    more.setAttribute('aria-label', fill('More for {0}', s.title || tr('Untitled')));
    more.appendChild(svg(IC.more, 16));
    more.addEventListener('click', (e) => { e.stopPropagation(); sessMenu(more, s); });
    c.appendChild(open); c.appendChild(more);
    return c;
  }
  /* A design's preview is the design itself, in the same sandboxed frame the
     canvas uses (preview.html, opaque origin), drawn at desktop width and
     scaled down. Only cards on screen get a frame. */
  function thumbs(grid){
    const hosts = [...grid.querySelectorAll('.ws-thumb-page')];
    if (!hosts.length) return;
    const fit = (h) => { const f = h.querySelector('iframe'); if (f) f.style.transform = 'scale(' + (h.clientWidth / 1280) + ')'; };
    const make = (h) => {
      if (h._made || typeof _previewSend !== 'function') return;
      h._made = true;
      /* Its kept pictures (and, for a big project, its files) are read first
         and the frame is pointed ONCE - a second page a moment later reloads
         it, which is what crashed the browser in LESSONS 697. */
      let sent = false;
      const go = (html) => {
        if (sent) return; sent = true;
        if (!html) { h.classList.remove('ws-thumb-page'); const n = el('div', 'ws-thumb-kind'); n.appendChild(el('span', 'ws-thumb-lang', h._kind || 'CODE')); h.appendChild(n); return; }
        const f = document.createElement('iframe');
        f.setAttribute('sandbox', 'allow-scripts'); f.setAttribute('tabindex', '-1'); f.setAttribute('aria-hidden', 'true');
        f.setAttribute('title', ''); f.className = 'ws-thumb-frame';
        h.appendChild(f); fit(h);
        try { _previewSend(f, html); } catch (e) {}
      };
      if (!h._sid || typeof _lazyLoad !== 'function') { go(h._html); return; }
      setTimeout(() => go(h._html), 2500);   // a slow store never leaves a card blank
      _lazyLoad('big-project.js', () => !!window._bpAssetsGet).then(async (k) => {
        if (!k) return go(h._html);
        const proj = h._ref ? await window._bpProjectGet(h._sid) : h._proj;
        const assets = await window._bpAssetsGet(h._sid);
        go(proj && (h._ref || (assets && Object.keys(assets).length)) ? (window._wsPreviewHTML(proj, assets || {}) || h._html) : h._html);
      }).catch(() => go(h._html));
    };
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((es) => es.forEach(e => { if (e.isIntersecting) { make(e.target); io.unobserve(e.target); } }), { rootMargin: '200px' });
      hosts.forEach(h => io.observe(h));
    } else hosts.forEach(make);
    if ('ResizeObserver' in window) { const ro = new ResizeObserver(() => hosts.forEach(fit)); hosts.forEach(h => ro.observe(h)); }
  }

  /* ── Plugins, without leaving the page ── */
  function plugins(p){
    const vc = document.getElementById('vc'); if (!vc) return;
    const root = el('div', 'ws-lib ws-plugins');
    /* The pane brings its own heading, with Import and From GitHub in it. */
    const host = el('div', 'ws-pl'); const w = el('span', 'wait'); w.setAttribute('role', 'status'); w.append(el('span', 'spin'), el('span', 'sr-only', tr('Loading…'))); host.appendChild(w);
    root.appendChild(host); vc.replaceChildren(root);
    _skillsLoad().then(ok => {
      if (!host.isConnected) return;
      if (ok && typeof _pluginsPane === 'function') { host.replaceChildren(); _pluginsPane(host); return; }
      host.replaceChildren(el('p', 'ws-none', tr('That could not be loaded. Check your connection and try again.')));
    });
  }

  /* ── New: the session that was open is saved to Recents, then the place
     starts empty on its new-session screen (owner, Dec 10: "if I exit and
     open a new one it should open a completely new one"). ── */
  window._wsNew = function(p){
    p = p === 'studio' ? 'studio' : 'script';
    if (p === 'studio') {
      if (_STUDIO.generating) { toast(tr('A design is still being made. Wait for it to finish, then start a new one.'), 'info', 4500); return; }
      try { _sessLeave('studio'); } catch (e) {}
      try { _resetToolState('studio'); } catch (e) {}
      _STUDIO.atHome = true; _STUDIO.openWip = false;
    } else {
      if (_DEV.busy || (typeof _LAB !== 'undefined' && _LAB.busy)) { toast(tr('A build is still running here. Stop it, or wait for it to finish, before starting another.'), 'info', 4500); return; }
      for (const k of ['dev', 'lab']) { try { _sessLeave(k); } catch (e) {} try { _resetToolState(k); } catch (e) {} }
      S.buildMode = 'code';
    }
    _WS_HOME[p] = false;
    if (S.tab !== p) setTab(p); else renderBuildView();
    setTimeout(() => { const t = document.getElementById(p === 'studio' ? 'dsn-prompt' : 'dev-msg'); if (t) t.focus(); }, 0);
  };

  /* On a phone the left bar is a drawer; on a computer the menu button hides
     and shows it. */
  function closeSide(){ document.body.classList.remove('ws-side-open'); }
  window._wsSideToggle = function(){
    if (matchMedia('(max-width:720px)').matches) document.body.classList.toggle('ws-side-open');
    else document.body.classList.toggle('ws-side-cl');
  };
  document.addEventListener('click', (e) => {
    if (!document.body.classList.contains('ws-side-open')) return;
    if (!e.target.closest('#ws-side') && !e.target.closest('#tsb')) closeSide();
  }, true);

  /* INTERACTIVE DESIGNS (owner, Dec 13: "people can create these crazy
     interactive models with Studio"). A design may load these exact files and
     nothing else from outside: each pinned to one version, from the npm
     package of that version as jsDelivr serves it, with the integrity hash of
     its bytes - so a design runs exactly the code it was written against, or
     the browser refuses it. Hashes computed from the npm tarballs, Dec 13. */
  const LIBS = [
    ['3D (three.js r128)', 'https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js', 'sha384-CI3ELBVUz9XQO+97x6nwMDPosPR5XvsxW2ua7N1Xeygeh1IxtgqtCkGfQY9WWdHu'],
    ['orbit controls for three.js, load after it, then THREE.OrbitControls', 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js', 'sha384-wagZhIFgY4hD+7awjQjR4e2E294y6J2HSnd8eTNc15ZubTeQeVRZwhQJ+W6hnBsf'],
    ['animation (GSAP 3.12.5)', 'https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js', 'sha384-g4NTh/Iv5PPU4xPyhEWqPcwtNXOvdaDI8LLnyYfyNZOjKJeYQyjzQ9X5275eBjpt'],
    ['charts (Chart.js 4.4.1)', 'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.js', 'sha384-dug+JxfBvklEQdJ4AYuBBAIScUz0bVN73xpy273gcAwHjb3qI0fXmuYNaNfdyYJG'],
    /* MAPS (Dec 14, catalog gap design.geo_maps): country and region maps
       from real boundaries, no tiles - d3's projections and paths, and
       topojson to read the boundaries below. Street maps need a tile
       provider, which is the owner's choice and not made here. */
    ['maps (d3 7.9.0: d3.geoNaturalEarth1, d3.geoPath, scales)', 'https://cdn.jsdelivr.net/npm/d3@7.9.0/dist/d3.min.js', 'sha384-CjloA8y00+1SDAUkjs099PVfnY2KmDC2BZnws9kh8D/lX1s46w6EPhpXdqMfjK6i'],
    ['map boundaries reader (topojson-client 3.1.0: topojson.feature)', 'https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/dist/topojson-client.min.js', 'sha384-Ukv1p/xTma6P4/2bY5KzWBw+ydSpXmhCMtyciIQVDJ1RmOxtCYNMF1uXT9T63H67'],
  ];
  /* The boundaries themselves are data, fetched with the same integrity
     check a script gets: Natural Earth 4.1.0 (public domain) as world-atlas
     2.0.2 publishes it, hashed from the npm package, Dec 14. */
  const MAP_DATA = [
    ['world countries, simplified (fast)', 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json', 'sha384-yOCJ+8ShBm8UDqtAVtAvxTDDf4gXo5edxl/YG0FmVC5OTmqVLl7utuVGBDEeZWHf'],
    ['world countries, detailed', 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json', 'sha384-Aw4s9pX1PTPntIYkZ/qV9IYiF5Gv8eTl6Dd/TT56zfO1Wwd+owFwYUuuXNUMrWkc'],
  ];
  window._studioLibs = 'Studio makes things people see and play with: interactive 3D models, animations, data visuals, pages, posters and slides. When a design needs 3D, animation or charts, you may load ONLY these files, exactly as written, each as <script src="URL" integrity="HASH" crossorigin="anonymous"></script> - '
    + LIBS.map(l => l[0] + ': ' + l[1] + ' ' + l[2]).join('; ') + '. For a map of countries, load d3 and topojson-client and get the boundaries ONLY with fetch(URL, { integrity: HASH }) from: '
    + MAP_DATA.map(l => l[0] + ': ' + l[1] + ' ' + l[2]).join('; ') + ' - then topojson.feature(data, data.objects.countries); each country has properties.name and an id that is its ISO 3166-1 numeric code as a string ("076" is Brazil). Credit "Boundaries: Natural Earth" on the map and say borders are shown as Natural Earth draws them. There are no street maps or map tiles. Nothing else from outside except Google Fonts. Anything interactive works with a mouse, a finger and the keyboard. A 3D renderer is sized with renderer.setPixelRatio(window.devicePixelRatio), so a still taken in 4K is sharp. Artwork meant to be edited later (an illustration, a diagram, a logo, an infographic) is drawn as ONE inline <svg> with a viewBox, alone in the body, so it downloads as shapes a vector editor can change. ';
  window._studioLibList = LIBS;
  window._studioMapData = MAP_DATA;
  /* A PROJECT AS ONE PAGE, FOR ITS PREVIEW (owner, Dec 13, queue item 5:
     "Preview does not work for the uploaded project"). The old builder took
     the first .html file in the alphabet and swapped in any stylesheet or
     script whose NAME appeared in a tag - so an uploaded site previewed its
     docs page, or a stylesheet from the wrong folder, and a page made of
     modules (`import ... from './x.js'`) ran none of them.

     Now: the page is the built one if there is one (dist, build, out,
     _site), else the shallowest index.html; every file it names is found
     RELATIVE TO IT, as a browser would; stylesheets (and their @imports) are
     put inside the page; classic scripts are put inside; module scripts and
     everything they import are given to the page through an import map, each
     module's own imports rewritten to the files they name; pictures, fonts
     and sound come from the copies the upload kept for the preview
     (_DEV.assets - never sent to AMV). A project that needs a build step
     first (React, Vue, TypeScript source) is said plainly, not drawn blank. */
  const PV_MIME = { svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', ico: 'image/x-icon', bmp: 'image/bmp',
    woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', mp4: 'video/mp4', webm: 'video/webm',
    css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', txt: 'text/plain', html: 'text/html', xml: 'application/xml' };
  window._wsMime = (name) => PV_MIME[(String(name).split('.').pop() || '').toLowerCase()] || '';
  window._wsPreviewHTML = function(proj, assets){
    window._wsPreviewWhy = '';
    const P = proj || _DEV.project || {}, A = assets || (!proj && _DEV.assets) || {};
    const files = Object.keys(P).filter(k => P[k] && typeof P[k].content === 'string');
    const has = new Set(files);
    const depth = (p) => p.split('/').length;
    const by = (a, b) => depth(a) - depth(b) || a.localeCompare(b);
    const htmls = files.filter(p => /\.html?$/i.test(p) && !/(^|\/)node_modules\//.test(p)).sort(by);
    if (!htmls.length) return null;
    const idx = htmls.filter(p => /(^|\/)index\.html?$/i.test(p));
    const built = idx.find(p => /(^|\/)(dist|build|out|_site)\/index\.html?$/i.test(p));
    const entry = built || idx[0] || htmls[0];
    const dirOf = (p) => p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : '';
    const root = dirOf(entry);
    const norm = (path) => { const out = []; for (const seg of path.split('/')) { if (seg === '..') out.pop(); else if (seg && seg !== '.') out.push(seg); } return out.join('/'); };
    const outside = (u) => /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(u);
    /* A name as the browser would read it from `from`: relative to that file,
       or from the site's top when it starts with "/". */
    const find = (from, ref, pool) => {
      if (!ref || outside(ref)) return null;
      let clean = ref.split(/[?#]/)[0]; try { clean = decodeURI(clean); } catch (e) {}
      const tries = clean.startsWith('/') ? [norm(root + clean.slice(1)), norm(clean.slice(1))] : [norm(dirOf(from) + clean)];
      for (const t of tries) if (pool(t)) return t;
      return null;
    };
    const text = (t) => has.has(t), asset = (t) => Object.prototype.hasOwnProperty.call(A, t);
    const any = (t) => text(t) || asset(t);
    const ext = (p) => (p.split('.').pop() || '').toLowerCase();
    const dataOf = (p) => asset(p) ? A[p] : 'data:' + (PV_MIME[ext(p)] || 'text/plain') + ';charset=utf-8,' + encodeURIComponent(P[p].content);
    const needsBuild = (name) => /\.(jsx|tsx|ts|vue|svelte)$/i.test(name.split(/[?#]/)[0]);
    let needs = '';
    /* Stylesheets, with their @imports and the pictures and fonts they name. */
    const css = (from, src, seen) => String(src)
      .replace(/@import\s+(?:url\(\s*)?(['"]?)([^'")\s;]+)\1\s*\)?\s*;/g, (m, q, u) => {
        const f = find(from, u, text); if (!f) return m;
        if (seen.has(f)) return ''; const s2 = new Set(seen); s2.add(f); return css(f, P[f].content, s2); })
      .replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, q, u) => { if (/^data:/i.test(u)) return m; const f = find(from, u, any); return f ? 'url("' + dataOf(f) + '")' : m; });
    /* Modules: each one's imports point at the files they name, through the
       import map, so a page of modules runs as it would from a server. */
    const imap = {}, made = new Set();
    /* Names the page maps itself (a library from a CDN, say) are not build-tool names. */
    let known = {};
    const mapped = (u) => Object.prototype.hasOwnProperty.call(known, u) || Object.keys(known).some(k => k.endsWith('/') && u.startsWith(k));
    const IMP = /(\bimport\s*(?:[\w$*{}\s,]+?\s*from\s*)?|\bexport\s*(?:[\w$*{}\s,]+?\s*)from\s*|\bimport\s*\(\s*)(['"])([^'"\n]+)\2/g;
    const mod = (from, code) => String(code).replace(IMP, (m, pre, q, u) => {
      if (!/^(\.{1,2}\/|\/)/.test(u)) { if (!needs && /^[@a-z]/i.test(u) && !/^(https?|data|blob):/i.test(u) && !mapped(u)) needs = u; return m; }
      if (needsBuild(u)) { needs = needs || u; return m; }
      const f = find(from, u, text) || find(from, u + '.js', text) || find(from, u.replace(/\/?$/, '/index.js'), text);
      if (!f) return m;
      if (!made.has(f)) { made.add(f); imap['@amv/' + f] = 'data:text/javascript;charset=utf-8,' + encodeURIComponent(/\.json$/i.test(f) ? 'export default ' + P[f].content : mod(f, P[f].content)); }
      return pre + q + '@amv/' + f + q;
    });
    const safe = (js) => String(js).replace(/<\/script/gi, '<\\/script');
    let doc;
    try { doc = new DOMParser().parseFromString(P[entry].content, 'text/html'); } catch (e) { return P[entry].content; }
    const ownMap = doc.querySelector('script[type="importmap"]');
    if (ownMap) { try { known = (JSON.parse(ownMap.textContent) || {}).imports || {}; } catch (e) { known = {}; } }
    doc.querySelectorAll('link[href]').forEach(l => {
      const rel = (l.getAttribute('rel') || '').toLowerCase(), f = find(entry, l.getAttribute('href'), rel.includes('stylesheet') ? text : any);
      if (!f) return;
      if (rel.includes('stylesheet')) { const st = doc.createElement('style'); if (l.media) st.media = l.media; st.textContent = css(f, P[f].content, new Set([f])); l.replaceWith(st); }
      else if (/icon|preload|apple-touch-icon/.test(rel)) l.setAttribute('href', dataOf(f));
    });
    doc.querySelectorAll('style').forEach(st => { st.textContent = css(entry, st.textContent, new Set()); });
    doc.querySelectorAll('[style]').forEach(e => { e.setAttribute('style', css(entry, e.getAttribute('style'), new Set())); });
    const late = [];
    doc.querySelectorAll('script').forEach(sc => {
      const src = sc.getAttribute('src'), isMod = (sc.getAttribute('type') || '').toLowerCase() === 'module';
      if (src && needsBuild(src)) { needs = needs || src; return; }
      if (src) {
        const f = find(entry, src, text); if (!f) return;
        const n = doc.createElement('script');
        for (const at of [...sc.attributes]) if (!/^(?:src|integrity|crossorigin|defer|async)$/.test(at.name)) n.setAttribute(at.name, at.value);
        n.textContent = safe(isMod ? mod(f, P[f].content) : P[f].content);
        /* "defer" and "async" mean nothing on a script written inside the page: it ran before the page
           was there and found nothing (found Dec 22). These go last, in the order the page names them. */
        if (!isMod && (sc.hasAttribute('defer') || sc.hasAttribute('async'))) { late.push(n); sc.remove(); } else sc.replaceWith(n);
      } else if (isMod) sc.textContent = safe(mod(entry, sc.textContent));
    });
    late.forEach(n => (doc.body || doc.documentElement).appendChild(n));
    doc.querySelectorAll('img[src],source[src],video[src],audio[src],video[poster],input[type="image"][src],image[href]').forEach(e => {
      for (const at of ['src', 'poster', 'href']) { const v = e.getAttribute(at); if (!v || /^data:/i.test(v)) continue; const f = find(entry, v, any); if (f) e.setAttribute(at, dataOf(f)); }
    });
    doc.querySelectorAll('img[srcset],source[srcset]').forEach(e => {
      e.setAttribute('srcset', e.getAttribute('srcset').split(',').map(part => { const [u, ...rest] = part.trim().split(/\s+/); const f = find(entry, u, any); return [f ? dataOf(f) : u, ...rest].join(' '); }).join(', '));
    });
    if (needs && !built) {
      window._wsPreviewWhy = fill('This project needs a build step before a browser can show it (its page loads {0}). Build it - for example npm run build - and upload the built folder (dist), or open the project on your computer with AMV.', needs);
      return null;
    }
    if (Object.keys(imap).length) {
      /* One import map per page: the page's own, with these added, or a new one first in its head. */
      if (ownMap) { let own = {}; try { own = JSON.parse(ownMap.textContent) || {}; } catch (e) {} own.imports = Object.assign({}, own.imports || {}, imap); ownMap.textContent = JSON.stringify(own); }
      else { const im = doc.createElement('script'); im.type = 'importmap'; im.textContent = JSON.stringify({ imports: imap }); const head = doc.head || doc.documentElement; head.insertBefore(im, head.firstChild); }
    }
    return '<!doctype html>\n' + doc.documentElement.outerHTML;
  };

  /* WHERE YOU WERE IS IN THE ADDRESS (Build 26 audit A077, A078, A081).
     The open project or design is written into the address as ?w=<id>, so a
     refresh comes back to it, a link opens it, and two browser tabs each keep
     their own - nothing shared between tabs is overwritten. The id is only
     looked up in this account's own saved work. */
  function addr(id){
    try {
      const u = new URL(location.href);
      if (id) u.searchParams.set('w', id); else u.searchParams.delete('w');
      const to = u.pathname + u.search + u.hash;
      if (to !== location.pathname + location.search + location.hash) history.replaceState(history.state, '', to);
    } catch (e) {}
  }
  let asked = null;
  window.addEventListener('amv:sessions-changed', () => { if (_wsHere() && S.tab !== 'help') addr(openId(place())); });
  /* UNSENT TEXT IS KEPT (A079): what is typed in Coding's, Lab's or Studio's
     box is kept for this account and this project or design, put back when it
     is drawn again - after a refresh, a crash or a trip elsewhere - with one
     quiet line saying so. It is let go once the box is empty again, which is
     what sending does. */
  const DRAFT = ['dev-msg', 'dsn-prompt', 'studio-refine', 'lab-ask'];
  const dKey = (id) => 'amv_wsdraft_' + id + '_' + (openId(place()) || 'new');
  document.addEventListener('input', (e) => {
    const t = e.target; if (!t || !DRAFT.includes(t.id)) return;
    saveStr(dKey(t.id), t.value);
    const k = document.querySelector('.ws-kept'); if (k) k.remove();
  }, true);
  /* ENTER STARTS A DESIGN, AS IT SENDS IN CHAT AND CODING (customer walk,
     Dec 20): in Studio's new-design box it only added a line. Shift+Enter
     still does; text being composed (an IME) is left alone. */
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (!t || t.id !== 'dsn-prompt' || e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229) return;
    e.preventDefault(); if (typeof designGo === 'function') designGo();
  }, true);
  const settle = () => setTimeout(() => DRAFT.forEach(id => { const t = document.getElementById(id); if (t && !t.value.trim() && loadStr(dKey(id))) saveStr(dKey(id), ''); }), 80);
  document.addEventListener('click', settle, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter') settle(); }, true);
  function draftsBack(){
    DRAFT.forEach(id => {
      const t = document.getElementById(id); if (!t || t.value) return;
      const v = loadStr(dKey(id)) || ''; if (!v) return;
      t.value = v;
      try { t.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
      saveStr(dKey(id), v);
      if (!document.querySelector('.ws-kept') && t.parentElement) {
        const n = el('p', 'ws-kept', tr('Your unsent message was kept.')); n.setAttribute('role', 'status');
        t.parentElement.insertAdjacentElement('beforebegin', n);
      }
    });
  }
  window.renderWorkspaceView = function(){
    const p = place();
    if (asked === null) asked = (typeof _W0 === 'string' && _W0) || new URLSearchParams(location.search).get('w') || '';
    if (asked) {
      const want = asked; asked = '';
      const rec = (Array.isArray(_SESSIONS) ? _SESSIONS : []).find(x => x && x.id === want);
      /* A refresh with work open: how long until it is back, measured from the
         moment the page was asked for (journey, 02-state.js). */
      const back = (end) => { if (want === _W0) journey('restore', end, performance.now()); };
      if (rec && PLACE[p].kinds.includes(rec.kind)) { back('ok'); if (openId(p) !== want) { _sessResume(want, true); return; } }
      else { back('fail'); ST.missing[p] = true; _WS_HOME[p] = true; addr(''); }
    }
    frame(p);
    if (_WS_HOME[p]) { addr(''); return ST.pane[p] === 'plugins' ? plugins(p) : library(p); }
    addr(openId(p));
    ST.pane[p] = 'library';
    const kind = p === 'studio' ? 'studio' : _wsKind('script');
    (kind === 'studio' ? renderDesignView : kind === 'lab' ? renderLabView : renderCodeView)();
    /* setTab adds the phone's Editor/Output switch as soon as it has drawn,
       which is before this file has arrived on a first visit - so it is added
       here once the screen is really there. The code workspace may itself be
       arriving; its own load comes first. */
    /* WHAT EACH IS FOR (owner, Dec 13: "make it clear what Studio is used for
       and what Coding is used for"). One quiet line under the question, and
       Studio's example is something you look at and play with, not a site
       to run - that is Coding's. */
    const purpose = () => {
      const head = document.querySelector('#vc .build-head .pghd-l');
      if (head && !head.querySelector('.ws-for')) head.appendChild(el('p', 'ws-for', kind === 'studio'
        ? tr('Design anything you can see and play with - interactive 3D models, animations, landing pages, posters and slides.')
        : tr('Build things that run - apps, games, tools and whole products like AMV, from a first idea or your own code.')));
      const dp = document.getElementById('dsn-prompt');
      if (dp && kind === 'studio') dp.placeholder = tr('An interactive 3D model of a coffee machine you can spin and take apart…');
    };
    purpose(); setTimeout(purpose, 0);
    const mount = () => { try { purpose(); _mountMobilePaneToggle(kind); draftsBack(); } catch (e) {} };
    if (kind === 'dev' && !document.getElementById('dev-shell')) _lazyLoad('code-view.js', () => !!document.getElementById('dev-shell')).then(mount);
    else mount();
  };
  /* The left bar follows the work: renderHist, which every save, rename and
     delete calls, calls this while Script or Studio is open. */
  window._wsSideDraw = function(){ try { side(place()); } catch (e) {} };

  /* ── STUDIO READS LIKE A TRANSCRIPT (owner, Dec 11: "make Studio match") ──
     The canvas the page draws (_studioShowCanvas) is rearranged here, the
     way code-view.js rearranges Coding's: every request on the design is a
     line marked with a chevron, each version AMV made is a quiet line with
     Restore, the box to ask for a change sits at the bottom with the engine
     and a + for another design, and the header holds Preview, Code,
     Download and GitHub - nothing else. The design shows from the start
     (Preview open), because a design is something you look at. */
  IC.download = [['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }], ['polyline', { points: '7 10 12 15 17 10' }], ['line', { x1: 12, y1: 15, x2: 12, y2: 3 }]];
  IC.github = [['path', { d: 'M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12 12 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21' }]];
  IC.send = [['path', { d: 'M12 19V5M5 12l7-7 7 7' }]];
  IC.edit = [['path', { d: 'M12 20h9' }], ['path', { d: 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z' }]];
  IC.tune = [['path', { d: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0' }], ['circle', { cx: 16, cy: 6, r: 2 }], ['circle', { cx: 10, cy: 12, r: 2 }], ['circle', { cx: 18, cy: 18, r: 2 }]];
  IC.aim = [['circle', { cx: 12, cy: 12, r: 8 }], ['circle', { cx: 12, cy: 12, r: 2 }], ['path', { d: 'M12 2v3M12 19v3M2 12h3M19 12h3' }]];
  const nameFor = (a) => ((a && a.name) || 'design').replace(/[^a-z0-9]+/gi, '-').toLowerCase().replace(/^-|-$/g, '') || 'design';
  let stTx = { open: true };
  /* The kind of design, on the new-design box (Dec 11): Auto guesses from the
     words, as before; a choice is used as it is. */
  window._wsStudioKind = function(){
    const slot = document.getElementById('dsn-opts'); if (!slot || slot.querySelector('#dsn-kind')) return;
    const k = el('select', (document.getElementById('studio-model') || {}).className || ''); k.id = 'dsn-kind'; k.setAttribute('aria-label', tr('Kind of design'));
    for (const [v, t] of [['', 'Kind: Auto']].concat(Object.entries(KINDS))) {
      const o = el('option', '', tr(t)); o.value = v; if (v === (window._studioKindPick || '')) o.selected = true; k.appendChild(o);
    }
    k.addEventListener('change', () => { window._studioKindPick = k.value || ''; });
    slot.appendChild(k);
  };
  /* An engine choice's words in the person's language, built from its VALUE
     (the page may already have translated the option's text): the engine's
     name, then what it is for or which plan it needs. Coding and Studio both
     use it. */
  const PLANS = { free: 'Free', pro: 'Pro', elite: 'Elite', ultra: 'Ultra' };
  window._wsModelText = function(o){
    const v = o.value, m = (typeof MODELS !== 'undefined' && MODELS[v]) || {}, n = v === 'auto' ? tr('Auto') : String(m.label || v).replace('AMV ', '');
    let tail;
    try { tail = !o.disabled ? tr(_modelOutcomeLabel(v)) : !_teamAllowsModel(v) ? tr('off for your team') : PLANS[m.rec] ? tr('on {0}').split('{0}').join(PLANS[m.rec]) : tr('on a paid plan'); }
    catch (e) { tail = ''; }
    return { full: tail ? n + ' \u00b7 ' + tail : n, short: n };
  };
  window._wsStudioTx = function(){
    const cv = document.querySelector('#vc .studio-canvas'); if (!cv || !document.body.classList.contains('ws-on')) return;
    cv.classList.add('st-tx');
    cv.classList.toggle('st-open', stTx.open);
    const side = cv.querySelector('.studio-side'), bar = cv.querySelector('.studio-bar');
    /* Header: the way back, which design, then the four things. */
    let right = bar.querySelector('.st-bar-r'); if (right) right.remove();
    right = el('div', 'dev-bar-r st-bar-r');
    const seg = el('div', 'dev-tx-seg st-seg');
    const btns = {};
    const paint = () => Object.keys(btns).forEach(k => btns[k].setAttribute('aria-pressed', String(stTx.open && stTx.tab === k)));
    const show = (k) => {
      if (stTx.open && stTx.tab === k) { stTx.open = false; }
      else { stTx.open = true; stTx.tab = k; try { document.getElementById(k === 'code' ? 'studio-code' : 'studio-frame-t').click(); } catch (e) {} }
      cv.classList.toggle('st-open', stTx.open); paint();
    };
    if (!stTx.tab) stTx.tab = 'preview';
    for (const [k, label] of [['preview', 'Preview'], ['code', 'Code']]) {
      const b = el('button', 'dev-tx-b', tr(label)); b.type = 'button'; b.setAttribute('data-tx', k); b.setAttribute('aria-controls', 'studio-rb');
      b.addEventListener('click', () => show(k)); btns[k] = b; seg.appendChild(b);
    }
    const act = (id, ic, label, go) => { const b = el('button', 'dev-openext dev-tx-act'); b.type = 'button'; b.id = id; b.title = tr(label); b.setAttribute('aria-label', tr(label)); b.appendChild(svg(IC[ic], 15)); b.addEventListener('click', go); return b; };
    /* The design on screen as one file; with more than one design, a small
       menu offers that or every design (each its own .html file). */
    const dl = act('st-download', 'download', 'Download', () => {
      const a = typeof _studioActive === 'function' ? _studioActive() : null;
      const all = (_STUDIO.artifacts || []).filter(x => x && x.html);
      if (!a || !a.html) { toast(tr('There is no design to download yet.'), 'info', 3000); return; }
      const one = () => _studioDownload({ name: nameFor(a), html: a.html });
      dl.setAttribute('aria-haspopup', 'menu');
      menu(dl, [
        { label: tr('This design (HTML)'), go: one },
        { label: tr('As a picture (PNG)'), go: () => designExport(a, 'png') },
        /* As it runs - a 3D model or chart included - at a screen's size. */
        { label: tr('As it runs, 1920 \u00d7 1080 (PNG)'), go: () => designStillExport(a, 1920, 1080, 1) },
        { label: tr('As it runs, 4K 3840 \u00d7 2160 (PNG)'), go: () => designStillExport(a, 1920, 1080, 2) },
        /* The design's own animation, recorded - nothing generated. */
        { label: tr('Its animation as a video (5 s, WebM)'), go: () => designVideoExport(a, 5) },
        { label: tr('As an SVG'), go: () => designExport(a, 'svg') },
        { label: tr('As a PDF'), go: () => designExport(a, 'pdf') },
        /* Slides whose words can still be changed in PowerPoint. */
        { label: tr('As slides (PowerPoint, editable text)'), go: () => designPptxExport(a) },
        /* One .zip, not a burst of downloads the browser may block: each
           design as its own .html, a manifest, paths kept inside it, and any
           key left in a design asked about first (zip-export.js). */
        ...(all.length < 2 ? [] : [{ label: fill('Every design, as one .zip ({0})', all.length), go: () => {
          _lazyLoad('zip-export.js', () => typeof window._amvZipExport === 'function').then(ok => {
            if (!ok) { toast(tr('The download could not be prepared. Check your connection and try again.'), 'error', 5000); return; }
            return window._amvZipExport({ name: 'amv-designs', kind: 'designs', files: all.map(x => ({ path: String(nameFor(x)).replace(/\.html?$/i, '') + '.html', text: x.html })) }).then(r => {
              if (!r || !r.ok) { if (r && r.reason !== 'cancelled') toast(tr('The download could not be prepared. Check your connection and try again.'), 'error', 5000); return; }
              toast(r.left.length ? fill('Downloaded {0}', r.file) + ' - ' + fill('{0} left out', r.left.length) : fill('Downloaded {0}', r.file), 'success', 4000);
            });
          });
        } }]),
      ]);
    });
    const gh = act('st-github', 'github', 'Push these designs to GitHub', () => {
      const arts = (_STUDIO.artifacts || []).filter(a => a && a.html);
      if (!arts.length) { toast(tr('There is no design to push yet.'), 'info', 3000); return; }
      const seen = {}, files = arts.map(a => { let n = nameFor(a); n = seen[n] ? n + '-' + (++seen[n]) : (seen[n] = 1, n); return { path: n + '.html', content: a.html }; });
      if (typeof window._devPushToGitHubInner !== 'function') { toast(tr('GitHub is not available right now.'), 'error', 4000); return; }
      window._devPushToGitHubInner(files.map(f => f.path), files, (m) => {
        if (m._snag) toast(m._snag, 'error', 7000);
        else toast(tr('Pushed to GitHub on a new branch. Nothing was merged.'), 'success', 6000);
      });
    });
    right.append(seg, dl, gh); bar.appendChild(right);
    /* Which design, when a project holds more than one. */
    const left = bar.querySelector('.dev-bar-l');
    left.querySelector('.st-pick')?.remove();
    const arts = _STUDIO.artifacts || [];
    if (arts.length > 1) {
      const pick = el('select', 'st-pick'); pick.setAttribute('aria-label', tr('Design'));
      arts.forEach(a => { const o = el('option', '', a.name || tr('Design')); o.value = a.id; if (a.id === _STUDIO.activeId) o.selected = true; pick.appendChild(o); });
      pick.addEventListener('change', () => { const x = document.querySelector('#studio-arts [data-art="' + CSS.escape(pick.value) + '"]'); if (x) x.click(); });
      left.appendChild(pick);
    }
    paint();
    /* The transcript. */
    let log = side.querySelector('#st-log');
    if (!log) { log = el('div', 'st-log'); log.id = 'st-log'; log.setAttribute('aria-live', 'polite'); bar.after(log); }
    drawLog(log);
    /* The box at the bottom: + (another design), what to change, the engine, send. */
    const wrap = side.querySelector('.studio-refine-wrap');
    const ta = document.getElementById('studio-refine'), go = document.getElementById('studio-refine-go');
    if (wrap && !wrap.classList.contains('st-box')) {
      wrap.classList.add('st-box');
      ta.rows = 2; ta.placeholder = tr('Describe a change to this design');
      ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); go.click(); } });
      const row = el('div', 'st-box-row');
      const plus = el('button', 'dvi-plus st-plus'); plus.type = 'button'; plus.setAttribute('aria-haspopup', 'menu'); plus.setAttribute('aria-label', tr('Add files and more')); plus.title = tr('Add files and more');
      plus.appendChild(svg(IC.add, 16)); plus.addEventListener('click', () => menu(plus, [{ label: tr('Attach a file'), go: () => boxPick('studio') }, { label: tr('Add a design'), go: () => _studioAddPrompt() }]));
      const model = document.getElementById('studio-model-c');
      go.textContent = ''; go.className = 'dev-send st-send'; go.setAttribute('aria-label', tr('Apply change')); go.title = tr('Apply change'); go.appendChild(svg(IC.send, 15));
      /* Point at a part of the design, then say what to change about it. */
      const aim = el('button', 'dvi-plus st-aim'); aim.type = 'button'; aim.id = 'st-aim';
      aim.setAttribute('aria-label', tr('Point at a part of the design')); aim.title = tr('Point at a part of the design'); aim.setAttribute('aria-pressed', 'false');
      aim.appendChild(svg(IC.aim, 16));
      aim.addEventListener('click', () => {
        const f = document.getElementById('studio-frame'); if (!f || !f.contentWindow) return;
        const on = aim.getAttribute('aria-pressed') !== 'true';
        aim.setAttribute('aria-pressed', String(on));
        if (on && !stTx.open) { const pv = document.querySelector('.st-seg [data-tx="preview"]'); if (pv) pv.click(); }
        try { f.contentWindow.postMessage({ __amv: 'pick', on }, '*'); } catch (e) {}
        if (on) toast(tr('Click the part of the design you mean, or use the arrow keys and Enter. Escape stops.'), 'info', 3500);
      });
      const chip = el('div', 'st-chip'); chip.id = 'st-chip'; chip.hidden = true;
      wrap.insertBefore(chip, ta);
      /* Just before the request leaves, the part it is about goes in front. */
      wrap.addEventListener('click', (e) => {
        if (!e.target.closest || !e.target.closest('#studio-refine-go') || !stTx.target || !ta.value.trim()) return;
        ta.value = aimText(stTx.target) + ta.value.trim();
        const at = typeof _studioActive === 'function' ? _studioActive() : null, h0 = at && Array.isArray(at.history) ? at.history : [];
        /* Only a request that starts now is checked against what it was aimed at: one that waits comes after others. */
        const now = at && !_studioBusy(at.id) && !quotaLocked();
        stTx.aimed = now && stTx.target.full && h0.length ? { id: at.id, ts: h0[h0.length - 1].ts, full: stTx.target.full, label: aimLabel(stTx.target) } : null;
        stTx.target = null; drawChip();
      }, true);
      /* Edit text in the design itself (Dec 11). */
      const ed = el('button', 'dvi-plus st-aim st-edit'); ed.type = 'button'; ed.id = 'st-edit';
      ed.setAttribute('aria-label', tr('Edit text in the design')); ed.title = tr('Edit text in the design'); ed.setAttribute('aria-pressed', 'false');
      ed.appendChild(svg(IC.edit, 16));
      ed.addEventListener('click', () => {
        const on = ed.getAttribute('aria-pressed') !== 'true';
        ed.setAttribute('aria-pressed', String(on));
        if (on) { aim.setAttribute('aria-pressed', 'false'); postFrame({ __amv: 'pick', on: false }); if (!stTx.open) { const pv = document.querySelector('.st-seg [data-tx="preview"]'); if (pv) pv.click(); } toast(tr('Click any text in the design to change it. Enter keeps it, Escape puts it back.'), 'info', 4500); }
        postFrame({ __amv: 'edit', on });
      });
      aim.addEventListener('click', () => { if (aim.getAttribute('aria-pressed') === 'true' && ed.getAttribute('aria-pressed') === 'true') { ed.setAttribute('aria-pressed', 'false'); postFrame({ __amv: 'edit', on: false }); } });
      /* Adjust a part of the design with sliders (Dec 12). */
      const tn = el('button', 'dvi-plus st-aim st-tune-b'); tn.type = 'button'; tn.id = 'st-tune-b';
      tn.setAttribute('aria-label', tr('Adjust a part of the design')); tn.title = tr('Adjust a part of the design'); tn.setAttribute('aria-pressed', 'false');
      tn.appendChild(svg(IC.tune, 16));
      tn.addEventListener('click', () => {
        const on = tn.getAttribute('aria-pressed') !== 'true';
        closeTune(true);
        tn.setAttribute('aria-pressed', String(on));
        if (on) {
          aim.setAttribute('aria-pressed', 'false'); postFrame({ __amv: 'pick', on: false });
          ed.setAttribute('aria-pressed', 'false'); postFrame({ __amv: 'edit', on: false });
          if (!stTx.open) { const pv = document.querySelector('.st-seg [data-tx="preview"]'); if (pv) pv.click(); }
          toast(tr('Click the part of the design to adjust. Escape stops.'), 'info', 3500);
        }
        postFrame({ __amv: 'tune', on });
      });
      const offTune = () => { if (tn.getAttribute('aria-pressed') === 'true' || stTx.tune) { tn.setAttribute('aria-pressed', 'false'); postFrame({ __amv: 'tune', on: false }); closeTune(true); } };
      aim.addEventListener('click', offTune); ed.addEventListener('click', offTune);
      row.append(plus, aim, ed, tn); if (model) row.append(model); row.append(go);
      const halt = document.getElementById('studio-stop'); if (halt) row.append(halt);
      wrap.appendChild(row);
      if (model) fitEngine(row, model);
    }
    drawChip();
  };
  /* THE ENGINE'S WORDS TAKE THE ROOM THE ROW HAS (Dec 24). Beside an open
     preview the row was wider than its box: the round buttons were pressed
     into ovals, and once the usage ring stood there Send was pushed over the
     edge and cut off. The buttons keep their size now; the engine says its
     words whole where they fit and its name alone where they do not. Its list
     always says them whole - "on Pro" is why an engine cannot be chosen. */
  const fitEngine = (row, sel) => {
    const pen = document.createElement('canvas').getContext('2d');
    const words = (k) => [...sel.options].forEach(o => { const t = window._wsModelText(o)[k]; if (o.text !== t) o.text = t; });
    const fit = () => {
      const o = sel.options[sel.selectedIndex]; if (!o || !row.clientWidth) return;
      const cs = getComputedStyle(sel), t = window._wsModelText(o), gap = parseFloat(getComputedStyle(row).columnGap) || 0;
      pen.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
      const wide = (x) => Math.ceil(pen.measureText(x).width + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 2);
      const room = [...row.children].reduce((n, c) => c === sel || !c.offsetWidth ? n : n - c.offsetWidth - gap, row.clientWidth);
      const k = wide(t.full) <= room ? 'full' : 'short';
      words(k); sel.title = t.full;
      sel.style.setProperty('width', Math.max(0, Math.min(room, wide(t[k]))) + 'px', 'important');
    };
    ['pointerdown', 'keydown'].forEach(e => sel.addEventListener(e, () => words('full')));
    ['change', 'blur'].forEach(e => sel.addEventListener(e, fit));
    /* The row when the preview opens or closes; the choice itself when the
       ring arrives beside it. */
    if (window.ResizeObserver) { const ro = new ResizeObserver(() => requestAnimationFrame(fit)); ro.observe(row); ro.observe(sel); }
    try { document.fonts.ready.then(fit); } catch (e) { /* no font loading to wait for */ }
    fit();
  };
  const postFrame = (m) => { const f = document.getElementById('studio-frame'); try { if (f && f.contentWindow) f.contentWindow.postMessage(m, '*'); } catch (e) {} };
  /* ADJUSTING (Dec 12: the leading design tool's generated sliders). The
     part chosen in the preview gets sliders for its spacing, corners and
     text size and pickers for its colours; each move shows live in the
     preview, Keep writes only what was moved into the design's own HTML as a
     new version, and Put back undoes it. */
  const TUNE_PX = { padding: [0, 120], 'border-radius': [0, 64], 'font-size': [8, 120] };
  function closeTune(reset){
    const p = document.getElementById('st-tune'); if (p) p.remove();
    if (stTx.tune && reset) postFrame({ __amv: 'tune-reset' });
    stTx.tune = null;
  }
  function openTune(t){
    closeTune(true);
    const wrap = document.querySelector('.studio-canvas.st-tx .st-box'); if (!wrap) return;
    const a = typeof _studioActive === 'function' ? _studioActive() : null; if (!a) return;
    stTx.tune = { id: a.id, rev: t.rev, tag: t.tag, text: t.text, tc: t.tc, path: t.path, set: {} };
    const label = aimLabel({ tag: t.tag, text: t.text, path: t.path });
    const p = el('div', 'st-tune'); p.id = 'st-tune'; p.setAttribute('role', 'group'); p.setAttribute('aria-label', fill('Adjusting {0}', label));
    p.appendChild(el('div', 'st-tune-h', fill('Adjusting {0}', label)));
    const slide = (prop, name, now) => {
      const [lo, hi] = TUNE_PX[prop], r = el('label', 'st-tune-r');
      r.appendChild(el('span', 'st-tune-n', tr(name)));
      const i = el('input'); i.type = 'range'; i.min = String(lo); i.max = String(Math.max(hi, now)); i.step = '1'; i.value = String(Math.max(lo, now));
      i.setAttribute('data-prop', prop);
      const v = el('output', 'st-tune-v', i.value + 'px');
      i.addEventListener('input', () => { v.textContent = i.value + 'px'; stTx.tune.set[prop] = i.value + 'px'; postFrame({ __amv: 'tune-set', prop, value: i.value + 'px' }); });
      r.append(i, v); p.appendChild(r);
    };
    slide('padding', 'Spacing inside', t.pad); slide('border-radius', 'Corners', t.rad); slide('font-size', 'Text size', t.size);
    const cols = el('div', 'st-tune-c');
    const pick = (prop, name, now) => {
      const r = el('label', 'st-tune-k'); const i = el('input'); i.type = 'color'; i.value = now || (prop === 'color' ? '#000000' : '#ffffff');
      i.setAttribute('data-prop', prop);
      i.addEventListener('input', () => { stTx.tune.set[prop] = i.value; postFrame({ __amv: 'tune-set', prop, value: i.value }); });
      r.append(i, el('span', '', tr(name))); cols.appendChild(r);
    };
    pick('color', 'Text colour', t.color); pick('background-color', 'Background', t.bg);
    p.appendChild(cols);
    const acts = el('div', 'st-tune-a');
    const back = el('button', 'st-tune-back', tr('Put back')); back.type = 'button'; back.id = 'st-tune-back';
    back.addEventListener('click', () => { closeTune(true); });
    const keep = el('button', 'st-tune-keep', tr('Keep')); keep.type = 'button'; keep.id = 'st-tune-keep';
    keep.addEventListener('click', applyTune);
    acts.append(back, keep); p.appendChild(acts);
    wrap.before(p);
    const first = p.querySelector('input'); if (first) first.focus();
  }
  function applyTune(){
    const tu = stTx.tune; if (!tu) return;
    const a = typeof _studioActive === 'function' ? _studioActive() : null;
    const keys = Object.keys(tu.set);
    if (!a || !a.html || a.id !== tu.id || !keys.length) { closeTune(true); return; }
    if (staleEdit(a, tu.rev)) { closeTune(true); return; }
    const norm = (x) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    const ok = keys.every(k => (TUNE_PX[k] ? /^\d{1,3}px$/.test(tu.set[k]) : (k === 'color' || k === 'background-color') && /^#[0-9a-f]{6}$/i.test(tu.set[k])));
    if (!ok || !/^[a-z0-9]+:nth-of-type\(\d+\)( > [a-z0-9]+:nth-of-type\(\d+\))*$/.test(tu.path)) { closeTune(true); return; }
    let doc; try { doc = new DOMParser().parseFromString(a.html, 'text/html'); } catch (e) { closeTune(true); return; }
    let node = null; try { node = doc.body.querySelector(':scope > ' + tu.path); } catch (e) {}
    if (!node || node.tagName.toLowerCase() !== tu.tag || norm(node.textContent) !== tu.tc) {
      toast(tr('That part is drawn by the design\u2019s own script, so it cannot be adjusted here. Ask AMV to change it instead.'), 'info', 6000);
      closeTune(true); return;
    }
    keys.forEach(k => node.style.setProperty(k, tu.set[k]));
    const dt = /^\s*<!doctype[^>]*>/i.exec(a.html);
    const html = (dt ? dt[0] + '\n' : '') + doc.documentElement.outerHTML;
    const label = aimLabel({ tag: tu.tag, text: tu.text, path: tu.path });
    stTx.tune = null; const p = document.getElementById('st-tune'); if (p) p.remove();
    _studioSetHTML(html, fill('Adjusted {0}', label), a, '', true);
    if (_studioIsShown(a)) _studioRenderPreview(html);
    _studioRenderArtifacts();
  }
  /* An edit made in the preview, written into the design's own HTML: the
     element is found by its path from the body and changed only when it still
     holds exactly the text the edit started from and nothing else. The parse
     is inert (DOMParser runs no script). Kept as a new version. */
  /* The version an edit was made on (scenario SEC-T033): the frame
     fingerprints exactly the markup it shows; this is the same FNV-1a. */
  const revOf = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); };
  const staleEdit = (a, rev) => {
    if (rev === revOf(a.html)) return false;
    toast(tr('That change was made on an earlier version of this design, so it was not applied. Make it again on the version showing now.'), 'info', 6000);
    if (_studioIsShown(a)) _studioRenderPreview(a.html);
    return true;
  };
  function applyEdit(d){
    const a = typeof _studioActive === 'function' ? _studioActive() : null; if (!a || !a.html) return;
    if (staleEdit(a, String(d.rev || ''))) return;
    const str = (v, n) => String(v == null ? '' : v).slice(0, n);
    const path = str(d.path, 600), before = str(d.before, 2000), after = str(d.after, 2000);
    if (!/^[a-z0-9]+:nth-of-type\(\d+\)( > [a-z0-9]+:nth-of-type\(\d+\))*$/.test(path)) return;
    let doc; try { doc = new DOMParser().parseFromString(a.html, 'text/html'); } catch (e) { return; }
    let node = null; try { node = doc.body.querySelector(':scope > ' + path); } catch (e) {}
    if (!node || node.children.length || node.textContent !== before) {
      toast(tr('That text is drawn by the design\u2019s own script, so it cannot be changed here. Ask AMV to change it instead.'), 'info', 6000);
      if (_studioIsShown(a)) _studioRenderPreview(a.html);
      return;
    }
    node.textContent = after;
    const dt = /^\s*<!doctype[^>]*>/i.exec(a.html);
    const html = (dt ? dt[0] + '\n' : '') + doc.documentElement.outerHTML;
    _studioSetHTML(html, fill('Edited the text \u201c{0}\u201d', after.replace(/\s+/g, ' ').trim().slice(0, 60)), a, '', true);
    if (_studioIsShown(a)) _studioRenderPreview(html);
    _studioRenderArtifacts();
  }
  const KIND_OF = { h1: 'heading', h2: 'heading', h3: 'heading', h4: 'heading', h5: 'heading', h6: 'heading', p: 'paragraph', a: 'link', button: 'button', img: 'image', svg: 'image', li: 'list item', ul: 'list', ol: 'list', nav: 'menu', header: 'header', footer: 'footer', form: 'form', input: 'field', table: 'table' };
  const aimLabel = (t) => { const kind = tr(KIND_OF[t.tag] || 'section'); return t.text ? fill('the {0}', kind) + ' \u201c' + t.text + '\u201d' : fill('the {0}', kind) + ' (' + t.path + ')'; };
  const aimText = (t) => fill('On {0}: ', aimLabel(t));
  function drawChip(){
    const chip = document.getElementById('st-chip'); if (!chip) return;
    chip.replaceChildren();
    if (!stTx.target) { chip.hidden = true; return; }
    chip.hidden = false;
    chip.appendChild(el('span', 'st-chip-t', fill('Changing {0}', aimLabel(stTx.target))));
    const x = el('button', 'st-chip-x', '\u00d7'); x.type = 'button'; x.setAttribute('aria-label', tr('Forget that part'));
    x.addEventListener('click', () => { stTx.target = null; drawChip(); });
    chip.appendChild(x);
  }
    /* What the preview says it was pointed at - from Studio's own frame only,
     and only as text (Dec 11). */
  if (!window.__wsPickListen) {
    window.__wsPickListen = true;
    /* Escape stops pointing from AMV's side too: focus is usually still on
       the Point button, not in the design. */
    document.addEventListener('keydown', (e) => {
      const tb = document.getElementById('st-tune-b');
      if (e.key === 'Escape' && (stTx.tune || (tb && tb.getAttribute('aria-pressed') === 'true'))) { e.preventDefault(); e.stopPropagation(); if (tb) tb.setAttribute('aria-pressed', 'false'); postFrame({ __amv: 'tune', on: false }); closeTune(true); return; }
      const ed = document.getElementById('st-edit');
      if (e.key === 'Escape' && ed && ed.getAttribute('aria-pressed') === 'true') { e.preventDefault(); e.stopPropagation(); ed.setAttribute('aria-pressed', 'false'); postFrame({ __amv: 'edit', on: false }); return; }
      const aim = document.getElementById('st-aim');
      /* Pointing by keyboard (Dec 12): with focus still on AMV's side, the
         arrows and Enter go to the design - Enter must not press Point again. */
      if (aim && aim.getAttribute('aria-pressed') === 'true' && /^(Arrow(Up|Down|Left|Right)|Enter)$/.test(e.key) && !(e.target && e.target.closest && e.target.closest('textarea, input, select'))) {
        e.preventDefault(); e.stopPropagation(); postFrame({ __amv: 'pick-key', key: e.key }); return;
      }
      if (e.key !== 'Escape' || !aim || aim.getAttribute('aria-pressed') !== 'true') return;
      e.preventDefault(); e.stopPropagation();
      aim.setAttribute('aria-pressed', 'false');
      const f = document.getElementById('studio-frame'); try { if (f && f.contentWindow) f.contentWindow.postMessage({ __amv: 'pick', on: false }, '*'); } catch (_) {}
      drawChip();
    }, true);
    window.addEventListener('message', (e) => {
      const f = document.getElementById('studio-frame'), d = e && e.data;
      if (!f || e.source !== f.contentWindow || !d) return;
      if (d.__amv === 'preview-tune' || d.__amv === 'preview-tune-cancel') {
        const tb = document.getElementById('st-tune-b'); if (tb) tb.setAttribute('aria-pressed', 'false');
        if (d.__amv === 'preview-tune-cancel') return;
        const s2 = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
        const num = (v) => Math.max(0, Math.min(400, Math.round(Number(v) || 0)));
        const col = (v) => (/^#[0-9a-f]{6}$/i.test(String(v)) ? String(v) : '');
        openTune({ rev: String(d.rev || '').slice(0, 8), tag: s2(d.tag, 12).toLowerCase().replace(/[^a-z0-9]/g, ''), text: s2(d.text, 80), tc: s2(d.tc, 80), path: String(d.path == null ? '' : d.path).slice(0, 600), pad: num(d.pad), rad: num(d.rad), size: num(d.size) || 16, color: col(d.color), bg: col(d.bg) });
        return;
      }
      if (d.__amv === 'preview-page') { if (stTx.tune) closeTune(false); const tb = document.getElementById('st-tune-b'); if (tb && tb.getAttribute('aria-pressed') === 'true') postFrame({ __amv: 'tune', on: true }); const ed = document.getElementById('st-edit'); if (ed && ed.getAttribute('aria-pressed') === 'true') postFrame({ __amv: 'edit', on: true }); const at = document.getElementById('st-aim'); if (at && at.getAttribute('aria-pressed') === 'true') postFrame({ __amv: 'pick', on: true }); return; }
      if (d.__amv === 'preview-edit') { applyEdit(d); return; }
      if (d.__amv === 'preview-edit-off') { const ed = document.getElementById('st-edit'); if (ed) ed.setAttribute('aria-pressed', 'false'); return; }
      if (d.__amv === 'preview-edit-refused') { toast(tr('Only plain text can be changed here. For anything else, describe the change.'), 'info', 4500); return; }
      if (d.__amv === 'preview-pick-at') {
        const s2 = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
        const chip = document.getElementById('st-chip'); if (!chip) return;
        chip.replaceChildren(el('span', 'st-chip-t', fill('Pointing at {0}. Arrows move, Enter chooses, Escape stops.', aimLabel({ tag: s2(d.tag, 12).toLowerCase().replace(/[^a-z0-9]/g, ''), text: s2(d.text, 80), path: '' }))));
        chip.hidden = false; chip.setAttribute('aria-live', 'polite');
        return;
      }
      if (d.__amv !== 'preview-pick' && d.__amv !== 'preview-pick-cancel') return;
      const aim = document.getElementById('st-aim'); if (aim) aim.setAttribute('aria-pressed', 'false');
      if (d.__amv === 'preview-pick-cancel') { drawChip(); return; }
      const str = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
      const full = String(d.full == null ? '' : d.full).slice(0, 1200);
      stTx.target = { tag: str(d.tag, 12).toLowerCase().replace(/[^a-z0-9]/g, ''), text: str(d.text, 80), path: str(d.path, 160),
                      full: /^[a-z][a-z0-9]{0,15}:nth-of-type\(\d{1,4}\)( > [a-z][a-z0-9]{0,15}:nth-of-type\(\d{1,4}\))*$/.test(full) ? full : '' };
      drawChip();
      const ta = document.getElementById('studio-refine'); if (ta) ta.focus();
    });
  }
  /* FITS A PHONE AND A DESKTOP? MEASURED (Dec 12, research F058). The
     version showing now is loaded, out of sight, in two preview frames 375
     and 1440 pixels wide - the same sandboxed preview, so nothing runs with
     AMV's reach - and each says how far the page overflows and what sticks
     out. The answer is on the version's line; a frame that does not answer
     says it could not be checked rather than "fits". */
  /* A POINTED CHANGE TOUCHES ONLY ITS PART (Dec 12, research F054). When a
     request was about one part of the design, the version it made is
     compared with the one before: that part is set aside in both, and what
     is left must be the same. If it is not, the line says which other parts
     changed and offers to keep only the change to the part that was meant -
     the earlier design with just that part replaced, as a new version, so
     nothing is lost either way. */
  const aimDoc = (html) => new DOMParser().parseFromString(String(html || ''), 'text/html');
  const aimFind = (doc, full) => { try { return doc.querySelector('body > ' + full); } catch (e) { return null; } };
  const aimNorm = (doc) => doc.documentElement.outerHTML.replace(/>\s+</g, '><').replace(/\s+/g, ' ').trim();
  function aimCheck(before, after, full){
    const A = aimDoc(before), B = aimDoc(after);
    const ta = aimFind(A, full), tb = aimFind(B, full);
    if (!ta) return { state: 'unknown' };
    if (!tb) return { state: 'gone' };
    const changed = ta.outerHTML !== tb.outerHTML;
    ta.replaceWith(A.createComment('amv-aim')); tb.replaceWith(B.createComment('amv-aim'));
    if (aimNorm(A) === aimNorm(B)) return { state: changed ? 'only' : 'none' };
    /* Which other parts: the top-level parts of the page that differ. */
    const kids = (d) => [...d.body.children].filter(x => x.tagName !== 'SCRIPT');
    const ka = kids(A), kb = kids(B), other = [];
    for (let i = 0; i < Math.max(ka.length, kb.length) && other.length < 3; i++) {
      const x = ka[i], y = kb[i];
      if (x && y && x.outerHTML.replace(/\s+/g, ' ') === y.outerHTML.replace(/\s+/g, ' ')) continue;
      const e = y || x; const tx = (e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
      other.push(fill('the {0}', tr(KIND_OF[e.tagName.toLowerCase()] || 'section')) + (tx ? ' “' + tx + '”' : ''));
    }
    if (!other.length && aimNorm(aimDoc(String(before).replace(/<body[\s\S]*$/i, ''))) !== aimNorm(aimDoc(String(after).replace(/<body[\s\S]*$/i, '')))) other.push(tr('the page’s styles'));
    return { state: changed ? 'more' : 'elsewhere', other };
  }
  const fitCache = new Map();
  /* The hidden helper frames below get their page from _previewSend alone.
     Each used to be pointed at preview.html first and then, a moment later,
     at preview.html?r=..., so every one started two navigations in a hidden
     frame; drawing Studio's canvas runs two of them, and drawn again and
     again that crashed the whole browser (found Dec 14: 3 crashes in 4 runs
     of the-build-surfaces-keep-every-control, none in 4 without it). */
  function fitProbe(html, width){
    return new Promise((resolve) => {
      const f = document.createElement('iframe');
      f.setAttribute('sandbox', 'allow-scripts'); f.setAttribute('aria-hidden', 'true'); f.setAttribute('tabindex', '-1'); f.title = 'measure';
      f.className = 'st-fit-probe'; f.style.cssText = 'position:fixed;left:-20000px;top:0;width:' + width + 'px;height:900px;border:0;visibility:hidden;pointer-events:none';
      let done = false;
      const end = (v) => { if (done) return; done = true; window.removeEventListener('message', hear); try { f.remove(); } catch (e) {} resolve(v); };
      const hear = (e) => { if (e.source !== f.contentWindow || !e.data || e.data.__amv !== 'preview-fit') return;
        end({ h: Math.max(0, Math.min(100000, Math.round(Number(e.data.h) || 0))), over: Math.max(0, Math.min(100000, Math.round(Number(e.data.over) || 0))), tag: String(e.data.tag || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12), text: String(e.data.text || '').slice(0, 60) }); };
      window.addEventListener('message', hear);
      document.body.appendChild(f);
      try { _previewSend(f, html); } catch (e) { end(null); }
      setTimeout(() => end(null), 8000);
    });
  }
  /* A DESIGN AS A PICTURE OR AN SVG (research F075, F082). The design is
     drawn by the browser itself from its own source - scripts and handlers
     taken out, nothing fetched - at 1440 px wide and the height the page
     really is, measured in a sandboxed frame. Pictures and stylesheets from
     other sites cannot be drawn this way, so they are counted and said. */
  function motionIgnored(html){
    const t = String(html || '');
    const css = (t.match(/<style[^>]*>[\s\S]*?<\/style>/gi) || []).join('\n') + '\n' + (t.match(/\sstyle\s*=\s*("[^"]*"|'[^']*')/gi) || []).join('\n');
    const moves = /@keyframes\s|\banimation(-name)?\s*:\s*(?!none\b)[a-z]|\btransition\s*:\s*(?!none\b)[^;"']*\d*\.?\d+m?s/i.test(css) || /\.animate\s*\(|requestAnimationFrame\s*\(/.test(t);
    return moves && !/prefers-reduced-motion/i.test(t);
  }
  function designSVG(html, w, h){
    const d = new DOMParser().parseFromString(String(html || ''), 'text/html');
    d.querySelectorAll('script,noscript,iframe,object,embed,base').forEach(n => n.remove());
    let left = 0;
    d.querySelectorAll('link').forEach(n => { if (/stylesheet/i.test(n.getAttribute('rel') || '')) left++; n.remove(); });
    d.querySelectorAll('*').forEach(n => {
      for (const at of [...n.attributes]) if (/^on/i.test(at.name) || ((at.name === 'href' || at.name === 'src' || at.name === 'xlink:href') && /^\s*javascript:/i.test(at.value))) n.removeAttribute(at.name);
      const src = n.getAttribute('src'); if (n.tagName === 'IMG' && src && !/^data:/i.test(src)) left++;
    });
    const css = [...d.querySelectorAll('style')].map(x => x.textContent).join('\n');
    left += (css.match(/url\(\s*['"]?https?:/gi) || []).length;
    d.documentElement.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
    const doc = new XMLSerializer().serializeToString(d.documentElement);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '"><foreignObject x="0" y="0" width="' + w + '" height="' + h + '">' + doc + '</foreignObject></svg>';
    return { svg, left };
  }
  /* A DESIGN THAT IS ONE DRAWING DOWNLOADS AS THAT DRAWING (Dec 13; 2,016
     briefs in the owner's catalog ask for an editable SVG). When the page is
     a single inline <svg> and nothing else, the SVG file is that drawing -
     its own shapes, with the page's styles carried inside it - which a
     vector editor can change shape by shape. Scripts and handlers are taken
     out. Anything else still downloads as the page drawn inside an SVG. */
  function designVectorSVG(html){
    const d = new DOMParser().parseFromString(String(html || ''), 'text/html');
    d.querySelectorAll('script,noscript').forEach(n => n.remove());
    const body = d.body; if (!body) return null;
    const kids = [...body.children].filter(n => !/^(STYLE|LINK|META|TEMPLATE)$/.test(n.tagName));
    const loose = [...body.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim());
    if (kids.length !== 1 || kids[0].tagName.toLowerCase() !== 'svg' || loose) return null;
    const svg = kids[0];
    const vb = (svg.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
    const hasVb = vb.length === 4 && vb.every(Number.isFinite) && vb[2] > 0 && vb[3] > 0;
    if (!hasVb && !(parseFloat(svg.getAttribute('width')) > 0 && parseFloat(svg.getAttribute('height')) > 0)) return null;
    svg.querySelectorAll('*').forEach(n => { for (const at of [...n.attributes]) if (/^on/i.test(at.name) || (/(^|:)href$/i.test(at.name) && /^\s*javascript:/i.test(at.value))) n.removeAttribute(at.name); });
    for (const at of [...svg.attributes]) if (/^on/i.test(at.name)) svg.removeAttribute(at.name);
    /* The page's own styles travel inside the drawing, first, so they apply. */
    const css = [...d.querySelectorAll('style')].filter(st => !svg.contains(st)).map(st => st.textContent).join('\n');
    const out = new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'image/svg+xml').documentElement;
    for (const at of [...svg.attributes]) if (!/^xmlns/i.test(at.name)) out.setAttribute(at.name, at.value);
    if (!out.getAttribute('width') && hasVb) { out.setAttribute('width', String(vb[2])); out.setAttribute('height', String(vb[3])); }
    const ns = 'http://www.w3.org/2000/svg';
    if (css.trim()) { const st = document.createElementNS(ns, 'style'); st.textContent = css; out.appendChild(st); }
    const copy = (from, to) => { for (const c of [...from.childNodes]) { if (c.nodeType === 3) { to.appendChild(to.ownerDocument.createTextNode(c.nodeValue)); continue; } if (c.nodeType !== 1) continue;
      const tag = c.tagName.toLowerCase() === 'foreignobject' ? 'foreignObject' : c.localName; const el = to.ownerDocument.createElementNS(c.namespaceURI === 'http://www.w3.org/1999/xhtml' ? ns : (c.namespaceURI || ns), tag);
      for (const at of [...c.attributes]) { if (at.name === 'xlink:href' || at.name === 'href' && at.prefix === 'xlink') el.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', at.value); else el.setAttribute(at.name, at.value); }
      copy(c, el); to.appendChild(el); } };
    copy(svg, out);
    const text = '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(out);
    return { svg: text, w: Math.round(parseFloat(out.getAttribute('width')) || vb[2]), h: Math.round(parseFloat(out.getAttribute('height')) || vb[3]), shapes: out.querySelectorAll('path,rect,circle,ellipse,line,polyline,polygon,text').length };
  }
  function designPNG(svg, w, h){
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const k = Math.max(0.25, Math.min(2, 16000 / w, 16000 / h));
          const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
          const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); g.scale(k, k); g.drawImage(img, 0, 0);
          c.toBlob((b) => resolve(b ? { blob: b, w: c.width, h: c.height } : null), 'image/png');
        } catch (e) { resolve(null); }
      };
      img.onerror = () => resolve(null);
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    });
  }
  /* One PDF page the size of the design (research F076): the same drawing as
     the picture, as a JPEG inside a minimal, valid PDF. Text in it is part of
     the picture - the notice says so. */
  function designPDF(png){
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
          c.getContext('2d').drawImage(img, 0, 0);
          c.toBlob(async (jb) => {
            if (!jb) return resolve(null);
            const jpg = new Uint8Array(await jb.arrayBuffer());
            const W = (img.width / 2) * 0.75, H = (img.height / 2) * 0.75, f = (n) => (Math.round(n * 100) / 100).toString();
            const enc = new TextEncoder(), parts = [], offs = [];
            let len = 0; const put = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
            const obj = (n, body) => { offs[n] = len; put(n + ' 0 obj\n'); body(); put('\nendobj\n'); };
            const draw = 'q ' + f(W) + ' 0 0 ' + f(H) + ' 0 0 cm /Im0 Do Q';
            put('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
            obj(1, () => put('<< /Type /Catalog /Pages 2 0 R >>'));
            obj(2, () => put('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
            obj(3, () => put('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + f(W) + ' ' + f(H) + '] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>'));
            obj(4, () => { put('<< /Type /XObject /Subtype /Image /Width ' + img.width + ' /Height ' + img.height + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n'); put(jpg); put('\nendstream'); });
            obj(5, () => put('<< /Length ' + draw.length + ' >>\nstream\n' + draw + '\nendstream'));
            const xref = len;
            put('xref\n0 6\n0000000000 65535 f \n' + [1, 2, 3, 4, 5].map(n => String(offs[n]).padStart(10, '0') + ' 00000 n \n').join(''));
            put('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
            resolve({ blob: new Blob(parts, { type: 'application/pdf' }), w: Math.round(W), h: Math.round(H), pt: true });
          }, 'image/jpeg', 0.92);
        } catch (e) { resolve(null); }
      };
      img.onerror = () => resolve(null);
      img.src = URL.createObjectURL(png);
    });
  }
  function saveBlob(blob, name){
    const u = URL.createObjectURL(blob), l = document.createElement('a');
    l.href = u; l.download = name; document.body.appendChild(l); l.click(); l.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
  }
  /* A STILL FROM THE RUNNING DESIGN (Dec 13). The design runs in a sandboxed
     frame laid out at w x h CSS pixels and told its screen has k pixels for
     each; preview.html draws the page with every canvas it shows - a 3D
     scene, a chart - and hands back a PNG. Nothing is fetched for it. */
  function designStill(html, w, h, k, layout){
    return new Promise((resolve) => {
      const f = document.createElement('iframe');
      f.setAttribute('sandbox', 'allow-scripts'); f.setAttribute('aria-hidden', 'true'); f.setAttribute('tabindex', '-1'); f.title = 'still';
      /* On the screen (a frame scrolled out of view may be paused) but not seen. */
      f.style.cssText = 'position:fixed;left:0;top:0;width:' + w + 'px;height:' + h + 'px;border:0;opacity:0.01;pointer-events:none;z-index:-1';
      let done = false, asked = false;
      const end = (v) => { if (done) return; done = true; window.removeEventListener('message', hear); try { f.remove(); } catch (e) {} resolve(v); };
      const hear = (e) => {
        if (e.source !== f.contentWindow || !e.data) return;
        /* Loaded: a moment for its scripts to draw, then the still. */
        if (e.data.__amv === 'preview-fit' && !asked) { asked = true; setTimeout(() => { try { f.contentWindow.postMessage({ __amv: 'capture', layout: !!layout }, '*'); } catch (_) { end(null); } }, 1500); return; }
        if (e.data.__amv !== 'preview-capture') return;
        const d = e.data;
        if (d.err) return end({ err: d.err === 'tainted' ? 'tainted' : 'failed' });
        const png = d.png instanceof ArrayBuffer ? new Uint8Array(d.png) : null;
        /* What came back is checked, not trusted: a PNG, of the size asked for. */
        if (!png || png.length < 8 || png[0] !== 0x89 || png[1] !== 0x50 || png[2] !== 0x4E || png[3] !== 0x47 || (d.w | 0) !== Math.round(w * k) || (d.h | 0) !== Math.round(h * k)) return end(null);
        end({ blob: new Blob([png], { type: 'image/png' }), w: d.w | 0, h: d.h | 0, canvases: Math.max(0, d.canvases | 0), left: Math.max(0, d.left | 0), page: !!d.page, layout: layout && d.layout && Array.isArray(d.layout.texts) ? d.layout : null });
      };
      window.addEventListener('message', hear);
      document.body.appendChild(f);
      try { _previewSend(f, html, { capture: { scale: k, layout: !!layout } }); } catch (e) { end(null); }
      setTimeout(() => end(null), 25000);
    });
  }
  /* THE DESIGN'S OWN ANIMATION AS A VIDEO (Dec 13). preview.html takes over
     the design's clock and records it frame by frame; this asks for it, shows
     how far it has got, and checks what comes back is a WebM file. */
  function designVideo(html, w, h, k, seconds, fps, onStep){
    return new Promise((resolve) => {
      const f = document.createElement('iframe');
      f.setAttribute('sandbox', 'allow-scripts'); f.setAttribute('aria-hidden', 'true'); f.setAttribute('tabindex', '-1'); f.title = 'recording';
      f.style.cssText = 'position:fixed;left:0;top:0;width:' + w + 'px;height:' + h + 'px;border:0;opacity:0.01;pointer-events:none;z-index:-1';
      let done = false, asked = false, timer = null;
      const end = (v) => { if (done) return; done = true; clearTimeout(timer); window.removeEventListener('message', hear); try { f.remove(); } catch (e) {} resolve(v); };
      const idle = () => { clearTimeout(timer); timer = setTimeout(() => end(null), 30000); };
      const hear = (e) => {
        if (e.source !== f.contentWindow || !e.data) return;
        if (e.data.__amv === 'preview-fit' && !asked) { asked = true; idle(); setTimeout(() => { try { f.contentWindow.postMessage({ __amv: 'record' }, '*'); } catch (_) { end(null); } }, 800); return; }
        if (e.data.__amv === 'preview-video-progress') { idle(); if (onStep) onStep(Math.max(0, Math.min(1, (e.data.done | 0) / Math.max(1, e.data.of | 0)))); return; }
        if (e.data.__amv !== 'preview-video') return;
        const d = e.data;
        if (d.err) return end({ err: d.err === 'unsupported' ? 'unsupported' : d.err === 'tainted' ? 'tainted' : 'failed' });
        const v = d.webm instanceof ArrayBuffer ? new Uint8Array(d.webm) : null;
        /* A WebM file (its EBML header), of the size asked for. */
        if (!v || v.length < 64 || v[0] !== 0x1A || v[1] !== 0x45 || v[2] !== 0xDF || v[3] !== 0xA3 || (d.w | 0) !== (Math.round(w * k) & ~1) || (d.h | 0) !== (Math.round(h * k) & ~1)) return end(null);
        end({ blob: new Blob([v], { type: 'video/webm' }), w: d.w | 0, h: d.h | 0, frames: d.frames | 0, ms: Math.round(Number(d.ms) || 0), page: !!d.page });
      };
      window.addEventListener('message', hear);
      document.body.appendChild(f);
      idle();
      try { _previewSend(f, html, { capture: { scale: k, video: { seconds, fps } } }); } catch (e) { end(null); }
    });
  }
  async function designVideoExport(a, seconds){
    const base = String(nameFor(a)).replace(/\.html?$/i, '') || 'design';
    toast(tr('Recording the design\u2019s animation, frame by frame\u2026'), 'info', 4000);
    let shown = -1;
    const out = await designVideo(a.html, 1280, 720, 1, seconds, 30, (p) => { const pc = Math.floor(p * 4) * 25; if (pc > shown && pc > 0) { shown = pc; toast(fill('Recording\u2026 {0}%', pc), 'info', 2500); } });
    if (!out || out.err) {
      toast(out && out.err === 'unsupported' ? tr('This browser cannot record video. Try a current Chrome, Edge or Firefox; the HTML file has the animation.') : out && out.err === 'tainted' ? tr('The design draws something from another site, which the browser will not let AMV read, so no video was made. The HTML file has the whole design.') : tr('The video could not be made in this browser. The HTML file has the animation.'), 'error', 7000);
      return null;
    }
    const file = base + '-' + seconds + 's.webm';
    saveBlob(out.blob, file);
    toast(fill('Downloaded {0}', file) + ' (' + out.w + ' \u00d7 ' + out.h + ', ' + (out.ms / 1000) + ' s, ' + out.frames + ' ' + tr('frames') + ')' + (out.page ? '' : ' - ' + tr('Only what its scripts drew is in it; the rest of the page could not be drawn.')), out.page ? 'success' : 'info', 6000);
    window.__amvLastExport = { file, w: out.w, h: out.h, frames: out.frames, ms: out.ms, size: out.blob.size, type: out.blob.type };
    return window.__amvLastExport;
  }
  /* A DESIGN AS SLIDES WITH EDITABLE TEXT (research F077: "editable mapped
     elements and fidelity warnings"). The design runs 1920 px wide at its
     full height; each 1080 px of it is a 16:9 slide - a picture with the
     text taken out, and every block of text as a real text box over it.
     What could not be made editable is named. The file is opened again by
     AMV's own reader before it is offered, and every text box must be in it. */
  async function designPptxExport(a){
    const base = String(nameFor(a)).replace(/\.html?$/i, '') || 'design';
    toast(tr('Making slides from the running design\u2026'), 'info', 3000);
    const m = await fitProbe(a.html, 1920);
    const H = Math.max(1080, Math.min(1080 * 12, (m && m.h) || 1080)), n = Math.ceil(H / 1080);
    const [out, ok] = await Promise.all([designStill(a.html, 1920, n * 1080, 1, true), _lazyLoad('office.js', () => typeof window.amvDesignPptx === 'function')]);
    if (!out || out.err || !out.layout || !ok) { toast(out && out.err === 'tainted' ? tr('The design draws something from another site, which the browser will not let AMV read, so no slides were made. The HTML file has the whole design.') : tr('The slides could not be made in this browser. The HTML file has the whole design.'), 'error', 7000); return null; }
    const img = new Image(); img.src = URL.createObjectURL(out.blob); await img.decode();
    const slides = [];
    for (let i = 0; i < n; i++) {
      const c = document.createElement('canvas'); c.width = 1920; c.height = 1080;
      const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 1920, 1080); g.drawImage(img, 0, i * 1080, 1920, 1080, 0, 0, 1920, 1080);
      const png = new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer());
      /* A block belongs to the slide its top is on. */
      const texts = out.layout.texts.filter(t => t.y >= i * 1080 && t.y < (i + 1) * 1080).map(t => Object.assign({}, t, { y: t.y - i * 1080, h: Math.min(t.h, (i + 1) * 1080 - t.y) }));
      slides.push({ png, texts });
    }
    URL.revokeObjectURL(img.src);
    const blob = window.amvDesignPptx(slides, base);
    /* Read back: the reader that opens attached decks must find every box. */
    let back = null;
    try { back = await _readOoxml(await blob.arrayBuffer(), base + '.pptx'); } catch (e) { back = null; }
    const all = out.layout.texts.map(t => String(t.text).split('\n')).flat().map(x => x.trim()).filter(Boolean);
    const missing = back ? all.filter(x => back.text.indexOf(x) < 0) : all;
    if (!back || back.format !== 'pptx' || missing.length) { toast(tr('The slides did not read back as they were made, so nothing was saved. The HTML file has the whole design.'), 'error', 7000); return null; }
    const file = base + '.pptx';
    saveBlob(blob, file);
    const L = out.layout, flat = [];
    if (L.images) flat.push(fill('{0} picture(s)', L.images));
    if (L.vectors) flat.push(fill('{0} drawing(s)', L.vectors));
    if (L.canvases) flat.push(fill('{0} script-drawn part(s)', L.canvases));
    const notes = (flat.length ? ' ' + fill('Part of each slide’s picture, not editable: {0}.', flat.join(', ')) : '')
      + (L.mixed ? ' ' + fill('{0} line(s) mixing styles keep one style each.', L.mixed) : '')
      + (L.fonts && L.fonts.length ? ' ' + fill('Fonts used: {0} - PowerPoint replaces any it does not have.', L.fonts.join(', ')) : '')
      + (out.left ? ' ' + fill('{0} picture(s) or style sheet(s) from other sites are not in it.', out.left) : '');
    toast(fill('Downloaded {0}', file) + ' (' + tr('{0} slide(s), {1} editable text box(es)').replace('{0}', n).replace('{1}', L.texts.length) + ').' + notes, notes ? 'info' : 'success', notes ? 10000 : 4000);
    window.__amvLastExport = { file, slides: n, texts: L.texts.length, warn: { images: L.images, vectors: L.vectors, canvases: L.canvases, mixed: L.mixed, fonts: L.fonts }, size: blob.size, type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
    return window.__amvLastExport;
  }
  async function designStillExport(a, w, h, k){
    const base = String(nameFor(a)).replace(/\.html?$/i, '') || 'design';
    toast(tr('Making the picture from the running design\u2026'), 'info', 3000);
    const out = await designStill(a.html, w, h, k);
    if (!out || out.err) {
      toast(out && out.err === 'tainted' ? tr('The design draws something from another site, which the browser will not let AMV read, so no picture was made. The HTML file has the whole design.') : tr('The picture could not be made in this browser. The HTML file has the whole design.'), 'error', 7000);
      return null;
    }
    const file = base + '-' + out.w + 'x' + out.h + '.png';
    saveBlob(out.blob, file);
    const more = (out.left ? ' - ' + fill('{0} picture(s) or style sheet(s) from other sites are not in it.', out.left) : '') + (out.page ? '' : ' - ' + tr('Only what its scripts drew is in it; the rest of the page could not be drawn.'));
    toast(fill('Downloaded {0}', file) + ' (' + out.w + ' \u00d7 ' + out.h + ' px)' + more, more ? 'info' : 'success', more ? 8000 : 4000);
    window.__amvLastExport = { file, w: out.w, h: out.h, left: out.left, live: false, canvases: out.canvases, size: out.blob.size, type: out.blob.type };
    return window.__amvLastExport;
  }
  async function designExport(a, kind){
    const W = 1440, base = String(nameFor(a)).replace(/\.html?$/i, '') || 'design';
    const m = await fitProbe(a.html, W);
    if (!m || !m.h) { toast(tr('The design could not be measured, so nothing was saved. Try again.'), 'error', 5000); return null; }
    const H = Math.min(20000, Math.max(200, m.h));
    const { svg, left } = designSVG(a.html, W, H);
    let file, out;
    let vector = null;
    if (kind === 'svg') { vector = designVectorSVG(a.html); file = base + '.svg'; out = vector ? { blob: new Blob([vector.svg], { type: 'image/svg+xml' }), w: vector.w, h: vector.h } : { blob: new Blob([svg], { type: 'image/svg+xml' }), w: W, h: H }; }
    else {
      out = await designPNG(svg, W, H); file = base + '.png';
      if (out && kind === 'pdf') { out = await designPDF(out.blob); file = base + '.pdf'; }
      if (!out) { toast(tr('The picture could not be made in this browser. The HTML file has the whole design.'), 'error', 6000); return null; }
    }
    saveBlob(out.blob, file);
    const said = fill('Downloaded {0}', file) + ' (' + out.w + ' × ' + out.h + (out.pt ? ' pt' : ' px') + ')' + (out.pt ? ' - ' + tr('one page, drawn as a picture') : '');
    /* A 3D model or anything else drawn by the design's own scripts is not in
       a still copy: said, not left for somebody to find. */
    const live = /<canvas|<script/i.test(a.html);
    const vec = kind !== 'svg' ? '' : vector ? ' - ' + fill('{0} shapes a vector editor can change one by one.', vector.shapes) : ' - ' + tr('A vector editor sees it as one picture of a page. A design drawn as one SVG downloads as its shapes.');
    const more = (left && !vector ? ' - ' + fill('{0} picture(s) or style sheet(s) from other sites are not in it.', left) : '') + (live && !vector ? ' - ' + tr('Parts its scripts draw, like a 3D model, are not in it; \u201cAs it runs\u201d has them.') : '') + vec;
    toast(said + more, more ? 'info' : 'success', more ? 8000 : 4000);
    window.__amvLastExport = { file, w: out.w, h: out.h, left, live, vector: vector ? vector.shapes : null, size: out.blob.size, type: out.blob.type };
    return window.__amvLastExport;
  }
  /* Each button and link pressed once in a hidden frame of its own (Dec 12,
     research F056); preview.html does the pressing and reports text only. */
  const ctlCache = new Map();
  function ctlCheck(key, html){
    if (ctlCache.has(key)) return ctlCache.get(key);
    const p = new Promise((resolve) => {
      const f = document.createElement('iframe');
      f.setAttribute('sandbox', 'allow-scripts'); f.setAttribute('aria-hidden', 'true'); f.setAttribute('tabindex', '-1'); f.title = 'check';
      f.className = 'st-ctl-probe'; f.style.cssText = 'position:fixed;left:-20000px;top:0;width:1280px;height:900px;border:0;visibility:hidden;pointer-events:none';
      let done = false, asked = false, a11y = null;
      const end = (v) => { if (done) return; done = true; window.removeEventListener('message', hear); try { f.remove(); } catch (e) {} resolve(v ? Object.assign(v, { a11y }) : (a11y ? { a11y, list: null } : null)); };
      const hear = (e) => {
        if (e.source !== f.contentWindow || !e.data) return;
        /* Loaded: accessibility first, on the page as drawn, then the presses. */
        if (e.data.__amv === 'preview-fit' && !asked) { asked = true; try { f.contentWindow.postMessage({ __amv: 'a11y-check' }, '*'); } catch (_) { end(null); } return; }
        if (e.data.__amv === 'preview-a11y') { a11y = a11yClean(e.data.r); try { f.contentWindow.postMessage({ __amv: 'ctl-check' }, '*'); } catch (_) { end(null); } return; }
        if (e.data.__amv !== 'preview-ctl') return;
        const list = (Array.isArray(e.data.list) ? e.data.list : []).slice(0, 25).map(x => ({ text: String(x && x.text || '').replace(/\s+/g, ' ').trim().slice(0, 40), ok: !!(x && x.ok), why: String(x && x.why || '').replace(/[^a-z]/g, '').slice(0, 10) }));
        const errors = (Array.isArray(e.data.errors) ? e.data.errors : []).slice(0, 20).map(x => String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, 160));
        end({ moving: !!e.data.moving, list, errors });
      };
      window.addEventListener('message', hear);
      document.body.appendChild(f);
      try { _previewSend(f, html); } catch (e) { end(null); }
      setTimeout(() => end(null), 20000);
    });
    ctlCache.set(key, p);
    return p;
  }
  /* What the frame said about accessibility, as plain text and numbers. */
  function a11yClean(r){
    if (!r || typeof r !== 'object') return null;
    const strs = (v) => (Array.isArray(v) ? v : []).slice(0, 10).map(x => String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, 40));
    const ch = r.charts && typeof r.charts === 'object' && Array.isArray(r.charts.charts) ? r.charts : null;
    const charts = ch ? { marked: !!ch.marked, sourced: !!ch.sourced, mentionsMissing: !!ch.mentionsMissing,
      charts: ch.charts.slice(0, 20).map(c => ({ type: String(c && c.type || '').replace(/[^a-z]/gi, '').slice(0, 20), title: String(c && c.title || '').replace(/\s+/g, ' ').trim().slice(0, 60), labels: Math.max(0, Math.min(100000, c && c.labels | 0)),
        series: (Array.isArray(c && c.series) ? c.series : []).slice(0, 12).map(d => ({ label: String(d && d.label || '').replace(/\s+/g, ' ').trim().slice(0, 40), n: Math.max(0, d && d.n | 0), bad: Math.max(0, d && d.bad | 0), missing: Math.max(0, d && d.missing | 0), xy: !!(d && d.xy),
          nums: (Array.isArray(d && d.nums) ? d.nums : []).slice(0, 200).map(Number).filter(Number.isFinite) })) })) } : null;
    return { charts, lang: !!r.lang, img: strs(r.img), field: strs(r.field), named: strs(r.named),
      contrast: (Array.isArray(r.contrast) ? r.contrast : []).slice(0, 10).map(c => ({ text: String(c && c.text || '').replace(/\s+/g, ' ').trim().slice(0, 40), r: Math.max(1, Math.min(21, Number(c && c.r) || 1)), need: Number(c && c.need) === 3 ? 3 : 4.5 })) };
  }
  /* A DESIGN'S CHARTS, CHECKED (research F074). What is wrong, in a few
     words: labels and values that do not pair up, values that are not
     numbers, gaps the page never mentions - and figures that are neither
     among the numbers the person gave nor marked as sample data. */
  const _numsIn = (t) => (String(t || '').replace(/(\d),(?=\d{3}\b)/g, '$1').match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
  function chartNotes(c, briefs){
    if (!c || !c.charts.length) return [];
    const given = new Set(_numsIn(briefs.join(' ')).map(n => +n.toPrecision(12))), out = [];
    for (const ch of c.charts) {
      const name = ch.title ? '“' + ch.title + '”' : fill('The {0} chart', ch.type || tr('chart'));
      let invented = 0, total = 0;
      for (const d of ch.series) {
        if (!d.xy && ch.labels && d.n !== ch.labels) out.push(tr('{0} has {1} labels but {2} values').replace('{0}', name).replace('{1}', ch.labels).replace('{2}', d.n) + (d.label ? ' (“' + d.label + '”)' : '') + '.');
        if (d.bad) out.push(fill('{0}: some values are not numbers', name) + ' (' + d.bad + ').');
        if (d.missing && !c.mentionsMissing) out.push(fill('{0} has missing values the page does not mention', name) + ' (' + d.missing + ').');
        for (const v of d.nums) { total++; if (!given.has(+v.toPrecision(12))) invented++; }
      }
      if (total && !c.marked) {
        if (given.size && invented) out.push(fill('{0}: {1} of its figures are not among the numbers you gave, and are not marked as sample data.', name).replace('{1}', invented));
        else if (!given.size && !c.sourced) out.push(fill('{0}: its figures are not marked as sample data and give no source.', name));
      }
    }
    return out.slice(0, 3);
  }
  function a11yText(a){
    if (!a) return { ok: false, t: tr('Could not check accessibility.') };
    const bits = [];
    if (a.img.length) bits.push(fill('{0} image(s) without alt text', a.img.length));
    if (a.field.length) bits.push(fill('{0} field(s) without a label', a.field.length) + ' (' + a.field.slice(0, 3).map(x => '“' + x + '”').join(', ') + ')');
    if (a.named.length) bits.push(fill('{0} button(s) or link(s) with no name', a.named.length));
    if (a.contrast.length) { const c = a.contrast[0]; bits.push(fill('{0} piece(s) of text too faint to read', a.contrast.length) + ' (' + (c.text ? '“' + c.text + '” ' : '') + c.r + ':1, ' + fill('needs {0}:1', c.need) + ')'); }
    if (!a.lang) bits.push(tr('the page does not say its language'));
    if (!bits.length) return { ok: true, t: tr('Accessibility: alt text, labels, names, contrast and language all check out.') };
    return { ok: false, t: tr('Accessibility:') + ' ' + bits.join('; ') + '.' };
  }
  function ctlText(r){
    if (!r) return { ok: false, t: tr('Could not check the buttons and links.') };
    if (!r.list) return { ok: false, t: tr('Could not check the buttons and links.') };
    if (r.moving) return { ok: false, t: tr('The page changes by itself, so AMV could not check which buttons respond.') };
    if (!r.list.length) return null;
    const bad = r.list.filter(x => !x.ok);
    if (!bad.length) return { ok: true, t: fill('All {0} buttons and links respond.', r.list.length) };
    const why = (x) => x.why === 'reload' ? ' (' + tr('would only reload the page') + ')' : x.why === 'missing' ? ' (' + tr('its target is missing') + ')' : '';
    const names = bad.slice(0, 4).map(x => (x.text ? '“' + x.text + '”' : tr('a control without a label')) + why(x)).join(', ');
    return { ok: false, t: fill('{0} of {1} buttons and links do nothing when pressed:', bad.length).replace('{1}', r.list.length) + ' ' + names + (bad.length > 4 ? ', …' : '') + '.' };
  }
  function fitCheck(key, html){
    if (fitCache.has(key)) return fitCache.get(key);
    const p = Promise.all([fitProbe(html, 375), fitProbe(html, 1440)]).then(([phone, desk]) => ({ phone, desk }));
    fitCache.set(key, p);
    return p;
  }
  function fitText(r){
    const part = (x) => x.tag ? ' - ' + fill('the {0}', tr(KIND_OF[x.tag] || 'section')) + (x.text ? ' “' + x.text + '”' : '') : '';
    if (!r || !r.phone || !r.desk) return { ok: false, t: tr('Could not check how it fits a phone and a desktop.') };
    if (!r.phone.over && !r.desk.over) return { ok: true, t: tr('Fits a phone (375 px) and a desktop (1440 px).') };
    const w = r.phone.over ? ['375', r.phone] : ['1440', r.desk];
    return { ok: false, t: fill('At {0} px wide it is too wide by', w[0]) + ' ' + w[1].over + ' px' + part(w[1]) + '.' };
  }
    /* STUDIO IS A CHAT (owner, Dec 12: "it is simple for both code and design -
     essentially like main chat, but what changes is the preview, and the chat
     says what it is doing"). Each request is a rounded bubble; AMV answers in
     plain text; while it works a small line says so; the preview changes at
     the end. No version lines, no panels. What the checks find speaks up only
     when something is wrong, as one small line under the reply, and Undo is a
     small word under the newest reply. */
  /* ONLY WHAT CHANGED IS REDRAWN, AND THE VIEW FOLLOWS ONLY FROM THE BOTTOM
     (Build 26 audit A060, A061). Every status line and every list refresh
     emptied the conversation and drew it again, and scrolled it to the end:
     somebody reading an earlier request was pulled away, and the checks
     flickered. It is drawn into a copy, and only the lines that differ are
     put in; the checks under the newest version are kept while they are for
     the same version. */
  /* Redraws the transcript alone - what a status line or a new version does. */
  try { window._stRedrawLog = () => { const lg = document.getElementById('st-log'); if (lg) drawLog(lg); }; } catch (e) {}
  function drawLog(log){
    const near = !log.childElementCount || log.scrollHeight - log.scrollTop - log.clientHeight < 120;
    const asks = log.querySelectorAll('.st-u').length;
    const tmp = document.createElement('div');
    buildLog(tmp);
    const olds = [...log.children], news = [...tmp.children];
    news.forEach((n, i) => {
      const o = olds[i];
      if (o && (o.outerHTML === n.outerHTML || (o.classList.contains('st-notes') && n.classList.contains('st-notes') && o.dataset.key === n.dataset.key))) return;
      if (o) log.replaceChild(n, o); else { if (olds.length) n.classList.add('row-in'); log.appendChild(n); }
    });
    while (log.children.length > news.length) log.lastElementChild.remove();
    if (near || log.querySelectorAll('.st-u').length > asks) log.scrollTop = log.scrollHeight;
    if (window._amvBoxGrow) window._amvBoxGrow(document.getElementById('studio-refine'));
    try { if (window._logJumpBind) window._logJumpBind(log); } catch (e) {}
  }
  function buildLog(log){
    const a = typeof _studioActive === 'function' ? _studioActive() : null;
    if (!a) return;
    /* A design saved with its page and no record of versions is one version:
       "Designing…" under a finished page would be said for ever. */
    const hist = Array.isArray(a.history) && a.history.length ? a.history : a.html ? [{ brief: a.brief, html: a.html }] : [];
    const ask = (t) => log.appendChild(el('div', 'st-u', t));
    const say = (t) => { const d = el('div', 'st-said', t); d.setAttribute('data-no-i18n', ''); log.appendChild(d); return d; };
    const small = (t, cls) => { const d = el('div', 'st-note' + (cls ? ' ' + cls : ''), t); d.setAttribute('role', 'status'); log.appendChild(d); return d; };
    /* The version a pointed request made carries what it was aimed at. */
    const am = stTx.aimed;
    if (am && am.id === a.id) {
      const k = hist.findIndex(h => h.ts === am.ts);
      if (k >= 0 && hist[k + 1]) { if (hist[k + 1].html) hist[k + 1].aim = { full: am.full, label: am.label }; stTx.aimed = null; try { _sessTouch('studio'); } catch (e) { /* saved with the next change */ } }
    }
    /* What is being asked now is in the conversation at once, with a small working line under it. What waits is
       not: it stands over the box (waiting.js). */
    const run = _STUDIO_RUN.get(a.id), st = document.getElementById('studio-status'), stt = (st && st.textContent) || '';
    if (!hist.length) {
      if (run) { ask(run.ask); small(tr('Designing…'), 'st-working'); }
      else if (a.brief && !_waits(a.id)) { ask(a.brief); small(stt || tr('That did not go through. Try again.'), /…$/.test(stt) ? 'st-working' : 'st-note-bad'); }
      return;
    }
    /* The words of the versions whose pages were let go come first (A083). */
    const past = a.before || [], turn = (h) => { if (h.brief) ask(h.brief); if (h.said) say(h.said); };
    if (a.cut > 0) small(_devCutText(a.cut));
    past.forEach(turn);
    /* An answer in words has no page: what is checked and undone is the last
       version that has one, wherever the talk has got to since. */
    const last = hist.reduce((k, h, i) => h.html ? i : k, -1), pageBefore = (i) => { while (--i >= 0) if (hist[i].html) return hist[i]; return null; };
    hist.forEach((h, i) => {
      const was = pageBefore(i);
      /* Said by whoever made it; read from the page when they said nothing;
         and nothing is answered to a change the person made themselves. */
      if (!h.said && h.html && !h.own) h.said = _studioMade(was ? was.html : (past.length || a.cut) ? '-' : '', h.html, h.brief);
      turn(h);
      if (i !== last) return;
      /* Only what is wrong, after the checks have looked. */
      const notes = el('div', 'st-notes'); notes.setAttribute('aria-live', 'polite'); log.appendChild(notes);
      const note = (t) => notes.appendChild(el('div', 'st-note st-note-bad', t));
      /* WHAT A CHECK SAYS BELONGS TO ONE VERSION (scenario SEC-T038). Keyed by
         the version's count and length, a result was reused once history was
         capped at thirty and a change kept the length - one colour for
         another - so an old version's all-clear spoke for a new failing one.
         Keyed by a fingerprint of the content, a result is reused only for
         the same markup. */
      const key = a.id + ':' + revOf(h.html) + ':' + h.html.length;
      if (was && h.aim) { const r = aimCheck(was.html, h.html, h.aim.full); if (r.state === 'more' || r.state === 'elsewhere') note(fill('It also changed: {0}.', r.other.join(', ') || tr('elsewhere in the page')).replace(/([.!?。！？])”\.$/, '$1”')); }
      /* A design that moves should stop for people who ask their device for
         less motion (research F083): said only when it moves and does not. */
      if (motionIgnored(h.html)) note(tr('It moves, but does not slow down for people who turn on Reduce motion.'));
      const fitP = fitCheck(key, h.html).then((res) => { if (res && res.phone && res.desk && (res.phone.over || res.desk.over) && notes.isConnected) note(fitText(res).t); });
      const ctlP = ctlCheck(key, h.html).then((res) => {
        if (!res || !notes.isConnected) return;
        const c = res.list ? ctlText(res) : null; if (c && !c.ok && !res.moving) note(c.t);
        if (res.a11y) { const t = a11yText(res.a11y); if (!t.ok) note(t.t); }
        if (res.a11y && res.a11y.charts) chartNotes(res.a11y.charts, past.concat(hist).map(x => x.brief || '').concat(a.brief || '')).forEach(note);
        if (Array.isArray(res.errors) && res.errors.length) note(fill('{0} script error(s):', res.errors.length) + ' ' + res.errors.slice(0, 2).map(x => '“' + x + '”').join(', ') + '.');
      });
      /* THE OTHER OF TWO LINES (research T024): changed on two devices from
         the same version, so neither was thrown away; this says which this is. */
      if (a.conflictOf) notes.appendChild(el('div', 'st-note', tr('This design was changed on two devices at once. This is the version from one of them; the other is still in this project under the same name.')));
      /* MADE WITH ANOTHER TOKEN VERSION (research T018): said, and changed
         only when the person has seen the difference and asked for it. */
      const vs = (typeof _DNA !== 'undefined' && Array.isArray(_DNA.tokenVersions)) ? _DNA.tokenVersions : [];
      if (a.tv && _DNA.tv && a.tv !== _DNA.tv && vs.some(x => x.v === a.tv) && vs.some(x => x.v === _DNA.tv)) {
        const t = el('div', 'st-note', fill('Made with brand tokens v{0}.', a.tv) + ' ' + fill('Version {0} is in use.', _DNA.tv) + ' ');
        const b = el('button', 'st-undo', tr('Review the change')); b.type = 'button';
        b.addEventListener('click', async () => {
          const ok = await _lazyLoad('dna-editor.js', () => typeof window._dnaTokSync === 'function');
          if (!ok) { toast(tr('That could not be loaded. Check your connection and try again.'), 'error', 5000); return; }
          const r = await window._dnaTokSync(a);
          if (!r) return;
          const n = r.res.done.reduce((s, d) => s + d.n, 0);
          a.tv = r.v;
          _studioSetHTML(r.html, fill('Update to brand tokens v{0}', r.v), a, n ? fill('Updated to brand tokens v{0}:', r.v) + ' ' + fill('{0} changes', n) + ' (' + r.res.done.map(d => d.name).join(', ') + ').' : fill('Marked as made with brand tokens v{0}. Nothing in it needed changing.', r.v));
          if (_studioIsShown(a)) _studioRenderPreview(r.html);
          _studioRenderArtifacts();
        });
        t.appendChild(b); notes.appendChild(t);
      }
      /* What it says now, before the slower checks answer: kept on screen
         only while this is the same (drawLog). */
      notes.dataset.key = key + '|' + notes.innerHTML;
      /* Marked once both have looked, so silence means checked and fine. */
      Promise.allSettled([fitP, ctlP]).then(() => { notes.dataset.checked = '1'; });
      if (was) {
        const u = el('button', 'st-undo', tr('Undo')); u.type = 'button';
        u.setAttribute('aria-label', tr('Undo the last change'));
        u.addEventListener('click', () => {
          a.tv = was.tv;
          _studioSetHTML(was.html, '', a, tr('Put back how it was before that change.'));
          if (_studioIsShown(a)) _studioRenderPreview(was.html);
          _studioRenderArtifacts();
        });
        log.appendChild(u);
      }
    });
    const end = hist[hist.length - 1];
    if (run) { ask(run.ask); small(tr('Working on it…'), 'st-working'); }
    else if (stt) small(stt, /…$/.test(stt) ? 'st-working' : 'st-note-bad');
    else if (!end.html && !end.said) small(tr('That did not go through. Try again.'), 'st-note-bad');
  }

  /* Whatever changes the designs or what is being done redraws the transcript. */
  for (const fn of ['_studioRenderArtifacts', '_studioStatus']) {
    const orig = window[fn];
    if (typeof orig === 'function' && !orig._wsWrapped) {
      const w = function(){ const r = orig.apply(this, arguments); try { if (document.querySelector('#vc .studio-canvas.st-tx')) window._wsStudioTx(); } catch (e) {} return r; };
      w._wsWrapped = true; window[fn] = w;
    }
  }
  /* A refresh on Help opened from here: the page is Help's, the frame around it is this place's. */
  if (S.tab === 'help' && _wsHere()) frame(place());

  function css(){
    if (document.getElementById('ws-css')) return;
    const st = document.createElement('style'); st.id = 'ws-css';
    st.textContent = `
.ws-missing{margin:0 0 var(--sp-4);padding:var(--sp-3) var(--sp-4);border:1px solid var(--bd);border-radius:var(--r-md);color:var(--tx);font-size:var(--t-base)}
.ws-kept{margin:0 0 var(--sp-2);color:var(--mu);font-size:var(--t-sm)}
.ws-nav{display:flex;flex-direction:column;gap:2px}
.ws-nav-i{display:flex;align-items:center;gap:10px;width:100%;min-height:36px;padding:0 var(--sp-3);border:0;border-radius:var(--r-sm);background:none;color:var(--tx);font:inherit;font-size:var(--t-base);text-align:start;cursor:pointer}
.ws-nav-i svg{flex:none;width:16px;height:16px;color:var(--mu)}
.ws-nav-i:hover,.ws-nav-i.on{background:var(--s2)}
.ws-nav-i:focus-visible,.ws-rec-i:focus-visible,.ws-rec-m:focus-visible,.ws-open:focus-visible,.ws-card-m:focus-visible,.ws-seg-b:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.ws-rec{display:flex;flex-direction:column;gap:1px;min-height:0}
.ws-rec-l{display:flex;flex-direction:column;gap:1px;min-height:0}
.ws-rec-l[hidden]{display:none}
.ws-rec-none{margin:0;padding:0 var(--sp-3);font-size:var(--t-sm);color:var(--dim);line-height:1.45}
.ws-rec-q{display:flex;align-items:center;gap:var(--sp-2);margin:0 0 var(--sp-3);padding:0 var(--sp-3);min-height:34px;border:1px solid var(--bd);border-radius:var(--r-sm);background:var(--s1);color:var(--mu)}
.ws-rec-q:focus-within{border-color:var(--bdl)}
.ws-rec-q svg{flex:none}
.ws-rec-q input{flex:1;min-width:0;height:32px;padding:0;border:0;background:none;color:var(--tx);font:inherit;font-size:var(--t-sm);outline:none}
.ws-rec-q input::-webkit-search-cancel-button{filter:grayscale(1)}
@media (pointer:coarse), (max-width:720px){.ws-rec-q{min-height:44px}.ws-rec-q input{height:42px}}
.ws-rec-row{display:flex;align-items:center;border-radius:var(--r-sm)}
.ws-rec-row:hover,.ws-rec-row.on{background:var(--s2)}
.ws-rec-i{flex:1;min-width:0;min-height:36px;padding:0 var(--sp-3);border:0;background:none;color:var(--tx);font:inherit;font-size:var(--t-md);text-align:start;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;border-radius:var(--r-sm)}
.ws-rec-m{flex:none;display:grid;place-items:center;width:32px;height:32px;margin-inline-end:2px;border:0;border-radius:var(--r-sm);background:none;color:var(--mu);cursor:pointer;opacity:0}
.ws-rec-row:hover .ws-rec-m,.ws-rec-row.on .ws-rec-m,.ws-rec-m:focus-visible{opacity:1}
@media (hover:none){.ws-rec-m{opacity:1}}
.ws-rec-row:hover .ws-rec-i,.ws-rec-row.on .ws-rec-i{color:var(--tx)}
.ws-rec-m{width:28px!important;height:28px!important}
body.ws-on #app-brand{cursor:pointer;border-radius:var(--r-sm)}
body.ws-on #app-brand:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
body.ws-on #nav-title{display:none}
.ws-lib{box-sizing:border-box;width:100%;max-width:1180px;margin:0 auto;padding:var(--sp-6) var(--sp-6) var(--sp-8)}
.ws-lib-h{display:flex;align-items:center;justify-content:space-between;gap:var(--sp-4);flex-wrap:wrap;margin-bottom:var(--sp-4)}
.ws-lib-t{margin:0;font-family:var(--fdisplay);font-size:var(--t-xl);font-weight:500;letter-spacing:-.01em;color:var(--tx)}
.ws-q{display:flex;align-items:center;gap:var(--sp-2);width:min(340px,100%);min-height:40px;padding:0 var(--sp-3);border:1px solid var(--bd);border-radius:var(--r-md);background:var(--s1);color:var(--mu)}
.ws-q:focus-within{border-color:var(--accent)}
.ws-q input{flex:1;min-width:0;border:0;background:none;color:var(--tx);font:inherit;font-size:var(--t-md);outline:none}
.ws-lib-bar{display:flex;align-items:center;justify-content:space-between;gap:var(--sp-3);flex-wrap:wrap;margin-bottom:var(--sp-5)}
.ws-lib-l,.ws-lib-r{display:flex;align-items:center;gap:var(--sp-2);flex-wrap:wrap}
.ws-sel select{min-height:36px;padding-block:0;padding-inline:var(--sp-3) 28px;border:1px solid var(--bd);border-radius:var(--r-sm);background:var(--s1);color:var(--tx);font:inherit;font-size:var(--t-sm);cursor:pointer}
.ws-seg{display:flex;padding:2px;border:1px solid var(--bd);border-radius:var(--r-sm);background:var(--s1)}
.ws-seg-b{display:grid;place-items:center;width:34px;height:32px;border:0;border-radius:calc(var(--r-sm) - 2px);background:none;color:var(--mu);cursor:pointer}
.ws-seg-b[aria-pressed="true"]{background:var(--s3);color:var(--tx)}
.ws-new{display:inline-flex;align-items:center;gap:6px;min-height:36px}
.ws-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:var(--sp-5)}
.ws-list{display:flex;flex-direction:column;border-top:1px solid var(--bd)}
.ws-card{position:relative;min-width:0}
.ws-open{display:flex;flex-direction:column;gap:var(--sp-3);width:100%;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:start;cursor:pointer;border-radius:var(--r-md)}
.ws-thumb{position:relative;aspect-ratio:16/10;overflow:hidden;border:1px solid var(--bd);border-radius:var(--r-md);background:var(--s1);transition:border-color .15s var(--ease)}
.ws-open:hover .ws-thumb{border-color:var(--bdl)}
.ws-thumb-frame{position:absolute;inset-inline-start:0;top:0;width:1280px;height:800px;border:0;transform-origin:0 0;pointer-events:none;background:#fff}
.ws-thumb-none{position:absolute;inset:0;display:grid;place-items:center;font-size:var(--t-sm);color:var(--dim)}
.ws-thumb-kind{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:var(--sp-2);background:var(--s1)}
.ws-thumb-lang{padding:4px 10px;border:1px solid var(--bd);border-radius:var(--r-pill);font-family:var(--mn);font-size:var(--t-xs);font-weight:500;color:var(--mu)}
.ws-thumb-file{font-size:var(--t-xs);color:var(--dim);max-width:80%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ws-meta{display:flex;flex-direction:column;gap:2px;padding:0 2px}
.ws-meta-t{font-size:var(--t-md);font-weight:500;color:var(--tx);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ws-meta-s{font-size:var(--t-sm);color:var(--mu)}
.ws-card-m{position:absolute;top:var(--sp-2);inset-inline-end:var(--sp-2);display:grid;place-items:center;width:32px;height:32px;border:1px solid var(--bd);border-radius:var(--r-sm);background:var(--s2);color:var(--tx);cursor:pointer;opacity:0}
.ws-card:hover .ws-card-m,.ws-card-m:focus-visible{opacity:1}
@media (hover:none){.ws-card-m{opacity:1}}
.ws-list .ws-open{flex-direction:row;align-items:center;gap:var(--sp-4);padding-block:var(--sp-3);padding-inline:0 44px;border-bottom:1px solid var(--bd);border-radius:0}
.ws-list .ws-thumb{width:96px;flex:none}
.ws-list .ws-card-m{top:50%;transform:translateY(-50%)}
.ws-empty{display:flex;flex-direction:column;align-items:center;gap:var(--sp-2);padding:var(--sp-8) var(--sp-4);border:1px dashed var(--bd);border-radius:var(--r-lg);text-align:center}
.ws-empty-t{margin:0;font-size:var(--t-md);font-weight:500;color:var(--tx)}
.ws-empty-s{margin:0 0 var(--sp-3);font-size:var(--t-md);color:var(--mu)}
.ws-none{margin:var(--sp-5) 0;color:var(--mu);font-size:var(--t-md)}
.ws-menu .ctxi{width:100%;min-height:40px;border:0;background:none;font:inherit;text-align:start}
.ws-menu .ctxi.danger{color:var(--red)}
.ws-pl > h3{display:flex;align-items:center;gap:var(--sp-2);flex-wrap:wrap;margin:0 0 var(--sp-3);font-family:var(--fdisplay);font-size:var(--t-xl);font-weight:500;color:var(--tx)}
.ws-pl > h3 .btn{font-family:var(--fn)}
/* The session screens' own rules are older and raised with :root:not(#_a):not(#_b); these sit one step above. */
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-chat-pane > .build-head,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dsn-wrap > .build-head{text-align:center;align-self:stretch!important;width:auto!important;max-width:none!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-chat-pane > .build-head .pghd-l,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dsn-wrap > .build-head .pghd-l{align-items:center}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-chat-pane > .build-head h2,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dsn-wrap > .build-head h2{font-size:var(--t-xl)!important;line-height:1.25!important;letter-spacing:-.01em!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc #dev-hero-chips,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dsn-starts{display:none!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-blank .dev-chat-pane{justify-content:flex-start!important;padding-bottom:var(--sp-5)!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-blank .dev-chat-pane > .build-head{margin:auto 0!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-blank .dev-chat-pane > .dev-input{order:9!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-blank .dev-chat-pane > #dev-hero{order:10!important;margin-top:var(--sp-3)!important}
/* Studio as a transcript (Dec 11): the same frame as Coding, the design open beside it. */
@media (min-width:761px){
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx{grid-template-columns:minmax(0,1fr) 0!important;height:calc(100vh - 48px)!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx.st-open{grid-template-columns:minmax(360px,420px) minmax(0,1fr)!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx:not(.st-open) > .studio-stage{display:none!important}
}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .studio-side{padding:0!important;gap:0!important;overflow:hidden!important;background:var(--bg)!important;border-radius:0!important;box-shadow:none!important;border-top:0!important;border-inline-start:0!important;border-bottom:0!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .studio-bar{box-sizing:border-box;height:48px!important;min-height:48px!important;padding:0 var(--sp-3)!important;margin:0!important;display:flex;align-items:center;justify-content:space-between;gap:var(--sp-2);border-bottom:1px solid var(--bd)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .studio-bar .dev-badge,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .studio-arts-h,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx #studio-arts,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx #studio-add,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .studio-actions,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx #studio-vp{display:none!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-bar-r{display:flex;align-items:center;gap:2px}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #dsn-kind{margin-inline-start:var(--sp-2)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .dev-tx-seg{display:flex;gap:2px;padding:2px;margin-inline-end:var(--sp-1);border:1px solid var(--bd);border-radius:var(--r-md);background:var(--s1)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .dev-tx-b{min-height:30px;padding:0 var(--sp-3);border:0;border-radius:var(--r-sm);background:none;color:var(--mu);font:inherit;font-size:var(--t-sm);cursor:pointer}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .dev-tx-b:hover{color:var(--tx);background:var(--s2)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .dev-tx-b[aria-pressed="true"]{color:var(--tx);background:var(--s3)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .dev-tx-b:focus-visible,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .dev-tx-act:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .dev-tx-act{display:inline-grid;place-items:center;width:34px;height:34px;border:0;border-radius:var(--r-sm);background:none;color:var(--mu);cursor:pointer}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .dev-tx-act:hover{background:var(--s2);color:var(--tx)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx :is(.st-plus,.st-aim){display:grid;place-items:center;flex:none;width:34px;height:34px;border-radius:50%!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-aim[aria-pressed="true"]{background:var(--accent-soft)!important;color:var(--accent)!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-chip{display:flex;align-items:center;gap:var(--sp-2);align-self:flex-start;max-width:100%;margin-bottom:var(--sp-2);padding-block:2px;padding-inline:10px 4px;border:1px solid var(--bd);border-radius:var(--r-pill);background:var(--s2);font-size:var(--t-sm);color:var(--tx)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-chip[hidden]{display:none}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-chip-t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-chip-x{flex:none;width:24px;height:24px;border:0;border-radius:50%;background:none;color:var(--mu);font-size:16px;line-height:1;cursor:pointer}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-chip-x:hover{background:var(--s3);color:var(--tx)}
/* On a phone the Build/Preview switch carries its own Library button, so Coding's bar (which holds only that) would say it twice. */
@media (max-width:760px){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell:has(> .mv-toggle) .dev-chat-pane .dev-bar{display:none!important}}
/* While you work there is no Library button and no badge (owner, Dec 15,
   queue 47): the sidebar's Your code / Your designs and the back arrow are
   the ways out. */
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx:not(.dev-blank) .bld-home,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .bld-home,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc :is(.dev-shell,.studio-canvas) > .mv-toggle .mv-back{display:none!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune{flex:none;display:grid;gap:var(--sp-1);margin:0 var(--sp-4) var(--sp-2);padding:var(--sp-3);border:1px solid var(--bd);border-radius:var(--r-lg);background:var(--s1);font-size:var(--t-sm);color:var(--tx)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-h{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-r{display:grid;grid-template-columns:96px 1fr 44px;align-items:center;gap:var(--sp-2);color:var(--mu)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-r input{width:100%;height:28px!important;min-height:28px!important;margin:0;padding:0!important;border:0!important;background:none!important;box-shadow:none!important;accent-color:var(--accent)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-v{text-align:end;font-family:var(--mn);font-size:var(--t-xs);color:var(--tx)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-c{display:flex;flex-wrap:wrap;gap:var(--sp-3)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-k{display:flex;align-items:center;gap:var(--sp-2);color:var(--mu);cursor:pointer}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-k input{width:28px;height:28px;padding:0;border:1px solid var(--bd);border-radius:var(--r-sm);background:none;cursor:pointer}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-a{display:flex;justify-content:flex-end;gap:var(--sp-2)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-a button{min-height:32px;padding:0 var(--sp-3);border:1px solid var(--bd);border-radius:var(--r-md);background:var(--s2);color:var(--tx);font:inherit;font-size:var(--t-sm);cursor:pointer}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-a .st-tune-keep{border-color:var(--accent);background:var(--accent);color:#fff}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-a button:focus-visible,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune input:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
@media (pointer:coarse){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-a button,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-k input{min-height:44px}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-r input{height:44px!important;min-height:44px!important}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-k input{width:44px}}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx :is(.st-send,#studio-stop):not([hidden]){display:grid!important;place-items:center;flex:none;width:34px;height:34px;padding:0!important;border-radius:50%!important}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-send,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-send[hidden] + #studio-stop{margin-inline-start:auto!important}
@media (pointer:coarse){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx :is(.dev-tx-b,.dev-tx-act){min-height:44px;min-width:44px}}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .studio-bar{flex-wrap:nowrap!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .studio-bar .dev-bar-l{display:flex!important;flex-direction:row!important;flex-wrap:nowrap!important;align-items:center;gap:var(--sp-2);flex:1 1 auto;min-width:0}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-bar-r{flex:none}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-pick{flex:1 1 auto;min-width:72px;max-width:200px;min-height:30px;padding:0 var(--sp-2);border:1px solid var(--bd);border-radius:var(--r-sm);background:var(--s1);color:var(--tx);font:inherit;font-size:var(--t-sm);text-overflow:ellipsis}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-log{flex:1 1 auto;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:var(--sp-3);padding:var(--sp-5) var(--sp-5) var(--sp-3)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx:not(.st-open) .st-log,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx:not(.st-open) .st-box{width:100%;max-width:820px;margin-inline-start:auto;margin-inline-end:auto;box-sizing:border-box}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-u{align-self:flex-end;max-width:85%;padding:11px var(--sp-4);border:0;border-radius:20px;background:var(--s3);color:var(--tx);font-family:var(--fn);font-size:var(--t-md);white-space:pre-wrap;line-height:1.5;overflow-wrap:anywhere}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-notes{display:flex;flex-direction:column;gap:2px;margin-top:calc(var(--sp-1) * -1)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-note{color:var(--mu);font-family:var(--fn);font-size:var(--t-sm);line-height:1.45}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-note-bad{color:var(--gold)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-undo{align-self:flex-start;margin-top:calc(var(--sp-1) * -1);padding:2px 0;border:0;background:none;color:var(--mu);font-family:var(--fn);font-size:var(--t-sm);cursor:pointer;text-decoration:underline;text-underline-offset:3px}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-undo:hover{color:var(--tx)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-undo:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:var(--r-xs)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-said{color:var(--tx);font-family:var(--fn);font-size:var(--t-md);line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-working{display:flex;align-items:center;gap:var(--sp-2);color:var(--mu);font-family:var(--fn);font-size:var(--t-sm)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-working::before{content:'';width:8px;height:8px;border-radius:50%;background:var(--accent);animation:stPulse 1.2s var(--ease) infinite}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-working-err{color:var(--gold)}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-working-err::before{background:var(--gold);animation:none}
@keyframes stPulse{0%,100%{opacity:.3}50%{opacity:1}}@media (prefers-reduced-motion:reduce){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-working::before{animation:none}}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-cm{display:flex;flex-wrap:wrap;align-items:baseline;gap:var(--sp-1) var(--sp-2);font-family:var(--fn);font-size:var(--t-sm)}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-diff{list-style:none;margin:0;padding:var(--sp-2) 0;max-height:60vh;overflow:auto;border:1px solid var(--bd);border-radius:var(--r-md);background:var(--s1);font-family:var(--mn);font-size:var(--t-xs);line-height:1.55}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-diff li{display:flex;gap:var(--sp-2);padding:0 var(--sp-3);white-space:pre-wrap;overflow-wrap:anywhere}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-diff code{font:inherit;color:inherit;background:none;padding:0}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-d-m{flex:0 0 1ch;user-select:none}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-d-add{background:color-mix(in srgb,var(--grn) 14%,transparent);color:var(--tx)}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-d-del{background:color-mix(in srgb,var(--red) 14%,transparent);color:var(--tx)}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-d-ctx{color:var(--mu)}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-d-more{color:var(--mu);font-style:italic}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-box{flex:none;display:flex!important;flex-direction:column;gap:0!important;margin:0 var(--sp-4) var(--sp-4)!important;padding:var(--sp-3) var(--sp-3) var(--sp-2)!important;border:1px solid var(--bd);border-radius:var(--r-lg);background:var(--s1)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx:not(.st-open) .st-box{margin-bottom:var(--sp-4)!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-box textarea{width:100%;box-sizing:border-box;min-height:44px;max-height:180px;padding:var(--sp-1) var(--sp-1)!important;border:0!important;background:none!important;color:var(--tx);font:inherit;font-size:var(--t-md);resize:none;box-shadow:none!important;outline:none}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-box-row{display:flex;align-items:center;gap:var(--sp-2);margin-top:var(--sp-2)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-box-row select{flex:0 1 auto;min-width:0;min-height:30px;padding:0 var(--sp-2)!important;text-overflow:ellipsis;border:0!important;border-radius:var(--r-sm);background:none!important;color:var(--mu)!important;font:inherit;font-size:var(--t-sm)!important;box-shadow:none!important;appearance:none;-webkit-appearance:none;cursor:pointer}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-box-row select:hover{background:var(--s2);color:var(--tx)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-send{margin-inline-start:auto}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx #studio-rb{box-sizing:border-box;height:48px!important;min-height:48px!important}
@media (min-width:761px){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx #studio-rb .rb-tabs{display:none!important}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx #studio-rb{justify-content:flex-end}}
@media (max-width:760px){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-seg{display:none!important}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .studio-bar{height:auto!important;min-height:56px!important;flex-wrap:nowrap;padding:var(--sp-2) var(--sp-3)!important}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .studio-bar .dev-bar-l{flex:0 1 auto!important;width:auto!important;min-width:0}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-bar-r{margin-inline-start:auto}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-log{padding:var(--sp-4) var(--sp-4) var(--sp-3)}}
/* Script as a transcript (Dec 10): one centred column; the result is a panel. */
/* On a computer. A phone keeps its own Build / Preview switch (the phone layout differs on purpose). */
@media (min-width:721px){
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx:not(.dev-tx-open) > .dev-split,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx:not(.dev-tx-open) > .dev-preview{display:none!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx:not(.dev-tx-open) > .dev-chat-pane{flex:1 1 auto!important;width:auto!important;max-width:none!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx:not(.dev-tx-open) .dev-chat-pane > :not(.build-bar){width:100%;max-width:820px;margin-inline-start:auto!important;margin-inline-end:auto!important}
}
@media (max-width:720px){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-seg,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-x{display:none!important}}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-chat-pane > *{box-sizing:border-box}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-seg{display:flex;gap:2px;padding:2px;margin-inline-end:var(--sp-2);border:1px solid var(--bd);border-radius:var(--r-md);background:var(--s1)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-b{min-height:30px;padding:0 var(--sp-3);border:0;border-radius:var(--r-sm);background:none;color:var(--mu);font:inherit;font-size:var(--t-sm);cursor:pointer}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-b:hover{color:var(--tx);background:var(--s2)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-b[aria-pressed="true"]{color:var(--tx);background:var(--s3)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-b:focus-visible,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-x:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-log{gap:var(--sp-3)!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-msg-u{align-self:flex-end!important;width:fit-content!important;max-width:85%!important;margin-block:var(--sp-2) 0!important;margin-inline:auto 0!important;padding:11px var(--sp-4)!important;border:0!important;border-radius:20px!important;background:var(--s3)!important;color:var(--tx)!important;font-family:var(--fn)!important;font-size:var(--t-md)!important;line-height:1.5!important;white-space:pre-wrap;overflow-wrap:anywhere;position:static!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-msg-sys{position:relative;margin:0!important;padding-block:0!important;padding-inline:18px 0!important;background:none!important;border:0!important;font-family:var(--fn)!important;font-size:var(--t-sm)!important;line-height:1.55;color:var(--mu)!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-msg-sys::before{content:"";position:absolute;inset-inline-start:4px;top:.62em;width:6px;height:6px;border-radius:50%;background:var(--dim)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-msg-ai{max-width:none!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-row{display:flex;flex-wrap:nowrap;align-items:center;gap:2px;min-width:0;flex:1 1 auto;margin-inline-start:var(--sp-1);overflow-x:auto;scrollbar-width:none}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-row::-webkit-scrollbar{display:none}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-row select{flex:none;max-width:none!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dvi-l{min-width:0;flex:1 1 auto;flex-wrap:nowrap}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-row select{appearance:none;-webkit-appearance:none;min-height:30px;max-width:240px;padding:0 var(--sp-2)!important;border:0!important;border-radius:var(--r-sm)!important;background:none!important;color:var(--mu)!important;font:inherit;font-size:var(--t-sm)!important;cursor:pointer;box-shadow:none!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-row select{min-width:0!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-row select:hover{color:var(--tx)!important;background:var(--s2)!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-row select:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-ai-txt ul,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-ai-txt ol{margin:var(--sp-2) 0;padding-inline-start:1.4em}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-x{display:grid;place-items:center}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx #dev-new{display:none!important}
/* THE LAYOUT HOLDS ITS SHAPE (queue items 7-8): with a panel open the chat
   keeps a readable width and the panel gives way; the header stays one line
   (a second line lay over the messages, which took Preview's clicks), the
   way back to the Library becomes its arrow when the column is narrow, and
   the box keeps its one-line height. */
@media (min-width:721px){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx.dev-tx-open:not(.dev-split-own) > .dev-chat-pane{flex:1 1 0!important;min-width:min(380px,max(50%,100% - 340px))!important}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx.dev-tx-open:not(.dev-split-own) > .dev-preview{flex-shrink:1!important;min-width:min(300px,45%)!important}}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-bar{container-type:inline-size;flex-wrap:nowrap!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-bar > *,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-bar-r{flex-wrap:nowrap!important;min-width:0}
@container (max-width:440px){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-bar .bld-home{font-size:0!important;gap:0!important;padding:0 var(--sp-2)!important}}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx #dev-msg::placeholder{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
/* The box you type in keeps a gutter from the sidebar and the window's edge
   at every width (it sat flush in Coding, and ran past the edge in Studio). */
@media (min-width:721px){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx:not(.dev-tx-open) .dev-chat-pane > .dev-input{max-width:min(820px,calc(100% - 2 * var(--sp-4)))!important}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx:not(.st-open) .st-box{width:100%!important;max-width:min(820px,calc(100% - 2 * var(--sp-4)))!important;margin-inline-start:auto!important;margin-inline-end:auto!important}}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-input{position:relative}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dvi-bar{position:static!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-more{display:none;place-items:center;flex:none;width:32px;height:32px;margin-inline-start:var(--sp-1);border:0;border-radius:50%;background:none;color:var(--mu);cursor:pointer}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-more:hover,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-more[aria-expanded="true"]{color:var(--tx);background:var(--s3)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-more:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dvi-bar.dev-tx-folded .dev-tx-more{display:inline-grid}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dvi-bar.dev-tx-folded .dev-tx-row{display:none}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dvi-bar.dev-tx-folded.dev-tx-shown .dev-tx-row{display:flex;position:absolute;inset-inline-start:0;bottom:calc(100% + var(--sp-2));z-index:5;flex-direction:column;align-items:stretch;gap:2px;margin:0;padding:var(--sp-1);overflow:visible;background:var(--s2);border:1px solid var(--bd);border-radius:var(--r-md);box-shadow:var(--sh-md)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dvi-bar.dev-tx-folded.dev-tx-shown .dev-tx-row select{width:auto!important;text-align:start}
@media (pointer:coarse){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-more{width:44px;height:44px}}
/* One bar height across the page (owner, Dec 11: the bars sat too tall): AMV's
   top bar (LAYER A599), the session header and the result panel's bar are all
   48px, so their lines meet. */
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-bar{box-sizing:border-box;height:48px!important;min-height:48px!important;padding-top:0!important;padding-bottom:0!important;align-items:center}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx #dev-rb{box-sizing:border-box;height:48px!important;min-height:48px!important}
@media (min-width:721px){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx #dev-rb .rb-tabs{display:none!important}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx #dev-rb{justify-content:flex-end}}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-act{display:inline-grid;place-items:center;width:34px;height:34px;margin-inline-start:2px;border-radius:var(--r-sm)}
@media (pointer:coarse){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-b,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-row select{min-height:44px}}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .bld-sv .dsn-wrap{flex:1;min-height:100%;justify-content:flex-start!important;padding-bottom:var(--sp-5)!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .bld-sv .dsn-wrap > .build-head{margin:auto 0!important}
.ws-q input,.ws-q input:focus{min-height:0!important;height:38px;padding:0!important;border:0!important;border-radius:0!important;background:none!important;box-shadow:none!important}
@media (max-width:720px){
  .ws-lib{padding:var(--sp-4) var(--sp-4) var(--sp-8)}
  .ws-grid{grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:var(--sp-4)}
  .ws-nav-i,.ws-rec-i{min-height:44px}
  .ws-rec-m,.ws-card-m{width:44px;height:44px}
  .ws-seg-b{width:44px;height:40px}
  .ws-sel select,.ws-new{min-height:44px}
}
/* THE BOX YOU TYPE IN (owner, Dec 13: "no 90-degree angles, a bit smaller, and it expands as you type"). One line to start, round, quiet; it grows with what is typed up to a limit and then scrolls. */
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-box,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell .dev-input.dev-input-v2{border:1px solid var(--bd)!important;border-radius:24px!important;background:var(--s2)!important;box-shadow:none!important;padding-block:10px 8px!important;padding-inline:14px 10px!important;gap:0!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-box:focus-within,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell .dev-input.dev-input-v2:focus-within{border-color:var(--bdl)!important;box-shadow:none!important;outline:none!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-box textarea,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell .dev-input-v2 #dev-msg{min-height:26px!important;height:26px;max-height:200px!important;padding:2px 0!important;line-height:1.5!important;font-size:var(--t-lg)!important;overflow-y:auto;resize:none!important;border:0!important;background:none!important;box-shadow:none!important;outline:none!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-box-row,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell .dev-input-v2 .dvi-bar{margin-top:6px!important}
@media (max-width:720px),(pointer:coarse){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-box textarea,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell .dev-input-v2 #dev-msg{min-height:44px!important;padding:10px 0!important}}
@media (max-width:720px),(pointer:coarse){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-box-row{gap:2px}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-box-row > button{width:44px!important;height:44px!important;min-height:44px!important}}
/* Seven controls of 44px and the engine's name: a little more room beside the
   preview on a touch screen, and upright, where there is none, the usage ring
   (it is in chat and in Usage too) makes way for the name. */
@media (pointer:coarse) and (min-width:761px) and (max-width:1000px){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx.st-open .st-box-row .usage-mark{display:none}}
@media (pointer:fine) and (min-width:721px){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-box .dvi-plus,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell .dev-input-v2 .dvi-plus{width:32px!important;height:32px!important;min-height:32px!important;border-radius:50%!important}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx #studio-refine-go,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell .dev-input-v2 .dev-send,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell .dev-input-v2 #dev-send{width:32px!important;height:32px!important;min-height:32px!important;border-radius:50%!important}}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .build-head .ws-for{max-width:560px;margin:var(--sp-2) auto 0;color:var(--mu);font-family:var(--fn);font-size:var(--t-md);line-height:1.5;text-align:center}
@media (prefers-reduced-motion:reduce){.ws-thumb{transition:none}}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-code-layout.cv-list .dev-tree{width:100%!important;max-width:none!important;border-inline-end:0!important;background:none!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-code-layout.cv-list .dev-code-main{display:none!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-code-layout.cv-file .dev-tree{display:none!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-code-layout.cv-file .dev-code-main{flex:1 1 auto;min-width:0}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-code-layout .dev-tree-f{min-height:36px;gap:var(--sp-2);font-family:var(--fn)!important;font-size:var(--t-base)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-code-layout .dev-tree-f:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.cv-name{color:var(--tx);flex:0 0 auto}
.cv-dir{color:var(--mu);font-size:var(--t-sm);overflow:hidden;text-overflow:ellipsis;min-width:0}
.dev-tree-f.on .cv-name{color:var(--accent)}
.cv-back{display:inline-flex;align-items:center;gap:6px;min-height:32px;margin-inline-end:var(--sp-3);padding:0 var(--sp-3);border:1px solid var(--bd);border-radius:var(--r-pill);background:none;color:var(--tx);font:inherit;font-size:var(--t-sm);text-transform:none;letter-spacing:0;cursor:pointer}
.cv-back:hover{background:var(--s2)}
/* The bar above a file takes the panel's own colours: it was painted a fixed
   near-black, a black bar in light mode with the Files button lost in it. */
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-code-wrap .dev-code-h{background:var(--s1)!important;border-bottom:1px solid var(--bd)!important;align-items:center}
.cv-ic{display:inline-grid;place-items:center;width:32px;height:32px;margin-inline-start:auto;border:0;border-radius:var(--r-sm);background:none;color:var(--mu);cursor:pointer}
.cv-ic:hover{background:var(--s2);color:var(--tx)}
.cv-ic:focus-visible,.cv-back:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.cv-ic.done{color:var(--grn)}
.cv-find{margin-inline-start:auto}
.cv-find + .cv-copy{margin-inline-start:2px}
@media (pointer:coarse){.cv-ic,.cv-back{min-width:44px;min-height:44px}}
/* The file's path as it is written - the name a person looks for - not in capitals. */
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-code-layout .dev-code-h{text-transform:none!important;letter-spacing:0!important;font-size:var(--t-sm)!important;color:var(--mu)!important}
/* ONE BAR (owner, Dec 13, queue 10-11; approved Dec 15). In a project, the
   session's own bar - Library, Preview / Code, Download, GitHub - sits in
   AMV's top bar, at its right, so the work starts under one 48px bar instead
   of two. Placed against the measured edges of the top bar's two ends
   (--ws-bar-l, --ws-bar-r), so a longer word in another language or an extra
   icon never runs under it. A phone keeps its own switch. */
@media (min-width:761px){
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx:not(.dev-blank) .dev-chat-pane > .build-bar,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .studio-bar{position:fixed!important;top:0!important;inset-inline-start:auto!important;inset-inline-end:var(--ws-bar-r,140px)!important;z-index:61;container-type:normal!important;width:auto!important;max-width:calc(100vw - var(--ws-bar-l,330px) - var(--ws-bar-r,140px));height:var(--nav-h,48px)!important;min-height:0!important;margin:0!important;padding:0!important;border:0!important;background:none!important;box-shadow:none!important;display:flex!important;align-items:center;justify-content:flex-end;gap:var(--sp-2)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx:not(.dev-blank) .dev-chat-pane > .build-bar .dev-bar-l,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .studio-bar .dev-bar-l{flex:0 1 auto!important;min-width:0}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx:not(.dev-blank) .dev-chat-pane > .build-bar :is(.dev-bar-l,.dev-bar-r),:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .studio-bar .st-bar-r{flex:none!important;width:auto!important;min-width:max-content}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx:not(.dev-blank) .dev-chat-pane > .build-bar .dev-badge{display:none!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx #studio-rb{display:none!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx.st-open{grid-template-columns:minmax(320px,360px) minmax(0,1fr)!important}
}
@media (pointer:coarse) and (min-width:1001px){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx.st-open{grid-template-columns:minmax(360px,420px) minmax(0,1fr)!important}}
@media (min-width:761px) and (max-width:1000px){
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx:not(.dev-blank) .dev-chat-pane > .build-bar .bld-home,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .studio-bar .bld-home{font-size:0!important;gap:0!important;padding:0 var(--sp-2)!important}
}
/* Where Coding runs, over the box (queue 34): a quiet chip, left-aligned with the box. */
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell .dev-chat-pane > .dev-env-row{display:flex;width:100%;max-width:min(820px,calc(100% - 2 * var(--sp-4)))!important;margin:0 auto var(--sp-2)!important;padding:0}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell .dev-env{display:inline-flex;align-items:center;gap:var(--sp-2);min-height:30px;max-width:100%;padding:0 var(--sp-3);border:1px solid var(--bd);border-radius:var(--r-pill);background:none;color:var(--tx);font:inherit;font-size:var(--t-sm);cursor:default;overflow:hidden;white-space:nowrap}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell .dev-env-r{color:var(--mu);overflow:hidden;text-overflow:ellipsis}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell .dev-env-r::before{content:'·';margin-inline-end:var(--sp-2)}
/* A phone shows one pane at a time: the conversation, or the design. */
@media (max-width:760px){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx:has(> .mv-toggle):not(.mv-show-out) > .studio-stage{display:none!important}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx:has(> .mv-toggle):not(.mv-show-out){height:100%!important;grid-template-rows:auto minmax(0,1fr)!important}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx:has(> .mv-toggle):not(.mv-show-out) > .studio-side{min-height:0}}

/* Build 26 audit, Dec 20: the way down (A062), one conversation style (A067), a new row fades in (A068). */
.log-jump-w{position:relative;height:0;display:flex;justify-content:center;z-index:5;overflow:visible}
.log-jump-w .log-jump{position:absolute;bottom:10px;transform:none}
.log-jump[hidden]{display:none!important}
.log-jump.new::after{content:"";position:absolute;top:4px;inset-inline-end:4px;width:8px;height:8px;border-radius:50%;background:var(--accent)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell .dev-ai-txt{font-size:var(--t-md);line-height:1.55}
@keyframes row-in{from{opacity:0}to{opacity:1}}
.row-in{animation:row-in .16s ease-out}
.reduce-motion .row-in{animation:none}
@media (prefers-reduced-motion:reduce){.row-in{animation:none}}
`;
    document.head.appendChild(st);
    /* Where the top bar's two ends are, for the one bar that sits between them. */
    const fit = () => { const l = document.querySelector('#anav .nav-l'), r = document.querySelector('#anav .nav-r'), w = document.documentElement.clientWidth, d = document.documentElement.style;
      const back = document.documentElement.dir === 'rtl', R = r && r.getBoundingClientRect(), L = l && l.getBoundingClientRect();
      if (R) d.setProperty('--ws-bar-r', Math.max(0, Math.round((back ? R.right : w - R.left) + 8)) + 'px');
      if (L) d.setProperty('--ws-bar-l', Math.round((back ? w - L.left : L.right) + 12) + 'px'); };
    fit(); window.addEventListener('resize', fit);
    try { const ro = new ResizeObserver(fit); document.querySelectorAll('#anav .nav-l, #anav .nav-r').forEach(x => ro.observe(x)); } catch (e) { /* the resize listener still places it */ }
    /* The box grows with what is typed, and shrinks back once it is sent. */
    const grow = (t) => { if (!t || (t.id !== 'dev-msg' && t.id !== 'studio-refine')) return; t.rows = 1; t.style.height = '0px'; t.style.height = Math.min(Math.max(t.scrollHeight, 26), 200) + 'px'; };
    window._amvBoxGrow = grow;
    document.addEventListener('input', (e) => grow(e.target), true);
    document.addEventListener('keydown', (e) => { if (e.key === 'Enter') setTimeout(() => grow(e.target), 0); }, true);
    document.addEventListener('click', () => setTimeout(() => { grow(document.getElementById('dev-msg')); grow(document.getElementById('studio-refine')); }, 0), true);
  }
})();
