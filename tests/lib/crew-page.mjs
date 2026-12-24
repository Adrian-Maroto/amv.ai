/* CREW'S PAGE, READ OFF THE SCREEN (Dec 24).

   Each job stands in one place: Needs you, Running now (with what is coming up and
   what is done), Always on. Every suite that asks "where is this job, and what does
   it say" reads it from here, so a change to a row is one change to the tests too.

   `readsCrew(page)` puts `__crewRows()` on the page. Call it again after a reload.
   A row is { id, st, at: 'needs'|'now'|'always', part, t, s, on, acts }:
   its job, its state, where it stands and under which small heading, what it is
   called, the line about it, its switch (null without one), and what it can do. */
export const readsCrew = (page) => page.evaluate(() => {
  const words = (r, q) => ((r.querySelector(q) || {}).textContent || '').replace(/\s+/g, ' ').trim();
  window.__crewRows = () => [...document.querySelectorAll('.crew-page .crw-row')].map(r => {
    const part = r.closest('.crw-part'), sw = r.querySelector('[role="switch"]');
    return { id: r.dataset.autoId || '', st: r.dataset.st || '',
      at: r.closest('#mc-appr') ? 'needs' : r.closest('#crew-now') ? 'now' : r.closest('#mc-sched') ? 'always' : '',
      part: part ? words(part, '.crw-pt') : '', t: words(r, '.crw-t'), s: words(r, '.crw-s'),
      on: sw ? sw.getAttribute('aria-checked') === 'true' : null,
      acts: [...r.querySelectorAll('[data-dact]')].map(b => b.dataset.dact + '|' + (b.dataset.darg || '')) };
  });
});
export const crewRows = async (page) => { if (!await page.evaluate(() => !!window.__crewRows)) await readsCrew(page); return page.evaluate(() => window.__crewRows()); };
export const crewRow = async (page, words) => (await crewRows(page)).find(r => (words instanceof RegExp ? words.test(r.t) : r.t.includes(words)) ) || null;
/* What a window of Crew says, opened by its own function: a job, a run, or everything that ran. */
export const crewWindow = (page, open, arg) => page.evaluate(async ([open, arg]) => {
  window[open](arg); await new Promise(x => setTimeout(x, 200));
  const w = document.querySelector('#ovr .crw-win'); return w ? w.innerText.replace(/\s+/g, ' ').trim() : null;
}, [open, arg]);
/* What is rarely needed is behind the three dots of a window: open them, as a person would. */
export const crewMenu = async (page) => { await page.waitForSelector('#ovr .crw-dots > button', { timeout: 8000 }); if (await page.evaluate(() => document.querySelector('#ovr .crw-menu').hidden)) await page.click('#ovr .crw-dots > button'); };
