/* UNSENT WORK WAITS FOR YOU (Build 24 audit A42, A45, A46).

   A42 - an instruction typed into Crew was gone after a visit to Chat.
   A45 - a handoff's title, notes and recipient were gone the same way.
   A46 - Send with nothing filled in said so in a passing toast, with focus
         left on the heading.
   Both are kept per account, put back once, and cleared when sent; another
   account never sees them. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Ana', email: 'ana@x.com', ini: 'A' } });
const { page, errors } = app;
await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());
const go = (tab) => page.evaluate(async (tab) => { setTab(tab); await new Promise(r => setTimeout(r, 400)); }, tab);

section('A42: Crew keeps what was typed');
{
  await go('crew'); await page.waitForSelector('#mc-cmd-input', { timeout: 15000 });
  await page.fill('#mc-cmd-input', 'Write a draft, wait for review');
  await go('chat'); await go('crew'); await page.waitForSelector('#mc-cmd-input');
  ok(await page.inputValue('#mc-cmd-input') === 'Write a draft, wait for review', 'after Chat and back, it is still there', await page.inputValue('#mc-cmd-input'));
  await page.fill('#mc-cmd-input', 'Write a draft, wait for review - edited');
  await go('handoff'); await go('crew'); await page.waitForSelector('#mc-cmd-input');
  ok(await page.inputValue('#mc-cmd-input') === 'Write a draft, wait for review - edited', 'and an edit is kept too');
  const other = await page.evaluate(async () => { const me = S.user; S.user = { name: 'Bo', email: 'bo@x.com', ini: 'B' }; setTab('chat'); setTab('crew'); await new Promise(r => setTimeout(r, 400)); const v = (document.getElementById('mc-cmd-input') || {}).value; S.user = me; return v; });
  ok(other === '', 'another account on this device sees an empty box', other);
}

section('A45: a handoff keeps its title, notes and recipient');
{
  await go('handoff'); await page.waitForSelector('#ho-title');
  await page.fill('#ho-title', 'Finish the Q3 intro'); await page.fill('#ho-ctx', 'Two paragraphs left'); await page.fill('#ho-to', 'sam@x.com');
  await go('chat'); await go('build'); await go('handoff'); await page.waitForSelector('#ho-title');
  const v = await page.evaluate(() => ['ho-title', 'ho-ctx', 'ho-to'].map(id => document.getElementById(id).value));
  ok(JSON.stringify(v) === JSON.stringify(['Finish the Q3 intro', 'Two paragraphs left', 'sam@x.com']), 'all three are back, exactly', v);
}

section('A46: what is missing is said beside it, and focus goes there');
{
  await page.fill('#ho-title', ''); await page.fill('#ho-to', '');
  await page.click('button[data-dact="hoSend"]');
  const r = await page.evaluate(() => ({ focus: document.activeElement && document.activeElement.id, invalid: document.getElementById('ho-title').getAttribute('aria-invalid'), msg: (document.getElementById('ho-title-err') || {}).textContent, desc: document.getElementById('ho-title').getAttribute('aria-describedby') }));
  ok(r.focus === 'ho-title' && r.invalid === 'true' && /Add a title/.test(r.msg || '') && r.desc === 'ho-title-err', 'the title field: focused, marked, and its message under it', r);
  await page.keyboard.type('Finish the Q3 intro');
  ok(await page.evaluate(() => !document.getElementById('ho-title-err') && !document.getElementById('ho-title').hasAttribute('aria-invalid')), 'typing clears it');
  await page.click('button[data-dact="hoSend"]');
  const r2 = await page.evaluate(() => ({ focus: document.activeElement && document.activeElement.id, msg: (document.getElementById('ho-to-err') || {}).textContent }));
  ok(r2.focus === 'ho-to' && /handing off to/.test(r2.msg || ''), 'then the recipient, the same way', r2);
}

section('Sent: the draft is gone');
{
  /* Not taken: everything stays in the form. Taken: it is gone from it. */
  await page.evaluate(() => { window._mcScheduleServer = async () => ({ ok: false, code: 'needs_service' }); });
  await page.fill('#ho-to', 'crew'); await page.click('button[data-dact="hoSend"]'); await page.waitForTimeout(300);
  const kept = await page.evaluate(() => ({ v: ['ho-title', 'ho-to'].map(id => (document.getElementById(id) || {}).value), sent: (typeof _hoOut === 'function' ? _hoOut() : []).length }));
  ok(kept.v.join() === 'Finish the Q3 intro,crew' && kept.sent === 0, 'handed to Crew and not taken: still in the form, and nothing says Sent', kept);
  await page.evaluate(() => { window._mcScheduleServer = async () => ({ ok: true, id: 'j1' }); });
  await page.click('button[data-dact="hoSend"]'); await page.waitForTimeout(300);
  await go('chat'); await go('handoff'); await page.waitForSelector('#ho-title');
  const v = await page.evaluate(() => ['ho-title', 'ho-to'].map(id => document.getElementById(id).value));
  ok(v.join('') === '', 'a sent handoff does not come back as a draft', v);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
report();
await app.close();
done();
