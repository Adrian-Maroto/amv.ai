/* AN UPLOADED PROJECT PREVIEWS AS IT WOULD BE SERVED (owner, Dec 13, queue
   item 5: "Preview does not work for the uploaded project").

   The old preview took the first .html file in the alphabet and swapped in
   any stylesheet or script whose NAME appeared in a tag; pictures were
   dropped at upload; modules never ran. A real site, zipped, is uploaded
   here and read from INSIDE the preview frame: the right page, its
   stylesheet and the one that stylesheet imports, its logo, a module and the
   module it imports, an old-style script. A React-style project that needs a
   build step says so plainly; a project with a built folder previews that. */
import { writeFileSync, mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { deflateRawSync } from 'zlib';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

function zip(entries){
  const locals = [], centrals = []; let off = 0;
  for (const [name, data, deflate] of entries) {
    const raw = Buffer.isBuffer(data) ? data : Buffer.from(data), body = deflate ? deflateRawSync(raw) : raw, nm = Buffer.from(name);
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
/* A real 2 x 2 PNG. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR4nGP8z8Dwn4GBgYGJgYGBAQAZ1gL+jmYk5gAAAABJRU5ErkJggg==', 'base64');
const dir = mkdtempSync(join(tmpdir(), 'amv-pv-'));
const site = join(dir, 'bakery-site.zip');
writeFileSync(site, zip([
  ['bakery/about/docs.html', '<!doctype html><h1 id="t">The docs page</h1>', true],
  ['bakery/index.html', '<!doctype html><html><head><link rel="stylesheet" href="css/site.css"><link rel="icon" href="./img/logo.png"></head>'
    + '<body><h1 id="t">Northwind Bakery</h1><img id="logo" src="img/logo.png" alt="logo"><p id="mod">waiting</p><p id="old">waiting</p>'
    + '<script src="js/legacy.js"></script><script type="module" src="./js/app.js"></script></body></html>', true],
  ['bakery/css/site.css', '@import "./base.css";\nh1{color:rgb(10, 20, 30)}\n.hero{background:url(../img/logo.png)}', true],
  ['bakery/css/base.css', 'body{background:rgb(250, 240, 230)}', false],
  ['bakery/js/app.js', 'import { price } from "./lib/price.js";\ndocument.getElementById("mod").textContent = "bread costs " + price(2);', true],
  ['bakery/js/lib/price.js', 'export const price = (n) => "$" + (n * 3);', false],
  ['bakery/js/legacy.js', 'document.getElementById("old").textContent = "old script ran";', false],
  ['bakery/img/logo.png', PNG, false],
]));
const vite = join(dir, 'react-app.zip');
writeFileSync(vite, zip([
  ['shop/package.json', '{"name":"shop","dependencies":{"react":"^19.0.0"},"devDependencies":{"vite":"^6.0.0"}}', false],
  ['shop/index.html', '<!doctype html><div id="root"></div><script type="module" src="/src/main.jsx"></script>', false],
  ['shop/src/main.jsx', 'import React from "react";\nexport default function App(){ return <h1>Shop</h1>; }', false],
]));
const built = join(dir, 'built-app.zip');
writeFileSync(built, zip([
  ['shop/package.json', '{"name":"shop","dependencies":{"react":"^19.0.0"}}', false],
  ['shop/index.html', '<!doctype html><div id="root"></div><script type="module" src="/src/main.jsx"></script>', false],
  ['shop/src/main.jsx', 'export default 1;', false],
  ['shop/dist/index.html', '<!doctype html><h1 id="t">Built shop</h1><script type="module" src="/assets/index-abc.js"></script>', false],
  ['shop/dist/assets/index-abc.js', 'document.getElementById("t").dataset.ran = "yes";', false],
]));

const app = await bootApp({ tab: 'chat', user: { name: 'T', email: 't@x.com', ini: 'T' } });
const { page, errors } = app;
await page.setViewportSize({ width: 1440, height: 900 });
const fresh = () => page.evaluate(async () => {
  _wsLibrary('script'); for (let i = 0; i < 50 && !window._wsNew; i++) await new Promise(r => setTimeout(r, 100));
  _wsNew('script'); for (let i = 0; i < 50 && !document.getElementById('dev-files'); i++) await new Promise(r => setTimeout(r, 100));
});
/* The preview frame's own document, read from inside it. */
const inPreview = async (fn) => {
  for (let i = 0; i < 60; i++) {
    const f = page.frames().find(x => /preview\.html/.test(x.url()) && x.parentFrame() === page.mainFrame());
    if (f) { try { const r = await f.evaluate(fn); if (r && r.ready) return r; } catch (e) {} }
    await page.waitForTimeout(150);
  }
  return null;
};

section('A zipped site previews its own index page, as a server would serve it');
{
  await fresh();
  await page.setInputFiles('#dev-files', site);
  await page.waitForFunction(() => Object.keys(_DEV.project || {}).length >= 6, null, { timeout: 10000 });
  const said = await page.evaluate(() => (_DEV.log || []).filter(l => l.role === 'sys').map(l => l.text).pop());
  ok(/A picture, font or sound is kept for the preview only\./.test(said || ''), 'the logo is kept for the preview, and said', said);
  ok(await page.evaluate(() => !Object.keys(_DEV.project).some(p => /logo\.png/.test(p))), 'and it is not a project file - AMV is never sent it');
  await page.evaluate(() => { const b = document.querySelector('.dev-tx-b[data-tx="preview"]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); });
  await page.waitForTimeout(400);
  const r = await inPreview(() => {
    const t = document.getElementById('t'); if (!t) return null;
    const img = document.getElementById('logo');
    return { ready: document.getElementById('mod').textContent !== 'waiting' || performance.now() > 4000,
      title: t.textContent, h1: getComputedStyle(t).color, bg: getComputedStyle(document.body).backgroundColor,
      img: img ? img.naturalWidth : -1, mod: document.getElementById('mod').textContent, old: document.getElementById('old').textContent };
  });
  ok(r && r.title === 'Northwind Bakery', 'the index page, not the docs page that sorts first', r && r.title);
  ok(r && r.h1 === 'rgb(10, 20, 30)', 'its stylesheet, found relative to the page', r && r.h1);
  ok(r && r.bg === 'rgb(250, 240, 230)', 'and the stylesheet that one imports', r && r.bg);
  ok(r && r.img === 2, 'its logo, drawn', r && r.img);
  ok(r && r.mod === 'bread costs $6', 'a module, and the module it imports, ran', r && r.mod);
  ok(r && r.old === 'old script ran', 'and the old-style script ran', r && r.old);
}

section('The kept pictures come back with the project');
{
  const id = await page.evaluate(async () => { for (let i = 0; i < 40 && !(_activeSession.dev && _DEV.assetsFor === _activeSession.dev); i++) await new Promise(r => setTimeout(r, 250)); return _activeSession.dev; });
  ok(!!id, 'the project is saved as a session', id);
  /* The session's own Library button leaves the project (saved, then the
     workspace emptied for the next one). */
  await page.evaluate(() => document.getElementById('bld-home').click());
  await page.waitForSelector('.ws-lib', { timeout: 10000 });
  ok(await page.evaluate(() => !Object.keys(_DEV.assets || {}).length), 'leaving it clears them from the tab');
  await page.evaluate((sid) => _sessResume(sid), id);
  await page.waitForFunction(() => Object.keys(_DEV.assets || {}).length === 1, null, { timeout: 10000 }).catch(() => {});
  ok(await page.evaluate(() => Object.keys(_DEV.assets || {}).join()) === 'bakery/img/logo.png', 'opening it again brings the logo back from this device');
}

section('A project that needs a build step says so, plainly');
{
  await fresh();
  await page.setInputFiles('#dev-files', vite);
  await page.waitForFunction(() => Object.keys(_DEV.project || {}).length >= 3, null, { timeout: 10000 });
  await page.evaluate(() => { const b = document.querySelector('.dev-tx-b[data-tx="preview"]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); });
  await page.waitForTimeout(500);
  const msg = await page.evaluate(() => (document.getElementById('dev-prev-body') || {}).textContent || '');
  ok(/needs a build step/.test(msg) && /\/src\/main\.jsx/.test(msg) && /npm run build/.test(msg), 'not a blank page: what it needs and what to do', msg.slice(0, 160));
}

section('A project with a built folder previews the built page');
{
  await fresh();
  await page.setInputFiles('#dev-files', built);
  await page.waitForFunction(() => Object.keys(_DEV.project || {}).length >= 5, null, { timeout: 10000 });
  await page.evaluate(() => { const b = document.querySelector('.dev-tx-b[data-tx="preview"]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); });
  await page.waitForTimeout(400);
  const r = await inPreview(() => { const t = document.getElementById('t'); return t ? { ready: t.dataset.ran === 'yes' || performance.now() > 4000, title: t.textContent, ran: t.dataset.ran } : null; });
  ok(r && r.title === 'Built shop' && r.ran === 'yes', 'dist/index.html, with its script found from the site’s top', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
report();
done();
