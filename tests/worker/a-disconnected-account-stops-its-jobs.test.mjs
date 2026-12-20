/* A DISCONNECTED ACCOUNT STOPS ITS JOBS (Build 26 audit A039).

   Disconnecting forgot the account, but the saved jobs that used it went on
   as before until their next run - a day later, perhaps - and a connection
   whose sign-in had stopped working still counted as connected, so its jobs
   paid for runs that could see nothing. Driven through the real disconnect
   route and the real gate the scheduler asks:
     · disconnecting gives each job that used it a "needs a connection" result
       at once, says how many in the reply, and touches no other job;
     · doing it twice does not post twice;
     · a connection marked broken does not count as connected. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
const src = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'conn-stops-jobs.harness.mjs');
writeFileSync(harness, src + '\nexport { DB, connSeal, connRemove, CONN_KV, _autoConnected, _autoNeedsFor };\nexport function __setRequireUser(fn){ requireUser = fn; }\n');
const W = await import(harness + '?t=' + Date.now());

const store = new Map();
const env = {
  CONNECT_KEY: 'the-secret-this-deployment-seals-connections-with',
  GOOGLE_CLIENT_ID: 'gid', GOOGLE_CLIENT_SECRET: 'gsecret',
  AMV_KV: {
    async get(k) { return store.has(k) ? store.get(k) : null; },
    async put(k, v) { store.set(k, v); },
    async delete(k) { store.delete(k); },
    async list({ prefix } = {}) { return { keys: [...store.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; },
  },
};
globalThis.fetch = async (url) => {
  if (/oauth2\.googleapis\.com\/revoke/.test(String(url))) return { ok: true, status: 200, json: async () => ({}), text: async () => '' };
  throw new Error('the suite reached an address it does not stub: ' + url);
};
const email = 'dana@example.com';
W.__setRequireUser(async () => ({ email }));
const req = (body) => new Request('https://api.amv.dev/v1/connect/remove', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

await W.DB.put(env, W.CONN_KV, email, { c1: { provider: 'google', scopes: ['mail.read', 'calendar.read'], unattended: true, sealed: await W.connSeal(env, { access: 'a', refresh: 'r' }) } });
await W.DB.put(env, 'auto', email, { items: [
  { id: 'j-cal', active: true, detail: 'Every morning, list what is on my Google Calendar today', every: 'day', next: Date.now() + 864e5 },
  { id: 'j-news', active: true, detail: 'Every morning, the top three headlines in Lisbon', every: 'day', next: Date.now() + 864e5 },
  { id: 'j-off', active: false, detail: 'Summarise my Gmail', every: 'day' },
], results: [] });

section('Disconnecting tells the jobs that used it, at once');
{
  const before = W._autoNeedsFor({ detail: 'list what is on my Google Calendar today' }, await W._autoConnected(env, email));
  ok(before.ready, 'while it is connected, the calendar job can run', before);
  const r = await W.connRemove(req({ id: 'c1' }), env);
  const body = await r.json();
  ok(r.status === 200 && body.ok && body.jobsWaiting === 1, 'the disconnect answers, counting one job that will wait', body);
  ok(/1 scheduled job used it and will wait until it is connected again\./.test(body.message), 'and says so in the sentence the page shows', body.message);
  const rec = await W.DB.get(env, 'auto', email);
  const res = rec.results.filter(x => x.autoId === 'j-cal');
  ok(res.length === 1 && res[0].outcome === 'needs_access' && res[0].costUSD === 0 && res[0].needs[0].id === 'google', 'the calendar job has a needs-a-connection result now, costing nothing', res);
  ok(!rec.results.some(x => x.autoId === 'j-news' || x.autoId === 'j-off'), 'the headlines job and the switched-off one are left alone', rec.results.map(x => x.autoId));
  ok(JSON.stringify(rec.items.find(i => i.id === 'j-cal').lastNeeds) === '["google"]', 'and it remembers what it is waiting for, so the next run does not post again', rec.items.find(i => i.id === 'j-cal').lastNeeds);
}

section('Doing it again does not post twice');
{
  await W.DB.put(env, W.CONN_KV, email, { c2: { provider: 'google', scopes: ['drive.read'], unattended: true, broken: 'refresh_failed', sealed: await W.connSeal(env, { access: 'a', refresh: 'r' }) } });
  const r = await W.connRemove(req({ id: 'c2' }), env);
  const body = await r.json();
  const rec = await W.DB.get(env, 'auto', email);
  ok(body.jobsWaiting === 1 && rec.results.filter(x => x.autoId === 'j-cal').length === 1, 'still one result for the calendar job', { waiting: body.jobsWaiting, n: rec.results.length });
}

section('A connection whose sign-in stopped working does not count as connected');
{
  await W.DB.put(env, W.CONN_KV, email, { c3: { provider: 'google', scopes: ['calendar.read'], unattended: true, broken: 'refresh_failed', sealed: await W.connSeal(env, { access: 'a', refresh: 'r' }) } });
  const c = await W._autoConnected(env, email);
  ok(!c.google && c.scopes.length === 0, 'a broken Google connection is not Google connected', c);
  const n = W._autoNeedsFor({ detail: 'list what is on my Google Calendar today' }, c);
  ok(!n.ready && n.missing[0].id === 'google', 'so the gate stops the run before it is paid for', n.missing.map(m => m.id));
  await W.DB.put(env, W.CONN_KV, email, { c4: { provider: 'google', scopes: ['calendar.read'], unattended: true, sealed: await W.connSeal(env, { access: 'a', refresh: 'r' }) } });
  ok((await W._autoConnected(env, email)).google, 'and a working one still counts', true);
}

report();
done();
