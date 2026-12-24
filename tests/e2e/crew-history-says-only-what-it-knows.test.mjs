/* CREW HISTORY SAYS ONLY WHAT IT KNOWS (Build 21 audit AMV21-82, 83, 84).

   82: an outcome the page did not know read "Completed" in the history and
       "Done" in Running now. One reader now names known outcomes and calls
       anything else "Outcome unconfirmed", with a reference.
   83: a missing cost and a confirmed zero both read "nothing", and the total
       counted missing as zero. Missing now reads "not reported yet", zero
       "no charge", and the total says when it is incomplete.
   84: the history said nothing was sent while a row said "Emailed to you".
       The universal claim is gone; delivery is said as what it is - a report
       emailed to you, or waiting for you here. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { readsCrew, crewWindow } from '../lib/crew-page.mjs';

const app = await bootApp({ tab: 'crew' });
const { page } = app;
await page.evaluate(() => { saveStr('amv_plan', 'pro'); });
await page.waitForTimeout(1500);
await page.evaluate(async () => {
  const now = Date.now();
  const results = [
    { id: 'r1', at: now - 60e3, detail: 'Morning inbox digest', outcome: 'emailed', costUSD: 0.12 },
    { id: 'r2', at: now - 120e3, detail: 'Weekly price check', outcome: 'custom-result' },
    { id: 'r3', at: now - 180e3, detail: 'Flight watch', outcome: 'in-app', costUSD: 0 },
    { id: 'r4', at: now - 240e3, detail: 'News summary', outcome: 'failed', costUSD: 0.004 },
  ];
  window._autoApi = _autoApi = async (path) => (path === '/auto/list' ? { ok: true, items: [], results, emailReady: true, canSchedule: true, plan: 'pro' } : { ok: true });
  await _autoRefresh();
  setTab('chat'); setTab('crew');
  for (let i = 0; i < 60 && !document.querySelector('#crew-now .crw-row'); i++) await new Promise(x => setTimeout(x, 100));
});
await readsCrew(page);
const history = () => page.evaluate(async () => {
  const b = document.querySelector('[data-dact="crewHistory"]'); if (!b) return { rows: [], text: '' };
  b.click(); await new Promise(x => setTimeout(x, 200)); const w = document.querySelector('#mc-activity .crw-win');
  const out = { text: w ? w.innerText.replace(/\s+/g, ' ').trim() : '', rows: w ? [...w.querySelectorAll('.crw-row')].map(r => ({ st: r.dataset.st, t: r.querySelector('.crw-t').textContent.trim(), m: r.querySelector('.crw-s').textContent.replace(/\s+/g, ' ').trim() })) : [] };
  closeOvr(); return out;
});
const v = await history(), now = await page.evaluate(() => window.__crewRows());
const row = (t) => v.rows.find(r => r.t === t) || { m: '', st: '' }, here = (t) => now.find(r => r.t === t) || { s: '', at: '' };

section('An outcome the page does not know (AMV21-82)');
ok(/Outcome unconfirmed/.test(row('Weekly price check').m) && /ref r2/.test(row('Weekly price check').m), 'the history says it is unconfirmed, with its reference', row('Weekly price check'));
ok(!/Completed|Done/.test(row('Weekly price check').m) && row('Weekly price check').st === 'unk', 'never as success', row('Weekly price check'));
ok(here('Weekly price check').at === 'needs' && /Outcome unconfirmed/.test(here('Weekly price check').s) && !/\bDone\b/.test(here('Weekly price check').s), 'and on the page it stands under what needs them, saying the same', here('Weekly price check'));

section('What a run cost is not said (owner, Dec 23)');
{
  const all = v.text + ' ' + await page.evaluate(() => document.querySelector('.crew-page').innerText + ' ' + document.getElementById('crew-now').innerText);
  ok(v.rows.length === 4 && !/\$|\bcost|no charge|under a cent|\bspent\b|not reported yet/i.test(all), 'not in the record, and not on the page', (all.match(/.{24}(\$|cost|spent).{24}/i) || [])[0]);
  const one = await crewWindow(page, 'crewOpenRun', 'r1'); await page.evaluate(() => closeOvr());
  ok(one && !/\$|\bcost|\bspent\b/i.test(one), 'nor in the run\u2019s own window', one);
}

section('Delivery (AMV21-84)');
ok(!/Nothing here was sent/.test(v.text), 'no universal "nothing was sent" over a history that emailed something', v.text.slice(0, 200));
ok(/Report emailed to you/.test(row('Morning inbox digest').m) && /Report waiting in AMV/.test(row('Flight watch').m), 'delivery said as a report to you, emailed or waiting here', [row('Morning inbox digest').m, row('Flight watch').m]);

section('Every run it counts can be opened (AMV21-85)');
{
  await page.evaluate(async () => {
    const now = Date.now();
    const results = Array.from({ length: 13 }, (_, i) => ({ id: 'h' + i, at: now - (i + 1) * 60e3, detail: 'Job ' + (i + 1), outcome: 'in-app', out: 'Report ' + (i + 1), costUSD: 0.01 }));
    window._autoApi = _autoApi = async (path) => (path === '/auto/list' ? { ok: true, items: [], results, emailReady: true, canSchedule: true, plan: 'pro' } : { ok: true });
    await _autoRefresh(); setTab('chat'); setTab('crew'); await new Promise(x => setTimeout(x, 300));
  });
  const h = await history();
  ok(h.rows.length === 13 && /13 runs/.test(h.text) && h.rows[12].t === 'Job 13', 'thirteen are counted, and thirteen are there, oldest last', { n: h.rows.length, last: h.rows[h.rows.length - 1] });
  const r = await page.evaluate(async () => { document.querySelector('[data-dact="crewHistory"]').click(); await new Promise(x => setTimeout(x, 150)); [...document.querySelectorAll('#mc-activity .crew-run-open')].pop().click(); await new Promise(x => setTimeout(x, 200)); const w = document.querySelector('#ovr .crw-win'); return w && { run: w.getAttribute('data-run'), text: w.innerText.replace(/\s+/g, ' ') }; });
  ok(r && r.run === 'h12' && /Report 13/.test(r.text), 'and the oldest opens too', r);
}

report(app.errors);
await app.close();
done();
