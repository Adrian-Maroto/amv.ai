/* RECENTS IS ONE LIST UNDER ONE HEADING.

   The owner, Dec 22, with a photo of the side bar they want: "It should look more like
   this for recents. Not that big. Anything that looks like that with that font looks vibe
   coded on AMV. I don't like the separation either. All chats together." Until then the
   chats were split into Today, Yesterday, Previous 30 days, October, each a small grey
   word like the small grey "Recent chats" above them all.

   Held as it is drawn, in the main side bar and in Coding's and Studio's own: the heading
   is the size of the names and white, it folds the list and is left as it was, nothing
   stands between two chats, and a name has its whole row. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { existsSync } from 'fs';

const seed = (page) => page.evaluate(() => {
  document.getElementById('cookie-consent-banner')?.remove(); localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true }));
  const n = Date.now(), d = 864e5, ages = [0, 1, 3, 9, 20, 45, 80, 400];
  S.convs = ages.map((a, i) => ({ id: 'n' + i, title: i ? 'Chat number ' + i : 'A chat whose name is long enough to reach the end of its row', msgs: [{ r: 'u', c: 'x' }], created: n - a * d, updated: n - a * d }));
  S.cur = 'n3'; S.starFilter = false; renderHist();
  _SESSIONS.length = 0; ['Newest', 'Older', 'Oldest'].forEach((title, i) => _SESSIONS.push({ id: 's' + i, kind: 'dev', title, updated: n - ages[i * 3] * d, state: { project: { 'a.html': '<p>a</p>' }, log: [] } }));
});
const look = (page, bar) => page.evaluate((bar) => {
  const lum = c => { const m = c.match(/[\d.]+/g).map(Number); return Math.round((m[0] * .3 + m[1] * .59 + m[2] * .11) * (m.length > 3 ? m[3] : 1)); };
  const text = e => { const r = document.createRange(); r.selectNodeContents(e); return Math.round(r.getBoundingClientRect().left); };
  const of = e => { const c = getComputedStyle(e), b = e.getBoundingClientRect(); return { px: parseFloat(c.fontSize), weight: +c.fontWeight, light: lum(c.color), left: text(e), h: Math.round(b.height) }; };
  const box = document.querySelector(bar.box), head = document.querySelector(bar.head), rows = [...document.querySelectorAll(bar.row)], names = [...document.querySelectorAll(bar.name)];
  return { width: Math.round(box.getBoundingClientRect().width), head: { ...of(head), says: head.textContent.trim(), open: head.getAttribute('aria-expanded'), of: head.getAttribute('aria-controls'), tag: head.tagName },
    rows: rows.map(e => ({ h: Math.round(e.getBoundingClientRect().height), top: Math.round(e.getBoundingClientRect().top) })), names: names.map(e => ({ ...of(e), says: e.textContent })),
    between: [...document.querySelector(bar.list).children].filter(e => !e.matches(bar.row)).map(e => e.textContent), icons: rows.flatMap(r => [...r.querySelectorAll('svg')]).filter(s => !s.closest('button')).length,
    shown: !!document.querySelector(bar.list).offsetParent && names.some(e => e.offsetParent), room: Math.round(rows[0].getBoundingClientRect().right - names[0].getBoundingClientRect().right), wide: box.scrollWidth - box.clientWidth };
}, bar);
const CHAT = { box: '#sb', head: '#hist-fold', list: '#hist', row: '#hist > .hi', name: '#hist .hi .hit' };
const CODING = { box: '#ws-side', head: '#ws-side .rec-h', list: '#ws-rec-l', row: '#ws-rec-l > .ws-rec-row', name: '#ws-rec-l .ws-rec-i' };

section('One heading, and every chat under it');
const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 860 } }), { page, errors } = app;
await seed(page); await page.mouse.move(900, 500); await page.waitForTimeout(250);
{
  const r = await look(page, CHAT);
  ok(r.head.says === 'Recents' && r.head.tag === 'BUTTON' && r.head.open === 'true' && r.head.of === 'hist', '"Recents", a button that says it is open and what it opens', r.head);
  ok(r.names.length === 8 && r.between.length === 0, 'eight chats from today to last year, and nothing between them', [r.names.length, r.between]);
  ok(r.names.map(n => n.says).join() === ['A chat whose name is long enough to reach the end of its row', 1, 2, 3, 4, 5, 6, 7].map(x => +x ? 'Chat number ' + x : x).join(), 'newest first', r.names.map(n => n.says));
  /* Owner, Dec 23: "make the chats smaller than the recent title", and the title "a bit smaller" too. */
  ok(r.names.every(n => n.px < r.head.px && n.px >= 12.5 && n.px <= 13.5) && r.head.px <= 14 && r.head.weight >= 500 && r.names.every(n => n.weight < 500), 'the names are small, 13 pixels, and the heading a little larger', [r.head, r.names[1]]);
  ok(r.head.light > 215 && r.names.every(n => n.light > 215), 'heading and names are white', [r.head.light, r.names.map(n => n.light)]);
  ok(r.names.every(n => Math.abs(n.left - r.head.left) <= 1) && r.icons === 0, 'the names begin where the heading does, with no icon before them', [r.head.left, r.names.map(n => n.left), r.icons]);
  ok(r.rows.every((x, i) => x.h >= 31 && x.h <= 34 && (!i || x.top - r.rows[i - 1].top <= 34)), 'and every row is as far from the next', r.rows);
  /* 240 for a day. Then: "sidebar has to look thicker ... they have some pretty thick sidebars". */
  ok(Math.abs(r.width - 288) <= 8 && r.wide <= 0, 'the side bar is 288 pixels wide', r.width);
  ok(r.room <= 14, 'a long name runs to the end of its row: nothing is kept free for a menu that is not shown', r.room);
}
{
  await page.hover('#hist .hi'); await page.waitForTimeout(250);
  const d = await page.evaluate(() => { const b = document.querySelector('#hist .hi .hidots'), r = b.getBoundingClientRect(), h = document.querySelector('#hist .hi .hit').getBoundingClientRect(); return { shown: +getComputedStyle(b).opacity > .5, over: h.right > r.left + 1, w: Math.round(r.width) }; });
  ok(d.shown && !d.over && d.w >= 20, 'pointed at, the menu is there and the name makes way for it', d);
}

section('At every text size, and with the size’s new names (owner, Dec 23, queue 59, 66, 67)');
{
  const at = (px) => page.evaluate(async (px) => { saveStr('amv_fs', px); _applyFontSize(); await new Promise(r => setTimeout(r, 420)); const f = (q) => parseFloat(getComputedStyle(document.querySelector(q)).fontSize), sb = document.getElementById('sb'); return { menu: f('#sb .snb'), head: f('.rec-h'), name: f('#hist .hi .hit'), chat: (() => { const i = document.createElement('i'); i.style.fontSize = 'var(--t-md)'; sb.appendChild(i); const v = parseFloat(getComputedStyle(i).fontSize); i.remove(); return v; })(), wide: Math.round(sb.getBoundingClientRect().width), over: sb.scrollWidth - sb.clientWidth, letters: Math.round((sb.getBoundingClientRect().width - 44) / f('#hist .hi .hit')) }; }, px);
  const v = []; for (const px of ['13', '14', '', '18']) v.push({ size: px || 'nothing chosen', ...await at(px) }); const all = v;
  ok(v.every(x => x.name < x.head && x.head < x.menu + .01 && x.name >= 12 && x.name <= x.chat && x.over <= 0), 'the names are smaller than the heading, the heading than the menu, none under 12 pixels', all);
  ok(v.every((x, i) => !i || (x.name >= v[i - 1].name && x.wide >= v[i - 1].wide)) && v[3].name > v[0].name + 1.5 && v.every(x => x.letters >= 18), 'a bigger size gives bigger names in a wider bar, so a name shows as much of itself', all);
  await at('');
  const names = async (stored) => page.evaluate(async (st) => { saveStr('amv_fs', st); _applyFontSize(); closeOvr(); S.settingsPane = 'appearance'; setTab('settings'); for (let i = 0; i < 100 && !document.querySelector('[data-fs]'); i++) await new Promise(r => setTimeout(r, 50)); const b = [...document.querySelectorAll('[data-fs]')], i = document.createElement('i'); i.style.fontSize = 'var(--t-md)'; document.body.appendChild(i); const px = parseFloat(getComputedStyle(i).fontSize); i.remove(); return { said: b.map(x => x.querySelector('.fs-lbl').textContent + ' ' + x.dataset.fs).join(), on: b.filter(x => x.getAttribute('aria-checked') === 'true').map(x => x.querySelector('.fs-lbl').textContent).join(), px }; }, stored);
  const fresh = await names(''), old = await names('14'), was = await names('16'), big = await names('18');
  ok(fresh.said === 'Extra small 13,Small 14,Default 16,Large 18' && fresh.on === 'Default' && Math.abs(fresh.px - 16) < .1, 'nobody chose: Default, which is the size that was called Large', fresh);
  ok(old.on === 'Small' && Math.abs(old.px - 14) < .1 && was.on === 'Default' && Math.abs(was.px - 16) < .1 && big.on === 'Large' && Math.abs(big.px - 18) < .1, 'whoever had chosen a size still sees that size, under its new name', { old, was, big });
  await page.click('[data-fs="16"]'); { const r = await page.evaluate(() => { const i = document.createElement('i'); i.style.fontSize = 'var(--t-md)'; document.body.appendChild(i); const px = parseFloat(getComputedStyle(i).fontSize); i.remove(); return { px, on: [...document.querySelectorAll('[data-fs]')].filter(x => x.getAttribute('aria-checked') === 'true').map(x => x.dataset.fs).join() }; }); ok(Math.abs(r.px - 16) < .1 && r.on === '16', 'and a press takes effect at once', r); }
  await page.evaluate(() => { saveStr('amv_fs', ''); _applyFontSize(); setTab('chat'); }); await page.waitForTimeout(500);
}

section('The arrow folds it, and it stays as it was left');
{
  await page.click('#hist-fold'); await page.waitForTimeout(250);
  let r = await look(page, CHAT);
  ok(!r.shown && r.head.open === 'false', 'folded: the list is gone, and the heading says so', [r.shown, r.head.open]);
  await page.evaluate(() => renderHist());
  ok(!(await look(page, CHAT)).shown, 'drawn again, it is still folded');
  await page.fill('#hist-search', 'number 4'); await page.waitForTimeout(400);
  r = await look(page, CHAT);
  ok(r.shown && r.names.length === 1 && r.head.open === 'true', 'a search shows what it found: never behind a folded heading', [r.shown, r.names.map(n => n.says)]);
  await page.fill('#hist-search', ''); await page.waitForTimeout(400);
  ok(!(await look(page, CHAT)).shown, 'and with the search gone it is folded again');
  await page.focus('#hist-fold'); await page.keyboard.press('Enter'); await page.waitForTimeout(250);
  r = await look(page, CHAT);
  ok(r.shown && r.names.length === 8 && r.head.open === 'true', 'the keyboard opens it', [r.shown, r.head.open]);
}

section('Coding\'s own side bar is the same list');
{
  await page.evaluate(() => { _wsLibrary ? _wsLibrary('script') : setTab('script'); }); await page.waitForSelector('#ws-side .ws-rec-row', { timeout: 45000 }); await page.mouse.move(900, 500); await page.waitForTimeout(250);
  let r = await look(page, CODING);
  ok(r.head.says === 'Recents' && r.names.map(n => n.says).join() === 'Newest,Older,Oldest' && r.between.length === 0, '"Recents" and the projects, nothing between them', [r.head.says, r.names.map(n => n.says), r.between]);
  ok(r.names.every(n => n.px < r.head.px && n.px <= 13.5 && n.light > 215 && Math.abs(n.left - r.head.left) <= 1) && r.head.weight >= 500 && Math.abs(r.width - 288) <= 8, 'as small, white, on the same edge, in a bar as wide', r);
  await page.click('#ws-side .rec-h'); await page.waitForTimeout(150); r = await look(page, CODING);
  ok(!r.shown && r.head.open === 'false' && await page.evaluate(() => document.activeElement.classList.contains('rec-h')), 'it folds, and the keyboard stays on it', r.head);
  await page.click('#ws-side .rec-h'); await page.waitForTimeout(150);
  ok((await look(page, CODING)).shown, 'and opens');
}
ok(errors.length === 0, 'no page errors', errors.slice(0, 3)); await app.close();

section('On a phone, and in Arabic');
{
  const app = await bootApp({ tab: 'chat', viewport: { width: 390, height: 844 }, hasTouch: true }), { page, errors } = app;
  await seed(page); await page.evaluate(() => toggleSb()); await page.waitForTimeout(450);
  let r = await look(page, CHAT);
  ok(r.head.h >= 44 && r.rows.every(x => x.h >= 44) && r.wide <= 0, 'the heading and every row are big enough to press', [r.head.h, r.rows.map(x => x.h)]);
  await page.evaluate(async () => { await _setLanguage('ar'); renderHist(); }); await page.waitForTimeout(300);
  const ar = await page.evaluate(() => { const b = document.getElementById('hist-fold'), s = b.querySelector('svg').getBoundingClientRect(), t = b.querySelector('span').getBoundingClientRect(); return { says: b.textContent.trim(), arrowAfter: s.right <= t.left + 1 }; });
  ok(/[\u0600-\u06ff]/.test(ar.says) && ar.arrowAfter, 'in Arabic it is in Arabic, and the arrow comes after the word', ar);
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3)); await app.close();
}

ok(!existsSync(new URL('recent-chats-are-grouped-by-when.test.mjs', import.meta.url)), 'and nothing holds the old groups any more');
report('recents-is-one-list'); done();
