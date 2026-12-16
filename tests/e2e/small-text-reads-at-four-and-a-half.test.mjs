/* SMALL TEXT READS AT 4.5:1 (Build 24 audit A19, A20).

   A20 - the usage count (11px, the fill blue on its own tint) measured
         3.67:1 in dark, and the selected plan tab's price (11px, muted grey on
         the darker selected surface) 3.99:1 in light. Measured here as the
         screen draws them: the text colour against the background it really
         sits on, layers composited, in both themes.
   A19 - the accent swatches were 34x44 ovals on a phone; the colour is a
         round dot inside a 44px target now, named, saying which is chosen. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const contrast = (page, sel) => page.evaluate((sel) => {
  const el = document.querySelector(sel); if (!el) return null;
  const rgba = (s) => { const m = s.match(/[\d.]+/g) || [0, 0, 0, 0]; return { r: +m[0], g: +m[1], b: +m[2], a: m[3] == null ? 1 : +m[3] }; };
  const over = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
  const layers = []; for (let n = el; n; n = n.parentElement) { const c = rgba(getComputedStyle(n).backgroundColor); if (c.a > 0) layers.push(c); }
  let bg = { r: 255, g: 255, b: 255, a: 1 }; const root = rgba(getComputedStyle(document.body).backgroundColor); if (root.a > 0) bg = over(root, bg);
  for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg);
  const fg = over(rgba(getComputedStyle(el).color), bg);
  const L = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const a = L(fg), b = L(bg); return { ratio: +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2), size: getComputedStyle(el).fontSize };
}, sel);

for (const light of [false, true]) {
  section(light ? 'Light' : 'Dark');
  const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 860 }, user: { name: 'Ana', email: 'ana@x.com', ini: 'A' } });
  const { page, errors } = app;
  await page.evaluate((light) => { document.getElementById('cookie-consent-banner')?.remove(); document.body.classList.toggle('light', light); }, light);
  await page.evaluate(async () => { setTab('usage'); for (let i = 0; i < 40 && !document.querySelector('.vrow-n'); i++) await new Promise(r => setTimeout(r, 100)); });
  const u = await contrast(page, '.vrow-n');
  ok(u && u.ratio >= 4.5, 'the usage count reads at ' + (u && u.ratio) + ':1', u);
  await page.evaluate(async () => { saveStr('amv_plan', 'free'); S.plan = 'free'; await _lazyLoad('settings-panes.js', () => typeof window._renderSetPaneInner === 'function'); openUpgrade('pro'); await new Promise(r => setTimeout(r, 300)); });
  const p = await contrast(page, '.upg .upg-pick.on .upg-pick-p');
  ok(p && p.ratio >= 4.5, 'the selected plan tab’s price reads at ' + (p && p.ratio) + ':1', p);
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}

section('A19: accent swatches on a phone');
{
  const app = await bootApp({ tab: 'chat', viewport: { width: 390, height: 844 }, user: { name: 'Ana', email: 'ana@x.com', ini: 'A' } });
  const { page } = app;
  const r = await page.evaluate(async () => {
    document.getElementById('cookie-consent-banner')?.remove();
    S.settingsPane = 'appearance'; setTab('settings'); await _lazyLoad('settings-panes.js', () => typeof window._renderSetPaneInner === 'function'); renderSetPane(); await new Promise(x => setTimeout(x, 300));
    const sw = [...document.querySelectorAll('.accent-sw')];
    const dots = sw.map(b => { const d = b.querySelector('.accent-dot') || b; const r = d.getBoundingClientRect(), br = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), tw: Math.round(br.width), th: Math.round(br.height), name: b.getAttribute('aria-label'), pressed: b.getAttribute('aria-pressed') }; });
    sw[2] && sw[2].click(); await new Promise(x => setTimeout(x, 50));
    return { n: sw.length, dots, after: sw.map(b => b.getAttribute('aria-pressed')) };
  });
  ok(r.n >= 8 && r.dots.every(d => d.w === d.h && d.w >= 24), 'every coloured dot is round (' + (r.dots[0] && r.dots[0].w + 'x' + r.dots[0].h) + ')', r.dots.slice(0, 3));
  ok(r.dots.every(d => d.tw >= 44 && d.th >= 44), 'inside a 44px target', r.dots.slice(0, 2));
  ok(r.dots.every(d => d.name) && r.after.filter(x => x === 'true').length === 1 && r.after[2] === 'true', 'each is named, and the one chosen says so', { names: r.dots.map(d => d.name).slice(0, 4), after: r.after });
  await app.close();
}
report();
done();
