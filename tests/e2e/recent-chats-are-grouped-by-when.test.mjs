/* RECENT CHATS ARE GROUPED BY WHEN (owner, Dec 8 - the small things the
   leading assistants do). Their histories read Today, Yesterday, Previous 7
   days, Previous 30 days, then month and year; AMV's was one flat list. The
   groups follow the chats' own times, and a search answer is not split by
   headings. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp();
const { page, errors } = app;

const read = () => page.evaluate(() => [...document.querySelectorAll('#hist .hist-day, #hist .hi:not(.hi-sess)')]
  .map(e => e.classList.contains('hist-day') ? '# ' + e.textContent : e.querySelector('.hit').textContent));

section('Each chat sits under the period it was last used in');
{
  await page.evaluate(() => {
    /* Anchored to the start of today, so the test means the same thing at
       00:30 as at 23:30. */
    const n = new Date(), start = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime(), now = Date.now(), d = 864e5;
    const mk = (id, title, ago) => ({ id, title, msgs: [{ r: 'u', c: title }], created: now - ago, updated: now - ago });
    const at = (id, title, t) => ({ id, title, msgs: [{ r: 'u', c: title }], created: t, updated: t });
    S.convs = [mk('a', 'Lisbon weekend', 1000), at('b', 'Python loop', start - d / 2), at('c', 'Cover letter', start - 4 * d),
               mk('e', 'Laptop budget', 20 * d), mk('f', 'Old trip', 800 * d)];
    S.cur = 'a'; renderHist();
  });
  const rows = await read();
  const at = (t) => rows.indexOf(t);
  ok(rows[0] === '# Today' && at('Lisbon weekend') === 1, 'today’s chat under Today', rows);
  ok(at('# Yesterday') >= 0 && at('Python loop') === at('# Yesterday') + 1, 'yesterday’s under Yesterday', rows);
  ok(at('# Previous 7 days') >= 0 && at('Cover letter') === at('# Previous 7 days') + 1, 'four days ago under Previous 7 days', rows);
  ok(at('# Previous 30 days') >= 0 && at('Laptop budget') === at('# Previous 30 days') + 1, 'twenty days ago under Previous 30 days', rows);
  const yr = String(new Date(Date.now() - 800 * 864e5).getFullYear());
  ok(at('# ' + yr) >= 0 && at('Old trip') === at('# ' + yr) + 1, 'two years ago under its year', rows);
  ok(rows.filter(r => r.startsWith('# ')).length === 5, 'one heading per period, never repeated', rows);
}

section('A search answer is not split by headings');
{
  await page.evaluate(() => { const s = document.getElementById('hist-search'); if (s) { s.value = 'o'; } renderHist(); });
  const rows = await read();
  ok(rows.length > 1 && !rows.some(r => r.startsWith('# ')), 'results only, no period headings', rows);
  await page.evaluate(() => { const s = document.getElementById('hist-search'); if (s) s.value = ''; renderHist(); });
}

section('The headings are in the reader’s language');
{
  const r = await page.evaluate(async () => {
    saveStr('amv_lang', 'es');
    try { _translateUI(); } catch (e) {}
    for (let i = 0; i < 50 && !_i18nPackHave('es'); i++) await new Promise(s => setTimeout(s, 100));
    renderHist();
    const h = [...document.querySelectorAll('#hist .hist-day')].map(e => e.textContent);
    saveStr('amv_lang', 'en'); try { _translateUI(); } catch (e) {}
    return h;
  });
  ok(r.includes('Hoy') && r.includes('Ayer'), 'Today and Yesterday read Hoy and Ayer in Spanish', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('recent-chats-are-grouped-by-when') > 0) process.exitCode = 1;
done();
