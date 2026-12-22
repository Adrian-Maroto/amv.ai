/* ANSWER PIECES FETCHED WHEN AN ANSWER HOLDS ONE (owner, Dec 8: "graph
   productions, practice tests, flash cards ... like all these things").

   md() draws a flashcards or quiz block as a plain placeholder that already
   reads correctly - the cards or questions as a list - and _piecesHydrate here
   turns it into the real thing once this file arrives (_piecesLoad,
   05h-answer-view.js). Only somebody who is sent a deck or a test pays for
   this code, the way KaTeX is fetched only for a formula.

   SAFE BY CONSTRUCTION. Every word the model wrote goes in as textContent,
   never as markup, so a card that says "<img onerror=...>" shows those
   characters. The spec was already checked for shape and size in the page.

   PROGRESS SURVIVES A REDRAW. The chat is redrawn whenever a message arrives;
   where somebody was in a deck or a test is kept, keyed by the piece's own
   content, and put back. KEPT ACROSS A RELOAD (Build 26 audit A153, which
   reversed "reopening starts fresh"): positions only - never a card's text -
   in this account's own storage (saveStr scopes it per account), the last 100
   pieces, written when the page is hidden or closed. Start over and Shuffle
   are on every deck, so a kept place never traps anybody. */
(function(){
  const ST = window._PIECE_STATE || (window._PIECE_STATE = (() => {
    const m = new Map();
    try {
      const o = JSON.parse(loadStr('amv_piece_state') || '[]');
      if (Array.isArray(o)) for (const e of o.slice(-100)) {
        if (!Array.isArray(e) || typeof e[0] !== 'string' || !e[1] || typeof e[1] !== 'object') continue;
        const v = e[1], ints = (a) => Array.isArray(a) && a.every(n => Number.isInteger(n) && n >= 0);
        if (v.order && !ints(v.order)) continue;
        m.set(e[0], v);
      }
    } catch (e) { /* nothing kept, or unreadable: decks start at their first card */ }
    const save = () => { try { saveStr('amv_piece_state', JSON.stringify([...m].slice(-100))); } catch (e) {} };
    addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });
    return m;
  })());
  const keyOf = (s) => { let x = 0; for (let i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) | 0; return 'p' + (x >>> 0); };
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = String(text); return n; };
  const btn = (cls, text, label) => { const b = el('button', cls, text); b.type = 'button'; if (label) b.setAttribute('aria-label', label); return b; };
  const tr = (s) => (typeof T === 'function' ? T(s) : s);
  const fill = (s, ...v) => v.reduce((a, x, i) => a.replace('{' + i + '}', String(x)), tr(s));

  function css(){
    if (document.getElementById('pieces-css')) return;
    const st = document.createElement('style'); st.id = 'pieces-css';
    st.textContent = `
.pc{box-sizing:border-box;width:640px;max-width:100%;margin:var(--sp-3) 0;padding:var(--sp-4);border:1px solid var(--bd);border-radius:var(--r-lg);background:var(--s1)}
.pc-top{display:flex;align-items:center;gap:var(--sp-2);flex-wrap:wrap;margin-bottom:var(--sp-3)}
.pc-t{font-weight:600;font-size:var(--t-md);color:var(--tx);margin-inline-end:auto}
.pc-n{font-size:var(--t-sm);color:var(--mu);font-variant-numeric:tabular-nums}
.pc-b{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:34px;padding:0 12px;border:1px solid var(--bd);border-radius:var(--r-pill);background:var(--s2);color:var(--tx);font:inherit;font-size:var(--t-sm);cursor:pointer}
.pc-b:hover{background:var(--s3)}
.pc-b:focus-visible,.fc-card:focus-visible,.qz-opt:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.pc-b[disabled]{opacity:.45;cursor:default}
.pc-b.pc-pri{background:var(--accent);border-color:var(--accent);color:#fff}
.pc-ver{display:inline-flex;align-items:center;gap:var(--sp-1)}
.pc-row{display:flex;gap:var(--sp-2);flex-wrap:wrap;align-items:center;justify-content:center;margin-top:var(--sp-3)}
.pc-bar{height:4px;border-radius:2px;background:var(--s3);overflow:hidden;margin-bottom:var(--sp-3)}
.pc-bar i{display:block;height:100%;background:var(--accent);transition:width .2s var(--ease)}
.fc-card{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:var(--sp-2);width:100%;min-height:180px;padding:var(--sp-5);border:1px solid var(--bd);border-radius:var(--r-md);background:var(--bg);color:var(--tx);font:inherit;text-align:center;cursor:pointer}
.fc-side{font-size:var(--t-xs);color:var(--dim)}
.fc-text{font-size:var(--t-lg);line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere}
.fc-card.back{background:color-mix(in srgb,var(--accent) 6%,var(--bg))}
.fc-hint{font-size:var(--t-xs);color:var(--dim)}
.qz-q{font-size:var(--t-md);font-weight:500;color:var(--tx);margin:0 0 var(--sp-3);white-space:pre-wrap;overflow-wrap:anywhere}
.qz-opts{display:flex;flex-direction:column;gap:var(--sp-2)}
.qz-opt{display:flex;gap:var(--sp-3);align-items:flex-start;width:100%;min-height:44px;padding:10px 14px;border:1px solid var(--bd);border-radius:var(--r-md);background:var(--bg);color:var(--tx);font:inherit;text-align:start;cursor:pointer}
.qz-opt:hover:not([disabled]){border-color:var(--bdl)}
.qz-opt[disabled]{cursor:default}
.qz-l{flex:0 0 auto;width:22px;height:22px;border-radius:50%;border:1px solid var(--bdl);display:inline-flex;align-items:center;justify-content:center;font-size:var(--t-xs);color:var(--mu)}
.qz-opt.right{border-color:var(--grn);background:color-mix(in srgb,var(--grn) 10%,var(--bg))}
.qz-opt.right .qz-l{background:var(--grn);border-color:var(--grn);color:#fff}
.qz-opt.wrong{border-color:var(--red);background:color-mix(in srgb,var(--red) 10%,var(--bg))}
.qz-opt.wrong .qz-l{background:var(--red);border-color:var(--red);color:#fff}
.qz-why{margin:var(--sp-3) 0 0;padding:var(--sp-3);border-radius:var(--r-md);background:var(--s2);font-size:var(--t-sm);color:var(--tx);line-height:1.5}
.qz-why b{display:block;margin-bottom:2px}
.qz-score{font-family:var(--fdisplay);font-size:var(--t-2xl);font-weight:600;text-align:center;color:var(--tx)}
.qz-sub{text-align:center;color:var(--mu);font-size:var(--t-sm);margin-top:4px}
.qz-miss{margin:var(--sp-3) 0 0;padding-inline-start:1.2em;font-size:var(--t-sm);color:var(--tx)}
.qz-miss li{margin:0 0 var(--sp-2)}
.qz-miss span{display:block;color:var(--grn)}
.qz-src{display:flex;flex-direction:column;gap:2px;margin-top:var(--sp-2);padding-top:var(--sp-2);border-top:1px solid var(--bd)}
.qz-src-l{font-size:var(--t-xs);color:var(--mu)}
.qz-src-t{overflow-wrap:anywhere}
.qz-src-c{font-size:var(--t-xs);font-weight:600}
.qz-src-c.ok{color:var(--grn)}
.qz-src-c.no{color:var(--gold)}
.qz-topics{margin-top:var(--sp-4)}
.qz-th{font-size:var(--t-sm);font-weight:600;color:var(--tx);margin-bottom:var(--sp-2)}
.qz-tl{display:flex;flex-direction:column;gap:var(--sp-3)}
.qz-ti{display:grid;grid-template-columns:1fr;gap:3px;font-size:var(--t-sm);line-height:1.4}
.qz-tn{color:var(--tx);font-weight:500;overflow-wrap:anywhere}
.qz-ts{color:var(--mu)}
.qz-ti.weak .qz-ts{color:var(--gold)}
.qz-tm{display:block;height:4px;border-radius:var(--r-pill);background:var(--s3);overflow:hidden}
.qz-tm i{display:block;height:100%;background:var(--grn)}
.qz-ti.weak .qz-tm i{background:var(--gold)}
.gui-lazy.cht{box-sizing:border-box;width:640px;max-width:100%}
.pc-t-solo{margin:0 0 var(--sp-3)}
.mm-wrap{overflow-x:auto}
.mm-svg,.fl-svg,.gt-svg,.oc-svg,.seq-svg,.pc-cmap-svg{min-width:520px}
.pc-cmap-list{margin-top:var(--sp-2);font-size:var(--t-sm);color:var(--tx)}
.pc-cmap-list summary{cursor:pointer;color:var(--mu);padding:4px 0}
.pc-cmap-list ol{margin:var(--sp-1) 0 0;padding-inline-start:var(--sp-5);display:flex;flex-direction:column;gap:3px}
.pc-cmap-list b{font-weight:600}
.gl-ex{display:block;margin-top:2px;color:var(--dim)}
.gl-bar,.gl-back{margin-top:var(--sp-3)}
.ga-svg{display:block;width:100%;max-width:320px;margin:0 auto}
.vn-svg{display:block;width:100%;max-width:560px;margin:0 auto}
.hm-t{border-collapse:separate;border-spacing:2px;font-size:var(--t-sm);font-variant-numeric:tabular-nums}
.hm-t th{color:var(--mu);font-weight:500;padding:4px 8px;text-align:center}
.hm-t th.hm-r{text-align:end;white-space:nowrap}
.hm-t td{min-width:44px;padding:6px 8px;text-align:center;border-radius:4px;color:var(--tx)}
.rc-bar{justify-content:flex-start;gap:var(--sp-2);margin-bottom:var(--sp-3)}
.rc-h{margin:var(--sp-3) 0 var(--sp-2)}
.rc-ing{margin:0;padding-inline-start:1.2em;line-height:1.7}
.rc-ing b{font-variant-numeric:tabular-nums}
.rc-steps{margin:0;padding-inline-start:1.4em;line-height:1.6}
.rc-steps li{margin-bottom:var(--sp-2)}
.tl-list{list-style:none;margin:0;padding:0}
.tl-i{display:grid;grid-template-columns:96px 14px 1fr;gap:var(--sp-3);align-items:start;padding-bottom:var(--sp-4);position:relative}
.tl-i:not(:last-child)::after{content:"";position:absolute;inset-inline-start:calc(96px + var(--sp-3) + 6px);top:16px;bottom:0;width:2px;background:var(--bd)}
.tl-d{font-size:var(--t-sm);color:var(--mu);text-align:end;padding-top:1px;font-variant-numeric:tabular-nums}
.tl-dot{width:14px;height:14px;border-radius:50%;background:var(--accent);margin-top:3px;box-shadow:0 0 0 3px var(--s1)}
.tl-t{font-weight:600;color:var(--tx)}
.tl-x{font-size:var(--t-sm);color:var(--mu);margin-top:2px;line-height:1.5}
.gl-q{width:100%;margin-bottom:var(--sp-3)}
.pc-save{display:grid;max-width:100%}
.pc-save>*{grid-area:1/1}
.pc-save-img{width:100%;height:100%;opacity:0;-webkit-touch-callout:default;user-select:auto}
.pc-ls-for{font-size:var(--t-sm);color:var(--mu);margin-bottom:var(--sp-3)}
.pc-ls-f{padding:var(--sp-3) 0;border-top:1px solid var(--bd)}
.pc-ls-h{display:flex;align-items:center;gap:var(--sp-2);margin-bottom:var(--sp-2)}
.pc-ls-l{font-size:var(--t-xs);color:var(--mu);font-weight:600}
.pc-ls-n{font-size:var(--t-xs);color:var(--mu);font-variant-numeric:tabular-nums}
.pc-ls-n.over{color:var(--red);font-weight:600}
.pc-ls-c{margin-inline-start:auto;min-height:30px}
.pc-ls-t{white-space:pre-wrap;overflow-wrap:anywhere;color:var(--tx);line-height:1.55}
.pc-ls-ul{margin:0;padding-inline-start:1.2em;line-height:1.55;color:var(--tx)}
.pc-ls-tags{display:flex;flex-wrap:wrap;gap:6px}
.pc-ls-tag{padding:3px 10px;border:1px solid var(--bd);border-radius:var(--r-pill);font-size:var(--t-sm);color:var(--tx);background:var(--s2)}
.pc-ls-tag.over{border-color:var(--red);color:var(--red)}
.pc-ls-st{margin-top:var(--sp-2);padding:var(--sp-3);border-radius:var(--r-md);background:var(--s2);font-size:var(--t-sm);color:var(--tx)}
.pc-ls-st.ok{color:var(--grn)}
.pc-ls-st.over{border-inline-start:3px solid var(--red)}
.pc-ls-st.note{border-inline-start:3px solid var(--gold)}
.pc-ls-st ul{margin:var(--sp-1) 0 0;padding-inline-start:1.2em}
.gl-list{margin:0;max-height:420px;overflow:auto}
.gl-list dt{font-weight:600;color:var(--tx);margin-top:var(--sp-3)}
.gl-list dt:first-child{margin-top:0}
.gl-list dd{margin:2px 0 0;color:var(--mu);font-size:var(--t-sm);line-height:1.5}
.gl-none{color:var(--mu);font-size:var(--t-sm)}
.mt-grid{display:grid;grid-template-columns:1fr 1fr;gap:var(--sp-3)}
.mt-col{display:flex;flex-direction:column;gap:var(--sp-2)}
.qz-opt.mt-on{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent) inset}
.mt-status{margin:var(--sp-3) 0 0}
.cht-tools{justify-content:flex-start;margin-top:var(--sp-2)}
.cht-leg{display:flex;flex-wrap:wrap;gap:2px var(--sp-2);margin:0 0 var(--sp-2)}
.cht-leg-b{display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:2px 8px;border:0;border-radius:var(--r-sm);background:none;font:inherit;font-size:var(--t-sm);color:var(--tx);cursor:pointer}
.cht-leg-b:hover{background:var(--s2)}
.cht-leg-b:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.cht-leg-b[aria-pressed="false"]{color:var(--dim);text-decoration:line-through}
.cht-leg-b[aria-pressed="false"] .cht-leg-sw{opacity:.3}
.cht-leg-sw{flex:none;display:block}
.cht-leg-i{cursor:default}
.cht-leg-i:hover{background:none}
.cht-pars{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:var(--sp-2) var(--sp-4);margin-top:var(--sp-3)}
.cht-par{display:grid;grid-template-columns:1fr auto;align-items:center;gap:2px var(--sp-2);font-size:var(--t-sm);color:var(--mu)}
.cht-par input{grid-column:1/-1;width:100%;min-height:32px;accent-color:var(--accent)}
.cht-par-v{color:var(--tx);font-variant-numeric:tabular-nums}
@media (pointer:coarse){.cht-par input{min-height:44px}}
@media (max-width:560px){#cm .mr:not(.u) .mb>.cht>.cht-title{grid-column:1/-1;grid-row:1}#cm .mr:not(.u) .mb>.cht>.cht-read{grid-column:1/-1;grid-row:2;text-align:start;max-width:none;white-space:normal;margin:calc(-1 * var(--sp-2)) 0 var(--sp-3)}#cm .mr:not(.u) .mb>.cht>.cht-read:empty{display:none}}
@media (pointer:coarse){.cht-leg-b{min-height:44px}}
.ans-toc{display:flex;flex-direction:column;align-items:flex-start;gap:2px;margin:0 0 var(--sp-4);padding:var(--sp-3) var(--sp-4);border:1px solid var(--bd);border-radius:var(--r-md);background:var(--s1)}
.ans-toc-h{font-size:var(--t-xs);color:var(--dim);margin-bottom:var(--sp-1)}
.ans-toc-i{border:0;background:none;padding:4px 0;min-height:28px;font:inherit;font-size:var(--t-sm);color:var(--accent);text-align:start;cursor:pointer}
.ans-toc-i.sub{padding-inline-start:var(--sp-4);color:var(--mu)}
.ans-toc-i:hover{text-decoration:underline}
.ans-toc-i:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:var(--r-xs)}
@media (pointer:coarse){.ans-toc-i{min-height:44px}}
.cht-table{margin-top:var(--sp-2);border-collapse:collapse;font-size:var(--t-sm);font-variant-numeric:tabular-nums}
.cht-table th,.cht-table td{padding:4px 12px;border-bottom:1px solid var(--bd);text-align:start;color:var(--tx)}
.cht-table th{color:var(--mu);font-weight:500}
.cht-table caption{text-align:start;color:var(--mu);font-size:var(--t-xs);padding-bottom:4px}
.cht-box{width:100%}
.cht-box .cht-svg{display:block;width:100%;height:auto;overflow:visible}
.cht-svg:focus-visible{outline:2px solid var(--accent);outline-offset:3px;border-radius:4px}
.cht-read{min-height:1.4em;margin-top:var(--sp-1);font-size:var(--t-sm);color:var(--tx);font-variant-numeric:tabular-nums}
.cht-hint{font-size:var(--t-xs);color:var(--dim);margin-top:2px}
@media (prefers-reduced-motion:reduce){.pc-bar i{transition:none}}
@media (forced-colors:active){.qz-opt.right,.qz-opt.wrong{border-width:3px}}
`;
    document.head.appendChild(st);
  }

  /* ONE DECK, IN VERSIONS (Build 26 audit A152). "Add five harder ones" gave a
     second deck with no word that it was the first one revised, and every card
     already known had to be learnt again. Decks and tests with the same title
     in this chat are versions of one: each says which it is, leads back to the
     one before, and can be revised from here. */
  function versions(node){
    const kind = node.dataset.kind, title = (raw) => { try { return String(JSON.parse(raw).title || '').trim().toLowerCase(); } catch (e) { return ''; } };
    const mine = title(node.getAttribute('data-spec')), cm = node.closest('#cm');
    const all = mine && cm ? [...cm.querySelectorAll('[data-kind="' + kind + '"][data-spec]')].filter(n => title(n.getAttribute('data-spec')) === mine) : [node];
    return { all, at: all.indexOf(node) };
  }
  function versionBar(top, node, spec, name){
    const v = versions(node);
    if (v.all.length > 1) {
      const box = el('span', 'pc-ver'), back = btn('pc-b', '\u2039', tr('Previous version'));
      back.disabled = v.at === 0;
      back.onclick = () => { const p = v.all[v.at - 1]; p.scrollIntoView({ block: 'center' }); const f = p.querySelector('button:not([disabled])'); if (f) f.focus({ preventScroll: true }); };
      box.append(back, el('span', 'pc-n', fill('Version {0} of {1}', v.at + 1, v.all.length)));
      top.append(box);
    }
    const rev = btn('pc-b', tr('Revise'), tr('Revise') + ': ' + name);
    rev.onclick = () => { const b = document.getElementById('mta'); if (!b) return; b.value = fill('Revise “{0}” (keep the same title):', name) + ' '; b.dispatchEvent(new Event('input')); b.focus(); };
    top.append(rev);
    return v;
  }
  /* ── Flashcards ───────────────────────────────────────────────────────── */
  function flashcards(root, spec, key){
    const all = spec.cards.map((c, i) => ({ i, front: String(c.front), back: String(c.back) }));
    const before = versions(root), was = !ST.get(key) && before.at > 0 ? before.all[before.at - 1] : null;
    const s = ST.get(key) || { order: all.map(c => c.i), at: 0, back: false, known: [], round: 1 };
    let carried = 0;
    if (was) { /* The cards that did not change are still known; the new ones come first. */
      const o = ST.get(whereOf(was)), old = (_pieceSpec('flashcards', JSON.parse(was.getAttribute('data-spec'))) || {}).cards || [];
      const knew = new Set(((o && o.known) || []).filter(i => old[i]).map(i => old[i].front + '\u0001' + old[i].back));
      s.known = all.filter(c => knew.has(c.front + '\u0001' + c.back)).map(c => c.i); carried = s.known.length;
      if (carried) s.order = s.order.filter(i => !s.known.includes(i)).concat(s.known);
    }
    ST.set(key, s);
    root.textContent = '';
    root.className = 'gui-lazy pc fc';
    root.setAttribute('role', 'group');
    root.setAttribute('aria-label', spec.title ? String(spec.title) : tr('Flashcards'));
    const top = el('div', 'pc-top');
    top.append(el('div', 'pc-t', spec.title || tr('Flashcards')));
    const count = el('span', 'pc-n'); count.setAttribute('aria-live', 'polite');
    const shuffle = btn('pc-b', tr('Shuffle'));
    const dl = btn('pc-b', tr('Download'), tr('Download the cards as a CSV file (Anki and Quizlet import it)'));
    top.append(count, shuffle, dl);
    versionBar(top, root, spec, String(spec.title || tr('Flashcards')));
    const bar = el('div', 'pc-bar'); const barI = el('i'); bar.append(barI);
    const card = btn('fc-card');
    const side = el('span', 'fc-side'), text = el('span', 'fc-text'), hint = el('span', 'fc-hint');
    card.append(side, text, hint);
    const row = el('div', 'pc-row');
    const prev = btn('pc-b', '←', tr('Previous card')), again = btn('pc-b', tr('Again')), got = btn('pc-b pc-pri', tr('Got it')), next = btn('pc-b', '→', tr('Next card'));
    row.append(prev, again, got, next);
    const end = el('div', 'fc-end');
    root.append(top, bar, card, row, end);
    if (carried) root.insertBefore(el('p', 'pc-n', fill('{0} cards you already knew are still marked, and the rest come first.', carried)), bar);

    const cur = () => all[s.order[s.at]];
    function draw(){
      end.textContent = '';
      const done = s.at >= s.order.length;
      card.hidden = row.hidden = done;
      bar.hidden = false;
      const knownHere = s.order.filter(i => s.known.includes(i)).length;
      barI.style.width = Math.round(100 * Math.min(s.at, s.order.length) / s.order.length) + '%';
      if (done) {
        count.textContent = fill('You knew {0} of {1}', knownHere, s.order.length);
        const left = s.order.filter(i => !s.known.includes(i));
        const r = el('div', 'pc-row');
        if (left.length) { const rev = btn('pc-b pc-pri', fill('Review the {0} again', left.length)); rev.onclick = () => { s.order = left; s.at = 0; s.back = false; s.round++; draw(); card.focus(); }; r.append(rev); }
        const restart = btn('pc-b', tr('Start over')); restart.onclick = () => { s.order = all.map(c => c.i); s.at = 0; s.back = false; s.known = []; s.round = 1; draw(); card.focus(); };
        r.append(restart); end.append(r);
        return;
      }
      const c = cur();
      count.textContent = fill('Card {0} of {1}', s.at + 1, s.order.length);
      card.classList.toggle('back', s.back);
      side.textContent = s.back ? tr('Answer') : tr('Question');
      text.textContent = s.back ? c.back : c.front;
      hint.textContent = s.back ? '' : tr('Click or press Space to flip');
      card.setAttribute('aria-label', (s.back ? tr('Answer') : tr('Question')) + ': ' + (s.back ? c.back : c.front));
      prev.disabled = s.at === 0;
    }
    const move = (d) => { s.at = Math.max(0, Math.min(s.order.length, s.at + d)); s.back = false; draw(); };
    card.onclick = () => { s.back = !s.back; draw(); };
    prev.onclick = () => move(-1);
    next.onclick = () => move(1);
    got.onclick = () => { const c = cur(); if (c && !s.known.includes(c.i)) s.known.push(c.i); move(1); };
    again.onclick = () => { const c = cur(); if (c) s.known = s.known.filter(i => i !== c.i); move(1); };
    shuffle.onclick = () => { for (let i = s.order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [s.order[i], s.order[j]] = [s.order[j], s.order[i]]; } s.at = 0; s.back = false; draw(); };
    dl.onclick = () => {
      const q = (v) => '"' + String(v).replace(/"/g, '""') + '"';
      const csv = all.map(c => q(c.front) + ',' + q(c.back)).join('\r\n') + '\r\n';
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
      a.download = (String(spec.title || 'flashcards').replace(/[^\p{L}\p{N} _-]+/gu, '').trim().slice(0, 60) || 'flashcards') + '.csv';
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    root.addEventListener('keydown', (e) => {
      if (e.target.closest('input,textarea')) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); move(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); move(-1); }
    });
    draw();
  }

  /* The topic record: { t: { lowercased topic: { n, r, a, at } } }, the 300
     most recently answered kept. */
  const TOPIC_KEY = 'amv_quiz_topics';
  function topicRecord(){ try { const d = JSON.parse(loadStr(TOPIC_KEY) || '{}'); return d && typeof d.t === 'object' && d.t ? d : { t: {} }; } catch (e) { return { t: {} }; } }
  function topicSave(topic, right){
    if (!topic) return;
    const d = topicRecord(), k = topic.toLowerCase(), t = d.t[k] || { n: topic, r: 0, a: 0 };
    t.a++; if (right) t.r++; t.at = Date.now(); d.t[k] = t;
    const keys = Object.keys(d.t);
    if (keys.length > 300) keys.sort((x, y) => (d.t[x].at || 0) - (d.t[y].at || 0)).slice(0, keys.length - 300).forEach(x => delete d.t[x]);
    try { saveStr(TOPIC_KEY, JSON.stringify(d)); } catch (e) { console.warn('[AMV] the topic record could not be saved', e); }
  }

  /* ── Practice test ────────────────────────────────────────────────────── */
  function quiz(root, spec, key){
    const qs = spec.questions.map((q, i) => ({ i, q: String(q.q), choices: q.choices.map(String), answer: q.answer, why: q.explain ? String(q.explain) : '', topic: q.topic ? String(q.topic) : '', source: q.source ? String(q.source) : '' }));
    const s = ST.get(key) || { order: qs.map(q => q.i), at: 0, picked: {}, };
    ST.set(key, s);
    root.textContent = '';
    root.className = 'gui-lazy pc qz';
    root.setAttribute('role', 'group');
    root.setAttribute('aria-label', spec.title ? String(spec.title) : tr('Practice test'));
    const top = el('div', 'pc-top');
    top.append(el('div', 'pc-t', spec.title || tr('Practice test')));
    const count = el('span', 'pc-n'); count.setAttribute('aria-live', 'polite');
    top.append(count);
    versionBar(top, root, spec, String(spec.title || tr('Practice test')));
    const bar = el('div', 'pc-bar'); const barI = el('i'); bar.append(barI);
    const body = el('div', 'qz-body');
    root.append(top, bar, body);
    const score = () => s.order.filter(i => s.picked[i] === qs[i].answer).length;

    /* WHERE THE ANSWER IS (DETAILS 329). A question asked from somebody's notes
       or a file carries its source - a page or a section and a few exact
       words. The words are looked for in what was shared in this chat, and
       found or not found is said; a PDF's text is not here to check, so
       there nothing is claimed either way. */
    function sourceNote(src){
      const box = el('div', 'qz-src');
      box.append(el('span', 'qz-src-l', tr('Where it is in your material')), el('span', 'qz-src-t', src));
      const quote = (src.match(/[“"‘']([^“”"‘’']{12,})[”"’']/) || [])[1];
      const norm = (t) => String(t).toLowerCase().replace(/\s+/g, ' ').trim();
      const msgs = (typeof getMsgs === 'function' ? getMsgs() : []).filter(m => m && m.r === 'u');
      const shared = msgs.filter(m => typeof m.c === 'string' && /^\[File: /.test(m.c)).map(m => norm(m.c)).join('\n');
      /* A PDF or a picture in the chat is text this page cannot search, so a
         quote missing from the rest is not called missing. */
      const opaque = msgs.some(m => Array.isArray(m.c) && m.c.some(b => b && (b.type === 'document' || b.type === 'image')));
      if (quote && shared) {
        const found = shared.includes(norm(quote));
        if (found || !opaque) box.append(el('span', 'qz-src-c ' + (found ? 'ok' : 'no'), found ? tr('Found in what you shared') : tr('Not found in what you shared - check it')));
      }
      return box;
    }

    /* WHICH TOPICS ARE WEAK (DETAILS 330). Every answer to a question with a
       topic is counted on this device, for this account (saveStr scopes the
       key), across every quiz - so the results can say what keeps going wrong,
       not only what went wrong this time. */
    function byTopic(){
      const now = new Map();
      /* One topic however it is capitalised - the record is kept that way too. */
      qs.forEach(q => { if (!q.topic || s.picked[q.i] == null) return; const k = q.topic.toLowerCase(), t = now.get(k) || { name: q.topic, r: 0, a: 0 }; t.a++; if (s.picked[q.i] === q.answer) t.r++; now.set(k, t); });
      if (!now.size) return null;
      const rec = topicRecord().t;
      const rows = [...now].map(([k, t]) => { const all = rec[k] || { r: t.r, a: t.a }; return { name: t.name, t, all, weak: all.a >= 2 ? all.r / all.a < 0.7 : t.r < t.a }; })
        .sort((x, y) => x.t.r / x.t.a - y.t.r / y.t.a || x.all.r / x.all.a - y.all.r / y.all.a);
      const box = el('div', 'qz-topics');
      box.append(el('div', 'qz-th', tr('By topic')));
      /* Not a ul: the chat's own list styling would take it over. */
      const ul = el('div', 'qz-tl'); ul.setAttribute('role', 'list');
      rows.forEach(r => {
        const li = el('div', r.weak ? 'qz-ti weak' : 'qz-ti'); li.setAttribute('role', 'listitem');
        const pct = Math.round(100 * r.all.r / r.all.a);
        li.append(el('span', 'qz-tn', r.name),
          el('span', 'qz-ts', fill('{0} of {1} this time', r.t.r, r.t.a) + ' · ' + fill('{0}% right over time ({1} answered)', pct, r.all.a) + (r.weak ? ' · ' + tr('Needs work') : '')));
        const m = el('span', 'qz-tm'); const mi = el('i'); mi.style.width = pct + '%'; m.append(mi); li.append(m);
        ul.append(li);
      });
      box.append(ul);
      const row = el('div', 'pc-row');
      const weak = rows.filter(r => r.weak).map(r => r.name);
      if (weak.length) {
        const go = btn('pc-b pc-pri', tr('Quiz me on my weak topics'));
        go.onclick = () => { const b = document.getElementById('mta'); if (b && typeof sendMsg === 'function') { b.value = tr('Quiz me again on the topics I keep getting wrong:') + ' ' + weak.join(', '); sendMsg(); } };
        row.append(go);
      }
      const forget = btn('pc-b', tr('Forget my topic record'));
      let armed = false;
      forget.onclick = () => {
        if (!armed) { armed = true; forget.textContent = tr('Press again to forget it'); return; }
        try { saveStr(TOPIC_KEY, ''); } catch (e) { console.warn('[AMV] the topic record could not be cleared', e); }
        forget.disabled = true; forget.textContent = tr('Forgotten');
      };
      row.append(forget); box.append(row);
      return box;
    }

    function draw(focusFirst){
      body.textContent = '';
      barI.style.width = Math.round(100 * s.at / s.order.length) + '%';
      if (s.at >= s.order.length) return results();
      const q = qs[s.order[s.at]], picked = s.picked[q.i];
      count.textContent = fill('Question {0} of {1}', s.at + 1, s.order.length);
      const qid = 'qz-' + key + '-' + q.i;
      const h = el('p', 'qz-q', q.q); h.id = qid;
      const opts = el('div', 'qz-opts'); opts.setAttribute('role', 'group'); opts.setAttribute('aria-labelledby', qid);
      q.choices.forEach((c, k) => {
        const o = btn('qz-opt');
        o.append(el('span', 'qz-l', String.fromCharCode(65 + k)), el('span', '', c));
        if (picked != null) {
          o.disabled = true;
          if (k === q.answer) o.classList.add('right');
          else if (k === picked) o.classList.add('wrong');
          if (k === q.answer) o.setAttribute('aria-label', c + ' - ' + tr('Correct answer'));
          else if (k === picked) o.setAttribute('aria-label', c + ' - ' + tr('Your answer, not correct'));
        }
        o.onclick = () => { if (s.picked[q.i] != null) return; s.picked[q.i] = k; topicSave(q.topic, k === q.answer); draw(); const n = body.querySelector('.qz-next'); if (n) n.focus(); };
        opts.append(o);
      });
      body.append(h, opts);
      if (picked != null) {
        const ok = picked === q.answer;
        const why = el('div', 'qz-why'); why.setAttribute('role', 'status');
        why.append(el('b', '', ok ? tr('Correct.') : fill('Not quite - the answer is {0}.', String.fromCharCode(65 + q.answer))));
        if (q.why) why.append(el('span', '', q.why));
        if (q.source) why.append(sourceNote(q.source));
        const r = el('div', 'pc-row');
        const n = btn('pc-b pc-pri qz-next', s.at + 1 < s.order.length ? tr('Next question') : tr('See my score'));
        n.onclick = () => { s.at++; draw(true); };
        r.append(n); body.append(why, r);
      }
      if (focusFirst) { const f = body.querySelector('.qz-opt:not([disabled])'); if (f) f.focus(); }
    }
    function results(){
      const n = score(), total = s.order.length, missed = s.order.filter(i => s.picked[i] !== qs[i].answer);
      count.textContent = tr('Finished');
      barI.style.width = '100%';
      body.append(el('div', 'qz-score', n + ' / ' + total), el('div', 'qz-sub', fill('{0}% correct', Math.round(100 * n / total))));
      const tops = byTopic();
      if (tops) body.append(tops);
      if (missed.length) {
        const ul = el('ol', 'qz-miss');
        missed.forEach(i => { const li = el('li', '', qs[i].q); li.append(el('span', '', tr('Answer:') + ' ' + qs[i].choices[qs[i].answer])); ul.append(li); });
        body.append(ul);
      }
      const r = el('div', 'pc-row');
      if (missed.length) {
        const again = btn('pc-b pc-pri', fill('Retake the {0} I missed', missed.length));
        again.onclick = () => { missed.forEach(i => delete s.picked[i]); s.order = missed; s.at = 0; draw(true); };
        const ask = btn('pc-b', tr('Explain what I missed'));
        ask.onclick = () => {
          const lines = missed.map(i => '- ' + qs[i].q + ' (' + tr('I answered') + ': ' + (qs[i].choices[s.picked[i]] || '?') + '; ' + tr('the answer is') + ': ' + qs[i].choices[qs[i].answer] + ')');
          const box = document.getElementById('mta');
          if (box && typeof sendMsg === 'function') { box.value = tr('Explain what I got wrong in the practice test:') + '\n' + lines.join('\n'); sendMsg(); }
        };
        r.append(again, ask);
      }
      const redo = btn('pc-b', tr('Retake the whole test'));
      redo.onclick = () => { s.order = qs.map(q => q.i); s.picked = {}; s.at = 0; draw(true); };
      r.append(redo); body.append(r);
    }
    draw(false);
  }

  /* ── Charts: pie, donut, area, horizontal bar, scatter; and a table and a
     download for every chart (Dec 8: "graph productions"). Built as SVG
     elements with createElementNS and textContent - labels are model text. ── */
  const NS = 'http://www.w3.org/2000/svg';
  /* Drawing colours by theme (Dec 8): literal values, not CSS variables, so a
     downloaded SVG or PNG carries them; chosen each time a piece is drawn. */
  const DARK = { tx: '#e6e8eb', t2: '#c9ced4', mu: '#8b929a', line: '#5a616a', box: '#1f2227', edge: '#3a3f46', top: '#1e2a3f', dec: '#3a3223', bg: '#15171a' };
  const LIGHT = { tx: '#1c1b19', t2: '#3d3b37', mu: '#6b6862', line: '#a29e95', box: '#ffffff', edge: '#cfcbc2', top: '#e9effb', dec: '#fbf2dc', bg: '#ffffff' };
  let C = DARK;
  const PAL = ['#5784da', '#5bb37f', '#cfa851', '#e06464', '#4fa3b8', '#d97fb0', '#9aa5b1', '#7aa86a'];
  const sv = (tag, at, text) => { const n = document.createElementNS(NS, tag); for (const k in at) n.setAttribute(k, at[k]); if (at.fill && tag !== 'text') n.style.fill = at.fill; if (text != null) n.textContent = String(text); return n; };
  /* NUMBERS THAT SAY WHAT THEY ARE (Build 24 audit A10, A11). 0.0003 read 0
     on the axis, the bar and its title, and 100001, 100002 and 100003 all
     read 100K. A short label now keeps two significant digits for a small
     value; the axis shows as many decimals as its step needs and gives up
     the K/M/B when that would make two ticks alike; a value's own label
     and what the keys read are the number in full. */
  const fmt = (v) => { const a = Math.abs(v); return a >= 1e9 ? +(v / 1e9).toFixed(1) + 'B' : a >= 1e6 ? +(v / 1e6).toFixed(1) + 'M' : a >= 1e4 ? +(v / 1e3).toFixed(1) + 'K' : a > 0 && a < 0.01 ? String(+(+v).toPrecision(2)) : String(+(+v).toFixed(2)); };
  const full = (v) => { const a = Math.abs(v); if (a > 0 && a < 1e-4) return (+v).toExponential(2); try { return new Intl.NumberFormat(undefined, { maximumSignificantDigits: 12 }).format(v); } catch (e) { return String(v); } };
  const tickFmt = (v, st) => {
    const a = Math.abs(v), unit = a >= 1e9 ? 1e9 : a >= 1e6 ? 1e6 : a >= 1e4 ? 1e3 : 0;
    if (a < st * 1e-9) return '0';
    if (unit && st >= unit / 10) return fmt(v);
    const dec = st < 1 ? Math.min(12, Math.ceil(-Math.log10(st) - 1e-9)) : 0;
    try { return new Intl.NumberFormat(undefined, { minimumFractionDigits: dec, maximumFractionDigits: dec }).format(v); } catch (e) { return (+v).toFixed(dec); }
  };
  const AX = { fill: C.mu, 'font-size': '12', 'font-family': 'Inter, system-ui, sans-serif' };
  /* A CHART IS A CLAIM ABOUT DATA (Build 23 audit B23-10 to B23-14).
     - Every bar is measured from zero: from y(0) to y(value). -5, 0, +10 had
       drawn a zero as a bar and the negative as nothing.
     - A missing value keeps its place and is labelled "No data"; a line is
       broken there, never joined across it. An empty string is not a zero.
     - Sizes are real pixels: the drawing is as wide as its card, so axis text
       stays 12px on a 320px phone instead of shrinking to 4px.
     - Long or many labels are drawn as horizontal bars, so each can be read.
     - The figure has a name and a description, its numbers as a table, a CSV
       of exactly what was plotted, and the arrow keys read each value. */
  const nice = (lo, hi) => {
    if (lo === hi) { const d = Math.abs(lo) || 1; lo -= d / 2; hi += d / 2; }
    const raw = (hi - lo) / 5, p = Math.pow(10, Math.floor(Math.log10(raw))), st = [1, 2, 5, 10].map(m => m * p).find(v => v >= raw);
    return [Math.floor(lo / st + 1e-9) * st, Math.ceil(hi / st - 1e-9) * st, st];
  };
  const ticks = (lo, hi, st) => { const out = []; for (let v = lo; v <= hi + st / 2 && out.length < 12; v += st) out.push(+v.toFixed(10)); return out; };
  /* Room on the left for the widest value, so a y-axis title never sits on
     four-digit numbers. */
  const padL = (lo, hi, st, label, base) => Math.max(base || 52, (label ? 30 : 12) + Math.max(...ticks(lo, hi, st).map(v => Array.from(tickFmt(v, st)).length)) * 7);
  const short = (s, n) => { const a = Array.from(String(s)); return a.length > n ? a.slice(0, Math.max(1, n - 1)).join('') + '…' : a.join(''); };
  const withUnit = (v, u) => v == null ? tr('No data') : (u ? full(v) + ' ' + u : full(v));
  /* NAMES THAT STAY APART (A12): eight "Central Station district 1..8" were
     all "Central Stati…". When shortening would make two the same, the
     middle goes instead, so the end that tells them apart stays. */
  const shortAll = (names, n) => {
    const a = names.map(x => short(x, n));
    if (new Set(a).size === new Set(names).size) return a;
    return names.map(x => { const c = Array.from(String(x)); if (c.length <= n) return c.join(''); const h = Math.max(1, Math.ceil((n - 1) * 0.5)), t = Math.max(1, n - 1 - h); return c.slice(0, h).join('') + '…' + c.slice(-t).join(''); });
  };
  function chartSVG(spec, W){
    const t = spec.type, d = spec.data, u = spec.unit || '';
    const isCat = t === 'bar' || t === 'line' || t === 'area' || t === 'hbar';
    /* Long labels or many of them: horizontal bars, one readable row each. */
    const longest = isCat ? Math.max(0, ...d.map(x => Array.from(x.label).length)) : 0;
    const kind = t === 'bar' && (d.length > 12 || longest * 7 > (W - 70) / d.length) ? 'hbar' : t;
    /* A pie on a narrow screen puts its legend UNDER the ring (Dec 9): beside
       it there was room for "Re…", "Fo…" and nothing a person could read. */
    const pieNarrow = (t === 'pie' || t === 'donut') && W < 480;
    /* Every slice is named in the legend (A13: sixteen slices, twelve names
       and "+4 more"); the drawing grows to hold them. */
    const H = kind === 'hbar' ? 24 + d.length * 30 + 30 : (t === 'pie' || t === 'donut') ? (pieNarrow ? 300 + d.length * 22 : Math.max(300, 50 + d.length * 20)) : (W < 480 ? 260 : 300);
    const svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, class: 'cht-svg', role: 'img' });
    const ttl = sv('title', {}, spec.title || tr('Chart'));
    svg.append(ttl);
    const dv = d.map(x => x.value != null ? x.value : x.y).filter(v => v != null);
    const vfmt = new Set(dv.map(fmt)).size < new Set(dv).size ? full : fmt;
    /* ONE THING STANDS OUT (Build 26 audit A158): the row the answer is about
       keeps the colour and the rest step back. Named by its label; a name that
       matches nothing changes nothing. */
    const hot = spec.highlight && isCat ? d.findIndex(x => x.label === spec.highlight) : -1;
    const tone = (x, i) => hot >= 0 && i !== hot ? C.edge : x.value < 0 ? PAL[3] : PAL[0];
    const marks = [];   // [element, label, text] - what the arrow keys read
    const mark = (n, label, text) => { if (n.tagName !== 'text') n.append(sv('title', {}, label + ': ' + text)); n.setAttribute('data-i', marks.length); marks.push([n, label, text]); svg.append(n); return n; };
    if (t === 'pie' || t === 'donut') {
      /* A RING OF ZEROS IS ZERO (Build 24 audit A09): the sum is the real
         sum, and when it is 0 nothing is divided - an empty ring, Total 0,
         and each row's 0 without a made-up share. */
      const sum = d.reduce((a, x) => a + x.value, 0), total = sum || 1, R = Math.min(120, (W / 2) - 30), cx = pieNarrow ? W / 2 : R + 20, cy = 150, r = t === 'donut' ? R * 0.57 : 0;
      const pct = (v) => sum ? '  ' + Math.round(100 * v / total) + '%' : '';
      if (!sum) svg.append(sv('circle', { cx, cy, r: r ? (R + r) / 2 : R, fill: 'none', stroke: C.edge, 'stroke-width': r ? String(R - r) : '1.5' }));
      let a0 = -Math.PI / 2;
      d.forEach((x, i) => {
        if (!sum) return;
        const a1 = a0 + 2 * Math.PI * (x.value / total), big = a1 - a0 > Math.PI ? 1 : 0;
        const p = (rad, a) => [cx + rad * Math.cos(a), cy + rad * Math.sin(a)];
        const [x0, y0] = p(R, a0), [x1, y1] = p(R, a1 - 1e-6), [x2, y2] = p(r, a1 - 1e-6), [x3, y3] = p(r, a0);
        const path = r ? `M${x0} ${y0}A${R} ${R} 0 ${big} 1 ${x1} ${y1}L${x2} ${y2}A${r} ${r} 0 ${big} 0 ${x3} ${y3}Z` : `M${cx} ${cy}L${x0} ${y0}A${R} ${R} 0 ${big} 1 ${x1} ${y1}Z`;
        mark(sv('path', { d: path, fill: PAL[i % PAL.length], stroke: C.bg, 'stroke-width': '1.5' }), x.label, withUnit(x.value, u) + ' (' + Math.round(100 * x.value / total) + '%)');
        a0 = a1;
      });
      /* The number in the middle says what it is (Dec 9): a bare "2170" read as
         a year as easily as a sum. */
      if (r) {
        svg.append(sv('text', { x: cx, y: cy + 2, 'text-anchor': 'middle', fill: C.tx, 'font-size': '22', 'font-weight': '650', 'font-family': 'Inter, system-ui, sans-serif' }, withUnit(sum, u)));
        svg.append(sv('text', Object.assign({ x: cx, y: cy + 22, 'text-anchor': 'middle' }, AX, { fill: C.t2 }), tr('Total')));
      }
      const lx = pieNarrow ? 20 : cx + R + 24, ly = pieNarrow ? cy + R + 36 : 40, room = Math.max(8, Math.floor((W - lx - 10) / 7));
      const legNames = shortAll(d.map(x => x.label), room - 5);
      d.forEach((x, i) => {
        const y = ly + i * (pieNarrow ? 22 : 20);
        const sq = sv('rect', { x: lx, y: y - 9, width: 10, height: 10, rx: 2, fill: PAL[i % PAL.length] });
        if (sum) svg.append(sq); else mark(sq, x.label, withUnit(x.value, u));
        svg.append(sv('text', Object.assign({ x: lx + 18, y, 'data-leg': i }, AX, { fill: C.t2 }), legNames[i] + (sum ? pct(x.value) : '  ' + full(x.value))));
      });
      return { svg, marks };
    }
    const vals = isCat ? d.map(x => x.value).filter(v => v != null) : d.map(x => x.y);
    /* Bars and areas stand on zero, so zero is always on the scale. */
    const zero = kind === 'bar' || kind === 'hbar' || kind === 'area';
    const [ymin, ymax, ystep] = nice(Math.min(...vals, zero ? 0 : Infinity), Math.max(...vals, zero ? 0 : -Infinity)), yr = (ymax - ymin) || 1;
    if (kind === 'hbar') {
      const labW = Math.min(Math.max(80, Math.round(W * 0.34)), 220), pR = 56, iw = W - labW - pR - 8, X = (v) => labW + 8 + iw * ((v - ymin) / yr), x0 = X(0), rowH = 30, top = 16;
      for (const v of ticks(ymin, ymax, ystep)) { svg.append(sv('line', { x1: X(v), y1: top - 6, x2: X(v), y2: top + d.length * rowH, stroke: 'rgba(139,146,154,.18)' })); svg.append(sv('text', Object.assign({ x: X(v), y: top + d.length * rowH + 16, 'text-anchor': 'middle' }, AX), tickFmt(v, ystep))); }
      const names = shortAll(d.map(x => x.label), Math.floor(labW / 7));
      d.forEach((x, i) => {
        const y = top + i * rowH, bh = 18;
        svg.append(sv('text', Object.assign({ x: labW, y: y + bh / 2 + 4, 'text-anchor': 'end' }, AX, { fill: C.t2 }), names[i]));
        if (x.value == null) { mark(sv('text', Object.assign({ x: x0 + 6, y: y + bh / 2 + 4 }, AX, { 'font-style': 'italic' }), tr('No data')), x.label, tr('No data')); return; }
        const xa = X(Math.min(0, x.value)), xb = X(Math.max(0, x.value));
        mark(sv('rect', { x: xa, y, width: xb - xa, height: bh, rx: 3, fill: tone(x, i) }), x.label, withUnit(x.value, u));
        const inside = x.value < 0 && xa - (labW + 8) < 34 && xb - xa >= 34;
        svg.append(sv('text', Object.assign({ x: inside ? xa + 6 : x.value < 0 ? xa - 6 : xb + 6, y: y + bh / 2 + 4, 'text-anchor': x.value < 0 && !inside ? 'end' : 'start' }, AX, { fill: inside ? '#fff' : C.t2 }), vfmt(x.value)));
      });
      svg.append(sv('line', { x1: x0, y1: top - 6, x2: x0, y2: top + d.length * rowH, stroke: C.line, 'stroke-width': '1.5' }));
      return { svg, marks, shape: kind };
    }
    const pL = padL(ymin, ymax, ystep, spec.yLabel || u), pR = 16, pT = 16, pB = 46, iw = W - pL - pR, ih = H - pT - pB;
    const Y = (v) => pT + ih * (1 - (v - ymin) / yr);
    for (const v of ticks(ymin, ymax, ystep)) {
      svg.append(sv('line', { x1: pL, y1: Y(v), x2: W - pR, y2: Y(v), stroke: 'rgba(139,146,154,.18)' }));
      svg.append(sv('text', Object.assign({ x: pL - 8, y: Y(v) + 4, 'text-anchor': 'end' }, AX), tickFmt(v, ystep)));
    }
    if (spec.yLabel || u) svg.append(sv('text', Object.assign({ x: 12, y: pT + ih / 2, 'text-anchor': 'middle', transform: `rotate(-90 12 ${pT + ih / 2})` }, AX), spec.yLabel || u));
    if (t === 'scatter') {
      const xs = d.map(x => x.x), [xmin, xmax, xstep] = nice(Math.min(...xs), Math.max(...xs)), xr = (xmax - xmin) || 1, X = (v) => pL + iw * ((v - xmin) / xr);
      for (const v of ticks(xmin, xmax, xstep)) svg.append(sv('text', Object.assign({ x: X(v), y: H - pB + 18, 'text-anchor': 'middle' }, AX), fmt(v)));
      d.forEach((x) => mark(sv('circle', { cx: X(x.x), cy: Y(x.y), r: 4.5, fill: PAL[0], 'fill-opacity': '.8' }), x.label || fmt(x.x), (spec.xLabel || 'x') + ' ' + fmt(x.x) + ', ' + (spec.yLabel || 'y') + ' ' + withUnit(x.y, u)));
      if (spec.xLabel) svg.append(sv('text', Object.assign({ x: pL + iw / 2, y: H - 8, 'text-anchor': 'middle' }, AX), spec.xLabel));
      return { svg, marks };
    }
    /* Categories: one slot each, missing ones included, so a gap stays a gap. */
    const n = d.length, slot = iw / n, cx = (i) => pL + slot * (i + 0.5), y0 = Y(Math.max(ymin, Math.min(0, ymax)));
    /* Every name that fits is shown; when they do not, every second (third...)
       one, each in the room it then has - the full names stay in the table,
       the description and the keyboard reading. */
    const need = Math.min(16, Math.max(...d.map(x => Array.from(x.label).length))) * 7 + 10;
    const every = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(iw / need)))), room = Math.max(4, Math.floor(slot * every / 7));
    d.forEach((x, i) => { if (i % every === 0) svg.append(sv('text', Object.assign({ x: cx(i), y: H - pB + 18, 'text-anchor': 'middle' }, AX), short(x.label, room))); });
    if (kind === 'bar') {
      const bw = Math.max(2, Math.min(64, slot * 0.7));
      d.forEach((x, i) => {
        if (x.value == null) { mark(sv('text', Object.assign({ x: cx(i), y: y0 - 6, 'text-anchor': 'middle' }, AX, { 'font-style': 'italic' }), tr('No data')), x.label, tr('No data')); return; }
        const ya = Y(Math.max(0, x.value)), yb = Y(Math.min(0, x.value));
        mark(sv('rect', { x: cx(i) - bw / 2, y: ya, width: bw, height: yb - ya, rx: 3, fill: tone(x, i) }), x.label, withUnit(x.value, u));
        /* A negative bar that reaches the bottom of the chart carries its
           value inside its end, clear of the category names under it. */
        const inside = x.value < 0 && Y(ymin) - yb < 16 && yb - ya >= 20;
        svg.append(sv('text', Object.assign({ x: cx(i), y: inside ? yb - 6 : x.value < 0 ? yb + 14 : ya - 6, 'text-anchor': 'middle' }, AX, { fill: inside ? '#fff' : C.t2 }), vfmt(x.value)));
      });
    } else {
      const runs = []; let cur = null;
      d.forEach((x, i) => { if (x.value == null) { cur = null; return; } if (!cur) runs.push(cur = []); cur.push([cx(i), Y(x.value)]); });
      for (const r of runs) {
        if (kind === 'area' && r.length > 1) svg.append(sv('path', { d: 'M' + r.map(p => p.join(' ')).join('L') + `L${r[r.length - 1][0]} ${y0}L${r[0][0]} ${y0}Z`, fill: PAL[0], 'fill-opacity': '.22' }));
        if (r.length > 1) svg.append(sv('path', { d: 'M' + r.map(p => p.join(' ')).join('L'), fill: 'none', stroke: PAL[0], 'stroke-width': '2.5' }));
      }
      d.forEach((x, i) => {
        if (x.value == null) { mark(sv('text', Object.assign({ x: cx(i), y: y0 - 6, 'text-anchor': 'middle' }, AX, { 'font-style': 'italic' }), tr('No data')), x.label, tr('No data')); return; }
        mark(sv('circle', { cx: cx(i), cy: Y(x.value), r: 3.5, fill: PAL[0] }), x.label, withUnit(x.value, u));
      });
    }
    if (ymin < 0 || kind === 'bar') svg.append(sv('line', { x1: pL, y1: y0, x2: W - pR, y2: y0, stroke: C.line, 'stroke-width': '1.5' }));
    return { svg, marks, shape: kind };
  }
  /* SEVERAL SERIES ON ONE CHART (CHAT-AUDIT finding 15): two products over
     four quarters, this year against last. Bars side by side, or stacked when
     the parts make a total; lines and areas one per series. Each series keeps
     its colour when another is switched off, and lines also differ by dash,
     so a series is never told apart by colour alone. `off` is the set of
     series switched off in the legend. */
  const DASH = ['', '7 4', '2 4', '12 4 3 4', '4 3', '1 3', '9 3', '5 2 1 2'];
  function multiSVG(spec, W, off){
    const t = spec.type, u = spec.unit || '', L = spec.labels, S = spec.series, n = L.length;
    const vis = S.map((x, k) => k).filter(k => !off.has(k));
    const hot = spec.highlight ? S.findIndex(x => x.name === spec.highlight) : -1, dim = (k) => hot >= 0 && k !== hot ? '.35' : null;
    const H = W < 480 ? 260 : 300;
    const svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, class: 'cht-svg', role: 'img' });
    svg.append(sv('title', {}, spec.title || tr('Chart')));
    const marks = [];
    const mark = (node, label, text) => { node.append(sv('title', {}, label + ': ' + text)); node.setAttribute('data-i', marks.length); marks.push([node, label, text]); svg.append(node); return node; };
    const stack = spec.stacked && t !== 'line';
    let lo = t === 'line' ? Infinity : 0, hi = t === 'line' ? -Infinity : 0;
    for (let i = 0; i < n; i++) {
      let pos = 0, neg = 0;
      for (const k of vis) {
        const v = S[k].values[i]; if (v == null) continue;
        if (stack) { if (v >= 0) pos += v; else neg += v; } else { lo = Math.min(lo, v); hi = Math.max(hi, v); }
      }
      if (stack) { hi = Math.max(hi, pos); lo = Math.min(lo, neg); }
    }
    if (!isFinite(lo)) { lo = 0; hi = 1; }
    const [ymin, ymax, ystep] = nice(lo, hi), yr = (ymax - ymin) || 1;
    const pL = padL(ymin, ymax, ystep, spec.yLabel || u), pR = 16, pT = 16, pB = 46, iw = W - pL - pR, ih = H - pT - pB;
    const Y = (v) => pT + ih * (1 - (v - ymin) / yr);
    for (const v of ticks(ymin, ymax, ystep)) {
      svg.append(sv('line', { x1: pL, y1: Y(v), x2: W - pR, y2: Y(v), stroke: 'rgba(139,146,154,.18)' }));
      svg.append(sv('text', Object.assign({ x: pL - 8, y: Y(v) + 4, 'text-anchor': 'end' }, AX), fmt(v)));
    }
    if (spec.yLabel || u) svg.append(sv('text', Object.assign({ x: 12, y: pT + ih / 2, 'text-anchor': 'middle', transform: `rotate(-90 12 ${pT + ih / 2})` }, AX), spec.yLabel || u));
    const slot = iw / Math.max(1, n), cx = (i) => pL + slot * (i + 0.5), y0 = Y(Math.max(ymin, Math.min(0, ymax)));
    const need = Math.min(16, Math.max(0, ...L.map(x => Array.from(x).length))) * 7 + 10;
    const every = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(iw / need)))), room = Math.max(4, Math.floor(slot * every / 7));
    L.forEach((x, i) => { if (i % every === 0) svg.append(sv('text', Object.assign({ x: cx(i), y: H - pB + 18, 'text-anchor': 'middle' }, AX), short(x, room))); });
    const name = (k, i) => L[i] + ' · ' + S[k].name;
    if (t === 'bar') {
      if (stack) {
        const bw = Math.max(2, Math.min(64, slot * 0.7));
        for (let i = 0; i < n; i++) {
          let pos = 0, neg = 0;
          for (const k of vis) {
            const v = S[k].values[i]; if (v == null || v === 0) continue;
            const a = v >= 0 ? pos : neg, b = a + v;
            if (v >= 0) pos = b; else neg = b;
            const ya = Y(Math.max(a, b)), yb = Y(Math.min(a, b));
            mark(sv('rect', { x: cx(i) - bw / 2, y: ya, width: bw, height: Math.max(1, yb - ya), fill: PAL[k % PAL.length], 'data-s': k, stroke: C.bg, 'stroke-width': '1' }), name(k, i), withUnit(v, u));
          }
        }
      } else {
        const gw = Math.min(slot * 0.8, 28 * vis.length + 8), bw = Math.max(2, gw / Math.max(1, vis.length) - 2);
        for (let i = 0; i < n; i++) vis.forEach((k, j) => {
          const v = S[k].values[i]; if (v == null) return;
          const x = cx(i) - gw / 2 + j * (gw / vis.length) + 1, ya = Y(Math.max(0, v)), yb = Y(Math.min(0, v));
          mark(sv('rect', { x, y: ya, width: bw, height: Math.max(1, yb - ya), rx: 2, fill: PAL[k % PAL.length], 'data-s': k }), name(k, i), withUnit(v, u));
        });
      }
    } else {
      const base = new Array(n).fill(0);
      for (const k of vis) {
        const top = S[k].values.map((v, i) => v == null ? null : (stack ? base[i] + v : v));
        const runs = []; let cur = null;
        top.forEach((v, i) => { if (v == null) { cur = null; return; } if (!cur) runs.push(cur = []); cur.push(i); });
        for (const r of runs) {
          if (t === 'area' && r.length > 1) {
            const up = r.map(i => cx(i) + ' ' + Y(top[i])), down = r.slice().reverse().map(i => cx(i) + ' ' + Y(stack ? base[i] : Math.max(ymin, Math.min(0, ymax))));
            svg.append(sv('path', { d: 'M' + up.join('L') + 'L' + down.join('L') + 'Z', fill: PAL[k % PAL.length], 'data-s': k, 'fill-opacity': stack ? '.55' : '.18' }));
          }
          if (r.length > 1) svg.append(sv('path', { d: 'M' + r.map(i => cx(i) + ' ' + Y(top[i])).join('L'), fill: 'none', 'data-s': k, stroke: PAL[k % PAL.length], 'stroke-width': '2.5', 'stroke-dasharray': t === 'line' ? DASH[k % DASH.length] : '' }));
        }
        top.forEach((v, i) => { if (v != null) mark(sv('circle', { cx: cx(i), cy: Y(v), r: 3.5, fill: PAL[k % PAL.length], 'data-s': k }), name(k, i), withUnit(S[k].values[i], u)); });
        if (stack) S[k].values.forEach((v, i) => { if (v != null) base[i] += v; });
      }
    }
    if (hot >= 0 && !off.has(hot)) svg.querySelectorAll('[data-s]').forEach(e => { const o = dim(+e.getAttribute('data-s')); if (o) e.setAttribute('opacity', o); });
    if (ymin < 0 || t === 'bar') svg.append(sv('line', { x1: pL, y1: y0, x2: W - pR, y2: y0, stroke: C.line, 'stroke-width': '1.5' }));
    return { svg, marks, shape: t };
  }
  /* A HISTOGRAM AND A WATERFALL (finding 15). Both are drawn from numbers
     AMV works out itself - the bins and their counts, the running total -
     so a chart never shows arithmetic the engine got wrong. */
  function binSVG(spec, W){
    const u = spec.unit || '', H = W < 480 ? 260 : 300, B = spec.bins;
    const svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, class: 'cht-svg', role: 'img' });
    svg.append(sv('title', {}, spec.title || tr('Histogram')));
    const marks = [];
    const mark = (node, label, text) => { node.append(sv('title', {}, label + ': ' + text)); node.setAttribute('data-i', marks.length); marks.push([node, label, text]); svg.append(node); return node; };
    const top = Math.max(1, ...B.map(b => b.n)), [, ymax, ystep] = nice(0, top), pL = padL(0, ymax, ystep, true), pR = 16, pT = 16, pB = 46, iw = W - pL - pR, ih = H - pT - pB;
    const Y = (v) => pT + ih * (1 - v / ymax), x0 = B[0].a, x1 = B[B.length - 1].b, X = (v) => pL + iw * ((v - x0) / ((x1 - x0) || 1));
    for (const v of ticks(0, ymax, ystep)) {
      svg.append(sv('line', { x1: pL, y1: Y(v), x2: W - pR, y2: Y(v), stroke: 'rgba(139,146,154,.18)' }));
      svg.append(sv('text', Object.assign({ x: pL - 8, y: Y(v) + 4, 'text-anchor': 'end' }, AX), fmt(v)));
    }
    svg.append(sv('text', Object.assign({ x: 12, y: pT + ih / 2, 'text-anchor': 'middle', transform: `rotate(-90 12 ${pT + ih / 2})` }, AX), spec.yLabel || tr('Count')));
    const every = Math.max(1, Math.ceil((B.length + 1) / Math.max(2, Math.floor(iw / 48))));
    B.forEach((b, i) => {
      if (b.n) mark(sv('rect', { x: X(b.a) + 0.5, y: Y(b.n), width: Math.max(1, X(b.b) - X(b.a) - 1), height: Y(0) - Y(b.n), fill: PAL[0] }), fmt(b.a) + '–' + fmt(b.b) + (u ? ' ' + u : ''), fill(b.n === 1 ? '{0} value' : '{0} values', b.n));
      if (i % every === 0) svg.append(sv('text', Object.assign({ x: X(b.a), y: H - pB + 18, 'text-anchor': 'middle' }, AX), fmt(b.a)));
    });
    svg.append(sv('text', Object.assign({ x: X(x1), y: H - pB + 18, 'text-anchor': 'middle' }, AX), fmt(x1)));
    if (spec.xLabel || u) svg.append(sv('text', Object.assign({ x: pL + iw / 2, y: H - 8, 'text-anchor': 'middle' }, AX), spec.xLabel || u));
    svg.append(sv('line', { x1: pL, y1: Y(0), x2: W - pR, y2: Y(0), stroke: C.line, 'stroke-width': '1.5' }));
    return { svg, marks, shape: 'histogram' };
  }
  function fallSVG(spec, W){
    const u = spec.unit || '', St = spec.steps, n = St.length;
    /* Names that would be cut short are set at an angle instead, whole up to
       18 characters; the chart grows underneath to hold them. */
    const slot0 = (W - 72) / n, tilt = St.some(x => Array.from(x.label).length * 7 > slot0 - 6);
    const longest = Math.min(18, Math.max(...St.map(x => Array.from(x.label).length)));
    const H = (W < 480 ? 280 : 320) + (tilt ? Math.round(longest * 4.6) : 0);
    const svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, class: 'cht-svg', role: 'img' });
    svg.append(sv('title', {}, spec.title || tr('Waterfall chart')));
    const marks = [];
    const mark = (node, label, text) => { node.append(sv('title', {}, label + ': ' + text)); node.setAttribute('data-i', marks.length); marks.push([node, label, text]); svg.append(node); return node; };
    const lo = Math.min(0, ...St.map(x => Math.min(x.from, x.to))), hi = Math.max(0, ...St.map(x => Math.max(x.from, x.to)));
    const [ymin, ymax, ystep] = nice(lo, hi), yr = (ymax - ymin) || 1, pL = padL(ymin, ymax, ystep, spec.yLabel || u, 56), pR = 16, pT = 22, pB = 46 + (tilt ? Math.round(longest * 4.6) : 0), iw = W - pL - pR, ih = H - pT - pB;
    const Y = (v) => pT + ih * (1 - (v - ymin) / yr), slot = iw / n, cx = (i) => pL + slot * (i + 0.5), bw = Math.max(4, Math.min(56, slot * 0.66));
    for (const v of ticks(ymin, ymax, ystep)) {
      svg.append(sv('line', { x1: pL, y1: Y(v), x2: W - pR, y2: Y(v), stroke: 'rgba(139,146,154,.18)' }));
      svg.append(sv('text', Object.assign({ x: pL - 8, y: Y(v) + 4, 'text-anchor': 'end' }, AX), fmt(v)));
    }
    if (spec.yLabel || u) svg.append(sv('text', Object.assign({ x: 12, y: pT + ih / 2, 'text-anchor': 'middle', transform: `rotate(-90 12 ${pT + ih / 2})` }, AX), spec.yLabel || u));
    const room = Math.max(4, Math.floor(slot / 7));
    St.forEach((x, i) => {
      const ya = Y(Math.max(x.from, x.to)), yb = Y(Math.min(x.from, x.to)), col = x.total ? PAL[0] : x.to >= x.from ? PAL[1] : PAL[3];
      const say = x.total ? withUnit(x.to, u) : (x.to >= x.from ? '+' : '−') + withUnit(Math.abs(x.to - x.from), u) + ' → ' + withUnit(x.to, u);
      mark(sv('rect', { x: cx(i) - bw / 2, y: ya, width: bw, height: Math.max(1, yb - ya), rx: 2, fill: col }), x.label, say);
      svg.append(sv('text', Object.assign({ x: cx(i), y: ya - 6, 'text-anchor': 'middle' }, AX, { fill: C.t2 }, slot < 44 ? { 'font-size': '10' } : {}), x.total ? fmt(x.to) : (x.to >= x.from ? '+' : '−') + fmt(Math.abs(x.to - x.from))));
      const ly = H - pB + 16;
      svg.append(tilt
        ? sv('text', Object.assign({ x: cx(i) + 4, y: ly, 'text-anchor': 'end', transform: `rotate(-40 ${cx(i) + 4} ${ly})` }, AX), short(x.label, 18))
        : sv('text', Object.assign({ x: cx(i), y: ly + 2, 'text-anchor': 'middle' }, AX), short(x.label, room)));
      if (i < n - 1) svg.append(sv('line', { x1: cx(i) + bw / 2, y1: Y(x.to), x2: cx(i + 1) - bw / 2, y2: Y(x.to), stroke: C.line, 'stroke-dasharray': '3 3' }));
    });
    if (ymin < 0) svg.append(sv('line', { x1: pL, y1: Y(0), x2: W - pR, y2: Y(0), stroke: C.line, 'stroke-width': '1.5' }));
    return { svg, marks, shape: 'waterfall' };
  }
  /* BOX PLOTS, BUBBLES, RADAR, CANDLESTICKS AND NETWORKS (finding 15, Dec 19).
     The same rule as the histogram: what the drawing claims is worked out
     here - quartiles, whiskers and outliers from the raw values; a candle
     whose high or low does not hold its open and close is refused, not
     drawn; a bubble's AREA, not its radius, is proportional to its size. */
  function frameY(svg, W, H, lo, hi, label, u, pB){
    const [ymin, ymax, ystep] = nice(lo, hi), yr = (ymax - ymin) || 1, pL = padL(ymin, ymax, ystep, label || u), pR = 16, pT = 16, iw = W - pL - pR, ih = H - pT - pB;
    const Y = (v) => pT + ih * (1 - (v - ymin) / yr);
    for (const v of ticks(ymin, ymax, ystep)) {
      svg.append(sv('line', { x1: pL, y1: Y(v), x2: W - pR, y2: Y(v), stroke: 'rgba(139,146,154,.18)' }));
      svg.append(sv('text', Object.assign({ x: pL - 8, y: Y(v) + 4, 'text-anchor': 'end' }, AX), tickFmt(v, ystep)));
    }
    if (label || u) svg.append(sv('text', Object.assign({ x: 12, y: pT + ih / 2, 'text-anchor': 'middle', transform: `rotate(-90 12 ${pT + ih / 2})` }, AX), label || u));
    return { Y, pL, pR, pT, iw, ih };
  }
  function newSVG(W, H, name){
    const svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, class: 'cht-svg', role: 'img' });
    svg.append(sv('title', {}, name));
    const marks = [];
    const mark = (node, label, text) => { if (node.tagName !== 'text') node.append(sv('title', {}, label + ': ' + text)); node.setAttribute('data-i', marks.length); marks.push([node, label, text]); svg.append(node); return node; };
    return { svg, marks, mark };
  }
  const catLabels = (svg, names, cx, slot, y) => {
    const room = Math.max(4, Math.floor(slot / 7)), every = Math.max(1, Math.ceil(names.length / Math.max(1, Math.floor(names.length * slot / 56))));
    const sh = shortAll(names, room);
    names.forEach((_, i) => { if (i % every === 0) svg.append(sv('text', Object.assign({ x: cx(i), y, 'text-anchor': 'middle' }, AX), sh[i])); });
  };
  function boxSVG(spec, W){
    const u = spec.unit || '', B = spec.boxes, H = W < 480 ? 280 : 320;
    const { svg, marks, mark } = newSVG(W, H, spec.title || tr('Box plot'));
    const lo = Math.min(...B.map(b => Math.min(b.min, ...b.out))), hi = Math.max(...B.map(b => Math.max(b.max, ...b.out)));
    const { Y, pL, iw } = frameY(svg, W, H, lo, hi, spec.yLabel, u, 46);
    const slot = iw / B.length, cx = (i) => pL + slot * (i + 0.5), bw = Math.max(8, Math.min(56, slot * 0.5));
    B.forEach((b, i) => {
      const col = PAL[i % PAL.length], x = cx(i);
      svg.append(sv('line', { x1: x, y1: Y(b.max), x2: x, y2: Y(b.q3), stroke: C.line, 'stroke-width': '1.5' }));
      svg.append(sv('line', { x1: x, y1: Y(b.q1), x2: x, y2: Y(b.min), stroke: C.line, 'stroke-width': '1.5' }));
      [b.min, b.max].forEach(v => svg.append(sv('line', { x1: x - bw / 4, y1: Y(v), x2: x + bw / 4, y2: Y(v), stroke: C.line, 'stroke-width': '1.5' })));
      mark(sv('rect', { x: x - bw / 2, y: Y(b.q3), width: bw, height: Math.max(1, Y(b.q1) - Y(b.q3)), rx: 2, fill: col, 'fill-opacity': '.35', stroke: col, 'stroke-width': '1.5' }), b.label,
        fill('median {0}, middle half {1} to {2}, whiskers {3} to {4}, {5} values', withUnit(b.med, u), full(b.q1), full(b.q3), full(b.min), full(b.max), b.n) + (b.out.length ? '; ' + fill('outliers: {0}', b.out.slice(0, 12).map(full).join(', ') + (b.out.length > 12 ? '…' : '')) : ''));
      svg.append(sv('line', { x1: x - bw / 2, y1: Y(b.med), x2: x + bw / 2, y2: Y(b.med), stroke: C.tx, 'stroke-width': '2.5' }));
      b.out.slice(0, 200).forEach(v => svg.append(sv('circle', { cx: x, cy: Y(v), r: 3, fill: 'none', stroke: col, 'stroke-width': '1.5' })));
    });
    catLabels(svg, B.map(b => b.label), cx, slot, H - 46 + 18);
    if (spec.xLabel) svg.append(sv('text', Object.assign({ x: pL + iw / 2, y: H - 8, 'text-anchor': 'middle' }, AX), spec.xLabel));
    return { svg, marks, shape: 'box' };
  }
  function bubbleSVG(spec, W){
    const u = spec.unit || '', D = spec.bubbles, H = W < 480 ? 300 : 340;
    const { svg, marks, mark } = newSVG(W, H, spec.title || tr('Bubble chart'));
    const big = Math.max(...D.map(d => d.size)) || 1, Rmax = Math.max(10, Math.min(36, W / 16)), R = (s) => Math.max(2, Rmax * Math.sqrt(s / big));
    const { Y, pL, iw, ih, pT } = frameY(svg, W, H, Math.min(...D.map(d => d.y)), Math.max(...D.map(d => d.y)), spec.yLabel, u, 46);
    const [xmin, xmax, xstep] = nice(Math.min(...D.map(d => d.x)), Math.max(...D.map(d => d.x))), xr = (xmax - xmin) || 1, X = (v) => pL + iw * ((v - xmin) / xr);
    for (const v of ticks(xmin, xmax, xstep)) svg.append(sv('text', Object.assign({ x: X(v), y: H - 46 + 18, 'text-anchor': 'middle' }, AX), tickFmt(v, xstep)));
    /* Largest first, so a small bubble is never hidden under a big one. */
    D.map((d, i) => [d, i]).sort((a, b) => b[0].size - a[0].size).forEach(([d, i]) => {
      const cy = Math.max(pT, Math.min(pT + ih, Y(d.y)));
      mark(sv('circle', { cx: X(d.x), cy, r: R(d.size), fill: PAL[i % PAL.length], 'fill-opacity': '.55', stroke: PAL[i % PAL.length], 'stroke-width': '1.5' }), d.label || fmt(d.x),
        (spec.xLabel || 'x') + ' ' + full(d.x) + ', ' + (spec.yLabel || 'y') + ' ' + withUnit(d.y, u) + ', ' + (spec.sizeLabel || tr('size')) + ' ' + full(d.size));
    });
    if (spec.xLabel) svg.append(sv('text', Object.assign({ x: pL + iw / 2, y: H - 8, 'text-anchor': 'middle' }, AX), spec.xLabel));
    return { svg, marks, shape: 'bubble' };
  }
  function radarSVG(spec, W, off){
    const u = spec.unit || '', L = spec.labels, S = spec.radar, n = L.length, vis = S.map((_, k) => k).filter(k => !off || !off.has(k));
    const H = W < 480 ? 340 : 380, cx = W / 2, cy = H / 2 + 4, R = Math.min(W / 2 - 70, H / 2 - 44);
    const { svg, marks, mark } = newSVG(W, H, spec.title || tr('Radar chart'));
    const [, top, st] = nice(0, spec.max || Math.max(...[].concat(...S.map(x => x.values)))), at = (i, v) => { const a = -Math.PI / 2 + 2 * Math.PI * i / n, r = R * v / (top || 1); return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
    for (const v of ticks(0, top, st)) {
      if (!v) continue;
      svg.append(sv('path', { d: 'M' + L.map((_, i) => at(i, v).join(' ')).join('L') + 'Z', fill: 'none', stroke: 'rgba(139,146,154,.25)' }));
      /* The outer ring is the scale's top, and its number would sit on the first axis's name. */
      if (v < top) svg.append(sv('text', Object.assign({ x: cx + 4, y: at(0, v)[1] - 3 }, AX, { 'font-size': '10' }), tickFmt(v, st)));
    }
    const room = Math.max(6, Math.floor((W / 2 - R - 12) / 6.5));
    L.forEach((l, i) => {
      const [x, y] = at(i, top), [lx, ly] = at(i, top * 1.08), a = Math.cos(-Math.PI / 2 + 2 * Math.PI * i / n);
      svg.append(sv('line', { x1: cx, y1: cy, x2: x, y2: y, stroke: 'rgba(139,146,154,.3)' }));
      svg.append(sv('text', Object.assign({ x: lx, y: ly + 4, 'text-anchor': Math.abs(a) < 0.2 ? 'middle' : a > 0 ? 'start' : 'end' }, AX, { fill: C.t2 }), short(l, room)));
    });
    vis.forEach(k => {
      const col = PAL[k % PAL.length], pts = S[k].values.map((v, i) => at(i, v));
      svg.append(sv('path', { d: 'M' + pts.map(p => p.join(' ')).join('L') + 'Z', fill: col, 'fill-opacity': '.15', stroke: col, 'stroke-width': '2', 'stroke-dasharray': DASH[k % DASH.length] }));
      pts.forEach((p, i) => mark(sv('circle', { cx: p[0], cy: p[1], r: 3.5, fill: col }), (S.length > 1 ? S[k].name + ' - ' : '') + L[i], withUnit(S[k].values[i], u)));
    });
    return { svg, marks, shape: 'radar' };
  }
  function candleSVG(spec, W){
    const u = spec.unit || '', K = spec.candles, n = K.length, H = W < 480 ? 280 : 320;
    const { svg, marks, mark } = newSVG(W, H, spec.title || tr('Candlestick chart'));
    const { Y, pL, iw } = frameY(svg, W, H, Math.min(...K.map(k => k.l)), Math.max(...K.map(k => k.h)), spec.yLabel, u, 46);
    const slot = iw / n, cx = (i) => pL + slot * (i + 0.5), bw = Math.max(1, Math.min(14, slot * 0.7));
    K.forEach((k, i) => {
      const up = k.c >= k.o, col = up ? PAL[1] : PAL[3], x = cx(i);
      svg.append(sv('line', { x1: x, y1: Y(k.h), x2: x, y2: Y(k.l), stroke: col, 'stroke-width': '1.2' }));
      mark(sv('rect', { x: x - bw / 2, y: Y(Math.max(k.o, k.c)), width: bw, height: Math.max(1, Math.abs(Y(k.o) - Y(k.c))), fill: up ? C.bg : col, stroke: col, 'stroke-width': '1.2' }), k.label || String(i + 1),
        fill('open {0}, high {1}, low {2}, close {3}', withUnit(k.o, u), full(k.h), full(k.l), full(k.c)) + ' (' + (up ? '+' : '−') + full(Math.abs(+(k.c - k.o).toFixed(10))) + ')');
    });
    catLabels(svg, K.map((k, i) => k.label || String(i + 1)), cx, slot, H - 46 + 18);
    return { svg, marks, shape: 'candlestick' };
  }
  function netSVG(spec, W){
    const N = spec.nodes, E = spec.edges, n = N.length, H = W < 480 ? 340 : 400;
    const { svg, marks, mark } = newSVG(W, H, spec.title || tr('Network diagram'));
    /* A circle, in the order given: the same data always draws the same
       picture, and no two names sit on each other. The most connected are
       the largest. */
    const deg = N.map(() => 0); E.forEach(e => { deg[e.a]++; deg[e.b]++; });
    const cx = W / 2, cy = H / 2, R = Math.min(W / 2 - 64, H / 2 - 36), top = Math.max(1, ...deg);
    const P = N.map((_, i) => { const a = -Math.PI / 2 + 2 * Math.PI * i / n; return [cx + R * Math.cos(a), cy + R * Math.sin(a), Math.cos(a)]; });
    if (spec.directed) { const df = sv('defs', {}); const m = sv('marker', { id: 'nwa', viewBox: '0 0 10 10', refX: '10', refY: '5', markerWidth: '7', markerHeight: '7', orient: 'auto-start-reverse' }); m.append(sv('path', { d: 'M0 0L10 5L0 10Z', fill: C.line })); df.append(m); svg.append(df); }
    const rad = (i) => 5 + 7 * Math.sqrt(deg[i] / top);
    E.forEach(e => {
      const [x1, y1] = P[e.a], [x2, y2] = P[e.b], d = Math.hypot(x2 - x1, y2 - y1) || 1, r2 = rad(e.b) + 2;
      const ln = sv('line', Object.assign({ x1, y1, x2: x2 - (x2 - x1) * r2 / d, y2: y2 - (y2 - y1) * r2 / d, stroke: C.line, 'stroke-width': String(e.w ? 1 + 3 * e.w / spec.wmax : 1.5) }, spec.directed ? { 'marker-end': 'url(#nwa)' } : {}));
      mark(ln, N[e.a].label + (spec.directed ? ' → ' : ' – ') + N[e.b].label, e.label || (e.w != null ? full(e.w) : tr('connected')));
    });
    const room = Math.max(6, Math.floor((W / 2 - R - 14) / 6.5));
    N.forEach((v, i) => {
      const [x, y, c] = P[i];
      mark(sv('circle', { cx: x, cy: y, r: rad(i), fill: PAL[(v.group || 0) % PAL.length], stroke: C.bg, 'stroke-width': '1.5' }), v.label, fill(deg[i] === 1 ? '{0} connection' : '{0} connections', deg[i]));
      svg.append(sv('text', Object.assign({ x: x + (Math.abs(c) < 0.2 ? 0 : c > 0 ? 1 : -1) * (rad(i) + 5), y: y + (Math.abs(c) < 0.2 ? (y < cy ? -rad(i) - 6 : rad(i) + 14) : 4), 'text-anchor': Math.abs(c) < 0.2 ? 'middle' : c > 0 ? 'start' : 'end' }, AX, { fill: C.t2 }), short(v.label, room)));
    });
    return { svg, marks, shape: 'network' };
  }
  /* A MAP OF COUNTRIES (finding 15, Dec 19). The boundaries are Natural Earth
     4.1.0 at 1:110m (public domain), the world-atlas 2.0.2 file byte for byte
     - the one Studio's maps pin by hash - published from AMV's own address
     as world-110m.json and fetched only when an answer holds a map. Each
     value is matched to a country by its ISO code (two or three letters, or
     the number) or its name; one that matches nothing, or a country too small
     to draw at this scale, is named under the map, never placed by guess.
     The projection is Equal Earth, which keeps areas true, so a big country
     is not made to look like more than it is. */
  const ISO = 'AFAFG004ALALB008DZDZA012ASASM016ADAND020AOAGO024AIAIA660AQATA010AGATG028ARARG032AMARM051AWABW533AUAUS036ATAUT040AZAZE031BSBHS044BHBHR048BDBGD050BBBRB052BYBLR112BEBEL056BZBLZ084BJBEN204BMBMU060BTBTN064BOBOL068BABIH070BWBWA072BVBVT074BRBRA076IOIOT086BNBRN096BGBGR100BFBFA854BIBDI108KHKHM116CMCMR120CACAN124CVCPV132KYCYM136CFCAF140TDTCD148CLCHL152CNCHN156CXCXR162CCCCK166COCOL170KMCOM174CGCOG178CDCOD180CKCOK184CRCRI188CICIV384HRHRV191CUCUB192CYCYP196CZCZE203DKDNK208DJDJI262DMDMA212DODOM214ECECU218EGEGY818SVSLV222GQGNQ226ERERI232EEEST233ETETH231FKFLK238FOFRO234FJFJI242FIFIN246FRFRA250GFGUF254PFPYF258TFATF260GAGAB266GMGMB270GEGEO268DEDEU276GHGHA288GIGIB292GRGRC300GLGRL304GDGRD308GPGLP312GUGUM316GTGTM320GNGIN324GWGNB624GYGUY328HTHTI332HMHMD334VAVAT336HNHND340HKHKG344HUHUN348ISISL352ININD356IDIDN360IRIRN364IQIRQ368IEIRL372ILISR376ITITA380JMJAM388JPJPN392JOJOR400KZKAZ398KEKEN404KIKIR296KPPRK408KRKOR410KWKWT414KGKGZ417LALAO418LVLVA428LBLBN422LSLSO426LRLBR430LYLBY434LILIE438LTLTU440LULUX442MOMAC446MGMDG450MWMWI454MYMYS458MVMDV462MLMLI466MTMLT470MHMHL584MQMTQ474MRMRT478MUMUS480YTMYT175MXMEX484FMFSM583MDMDA498MCMCO492MNMNG496MSMSR500MAMAR504MZMOZ508MMMMR104NANAM516NRNRU520NPNPL524NLNLD528NCNCL540NZNZL554NINIC558NENER562NGNGA566NUNIU570NFNFK574MPMNP580MKMKD807NONOR578OMOMN512PKPAK586PWPLW585PSPSE275PAPAN591PGPNG598PYPRY600PEPER604PHPHL608PNPCN612PLPOL616PTPRT620PRPRI630QAQAT634REREU638ROROU642RURUS643RWRWA646SHSHN654KNKNA659LCLCA662PMSPM666VCVCT670WSWSM882SMSMR674STSTP678SASAU682SNSEN686SCSYC690SLSLE694SGSGP702SKSVK703SISVN705SBSLB090SOSOM706ZAZAF710GSSGS239ESESP724LKLKA144SDSDN729SRSUR740SJSJM744SZSWZ748SESWE752CHCHE756SYSYR760TWTWN158TJTJK762TZTZA834THTHA764TLTLS626TGTGO768TKTKL772TOTON776TTTTO780TNTUN788TRTUR792TMTKM795TCTCA796TVTUV798UGUGA800UAUKR804AEARE784GBGBR826USUSA840UMUMI581UYURY858UZUZB860VUVUT548VEVEN862VNVNM704VGVGB092VIVIR850WFWLF876EHESH732YEYEM887ZMZMB894ZWZWE716AXALA248BQBES535CWCUW531GGGGY831IMIMN833JEJEY832MEMNE499BLBLM652MFMAF663RSSRB688SXSXM534SSSSD728XKXKK983';
  const isoOf = (() => { let m = null; return (k) => { if (!m) { m = new Map(); for (let i = 0; i < ISO.length; i += 8) { const a2 = ISO.slice(i, i + 2), a3 = ISO.slice(i + 2, i + 5), n = ISO.slice(i + 5, i + 8), r = { a2, a3, n }; m.set(a2, r); m.set(a3, r); m.set(n, r); } } return m.get(k); }; })();
  let WORLD = null, worldP = null;
  function loadWorld(){
    if (worldP) return worldP;
    worldP = fetch('world-110m.json', { credentials: 'same-origin' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(w => {
      const t = w.transform, arcs = w.arcs.map(a => { let x = 0, y = 0; return a.map(p => { x += p[0]; y += p[1]; return [x * t.scale[0] + t.translate[0], y * t.scale[1] + t.translate[1]]; }); });
      const ring = (ids) => { const out = []; ids.forEach((i, k) => { const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]; (k ? a.slice(1) : a).forEach(p => out.push(p)); });
        /* Unwrapped across the date line, then clipped to the map's outline. */
        let off = 0, prev = null; const u = out.map(([lo, la]) => { if (prev !== null) { if (lo + off - prev > 180) off -= 360; else if (lo + off - prev < -180) off += 360; } prev = lo + off; return [lo + off, la]; });
        const mean = u.reduce((s, p) => s + p[0], 0) / u.length, sh = mean > 180 ? -360 : mean < -180 ? 360 : 0;
        return sh ? u.map(p => [p[0] + sh, p[1]]) : u; };
      WORLD = w.objects.countries.geometries.filter(g => g.id !== '010').map(g => ({ id: g.id || '', name: (g.properties && g.properties.name) || '',
        rings: g.type === 'Polygon' ? g.arcs.map(ring) : g.type === 'MultiPolygon' ? [].concat(...g.arcs.map(pg => pg.map(ring))) : [] }));
      return WORLD;
    });
    worldP.catch(() => { worldP = null; });
    return worldP;
  }
  const EE = (lo, la) => { const A1 = 1.340264, A2 = -0.081106, A3 = 0.000893, A4 = 0.003796, l = lo * Math.PI / 180, th = Math.asin(Math.sqrt(3) / 2 * Math.sin(la * Math.PI / 180)), t2 = th * th, t6 = t2 * t2 * t2;
    return [2 * Math.sqrt(3) * l * Math.cos(th) / (3 * (9 * A4 * t6 * t2 + 7 * A3 * t6 + 3 * A2 * t2 + A1)), th * (A1 + A2 * t2 + t6 * (A3 + A4 * t2))]; };
  /* Which country each value is for. Names are compared without case or
     accents, against the map's own names and English names from the codes. */
  function placeOnMap(spec){
    const fold = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    let dn = null; try { dn = new Intl.DisplayNames(['en'], { type: 'region' }); } catch (e) {}
    const byId = new Map(WORLD.map(c => [c.id, c])), byName = new Map(), isoByName = new Map();
    WORLD.forEach(c => byName.set(fold(c.name), c));
    if (dn) for (let i = 0; i < ISO.length; i += 8) { const r = isoOf(ISO.slice(i, i + 2)); try { isoByName.set(fold(dn.of(r.a2)), r); } catch (e) {} }
    const got = new Map(), notFound = [], tooSmall = [];
    spec.places.forEach(p => {
      const code = String(p.code || '').toUpperCase();
      let r = /^[A-Z]{2,3}$/.test(code) ? isoOf(code) : /^\d{1,3}$/.test(code) ? isoOf(code.padStart(3, '0')) : null, c = r ? byId.get(r.n) : null;
      if (!c && !r) { c = byName.get(fold(p.label)) || null; if (!c) { r = isoByName.get(fold(p.label)) || null; c = r ? byId.get(r.n) : null; } }
      const name = p.label || p.code;
      if (c) { if (!got.has(c.id)) got.set(c.id, { c, p }); }
      else (r ? tooSmall : notFound).push(name);
    });
    return { got, notFound, tooSmall };
  }
  function mapSVG(spec, W){
    const u = spec.unit || '', H = Math.round(W * 0.52) + 54;
    const { svg, marks, mark } = newSVG(W, H, spec.title || tr('Map'));
    if (!WORLD) { svg.append(sv('text', Object.assign({ x: W / 2, y: H / 2, 'text-anchor': 'middle' }, AX), spec.mapFailed ? tr('The map could not be loaded. Its numbers are in the table below.') : tr('Loading the map…'))); return { svg, marks, shape: 'map' }; }
    const P = spec._placed || (spec._placed = placeOnMap(spec));
    const vals = [...P.got.values()].map(g => g.p.value), lo = vals.length ? Math.min(...vals) : 0, hi = vals.length ? Math.max(...vals) : 0, K = 5;
    const note = [P.tooSmall.length ? fill('Too small to draw at this scale, so only in the table: {0}.', P.tooSmall.join(', ')) : '', P.notFound.length ? fill('Not found on the map: {0}.', P.notFound.join(', ')) : ''].filter(Boolean).join(' ');
    const [mx] = EE(180, 0), [, my] = EE(0, 90), s = Math.min((W - 16) / (2 * mx), (H - 70) / (2 * my)), ox = W / 2, oy = 8 + my * s;
    const pr = (p) => { const [x, y] = EE(p[0], p[1]); return (ox + x * s).toFixed(1) + ' ' + (oy - y * s).toFixed(1); };
    const out = []; for (let la = -90; la <= 90; la += 5) out.push([180, la]); for (let la = 90; la >= -90; la -= 5) out.push([-180, la]);
    const id = 'mc' + keyOf(JSON.stringify(spec.places) + W), clip = sv('clipPath', { id }); clip.append(sv('path', { d: 'M' + out.map(pr).join('L') + 'Z' }));
    const df = sv('defs', {}); df.append(clip); svg.append(df);
    svg.append(sv('path', { d: 'M' + out.map(pr).join('L') + 'Z', fill: 'none', stroke: C.edge }));
    const g = sv('g', { 'clip-path': 'url(#' + id + ')' }); svg.append(g);
    const cls = (v) => hi === lo ? K - 1 : Math.min(K - 1, Math.floor((v - lo) / (hi - lo) * K));
    const shade = (k) => 0.3 + 0.7 * k / (K - 1);
    const dPath = (c) => c.rings.map(r => 'M' + r.map(pr).join('L') + 'Z').join('');
    /* No data is an outline on the background - never a fill that could be read as the lowest step. */
    WORLD.forEach(c => { if (!P.got.has(c.id)) g.append(sv('path', { d: dPath(c), fill: C.bg, stroke: C.edge, 'stroke-width': '0.6' })); });
    /* Marks in the order the values were given, so the arrow keys follow it. */
    [...P.got.values()].forEach(({ c, p }) => { const n = mark(sv('path', { d: dPath(c), fill: PAL[0], 'fill-opacity': shade(cls(p.value)).toFixed(2), stroke: C.bg, 'stroke-width': '0.6' }), p.label || c.name, withUnit(p.value, u)); g.append(n); });
    /* The key: five equal steps from the lowest value to the highest. */
    const ky = H - 30, kw = Math.min(56, (W - 40) / (K + 1));
    for (let k = 0; k < (vals.length ? K : 0); k++) {
      const a = lo + (hi - lo) * k / K, b = lo + (hi - lo) * (k + 1) / K;
      svg.append(sv('rect', { x: 16 + k * kw, y: ky, width: kw - 2, height: 10, fill: PAL[0], 'fill-opacity': shade(k).toFixed(2) }));
      if (k === 0 || hi !== lo) svg.append(sv('text', Object.assign({ x: 16 + k * kw, y: ky + 24 }, AX, { 'font-size': '10' }), fmt(a)));
      if (k === K - 1 && hi !== lo) svg.append(sv('text', Object.assign({ x: 16 + (k + 1) * kw - 2, y: ky + 24, 'text-anchor': 'end' }, AX, { 'font-size': '10' }), fmt(b)));
    }
    svg.append(sv('rect', { x: 16 + K * kw + 12, y: ky, width: 10, height: 10, fill: C.bg, stroke: C.edge }));
    svg.append(sv('text', Object.assign({ x: 16 + K * kw + 26, y: ky + 9 }, AX, { 'font-size': '10' }), tr('No data') + (u ? '  ·  ' + u : '')));
    return { svg, marks, shape: 'map', note };
  }
  /* A FORMULA, READ WITHOUT eval (finding 15). Numbers, x, the chart's own
     parameters, + - * / ^, brackets and a fixed set of functions - nothing
     else is accepted, so a formula can only ever compute a number. "2x" is
     2 * x; "-x^2" is -(x^2). Returns a function of an object holding x and
     the parameters, or null when the formula cannot be read. */
  const FN1 = { sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, sqrt: Math.sqrt, abs: Math.abs, ln: Math.log, log: Math.log10, exp: Math.exp, floor: Math.floor, ceil: Math.ceil, round: Math.round };
  const FN2 = { min: Math.min, max: Math.max };
  const CONSTS = { pi: Math.PI, e: Math.E };
  const RESERVED = (n) => n === 'x' || n in FN1 || n in FN2 || n in CONSTS;
  function formula(src, names){
    const s = String(src || '').replace(/[−–]/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/');
    if (!s.trim() || s.length > 200) return null;
    const toks = []; let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }
      const num = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(s.slice(i));
      if (num) { toks.push({ t: 'n', v: +num[0] }); i += num[0].length; continue; }
      const w = /^[A-Za-z_]\w*/.exec(s.slice(i));
      if (w) { toks.push({ t: 'w', v: w[0] }); i += w[0].length; continue; }
      if ('+-*/^(),'.includes(ch)) { toks.push({ t: ch }); i++; continue; }
      return null;
    }
    let p = 0, depth = 0;
    const eat = (t) => (toks[p] && toks[p].t === t) ? toks[p++] : null;
    const fail = () => { throw new Error('formula'); };
    function primary(){
      const k = toks[p++]; if (!k) fail();
      if (k.t === 'n') { const v = k.v; return () => v; }
      if (k.t === '(') { const a = sum(); if (!eat(')')) fail(); return a; }
      if (k.t !== 'w') fail();
      const n = k.v;
      if (n in FN1 || n in FN2) {
        if (!eat('(')) fail();
        const a = sum(); let b = null;
        if (n in FN2) { if (!eat(',')) fail(); b = sum(); }
        if (!eat(')')) fail();
        const f = FN1[n] || FN2[n];
        return b ? (v) => f(a(v), b(v)) : (v) => f(a(v));
      }
      if (names.has(n)) return (v) => v[n];
      if (n in CONSTS) { const c = CONSTS[n]; return () => c; }
      fail();
    }
    function power(){ const a = primary(); if (eat('^')) { const b = unary(); return (v) => Math.pow(a(v), b(v)); } return a; }
    function unary(){
      if (++depth > 80) fail();
      let r;
      if (eat('-')) { const a = unary(); r = (v) => -a(v); } else if (eat('+')) r = unary(); else r = power();
      depth--; return r;
    }
    function term(){
      let a = unary();
      for (;;) {
        if (eat('*')) { const l = a, r = unary(); a = (v) => l(v) * r(v); }
        else if (eat('/')) { const l = a, r = unary(); a = (v) => l(v) / r(v); }
        else if (toks[p] && (toks[p].t === 'w' || toks[p].t === '(')) { const l = a, r = unary(); a = (v) => l(v) * r(v); }
        else return a;
      }
    }
    function sum(){
      let a = term();
      for (;;) {
        if (eat('+')) { const l = a, r = term(); a = (v) => l(v) + r(v); }
        else if (eat('-')) { const l = a, r = term(); a = (v) => l(v) - r(v); }
        else return a;
      }
    }
    try { const f = sum(); return p === toks.length ? f : null; } catch (e) { return null; }
  }
  try { window._pcFormula = (src, names) => formula(src, new Set(names || ['x'])); } catch (e) {}

  /* Where the first two curves cross, found by a sign change in their
     difference and halving (60 steps) - worked out, not taken from the
     engine. Up to three crossings. */
  function crossings(f, g, P, x0, x1){
    const at = (x) => { const v = Object.assign(Object.create(null), P, { x }); return f(v) - g(v); };
    const out = [], N = 400;
    let xa = x0, da = at(xa);
    for (let k = 1; k <= N && out.length < 3; k++) {
      const xb = x0 + (x1 - x0) * k / N, db = at(xb);
      if (isFinite(da) && isFinite(db)) {
        if (da === 0) { if (!out.length || Math.abs(out[out.length - 1] - xa) > 1e-9) out.push(xa); }
        else if (da * db < 0) {
          let lo = xa, hi = xb, dl = da;
          for (let it = 0; it < 60; it++) { const m = (lo + hi) / 2, dm = at(m); if (!isFinite(dm)) break; if (dl * dm <= 0) hi = m; else { lo = m; dl = dm; } }
          /* A jump across an asymptote is not a crossing. */
          const xm = (lo + hi) / 2; if (Math.abs(at(xm)) < 1e-6 * (1 + Math.abs(f(Object.assign(Object.create(null), P, { x: xm }))))) out.push(xm);
        }
      }
      xa = xb; da = db;
    }
    if (isFinite(da) && da === 0 && (!out.length || Math.abs(out[out.length - 1] - xa) > 1e-9) && out.length < 3) out.push(xa);
    return out;
  }
  const round4 = (v) => +(+v).toPrecision(6);
  function fnSVG(spec, W, P){
    const H = W < 480 ? 280 : 340, [x0, x1] = spec.x, F = spec.fns;
    const svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, class: 'cht-svg', role: 'img' });
    svg.append(sv('title', {}, spec.title || tr('Graph')));
    const marks = [];
    const mark = (node, label, text) => { node.append(sv('title', {}, label + ': ' + text)); node.setAttribute('data-i', marks.length); marks.push([node, label, text]); svg.append(node); return node; };
    const N = Math.max(120, Math.min(600, Math.round(W - 68)));
    const pts = F.map(f => { const out = []; for (let k = 0; k <= N; k++) { const x = x0 + (x1 - x0) * k / N, y = f.fn(Object.assign(Object.create(null), P, { x })); out.push([x, isFinite(y) ? y : null]); } return out; });
    let ylo, yhi;
    if (spec.y) [ylo, yhi] = spec.y;
    else {
      /* Without a stated range, the middle 96% of the values set it, so one
         asymptote does not flatten the rest of the curve. */
      const all = [].concat(...pts.map(r => r.map(q => q[1]).filter(v => v != null))).sort((a, b) => a - b);
      if (!all.length) { ylo = -1; yhi = 1; } else { ylo = all[Math.floor(all.length * 0.02)]; yhi = all[Math.ceil(all.length * 0.98) - 1]; }
      if (spec.zero !== false) { ylo = Math.min(ylo, 0); yhi = Math.max(yhi, 0); }
    }
    const [ymin, ymax, ystep] = nice(ylo, yhi), yr = (ymax - ymin) || 1, [xmin, xmax, xstep] = nice(x0, x1);
    const pL = padL(ymin, ymax, ystep, spec.yLabel), pR = 16, pT = 16, pB = 46, iw = W - pL - pR, ih = H - pT - pB;
    const X = (v) => pL + iw * ((v - x0) / ((x1 - x0) || 1)), Y = (v) => pT + ih * (1 - (v - ymin) / yr);
    for (const v of ticks(ymin, ymax, ystep)) {
      svg.append(sv('line', { x1: pL, y1: Y(v), x2: W - pR, y2: Y(v), stroke: v === 0 ? C.line : 'rgba(139,146,154,.18)', 'stroke-width': v === 0 ? '1.5' : '1' }));
      svg.append(sv('text', Object.assign({ x: pL - 8, y: Y(v) + 4, 'text-anchor': 'end' }, AX), fmt(v)));
    }
    for (const v of ticks(xmin, xmax, xstep)) {
      if (v < x0 - 1e-9 || v > x1 + 1e-9) continue;
      svg.append(sv('line', { x1: X(v), y1: pT, x2: X(v), y2: pT + ih, stroke: v === 0 ? C.line : 'rgba(139,146,154,.12)', 'stroke-width': v === 0 ? '1.5' : '1' }));
      svg.append(sv('text', Object.assign({ x: X(v), y: H - pB + 18, 'text-anchor': 'middle' }, AX), fmt(v)));
    }
    if (spec.xLabel) svg.append(sv('text', Object.assign({ x: pL + iw / 2, y: H - 8, 'text-anchor': 'middle' }, AX), spec.xLabel));
    if (spec.yLabel) svg.append(sv('text', Object.assign({ x: 12, y: pT + ih / 2, 'text-anchor': 'middle', transform: `rotate(-90 12 ${pT + ih / 2})` }, AX), spec.yLabel));
    const clip = 'fc' + Math.random().toString(36).slice(2, 9), defs = sv('defs', {}), cp = sv('clipPath', { id: clip });
    cp.append(sv('rect', { x: pL, y: pT, width: iw, height: ih })); defs.append(cp); svg.append(defs);
    const g = sv('g', { 'clip-path': 'url(#' + clip + ')' }); svg.append(g);
    const far = yr * 4;
    pts.forEach((r, k) => {
      let d = '', pen = false;
      for (const [x, y] of r) {
        if (y == null || y < ymin - far || y > ymax + far) { pen = false; continue; }
        d += (pen ? 'L' : 'M') + X(x).toFixed(2) + ' ' + Y(y).toFixed(2); pen = true;
      }
      if (d) g.append(sv('path', { d, fill: 'none', stroke: PAL[k % PAL.length], 'stroke-width': '2.5', 'stroke-dasharray': DASH[k % DASH.length], 'stroke-linejoin': 'round' }));
    });
    const cross = spec.intersect && F.length >= 2 ? crossings(F[0].fn, F[1].fn, P, x0, x1) : [];
    const pts2 = cross.map(x => [x, F[0].fn(Object.assign(Object.create(null), P, { x }))]).filter(q => isFinite(q[1]) && q[1] >= ymin && q[1] <= ymax);
    pts2.forEach(([x, y]) => {
      svg.append(sv('line', { x1: X(x), y1: Y(y), x2: X(x), y2: pT + ih, stroke: C.mu, 'stroke-dasharray': '3 3' }));
      svg.append(sv('line', { x1: pL, y1: Y(y), x2: X(x), y2: Y(y), stroke: C.mu, 'stroke-dasharray': '3 3' }));
      mark(sv('circle', { cx: X(x), cy: Y(y), r: 5, fill: C.tx, stroke: C.bg, 'stroke-width': '2' }), spec.intersectLabel || tr('Crossing'), (spec.xLabel || 'x') + ' ' + fmt(round4(x)) + ', ' + (spec.yLabel || 'y') + ' ' + fmt(round4(y)));
    });
    return { svg, marks, shape: 'function', cross: pts2 };
  }
  /* The rows behind a chart: what the table shows and the CSV holds. */
  function chartRows(spec){
    const un = spec.unit ? ' (' + spec.unit + ')' : '';
    if (spec.series) return [[tr('Label')].concat(spec.series.map(x => x.name + un)), spec.labels.map((l, i) => [l].concat(spec.series.map(x => x.values[i])))];
    if (spec.fns) {
      const P = Object.create(null); spec.params.forEach(q => { P[q.id] = q.value; });
      return [[spec.xLabel || 'x'].concat(spec.fns.map(f => f.label)), Array.from({ length: 11 }, (_, k) => { const x = round4(spec.x[0] + (spec.x[1] - spec.x[0]) * k / 10); return [x].concat(spec.fns.map(f => { const y = f.fn(Object.assign(Object.create(null), P, { x })); return isFinite(y) ? round4(y) : null; })); })];
    }
    if (spec.bins) return [[tr('From') + un, tr('To') + un, tr('Count')], spec.bins.map(b => [b.a, b.b, b.n])];
    if (spec.steps) return [[tr('Label'), tr('Change') + un, tr('Running total') + un], spec.steps.map(x => [x.label, x.total ? '' : +(x.to - x.from).toFixed(10), +x.to.toFixed(10)])];
    if (spec.boxes) return [[tr('Group'), tr('Count'), tr('Lowest') + un, tr('Lower quartile') + un, tr('Median') + un, tr('Upper quartile') + un, tr('Highest') + un, tr('Outliers')], spec.boxes.map(b => [b.label, b.n, Math.min(b.min, ...b.out), round4(b.q1), round4(b.med), round4(b.q3), Math.max(b.max, ...b.out), b.out.join(' ')])];
    if (spec.bubbles) return [[tr('Label'), spec.xLabel || 'x', (spec.yLabel || 'y') + un, spec.sizeLabel || tr('size')], spec.bubbles.map(x => [x.label, x.x, x.y, x.size])];
    if (spec.radar) return [[tr('Label')].concat(spec.radar.map(x => x.name + un)), spec.labels.map((l, i) => [l].concat(spec.radar.map(x => x.values[i])))];
    if (spec.candles) return [[tr('Label'), tr('Open') + un, tr('High') + un, tr('Low') + un, tr('Close') + un], spec.candles.map(k => [k.label, k.o, k.h, k.l, k.c])];
    if (spec.places) return [[tr('Country'), tr('Code'), tr('Value') + un], spec.places.map(x => [x.label, x.code.toUpperCase(), x.value])];
    if (spec.nodes) return [[tr('From'), tr('To'), tr('Label')], spec.edges.map(e => [spec.nodes[e.a].label, spec.nodes[e.b].label, e.label || (e.w != null ? e.w : '')])];
    if (spec.type === 'scatter') return [[tr('Label'), spec.xLabel || 'x', spec.yLabel || 'y'], spec.data.map(x => [x.label, x.x, x.y])];
    return [[tr('Label'), tr('Value') + un], spec.data.map(x => [x.label, x.value])];
  }
  /* What a screen reader hears first: the kind, how many values, the range,
     what is missing, and where it came from. */
  function chartDesc(spec, shape){
    if (spec.fns) {
      let s = tr('Graph') + '. ' + spec.fns.map(f => f.label + (f.label.indexOf(f.expr) < 0 ? ': y = ' + f.expr : '')).join('; ') + '. ' + fill('x from {0} to {1}.', fmt(spec.x[0]), fmt(spec.x[1]));
      if (spec.params.length) s += ' ' + spec.params.map(q => q.label + ' ' + fmt(q.value) + (q.unit ? ' ' + q.unit : '')).join(', ') + '.';
      if (spec.source) s += ' ' + tr('Source:') + ' ' + spec.source;
      return s;
    }
    if (spec.bins) {
      let s = tr('Histogram') + '. ' + fill('{0} values in {1} bins of width {2}, from {3} to {4}.', spec.count, spec.bins.length, fmt(spec.width), withUnit(spec.min, spec.unit), withUnit(spec.max, spec.unit));
      if (spec.dropped) s += ' ' + fill('{0} were not numbers and are left out.', spec.dropped);
      if (spec.source) s += ' ' + tr('Source:') + ' ' + spec.source;
      return s;
    }
    if (spec.steps) {
      const last = spec.steps[spec.steps.length - 1];
      let s = tr('Waterfall chart') + '. ' + fill('From 0 to {0} in {1} steps.', withUnit(last.to, spec.unit), spec.steps.filter(x => !x.total).length);
      if (spec.source) s += ' ' + tr('Source:') + ' ' + spec.source;
      return s;
    }
    const src_ = spec.source ? ' ' + tr('Source:') + ' ' + spec.source : '';
    if (spec.boxes) return tr('Box plot') + '. ' + fill('{0} groups, {1} values.', spec.boxes.length, spec.boxes.reduce((a, b) => a + b.n, 0)) + ' ' + spec.boxes.map(b => b.label + ': ' + fill('median {0}', withUnit(b.med, spec.unit))).join('; ') + '.' + src_;
    if (spec.bubbles) return tr('Bubble chart') + '. ' + fill('{0} points; the area of each bubble shows {1}.', spec.bubbles.length, spec.sizeLabel || tr('size')) + src_;
    if (spec.radar) return tr('Radar chart') + '. ' + fill('{0} series over {1} axes: {2}.', spec.radar.length, spec.labels.length, spec.labels.join(', ')) + src_;
    if (spec.candles) { const K = spec.candles; return tr('Candlestick chart') + '. ' + fill('{0} periods, from {1} to {2}; lowest {3}, highest {4}.', K.length, K[0].label, K[K.length - 1].label, withUnit(Math.min(...K.map(k => k.l)), spec.unit), withUnit(Math.max(...K.map(k => k.h)), spec.unit)) + src_; }
    if (spec.places) { const v = spec.places.map(x => x.value); return tr('Map') + '. ' + fill('{0} countries, from {1} to {2}.', spec.places.length, withUnit(Math.min(...v), spec.unit), withUnit(Math.max(...v), spec.unit)) + src_; }
    if (spec.nodes) return tr('Network diagram') + '. ' + fill('{0} nodes and {1} links.', spec.nodes.length, spec.edges.length) + src_;
    if (spec.series) {
      const all = [].concat(...spec.series.map(x => x.values)).filter(x => x != null);
      const kind = { bar: spec.stacked ? 'Stacked bar chart' : 'Grouped bar chart', line: 'Line chart', area: spec.stacked ? 'Stacked area chart' : 'Area chart' }[spec.type] || 'Chart';
      let s = tr(kind) + '. ' + fill('{0} series over {1} categories, from {2} to {3}.', spec.series.length, spec.labels.length, withUnit(Math.min(...all), spec.unit), withUnit(Math.max(...all), spec.unit)) + ' ' + spec.series.map(x => x.name).join(', ') + '.';
      if (spec.missing) s += ' ' + fill('{0} with no data.', spec.missing);
      if (spec.source) s += ' ' + tr('Source:') + ' ' + spec.source;
      return s;
    }
    const v = spec.type === 'scatter' ? spec.data.map(x => x.y) : spec.data.map(x => x.value).filter(x => x != null);
    const kinds = { bar: 'Bar chart', hbar: 'Bar chart', line: 'Line chart', area: 'Area chart', scatter: 'Scatter chart', pie: 'Pie chart', donut: 'Donut chart' };
    let s = tr(kinds[shape || spec.type] || 'Chart') + '. ' + fill('{0} values, from {1} to {2}.', v.length, withUnit(Math.min(...v), spec.unit), withUnit(Math.max(...v), spec.unit));
    if (spec.missing) s += ' ' + fill('{0} with no data.', spec.missing);
    if (spec.source) s += ' ' + tr('Source:') + ' ' + spec.source;
    return s;
  }
  /* Under every chart: its numbers as a table and the rows as a CSV. The
     drawing itself is saved as a picture is (saveable). */
  function chartTools(root, spec, svg){
    const row = el('div', 'pc-row cht-tools');
    const tbtn = btn('pc-b', tr('Show the numbers')), csvB = btn('pc-b', tr('Download CSV'));
    tbtn.setAttribute('aria-expanded', 'false');
    row.append(tbtn, csvB);
    const tbl = el('table', 'cht-table'); tbl.hidden = true;
    const [cols, rows] = chartRows(spec);
    if (spec.title) tbl.append(el('caption', '', spec.title));
    const head = el('tr'); cols.forEach(h => { const th = el('th', '', h); th.setAttribute('scope', 'col'); head.append(th); });
    tbl.append(head);
    rows.forEach(r => { const tr_ = el('tr'); r.forEach(v => tr_.append(el('td', '', v == null ? tr('No data') : v))); tbl.append(tr_); });
    tbtn.onclick = () => { tbl.hidden = !tbl.hidden; tbtn.setAttribute('aria-expanded', String(!tbl.hidden)); tbtn.textContent = tbl.hidden ? tr('Show the numbers') : tr('Hide the numbers'); };
    const name = (String(spec.title || 'chart').replace(/[^\p{L}\p{N} _-]+/gu, '').trim().slice(0, 60) || 'chart');
    const save = (blob, ext) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name + '.' + ext; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
    /* A label that starts like a formula is quoted, so a spreadsheet shows it
       rather than running it; numbers are written as numbers. */
    const cell = (v) => typeof v === 'number' ? String(v) : v == null ? '' : '"' + String(/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""') + '"';
    csvB.onclick = () => save(new Blob(['﻿' + [cols, ...rows].map(r => r.map((v, i) => i === 0 || typeof v !== 'number' ? cell(v == null ? null : String(v)) : cell(v)).join(',')).join('\r\n')], { type: 'text/csv' }), 'csv');
    root.append(row, tbl);
  }
  /* SAVED THE WAY A PICTURE IS SAVED (owner, Dec 9: no "Download PNG"
     buttons; press and hold on a phone, right-click on a computer, as with
     the leading assistants). A drawing stays SVG - crisp at any size, read by
     a screen reader, its values read by keyboard - and an exact PNG of it,
     drawn at twice the size, lies over it, invisible: the browser's own
     Save image, Copy image and Save to Photos act on that. Pointing still
     reaches the drawing underneath. */
  function saveable(svg, W, H, onPoint){
    const box = el('span', 'pc-save');
    const img = el('img', 'pc-save-img');
    img.alt = ''; img.setAttribute('aria-hidden', 'true');
    box.append(svg, img);
    const c = svg.cloneNode(true); c.setAttribute('xmlns', NS); c.setAttribute('width', W * 2); c.setAttribute('height', H * 2);
    const pic = new Image();
    pic.onload = () => {
      const cv = document.createElement('canvas'); cv.width = W * 2; cv.height = H * 2;
      const x = cv.getContext('2d'); x.fillStyle = C.bg; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(pic, 0, 0, cv.width, cv.height);
      cv.toBlob(b => { if (!b) return; img.src = URL.createObjectURL(b); }, 'image/png');
    };
    pic.onerror = () => { console.warn('[AMV] a drawing could not be turned into a picture to save'); };
    pic.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(c));
    if (onPoint) {
      const through = (e) => { const under = document.elementsFromPoint(e.clientX, e.clientY).find(n => n !== img && svg.contains(n)); if (under) onPoint({ target: under }); };
      img.addEventListener('pointermove', through); img.addEventListener('click', through);
    }
    return box;
  }
  /* Every diagram (mind map, flowchart, ...) is made saveable where it stands. */
  function drawTools(root, svg, name, W, H){
    const at = el('span'); svg.replaceWith(at); at.replaceWith(saveable(svg, W, H));
  }
  const head = (root, kind, spec, fallbackTitle) => { root.textContent = ''; root.className = 'gui-lazy pc ' + kind; root.setAttribute('role', 'group'); root.setAttribute('aria-label', spec.title || tr(fallbackTitle)); if (spec.title) root.append(el('div', 'pc-t pc-t-solo', spec.title)); };
  /* Wrap a label into lines of about n characters for an SVG box. */
  const wrap = (s, n) => { const out = []; let cur = ''; for (const w of String(s).split(/\s+/)) { if ((cur + ' ' + w).trim().length > n && cur) { out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); } if (cur) out.push(cur); return out.slice(0, 3); };

  /* ── Timeline: dated events down a line. ── */
  function timeline(root, spec){
    head(root, 'tl', spec, 'Timeline');
    const ol = el('ol', 'tl-list');
    spec.events.forEach(e => { const li = el('li', 'tl-i'); li.append(el('span', 'tl-d', e.date || ''), el('span', 'tl-dot'));
      const b = el('div', 'tl-b'); b.append(el('div', 'tl-t', e.title)); if (e.detail) b.append(el('div', 'tl-x', e.detail)); li.append(b); ol.append(li); });
    root.append(ol);
  }

  /* ── Concept map (Dec 8, DETAILS 319): ideas joined by NAMED links - "causes",
     "is part of" - which is what a mind map's tree cannot say. The idea with
     the most links sits in the middle and the rest round it; every link is an
     arrow with its words on it, and the same relationships are written out as
     a list under the drawing for a screen reader or a small screen. ── */
  function conceptmap(root, spec){
    head(root, 'pc-cmap', spec, 'Concept map');
    const deg = new Map(spec.concepts.map(c => [c, 0]));
    spec.links.forEach(l => { deg.set(l.from, deg.get(l.from) + 1); deg.set(l.to, deg.get(l.to) + 1); });
    const center = spec.concepts.slice().sort((a, b) => deg.get(b) - deg.get(a))[0];
    /* Every word of a name is shown: lines of 18 characters at most, a word
       longer than that broken across lines rather than run out of its box. */
    const lines = (c, m = 18) => { const out = []; let cur = '';
      for (let w of String(c).split(/\s+/)) { while (Array.from(w).length > m) { if (cur) { out.push(cur); cur = ''; } const a = Array.from(w); out.push(a.slice(0, m - 1).join('') + '-'); w = a.slice(m - 1).join(''); }
        if (Array.from((cur + ' ' + w).trim()).length > m && cur) { out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }
      if (cur) out.push(cur); return out; };
    const box = (c) => 14 * lines(c).length + 14;
    /* Round the ring in the order the links walk (depth first from the
       middle), so a chain - A causes B causes C - sits side by side and its
       arrows run round the edge instead of across the middle. */
    const nb = new Map(spec.concepts.map(c => [c, []]));
    spec.links.forEach(l => { nb.get(l.from).push(l.to); nb.get(l.to).push(l.from); });
    const ring = [], seen = new Set([center]);
    const walk = (c) => { for (const d of nb.get(c)) if (!seen.has(d)) { seen.add(d); ring.push(d); walk(d); } };
    walk(center); spec.concepts.forEach(c => { if (!seen.has(c)) { seen.add(c); ring.push(c); walk(c); } });
    const n = ring.length;
    /* An ellipse, not a circle: the boxes are wide and short. The gap between
       two boxes holds the longest link name with room to spare, across the
       top and from the middle out; down the sides it holds the tallest box. */
    /* A link's name wraps at 12 characters (two lines at most - it is 30 at
       most), which keeps the gap it needs, and so the drawing, narrow enough
       for its words to stay a readable size. */
    const BW = 132, lab = (t) => lines(t, 12), labW = (t) => Math.max(...lab(t).map(x => Array.from(x).length)) * 6.4 + 14, labH = (t) => 13 * lab(t).length + 6;
    const L = Math.max(40, ...spec.links.map(l => l.label ? labW(l.label) : 0)), LH = Math.max(18, ...spec.links.map(l => l.label ? labH(l.label) : 0)), span = BW + L + 30;
    const HM = Math.max(...spec.concepts.map(box));
    /* Then measured, not estimated: every pair of boxes is checked, and the
       ring grows until two linked boxes have room for the link's name between
       them (side by side or one above the other) and two unlinked ones do not
       touch. */
    const linked = new Set(spec.links.map(l => l.from + '\n' + l.to).concat(spec.links.map(l => l.to + '\n' + l.from)));
    let Rx = span, Ry = HM + LH + 46, at;
    for (let k = 0; k < 60; k++) {
      at = new Map([[center, [0, 0]]]);
      ring.forEach((c, i) => { const a = -Math.PI / 2 + 2 * Math.PI * i / n; at.set(c, [Rx * Math.cos(a), Ry * Math.sin(a)]); });
      const clear = spec.concepts.every((p, i) => spec.concepts.slice(i + 1).every(q => {
        const [px, py] = at.get(p), [qx, qy] = at.get(q), gx = Math.abs(px - qx) - BW, gy = Math.abs(py - qy) - (box(p) + box(q)) / 2;
        return linked.has(p + '\n' + q) ? (gx >= L + 30 || gy >= LH + 28) : (gx >= 24 || gy >= 18); }));
      if (clear) break;
      Rx *= 1.05; Ry *= 1.05;
    }
    const svg = sv('svg', { class: 'cht-svg pc-cmap-svg', role: 'img', 'aria-label': spec.title || center });
    const defs = sv('defs', {}), mk = sv('marker', { id: 'pcm-a' + keyOf(JSON.stringify(spec)), viewBox: '0 0 10 10', refX: '9', refY: '5', markerWidth: '7', markerHeight: '7', orient: 'auto-start-reverse' });
    mk.append(sv('path', { d: 'M0 0L10 5L0 10z', fill: C.line })); defs.append(mk); svg.append(defs);
    /* The frame is fitted to what is drawn, so there is no empty band round it. */
    let x0 = Infinity, y0 = Infinity, x1m = -Infinity, y1m = -Infinity;
    const fit = (x, y, w, h) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1m = Math.max(x1m, x + w); y1m = Math.max(y1m, y + h); };
    /* A line from the edge of one box to the edge of the other, not centre to centre. */
    const edge = ([x1, y1], [x2, y2], h1, h2) => { const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy) || 1;
      const cut = (h) => Math.min(Math.abs((BW / 2 + 4) * d / (dx || 1e-9)), Math.abs((h / 2 + 4) * d / (dy || 1e-9)));
      const a = cut(h1), b = cut(h2); return [x1 + dx * a / d, y1 + dy * a / d, x2 - dx * b / d, y2 - dy * b / d]; };
    for (const l of spec.links) {
      const [x1, y1, x2, y2] = edge(at.get(l.from), at.get(l.to), box(l.from), box(l.to));
      svg.append(sv('line', { x1, y1, x2, y2, stroke: C.line, 'stroke-width': '1.4', 'marker-end': 'url(#' + mk.getAttribute('id') + ')' }));
      if (l.label) {
        const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, w = labW(l.label), h = labH(l.label);
        svg.append(sv('rect', { x: mx - w / 2, y: my - h / 2, width: w, height: h, rx: 9, fill: C.bg, stroke: C.edge }));
        lab(l.label).forEach((ln, k) => svg.append(sv('text', Object.assign({ x: mx, y: my - h / 2 + 13 + k * 13, 'text-anchor': 'middle' }, AX, { 'font-size': '11', fill: C.t2 }), ln)));
        fit(mx - w / 2, my - h / 2, w, h);
      }
    }
    for (const c of spec.concepts) {
      const [x, y] = at.get(c), ls = lines(c), h = box(c), main = c === center;
      const g = sv('g', {}); g.append(sv('title', {}, c));
      g.append(sv('rect', { x: x - BW / 2, y: y - h / 2, width: BW, height: h, rx: 9, fill: main ? PAL[0] : C.box, stroke: main ? PAL[0] : C.edge, 'stroke-width': '1.2' }));
      ls.forEach((ln, k) => g.append(sv('text', { x, y: y - h / 2 + 19 + k * 14, 'text-anchor': 'middle', fill: main ? '#fff' : C.tx, 'font-size': '12', 'font-weight': main ? '600' : '400', 'font-family': 'Inter, system-ui, sans-serif' }, ln)));
      svg.append(g); fit(x - BW / 2, y - h / 2, BW, h);
    }
    const P = 14, W = Math.ceil(x1m - x0 + 2 * P), H = Math.ceil(y1m - y0 + 2 * P);
    svg.setAttribute('viewBox', `${Math.floor(x0 - P)} ${Math.floor(y0 - P)} ${W} ${H}`);
    const w = el('div', 'mm-wrap'); w.append(svg); root.append(w);
    const det = el('details', 'pc-cmap-list'); det.open = true;
    det.append(el('summary', '', fill('Relationships ({0})', spec.links.length)));
    const ol = el('ol');
    spec.links.forEach(l => { const li = el('li'); li.append(el('b', '', l.from), ' ' + (l.label || '\u2192') + ' ', el('b', '', l.to)); ol.append(li); });
    det.append(ol); root.append(det);
    drawTools(root, svg, spec.title || center, W, H);
  }

  /* ── Mind map: the centre on the left, branches to the right, laid out as a tree. ── */
  function mindmap(root, spec){
    head(root, 'mm', spec, 'Mind map');
    const leaves = (t) => t.children.length ? t.children.reduce((a, c) => a + leaves(c), 0) : 1;
    const depth = (t) => 1 + (t.children.length ? Math.max(...t.children.map(depth)) : 0);
    const D = depth(spec.root), rowH = 34, colW = 190, W = Math.max(560, D * colW + 40), H = Math.max(120, leaves(spec.root) * rowH + 20);
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'cht-svg mm-svg', role: 'img', 'aria-label': spec.root.label });
    let next = 10;
    const place = (t, d) => { if (!t.children.length) { t.y = next + rowH / 2; next += rowH; } else { t.children.forEach(c => place(c, d + 1)); t.y = (t.children[0].y + t.children[t.children.length - 1].y) / 2; } t.x = 16 + d * colW; t.d = d; };
    place(spec.root, 0);
    const draw = (t, ci) => {
      t.children.forEach((c, i) => {
        const col = t.d === 0 ? PAL[i % PAL.length] : ci;
        svg.append(sv('path', { d: `M${t.x + 150} ${t.y}C${t.x + 175} ${t.y} ${c.x - 25} ${c.y} ${c.x} ${c.y}`, fill: 'none', stroke: col, 'stroke-width': t.d === 0 ? 2.5 : 1.5, 'stroke-opacity': '.8' }));
        draw(c, col);
      });
      const lines = wrap(t.label, t.d === 0 ? 18 : 22);
      const h = 14 * lines.length + 12;
      svg.append(sv('rect', { x: t.x, y: t.y - h / 2, width: 150, height: h, rx: 8, fill: t.d === 0 ? '#5784da' : C.box, stroke: t.d === 0 ? '#5784da' : (ci || C.edge), 'stroke-width': 1.2 }));
      lines.forEach((ln, k) => svg.append(sv('text', { x: t.x + 75, y: t.y - h / 2 + 18 + k * 14, 'text-anchor': 'middle', fill: t.d === 0 ? '#fff' : C.tx, 'font-size': t.d === 0 ? 13 : 12, 'font-weight': t.d === 0 ? '600' : '400', 'font-family': 'Inter, system-ui, sans-serif' }, ln)));
    };
    draw(spec.root, null);
    const wrapEl = el('div', 'mm-wrap'); wrapEl.append(svg); root.append(wrapEl);
    drawTools(root, svg, spec.title || spec.root.label, W, H);
  }

  /* ── Flowchart: steps in rows by how far they are from the start; a
     decision is a diamond, start and end are rounded; arrows between. ── */
  function flowchart(root, spec){
    head(root, 'fl', spec, 'Flowchart');
    const by = new Map(spec.steps.map(s => [s.id, s]));
    const first = spec.steps.find(s => s.kind === 'start') || spec.steps[0];
    const level = new Map([[first.id, 0]]), q = [first.id];
    while (q.length) { const id = q.shift(); for (const t of by.get(id).next) if (!level.has(t.to)) { level.set(t.to, level.get(id) + 1); q.push(t.to); } }
    let extra = Math.max(...level.values()) + 1;
    spec.steps.forEach(s => { if (!level.has(s.id)) level.set(s.id, extra++); });
    const rows = []; spec.steps.forEach(s => { const l = level.get(s.id); (rows[l] = rows[l] || []).push(s); });
    const BW = 150, BH = 46, GX = 40, GY = 56, W = Math.max(560, Math.max(...rows.map(r => r.length)) * (BW + GX) + GX), H = rows.length * (BH + GY) + 20;
    const pos = new Map();
    rows.forEach((r, l) => { const tw = r.length * BW + (r.length - 1) * GX, x0 = (W - tw) / 2; r.forEach((s, i) => pos.set(s.id, { x: x0 + i * (BW + GX), y: 16 + l * (BH + GY) })); });
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'cht-svg fl-svg', role: 'img', 'aria-label': spec.title || tr('Flowchart') });
    const defs = sv('defs', {}); const mk = sv('marker', { id: 'fl-arrow-' + Math.random().toString(36).slice(2, 7), viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' });
    mk.append(sv('path', { d: 'M0 0L10 5L0 10z', fill: C.mu })); defs.append(mk); svg.append(defs);
    spec.steps.forEach(s => s.next.forEach(t => {
      const a = pos.get(s.id), b = pos.get(t.to);
      const x1 = a.x + BW / 2, y1 = a.y + BH, x2 = b.x + BW / 2, y2 = b.y - 2;
      const up = y2 <= y1;
      const d = up ? `M${a.x + BW} ${a.y + BH / 2}C${a.x + BW + 50} ${a.y + BH / 2} ${b.x + BW + 50} ${b.y + BH / 2} ${b.x + BW + 2} ${b.y + BH / 2}` : `M${x1} ${y1}C${x1} ${y1 + 28} ${x2} ${y2 - 28} ${x2} ${y2}`;
      svg.append(sv('path', { d, fill: 'none', stroke: C.mu, 'stroke-width': 1.5, 'marker-end': `url(#${mk.getAttribute('id')})` }));
      if (t.label) svg.append(sv('text', Object.assign({ x: (x1 + x2) / 2 + 6, y: up ? a.y : (y1 + y2) / 2, 'text-anchor': 'start' }, AX, { fill: C.t2 }), t.label));
    }));
    spec.steps.forEach(s => {
      const p = pos.get(s.id), cx = p.x + BW / 2, cy = p.y + BH / 2;
      const fillC = s.kind === 'decision' ? C.dec : (s.kind === 'start' || s.kind === 'end') ? C.top : C.box;
      const strokeC = s.kind === 'decision' ? '#cfa851' : (s.kind === 'start' || s.kind === 'end') ? '#5784da' : C.edge;
      svg.append(s.kind === 'decision'
        ? sv('path', { d: `M${cx} ${p.y - 6}L${p.x + BW + 6} ${cy}L${cx} ${p.y + BH + 6}L${p.x - 6} ${cy}Z`, fill: fillC, stroke: strokeC, 'stroke-width': 1.4 })
        : sv('rect', { x: p.x, y: p.y, width: BW, height: BH, rx: (s.kind === 'start' || s.kind === 'end') ? BH / 2 : 8, fill: fillC, stroke: strokeC, 'stroke-width': 1.4 }));
      const lines = wrap(s.label, s.kind === 'decision' ? 16 : 22);
      lines.forEach((ln, k) => svg.append(sv('text', { x: cx, y: cy + 4 + (k - (lines.length - 1) / 2) * 13, 'text-anchor': 'middle', fill: C.tx, 'font-size': 12, 'font-family': 'Inter, system-ui, sans-serif' }, ln)));
    });
    const wrapEl = el('div', 'mm-wrap'); wrapEl.append(svg); root.append(wrapEl);
    drawTools(root, svg, spec.title || 'flowchart', W, H);
  }

  /* ── Glossary: terms A to Z, with a search box. ── */
  /* ── A product listing (DETAILS 435): copy written for where it will be
     posted, every field counted against that platform's own documented limit
     - by the page, not by the model, which miscounts. A field over its limit
     is shown over, by how much, never cut. Amazon's title limit depends on
     the category and changed in 2025 (sources disagree on the number), so no
     number is claimed for it. Sources, read Dec 8 2026 (docs/RESEARCH.md):
     eBay's Trading API guide and Seller Center (title 80); Etsy's Seller
     Handbook (title 140) and Help Center (13 tags of up to 20 characters,
     letters, numbers and spaces, apostrophes and hyphens not first); Google
     Merchant Center's product data specification (title 150, description
     5,000). ── */
  const LISTING = {
    etsy: { name: 'Etsy', title: 140, tags: 13, tag: 20, tagOk: /^[\p{L}\p{N}][\p{L}\p{N} '\u2019-]*$/u },
    ebay: { name: 'eBay', title: 80 },
    google: { name: 'Google Merchant Center', title: 150, description: 5000 },
    amazon: { name: 'Amazon', note: 'Amazon’s title limit depends on the category and changed in 2025. Check it in Seller Central before you publish.' },
    general: { name: '' },
  };
  function listing(root, spec){
    head(root, 'pc-ls', spec, 'Product listing');
    const P = LISTING[spec.platform] || LISTING.general;
    const len = (t) => Array.from(String(t)).length;
    const problems = [];
    const copy = (text, b) => {
      const done = () => { const was = b.textContent; b.textContent = tr('Copied'); setTimeout(() => { b.textContent = was; }, 1500); };
      try { navigator.clipboard.writeText(text).then(done, () => { b.textContent = tr('Copy failed - select the text instead'); }); }
      catch (e) { b.textContent = tr('Copy failed - select the text instead'); }
    };
    const sub = el('div', 'pc-ls-for', P.name ? fill('For {0}', P.name) : tr('Product listing'));
    root.append(sub);
    const field = (label, text, limit) => {
      const box = el('div', 'pc-ls-f');
      const top = el('div', 'pc-ls-h');
      top.append(el('span', 'pc-ls-l', tr(label)));
      const n = len(text), over = limit && n > limit;
      const cnt = el('span', 'pc-ls-n' + (over ? ' over' : ''), limit ? fill('{0} / {1}', n, limit) : fill('{0} characters', n));
      if (over) { cnt.textContent += ' · ' + fill('{0} over', n - limit); problems.push(fill('{0} is {1} characters over {2}’s {3}', tr(label), n - limit, P.name, limit)); }
      const c = btn('pc-b pc-ls-c', tr('Copy'), fill('Copy the {0}', tr(label).toLowerCase()));
      c.onclick = () => copy(text, c);
      top.append(cnt, c); box.append(top, el('div', 'pc-ls-t', text));
      root.append(box);
    };
    if (spec.name) field('Title', spec.name, P.title);
    if (spec.bullets.length) {
      const box = el('div', 'pc-ls-f'), top = el('div', 'pc-ls-h');
      top.append(el('span', 'pc-ls-l', tr('Key points')));
      const c = btn('pc-b pc-ls-c', tr('Copy'), fill('Copy the {0}', tr('Key points').toLowerCase()));
      c.onclick = () => copy(spec.bullets.map(x => '• ' + x).join('\n'), c);
      top.append(c); const ul = el('ul', 'pc-ls-ul'); spec.bullets.forEach(x => ul.append(el('li', '', x)));
      box.append(top, ul); root.append(box);
    }
    if (spec.description) field('Description', spec.description, P.description);
    if (spec.tags.length) {
      const box = el('div', 'pc-ls-f'), top = el('div', 'pc-ls-h');
      top.append(el('span', 'pc-ls-l', tr('Tags')));
      if (P.tags) {
        const over = spec.tags.length > P.tags;
        top.append(el('span', 'pc-ls-n' + (over ? ' over' : ''), fill('{0} / {1}', spec.tags.length, P.tags)));
        if (over) problems.push(fill('{0} tags - {1} takes {2}', spec.tags.length, P.name, P.tags));
      }
      const c = btn('pc-b pc-ls-c', tr('Copy'), fill('Copy the {0}', tr('Tags').toLowerCase()));
      c.onclick = () => copy(spec.tags.join(', '), c);
      top.append(c);
      const wrap = el('div', 'pc-ls-tags');
      spec.tags.forEach(t => {
        const long = P.tag && len(t) > P.tag, bad = P.tagOk && !P.tagOk.test(t);
        const chip = el('span', 'pc-ls-tag' + (long || bad ? ' over' : ''), t);
        if (long) { chip.setAttribute('title', fill('{0} characters - {1} takes {2}', len(t), P.name, P.tag)); problems.push(fill('Tag “{0}” is {1} characters - {2} takes {3}', t, len(t), P.name, P.tag)); }
        else if (bad) { chip.setAttribute('title', tr('Letters, numbers and spaces only')); problems.push(fill('Tag “{0}” has characters {1} does not take', t, P.name)); }
        wrap.append(chip);
      });
      box.append(top, wrap); root.append(box);
    }
    const st = el('div', 'pc-ls-st'); st.setAttribute('role', 'status');
    if (P.note) { st.classList.add('note'); st.textContent = tr(P.note); }
    else if (!P.name) st.textContent = tr('No platform was named, so no limits are checked.');
    else if (problems.length) { st.classList.add('over'); st.append(el('b', '', fill('Not ready for {0}:', P.name))); const ul = el('ul'); problems.forEach(x => ul.append(el('li', '', x))); st.append(ul); }
    else { st.classList.add('ok'); st.textContent = fill('Fits {0}’s limits.', P.name); }
    root.append(st);
    const row = el('div', 'pc-row');
    const all = btn('pc-b pc-pri', tr('Copy all'));
    all.onclick = () => copy([spec.name, spec.bullets.map(x => '• ' + x).join('\n'), spec.description, spec.tags.join(', ')].filter(Boolean).join('\n\n'), all);
    row.append(all); root.append(row);
  }

  function glossary(root, spec, key){
    head(root, 'gl', spec, 'Glossary');
    const terms = spec.terms.slice().sort((a, b) => a.term.localeCompare(b.term));
    const box = el('input', 'gl-q'); box.type = 'search'; box.placeholder = fill('Search {0} terms', terms.length); box.setAttribute('aria-label', tr('Search the glossary'));
    const dl = el('dl', 'gl-list'), none = el('p', 'gl-none', tr('No term matches.')); none.hidden = true;
    const rows = terms.map(t => { const dt = el('dt', '', t.term), dd = el('dd', '', t.definition); if (t.example) dd.append(el('i', 'gl-ex', t.example)); dl.append(dt, dd); return { t, dt, dd }; });
    box.oninput = () => { const q = box.value.trim().toLowerCase(); let n = 0;
      rows.forEach(r => { const on = !q || r.t.term.toLowerCase().includes(q) || r.t.definition.toLowerCase().includes(q); r.dt.hidden = r.dd.hidden = !on; n += on ? 1 : 0; });
      none.hidden = n > 0; };
    /* A vocabulary list is studied the way a deck is (Dec 8): the same terms
       become cards here, in place, and back again. */
    const study = btn('pc-b gl-study', tr('Study as flashcards'));
    /* A fresh box each way, so the deck's key handler never outlives it. */
    const swap = (n) => { const f = n.cloneNode(false); n.replaceWith(f); return f; };
    study.onclick = () => { const r2 = swap(root), back = btn('pc-b gl-back', tr('Back to the list'));
      flashcards(r2, { title: spec.title, cards: terms.map(t => ({ front: t.term, back: t.definition })) }, key + ':cards');
      back.onclick = () => glossary(swap(r2), spec, key); r2.append(back); try { study.blur(); r2.querySelector('button').focus(); } catch (e) {} };
    const bar = el('div', 'pc-row gl-bar'); bar.append(study);
    root.append(box, dl, none, bar);
  }


  /* ── Matching: press a term, then its match. ── */
  function matching(root, spec, key){
    head(root, 'mt', spec, 'Match the pairs');
    const s = ST.get(key) || { right: spec.pairs.map((p, i) => i).sort(() => Math.random() - 0.5), done: [], misses: 0 };
    ST.set(key, s);
    const grid = el('div', 'mt-grid'), status = el('p', 'pc-n mt-status'); status.setAttribute('aria-live', 'polite');
    const L = el('div', 'mt-col'), R = el('div', 'mt-col');
    let pick = null;
    const draw = () => {
      L.textContent = ''; R.textContent = '';
      spec.pairs.forEach((p, i) => { const b = btn('qz-opt mt-l' + (s.done.includes(i) ? ' right' : '') + (pick === i ? ' mt-on' : ''), p.left); b.disabled = s.done.includes(i); b.setAttribute('aria-pressed', pick === i ? 'true' : 'false'); b.onclick = () => { pick = i; draw(); R.querySelector('button:not([disabled])')?.focus(); }; L.append(b); });
      s.right.forEach((i) => { const b = btn('qz-opt mt-r' + (s.done.includes(i) ? ' right' : ''), spec.pairs[i].right); b.disabled = s.done.includes(i) || pick === null;
        b.onclick = () => { if (pick === null) return; if (pick === i) { s.done.push(i); status.textContent = tr('Correct.'); } else { s.misses++; status.textContent = tr('Not a match - try again.'); b.classList.add('wrong'); setTimeout(() => b.classList.remove('wrong'), 600); } pick = null; draw(); if (s.done.length === spec.pairs.length) status.textContent = fill('All matched, with {0} wrong tries.', s.misses); };
        R.append(b); });
      if (s.done.length < spec.pairs.length && !status.textContent) status.textContent = tr('Choose a term on the left, then its match.');
    };
    grid.append(L, R); root.append(grid, status);
    const again = btn('pc-b', tr('Start over')); again.onclick = () => { s.done = []; s.misses = 0; s.right.sort(() => Math.random() - 0.5); status.textContent = ''; draw(); };
    const row = el('div', 'pc-row'); row.append(again); root.append(row);
    draw();
  }

  /* ── Sequence diagram: who sends what to whom, in order. ── */
  function sequence(root, spec){
    head(root, 'pc-seq', spec, 'Sequence diagram');
    const n = spec.actors.length, GAP = Math.max(120, Math.min(170, 560 / n)), W = Math.max(520, GAP * n + 20), top = 44, RH = 38;
    const H = top + 20 + spec.messages.length * RH + 30, X = (a) => 10 + GAP * (spec.actors.indexOf(a) + 0.5);
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'cht-svg seq-svg', role: 'img', 'aria-label': spec.title || tr('Sequence diagram') });
    const id = 'sq-arrow-' + Math.random().toString(36).slice(2, 7), defs = sv('defs', {}), mk = sv('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' });
    mk.append(sv('path', { d: 'M0 0L10 5L0 10z', fill: C.t2 })); defs.append(mk); svg.append(defs);
    spec.actors.forEach(a => { const x = X(a);
      svg.append(sv('line', { x1: x, y1: top, x2: x, y2: H - 6, stroke: C.edge, 'stroke-dasharray': '4 4' }));
      svg.append(sv('rect', { x: x - GAP / 2 + 8, y: 6, width: GAP - 16, height: 32, rx: 8, fill: C.top, stroke: '#5784da' }));
      svg.append(sv('text', { x, y: 26, 'text-anchor': 'middle', fill: C.tx, 'font-size': 12, 'font-weight': '600', 'font-family': 'Inter, system-ui, sans-serif' }, a.slice(0, 18))); });
    spec.messages.forEach((m, i) => { const y = top + 26 + i * RH, x1 = X(m.from), x2 = X(m.to), at = { fill: 'none', stroke: C.t2, 'stroke-width': 1.4, 'marker-end': `url(#${id})` };
      if (m.reply) at['stroke-dasharray'] = '5 4';
      svg.append(sv('path', Object.assign({ d: x1 === x2 ? `M${x1} ${y}h34v14h-32` : `M${x1} ${y}H${x2 + (x2 > x1 ? -2 : 2)}` }, at)));
      svg.append(sv('text', Object.assign({ x: x1 === x2 ? x1 + 40 : (x1 + x2) / 2, y: y - 6, 'text-anchor': x1 === x2 ? 'start' : 'middle' }, AX, { fill: C.t2 }), (i + 1) + '. ' + (m.text || ''))); });
    const w = el('div', 'mm-wrap'); w.append(svg); root.append(w); drawTools(root, svg, spec.title || 'sequence', W, H);
  }

  /* ── Gantt: tasks as bars against dates. ── */
  function gantt(root, spec){
    head(root, 'pc-gantt', spec, 'Project plan');
    const day = 864e5, T0 = Math.min(...spec.tasks.map(t => t.s)), T1 = Math.max(...spec.tasks.map(t => t.e));
    const LW = 170, W = 600, rowH = 30, H = spec.tasks.length * rowH + 40, span = Math.max(day, T1 - T0);
    const X = (t) => LW + (W - LW - 16) * ((t - T0) / span);
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'cht-svg gt-svg', role: 'img', 'aria-label': spec.title || tr('Project plan') });
    const loc = (typeof _lang === 'function' && _lang() !== 'auto') ? _lang() : undefined;
    const d0 = new Date(T0); d0.setUTCDate(1);
    for (let d = new Date(d0), k = 0; d.getTime() <= T1 && k < 24; d.setUTCMonth(d.getUTCMonth() + 1), k++) {
      const x = X(Math.max(T0, d.getTime()));
      svg.append(sv('line', { x1: x, y1: 18, x2: x, y2: H, stroke: 'rgba(139,146,154,.18)' }));
      svg.append(sv('text', Object.assign({ x: x + 3, y: 12 }, AX), d.toLocaleDateString(loc, { month: 'short', timeZone: 'UTC' })));
    }
    spec.tasks.forEach((t, i) => {
      const y = 24 + i * rowH;
      svg.append(sv('text', Object.assign({ x: LW - 8, y: y + 15, 'text-anchor': 'end' }, AX, { fill: C.t2 }), String(t.name).slice(0, 26)));
      const b = sv('rect', { x: X(t.s), y: y + 4, width: Math.max(4, X(t.e + day) - X(t.s)), height: 16, rx: 4, fill: PAL[i % PAL.length] });
      b.append(sv('title', {}, t.name + ': ' + new Date(t.s).toISOString().slice(0, 10) + ' - ' + new Date(t.e).toISOString().slice(0, 10)));
      svg.append(b);
    });
    root.append(svg); drawTools(root, svg, spec.title || 'plan', W, H);
  }

  /* ── Org chart: people top-down. ── */
  function orgchart(root, spec){
    head(root, 'pc-org', spec, 'Org chart');
    const BW = 140, BH = 46, GX = 16, GY = 44;
    const width = (n) => n.children.length ? Math.max(BW, n.children.reduce((a, c) => a + width(c), 0) + GX * (n.children.length - 1)) : BW;
    const depth = (n) => 1 + (n.children.length ? Math.max(...n.children.map(depth)) : 0);
    const W = Math.max(560, width(spec.root) + 20), H = depth(spec.root) * (BH + GY) + 10;
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'cht-svg oc-svg', role: 'img', 'aria-label': spec.title || spec.root.name });
    const place = (n, x, d) => { n.y = 10 + d * (BH + GY); const w = width(n); n.x = x + w / 2 - BW / 2; let cx = x; n.children.forEach(c => { place(c, cx, d + 1); cx += width(c) + GX; }); };
    place(spec.root, (W - width(spec.root)) / 2, 0);
    const draw = (n, d) => {
      n.children.forEach(c => { svg.append(sv('path', { d: `M${n.x + BW / 2} ${n.y + BH}V${n.y + BH + GY / 2}H${c.x + BW / 2}V${c.y}`, fill: 'none', stroke: C.line, 'stroke-width': 1.2 })); draw(c, d + 1); });
      svg.append(sv('rect', { x: n.x, y: n.y, width: BW, height: BH, rx: 8, fill: d === 0 ? C.top : C.box, stroke: d === 0 ? '#5784da' : C.edge, 'stroke-width': 1.2 }));
      svg.append(sv('text', { x: n.x + BW / 2, y: n.y + (n.role ? 19 : 27), 'text-anchor': 'middle', fill: C.tx, 'font-size': 12, 'font-weight': '600', 'font-family': 'Inter, system-ui, sans-serif' }, String(n.name).slice(0, 20)));
      if (n.role) svg.append(sv('text', Object.assign({ x: n.x + BW / 2, y: n.y + 35, 'text-anchor': 'middle' }, AX), String(n.role).slice(0, 22)));
    };
    draw(spec.root, 0);
    const w = el('div', 'mm-wrap'); w.append(svg); root.append(w); drawTools(root, svg, spec.title || 'org chart', W, H);
  }

  /* ── Venn: two or three sets, each region's items written in it. ── */
  function venn(root, spec){
    head(root, 'pc-venn', spec, 'Venn diagram');
    const three = spec.sets.length === 3, W = 560, H = three ? 360 : 280, r = three ? 105 : 115;
    const C = three ? [[220, 130], [340, 130], [280, 230]] : [[220, 140], [340, 140]];
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'cht-svg vn-svg', role: 'img', 'aria-label': spec.title || spec.sets.join(', ') });
    C.forEach(([x, y], i) => svg.append(sv('circle', { cx: x, cy: y, r, fill: PAL[i], 'fill-opacity': '.18', stroke: PAL[i], 'stroke-width': 2 })));
    const lab = three ? [[150, 30], [410, 30], [280, 352]] : [[150, 22], [410, 22]];
    spec.sets.forEach((s, i) => svg.append(sv('text', { x: lab[i][0], y: lab[i][1], 'text-anchor': 'middle', fill: PAL[i], 'font-size': 14, 'font-weight': '600', 'font-family': 'Inter, system-ui, sans-serif' }, String(s).slice(0, 30))));
    /* Where each region's words go: the centre of the part only those sets share. */
    const spot = { '0': three ? [170, 105] : [170, 140], '1': three ? [390, 105] : [390, 140], '2': [280, 290], '0,1': three ? [280, 95] : [280, 140], '0,2': [215, 205], '1,2': [345, 205], '0,1,2': [280, 165] };
    spec.regions.forEach(rg => { const p = spot[rg.in.join(',')]; if (!p) return; rg.items.slice(0, 4).forEach((it, k) => svg.append(sv('text', { x: p[0], y: p[1] + (k - (Math.min(rg.items.length, 4) - 1) / 2) * 15, 'text-anchor': 'middle', fill: C.tx, 'font-size': 11.5, 'font-family': 'Inter, system-ui, sans-serif' }, String(it).slice(0, 18)))); });
    root.append(svg); drawTools(root, svg, spec.title || 'venn', W, H);
  }

  /* ── Gauge: one value against its range. ── */
  function gauge(root, spec){
    head(root, 'pc-gauge', spec, 'Gauge');
    const W = 320, H = 190, cx = 160, cy = 160, R = 120, f = Math.max(0, Math.min(1, (spec.value - spec.min) / ((spec.max - spec.min) || 1)));
    const pt = (t, rad) => [cx - rad * Math.cos(Math.PI * t), cy - rad * Math.sin(Math.PI * t)];
    const arc = (t, c, w) => { const [x0, y0] = pt(0, R), [x1, y1] = pt(t, R); return sv('path', { d: `M${x0} ${y0}A${R} ${R} 0 0 1 ${x1} ${y1}`, fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linecap': 'round' }); };
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'cht-svg ga-svg', role: 'img', 'aria-label': (spec.label || spec.title || tr('Gauge')) + ': ' + spec.value + (spec.unit || '') });
    svg.append(arc(1, 'rgba(139,146,154,.25)', 18));
    if (f > 0) svg.append(arc(f, f > .8 ? PAL[3] : f > .6 ? PAL[2] : PAL[1], 18));
    svg.append(sv('text', { x: cx, y: cy - 20, 'text-anchor': 'middle', fill: C.tx, 'font-size': 30, 'font-weight': '600', 'font-family': 'Inter, system-ui, sans-serif' }, fmt(spec.value) + (spec.unit || '')));
    if (spec.label) svg.append(sv('text', Object.assign({ x: cx, y: cy + 4, 'text-anchor': 'middle' }, AX), spec.label));
    svg.append(sv('text', Object.assign({ x: cx - R, y: cy + 22, 'text-anchor': 'middle' }, AX), fmt(spec.min)));
    svg.append(sv('text', Object.assign({ x: cx + R, y: cy + 22, 'text-anchor': 'middle' }, AX), fmt(spec.max)));
    root.append(svg);
  }

  /* ── Heatmap: a grid shaded by value, each cell labelled. ── */
  function heatmap(root, spec){
    head(root, 'pc-heat', spec, 'Heatmap');
    const all = spec.values.flat(), lo = Math.min(...all), hi = Math.max(...all), rg = (hi - lo) || 1;
    const t = el('table', 'hm-t'); const hr = el('tr'); hr.append(el('th', '', ''));
    spec.cols.forEach(c => hr.append(el('th', '', c))); t.append(hr);
    spec.rows.forEach((r, i) => { const tr_ = el('tr'); tr_.append(el('th', 'hm-r', r));
      spec.cols.forEach((c, j) => { const v = spec.values[i][j], td = el('td', '', fmt(v)); const k = (v - lo) / rg; td.style.background = `rgba(87,132,218,${(0.08 + 0.82 * k).toFixed(3)})`; td.style.color = k > .55 ? '#fff' : ''; td.title = r + ' / ' + c + ': ' + v; tr_.append(td); });
      t.append(tr_); });
    const w = el('div', 'mm-wrap'); w.append(t); root.append(w);
  }

  /* ── Recipe: ingredients that scale with the servings, then the steps. ── */
  function recipe(root, spec, key){
    head(root, 'pc-recipe', spec, 'Recipe');
    const s = ST.get(key) || { n: spec.servings }; ST.set(key, s);
    const bar = el('div', 'pc-row rc-bar'), minus = btn('pc-b', '−', tr('Fewer servings')), plus = btn('pc-b', '+', tr('More servings')), lbl = el('span', 'pc-n'); lbl.setAttribute('aria-live', 'polite');
    bar.append(el('span', 'pc-n', tr('Servings')), minus, lbl, plus);
    const ul = el('ul', 'rc-ing'), ol = el('ol', 'rc-steps');
    const frac = (x) => { const w = Math.floor(x), r = x - w, F = [[0.125, '⅛'], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']]; const m = F.find(([v]) => Math.abs(r - v) < 0.04); return r < 0.04 ? String(w || (x ? '' : '0')) || '0' : m ? (w ? w + ' ' : '') + m[1] : String(+x.toFixed(2)); };
    const draw = () => { lbl.textContent = String(s.n); minus.disabled = s.n <= 1; ul.textContent = '';
      spec.ingredients.forEach(g => { const li = el('li'); const q = g.qty != null ? frac(g.qty * s.n / spec.servings) : ''; li.append(el('b', '', [q, g.unit].filter(Boolean).join(' ')), document.createTextNode(' ' + g.item)); ul.append(li); }); };
    minus.onclick = () => { if (s.n > 1) { s.n--; draw(); } }; plus.onclick = () => { if (s.n < 100) { s.n++; draw(); } };
    spec.steps.forEach(x => ol.append(el('li', '', x)));
    root.append(bar, el('div', 'pc-t rc-h', tr('Ingredients')), ul);
    if (spec.steps.length) root.append(el('div', 'pc-t rc-h', tr('Method')), ol);
    draw();
  }

  function chart(root, spec){
    root.textContent = '';
    root.className = 'gui-lazy cht';
    root.setAttribute('role', 'figure');
    const cap = spec.title ? el('div', 'cht-title', spec.title) : null;
    if (cap) { cap.id = 'cht' + keyOf(JSON.stringify(spec)); root.setAttribute('aria-labelledby', cap.id); root.append(cap); }
    /* Nothing that can be drawn, or a kind AMV does not draw: its rows as a
       table and a sentence that says why - never an empty axis, never a raw
       block of code (B23-12). */
    if (spec.empty || spec.unsupported) {
      root.append(el('p', 'cht-src', spec.empty ? tr('This chart has no numbers that can be drawn, so its rows are shown as they were given.') : tr('This kind of chart cannot be drawn here, so its numbers are shown as a table.')));
      const tbl = el('table', 'cht-table'), h = el('tr');
      [tr('Label'), tr('Value')].forEach(x => { const th = el('th', '', x); th.setAttribute('scope', 'col'); h.append(th); });
      tbl.append(h); spec.rows.forEach(r => { const t_ = el('tr'); t_.append(el('td', '', r[0]), el('td', '', r[1])); tbl.append(t_); });
      root.append(tbl);
      return;
    }
    const box = el('div', 'cht-box'), read = el('div', 'cht-read');
    const mnote = spec.places ? el('div', 'cht-src') : null;
    read.setAttribute('aria-live', 'polite');
    let W = 0, sel = -1, cur = null;
    /* A legend that does what it shows: pressing a series switches it off
       and on, and the scale follows what is left. The last one showing stays. */
    const off = new Set();
    let leg = null;
    /* A graph's parameters: one slider each. Moving one redraws the curves
       and says where they now cross. */
    const P = Object.create(null);
    let pars = null;
    if (spec.fns) {
      spec.params.forEach(q => { P[q.id] = q.value; });
      const sayCross = () => { const c = cur && cur.cross; read.textContent = c && c.length ? (spec.intersectLabel || tr('Crossing')) + ': ' + c.map(([x, y]) => (spec.xLabel || 'x') + ' ' + fmt(round4(x)) + ', ' + (spec.yLabel || 'y') + ' ' + fmt(round4(y))).join('; ') : (spec.intersect ? tr('The curves do not cross in this range.') : ''); };
      if (spec.params.length) {
        pars = el('div', 'cht-pars');
        let raf = 0;
        spec.params.forEach(q => {
          const row = el('label', 'cht-par'), name = el('span', 'cht-par-n', q.label), out = el('output', 'cht-par-v', fmt(q.value) + (q.unit ? ' ' + q.unit : ''));
          const r = document.createElement('input'); r.type = 'range'; r.min = String(q.min); r.max = String(q.max); r.step = String(q.step); r.value = String(q.value);
          r.setAttribute('aria-valuetext', fmt(q.value) + (q.unit ? ' ' + q.unit : ''));
          r.addEventListener('input', () => {
            P[q.id] = +r.value; out.textContent = fmt(+r.value) + (q.unit ? ' ' + q.unit : ''); r.setAttribute('aria-valuetext', out.textContent);
            if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); });
          });
          r.addEventListener('change', () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } draw(); sayCross(); });
          row.append(name, out, r); pars.append(row);
        });
      }
      if (spec.fns.length > 1) {
        leg = el('div', 'cht-leg');
        spec.fns.forEach((f, k) => {
          const it = el('span', 'cht-leg-b cht-leg-i');
          const sw = sv('svg', { width: 18, height: 10, viewBox: '0 0 18 10', 'aria-hidden': 'true', class: 'cht-leg-sw' });
          sw.append(sv('line', { x1: 0, y1: 5, x2: 18, y2: 5, stroke: PAL[k % PAL.length], 'stroke-width': '2.5', 'stroke-dasharray': DASH[k % DASH.length] }));
          it.append(sw, el('span', '', f.label)); leg.append(it);
        });
      }
      setTimeout(sayCross, 0);
    }
    const SER = spec.series || (spec.radar && spec.radar.length > 1 ? spec.radar : null);
    if (SER) {
      leg = el('div', 'cht-leg');
      leg.setAttribute('role', 'group'); leg.setAttribute('aria-label', tr('Series'));
      SER.forEach((x, k) => {
        const b = btn('cht-leg-b', '');
        b.setAttribute('aria-pressed', 'true');
        const sw = sv('svg', { width: 18, height: 10, viewBox: '0 0 18 10', 'aria-hidden': 'true', class: 'cht-leg-sw' });
        sw.append(spec.type === 'line' || spec.radar ? sv('line', { x1: 0, y1: 5, x2: 18, y2: 5, stroke: PAL[k % PAL.length], 'stroke-width': '2.5', 'stroke-dasharray': DASH[k % DASH.length] }) : sv('rect', { x: 4, y: 0, width: 10, height: 10, rx: 2, fill: PAL[k % PAL.length] }));
        b.append(sw, el('span', '', x.name));
        b.onclick = () => {
          if (!off.has(k) && off.size >= SER.length - 1) { read.textContent = tr('At least one series stays on.'); return; }
          off.has(k) ? off.delete(k) : off.add(k);
          b.setAttribute('aria-pressed', String(!off.has(k)));
          sel = -1; draw();
          read.textContent = fill(off.has(k) ? '{0} is hidden' : '{0} is shown', x.name);
        };
        leg.append(b);
      });
    }
    const draw = () => {
      W = Math.round(Math.max(260, Math.min(760, box.clientWidth || 560)));
      cur = spec.series ? multiSVG(spec, W, off) : spec.fns ? fnSVG(spec, W, P) : spec.bins ? binSVG(spec, W) : spec.steps ? fallSVG(spec, W)
        : spec.boxes ? boxSVG(spec, W) : spec.bubbles ? bubbleSVG(spec, W) : spec.radar ? radarSVG(spec, W, off) : spec.candles ? candleSVG(spec, W) : spec.nodes ? netSVG(spec, W) : spec.places ? mapSVG(spec, W) : chartSVG(spec, W); lit = null;
      if (mnote) { mnote.textContent = cur.note || ''; mnote.hidden = !cur.note; }
      const desc = sv('desc', {}, chartDesc(spec, cur.shape));
      desc.id = 'chd' + keyOf(JSON.stringify(spec) + W);
      cur.svg.insertBefore(desc, cur.svg.firstChild.nextSibling);
      cur.svg.setAttribute('aria-describedby', desc.id);
      if (cap) cur.svg.setAttribute('aria-labelledby', cap.id);
      cur.svg.setAttribute('tabindex', '0');
      cur.svg.addEventListener('keydown', key);
      cur.svg.addEventListener('pointerover', pick);
      cur.svg.addEventListener('click', pick);
      if (box.firstChild && box.firstChild.querySelector) { const old = box.firstChild.querySelector('.pc-save-img'); if (old && old.src) URL.revokeObjectURL(old.src); }
      box.replaceChildren(saveable(cur.svg, W, +cur.svg.getAttribute('height') || 300, pick));
      if (sel >= 0) show(sel);
    };
    let lit = null;   // the mark outlined now, and the outline it had
    const show = (i) => {
      if (!cur || !cur.marks.length) return;
      sel = Math.max(0, Math.min(cur.marks.length - 1, i));
      if (lit) { const [n, st, sw] = lit; st == null ? n.removeAttribute('stroke') : n.setAttribute('stroke', st); sw == null ? n.removeAttribute('stroke-width') : n.setAttribute('stroke-width', sw); }
      const n = cur.marks[sel][0];
      if (n.tagName !== 'text') { lit = [n, n.getAttribute('stroke'), n.getAttribute('stroke-width')]; n.setAttribute('stroke', C.tx); n.setAttribute('stroke-width', '2'); } else lit = null;
      read.textContent = cur.marks[sel][1] + ': ' + cur.marks[sel][2];
    };
    const key = (e) => {
      const k = e.key, n = cur ? cur.marks.length : 0;
      if (!n) return;
      if (k === 'ArrowRight' || k === 'ArrowDown') show(sel + 1);
      else if (k === 'ArrowLeft' || k === 'ArrowUp') show(sel < 0 ? 0 : sel - 1);
      else if (k === 'Home') show(0);
      else if (k === 'End') show(n - 1);
      else return;
      e.preventDefault();
    };
    const pick = (e) => { const m = e.target.closest && e.target.closest('[data-i]'); if (m) show(+m.getAttribute('data-i')); };
    root.append(box, read);
    if (mnote) root.append(mnote);
    if (leg) root.insertBefore(leg, box);
    if (pars) root.append(pars);
    if (spec.series && spec.dropped) root.append(el('div', 'cht-src', fill('{0} series had no numbers and are not shown.', spec.dropped)));
    else if (spec.candles && spec.dropped) root.append(el('div', 'cht-src', fill('{0} candles are not shown: a high below the open or close, a low above them, or a value that is not a number.', spec.dropped)));
    else if (spec.nodes && spec.dropped) root.append(el('div', 'cht-src', fill('{0} links name a node that is not in the list and are not shown.', spec.dropped)));
    else if (spec.dropped) root.append(el('div', 'cht-src', fill('{0} points could not be read as a number and are not shown.', spec.dropped)));
    if (spec.emptyGroups) root.append(el('div', 'cht-src', fill('{0} groups had no numbers and are not shown.', spec.emptyGroups)));
    if (spec.missing) root.append(el('div', 'cht-src', fill('Missing values: {0}, marked “No data”.', spec.missing)));
    if (spec.signed) root.append(el('div', 'cht-src', tr('Some values are below zero, and a share cannot be, so these are drawn as bars with every value kept.')));
    if ((spec.type === 'pie' || spec.type === 'donut') && spec.data) { const tot = spec.data.reduce((a, x) => a + x.value, 0); if (tot && spec.data.reduce((a, x) => a + Math.round(100 * x.value / tot), 0) !== 100) root.append(el('div', 'cht-src', tr('Shares are rounded to whole percents, so they may not add up to 100%.'))); }
    /* The period and the unit under every chart that has them, with the source. */
    if (spec.period || (spec.unit && !spec.yLabel)) root.append(el('div', 'cht-src cht-per', [spec.period, spec.unit && !spec.yLabel ? fill('in {0}', spec.unit) : ''].filter(Boolean).join(' \u00b7 ')));
    if (spec.source) {
      const src = el('div', 'cht-src', tr('Source:') + ' ');
      if (/^https?:\/\/[^\s]+$/i.test(spec.source)) { const a = el('a', '', spec.source); a.href = spec.source; a.target = '_blank'; a.rel = 'noopener noreferrer nofollow'; src.append(a); }
      else src.append(spec.source);
      root.append(src);
    }
    root.append(el('div', 'cht-hint', tr('Use the arrow keys, or point at a mark, to read each value.')));
    draw();
    /* A map's boundaries arrive after the card is on screen; it says so until then. */
    if (spec.places && !WORLD) loadWorld().then(() => draw(), () => { spec.mapFailed = true; draw(); });
    /* Redrawn in place when the theme changes, keeping what was chosen. */
    root._pcRedraw = draw;
    chartTools(root, spec, cur.svg);
    /* As wide as its card, redrawn when the card changes width (a phone
       turned, a window resized), so text keeps its size. */
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => {
        if (!root.isConnected) { ro.disconnect(); return; }
        const w = Math.round(Math.max(260, Math.min(760, box.clientWidth)));
        if (Math.abs(w - W) <= 24) return;
        const tools = root.querySelector('.cht-tools'), tbl = root.querySelector('.cht-table'), open = tbl && !tbl.hidden;
        draw();
        if (tools) tools.remove(); if (tbl) tbl.remove();
        chartTools(root, spec, cur.svg);
        if (open) root.querySelector('.cht-tools .pc-b').click();
      });
      ro.observe(box);
    }
  }

/* THE SHAPE OF EACH PIECE, CHECKED BEFORE ANYTHING IS DRAWN (moved here from
       the page, Dec 8). Formerly: A STUDY PIECE, CHECKED HERE AND FINISHED BY pieces.js. The shape is
     checked and bounded in the page, so pieces.js is only ever given a deck of
     1-200 cards or a test of 1-60 questions with 2-6 choices and a real answer.
     What is drawn now is the piece as a plain list - the questions and their
     answers - so it reads correctly if pieces.js cannot be fetched. */
  const _PC_STR = (v, n) => (typeof v === 'string' || typeof v === 'number') && String(v).trim() ? String(v).trim().slice(0, n) : '';
  function _pieceSpec(kind, s){
    const title = _PC_STR(s.title, 120);
    if(kind === 'flashcards'){
      const cards = (Array.isArray(s.cards) ? s.cards : []).slice(0, 200)
        .map(c => c && ({ front: _PC_STR(c.front != null ? c.front : c.q, 1000), back: _PC_STR(c.back != null ? c.back : c.a, 1000) }))
        .filter(c => c && c.front && c.back);
      return cards.length ? { title, cards } : null;
    }
    /* Timeline, mind map, flowchart, glossary, matching (Dec 8), each bounded:
       what pieces.js is handed is never larger than it can lay out. */
    const arr = (v, n) => (Array.isArray(v) ? v : []).slice(0, n);
    if(kind === 'timeline'){
      const events = arr(s.events, 100).map(e => e && { date: _PC_STR(e.date, 40), title: _PC_STR(e.title, 200), detail: _PC_STR(e.detail, 600) }).filter(e => e && e.title);
      return events.length ? { title, events } : null;
    }
    if(kind === 'conceptmap'){
      /* Concepts are named once; a link must join two of them, and not one to itself. */
      const concepts = [...new Set(arr(s.concepts, 20).map(c => _PC_STR(typeof c === 'object' && c ? c.label : c, 60)).filter(Boolean))];
      const has = new Set(concepts);
      const links = arr(s.links, 40).map(l => l && { from: _PC_STR(l.from, 60), to: _PC_STR(l.to, 60), label: _PC_STR(l.label, 30) })
        .filter(l => l && has.has(l.from) && has.has(l.to) && l.from !== l.to);
      return concepts.length >= 2 && links.length ? { title, concepts, links } : null;
    }
    if(kind === 'mindmap'){
      let n = 0;
      const node = (v, depth) => { const label = _PC_STR(typeof v === 'object' && v ? v.label : v, 80); if(!label || n >= 60) return null; n++;
        const kids = depth < 3 && v && typeof v === 'object' ? arr(v.children, 12).map(c => node(c, depth + 1)).filter(Boolean) : [];
        return { label, children: kids }; };
      const root = node({ label: s.center || s.title, children: s.branches }, 0);
      return root && root.children.length ? { title, root } : null;
    }
    if(kind === 'flowchart'){
      const steps = arr(s.steps, 40).map(x => x && { id: _PC_STR(x.id, 40), label: _PC_STR(x.label, 120), kind: /^(start|end|decision)$/.test(x.kind) ? x.kind : 'step',
        next: arr(x.next, 4).map(t => typeof t === 'object' && t ? { to: _PC_STR(t.to, 40), label: _PC_STR(t.label, 30) } : { to: _PC_STR(t, 40), label: '' }) }).filter(x => x && x.id && x.label);
      const ids = new Set(steps.map(x => x.id));
      steps.forEach(x => { x.next = x.next.filter(t => ids.has(t.to) && t.to !== x.id); });
      return steps.length > 1 && ids.size === steps.length ? { title, steps } : null;
    }
    if(kind === 'glossary'){
      const terms = arr(s.terms, 300).map(x => x && { term: _PC_STR(x.term, 120), definition: _PC_STR(x.definition != null ? x.definition : x.translation, 1000), example: _PC_STR(x.example, 300) }).filter(x => x && x.term && x.definition);
      return terms.length ? { title, terms } : null;
    }
    if(kind === 'listing'){
      /* Kept longer than any platform takes, so a field that is too long is
         SHOWN as too long rather than quietly cut to fit. */
      const platform = /^(etsy|ebay|google|amazon)$/.test(String(s.platform || '').toLowerCase()) ? String(s.platform).toLowerCase() : 'general';
      const out = { title, platform, product: _PC_STR(s.product, 120), name: _PC_STR(s.listing_title != null ? s.listing_title : s.name, 400),
        description: _PC_STR(s.description, 8000), bullets: arr(s.bullets, 10).map(x => _PC_STR(x, 600)).filter(Boolean), tags: arr(s.tags, 30).map(x => _PC_STR(x, 60)).filter(Boolean) };
      return out.name || out.description ? out : null;
    }
    if(kind === 'matching'){
      const pairs = arr(s.pairs, 12).map(x => x && { left: _PC_STR(x.left, 200), right: _PC_STR(x.right, 200) }).filter(x => x && x.left && x.right);
      return pairs.length > 1 ? { title, pairs } : null;
    }
    /* Gantt, org chart, Venn, gauge, heatmap, recipe (Dec 8), bounded the same way. */
    const nm = (v) => (v === null || v === undefined || v === '' || typeof v === 'boolean' || !isFinite(+v)) ? null : +v;
    if(kind === 'sequence'){
      const actors = [...new Set(arr(s.actors, 8).map(x => _PC_STR(x, 30)).filter(Boolean))];
      const has = new Set(actors);
      const messages = arr(s.messages, 40).map(m => m && { from: _PC_STR(m.from, 30), to: _PC_STR(m.to, 30), text: _PC_STR(m.text, 80), reply: m.reply === true }).filter(m => m && has.has(m.from) && has.has(m.to));
      return actors.length > 1 && messages.length ? { title, actors, messages } : null;
    }
    if(kind === 'gantt'){
      const day = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || '').trim()); if(!m) return null; const t = Date.UTC(+m[1], +m[2] - 1, +m[3]); const d = new Date(t); return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? t : null; };
      const tasks = arr(s.tasks, 40).map(x => x && { name: _PC_STR(x.name, 80), s: day(x.start), e: day(x.end) }).filter(x => x && x.name && x.s !== null && x.e !== null && x.e >= x.s);
      if(!tasks.length) return null;
      const span = Math.max(...tasks.map(x => x.e)) - Math.min(...tasks.map(x => x.s));
      return span <= 3660 * 864e5 ? { title, tasks } : null;
    }
    if(kind === 'orgchart'){
      let n = 0;
      const node = (v, depth) => { if(!v || typeof v !== 'object' || n >= 40) return null; const name = _PC_STR(v.name, 60); if(!name) return null; n++;
        return { name, role: _PC_STR(v.role, 60), children: depth < 3 ? arr(v.children, 8).map(c => node(c, depth + 1)).filter(Boolean) : [] }; };
      const root = node(s.root, 0);
      return root ? { title, root } : null;
    }
    if(kind === 'venn'){
      const sets = arr(s.sets, 3).map(x => _PC_STR(x, 40)).filter(Boolean);
      if(sets.length < 2) return null;
      const seen = new Set();
      const regions = arr(s.regions, 7).map(r => { if(!r) return null;
        const inn = [...new Set(arr(r.in, 3).filter(i => Number.isInteger(i) && i >= 0 && i < sets.length))].sort();
        const k = inn.join(','); if(!inn.length || seen.has(k)) return null; seen.add(k);
        return { in: inn, items: arr(r.items, 4).map(x => _PC_STR(x, 40)).filter(Boolean) }; }).filter(r => r && r.items.length);
      return regions.length ? { title, sets, regions } : null;
    }
    if(kind === 'gauge'){
      const value = nm(s.value), min = nm(s.min) === null ? 0 : nm(s.min), max = nm(s.max) === null ? 100 : nm(s.max);
      return value !== null && max > min ? { title, value, min, max, unit: _PC_STR(s.unit, 8), label: _PC_STR(s.label, 60) } : null;
    }
    if(kind === 'heatmap'){
      const rows = arr(s.rows, 20).map(x => _PC_STR(x, 40)), cols = arr(s.cols, 20).map(x => _PC_STR(x, 40));
      if(!rows.length || !cols.length || rows.some(x => !x) || cols.some(x => !x)) return null;
      const values = rows.map((r, i) => cols.map((c, j) => nm(Array.isArray(s.values) && Array.isArray(s.values[i]) ? s.values[i][j] : null)));
      return values.every(r => r.every(v => v !== null)) ? { title, rows, cols, values } : null;
    }
    if(kind === 'recipe'){
      const servings = nm(s.servings);
      const ingredients = arr(s.ingredients, 60).map(g => g && { qty: nm(g.qty) !== null && nm(g.qty) > 0 ? nm(g.qty) : null, unit: _PC_STR(g.unit, 20), item: _PC_STR(g.item, 120) }).filter(g => g && g.item);
      const steps = arr(s.steps, 40).map(x => _PC_STR(x, 600)).filter(Boolean);
      return Number.isInteger(servings) && servings >= 1 && servings <= 100 && ingredients.length ? { title, servings, ingredients, steps } : null;
    }
    if(kind === 'chart'){
      /* Only an actual number, or a string that is one, is a value: an empty
         string, null or "n/a" is NOT a zero (B23-11). In a bar, line or area
         chart it keeps its place as "No data"; a pie slice or a scatter point
         that is not a number is left out and counted. A kind AMV does not draw,
         or a chart with no number in it, comes back as rows for a table
         (B23-12). */
      const num = (v) => (v === null || v === undefined || typeof v === 'boolean' || (typeof v === 'string' && !v.trim()) || !isFinite(+v)) ? null : +v;
      let type = String(s.type || 'bar').toLowerCase();
      if (type === 'column') type = 'bar';
      const raw = (Array.isArray(s.data) ? s.data : []).slice(0, 200).filter(d => d && typeof d === 'object');
      const base = { type, title, source: _PC_STR(s.source, 200), xLabel: _PC_STR(s.xLabel, 40), yLabel: _PC_STR(s.yLabel, 40), unit: _PC_STR(s.unit, 20), period: _PC_STR(s.period, 60), highlight: _PC_STR(s.highlight, 80) };
      const rows = () => raw.map(d => [_PC_STR(d.label, 60) || '', _PC_STR(d.value != null ? String(d.value) : d.x != null || d.y != null ? d.x + ', ' + d.y : '', 60) || '']);
      /* Several series: "labels" names the categories, each series has a name
         and one value per category (finding 15). Up to 8 series of 200. */
      if (Array.isArray(s.series) && s.series.length && /^(bar|line|area|hbar)$/.test(type)) {
        if (type === 'hbar') base.type = type = 'bar';
        const ser = s.series.slice(0, 8).filter(x => x && typeof x === 'object').map((x, k) => ({ name: _PC_STR(x.name != null ? x.name : x.label, 40) || fill('Series {0}', k + 1), values: (Array.isArray(x.values) ? x.values : Array.isArray(x.data) ? x.data : []).slice(0, 200).map(num) }));
        const n = Math.max(0, ...ser.map(x => x.values.length));
        const labels = Array.from({ length: n }, (_, i) => _PC_STR(Array.isArray(s.labels) ? s.labels[i] : '', 60) || String(i + 1));
        ser.forEach(x => { while (x.values.length < n) x.values.push(null); });
        const kept = ser.filter(x => x.values.some(v => v !== null));
        if (!n || !kept.length) return ser.length ? Object.assign(base, { empty: true, rows: labels.map((l, i) => [l, ser.map(x => x.name + ': ' + (x.values[i] == null ? '' : x.values[i])).join(', ')]) }) : null;
        const missing = kept.reduce((a, x) => a + x.values.filter(v => v === null).length, 0);
        return Object.assign(base, { labels, series: kept, stacked: !!s.stacked && type !== 'line', missing, dropped: ser.length - kept.length });
      }
      /* A graph of formulas: up to 6 curves of x, up to 6 parameters each with
         a slider, an x range, and where the first two cross if asked. Every
         formula must read with the reader above, or nothing is drawn. */
      if (type === 'function' || type === 'graph' || type === 'functions') {
        const params = (Array.isArray(s.params) ? s.params : []).slice(0, 6).map(q => {
          if (!q || typeof q !== 'object') return null;
          const id = String(q.id || '');
          const mn = num(q.min), mx = num(q.max);
          if (!/^[A-Za-z][A-Za-z0-9_]{0,15}$/.test(id) || RESERVED(id) || mn === null || mx === null || !(mx > mn)) return null;
          const st = num(q.step) > 0 ? num(q.step) : +((mx - mn) / 100).toPrecision(2);
          const v0 = num(q.value) === null ? mn : Math.min(mx, Math.max(mn, num(q.value)));
          return { id, label: _PC_STR(q.label, 40) || id, min: mn, max: mx, step: st, value: v0, unit: _PC_STR(q.unit, 12) };
        }).filter(Boolean);
        const ids = new Set(['x'].concat(params.map(q => q.id)));
        if (ids.size !== params.length + 1) return null;
        const list = Array.isArray(s.fns) ? s.fns : Array.isArray(s.functions) ? s.functions : (s.expr || s.fn) ? [{ label: s.label, expr: s.expr || s.fn }] : [];
        const fns = list.slice(0, 6).map((f, k) => {
          const src = typeof f === 'string' ? f : f && (f.expr || f.fn || f.y);
          const fn = formula(src, ids);
          return fn ? { label: _PC_STR(f && f.label, 40) || 'y = ' + _PC_STR(src, 60), expr: _PC_STR(src, 200), fn } : null;
        });
        if (!fns.length || fns.some(f => !f)) return list.length ? Object.assign(base, { unsupported: true, rows: list.slice(0, 6).map((f, k) => [_PC_STR(f && f.label, 40) || String(k + 1), _PC_STR(typeof f === 'string' ? f : f && (f.expr || f.fn), 200)]) }) : null;
        const rng = (r, d) => Array.isArray(r) && num(r[0]) !== null && num(r[1]) !== null && num(r[1]) > num(r[0]) ? [num(r[0]), num(r[1])] : d;
        return Object.assign(base, { type: 'function', fns, params, x: rng(s.x || s.domain, [-10, 10]), y: rng(s.y || s.range, null), intersect: s.intersect !== false && fns.length >= 2, intersectLabel: _PC_STR(s.intersectLabel, 40) });
      }
      /* A histogram: the raw values, binned here. "bins" (2-40) or "binWidth"
         may be asked for; otherwise Sturges' rule on a rounded width. */
      if (type === 'histogram') {
        const src = (Array.isArray(s.values) ? s.values : raw.map(d => d.value)).slice(0, 5000);
        const v = src.map(num).filter(x => x !== null);
        if (v.length < 2) return src.length ? Object.assign(base, { empty: true, rows: src.slice(0, 200).map((x, i) => [String(i + 1), _PC_STR(String(x), 60)]) }) : null;
        const lo = Math.min(...v), hi = Math.max(...v);
        const want = Math.max(2, Math.min(40, Number.isInteger(s.bins) ? s.bins : Math.ceil(Math.log2(v.length)) + 1));
        let w = num(s.binWidth) > 0 ? num(s.binWidth) : (hi - lo) / want || 1;
        if (!(num(s.binWidth) > 0)) { const p = Math.pow(10, Math.floor(Math.log10(w))); w = [1, 2, 2.5, 5, 10].map(m => m * p).find(x => x >= w * 0.999); }
        const a0 = Math.floor(lo / w + 1e-9) * w, k = Math.min(200, Math.floor((hi - a0) / w + 1e-9) + 1);
        const bins = Array.from({ length: k }, (_, i) => ({ a: +(a0 + i * w).toFixed(10), b: +(a0 + (i + 1) * w).toFixed(10), n: 0 }));
        for (const x of v) bins[Math.min(k - 1, Math.floor((x - a0) / w + 1e-9))].n++;
        return Object.assign(base, { type, bins, width: w, count: v.length, min: lo, max: hi, dropped: src.length - v.length, xLabel: base.xLabel, yLabel: base.yLabel });
      }
      /* A waterfall: each value is a change; a row marked "total" is a
         subtotal and its value, if given, is ignored - the running total is
         worked out here. A final total is added unless the last row is one. */
      if (type === 'waterfall') {
        let run = 0; const steps = [];
        for (const d of raw.slice(0, 60)) {
          const label = _PC_STR(d.label, 60) || '';
          if (d.total === true || d.type === 'total') { steps.push({ label: label || tr('Total'), from: 0, to: run, total: true }); continue; }
          const x = num(d.value); if (x === null) continue;
          steps.push({ label, from: run, to: run + x, total: false }); run += x;
        }
        if (!steps.some(x => !x.total)) return raw.length ? Object.assign(base, { empty: true, rows: rows() }) : null;
        if (!steps[steps.length - 1].total) steps.push({ label: _PC_STR(s.totalLabel, 60) || tr('Total'), from: 0, to: run, total: true });
        return Object.assign(base, { type, steps });
      }
      /* A box plot: each group's raw values; the quartiles are worked out here
         by linear interpolation (the method of spreadsheets' QUARTILE.INC),
         whiskers reach the furthest values within 1.5 box heights, and
         anything beyond is an outlier, drawn as a dot (Tukey's rule). */
      if (type === 'box' || type === 'boxplot') {
        const groups = raw.slice(0, 24).map(d => { const src = (Array.isArray(d.values) ? d.values : []).slice(0, 5000), v = src.map(num).filter(x => x !== null).sort((a, b) => a - b); return { label: _PC_STR(d.label, 60) || '', v, bad: src.length - v.length }; });
        const q = (v, p) => { const h = (v.length - 1) * p, lo = Math.floor(h); return lo + 1 < v.length ? v[lo] + (h - lo) * (v[lo + 1] - v[lo]) : v[lo]; };
        const boxes = groups.filter(g => g.v.length).map(g => {
          const q1 = q(g.v, 0.25), med = q(g.v, 0.5), q3 = q(g.v, 0.75), lf = q1 - 1.5 * (q3 - q1), hf = q3 + 1.5 * (q3 - q1), inn = g.v.filter(x => x >= lf && x <= hf);
          return { label: g.label, n: g.v.length, min: inn[0], q1, med, q3, max: inn[inn.length - 1], out: g.v.filter(x => x < lf || x > hf) };
        });
        if (!boxes.length) return raw.length ? Object.assign(base, { empty: true, rows: rows() }) : null;
        return Object.assign(base, { type: 'box', boxes, dropped: groups.reduce((a, g) => a + g.bad, 0), emptyGroups: groups.length - boxes.length });
      }
      if (type === 'bubble') {
        const bubbles = raw.map(d => num(d.x) !== null && num(d.y) !== null && num(d.size) !== null && num(d.size) >= 0 ? { label: _PC_STR(d.label, 60), x: num(d.x), y: num(d.y), size: num(d.size) } : null).filter(Boolean);
        if (!bubbles.length) return raw.length ? Object.assign(base, { empty: true, rows: rows() }) : null;
        return Object.assign(base, { type, bubbles, dropped: raw.length - bubbles.length, sizeLabel: _PC_STR(s.sizeLabel, 40) });
      }
      /* A radar: 3 to 12 axes ("labels"), up to 6 series, every value a number
         of zero or more - a spoke cannot point backwards. */
      if (type === 'radar' || type === 'spider') {
        let labels = (Array.isArray(s.labels) ? s.labels : raw.map(d => d.label)).slice(0, 12).map(x => _PC_STR(x, 40) || '');
        const list = Array.isArray(s.series) && s.series.length ? s.series : raw.length ? [{ name: title, values: raw.map(d => d.value) }] : [];
        const radar = list.slice(0, 6).filter(x => x && typeof x === 'object').map((x, k) => ({ name: _PC_STR(x.name != null ? x.name : x.label, 40) || fill('Series {0}', k + 1), values: labels.map((_, i) => num((Array.isArray(x.values) ? x.values : Array.isArray(x.data) ? x.data : [])[i])) }));
        const ok = labels.length >= 3 && labels.every(Boolean) && radar.length && radar.every(x => x.values.every(v => v !== null && v >= 0));
        if (!ok) return labels.length ? Object.assign(base, { unsupported: true, rows: labels.map((l, i) => [l, radar.map(x => x.name + ': ' + (x.values[i] == null ? '' : x.values[i])).join(', ')]) }) : null;
        return Object.assign(base, { type: 'radar', labels, radar, max: num(s.max) > 0 ? num(s.max) : null });
      }
      /* Candlesticks: open, high, low, close per period. A candle whose high is
         below its open or close, or whose low is above them, is not a price
         that happened - it is left out and counted, never drawn. */
      if (type === 'candlestick' || type === 'ohlc') {
        const candles = raw.slice(0, 400).map(d => { const o = num(d.open), h = num(d.high), l = num(d.low), c = num(d.close);
          return o !== null && h !== null && l !== null && c !== null && h >= Math.max(o, c) && l <= Math.min(o, c) ? { label: _PC_STR(d.label != null ? d.label : d.date, 30) || '', o, h, l, c } : null; }).filter(Boolean);
        if (!candles.length) return raw.length ? Object.assign(base, { empty: true, rows: raw.map(d => [_PC_STR(d.label != null ? d.label : d.date, 60) || '', [d.open, d.high, d.low, d.close].join(', ')]) }) : null;
        return Object.assign(base, { type: 'candlestick', candles, dropped: raw.length - candles.length });
      }
      /* A network: up to 40 nodes and 120 links between them. A link to a
         name that is not a node is left out and counted. */
      if (type === 'network') {
        const ids = new Map(), nodes = [];
        (Array.isArray(s.nodes) ? s.nodes : []).slice(0, 40).forEach(v => { const o = v && typeof v === 'object' ? v : { id: v }; const id = _PC_STR(o.id != null ? o.id : o.label, 60); if (!id || ids.has(id)) return; ids.set(id, nodes.length); nodes.push({ label: _PC_STR(o.label, 60) || id, group: Number.isInteger(o.group) && o.group >= 0 ? o.group : 0 }); });
        const list = (Array.isArray(s.edges) ? s.edges : Array.isArray(s.links) ? s.links : []).slice(0, 120);
        const edges = list.map(e => { if (!e) return null; const a = ids.get(_PC_STR(e.from != null ? e.from : e.source, 60)), b = ids.get(_PC_STR(e.to != null ? e.to : e.target, 60)); const w = num(e.weight);
          return a != null && b != null && a !== b ? { a, b, label: _PC_STR(e.label, 40), w: w !== null && w > 0 ? w : null } : null; }).filter(Boolean);
        if (nodes.length < 2) return nodes.length ? Object.assign(base, { empty: true, rows: nodes.map(v => [v.label, '']) }) : null;
        const wmax = Math.max(0, ...edges.map(e => e.w || 0));
        return Object.assign(base, { type: 'network', nodes, edges: wmax ? edges : edges.map(e => Object.assign(e, { w: null })), wmax, directed: s.directed === true, dropped: list.length - edges.length });
      }
      /* A map: a value per country, by ISO code or name (placed on the map
         once its boundaries arrive - see placeOnMap). */
      if (type === 'map' || type === 'choropleth') {
        const places = raw.slice(0, 300).map(d => { const code = _PC_STR(d.code != null ? d.code : d.iso, 8); return num(d.value) !== null && (code || _PC_STR(d.label, 60)) ? { label: _PC_STR(d.label, 60), code: /^([A-Za-z]{2,3}|\d{1,3})$/.test(code) ? code : '', value: num(d.value) } : null; }).filter(p => p && (p.label || p.code));
        if (!places.length) return raw.length ? Object.assign(base, { empty: true, rows: rows() }) : null;
        return Object.assign(base, { type: 'map', places, dropped: raw.length - places.length });
      }
      if (!/^(bar|line|area|hbar|scatter|pie|donut)$/.test(type)) return raw.length ? Object.assign(base, { unsupported: true, rows: rows() }) : null;
      let data, dropped = 0, missing = 0;
      /* A SHARE CANNOT BE NEGATIVE (A14): -5, 2, 7 became two slices of 22%
         and 78% with the -5 called unreadable. With a value below zero the
         chart is drawn as signed bars, every value kept, and says why. */
      if ((type === 'pie' || type === 'donut') && raw.some(d => num(d.value) !== null && num(d.value) < 0)) { base.type = type = 'bar'; base.signed = true; }
      if (type === 'scatter') data = raw.map(d => num(d.x) !== null && num(d.y) !== null ? { label: _PC_STR(d.label, 60), x: num(d.x), y: num(d.y) } : null).filter(Boolean);
      else if (type === 'pie' || type === 'donut') data = raw.map(d => num(d.value) !== null && num(d.value) >= 0 ? { label: _PC_STR(d.label, 60), value: num(d.value) } : null).filter(Boolean);
      else { data = raw.map(d => ({ label: _PC_STR(d.label, 60) || '', value: num(d.value) })); missing = data.filter(x => x.value === null).length; }
      if (type === 'scatter' || type === 'pie' || type === 'donut') dropped = raw.length - data.length;
      if (!data.some(x => type === 'scatter' || x.value !== null)) return raw.length ? Object.assign(base, { empty: true, rows: rows() }) : null;
      return Object.assign(base, { data, dropped, missing });
    }
    const qs = (Array.isArray(s.questions) ? s.questions : []).slice(0, 60).map(q => {
      if(!q) return null;
      const choices = (Array.isArray(q.choices) ? q.choices : []).slice(0, 6).map(c => _PC_STR(c, 400)).filter(Boolean);
      let answer = Number.isInteger(q.answer) ? q.answer : choices.indexOf(_PC_STR(q.answer, 400));
      const text = _PC_STR(q.q != null ? q.q : q.question, 1000);
      if(!text || choices.length < 2 || !(answer >= 0 && answer < choices.length)) return null;
      return { q: text, choices, answer, explain: _PC_STR(q.explain, 1000), topic: _PC_STR(q.topic, 60), source: _PC_STR(q.source, 300) };
    }).filter(Boolean);
    return qs.length ? { title, questions: qs } : null;
  }
  
  /* CONTENTS FOR A LONG ANSWER (Dec 8; a report with a table of contents).
     An answer with four or more section headings opens with a list of them;
     each jumps to its section. Built with DOM calls - the headings are model
     text - never from a heading inside a piece or a code block. Whoever was
     reading at the bottom stays at the bottom. */
  window._piecesToc = function(root){
    css();
    const rm = matchMedia('(prefers-reduced-motion: reduce)').matches, cm = root.id === 'cm' ? root : null;
    const pinned = cm && cm.scrollHeight - cm.scrollTop - cm.clientHeight < 8;
    root.querySelectorAll('.mb.ai').forEach(b => {
      if (b.querySelector(':scope > .ans-toc')) return;
      const hs = [...b.querySelectorAll('h2,h3')].filter(h => !h.closest('.gui-lazy,.gui,pre,.ans-toc'));
      if (hs.length < 4) return;
      const nav = el('nav', 'ans-toc'); nav.setAttribute('aria-label', tr('Contents')); nav.append(el('div', 'ans-toc-h', tr('Contents')));
      hs.slice(0, 24).forEach(h => { const a = btn('ans-toc-i' + (h.tagName === 'H3' ? ' sub' : ''), h.textContent);
        a.onclick = () => { try { h.scrollIntoView({ block: 'start', behavior: rm ? 'auto' : 'smooth' }); } catch (e) { h.scrollIntoView(); } }; nav.append(a); });
      b.prepend(nav);
    });
    if (pinned) cm.scrollTop = cm.scrollHeight;
  };

  function whereOf(node){
    let where = '';
    try {
      const mr = node.closest('.mr'), cm = mr && mr.parentElement;
      const mi = cm ? [...cm.children].indexOf(mr) : -1, pi = mr ? [...mr.querySelectorAll('[data-kind]')].indexOf(node) : -1;
      where = '|' + ((typeof S !== 'undefined' && S.cur) || '') + '|' + mi + '|' + pi;
    } catch (e) {}
    return keyOf(node.dataset.kind + (node.getAttribute('data-spec') || '')) + where;
  }
  window._piecesHydrate = function(node){
    if (!node || node.dataset.done) return;
    css();
    const raw = node.getAttribute('data-spec') || '';
    let spec; try { spec = JSON.parse(raw); } catch (e) { return; }
    spec = _pieceSpec(node.dataset.kind, spec || {});
    /* A piece that does not have the shape it claims stays as its plain lines. */
    if (!spec) { node.dataset.done = 'kept'; return; }
    /* WHERE IT IS, NOT ONLY WHAT IT SAYS (Build 24 audit D15). Progress was
       keyed by the piece's content alone, so the same deck in another chat
       opened on the other chat's card, with its quiz already answered. It is
       kept per chat, per message and per piece now. */
    const key = whereOf(node);
    C = document.body.classList.contains('light') ? LIGHT : DARK; AX.fill = C.mu;
    if (node.dataset.kind === 'flashcards') flashcards(node, spec, key);
    else if (node.dataset.kind === 'quiz') quiz(node, spec, key);
    else if (node.dataset.kind === 'chart') chart(node, spec);
    else if (node.dataset.kind === 'timeline') timeline(node, spec);
    else if (node.dataset.kind === 'mindmap') mindmap(node, spec);
    else if (node.dataset.kind === 'conceptmap') conceptmap(node, spec);
    else if (node.dataset.kind === 'flowchart') flowchart(node, spec);
    else if (node.dataset.kind === 'glossary') glossary(node, spec, key);
    else if (node.dataset.kind === 'listing') listing(node, spec);
    else if (node.dataset.kind === 'sequence') sequence(node, spec);
    else if (node.dataset.kind === 'matching') matching(node, spec, key);
    else if (node.dataset.kind === 'gantt') gantt(node, spec);
    else if (node.dataset.kind === 'orgchart') orgchart(node, spec);
    else if (node.dataset.kind === 'venn') venn(node, spec);
    else if (node.dataset.kind === 'gauge') gauge(node, spec);
    else if (node.dataset.kind === 'heatmap') heatmap(node, spec);
    else if (node.dataset.kind === 'recipe') recipe(node, spec, key);
    else return;
    node.dataset.done = '1';
  };
  /* A THEME SWITCH REDRAWS WHAT IS ON SCREEN (finding 18). Colours are taken
     when a piece is drawn, so after light/dark a chart kept the other theme's
     text and separators. A chart redraws in place, keeping its sliders and
     the series switched off; a diagram, which holds no state, is drawn again
     from its data. Cards and tests keep their progress and take their colours
     from the page's own styles, so they are left alone. */
  const REDRAW = new Set(['timeline', 'mindmap', 'conceptmap', 'flowchart', 'sequence', 'gantt', 'orgchart', 'venn', 'gauge', 'heatmap']);
  let lightNow = document.body.classList.contains('light');
  new MutationObserver(() => {
    const now = document.body.classList.contains('light');
    if (now === lightNow) return;
    lightNow = now; C = now ? LIGHT : DARK; AX.fill = C.mu;
    document.querySelectorAll('.gui-lazy[data-done="1"]').forEach(n => {
      try {
        if (typeof n._pcRedraw === 'function') n._pcRedraw();
        else if (REDRAW.has(n.getAttribute('data-kind'))) { n.removeAttribute('data-done'); window._piecesHydrate(n); }
      } catch (e) { console.warn('[AMV] a piece could not be redrawn for the new theme', e); }
    });
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
})();
