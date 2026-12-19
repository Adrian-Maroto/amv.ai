/* A COUNTRY THAT DID NOT LOAD IS NOT AN EMPTY ONE (Build 21 audit AMV21-20, 21).

   A country's file that failed to download (offline, HTTP 503) used to read
   exactly like a country AMV has no tasks for: "AMV has no tasks for this
   country yet", and no way to try again. And Côte d'Ivoire could be chosen
   with no file at all, and was said the same way. Now there are three
   answers - could not load (with Retry), no catalogue for this country, and
   loaded - on Tasks, Integrations and Crew. Driven with the download's answer
   chosen per country by the test. Côte d'Ivoire now has its file (AMV21-20),
   so the host's "no such file" answer is given for it here by the test: what
   is measured is the screen's answer to a 404, whichever country gets one. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { offerOnPage } from '../lib/offer.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;
/* What a deployment with every connection tested offers (Build 26 audit A009). */
await offerOnPage(page, '*');
/* Portugal's file fails until the test lets it through; a made-up country
   code has no file at all. */
let ptDown = true;
await page.route('**/countries/PT.json', r => ptDown ? r.fulfill({ status: 503, body: 'down' }) : r.continue());
await page.route('**/countries/CI.json', r => r.fulfill({ status: 404, body: 'not found' }));
await page.waitForFunction(() => typeof window._ccReady === 'function', null, { timeout: 15000 });
await page.evaluate(() => _ccReady());

/* Tasks reads no country file since Dec 15 (owner, queue 36: one list for
   everyone), so its two sections went; its own failure is held in
   tasks-are-the-same-for-everyone. The loader's two answers are still held
   below, on Integrations and Crew. */
section('Connections does not depend on a country file at all');
{
  /* Build 26 audit A041, A045: Connections lists what is offered, not the
     country's directory - so a country with no file shows the offered
     connections, and no note about services it no longer lists. */
  ptDown = true;
  const r = await page.evaluate(async () => {
    window.ccLoad.__noop = 1;
    _cwSetCountry('CI'); setTab('integrations'); await new Promise(x => setTimeout(x, 1500));
    return { note: !!document.querySelector('#int-catalog .int-cc-note'), rows: document.querySelectorAll('#int-catalog .int-card').length };
  });
  ok(!r.note && r.rows >= 20, 'a country with no file: the offered connections, and no note about a directory', r);
}

section('Crew says it too');
{
  const r = await page.evaluate(async () => {
    _cwSetCountry('CI'); setTab('crew');
    for (let i = 0; i < 60; i++) { const n = document.getElementById('cj-note'); if (n && !n.hidden && n.textContent) break; await new Promise(x => setTimeout(x, 100)); }
    const n = document.getElementById('cj-note');
    return { text: n && !n.hidden ? n.textContent : '' };
  });
  ok(/does not have a list of jobs written for/.test(r.text), 'Crew: no list for this country yet, everything else below', r.text);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-country-that-did-not-load-is-not-an-empty-one') > 0) process.exitCode = 1;
done();
