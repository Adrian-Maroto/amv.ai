/* THE MAIN SIDEBAR SCROLLS AS ONE (owner, Dec 15, queue 39, 40, 42).

   "The main chat sidebar has to be totally scrollable": with many chats the
   list scrolled in a small window under a fixed block of entries. Now the
   whole sidebar - entries, search and every chat - scrolls together, with the
   tools held at its foot, the way the leading assistants' do. It is a little
   wider, its white a touch softer, and in the narrow rail Build sits like the
   other icons instead of an arrow sticking out beside it. Coding's and
   Studio's own sidebars are left as they are (owner: "I like how they look"). */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const fill = (page) => page.evaluate(() => {
  localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove();
  const now = Date.now();
  S.convs = Array.from({ length: 60 }, (_, i) => { const c = newConvObj('Garden chat ' + (i + 1)); c.msgs = [{ r: 'u', c: 'x' }, { r: 'a', c: 'y' }]; c.updated = now - i * 3600e3 * 7; return c; });
  renderHist();
});

section('On a computer');
{
  const app = await bootApp({ tab: 'chat', viewport: { width: 1440, height: 800 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
  const { page, errors } = app;
  await fill(page); await page.waitForTimeout(400);
  const m = await page.evaluate(() => { const sb = document.getElementById('sb'), h = document.getElementById('hist');
    return { w: Math.round(sb.getBoundingClientRect().width), sbScrolls: sb.scrollHeight > sb.clientHeight + 100 && /auto|scroll/.test(getComputedStyle(sb).overflowY),
      histOwn: h.scrollHeight > h.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(h).overflowY) }; });
  /* It was 276, then 240 for a day (owner, Dec 22: "a bit smaller"); Dec 23: "it needs to be thicker". */
  ok(Math.abs(m.w - 288) <= 4, 'the sidebar is 288 pixels wide', m.w);
  ok(m.sbScrolls, 'the sidebar itself scrolls, entries and chats together', m);
  ok(!m.histOwn, 'not a small scrolling window of chats under a fixed block', m);
  await page.mouse.move(130, 450); await page.mouse.wheel(0, 30000); await page.waitForTimeout(400);
  const end = await page.evaluate(() => { const rows = [...document.querySelectorAll('#hist .hi')], last = rows[rows.length - 1].getBoundingClientRect(), foot = document.querySelector('#sb .sbfoot').getBoundingClientRect();
    const at = document.elementFromPoint(last.left + 40, last.top + last.height / 2);
    return { lastText: rows[rows.length - 1].textContent.trim(), lastVisible: last.top >= 0 && last.bottom <= foot.top + 1, pressable: !!at && rows[rows.length - 1].contains(at), footVisible: foot.bottom <= innerHeight + 1 && foot.height > 20, newChatGone: document.querySelector('#sb .snb').getBoundingClientRect().bottom < 60 }; });
  ok(/Garden chat 60/.test(end.lastText) && end.lastVisible && end.pressable, 'scrolled down, the oldest chat is on screen and can be pressed', end);
  /* The tools that sat at the foot are in the account menu since Dec 15
     (suggestion 31), so nothing there may cover the last chat. */
  ok(end.lastVisible, 'and nothing at the foot covers the last chat', end);
  ok(end.newChatGone, 'the entries at the top scrolled away with the rest', end);
  const col = await page.evaluate(() => { const p = document.createElement('i'); p.style.color = 'var(--tx)'; document.body.appendChild(p); const tx = getComputedStyle(p).color; p.remove();
    return { tx, row: getComputedStyle(document.querySelector('#hist .hi .hit')).color }; });
  ok(col.row !== col.tx && /^rgb\(2[23]\d, 2[23]\d, 2[23]\d\)$/.test(col.row), 'its white is a touch softer than the page\'s', col);
  if (process.env.AMV_SHOTS) await page.screenshot({ path: process.env.AMV_SHOTS + '/sidebar-scrolled.png' });

  section('In the narrow rail, Build sits like the other icons');
  await page.click('#tsb'); await page.waitForTimeout(400);
  await page.evaluate(() => document.querySelector('#sb .snb[data-tab="build"]').click()); await page.waitForTimeout(400);
  const rail = await page.evaluate(() => { const sb = document.getElementById('sb').getBoundingClientRect(), mid = sb.left + sb.width / 2;
    const ic = (sel) => { const s = document.querySelector(sel + ' svg'); const r = s.getBoundingClientRect(); return Math.round(r.left + r.width / 2 - mid); };
    const chev = document.querySelector('#sb .sb-chev'); const ch = chev ? chev.getBoundingClientRect() : { width: 0 };
    return { chevron: ch.width, build: ic('#sb .snb[data-tab="build"]'), crew: ic('#sb .snb[data-tab="crew"]'), coding: ic('#sb-build-sub .snb[data-tab="script"]') }; });
  ok(rail.chevron === 0, 'no arrow sticks out beside Build', rail);
  ok(Math.abs(rail.build - rail.crew) <= 2, 'Build\'s icon is centred like Crew\'s', rail);
  ok(Math.abs(rail.coding - rail.crew) <= 2, 'and Coding under it too', rail);
  if (process.env.AMV_SHOTS) await page.screenshot({ path: process.env.AMV_SHOTS + '/sidebar-rail.png', clip: { x: 0, y: 0, width: 220, height: 800 } });
  await page.click('#tsb'); await page.waitForTimeout(300);

  section('Coding\'s own sidebar is as wide as the main one');
  await page.evaluate(() => _wsLibrary('script'));
  await page.waitForSelector('#ws-side .ws-nav-i', { timeout: 45000 });
  const ws = await page.evaluate(() => Math.round(document.getElementById('ws-side').getBoundingClientRect().width));
  ok(Math.abs(ws - m.w) <= 4, 'so nothing moves sideways going from one to the other', { main: m.w, coding: ws });
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}

section('On a phone, the open menu scrolls to the oldest chat');
{
  const app = await bootApp({ tab: 'chat', viewport: { width: 390, height: 844 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
  const { page, errors } = app;
  await fill(page); await page.waitForTimeout(300);
  await page.click('#tsb'); await page.waitForTimeout(500);
  await page.mouse.move(150, 500); await page.mouse.wheel(0, 30000); await page.waitForTimeout(400);
  const r = await page.evaluate(() => { const rows = [...document.querySelectorAll('#hist .hi')], l = rows[rows.length - 1].getBoundingClientRect(); return { top: Math.round(l.top), bottom: Math.round(l.bottom), vh: innerHeight }; });
  ok(r.top >= 0 && r.bottom <= r.vh, 'the oldest chat comes on screen', r);
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}
if (report('the-main-sidebar-scrolls-as-one') > 0) process.exitCode = 1;
done();
