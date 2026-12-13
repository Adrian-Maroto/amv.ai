/* A DESIGN'S ANIMATION BECOMES A VIDEO (Dec 13; 30 families in the owner's
   catalog ask for an animation as a video file). Nothing is generated: the
   design's own clock is stepped one frame at a time inside its sandboxed
   frame, each frame drawn, encoded by the browser and written as WebM.

   The video is checked by playing it back: it opens as a video of the size
   and length asked for, and at 1 s and at 4 s it shows what the design showed
   at that moment - a CSS animation's colour and a script-driven block's
   place - so the timing is the design's, not how long drawing took. */
import { readFileSync } from 'fs';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const ANIM = '<!doctype html><html lang="en"><head><style>html,body{margin:0;height:100%;background:#fff}'
  + '#c{position:absolute;left:0;top:0;width:100%;height:300px;animation:fade 5s linear forwards}@keyframes fade{from{background:#ff0000}to{background:#0000ff}}'
  + '#m{position:absolute;top:400px;left:0;width:40px;height:40px;background:#00c000}</style></head><body><div id="c"></div><div id="m"></div>'
  + '<script>var s=performance.now(),m=document.getElementById("m");(function f(){m.style.left=Math.round((performance.now()-s)/5000*1000)+"px";requestAnimationFrame(f)})();</script></body></html>';

const app = await bootApp({ viewport: { width: 1440, height: 900 } });
const { page, errors } = app;
await page.evaluate(async ([html]) => {
  document.getElementById('cookie-consent-banner')?.remove();
  setTab('studio'); for (let i = 0; i < 80 && !window._wsStudioTx; i++) await new Promise(x => setTimeout(x, 100));
  const a = _studioNewArtifact('Fade', 'page', 'Fade'); _studioSetHTML(html, 'Fade', a);
  _studioShowCanvas('x'); _studioRenderPreview(html); _studioRenderArtifacts();
  await new Promise(x => setTimeout(x, 600));
}, [ANIM]);

section('Download offers the animation as a video');
await page.click('#st-download');
const items = await page.evaluate(() => [...document.querySelectorAll('[role="menuitem"]')].map(x => x.textContent.trim()));
ok(items.includes('Its animation as a video (5 s, WebM)'), 'the design’s animation, as a video, is one of the ways to download it', items);
const dl = page.waitForEvent('download', { timeout: 180000 });
await page.locator('[role="menuitem"]', { hasText: 'Its animation as a video (5 s, WebM)' }).click();
const file = await dl;
const buf = readFileSync(await file.path());
ok(file.suggestedFilename() === 'fade-5s.webm' && buf.length > 2000 && buf[0] === 0x1A && buf[1] === 0x45 && buf[2] === 0xDF && buf[3] === 0xA3, 'a WebM file is downloaded', [file.suggestedFilename(), buf.length]);

section('It plays back as the design moved, moment by moment');
{
  const r = await page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(new Blob([bytes], { type: 'video/webm' }));
    document.body.appendChild(v);
    await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = () => rej(new Error('video error ' + (v.error && v.error.code))); setTimeout(() => rej(new Error('no metadata')), 15000); });
    const at = async (sec) => {
      await new Promise((res) => { v.onseeked = res; v.currentTime = sec; setTimeout(res, 5000); });
      const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; const g = c.getContext('2d'); g.drawImage(v, 0, 0);
      const px = (x, y) => [...g.getImageData(x, y, 1, 1).data].slice(0, 3);
      /* Where the green block is: the first green pixel along its row. */
      let left = -1; for (let x = 0; x < c.width; x++) { const p = px(x, 420); if (p[1] > 120 && p[0] < 90 && p[2] < 90) { left = x; break; } }
      return { colour: px(640, 150), left };
    };
    const out = { w: v.videoWidth, h: v.videoHeight, dur: v.duration, one: await at(1.0), four: await at(4.0) };
    v.remove(); return out;
  }, buf.toString('base64'));
  ok(r.w === 1280 && r.h === 720, 'a 1280 x 720 video', r);
  ok(Math.abs(r.dur - 5) < 0.25, 'five seconds long', r.dur);
  ok(r.one.colour[0] > 170 && r.one.colour[0] < 235 && r.one.colour[2] > 20 && r.one.colour[2] < 90, 'at 1 s the CSS animation is a fifth of the way from red to blue', r.one.colour);
  ok(r.four.colour[2] > 170 && r.four.colour[2] < 235 && r.four.colour[0] > 20 && r.four.colour[0] < 90, 'at 4 s it is four fifths of the way', r.four.colour);
  ok(Math.abs(r.one.left - 200) <= 12 && Math.abs(r.four.left - 800) <= 12, 'and the block the design’s own script moves is where the script put it at each moment', [r.one.left, r.four.left]);
}

section('The notice says what was made, and the frame is gone');
{
  const t = await page.evaluate(() => [...document.querySelectorAll('.toast, [role="status"]')].map(x => x.textContent).join(' | '));
  ok(/Downloaded fade-5s\.webm \(1280 × 720, 5 s, 150 frames\)/.test(t), 'named, with its size, length and frames', t.slice(0, 400));
  ok(await page.evaluate(() => !document.querySelector('iframe[title="recording"]')), 'and the frame it was recorded in is gone', true);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-designs-animation-becomes-a-video') > 0) process.exitCode = 1;
done();
