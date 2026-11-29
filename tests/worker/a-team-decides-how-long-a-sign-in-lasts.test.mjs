/* A TEAM DECIDES HOW LONG ITS MEMBERS STAY SIGNED IN (owner decisions 24 and
   26, Nov 29 2026). The business plans of the leading assistants let an
   administrator shorten sessions for everyone - 1, 7, 14 or 28 days - and
   leave a required second step to company sign-in. Driven through the
   Worker: the rule is enforced where a session renews, counted from that
   session's own sign-in, for the owner too; only an owner or admin sets it;
   only the four choices are accepted; taking it off gives the default back. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'team-session.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { DB };\n');
const W = await import(harness + '?t=' + Date.now());

const sse = 'event: message_start\ndata: {"type":"message_start","message":{"usage":{"input_tokens":10,"output_tokens":0}}}\n\n'
  + 'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"hi"}}\n\n'
  + 'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":10}}\n\n'
  + 'event: message_stop\ndata: {"type":"message_stop"}\n\n';
let modelCalls = 0;
globalThis.fetch = async (url) => {
  if (!/model\.example/.test(String(url))) return new Response('{}', { status: 200 });
  modelCalls++;
  return new Response(sse, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
};

const m = new Map(), vals = new Map();
const env = {
  AMV_MODEL_KEY: 'k', MODEL_API_URL: 'https://model.example', JWT_SECRET: 'j', ADMIN_TOKEN: 'a', APP_URL: 'https://amv.test',
  GLOBAL_DAILY_USD_CAP: '100000',
  AMV_KV: { async get(k) { return m.has(k) ? m.get(k) : null; }, async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); },
    async list({ prefix } = {}) { return { keys: [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
  AMV_COUNTER: withAuthOps({ idFromName: n => n, get: n => ({ async fetch(_u, init) {
    const b = JSON.parse(init.body || '{}'); const cur = vals.get(n) || 0; const r = (o) => new Response(JSON.stringify(o));
    if (b.op === 'reserve') { vals.set(n, cur + Number(b.amount || 0)); return r({ allowed: true, value: vals.get(n) }); }
    if (b.op === 'incr') { vals.set(n, cur + Number(b.amount || 0)); return r({ value: vals.get(n) }); }
    if (b.op === 'get') return r({ value: cur });
    return r({ allowed: true, value: cur, count: 1 });
  } }) }),
};
const waits = [];
const ctx = { waitUntil(p) { waits.push(Promise.resolve(p).catch(() => {})); }, passThroughOnException() {} };
const settle = async () => { await Promise.all(waits.splice(0)); };
let ip = 1;
const call = (path, body, tok, method) => W.default.fetch(new Request('https://api.amv.test' + path, {
  method: method || 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.' + (ip++ % 200 + 1), ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
  body: method === 'GET' ? undefined : JSON.stringify(body) }), env, ctx);
async function account(email, plan) {
  const d = await (await call('/auth/signup', { email, name: 'T', password: 'A-real-Passw0rd!' })).json();
  if (plan !== 'free') await W.DB.put(env, 'ent', email, { plan, updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' });
  return d;
}

const sidOf = (t) => JSON.parse(Buffer.from(String(t).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString()).sid;
const age = (email, refresh, days) => {
  const k = 'sess:' + email + ':' + sidOf(refresh);
  const rec = JSON.parse(m.get(k)); rec.created = Date.now() - days * 86400000; m.set(k, JSON.stringify(rec));
};
const renew = async (refresh) => { const r = await call('/auth/refresh', { refreshToken: refresh }); return { status: r.status, d: await r.json().catch(() => ({})) }; };
const setSess = async (tok, days) => { const r = await call('/team/policy', { sessionDays: days }, tok); return { status: r.status, d: await r.json().catch(() => ({})) }; };

const O = await account('owner-ts@example.com', 'elite');
const M = await account('member-ts@example.com', 'free');
const made = await (await call('/team/create', { name: 'Acme' }, O.token)).json();
const inv = await (await call('/team/invite', { email: 'member-ts@example.com', role: 'member' }, O.token)).json();
await call('/team/join', { token: inv.inviteToken }, M.token);
ok(made.ok, 'a team with an owner and a member', made);

section('With no rule, an old sign-in renews as it always has');
let mRefresh = M.refreshToken;
{
  ok(!!mRefresh && !!sidOf(mRefresh), 'the member holds a renewable sign-in with a session', !!mRefresh);
  age('member-ts@example.com', mRefresh, 20);
  const r = await renew(mRefresh);
  ok(r.status === 200 && r.d.token, 'twenty days in, it renews', r.status);
  mRefresh = r.d.refreshToken || mRefresh;
}

section('Only an owner or admin sets it, and only to 1, 7, 14 or 28 days');
{
  const no = await setSess(M.token, 7);
  ok(no.status === 403, 'a member cannot', no);
  const bad = await setSess(O.token, 3);
  ok(bad.status === 400, 'three days is not one of the choices', bad);
  const yes = await setSess(O.token, 7);
  ok(yes.status === 200 && yes.d.sessionDays === 7, 'the owner sets seven days', yes);
  const log = await (await call('/team/audit', {}, O.token)).json().catch(() => ({}));
  ok(JSON.stringify(log).includes('session_length_changed'), 'and it is in the team\'s activity log', Object.keys(log));
}

section('Seven days: a younger sign-in renews, an older one ends and says why');
{
  const fresh = await account('member2-ts@example.com', 'free');
  const inv2 = await (await call('/team/invite', { email: 'member2-ts@example.com', role: 'member' }, O.token)).json();
  await call('/team/join', { token: inv2.inviteToken }, fresh.token);
  age('member2-ts@example.com', fresh.refreshToken, 6);
  const r6 = await renew(fresh.refreshToken);
  ok(r6.status === 200, 'six days after signing in, it renews', r6);
  /* The first member's session is twenty days old. */
  const r = await renew(mRefresh);
  ok(r.status === 401 && r.d.code === 'session_expired' && r.d.days === 7, 'twenty days after signing in, it ends', r);
  ok(/every 7 days/.test(r.d.error || ''), 'saying it is the team\'s rule', r.d.error);
  const again = await renew(mRefresh);
  ok(again.status === 401, 'and that sign-in stays ended', again.status);
}

section('The owner is not exempt');
{
  age('owner-ts@example.com', O.refreshToken, 8);
  const r = await renew(O.refreshToken);
  ok(r.status === 401 && r.d.code === 'session_expired', 'the owner\'s eight-day-old sign-in ends too', r);
}

section('Somebody outside the team is not affected');
{
  const solo = await account('solo-ts@example.com', 'free');
  age('solo-ts@example.com', solo.refreshToken, 25);
  const r = await renew(solo.refreshToken);
  ok(r.status === 200, 'a twenty-five-day-old personal sign-in renews', r.status);
}

section('Taking the rule off gives the default back');
{
  const O2 = await (await call('/auth/login', { email: 'owner-ts@example.com', password: 'A-real-Passw0rd!' })).json();
  const off = await setSess(O2.token, null);
  ok(off.status === 200 && off.d.sessionDays === null, 'the owner turns it off', off);
  age('owner-ts@example.com', O2.refreshToken, 20);
  const r = await renew(O2.refreshToken);
  ok(r.status === 200, 'and a twenty-day-old sign-in renews again', r.status);
}

report();
done();
