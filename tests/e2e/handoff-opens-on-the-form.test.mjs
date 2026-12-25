/* HANDOFF OPENS ON THE FORM, AND YOUR HANDOFFS ARE A PRESS AWAY.
   Owner, Dec 11: "Hand something off / What are you handing off? / The work
   / a conversation, a design, a project or some code - it goes across as
   itself, and opens in AMV for them / ... / Hand off to". Dec 15 put the
   list under the form; the Build 26 audit (A089, A090) measured that list
   below the bottom of every screen, so it is its own screen again, opened by
   See my handoffs beside the heading. Held:
     · the form, in exactly those words, is the page;
     · See my handoffs is beside the heading and counts what waits for you;
     · a handoff just sent is shown where it now lives - Sent, on top;
     · on a phone it fits. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Kim', email: 'kim@example.com', ini: 'K' } });
const { page, errors } = app;
const now = Date.now();
await page.evaluate((now) => {
  document.getElementById('cookie-consent-banner')?.remove();
  store('amv_handoffs_in', [
    { id: 'i1', title: 'Fix the pricing page', context: 'Row 12', from: 'sam@x.com', when: 'today', status: 'waiting', at: now - 36e5 },
    { id: 'i2', title: 'Review the logo', context: 'v3', from: 'ana@x.com', when: 'today', status: 'waiting', at: now - 72e5 },
    { id: 'i3', title: 'Old one', context: 'x', from: 'lee@x.com', when: 'last week', status: 'seen', openedAt: now - 5 * 864e5, at: now - 7 * 864e5 }]);
  store('amv_handoffs_out', [{ id: 'o1', title: 'Q3 intro', context: 'Finish it', to: 'jo@x.com', when: 'yesterday', status: 'waiting', at: now - 864e5 }]);
  S._hoView = 'new'; setTab('handoff');
}, now);
await page.waitForSelector('#ho-new', { timeout: 5000 });

section('The page is the form, in the owner’s words');
{
  const r = await page.evaluate(() => ({
    h3: document.querySelector('#ho-new h3').textContent.trim(),
    labels: [...document.querySelectorAll('#ho-new label.lbl')].map(l => l.textContent.trim()),
    pull: document.querySelector('.ho-pull span').textContent.trim(),
    help: document.getElementById('ho-ctx-help').textContent.replace(/\s+/g, ' ').trim(),
    cards: document.querySelectorAll('.ho-card').length }));
  ok(r.h3 === 'Hand something off', 'it is headed Hand something off', r.h3);
  ok(JSON.stringify(r.labels) === JSON.stringify(['What are you handing off?', 'The work', 'Hand off to']), 'its three fields, in order', r.labels);
  ok(r.pull === 'a conversation, a design, a project or some code - it goes across as itself, and opens in AMV for them', 'what can be pulled in, word for word', r.pull);
  ok(r.help === 'Anything they need to carry on.', 'and what goes in it, in one short line (Dec 15: the long paragraph made the page hard to read)', r.help);
  ok(r.cards === 0, 'and nothing else - the list is its own screen', r.cards);
}

section('See my handoffs, beside the heading');
{
  const r = await page.evaluate(() => { const b = document.querySelector('.ho-see'), h = document.getElementById('ho-h').getBoundingClientRect(), q = b.getBoundingClientRect();
    return { text: b.textContent.replace(/\s+/g, ' ').trim(), beside: q.left > h.right && Math.abs(q.top - h.top) < 40, second: !!document.querySelector('[data-dact="hoMine"], .ho-back') }; });
  ok(r.text === 'See my handoffs 3', 'it counts the three sent to you and not done', r.text);
  ok(r.beside && !r.second, 'beside the heading, and no back arrow', r);
}

section('A handoff just sent is shown where it lives');
{
  await page.evaluate(async () => {
    window.toast = () => {};
    window._mcScheduleServer = async () => ({ ok: true, id: 'j1' });   // Crew takes it (crew-really-gets-what-it-is-handed drives the server)
    document.getElementById('ho-title').value = 'Launch checklist';
    document.getElementById('ho-to').value = 'crew';
    await hoSend();
  });
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ tab: S.tab, sel: document.getElementById('ho-tab-sent').getAttribute('aria-selected'), sent: [...document.querySelectorAll('#ho-panel .ho-t')].map(t => t.textContent),
    top: Math.round(document.getElementById('ho-panel').getBoundingClientRect().top), vh: innerHeight }));
  ok(r.tab === 'handoffs' && r.sel === 'true' && r.sent[0] === 'Launch checklist', 'it is first under Sent, on My handoffs', r);
  ok(r.top >= 0 && r.top < r.vh - 120, 'with where it lives on screen', r);
}

section('On a phone it fits');
{
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => setTab('handoff'));
  await page.waitForSelector('#ho-new');
  const r = await page.evaluate(() => { const b = document.querySelector('.ho-see').getBoundingClientRect(); return { right: Math.round(b.right), bottom: Math.round(b.bottom), vh: innerHeight, w: innerWidth, scroll: document.documentElement.scrollWidth > innerWidth }; });
  ok(r.right <= r.w && r.bottom <= r.vh && !r.scroll, 'See my handoffs is on the screen, nothing scrolls sideways', r);
  if (process.env.AMV_SHOTS) await page.screenshot({ path: process.env.AMV_SHOTS + '/ho-form-390.png' });
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('handoff-opens-on-the-form') > 0) process.exitCode = 1;
done();
