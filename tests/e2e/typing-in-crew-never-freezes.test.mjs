/* @exclusive - this suite times a keystroke on a slowed CPU. Beside three other
   browsers it times the machine instead: the same page read 0 to 147 ms for
   weeks, and 205 to 267 once a heavy suite was its neighbour (LESSONS 795). */
/* TYPING IN CREW'S SEARCH NEVER FREEZES THE PAGE (Nov 28, Build 19 audit
   B19-P-01, NEW-15).

   The suggestions under the box copied the United States' 22,424 jobs into
   new objects on every keystroke, so the matcher's per-item word cache never
   hit: 420 ms of frozen page per letter at 4x CPU. Kept, the first query that
   matched few jobs still worked out every job's words at once (484 ms). Now
   the items live as long as the list, and their words are worked out in idle
   moments once Crew has drawn.

   A tripwire, not a target: 250 ms is several times what a letter costs now
   (0-100 ms at 4x), and under what it cost before. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 390, height: 844 } });
const { page, errors } = app;
await page.waitForFunction(() => typeof window._ccReady === 'function', null, { timeout: 15000 });
await page.evaluate(async () => { await _ccReady(); _cwSetCountry('US'); setTab('crew'); });
await page.waitForFunction(() => ((window._ccCrewJobs || {}).US || []).length > 10000 && document.getElementById('cx-q'), null, { timeout: 30000 });
await page.waitForTimeout(2500);
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await page.evaluate(() => { window.__lt = []; new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push(e.duration); }).observe({ type: 'longtask' }); });

section('The United States: 22,000 jobs, four letters, a 4x-slowed phone');
{
  const per = [];
  for (const w of ['b', 'ba', 'ban', 'bank', 'bank s']) {
    await page.evaluate(() => { window.__lt = []; });
    await page.evaluate((w) => { const i = document.getElementById('cx-q'); i.focus(); i.value = w; i.dispatchEvent(new Event('input', { bubbles: true })); }, w);
    await page.waitForTimeout(900);
    per.push(Math.round(Math.max(0, ...(await page.evaluate(() => window.__lt)))));
  }
  const n = await page.evaluate(() => _cjTaItems().length);
  ok(n > 10000, 'the suggestions search every job (' + n + ')', n);
  ok(per.slice(1).every(ms => ms < 250), 'no letter after the first freezes the page for 250 ms (longest each: ' + per.join(', ') + ' ms)', per);
  const sug = await page.evaluate(() => [...document.querySelectorAll('.ta-list .ta-opt .ta-l')].map(o => o.textContent));
  ok(sug.length > 0, 'and the suggestions are there', sug.slice(0, 3));
  ok(await page.evaluate(() => _cjTaItems() === _cjTaItems()), 'the same items each time, so each job\'s words are worked out once');
  /* Each letter looks only at what the last search found (a word starting
     "bank" starts "ban"). The narrowed answer must be the full one: the same
     queries against a copy of the list, which has no last search to lean on. */
  const same = await page.evaluate(() => {
    const items = _cjTaItems(), bad = [];
    for (const q of ['b', 'ba', 'ban', 'bank', 'bank s', 'bank st', 'ba', 'in', 'inb', 'inbox', 'inbox m']) {
      const a = _taMatch(items, q).map(x => x.id).join(), b = _taMatch(items.slice(), q).map(x => x.id).join();
      if(a !== b) bad.push(q);
    }
    _cjQ = 'ban'; const g1 = _cjFiltered().length; _cjQ = 'bank'; const g2 = _cjFiltered(); _cjFiltLast = null; const g3 = _cjFiltered(); _cjQ = '';
    return { bad, grid: g2.length === g3.length && g2.every((j, i) => j === g3[i]), g1, n: g3.length };
  });
  ok(!same.bad.length, 'a narrowed search finds exactly what a full one does', same.bad);
  ok(same.grid && same.n > 0 && same.n <= same.g1, 'and the job grid narrowed from the last search is the full answer', same);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
report();
done();
