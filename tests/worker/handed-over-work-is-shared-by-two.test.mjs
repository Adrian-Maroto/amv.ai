/* HANDED-OVER WORK IS SHARED BY TWO PEOPLE, AND ONLY TWO (owner, Nov 24:
   "when you pull in your last work ... it pulls in a link ... and if the
   original person refreshes, it updates with their old work and the new").

   A handoff can carry one item - a chat, a design, a project or code - stored
   once as hoitem:<handoff id>. Held here against the real handlers:
     · it is stored with the handoff, and the inbox line says what it is;
     · the sender and the recipient can read it; anybody else is told it does
       not exist, the same answer as a wrong id;
     · a save lands only on top of the version the writer saw - two people
       saving at once cannot silently erase each other: the later one gets 409
       and the current copy, and the version does not move;
     · the shape and the size are checked, before anything is delivered;
     · erasure removes it and the data export returns it. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
const src = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'hoitem.harness.mjs');
writeFileSync(harness, src +
  '\nexport { handoffList, handoffCreate, handoffItemGet, handoffItemPut, DB };' +
  '\nexport function __setRequireUser(fn){ requireUser = fn; }\n');
const W = await import(harness + '?t=' + Date.now());

const store = new Map();
const env = { AMV_KV: {
  async get(k){ return store.has(k) ? store.get(k) : null; },
  async put(k, v){ store.set(k, v); },
  async delete(k){ store.delete(k); },
  async list({ prefix }){ return { keys:[...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete:true }; },
} };
let asUser = 'alice@test.com';
W.__setRequireUser(async () => asUser ? { email: asUser } : null);
const call = async (fn, body) => { const r = await fn(new Request('https://api.amv.dev/x', { method:'POST',
  headers:{ 'Content-Type':'application/json' }, body: JSON.stringify(body) }), env); return { status: r.status, d: await r.json() }; };

const CHAT = { msgs:[ { id:'m1', r:'u', c:'Draft the launch email' }, { id:'m2', r:'a', c:'Here is a first draft...' } ] };

section('The work goes with the handoff, and the inbox says what it is');
let r = await call(W.handoffCreate, { title:'Finish the launch email', to:'Bob@Test.com', item:{ kind:'chat', title:'Launch email', data:CHAT } });
ok(r.status === 200 && r.d.ok && /^h[a-z0-9]+$/.test(r.d.id), 'alice hands bob a chat', r);
const HID = r.d.id;
const stored = await W.DB.get(env, 'hoitem', HID);
ok(stored && stored.kind === 'chat' && stored.v === 1 && stored.from === 'alice@test.com' && stored.to === 'bob@test.com', 'stored once, version 1, between alice and bob', stored);
ok(stored.data.msgs.length === 2 && stored.data.msgs[0].id === 'm1', 'with its messages and their ids', stored && stored.data);
asUser = 'bob@test.com';
r = await call(W.handoffList, {});
ok(r.d.incoming[0].item && r.d.incoming[0].item.kind === 'chat' && r.d.incoming[0].item.title === 'Launch email', 'bob’s inbox line names the chat that came with it', r.d.incoming[0]);

section('Two people can open it; nobody else can tell it exists');
r = await call(W.handoffItemGet, { id: HID });
ok(r.status === 200 && r.d.item.data.msgs.length === 2 && r.d.item.v === 1, 'bob opens it', r.status);
asUser = 'alice@test.com';
r = await call(W.handoffItemGet, { id: HID });
ok(r.status === 200, 'alice opens it', r.status);
asUser = 'mallory@test.com';
r = await call(W.handoffItemGet, { id: HID });
const wrong = await call(W.handoffItemGet, { id: 'hzzzzzzzzzzzz' });
ok(r.status === 404 && wrong.status === 404 && JSON.stringify(r.d) === JSON.stringify(wrong.d), 'a stranger gets exactly what a wrong id gets', [r, wrong]);
r = await call(W.handoffItemPut, { id: HID, base: 1, data: CHAT });
ok(r.status === 404 && (await W.DB.get(env, 'hoitem', HID)).v === 1, 'and cannot write to it', r.status);
asUser = null;
r = await call(W.handoffItemGet, { id: HID });
ok(r.status === 401, 'signed out: 401', r.status);

section('A save lands on top of the version it saw, or not at all');
asUser = 'bob@test.com';
const BOB = { msgs: CHAT.msgs.concat({ id:'m3', r:'u', c:'Make it shorter' }) };
r = await call(W.handoffItemPut, { id: HID, base: 1, data: BOB });
ok(r.status === 200 && r.d.v === 2, 'bob saves version 2 on top of 1', r);
asUser = 'alice@test.com';
const ALICE = { msgs: CHAT.msgs.concat({ id:'m9', r:'u', c:'Add the date' }) };
r = await call(W.handoffItemPut, { id: HID, base: 1, data: ALICE });
ok(r.status === 409 && r.d.error === 'stale' && r.d.item.v === 2 && r.d.item.data.msgs.some(m => m.id === 'm3'), 'alice, still on 1, is refused and handed bob’s version', r);
const after = await W.DB.get(env, 'hoitem', HID);
ok(after.v === 2 && after.data.msgs.some(m => m.id === 'm3') && !after.data.msgs.some(m => m.id === 'm9'), 'bob’s work is not erased by the stale save', after.data.msgs.map(m => m.id));
r = await call(W.handoffItemPut, { id: HID, base: 2, data: { msgs: BOB.msgs.concat(ALICE.msgs[2]) } });
ok(r.status === 200 && r.d.v === 3, 'merged on top of 2, alice saves 3', r);
r = await call(W.handoffItemGet, { id: HID });
ok(r.d.item.data.msgs.map(m => m.id).join(',') === 'm1,m2,m3,m9' && r.d.item.by === 'alice@test.com', 'both people’s messages, in order', r.d.item.data.msgs.map(m => m.id));

section('What was sent is still there after both of them changed it (Build 26 audit A100)');
{
  const ids = (x) => x.d.item && x.d.item.data.msgs.map(m => m.id).join();
  let s = await call(W.handoffItemGet, { id: HID, as: 'sent' });
  ok(s.status === 200 && ids(s) === 'm1,m2' && s.d.item.v === 1 && s.d.item.asSent === true && s.d.item.at === stored.at, 'two versions later, the one alice sent, with when', s.d.item);
  asUser = 'bob@test.com'; s = await call(W.handoffItemGet, { id: HID, as: 'sent' });
  ok(ids(s) === 'm1,m2', 'bob, who was sent it, can read it too');
  asUser = 'mallory@test.com'; s = await call(W.handoffItemGet, { id: HID, as: 'sent' });
  ok(s.status === 404 && s.d.error === 'not_found', 'and nobody else');
  asUser = 'alice@test.com'; s = await call(W.handoffItemGet, { id: HID });
  ok(!('sent' in s.d.item) && ids(s) === 'm1,m2,m3,m9', 'opening it normally still opens the latest, and does not carry a second copy', Object.keys(s.d.item));
  const fresh = (await call(W.handoffCreate, { title:'Untouched', to:'bob@test.com', item:{ kind:'chat', title:'U', data:CHAT } })).d.id;
  s = await call(W.handoffItemGet, { id: fresh, as: 'sent' });
  ok(s.status === 200 && ids(s) === 'm1,m2', 'one nobody changed yet is what was sent');
  /* Changed before this was kept: said, not guessed. */
  const old = await W.DB.get(env, 'hoitem', fresh); old.v = 4; await W.DB.put(env, 'hoitem', fresh, old);
  s = await call(W.handoffItemGet, { id: fresh, as: 'sent' });
  ok(s.status === 404 && s.d.error === 'not_kept' && /only the latest version is left/.test(s.d.message), 'one changed before AMV kept it says so', s.d);
}

section('The shape and the size are checked before anything is delivered');
/* Writes nobody waits for (an audit line) from the calls above can land at
   any time; under a loaded gate one landed between the two counts below and
   read as "a refused handoff stored something". Counted once the store is
   still, and any new key is named, so a real leak says what it was. */
const settle = async () => { let n = -1; while (n !== store.size) { n = store.size; await new Promise(x => setTimeout(x, 60)); } };
await settle();
const before = store.size, keysBefore = new Set(store.keys());
r = await call(W.handoffCreate, { title:'x', to:'bob@test.com', item:{ kind:'spreadsheet', data:{ state:{} } } });
ok(r.status === 400 && r.d.error === 'bad_item', 'an unknown kind is refused', r);
r = await call(W.handoffCreate, { title:'x', to:'bob@test.com', item:{ kind:'chat', data:{ msgs:[] } } });
ok(r.status === 400, 'a chat with no messages is refused', r.status);
r = await call(W.handoffCreate, { title:'x', to:'bob@test.com', item:{ kind:'studio', data:{ state:{ html:'x'.repeat(950000) } } } });
ok(r.status === 413 && /too large/i.test(r.d.message), 'work over the limit is refused, saying so', r.d.message);
await settle();
const added = [...store.keys()].filter(k => !keysBefore.has(k));
ok(store.size === before && !added.length, 'and none of those delivered or stored anything', added);
r = await call(W.handoffItemPut, { id: HID, base: 3, data: { state:{} } });
ok(r.status === 400 && (await W.DB.get(env, 'hoitem', HID)).v === 3, 'a save cannot change a chat into something else', r.status);
r = await call(W.handoffCreate, { title:'Just a note', context:'no work attached', to:'bob@test.com' });
ok(r.status === 200 && !(await W.DB.get(env, 'hoitem', r.d.id)), 'a handoff with no work still works, and stores no item', r.status);

section('Erasure removes it; the export returns it');
ok(/'handoff:', 'hoitem:'/.test(src), 'it is in the backup', '');
const erase = src.slice(src.indexOf('async function _eraseAccount'));
ok(/DB\.get\(env, 'handoff', email\)[\s\S]{0,400}DB\.del\(env, 'hoitem', hid\)/.test(erase), 'erasure walks the person’s handoffs and deletes each shared item', '');
ok(/records\.hoitem = items/.test(src), 'and the data export includes them', '');

section('Send again after a lost answer is the same handoff, never a second (Build 21 audit AMV21-92)');
{
  asUser = 'carol@test.com';
  const body = { title:'Quarterly numbers', to:'dan@test.com', key:'hk92retry0001', item:{ kind:'chat', title:'Numbers', data:CHAT } };
  const first = await call(W.handoffCreate, body);
  /* The answer to the first try never reached the page; it tries again. */
  const again = await call(W.handoffCreate, body);
  const inbox = (await W.DB.get(env, 'handoff', 'dan@test.com')).incoming.filter(e => e.title === 'Quarterly numbers');
  ok(first.d.ok && again.d.ok && again.d.duplicate === true && again.d.id === first.d.id, 'the retry is told the handoff that arrived, by its id', { first: first.d, again: again.d });
  ok(inbox.length === 1, 'dan has it once', inbox.length);
  /* Two retries racing each other - against a store whose record lock is
     real (a claim one holder at a time, as the lock object gives). */
  {
    const m2 = new Map(); let q = Promise.resolve();
    const serial = (fn) => { const p = q.then(fn); q = p.catch(() => {}); return p; };
    const slow = () => new Promise(r => setTimeout(r, 2));
    const env2 = { AMV_KV: {
        async get(k){ await slow(); return m2.has(k) ? m2.get(k) : null; }, async put(k, v){ await slow(); m2.set(k, v); },
        async delete(k){ await slow(); m2.delete(k); },
        async list({ prefix }){ return { keys:[...m2.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete:true }; } },
      AMV_COUNTER: withAuthOps({ idFromName: (n) => n, get: (n) => ({ fetch(_u, init){ return serial(async () => {
        const b = JSON.parse(init.body);
        if (b.op === 'claim') { if (m2.has('lk:' + n)) return new Response(JSON.stringify({ claimed:false })); m2.set('lk:' + n, 1); return new Response(JSON.stringify({ claimed:true, owner:'o' + Math.random() })); }
        if (b.op === 'release') { m2.delete('lk:' + n); return new Response(JSON.stringify({ released:true })); }
        return new Response(JSON.stringify({ allowed:true, value:0 }));
      }); } }) }) };
    const call2 = async (b) => { const r = await W.handoffCreate(new Request('https://api.amv.dev/x', { method:'POST', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify(b) }), env2); return { status: r.status, d: await r.json() }; };
    const race = { ...body, title:'Board pack', key:'hk92race00001' };
    const [a, b] = await Promise.all([call2(race), call2(race)]);
    const inbox2 = ((await W.DB.get(env2, 'handoff', 'dan@test.com')) || { incoming: [] }).incoming.filter(e => e.title === 'Board pack');
    ok(a.d.ok && b.d.ok && a.d.id === b.d.id && inbox2.length === 1 && (a.d.duplicate || b.d.duplicate), 'two tries at once still make one handoff, and both are told its id', { a: a.d, b: b.d, n: inbox2.length });
    const items = [];
    for (const k of m2.keys()) { if (/hoitem/.test(k)) { const v = await W.DB.get(env2, 'hoitem', k.split(':').pop()).catch(() => null); if (v && v.title === 'Numbers') items.push(k); } }
    ok(items.length === 1, 'and one copy of its work is kept', [...m2.keys()].filter(k => /hoitem/.test(k)));
  }
  /* A new send with a new key is a new handoff; the same key from somebody else is theirs. */
  const other = await call(W.handoffCreate, { ...body, key:'hk92another01' });
  asUser = 'erin@test.com';
  const erin = await call(W.handoffCreate, { ...body, title:'Erin numbers' });
  const inbox3 = (await W.DB.get(env, 'handoff', 'dan@test.com')).incoming;
  ok(other.d.id !== first.d.id && !other.d.duplicate && erin.d.id !== first.d.id && !erin.d.duplicate && inbox3.filter(e => e.title === 'Quarterly numbers').length === 2,
     'a different send is its own handoff, and another sender’s key is never matched to carol’s', { other: other.d, erin: erin.d });
}

report();
done();
