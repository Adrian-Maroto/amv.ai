/* A PRACTICE FORM KEEPS ITS ANSWERS UNTIL THEY ARE SENT (Build 21 audit
   AMV21-109, AMV21-110, AMV21-125).

   109 - a student chose 47; an ordinary redraw cleared it before Submit;
   110 - asking an unrelated question marked the unsent form Answered and
         locked it;
   125 - with the allowance spent, Submit said "Sent" though no turn was
         made, and the form's answer replaced a different draft in the box.

   Real chat, real renderer, real Submit button; the model call is recorded. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ user: { name: 'Kim', email: 'kim@example.com', ini: 'K' }, tab: 'chat' });
const { page, errors } = app;
await app.connect();
await page.evaluate(() => {
  window.__sent = [];
  window._callAI = async (msgs) => { window.__sent.push(msgs[msgs.length - 1]); (_TURNS.clear(), S.busy = false); };
  try { AMVUsage.status = () => ({ remaining: 9999, resetsAt: Date.now() + 3600e3 }); } catch (e) {}
  try { AEGIS.check = () => ({ ok: true }); } catch (e) {}
});

const QUIZ = { title: 'Question 3', fields: [
  { id: 'q3', label: 'What is 6 x 8 - 1', type: 'select', options: ['45', '46', '47', '48'], required: true },
  { id: 'why', label: 'Show your working', type: 'longtext' } ] };
const open = () => page.evaluate((src) => {
  const c = newConvObj('Practice'); c.id = 'cPractice';
  c.msgs.push({ r: 'u', c: 'Give me a practice question' }, { r: 'a', c: 'Here it is.\n\n' + src });
  S.convs = S.convs.filter(x => x.id !== 'cPractice'); S.convs.unshift(c); S.cur = c.id;
  renderChatMsgs();
  return !!document.querySelector('#cm form.gui-form');
}, '```form\n' + JSON.stringify(QUIZ) + '\n```');
const form = () => page.evaluate(() => {
  const f = document.querySelector('#cm form.gui-form');
  if (!f) return null;
  return { q3: f.querySelector('[name=q3]').value, why: f.querySelector('[name=why]').value, sent: f.getAttribute('data-sent'), button: f.querySelector('.gui-form-send').textContent,
    disabled: f.querySelector('[name=q3]').disabled || f.hasAttribute('inert'), err: f.querySelector('.gui-form-err').textContent, fid: f.getAttribute('data-fid') };
});

section('AMV21-109: a chosen answer and a typed one survive a redraw, a resize and a reload');
{
  ok(await open(), 'the practice form is drawn');
  await page.selectOption('#cm form.gui-form [name=q3]', '47');
  await page.fill('#cm form.gui-form [name=why]', 'six eights are 48, minus one');
  await page.evaluate(() => renderChatMsgs());
  let f = await form();
  ok(f.q3 === '47' && /minus one/.test(f.why), 'after a redraw both answers are still there', f);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => renderChatMsgs());
  f = await form();
  ok(f.q3 === '47' && /minus one/.test(f.why), 'and on a phone-sized screen', f);
  await page.setViewportSize({ width: 1280, height: 800 });
  /* A reload: the chat as saved, drawn by a fresh render. */
  await page.evaluate(() => { const c = S.convs.find(x => x.id === 'cPractice'); const copy = JSON.parse(JSON.stringify(c)); S.convs = S.convs.map(x => x.id === 'cPractice' ? copy : x); _FORM_SPECS.clear(); renderChatMsgs(); });
  f = await form();
  ok(f.q3 === '47' && /minus one/.test(f.why) && f.sent !== '1', 'and after a reload, still open and still editable', f);
  await page.selectOption('#cm form.gui-form [name=q3]', '46');
  await page.selectOption('#cm form.gui-form [name=q3]', '47');
  ok((await form()).q3 === '47', 'the answer can still be changed');
}

section('AMV21-110: asking for a hint leaves the form open');
{
  await page.evaluate(async () => { try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {} document.getElementById('mta').value = 'Can you give me a hint? What does product mean?'; await sendMsg(); });
  await page.evaluate(() => { const c = getCurConv(); c.msgs.push({ r: 'a', c: 'A product is what you get when you multiply.' }); renderChatMsgs(); });
  const f = await form();
  ok(f.sent !== '1' && !f.disabled && f.button !== 'Answered', 'not Answered, not locked', f);
  ok(f.q3 === '47', 'and the chosen answer is still there', f.q3);
}

section('AMV21-125: with the allowance spent, Submit does not say Sent and does not touch the other draft');
{
  await page.evaluate(() => { document.getElementById('mta').value = 'my unfinished essay paragraph'; });
  const before = await page.evaluate(() => window.__sent.length);
  await page.evaluate(() => { window.__realLocked = quotaLocked; window.quotaLocked = () => true; window._renderQuotaNotice = () => {}; });
  await page.click('#cm form.gui-form .gui-form-send');
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ box: document.getElementById('mta').value, n: window.__sent.length }));
  const f = await form();
  ok(r.n === before, 'no turn was made', r.n - before);
  ok(f.sent !== '1' && f.button !== 'Sent' && !f.disabled, 'the form does not say Sent and can still be edited', f);
  ok(/Not sent/.test(f.err), 'it says it was not sent', f.err);
  ok(r.box === 'my unfinished essay paragraph', 'and the other draft in the box is untouched', r.box);
  ok(f.q3 === '47', 'the form\'s own answer is kept', f.q3);

  /* The allowance comes back: one submission, recorded, and Answered for good. */
  await page.evaluate(() => { window.quotaLocked = window.__realLocked; try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {} });
  await page.click('#cm form.gui-form .gui-form-send');
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => ({ sent: window.__sent.slice(-1)[0], n: window.__sent.length, box: document.getElementById('mta').value,
    rec: JSON.stringify((S.convs.find(c => c.id === 'cPractice').msgs[1] || {})._forms || {}) }));
  ok(after.n === before + 1 && /What is 6 x 8 - 1: 47/.test(String(after.sent && after.sent.c)), 'accepted once, with the answer', after.sent && after.sent.c);
  ok(after.box === 'my unfinished essay paragraph', 'the other draft is still in the box', after.box);
  ok(/"sent":\d+/.test(after.rec), 'the submission is recorded on the answer the form belongs to', after.rec);
  await page.evaluate(() => renderChatMsgs());
  const g = await form();
  ok(g.sent === '1' && g.disabled && g.button === 'Answered', 'and after a redraw it is Answered and locked', g);
  ok(g.q3 === '47' && /minus one/.test(g.why), 'showing what was sent', g);
  /* Clicking again sends nothing. */
  await page.evaluate(() => { const f = document.querySelector('#cm form.gui-form'); f.removeAttribute('inert'); _formSubmit(f); });
  await page.waitForTimeout(150);
  ok(await page.evaluate(() => window.__sent.length) === before + 1, 'and cannot be submitted twice');
}

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
