/* NOTHING OPENS BY ITSELF WHEN AMV LOADS (queue item 17, owner Dec 13).

   The Build menu (Coding and Studio under it) remembered being open and came
   back open on every later load - it must open only when pressed. Checked on
   a fresh load, after using Coding, after opening Build and the bell and
   reloading, and on a phone: Build is folded, the bell's list is shut, and no
   menu or window is open. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const state = (page) => page.evaluate(() => {
  const sub = document.getElementById('sb-build-sub');
  const vis = (e) => !!e && getComputedStyle(e).visibility === 'visible' && e.getBoundingClientRect().height > 2;
  return {
    build: document.documentElement.classList.contains('build-open') || vis(sub),
    expanded: (document.querySelector('#sb .snb[data-tab="build"]') || {}).getAttribute?.('aria-expanded'),
    bell: (document.getElementById('notif-btn') || {}).getAttribute?.('aria-expanded') === 'true',
    menus: [...document.querySelectorAll('.ctxm, [role="menu"]')].filter(vis).length,
    windows: (document.getElementById('ovr') || { children: [] }).children.length,
  };
});
const settle = async (page) => { await page.waitForTimeout(1500); await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove()); };

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 800 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(() => localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })));

section('A fresh load: everything folded and shut');
{
  await settle(page);
  const s = await state(page);
  ok(!s.build && s.expanded === 'false', 'Build is folded, and says so', s);
  ok(!s.bell && s.menus === 0 && s.windows === 0, 'the bell’s list, every menu and every window are shut', s);
}

section('After using Coding and coming back, a reload is still folded');
{
  await page.evaluate(async () => { window._wsNew('script'); await new Promise(x => setTimeout(x, 800)); setTab('chat'); });
  await page.reload(); await settle(page);
  const s = await state(page);
  ok(!s.build && !s.bell && s.windows === 0, 'nothing opened by itself', s);
}

section('Build opened and the bell pressed, then a reload: both shut again');
{
  await page.click('#sb .snb[data-tab="build"]');
  await page.waitForTimeout(400);
  ok((await state(page)).build, 'pressing Build opens it');
  const bell = await page.$('#notif-btn:not([hidden])');
  if (bell) { await bell.click(); await page.waitForTimeout(800); }
  await page.reload(); await settle(page);
  const s = await state(page);
  ok(!s.build && s.expanded === 'false', 'Build comes back folded - it opens only when pressed', s);
  ok(!s.bell && s.menus === 0 && s.windows === 0, 'and nothing else is open', s);
  ok(await page.evaluate(() => localStorage.getItem('amv_sb_build')) === null, 'no record of it being open is kept');
}
ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();

section('On a phone, a load opens nothing either');
{
  const ph = await bootApp({ tab: 'chat', viewport: { width: 390, height: 844 }, hasTouch: true, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
  await ph.page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); localStorage.setItem('amv_sb_build', '1'); });
  await ph.page.reload(); await settle(ph.page);
  const s = await state(ph.page);
  ok(!s.build && !s.bell && s.windows === 0, 'even with an old "open" record from before this change on the device', s);
  ok(ph.errors.length === 0, 'no page errors', ph.errors.slice(0, 3));
  await ph.close();
}

if (report('nothing-opens-by-itself-on-load') > 0) process.exitCode = 1;
done();
