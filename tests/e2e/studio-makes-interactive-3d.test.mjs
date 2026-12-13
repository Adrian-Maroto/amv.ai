/* STUDIO MAKES INTERACTIVE 3D (owner, Dec 13: "make sure people can create
   these crazy interactive models with Studio, so it's clear what Studio is
   for and what Coding is for").

     · Studio and Coding each say what they are for, under their question;
       Studio's example is something you look at and play with;
     · the engine is told it may load three exact library files (3D, its
       orbit controls, animation, charts), each pinned to one version with
       the integrity hash of its bytes, and nothing else from outside;
     · a design that uses three.js really draws in Studio's sandboxed
       preview - the pixels are read back;
     · a copy of the library whose bytes are not the pinned ones is refused
       by the browser, and the design's broken script is reported;
     · a picture of such a design says its 3D part is not in it.
   The CDN is answered by this suite with the exact files from the npm
   package of that version (tests/fixtures/studio-libs). */
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const FIX = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'studio-libs');
const THREE_JS = readFileSync(join(FIX, 'three-0.128.0.min.js'));
const ORBIT_JS = readFileSync(join(FIX, 'OrbitControls-0.128.0.js'));
let tamper = false;
const app = await bootApp({ viewport: { width: 1440, height: 900 } });
const { page, errors } = app;
await page.context().route('https://cdn.jsdelivr.net/npm/three@0.128.0/**', (route) => {
  const url = route.request().url();
  const body = url.endsWith('/build/three.min.js') ? (tamper ? Buffer.concat([THREE_JS, Buffer.from('\n;window.__x=1;')]) : THREE_JS) : url.endsWith('/OrbitControls.js') ? ORBIT_JS : null;
  if (!body) return route.fulfill({ status: 404, body: '' });
  return route.fulfill({ status: 200, body, headers: { 'Content-Type': 'application/javascript', 'Access-Control-Allow-Origin': '*' } });
});

section('Each says what it is for');
{
  const r = await page.evaluate(async () => {
    document.getElementById('cookie-consent-banner')?.remove();
    const out = {};
    for (const k of ['studio', 'script']) { window._wsNew(k); for (let i = 0; i < 60 && !document.querySelector('#vc .build-head .ws-for'); i++) await new Promise(x => setTimeout(x, 50)); out[k] = (document.querySelector('#vc .build-head .ws-for') || {}).textContent || ''; if (k === 'studio') out.ph = (document.getElementById('dsn-prompt') || {}).placeholder; }
    return out;
  });
  ok(/interactive 3D models/.test(r.studio) && /animations/.test(r.studio), 'Studio: things you see and play with', r.studio);
  ok(/Build things that run/.test(r.script) && /products like AMV/.test(r.script), 'Coding: things that run, up to a whole product', r.script);
  ok(/3D model/.test(r.ph), 'and Studio’s example is an interactive model', r.ph);
}

/* A design the way the engine is told to write one: the pinned file, with its hash. */
const design = await page.evaluate(() => {
  const L = window._studioLibList; const tag = (l) => '<script src="' + l[1] + '" integrity="' + l[2] + '" crossorigin="anonymous"></script>';
  return '<!doctype html><html lang="en"><head><style>html,body{margin:0;height:100%;background:#000}canvas{display:block}</style></head><body>' + tag(L[0]) + tag(L[1])
    + '<script>var r=new THREE.WebGLRenderer({preserveDrawingBuffer:true});r.setSize(innerWidth,innerHeight);document.body.appendChild(r.domElement);'
    + 'var s=new THREE.Scene(),c=new THREE.PerspectiveCamera(50,innerWidth/innerHeight,.1,100);c.position.z=3;new THREE.OrbitControls(c,r.domElement);'
    + 's.add(new THREE.Mesh(new THREE.BoxGeometry(1.6,1.6,1.6),new THREE.MeshBasicMaterial({color:0xff3300})));(function f(){requestAnimationFrame(f);r.render(s,c)})();</script></body></html>';
});
const show = (html, name) => page.evaluate(async ([html, name]) => {
  setTab('studio'); for (let i = 0; i < 80 && !window._wsStudioTx; i++) await new Promise(x => setTimeout(x, 100));
  const a = _studioNewArtifact(name, 'page', name); _studioSetHTML(html, name, a);
  _studioShowCanvas('x'); _studioRenderPreview(html); _studioRenderArtifacts();
  await new Promise(x => setTimeout(x, 2500));
  for (let i = 0; i < 300; i++) { const n = document.querySelector('#st-log .st-notes'); if (n && n.dataset.checked) break; await new Promise(x => setTimeout(x, 100)); }
  return [...document.querySelectorAll('#st-log .st-notes .st-note-bad')].map(x => x.textContent);
}, [html, name]);
const centre = async () => {
  const box = await page.locator('#studio-frame').boundingBox();
  const png = await page.screenshot({ clip: { x: box.x + box.width / 2 - 2, y: box.y + box.height / 2 - 2, width: 4, height: 4 } });
  return page.evaluate(async (b64) => { const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return [...g.getImageData(1, 1, 1, 1).data].slice(0, 3); }, png.toString('base64'));
};

section('The engine is told exactly which files it may load');
{
  const sys = await page.evaluate(() => window._studioLibs);
  ok(/three@0\.128\.0\/build\/three\.min\.js sha384-/.test(sys) && /gsap@3\.12\.5/.test(sys) && /chart\.js@4\.4\.1/.test(sys) && /Nothing else from outside except Google Fonts/.test(sys), 'pinned files with their hashes, and nothing else', sys.slice(0, 200));
}

section('A three.js design really draws in the preview');
{
  const notes = await show(design, 'Spinning box');
  const px = await centre();
  ok(px[0] > 200 && px[1] < 120 && px[2] < 60, 'the orange box is drawn in the middle of the preview', px);
  ok(!notes.some(t => /script error/.test(t)), 'with no script error', notes);
}

section('A copy of the library that is not the pinned bytes is refused');
{
  tamper = true;
  const notes = await show(design, 'Tampered');
  const px = await centre();
  ok(px[0] < 40 && px[1] < 40 && px[2] < 40, 'nothing is drawn', px);
  ok(notes.some(t => /script error/.test(t) && /THREE/.test(t)), 'and the design’s broken script is reported', notes);
  tamper = false;
}

section('A picture of it says the 3D part is not in it');
{
  await show(design, 'Spinning box again');
  await page.click('#st-download');
  await page.locator('[role="menuitem"]', { hasText: 'As a picture (PNG)' }).click();
  for (let i = 0; i < 100; i++) { if (await page.evaluate(() => !!window.__amvLastExport)) break; await page.waitForTimeout(100); }
  const t = await page.evaluate(() => [...document.querySelectorAll('.toast, [role="status"]')].map(x => x.textContent).join(' | '));
  ok(/Parts its scripts draw, like a 3D model, are not in it; the HTML file has them\./.test(t), 'said in the download notice', t.slice(0, 300));
}

for (let i = errors.length - 1; i >= 0; i--) if (/integrity|THREE|WebGL/i.test(String(errors[i]))) errors.splice(i, 1);
ok(errors.length === 0, 'no page errors of AMV’s own', errors.slice(0, 3));
await app.close();
if (report('studio-makes-interactive-3d') > 0) process.exitCode = 1;
done();
