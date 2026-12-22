/* A DRAFT WAITING FOR APPROVAL CAN ONLY BE CHANGED IN WAYS AMV KEEPS (Dec 22).

   Approving one emails it to the account's own address, at the press. The editor
   offered who gets it, how many people and when - the server stored all three, the
   screen showed them back, and none was followed: "Sent", and the person it named
   had nothing. And "Return", offered after every rejection, was answered ok by a
   server that did not know the word and had thrown the draft away.

   So: a change AMV would not keep is refused in a sentence; what was rejected is
   held for an hour and really comes back; only three words touch the list. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'apvkeeps.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + `
export { crewApprovalAct, crewApprovals, crewApprovalEdit, _enqueueApproval, _tallyOf, _autoKey, DB };
export function __setRequireUser(fn){ requireUser = fn; }
`);
const W = await import(harness + '?t=' + Date.now());

const EMAIL = 'dana@x.com', KEY = 'approvals:' + EMAIL;
const store = new Map();
const env = { JWT_SECRET: 'a-long-random-secret-at-least-32-chars-xx', EMAIL_API_KEY: 'k',
  AMV_KV: { async get(k){ return store.has(k) ? store.get(k) : null; }, async put(k, v){ store.set(k, v); }, async delete(k){ store.delete(k); },
    async list({ prefix }){ return { keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } } };
W.__setRequireUser(async () => ({ email: EMAIL, plan: 'pro' }));
let sent = [];
globalThis.fetch = async (url, init) => { sent.push(String((init && init.body) || '')); return new Response('{"id":"m1"}', { status: 200 }); };

/* The item the server itself makes when a job that ends in an email has run. */
const make = async (over) => { store.delete(KEY); await W._enqueueApproval(env, EMAIL, Object.assign({ id: 'j1', kind: 'task', detail: 'Weekly note', notify: 'email', repeat: 'weekly' }, over || {}), 'The boiler is fixed.'); return rec().items[0]; };
const rec = () => JSON.parse(store.get(KEY) || '{"items":[]}');
const list = async () => (await (await W.crewApprovals(new Request('https://x/api/approvals'), env)).json()).approvals;
const call = async (fn, body) => { sent = []; const r = await fn(new Request('https://x/', { method: 'POST', body: JSON.stringify(body) }), env); return { status: r.status, d: await r.json().catch(() => ({})), sent: sent.slice() }; };
const act = async (id, action) => call(W.crewApprovalAct, { id, action, digest: ((await list()).find(a => a.id === id) || {}).digest });
const edit = (id, patch) => call(W.crewApprovalEdit, { id, patch });

section('The words can be changed, and the changed words are what is sent');
{
  const it = await make();
  const e = await edit(it.id, { title: 'Weekly note, corrected', result: { type: 'doc', title: 'Weekly note, corrected', body: 'The boiler and the tap are fixed.' } });
  ok(e.status === 200 && e.d.approval.destination === EMAIL && e.d.approval.recipients === 1, 'taken, and it still goes to you alone', e.d);
  const r = await act(it.id, 'approve');
  ok(r.status === 200 && r.d.delivered === true && r.sent.length === 1 && /the tap are fixed/.test(r.sent[0]) && /Weekly note, corrected/.test(r.sent[0]) && r.sent[0].includes(EMAIL), 'and that is what goes out, under the new title', r.sent);
}

section('Who gets it and when cannot be changed, because neither would be kept');
{
  const it = await make(), was = store.get(KEY);
  for (const [what, patch, code] of [
    ['another address', { destination: 'landlord@example.com' }, 'own_address_only'],
    ['another address, in the mail itself', { result: { type: 'email', to: 'landlord@example.com', body: 'x' } }, 'own_address_only'],
    ['a time', { scheduledAt: 'Tomorrow 9:00 AM' }, 'no_send_time'],
    ['a repeat', { recurrence: { freq: 'daily' } }, 'no_send_time'],
  ]) {
    const r = await edit(it.id, patch);
    ok(r.status === 400 && r.d.code === code && /^[A-Z].*\.$/.test(r.d.error || '') && store.get(KEY) === was, what + ': refused in a sentence, and nothing is stored', r);
  }
  const old = await edit(it.id, { title: it.title, destination: '', recipients: 0, scheduledAt: '', result: it.result });
  ok(old.status === 200 && old.d.approval.destination === EMAIL && old.d.approval.recipients === 1, 'a page from before today, which sends those boxes empty, still saves its words', old.d.approval);
  const same = await edit(it.id, { destination: EMAIL.toUpperCase() });
  ok(same.status === 200, 'and naming your own address is not a change', same.d);
}

section('One that already names somebody else does not go out as if they would get it');
{
  const it = await make(), r0 = rec(); r0.items[0].destination = 'landlord@example.com'; store.set(KEY, JSON.stringify(r0));
  const r = await act(it.id, 'approve');
  ok(r.status === 409 && r.d.code === 'own_address_only' && r.sent.length === 0 && rec().items.length === 1, 'nothing is sent, it says why, and the draft is still there', r);
  await edit(it.id, { title: it.title });
  const r2 = await act(it.id, 'approve');
  ok(r2.status === 200 && r2.sent.length === 1 && r2.sent[0].includes(EMAIL) && !r2.sent[0].includes('landlord@'), 'saved again, it goes to you', r2);
}

section('One that sends nothing may be changed freely, and still sends nothing');
{
  const it = await make({ notify: 'app' });
  ok(it.actionType === 'review' && it.destination === '', 'a result that stays in AMV', it.actionType);
  ok((await edit(it.id, { title: 'x' })).status === 200, 'its words can be changed');
  const r = await act(it.id, 'approve');
  ok(r.status === 200 && r.d.delivered === null && r.sent.length === 0, 'and approving it sends nothing', r);
}

section('Rejected, then "Return": it is really back');
{
  const first = await make(); await W._enqueueApproval(env, EMAIL, { id: 'j2', kind: 'task', detail: 'Second', notify: 'app' }, 'b');
  store.set(W._autoKey ? 'auto:' + EMAIL : '', JSON.stringify({ items: [{ id: 'j1' }], results: [] }));
  const before = (await list()).map(a => a.id);
  const no = await act(first.id, 'reject');
  ok(no.status === 200 && (await list()).length === 1 && no.sent.length === 0, 'rejected: off the list, nothing sent', no.d);
  const tally = () => W._tallyOf(JSON.parse(store.get('auto:' + EMAIL)), 'j1');
  ok(tally().no === 1, 'and counted as a no for that job', tally());
  const back = await act(first.id, 'restore');
  ok(back.status === 200 && back.d.found === true, 'the server says it brought it back', back);
  const now = await list();
  ok(now.map(a => a.id).join() === before.join() && now[0].result.body === 'The boiler is fixed.', 'and it did, whole, in its old place', now.map(a => a.id));
  ok(tally().no === 0 && !rec().gone, 'a "no" taken back is not a no, and nothing is left behind', [tally(), rec().gone]);
  const r = await act(first.id, 'approve');
  ok(r.status === 200 && r.sent.length === 1, 'and it can be approved after all', r.d);
  const again = await act(first.id, 'restore');
  ok(again.status === 404 && again.d.code === 'gone', 'what was sent cannot be "returned"', again);
}

section('After an hour it is gone for good, and "Return" says so');
{
  const it = await make(); await act(it.id, 'reject');
  ok(JSON.stringify(rec().gone || []).includes(it.id) && !(await list()).length, 'held for a while, and on no list', rec());
  const r0 = rec(); r0.gone[0].at = Date.now() - 3600001; store.set(KEY, JSON.stringify(r0));
  /* The next change to the list takes it out of storage. A look does not: reading
     a list never writes to it (a-link-is-not-a-command). Looked at here, before
     anything else, because `act` looks at the list itself first. */
  const was = store.get(KEY); await list();
  ok(store.get(KEY) === was && was.includes(it.id), 'looking at the list changes nothing', rec());
  const r = await act(it.id, 'restore');
  ok(r.status === 404 && r.d.code === 'gone' && /^[A-Z].*\.$/.test(r.d.error || ''), 'refused in a sentence', r);
  await W._enqueueApproval(env, EMAIL, { id: 'j2', kind: 'task', detail: 'Another', notify: 'app' }, 'b');
  ok(!store.get(KEY).includes(it.id), 'and the next draft to arrive finds it gone from storage', rec());
}

section('When the notice with Return closes, the draft is gone at once');
{
  const it = await make(); await act(it.id, 'reject');
  const f = await act(it.id, 'forget');
  ok(f.status === 200 && !store.get(KEY).includes(it.id), 'the page says so, and nothing of it is kept', rec());
  const r = await act(it.id, 'restore');
  ok(r.status === 404 && r.d.code === 'gone', 'so it cannot come back', r);
  /* `forget` is about what was rejected. It must not be a way to drop a draft
     that is still waiting for an answer. */
  const live = await make(), was = store.get(KEY);
  const g = await act(live.id, 'forget');
  ok(g.status === 200 && store.get(KEY) === was && (await list()).length === 1, 'and it never touches one that is still waiting', rec());
}

section('No other word touches the list');
{
  const it = await make();
  for (const word of ['resolve', '', undefined, 'APPROVE', 'delete']) {
    const r = await act(it.id, word);
    ok(r.status === 400 && r.d.code === 'bad_action' && rec().items.length === 1 && r.sent.length === 0, JSON.stringify(word) + ': refused, and the draft stays', r);
  }
  const r = await act('ap_nobody', 'restore');
  ok(r.status === 404 && rec().items.length === 1, 'nor does bringing back one that was never there', r);
}

if (report('a-waiting-draft-is-changed-only-in-ways-amv-keeps') > 0) process.exitCode = 1;
done();
