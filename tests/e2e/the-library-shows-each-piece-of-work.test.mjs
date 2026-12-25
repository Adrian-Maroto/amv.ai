/* THE LIBRARY SHOWS EACH PIECE OF WORK (queue item 9, owner Dec 13: "Your
   code / Your designs show a preview of each item").

   Checked on the cards themselves, inside their sandboxed frames:
     · an uploaded website shows as itself - its own styling and the logo kept
       beside it on this device, each card's frame loaded once (a second load
       a moment later is what crashed the browser in LESSONS 697);
     · a project past a megabyte (kept in the browser's database) shows its
       page too, and still does after a reload;
     · a script with no page shows what it is, not its source;
     · a new project is named for its own folder - it used to inherit the
       previous project's name from a device-wide copy;
     · Studio's designs show themselves, and their kind reads "Web page" (in
       the person's language), not the stored word "page". */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { spawnSync } from 'child_process';

const dir = mkdtempSync(join(tmpdir(), 'amv-lib-'));
const py = spawnSync('python3', ['-c', `
import zipfile, struct, zlib, sys, os
d = sys.argv[1]
def png(w, h, rgb):
    raw = b''.join(b'\\x00' + bytes(rgb) * w for _ in range(h))
    def ch(t, x): return struct.pack('>I', len(x)) + t + x + struct.pack('>I', zlib.crc32(t + x) & 0xffffffff)
    return b'\\x89PNG\\r\\n\\x1a\\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw)) + ch(b'IEND', b'')
with zipfile.ZipFile(os.path.join(d, 'bakery.zip'), 'w') as z:
    z.writestr('bakery/index.html', '<!doctype html><link rel="stylesheet" href="css/site.css"><header><img id="logo" src="img/logo.png" alt="logo"><h1 id="name">Rosa’s Bakery</h1></header>')
    z.writestr('bakery/css/site.css', 'body{margin:0;background:rgb(251, 244, 234)}h1{color:rgb(192, 98, 59)}')
    z.writestr('bakery/img/logo.png', png(16, 16, (250, 210, 120)))
with zipfile.ZipFile(os.path.join(d, 'shop.zip'), 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('shop/index.html', '<!doctype html><h1 id="name">Green Grocer</h1>')
    for i in range(2500): z.writestr('shop/src/m%04d.js' % i, ('// %d\\n' % i) + ('/* padding to pass a megabyte */\\n' * 16))
`, dir], { encoding: 'utf8' });
if (py.status !== 0) throw new Error('could not build the archives: ' + py.stderr);

const app = await bootApp({ viewport: { width: 1280, height: 860 } });
const { page, errors } = app;
const fresh = (k) => page.evaluate(async (kind) => {
  document.getElementById('cookie-consent-banner')?.remove(); window._wsNew(kind);
  for (let i = 0; i < 100 && !(kind === 'studio' || document.getElementById('dev-files')); i++) await new Promise(x => setTimeout(x, 50));
}, k);
const upload = async (zip) => {
  await fresh('script');
  await page.setInputFiles('#dev-files', join(dir, zip));
  await page.waitForFunction(() => _DEV.log.some(l => l.role === 'sys' && l.text), null, { timeout: 60000 });
  await page.waitForFunction(() => !Object.keys(_DEV.assets || {}).length || _DEV.assetsFor === _activeSession.dev, null, { timeout: 10000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => { try { _sessFlush('dev'); } catch (e) {} });
  await page.waitForTimeout(800);
};
/* What each card's frame shows, read inside the frame. */
const inside = async () => {
  const out = {};
  for (let k = 0; k < 40; k++) {
    for (const fr of page.frames()) {
      if (fr.parentFrame() !== page.mainFrame() || !/preview\.html/.test(fr.url())) continue;
      try {
        const r = await fr.evaluate(() => { const n = document.getElementById('name'), l = document.getElementById('logo');
          return n ? { name: n.textContent, colour: getComputedStyle(n).color, logo: l ? l.naturalWidth : null, logoSrc: l ? l.getAttribute('src').slice(0, 15) : null } : null; });
        if (r) out[r.name] = r;
      } catch (e) {}
    }
    if (Object.keys(out).length >= 2 && Object.values(out).every(r => r.logo !== 0)) break;
    await page.waitForTimeout(150);
  }
  return out;
};
const cards = () => page.evaluate(() => [...document.querySelectorAll('.ws-card')].map(c => ({
  t: c.querySelector('.ws-meta-t').textContent, s: c.querySelector('.ws-meta-s').textContent,
  frame: !!c.querySelector('iframe.ws-thumb-frame'), txt: c.querySelector('.ws-thumb').textContent })));

await upload('bakery.zip');
await upload('shop.zip');
await fresh('script');
await page.evaluate(() => { _devSetFile('analysis.py', 'import csv\nprint("hello")\n'); _DEV.activePath = 'analysis.py'; _sessTouch('dev'); _sessFlush('dev'); });
await page.waitForTimeout(600);

section('Your code: each project is shown as itself');
{
  await page.evaluate(() => { window.__loads = new Map(); const o = window._previewSend; window._previewSend = function(f){ window.__loads.set(f, (window.__loads.get(f) || 0) + 1); return o.apply(this, arguments); }; _wsLibrary('script'); });
  await page.waitForTimeout(1500);
  const c = await cards();
  const by = Object.fromEntries(c.map(x => [x.t, x]));
  ok(by.bakery && by.shop && by['analysis.py'], 'three projects, each under its own name (the second did not take the first one’s)', c.map(x => x.t));
  ok(by.bakery && by.bakery.frame && by.shop && by.shop.frame, 'the two websites are drawn as pages', c);
  ok(by['analysis.py'] && !by['analysis.py'].frame && /PY/.test(by['analysis.py'].txt) && !/import csv/.test(by['analysis.py'].txt), 'the script shows what it is, not its source', by['analysis.py']);
  const r = await inside();
  ok(r['Rosa’s Bakery'] && r['Rosa’s Bakery'].colour === 'rgb(192, 98, 59)', 'the bakery card shows the bakery, in its own styling', r['Rosa’s Bakery']);
  ok(r['Rosa’s Bakery'] && r['Rosa’s Bakery'].logo === 16 && r['Rosa’s Bakery'].logoSrc.startsWith('data:image/png'), 'with its logo, kept beside it on this device', r['Rosa’s Bakery']);
  ok(r['Green Grocer'], 'the project past a megabyte shows its page too', Object.keys(r));
  const loads = await page.evaluate(() => [...window.__loads.values()]);
  ok(loads.length === 2 && loads.every(n => n === 1), 'each card’s frame is loaded once', loads);
}

section('After a reload, the big project’s card still shows its page');
{
  await page.reload();
  await page.waitForFunction(() => typeof _wsLibrary === 'function', null, { timeout: 20000 });
  await page.evaluate(async () => { document.getElementById('cookie-consent-banner')?.remove(); S.user = S.user || { name: 'Test', email: 'test@amv.dev', ini: 'T' }; try { goApp(); _loadSessions(); closeOvr(); } catch (e) {} await _wsLibrary('script'); });
  await page.waitForTimeout(2000);
  const c = await cards();
  const shop = c.find(x => x.t === 'shop');
  ok(shop && shop.frame, 'its card is still a page', c);
  const r = await inside();
  ok(r['Green Grocer'], 'showing the project', Object.keys(r));
}

section('A big project saved before its card knew it held a page still shows it');
{
  await page.evaluate(() => { const s = _SESSIONS.find(x => x.state && x.state.projectRef); if (s) delete s.state.projectRef.web; _wsLibrary('script'); });
  await page.waitForTimeout(1500);
  const r = await inside();
  ok(r['Green Grocer'], 'the page is read from its files', Object.keys(r));
}

section('Your designs: each design is shown as itself, named by its kind');
{
  await page.evaluate(async () => {
    for (const [n, html] of [['Jazz poster', '<!doctype html><h1 id="name">Jazz night</h1>'], ['Menu card', '<!doctype html><h1 id="name">Café menu</h1>']]) {
      window._wsNew('studio'); await new Promise(x => setTimeout(x, 400));
      const a = _studioNewArtifact(n, 'page', n); a.html = html; a.history = [{ brief: n, html, ts: Date.now() }];
      _sessTouch('studio'); _sessFlush('studio'); await new Promise(x => setTimeout(x, 300));
    }
    _wsLibrary('studio');
  });
  await page.waitForTimeout(1500);
  const c = await cards();
  ok(c.length === 2 && c.every(x => x.frame), 'both designs are drawn', c);
  ok(c.every(x => /Web page/.test(x.s) && !/· page$/.test(x.s)), 'their kind reads "Web page", not the stored word', c.map(x => x.s));
  const types = await page.evaluate(() => { const s = [...document.querySelectorAll('.ws-lib-bar select')][0]; return s ? [...s.options].map(o => o.textContent) : []; });
  ok(types.includes('Web page') && !types.includes('page'), 'and so does the Type filter', types);
  const r = await inside();
  ok(r['Jazz night'] && r['Café menu'], 'each card shows its own design', Object.keys(r));
  await page.evaluate(async () => { saveStr('amv_lang', 'es'); await _i18nLoadPack('es'); _applyDir(); _wsLibrary('studio'); });
  await page.waitForTimeout(1000);
  const es = await cards();
  ok(es.every(x => /Página web/.test(x.s) && !/ now /.test(x.s)), 'in Spanish, "Página web", edited "ahora"', es.map(x => x.s));
  if (process.env.AMV_SHOTS) await page.screenshot({ path: process.env.AMV_SHOTS + '/library-designs-es.png' });
  await page.evaluate(() => { saveStr('amv_lang', 'en'); _applyDir(); });
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('the-library-shows-each-piece-of-work') > 0) process.exitCode = 1;
done();
