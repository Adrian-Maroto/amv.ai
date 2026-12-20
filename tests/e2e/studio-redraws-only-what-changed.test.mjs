/* STUDIO REDRAWS ONLY WHAT CHANGED (Build 26 audit A060, A061).

   Every status line and list refresh emptied Studio's conversation, drew it
   again and scrolled it to the end. Held here, through the real redraw that
   _studioStatus and _studioRenderArtifacts trigger:
     · earlier requests and replies are the same elements after updates;
     · the checks under the newest version are not cleared and redrawn;
     · somebody reading an earlier request stays there, somebody at the bottom
       follows, and a new request scrolls down to it. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 1280, height: 720 } });
const { page, errors } = app;
await page.evaluate(async () => {
  document.getElementById('cookie-consent-banner')?.remove();
  const page = (n) => '<!doctype html><html><head><title>Menu</title></head><body><h1>Version ' + n + '</h1><p>' + 'A line of the menu. '.repeat(20) + '</p></body></html>';
  const hist = Array.from({ length: 14 }, (_, i) => ({ brief: 'Change number ' + i + ' - ' + 'make it a little different again. '.repeat(3), said: 'Done change ' + i + '. ' + 'The preview shows it. '.repeat(4), html: page(i), ts: Date.now() - (20 - i) * 6e4 }));
  _SESSIONS = [{ id: 'sess_st', kind: 'studio', title: 'Menu', updated: Date.now(), state: { artifacts: [{ id: 'a1', type: 'page', name: 'Menu', brief: 'A menu page', html: hist[hist.length - 1].html, history: hist }], activeId: 'a1', prompt: '' } }];
  _persistSessions();
  _sessResume('sess_st');
  for (let k = 0; k < 120 && !document.getElementById('st-log'); k++) await new Promise(x => setTimeout(x, 50));
  await new Promise(x => setTimeout(x, 800));
});

section('A060 - earlier lines keep their elements through status updates and list refreshes');
{
  const r = await page.evaluate(async () => {
    const log = document.getElementById('st-log');
    const first = log.querySelector('.st-u'), notes = log.querySelector('.st-notes');
    const n0 = log.children.length;
    for (let i = 0; i < 5; i++) { _studioRenderArtifacts(); await new Promise(x => setTimeout(x, 20)); }
    return { same: log.querySelector('.st-u') === first, notesSame: log.querySelector('.st-notes') === notes, n: log.children.length, n0, asks: log.querySelectorAll('.st-u').length };
  });
  ok(r.same && r.n === r.n0 && r.asks === 14, 'the first request is the same element after five refreshes, and nothing is added', r);
  ok(r.notesSame, 'the checks under the newest version are kept, not cleared and run again', r.notesSame);
}

section('A061 - Studio follows only from the bottom, or after a new request');
{
  const r = await page.evaluate(async () => {
    const log = document.getElementById('st-log');
    log.scrollTop = 0; await new Promise(x => setTimeout(x, 30));
    for (let i = 0; i < 5; i++) { _studioRenderArtifacts(); await new Promise(x => setTimeout(x, 20)); }
    const top = log.scrollTop;
    log.scrollTop = log.scrollHeight; await new Promise(x => setTimeout(x, 30));
    const a = _studioActive(); a.history.push({ brief: '', said: 'One more change. '.repeat(10), html: a.html + ' ', ts: Date.now() });
    _studioRenderArtifacts(); await new Promise(x => setTimeout(x, 30));
    const gap = Math.round(log.scrollHeight - log.scrollTop - log.clientHeight);
    return { top, can: log.scrollHeight > log.clientHeight + 200, gap };
  });
  ok(r.can && r.top === 0, 'scrolled to the top, it stays there through refreshes', r);
  ok(r.gap < 4, 'at the bottom, a new version is followed', r);
  const s = await page.evaluate(async () => {
    const log = document.getElementById('st-log');
    log.scrollTop = 0; await new Promise(x => setTimeout(x, 30));
    const a = _studioActive(); a.history.push({ brief: 'Make the title bigger', said: 'Done.', html: a.html + '  ', ts: Date.now() });
    _studioRenderArtifacts(); await new Promise(x => setTimeout(x, 30));
    return { gap: Math.round(log.scrollHeight - log.scrollTop - log.clientHeight) };
  });
  ok(s.gap < 4, 'a new request is scrolled to, wherever the reader was', s);
}

section('Undo, under the newest reply, still works after refreshes');
{
  const r = await page.evaluate(async () => {
    for (let i = 0; i < 3; i++) _studioRenderArtifacts();
    const u = [...document.querySelectorAll('#st-log .st-undo')].pop();
    const before = _studioActive().html;
    u.click(); await new Promise(x => setTimeout(x, 100));
    return { changed: _studioActive().html !== before };
  });
  ok(r.changed, 'Undo puts back the version before', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('studio-redraws-only-what-changed') > 0) process.exitCode = 1;
done();
