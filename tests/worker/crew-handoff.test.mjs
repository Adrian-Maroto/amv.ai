/* CREW / HANDOFF sync endpoints - these back the Crew jobs, approvals, and
   Handoff features. They work locally; these routes persist + sync them. Proven
   here: they require auth, they round-trip data, a handoff reaches the RIGHT
   recipient, the sender can't be spoofed, and one user can't tamper another's. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
const src = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'crew.harness.mjs');
writeFileSync(harness, src +
  '\nexport { crewJobs, crewApprovals, crewApprovalAct, handoffList, handoffCreate, handoffAct };' +
  '\nexport function __setRequireUser(fn){ requireUser = fn; }\n');
const W = await import(harness + '?t=' + Date.now());

const store = new Map();
const env = { AMV_KV: {
  async get(k){ return store.has(k)?store.get(k):null; },
  async put(k,v){ store.set(k,v); },
  async delete(k){ store.delete(k); },
  async list({prefix}){ return { keys:[...store.keys()].filter(k=>k.startsWith(prefix)).map(name=>({name})), list_complete:true }; }
}};

let asUser = 'alice@test.com';
W.__setRequireUser(async () => asUser ? { email: asUser } : null);
const req = (body, method='POST') => new Request('https://api.amv.dev/x', {
  method, headers:{'Content-Type':'application/json'}, body: body!==undefined?JSON.stringify(body):undefined });

section('Crew jobs round-trip and require auth');
asUser = null;
let r = await W.crewJobs(new Request('https://x',{method:'GET'}), env);
ok(r.status === 401, 'no auth → 401', r.status);
asUser = 'alice@test.com';
await W.crewJobs(req({ id:'research', on:true }), env);
r = await W.crewJobs(new Request('https://x',{method:'GET'}), env);
let d = await r.json();
ok(d.jobs.some(j=>j.key==='research' && j.on_flag), 'a toggled job is saved and returned', d.jobs);

section('Approvals list + resolve');
/* `readyAt` is part of every approval the server writes, and the queue refuses
   one it cannot date. Without it these two are treated as of unknown age and
   refused, which would make this section fail for a reason that has nothing to
   do with what it is about. */
store.set('approvals:alice@test.com', JSON.stringify({ items:[{id:'ap1',title:'Send email',readyAt:Date.now()},{id:'ap2',title:'Post tweet',readyAt:Date.now()}] }));
r = await W.crewApprovals(req(undefined,'GET'), env); d = await r.json();
ok(d.approvals.length === 2, 'pending approvals are listed', d.approvals.length);
await W.crewApprovalAct(req({ id:'ap1', action:'approve' }), env);
r = await W.crewApprovals(req(undefined,'GET'), env); d = await r.json();
ok(d.approvals.length === 1 && d.approvals[0].id==='ap2', 'acting on one resolves just that one', d.approvals);

section('Handoff reaches the right recipient, sender cannot be spoofed');
asUser = 'alice@test.com';
r = await W.handoffCreate(req({ title:'Finish the deck', context:'slides 4-6', to:'BOB@test.com', from_email:'ceo@spoof.com' }), env);
ok((await r.json()).ok, 'alice creates a handoff to bob');
// bob sees it incoming
asUser = 'bob@test.com';
r = await W.handoffList(req(undefined,'GET'), env); d = await r.json();
ok(d.incoming.length === 1, 'bob has one incoming handoff', d.incoming.length);
ok(d.incoming[0].from_email === 'alice@test.com', 'the sender is the AUTHENTICATED user, not the spoofed value', d.incoming[0].from_email);
ok(d.incoming[0].title === 'Finish the deck', 'the content arrived intact');
// alice sees it in sent
asUser = 'alice@test.com';
r = await W.handoffList(req(undefined,'GET'), env); d = await r.json();
ok(d.sent.length === 1, 'alice has it in her sent list', d.sent.length);

section('Marking one done reaches the person who sent it, and reaches nothing else');
/* This used to assert that bob's action never touched alice's records at all.
   That kept the two copies isolated and left the SENDER's view permanently
   wrong: alice went on seeing "waiting on them" for ever, including after the
   work was finished. A handoff is a thing between two people, and marking it
   done on one side only is the half the sender is not watching.

   So the rule is not "never touch the other record" - handoffCreate already
   writes into the recipient's inbox, bounded and rate limited. The rule is that
   the write is BOUNDED: a status, from a fixed set, on an entry that is in the
   actor's own inbox, belonging to the sender recorded on that entry. */
asUser = 'bob@test.com';
const hid = JSON.parse(store.get('handoff:bob@test.com')).incoming[0].id;
const beforeAlice = JSON.parse(store.get('handoff:alice@test.com'));
await W.handoffAct(req({ id:hid, action:'done' }), env);

d = JSON.parse(store.get('handoff:bob@test.com'));
ok(d.incoming[0].status === 'done', 'bob can mark his own handoff done', d.incoming[0].status);

const afterAlice = JSON.parse(store.get('handoff:alice@test.com'));
ok(afterAlice.sent[0].status === 'done', 'and alice sees that it is done', afterAlice.sent[0].status);
/* Nothing else about her record moved. */
ok(afterAlice.sent.length === beforeAlice.sent.length, 'no entry was added to her record', afterAlice.sent.length);
ok(afterAlice.sent[0].title === beforeAlice.sent[0].title, 'the title is untouched', afterAlice.sent[0].title);
ok(afterAlice.sent[0].context === beforeAlice.sent[0].context, 'and the content', true);
ok(afterAlice.sent[0].to_email === beforeAlice.sent[0].to_email, 'and who it was for', afterAlice.sent[0].to_email);
ok((afterAlice.incoming || []).length === (beforeAlice.incoming || []).length,
   'and her own inbox is not written to at all', (afterAlice.incoming||[]).length);

/* An id the actor was never handed cannot be acted on, so nobody can reach a
   record by guessing one. */
const forged = await W.handoffAct(req({ id:'h-not-mine', action:'done' }), env);
ok(forged.status === 404, 'an id that is not in your own inbox is refused', forged.status);

section('Handed to yourself: marking it done says done on the sent copy too');
{
  /* Owner, Nov 25: "I sent it to myself and pressed Mark done, and it still
     shows as sent, waiting on them." The sent copy is in the same record as
     the inbox, and the update to the sender's copy was skipped for it. */
  asUser = 'carol@test.com';
  r = await W.handoffCreate(req({ title:'Note to self', context:'tomorrow', to:'carol@test.com' }), env);
  ok((await r.json()).ok, 'carol hands work to herself');
  const mine0 = JSON.parse(store.get('handoff:carol@test.com'));
  const sid = mine0.incoming[0].id;
  ok(mine0.sent.length === 1 && mine0.sent[0].id === sid, 'it is in her sent list and her inbox, as one handoff', mine0.sent.map(h => h.id));
  await W.handoffAct(req({ id:sid, action:'done' }), env);
  const mine = JSON.parse(store.get('handoff:carol@test.com'));
  ok(mine.incoming[0].status === 'done', 'the inbox copy is done', mine.incoming[0].status);
  ok(mine.sent[0].status === 'done', 'and so is the sent copy - not waiting on herself', mine.sent[0].status);
  ok(mine.sent.length === 1 && mine.incoming.length === 1, 'and nothing was added', [mine.sent.length, mine.incoming.length]);
}

section('Opened, done, and how it was resolved (owner, Dec 9)');
{
  /* The sender sees "Opened" only when it was, when it was done, and the
     recipient's own line on how - and opening something already done does
     not turn it back into "opened". */
  asUser = 'dana@test.com';
  r = await W.handoffCreate(req({ title:'Fix row 12', context:'pricing sheet', to:'erin@test.com' }), env);
  ok((await r.json()).ok, 'dana hands work to erin');
  asUser = 'erin@test.com';
  const id = JSON.parse(store.get('handoff:erin@test.com')).incoming[0].id;
  const t0 = Date.now();
  await W.handoffAct(req({ id, action:'seen' }), env);
  let erin = JSON.parse(store.get('handoff:erin@test.com')).incoming[0];
  let dana = JSON.parse(store.get('handoff:dana@test.com')).sent[0];
  ok(erin.status === 'seen' && erin.openedAt >= t0 && dana.status === 'seen' && dana.openedAt === erin.openedAt, 'opening it stamps when, on both sides', { erin, dana });
  const opened = erin.openedAt;
  await W.handoffAct(req({ id, action:'done', note:'Fixed the formula\u0007 in row 12 and\nchecked the totals. ' + 'x'.repeat(600) }), env);
  erin = JSON.parse(store.get('handoff:erin@test.com')).incoming[0];
  dana = JSON.parse(store.get('handoff:dana@test.com')).sent[0];
  ok(dana.status === 'done' && dana.doneAt >= opened && dana.openedAt === opened, 'done stamps when, and keeps when it was opened', dana);
  ok(dana.resolution && dana.resolution.startsWith('Fixed the formula in row 12 and checked the totals.') && dana.resolution.length === 500 && !/[\u0000-\u001f]/.test(dana.resolution), 'the note on how is plain, one line, at most 500 characters, and the sender has it', dana.resolution && [dana.resolution.length, dana.resolution.slice(0, 70)]);
  await W.handoffAct(req({ id, action:'seen' }), env);
  dana = JSON.parse(store.get('handoff:dana@test.com')).sent[0];
  ok(dana.status === 'done' && dana.openedAt === opened, 'opening it again does not undo done, nor move when it was first opened', dana);
  /* Done without ever opening: no "opened" is invented. */
  asUser = 'dana@test.com';
  r = await W.handoffCreate(req({ title:'Quick yes', context:'ok?', to:'erin@test.com' }), env);
  asUser = 'erin@test.com';
  const id2 = JSON.parse(store.get('handoff:erin@test.com')).incoming.find(h => h.title === 'Quick yes').id;
  await W.handoffAct(req({ id:id2, action:'done' }), env);
  const d2 = JSON.parse(store.get('handoff:dana@test.com')).sent.find(h => h.id === id2);
  ok(d2.status === 'done' && !d2.openedAt && !d2.resolution, 'done without opening says nothing about opening, and adds no note', d2);
}

section('Reopen brings it back for both, and keeps what was said (Build 26 audit A103-A105)');
{
  asUser = 'erin@test.com';
  const rec = JSON.parse(store.get('handoff:erin@test.com')).incoming.find(h => h.title === 'Fix row 12');
  const was = { doneAt: rec.doneAt, resolution: rec.resolution };
  const t0 = Date.now();
  r = await W.handoffAct(req({ id: rec.id, action:'reopen' }), env);
  ok(r.status === 200 && (await r.json()).status === 'reopened', 'erin reopens what she marked done', r.status);
  const erin = JSON.parse(store.get('handoff:erin@test.com')).incoming.find(h => h.id === rec.id);
  const dana = JSON.parse(store.get('handoff:dana@test.com')).sent.find(h => h.id === rec.id);
  for (const [who, h] of [['erin', erin], ['dana', dana]]) {
    ok(h.status === 'seen' && !h.doneAt && !h.resolution && h.reopenedAt >= t0, who + ': open again, with when it was reopened', h);
    ok(Array.isArray(h.history) && h.history.length === 1 && h.history[0].doneAt === was.doneAt && h.history[0].resolution === was.resolution && h.history[0].reopenedAt === h.reopenedAt, who + ': the earlier done and its note are kept', h.history);
  }
  /* Reopening something that is not done changes nothing. */
  await W.handoffAct(req({ id: rec.id, action:'reopen' }), env);
  const again = JSON.parse(store.get('handoff:erin@test.com')).incoming.find(h => h.id === rec.id);
  ok(again.history.length === 1 && again.reopenedAt === erin.reopenedAt, 'reopening an open one adds nothing', again);
  /* Done again, reopened again: both rounds are kept, and only the last ten. */
  await W.handoffAct(req({ id: rec.id, action:'done', note:'Second pass' }), env);
  await W.handoffAct(req({ id: rec.id, action:'reopen' }), env);
  const two = JSON.parse(store.get('handoff:dana@test.com')).sent.find(h => h.id === rec.id);
  ok(two.history.length === 2 && two.history[1].resolution === 'Second pass', 'each round is kept, in order', two.history);
  for (let i = 0; i < 12; i++) { await W.handoffAct(req({ id: rec.id, action:'done' }), env); await W.handoffAct(req({ id: rec.id, action:'reopen' }), env); }
  const capped = JSON.parse(store.get('handoff:erin@test.com')).incoming.find(h => h.id === rec.id);
  ok(capped.history.length === 10, 'and the history is bounded at ten', capped.history.length);
  /* Only the person it was handed to can reopen it. */
  asUser = 'mallory@test.com';
  r = await W.handoffAct(req({ id: rec.id, action:'reopen' }), env);
  ok(r.status === 404, 'nobody else can reopen it', r.status);
}

section('Input validation');
asUser = 'alice@test.com';
r = await W.handoffCreate(req({ title:'', to:'' }), env);
ok(r.status === 400, 'a handoff with no title/recipient is rejected', r.status);

report();
done();
