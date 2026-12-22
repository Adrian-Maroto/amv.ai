/* A SCHOOL JOINS BY ITS OWN DOMAIN (owner, Dec 19).

   One join link for a whole class or office, and every way it must say no:
   - nothing works until the team's owner has proved the domain in DNS - the
     same record company sign-in uses, without needing a sign-in provider;
   - a public mail domain can never be the domain;
   - a second team cannot take a domain another team proved;
   - only an address at the domain gets in, and only one AMV has proved -
     a password account somebody made as name@school.edu without the code
     from its inbox is refused;
   - never past the seats the team pays for, even with two people racing for
     the last one;
   - somebody in another team is told to leave it first;
   - a link that was replaced, turned off, or made for an earlier domain
     opens nothing;
   - only the link's SHA-256 is kept, so the stored record cannot be turned
     back into a working link;
   - and each join is in the team's activity log. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'joinlink.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') +
  '\nexport { DB, teamCreate, teamJoinLink, teamJoinLinkPeek, teamJoinLinkUse, teamMembers, teamLeave, issueTokens, setEntitlement, _ssoProof, _teamSeatLimit, _teamPlan };\n');
const W = await import(harness + '?t=' + Date.now());

const store = new Map();
const env = {
  JWT_SECRET: 'x'.repeat(40),
  AMV_KV: {
    async get(k) { return store.has(k) ? store.get(k) : null; },
    async put(k, v) { store.set(k, v); },
    async delete(k) { store.delete(k); },
    async list({ prefix }) { return { keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; },
  },
};
/* DNS answers from a table the test fills; nothing reaches the network. */
const dns = new Map();
globalThis.fetch = async (url) => {
  const u = new URL(String(url));
  if (u.hostname === 'cloudflare-dns.com') {
    const name = u.searchParams.get('name');
    return new Response(JSON.stringify({ Answer: (dns.get(name) || []).map(v => ({ type: 16, data: '"' + v + '"' })) }), { status: 200, headers: { 'content-type': 'application/dns-json' } });
  }
  throw new Error('no network here: ' + url);
};
const tok = async (email) => (await W.issueTokens(env, email, email.split('@')[0])).token;
const req = (body, token) => new Request('https://api.amv.dev/team/joinlink', {
  method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(body) });
const call = async (fn, body, token) => { const r = await W[fn](req(body, token), env); let d = {}; try { d = await r.json(); } catch (e) {} return { status: r.status, d }; };
/* An account whose address AMV has proved (a code from its inbox), or not. */
const person = async (email, proved = true) => {
  await W.DB.put(env, 'acct', email, { email, name: email.split('@')[0], provider: 'email', pwHash: 'h', salt: 's', createdAt: Date.now(), ...(proved ? { emailVerifiedAt: Date.now() } : {}) });
  return tok(email);
};

const owner = await person('teacher@school.edu');
await W.setEntitlement(env, 'teacher@school.edu', 'elite');
let r = await call('teamCreate', { name: 'Year 9 Science' }, owner);
const teamId = r.d.team && r.d.team.id;
ok(!!teamId, 'a team to join');

section('Nothing works until the owner has proved the domain');
{
  r = await call('teamJoinLink', { action: 'create' }, owner);
  ok(r.status === 400 && r.d.code === 'no_domain', 'no link before a domain is chosen', r.d);
  r = await call('teamJoinLink', { action: 'domain', domain: 'gmail.com' }, owner);
  ok(r.status === 400 && r.d.code === 'public_domain', 'a public mail domain is refused - anybody can have an address there', r.d);
  r = await call('teamJoinLink', { action: 'domain', domain: 'school.edu' }, owner);
  ok(r.status === 200 && r.d.join.domain === 'school.edu' && r.d.join.verified === false && r.d.join.record && r.d.join.record.name === '_amv-verify.school.edu',
     'the domain is set, not yet proved, with the record to add', r.d.join);
  r = await call('teamJoinLink', { action: 'create' }, owner);
  ok(r.status === 400 && r.d.code === 'not_verified', 'and still no link until it is proved', r.d);
  r = await call('teamJoinLink', { action: 'verify' }, owner);
  ok(r.status === 200 && r.d.verified === false, 'with the record missing from DNS, it is not proved', r.d);
  dns.set('_amv-verify.school.edu', [await W._ssoProof(env, teamId, 'school.edu')]);
  r = await call('teamJoinLink', { action: 'verify' }, owner);
  ok(r.status === 200 && r.d.verified === true && r.d.join.verified === true, 'with it there, the domain is proved', r.d);
  ok(store.get('ssodom:school.edu') === teamId, 'and held by this team in the one-team-per-domain index');
}

section('A second team cannot take the domain');
{
  const other = await person('head@school.edu');
  await W.setEntitlement(env, 'head@school.edu', 'elite');
  await call('teamCreate', { name: 'Other' }, other);
  r = await call('teamJoinLink', { action: 'domain', domain: 'school.edu' }, other);
  const otherId = store.get('userteam:head@school.edu');
  dns.set('_amv-verify.school.edu', [await W._ssoProof(env, teamId, 'school.edu'), await W._ssoProof(env, otherId, 'school.edu')]);
  r = await call('teamJoinLink', { action: 'verify' }, other);
  ok(r.status === 409 && r.d.code === 'domain_taken', 'even with its own record in DNS, it is told the domain is taken', r.d);
}

let link = '';
section('The link: its secret leaves the server once, and only its hash is kept');
{
  r = await call('teamJoinLink', { action: 'create' }, owner);
  link = (r.d.link || '').replace('?join=', '');
  ok(r.status === 200 && link.length >= 40, 'a long random link', link.length);
  const keys = [...store.keys()].filter(k => k.startsWith('teamjoin:'));
  ok(keys.length === 1 && !keys[0].includes(link) && !store.get(keys[0]).includes(link), 'what is stored is not the link and does not contain it', keys);
  r = await call('teamJoinLink', { action: 'get' }, owner);
  ok(r.d.join.link.on === true && !JSON.stringify(r.d).includes(link), 'reading the settings later shows it is on, never the link itself');
  const kid = await person('kid@school.edu');
  r = await call('teamJoinLink', { action: 'get' }, kid);
  ok(r.status === 404 || r.status === 403, 'somebody outside the team cannot read the settings', r.status);
}

section('Who may join');
{
  const outsider = await person('mallory@gmail.com');
  r = await call('teamJoinLinkUse', { token: link }, outsider);
  ok(r.status === 403 && r.d.code === 'wrong_domain', 'an address at another domain is refused', r.d);
  const fake = await person('fake@school.edu', false);
  r = await call('teamJoinLinkPeek', { token: link }, fake);
  ok(r.status === 200 && r.d.refusal && r.d.refusal.code === 'address_unproved', 'peeking, an unproved school.edu address is told why it cannot join', r.d);
  r = await call('teamJoinLinkUse', { token: link }, fake);
  ok(r.status === 403 && r.d.code === 'address_unproved', 'and joining, it is refused - a password account made as name@school.edu is not proof', r.d);
  const head = await tok('head@school.edu');
  r = await call('teamJoinLinkUse', { token: link }, head);
  ok(r.status === 409 && r.d.code === 'owns_other_team', 'somebody who runs a team of their own keeps it, and is told why', r.d);
  const aide = await person('aide@school.edu'), theirs = await W.DB.get(env, 'team', store.get('userteam:head@school.edu'));
  theirs.members.push({ email: 'aide@school.edu', role: 'member', joinedAt: 1 }); await W.DB.put(env, 'team', theirs.id, theirs); store.set('userteam:aide@school.edu', theirs.id);
  r = await call('teamJoinLinkUse', { token: link }, aide);
  ok(r.status === 409 && r.d.code === 'in_other_team', 'somebody already in another team is told to leave it first', r.d);
  const ana = await person('ana@school.edu');
  r = await call('teamJoinLinkPeek', { token: link }, ana);
  ok(r.status === 200 && r.d.team.name === 'Year 9 Science' && r.d.domain === 'school.edu' && !r.d.refusal && !r.d.already, 'a proved school.edu address sees which team, and that it can join', r.d);
  r = await call('teamJoinLinkUse', { token: link }, ana);
  ok(r.status === 200 && r.d.ok && (r.d.team.members || []).some(m => m.email === 'ana@school.edu' && m.role === 'member'), 'and joins, as a member', r.d.team && r.d.team.members);
  ok(store.get('userteam:ana@school.edu') === teamId, 'with the pointer that lets her reach the team');
  r = await call('teamJoinLinkUse', { token: link }, ana);
  ok(r.status === 200 && r.d.already === true, 'using it again changes nothing');
  const log = JSON.stringify([...store.entries()].filter(([k]) => /teamlog/.test(k)).map(([, v]) => v));
  ok(/member_joined_by_link/.test(log) && /school\.edu/.test(log), 'the join is in the team\u2019s activity log, with the domain', log.slice(0, 200));
}

section('Never past the seats the team pays for, even racing for the last one');
{
  const team = await W.DB.get(env, 'team', teamId);
  const limit = W._teamSeatLimit(W._teamPlan(team), team.customCfg);
  const room = limit - team.members.length;
  ok(room > 0, 'there is room to fill', { limit, used: team.members.length });
  for (let i = 0; i < room - 1; i++) { const t = await person('s' + i + '@school.edu'); await call('teamJoinLinkUse', { token: link }, t); }
  const a = await person('last-a@school.edu'), b = await person('last-b@school.edu');
  const [ra, rb] = await Promise.all([call('teamJoinLinkUse', { token: link }, a), call('teamJoinLinkUse', { token: link }, b)]);
  const after = await W.DB.get(env, 'team', teamId);
  ok(after.members.length === limit, 'exactly as many members as seats', { members: after.members.length, limit });
  ok([ra.status, rb.status].sort().join() === '200,402', 'one of the two gets the last seat, the other is told there is none', [ra.status, rb.status]);
  const late = await person('late@school.edu');
  r = await call('teamJoinLinkPeek', { token: link }, late);
  ok(r.d.full === true, 'and the next person sees the team is full before trying', r.d);
}

/* An owner makes a handful of changes a minute at most; the limit is ten.
   This test makes more, so its clock moves on a minute here, as a person's
   would between them. */
{ const realNow = Date.now; let skew = 0; Date.now = () => realNow() + skew; globalThis.__skew = (ms) => { skew += ms; }; }
globalThis.__skew(61 * 1000);
section('A link turned off, replaced, or made for an earlier domain opens nothing');
{
  const old = link;
  r = await call('teamJoinLink', { action: 'create' }, owner);
  const fresh = r.d.link.replace('?join=', '');
  const p = await person('p@school.edu');
  r = await call('teamJoinLinkPeek', { token: old }, p);
  ok(r.status === 404 && r.d.code === 'link_gone', 'the replaced link opens nothing', r.d);
  ok([...store.keys()].filter(k => k.startsWith('teamjoin:')).length === 1, 'and its record is gone');
  /* Even if deleting the old record had failed, the team's own note of which
     link is current decides: a leftover record opens nothing. */
  const leftover = [...store.entries()].find(([k]) => k.startsWith('teamjoin:'));
  const { createHash } = await import('crypto');
  store.set('teamjoin:' + createHash('sha256').update('amv-team-join:' + old).digest('hex'), leftover[1]);
  r = await call('teamJoinLinkPeek', { token: old }, p);
  ok(r.status === 404, 'and a leftover record of it would open nothing either', r.status);
  store.delete('teamjoin:' + createHash('sha256').update('amv-team-join:' + old).digest('hex'));
  r = await call('teamJoinLink', { action: 'revoke' }, owner);
  r = await call('teamJoinLinkPeek', { token: fresh }, p);
  ok(r.status === 404, 'a link turned off opens nothing', r.status);
  globalThis.__skew(61 * 1000);
  r = await call('teamJoinLink', { action: 'create' }, owner);
  const third = r.d.link.replace('?join=', '');
  r = await call('teamJoinLink', { action: 'domain', domain: 'newschool.org' }, owner);
  ok(r.status === 200, 'the owner changes the domain', r.d);
  r = await call('teamJoinLinkPeek', { token: third }, p);
  ok(r.status === 404, 'changing the domain ends the link made for the old one', r.status);
  ok(!store.has('ssodom:school.edu'), 'and lets the old domain go for another team to prove');
  r = await call('teamJoinLinkPeek', { token: 'x'.repeat(43) }, p);
  ok(r.status === 404, 'a made-up link opens nothing', r.status);
}

section('Only the owner chooses the domain');
{
  r = await call('teamJoinLink', { action: 'domain', domain: 'evil.org' }, await tok('ana@school.edu'));
  ok(r.status === 403, 'a member cannot change it', r.status);
  /* An admin may make and turn off links - and may not point them at another domain. */
  const t = await W.DB.get(env, 'team', teamId);
  t.members.find(m => m.email === 'ana@school.edu').role = 'admin';
  await W.DB.put(env, 'team', teamId, t);
  globalThis.__skew(61 * 1000);
  r = await call('teamJoinLink', { action: 'revoke' }, await tok('ana@school.edu'));
  ok(r.status === 200, 'an admin can turn the link off', r.d);
  r = await call('teamJoinLink', { action: 'domain', domain: 'evil.org' }, await tok('ana@school.edu'));
  ok(r.status === 403 && r.d.code === 'owner_only', 'but cannot change which domain it admits', r.d);
}

report();
done();
