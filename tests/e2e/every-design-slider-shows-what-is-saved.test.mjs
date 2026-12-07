/* EVERY DESIGN SLIDER SHOWS WHAT IS SAVED (Build 21 audit AMV21-130).

   The 14 personality and 8 psychology sliders looked their value up under
   the control's own id ("p:trust") instead of the trait ("trust"), so every
   one opened at the middle reading "undefined" - to the eye and to a screen
   reader - whatever was stored. The real editor, on a phone and a desktop:
   each slider is compared with storage on open, moved with the keyboard, and
   compared again after switching sections and reopening. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

for (const vp of [{ width: 1280, height: 860, name: 'desktop' }, { width: 390, height: 844, name: 'phone' }]) {
  const app = await bootApp({ tab: 'chat', viewport: { width: vp.width, height: vp.height }, user: { name: 'Dee', email: 'dee@example.com', ini: 'D' } });
  const { page, errors } = app;
  await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); saveStr('amv_dna_intro', '1'); });

  const open = async (sec) => {
    await page.evaluate((s) => { _DNA._sec = s; closeOvr && closeOvr(); }, sec);
    await page.evaluate(() => openDNA());
    await page.waitForSelector('#dna-content [data-sld]', { timeout: 8000 });
  };
  const read = (set) => page.evaluate((set) => {
    const pre = set === 'personality' ? 'p:' : 'y:';
    return [...document.querySelectorAll('#dna-content [data-sld^="' + pre + '"]')].map(sl => {
      const k = sl.dataset.sld.slice(2);
      return { k, stored: (load('amv_dna') || _DNA)[set][k], val: +sl.value, shown: sl.closest('.dna-slider').querySelector('.dna-slider-h span:last-child').textContent, aria: sl.getAttribute('aria-valuetext') };
    });
  }, set);
  const agree = rows => rows.every(r => r.val === r.stored && r.shown === String(r.stored) && r.aria === String(r.stored));

  section(vp.name + ': opening each set');
  await open('personality');
  const p1 = await read('personality');
  ok(p1.length === 14 && agree(p1), 'all 14 personality sliders show what is saved, on screen and to a screen reader', p1.filter(r => !(r.val === r.stored && r.shown === String(r.stored))).slice(0, 3));
  ok(p1.find(r => r.k === 'professionalism').val === 70, 'professionalism opens at its saved 70, not the middle', p1.find(r => r.k === 'professionalism'));
  await page.click('#dna-nav [data-sec="psychology"]');
  await page.waitForSelector('#dna-content [data-sld^="y:"]');
  const y1 = await read('psychology');
  ok(y1.length === 8 && agree(y1), 'all 8 psychology sliders do too', y1.filter(r => !(r.val === r.stored)).slice(0, 3));
  ok(y1.find(r => r.k === 'trust').val === 80, 'trust opens at its saved 80', y1.find(r => r.k === 'trust'));

  section(vp.name + ': moved with the keyboard, then reopened');
  await page.click('#dna-nav [data-sec="personality"]');
  await page.waitForSelector('#dna-content [data-sld="p:professionalism"]');
  await page.focus('#dna-content [data-sld="p:professionalism"]');
  for (let i = 0; i < 11; i++) await page.keyboard.press('ArrowRight');
  const moved = (await read('personality')).find(r => r.k === 'professionalism');
  ok(moved.stored === 81 && moved.val === 81 && moved.shown === '81' && moved.aria === '81', 'eleven presses: saved 81, shows 81, announces 81', moved);
  await page.click('#dna-nav [data-sec="psychology"]');
  await page.waitForSelector('#dna-content [data-sld^="y:"]');
  await page.click('#dna-nav [data-sec="personality"]');
  await page.waitForSelector('#dna-content [data-sld="p:professionalism"]');
  const back = await read('personality');
  ok(agree(back) && back.find(r => r.k === 'professionalism').val === 81, 'after switching sections it still says 81, and every other slider agrees', back.find(r => r.k === 'professionalism'));
  await open('personality');
  const re = await read('personality');
  ok(agree(re) && re.find(r => r.k === 'professionalism').shown === '81', 'and after closing and reopening', re.find(r => r.k === 'professionalism'));
  ok(!(await page.evaluate(() => /undefined/.test(document.getElementById('dna-content').textContent))), 'nowhere does it say "undefined"');

  ok(errors.length === 0, vp.name + ': no page errors', errors.slice(0, 3));
  await app.close();
}
report(); done();
