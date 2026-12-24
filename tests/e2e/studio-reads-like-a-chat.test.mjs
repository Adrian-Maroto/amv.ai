/* STUDIO READS LIKE A CHAT (owner, Dec 12: "it should just be like you and a
   chat - you see that it's working, then the preview changes at the end").
     · a request shows in the conversation at once, with "Working on it…"
       under it, until the new version arrives - or the reason it did not;
     · AMV answers in a sentence about what it changed (asked of the model,
       taken from outside the code, shown as text);
     · nothing else: no version lines, no panels, no folds - requests are
       rounded bubbles, replies are plain text with no box, and what the
       checks find shows as one small line only when something is wrong;
     · Undo is one small word, under the newest reply only. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const D = '<!doctype html><html><body><h1>Brew</h1><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="20" height="20"></body></html>';
const app = await bootApp({ viewport: { width: 1440, height: 900 } });
const { page, errors } = app;
await page.evaluate(async (html) => {
  document.getElementById('cookie-consent-banner')?.remove();
  setTab('studio'); for (let i = 0; i < 80 && !window._wsStudioTx; i++) await new Promise(x => setTimeout(x, 100));
  const a = _studioNewArtifact('Coffee page', 'page', 'A coffee page'); _studioSetHTML(html, 'A coffee page', a);
  _studioShowCanvas('x'); _studioRenderPreview(html); _studioRenderArtifacts();
  await new Promise(x => setTimeout(x, 500));
}, D);
const send = (t) => page.evaluate((t) => { const ta = document.getElementById('studio-refine'); ta.value = t; ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }, t);

section('A request shows at once, working, then the reply');
{
  await page.evaluate(() => { window.__sys = ''; window.aiComplete = (p, sys) => { window.__sys = sys; return new Promise(r => { window.__answer = r; }); }; });
  await send('Make the name bolder');
  await page.waitForTimeout(300);
  const w = await page.evaluate(() => ({ asks: [...document.querySelectorAll('#st-log .st-u')].map(x => x.textContent), work: (document.querySelector('#st-log .st-working') || {}).textContent, statusLines: [...document.querySelectorAll('#st-log .st-sys > span:first-child')].map(x => x.textContent) }));
  ok(w.asks[w.asks.length - 1] === 'Make the name bolder' && w.work === 'Working on it…', 'the request is in the conversation with a working line, before any answer', w);
  ok(!w.statusLines.some(x => /Refining/.test(x)), 'and no second status line repeats it', w.statusLines);
  ok(/Say what you made or changed by name and what is in it/.test(await page.evaluate(() => window.__sys)), 'AMV is asked to say what it changed');
  ok(/invent as sample data/.test(await page.evaluate(() => window.__sys)) && /prefers-reduced-motion/.test(await page.evaluate(() => window.__sys)), 'and to label made-up figures as sample data, and stop motion for people who ask (research F074, F083)');
  await page.evaluate((html) => window.__answer('I made the name <b>bolder</b>.\n```html\n' + html.replace('<h1>', '<h1 style="font-weight:900">') + '\n```'), D);
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => ({ said: [...document.querySelectorAll('#st-log .st-said')].map(x => x.textContent), b: document.querySelectorAll('#st-log .st-said b').length, work: !!document.querySelector('#st-log .st-working'), n: _studioActive().history.length, kept: _studioActive().history[1].said }));
  ok(r.n === 2 && r.said.length === 2 && r.said[1] === 'I made the name <b>bolder</b>.' && r.b === 0 && !r.work, 'its sentence is the reply, as text, and the working line is gone', r);
  ok(r.kept === 'I made the name <b>bolder</b>.', 'and it is kept with the version', r.kept);
}

section('A request that fails says why, in place of working');
{
  await page.evaluate(() => { window.aiComplete = async () => { throw Object.assign(new Error('The engine is busy. Try again in a minute.'), {}); }; });
  await send('Add a menu');
  await page.waitForTimeout(500);
  const e = await page.evaluate(() => { const k = [...document.querySelectorAll('#st-log > *')]; const last = k[k.length - 1]; return { t: last.textContent, bad: last.classList.contains('st-note-bad'), before: (k[k.length - 2] || {}).textContent, work: !!document.querySelector('#st-log .st-working') }; });
  ok(e.bad && e.t.length > 5 && e.before === 'Add a menu' && !e.work, 'the reason, under the request, instead of a working line that never ends', e);
}

section('Only a chat: bubbles, plain replies, and a small line when something is wrong');
{
  await page.evaluate(async () => { _studioRenderArtifacts(); });
  for (let i = 0; i < 300; i++) { if (await page.evaluate(() => { const n = document.querySelector('#st-log .st-notes'); return n && n.dataset.checked; })) break; await page.waitForTimeout(100); }
  const v = await page.evaluate(() => {
    const kids = [...document.querySelectorAll('#st-log > *')].map(x => x.className);
    const cs = (sel) => { const e = document.querySelector('#st-log ' + sel); if (!e) return null; const c = getComputedStyle(e); return { radius: parseFloat(c.borderTopLeftRadius), border: parseFloat(c.borderTopWidth), bg: c.backgroundColor, color: c.color, size: parseFloat(c.fontSize) }; };
    return { kids, details: document.querySelectorAll('#st-log details, #st-log .st-sys').length, notes: [...document.querySelectorAll('#st-log .st-notes .st-note-bad')].map(x => x.textContent),
             undo: document.querySelectorAll('#st-log .st-undo').length, u: cs('.st-u'), said: cs('.st-said'), note: cs('.st-note-bad') };
  });
  ok(v.details === 0 && v.kids.every(c => /^st-(u|said|notes|undo|note\b)/.test(c)), 'nothing but requests, replies, notes and Undo', v.kids);
  ok(v.notes.length === 1 && /^Accessibility: 1 image\(s\) without alt text; the page does not say its language\.$/.test(v.notes[0]), 'the one thing wrong (an image with no alt text, a page with no language) is one small line', v.notes);
  ok(v.undo === 1, 'Undo is there once, under the newest reply', v.undo);
  ok(v.u.radius >= 16 && v.u.border === 0, 'a request is a rounded bubble with no border', v.u);
  ok(v.said.bg === 'rgba(0, 0, 0, 0)' && v.said.border === 0 && v.said.color === 'rgb(255, 255, 255)', 'a reply is plain white text with no box', v.said);
  ok(v.note.size < v.said.size, 'and a note is smaller than the reply', [v.note.size, v.said.size]);
}

section('A finished design saved with no record of its versions');
{
  const r = await page.evaluate((html) => { const a = _studioNewArtifact('Menu', 'page', 'A menu page'); a.html = html; delete a.history; _stRedrawLog(); const k = [...document.querySelectorAll('#st-log > *')];
    const made = k.map(x => x.className + ': ' + x.textContent); a.html = ''; document.getElementById('studio-status').textContent = ''; const last = () => { const l = document.querySelector('#st-log > :last-child'); return { t: l.textContent, making: l.classList.contains('st-working') }; };
    _stRedrawLog(); const left = last(); _STUDIO_RUN.set(a.id, { ask: 'A menu page' }); _stRedrawLog(); const now = last(); _STUDIO_RUN.delete(a.id); return { made, now, left }; }, D);
  ok(/^st-u: A menu page$/.test(r.made[0]) && /^st-said/.test(r.made[1]) && !r.made.some(x => /Designing|st-working/.test(x)), 'is not said to be in the making: its request, and what was made', r.made);
  ok(r.now.making && r.now.t === 'Designing…', 'one that is being made is', r.now);
  ok(!r.left.making && /^That did not go through/.test(r.left.t), 'and one with no page that nothing is making is said not to have gone through, instead of being made for ever', r.left);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('studio-reads-like-a-chat') > 0) process.exitCode = 1;
done();
