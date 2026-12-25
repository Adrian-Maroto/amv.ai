/* THE WHOLE SITE ON ONE ADDRESS, as its host presents it: the page at `/`, the real Worker at `/api`.
   So the sign-in is a cookie the browser itself keeps and the page cannot read, and a refresh renews it
   the way it does for everybody. `bootLive` answers the server through the browser's interception, which
   never reaches the cookie jar: after a reload there, nobody is signed in.

     const L = await wholeSite();                 L.url, L.env, L.worker, L.outbound, L.browser
     await wholeSite({ counting: true })          with the server's own counting object (a write on an account needs it)
     const v = await L.visitor('kim@example.com') a browser of their own, signed up through the form:
                                                  v.page, v.ctx, v.errors, and
     v.all                                        what the server answered them: { path, status, page }
     await v.asked()                              only what the page they have open now asked itself: the one
                                                  before a refresh goes on asking until it is gone
     const g = v.gate(/^\/auth\/refresh/);        their requests that match wait here until g.open()
     v.down(/^\/v1\//)                            these fail as an unreachable server does; v.down(null) ends it
     await v.calm()                               until nothing is under way and nothing new is asked
     L.asking()                                   while the server asks somebody else: for which visitor */
import { createServer, request as httpRequest } from 'node:http';
import { fileURLToPath } from 'node:url';
import { AsyncLocalStorage } from 'node:async_hooks';
import { dirname, join } from 'node:path';
import { BROWSER, LAUNCH, cookiesForEngine, hear, pasteLikeAPerson } from './harness.mjs';
import { makeEnv, makeOutbound, serveArtifact } from './live-backend.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/* The server's own counting object (AMVCounter), one for each name, kept in memory: with it
   anything done once, or by one at a time, is really held to that. Without it the server
   counts in KV, where a suite can write the numbers it wants to begin from. */
function objects(AMVCounter) {
  const all = new Map(), of = (n) => { if (!all.has(n)) { const m = new Map(); all.set(n, new AMVCounter({ storage: { async get(k) { return m.has(k) ? structuredClone(m.get(k)) : undefined; }, async put(k, v) { m.set(k, structuredClone(v)); },
    async delete(k) { return m.delete(k); }, async deleteAll() { m.clear(); }, async list() { return new Map(m); }, async setAlarm() {}, async deleteAlarm() {} } }, {})); } return all.get(n); };
  return { idFromName: (n) => n, get: (n) => ({ fetch: (u, init) => of(n).fetch(new Request('https://object', init)) }) };
}
export async function wholeSite({ env: more = {}, country = 'US', counting = false } = {}) {
  const { default: worker, AMVCounter } = await import(join(ROOT, 'amv-backend.js'));
  const outbound = makeOutbound(); outbound.on(/^https:\/\/api\.resend\.com/, () => ({ id: 'e1' }));
  const asking = new AsyncLocalStorage(), people = new Map(), somebody = () => ({ all: [], busy: 0, gates: new Set(), off: null }), nobody = somebody(); let env, files;
  const front = createServer(async (req, res) => {
    if (!/^\/api(\/|$)/.test(req.url)) {
      const p = httpRequest({ host: '127.0.0.1', port: files.address().port, path: req.url, method: req.method, headers: req.headers }, r => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
      p.on('error', () => { res.writeHead(502); res.end(); }); req.pipe(p); return;
    }
    const chunks = []; for await (const c of req) chunks.push(c);
    const path = req.url.slice(4), one = { path: path.split('?')[0], status: 0, page: req.headers['x-page'] }, who = people.get(req.headers['x-visitor']) || nobody;
    const noted = () => { who.busy--; who.all.push(one); };
    for (const g of [...who.gates]) if (g.re.test(path)) { g.held++; await g.free; }
    who.busy++;
    if (who.off && who.off.test(path)) { noted(); req.socket.destroy(); return; }
    const headers = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (!/^x-(visitor|page)$/.test(k)) headers.set(k, Array.isArray(v) ? v.join(', ') : String(v));
    /* Everybody from an address of their own, as in life: one address may only sign up so often. */
    if (who.ip) headers.set('CF-Connecting-IP', who.ip);
    const q = new Request(url + req.url, { method: req.method, headers, body: /^(GET|HEAD)$/.test(req.method) ? undefined : Buffer.concat(chunks) });
    Object.defineProperty(q, 'cf', { value: { country } });
    let r; try { r = await asking.run(req.headers['x-visitor'], () => worker.fetch(q, env, { waitUntil(p) { Promise.resolve(p).catch(() => {}); }, passThroughOnException() {} })); }
    catch (e) { r = new Response(String(e && e.message), { status: 500 }); }
    one.status = r.status; noted();
    const out = {}; r.headers.forEach((v, k) => { if (k !== 'set-cookie') out[k] = v; });
    const cookies = r.headers.getSetCookie(); if (cookies.length) out['set-cookie'] = cookiesForEngine(cookies);
    res.writeHead(r.status, out);
    /* An answer of the engine's arrives as it is written; a page that stopped listening ends it. */
    if (!/event-stream/.test(out['content-type'] || '') || !r.body) { res.end(Buffer.from(await r.arrayBuffer())); return; }
    const words = r.body.getReader(); res.on('close', () => { words.cancel().catch(() => {}); });
    try { for (let c; !(c = await words.read()).done;) res.write(c.value); } catch (e) { /* ended by the page */ }
    res.end();
  });
  await new Promise(r => front.listen(0, r));
  const url = 'http://localhost:' + front.address().port;
  files = await serveArtifact(0, url + '/api');
  env = makeEnv({ APP_URL: url, ALLOWED_ORIGIN: url, ...(counting ? { AMV_COUNTER: objects(AMVCounter) } : {}), ...more });
  const browser = await BROWSER.launch(LAUNCH);
  return {
    url, env, worker, outbound, browser, asking: () => asking.getStore(),
    async visitor(email, { init, ...opts } = {}) {
      const who = Object.assign(somebody(), { ip: '66.7.' + (people.size >> 8) + '.' + (people.size % 250 + 1) }); people.set(email, who);
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, extraHTTPHeaders: { 'x-visitor': email }, ...opts }); if (init) await ctx.addInitScript(init); await pasteLikeAPerson(ctx); hear(ctx);
      /* Every question says which page it comes from. */
      await ctx.addInitScript(() => {
        const ask = window.fetch, api = location.origin + '/api/';
        window.fetch = function (to, how) {
          if (!new URL(to && to.url || to, location.href).href.startsWith(api)) return ask.call(window, to, how);
          const q = new Request(to, how); q.headers.set('x-page', String(performance.timeOrigin)); return ask.call(window, q);
        };
      });
      const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto(url + '/', { waitUntil: 'load' }); await signUp(page, email);
      return { email, ctx, page, errors, all: who.all,
        async asked() { const now = await page.evaluate(() => String(performance.timeOrigin)); return who.all.filter(a => a.page === now); },
        gate(re) { let open; const g = { re, held: 0, free: new Promise(r => { open = r; }), open() { who.gates.delete(g); open(); } }; who.gates.add(g); return g; },
        down(re) { who.off = re; },
        async calm(ms = 600) { let n = -1; while (n !== who.all.length || who.busy) { n = who.all.length; await page.waitForTimeout(ms); await page.evaluate(() => 0).catch(() => {}); } } };
    },
    async close() { for (const p of people.values()) for (const g of [...p.gates]) g.open(); outbound.restore(); await browser.close(); front.close(); files.close(); },
  };
}

/* Signs up through the form, as somebody does. */
export async function signUp(page, email = 'kim@example.com', name = 'Kim') {
  await page.waitForFunction(() => window._BUNDLE_READY && window.AMV_API, null, { timeout: 30000 });
  await page.evaluate(([email, name]) => {
    localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove();
    openAuth('signup');
    for (const [id, v] of [['a-name', name], ['a-email', email], ['a-pass', 'A-real-Passw0rd!']]) { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }
    document.getElementById('auth-submit').click();
  }, [email, name]);
  await page.waitForFunction((email) => AMV_API.token && S.user && S.user.email === email, email, { timeout: 30000 });
}
