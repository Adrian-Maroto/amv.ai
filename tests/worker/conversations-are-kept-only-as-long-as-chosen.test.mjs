/* CONVERSATIONS ARE KEPT ONLY AS LONG AS CHOSEN (Oct 31 audit, item 108;
   src/worker/34a-retention.js).

   Through the Worker's own routes:
     - a person chooses 30 days: a push keeps what is recent, drops what is
       older by its last change, and keeps what has no date;
     - a device still holding an old conversation cannot put it back;
     - a pull never hands out anything older, even before the stored copy is
       trimmed, and says the period so the app trims its own copy;
     - a team's period applies to every member, the shorter of the two wins,
       and only an owner or admin can set it;
     - a bad period is refused;
     - the nightly sweep trims people who never come back, team members
       included, and leaves no address behind for an erased account. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'retention.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { DB, runRetentionSweep, _retentionDefer };\n');
const W = await import(harness + '?t=' + Date.now());
globalThis.fetch = async () => new Response('{}', { status: 200 });

const m = new Map(), vals = new Map();
const env = {
  JWT_SECRET: 'j'.repeat(40), APP_URL: 'https://amv.test',
  AMV_KV: { async get(k){ return m.has(k) ? m.get(k) : null; }, async put(k, v){ m.set(k, v); }, async delete(k){ m.delete(k); },
    async list({ prefix, cursor, limit } = {}){ const all = [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).sort(); const start = cursor ? +cursor : 0; const n = limit || 1000;
      const page = all.slice(start, start + n); const end = start + n >= all.length; return { keys: page.map(name => ({ name })), list_complete: end, cursor: end ? undefined : String(start + n) }; } },
  AMV_COUNTER: withAuthOps({ idFromName: n => n, get: n => ({ async fetch(_u, init){
    const b = JSON.parse(init.body || '{}'); const cur = vals.get(n) || 0; const r = (o) => new Response(JSON.stringify(o));
    if (b.op === 'clear') return r({ ok: true });
    if (b.op === 'claim'){ if (vals.get('c:' + n)) return r({ claimed: false }); vals.set('c:' + n, 1); return r({ claimed: true, owner: n }); }
    if (b.op === 'release'){ vals.delete('c:' + n); return r({ ok: true }); }
    if (b.op === 'incr'){ vals.set(n, cur + Number(b.amount || 0)); return r({ value: vals.get(n) }); }
    if (b.op === 'get') return r({ value: cur });
    return r({ allowed: true, value: cur, count: 1 });
  } }) }),
};
const ctx = { waitUntil(){}, passThroughOnException(){} };
let ip = 1;
const call = async (path, body, tok) => {
  const r = await W.default.fetch(new Request('https://api.amv.test' + path, { method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.3.' + (ip++ % 200 + 1), ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
    body: JSON.stringify(body || {}) }), env, ctx);
  return { status: r.status, d: await r.json().catch(() => ({})) };
};
async function account(email, plan) {
  const tok = (await call('/auth/signup', { email, name: 'T', password: 'A-real-Passw0rd! long' })).d.token;
  if (plan) await W.DB.put(env, 'ent', email, { plan, updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' });
  return tok;
}
const DAY = 86400000, now = Date.now();
const conv = (id, ageDays, extra) => ({ id, title: id, msgs: [{ role: 'user', content: 'hi' }], created: now - 400 * DAY, ...(ageDays == null ? {} : { updated: now - ageDays * DAY }), ...(extra || {}) });
const ids = (list) => (list || []).map(x => x.id).sort().join(',');
const stored = (email) => JSON.parse(m.get('data:' + email) || '{}');

const ana = await account('ana@example.com');

/* A stored copy put there directly - as one written before revisions were
   committed (Nov 3 audit STATE-007): no commit, so it is read as it is. */
const plant = (email, obj) => { env.AMV_COUNTER._objects.delete('rc|rev:data:' + email); m.set('data:' + email, JSON.stringify(obj)); };

section('With no period chosen, nothing is removed');
{
  const p = await call('/sync/push', { data: { convs: [conv('old', 400), conv('new', 1)] }, baseRev: 0 }, ana);
  ok(p.status === 200 && p.d.retention === null, 'the push says there is no period', p.d);
  ok(ids(stored('ana@example.com').convs) === 'new,old', 'both conversations are kept');
}

section('A person chooses 30 days: old goes, recent and undated stay');
{
  const bad = await call('/account/retention', { days: 45 }, ana);
  ok(bad.status === 400 && bad.d.code === 'bad_request', 'a period that is not offered is refused', bad.d);
  const set = await call('/account/retention', { days: 30 }, ana);
  ok(set.status === 200 && set.d.days === 30 && set.d.by === 'you', 'the choice is saved and answered', set.d);
  const rev = stored('ana@example.com')._rev;
  const undated = { id: 'undated', title: 'x', msgs: [] };
  const p = await call('/sync/push', { data: { convs: [conv('old', 400), conv('new', 1), conv('edge', 29), undated], sessions: [conv('s-old', 60), conv('s-new', 2)] }, baseRev: rev }, ana);
  const s = stored('ana@example.com');
  ok(ids(s.convs) === 'edge,new,undated', 'the stored record keeps the recent and the undated, and drops the old', ids(s.convs));
  ok(ids(s.sessions) === 's-new', 'Dev and Lab sessions follow the same rule', ids(s.sessions));
  ok(p.d.retention && p.d.retention.days === 30 && p.d.merged === true, 'the push says the period and tells the app to pull', p.d);
}

section('A device still holding an old conversation cannot put it back');
{
  const p = await call('/sync/push', { data: { convs: [conv('old', 400), conv('older', 90)] }, baseRev: 0 }, ana);
  ok(p.status === 200 && !stored('ana@example.com').convs.some(c => c.id === 'old' || c.id === 'older'), 'a stale device’s old conversations are dropped again');
}

section('A pull never hands out anything older, even before the stored copy is trimmed');
{
  const s = stored('ana@example.com'); s.convs.push(conv('planted', 200)); plant('ana@example.com', s);
  const p = await call('/sync/pull', {}, ana);
  ok(p.status === 200 && !p.d.data.convs.some(c => c.id === 'planted'), 'the old one is not in the answer');
  ok(p.d.retention && p.d.retention.days === 30 && p.d.retention.by === 'you', 'and the answer carries the period for the app');
}

section('A team’s period applies to every member, and the shorter one wins');
{
  const owner = await account('owner-r@example.com', 'elite');
  const bo = await account('bo@example.com');
  const made = (await call('/team/create', { name: 'Acme' }, owner)).d;
  const inv = (await call('/team/invite', { email: 'bo@example.com', role: 'member' }, owner)).d;
  ok((await call('/team/join', { token: inv.inviteToken }, bo)).d.ok, 'a member joins');
  const no = await call('/team/policy', { retentionDays: 90 }, bo);
  ok(no.status === 403, 'a member cannot set the team’s period', no.status);
  ok((await call('/team/policy', { retentionDays: 45 }, owner)).status === 400, 'a period that is not offered is refused');
  const set = await call('/team/policy', { retentionDays: 90 }, owner);
  ok(set.status === 200 && set.d.retentionDays === 90, 'the owner sets 90 days', set.d);
  ok(m.has('retainteam:' + made.team.id), 'and the nightly sweep can find the team');
  let r = (await call('/account/retention', {}, bo)).d;
  ok(r.days === 90 && r.by === 'team', 'a member with no choice of their own gets the team’s', r);
  await call('/account/retention', { days: 30 }, bo);
  r = (await call('/account/retention', {}, bo)).d;
  ok(r.days === 30 && r.by === 'you', 'a member can go shorter', r);
  await call('/account/retention', { days: 365 }, bo);
  r = (await call('/account/retention', {}, bo)).d;
  ok(r.days === 90 && r.by === 'team', 'but never longer than the team', r);
  const p = await call('/sync/push', { data: { convs: [conv('b-old', 120), conv('b-new', 5)] }, baseRev: 0 }, bo);
  ok(ids(stored('bo@example.com').convs) === 'b-new', 'the member’s push is trimmed to the team’s period', ids(stored('bo@example.com').convs));
  const log = JSON.parse(m.get('teamlog:' + made.team.id));
  ok(log.some(e => e.action === 'retention_changed' && e.days === 90), 'and the change is in the team’s activity');
}

section('The nightly sweep trims people who never come back');
{
  plant('ana@example.com', { _rev: 50, convs: [conv('a-gone', 100), conv('a-stays', 3)] });
  plant('bo@example.com', { _rev: 50, convs: [conv('b-gone', 100), conv('b-stays', 3)] });
  m.set('retainidx:ghost@example.com', '1');
  const r = await W.runRetentionSweep(env, now);
  ok(r.done && r.trimmed === 2, 'one conversation each, for the person and for the team member', r);
  ok(ids(stored('ana@example.com').convs) === 'a-stays' && ids(stored('bo@example.com').convs) === 'b-stays', 'what is recent stays');
  ok(!m.has('retainidx:ghost@example.com'), 'an erased account leaves no address behind in the index');
  const again = await W.runRetentionSweep(env, now);
  ok(again.ran === false, 'and the night’s run is not repeated');
}

section('A trim working from an older copy never overwrites a sync that landed meanwhile (Nov 1 audit STATE-001)');
{
  /* The sweep reads the record... */
  const read = JSON.parse(m.get('data:ana@example.com'));
  const rev = read._rev;
  /* ...a device pushes new work in between... */
  const p = await call('/sync/push', { data: { convs: [conv('just-written', 0)] }, baseRev: rev }, ana);
  ok(p.status === 200 && p.d.rev === rev + 1, 'the device\u2019s push lands', p.d);
  /* ...and the sweep writes its trimmed, older copy. */
  read.convs = []; read._rev = rev + 1;
  const res = await W.DB.putIfRev(env, 'data', 'ana@example.com', read, rev);
  ok(res.ok === false && res.guarded === true, 'the stale write is refused, and the refusal is a real guard', res);
  ok(stored('ana@example.com').convs.some(c => c.id === 'just-written'), 'the conversation the device just wrote is still there');
}

section('Choosing to keep everything again takes the person out of the sweep');
{
  const r = await call('/account/retention', { days: null }, ana);
  ok(r.d.days === null && !m.has('retainidx:ana@example.com'), 'no period, and no index entry', r.d);
}

section('One retention sweep at a time (Nov 1 audit STATE-003)');
{
  vals.set('c:lease:retention-sweep', 1);
  const busy = await W.runRetentionSweep(env, Date.now() + 9 * 86400000);
  ok(busy.busy === true && busy.ran === false, 'a sweep that finds another running does nothing', busy);
  vals.delete('c:lease:retention-sweep');
  const ran = await W.runRetentionSweep(env, Date.now() + 9 * 86400000);
  ok(!ran.busy && !vals.get('c:lease:retention-sweep'), 'with the lease free it runs, and gives the lease back', ran);
}

section('A busy account is not counted as done: it waits, then only what is old goes (Build 21 audit AMV21-12)');
{
  const day = now + 20 * DAY;
  const di = await account('di@example.com');
  await call('/account/retention', { days: 30 }, di);
  plant('di@example.com', { _rev: 70, convs: [conv('a2-gone', 100), conv('a2-stays', 3)] });
  const realPut = W.DB.putIfRev;
  W.DB.putIfRev = async (e, kind, id, ...rest) => (kind === 'data' && id === 'di@example.com') ? { ok: false, conflict: true } : realPut.call(W.DB, e, kind, id, ...rest);
  let r;
  try { r = await W.runRetentionSweep(env, day); } finally { W.DB.putIfRev = realPut; }
  ok(r.ran && r.done === false && r.deferred >= 1, 'two lost races leave the sweep not done, with the account deferred', r);
  const st = JSON.parse(m.get('retainrun:' + new Date(day).toISOString().slice(0, 10)));
  ok(st.retry.some(x => x.e === 'di@example.com'), 'the deferral is stored with the sweep before it moves on', st.retry);
  const counted = r.accounts;
  ok(ids(stored('di@example.com').convs) === 'a2-gone,a2-stays', 'nothing was removed while busy');
  /* Something new lands before the next try. */
  const cur = stored('di@example.com'); cur.convs.push(conv('a2-fresh', 0)); plant('di@example.com', cur);
  const r2 = await W.runRetentionSweep(env, day);
  ok(r2.done === true && r2.deferred === 0, 'the next slice finishes it', r2);
  ok(ids(stored('di@example.com').convs) === 'a2-fresh,a2-stays', 'only the old conversation went; what arrived meanwhile stayed', ids(stored('di@example.com').convs));
  ok(r2.accounts === counted + 1, 'and the account is counted once, when it was resolved', [counted, r2.accounts]);
}

section('A team rule is never dropped because a lookup failed (Build 21 audit AMV21-13)');
{
  const day = now + 40 * DAY;
  /* bo chose 365 days; the team says 90. */
  plant('bo@example.com', { _rev: 80, convs: [conv('b3-120', 120), conv('b3-5', 5)] });
  const realGet = env.AMV_KV.get;
  env.AMV_KV.get = async (k) => { if (k === 'userteam:bo@example.com') throw new Error('KV GET failed: 503'); return realGet(k); };
  let r;
  try { r = await W.runRetentionSweep(env, day); } finally { env.AMV_KV.get = realGet; }
  ok(ids(stored('bo@example.com').convs) === 'b3-120,b3-5', 'with the team unreadable, the longer personal period is NOT applied as if there were no team rule', ids(stored('bo@example.com').convs));
  ok(r.done === false && r.deferred >= 1, 'the member is deferred and the sweep is not complete', r);
  const r2 = await W.runRetentionSweep(env, day);
  ok(r2.done === true && ids(stored('bo@example.com').convs) === 'b3-5', 'once it can be read, the team\'s 90 days apply', [r2, ids(stored('bo@example.com').convs)]);
}

section('The team pass judges a member by the team record it just read (AMV21-13)');
{
  const day = now + 60 * DAY;
  /* cy has no choice of their own: reached only through the team pass. */
  const owner2 = await account('owner-t@example.com', 'elite');
  const cy = await account('cy@example.com');
  await call('/team/create', { name: 'Beta' }, owner2);
  const inv = (await call('/team/invite', { email: 'cy@example.com', role: 'member' }, owner2)).d;
  await call('/team/join', { token: inv.inviteToken }, cy);
  await call('/team/policy', { retentionDays: 30 }, owner2);
  plant('cy@example.com', { _rev: 5, convs: [conv('c-60', 60), conv('c-2', 2)] });
  const realGet = env.AMV_KV.get;
  env.AMV_KV.get = async (k) => { if (k === 'userteam:cy@example.com') throw new Error('KV GET failed: 503'); return realGet(k); };
  let r;
  try { r = await W.runRetentionSweep(env, day); } finally { env.AMV_KV.get = realGet; }
  ok(ids(stored('cy@example.com').convs) === 'c-2', 'a failing membership lookup does not matter: the team\'s 30 days apply', [r, ids(stored('cy@example.com').convs)]);
}

section('A read or write that throws defers the account; it never reads as nothing to remove (AMV21-12)');
{
  const day = now + 80 * DAY;
  plant('di@example.com', { _rev: 90, convs: [conv('d-old', 200), conv('d-new', 1)] });
  const realGet = W.DB.get;
  W.DB.get = async (e, kind, id, ...rest) => (kind === 'data' && id === 'di@example.com') ? Promise.reject(new Error('KV GET failed: 503')) : realGet.call(W.DB, e, kind, id, ...rest);
  let r;
  try { r = await W.runRetentionSweep(env, day); } finally { W.DB.get = realGet; }
  ok(r.done === false && r.deferred >= 1 && ids(stored('di@example.com').convs) === 'd-new,d-old', 'an unreadable record is deferred, untouched', r);
  const realPut = W.DB.putIfRev;
  W.DB.putIfRev = async (e, kind, id, ...rest) => (kind === 'data' && id === 'di@example.com') ? Promise.reject(new Error('KV PUT failed: 503')) : realPut.call(W.DB, e, kind, id, ...rest);
  try { r = await W.runRetentionSweep(env, day); } finally { W.DB.putIfRev = realPut; }
  ok(r.done === false && r.deferred >= 1, 'a write that throws is deferred too, not counted as done', r);
  r = await W.runRetentionSweep(env, day);
  ok(r.done === true && ids(stored('di@example.com').convs) === 'd-new', 'and the next slice trims it', [r, ids(stored('di@example.com').convs)]);
}

section('A team member deferred in the team pass is retried under the team rule it was read with (AMV21-13)');
{
  const day = now + 100 * DAY;
  plant('cy@example.com', { _rev: 9, convs: [conv('c2-60', 60), conv('c2-1', 1)] });
  const realPut = W.DB.putIfRev, realGet = env.AMV_KV.get;
  /* The membership index cannot be read either: the member is handled with the team's rule. */
  env.AMV_KV.get = async (k) => { if (k === 'retainidx:cy@example.com' || k === 'userteam:cy@example.com') throw new Error('KV GET failed: 503'); return realGet(k); };
  W.DB.putIfRev = async (e, kind, id, ...rest) => (kind === 'data' && id === 'cy@example.com') ? { ok: false, conflict: true } : realPut.call(W.DB, e, kind, id, ...rest);
  let r;
  try { r = await W.runRetentionSweep(env, day); } finally { W.DB.putIfRev = realPut; }
  const st = JSON.parse(m.get('retainrun:' + new Date(day).toISOString().slice(0, 10)));
  ok(r.done === false && st.retry.some(x => x.e === 'cy@example.com' && x.t === 30), 'the deferral carries the team period it was judged by', st.retry);
  /* Still no membership lookup: the retry works from the stored period alone. */
  try { r = await W.runRetentionSweep(env, day); } finally { env.AMV_KV.get = realGet; }
  ok(r.done === true && ids(stored('cy@example.com').convs) === 'c2-1', 'the retry applies the team\'s 30 days with no second lookup', [r, ids(stored('cy@example.com').convs)]);
}

section('A stored sweep state without a retry list, and a retry list that is full');
{
  const day = now + 120 * DAY, key = 'retainrun:' + new Date(day).toISOString().slice(0, 10);
  m.set(key, JSON.stringify({ people: null, teams: null, done: false, trimmed: 0, accounts: 0 }));
  const r = await W.runRetentionSweep(env, day);
  ok(r.ran === true && r.done === true && r.deferred === 0, 'an older state with no retry list still runs to the end', r);
  const st = { retry: [] };
  W._retentionDefer(st, 'a@example.com', { teamDays: 30 }); W._retentionDefer(st, 'a@example.com', null);
  ok(st.retry.length === 1 && st.retry[0].t === 30, 'an account is listed once', st.retry);
  st.retry = Array.from({ length: 2000 }, (_, i) => ({ e: 'x' + i }));
  W._retentionDefer(st, 'late@example.com', null);
  ok(st.retry.length === 2000 && st.overflow === 1, 'past the cap it is counted as overflow, never grown without bound', [st.retry.length, st.overflow]);
}

report();
done();
