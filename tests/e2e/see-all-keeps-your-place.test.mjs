/* SEE ALL KEEPS YOUR PLACE (Nov 23; the page of its own, Dec 24).

   The owner: pressing See the remaining (Developer tools, in Connections)
   "sends me all the way" - you had to scroll back to find what you opened.
   Connections opens a category on a page of its own now, and Back is back at
   the very button that was pressed. Crew's Show more leaves the card you were
   looking at where it was. Measured with the real lists, desktop and phone. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { offerOnPage } from '../lib/offer.mjs';

for (const [w, h, label] of [[1280, 900, 'desktop'], [390, 844, 'phone']]) {
  const app = await bootApp({ tab: 'chat', viewport: { width: w, height: h }, user: { name: 'A', email: 'a@x.com', ini: 'A' } });
  const { page, errors } = app;
  await offerOnPage(page, '*', true);
  section('Connections, ' + label);
  await page.evaluate(() => { saveStr('amv_cw_country', 'US'); setTab('integrations'); });
  await page.waitForFunction(() => document.querySelector('[data-topic="files"] [data-dact="connMore"]'), null, { timeout: 20000 });
  await page.waitForTimeout(500);
  for (const topic of ['files', 'dev', 'work']) {
    const r = await page.evaluate(async (topic) => {
      const btn = () => document.querySelector('#int-catalog [data-topic="' + topic + '"] [data-dact="connMore"]'), wait = (t) => new Promise(r => setTimeout(r, t));
      const b = btn(); if (!b) return { none: true };
      b.scrollIntoView({ block: 'center' }); await wait(300);
      const before = b.getBoundingClientRect().top, n0 = document.querySelectorAll('#int-catalog [data-topic="' + topic + '"] .cnl-row').length;
      b.click(); await wait(400);
      const there = document.querySelector('.vi-conn').dataset.page, n1 = document.querySelectorAll('#int-catalog .cnl-row').length;
      document.querySelector('.cnp-back').click(); await wait(500);
      return { there, n0, n1, before: Math.round(before), after: btn() ? Math.round(btn().getBoundingClientRect().top) : null };
    }, topic);
    ok(!r.none && r.there === topic && r.n1 > r.n0, `${topic}: See more opens the category on a page of its own, with more of it`, r);
    ok(!r.none && r.after !== null && Math.abs(r.after - r.before) <= 3, `${topic}: and Back is back at the button that was pressed`, r);
  }
  section('Crew, ' + label);
  await page.evaluate(() => setTab('crew'));
  await page.waitForSelector('#cj-grid .cj-more', { timeout: 20000 });
  const c = await page.evaluate(async () => {
    const b = document.querySelector('#cj-grid .cj-more');
    b.scrollIntoView({ block: 'center' }); await new Promise(r => setTimeout(r, 300));
    const cards = [...document.querySelectorAll('#cj-grid .cj-card')], last = cards[cards.length - 1];
    const id = last.querySelector('[data-darg]').dataset.darg, t0 = last.getBoundingClientRect().top;
    b.click(); await new Promise(r => setTimeout(r, 700));
    const same = document.querySelector('#cj-grid [data-darg="' + id + '"]');
    return { n0: cards.length, n1: document.querySelectorAll('#cj-grid .cj-card').length, before: Math.round(t0), after: same ? Math.round(same.closest('.cj-card').getBoundingClientRect().top) : null };
  });
  ok(c.n1 > c.n0, 'Show more shows more jobs', c);
  ok(c.after !== null && Math.abs(c.after - c.before) <= 2, 'and the card you were looking at has not moved', c);
  const anchors = await page.evaluate(() => ['.cj-more'].map(s => { const e = document.querySelector(s); return e ? getComputedStyle(e).overflowAnchor : 'none'; }));
  ok(anchors.every(a => a === 'none'), 'a more button is never what the browser keeps in place', anchors);
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}
report(); done();
