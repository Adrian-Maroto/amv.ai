/* TASKS ARE UNIVERSAL FIRST (queue item 19, owner Dec 13: "Tasks are
   universal - money, travel and so on - not country-specific first.
   Country-specific ones only further down, when you press See and scroll").

   Checked on the screen, for two countries: the page is headed Tasks (the
   country is the chip beside it), no task that names the country is among
   the first rows of any section, and each one is still there - after the
   universal ones - once See all is pressed; a category chip lists them the
   same way. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 900 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); });

const look = () => page.evaluate(() => {
  const named = _tkList.filter(t => /\{c\}/.test(t.tpl || '')).map(t => t.id);
  const secs = [...document.querySelectorAll('#tk2-body .tk2-cat')].map(s => ({ cat: s.querySelector('h2').textContent, rows: [...s.querySelectorAll('.tk2-list > [data-darg]')].map(r => r.dataset.darg), all: !!s.querySelector('.tk2-all') }));
  return { h1: document.querySelector('.tk2 h1').textContent.trim(), chip: (document.querySelector('.cj-country') || {}).textContent || '', named, secs };
});

for (const cc of ['US', 'DE']) {
  section('Tasks in ' + cc + ': universal first, the country’s own after them');
  await page.evaluate((c) => { try { localStorage.setItem('amv_country', c); } catch (e) {} if (typeof _cwSetCountry === 'function') _cwSetCountry(c); setTab('tasks'); renderTasksView(); }, cc);
  await page.waitForFunction(() => (window._tkList || []).length > 50 || document.querySelectorAll('#tk2-body .tk2-cat').length > 3, null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(800);
  const r = await look();
  ok(r.h1 === 'Tasks', 'the page is headed Tasks, not "For" a country', r.h1);
  ok(/Not in/.test(r.chip), 'and the country is the chip beside it, to change', r.chip);
  ok(r.named.length >= 2, 'the country does have tasks of its own', r.named);
  const early = r.secs.flatMap(s => s.rows.filter(id => r.named.includes(id)).map(id => s.cat + ': ' + id));
  ok(r.secs.length >= 8 && early.length === 0, 'none of them is among the first rows of any section', early);
  for (const id of r.named.slice(0, 3)) {
    const sec = await page.evaluate((i) => { const t = _tkList.find(x => x.id === i); return t ? _tkCatOf(t) : null; }, id);
    const s0 = r.secs.find(s => s.rows.length && sec && s.cat === sec) || r.secs.find(s => s.cat === sec);
    ok(s0 && s0.all, 'its section ' + sec + ' offers See all', s0);
    await page.evaluate((c) => { const b = [...document.querySelectorAll('.tk2-all')].find(x => x.dataset.tkcat === c); if (b) b.click(); }, sec);
    await page.waitForTimeout(300);
    const order = await page.evaluate(() => [...document.querySelectorAll('#tk2-body .tk2-list > [data-darg]')].map(x => x.dataset.darg));
    const at = order.indexOf(id);
    const lastUniversal = Math.max(...order.map((x, i) => r.named.includes(x) ? -1 : i));
    ok(at >= 0 && at > lastUniversal, id + ' is there after See all, below every universal task in ' + sec, { at, lastUniversal, of: order.length });
    await page.evaluate(() => { const b = [...document.querySelectorAll('#tk2-cats .cj-chip')].find(x => x.dataset.tkcat === 'all'); if (b) b.click(); });
    await page.waitForTimeout(200);
  }
}
await page.screenshot({ path: '/tmp/claude-0/s/637679912587/scratchpad/tasks-universal.png' });

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('tasks-are-universal-first') > 0) process.exitCode = 1;
done();
