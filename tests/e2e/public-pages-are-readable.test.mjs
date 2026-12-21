/* THE PUBLIC PAGES ARE READABLE (Build 21 audit AMV21-137).

   The pages AMV serves to people who are not signed in - password reset, a
   game joined by link, a shared conversation with its report form - had
   action labels and links below the 4.5:1 text contrast WCAG asks for:
   "Set new password" 3.20:1, "Join" 4.36:1, the shared page's buttons
   3.67:1 and its light-mode footer link 3.55:1. Each page is produced by the
   real Worker, opened in a real browser in dark and light, at 320 and 1440
   wide, and every visible piece of text is measured against the colour
   actually behind it - at rest, and each action hovered and focused. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { BROWSER, LAUNCH } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'public-contrast.' + process.pid + '.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { DB, resetPage, gamePage, sharePage };\n');
const W = await import(harness + '?t=' + Date.now());
const quiet = console.log; console.log = (...a) => { if (String(a[0]).startsWith('AUDIT')) return; quiet(...a); };

const kv = new Map();
const env = { JWT_SECRET: 'j'.repeat(40), APP_URL: 'https://amv.test', SUPPORT_EMAIL: 'help@amv.test',
  AMV_KV: { async get(k) { return kv.has(k) ? kv.get(k) : null; }, async put(k, v) { kv.set(k, String(v)); }, async delete(k) { kv.delete(k); },
    async list({ prefix } = {}) { return { keys: [...kv.keys()].filter(k => k.startsWith(prefix || '')).map(name => ({ name })), list_complete: true }; } } };
const GID = 'g'.repeat(24), SID = 'sharedpage1';
await W.DB.put(env, 'game', GID, { title: 'Friday quiz', prompts: [{ id: 'p1', text: 'Best snack?', options: ['Crisps', 'Fruit'] }, { id: 'p2', text: 'Why?' }] });
await W.DB.put(env, 'share', SID, { title: 'Trip plan', owner: 'a@amv.test', msgs: [{ r: 'u', c: 'Plan a weekend in Lisbon' }, { r: 'a', c: 'Day one: Alfama and the castle.' }] });
/* A link that is still good: an unknown token opens the expired page (Build 26 A198). */
kv.set('reset:abc', JSON.stringify({ email: 'reader@x.com', at: Date.now() }));
const pages = {
  reset: await (await W.resetPage(new Request('https://api.amv.test/reset?token=abc'), env)).text(),
  game: await (await W.gamePage(new Request('https://api.amv.test/g/' + GID), env, GID)).text(),
  share: await (await W.sharePage(new Request('https://api.amv.test/c/' + SID), env, SID)).text(),
};

/* Every element under `root` with text of its own: its colour against the
   first opaque background behind it, and the threshold for its size (3:1
   at 24px, or 18.66px bold; 4.5:1 otherwise). Installed in each page. */
const MEASURE = `window.__measure = (root) => {
  const rgb = s => { const m = String(s).match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(',').map(x => parseFloat(x)); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = c => [c.r, c.g, c.b].map(v => v / 255).map(v => v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)).reduce((n, v, i) => n + v * [.2126, .7152, .0722][i], 0);
  const bgOf = el => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c && c.a > 0.5) return c; } return { r: 255, g: 255, b: 255, a: 1 }; };
  const out = [];
  for (const el of [root, ...root.querySelectorAll('*')]) {
    const own = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
    if (!own) continue;
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    if (cs.visibility !== 'visible' || cs.display === 'none' || r.width === 0 || r.height === 0) continue;
    const fg = rgb(cs.color), bg = bgOf(el); if (!fg) continue;
    const L1 = lum(fg), L2 = lum(bg), ratio = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
    const px = parseFloat(cs.fontSize), large = px >= 24 || (px >= 18.66 && +cs.fontWeight >= 700);
    out.push({ text: own.slice(0, 40), ratio: Math.round(ratio * 100) / 100, need: large ? 3 : 4.5 });
  }
  return out;
};`;

const browser = await BROWSER.launch(LAUNCH);
for (const [name, html] of Object.entries(pages)) {
  for (const scheme of ['dark', 'light']) {
    for (const width of [320, 1440]) {
      section(name + ' page, ' + scheme + ', ' + width + ' wide');
      const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme });
      const page = await ctx.newPage();
      await page.route('**/*', r => r.request().url().startsWith('https://api.amv.test/') ? r.fulfill({ status: 200, contentType: 'text/html', body: html }) : r.abort());
      await page.goto('https://api.amv.test/' + name);
      await page.addScriptTag({ content: MEASURE }).catch(async () => { await page.evaluate(MEASURE); });
      if (!(await page.evaluate(() => typeof window.__measure === 'function'))) await page.evaluate(MEASURE);
      if (name === 'share') await page.evaluate(() => { const d = document.querySelector('details.rep'); if (d) d.open = true; });
      const rest = await page.evaluate(() => window.__measure(document.body));
      const low = rest.filter(x => x.ratio < x.need);
      ok(rest.length > 3 && low.length === 0, 'every piece of text meets its contrast (' + rest.length + ' measured)', low);
      /* Each action, hovered, then focused from the keyboard. */
      const acts = await page.$$('button:not([disabled]), a.cta, .foot a, summary');
      const hovered = [], rings = [];
      for (const a of acts) {
        if (!(await a.isVisible())) continue;
        await a.hover();
        hovered.push(...(await a.evaluate(el => window.__measure(el))));
        await page.mouse.move(0, 0);
        await a.focus();
        await page.keyboard.press('Shift');
        rings.push(await a.evaluate(el => { const cs = getComputedStyle(el); return { text: el.textContent.trim().slice(0, 30), ring: (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || /rgb/.test(cs.boxShadow) }; }));
      }
      const bad = hovered.filter(x => x.ratio < x.need);
      ok(hovered.length > 0 && bad.length === 0, 'its ' + hovered.length + ' action labels stay readable when hovered', bad);
      ok(rings.length > 0 && rings.every(r => r.ring), 'and each action shows where the keyboard is', rings.filter(r => !r.ring));
      await ctx.close();
    }
  }
}
await browser.close();
report(); done();
