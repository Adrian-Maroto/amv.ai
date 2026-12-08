/* SIGNING IN HAS NAMED FIELDS, ON AMV'S OWN SURFACE (Build 23 audit B23-15).

   The dark sign-in dialog computed to a brown gradient - the only brown
   surface in the product - and its Email and Password labels were siblings of
   their inputs with no `for`, so clicking a label did nothing and a screen
   reader named each field by its placeholder. Now: each label focuses its
   field, the dialog is named by its heading, every dialog in dark mode sits on
   the neutral surface the rest of AMV uses, the text on it is readable, and
   closing it gives the focus back. Passkey, recovery and Show stay. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

for (const [label, vp] of [['desktop', { width: 1280, height: 860 }], ['phone', { width: 390, height: 844 }]]) {
  const app = await bootApp({ tab: 'chat', viewport: vp, hasTouch: label === 'phone', user: null });
  const { page, errors } = app;
  section(label + ': each label puts the cursor in its own field');
  for (const mode of ['signup', 'login']) {
    const r = await page.evaluate(async (mode) => {
      document.getElementById('cookie-consent-banner')?.remove();
      document.body.classList.remove('light');
      const opener = document.querySelector('#mta') || document.body; opener.focus();
      openAuth(mode); await new Promise(x => setTimeout(x, 250));
      const box = document.querySelector('#auth-bg .ob');
      const clicks = {};
      for (const l of box.querySelectorAll('label.lbl')) {
        if (l.closest('[hidden]')) { const w = l.closest('[hidden]'); w.hidden = false; }
        l.click(); clicks[l.textContent.trim()] = document.activeElement && document.activeElement.id;
      }
      const named = document.getElementById(box.getAttribute('aria-labelledby'));
      const bg = getComputedStyle(box).backgroundImage + '|' + getComputedStyle(box).backgroundColor;
      const lum = (c) => { const m = c.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]; };
      const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const back = getComputedStyle(box).backgroundColor;
      const lblC = ratio(getComputedStyle(box.querySelector('label.lbl')).color, back);
      const subC = ratio(getComputedStyle(box.querySelector('.ob-sub')).color, back);
      const tools = { eye: !!box.querySelector('.pw-field button, .pw-eye, [data-pw-eye]'), passkey: !!box.querySelector('#pk-btn, #pk-signup'), forgot: !!box.querySelector('#auth-forgot') };
      box.querySelector('#auth-x').click(); await new Promise(x => setTimeout(x, 100));
      return { clicks, role: box.getAttribute('role'), name: named && named.textContent, bg, lblC, subC, tools, closeName: box.querySelector('#auth-x').getAttribute('aria-label'), back: document.activeElement === opener };
    }, mode);
    const want = mode === 'signup' ? { 'Full Name': 'a-name', Email: 'a-email', Password: 'a-pass' } : { Email: 'a-email', Password: 'a-pass' };
    ok(JSON.stringify(r.clicks) === JSON.stringify(want), mode + ': clicking each label focuses its field', r.clicks);
    ok(r.role === 'dialog' && /Welcome back|Create your account/.test(r.name || '') && r.closeName === 'Close', mode + ': a dialog named by its heading, with a named close button', r);
    ok(r.bg === 'none|rgb(24, 25, 28)', mode + ': in dark mode it sits on AMV’s neutral surface, not a brown gradient', r.bg);
    ok(r.lblC >= 4.5 && r.subC >= 4.5, mode + ': labels and the line under the heading are readable (contrast at least 4.5:1)', { lbl: r.lblC.toFixed(2), sub: r.subC.toFixed(2) });
    ok(r.tools.eye && (mode === 'signup' || (r.tools.passkey && r.tools.forgot)) , mode + ': Show password, passkey and recovery are still there', r.tools);
    ok(r.back, mode + ': closing it gives the focus back where it was', r.back);
  }
  const light = await page.evaluate(async () => {
    document.body.classList.add('light'); openAuth('login'); await new Promise(x => setTimeout(x, 200));
    const box = document.querySelector('#auth-bg .ob'); const s = getComputedStyle(box).backgroundImage + '|' + getComputedStyle(box).backgroundColor; closeOvr(); document.body.classList.remove('light'); return s;
  });
  ok(light === 'none|rgb(255, 255, 255)', label + ': light mode is unchanged (white)', light);
  ok(errors.length === 0, label + ': no page errors', errors.slice(0, 3));
  await app.close();
}
if (report('signing-in-has-named-fields-on-amvs-own-surface') > 0) process.exitCode = 1;
done();
