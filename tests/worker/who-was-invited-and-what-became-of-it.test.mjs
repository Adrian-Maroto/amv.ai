/* WHO WAS INVITED, AND WHAT BECAME OF IT (Build 26 audit A189).
   An invitation existed only under the secret in its own link: the owner could
   not see who had been asked or take one back. Driven through the Worker:
   - the people who can invite see each invitation and what became of it, and
     never the link's secret; everybody else on the team sees nothing of it;
   - pending, accepted, declined, expired, withdrawn - each reached the way it
     happens, and a withdrawn or replaced link says so and joins nobody;
   - withdrawn and accepted at the same moment: one of them, never both;
   - joining answers with what a member is shown, not with the whole record;
   - rows go 30 days after they end, and with the person who erases. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'team-invites.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { DB, authDeleteAccount, _setUserTeam };\n');
const W = await import(harness + '?t=' + Date.now());
globalThis.fetch = async () => new Response('{}', { status: 200 });

const m = new Map(), vals = new Map();
const env = {
  JWT_SECRET: 'j', ADMIN_TOKEN: 'a', APP_URL: 'https://amv.test',
  AMV_KV: { async get(k) { return m.has(k) ? m.get(k) : null; }, async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); },
    async list({ prefix } = {}) { return { keys: [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
  AMV_COUNTER: withAuthOps({ idFromName: n => n, get: n => ({ async fetch(_u, init) {
    const b = JSON.parse(init.body || '{}'); const cur = vals.get(n) || 0; const r = (o) => new Response(JSON.stringify(o));
    if (b.op === 'incr') { vals.set(n, cur + Number(b.amount || 0)); return r({ value: vals.get(n) }); }
    if (b.op === 'get') return r({ value: cur });
    if (b.op === 'clear') { vals.delete(n); return r({ ok: true }); }
    return r({ allowed: true, value: cur, count: 1 });
  } }) }),
};
const waits = [];
const ctx = { waitUntil(p) { waits.push(Promise.resolve(p).catch(() => {})); }, passThroughOnException() {} };
let ip = 1;
const call = (path, body, tok) => W.default.fetch(new Request('https://api.amv.test' + path, {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.7.0.' + (ip++ % 200 + 1), ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
  body: JSON.stringify(body || {}) }), env, ctx);
const j = async (r) => ({ status: r.status, d: await r.json().catch(() => ({})) });
async function account(email, plan) {
  const tok = (await (await call('/auth/signup', { email, name: 'T', password: 'A-real-Passw0rd!' })).json()).token;
  if (plan !== 'free') await W.DB.put(env, 'ent', email, { plan, updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' });
  return tok;
}


const OWNER = 'owner-w@example.com';
const owner = await account(OWNER, 'elite');
const tokOf = {}; for (const n of ['ana', 'bob', 'cat', 'dan', 'eve', 'fay', 'gil']) tokOf[n] = await account(n + '-w@example.com', 'free');
const mail = (n) => n + '-w@example.com';
await call('/team/create', { name: 'Acme' }, owner);
const invite = async (n, role, by) => (await j(await call('/team/invite', { email: mail(n), role }, by || owner)));
const team = async (tok) => (await j(await call('/team/get', {}, tok || owner))).d.team;
const row = async (n) => (await team()).invites.find(r => r.email === mail(n));
const here = async () => (await team()).members.map(x => x.email);
const teamId = await env.AMV_KV.get('userteam:' + OWNER);

section('An invitation is on the list the moment it is sent, without its secret');
const a = await invite('ana', 'admin');
{
  const r = await row('ana');
  ok(a.status === 200 && r && r.state === 'pending' && r.role === 'admin' && r.by === OWNER && r.ends - r.at === 7 * 86400000, 'who, which role, by whom, and that it works for seven days', r);
  ok(a.d.invites.length === 1 && a.d.invites[0].id === r.id, 'sending one answers with the list', a.d.invites);
  const raw = JSON.stringify(await W.DB.get(env, 'team', teamId));
  ok(!raw.includes(a.d.inviteToken) && !JSON.stringify(await team()).includes(a.d.inviteToken), 'the link’s secret is on neither the record nor the list');
}

section('Accepted: they are a member, and the row says so');
{
  const r = await j(await call('/team/join', { token: a.d.inviteToken }, tokOf.ana));
  ok(r.status === 200 && r.d.team.name === 'Acme', 'the link joins the person it was sent to', r.status);
  const s = await row('ana');
  ok(s.state === 'accepted' && s.done > 0 && (await here()).includes(mail('ana')), 'accepted, with when', s);
}

section('Joining answers with what a member is shown, not the whole record');
{
  const rec = await W.DB.get(env, 'team', teamId);
  rec.sso = { domain: 'acme.test', verified: true, secret: 'SEALED-CLIENT-SECRET' }; rec.scim = { hash: 'DIRECTORY-KEY-HASH' };
  await W.DB.put(env, 'team', teamId, rec);
  const i = await invite('bob', 'member');
  const r = await j(await call('/team/join', { token: i.d.inviteToken }, tokOf.bob));
  const body = JSON.stringify(r.d);
  ok(r.status === 200 && !/SEALED-CLIENT-SECRET|DIRECTORY-KEY-HASH/.test(body), 'the company sign-in’s secret and the directory’s key hash are not in it', body.slice(0, 300));
  ok(!('invites' in r.d.team) && !('invites' in (await team(tokOf.bob))), 'and a plain member is not shown who was invited', Object.keys(r.d.team));
  ok(Array.isArray((await team(tokOf.ana)).invites), 'while an admin, who can invite, is');
}

section('Declined, by the person it was sent to');
{
  const i = await invite('cat', 'viewer');
  await call('/team/invite/decline', { token: i.d.inviteToken }, tokOf.cat);
  const s = await row('cat');
  ok(s.state === 'declined' && s.done > 0, 'the owner sees it was declined', s);
}

section('Withdrawn: the link says so, and joins nobody');
{
  const i = await invite('dan', 'member'), id = (await row('dan')).id;
  const no = await j(await call('/team/invite/revoke', { id }, tokOf.bob));
  ok(no.status === 403 && (await row('dan')).state === 'pending', 'a plain member cannot withdraw one', no.d);
  const r = await j(await call('/team/invite/revoke', { id }, owner));
  ok(r.status === 200 && r.d.invites.find(x => x.id === id).state === 'withdrawn', 'the owner can, and the list says withdrawn', r.d);
  const peek = await j(await call('/team/invite/peek', { token: i.d.inviteToken }, tokOf.dan)), use = await j(await call('/team/join', { token: i.d.inviteToken }, tokOf.dan));
  ok(peek.status === 410 && use.status === 410 && /withdrawn by the team/.test(use.d.error) && !(await here()).includes(mail('dan')), 'opening or using the link: withdrawn, and nobody joined', { peek: peek.d, use: use.d });
  const again = await j(await call('/team/invite/revoke', { id }, owner));
  ok(again.status === 409 && /no longer waiting/.test(again.d.error), 'withdrawing it twice says there is nothing to withdraw', again.d);
  const joined = await j(await call('/team/invite/revoke', { id: (await row('ana')).id }, owner));
  ok(joined.status === 409 && /already joined/.test(joined.d.error) && (await here()).includes(mail('ana')), 'one that was accepted cannot be: they are a member', joined.d);
  ok((await j(await call('/team/invite/revoke', { id: 'inv_nothing' }, owner))).status === 404, 'and one that is not theirs is not found');
}

section('Asked twice: the newer link works, the older one says which to use');
{
  const one = await invite('dan', 'member'), two = await invite('dan', 'viewer');
  const old = await j(await call('/team/join', { token: one.d.inviteToken }, tokOf.dan));
  ok(old.status === 410 && old.d.code === 'invite_replaced' && !(await here()).includes(mail('dan')), 'the older link: a newer one was sent', old.d);
  const now = await j(await call('/team/join', { token: two.d.inviteToken }, tokOf.dan));
  ok(now.status === 200 && (await team()).members.find(x => x.email === mail('dan')).role === 'viewer', 'the newer one joins, with its own role', now.status);
}

section('Withdrawn and accepted at the same moment: one, never both');
for (const first of ['join', 'withdraw']) {
  const who = first === 'join' ? 'eve' : 'fay';
  const i = await invite(who, 'member'), id = (await row(who)).id;
  const J1 = () => call('/team/join', { token: i.d.inviteToken }, tokOf[who]), W1 = () => call('/team/invite/revoke', { id }, owner);
  const [x, y] = await Promise.all(first === 'join' ? [J1(), W1()] : [W1(), J1()]);
  const inTeam = (await here()).includes(mail(who)), s = (await row(who)).state;
  ok([x.status, y.status].filter(c => c === 200).length === 1 && inTeam === (s === 'accepted') && (inTeam || s === 'withdrawn'), first + ' first: one succeeded, and the roster and the list agree', { x: x.status, y: y.status, inTeam, s });
}

section('A join that could not finish leaves the invitation usable');
{
  const i = await invite('gil', 'member'), put = env.AMV_KV.put;
  env.AMV_KV.put = async (k, v, o) => { if (String(k).startsWith('userteam:' + mail('gil'))) throw new Error('store down'); return put(k, v, o); };
  const r = await j(await call('/team/join', { token: i.d.inviteToken }, tokOf.gil));
  env.AMV_KV.put = put;
  ok(r.status === 503 && (await row('gil')).state === 'pending' && !(await here()).includes(mail('gil')), 'not joined, and still waiting for them', { r: r.d, s: (await row('gil')).state });
  const again = await j(await call('/team/join', { token: i.d.inviteToken }, tokOf.gil));
  ok(again.status === 200 && (await row('gil')).state === 'accepted', 'the same link then works', again.status);
}

section('Expired after seven days, and off the list thirty days later');
{
  const real = Date.now.bind(Date); let skew = 0; Date.now = () => real() + skew;
  const i = await invite('cat', 'member');
  skew = 7 * 86400000 + 1000;
  const freshOwner = (await (await call('/auth/login', { email: OWNER, password: 'A-real-Passw0rd!' })).json()).token;
  const cat = (await (await call('/auth/login', { email: mail('cat'), password: 'A-real-Passw0rd!' })).json()).token;
  const s = (await team(freshOwner)).invites.find(r => r.email === mail('cat'));
  ok(s.state === 'expired', 'nobody answered in seven days: expired', s);
  const r = await j(await call('/team/join', { token: i.d.inviteToken }, cat));
  ok(r.status === 410 && /has expired/.test(r.d.error), 'and the link says that', r.d);
  skew = 38 * 86400000;
  const later = (await (await call('/auth/login', { email: OWNER, password: 'A-real-Passw0rd!' })).json()).token;
  const next = await j(await call('/team/invite', { email: 'new-w@example.com', role: 'member' }, later));
  ok(next.status === 200 && next.d.invites.length === 1 && next.d.invites[0].email === 'new-w@example.com', 'a month after it ended, a row is gone', next.d.invites && next.d.invites.map(x => [x.email, x.state]));
  Date.now = real;
}

section('An invitation sent before there was a list still works');
{
  await env.AMV_KV.put('invite:old-style', JSON.stringify({ teamId, email: mail('cat'), role: 'member', ts: Date.now() }));
  const r = await j(await call('/team/join', { token: 'old-style' }, tokOf.cat));
  ok(r.status === 200 && (await here()).includes(mail('cat')), 'joined, with no row to change', r.status);
}

section('Somebody who erases their account leaves the list too');
{
  await invite('ana', 'member', owner);
  const rec = await W.DB.get(env, 'team', teamId);
  rec.invites.push({ id: 'inv_by_ana', email: 'someone@example.com', role: 'member', by: mail('ana'), at: Date.now(), state: 'pending' });
  await W.DB.put(env, 'team', teamId, rec);
  const r = await W.authDeleteAccount(new Request('https://api.amv.test/auth/delete', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tokOf.ana, 'CF-Connecting-IP': '10.7.9.9' },
    body: JSON.stringify({ password: 'A-real-Passw0rd!', confirm: 'DELETE' }) }), env, ctx);
  const left = await W.DB.get(env, 'team', teamId), txt = JSON.stringify(left.invites);
  ok(r.status === 200 && !txt.includes(mail('ana')) && !left.members.some(x => x.email === mail('ana')), 'their address is on neither the members nor the invitations, as asked or as asker', { status: r.status, txt });
}

if (report('who-was-invited-and-what-became-of-it') > 0) process.exitCode = 1;
done();
