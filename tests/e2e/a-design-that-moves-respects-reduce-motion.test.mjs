/* A DESIGN THAT MOVES RESPECTS REDUCE MOTION (Dec 13; research F083
   "animations are checked in designs, not only in AMV"). People who turn on
   Reduce motion on their device should get a design that stops moving. When
   the showing design moves - keyframes, an animation, a timed transition, or
   script animation - and never asks prefers-reduced-motion, one small line
   under the reply says so. Anything else stays quiet. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const pg = (css, body = '<h1>Brew</h1>') => '<!doctype html><html lang="en"><head><style>' + css + '</style></head><body>' + body + '</body></html>';
const LINE = 'It moves, but does not slow down for people who turn on Reduce motion.';
const app = await bootApp({ viewport: { width: 1440, height: 900 } });
const { page, errors } = app;
const notes = (html, name) => page.evaluate(async ([html, name]) => {
  document.getElementById('cookie-consent-banner')?.remove();
  setTab('studio'); for (let i = 0; i < 80 && !window._wsStudioTx; i++) await new Promise(x => setTimeout(x, 100));
  const a = _studioNewArtifact(name, 'page', name); _studioSetHTML(html, name, a);
  _studioShowCanvas('x'); _studioRenderPreview(html); _studioRenderArtifacts();
  await new Promise(x => setTimeout(x, 200));
  return [...document.querySelectorAll('#st-log .st-notes .st-note-bad')].map(x => x.textContent);
}, [html, name]);

section('A design that moves and ignores the setting is named');
ok((await notes(pg('@keyframes spin{to{transform:rotate(1turn)}}h1{animation:spin 2s infinite}'), 'Spin')).includes(LINE), 'keyframes and an animation');
ok((await notes(pg('a{transition:color .3s ease}'), 'Fade')).includes(LINE), 'a timed transition');
ok((await notes(pg('', '<h1 id="t">Hi</h1><script>document.getElementById("t").animate([{opacity:0},{opacity:1}],400)</script>'), 'Script')).includes(LINE), 'an animation started from script');

section('Otherwise quiet');
ok(!(await notes(pg('@keyframes spin{to{transform:rotate(1turn)}}h1{animation:spin 2s infinite}@media (prefers-reduced-motion:reduce){h1{animation:none}}'), 'Kind')).includes(LINE), 'a design that turns its motion off for people who ask');
ok(!(await notes(pg('h1{color:#123}'), 'Still')).includes(LINE), 'a design that does not move');
ok(!(await notes(pg('a{transition:none;animation:none}'), 'None')).includes(LINE), 'transition and animation set to none');

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-design-that-moves-respects-reduce-motion') > 0) process.exitCode = 1;
done();
