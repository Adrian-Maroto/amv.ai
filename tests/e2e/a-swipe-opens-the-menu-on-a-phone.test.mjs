/* A SWIPE OPENS THE MENU ON A PHONE (Dec 8; the leading assistants' phone
   apps open their history with a swipe). Right from the left half opens it,
   left closes it; the browser's own edge-back gesture, sideways scrollers
   (code, tables, text boxes) and up-and-down scrolling are left alone. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 390, height: 844 }, hasTouch: true });
const { page, errors } = app;

const swipe = (x0, y0, x1, y1, sel) => page.evaluate(async ([x0, y0, x1, y1, sel]) => {
  const target = (sel && document.querySelector(sel)) || document.elementFromPoint(x0, y0) || document.body;
  const mk = (x, y) => new Touch({ identifier: 1, target, clientX: x, clientY: y });
  target.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [mk(x0, y0)], changedTouches: [mk(x0, y0)] }));
  await new Promise(r => setTimeout(r, 120));
  target.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [mk(x1, y1)] }));
  await new Promise(r => setTimeout(r, 250));
  return !!S.sbOpen;
}, [x0, y0, x1, y1, sel || '']);
const reset = () => page.evaluate(() => { if (S.sbOpen) toggleSb(); setTab('chat'); });

section('Right opens it, left closes it');
{
  await reset();
  ok(await swipe(60, 400, 220, 410) === true, 'a swipe right from the left half opens the menu');
  ok(await swipe(300, 400, 120, 405) === false, 'a swipe left closes it');
}

section('What it leaves alone');
{
  await reset();
  ok(await swipe(8, 400, 200, 400) === false, 'the outer edge - the browser’s own back gesture', 'edge');
  ok(await swipe(260, 400, 380, 400) === false, 'a swipe begun in the right half', 'right half');
  ok(await swipe(60, 400, 110, 400) === false, 'a short one', 'short');
  ok(await swipe(60, 300, 160, 520) === false, 'one that is mostly up or down - scrolling', 'vertical');
  await page.evaluate(() => {
    const c = newConvObj('Code'); c.msgs = [{ r: 'u', c: 'code' }, { r: 'a', c: '```js\nconst aVeryLongLineThatScrollsSidewaysInItsBox = [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20];\n```', model: S.model }];
    S.convs.unshift(c); S.cur = c.id; renderChatMsgs();
  });
  ok(await swipe(60, 400, 220, 400, '#cm pre code') === false, 'nor one begun on a code block, which scrolls sideways itself', 'code');
}

section('Not on a wide screen');
{
  await reset();
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.waitForTimeout(200);
  const before = await page.evaluate(() => document.body.classList.contains('sb-rail'));
  await swipe(60, 400, 260, 400);
  const after = await page.evaluate(() => document.body.classList.contains('sb-rail'));
  ok(before === after, 'a desktop menu is not toggled by a touch swipe', { before, after });
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-swipe-opens-the-menu-on-a-phone') > 0) process.exitCode = 1;
done();
