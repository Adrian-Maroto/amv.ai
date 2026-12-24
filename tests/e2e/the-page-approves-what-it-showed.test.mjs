/* THE PAGE APPROVES WHAT IT SHOWED (release case T031). The server refuses a
   send whose digest does not match the item as it is now
   (worker/an-approval-is-for-what-was-shown); this is the page's half - each
   way of approving hands back the digest of the version it showed:
     · the Crew card, from the list the page synced;
     · the chat tool, from the list it read to the person;
     · after the person's own edit, the digest the server gave the edit. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 1280, height: 860 } });
const { page, errors } = app;

const r = await page.evaluate(async () => {
  document.getElementById('cookie-consent-banner')?.remove();
  const sentBodies = [];
  const server = [{ id: 'ap_9', icon: '✉', title: 'Update to Dana', preview: 'Hi Dana', actionType: 'send', digest: 'd'.repeat(32) }];
  for (const k of ['live', 'hasSession']) Object.defineProperty(AMV_API, k, { get: () => true, configurable: true });
  AMV_API.jobs = async () => [];
  AMV_API.approvals = async () => server.map(x => Object.assign({}, x));
  AMV_API._fetch = async (path, init) => {
    sentBodies.push({ path, body: JSON.parse((init && init.body) || '{}') });
    if (path === '/api/approvals/edit') return new Response(JSON.stringify({ ok: true, approval: Object.assign({}, server[0], { digest: 'e'.repeat(32) }) }), { status: 200 });
    return new Response(JSON.stringify({ ok: true, action: 'approve', found: true, delivered: true }), { status: 200 });
  };
  await _crewSyncLive();
  const stored = (load('amv_cw_approvals') || []).find(a => a.id === 'ap_9');
  await _apvDoApprove(stored);
  const card = sentBodies.filter(x => x.path === '/api/approvals/act').pop();
  sentBodies.length = 0;
  await _sectionTool('approvals_list', {});
  await _sectionTool('approval_act', { id: 'ap_9', action: 'approve' });
  const chat = sentBodies.filter(x => x.path === '/api/approvals/act').pop();
  /* The person edits the card, then approves it. */
  store('amv_cw_approvals', [Object.assign({}, stored)]);
  const mine = _cwApprovals()[0]; mine.title = 'Update to Dana (edited)';
  await _apvPushEdit(mine);
  const after = _cwApprovals()[0];
  sentBodies.length = 0;
  await _apvDoApprove(after);
  const edited = sentBodies.filter(x => x.path === '/api/approvals/act').pop();
  return { stored, card: card && card.body, chat: chat && chat.body, afterDigest: after.digest, edited: edited && edited.body };
});

section('Each way of approving hands back the version it showed');
ok(r.stored && r.stored.digest === 'd'.repeat(32), 'the synced card keeps the digest the server listed', r.stored);
ok(r.card && r.card.id === 'ap_9' && r.card.action === 'approve' && r.card.digest === 'd'.repeat(32), 'the card’s approve sends it', r.card);
ok(r.chat && r.chat.digest === 'd'.repeat(32), 'the chat tool’s approve sends the digest of the list it read out', r.chat);
ok(r.afterDigest === 'e'.repeat(32) && r.edited && r.edited.digest === 'e'.repeat(32), 'after the person’s own edit, the approve sends the digest the server gave the edit', [r.afterDigest, r.edited]);

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('the-page-approves-what-it-showed') > 0) process.exitCode = 1;
done();
