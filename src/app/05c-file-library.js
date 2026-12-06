/* ── YOUR FILES ─────────────────────────────────────────────────────────────

   Everything a person has sent AMV in a chat, kept on this device so it can be
   attached again without finding it on disk a second time - to a new chat, or
   to a project.

   It lives in IndexedDB, not localStorage, and that is the decision that
   matters. localStorage is a few megabytes shared with every chat this account
   has; a library of pictures and PDFs kept there would fill it, and the first
   thing to fail would be saving conversations. IndexedDB has its own, far
   larger allowance. One database per account, so erasing an account's data is
   one deleteDatabase, and nothing of one person's is listed for the next.

   What is kept is what AMV already read - the extracted text of a document,
   the bytes of a picture or PDF - so attaching from here sends exactly what was
   sent the first time. Temporary chats add nothing. Bounded by count and size;
   the least recently used go first. */
const LIB_MAX_FILES = 200;
const LIB_MAX_CHARS = 150 * 1024 * 1024;     /* stored characters across all files */

function _libWho(){ try{ return (S.user && S.user.email) ? String(S.user.email).toLowerCase() : ''; }catch(e){ return ''; } }
function _libDbName(who){ return 'amv_files:' + who; }

/* Opens this account's library, or answers null: no account, or a browser
   that will not give AMV a database (some private windows). */
let _libDbP = null, _libDbWho = '';
function _libDb(){
  const who = _libWho();
  if(!who || typeof indexedDB === 'undefined') return Promise.resolve(null);
  if(_libDbP && _libDbWho === who) return _libDbP;
  _libForget();
  _libDbWho = who;
  _libDbP = new Promise(res => {
    let req;
    try{ req = indexedDB.open(_libDbName(who), 1); }catch(e){ res(null); return; }
    req.onupgradeneeded = () => { try{ req.result.createObjectStore('files', { keyPath: 'id' }); }catch(e){} };
    /* Let go whenever anything - an erase, another tab - needs the database
       gone; holding on would leave that delete waiting forever. */
    req.onsuccess = () => { const db = req.result; db.onversionchange = () => { try{ db.close(); }catch(e){} if(_libDbWho === who) _libForget(); }; res(db); };
    req.onerror = () => res(null);
    req.onblocked = () => res(null);
  }).then(db => { if(!db) _libDbP = null; return db; });
  return _libDbP;
}
function _libTx(db, mode, fn){
  return new Promise((res, rej) => {
    let out;
    const tx = db.transaction('files', mode);
    tx.oncomplete = () => res(out);
    tx.onerror = () => rej(tx.error || new Error('library write failed'));
    tx.onabort = () => rej(tx.error || new Error('library write aborted'));
    out = fn(tx.objectStore('files'));
  });
}
async function _libAll(){
  const db = await _libDb(); if(!db) return null;
  return new Promise(res => {
    try{
      const r = db.transaction('files', 'readonly').objectStore('files').getAll();
      r.onsuccess = () => res((r.result || []).sort((a, b) => (b.used || 0) - (a.used || 0)));
      r.onerror = () => res(null);
    }catch(e){ res(null); }
  });
}
function _libBody(a){ return String(a.kind === 'text' ? (a.data || '') : (a.b64 || '')); }
/* Same file sent twice is one entry: name, kind and content, not the moment.

   EVERY CHARACTER COUNTS (Build 21 audit AMV21-67). The signature sampled one
   character in every few thousand, so a corrected version of the same length
   - one figure changed in the middle - had the same signature, the old bytes
   were kept, and Chat answered from the obsolete version. It now covers the
   whole content, and reuse below also requires the stored content to be
   exactly the same, so even a hash collision cannot hand back the wrong file. */
function _libSig(a){
  const b = _libBody(a);
  let h = 2166136261, h2 = 5381;
  for(let i = 0; i < b.length; i++){ const c = b.charCodeAt(i); h ^= c; h = Math.imul(h, 16777619) >>> 0; h2 = (Math.imul(h2, 33) + c) >>> 0; }
  return [a.kind, a.name, b.length, h.toString(36) + h2.toString(36)].join('|');
}

/* ONE READING OF WHAT AN ATTACHMENT HOLDS (Build 21 audit AMV21-68).
   Chat sends several photos as { kind:'imgs', items:[...] }, a combined
   upload as { parts:[...] }, anything else as itself. The shelf read only
   `parts`, so two photos together became one wrapper with no content and
   nothing was kept. Every reader goes through this, in the order chosen. */
function _attFiles(att){
  if(!att || att.kind === 'refused') return [];
  if(Array.isArray(att.parts) && att.parts.length) return att.parts.filter(Boolean);
  if(att.kind === 'imgs' && Array.isArray(att.items)) return att.items.filter(Boolean).map(p => Object.assign({ kind:'img' }, p));
  return [att];
}
/* Keep what was just sent. A combined attachment keeps each file separately,
   because that is how somebody will look for it again. */
async function _libKeep(att, opts){
  if(!att || att.kind === 'refused') return false;
  try{ if(typeof _isTempChat === 'function' && _isTempChat()) return false; }catch(e){}
  const parts = _attFiles(att);
  const db = await _libDb(); if(!db) return false;
  const all = await _libAll() || [];
  const now = Date.now();
  const put = [];
  /* The same file is the same name, kind and EXACT content. An entry saved
     under the old sampled signature is found the same way and given the
     whole-content one. */
  const same = (f, a, body) => f && f.kind === a.kind && f.name === String(a.name).slice(0, 240) && _libBody(f) === body;
  const bySig = new Set(all.map(f => f.sig));
  for(const a of parts){
    if(!a || !a.name || !_libBody(a)) continue;
    const body = _libBody(a), sig = _libSig(a);
    const old = all.find(f => (f.chars === body.length || _libBody(f).length === body.length) && same(f, a, body)) || null;
    if(old && old.sig !== sig) old.sig = sig;
    put.push(old ? Object.assign({}, old, { used: now })
      : { id: 'lf' + now + _rid(5), sig, kind: a.kind, name: String(a.name).slice(0, 240),
          size: a.size || 0, format: a.format || '', summary: a.summary || '', mime: a.mime || '',
          data: a.kind === 'text' ? a.data : undefined, b64: a.kind !== 'text' ? a.b64 : undefined,
          chars: _libBody(a).length, added: now, used: now });
  }
  if(!put.length) return false;
  /* The new ones go to the account as well, in the background - the chat
     never waits on it. A failure leaves the file on this device, which is
     what the library then says. */
  if(!(opts && opts.cloud === false)) put.filter(p => !bySig.has(p.sig)).forEach(p => { _libCloudPut(p).catch(() => {}); });
  /* Over the bounds, the files used longest ago leave first. */
  const ids = new Set(put.map(p => p.id));
  const keep = put.concat(all.filter(f => !ids.has(f.id)));
  const drop = [];
  let chars = 0;
  keep.forEach((f, i) => { chars += f.chars || 0; if(i >= LIB_MAX_FILES || (chars > LIB_MAX_CHARS && i > 0)) drop.push(f.id); });
  try{
    await _libTx(db, 'readwrite', st => { put.forEach(p => st.put(p)); drop.forEach(id => st.delete(id)); });
    return true;
  }catch(e){ console.warn('[AMV] file library: could not keep the file', e); return false; }
}
async function _libRemove(ids){
  const db = await _libDb(); if(!db) return false;
  try{ await _libTx(db, 'readwrite', st => { [].concat(ids).forEach(id => st.delete(id)); }); return true; }
  catch(e){ console.warn('[AMV] file library: delete failed', e); return false; }
}
/* For erasing a device: the whole database goes, not its rows. */
function _libErase(who){
  who = String(who || '').toLowerCase(); if(!who || typeof indexedDB === 'undefined') return;
  if(_libDbWho === who) _libForget();
  try{ indexedDB.deleteDatabase(_libDbName(who)); }catch(e){}
}
/* The browser sign-ins of one account, erased from this device. Named the way
   web-live.js names them, so this works whether or not that file was loaded. */
async function _webJarErase(who){
  if(!who || typeof indexedDB === 'undefined' || !(window.crypto && crypto.subtle)) return;
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('amv-webjar:' + who));
  const acct = [...new Uint8Array(h)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
  const req = indexedDB.open('amv-webjar', 1);
  req.onupgradeneeded = () => req.result.createObjectStore('kv');
  req.onsuccess = () => {
    const db = req.result;
    try{
      const st = db.transaction('kv', 'readwrite').objectStore('kv');
      st.delete('key:' + acct); st.delete('sites:' + acct);
      const cur = st.openCursor();
      cur.onsuccess = () => { const c = cur.result; if(!c) return; if(String(c.key).indexOf('jar:' + acct + ':') === 0) c.delete(); c.continue(); };
      st.transaction.oncomplete = () => db.close();
    }catch(e){ db.close(); }
  };
}
/* Signing out closes the door; the files stay in that account's database. */
function _libForget(){
  const p = _libDbP; _libDbP = null; _libDbWho = '';
  if(p) p.then(db => { try{ db && db.close(); }catch(e){} });
}

/* ── THE SAME FILES IN THE ACCOUNT ─────────────────────────────────────────
   Kept on the server when the deployment has file storage switched on, so
   another device signed in to the same account sees them. Each answer is
   believed only as far as it goes: `configured:false` means this AMV keeps
   files per device, and a failed request means "could not check", never
   "you have none". */
let _libCloudState = { configured: null, files: null, error: '' };
function _libCloudOn(){ try{ return !!(window.AMV_API && AMV_API.live && AMV_API.token && _libWho()); }catch(e){ return false; } }
async function _libCloudPut(f){
  if(!_libCloudOn() || _libCloudState.configured === false) return null;
  const body = _libBody(f); if(!body) return null;
  return await AMV_API.libraryPut({ sig: f.sig, kind: f.kind, name: f.name, size: f.size || 0, format: f.format || '',
    summary: f.summary || '', mime: f.mime || '', folder: f.folder || '', body });
}
/* A library entry back into the shape the chat sends. */
function _libAsAtt(f){
  return f.kind === 'text'
    ? { kind: 'text', name: f.name, size: f.size, data: f.data, format: f.format || undefined, summary: f.summary || undefined }
    : { kind: f.kind, name: f.name, size: f.size, b64: f.b64, mime: f.mime };
}

/* An 'office' entry is the Word, Excel or PowerPoint file itself, saved from
   an edited file's card. It is read again exactly as if it had been attached
   from the device, so the chat gets its text and this tab holds the file for
   the next edit. Anything else is already in the shape the chat sends. */
async function _libOpenAtt(f){
  if(f.kind !== 'office') return _libAsAtt(f);
  const bin = atob(String(f.b64 || ''));
  const bytes = new Uint8Array(bin.length);
  for(let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return amvReadFile(new File([bytes], f.name, { type: f.mime || '' }));
}

/* ── The paperclip: upload, or pick from what is already here ──────────── */
function _attachMenu(anchor){
  document.querySelectorAll('.ctxm').forEach(x => x.remove());
  const menu = document.createElement('div');
  menu.className = 'ctxm'; menu.setAttribute('role', 'menu');
  /* Two things, and only two (owner, Nov 24): bring something in from this
     device, or switch on Research. Files kept from earlier chats are still
     one tap away inside a project (Add from your files). */
  menu.innerHTML = '<button type="button" class="ctxi" role="menuitem" data-att="upload">' + escH(T('Upload from this device')) + '</button>'
    /* The "+" in the chat box is also where Research is switched on (A377). */
    + (anchor && anchor.id === 'att-btn' && $('research-btn') ? '<button type="button" class="ctxi" role="menuitem" data-att="research">' + escH(T('Research')) + '</button>' : '');
  document.body.appendChild(menu);
  const r = anchor.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(r.left, window.innerWidth - 240)) + 'px';
  const above = r.top - menu.offsetHeight - 6;
  menu.style.top = (above > 8 ? above : Math.min(r.bottom + 4, window.innerHeight - menu.offsetHeight - 8)) + 'px';
  let keysOff = null;
  const close = () => { menu.remove(); document.removeEventListener('click', away); if(keysOff) keysOff(); };
  const away = e => { if(!menu.contains(e.target)) close(); };
  menu.querySelector('[data-att="upload"]').addEventListener('click', () => { close(); const fi = $('fi'); if(fi) fi.click(); });
  const rs = menu.querySelector('[data-att="research"]');
  if(rs) rs.addEventListener('click', (e) => { e.stopPropagation(); close(); if(typeof _toggleResearch === 'function') _toggleResearch(); });
  setTimeout(() => document.addEventListener('click', away), 30);
  /* Focus inside, arrows between the two, Escape back to the button - and
     not on to the message box (_menuKeys, 05-ui-blocks.js). */
  keysOff = _menuKeys(menu, anchor, '.ctxi', close);
}

/* The library screen lives in library.js, fetched the first time it is
   opened - most visits never open it, and the page ships to every one. */
let _libScreenP = null;
function _libScreenLoad(){
  if(typeof window._libOpenNow === 'function') return Promise.resolve(true);
  if(!_libScreenP) _libScreenP = new Promise(res => {
    const sc = document.createElement('script');
    sc.src = 'library.js';
    sc.onload = () => res(typeof window._libOpenNow === 'function');
    sc.onerror = () => { _libScreenP = null; sc.remove(); res(false); };
    document.head.appendChild(sc);
  }).then(ok => { if(!ok) toast(T('That could not be loaded. Check your connection and try again.'), 'error', 6000); return ok; });
  return _libScreenP;
}
function openFileLibrary(opts){ _libScreenLoad().then(ok => { if(ok) window._libOpenNow(opts); }); }
try{ Object.assign(window, { openFileLibrary }); }catch(e){}
