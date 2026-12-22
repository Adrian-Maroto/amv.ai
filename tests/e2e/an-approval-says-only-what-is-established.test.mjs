/* AN APPROVAL SAYS ONLY WHAT IS ESTABLISHED (Build 21 audit AMV21-97, 98).

   97: an email preview with no sender showed "you@amv.dev" - a plausible
       account nobody chose. It now says the sender is not selected.
   98: an edit was announced as saved before the server answered, and a
       refusal changed nothing. Saved is said only on the server's answer;
       a refusal says the change lives on this device only, and Edit & Send
       does not send the older version. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page } = app;

section('No sender, said as none (AMV21-97)');
const f = await page.evaluate(async () => {
  await _loadCrewView();   // the approval screens come with Crew
  const d = document.createElement('div');
  d.innerHTML = _apvFrame({ title: 'Rent', result: { type: 'email', to: 'sam@x.com', subject: 'Rent', body: 'Hi' } });
  const from = [...d.querySelectorAll('.pvw-mail-row')].find(r => /Sender/.test(r.textContent));
  const d2 = document.createElement('div');
  d2.innerHTML = _apvFrame({ result: { type: 'email', from: 'me@example.com', to: 'sam@x.com' } });
  return { none: from ? from.textContent : '', set: d2.textContent };
});
ok(/Sender not selected/.test(f.none) && !/amv\.dev/.test(f.none), 'an unknown sender is "Sender not selected", never an invented address', f.none);
ok(/me@example\.com/.test(f.set), 'a chosen sender is shown as it is', f.set.slice(0, 80));

section('Saved only when the server says so (AMV21-98)');
const r = await page.evaluate(async () => {
  try { Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); } catch (e) {}
  const seed = () => store('amv_cw_approvals', [{ id: 'e1', srv: 1, digest: 'd1', actionType: 'send', destination: 'sam@x.com', readyAt: Date.now(), title: 'Rent', result: { type: 'email', to: 'sam@x.com', subject: 'Rent', body: 'Old body' } }]);
  const toasts = () => [...document.querySelectorAll('#toast-wrap .toast, .toast')].map(t => t.textContent).join(' | ');
  const out = {};
  // The server refuses.
  seed();
  AMV_API._fetch = async () => { throw new Error('409'); };
  apvEdit('e1'); await new Promise(x => setTimeout(x, 200));
  const body = document.getElementById('ape-body'); if (body) body.value = 'New body';
  await _apvEditSave('e1');
  out.refused = { toast: toasts(), sync: (_cwApprovals().find(x => x.id === 'e1') || {})._editSync, kept: JSON.stringify(_cwApprovals()) };
  // Edit & Send with the server refusing: nothing is sent.
  window.__approved = 0; const realAct = AMV_API.actApproval; AMV_API.actApproval = async () => { window.__approved++; return { ok: true, found: true, delivered: true }; };
  apvEdit('e1'); await new Promise(x => setTimeout(x, 200));
  await _apvEditSend('e1');
  out.sentOnRefusal = window.__approved;
  /* Nor does approving it from the card, which knew nothing of the edit (Dec 22). */
  await _apvDoApprove(_cwApprovals()[0]);
  out.sentFromCard = window.__approved; out.told = toasts();
  // The server accepts.
  seed();
  AMV_API._fetch = async () => ({ ok: true });
  apvEdit('e1'); await new Promise(x => setTimeout(x, 200));
  await _apvEditSave('e1');
  out.accepted = { toast: toasts(), sync: (_cwApprovals().find(x => x.id === 'e1') || {})._editSync };
  /* Taken at the second try: the edited words are what is approved. */
  seed(); AMV_API._fetch = async () => { throw new Error('409'); }; apvEdit('e1'); await new Promise(x => setTimeout(x, 200));
  document.getElementById('ape-body').value = 'Third body'; await _apvEditSave('e1');
  AMV_API._fetch = async (p, i) => { out.pushed = JSON.parse(i.body); return { ok: true, json: async () => ({ ok: true, approval: { digest: 'd9' } }) }; };
  AMV_API.actApproval = async (id, act, dg) => { out.approvedWith = dg; return { ok: true, found: true, delivered: true }; };
  await _apvDoApprove(_cwApprovals()[0]);
  AMV_API.actApproval = realAct;
  return out;
});
ok(/did not accept the change/.test(r.refused.toast) && !/Changes saved/.test(r.refused.toast), 'a refused edit says it lives on this device only', r.refused.toast.slice(0, 200));
ok(r.refused.sync === 'failed' && /New body/.test(r.refused.kept), 'and the draft is kept here, marked to retry', r.refused.sync);
ok(r.sentOnRefusal === 0, 'Edit & Send does not send the older version', r.sentOnRefusal);
ok(r.sentFromCard === 0 && /Not sent/.test(r.told), 'and neither does Approve on the card, while the edit is not on the server', [r.sentFromCard, r.told.slice(-160)]);
ok(r.pushed && r.pushed.patch.result.body === 'Third body' && r.approvedWith === 'd9', 'once the server takes it, the edited words are what is approved', [r.pushed, r.approvedWith]);
ok(/Changes saved/.test(r.accepted.toast) && r.accepted.sync === 'saved', 'an accepted edit is saved', r.accepted);

report(app.errors);
await app.close();
done();
