/* A SEARCH OF EVERY COUNTRY IS LIGHT (Build 19 audit B19-P-02).

   Integrations' search of every country's services read all 104 country
   files on its first use - 8.9MB, 2.6MB compressed, on a phone. It reads the
   build's index now (scripts/service-find.mjs; a-search-of-every-country-
   reads-an-index checks it answers what a full scan does). Here, in a real
   browser on a phone-sized, 4x slowed screen: a search fetches no country
   file, reads a few small index files, and shows its answer quickly - and
   See the remaining reads only the next rows. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 390, height: 844 }, hasTouch: true, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
const got = [];
page.on('response', async (r) => { const u = r.url(); if (/\/(countries|service-find)\//.test(u)) { let n = 0; try { n = (await r.body()).length; } catch (e) {} got.push({ u: u.split('/').slice(-2).join('/'), n }); } });
await page.evaluate(() => setTab('integrations'));
await page.waitForSelector('#cdir-find', { timeout: 20000 });
await page.waitForTimeout(1500);
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

section('A search reads the index, not every country');
{
  got.length = 0;
  const t0 = Date.now();
  await page.fill('#cdir-find', 'santander');
  await page.press('#cdir-find', 'Enter');
  await page.waitForFunction(() => /Santander/.test((document.getElementById('cdir-cc') || {}).textContent || ''), null, { timeout: 15000 }).catch(() => {});
  const ms = Date.now() - t0;
  const r = await page.evaluate(() => { const b = document.getElementById('cdir-cc'); return { text: (b && b.textContent) || '', rows: b ? b.querySelectorAll('.cc-svc').length : 0 }; });
  const countryFiles = got.filter(x => x.u.startsWith('countries/')).length;
  const bytes = got.filter(x => x.u.startsWith('service-find/')).reduce((a, x) => a + x.n, 0);
  ok(/Santander/.test(r.text) && r.rows > 0, 'it finds Santander', r.text.slice(0, 120));
  ok(/\d[\d,.]* services/.test(r.text), 'and says how many services it found', r.text.slice(0, 120));
  ok(countryFiles === 0, 'without reading a single country file (it read all 104)', got.slice(0, 5));
  ok(bytes > 0 && bytes < 900 * 1024, 'reading ' + Math.round(bytes / 1024) + 'KB of index, uncompressed (8.9MB before)', got);
  ok(ms < 6000, 'and shows it in ' + ms + 'ms at 4x CPU', ms);
}

section('See the remaining reads only the next rows');
{
  await page.fill('#cdir-find', 'bank');
  await page.press('#cdir-find', 'Enter');
  await page.waitForSelector('#cdir-cc-more', { timeout: 15000 }).catch(() => {});
  const before = await page.evaluate(() => document.querySelectorAll('#cdir-cc .cc-svc').length);
  got.length = 0;
  await page.evaluate(() => { const m = document.getElementById('cdir-cc-more'); if (m) m.click(); });
  await page.waitForFunction((n) => document.querySelectorAll('#cdir-cc .cc-svc').length > n, before, { timeout: 15000 }).catch(() => {});
  const after = await page.evaluate(() => document.querySelectorAll('#cdir-cc .cc-svc').length);
  ok(before === 60 && after > before, 'sixty, then more (' + before + ' -> ' + after + ')', { before, after });
  ok(got.every(x => x.u.startsWith('service-find/r-')), 'reading only row files for them', got.map(x => x.u));
}

section('A search with no answer says so');
{
  await page.fill('#cdir-find', 'xyzzyqqq');
  await page.press('#cdir-find', 'Enter');
  await page.waitForFunction(() => /match that/.test((document.getElementById('cdir-cc') || {}).textContent || ''), null, { timeout: 15000 }).catch(() => {});
  ok(/No country’s services match that/.test(await page.evaluate(() => (document.getElementById('cdir-cc') || {}).textContent || '')), 'no country’s services match that');
}

await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
report();
done();
