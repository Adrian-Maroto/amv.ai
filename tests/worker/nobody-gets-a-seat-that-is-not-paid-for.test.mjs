/* NOBODY GETS A SEAT THAT IS NOT PAID FOR, AND NOBODY LOSES ONE THAT IS (owner,
   Dec 22: "what if two people accept a seat at the same time and it is the last
   one ... what if somebody is out of seats but they somehow manage to send
   another ... what if they hack it so they have eight seats?").

   It is a known attack: a race past a seat or invitation limit was reported
   against Krisp and Keybase, and in JetBrains Hub (CVE-2025-64681), each time
   because counting and seating were two steps. So this drives the real routes,
   through all four ways into a team, with every read and write made slow at
   random, many people at once - and then tries to cheat the number itself. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url)), ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'seat-attacks.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + `
export { DB, issueTokens, _billingSubjectOf, _monthlyCeilingUSD, _teamAddMember, _scimAdd, _seatsView, _seatsLeft, _teamSeated, _setUserTeam, _teamSeatLimit, _teamPlan, _allowanceUsedSay };
`);
const W = await import(harness + '?t=' + Date.now());
globalThis.fetch = async () => new Response('{}', { status: 200 });
{ const l = console.log; console.log = (...a) => { if (!/^AUDIT/.test(String(a[0]))) l(...a); }; }

/* The same storm every time: a failure can be run again. */
let seed = 20261222; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
let slow = 0; const lag = () => slow ? new Promise(r => setTimeout(r, rnd() * slow)) : null;

const m = new Map(), vals = new Map();
const env = { JWT_SECRET: 'j', ADMIN_TOKEN: 'a', APP_URL: 'https://amv.test',
  AMV_KV: { async get(k) { await lag(); return m.has(k) ? m.get(k) : null; }, async put(k, v) { await lag(); if (env.breakPut && env.breakPut(k)) throw new Error('storage is down'); m.set(k, v); }, async delete(k) { await lag(); m.delete(k); },
    async list({ prefix } = {}) { return { keys: [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
  AMV_COUNTER: withAuthOps({ idFromName: n => n, get: n => ({ async fetch(_u, init) {
    await lag(); const b = JSON.parse(init.body || '{}'), cur = vals.get(n) || 0, r = (o) => new Response(JSON.stringify(o));
    if (b.op === 'incr') { vals.set(n, cur + Number(b.amount || 0)); return r({ value: vals.get(n) }); }
    if (b.op === 'get') return r({ value: cur });
    if (b.op === 'clear') { vals.delete(n); return r({ ok: true }); }
    return r({ allowed: true, value: cur, count: 1 }); } }) }) };
const ctx = { waitUntil(p) { Promise.resolve(p).catch(() => {}); }, passThroughOnException() {} };
let ip = 1;
const call = async (path, body, tok) => { ip++; const r = await W.default.fetch(new Request('https://api.amv.test' + path, { method: 'POST',
  headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.' + (ip >> 8) % 250 + '.' + ip % 250 + '.7', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body || {}) }), env, ctx);
  return { status: r.status, d: await r.json().catch(() => ({})) }; };
const at = (n) => n + '@kaffa.example', T = {};
async function person(n, plan) {
  await W.DB.put(env, 'acct', at(n), { email: at(n), name: n, provider: 'email', pwHash: 'h', salt: 's', createdAt: Date.now(), emailVerifiedAt: Date.now() });
  if (plan) await W.DB.put(env, 'ent', at(n), Object.assign({ updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' }, plan));
  return (T[n] = (await W.issueTokens(env, at(n), n)).token);
}
/* A team of `seats`, its owner, and `n` people already in it. */
let made = 0;
async function team(seats, n = 0, plan = { plan: 'team', custom: { seats } }) {
  const o = 'o' + (++made); await person(o, plan); const t = (await call('/team/create', { name: 'Kaffa ' + made }, T[o])).d.team;
  const me = { o, id: t.id, rec: () => W.DB.get(env, 'team', t.id), get: async (who = o) => (await call('/team/get', {}, T[who])).d.team,
    invite: async (who, role, by = o) => { const r = await call('/team/invite', { email: at(who), role }, T[by]); if (r.d.inviteToken) tokens[t.id + who] = r.d.inviteToken; return r; },
    accept: (who) => call('/team/join', { token: tokens[t.id + who] }, T[who]),
    who: async () => (await me.rec()).members.map(x => x.email.split('@')[0]),
    link: async () => { await W.DB.put(env, 'team', t.id, Object.assign(await me.rec(), { joinDomain: { domain: 'kaffa.example', verified: true }, sso: { domain: 'kaffa.example' } })); const r = await call('/team/joinlink', { action: 'create' }, T[o]); return r.d.token || (r.d.link || '').split('join=')[1] || r.d.joinToken; },
    use: (tok, who) => call('/team/joinlink/use', { token: tok }, T[who]) };
  for (let i = 0; i < n; i++) { const w = o + 'm' + i; await person(w); await me.invite(w); await me.accept(w); }
  return me;
}
const tokens = {};
const full = (r) => r.status === 402 && r.d.code === 'seat_limit';
/* What must be true of a team whatever has just happened to it. */
async function sound(t, seats) {
  const rec = await t.rec(), e = rec.members.map(x => x.email), bad = [];
  if (e.length > seats) bad.push(e.length + ' people in ' + seats + ' seats');
  if (new Set(e).size !== e.length) bad.push('somebody is in twice');
  for (const x of e) { if (m.get('userteam:' + x) !== t.id) bad.push(x + ' has no way in'); if ((await W.DB.get(env, 'ent', x) || {}).teamId !== t.id) bad.push(x + ' spends elsewhere'); }
  return bad;
}

section('Two people, one seat: whoever was invited has it, and nobody else can take it');
{
  const t = await team(3, 1); await person('zoe'); await person('max'); const link = await t.link();
  ok(typeof link === 'string' && link.length > 20, 'a join link for the whole company, beside the invitations', link);
  const a = await t.invite('zoe'); ok(a.status === 200 && a.d.seats.left === 0 && a.d.seats.invited === 1, 'the last seat is held for the person who was asked', a.d.seats);
  const b = await t.invite('max'); ok(full(b) && /Every seat is taken/.test(b.d.error), 'so a second person cannot be asked for it', b.d);
  const c = await t.use(link, 'max'); ok(full(c), 'and somebody with the link cannot take it either, though one chair is still empty', c.d);
  const z = await t.accept('zoe'); ok(z.d.ok && (await t.who()).includes('zoe') && (await sound(t, 3)).length === 0, 'the one who was asked sits down', z.d);
  const g = await t.get(); ok(g.seats.used === 3 && g.seats.left === 0 && g.turned.length === 1 && g.turned[0].email === at('max'), 'the owner sees who found no seat', g.turned);
  ok(!('turned' in await t.get('zoe')) && !('invites' in await t.get('zoe')), 'and only the people who can do something about it do', 1);
}

section('The last seat, and nobody was asked by name: one of them, never both');
{
  /* Twelve real races, then the same two doors one after the other, each way round: who wins a race is the
     machine's business, and a busy one gave all twelve to the same side (Dec 25). */
  slow = 3; let bad = []; const first = {};
  for (let i = 0; i < 14; i++) {
    const t = await team(3, 1), a = 'ra' + i, b = 'rb' + i; await person(a); await person(b); const link = await t.link(), rec = await t.rec();
    const byLink = () => t.use(link, a), other = i % 2 ? () => t.use(link, b) : () => W._scimAdd(env, rec, at(b)).then(r => ({ status: r.status || 200, d: r }));
    let x, y; if (i < 12) [x, y] = await Promise.all([byLink(), other()]); else if (i === 12) { x = await byLink(); y = await other(); } else { y = await other(); x = await byLink(); }
    const inA = !!x.d.ok, inB = !!y.d.ok, who = await t.who(); if (i > 11) first[i === 12 ? 'link' : 'other'] = inA ? 'link' : 'other';
    if (inA === inB) bad.push('both or neither: ' + JSON.stringify([x, y])); if (who.includes(a) !== inA || who.includes(b) !== inB) bad.push('told one thing, and it is another');
    if (m.get('userteam:' + at(inA ? b : a))) bad.push('the other was left half in'); bad.push(...await sound(t, 3));
  }
  ok(bad.length === 0, 'twelve races between a link and a link, a link and the company’s directory', bad.slice(0, 3)); slow = 0;
  ok(first.link === 'link' && first.other === 'other', 'whoever the server answers first', first);
}

section('Out of seats: another invitation cannot be sent, however it is tried');
{
  slow = 2; const t = await team(5, 3); const names = Array.from({ length: 24 }, (_, i) => 'q' + i); for (const n of names) await person(n);
  await call('/team/role', { email: at(t.o + 'm0'), role: 'admin' }, T[t.o]);
  const r = await Promise.all(names.map((n, i) => t.invite(n, 'member', i % 2 ? t.o : t.o + 'm0'))); slow = 0;
  const sent = names.filter((n, i) => r[i].status === 200);
  ok(sent.length === 1 && r.filter(full).length + r.filter(x => x.status === 503 || x.status === 429).length === 23, 'twenty-four at the same moment, by the owner and an admin, for one seat: one was sent', r.map(x => x.status).join());
  const g = await t.get(); ok(g.invites.filter(x => x.state === 'pending').length === 1 && [...m.keys()].filter(k => k.startsWith('invite:')).filter(k => JSON.parse(m.get(k)).teamId === t.id).length === 1, 'and no working link was left behind by the others', g.invites.length);
  const again = await t.invite(sent[0]); ok(again.status === 200 && again.d.seats.invited === 1, 'asking the same person again takes no second seat', again.d.seats);
  ok((await t.invite(t.o + 'm1')).d.code === 'already_member', 'somebody who is in already is not asked', 1);
  for (const bad of ['not an address', '@x.com', 'a@b', 'a b@c.com', 'x'.repeat(300) + '@c.com', '', null]) ok([400].includes((await call('/team/invite', { email: bad }, T[t.o])).status), 'nor is ' + JSON.stringify(String(bad).slice(0, 20)), 1);
  ok((await call('/team/invite', { email: at('q1'), role: 'owner' }, T[t.o + 'm1'])).status === 403, 'nor by somebody who may not invite', 1);
}

section('A seat comes back the moment nobody holds it');
{
  const t = await team(3, 1); for (const n of ['n1', 'n2', 'n3', 'n4']) await person(n);
  await t.invite('n1'); ok(full(await t.invite('n2')), 'held', 1);
  await call('/team/invite/decline', { token: tokens[t.id + 'n1'] }, T.n1); ok((await t.invite('n2')).status === 200, 'declined: the next person can be asked', 1);
  const id = (await t.get()).invites.find(r => r.email === at('n2')).id; const w = await call('/team/invite/revoke', { id }, T[t.o]); ok(w.d.seats.left === 1 && (await t.invite('n3')).status === 200, 'taken back', w.d.seats);
  const rec = await t.rec(); rec.invites.find(r => r.email === at('n3')).at -= 8 * 86400000; await W.DB.put(env, 'team', t.id, rec);
  ok((await t.invite('n4')).status === 200 && (await t.accept('n3')).d.code === 'invite_expired', 'a week without an answer: the seat is free, and the old link says it is over', 1);
  await t.accept('n4'); await call('/team/remove', { email: at('n4') }, T[t.o]); ok((await t.get()).seats.left === 1 && (await sound(t, 3)).length === 0, 'somebody removed', 1);
  const l = await t.link(); await t.invite('n1'); const by = await t.use(l, 'n1'); const g = await t.get();
  ok(by.d.ok && g.seats.used === 3 && g.seats.invited === 0 && g.invites.find(r => r.email === at('n1')).state === 'accepted', 'asked by name and in by the link: one seat, not two', [by.d.ok, g.seats]);
}

section('A storm: eighty people, four doors, seats changing underneath');
{
  slow = 2; const t = await team(12, 2), link = await t.link(), asked = Array.from({ length: 5 }, (_, i) => 'ask' + i), open = Array.from({ length: 60 }, (_, i) => 'open' + i), dir = Array.from({ length: 15 }, (_, i) => 'dir' + i);
  for (const n of [...asked, ...open, ...dir]) await person(n); for (const n of asked) ok((await t.invite(n)).status === 200, n + ' is asked', 1);
  const rec = await t.rec(), say = {}, over = []; let on = true;
  const watch = (async () => { while (on) { const c = (await t.rec()).members.length; if (c > 12) over.push(c); await new Promise(r => setTimeout(r, 1)); } })();
  const later = (f) => new Promise(r => setTimeout(r, rnd() * 120)).then(f), retry = async (f) => { let r; for (let i = 0; i < 12; i++) { r = await f(); if (r.status !== 503 && r.status !== 429 && r.d.code !== 'in_progress') break; await new Promise(z => setTimeout(z, 20 + rnd() * 60)); } return r; };
  await Promise.all([...open.map(n => later(async () => { say[n] = await retry(() => t.use(link, n)); })), ...dir.map(n => later(async () => { say[n] = await retry(() => W._scimAdd(env, rec, at(n)).then(r => ({ status: r.status || 200, d: r }))); })),
    ...asked.map(n => later(async () => { say[n] = await retry(() => t.accept(n)); }))]); on = false; await watch; slow = 0;
  const who = await t.who(), told = Object.keys(say).filter(n => say[n].d.ok);
  ok(over.length === 0 && who.length === 12, 'twelve seats: twelve people, and never a thirteenth, not for a moment', { over, now: who.length });
  ok(asked.every(n => say[n].d.ok && who.includes(n)), 'all five who were asked by name are in', asked.map(n => say[n].status));
  ok(told.length === 9 && told.every(n => who.includes(n)) && Object.keys(say).filter(n => !say[n].d.ok).every(n => !who.includes(n)), 'everybody was told the truth about it', told.length);
  ok((await sound(t, 12)).length === 0 && open.concat(dir).filter(n => !who.includes(n)).every(n => !m.get('userteam:' + at(n))), 'and nobody was left half in', await sound(t, 12));
  const g = await t.get(); ok(g.turned.length > 0 && g.turned.length <= 20 && g.invites.every(r => r.state === 'accepted'), 'the owner has a short list of who found no seat', g.turned.length);
}

section('Eight people in seven seats, as if somebody had found a way');
{
  const t = await team(7, 6); const rec = await t.rec(); await person('eight'); rec.members.push({ email: at('eight'), role: 'member', joinedAt: Date.now() + 1000 }); await W.DB.put(env, 'team', t.id, rec); await W._setUserTeam(env, at('eight'), t.id); m.set('userteam:' + at('eight'), t.id);
  const s = await W._billingSubjectOf(env, at('eight')), o = await W._billingSubjectOf(env, at(t.o + 'm5'));
  ok(s.plan === 'free' && s.subject === at('eight') && s.seated === false && o.plan === 'team', 'the eighth has no seat: their own plan, their own allowance', s);
  ok(W._monthlyCeilingUSD({ plan: o.plan, customCfg: o.customCfg }) === W._monthlyCeilingUSD({ plan: 'team', customCfg: { seats: 7 } }), 'and what the team may use is seven people’s', 1);
  const g = await t.get(); ok(g.seats.over === 1 && g.seats.left === 0 && g.members.find(x => x.email === at('eight')).seated === false && g.members.filter(x => x.seated).length === 7, 'the owner is told, by name', g.seats);
  await person('nine'); ok(full(await t.invite('nine')), 'and nobody else can be added', 1);
}

section('Cheating the number itself');
{
  const t = await team(3, 1), before = JSON.stringify((await t.rec()).customCfg);
  const eight = { seats: 8, limit: 8, max: 8, plan: 'ultra', customCfg: { seats: 8 }, custom: { seats: 8 }, team: { customCfg: { seats: 8 } }, members: [], email: at('zed'), name: 'x', data: { customCfg: { seats: 8 }, members: [1, 2, 3], __proto__: { seats: 8 } } };
  for (const path of ['/team/create', '/team/get', '/team/invite', '/team/data', '/team/policy', '/team/members', '/team/role', '/team/joinlink', '/team/share', '/team/presence', '/auth/profile', '/v1/billing/left', '/v1/data', '/team/seats']) await call(path, eight, T[t.o]);
  ok(JSON.stringify((await t.rec()).customCfg) === before && (await t.get()).seats.limit === 3 && (await W.DB.get(env, 'ent', at(t.o))).custom.seats === 3, 'eight written into every request the page makes: still three', (await t.get()).seats);
  for (const [who, name] of [[t.o + 'm0', 'a member'], ['zoe', 'somebody else']]) ok((await call('/team/seats', { seats: 8 }, T[who])).status === 403, name + ' cannot set it', 1);
  ok((await call('/team/seats', { seats: 8 })).status === 401 && (await call('/team/seats', { seats: 8 }, T[t.o])).status === 503, 'nor the owner, without the payment that goes with it', 1);
  const forged = await W.default.fetch(new Request('https://api.amv.test/v1/stripe/webhook', { method: 'POST', headers: { 'Stripe-Signature': 't=1,v1=00' }, body: JSON.stringify({ id: 'evt_x', type: 'customer.subscription.updated', data: { object: { metadata: { email: at(t.o) }, items: { data: [{ quantity: 8 }] } } } }) }), env, ctx);
  ok(forged.status === 400 && (await t.get()).seats.limit === 3, 'nor a payment message somebody made up', forged.status);
}

section('Going down to fewer: a seat that is ending is not given away');
{
  const t = await team(7, 3), end = Date.now() + 9 * 86400000, cut = async (to) => { const e = await W.DB.get(env, 'ent', at(t.o)), r = await t.rec(); e.custom = r.customCfg = { seats: 7, cut: { to, at: end } }; await W.DB.put(env, 'ent', at(t.o), e); await W.DB.put(env, 'team', t.id, r); };
  for (const n of ['g1', 'g2']) await person(n); await cut(5);
  const g = (await t.get()).seats; ok(g.limit === 7 && g.left === 1 && g.next.to === 5, 'seven seats today and five on the day: one more person, not three', g);
  ok((await t.invite('g1')).status === 200, 'the fifth can be asked', 1); const no = await t.invite('g2'); ok(full(no) && /going down to 5 seats/.test(no.d.error), 'a sixth cannot, and it says why', no.d.error);
  await t.accept('g1'); const r = await t.rec(); r.customCfg.cut.at = Date.now() - 1; await W.DB.put(env, 'team', t.id, r);
  const d = await t.get(); ok(d.seats.limit === 5 && d.seats.over === 0 && d.members.every(x => x.seated), 'on the day, everybody still has a seat', d.seats);
}

section('A plan that shrank: the people asked first come first');
{
  const t = await team(5, 1); for (const n of ['s1', 's2', 's3']) { await person(n); await t.invite(n); await new Promise(r => setTimeout(r, 3)); }
  const r = await t.rec(); r.customCfg = { seats: 4 }; await W.DB.put(env, 'team', t.id, r);
  const p3 = (await call('/team/invite/peek', { token: tokens[t.id + 's3'] }, T.s3)).d, p1 = (await call('/team/invite/peek', { token: tokens[t.id + 's1'] }, T.s1)).d; ok(p3.full === true && p1.full === false, 'each is told whether there is a seat for them', [p1.full, p3.full]);
  const third = await t.accept('s3'); ok(full(third) && (await t.accept('s2')).d.ok && (await t.accept('s1')).d.ok, 'two seats for three invitations: the first two asked, whoever presses first', third.d);
  const back = await t.rec(); back.customCfg = { seats: 5 }; await W.DB.put(env, 'team', t.id, back); ok((await t.accept('s3')).d.ok, 'and the third one’s invitation works as soon as there is a seat', 1);
}

section('One person, two teams');
{
  slow = 2; let bad = [];
  for (let i = 0; i < 6; i++) { const a = await team(3), b = await team(3), n = 'two' + i; await person(n); await a.invite(n); await b.invite(n);
    const r = await Promise.all([a.accept(n), b.accept(n)]), inA = (await a.who()).includes(n), inB = (await b.who()).includes(n);
    if (inA === inB) bad.push([r.map(x => x.d), inA, inB]); bad.push(...await sound(a, 3), ...await sound(b, 3)); }
  slow = 0; ok(bad.length === 0, 'accepted at the same moment: one team, and no seat left behind in the other', bad.slice(0, 2));
  const a = await team(3), b = await team(3); await person('duo'); await a.invite('duo'); await a.accept('duo'); await b.invite('duo'); const no = await b.accept('duo');
  ok(no.status === 409 && no.d.code === 'in_other_team' && (await b.get()).invites[0].state === 'pending', 'already in one: told to leave it first, and the invitation still works', no.d);
  const peek = async (t, who) => (await call('/team/invite/peek', { token: tokens[t.id + who] }, T[who])).d, seen = await peek(b, 'duo');
  ok(seen.refusal.code === 'in_other_team' && seen.full === false, 'and told with the question, before pressing Accept', seen);
  await call('/team/leave', {}, T.duo); ok((await peek(b, 'duo')).refusal === null && (await b.accept('duo')).d.ok && (await a.get()).seats.left === 2, 'after leaving, it does', 1);
  await a.invite(b.o); const boss = await a.accept(b.o); ok(boss.d.code === 'owns_other_team' && (await b.get()).name, 'somebody who runs a team never loses it to an invitation', boss.d);
}

section('A seat is a plan, and its holder is told so');
{
  const t = await team(3, 1), who = t.o + 'm0', told = async (n) => (await call('/v1/entitlement', {}, T[n])).d;
  const a = await told(who); ok(a.entitlement.plan === 'team' && a.entitlement.via === 'team' && a.entitlement.own === 'free' && a.renewal === null && a.billing === null, 'the team’s plan, that the team pays, and nothing of theirs to pay', a.entitlement);
  const b = await told(t.o); ok(b.entitlement.plan === 'team' && b.entitlement.via === '' && b.entitlement.own === 'team', 'the owner pays for it themselves', b.entitlement);
  await person('own', { plan: 'pro', subId: 'sub_own', lastEventSrc: 'stripe', renewsAt: Date.now() + 9 * 86400000 }); await t.invite('own'); await t.accept('own'); const c = await told('own');
  ok(c.entitlement.plan === 'team' && c.entitlement.via === 'team' && c.entitlement.own === 'pro' && c.renewal && c.renewal.renewsAt > Date.now(), 'somebody who had Pro is covered by the seat, and still told what they pay for', [c.entitlement, c.renewal]);
  const rec = await t.rec(); rec.customCfg = { seats: 1 }; await person('late'); rec.members.push({ email: at('late'), role: 'member', joinedAt: Date.now() + 5000 }); await W.DB.put(env, 'team', t.id, Object.assign(rec, { customCfg: { seats: 3 } })); await W._setUserTeam(env, at('late'), t.id);
  const d = await told('late'); ok(d.entitlement.plan === 'free' && d.entitlement.via === '', 'one person more than there are seats: their own plan, and it says so', d.entitlement);
  await call('/team/leave', {}, T[who]); const e = await told(who); ok(e.entitlement.plan === 'free' && e.entitlement.via === '', 'and after leaving, their own again', e.entitlement);
}

section('Nobody with a seat is sold a plan they could not use');
{
  /* It would be paid for every month and never once applied (_billingSubjectOf). */
  Object.assign(env, { STRIPE_SECRET_KEY: 'sk', STRIPE_PRICE_PRO: 'price_pro', STRIPE_PRICE_ELITE: 'price_el', STRIPE_PRICE_ULTRA: 'price_ul', STRIPE_PRICE_TEAM_SEAT: 'price_seat', PAYPAL_CLIENT_ID: 'c', PAYPAL_SECRET: 's', PAYPAL_PLAN_PRO: 'P-1', PAYPAL_PLAN_ULTRA: 'P-3' });
  const was = globalThis.fetch; let sent = [];
  globalThis.fetch = async (u) => { sent.push(String(u)); return new Response(JSON.stringify({ id: 'cs_1', url: 'https://checkout.stripe.com/c/1', access_token: 't', links: [{ rel: 'approve', href: 'https://www.paypal.com/x' }] }), { status: 200 }); };
  const grown = (n) => W.DB.put(env, 'consent', at(n), { birthYear: 1980 });
  const buy = async (n, plan, route = '/v1/stripe/checkout') => { sent = []; await grown(n); const r = await call(route, { plan, payment_method: 'pm_1' }, T[n]); return { status: r.status, code: r.d.code, say: r.d.error, sent: sent.length, url: r.d.url }; };
  const t = await team(3, 1), who = t.o + 'm0', no = (r) => r.status === 409 && r.code === 'covered' && r.sent === 0 && /paying for something you could not use/.test(r.say);
  for (const p of ['pro', 'elite', 'team']) { const r = await buy(who, p); ok(no(r) && /leave the team first/.test(r.say), p + ', in a seat: refused, and nothing is asked of the bank', r); }
  const card = await buy(who, 'pro', '/v1/subscribe'), pp = await buy(who, 'pro', '/v1/paypal/subscribe'); ok(no(card) && no(pp), 'whichever way it is paid', [card, pp]);
  const up = await buy(who, 'ultra'); ok(up.status === 200 && up.url && up.sent > 0, 'one that is bigger than the seat is theirs to buy', up);
  const own = await buy(t.o, 'pro'); ok(own.status === 200 && own.url, 'the owner may change to anything', own);
  await call('/team/leave', {}, T[who]); const out = await buy(who, 'pro'); ok(out.status === 200 && out.url, 'and so may somebody who has left', out);
  await person('kin'); await person('pay', { plan: 'family' }); await W.DB.put(env, 'fam', at('pay'), { parentEmail: at('pay'), members: [{ email: at('kin') }] }); await W.DB.put(env, 'ent', at('kin'), { plan: 'free', familyOf: at('pay') });
  const fam = await buy('kin', 'pro'), fam2 = await buy('kin', 'elite'), payer = await buy('pay', 'pro');
  ok(no(fam) && /leave the family group first/.test(fam.say) && fam2.status === 200 && payer.status === 200, 'the same in a family: not Pro, which it already is, but Elite - and its payer anything', [fam, fam2, payer]);
  globalThis.fetch = was;
}

section('A seat is told whose allowance ran out');
{
  const say = (u) => W._allowanceUsedSay(u);
  ok(/^Your team has used/.test(say({ email: 'a', billingSubject: 'team:t' })) && !/upgrade/i.test(say({ billingSubject: 'team:t' })) && /^Your family has used/.test(say({ billingSubject: 'family:p' })) && /upgrade for more/.test(say({ email: 'a', billingSubject: 'a' })), 'the team’s, the family’s, or their own', 1);
}

section('Taken out while their screen is open: told so, whatever it asks for');
{
  const t = await team(4, 2), who = t.o + 'm0'; await call('/team/role', { email: at(who), role: 'admin' }, T[t.o]); await call('/team/remove', { email: at(who) }, T[t.o]);
  const said = {}; for (const [path, body] of [['/team/presence', {}], ['/team/tasks', {}], ['/team/usage', {}], ['/team/invite', { email: 'x@y.com' }], ['/team/invite/revoke', { id: 'inv_1' }], ['/team/remove', { email: at(t.o) }], ['/team/role', { email: at(t.o), role: 'viewer' }], ['/team/policy', { dlp: 'block' }], ['/team/share', { kind: 'prompt', item: { title: 'a' } }], ['/team/unshare', { id: 'x' }], ['/team/task/create', { title: 'a' }], ['/team/task/update', { id: 'x', del: true }], ['/team/project/save', { id: 'x', rev: 1 }], ['/team/project/delete', { id: 'x' }], ['/team/joinlink', { action: 'create' }], ['/team/sso', { action: 'get' }], ['/team/audit/export', { from: '2026-12-01', to: '2026-12-02' }], ['/team/leave', {}]]) { const r = await call(path, body, T[who]); said[path] = [r.status, r.d.code, r.d.error].join(' '); }
  const wrong = Object.entries(said).filter(([, v]) => v !== '404 no_team You are not in this team any more.');
  ok(wrong.length === 0, 'eighteen things the screen can ask, one answer, in words', wrong);
  const seen = (await call('/team/get', {}, T[who])).d; ok(seen.team === null && !JSON.stringify(seen).includes(t.id), 'and nothing of the team is left for them to see', seen);
  ok((await call('/team/seats', { seats: 9 }, T[who])).status === 403 && (await sound(t, 4)).length === 0, 'nor anything left for them to change', 1);
}

section('Taking somebody off a team they are not on');
{
  const a = await team(3), b = await team(3, 1), v = b.o + 'm0';
  const r = await call('/team/remove', { email: at(v) }, T[a.o]);
  ok(r.status === 404 && r.d.code === 'not_member' && (await b.get(v)).name && (await W._billingSubjectOf(env, at(v))).plan === 'team', 'refused, and they are still where they were, on the plan they were on', r.d);
  const s = await call('/team/remove', { email: at(b.o) }, T[a.o]); ok(s.status === 404 && (await b.get()).seats.used === 2, 'nor the owner of another team', s.d);
}

section('A join that could not be finished gives everything back');
{
  const t = await team(3, 1); await person('half'); await t.invite('half'); env.breakPut = (k) => k === 'userteam:' + at('half');
  const r = await t.accept('half'); env.breakPut = null; const g = await t.get();
  ok(r.status === 503 && r.d.code === 'join_incomplete' && g.seats.used === 2 && g.invites[0].state === 'pending', 'the seat, and the invitation', [r.d, g.seats]);
  ok((await t.accept('half')).d.ok, 'so pressing Accept again works', 1);
}

section('One way in, so there is one count');
{
  const src = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8'), adds = src.match(/\bfresh\.members\.push\(/g) || [];
  ok(adds.length === 1, 'one line in the whole server seats somebody in a team', adds.length);
}
if (report() > 0) process.exitCode = 1;
done();
