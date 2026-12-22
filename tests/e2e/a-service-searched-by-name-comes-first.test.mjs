/* A SERVICE SEARCHED BY ITS NAME COMES FIRST (Build 24 audit D46).

   Each of 517 exact directory names was searched; 20 ranked below another
   service. X came 29th behind Cox, Notion Calendar beat Notion and Canvas LMS
   beat Canva. Results are grouped by topic, and the topics and the rows
   inside them came in their own order whatever was typed. Now the exact name
   comes first, then names that start with it, then names with a word that
   does, then names holding it, then the line under a name - across topics.
   Every name in the directory is searched, in English and in Spanish.

   Since Dec 22 the search looks through everything that can be connected here:
   AMV's own, the mailboxes and the long list. Every one is searched by its own
   name and comes first, or beside others of the same name. Other names people
   use (Hotmail) find the service without regard to case or accents. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { offerOnPage } from '../lib/offer.mjs';
for (const lang of ['en', 'es']) {
  section('Every exact name, ' + lang);
  const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
  const { page, errors } = app;
  await offerOnPage(page, '*', true);
  const r = await page.evaluate(async (lang) => {
    if (lang !== 'en') { saveStr('amv_lang', lang); _translateUI(); for (let i = 0; i < 40 && T('Connect') === 'Connect'; i++) await new Promise(x => setTimeout(x, 100)); }
    setTab('integrations'); for (let i = 0; i < 60 && !document.querySelector('.cnl-row'); i++) await new Promise(x => setTimeout(x, 50));
    const translated = T('Connect'), fold = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), rows = _clRows(), bad = [];
    for (const row of rows) { const got = _clFind(row.name), at = got.findIndex(x => x.id === row.id); if (at < 0 || got.slice(0, at).some(x => ![x.name].concat(x.also || []).some(n => fold(n) === fold(row.name)))) bad.push(row.name + ' -> ' + (got[0] || {}).name); }
    const order = (q) => _clFind(q).map(x => x.name);
    return { translated, n: rows.length, bad, notion: order('Notion'), canva: order('Canva'), cal: order('cal.com'), hot: order('hotmail'), hotAcc: order('HÓTMAIL'), none: order('zzqqxx') };
  }, lang);
  if (lang !== 'en') ok(r.translated !== 'Connect', 'the Spanish pack is in use', r.translated);
  ok(r.n >= 600, 'everything that can be connected is searched (' + r.n + ')', r.n);
  ok(r.bad.length === 0, 'every name, searched exactly, comes first', r.bad.slice(0, 12));
  ok(r.notion[0] === 'Notion', 'Notion first for Notion', r.notion);
  ok(r.canva[0] === 'Canva', 'Canva first for Canva', r.canva); ok(r.cal[0] === 'Cal.com', 'a name that is an address, too', r.cal);
  ok(r.hot[0] === 'Outlook and Hotmail' && r.hotAcc[0] === 'Outlook and Hotmail', 'Hotmail finds Outlook, in any case and with accents', [r.hot, r.hotAcc]);
  ok(r.none.length === 0, 'a search that matches nothing finds nothing', r.none);
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}
if (report('a-service-searched-by-name-comes-first') > 0) process.exitCode = 1;
done();
