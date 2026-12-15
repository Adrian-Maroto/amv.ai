/* THE FONT ARRIVING MOVES NOTHING.

   The page is drawn at once in a fallback and the real fonts (Inter, Source
   Serif 4, JetBrains Mono - served from AMV's own address since Dec 15) are
   used when they are there in time. Every suite here ran with the font host
   unreachable, so the swap never happened in a test - and GitHub's runners,
   which CAN reach it, measured the Crew heading moving on every phone load.
   Three causes, all found by replaying the fonts late:

     · the metric-matched fallback named only Arial, Helvetica Neue and Roboto,
       none of which a Linux machine or a Chromebook has, so it failed and the
       page was drawn in a much wider font;
     · it was the REGULAR face used for every weight, so bold headings were six
       per cent too narrow and re-wrapped;
     · the h1/h2 rule named Space Grotesk without its fallback at all.

   So this replays the real font files, from fixtures, arriving 900ms late, and
   measures layout shift on the screens people open first, phone and desktop.
   Those three are fixed, and the page now also asks for display=optional, so
   a font that arrives late is not swapped in at all - see the last section. */
import { createServer } from 'http';
import { readFileSync } from 'fs';
import { chromium } from 'playwright';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { LAUNCH } from '../lib/harness.mjs';
import { makeEnv, serveArtifact } from '../lib/live-backend.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const FONTS = join(ROOT, 'tests', 'fixtures', 'fonts');
const worker = (await import(join(ROOT, 'amv-backend.js') + '?fonts=' + Date.now())).default;
const env = makeEnv({});
const api = createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const headers = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (v != null) headers.set(k, String(v));
  const r0 = new Request('http://localhost:' + api.address().port + req.url, { method: req.method, headers,
    body: (req.method === 'GET' || req.method === 'HEAD') ? undefined : Buffer.concat(chunks) });
  Object.defineProperty(r0, 'cf', { value: { country: 'ES' } });
  const r = await worker.fetch(r0, env, { waitUntil() {}, passThroughOnException() {} });
  const o = {}; r.headers.forEach((v, k) => { o[k] = v; }); res.writeHead(r.status, o); res.end(Buffer.from(await r.arrayBuffer()));
});
await new Promise(r => api.listen(0, r));
const site = await serveArtifact(0, 'http://localhost:' + api.address().port);
const SITE = 'http://localhost:' + site.address().port;
const browser = await chromium.launch(LAUNCH);
const errors = [];

async function measure(hash, width) {
  const phone = width === 390;
  const ctx = await browser.newContext({ viewport: { width, height: phone ? 844 : 900 }, locale: 'en-US', hasTouch: phone, isMobile: phone });
  let served = 0;
  /* The type is served from AMV's own address since Dec 15 (LAYER A506):
     the real files, from public/fonts, each held back 900ms. */
  await ctx.route(/\/fonts\/[a-z0-9-]+\.woff2$/, async (route) => {
    const m = /\/fonts\/([a-z0-9-]+\.woff2)$/.exec(route.request().url());
    await new Promise(r => setTimeout(r, 900));
    served++;
    return route.fulfill({ status: 200, contentType: 'font/woff2', body: readFileSync(join(ROOT, 'public', 'fonts', m[1])) });
  });
  await ctx.addInitScript(() => {
    try { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); } catch (e) {}
    window.__cls = 0; window.__src = [];
    try { new PerformanceObserver(l => { for (const e of l.getEntries()) { window.__cls += e.value;
      window.__src.push((e.sources || []).map(x => { const n = x.node; const el = n && (n.nodeType === 3 ? n.parentElement : n);
        /* Where it was and where it went, so a failure on a machine this
           cannot be reproduced on still says what moved and by how much. */
        const r = (q) => [q.x, q.y, q.width, q.height].map(Math.round).join(',');
        return (el && (el.id || el.className || el.tagName)) + ':' + (n && (n.textContent || '').trim().slice(0, 24))
          + ' [' + r(x.previousRect) + ' -> ' + r(x.currentRect) + '] @' + Math.round(e.startTime) + 'ms'; }).join(' | ')); } })
      .observe({ type: 'layout-shift', buffered: true }); } catch (e) {}
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(SITE + '/#/' + hash, { waitUntil: 'load' });
  /* Since Dec 12 body text is the system font (owner), so the one web font
     left to arrive is the display face. */
  await page.waitForFunction(() => [...document.fonts].some(f => f.family === 'Inter' && f.status === 'loaded'), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(700);
  const r = await page.evaluate(() => ({ cls: window.__cls, src: window.__src.slice(0, 3),
    fonts: [...document.fonts].filter(f => f.status === 'loaded' && f.family === 'Inter').length }));
  await ctx.close();
  return Object.assign(r, { served });
}

for (const [label, width] of [['phone', 390], ['desktop', 1280]]) {
  section('The fonts arrive late, on a ' + label);
  for (const hash of ['crew', 'chat', 'settings']) {
    const r = await measure(hash, width);
    ok(r.served > 0 && r.fonts >= 1, hash + ': the real fonts really arrived', r);
    ok(r.cls < 0.001, hash + ': and nothing on the page moved when they did', { cls: +r.cls.toFixed(5), src: r.src });
  }
}

section('The page asks for fonts that never swap in late');
{
  /* display=optional: the real font is used if it is there at once (every
     visit after the first, from cache) and otherwise the page keeps the
     metric-matched fallback for good. "swap" re-lays the text whenever the
     font lands - measured moving the Crew heading on GitHub's runners even
     with the fallback tuned, because two machines never draw fonts exactly
     alike. No swap is the only version that holds everywhere. */
  const css = readFileSync(join(ROOT, 'styles.css'), 'utf8');
  const real = (css.match(/@font-face\{font-family:'(?:Inter|Source Serif 4|JetBrains Mono)'[^}]*\}/g) || []);
  ok(real.length >= 3, 'the page defines its own faces', real.length);
  ok(real.every(f => /font-display:optional/.test(f)), 'and every one is display:optional', real.filter(f => !/font-display:optional/.test(f)).map(f => f.slice(0, 80)));
}

section('The first paint waits for the whole shell, not half a header');
{
  /* Measured on a busy machine: the parser yielded after the shortcuts button
     and before the avatar, that half-header was painted, and the avatar landing
     moved Sign up and Log in 76px - 3 loads in 24 at 8x CPU throttle, 0 of 24
     with the hold. A load that happens to be fast cannot show it, so the hold
     is pinned here by structure: it must be in the head, and what it waits for
     must come after everything the header is made of. */
  const html = readFileSync(join(ROOT, 'public', 'index.html'), 'utf8');
  const head = html.slice(0, html.indexOf('</head>'));
  const hold = (head.match(/<link\b[^>]*rel="expect"[^>]*>/) || [''])[0];
  ok(/blocking="render"/.test(hold), 'the head holds the first paint on an element of the page', hold);
  const target = (/href="#([\w-]+)"/.exec(hold) || [])[1] || '';
  const at = target ? html.indexOf('id="' + target + '"') : -1;
  const last = Math.max(html.indexOf('id="nav-av"'), html.indexOf('id="abody"'));
  ok(at > last && last > 0, 'and that element comes after the whole header and body shell', { target, at, last });
  ok(at > 0 && at < html.indexOf('<script src="/app.'), 'but before the bundle, so the paint never waits on the code', { target, at });
}

section('The fallback is ready on a machine with no Arial');
{
  /* Linux and ChromeOS have Arial's metric twins, not Arial. The fallback has
     to name them or it fails, and a failed fallback is the wide default font. */
  const css = readFileSync(join(ROOT, 'styles.css'), 'utf8');
  const faces = css.match(/@font-face\{[^}]*font-family:'Inter fallback'[^}]*\}/g) || [];
  const serif = css.match(/@font-face\{font-family:'Source Serif fallback'[^}]*\}/g) || [];
  ok(serif.length >= 2 && serif.every(f => /Liberation Serif/.test(f) && /Tinos/.test(f) && /size-adjust/.test(f)),
     'the answer face has a measured fallback too, naming Times\' Linux twins', serif.map(f => f.slice(0, 80)));
  /* Space Grotesk is no longer asked for (Dec 15, queue 44: every title is
     in the device's own sans), so only Inter's pair is left. */
  ok(faces.length >= 2, 'a regular and a bold fallback face for each font still used', faces.length);
  ok(!/Space\+Grotesk|Space Grotesk'/.test(readFileSync(join(ROOT, 'index.html'), 'utf8')), 'and the display face is no longer downloaded at all');
  ok(faces.every(f => /Liberation Sans/.test(f) && /Arimo/.test(f)), 'and every one names Arial’s Linux twins', faces.map(f => f.slice(0, 80)));
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await browser.close(); site.close(); api.close();
report();
done();
