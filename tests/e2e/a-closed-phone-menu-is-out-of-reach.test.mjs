/* A CLOSED PHONE MENU IS OUT OF REACH AS WELL AS OUT OF SIGHT (Build 23
   audit B23-17).

   The kit's control survey found 56 controls past the edge of a 320px and a
   390px screen with no scrolling container to bring them back - every one in
   the sidebar, which on a phone is a menu that slides away. It slid away and
   stayed in reach: twelve buttons a keyboard could Tab to and a screen reader
   could read while nothing was on screen. Closed, it is hidden now; opened,
   every control is there. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

for (const w of [320, 390]) {
  const app = await bootApp({ tab: 'chat', viewport: { width: w, height: 700 }, hasTouch: true });
  const { page, errors } = app;
  section(w + 'px: the closed menu cannot be reached; the open one can');
  const r = await page.evaluate(async () => {
    document.getElementById('cookie-consent-banner')?.remove();
    if (S.sbOpen) toggleSb();
    await new Promise(x => setTimeout(x, 400));
    const sb = document.getElementById('sb');
    const reachable = () => [...sb.querySelectorAll('button,a[href],input,select,textarea,[tabindex]')].filter(e => e.tabIndex >= 0 && getComputedStyle(e).visibility !== 'hidden' && e.getClientRects().length);
    const closed = reachable().length;
    /* Tab through the page: nothing in the closed menu takes the focus. */
    document.body.focus(); let landed = 0;
    for (let i = 0; i < 40; i++) { const f = reachable(); if (f.includes(document.activeElement)) landed++; }
    toggleSb(); await new Promise(x => setTimeout(x, 50));
    const opening = reachable().length;
    await new Promise(x => setTimeout(x, 400));
    const open = reachable();
    const inView = open.filter(e => { const b = e.getBoundingClientRect(); return b.right > 0 && b.left < innerWidth; }).length;
    const nav = open.filter(e => e.classList.contains('snb')).length;
    toggleSb();
    return { closed, landed, opening, open: open.length, inView, nav };
  });
  ok(r.closed === 0 && r.landed === 0, 'closed: none of its controls can take the focus or be read', r);
  ok(r.opening > 0 && r.nav >= 2 && r.inView === r.open, 'opened: its controls, the navigation among them, are there at once, and every one is on the screen', r);
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}
if (report('a-closed-phone-menu-is-out-of-reach') > 0) process.exitCode = 1;
done();
