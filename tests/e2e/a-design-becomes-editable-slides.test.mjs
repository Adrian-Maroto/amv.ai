/* A DESIGN BECOMES SLIDES WHOSE WORDS CAN STILL BE CHANGED (research F077:
   "editable mapped elements and fidelity warnings"; release case T021:
   "correct slide count, legibility; unsupported behaviours disclosed").

   Studio's "As slides (PowerPoint, editable text)": each 1080 px of the
   design at 1920 px wide is a 16:9 slide - a picture of it with the text
   taken out, and every block of text as a real text box over it, in its
   place, size, colour, weight, slant, alignment and font. What could not be
   made editable is said in the notice. The file is read here with the
   standard library alone (tests/lib/pptx-inspect.py), not with AMV's code. */
import { readFileSync } from 'fs';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const LIB = join(dirname(fileURLToPath(import.meta.url)), '..', 'lib');
const DESIGN = '<!doctype html><html lang="en"><head><style>html,body{margin:0;background:#f7f1e6;font-family:Georgia,serif}'
  + 'h1{margin:0;padding-top:120px;text-align:center;font-size:64px;font-weight:700;color:#b00020}'
  + '.lede{width:900px;margin:40px auto 0;font-size:28px;color:#333333}.lede em{color:#0055aa}'
  + '.note{position:absolute;left:100px;top:1400px;width:800px;font-size:32px;font-style:italic;color:#1a7f37}'
  + '.big{height:1600px}</style></head><body><div class="big"><h1>Brew &amp; Co.</h1>'
  + '<p class="lede">Fresh beans every morning, <em>roasted here</em>.</p>'
  + '<svg width="60" height="60" style="position:absolute;left:40px;top:40px"><circle cx="30" cy="30" r="28" fill="#b00020"/></svg>'
  + '<img alt="cup" width="40" height="40" style="position:absolute;right:40px;top:40px" src="data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACwAAAAAAQABAAACAkQBADs=">'
  + '<p class="note">Open from seven</p></div></body></html>';

const app = await bootApp({ viewport: { width: 1440, height: 900 } });
const { page, errors } = app;
await page.evaluate(async (html) => {
  document.getElementById('cookie-consent-banner')?.remove();
  setTab('studio'); for (let i = 0; i < 80 && !window._wsStudioTx; i++) await new Promise(x => setTimeout(x, 100));
  const a = _studioNewArtifact('Brew slides', 'page', 'Brew slides'); _studioSetHTML(html, 'Brew slides', a);
  _studioShowCanvas('x'); _studioRenderPreview(html); _studioRenderArtifacts();
  await new Promise(x => setTimeout(x, 600));
}, DESIGN);

await page.click('#st-download');
const items = await page.evaluate(() => [...document.querySelectorAll('[role="menuitem"]')].map(x => x.textContent.trim()));
ok(items.includes('As slides (PowerPoint, editable text)'), 'the design can be downloaded as slides', items);
const dl = page.waitForEvent('download', { timeout: 60000 });
await page.locator('[role="menuitem"]', { hasText: 'As slides (PowerPoint, editable text)' }).click();
const file = await dl;
const path = await file.path();
const r = JSON.parse(spawnSync('python3', [join(LIB, 'pptx-inspect.py'), path], { encoding: 'utf8' }).stdout || '{}');

section('A valid 16:9 deck, one slide per screen of the design');
ok(file.suggestedFilename() === 'brew-slides.pptx' && r.parts > 10 && !r.bad_xml.length && !r.broken_rels.length && r.png_type, 'every part parses, every relationship has its part, and pictures are declared', { parts: r.parts, bad: r.bad_xml, broken: r.broken_rels, png: r.png_type });
ok(JSON.stringify(r.size) === '[12192000,6858000]' && r.slides.length === 2, 'a widescreen deck of two slides - the design is 1600 px tall', { size: r.size, slides: r.slides && r.slides.length });
ok(r.slides.every(s => s.pictures.length === 1 && s.pictures[0].png && JSON.stringify(s.pictures[0].box) === '[0,0,12192000,6858000]'), 'each slide is filled by its picture of the design', r.slides.map(s => s.pictures));

section('The words are real text boxes, where and as they were');
{
  const s1 = r.slides[0].boxes, s2 = r.slides[1].boxes;
  const h1 = s1.find(b => b.text === 'Brew & Co.'), lede = s1.find(b => /^Fresh beans every morning, roasted here\.$/.test(b.text)), note = s2.find(b => b.text === 'Open from seven');
  ok(h1 && h1.sz === 3200 && h1.b && h1.color === 'B00020' && h1.algn === 'ctr' && h1.font === 'Georgia', 'the heading: 64 px is 32 pt, bold, its red, centred, in its font', h1);
  ok(h1 && Math.abs(h1.box[1] - 120 * 6350) < 6350 * 6, 'and it sits where it sat (120 px down)', h1 && h1.box);
  ok(lede && lede.sz === 1400 && !lede.b && lede.color === '333333', 'the paragraph, with its words in order', lede);
  ok(note && note.i && note.color === '1A7F37' && Math.abs(note.box[1] - (1432 - 1080) * 6350) < 6350 * 6, 'what was lower down is on the second slide, in its place (its paragraph’s 32 px margin included), in italic', note);
}

section('The picture under the words has no words of its own');
{
  const px = await page.evaluate(async (b64) => {
    const i = new Image(); i.src = 'data:application/octet-stream;base64,' + b64; i.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'image/png' })); await i.decode();
    const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0);
    const d = g.getImageData(700, 150, 520, 80).data; let red = 0; for (let k = 0; k < d.length; k += 4) if (d[k] > 150 && d[k + 1] < 60 && d[k + 2] < 60) red++;
    const logo = [...g.getImageData(70, 70, 1, 1).data].slice(0, 3);
    return { w: i.width, h: i.height, red, logo };
  }, await (async () => { const { execFileSync } = await import('child_process'); return execFileSync('python3', ['-c', 'import zipfile,sys,base64;print(base64.b64encode(zipfile.ZipFile(sys.argv[1]).read("ppt/media/image1.png")).decode())', path], { encoding: 'utf8' }).trim(); })());
  ok(px.w === 1920 && px.h === 1080 && px.red < 20, 'where the red heading is, the picture shows no red letters - they are the text box, not doubled', px);
  ok(px.logo[0] > 150 && px.logo[1] < 60, 'while the drawn logo is in the picture', px.logo);
}

section('What could not be made editable is said');
{
  const t = await page.evaluate(() => [...document.querySelectorAll('.toast, [role="status"]')].map(x => x.textContent).join(' | '));
  ok(/Downloaded brew-slides\.pptx \(2 slide\(s\), 3 editable text box\(es\)\)/.test(t), 'the file, its slides and its text boxes', t.slice(0, 500));
  ok(/Part of each slide’s picture, not editable: 1 picture\(s\), 1 drawing\(s\)\./.test(t) && /1 line\(s\) mixing styles keep one style each\./.test(t) && /Fonts used: Georgia/.test(t), 'the picture and the drawing, the mixed line, and the fonts', t.slice(0, 600));
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-design-becomes-editable-slides') > 0) process.exitCode = 1;
done();
