/* WHERE A JOB RUNS, WHO MAY HAVE TO SAY YES, AND WHERE A LIST COMES FROM (Build 26 audit).

   A165: setting something up says whether it needs AMV's servers or the person's own computer - in
   the window of every job, in somebody's own words too, and in Crew's conversation before Run.
   A050: a work or school account can be held by its administrator. Google's and Microsoft's pages
   leave it at "no"; AMV says who can change that, and only for those two.
   A047: the owner's console shows, for each country, what its lists rank by: the source, the month
   of the visits, the day they were made, the market and the category - from the file itself. */
import { readFileSync } from 'fs';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', blockServiceWorkers: true, user: { name: 'Op', email: 'op@example.com', ini: 'O' } });
const { page, errors } = app;
await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); });

section('Who may have to allow it');
const back = (provider, error) => page.evaluate(async ([provider, error]) => {
  const said = []; const was = window.toast; window.toast = (m) => { said.push(m); };
  if(provider) sessionStorage.setItem('amv_conn_place', JSON.stringify({ at: Date.now(), provider })); else sessionStorage.removeItem('amv_conn_place');
  history.replaceState(null, '', location.pathname + '?error=' + error + '&state=c_whatever'); checkOAuthCallback();
  await new Promise(r => setTimeout(r, 60)); window.toast = was; return said.join(' | ');
}, [provider, error]);
{
  const g = await back('google', 'access_denied'), m = await back('microsoft', 'consent_required'), s = await back('spotify', 'access_denied'), none = await back('', 'access_denied');
  ok(/was cancelled/.test(g) && /With a work or school account, its administrator may have to allow AMV first\./.test(g), 'Google said no: cancelled, or the administrator', g);
  ok(/Nothing was changed/.test(m) && /administrator/.test(m), 'Microsoft wants an administrator: it says who', m);
  ok(/was cancelled/.test(s) && !/administrator/.test(s), 'a service without such accounts says nothing about them', s);
  ok(/was cancelled/.test(none) && !/administrator/.test(none), 'and neither does one nobody can name', none);
}

section('Where a job runs');
{
  const r = await page.evaluate(async () => {
    _setPlan('pro'); await _loadCrewView();
    S.user = { name: 'Op', email: 'op@example.com', ini: 'O' }; setTab('crew'); await new Promise(r => setTimeout(r, 500));
    const how = (ref) => { crewJob(ref); const h = document.querySelector('.cwp-how'); const t = h ? h.textContent : ''; closeOvr(); return t; };
    const out = { buy: how('cat|target_buy') };
    const all = _cwAllJobs ? _cwAllJobs() : CW_JOBS; const plain = all.find(j => !j.spend && /Web research/.test(j.needs || '') && !/,/.test(j.needs || ''));
    out.web = plain ? how('cat|' + plain.id) : 'none';
    _AUTOS.push({ id: 'own1', detail: 'Read the city\u2019s parking page and say what changed', repeat: 'daily', active: true, next: Date.now() + 36e5 }); out.own = how('srv|own1'); _AUTOS.pop();
    const k = { n: 1, st: 'live', body: { detail: 'Read the parking page', repeat: 'daily', approval: 'require', notify: 'app' }, got: { needs: [] } };
    try{ const d = document.createElement('div'); d.innerHTML = _cvJobHTML(k); out.talk = d.textContent.replace(/\s+/g, ' '); }catch(e){ out.talk = String(e); }
    return out;
  }).catch(e => ({ e: String(e).slice(0, 400) }));
  ok(/on your computer/.test(r.buy || '') && /Runs while AMV is open/.test(r.buy || ''), 'one that works on websites says: your computer, with AMV open', r);
  ok(/Runs with AMV closed/.test(r.web || ''), 'one that only reads the web says it runs with AMV closed', r.web);
  ok(/Runs with AMV closed/.test(r.own || ''), 'and so does a job in somebody’s own words', r.own);
  ok(/When ?Runs with AMV closed/.test(r.talk || ''), 'Crew’s conversation says it beside When, before Run', r.talk);
}

section('Where a list comes from');
{
  await page.evaluate(() => { S.user = { name: 'Op', email: OWNER_EMAIL, ini: 'O' }; S._adminTab = 'users'; setTab('admin'); });
  await page.waitForSelector('#adm-lists table', { timeout: 12000 });
  const read = () => page.evaluate(() => ({ src: document.querySelector('#adm-lists p').textContent, head: [...document.querySelectorAll('#adm-lists th')].map(x => x.textContent), rows: [...document.querySelectorAll('#adm-lists tbody tr')].map(t => [...t.children].map(c => c.textContent)) }));
  const us = await read(), file = JSON.parse(readFileSync(new URL('../../public/countries/US.json', import.meta.url), 'utf8')), n = Object.keys(file.kinds).length;
  ok(us.src === file.source && us.rows.length === n, 'the source, as the file has it, over every category', [us.src, us.rows.length, n]);
  ok(us.rows.every(r => r[1] === 'US' && +r[2] === file.kinds[r[0]].length && +r[3] <= +r[2] && /^\d{4}-\d\d$/.test(r[4]) && r[5] === file.generated), 'each with its market, how many, the month of the visits and the day it was made', us.rows.slice(0, 3));
  await page.selectOption('#adm-lists-cc', 'ES'); await page.waitForFunction(() => { const c = document.querySelector('#adm-lists tbody td:nth-child(2)'); return c && c.textContent === 'ES'; });
  ok((await read()).rows.length > 20, 'another market, another file', true);
  await page.route('**/countries/FR.json', r => r.fulfill({ status: 404, body: '' }));
  await page.selectOption('#adm-lists-cc', 'FR');
  await page.waitForSelector('#adm-lists .adm-empty', { timeout: 8000 });
  ok(/holds no list of its own/.test(await page.evaluate(() => document.getElementById('adm-lists').textContent)), 'one without a file says so', true);
}

section('No JavaScript errors');
ok(errors.length === 0, 'zero uncaught page errors', errors.slice(0, 3));
await app.close?.();
if (report('where-it-runs-and-who-must-allow-it') > 0) process.exitCode = 1;
done();
