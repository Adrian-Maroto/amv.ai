/* DEEP RESEARCH SHOWS ITS PLAN BEFORE IT RUNS (Dec 8, DETAILS 143).

   The leading assistants do not start a long investigation on a guess at
   what was meant: they show the questions they will look into and where they
   will look, and the person changes it and starts it. Deep and Exhaustive
   research spend minutes and many searches, so a wrong reading of the
   question is the most expensive mistake they can make - and the cheapest one
   to catch, before the first search.

   sendMsg (05-ui-blocks.js) hands a typed question here instead of sending
   it. Nothing is consumed: the question stays in the box until Start. The
   plan is drafted by one small engine call, every line of it can be changed,
   removed or added to, and what is approved is sent as part of the person's
   own message - visible in the chat, never a hidden instruction - so the run
   follows it and anybody reading the chat later can see what was asked for.

   SAFE BY CONSTRUCTION. The engine's words go into inputs as values and into
   the page as textContent, never as markup. Each line is one line, cut to a
   length, and there are at most eight of each.

   EVERY WAY OUT IS A WAY OUT. Cancel, Escape and anything else that empties
   the overlay end the drafting request, and a plan that arrives after the
   card has gone is dropped. If no plan can be drafted, the card says why and
   offers to try again or to research without one. */
(function(){
  const MAX = 8, LEN = 200;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = String(text); return n; };
  const btn = (cls, text, label) => { const b = el('button', cls, text); b.type = 'button'; if (label) b.setAttribute('aria-label', label); return b; };
  /* One line, no list marker the engine added, no control characters. */
  const clean = (x) => String(x == null ? '' : x)
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ')
    .replace(/\s+/g, ' ').trim()
    .replace(/^(?:\d{1,2}[.)]|[-*•])\s+/, '')
    .slice(0, LEN).trim();
  const list = (v) => {
    const out = [], seen = new Set();
    for (const x of Array.isArray(v) ? v : []) {
      if (typeof x !== 'string') continue;
      const t = clean(x), k = t.toLowerCase();
      if (!t || seen.has(k)) continue;
      seen.add(k); out.push(t);
      if (out.length >= MAX) break;
    }
    return out;
  };
  /* The engine's answer, read as JSON and checked. A plan with no question
     is no plan. */
  function parse(text){
    const s = String(text || ''), a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a < 0 || b <= a) return null;
    let d; try { d = JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; }
    if (!d || typeof d !== 'object') return null;
    const questions = list(d.questions), sources = list(d.sources);
    return questions.length ? { questions, sources } : null;
  }
  /* What is sent after the question: the same words the person approved,
     headed in their language. */
  function planText(qs, ss){
    let t = T('Research plan') + '\n' + T('Questions it will look into') + ':\n' + qs.map((x, i) => (i + 1) + '. ' + x).join('\n');
    if (ss.length) t += '\n' + T('Sources it will try') + ':\n' + ss.map(x => '• ' + x).join('\n');
    return t;
  }

  const SYS = 'You plan a piece of web research before it is carried out. Reply with JSON only - no prose, no code fence: '
    + '{"questions":[...],"sources":[...]}. "questions": 3 to 6 specific questions that together answer the request, one sentence each. '
    + '"sources": 3 to 6 kinds of source worth searching for this request, each a short phrase naming the kind and, where it helps, one or two well-known examples. '
    + 'Write them in the language of the request. Do not answer the request.';

  function css(){
    if (document.getElementById('rplan-css')) return;
    const st = document.createElement('style'); st.id = 'rplan-css';
    st.textContent = `
.rpl-box{box-sizing:border-box;width:100%;max-width:600px;max-height:min(86vh,760px);display:flex;flex-direction:column;background:var(--s1);border:1px solid var(--bdl);border-radius:var(--r-xl);box-shadow:var(--sh-xl);overflow:hidden;color:var(--tx)}
.rpl-head{padding:var(--sp-5) var(--sp-5) var(--sp-2)}
.rpl-head h2{margin:0;font-family:var(--fdisplay);font-size:var(--t-xl);font-weight:600;letter-spacing:-.2px}
.rpl-q{margin:var(--sp-2) 0 0;color:var(--mu);font-size:var(--t-base);line-height:1.5;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.rpl-body{flex:1;min-height:0;overflow-y:auto;padding:0 var(--sp-5) var(--sp-4)}
.rpl-h{margin:var(--sp-4) 0 var(--sp-2);font-size:var(--t-xs);font-weight:600;color:var(--mu);text-transform:uppercase;letter-spacing:.06em}
.rpl-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:var(--sp-2)}
.rpl-row{display:flex;align-items:flex-start;gap:var(--sp-2)}
.rpl-n{flex:0 0 24px;height:24px;margin-top:8px;border-radius:50%;background:var(--s3);color:var(--mu);font-size:var(--t-xs);display:inline-flex;align-items:center;justify-content:center;font-variant-numeric:tabular-nums}
.rpl-in{flex:1;min-width:0;min-height:40px;box-sizing:border-box;padding:9px 12px;border:1px solid var(--bd);border-radius:var(--r-md);background:var(--bg);color:var(--tx);font:inherit;font-size:var(--t-base);line-height:1.45;resize:none;overflow:hidden;field-sizing:content}
.rpl-in:focus{outline:none;border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-soft)}
.rpl-x{flex:0 0 auto;width:36px;height:40px;border:0;border-radius:var(--r-sm);background:none;color:var(--dim);font:inherit;font-size:var(--t-lg);line-height:1;cursor:pointer}
.rpl-x:hover{background:var(--s2);color:var(--tx)}
.rpl-add{margin-top:var(--sp-2);min-height:36px;padding:0 14px;border:1px dashed var(--bd);border-radius:var(--r-pill);background:none;color:var(--mu);font:inherit;font-size:var(--t-sm);cursor:pointer}
.rpl-add:hover:not([disabled]){color:var(--tx);border-color:var(--bdl)}
.rpl-add[disabled]{opacity:.45;cursor:default}
.rpl-x:focus-visible,.rpl-add:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.rpl-wait{display:flex;flex-direction:column;gap:var(--sp-2);padding-top:var(--sp-3)}
.rpl-wait-t{font-size:var(--t-sm);color:var(--mu)}
.rpl-wait .skel{height:40px}
.rpl-err{margin:var(--sp-4) 0 0;padding:var(--sp-3);border-radius:var(--r-md);background:color-mix(in srgb,var(--red) 10%,var(--s1));color:var(--tx);font-size:var(--t-sm);line-height:1.5}
.rpl-err b{display:block;margin-bottom:2px}
.rpl-miss{margin:var(--sp-2) 0 0;font-size:var(--t-sm);color:var(--red)}
.rpl-foot{display:flex;align-items:center;gap:var(--sp-3);padding:var(--sp-4) var(--sp-5);border-top:1px solid var(--bd)}
.rpl-note{flex:1;margin:0;font-size:var(--t-sm);color:var(--mu);line-height:1.45}
.rpl-acts{display:flex;gap:var(--sp-2);flex-shrink:0}
@media (max-width:640px){
#rpl-bg{align-items:flex-end;padding:0}
.rpl-box{max-width:none;max-height:92dvh;border-radius:var(--r-xl) var(--r-xl) 0 0;border-bottom:0}
.rpl-head{padding:var(--sp-4) var(--sp-4) var(--sp-2)}
.rpl-body{padding:0 var(--sp-4) var(--sp-4)}
.rpl-in{min-height:44px;font-size:16px}
.rpl-x{width:44px;height:44px}
.rpl-add{min-height:44px}
.rpl-foot{flex-direction:column;align-items:stretch;padding:var(--sp-3) var(--sp-4) max(var(--sp-4),env(safe-area-inset-bottom))}
.rpl-acts{flex-direction:column-reverse}
.rpl-acts .btn{width:100%;min-height:48px}
}`;
    document.head.appendChild(st);
  }

  const grow = (t) => { if (!t.isConnected) return; t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };

  /* One editable list: a numbered row per line, a remove button on each, and
     an add button under them that stops at the cap. */
  function editor(items, addLabel, rowLabel){
    const wrap = el('div'), ol = el('ol', 'rpl-list'), add = btn('rpl-add', '+ ' + addLabel);
    const renumber = () => {
      [...ol.children].forEach((li, i) => {
        li.querySelector('.rpl-n').textContent = String(i + 1);
        li.querySelector('.rpl-in').setAttribute('aria-label', rowLabel.replace('{0}', i + 1));
      });
      add.disabled = ol.children.length >= MAX;
    };
    const row = (value) => {
      /* A field that grows with its line, so a long question is read whole
         and not cut off at the edge; Enter does not break the line. */
      const li = el('li', 'rpl-row'), inp = el('textarea', 'rpl-in'), x = btn('rpl-x', '\u00d7', T('Remove'));
      inp.rows = 1; inp.maxLength = LEN; inp.value = value || '';
      inp.addEventListener('input', () => grow(inp));
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
      li.setAttribute('data-rpl-row', '');
      x.addEventListener('click', () => {
        const next = li.nextElementSibling || li.previousElementSibling;
        li.remove(); renumber();
        const f = next ? next.querySelector('.rpl-in') : add;
        try { f.focus(); } catch (e) {}
      });
      li.append(el('span', 'rpl-n'), inp, x);
      return li;
    };
    items.forEach(v => ol.append(row(v)));
    add.addEventListener('click', () => {
      if (ol.children.length >= MAX) return;
      const li = row(''); ol.append(li); renumber(); grow(li.querySelector('.rpl-in'));
      try { li.querySelector('.rpl-in').focus(); } catch (e) {}
    });
    renumber();
    wrap.append(ol, add);
    return { node: wrap, values: () => [...ol.querySelectorAll('.rpl-in')].map(i => clean(i.value)).filter(Boolean) };
  }

  window._rplanOpen = function(q){
    /* An engine that cannot search is not planned for: the send goes on, and
       the chat offers an engine that can (AMV21-38), as it always did. */
    const m = (typeof MODELS !== 'undefined') && MODELS[S.model];
    if (m && m.partner && m.caps && !m.caps.webSearch) { sendMsg({ _plan: '' }); return true; }
    const ovr = $('ovr'); if (!ovr) return false;
    css();
    const bg = el('div', 'ov'); bg.id = 'rpl-bg';
    const box = el('div', 'rpl-box');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'rpl-t');
    const head = el('div', 'rpl-head'), h = el('h2', null, T('Research plan')); h.id = 'rpl-t';
    head.append(h, el('p', 'rpl-q', q));
    const body = el('div', 'rpl-body'); body.setAttribute('aria-live', 'polite');
    const foot = el('div', 'rpl-foot'), note = el('p', 'rpl-note'), acts = el('div', 'rpl-acts');
    foot.append(note, acts);
    box.append(head, body, foot); bg.append(box);
    ovr.replaceChildren(bg); ovr.classList.add('on');
    try { onBackdrop(bg, closeOvr); } catch (e) {}

    let ctrl = null;
    /* Whatever empties the overlay - Cancel, Escape, another dialog - ends
       the drafting request; a plan that lands after that is dropped. */
    const gone = () => !bg.isConnected;
    const mo = new MutationObserver(() => { if (gone()) { mo.disconnect(); try { if (ctrl) ctrl.abort(); } catch (e) {} } });
    mo.observe(ovr, { childList: true });
    const cancel = btn('btn bs', T('Cancel'));
    cancel.addEventListener('click', () => closeOvr());

    /* Sent only when the box still holds the question that was planned:
       the plan belongs to that question and to no other. */
    const go = (plan) => {
      const ta = $('mta'), now = ta ? ta.value.trim() : '';
      if (ta && !now) ta.value = q;
      else if (now !== q) { closeOvr(); try { toast(T('Your message changed, so nothing was sent. Send it again to plan it.'), 'info', 6000); } catch (e) {} return; }
      closeOvr();
      sendMsg({ _plan: plan });
    };

    const drafting = () => {
      body.setAttribute('aria-busy', 'true');
      const w = el('div', 'rpl-wait'); w.setAttribute('role', 'status');
      w.append(el('span', 'rpl-wait-t', T('Drafting a plan…')), el('div', 'skel'), el('div', 'skel'), el('div', 'skel'));
      body.replaceChildren(w);
      note.textContent = '';
      const start = btn('btn bp', T('Start research')); start.disabled = true;
      acts.replaceChildren(cancel, start);
      try { cancel.focus(); } catch (e) {}
      ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      const mine = ctrl;
      Promise.resolve().then(() => aiComplete('Request:\n"""\n' + q + '\n"""', SYS,
        { json: true, max_tokens: 900, surface: 'chat', task: 'draft', signal: mine ? mine.signal : undefined }))
        .then(text => {
          if (gone() || ctrl !== mine) return;
          const p = parse(text);
          if (p) ready(p);
          else failed(T('The plan that came back could not be read.'));
        }, err => {
          if (gone() || ctrl !== mine) return;
          const m = String((err && err.message) || '');
          failed(err && err._saidPlainly ? m : (typeof _aiFriendly === 'function' ? _aiFriendly(m) : m));
        });
    };

    const ready = (p) => {
      body.removeAttribute('aria-busy');
      const qe = editor(p.questions, T('Add a question'), T('Question {0}'));
      const se = editor(p.sources, T('Add a source'), T('Source {0}'));
      const miss = el('p', 'rpl-miss'); miss.setAttribute('role', 'alert'); miss.hidden = true;
      body.replaceChildren(el('h3', 'rpl-h', T('Questions it will look into')), qe.node, miss,
        el('h3', 'rpl-h', T('Sources it will try')), se.node);
      body.querySelectorAll('.rpl-in').forEach(grow);
      note.textContent = T('It follows this plan and goes further where the evidence leads. Change anything first.');
      const start = btn('btn bp', T('Start research'));
      start.setAttribute('data-rpl-start', '');
      start.addEventListener('click', () => {
        const qs = qe.values(), ss = se.values();
        if (!qs.length) {
          miss.textContent = T('Add at least one question.'); miss.hidden = false;
          try { qe.node.querySelector('.rpl-add').focus(); } catch (e) {}
          return;
        }
        go(planText(qs, ss));
      });
      acts.replaceChildren(cancel, start);
      try { start.focus(); } catch (e) {}
    };

    const failed = (why) => {
      body.removeAttribute('aria-busy');
      const e = el('div', 'rpl-err'); e.setAttribute('role', 'alert');
      e.append(el('b', null, T('A plan could not be drafted.')), el('span', null, why || ''));
      body.replaceChildren(e);
      note.textContent = '';
      const again = btn('btn bs', T('Try again')); again.setAttribute('data-rpl-again', '');
      again.addEventListener('click', drafting);
      const plain = btn('btn bp', T('Research without a plan')); plain.setAttribute('data-rpl-plain', '');
      plain.addEventListener('click', () => go(''));
      acts.replaceChildren(cancel, again, plain);
      try { again.focus(); } catch (e) {}
    };

    drafting();
    return true;
  };
  /* For the suite: the same reading the card uses. */
  window._rplanParse = parse;
})();
