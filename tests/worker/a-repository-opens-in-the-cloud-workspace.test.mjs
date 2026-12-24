/* A GITHUB REPOSITORY OPENS IN THE CLOUD WORKSPACE - AND THE KEY STAYS OUT.

   Driven through /v1/computer/checkout against a REAL bridge in --cloud mode
   (the container runtime is stood in for, as in the cloud computer's own
   suite) and a GitHub that serves a real .tar.gz:

   - one exact commit is copied, its text files land in repos/<name>, and the
     folder records the commit it came from and is tracked by git;
   - a binary, an oversized file, a symlink, a path that climbs out and .git
     are NOT copied - and each is named in the answer;
   - the GitHub key goes to GitHub's API only: not to the host the archive is
     redirected to, and never into the machine;
   - a free plan, no GitHub connection, and an archive past the bound are each
     refused before anything is written;
   - and the way back (github.push) builds on the copied commit and can
     remove files, but only with that commit named. */
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { spawn } from 'child_process';
import { createServer } from 'net';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const harness = join(__dir, '.build', 'checkout.harness.mjs');
writeFileSync(harness, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { DB, CONN_KV, connSeal, CONN_ACTIONS };\n');
const W = await import(harness + '?t=' + Date.now());

const KEY = 'cloud-computer-key-for-this-suite-0123456789abcdef';
const running = [];
process.on('exit', () => { for (const c of running) try { c.kill('SIGKILL'); } catch (e) {} });
const freePort = () => new Promise(res => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });

/* One real cloud bridge per container name, started the first time it is asked for. */
const machines = new Map(), asked = [];
let failStart = false, commandTakes = 0, oldMachine = false;
/* How many of the next file writes lose their connection before they answer. */
let dropWrites = 0;
/* The clock the Worker reads, moved forward by a "long" command or a gap. */
const realNow = Date.now.bind(Date); let skew = 0;
Date.now = () => realNow() + skew;
/* One start per name, even when two requests arrive together: the map holds
   the starting promise, as the real runtime holds one container per name.
   Without this, two first requests started two machines and a file written
   by one was missing from the other. */
function machine(name) {
  if (!machines.has(name)) machines.set(name, startMachine(name));
  return machines.get(name);
}
async function startMachine(name) {
  const box = mkdtempSync(join(tmpdir(), 'amv-cc-')); const port = await freePort();
  const c = spawn(process.execPath, [join(ROOT, 'bridge', 'amv-bridge.mjs'), box, '--cloud'], {
    stdio: ['ignore', 'pipe', 'pipe'], env: Object.assign({}, process.env, { AMV_CLOUD_KEY: KEY, PORT: String(port) }) });
  running.push(c);
  let out = ''; c.stdout.on('data', b => { out += b; });
  for (let i = 0; i < 80 && !/ready on port/.test(out); i++) await new Promise(r => setTimeout(r, 100));
  return { port, box };
}
const NS = {
  idFromName: (name) => ({ name }),
  get: (id) => ({
    async fetch(req) {
      if (failStart) throw new Error('container failed to start');
      asked.push({ name: id.name, url: req.url, key: req.headers.get('X-AMV-Bridge-Token') });
      if (commandTakes) { skew += commandTakes; commandTakes = 0; }
      const m = await machine(id.name);
      const path = new URL(req.url).pathname;
      if (dropWrites > 0 && /\/write(-many)?$/.test(path)) { dropWrites--; throw new TypeError('fetch failed'); }
      if (oldMachine && path === '/amv-bridge/write-many') return new Response(JSON.stringify({ error: 'unknown_route' }), { status: 404 });
      return fetch('http://127.0.0.1:' + m.port + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-AMV-Bridge-Token': req.headers.get('X-AMV-Bridge-Token') || '' }, body: await req.text() });
    },
  }),
};

function mkEnv(extra) {
  const m = new Map(), vals = new Map();
  return Object.assign({
    JWT_SECRET: 'j', ADMIN_TOKEN: 'a', APP_URL: 'https://amv.test', _vals: vals,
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
const call = (env, path, body, tok, method) => W.default.fetch(new Request('https://api.amv.test' + path, {
  method: method || 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.9.0.' + (ip++ % 200 + 1), ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
  body: method === 'GET' ? undefined : JSON.stringify(body || {}) }), env, ctx);
async function account(env, email, plan) {
  const tok = (await (await call(env, '/auth/signup', { email, name: 'C', password: 'A-real-Passw0rd!' })).json()).token;
  if (plan !== 'free') await W.DB.put(env, 'ent', email, { plan, updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' });
  return tok;
}
const jsonOf = async (r) => ({ status: r.status, d: await r.json().catch(() => ({})) });


import zlib from 'zlib';
import { existsSync, readdirSync, statSync } from 'fs';

/* ── A real .tar.gz, the shape GitHub sends ──────────────────────────── */
function tarEntry(name, data, type) {
  const h = Buffer.alloc(512);
  const body = Buffer.isBuffer(data) ? data : Buffer.from(data || '');
  h.write(name.slice(0, 100), 0);
  h.write('0000644\0', 100); h.write('0000000\0', 108); h.write('0000000\0', 116);
  h.write(body.length.toString(8).padStart(11, '0') + '\0', 124);
  h.write('00000000000\0', 136);
  h.write('        ', 148);
  h.write(type || '0', 156);
  if (type === '2') h.write('/etc/passwd', 157);
  h.write('ustar\0', 257); h.write('00', 263);
  let sum = 0; for (const b of h) sum += b;
  h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148);
  const pad = Buffer.alloc((512 - body.length % 512) % 512);
  return Buffer.concat([h, body, pad]);
}
const TOP = 'octo-hello-0123456/';
const SHA = 'a'.repeat(40);
function archive(extra) {
  const pax = '52 comment=' + SHA + '\n';
  return zlib.gzipSync(Buffer.concat([
    tarEntry('pax_global_header', pax, 'g'),
    tarEntry(TOP, '', '5'),
    tarEntry(TOP + 'README.md', '# Hello\nA repository.\n'),
    tarEntry(TOP + 'src/app.js', 'export const answer = 42;\n'),
    tarEntry(TOP + 'logo.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 1])),
    tarEntry(TOP + 'big.txt', 'x'.repeat(7 * 1024 * 1024)),
    tarEntry(TOP + 'link', '', '2'),
    tarEntry(TOP + '../escape.txt', 'should never be written'),
    tarEntry(TOP + '.git/config', '[core]'),
    ...(extra || []),
    Buffer.alloc(1024),
  ]));
}

/* ── GitHub ───────────────────────────────────────────────────────────── */
const GH_TOKEN = 'gho_secret_token_value_for_this_suite';
let tarball = archive(), seen = [], archiveHost = 'codeload.github.com', reachedInside = false;
const DNS = { 'api.github.com': '140.82.112.6', 'codeload.github.com': '140.82.112.10', 'codeload.inside.example': '10.0.0.7' };
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = String(input && input.url ? input.url : input);
  const auth = (init && init.headers && (init.headers.Authorization || init.headers.authorization)) || (input && input.headers && input.headers.get && input.headers.get('Authorization')) || '';
  if (/^https:\/\/(api\.github\.com|codeload\.github\.com)\//.test(url)) seen.push({ url, auth: String(auth) });
  if (url.startsWith('https://codeload.inside.example/')) reachedInside = true;
  const J = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'Content-Type': 'application/json' } });
  /* Where each name points, answered here (Build 18 audit B18-013): asked of
     the real lookup service, this suite failed on any machine whose network
     refuses it - the safety check doing its job, on the wrong question. */
  if (url.startsWith('https://cloudflare-dns.com/dns-query')) {
    const q = new URL(url), addr = DNS[q.searchParams.get('name')];
    return J({ Status: 0, Answer: addr && q.searchParams.get('type') === 'A' ? [{ type: 1, data: addr }] : [] });
  }
  const rm = /^https:\/\/api\.github\.com\/repos\/octo\/(hello|amv)(\/.*)?$/.exec(url);
  if (rm && !rm[2]) return J({ default_branch: 'main' });
  if (rm && rm[2] === '/commits/main') return J({ sha: SHA });
  if (rm && rm[2] === '/tarball/' + SHA)
    return new Response(null, { status: 302, headers: { Location: 'https://' + archiveHost + '/octo/' + rm[1] + '/legacy.tar.gz/' + SHA } });
  if (url.startsWith('https://codeload.github.com/') || url.startsWith('https://codeload.inside.example/')) return new Response(tarball, { status: 200, headers: { 'Content-Type': 'application/x-gzip' } });
  return realFetch(input, init);
};
async function withGitHub(env, email, scopes) {
  const sealed = await W.connSeal(env, { access: GH_TOKEN, exp: Date.now() + 3600e3 });
  await W.DB.put(env, W.CONN_KV, email, { g1: { provider: 'github', scopes, sealed, unattended: false } });
}
const allFiles = (dir) => readdirSync(dir).flatMap(n => { const p = join(dir, n); return statSync(p).isDirectory() ? allFiles(p) : [p]; });

const env = mkEnv({ AMV_COMPUTER: NS, AMV_COMPUTER_KEY: KEY, CONNECT_KEY: 'test-connect-key', GH_CLIENT_ID: 'ghid', GH_CLIENT_SECRET: 'ghsec' });
const free = await account(env, 'free-co@example.com', 'free');
const nogh = await account(env, 'nogh-co@example.com', 'pro');
const pat = await account(env, 'pat-co@example.com', 'pro');
await withGitHub(env, 'pat-co@example.com', ['repo.read', 'code.write']);

section('Refused before anything is written');
{
  const f = await jsonOf(await call(env, '/v1/computer/checkout', { repo: 'octo/hello' }, free));
  ok(f.status === 402 && f.d.code === 'plan_required', 'a free plan is refused like every other cloud workspace request', f);
  const n = await jsonOf(await call(env, '/v1/computer/checkout', { repo: 'octo/hello' }, nogh));
  ok(n.status === 409 && /Connect GitHub/.test(n.d.message || ''), 'no GitHub connection says what to connect', n);
  const b = await jsonOf(await call(env, '/v1/computer/checkout', { repo: '../etc' }, pat));
  ok(b.status === 400 && b.d.error === 'bad_repo', 'a name that is not owner/name is refused', b);
  ok(asked.length === 0, 'and no machine was asked anything', asked.length);
}

section('One exact commit is copied, its text files land, and it is tracked');
{
  seen = [];
  const r = await jsonOf(await call(env, '/v1/computer/checkout', { repo: 'octo/hello' }, pat));
  ok(r.status === 200 && r.d.ok === true && r.d.base === SHA && r.d.ref === 'main' && r.d.folder === 'repos/hello', 'copied, at the commit main pointed to', r.d);
  ok(r.d.files === 3 && r.d.tracked === true && r.d.keptAs === '', 'two text files and a picture, and git tracks the copy', r.d);
  const where = await jsonOf(await call(env, '/v1/computer/exec', { command: 'pwd' }, pat));
  const box = String(where.d.stdout || '').trim()
  ok(readFileSync(join(box, 'repos/hello/README.md'), 'utf8') === '# Hello\nA repository.\n'
     && readFileSync(join(box, 'repos/hello/src/app.js'), 'utf8') === 'export const answer = 42;\n', 'byte for byte', true);
  const mark = JSON.parse(readFileSync(join(box, 'repos/hello/.amv-checkout.json'), 'utf8'));
  ok(mark.base === SHA && mark.repo === 'octo/hello', 'the folder records which commit it is', mark);
  const log = await jsonOf(await call(env, '/v1/computer/exec', { command: 'git log --oneline | wc -l && git status --porcelain | wc -l', cwd: 'repos/hello' }, pat));
  ok(/^\s*1\s*\n\s*0\s*$/.test(log.d.stdout || ''), 'one commit, nothing changed yet - so "what changed" starts from here', log.d.stdout);
  const why = Object.fromEntries((r.d.skipped || []).map(s => [s.path, s.why]));
  ok(!why['logo.png'] && why['big.txt'] === 'larger than 6 MB' && why['link'] === 'not a regular file',
     'an oversized file and a symlink are not copied, and each is named', why);
  ok(Buffer.compare(readFileSync(join(box, 'repos/hello/logo.png')), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 1])) === 0,
     'a picture arrives byte for byte - a project does not build without its icons', true);
  ok(Object.keys(why).some(p => /escape\.txt/.test(p)) && Object.keys(why).some(p => /\.git/.test(p)), 'nor a path that climbs out, nor .git', why);
  ok(!existsSync(join(box, 'escape.txt')) && !existsSync(join(box, '..', 'escape.txt')) && !existsSync(join(box, 'repos', 'escape.txt')),
     'the path that climbs out was written nowhere', true);
  ok(readFileSync(join(box, 'repos/hello/.git/config'), 'utf8') !== '[core]', 'the archive\u2019s .git/config is not the one there - that is git\u2019s own, from tracking the copy', true);
  ok(!existsSync(join(box, 'repos/hello/big.txt')), 'and the oversized file is not there either', true);
  ok(!(await jsonOf(await call(env, '/v1/computer/exec', { command: 'ls -a repos' }, pat))).d.stdout.includes('.incoming'), 'and nothing is left of the folder it was built in', true);
  ok(!existsSync(join(box, 'repos/hello/link')), 'the symlink was never made', true);
}

section('The key goes to GitHub’s API, not to the archive host, and never into the machine');
{
  const api = seen.filter(s => s.url.startsWith('https://api.github.com/')), cl = seen.filter(s => s.url.startsWith('https://codeload.github.com/'));
  ok(api.length >= 2 && api.every(s => s.auth.includes(GH_TOKEN)), 'every call to the API carried it', api.map(s => s.url));
  ok(cl.length === 1 && !cl[0].auth, 'the redirected download did not', cl);
  const box = String((await jsonOf(await call(env, '/v1/computer/exec', { command: 'pwd' }, pat))).d.stdout || '').trim();
  const leaked = allFiles(box).filter(p => { try { return readFileSync(p, 'utf8').includes(GH_TOKEN); } catch (e) { return false; } });
  ok(leaked.length === 0, 'no file in the machine holds it', leaked);
  ok(!asked.some(a => /gho_/.test(a.url)), 'and no request to the machine named it', true);
}

section('An archive past the bound is refused before anything is written');
{
  const before = asked.length;
  /* A header that claims two gigabytes: refused from the header, before a
     byte of it is read - the streamed walk never holds what it is told. */
  const bomb = tarEntry(TOP + 'huge.txt', 'x');
  bomb.write((2 * 1024 * 1024 * 1024).toString(8).padStart(11, '0') + '\0', 124);
  tarball = zlib.gzipSync(Buffer.concat([tarEntry(TOP + 'README.md', '# Hello\n'), bomb, Buffer.alloc(1024)]));
  const r = await jsonOf(await call(env, '/v1/computer/checkout', { repo: 'octo/hello' }, pat));
  tarball = archive();
  ok(r.status === 413 && r.d.error === 'too_large' && /unpacks to more than AMV copies/.test(r.d.message), 'more than it unpacks to is refused, and said', r);
  ok(asked.length === before, 'and the machine was not touched', asked.length - before);
}

section('A download that is sent somewhere private is refused, and nothing is written');
{
  const before = asked.length;
  archiveHost = 'codeload.inside.example';
  const r = await jsonOf(await call(env, '/v1/computer/checkout', { repo: 'octo/hello' }, pat));
  archiveHost = 'codeload.github.com';
  ok(r.status === 502 && r.d.error === 'blocked' && !reachedInside, 'a redirect to a name that points inside is refused by the address check, and never fetched', [r.status, r.d, reachedInside]);
  ok(asked.length === before, 'and the machine was not touched', asked.length - before);
}

section('A machine from before the batch route gets every file one at a time');
{
  oldMachine = true;
  const n0 = asked.filter(a => /\/amv-bridge\/write$/.test(a.url)).length;
  const r = await jsonOf(await call(env, '/v1/computer/checkout', { repo: 'octo/hello' }, pat));
  oldMachine = false;
  const singles = asked.filter(a => /\/amv-bridge\/write$/.test(a.url)).length - n0;
  ok(r.status === 200 && r.d.files === 3 && singles >= 3, 'copied whole, a file per call', { status: r.status, files: r.d.files, singles });
  const where = await jsonOf(await call(env, '/v1/computer/exec', { command: 'pwd' }, pat));
  const box = String(where.d.stdout || '').trim();
  ok(Buffer.compare(readFileSync(join(box, 'repos/hello/logo.png')), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 1])) === 0, 'the picture too, byte for byte', true);
  if (r.d.keptAs) rmSync(join(box, r.d.keptAs), { recursive: true, force: true });
}

section('Work already in the folder is moved aside, never deleted');
{
  await call(env, '/v1/computer/exec', { command: 'printf "my edit\n" > README.md', cwd: 'repos/hello' }, pat);
  const r = await jsonOf(await call(env, '/v1/computer/checkout', { repo: 'octo/hello' }, pat));
  ok(r.status === 200 && /^repos\/hello\.before-\d{4}-/.test(r.d.keptAs), 'the earlier folder is kept, and its new name said', r.d.keptAs);
  const where = await jsonOf(await call(env, '/v1/computer/exec', { command: 'pwd' }, pat));
  const box = String(where.d.stdout || '').trim();
  ok(readFileSync(join(box, r.d.keptAs, 'README.md'), 'utf8') === 'my edit\n' && readFileSync(join(box, 'repos/hello/README.md'), 'utf8') === '# Hello\nA repository.\n', 'with the person’s edit in it, and a fresh copy in place', true);
  rmSync(join(box, r.d.keptAs), { recursive: true, force: true });
}

section('A copy refused part way is set aside under a name that says so, and said');
{
  const where = await jsonOf(await call(env, '/v1/computer/exec', { command: 'pwd' }, pat));
  const box = String(where.d.stdout || '').trim();
  const before = readFileSync(join(box, 'repos/hello/README.md'), 'utf8');
  const bomb = tarEntry(TOP + 'huge.txt', 'x');
  bomb.write((2 * 1024 * 1024 * 1024).toString(8).padStart(11, '0') + '\0', 124);
  tarball = zlib.gzipSync(Buffer.concat([tarEntry(TOP + 'a.txt', 'a'.repeat(4 * 1024 * 1024)), tarEntry(TOP + 'b.txt', 'b'.repeat(4 * 1024 * 1024)), bomb, Buffer.alloc(1024)]));
  const r = await jsonOf(await call(env, '/v1/computer/checkout', { repo: 'octo/hello' }, pat));
  tarball = archive();
  ok(r.status === 413 && r.d.written >= 1 && /^repos\/hello\.incomplete-\d{4}-/.test(r.d.leftAt || '') && r.d.message.includes(r.d.leftAt), 'refused, with where the part that arrived was put', r.d);
  ok(existsSync(join(box, r.d.leftAt, 'a.txt')) && readFileSync(join(box, 'repos/hello/README.md'), 'utf8') === before, 'it is there, and the copy in repos/hello was not touched', true);
  rmSync(join(box, r.d.leftAt), { recursive: true, force: true });
}

section('The workspace dropping a connection is the workspace, not GitHub');
{
  /* Files are sent while the archive is still arriving, so this used to be
     caught as a failed download and say so - and one lost connection was the
     end of the copy (seen seven times on CI in December). */
  dropWrites = 1;
  const once = await jsonOf(await call(env, '/v1/computer/checkout', { repo: 'octo/hello' }, pat));
  ok(once.status === 200 && once.d.ok === true && dropWrites === 0, 'one dropped write is asked again, and the copy finishes', { status: once.status, d: once.d });
  dropWrites = 99;
  const never = await jsonOf(await call(env, '/v1/computer/checkout', { repo: 'octo/hello' }, pat));
  dropWrites = 0;
  ok(never.status === 502 && never.d.error === 'checkout_partial' && /The copy stopped/.test(never.d.message), 'a workspace that keeps dropping says the copy stopped', never.d);
  ok(!/GitHub/.test(never.d.message || ''), 'and does not blame GitHub, which answered', never.d.message);
}

section('AMV opens itself in the cloud workspace, and builds and checks there');
{
  /* The owner's question (Dec 13): "can I build where AMV is right now with
     AMV Coding?" This repository - thousands of files, about a hundred
     megabytes - through the same route, then AMV's own build and its own
     quick check, run in the copied folder. As it stands in the folder, not
     as it was committed last: a file that had just grown past what fits in
     one piece passed here and turned the complete run red (LESSONS 806). */
  const { execFileSync } = await import('child_process');
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  const top = 'octo-amv-' + head.slice(0, 7) + '/';
  const tree = (() => {
    const own = join(mkdtempSync(join(tmpdir(), 'amv-index-')), 'index'), git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', env: { ...process.env, GIT_INDEX_FILE: own } }).trim();
    git('read-tree', 'HEAD'); git('add', '-A'); return git('write-tree');
  })();
  tarball = execFileSync('git', ['archive', '--format=tar.gz', '--prefix=' + top, tree], { cwd: ROOT, maxBuffer: 512 * 1024 * 1024 });
  const listed = execFileSync('git', ['ls-tree', '-r', '-l', tree], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim().split('\n')
    .map(l => { const m = /^(\d+) (\w+) \w+\s+(-|\d+)\t(.*)$/.exec(l); return m && { mode: m[1], size: +m[3], path: m[4] }; }).filter(Boolean);
  const want = listed.filter(f => f.mode !== '120000' && f.size <= 6 * 1024 * 1024 && !/^\.git\//.test(f.path)).length;
  const t0 = Date.now();
  const r = await jsonOf(await call(env, '/v1/computer/checkout', { repo: 'octo/amv' }, pat));
  const secs = (Date.now() - t0) / 1000, mb = (tarball.length / 1048576).toFixed(1);
  tarball = archive();
  ok(r.status === 200 && r.d.ok === true && r.d.folder === 'repos/amv', 'AMV’s own repository is copied (a ' + mb + ' MB archive)', { status: r.status, d: r.d && { files: r.d.files, skippedCount: r.d.skippedCount, error: r.d.error, message: r.d.message } });
  ok(r.d.files === want && listed.length > 2000, 'every file AMV is made of that fits the bounds arrived - ' + r.d.files + ' of ' + listed.length + ', in ' + secs.toFixed(1) + ' s', { files: r.d.files, want, listed: listed.length, skipped: (r.d.skipped || []).slice(0, 5) });
  const b = await jsonOf(await call(env, '/v1/computer/exec', { cwd: 'repos/amv', timeout: 900000,
    command: 'ln -s "' + ROOT + '/node_modules" node_modules && node build.mjs > /dev/null 2>&1; echo "build exit $?"; npm run -s check:fast 2>&1 | grep -E "✗|FAILED|SHIPPABLE|NOT ship" -A3 | tail -12' }, pat));
  const out = String((b.d.stdout || '') + (b.d.stderr || '')).replace(/\x1b\[[0-9;]*m/g, '');
  ok(/build exit 0/.test(out), 'AMV’s own build runs in the copy', out.slice(-400));
  ok(/SHIPPABLE/.test(out) && !/NOT shippable/.test(out), 'and its own quick check passes there', out.slice(-400));
  const wh = await jsonOf(await call(env, '/v1/computer/exec', { command: 'pwd' }, pat));
  rmSync(join(String(wh.d.stdout || '').trim(), 'repos/amv'), { recursive: true, force: true });
}

section('The way back builds on the copied commit, and removes files only with it named');
{
  const sent = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input), m = (init && init.method) || 'GET', b = init && init.body ? JSON.parse(init.body) : null;
    sent.push({ m, url, b });
    const J = (o, s) => new Response(JSON.stringify(o), { status: s || 200 });
    if (/\/git\/blobs$/.test(url)) return J({ sha: 'blob0' });
    if (/\/git\/trees$/.test(url)) return J({ sha: 'tree0' });
    if (/\/git\/commits$/.test(url)) return J({ sha: 'c'.repeat(40) });
    if (/\/git\/refs$/.test(url)) return J({ ref: b.ref });
    if (/\/git\/ref\/heads\/amv-x$/.test(url)) return J({ object: { sha: 'c'.repeat(40) } });
    if (/\/git\/ref\/heads\/main$/.test(url)) return J({ object: { sha: 'b'.repeat(40) } });
    return J({});
  };
  const push = W.CONN_ACTIONS['github.push'];
  const r = await push.run('tok', { repo: 'octo/hello', base: 'main', branch: 'amv-x', baseSha: SHA, message: 'm',
    files: [{ path: 'src/app.js', content: 'export const answer = 43;\n' }], deletes: ['README.md'] });
  const tree = sent.find(s => /\/git\/trees$/.test(s.url)).b, commit = sent.find(s => /\/git\/commits$/.test(s.url)).b;
  ok(r.verified === true && commit.parents[0] === SHA && tree.base_tree === SHA, 'the branch is built on the commit that was copied', [commit.parents, tree.base_tree]);
  ok(!sent.some(s => /\/git\/ref\/heads\/main$/.test(s.url)), 'not on wherever main has moved to since', sent.map(s => s.url));
  ok(tree.tree.some(e => e.path === 'README.md' && e.sha === null) && tree.tree.some(e => e.path === 'src/app.js' && e.sha === 'blob0'), 'the change and the removal are both in it', tree.tree);
  let err = '';
  try { await push.run('tok', { repo: 'octo/hello', base: 'main', branch: 'amv-y', files: [], deletes: ['README.md'] }); } catch (e) { err = e.message; }
  ok(err === 'deletes_need_base', 'removing a file without naming the starting commit is refused', err);
  globalThis.fetch = realFetch;
}

if (report('a-repository-opens-in-the-cloud-workspace') > 0) process.exitCode = 1;
done();
