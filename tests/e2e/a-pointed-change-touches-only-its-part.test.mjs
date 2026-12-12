/* A POINTED CHANGE TOUCHES ONLY ITS PART (Dec 12, research F054).

   In Studio, a request made after pointing at one part of a design is
   checked when the new version arrives: that part is set aside in the old
   and the new design, and what is left must be the same.
   - only that part changed: the version's line says so;
   - other parts changed too: it names them, and "Keep only that change"
     makes a new version that is the earlier design with just that part
     replaced - nothing else from the model's version, nothing lost;
   - the part itself did not change: it says that, not "done";
   - a request made without pointing is not checked, and claims nothing;
   - what a version was aimed at is kept with the design, past a reload. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const SHOTS = process.env.AMV_SHOTS || '';
const page0 = (h2, p, foot) => '<!doctype html><html><head><style>body{margin:0;font-family:system-ui}</style></head><body><header><h1>Brew &amp; Co.</h1></header><main><section><h2 id="p">' + h2 + '</h2><p>' + p + '</p></section></main><footer>' + foot + '</footer></body></html>';
const DESIGN = page0('Pricing', 'Three plans.', 'Made in Lisbon');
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
  _studioShowCanvas('x'); _studioRenderPreview(html);
  await new Promise(x => setTimeout(x, 800));
}, DESIGN);
const frame = page.frameLocator('#studio-frame');
await frame.locator('#p').waitFor({ timeout: 10000 });

/* Point at the heading (or not), ask, and the engine answers with `html`. */
async function ask(text, html, point){
  if (point) {
    await page.click('#st-aim');
    await frame.locator('#p').click();
    await page.waitForTimeout(200);
  }
  return page.evaluate(async ([text, html]) => {
    const n = _studioActive().history.length;
    window.aiComplete = async () => '```html\n' + html + '\n```';
    const ta = document.getElementById('studio-refine'); ta.value = text;
    ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    for (let i = 0; i < 60 && _studioActive().history.length === n; i++) await new Promise(x => setTimeout(x, 50));
    await new Promise(x => setTimeout(x, 300));
    const lines = [...document.querySelectorAll('#st-log .st-sys')];
    const last = lines[lines.length - 1];
    const ck = last && last.querySelector('.st-aimck');
    return { n: _studioActive().history.length, ck: ck ? ck.textContent : null, bad: ck ? ck.classList.contains('st-aimck-bad') : null, keep: !!(ck && ck.querySelector('.st-keep')) };
  }, [text, html]);
}
const frameNow = () => page.evaluate(() => _studioActive().html);

section('Only the part that was pointed at changed');
{
  await frame.locator('#p').waitFor();
  const r = await ask('call it Plans', page0('Plans', 'Three plans.', 'Made in Lisbon'), true);
  ok(r.n === 2 && /Only the heading “Pricing” changed\./.test(r.ck) && !r.bad && !r.keep, 'the line says only the heading changed, and offers nothing to undo', r);
}

section('Other parts changed too: named, and the rest can be kept as it was');
{
  await page.evaluate((h) => { _studioRenderPreview(h); }, await frameNow());
  await page.waitForTimeout(600);
  const r = await ask('make it Our plans', page0('Our plans', 'Three plans.', 'Made in Porto'), true);
  ok(/Other parts changed too: the footer “Made in Porto”\./.test(r.ck) && r.bad && r.keep, 'it names the footer, and offers to keep only the change', r);
  if (SHOTS) {
    for (const [n, light, vw] of [['light', true, 1440], ['dark', false, 1440], ['phone', false, 390]]) {
      await page.setViewportSize({ width: vw, height: 900 });
      await page.evaluate((l) => document.body.classList.toggle('light', l), light);
      await page.waitForTimeout(300);
      const last = page.locator('#st-log .st-sys').last();
      await last.scrollIntoViewIfNeeded();
      await page.screenshot({ path: SHOTS + '/aim-' + n + '.png' });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => document.body.classList.remove('light'));
  }
  await page.locator('#st-log .st-sys').last().locator('.st-keep').click();
  await page.waitForTimeout(300);
  const s = await page.evaluate(() => {
    const a = _studioActive(), d = new DOMParser().parseFromString(a.html, 'text/html');
    const lines = [...document.querySelectorAll('#st-log .st-sys')], last = lines[lines.length - 1];
    return { n: a.history.length, h2: d.getElementById('p').textContent, foot: d.querySelector('footer').textContent, p: d.querySelector('section p').textContent,
             h1: d.querySelector('h1').textContent, doctype: /^<!doctype html>/i.test(a.html), brief: a.history[a.history.length - 1].brief,
             ck: last.querySelector('.st-aimck') && last.querySelector('.st-aimck').textContent, prev: a.history[a.history.length - 2].html.includes('Made in Porto') };
  });
  ok(s.n === 4 && s.h2 === 'Our plans' && s.foot === 'Made in Lisbon' && s.p === 'Three plans.' && s.h1 === 'Brew & Co.', 'a new version: the heading from the change, everything else as it was', s);
  ok(s.doctype && /Kept only the change to the heading/.test(s.brief), 'still a whole page, and the transcript says what happened', s);
  ok(s.prev, 'the model’s full version is still there to go back to');
  ok(/Only the heading “Plans” changed\./.test(s.ck || ''), 'and the new version, measured against the design before the change, passes the same check', s.ck);
}

section('The part did not change: said, not claimed done');
{
  await page.evaluate((h) => { _studioRenderPreview(h); }, await frameNow());
  await page.waitForTimeout(600);
  const r = await ask('make it red', page0('Our plans', 'Three plans, from 4 euros.', 'Made in Lisbon'), true);
  ok(/^The heading “Our plans” did not change, but other parts did: the section “Three plans, from 4 euros\.”$/.test(r.ck) && r.bad && !r.keep, 'it says the heading did not change and what did, with nothing to "keep"', r);
}

section('A request without pointing is not checked');
{
  const r = await ask('add a line', page0('Our plans', 'Three plans.', 'Made in Lisbon, 2026'), false);
  ok(r.ck === null, 'no line claims anything about parts', r);
}

section('What a version was aimed at stays with the design');
{
  const s = await page.evaluate(() => _studioActive().history.map(h => h.aim ? h.aim.full : ''));
  ok(s[1] === 'main:nth-of-type(1) > section:nth-of-type(1) > h2:nth-of-type(1)' && s[2] === s[1] && s[3] === s[1] && !s[5], 'saved on the versions it made, by exact place, and only those', s);
  const forged = await page.evaluate(async () => {
    window.postMessage({ __amv: 'preview-pick', tag: 'h1', text: 'forged', path: 'x', full: 'body' }, '*');
    await new Promise(x => setTimeout(x, 150));
    return document.getElementById('st-chip').textContent;
  });
  ok(!/forged/.test(forged), 'and only the preview frame can name a part', forged);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-pointed-change-touches-only-its-part') > 0) process.exitCode = 1;
done();
