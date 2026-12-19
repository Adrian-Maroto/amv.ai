/* SEE THE REMAINING KEEPS THE KEYBOARD IN PLACE (Build 20 audit A14/A17).

   Integrations draws nine services per topic and one "See the remaining N"
   button. Pressing it rebuilds that topic's section, so the button that had
   focus was thrown away and focus fell to the top of the document: a keyboard
   or switch user pressed Enter and was sent back to the start of the page,
   with 511 new services somewhere below. Now opening moves focus to the first
   service that was not on screen before - the next Tab walks through what
   appeared - and closing puts it back on the button. The page does not move. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { offerOnPage } from '../lib/offer.mjs';

const app = await bootApp({ tab: 'integrations', viewport: { width: 390, height: 844 }, user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;
/* What a deployment with every connection tested offers (Build 26 audit A009). */
await offerOnPage(page, '*');
/* No topic offers more than nine services yet, so paging is shown at three. */
await page.evaluate(() => { APP_ROWS_SHOWN = 3; _paintIntegrations(); });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForSelector('.ss2[data-topic] .int-more button', { timeout: 20000 });
await page.waitForTimeout(800);

const topic = await page.evaluate(() => [...document.querySelectorAll('.ss2[data-topic]')].find(s => s.querySelector('.int-more button[aria-expanded="false"]') && s.querySelectorAll('.int-list > .int-card').length >= 3).dataset.topic);
const sel = `.ss2[data-topic="${topic}"]`;
const where = () => page.evaluate(sel => {
  const s = document.querySelector(sel), a = document.activeElement;
  const cards = [...s.querySelectorAll('.int-list > .int-card')];
  return { inTopic: s.contains(a), card: cards.findIndex(c => c.contains(a)), isToggle: !!a.closest('.int-more'),
    expanded: s.querySelector('.int-more button')?.getAttribute('aria-expanded'), cards: cards.length,
    headTop: Math.round(s.querySelector('h3').getBoundingClientRect().top) };
}, sel);

section('Opening with the keyboard');
await page.focus(`${sel} .int-more button`);
await page.evaluate(sel => document.querySelector(sel).scrollIntoView({ block: 'start' }), sel);
const before = await where();
await page.keyboard.press('Enter');
await page.waitForTimeout(800);
const opened = await where();
ok(opened.expanded === 'true' && opened.cards > 3, 'the topic opened', JSON.stringify(opened));
ok(opened.inTopic && opened.card === 3, 'focus is on the first service that was not shown before', JSON.stringify(opened));
ok(Math.abs(opened.headTop - before.headTop) <= 2, 'and the page did not move', `${before.headTop} -> ${opened.headTop}`);
await page.keyboard.press('Tab');
const next = await where();
ok(next.inTopic && next.card === 4, 'the next Tab goes to the next new service, not past them all', JSON.stringify(next));

section('Closing with the keyboard');
await page.focus(`${sel} .int-more button`);
await page.keyboard.press('Enter');
await page.waitForTimeout(800);
const closed = await where();
ok(closed.expanded === 'false' && closed.cards === 3, 'the topic closed', JSON.stringify(closed));
ok(closed.isToggle && closed.inTopic, 'focus is back on its button', JSON.stringify(closed));

section('A pointer press elsewhere is not pulled anywhere');
await page.focus('#int-q');
await page.evaluate(sel => document.querySelector(sel + ' .int-more button').click(), sel);
await page.waitForTimeout(600);
ok(await page.evaluate(() => document.activeElement && document.activeElement.id === 'int-q'), 'focus stays where the person left it', '');

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
