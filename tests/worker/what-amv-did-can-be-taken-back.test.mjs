import { withAuthOnly } from '../lib/auth-object.mjs';
// Build 15: model healthy revocation authority explicitly; assertions are unchanged.
/* WHAT AMV DID CAN BE TAKEN BACK - OR AMV SAYS WHY NOT.

   Every write on a connected account comes back with a receipt: whether it
   was checked, and either a signed ticket that takes it back or the sentence
   saying why nothing can. Taking it back is itself read back, and it refuses to
   put AMV's "before" over somebody's later work.

   The provider below is a small model of the real ones: events that can be
   deleted, a branch that can move, a range of cells that can be edited by
   somebody else in between. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const SRC = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8');
const harness = join(__dir, '.build', 'takeback.harness.mjs');
writeFileSync(harness, SRC + '\nexport { CONN_ACTIONS, CONN_KV, DB, connSeal, revokeUserTokens, _actContractProblems, _actOutcomes, monthKey };\n');
const W = await import(harness + '?t=' + Date.now());

/* ── The provider ─────────────────────────────────────────────────────── */
const events = new Map(), refs = new Map(), cells = new Map(), issues = new Map(), slack = new Map();
let stubborn = false;                      // accepts a delete and keeps the thing
let deafSheet = false;                     // accepts cells and keeps the old ones
const sent = [];
const J = (o, status) => new Response(status === 204 ? null : JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = async (url, init) => {
  const u = String(url), m = (init && init.method) || 'GET';
  sent.push(m + ' ' + u); 
  const body = init && init.body ? JSON.parse(init.body) : {};
  let x;
  if (m === 'POST' && /gmail\/v1\/users\/me\/messages\/send$/.test(u)) return J({ id: 'm1', labelIds: ['SENT'] });
  if (m === 'POST' && /calendar\/v3\/calendars\/primary\/events$/.test(u)) { events.set('e1', 'confirmed'); return J({ id: 'e1', htmlLink: 'https://cal/e1' }); }
  if ((x = u.match(/calendar\/v3\/calendars\/primary\/events\/([^/?]+)/))) {
    if (m === 'DELETE') { if (!stubborn) events.delete(x[1]); return J(null, 204); }
    return events.has(x[1]) ? J({ id: x[1], status: events.get(x[1]) }) : J({ error: {} }, 410);
  }
  if (/\/git\/ref\/heads\/main$/.test(u)) return J({ object: { sha: 'base0' } });
  if ((x = u.match(/\/git\/refs?\/heads\/(.+)$/))) {
    const b = decodeURIComponent(x[1]);
    if (m === 'DELETE') { refs.delete(b); return J(null, 204); }
    return refs.has(b) ? J({ object: { sha: refs.get(b) } }) : J({ message: 'Not Found' }, 404);
  }
  if (/\/git\/blobs$/.test(u)) return J({ sha: 'blob0' });
  if (/\/git\/trees$/.test(u)) return J({ sha: 'tree0' });
  if (/\/git\/commits$/.test(u)) return J({ sha: 'commit0000000aaaa' });
  if (/\/git\/refs$/.test(u)) { refs.set(body.ref.replace('refs/heads/', ''), 'commit0000000aaaa'); return J({ ref: body.ref }); }
  if (m === 'POST' && /\/issues$/.test(u)) { issues.set(5, { number: 5, title: body.title, state: 'open' }); return J({ number: 5, html_url: 'https://github.com/o/r/issues/5' }); }
  if ((x = u.match(/\/issues\/(\d+)$/))) {
    const i = issues.get(+x[1]);
    if (m === 'PATCH') i.state = body.state;
    return J(i);
  }
  if (/slack\.com\/api\/chat\.postMessage$/.test(u)) {
    if (body.channel === '#nope') return J({ ok: false, error: 'channel_not_found' });
    slack.set('C1:9.9', body.text); return J({ ok: true, ts: '9.9', channel: 'C1' });
  }
  if (/slack\.com\/api\/chat\.delete$/.test(u)) { if (!stubborn) slack.delete(body.channel + ':' + body.ts); return J({ ok: true }); }
  if ((x = u.match(/slack\.com\/api\/chat\.getPermalink\?channel=([^&]+)&message_ts=(.+)$/)))
    return J(slack.has(decodeURIComponent(x[1]) + ':' + decodeURIComponent(x[2])) ? { ok: true, permalink: 'https://x.slack.com/p' } : { ok: false, error: 'message_not_found' });
  if ((x = u.match(/v4\/spreadsheets\/([^/]+)\/values\/([^?]+)/))) {
    const k = decodeURIComponent(x[2]);
    if (m === 'PUT' && deafSheet) return J({ updatedRange: k, updatedCells: body.values.flat().length });
    if (m === 'PUT') { cells.set(k, JSON.parse(JSON.stringify(body.values))); return J({ updatedRange: k, updatedCells: body.values.flat().length }); }
    return J({ range: k, values: cells.get(k) || [] });
  }
  return J({});
};

/* ── The account ──────────────────────────────────────────────────────── */
const outcomes = new Map();
const claims = new Set();
let claimsDown = false;
function mkEnv() {
  const m = new Map();
  return {
    AMV_KV: {
      async get(k) { return m.has(k) ? m.get(k) : null; },
      async put(k, v) { m.set(k, v); },
      async delete(k) { m.delete(k); },
      async list({ prefix } = {}) { return { keys: [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; },
    },
    /* Every other counter answers as before; the outcome tallies keep their
       numbers, so the owner's figure can be read at the end. */
    AMV_COUNTER: withAuthOnly({ idFromName: (n) => n, get: (n) => ({ async fetch(_u, init) {
      if (String(n).startsWith('actout:')) {
        const b = JSON.parse(init.body);
        if (b.op === 'incr') outcomes.set(n, (outcomes.get(n) || 0) + (b.amount || 0));
        return new Response(JSON.stringify({ value: outcomes.get(n) || 0 }));
      }
      { const b = JSON.parse(init.body);
        if (b.op === 'claim') {
          if (claimsDown) return new Response('down', { status: 503 });
          if (claims.has(n)) return new Response(JSON.stringify({ claimed: false }));
          claims.add(n); return new Response(JSON.stringify({ claimed: true, owner: 'o' })); }
        /* Given back by its holder, as the real object does: a record lock
           is never held for ever (connections are written only under it
           since the Build 16 audit, SEC-13). */
        if (b.op === 'release') { claims.delete(n); return new Response(JSON.stringify({ ok: true })); } }
      return new Response(JSON.stringify({ allowed: true, value: 0 })); } }) }),
    JWT_SECRET: 'j'.repeat(40), ADMIN_TOKEN: 'a', APP_URL: 'https://amv.test',
    CONNECT_KEY: 'test-connect-key', GOOGLE_CLIENT_ID: 'gid', GOOGLE_CLIENT_SECRET: 'gsec',
    GH_CLIENT_ID: 'ghid', GH_CLIENT_SECRET: 'ghsec', SLACK_CLIENT_ID: 'sid', SLACK_CLIENT_SECRET: 'ssec',
  };
}
const ctx = { waitUntil() {}, passThroughOnException() {} };
const req = (env, path, body, tok) => W.default.fetch(new Request('https://api.amv.test' + path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '45.45.45.45', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
  /* A fresh key per action, as the page sends (CONN-031); a test that names one keeps it. */
  body: JSON.stringify(path === '/v1/connect/act' && body && !body.noKey && !body.idempotencyKey ? Object.assign({ idempotencyKey: 'tk' + Math.random().toString(36).slice(2).padEnd(18, '0') }, body) : body),
}), env, ctx);
const jsonOf = async (r) => { try { return await r.json(); } catch (e) { return {}; } };
const env = mkEnv();
async function account(email) {
  const tok = (await jsonOf(await req(env, '/auth/signup', { email, name: 'Me', password: 'A-real-Passw0rd!' }))).token;
  const sealed = await W.connSeal(env, { access: 'provider-token', exp: Date.now() + 3600e3 });
  /* Three accounts, as it takes: this was one Google sign-in that could also push
     to GitHub and post to Slack, which no provider gives - and it is how an action
     using the wrong company's sign-in went unnoticed (Dec 22). */
  await W.DB.put(env, W.CONN_KV, email, {
    c1: { provider: 'google', sealed, unattended: false, scopes: ['mail.send', 'calendar.write', 'drive.write'] },
    c2: { provider: 'github', sealed, unattended: false, scopes: ['code.write', 'issues.write'] },
    c3: { provider: 'slack', sealed, unattended: false, scopes: ['slack.write'] } });
  return tok;
}
const ME = 'me@example.com', OTHER = 'other@example.com';
const tok = await account(ME);
const otherTok = await account(OTHER);
const act = async (action, args, t) => { const r = await req(env, '/v1/connect/act', { action, args }, t || tok); return { status: r.status, d: await jsonOf(r) }; };
const undo = async (token, t) => { const r = await req(env, '/v1/connect/undo', { token }, t || tok); return { status: r.status, d: await jsonOf(r) }; };

section('Every write answers "and how is this taken back?" - or does not load');
{
  const writes = Object.keys(W.CONN_ACTIONS).filter(n => W.CONN_ACTIONS[n].writes);
  ok(writes.length >= 9 && W._actContractProblems(W.CONN_ACTIONS).length === 0, 'the writes there are all answer it', [writes.length, W._actContractProblems(W.CONN_ACTIONS)]);
  const irr = writes.filter(n => W.CONN_ACTIONS[n].irreversible);
  ok(irr.includes('gmail.send') && irr.includes('outlook.send') && irr.includes('docs.edit') && irr.length === 3, 'only sending mail and a find-and-replace say they cannot be', irr);
  const bad = SRC.replace('const CONN_ACTIONS = {', "const CONN_ACTIONS = {\n  'test.forgot': { need: 'mail.send', writes: true, async run(){ return { verified: true }; } },");
  const p = join(__dir, '.build', 'takeback-bad.harness.mjs');
  writeFileSync(p, bad);
  let threw = '';
  try { await import(p + '?t=' + Date.now()); } catch (e) { threw = String(e.message || e); }
  ok(/test\.forgot writes, and neither declares an undo/.test(threw), 'a write added without one stops the Worker starting, naming it', threw.slice(0, 160));
  ok(/test\.forgot does not say whose service it is for/.test(threw), 'and so does one that does not say whose sign-in it uses', threw.slice(0, 200));
}

section('Adding an event comes back with a way to take it back, and taking it back is checked');
{
  const r = await act('calendar.create', { title: 'Lunch', start: '2026-11-01T12:00:00Z', end: '2026-11-01T13:00:00Z' });
  ok(r.status === 200 && r.d.receipt && r.d.receipt.status === 'done', 'done, as checked', r.d.receipt);
  ok(r.d.receipt.undo && typeof r.d.receipt.undo.token === 'string' && r.d.receipt.undo.label === 'Delete the event' && r.d.receipt.undo.until > Date.now(),
     'with a ticket that says what taking it back does', r.d.receipt.undo && r.d.receipt.undo.label);
  const forOther = await undo(r.d.receipt.undo.token, otherTok);
  ok(forOther.status === 410 && events.has('e1'), 'somebody else holding the ticket cannot use it, and nothing is deleted', [forOther.status, forOther.d]);
  const forged = await undo(r.d.receipt.undo.token.slice(0, -3) + 'AAA');
  ok(forged.status === 410 && events.has('e1'), 'nor can a ticket that was altered', forged.status);
  sent.length = 0;
  const u = await undo(r.d.receipt.undo.token);
  ok(u.status === 200 && u.d.undone === true && u.d.verified === true && !events.has('e1'), 'the owner takes it back, and it is gone', [u.status, u.d]);
  ok(sent.some(s => s.startsWith('DELETE ')) && sent.some(s => s.startsWith('GET ')), 'by deleting it and then looking', sent);
}

section('One ticket takes it back once, however often it is sent (Build 17 audit D17-004)');
{
  const r = await act('calendar.create', { title: 'Twice', start: '2026-11-02T12:00:00Z', end: '2026-11-02T13:00:00Z' });
  const t = r.d.receipt.undo.token;
  sent.length = 0;
  const [a, b] = await Promise.all([undo(t), undo(t)]);
  const deletes = sent.filter(s => s.startsWith('DELETE ')).length;
  ok(deletes === 1, 'two at once reach the provider once', [deletes, a.status, b.status]);
  const first = a.status === 200 ? a : b, second = a.status === 200 ? b : a;
  ok(first.status === 200 && first.d.undone === true, 'one is the taking back', first);
  ok(second.status === 409 || (second.status === 200 && second.d.repeat === true), 'the other is told it is under way, or what the first was told', second);
  sent.length = 0;
  const again = await undo(t);
  ok(again.status === 200 && again.d.repeat === true && again.d.undone === true && !sent.some(s => s.startsWith('DELETE ')),
     'sent again later, it is told the same and nothing reaches the provider', [again.status, again.d, sent]);
  const r2 = await act('calendar.create', { title: 'Busy', start: '2026-11-02T14:00:00Z' });
  claimsDown = true; sent.length = 0;
  const busy = await undo(r2.d.receipt.undo.token);
  claimsDown = false;
  ok(busy.status === 503 && busy.d.error === 'undo_busy' && !sent.some(s => s.startsWith('DELETE ')),
     'and when AMV cannot check whether it was used, it is a try-again - never a second run', [busy.status, busy.d]);
  const later = await undo(r2.d.receipt.undo.token);
  ok(later.status === 200 && later.d.undone === true, 'which then works', [later.status, later.d]);
}

section('A take-back that could not start gives the ticket back; one that broke midway is not run again (Build 17 audit D17-004)');
{
  const r = await act('calendar.create', { title: 'Gone', start: '2026-11-02T15:00:00Z' });
  const t = r.d.receipt.undo.token;
  const keep = await W.DB.get(env, W.CONN_KV, ME);
  await W.DB.put(env, W.CONN_KV, ME, {});
  sent.length = 0;
  const off = await undo(t);
  await W.DB.put(env, W.CONN_KV, ME, keep);
  ok(off.status === 409 && !sent.some(s => s.startsWith('DELETE ')), 'with the connection gone nothing reaches the provider', [off.status, off.d]);
  const on = await undo(t);
  ok(on.status === 200 && on.d.undone === true, 'and the same ticket works once it is back', [on.status, on.d]);
  const r2 = await act('calendar.create', { title: 'Breaks', start: '2026-11-02T16:00:00Z' });
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { if ((init && init.method) === 'DELETE') throw new TypeError('connection reset'); return realFetch(url, init); };
  const broke = await undo(r2.d.receipt.undo.token);
  globalThis.fetch = realFetch;
  ok(broke.status === 502 && broke.d.error === 'undo_failed', 'a provider that broke midway is said as unconfirmed', [broke.status, broke.d]);
  sent.length = 0;
  const again = await undo(r2.d.receipt.undo.token);
  ok(again.status === 502 && again.d.repeat === true && !sent.some(s => s.startsWith('DELETE ')), 'and the ticket is not run blind a second time', [again.status, again.d]);
}

section('A take-back the provider accepted and did not do is not "undone"');
{
  const r = await act('calendar.create', { title: 'Dinner', start: '2026-11-02T19:00:00Z' });
  stubborn = true;
  const u = await undo(r.d.receipt.undo.token);
  stubborn = false;
  ok(u.status === 502 && u.d.error === 'not_confirmed' && u.d.ok !== true, 'it says the event is still there', [u.status, u.d]);
}

section('Sent mail says it cannot be called back, and offers nothing that pretends to');
{
  const r = await act('gmail.send', { to: 'friend@example.com', subject: 'Hi', body: 'Hello' });
  ok(r.status === 200 && r.d.receipt.undo === null && /cannot be called back/.test(r.d.receipt.irreversible || ''), 'no ticket, and the reason', r.d.receipt);
}

section('A branch AMV pushed is deleted only while it is still only AMV\'s');
{
  const push = { repo: 'o/r', base: 'main', branch: 'amv-a', message: 'm', files: [{ path: 'a.txt', content: 'x' }] };
  let r = await act('github.push', push);
  ok(r.status === 200 && r.d.receipt.undo && !('_sha' in r.d.result), 'pushed, with a ticket, and the full commit id stays on the server', r.d.result);
  refs.set('amv-a', 'someone-elses-commit');
  sent.length = 0;
  let u = await undo(r.d.receipt.undo.token);
  ok(u.status === 409 && u.d.error === 'changed_since' && refs.get('amv-a') === 'someone-elses-commit', 'somebody pushed to it since: it stays, and AMV says why', [u.status, u.d]);
  ok(!sent.some(s => s.startsWith('DELETE ')), 'and nothing was deleted', sent);
  r = await act('github.push', { ...push, branch: 'amv-b' });
  u = await undo(r.d.receipt.undo.token);
  ok(u.status === 200 && u.d.verified === true && !refs.has('amv-b'), 'untouched since: deleted, and checked gone', [u.status, u.d]);
}

section('An issue AMV opened is closed - the label says close, because that is what happens');
{
  const r = await act('github.issue.create', { repo: 'o/r', title: 'A bug', body: '' });
  ok(r.d.receipt.undo && r.d.receipt.undo.label === 'Close the issue', 'the label says close', r.d.receipt.undo);
  const u = await undo(r.d.receipt.undo.token);
  ok(u.status === 200 && u.d.verified === true && issues.get(5).state === 'closed', 'closed, and read back closed', [u.status, u.d, issues.get(5)]);
}

section('A Slack message is posted, found again, and can be deleted - or Slack\'s refusal is said in Slack\'s words');
{
  let r = await act('slack.post', { channel: '#team', text: 'Release notes' });
  ok(r.status === 200 && r.d.receipt.status === 'done' && r.d.result.link && r.d.receipt.undo && r.d.receipt.undo.label === 'Delete the message',
     'posted, with its link read back, and a way to delete it', [r.status, r.d.result, r.d.receipt && r.d.receipt.undo && r.d.receipt.undo.label]);
  let u = await undo(r.d.receipt.undo.token);
  ok(u.status === 200 && u.d.verified === true && !slack.has('C1:9.9'), 'deleted, and Slack no longer has it', [u.status, u.d]);
  r = await act('slack.post', { channel: '#team', text: 'Again' });
  stubborn = true; u = await undo(r.d.receipt.undo.token); stubborn = false;
  ok(u.status === 502 && u.d.error === 'not_confirmed', 'a delete Slack accepted and did not do is not "undone"', [u.status, u.d]);
  r = await act('slack.post', { channel: '#nope', text: 'Hello' });
  ok(r.status === 502 && r.d.code === 'slack_channel_not_found' && /no channel called #nope/.test(r.d.message || '') && /Nothing was posted/.test(r.d.message || ''), 'a refusal says what Slack said, in words, and that nothing went out', r.d);
  r = await act('slack.post', { text: 'Hello' });
  ok(r.status === 400 && /which Slack channel/.test(r.d.message || ''), 'and no channel is never a guessed one', r.d);
}

section('A sheet goes back to what it said - unless somebody has written in it since');
{
  const R = 'Budget!A1:B2';
  cells.set(R, [['Rent', '=B1*2'], ['Food', '']]);
  let r = await act('sheets.write', { fileId: 'sheet1234567890', range: R, values: [['Rent', 1200], ['Food', 300]] });
  ok(r.status === 200 && r.d.receipt.status === 'done' && r.d.receipt.undo && !('_prior' in r.d.result) && !('_wrote' in r.d.result),
     'written and checked, with a ticket; the earlier cells travel in the ticket, not the answer', r.d.result);
  let u = await undo(r.d.receipt.undo.token);
  ok(u.status === 200 && u.d.verified === true, 'taken back and checked', [u.status, u.d]);
  ok(JSON.stringify(cells.get(R)) === JSON.stringify([['Rent', '=B1*2'], ['Food', '']]), 'the formula is a formula again, and the empty cell is empty', cells.get(R));

  r = await act('sheets.write', { fileId: 'sheet1234567890', range: R, values: [['Rent', 1300], ['Food', 310]] });
  cells.set(R, [['Rent', 1300], ['Food', 999]]);
  u = await undo(r.d.receipt.undo.token);
  ok(u.status === 409 && u.d.error === 'changed_since' && cells.get(R)[1][1] === 999, 'somebody changed a cell since: their number stays', [u.status, cells.get(R)]);

  deafSheet = true;
  r = await act('sheets.write', { fileId: 'sheet1234567890', range: 'Other!A1:A1', values: [['x']] });
  deafSheet = false;
  ok(r.status === 502 && r.d.error === 'not_confirmed' && r.d.result && !('_prior' in r.d.result) && !('_wrote' in r.d.result),
     'a write that did not take says so - and its answer still carries none of the cells kept for the undo', r.d);

  const big = Array.from({ length: 30 }, (_, i) => Array.from({ length: 20 }, (_, j) => i * j));
  r = await act('sheets.write', { fileId: 'sheet1234567890', range: 'Big!A1:T30', values: big });
  ok(r.status === 200 && r.d.receipt.undo === null && /Version history/.test(r.d.receipt.irreversible || ''),
     'too many cells to carry: no ticket, and it says where the way back is', r.d.receipt);
}

section('A write sent twice under one key happens once, and the second answer is the first (Nov 1 audit TASK-012)');
{
  const keyed = async (key, action, args) => {
    const r = await W.default.fetch(new Request('https://api.amv.test/v1/connect/act', { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '45.45.45.45', Authorization: 'Bearer ' + tok, 'Idempotency-Key': key },
      body: JSON.stringify({ action, args }) }), env, ctx);
    return { status: r.status, d: await jsonOf(r) };
  };
  const posts = () => sent.filter(x => /chat\.postMessage/.test(x)).length;
  sent.length = 0;
  const first = await keyed('lost-answer-0000000001', 'slack.post', { channel: '#team', text: 'Standup moved to 10' });
  ok(first.status === 200 && first.d.receipt && posts() === 1, 'the first one posts, with its receipt', [first.status, posts()]);
  /* The page never saw that answer, so it asks again with the same key. */
  const again = await keyed('lost-answer-0000000001', 'slack.post', { channel: '#team', text: 'Standup moved to 10' });
  ok(again.status === 200 && again.d.replayed === true && posts() === 1, 'asked again, nothing is posted a second time', [again.status, posts(), again.d.replayed]);
  ok(JSON.stringify(again.d.receipt) === JSON.stringify(first.d.receipt), 'and the answer is the same receipt, ticket and all', again.d.receipt);
  const other = await keyed('lost-answer-0000000001', 'slack.post', { channel: '#team', text: 'Something else' });
  ok(other.status === 409 && other.d.error === 'idempotency_conflict' && posts() === 1, 'the same key for a different write is refused, and nothing is posted', [other.status, other.d.error]);
  /* Running, or died mid-write: claimed, and no answer kept. Never run again. */
  claims.add('actidem:' + ME + ':in-flight-000000000001');
  const pending = await keyed('in-flight-000000000001', 'slack.post', { channel: '#team', text: 'x' });
  ok(pending.status === 409 && pending.d.error === 'idempotency_pending' && /may already have done it/.test(pending.d.message) && posts() === 1,
    'a write that may already have happened is not run again, and says to look first', [pending.status, pending.d]);
  claimsDown = true;
  const down = await keyed('no-atomic-00000000001', 'slack.post', { channel: '#team', text: 'y' });
  claimsDown = false;
  ok(down.status === 503 && down.d.error === 'idempotency_unavailable' && posts() === 1, 'with no way to make sure of once, it is not done at all', [down.status, down.d.error]);
  const bad = await keyed('short', 'slack.post', { channel: '#team', text: 'z' });
  ok(bad.status === 400 && posts() === 1, 'a malformed key is refused before anything happens', bad.status);
  /* A failure is kept under its key too: a refusal is not retried blind. */
  const nope1 = await keyed('refused-0000000000001', 'slack.post', { channel: '#nope', text: 'q' });
  const n = sent.length;
  const nope2 = await keyed('refused-0000000000001', 'slack.post', { channel: '#nope', text: 'q' });
  ok(nope1.status === 502 && nope2.status === 502 && nope2.d.replayed === true && sent.length === n, 'a refused write answered again from what was kept, without asking Slack again', [nope1.status, nope2.status, sent.length - n]);
  const p0 = posts();
  const plain = await act('slack.post', { channel: '#team', text: 'no key' });
  ok(plain.status === 200 && posts() === p0 + 1, 'a write without a key works as before', [plain.status, posts(), plain.d]);
}

section('Signing out everywhere ends the tickets too');
{
  /* Once already, so this account's sessions are a generation on: a ticket
     made now must carry that generation, or it would never work at all. */
  await W.revokeUserTokens(env, ME);
  const fresh = (await jsonOf(await req(env, '/auth/login', { email: ME, password: 'A-real-Passw0rd!' }))).token;
  const made = await act('calendar.create', { title: 'Soon', start: '2026-11-03T08:00:00Z' }, fresh);
  const back = await undo(made.d.receipt.undo.token, fresh);
  ok(back.status === 200 && back.d.verified === true, 'after signing out everywhere once, a new ticket still works', [back.status, back.d]);
  const r = await act('calendar.create', { title: 'Later', start: '2026-11-03T09:00:00Z' }, fresh);
  await W.revokeUserTokens(env, ME);
  const u = await undo(r.d.receipt.undo.token);
  ok(u.status !== 200 && events.has('e1'), 'a ticket from before is refused, and nothing is deleted', u.status);
}

section('The owner reads the same outcomes the person was told');
{
  /* Scale audit #50: work done is counted by what AMV could confirm, from the
     same places that decide what the person sees. Everything above made
     confirmed writes, writes the account accepted and did not do, and undos. */
  const o = await W._actOutcomes(env, W.monthKey());
  ok(o.verified >= 3, 'confirmed writes are counted', o);
  ok(o.not_confirmed >= 1, 'a write the account accepted and did not do is counted as such, not as done', o.not_confirmed);
  ok(o.undone >= 2 && o.undo_failed >= 1, 'undos are counted, and an undo that did not take is not an undo', [o.undone, o.undo_failed]);
  ok(o.verifiedRatePct > 0 && o.verifiedRatePct < 100, 'and the rate is confirmed over everything attempted', o.verifiedRatePct);
}

if (report('what-amv-did-can-be-taken-back') > 0) process.exitCode = 1;
done();
