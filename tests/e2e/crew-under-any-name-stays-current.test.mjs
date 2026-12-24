/* CREW UNDER ANY NAME STAYS CURRENT (Build 21 audit AMV21-93).

   Crew opens as "crew" and as "extensions". Its refresh checked for "crew",
   so opened the other way it stopped on its first tick and the panel quietly
   went stale. The alias now resolves to one name on the way in. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'crew' });
const { page } = app;
await page.waitForTimeout(1200);

const r = await page.evaluate(async () => {
  saveStr('amv_plan', 'pro');
  /* The server's list, which the page reads on each refresh. */
  window.__srv = [{ id: 'first1', detail: 'Already on', repeat: 'daily', active: true, next: Date.now() + 3600e3 }];
  window._autoApi = _autoApi = async (path) => (path === '/auto/list' ? { ok: true, items: window.__srv.slice(), results: [], emailReady: true, canSchedule: true, plan: 'pro' } : { ok: true });
  _AUTOS = window.__srv.slice();
  try { Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); } catch (e) {}
  setTab('chat');
  setTab('extensions');
  for (let i = 0; i < 40 && !document.getElementById('crew-now'); i++) await new Promise(x => setTimeout(x, 100));
  const tab = S.tab;
  // Something changes on the server side after the screen is drawn.
  /* After the first refresh has landed: the page's list changes, and only the
     panel's own tick (every 15 seconds) can draw it. */
  await new Promise(x => setTimeout(x, 1500));
  const late = { id: 'late1', detail: 'Arrived after opening', repeat: 'daily', active: true, next: Date.now() + 7200e3 };
  window.__srv.push(late); _AUTOS = _AUTOS.concat(late);
  await new Promise(x => setTimeout(x, 16500));
  window.__dbg = { autos: (_AUTOS||[]).map(a=>a.id), t: _crewNowT, html: _crewNowHTML().includes('Arrived') };
  return { dbg: window.__dbg, tab, text: ((document.getElementById('crew-now') || {}).textContent || '') + ((document.getElementById('mc-sched') || {}).textContent || '') || ('NONE ' + S.tab + ' ' + !!document.getElementById('mc-activity') + ' ' + (document.getElementById('vc')||{}).textContent.slice(0,120)) };
});

section('Opened as "extensions"');
ok(r.tab === 'crew', 'it is the Crew screen by its one name', r.tab);
ok(/Arrived after opening/.test(r.text), 'and its panel keeps refreshing', JSON.stringify(r.dbg) + r.text.slice(0, 120));

section('A running job opens from its row (Build 21 audit AMV21-91)');
{
  const o = await page.evaluate(async () => {
    const b = [...document.querySelectorAll('#mc-sched .crw-open')].find(x => x.getAttribute('data-darg') === 'first1');
    if (!b) return { found: false };
    b.focus(); b.click();
    await new Promise(x => setTimeout(x, 300));
    const dlg = document.querySelector('#ovr [role="dialog"], #ovr .cwp, #ovr .ob');
    const text = dlg ? dlg.textContent : '';
    closeOvr();
    await new Promise(x => setTimeout(x, 600));
    const back = document.activeElement && document.activeElement.getAttribute('data-darg');
    return { found: true, isButton: b.tagName === 'BUTTON', text: text.slice(0, 200), back };
  });
  ok(o.found && o.isButton, 'its row under Always on is a button', o);
  ok(/Already on/.test(o.text), 'pressing it opens that job', o.text);
  ok(o.back === 'first1', 'and closing returns to the row it came from', o.back);
}

section('Each run opens by its own id (Build 21 audit AMV21-91)');
{
  const o = await page.evaluate(async () => {
    const now = Date.now();
    _AUTO_RESULTS.length = 0;
    _AUTO_RESULTS.push(
      { id: 'r-old', autoId: 'first1', detail: 'Already on', at: now - 2 * 86400e3, kind: 'done', outcome: 'in-app', out: 'Monday report: **3 items** need you.', costUSD: 0.02 },
      { id: 'r-new', autoId: 'first1', detail: 'Already on', at: now - 3600e3, kind: 'failed', out: '', costUSD: 0 },
      { id: 'r-other', autoId: 'late1', detail: 'Arrived after opening', at: now - 600e3, kind: 'done', outcome: 'in-app', out: 'Other job report', costUSD: 0.01 });
    /* The job's own panel lists its runs, newest first, and only its own. */
    const b = [...document.querySelectorAll('#mc-sched .crw-open')].find(x => x.getAttribute('data-darg') === 'first1');
    b.click(); await new Promise(x => setTimeout(x, 300));
    const runs = [...document.querySelectorAll('#ovr .crew-run-open')].map(x => x.getAttribute('data-darg'));
    /* Open the older run from the list. */
    const btn = document.querySelector('#ovr .crew-run-open[data-darg="r-old"]');
    btn.focus(); btn.click(); await new Promise(x => setTimeout(x, 300));
    const dlg = document.querySelector('#ovr .crw-win[data-run]');
    const one = dlg ? { run: dlg.getAttribute('data-run'), text: dlg.textContent, bold: !!dlg.querySelector('.crew-run-out strong'), job: !!dlg.querySelector('[data-dact="crewOpenAuto"][data-darg="first1"]'), share: !!dlg.querySelector('[data-dact="awayShare"][data-darg="r-old"]') } : null;
    closeOvr(); await new Promise(x => setTimeout(x, 400));
    /* A failed run with nothing written says so. */
    crewOpenRun('r-new'); await new Promise(x => setTimeout(x, 200));
    const failed = (document.querySelector('#ovr .crw-win[data-run]') || {}).textContent || '';
    closeOvr();
    /* A run that is gone says so instead of opening something else. */
    crewOpenRun('r-missing'); await new Promise(x => setTimeout(x, 200));
    const gone = !document.querySelector('#ovr .crw-win');
    /* The activity timeline's rows open the same run. */
    crewHistory(); await new Promise(x => setTimeout(x, 100));
    const actIds = [...document.querySelectorAll('#mc-activity .crew-run-open')].map(x => x.getAttribute('data-darg')); closeOvr();
    return { runs, one, failed, gone, actIds };
  });
  ok(JSON.stringify(o.runs) === JSON.stringify(['r-new', 'r-old']), 'a job lists its own runs, newest first, and no other job\'s', o.runs);
  ok(o.one && o.one.run === 'r-old' && /3 items/.test(o.one.text) && o.one.bold, 'a run opens by its id with its full report, rendered like an answer', o.one);
  ok(o.one && o.one.job && o.one.share, 'and leads back to its job, with Share for its report', o.one);
  ok(/produced no output/.test(o.failed), 'a run with nothing written says so', o.failed.slice(0, 160));
  ok(o.gone, 'a run that is no longer recorded opens nothing in its place', o.gone);
  ok(['r-new', 'r-old', 'r-other'].every(id => o.actIds.includes(id)), 'every row in What AMV did on its own opens its run', o.actIds);
}

report(app.errors);
await app.close();
done();
