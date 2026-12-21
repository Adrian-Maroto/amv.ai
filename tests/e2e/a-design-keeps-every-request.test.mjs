/* A DESIGN KEEPS EVERY REQUEST (Build 26 audit A083, found Dec 21).

   Each version of a design is a whole page, and thirty were kept for each one:

     · three designs of thirty versions took 4.5 of the roughly 5 million
       characters this browser gives every chat and project together, and then
       nothing on the device could be saved any more;
     · the thirty-first version dropped the first request from the
       conversation without a word;
     · and because the count of versions stood still at thirty, a change that
       had arrived was shown again as one that "did not go through".

   The words of every version stay now; the pages of the older ones go. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 1280, height: 800 } });
const { page, errors } = app;
await page.evaluate(async () => {
  document.getElementById('cookie-consent-banner')?.remove(); _loadSessions();
  window.wait = (ms) => new Promise(r => setTimeout(r, ms));
  window.pageOf = (i, n = 6000) => '<!doctype html><html lang="en"><title>Lamp shop</title><meta name="viewport" content="width=device-width"><h1>Version ' + i + '</h1>' + '<p>x</p>'.repeat(n) + '</html>';
  window.used = () => (localStorage.getItem(_scopeKey(_sessKey())) || '').length;
  window.asks = () => [...document.querySelectorAll('#st-log .st-u')].map(e => e.textContent);
  window.make = async (name, n, chars) => { await _lazyLoad('workspace.js', () => !!window._wsNew); window._wsNew('studio'); await wait(60);
    const a = _studioNewArtifact(name, 'page', name); for (let i = 0; i < n; i++) _studioSetHTML(pageOf(i, chars), 'Change ' + i, a, i === 1 ? 'Said for one.' : undefined); return a; };
  window.look = async () => { setTab('studio'); for (let i = 0; i < 80 && !window._wsStudioTx; i++) await wait(50); _studioShowCanvas('x'); _studioRenderPreview(_studioActive().html); window._stRedrawLog && _stRedrawLog(); await wait(200); };
});

section('Forty versions: every request is in the conversation, and the recent pages are kept');
{
  const r = await page.evaluate(async () => {
    const a = await make('Lamp shop', 40); await look();
    const chars = a.history.reduce((n, h) => n + h.html.length, 0), said = [...document.querySelectorAll('#st-log .st-said')].map(e => e.textContent);
    return { pages: a.history.length, chars, all: _studioVersions(a), asks: asks(), first: said[0], second: said[1], third: said[2], cut: a.cut || 0, last: a.history[a.history.length - 1].html === a.html };
  });
  ok(r.asks.length === 40 && r.asks.every((t, i) => t === 'Change ' + i), 'all forty requests, in order', r.asks.slice(0, 4));
  ok(/^I made Lamp shop\./.test(r.first) && r.second === 'Said for one.' && r.third === 'I changed it as you asked: “Change 2”. Do you want anything different?', 'each with the reply it had, or one that says what was done', [r.first, r.second, r.third]);
  ok(r.pages >= 3 && r.pages < 12 && r.chars <= 400000 && r.last, 'the newest pages are kept, up to 400,000 characters of them', { pages: r.pages, chars: r.chars });
  ok(r.all === 40 && r.cut === 0, 'and it is known to have had forty', r.all);
}

section('One more change: it arrives once, and is not called a failure');
{
  const r = await page.evaluate(async () => {
    const real = window.aiComplete; window.aiComplete = async () => '```html\n' + pageOf(99) + '\n```';
    const ta = document.getElementById('studio-refine'), a = _studioActive(), before = a.html; ta.value = 'make the title blue';
    document.getElementById('studio-refine-go').click();
    for (let i = 0; i < 80 && a.html === before; i++) await wait(50); await wait(500); window._stRedrawLog(); await wait(100);
    window.aiComplete = real;
    const t = document.getElementById('st-log').textContent;
    return { got: /Version 99/.test(a.html), times: asks().filter(x => /make the title blue/.test(x)).length, failed: /did not go through/.test(t), n: _studioVersions(a), undo: document.querySelectorAll('#st-log .st-undo').length };
  });
  ok(r.got && r.times === 1 && !r.failed, 'the request is there once, with its answer', r);
  ok(r.n === 41 && r.undo === 1, 'and Undo is under it', r);
  const u = await page.evaluate(async () => { document.querySelector('#st-log .st-undo').click(); await wait(200); const a = _studioActive(); return { html: (a.html.match(/Version \d+/) || [])[0], n: _studioVersions(a), asks: asks().length }; });
  ok(u.html === 'Version 39' && u.n === 42, 'which puts back the page from before it', u);
}

section('Small pages keep all thirty; three huge ones still allow Undo');
{
  const r = await page.evaluate(async () => {
    const small = await make('Small', 34, 500), a = small.history.length; const huge = await make('Huge', 6, 60000);
    return { small: a, words: small.before.length, huge: huge.history.length, size: huge.history[0].html.length };
  });
  ok(r.small === 30 && r.words === 4, 'nothing smaller than it has to be', r);
  ok(r.huge === 3 && r.size > 400000, 'the newest three are kept whatever they weigh', r);
}

section('Room on the device: three long designs no longer fill it, and the ones saved before shrink too');
{
  const r = await page.evaluate(async () => {
    _sessFlush('studio'); for (const s of _SESSIONS.slice()) _sessDelete(s.id); await wait(100);
    for (let d = 0; d < 3; d++) { await make('Design ' + d, 30); _sessFlush('studio'); }
    const now = used();
    /* As the version before this one saved it: thirty whole pages. */
    const old = { id: 'sess_old', kind: 'studio', title: 'Old', updated: Date.now(), state: { activeId: 'o1', prompt: '', artifacts: [{ id: 'o1', name: 'Old', type: 'page', html: pageOf(29), brief: 'b', history: Array.from({ length: 30 }, (_, i) => ({ brief: 'Old ' + i, html: pageOf(i), ts: 1000 + i })) }] } };
    localStorage.setItem(_scopeKey(_sessKey()), JSON.stringify([old])); _loadSessions(); const before = used();
    _persistSessions(); const after = used();
    _sessResume('sess_old'); await wait(400); await look();
    return { now, before, after, asks: asks().length, first: asks()[0] };
  });
  ok(r.now < 1500000, 'three designs of thirty versions: under 1.5 million characters, from 4.5', r.now);
  ok(r.before > 1400000 && r.after < 500000, 'one saved by the version before this is brought down the next time anything is saved', [r.before, r.after]);
  ok(r.asks === 30 && r.first === 'Old 0', 'with every request still in it', [r.asks, r.first]);
}

section('Two devices, one of them still holding every page, stay one design');
{
  const r = await page.evaluate(async () => {
    await _lazyLoad('design-merge.js', () => window._designMerge);
    const hist = Array.from({ length: 30 }, (_, i) => ({ brief: 'c' + i, html: pageOf(i), ts: 1000 + i }));
    const sess = (h, updated, more) => { const a = Object.assign({ id: 'd1', name: 'D', html: h[h.length - 1].html, history: h.slice() }, more || {}); return { id: 's1', kind: 'studio', updated, state: { activeId: 'd1', artifacts: [a] } }; };
    const full = sess(hist, 5), slim = sess(hist, 5); _studioTrim(slim.state.artifacts[0]);
    const next = sess(hist.concat([{ brief: 'c30', html: pageOf(30), ts: 1030 }]), 9); _studioTrim(next.state.artifacts[0]);
    const names = (l) => l[0].state.artifacts.map(a => a.id + ':' + a.history.length);
    return { slim: slim.state.artifacts[0].history.length, one: names(_mergeById([full], [slim])), two: names(_mergeById([slim], [full])), newer: _mergeById([full], [next])[0].state.artifacts.map(a => [a.id, /Version 30/.test(a.html), _studioVersions(a)]) };
  });
  ok(r.slim < 30 && r.one.length === 1 && r.two.length === 1, 'no second copy is made, in either order', r);
  ok(r.newer.length === 1 && r.newer[0][1] && r.newer[0][2] === 31, 'and a newer change made on the device with fewer pages is the one kept', r.newer);
}

section('Past four hundred requests the oldest are counted, and that is said');
{
  const r = await page.evaluate(async () => {
    const a = await make('Endless', 1, 10); for (let i = 1; i < 460; i++) _studioSetHTML(pageOf(i, 10), 'Change ' + i, a);
    await look(); return { n: _studioVersions(a), cut: a.cut, note: (document.querySelector('#st-log .st-note') || {}).textContent, first: asks()[0], firstSaid: document.querySelector('#st-log .st-said').textContent };
  });
  ok(r.n === 460 && r.cut === 30 && /^30 earlier messages of this project are not kept/.test(r.note), 'thirty are gone, and it says thirty', r);
  ok(r.first === 'Change 30' && !/^I made/.test(r.firstSaid), 'and the oldest one left is not called the one that made it', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-design-keeps-every-request') > 0) process.exitCode = 1;
done();
