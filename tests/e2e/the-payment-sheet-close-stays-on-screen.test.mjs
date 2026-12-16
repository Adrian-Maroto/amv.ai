/* THE PAYMENT SHEET'S CLOSE STAYS ON SCREEN (Build 24 audit A32).

   Opened from Custom ($40, Get Custom), the sheet was centred in a scrolling
   backdrop; taller than a small or landscape phone, it overflowed upwards,
   and Close began 35px (320x568) and 57px (844x390) above the window where
   no scrolling reached it. Now the sheet starts at the top when it does not
   fit, its heading stays pinned while it scrolls, Escape closes it without
   starting a checkout, and focus goes back to the button that opened it. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

for (const vp of [{ width: 320, height: 568 }, { width: 844, height: 390 }, { width: 390, height: 844 }, { width: 1280, height: 860 }]) {
  for (const plan of ['custom', 'pro']) {
    section(vp.width + 'x' + vp.height + ', the ' + plan + ' sheet');
    const app = await bootApp({ tab: 'chat', viewport: vp, user: { name: 'S', email: 's@x.com', ini: 'S' } });
    const { page, errors } = app;
    const r = await page.evaluate(async (plan) => {
      localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove();
      window.__ck = 0; for (const k of ['stripeCheckout', 'paypalSubscribe']) if (AMV_API[k]) AMV_API[k] = async () => { window.__ck++; return ''; };
      const opener = document.createElement('button'); opener.id = 'opener'; opener.textContent = 'Get Custom'; document.body.appendChild(opener); opener.focus();
      if (plan === 'custom') openCheckout('custom', 40); else openPaymentSheet('pro');
      await new Promise(x => setTimeout(x, 150));
      const ov = document.getElementById('pay-bg'), x = document.getElementById('pay-x');
      if (!ov || !x) return { open: false };
      const at = () => { const b = x.getBoundingClientRect(); const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return { top: Math.round(b.top), bottom: Math.round(b.bottom), hit: !!hit && (hit === x || x.contains(hit)) }; };
      const first = at();
      ov.scrollTop = ov.scrollHeight; await new Promise(x => requestAnimationFrame(() => requestAnimationFrame(x)));
      const scrolled = at();
      const tall = ov.scrollHeight > ov.clientHeight + 1;
      const modal = document.querySelector('.pay-modal').getBoundingClientRect();
      return { open: true, first, scrolled, tall, vh: innerHeight, centred: Math.abs((modal.top + modal.bottom) / 2 - innerHeight / 2) < 2 };
    }, plan);
    ok(r.open, 'the sheet opens', r);
    ok(r.first.top >= 0 && r.first.bottom <= r.vh && r.first.hit, 'Close is fully inside the window and is what a tap there lands on', r.first);
    ok(r.scrolled.top >= 0 && r.scrolled.bottom <= r.vh && r.scrolled.hit, 'and still is with the sheet scrolled to its end', r.scrolled);
    if (!r.tall) ok(r.centred, 'a sheet that fits is still centred', r);
    await page.keyboard.press('Escape'); await page.waitForTimeout(60);
    const after = await page.evaluate(() => ({ open: !!document.getElementById('pay-bg'), ck: window.__ck, focus: document.activeElement && document.activeElement.id }));
    ok(!after.open && after.ck === 0, 'Escape closes it and starts no checkout', after);
    ok(after.focus === 'opener', 'focus goes back to the button that opened it', after);
    ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
    await app.close();
  }
}
if (report('the-payment-sheet-close-stays-on-screen') > 0) process.exitCode = 1;
done();
