/* GREY TO WHITE ON EVERY SCREEN (queue item 35, owner Dec 15: "no more grey
   colour, just white ... check every screen, and icons plain with no box").

   Item 15 did the chat screen. This goes through the rest - Settings, Usage,
   Help, Team, Billing, Connections, Crew, Coding - and holds three things:
   no label is shouted in small spaced-out capitals any more (sentence case,
   as the leading assistants write theirs); what names a field, a card or a
   place you can go is in the text colour; and the quieter text in dark mode
   is a light grey that reads as secondary, not as grey. Crew's job icons are
   drawn plain, with no tile behind them. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 800 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); });

const scan = () => page.evaluate(() => {
  const tok = (v) => { const p = document.createElement('i'); p.style.color = 'var(' + v + ')'; document.body.appendChild(p); const c = getComputedStyle(p).color; p.remove(); return c; };
  const shout = [];
  for (const e of document.querySelectorAll('body *')) {
    if (!e.offsetParent || ![...e.childNodes].some(c => c.nodeType === 3 && /[a-z]{2}/i.test(c.nodeValue))) continue;
    const cs = getComputedStyle(e); const ls = (parseFloat(cs.letterSpacing) || 0) / parseFloat(cs.fontSize);
    if (cs.textTransform === 'uppercase' || ls > 0.03) shout.push(e.className + ' :: ' + e.textContent.trim().slice(0, 24));
  }
  const col = (sel) => [...document.querySelectorAll(sel)].filter(e => e.offsetParent).map(e => getComputedStyle(e).color);
  return { TX: tok('--tx'), MU: tok('--mu'), shout, col: {
    labels: col('.lbl, .brg-l'), nav: col('.sn-btn'), cardHeads: col('.ss2 h3, .hc-group-h, .tsu-ws h3'),
    coding: col('.dev-upload-btn, .dev-repo'), sideHeads: col('#sb .sbl') },
    tiles: [...document.querySelectorAll('.cj-card-ic')].filter(e => e.offsetParent).map(e => getComputedStyle(e).backgroundColor) };
});

const screens = ['settings', 'usage', 'help', 'team', 'billing', 'integrations', 'crew', 'dev'];
for (const theme of ['dark', 'light']) {
  await page.evaluate((t) => _themeApply(t), theme);
  const seen = { labels: 0, nav: 0, cardHeads: 0, coding: 0, tiles: 0 };
  for (const t of screens) {
    await page.evaluate((t) => setTab(t), t);
    if (t === 'crew') await page.evaluate(() => __amvCards());
    await page.waitForTimeout(900);
    const r = await scan();
    section(theme + ' - ' + t);
    ok(r.shout.length === 0, 'no label in spaced-out capitals', r.shout.slice(0, 4));
    for (const k of ['labels', 'nav', 'cardHeads', 'coding']) {
      if (!r.col[k].length) continue; seen[k] += r.col[k].length;
      ok(r.col[k].every(c => c === r.TX), k + ' are in the text colour', [r.col[k].slice(0, 3), r.TX]);
    }
    if (r.col.sideHeads.length) ok(r.col.sideHeads.every(c => c !== r.TX), 'a sidebar section heading stays quieter than what it heads', r.col.sideHeads[0]);
    if (r.tiles.length) { seen.tiles += r.tiles.length; ok(r.tiles.every(b => b === 'rgba(0, 0, 0, 0)'), 'a job icon has no tile behind it', r.tiles.slice(0, 2)); }
    if (theme === 'dark' && t === 'settings') {
      const v = r.MU.match(/\d+/g).slice(0, 3).map(Number);
      ok(Math.min(...v) >= 185, 'quieter text in dark mode is a light grey, close to white', r.MU);
      if (process.env.AMV_SHOTS) await page.screenshot({ path: process.env.AMV_SHOTS + '/g2w-settings.png' });
    }
  }
  section(theme + ' - every kind was actually on a screen');
  for (const [k, n] of Object.entries(seen)) ok(n > 0, k + ' were found and measured', n);
}
await page.evaluate(() => _themeApply('dark'));

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('grey-to-white-on-every-screen') > 0) process.exitCode = 1;
done();
