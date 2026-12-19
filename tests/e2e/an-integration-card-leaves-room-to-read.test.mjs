/* AN INTEGRATION CARD LEAVES ROOM TO READ (Build 24 audit A38).

   At 1440 a topic lays its cards three across, 339px each, and a website
   row's two buttons took all but 20px: Microsoft Bookings' description was
   one letter wide, and at 1024 some were 0px. Now the description keeps at
   least 150px and the buttons move under it when they do not fit beside it;
   a word longer than the line breaks instead of running out of the card.
   Every card of every opened topic is measured, at three widths and in
   German, whose button labels are longer. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { offerOnPage } from '../lib/offer.mjs';

for (const [w, lang] of [[1440, 'en'], [1024, 'en'], [390, 'en'], [1440, 'de']]) {
  section(w + 'px, ' + lang);
  const app = await bootApp({ tab: 'chat', viewport: { width: w, height: 900 }, user: { name: 'S', email: 's@x.com', ini: 'S' } });
  const { page, errors } = app;
/* What a deployment with every connection tested offers (Build 26 audit A009). */
await offerOnPage(page, '*');
  const r = await page.evaluate(async (lang) => {
    localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove();
    if (lang !== 'en') { saveStr('amv_lang', lang); _translateUI(); for (let i = 0; i < 40 && T('Connect') === 'Connect'; i++) await new Promise(x => setTimeout(x, 100)); }
    setTab('integrations'); await new Promise(x => setTimeout(x, 2500));
    document.querySelectorAll('.int-seemore').forEach(b => b.getAttribute('aria-expanded') === 'false' && b.click());
    await new Promise(x => setTimeout(x, 1500));
    const cards = [...document.querySelectorAll('#int-catalog .int-card')].filter(c => c.offsetParent);
    const bad = [], spill = [];
    for (const c of cards) {
      const d = c.querySelector('.int-desc'), n = c.querySelector('.int-name'), a = c.querySelector('.int-act');
      if (d && (d.clientWidth < 120 || d.scrollWidth > d.clientWidth + 1)) bad.push((n && n.textContent) + ' ' + d.clientWidth + '/' + d.scrollWidth);
      if (a) { const cb = c.getBoundingClientRect(), ab = a.getBoundingClientRect(); if (ab.right > cb.right + 1 || ab.left < cb.left - 1) spill.push(n && n.textContent); }
    }
    const widths = cards.map(c => (c.querySelector('.int-desc') || {}).clientWidth || 0);
    return { n: cards.length, bad: bad.slice(0, 8), nb: bad.length, spill: spill.slice(0, 5), ns: spill.length, open: T('Connect'),
      book: widths.length ? Math.min(...widths) : -1 };
  }, lang);
  /* Build 26 audit A001: only offered connections are cards now (60 with every id offered). */
  ok(r.n >= 60, 'every topic opened (' + r.n + ' cards)', r.n);
  if (lang !== 'en') ok(r.open !== 'Connect', 'the German labels are in use', r.open);
  ok(r.nb === 0, 'no description is narrower than 120px or runs out of its card', r.bad);
  ok(r.ns === 0, 'no button sits outside its card', r.spill);
  ok(r.book >= 150, 'the narrowest description is still readable (' + r.book + 'px)', r.book);
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}
if (report('an-integration-card-leaves-room-to-read') > 0) process.exitCode = 1;
done();
