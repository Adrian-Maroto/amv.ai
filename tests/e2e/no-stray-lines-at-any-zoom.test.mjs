/* NO STRAY LINES AT ANY ZOOM (owner, Dec 9: "when I zoom in it shows some
   lines, it looks weird and glitchy").

   Three causes, found by zooming the page (a higher pixel ratio on a narrower
   layout, which is what browser zoom is):
   - the answer's action row kept the side borders and the shadow of an old
     floating pill after a later layer took its background away - two short
     vertical lines and a ghost outline round the icons;
   - the page's grain was noise tiled every 120px without stitching, so every
     tile edge was a seam;
   - "Free plan · Upgrade" floats over the chat with nothing behind it, so
     scrolled text ran through it. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 823, height: 514 }, deviceScaleFactor: 1.75 });
const { page, errors } = app;
await page.evaluate(() => {
  document.getElementById('cookie-consent-banner')?.remove();
  const long = Array.from({ length: 12 }, (_, i) => 'Paragraph ' + (i + 1) + ' of a long answer, so the chat can be scrolled.').join('\n\n');
  const c = newConvObj('Z'); c.msgs = [{ r: 'u', c: 'Plan a weekend' }, { r: 'a', c: long, model: S.model }];
  S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
});
await page.waitForTimeout(400);

section('The action row draws no box');
const bar = await page.evaluate(() => { const b = document.querySelector('#cm .mact-bar'); const cs = getComputedStyle(b);
  return { l: cs.borderLeftWidth, r: cs.borderRightWidth, t: cs.borderTopWidth, sh: cs.boxShadow, bg: cs.backgroundColor }; });
ok(bar.l === '0px' && bar.r === '0px' && bar.t === '0px', 'no border on any side - it had kept its left and right', bar);
ok(bar.sh === 'none' && bar.bg === 'rgba(0, 0, 0, 0)', 'and no shadow drawing a ghost outline', bar);

section('The grain has no seams');
const grain = await page.evaluate(() => getComputedStyle(document.body, '::after').backgroundImage);
ok(/stitchTiles='stitch'/.test(decodeURIComponent(grain)), 'its noise is stitched, so one tile runs into the next', decodeURIComponent(grain).slice(0, 200));

section('The plan line steps aside while the chat is scrolled');
const plan = await page.evaluate(async () => {
  const p = document.getElementById('cv-plan'); if (!p) return { none: true };
  p.hidden = false;
  const cm = document.getElementById('cm');
  cm.scrollTop = 0; cm.dispatchEvent(new Event('scroll')); await new Promise(r => setTimeout(r, 250));
  const top = getComputedStyle(p).opacity;
  cm.scrollTop = 200; cm.dispatchEvent(new Event('scroll')); await new Promise(r => setTimeout(r, 250));
  const scrolled = { op: getComputedStyle(p).opacity, pe: getComputedStyle(p).pointerEvents };
  cm.scrollTop = 0; cm.dispatchEvent(new Event('scroll')); await new Promise(r => setTimeout(r, 250));
  return { top, scrolled, back: getComputedStyle(p).opacity, bg: getComputedStyle(p).backgroundColor };
});
ok(plan.top === '1' && plan.back === '1', 'it is there at the top of the chat', plan);
ok(plan.scrolled.op === '0' && plan.scrolled.pe === 'none', 'and out of the way, and out of reach, while the words scroll beneath', plan.scrolled);
ok(plan.bg !== 'rgba(0, 0, 0, 0)', 'with the page’s colour behind it when it shows', plan.bg);

ok(errors.length === 0, 'no console errors along the way', errors);
if (report('no-stray-lines-at-any-zoom') > 0) process.exitCode = 1;
done();
