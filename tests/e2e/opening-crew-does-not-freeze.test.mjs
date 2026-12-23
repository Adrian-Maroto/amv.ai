/* @exclusive - this suite times the page on a slowed CPU. Beside three other
   browsers it would time the machine instead. */
/* OPENING CREW DOES NOT FREEZE THE PAGE.

   Asked for: "make sure there is no lag, one more sweep - like bad lag".
   Measured at 4x CPU slowdown (a mid-range phone), every screen was timed
   from the click to the first painted frame. Crew was the outlier: the page
   froze for 306ms, for two reasons, both fixed and both pinned here.

     - About 85% of its elements are the categories and catalogue below the
       fold, and the browser laid them all out before painting the top. They
       are now content-visibility:auto, laid out when scrolled near.
     - The Crew box measured itself straight after the page was drawn, which
       forced the whole page through layout twice before it could paint.
       Where the browser can size a field to its content (field-sizing), it
       does, and nothing is measured.

   The budget is a tripwire several times today's figure, not a target: a
   flaky budget is one somebody deletes. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'T', email: 't@x.com', ini: 'T' } });
const { page, errors } = app;
await page.setViewportSize({ width: 390, height: 844 });

section('The structure that keeps it fast is in place');
{
  await page.evaluate(async () => { setTab('crew'); await __amvCards(); });
  const r = await page.evaluate(() => {
    const box = document.getElementById('mc-cmd-input');
    return { drawn: document.querySelectorAll('#cj-grid .cj-card').length, sizing: box && getComputedStyle(box).fieldSizing,
             native: typeof _MC_FIELD_SIZING !== 'undefined' && _MC_FIELD_SIZING };
  });
  /* Nov 15: the catalogue is not drawn and skipped any more - only its first
     rows are drawn at all, the rest on Show more or a search. */
  ok(r.drawn > 0 && r.drawn <= 48, 'only the first jobs are drawn on arrival', r);
  ok(r.native && r.sizing === 'content', 'and the Crew box sizes itself with no measuring script', r);
  const reads = await page.evaluate(() => {
    let n = 0; const d = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get() { n++; return d.get.call(this); } });
    try { _mcCmdFit(document.getElementById('mc-cmd-input')); } finally { Object.defineProperty(HTMLElement.prototype, 'offsetHeight', d); }
    return n;
  });
  ok(reads === 0, 'fitting the box reads no layout', reads);
}

section('At 4x CPU, Crew paints without a long freeze');
{
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const runs = [];
  /* The catalogue's jobs (a few thousand - ~23,000 for the United States)
     are made once per country and language and kept. Nov 16: they were made
     again on every visit, twice over, and on CI's runner that was a 0.7-1.5s
     freeze each time Crew opened. Held directly, not only by the timing. */
  await page.evaluate(() => _ccReady().then(() => ccCrewLoad(_cwCountryGuess())));
  await page.evaluate(() => { window.__kept = (window._ccCrewJobs || {})[_cwCountryGuess()]; });
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => setTab('help'));
    await page.waitForTimeout(400);
    runs.push(await page.evaluate(async () => {
      const lt = []; const po = new PerformanceObserver(l => { for (const e of l.getEntries()) lt.push(e.duration); });
      po.observe({ type: 'longtask' });
      const t0 = performance.now(); setTab('crew');
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const paint = performance.now() - t0;
      await new Promise(r => setTimeout(r, 600)); po.disconnect();
      return { paint: Math.round(paint), longest: Math.round(Math.max(0, ...lt)) };
    }));
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const kept = await page.evaluate(() => ({ n: (window.__kept || []).length, same: window.__kept === (window._ccCrewJobs || {})[_cwCountryGuess()] }));
  ok(kept.n > 1000 && kept.same, 'the catalogue’s jobs are made once and kept, not again on every visit', kept);
  const best = runs.reduce((a, b) => (b.paint < a.paint ? b : a));
  ok(best.paint < 900, 'first paint well inside a second (measured ~300ms)', runs);
  ok(best.longest < 600, 'and no single freeze over 600ms (measured ~170ms)', runs);
}

section('At 4x CPU, switching country does not freeze Crew');
{
  /* Build 19 audit B19-P-04: switching to a country Crew had not made yet
     was a 150-290 ms task. Its order is worked out as numbers once per kind,
     each id is checked once inside the sliced build, and the list takes the
     country's jobs as they are (Nov 28; measured ~110 ms on a quiet CPU). */
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const r = await page.evaluate(async () => {
    const to = _cwCountryGuess() === 'GB' ? 'FR' : 'GB';
    const lt = []; const po = new PerformanceObserver(l => { for (const e of l.getEntries()) lt.push(e.duration); });
    po.observe({ type: 'longtask' });
    _cwSetCountry(to); renderCrewView();
    await _ccReady(); await ccCrewLoad(to); await new Promise(x => setTimeout(x, 1500)); po.disconnect();
    const jobs = (window._ccCrewJobs || {})[to] || [];
    return { to, n: jobs.length, unique: new Set(jobs.map(j => j.id)).size === jobs.length, longest: Math.round(Math.max(0, ...lt)),
      drawn: document.querySelectorAll('#cj-grid .cj-card').length };
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  ok(r.n > 1000 && r.unique, 'the new country’s jobs are made, each id once', r);
  ok(r.drawn > 0, 'and drawn', r);
  ok(r.longest < 450, 'with no single freeze over 450ms (measured ~110ms)', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('opening-crew-does-not-freeze') > 0) process.exitCode = 1;
done();
