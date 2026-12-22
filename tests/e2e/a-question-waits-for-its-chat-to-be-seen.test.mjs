/* A QUESTION WAITS FOR ITS CHAT TO BE SEEN (Build 21 audit AMV21-66).

   Permission was asked as soon as the chat was current, without checking
   that Chat was the screen showing - so a confirmation could open over
   Spending. It now waits for the chat to be on screen, names the chat it is
   waiting in, and the question itself says which request asked. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page } = app;

section('the chat is current but Spending is on screen');
const r = await page.evaluate(async () => {
  newChat(); const A = S.cur;
  const c = S.convs.find(x => x.id === A); c.title = 'Rent reminder';
  c.msgs.push({ r: 'u', c: 'Remind me to pay rent every month' });
  setTab('spending');
  await new Promise(r => setTimeout(r, 300));
  const turn = _turnBegin(A);
  let answered = null;
  const p = _askInItsChat(A, turn).then(v => { answered = v; });
  await new Promise(r => setTimeout(r, 600));
  const waited = answered === null;
  const toasts = [...document.querySelectorAll('#toast-wrap .toast')];
  const toast = toasts.map(t => t.textContent).join(' | ');
  const go = toasts.map(t => t.querySelector('button')).find(b => b && /Go to it/.test(b.textContent));
  if (go) go.click();
  await p;
  const r1 = { waited, toast, answered, tab: S.tab, cur: S.cur === A };
  _turnEnd(A);
  return r1;
});
ok(r.waited, 'it does not ask over Spending', r);
ok(/waiting for your OK in “Rent reminder”/.test(r.toast), 'it names the chat it is waiting in', r.toast);
ok(r.answered === true && r.tab === 'chat' && r.cur, '"Go to it" opens that chat on screen, and then it asks', r);

section('the question says which request asked');
const q = await page.evaluate(async () => {
  const p = _confirmModelTool('memory_add', { text: 'Pays rent on the 1st' }, { convId: S.cur });
  let body = '';
  for (let i = 0; i < 40 && !body; i++) { await new Promise(r => setTimeout(r, 50)); const m = [...document.querySelectorAll('#ovr, .ov, [role=dialog]')].map(x => x.textContent).join(' '); if (/Remember something about you for good\?/.test(m)) body = m; }
  const deny = [...document.querySelectorAll('button')].find(b => /^\s*Deny\s*$/.test(b.textContent));
  if (deny) deny.click();
  const allowed = await p;
  return { body: body.replace(/\s+/g, ' '), allowed };
});
ok(/In “Rent reminder”, for your request: “Remind me to pay rent every month”/.test(q.body), 'the chat and the request it answers are named', q.body.slice(0, 240));
ok(/Pays rent on the 1st/.test(q.body), 'with the exact thing it will do', q.body.slice(0, 400));
ok(q.allowed === false, 'and Deny still refuses', q.allowed);

report(app.errors);
await app.close();
done();
