/* AN APP WITHOUT A CONNECTOR OPENS IN AMV'S BROWSER (Nov 15, the owner: "add
   more connections ... how is Crew going to do it if it is not connected?").

   AMV's own browser is how chat and Crew reach any service with a sign-in, so
   an app with a real website offers Use - the site opened there, the person
   signing in themselves - instead of only Notify me. What is held:
     · every address is the app's own, written out (no scheme, no query, no
       search), and every app it names is in the catalogue;
     · money, health, cloud and smart-home apps are never offered this way,
       and neither is a country's bank - a signed-in session there could move
       money or things;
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
  /* The map lives in the Integrations screen's own file, fetched when it opens. */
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

section('Connections offers none of them (Build 26 audit A002, A003, A024, A041)');
{
  /* Connections lists only what signs in at the provider. Website use, waiting
     lists, the country's services and the generic bank card are not there,
     even with every register id offered. */
  await page.evaluate(() => { document.getElementById('ck')?.remove(); _cwSetCountry('ES'); setTab('integrations'); });
  await offerOnPage(page, '*');
  await page.evaluate(() => _paintIntegrations());
  await page.waitForTimeout(600);
  const r = await page.evaluate(async () => {
    for (const b of [...document.querySelectorAll('#int-catalog [data-app-more][aria-expanded="false"]')]) { b.click(); await new Promise(r => setTimeout(r, 20)); }
    const acts = [...document.querySelectorAll('#int-catalog .int-card .int-act')].map(a => a.textContent.trim());
    return { n: acts.length, other: acts.filter(a => a !== 'Connect'), web: document.querySelectorAll('#int-catalog [data-int-use^="web:"], #int-catalog a[href^="http"]').length,
             notify: document.querySelectorAll('#int-catalog [data-app-notify]').length, svc: document.querySelectorAll('#int-catalog .cc-svc').length };
  });
  ok(r.n >= 60 && r.other.length === 0, 'every card on Connections says exactly Connect - ' + r.n + ' cards', r.other.slice(0, 5));
  ok(r.web === 0 && r.notify === 0 && r.svc === 0, 'and none offers a website, a waiting list or a country service', r);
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
