/* DESIGN DNA SPEAKS AMV (owner, Dec 9: "the design screen ... the colour
   doesn't look aesthetic and doesn't match AMV").

   The style guide's default palette was a saturated #5590ff that is nowhere
   else in AMV; its sections and intro were labelled with emoji; several
   presets were named after other companies, one of them held "var(--tx)" -
   AMV's own variable, which is not a colour a design can use - and the
   loudest sat in the middle. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Kim', email: 'kim@example.com', ini: 'K' } });
const { page, errors } = app;
await page.evaluate(async () => { document.getElementById('cookie-consent-banner')?.remove(); saveStr('amv_dna_intro', ''); await openDNA(); await new Promise(r => setTimeout(r, 800)); });
const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}♾⚡]/u;

section('It starts in AMV’s own colours');
const d = await page.evaluate(() => {
  const cs = getComputedStyle(document.body);
  return { colors: DNA_DEFAULT.colors.map(c => c.role + ':' + c.hex), accent: cs.getPropertyValue('--accent').trim().toLowerCase() };
});
ok(d.colors.join(' ') === 'primary:#5784da accent:#335fb3 background:#121315 surface:#18191c text:#f2f1ee muted:#a3a1a8', 'the default palette is AMV’s, not a colour found nowhere else', d.colors);

section('The presets: AMV first, every value a colour, no company names, the loudest last');
const p = await page.evaluate(() => DNA_PALETTES.map(x => ({ name: x.name, colors: x.colors })));
ok(p[0].name === 'AMV' && p[1].name === 'AMV Light', 'AMV’s two palettes come first', p.slice(0, 2).map(x => x.name));
ok(p.every(x => x.colors.length === 6 && x.colors.every(c => /^#[0-9a-f]{6}$/i.test(c))), 'every value of every preset is a real colour', p.filter(x => !x.colors.every(c => /^#[0-9a-f]{6}$/i.test(c))).map(x => x.name));
ok(!p.some(x => /Stripe|Vercel|GitHub|Apple|Tesla|Notion|Figma|Linear/.test(x.name)), 'none is named after another company', p.map(x => x.name));
ok(p.slice(-2).map(x => x.name).join() === 'Neon,Candy Pop', 'and the loudest two are last', p.slice(-2).map(x => x.name));

section('No emoji, and every choice has a label');
const ui = await page.evaluate(async () => {
  const intro = document.getElementById('dna-intro').textContent;
  document.getElementById('dna-intro-go').click(); await new Promise(r => setTimeout(r, 300));
  const nav = [...document.querySelectorAll('#dna-nav .dna-nav-b')].map(b => b.textContent.trim());
  const pills = [];
  for (const b of document.querySelectorAll('#dna-nav .dna-nav-b')) { b.click(); await new Promise(r => setTimeout(r, 60));
    document.querySelectorAll('#ovr .dna-pill').forEach(x => pills.push({ sec: b.textContent.trim(), text: x.textContent.trim(), val: x.getAttribute('data-val'), choice: x.hasAttribute('data-pill') })); }
  return { intro, nav, pills };
});
ok(!emoji.test(ui.intro) && !ui.nav.some(n => emoji.test(n)), 'the intro and the sections carry no emoji', ui.nav);
ok(ui.nav.length === 13 && ui.nav[0] === 'Identity' && ui.nav[1] === 'Color system' && ui.nav[12] === 'Tokens & versions', 'all thirteen sections are there, by name - the last is the brand tokens', ui.nav);
ok(ui.pills.length > 20 && ui.pills.every(x => x.text && (!x.choice || x.val)), 'every option button has a label, and every choice its value', ui.pills.filter(x => !x.text || (x.choice && !x.val)));
ok(['warm', 'cool', 'neutral'].every(t => ui.pills.some(x => x.val === t)) && ['light', 'dark', 'auto'].every(t => ui.pills.some(x => x.val === t)), 'temperature and mode offer all three each', true);

ok(errors.length === 0, 'no console errors along the way', errors);
if (report('design-dna-speaks-amv') > 0) process.exitCode = 1;
done();
