/* AMV'S OWN MENU FOR A <select> (owner, Dec 11: "the popups where you select
   your model or settings should look like AMV, not the main MacBook thing").

   Published as select-menu.js and fetched the first time somebody presses a
   select on a computer (the page's hook is _selMenuHook in 05-ui-blocks.js).
   The <select> stays in the page as it is - its value, its label, its form,
   its keyboard behaviour while closed and its change event - and only the
   list that opens is AMV's: the chosen option ticked, disabled ones dimmed,
   groups headed, arrows / Home / End / type-ahead to move, Enter or Space to
   choose, Escape or Tab to close. A phone keeps the system picker, which is
   the better control there. Built with DOM calls; option text is text. */
(function(){
  'use strict';
  let open = null;

  function close(focusBack){
    if(!open) return;
    const { menu, sel, off } = open;
    open = null; off(); menu.remove();
    sel.setAttribute('aria-expanded', 'false');
    if(focusBack) try{ sel.focus({ preventScroll: true }); }catch(e){}
  }

  function choose(sel, idx){
    const changed = sel.selectedIndex !== idx;
    sel.selectedIndex = idx;
    close(true);
    if(changed){
      sel.dispatchEvent(new Event('input', { bubbles: true }));
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  function show(sel){
    if(open && open.sel === sel){ close(true); return; }
    close(false);
    if(sel.disabled || !sel.options.length) return;
    const menu = document.createElement('div');
    menu.className = 'amv-sel'; menu.setAttribute('role', 'listbox');
    const name = sel.getAttribute('aria-label') || (sel.labels && sel.labels[0] && sel.labels[0].textContent) || '';
    if(name) menu.setAttribute('aria-label', name.trim());
    const items = [];
    const add = (o) => {
      const it = document.createElement('div');
      it.className = 'amv-sel-i' + (o.disabled ? ' off' : '') + (o.selected ? ' on' : '');
      it.setAttribute('role', 'option'); it.setAttribute('aria-selected', o.selected ? 'true' : 'false');
      if(o.disabled) it.setAttribute('aria-disabled', 'true');
      it.id = 'amv-sel-' + items.length;
      const tick = document.createElement('span'); tick.className = 'amv-sel-k'; tick.setAttribute('aria-hidden', 'true'); tick.textContent = o.selected ? '✓' : '';
      const t = document.createElement('span'); t.className = 'amv-sel-t'; t.textContent = o.text;
      it.append(tick, t);
      const idx = o.index;
      it.addEventListener('mousedown', (e) => e.preventDefault());
      it.addEventListener('click', () => { if(!o.disabled) choose(sel, idx); });
      it.addEventListener('mousemove', () => mark(items.indexOf(it)));
      items.push(it); menu.appendChild(it);
    };
    [...sel.children].forEach(c => {
      if(c.tagName === 'OPTGROUP'){
        const h = document.createElement('div'); h.className = 'amv-sel-g'; h.setAttribute('role', 'presentation'); h.textContent = c.label;
        menu.appendChild(h); [...c.children].forEach(add);
      } else if(c.tagName === 'OPTION' && !c.hidden) add(c);
    });
    document.body.appendChild(menu);
    /* Under the select, at least as wide as it, kept on screen; above it when
       there is more room there. */
    const r = sel.getBoundingClientRect();
    menu.style.minWidth = Math.round(r.width) + 'px';
    const h = Math.min(menu.scrollHeight, 360), below = innerHeight - r.bottom - 8, above = r.top - 8;
    const up = below < h && above > below;
    menu.style.maxHeight = Math.max(120, Math.min(360, up ? above : below)) + 'px';
    menu.style.left = Math.max(8, Math.min(r.left, innerWidth - menu.offsetWidth - 8)) + 'px';
    menu.style.top = (up ? Math.max(8, r.top - menu.offsetHeight - 4) : r.bottom + 4) + 'px';
    let at = -1;
    function mark(i){
      if(i < 0 || i >= items.length) return;
      if(at >= 0) items[at].classList.remove('cur');
      at = i; items[i].classList.add('cur'); menu.setAttribute('aria-activedescendant', items[i].id);
      const it = items[i], top = it.offsetTop, bot = top + it.offsetHeight;
      if(top < menu.scrollTop) menu.scrollTop = top; else if(bot > menu.scrollTop + menu.clientHeight) menu.scrollTop = bot - menu.clientHeight;
    }
    const step = (from, d) => { for(let i = from + d; i >= 0 && i < items.length; i += d) if(!items[i].classList.contains('off')) return i; return from; };
    mark(Math.max(0, items.findIndex(x => x.classList.contains('on'))));
    let typed = '', typedAt = 0;
    const key = (e) => {
      if(e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); close(true); return; }
      if(e.key === 'Tab'){ close(false); return; }
      if(e.key === 'ArrowDown'){ e.preventDefault(); mark(step(at, 1)); return; }
      if(e.key === 'ArrowUp'){ e.preventDefault(); mark(step(at, -1)); return; }
      if(e.key === 'Home'){ e.preventDefault(); mark(step(-1, 1)); return; }
      if(e.key === 'End'){ e.preventDefault(); mark(step(items.length, -1)); return; }
      if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); if(at >= 0 && !items[at].classList.contains('off')) items[at].click(); return; }
      if(e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey){
        const now = Date.now(); typed = (now - typedAt > 700 ? '' : typed) + e.key.toLowerCase(); typedAt = now;
        const i = items.findIndex(x => !x.classList.contains('off') && x.textContent.trim().toLowerCase().startsWith(typed));
        if(i >= 0) mark(i);
      }
    };
    const out = (e) => { if(!menu.contains(e.target) && e.target !== sel) close(false); };
    const away = () => close(false);
    document.addEventListener('keydown', key, true);
    document.addEventListener('mousedown', out, true);
    window.addEventListener('resize', away);
    window.addEventListener('scroll', (e) => { if(!menu.contains(e.target)) away(); }, { capture: true, once: true });
    open = { menu, sel, off: () => { document.removeEventListener('keydown', key, true); document.removeEventListener('mousedown', out, true); window.removeEventListener('resize', away); } };
    sel.setAttribute('aria-expanded', 'true');
    try{ sel.focus({ preventScroll: true }); }catch(e){}
  }

  /* Its look, with AMV's tokens, in light and dark. */
  if(!document.getElementById('amv-sel-css')){
    const st = document.createElement('style'); st.id = 'amv-sel-css';
    st.textContent = '.amv-sel{position:fixed;z-index:10050;box-sizing:border-box;max-width:min(420px,calc(100vw - 16px));overflow-y:auto;padding:4px;'
      + 'background:var(--s1);border:1px solid var(--bd);border-radius:var(--r-md);box-shadow:var(--sh-lg);font:inherit;font-size:var(--t-sm);color:var(--tx);overscroll-behavior:contain}'
      + '.amv-sel-i{display:flex;align-items:center;gap:8px;min-height:32px;padding:0 10px 0 6px;border-radius:var(--r-sm);cursor:pointer;white-space:nowrap}'
      + '.amv-sel-i.cur{background:var(--s3)}.amv-sel-i.off{color:var(--dim);cursor:default}'
      + '.amv-sel-k{flex:none;width:16px;text-align:center;color:var(--accent);font-weight:600}'
      + '.amv-sel-t{overflow:hidden;text-overflow:ellipsis}'
      + '.amv-sel-g{padding:8px 10px 4px 28px;font-size:var(--t-xs);font-weight:600;color:var(--dim)}'
      + '@media (forced-colors:active){.amv-sel-i.cur{outline:2px solid Highlight}}';
    document.head.appendChild(st);
  }

  window._selMenuOpen = show;
  window._selMenuKey = (sel, e) => {
    /* Closed and focused: Space, Enter and Alt+Down open the list, as the
       system's does; plain arrows keep changing the value in place. */
    if(open) return;
    if(e.key === ' ' || e.key === 'Enter' || (e.altKey && e.key === 'ArrowDown')){ e.preventDefault(); show(sel); }
  };
})();
