/* A CHAT'S MENU IS FIVE THINGS (owner, Dec 13).

   The three dots beside a chat in the sidebar used to open ten entries with
   emoji (Open, Export as Markdown, Study mode, Archive among them) on the
   shared glass surface, which read as dark brown over the page. The owner
   asked for Rename, Star, Add to project, Share and Delete only, looking like
   the rest of AMV.

   Checked on the screen: the entries and their order, a line icon on each and
   no emoji, a solid surface from AMV's own colours in dark AND light, each
   entry doing what it says, Escape and a press outside closing it, the
   keyboard landing on the first entry, and the size of a press on a phone.
   Export stays reachable from Share; study mode stays on the chat's switch. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const seed = () => {
  localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true }));
  document.getElementById('cookie-consent-banner')?.remove();
  const now = Date.now();
  const a = newConvObj('Garden plan'); a.msgs = [{ r: 'u', c: 'Tomatoes or peppers?' }, { r: 'a', c: 'Both, in full sun.' }]; a.updated = now;
  const b = newConvObj('Trip to Porto'); b.msgs = [{ r: 'u', c: 'Three days in Porto' }, { r: 'a', c: 'Day one: Ribeira.' }]; b.updated = now - 1000;
  S.convs = [a, b].concat(S.convs.filter(x => x.msgs && x.msgs.length));
  S.workspaces = [{ id: 'w1', name: 'Home', icon: '🏡' }];
  renderHist();
  return [a.id, b.id];
};
const openMenu = (id) => page.evaluate((cid) => {
  document.querySelector('.hi[data-id="' + cid + '"] .hidots').click();
  const m = document.querySelector('.ctxm');
  return m ? { ids: [...m.querySelectorAll('.ctxi')].map(x => x.id), labels: [...m.querySelectorAll('.ctxi')].map(x => x.textContent.trim()), icons: [...m.querySelectorAll('.ctxi')].every(x => x.querySelector('svg path, svg polygon')), focus: document.activeElement && document.activeElement.id } : null;
}, id);
const surface = () => page.evaluate(() => {
  const m = document.querySelector('.ctxm'); const cs = getComputedStyle(m);
  const probe = document.createElement('div'); probe.style.background = 'var(--s2)'; document.body.appendChild(probe);
  const want = getComputedStyle(probe).backgroundColor; probe.remove();
  const rgb = cs.backgroundColor.match(/[\d.]+/g).map(Number);
  const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  const t = getComputedStyle(m.querySelector('.ctxi')).color.match(/[\d.]+/g).map(Number);
  return { bg: cs.backgroundColor, want, alpha: rgb.length < 4 ? 1 : rgb[3], blur: cs.backdropFilter || cs.webkitBackdropFilter || 'none', lum, text: (0.2126 * t[0] + 0.7152 * t[1] + 0.0722 * t[2]) / 255, warm: rgb[0] - rgb[2] };
});

let app = await bootApp({ tab: 'chat', user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
let { page, errors } = app;
const [gid, pid] = await page.evaluate(seed);

section('Five entries, in the order asked, each with a line icon and no emoji');
{
  const m = await openMenu(gid);
  ok(m && m.ids.join() === 'cm-rename,cm-star,cm-proj,cm-share,cm-del', 'Rename, Pin, Add to project, Share, Delete - and nothing else (Pin replaced Star, owner Dec 15)', m && m.ids);
  ok(m && m.labels.join('|') === 'Rename|Pin|Add to project|Share|Delete', 'the words are plain, with no emoji in front', m && m.labels);
  ok(m && m.icons, 'every entry has a drawn line icon');
  ok(m && m.focus === 'cm-rename', 'the keyboard lands on the first entry', m && m.focus);
  const r = await page.evaluate(() => ({ role: document.querySelector('.ctxm').getAttribute('role'), items: [...document.querySelectorAll('.ctxm .ctxi')].every(x => x.tagName === 'BUTTON' && x.getAttribute('role') === 'menuitem'), sep: document.querySelectorAll('.ctxm .ctxd').length, danger: document.querySelector('#cm-del').classList.contains('danger') }));
  ok(r.role === 'menu' && r.items, 'it is a menu of real buttons a screen reader can name', r);
  ok(r.sep === 1 && r.danger, 'Delete sits apart, marked as the one that removes', r);
}

section('A solid surface from AMV’s own colours in dark mode, not a brown glass');
{
  const s = await surface();
  ok(s.alpha === 1 && s.bg === s.want, 'the surface is the raised surface colour, fully solid', s);
  ok(!/blur/.test(s.blur), 'nothing behind it shows through', s.blur);
  ok(Math.abs(s.warm) < 12, 'the surface is neutral, not tinted brown', s);
  ok(s.text - s.lum > 0.5, 'the words read clearly against it', s);
}

section('The keyboard moves through it; Escape and a press outside close it');
{
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  ok(await page.evaluate(() => document.activeElement.id) === 'cm-proj', 'the arrow keys move down the entries');
  await page.keyboard.press('End');
  ok(await page.evaluate(() => document.activeElement.id) === 'cm-del', 'End goes to the last');
  await page.keyboard.press('ArrowDown');
  ok(await page.evaluate(() => document.activeElement.id) === 'cm-rename', 'and down from the last comes back to the first');
  await page.keyboard.press('Escape');
  ok(await page.evaluate(() => !document.querySelector('.ctxm')), 'Escape closes the menu');
  ok(await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('hidots')), 'and puts the keyboard back on the three dots', await page.evaluate(() => document.activeElement && document.activeElement.className));
  await openMenu(gid);
  await page.waitForTimeout(80);
  await page.mouse.click(900, 400);
  ok(await page.evaluate(() => !document.querySelector('.ctxm')), 'a press outside closes it');
  await openMenu(gid);
  await page.evaluate(() => document.querySelector('.hi[data-id] .hidots').closest('.hi').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 100, clientY: 200 })));
  ok(await page.evaluate(() => document.querySelectorAll('.ctxm').length === 1), 'opening it again leaves one menu, never two');
  await page.keyboard.press('Escape');
}

section('Each entry does what it says');
{
  await openMenu(gid);
  await page.click('#cm-star');
  ok(await page.evaluate((id) => S.convs.find(x => x.id === id).starred === true && !document.querySelector('.ctxm'), gid), 'Pin pins the chat and closes the menu');
  const again = await openMenu(gid);
  ok(again && again.labels[1] === 'Unpin', 'a pinned chat offers Unpin', again && again.labels);
  await page.click('#cm-star');
  ok(await page.evaluate((id) => !S.convs.find(x => x.id === id).starred, gid), 'Unpin takes the pin away');

  await openMenu(gid);
  await page.click('#cm-rename');
  await page.fill('#rn-input', 'Garden plan 2027');
  await page.click('#rn-save');
  ok(await page.evaluate((id) => S.convs.find(x => x.id === id).title === 'Garden plan 2027', gid), 'Rename renames it');

  await openMenu(gid);
  await page.click('#cm-proj');
  await page.click('.proj-pick[data-wid="w1"]');
  ok(await page.evaluate((id) => S.convs.find(x => x.id === id).wsId === 'w1', gid), 'Add to project puts it in the project chosen');

  await openMenu(gid);
  await page.click('#cm-share');
  /* Build 26 A211: sharing first shows what it exposes; the link is made on Create link. */
  await page.click('#share-make');
  await page.waitForSelector('#share-md', { timeout: 5000 }).catch(() => {});
  ok(await page.evaluate(() => !!document.getElementById('share-md')), 'Share opens sharing, where saving it as Markdown still is');
  await page.evaluate(() => closeOvr());

  await openMenu(pid);
  await page.click('#cm-del');
  ok(await page.evaluate((id) => !S.convs.some(x => x.id === id) && _CONV_SHELF.some(x => x.id === id && x.trashed), pid), 'Delete moves it to the trash, where it can still be restored');
}

section('Light mode: a solid light surface');
{
  await page.evaluate(() => _themeApply('light'));
  await openMenu(gid);
  await page.waitForTimeout(300);
  const s = await surface();
  ok(s.alpha === 1 && s.lum > 0.85 && Math.abs(s.warm) < 12 && !/blur/.test(s.blur), 'a light, solid, neutral surface', s);
  ok(s.lum - s.text > 0.5, 'dark words on it', s);
  const red = await page.evaluate(() => { const p = document.createElement('i'); p.style.color = 'var(--red-txt)'; document.body.appendChild(p); const want = getComputedStyle(p).color; p.remove(); return { want, del: getComputedStyle(document.getElementById('cm-del')).color, icon: getComputedStyle(document.querySelector('#cm-del svg')).color }; });
  ok(red.del === red.want && red.icon === red.want, 'Delete keeps its warning colour in light mode too', red);
  if (process.env.AMV_SHOTS) await page.screenshot({ path: process.env.AMV_SHOTS + '/chat-menu-light.png' });
  await page.keyboard.press('Escape');
  await page.evaluate(() => _themeApply('dark'));
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();

section('On a phone every entry is big enough to press');
{
  app = await bootApp({ tab: 'chat', viewport: { width: 390, height: 844 }, hasTouch: true, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
  ({ page, errors } = app);
  const [id] = await page.evaluate(seed);
  const r = await page.evaluate((cid) => {
    showConvMenu({ preventDefault(){}, clientX: 380, clientY: 300 }, cid);
    const m = document.querySelector('.ctxm').getBoundingClientRect();
    return { h: [...document.querySelectorAll('.ctxm .ctxi')].map(x => x.getBoundingClientRect().height), inside: m.left >= 0 && m.right <= innerWidth && m.top >= 0 && m.bottom <= innerHeight };
  }, id);
  ok(r.h.length === 5 && r.h.every(h => h >= 44), 'each entry is at least 44 pixels tall', r.h);
  ok(r.inside, 'the whole menu stays on the screen', r);
  if (process.env.AMV_SHOTS) await page.screenshot({ path: process.env.AMV_SHOTS + '/chat-menu-phone.png' });
  ok(errors.length === 0, 'no page errors on a phone', errors.slice(0, 3));
  await app.close();
}

if (report('a-chats-menu-is-five-things') > 0) process.exitCode = 1;
done();
