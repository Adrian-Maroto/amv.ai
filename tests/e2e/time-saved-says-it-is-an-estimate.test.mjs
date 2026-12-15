/* TIME SAVED SAYS IT IS AN ESTIMATE, AND "ALL TIME" MEANS ALL TIME
   (Build 21 audit AMV21-60). Since Dec 15 the Usage screen shows no
   time-saved estimate at all (owner, queue 49); the counting is still held.

   "Time saved (all time)" was summed from the latest 2,000 events, so past
   2,000 it was not all time; and it was four assumed minutes per message,
   shown as if measured. Driven through AMVValue.record and the Usage screen. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;

section('2,001 answers');
const r = await page.evaluate(async () => {
  store('amv_value', { events: [] });
  for (let i = 0; i < 2001; i++) AMVValue.record('message');
  const all = AMVValue.stats(null);
  setTab('usage');
  for (let i = 0; i < 60 && !document.querySelector('#vc .vi h2'); i++) await new Promise(x => setTimeout(x, 100));
  await new Promise(x => setTimeout(x, 300));
  const vi = document.querySelector('#vc .vi');
  return { total: all.total, kept: (load('amv_value') || {}).events.length, h2: (vi.querySelector('h2') || {}).textContent, text: vi.innerText, cards: vi.querySelectorAll('.vcard').length };
});
ok(r.kept === 2000, 'the chart keeps the latest 2,000 events', r.kept);
ok(r.total === 2001, 'all time counts all 2,001', r.total);

/* Dec 15 (owner, queue 49: "remove What AMV has done for you - that's
   horrible"): the Usage screen no longer claims hours saved at all. It says
   what was used and what is left. */
section('The Usage screen makes no claim about time saved');
ok(r.h2 === 'Usage', 'it is headed Usage', r.h2);
ok(!/What AMV has done for you|time saved|Your impact|hrs/i.test(r.text), 'no "What AMV has done for you", no hours saved', r.text.slice(0, 200));
ok(r.cards === 0, 'and none of the tally cards', r.cards);
ok(/What you have used, and what is left\./.test(r.text), 'it says what it shows', r.text.slice(0, 120));

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('time-saved-says-it-is-an-estimate') > 0) process.exitCode = 1;
done();
