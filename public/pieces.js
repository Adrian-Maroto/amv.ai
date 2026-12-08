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
   where somebody was in a deck or a test is kept in memory, keyed by the
   piece's own content, and put back. It is not saved: a deck is practice, and
   reopening the chat starts it fresh, as the leading assistants' do. */
(function(){
  const ST = window._PIECE_STATE || (window._PIECE_STATE = new Map());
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
.pc-t{font-weight:600;font-size:var(--t-md);color:var(--tx);margin-right:auto}
.pc-n{font-size:var(--t-sm);color:var(--mu);font-variant-numeric:tabular-nums}
.pc-b{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:34px;padding:0 12px;border:1px solid var(--bd);border-radius:var(--r-pill);background:var(--s2);color:var(--tx);font:inherit;font-size:var(--t-sm);cursor:pointer}
.pc-b:hover{background:var(--s3)}
.pc-b:focus-visible,.fc-card:focus-visible,.qz-opt:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.pc-b[disabled]{opacity:.45;cursor:default}
.pc-b.pc-pri{background:var(--accent);border-color:var(--accent);color:#fff}
.pc-row{display:flex;gap:var(--sp-2);flex-wrap:wrap;align-items:center;justify-content:center;margin-top:var(--sp-3)}
.pc-bar{height:4px;border-radius:2px;background:var(--s3);overflow:hidden;margin-bottom:var(--sp-3)}
.pc-bar i{display:block;height:100%;background:var(--accent);transition:width .2s var(--ease)}
.fc-card{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:var(--sp-2);width:100%;min-height:180px;padding:var(--sp-5);border:1px solid var(--bd);border-radius:var(--r-md);background:var(--bg);color:var(--tx);font:inherit;text-align:center;cursor:pointer}
.fc-side{font-size:var(--t-xs);color:var(--dim);text-transform:uppercase;letter-spacing:.06em}
.fc-text{font-size:var(--t-lg);line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere}
.fc-card.back{background:color-mix(in srgb,var(--accent) 6%,var(--bg))}
.fc-hint{font-size:var(--t-xs);color:var(--dim)}
.qz-q{font-size:var(--t-md);font-weight:500;color:var(--tx);margin:0 0 var(--sp-3);white-space:pre-wrap;overflow-wrap:anywhere}
.qz-opts{display:flex;flex-direction:column;gap:var(--sp-2)}
.qz-opt{display:flex;gap:var(--sp-3);align-items:flex-start;width:100%;min-height:44px;padding:10px 14px;border:1px solid var(--bd);border-radius:var(--r-md);background:var(--bg);color:var(--tx);font:inherit;text-align:left;cursor:pointer}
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
.qz-miss{margin:var(--sp-3) 0 0;padding-left:1.2em;font-size:var(--t-sm);color:var(--tx)}
.qz-miss li{margin:0 0 var(--sp-2)}
.qz-miss span{display:block;color:var(--grn)}
@media (prefers-reduced-motion:reduce){.pc-bar i{transition:none}}
@media (forced-colors:active){.qz-opt.right,.qz-opt.wrong{border-width:3px}}
`;
    document.head.appendChild(st);
  }

  /* ── Flashcards ───────────────────────────────────────────────────────── */
  function flashcards(root, spec, key){
    const all = spec.cards.map((c, i) => ({ i, front: String(c.front), back: String(c.back) }));
    const s = ST.get(key) || { order: all.map(c => c.i), at: 0, back: false, known: [], round: 1 };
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
    const bar = el('div', 'pc-bar'); const barI = el('i'); bar.append(barI);
    const card = btn('fc-card');
    const side = el('span', 'fc-side'), text = el('span', 'fc-text'), hint = el('span', 'fc-hint');
    card.append(side, text, hint);
    const row = el('div', 'pc-row');
    const prev = btn('pc-b', '←', tr('Previous card')), again = btn('pc-b', tr('Again')), got = btn('pc-b pc-pri', tr('Got it')), next = btn('pc-b', '→', tr('Next card'));
    row.append(prev, again, got, next);
    const end = el('div', 'fc-end');
    root.append(top, bar, card, row, end);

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

  /* ── Practice test ────────────────────────────────────────────────────── */
  function quiz(root, spec, key){
    const qs = spec.questions.map((q, i) => ({ i, q: String(q.q), choices: q.choices.map(String), answer: q.answer, why: q.explain ? String(q.explain) : '' }));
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
    const bar = el('div', 'pc-bar'); const barI = el('i'); bar.append(barI);
    const body = el('div', 'qz-body');
    root.append(top, bar, body);
    const score = () => s.order.filter(i => s.picked[i] === qs[i].answer).length;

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
        o.onclick = () => { if (s.picked[q.i] != null) return; s.picked[q.i] = k; draw(); const n = body.querySelector('.qz-next'); if (n) n.focus(); };
        opts.append(o);
      });
      body.append(h, opts);
      if (picked != null) {
        const ok = picked === q.answer;
        const why = el('div', 'qz-why'); why.setAttribute('role', 'status');
        why.append(el('b', '', ok ? tr('Correct.') : fill('Not quite - the answer is {0}.', String.fromCharCode(65 + q.answer))));
        if (q.why) why.append(el('span', '', q.why));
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

  window._piecesHydrate = function(node){
    if (!node || node.dataset.done) return;
    css();
    const raw = node.getAttribute('data-spec') || '';
    let spec; try { spec = JSON.parse(raw); } catch (e) { return; }
    const key = keyOf(node.dataset.kind + raw);
    if (node.dataset.kind === 'flashcards') flashcards(node, spec, key);
    else if (node.dataset.kind === 'quiz') quiz(node, spec, key);
    else return;
    node.dataset.done = '1';
  };
})();
