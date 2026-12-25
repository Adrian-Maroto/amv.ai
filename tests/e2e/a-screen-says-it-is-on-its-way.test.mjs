/* A SCREEN SAYS IT IS ON ITS WAY (owner, Dec 22, queue 41; Dec 23, queue 58).

   "For all the pages there should be some sort of loader ... so it's clear that it refreshed or like
   you went to a new tab." First that was AMV's mark and a thin blue line. "I don't mean like the
   loader thing ... I mean like the ghost things ... the whole screen ... None of this blue line
   thing." So:
   - a refresh: quiet blocks where the screen's title, box and rows will be, in the shape of the
     screen that is coming, and bars where the recent chats will be - before the app's code is here;
   - another screen: the same, for a quarter of a second. The screen is drawn FIRST, under it, and can
     be pressed - nobody waits for the ghost;
   - a list: quiet rows where the rows will be; one small thing: a ring;
   - nothing moves for somebody who asked for less movement. */
import { chromium } from 'playwright';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { serveApp, LAUNCH } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const { url, server } = await serveApp({ apiBase: '' });
const browser = await chromium.launch(LAUNCH);
const signedIn = () => { try { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); localStorage.setItem('amv_user', JSON.stringify({ name: 'Kim', email: 'kim@example.com', ini: 'K' })); localStorage.setItem('amv_a_' + btoa('kim@example.com').replace(/=/g, ''), JSON.stringify({ email: 'kim@example.com', name: 'Kim' })); localStorage.setItem('amv_seen_tour', '1'); } catch (e) {} };
const hold = async (page, re) => { let free, hits = 0; const held = new Promise(r => { free = r; }); await page.route(re, async (r) => { hits++; await held; await r.continue().catch(() => {}); }); return { free: () => free(), hits: () => hits }; };
const APP = /\/app\.[0-9a-f]+\.js/;
const painted = (page) => page.waitForFunction(() => performance.getEntriesByType('paint').length > 0, null, { timeout: 15000 });
/* What a ghost looks like: how many blocks are drawn, whether it covers what it stands for, and that
   it is quiet - no block in the accent, nothing that travels. */
const look = (page, id = 'vc-load') => page.evaluate((id) => { const g = document.getElementById(id), host = g && g.parentElement.getBoundingClientRect(), b = g && g.getBoundingClientRect(), c = g && getComputedStyle(g), probe = document.createElement('i'); probe.style.color = 'var(--accent)'; document.body.appendChild(probe); const accent = getComputedStyle(probe).color; probe.remove();
  const back = document.querySelector('#vc > .pay-top'), from = back ? back.getBoundingClientRect().bottom : host ? host.top : 0;   /* choosing a plan has its way back in its own top row: the ghost starts under it */
  const bl = g ? [...g.querySelectorAll('.gh i')].filter(e => e.getClientRects().length && e.getBoundingClientRect().width > 4) : [], r = bl.map(e => e.getBoundingClientRect());
  return { shown: !!g && c.display !== 'none' && +c.opacity > .1, shape: document.documentElement.dataset.gh, n: bl.length, covers: !!g && Math.abs(b.width - (host.width - (g.parentElement.offsetWidth - g.parentElement.clientWidth))) < 3 && b.bottom >= host.bottom - 3 && Math.abs(b.top - from) < 3, solid: !!g && c.backgroundColor !== 'rgba(0, 0, 0, 0)', through: !!g && c.pointerEvents === 'none', accent: bl.some(e => getComputedStyle(e).backgroundColor === accent), fits: r.every(x => x.left >= host.left - 1 && x.right <= host.right + 1), says: g && [g.getAttribute('role'), g.getAttribute('aria-label')].join(' '),
    moves: g ? g.getAnimations({ subtree: true }).some(a => a.effect.getKeyframes().some(k => k.transform || k.left || k.width)) : null, breath: g ? g.getAnimations({ subtree: true }).length : 0, recents: [...document.querySelectorAll('.gh-rec i')].filter(e => e.getClientRects().length).length, line: !!document.querySelector('.vc-bar, #vc-bar, #set-bar') }; }, id);

for (const [w, h] of [[1280, 820], [390, 844]]) {
  const phone = w < 500; section('A visit, ' + (phone ? 'on a phone' : 'on a computer'));
  for (const [path, shape, least] of [['/', 'again', 4], ['/#/crew', 'cards', 8], ['/#/usage', 'rows', 8]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: phone }); await ctx.addInitScript(signedIn);
    const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    const code = await hold(page, APP); await page.goto(url + path, { waitUntil: 'commit' }); await painted(page);
    const a = await look(page);
    ok(a.shown && a.shape === shape && (shape === 'again' ? a.n === least : a.n >= least) && a.covers && a.solid && a.fits && !a.accent, path + ' before the app’s code is here: the ghost of that screen (' + shape + '), nothing in blue', a);
    ok(a.says === 'status Loading' && a.breath === 1 && !a.moves && !a.line, 'a screen reader hears that it is loading; it breathes and nothing travels', a);
    ok(phone || a.recents >= 6, 'and bars where the recent chats will be', a.recents);
    code.free(); await page.waitForFunction(() => window._BUNDLE_READY && document.getElementById('vc').firstElementChild, null, { timeout: 30000 });
    const t = await page.evaluate(async () => { const g = document.getElementById('vc-load'); for (let i = 0; i < 80 && getComputedStyle(g).display !== 'none'; i++) await new Promise(r => setTimeout(r, 25)); return { over: getComputedStyle(g).display === 'none', at: performance.now() - performance.getEntriesByType('paint')[0].startTime, bars: [...document.querySelectorAll('.gh-rec')].filter(e => e.getClientRects().length).length }; });
    ok(t.over && t.at > 300 && !t.bars, 'then the screen, and the ghost was no flash', t);
    ok(!errors.length, 'no page errors', errors.slice(0, 3)); await ctx.close();
  }
}

section('A refresh in the middle of a conversation');
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 }, serviceWorkers: 'block' }); await ctx.addInitScript(signedIn); const page = await ctx.newPage();
  await page.goto(url + '/', { waitUntil: 'load' }); await page.waitForFunction(() => window._BUNDLE_READY && document.querySelector('.chome-greet'), null, { timeout: 30000 });
  await page.evaluate(() => { const c = newConvObj('Bread'); c.msgs = [{ r: 'u', c: 'How do I bake bread?' }, { r: 'a', c: 'Mix, wait, bake.' }]; S.convs = [c]; S.cur = c.id; setTab('chat'); });
  const code = await hold(page, APP); await page.reload({ waitUntil: 'commit' }); await painted(page); await page.waitForTimeout(150);
  const a = await look(page); ok(a.shown && a.shape === 'talk' && a.n === 12 && a.fits, 'the ghost is a conversation: what was said on one side, an answer on the other', a); code.free(); await ctx.close();
}

section('Nobody signed in');
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } }), page = await ctx.newPage(); const code = await hold(page, APP);
  await page.goto(url + '/', { waitUntil: 'commit' }); await painted(page); const a = await look(page); ok(a.shown && a.recents === 0, 'no bars for chats that are not on their way', a); code.free(); await ctx.close();
}

section('The app’s code never comes');
{
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 } }), page = await ctx.newPage();
  await page.route(APP, r => r.abort()); await page.goto(url + '/', { waitUntil: 'load' }).catch(() => {});
  await page.waitForSelector('#amv-load-failed', { timeout: 15000 });
  const r = await page.evaluate(() => ({ ghost: getComputedStyle(document.getElementById('vc-load')).display, says: document.getElementById('amv-load-failed').textContent.slice(0, 60) }));
  ok(r.ghost === 'none' && r.says.length > 20, 'the notice says so, and no ghost goes on breathing under it', r); await ctx.close();
}

const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } }); await ctx.addInitScript(signedIn);
const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
await page.goto(url + '/', { waitUntil: 'load' }); await page.waitForFunction(() => window._BUNDLE_READY && document.querySelector('.chome-greet'), null, { timeout: 30000 }); await page.waitForTimeout(1500);

section('Another screen');
for (const [t, shape] of [['crew', 'cards'], ['plans', 'plans'], ['handoff', 'rows'], ['chat', 'home']]) {
  const kids = await page.evaluate((t) => { setTab(t); window.__t0 = performance.now(); return document.getElementById('vc').childElementCount; }, t), a = await look(page);
  ok(kids > 0 && a.through, t + ': the screen is drawn first, and a press goes through to it', { kids, through: a.through });
  ok(a.shown && a.shape === shape && a.n >= 6 && a.covers && a.solid && !a.accent && !a.moves && !a.line, 'its ghost stands over it: blocks, no line, nothing in blue', a);
  const over = await page.evaluate(async () => { const g = document.getElementById('vc-load'); for (let i = 0; i < 120 && getComputedStyle(g).display !== 'none'; i++) await new Promise(r => setTimeout(r, 20)); return Math.round(performance.now() - window.__t0); });
  ok(over > 200 && over < 1500, 'and it is gone in well under a second', over);
}

section('A screen with something still on its way');
/* One ghost until the screen is here (owner, Dec 23: "a loader and then another loader"), never a ghost
   and then grey rows and then the screen. Only a part that takes longer has rows of its own. */
const opened = async (re, never) => {
  const fresh = await browser.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block' }); await fresh.addInitScript(signedIn);
  const p = await fresh.newPage(), file = never ? await p.route(re, r => r.abort()) : await hold(p, re);
  await p.goto(url + '/', { waitUntil: 'commit' }); await p.waitForFunction(() => window._BUNDLE_READY && document.querySelector('.chome-greet'), null, { timeout: 30000 }); await p.waitForTimeout(1000);
  await p.evaluate(() => { document.getElementById('cookie-consent-banner')?.remove(); });
  return { p, file, close: () => fresh.close(), at: () => p.evaluate(() => ({ ghost: getComputedStyle(document.getElementById('vc-load')).display !== 'none', rows: [...document.querySelectorAll('#vc .skel')].filter(e => e.getClientRects().length).length, title: (document.querySelector('#vc h1, #vc h2') || {}).textContent, list: document.querySelectorAll('.tk2-row').length })) };
};
{
  const o = await opened(/\/integrations-view\.js/), { p } = o; await p.evaluate(() => setTab('tasks')); await p.waitForTimeout(1500);
  const a = await o.at(); ok(o.file.hits() > 0 && a.ghost && /Tasks/.test(a.title), 'its file is on its way: the ghost stays, over the title a screen reader finds', a);
  /* Every frame from here until it is there: what somebody sees. */
  await p.evaluate(() => { window.__f = []; const f = () => { const g = document.getElementById('vc-load'), up = getComputedStyle(g).display !== 'none', rows = [...document.querySelectorAll('#vc .skel')].some(e => e.getClientRects().length), here = !!document.querySelector('.tk2-row'), k = up ? 'ghost' : rows ? 'rows' : here ? 'screen' : 'nothing'; if (window.__f.at(-1) !== k) window.__f.push(k); requestAnimationFrame(f); }; f(); });
  o.file.free(); await p.waitForSelector('.tk2-row', { timeout: 20000 }); await p.waitForTimeout(900); const seen = await p.evaluate(() => window.__f), b = await o.at();
  ok(seen.join() === 'ghost,screen' && !b.ghost && !b.rows && b.list > 5, 'then the screen itself, and nothing in between', { seen, b }); await o.close();
}
{
  const o = await opened(/\/country-catalog\.js/), { p } = o; await p.evaluate(() => setTab('tasks')); await p.waitForFunction(() => document.querySelector('.tk2') && getComputedStyle(document.getElementById('vc-load')).display === 'none', null, { timeout: 15000 });
  const a = await o.at(); ok(o.file.hits() > 0 && a.rows >= 4 && /Tasks/.test(a.title), 'only its list takes long: the screen is there, with quiet rows where the list will be', a);
  o.file.free(); await p.waitForSelector('.tk2-row', { timeout: 20000 }); const b = await o.at(); ok(!b.rows && !b.ghost, 'and they are gone when it is here, with no second ghost', b); await o.close();
}
{
  const o = await opened(/\/integrations-view\.js/, true), { p } = o; await p.evaluate(() => setTab('tasks'));
  const said = await p.waitForSelector('[data-lazy-retry]', { timeout: 20000 }).then(() => true, () => false); await p.waitForTimeout(500); const a = await o.at();
  ok(said && !a.ghost, 'it never comes: the ghost goes, and the screen says so with Try again', a);
  await p.unroute(/\/integrations-view\.js/); await p.click('[data-lazy-retry]'); ok(await p.waitForSelector('.tk2-row', { timeout: 20000 }).then(() => true, () => false), 'which brings it'); await o.close();
}

section('Settings: another pane');
{
  await page.evaluate(() => { closeOvr(); S.settingsPane = 'account'; setTab('settings'); }); await page.waitForFunction(() => document.querySelector('.sn-btn'), null, { timeout: 15000 }); await page.waitForTimeout(700);
  await page.evaluate(() => { [...document.querySelectorAll('.sn-btn')].find(b => /Privacy/.test(b.textContent)).click(); }); await page.waitForFunction(() => getComputedStyle(document.getElementById('set-gh')).display !== 'none', null, { timeout: 5000, polling: 20 }).catch(() => {});
  const a = await look(page, 'set-gh'), r = await page.evaluate(() => ({ title: (document.querySelector('.set-pane .set-title') || {}).textContent, clear: (() => { const n = document.querySelector('.settings-nav').getBoundingClientRect(), g = document.getElementById('set-gh').getBoundingClientRect(); return g.left >= n.right - 1; })() }));
  ok(a.shown && a.n >= 8 && a.covers && a.solid && !a.accent && r.clear && /Privacy/.test(r.title), 'the pane has its ghost, and the list beside it stays', { a, r });
  await page.waitForTimeout(700); ok(await page.evaluate(() => getComputedStyle(document.getElementById('set-gh')).display === 'none'), 'and it goes');
}

section('Less movement asked for');
{
  const c2 = await browser.newContext({ viewport: { width: 1280, height: 820 }, reducedMotion: 'reduce' }); await c2.addInitScript(signedIn); const p = await c2.newPage(); const code = await hold(p, APP);
  await p.goto(url + '/', { waitUntil: 'commit' }); await painted(p); const m = await look(p); ok(m.shown && m.breath === 0 && m.n >= 4, 'the ghost stands still', m);
  code.free(); await p.waitForFunction(() => window._BUNDLE_READY && document.querySelector('.chome-greet'), null, { timeout: 30000 }); await p.waitForTimeout(1300);
  const r = await p.evaluate(async () => { setTab('crew'); const g = document.getElementById('vc-load'), seen = new Set(); for (let i = 0; i < 40; i++) { const c = getComputedStyle(g); if (c.display !== 'none') seen.add(c.opacity); await new Promise(r => setTimeout(r, 20)); } return { seen: [...seen], over: getComputedStyle(g).display === 'none' }; }); ok(r.seen.join() === '1' && r.over, 'and it is there, then it is not: no fading', r); await c2.close();
}

section('The grey word is gone');
{
  const ROOT = new URL('../../', import.meta.url).pathname, files = []; const walk = (d) => { for (const f of readdirSync(d)) { const p = d + '/' + f; if (statSync(p).isDirectory()) { if (!/\/(worker|i18n|fonts|admin|market)$/.test(p)) walk(p); } else if (/\.js$/.test(f)) files.push(p); } }; walk(ROOT + 'src');
  const bad = []; for (const f of files) { const s = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')); s.split('\n').forEach((l, i) => { if (/>\s*(?:'\s*\+\s*escH\(T\(')?Loading(?:…|\\u2026)/.test(l) && !/sr-only|fd-loading/.test(l)) bad.push(f.replace(ROOT, '') + ':' + (i + 1)); }); }
  ok(files.length > 80 && !bad.length, 'nothing draws "Loading…" as a line of text; it is there for a screen reader only', bad);
}

ok(!errors.length, 'no page errors', errors.slice(0, 3));
await browser.close(); server.close(); report(); done();
