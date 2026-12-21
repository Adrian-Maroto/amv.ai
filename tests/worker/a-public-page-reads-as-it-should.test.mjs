/* A PUBLIC PAGE READS AS IT SHOULD (Build 24 audit A51-A53).

   A51 - a shared answer showed #, ** and list dashes as typed, where chat
         drew headings, bold and lists.
   A52 - the expired game and revoked share pages had no viewport, so a
         phone drew them at desktop width.
   A53 - a missing published site answered "Not found" and nothing else.
   Through the real Worker functions. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(__dir, '..', '..', 'amv-backend.js'), 'utf8');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'publicpage.harness.mjs');
writeFileSync(harness, src + '\nexport { shareCreate, shareRevoke, sharePage, gamePage, serveSite, signToken, DB };\n');
const W = await import(harness + '?t=' + Date.now());

function makeEnv() {
  const kv = new Map();
  return { _kv: kv, JWT_SECRET: 'test-secret-abcdefghijklmnop', APP_URL: 'https://amv.test',
    AMV_KV: { get: async k => (kv.has(k) ? kv.get(k) : null), put: async (k, v) => { kv.set(k, String(v)); },
      delete: async k => { kv.delete(k); },
      list: async ({ prefix }) => ({ keys: [...kv.keys()].filter(k => k.startsWith(prefix || '')).map(name => ({ name })) }) } };
}
const ANSWER = [
  '## Pricing a SaaS', '', 'Start from **value**, not *cost*.', '',
  '- Tier by seats', '- Keep a free plan', '', '1. Interview users', '2. Test two prices', '',
  '| Plan | Price |', '|---|---|', '| Pro | $20 |', '| Team | $18 |', '',
  'Sources: [Report A](https://example.org/a) and [Report B](https://example.org/b).',
  '[click](javascript:alert(1)) <script>alert(2)</script> <img src=x onerror=alert(3)>', '',
  '```chart', JSON.stringify({ type: 'bar', title: 'Signups', data: [{ label: 'Jan', value: 12 }, { label: 'Feb', value: 30 }] }), '```', '',
  '```js', 'const a = "<b>" ;', '```', '', '```cards', '{"cards":[]}', '```'].join('\n');

section('A51: the shared answer keeps its headings, lists, table and sources');
const env = makeEnv();
const token = await W.signToken({ email: 'ana@x.com' }, env.JWT_SECRET, 3600, env, 'access');
const d = await (await W.shareCreate(new Request('https://w/v1/share/create', { method: 'POST', headers: { Authorization: 'Bearer ' + token },
  body: JSON.stringify({ title: 'Pricing report', msgs: [{ r: 'u', c: '## not a heading, I typed it' }, { r: 'a', c: ANSWER }] }) }), env)).json();
const html = await (await W.sharePage(new Request(d.url), env, d.id)).text();
const body = html.slice(html.indexOf('<h1>'));
ok(/<h3>Pricing a SaaS<\/h3>/.test(body) && /<strong>value<\/strong>/.test(body) && /<em>cost<\/em>/.test(body), 'a heading, bold and italic', body.slice(0, 300));
ok(/<ul><li>Tier by seats<\/li><li>Keep a free plan<\/li><\/ul>/.test(body) && /<ol><li>Interview users<\/li>/.test(body), 'both kinds of list');
ok(/<th>Plan<\/th><th>Price<\/th>/.test(body) && /<td>Team<\/td><td>\$18<\/td>/.test(body), 'the table');
ok(/<a href="https:\/\/example\.org\/a" rel="noopener noreferrer nofollow ugc" target="_blank">Report A<\/a>/.test(body) && /example\.org\/b/.test(body), 'both sources as links, marked as user content');
ok(/<td>Feb<\/td><td>30<\/td>/.test(body) && /<strong>Signups<\/strong>/.test(body), 'a chart as its numbers', '');
ok(/<pre><code>const a = &quot;&lt;b&gt;&quot; ;<\/code><\/pre>/.test(body) && /interactive part of this answer/.test(body), 'code escaped in a block; other pieces say to open AMV');
ok(!/<script>alert|<img |href="javascript/i.test(body) && /&lt;script&gt;alert\(2\)/.test(body), 'nothing written becomes markup: no script, no image, no javascript: link');
ok(/## not a heading, I typed it/.test(body) && !/\*\*/.test(body), 'the question stays as typed, and no ** is left in the answer');
ok(/name="viewport"/.test(html), 'and it fits a phone');

section('A51: revoked, the link stops serving that copy');
{
  const r = await W.shareRevoke(new Request('https://w/v1/share/revoke', { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: JSON.stringify({ id: d.id }) }), env);
  const res = await W.sharePage(new Request(d.url), env, d.id), t = await res.text();
  ok(r.status === 200 && res.status === 404 && !/Pricing report|ana@x\.com/.test(t), 'a 404 that names neither the title nor the owner', res.status);
  ok(/name="viewport"/.test(t) && /lang="en"/.test(t) && /href="https:\/\/amv\.test\/">Go to AMV/.test(t), 'A52: readable on a phone, with a way back to AMV', t.slice(0, 200));
}

section('Build 26 A212: a revoke is read back before it is reported, and says how long it takes to settle');
{
  const d2 = await (await W.shareCreate(new Request('https://w/v1/share/create', { method: 'POST', headers: { Authorization: 'Bearer ' + token },
    body: JSON.stringify({ title: 'Second', msgs: [{ r: 'u', c: 'q' }, { r: 'a', c: 'a' }] }) }), env)).json();
  const del = env.AMV_KV.delete; env.AMV_KV.delete = async () => {};          // a delete that does not land
  const r1 = await W.shareRevoke(new Request('https://w/v1/share/revoke', { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: JSON.stringify({ id: d2.id }) }), env);
  const j1 = await r1.json();
  env.AMV_KV.delete = del;
  ok(r1.status === 500 && j1.code === 'not_revoked' && /still working/.test(j1.error), 'a delete that did not land is refused, never reported as revoked', { status: r1.status, j1 });
  const r2 = await W.shareRevoke(new Request('https://w/v1/share/revoke', { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: JSON.stringify({ id: d2.id }) }), env);
  const j2 = await r2.json();
  ok(r2.status === 200 && j2.ok && j2.settles === 60 && Math.abs(Date.now() - j2.at) < 5000, 'a real revoke says when, and that it settles within a minute', j2);
  ok((await W.sharePage(new Request(d2.url), env, d2.id)).status === 404, 'and the public page then says it is no longer shared');
}

section('A52: an invalid or finished game');
for (const id of ['bad!', 'g' + 'a'.repeat(15)]) {
  const res = await W.gamePage(new Request('https://w/g/' + id), env, id), t = await res.text();
  ok(res.status === 404 && /name="viewport"/.test(t) && /Go to AMV/.test(t) && /This game may have finished/.test(t), id + ': a 404 page that fits a phone, says why and leads back', res.status);
}

section('A53: a missing site, and a real one left as its author made it');
{
  const res = await W.serveSite(new Request('https://w/s/nothing-here'), env, 'nothing-here'), t = await res.text();
  ok(res.status === 404 && /There is no site here/.test(t) && /name="viewport"/.test(t) && /Go to AMV/.test(t), 'a missing slug: a 404 with a reason and a way back', t.slice(0, 120));
  const bad = await W.serveSite(new Request('https://w/s/'), env, '../x');
  ok(bad.status === 404 && /There is no site here/.test(await bad.text()), 'a malformed one too');
  await W.DB.put(env, 'site', 'my-page', { html: '<!doctype html><title>Mine</title><h1>Hello</h1>', owner: 'ana@x.com' });
  const ok200 = await W.serveSite(new Request('https://w/s/my-page'), env, 'my-page'), own = await ok200.text();
  ok(ok200.status === 200 && own === '<!doctype html><title>Mine</title><h1>Hello</h1>', 'a published page is served exactly as written, with no AMV theme', own.slice(0, 80));
}

report();
done();
