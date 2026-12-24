/* THE TIME YOU SAY IS THE TIME IT RUNS.

   The server now keeps a job's schedule as a time on the person's clock (see
   eight-oclock-is-eight-oclock-every-day). This is the page's half: every
   door that creates a job has to SEND that time, the days and the zone.

   Before, neither door did. The Crew box sent only "daily" or "weekly", so
   "every weekday at 7:30pm" reached the server as once a week at whatever time
   it was created, and chat's crew_add tool had no way to say a time at all.
   The minutes were also dropped by the parser - 7:30pm became 7pm - and
   "overnight", "weekdays" and "the 15th" meant nothing to it. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ user: { name: 'Kim', email: 'kim@example.com', ini: 'K' }, tab: 'crew' });
const { page, errors } = app;
await app.connect();
await page.evaluate(() => { AMV_API.hasSession = true; });

section('The Crew box hears the time, to the minute, and the days');
{
  const r = await page.evaluate(() => {
    const p = (t) => { const w = _parseWhen(t); return w.sched ? Object.assign({}, w.sched, { label: w.label }) : { freq: w.freq, label: w.label }; };
    return {
      daily: p('send me the news every day at 8am'),
      weekday: p('every weekday at 7:30pm check the planning portal'),
      monthly: p('on the 15th of every month at 9 remind me about rent'),
      overnight: p('every night overnight back up my notes'),
      tenmin: p('every 10 minutes check the price'),
      weekend: p('every weekend at 10:15 find something to do'),
    };
  });
  ok(r.daily.cad === 'daily' && r.daily.hour === 8 && r.daily.minute === 0, '"every day at 8am" is 08:00', r.daily);
  ok(r.weekday.cad === 'weekly' && r.weekday.days.join() === '1,2,3,4,5' && r.weekday.hour === 19 && r.weekday.minute === 30,
     '"every weekday at 7:30pm" is Monday to Friday at 19:30 - the minutes kept', r.weekday);
  ok(/Every weekday at 7:30 PM/.test(r.weekday.label), 'and reads back that way', r.weekday.label);
  ok(r.monthly.cad === 'monthly' && r.monthly.dom === 15 && r.monthly.hour === 9, '"the 15th of every month at 9" is the 15th at 09:00', r.monthly);
  ok(r.overnight.cad === 'daily' && r.overnight.hour === 3, '"overnight" means the small hours, not 9 in the morning', r.overnight);
  ok(r.tenmin.freq === '10min', '"every 10 minutes" is every 10 minutes', r.tenmin);
  ok(r.weekend.cad === 'weekly' && r.weekend.days.join() === '0,6' && r.weekend.minute === 15, '"every weekend at 10:15" is Saturday and Sunday at 10:15', r.weekend);
}

section('One moment is that moment, not now');
{
  const r = await page.evaluate(() => {
    const now = new Date(), at = (t) => { const w = _parseWhen(t); return { kind: w.kind, freq: w.freq, at: w.at }; }, day = (n, h, m) => { const d = new Date(now); d.setDate(d.getDate() + n); d.setHours(h, m, 0, 0); return d.getTime(); };
    const friday = ((5 - now.getDay() + 7) % 7) || 7;
    return { tomorrow: at('tomorrow at 9 remind me about the dentist'), soon: at('in 20 minutes check the price'), friday: at('friday at 5pm tell me what is on'), none: at('compare three laptops'), was: at('summarise today\u2019s news'), want: { tomorrow: day(1, 9, 0), friday: day(friday, 17, 0), now: now.getTime() } };
  });
  ok(r.tomorrow.freq === 'once' && r.tomorrow.at === r.want.tomorrow, '"tomorrow at 9" is tomorrow at 9', r);
  ok(r.friday.at === r.want.friday, '"friday at 5pm" is the next Friday at 17:00', r);
  ok(Math.abs(r.soon.at - r.want.now - 20 * 6e4) < 6e4, '"in 20 minutes" is in 20 minutes', r);
  ok(r.none.at === undefined && r.none.freq === undefined && r.was.at === undefined, 'and where no moment was said there is none, so it is asked', r);
}

section('And sends it to the server that runs it overnight');
{
  const body = await page.evaluate(async () => {
    let sent = null;
    const real = AMV_API._fetch;
    AMV_API._fetch = async (path, o) => { sent = { path, body: JSON.parse(o.body) }; return new Response(JSON.stringify({ item: { id: 'a1' } }), { status: 200 }); };
    const w = _parseWhen('every weekday at 7:30pm check the planning portal');
    await _mcScheduleServer({ goal: 'check the planning portal', sched: w.sched, approval: 'require' });
    AMV_API._fetch = real;
    return sent;
  });
  ok(body && body.path === '/auto/create', 'to the scheduler the cron runs', body && body.path);
  ok(body && body.body.sched && body.body.sched.days.join() === '1,2,3,4,5' && body.body.sched.hour === 19 && body.body.sched.minute === 30,
     'with the days and the time, not just "weekly"', body && body.body.sched);
  ok(body && typeof body.body.tz === 'string' && body.body.tz.length > 0, 'and the zone their device is in', body && body.body.tz);
}

section('Chat can set the time too, and says when it first runs');
{
  const r = await page.evaluate(async () => {
    const calls = [];
    window.fetchDeadline = async (url, o) => {
      const b = JSON.parse(o.body); calls.push({ url, body: b });
      return new Response(JSON.stringify({ item: { id: 'a2', repeat: b.repeat, approval: b.approval, sched: Object.assign({ tz: b.tz }, b.sched || {}), next: Date.now() + 3600e3 } }), { status: 200 });
    };
    const add = await _crewTool('crew_add', { detail: 'Summarise the overnight news', repeat: 'daily', time: '08:00', approval: 'auto' });
    const wk = await _crewTool('crew_add', { detail: 'Plan the week', repeat: 'weekly', time: '18:30', days: ['sun'] });
    const mo = await _crewTool('crew_add', { detail: 'Rent reminder', repeat: 'monthly', time: '09:00', day_of_month: 31 });
    return { calls, add: add.text, wk: wk.text };
  });
  const [d, w, m] = r.calls.filter(c => /\/auto\/create$/.test(c.url)).map(c => c.body);
  ok(d && d.sched && d.sched.cad === 'daily' && d.sched.hour === 8 && d.sched.minute === 0 && d.tz, 'a daily job at 08:00, with the zone', d);
  ok(w && w.sched && w.sched.cad === 'weekly' && w.sched.days.join() === '0' && w.sched.hour === 18 && w.sched.minute === 30, 'a Sunday job at 18:30', w && w.sched);
  ok(m && m.sched && m.sched.cad === 'monthly' && m.sched.dom === 31 && m.repeat === 'weekly', 'a monthly job on the 31st, registered with a repeat the server knows', m);
  ok(/every day at 8:00 AM/.test(r.add) && /computer off and AMV closed/.test(r.add) && /First run:/.test(r.add),
     'and it tells them the time, that it runs with everything closed, and when the first run is', r.add);
}

section('Too long for this answer: handed to the servers to start now (Nov 1 audit TASK-013)');
{
  const r = await page.evaluate(async () => {
    const calls = [];
    window.fetchDeadline = async (url, o) => {
      const b = JSON.parse(o.body); calls.push({ url, body: b });
      return new Response(JSON.stringify({ item: { id: 'n1', repeat: 'once', approval: b.approval, next: Date.now() } }), { status: 200 });
    };
    const t = await _crewTool('crew_add', { detail: 'Compare every recycled cardboard supplier in Portugal', repeat: 'now' });
    return { calls, text: t.text };
  });
  const b = (r.calls.find(c => /\/auto\/create$/.test(c.url)) || {}).body || {};
  ok(b.repeat === 'once' && b.runNow === true && !b.firstRunAt && b.kind === 'research', 'one job, due now by the server\u2019s clock, as research', b);
  ok(/Started in the background \(job n1\)/.test(r.text) && /do not also attempt the work/.test(r.text), 'and the answer says so and stops, rather than holding the request open', r.text);
}

section('A running job shows the time it runs, not only how often');
{
  const r = await page.evaluate(() => {
    const was = [_AUTOS, _loadSched()];
    _AUTOS = [{ id: 'a3', detail: 'News digest', repeat: 'daily', active: true, approval: 'auto', sched: { cad: 'daily', hour: 8, minute: 0, tz: 'Europe/Madrid' }, next: Date.now() + 3600e3 }];
    _saveSched([{ id: 'l3', goal: 'Price check', localOnly: true, sched: { cad: 'daily', hour: 9, minute: 0, tz: 'Europe/Madrid' }, next: Date.now() + 7200e3 }]);
    const rows = _crewFlow().always.map(x => x.t + ': ' + x.line); _AUTOS = was[0]; _saveSched(was[1]); return rows;
  });
  ok(/^News digest: Every day at 8:00\s?AM · next in 1 hour$/.test(r[0]), 'the row says "every day at 8:00 AM", and when next', r);
  /* What runs on AMV's servers needs nothing open, so nothing is said about it. The other kind says it. */
  ok(/^Price check: Every day at 9:00\s?AM · next in 2 hours · Runs while AMV is open$/.test(r[1]), 'and one that only this browser runs says that it needs AMV open', r);
}

ok(errors.length === 0, 'and nothing threw on the way', errors);

await app.close();
if (report('the-time-you-say-is-the-time-it-runs') > 0) process.exitCode = 1;
done();
