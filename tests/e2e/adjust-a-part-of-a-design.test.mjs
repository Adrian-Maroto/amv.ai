/* ADJUST A PART OF A DESIGN (Dec 12; the leading design tool generates
   sliders for a design). Studio's Adjust button lets a part of the preview be
   chosen; sliders for its spacing, corners and text size and pickers for its
   colours change it live, Keep writes only what was moved into the design's
   own HTML as a new version, and Put back leaves the design as it was. A part
   a script drew is refused - the design is never guessed at. Only Studio's
   own preview can name a part. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const DESIGN = '<!doctype html><html><body style="margin:0;font-family:system-ui"><main><section><h2 id="p" style="margin:0">Pricing</h2><a id="b" href="#" style="display:inline-block;padding:10px;border-radius:4px;background:#222222;color:#ffffff">Buy now</a><p id="s">Original words</p></section></main><script>document.getElementById("s").textContent="Rewritten by script"</script></body></html>';
const app = await bootApp({ viewport: { width: 1440, height: 900 } });
const { page, errors } = app;
await page.evaluate(async (html) => {
  document.getElementById('cookie-consent-banner')?.remove();
  setTab('studio'); for (let i = 0; i < 80 && !window._wsStudioTx; i++) await new Promise(x => setTimeout(x, 100));
  const a = _studioNewArtifact('Shop page', 'page', 'A shop page'); _studioSetHTML(html, 'A shop page', a);
  _studioShowCanvas('x'); _studioRenderPreview(html);
  await new Promise(x => setTimeout(x, 800));
}, DESIGN);
const frame = () => page.frameLocator('#studio-frame');
await frame().locator('#b').waitFor({ timeout: 10000 });
const setRange = (prop, v) => page.evaluate(([p, v]) => { const i = document.querySelector('#st-tune input[data-prop="' + p + '"]'); i.value = String(v); i.dispatchEvent(new Event('input', { bubbles: true })); }, [prop, v]);
const setColour = (prop, v) => page.evaluate(([p, v]) => { const i = document.querySelector('#st-tune input[data-prop="' + p + '"]'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, [prop, v]);

section('Choosing a part shows its own values');
{
  await page.click('#st-tune-b');
  ok(await page.evaluate(() => document.getElementById('st-tune-b').getAttribute('aria-pressed')) === 'true', 'the Adjust button says it is on');
  await frame().locator('#b').click();
  await page.waitForSelector('#st-tune', { timeout: 3000 });
  const r = await page.evaluate(() => { const q = (p) => document.querySelector('#st-tune input[data-prop="' + p + '"]').value; return { head: document.querySelector('.st-tune-h').textContent, pad: q('padding'), rad: q('border-radius'), bg: q('background-color'), col: q('color'), pressed: document.getElementById('st-tune-b').getAttribute('aria-pressed') }; });
  ok(/Buy now/.test(r.head), 'the panel names the part chosen', r.head);
  ok(r.pad === '10' && r.rad === '4' && r.bg === '#222222' && r.col === '#ffffff', 'the sliders start at what the part already has', r);
  ok(r.pressed === 'false', 'choosing ends pointing', r.pressed);
}

section('A move shows live; Put back leaves the design as it was');
{
  const before = await page.evaluate(() => ({ html: _studioActive().html, v: _studioActive().history.length }));
  await setRange('border-radius', 20);
  await page.waitForTimeout(200);
  const live = await frame().locator('#b').evaluate(e => getComputedStyle(e).borderTopLeftRadius);
  ok(live === '20px', 'the preview shows the new corners straight away', live);
  await page.click('#st-tune-back');
  await page.waitForTimeout(200);
  const after = await page.evaluate(() => ({ html: _studioActive().html, v: _studioActive().history.length, open: !!document.getElementById('st-tune') }));
  const back = await frame().locator('#b').evaluate(e => getComputedStyle(e).borderTopLeftRadius);
  ok(after.html === before.html && after.v === before.v && !after.open, 'the design and its versions are untouched', after);
  ok(back === '4px', 'and the preview is back as it was', back);
}

section('Keep writes only what was moved, as a new version');
{
  await page.click('#st-tune-b');
  await frame().locator('#b').click();
  await page.waitForSelector('#st-tune');
  await setRange('padding', 24);
  await setColour('background-color', '#0a7d4f');
  await page.click('#st-tune-keep');
  await page.waitForTimeout(600);
  const r = await page.evaluate(() => { const a = _studioActive(); return { html: a.html, v: a.history.length, last: [...document.querySelectorAll('#st-log .st-u')].pop().textContent, open: !!document.getElementById('st-tune') }; });
  const tag = (/<a id="b"[^>]*>/.exec(r.html) || [''])[0];
  ok(/padding: 24px/.test(tag) && /background(-color)?: (rgb\(10, 125, 79\)|#0a7d4f)/.test(tag), 'the design’s own HTML has the new spacing and colour', tag);
  ok(/border-radius: 4px/.test(tag) && /color: (rgb\(255, 255, 255\)|#ffffff)/.test(tag), 'and what was not moved is as it was', tag);
  ok(/<!doctype html>/i.test(r.html) && /<h2 id="p" style="margin:0">Pricing<\/h2>/.test(r.html), 'the rest of the design is untouched', null);
  ok(r.v === 2 && /^Adjusted /.test(r.last) && /Buy now/.test(r.last) && !r.open, 'kept as a new version, said in the transcript', r.last);
  await frame().locator('#b').waitFor();
  const shown = await frame().locator('#b').evaluate(e => getComputedStyle(e).paddingTop);
  ok(shown === '24px', 'and the preview shows it', shown);
}

section('A part a script rewrote is not adjusted');
{
  const before = await page.evaluate(() => _studioActive().html);
  await page.click('#st-tune-b');
  await frame().locator('#s').click();
  await page.waitForSelector('#st-tune');
  await setRange('font-size', 40);
  await page.click('#st-tune-keep');
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => ({ html: _studioActive().html, toasts: [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' | ') }));
  ok(r.html === before && /drawn by the design’s own script/.test(r.toasts), 'the HTML is unchanged, and it says to ask AMV instead', r.toasts);
}

section('Escape closes it; only Studio’s preview can name a part');
{
  await page.click('#st-tune-b');
  await frame().locator('#p').click();
  await page.waitForSelector('#st-tune');
  await setRange('font-size', 60);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  const size = await frame().locator('#p').evaluate(e => getComputedStyle(e).fontSize);
  ok(!(await page.evaluate(() => !!document.getElementById('st-tune'))) && size !== '60px', 'Escape closes the panel and puts the preview back', size);
  await page.evaluate(async () => { window.postMessage({ __amv: 'preview-tune', tag: 'h2', text: 'Pricing', tc: 'Pricing', path: 'main:nth-of-type(1) > section:nth-of-type(1) > h2:nth-of-type(1)', pad: 0, rad: 0, size: 20 }, '*'); await new Promise(x => setTimeout(x, 200)); });
  ok(!(await page.evaluate(() => !!document.getElementById('st-tune'))), 'a message from anywhere else opens nothing');
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('adjust-a-part-of-a-design') > 0) process.exitCode = 1;
done();
