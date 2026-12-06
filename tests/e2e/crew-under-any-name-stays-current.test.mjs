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
  return { dbg: window.__dbg, tab, text: (document.getElementById('crew-now') || {}).textContent || ('NONE ' + S.tab + ' ' + !!document.getElementById('mc-activity') + ' ' + (document.getElementById('vc')||{}).textContent.slice(0,120)) };
});

section('Opened as "extensions"');
ok(r.tab === 'crew', 'it is the Crew screen by its one name', r.tab);
ok(/Arrived after opening/.test(r.text), 'and its panel keeps refreshing', JSON.stringify(r.dbg) + r.text.slice(0, 120));

section('A running job opens from its row (Build 21 audit AMV21-91)');
{
  const o = await page.evaluate(async () => {
    const b = [...document.querySelectorAll('.crew-now-open')].find(x => x.getAttribute('data-darg') === 'first1');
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
  ok(o.found && o.isButton, 'the job name in Running now is a button', o);
  ok(/Already on/.test(o.text), 'pressing it opens that job', o.text);
  ok(o.back === 'first1', 'and closing returns to the row it came from', o.back);
}

report(app.errors);
await app.close();
done();
