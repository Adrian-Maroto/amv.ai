/* CODING STARTS FROM A REPOSITORY - READ ONLY, ONE EXACT COMMIT.

   Driven through /v1/github/branches and /v1/github/snapshot against a
   GitHub stand-in that serves a real .tar.gz:
   - branches come back default first, with names git would refuse dropped;
   - a snapshot is the text files at one commit, with that commit as `base`,
     and every file not taken named with the reason;
   - a branch can be named, and the commit is read for that branch;
   - past the file bound the rest is named, never silently cut;
   - the key goes to GitHub's API only, not to the host the archive is
     redirected to;
   - no sign-in, no GitHub connection, and a bad name are each refused before
     GitHub is asked; and nothing of the files is kept on the server. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import zlib from 'zlib';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'snapshot.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { DB, CONN_KV, connSeal };\n');
const W = await import(harness + '?t=' + Date.now());

function mkEnv(extra) {
  const m = new Map(), vals = new Map();
  return Object.assign({
    JWT_SECRET: 'j', ADMIN_TOKEN: 'a', APP_URL: 'https://amv.test', _kv: m,
    AMV_KV: { async get(k) { return m.has(k) ? m.get(k) : null; }, async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); },
      async list({ prefix } = {}) { return { keys: [...m.keys()].filter(k => !prefix || k.startsWith(prefix)).map(name => ({ name })), list_complete: true }; } },
    AMV_COUNTER: withAuthOps({ idFromName: n => n, get: n => ({ async fetch(_u, init) {
      const b = JSON.parse(init.body || '{}'); const cur = vals.get(n) || 0; const r = (o) => new Response(JSON.stringify(o));
      if (b.op === 'incr') { vals.set(n, cur + Number(b.amount || 0)); return r({ value: vals.get(n) }); }
      if (b.op === 'get') return r({ value: cur });
      return r({ allowed: true, value: cur, count: 1 });
    } }) }),
  }, extra || {});
}
const ctx = { waitUntil() {}, passThroughOnException() {} };
let ip = 1;
const call = (env, path, body, tok) => W.default.fetch(new Request('https://api.amv.test' + path, {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.8.0.' + (ip++ % 200 + 1), ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
  body: JSON.stringify(body || {}) }), env, ctx);
async function account(env, email) {
  return (await (await call(env, '/auth/signup', { email, name: 'C', password: 'A-real-Passw0rd!' })).json()).token;
}
const jsonOf = async (r) => ({ status: r.status, d: await r.json().catch(() => ({})) });

function tarEntry(name, data, type) {
  const h = Buffer.alloc(512);
  const body = Buffer.isBuffer(data) ? data : Buffer.from(data || '');
  h.write(name.slice(0, 100), 0);
  h.write('0000644\0', 100); h.write('0000000\0', 108); h.write('0000000\0', 116);
  h.write(body.length.toString(8).padStart(11, '0') + '\0', 124);
  h.write('00000000000\0', 136); h.write('        ', 148); h.write(type || '0', 156);
  h.write('ustar\0', 257); h.write('00', 263);
  let sum = 0; for (const b of h) sum += b;
  h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148);
  return Buffer.concat([h, body, Buffer.alloc((512 - body.length % 512) % 512)]);
}
const TOP = 'octo-hello-0123456/';
const SHA = 'b'.repeat(40), DEV_SHA = 'c'.repeat(40);
const archive = (extra) => zlib.gzipSync(Buffer.concat([
  tarEntry(TOP, '', '5'),
  tarEntry(TOP + 'index.html', '<!doctype html><h1>Hello</h1>\n'),
  tarEntry(TOP + 'src/app.js', 'export const answer = 42;\n'),
  tarEntry(TOP + 'logo.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 1])),
  tarEntry(TOP + '.git/config', '[core]'),
  ...(extra || []), Buffer.alloc(1024)]));

const GH_TOKEN = 'gho_snapshot_token_for_this_suite';
let tarball = archive(), seen = [];
const DNS = { 'api.github.com': '140.82.112.6', 'codeload.github.com': '140.82.112.10' };
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = String(input && input.url ? input.url : input);
  const auth = (init && init.headers && (init.headers.Authorization || init.headers.authorization)) || (input && input.headers && input.headers.get && input.headers.get('Authorization')) || '';
  if (/^https:\/\/(api\.github\.com|codeload\.github\.com)\//.test(url)) seen.push({ url, auth: String(auth) });
  const J = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'Content-Type': 'application/json' } });
  if (url.startsWith('https://cloudflare-dns.com/dns-query')) {
    const q = new URL(url), addr = DNS[q.searchParams.get('name')];
    return J({ Status: 0, Answer: addr && q.searchParams.get('type') === 'A' ? [{ type: 1, data: addr }] : [] });
  }
  if (url === 'https://api.github.com/repos/octo/hello') return J({ default_branch: 'main' });
  if (url === 'https://api.github.com/repos/octo/hello/branches?per_page=100')
    return J([{ name: 'feature/x' }, { name: 'main' }, { name: '-rf' }, { name: 'a..b' }, { name: 'dev' }, { name: 'main' }]);
  if (url === 'https://api.github.com/repos/octo/hello/commits/main') return J({ sha: SHA });
  if (url === 'https://api.github.com/repos/octo/hello/commits/dev') return J({ sha: DEV_SHA });
  if (url === 'https://api.github.com/repos/octo/hello/tarball/' + SHA || url === 'https://api.github.com/repos/octo/hello/tarball/' + DEV_SHA)
    return new Response(null, { status: 302, headers: { Location: 'https://codeload.github.com/octo/hello/legacy.tar.gz/x' } });
  if (url.startsWith('https://codeload.github.com/')) return new Response(tarball, { status: 200, headers: { 'Content-Type': 'application/x-gzip' } });
  if (url.startsWith('https://api.github.com/')) return J({ message: 'Not Found' }, 404);
  return realFetch(input, init);
};
async function withGitHub(env, email, scopes) {
  const sealed = await W.connSeal(env, { access: GH_TOKEN, exp: Date.now() + 3600e3 });
  await W.DB.put(env, W.CONN_KV, email, { g1: { provider: 'github', scopes, sealed, unattended: false } });
}

const env = mkEnv({ CONNECT_KEY: 'test-connect-key', GH_CLIENT_ID: 'ghid', GH_CLIENT_SECRET: 'ghsec' });
const nogh = await account(env, 'nogh-sn@example.com');
const me = await account(env, 'me-sn@example.com');
await withGitHub(env, 'me-sn@example.com', ['repo.read']);

section('Refused before GitHub is asked');
{
  seen = [];
  const a = await jsonOf(await call(env, '/v1/github/snapshot', { repo: 'octo/hello' }));
  const n = await jsonOf(await call(env, '/v1/github/snapshot', { repo: 'octo/hello' }, nogh));
  const b = await jsonOf(await call(env, '/v1/github/snapshot', { repo: '../etc' }, me));
  const r = await jsonOf(await call(env, '/v1/github/branches', { repo: 'octo/hello', ref: '-rf' }, me));
  ok(a.status === 401, 'no sign-in is refused', a);
  ok(n.status === 409 && n.d.need === 'repo.read', 'no GitHub connection says which permission it needs', n);
  ok(b.status === 400 && r.status === 400, 'a name that is not owner/name, or a branch git would read as an option, is refused', { b: b.status, r: r.status });
  ok(seen.length === 0, 'and GitHub was not asked for any of them', seen);
}

section('Branches come back default first, with bad names dropped');
{
  const r = await jsonOf(await call(env, '/v1/github/branches', { repo: 'octo/hello' }, me));
  ok(r.status === 200 && r.d.default === 'main', 'the default branch is named', r.d);
  ok(JSON.stringify(r.d.branches) === JSON.stringify(['main', 'dev', 'feature/x']), 'default first, the rest in order, each once, and names git would refuse are not offered', r.d.branches);
}

section('A snapshot is the text files at one exact commit');
{
  seen = [];
  const r = await jsonOf(await call(env, '/v1/github/snapshot', { repo: 'octo/hello' }, me));
  const paths = (r.d.files || []).map(f => f.path).sort();
  ok(r.status === 200 && r.d.base === SHA && r.d.ref === 'main', 'the commit read is returned as the base, on the default branch', { base: r.d.base, ref: r.d.ref });
  ok(JSON.stringify(paths) === JSON.stringify(['index.html', 'src/app.js']), 'its text files come across, and only those', paths);
  ok((r.d.files || []).find(f => f.path === 'src/app.js').text === 'export const answer = 42;\n', 'each one exactly as it is in the repository');
  const why = Object.fromEntries((r.d.skipped || []).map(x => [x.path, x.why]));
  ok(why['logo.png'] === 'not text' && /\.git/.test(why['.git/config'] || ''), 'what was not taken is named, with why', r.d.skipped);
  const toCodeload = seen.filter(x => x.url.startsWith('https://codeload.github.com/'));
  ok(toCodeload.length === 1 && !toCodeload[0].auth, 'the key is not sent to the host the archive is redirected to', toCodeload);
  ok(seen.filter(x => x.url.startsWith('https://api.github.com/')).every(x => x.auth === 'Bearer ' + GH_TOKEN), 'and is sent to GitHub’s API', null);
  const kept = [...env._kv.values()].some(v => String(v).includes('export const answer'));
  ok(!kept, 'nothing of the files is kept on the server');
}

section('A named branch is read at its own commit');
{
  const r = await jsonOf(await call(env, '/v1/github/snapshot', { repo: 'octo/hello', ref: 'dev' }, me));
  ok(r.status === 200 && r.d.base === DEV_SHA && r.d.ref === 'dev', 'the branch’s own commit is the base', { base: r.d.base, ref: r.d.ref });
}

section('Past the file bound the rest is named, never silently cut');
{
  tarball = archive(Array.from({ length: 320 }, (_, i) => tarEntry(TOP + 'many/f' + i + '.txt', 'line ' + i + '\n')));
  const r = await jsonOf(await call(env, '/v1/github/snapshot', { repo: 'octo/hello' }, me));
  const past = (r.d.skipped || []).filter(x => /past the limit/.test(x.why));
  ok(r.status === 200 && r.d.files.length === 100, 'at most 100 files come across - what a Coding project holds', r.d.files && r.d.files.length);
  ok(r.d.skippedCount === 2 + 222 && past.length >= 1, 'and the count of what did not is exact, with the reason', { count: r.d.skippedCount, past: past.length });
  tarball = archive();
}

await report('coding-starts-from-a-repository');
done();
