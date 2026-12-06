/* CONTINUE LEAVES YOUR DRAFT ALONE (Build 21 audit AMV21-107).

   Continue wrote its prompt into the composer and sent it, so an unsent
   question there was replaced and lost, and an attached file went along. It
   now sends the continuation as its own message and leaves the box, the
   attachment and the cursor as they were. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page } = app;

const r = await page.evaluate(async () => {
  newChat();
  const m = getMsgs(); m.push({ r: 'u', c: 'Write a long essay' }, { r: 'a', c: 'Part one of the essay…', _more: 'max_tokens' }); setMsgs(m); renderChatMsgs();
  const ta = document.getElementById('mta');
  ta.value = 'And what about the second question?'; ta.focus(); ta.setSelectionRange(4, 8);
  const att = { kind: 'text', name: 'notes.txt', data: 'my notes', size: 8 };
  S.att = att;
  let sent = null;
  const real = _callAI;
  _callAI = async (msgs) => { sent = msgs.slice(-1)[0]; };
  try { AEGIS.check = () => ({ ok: true }); } catch (e) {}
  continueLastAI();
  await new Promise(x => setTimeout(x, 400));
  _callAI = real;
  return { box: ta.value, sel: [ta.selectionStart, ta.selectionEnd], att: S.att === att, sent: sent ? (typeof sent.c === 'string' ? sent.c : JSON.stringify(sent.c)) : null };
});

section('Pressing Continue');
ok(r.sent && /Continue exactly where you stopped/.test(r.sent), 'sends the continuation', r.sent);
ok(!/notes/.test(r.sent || ''), 'without the attached file', r.sent);
ok(r.box === 'And what about the second question?', 'and the unsent question stays in the box', r.box);
ok(r.att, 'with its attachment', r.att);
ok(r.sel[0] === 4 && r.sel[1] === 8, 'and its selection', r.sel);

report(app.errors);
await app.close();
done();
