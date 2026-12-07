/* EVERY DESIGN SETTING REACHES THE DESIGN (Build 21 audit AMV21-131).

   Predictability, Experimentation and Allow experiments were saved and shown
   in the Design DNA editor but never written into the directive a design is
   made from - moving them left the request byte for byte the same. (Geometric
   vs organic, Noise and Image realism had the same gap.) Each is changed here
   through the real editor, one at a time with everything else held, and the
   directive is read: only the expected line changes, the change survives a
   reload, and it is in the request of both a new design and a revision. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Dee', email: 'dee@example.com', ini: 'D' } });
const { page, errors } = app;
await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); saveStr('amv_dna_intro', '1'); });

const openSec = async (sec) => {
  await page.evaluate((s) => { _DNA._sec = s; try { closeOvr(); } catch (e) {} openDNA(); }, sec);
  await page.waitForSelector('#dna-content [data-sld], #dna-content [data-bool]', { timeout: 8000 });
};
const block = () => page.evaluate(() => dnaPromptBlock());
const diff = (a, b) => { const A = a.split('\n'), B = b.split('\n'); return B.filter((l, i) => l !== A[i]); };
const setSlider = async (key, value) => {
  await page.focus('#dna-content [data-sld="' + key + '"]');
  await page.keyboard.press('Home');
  for (let i = 0; i < value; i++) await page.keyboard.press('ArrowRight');
};

await openSec('content');
const b0 = await block();

section('Predictability, by itself');
await setSlider('predictability', 7);
const b1 = await block();
let d = diff(b0, b1);
ok(d.length === 1 && /CREATIVE LATITUDE - predictability 7\/100 \(surprising/.test(d[0]), 'one line changes, and it says predictability 7 and what that means', d);

section('Experimentation, by itself');
await setSlider('experimentation', 7);
const b2 = await block();
d = diff(b1, b2);
ok(d.length === 1 && /experimentation 7\/100/.test(d[0]) && /small and secondary/.test(d[0]), 'one line changes: experimentation 7, experiments kept small', d);

section('Allow experiments, by itself');
await page.click('#dna-content [data-bool="allowExperiments"]');
const b3 = await block();
d = diff(b2, b3);
ok(d.length === 1 && /experiments are OFF/.test(d[0]), 'switching it off changes only that line, to "experiments are OFF"', d);

section('The other three visible controls');
await openSec('shape');
const b4a = await block();
await setSlider('geometricness', 20);
d = diff(b4a, await block());
ok(d.length === 1 && /20\/100 geometric/.test(d[0]), 'Geometric vs organic reaches the SHAPE line', d);
await openSec('effects');
const b5a = await block();
await setSlider('noise', 35);
d = diff(b5a, await block());
ok(d.length === 1 && /noise texture 35\/100/.test(d[0]), 'Noise reaches the EFFECTS line', d);
await openSec('components');
const b6a = await block();
await setSlider('imageRealism', 12);
d = diff(b6a, await block());
ok(d.length === 1 && /realism 12\/100/.test(d[0]), 'Image realism reaches the COMPONENTS line', d);

section('After a reload, and in what a design is made from');
await page.reload();
await page.waitForFunction(() => typeof dnaPromptBlock === 'function');
const after = await block();
ok(/predictability 7\/100/.test(after) && /experimentation 7\/100/.test(after) && /experiments are OFF/.test(after), 'all three are still in the directive after a reload', (after.match(/CREATIVE LATITUDE[^\n]*/) || [''])[0]);
const sent = await page.evaluate(async () => {
  const prompts = [];
  const real = aiComplete;
  aiComplete = async (p) => { prompts.push(p); return '```html\n<!doctype html><html><body><h1>Hi</h1></body></html>\n```'; };
  try {
    await _studioCreate('A landing page for a bakery');
    let inp = document.getElementById('studio-refine');
    if (!inp) { inp = document.createElement('input'); inp.id = 'studio-refine'; document.body.appendChild(inp); }
    inp.value = 'Make the heading bigger';
    await _studioRefine();
  } finally { aiComplete = real; }
  return prompts.map(p => (p.match(/CREATIVE LATITUDE[^\n]*/) || [''])[0]);
});
ok(sent.length === 2 && sent.every(l => /predictability 7\/100/.test(l) && /experiments are OFF/.test(l)), 'a new design and a revision are both asked with them', sent);

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
report(); done();
