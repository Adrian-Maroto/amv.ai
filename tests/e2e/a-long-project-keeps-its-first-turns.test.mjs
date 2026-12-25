/* A LONG CODING PROJECT KEEPS ITS FIRST TURNS (Build 26 audit A083, P1:
   "make truncated histories explicit and load older entries on demand").

   A project kept its latest forty turns and let the rest go: said, since
   December, but gone - from the screen and from AMV, which after a refresh no
   longer knew what a long project had decided at the start. The turns before
   the latest forty now move to this device's project store as they are let go:

     · nothing is let go before it is there, so closing the tab loses nothing;
     · "Show earlier messages" brings them back forty at a time, in order, each
       once, without moving what is being read, and a fold that was open stays
       the one that is open;
     · the engine has them again after a refresh;
     · another device, which does not have them, says how many are missing - at
       the top, or in the middle when two devices each hold a part;
     · a device with no room says so once and keeps what it can. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 1280, height: 800 } });
const { page, errors } = app;
const tools = () => page.evaluate(() => {
  document.getElementById('cookie-consent-banner')?.remove(); _loadSessions();
  window.wait = (ms) => new Promise(r => setTimeout(r, ms));
  window.until = async (f, n = 100) => { for (let k = 0; k < n && !f(); k++) await wait(50); return !!f(); };
  window.coding = async () => { await _lazyLoad('workspace.js', () => typeof window._wsNew === 'function'); window._wsNew('script'); await until(() => document.getElementById('dev-files') && typeof window._devNotes === 'function'); };
  window.turn = (i) => i % 2 ? { role: 'ai', text: 'Answer ' + i, steps: [{ name: 'run_command', input: { command: 'npm run step' + i }, exitCode: 0, ok: true }] } : { role: 'user', text: 'Request ' + i };
  window.say = (a, b) => { for (let i = a; i < b; i++) _DEV.log.push(turn(i)); _devRenderLog(); };
  window.save = async () => { _sessFlush('dev'); await wait(250); return _SESSIONS.find(s => s.id === _activeSession.dev).state; };
  window.shown = () => [...document.querySelectorAll('#dev-log > [data-k]')].map(e => (e.textContent.match(/(Request|Answer) \d+/) || [e.textContent])[0]);
  window.reopen = async (id) => { _activeSession.dev = ''; _resetToolState('dev'); _loadSessions(); _sessResume(id); await until(() => !_DEV.opening); await wait(200); };
  window.note = () => { const e = document.getElementById('dev-cut'); return e ? { text: e.textContent.trim(), button: (e.querySelector('button') || {}).textContent || '', above: e.nextElementSibling === document.getElementById('dev-log') } : null; };
  window.more = async () => { const n = _DEV.log.length; document.querySelector('#dev-cut button').click(); await until(() => _DEV.log.length > n, 40); await wait(100); };
});
await tools();
let sid;

section('Let go only once they are kept');
{
  const r = await page.evaluate(async () => {
    await coding(); say(0, 30); await save(); const short = !!document.getElementById('dev-cut');
    say(30, 95); const first = await save(); const at = { log: first.log.length, cut: first.cut };
    /* The store has them when it has them: on a busy machine that takes a save or two more. */
    let then = await save(); for (let i = 0; i < 40 && !then.cut; i++) then = await save();
    return { short, at, then: { log: then.log.length, cut: then.cut }, title: _SESSIONS.find(s => s.id === _activeSession.dev).title, id: _activeSession.dev, page: _DEV.log.length };
  });
  sid = r.id;
  ok(!r.short, 'a short project says nothing', r.short);
  ok(r.at.log === 95 && r.at.cut === 0, 'the first save past forty still held all 95: the store did not have them yet', r.at);
  ok(r.then.log === 40 && r.then.cut === 55, 'once it did, the saved session let the first 55 go', r.then);
  ok(r.page === 95, 'and the tab that is open keeps all of them', r.page);
  ok(r.title === 'Request 0', 'the project keeps the name of its first request, not of the 56th turn', r.title);
  const f = await page.evaluate(async () => {
    /* A store that never answers: the tab closing then loses nothing. */
    const real = window._bpTurnsKeep, id = _activeSession.dev; window._bpTurnsKeep = async () => false; await coding(); say(0, 100); await save(); const a = await save(); const held = { log: a.log.length, cut: a.cut };
    say(100, 170); await save(); const b = await save(); window._bpTurnsKeep = real; const own = _activeSession.dev; _sessDelete(own); _sessResume(id); await until(() => !_DEV.opening);
    return { held, hard: { log: b.log.length, cut: b.cut } };
  });
  ok(f.held.log === 100 && f.held.cut === 0, 'when they cannot be kept, all 100 stay in the saved session', f.held);
  ok(f.hard.log === 120 && f.hard.cut === 50, 'up to 120, and what is let go past that is counted', f.hard);
}

section('After a refresh: there on request, in order, each once');
{
  await page.reload(); await page.evaluate(() => { S.user = { name: 'Test', email: 'test@amv.dev', ini: 'T' }; goApp(); }); await tools();
  const r = await page.evaluate(async (id) => {
    const out = {}; await reopen(id); out.start = { n: _DEV.log.length, first: shown()[0], note: note() };
    const lg = document.getElementById('dev-log');
    /* Reading somewhere in the middle, with one fold open. */
    const fold = lg.querySelectorAll('details.dev-fold')[4]; fold.open = true; await wait(60); out.fold = fold.closest('[data-k]').textContent.match(/Answer \d+/)[0];
    const mark = [...lg.children].find(e => /Request 64/.test(e.textContent)); lg.scrollTop = mark.offsetTop - 40; await wait(60);
    const y0 = mark.getBoundingClientRect().top;
    await more();
    const again = [...lg.children].find(e => /Request 64/.test(e.textContent)); out.moved = Math.abs(again.getBoundingClientRect().top - y0);
    out.open = [...lg.querySelectorAll('details.dev-fold[open]')].map(d => d.closest('[data-k]').textContent.match(/Answer \d+/)[0]);
    out.focus = document.activeElement === lg.firstElementChild;
    out.second = { n: _DEV.log.length, first: shown()[0], note: note() };
    await more(); out.third = { n: _DEV.log.length, note: note(), all: shown() };
    const st = await save(); out.saved = { log: st.log.length, cut: st.cut };
    await reopen(id); out.after = { n: _DEV.log.length, older: _DEV.older.length, note: note() };
    return out;
  }, sid);
  ok(r.start.n === 40 && r.start.first === 'Answer 55', 'it opens on the latest forty', r.start);
  ok(r.start.note && r.start.note.button === 'Show earlier messages' && r.start.note.above && !/not kept/.test(r.start.note.text), 'with a way to the earlier ones above them, and no word that they are gone', r.start.note);
  ok(r.second.n === 80 && r.second.first === 'Answer 15' && r.second.note, 'forty more on a press', r.second);
  ok(r.moved < 3, 'what was being read did not move', r.moved);
  ok(r.open.length === 1 && r.open[0] === r.fold, 'and the fold that was open is the one that is open', [r.fold, r.open]);
  ok(r.focus, 'the keyboard goes on from the first turn just shown', r.focus);
  ok(r.third.n === 95 && !r.third.note, 'then the last 15, and nothing left to say', { n: r.third.n, note: r.third.note });
  ok(r.third.all.length === 95 && r.third.all.every((t, i) => t === (i % 2 ? 'Answer ' : 'Request ') + i), 'all 95, in order, each once', r.third.all.slice(0, 6));
  ok(r.saved.log === 40 && r.saved.cut === 55, 'showing them does not make the saved session larger', r.saved);
  ok(r.after.n === 40 && r.after.older === 55 && r.after.note, 'and they are still there next time', r.after);
}

section('Going on after a refresh keeps what was already kept');
{
  const r = await page.evaluate(async () => {
    await coding(); say(0, 60); await save(); await save(); const id = _activeSession.dev;
    await reopen(id); const base = _DEV.logCut; say(60, 130); await save(); await save();
    await reopen(id); while (document.querySelector('#dev-cut button')) await more();
    const all = shown(), out = { base, n: all.length, ok: all.every((t, i) => t === (i % 2 ? 'Answer ' : 'Request ') + i) }; _sessDelete(id); return out;
  });
  ok(r.base === 20 && r.n === 130 && r.ok, 'sixty turns, a refresh, seventy more: all 130 are there, in order', r);
}

section('AMV knows how the project began, after a refresh');
{
  const r = await page.evaluate(async (id) => {
    await reopen(id); _DEV.older[0].m.text = 'Request 0: the shop sells only blue lamps';
    let sent = ''; const real = window.aiCompleteLong; try { aiCompleteLong = async (p) => { sent = p; return 'Fine.'; }; } catch (e) {}
    await _devSend('add a footer'); await until(() => sent); try { aiCompleteLong = real; } catch (e) {}
    return { has: sent.includes('only blue lamps'), order: sent.indexOf('only blue lamps') < sent.indexOf('Request 90'), ask: /add a footer/.test(sent) };
  }, sid);
  ok(r.has && r.order && r.ask, 'the first request goes with the new one, though it is not on the screen', r);
}

section('Another device says what it does not have');
{
  const r = await page.evaluate(async (id) => {
    const store = (fn) => new Promise(res => { const o = indexedDB.open('amv-projects', 1); o.onsuccess = () => { const t = o.result.transaction('p', 'readwrite'), q = fn(t.objectStore('p')); t.oncomplete = () => { o.result.close(); res(q && q.result); }; }; });
    const out = {}, all = await store(s => s.get('t:' + id));
    await store(s => s.delete('t:' + id)); await reopen(id); out.none = { note: note(), n: _DEV.log.length, cut: _DEV.logCut };
    /* It goes on here for sixty turns, so this device holds 55 on, and not the first 55. */
    const cut0 = _DEV.logCut; for (let i = 0; i < 60; i++) _DEV.log.push({ role: 'user', text: 'Phone ' + i }); await save(); await save();
    /* The first device again: it has the first 55, not the middle. */
    await store(s => s.put(all, 't:' + id)); await reopen(id); const cut = _DEV.logCut; out.cut = [cut0, cut];
    await more(); while (document.querySelector('#dev-cut button')) await more();
    const said = [...document.querySelectorAll('#dev-log .dev-msg-sys')].map(e => e.textContent); out.gap = said; out.first = shown()[0]; out.note = note();
    out.n = _DEV.log.reduce((n, m) => n + (m.gap || 1), 0); out.sum = cut + 40;
    const st = await save(); out.saved = { cut: st.cut, log: st.log.length };
    return out;
  }, sid);
  ok(r.none.note && !r.none.note.button && r.none.note.text === r.none.cut + ' earlier messages of this project are not kept on this device.', 'how many are missing, and no button that finds nothing', r.none);
  ok(r.gap.length === 1 && /^\d+ earlier messages of this project are not kept on this device\.$/.test(r.gap[0]), 'a part another device holds is said where it belongs, in the middle', r.gap);
  ok(r.first === 'Request 0' && !r.note, 'above it, the ones this device does have, from the first', [r.first, r.note]);
  ok(r.n === r.sum && r.saved.cut === r.cut[1] && r.saved.log === 40, 'and every turn is still counted once', r);
}

section('A read that fails can be tried again; no room is said once');
{
  const r = await page.evaluate(async (id) => {
    const out = {}, get = window._bpTurnsGet; window._bpTurnsGet = async () => { throw new Error('blocked'); };
    await reopen(id); out.note = note(); document.querySelector('#dev-cut button').click(); await wait(400);
    out.said = [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' '); out.still = note();
    window._bpTurnsGet = get; await more(); out.n = _DEV.log.length;
    /* A full disk. */
    document.querySelectorAll('.toast').forEach(t => t.remove());
    const put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function () { throw new DOMException('full', 'QuotaExceededError'); };
    const say0 = window.toast; let full = 0; window.toast = function (m) { if (/out of room/.test(m)) full++; return say0.apply(this, arguments); };
    await coding(); await wait(200); full = 0; say(0, 50); await save(); await save(); await save(); window.toast = say0; out.full = full; out.seen = /out of room/.test([...document.querySelectorAll('.toast')].map(t => t.textContent).join(' '));
    IDBObjectStore.prototype.put = put; const st = await save(); await save(); out.then = _DEV.kept; out.log = st.log.length; return out;
  }, sid);
  ok(r.note && r.note.button === 'Show earlier messages' && /could not be loaded/.test(r.said) && r.still, 'said, and the way to them stays', r);
  ok(r.n > 40, 'the next press finds them', r.n);
  ok(r.full === 1 && r.seen, 'a full device is said once for the project, not on every save', [r.full, r.seen]);
  ok(r.log === 50 && r.then === 10, 'nothing was let go meanwhile, and they are kept once there is room', r);
}

section('On a phone, and by touch');
{
  await page.setViewportSize({ width: 390, height: 844 });
  const r = await page.evaluate(async (id) => { await reopen(id); await wait(200); const b = document.querySelector('#dev-cut button'); const q = b && b.getBoundingClientRect(); return { h: q && q.height, w: q && q.width, over: document.documentElement.scrollWidth - innerWidth, status: document.getElementById('dev-cut').getAttribute('role') }; }, sid);
  ok(r.h >= 44 && r.w >= 44 && r.over <= 0, 'big enough to press, and nothing is wider than the screen', r);
  ok(r.status === 'status', 'what it says is announced', r.status);
}

/* The two failures made on purpose above are written to the console by the page. */
const real = errors.filter(e => !/blocked|QuotaExceeded|full/.test(String(e)));
ok(real.length === 0, 'no page errors', real.slice(0, 3));
await app.close();
if (report('a-long-project-keeps-its-first-turns') > 0) process.exitCode = 1;
done();
