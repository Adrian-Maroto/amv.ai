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
  const ST = { pane: { script: 'library', studio: 'library' }, q: { script: '', studio: '' },
               type: { script: '', studio: '' }, who: { script: '', studio: '' }, sort: 'recent' };
  const layout = () => { try { return localStorage.getItem('amv_ws_layout') === 'list' ? 'list' : 'grid'; } catch (e) { return 'grid'; } };

  css();

  function place(){ return S.tab === 'studio' ? 'studio' : 'script'; }
  function sessionsOf(p){
    const kinds = PLACE[p].kinds;
    return (Array.isArray(_SESSIONS) ? _SESSIONS : []).filter(s => s && kinds.includes(s.kind))
      .slice().sort((a, b) => (b.updated || 0) - (a.updated || 0));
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
  function facts(s){
    const st = s.state || {};
    if (s.kind === 'studio') {
      const arts = Array.isArray(st.artifacts) ? st.artifacts : [];
      const a = arts.find(x => x && x.id === st.activeId) || arts.find(x => x && x.html) || arts[0] || {};
      return { type: a.type || tr('Design'), html: a.html || '', count: arts.length };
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
    const type = files.some(f => /\.html?$/i.test(f)) ? tr('Web app') : (LANG[lang] || tr('Code'));
    let page = '';
    try { page = (typeof _devProjectPreviewHTML === 'function' && files.length) ? (_devProjectPreviewHTML(st.project) || '') : ''; } catch (e) {}
    if (!page && st.lastHTML) page = String(st.lastHTML);
    return { type, code, lang, entry, files, page };
  }

  /* ── The page around the work ── */
  function frame(p){
    document.body.classList.add('ws-on');
    document.body.classList.toggle('ws-studio', p === 'studio');
    const crumb = document.getElementById('nav-crumb');
    if (crumb) { crumb.replaceChildren(el('span', 'nav-crumb-sep', '›'), el('span', 'nav-crumb-t', tr(PLACE[p].name))); }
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
  function side(p){
    const nav = document.getElementById('ws-side'); if (!nav) return;
    nav.setAttribute('aria-label', tr(PLACE[p].name));
    const list = el('div', 'ws-nav');
    for (const [k, label] of PLACE[p].nav) {
      const b = el('button', 'ws-nav-i'); b.type = 'button'; b.setAttribute('data-ws', k);
      b.appendChild(svg(IC[NAV_IC[k]], 17)); b.appendChild(el('span', '', tr(label)));
      const here = (k === 'library' && _WS_HOME[p] && ST.pane[p] === 'library') || (k === 'plugins' && _WS_HOME[p] && ST.pane[p] === 'plugins');
      if (here) { b.classList.add('on'); b.setAttribute('aria-current', 'page'); }
      b.addEventListener('click', (e) => act(p, k, b, e));
      list.appendChild(b);
    }
    const rows = sessionsOf(p).slice(0, 40);
    const rec = el('div', 'ws-rec');
    rec.appendChild(el('div', 'ws-rec-h', tr('Recents')));
    if (!rows.length) rec.appendChild(el('p', 'ws-rec-none', tr('What you make here is listed here.')));
    const cur = openId(p);
    for (const s of rows) {
      const row = el('div', 'ws-rec-row' + (s.id === cur ? ' on' : ''));
      const b = el('button', 'ws-rec-i', s.title || tr('Untitled')); b.type = 'button'; b.title = s.title || '';
      if (s.id === cur) b.setAttribute('aria-current', 'page');
      b.addEventListener('click', () => openSession(s.id));
      const m = el('button', 'ws-rec-m'); m.type = 'button'; m.setAttribute('aria-label', fill('More for {0}', s.title || tr('Untitled')));
      m.appendChild(svg(IC.more, 15));
      m.addEventListener('click', (e) => { e.stopPropagation(); sessMenu(m, s); });
      row.appendChild(b); row.appendChild(m); rec.appendChild(row);
    }
    nav.replaceChildren(list, rec);
  }
  function act(p, k, b){
    closeSide();
    if (k === 'new') return window._wsNew(p);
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
    const left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8));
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
      null,
      { label: tr('Delete'), danger: true, go: () => {
          const del = () => { try { _sessDelete(s.id); } catch (e) {} if (S.tab === 'script' || S.tab === 'studio') renderBuildView(); toast(tr('Deleted'), 'info', 2000); };
          if (typeof confirmDestructive === 'function') confirmDestructive(tr('Delete this session?'), tr('It is removed from this device and from your account. This cannot be undone.'), del, { confirm: tr('Delete') });
          else del();
        } },
    ]);
  }
  function moreMenu(p, at){
    const items = [];
    if (p === 'studio' && typeof openDNA === 'function') items.push({ label: tr('Design DNA'), go: () => openDNA() });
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
    } else if (f.page) {
      /* The app itself, as its preview draws it (owner, Dec 11: a picture of
         the app, not its source). */
      th.classList.add('ws-thumb-page'); th._html = f.page;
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
      if (h.querySelector('iframe') || typeof _previewSend !== 'function') return;
      const f = document.createElement('iframe');
      f.setAttribute('sandbox', 'allow-scripts'); f.setAttribute('tabindex', '-1'); f.setAttribute('aria-hidden', 'true');
      f.setAttribute('title', ''); f.className = 'ws-thumb-frame';
      h.appendChild(f); fit(h);
      try { _previewSend(f, h._html); } catch (e) {}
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
    const host = el('div', 'ws-pl'); host.appendChild(el('p', 'ws-none', tr('Loading…')));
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

  window.renderWorkspaceView = function(){
    const p = place();
    frame(p);
    if (_WS_HOME[p]) return ST.pane[p] === 'plugins' ? plugins(p) : library(p);
    ST.pane[p] = 'library';
    const kind = p === 'studio' ? 'studio' : _wsKind('script');
    (kind === 'studio' ? renderDesignView : kind === 'lab' ? renderLabView : renderCodeView)();
    /* setTab adds the phone's Editor/Output switch as soon as it has drawn,
       which is before this file has arrived on a first visit - so it is added
       here once the screen is really there. The code workspace may itself be
       arriving; its own load comes first. */
    const mount = () => { try { _mountMobilePaneToggle(kind); } catch (e) {} };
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
  const stFoldOpen = new Set();
  /* The kind of design, on the new-design box (Dec 11): Auto guesses from the
     words, as before; a choice is used as it is. */
  window._wsStudioKind = function(){
    const slot = document.getElementById('dsn-opts'); if (!slot || slot.querySelector('#dsn-kind')) return;
    const k = el('select', (document.getElementById('studio-model') || {}).className || ''); k.id = 'dsn-kind'; k.setAttribute('aria-label', tr('Kind of design'));
    for (const [v, t] of [['', 'Kind: Auto'], ['page', 'Web page'], ['slides', 'Slide deck'], ['graphic', 'Poster or graphic'], ['component', 'Component']]) {
      const o = el('option', '', tr(t)); o.value = v; if (v === (window._studioKindPick || '')) o.selected = true; k.appendChild(o);
    }
    k.addEventListener('change', () => { window._studioKindPick = k.value || ''; });
    slot.appendChild(k);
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
      if (all.length < 2) return one();
      dl.setAttribute('aria-haspopup', 'menu');
      menu(dl, [
        { label: tr('This design'), go: one },
        /* One .zip, not a burst of downloads the browser may block: each
           design as its own .html, a manifest, paths kept inside it, and any
           key left in a design asked about first (zip-export.js). */
        { label: fill('Every design, as one .zip ({0})', all.length), go: () => {
          _lazyLoad('zip-export.js', () => typeof window._amvZipExport === 'function').then(ok => {
            if (!ok) { toast(tr('The download could not be prepared. Check your connection and try again.'), 'error', 5000); return; }
            return window._amvZipExport({ name: 'amv-designs', kind: 'designs', files: all.map(x => ({ path: String(nameFor(x)).replace(/\.html?$/i, '') + '.html', text: x.html })) }).then(r => {
              if (!r || !r.ok) { if (r && r.reason !== 'cancelled') toast(tr('The download could not be prepared. Check your connection and try again.'), 'error', 5000); return; }
              toast(r.left.length ? fill('Downloaded {0}', r.file) + ' - ' + fill('{0} left out', r.left.length) : fill('Downloaded {0}', r.file), 'success', 4000);
            });
          });
        } },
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
      const plus = el('button', 'dvi-plus st-plus'); plus.type = 'button'; plus.setAttribute('aria-label', tr('Add a design')); plus.title = tr('Add a design');
      plus.appendChild(svg(IC.add, 16)); plus.addEventListener('click', () => { if (typeof _studioAddPrompt === 'function') _studioAddPrompt(); });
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
      /* What is being asked, so the conversation shows it at once. Runs
         after the aim is put in front (registered second, both capture). */
      wrap.addEventListener('click', (e) => {
        if (!e.target.closest || !e.target.closest('#studio-refine-go') || !ta.value.trim()) return;
        const at = typeof _studioActive === 'function' ? _studioActive() : null;
        const n0 = at ? (at.history || []).length : 0, raw = ta.value.trim();
        /* Read once the other capture handler has put the aimed part in front. */
        queueMicrotask(() => { if (at) stTx.pending = { id: at.id, n: n0, text: (ta.value.trim() || raw) }; const lg = document.getElementById('st-log'); if (lg) drawLog(lg); });
      }, true);
      wrap.addEventListener('click', (e) => {
        if (!e.target.closest || !e.target.closest('#studio-refine-go') || !stTx.target || !ta.value.trim()) return;
        ta.value = aimText(stTx.target) + ta.value.trim();
        const at = typeof _studioActive === 'function' ? _studioActive() : null, h0 = at && Array.isArray(at.history) ? at.history : [];
        stTx.aimed = at && stTx.target.full && h0.length ? { id: at.id, ts: h0[h0.length - 1].ts, full: stTx.target.full, label: aimLabel(stTx.target) } : null;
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
      wrap.appendChild(row);
    }
    drawChip();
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
    stTx.tune = { id: a.id, tag: t.tag, text: t.text, tc: t.tc, path: t.path, set: {} };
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
    _studioSetHTML(html, fill('Adjusted {0}', label), a);
    if (_studioIsShown(a)) _studioRenderPreview(html);
    _studioRenderArtifacts();
  }
  /* An edit made in the preview, written into the design's own HTML: the
     element is found by its path from the body and changed only when it still
     holds exactly the text the edit started from and nothing else. The parse
     is inert (DOMParser runs no script). Kept as a new version. */
  function applyEdit(d){
    const a = typeof _studioActive === 'function' ? _studioActive() : null; if (!a || !a.html) return;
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
    _studioSetHTML(html, fill('Edited the text \u201c{0}\u201d', after.replace(/\s+/g, ' ').trim().slice(0, 60)), a);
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
    /* COMMENTS ON A PART (Dec 12, research F072): what is typed is kept on
       that part of this design instead of being sent. */
    const cm = el('button', 'st-chip-cm', tr('Leave as a comment')); cm.type = 'button';
    cm.addEventListener('click', () => {
      const ta = document.getElementById('studio-refine'), a = typeof _studioActive === 'function' ? _studioActive() : null;
      const text = ta ? ta.value.trim() : '';
      if (!a || !stTx.target) return;
      if (!text) { toast(tr('Type the comment first, then leave it on the part.'), 'info', 3500); if (ta) ta.focus(); return; }
      if (!Array.isArray(a.comments)) a.comments = [];
      a.comments.push({ id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), full: stTx.target.full || '', label: aimLabel(stTx.target), text: text.slice(0, 2000), at: Date.now(), done: false });
      if (ta) ta.value = '';
      stTx.target = null; drawChip();
      try { _sessTouch('studio'); } catch (e) { /* kept in memory; saved with the next change */ }
      redrawLog();
      toast(tr('Comment kept on that part.'), 'success', 2500);
    });
    chip.appendChild(cm);
    const x = el('button', 'st-chip-x', '\u00d7'); x.type = 'button'; x.setAttribute('aria-label', tr('Forget that part'));
    x.addEventListener('click', () => { stTx.target = null; drawChip(); });
    chip.appendChild(x);
  }
  const redrawLog = () => { const lg = document.getElementById('st-log'); if (lg) drawLog(lg); };
  /* The open comments, above the transcript: each with Resolve, and one press
     that asks AMV to address them all, each with the part it is on. */
  function drawComments(log, a){
    const open = (Array.isArray(a.comments) ? a.comments : []).filter(c => !c.done);
    if (!open.length) return;
    const box = el('div', 'st-cms'); box.setAttribute('role', 'region'); box.setAttribute('aria-label', tr('Comments'));
    box.appendChild(el('div', 'st-cms-h', fill('{0} open comment(s)', open.length)));
    for (const c of open) {
      const row = el('div', 'st-cm');
      row.appendChild(el('span', 'st-cm-on', c.label));
      row.appendChild(el('span', 'st-cm-t', c.text));
      const r = el('button', 'st-cmp st-cm-done', tr('Resolve')); r.type = 'button';
      r.setAttribute('aria-label', fill('Resolve the comment on {0}', c.label));
      r.addEventListener('click', () => { c.done = true; c.doneAt = Date.now(); try { _sessTouch('studio'); } catch (e) { /* saved with the next change */ } redrawLog(); });
      row.appendChild(r);
      box.appendChild(row);
    }
    const go = el('button', 'st-cmp st-cm-ask', tr('Ask AMV to address them')); go.type = 'button';
    go.addEventListener('click', () => {
      const ta = document.getElementById('studio-refine'); if (!ta) return;
      ta.value = tr('Address these comments, changing only the part each one is on:') + '\n' + open.map((c, k) => (k + 1) + '. ' + fill('On {0}: ', c.label) + c.text).join('\n');
      for (const c of open) { c.done = true; c.doneAt = Date.now(); c.sent = true; }
      try { _sessTouch('studio'); } catch (e) { /* saved with the next change */ }
      const send = document.getElementById('studio-refine-go'); if (send) send.click();
    });
    box.appendChild(go);
    log.appendChild(box);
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
        openTune({ tag: s2(d.tag, 12).toLowerCase().replace(/[^a-z0-9]/g, ''), text: s2(d.text, 80), tc: s2(d.tc, 80), path: String(d.path == null ? '' : d.path).slice(0, 600), pad: num(d.pad), rad: num(d.rad), size: num(d.size) || 16, color: col(d.color), bg: col(d.bg) });
        return;
      }
      if (d.__amv === 'preview-page') { if (stTx.tune) closeTune(false); const tb = document.getElementById('st-tune-b'); if (tb && tb.getAttribute('aria-pressed') === 'true') postFrame({ __amv: 'tune', on: true }); const ed = document.getElementById('st-edit'); if (ed && ed.getAttribute('aria-pressed') === 'true') postFrame({ __amv: 'edit', on: true }); return; }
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
  /* The earlier design with only the meant part taken from the new one. */
  function aimKeepOnly(before, after, full){
    const A = aimDoc(before), B = aimDoc(after);
    const ta = aimFind(A, full), tb = aimFind(B, full);
    if (!ta || !tb) return '';
    ta.replaceWith(A.importNode(tb, true));
    const dt = /^\s*<!doctype[^>]*>/i.exec(String(before));
    return (dt ? dt[0] + '\n' : '') + A.documentElement.outerHTML;
  }
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  function aimLine(a, i){
    /* A "kept only" version is compared with the design before the change it
       kept a part of (back: 2), not with the version it set aside. */
    const hist = a.history, h = hist[i], prev = h && h.aim ? hist[i - (h.aim.back === 2 ? 2 : 1)] : null;
    if (!h || !h.aim || !prev) return null;
    const r = aimCheck(prev.html, h.html, h.aim.full);
    const box = el('span', 'st-aimck'); box.setAttribute('role', 'status');
    const say = (t, bad) => { box.appendChild(el('span', '', t)); box.classList.toggle('st-aimck-bad', !!bad); };
    if (r.state === 'only') say(fill('Only {0} changed.', h.aim.label));
    else if (r.state === 'none') say(cap(fill('{0} did not change.', h.aim.label)), true);
    else if (r.state === 'gone') say(cap(fill('{0} is no longer where it was, so AMV cannot tell what else changed.', h.aim.label)), true);
    else if (r.state === 'unknown') say(tr('AMV could not find that part in the design to check this change.'), true);
    else {
      const where = r.other.join(', ') || tr('elsewhere in the page');
      say((r.state === 'more' ? fill('Other parts changed too: {0}.', where) : cap(fill('{0} did not change, but other parts did: {1}.', h.aim.label).replace('{1}', where))).replace(/([.!?。！？])”\.$/, '$1”'), true);
      if (r.state === 'more') {
        const k = el('button', 'st-restore st-keep', tr('Keep only that change')); k.type = 'button';
        k.setAttribute('aria-label', fill('Keep only the change to {0}', h.aim.label));
        k.addEventListener('click', () => {
          const html = aimKeepOnly(prev.html, h.html, h.aim.full);
          if (!html) { toast(tr('AMV could not find that part in the design to check this change.'), 'error', 5000); return; }
          _studioSetHTML(html, fill('Kept only the change to {0}', h.aim.label), a);
          const nh = a.history[a.history.length - 1]; if (nh) nh.aim = { full: h.aim.full, label: h.aim.label, back: 2 };
          try { _sessTouch('studio'); } catch (e) {}
          if (_studioIsShown(a)) _studioRenderPreview(html);
          _studioRenderArtifacts();
        });
        box.appendChild(k);
      }
    }
    return box;
  }
  /* COMPARE TWO VERSIONS (Dec 12, research F073). Which parts of the page
     changed - the same comparison the pointed-change check makes - and the
     source lines added and removed. The source is split at tag boundaries
     first, so a design written on one long line still compares line by line. */
  const cmpLines = (html) => String(html || '').replace(/>\s*</g, '>\n<').split('\n');
  function lineDiff(a, b){
    const A = cmpLines(a), B = cmpLines(b);
    let p = 0; while (p < A.length && p < B.length && A[p] === B[p]) p++;
    let q = 0; while (q < A.length - p && q < B.length - p && A[A.length - 1 - q] === B[B.length - 1 - q]) q++;
    const x = A.slice(p, A.length - q), y = B.slice(p, B.length - q), ops = [];
    for (let i = Math.max(0, p - 2); i < p; i++) ops.push({ t: '=', s: A[i] });
    if (x.length * y.length > 4000000) { x.forEach(s2 => ops.push({ t: '-', s: s2 })); y.forEach(s2 => ops.push({ t: '+', s: s2 })); }
    else {
      const n = x.length, m = y.length, L = new Uint16Array((n + 1) * (m + 1));
      for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i * (m + 1) + j] = x[i] === y[j] ? L[(i + 1) * (m + 1) + j + 1] + 1 : Math.max(L[(i + 1) * (m + 1) + j], L[i * (m + 1) + j + 1]);
      let i = 0, j = 0;
      while (i < n || j < m) {
        if (i < n && j < m && x[i] === y[j]) { ops.push({ t: '=', s: x[i] }); i++; j++; }
        else if (i < n && (j >= m || L[(i + 1) * (m + 1) + j] >= L[i * (m + 1) + j + 1])) { ops.push({ t: '-', s: x[i] }); i++; }
        else { ops.push({ t: '+', s: y[j] }); j++; }
      }
    }
    for (let i = A.length - q; i < Math.min(A.length, A.length - q + 2); i++) ops.push({ t: '=', s: A[i] });
    return ops;
  }
  function cmpParts(a, b){
    const kids = (d) => [...d.body.children].filter(x => x.tagName !== 'SCRIPT');
    const ka = kids(aimDoc(a)), kb = kids(aimDoc(b)), out = [];
    for (let i = 0; i < Math.max(ka.length, kb.length) && out.length < 6; i++) {
      const x = ka[i], y = kb[i];
      if (x && y && x.outerHTML.replace(/\s+/g, ' ') === y.outerHTML.replace(/\s+/g, ' ')) continue;
      const e = y || x, tx = (e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
      out.push(fill('the {0}', tr(KIND_OF[e.tagName.toLowerCase()] || 'section')) + (tx ? ' “' + tx + '”' : '') + (!x ? ' (' + tr('new') + ')' : !y ? ' (' + tr('removed') + ')' : ''));
    }
    return out;
  }
  function openCompare(a, i){
    const hist = a.history, h = hist[i], prev = hist[i - 1];
    if (!h || !prev) return;
    showCompare(prev.html, h.html, fill('Version {0} against version {1}', i + 1).replace('{1}', i), fill('Version {0}', i), fill('Version {0}', i + 1));
  }
  /* Any two pages: two versions of one design, or two designs (Dec 12,
     research F071). Both are shown side by side, live, in the same sandboxed
     preview as everywhere else, above the parts and lines that differ. */
  function showCompare(before, after, title, nameA, nameB){
    const ops = lineDiff(before, after), add = ops.filter(o => o.t === '+').length, del = ops.filter(o => o.t === '-').length;
    _ghModal(title, '', (root) => {
      const ob = root.querySelector('.ob'); if (!ob) return;
      ob.classList.add('st-cmp-ob');
      const vis = el('div', 'st-cmp-vis');
      for (const [nm, html] of [[nameA, before], [nameB, after]]) {
        const fig = el('figure', 'st-cmp-fig');
        const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.className = 'st-cmp-frame'; f.title = nm; f.src = 'preview.html';
        fig.appendChild(f); fig.appendChild(el('figcaption', '', nm)); vis.appendChild(fig);
        try { _previewSend(f, html); } catch (e) { /* the source below still says what differs */ }
      }
      ob.appendChild(vis);
      const parts = cmpParts(before, after);
      ob.appendChild(el('p', 'ob-sub', parts.length ? (tr('Changed:') + ' ' + parts.join(', ') + '.').replace(/([.!?。！？])”\.$/, '$1”') : tr('No part of the page changed.')));
      ob.appendChild(el('p', 'st-cmp-n', fill('{0} lines added, {1} removed', add).replace('{1}', del)));
      const list = el('ol', 'st-diff'); list.setAttribute('aria-label', tr('Source changes')); list.setAttribute('data-no-i18n', '');
      let shown = 0;
      for (const o of ops) {
        if (shown >= 400) { list.appendChild(el('li', 'st-d-more', tr('…and more'))); break; }
        const li = el('li', o.t === '+' ? 'st-d-add' : o.t === '-' ? 'st-d-del' : 'st-d-ctx');
        li.appendChild(el('span', 'st-d-m', o.t === '+' ? '+' : o.t === '-' ? '−' : ' '));
        li.appendChild(el('code', '', o.s.slice(0, 300)));
        if (o.t !== '=') li.setAttribute('aria-label', (o.t === '+' ? tr('Added') : tr('Removed')) + ': ' + o.s.slice(0, 120));
        list.appendChild(li); shown++;
      }
      ob.appendChild(list);
    });
  }
  /* LAYERS (Dec 12, research F066). The design's parts as an outline, two
     levels deep, from its own source. Moving a part among its siblings or
     hiding it makes a new version - so every change can be compared and
     restored like any other - and the outline redraws from the new source. */
  const LAYER_SKIP = /^(SCRIPT|STYLE|LINK|META|TEMPLATE|NOSCRIPT)$/;
  function layerKids(e){ return [...e.children].filter(x => !LAYER_SKIP.test(x.tagName)); }
  /* Its text with a space between pieces, so "Brew" and "Menu" in two
     children read as two words. */
  function layerText(e){
    const w = e.ownerDocument.createTreeWalker(e, 4), out = [];
    for (let n = w.nextNode(); n && out.join(' ').length < 64; n = w.nextNode()) { const p = n.parentElement; if (p && LAYER_SKIP.test(p.tagName)) continue; const t = n.nodeValue.replace(/\s+/g, ' ').trim(); if (t) out.push(t); }
    return out.join(' ');
  }
  function layerName(e){
    const tx = layerText(e).slice(0, 32);
    return fill('the {0}', tr(KIND_OF[e.tagName.toLowerCase()] || 'section')) + (tx ? ' “' + tx + '”' : '');
  }
  function layerApply(a, path, op){
    const doc = aimDoc(a.html), dt = /^\s*<!doctype[^>]*>/i.exec(String(a.html));
    let e = doc.body;
    for (const k of path) { e = layerKids(e)[k]; if (!e) return; }
    const sib = layerKids(e.parentElement), i = sib.indexOf(e);
    let said = '';
    if (op === 'up' && i > 0) { e.parentElement.insertBefore(e, sib[i - 1]); said = fill('Moved {0} up', layerName(e)); }
    else if (op === 'down' && i < sib.length - 1) { sib[i + 1].after(e); said = fill('Moved {0} down', layerName(e)); }
    else if (op === 'hide') { if (e.hasAttribute('hidden')) { e.removeAttribute('hidden'); said = fill('Showed {0}', layerName(e)); } else { e.setAttribute('hidden', ''); said = fill('Hid {0}', layerName(e)); } }
    if (!said) return;
    const html = (dt ? dt[0] + '\n' : '') + doc.documentElement.outerHTML;
    _studioSetHTML(html, said, a);
    if (_studioIsShown(a)) _studioRenderPreview(html);
    _studioRenderArtifacts();
    return true;
  }
  function openLayers(a){
    _ghModal(tr('Layers'), '', (root) => {
      const ob = root.querySelector('.ob'); if (!ob) return;
      ob.classList.add('st-lay-ob');
      ob.appendChild(el('p', 'ob-sub', tr('Move a part among its neighbours or hide it. Each change is a new version you can compare or restore.')));
      const list = el('ol', 'st-lay'); list.setAttribute('aria-label', tr('Layers'));
      const draw = () => {
        list.replaceChildren();
        const doc = aimDoc(a.html);
        const walk = (e, path, depth) => layerKids(e).forEach((c, k, all) => {
          const li = el('li', 'st-lay-row' + (c.hasAttribute('hidden') ? ' st-lay-off' : '')); li.style.paddingLeft = (depth * 18 + 8) + 'px';
          li.appendChild(el('span', 'st-lay-n', layerName(c)));
          const btn = (lab, op, dis, aria) => { const b = el('button', 'st-lay-b', lab); b.type = 'button'; b.disabled = !!dis; b.setAttribute('aria-label', aria);
            b.addEventListener('click', () => { if (layerApply(a, path.concat(k), op)) draw(); }); li.appendChild(b); };
          btn('↑', 'up', k === 0, fill('Move {0} up', layerName(c)));
          btn('↓', 'down', k === all.length - 1, fill('Move {0} down', layerName(c)));
          btn(c.hasAttribute('hidden') ? tr('Show') : tr('Hide'), 'hide', false, fill(c.hasAttribute('hidden') ? 'Show {0}' : 'Hide {0}', layerName(c)));
          list.appendChild(li);
          if (depth < 1) walk(c, path.concat(k), depth + 1);
        });
        walk(doc.body, [], 0);
      };
      draw();
      ob.appendChild(list);
    });
  }
  /* Compare the design showing with another design in this session. */
  function compareWithOther(a){
    const others = (_STUDIO.artifacts || []).filter(x => x !== a && x.html);
    if (!others.length) { toast(tr('There is no other design here to compare with.'), 'info', 4000); return; }
    _ghModal(tr('Compare with which design?'), '', (root) => {
      const ob = root.querySelector('.ob'); if (!ob) return;
      const ul = el('div', 'st-cmp-pick');
      others.forEach(o => {
        const b = el('button', 'ghr st-cmp-opt', o.name || tr('Design')); b.type = 'button';
        b.addEventListener('click', () => { closeOvr(); showCompare(o.html, a.html, fill('{0} against {1}', a.name || tr('Design')).replace('{1}', o.name || tr('Design')), o.name || tr('Design'), a.name || tr('Design')); });
        ul.appendChild(b);
      });
      ob.appendChild(ul);
    });
  }
  const fitCache = new Map();
  function fitProbe(html, width){
    return new Promise((resolve) => {
      const f = document.createElement('iframe');
      f.setAttribute('sandbox', 'allow-scripts'); f.setAttribute('aria-hidden', 'true'); f.setAttribute('tabindex', '-1'); f.title = 'measure';
      f.className = 'st-fit-probe'; f.style.cssText = 'position:fixed;left:-20000px;top:0;width:' + width + 'px;height:900px;border:0;visibility:hidden;pointer-events:none';
      let done = false;
      const end = (v) => { if (done) return; done = true; window.removeEventListener('message', hear); try { f.remove(); } catch (e) {} resolve(v); };
      const hear = (e) => { if (e.source !== f.contentWindow || !e.data || e.data.__amv !== 'preview-fit') return;
        end({ over: Math.max(0, Math.min(100000, Math.round(Number(e.data.over) || 0))), tag: String(e.data.tag || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12), text: String(e.data.text || '').slice(0, 60) }); };
      window.addEventListener('message', hear);
      f.src = 'preview.html';
      document.body.appendChild(f);
      try { _previewSend(f, html); } catch (e) { end(null); }
      setTimeout(() => end(null), 8000);
    });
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
      f.src = 'preview.html';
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
    return { lang: !!r.lang, img: strs(r.img), field: strs(r.field), named: strs(r.named),
      contrast: (Array.isArray(r.contrast) ? r.contrast : []).slice(0, 10).map(c => ({ text: String(c && c.text || '').replace(/\s+/g, ' ').trim().slice(0, 40), r: Math.max(1, Math.min(21, Number(c && c.r) || 1)), need: Number(c && c.need) === 3 ? 3 : 4.5 })) };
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
  async function toCoding(a, i){
    const h = a && a.history && a.history[i]; if (!h || !h.html) return;
    let sha = '';
    try { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(h.html)); sha = [...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join(''); } catch (e) {}
    window._wsNew('script');
    for (let k = 0; k < 80 && !(typeof _devSetFile === 'function' && document.getElementById('dev-shell') && window.__devReviewOn); k++) await new Promise(x => setTimeout(x, 50));
    if (typeof _devSetFile !== 'function') { toast(tr('Coding could not be opened. Check your connection and try again.'), 'error', 5000); return; }
    _devSetFile('index.html', h.html, 'html');
    _DEV.name = a.name || 'design';
    _DEV.fromDesign = { id: a.id, name: a.name || '', version: i + 1, sha256: sha, at: Date.now() };
    _DEV.activePath = 'index.html'; _DEV.atHome = false;
    _devPushSys(fill('Started from the design “{0}”', a.name || tr('Design')) + ', ' + fill('version {0}', i + 1) + ' (' + sha.slice(0, 12) + '). ' + tr('Changes here do not change the design.'));
    try { _devRenderLog(); _devRenderTree(); _devShowActive(); _devPaintPreview(); } catch (e) {}
    try { _sessTouch('dev'); } catch (e) {}
  }
  function drawLog(log){
    const a = typeof _studioActive === 'function' ? _studioActive() : null;
    log.replaceChildren();
    if (!a) return;
    drawComments(log, a);
    const hist = Array.isArray(a.history) ? a.history : [];
    const ask = (t) => log.appendChild(el('div', 'st-u', t));
    const line = (t, i) => {
      const r = el('div', 'st-sys');
      r.appendChild(el('span', '', t));
      if (i != null && i < hist.length - 1) {
        const b = el('button', 'st-restore', tr('Restore')); b.type = 'button';
        b.setAttribute('aria-label', fill('Restore version {0}', i + 1));
        b.addEventListener('click', () => {
          const h = hist[i]; if (!h) return;
          _studioSetHTML(h.html, fill('Restored version {0}', i + 1), a);
          if (_studioIsShown(a)) _studioRenderPreview(h.html);
          _studioRenderArtifacts();
        });
        r.appendChild(b);
      }
      /* DESIGN TO CODING, WITH WHERE IT CAME FROM (Dec 12, research F061).
         The version showing now opens as a Coding project, and the project
         records the design, the version and a fingerprint of exactly the
         HTML it started from. On the version line, not the header: while
         working the header holds Preview, Code, Download and GitHub only. */
      if (i != null && i === hist.length - 1 && hist[i] && hist[i].html) {
        const fit = el('span', 'st-fit', tr('Checking how it fits a phone and a desktop…')); fit.id = 'st-fit'; fit.setAttribute('role', 'status');
        fitCheck(a.id + ':' + hist.length + ':' + hist[i].html.length, hist[i].html).then((res) => { const f = fitText(res); if (fit.isConnected) { fit.textContent = f.t; fit.classList.toggle('st-fit-bad', !f.ok); } });
        r.appendChild(fit);
        const ctl = el('span', 'st-fit st-ctl', tr('Checking the buttons and links…')); ctl.id = 'st-ctl'; ctl.setAttribute('role', 'status');
        ctlCheck(a.id + ':' + hist.length + ':' + hist[i].html.length, hist[i].html).then((res) => { if (!ctl.isConnected) return; const c2 = ctlText(res); if (!c2) { ctl.remove(); return; } ctl.textContent = c2.t; ctl.classList.toggle('st-fit-bad', !c2.ok); });
        r.appendChild(ctl);
        const ax = el('span', 'st-fit st-a11y', tr('Checking accessibility…')); ax.id = 'st-a11y'; ax.setAttribute('role', 'status');
        ctlCheck(a.id + ':' + hist.length + ':' + hist[i].html.length, hist[i].html).then((res) => { if (!ax.isConnected) return; const t = a11yText(res && res.a11y); ax.textContent = t.t; ax.classList.toggle('st-fit-bad', !t.ok); });
        r.appendChild(ax);
        const er = el('span', 'st-fit st-err', tr('Checking for script errors…')); er.id = 'st-err'; er.setAttribute('role', 'status');
        ctlCheck(a.id + ':' + hist.length + ':' + hist[i].html.length, hist[i].html).then((res) => {
          if (!er.isConnected) return;
          const list = res && Array.isArray(res.errors) ? res.errors : null;
          er.textContent = !list ? tr('Could not check for script errors.') : !list.length ? tr('No script errors while loading and pressing everything.')
            : fill('{0} script error(s):', list.length) + ' ' + list.slice(0, 2).map(x => '“' + x + '”').join(', ') + (list.length > 2 ? ', …' : '') + '.';
          er.classList.toggle('st-fit-bad', !list || list.length > 0);
        });
        r.appendChild(er);
        const lay = el('button', 'st-cmp st-lay-open', tr('Layers')); lay.type = 'button';
        lay.addEventListener('click', () => openLayers(a));
        r.appendChild(lay);
        if ((_STUDIO.artifacts || []).filter(x => x !== a && x.html).length) {
          const o2 = el('button', 'st-cmp st-cmp-other', tr('Compare with another design')); o2.type = 'button';
          o2.addEventListener('click', () => compareWithOther(a));
          r.appendChild(o2);
        }
        const c = el('button', 'st-tocode', tr('Continue in Coding')); c.type = 'button';
        c.setAttribute('aria-label', fill('Continue version {0} in Coding', i + 1));
        c.addEventListener('click', () => toCoding(a, i));
        r.appendChild(c);
      }
      if (i != null && i > 0) {
        const cmp = el('button', 'st-cmp', tr('Compare')); cmp.type = 'button';
        cmp.setAttribute('aria-label', fill('Compare version {0} with version {1}', i + 1).replace('{1}', i));
        cmp.addEventListener('click', () => openCompare(a, i));
        r.insertBefore(cmp, r.children[1] || null);
      }
      if (i != null && i > 0) { const ck = aimLine(a, i); if (ck) r.appendChild(ck); }
      /* A CHAT, NOT A REPORT (owner, Dec 12). The version's actions and its
         checks sit behind the version line, which opens on a press; its
         label says only how many things need a look, once the checks are in. */
      if (i != null && r.children.length > 1) {
        const fold = el('details', 'st-fold'); fold.dataset.v = String(i);
        if (stFoldOpen.has(a.id + ':' + i)) fold.open = true;
        const sum = el('summary', 'st-fold-s', ''); sum.setAttribute('aria-label', fill('Version {0}', i + 1));
        fold.appendChild(sum);
        const body = el('div', 'st-fold-b');
        while (r.children.length > 1) body.appendChild(r.children[1]);
        fold.appendChild(body); r.appendChild(fold);
        const recount = () => { const n = body.querySelectorAll('.st-fit-bad, .st-aimck-bad').length; sum.textContent = n ? fill(n === 1 ? '{0} thing to look at' : '{0} things to look at', n) : ''; sum.classList.toggle('st-fold-warn', n > 0); };
        recount(); new MutationObserver(recount).observe(body, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true, characterData: true });
        fold.addEventListener('toggle', () => { if (fold.open) stFoldOpen.add(a.id + ':' + i); else stFoldOpen.delete(a.id + ':' + i); });
        r.firstChild.classList.add('st-v'); r.firstChild.addEventListener('click', () => { fold.open = !fold.open; });
      }
      log.appendChild(r);
    };
    if (!hist.length) {
      if (a.brief) ask(a.brief);
      const st = document.getElementById('studio-status');
      line((st && st.textContent) || tr('Designing…'));
      return;
    }
    /* The version a pointed request made carries what it was aimed at. */
    const am = stTx.aimed;
    if (am && am.id === a.id) {
      const k = hist.findIndex(h => h.ts === am.ts);
      if (k >= 0 && hist[k + 1]) { hist[k + 1].aim = { full: am.full, label: am.label }; stTx.aimed = null; try { _sessTouch('studio'); } catch (e) {} }
    }
    hist.forEach((h, i) => {
      if (h.brief) ask(h.brief);
      if (h.said) { const sd = el('div', 'st-said', h.said); sd.setAttribute('data-no-i18n', ''); log.appendChild(sd); }
      line(i === hist.length - 1 ? fill('Version {0} - showing now', i + 1) : fill('Version {0}', i + 1), i);
    });
    /* Working on a request: it is in the conversation at once, with a
       working line under it, until the new version arrives. */
    let shownWork = false;
    if (stTx.pending && stTx.pending.id === a.id) {
      if (hist.length > stTx.pending.n) stTx.pending = null;
      else {
        const stt = document.getElementById('studio-status'), busy = stt && /…$/.test(stt.textContent || '');
        ask(stTx.pending.text);
        const w = el('div', 'st-working' + (busy ? '' : ' st-working-err'), busy ? tr('Working on it…') : ((stt && stt.textContent) || tr('That did not go through. Try again.')));
        w.setAttribute('role', 'status'); log.appendChild(w);
        if (!busy) stTx.pending = null;
        shownWork = true;
      }
    }
    const st = document.getElementById('studio-status');
    if (st && st.textContent && !shownWork) line(st.textContent);
    log.scrollTop = log.scrollHeight;
  }
  /* Whatever changes the designs or what is being done redraws the transcript. */
  for (const fn of ['_studioRenderArtifacts', '_studioStatus']) {
    const orig = window[fn];
    if (typeof orig === 'function' && !orig._wsWrapped) {
      const w = function(){ const r = orig.apply(this, arguments); try { if (document.querySelector('#vc .studio-canvas.st-tx')) window._wsStudioTx(); } catch (e) {} return r; };
      w._wsWrapped = true; window[fn] = w;
    }
  }

  function css(){
    if (document.getElementById('ws-css')) return;
    const st = document.createElement('style'); st.id = 'ws-css';
    st.textContent = `
#ws-side{flex-direction:column;width:var(--sbw);min-width:var(--sbw);height:100%;padding:var(--sp-3) var(--sp-2);gap:var(--sp-4);border-right:1px solid var(--bd);background:var(--bg);overflow-y:auto;box-sizing:border-box}
body.ws-side-cl #ws-side{display:none!important}
.ws-nav{display:flex;flex-direction:column;gap:2px}
.ws-nav-i{display:flex;align-items:center;gap:10px;width:100%;min-height:36px;padding:0 var(--sp-3);border:0;border-radius:var(--r-sm);background:none;color:var(--tx);font:inherit;font-size:var(--t-base);text-align:left;cursor:pointer}
.ws-nav-i svg{flex:none;width:16px;height:16px;color:var(--mu)}
.ws-nav-i:hover,.ws-nav-i.on{background:var(--s2)}
.ws-nav-i:focus-visible,.ws-rec-i:focus-visible,.ws-rec-m:focus-visible,.ws-open:focus-visible,.ws-card-m:focus-visible,.ws-seg-b:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.ws-rec{display:flex;flex-direction:column;gap:1px;min-height:0}
.ws-rec-h{padding:0 var(--sp-3) var(--sp-2);font-size:var(--t-xs);font-weight:600;color:var(--dim);letter-spacing:.02em}
.ws-rec-none{margin:0;padding:0 var(--sp-3);font-size:var(--t-sm);color:var(--dim);line-height:1.45}
.ws-rec-row{display:flex;align-items:center;border-radius:var(--r-sm)}
.ws-rec-row:hover,.ws-rec-row.on{background:var(--s2)}
.ws-rec-i{flex:1;min-width:0;min-height:28px;padding:0 var(--sp-3);border:0;background:none;color:var(--mu);font:inherit;font-size:var(--t-sm);text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;border-radius:var(--r-sm)}
.ws-rec-m{flex:none;display:grid;place-items:center;width:32px;height:32px;margin-right:2px;border:0;border-radius:var(--r-sm);background:none;color:var(--mu);cursor:pointer;opacity:0}
.ws-rec-row:hover .ws-rec-m,.ws-rec-row.on .ws-rec-m,.ws-rec-m:focus-visible{opacity:1}
@media (hover:none){.ws-rec-m{opacity:1}}
.ws-rec-row:hover .ws-rec-i,.ws-rec-row.on .ws-rec-i{color:var(--tx)}
.ws-rec-m{width:28px!important;height:28px!important}
.nav-crumb{align-items:center;gap:var(--sp-2);margin-left:var(--sp-1);font-size:var(--t-md);color:var(--tx)}
.nav-crumb-sep{color:var(--dim)}
.nav-crumb-t{font-family:var(--fdisplay);font-weight:600}
body.ws-on #app-brand{cursor:pointer;border-radius:var(--r-sm)}
body.ws-on #app-brand:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
body.ws-on #nav-title{display:none}
.ws-lib{box-sizing:border-box;width:100%;max-width:1180px;margin:0 auto;padding:var(--sp-6) var(--sp-6) var(--sp-8)}
.ws-lib-h{display:flex;align-items:center;justify-content:space-between;gap:var(--sp-4);flex-wrap:wrap;margin-bottom:var(--sp-4)}
.ws-lib-t{margin:0;font-family:var(--fdisplay);font-size:var(--t-2xl);font-weight:600;letter-spacing:-.01em;color:var(--tx)}
.ws-q{display:flex;align-items:center;gap:var(--sp-2);width:min(340px,100%);min-height:40px;padding:0 var(--sp-3);border:1px solid var(--bd);border-radius:var(--r-md);background:var(--s1);color:var(--mu)}
.ws-q:focus-within{border-color:var(--accent)}
.ws-q input{flex:1;min-width:0;border:0;background:none;color:var(--tx);font:inherit;font-size:var(--t-md);outline:none}
.ws-lib-bar{display:flex;align-items:center;justify-content:space-between;gap:var(--sp-3);flex-wrap:wrap;margin-bottom:var(--sp-5)}
.ws-lib-l,.ws-lib-r{display:flex;align-items:center;gap:var(--sp-2);flex-wrap:wrap}
.ws-sel select{min-height:36px;padding:0 28px 0 var(--sp-3);border:1px solid var(--bd);border-radius:var(--r-sm);background:var(--s1);color:var(--tx);font:inherit;font-size:var(--t-sm);cursor:pointer}
.ws-seg{display:flex;padding:2px;border:1px solid var(--bd);border-radius:var(--r-sm);background:var(--s1)}
.ws-seg-b{display:grid;place-items:center;width:34px;height:32px;border:0;border-radius:calc(var(--r-sm) - 2px);background:none;color:var(--mu);cursor:pointer}
.ws-seg-b[aria-pressed="true"]{background:var(--s3);color:var(--tx)}
.ws-new{display:inline-flex;align-items:center;gap:6px;min-height:36px}
.ws-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:var(--sp-5)}
.ws-list{display:flex;flex-direction:column;border-top:1px solid var(--bd)}
.ws-card{position:relative;min-width:0}
.ws-open{display:flex;flex-direction:column;gap:var(--sp-3);width:100%;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;border-radius:var(--r-md)}
.ws-thumb{position:relative;aspect-ratio:16/10;overflow:hidden;border:1px solid var(--bd);border-radius:var(--r-md);background:var(--s1);transition:border-color .15s var(--ease)}
.ws-open:hover .ws-thumb{border-color:var(--bdl)}
.ws-thumb-frame{position:absolute;left:0;top:0;width:1280px;height:800px;border:0;transform-origin:0 0;pointer-events:none;background:#fff}
.ws-thumb-none{position:absolute;inset:0;display:grid;place-items:center;font-size:var(--t-sm);color:var(--dim)}
.ws-thumb-kind{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:var(--sp-2);background:var(--s1)}
.ws-thumb-lang{padding:4px 10px;border:1px solid var(--bd);border-radius:var(--r-pill);font-family:var(--mn);font-size:var(--t-xs);font-weight:600;letter-spacing:.06em;color:var(--mu)}
.ws-thumb-file{font-size:var(--t-xs);color:var(--dim);max-width:80%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ws-meta{display:flex;flex-direction:column;gap:2px;padding:0 2px}
.ws-meta-t{font-size:var(--t-md);font-weight:500;color:var(--tx);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ws-meta-s{font-size:var(--t-sm);color:var(--mu)}
.ws-card-m{position:absolute;top:var(--sp-2);right:var(--sp-2);display:grid;place-items:center;width:32px;height:32px;border:1px solid var(--bd);border-radius:var(--r-sm);background:var(--s2);color:var(--tx);cursor:pointer;opacity:0}
.ws-card:hover .ws-card-m,.ws-card-m:focus-visible{opacity:1}
@media (hover:none){.ws-card-m{opacity:1}}
.ws-list .ws-open{flex-direction:row;align-items:center;gap:var(--sp-4);padding:var(--sp-3) 44px var(--sp-3) 0;border-bottom:1px solid var(--bd);border-radius:0}
.ws-list .ws-thumb{width:96px;flex:none}
.ws-list .ws-card-m{top:50%;transform:translateY(-50%)}
.ws-empty{display:flex;flex-direction:column;align-items:center;gap:var(--sp-2);padding:var(--sp-8) var(--sp-4);border:1px dashed var(--bd);border-radius:var(--r-lg);text-align:center}
.ws-empty-t{margin:0;font-size:var(--t-lg);font-weight:600;color:var(--tx)}
.ws-empty-s{margin:0 0 var(--sp-3);font-size:var(--t-md);color:var(--mu)}
.ws-none{margin:var(--sp-5) 0;color:var(--mu);font-size:var(--t-md)}
.ws-menu .ctxi{width:100%;min-height:40px;border:0;background:none;font:inherit;text-align:left}
.ws-menu .ctxi.danger{color:var(--red)}
.ws-pl > h3{display:flex;align-items:center;gap:var(--sp-2);flex-wrap:wrap;margin:0 0 var(--sp-3);font-family:var(--fdisplay);font-size:var(--t-2xl);font-weight:600;color:var(--tx)}
.ws-pl > h3 .btn{font-family:var(--fn)}
/* The session screens' own rules are older and raised with :root:not(#_a):not(#_b); these sit one step above. */
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-chat-pane > .build-head,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dsn-wrap > .build-head{text-align:center;align-self:stretch!important;width:auto!important;max-width:none!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-chat-pane > .build-head .pghd-l,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dsn-wrap > .build-head .pghd-l{align-items:center}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-chat-pane > .build-head h2,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dsn-wrap > .build-head h2{font-size:var(--t-2xl)!important;line-height:1.25!important;letter-spacing:-.01em!important}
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
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .studio-side{padding:0!important;gap:0!important;overflow:hidden!important;background:var(--bg)!important;border-radius:0!important;box-shadow:none!important;border-top:0!important;border-left:0!important;border-bottom:0!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .studio-bar{box-sizing:border-box;height:48px!important;min-height:48px!important;padding:0 var(--sp-3)!important;margin:0!important;display:flex;align-items:center;justify-content:space-between;gap:var(--sp-2);border-bottom:1px solid var(--bd)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .studio-bar .dev-badge,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .studio-arts-h,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx #studio-arts,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx #studio-add,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .studio-actions,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx #studio-vp{display:none!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-bar-r{display:flex;align-items:center;gap:2px}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #dsn-kind{margin-left:var(--sp-2)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .dev-tx-seg{display:flex;gap:2px;padding:2px;margin-right:var(--sp-1);border:1px solid var(--bd);border-radius:var(--r-md);background:var(--s1)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .dev-tx-b{min-height:30px;padding:0 var(--sp-3);border:0;border-radius:var(--r-sm);background:none;color:var(--mu);font:inherit;font-size:var(--t-sm);cursor:pointer}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .dev-tx-b:hover{color:var(--tx);background:var(--s2)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .dev-tx-b[aria-pressed="true"]{color:var(--tx);background:var(--s3)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .dev-tx-b:focus-visible,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .dev-tx-act:focus-visible,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-restore:focus-visible,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tocode:focus-visible,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-cmp:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .dev-tx-act{display:inline-grid;place-items:center;width:34px;height:34px;border:0;border-radius:var(--r-sm);background:none;color:var(--mu);cursor:pointer}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .dev-tx-act:hover{background:var(--s2);color:var(--tx)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-plus{display:grid;place-items:center;width:34px;height:34px;border-radius:50%!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-aim{display:grid;place-items:center;width:34px;height:34px;border-radius:50%!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-aim[aria-pressed="true"]{background:var(--accent-soft)!important;color:var(--accent)!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-chip{display:flex;align-items:center;gap:var(--sp-2);align-self:flex-start;max-width:100%;margin-bottom:var(--sp-2);padding:2px 4px 2px 10px;border:1px solid var(--bd);border-radius:var(--r-pill);background:var(--s2);font-size:var(--t-sm);color:var(--tx)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-chip[hidden]{display:none}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-chip-t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-chip-x{flex:none;width:24px;height:24px;border:0;border-radius:50%;background:none;color:var(--mu);font-size:16px;line-height:1;cursor:pointer}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-chip-x:hover{background:var(--s3);color:var(--tx)}
/* On a phone the Build/Preview switch carries its own Library button, so Coding's bar (which holds only that) would say it twice. */
@media (max-width:760px){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell:has(> .mv-toggle .mv-back) .dev-chat-pane .dev-bar{display:none!important}}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune{flex:none;display:grid;gap:var(--sp-1);margin:0 var(--sp-4) var(--sp-2);padding:var(--sp-3);border:1px solid var(--bd);border-radius:var(--r-lg);background:var(--s1);font-size:var(--t-sm);color:var(--tx)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-h{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-r{display:grid;grid-template-columns:96px 1fr 44px;align-items:center;gap:var(--sp-2);color:var(--mu)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-r input{width:100%;height:28px!important;min-height:28px!important;margin:0;padding:0!important;border:0!important;background:none!important;box-shadow:none!important;accent-color:var(--accent)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-v{text-align:right;font-family:var(--mn);font-size:var(--t-xs);color:var(--tx)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-c{display:flex;flex-wrap:wrap;gap:var(--sp-3)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-k{display:flex;align-items:center;gap:var(--sp-2);color:var(--mu);cursor:pointer}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-k input{width:28px;height:28px;padding:0;border:1px solid var(--bd);border-radius:var(--r-sm);background:none;cursor:pointer}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-a{display:flex;justify-content:flex-end;gap:var(--sp-2)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-a button{min-height:32px;padding:0 var(--sp-3);border:1px solid var(--bd);border-radius:var(--r-md);background:var(--s2);color:var(--tx);font:inherit;font-size:var(--t-sm);cursor:pointer}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-a .st-tune-keep{border-color:var(--accent);background:var(--accent);color:#fff}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-a button:focus-visible,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune input:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
@media (pointer:coarse){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-a button,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-k input{min-height:44px}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-r input{height:44px!important;min-height:44px!important}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tune-k input{width:44px}}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-send{display:grid!important;place-items:center;width:34px;height:34px;padding:0!important;border-radius:50%!important;margin-left:auto!important}
@media (pointer:coarse){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .dev-tx-b,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .dev-tx-act,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-plus,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-send{min-height:44px;min-width:44px}}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .studio-bar{flex-wrap:nowrap!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .studio-bar .dev-bar-l{display:flex!important;flex-direction:row!important;flex-wrap:nowrap!important;align-items:center;gap:var(--sp-2);flex:1 1 auto;min-width:0}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-bar-r{flex:none}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-pick{flex:1 1 auto;min-width:72px;max-width:200px;min-height:30px;padding:0 var(--sp-2);border:1px solid var(--bd);border-radius:var(--r-sm);background:var(--s1);color:var(--tx);font:inherit;font-size:var(--t-sm);text-overflow:ellipsis}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-log{flex:1 1 auto;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:var(--sp-3);padding:var(--sp-5) var(--sp-5) var(--sp-3)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx:not(.st-open) .st-log,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx:not(.st-open) .st-box{width:100%;max-width:820px;margin-left:auto;margin-right:auto;box-sizing:border-box}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-u{position:relative;padding:var(--sp-3) var(--sp-4) var(--sp-3) calc(var(--sp-4) + 16px);border:1px solid var(--bd);border-radius:var(--r-md);background:var(--s1);color:var(--tx);white-space:pre-wrap;line-height:1.5}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-u::before{content:"›";position:absolute;left:var(--sp-4);top:var(--sp-3);color:var(--accent);font-family:var(--mn);font-weight:600}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-sys:has(.st-fit){flex-wrap:wrap}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-fit{flex:1 1 100%;order:3;font-family:var(--fn);font-size:var(--t-xs);color:var(--mu)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-fit-bad{color:var(--gold)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-sys:has(.st-aimck){flex-wrap:wrap}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-aimck{flex:1 1 100%;order:4;display:flex;flex-wrap:wrap;align-items:center;gap:var(--sp-2);font-family:var(--fn);font-size:var(--t-xs);color:var(--mu)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-aimck-bad > span{color:var(--gold)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-aimck .st-keep{margin-left:0}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-said{color:var(--tx);font-family:var(--fn);font-size:var(--t-md);line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-working{display:flex;align-items:center;gap:var(--sp-2);color:var(--mu);font-family:var(--fn);font-size:var(--t-sm)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-working::before{content:'';width:8px;height:8px;border-radius:50%;background:var(--accent);animation:stPulse 1.2s var(--ease) infinite}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-working-err{color:var(--gold)}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-working-err::before{background:var(--gold);animation:none}
@keyframes stPulse{0%,100%{opacity:.3}50%{opacity:1}}@media (prefers-reduced-motion:reduce){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-working::before{animation:none}}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-sys .st-v{cursor:pointer}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-fold{display:contents}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-fold-s{list-style:none;margin-left:auto;display:inline-flex;align-items:center;gap:var(--sp-1);min-height:26px;color:var(--mu);font-family:var(--fn);font-size:var(--t-xs);cursor:pointer}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-fold-s::-webkit-details-marker{display:none}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-fold-s::after{content:'\\203A';font-size:var(--t-lg);line-height:1;transition:transform .15s var(--ease)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-fold[open] > .st-fold-s::after{transform:rotate(90deg)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-fold-warn{color:var(--gold)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-fold-b{flex:1 1 100%;order:5;display:flex;flex-wrap:wrap;align-items:center;gap:var(--sp-2);padding-top:var(--sp-1)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-sys:has(.st-fold){flex-wrap:wrap}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-cms{display:flex;flex-direction:column;gap:var(--sp-2);padding:var(--sp-3);border:1px solid var(--bd);border-radius:var(--r-md);background:var(--s1)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-cms-h{font-family:var(--fn);font-size:var(--t-xs);font-weight:700;color:var(--mu);text-transform:uppercase;letter-spacing:.04em}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-cm{display:flex;flex-wrap:wrap;align-items:baseline;gap:var(--sp-1) var(--sp-2);font-family:var(--fn);font-size:var(--t-sm)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-cm-on{color:var(--accent);font-size:var(--t-xs)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-cm-t{flex:1 1 200px;color:var(--tx);white-space:pre-wrap;overflow-wrap:anywhere}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-cms .st-cm-ask{align-self:flex-start;margin-left:0}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-chip-cm{min-height:26px;padding:0 var(--sp-2);border:1px solid var(--bd);border-radius:var(--r-sm);background:none;color:var(--mu);font:inherit;font-size:var(--t-xs);cursor:pointer}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-chip-cm:hover{color:var(--tx);background:var(--s2)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-cmp{margin-left:auto}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-cmp ~ .st-restore,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-cmp ~ .st-tocode{margin-left:0}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-cmp-ob{width:min(860px,calc(100vw - 32px));max-width:none}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-cmp-vis{display:grid;grid-template-columns:1fr 1fr;gap:var(--sp-3);margin:0 0 var(--sp-3)}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-cmp-fig{margin:0;display:flex;flex-direction:column;gap:var(--sp-1);min-width:0}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-cmp-frame{width:100%;height:260px;border:1px solid var(--bd);border-radius:var(--r-md);background:#fff}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-cmp-fig figcaption{font-size:var(--t-xs);color:var(--mu)}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-lay-ob{width:min(620px,calc(100vw - 32px));max-width:none}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-lay{list-style:none;margin:var(--sp-2) 0 0;padding:0;max-height:60vh;overflow:auto;border:1px solid var(--bd);border-radius:var(--r-md)}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-lay-row{display:flex;align-items:center;gap:var(--sp-1);padding-top:var(--sp-1);padding-bottom:var(--sp-1);padding-right:var(--sp-2);border-top:1px solid var(--bd);font-size:var(--t-sm)}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-lay-row:first-child{border-top:0}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-lay-n{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--tx)}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-lay-off .st-lay-n{color:var(--mu);text-decoration:line-through}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-lay-b{flex:0 0 auto;min-width:32px;min-height:32px;padding:0 var(--sp-2);border:1px solid var(--bd);border-radius:var(--r-sm);background:none;color:var(--mu);font:inherit;font-size:var(--t-xs);cursor:pointer}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-lay-b:hover:not(:disabled){color:var(--tx);background:var(--s2)}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-lay-b:disabled{opacity:.35;cursor:default}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-cmp-pick{display:flex;flex-direction:column;gap:var(--sp-2)}
@media (max-width:600px){:root:not(#_a):not(#_b):not(#_c) #ovr .st-cmp-vis{grid-template-columns:1fr}:root:not(#_a):not(#_b):not(#_c) #ovr .st-cmp-frame{height:200px}}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-cmp-n{margin:0 0 var(--sp-2);font-size:var(--t-sm);color:var(--mu)}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-diff{list-style:none;margin:0;padding:var(--sp-2) 0;max-height:60vh;overflow:auto;border:1px solid var(--bd);border-radius:var(--r-md);background:var(--s1);font-family:var(--mn);font-size:var(--t-xs);line-height:1.55}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-diff li{display:flex;gap:var(--sp-2);padding:0 var(--sp-3);white-space:pre-wrap;overflow-wrap:anywhere}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-diff code{font:inherit;color:inherit;background:none;padding:0}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-d-m{flex:0 0 1ch;user-select:none}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-d-add{background:color-mix(in srgb,var(--grn) 14%,transparent);color:var(--tx)}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-d-del{background:color-mix(in srgb,var(--red) 14%,transparent);color:var(--tx)}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-d-ctx{color:var(--mu)}
:root:not(#_a):not(#_b):not(#_c) #ovr .st-d-more{color:var(--mu);font-style:italic}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-sys{position:relative;display:flex;align-items:center;gap:var(--sp-2);padding-left:18px;font-family:var(--mn);font-size:var(--t-sm);color:var(--mu)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-sys::before{content:"";position:absolute;left:4px;top:.62em;width:6px;height:6px;border-radius:50%;background:var(--dim)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-restore,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tocode,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-cmp{margin-left:auto;min-height:26px;padding:0 var(--sp-2);border:1px solid var(--bd);border-radius:var(--r-sm);background:none;color:var(--mu);font:inherit;font-family:var(--fn);font-size:var(--t-xs);cursor:pointer}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-restore:hover,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-tocode:hover,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-cmp:hover{color:var(--tx);background:var(--s2)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-box{flex:none;display:flex!important;flex-direction:column;gap:0!important;margin:0 var(--sp-4) var(--sp-4)!important;padding:var(--sp-3) var(--sp-3) var(--sp-2)!important;border:1px solid var(--bd);border-radius:var(--r-lg);background:var(--s1)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx:not(.st-open) .st-box{margin-bottom:var(--sp-4)!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-box textarea{width:100%;box-sizing:border-box;min-height:44px;max-height:180px;padding:var(--sp-1) var(--sp-1)!important;border:0!important;background:none!important;color:var(--tx);font:inherit;font-size:var(--t-md);resize:none;box-shadow:none!important;outline:none}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-box-row{display:flex;align-items:center;gap:var(--sp-2);margin-top:var(--sp-2)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-box-row select{min-height:30px;max-width:220px;padding:0 var(--sp-2)!important;border:0!important;border-radius:var(--r-sm);background:none!important;color:var(--mu)!important;font:inherit;font-size:var(--t-sm)!important;box-shadow:none!important;appearance:none;-webkit-appearance:none;cursor:pointer}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-box-row select:hover{background:var(--s2);color:var(--tx)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-send{margin-left:auto}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx #studio-rb{box-sizing:border-box;height:48px!important;min-height:48px!important}
@media (min-width:761px){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx #studio-rb .rb-tabs{display:none!important}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx #studio-rb{justify-content:flex-end}}
@media (max-width:760px){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-seg{display:none!important}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .studio-bar{height:auto!important;min-height:56px!important;flex-wrap:nowrap;padding:var(--sp-2) var(--sp-3)!important}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .studio-bar .dev-bar-l{flex:0 1 auto!important;width:auto!important;min-width:0}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-bar-r{margin-left:auto}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .studio-canvas.st-tx .st-log{padding:var(--sp-4) var(--sp-4) var(--sp-3)}}
/* Script as a transcript (Dec 10): one centred column; the result is a panel. */
/* On a computer. A phone keeps its own Build / Preview switch (the phone layout differs on purpose). */
@media (min-width:721px){
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx:not(.dev-tx-open) > .dev-split,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx:not(.dev-tx-open) > .dev-preview{display:none!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx:not(.dev-tx-open) > .dev-chat-pane{flex:1 1 auto!important;width:auto!important;max-width:none!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx:not(.dev-tx-open) .dev-chat-pane > :not(.build-bar){width:100%;max-width:820px;margin-left:auto!important;margin-right:auto!important}
}
@media (max-width:720px){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-seg,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-x{display:none!important}}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-chat-pane > *{box-sizing:border-box}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-seg{display:flex;gap:2px;padding:2px;margin-right:var(--sp-2);border:1px solid var(--bd);border-radius:var(--r-md);background:var(--s1)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-b{min-height:30px;padding:0 var(--sp-3);border:0;border-radius:var(--r-sm);background:none;color:var(--mu);font:inherit;font-size:var(--t-sm);cursor:pointer}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-b:hover{color:var(--tx);background:var(--s2)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-b[aria-pressed="true"]{color:var(--tx);background:var(--s3)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-b:focus-visible,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-x:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-log{gap:var(--sp-3)!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-msg-u{align-self:stretch!important;max-width:none!important;margin:var(--sp-2) 0 0!important;padding:var(--sp-3) var(--sp-4) var(--sp-3) calc(var(--sp-4) + 16px)!important;position:relative;border:1px solid var(--bd)!important;border-radius:var(--r-md)!important;background:var(--s1)!important;color:var(--tx)!important;white-space:pre-wrap}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-msg-u::before{content:"›";position:absolute;left:var(--sp-4);top:var(--sp-3);color:var(--accent);font-family:var(--mn);font-weight:600}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-msg-sys{position:relative;margin:0!important;padding:0 0 0 18px!important;background:none!important;border:0!important;font-family:var(--mn)!important;font-size:var(--t-sm)!important;line-height:1.55;color:var(--mu)!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-msg-sys::before{content:"";position:absolute;left:4px;top:.62em;width:6px;height:6px;border-radius:50%;background:var(--dim)}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-msg-ai{max-width:none!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-row{display:flex;flex-wrap:nowrap;align-items:center;gap:2px;min-width:0;flex:1 1 auto;margin-left:var(--sp-1);overflow-x:auto;scrollbar-width:none}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-row::-webkit-scrollbar{display:none}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-row select{flex:none;max-width:none!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dvi-l{min-width:0;flex:1 1 auto;flex-wrap:nowrap}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-row select{appearance:none;-webkit-appearance:none;min-height:30px;max-width:240px;padding:0 var(--sp-2)!important;border:0!important;border-radius:var(--r-sm)!important;background:none!important;color:var(--mu)!important;font:inherit;font-size:var(--t-sm)!important;cursor:pointer;box-shadow:none!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-row select{min-width:0!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-row select:hover{color:var(--tx)!important;background:var(--s2)!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-row select:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-ai-txt ul,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-ai-txt ol{margin:var(--sp-2) 0;padding-left:1.4em}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-x{display:grid;place-items:center}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx #dev-new{display:none!important}
/* One bar height across the page (owner, Dec 11: the bars sat too tall): AMV's
   top bar, the session header and the result panel's bar are all 48px, so
   their lines meet. */
:root:not(#_a):not(#_b):not(#_c) body.ws-on #anav{height:48px!important;min-height:48px!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-bar{box-sizing:border-box;height:48px!important;min-height:48px!important;padding-top:0!important;padding-bottom:0!important;align-items:center}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx #dev-rb{box-sizing:border-box;height:48px!important;min-height:48px!important}
@media (min-width:721px){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx #dev-rb .rb-tabs{display:none!important}:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx #dev-rb{justify-content:flex-end}}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-act{display:inline-grid;place-items:center;width:34px;height:34px;margin-left:2px;border-radius:var(--r-sm)}
@media (pointer:coarse){:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-b,:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .dev-shell.dev-tx .dev-tx-row select{min-height:44px}}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .bld-sv .dsn-wrap{flex:1;min-height:100%;justify-content:flex-start!important;padding-bottom:var(--sp-5)!important}
:root:not(#_a):not(#_b):not(#_c) body.ws-on #vc .bld-sv .dsn-wrap > .build-head{margin:auto 0!important}
.ws-q input,.ws-q input:focus{min-height:0!important;height:38px;padding:0!important;border:0!important;border-radius:0!important;background:none!important;box-shadow:none!important}
@media (max-width:720px){
  #ws-side{position:fixed;top:var(--nav-h);bottom:0;left:0;z-index:60;width:min(300px,86vw);min-width:0;transform:translateX(-102%);transition:transform .2s var(--ease);box-shadow:var(--sh-lg)}
  body.ws-side-open #ws-side{transform:none}
  body.ws-side-cl #ws-side{display:flex!important}
  .ws-lib{padding:var(--sp-4) var(--sp-4) var(--sp-8)}
  .ws-grid{grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:var(--sp-4)}
  .ws-nav-i,.ws-rec-i{min-height:44px}
  .ws-rec-m,.ws-card-m{width:44px;height:44px}
  .ws-seg-b{width:44px;height:40px}
  .ws-sel select,.ws-new{min-height:44px}
  .nav-crumb-sep{display:none}
}
@media (prefers-reduced-motion:reduce){#ws-side,.ws-thumb{transition:none}}
`;
    document.head.appendChild(st);
  }
})();
