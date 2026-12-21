/* EDIT A DESIGN'S TEXT IN PLACE (Dec 11; the leading design tool lets you
   click into a design and type). Studio's Edit text button makes plain text
   in the preview editable; Enter keeps the change, which is written into the
   design's own HTML as a new version, and Escape puts the old text back.
   Text a script drew, or an element holding more than text, is refused - the
   design is never guessed at. Only Studio's own preview can send an edit. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const DESIGN = '<!doctype html><html><body style="margin:0;font-family:system-ui"><header><h1 id="t">Brew &amp; Co.</h1></header><main><section><h2 id="p">Pricing</h2><p id="m">Three <b>simple</b> plans.</p><div id="js"></div><p id="s">Original words</p></section></main><script>document.getElementById("js").innerHTML="<span id=\\"d\\">Drawn by script</span>";document.getElementById("s").textContent="Rewritten by script"</script></body></html>';
const app = await bootApp({ viewport: { width: 1440, height: 900 } });
const { page, errors } = app;
await page.evaluate(async (html) => {
  document.getElementById('cookie-consent-banner')?.remove();
  setTab('studio'); for (let i = 0; i < 80 && !window._wsStudioTx; i++) await new Promise(x => setTimeout(x, 100));
  const a = _studioNewArtifact('Coffee page', 'page', 'A coffee page'); _studioSetHTML(html, 'A coffee page', a);
  _studioShowCanvas('x'); _studioRenderPreview(html);
  await new Promise(x => setTimeout(x, 800));
}, DESIGN);
const frame = () => page.frameLocator('#studio-frame');
await frame().locator('#p').waitFor({ timeout: 10000 });

section('Plain text changes in place and becomes a version');
{
  await page.click('#st-edit');
  ok(await page.evaluate(() => document.getElementById('st-edit').getAttribute('aria-pressed')) === 'true', 'the Edit text button says it is on');
  await frame().locator('#p').click();
  await page.keyboard.press('Control+A').catch(() => {});
  await frame().locator('#p').evaluate(e => { e.textContent = ''; });
  await page.keyboard.type('Plans and prices');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  const r = await page.evaluate(() => { const a = _studioActive(); return { html: a.html, versions: a.history.length, last: [...document.querySelectorAll('#st-log .st-u')].pop().textContent }; });
  ok(/<h2 id="p">Plans and prices<\/h2>/.test(r.html), 'the design’s own HTML now says it', r.html.slice(0, 200));
  ok(/<!doctype html>/i.test(r.html) && /<b>simple<\/b>/.test(r.html), 'and everything else in it is as it was', null);
  ok(r.versions === 2 && r.last === 'Edited the text “Plans and prices”', 'kept as a new version, said in the transcript', r);
  await frame().locator('#p').waitFor();
  const shown = await frame().locator('#p').textContent();
  ok(shown === 'Plans and prices', 'and the preview shows it', shown);
  ok(await page.evaluate(() => document.getElementById('st-edit').getAttribute('aria-pressed')) === 'true', 'edit mode stays on for the next change');
}

section('Escape puts the old text back; what is not plain text is refused');
{
  await page.waitForTimeout(300);
  await frame().locator('#t').click();
  await page.keyboard.type(' extra');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  const t = await frame().locator('#t').textContent();
  const v = await page.evaluate(() => _studioActive().history.length);
  ok(t === 'Brew & Co.' && v === 2, 'Escape leaves the text and the design as they were', { t, v });
  await frame().locator('#m').click();
  await page.waitForTimeout(250);
  const toasts = await page.evaluate(() => [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' | '));
  ok(/Only plain text can be changed here/.test(toasts) && await frame().locator('#m').evaluate(e => e.isContentEditable === false), 'a paragraph with formatting inside is not opened for typing, and it says why', toasts);
}

section('Text drawn by the design’s own script is not written into its HTML');
{
  const before = await page.evaluate(() => _studioActive().html);
  await frame().locator('#d').click();
  await page.keyboard.type(' changed');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => ({ html: _studioActive().html, toasts: [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' | ') }));
  ok(r.html === before && /drawn by the design’s own script/.test(r.toasts), 'the HTML is unchanged, and it says to ask AMV instead', r.toasts);
}

section('Text a script rewrote is not written over what the HTML says');
{
  const before = await page.evaluate(() => _studioActive().html);
  await frame().locator('#s').click();
  await page.keyboard.type(' changed');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  const html = await page.evaluate(() => _studioActive().html);
  ok(html === before && /Original words/.test(html), 'the HTML still says what it said, since the text on screen was never in it', html.slice(-200));
}

section('Only Studio’s preview can send an edit');
{
  const before = await page.evaluate(() => _studioActive().html);
  await page.evaluate(async () => { window.postMessage({ __amv: 'preview-edit', path: 'main:nth-of-type(1) > section:nth-of-type(1) > h2:nth-of-type(1)', before: 'Plans and prices', after: 'forged' }, '*'); await new Promise(x => setTimeout(x, 200)); });
  ok(await page.evaluate((b) => _studioActive().html === b, before), 'a message from anywhere else changes nothing');
  await page.keyboard.press('Escape');
  /* The key can land in the design's own frame, which passes it on by message. */
  await page.waitForFunction(() => document.getElementById('st-edit').getAttribute('aria-pressed') === 'false', null, { timeout: 8000 }).catch(() => {});
  ok(await page.evaluate(() => document.getElementById('st-edit').getAttribute('aria-pressed')) === 'false', 'Escape in AMV turns edit mode off');
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('edit-a-designs-text-in-place') > 0) process.exitCode = 1;
done();
