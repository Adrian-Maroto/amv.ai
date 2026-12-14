/* A DESIGN DOWNLOADS AS A PICTURE AND AN SVG (Dec 13; research F075 "a design
   is exported as PNG at a measured size", F082 "SVG export"). Download offers
   the HTML file, a picture and an SVG:
     · the picture is the whole page at 1440 px wide (drawn at twice that for
       sharpness) and as tall as the page really is, measured in a sandboxed
       frame - and its pixels are the design's own colours;
     · the SVG carries the design with its scripts and handlers taken out;
     · the PDF is one valid page the size of the design (F076), every
       object where its cross-reference table says it is;
     · pictures from other sites cannot be drawn, and the download says how
       many were left out instead of pretending. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const TALL = '<!doctype html><html lang="en"><head><style>body{margin:0;background:#0b6e4f;color:#fff;font-family:system-ui}section{height:1100px}h1{margin:0;padding:40px}</style></head>'
  + '<body onload="alert(1)"><h1>Brew</h1><section></section><section style="background:#f2c14e"></section><script>document.title="ran"</script></body></html>';
const REMOTE = '<!doctype html><html lang="en"><body style="margin:0"><h1>Menu</h1><img src="https://example.com/a.jpg" width="20" height="20"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="1" height="1"></body></html>';

const app = await bootApp({ viewport: { width: 1440, height: 900 } });
const { page, errors } = app;
const make = (html, name) => page.evaluate(async ([html, name]) => {
  document.getElementById('cookie-consent-banner')?.remove();
  setTab('studio'); for (let i = 0; i < 80 && !window._wsStudioTx; i++) await new Promise(x => setTimeout(x, 100));
  const a = _studioNewArtifact(name, 'page', name); _studioSetHTML(html, name, a);
  _studioShowCanvas('x'); _studioRenderPreview(html); _studioRenderArtifacts();
  await new Promise(x => setTimeout(x, 400));
}, [html, name]);
const pick = async (label) => {
  await page.evaluate(() => { window.__amvLastExport = null; });
  await page.click('#st-download');
  const items = await page.evaluate(() => [...document.querySelectorAll('[role="menuitem"]')].map(x => x.textContent.trim()));
  await page.locator('[role="menuitem"]', { hasText: label }).click();
  for (let i = 0; i < 100; i++) { if (await page.evaluate(() => !!window.__amvLastExport)) break; await page.waitForTimeout(100); }
  return { items, out: await page.evaluate(() => window.__amvLastExport) };
};

section('Download offers the file, a picture and an SVG');
await make(TALL, 'Tall');
const dlP = page.waitForEvent('download');
const r = await pick('As a picture (PNG)');
const file = await dlP;
ok(JSON.stringify(r.items.slice(0, 8)) === JSON.stringify(['This design (HTML)', 'As a picture (PNG)', 'As it runs, 1920 × 1080 (PNG)', 'As it runs, 4K 3840 × 2160 (PNG)', 'Its animation as a video (5 s, WebM)', 'As an SVG', 'As a PDF', 'As slides (PowerPoint, editable text)']), 'eight ways to download one design: two as it runs (studio-makes-interactive-3d), one as a video (a-designs-animation-becomes-a-video), one as slides (a-design-becomes-editable-slides)', r.items);

section('The picture is the whole page at its measured size, in its own colours');
{
  const o = r.out;
  ok(o && o.type === 'image/png' && o.file === 'tall.png' && file.suggestedFilename() === 'tall.png', 'a .png file', o);
  ok(o.w === 2880 && o.h >= 2 * 2280 && o.h <= 2 * 2400, 'twice 1440 wide, and as tall as the page really is (about 2290 px of content)', o);
  const buf = await (await import('node:fs')).promises.readFile(await file.path());
  const colours = await page.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const at = (x, y) => [...g.getImageData(x, y, 1, 1).data].slice(0, 3).join(',');
    return { top: at(2000, 600), lower: at(2000, 2 * 1700) };
  }, buf.toString('base64'));
  ok(colours.top === '11,110,79' && colours.lower === '242,193,78', 'the green page and the yellow section, drawn where they are', colours);
}

section('The SVG carries the design, with its scripts and handlers taken out');
{
  const dl = page.waitForEvent('download');
  const s = await pick('As an SVG');
  const f = await dl;
  const text = await (await import('node:fs')).promises.readFile(await f.path(), 'utf8');
  ok(s.out && s.out.file === 'tall.svg' && /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="1440" height="\d+"/.test(text), 'an SVG 1440 wide', text.slice(0, 90));
  ok(/<h1>Brew<\/h1>/.test(text) && /#f2c14e/.test(text), 'with the design inside it', text.length);
  ok(!/<script|onload=|alert\(/i.test(text), 'and no script or handler from the design', (text.match(/<script|onload=/gi) || []));
}

section('The PDF is one valid page the size of the design');
{
  const dl = page.waitForEvent('download');
  const s = await pick('As a PDF');
  const f = await dl;
  const buf = await (await import('node:fs')).promises.readFile(await f.path());
  const txt = buf.toString('latin1');
  ok(s.out && s.out.file === 'tall.pdf' && s.out.type === 'application/pdf', 'a .pdf file', s.out);
  ok(txt.startsWith('%PDF-1.4') && /%%EOF\n$/.test(txt) && (txt.match(/\/Type \/Page\b/g) || []).length === 1, 'a PDF with exactly one page', txt.slice(0, 12));
  const mb = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(txt);
  ok(mb && +mb[1] === 1080 && +mb[2] > 1700 && +mb[2] < 1800, 'the page is the design: 1440 px wide is 1080 pt, and as tall as the page', mb && mb.slice(1));
  const start = +/startxref\n(\d+)/.exec(txt)[1];
  const rows = txt.slice(start).split('\n').slice(3, 8).map(r => +r.slice(0, 10));
  ok(txt.slice(start, start + 4) === 'xref' && rows.every((o, i) => txt.slice(o, o + 7) === (i + 1) + ' 0 obj'), 'every object is where the cross-reference table says', rows.map(o => JSON.stringify(txt.slice(o, o + 8))));
  const j = txt.indexOf('stream\n', txt.indexOf('/DCTDecode')) + 7;
  ok(buf[j] === 0xFF && buf[j + 1] === 0xD8, 'and the picture inside is a real JPEG', [buf[j], buf[j + 1]]);
}

section('Pictures from other sites are counted, not pretended');
{
  await make(REMOTE, 'Remote');
  const dl = page.waitForEvent('download');
  const s = await pick('As a picture (PNG)'); await dl;
  ok(s.out && s.out.left === 1, 'the one picture from another site is counted; the one inside the file is not', s.out);
  const t = await page.evaluate(() => [...document.querySelectorAll('.toast, [role="status"]')].map(x => x.textContent).join(' | '));
  ok(/1 picture\(s\) or style sheet\(s\) from other sites are not in it\./.test(t), 'and the download says so', t.slice(0, 300));
}

section('A design that is one drawing downloads as that drawing, shape by shape');
{
  /* An illustration the way Studio's engine is told to draw one: one inline
     SVG alone in the page, its styles in the page's head. */
  const ART = '<!doctype html><html lang="en"><head><style>.organ{fill:#c0392b;stroke:#222;stroke-width:2}</style></head><body style="margin:0">'
    + '<svg viewBox="0 0 400 300" onclick="alert(1)"><rect width="400" height="300" fill="#fdf6e3"/><path class="organ" d="M100 100 C150 40 250 40 300 100 S250 220 200 240 Z"/>'
    + '<circle cx="200" cy="140" r="18" fill="#2980b9"/><text x="20" y="280" font-size="18">Stomach</text><a href="javascript:alert(2)"><rect x="350" y="10" width="20" height="20"/></a><script>alert(3)</script></svg></body></html>';
  await make(ART, 'Digestion');
  const dl = page.waitForEvent('download');
  const s = await pick('As an SVG');
  const f = await dl;
  const text = await (await import('node:fs')).promises.readFile(await f.path(), 'utf8');
  ok(s.out && s.out.file === 'digestion.svg' && s.out.vector === 5 && s.out.w === 400 && s.out.h === 300, 'the drawing itself, at its own size, with its five shapes counted', s.out);
  ok(/^<\?xml version="1.0" encoding="UTF-8"\?>\n<svg xmlns="http:\/\/www.w3.org\/2000\/svg"[^>]*viewBox="0 0 400 300"/.test(text) && !/foreignObject/.test(text), 'a plain SVG file, not a page wrapped inside one', text.slice(0, 140));
  ok(/<path class="organ" d="M100 100 C150 40 250 40 300 100 S250 220 200 240 Z"/.test(text) && /<circle cx="200" cy="140" r="18"/.test(text) && /<text[^>]*>Stomach<\/text>/.test(text), 'its shapes and text are there as shapes and text', text.length);
  ok(/<style>\.organ\{fill:#c0392b;stroke:#222;stroke-width:2\}<\/style>/.test(text), 'and the page’s styles travel inside it, so the shapes keep their colours', text.slice(0, 300));
  ok(!/<script|onclick=|javascript:|alert\(/i.test(text), 'with no script, handler or javascript: link from the design', (text.match(/<script|onclick=|javascript:/gi) || []));
  const parsed = await page.evaluate((t) => { const d = new DOMParser().parseFromString(t, 'image/svg+xml'); return { err: !!d.querySelector('parsererror'), root: d.documentElement.localName }; }, text);
  ok(!parsed.err && parsed.root === 'svg', 'and it parses as SVG', parsed);
  const t = await page.evaluate(() => [...document.querySelectorAll('.toast, [role="status"]')].map(x => x.textContent).join(' | '));
  ok(/5 shapes a vector editor can change one by one\./.test(t), 'the notice says it is editable, shape by shape', t.slice(0, 300));
  await make(TALL, 'Tall again');
  const dl2 = page.waitForEvent('download'); await pick('As an SVG'); await dl2;
  const t2 = await page.evaluate(() => [...document.querySelectorAll('.toast, [role="status"]')].map(x => x.textContent).join(' | '));
  ok(/A vector editor sees it as one picture of a page\. A design drawn as one SVG downloads as its shapes\./.test(t2), 'a page that is not one drawing still downloads, and says a vector editor sees one picture', t2.slice(0, 400));
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-design-downloads-as-a-picture-and-an-svg') > 0) process.exitCode = 1;
done();
