/* A FILE MATCH SHOWS ITS PASSAGES (Build 21 audit AMV21-127).

   The shelf kept only the first passage a file matched on and showed its
   first 160 characters, so a fact further in - or in a second passage - was
   never visible. It now shows the part that matched and opens every matching
   passage whole, the matched part marked at the offset the server gave. The
   real library screen; the server is a stub answering with the shape
   tests/worker/your-files-can-be-searched-by-what-they-say checks. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;
const FILLER = 'The landlord wrote about the flat and the rent for next year. '.repeat(17);
const P1 = FILLER + 'The deposit of 1,200 euros is returned within thirty days of the keys.';
const P2 = 'A separate note on the lease. The deposit can be held back for damage.';
const AT = P1.indexOf('The deposit') - 200;
const EX1 = P1.slice(AT, AT + 600);

await page.evaluate(([p1, p2, at, ex1]) => {
  AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
  window.fetch = async (url) => {
    const u = String(url);
    if (/\/v1\/library(\?|$)/.test(u)) return new Response(JSON.stringify({ configured: true, searchInside: true, files: [{ id: 'f1', sig: 's1', name: 'lease-terms.txt', kind: 'text', size: 10, used: Date.now() }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (/\/v1\/library\/search/.test(u)) return new Response(JSON.stringify({ ok: true, results: [
      { id: 'f1', name: 'lease-terms.txt', passage: ex1, part: 0, at, full: p1, rev: 's1', score: 0.9 },
      { id: 'f1', name: 'lease-terms.txt', passage: p2, part: 1, at: 0, full: p2, rev: 's1', score: 0.8 }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
}, [P1, P2, AT, EX1]);

await page.evaluate(() => openFileLibrary());
await page.waitForSelector('#lib-q', { timeout: 5000 });
await page.fill('#lib-q', 'deposit returned');
await page.waitForFunction(() => document.querySelector('#lib-body [data-lib-why]'), null, { timeout: 6000 }).catch(() => {});

section('The line under the file');
{
  const meta = await page.evaluate(() => (document.querySelector('#lib-body .shelf-meta') || {}).textContent || '');
  ok(/deposit/.test(meta), 'shows the part that matched, not the opening of the passage', meta.slice(-200));
}

section('Opening the passages');
{
  const btn = await page.$('#lib-body [data-lib-why]');
  ok(!!btn, 'a file found by what it says offers its passages');
  const label = btn ? await btn.textContent() : '';
  ok(/2 passages/.test(label), 'and says how many matched', label);
  if (btn) await btn.click();
  const r = await page.evaluate(() => {
    const box = document.querySelector('#lib-body .lib-why');
    return { hidden: box ? box.hidden : null, ps: [...document.querySelectorAll('#lib-body .lib-why-p')].map(p => ({ head: p.querySelector('.pj-note').textContent, text: p.querySelector('.lib-why-t').textContent, mark: (p.querySelector('mark') || {}).textContent || '' })),
      expanded: document.querySelector('#lib-body [data-lib-why]').getAttribute('aria-expanded') };
  });
  ok(r.hidden === false && r.expanded === 'true', 'they open, and the button says so', r);
  ok(r.ps.length === 2 && r.ps[0].head === 'Passage 1' && r.ps[1].head === 'Passage 2', 'both passages, each with its number in the file', r.ps.map(p => p.head));
  ok(r.ps[0] && r.ps[0].text === P1, 'the first is the whole original passage, word for word', r.ps[0] && r.ps[0].text.length);
  ok(r.ps[0] && r.ps[0].mark === EX1 && /returned within thirty days/.test(r.ps[0].mark), 'with the part that matched marked where it is', r.ps[0] && r.ps[0].mark.slice(0, 80));
  ok(r.ps[1] && r.ps[1].text === P2, 'and the second passage is there too', r.ps[1] && r.ps[1].text);
}

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
