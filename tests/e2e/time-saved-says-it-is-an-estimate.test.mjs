/* TIME SAVED SAYS IT IS AN ESTIMATE, AND "ALL TIME" MEANS ALL TIME
   (Build 21 audit AMV21-60).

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
  const realSave = AMVValue._save.bind(AMVValue);
  for (let i = 0; i < 2001; i++) AMVValue.record('message');
  const all = AMVValue.stats(null);
  setTab('usage');
  for (let i = 0; i < 60 && !document.querySelector('.vcard-accent'); i++) await new Promise(x => setTimeout(x, 100));
  const card = document.querySelector('.vcard-accent');
  const kept = (load('amv_value') || {}).events.length;
  return { total: all.total, hours: all.hoursSaved, kept, card: card ? card.textContent.replace(/\s+/g, ' ').trim() : '', title: card ? card.getAttribute('title') : '',
    second: (document.querySelectorAll('.vcard')[1] || {}).textContent || '' };
});
ok(r.kept === 2000, 'the chart keeps the latest 2,000 events', r.kept);
ok(r.total === 2001, 'all time counts all 2,001', r.total);
ok(Math.abs(r.hours - 2001 * 4 / 60) < 0.1, 'and its hours are 2,001 x 4 minutes', r.hours);
ok(/Estimated time saved/.test(r.card) && /since/.test(r.card) && /~/.test(r.card), 'the card says it is an estimate, on this device, since a date', r.card);
ok(/Not measured/.test(r.title || '') && /4 minutes/.test(r.title || ''), 'and how it is estimated', r.title);
ok(/Requests answered/.test(r.second) && /2001|2,001/.test(r.second.replace(/\s/g, '')), 'the count is requests answered, not tasks completed', r.second);

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('time-saved-says-it-is-an-estimate') > 0) process.exitCode = 1;
done();
