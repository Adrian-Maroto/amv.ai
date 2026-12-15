/* POPULAR SAYS WHAT IT MEASURED (Build 16 audit D16-07, Nov 21).

   Popular on Tasks is the head of the country's list in visit order - the
   Chrome UX Report's visits from that country to each service - and on Crew
   the jobs picked for the country come first. Nothing on the screen said
   so, and "Popular" reads as "what people run in AMV", which it is not. Now
   a line under the chips says what the order is, from which month's report,
   and says plainly when a country's file has no visit data at all. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'O', email: 'o@x.com', ini: 'O' } });
const { page, errors } = app;
const note = () => page.evaluate(() => { const n = document.querySelector('.cc-measure'); return n ? n.textContent : null; });

/* Tasks' Popular note, and the sentence function behind it (ccPopularNote),
   went with the country choice (owner, Dec 15, queue 36): Tasks is one list
   for everyone, and nothing else showed that sentence. */
section('Crew');
{
  await page.evaluate(() => setTab('crew'));
  await page.waitForSelector('#cj-cats .cj-chip', { timeout: 20000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => cjCat('popular'));
  const n = await note();
  /* Since Nov 23 Crew's Popular is the researched everyday fifty, and it
     names the research. */
  ok(/^Everyday jobs, in order of how many people use each kind of service/.test(n || '') && /GWI/.test(n || '') && /Pew/.test(n || ''), 'Popular says it is the everyday jobs and names the research', n);
  await page.evaluate(() => cjCat('all'));
  ok(await note() === null, 'All has no such line', await note());
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
report();
done();
