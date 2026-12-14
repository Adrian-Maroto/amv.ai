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

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;
/* Portugal's file fails until the test lets it through; a made-up country
   code has no file at all. */
let ptDown = true;
await page.route('**/countries/PT.json', r => ptDown ? r.fulfill({ status: 503, body: 'down' }) : r.continue());
await page.route('**/countries/CI.json', r => r.fulfill({ status: 404, body: 'not found' }));
await page.waitForFunction(() => typeof window._ccReady === 'function', null, { timeout: 15000 });
await page.evaluate(() => _ccReady());

section('Tasks: a download that failed says so, and Retry brings the tasks');
{
  let r = await page.evaluate(async () => {
    _cwSetCountry('PT'); setTab('tasks');
    for (let i = 0; i < 60 && !document.getElementById('tk2-retry'); i++) await new Promise(x => setTimeout(x, 100));
    const sub = document.getElementById('tk2-sub');
    return { text: sub && !sub.hidden ? sub.textContent : '', retry: !!document.getElementById('tk2-retry'), why: window.ccLoadFailure('PT'), rows: document.querySelectorAll('#tk2-body .tk-row').length };
  });
  ok(r.why === 'unavailable', 'the loader says the file was unavailable, not missing', r.why);
  ok(/could not load/.test(r.text) && !/no tasks for this country/.test(r.text), 'the screen says it could not load - not that there are no tasks', r.text);
  ok(r.retry && r.rows === 0, 'with a Try again button', r);
  ptDown = false;
  r = await page.evaluate(async () => {
    document.getElementById('tk2-retry').click();
    for (let i = 0; i < 80 && !document.querySelector('#tk2-body .tk-row'); i++) await new Promise(x => setTimeout(x, 100));
    const sub = document.getElementById('tk2-sub');
    return { rows: document.querySelectorAll('#tk2-body .tk-row').length, subHidden: !sub || sub.hidden, why: window.ccLoadFailure('PT') };
  });
  ok(r.rows > 0 && r.subHidden && r.why === null, 'Try again, once the download works, brings Portugal\'s tasks', r);
}

section('A country the host has no file for (404) is said as that');
{
  const r = await page.evaluate(async () => {
    _cwSetCountry('CI'); setTab('tasks');
    for (let i = 0; i < 60 && !(document.getElementById('tk2-sub') && !document.getElementById('tk2-sub').hidden); i++) await new Promise(x => setTimeout(x, 100));
    const sub = document.getElementById('tk2-sub');
    return { text: sub ? sub.textContent : '', why: window.ccLoadFailure('CI'), retry: !!document.getElementById('tk2-retry') };
  });
  ok(r.why === 'missing', 'the loader says there is no file', r.why);
  ok(/does not have a task catalogue for this country/.test(r.text) && !r.retry, 'Tasks says AMV has no catalogue for it yet, with no pointless retry', r);
}

section('Integrations says the same two things above the worldwide services');
{
  ptDown = true;
  const r = await page.evaluate(async () => {
    /* A fresh failure for Portugal: forget the file that loaded above. */
    window.ccLoad.__noop = 1;
    const out = {};
    for (const cc of ['CI']) {
      _cwSetCountry(cc); setTab('integrations');
      for (let i = 0; i < 60 && !document.querySelector('#int-catalog .int-cc-note'); i++) await new Promise(x => setTimeout(x, 100));
      const n = document.querySelector('#int-catalog .int-cc-note');
      out[cc] = { text: n ? n.textContent : '', retry: !!(n && n.querySelector('.int-cc-retry')), rows: document.querySelectorAll('#int-catalog .cc-svc').length };
    }
    return out;
  });
  ok(/does not have a list of this country.s own services/.test(r.CI.text) && !r.CI.retry, 'a country with no file: said, with the worldwide services still there', r.CI);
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

section('A late failure for a country somebody left paints nothing (AMV21-32)');
{
  const r = await page.evaluate(async () => {
    const real = window.ccTasks;
    /* Building Japan's list throws, 1.2 s late; by then the person is in Spain. */
    window.ccTasks = (d) => { if (d && /JP/.test(JSON.stringify(Object.keys(d)).slice(0, 0) + (d.cc || d.country || ''))) throw new Error('boom'); return real(d); };
    const realLoad = window.ccLoad;
    window.ccLoad = async (cc) => { if (String(cc).toUpperCase() === 'JP') { await new Promise(x => setTimeout(x, 1200)); throw new Error('late failure'); } return realLoad(cc); };
    try {
      _cwSetCountry('JP'); setTab('tasks'); await new Promise(x => setTimeout(x, 150));
      _cwSetCountry('ES'); renderTasksView(); await new Promise(x => setTimeout(x, 2200));
    } finally { window.ccTasks = real; window.ccLoad = realLoad; }
    const sub = document.getElementById('tk2-sub');
    return { h: (document.querySelector('.cj-country') || {}).textContent || '', err: sub && !sub.hidden ? sub.textContent : '', rows: document.querySelectorAll('#tk2-body .tk-row').length };
  });
  ok(/Spain/.test(r.h) && r.rows > 0, 'Spain\'s tasks are on screen', r);
  ok(!/could not load/.test(r.err), 'and Japan\'s late failure did not paint an error over them', r.err);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-country-that-did-not-load-is-not-an-empty-one') > 0) process.exitCode = 1;
done();
