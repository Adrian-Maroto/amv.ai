/* CREW'S HEADING SITS OVER ITS COMPOSER (Build 21 audit AMV21-28).

   The composer was centred in its column and the heading above it was
   left-aligned in the same column. Measured in the browser at a desktop and
   a phone width: the heading, its line and the composer share one centre,
   nothing overflows, and the heading - focused so a screen reader announces
   the screen - carries no ring, since it is not a control. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

for (const [w, h] of [[1440, 900], [390, 844]]) {
  section(w + ' x ' + h);
  const app = await bootApp({ tab: 'chat' });
  const { page, errors } = app;
  await page.setViewportSize({ width: w, height: h });
  await page.evaluate(async () => { setTab('crew'); for (let i = 0; i < 60 && !document.getElementById('mc-cmd-input'); i++) await new Promise(r => setTimeout(r, 100)); });
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => {
    const mid = x => { const b = x.getBoundingClientRect(); return b.left + b.width / 2; };
    const h1 = document.getElementById('cx-ask-h'), box = document.querySelector('.cj-box'), p = document.querySelector('.cj-promise');
    const cs = getComputedStyle(h1);
    return { h1: mid(h1), box: mid(box), p: mid(p), align: cs.textAlign, ring: document.activeElement === h1 && cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0,
             overflow: document.documentElement.scrollWidth > innerWidth };
  });
  ok(Math.abs(r.h1 - r.box) <= 2 && Math.abs(r.p - r.box) <= 2 && r.align === 'center', 'heading and its line are centred on the composer', r);
  ok(!r.overflow, 'nothing runs off the side', r);
  ok(!r.ring, 'the announced heading shows no focus ring', r);
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}
if (report('crews-heading-sits-over-its-composer') > 0) process.exitCode = 1;
done();
