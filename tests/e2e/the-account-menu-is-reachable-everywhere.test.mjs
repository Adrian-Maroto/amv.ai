/* THE ACCOUNT MENU IS REACHABLE EVERYWHERE (Build 24 audit A15, A16).

   A15 - the 750px menu was cut off at the foot of a 568px phone: Sign out
         and Delete account below the window, out of reach.
   A16 - the avatar that opens it was a div outside the Tab order.
   Now the avatar is a named button that says whether the menu is open; the
   menu fits below it and scrolls inside; arrows, End and Escape work. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

for (const vp of [{ width: 320, height: 568 }, { width: 844, height: 390 }, { width: 1280, height: 800 }]) {
  section(vp.width + 'x' + vp.height);
  const app = await bootApp({ tab: 'chat', viewport: vp, user: { name: 'Ana', email: 'ana@x.com', ini: 'A' } });
  const { page, errors } = app;
  await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());
  const av = await page.evaluate(() => { const b = document.getElementById('nav-av'); return { tag: b.tagName, name: b.getAttribute('aria-label'), pop: b.getAttribute('aria-haspopup'), exp: b.getAttribute('aria-expanded'), tab: b.tabIndex }; });
  ok(av.tag === 'BUTTON' && av.name && av.pop === 'menu' && av.exp === 'false' && av.tab >= 0, 'the avatar is a named button in the Tab order', av);
  await page.focus('#nav-av'); await page.keyboard.press('Enter'); await page.waitForTimeout(120);
  const open = await page.evaluate(() => { const m = document.querySelector('.prof-menu'); const r = m && m.getBoundingClientRect(); const vh = (window.visualViewport || {}).height || innerHeight;
    return { open: !!m, role: m && m.getAttribute('role'), exp: document.getElementById('nav-av').getAttribute('aria-expanded'), focus: document.activeElement && document.activeElement.id, bottom: r && r.bottom, vh }; });
  ok(open.open && open.role === 'menu' && open.exp === 'true' && open.focus === 'pm-upgrade', 'Enter opens it, says so, and puts focus on its first item', open);
  ok(open.bottom <= open.vh + 1, 'the menu ends inside the window', open);
  await page.keyboard.press('End'); await page.waitForTimeout(80);
  const last = await page.evaluate(() => { const a = document.activeElement, r = a.getBoundingClientRect(); const vh = (window.visualViewport || {}).height || innerHeight; return { id: a.id, top: r.top, bottom: r.bottom, vh }; });
  ok(last.id === 'pm-delete-account' && last.top >= 0 && last.bottom <= last.vh + 1, 'End reaches Delete account, on screen', last);
  for (const id of ['pm-learn', 'pm-signout', 'pm-signout-erase', 'pm-delete-account']) {
    const r = await page.evaluate((id) => { const b = document.getElementById(id); if (!b) return { hit: false }; b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { hit: !!hit && (hit === b || b.contains(hit)) }; }, id);
    ok(r.hit, id + ' can be touched', r);
  }
  await page.keyboard.press('Escape'); await page.waitForTimeout(80);
  const shut = await page.evaluate(() => ({ open: !!document.querySelector('.prof-menu'), focus: document.activeElement && document.activeElement.id, exp: document.getElementById('nav-av').getAttribute('aria-expanded') }));
  ok(!shut.open && shut.focus === 'nav-av' && shut.exp === 'false', 'Escape closes it, nothing happens, focus is back on the avatar', shut);
  await page.keyboard.press('Space'); await page.waitForTimeout(100);
  ok(await page.evaluate(() => !!document.querySelector('.prof-menu')), 'Space opens it too');
  /* The button that opened it closes it (the owner, Dec 22: "I should be able to click the top
     right again to hide the bar"). A second press swapped the menu for a new one. */
  await page.keyboard.press('Escape'); await page.waitForTimeout(80);
  const press = async () => { await page.mouse.click(...await page.evaluate(() => { const r = document.getElementById('nav-av').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })); await page.waitForTimeout(120);
    return page.evaluate(() => [document.querySelectorAll('.prof-menu').length, document.getElementById('nav-av').getAttribute('aria-expanded')].join()); };
  const seq = [await press(), await press(), await press(), await press(), await press()];
  ok(seq.join(' ') === '1,true 0,false 1,true 0,false 1,true', 'pressed again it closes, and again it opens, and says which', seq);
  await page.mouse.click(4, vp.height - 4); await page.waitForTimeout(120);
  const gone = await page.evaluate(() => [document.querySelectorAll('.prof-menu').length, document.getElementById('nav-av').getAttribute('aria-expanded')].join());
  ok(gone === '0,false' && (await press()) === '1,true', 'a press anywhere else closes it, and the next press on the button opens it', gone);
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}
report();
done();
