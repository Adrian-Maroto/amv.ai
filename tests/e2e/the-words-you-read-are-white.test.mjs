/* THE WORDS YOU READ ARE WHITE (queue item 15, owner Dec 13: "text is grey
   where it should be white - the model picker, voice, AMV can make mistakes,
   Settings, keyboard, New chat, Crew, the chat list, and the rest").

   What a person reads or presses is in the text colour - white in dark mode,
   near-black in light: the sidebar's entries and their icons, the chat list,
   the engine picker, the line under the box, the plan line, and the icon
   buttons (sidebar toggle, theme, keyboard shortcuts, +, dictate, and the
   tools at the foot of the sidebar). Grey is kept for what is ABOUT the
   page rather than in it: section headings, and a switch that is off. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 800 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(() => {
  localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true }));
  document.getElementById('cookie-consent-banner')?.remove();
  const a = newConvObj('Garden plan'); a.msgs = [{ r: 'u', c: 'x' }, { r: 'a', c: 'y' }]; S.convs = [a]; renderHist();
});
await page.waitForTimeout(400);

const read = () => page.evaluate(() => {
  const tok = (v) => { const p = document.createElement('i'); p.style.color = 'var(' + v + ')'; document.body.appendChild(p); const c = getComputedStyle(p).color; p.remove(); return c; };
  const TX = tok('--tx'), MU = tok('--mu');
  const textOf = (start) => { let hit = null; const walk = (n) => { for (const c of n.childNodes) { if (hit) return; if (c.nodeType === 3 && c.nodeValue.trim().startsWith(start) && c.parentElement.offsetParent) hit = c.parentElement; else if (c.nodeType === 1) walk(c); } }; walk(document.body); return hit; };
  const col = (e) => e ? getComputedStyle(e).color : null;
  const words = { 'New chat': col(textOf('New chat')), 'Crew': col(textOf('Crew')), 'Handoff': col(textOf('Handoff')), 'the chat list': col(textOf('Garden plan')),
    'the engine picker': col(document.querySelector('.inp-model-sel')), 'the line under the box': col(document.querySelector('.amv-disclaimer')), 'the plan line': col(document.querySelector('.cv-plan')) };
  const icon = (sel) => { const b = document.querySelector(sel); return b ? col(b) : null; };
  const icons = { 'sidebar toggle': icon('[aria-label="Toggle sidebar"]'), 'theme': icon('[aria-label="Toggle light/dark mode"]'), 'keyboard shortcuts': icon('[aria-label="Keyboard shortcuts"]'),
    '+': icon('[aria-label="Add files and more"]'), 'dictate': icon('[aria-label="Dictate"]'),
    'sidebar entry icons': (() => { const s = document.querySelector('#sb .snb svg'); return s ? col(s) + '@' + getComputedStyle(s).opacity : null; })() };
  const heading = col(textOf('Recents'));
  return { TX, MU, words, icons, heading };
});

for (const theme of ['dark', 'light']) {
  section('In ' + theme + ' mode, what you read and press is in the text colour');
  /* Read when nothing is on its way to its colour any more, not after a guess at how long that takes. A word
     inside a word that fades starts again with it, so it is asked until nothing is left. */
  await page.evaluate(async (t) => { _themeApply(t); for (let a; (a = document.getAnimations().filter((x) => x instanceof CSSTransition)).length;) await Promise.all(a.map((x) => x.finished.catch(() => {}))); }, theme);
  const r = await read();
  /* The main sidebar's white is a touch softer than the page's (owner, Dec
     15: "a bit less shiny") - still far nearer the text colour than grey. */
  const rgb = (c) => (c || '').match(/[\d.]+/g).slice(0, 3).map(Number);
  const near = (c) => { const a = rgb(c), t = rgb(r.TX), m = rgb(r.MU); const d = (x, y) => Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); return d(a, t) < d(a, m) && d(a, t) < 48; };
  const SIDE = ['New chat', 'Crew', 'Handoff', 'the chat list'];
  for (const [k, v] of Object.entries(r.words)) ok(SIDE.includes(k) ? near(v) : v === r.TX, k + (SIDE.includes(k) ? ' is a soft white, near the text colour and nowhere near grey' : ' is in the text colour'), [v, r.TX]);
  for (const [k, v] of Object.entries(r.icons)) {
    /* (The row of tool icons under the sidebar moved into the account menu,
       Dec 15 - there is no row left to measure.) */
    if (k === 'sidebar entry icons') ok(near(v.split('@')[0]) && v.endsWith('@1'), k + ' are a soft white, not faded', v);
    else ok(v === r.TX, 'the ' + k + ' icon is in the text colour', [v, r.TX]);
  }
  ok(r.heading === r.TX, 'the heading over the chats is in the text colour too (owner, Dec 22)', [r.heading, r.TX]);
  if (theme === 'dark') ok(r.TX === 'rgb(255, 255, 255)', 'in dark mode that colour is white', r.TX);
  if (process.env.AMV_SHOTS) await page.screenshot({ path: process.env.AMV_SHOTS + '/white-' + theme + '.png' });
}
await page.evaluate(() => _themeApply('dark'));

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('the-words-you-read-are-white') > 0) process.exitCode = 1;
done();
