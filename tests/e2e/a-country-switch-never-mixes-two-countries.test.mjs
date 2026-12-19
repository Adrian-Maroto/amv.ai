/* A COUNTRY SWITCH NEVER MIXES TWO COUNTRIES (Nov 28, Build 19 audit NEW-06,
   NEW-07, B19-R-02, B19-P-06).

   Three ways the previous country leaked into the next:
   - Tasks: an answer for the country somebody had just left stored its
     prompts before checking it was still wanted - and since Nov 28 task ids
     were the same in every country, so a Bangladesh task could open with
     "...in the United States";
   - Integrations: a slow file for the old country could still be drawn;
   - a service's button named it by Wikidata id alone, and the first country
     to draw it kept it, so the same organisation opened the old country's
     site.
   Each is driven here with the old country's answer arriving LAST. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { offerOnPage } from '../lib/offer.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;
/* What a deployment with every connection tested offers (Build 26 audit A009). */
await offerOnPage(page, '*');

/* AMV's browser opens on the person's own computer (Build 24 audit A37); these
   cases are about what happens once one is connected. */
await page.evaluate(() => { BRIDGE.connected = true; BRIDGE.cloud = false; });
await page.waitForFunction(() => typeof window._ccReady === 'function', null, { timeout: 15000 });
await page.evaluate(() => _ccReady());

/* Tasks no longer loads a country's file (owner, Dec 15, queue 36): one
   list for everyone, so there is no late answer to mix in. */
section('Connections: switching country adds no country services, and mixes nothing');
{
  /* Build 26 audit A041: Connections lists offered connections only, so the
     country's services are not drawn there at all - a slow file for the
     country somebody just left has nothing to draw into. */
  const r = await page.evaluate(async () => {
    _cwSetCountry('US'); setTab('integrations'); await new Promise(x => setTimeout(x, 2500));
    const us = [...document.querySelectorAll('#int-catalog .int-name')].map(n => n.textContent).sort().join('|');
    _cwSetCountry('GB'); renderIntegrationsView(); await new Promise(x => setTimeout(x, 2500));
    const gb = [...document.querySelectorAll('#int-catalog .int-name')].map(n => n.textContent).sort().join('|');
    return { svc: document.querySelectorAll('#int-catalog .cc-svc, #int-catalog [data-dact="ccUseService"]').length, same: us === gb, n: gb.split('|').length };
  });
  ok(r.svc === 0 && r.same && r.n >= 20, 'after the United States then the United Kingdom, the same ' + r.n + ' offered connections (each in that country’s order) and no country service', r);
}

section('The same organisation in two countries opens each country\'s site');
{
  const r = await page.evaluate(async () => {
    const us = await ccLoad('US'), gb = await ccLoad('GB');
    const find = (d, q) => Object.entries(d.kinds).flatMap(([kind, l]) => l.map(e => ({ kind, e }))).find(x => x.e.q === q);
    const a = find(us, 'Q11149'), b = find(gb, 'Q11149');
    if (!a || !b) return { missing: true };
    const ka = _ccRegisterService(a), kb = _ccRegisterService(b);
    ccUseService(kb); await new Promise(x => setTimeout(x, 400));
    return { us: a.e.s, gb: b.e.s, val: (document.getElementById('mta') || {}).value || '', ka, kb };
  });
  ok(!r.missing, 'The Independent is listed in both countries', r);
  ok(r.us !== r.gb && r.val.indexOf(r.gb) >= 0 && r.val.indexOf(r.us + ' ') < 0, 'Ask AMV on the British row asks for the British site', r);
  ok(/serves my country/.test(r.val) && /Do not buy, submit or send anything without asking me/.test(r.val), 'and the request says it checks the country and acts on nothing unasked', r.val.slice(0, 200));
}

section('Build 24 audit D44: Ask AMV from a country row never writes over what was typed');
{
  const r = await page.evaluate(async () => {
    const gb = await ccLoad('GB');
    const b = Object.entries(gb.kinds).flatMap(([kind, l]) => l.map(e => ({ kind, e }))).find(x => x.e.q === 'Q11149');
    if (!b) return { missing: true };
    const kb = _ccRegisterService(b);
    newChat(); await new Promise(x => setTimeout(x, 50)); document.getElementById('mta').value = '';
    ccUseService(kb); await new Promise(x => setTimeout(x, 20));
    document.getElementById('mta').value = 'Mine'; await new Promise(x => setTimeout(x, 400));
    return { val: document.getElementById('mta').value };
  });
  ok(!r.missing && r.val === 'Mine', 'typed 20 ms after the press, the text stays', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
report();
done();
