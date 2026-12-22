/* Import chats - fetched the first time somebody opens it (_histImportLoad in
   12c-settings-panes.js). A classic script: it uses the page's own helpers
   and lands on window.

   BRING YOUR CHATS FROM ANOTHER ASSISTANT (Nov 30).

   The leading assistants all let people download their data, and every one of
   those downloads holds the chats as a `conversations.json` - inside a zip, or
   on its own. Two shapes are in use: a message tree per chat (each message
   names its parent, and the chat names the message it ended on), and a flat
   list of messages per chat. AMV's own export is read too, so somebody moving
   between accounts gets their chats back.

   Everything happens on this device: the file is read here and only the chats
   brought in are saved, exactly as a chat typed here is saved.

   WHAT FITS IS SAID, NOT ASSUMED. A heavy user's export holds thousands of
   chats and far more than one account keeps (the synced record has a hard
   ceiling, and a push over it fails for EVERYTHING, not just the import). So
   the newest chats are brought in until a budget is reached, each keeping its
   last messages the way every chat here is stored, and the person is told how
   many came in and how many stayed in the file - before anything is saved.
   Importing the same file twice brings nothing in twice. */
const HI_FILE_MAX = 256 * 1024 * 1024;     // bytes read from one file
const HI_BUDGET = 3 * 1024 * 1024;         // what all chats together may take once saved
const HI_ADD_MAX = 2 * 1024 * 1024;        // what one import may add
const HI_KEEP_MSGS = 40;                   // the last messages of a chat, as every chat is stored
const HI_MSG_MAX = 20000;                  // characters of one message
const HI_TITLE_MAX = 80;

class _HiStop extends Error { constructor(code){ super(code); this.code = code; } }

/* Private-use characters are where exports put citation markers that only
   their own app can draw (a start mark, the marker's name, an end mark); left
   in, they show as boxes and stray words. */
const _hiClean = (s) => String(s == null ? '' : s).replace(/\uE200[^\uE200\uE201]{0,200}\uE201/g, '').replace(/[\uE000-\uF8FF]/g, '').replace(/\r\n?/g, '\n').trim();
const _hiTime = (v) => {
  if(v == null || v === '') return 0;
  if(typeof v === 'number') return v < 1e12 ? Math.round(v * 1000) : Math.round(v);
  const t = Date.parse(v); return isFinite(t) ? t : 0;
};

/* A chat stored as a tree: follow the parents back from where it ended, so
   only the branch the person was looking at comes in - not every regenerated
   answer and abandoned edit beside it. */
function _hiFromTree(c){
  const map = c.mapping || {};
  let id = c.current_node, guard = 0;
  if(!id || !map[id]){
    /* No end named: the newest leaf. */
    let best = null;
    for(const k of Object.keys(map)){ const n = map[k]; if(n && (!n.children || !n.children.length)){ const t = _hiTime(n.message && n.message.create_time); if(!best || t >= best.t) best = { k, t }; } }
    id = best ? best.k : null;
  }
  const chain = [];
  while(id && map[id] && guard++ < 100000){ chain.push(map[id]); id = map[id].parent; }
  chain.reverse();
  const msgs = [];
  for(const n of chain){
    const m = n && n.message; if(!m || !m.author) continue;
    const role = m.author.role;
    if(role !== 'user' && role !== 'assistant') continue;
    const md = m.metadata || {};
    if(md.is_visually_hidden_from_conversation || md.is_user_system_message) continue;
    const ct = m.content || {};
    if(role === 'assistant' && ct.content_type && ct.content_type !== 'text' && ct.content_type !== 'multimodal_text') continue;  // tool calls and their workings
    const parts = Array.isArray(ct.parts) ? ct.parts : (typeof ct.text === 'string' ? [ct.text] : []);
    let text = parts.map(p => typeof p === 'string' ? p : '').join('\n');
    const pics = parts.filter(p => p && typeof p === 'object').length;
    text = _hiClean(text);
    if(pics && role === 'user') text = (text ? text + '\n\n' : '') + T('[An image was attached here; images are not part of the export.]');
    if(text) msgs.push({ r: role === 'user' ? 'u' : 'a', c: text, ts: _hiTime(m.create_time) });
  }
  return { sid: String(c.conversation_id || c.id || ''), title: c.title, created: _hiTime(c.create_time), updated: _hiTime(c.update_time), msgs };
}

/* A chat stored as a list of messages, each saying who sent it. */
function _hiFromList(c){
  const msgs = [];
  for(const m of (c.chat_messages || [])){
    if(!m) continue;
    const who = m.sender || m.role;
    if(who !== 'human' && who !== 'user' && who !== 'assistant') continue;
    let text = typeof m.text === 'string' && m.text.trim() ? m.text
      : (Array.isArray(m.content) ? m.content.filter(p => p && p.type === 'text' && typeof p.text === 'string').map(p => p.text).join('\n') : '');
    text = _hiClean(text);
    const files = (m.files || []).length + (m.attachments || []).length;
    if(files && who !== 'assistant') text = (text ? text + '\n\n' : '') + T('[A file was attached here; files are not part of the export.]');
    if(text) msgs.push({ r: who === 'assistant' ? 'a' : 'u', c: text, ts: _hiTime(m.created_at) });
  }
  return { sid: String(c.uuid || c.id || ''), title: c.name || c.title, created: _hiTime(c.created_at), updated: _hiTime(c.updated_at), msgs };
}

/* AMV's own export: the chats are already in this shape. */
function _hiFromAmv(c){
  const msgs = (c.msgs || []).filter(m => m && (m.r === 'u' || m.r === 'a')).map(m => {
    const text = typeof m.c === 'string' ? m.c : (m.d || '');
    return { r: m.r, c: _hiClean(text), ts: +m.ts || 0 };
  }).filter(m => m.c);
  return { sid: String(c.id || ''), title: c.title, created: +c.created || 0, updated: +c.updated || +c.created || 0, msgs, amv: true };
}

/* One parsed file (or one file from a zip) into chats. */
function _hiParse(data){
  let list = null, kind = '';
  if(data && !Array.isArray(data) && data.export_info && Array.isArray(data.conversations)){ list = data.conversations; kind = 'amv'; }
  else if(Array.isArray(data)) list = data;
  else if(data && Array.isArray(data.conversations)) list = data.conversations;
  if(!list) return { kind: '', chats: [] };
  const chats = [];
  for(const c of list){
    if(!c || typeof c !== 'object') continue;
    let x = null;
    if(kind === 'amv') x = _hiFromAmv(c);
    else if(c.mapping && typeof c.mapping === 'object'){ x = _hiFromTree(c); kind = kind || 'tree'; }
    else if(Array.isArray(c.chat_messages)){ x = _hiFromList(c); kind = kind || 'list'; }
    if(x && x.msgs.length) chats.push(x);
  }
  /* AN ENTRY THAT COULD NOT BE READ IS COUNTED, NOT DROPPED (Build 26 audit
     A213): "Found 40 chats" from a file of 43 said nothing of the three. */
  return { kind, chats, unread: list.length - chats.length };
}

/* A chat as AMV keeps it. The id comes from the export's own, so a second
   import of the same file finds what the first one brought in. */
function _hiConv(x){
  const first = x.msgs.find(m => m.r === 'u');
  let title = _hiClean(x.title).replace(/\s+/g, ' ');
  if(!title && first) title = first.c.replace(/\s+/g, ' ');
  title = (title || T('Imported chat')).slice(0, HI_TITLE_MAX);
  const updated = x.updated || (x.msgs.length ? x.msgs[x.msgs.length - 1].ts : 0) || x.created || 0;
  const sidKey = String(x.sid || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
  const id = x.amv && /^c[A-Za-z0-9]+$/.test(x.sid) ? x.sid : 'ci' + (sidKey || (updated.toString(36) + _rid(6)));
  return {
    id, title, model: 'auto', starred: false, imported: true,
    created: x.created || updated, updated,
    msgs: x.msgs.slice(-HI_KEEP_MSGS).map(m => {
      const c = m.c.length > HI_MSG_MAX ? m.c.slice(0, HI_MSG_MAX) + '\n\n' + T('[The rest of this message was too long to bring in.]') : m.c;
      return m.ts ? { r: m.r, c, d: c, ts: m.ts } : { r: m.r, c, d: c };
    }),
  };
}

/* What fits, newest first. `room` is what may still be added. */
function _hiPlan(chats, haveIds, room){
  const fresh = [], seen = new Set();
  let dup = 0;
  for(const x of chats){
    const conv = _hiConv(x);
    if(haveIds.has(conv.id) || seen.has(conv.id)){ dup++; continue; }
    seen.add(conv.id); fresh.push(conv);
  }
  fresh.sort((a, b) => (b.updated || 0) - (a.updated || 0));
  const take = []; let used = 0, left = 0;
  for(const c of fresh){
    const n = JSON.stringify(c).length;
    if(used + n > room){ left++; continue; }
    used += n; take.push(c);
  }
  return { take, dup, left, used, found: chats.length };
}

/* How much the saved chats take now, measured the way they are saved. */
function _hiRoom(){
  let now = 0;
  try{ now = JSON.stringify(typeof _convsForStore === 'function' ? _convsForStore(S.convs || []) : (S.convs || [])).length; }catch(e){ now = HI_BUDGET; }
  return Math.max(0, Math.min(HI_ADD_MAX, HI_BUDGET - now));
}

/* ── Reading the file ───────────────────────────────────────────────── */
/* A zip is read by slices: its directory from the end, then only the chat
   files - an export that also holds gigabytes of pictures is never loaded
   whole. */
const HI_ZIP_MAX = 8 * 1024 * 1024 * 1024;   // an export with every picture in it
async function _hiSlice(file, from, len){ return new DataView(await file.slice(from, from + len).arrayBuffer()); }
async function _hiZipEntries(file){
  const n = file.size, tailLen = Math.min(n, 22 + 65535);
  const tail = await _hiSlice(file, n - tailLen, tailLen);
  let eocd = -1;
  for(let i = tailLen - 22; i >= 0; i--){ if(tail.getUint32(i, true) === 0x06054b50){ eocd = i; break; } }
  if(eocd < 0) throw new _HiStop('damaged');
  const count = tail.getUint16(eocd + 10, true), cdLen = tail.getUint32(eocd + 12, true), cdOff = tail.getUint32(eocd + 16, true);
  if(count === 0xFFFF || cdOff === 0xFFFFFFFF || cdLen === 0xFFFFFFFF) throw new _HiStop('too_big');   // a zip64 archive
  if(cdOff + cdLen > n) throw new _HiStop('damaged');
  const cd = await _hiSlice(file, cdOff, cdLen), dec = new TextDecoder(), out = [];
  let p = 0;
  for(let k = 0; k < count; k++){
    if(p + 46 > cdLen || cd.getUint32(p, true) !== 0x02014b50) throw new _HiStop('damaged');
    const nl = cd.getUint16(p + 28, true), el = cd.getUint16(p + 30, true), cl = cd.getUint16(p + 32, true);
    if(p + 46 + nl > cdLen) throw new _HiStop('damaged');
    const name = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nl));
    out.push({ name, flags: cd.getUint16(p + 8, true), method: cd.getUint16(p + 10, true), csize: cd.getUint32(p + 20, true), off: cd.getUint32(p + 42, true) });
    p += 46 + nl + el + cl;
  }
  return out;
}
async function _hiInflate(file, e){
  if(e.flags & 1) throw new _HiStop('locked');
  if(e.csize > HI_FILE_MAX) throw new _HiStop('too_big');
  const lh = await _hiSlice(file, e.off, 30);
  if(lh.byteLength < 30 || lh.getUint32(0, true) !== 0x04034b50) throw new _HiStop('damaged');
  const start = e.off + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
  if(start + e.csize > file.size) throw new _HiStop('damaged');
  const raw = file.slice(start, start + e.csize);
  if(e.method === 0) return await raw.text();
  if(e.method !== 8) throw new _HiStop('damaged');
  if(typeof DecompressionStream === 'undefined') throw new _HiStop('old_browser');
  const rd = raw.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const chunks = []; let total = 0;
  try{
    for(;;){
      const { done, value } = await rd.read();
      if(done) break;
      total += value.length;
      if(total > HI_FILE_MAX) throw new _HiStop('too_big');
      chunks.push(value);
    }
  }catch(err){ try{ rd.cancel(); }catch(_){} throw err instanceof _HiStop ? err : new _HiStop('damaged'); }
  return await new Blob(chunks).text();
}
/* The chats in a file: a zip is searched for conversations.json, and for
   the numbered conversation files a large export is split into. */
async function _hiReadFile(file){
  if(!file) throw new _HiStop('none');
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  const zip = head[0] === 0x50 && head[1] === 0x4B;
  if(file.size > (zip ? HI_ZIP_MAX : HI_FILE_MAX)) throw new _HiStop('too_big');
  const texts = [];
  if(zip){
    const hits = (await _hiZipEntries(file)).filter(e => /(^|\/)conversations[^\/]*\.json$/i.test(e.name)).sort((a, b) => a.name.localeCompare(b.name));
    if(!hits.length) throw new _HiStop('no_chats');
    for(const e of hits) texts.push(await _hiInflate(file, e));
  } else texts.push(await file.text());
  const chats = []; let kind = '', unread = 0;
  for(const t of texts){
    let data;
    try{ data = JSON.parse(t); }catch(e){ throw new _HiStop('not_json'); }
    const p = _hiParse(data);
    if(p.kind) kind = kind || p.kind;
    chats.push(...p.chats); unread += p.unread || 0;
  }
  if(!chats.length) throw new _HiStop('no_chats');
  return { kind, chats, unread };
}
function _hiSay(code){
  return ({
    too_big: T('That export is larger than AMV can read at once. Unzip it and choose conversations.json on its own.'),
    not_json: T('That file could not be read as an export. Choose conversations.json, or the .zip it came in.'),
    no_chats: T('No chats were found in that file. Choose conversations.json from your data export, or the .zip it came in.'),
    damaged: T('That file is damaged or incomplete. Download the export again and try once more.'),
    locked: T('That file is password-protected. Unzip it on your device and choose conversations.json.'),
    old_browser: T('This browser cannot open .zip files. Unzip it on your device and choose conversations.json.'),
    none: T('Choose a file first.'),
  })[code] || T('That file could not be read. Please try again.');
}

/* ── The screen ─────────────────────────────────────────────────────── */
function _histImportOpen(){
  const r = $('ovr'); if(!r) return;
  r.innerHTML =
    '<div class="ov" id="hi-bg"><div class="ob" role="dialog" aria-modal="true" aria-labelledby="hi-h">'
    + '<button class="oc" data-dact="closeOvr" aria-label="' + escH(T('Close')) + '">×</button>'
    + '<h2 id="hi-h">' + escH(T('Bring your chats from another assistant')) + '</h2>'
    + '<p class="ob-sub">' + escH(T('Download your data from the assistant you used before (it is under its settings, usually Data controls or Privacy). Then choose the .zip it sends you, or the conversations.json inside it. The file is read on this device.')) + '</p>'
    + '<div class="af" id="hi-step1">'
    + '<input type="file" id="hi-file" class="hi-file" accept=".json,.zip,application/json,application/zip">'
    + '<label class="btn bp hi-pick" for="hi-file">' + escH(T('Choose the export')) + '</label>'
    + '<p class="hi-status" id="hi-status" role="status" aria-live="polite"></p>'
    + '<p class="ai-err" id="hi-err" role="alert" hidden></p>'
    + '</div><div class="af" id="hi-step2" hidden></div>'
    + '</div></div>';
  onBackdrop($('hi-bg'), closeOvr);
  const status = (m) => { const e = $('hi-status'); if(e) e.textContent = m || ''; };
  const err = (m) => { const e = $('hi-err'); if(e){ e.textContent = m || ''; e.hidden = !m; } };
  on($('hi-file'), 'change', async (ev) => {
    const f = ev.target.files && ev.target.files[0];
    err(''); if(!f) return;
    status(T('Reading {0}…').replace('{0}', f.name));
    try{
      const got = await _hiReadFile(f);
      const have = new Set((typeof _convsForStore === 'function' ? _convsForStore(S.convs || []) : (S.convs || [])).map(c => c && c.id));
      status('');
      _hiReview(Object.assign(_hiPlan(got.chats, have, _hiRoom()), { unread: +got.unread || 0 }));
    }catch(e){
      status('');
      err(_hiSay(e && e.code));
      try{ ev.target.value = ''; }catch(_){}
    }
  });
}

function _hiReview(plan){
  const s1 = $('hi-step1'), s2 = $('hi-step2'); if(!s1 || !s2) return;
  s1.hidden = true; s2.hidden = false;
  const n = plan.take.length;
  const lines = [];
  lines.push(T('Found {0} chats.').replace('{0}', plan.found.toLocaleString(_loc())));
  if(plan.dup) lines.push(T('{0} are already here and are left as they are.').replace('{0}', plan.dup.toLocaleString(_loc())));
  if(plan.unread) lines.push(T('{0} could not be read - empty, or in a shape AMV does not know - and are not brought in.').replace('{0}', plan.unread.toLocaleString(_loc())));
  if(plan.left) lines.push(T('{0} older chats do not fit in what your account keeps and stay in your file.').replace('{0}', plan.left.toLocaleString(_loc())));
  if(n) lines.push(T('Long chats keep their last {0} messages.').replace('{0}', HI_KEEP_MSGS));
  const span = n ? [plan.take[n - 1].updated, plan.take[0].updated] : null;
  s2.innerHTML =
    '<p class="hi-big">' + escH(n ? T('{0} chats ready to bring in').replace('{0}', n.toLocaleString(_loc())) : T('Nothing new to bring in')) + '</p>'
    + (span ? '<p class="ob-sub">' + escH(T('From {0} to {1}.').replace('{0}', _hiDate(span[0])).replace('{1}', _hiDate(span[1]))) + '</p>' : '')
    + '<ul class="hi-notes" id="hi-notes"></ul>'
    + (n ? '<ul class="hi-list" id="hi-list" aria-label="' + escH(T('The newest chats')) + '"></ul>' : '')
    + (n ? '<button class="btn bp" id="hi-go" type="button">' + escH(T('Bring in {0} chats').replace('{0}', n.toLocaleString(_loc()))) + '</button>' : '')
    + '<button class="btn bs" id="hi-back" type="button">' + escH(n ? T('Back') : T('Close')) + '</button>';
  /* Titles and notes are somebody's text: set as text, never as markup. */
  const notes = $('hi-notes');
  lines.forEach(l => { const li = document.createElement('li'); li.textContent = l; notes.appendChild(li); });
  const ul = $('hi-list');
  if(ul) plan.take.slice(0, 5).forEach(c => { const li = document.createElement('li'); li.textContent = c.title; ul.appendChild(li); });
  on($('hi-back'), 'click', () => { if(!n){ closeOvr(); return; } s2.hidden = true; s1.hidden = false; try{ $('hi-file').value = ''; }catch(_){} });
  if(n) on($('hi-go'), 'click', () => {
    const have = new Set((S.convs || []).map(c => c && c.id));
    const add = plan.take.filter(c => !have.has(c.id));
    S.convs = (S.convs || []).concat(add);
    try{ _autoSave(); }catch(e){ _logErr('historyImport.save', e); }
    try{ if(typeof AMVSync !== 'undefined' && AMVSync.enabled && AMVSync.enabled() && AMVSync.push) AMVSync.push(); }catch(e){ _logErr('historyImport.sync', e); }
    try{ renderHist(); }catch(e){}
    closeOvr();
    toast(T('{0} chats brought in. They are in Recents, newest first.').replace('{0}', add.length.toLocaleString(_loc())), 'success', 6000);
  });
  try{ ($('hi-go') || $('hi-back')).focus(); }catch(e){}
}
const _hiDate = (t) => _dateIn(t);

try{ Object.assign(window, { _histImportOpen, _hiParse, _hiPlan, _hiConv, _hiReadFile, _hiRoom }); }catch(e){}
