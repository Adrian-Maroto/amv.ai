/* HANDOFF IS ONE PAGE: THE FORM ON TOP, YOUR HANDOFFS UNDER IT.
   Owner, Dec 11: "Hand something off / What are you handing off? / The work
   / a conversation, a design, a project or some code - it goes across as
   itself, and opens in AMV for them / ... / Hand off to". Owner, Dec 15
   (suggestion 50): "Hand something off" and "My handoffs" were two pages for
   one job - one page, the form at the top and your handoffs listed under it,
   the way an inbox with a compose box reads. Held:
     · the form, in exactly those words, is the top of the page;
     · under it, My handoffs: Mine (counting what is new to you) and Sent,
       each not resolved first, then resolved;
     · nothing to go back to - no second page, no back arrow;
     · a handoff just sent is shown where it now lives, under the form;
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
  ok(r.cards > 0, 'and your handoffs are on the same page, under it', r.cards);
}

section('Under the form: My handoffs, Mine and Sent');
{
  const r = await page.evaluate(() => { const f = document.getElementById('ho-new').getBoundingClientRect(), l = document.getElementById('ho-list').getBoundingClientRect();
    return { below: l.top >= f.bottom, h: document.getElementById('ho-list-h').textContent.trim(), mine: document.getElementById('ho-tab-mine').textContent.replace(/\s+/g, ' ').trim(),
      groups: [...document.querySelectorAll('#ho-panel .ho-sec h3')].map(h => h.childNodes[0].textContent.trim()),
      second: !!document.querySelector('[data-dact="hoMine"], .ho-back') }; });
  ok(r.below && r.h === 'My handoffs', 'My handoffs is under the form', r);
  ok(r.mine === 'Mine 3', 'Mine counts the three sent to you and not resolved', r.mine);
  ok(JSON.stringify(r.groups) === JSON.stringify(['Not resolved', 'Resolved']), 'Mine: not resolved, then resolved', r.groups);
  ok(!r.second, 'no second page to open, and no back arrow', r);
  await page.click('#ho-tab-sent');
  const g2 = await page.evaluate(() => ({ groups: [...document.querySelectorAll('#ho-panel .ho-sec h3')].map(h => h.childNodes[0].textContent.trim()), form: !!document.getElementById('ho-new'), focus: document.activeElement && document.activeElement.id }));
  ok(JSON.stringify(g2.groups) === JSON.stringify(['Not resolved', 'Resolved']) && g2.form, 'Sent: not resolved, then resolved - and the form stays', g2);
  ok(g2.focus === 'ho-tab-sent', 'focus stays on the tab pressed', g2.focus);
  await page.click('#ho-tab-mine');
}

section('A handoff just sent is shown where it lives');
{
  await page.evaluate(async () => {
    window.toast = () => {};
    document.getElementById('ho-title').value = 'Launch checklist';
    document.getElementById('ho-to').value = 'crew';
    await hoSend();
  });
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ sel: document.getElementById('ho-tab-sent').getAttribute('aria-selected'), sent: [...document.querySelectorAll('#ho-g-wait .ho-t')].map(t => t.textContent),
    top: Math.round(document.getElementById('ho-list').getBoundingClientRect().top), vh: innerHeight, form: !!document.getElementById('ho-new') }));
  ok(r.sel === 'true' && r.sent[0] === 'Launch checklist', 'it is first under Sent, not resolved', r);
  ok(r.form && r.top >= 0 && r.top < r.vh - 120, 'on the same page, with where it lives on screen', r);
}

section('On a phone it fits');
{
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { S._hoView = 'new'; renderHandoffView(); });
  const r = await page.evaluate(() => { const t = [...document.querySelectorAll('.ho-tab')].map(b => b.getBoundingClientRect()); return { right: Math.max(...t.map(b => b.right)), w: innerWidth, h: Math.min(...t.map(b => b.height)), scroll: document.documentElement.scrollWidth > innerWidth }; });
  ok(r.right <= r.w && !r.scroll, 'the tabs are on the screen, nothing scrolls sideways', r);
  await page.screenshot({ path: '/tmp/claude-0/s/637679912587/scratchpad/ho-one-390.png', fullPage: true });
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('handoff-opens-on-the-form') > 0) process.exitCode = 1;
done();
