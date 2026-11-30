/* CREW SHOWS A WHOLE JOB BEFORE YOU SCROLL, ON A PHONE (Build 20 audit A16).

   At 390x844 the first job card started at 644px and ended at 826 - under the
   bottom bar, which starts at 793. So the screen whose purpose is "here are
   jobs AMV can run for you" showed a phone none of them complete until it was
   scrolled. The card descriptions now hold to two lines on a phone and the
   gaps above the list are one step of the spacing scale; every control keeps
   its own row and its 44px. This measures the result rather than the rule. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

for (const [w, h] of [[390, 844], [412, 915]]) {
  const app = await bootApp({ tab: 'crew', viewport: { width: w, height: h }, user: { name: 'S', email: 's@x.com', ini: 'S' } });
  const { page, errors } = app;
  await page.setViewportSize({ width: w, height: h });
  await page.waitForSelector('#app .cj .cj-card', { timeout: 15000 });
  await page.waitForTimeout(600);
  section(`At ${w}x${h}`);
  const m = await page.evaluate(() => {
    const card = document.querySelector('#app .cj .cj-card').getBoundingClientRect();
    const bar = [...document.querySelectorAll('.bn-item')].map(e => e.getBoundingClientRect()).filter(b => b.height > 0)[0];
    const box = document.querySelector('#app .cj textarea, #app .cj input.cj-input');
    const run = document.querySelector('#app .cj .cj-run, #app .cj .mc-cmd-go');
    const country = document.getElementById('cw-where');
    return { cardTop: card.top, cardBottom: card.bottom, barTop: bar ? bar.top : innerHeight,
      box: box ? box.getBoundingClientRect().bottom : -1, run: run ? run.getBoundingClientRect().height : 0,
      country: country ? country.getBoundingClientRect().height : 0 };
  });
  ok(m.box > 0 && m.box < m.barTop, 'the box to type a job in is on screen', JSON.stringify(m));
  ok(m.cardBottom <= m.barTop, 'the first job is whole above the bottom bar', `${Math.round(m.cardBottom)} vs ${Math.round(m.barTop)}`);
  ok(m.run >= 44 - 0.5 && m.country >= 44 - 0.5, 'and the controls kept their 44px', JSON.stringify(m));
  ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
  await app.close();
}
report(); done();
