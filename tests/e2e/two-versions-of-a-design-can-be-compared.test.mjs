/* TWO VERSIONS OF A DESIGN CAN BE COMPARED (Dec 12; research register F073:
   "visual or source diff of designs"). Each version after the first has
   Compare on its line in Studio's transcript; it opens against the version
   before it and shows:
     · which parts of the page changed, by name;
     · how many source lines were added and removed, and the lines themselves,
       with a little context - even for a design written on one long line;
     · the source as text, never as markup. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const SHOTS = process.env.AMV_SHOTS || '';
const V1 = '<!doctype html><html><body><header><h1>Brew</h1></header><main><p>Fresh daily.</p></main><footer>Made in Lisbon</footer></body></html>';
const V2 = '<!doctype html><html><body><header><h1>Brew &amp; Co.</h1></header><main><p>Fresh daily.</p></main><footer>Made in Porto <img src=x onerror="window.__owned=1"></footer></body></html>';
const app = await bootApp({ viewport: { width: 1440, height: 900 } });
const { page, errors } = app;
await page.evaluate(async ([v1, v2]) => {
  document.getElementById('cookie-consent-banner')?.remove();
  setTab('studio'); for (let i = 0; i < 80 && !window._wsStudioTx; i++) await new Promise(x => setTimeout(x, 100));
  const a = _studioNewArtifact('Coffee page', 'page', 'A coffee page'); _studioSetHTML(v1, 'A coffee page', a); _studioSetHTML(v2, 'Rename it', a);
  _studioShowCanvas('x'); _studioRenderPreview(v2); _studioRenderArtifacts();
  await new Promise(x => setTimeout(x, 500));
}, [V1, V2]);

section('Compare is offered from the second version on');
{
  const r = await page.evaluate(() => [...document.querySelectorAll('#st-log .st-sys')].map(l => !!l.querySelector('.st-cmp')));
  ok(JSON.stringify(r) === '[false,true]', 'not on the first version, on the second', r);
  const label = await page.evaluate(() => document.querySelector('#st-log .st-cmp').getAttribute('aria-label'));
  ok(label === 'Compare version 2 with version 1', 'and it says which two it compares', label);
}

section('It names the parts that changed and shows the lines');
{
  await page.focus('#st-log .st-cmp');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#ovr .st-diff');
  const s = await page.evaluate(() => {
    const o = document.getElementById('ovr');
    return { title: o.querySelector('h2').textContent, sub: o.querySelector('.ob-sub').textContent, n: o.querySelector('.st-cmp-n').textContent,
      add: [...o.querySelectorAll('.st-d-add code')].map(c => c.textContent), del: [...o.querySelectorAll('.st-d-del code')].map(c => c.textContent),
      ctx: o.querySelectorAll('.st-d-ctx').length, imgs: o.querySelectorAll('img').length, owned: !!window.__owned };
  });
  ok(s.title === 'Version 2 against version 1', 'the dialog says which versions', s.title);
  ok(s.sub === 'Changed: the header “Brew & Co.”, the footer “Made in Porto”.', 'the header and the footer are named, the unchanged main is not', s.sub);
  ok(s.n === '3 lines added, 2 removed', 'counted (the new footer splits at its picture into two lines)', s.n);
  ok(JSON.stringify(s.del) === JSON.stringify(['<h1>Brew</h1>', '<footer>Made in Lisbon</footer>']) && s.add.includes('<h1>Brew &amp; Co.</h1>'), 'line by line, though the design was one long line', s);
  ok(s.ctx >= 2, 'with the lines around them for context', s.ctx);
  const order = await page.evaluate(() => [...document.querySelectorAll('#ovr .st-diff li')].map(l => l.className).filter(c => c !== 'st-d-ctx').slice(0, 2).join());
  ok(order === 'st-d-del,st-d-add', 'what was removed comes before what replaced it', order);
  ok(s.imgs === 0 && !s.owned, 'and the source is shown as text - its markup does not run', s);
  if (SHOTS) for (const [n, light, vw] of [['light', true, 1440], ['dark', false, 1440], ['phone', false, 390]]) {
    await page.setViewportSize({ width: vw, height: 900 });
    await page.evaluate((l) => document.body.classList.toggle('light', l), light);
    await page.waitForTimeout(300);
    await page.screenshot({ path: SHOTS + '/cmp-' + n + '.png' });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.keyboard.press('Escape');
  await page.click('#ghp-x').catch(() => {});
  await page.waitForTimeout(200);
  ok(await page.evaluate(() => !document.querySelector('#ovr .st-diff')), 'it closes');
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('two-versions-of-a-design-can-be-compared') > 0) process.exitCode = 1;
done();
