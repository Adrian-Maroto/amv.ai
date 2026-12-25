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
  /* The server's verdict on the person's check, from exit codes alone. */
  const VERDICT = { fixed: 'The check failed before and passes now.', passing: 'The check passed before and still passes.',
    broke: 'The check passed before and fails now.', failing: 'The check still fails.', unchecked: 'The check could not be run, so this is not confirmed.' };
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
    const lc = el('label', 'run-l', T('Check it with (optional)'));
    const ck = el('input', 'run-in'); ck.id = 'run-check'; ck.maxLength = 500; ck.autocomplete = 'off'; ck.spellcheck = false; ck.placeholder = 'npm test';
    lc.htmlFor = 'run-check';
    const ckn = el('p', 'brg-p run-hint', T('A command that passes when the work is right. AMV runs it before and after, and tells you what changed.'));
        const note = el('p', 'brg-p', T('It keeps going after you close this tab, for up to 40 rounds, and runs each step without asking. The workspace is cleared 5 minutes after its last use - send the result to GitHub or download it.'));
    const keep = el('p', 'brg-p run-hint', T('A run and its steps are deleted 30 days after it ends.'));
        const acts = el('div', 'brg-acts');
    const go = el('button', 'btn bp', T('Start the run')); go.type = 'submit'; go.id = 'run-go';
    const no = el('button', 'btn bs', T('Cancel')); no.type = 'button';
    acts.append(go, no);
    f.append(lp, ta, lf, fo, lc, ck, ckn, note, keep, acts);
    box.append(f);
    no.addEventListener('click', () => { box.hidden = true; box.replaceChildren(); });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const prompt = ta.value.trim();
      if(!prompt){ _needWords(ta); return; }
      go.disabled = true;
      let res;
      const body = { prompt, folder: fo.value.trim() };
      /* The commands this person told AMV never to run hold in the cloud too;
         the team's own list the server reads for itself. */
      try{ const nr = typeof neverRunRules === 'function' ? neverRunRules() : []; if(nr.length) body.never = nr; }catch(e){ /* no list on this device */ }
      if(ck.value.trim()) body.check = ck.value.trim();
      try{ res = await post('/v1/runs', body); }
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
    const cost = el('p', 'brg-p run-hint run-cost'); cost.id = 'run-cost';
    box.append(head, where, log, cost, acts);
    const me = cur = { id, after: 0, timer: 0, box, head, log, stop, clear, cost, status: '', misses: 0 };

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
    } else if(ev.type === 'check'){
      li.classList.add(ev.ok ? 'run-ok' : 'run-bad');
      li.append(el('code', 'run-cmd', (ev.phase === 'after' ? T('Check after:') : ev.phase === 'merged' ? T('Check after the helpers’ changes:') : T('Check before:')) + ' ' + String(ev.command || '')));
      li.append(el('pre', 'run-out', ev.exit === null ? T('The check could not be run.') : String(ev.text || '').slice(0, 2000)));
        } else if(ev.type === 'plan'){
      li.append(el('p', 'run-text run-note', T('Plan:')));
      li.append(el('pre', 'run-out run-plan', String(ev.text || '')));
        } else if(ev.type === 'delegate'){
      li.append(el('p', 'run-text run-note', T('Handed to a helper:') + ' ' + String(ev.task || '')));
      li.append(el('code', 'run-cmd', T('In {0}').replace('{0}', String(ev.folder || '')) + ' · ' + (Array.isArray(ev.tools) ? ev.tools.map(String).join(', ') : '') + ' · ' + T('up to {0} rounds').replace('{0}', String(+ev.rounds || 0))));
        } else if(ev.type === 'parallel'){
      /* Helpers side by side (research F020, T046): who did what, and what
         was applied - a part that collided is said, never quietly dropped. */
      const ps = Array.isArray(ev.parts) ? ev.parts : [];
      if(ev.phase === 'start'){
        li.append(el('p', 'run-text run-note', T('Handed to {0} helpers working side by side, each in its own copy:').replace('{0}', ps.length)));
        ps.forEach(x => li.append(el('code', 'run-cmd', x.k + '. ' + String(x.task || '') + (x.started === false ? ' · ' + T('could not be started') : ''))));
      } else {
        const bad = ps.some(x => x.state !== 'applied' && x.state !== 'nothing') || (ev.check && ev.check.exit !== 0);
        li.classList.add(bad ? 'run-bad' : 'run-ok');
        ps.forEach(x => li.append(el('p', 'run-text' + (x.state === 'applied' || x.state === 'nothing' ? '' : ' run-warn'), x.k + '. ' + (
          x.state === 'applied' ? T('Applied:') + ' ' + (x.files || []).join(', ')
          : x.state === 'collides' ? T('Not applied - it collides with an earlier part in') + ' ' + ((x.at && x.at.length ? x.at : x.files) || []).join(', ') + '. ' + T('Its changes are kept as a patch.')
          : x.state === 'kept' ? T('Not applied - the helper did not finish. Its changes are kept as a patch.')
          : x.state === 'nothing' ? T('Changed nothing.') : T('What it changed could not be read.')))));
      }
        } else if(ev.type === 'tests'){
      li.classList.add('run-bad');
      const files = (Array.isArray(ev.files) ? ev.files : []).slice(0, 6).map(String).join(', ');
      li.append(el('p', 'run-text run-warn', T('Test files changed during the run:') + ' ' + files + '. ' + T('Read them to be sure no test was weakened.')));
        } else if(ev.type === 'status'){
      li.append(el('span', 'run-note', T(String(ev.text || ''))));
    } else {
      li.append(el('p', 'run-text', String(ev.text || '')));
    }
    /* Like a chat (owner, Dec 12): commands and what they printed fold under
       one quiet line between the things the run says; a failure opens it. */
    if(ev.type === 'tool' || ev.type === 'result'){
      if(!me.fold){
        const f = el('li', 'run-ev run-foldli'), d = document.createElement('details'); d.className = 'run-fold';
        const sm = document.createElement('summary'); sm.className = 'run-fold-s'; const body = el('ol', 'run-fold-b');
        d.append(sm, body); f.append(d); me.log.append(f);
        me.fold = { d, sm, body, cmds: 0, files: 0, bad: 0 };
      }
      const g = me.fold;
      if(ev.type === 'tool'){ if(ev.name === 'run_command') g.cmds++; else if(ev.name === 'write_file') g.files++; }
      if(ev.type === 'result' && ev.ok === false){ g.bad++; g.d.open = true; g.d.classList.add('run-fold-bad'); }
      const bits = [];
      if(g.cmds) bits.push(T(g.cmds === 1 ? 'Ran 1 command' : 'Ran {0} commands').replace('{0}', g.cmds));
      if(g.files) bits.push(T(g.files === 1 ? 'changed 1 file' : 'changed {0} files').replace('{0}', g.files));
      let sum = bits.join(', ') || T('Details'); sum = sum.charAt(0).toUpperCase() + sum.slice(1);
      if(g.bad) sum += ' · ' + T(g.bad === 1 ? '1 did not work' : '{0} did not work').replace('{0}', g.bad);
      g.sm.textContent = sum;
      g.body.append(li);
      return;
    }
    me.fold = null;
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
      const u = res.d.usage || {};
      if(me.cost) me.cost.textContent = (+u.in || +u.out) ? T('Used about ${0} of engine time ({1} tokens in, {2} out).').replace('{0}', (+u.usd || 0).toFixed(4)).replace('{1}', (+u.in || 0).toLocaleString(_loc())).replace('{2}', (+u.out || 0).toLocaleString(_loc())) : '';
      const edited = Array.isArray(res.d.testsChanged) && res.d.testsChanged.length > 0;
      me.head.textContent = statusLine(me.status) + (res.d.verdict && VERDICT[res.d.verdict] ? ' ' + T(VERDICT[res.d.verdict]) : '')
        + (edited ? ' ' + T('Test files changed too - read them before trusting this.') : res.d.testsUnseen ? ' ' + T('AMV could not tell whether test files changed.') : '')
        + (res.d.cites && res.d.cites.bad && res.d.cites.bad.length ? ' ' + T('Some file ranges its report cites are not in the files:') + ' ' + res.d.cites.bad.slice(0, 3).map(String).join(', ') + '.' : '');
      const badCites = !!(res.d.cites && res.d.cites.bad && res.d.cites.bad.length);
      me.head.classList.toggle('run-st-bad', badCites || edited || res.d.verdict === 'broke' || res.d.verdict === 'failing' || res.d.verdict === 'unchecked');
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
