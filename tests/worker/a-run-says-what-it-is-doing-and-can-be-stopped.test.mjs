/* A RUN SAYS WHAT IT IS DOING, AND CAN BE STOPPED (owner, Dec 23, queue 56).

   "Running now should be temporary live active work, like task title, current step, progress, or
   elapsed time, and stop control." There was nothing between "due" and "done" on the server, so the
   page had nothing true to show and nothing to stop. And two rules for where a result is said: "if
   they choose email, it shouldn't show up on AMV", and what is put away with an X stays away. */
import { accounts } from '../lib/accounts.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const { W, world } = await accounts('a-run-says-what-it-is-doing-and-can-be-stopped', '_autoSlotOf, AUTO_RUN_LEASE_S, _withAuto');
/* What somebody does while the engine is at work. */
let during = null; const real = globalThis.fetch;
globalThis.fetch = async (u, init) => { let b = {}; try { b = JSON.parse(String((init && init.body) || '{}')); } catch (e) { /* not the engine */ } if (during && b.messages) { const f = during; during = null; await f(); } return real(u, init); };
const list = async (w) => (await w.post('/auto/list', {})).d;
/* The record is changed the way the Worker changes it: a copy written past it is not believed. */
const change = (w, f) => W._withAuto(w.env, w.email, (r) => { f(r); }, { items: [], results: [] });
const EMAIL = { EMAIL_API_KEY: 'k', RESET_EMAIL_FROM: 'AMV <hello@amv.test>' };

section('While it runs');
{
  const w = await world('live@example.com'); await w.connect('google', ['mail.read']); w.gmail.push({ id: 'm1', at: Date.now() - 36e5, from: 'Bea <bea@example.com>', subject: 'Friday', preview: 'Can you come?' });
  const j = await w.job('Every morning, summarize my unread email', { uses: ['mail.read'], repeat: 'daily' });
  ok(!(await list(w)).items[0].live, 'a job that is not running says nothing of the kind');
  const before = Date.now(); let seen = null, steps = [];
  const put = w.env.AMV_KV.put; w.env.AMV_KV.put = async (k, v, o) => { if (k === 'auto:' + w.email) { const l = (JSON.parse(v).items[0] || {}).live; if (l && steps[steps.length - 1] !== l.step) steps.push(l.step); } return put(k, v, o); };
  during = async () => { seen = (await list(w)).items[0]; };
  await w.tick(); w.env.AMV_KV.put = put;
  ok(seen && seen.live && seen.live.step === 'write' && seen.live.at >= before - 5 && seen.live.at <= Date.now(), 'the list says it is running, since when, and what it is at', seen && seen.live);
  ok(steps.join() === 'start,read,write', 'it said it had started, that it was reading the mailbox, then that it was writing', steps);
  const after = (await list(w)).items[0]; ok(!after.live && !after.stopAt && after.runs === 1, 'and nothing is left of it once it is over', { live: after.live, runs: after.runs });
  ok(j.id === after.id && (await list(w)).results[0].outcome === 'in-app', 'the result is there', (await list(w)).results.map(r => r.outcome));
}

section('Stop, while it runs');
{
  const w = await world('stop@example.com', EMAIL); const j = await w.job('Tell me the top news', { repeat: 'daily', notify: 'email' });
  ok((await w.post('/auto/update', { action: 'stop', id: j.id })).d.code === 'not_running', 'a job that is not running has nothing to stop, and that is what is said');
  let r = null, again = null, shown = null; w.said = 'The top news: a bridge opened.';
  during = async () => { r = (await w.post('/auto/update', { action: 'stop', id: j.id })).d; shown = (await list(w)).items[0].live; again = (await w.post('/auto/update', { action: 'stop', id: j.id })).d; };
  await w.tick(); const d = await list(w), run = d.results[0];
  ok(r && r.ok && r.stopped === true, 'the press is told it was in time', r);
  ok(shown && shown.stopping === true && again && again.stopped === false, 'the run shows that it is stopping, and a second press changes nothing', { shown, again });
  ok(run.outcome === 'stopped' && run.out === '' && run.read === true, 'what came back is thrown away and the run is written down as stopped', run);
  ok(w.own.length === 0 && (await w.waiting()).approvals.length === 0, 'nothing went out: no email, no draft', { mail: w.own.length });
  const it = d.items[0]; ok(it.active && !it.live && !it.lastError && !(it.errors > 0) && it.next > Date.now(), 'the job itself goes on at its next time, and a stop is not a failure', { next: it.next > Date.now(), errors: it.errors, lastError: it.lastError });
  await w.tick(); ok((await list(w)).results[1].outcome === 'emailed' && w.own.length === 1, 'and its next run is delivered', (await list(w)).results.map(x => x.outcome));
}
{
  const w = await world('early@example.com'); await w.connect('google', ['mail.read']);
  const j = await w.job('Summarize my inbox', { uses: ['mail.read'], repeat: 'daily' });
  /* Pressed while it is still reading the mailbox: the engine is never asked. */
  const get = w.env.AMV_KV.get; let pressed = false, r = null;
  const keep = globalThis.fetch; globalThis.fetch = async (u, init) => { if (!pressed && /googleapis\.com.*\/messages/.test(String(u && u.url ? u.url : u))) { pressed = true; r = (await w.post('/auto/update', { action: 'stop', id: j.id })).d; } return keep(u, init); };
  w.gmail.push({ id: 'm1', at: Date.now() - 36e5, from: 'Bea <bea@example.com>', subject: 'Friday', preview: 'Can you come?' });
  await w.tick(); globalThis.fetch = keep; w.env.AMV_KV.get = get;
  const d = await list(w); ok(pressed && r.stopped && w.prompts.length === 0 && d.results.length === 1 && d.results[0].outcome === 'stopped', 'stopped while it was reading: the engine is not asked at all', { r, asked: w.prompts.length, results: d.results.map(x => x.outcome) });
  ok(d.items[0].next > Date.now() && !d.items[0].live, 'and it is on for its next time', d.items[0].next > Date.now());
}
{
  const w = await world('late@example.com'); const j = await w.job('Tell me the top news', { repeat: 'daily' }); await w.tick();
  /* The run has claimed its delivery: a press that arrives now is too late, even if the page still shows it. */
  await change(w, r => { r.items[0].live = { at: Date.now(), step: 'write' }; w.claims.add('claim:autostop:' + W._autoSlotOf(w.email, r.items[0])); });
  ok((await list(w)).items[0].live, 'the page still shows it as running'); const r = (await w.post('/auto/update', { action: 'stop', id: j.id })).d; ok(r.ok && r.stopped === false && r.code === 'finished', 'a press that came after the delivery is told it had finished', r);
}

section('A run that was cut off');
{
  const w = await world('cut@example.com'); const j = await w.job('Tell me the top news', { repeat: 'daily' });
  await change(w, r => { r.items[0].live = { at: Date.now() - W.AUTO_RUN_LEASE_S * 1000 + 60e3, step: 'write' }; }); ok((await list(w)).items[0].live, 'a long one is still running');
  await change(w, r => { r.items[0].live = { at: Date.now() - W.AUTO_RUN_LEASE_S * 1000 - 5, step: 'write' }; r.items[0].stopAt = 1; });
  const it = (await list(w)).items[0]; ok(!it.live && !('stopAt' in it), 'its mark says nothing after the longest a run may take', it.live);
  ok((await w.post('/auto/update', { action: 'stop', id: j.id })).d.code === 'not_running', 'and there is nothing to stop');
  const other = await world('other@example.com'); ok((await other.post('/auto/update', { action: 'stop', id: j.id })).status === 404, 'somebody else’s job cannot be stopped');
}

section('An edit made while it runs does not touch what the run says about itself');
{
  const w = await world('edit@example.com'); const j = await w.job('Tell me the top news', { repeat: 'daily' }); let shown = null;
  during = async () => { await w.post('/auto/update', { action: 'edit', id: j.id, detail: 'Tell me the top news in science' }); shown = (await list(w)).items[0]; };
  await w.tick(); ok(shown.live && shown.live.step === 'write' && /science/.test(shown.detail), 'it is still shown as running, and the edit is kept', { live: shown.live, detail: shown.detail });
  const it = (await list(w)).items[0]; ok(!it.live && /science/.test(it.detail), 'and afterwards the edit is there and the mark is gone', { live: it.live, detail: it.detail });
}

section('Where a result is said');
{
  const w = await world('where@example.com', EMAIL); await w.job('Tell me the top news', { repeat: 'daily', notify: 'email' }); await w.tick();
  let d = await list(w); ok(d.results[0].outcome === 'emailed' && d.results[0].read === true && w.own.length === 1, 'sent to their mailbox: not news in AMV as well', d.results[0]);
  const v = await world('here@example.com', EMAIL); await v.job('Tell me the top news', { repeat: 'daily', notify: 'app' }); await v.tick(); await v.tick();
  d = await list(v); ok(d.results.length === 2 && d.results.every(r => r.outcome === 'in-app' && !r.read), 'made to be read in AMV: new until it is opened', d.results.map(r => [r.outcome, r.read]));
  const [a, b] = d.results; const one = (await v.post('/auto/read', { ids: [a.id] })).d; d = await list(v);
  ok(one.n === 1 && d.results[0].read && !d.results[1].read && !d.results[0].cleared, 'opening one marks that one', { n: one.n, read: d.results.map(r => r.read) });
  await v.post('/auto/read', { ids: [a.id], clear: true }); d = await list(v);
  ok(d.results.length === 2 && d.results[0].cleared > 0 && !d.results[1].cleared, 'putting one away keeps it in the job’s history and says it was put away', d.results.map(r => !!r.cleared));
  const first = d.results[0].cleared; await v.post('/auto/read', {}); d = await list(v);
  ok(d.results.every(r => r.read) && !d.results[1].cleared && d.results[0].cleared === first, 'and "mark all as read" puts nothing away', d.results.map(r => [r.read, !!r.cleared])); void b;
}
report(); done();
