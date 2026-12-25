/* TASKS ARE THE SAME FOR EVERYONE (owner, Dec 15, queue 36: "for tasks there
   shouldn't be anything country related ... no country option. It should
   show the same thing for everyone - general tasks, and when you press See
   all, 200 per section, and as you scroll down you see different countries:
   'Compare savings rates in Germany' ...").

   Replaces tasks-know-where-you-are and tasks-are-universal-first, whose
   per-country list and country chip the owner removed. Held here: no country
   choice; the same list wherever the person is; each section opens on the
   general tasks; See all holds 200 and more, the general ones first and then
   the same tasks in country after country, in the catalogue's order
   (docs/COUNTRY-DATA.md); a general task asks about "the country I live in",
   a country's names it; search, Ask in chat, another language, and a failure
   that says so. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 900 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); });
const open = async (cc) => {
  await page.evaluate((c) => { if (c) _cwSetCountry(c); _tkQ = ''; _tkC = 'all'; _tkN = 60; setTab('chat'); setTab('tasks'); }, cc);
  await page.waitForFunction(() => document.querySelectorAll('#tk2-body .tk-row').length > 5, null, { timeout: 30000 });
  await page.waitForTimeout(200);
};
const firstRows = () => page.evaluate(() => [...document.querySelectorAll('#tk2-body .tk2-cat')].map(s => ({ cat: s.querySelector('h2').textContent, n: s.querySelector('.tk2-cat-h span').textContent,
  rows: [...s.querySelectorAll('.tk-row')].map(b => ({ id: b.dataset.darg, t: b.textContent.trim() })) })));

section('No country to choose, and the same list wherever you are');
await open('ES');
const es = await firstRows();
ok(await page.evaluate(() => !document.querySelector('.tk2 .cj-country, [data-dact="tkCountry"]')), 'there is no country chip or "Not in ...?" on Tasks');
await open('JP');
const jp = await firstRows();
ok(JSON.stringify(es) === JSON.stringify(jp), 'set to Spain or to Japan, the page is the same', [es[0] && es[0].rows.slice(0, 2), jp[0] && jp[0].rows.slice(0, 2)]);
ok(es.every(s => s.rows.every(r => /^cw-/.test(r.id))), 'each section opens on the general tasks - none names a country', es.map(s => s.rows.map(r => r.id).join(' ')).slice(0, 2));
const money = es.find(s => s.cat === 'Money');
ok(money && money.rows.some(r => /Compare savings rates/.test(r.t)), 'Money opens on "Compare savings rates"', money && money.rows.map(r => r.t));
ok(money && parseInt(money.n.replace(/\D/g, ''), 10) >= 200, 'and holds 200 and more examples', money && money.n);
if (process.env.AMV_SHOTS) await page.screenshot({ path: process.env.AMV_SHOTS + '/tasks-world.png' });

section('See all: the general tasks first, then country after country');
await page.click('#tk2-body .tk2-all[data-tkcat="Money"]');
await page.waitForTimeout(300);
/* Found again at the press: the list redraws, and a button held from before it is no longer on the page. */
for (let i = 0; i < 3; i++) { const m = page.locator('#tk-more'); if (await m.count()) { await m.click(); await page.waitForTimeout(200); } }
const all = await page.evaluate(() => [...document.querySelectorAll('#tk2-body .tk-row')].map(b => ({ id: b.dataset.darg, t: b.textContent.trim() })));
const firstLocal = all.findIndex(r => /^cl-/.test(r.id));
ok(all.length >= 200, 'more than 200 rows on the page after Show more', all.length);
ok(firstLocal > 0 && all.slice(0, firstLocal).every(r => /^cw-/.test(r.id)) && all.slice(firstLocal).every(r => /^cl-/.test(r.id)), 'every general task, then the country ones - never mixed', firstLocal);
const order = [...new Set(all.slice(firstLocal).map(r => r.id.split('-')[1]))];
ok(order.slice(0, 4).join() === 'GB,DE,CA,US', 'countries in the order of how much AMV holds for them (docs/COUNTRY-DATA.md)', order.slice(0, 6));
const de = all.find(r => r.id.startsWith('cl-DE-') && /savings rates/i.test(r.t));
ok(de && /Compare savings rates in Germany/.test(de.t), '"Compare savings rates in Germany", in Germany\'s run', de);
if (process.env.AMV_SHOTS) await page.screenshot({ path: process.env.AMV_SHOTS + '/tasks-world-all.png' });

section('A general task asks about where you live; a country\'s names it');
const g = await page.evaluate(async () => { launchTask('cw-0'); await new Promise(x => setTimeout(x, 400)); return document.getElementById('mta').value; });
ok(/the country I live in/.test(g), 'the general one asks about "the country I live in"', g.slice(0, 90));
await page.evaluate(() => setTab('tasks')); await page.waitForTimeout(300);
const c = await page.evaluate(async (id) => { launchTask(id); await new Promise(x => setTimeout(x, 400)); return document.getElementById('mta').value; }, de.id);
ok(/Germany/.test(c), 'the German one asks about Germany', c.slice(0, 90));

section('Search, and nothing found goes to chat');
await open();
await page.fill('#tk-find', 'savings rates japan');
await page.waitForTimeout(400);
const s = await page.evaluate(() => [...document.querySelectorAll('#tk2-body .tk-row')].map(b => b.textContent.trim()));
ok(s.length >= 1 && s.every(t => /savings/i.test(t) && /Japan/.test(t)), 'search finds the country ones too', s.slice(0, 3));
await page.fill('#tk-find', 'renew my fishing licence on the moon');
await page.waitForTimeout(400);
await page.click('#tk-none-go'); await page.waitForTimeout(400);
const v = await page.evaluate(() => ({ tab: S.tab, val: document.getElementById('mta').value }));
ok(v.tab === 'chat' && v.val === 'renew my fishing licence on the moon', 'nothing found: chat, with the words carried across', v);

section('In Spanish');
await page.evaluate(async () => { saveStr('amv_lang', 'es'); await _i18nLoadPack('es'); });
await open();
const sp = await page.evaluate(() => _tkList.find(t => t.id.startsWith('cl-DE-') && /ahorro/i.test(t.title)));
ok(sp && /en Alemania$/.test(sp.title), 'a country task reads "... en Alemania"', sp && sp.title);
await page.evaluate(async () => { saveStr('amv_lang', 'en'); await _i18nLoadPack('en'); });

section('If the tasks cannot be built, it says so, with Try again');
const f = await page.evaluate(async () => {
  const real = window.ccWorldTasks; window.ccWorldTasks = undefined; const rr = window._ccReady; window._ccReady = async () => false;
  _tkCc = ''; setTab('chat'); setTab('tasks'); await new Promise(x => setTimeout(x, 500));
  const sub = document.getElementById('tk2-sub');
  const out = { text: sub && !sub.hidden ? sub.textContent : '', retry: !!document.getElementById('tk2-retry') };
  window.ccWorldTasks = real; window._ccReady = rr; return out;
});
ok(/could not load/.test(f.text) && f.retry, 'it says the tasks could not load, and offers Try again', f);

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('tasks-are-the-same-for-everyone') > 0) process.exitCode = 1;
done();
