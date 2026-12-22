/* A PAGE IN THE PANEL SHOWS ITS VERSIONS (CHAT-AUDIT row 64, Dec 19).

   AMV rewrites the same page three times across a chat, and the same named
   file twice; between them sit two unrelated snippets with generic titles.
   Opened in the side panel, the page says "Version 3 of 3" and steps back
   through what each answer held; the file is grouped by its name; the
   generic ones are never grouped with each other; one with no other version
   shows nothing. Keyboard and a phone included. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 860 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;

const pageV = (n, colour) => '```html\n<!DOCTYPE html>\n<html><head><title>Bakery</title></head><body style="background:' + colour + '"><h1>Bakery v' + n + '</h1></body></html>\n```';
const fileV = (n) => '```js src/cart.js\n' + Array.from({ length: 16 }, (_, i) => 'export const item' + i + ' = ' + (i * n) + ';').join('\n') + '\n```';
const generic = (x) => '```python\n' + Array.from({ length: 15 }, (_, i) => 'print(' + (i + x) + ')').join('\n') + '\n```';
const MSGS = [
  ['A page for my bakery', 'Here it is:\n\n' + pageV(1, 'white')],
  ['A script', 'Here:\n\n' + generic(0)],
  ['Make it cream', 'Done:\n\n' + pageV(2, 'cream')],
  ['The cart code', 'The cart:\n\n' + fileV(1)],
  ['Another script', 'Here:\n\n' + generic(100)],
  ['Double the prices', 'Updated:\n\n' + fileV(2)],
  ['Make it yellow', 'Done:\n\n' + pageV(3, 'yellow')],
  ['A one-off page', 'Here:\n\n```html\n<!DOCTYPE html>\n<html><head><title>Opening hours</title></head><body>Hours</body></html>\n```'],
];
await page.evaluate((MSGS) => {
  localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove();
  const c = newConvObj('Bakery site'); c.msgs = [];
  MSGS.forEach(([q, a]) => { c.msgs.push({ r: 'u', c: q }); c.msgs.push({ r: 'a', c: a }); });
  S.convs = [c]; S.cur = c.id; renderHist(); renderChatMsgs();
}, MSGS);
await page.waitForTimeout(400);

const open = (i) => page.evaluate(async (i) => {
  const cards = [...document.querySelectorAll('.mb.ai [data-artopen]')];
  cards[i].click();
  for (let k = 0; k < 60 && !window._artVersions; k++) await new Promise(r => setTimeout(r, 100));
  await new Promise(r => setTimeout(r, 300));
}, i);
const state = () => page.evaluate(() => {
  const p = document.getElementById('art-panel');
  const n = p.querySelector('.art-ver-n'), b = [...p.querySelectorAll('.art-ver-b')];
  const code = p.querySelector('.art-code code'), frame = p.querySelector('.art-frame');
  return { title: (p.querySelector('.art-head-title') || {}).textContent, count: n ? n.textContent : '', prevOff: b[0] ? b[0].disabled : null, nextOff: b[1] ? b[1].disabled : null,
    code: code ? code.textContent : '', btnW: b[0] ? Math.round(b[0].getBoundingClientRect().width) : 0, btnH: b[0] ? Math.round(b[0].getBoundingClientRect().height) : 0, focus: document.activeElement && document.activeElement.className };
});
/* Cards in the order they appear: page1, generic0, page2, cart1, generic100, cart2, page3, hours. */

section('The newest page says it is the third version, and steps back through each');
{
  await open(6);
  await page.evaluate(() => { document.querySelector('#art-panel [data-arttab="code"]').click(); });
  await page.waitForTimeout(300);
  let s = await state();
  ok(s.count === 'Version 3 of 3' && s.prevOff === false && s.nextOff === true, 'Version 3 of 3, with a way back and none forward', s);
  ok(/Bakery v3/.test(s.code), 'showing the third answer’s page', s.code.slice(0, 80));
  await page.click('#art-panel .art-ver-b[data-dir="-1"]');
  await page.waitForTimeout(300);
  s = await state();
  ok(s.count === 'Version 2 of 3' && /Bakery v2/.test(s.code) && /cream/.test(s.code), 'back one: the second answer’s page, still on the code tab', s);
  ok(/art-ver-b/.test(s.focus || ''), 'the keyboard stays on the arrows', s.focus);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  s = await state();
  ok(s.count === 'Version 1 of 3' && /Bakery v1/.test(s.code) && s.prevOff === true, 'and with Enter, the first', s);
}

section('The panel has Download and Share: no Copy (owner, Dec 19), and nothing says "Open in" (Dec 22)');
{
  const r = await page.evaluate(() => ({ btns: [...document.querySelectorAll('#art-panel .art-foot .btn')].map(b => b.textContent.trim()), text: document.getElementById('art-panel').textContent }));
  ok(r.btns.join() === 'Download,Share', 'those two and nothing else', r.btns);
  ok(!/open (in|this)/i.test(r.text), 'nowhere in it does it send anybody to Studio or Coding', r.text.slice(0, 200));
  ok(!/\bDev\b/.test(r.text), 'and the word Dev is nowhere in the panel', r.btns);
}

section('A named file is grouped by its name');
{
  await page.evaluate(() => closeArtifact()); await page.waitForTimeout(450);
  await open(3);
  const s = await state();
  ok(s.title === 'cart.js', 'the panel names it by its file', s.title);
  ok(s.count === 'Version 1 of 2' && s.nextOff === false, 'Version 1 of 2, with the next one ahead', s);
}

section('Generic titles are never grouped, and a single one shows nothing');
{
  await page.evaluate(() => closeArtifact()); await page.waitForTimeout(450);
  await open(1);
  let s = await state();
  ok(s.count === '', 'two unrelated "Python snippet"s are not versions of each other', s);
  await page.evaluate(() => closeArtifact()); await page.waitForTimeout(450);
  await open(7);
  s = await state();
  ok(s.count === '' && s.title === 'Opening hours', 'a page with no other version: no count', s);
}

section('On a phone the arrows are full-size targets');
{
  await page.evaluate(() => closeArtifact()); await page.waitForTimeout(450);
  await page.setViewportSize({ width: 390, height: 844 });
  await open(6);
  const s = await state();
  ok(s.count === 'Version 3 of 3' && s.btnW >= 44 && s.btnH >= 44, 'Version 3 of 3, arrows at least 44 by 44', s);
  const inside = await page.evaluate(() => { const r = document.querySelector('#art-panel .art-ver').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1; });
  ok(inside, 'and on screen');
  /* The panel's buttons ran past its edge on a phone and at 1280px (seen in
     this change's screenshots); they wrap now. */
  for (const w of [390, 1280]) {
    await page.setViewportSize({ width: w, height: 844 }); await page.waitForTimeout(400);
    const out = await page.evaluate(() => { const p = document.getElementById('art-panel').getBoundingClientRect();
      return [...document.querySelectorAll('#art-panel .art-foot .btn')].filter(b => { const r = b.getBoundingClientRect(); return r.right > Math.min(p.right, innerWidth) + 1 || r.left < p.left - 1; }).map(b => b.textContent); });
    ok(out.length === 0, w + 'px: every button of the panel is whole and inside it', out);
  }
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-page-in-the-panel-shows-its-versions') > 0) process.exitCode = 1;
done();
