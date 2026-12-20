/* CODING REDRAWS ONLY WHAT CHANGED (Build 26 audit A059, A061).

   The transcript was rebuilt with every streamed word and the view forced to
   the bottom. Held here, through the real renderer that streaming calls:
     · earlier turns are the same elements after later output arrives;
     · a fold somebody opened stays open, and a selection in an earlier turn
       survives;
     · somebody reading an earlier turn is not pulled away from it;
     · somebody at the bottom follows the new output, and sending scrolls down. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 1280, height: 800 } });
const { page, errors } = app;
await page.evaluate(async () => {
  document.getElementById('cookie-consent-banner')?.remove();
  window._wsNew('script');
  for (let k = 0; k < 100 && !document.getElementById('dev-log'); k++) await new Promise(x => setTimeout(x, 50));
  const long = Array.from({ length: 30 }, (_, i) => 'Line ' + i + ' of an earlier answer that is long enough to scroll.').join('\n\n');
  _DEV.log = [
    { role: 'user', text: 'Make a bakery site' },
    { role: 'ai', text: long, steps: [{ name: 'run_command', input: { command: 'npm test' }, ok: true, exitCode: 0 }] },
    { role: 'user', text: 'Add a menu page' },
    { role: 'ai', text: 'Working on it' },
  ];
  _devRenderLog();
});

section('A059 - earlier turns keep their elements while a later one streams');
{
  const r = await page.evaluate(async () => {
    const el = document.getElementById('dev-log');
    const first = el.children[1];
    const fold = first.querySelector('details.dev-fold');
    if (fold) fold.open = true;
    await new Promise(x => setTimeout(x, 30));
    const txt = first.querySelector('.dev-ai-txt');
    const sel = getSelection(); sel.removeAllRanges(); const rg = document.createRange(); rg.selectNodeContents(txt.firstElementChild || txt); sel.addRange(rg);
    const last = _DEV.log[_DEV.log.length - 1];
    for (const w of [' the', ' menu', ' page', ' now.']) { last.text += w; _devRenderLog(); }
    return { same: el.children[1] === first, open: !!(first.querySelector('details.dev-fold') || {}).open, sel: String(getSelection()).length > 0,
      lastText: el.lastElementChild.textContent.trim(), n: el.children.length, keys: [...el.children].map(c => c.dataset.k) };
  });
  ok(r.same, 'the earlier answer is the same element after four streamed words', r);
  ok(r.open, 'the fold that was opened is still open', r.open);
  ok(r.sel, 'and text selected in it is still selected', r.sel);
  ok(r.lastText === 'Working on it the menu page now.' && r.n === 4, 'while the newest turn shows every word', r);
  ok(r.keys.every(Boolean) && new Set(r.keys).size === 4, 'each turn has a key of its own', r.keys);
}

section('A061 - a reader looking at an earlier turn is not pulled down');
{
  const r = await page.evaluate(async () => {
    const el = document.getElementById('dev-log');
    el.scrollTop = 0; await new Promise(x => setTimeout(x, 30));
    const last = _DEV.log[_DEV.log.length - 1];
    for (let i = 0; i < 8; i++) { last.text += '\n\nMore output ' + i; _devRenderLog(); }
    return { top: el.scrollTop, can: el.scrollHeight > el.clientHeight + 200 };
  });
  ok(r.can && r.top === 0, 'scrolled to the top, it stays at the top as output arrives', r);
  const b = await page.evaluate(async () => {
    const el = document.getElementById('dev-log');
    el.scrollTop = el.scrollHeight; await new Promise(x => setTimeout(x, 30));
    const last = _DEV.log[_DEV.log.length - 1];
    for (let i = 0; i < 8; i++) { last.text += '\n\nEven more ' + i; _devRenderLog(); }
    return { gap: Math.round(el.scrollHeight - el.scrollTop - el.clientHeight) };
  });
  ok(b.gap < 4, 'at the bottom, it follows the new output', b);
  const s = await page.evaluate(async () => {
    const el = document.getElementById('dev-log');
    el.scrollTop = 0; await new Promise(x => setTimeout(x, 30));
    _DEV.log.push({ role: 'user', text: 'And a contact form' }); _devRenderLog();
    return { gap: Math.round(el.scrollHeight - el.scrollTop - el.clientHeight) };
  });
  ok(s.gap < 4, 'sending something scrolls down to it, wherever the reader was', s);
}

section('Buttons in a redrawn turn still work, and nothing is wired twice');
{
  const r = await page.evaluate(async () => {
    _DEV.log.push({ role: 'ai', text: 'Here', code: 'console.log(1)', lang: 'js' }); _devRenderLog();
    const el = document.getElementById('dev-log');
    let writes = 0; const real = navigator.clipboard && navigator.clipboard.writeText;
    try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { writes++; } } }); } catch (e) {}
    _DEV.log[_DEV.log.length - 1].text += ' it is'; _devRenderLog(); _devRenderLog();
    const f = el.lastElementChild.querySelector('details.dev-fold'); if (f) f.open = true;
    el.lastElementChild.querySelector('.dev-copy').click();
    return { writes, label: el.lastElementChild.querySelector('.dev-copy').textContent };
  });
  ok(r.writes === 1 && r.label === 'copied', 'copy, pressed once after two redraws, copies once', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('coding-redraws-only-what-changed') > 0) process.exitCode = 1;
done();
