/* STUDIO READS LIKE A CHAT (owner, Dec 12: "it should just be like you and a
   chat - you see that it's working, then the preview changes at the end").
     · a request shows in the conversation at once, with "Working on it…"
       under it, until the new version arrives - or the reason it did not;
     · AMV answers in a sentence about what it changed (asked of the model,
       taken from outside the code, shown as text);
     · a version's actions and checks sit behind its version line, whose
       label says only how many things need a look;
     · a fold somebody opened stays open when the transcript redraws. */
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
  ok(/one or two short, plain sentences to the person saying what you changed/.test(await page.evaluate(() => window.__sys)), 'AMV is asked to say what it changed');
  await page.evaluate((html) => window.__answer('I made the name <b>bolder</b>.\n```html\n' + html.replace('<h1>', '<h1 style="font-weight:900">') + '\n```'), D);
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => ({ said: [...document.querySelectorAll('#st-log .st-said')].map(x => x.textContent), b: document.querySelectorAll('#st-log .st-said b').length, work: !!document.querySelector('#st-log .st-working'), n: _studioActive().history.length, kept: _studioActive().history[1].said }));
  ok(r.n === 2 && JSON.stringify(r.said) === '["I made the name <b>bolder</b>."]' && r.b === 0 && !r.work, 'its sentence is the reply, as text, and the working line is gone', r);
  ok(r.kept === 'I made the name <b>bolder</b>.', 'and it is kept with the version', r.kept);
}

section('A request that fails says why, in place of working');
{
  await page.evaluate(() => { window.aiComplete = async () => { throw Object.assign(new Error('The engine is busy. Try again in a minute.'), {}); }; });
  await send('Add a menu');
  await page.waitForTimeout(500);
  const e = await page.evaluate(() => ({ t: (document.querySelector('#st-log .st-working') || {}).textContent || '', err: !!document.querySelector('#st-log .st-working-err') }));
  ok(e.err && e.t.length > 5 && e.t !== 'Working on it…', 'the reason, marked, instead of a working line that never ends', e);
}

section('The version line is quiet, and counts what needs a look');
{
  await page.evaluate(async () => { _studioRenderArtifacts(); });
  for (let i = 0; i < 150; i++) { if (await page.evaluate(() => { const a = document.getElementById('st-a11y'); return a && !/Checking/.test(a.textContent); })) break; await page.waitForTimeout(100); }
  await page.waitForTimeout(300);
  const v = await page.evaluate(() => { const last = [...document.querySelectorAll('#st-log .st-sys')].filter(x => x.querySelector('details.st-fold')).pop(); const f = last.querySelector('details.st-fold'); return { open: f.open, sum: f.querySelector('summary').textContent, warn: f.querySelector('summary').classList.contains('st-fold-warn'), hasChecks: !!f.querySelector('#st-fit') && !!f.querySelector('.st-tocode') }; });
  ok(!v.open && v.hasChecks, 'actions and checks are behind the line, closed', v);
  ok(/^\d+ things? to look at$/.test(v.sum) && v.warn, 'and its label only counts what needs a look (here: the image has no alt text, the page no language)', v.sum);
  await page.evaluate(() => { [...document.querySelectorAll('#st-log .st-sys')].filter(x => x.querySelector('details.st-fold')).pop().querySelector('.st-v').click(); });
  await page.evaluate(() => _studioRenderArtifacts());
  ok(await page.evaluate(() => [...document.querySelectorAll('#st-log .st-sys')].filter(x => x.querySelector('details.st-fold')).pop().querySelector('details.st-fold').open), 'pressing the version line opens it, and it stays open through a redraw');
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('studio-reads-like-a-chat') > 0) process.exitCode = 1;
done();
