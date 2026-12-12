/* STUDIO READS LIKE A TRANSCRIPT (owner, Dec 11: make Studio match Coding;
   a session shows Preview, Code, Download and GitHub only). Every request on
   a design is a line marked with a chevron, each version is a quiet line
   with Restore, the box at the bottom asks for a change (Enter sends) with
   the engine and a + for another design, and the header holds the four. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 1440, height: 900 }, user: { name: 'Rae Park', email: 'rae@example.com', ini: 'R' } });
const { page, errors } = app;

/* Since Dec 12 Studio reads like a chat: a version's actions and checks sit
   behind its version line, which a person presses to open - and so does this
   test, before a click. */
{ const openFolds = () => page.evaluate(() => document.querySelectorAll('#st-log details.st-fold:not([open])').forEach(d => { d.open = true; }));
  for (const k of ['click', 'focus']) { const f = page[k].bind(page); page[k] = async (...a) => { await openFolds(); return f(...a); }; }
  const proto = Object.getPrototypeOf(page.locator('body'));
  if (!proto.__amvFolds) { proto.__amvFolds = true; const c = proto.click; proto.click = async function (...a) { await this.page().evaluate(() => document.querySelectorAll('#st-log details.st-fold:not([open])').forEach(d => { d.open = true; })); return c.apply(this, a); }; } }
await page.evaluate(async () => {
  document.getElementById('cookie-consent-banner')?.remove();
  setTab('studio'); for (let i = 0; i < 80 && !window._wsStudioTx; i++) await new Promise(x => setTimeout(x, 100));
  const pg = (t) => '<!doctype html><html><body><h1>' + t + '</h1></body></html>';
  const a = _studioNewArtifact('Coffee page', 'page', 'A landing page for a coffee brand');
  _studioSetHTML(pg('one'), 'A landing page for a coffee brand', a);
  _studioSetHTML(pg('two'), 'Make it <b>green</b>', a);
  _studioSetHTML(pg('three'), 'Add pricing', a);
  _studioShowCanvas('x'); _studioRenderPreview(a.html);
  await new Promise(x => setTimeout(x, 500));
});

section('The transcript: each request, each version');
{
  const r = await page.evaluate(() => ({ asks: [...document.querySelectorAll('#st-log .st-u')].map(e => e.textContent), b: !!document.querySelector('#st-log b'),
    lines: [...document.querySelectorAll('#st-log .st-sys > span:first-child')].map(e => e.textContent), restores: document.querySelectorAll('#st-log .st-restore').length }));
  ok(r.asks.join('|') === 'A landing page for a coffee brand|Make it <b>green</b>|Add pricing' && !r.b, 'every request, in order, as text', r.asks);
  ok(r.lines.join('|') === 'Version 1|Version 2|Version 3 - showing now' && r.restores === 2, 'a line per version, the current one said, Restore on the older ones', r);
}

section('The header holds Preview, Code, Download and GitHub, and nothing else');
{
  const r = await page.evaluate(() => ({
    head: [...document.querySelectorAll('.st-bar-r > *')].map(x => x.classList.contains('dev-tx-seg') ? [...x.querySelectorAll('button')].map(b => b.textContent).join('+') : x.getAttribute('aria-label')),
    gone: ['#studio-history', '#studio-export', '#studio-download', '#studio-add', '#studio-vp', '#studio-arts'].filter(q => { const e = document.querySelector(q); return e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0; }),
    preview: getComputedStyle(document.querySelector('.studio-stage')).display !== 'none',
    pressed: document.querySelector('.st-seg [data-tx="preview"]').getAttribute('aria-pressed') }));
  ok(r.head.join('|') === 'Preview+Code|Download|Push these designs to GitHub', 'Preview and Code, then Download and GitHub', r.head);
  ok(r.gone.length === 0, 'History, Export, the old Download, Add a design, the size switch and the designs list are not on screen', r.gone);
  ok(r.preview && r.pressed === 'true', 'the design shows from the start, with Preview marked', r);
}

section('Preview and Code switch and close; Restore brings a version back');
{
  await page.click('.st-seg [data-tx="code"]');
  const c = await page.evaluate(() => ({ code: getComputedStyle(document.getElementById('studio-code-body')).display, text: document.getElementById('studio-code-text').textContent }));
  ok(c.code === 'block' && /three/.test(c.text), 'Code shows the design’s code', c);
  await page.click('.st-seg [data-tx="code"]');
  const shut = await page.evaluate(() => getComputedStyle(document.querySelector('.studio-stage')).display === 'none');
  ok(shut, 'pressing it again closes the panel, leaving the transcript', shut);
  await page.click('.st-seg [data-tx="preview"]');
  await page.click('#st-log .st-restore >> nth=0');
  const r = await page.evaluate(() => ({ html: _studioActive().html, lines: [...document.querySelectorAll('#st-log .st-sys > span:first-child')].map(e => e.textContent), last: [...document.querySelectorAll('#st-log .st-u')].pop().textContent }));
  ok(/one/.test(r.html) && r.last === 'Restored version 1' && r.lines.length === 4, 'Restore makes version 1 the newest, and says so in the transcript', r);
}

section('The box asks for a change, and Enter sends it');
{
  const r = await page.evaluate(async () => {
    window.aiComplete = async () => '```html\n<!doctype html><h1>four</h1>\n```';
    const ta = document.getElementById('studio-refine');
    ta.value = 'Make the heading bigger';
    ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    for (let i = 0; i < 40 && !/four/.test(_studioActive().html); i++) await new Promise(x => setTimeout(x, 50));
    return { ph: ta.placeholder, html: _studioActive().html, last: [...document.querySelectorAll('#st-log .st-u')].pop().textContent, box: !!ta.closest('.st-box'),
      row: [...document.querySelectorAll('.st-box-row > *')].map(x => x.id || x.className.split(' ')[0]) };
  });
  ok(r.ph === 'Describe a change to this design' && r.box, 'the box at the bottom asks for a change', r.ph);
  ok(/four/.test(r.html) && r.last === 'Make the heading bigger', 'Enter sends it, and the request joins the transcript', r);
  ok(r.row[0] === 'dvi-plus' && r.row.includes('studio-model-c') && r.row[r.row.length - 1] === 'studio-refine-go', '+ for another design, the engine, then send', r.row);
}

section('Download and GitHub act on the designs');
{
  const r = await page.evaluate(async () => {
    const got = []; const realDl = window.amvDownload; window.amvDownload = (n, c) => got.push(n);
    document.getElementById('st-download').click();
    window.amvDownload = realDl;
    let pushed = null; const realPush = window._devPushToGitHubInner;
    window._devPushToGitHubInner = async (paths, files, say) => { pushed = { paths, n: files.length, say: typeof say }; };
    document.getElementById('st-github').click();
    await new Promise(x => setTimeout(x, 50));
    window._devPushToGitHubInner = realPush;
    return { got, pushed };
  });
  ok(r.got.join() === 'coffee-page.html', 'Download saves the design as a file named for it', r.got);
  ok(r.pushed && r.pushed.paths.join() === 'coffee-page.html' && r.pushed.say === 'function', 'GitHub sends the designs through the same reviewed push Coding uses, reporting back to Studio', r.pushed);
}

section('A project with two designs picks between them in the header');
{
  const r = await page.evaluate(async () => {
    const b = _studioNewArtifact('About page', 'page', 'An about page'); _studioSetHTML('<h1>about</h1>', 'An about page', b);
    _studioRenderArtifacts(); await new Promise(x => setTimeout(x, 100));
    const pick = document.querySelector('.st-pick');
    return { opts: pick ? [...pick.options].map(o => o.textContent) : null };
  });
  ok(r.opts && r.opts.join() === 'Coffee page,About page', 'a picker lists both designs', r.opts);
  await page.selectOption('.st-pick', { label: 'Coffee page' });
  await page.waitForTimeout(150);
  ok(await page.evaluate(() => _studioActive().name === 'Coffee page' && /Make the heading bigger/.test(document.getElementById('st-log').textContent)), 'choosing one shows it and its own transcript');
}

section('With two designs, Download offers this one or every one');
{
  /* The header stays one line with the picker in it: everything inside the bar. */
  const fit = await page.evaluate(() => { const bar = document.querySelector('.studio-bar').getBoundingClientRect();
    return ['.st-pick', '#st-download', '#st-github', '.st-seg'].every(q => { const r = document.querySelector(q).getBoundingClientRect(); return r.top >= bar.top - 1 && r.bottom <= bar.bottom + 1 && r.right <= bar.right + 1; }); });
  ok(fit, 'with the picker in it, the header still holds everything on one line', fit);
  await page.click('#st-download');
  const items = await page.evaluate(() => [...document.querySelectorAll('.ws-menu .ctxi')].map(b => b.textContent));
  ok(items.join('|') === 'This design|Every design, as one .zip (2)', 'a menu of the two', items);
  /* Since Dec 12 every design is one .zip (zip-export.js), each design its
     own .html inside it, with a manifest - not a burst of downloads. */
  const got = await page.evaluate(async () => { const out = []; const real = window.amvDownload; window.amvDownload = (n, b) => out.push({ n, b });
    [...document.querySelectorAll('.ws-menu .ctxi')][1].click();
    for (let i = 0; i < 60 && !out.length; i++) await new Promise(x => setTimeout(x, 100));
    window.amvDownload = real;
    if (!out.length) return { names: [] };
    const txt = new TextDecoder('latin1').decode(new Uint8Array(await out[0].b.arrayBuffer()));
    return { names: out.map(o => o.n), inside: ['amv-designs/coffee-page.html', 'amv-designs/about-page.html', 'amv-designs/amv-manifest.json'].map(n => txt.includes(n)), type: out[0].b.type }; });
  ok(got.names.join() === 'amv-designs.zip' && got.type === 'application/zip' && got.inside.every(Boolean), 'one .zip, each design inside named for it, with a manifest', got);
}

section('The new-design box chooses the kind, or leaves it to the words');
{
  const r = await page.evaluate(async () => {
    window._wsNew('studio'); for (let i = 0; i < 40 && !document.getElementById('dsn-kind'); i++) await new Promise(x => setTimeout(x, 50));
    const k = document.getElementById('dsn-kind');
    const opts = [...k.options].map(o => o.textContent);
    k.value = 'slides'; k.dispatchEvent(new Event('change', { bubbles: true }));
    window.aiComplete = async () => '```html\n<h1>deck</h1>\n```';
    const before = (_STUDIO.artifacts || []).length;
    await _studioCreate('A launch plan for our cafe');
    const made = _STUDIO.artifacts[_STUDIO.artifacts.length - 1];
    window._studioKindPick = '';
    await _studioCreate('A pitch deck about bees');
    const guessed = _STUDIO.artifacts[_STUDIO.artifacts.length - 1];
    await _studioCreate('A landing page for a bakery');
    const page = _STUDIO.artifacts[_STUDIO.artifacts.length - 1];
    return { opts, chose: made.type, more: _STUDIO.artifacts.length - before, guessed: guessed.type, page: page.type };
  });
  ok(r.opts.join('|') === 'Kind: Auto|Web page|Slide deck|Poster or graphic|Component', 'Auto, then the four kinds', r.opts);
  ok(r.chose === 'slides', 'a chosen kind is used, whatever the words say', r);
  ok(r.guessed === 'slides' && r.page === 'page', 'on Auto the words decide, as before', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('studio-reads-like-a-transcript') > 0) process.exitCode = 1;
done();
