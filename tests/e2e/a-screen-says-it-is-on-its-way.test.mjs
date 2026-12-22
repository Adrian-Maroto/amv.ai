/* A SCREEN SAYS IT IS ON ITS WAY (owner, Dec 22, queue 41).

   "For all the pages there should be some sort of loader ... so it's clear that it refreshed or like
   you went to a new tab." A refresh showed the bars and an empty page; another section was simply
   there, as if nothing had been pressed; and about thirty places said "Loading…" in small grey
   letters. Now:
   - the page itself: the mark, in the middle, from the first paint until the first screen;
   - another screen: a thin line across its top. The screen is drawn FIRST - the line never makes
     anybody wait - and it holds only while something is really on its way;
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

for (const [w, h] of [[1280, 820], [390, 844]]) {
  section('The first screen of a visit, ' + (w < 500 ? 'on a phone' : 'on a computer'));
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500 }); await ctx.addInitScript(signedIn);
  const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
  const code = await hold(page, APP);
  await page.goto(url + '/', { waitUntil: 'commit' });
  await page.waitForFunction(() => performance.getEntriesByType('paint').length > 0, null, { timeout: 15000 });
  const look = () => page.evaluate(() => { const l = document.getElementById('vc-load'), m = l && l.querySelector('.vc-load-m'), b = m && m.getBoundingClientRect(), v = document.getElementById('mc').getBoundingClientRect(); const top = b && document.elementsFromPoint(b.x + b.width / 2, b.y + b.height / 2);
    return { shown: !!l && getComputedStyle(l).display !== 'none', middle: !!b && Math.abs(b.width - 44) < 4 && Math.abs(b.x + b.width / 2 - (v.x + v.width / 2)) < 2 && Math.abs(b.y + b.height / 2 - (v.y + v.height / 2)) < 2, says: l && l.getAttribute('role') + ' ' + l.getAttribute('aria-label'), bars: Math.abs(document.getElementById('anav').getBoundingClientRect().height - 58) < 16, moves: l ? l.getAnimations({ subtree: true }).map(a => a.effect.getKeyframes().some(k => k.transform)) : [] }; });
  const a = await look();
  ok(a.shown && a.middle && a.bars, 'before the app’s code is here: the mark, in the middle of the page', a);
  ok(a.says === 'status Loading', 'and a screen reader hears that it is loading', a.says);
  ok(a.moves.length === 1 && !a.moves[0], 'it breathes and does not move about', a.moves);
  code.free();
  await page.waitForFunction(() => window._BUNDLE_READY && document.getElementById('vc').firstElementChild, null, { timeout: 30000 });
  const b = await look(); ok(!b.shown, 'the first screen takes its place at once', b);
  const line = await page.evaluate(() => document.getElementById('vc-bar').getAnimations().length); ok(line === 0, 'and the first screen has no line across it: the mark said it already', line);
  ok(!errors.length, 'no page errors', errors.slice(0, 3)); await ctx.close();
}

section('The app’s code never comes');
{
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 } }), page = await ctx.newPage();
  await page.route(APP, r => r.abort()); await page.goto(url + '/', { waitUntil: 'load' }).catch(() => {});
  await page.waitForSelector('#amv-load-failed', { timeout: 15000 });
  const r = await page.evaluate(() => ({ mark: getComputedStyle(document.getElementById('vc-load')).display, says: document.getElementById('amv-load-failed').textContent.slice(0, 60) }));
  ok(r.mark === 'none' && r.says.length > 20, 'the notice says so, and the mark does not go on breathing under it', r); await ctx.close();
}

const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } }); await ctx.addInitScript(signedIn);
const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
await page.goto(url + '/', { waitUntil: 'load' }); await page.waitForFunction(() => window._BUNDLE_READY && document.querySelector('.chome-greet'), null, { timeout: 30000 }); await page.waitForTimeout(1500);

section('Another section');
{
  for (const t of ['crew', 'plans', 'handoff', 'chat']) {
    const r = await page.evaluate(async (t) => {
      const b = document.getElementById('vc-bar'), t0 = performance.now(); setTab(t); const drawn = performance.now() - t0, kids = document.getElementById('vc').childElementCount;
      const v = document.getElementById('mc').getBoundingClientRect(), wide = () => b.getBoundingClientRect().width / v.width; const seen = []; let over = 0;
      for (let i = 0; i < 60 && !over; i++) { await new Promise(r => requestAnimationFrame(r)); const c = getComputedStyle(b); if (+c.opacity > .5) seen.push(+wide().toFixed(2)); else if (seen.length && !b.getAnimations().length) over = performance.now() - t0; await new Promise(r => setTimeout(r, 30)); }
      const box = b.getBoundingClientRect(); return { kids, drawn: Math.round(drawn), first: seen[0], most: Math.max(...seen), grew: seen.length > 1 && seen[seen.length - 1] > seen[0], over: Math.round(over), top: Math.round(box.top - v.top), tall: box.height };
    }, t);
    ok(r.kids > 0, t + ': the screen is drawn before the line has moved', r);
    ok(r.grew && r.most > .5 && r.top === 0 && r.tall === 2, 'a thin line runs across its top', r);
    ok(r.over > 200 && r.over < 3000, 'and is gone when the screen is there', r.over);
  }
}

section('A section with something on its way');
{
  const fresh = await browser.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block' }); await fresh.addInitScript(signedIn);
  const p2 = await fresh.newPage(); const file = await hold(p2, /\/(integrations-view|country-catalog)\.js/);
  await p2.goto(url + '/', { waitUntil: 'commit' }); await p2.waitForFunction(() => window._BUNDLE_READY && document.querySelector('.chome-greet'), null, { timeout: 30000 }); await p2.waitForTimeout(1000);
  await p2.evaluate(() => { document.getElementById('cookie-consent-banner')?.remove(); setTab('tasks'); }); await p2.waitForTimeout(1300);
  const at = () => p2.evaluate(() => ({ line: +getComputedStyle(document.getElementById('vc-bar')).opacity, wide: document.getElementById('vc-bar').getBoundingClientRect().width / document.getElementById('mc').getBoundingClientRect().width, rows: [...document.querySelectorAll('#vc .skel')].filter(e => e.getClientRects().length).length, title: (document.querySelector('#vc h1, #vc h2') || {}).textContent, words: document.getElementById('vc').innerText.replace(/\s+/g, ' ') }));
  const a = await at(); ok(file.hits() > 0 && a.line === 1 && a.wide > .5 && a.wide < 1, 'the line holds, short of the end, while its file is fetched', a);
  ok(a.rows >= 4 && /Tasks/.test(a.title), 'under it: the title, and quiet rows where the rows will be', a);
  file.free(); await p2.waitForSelector('.tk2-row', { timeout: 20000 }); await p2.waitForFunction(() => !document.getElementById('vc-bar').getAnimations().length && +getComputedStyle(document.getElementById('vc-bar')).opacity === 0, null, { timeout: 8000 });
  const b = await at(); ok(b.line === 0 && b.rows === 0, 'and both are gone when it is here', { line: b.line, rows: b.rows }); await fresh.close();
}

section('Settings: another pane');
{
  await page.evaluate(() => { closeOvr(); S.settingsPane = 'account'; setTab('settings'); }); await page.waitForFunction(() => document.querySelector('.sn-btn'), null, { timeout: 15000 }); await page.waitForTimeout(700);
  const r = await page.evaluate(async () => { const go = [...document.querySelectorAll('.sn-btn')].find(b => /Privacy/.test(b.textContent)); go.click(); const b = document.getElementById('set-bar'); /* drawn in the next frames, and a busy machine draws them late */ for (let i = 0; i < 40 && b.getBoundingClientRect().width <= 5; i++) await new Promise(r => setTimeout(r, 25)); const box = b.getBoundingClientRect(), v = document.querySelector('.settings-shell').getBoundingClientRect(); const c = getComputedStyle(b); return { on: +c.opacity, w: box.width, top: Math.round(box.top - v.top), title: (document.querySelector('.set-pane .set-title') || {}).textContent }; });
  ok(r.on === 1 && r.w > 5 && r.top <= 2 && /Privacy/.test(r.title), 'the line runs across the window', r);
}

section('Less movement asked for');
{
  const c2 = await browser.newContext({ viewport: { width: 1280, height: 820 }, reducedMotion: 'reduce' }); await c2.addInitScript(signedIn); const p = await c2.newPage(); const code = await hold(p, APP);
  await p.goto(url + '/', { waitUntil: 'commit' }); await p.waitForFunction(() => performance.getEntriesByType('paint').length > 0);
  const m = await p.evaluate(() => { const l = document.querySelector('.vc-load-m'); return { n: l.getAnimations().length, seen: +getComputedStyle(l).opacity, w: l.getBoundingClientRect().width }; }); ok(m.n === 0 && m.seen === 1 && m.w > 30, 'the mark stands still', m);
  code.free(); await p.waitForFunction(() => window._BUNDLE_READY && document.querySelector('.chome-greet'), null, { timeout: 30000 }); await p.waitForTimeout(800);
  const r = await p.evaluate(async () => { setTab('crew'); const out = []; for (let i = 0; i < 8; i++) { out.push(document.getElementById('vc-bar').getAnimations().length); await new Promise(r => setTimeout(r, 60)); } return out; }); ok(r.every(x => x === 0), 'and no line runs', r); await c2.close();
}

section('The grey word is gone');
{
  const ROOT = new URL('../../', import.meta.url).pathname, files = []; const walk = (d) => { for (const f of readdirSync(d)) { const p = d + '/' + f; if (statSync(p).isDirectory()) { if (!/\/(worker|i18n|fonts|admin|market)$/.test(p)) walk(p); } else if (/\.js$/.test(f)) files.push(p); } }; walk(ROOT + 'src');
  const bad = []; for (const f of files) { const s = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')); s.split('\n').forEach((l, i) => { if (/>\s*(?:'\s*\+\s*escH\(T\(')?Loading(?:…|\\u2026)/.test(l) && !/sr-only|fd-loading/.test(l)) bad.push(f.replace(ROOT, '') + ':' + (i + 1)); }); }
  ok(files.length > 80 && !bad.length, 'nothing draws "Loading…" as a line of text; it is there for a screen reader only', bad);
}

ok(!errors.length, 'no page errors', errors.slice(0, 3));
await browser.close(); server.close(); report(); done();
