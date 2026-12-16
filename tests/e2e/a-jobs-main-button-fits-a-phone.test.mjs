/* A JOB'S MAIN BUTTON FITS A PHONE (Build 24 audit A43).

   At 320 the inbox summary's "Connect what it needs" had 115px for about
   161px of words, and the text ran outside the button. On a narrow screen
   the main action now takes the whole line, first; Close goes under it. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

for (const [w, zoom] of [[320, 1], [390, 1], [390, 1.5]]) {
  section(w + 'px' + (zoom > 1 ? ', large text' : ''));
  const app = await bootApp({ tab: 'chat', viewport: { width: w, height: 760 }, user: { name: 'S', email: 's@x.com', ini: 'S' } });
  const { page, errors } = app;
  const r = await page.evaluate(async (zoom) => {
    document.getElementById('cookie-consent-banner')?.remove();
    saveStr('amv_plan', 'pro'); S.plan = 'pro';
    if (zoom > 1) document.documentElement.style.fontSize = (16 * zoom) + 'px';
    setTab('crew'); await new Promise(x => setTimeout(x, 2500));
    const job = _cwJobs().find(j => /inbox|unread|email/i.test((j.title || '') + ' ' + (j.goal || '')) && _cwNeedsMissing(j).length);
    if (!job) return { job: false };
    cwPeek(job.id); await new Promise(x => setTimeout(x, 300));
    const b = document.getElementById('cwp-need-go2'), c = document.getElementById('cwp-cancel');
    if (!b) return { job: true, button: false };
    const bb = b.getBoundingClientRect(), cb = c && c.getBoundingClientRect();
    return { job: true, button: true, text: b.textContent.trim(), fits: b.scrollWidth <= b.clientWidth + 1, left: bb.left, right: bb.right, vw: innerWidth, first: !cb || bb.bottom <= cb.top + 1, same: !!cb && Math.abs(bb.top - cb.top) < 2 && (bb.left >= cb.right - 1 || cb.left >= bb.right - 1), wide: bb.width };
  }, zoom);
  ok(r.job && r.button, 'the inbox summary job asks to connect what it needs', r);
  ok(r.fits && r.left >= 0 && r.right <= r.vw + 1, 'its whole label is inside the button and the button inside the screen', r);
  ok(r.first || r.same, 'it is beside Close when both fit, and above it when they do not', r);
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}
report();
done();
