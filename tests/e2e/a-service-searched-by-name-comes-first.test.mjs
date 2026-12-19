/* A SERVICE SEARCHED BY ITS NAME COMES FIRST (Build 24 audit D46).

   Each of 517 exact directory names was searched; 20 ranked below another
   service. X came 29th behind Cox, Notion Calendar beat Notion and Canvas LMS
   beat Canva. Results are grouped by topic, and the topics and the rows
   inside them came in their own order whatever was typed. Now the exact name
   comes first, then names that start with it, then names with a word that
   does, then names holding it, then the line under a name - across topics.
   Every name in the directory is searched, in English and in Spanish.

   Build 26 audit A013, A014: Connections lists only what the deployment
   offers, so the sweep is replayed with every register id offered - each
   offered name searched exactly ranks first - and every name that is not
   offered stays absent. Other names people use (Hotmail) find the service
   once, without regard to case or accents. */

import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { offerOnPage } from '../lib/offer.mjs';
for (const lang of ['en', 'es']) {
  section('Every exact name, ' + lang);
  const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
  const { page, errors } = app;
  const list = await offerOnPage(page, '*');
  const r = await page.evaluate(async (lang) => {
    if (lang !== 'en') { saveStr('amv_lang', lang); _translateUI(); for (let i = 0; i < 40 && T('Connect') === 'Connect'; i++) await new Promise(x => setTimeout(x, 100)); }
    const translated = T('Connect');
    const rows = _appCats().flatMap(c => c.apps);
    const lower = rows.map(a => a.name.toLowerCase());
    const uniq = rows.filter(a => lower.filter(x => x === a.name.toLowerCase()).length === 1);
    const isOffered = (a) => !!_connOfferFor(a, '');
    const host = document.createElement('div'); const bad = [], leaked = [];
    for (const a of uniq) {
      host.innerHTML = _integrationsCatalogHTML({ query: a.name });
      const names = [...host.querySelectorAll('.int-name')].map(e => e.textContent.trim().toLowerCase());
      if (isOffered(a)) { const prod = String(_connOfferFor(a, '').product || '').toLowerCase(); if (!names[0] || (names[0] !== a.name.toLowerCase() && names[0] !== prod)) bad.push(a.name + ' -> ' + (names[0] || '')); }
      else if (names.indexOf(a.name.toLowerCase()) >= 0) leaked.push(a.name);
    }
    const order = (q) => { host.innerHTML = _integrationsCatalogHTML({ query: q }); return [...host.querySelectorAll('.int-name')].map(e => e.textContent.trim()); };
    return { translated, n: uniq.length, offered: uniq.filter(isOffered).length, bad, leaked, notion: order('Notion'), canva: order('Canva'), hot: order('hotmail'), hotAcc: order('HÓTMAIL'), none: order('zzqqxx') };
  }, lang);
  if (lang !== 'en') ok(r.translated !== 'Connect', 'the Spanish pack is in use', r.translated);
  ok(r.n >= 400 && r.offered >= list.length && list.length >= 60, 'the directory has its names, and every register id is offered - rows of one product share its record (' + r.offered + ' of ' + r.n + ')', [r.n, r.offered, list.length]);
  ok(r.bad.length === 0, 'every offered name, searched exactly, comes first', r.bad.slice(0, 12));
  ok(r.leaked.length === 0, 'and every name that is not offered stays absent', r.leaked.slice(0, 12));
  ok(r.notion[0] === 'Notion', 'Notion first for Notion', r.notion);
  ok(r.canva[0] === 'Canva' && r.canva.indexOf('Canvas LMS') < 0, 'Canva first, and Canvas LMS - not a connection - absent', r.canva);
  ok(r.hot.join('|') === 'Outlook and Hotmail' && r.hotAcc.join('|') === 'Outlook and Hotmail', 'Hotmail finds Outlook once, in any case and with accents', [r.hot, r.hotAcc]);
  ok(r.none.length === 0, 'a search that matches nothing draws nothing', r.none);
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}
if (report('a-service-searched-by-name-comes-first') > 0) process.exitCode = 1;
done();
