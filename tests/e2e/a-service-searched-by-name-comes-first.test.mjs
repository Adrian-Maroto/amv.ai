/* A SERVICE SEARCHED BY ITS NAME COMES FIRST (Build 24 audit D46).

   Each of 517 exact directory names was searched; 20 ranked below another
   service. X came 29th behind Cox, Notion Calendar beat Notion and Canvas LMS
   beat Canva. Results are grouped by topic, and the topics and the rows
   inside them came in their own order whatever was typed. Now the exact name
   comes first, then names that start with it, then names with a word that
   does, then names holding it, then the line under a name - across topics.
   Every name in the directory is searched, in English and in Spanish. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

for (const lang of ['en', 'es']) {
  section('Every exact name, ' + lang);
  const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
  const { page, errors } = app;
  const r = await page.evaluate(async (lang) => {
    if (lang !== 'en') { saveStr('amv_lang', lang); _translateUI(); for (let i = 0; i < 40 && T('Notify me') === 'Notify me'; i++) await new Promise(x => setTimeout(x, 100)); }
    const translated = T('Notify me');
    const all = _appCats().flatMap(c => c.apps.map(a => a.name));
    const lower = all.map(n => n.toLowerCase());
    const names = [...new Set(all)].filter(n => lower.filter(x => x === n.toLowerCase()).length === 1);
    const host = document.createElement('div'); const bad = [];
    for (const n of names) {
      host.innerHTML = _integrationsCatalogHTML({ query: n });
      const first = host.querySelector('.int-name');
      const got = first ? first.textContent.trim() : '';
      if (got.toLowerCase() !== n.toLowerCase()) bad.push(n + ' -> ' + got);
    }
    const order = (q) => { host.innerHTML = _integrationsCatalogHTML({ query: q }); return [...host.querySelectorAll('.int-name')].slice(0, 3).map(e => e.textContent.trim()); };
    return { translated, n: names.length, bad, x: order('X'), notion: order('Notion'), canva: order('Canva') };
  }, lang);
  if (lang !== 'en') ok(r.translated !== 'Notify me', 'the Spanish pack is in use, so the lines under names are Spanish', r.translated);
  ok(r.n >= 400, 'the directory has its names (' + r.n + ')', r.n);
  ok(r.bad.length === 0, 'every unique name, searched exactly, comes first', r.bad.slice(0, 12));
  ok(r.x[0] === 'X', 'X before Cox', r.x);
  ok(r.notion[0] === 'Notion', 'Notion before Notion Calendar', r.notion);
  ok(r.canva[0] === 'Canva', 'Canva before Canvas LMS', r.canva);
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}
if (report('a-service-searched-by-name-comes-first') > 0) process.exitCode = 1;
done();
