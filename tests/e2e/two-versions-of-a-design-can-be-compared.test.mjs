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

/* Since Dec 12 Studio reads like a chat: a version's actions and checks sit
   behind its version line, which a person presses to open - and so does this
   test, before a click. */
{ const openFolds = () => page.evaluate(() => document.querySelectorAll('#st-log details.st-fold:not([open])').forEach(d => { d.open = true; }));
  for (const k of ['click', 'focus']) { const f = page[k].bind(page); page[k] = async (...a) => { await openFolds(); return f(...a); }; }
  const proto = Object.getPrototypeOf(page.locator('body'));
  if (!proto.__amvFolds) { proto.__amvFolds = true; const c = proto.click; proto.click = async function (...a) { await this.page().evaluate(() => document.querySelectorAll('#st-log details.st-fold:not([open])').forEach(d => { d.open = true; })); return c.apply(this, a); }; } }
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
  const figs = await page.evaluate(() => [...document.querySelectorAll('#ovr .st-cmp-fig figcaption')].map(f => f.textContent));
  ok(JSON.stringify(figs) === '["Version 1","Version 2"]', 'both versions are shown side by side, named', figs);
  await page.waitForTimeout(800);
  const heads = [];
  for (const fr of page.frames()) { try { const t = await fr.evaluate(() => { const h = document.querySelector('h1'); return h && document.querySelector('footer') ? h.textContent : null; }); if (t && fr !== page.mainFrame()) heads.push(t); } catch (e) {} }
  ok(heads.includes('Brew') && heads.includes('Brew & Co.'), 'each preview draws its own version, live', heads);
  ok(await page.evaluate(() => [...document.querySelectorAll('#ovr .st-cmp-frame')].every(f => f.getAttribute('sandbox') === 'allow-scripts')), 'in the same sandbox as every preview');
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

section('Two designs can be compared too');
{
  await page.evaluate(async () => {
    const b = _studioNewArtifact('Tea page', 'page', 'A tea page'); _studioSetHTML('<!doctype html><html><body><header><h1>Leaf</h1></header><main><p>Fresh daily.</p></main></body></html>', 'A tea page', b);
    _studioRenderArtifacts(); await new Promise(x => setTimeout(x, 400));
  });
  const btn = page.locator('#st-log .st-cmp-other');
  ok(await btn.count() === 1, '"Compare with another design" is offered once there is another', await btn.count());
  await btn.click();
  await page.locator('#ovr .st-cmp-opt', { hasText: 'Coffee page' }).click();
  await page.waitForSelector('#ovr .st-diff');
  const s2 = await page.evaluate(() => ({ title: document.querySelector('#ovr h2').textContent, figs: [...document.querySelectorAll('#ovr .st-cmp-fig figcaption')].map(f => f.textContent), sub: document.querySelector('#ovr .ob-sub').textContent }));
  ok(s2.title === 'Tea page against Coffee page' && JSON.stringify(s2.figs) === '["Coffee page","Tea page"]', 'named by design, side by side', s2);
  ok(/Changed: the header “Leaf”/.test(s2.sub), 'and what differs is named the same way', s2.sub);
  await page.click('#ghp-x').catch(() => {});
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('two-versions-of-a-design-can-be-compared') > 0) process.exitCode = 1;
done();
