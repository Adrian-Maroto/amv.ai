/* A JOB FOR LATER: "ON FRIDAY AT 9, DO THIS".

   How it is asked for is Crew's talk (you-tell-amv-and-press-run) and the chat tool. What
   is held here is what it looks like once it stands, and that a day and a time are never
   guessed. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 390, height: 844 }, hasTouch: true });
/* Mission Control's screen ships beside the page (crew-view.js); these cases
   call its functions directly, so it is here before they start. */
await app.page.evaluate(() => _loadCrewView());
const { page, errors } = app;

section('A one-time job reads as one in Crew');
{
  const rows = await page.evaluate(async () => {
    const was = [_AUTOS, _AUTO_RESULTS], now = Date.now(), win = () => { const w = document.querySelector('#ovr .crw-win'); const sw = w && w.querySelector('[role="switch"]'); return w ? w.innerText.replace(/\s+/g, ' ') + (sw ? ' [switch ' + sw.getAttribute('aria-checked') + ']' : '') : ''; };
    _AUTOS = [{ id: 'a', detail: 'Tickets', repeat: 'once', active: true, next: now + 3 * 86400e3, approval: 'auto' },
              { id: 'b', detail: 'Seats', repeat: 'once', active: false, done: true, doneAt: now - 3600e3, approval: 'auto' }];
    _AUTO_RESULTS = [{ id: 'rb', autoId: 'b', detail: 'Seats', at: now - 3600e3, outcome: 'in-app', out: 'Two seats are left in row F.' }];
    const f = _crewFlow(), when = _dateIn(now + 3 * 86400e3, { hour: 'numeric', minute: '2-digit' });
    crewOpenAuto('a'); const soonWin = win(), soonAt = _jwRead().when, d = new Date(now + 3 * 86400e3), day = _dPlus(_dToday(), 3), chip = [...document.querySelectorAll('#ovr .crw-day')].filter(b => b.getClientRects().length).map(b => b.textContent.trim()); closeOvr(); crewOpenAuto('b'); const ranWin = win(); closeOvr();
    const out = { soon: f.soon.map(x => x.t + ': ' + x.line), done: f.done.map(x => x.t + ': ' + x.line + ' · ' + x.said), always: f.always.length, when, soonWin, soonAt, day, hour: d.getHours(), min: d.getMinutes(), chip, ranWin,
      tool: _crewLine({ id: 'b', detail: 'Tickets', repeat: 'once', active: false, done: true }) };
    [_AUTOS, _AUTO_RESULTS] = was; return out;
  });
  ok(rows.soon.length === 1 && rows.soon[0].startsWith('Tickets: ') && rows.soon[0].includes(rows.when) && / in 3 days$/.test(rows.soon[0]), 'a coming one stands under Coming up and says when it runs', rows);
  ok(/ \[switch true\]$/.test(rows.soonWin) && rows.chip.length === 1 && rows.soonAt.cad === 'once' && rows.soonAt.date === rows.day && rows.soonAt.hour === rows.hour && rows.soonAt.minute === rows.min, 'and can be paused, in its window, which has its day and its time, each once', rows);
  ok(rows.done.join() === 'Seats: 1 hour ago · Two seats are left in row F.' && !rows.always, 'one that has run stands under Done, with what it found', rows.done);
  ok(/Ran once/.test(rows.ranWin) && !/\[switch/.test(rows.ranWin), 'and offers no switch that the server would refuse', rows.ranWin);
  ok(/FINISHED/.test(rows.tool), 'and the chat tool is told it is finished, not paused', rows.tool);
}

section('The chat tool needs a real date and time');
{
  const r = await page.evaluate(() => ({
    good: _crewOnceAt({ date: (() => { const d = new Date(Date.now() + 2 * 86400e3); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })(), time: '17:30' }),
    noDate: _crewOnceAt({ time: '17:30' }),
    past: _crewOnceAt({ date: '2020-01-01', time: '09:00' }),
    badTime: _crewOnceAt({ date: '2099-01-01', time: '25:00' }),
  }));
  ok(r.good > Date.now() && new Date(r.good).getHours() === 17 && new Date(r.good).getMinutes() === 30, 'a date and time become that instant on this clock', r.good);
  ok(r.noDate === 0 && r.past === 0 && r.badTime === 0, 'no date, a past date or an impossible time is refused, never guessed', r);
}

section('No JavaScript errors');
ok(errors.length === 0, 'zero uncaught page errors', errors.slice(0, 3));

await app.close?.();
if (report('a-job-for-later') > 0) process.exitCode = 1;
done();
