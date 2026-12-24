/* AN APP WITHOUT A CONNECTOR OPENS IN AMV'S BROWSER (Nov 15, the owner: "add
   more connections ... how is Crew going to do it if it is not connected?").

   AMV's own browser is how chat and Crew reach any service with a sign-in, so
   an app with a real website offers Use - the site opened there, the person
   signing in themselves - instead of only Notify me. What is held:
     · every address is the app's own, written out (no scheme, no query, no
       search), and every app it names is in the catalogue;
     · money, health, cloud and smart-home apps are never offered this way by
       chat or Crew, and neither is a country's bank - a signed-in session there
       could move money or things. Connections opens one only when the person
       presses Connect on it themselves (owner, Dec 23), and AMV asks before
       every step there;
     · pressing Use writes the sentence that names the address, in chat;
     · an app with no website still says Notify me. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { offerOnPage } from '../lib/offer.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 900 }, user: { name: 'U', email: 'u@x.com', ini: 'U' } });
const { page, errors } = app;

/* AMV's browser opens on the person's own computer (Build 24 audit A37); these
   cases are about what happens once one is connected. */
await page.evaluate(() => { BRIDGE.connected = true; BRIDGE.cloud = false; });

section('Each address is the app’s own, and each app is in the catalogue');
{
  /* The map lives in the Connections screen's own file, fetched when it opens. */
  await page.evaluate(() => { document.getElementById('ck')?.remove(); setTab('integrations'); });
  await page.waitForFunction(() => typeof window.AMV_APP_WEB === 'object', null, { timeout: 15000 });
  const r = await page.evaluate(() => {
    const byName = {};
    AMV_APP_CATS.forEach(c => c.apps.forEach(a => { const [n, how] = a.split('|'); byName[n] = { cat: c.id, how }; }));
    const entries = Object.entries(AMV_APP_WEB);
    return {
      n: entries.length,
      unknown: entries.filter(([n]) => !byName[n]).map(([n]) => n),
      connected: entries.filter(([n]) => byName[n] && byName[n].how).map(([n]) => n),
      shape: entries.filter(([, h]) => !/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/[A-Za-z0-9/_-]*)?$/.test(h)).map(([n, h]) => n + ' ' + h),
      risky: entries.filter(([n]) => ['money', 'health', 'cloud', 'security', 'monitor'].includes((byName[n] || {}).cat) || /Snowflake|BigQuery|Databricks|MongoDB|PostgreSQL|MySQL|Segment/.test(n)).map(([n]) => n),
    };
  });
  ok(r.n >= 150, 'a real share of the catalogue - ' + r.n + ' apps', r.n);
  ok(r.unknown.length === 0, 'every one is an app the catalogue lists', r.unknown);
  ok(r.connected.length === 0, 'and none of them already has a connector of its own', r.connected);
  ok(r.shape.length === 0, 'each a bare address - no scheme, no query, nothing searched for', r.shape.slice(0, 3));
  ok(r.risky.length === 0, 'and none is a money, health, cloud, database or security app - dashboards are, pipelines are not', r.risky);
}

section('Connections asks for nothing but Connect (Build 26 audit A002, A003, A024, A041)');
{
  /* A box signs in at the service or opens the service's own site on the
     person's computer (connections-more.json). Waiting lists, links out of the
     app, the old country cards and "Use" are not there, on the page and on every
     category's own, even with every register id offered. */
  await page.evaluate(() => { document.getElementById('ck')?.remove(); Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); _cwSetCountry('ES'); setTab('integrations'); });
  await offerOnPage(page, '*');
  await page.waitForFunction(() => { _paintIntegrations(); return _clWebRows().length > 1000; }, null, { timeout: 15000 });
  const r = await page.evaluate(async () => {
    const sum = { n: 0, other: [], web: 0, notify: 0, svc: 0, pages: 0 }, read = () => {
      const acts = [...document.querySelectorAll('#int-catalog .cnl-row')].map(c => c.querySelector('.cnl-go').textContent.trim()), q = (s) => document.querySelectorAll('#int-catalog ' + s).length;
      sum.n += acts.length; sum.other.push(...acts.filter(a => a !== 'Connect')); sum.web += q('[data-int-use^="web:"]') + q('a[href]'); sum.notify += q('[data-app-notify]'); sum.svc += q('.cc-svc'); };
    read(); for (const id of [...document.querySelectorAll('#int-catalog [data-dact="connMore"]')].map(b => b.dataset.darg)) { connMore(id); await new Promise(r => setTimeout(r, 20)); if (document.querySelector('.vi-conn').dataset.page === id) sum.pages++; read(); }
    return sum;
  });
  ok(r.pages > 14 && r.n > 1000 && r.other.length === 0, 'every box says exactly Connect - ' + r.n + ' boxes on ' + (r.pages + 1) + ' pages', [r.pages, r.other.slice(0, 5)]);
  ok(r.web === 0 && r.notify === 0 && r.svc === 0, 'and none offers a link out, a waiting list or the old country card', r);
}

section('AMV’s browser still writes the sentence, naming the address, in chat');
{
  /* Where it is used (chat asked to use a site), the same sentence. */
  const v = await page.evaluate(async () => {
    window._siteNeedsComputer = () => false;
    amvUseSite('WhatsApp', AMV_APP_WEB['WhatsApp']); await new Promise(r => setTimeout(r, 450));
    return { tab: S.tab, val: (document.getElementById('mta') || {}).value || '' };
  });
  ok(v.tab === 'chat' && /AMV’s browser/.test(v.val) && /web\.whatsapp\.com \(WhatsApp\)/.test(v.val) && /sign in myself/.test(v.val),
     'chat opens with AMV’s browser, the official address, and the person signing in', v.val);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
report();
done();
