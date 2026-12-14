/* BRAND TOKENS, IN VERSIONS, AND THE DESIGNS MADE WITH THEM (research F062
   "versioned primitive/semantic tokens", F064 "brand import with review",
   F065 design sync; release case T018: "two versioned token sets, publish
   and switch version - explicit diff; old artifacts unchanged until update").

     · the DNA's brand values are named tokens; the JSON download holds
       primitives with the values and semantic tokens that point at them;
     · publishing freezes them as a numbered version, and publishing nothing
       new makes no new version;
     · tokens somebody brings (design-token JSON with references, or CSS
       custom properties) are shown for review, and only what is ticked is
       applied; a "font" that is markup is not offered;
     · a design remembers the version it was made with; with another version
       in use it says so, shows the difference, and changes only when asked -
       every other design stays byte for byte as it was; Undo puts it back. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 1440, height: 900 } });
const { page, errors } = app;
const wait = (ms) => page.waitForTimeout(ms);

await page.evaluate(async () => {
  document.getElementById('cookie-consent-banner')?.remove();
  saveStr('amv_dna_intro', '1');
  _DNA = JSON.parse(JSON.stringify(DNA_DEFAULT)); _saveDNA();
  await openDNA();
});
const openTokens = async () => {
  await page.evaluate(async () => { if (!document.getElementById('dna-nav')) await openDNA(); });
  await page.click('#dna-nav [data-sec="tokens"]');
};

section('The brand values are tokens: primitives hold values, semantic tokens point at them');
{
  const r = await page.evaluate(() => {
    const t = _dnaTokFlat(), j = _dnaTokJSON(t), css = _dnaTokCSS(t);
    const ref = j.semantic.color.background.$value.match(/^\{primitive\.color\.(c\d+)\}$/);
    return { t, ref: ref && j.primitive.color[ref[1]].$value, font: j.semantic.font.heading.$value, fontPrim: j.primitive.font.newsreader && j.primitive.font.newsreader.$value, radius: j.primitive.radius.medium, css };
  });
  ok(r.t['color.background'] === '#121315' && r.t['font.heading'] === 'Newsreader' && r.t['radius.base'] === 'medium', 'colours by role, the fonts and the corner radius are named tokens', r.t);
  ok(r.ref === '#121315', 'the semantic background refers to a primitive that holds its value', r.ref);
  ok(r.font === '{primitive.font.newsreader}' && r.fontPrim === 'Newsreader', 'fonts the same way', [r.font, r.fontPrim]);
  ok(r.radius && r.radius.$value === '8px', 'and the radius in pixels', r.radius);
  ok(/--color-background: #121315;/.test(r.css) && /--font-heading: "Newsreader";/.test(r.css) && /--radius-base: 8px;/.test(r.css), 'the CSS download is the same tokens as custom properties', r.css);
}

section('Publishing freezes a numbered version; nothing new makes no new version');
{
  await openTokens();
  ok(/No version published yet/.test(await page.textContent('#dna-tok-now')), 'before anything is published, it says so');
  await page.click('#dna-tok-pub');
  await wait(200);
  ok(/Version 1/.test(await page.textContent('#dna-tok-now')), 'version 1 is in use');
  ok(await page.isDisabled('#dna-tok-pub'), 'and with nothing changed, publishing again is not offered');
  await page.evaluate(() => { _DNA.colors.find(c => c.role === 'primary').hex = '#d94f30'; _DNA.headingFont = 'Playfair Display'; _saveDNA(); _dnaRenderSection('tokens'); });
  const now = await page.textContent('#dna-tok-now');
  ok(/2 changed since it was published/.test(now), 'two changed tokens are counted against version 1', now);
  const ch = await page.$$eval('.dna-tok-ch li', (l) => l.map((x) => x.textContent));
  ok(ch.some((t) => /color\.primary.*#5784da.*#d94f30/.test(t)) && ch.some((t) => /font\.heading.*Newsreader.*Playfair Display/.test(t)), 'each named with its old and new value', ch);
  await page.click('#dna-tok-pub');
  await wait(200);
  const vs = await page.evaluate(() => _DNA.tokenVersions.map((v) => v.v).join(',') + ' in use ' + _DNA.tv);
  ok(vs === '1,2 in use 2', 'version 2 is published and in use; version 1 is kept', vs);
  ok(await page.evaluate(() => _dnaTokPublish().v) === 2, 'publishing unchanged tokens returns the same version, not a third');
}

section('Tokens somebody brings are reviewed, and only what is ticked is applied');
{
  const dtcg = JSON.stringify({
    brand: { blue: { $type: 'color', $value: '#1A73E8' }, ink: { $type: 'color', $value: '#202124' } },
    color: { primary: { $type: 'color', $value: '{brand.blue}' }, text: { $type: 'color', $value: '{brand.ink}' }, background: { $type: 'color', $value: 'rgb(255, 255, 255)' } },
    font: { heading: { $type: 'fontFamily', $value: 'Sora, sans-serif' }, body: { $type: 'fontFamily', $value: '</style><script>alert(1)</script>' } },
    spacing: { sm: { $type: 'dimension', $value: '4px' } },
  });
  await page.fill('#dna-tok-paste', dtcg);
  await page.click('#dna-tok-read');
  const rows = await page.$$eval('#dna-tok-review tbody tr', (trs) => trs.map((tr) => ({ name: tr.querySelector('code').textContent, value: tr.children[2].textContent, to: tr.querySelector('select').value, ticked: tr.querySelector('input').checked })));
  const by = (n) => rows.find((r) => r.name === n) || {};
  ok(by('color.primary').value === '#1a73e8' && by('color.primary').to === 'color.primary', 'a reference is followed to its value and the role guessed from the name', by('color.primary'));
  ok(by('color.background').value === '#ffffff' && by('color.background').to === 'color.background', 'an rgb() value is read as a colour', by('color.background'));
  ok(by('font.heading').value === 'Sora' && by('font.heading').to === 'font.heading', 'a font stack becomes its first family', by('font.heading'));
  ok(!rows.some((r) => /script|style/.test(r.name + r.value)) && !rows.some((r) => r.name === 'spacing.sm'), 'markup posing as a font, and a spacing value, are not offered', rows.map((r) => r.name));
  ok(by('brand.blue').to === '' && !by('brand.blue').ticked, 'a palette entry with no role in its name is offered, not ticked', by('brand.blue'));
  const before = await page.evaluate(() => JSON.stringify(_dnaTokFlat()));
  await page.uncheck('#dna-tok-review tbody tr:has(code:text-is("color.text")) input');
  await page.click('#dna-tok-apply');
  await wait(200);
  const after = await page.evaluate(() => _dnaTokFlat());
  const b = JSON.parse(before);
  ok(after['color.primary'] === '#1a73e8' && after['color.background'] === '#ffffff' && after['font.heading'] === 'Sora', 'the ticked ones are applied', after);
  ok(after['color.text'] === b['color.text'] && after['font.body'] === b['font.body'], 'the one left unticked, and the rejected font, change nothing', [after['color.text'], after['font.body']]);
  ok(await page.evaluate(() => _DNA.tv) === 2, 'applying does not publish: version 2 is still the one in use');
  const css = await page.evaluate(() => _dnaTokRead(':root{--brand-primary:#0F9D58;--surface-card:var(--x);--x:#F1F3F4;--font-display:"DM Serif Display", serif}'));
  ok(css.some((r) => r.name === 'brand-primary' && r.value === '#0f9d58' && r.to === 'color.primary')
    && css.some((r) => r.name === 'surface-card' && r.value === '#f1f3f4' && r.to === 'color.surface')
    && css.some((r) => r.name === 'font-display' && r.value === 'DM Serif Display' && r.to === 'font.heading'), 'CSS custom properties are read the same way, var() followed', css);
}

section('A design made with another version says so, and changes only when asked');
{
  /* Put version 1 back in use, through the screen. */
  await page.evaluate(() => _dnaRenderSection('tokens'));
  await page.click('[data-tokuse="1"]');
  await wait(200);
  ok(await page.evaluate(() => _DNA.tv === 1 && _dnaTokFlat()['color.primary'] === '#5784da' && _DNA.headingFont === 'Newsreader'), 'using version 1 puts its values back');
  await page.evaluate(() => closeDNA());
  const v1 = await page.evaluate(() => _DNA.tokenVersions[0].t);
  const html = '<!doctype html><html lang="en"><head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:wght@600&display=swap">'
    + '<style>body{background:' + v1['color.background'].toUpperCase() + ';color:' + v1['color.text'] + ';margin:24px}h1{font-family:"Newsreader",serif;color:' + v1['color.primary'] + '}</style></head>'
    + '<body><h1>Field notes</h1><p style="border:1px solid ' + v1['color.primary'] + '">Set in Newsreader, the typeface.</p></body></html>';
  const made = await page.evaluate(async (html) => {
    setTab('studio'); for (let i = 0; i < 80 && !window._wsStudioTx; i++) await new Promise((x) => setTimeout(x, 100));
    const other = _studioNewArtifact('Other', 'page', 'another'); other.tv = 1; _studioSetHTML(html, 'another', other);
    const a = _studioNewArtifact('Notes', 'page', 'field notes'); a.tv = 1; _studioSetHTML(html, 'field notes', a);
    _studioShowCanvas('x'); _studioRenderPreview(html); _studioRenderArtifacts();
    return { a: a.id, other: other.id };
  }, html);
  await wait(400);
  ok(!(await page.$('#st-log button:text-is("Review the change")')), 'with the version it was made with in use, nothing is said');
  await page.evaluate(() => { _dnaTokUse(2); _studioRenderArtifacts(); });
  await page.waitForSelector('#st-log button:text-is("Review the change")', { timeout: 5000 }).catch(() => {});
  const line = await page.evaluate(() => { const b = [...document.querySelectorAll('#st-log button')].find((x) => x.textContent === 'Review the change'); return b ? b.parentElement.textContent : ''; });
  ok(/^Made with brand tokens v1\. Version 2 is in use\./.test(line), 'with version 2 in use, one small line says which version it was made with', line);
  const untouched = await page.evaluate((h) => _STUDIO.artifacts.every((x) => x.html === h && x.tv === 1), html);
  ok(untouched, 'and saying so changes nothing: both designs are as they were');

  await page.click('#st-log button:text-is("Review the change")');
  await page.waitForSelector('#dtk-go', { timeout: 8000 });
  const diff = await page.$$eval('.dna-tok-diff tbody tr', (trs) => trs.map((tr) => [...tr.children].map((td) => td.textContent)));
  const row = (n) => diff.find((r) => r[0] === n) || [];
  ok(/#5784da/.test(row('color.primary')[1]) && /#d94f30/.test(row('color.primary')[2]) && row('color.primary')[3] === '2 places', 'the review names each token, both values, and where it is used', row('color.primary'));
  ok(row('font.heading')[3] === '2 places', 'the heading font: in the style and in the font link, not in the words', row('font.heading'));
  ok(await page.textContent('#dtk-go') === 'Update this design', 'and offers to update');
  await page.click('#dtk-no');
  ok(await page.evaluate((h) => _STUDIO.artifacts.every((x) => x.html === h && x.tv === 1), html), '“Not now” changes nothing');

  await page.click('#st-log button:text-is("Review the change")');
  await page.waitForSelector('#dtk-go', { timeout: 8000 });
  await page.click('#dtk-go');
  await wait(600);
  const r = await page.evaluate((ids) => { const a = _STUDIO.artifacts.find((x) => x.id === ids.a), o = _STUDIO.artifacts.find((x) => x.id === ids.other); return { html: a.html, tv: a.tv, other: o.html, otherTv: o.tv, said: a.history[a.history.length - 1].said }; }, made);
  ok(r.tv === 2 && /h1\{font-family:"Playfair Display",serif;color:#d94f30\}/.test(r.html) && /border:1px solid #d94f30/.test(r.html), 'the design now uses version 2: the colour everywhere it was written, the font in its style', r.html);
  ok(/family=Playfair\+Display:wght@600/.test(r.html), 'and the font link asks for the new family', r.html);
  ok(/Set in Newsreader, the typeface\./.test(r.html), 'the words on the page are not rewritten', r.html);
  ok(r.other === html && r.otherTv === 1, 'the other design is byte for byte what it was, still on version 1');
  ok(/^Updated to brand tokens v2: 4 changes \(color\.primary, font\.heading\)\.$/.test(r.said), 'the reply says what changed', r.said);
  ok(!(await page.$('#st-log button:text-is("Review the change")')), 'and the line is gone');

  await page.click('#st-log .st-undo:text-is("Undo")');
  await wait(400);
  const u = await page.evaluate((id) => { const a = _STUDIO.artifacts.find((x) => x.id === id); return { html: a.html, tv: a.tv }; }, made.a);
  ok(u.html === html && u.tv === 1, 'Undo puts the design back, made with version 1 again', u.tv);
  await page.waitForSelector('#st-log button:text-is("Review the change")', { timeout: 5000 }).catch(() => {});
  ok(!!(await page.$('#st-log button:text-is("Review the change")')), 'so the line is back');
}

section('A value two tokens shared, now split, is left alone and said');
{
  const r = await page.evaluate(() => _dnaTokUpdateHTML('<style>a{color:#111111}b{color:#222}</style>', [
    { name: 'color.text', from: '#111111', to: '#000000' }, { name: 'color.muted', from: '#111111', to: '#555555' },
    { name: 'color.accent', from: '#222222', to: '#abcdef' }, { name: 'radius.base', from: 'small', to: 'large' }]));
  ok(/color:#111111/.test(r.html) && r.left.filter((x) => x.why === 'shared').length === 2, 'the shared value is not guessed at', r);
  ok(/b\{color:#abcdef\}/.test(r.html), 'a three-digit short form of a changed colour is changed', r.html);
  ok(r.left.some((x) => x.name === 'radius.base' && x.why === 'hand'), 'and the radius, which is not a literal in the page, is named as not changed automatically', r.left);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-designs-brand-tokens-are-versioned-and-synced') > 0) process.exitCode = 1;
done();
