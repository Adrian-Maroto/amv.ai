/* WHAT WAITS TO BE SENT (Dec 24, the owner: "I'm queuing messages for when my limits reset ... What if I
   stop? How do I add things to the queue?"). One list for chat, Coding and Studio, over the box it was
   written in. Fetched when the page is idle, or at once when something waits already.

   WHAT GOES IN: a message sent while AMV answers there, or while the allowance is used up - with its files,
   how deep to research and the plan that was approved. Nothing in the list has been sent.
   WHEN IT GOES: after the answer it waited for; at the moment the allowance is back, one at a time over all
   chats, in the order written; when the connection is back. Stop, and an answer that ended in an error, hold
   the list: then it goes when somebody presses Send, and what is written after that goes at once.
   HOW IT LOOKS (the owner's picture, Dec 24): a message that has not gone yet - its bubble at the right end of the
   conversation, faded, and one small Send now under them all. Nothing is explained while an answer is being
   written; what has to be known is said in a few words beside it: stopped, or out of usage.
   WHAT CAN BE DONE WITH IT: press the words to change them; Send now stops the answer, and the first one goes;
   Cmd or Ctrl and Enter do that from the box, and what is written there goes first; X takes one out.

   WHERE IT IS KEPT: one key for each open tab, `amv_wait_<id>`, under the account it belongs to; files and
   long texts in a database of their own, written before the key that names them. A tab holds a lock named
   after its key for as long as something waits in it, so another tab takes a list over only when the tab it
   was written in is gone - and never while that one could still send it. A temporary chat is kept nowhere. */
(() => {
  const PRE = 'amv_wait_', LONG = 20000, DAY = 864e5, TRIES = 5;
  const HOST = { chat: 'chat-q', dev: 'dev-queue', studio: 'studio-q' };
  const BOX = { chat: 'mta', dev: 'dev-msg', studio: 'studio-refine' };
  const TALK = { chat: 'cm', dev: 'dev-log', studio: 'st-log' };
  let items = [], who = null, me = '', letGo = null;
  let opened = null, saving = Promise.resolve(), ready = Promise.resolve();
  let timer = 0, on = '', editing = '', asked = 0, marks = '', quiet = 0, hurry = '';

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const rest = (ms) => new Promise(r => setTimeout(r, ms));
  const warn = (what) => (e) => { console.warn('[AMV] ' + what, e); return null; };
  const acct = () => ((S.user && S.user.email) || '').toLowerCase();
  const keyOf = (id) => _scopeKey(PRE + id);
  const box = (w) => document.getElementById(BOX[w]);

  /* ---- where a message belongs, and whether AMV is at work there ---- */
  const shown = (w) => (w === 'chat' ? S.cur : w === 'dev' ? _activeSession.dev : _STUDIO.activeId) || '';
  const mine = (w, to) => items.filter(x => x.where === w && x.to === to);
  const exists = (x) => x.where === 'chat' ? (S.convs || []).some(c => c && c.id === x.to)
    : x.where === 'dev' ? x.to === shown('dev') : (_STUDIO.artifacts || []).some(a => a && a.id === x.to);
  const busy = (w, to) => w === 'chat' ? _TURNS.has(_turnKey(to)) : w === 'dev' ? !!_DEV.busy && to === shown('dev') : _studioBusy(to);

  /* ---- files and long texts ---- */
  const heavy = (x) => !!(x.files && x.files.length) || x.text.length > LONG || !!x.made;
  const nameList = (x) => (x.files || []).flatMap(f => f.items ? f.items.map(i => i.name) : [f.name]).filter(Boolean);
  const db = () => opened = opened || new Promise(res => {
    const no = (e) => { warn('what waits cannot be kept in this browser')(e); res(null); };
    let r; try { r = indexedDB.open('amv_waiting:' + (who || 'guest'), 1); } catch (e) { no(e); return; }
    r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'id' });
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opened = null; }; res(r.result); };
    r.onerror = () => no(r.error);
  });
  const bodies = async (mode, fn) => { const d = await db(); return d ? _libTx(d, mode, fn) : null; };
  async function keep(x) {
    if (x.temp || !heavy(x)) return;
    const files = [];
    /* A file still being read is waited for: what is kept is what was read. */
    for (const f of x.files || []) { const { ready: r, ...o } = f; files.push(r ? { ...o, got: await r } : f); }
    if (!items.includes(x)) return;   // sent or taken out meanwhile
    x.kept = !!(await bodies('readwrite', st => st.put({ id: x.id, text: x.text, files, made: x.made || null })).catch(warn('a waiting file could not be kept on this device')));
  }
  async function body(x) {
    if (!x.far) return !!(x.files || !x.names.length);
    const r = await bodies('readonly', st => st.get(x.id)).catch(warn('a waiting file could not be read')), b = r && r.result;
    if (!b) return false;
    x.text = b.text; x.made = b.made; x.far = 0; x.kept = true;
    x.files = (b.files || []).map(f => f.got ? { ...f, ready: Promise.resolve(f.got) } : f);
    return true;
  }

  /* ---- the key, and the lock that says this tab is still here ---- */
  function slim(x) {
    const far = x.far || (heavy(x) && x.kept) ? 1 : 0;
    return { id: x.id, at: x.at, where: x.where, to: x.to, text: far && x.text.length > LONG ? x.text.slice(0, 300) : x.text, far, names: x.names,
      plan: x.plan || '', depth: x.depth || '', hold: x.hold ? 1 : 0, why: x.why || '', tries: x.tries | 0, lim: x.lim ? 1 : 0 };
  }
  function hold() {
    if (letGo || !navigator.locks) return Promise.resolve(true);
    return new Promise(res => {
      navigator.locks.request('amv-wait-' + me, { ifAvailable: true }, lock => lock ? new Promise(done => { letGo = done; res(true); }) : res(false))
        .catch(e => { warn('this tab could not mark its list')(e); res(true); });
    });
  }
  const free1 = () => { if (letGo) letGo(); letGo = null; };
  const save = () => saving = saving.then(write).catch(warn('what waits could not be saved on this device'));
  async function write() {
    const some = () => items.filter(x => !x.temp);
    if (!some().length) {
      if (me) { localStorage.removeItem(keyOf(me)); sessionStorage.removeItem('amv_wait_me'); me = ''; }
      free1(); return;
    }
    do { if (!me) me = _rid(6); if (await hold()) break; me = ''; } while (!me);
    sessionStorage.setItem('amv_wait_me', me);
    store(PRE + me, { lim: quotaLocked() ? { at: _quotaLockUntil, msg: _quotaMsg } : null, items: some().map(slim) });
  }

  /* ---- in and out ---- */
  async function put(x) {
    await start();
    const front = x.front;
    x = Object.assign({ id: 'w' + Date.now().toString(36) + _rid(3), at: Date.now() }, x);
    delete x.front; Object.keys(x).forEach(k => x[k] === undefined && delete x[k]);
    if (!x.id) x.id = 'w' + Date.now().toString(36) + _rid(3);
    x.names = nameList(x); if (quotaLocked()) x.lim = 1;
    if (front) items.unshift(x); else items.push(x);
    x.saving = keep(x).then(save).then(() => soon());
    if (hurry === x.where) { hurry = ''; press(x); }
    draw(); mark(); end(x.where); return x;
  }
  function out(x) {
    const i = items.indexOf(x); if (i < 0) return;
    items.splice(i, 1);
    if (x.far || heavy(x)) Promise.resolve(x.saving).then(() => bodies('readwrite', st => st.delete(x.id))).catch(warn('a waiting file could not be removed'));
    save(); draw(); mark();
  }
  /* The small clock beside a chat's name, and the first words of one that has nothing else yet. */
  function mark() {
    const m = [...new Set(items.map(x => x.to))].join(); if (m === marks) return;
    marks = m; renderHist(); if (_wsHere() === 'studio' && S.tab !== 'help' && window._stRedrawLog) window._stRedrawLog();
  }
  /* Taken out, and it was all there was in a project or a design: that has nothing left to keep. */
  function bare(x) {
    if (x.where === 'chat' || mine(x.where, x.to).length) return;
    if (x.where === 'studio') { const a = _STUDIO.artifacts.find(y => y && y.id === x.to); if (!a || a.html || (a.history || []).length) return; a.brief = a.name = ''; }
    _sessBare(_activeSession[x.where]);
  }

  /* ---- sending ---- */
  const soon = (ms) => { clearTimeout(timer); timer = setTimeout(run, ms || 60); };
  function run() {
    clearTimeout(timer);
    if (!items.length || quotaLocked() || navigator.onLine === false || who !== acct()) return;
    if (Date.now() < quiet) { timer = setTimeout(run, quiet - Date.now()); return; }
    /* Back after a limit it is one answer at a time over all chats, and what was written first is answered first:
       `on` is the one being answered, and one that has to wait a moment is not overtaken by those behind it. */
    if (on && !items.some(x => x.going) && !busy(...on.split(' '))) on = '';
    let next = 0, wait = false; const seen = new Set();
    for (const x of items.slice()) {
      if (x.hold) continue;
      const k = x.where + ' ' + x.to; if (seen.has(k)) continue; seen.add(k);
      if (x.going || editing === x.id || !exists(x) || busy(x.where, x.to) || ending.has(k) || (x.lim && (on || wait))) continue;
      if (x.after > Date.now()) { next = next ? Math.min(next, x.after) : x.after; wait = wait || !!x.lim; continue; }
      send(x, true);
    }
    if (next) timer = setTimeout(run, Math.max(50, next - Date.now()));
  }
  async function send(x, auto) {
    if (x.going) return;
    const k = x.where + ' ' + x.to; x.going = true; x.after = 0; if (x.lim) on = k; draw();
    try {
      if (!(await body(x))) { lost(x); return; }
      const files = x.files || [], same = { text: x.text, id: x.id, at: x.at, tries: x.tries | 0 }, taken = () => out(x);
      if (x.where === 'chat') await sendMsg({ _queued: { ...same, conv: x.to, att: files[0] || null, depth: x.depth || '', made: x.made || null, temp: !!x.temp, auto: !!auto,
        later: (ms) => { x.after = Date.now() + ms; } }, _plan: x.plan || '', _onAccept: taken });
      else if (x.where === 'dev') await _devSend({ ...same, files, taken });
      else await _studioRefine({ ...same, files, art: x.to, taken });
    } catch (e) { warn('a waiting message could not be sent')(e); }
    finally {
      if (items.includes(x)) {
        x.going = false;
        /* Not taken, and nothing says when to try again: it waits for a press rather than trying for ever. */
        if (!(x.after > Date.now()) && !quotaLocked() && !busy(x.where, x.to)) { x.hold = true; x.why = ''; }
        save();
      }
      draw(); soon();
    }
  }
  /* A file this device no longer has: said by name, and the words go back into the box when it is free. */
  function lost(x) {
    toast(_tf('{0} is not kept on this device any more. Attach it again, then send.', x.names.join(', ') || x.text.slice(0, 40)), 'error', 7000);
    const t = box(x.where); if (!t || shown(x.where) !== x.to || t.value.trim()) return;
    t.value = x.text; t.dispatchEvent(new Event('input', { bubbles: true })); out(x);
  }
  function press(x) {
    mine(x.where, x.to).forEach(y => { y.hold = false; y.why = ''; });
    items.splice(items.indexOf(x), 1); items.unshift(x);
    if (busy(x.where, x.to) && !quotaLocked()) {
      x.now = true; save(); draw();
      if (x.where === 'chat') stopGenerating(); else if (x.where === 'dev') _devStop(); else _studioStop(x.to);
      return;
    }
    if (quotaLocked() && _quotaLockUntil > Date.now()) { x.lim = 1; save(); draw(); return; }   // released: it goes when the usage is back
    if (quotaLocked()) quotaUnlock(true);
    save(); send(x, false);
  }
  /* Cmd or Ctrl and Enter in a box while AMV answers there: what is written goes first; with an empty box, what waits. */
  async function now(w) {
    const x = mine(w, shown(w)).find(y => !y.going);
    if (!box(w).value.trim() && !(w === 'chat' ? S.att : _boxFiles[w].length)) { if (x) press(x); return; }
    hurry = w;
    try { await (w === 'chat' ? sendMsg() : w === 'dev' ? _devSend() : _studioRefine()); } finally { hurry = ''; }
  }
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey) || e.isComposing || e.keyCode === 229) return;
    const w = Object.keys(BOX).find(k => e.target === box(k)); if (!w || !busy(w, shown(w))) return;
    e.preventDefault(); e.stopPropagation(); now(w);
  }, true);
  /* What an empty box says about it. A finger has no such keys. */
  function keys() {
    const b = _boxHere(), w = b && Object.keys(BOX).find(k => BOX[k] === b.id); if (!w || who !== acct()) return '';
    return !quotaLocked() && busy(w, shown(w)) && mine(w, shown(w)).some(x => !x.going) && matchMedia('(hover:hover) and (pointer:fine)').matches
      ? _isMac() ? '\u2318\u23ce to send now' : 'Ctrl+Enter to send now' : '';
  }
  /* The work there is over, and how it ended is told in a moment (ended, below). Until then nothing goes: a timer already
     running sent what waits in that gap, after Stop, before it could be held. */
  const ending = new Set();
  /* An answer has ended there. Stopped or failed holds what waits - unless it was stopped to send one of them. */
  function ended(w, to, how) {
    ending.delete(w + ' ' + to);
    const l = mine(w, to), now = l.find(x => x.now); l.forEach(x => { delete x.now; });
    if (!now && how && (how.stopped || how.failed)) l.forEach(x => { if (!x.going) { x.hold = true; x.why = how.stopped ? 'stop' : ''; } });
    if (l.length) { save(); draw(); }
    soon(1);
  }
  /* Refused because the allowance ran out: back to the front, whole. */
  function again(raw, lim) {
    const tries = (raw.tries | 0) + 1, x = Object.assign({}, raw, { front: true, tries, lim: 1 });
    if (lim.at && lim.at <= Date.now()) x.after = Date.now() + Math.min(30, 2 ** tries) * 60000;
    if (tries > TRIES) x.hold = true;
    return put(x);
  }
  const limited = () => { items.forEach(x => { if (!x.hold) x.lim = 1; }); save(); draw(); };
  /* The allowance is back. Not everybody in the same instant: least of all when a day begins for all of them. */
  const free = (day) => { limited(); quiet = Date.now() + 400 + Math.random() * (day ? 20000 : 1500); soon(); };
  /* Coding's agent reads what waits at its next step - up to the first one that has a file, is held or is being changed. */
  function join() {
    const got = [];
    for (const x of mine('dev', shown('dev'))) { if (x.hold || x.going || x.now || editing === x.id || x.names.length || x.far) break; got.push(x); }
    got.forEach(out); return got.map(x => x.text);
  }
  const unjoin = (texts) => [...texts].reverse().forEach(t => put({ where: 'dev', to: shown('dev'), text: t, files: [], front: true }));

  /* ---- after a refresh, and from a tab that is gone ---- */
  const gone = async (id) => !(await navigator.locks.query()).held.some(l => l.name === 'amv-wait-' + id);
  const start = () => who === acct() ? ready : (ready = begin());
  async function begin() {
    who = acct(); items = []; me = ''; opened = null; free1();
    let lim = null; const own = sessionStorage.getItem('amv_wait_me') || '';
    if (own && localStorage.getItem(keyOf(own))) {
      /* A refresh gets its own back as soon as the page before it has let go. Still held: this is a copy of that tab. */
      let ok = !navigator.locks;
      for (let i = 0; !ok && i < 12; i++) { if (i) await rest(250); ok = await gone(own); }
      if (ok) { me = own; await hold(); lim = back(load(PRE + me)); } else sessionStorage.removeItem('amv_wait_me');
    }
    resume((await others(false)) || lim);
  }
  function back(d) {
    const had = new Set(items.map(x => x.id)), now = Date.now(), lim = d && d.lim;
    for (const x of (d && d.items) || []) {
      if (!x || had.has(x.id) || now - x.at > 30 * DAY) continue;
      x.names = x.names || [];
      /* What waited for an answer waits for a press now: that answer ended with the page. What waited for the
         allowance still goes by itself, unless it came back more than a day ago. */
      if (!x.lim || (lim && lim.at && now - lim.at > DAY)) x.hold = true;
      items.push(x);
    }
    return items.some(x => x.lim && !x.hold) ? lim || { at: 0 } : null;
  }
  async function others(twice) {
    const p = keyOf(''), find = async () => {
      const held = navigator.locks ? new Set((await navigator.locks.query()).held.map(l => l.name)) : new Set();
      return Object.keys(localStorage).filter(k => k.startsWith(p)).map(k => k.slice(p.length)).filter(id => id !== me && !held.has('amv-wait-' + id));
    };
    let dead = await find();
    /* A tab that is being refreshed holds nothing for a moment, and is about to come back for its own. */
    if (dead.length && twice) { await rest(4000); const l = await find(); dead = dead.filter(id => l.includes(id)); }
    if (!dead.length) return null;
    const take = async () => {
      let lim = null;
      for (const id of dead) { const d = load(PRE + id); if (d) lim = back(d) || lim; }
      if (!navigator.locks) items.forEach(x => { x.hold = true; });   // nothing here can say whether that tab is still open
      await save(); dead.forEach(id => localStorage.removeItem(keyOf(id))); return lim;
    };
    return navigator.locks ? navigator.locks.request('amv-wait-adopt', take) : take();
  }
  async function resume(lim) {
    draw(); mark(); if (!lim) { soon(); return; }
    if (!quotaLocked() && (!lim.at || lim.at > Date.now())) quotaLock(lim.at || 0, lim.msg || '');
    await look(); draw(); soon(800);
  }
  /* The server is asked before anything goes: it alone knows whether the allowance is back. */
  async function look() {
    if (_quotaWhy && _quotaWhy.code === 'family_cap') return;   // the organiser's own cap: the plan's usage says nothing about it
    asked = Date.now();
    const d = await _srvUsageRefresh(true), b = d && _srvUsageAt >= asked ? _usageBinding(d) : null;
    if (!b) return;
    if (b.pct < 100) { if (quotaLocked()) quotaUnlock(true); return; }
    if (!quotaLocked()) quotaLock(+b.at || 0, '');
    /* Extra usage on the balance can pay for what waits, the way the person set it: by itself, or when they say so. */
    const c = await AMV_API._fetch('/v1/credit', { method: 'GET', timeout: 10000 }).then(r => r.json()).catch(warn('the extra usage could not be read'));
    if (!c || !c.ok || !c.eligible || !quotaLocked()) return;
    if (!(c.balance > 0)) { if (Date.now() - _creditBack < 120000) setTimeout(look, 5000); return; }   // just paid: it is on its way
    if (c.mode === 'auto') { quotaUnlock(true); return; }
    _quotaWhy = { code: (_quotaWhy && _quotaWhy.code) || '', held: c.mode === 'ask' ? 'ask' : 'stop', short: false };
    _renderQuotaNotice();
  }
  function wake() {
    if (document.visibilityState !== 'visible' || who !== acct()) return;
    if (!quotaLocked() && _quotaLocked) quotaUnlock();   // the reset passed while the computer slept
    others(true).then(l => l && resume(l)).catch(warn('what waits in a closed tab could not be read'));
    if (quotaLocked() && items.some(x => !x.hold) && Date.now() - asked > 300000) look();
    soon();
  }

  /* ---- on the screen: a row is kept while it says the same, and the one being changed is never touched ---- */
  function line(l, w, to) {
    const go = l.filter(x => !x.hold);
    if (!go.length) return T(l.some(x => x.why === 'stop') ? 'Stopped. Waiting here until you press Send.' : 'Waiting here until you press Send.');
    if (quotaLocked()) return T(_quotaLockUntil > 0 ? 'Sent when your usage is back.' : 'Kept here until your usage is back.');
    if (busy(w, to)) return T(w === 'dev' && _AGENT.running && !go[0].names.length ? 'Joins this turn at its next step' : 'Sent when this answer is done. Stop keeps it here.');
    return T(navigator.onLine === false ? 'Sent when you are online again.' : 'Sending…');
  }
  /* A bubble more or less makes the conversation above shorter or longer: somebody at its end stays there. */
  const atEnd = (e) => !!e && e.scrollHeight - e.scrollTop - e.clientHeight < 60;
  function end(w) { const l = document.querySelector('#' + HOST[w] + ' .wq-l'); if (l) l.scrollTop = l.scrollHeight; }
  function draw() {
    if (editing && !document.querySelector('.wq-e')) editing = '';   // the screen it was on has gone
    for (const w in HOST) {
      const h = document.getElementById(HOST[w]); if (!h) continue;
      const to = shown(w), l = who === acct() ? mine(w, to) : [], talk = document.getElementById(TALK[w]), low = atEnd(talk); h.hidden = !l.length;
      if (!l.length) { if (h.firstChild) { if (h.contains(document.activeElement) && box(w)) box(w).focus(); h.replaceChildren(); } continue; }
      let ul = h.querySelector('.wq-l'), say = h.querySelector('.wq-s'), go = h.querySelector('.wq-go');
      if (!ul) {
        h.setAttribute('role', 'group'); h.setAttribute('aria-label', T('Waiting to be sent'));
        ul = el('ul', 'wq-l'); say = el('p', 'wq-s'); say.setAttribute('role', 'status'); go = el('button', 'wq-go'); go.type = 'button';
        go.addEventListener('click', () => { const x = mine(w, shown(w)).find(y => !y.going); if (x) press(x); });
        const foot = el('div', 'wq-b'); foot.append(say, go); h.replaceChildren(ul, foot);
      }
      const rows = new Map([...ul.children].map(r => [r.dataset.w, r]));
      l.forEach((x, i) => {
        const sig = [x.text, x.names, x.going].join('\u0001'); let r = rows.get(x.id); rows.delete(x.id);
        if (!r || (r._sig !== sig && editing !== x.id)) {
          const n = row(x), f = r && r.contains(document.activeElement) ? document.activeElement.className : ''; n._sig = sig;
          if (r) r.replaceWith(n); r = n;
          if (f) { const b = [...n.children].find(c => c.className === f && !c.disabled) || box(w); if (b) b.focus(); }
        }
        if (ul.children[i] !== r) ul.insertBefore(r, ul.children[i] || null);
      });
      rows.forEach(r => r.remove());
      const t = line(l, w, to); if (say.textContent !== t) say.textContent = t;
      /* While an answer is being written the look says it all; the words are there for a screen reader, and on the button. */
      const at = busy(w, to), plain = at && !quotaLocked() && l.some(x => !x.hold), can = l.some(x => !x.going)
        ? quotaLocked() ? (!(_quotaLockUntil > 0) || l.some(x => x.hold) ? 'Send' : '') : at ? 'Send now' : l.some(x => x.hold) ? 'Send' : '' : '';
      say.classList.toggle('sr-only', plain); go.title = plain ? t : '';
      if (!can && go === document.activeElement && box(w)) box(w).focus();
      go.hidden = !can; if (can && go.textContent !== T(can)) go.textContent = T(can);
      if (low) talk.scrollTop = talk.scrollHeight;
    }
    _boxNow();
  }
  function cross() {
    const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: 16, height: 16, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
    p.setAttribute('d', 'M6 6l12 12M18 6L6 18'); s.appendChild(p); return s;
  }
  function row(x) {
    const li = el('li', 'wq-row' + (x.going ? ' wq-going' : '')); li.dataset.w = x.id;
    const t = el('button', 'wq-t'), words = el('span', 'wq-w', x.text || x.names.join(', '));
    t.type = 'button'; t.title = T('Edit message'); t.disabled = !!x.going; words.setAttribute('data-no-i18n', ''); _setDir(words, x.text); t.appendChild(words);
    if (x.text && x.names.length) { const f = el('span', 'wq-f', x.names.join(', ')); f.setAttribute('data-no-i18n', ''); t.appendChild(f); }
    t.addEventListener('click', () => edit(x)); li.appendChild(t);
    if (!x.going) {
      const k = el('button', 'wq-x'); k.type = 'button'; k.setAttribute('aria-label', T('Remove this queued message')); k.appendChild(cross());
      k.addEventListener('click', () => { out(x); bare(x); const b = box(x.where); if (b) b.focus(); }); li.appendChild(k);
    }
    return li;
  }
  async function edit(x) {
    if (x.going || editing) return;
    if (x.far && !(await body(x))) { lost(x); return; }
    const li = [...document.querySelectorAll('.wq-row')].find(r => r.dataset.w === x.id); if (!li || editing) return;
    editing = x.id;
    const ta = el('textarea', 'wq-e'); ta.value = x.text; ta.rows = 1; ta.setAttribute('aria-label', T('Edit message')); _setDir(ta, x.text);
    let over = false; const fit = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 200) + 'px'; };
    const end = (keepIt, toBox) => {
      if (over) return; over = true; editing = ''; li._sig = ''; const v = ta.value.trim();
      if (keepIt && v !== x.text) {
        if (!v && !x.names.length) out(x);
        else { x.text = v; x.made = null; x.saving = keep(x).then(save); }   // a long text read before was read as it stood: changed, it is read again
      }
      draw(); if (toBox) { const b = box(x.where); if (b) b.focus(); } soon();
    };
    ta.addEventListener('input', fit); ta.addEventListener('blur', () => end(true));
    ta.addEventListener('keydown', e => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); end(true, true); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(false, true); }
    });
    li.replaceChildren(ta); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); fit();
  }

  document.addEventListener('visibilitychange', wake); window.addEventListener('focus', wake);
  window.addEventListener('online', () => { draw(); soon(); }); window.addEventListener('offline', draw);
  window._wq = {
    put, out, again, ended, free, limited, start, run, join, unjoin, look, keys,
    draw: () => { draw(); if (items.length) soon(); },
    first: (id) => { if (who !== acct()) { start(); return ''; } const x = items.find(y => y.to === id); return x ? x.text || x.names.join(', ') : ''; },
    has: (id) => items.some(x => x.to === id),
    goes: () => items.some(x => !x.hold),
    ending: (w, to) => ending.add(w + ' ' + to),
    drop: (id) => items.filter(x => x.to === id).forEach(out),
    forget: () => { items = []; if (me) sessionStorage.removeItem('amv_wait_me'); me = ''; draw(); },
    all: () => items.slice(),
  };
  start();
})();
