/* A PUBLISHED ADDRESS IS ONE THAT OPENS (Build 21 audit AMV21-141).

   A page titled "AI" was published as "ai", reported verified and done, and
   its own address answered 404. Publish and serve are driven through the
   real handlers. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'slugopen.' + process.pid + '.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + `
export { DB, deploySite, serveSite, SLUG_RE };
export function __setRequireUser(fn){ requireUser = fn; }
`);
const W = await import(harness + '?t=' + Date.now());
const store = new Map();
const env = { JWT_SECRET: 'a-long-random-secret-at-least-32-chars-xx', AMV_KV: {
  async get(k, o){ const v = store.has(k) ? store.get(k) : null; return (o === 'json' || (o && o.type === 'json')) && v !== null ? JSON.parse(v) : v; },
  async put(k, v){ store.set(k, v); }, async delete(k){ store.delete(k); },
  async list({ prefix }){ return { keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } } };
let who = 'a@test.com';
W.__setRequireUser(async () => ({ email: who, plan: 'ultra' }));
const publish = async (title) => { const r = await W.deploySite(new Request('https://x/v1/deploy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ html: '<h1>' + title + '</h1>', title }) }), env); return { status: r.status, body: await r.json() }; };
const open = async (slug) => (await W.serveSite(new Request('https://x/s/' + slug), env, slug)).status;

section('Every title gives an address that opens');
for (const title of ['AI', 'X', '', '!!', 'Harbor bulletin', 'A'.repeat(80), '日本語のページ']) {
  const p = await publish(title);
  ok(p.status === 200 && p.body.receipt && p.body.receipt.status === 'done', JSON.stringify(title.slice(0, 20)) + ': published and reported done', p.body.slug);
  ok(await open(p.body.slug) === 200, JSON.stringify(title.slice(0, 20)) + ': and its address answers 200', p.body.slug);
}

section('A clash with somebody else\'s name still gives an address that opens');
{
  who = 'b@test.com';
  const long = 'Q'.repeat(60);
  const first = await publish(long);
  who = 'c@test.com';
  const second = await publish(long);
  ok(second.status === 200 && second.body.slug !== first.body.slug, 'the second account gets its own name', [first.body.slug, second.body.slug]);
  ok(W.SLUG_RE.test(second.body.slug) && await open(second.body.slug) === 200, 'within the length the public address takes, and it opens', second.body.slug);
}

if (report('a-published-address-is-one-that-opens') > 0) process.exitCode = 1;
done();
