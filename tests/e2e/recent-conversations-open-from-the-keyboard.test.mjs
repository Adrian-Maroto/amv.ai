/* RECENT CONVERSATIONS OPEN FROM THE KEYBOARD (Build 21 audit AMV21-59).

   The dashboard's recent conversations were divs with a click handler: no
   tab stop, no role, no keyboard. Tab to the second one, open it with Enter,
   check it is that conversation, come back - at a desktop and a phone width. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

for (const [w, h] of [[1280, 800], [390, 844]]) {
  section(w + ' x ' + h);
  const app = await bootApp({ tab: 'chat' });
  const { page, errors } = app;
  await page.setViewportSize({ width: w, height: h });
  await page.evaluate(() => {
    const now = Date.now();
    S.convs.unshift({ id: 'rc-2', title: 'Second chat', msgs: [{ role: 'user', content: 'b' }], created: now - 1000 });
    S.convs.unshift({ id: 'rc-1', title: 'First chat', msgs: [{ role: 'user', content: 'a' }], created: now });
    setTab('dashboard');
  });
  await page.waitForTimeout(300);
  const info = await page.evaluate(() => [...document.querySelectorAll('[data-lcid]')].map(b => ({ tag: b.tagName, id: b.dataset.lcid })));
  ok(info.length >= 2 && info.every(x => x.tag === 'BUTTON'), 'each recent conversation is a button', info);
  await page.focus('.ait[data-lcid="rc-1"]')   /* the row; Continue above it carries the newest one too */;
  await page.keyboard.press('Tab');
  const focused = await page.evaluate(() => document.activeElement && document.activeElement.dataset.lcid);
  ok(focused === 'rc-2', 'Tab moves from the first to the second', focused);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  const opened = await page.evaluate(() => ({ cur: S.cur, tab: S.tab }));
  ok(opened.cur === 'rc-2' && opened.tab === 'chat', 'Enter opens exactly that conversation', opened);
  await page.evaluate(() => setTab('dashboard'));
  await page.waitForTimeout(300);
  const back = await page.evaluate(() => document.activeElement && document.activeElement.dataset.lcid);
  ok(back === 'rc-2', 'coming back to the dashboard puts focus on the row that was opened', back);
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}
if (report('recent-conversations-open-from-the-keyboard') > 0) process.exitCode = 1;
done();
