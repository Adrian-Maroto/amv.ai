/* A LARGE PROJECT IS NEVER LOST (found Dec 21).

   A Coding project past a megabyte is kept in the browser's own database under
   its session's id, and the saved session holds a pointer to it. Everything
   that touched that pair lost the files somewhere, and none of it was tested:

     · a browser is shared. Two seconds after the store's file loaded, whatever
       the SIGNED-IN person's list did not name was deleted - so the next person
       to open Coding wiped everybody else's large projects;
     · a phone does not have the files. Opening the project there, looking, and
       leaving saved it without its pointer, as the newest copy - and the
       computer that did have the files then opened an empty project;
     · "Erase this device" and deleting a project left the files on the disk;
     · the sync sent every file and, when that did not fit, took the contents
       off every OLDER project before it gave up the large one's;
     · handing one over sent the pointer, so the other person got nothing and
       the sender was told it had arrived; the data export left it out;
     · "Open in Coding" from a side panel kept the last project's address, so
       publishing the new one wrote over the old one's site.

   Each is walked here the way it happens. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 1280, height: 800 } });
const { page, errors } = app;
/* Helpers in the page: the store as it is on the disk, and a project of 30 files, 1.5 MB. */
const tools = () => page.evaluate(() => {
  document.getElementById('cookie-consent-banner')?.remove();
  window.wait = (ms) => new Promise(r => setTimeout(r, ms));
  window.until = async (f, n = 100) => { for (let k = 0; k < n && !f(); k++) await wait(50); return !!f(); };
  const store = (mode, fn) => new Promise((res, rej) => { const o = indexedDB.open('amv-projects', 1); o.onupgradeneeded = () => o.result.createObjectStore('p');
    o.onsuccess = () => { const t = o.result.transaction('p', mode), out = fn(t.objectStore('p')); t.oncomplete = () => { o.result.close(); res(out && out.result); }; t.onerror = () => rej(t.error); }; });
  window.keys = async () => (await store('readonly', s => s.getAllKeys())).filter(k => k !== '~seen');
  window.peek = (k) => store('readonly', s => s.get(k));
  window.poke = (k, v) => store('readwrite', s => v === undefined ? s.delete(k) : s.put(v, k));
  window.coding = async () => { await _lazyLoad('workspace.js', () => typeof window._wsNew === 'function'); window._wsNew('script'); await until(() => document.getElementById('dev-files') && typeof window._devNotes === 'function'); };
  window.big = async (said, n = 30) => { await coding(); for (let i = 0; i < n; i++) _devSetFile('src/m' + i + '.js', '// file ' + i + '\n' + 'x'.repeat(50000));
    _DEV.log.push({ role: 'user', text: said }); _sessFlush('dev'); await until(() => window._bpOut); await wait(500); return _activeSession.dev; };
  window.small = async (said) => { await coding(); _devSetFile('index.html', '<h1>' + said + '</h1>'); _DEV.log.push({ role: 'user', text: said }); _sessFlush('dev'); return _activeSession.dev; };
  window.saved = () => JSON.parse(localStorage.getItem(_scopeKey(_sessKey())) || '[]');
  window.note = () => (document.getElementById('dev-cut') || {}).textContent || '';
  window.reopen = async (id) => { _sessResume(id); await until(() => !_DEV.opening); await wait(150); return { files: Object.keys(_DEV.project).length, at: _DEV.filesAt, note: note(), log: _DEV.log.map(m => m.text) }; };
  /* A tab opened again: only what is on the disk. */
  window.fresh = () => { _activeSession.dev = ''; _resetToolState('dev'); _loadSessions(); };
});
const as = async (email) => { await page.evaluate((email) => { S.user = { name: email[0], email, ini: 'T' }; localStorage.setItem('amv_user', JSON.stringify(S.user)); goApp(); _loadSessions(); }, email); await tools(); };
await as('alice@example.com');

section('It is never written into the few megabytes every chat here shares');
let alice;
{
  const r = await page.evaluate(async () => {
    let most = 0; const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (/amv_sessions/.test(k)) most = Math.max(most, String(v).length); return set.apply(this, arguments); };
    const had = !!window._bpOut, id = await big('my large project');
    await _bpAssetsPut(id, { 'logo.png': 'data:image/png;base64,AAAA' });
    Storage.prototype.setItem = set;
    const s = saved().find(x => x.id === id);
    return { had, id, most, files: Object.keys(s.state.project).length, ref: s.state.projectRef, keys: await keys() };
  });
  alice = r.id;
  ok(!r.had, 'the file that keeps large projects had not been fetched yet', r.had);
  ok(r.most > 0 && r.most < 20000, 'even the first save held a pointer, not the files', r.most);
  ok(r.files === 0 && r.ref && r.ref.files === 30, 'the saved session points to 30 files', r.ref);
  ok(r.keys.length === 2 && r.keys.includes(alice) && r.keys.includes('a:' + alice), 'which are in the browser’s database, with its picture', r.keys);
}

section('A shared computer: the next person to use Coding does not touch them');
{
  await page.evaluate(() => signOut()); await page.reload(); await as('bob@example.com');
  const r = await page.evaluate(async () => {
    const id = await small('bob'); window._wsNew('script'); await wait(200); await reopen(id);
    await _lazyLoad('big-project.js', () => !!window._bpOut);
    await wait(2600);   // the sweep runs two seconds after that file loads
    return { bob: id, keys: await keys(), files: Object.keys(_DEV.project).length };
  });
  ok(r.keys.includes(alice) && r.keys.includes('a:' + alice), 'Alice’s project and picture are still on the disk', r.keys);
  ok(r.files === 1, 'and Bob sees only his own', r.files);
  const s = await page.evaluate(async () => {
    /* What no list names goes - a day after it was first seen, not at once. */
    await poke('sess_stray', { project: { a: { content: 'x' } } });
    const sweep = async () => { const id = _activeSession.dev; await _bpIn(id); await wait(400); return (await keys()).includes('sess_stray'); };
    const now = await sweep();
    const seen = await peek('~seen');
    await poke('~seen', { sess_stray: Date.now() - 90000000 });
    /* A list that cannot be read stops it. */
    localStorage.setItem('u:carol@example.com|amv_sessions', '{broken');
    const unread = await sweep();
    localStorage.removeItem('u:carol@example.com|amv_sessions');
    return { now, noted: !!(seen && seen.sess_stray), unread, later: await sweep(), keys: await keys() };
  });
  ok(s.now && s.noted, 'something no session names is noted, not deleted on sight', s);
  ok(s.unread, 'and not deleted while somebody’s list cannot be read', s.unread);
  ok(!s.later && s.keys.includes(alice), 'a day later it goes, and Alice’s does not', s.keys);
  await page.evaluate(() => signOut()); await page.reload(); await as('alice@example.com');
  const back = await page.evaluate((id) => reopen(id), alice);
  ok(back.files === 30 && back.note === '', 'Alice signs back in and it opens, all 30 files', { files: back.files, note: back.note });
}

section('A phone without the files: looking changes nothing for the computer that has them');
{
  const r = await page.evaluate(async (id) => {
    const out = {}, held = await peek(id), before = saved();
    await poke(id); fresh();   // the phone: the same list, nothing on its disk
    out.phone = await reopen(id);
    out.told = _ctxDevHistory ? await _ctxDevHistory() : '';
    _sessFlush('dev'); await wait(100);
    const sent = JSON.parse(JSON.stringify(_syncTrim({ sessions: _syncSessionList() }).sessions));
    out.kept = sent.find(s => s.id === id).state.projectRef; out.newer = sent.find(s => s.id === id).updated > before.find(s => s.id === id).updated;
    /* The computer pulls that newer copy. */
    await poke(id, held); fresh();
    const merged = _mergeById(before, sent); _SESSIONS.length = 0; merged.forEach(s => _SESSIONS.push(s)); _sessStore();
    out.computer = await reopen(id);
    return out;
  }, alice);
  ok(r.phone.files === 0 && /kept on the device that opened them/.test(r.phone.note), 'the phone says where the files are, above the conversation', r.phone.note);
  ok(!r.phone.log.some(t => /kept on the device/.test(t || '')), 'not as a message in it, which the computer would then show', r.phone.log);
  ok(/30 FILES ARE NOT HERE/.test(r.told) && /never describe or invent/.test(r.told), 'the engine is told too, so it does not answer about files it cannot see', r.told.slice(0, 160));
  ok(r.newer && r.kept && r.kept.files === 30, 'what the phone saves is newer and still points to the 30 files', r.kept);
  ok(r.computer.files === 30 && r.computer.at === '', 'and the computer opens all 30', { files: r.computer.files, at: r.computer.at });
}

section('Files made on the phone become a project of their own');
{
  const r = await page.evaluate(async (id) => {
    const held = await peek(id); await poke(id); fresh(); await reopen(id);
    const n = _SESSIONS.length; _devSetFile('index.html', '<h1>made on the phone</h1>'); _sessFlush('dev'); await wait(100);
    const at = _activeSession.dev, first = _SESSIONS.find(s => s.id === id), mine = _SESSIONS.find(s => s.id === at);
    const said = [...document.querySelectorAll('#toasts, .toast')].map(t => t.textContent).join(' ');
    const out = { more: _SESSIONS.length - n, own: at !== id, title: mine.title, files: Object.keys(mine.state.project), ptr: mine.state.projectRef || null, first: first.state.projectRef, firstFiles: Object.keys(first.state.project).length, said };
    _sessDelete(at); await poke(id, held); fresh(); return out;
  }, alice);
  ok(r.own && r.more === 1 && r.files.join() === 'index.html' && !r.ptr, 'saved beside it, with only what was made here', r);
  ok(/\(2\)$/.test(r.title), 'and a name that tells them apart', r.title);
  ok(r.first && r.first.files === 30 && r.firstFiles === 0, 'the first still points to its 30 files', r.first);
  ok(/separate project/.test(r.said), 'and it is said', r.said.slice(0, 200));
}

section('A project that already lost its pointer gets its files back; one emptied on purpose stays empty');
{
  const r = await page.evaluate(async (id) => {
    const out = {};
    /* As the old version left it: newest, no files, no pointer. */
    _loadSessions(); const s = _SESSIONS.find(x => x.id === id); s.state = Object.assign({}, s.state, { project: {} }); delete s.state.projectRef; store(_sessKey(), _SESSIONS); fresh();
    out.healed = await reopen(id); _sessFlush('dev'); await wait(300);
    out.ref = saved().find(x => x.id === id).state.projectRef;
    /* The person removes every file. */
    const held = await peek(id);
    for (const p of Object.keys(_DEV.project)) delete _DEV.project[p];
    _sessFlush('dev'); await wait(300); fresh();
    out.emptied = await reopen(id); out.disk = !!(await peek(id));
    /* And makes one again. */
    _devSetFile('new.js', 'let a = 1'); _sessFlush('dev'); await wait(300); fresh(); out.again = await reopen(id);
    await poke(id, held); const t = _SESSIONS.find(x => x.id === id); t.state = Object.assign({}, t.state, { project: {}, projectRef: { files: 30 } }); delete t.state.noFiles; store(_sessKey(), _SESSIONS); fresh();
    return out;
  }, alice);
  ok(r.healed.files === 30 && r.ref && r.ref.files === 30, 'the files that were on the disk all along are found, and pointed to again', { files: r.healed.files, ref: r.ref });
  ok(r.emptied.files === 0 && r.emptied.note === '', 'files the person removed do not come back', r.emptied);
  ok(r.again.files === 1, 'and a file made after that is there next time, alone', r.again.files);
}

section('Asked the moment it is opened, AMV is sent the files');
{
  const r = await page.evaluate(async (id) => {
    const real = window.aiCompleteLong, ready = window._agentReady; let sent = null;
    window.aiCompleteLong = async (p) => { sent = p; return 'Done.'; }; try { aiCompleteLong = window.aiCompleteLong; } catch (e) {}
    _sessResume(id); const opening = !!_DEV.opening, had = Object.keys(_DEV.project).length;
    await _devSend('what is in file 7?'); await until(() => sent);
    try { aiCompleteLong = real; } catch (e) {} window.aiCompleteLong = real;
    return { opening, had, sent: /CURRENT PROJECT \(30 files\)/.test(sent || ''), head: String(sent || '').slice(0, 120) };
  }, alice);
  ok(r.opening && r.had === 0, 'its files were still being read when the question was asked', r);
  ok(r.sent, 'and it waited for them: the engine got the 30-file project', r.head);
}

section('What cannot be read just now is said, with a way to try again');
{
  const r = await page.evaluate(async (id) => {
    /* The browser refusing the read itself. */
    fresh(); const real = IDBObjectStore.prototype.get; IDBObjectStore.prototype.get = function () { throw new DOMException('refused', 'UnknownError'); };
    const out = { first: await reopen(id) }; _sessFlush('dev'); await wait(100); out.ptr = saved().find(s => s.id === id).state.projectRef;
    IDBObjectStore.prototype.get = real; document.querySelector('#dev-cut button').click(); await until(() => !_DEV.opening && !_DEV.filesAt); await wait(100);
    out.then = Object.keys(_DEV.project).length; out.note = note(); return out;
  }, alice);
  ok(/could not be read just now/.test(r.first.note) && r.ptr, 'said, and the pointer kept', r.first.note);
  ok(r.then === 30 && r.note === '', 'Try again reads them', r.then);
}

section('The sync: the large one gives way, not every project older than it');
{
  const r = await page.evaluate(async (id) => {
    const older = []; for (let i = 0; i < 3; i++) older.push(await small('older ' + i));
    fresh(); await reopen(id); for (let i = 30; i < 75; i++) _devSetFile('src/m' + i + '.js', 'y'.repeat(50000)); _sessFlush('dev'); await wait(600);
    const all = JSON.stringify(_syncSessionList()).length;
    const out = _syncTrim({ sessions: _syncSessionList() }), by = (x) => out.sessions.find(s => s.id === x);
    const fits = _syncTrim({ sessions: _syncSessionList().filter(s => s.id !== id) });
    /* Twenty lengths, so that no accident of what sorts higher can answer this. */
    const ptr = { id: 'x', kind: 'dev', updated: 5, state: { project: {}, projectRef: { files: 1 } } }, tie = [];
    for (let i = 0; i < 20; i++) { const one = { id: 'x', kind: 'dev', updated: 5, state: { project: { a: { content: 'x'.repeat(i * 7) } } } }; tie.push(_mergeById([one], [ptr])[0] === one, _mergeById([ptr], [one])[0] === one); }
    return { all, size: JSON.stringify(out).length, older: older.map(o => Object.keys((by(o).state || { project: {} }).project).length), bigRef: by(id).state && by(id).state.projectRef, said: by(id).state && by(id).state.log.length,
      memory: Object.keys(_DEV.project).length, fits: fits.sessions.every(s => s.state && !s.state.projectRef), tie };
  }, alice);
  ok(r.all > 3.5 * 1024 * 1024 && r.size < 3.5 * 1024 * 1024, 'more than one push can carry, and it fits', r);
  ok(r.older.every(n => n === 1), 'every older project still has its contents in it', r.older);
  ok(r.bigRef && r.bigRef.files === 75 && r.said > 0, 'the large one goes with its conversation and a pointer', r.bigRef);
  ok(r.memory === 75, 'and is untouched on this device', r.memory);
  ok(r.fits, 'when everything fits, nothing is left out', r.fits);
  ok(r.tie.every(Boolean), 'two copies of the same moment: the one with files wins, in either order', r.tie);
}

section('Handed over: with its files, or not at all');
{
  const r = await page.evaluate(async (id) => {
    await _lazyLoad('handoff-view.js', () => typeof window._hoPushSoon === 'function');
    const out = {}, sent = [], saves = [], live = Object.getOwnPropertyDescriptor(AMV_API, 'live');
    Object.defineProperty(AMV_API, 'live', { get: () => true, configurable: true });
    AMV_API.createHandoff = async (h) => { sent.push(h); return { ok: true, id: 'h' + 'a'.repeat(12) }; };
    AMV_API.handoffItemSave = async (hid, v, data) => { saves.push(data); return { ok: true, v: v + 1 }; };
    /* A project that was large and is small again is still kept by its pointer. */
    const s = _SESSIONS.find(x => x.id === id);
    fresh(); await reopen(id); for (let i = 5; i < 75; i++) delete _DEV.project['src/m' + i + '.js']; _DEV.project['src/m0.js'].ts = Date.now(); _sessFlush('dev'); await wait(400); fresh();
    const rec = _SESSIONS.find(x => x.id === id); out.byPointer = !!rec.state.projectRef;
    out.res = await _hoDeliver({ id: 'k1', title: 't', context: '', to: 'b@example.com', work: { kind: 'dev', ref: id, title: 't' } });
    out.files = sent[0] ? Object.keys(sent[0].item.data.state.project).length : -1;
    /* It grows past what can be shared while it is shared. */
    rec.ho = { id: 'h' + 'a'.repeat(12), v: 1, role: 'from', sig: 'old' };
    for (let i = 5; i < 40; i++) rec.state.project['src/n' + i + '.js'] = { content: 'z'.repeat(50000), ts: Date.now() };
    rec.updated = Date.now() + 1; saves.length = 0;
    _hoPushSoon(true); await wait(700); const said1 = document.body.textContent.includes('has grown too large to share');
    document.querySelectorAll('.toast').forEach(t => t.remove()); rec.updated++; _hoPushSoon(true); await wait(700);
    out.big = { said: said1, again: [...document.querySelectorAll('.toast')].some(t => /too large to share/.test(t.textContent)), saves: saves.length, mark: rec.ho.big };
    delete rec.ho;
    /* On a device without its files. */
    const held = await peek(id); await poke(id); rec.state = Object.assign({}, rec.state, { project: {}, projectRef: { files: 5 } }); sent.length = 0;
    out.away = await _hoDeliver({ id: 'k2', title: 't', context: '', to: 'b@example.com', work: { kind: 'dev', ref: id, title: 't' } }); out.awaySent = sent.length;
    await poke(id, held); fresh();
    if (live) Object.defineProperty(AMV_API, 'live', live); else delete AMV_API.live;
    return out;
  }, alice);
  ok(r.byPointer && r.res.status === 'waiting' && r.files === 5, 'the five files go, though it is saved by its pointer', r);
  ok(r.away.status === 'failed' && /not on this device/.test(r.away.error) && r.awaySent === 0, 'without its files it is not sent, and why is said', r.away);
  ok(r.big.said && !r.big.again && r.big.saves === 0 && r.big.mark === true, 'one that outgrew sharing says so once, and is never sent empty', r.big);
}

section('The export holds the work kept in this browser');
{
  const r = await page.evaluate(async (id) => {
    await _lazyLoad('settings-panes.js', () => typeof window._exportWork === 'function');
    fresh(); await _bpTurnsKeep(id, 0, [{ role: 'user', text: 'the very first thing' }]);
    const s = _SESSIONS.find(x => x.id === id); s.state = Object.assign({}, s.state, { cut: 1 });
    let text = ''; const mk = URL.createObjectURL; const blobs = []; URL.createObjectURL = (b) => { blobs.push(b); return mk.call(URL, b); };
    await _exportUserData(); URL.createObjectURL = mk; text = await blobs[0].text(); const d = JSON.parse(text);
    const held = await peek(id); await poke(id); const w2 = await _exportWork(); await poke(id, held);
    const mine = (d.work || []).find(x => x.id === id);
    return { disk: Object.keys((await peek(id)).project).length, n: (d.work || []).length, all: _SESSIONS.length, files: mine && Object.keys(mine.state.project).length, first: mine && (mine.earlier_turns || []).map(t => t.text), gone: (w2.find(x => x.id === id) || {}).files_not_included || '' };
  }, alice);
  ok(r.n === r.all && r.files > 0 && r.files === r.disk, 'every project, a large one with every file it has', r);
  ok(r.first && r.first[0] === 'the very first thing', 'and its earlier turns', r.first);
  ok(/could not be read here/.test(r.gone), 'one whose files are elsewhere says so, not nothing', r.gone);
}

section('Deleted means gone from the disk, here and on every other device');
{
  const r = await page.evaluate(async () => {
    const id = await big('to be deleted'); await _bpAssetsPut(id, { 'a.png': 'data:,' }); await _bpTurnsKeep(id, 0, [{ role: 'user', text: 'x' }]);
    const had = (await keys()).filter(k => k.includes(id)).length;
    _sessDelete(id); await wait(500); const left = (await keys()).filter(k => k.includes(id));
    /* Deleted on another device: the pull carries the tombstone. */
    const two = await big('deleted elsewhere'); const pull = AMV_API.syncPull, en = AMVSync.enabled;
    const there = (await keys()).includes(two); window._wsNew('script'); await wait(100);
    AMVSync.enabled = () => true; AMV_API.syncPull = async () => ({ sessions: [{ id: two, gone: true, updated: Date.now() + 5000 }] });
    await AMVSync.pull(); await wait(500); AMV_API.syncPull = pull; AMVSync.enabled = en;
    return { had, left, there, listed: _SESSIONS.some(s => s.id === two), after: (await keys()).includes(two) };
  });
  ok(r.had === 3 && r.left.length === 0, 'its files, pictures and earlier turns go with it, at once', r);
  ok(r.there && !r.listed && !r.after, 'and so do those of one deleted on another device', r);
}

section('“Erase this device” erases them, and leaves other people’s');
{
  const r = await page.evaluate(async (alice) => {
    const before = await keys();
    localStorage.setItem('u:bob@example.com|amv_sessions', JSON.stringify([{ id: 'sess_bobs', kind: 'dev', state: { project: {}, projectRef: { files: 2 } } }]));
    await poke('sess_bobs', { project: { a: { content: 'x' } } }); await poke('sess_nobody', { project: {} });
    eraseDeviceData('alice@example.com'); await wait(600);
    return { before: before.includes(alice), after: await keys() };
  }, alice);
  ok(r.before && r.after.join() === 'sess_bobs', 'Alice’s and anything nobody lists are gone; Bob’s is there', r.after);
}

section('“Open in Coding” from a side panel starts a project of its own');
{
  await as('dana@example.com');
  const r = await page.evaluate(async () => {
    const id = await small('the shop'); _DEV.deploySlug = 'the-shop'; _DEV.deployedOnce = true; _devSetName('Shop'); _devSetFile('late.js', 'typed a moment ago');
    window._artifacts = Object.assign(window._artifacts || {}, { t1: { id: 't1', title: 'Timer', raw: '<!doctype html><h1>Timer</h1>', lang: 'html', isHtml: true } }); openArtifact('t1');
    await until(() => document.getElementById('art-dev')); document.getElementById('art-dev').click(); await until(() => _DEV.project['Timer.html']);
    const shop = _SESSIONS.find(s => s.id === id);
    return { slug: _DEV.deploySlug, once: _DEV.deployedOnce, name: _DEV.name, files: Object.keys(_DEV.project), kept: Object.keys(shop.state.project), shopSlug: shop.state.deploySlug };
  });
  ok(r.slug === '' && !r.once && r.name !== 'Shop', 'it has no address and no name of the last project’s', r);
  ok(r.files.join() === 'Timer.html', 'only its own file', r.files);
  ok(r.kept.includes('late.js') && r.shopSlug === 'the-shop', 'and the last one was saved first, to its last edit', r.kept);
}

/* The read refused on purpose above is written to the console by the page. */
const real = errors.filter(e => !/project store could not be read|refused/.test(String(e)));
ok(real.length === 0, 'no page errors', real.slice(0, 3));
await app.close();
if (report('a-large-project-is-never-lost') > 0) process.exitCode = 1;
done();
