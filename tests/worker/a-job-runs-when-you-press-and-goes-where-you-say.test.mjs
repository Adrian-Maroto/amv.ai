/* A JOB RUNS WHEN YOU PRESS, AND ITS RESULT GOES WHERE YOU SAY (owner, Dec 23, queue 56 and 65).

   A job that runs at seven every morning could not be seen at work before the next morning, and
   where its result went was fixed on the day it was made. Both are asked of the server here, with
   the rules that come with them: a press does not move the job's own times, quiet hours do not hold
   back what somebody asks for themselves, a second press is one run, and "my email" is only ever
   said where an email can really be sent.

   And two faults found while building it. A time changed on one job while a DIFFERENT one was
   running went back to the old time, because the run copied every job's clock over the record. And a
   result whose email was refused was still written down as emailed, and as read. */
import { accounts } from '../lib/accounts.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const { W, world } = await accounts('a-job-runs-when-you-press-and-goes-where-you-say', '_withAuto');
let during = null; const real = globalThis.fetch;
globalThis.fetch = async (u, init) => { let b = {}; try { b = JSON.parse(String((init && init.body) || '{}')); } catch (e) { /* not the engine */ } if (during && b.messages) { const f = during; during = null; await f(); } return real(u, init); };
const list = async (w) => (await w.post('/auto/list', {})).d;
const change = (w, f) => W._withAuto(w.env, w.email, (r) => { f(r); }, { items: [], results: [] });
const run = (w, id) => w.post('/auto/update', { action: 'run', id });
/* The clock as it is, and not moved on to when the next job is due. */
const tickNow = (w) => { w.here(); return W.runDueAutomations(w.env, Date.now() + 1000); };
const EMAIL = { EMAIL_API_KEY: 'k', RESET_EMAIL_FROM: 'AMV <hello@amv.test>' };
const HOUR = 36e5;

section('Run it now');
{
  const w = await world('now@example.com'); const at8 = { cad: 'daily', hour: (new Date().getUTCHours() + 5) % 24, minute: 0, tz: 'UTC' };
  const a = await w.job('Tell me the top news', { repeat: 'daily', sched: at8, tz: 'UTC' }), b = await w.job('Tell me about the weather', { repeat: 'daily' });
  const was = (await list(w)).items.map(x => x.next); ok(was.every(t => t > Date.now() + HOUR), 'neither is due for hours', was);
  await tickNow(w); ok(!(await list(w)).results.length, 'and the clock runs neither');
  const r = await run(w, a.id), r2 = await run(w, b.id); ok(r.status === 200 && r.d.ok && r2.d.ok, 'pressed: both are asked for', [r.d, r2.d]);
  const again = await run(w, a.id); ok(again.status === 429 && again.d.code === 'just_asked', 'a second press a moment later is not a second run', again.d);
  await tickNow(w); const d = await list(w);
  ok(d.results.length === 2 && d.results.every(x => x.outcome === 'in-app'), 'the clock runs both within the minute, once each', d.results.map(x => [x.detail, x.outcome]));
  ok(d.items[0].next === was[0] && d.items[1].next === was[1], 'and their own times are what they were, with and without an hour of their own', d.items.map((x, i) => x.next - was[i]));
  ok(d.items.every(x => !('nowAt' in x) && !('thenAt' in x)), 'nothing is left of the press', d.items.map(x => Object.keys(x).filter(k => /At$/.test(k))));
  await tickNow(w); ok((await list(w)).results.length === 2, 'it does not run again');
}
{
  const w = await world('quiet@example.com'), h = new Date().getUTCHours();
  const a = await w.job('Tell me the top news', { repeat: 'daily' }), b = await w.job('Tell me about the weather', { repeat: 'daily' });
  await change(w, r => { r.quiet = { from: h, to: (h + 3) % 24, tz: 'UTC' }; r.items[1].next = Date.now() - 1000; });
  await run(w, a.id); await tickNow(w); const d = await list(w);
  ok(d.results.length === 1 && d.results[0].autoId === a.id, 'in their quiet hours the one they pressed runs', d.results.map(x => x.detail));
  ok(d.items[1].heldUntil > Date.now() && d.items[1].id === b.id, 'and the one that was only due is held, as before', d.items[1].heldUntil);
}
{
  const w = await world('not-now@example.com'); await w.connect('google', ['mail.read']);
  const off = await w.job('Tell me the top news', { repeat: 'daily' }); await w.post('/auto/update', { action: 'pause', id: off.id });
  const watch = await w.job('Tell me when it comes', { when: { source: 'mail', from: ['bea@example.com'] } });
  const p = await run(w, off.id), q = await run(w, watch.id);
  ok(p.status === 409 && p.d.code === 'not_now' && /paused/i.test(p.d.error), 'a paused one says it is paused', p.d); ok(q.status === 409 && !/paused/i.test(q.d.error), 'one that waits for something runs when it happens', q.d);
  const other = await world('somebody-else@example.com'); ok((await run(other, off.id)).status === 404, 'somebody else’s job cannot be run');
  w.here(); w.store.set('ent:' + w.email, JSON.stringify({ plan: 'free' })); await w.post('/auto/update', { action: 'resume', id: off.id });
  const free = await run(w, off.id); ok(free.status === 402 && free.d.code === 'plan_required', 'and without a plan that runs jobs it is refused here, not in silence later', free.d);
}

section('What somebody changes while another job runs is kept');
{
  const w = await world('two@example.com'); const a = await w.job('Tell me the top news', { repeat: 'daily' }), b = await w.job('Tell me about the weather', { repeat: 'daily' });
  const c = await w.job('Tell me about the traffic', { repeat: 'daily' });
  await run(w, a.id); let moved = 0; const hour = (new Date().getUTCHours() + 9) % 24;
  during = async () => { moved = (await w.post('/auto/update', { action: 'edit', id: b.id, repeat: 'daily', sched: { cad: 'daily', hour, minute: 30 }, tz: 'UTC' })).d.items.find(x => x.id === b.id).next; await run(w, c.id); };
  await tickNow(w); let d = await list(w); const B = d.items.find(x => x.id === b.id);
  ok(moved > Date.now() && B.next === moved && B.sched.hour === hour, 'the new time of the other job stands', { next: B.next - moved });
  ok(d.results.length === 1, 'one run so far', d.results.length); await tickNow(w); d = await list(w);
  ok(d.results.length === 2 && d.results[1].autoId === c.id, 'and a third one asked for in the meantime runs next', d.results.map(x => x.detail));
}

section('Where its result goes');
{
  const w = await world('where-to@example.com', EMAIL); const j = await w.job('Tell me the top news', { repeat: 'daily' });
  const to = (w2, notify) => w2.post('/auto/update', { action: 'edit', id: j.id, notify });
  ok((await to(w, 'email')).d.items[0].notify === 'email', 'moved to their mailbox'); await run(w, j.id); await tickNow(w); let d = await list(w);
  ok(w.own.length === 1 && d.results[0].outcome === 'emailed' && d.results[0].read, 'it arrives there and is not news in AMV as well', d.results[0]);
  ok((await to(w, 'app')).d.items[0].notify === 'app' && (await to(w, 'moon')).d.items[0].notify === 'app', 'and back to AMV; a place that does not exist changes nothing');
  const n = await world('no-mail@example.com'), k = await n.job('Tell me the top news', { repeat: 'daily' });
  ok((await n.post('/auto/update', { action: 'edit', id: k.id, notify: 'email' })).d.items[0].notify === 'app', 'where no email can be sent it stays in AMV, and says so');
}
{
  const w = await world('refused@example.com', EMAIL); const j = await w.job('Tell me the top news', { repeat: 'daily', notify: 'email' });
  w.ownMail = () => new Response(JSON.stringify({ message: 'refused' }), { status: 500 }); await run(w, j.id); await tickNow(w); const d = await list(w), r = d.results[0];
  ok(r.outcome === 'in-app' && r.read === false && /top news|summary/i.test(r.out + r.detail), 'an email that was refused: the result is in AMV, new, and not said to have been emailed', { outcome: r.outcome, read: r.read });
  ok(/could not be delivered/.test(d.items[0].lastError || ''), 'and the job says why', d.items[0].lastError);
}
report(); done();
