/* A DESIGN'S LAYERS CAN BE MOVED AND HIDDEN (Dec 12; research register
   F066). "Layers" on the version line outlines the design's parts two levels
   deep, from its own source. Moving a part among its siblings or hiding it
   makes a new version named for what changed, the preview follows, and the
   outline redraws from the new source; the first and last part cannot move
   past the ends. Names are drawn as text. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const SHOTS = process.env.AMV_SHOTS || '';
const DESIGN = '<!doctype html><html lang="en"><body><header><h1>Brew &amp; Co.</h1><nav><a href="#m">Menu</a></nav></header><main><section id="m"><h2>Menu</h2></section><section><h2>Hours &lt;b&gt;</h2></section></main><footer>Lisbon</footer><script>1</script></body></html>';
const app = await bootApp({ viewport: { width: 1440, height: 900 } });
const { page, errors } = app;

/* Since Dec 12 Studio reads like a chat: a version's actions and checks sit
   behind its version line, which a person presses to open - and so does this
   test, before a click. */
{ const openFolds = () => page.evaluate(() => document.querySelectorAll('#st-log details.st-fold:not([open])').forEach(d => { d.open = true; }));
  for (const k of ['click', 'focus']) { const f = page[k].bind(page); page[k] = async (...a) => { await openFolds(); return f(...a); }; }
  const proto = Object.getPrototypeOf(page.locator('body'));
  if (!proto.__amvFolds) { proto.__amvFolds = true; const c = proto.click; proto.click = async function (...a) { await this.page().evaluate(() => document.querySelectorAll('#st-log details.st-fold:not([open])').forEach(d => { d.open = true; })); return c.apply(this, a); }; } }
await page.evaluate(async (html) => {
  document.getElementById('cookie-consent-banner')?.remove();
  setTab('studio'); for (let i = 0; i < 80 && !window._wsStudioTx; i++) await new Promise(x => setTimeout(x, 100));
  const a = _studioNewArtifact('Coffee page', 'page', 'A coffee page'); _studioSetHTML(html, 'A coffee page', a);
  _studioShowCanvas('x'); _studioRenderPreview(html); _studioRenderArtifacts();
  await new Promise(x => setTimeout(x, 600));
}, DESIGN);
const rows = () => page.evaluate(() => [...document.querySelectorAll('#ovr .st-lay-row')].map(r => ({ n: r.querySelector('.st-lay-n').textContent, off: r.classList.contains('st-lay-off'), up: !r.querySelectorAll('.st-lay-b')[0].disabled, down: !r.querySelectorAll('.st-lay-b')[1].disabled })));
const order = () => page.evaluate(() => [...new DOMParser().parseFromString(_studioActive().html, 'text/html').body.children].map(e => e.tagName.toLowerCase()).join(','));

section('The outline is the design, two levels deep, without scripts');
{
  await page.click('#st-log .st-lay-open');
  await page.waitForSelector('#ovr .st-lay-row');
  const r = await rows();
  ok(JSON.stringify(r.map(x => x.n)) === JSON.stringify(['the header “Brew & Co. Menu”', 'the heading “Brew & Co.”', 'the menu “Menu”', 'the section “Menu Hours <b>”', 'the section “Menu”', 'the section “Hours <b>”', 'the footer “Lisbon”']), 'every part, in order, no script', r.map(x => x.n));
  ok(!r[0].up && r[0].down && r[6].up && !r[6].down, 'the first cannot move up, the last cannot move down', [r[0], r[6]]);
  ok(await page.evaluate(() => document.querySelectorAll('#ovr .st-lay b').length) === 0, 'names are text');
  if (SHOTS) for (const [n, light, vw] of [['light', true, 1440], ['dark', false, 1440], ['phone', false, 390]]) {
    await page.setViewportSize({ width: vw, height: 900 }); await page.evaluate((l) => document.body.classList.toggle('light', l), light); await page.waitForTimeout(250);
    await page.screenshot({ path: SHOTS + '/layers-' + n + '.png' });
  }
  await page.setViewportSize({ width: 1440, height: 900 }); await page.evaluate(() => document.body.classList.remove('light'));
}

section('Moving a part makes a new version named for it');
{
  await page.click('#ovr .st-lay-row:nth-child(7) .st-lay-b:nth-of-type(1)');
  await page.waitForTimeout(300);
  ok(await order() === 'header,footer,main,script', 'the footer moved above main in the source', await order());
  const v = await page.evaluate(() => ({ n: _studioActive().history.length, brief: _studioActive().history[1].brief, doc: /^<!doctype html>/i.test(_studioActive().html) }));
  ok(v.n === 2 && v.brief === 'Moved the footer “Lisbon” up' && v.doc, 'version 2, named, still a whole page', v);
  ok((await rows())[3].n === 'the footer “Lisbon”', 'and the outline redrew from the new source', (await rows()).map(x => x.n));
  const seen = await page.frameLocator('#studio-frame').locator('footer').evaluate(f => f.nextElementSibling && f.nextElementSibling.tagName);
  ok(seen === 'MAIN', 'the preview follows', seen);
}

section('Hiding and showing');
{
  await page.click('#ovr .st-lay-row:nth-child(3) .st-lay-b:nth-of-type(3)');
  await page.waitForTimeout(300);
  const r = await rows();
  ok(r[2].off && /<nav hidden="">/.test(await page.evaluate(() => _studioActive().html)), 'the menu is hidden in the source and shown struck through', r[2]);
  ok(await page.evaluate(() => _studioActive().history[2].brief) === 'Hid the menu “Menu”', 'a version of its own');
  await page.click('#ovr .st-lay-row:nth-child(3) .st-lay-b:nth-of-type(3)');
  await page.waitForTimeout(300);
  ok(!(await rows())[2].off && await page.evaluate(() => _studioActive().history[3].brief) === 'Showed the menu “Menu”', 'and shown again, as another version');
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-designs-layers-can-be-moved-and-hidden') > 0) process.exitCode = 1;
done();
