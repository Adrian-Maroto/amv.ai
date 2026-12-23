/* THE CODE EDITOR IS COLOURED AS YOU TYPE (research register F033: "a
   syntax-aware editor"; it was a plain text area).

   The text area stays what you type in, select in and what a screen reader
   reads; the same text is drawn coloured exactly behind it:
     · keywords, strings and comments in the code colours AMV uses everywhere;
     · the coloured layer says exactly what the text area holds, after typing
       too, and sits exactly behind it - same box, same font, same padding -
       and scrolls with it;
     · a file whose language is not read correctly is left as it was;
     · switching to light mode recolours it. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 1440, height: 900 } });
const { page, errors } = app;
const open = (path) => page.evaluate(async (path) => {
  _DEV.activePath = path; _devRenderTree(); _devShowActive();
  for (let k = 0; k < 80 && !(document.querySelector('#dev-code-ed[data-hl]') || (window._codeEditor && k > 10)); k++) await new Promise(x => setTimeout(x, 50));
  await new Promise(x => requestAnimationFrame(() => requestAnimationFrame(x)));
}, path);
await page.evaluate(async () => {
  document.getElementById('cookie-consent-banner')?.remove();
  window._wsNew('script');
  for (let k = 0; k < 80 && !(typeof _devSetFile === 'function' && document.getElementById('dev-shell')); k++) await new Promise(x => setTimeout(x, 50));
  _devSetFile('app.js', '// totals\nfunction total(items){\n  return items.reduce((a, b) => a + b.price, 0);\n}\nconst NAME = "cafe";\n' + Array.from({ length: 80 }, (_, i) => 'const line' + i + ' = ' + i + ';').join('\n'), 'js');
  _devSetFile('notes.md', '# Notes\nfunction is just a word here', 'md');
  _DEV.atHome = false; _DEV.log.push({ role: 'ai', text: 'Opened the project.' }); try { _devRenderLog(); _devRenderProject(); } catch (e) {}
  await new Promise(x => setTimeout(x, 200));
  document.querySelector('.dev-tx-b[data-tx="code"]').click();
});
await open('app.js');

section('Keywords, strings and comments are coloured');
{
  const r = await page.evaluate(() => {
    const pre = document.querySelector('.code-ed-hl'), ta = document.getElementById('dev-code-ed');
    const of = (c) => [...pre.querySelectorAll('.' + c)].map(x => x.textContent);
    return { has: !!pre, hidden: pre && pre.getAttribute('aria-hidden'), kw: of('t-kw').slice(0, 4), str: of('t-str'), com: of('t-com'), same: pre && pre.textContent === ta.value + '\n', label: ta.getAttribute('aria-label') };
  });
  ok(r.has && r.hidden === 'true', 'a coloured layer is drawn behind the editor, hidden from screen readers', r);
  ok(JSON.stringify(r.kw) === '["function","return","const","const"]' && r.str.includes('"cafe"') && r.com[0] === '// totals', 'keywords, the string and the comment each in their colour', r);
  ok(r.same && r.label === 'app.js - editable', 'it says exactly what the editor holds, and the editor is still the labelled control', r);
}

section('The colours are really on the screen');
{
  /* Read from a picture of the editor, not from the page's structure: a
     layer that exists but is painted over is not a coloured editor. */
  /* Once the ghost of the screen has gone: it stands over the first half second of any screen. */
  await page.waitForFunction(() => !document.querySelector('.scr-ghost.on'));
  const box = await page.locator('#dev-code-ed').boundingBox();
  const png = await page.screenshot({ clip: { x: box.x, y: box.y, width: Math.min(700, box.width), height: 200 } });
  const r = await page.evaluate(async (b64) => {
    const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode();
    const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    /* Keyword colour (#c792ea in the dark theme) and the plain text colour. */
    let kw = 0, ink = 0; for (let k = 0; k < d.length; k += 4) { const R = d[k], G = d[k + 1], B = d[k + 2]; if (Math.abs(R - 0xc7) < 30 && Math.abs(G - 0x92) < 30 && Math.abs(B - 0xea) < 30) kw++; if (R > 200 && G > 200 && B > 200) ink++; }
    return { kw, ink };
  }, png.toString('base64'));
  ok(r.kw > 30 && r.ink > 30, 'a picture of the editor shows keyword-coloured and plain text', r);
}

section('It sits exactly behind the text you type, and stays there');
{
  const m = await page.evaluate(() => {
    const pre = document.querySelector('.code-ed-hl'), ta = document.getElementById('dev-code-ed');
    const a = pre.getBoundingClientRect(), b = ta.getBoundingClientRect(), cp = getComputedStyle(pre), ct = getComputedStyle(ta);
    const same = ['padding-top', 'padding-left', 'font-family', 'font-size', 'line-height', 'tab-size'].every(k => cp.getPropertyValue(k) === ct.getPropertyValue(k));
    const near = (u, v) => Math.abs(u - v) < 0.5;
    return { box: [__over(b.width, 300) && __over(b.height, 200), near(a.x, b.x), near(a.y, b.y), near(a.width, b.width), near(a.height, b.height)], size: [Math.round(b.width), Math.round(b.height)], same, colour: ct.color, caret: ct.caretColor };
  });
  ok(m.box.every(Boolean) && m.same, 'a real editor on the screen, and the layer has its box, padding, font and line height, drawn over it', m);
  ok(m.colour === 'rgba(0, 0, 0, 0)' && m.caret !== 'rgba(0, 0, 0, 0)', 'the editor’s own text is clear, and its cursor is not', m);
  await page.click('#dev-code-ed'); await page.keyboard.press('Control+End'); await page.keyboard.type('\nlet added = "new";');
  await page.waitForTimeout(100);
  const t = await page.evaluate(() => { const pre = document.querySelector('.code-ed-hl'), ta = document.getElementById('dev-code-ed'); return { same: pre.textContent === ta.value + '\n', kw: [...pre.querySelectorAll('.t-kw')].some(x => x.textContent === 'let'), str: [...pre.querySelectorAll('.t-str')].some(x => x.textContent === '"new"'), saved: _DEV.project['app.js'].content.endsWith('let added = "new";') }; });
  ok(t.same && t.kw && t.str && t.saved, 'typing is coloured at once, and the file really changed', t);
  /* Undo (the research's acceptance for this row: syntax, save, undo, dirty state). */
  /* A synthetic keystroke is one undo step in Chromium (checked: the same on a
     file with no coloured layer), so press undo until the typing is gone. */
  for (let k = 0; k < 40 && await page.evaluate(() => /let added|\nlet|\n$/.test(document.getElementById('dev-code-ed').value.slice(-30))); k++) await page.keyboard.press('Control+z');
  await page.waitForTimeout(1200);
  const u = await page.evaluate(() => { const pre = document.querySelector('.code-ed-hl'), ta = document.getElementById('dev-code-ed'); return { gone: !/let added/.test(ta.value), same: pre.textContent === ta.value + '\n', saved: !/let added/.test(_DEV.project['app.js'].content) }; });
  ok(u.gone && u.same && u.saved, 'undo takes the typing back, in the editor, in its colours and in the saved file', u);
  const s = await page.evaluate(async () => { const pre = document.querySelector('.code-ed-hl'), ta = document.getElementById('dev-code-ed'); ta.scrollTop = 300; ta.dispatchEvent(new Event('scroll')); await new Promise(x => setTimeout(x, 30)); return [ta.scrollTop, pre.scrollTop]; });
  ok(s[0] > 0 && s[0] === s[1], 'and it scrolls with the editor', s);
}

section('A file in a language it does not read is left as it was');
{
  await open('notes.md');
  const r = await page.evaluate(() => { const ta = document.getElementById('dev-code-ed'); return { layer: !!document.querySelector('.code-ed-hl'), colour: getComputedStyle(ta).color, hl: ta.getAttribute('data-hl') }; });
  ok(!r.layer && r.colour !== 'rgba(0, 0, 0, 0)' && !r.hl, 'no coloured layer, and its text drawn as before', r);
}

section('Light mode recolours it');
{
  await open('app.js');
  const r = await page.evaluate(async () => {
    const kw = () => getComputedStyle(document.querySelector('.code-ed-hl .t-kw')).color, txt = () => getComputedStyle(document.querySelector('.code-ed-hl')).color;
    const probe = document.createElement('div'); probe.style.color = 'var(--tx)'; document.body.appendChild(probe);
    const dark = { kw: kw(), txt: txt(), tx: getComputedStyle(probe).color };
    document.body.classList.add('light'); await new Promise(x => setTimeout(x, 50));
    const light = { kw: kw(), txt: txt(), tx: getComputedStyle(probe).color };
    document.body.classList.remove('light'); probe.remove();
    return { dark, light };
  });
  ok(r.dark.kw !== r.light.kw && r.dark.txt === r.dark.tx && r.light.txt === r.light.tx && r.dark.txt !== r.light.txt, 'keywords and plain text take the light theme’s colours', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('the-code-editor-is-coloured-as-you-type') > 0) process.exitCode = 1;
done();
