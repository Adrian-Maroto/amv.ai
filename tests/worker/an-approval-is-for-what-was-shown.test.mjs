/* AN APPROVAL IS FOR WHAT WAS SHOWN (release case T031: "approval for target
   A, propose target B - denied; a new approval required"; scenario SEC-T016:
   "execution remains bound or requires new approval").

   Approving used to name only the id, so the server sent whatever the item
   held when the press arrived. Changed after the person read it - by an edit
   on another device, or by the job that made it - it went out unseen. Now:
     · every listed item carries a digest of what would be delivered;
     · approving a send with that digest sends exactly that;
     · if the item changed since, the same press is REFUSED, nothing is sent,
       the item stays, and the person is asked to read it again;
     · approving without a digest (an old tab) is refused the same way;
     · the person's own edit hands back the new digest, so it is not refused;
     · rejecting, and approving something that sends nothing, need no digest. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'apvbound.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + `
export { crewApprovalAct, crewApprovals, crewApprovalEdit };
export function __setRequireUser(fn){ requireUser = fn; }
`);
const W = await import(harness + '?t=' + Date.now());

const EMAIL = 'b@x.com';
const store = new Map();
const env = { JWT_SECRET: 'a-long-random-secret-at-least-32-chars-xx', EMAIL_API_KEY: 'k',
  AMV_KV: { async get(k){ return store.has(k) ? store.get(k) : null; }, async put(k, v){ store.set(k, v); }, async delete(k){ store.delete(k); },
    async list({ prefix }){ return { keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } } };
W.__setRequireUser(async () => ({ email: EMAIL, plan: 'pro' }));
let sent = [];
globalThis.fetch = async (url, init) => { sent.push(String((init && init.body) || '')); return new Response('{"id":"m1"}', { status: 200 }); };

let n = 0;
const seed = (over) => { const item = Object.assign({ id: 'ap' + (++n), title: 'Weekly update to Dana', actionType: 'send', preview: 'Hi Dana, the numbers are in.',
  result: { type: 'doc', title: 'Update', body: 'Hi Dana, revenue was 120.' }, readyAt: Date.now(), startedAt: Date.now() }, over || {});
  store.set('approvals:' + EMAIL, JSON.stringify({ items: [item] })); return item.id; };
const list = async () => (await (await W.crewApprovals(new Request('https://x/api/approvals'), env)).json()).approvals;
const act = async (id, action, digest) => { sent = []; const r = await W.crewApprovalAct(new Request('https://x/api/approvals/act', { method: 'POST', body: JSON.stringify({ id, action, digest }) }), env);
  return { status: r.status, d: await r.json().catch(() => ({})), sent: sent.slice() }; };
const held = (id) => (JSON.parse(store.get('approvals:' + EMAIL) || '{"items":[]}').items || []).some(a => a.id === id);
const change = (id, fn) => { const rec = JSON.parse(store.get('approvals:' + EMAIL)); fn(rec.items.find(a => a.id === id)); store.set('approvals:' + EMAIL, JSON.stringify(rec)); };

section('What was listed is what is sent');
{
  const id = seed();
  const shown = (await list()).find(a => a.id === id);
  ok(/^[0-9a-f]{32}$/.test(shown.digest || ''), 'each listed item carries a digest of what would be delivered', shown.digest);
  const r = await act(id, 'approve', shown.digest);
  ok(r.status === 200 && r.d.delivered === true && r.sent.length === 1 && /revenue was 120/.test(r.sent[0]), 'approving with it sends exactly that', r);
}

section('Changed after it was shown: refused, nothing sent, still waiting');
{
  const id = seed();
  const shown = (await list()).find(a => a.id === id);
  change(id, a => { a.result.body = 'Hi Dana, revenue was 9,000.'; });
  const r = await act(id, 'approve', shown.digest);
  ok(r.status === 409 && r.d.code === 'approval_changed' && r.sent.length === 0, 'the body changed: the press for the old one sends nothing', r);
  ok(/changed after it was shown to you/.test(r.d.message || ''), 'and says why, in words', r.d.message);
  ok(held(id), 'the item is still waiting');
  const again = (await list()).find(a => a.id === id);
  ok(again.digest !== shown.digest, 'read again, it has a new digest');
  const r2 = await act(id, 'approve', again.digest);
  ok(r2.status === 200 && r2.sent.length === 1 && /9,000/.test(r2.sent[0]), 'and approving what is now shown sends that', r2.sent);

  for (const [what, fn] of [['the title', a => { a.title = 'Weekly update to Sam'; }], ['who it is for', a => { a.destination = 'sam@example.com'; }], ['what kind of action it is', a => { a.result = { type: 'email', to: 'sam@example.com', body: 'x' }; }]]) {
    const k = seed(); const d0 = (await list()).find(a => a.id === k).digest; change(k, fn);
    const rr = await act(k, 'approve', d0);
    ok(rr.status === 409 && rr.sent.length === 0, 'the same when ' + what + ' changed', rr.status);
  }
}

section('An old tab that sends no digest is refused the same way');
{
  const id = seed();
  const r = await act(id, 'approve', undefined);
  ok(r.status === 409 && r.d.code === 'approval_changed' && r.sent.length === 0 && held(id), 'nothing goes out on an approval that names no version', r.status);
}

section('The person’s own edit is what they approve, and is not refused');
{
  const id = seed();
  const res = await (await W.crewApprovalEdit(new Request('https://x/api/approvals/edit', { method: 'POST', body: JSON.stringify({ id, patch: { result: { type: 'doc', title: 'Update', body: 'Hi Dana, revenue was 130.' } } }) }), env)).json();
  ok(res.ok && /^[0-9a-f]{32}$/.test(res.approval.digest || ''), 'the edit answers with the digest of the edited item', res.approval && res.approval.digest);
  const r = await act(id, 'approve', res.approval.digest);
  ok(r.status === 200 && r.sent.length === 1 && /revenue was 130/.test(r.sent[0]), 'approving with it sends the edited words', r.sent);
}

section('Rejecting, and approving what sends nothing, need no digest');
{
  const id = seed();
  const r = await act(id, 'reject');
  ok(r.status === 200 && r.sent.length === 0 && !held(id), 'a rejection is a rejection');
  const k = seed({ actionType: 'review' });
  const r2 = await act(k, 'approve');
  ok(r2.status === 200 && r2.sent.length === 0, 'a review-only item is resolved by being read');
}

if (report('an-approval-is-for-what-was-shown') > 0) process.exitCode = 1;
done();
