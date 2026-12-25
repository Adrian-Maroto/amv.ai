/* THE REAL WORKER, BEHIND A REAL BROWSER.

   Every other e2e file stubs the network. That is the right thing for testing
   one screen's behaviour, and it is exactly why three separate shipping
   defects survived a suite of eighty files: a stub answers what the test
   expects, so it can only ever confirm what somebody already thought to check.
   The API base living in one person's localStorage, the Google client id doing
   the same, and the captcha site key having no route to the browser at all
   were all invisible to every stub in the repository, because a stub does not
   care whether the app knows where its backend is.

   So this runs amv-backend.js itself - the same file wrangler deploys - and
   points a real Chromium at it through page.route. Requests go out of the page
   as real cross-origin fetches with real CORS, real Authorization headers, and
   real JSON, and come back from the real handlers over an in-memory KV.

   What it does NOT fake: routing, auth, token issuing and verification, rate
   limits, entitlements, webhooks, the quota counters. What it still has to
   fake is anything genuinely outside the system - Stripe's API, the model
   endpoint, an email provider - and each of those is a named, inspectable stub
   so a test can say what the outside world did and assert on what AMV then
   believed. */
import { readFileSync, writeFileSync, mkdirSync, unlinkSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { LAUNCH, BROWSER, ENGINE, armGeom, cookiesForEngine, fetchedAhead, forEngine, noWorker, threw } from './harness.mjs';
import { createServer } from 'http';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/* A workers.dev host, because index.html's CSP allows connect-src to
   https://*.workers.dev and nothing else would reach the page's own rules.
   Testing against an origin the shipped CSP forbids would prove nothing about
   the shipped artifact. */
export const BACKEND = 'https://amv-e2e.workers.dev';

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
                '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
                '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

/* An in-memory KV with the surface the worker actually uses. TTLs are ignored:
   no test here runs long enough for one to matter, and pretending to honour
   them would be a second implementation to get wrong. */
export function makeKV() {
  const m = new Map(), md = new Map();
  return {
    _map: m,
    async get(k) { return m.has(k) ? m.get(k) : null; },
    async put(k, v, o) { m.set(k, v); if (o && o.metadata) md.set(k, o.metadata); else md.delete(k); },
    async delete(k) { m.delete(k); md.delete(k); },
    /* As the real store lists (Nov 22): keys in byte order, at most 1,000 a
       page (and never more than `limit`), with a cursor and list_complete
       false while more remain. This used to cut the list at `limit` and still
       say list_complete:true, so code that pages was never shown a second
       page here, and code that does not page could never be caught. */
    async list({ prefix, limit, cursor } = {}) {
      /* The cursor resumes AFTER the last key returned, not at a position, so
         deleting what a page returned does not make the next page skip keys
         (a position-counting cursor did exactly that). */
      const after = cursor ? Buffer.from(String(cursor), 'base64url').toString('utf8') : null;
      const all = [...m.keys()].filter(k => (!prefix || k.startsWith(prefix)) && (after === null || k > after)).sort();
      const n = Math.max(1, Math.min(1000, limit || 1000));
      const keys = all.slice(0, n).map(name => md.has(name) ? { name, metadata: md.get(name) } : { name });
      return all.length > n ? { keys, list_complete: false, cursor: Buffer.from(keys[keys.length - 1].name, 'utf8').toString('base64url') } : { keys, list_complete: true };
    },
  };
}

/* Everything the deployment is configured with. A test overrides exactly the
   secrets its case is about, so "what happens with no email provider" and
   "what happens with one" are two lines apart. */
export function makeEnv(extra = {}) {
  return Object.assign({
    AMV_KV: makeKV(),
    JWT_SECRET: 'test-jwt-secret-not-a-real-one',
    APP_URL: 'http://localhost',
    ADMIN_TOKEN: 'test-admin-token',
  }, extra);
}

/* Outbound calls the worker makes to the world: Stripe, the model endpoint, an
   email provider. Recorded and answered here so a test can state what the
   outside did and then assert on what AMV concluded from it. */
export function makeOutbound() {
  const calls = [];
  const handlers = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url && url.url ? url.url : url);
    calls.push({ url: u, method: (opts.method || 'GET'), body: String(opts.body || '') });
    for (const h of handlers) {
      if (h.match.test(u)) return h.reply(u, opts);
    }
    /* Loud rather than a silent empty 200. An unanticipated outbound call is
       either a route this harness has not been taught, or the worker reaching
       somewhere it should not - both worth seeing. */
    return new Response(JSON.stringify({ error: 'no stub for ' + u }), { status: 599 });
  };
  return {
    calls,
    /* on(/stripe\.com/, () => ({...})) - the reply may be a plain object
       (wrapped as 200 JSON) or a Response.

       Handlers are tried in REGISTRATION order and the first match wins, so a
       file reads top to bottom: the specific route first, a catch-all last.
       This used to try them newest-first, which silently made a catch-all
       registered at the bottom shadow every specific handler above it - the
       checkout stub returned the catch-all's empty body and the failure looked
       like the Worker mishandling Stripe. */
    on(match, reply) {
      handlers.push({ match, reply: async (u, opts) => {
        const r = await reply(u, opts);
        return r instanceof Response ? r : new Response(JSON.stringify(r), {
          status: 200, headers: { 'Content-Type': 'application/json' } });
      } });
      return this;
    },
    /* THE SAME URL ANSWERING DIFFERENTLY LATER IN A FILE.

       Handlers are tried in registration order and the first match wins, which
       is what makes a file readable top to bottom. It also means a section that
       needs the outside world to answer differently - the same endpoint, now
       refusing - cannot say so: its handler is registered last and is shadowed
       by the one above it, so the test silently exercises the happy path again
       and passes for the wrong reason.

       onFirst puts it at the front. Use it when a later section is deliberately
       changing what the world does, and keep on() for the ordinary case. */
    onFirst(match, reply) {
      handlers.unshift({ match, reply: async (u, opts) => {
        const r = await reply(u, opts);
        return r instanceof Response ? r : new Response(JSON.stringify(r), {
          status: 200, headers: { 'Content-Type': 'application/json' } });
      } });
      return this;
    },
    sentTo(re) { return calls.filter(c => re.test(c.url)); },
    restore() { globalThis.fetch = real; },
  };
}

/* Serve the built artifact with a chosen backend address in the meta tag, so a
   case can be a first-time visitor with nothing in storage - which is the only
   session that resembles a customer's. */
export async function serveArtifact(port, apiBase) {
  const server = createServer((req, res) => {
    const rel = decodeURIComponent((req.url || '/').split('?')[0]);
    const file = rel === '/' ? 'index.html' : rel.replace(/^\/+/, '');
    /* The country files are published under public/ only (build.mjs), as the
       host serves them - the same mapping serveApp in harness.mjs makes. */
    const abs = /^(countries|fonts)\//.test(file) ? join(ROOT, 'public', file) : join(ROOT, file);
    if (!abs.startsWith(ROOT) || !/\.[a-z0-9]+$/i.test(file)) { res.writeHead(404); res.end(); return; }
    let body;
    try { body = readFileSync(abs); } catch (e) { res.writeHead(404); res.end(); return; }
    if (file === 'index.html') {
      body = Buffer.from(String(body).replace(
        /<meta name="amv-api-base" content="[^"]*">/,
        `<meta name="amv-api-base" content="${typeof apiBase === 'function' ? apiBase() : apiBase}">`));
      body = forEngine(body);
    }
    res.writeHead(200, { 'Content-Type': TYPES[file.slice(file.lastIndexOf('.'))] || 'application/octet-stream' });
    res.end(body);
  });
  /* THE KERNEL PICKS IT, because it is the only thing that knows what is free.

     Every caller hand-picked a distinct number - 9160, 9163, 9169, 9175, 9181,
     9191, 9201, 9237 - and that works exactly as long as nobody reuses one. The
     failure when somebody does is EADDRINUSE from inside a suite, which reads
     as the code being broken rather than the machine being busy, and it only
     appears under the parallel runner. `serveApp` in harness.mjs was moved off
     fixed ports for this reason; this file was left behind.

     `listen(0)` asks for a port that is free right now, so the numbers the
     callers pass are honoured as a hint and ignored when they collide. */
  await new Promise((res, rej) => {
    server.once('error', (e) => {
      if (e && e.code === 'EADDRINUSE') { server.listen(0, res); return; }
      rej(e);
    });
    server.listen(port, res);
  });
  return server;
}

/* Boot a browser whose backend IS the worker module.

   Returns the env so a test can read what really landed in storage - the
   entitlement record, the audit trail, the account - rather than inferring it
   from what a screen says. Asserting on both sides is the point: the defects
   this exists to catch are precisely the ones where the screen and the server
   disagree. */
export async function bootLive(opts = {}) {
  const wanted = opts.port || 0;
  const env = opts.env || makeEnv();
  const outbound = opts.outbound || makeOutbound();
  /* IN WEBKIT, THE SERVER ANSWERS ON THE PAGE'S OWN SITE, AS IN PRODUCTION.

     Production serves the API at amv.homes/api - mounted by host, so its
     cookies are first party, because Safari treats a cookie from another
     site as a third party's (LESSONS 550). These suites put the server on
     *.workers.dev instead, a different site from the localhost page, and
     WebKit applies exactly that rule to it: sign-ups never completed and
     the WebKit lane measured the test's address, not AMV. So for WebKit the
     page's server is http://localhost:<port>/api, routed to the same Worker,
     with APP_URL set to that origin so the Worker mounts it the way the real
     deployment does. Chromium keeps the cross-site address the gate was
     written against; opts.sameSite chooses explicitly. */
  const sameSite = opts.apiBase === undefined && (opts.sameSite !== undefined ? !!opts.sameSite : process.env.AMV_SAME_SITE ? process.env.AMV_SAME_SITE === '1' : ENGINE === 'webkit');
  let apiBase = opts.apiBase === undefined ? BACKEND : opts.apiBase;

  const worker = (await import(join(ROOT, 'amv-backend.js') + '?live=' + Date.now())).default;
  const server = await serveArtifact(wanted, () => apiBase);
  /* Whatever it actually got, which is not always what was asked for. */
  const port = server.address().port;
  /* And the deployment's own address follows it. Two suites name
     http://localhost:9201 as APP_URL; when the parallel runner starts both,
     one is moved to another port above, and every link its Worker builds -
     checkout returns, emailed links - would point into the OTHER suite's
     server. That is a failure that reads as the product being broken. */
  if (wanted && port !== wanted && String(env.APP_URL || '') === 'http://localhost:' + wanted) env.APP_URL = 'http://localhost:' + port;
  const SITE = 'http://localhost:' + port;
  /* Only where the deployment's address is the page's own, as in production:
     a suite that configures APP_URL elsewhere on purpose keeps it, and keeps
     the cross-site server. */
  const appUrl = String(env.APP_URL || '').replace(/\/$/, '');
  const mounted = sameSite && (!appUrl || appUrl === 'http://localhost' || appUrl === SITE);
  if (mounted) { apiBase = SITE + '/api'; env.APP_URL = SITE; }
  const browser = await BROWSER.launch(LAUNCH);
  /* Outside Chromium the page's service worker is blocked. A request from a
     page a service worker controls is not seen by Playwright's routes in
     WebKit (Playwright's own advice is to block service workers when routing),
     so every request to the server went to the real network and only one of
     thirty live suites ever passed there. Chromium keeps it, and so does a
     suite about the service worker itself. */
  const NO_SW = noWorker(opts);
  const context = await browser.newContext({ viewport: opts.viewport || { width: 1280, height: 900 }, ...NO_SW });
  /* Armed on the CONTEXT rather than the page, so every page this context makes
     carries the subpixel-tolerant comparators. See armGeom in harness.mjs for
     why comparing a rect against a whole number needs half a pixel of slack. */
  await armGeom(context);

  const errors = [];
  const served = [];
  const pending = [];

  const toWorker = async (route) => {
    const req = route.request();
    const url = req.url();
    let body = null;
    /* Bytes, not a string: postData() decodes the body as text, which turns
       an uploaded recording or file into something else on the way through,
       and a binary test would then pass or fail for the wrong reason. */
    try { body = req.postDataBuffer(); } catch (e) {}
    /* The length a browser declares with every body. Playwright's headers
       leave it out, and the Worker refuses an oversized request on exactly
       that header - so without it, no suite here ever met the 1MB bound that
       real browsers were meeting on every photo (LESSONS 617). */
    const withLength = (h, b) => (b && b.length != null) ? Object.assign({}, h, { 'content-length': String(b.length) }) : h;
    const wreq = new Request(url, {
      method: req.method(),
      headers: withLength(req.headers(), body),
      body: (req.method() === 'GET' || req.method() === 'HEAD') ? undefined : body,
    });
    let res;
    try {
      res = await worker.fetch(wreq, env, { waitUntil: (p) => { pending.push(Promise.resolve(p).catch(() => {})); },
                                            passThroughOnException() {} });
    } catch (e) {
      served.push({ url, status: 500, threw: String(e && e.message) });
      await route.fulfill({ status: 500, contentType: 'application/json',
                            body: JSON.stringify({ error: 'worker threw: ' + String(e && e.message) }) });
      return;
    }
    const text = Buffer.from(await res.arrayBuffer());
    const headers = {};
    res.headers.forEach((v, k) => { headers[k] = k === 'set-cookie' ? cookiesForEngine([v])[0] : v; });
    /* The path the Worker serves, without the /api mount, so a suite reads
       the same route names whichever address the page used. */
    const u0 = new URL(url);
    const path = mounted && u0.origin === SITE && u0.pathname.startsWith('/api/') ? u0.pathname.slice(4) : u0.pathname;
    served.push({ url, status: res.status, path });
    await route.fulfill({ status: res.status, headers, body: text });
  };
  await context.route(BACKEND + '/**', toWorker);
  if (mounted) await context.route(SITE + '/api/**', toWorker);
  /* The page is opened AFTER the routes. Chromium applies a context's routes
     to a page that already exists; WebKit does not, so every request a WebKit
     page made went to the real network (or, through /api, to the static
     server's 404) and no sign-up could ever complete. */
  const page = await context.newPage();
  page.on('pageerror', threw(errors));

  await page.goto(`http://localhost:${port}`, { waitUntil: 'load' });
  /* CI has twice lost a live suite's page to a navigation in the middle of a
     chat turn ("Execution context was destroyed"), in two different suites,
     with nothing to say where it went. Every later navigation of the main
     frame is printed, so the next one names itself. */
  page.on('framenavigated', (f) => { if (f === page.mainFrame()) console.error('[navigated] ' + f.url()); });
  /* A third time (Nov 28), with no line printed: the evaluate that lost its
     page threw, the suite exited, and the navigation event never got its
     turn. The REQUEST for a new document arrives first, so it is printed
     too - with the frame's address it is leaving. */
  page.on('request', (r) => { try { if (r.isNavigationRequest() && r.frame() === page.mainFrame()) console.error('[navigating] ' + r.url() + ' (from ' + page.url() + ')'); } catch (e) {} });
  await page.waitForTimeout(700);
  await fetchedAhead(page);
  /* The cookie banner covers the sign-up button on a narrow viewport, and
     every case here is about somebody getting to that button. */
  await page.evaluate(() => {
    try { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); } catch (e) {}
  });

  return {
    page, context, browser, env, outbound, served, errors, worker, port,
    /* The server address the page was given - BACKEND, or the site's own
       /api where the server is mounted there (WebKit). */
    apiBase,
    /* Requests the page really made to the backend, so a case can assert that
       something was ASKED as well as that the screen changed. */
    hit(re) { return served.filter(s => re.test(s.path || s.url)); },
    /* Anything the worker deferred with ctx.waitUntil - audit writes, counters.
       Awaiting them is how a test reads state the request did not block on. */
    async settle() { await Promise.all(pending.splice(0)); await page.waitForTimeout(60); },
    /* A SECOND device for the same person: a new context, so nothing at all is
       shared with the first except the server. The place a locally-granted
       plan stops being a plan. */
    async otherDevice() {
      const c2 = await browser.newContext({ ...NO_SW });
      const toWorker2 = async (route) => {
        const req = route.request();
        let b = null; try { b = req.postDataBuffer(); } catch (e) {}
        const wr = new Request(req.url(), { method: req.method(), headers: (b && b.length != null) ? Object.assign({}, req.headers(), { 'content-length': String(b.length) }) : req.headers(),
          body: (req.method() === 'GET' || req.method() === 'HEAD') ? undefined : b });
        const rs = await worker.fetch(wr, env, { waitUntil: (p) => { pending.push(Promise.resolve(p).catch(() => {})); },
                                                 passThroughOnException() {} });
        const t = Buffer.from(await rs.arrayBuffer());
        const h = {}; rs.headers.forEach((v, k) => { h[k] = k === 'set-cookie' ? cookiesForEngine([v])[0] : v; });
        await route.fulfill({ status: rs.status, headers: h, body: t });
      };
      await c2.route(BACKEND + '/**', toWorker2);
      if (mounted) await c2.route(SITE + '/api/**', toWorker2);
      await armGeom(c2);
      const p2 = await c2.newPage();
      await p2.goto(`http://localhost:${port}`, { waitUntil: 'load' });
      await p2.waitForTimeout(600);
      await fetchedAhead(p2);
      await p2.evaluate(() => {
        try { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); } catch (e) {}
      });
      return { page: p2, context: c2 };
    },
    async close() {
      try { outbound.restore(); } catch (e) {}
      try { await browser.close(); } catch (e) {}
      try { server.close(); } catch (e) {}
    },
  };
}

/* The Worker's own record layer, for a suite that puts a record in place the
   way the Worker would. A kind under the revision authority (auto, agents,
   approvals, ... - REV_USER_KINDS) is read only through its committed
   revision, so a bare AMV_KV.put of one is a record the Worker reports as
   unreadable: the suite would be testing a store nothing can write. Same
   source, a second module instance; what the two share is the env. */
let _liveDB = null;
export async function liveDB() {
  if (_liveDB) return _liveDB;
  const dir = join(ROOT, 'tests/e2e/.build');
  mkdirSync(dir, { recursive: true });
  const h = join(dir, 'livedb.' + process.pid + '.harness.mjs');
  writeFileSync(h, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { DB };\n');
  try { _liveDB = (await import(h + '?t=' + Date.now())).DB; } finally { try { unlinkSync(h); } catch (e) {} }
  return _liveDB;
}
