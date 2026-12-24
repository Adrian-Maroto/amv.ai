/* A PROPOSED JOB IS WORKED OUT LIKE A REAL ONE, AND NOT MADE (Dec 24).

   Crew's box is a conversation that ends in a card with Run on it. What the card says - when the job
   runs on this person's clock, what it opens and which of it is connected, where its work goes, that
   the plan has no room - is asked of the server with `check:true`, on the same path a real job takes.
   So this holds three things:

     - a check answers what the job would be, and writes nothing at all;
     - what it refuses is what pressing Run would refuse, in the same words;
     - a plan without jobs, or a full list, does not hide the card: it is said beside it.

   And a job's short name: one line, never a place to leave a password, on the job, its results, its
   draft and its email. */
import { ok, section, report, done } from '../lib/assert.mjs';
import { accounts } from '../lib/accounts.mjs';

const { W, world } = await accounts('checkedjob', '_jobTitle, _autoNeedsAll');
const DAY = 86400e3;
const keys = (w) => JSON.stringify([...w.store.entries()].filter(([k]) => !/^(rl|rate|ip|seen|last)/.test(k)).sort());

section('A check says what the job would be, and makes nothing');
{
  const w = await world('check@test.com');
  await w.connect('google', ['mail.read']);
  const before = keys(w);
  const ask = { check: true, title: '  Morning\n mail  ', detail: 'Read my unread email and tell me what needs an answer. Look at my calendar for today as well.',
    repeat: 'daily', sched: { cad: 'daily', hour: 7, minute: 30 }, tz: 'Europe/Madrid', kind: 'task', approval: 'auto', notify: 'app' };
  const r = await w.post('/auto/create', ask);
  const it = r.d.item || {};
  ok(r.status === 200 && r.d.ok && r.d.check === true, 'it is answered', r);
  ok(it.title === 'Morning mail', 'the name is one line', it.title);
  ok(it.sched && it.sched.hour === 7 && it.sched.minute === 30 && it.sched.tz === 'Europe/Madrid' && it.next > Date.now() && it.next < Date.now() + DAY + 60e3, 'with the real next time, on their own clock', it.sched);
  const at = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hour12: false }).format(it.next);
  ok(at === '07:30', 'which is half past seven where they are', at);
  const need = Object.fromEntries((r.d.needs || []).map(n => [n.id, n.met]));
  ok(need.mail === true && need.calendar === false, 'what it opens, and which of it is connected', need);
  ok(it.approval === 'auto' && it.notify === 'app' && !it.id, 'how far it may go and where it goes; no number of its own, for there is no job', it);
  ok(!r.d.blocked, 'and nothing stands in its way', r.d.blocked);
  ok(keys(w) === before, 'nothing was written', [...w.store.keys()].filter(k => /^auto:/.test(k)));
  const list = await w.post('/auto/list', {});
  ok((list.d.items || []).length === 0, 'and there is no job in the list', list.d.items);
  /* Run: the same words without check make exactly that job. */
  const { check, ...real } = ask, made = await w.post('/auto/create', real);
  const same = (a) => JSON.stringify([a.title, a.detail, a.repeat, a.sched, a.next, a.kind, a.notify, a.approval, a.uses]);
  ok(made.d.item && made.d.item.id && same(made.d.item) === same(it), 'the job that Run makes is the one that was shown', { shown: same(it), made: same(made.d.item || {}) });
}

section('What it refuses is what Run would refuse');
{
  const w = await world('refuse@test.com');
  for (const [what, body, code] of [
    ['nothing to do', { detail: '  ', repeat: 'daily' }, 400],
    ['a password in the instruction', { detail: 'Log in with password: Hunter2!x and read the page', repeat: 'daily' }, 400],
    ['a password in the name', { title: 'My password: Hunter2!x', detail: 'Read the page', repeat: 'daily' }, 400],
    ['a rhythm there is none of', { detail: 'Look at the page', repeat: 'every second' }, 400],
    ['once, without a time', { detail: 'Remind me to call', repeat: 'once' }, 400],
    ['to an address that is none', { detail: 'Write the report', repeat: 'daily', sendTo: { by: 'mail', to: 'nobody' } }, 400],
    ['nothing to watch for', { detail: 'Watch my mail', repeat: '10min', when: { source: 'mail' } }, 400],
  ]) {
    const a = await w.post('/auto/create', Object.assign({ check: true }, body)), b = await w.post('/auto/create', body);
    ok(a.status === code && b.status === code && a.d.error && JSON.stringify(a.d) === JSON.stringify(b.d), what + ': the same answer to both', { check: a, real: b });
  }
  ok(!w.store.has('auto:refuse@test.com'), 'and nothing was made', true);
}

section('No plan, or no room: the card is still there, and says so');
{
  const w = await world('free@test.com');
  w.store.set('ent:free@test.com', JSON.stringify({ plan: 'free' }));
  const ask = { detail: 'Every hour, look at the ferry times and say what changed', repeat: 'hourly', kind: 'research' };
  const a = await w.post('/auto/create', Object.assign({ check: true }, ask)), b = await w.post('/auto/create', ask);
  ok(a.status === 200 && a.d.blocked && a.d.blocked.code === 'plan_required' && a.d.blocked.error === b.d.error, 'without a plan it says which one', a.d.blocked);
  ok(b.status === 402 && b.d.code === 'plan_required', 'and Run is refused', b);
  ok(a.d.item.repeat === 'hourly' && a.d.item.kind === 'research', 'the card shows the job they asked for, not a smaller one', a.d.item);
  const p = await world('full@test.com');
  p.store.set('ent:full@test.com', JSON.stringify({ plan: 'pro', renewedAt: Date.now(), source: 'stripe' }));
  for (let i = 0; i < 5; i++) await p.job('Look at page ' + i + ' and say what changed');
  const c = await p.post('/auto/create', Object.assign({ check: true }, ask)), d = await p.post('/auto/create', ask);
  ok(c.status === 200 && c.d.blocked && c.d.blocked.code === 'job_limit' && c.d.blocked.have === 5, 'with five of five it says there is no room', c.d.blocked);
  ok(d.status === 429 && d.d.error === c.d.blocked.error, 'in the words Run would answer with', d.d);
  ok(p.rec().items.length === 5, 'five jobs, still', p.rec().items.length);
}

section('A task in steps is checked whole');
{
  const w = await world('steps@test.com');
  await w.connect('google', ['calendar.read']);
  const steps = [{ title: 'Find them', detail: 'Find three suppliers', kind: 'research' }, { title: 'My week', detail: 'Read my calendar for next week' }, { title: 'Write', detail: 'Write to the best one, and check my inbox for their last price', after: [0, 1] }];
  const r = await w.post('/auto/create', { check: true, steps, approval: 'require' });
  ok(r.status === 200 && r.d.check && (r.d.items || []).length === 3 && r.d.items[2].step.title === 'Write', 'three steps, by name', r.d);
  const need = Object.fromEntries((r.d.needs || []).map(n => [n.id, n.met]));
  ok(need.calendar === true && need.mail === false, 'and what all of them together need', need);
  ok(r.d.items.every(i => !i.id && !i.after), 'none of them has a number', r.d.items.map(i => i.id));
  ok(!w.store.has('auto:steps@test.com') || !w.rec().items.length, 'nothing was made', w.rec().items);
  const bad = await w.post('/auto/create', { check: true, steps: steps.slice(0, 1) });
  ok(bad.status === 400 && bad.d.code === 'steps_too_few', 'one step is refused as ever', bad);
  const p = await world('stepsfull@test.com');
  p.store.set('ent:stepsfull@test.com', JSON.stringify({ plan: 'pro', renewedAt: Date.now(), source: 'stripe' }));
  for (let i = 0; i < 3; i++) await p.job('Look at page ' + i + ' and say what changed');
  const c = await p.post('/auto/create', { check: true, steps }), d = await p.post('/auto/create', { steps });
  ok(c.status === 200 && c.d.blocked && c.d.blocked.need === 3 && d.status === 429 && d.d.error === c.d.blocked.error, 'three steps do not fit into two places: said beside the card, refused by Run', { c: c.d.blocked, d: d.d });
}

section('A name goes with the job to everything it makes');
{
  const w = await world('named@test.com', { EMAIL_API_KEY: 'k', RESET_EMAIL_FROM: 'AMV <hello@amv.test>' });
  const it = await w.job('Every morning, look at the price of steel in Rotterdam and write three lines about it.', { title: 'Steel in Rotterdam', repeat: 'daily', notify: 'email' });
  ok(it.title === 'Steel in Rotterdam', 'the job has it', it);
  await w.tick();
  const run = w.rec().results.slice(-1)[0] || {};
  ok(run.title === 'Steel in Rotterdam' && /^Every morning/.test(run.detail), 'its result keeps it, beside what it was told', run);
  ok(w.own.length === 1 && /Steel in Rotterdam/.test(w.own[0].subject) && !/three lines/.test(w.own[0].subject), 'the email is called by it', (w.own[0] || {}).subject);
  await w.post('/auto/update', { id: it.id, action: 'edit', approval: 'require', notify: 'app', title: 'Steel, daily' });
  await w.tick();
  const draft = ((await w.waiting()).approvals || []).slice(-1)[0] || {};
  ok(draft.title === 'Steel, daily', 'and its draft, by the name it was given since', draft.title);
  const one = () => w.rec().items.find(i => i.id === it.id);
  await w.post('/auto/update', { id: it.id, action: 'edit', detail: 'Look at the price of copper instead.' });
  ok(one().title === 'Steel, daily' && /copper/.test(one().detail), 'a changed instruction leaves the name alone', one());
  const bad = await w.post('/auto/update', { id: it.id, action: 'edit', title: 'Card 4111 1111 1111 1111' });
  ok(bad.status === 400 && one().title === 'Steel, daily', 'a card number is no name', bad);
  await w.post('/auto/update', { id: it.id, action: 'edit', title: '' });
  ok(!('title' in one()), 'an emptied name is none', one());
  ok(W._jobTitle('a'.repeat(300)).length === 80 && W._jobTitle('Pay\u202eroll\u0000 list') === 'Pay roll list' && W._jobTitle(7) === '', 'eighty characters at most, on one line, in one direction', [W._jobTitle('a'.repeat(300)).length, W._jobTitle('Pay\u202eroll\u0000 list')]);
}

section('Somebody named beside the instruction is somebody');
{
  /* "Send it to Dana" with her address in the field that is made for it was held before every run: it asked for the address. */
  const w = await world('dana@test.com');
  const no = await w.post('/auto/create', { check: true, detail: 'Write the weekly report and send it to Dana', repeat: 'weekly' });
  const yes = await w.post('/auto/create', { check: true, detail: 'Write the weekly report and send it to Dana', repeat: 'weekly', sendTo: { by: 'mail', to: 'dana@client.example' } });
  const met = (r) => ((r.d.needs || []).find(n => n.id === 'recipient') || {}).met;
  ok(met(no) === false && met(yes) === true, 'the address counts wherever it was given', [met(no), met(yes)]);
}

report(); done();
