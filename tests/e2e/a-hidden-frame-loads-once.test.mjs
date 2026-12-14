/* A HIDDEN FRAME LOADS ITS PAGE ONCE (Dec 14).

   Studio measures every design in hidden frames (at phone and desktop
   width), and makes stills, videos and a check of its buttons the same way.
   Each of those frames was pointed at preview.html and then, a moment later,
   at preview.html?r=..., so every one started two navigations; Studio's
   canvas runs two of them each time it is drawn, and drawn again and again it
   crashed the whole browser - 3 crashes in 4 runs of
   the-build-surfaces-keep-every-control, none in 4 once each frame was
   pointed once.

   What is measured: every frame's address is set exactly once, and drawing
   Studio's canvas many times leaves the browser standing. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'T', email: 't@amv.dev', ini: 'T' } });
const { page, errors } = app;
await page.setViewportSize({ width: 1440, height: 900 });
/* Every time any frame's address is set, the frame is counted. */
await page.evaluate(() => {
  const d = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'src');
  window.__navs = new Map();
  Object.defineProperty(HTMLIFrameElement.prototype, 'src', { configurable: true, get() { return d.get.call(this); },
    set(v) { window.__navs.set(this, (window.__navs.get(this) || 0) + 1); this.__probe = this.__probe || this.className || this.title || 'frame'; return d.set.call(this, v); } });
});

section('Studio measures a design in hidden frames, each loaded once');
{
  await page.evaluate(async () => {
    _wsLibrary('studio');
    for (let i = 0; i < 50 && !window._wsNew; i++) await new Promise(r => setTimeout(r, 100));
    setTab('studio'); _studioNewArtifact('T', 'page', 'b'); _studioSetHTML('<h1>hi</h1><p>Small bakery.</p>', 'b'); _studioShowCanvas('b');
  });
  await page.waitForTimeout(2500);
  const r = await page.evaluate(() => [...window.__navs.entries()].map(([f, n]) => ({ who: f.__probe, n })));
  const probes = r.filter(x => /st-fit-probe|st-ctl-probe|measure|check/.test(x.who));
  ok(probes.length >= 2, 'the hidden measuring frames ran', r);
  ok(r.every(x => x.n === 1), 'and every frame was pointed at its page exactly once', r);
}

section('Drawing the canvas again and again leaves the browser standing');
{
  let alive = true;
  try {
    for (let i = 0; i < 24; i++) {
      await page.evaluate(() => { setTab('studio'); _studioNewArtifact('T', 'page', 'b'); _studioSetHTML('<h1>hi</h1>', 'b'); _studioShowCanvas('b'); });
      await page.waitForTimeout(450);
    }
    await page.evaluate(() => 1);
  } catch (e) { alive = false; }
  ok(alive, '24 drawings, and the browser is still there');
  const twice = alive ? await page.evaluate(() => [...window.__navs.values()].filter(n => n > 1).length) : -1;
  ok(twice === 0, 'not one frame pointed twice', twice);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close().catch(() => {});
report();
done();
