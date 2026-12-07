/* A FILE SEARCH THAT COULD NOT RUN SAYS SO (Build 21 audit AMV21-126).

   A 503 from the inside-the-files search came back from the API wrapper as
   an empty list, was cached as "no hits", and the shelf said "No file
   matches that." The real wrapper and the real library screen; the server
   is a stub. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(() => {
  AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
  window.__search = 'down'; window.__asked = 0;
  window.fetch = async (url, opts) => {
    const u = String(url);
    if (/\/v1\/library(\?|$)/.test(u)) return new Response(JSON.stringify({ configured: true, searchInside: true, files: [{ id: 'f1', sig: 's1', name: 'Quarterly plan.txt', kind: 'text', size: 10, used: Date.now() }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (/\/v1\/library\/search/.test(u)) {
      window.__asked++;
      if (window.__search === 'down') return new Response(JSON.stringify({ error: 'The file index is not answering.', code: 'index_unavailable' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
      return new Response(JSON.stringify({ results: [{ id: 'f1', passage: 'the budget for the coastal project' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
});

section('The wrapper reports a failure as a failure');
{
  const r = await page.evaluate(() => AMV_API.librarySearch('coastal'));
  ok(r.failed === true && r.status === 503 && Array.isArray(r.results), 'failed, with the status - not just an empty list', r);
}

section('The library says the inside search did not run, and offers to try again');
{
  await page.evaluate(() => openFileLibrary());
  await page.waitForSelector('#lib-q', { timeout: 5000 });
  await page.fill('#lib-q', 'coastal');
  await page.waitForFunction(() => /could not be searched|unavailable/.test(document.getElementById('lib-body').textContent), null, { timeout: 5000 }).catch(() => {});
  const t = await page.evaluate(() => document.getElementById('lib-body').textContent);
  ok(!/No file matches that\./.test(t), 'not "No file matches that."', t.slice(0, 200));
  ok(/could not be searched just now/.test(t) && /matches by file name only/.test(t), 'it says the contents were not searched', t.slice(0, 240));
  ok(await page.$('#lib-retry-inside') !== null, 'with Try again');
  await page.evaluate(() => { window.__search = 'up'; });
  await page.click('#lib-retry-inside');
  await page.waitForFunction(() => document.querySelectorAll('#lib-body .shelf-row').length === 1, null, { timeout: 5000 }).catch(() => {});
  const t2 = await page.evaluate(() => document.getElementById('lib-body').textContent);
  ok(/Quarterly plan\.txt/.test(t2) && /coastal project/.test(t2), 'and once it answers, the file and the passage that matched are shown', t2.slice(0, 240));
}

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
