/* THE RESEARCH MENU STAYS IN VIEW AND TAKES KEYS (Build 24 audit A05, A06).

   A05 - opened from the keyboard, focus stayed on the page, and Escape left
         the menu up while focus jumped to the box. It now works as the model
         picker does: focus on the first choice, arrows move, Escape closes
         it and gives focus back to the button that opened it.
   A06 - on an empty chat its heading sat 29-40px above the window (320x568,
         landscape, 200% zoom). It is measured once drawn and placed above
         the button only when it fits there, below it otherwise, inside what
         can be seen. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

for (const vp of [{ width: 320, height: 568 }, { width: 568, height: 320 }, { width: 1280, height: 860 }]) {
  section(vp.width + 'x' + vp.height + ', an empty chat');
  const app = await bootApp({ tab: 'chat', viewport: vp, user: { name: 'S', email: 's@x.com', ini: 'S' } });
  const { page, errors } = app;
  await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); newChat(); });
  await page.waitForTimeout(300);
  const r = await page.evaluate(async () => {
    _openResearchMenu();
    await new Promise(x => setTimeout(x, 80));
    const m = document.querySelector('.research-menu'); if (!m) return { menu: false };
    const b = m.getBoundingClientRect(), vv = window.visualViewport, vh = vv ? vv.height : innerHeight, vw = vv ? vv.width : innerWidth;
    const title = m.querySelector('.rm-title').getBoundingClientRect();
    const first = document.activeElement && document.activeElement.classList.contains('rm-opt') ? document.activeElement.dataset.tier : '';
    return { menu: true, top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), vh, vw, titleTop: Math.round(title.top), first, role: m.getAttribute('role') };
  });
  ok(r.menu && r.top >= 0 && r.titleTop >= 0 && r.bottom <= r.vh + 1 && r.left >= 0 && r.right <= r.vw + 1, 'the whole menu, heading first, is inside the window (A06)', r);
  ok(r.first === 'quick' && r.role === 'menu', 'focus is on the first choice (A05)', r);
  await page.keyboard.press('ArrowDown');
  const moved = await page.evaluate(() => document.activeElement && document.activeElement.dataset.tier);
  ok(moved === 'deep', 'the arrow key moves to the next', moved);
  await page.keyboard.press('Escape');
  const after = await page.evaluate(() => ({ open: !!document.querySelector('.research-menu'), focus: document.activeElement && (document.activeElement.id || document.activeElement.className) }));
  ok(!after.open && /att-btn|research-btn/.test(after.focus), 'Escape closes it and gives focus back to the button that opened it', after);
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}
if (report('the-research-menu-stays-in-view-and-takes-keys') > 0) process.exitCode = 1;
done();
