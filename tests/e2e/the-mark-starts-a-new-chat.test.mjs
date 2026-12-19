/* THE MARK STARTS A NEW CHAT (Build 26 audit A085, A086).

   The AMV.AI mark was a plain div: clicking it in four open chats left each
   chat as it was. It is New chat now, as in the chat products people know:
     - a click, Enter or Space opens an empty chat home;
     - the conversation that was open stays in Recents, untouched;
     - an empty chat already open is reused, not stacked;
     - at 320px, where only the A shows, it is the same button with the same
       name. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'M', email: 'm@x.com', ini: 'M' } });
const { page, errors } = app;
const open = () => page.evaluate(() => {
  const c = newConvObj('Trip plans'); c.msgs = [{ r: 'u', c: 'Plan a weekend in Lisbon' }, { r: 'a', c: 'Here is a plan.' }];
  S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs(); return c.id;
});
const state = (id) => page.evaluate((id) => {
  const cur = S.convs.find(c => c.id === S.cur), old = S.convs.find(c => c.id === id);
  return { tab: S.tab, empty: !!cur && !(cur.msgs || []).length, newOne: S.cur !== id, kept: !!old && old.msgs.length === 2 };
}, id);

section('A click, Enter and Space each start a new chat, and keep the old one');
for (const how of ['click', 'Enter', 'Space']) {
  const id = await open();
  if (how === 'click') await page.click('#app-brand');
  else { await page.focus('#app-brand'); await page.keyboard.press(how === 'Space' ? ' ' : 'Enter'); }
  await page.waitForTimeout(250);
  const r = await state(id);
  ok(r.tab === 'chat' && r.empty && r.newOne && r.kept, how + ': an empty chat, and “Trip plans” is still there', r);
}

section('An empty chat already open is reused');
{
  const n0 = await page.evaluate(() => S.convs.length);
  await page.click('#app-brand'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => S.convs.length) === n0, 'pressing it on an empty chat makes no second empty one');
}

section('It is a named button, and at 320px the A alone does it');
{
  const a = await page.evaluate(() => { const b = document.getElementById('app-brand'); return { tag: b.tagName, name: b.getAttribute('aria-label') }; });
  ok(a.tag === 'BUTTON' && a.name === 'New chat', 'a button called New chat', a);
  await page.setViewportSize({ width: 320, height: 568 });
  const id = await open();
  const v = await page.evaluate(() => { const w = document.querySelector('#app-brand .logo-wm'), m = document.querySelector('#app-brand .logo-mark'); return { wm: w ? getComputedStyle(w).display : '', mark: m ? m.getBoundingClientRect().width : 0 }; });
  await page.click('#app-brand .logo-mark');
  await page.waitForTimeout(250);
  const r = await state(id);
  ok(v.wm === 'none' && v.mark > 0 && r.empty && r.kept, 'only the A shows, and pressing it starts a new chat', { v, r });
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('the-mark-starts-a-new-chat') > 0) process.exitCode = 1;
done();
