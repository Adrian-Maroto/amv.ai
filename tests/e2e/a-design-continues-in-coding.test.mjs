/* A DESIGN CONTINUES IN CODING, AND SAYS WHERE IT CAME FROM (Dec 12;
   research register F061: "exact artifact/source/system version mapped").
   On the version showing now, Continue in Coding opens a Coding project:
     · its page is exactly that version's HTML;
     · the project records the design, the version and the SHA-256 of what
       it started from, says so in the transcript, and keeps it with the
       session;
     · the design is not changed by working on the code;
     · earlier versions do not offer it (Restore one first), and the header
       keeps only Preview, Code, Download and GitHub. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { createHash } from 'crypto';

const V1 = '<!doctype html><html><body><h1>First</h1></body></html>';
const V2 = '<!doctype html><html><body><h1>Brew &amp; Co.</h1><p>Fresh daily.</p></body></html>';
const app = await bootApp({ viewport: { width: 1440, height: 900 } });
const { page, errors } = app;

/* Since Dec 12 Studio reads like a chat: a version's actions and checks sit
   behind its version line, which a person presses to open - and so does this
   test, before a click. */
{ const openFolds = () => page.evaluate(() => document.querySelectorAll('#st-log details.st-fold:not([open])').forEach(d => { d.open = true; }));
  for (const k of ['click', 'focus']) { const f = page[k].bind(page); page[k] = async (...a) => { await openFolds(); return f(...a); }; }
  const proto = Object.getPrototypeOf(page.locator('body'));
  if (!proto.__amvFolds) { proto.__amvFolds = true; const c = proto.click; proto.click = async function (...a) { await this.page().evaluate(() => document.querySelectorAll('#st-log details.st-fold:not([open])').forEach(d => { d.open = true; })); return c.apply(this, a); }; } }
await page.evaluate(async ([v1, v2]) => {
  document.getElementById('cookie-consent-banner')?.remove();
  setTab('studio'); for (let i = 0; i < 80 && !window._wsStudioTx; i++) await new Promise(x => setTimeout(x, 100));
  const a = _studioNewArtifact('Coffee page', 'page', 'A coffee page'); _studioSetHTML(v1, 'A coffee page', a); _studioSetHTML(v2, 'Make it about coffee', a);
  _studioShowCanvas('x'); _studioRenderPreview(v2); _studioRenderArtifacts();
  await new Promise(x => setTimeout(x, 600));
}, [V1, V2]);

section('Only the version showing now offers it, and the header is unchanged');
{
  const r = await page.evaluate(() => ({ lines: [...document.querySelectorAll('#st-log .st-sys')].map(l => ({ t: l.textContent, code: !!l.querySelector('.st-tocode') })),
    header: [...document.querySelectorAll('.studio-canvas .studio-bar .st-bar-r button')].filter(b => b.getBoundingClientRect().width > 0).map(b => b.getAttribute('aria-label') || b.textContent.trim()) }));
  ok(r.lines.length === 2 && !r.lines[0].code && r.lines[1].code, 'Continue in Coding is on the current version only', r.lines);
  ok(!r.header.some(h => /Coding/.test(h)), 'and not in the header', r.header);
}

section('It opens a Coding project from exactly that version');
{
  await page.click('#st-log .st-tocode');
  await page.waitForFunction(() => typeof _DEV !== 'undefined' && !!_DEV.fromDesign, null, { timeout: 8000 });
  const r = await page.evaluate(() => ({ tab: S.tab, file: (_DEV.project['index.html'] || {}).content, from: _DEV.fromDesign, files: Object.keys(_DEV.project),
    sys: _DEV.log.filter(m => m.role === 'sys').map(m => m.text).join(' '), saved: _sessSnapshot('dev').fromDesign }));
  const sha = createHash('sha256').update(V2).digest('hex');
  ok(r.tab === 'script' && r.file === V2 && r.files.length === 1, 'a Coding project whose page is that version, byte for byte', { tab: r.tab, files: r.files });
  ok(r.from && r.from.name === 'Coffee page' && r.from.version === 2 && r.from.sha256 === sha, 'it records the design, the version and the fingerprint of what it started from', r.from);
  ok(new RegExp('Started from the design “Coffee page”, version 2 \\(' + sha.slice(0, 12) + '\\)').test(r.sys) && /do not change the design/.test(r.sys), 'and says so in the transcript', r.sys);
  ok(r.saved && r.saved.sha256 === sha, 'and keeps it with the saved session', r.saved);
}

section('Working on the code does not change the design');
{
  await page.evaluate(() => _devSetFile('index.html', '<h1>Changed in code</h1>'));
  const html = await page.evaluate(() => (_STUDIO.artifacts.find(a => a.name === 'Coffee page') || {}).html);
  ok(html === V2, 'the design still says what it said', html && html.slice(0, 60));
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-design-continues-in-coding') > 0) process.exitCode = 1;
done();
