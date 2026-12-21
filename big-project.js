/* A BIG PROJECT IS KEPT ON THE DEVICE (owner, Dec 13: "a zip of AMV's own
   repository stops at 100 files"). Projects were saved with the rest of the
   sessions in localStorage, which holds about five megabytes for the whole
   site - so a project was capped at 100 files, and a bigger one could never
   have been kept. A project past BP_LIMIT characters is now kept in this
   browser's IndexedDB, which holds hundreds of megabytes, under its
   session's id; the saved session holds a small reference instead
   (`projectRef`), and opening the session reads the files back.

   Fetched when a project grows past the limit, and when a saved session
   refers to one. The account's sync carries the files while they fit in it
   and the reference when they do not (_syncTrim), and a device that opens a
   session whose files it does not hold is told where they are. */
(function(){
  const BP_LIMIT = 1000000;        // characters of files, beyond which a project lives in IndexedDB
  const DB = 'amv-projects', ST = 'p';
  let dbP = null;
  const open = () => dbP || (dbP = new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(ST)) r.result.createObjectStore(ST); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => { dbP = null; rej(r.error); };
  }));
  const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction(ST, mode); const out = fn(t.objectStore(ST)); t.oncomplete = () => res(out && out.result); t.onerror = t.onabort = () => rej(t.error); }); };
  const size = (proj) => { let n = 0; for (const k in proj) { const f = proj[k]; n += (f && typeof f.content === 'string') ? f.content.length : 0; } return n; };
  /* What was last written for each session, so an unchanged project is not
     written again on every save. */
  const wrote = new Map();
  const tr = (s) => (typeof T === 'function' ? T(s) : s);
  const sig = (proj) => { let n = 0, t = 0; for (const k in proj) { n++; const f = proj[k]; t = Math.max(t, (f && f.ts) || 0); } return n + ':' + t + ':' + size(proj); };

  /* The sessions as localStorage should hold them: a big project replaced by
     its pointer, written to IndexedDB first if it changed. */
  function _bpOut(list){
    return (list || []).map(s => {
      const st = s && s.kind === 'dev' && s.state;
      /* Its files are still being read, or are on another device: the pointer
         stays, with whatever was made here on top of it. */
      if (!st || !st.project || st.projectRef) return s;
      const n = Object.keys(st.project).length;
      /* Once here, a project stays here: one copy of it, never an old large
         one behind a newer small one. */
      if (!wrote.has(s.id) && size(st.project) <= BP_LIMIT) return s;
      /* Every file removed by the person, said, so they are not brought back. */
      if (!n) return Object.assign({}, s, { state: Object.assign({}, st, { noFiles: 1 }) });
      const g = sig(st.project);
      if (wrote.get(s.id) !== g) {
        wrote.set(s.id, g);
        tx('readwrite', o => o.put({ project: st.project, at: Date.now() }, s.id))
          .catch(() => { wrote.delete(s.id); try { toast(tr('This project is too big to keep on this device - its files stay open in this tab only.'), 'error', 9000); } catch (e) {} });
      }
      return Object.assign({}, s, { state: Object.assign({}, st, { project: {}, projectRef: { files: n, at: Date.now(), web: Object.keys(st.project).some(f => /\.html?$/i.test(f)) } }) });
    });
  }

  /* A session's files, read back if it is still the one open. Answers '' when
     they are here, 'away' when this device does not hold them, and 'failed'
     when it could not be asked - three different things to tell somebody. */
  async function _bpIn(id){
    let rec = null;
    try { rec = await tx('readonly', o => o.get(id)); }
    catch (e) { console.error('AMV: the project store could not be read', e); return 'failed'; }
    setTimeout(prune, 0);
    if (!rec || !rec.project) return 'away';
    if (typeof _activeSession === 'undefined' || _activeSession.dev !== id) return '';
    /* What was changed while they were being read wins. */
    _DEV.project = Object.assign({}, rec.project, _DEV.project);
    _DEV.projectRef = null;
    wrote.set(id, sig(rec.project));
    const sess = (_SESSIONS || []).find(s => s && s.id === id);
    if (sess && sess.state) { sess.state = Object.assign({}, sess.state, { project: _DEV.project }); delete sess.state.projectRef; }
    try { if (!_DEV.activePath || !_DEV.project[_DEV.activePath]) _DEV.activePath = _devEntryFile(); _devRenderTree(); _devShowActive(); _devPaintPreview(); } catch (e) {}
    return '';
  }
  /* A copy of a saved session with its files in it, for what has to send or
     export the work itself; null when this device does not hold them. */
  async function _bpWhole(s){
    const st = (s && s.state) || {};
    if (!st.projectRef) return s;
    const p = await _bpProjectGet(s.id); if (!p) return null;
    const out = Object.assign({}, s, { state: Object.assign({}, st, { project: Object.assign({}, p, st.project) }) });
    delete out.state.projectRef;
    return out;
  }

  /* THE TURNS BEFORE A SESSION'S LATEST FORTY (Build 26 A083), under "t:" and
     its id, each with its place in the conversation. `base` is the place of
     the first turn the page holds: what is here from there on is replaced by
     what the page says, what is before it is left as it is. */
  const told = new Map();
  async function _bpTurnsKeep(id, base, turns){
    const text = JSON.stringify(turns);   // as the saved session holds them
    let h = 2166136261 >>> 0; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    const g = base + ':' + text.length + ':' + h;
    if (told.get(id) === g) return true;
    try {
      await tx('readwrite', o => { const was = o.get('t:' + id); was.onsuccess = () => {
        const list = (was.result || []).filter(t => t.n < base); let n = base;
        for (const m of JSON.parse(text)) { if (!m.gap) list.push({ n, m }); n += m.gap || 1; }
        o.put(list, 't:' + id);
      }; });
    } catch (e) {
      console.error('AMV: earlier turns could not be kept', e);
      if (!told.has('!' + id)) { told.set('!' + id, 1); try { toast(tr('This device is out of room, so the earlier messages of this project stay in this tab only.'), 'error', 9000); } catch (_) {} }
      return false;
    }
    told.set(id, g);
    return true;
  }
  async function _bpTurnsGet(id){ return (await tx('readonly', o => o.get('t:' + id))) || []; }

  /* A project's pictures, fonts and sound, kept for its preview only (queue
     item 5), under "a:" and its session's id; they go when the session does. */
  async function _bpAssetsPut(id, assets){ if (!id || !assets || !Object.keys(assets).length) return false; await tx('readwrite', o => o.put(assets, 'a:' + id)); return true; }
  /* A stored project's files, read for a library card's picture only: nothing
     is opened or changed. */
  async function _bpProjectGet(id){ try { const r = await tx('readonly', o => o.get(id)); return (r && r.project) || null; } catch (e) { return null; } }
  async function _bpAssetsGet(id){ try { return (await tx('readonly', o => o.get('a:' + id))) || null; } catch (e) { return null; } }
  /* WHAT NO SESSION NAMES ANY MORE IS REMOVED - a day after it was first found
     so, and only when every list on this device could be read (_projLive).
     Deleting a project removes its files at once (_projDrop); this is for what
     that missed. It used to compare with the signed-in person's sessions
     alone, two seconds after this file loaded: the next person to use the
     browser wiped everybody else's large projects (found Dec 21). */
  const SEEN = '~seen';
  async function prune(){
    let live; try { live = _projLive(); for (const s of _SESSIONS || []) if (s) live.add(s.id); } catch (e) { console.warn('AMV: a session list could not be read, so nothing is tidied', e); return; }
    try {
      const keys = await tx('readonly', o => o.getAllKeys()), seen = (await tx('readonly', o => o.get(SEEN))) || {}, now = Date.now(), next = {};
      for (const k of keys) {
        if (k === SEEN || live.has(String(k).replace(/^[at]:/, ''))) continue;
        if (seen[k] && now - seen[k] > 86400000) await tx('readwrite', o => o.delete(k)); else next[k] = seen[k] || now;
      }
      if (JSON.stringify(next) !== JSON.stringify(seen)) await tx('readwrite', o => o.put(next, SEEN));
    } catch (e) { console.warn('AMV: the project store could not be tidied', e); }
  }
  setTimeout(prune, 2000);
  try { Object.assign(window, { _bpOut, _bpIn, _bpWhole, _bpTurnsKeep, _bpTurnsGet, _bpAssetsPut, _bpAssetsGet, _bpProjectGet, BP_LIMIT }); } catch (e) { /* no window: nothing to expose */ }
})();
