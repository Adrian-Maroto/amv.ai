/* EVERY INTEGRATION IS ORDERED BY WHAT PEOPLE USE (Nov 16, the owner: "all
   backed up by research - every section, every country, every integration").

   What Connections lists stands in the order the world loads it (Chrome UX
   Report: data/app-reach.json for AMV's own, scripts/app-reach.mjs;
   data/connectors.json for the rest; made into one order by
   scripts/connections.mjs). Held:

     · the data is in step with the catalogue - every app on the screen is in
       it, and nothing in it is an app the screen no longer has;
     · every app's website is recorded (or recorded as having none), so the
       measure is of the app's own site and nothing is left to a guess;
     · it measures what it says: facts anybody can check - Naver is Korea's
       mail, Mercado Libre and iFood are Brazil's, Swiggy is India's;
     · the screen follows it, the same for everybody (owner, Dec 22: "the
       most popular ones worldwide first"), and a country's own come after;
     · while the order is on its way the screen is there at once, and what
       is AMV's own does not wait for the long list. */
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { offerOnPage } from '../lib/offer.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const cat = readFileSync(join(ROOT, 'src/app/13c-app-catalog.js'), 'utf8');
const CATS = (0, eval)(cat.match(/const AMV_APP_CATS = (\[[\s\S]*?\n\]);/)[1].replace(/\/\*[\s\S]*?\*\//g, ''));
const view = readFileSync(join(ROOT, 'src/integrations/integrations-view.js'), 'utf8');
const WEB = (0, eval)('(' + view.match(/const AMV_APP_WEB = (\{[\s\S]*?\n\});/)[1] + ')');
const { APP_SITES } = await import(join(ROOT, 'scripts/app-sites.mjs'));
const D = JSON.parse(readFileSync(join(ROOT, 'data/app-reach.json'), 'utf8'));
const names = [...new Set(CATS.flatMap(c => c.apps.map(a => String(a).split('|')[0])))];

section('The data is in step with the screen, and every app’s site is recorded');
{
  const missing = names.filter(n => !D.apps.includes(n)), extra = D.apps.filter(n => !names.includes(n));
  ok(missing.length === 0 && extra.length === 0, 'every app on Connections is measured, and nothing else - else run node scripts/app-reach.mjs', { missing, extra });
  const unrecorded = names.filter(n => !Object.prototype.hasOwnProperty.call(APP_SITES, n) && !WEB[n]);
  ok(unrecorded.length === 0, 'every app has its website recorded, or null for none', unrecorded);
  const cs = Object.keys(D.c);
  ok(cs.length >= 100, cs.length + ' countries', cs.length);
  const bad = [D.g, ...Object.values(D.c)].filter(s => typeof s !== 'string' || s.length !== D.apps.length || /[^0-7]/.test(s));
  ok(bad.length === 0 && /^\d{6}$/.test(D.month), 'one bucket per app per country, from the ' + D.month + ' report', bad.length);
  const measured = [...D.g].filter(x => x !== '0').length;
  ok(measured >= names.length * 0.85, measured + ' of ' + names.length + ' apps measured worldwide', measured);
}

section('It measures what it says - facts anybody can check');
{
  const b = (app, cc) => +((cc ? D.c[cc] : D.g)[D.apps.indexOf(app)] || 0);
  ok(b('Naver Mail (네이버 메일)', 'KR') === 1, 'Naver Mail is in Korea’s top thousand', b('Naver Mail (네이버 메일)', 'KR'));
  ok(b('Mercado Libre', 'BR') === 1 && b('iFood', 'BR') === 1, 'Mercado Libre and iFood in Brazil’s', [b('Mercado Libre', 'BR'), b('iFood', 'BR')]);
  ok(b('Swiggy', 'IN') && b('Swiggy', 'IN') <= 2, 'Swiggy near the top in India', b('Swiggy', 'IN'));
  ok(!b('Swiggy', 'US') || b('Swiggy', 'US') > b('Swiggy', 'IN'), 'and further down in the United States', b('Swiggy', 'US'));
  ok(b('Amazon', 'DE') === 1 && b('Indeed', 'GB') === 1, 'a brand with a site per country counts there (amazon.de, uk.indeed.com)', [b('Amazon', 'DE'), b('Indeed', 'GB')]);
}

section('The screen follows it: the most used in the world first, in every category');
{
  const app = await bootApp({ tab: 'chat', user: { name: 'U', email: 'u@x.com', ini: 'U' } });
  const { page, errors } = app;
  await offerOnPage(page, '*', true);
  const r = await page.evaluate(async () => {
    setTab('integrations'); for (let i = 0; i < 100 && !document.querySelector('#int-catalog .cnl-row'); i++) await new Promise(r => setTimeout(r, 50));
    const drawn = {}; document.querySelectorAll('#int-catalog .cnl-sec').forEach(s => { drawn[s.dataset.topic] = [...s.querySelectorAll('.cnl-row')].map(c => c.dataset.conn); });
    const by = new Map(_clRows().map(x => [x.id, x])), wrong = [], first = {};
    for (const [t, ids] of Object.entries(drawn)) { const p = ids.map(i => by.get(i)).filter(x => !x.g && !x.web && x.id !== 'bank').map(x => x.p); if (p.some((x, i) => i && x < p[i - 1])) wrong.push(t); first[t] = by.get(ids[0]).name; }
    return { wrong, first, n: Object.keys(drawn).length, own: _clRows().filter(x => !x.g && !x.listed && !x.web).sort((a, b) => a.p - b.p).map(x => [x.name].concat(x.also)) };
  });
  ok(r.n > 20 && !r.wrong.length, 'each of ' + r.n + ' categories is drawn in the order of the list', r.wrong);
  ok(r.first.email === 'Gmail' && r.first.files === 'Google Drive' && r.first.dev === 'GitHub', 'and opens on what anybody would expect first', r.first);
  /* The list against the measure itself: AMV's own, by their band worldwide. */
  /* One sign-in may be several apps of the report (Jira and Confluence): the most used of them counts. */
  const band = (names) => Math.min(...names.map(n => +D.g[D.apps.indexOf(n)] || 9)), own = r.own.filter(n => band(n) < 9), up = own.filter((n, i) => i && band(n) < band(own[i - 1])).map(n => n[0]);
  ok(own.length > 40 && !up.length, 'the list keeps the measure’s own order: nothing of a lower band before one of a higher (' + own.length + ' of AMV’s own)', up);
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}

section('While the list is on its way, the button still answers at once');
{
  /* In a slower engine (WebKit, nightly) the data arrived after the press, and the screen somebody had
     left stayed up while it waited - a dead button to anybody looking. Held back here on purpose, 4s -
     longer than boot, and than the 1.2s the screen waits for it. No service worker: it answers the file
     itself, past the route. */
  const app = await bootApp({ tab: 'chat', blockServiceWorkers: true, user: { name: 'O', email: 'o@x.com', ini: 'O' },
    beforeLoad: async (page) => { await page.route('**/connections.json', async (r) => { await new Promise(x => setTimeout(x, 6000)); await r.continue(); }); } });
  const { page, errors } = app;
  await offerOnPage(page, '*', true);
  const now = await page.evaluate(() => {
    const vc = document.getElementById('vc'); vc.innerHTML = '<span id="__left"></span>';
    setTab('integrations');
    return { left: !!document.getElementById('__left'), h: (vc.querySelector('h2') || {}).textContent || '', wait: !!vc.querySelector('.int-wait'), busy: !!vc.querySelector('[aria-busy="true"]') };
  });
  ok(!now.left && /Connections/.test(now.h), 'the press changes the screen at once, to Connections', now);
  ok(now.wait && now.busy, 'with the list shown as on its way, not as empty', now);
  await page.waitForSelector('#int-catalog .cnl-row', { timeout: 5000 });
  const soon = await page.evaluate(() => ({ wait: !!document.querySelector('#vc .int-wait'), own: _clRows().length, listed: _clRows().filter(r => r.listed).length, gmail: !!document.querySelector('#int-catalog [data-conn="gmail"]') }));
  ok(!soon.wait && soon.gmail && soon.listed === 0, 'AMV’s own connections are there without waiting for the long list', soon);
  await page.waitForFunction(() => _clRows().some(r => r.listed) && document.querySelector('#int-catalog [data-conn^="x-"]'), null, { timeout: 15000 });
  const later = await page.evaluate(() => ({ listed: _clRows().filter(r => r.listed).length, first: document.querySelector('#int-catalog [data-topic="email"] .cnl-name').textContent }));
  ok(later.listed > 500 && later.first === 'Gmail', 'and the long list joins them when it arrives', later);
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}

report();
done();
