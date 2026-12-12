/* COMMENTS STAY ON THE PART OF A DESIGN (Dec 12; research register F072).
   After pointing at a part in Studio, "Leave as a comment" keeps what was
   typed on that part of the design instead of sending it. Open comments are
   listed above the transcript with the part each is on; Resolve closes one;
   "Ask AMV to address them" sends them all as one request, each with its
   part, and closes them. Comments are kept with the design, as text. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const SHOTS = process.env.AMV_SHOTS || '';
const DESIGN = '<!doctype html><html><body><header><h1 id="t">Brew &amp; Co.</h1></header><main><section><h2 id="p">Pricing</h2><p>Three plans.</p></section></main><footer id="f">Lisbon</footer></body></html>';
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
const point = async (sel) => { await page.click('#st-aim'); await frame.locator(sel).click(); await page.waitForTimeout(200); };
const box = () => page.evaluate(() => { const b = document.querySelector('#st-log .st-cms'); return b ? { h: b.querySelector('.st-cms-h').textContent, rows: [...b.querySelectorAll('.st-cm')].map(r => [r.querySelector('.st-cm-on').textContent, r.querySelector('.st-cm-t').textContent]), i: b.querySelectorAll('i').length } : null; });

section('A comment is kept on the part, not sent');
{
  let asked = 0;
  await page.evaluate(() => { window.__asked = 0; window.aiComplete = async () => { window.__asked++; return '```html\n<h1>x</h1>\n```'; }; });
  await point('#p');
  await page.fill('#studio-refine', 'Prices feel <i>hidden</i> here');
  await page.click('.st-chip-cm');
  await page.waitForTimeout(200);
  const b = await box();
  ok(b && b.h === '1 open comment(s)' && b.rows[0][0] === 'the heading “Pricing”' && b.rows[0][1] === 'Prices feel <i>hidden</i> here' && b.i === 0, 'listed with its part, as text', b);
  const r = await page.evaluate(() => ({ asked: window.__asked, versions: _studioActive().history.length, ta: document.getElementById('studio-refine').value, chip: document.getElementById('st-chip').hidden, kept: (_studioActive().comments || []).length }));
  ok(r.asked === 0 && r.versions === 1 && r.ta === '' && r.chip && r.kept === 1, 'nothing was sent, no version made, the box cleared, and it is kept with the design', r);
}

section('Resolve closes one');
{
  await page.click('.st-cm-done');
  await page.waitForTimeout(150);
  ok(await box() === null, 'the list is gone when nothing is open');
  ok(await page.evaluate(() => _studioActive().comments[0].done === true), 'and the comment is marked resolved, not deleted');
}

section('Ask AMV to address them: one request, each with its part');
{
  await point('#t'); await page.fill('#studio-refine', 'Make the name bolder'); await page.click('.st-chip-cm'); await page.waitForTimeout(150);
  await point('#f'); await page.fill('#studio-refine', 'Add the street'); await page.click('.st-chip-cm'); await page.waitForTimeout(150);
  ok((await box()).h === '2 open comment(s)', 'two open');
  if (SHOTS) for (const [n, light, vw] of [['light', true, 1440], ['dark', false, 1440], ['phone', false, 390]]) {
    await page.setViewportSize({ width: vw, height: 900 });
    await page.evaluate((l) => document.body.classList.toggle('light', l), light);
    await page.waitForTimeout(250);
    await page.locator('#st-log .st-cms').scrollIntoViewIfNeeded();
    await page.screenshot({ path: SHOTS + '/comments-' + n + '.png' });
  }
  await page.setViewportSize({ width: 1440, height: 900 }); await page.evaluate(() => document.body.classList.remove('light'));
  const r = await page.evaluate(async () => {
    let prompt = ''; window.aiComplete = async (p) => { prompt = p; return '```html\n<!doctype html><html><body><header><h1 id="t"><b>Brew &amp; Co.</b></h1></header><main><section><h2 id="p">Pricing</h2><p>Three plans.</p></section></main><footer id="f">Rua Augusta, Lisbon</footer></body></html>\n```'; };
    document.querySelector('.st-cm-ask').click();
    for (let i = 0; i < 60 && _studioActive().history.length < 2; i++) await new Promise(x => setTimeout(x, 50));
    return { prompt, open: (_studioActive().comments || []).filter(c => !c.done).length, sent: (_studioActive().comments || []).filter(c => c.sent).length, versions: _studioActive().history.length };
  });
  ok(/Address these comments, changing only the part each one is on:/.test(r.prompt) && /1\. On the heading “Brew & Co\.”: Make the name bolder/.test(r.prompt) && /2\. On the footer “Lisbon”: Add the street/.test(r.prompt), 'AMV is asked once, with every comment and its part', r.prompt.slice(0, 300));
  ok(r.open === 0 && r.sent === 2 && r.versions === 2, 'the comments close as sent, and the new version arrives', r);
  ok(await box() === null, 'and the list is gone');
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('comments-stay-on-the-part-of-a-design') > 0) process.exitCode = 1;
done();
