/* AN OLD CHECK NEVER SPEAKS FOR A NEW VERSION (security scenario SEC-T038:
   "an old passing result exists; a new failing revision is requested - the
   old evidence is not attached as current").

   Studio's checks of a version were kept under "design, number of
   versions, length of its markup". History is capped at thirty, so from the
   thirtieth version on the number stopped changing - and a change that kept
   the length, one colour for another, was shown the previous version's
   all-clear. Here: thirty readable versions, then a thirty-first of exactly
   the same length whose text cannot be read. Its own check must say so. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const page0 = (color, n) => '<!doctype html><html lang="en"><head><title>Notes</title></head><body style="background:#ffffff;margin:24px;font-family:sans-serif"><main><h1 style="color:' + color + '">Field notes ' + String(n).padStart(2, '0') + '</h1><p style="color:' + color + '">Open every day from eight.</p></main></body></html>';

const app = await bootApp({ viewport: { width: 1440, height: 900 } });
const { page, errors } = app;
const notesNow = () => page.evaluate(async () => {
  for (let i = 0; i < 300; i++) { const n = document.querySelector('#st-log .st-notes'); if (n && n.dataset.checked) break; await new Promise(x => setTimeout(x, 100)); }
  return [...document.querySelectorAll('#st-log .st-notes .st-note-bad')].map(x => x.textContent);
});

await page.evaluate(async () => {
  document.getElementById('cookie-consent-banner')?.remove();
  setTab('studio'); for (let i = 0; i < 80 && !window._wsStudioTx; i++) await new Promise(x => setTimeout(x, 100));
  window.__a = _studioNewArtifact('Notes', 'page', 'Field notes');
});

section('Thirty readable versions: nothing to say');
{
  await page.evaluate(async (pages) => {
    pages.forEach((h, i) => _studioSetHTML(h, 'version ' + (i + 1), window.__a));
    _studioShowCanvas('x'); _studioRenderPreview(window.__a.html); _studioRenderArtifacts();
  }, Array.from({ length: 30 }, (_, i) => page0('#111111', 30)));
  const n = await notesNow();
  const st = await page.evaluate(() => window.__a.history.length);
  ok(st === 30, 'the design holds thirty versions, the most it keeps', st);
  ok(!n.some(t => /too faint/.test(t)), 'and the newest reads fine, so nothing is said', n);
}

section('A thirty-first of the same length that cannot be read is said to be so');
{
  const bad = page0('#fefefe', 30);
  const good = await page.evaluate(() => window.__a.html);
  ok(bad.length === good.length && bad !== good, 'the new version is the same length, one colour changed', [bad.length, good.length]);
  await page.evaluate(async (h) => { _studioSetHTML(h, 'make the text lighter', window.__a); _studioRenderPreview(h); _studioRenderArtifacts(); }, bad);
  const n = await notesNow();
  ok(await page.evaluate(() => window.__a.history.length) === 30, 'still thirty kept, so the count alone cannot tell the versions apart');
  ok(n.some(t => /too faint to read/.test(t)), 'its own check speaks: the text is too faint - not the last version’s all-clear', n);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('an-old-check-never-speaks-for-a-new-version') > 0) process.exitCode = 1;
done();
