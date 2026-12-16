/* EDITING A MESSAGE SAYS WHAT IT DOES (Build 24 audit A23).

   Editing your own message opened a box titled "Input required". It now
   says Edit message, what happens to the answer under it, and that the
   earlier version is kept; Cancel changes nothing, and Save and send keeps
   the earlier message and answer as a version. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Ana', email: 'ana@x.com', ini: 'A' } });
const { page, errors } = app;
const open = () => page.evaluate(async () => {
  window._callAI = () => {};
  const c = newConvObj('Trip'); c.msgs = [{ r: 'u', c: 'Plan a trip to Lisbon' }, { r: 'a', c: 'Here is a three-day plan for Lisbon.' }];
  if (!window.__c) { S.convs.unshift(c); S.cur = c.id; window.__c = c.id; } setTab('chat'); renderChatMsgs();
  editMsg(0); await new Promise(r => setTimeout(r, 150));
  return { title: (document.querySelector('#modal-box h2, #modal-box .ob-t, #modal-box [id$="-t"]') || {}).textContent || document.getElementById('modal-box').innerText.split('\n')[1],
    box: document.getElementById('modal-box').innerText, value: (document.getElementById('modal-input') || {}).value, ok: (document.getElementById('modal-ok') || {}).textContent };
});
section('The box says what editing does');
const r = await open();
ok(/Edit message/.test(r.box) && !/Input required/.test(r.box), 'titled Edit message', r.box.slice(0, 80));
ok(/answers your edited message again/.test(r.box) && /stay as a version/.test(r.box), 'and says the answer is written again, the earlier one kept', r.box);
ok(r.value === 'Plan a trip to Lisbon' && r.ok === 'Save and send', 'with the original in the box and a button that says what it does', r);
section('Cancel changes nothing');
await page.click('#modal-cancel'); await page.waitForTimeout(100);
const after = await page.evaluate(() => getMsgs().map(m => m.c));
ok(JSON.stringify(after) === JSON.stringify(['Plan a trip to Lisbon', 'Here is a three-day plan for Lisbon.']), 'the chat is as it was', after);
section('Save and send keeps the earlier version');
await page.evaluate(async () => { editMsg(0); await new Promise(r => setTimeout(r, 150)); document.getElementById('modal-input').value = 'Plan a trip to Porto'; document.getElementById('modal-ok').click(); await new Promise(r => setTimeout(r, 150)); });
const v = await page.evaluate(() => { const m = getMsgs()[0]; return { c: m.c, alts: (m.alts || []).length, earlier: m.alts && m.alts[0] && m.alts[0].u.c, tail: m.alts && m.alts[0] && m.alts[0].tail.length }; });
ok(v.c === 'Plan a trip to Porto' && v.alts === 2 && v.earlier === 'Plan a trip to Lisbon' && v.tail === 1, 'the edit is sent, and the earlier message with its answer is a version', v);
ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
report();
await app.close();
done();
