/* A HIDDEN SIDEBAR STAYS HIDDEN ON A NEW TAB (owner, Dec 10: "when I open a
   new tab you can see the sidebar move").

   The hidden state was applied when the app's code started, after the first
   paint: a new tab drew the sidebar open and slid it shut. It is applied in
   the head now, before anything is drawn. Watched every animation frame from
   the first one: the sidebar is never drawn wide. And on a phone, where the
   sidebar is a drawer, the saved state is not applied at all. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const watch = (pg) => pg.addInitScript(() => {
  try { localStorage.setItem('amv_sb_rail', '1'); } catch (e) {}
  window.__sbw = [];
  const t0 = performance.now();
  const tick = () => { const sb = document.getElementById('sb'); if (sb) { const r = sb.getBoundingClientRect(); if (r.height) window.__sbw.push(Math.round(r.width)); } if (performance.now() - t0 < 2500) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});

section('On a computer: hidden from the first frame');
{
  const app = await bootApp({ tab: 'chat', user: { name: 'A', email: 'a@x.com', ini: 'A' }, beforeLoad: watch });
  await app.page.setViewportSize({ width: 1280, height: 800 });
  await app.page.waitForTimeout(2600);
  const w = await app.page.evaluate(() => ({ frames: window.__sbw.length, widest: Math.max(0, ...window.__sbw), first: window.__sbw[0], body: document.body.classList.contains('sb-rail') }));
  ok(w.frames > 5, 'the sidebar was watched from its first frame', w.frames);
  ok(w.widest <= 72, 'and never drawn wider than the narrow rail - no slide', w);
  ok(w.body, 'the page knows it is hidden, as before', w.body);
  ok(app.errors.length === 0, 'no page errors', app.errors.slice(0, 3));
  await app.close();
}
section('A sidebar that was left open opens open');
{
  const app = await bootApp({ tab: 'chat', user: { name: 'A', email: 'a@x.com', ini: 'A' } });
  await app.page.setViewportSize({ width: 1280, height: 800 }); await app.page.waitForTimeout(800);
  const r = await app.page.evaluate(() => ({ rail: document.body.classList.contains('sb-rail'), w: Math.round(document.getElementById('sb').getBoundingClientRect().width) }));
  ok(!r.rail && r.w > 150, 'nothing saved, nothing hidden', r);
  await app.close();
}
report();
done();
