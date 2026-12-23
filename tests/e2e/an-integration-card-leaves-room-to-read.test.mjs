/* A CONNECTION'S BOX LEAVES ROOM TO READ (Build 24 audit A38; the page of Dec 22).

   A box is a mark, a name, one line and Connect. The button once took all but
   20 pixels of it, and a description stood one letter wide. The words keep at
   least a hundred pixels, nothing runs out of its box, and no box is taller
   than the four lines it may hold. Every box of every opened category is
   measured, at three widths and in German, whose words are longer. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { offerOnPage } from '../lib/offer.mjs';

for (const [w, lang] of [[1440, 'en'], [1024, 'en'], [390, 'en'], [1440, 'de']]) {
  section(w + 'px, ' + lang);
  const app = await bootApp({ tab: 'chat', viewport: { width: w, height: 900 }, user: { name: 'S', email: 's@x.com', ini: 'S' } });
  const { page, errors } = app;
/* What a deployment with every connection tested offers (Build 26 audit A009). */
await offerOnPage(page, '*', true);
  const r = await page.evaluate(async (lang) => {
    localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove();
    if (lang !== 'en') { saveStr('amv_lang', lang); _translateUI(); for (let i = 0; i < 40 && T('Connect') === 'Connect'; i++) await new Promise(x => setTimeout(x, 100)); }
    setTab('integrations'); for (let i = 0; i < 60 && !document.querySelector('.cnl-row'); i++) await new Promise(x => setTimeout(x, 50));
    _clTopics().forEach(t => _clOpen.set(t.id, 9999)); _paintIntegrations(); await new Promise(x => setTimeout(x, 300));
    const cards = [...document.querySelectorAll('#int-catalog .cnl-row')]; cards.forEach(c => { c.style.contentVisibility = 'visible'; }); await new Promise(x => setTimeout(x, 200));
    /* Four lines and the box's own edges, at whatever size the text is. */
    const lh = (s) => parseFloat(getComputedStyle(cards[0].querySelector(s)).lineHeight), most = 2 * lh('.cnl-name') + 2 * lh('.cnl-sub') + 28 + 1;
    const bad = [], spill = [], tall = []; let least = 1e9;
    for (const c of cards) {
      const t = c.querySelector('.cnl-txt'), n = c.querySelector('.cnl-name'), a = c.querySelector('.cnl-go,.cnl-on'), cb = c.getBoundingClientRect(), ab = a.getBoundingClientRect(), tb = t.getBoundingClientRect();
      least = Math.min(least, tb.width); if (n.scrollHeight > n.clientHeight + 3 || n.scrollWidth > n.clientWidth + 1) bad.push(n.textContent);
      if (ab.right > cb.right + 1 || ab.left < tb.right - 1 || tb.bottom > cb.bottom + 1) spill.push(n.textContent); if (__over(cb.height, most)) tall.push(n.textContent + ' ' + Math.round(cb.height));
    }
    return { n: cards.length, bad: bad.slice(0, 8), nb: bad.length, spill: spill.slice(0, 5), ns: spill.length, tall: tall.slice(0, 5), open: T('Connect'), least: Math.round(least), most, wide: document.documentElement.scrollWidth - innerWidth };
  }, lang);
  ok(r.n >= 600, 'every category opened (' + r.n + ' boxes)', r.n);
  if (lang !== 'en') ok(r.open !== 'Connect', 'the German labels are in use', r.open);
  ok(r.nb === 0, 'every name is read whole', r.bad);
  ok(r.ns === 0 && r.wide <= 0, 'nothing runs out of its box or past the edge', [r.spill, r.wide]);
  ok(r.least >= 100 && r.most > 90 && r.most < 120 && !r.tall.length, 'the narrowest words still have room (' + r.least + 'px), and no box is a column', r);
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}
if (report('an-integration-card-leaves-room-to-read') > 0) process.exitCode = 1;
done();
