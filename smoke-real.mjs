#!/usr/bin/env node
/* THE ONLY THING IN THIS REPO THAT RUNS THE REAL RUNTIME.
 *
 *   node smoke-real.mjs
 *
 * Every Worker suite imports amv-backend.js as a module and hands it an `env`
 * built by hand: a Map pretending to be KV, an object pretending to be a
 * Durable Object. Those doubles are written by whoever needed them, which means
 * they encode what that person expected to matter - and the first run of the
 * real thing found two defects in ninety seconds that two hundred and eighty
 * suites had never been in a position to see:
 *
 *   - @cloudflare/puppeteer imports node:buffer and no compatibility flag was
 *     set, so turning on Browser Rendering later would have refused for ever
 *     with a message blaming npm;
 *   - with no secrets set - the state of every first deploy - signup wrote the
 *     account, incremented the counters, and THEN failed to sign a token,
 *     answering 500. The address was spent on an account nobody could sign
 *     into, and trying again said "account exists".
 *
 * Neither is exotic. Both are what this Worker does on the day it is first
 * deployed. So this runs it the way Cloudflare will: `wrangler dev --local`
 * puts the code in workerd with a real KV and a REAL Durable Object, and the
 * checks below are the ones a fake cannot answer - concurrency, ordering, and
 * what an unconfigured deployment does.
 *
 * AND WHAT IT STILL CANNOT SEE, which is worth knowing before trusting it.
 * `wrangler dev --local` is workerd, but it is not the deployed runtime, and it
 * does not enforce everything the deployed one does. The section below performs
 * a real sign-up and asserts a 200; it passed every run for the life of the
 * project while the deployed Worker refused every sign-up, because
 * PBKDF2_ITERATIONS was 210000 and the production runtime caps PBKDF2 at
 * 100000. Local ran it happily. So "it works in workerd" is a weaker claim than
 * it sounds, and platform limits have to be checked against the documentation
 * as well - which is what tests/worker/the-runtime-refuses-what-this-asks-for
 * does.
 *
 * It SKIPS rather than fails when wrangler cannot start (no workerd binary, no
 * network on a fresh install). A gate that goes red for a reason that is not
 * the code teaches people to ignore it - the same rule audit-deps.mjs follows.
 */
import { spawn } from 'child_process';
import { existsSync, writeFileSync, rmSync, readFileSync } from 'fs';
import { join } from 'path';

const ROOT = process.cwd();
const PORT = 8877;
const B = `http://127.0.0.1:${PORT}`;
const WRANGLER = join(ROOT, 'node_modules', '.bin', 'wrangler');
const PW = 'A-real-Passw0rd!';

/* The proxy in some sandboxes swallows loopback requests. */
for (const k of ['HTTP_PROXY', 'HTTPS_PROXY', 'http_proxy', 'https_proxy']) delete process.env[k];
process.env.NO_PROXY = '*';
process.env.no_proxy = '*';

let failures = 0;
let checks = 0;
const ok = (cond, label, detail) => {
  checks++;
  if (cond) { console.log(`  \x1b[32m✓\x1b[0m ${label}`); return; }
  failures++;
  console.log(`  \x1b[31m✗\x1b[0m ${label}`);
  if (detail !== undefined) console.log(`      got: ${JSON.stringify(detail)}`);
};
const section = (s) => console.log(`\n\x1b[1m${s}\x1b[0m`);

/* A throwaway secret file so the configured run can sign tokens. Removed
   afterwards, and .gitignore refuses to track it either way. */
const DEV_VARS = join(ROOT, '.dev.vars');
const HAD_DEV_VARS = existsSync(DEV_VARS);
const SAVED = HAD_DEV_VARS ? readFileSync(DEV_VARS, 'utf8') : null;
const THROWAWAY = [
  'JWT_SECRET=smoke-test-only-not-a-real-secret-000000000000',
  'ADMIN_TOKEN=smoke-test-only-admin-token',
  'OWNER_EMAIL=owner@smoke.test',
  `APP_URL=${B}`,
].join('\n') + '\n';

function restoreDevVars() {
  try {
    if (HAD_DEV_VARS) writeFileSync(DEV_VARS, SAVED);
    else rmSync(DEV_VARS, { force: true });
  } catch (e) {}
}

let child = null;
function stopWorker() {
  if (child) { try { child.kill('SIGTERM'); } catch (e) {} child = null; }
}

/* Start wrangler and wait for it to say it is listening. Resolves false if it
   never gets there, so the caller can skip instead of hanging. */
/* What wrangler and workerd last said - printed when the run cannot finish,
   because a dropped connection has a cause only the runtime can name. */
let _wlog = '';
function startWorker(withSecrets) {
  return new Promise((resolve) => {
    if (withSecrets) writeFileSync(DEV_VARS, THROWAWAY);
    else rmSync(DEV_VARS, { force: true });
    rmSync(join(ROOT, '.wrangler', 'state'), { recursive: true, force: true });

    child = spawn(WRANGLER, ['dev', '--local', '--port', String(PORT),
                             '--inspector-port', String(PORT + 1000)],
                  { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    const done = (v) => { clearTimeout(timer); resolve(v); };
    const timer = setTimeout(() => done(false), 90000);
    const watch = (buf) => {
      out += String(buf); _wlog = (_wlog + String(buf)).slice(-20000);
      if (/Ready on http/.test(out)) done(true);
    };
    child.stdout.on('data', watch);
    child.stderr.on('data', watch);
    child.on('error', () => done(false));
    child.on('exit', () => done(/Ready on http/.test(out)));
  });
}

/* A DROPPED CONNECTION IS NOT AN ANSWER FROM THE WORKER.

   CI run 679 went red here with `The real-runtime smoke test could not
   complete: fetch failed`, on a commit whose 401 suites had all passed and
   which had passed this same stage locally in 17.6s. The section it died in
   fires EIGHT signups for one address simultaneously, on purpose - and each
   one makes the Worker hash a password, which is deliberately expensive. On a
   two-core runner one of those eight lost its socket before workerd answered.

   `fetch` rejects for two completely different reasons and this script treated
   them as one: the Worker gave a verdict AMV disagrees with, or the request
   never reached it. Only the first is evidence about the product. The second
   was reported in the same words, so a green product read as a broken one, and
   the message named neither the request nor the reason.

   Retried, briefly, and only for a transport failure - an HTTP error is an
   answer and is passed straight through. If it still cannot connect after
   three tries the throw NAMES the request, so the next person reads "POST
   /auth/signup did not reach the Worker" instead of "fetch failed". */
/* Five, over about four seconds (Nov 29): after the sign-in burst - now the
   ceiling plus fifteen, 135 hashes at once - a busy gate machine once lost the
   very next request three times inside a second while the runtime caught up;
   the same run alone passes every time. Still a transport failure only. */
/* Eight, backing off to about forty seconds in all (Nov 30): twice in four gate
   runs the health check answered after the burst and then eight sign-ups at
   once - eight more hashes behind the 135 - all failed to connect inside the
   old second and a half. The run alone never does. Still only a request that
   got NO answer is sent again; any status, refusals included, is the verdict.
   A retried sign-up whose first try did land is answered "exists", so the
   dead-heat count of one winner still holds. */
const TRANSPORT_TRIES = 8;
const send = async (label, url, init) => {
  let last;
  for (let i = 0; i < TRANSPORT_TRIES; i++) {
    try {
      const r = await fetch(url, init);
      let j = {};
      try { j = await r.json(); } catch (e) {}
      return { status: r.status, body: j, headers: r.headers };
    } catch (e) {
      last = e; if (process.env.SMOKE_DEBUG) console.log("  transport:", label, e && e.cause && (e.cause.code || e.cause.message));
      /* Backing off rather than hammering: the cause is the runtime being
         busy, and an immediate retry is the same request into the same jam. */
      await new Promise(r => setTimeout(r, Math.min(10000, 500 * 2 ** i)));
    }
  }
  throw new Error(`${label} never reached the Worker after ${TRANSPORT_TRIES} tries `
    + `(${last && last.message}). That is the connection failing, not a verdict from AMV.`);
};
const post = (path, body, headers = {}) =>
  send('POST ' + path, B + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '13.0.0.1', ...headers },
    body: JSON.stringify(body || {}),
  });
const get = (path, headers = {}) => send('GET ' + path, B + path, { headers });

async function main() {
  if (!existsSync(WRANGLER)) {
    console.log('SKIP  wrangler is not installed, so the real runtime was not exercised.');
    return 0;
  }

  /* ── 1. The state every first deploy is in: no secrets ───────────────── */
  console.log('Starting the Worker in workerd with NO secrets…');
  if (!(await startWorker(false))) {
    stopWorker();
    console.log('SKIP  wrangler could not start, so the real runtime was not exercised.');
    return 0;
  }

  section('An unconfigured deployment refuses before it writes');
  {
    const r = await post('/auth/signup', { email: 'first@smoke.test', name: 'F', password: PW });
    ok(r.status === 503, 'signup is refused with 503, not 500', r.status);
    ok(r.body.code === 'not_configured', 'as unfinished setup rather than a crash', r.body);
    ok(r.body.missing === 'JWT_SECRET', 'naming what is missing', r.body.missing);

    /* The half that matters: nothing was written on the way to refusing, so a
       second attempt is not told the address is taken. */
    const again = await post('/auth/signup', { email: 'first@smoke.test', name: 'F', password: PW });
    ok(again.status === 503, 'and a second attempt gets the same answer', again.status);
    ok(!/exists/i.test(JSON.stringify(again.body)),
       'never "account exists", which would spend the address on nothing', again.body);
  }
  stopWorker();

  /* ── 2. A configured deployment, under real concurrency ──────────────── */
  console.log('\nRestarting with secrets set…');
  if (!(await startWorker(true))) {
    stopWorker();
    console.log('SKIP  wrangler could not restart, so the rest was not exercised.');
    return 0;
  }

  section('A real Durable Object holds the ceiling under real concurrency');
  {
    /* IS THE COUNTER EVEN ANSWERING? ASK BEFORE DRAWING A CONCLUSION.

       This check failed in CI with forty-five attempts hashed and none
       refused, and the honest reading of that was not "the ceiling is broken".
       The Durable Object call had failed, and the sign-in limiter fails OPEN
       on purpose when its counter cannot be reached - turning a storage blip
       into "nobody can sign in" is a worse outcome, and that decision is
       written down beside the code. So the burst proved nothing either way,
       and the check was red about a subject it had not tested.

       /crew/popular is the probe because it is the one route that REFUSES on
       an unreachable counter instead of failing open - it has no daily cap, so
       the rate check is the only thing standing between it and a flood, and it
       answers 503 rather than pretending. That makes it a truthful readout of
       whether the counter works here. It also warms the Durable Object, which
       is worth doing before firing forty-five requests at a cold one. */
    const probe = await get('/crew/popular', { 'CF-Connecting-IP': '14.0.0.9' });
    const counterWorks = probe.status !== 503;

    /* Fired together, so the counter has to serialise them itself. This is the
       whole reason a Durable Object is in this design, and it is the one thing
       a hand-written double cannot demonstrate: the fake serialises because
       JavaScript does, not because the design is right. */
    /* NOT ACROSS A MINUTE BOUNDARY. The ceiling counts in clock minutes, so a
       burst that starts at :59 lands in two windows of under thirty each and
       none is refused - which is what CI once reported as forty-five hashed
       and none refused, with the counter answering throughout. That is the
       documented edge of a fixed window (at most twice the cap across one
       boundary, still bounded), not the concurrency this section is about, so
       the burst waits for the start of a fresh minute rather than gambling on
       where in one it lands. */
    const intoMinute = Date.now() % 60000;
    if (intoMinute > 40000) await new Promise(r => setTimeout(r, 60000 - intoMinute + 1000));
    /* The ceiling is read from the Worker's own source (LOGIN_PER_ADDR,
       sized Nov 29 for a school behind one address), so this check cannot
       drift from it again; fifteen past it must be refused. */
    const capM = /const LOGIN_PER_ADDR = \{ perMin: (\d+)/.exec(readFileSync(new URL('./amv-backend.js', import.meta.url), 'utf8'));
    const CAP = capM ? +capM[1] : 30;
    const burst = await Promise.all(Array.from({ length: CAP + 15 }, (_, i) =>
      post('/auth/login', { email: `ghost${i}@smoke.test`, password: 'Not-the-Passw0rd!' },
           { 'CF-Connecting-IP': '14.0.0.1' })));
    const hashed = burst.filter(r => r.status === 401).length;
    const refused = burst.filter(r => r.status === 429).length;
    if (counterWorks) {
      ok(capM && hashed <= CAP, 'no more sign-in attempts reach the hashing than the cap allows', { hashed, cap: CAP });
      ok(refused > 0, 'and the rest are refused', refused);
    } else {
      /* Not passed off as a success. The one thing that CAN be asserted with a
         dead counter is that the deliberate fail-open is what happened, rather
         than some third behaviour nobody chose. */
      console.log('  ! the counter is unreachable in this environment, so the ceiling could not be tested');
      console.log('    (sign-in fails open by design when that happens - see the note beside the limiter)');
      ok(refused === 0,
         'with no counter, sign-in fails open as documented rather than half-refusing', refused);
    }

    const other = await post('/auth/login', { email: 'nobody@smoke.test', password: 'x' },
                             { 'CF-Connecting-IP': '15.0.0.1' });
    ok(other.status !== 429, 'while a different source is unaffected', other.status);
  }
  /* A FRESH RUNTIME AFTER THE BURST (Nov 30). Waiting was not enough: caught
     with the runtime's own output, wrangler's local proxy prints an ERROR with
     no message after absorbing the 135-hash burst, still answers /v1/health,
     and then drops every sign-up's connection for forty seconds and more - in
     one run in four, on this machine alone, not only under the gate's load.
     That is the local tool, not AMV: the burst's own checks pass every time.
     Every later section uses its own addresses and needs nothing the burst
     left behind, so the runtime is restarted here, cleanly, and they run on a
     fresh one - which is also what every request on the real platform meets. */
  stopWorker();
  if (!(await startWorker(true))) {
    stopWorker();
    console.log('SKIP  wrangler could not restart after the burst, so the rest was not exercised.');
    return 1;
  }

  section('Two signups for one address in a dead heat make one account');
  {
    const rs = await Promise.all(Array.from({ length: 8 }, () =>
      post('/auth/signup', { email: 'race@smoke.test', name: 'R', password: PW },
           { 'CF-Connecting-IP': '16.0.0.1' })));
    const won = rs.filter(r => r.status === 200).length;
    ok(won === 1, 'exactly one signup succeeds', won);
    ok(rs.some(r => r.status === 409 || r.status === 429), 'and the others are told why', rs.map(r => r.status));
  }

  section('A token is only as good as its signature');
  {
    const up = await post('/auth/signup', { email: 'tok@smoke.test', name: 'T', password: PW },
                          { 'CF-Connecting-IP': '17.0.0.1' });
    const tok = up.body.token;
    ok(up.status === 200 && !!tok, 'a real signup hands back a token', up.status);
    if (tok) {
      ok((await get('/v1/entitlement', { Authorization: 'Bearer ' + tok })).status === 200,
         'which works', true);
      ok((await get('/v1/entitlement', { Authorization: 'Bearer ' + tok.slice(0, -3) + 'AAA' })).status === 401,
         'a changed signature does not', true);
      const [h, p, sig] = tok.split('.');
      const payload = JSON.parse(Buffer.from(p, 'base64url').toString());
      payload.email = 'owner@smoke.test';
      const swapped = [h, Buffer.from(JSON.stringify(payload)).toString('base64url'), sig].join('.');
      ok((await get('/v1/entitlement', { Authorization: 'Bearer ' + swapped })).status === 401,
         'nor a payload rewritten to somebody else', true);
      const none = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
      ok((await get('/v1/entitlement', { Authorization: 'Bearer ' + [none, p, ''].join('.') })).status === 401,
         'nor alg:none', true);
    }
  }

  section('A free account cannot publish a live site');
  {
    /* THE HEADLINE PAID FEATURE, CHECKED AGAINST THE REAL WORKER.

       deploySite had auth, a rate limit, a size cap and a per-user site cap -
       and no PLAN check. Any signed-up free account could publish and host 25
       live sites, while the pricing page sells one-click deploy as Elite and
       hosting several as Ultra. The reason to buy Elite was free, and the
       hosting was on the owner's bill.

       Checked here rather than against a mock on purpose. A plan gate that
       only holds in a stub is worth nothing - this is the same runtime
       Cloudflare will run, reached over HTTP with a real signed token. */
    const free = await post('/auth/signup', { email: 'freebie@smoke.test', name: 'F', password: PW },
                            { 'CF-Connecting-IP': '17.0.0.9' });
    const ftok = free.body.token;
    ok(free.status === 200 && !!ftok, 'a free account signs up', free.status);
    if (ftok) {
      const r = await post('/deploy', { html: '<h1>free hosting please</h1>', title: 'Freebie' },
                           { Authorization: 'Bearer ' + ftok });
      ok(r.status === 402, 'and is refused a live URL with 402, not given one', r.status);
      ok(r.body.code === 'plan_required',
         'with a code the interface can turn into an upgrade rather than an error', r.body.code);
      ok(r.body.minPlan === 'elite', 'naming the plan that includes it', r.body.minPlan);
      ok(!r.body.url, 'and no address comes back', r.body.url || '(none)');
    }
  }

  section('The operator screen is the operator s');
  {
    const owner = await post('/auth/signup', { email: 'owner@smoke.test', name: 'O', password: PW },
                             { 'CF-Connecting-IP': '18.0.0.1' });
    const nosy = await post('/auth/signup', { email: 'nosy@smoke.test', name: 'N', password: PW },
                            { 'CF-Connecting-IP': '18.0.0.2' });
    /* Build 16 audit SEC-08: the configured address is not enough on its own -
       somebody could have registered it before the operator did - so the
       owner's mailbox must be proved by a code from it. This run has no mail
       provider to deliver one, so what the real runtime can show is the
       refusal, with the code the console turns into "confirm your address".
       The proved owner reaching it is admin-security.test.mjs. */
    const unproved = await post('/admin/users', {}, { Authorization: 'Bearer ' + owner.body.token });
    ok(unproved.status === 403 && unproved.body.code === 'owner_unproved',
       'the configured owner, address not yet proved, is told to prove it', { status: unproved.status, code: unproved.body.code });
    ok((await post('/admin/users', {}, { Authorization: 'Bearer ' + nosy.body.token })).status === 403,
       'and a signed-in stranger does not', true);
    ok((await post('/admin/users', {}, { Authorization: 'Bearer smoke-test-only-admin-token' })).status === 401,
       'nor does the admin token, which is a different credential on purpose', true);
  }

  section('The rules that apply to every route apply on the real router');
  {
    const g = await fetch(B + '/auth/login', { method: 'GET' });
    ok(g.status === 405, 'a write route refuses GET', g.status);
    ok(/POST/.test(g.headers.get('Allow') || ''), 'and says what it does accept', g.headers.get('Allow'));

    const big = JSON.stringify({ email: 'a@b.c', password: 'x'.repeat(2 * 1024 * 1024) });
    const r = await fetch(B + '/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: big,
    });
    ok(r.status === 413, 'a body over the ceiling is refused', r.status);

    const opts = await fetch(B + '/auth/login', { method: 'OPTIONS' });
    for (const h of ['strict-transport-security', 'x-content-type-options', 'x-frame-options', 'referrer-policy']) {
      ok(!!opts.headers.get(h), `${h} is on the response`, opts.headers.get(h));
    }
  }

  section('The server answers at the site s own address, under /api');
  {
    /* APP_URL is this server here, so /api is the mount. The rewrapped request
       must carry its body through the real runtime, not only through Node. */
    const cfg = await get('/api/v1/public-config');
    ok(cfg.status === 200, 'public config answers at /api/v1/public-config', cfg.status);
    const up = await post('/api/auth/signup', { email: 'mount@smoke.test', name: 'M', password: PW },
                          { 'CF-Connecting-IP': '21.0.0.1' });
    ok(up.status === 200 && !!up.body.refreshToken, 'a signup through the mount reads its body', up.status);
    if (up.body.refreshToken) {
      const r = await post('/api/auth/refresh', { refreshToken: up.body.refreshToken }, { 'CF-Connecting-IP': '21.0.0.2' });
      ok(r.status === 200 && !!r.body.token, 'and a renewal through it works', r.status);
    }
  }

  section('One account s export is one account s');
  {
    const a = await post('/auth/signup', { email: 'idor-a@smoke.test', name: 'A', password: PW },
                         { 'CF-Connecting-IP': '19.0.0.1' });
    await post('/auth/signup', { email: 'idor-b@smoke.test', name: 'B', password: PW },
               { 'CF-Connecting-IP': '19.0.0.2' });
    const mine = await get('/v1/account/export', { Authorization: 'Bearer ' + a.body.token });
    ok(mine.status === 200, 'an account can export its own data', mine.status);
    ok(!/idor-b@smoke\.test/.test(JSON.stringify(mine.body)),
       'and the file says nothing about anybody else', true);
  }

  stopWorker();
  return failures;
}

let code = 0;
try {
  code = await main();
} catch (e) {
  console.log(`\n\x1b[31mThe real-runtime smoke test could not complete:\x1b[0m ${e.message}`);
  if (_wlog) {
    /* The error wrangler prints spans many lines and comes BEFORE the requests
       it then logs, so the block around it is shown, not only the tail. */
    const L = _wlog.split("\n").filter(l => l.trim() && !/POST \/auth\/login 401/.test(l));
    const at = L.findIndex(l => /ERROR/.test(l));
    console.log("\nThe runtime last said:\n" + (at >= 0 ? L.slice(Math.max(0, at - 5), at + 40) : L.slice(-25)).join("\n"));
  }
  code = 1;
} finally {
  stopWorker();
  restoreDevVars();
  rmSync(join(ROOT, '.wrangler', 'state'), { recursive: true, force: true });
}

if (code === 0 && checks === 0) {
  /* Not "0 checks passed", which is a green line for having done nothing.
     The SKIP above already said why; this must not talk over it. */
  console.log('\n\x1b[33mNothing was checked against the real runtime.\x1b[0m');
} else if (code === 0) {
  console.log(`\n\x1b[32m${checks} checks passed against the real runtime.\x1b[0m`);
} else {
  console.log(`\n\x1b[31m${code} check(s) FAILED against the real runtime.\x1b[0m`);
}
process.exit(code === 0 ? 0 : 1);
