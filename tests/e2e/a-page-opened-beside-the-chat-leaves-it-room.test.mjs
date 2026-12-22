/* A PAGE OPENED BESIDE THE CHAT LEAVES IT ROOM (Dec 22).

   Pressing a page or a file in an answer opens it at the side. The rule that moved the
   chat aside for it had been switched off by a later one, so on every computer up to
   about 1600 wide it lay over half of the message box and of what was written - and it
   stayed there over the next chat, over Crew, over Settings. Its words were English for
   everybody.

   Measured with a real page open: nothing of the chat is under it at any width, both
   ways round; there is room to write; the menu gives way and comes back; the page goes
   when its chat does; the keyboard goes in and comes out; and it speaks the person's
   language, with nothing changed in English. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 860 }, user: { name: 'Dana', email: 'd@x.com', ini: 'D' } });
const { page, errors } = app;
await page.evaluate(() => { document.getElementById('cookie-consent-banner')?.remove(); const st = document.createElement('style'); st.textContent = '*{animation:none!important;transition:none!important}'; document.head.appendChild(st); });
const JS = 'const menu = ["bread"];\n' + Array.from({ length: 13 }, (_, i) => 'const n' + i + ' = ' + i + ';').join('\n');
const PLAIN = Array.from({ length: 14 }, (_, i) => 'x' + i + ' += ' + i).join('\n');
const start = () => page.evaluate(([js, plain]) => {
  closeOvr(); closeArtifact(); const c = newConvObj('Bakery'), d = newConvObj('Another'); d.msgs = [{ r: 'u', c: 'hi' }, { r: 'a', c: 'Hello.' }];
  c.msgs = [{ r: 'u', c: 'Make a page for my bakery with a menu and the opening hours' }, { r: 'a', c: 'Here it is.\n\n```html\n<!DOCTYPE html>\n<html><head><title>Bakery</title></head><body><h1>Bakery</h1></body></html>\n```\n\nDo you want the prices on it?' },
    { r: 'u', c: 'And two scripts for the shop' }, { r: 'a', c: 'Here they are.\n\n```js\n' + js + '\n```\n\n```python\n' + plain + '\n```\n\nDo you want them to run each morning?' }];
  S.convs = [c, d]; S.cur = c.id; setTab('chat'); renderHist(); renderChatMsgs();
}, [JS, PLAIN]);
/* On a busy machine a chat still being drawn can take the card away under the press. */
const open = async (n = 0) => { for (let i = 0; i < 6 && !(await isOpen()); i++) { await page.locator('#cm .art-card').nth(n).click(); await page.waitForFunction(() => document.querySelector('#art-panel.on') && document.body.classList.contains('art-open'), null, { timeout: 4000 }).catch(() => {}); } await page.waitForTimeout(60); };
const isOpen = () => page.evaluate(() => { const p = document.getElementById('art-panel'); return !!p && p.classList.contains('on'); });

section('Nothing of the chat is under it');
for (const dir of ['ltr', 'rtl']) for (const w of [390, 800, 901, 1024, 1280, 1440, 1920]) {
  await page.setViewportSize({ width: w, height: 860 }); await page.evaluate((d) => { document.documentElement.dir = d; }, dir); await start(); await open();
  const r = await page.evaluate(() => { const b = (e) => { const x = e.getBoundingClientRect(); return [Math.round(x.left), Math.round(x.right)]; }, p = b(document.getElementById('art-panel'));
    const under = [...document.querySelectorAll('#mta,#cm .mb.u,#cm .mb.ai > p,#cm .art-card,#cm .mact button,#vc .ibar button,#vc .ibar2 button')].filter(e => e.getClientRects().length).filter(e => { const x = b(e); return x[0] < p[1] - 1 && x[1] > p[0] + 1; }).map(e => e.id || e.className || e.tagName);
    return { panel: p, w: document.documentElement.clientWidth, under: under.slice(0, 5), write: b(document.getElementById('mta')), wide: document.documentElement.scrollWidth }; });
  const full = w <= 900;
  ok(full ? r.panel[0] === 0 && r.panel[1] === r.w : r.under.length === 0 && r.write[1] - r.write[0] >= 100 && (dir === 'rtl' ? r.panel[0] === 0 : r.panel[1] === r.w), w + ' wide, ' + dir + ': ' + (full ? 'it is the whole screen' : 'beside the chat, with room to write'), r);
}
await page.evaluate(() => { document.documentElement.dir = 'ltr'; });

section('The menu gives way, and comes back as it was');
{
  const menu = () => page.evaluate(() => [document.body.classList.contains('sb-rail'), Math.round(document.getElementById('sb').getBoundingClientRect().width), loadStr('amv_sb_rail') || '']);
  await page.setViewportSize({ width: 1280, height: 860 }); await start(); const a = await menu(); await open(); const b = await menu(); await page.click('#art-x'); const c = await menu();
  ok(!a[0] && a[1] > 200 && b[0] && b[1] <= 64 && !c[0] && c[1] === a[1], 'icons while a page is open on a laptop, the whole menu after', { a, b, c });
  ok(c[2] === a[2] && b[2] === a[2], 'and nothing is remembered as their choice', { a, b, c });
  await open(); await page.evaluate(() => toggleSb()); const d = await menu(); await page.click('#art-x'); const e = await menu();
  ok(!d[0] && !e[0] && d[2] === '0', 'one they open themselves stays open', { d, e });
  await page.evaluate(() => toggleSb()); await open(); await page.click('#art-x'); const f = await menu(); ok(f[0], 'one they had folded stays folded', f); await page.evaluate(() => toggleSb());
  await open(); await page.evaluate(() => { toggleSb(); toggleSb(); }); await page.click('#art-x'); const h = await menu(); ok(h[0] && h[2] === '1', 'and so does one they fold while the page is open', h); await page.evaluate(() => toggleSb());
  await page.setViewportSize({ width: 1920, height: 900 }); await start(); await open(); const g = await menu(); ok(!g[0] && g[1] > 200, 'and on a wide screen it is left alone', g); await page.click('#art-x');
  await page.setViewportSize({ width: 1280, height: 860 });
}

section('It belongs to the chat it was opened from');
{
  await start(); await open(); await page.evaluate(() => { const c = getCurConv(); c.msgs.push({ r: 'u', c: 'Yes' }, { r: 'a', c: 'Added.' }); renderChatMsgs(); }); ok(await isOpen(), 'it stays while that chat goes on');
  for (const [k, go] of [['another chat', () => loadConv(S.convs[1].id)], ['a new chat', () => newChat()], ['Crew', () => setTab('crew')], ['Settings', () => setTab('settings')]]) {
    await start(); await open(); await page.evaluate(go); await page.waitForTimeout(120);
    const s = await page.evaluate(() => ({ on: document.getElementById('art-panel').classList.contains('on'), open: document.body.classList.contains('art-open'), rail: document.body.classList.contains('sb-rail') }));
    ok(!s.on && !s.open && !s.rail, 'and goes when somebody opens ' + k, s);
  }
}

section('With the keyboard');
{
  await start(); await page.locator('#cm .art-card').first().focus(); await page.keyboard.press('Enter'); await page.waitForFunction(() => document.querySelector('#art-panel.on')); await page.waitForTimeout(80);
  const a = await page.evaluate(() => { const p = document.getElementById('art-panel'); return { in: p.contains(document.activeElement), role: p.getAttribute('role'), name: p.getAttribute('aria-label') }; });
  ok(a.in && a.role === 'region' && a.name === 'Bakery', 'it goes into the page that opened, which says its name', a);
  await page.keyboard.press('Escape'); const b = await page.evaluate(() => ({ on: document.getElementById('art-panel').classList.contains('on'), at: document.activeElement.className })); ok(!b.on && /art-card/.test(b.at), 'Escape closes it, back on the card it came from', b);
  await open(); await page.click('#art-share'); await page.waitForSelector('.share-modal'); await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press('Escape');
  const s = [await page.evaluate(() => !!document.querySelector('.share-modal')), await isOpen()]; ok(!s[0] && s[1], 'with the share window over it, that goes first and the page stays', s); await page.keyboard.press('Escape'); ok(!(await isOpen()), 'and then the page');
  await open(); await page.click('#mta'); await page.keyboard.type('And'); await page.keyboard.press('Escape'); ok(await isOpen(), 'but not while they are writing'); await page.fill('#mta', '');
}

section('In the person’s language');
{
  const words = () => page.evaluate(() => { const t = (s) => [...document.querySelectorAll(s)].map(e => e.textContent.trim()); return { cards: t('#cm .art-card-title'), subs: t('#cm .art-card-sub'), tabs: t('#art-panel .art-tab'), sub: t('#art-panel .art-head-sub')[0], foot: t('#art-panel .art-foot .btn'), x: document.getElementById('art-x').getAttribute('aria-label') }; });
  const share = () => page.evaluate(() => { document.getElementById('art-share').click(); const m = document.querySelector('.share-modal'); return [m.querySelector('.share-title').textContent, m.querySelector('.share-sub').textContent, ...[...m.querySelectorAll('button')].map(b => b.textContent)]; });
  await start(); await open(); const e = await words(), es = await share();
  ok(e.cards.join('|') === 'Bakery|menu|Python snippet' && e.subs.join('|') === 'Web page|JavaScript file \u00b7 14 lines|Python file \u00b7 14 lines' && e.tabs.join() === 'Preview,Code' && e.foot.join() === 'Download,Share', 'in English it is what it was', e);
  ok(es[0] === 'Share this page' && /AMV keeps no copy\.$/.test(es[1]) && !/artifact|branded|encoded/i.test(es.join()), 'and the share window says it in plain words', es);
  await page.evaluate(async () => { closeOvr(); saveStr('amv_lang', 'ar'); await _i18nLoadPack('ar'); _applyDir(); _translateUI(); }); await start(); await open(); const a = await words(), as = await share();
  const all = [...a.subs, ...a.tabs, a.sub, ...a.foot, a.x, a.cards[2], ...as].map(s => s.replace(/JavaScript|Python|AMV/g, '')), left = all.filter(s => /[A-Za-z]{2}/.test(s));
  ok(left.length === 0 && all.every(s => /[\u0600-\u06ff]/.test(s)), 'in Arabic every word of both is Arabic', { left, a });
  ok(a.cards[0] === 'Bakery' && a.cards[1] === 'menu', 'and what they named themselves is left alone', a.cards);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-page-opened-beside-the-chat-leaves-it-room') > 0) process.exitCode = 1;
done();
