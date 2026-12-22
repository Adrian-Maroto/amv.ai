/* YOUR FILES - the library screen. Fetched the first time somebody opens it
   (_libScreenLoad in 05c-file-library.js), the way memory-io.js and the sell
   form are. A classic script, so it shares the page's helpers and state:
   _libAll, _libDb, _libCloudState and the rest stay in the page, because
   keeping a file happens on every send and must not wait for this. */
async function _libCloudRefresh(){
  if(!_libCloudOn()){ _libCloudState = { configured: null, files: null, error: '' }; return _libCloudState; }
  try{
    const d = await AMV_API.libraryList();
    _libCloudState = d && d.configured
      ? { configured: true, searchInside: !!d.searchInside, files: Array.isArray(d.files) ? d.files : [], used: d.used, limit: d.limit, error: '' }
      : { configured: false, files: null, error: '' };
  }catch(e){ _libCloudState = { configured: _libCloudState.configured, files: null, error: T('Your files in your account could not be checked just now.') }; }
  return _libCloudState;
}
/* A file only in the account, fetched and kept here too so it opens offline
   next time. */
async function _libCloudFetch(meta){
  const d = await AMV_API.libraryGet(meta.id);
  const keep = Object.assign({}, meta); delete keep.remote;   /* a copy HERE is not the account's row */
  const f = Object.assign(keep, { id: 'lf' + Date.now() + _rid(5),
    data: meta.kind === 'text' ? d.body : undefined, b64: meta.kind !== 'text' ? d.body : undefined, used: Date.now() });
  try{ const db = await _libDb(); if(db) await _libTx(db, 'readwrite', st => { st.put(f); }); }catch(e){}
  return f;
}

/* FOLDERS. The same rule as the server's (_libFolder in 68-cloud-library.js):
   up to three names of up to forty characters, "Taxes/2026". A file the
   account has is in the account's folder; one only on this device, in its own. */
function _libFolderClean(v){
  const raw = String(v == null ? '' : v).trim();
  if(!raw) return '';
  const parts = raw.split('/').map(x => x.trim()).filter(Boolean);
  if(!parts.length || parts.length > 3) return null;
  if(parts.some(x => x.length > 40 || x === '.' || x === '..' || /[\u0000-\u001f\u007f\\<>]/.test(x))) return null;
  return parts.join('/');
}
/* Moved in the account first: if that fails nothing moves, so a file is never
   in one folder here and another on the phone. */
async function _libMove(f, cloudCopy, folder){
  if(cloudCopy){
    await AMV_API.libraryMove([cloudCopy.id], folder);
    cloudCopy.folder = folder;
  }
  if(!f.remote){
    const db = await _libDb(); if(!db) throw new Error(T('This browser is not letting AMV keep files on this device.'));
    await _libTx(db, 'readwrite', st => { st.put(Object.assign({}, f, { folder })); });
  }
}

/* The library itself. With no `pick`, choosing a file attaches it to the
   message being written; a project passes its own `pick` and `only:'text'`. */
let _libOpts = {};
function _libOpenNow(opts){
  _libOpts = opts || {};
  const r = $('ovr'); if(!r) return;
  r.innerHTML = '<div class="ov" id="lib-bg"><div class="ob shelf-ob lib-ob" role="dialog" aria-modal="true" aria-labelledby="lib-h">'
    + '<button class="oc" data-dact="closeOvr" aria-label="' + escH(T('Close')) + '">×</button>'
    + '<h2 id="lib-h">' + escH(T('Your files')) + '</h2>'
    + '<p class="ob-sub">' + escH(T('Everything you have sent AMV in a chat, kept so you can use it again. Temporary chats add nothing here.')) + '</p>'
    + '<input type="search" id="lib-q" class="lib-q" placeholder="' + escH(T('Search your files')) + '" aria-label="' + escH(T('Search your files')) + '">'
    + '<div class="lib-folders" id="lib-folders" role="group" aria-label="' + escH(T('Folders')) + '"></div>'
    + '<div id="lib-body" aria-live="polite"><p class="shelf-empty">' + escH(T('Loading…')) + '</p></div></div></div>';
  on($('lib-q'), 'input', () => _renderFileLibrary());
  _renderFileLibrary();
}
let _libRenderSeq = 0;
let _libInside = null, _libInsideTimer = 0;
function _libInsideAsk(q, seq){
  clearTimeout(_libInsideTimer);
  _libInsideTimer = setTimeout(async () => {
    let hits = new Map(), failed = '';
    try{
      const d = await AMV_API.librarySearch(q);
      if(d && d.failed) failed = d.status === 402 || d.code === 'plan_required' ? 'plan' : d.status === 429 ? 'busy' : 'down';
      /* Every passage that matched, per file, best first (AMV21-127): the
         shelf showed the first and dropped the rest. */
      for(const r of ((d && d.results) || [])){
        if(!hits.has(r.id)) hits.set(r.id, []);
        const l = hits.get(r.id);
        if(l.length < 5) l.push({ passage: String(r.passage || ''), full: String(r.full || r.passage || ''), at: Math.max(0, +r.at || 0), part: Number.isFinite(+r.part) && r.part !== null ? +r.part : null });
      }
    }
    catch(e){ hits = new Map(); failed = 'down'; }
    if(String(($('lib-q') || {}).value || '').trim().toLowerCase() !== q) return;
    _libInside = { q, hits, failed };
    _renderFileLibrary();
  }, 400);
}
/* WHY A FILE MATCHED, IN ITS OWN WORDS (Build 21 audit AMV21-127). The
   shelf line shows the middle of the best excerpt - the part that matched -
   and "Show passages" opens each matching passage whole, the matched part
   marked, so the reader can check the original rather than trust a snippet. */
function _libGist(h){
  if(!h || !h.passage) return '';
  const t = h.passage;
  if(t.length <= 200) return '\u201C' + t + '\u201D';
  const mid = Math.floor(t.length / 2);
  let a = Math.max(0, mid - 100), b = Math.min(t.length, mid + 100);
  const sa = t.indexOf(' ', a); if(sa !== -1 && sa - a < 30) a = sa + 1;
  const sb = t.lastIndexOf(' ', b); if(sb > b - 30) b = sb;
  return '\u201C\u2026' + t.slice(a, b) + '\u2026\u201D';
}
function _libWhyHTML(f, list){
  if(!list || !list.length) return '';
  const id = 'lib-why-' + String(f.id).replace(/[^A-Za-z0-9_-]/g, '_');
  const one = h => {
    const full = h.full || h.passage, at = Math.min(h.at || 0, full.length), end = Math.min(full.length, at + h.passage.length);
    const exact = full.slice(at, end) === h.passage;
    return '<div class="lib-why-p">'
      + '<div class="pj-note">' + escH(h.part != null ? T('Passage {0}').replace('{0}', h.part + 1) : T('Passage')) + '</div>'
      + '<p class="lib-why-t">' + (exact ? escH(full.slice(0, at)) + '<mark>' + escH(full.slice(at, end)) + '</mark>' + escH(full.slice(end)) : escH(full)) + '</p></div>';
  };
  return '<div class="lib-why-wrap"><button type="button" class="btn mc-mini ghost" data-lib-why="1" aria-expanded="false" aria-controls="' + escH(id) + '">'
    + escH(list.length === 1 ? T('Show the passage') : T('Show {0} passages').replace('{0}', list.length)) + '</button>'
    + '<div class="lib-why" id="' + escH(id) + '" hidden>' + list.map(one).join('') + '</div></div>';
}
async function _renderFileLibrary(){
  const seq = ++_libRenderSeq;
  const [local, cloud] = await Promise.all([_libAll(), _libCloudRefresh()]);
  const body = $('lib-body'); if(!body || seq !== _libRenderSeq) return;
  /* One list: this device's files, then the account's that are not here yet.
     Matched by content signature, so the same file is one row. */
  const cloudBySig = new Map(((cloud && cloud.files) || []).map(f => [f.sig, f]));
  const localSigs = new Set((local || []).map(f => f.sig));
  const remote = ((cloud && cloud.files) || []).filter(f => !localSigs.has(f.sig)).map(f => Object.assign({ remote: true }, f));
  const all = local === null && !remote.length ? null : (local || []).concat(remote);
  const deviceOnly = (local || []).filter(f => !cloudBySig.has(f.sig));
  if(all === null){
    body.innerHTML = '<p class="shelf-empty">' + escH(_libWho() ? T('This browser is not letting AMV keep files on this device (a private window can do that). Uploading from your device still works.') : T('Sign in to keep your files.')) + '</p>';
    return;
  }
  const q = String(($('lib-q') || {}).value || '').trim().toLowerCase();
  const only = _libOpts.only;
  /* Where the account has the file, the account says which folder it is in -
     a move made on another device is the newer answer than this device's. */
  const folderOf = f => { const c = !f.remote && cloudBySig.get(f.sig); return String((c ? c.folder : f.folder) || ''); };
  const kinds = all.filter(f => !only || f.kind === only);
  /* The folders there are, each with how many files, a folder and the ones
     inside it counted together. */
  const counts = new Map();
  for(const f of kinds){ const p = folderOf(f).split('/').filter(Boolean); for(let i = 1; i <= p.length; i++){ const k = p.slice(0, i).join('/'); counts.set(k, (counts.get(k) || 0) + 1); } }
  const folders = [...counts.keys()].sort((a, b) => a.localeCompare(b));
  const cur = _libOpts.folder;
  if(cur && !counts.has(cur)) _libOpts.folder = undefined;
  const inCur = f => _libOpts.folder === undefined ? true : _libOpts.folder === '' ? !folderOf(f) : (folderOf(f) === _libOpts.folder || folderOf(f).startsWith(_libOpts.folder + '/'));
  /* SEARCHED INSIDE, NOT ONLY BY NAME (Nov 8 audit RETR-020): where the
     account's index is on, what was typed is also looked for in what the
     files say, and a file found that way is listed with the passage that
     matched. Asked once the typing pauses; a later search replaces it. */
  const cloudIdOf = f => f.remote ? f.id : ((cloudBySig.get(f.sig) || {}).id || '');
  const _insideRec = (_libInside && _libInside.q === q) ? _libInside : null;
  const inside = _insideRec ? _insideRec.hits : null;
  /* AMV21-126: the inside search did not run, so a name match is all there is - said, with a retry. */
  const insideFailed = !!(_insideRec && _insideRec.failed);
  if(cloud && cloud.searchInside && q.length >= 3 && !inside) _libInsideAsk(q, seq);
  const list = kinds.filter(f => inCur(f) && (!q || String(f.name).toLowerCase().includes(q) || !!(inside && inside.has(cloudIdOf(f)))));
  const fbox = $('lib-folders');
  if(fbox){
    const chip = (val, label, n) => '<button type="button" class="btn mc-mini' + (_libOpts.folder === val ? '' : ' ghost') + '" aria-pressed="' + (_libOpts.folder === val) + '" data-lib-folder="' + escH(val === undefined ? '\u0000all' : val) + '">'
      + escH(label) + (n != null ? ' <span class="pj-note">' + n + '</span>' : '') + '</button>';
    fbox.innerHTML = folders.length ? chip(undefined, T('All files'), kinds.length) + folders.map(k => chip(k, k, counts.get(k))).join('')
      + chip('', T('Not in a folder'), kinds.filter(f => !folderOf(f)).length) : '';
    fbox.querySelectorAll('[data-lib-folder]').forEach(b => on(b, 'click', () => {
      const v = b.getAttribute('data-lib-folder'); _libOpts.folder = v === '\u0000all' ? undefined : v; _renderFileLibrary();
    }));
  }
  const day = ts => { try{ return new Date(ts).toLocaleDateString(_loc(), { month: 'short', day: 'numeric' }); }catch(e){ return ''; } };
  const label = f => [f.format && _FR_LABEL[f.format] ? T(_FR_LABEL[f.format]) : (f.kind === 'img' ? T('Picture') : f.kind === 'pdf' ? 'PDF' : T('Text')),
    f.kind === 'office' ? T('Can be edited') : '',
    folderOf(f) ? '\u{1F4C1} ' + folderOf(f) : '', f.summary || '', f.size ? fmtSize(f.size) : '', T('Used') + ' ' + day(f.used),
    cloud && cloud.configured ? (f.remote ? T('In your account') : cloudBySig.has(f.sig) ? '' : T('This device only')) : '',
    inside && inside.has(cloudIdOf(f)) ? _libGist(inside.get(cloudIdOf(f))[0]) : ''].filter(Boolean).join(' · ');
  body.innerHTML = (list.length
    ? list.map(f => '<div class="shelf-row"><div class="shelf-t"><div class="shelf-name">' + escH(f.name) + '</div>'
        + '<div class="shelf-meta">' + escH(label(f)) + '</div>'
        + _libWhyHTML(f, inside && inside.get(cloudIdOf(f))) + '</div>'
        + '<div class="shelf-acts"><button type="button" class="btn mc-mini" data-lib-use="' + escH(f.id) + '">' + escH(_libOpts.pick ? T('Add') : T('Attach')) + '</button>'
        + '<button type="button" class="btn mc-mini ghost" data-lib-mv="' + escH(f.id) + '" aria-label="' + escH(T('Move') + ' ' + f.name) + '">' + escH(T('Move')) + '</button>'
        + '<button type="button" class="btn mc-mini ghost" data-lib-rm="' + escH(f.id) + '" aria-label="' + escH(T('Delete') + ' ' + f.name) + '">' + escH(T('Delete')) + '</button></div></div>').join('')
    : '<p class="shelf-empty">' + escH(q ? (insideFailed ? T('No file name matches that, and what your files say could not be searched just now.') : T('No file matches that.'))
        : only === 'text' ? T('No documents yet. Files you send in a chat appear here.')
        : T('Nothing yet. Files you send in a chat appear here, ready to use again.')) + '</p>')
    + (all.length && !q ? '<div class="lib-foot"><span class="pj-note">' + all.length + ' ' + escH(all.length === 1 ? T('file') : T('files')) + ' · '
        + escH(cloud && cloud.configured ? T('kept in your account, on every device you sign in on') : T('kept on this device only')) + '</span>'
        + (cloud && cloud.configured && deviceOnly.length
            ? '<button type="button" class="btn mc-mini" id="lib-up">' + escH(T('Keep {0} in your account too').replace('{0}', deviceOnly.length)) + '</button>' : '')
        + '<button type="button" class="btn mc-mini ghost" id="lib-clear">' + escH(T('Delete all')) + '</button></div>' : '')
    + (q && insideFailed ? '<p class="pj-note" role="status">' + escH(_insideRec.failed === 'plan' ? T('Searching inside files is not on your plan, so these are matches by file name only.')
        : _insideRec.failed === 'busy' ? T('Searching inside your files is busy right now, so these are matches by file name only.')
        : T('Searching inside your files is unavailable right now, so these are matches by file name only.'))
        + (_insideRec.failed !== 'plan' ? ' <button type="button" class="btn mc-mini ghost" id="lib-retry-inside">' + escH(T('Try again')) + '</button>' : '') + '</p>' : '')
    + (cloud && cloud.error ? '<p class="pj-note" role="status">' + escH(cloud.error) + '</p>' : '');
  { const rb = $('lib-retry-inside'); if(rb) on(rb, 'click', () => { _libInside = null; _libInsideAsk(q, seq); }); }
  body.querySelectorAll('[data-lib-why]').forEach(b => on(b, 'click', () => {
    const box = $(b.getAttribute('aria-controls')); if(!box) return;
    const open = box.hidden; box.hidden = !open; b.setAttribute('aria-expanded', String(open));
  }));
  body.querySelectorAll('[data-lib-use]').forEach(b => on(b, 'click', async () => {
    let f = all.find(x => x.id === b.dataset.libUse); if(!f) return;
    if(f.remote){
      b.disabled = true;
      try{ f = await _libCloudFetch(f); }
      catch(e){ b.disabled = false; toast(String((e && e.message) || T('That file could not be opened.')), 'error', 6000); return; }
    }
    if(_libOpts.pick){ _libOpts.pick(f); return; }
    let att;
    try{ att = await _libOpenAtt(f); }catch(e){ att = null; }
    if(!att || att.kind === 'refused'){ toast((att && att.reason) || T('That file could not be opened.'), 'error', 8000); return; }
    S.att = att;
    closeOvr();
    try{ if(S.tab !== 'chat') setTab('chat'); }catch(e){}
    showAttChip();
    try{ const ta = $('mta'); if(ta) ta.focus(); }catch(e){}
  }));
  /* Move: the row's actions become a folder box - the folders there are, or
     a new one - and Save. Empty means out of every folder. */
  body.querySelectorAll('[data-lib-mv]').forEach(b => on(b, 'click', () => {
    const f = all.find(x => x.id === b.dataset.libMv); if(!f) return;
    const acts = b.parentNode, listId = 'lib-fl-' + f.id;
    acts.innerHTML = '<label class="sr-only" for="lib-mv-in">' + escH(T('Folder for {0}').replace('{0}', f.name)) + '</label>'
      + '<input id="lib-mv-in" class="inp lib-mv-in" list="' + escH(listId) + '" maxlength="124" value="' + escH(folderOf(f)) + '" placeholder="' + escH(T('Folder, like Taxes/2026')) + '">'
      + '<datalist id="' + escH(listId) + '">' + folders.map(k => '<option value="' + escH(k) + '">').join('') + '</datalist>'
      + '<button type="button" class="btn mc-mini" id="lib-mv-go">' + escH(T('Save')) + '</button>'
      + '<button type="button" class="btn mc-mini ghost" id="lib-mv-no">' + escH(T('Cancel')) + '</button>';
    const inp = $('lib-mv-in'); try{ inp.focus(); inp.select(); }catch(e){}
    const save = async () => {
      const folder = _libFolderClean(inp.value);
      if(folder === null){ toast(T('A folder is up to three names, like Taxes/2026, each up to 40 characters.'), 'error', 6000); return; }
      const go = $('lib-mv-go'); if(go) go.disabled = true;
      try{ await _libMove(f, f.remote ? f : cloudBySig.get(f.sig), folder); }
      catch(e){ toast(String((e && e.message) || T('That file could not be moved.')), 'error', 6000); if(go) go.disabled = false; return; }
      toast(folder ? T('Moved to {0}.').replace('{0}', folder) : T('Taken out of its folder.'), 'success', 3000);
      _renderFileLibrary();
    };
    on($('lib-mv-go'), 'click', save);
    on($('lib-mv-no'), 'click', () => _renderFileLibrary());
    on(inp, 'keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); save(); } else if(e.key === 'Escape'){ e.stopPropagation(); _renderFileLibrary(); } });
  }));
  body.querySelectorAll('[data-lib-rm]').forEach(b => on(b, 'click', async () => {
    const f = all.find(x => x.id === b.dataset.libRm); if(!f) return;
    /* Deleted everywhere it is: this device and the account. */
    const inCloud = f.remote ? f : cloudBySig.get(f.sig);
    let okAll = true;
    if(!f.remote && !await _libRemove(f.id)) okAll = false;
    if(inCloud){ try{ await AMV_API.libraryDelete([inCloud.id]); }catch(e){ okAll = false; } }
    if(!okAll) toast(T('That file could not be deleted. Try again.'), 'error', 6000);
    _renderFileLibrary();
  }));
  on($('lib-up'), 'click', async () => {
    const btn = $('lib-up'); if(btn) btn.disabled = true;
    let kept = 0, failed = 0, stop = '';
    for(const f of deviceOnly){
      try{ await _libCloudPut(f); kept++; }
      catch(e){ failed++; if(e && (e.status === 409 || e.status === 413 || e.status === 429)){ stop = e.message; break; } }
    }
    toast(stop || (failed ? T('{0} kept in your account, {1} could not be. They are still on this device.').replace('{0}', kept).replace('{1}', failed)
                          : T('{0} kept in your account.').replace('{0}', kept)), failed || stop ? 'error' : 'success', 6000);
    _renderFileLibrary();
  });
  /* The question replaces the library on screen, so the library comes back
     whichever way it is answered. */
  on($('lib-clear'), 'click', async () => {
    const opts = _libOpts;
    const everywhere = !!(cloud && cloud.configured);
    const yes = await _askDestructive(T('Delete every file?'),
      everywhere ? T('This removes all of your files from this device and from your account. Chats that already used them keep what was said.')
                 : T('This removes all of your files from this device. Chats that already used them keep what was said.'), T('Delete all'));
    if(yes){
      let okAll = await _libRemove((local || []).map(f => f.id));
      const ids = ((cloud && cloud.files) || []).map(f => f.id);
      if(everywhere && ids.length){ try{ await AMV_API.libraryDelete(ids); }catch(e){ okAll = false; } }
      if(!okAll) toast(T('Your files could not be deleted. Try again.'), 'error', 6000);
    }
    openFileLibrary(opts);
  });
}
try{ Object.assign(window, { _libOpenNow, _libFolderClean }); }catch(e){}
