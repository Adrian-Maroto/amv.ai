/* A PALETTE PRESET WORKS FROM THE KEYBOARD (Build 21 audit AMV21-133).

   The sixteen presets were divs: no focus, no role, and Enter did nothing,
   so a keyboard could not use the route a pointer could. In the real editor,
   on a phone and a desktop: Tab reaches every preset, each is named, the one
   in use says it is pressed, and Enter, Space and a click each apply the same
   palette. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

for (const vp of [{ width: 1280, height: 860, name: 'desktop' }, { width: 390, height: 844, name: 'phone' }]) {
  const app = await bootApp({ tab: 'chat', viewport: { width: vp.width, height: vp.height }, user: { name: 'Dee', email: 'dee@example.com', ini: 'D' } });
  const { page, errors } = app;
  await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); saveStr('amv_dna_intro', '1'); });
  const open = async () => { await page.evaluate(() => { _DNA._sec = 'colors'; try { closeOvr(); } catch (e) {} openDNA(); }); await page.waitForSelector('#dna-content [data-pal]', { timeout: 8000 }); };
  await open();

  section(vp.name + ': every preset is a named button Tab reaches');
  const info = await page.evaluate(() => [...document.querySelectorAll('#dna-content [data-pal]')].map(b => ({ tag: b.tagName, name: (b.querySelector('.dna-pal-name') || {}).textContent, pressed: b.getAttribute('aria-pressed') })));
  /* Eighteen since Dec 9: AMV's own two palettes lead the list. */
ok(info.length === 18 && info.every(x => x.tag === 'BUTTON' && x.name && (x.pressed === 'true' || x.pressed === 'false')), 'eighteen buttons, each with its name and a pressed state', info.slice(0, 3));
  /* Tab from the control just before the grid through all sixteen. */
  await page.focus('#dna-content [data-pal="0"]');
  await page.keyboard.press('Shift+Tab');
  const reached = [];
  for (let i = 0; i < 18; i++) { await page.keyboard.press('Tab'); reached.push(await page.evaluate(() => document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.pal : null)); }
  ok(reached.join(',') === Array.from({ length: 18 }, (_, i) => String(i)).join(','), 'Tab reaches all eighteen, in order', reached);

  section(vp.name + ': Enter, Space and a click apply the same palette');
  const colorsAfter = async (how, idx) => {
    await page.evaluate(() => { _DNA.colors = [{ role: 'primary', hex: '#123456' }]; _DNA.paletteName = ''; _saveDNA(); _dnaRenderSection('colors'); });
    const sel = '#dna-content [data-pal="' + idx + '"]';
    if (how === 'click') await page.click(sel);
    else { await page.focus(sel); await page.keyboard.press(how); }
    return page.evaluate((idx) => ({ colors: JSON.stringify(_DNA.colors), saved: JSON.stringify((load('amv_dna') || {}).colors), name: _DNA.paletteName,
      pressed: document.querySelector('#dna-content [data-pal="' + idx + '"]').getAttribute('aria-pressed'),
      others: [...document.querySelectorAll('#dna-content [data-pal]')].filter(b => b.dataset.pal !== String(idx) && b.getAttribute('aria-pressed') === 'true').length,
      focus: document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.pal : null }), idx);
  };
  const byEnter = await colorsAfter('Enter', 5), bySpace = await colorsAfter('Space', 5), byClick = await colorsAfter('click', 5);
  ok(byEnter.colors !== JSON.stringify([{ role: 'primary', hex: '#123456' }]), 'Enter applies it', byEnter.name);
  ok(byEnter.colors === bySpace.colors && bySpace.colors === byClick.colors && byEnter.saved === byEnter.colors, 'Space and a click apply exactly the same colours, and they are saved', [byEnter.name, bySpace.name, byClick.name]);
  ok(byEnter.pressed === 'true' && byEnter.others === 0, 'that preset now says it is pressed, and no other does', byEnter);
  ok(byEnter.focus === '5', 'and the keyboard stays on it after the section redraws', byEnter.focus);
  const edited = await page.evaluate(() => { const i = document.querySelector('#dna-content [data-cidx="0"]'); i.value = '#abcdef'; i.dispatchEvent(new Event('input', { bubbles: true })); return document.querySelectorAll('#dna-content [data-pal][aria-pressed="true"]').length; });
  ok(edited === 0, 'changing a colour by hand means no preset is in use any more', edited);

  ok(errors.length === 0, vp.name + ': no page errors', errors.slice(0, 3));
  await app.close();
}
report(); done();
