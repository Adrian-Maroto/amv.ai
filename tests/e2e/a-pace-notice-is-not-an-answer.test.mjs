/* A PACE NOTICE IS NOT AN ANSWER (Build 21 audit AMV21-119).

   The device's own pace check wrote "**Hold on.** Slow down..." into the chat
   as an assistant reply after the box had been cleared - so the message was
   gone, the reprimand could be rated, and the model read it as its own words
   next turn. It is now a status: nothing enters the chat, the typed text stays
   in the box, the notice says when to try again, a message AMV sends on the
   person's behalf (a form, a queue) goes when the wait is over, and an old
   saved reprimand is kept out of what the model reads and what can be rated.

   Since Dec 24 a typed message sent too soon is not refused either: it waits
   its moment over the box, like one sent while AMV answers, and goes by itself
   (waiting.js). The device's cap for a day has no such moment: that one is
   still said, with the words left in the box. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page } = app;

const r = await page.evaluate(async () => {
  await _waitFile();
  newChat();
  const ta = document.getElementById('mta');
  ta.value = 'What is the capital of Peru?';
  const toasts = [];
  const realToast = toast; toast = (m, k) => { toasts.push(String(m)); };
  let calls = 0; const realCall = _callAI; _callAI = async () => { calls++; };
  const realCheck = AEGIS.check;
  let gate = { ok: false, reason: 'Slow down a moment before sending again.', retryMs: 1200 };
  AEGIS.check = () => gate;
  const msgs = () => getMsgs().map(m => ({ r: m.r, c: typeof m.c === 'string' ? m.c : '' })), rows = () => [...document.querySelectorAll('#chat-q .wq-w')].map(e => e.textContent), nap = (ms) => new Promise(x => setTimeout(x, ms));
  await sendMsg();
  const afterBlocked = { box: ta.value, rows: rows(), says: (document.querySelector('#chat-q .wq-s') || {}).textContent, msgs: msgs(), calls, toasts: toasts.slice() };
  /* Its moment is over: it goes, once. */
  gate = { ok: true }; for (let i = 0; i < 60 && !calls; i++) await nap(100); await nap(300);
  const went = { calls, msgs: msgs(), rows: rows(), box: ta.value }; calls = 0; _turnEnd(S.cur);   // the engine is stood in for, so nothing else ends that turn
  /* The device's own cap for a day says when nothing: the words stay in the box. */
  gate = { ok: false, reason: 'Daily token cap reached on this device. It resets tomorrow.' }; ta.value = 'And of Chile?'; await sendMsg();
  const capped = { box: ta.value, rows: rows(), calls, toast: toasts.slice(-1)[0] || '' }; ta.value = '';
  gate = { ok: false, reason: 'Slow down a moment before sending again.', retryMs: 1200 };
  /* A message sent on the person's behalf waits, then goes. */
  await sendMsg({ _text: 'The answer from the form' });
  const formBefore = calls;
  gate = { ok: true };
  await new Promise(x => setTimeout(x, 1600));
  const formAfter = calls;
  AEGIS.check = realCheck; _callAI = realCall; toast = realToast;
  /* An old saved reprimand. */
  const legacy = { r: 'a', c: '**Hold on.** Slow down a moment before sending again.' };
  const m = getMsgs(); m.push(legacy); setMsgs(m); renderChatMsgs();
  /* The row that holds it (a turn still marked busy adds a typing row after). */
  const rowWith = (re) => [...document.querySelectorAll('.mr:not(.u)')].filter(x => re.test(x.textContent)).pop();
  const last = rowWith(/Slow down a moment/);
  const legacyShown = !!last;
  return { afterBlocked, went, capped, formBefore, formAfter, isNotice: _isPaceNotice(legacy), realAnswer: _isPaceNotice({ r: 'a', c: '**Hold on.** Let me check that.' }),
    legacyShown, rateButtons: last ? last.querySelectorAll('[data-action="like-up"],[data-action="like-down"]').length : -1,
    controlRate: (() => { const m2 = getMsgs(); m2.push({ r: 'a', c: 'Lima is the capital.' }); setMsgs(m2); renderChatMsgs(); const row = rowWith(/Lima is the capital/); return !row ? -1 : row.querySelectorAll('[data-action="like-up"],[data-action="like-down"]').length; })() };
});

section('Sending faster than the device allows');
ok(r.afterBlocked.box === '' && r.afterBlocked.rows.join() === 'What is the capital of Peru?', 'the typed message waits over the box', r.afterBlocked);
ok(!r.afterBlocked.msgs.some(m => m.r === 'a'), 'nothing is written into the chat as an answer', r.afterBlocked.msgs);
ok(!r.afterBlocked.msgs.some(m => m.r === 'u'), 'and the message is not posted as if sent', r.afterBlocked.msgs);
ok(r.afterBlocked.calls === 0, 'and nothing reaches the model', r.afterBlocked.calls);
ok(!r.afterBlocked.toasts.length, 'without a reprimand, or any notice at all', r.afterBlocked.toasts);
ok(r.went.calls === 1 && !r.went.rows.length && r.went.msgs.filter(m => m.r === 'u').map(m => m.c).join() === 'What is the capital of Peru?', 'and goes by itself a moment later, once', r.went);

section('The most a device may ask in a day');
ok(r.capped.box === 'And of Chile?' && !r.capped.rows.length && r.capped.calls === 0 && /still in the box/.test(r.capped.toast), 'has no moment to wait for: it is said, and the words stay in the box', r.capped);

section('A message sent on the person’s behalf');
ok(r.formBefore === 0, 'waits while the device is pacing', r.formBefore);
ok(r.formAfter === 1, 'and is sent once the wait is over', r.formAfter);

section('An old saved reprimand');
ok(r.isNotice, 'is recognised as a status, not an answer', r.isNotice);
ok(!r.realAnswer, 'while a real answer that starts the same way is not', r.realAnswer);
ok(r.legacyShown && r.rateButtons === 0, 'and offers nothing to rate', r);
ok(r.controlRate === 2, 'while a real answer can still be rated', r.controlRate);

report(app.errors);
await app.close();
done();
