/* SHOW MORE ADDS (Dec 22).

   Crew's jobs, All jobs, Tasks and the search of every country's services each
   drew every row again on every press - the old ones with the new. Three thousand
   rows in, a press took a second on a fast machine, and longer on a phone. The
   button that had just been pressed went with them, so somebody using a keyboard
   was put back at the top of the page. It was found because one suite pressed the
   button until a section was whole and kept running out of time.

   Speed is not measured here: a clock on a busy machine says little. What made it
   slow is measured instead - whether the rows that were already there are still
   the same rows, and how many were thrown away. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 900 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(() => { document.getElementById('cookie-consent-banner')?.remove(); });

/* One press, by keyboard or by pointer, and everything that happened to the rows. */
const press = (list, btn, how = 'keyboard') => page.evaluate(async ({ list, btn, how }) => {
  const box = document.querySelector(list), was = [...box.children], b = document.querySelector(btn);
  let gone = 0, came = 0;
  const seen = (ms) => { for (const m of ms) { gone += [...m.removedNodes].filter(n => n.nodeType === 1).length; came += [...m.addedNodes].filter(n => n.nodeType === 1).length; } };
  const o = new MutationObserver(seen); o.observe(box.parentElement, { childList: true, subtree: true });
  if (how === 'keyboard') b.focus(); else if (document.activeElement) document.activeElement.blur();
  b.click();
  for (let i = 0; i < 100 && document.querySelectorAll(list + ' > *').length === was.length; i++) await new Promise(r => setTimeout(r, 30));
  seen(o.takeRecords()); o.disconnect();
  const now = [...document.querySelectorAll(list + ' > *')], id = (e) => { const d = e.matches('[data-darg]') ? e : e.querySelector('[data-darg]'); return d ? d.dataset.darg : e.textContent.trim(); }, ids = now.map(id);
  return { was: was.length, now: now.length, same: was.every((e, i) => now[i] === e), gone, came, twice: ids.length - new Set(ids).size, ids,
    at: now.findIndex(e => e.contains(document.activeElement)), btn: !!document.querySelector(btn), left: ((document.querySelector(btn + ' .cj-n') || {}).textContent || '').replace(/\D/g, '') };
}, { list, btn, how });
const holds = (name, r, step, want) => {
  ok(r.now === r.was + step, name + ': ' + step + ' more, after ' + r.was, r.now);
  ok(r.same && r.gone === 0 && r.came === step, name + ': the rows already there are the same rows, and only the new ones are drawn', { same: r.same, gone: r.gone, came: r.came });
  ok(r.twice === 0 && (!want || JSON.stringify(r.ids) === JSON.stringify(want)), name + ': none twice, none skipped, in the list’s order', r.twice);
  ok(r.at === r.was, name + ': the keyboard is on the first new row', r.at);
};

section('Crew');
{
  await page.evaluate(async () => { _cwSetCountry('ES'); setTab('crew'); });
  await page.waitForFunction(() => typeof _cjList === 'function' && (window._ccCrewJobs || {}).ES && document.querySelector('#cj-grid .cj-card-b[data-darg]'), null, { timeout: 30000 });
  /* The categories, by size: the largest for the press in the middle, a small one for the end. */
  const by = await page.evaluate(() => { const n = {}; _cjList().forEach(j => { const c = _cjCat(j); n[c] = (n[c] || 0) + 1; }); return Object.entries(n).sort((a, b) => b[1] - a[1]); });
  const small = by.filter(x => x[1] > 24 && x[1] <= 24 + 48 * 8).pop();
  await page.evaluate((c) => cjCat(c), by[0][0]);
  const want = (n) => page.evaluate((n) => _cjFiltered().slice(0, n).map(j => j.id), n);
  let r = await press('#cj-grid .cj-grid', '#cj-grid .cj-more');
  holds('the largest section', r, 48, await want(72));
  r = await press('#cj-grid .cj-grid', '#cj-grid .cj-more', 'pointer');
  ok(r.now === 120 && r.same && r.gone === 0 && r.at === -1, 'pressed with a finger or a mouse, nothing takes the focus', { now: r.now, at: r.at });
  if (small) {
    await page.evaluate((c) => cjCat(c), small[0]);
    let presses = 0, last = null;
    while (await page.$('#cj-grid .cj-more') && presses < 10) { last = await press('#cj-grid .cj-grid', '#cj-grid .cj-more'); presses++; }
    ok(last && last.now === small[1] && !last.btn && last.gone === 1, 'at the end of a section the button goes, and nothing else does', { small, last: last && { now: last.now, gone: last.gone } });
    ok(last && last.at === last.was, 'and the keyboard is on the first of the last rows, not back at the top of the page', last && last.at);
  } else ok(false, 'a section small enough to finish', by);
  /* A job switched on moves to the front of the list. The screen may still show the
     order from before; adding to that would show one job twice and lose another. */
  await page.evaluate((c) => { cjCat(c); const j = _cjFiltered()[200]; const all = _cwJobs(); all.push({ ...j, on: true }); _cwSaveJobs(all); }, by[0][0]);
  await page.evaluate(() => document.querySelector('#cj-grid .cj-more').click());
  const after = await page.evaluate(() => ({ drawn: [...document.querySelectorAll('#cj-grid .cj-card-b')].map(b => b.dataset.darg), list: _cjFiltered().slice(0, 72).map(j => j.id) }));
  ok(after.drawn.length === 72 && JSON.stringify(after.drawn) === JSON.stringify(after.list), 'when the list has changed since it was drawn, it is drawn afresh - no job twice, none lost', { n: after.drawn.length });
  await page.evaluate(() => { _cwSaveJobs(_cwJobs().filter(j => !/^ccj-/.test(j.id))); });
}

section('All jobs');
{
  await page.evaluate(() => cjDirectory());
  await page.waitForFunction(() => typeof _cjdLoading !== 'undefined' && !_cjdLoading && document.querySelector('#cxd-more'), null, { timeout: 60000 });
  const r = await press('#cxd-list > div:first-child', '#cxd-more');
  holds('every job in every country', r, 120, await page.evaluate(() => _cjdRows().rows.map(j => j.id)));
  const total = await page.evaluate(() => _cjdRows().n);
  ok(+r.left === total - 180, 'and the button says how many are left', { left: r.left, total });
  await page.evaluate(() => closeOvr());
}

section('Tasks');
{
  await page.evaluate(() => setTab('tasks'));
  await page.waitForFunction(() => document.querySelectorAll('#tk2-body .tk-row').length > 5, null, { timeout: 30000 });
  await page.evaluate(() => { _tkC = _tkCats().map(c => [c, _tkList.filter(t => _tkCatOf(t) === c).length]).sort((a, b) => b[1] - a[1])[0][0]; _tkN = 60; _tkPaint(); });
  const r = await press('#tk2-body .tk2-list', '#tk-more');
  holds('the largest section', r, 120, await page.evaluate(() => _tkRows().slice(0, 180).map(t => t.id)));
  ok(+r.left === await page.evaluate(() => _tkRows().length) - 180, 'and the button says how many are left', r.left);
  /* The empty search's own button was wired when the list was drawn again, and not when
     the screen was opened on it: search, look elsewhere, come back, and it did nothing. */
  await page.evaluate(() => { _tkQ = 'zzqx plumbing'; _tkC = 'all'; setTab('chat'); setTab('tasks'); });
  await page.waitForSelector('#tk-none-go'); await page.click('#tk-none-go'); await page.waitForTimeout(400);
  const asked = await page.evaluate(() => ({ tab: S.tab, box: ($('mta') || {}).value }));
  ok(asked.tab === 'chat' && asked.box === 'zzqx plumbing', 'coming back to a search with no match, Ask in chat still asks', asked);
  await page.evaluate(() => { _tkQ = ''; $('mta').value = ''; });
}

section('Services in every country');
{
  await page.evaluate(() => setTab('integrations')); await page.waitForTimeout(1500);
  await page.evaluate(() => cdirAll('bank', true));
  await page.waitForSelector('#cdir-cc-more', { timeout: 30000 });
  const left = (t) => +String(t).replace(/\D/g, ''), said = left(await page.textContent('#cdir-cc-more'));
  const r = await press('#cdir-cc .int-list', '#cdir-cc-more');
  holds('a search for a bank', r, 60);
  await page.waitForFunction((n) => +document.querySelector('#cdir-cc-more').textContent.replace(/\D/g, '') === n - 60, said, { timeout: 3000 }).catch(() => {});
  ok(left(await page.textContent('#cdir-cc-more')) === said - 60, 'and the button counts down', { said, now: await page.textContent('#cdir-cc-more') });
  /* Two quick presses are one: the second sixty is still on its way. */
  const n = await page.evaluate(async () => { const b = document.querySelector('#cdir-cc-more'); b.click(); b.click(); await new Promise(r => setTimeout(r, 1200)); const ids = [...document.querySelectorAll('#cdir-cc .int-list > *')].map(e => e.textContent.trim()); return { n: ids.length, twice: ids.length - new Set(ids).size }; });
  ok(n.n === 180 && n.twice === 0, 'pressed twice at once, it adds once', n);
}

section('What AMV remembers');
{
  await page.evaluate(async () => { S.memory = Array.from({ length: 45 }, (_, i) => ({ id: 'm' + i, text: 'Fact number ' + i, added: Date.now() - i * 1000, src: { from: 'you' } }));
    saveStr('amv_lang', 'es'); _translateUI(); for (let i = 0; i < 80 && T('Show more') === 'Show more'; i++) await new Promise(r => setTimeout(r, 100)); setTab('memory'); });
  await page.waitForSelector('#mem-list .show-more-btn', { timeout: 10000 });
  const label = await page.textContent('#mem-list .show-more-btn');
  ok(!/Show|more|remaining/.test(label) && /15/.test(label), 'the button is in the reader’s language, with how many are left', label);
  const at = await page.evaluate(() => { const b = document.querySelector('#mem-list .show-more-btn'); b.focus(); b.click(); const c = [...document.querySelectorAll('#mem-list .memc')]; return { n: c.length, at: c.findIndex(e => e.contains(document.activeElement)), more: !!document.querySelector('#mem-list .show-more-btn') }; });
  ok(at.n === 45 && at.at === 30 && !at.more, 'and the keyboard goes on to the first new one', at);
}

section('Nothing threw');
ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
report();
done();
