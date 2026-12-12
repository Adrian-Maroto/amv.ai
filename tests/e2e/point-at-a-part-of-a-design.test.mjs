/* POINT AT A PART OF A DESIGN (Dec 11; the leading design tool lets you
   comment on an element). In Studio, the change box's Point button outlines
   what the pointer is over in the preview; a click names that part - as
   text - and the next request is about it: "On the heading “Pricing”: …".
   Only Studio's own preview frame can name a part. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const DESIGN = '<!doctype html><html><body style="margin:0;font-family:system-ui"><header><h1>Brew &amp; Co.</h1></header><main><section><h2 id="p">Pricing</h2><p>Three plans.</p></section></main></body></html>';
const app = await bootApp({ viewport: { width: 1440, height: 900 } });
const { page, errors } = app;
await page.evaluate(async (html) => {
  document.getElementById('cookie-consent-banner')?.remove();
  setTab('studio'); for (let i = 0; i < 80 && !window._wsStudioTx; i++) await new Promise(x => setTimeout(x, 100));
  const a = _studioNewArtifact('Coffee page', 'page', 'A coffee page'); _studioSetHTML(html, 'A coffee page', a);
  _studioShowCanvas('x'); _studioRenderPreview(html);
  await new Promise(x => setTimeout(x, 800));
}, DESIGN);
const frame = page.frameLocator('#studio-frame');
await frame.locator('#p').waitFor({ timeout: 10000 });

section('Pointing names the part, as text');
{
  await page.click('#st-aim');
  const pressed = await page.evaluate(() => document.getElementById('st-aim').getAttribute('aria-pressed'));
  ok(pressed === 'true', 'the Point button says it is on', pressed);
  await frame.locator('#p').hover();
  const outlined = await frame.locator('#p').evaluate(e => e.style.outline);
  ok(/solid/.test(outlined) && /2px/.test(outlined), 'the part under the pointer is outlined in the preview', outlined);
  await frame.locator('#p').click();
  await page.waitForTimeout(200);
  const r = await page.evaluate(() => ({ chip: document.getElementById('st-chip').textContent, hidden: document.getElementById('st-chip').hidden,
    pressed: document.getElementById('st-aim').getAttribute('aria-pressed'), focus: document.activeElement.id }));
  ok(!r.hidden && /Changing the heading “Pricing”/.test(r.chip), 'a chip says which part', r.chip);
  ok(r.pressed === 'false' && r.focus === 'studio-refine', 'pointing ends, and the box is ready for what to change', r);
  const after = await frame.locator('#p').evaluate(e => e.style.outline);
  ok(!after, 'and the outline is gone from the design', after);
}

section('Pointing works from the keyboard too (Dec 12, research F052)');
{
  await page.evaluate(() => { const x = document.querySelector('.st-chip-x'); if (x) x.click(); });
  await page.focus('#st-aim');
  await page.keyboard.press('Enter');
  ok(await page.evaluate(() => document.getElementById('st-aim').getAttribute('aria-pressed')) === 'true', 'Enter on Point turns it on');
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(150);
  const first = await page.evaluate(() => document.getElementById('st-chip').textContent);
  ok(/Pointing at the header/.test(first) && /Arrows move, Enter chooses/.test(first), 'the first arrow points at the first part, and says how to go on', first);
  for (const k of ['ArrowDown', 'ArrowDown']) { await page.keyboard.press(k); await page.waitForTimeout(80); }
  const third = await page.evaluate(() => document.getElementById('st-chip').textContent);
  ok(/Pointing at the section/.test(third), 'arrows walk the parts in order', third);
  /* The third part is <main>, then <section> inside it, then the heading. */
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(100);
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(100);
  const inside = await page.evaluate(() => document.getElementById('st-chip').textContent);
  ok(/the heading “Pricing”/.test(inside), 'Right goes into the part', inside);
  const outlined = await frame.locator('#p').evaluate(e => e.style.outline);
  ok(/2px/.test(outlined), 'and outlines it in the design', outlined);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  const r = await page.evaluate(() => ({ chip: document.getElementById('st-chip').textContent, pressed: document.getElementById('st-aim').getAttribute('aria-pressed') }));
  ok(/Changing the heading “Pricing”/.test(r.chip) && r.pressed === 'false', 'Enter chooses it, exactly as a click does', r);
  await page.focus('#st-aim'); await page.keyboard.press('Enter'); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(100);
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  const esc = await page.evaluate(() => ({ pressed: document.getElementById('st-aim').getAttribute('aria-pressed'), chip: document.getElementById('st-chip').textContent }));
  ok(esc.pressed === 'false' && /Changing the heading “Pricing”/.test(esc.chip), 'Escape stops, and keeps the part already chosen', esc);
}

section('The request is about that part');
{
  const r = await page.evaluate(async () => {
    let prompt = ''; window.aiComplete = async (p) => { prompt = p; return '```html\n<h1>new</h1>\n```'; };
    const ta = document.getElementById('studio-refine'); ta.value = 'make it bigger';
    ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    for (let i = 0; i < 40 && !/new/.test(_studioActive().html); i++) await new Promise(x => setTimeout(x, 50));
    return { last: [...document.querySelectorAll('#st-log .st-u')].pop().textContent, inPrompt: /On the heading “Pricing”: make it bigger/.test(prompt), chip: document.getElementById('st-chip').hidden };
  });
  ok(r.last === 'On the heading “Pricing”: make it bigger', 'the transcript shows the request with its part', r.last);
  ok(r.inPrompt, 'and that is what AMV is asked', r.inPrompt);
  ok(r.chip, 'the chip clears once it is used', r.chip);
}

section('Escape stops pointing; nothing else can name a part');
{
  await page.click('#st-aim');
  await page.waitForTimeout(200);
  await frame.locator('h1').hover();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  const r = await page.evaluate(() => document.getElementById('st-aim').getAttribute('aria-pressed'));
  const still = await frame.locator('body').evaluate(() => document.documentElement.style.cursor);
  await frame.locator('h1').hover();
  const lit = await frame.locator('h1').evaluate(e => e.style.outline);
  ok(r === 'false' && !still && !lit, 'Escape stops pointing, in AMV and in the design', { r, still, lit });
  const forged = await page.evaluate(async () => {
    window.postMessage({ __amv: 'preview-pick', tag: 'h1', text: 'forged', path: 'x' }, '*');
    await new Promise(x => setTimeout(x, 150));
    return document.getElementById('st-chip').textContent;
  });
  ok(!/forged/.test(forged), 'a message from anywhere but the preview frame is ignored', forged);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('point-at-a-part-of-a-design') > 0) process.exitCode = 1;
done();
