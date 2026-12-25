/* A POINTED CHANGE TOUCHES ONLY ITS PART (Dec 12, research F054).

   In Studio, a request made after pointing at one part of a design is
   checked when the new version arrives: that part is set aside in the old
   and the new design, and what is left must be the same. Studio is a chat
   (owner, Dec 12), so this speaks up only when something is off, as one
   small line under the reply:
   - only that part changed: nothing is said;
   - other parts changed too: "It also changed: ..." names them, and Undo
     under the reply puts the design back as it was;
   - the part itself did not change: what did change is named;
   - a request made without pointing is not checked, and claims nothing;
   - what a version was aimed at is kept with the design, past a reload. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const SHOTS = process.env.AMV_SHOTS || '';
const page0 = (h2, p, foot) => '<!doctype html><html><head><style>body{margin:0;font-family:system-ui}</style></head><body><header><h1>Brew &amp; Co.</h1></header><main><section><h2 id="p">' + h2 + '</h2><p>' + p + '</p></section></main><footer>' + foot + '</footer></body></html>';
const DESIGN = page0('Pricing', 'Three plans.', 'Made in Lisbon');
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
    const n2 = document.querySelector('#st-log .st-notes');
    const ck = n2 ? [...n2.querySelectorAll('.st-note-bad')].map(x => x.textContent).find(t => /^It also changed/.test(t)) : null;
    return { n: _studioActive().history.length, ck: ck || null };
  }, [text, html]);
}
const frameNow = () => page.evaluate(() => _studioActive().html);

section('Pointing goes on when the design is drawn again meanwhile');
{
  await page.click('#st-aim'); await page.evaluate((h) => _studioRenderPreview(h), DESIGN.replace('Three plans.', 'Three plans, drawn again.'));
  await frame.getByText('Three plans, drawn again.').waitFor(); await page.waitForTimeout(150); await frame.locator('#p').click();
  const got = await page.waitForFunction(() => document.getElementById('st-aim').getAttribute('aria-pressed') === 'false' && !document.getElementById('st-chip').hidden && document.getElementById('st-chip').textContent, null, { timeout: 5000 }).then(h => h.jsonValue(), () => '');
  ok(/Pricing/.test(got), 'the press on the new page chooses the part', got || 'the button said it was on, and nothing could be chosen');
  await page.evaluate((h) => { const x = document.querySelector('#st-chip button'); if (x) x.click(); _studioRenderPreview(h); }, DESIGN); await frame.getByText('Three plans.', { exact: true }).waitFor();
}

section('Only the part that was pointed at changed');
{
  await frame.locator('#p').waitFor();
  const r = await ask('call it Plans', page0('Plans', 'Three plans.', 'Made in Lisbon'), true);
  ok(r.n === 2 && r.ck === null, 'nothing is said - it did what was asked', r);
}

section('Other parts changed too: named, and Undo puts it back');
{
  await page.evaluate((h) => { _studioRenderPreview(h); }, await frameNow());
  await page.waitForTimeout(600);
  const r = await ask('make it Our plans', page0('Our plans', 'Three plans.', 'Made in Porto'), true);
  ok(r.ck === 'It also changed: the footer “Made in Porto”.', 'it names the footer, in one small line', r);
  if (SHOTS) {
    for (const [n, light, vw] of [['light', true, 1440], ['dark', false, 1440], ['phone', false, 390]]) {
      await page.setViewportSize({ width: vw, height: 900 });
      await page.evaluate((l) => document.body.classList.toggle('light', l), light);
      await page.waitForTimeout(300);
      await page.locator('#st-log .st-notes').scrollIntoViewIfNeeded();
      await page.screenshot({ path: SHOTS + '/aim-' + n + '.png' });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => document.body.classList.remove('light'));
  }
  await page.locator('#st-log .st-undo').last().click();
  await page.waitForTimeout(300);
  const s = await page.evaluate(() => {
    const a = _studioActive(), d = new DOMParser().parseFromString(a.html, 'text/html'), last = a.history[a.history.length - 1];
    return { n: a.history.length, h2: d.getElementById('p').textContent, foot: d.querySelector('footer').textContent, said: last.said,
             said2: [...document.querySelectorAll('#st-log .st-said')].pop().textContent, prev: a.history[a.history.length - 2].html.includes('Made in Porto') };
  });
  ok(s.n === 4 && s.h2 === 'Plans' && s.foot === 'Made in Lisbon', 'a new version that is exactly the design before that change', s);
  ok(s.said === 'Put back how it was before that change.' && s.said2 === s.said, 'and AMV says so, in the chat', s);
  ok(s.prev, 'the model’s version is still in the history');
}

section('The part did not change: said, not claimed done');
{
  await page.evaluate((h) => { _studioRenderPreview(h); }, await frameNow());
  await page.waitForTimeout(600);
  const r = await ask('make it red', page0('Plans', 'Three plans, from 4 euros.', 'Made in Lisbon'), true);
  ok(r.ck === 'It also changed: the section “Three plans, from 4 euros.”', 'it names what did change instead of claiming done', r);
}

section('A request without pointing is not checked');
{
  const r = await ask('add a line', page0('Plans', 'Three plans.', 'Made in Lisbon, 2026'), false);
  ok(r.ck === null, 'no line claims anything about parts', r);
}

section('What a version was aimed at stays with the design');
{
  const s = await page.evaluate(() => _studioActive().history.map(h => h.aim ? h.aim.full : ''));
  ok(s[1] === 'main:nth-of-type(1) > section:nth-of-type(1) > h2:nth-of-type(1)' && s[2] === s[1] && !s[3] && s[4] === s[1] && !s[5], 'saved on the versions it made, by exact place, and only those', s);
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
