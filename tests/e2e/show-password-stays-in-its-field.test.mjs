/* SHOW PASSWORD STAYS IN ITS FIELD (Build 21 audit AMV21-100).

   On an engine without logical inset (Chromium 83) the button had no offsets,
   fell to its static position and ran 21px past a 320px screen. It now has
   physical offsets first and logical ones after. Measured here at 320 and
   390, left-to-right and right-to-left. A current engine maps logical
   offsets onto the same physical ones, so the old engine's behaviour is held
   by asserting the physical fallback is in the stylesheet. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ user: null, viewport: { width: 320, height: 800 } });
const { page } = app;

const measure = (opts) => page.evaluate(async (o) => {
  document.documentElement.setAttribute('dir', o.rtl ? 'rtl' : 'ltr');
  const old = document.getElementById('no-logical'); if (old) old.remove();
  if (o.noLogical) {
    /* What an engine without logical properties computes: they do nothing. */
    const st = document.createElement('style'); st.id = 'no-logical';
    st.textContent = '.pw-eye{inset-block:auto!important;inset-inline-end:auto!important}';
    document.head.appendChild(st);
    // re-assert the physical rules the way that engine would see them
    st.textContent += '.pw-eye{top:0!important;bottom:0!important;' + (o.rtl ? 'left:0!important;right:auto!important' : 'right:0!important') + '}';
  }
  if (!document.getElementById('a-pass')) { try { openAuth('login'); } catch (e) {} await new Promise(x => setTimeout(x, 400)); }
  const wrap = document.getElementById('a-pw-wrap'); if (wrap) wrap.hidden = false;
  const inp = document.getElementById('a-pass'), eye = inp && inp.parentElement.querySelector('.pw-eye');
  if (!eye) return null;
  const a = inp.getBoundingClientRect(), b = eye.getBoundingClientRect();
  return { vw: innerWidth, inp: [a.left, a.right], eye: [b.left, b.right], inside: b.left >= a.left - 0.5 && b.right <= a.right + 0.5 && b.right <= innerWidth };
}, opts);

for (const w of [320, 390]) {
  await page.setViewportSize({ width: w, height: 800 });
  section('At ' + w + ' wide');
  for (const rtl of [false, true]) {
    const r = await measure({ rtl });
    ok(r && r.inside, (rtl ? 'right-to-left' : 'left-to-right') + ': the button is inside the field and the screen', r);
  }
}
await page.evaluate(() => document.documentElement.setAttribute('dir', 'ltr'));

section('The physical fallback is in the stylesheet');
const css = await page.evaluate(() => [...document.styleSheets].flatMap(s => { try { return [...s.cssRules].map(r => r.cssText); } catch (e) { return []; } }).filter(t => /^\.pw-eye\s*\{/.test(t)).join(' '));
ok(/right: 0px/.test(css) && /top: 0px/.test(css), '.pw-eye carries right and top as well as logical offsets', css.slice(0, 200));

report(app.errors);
await app.close();
done();
