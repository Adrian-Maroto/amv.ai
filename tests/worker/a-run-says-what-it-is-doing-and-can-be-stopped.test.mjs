/* A RUN SAYS WHAT IT IS DOING, AND CAN BE STOPPED (owner, Dec 23, queue 56).

   "Running now should be temporary live active work, like task title, current step, progress, or
   elapsed time, and stop control." There was nothing between "due" and "done" on the server, so the
   page had nothing true to show and nothing to stop. And two rules for where a result is said: "if
   they choose email, it shouldn't show up on AMV", and what is put away with an X stays away.

   Where a run says it is a counter object of the job's own, and here it is the real one: written on
   the account's record it was refused by the store, which takes one write a second to a key. */
import { accounts } from '../lib/accounts.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const { W, world } = await accounts('a-run-says-what-it-is-doing-and-can-be-stopped', '_autoSlotOf, AUTO_RUN_LEASE_S, _withAuto, autoStopRun');
/* What somebody does while the engine is at work. */
let during = null; const real = globalThis.fetch;
globalThis.fetch = async (u, init) => { let b = {}; try { b = JSON.parse(String((init && init.body) || '{}')); } catch (e) { /* not the engine */ } if (during && b.messages) { const f = during; during = null; await f(); } return real(u, init); };
const list = async (w) => (await w.post('/auto/list', {})).d;
const stop = async (w, id) => (await w.post('/auto/update', { action: 'stop', id })).d;
/* The record is changed the way the Worker changes it: a copy written past it is not believed. */
const change = (w, f) => W._withAuto(w.env, w.email, (r) => { f(r); }, { items: [], results: [] });
/* Every job that is on is due this moment, by the same clock the page's questions are answered by. */
const run = async (w) => { await change(w, r => r.items.forEach(x => { if (x.active && !x.waiting) x.next = Date.now() - 1; })); w.prompts = []; w.here(); return W.runDueAutomations(w.env, Date.now() + 1); };
const mark = (w, id, amount) => w.count(`autolive:${w.email}:${id}`, { op: 'session', windowMs: W.AUTO_RUN_LEASE_S * 1000, amount, cap: 199 });
const later = async (ms, f) => { const now = Date.now; Date.now = () => now() + ms; try { return await f(); } finally { Date.now = now; } };
/* What is asked of the counter, and what a suite does between two of those questions. */
const watch = (w, f) => { w.env.AMV_COUNTER.fault = async (name, b) => (String(name).startsWith('autolive:') ? (await f(b, name)) || null : null); };
const EMAIL = { EMAIL_API_KEY: 'k', RESET_EMAIL_FROM: 'AMV <hello@amv.test>' };
const letter = { id: 'm1', at: Date.now() - 36e5, from: 'Bea <bea@example.com>', subject: 'Friday', preview: 'Can you come?' };

section('While it runs');
{
  const w = await world('live@example.com'); await w.connect('google', ['mail.read']); w.gmail.push(letter);
  const j = await w.job('Every morning, summarize my unread email', { uses: ['mail.read'], repeat: 'daily' });
  ok(!(await list(w)).items[0].live, 'a job that is not running says nothing of the kind');
  const before = Date.now(), asked = [], puts = []; let seen = null, tasks = null;
  watch(w, b => { asked.push(b.op + (b.amount ? '+' + b.amount : '')); });
  during = async () => { const said = asked.length; seen = (await list(w)).items[0]; tasks = (await w.call('GET', '/v1/tasks')).d.tasks; asked.length = said; };
  await change(w, r => { r.items[0].next = Date.now() - 1; });
  const put = w.env.AMV_KV.put; w.env.AMV_KV.put = async (k, v, o) => { if (k === 'auto:' + w.email) puts.push(v); return put(k, v, o); };
  w.here(); await W.runDueAutomations(w.env, Date.now() + 1); w.env.AMV_KV.put = put; w.env.AMV_COUNTER.fault = null;
  ok(seen && seen.live && seen.live.step === 'write' && seen.live.at >= before - 5 && seen.live.at <= Date.now() && !seen.live.stopping, 'the list says it is running, since when, and what it is at', seen && seen.live);
  ok(tasks && tasks[0].status === 'running', 'and so does the one list of all background work', tasks && tasks[0].status);
  ok(asked.join() === 'clear,session+1,session+1,session+1,session+1,clear', 'it said it had started, was reading the mailbox, was writing, was done, and then nothing is left of it', asked);
  ok(puts.length === 1 && !/"live"|"stopAt"/.test(puts.join('')), 'the account’s record is written once by a run, and none of this is on it', { writes: puts.length });
  const after = (await list(w)).items[0]; ok(!after.live && after.runs === 1, 'once it is over the list says so', { live: after.live, runs: after.runs });
  ok(j.id === after.id && (await list(w)).results[0].outcome === 'in-app', 'the result is there', (await list(w)).results.map(r => r.outcome));
}
{
  const w = await world('looks@example.com'); await w.connect('google', ['mail.read']); w.gmail.push(letter);
  await w.job('Tell me when it comes', { when: { source: 'mail', from: ['somebody@else.example'] } }); let asked = 0; watch(w, () => { asked++; });
  await run(w); ok(asked === 0 && !(await list(w)).results.length, 'a watch that only looked, and found nothing, was no work to show', { asked });
}
{
  const w = await world('steps@example.com'); const t = await w.post('/auto/create', { steps: [{ title: 'Find', detail: 'Find three suppliers' }, { title: 'Compare', detail: 'Compare them', after: 0 }], approval: 'auto' });
  ok(t.status === 200, 'a task in two steps', t.d); let first = null, second = null;
  during = async () => { first = (await list(w)).items.map(x => x.live && x.live.step); during = async () => { second = (await list(w)).items.map(x => x.live && x.live.step); }; };
  await run(w); ok(first && first[0] === 'write' && !first[1], 'while the first is at work the second waits', first);
  ok(second && second[0] === 'end' && second[1] === 'write', 'the second begins in the same minute, before the record says it may, and is shown at work', second);
}

{
  /* The record is written once, after the last of them: until then only the mark says the first is over. */
  const w = await world('two@example.com'); await w.job('Tell me the top news', { repeat: 'daily' }); await w.job('Tell me about the weather', { repeat: 'daily' }); let seen = null, n = 0; const keep = globalThis.fetch;
  globalThis.fetch = async (u, init) => { if (/"messages"/.test(String((init && init.body) || ''))) { n++; if (n === 1) return new Response('{"error":"bad request"}', { status: 400 }); seen = (await list(w)).items.map(x => x.live && x.live.step); } return keep(u, init); };
  await run(w); globalThis.fetch = keep; ok(n === 2 && seen && seen[0] === 'end' && seen[1] === 'write', 'one that failed is not shown at work while the next one runs', { n, seen });
}

section('Stop, while it runs');
{
  const w = await world('stop@example.com', EMAIL); const j = await w.job('Tell me the top news', { repeat: 'daily', notify: 'email' });
  ok((await stop(w, j.id)).code === 'not_running', 'a job that is not running has nothing to stop, and that is what is said');
  let r = null, again = null, shown = null, task = null; w.said = 'The top news: a bridge opened.';
  during = async () => { r = await stop(w, j.id); shown = (await list(w)).items[0].live; task = (await w.call('GET', '/v1/tasks')).d.tasks[0].status; again = await stop(w, j.id); };
  await run(w); const d = await list(w), res = d.results[0];
  ok(r && r.ok && r.stopped === true, 'the press is told it was in time', r);
  ok(shown && shown.stopping === true && task === 'canceling' && again && again.stopped === true, 'the run shows that it is stopping, and a second press is told the same', { shown, task, again });
  ok(res.outcome === 'stopped' && res.out === '' && res.read === true, 'what came back is thrown away and the run is written down as stopped', res);
  ok(w.own.length === 0 && (await w.waiting()).approvals.length === 0, 'nothing went out: no email, no draft', { mail: w.own.length });
  const it = d.items[0]; ok(it.active && !it.live && !it.lastError && !(it.errors > 0) && it.next > Date.now(), 'the job itself goes on at its next time, and a stop is not a failure', { next: it.next > Date.now(), errors: it.errors, lastError: it.lastError });
  await run(w); ok((await list(w)).results[1].outcome === 'emailed' && w.own.length === 1, 'and its next run is delivered', (await list(w)).results.map(x => x.outcome));
}
{
  const w = await world('early@example.com'); await w.connect('google', ['mail.read']);
  const j = await w.job('Summarize my inbox', { uses: ['mail.read'], repeat: 'daily' });
  /* Pressed while it is still reading the mailbox: the engine is never asked. */
  let pressed = false, r = null;
  const keep = globalThis.fetch; globalThis.fetch = async (u, init) => { if (!pressed && /googleapis\.com.*\/messages/.test(String(u && u.url ? u.url : u))) { pressed = true; r = await stop(w, j.id); } return keep(u, init); };
  w.gmail.push(letter); await run(w); globalThis.fetch = keep;
  const d = await list(w); ok(pressed && r.stopped && w.prompts.length === 0 && d.results.length === 1 && d.results[0].outcome === 'stopped', 'stopped while it was reading: the engine is not asked at all', { r, asked: w.prompts.length, results: d.results.map(x => x.outcome) });
  ok(d.items[0].next > Date.now() && !d.items[0].live, 'and it is on for its next time', d.items[0].next > Date.now());
  /* The same with another job behind it, which runs before the record says anything. */
  await w.job('Tell me about the weather', { repeat: 'daily' }); pressed = false; let seen = null; globalThis.fetch = async (u, init) => { if (!pressed && /googleapis\.com.*\/messages/.test(String(u && u.url ? u.url : u))) { pressed = true; await stop(w, j.id); } return keep(u, init); };
  during = async () => { seen = (await list(w)).items.map(x => x.live && x.live.step); }; await run(w); globalThis.fetch = keep;
  ok(pressed && seen && seen[0] === 'end' && seen[1] === 'write', 'one that was stopped is not shown at work while the next one runs', seen);
}
{
  /* The engine is busy and the run tries again: a press in between is heard before it asks once more. */
  const w = await world('again@example.com'); const j = await w.job('Tell me the top news', { repeat: 'daily' }); let r = null, tries = 0; const keep = globalThis.fetch;
  globalThis.fetch = async (u, init) => { if (/"messages"/.test(String((init && init.body) || ''))) { tries++; if (tries === 1) { r = await stop(w, j.id); return new Response('{"error":"overloaded"}', { status: 529 }); } } return keep(u, init); };
  await run(w); globalThis.fetch = keep; const d = await list(w);
  ok(r.stopped && tries === 1 && d.results[0].outcome === 'stopped' && !d.items[0].errors, 'stopped before its second try: the engine is asked once, and it is no failure', { tries, out: d.results[0].outcome });
}

{
  /* They were told it is stopped, and then the engine broke. That is no failure of the job: five of those switch it off. */
  const w = await world('broke@example.com', EMAIL); const j = await w.job('Tell me the top news', { repeat: 'daily', notify: 'email' }); let r = null; const keep = globalThis.fetch;
  globalThis.fetch = async (u, init) => { if (/"messages"/.test(String((init && init.body) || ''))) { r = await stop(w, j.id); return new Response('{"error":"bad request"}', { status: 400 }); } return keep(u, init); };
  await run(w); globalThis.fetch = keep; const d = await list(w), it = d.items[0];
  ok(r.stopped && d.results.length === 1 && d.results[0].outcome === 'stopped' && d.results[0].read === true && d.results[0].out === '', 'stopped, and then the engine broke: it is written down as stopped, not as failed', d.results.map(x => [x.outcome, x.out]));
  ok(!it.errors && !it.lastError && it.active && it.next > Date.now() && it.next - Date.now() > 36e5 && !it.live, 'nothing is counted against the job, and it goes on at its own next time', { errors: it.errors, lastError: it.lastError, inHours: Math.round((it.next - Date.now()) / 36e5) });
}

section('Who comes first');
{
  const w = await world('late@example.com', EMAIL); const j = await w.job('Tell me the top news', { repeat: 'daily', notify: 'email' });
  await change(w, r => { r.items[0].next = Date.now() - 1; }); await mark(w, j.id, 4);
  ok((await list(w)).items[0].live.step === 'end' && (await stop(w, j.id)).code === 'finished', 'a press once its result is on its way is told it had finished');
  /* The page showed it at work, and it came to its end between that look and the press. */
  await w.count(`autolive:${w.email}:${j.id}`, { op: 'clear' }); await mark(w, j.id, 3); let slipped = false;
  watch(w, async (b, name) => { if (b.amount === 100 && !slipped) { slipped = true; await w.count(name, { op: 'session', windowMs: W.AUTO_RUN_LEASE_S * 1000, amount: 1, cap: 199 }); } });
  const r = await stop(w, j.id); w.env.AMV_COUNTER.fault = null;
  ok(slipped && r.ok && r.stopped === false && r.code === 'finished', 'also when it came to its end a moment before', r);
  ok(!(await list(w)).items[0].live.stopping, 'and it is not shown as stopping');
}
{
  /* The run is over and gone between the look and the press: a press must not leave a run behind that nobody started. */
  const w = await world('gone@example.com'); const j = await w.job('Tell me the top news', { repeat: 'daily' }); await change(w, r => { r.items[0].next = Date.now() - 1; });
  await mark(w, j.id, 3); let once = false; watch(w, async (b, name) => { if (b.amount === 100 && !once) { once = true; await w.count(name, { op: 'clear' }); await new Promise(x => setTimeout(x, 5)); } });
  const r = await stop(w, j.id); w.env.AMV_COUNTER.fault = null; ok(r.stopped === false && r.code === 'finished' && !(await list(w)).items[0].live, 'one that is over has finished, and nothing is shown at work', r);
}
{
  const w = await world('gone-job@example.com', EMAIL); const j = await w.job('Tell me the top news', { repeat: 'daily', notify: 'email' });
  during = async () => { await w.post('/auto/update', { action: 'delete', id: j.id }); }; await run(w);
  ok(w.own.length === 0 && !(await list(w)).items.length && (await list(w)).results.every(x => x.outcome === 'stopped'), 'a job removed in the middle of its run delivers nothing', { mail: w.own.length, results: (await list(w)).results.map(x => x.outcome) });
  const v = await world('cancelled@example.com', EMAIL); const k = await v.job('Tell me the top news', { repeat: 'daily', notify: 'email' }); let c = null;
  during = async () => { c = await v.post('/v1/tasks/cancel', { id: 'job:' + k.id }); }; await run(v);
  ok(c.status === 200 && v.own.length === 0 && (await list(v)).results[0].outcome === 'stopped' && !(await list(v)).items[0].active, 'and one cancelled as a task stops, and is switched off', { mail: v.own.length, results: (await list(v)).results.map(x => x.outcome) });
}

section('A run that was cut off');
{
  const w = await world('cut@example.com'); const j = await w.job('Tell me the top news', { repeat: 'daily' }), long = W.AUTO_RUN_LEASE_S * 1000;
  await change(w, r => { r.items[0].next = Date.now() - 1; }); await mark(w, j.id, 3);
  ok(await later(long - 60e3, async () => !!(await list(w)).items[0].live), 'a long one is still running');
  ok(await later(long + 5, async () => !(await list(w)).items[0].live && (await stop(w, j.id)).code === 'not_running'), 'past the longest a run may take its mark says nothing, and there is nothing to stop');
  const other = await world('other@example.com'); ok((await other.post('/auto/update', { action: 'stop', id: j.id })).status === 404, 'somebody else’s job cannot be stopped');
  ok((await W.autoStopRun(w.env, { email: w.email }, 'removed-a-moment-ago')).status === 404, 'and one that is gone by the time it is asked for is said to be gone');
}
{
  /* Stopped, and then the machine it ran on went away. The run that takes its place must know. */
  const w = await world('taken-over@example.com', EMAIL); const j = await w.job('Tell me the top news', { repeat: 'daily', notify: 'email' });
  await change(w, r => { r.items[0].next = Date.now() - 1; }); await mark(w, j.id, 3); ok((await stop(w, j.id)).stopped, 'stopped in time');
  await later(W.AUTO_RUN_LEASE_S * 1000 + 60e3, async () => { w.prompts = []; w.here(); await W.runDueAutomations(w.env, Date.now()); });
  const d = await list(w); ok(w.prompts.length === 0 && w.own.length === 0 && d.items[0].next > Date.now(), 'what somebody stopped is not done all the same by the run that takes over, and the job goes on', { asked: w.prompts.length, mail: w.own.length });
}
{
  /* What a run that was cut off left behind is not taken for this one. */
  const w = await world('leftover@example.com'); const j = await w.job('Tell me the top news', { repeat: 'daily' }); await mark(w, j.id, 3); await mark(w, j.id, 100); await run(w);
  ok((await list(w)).results[0].outcome === 'in-app', 'an old mark, and an old stop, do not stop the next run', (await list(w)).results.map(x => x.outcome));
}

section('When the counter cannot be reached');
{
  const w = await world('no-counter@example.com', EMAIL); const j = await w.job('Tell me the top news', { repeat: 'daily', notify: 'email' });
  watch(w, () => { throw new Error('the object is not answering'); }); let r = null;
  during = async () => { r = await w.post('/auto/update', { action: 'stop', id: j.id }); }; await run(w);
  ok(r.status === 503 && r.d.code === 'busy' && w.own.length === 1, 'a press is told it could not be done, never that it was; and the work is delivered', { stop: r.d, mail: w.own.length });
  w.env.AMV_COUNTER.fault = null; const v = await world('blip@example.com'); const k = await v.job('Tell me the top news', { repeat: 'daily' }); let failed = 0, s = null;
  during = async () => { s = await stop(v, k.id); watch(v, b => { if (b.op === 'session' && !failed) { failed++; throw new Error('once'); } }); }; await run(v);
  ok(s.stopped && failed === 1 && (await list(v)).results[0].outcome === 'stopped', 'one answer that was lost at the end does not deliver what was stopped', { failed, out: (await list(v)).results.map(x => x.outcome) });
}

section('An edit made while it runs does not touch what the run says about itself');
{
  const w = await world('edit@example.com'); const j = await w.job('Tell me the top news', { repeat: 'daily' }); let shown = null, said = null;
  during = async () => { said = (await w.post('/auto/update', { action: 'edit', id: j.id, detail: 'Tell me the top news in science' })).d.items[0]; shown = (await list(w)).items[0]; };
  await run(w); ok(said.live && shown.live && shown.live.step === 'write' && /science/.test(shown.detail), 'it is still shown as running, and the edit is kept', { live: shown.live, detail: shown.detail });
  const it = (await list(w)).items[0]; ok(!it.live && /science/.test(it.detail), 'and afterwards the edit is there and the mark is gone', { live: it.live, detail: it.detail });
  during = async () => { await w.post('/auto/update', { action: 'pause', id: j.id }); shown = (await list(w)).items[0]; }; await run(w);
  ok(!shown.active && shown.live, 'one switched off in the middle of a run is still shown at work, because it is', { active: shown.active, live: shown.live });
}

section('Where a result is said');
{
  const w = await world('where@example.com', EMAIL); await w.job('Tell me the top news', { repeat: 'daily', notify: 'email' }); await run(w);
  let d = await list(w); ok(d.results[0].outcome === 'emailed' && d.results[0].read === true && w.own.length === 1, 'sent to their mailbox: not news in AMV as well', d.results[0]);
  const v = await world('here@example.com', EMAIL); await v.job('Tell me the top news', { repeat: 'daily', notify: 'app' }); await run(v); await run(v);
  d = await list(v); ok(d.results.length === 2 && d.results.every(r => r.outcome === 'in-app' && !r.read), 'made to be read in AMV: new until it is opened', d.results.map(r => [r.outcome, r.read]));
  const one = (await v.post('/auto/read', { ids: [d.results[0].id] })).d, first = d.results[0]; d = await list(v);
  ok(one.n === 1 && d.results[0].read && !d.results[1].read && !d.results[0].cleared, 'opening one marks that one', { n: one.n, read: d.results.map(r => r.read) });
  await v.post('/auto/read', { ids: [first.id], clear: true }); d = await list(v);
  ok(d.results.length === 2 && d.results[0].cleared > 0 && !d.results[1].cleared, 'putting one away keeps it in the job’s history and says it was put away', d.results.map(r => !!r.cleared));
  const when = d.results[0].cleared; await v.post('/auto/read', {}); d = await list(v);
  ok(d.results.every(r => r.read) && !d.results[1].cleared && d.results[0].cleared === when, 'and "mark all as read" puts nothing away', d.results.map(r => [r.read, !!r.cleared]));
}
report(); done();
