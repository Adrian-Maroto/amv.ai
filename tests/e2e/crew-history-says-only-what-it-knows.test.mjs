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
  for (let i = 0; i < 60 && !document.getElementById('mc-activity'); i++) await new Promise(x => setTimeout(x, 100));
});

const v = await page.evaluate(() => {
  const sec = document.getElementById('mc-activity');
  const rows = sec ? [...sec.querySelectorAll('.mc-act-row')].map(r => ({ cls: r.className, t: r.querySelector('.mc-act-t').textContent, m: r.querySelector('.mc-act-m').textContent.replace(/\s+/g, ' ').trim() })) : [];
  const now = [...document.querySelectorAll('.crew-now-row')].map(r => r.textContent.replace(/\s+/g, ' ').trim());
  return { rows, sub: sec ? sec.querySelector('.sec-sub').textContent : '', foot: sec ? sec.querySelector('.mc-act-foot').textContent.replace(/\s+/g, ' ').trim() : '', now };
});
const row = (t) => v.rows.find(r => r.t === t) || { m: '', cls: '' };

section('An outcome the page does not know (AMV21-82)');
ok(/Outcome unconfirmed/.test(row('Weekly price check').m) && /ref r2/.test(row('Weekly price check').m), 'the history says it is unconfirmed, with its reference', row('Weekly price check'));
ok(!/Completed|Done/.test(row('Weekly price check').m) && /\bunk\b/.test(row('Weekly price check').cls), 'never as success', row('Weekly price check'));
const nowRow = v.now.find(x => /Weekly price check/.test(x)) || '';
ok(/Outcome unconfirmed/.test(nowRow) && !/\bDone\b/.test(nowRow), 'and Running now says the same', nowRow);

section('Cost (AMV21-83)');
ok(/cost not reported yet/.test(row('Weekly price check').m), 'a missing cost is not reported yet', row('Weekly price check').m);
ok(/no charge/.test(row('Flight watch').m), 'a confirmed zero is no charge', row('Flight watch').m);
ok(/under a cent/.test(row('News summary').m) && /\$0\.12/.test(row('Morning inbox digest').m), 'sub-cent and known amounts as they are', [row('News summary').m, row('Morning inbox digest').m]);
ok(/at least \$0\.12/.test(v.foot) && /1 run not reported yet/.test(v.foot), 'the total says it is incomplete', v.foot);

section('Delivery (AMV21-84)');
ok(!/Nothing here was sent/.test(v.sub), 'no universal "nothing was sent" over a history that emailed something', v.sub);
ok(/Report emailed to you/.test(row('Morning inbox digest').m) && /Report waiting in AMV/.test(row('Flight watch').m), 'delivery said as a report to you, emailed or waiting here', [row('Morning inbox digest').m, row('Flight watch').m]);

section('Every run the total counts can be opened (AMV21-85)');
{
  const r = await page.evaluate(async () => {
    const now = Date.now();
    const results = Array.from({ length: 13 }, (_, i) => ({ id: 'h' + i, at: now - (i + 1) * 60e3, detail: 'Job ' + (i + 1), outcome: 'in-app', costUSD: 0.01 }));
    window._autoApi = _autoApi = async (path) => (path === '/auto/list' ? { ok: true, items: [], results, emailReady: true, canSchedule: true, plan: 'pro' } : { ok: true });
    S._mcActAll = false;
    await _autoRefresh(); setTab('chat'); setTab('crew');
    for (let i = 0; i < 60 && !document.getElementById('mc-activity'); i++) await new Promise(x => setTimeout(x, 100));
    const sec = () => document.getElementById('mc-activity');
    const before = { n: sec().querySelectorAll('.mc-act-row').length, foot: sec().querySelector('.mc-act-foot').textContent.replace(/\s+/g, ' ').trim() };
    const b = sec().querySelector('[data-dact="mcActAll"]'); if (b) b.click();
    await new Promise(x => setTimeout(x, 200));
    const after = { n: sec().querySelectorAll('.mc-act-row').length, oldest: [...sec().querySelectorAll('.mc-act-t')].map(x => x.textContent).pop(), foot: sec().querySelector('.mc-act-foot').textContent.replace(/\s+/g, ' ').trim() };
    return { before, hasButton: !!b, after };
  });
  ok(r.before.n === 12 && r.hasButton && /newest 12 of 13/.test(r.before.foot), 'twelve newest shown, and a way to the thirteenth', r.before);
  ok(/Across all 13 runs/.test(r.before.foot) && /\$0\.13/.test(r.before.foot), 'the total says which runs it covers', r.before.foot);
  ok(r.after.n === 13 && r.after.oldest === 'Job 13', 'Show all opens every run the total counts', r.after);
}

report(app.errors);
await app.close();
done();
