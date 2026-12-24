/* ════════════════════════════════════════════════════════════════
   USAGE, ONE SMALL MARK BESIDE THE BOX (owner, Dec 15: "a very, very small
   button - when you click on it, you see how much usage you have, and when
   it resets"). Fetched when the page is idle, so the page itself does not
   grow.

   A ring beside the box you type in - in chat, Coding and Studio - filled by
   how much of the nearest limit is used, and drawn in the text colour until
   it is nearly full. Pressed, a small panel lists every window the server
   counts for this account (the five hours, today, the plan's month), how far
   along each is, and when each one resets, with the full Usage screen one
   press away.

   Only the server's numbers are shown: with no account or no backend there
   is no meter to read, so there is no mark - not a ring showing a guess.
   ════════════════════════════════════════════════════════════════ */
;(function(){
  if (window._usageMarkOn) return; window._usageMarkOn = true;
  const NS = 'http://www.w3.org/2000/svg', C = 2 * Math.PI * 8;
  const tr = (s) => (typeof T === 'function' ? T(s) : s);
  const live = () => { try { return !!S.user && _usageServerOwned(); } catch (e) { return false; } };
  /* Every window the server reports, in the order a person thinks of them. */
  const windows = (d) => {
    const pct = (u, l) => l > 0 ? Math.min(100, Math.round((u / l) * 100)) : -1;
    if (!d || !d.day || !d.month) return [];
    return [
      { label: '5-hour window', pct: pct(d.window5h && d.window5h.used, d.window5h && d.window5h.limit), at: d.window5h && d.window5h.resetAt },
      { label: 'Today', pct: pct(d.day.used, d.day.limit), at: d.day.resetAt },
      { label: 'This month', pct: d.included ? d.included.pct : pct(d.month.used, d.month.limit), at: (d.included && d.included.resetAt) || d.month.resetAt },
    ].concat(apexRow(d)).filter(w => w.pct >= 0);
  };
  /* AMV Apex's week (owner, Dec 15: "Apex: 40 of 50 left this week"), from
     the counter the server reserves against. Said as what is LEFT, because
     that is the question somebody choosing an engine is asking. */
  const apexRow = (d) => {
    const a = d && d.apexWeek; if (!a || !(a.limit > 0)) return [];
    const left = Math.max(0, a.limit - (a.used || 0));
    return [{ label: 'AMV Apex', pct: Math.min(100, Math.round(((a.used || 0) / a.limit) * 100)), at: a.resetAt,
              note: tr('{0} of {1} left this week').split('{0}').join(left.toLocaleString(_loc())).split('{1}').join(a.limit.toLocaleString(_loc())) }];
  };
  window._apexLeftWords = () => { const r = apexRow(last()); return r.length ? r[0].note : ''; };
  /* _srvUsage is the page's top-level `let`: a script binding, never a window
     property (LESSONS 371), so it is read by name. */
  const last = () => { try { return typeof _srvUsage !== 'undefined' ? _srvUsage : null; } catch (e) { return null; } };
  /* When each resets, in the page's own language: "in 2 hours", then a date. */
  const resetWords = (at) => {
    const ms = (+at || 0) - Date.now(); if (!(+at)) return '';
    let lang = 'en'; try { const l = document.documentElement.lang; if (l && l !== 'auto') lang = l; } catch (e) {}
    try {
      /* A date takes "Resets {0}" ("Se restablece el ..."); a time from now
         ("in 2 hours", "dentro de 2 horas") its own sentence. */
      if (ms >= 864e5) return tr('Resets {0}').split('{0}').join(new Date(+at).toLocaleDateString(lang, { weekday: 'short', month: 'short', day: 'numeric' }));
      const f = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
      return tr('Starts over {0}').split('{0}').join(ms >= 36e5 ? f.format(Math.round(ms / 36e5), 'hour') : f.format(Math.max(1, Math.round(ms / 6e4)), 'minute'));
    } catch (e) { return ''; }
  };
  const at = (el, o) => { Object.entries(o).forEach(([k, v]) => el.setAttribute(k, v)); return el; };

  /* The ring: a faint track and an arc for the share used. */
  function make(){
    const b = document.createElement('button');
    at(b, { type: 'button', class: 'usage-mark', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-label': tr('Usage'), title: tr('Usage') });
    const g = at(document.createElementNS(NS, 'svg'), { width: '18', height: '18', viewBox: '0 0 20 20', 'aria-hidden': 'true' });
    g.append(at(document.createElementNS(NS, 'circle'), { cx: '10', cy: '10', r: '8', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', opacity: '.28' }),
             at(document.createElementNS(NS, 'circle'), { class: 'usage-arc', cx: '10', cy: '10', r: '8', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-dasharray': '0 ' + C, transform: 'rotate(-90 10 10)' }));
    b.appendChild(g);
    b.addEventListener('click', (e) => { e.stopPropagation(); toggle(b); });
    return b;
  }
  /* Beside the box: before the microphone in chat, before Send in Coding
     and Studio (its start screen and a design's own box). */
  const SPOTS = ['#voice-btn', '#dev-send', '.st-send', '.dsn-go'];
  function place(){
    const on = live();
    SPOTS.forEach(sel => document.querySelectorAll(sel).forEach(t => {
      const prev = t.previousElementSibling;
      const has = prev && prev.classList && prev.classList.contains('usage-mark');
      if (on && !has && t.parentNode) t.parentNode.insertBefore(make(), t);
      if (!on && has) prev.remove();
    }));
    /* The first ring asks the server; after that it follows the page's count.
       One that could not be read is asked for again after a pause, not each
       time something is drawn (the side bar's own does the same); a question
       already on its way is joined, never asked twice. */
    if (on) { if (last()) paint(last()); else if (_srvUsageP || Date.now() - _srvUsageTry > 30000) refresh(false); }
  }
  function paint(d){
    let top = null;
    try { top = d ? _usageBinding(d) : null; } catch (e) { top = null; }
    document.querySelectorAll('.usage-mark').forEach(b => {
      const p = top ? top.pct : 0;
      const arc = b.querySelector('.usage-arc'); if (arc) arc.setAttribute('stroke-dasharray', (C * p / 100).toFixed(2) + ' ' + C.toFixed(2));
      b.classList.toggle('near', p >= 80); b.classList.toggle('full', p >= 100);
      if (top) b.setAttribute('aria-label', tr('Usage') + ': ' + p + '%');
    });
  }
  let refreshing = null;
  function refresh(force){
    if (!live()) return Promise.resolve(null);
    if (!refreshing) refreshing = Promise.resolve(_srvUsageRefresh(force)).then(d => { refreshing = null; paint(d); return d; }, () => { refreshing = null; return null; });
    return refreshing;
  }

  /* The panel: each window, how far along, and when it resets. */
  let pop = null, popFor = null;
  function close(){ if (pop) { pop.remove(); pop = null; } if (popFor) { popFor.setAttribute('aria-expanded', 'false'); popFor = null; } }
  function toggle(b){
    if (pop && popFor === b) { close(); return; }
    close();
    popFor = b; b.setAttribute('aria-expanded', 'true');
    pop = document.createElement('div'); at(pop, { class: 'usage-pop', role: 'dialog', 'aria-label': tr('Usage') });
    const head = document.createElement('div'); head.className = 'usage-pop-h';
    const t = document.createElement('span'); t.textContent = tr('Plan usage');
    let plan = ''; try { plan = String((last() && last().plan) || loadStr('amv_plan') || 'free'); } catch (e) { plan = 'free'; }
    const pl = document.createElement('span'); pl.className = 'usage-pop-plan'; pl.textContent = plan.charAt(0).toUpperCase() + plan.slice(1);
    head.append(t, pl); pop.appendChild(head);
    const body = document.createElement('div'); body.className = 'usage-pop-b';
    const wait = document.createElement('p'); wait.className = 'usage-pop-note'; wait.textContent = tr('Checking…'); body.appendChild(wait);
    pop.appendChild(body);
    const all = document.createElement('button'); all.type = 'button'; all.className = 'usage-pop-all'; all.textContent = tr('See all usage');
    all.addEventListener('click', () => { close(); try { setTab('usage'); } catch (e) {} });
    pop.appendChild(all);
    document.body.appendChild(pop);
    const fill = (d) => {
      if (!pop) return;
      body.replaceChildren();
      const ws = windows(d);
      if (!ws.length) { const n = document.createElement('p'); n.className = 'usage-pop-note'; n.textContent = tr('Usage could not be read just now.'); body.appendChild(n); }
      ws.forEach(w => {
        const row = document.createElement('div'); row.className = 'usage-pop-row';
        const top = document.createElement('div'); top.className = 'usage-pop-top';
        const l = document.createElement('span'); l.textContent = tr(w.label);
        const r = document.createElement('span'); r.className = 'usage-pop-reset'; r.textContent = w.note || resetWords(w.at);
        const p = document.createElement('span'); p.className = 'usage-pop-pct'; p.textContent = w.note ? '' : w.pct + '%';
        top.append(l, r, p);
        const bar = document.createElement('div'); at(bar, { class: 'usage-pop-bar', role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(w.pct), 'aria-label': tr(w.label) });
        const f = document.createElement('div'); f.className = 'usage-pop-fill' + (w.pct >= 100 ? ' full' : w.pct >= 80 ? ' near' : ''); f.style.width = w.pct + '%';
        bar.appendChild(f); row.append(top, bar); body.appendChild(row);
      });
      place_();
    };
    /* Above the mark, inside the window. */
    const place_ = () => {
      if (!pop) return;
      const r = b.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
      pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, document.documentElement.dir === 'rtl' ? r.left : r.right - w)) + 'px';
      pop.style.top = (r.top - h - 8 >= 8 ? r.top - h - 8 : Math.min(innerHeight - h - 8, r.bottom + 8)) + 'px';
    };
    place_();
    /* What is known is shown at once, and brought up to date behind it - the
       panel never waits on the server to open (owner, Dec 15, queue 46). */
    if (last()) fill(last());
    refresh(true).then(d => fill(d || last()));
  }
  document.addEventListener('click', (e) => { if (pop && !pop.contains(e.target)) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && pop) { const b = popFor; close(); try { b && b.focus(); } catch (_) {} } });

  /* Kept beside the box as screens are drawn, and up to date after a reply
     (the server's count moves then) and when the tab comes back. */
  let q = 0;
  new MutationObserver(() => { if (!q) q = requestAnimationFrame(() => { q = 0; place(); }); }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(false); });
  /* The page refreshes its count after every reply; the ring follows it
     without asking the server again, and asks itself every few minutes. */
  setInterval(() => { if (!document.hidden && document.querySelector('.usage-mark')) paint(last()); }, 20000);
  setInterval(() => { if (!document.hidden && document.querySelector('.usage-mark')) refresh(false); }, 180000);

  const st = document.createElement('style'); st.id = 'usage-mark-css';
  st.textContent = `
.usage-mark{display:inline-grid;place-items:center;flex:none;width:32px;height:32px;padding:0;border:0;border-radius:50%;background:none;color:var(--tx);cursor:pointer}
.usage-mark:hover{background:var(--s2)}
.usage-mark:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.usage-mark.near{color:var(--gold)}.usage-mark.full{color:var(--red)}
.usage-pop{position:fixed;z-index:10001;width:min(320px,calc(100vw - 16px));padding:var(--sp-3) var(--sp-4) var(--sp-2);background:var(--s2);border:1px solid var(--bd);border-radius:var(--r-lg);box-shadow:var(--sh-lg);color:var(--tx);font-family:var(--fn)}
.usage-pop-h{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:var(--sp-3);font-size:var(--t-md);font-weight:500}
.usage-pop-plan{color:var(--mu);font-size:var(--t-sm);font-weight:500}
.usage-pop-row{margin-bottom:var(--sp-3)}
.usage-pop-top{display:flex;gap:var(--sp-2);align-items:baseline;font-size:var(--t-sm);margin-bottom:6px}
.usage-pop-top>span:first-child{font-weight:500}
.usage-pop-reset{flex:1;color:var(--mu)}
.usage-pop-pct{font-variant-numeric:tabular-nums}
.usage-pop-bar{height:4px;border-radius:2px;background:var(--s4);overflow:hidden}
.usage-pop-fill{height:100%;background:var(--accent)}.usage-pop-fill.near{background:var(--gold)}.usage-pop-fill.full{background:var(--red)}
.usage-pop-note{margin:0 0 var(--sp-3);color:var(--mu);font-size:var(--t-sm)}
.usage-pop-all{display:block;width:100%;margin-top:var(--sp-1);padding:var(--sp-2) 0;border:0;border-top:1px solid var(--bd);background:none;color:var(--tx);font:inherit;font-size:var(--t-sm);text-align:end;cursor:pointer}
.usage-pop-all:hover{color:var(--accent)}
@media (pointer:coarse){.usage-mark{width:44px;height:44px}.usage-pop-all{min-height:44px}}
#cib:has(.usage-mark){grid-template-columns:auto auto minmax(0,1fr) auto auto auto auto!important}
#cib .usage-mark{grid-column:5;grid-row:2}
#cib:has(.usage-mark) #voice-btn{grid-column:6}
#cib:has(.usage-mark) #voicemode-btn,#cib:has(.usage-mark) #snd{grid-column:7}
#cib.cib-tall .usage-mark{grid-row:3}
.dev-shell .dev-input-v2 .dvi-bar:has(.usage-mark){grid-template-columns:44px auto minmax(0,1fr) auto 44px!important}
.dev-shell .dev-input-v2 .dvi-bar .usage-mark{grid-column:4;grid-row:1}
.dev-shell .dev-input-v2 .dvi-bar:has(.usage-mark) .dev-send{grid-column:5!important}
`;
  document.head.appendChild(st);
  place();
})();
