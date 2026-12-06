/* A BRAND COLOR NEVER MAKES TEXT UNREADABLE (Build 21 audit AMV21-132).

   One brand color (#345daf) pressed through Extract & apply became text,
   background and surface - 1:1 - and the design instructions then told the
   model to use exactly that, with strict colors on. The real editor. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Dee', email: 'dee@example.com', ini: 'D' } });
const { page, errors } = app;
await page.evaluate(() => openDNA());
await page.waitForSelector('#dna-intro-go', { timeout: 8000 });

const role = (cols, r) => (cols.find(c => c.role === r) || {}).hex;
for (const theme of ['dark', 'light']) {
  section('One brand color, ' + theme + ' theme');
  const r = await page.evaluate((t) => {
    _DNA.theme = t; _DNA.strictColors = true;
    applyPalette(['#345daf']);
    const cols = _DNA.colors;
    const get = (x) => (cols.find(c => c.role === x) || {}).hex;
    return { primary: get('primary'), bg: get('background'), text: get('text'), surface: get('surface'),
      contrast: _dnaContrast(get('background'), get('text')), block: dnaPromptBlock() };
  }, theme);
  ok(r.primary === '#345daf', 'the brand color is the primary', r.primary);
  ok(r.bg !== '#345daf' && r.text !== '#345daf', 'and is not the text or the background', r);
  ok(r.contrast >= 4.5, 'text on background reads at AA or better', r.contrast.toFixed(2));
  ok(!/background: #345daf/.test(r.block) || !/text: #345daf/.test(r.block), 'the design instructions never ask for the same text and background', r.block.match(/COLORS - [^\n]*/)[0]);
}

section('A palette saved before this, with text on its own color, is made readable when it is used');
{
  const r = await page.evaluate(() => {
    _DNA.theme = 'dark'; _DNA.strictColors = true;
    _DNA.colors = [{ role: 'primary', hex: '#345daf' }, { role: 'background', hex: '#345daf' }, { role: 'surface', hex: '#345daf' }, { role: 'text', hex: '#345daf' }];
    const line = dnaPromptBlock().match(/COLORS - [^\n]*/)[0];
    const bg = line.match(/background: (#[0-9a-f]{6})/)[1], tx = line.match(/text: (#[0-9a-f]{6})/)[1];
    return { line, c: _dnaContrast(bg, tx) };
  });
  ok(r.c >= 4.5 && /chosen for readable contrast/.test(r.line), 'the instruction carries readable text, and says why', r.line);
}

section('A real multi-color palette is left as it was when it already reads');
{
  const r = await page.evaluate(() => { _DNA.theme = 'dark'; applyPalette(['#5e6ad2', '#8a91f5', '#08090a', '#16181d', '#f7f8f8', '#8a8f98']); const g = x => (_DNA.colors.find(c => c.role === x) || {}).hex; return { bg: g('background'), text: g('text') }; });
  ok(r.bg === '#08090a' && r.text === '#f7f8f8', 'its own darkest and lightest', r);
}

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
