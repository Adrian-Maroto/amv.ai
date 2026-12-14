/* A BIG PROJECT IS KEPT ON THE DEVICE (owner, Dec 13: "a zip of AMV's own
   repository stops at 100 files"). Projects were saved with the rest of the
   sessions in localStorage, which holds about five megabytes for the whole
   site - so a project was capped at 100 files, and a bigger one could never
   have been kept. A project past BP_LIMIT characters is now kept in this
   browser's IndexedDB, which holds hundreds of megabytes, under its
   session's id; the saved session holds a small reference instead
   (`projectRef`), and opening the session reads the files back.

   Fetched when a project grows past the limit, and when a saved session
   refers to one. Nothing here leaves the device: the account's sync carries
   the reference, not the files, and another device that opens the session
   is told where its files are. */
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
  /* Sessions whose files are being read back right now: a save in that moment
     sees an empty project, and must keep the reference, not drop it. */
  const reading = new Set();
  const tr = (s) => (typeof T === 'function' ? T(s) : s);
  const sig = (proj) => { let n = 0, t = 0; for (const k in proj) { n++; const f = proj[k]; t = Math.max(t, (f && f.ts) || 0); } return n + ':' + t + ':' + size(proj); };

  /* The sessions as localStorage should hold them: a big project replaced by
     its reference, written to IndexedDB first if it changed. */
  function _bpOut(list){
    return (list || []).map(s => {
      const st = s && s.kind === 'dev' && s.state;
      if (st && reading.has(s.id) && !Object.keys(st.project || {}).length) return Object.assign({}, s, { state: Object.assign({}, st, { project: {}, projectRef: st.projectRef || { files: 0, at: Date.now() } }) });
      if (!st || !st.project || st.projectRef && !Object.keys(st.project).length) return s;
      const n = Object.keys(st.project).length;
      if (size(st.project) <= BP_LIMIT) return s;
      const g = sig(st.project);
      if (wrote.get(s.id) !== g) {
        wrote.set(s.id, g);
        tx('readwrite', o => o.put({ project: st.project, at: Date.now() }, s.id))
          .catch(() => { wrote.delete(s.id); try { toast(tr('This project is too big to keep on this device - its files stay open in this tab only.'), 'error', 9000); } catch (e) {} });
      }
      return Object.assign({}, s, { state: Object.assign({}, st, { project: {}, projectRef: { files: n, at: Date.now(), web: Object.keys(st.project).some(f => /\.html?$/i.test(f)) } }) });
    });
  }

  /* A session that refers to its files: read them back, if this session is
     still the one open. */
  async function _bpIn(id){
    let rec = null;
    reading.add(id);
    try { rec = await tx('readonly', o => o.get(id)); } catch (e) { rec = null; }
    reading.delete(id);
    prune();
    if (typeof _activeSession === 'undefined' || _activeSession.dev !== id) return false;
    if (!rec || !rec.project) {
      try { _devPushSys(tr('This project’s files are kept on the device that opened them, so they are not here. Open it on that device, or upload the files again.')); _devRenderLog(); } catch (e) {}
      return false;
    }
    _DEV.project = rec.project;
    wrote.set(id, sig(rec.project));
    const sess = (_SESSIONS || []).find(s => s && s.id === id);
    if (sess && sess.state) sess.state.project = rec.project;
    try { if (!_DEV.activePath || !_DEV.project[_DEV.activePath]) _DEV.activePath = _devEntryFile(); _devRenderTree(); _devShowActive(); _devPaintPreview(); } catch (e) {}
    return true;
  }
  /* A project whose session is gone does not stay on the disk. */
  function _bpDrop(id){ wrote.delete(id); return tx('readwrite', o => o.delete(id)).catch(() => {}); }
  /* A project's pictures, fonts and sound, kept for its preview only (queue
     item 5), under "a:" and its session's id; they go when the session does. */
  async function _bpAssetsPut(id, assets){ if (!id || !assets || !Object.keys(assets).length) return false; await tx('readwrite', o => o.put(assets, 'a:' + id)); return true; }
  /* A stored project's files, read for a library card's picture only: nothing
     is opened or changed. */
  async function _bpProjectGet(id){ try { const r = await tx('readonly', o => o.get(id)); return (r && r.project) || null; } catch (e) { return null; } }
  async function _bpAssetsGet(id){ try { return (await tx('readonly', o => o.get('a:' + id))) || null; } catch (e) { return null; } }
  async function prune(){
    let keys = [];
    try { keys = await tx('readonly', o => o.getAllKeys()); } catch (e) { return; }
    const live = new Set((typeof _SESSIONS !== 'undefined' ? _SESSIONS : []).map(s => s && s.id));
    for (const k of keys || []) { const sid = String(k).replace(/^a:/, ''); if (!live.has(sid) && !reading.has(sid)) await tx('readwrite', o => o.delete(k)).catch(() => {}); }
  }
  setTimeout(prune, 2000);
  try { Object.assign(window, { _bpOut, _bpIn, _bpDrop, _bpAssetsPut, _bpAssetsGet, _bpProjectGet, BP_LIMIT }); } catch (e) { /* no window: nothing to expose */ }
})();
