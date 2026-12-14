/* A ZIP OPENS AS A PROJECT (owner, Dec 10: "I can't upload files like my zip
   on Build an app or Work on code ... the thing is out of frame").

   Script's upload took a .zip and refused it as "not text". It is opened on the
   device now: its text files join the project with their folder paths, folders
   that are installed rather than written (node_modules, .git) and a binary are
   left out and named, and a path that climbs out of the archive is never
   written. And the menu that offers it is on screen, now that the composer sits
   at the bottom of a new session. */
import { writeFileSync, mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { deflateRawSync } from 'zlib';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

/* A real archive, written here: some entries stored, some deflated, as tools
   write them. The reader does not check the CRC, so it is written as 0. */
function zip(entries){
  const locals = [], centrals = []; let off = 0;
  for (const [name, text, deflate] of entries) {
    const raw = Buffer.from(text), body = deflate ? deflateRawSync(raw) : raw, nm = Buffer.from(name);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(deflate ? 8 : 0, 8);
    lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nm.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(deflate ? 8 : 0, 10);
    ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, nm, body); centrals.push(ch, nm); off += 30 + nm.length + body.length;
  }
  const cd = Buffer.concat(centrals), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]);
}
const dir = mkdtempSync(join(tmpdir(), 'amv-zip-'));
const good = join(dir, 'bakery-site.zip');
writeFileSync(good, zip([
  ['bakery/index.html', '<!doctype html><title>Bakery</title><main id="app"></main><script src="app.js"></script>', true],
  ['bakery/app.js', 'document.getElementById("app").textContent = "Fresh bread daily";', false],
  ['bakery/styles/site.css', 'body{font-family:serif}', true],
  ['bakery/node_modules/left-pad/index.js', 'module.exports = 1;', false],
  ['bakery/.git/HEAD', 'ref: refs/heads/main', false],
  ['__MACOSX/bakery/._index.html', 'x', false],
  ['bakery/logo.png', '\x89PNG not really', false],
  ['bakery/setup.exe', 'MZ', false],
  ['bakery/../../escape.js', 'alert(1)', false],
  ['bakery/', '', false],
]));
const broken = join(dir, 'broken.zip');
writeFileSync(broken, Buffer.from('PK\x03\x04 this is not a whole archive'));

const app = await bootApp({ tab: 'chat', user: { name: 'Adrian Maroto', email: 'a@x.com', ini: 'A' } });
const { page, errors } = app;
await page.setViewportSize({ width: 1280, height: 800 });
await page.evaluate(() => _wsLibrary('script'));
await page.waitForSelector('.ws-lib', { timeout: 10000 });
await page.evaluate(() => _wsNew('script'));
await page.waitForSelector('#dev-msg', { timeout: 10000 });

section('The upload menu offers a .zip, and is on screen');
{
  await page.click('#dev-add');
  const m = await page.evaluate(() => {
    const menu = document.getElementById('dev-add-menu'); const r = menu.getBoundingClientRect();
    return { text: menu.textContent, top: r.top, bottom: r.bottom, vh: innerHeight, shown: getComputedStyle(menu).display !== 'none' };
  });
  ok(m.shown && /\.zip/.test(m.text), 'the menu says a .zip is welcome', m.text);
  ok(m.top >= 0 && m.bottom <= m.vh, 'and the whole menu is inside the window, with the composer at the bottom', m);
  await page.keyboard.press('Escape');
  await page.evaluate(() => { const x = document.getElementById('dev-add-menu'); if (x) x.style.display = 'none'; });
}

section('A zipped project opens as that project');
{
  await page.setInputFiles('#dev-files', good);
  await page.waitForFunction(() => (_DEV.log || []).some(l => l.role === 'sys' && /^Opened /.test(l.text)), null, { timeout: 10000 });
  const r = await page.evaluate(() => ({ assets: Object.keys(_DEV.assets || {}), files: Object.keys(_DEV.project).sort(), app: (_DEV.project['bakery/app.js'] || {}).content,
    said: (_DEV.log || []).filter(l => l.role === 'sys').map(l => l.text).join(' | ') }));
  ok(r.files.join() === 'bakery/app.js,bakery/index.html,bakery/styles/site.css', 'its text files, with their folder paths - stored and deflated alike', r.files);
  ok(r.app === 'document.getElementById("app").textContent = "Fresh bread daily";', 'read exactly', r.app);
  ok(!r.files.some(f => /node_modules|\.git|__MACOSX/.test(f)), 'nothing from node_modules, .git or a Mac’s resource folder', r.files);
  ok(!r.files.some(f => /escape/.test(f)), 'and a path that climbs out of the archive is never written', r.files);
  ok(/^Opened 3 files\. A picture, font or sound is kept for the preview only\. Left out: 1 file of a kind AMV does not open \(setup\.exe\); /.test(r.said), 'it says what it opened, what it keeps for the preview, then what it left out, in plain words', r.said);
  ok(/installed rather than written/.test(r.said) && !/logo\.png/.test(r.said), 'and names what it left out, and why - the logo is not among them', r.said);
  ok(r.assets.join() === 'bakery/logo.png', 'the logo is kept for the preview, under its folder path', r.assets);
}

section('A broken archive is named, not swallowed');
{
  await page.setInputFiles('#dev-files', broken);
  await page.waitForTimeout(600);
  const said = await page.evaluate(() => (_DEV.log || []).filter(l => l.role === 'sys').map(l => l.text).pop());
  ok(/broken\.zip \(it could not be opened\)/.test(said || ''), 'it says the archive could not be opened', said);
  ok(await page.evaluate(() => Object.keys(_DEV.project).length === 3), 'and the project is untouched');
}

section('The report is in the language the person reads');
{
  await page.evaluate(async () => { saveStr('amv_lang', 'es'); await _i18nLoadPack('es'); });
  await page.setInputFiles('#dev-files', broken);
  await page.waitForTimeout(600);
  const said = await page.evaluate(() => (_DEV.log || []).filter(l => l.role === 'sys').map(l => l.text).pop());
  ok(said === 'No se abrió nada. Se dejó fuera: broken.zip (no se pudo abrir).', 'in Spanish, every part of it, with the file’s own name kept', said);
  await page.evaluate(() => saveStr('amv_lang', 'en'));
}

section('On a phone the menu is on screen too');
{
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => _wsNew('script'));
  await page.waitForSelector('#dev-shell.dev-blank', { timeout: 10000 });
  await page.click('#dev-add');
  const m = await page.evaluate(() => { const r = document.getElementById('dev-add-menu').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, vw: innerWidth, vh: innerHeight }; });
  ok(m.top >= 0 && m.bottom <= m.vh && m.left >= 0 && m.right <= m.vw, 'the whole menu fits the phone', m);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
report();
done();
