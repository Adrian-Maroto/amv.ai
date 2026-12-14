/* AN EMAIL WITH NO CLEAR ANSWER IS NOT SENT TWICE (release case T035: "the
   provider accepts the request, then the connection drops - retry or
   reconcile - no duplicate effect; the outcome verified or marked unknown").

   Approving a held email: the provider took it, and the answer never came
   back. The sender already retried under the same idempotency key and put
   it in the outbox to try again later under that key. But the approve route
   heard only "false", said "nothing was sent" and freed its claim - so the
   person pressed again and a SECOND, separate email went out, with the
   first still on its way. Now:
     · no clear answer: the approval says it is not confirmed yet (never
       "nothing was sent"), the decision stands, the claim is kept;
     · a second press sends nothing new;
     · the outbox sends it later under the SAME key the provider already
       saw, so the provider can tell it is the same email;
     · a definite refusal is still "nothing was sent", and may be retried;
     · connected-account writes have the same rule and their own suite
       (a-write-is-read-back-before-it-is-done). */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'apvlost.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + `
export { crewApprovalAct, crewApprovals, _outboxDrain, EMAIL_OUTBOX_BACKOFF_MS };
export function __setRequireUser(fn){ requireUser = fn; }
`);
const W = await import(harness + '?t=' + Date.now());

const EMAIL = 'c@example.com';
let plan = [], posts = [];
globalThis.fetch = async (url, init) => {
  if (/resend/.test(String(url))) {
    posts.push({ idem: (init.headers || {})['Idempotency-Key'], body: String(init.body || '') });
    const next = plan.length ? plan.shift() : 200;
    if (next === 'lost') throw new TypeError('connection reset after the provider accepted it');
    return new Response(next === 200 ? '{"id":"m"}' : '{"message":"no"}', { status: next });
  }
  return new Response('{}');
};
const mkEnv = () => { const m = new Map(); return { JWT_SECRET: 'a-long-random-secret-at-least-32-chars-xx', EMAIL_API_KEY: 're_test', RESET_EMAIL_FROM: 'AMV <hi@amv.test>',
  AMV_KV: { _m: m, async get(k) { return m.has(k) ? m.get(k) : null; }, async put(k, v) { m.set(k, String(v)); }, async delete(k) { m.delete(k); },
    async list({ prefix } = {}) { return { keys: [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).sort().map(name => ({ name })), list_complete: true }; } } }; };
W.__setRequireUser(async () => ({ email: EMAIL, plan: 'pro' }));
let n = 0;
const seed = (env) => { const id = 'apl' + (++n); env.AMV_KV._m.set('approvals:' + EMAIL, JSON.stringify({ items: [{ id, title: 'Report for Lee', actionType: 'send', preview: 'p',
  result: { type: 'doc', title: 'R', body: 'Quarterly figures for Lee.' }, readyAt: Date.now(), startedAt: Date.now() }] })); return id; };
const approve = async (env, id) => {
  const listed = ((await (await W.crewApprovals(new Request('https://x/api/approvals'), env)).json()).approvals || []).find(a => a.id === id);
  const r = await W.crewApprovalAct(new Request('https://x/api/approvals/act', { method: 'POST', body: JSON.stringify({ id, action: 'approve', digest: listed && listed.digest }) }), env);
  return { status: r.status, d: await r.json().catch(() => ({})) };
};
const held = (env, id) => (JSON.parse(env.AMV_KV._m.get('approvals:' + EMAIL) || '{"items":[]}').items || []).some(a => a.id === id);
const outbox = (env) => [...env.AMV_KV._m.keys()].filter(k => k.startsWith('outbox:'));

section('The provider took it and the answer was lost');
let env, id, firstKey;
{
  env = mkEnv(); id = seed(env);
  plan = ['lost', 'lost']; posts = [];
  const r = await approve(env, id);
  firstKey = posts[0] && posts[0].idem;
  ok(posts.length === 2 && firstKey && posts[1].idem === firstKey, 'asked twice at once, under one key', posts.map(p => p.idem));
  ok(r.status === 200 && r.d.found === true && r.d.delivered === null && r.d.outcome === 'queued', 'the approval says it is not confirmed yet - not sent, not "nothing was sent"', r);
  ok(!/nothing was sent/i.test(r.d.message || '') && /will not arrive twice/.test(r.d.message || ''), 'and says so in words', r.d.message);
  ok(!held(env, id), 'the decision stands: the item has left the queue');
  ok(outbox(env).length === 1, 'the email waits in the outbox', outbox(env));
}

section('A second press sends nothing new');
{
  posts = [];
  const again = await approve(env, id);
  ok(posts.length === 0, 'no post reaches the provider', posts.length);
  ok(again.d.found === false || again.d.duplicate === true, 'it is told there is nothing left to send', again.d);
}

section('The outbox sends it later, under the key the provider already saw');
{
  plan = [200]; posts = [];
  await W._outboxDrain(env, Date.now() + W.EMAIL_OUTBOX_BACKOFF_MS[0] + 1000);
  ok(posts.length === 1 && posts[0].idem === firstKey && /Quarterly figures for Lee/.test(posts[0].body), 'one more post, with the first key - the provider can tell it is the same email', posts.map(p => p.idem));
  ok(outbox(env).length === 0, 'and the outbox is empty');
}

section('A definite refusal is still "nothing was sent", and may be tried again');
{
  const e2 = mkEnv(); const k = seed(e2);
  plan = [422]; posts = [];
  const r = await approve(e2, k);
  ok(r.status === 502 && r.d.code === 'send_failed' && held(e2, k) && outbox(e2).length === 0, 'refused: said, kept in the queue, not queued to send', r);
  plan = [200]; posts = [];
  const r2 = await approve(e2, k);
  ok(r2.status === 200 && r2.d.delivered === true && posts.length === 1, 'and approving again sends it once', r2.d);
}

if (report('an-email-with-no-clear-answer-is-not-sent-twice') > 0) process.exitCode = 1;
done();
