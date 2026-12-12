/* ══ A RUN THAT KEEPS GOING WITHOUT THE TAB (Dec 12) ══════════════════════

   Fetched from the cloud workspace card. The run itself is the server's
   (src/worker/10c-cloud-runs.js): one round at a time, in the person's cloud
   workspace, whether or not this tab is open. This file only starts one,
   reads its steps in order and stops it.

   Reading is by number. Every step the server records has the next number,
   and this asks for what comes after the last one it drew, so a tab that
   slept, lost its connection or was reloaded picks up exactly where it was:
   nothing drawn twice, nothing skipped. The run's id is kept in this
   browser so a reload finds it again; the steps themselves are not - the
   server has them.

   Everything the run says is drawn as text (textContent), never as markup:
   it is the model's words and the output of commands, and either can hold
   anything. */
(function(){
  const KEY = 'amv-run';
  const LIVE = { running: 1, waiting: 1, stopping: 1 };
  let cur = null;

  const el = (tag, cls, text) => { const e = document.createElement(tag); if(cls) e.className = cls; if(text != null) e.textContent = text; return e; };
  const remember = (v) => { try{ v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); }catch(e){} };
  const recall = () => {
    try{ const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && /^run_[a-f0-9]{24}$/.test(String(v.id)) ? v : null; }
    catch(e){ return null; }
  };
  async function post(path, body){
    const r = await AMV_API._fetch(path, { method: 'POST', body: JSON.stringify(body || {}) });
    return { r, d: await r.json().catch(() => ({})) };
  }
  /* Shown or not. `hidden` alone is not enough here: the shared button style
     sets its display with !important at a specificity nothing on this card
     outranks, so only an inline !important takes it off the screen. */
  const show = (b, on) => { b.hidden = !on; if(on) b.style.removeProperty('display'); else b.style.setProperty('display', 'none', 'important'); };
  const said = (d, fallback) => String((d && (d.message || (typeof d.error === 'string' && d.error))) || fallback);

  /* ── Asking for one ─────────────────────────────────────────────────── */
  function drawForm(box, repo){
    end();
    box.hidden = false;
    box.replaceChildren();
    const f = el('form', 'run-form');
    const lp = el('label', 'run-l', T('What should AMV do?'));
    const ta = el('textarea', 'run-in'); ta.id = 'run-prompt'; ta.rows = 4; ta.maxLength = 20000; ta.required = true;
    ta.placeholder = T('For example: add a contact page, run the tests and fix what fails.');
    lp.htmlFor = 'run-prompt';
    const lf = el('label', 'run-l', T('In the folder'));
    const fo = el('input', 'run-in'); fo.id = 'run-folder'; fo.value = (repo && repo.folder) || 'workspace'; fo.maxLength = 200; fo.autocomplete = 'off'; fo.spellcheck = false;
    lf.htmlFor = 'run-folder';
    const note = el('p', 'brg-p', T('It keeps going after you close this tab, for up to 40 rounds, and runs each step without asking. The workspace is cleared 5 minutes after its last use - send the result to GitHub or download it.'));
    const acts = el('div', 'brg-acts');
    const go = el('button', 'btn bp', T('Start the run')); go.type = 'submit'; go.id = 'run-go';
    const no = el('button', 'btn bs', T('Cancel')); no.type = 'button';
    acts.append(go, no);
    f.append(lp, ta, lf, fo, note, acts);
    box.append(f);
    no.addEventListener('click', () => { box.hidden = true; box.replaceChildren(); });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const prompt = ta.value.trim();
      if(!prompt){ ta.focus(); return; }
      go.disabled = true;
      let res;
      try{ res = await post('/v1/runs', { prompt, folder: fo.value.trim() }); }
      catch(err){ go.disabled = false; toast(T('AMV could not be reached. Nothing was started.'), 'error', 7000); return; }
      if(!res.r.ok || !res.d.id){ go.disabled = false; toast(said(res.d, T('The run could not be started. Nothing ran.')), 'error', 8000); return; }
      remember({ id: res.d.id, folder: res.d.folder });
      drawRun(box, res.d.id, res.d.folder);
    });
    ta.focus();
  }

  /* ── Watching one ───────────────────────────────────────────────────── */
  function drawRun(box, id, folder){
    end();
    box.hidden = false;
    box.replaceChildren();
    const head = el('p', 'brg-p run-st'); head.id = 'run-status'; head.setAttribute('aria-live', 'polite');
    const where = el('p', 'brg-p run-where', T('In {0}').replace('{0}', folder || ''));
    const log = el('ol', 'run-log'); log.id = 'run-log'; log.setAttribute('data-no-i18n', '');
    log.setAttribute('aria-label', T('Steps of the run'));
    const acts = el('div', 'brg-acts');
    const stop = el('button', 'btn bs', T('Stop')); stop.type = 'button'; stop.id = 'run-stop';
    const clear = el('button', 'btn bs', T('Start another')); clear.type = 'button'; clear.id = 'run-new'; show(clear, false);
    acts.append(stop, clear);
    box.append(head, where, log, acts);
    const me = cur = { id, after: 0, timer: 0, box, head, log, stop, clear, status: '', misses: 0 };

    stop.addEventListener('click', async () => {
      stop.disabled = true;
      let res;
      try{ res = await post('/v1/runs/stop', { id }); }
      catch(err){ stop.disabled = false; toast(T('AMV could not be reached. The run has not been stopped.'), 'error', 7000); return; }
      if(!res.r.ok){ stop.disabled = false; toast(said(res.d, T('The run could not be stopped. Try again.')), 'error', 7000); return; }
      poll(me, 0);
    });
    clear.addEventListener('click', () => { remember(null); drawForm(box, (window.CLOUD_REPO_STATE || {}).open); });
    poll(me, 0);
  }

  function statusLine(s){
    return s === 'running' ? T('Working - you can close this tab.')
      : s === 'waiting' ? T('Waiting for the engine, then carrying on.')
      : s === 'stopping' ? T('Stopping after the step running now…')
      : s === 'done' ? T('Finished.')
      : s === 'stopped' ? T('Stopped.')
      : s === 'failed' ? T('It stopped before finishing.')
      : T('Starting…');
  }

  function drawEvent(me, ev){
    const li = el('li', 'run-ev run-' + String(ev.type || 'x').replace(/[^a-z]/g, ''));
    if(ev.type === 'tool'){
      const i = ev.input || {};
      li.append(el('code', 'run-cmd', i.command ? '$ ' + i.command : String(ev.name || '') + (i.path != null ? ' ' + i.path : '')));
    } else if(ev.type === 'result'){
      li.classList.add(ev.ok ? 'run-ok' : 'run-bad');
      li.append(el('pre', 'run-out', String(ev.text || '').slice(0, 2000) || T('(no output)')));
    } else if(ev.type === 'status'){
      li.append(el('span', 'run-note', T(String(ev.text || ''))));
    } else {
      li.append(el('p', 'run-text', String(ev.text || '')));
    }
    me.log.append(li);
  }

  async function poll(me, wait){
    clearTimeout(me.timer);
    me.timer = setTimeout(async () => {
      if(cur !== me || !me.box.isConnected){ return; }
      let res;
      try{ res = await post('/v1/runs/events', { id: me.id, after: me.after }); }
      catch(err){ res = null; }
      if(cur !== me) return;
      if(!res || (!res.r.ok && res.r.status !== 404)){
        me.misses++;
        me.head.textContent = T('AMV cannot be reached right now. The run carries on; this will catch up.');
        return poll(me, Math.min(60000, 3000 * me.misses));
      }
      if(res.r.status === 404){
        remember(null);
        me.head.textContent = T('This run is no longer there.');
        show(me.stop, false); show(me.clear, true);
        return;
      }
      me.misses = 0;
      const evs = Array.isArray(res.d.events) ? res.d.events : [];
      for(const ev of evs){ if(+ev.seq > me.after){ drawEvent(me, ev); me.after = +ev.seq; } }
      me.status = String(res.d.status || '');
      me.head.textContent = statusLine(me.status);
      const live = !!LIVE[me.status];
      show(me.stop, live); me.stop.disabled = me.status === 'stopping';
      show(me.clear, !live);
      if(!live){ remember(null); return; }
      /* More than one page waiting: read on at once. Otherwise every two
         seconds while somebody can see it, and rarely while nobody can. */
      poll(me, evs.length >= 200 ? 0 : document.hidden ? 15000 : 2000);
    }, wait);
  }
  function end(){ if(cur){ clearTimeout(cur.timer); cur = null; } }

  /* Open the card's run box: the run this browser started, or the form. */
  window._amvRunsOpen = function(box, repo){
    const was = recall();
    if(was) drawRun(box, was.id, was.folder);
    else drawForm(box, repo);
  };
  window._amvRunsRemembered = () => !!recall();
})();
