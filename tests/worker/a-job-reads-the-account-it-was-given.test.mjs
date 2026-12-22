/* A JOB READS THE ACCOUNT IT WAS GIVEN, AND A SIGN-IN GOES ONLY TO THE COMPANY
   THAT ISSUED IT (Dec 22).

   Crew offers Outlook and Outlook Calendar beside Google's, the server counted
   them as connected, and every read then went to Google's address carrying
   whichever sign-in held the permission. So:

     - an Outlook person's inbox job was refused by Google at every run, and
       their calendar job was held for ever, asking for a Google account;
     - Microsoft's sign-in was handed to Google, every time;
     - with both connected, whichever came first decided whether chat could send
       from Gmail at all;
     - somebody who pressed Reconnect on an account that had stopped working got
       a new connection behind the dead one, and the dead one went on being used.

   Nothing here failed, because every stand-in mailbox in these suites was
   Google's and took any sign-in it was shown. These refuse one that is not
   theirs, as the real ones do, and keep a list of who was handed what. The
   connections are made through the real routes and the jobs run by the real
   schedule. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';
import { makeGraph } from '../lib/graph.mjs';
import { allIds } from '../lib/offer.mjs';

const VERIFIED = await allIds();
const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'givenacct.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + `
export { runDueAutomations, issueTokens, DB, connUse, CONN_PROVIDERS, CONN_ACTIONS, CONN_KV, _autoConnected, _autoNeedsFor };
`);
const W = await import(harness + '?t=' + Date.now());

const HOUR = 3600e3;
const ctx = { waitUntil() {}, passThroughOnException() {} };
const SECRETS = {};
for (const k of Object.keys(W.CONN_PROVIDERS)) { const p = W.CONN_PROVIDERS[k]; SECRETS[p.idEnv] = k + '-id'; SECRETS[p.secretEnv] = k + '-secret'; }

/* One person's AMV, with its own store, mailboxes and list of what was handed out. */
async function world(email) {
  const store = new Map(), vals = new Map(), claims = new Set();
  const w = { email, store, graph: makeGraph({ tokens: ['MS-AT'] }), gmail: [], gcal: [], gsent: [], handed: [], prompts: [], dead: new Set(), said: 'Here is your summary.' };
  w.env = Object.assign({ JWT_SECRET: 'a-long-random-secret-at-least-32-chars-xx', APP_URL: 'https://amv.test', ALLOWED_ORIGIN: 'https://amv.test',
    AMV_MODEL_KEY: 'k', CONNECT_KEY: 'the-secret-this-deployment-seals-connections-with', CONNECT_VERIFIED: VERIFIED,
    AMV_KV: {
      async get(k) { return store.has(k) ? store.get(k) : null; }, async put(k, v) { store.set(k, v); }, async delete(k) { store.delete(k); },
      async list({ prefix } = {}) { return { keys: [...store.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
    AMV_COUNTER: withAuthOps({ idFromName: (n) => n, get: (n) => ({ async fetch(_u, init) {
      const b = JSON.parse(init.body), cur = vals.get(n) || 0, J = (o) => new Response(JSON.stringify(o));
      if (b.op === 'claim') { if (claims.has(n)) return J({ claimed: false }); claims.add(n); return J({ claimed: true, owner: n }); }
      if (b.op === 'release') { claims.delete(n); return J({ ok: true }); }
      if (b.op === 'reserve') { vals.set(n, cur + b.amount); return J({ allowed: true, value: vals.get(n) }); }
      if (b.op === 'incr') { vals.set(n, cur + (b.amount || 0)); return J({ value: vals.get(n) }); }
      return J({ allowed: true, ok: true, value: cur });
    } }) }),
  }, SECRETS);
  store.set('ent:' + email, JSON.stringify({ plan: 'ultra', renewedAt: Date.now() }));
  w.token = (await W.issueTokens(w.env, email, 'Alex')).token;
  let ip = 1;
  w.post = async (path, body, headers) => {
    now = w;
    const r = await W.default.fetch(new Request('https://api.amv.test' + path, { method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + w.token, Origin: 'https://amv.test', 'CF-Connecting-IP': '9.8.4.' + (ip++ % 250) }, headers || {}),
      body: JSON.stringify(body || {}) }), w.env, ctx);
    return { status: r.status, d: await r.json().catch(() => ({})) };
  };
  w.connect = async (provider, scopes, grant) => {
    w.grant = Object.assign({ access_token: provider === 'google' ? 'G-AT' : 'MS-AT', refresh_token: 'R-' + provider, expires_in: 3600 }, grant || {});
    const s = await w.post('/v1/connect/start', { provider, scopes, redirect: 'https://amv.test/' });
    const f = await w.post('/v1/connect/finish', { code: 'c', state: new URL(s.d.url).searchParams.get('state') });
    if (!f.d.ok) throw new Error('could not connect ' + provider + ': ' + JSON.stringify(f.d));
    return f.d.id;
  };
  w.job = async (detail, more) => {
    const r = await w.post('/auto/create', Object.assign({ detail, repeat: '10min', approval: 'auto' }, more || {}));
    if (r.status !== 200) throw new Error('job refused: ' + JSON.stringify(r.d));
    return r.d.item;
  };
  w.rec = () => JSON.parse(store.get('auto:' + email) || '{"items":[],"results":[]}');
  w.tick = async () => { now = w; w.prompts = []; const r = w.rec(); const due = Math.max(...r.items.filter(i => i.active).map(i => i.next || 0), Date.now()); await W.runDueAutomations(w.env, due + 1000); return w.rec(); };
  /* Every sign-in that reached a company it does not belong to. */
  w.astray = () => w.handed.filter(h => (h.token.startsWith('MS-') && h.host !== 'graph.microsoft.com') || (h.token.startsWith('G-') && !/(^|\.)googleapis\.com$/.test(h.host)));
  return w;
}

let now = null;
const J = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = async (url, init) => {
  const u = new URL(String(url && url.url ? url.url : url)), w = now;
  const token = String(((init && init.headers) || {}).Authorization || '').replace(/^Bearer /, '');
  if (/^(G|MS)-/.test(token)) w.handed.push({ host: u.hostname, path: u.pathname, token });
  /* The providers' own sign-in addresses. */
  for (const id of ['google', 'microsoft']) if (W.CONN_PROVIDERS[id].token === u.href) {
    const f = new URLSearchParams(String(init.body || ''));
    if (f.get('grant_type') === 'refresh_token') return w.dead.has(f.get('refresh_token')) ? J({ error: 'invalid_grant' }, 400) : J({ access_token: id === 'google' ? 'G-AT' : 'MS-AT', expires_in: 3600 });
    return J(w.grant);
  }
  if (u.href.startsWith('https://oauth2.googleapis.com/revoke')) return J({});
  if (u.href.startsWith('https://oauth2.googleapis.com/tokeninfo')) return J({ aud: 'google-id', email: w.gname || 'alex@gmail.example' });
  if (u.hostname === 'graph.microsoft.com') return w.graph.handle(u.href, init);
  if (/googleapis\.com$/.test(u.hostname)) {
    if (!token.startsWith('G-')) return J({ error: { code: 401, message: 'Invalid Credentials' } }, 401);
    if (u.pathname.includes('/calendar/')) return J({ items: w.gcal });
    if (u.pathname.endsWith('/messages/send')) { w.gsent.push(JSON.parse(init.body).raw); return J({ id: 'sent1', labelIds: ['SENT'] }); }
    if (u.pathname.endsWith('/messages')) {
      const q = u.searchParams.get('q') || '', a = /after:(\d+)/.exec(q), b = /before:(\d+)/.exec(q);
      const lo = a ? +a[1] * 1000 : 0, hi = b ? +b[1] * 1000 : Infinity;
      return J({ messages: w.gmail.filter(x => x.at > lo && x.at < hi).sort((x, y) => y.at - x.at).slice(0, 25).map(x => ({ id: x.id })) });
    }
    const m = w.gmail.find(x => x.id === decodeURIComponent(u.pathname.split('/').pop()));
    return m ? J({ id: m.id, internalDate: String(m.at), snippet: m.preview || '', labelIds: ['INBOX', 'UNREAD'], payload: { headers: [{ name: 'From', value: m.from }, { name: 'Subject', value: m.subject }, { name: 'Date', value: new Date(m.at).toUTCString() }] } }) : J({}, 404);
  }
  let b = {}; try { b = JSON.parse(String((init && init.body) || '{}')); } catch (e) { /* not a model call */ }
  const m = (b.messages || [])[0];
  if (m) { w.prompts.push(typeof m.content === 'string' ? m.content : JSON.stringify(m.content)); return J({ content: [{ text: w.said }], usage: { input_tokens: 900, output_tokens: 40 } }); }
  return J({ ok: true });
};
const G = (n, from, subject, at) => ({ id: 'g' + n, from, subject, at });
const rows = (text) => (String(text).match(/^- /gm) || []).length;

section('An Outlook inbox is read by the job that asked for it');
{
  const w = await world('outlook@test.com');
  await w.connect('microsoft', ['mail.read']);
  const T = Date.now() - 5 * HOUR;
  w.graph.mail(1, 'Ana Ruiz <ana@supplier.example>', 'Quote for the new shelves', T, 'Here is the price we talked about.');
  w.graph.mail(2, 'Bank <news@bank.example>', 'Your statement is ready', T + HOUR);
  await w.job('Summarise my inbox each morning');
  let r = await w.tick();
  ok(w.prompts.length === 1 && /Quote for the new shelves/.test(w.prompts[0]) && /Your statement is ready/.test(w.prompts[0]), 'both messages reach the run', (w.prompts[0] || '').slice(0, 300));
  ok(/From Ana Ruiz <ana@supplier\.example>/.test(w.prompts[0] || '') && /Here is the price we talked about/.test(w.prompts[0] || ''), 'with who sent it and its first line', true);
  ok(!/THE WHOLE BODY OF/.test(w.prompts[0] || '') && w.graph.asked.every(a => !/body(,|$)/i.test(a.q.$select || 'body')), 'and never the whole message, which was not asked for', w.graph.asked.map(a => a.q.$select));
  ok(!/COULD NOT SEE/.test(w.prompts[0] || ''), 'nothing is reported as out of reach', true);
  ok(!w.astray().length, 'and Microsoft’s sign-in went nowhere but Microsoft', w.astray());
  ok((r.results || []).length === 1 && !r.items[0].lastError, 'the result is there to read', r.items[0].lastError);

  await w.tick();
  ok(w.prompts.length === 1 && /nothing has arrived since the last run/i.test(w.prompts[0]) && !/Quote for the new shelves/.test(w.prompts[0]), 'the next run does not report the same mail again', (w.prompts[0] || '').slice(0, 200));
  w.graph.mail(3, 'Ms Lee <lee@school.example>', 'Trip on Friday', Date.now() - 1000);
  await w.tick();
  ok(/Trip on Friday/.test(w.prompts[0]) && !/Quote for the new shelves/.test(w.prompts[0]), 'only what is new', (w.prompts[0] || '').slice(0, 300));
}

section('More mail than one page: nothing is lost under it');
{
  const w = await world('busy@test.com');
  await w.connect('microsoft', ['mail.read']);
  const T = Date.now() - 40 * HOUR;
  w.graph.mail(0, 'a@x.example', 'The first one', T);
  await w.job('Summarise my inbox each morning');
  await w.tick();
  for (let i = 1; i <= 60; i++) w.graph.mail(i, 's' + i + '@x.example', 'Message number ' + i + '.', T + HOUR + i * 60000);
  const seen = new Map();
  for (let run = 0; run < 6; run++) { await w.tick(); for (const m of (w.prompts[0] || '').matchAll(/Message number (\d+)\./g)) seen.set(m[1], (seen.get(m[1]) || 0) + 1); }
  ok(seen.size === 60, 'all sixty are reported over the next runs', seen.size);
  ok([...seen.values()].every(n => n === 1), 'each of them once', [...seen.entries()].filter(e => e[1] > 1).slice(0, 5));

  /* A mailing list and a till can both write in the same second. */
  const burst = T + 20 * HOUR;
  for (let i = 100; i < 160; i++) w.graph.mail(i, 'till@shop.example', 'Message number ' + i + '.', burst);
  const same = new Set();
  for (let run = 0; run < 8; run++) { await w.tick(); for (const m of (w.prompts[0] || '').matchAll(/Message number (1\d\d)\./g)) same.add(m[1]); }
  ok(same.size >= 25, 'sixty in one second: what one page holds is reported', same.size);
  const settled = JSON.parse(w.store.get('ingest:busy@test.com'));
  ok(Object.values(settled.src).every(s => !s.gap), 'and it does not ask for that second for ever', settled.src);
}

section('An Outlook calendar: the job runs, on the person’s own clock');
{
  const w = await world('planner@test.com');
  await w.connect('microsoft', ['calendar.read']);
  const c = await W._autoConnected(w.env, w.email);
  ok(W._autoNeedsFor({ detail: 'Plan my week from my calendar', uses: ['calendar.read'] }, c).ready, 'an Outlook calendar is a calendar: the job is not told to connect Google', W._autoNeedsFor({ detail: 'Plan my week from my calendar', uses: ['calendar.read'] }, c).missing);
  const day = Math.floor(Date.now() / 86400e3) * 86400e3 + 2 * 86400e3;
  w.graph.event(1, 'Dentist', day + 14.5 * HOUR, day + 15 * HOUR, { where: 'Main Street 4' });
  w.graph.event(2, 'Launch review', day + 38 * HOUR, day + 39 * HOUR, { guests: 6 });
  w.graph.event(3, 'Public holiday', day + 48 * HOUR, day + 72 * HOUR, { allDay: true });
  w.graph.event(4, 'Cancelled lunch', day + 12 * HOUR, day + 13 * HOUR, { cancelled: true });
  w.graph.event(5, 'Far away', day + 30 * 86400e3, day + 30 * 86400e3 + HOUR);
  await w.job('Plan my week from my calendar', { repeat: 'daily', sched: { cad: 'daily', hour: 7, minute: 0, tz: 'America/Bogota' } });
  await w.tick();
  const p = w.prompts[0] || '';
  ok(/Dentist/.test(p) && /at Main Street 4/.test(p) && /Launch review/.test(p) && /6 people/.test(p), 'the events are there, with where and how many', p.slice(0, 500));
  const date = new Date(day).toISOString().slice(0, 10);
  ok(p.includes(date + 'T09:30:00-05:00'), 'half past two in London’s winter is half past nine in Bogota, and says so', (p.match(/^- .*Dentist.*$/m) || [''])[0]);
  ok(new RegExp('- ' + new Date(day + 48 * HOUR).toISOString().slice(0, 10) + ' to [0-9-]{10} \\| Public holiday').test(p), 'an all-day event is a day, not midnight', (p.match(/^- .*Public holiday.*$/m) || [''])[0]);
  ok(!/Cancelled lunch/.test(p) && !/Far away/.test(p), 'a cancelled one is not on the plan, nor one weeks away', true);
  ok(!w.astray().length, 'and the sign-in went only to Microsoft', w.astray());
}

section('Watching Outlook: new mail and new events start the job, and only those');
{
  const w = await world('watcher@test.com');
  await w.connect('microsoft', ['mail.read', 'calendar.read']);
  const T = Date.now() - 3 * HOUR;
  w.graph.mail(1, 'Ms Lee <landlord@homes.example>', 'Rent for October', T);
  await w.job('Summarise what my landlord is asking for.', { when: { from: ['landlord@homes.example'] } });
  await w.tick();
  ok(!w.prompts.length && !w.rec().results.length, 'mail that was already there does not start it', w.prompts.length);
  w.graph.mail(2, 'Shop <shop@store.example>', 'Your order shipped', Date.now() - 900);
  w.graph.mail(3, 'Ms Lee <landlord@homes.example>', 'Meter reading please', Date.now() - 800);
  await w.tick();
  ok(w.prompts.length === 1 && /Meter reading please/.test(w.prompts[0]) && !/Your order shipped/.test(w.prompts[0]), 'the landlord’s new message does, and is all it is given', (w.prompts[0] || '').slice(0, 300));
  await w.tick();
  ok(!w.prompts.length, 'once', w.prompts.length);

  const v = await world('events@test.com');
  await v.connect('microsoft', ['calendar.read']);
  const at = Date.now() + 26 * HOUR;
  v.graph.event(1, 'Interview with Ana', at, at + HOUR);
  await v.job('Tell me what to prepare.', { when: { source: 'calendar', words: ['interview'] } });
  await v.tick();
  ok(!v.prompts.length, 'an event that was already there does not start it', v.prompts.length);
  v.graph.event(2, 'Second interview', at + HOUR, at + 2 * HOUR);
  await v.tick();
  ok(v.prompts.length === 1 && /Second interview/.test(v.prompts[0]) && !/Interview with Ana/.test(v.prompts[0]), 'a new one does, though the two have ids that begin the same', (v.prompts[0] || '').slice(0, 300));
}

section('Two mailboxes are two mailboxes');
{
  const w = await world('two@test.com');
  await w.connect('google', ['mail.read']);
  await w.connect('microsoft', ['mail.read'], { refresh_token: 'R-ms' });
  const T = Date.now() - 5 * HOUR;
  w.gmail = [G(1, 'aunt@family.example', 'Dinner on Sunday', T)];
  w.graph.mail(1, 'Boss <boss@work.example>', 'Numbers for Q3', T + 1000);
  await w.job('Summarise my inbox each morning');
  await w.tick();
  const p = w.prompts[0] || '';
  ok(/Dinner on Sunday/.test(p) && /Numbers for Q3/.test(p), 'both are read', p.slice(0, 500));
  ok(/REAL INBOX \[Gmail, alex@gmail\.example\]/.test(p) && /REAL INBOX \[Outlook\]/.test(p), 'and each list says which mailbox it is', (p.match(/^.*REAL INBOX.*$/gm) || []));
  ok(!w.astray().length, 'each asked with its own sign-in', w.astray());
  w.gmail.push(G(2, 'aunt@family.example', 'Bring the cake', Date.now() - 1000));
  await w.tick();
  ok(/Bring the cake/.test(w.prompts[0]) && !/Dinner on Sunday|Numbers for Q3/.test(w.prompts[0]), 'each keeps its own place', (w.prompts[0] || '').slice(0, 400));

  /* One of them is taken back at the provider. */
  w.dead.add('R-ms');
  const conn = JSON.parse(w.store.get('conn:two@test.com'));
  const real = Date.now;
  try {
    Date.now = () => real() + 2 * HOUR;               // both sign-ins have run out; only one can be renewed
    w.gmail.push(G(3, 'aunt@family.example', 'See you there', real() + HOUR));
    await w.tick();
  } finally { Date.now = real; }
  const q = w.prompts[0] || '';
  ok(/See you there/.test(q), 'the one that works is still read', q.slice(0, 300));
  ok(/COULD NOT SEE SOME OF WHAT THIS JOB NEEDS/.test(q) && /Outlook: the connection stopped working and needs reconnecting/.test(q), 'and the run is told which one it could not see', (q.match(/^- mail\.read.*$/m) || [''])[0]);
  ok(Object.keys(conn).length === 2, 'neither was lost', Object.keys(conn));
}

section('Reconnecting works');
{
  const w = await world('again@test.com');
  const old = await w.connect('google', ['mail.read', 'calendar.read'], { access_token: 'G-OLD', refresh_token: 'R-old', scope: 'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/calendar.readonly' });
  w.dead.add('R-old');
  await W.DB.put(w.env, W.CONN_KV, w.email, Object.fromEntries(Object.entries(JSON.parse(w.store.get('conn:' + w.email))).map(([k, v]) => [k, Object.assign({}, v, { broken: 'invalid_grant' })])));
  const fresh = await w.connect('google', ['mail.read', 'calendar.read'], { scope: 'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/calendar.readonly' });
  now = w;
  const got = await W.connUse(w.env, w.email, 'mail.read', 't', { attended: true });
  ok(got.ok && got.id === fresh && got.token === 'G-AT', 'the new sign-in is the one used', got);
  const l = (await w.post('/v1/connect/list')).d.items;
  ok(l.length === 1 && l[0].id === fresh, 'and the dead one it replaces is gone from the list', l.map(x => x.id + (x.broken ? ' broken' : '')));
  ok(old !== fresh, 'they were two', true);
}
{
  /* What the new one does not cover is not thrown away in silence. */
  const w = await world('part@test.com');
  await w.connect('google', ['mail.read', 'calendar.read'], { scope: 'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/calendar.readonly' });
  const mark = async () => W.DB.put(w.env, W.CONN_KV, w.email, Object.fromEntries(Object.entries(JSON.parse(w.store.get('conn:' + w.email))).map(([k, v]) => [k, Object.assign({}, v, { broken: 'invalid_grant' })])));
  await mark();
  await w.connect('google', ['mail.read'], { scope: 'https://www.googleapis.com/auth/gmail.readonly' });
  let l = (await w.post('/v1/connect/list')).d.items;
  ok(l.length === 2 && l.some(x => x.broken), 'a sign-in that allows less leaves the old one listed, still marked as not working', l.map(x => [x.scopes.join('+'), !!x.broken]));
  w.gname = 'work@company.example';
  await mark();
  await w.connect('google', ['mail.read', 'calendar.read'], { scope: 'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/calendar.readonly' });
  l = (await w.post('/v1/connect/list')).d.items;
  ok(l.filter(x => x.broken && x.account === 'alex@gmail.example').length === 2, 'and signing in to another account does not remove this one’s', l.map(x => [x.account, !!x.broken]));
}

section('Sending from Gmail uses Gmail, whatever else is connected');
{
  const w = await world('sender@test.com');
  await w.connect('microsoft', ['mail.read', 'mail.send']);
  const send = (n) => w.post('/v1/connect/act', { action: 'gmail.send', args: { to: 'ana@client.example', subject: 'Hello', body: 'Hi Ana' } }, { 'Idempotency-Key': 'key-for-this-send-' + n });
  const none = await send(1);
  ok(none.status === 409 && none.d.error === 'not_connected', 'with only Outlook connected it says Gmail is not', none.d);
  ok(!w.handed.some(h => /googleapis/.test(h.host)), 'and Google is asked nothing', w.handed);
  await w.connect('google', ['mail.read', 'mail.send'], { scope: 'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send' });
  const sent = await send(2);
  ok(sent.status === 200 && sent.d.ok && w.gsent.length === 1, 'with both, it goes, though Outlook was connected first', sent.d);
  ok(!w.astray().length, 'on Google’s own sign-in', w.astray());
}
{
  const names = Object.keys(W.CONN_ACTIONS);
  ok(names.length >= 15 && names.every(n => { const p = W.CONN_ACTIONS[n].provider; return (Array.isArray(p) ? p : [p]).every(x => W.CONN_PROVIDERS[x]); }), 'every action says whose service it is for', names.filter(n => !W.CONN_ACTIONS[n].provider));
}

if (report('a-job-reads-the-account-it-was-given') > 0) process.exitCode = 1;
done();
