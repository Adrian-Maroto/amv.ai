/* AN INVITATION CAN BE ACCEPTED OR DECLINED (owner, Dec 11).
   Driven through the Worker's own routes:
   - the person invited can read which team and role, and nothing joins;
   - nobody else can - not another account, not anyone signed out;
   - declining removes the invitation, so the link no longer joins anyone,
     and the team's activity log records it;
   - accepting still joins, as before. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'team-decline.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { DB };\n');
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

const owner = await account('owner-dc@example.com', 'elite');
const ana = await account('ana-dc@example.com', 'free');
const bob = await account('bob-dc@example.com', 'free');
ok((await j(await call('/team/create', { name: 'Acme' }, owner))).d.ok, 'the owner creates a team');
const inv = (await j(await call('/team/invite', { email: 'ana-dc@example.com', role: 'admin' }, owner))).d;
const members = async () => ((await j(await call('/team/members', {}, owner))).d.members || []).map(x => x.email);

section('The person invited can read which team, and nothing joins');
{
  const r = await j(await call('/team/invite/peek', { token: inv.inviteToken }, ana));
  ok(r.status === 200 && r.d.team.name === 'Acme' && r.d.role === 'admin' && r.d.already === false, 'the team’s name and the role offered', r.d);
  ok(!(await members()).includes('ana-dc@example.com'), 'and reading it joins nobody');
}

section('Nobody else can read or decline it');
{
  const other = await j(await call('/team/invite/peek', { token: inv.inviteToken }, bob));
  const out = await j(await call('/team/invite/peek', { token: inv.inviteToken }));
  const dec = await j(await call('/team/invite/decline', { token: inv.inviteToken }, bob));
  ok(other.status === 403 && !other.d.team, 'another account is refused and told nothing about the team', other);
  ok(out.status === 401, 'signed out is refused', out.status);
  ok(dec.status === 403 && !!m.get('invite:' + inv.inviteToken), 'another account cannot decline it for them', dec.status);
  const bad = await j(await call('/team/invite/peek', { token: 'nope' }, ana));
  ok(bad.status === 404, 'a token that is not an invitation is not found', bad.status);
}

section('Declining removes it, and the team’s log says so');
{
  const r = await j(await call('/team/invite/decline', { token: inv.inviteToken }, ana));
  ok(r.status === 200 && r.d.ok, 'declined', r);
  ok(!m.get('invite:' + inv.inviteToken), 'the invitation is gone');
  const late = await j(await call('/team/join', { token: inv.inviteToken }, ana));
  ok(late.status === 404 && !(await members()).includes('ana-dc@example.com'), 'so the link no longer joins anyone', late);
  await Promise.all(waits.splice(0));
  const log = await j(await call('/team/audit', {}, owner));
  const said = JSON.stringify(log.d);
  ok(/invite_declined/.test(said) && /ana-dc@example\.com/.test(said), 'the team’s activity log records who declined', log.status);
}

section('Accepting still joins');
{
  const again = (await j(await call('/team/invite', { email: 'ana-dc@example.com', role: 'member' }, owner))).d;
  const r = await j(await call('/team/join', { token: again.inviteToken }, ana));
  ok(r.status === 200 && (await members()).includes('ana-dc@example.com'), 'a new invitation, accepted, joins', r.status);
  const p = await j(await call('/team/invite/peek', { token: again.inviteToken }, ana));
  ok(p.status === 404, 'and that invitation is spent', p.status);
}

await report('an-invitation-can-be-declined');
done();
