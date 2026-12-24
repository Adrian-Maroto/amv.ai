/* A JOB'S MAIN BUTTON FITS A PHONE (Build 24 audit A43).

   At 320 the inbox summary's "Connect what it needs" had 115px for about
   161px of words, and the text ran outside the button. Since Dec 24 it is the
   only button at the foot of the window: closing is the X at the top. */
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
    const b = document.getElementById('cwp-need-go2'), x = document.querySelector('.cwp [data-crwx]');
    if (!b) return { job: true, button: false };
    const bb = b.getBoundingClientRect(), xb = x.getBoundingClientRect();
    return { job: true, button: true, text: b.textContent.trim(), fits: b.scrollWidth <= b.clientWidth + 1, left: bb.left, right: bb.right, vw: innerWidth, vh: innerHeight, bottom: bb.bottom, only: [...b.parentElement.querySelectorAll('button')].filter(e => e.getClientRects().length).length === 1, x: [xb.left, xb.right, xb.top, xb.width, xb.height] };
  }, zoom);
  ok(r.job && r.button, 'the inbox summary job asks to connect what it needs', r);
  ok(r.fits && r.left >= 0 && r.right <= r.vw + 1, 'its whole label is inside the button and the button inside the screen', r);
  ok(r.only && r.bottom <= r.vh && r.x[0] >= 0 && r.x[1] <= r.vw && r.x[2] >= 0 && r.x[3] >= 32 && r.x[4] >= 32, 'it is the only one there, on the screen, and the X at the top closes', r);
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}
report();
done();
