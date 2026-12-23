/* CONNECTIONS DRAWS WHAT IS ON SCREEN FIRST (speed pass, Nov 25). The screen
   holds thirty categories and some seven hundred boxes once they are opened,
   nearly all of them far below the fold, and every visit laid all of them out.
   A box now waits until it nears the screen (content-visibility).
   Held: every box is deferred that way, the ones far below are really
   skipped, and one scrolled to is drawn - its button is there to press. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { offerOnPage } from '../lib/offer.mjs';

const app = await bootApp({ viewport: { width: 1280, height: 860 }, user: { name: 'Ana', email: 'a@x.com', ini: 'A' } });
const { page, errors } = app;
/* What a deployment with every connection tested offers (Build 26 audit A009). */
await offerOnPage(page, '*', true);
await page.waitForTimeout(400);
await page.evaluate(() => { document.querySelectorAll('.cc-banner').forEach(b => b.remove()); setTab('integrations'); });
await page.waitForFunction(() => document.querySelectorAll('#int-catalog .cnl-row').length > 100, null, { timeout: 15000 });

section('Boxes far below the fold are not laid out until needed');
const r = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('#int-catalog .cnl-row')], seen = (c) => c.checkVisibility ? c.checkVisibility({ contentVisibilityAuto: true }) : true;
  return { n: rows.length, auto: rows.every(s => getComputedStyle(s).contentVisibility === 'auto'), first: seen(rows[0].firstElementChild), last: seen(rows.at(-1).firstElementChild) };
});
ok(r.n >= 100 && r.auto, 'every box is deferred', r);
ok(r.first && !r.last, 'the first is drawn and the last is really skipped while off screen', r);

section('A box scrolled to is drawn and usable');
const s = await page.evaluate(async () => {
  const last = [...document.querySelectorAll('#int-catalog .cnl-row')].at(-1);
  last.scrollIntoView(); await new Promise(r => setTimeout(r, 300));
  const b = last.querySelector('button').getBoundingClientRect();
  return { drawn: last.firstElementChild.checkVisibility ? last.firstElementChild.checkVisibility({ contentVisibilityAuto: true }) : true, h: Math.round(last.getBoundingClientRect().height), btn: b.height > 0 };
});
ok(s.drawn && s.h > 40 && s.btn, 'it is drawn, with its button', s);

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
report();
await app.close();
done();
