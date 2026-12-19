/* EVERY STATE FITS, FROM 320 TO 1920 (Build 19 audit B19-D-11, NEW-22).

   nothing-hides-past-the-right-edge measures each screen as it opens. The
   audit's point was the states after that: a search that finds nothing, a
   job's panel, the country picker, the list of every job, the bell's list,
   the offline notice, a plan's checkout. Each is put on screen here at five
   widths, and two things are asked of it:

     · the page does not scroll sideways;
     · nothing visible sits past the left or right edge of the window unless
       something it is inside scrolls or clips sideways (a chip row does, on
       purpose - and fades to say so).

   Measured, not inferred: a state that fails to open is reported, so a
   broken trigger cannot pass by drawing nothing. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { offerOnPage } from '../lib/offer.mjs';

const WIDTHS = [{ w: 320, h: 640 }, { w: 390, h: 844 }, { w: 768, h: 1024 }, { w: 1440, h: 900 }, { w: 1920, h: 1080 }];

/* Each state: how to reach it, and what proves it is on screen. */
const STATES = [
  ['Crew: a search that finds nothing', async (p) => { await p.evaluate(() => setTab('crew')); await p.waitForSelector('#cx-q', { timeout: 15000 });
    await p.evaluate(() => { const i = document.getElementById('cx-q'); i.value = 'zzqxjv nothing'; i.dispatchEvent(new Event('input', { bubbles: true })); }); }, '.cj-empty'],
  ['Crew: a job\'s panel', async (p) => { await p.evaluate(() => { setTab('crew'); const i = document.getElementById('cx-q'); if (i) { i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); } });
    await p.waitForSelector('#cj-grid .cj-card-b', { timeout: 20000 });
    await p.evaluate(() => document.querySelector('#cj-grid .cj-card-b').click()); }, '#ovr .cwp, #ovr [role="dialog"], .cwp'],
  ['Crew: the country picker', async (p) => { await p.evaluate(() => setTab('crew')); await p.waitForSelector('#cw-where', { timeout: 15000 });
    await p.evaluate(() => document.getElementById('cw-where').click()); }, '#ovr [role="dialog"], #ovr .ov, .cc-pick, [role="listbox"]'],
  ['Crew: every job in every country', async (p) => { await p.evaluate(() => setTab('crew')); await p.waitForSelector('#cw-where', { timeout: 15000 });
    await p.evaluate(() => cjDirectory()); }, '.cxd'],
  ['Tasks: a search that finds nothing', async (p) => { await p.evaluate(() => setTab('tasks')); await p.waitForSelector('#tk-find', { timeout: 15000 });
    await p.evaluate(() => { const i = document.getElementById('tk-find'); i.value = 'zzqxjv nothing'; i.dispatchEvent(new Event('input', { bubbles: true })); }); }, '.cj-empty'],
  ['Integrations: a search typed in', async (p) => { await p.evaluate(() => setTab('integrations')); await p.waitForSelector('#int-q', { timeout: 15000 });
    await p.evaluate(() => { const i = document.getElementById('int-q'); i.focus(); i.value = 'gmail'; i.dispatchEvent(new Event('input', { bubbles: true })); }); }, '#int-q'],
  ['The bell\'s list', async (p) => { await p.evaluate(() => setTab('chat')); await p.waitForSelector('#notif-btn', { timeout: 15000 });
    await p.evaluate(() => document.getElementById('notif-btn').click()); }, '[role="dialog"], .notif-pop, #notif-pop, .np'],
  ['Offline', async (p) => { await p.evaluate(() => setTab('chat')); await p.evaluate(() => window.dispatchEvent(new Event('offline'))); }, null],
  ['A plan\'s checkout page', async (p) => { await p.evaluate(() => openUpgrade('pro')); }, '.sv'],
];

/* What sits past an edge. A row MADE to scroll sideways (a chip row marked
   data-hscroll, a code block, a table) may hold more than the screen; any
   other box that scrolls sideways is a defect even when the page does not -
   an overlay you can drag sideways is the bug, not an excuse for it. */
const MEASURE = () => {
  const W = window.innerWidth, out = [];
  const meant = (el) => !!el.closest('[data-hscroll], pre, code, table, .tbl-wrap, .md-table, .ta-list');
  const shown = (el) => { const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity !== 0 && !el.closest('[aria-hidden="true"], [hidden], template, .sr-only, .vh'); };
  for (const el of document.body.querySelectorAll('*')) {
    if (out.length >= 6) break;
    const cs = getComputedStyle(el);
    if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0 && shown(el) && !meant(el))
      out.push('scrolls sideways: ' + (el.id ? '#' + el.id : el.tagName.toLowerCase() + '.' + String(el.className || '').split(' ')[0]) + ' +' + (el.scrollWidth - el.clientWidth));
  }
  const clipped = (el) => { for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
    const o = getComputedStyle(a).overflowX; if (o === 'hidden' || o === 'clip' || ((o === 'auto' || o === 'scroll') && meant(a))) return true; } return false; };
  for (const el of document.body.querySelectorAll('*')) {
    if (out.length >= 6) break;
    if (!shown(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    if (r.right <= W + 1 && r.left >= -1) continue;
    /* Off screen entirely on purpose (a drawer parked outside, a skip link). */
    if (r.left >= W || r.right <= 0) continue;
    if (clipped(el)) continue;
    out.push((el.id ? '#' + el.id : el.tagName.toLowerCase() + '.' + String(el.className || '').split(' ')[0]) + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
  }
  return { page: document.documentElement.scrollWidth > W + 1, over: out };
};

for (const v of WIDTHS) {
  const app = await bootApp({ tab: 'chat', viewport: { width: v.w, height: v.h }, hasTouch: v.w < 1024, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
  const { page, errors } = app;
/* What a deployment with every connection tested offers (Build 26 audit A009). */
await offerOnPage(page, '*');
  await page.waitForFunction(() => typeof window._ccReady === 'function', null, { timeout: 15000 }).catch(() => {});
  section('Every state fits at ' + v.w + 'x' + v.h);
  for (const [name, go, proof] of STATES) {
    await page.evaluate(() => { try { const o = document.getElementById('ovr'); if (o) o.innerHTML = ''; document.body.classList.remove('no-scroll'); } catch (e) {} });
    let opened = true;
    try { await go(page); await page.waitForTimeout(700); if (proof) opened = await page.evaluate((s) => !!document.querySelector(s), proof); }
    catch (e) { opened = false; }
    ok(opened, name + ' - opens', proof);
    if (!opened) continue;
    const m = await page.evaluate(MEASURE);
    ok(!m.page && m.over.length === 0, name + ' - fits', m);
  }
  ok(errors.length === 0, 'no page errors at ' + v.w, errors.slice(0, 3));
  await app.close();
}

report();
done();
