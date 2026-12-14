/* HANDOFF OPENS ON THE FORM; MY HANDOFFS IS TOP RIGHT (owner, Dec 11).
   "Hand something off / What are you handing off? / The work / a
   conversation, a design, a project or some code - it goes across as itself,
   and opens in AMV for them / Whatever the next person - or the agent - picks
   up and continues ... / Hand off to", and top right "My handoffs" with Sent
   to you, Sent by you, Resolved. Held:
     · the page is the form, in exactly those words, with no list on it;
     · My handoffs is top right and counts what is new to you;
     · it shows the three groups, and offers the way back to the form;
     · a handoff just sent is shown where it now lives;
     · on a phone the header fits. */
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
  ok(r.help === 'Whatever the next person - or the agent - picks up and continues: the draft, the code, the data, the email thread, the brief. Add anything they need to know to carry on.', 'and what goes in it, word for word', r.help);
  ok(r.cards === 0, 'no list on the form page', r.cards);
}

section('My handoffs is top right, counting what is new');
{
  const r = await page.evaluate(() => { const b = document.querySelector('.ho-top [data-dact="hoMine"]'); const top = document.querySelector('.ho-top').getBoundingClientRect(); const bb = b && b.getBoundingClientRect();
    return { there: !!b, text: b && b.textContent.replace(/\s+/g, ' ').trim(), label: b && b.getAttribute('aria-label'), right: bb && Math.round(top.right - bb.right) }; });
  ok(r.there && r.right <= 2, 'the button sits at the top right', r);
  ok(r.text === 'My handoffs 2' && r.label === 'My handoffs, 2 new', 'the two not yet opened are counted, and said', r);
}

section('It shows Mine and Sent, and the way back');
{
  await page.click('[data-dact="hoMine"]');
  await page.waitForSelector('#ho-g-in', { timeout: 5000 });
  const r = await page.evaluate(() => ({ h2: document.getElementById('ho-h').textContent, focus: document.activeElement && document.activeElement.id,
    groups: [...document.querySelectorAll('.ho-sec h3')].map(h => h.childNodes[0].textContent.trim()),
    form: !!document.getElementById('ho-new'), back: (document.querySelector('.ho-top [data-dact="hoNew"]') || {}).textContent || '' }));
  ok(r.h2 === 'My handoffs' && r.focus === 'ho-h', 'the page says where it is, and focus goes there', r);
  ok(JSON.stringify(r.groups) === JSON.stringify(['Sent to you']), 'Mine opens first: what was sent to you', r.groups);
  await page.click('#ho-tab-sent');
  const g2 = await page.evaluate(() => [...document.querySelectorAll('.ho-sec h3')].map(h => h.childNodes[0].textContent.trim()));
  ok(JSON.stringify(g2) === JSON.stringify(['Waiting', 'Resolved']), 'and Sent: waiting, then resolved', g2);
  await page.click('#ho-tab-mine');
  ok(!r.form && r.back === 'Hand something off', 'the form gives way, and Hand something off is top right', r);
  await page.click('.ho-top [data-dact="hoNew"]');
  await page.waitForTimeout(400);
  ok(await page.evaluate(() => !!document.getElementById('ho-new') && document.activeElement.id === 'ho-title'), 'which brings the form back, ready to type');
}

section('A handoff just sent is shown where it lives');
{
  await page.evaluate(async () => {
    window.toast = () => {};
    document.getElementById('ho-title').value = 'Launch checklist';
    document.getElementById('ho-to').value = 'crew';
    await hoSend();
  });
  const r = await page.evaluate(() => ({ h2: document.getElementById('ho-h').textContent, sent: [...document.querySelectorAll('#ho-g-wait .ho-t')].map(t => t.textContent) }));
  ok(r.h2 === 'My handoffs' && r.sent[0] === 'Launch checklist', 'it opens My handoffs with it first under Sent by you', r);
}

section('On a phone the header fits');
{
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { S._hoView = 'new'; renderHandoffView(); });
  const r = await page.evaluate(() => { const b = document.querySelector('[data-dact="hoMine"]').getBoundingClientRect(); return { right: b.right, w: innerWidth, h: b.height, scroll: document.documentElement.scrollWidth > innerWidth }; });
  ok(r.right <= r.w && !r.scroll, 'My handoffs is on the screen, nothing scrolls sideways', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('handoff-opens-on-the-form') > 0) process.exitCode = 1;
done();
