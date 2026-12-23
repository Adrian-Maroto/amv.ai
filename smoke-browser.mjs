#!/usr/bin/env node
/* AMV'S OWN BROWSER, AGAINST A REAL ONE.
 *
 *   node smoke-browser.mjs
 *
 * AMV can open a website and read it, hand the browser to somebody at a
 * captcha, be taught a task by being shown it, and do that task again. Six
 * suites drove all of that with a stand-in for the browser, all green, and on
 * the day the browser was switched on NOTHING of it would have worked (found
 * Dec 23, while its library was being updated):
 *
 *   - the real binding answers "function" to any name asked of it, so AMV
 *     called a `launch` that is not there, and no browser ever started;
 *   - where a page is comes back as plain text, and AMV called .catch() on it,
 *     which ended every run at its first step, every lesson and every replay;
 *   - after reconnecting, the tabs come in no fixed order and at another size:
 *     one time in four somebody taking over looked at a blank page, and a tap
 *     landed beside its place;
 *   - a link that opens a new tab reached an address inside the network, which
 *     is the one thing the isolation is for;
 *   - and a box on a page ("Welcome!", "Are you sure?") stopped everything.
 *
 * A stand-in answers what its author expected. This asks the real thing.
 *
 * WHAT IS REAL: AMV's own server, as it is deployed, in workerd; the library
 * that is deployed with it; the browser binding; a Chrome; and a small shop
 * with a sign-in, on this machine.
 *
 * WHAT IS NOT: the engine is a stand-in here, so this shows that a page is read
 * and what the engine asks for is done, not how well a real one would decide.
 * One address is let through that AMV refuses anywhere else: the shop's own
 * (shop.localhost), in the copy this runs and nowhere else. Every other address
 * inside the network stays refused, and a second server there counts whoever
 * gets through. And a hosted browser may differ from this one in ways only the
 * first real run will show.
 *
 * It SKIPS, and says so, when no Chrome can be started here: the runtime fetches
 * one the first time.
 */
import { spawnSync } from 'child_process';
import { createServer } from 'http';
import { createRequire } from 'module';
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const ROOT = process.cwd();
const need = createRequire(join(ROOT, 'package.json'));
process.env.CI = process.env.CI || '1';   // the runtime starts its Chrome without a sandbox of its own only then, and a container has none to give

let failures = 0, checks = 0;
/* Each part has an account, a browser and a page of its own, so they run at the same time; what each found is
   printed together. */
const part = async (title, run) => {
  const lines = ['', `\x1b[1m${title}\x1b[0m`];
  await run((cond, label, detail) => {
    checks++;
    if (cond) { lines.push(`  \x1b[32m✓\x1b[0m ${label}`); return; }
    failures++;
    lines.push(`  \x1b[31m✗\x1b[0m ${label}`);
    if (detail !== undefined) lines.push(`      got: ${JSON.stringify(detail).slice(0, 700)}`);
  });
  return lines.join('\n');
};
const skip = (why) => { console.log('SKIP  ' + why); return 0; };

/* ── The shop, and what is inside the network ─────────────────────────────── */
const inside = []; let INSIDE = '';
const inner = createServer((q, s) => { inside.push(q.url); s.end('inside'); });
const PAGE = (t, b) => `<!doctype html><meta charset="utf-8"><title>${t}</title><style>body{margin:0;font:20px sans-serif}a,button,input{display:block;font-size:40px;margin:0}</style>${b}`;
const pages = {
  '/': (q) => PAGE('Corner shop', `<h1>Corner shop</h1><p>${/sid=in/.test(q.headers.cookie || '') ? 'Welcome back, Kim.' : 'You are not signed in.'}</p><img src="${INSIDE}/picture"><iframe src="${INSIDE}/frame"></iframe>`),
  '/robot': () => PAGE('One moment', '<button class="g-recaptcha" style="width:400px;height:80px" onclick="document.body.innerHTML=\'<p>Thank you. One new message: the shop is open on Monday.</p>\'">I am a person</button>'),
  '/signin': () => PAGE('Sign in', '<form action="/in" method="post"><input id="mail" name="mail" placeholder="Email"><input id="pw" name="pw" type="password" placeholder="Password"><button id="go">Sign in</button></form>'),
  '/corner': () => PAGE('Corner', '<button id="far" style="position:fixed;right:0;bottom:0;width:120px;height:60px" onclick="document.title=\'Pressed\';document.body.append(\' It was pressed.\')">Go</button>'),
  '/tab': () => PAGE('First', '<a href="/second" target="_blank">Open the second page</a>'),
  '/slow': () => PAGE('Before', '<a href="/late">Go on</a><a href="/late?tab" target="_blank">Go on in a tab</a><button onclick="fetch(\'/late\').then(() => { location.href = \'/late?in\' })">Sign in</button>'),
  '/late': () => PAGE('Late', '<button onclick="document.body.append(\' All done.\')">The last button</button>'),
  '/second': () => PAGE('Second', '<p>The second page.</p>'),
  '/trap': () => PAGE('Offer', `<a href="${INSIDE}/link" target="_blank">Open the offer</a>`),
  '/welcome': () => PAGE('Welcome', '<p>Before the box.</p><script>alert("Welcome!")</script><p>After the box.</p>'),
  '/age': () => PAGE('Wine', '<script>document.write(confirm("Are you over 18?") ? "<p>COME IN</p>" : "<p>Not today.</p>")</script>'),
  '/popup': () => PAGE('News', '<p>The news of the day.</p><script>window.open("/second")</script>'),
  '/delete': () => PAGE('Delete', '<button onclick="document.body.append(confirm(\'Really delete it?\') ? \' DELETED\' : \' Kept.\')">Delete</button>'),
};
const shop = createServer((q, s) => {
  if (q.url === '/in') { s.writeHead(303, { 'Set-Cookie': 'sid=in; Path=/; HttpOnly', Location: '/' }); s.end(); return; }
  const at = q.url.split('?')[0], p = pages[at];
  setTimeout(() => {   // a page that takes as long as an ordinary one does
    s.writeHead(p ? 200 : 404, { 'Content-Type': 'text/html', ...(at === '/' ? { 'Set-Cookie': 'seen=yes; Path=/' } : {}) });
    s.end(p ? p(q) : '');
  }, at === '/late' ? 1800 : 0);
});
const listen = (srv) => new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));
/* The size a JPEG says it is. */
const sizeOf = (b64) => {
  const b = Buffer.from(String(b64 || ''), 'base64');
  for (let i = 2; i + 9 < b.length;) { if (b[i] !== 0xff) return ''; if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xc2) return b.readUInt16BE(i + 7) + 'x' + b.readUInt16BE(i + 5); i += 2 + b.readUInt16BE(i + 2); }
  return '';
};

async function main() {
  let mini;
  try { mini = createRequire(need.resolve('wrangler/package.json'))('miniflare'); } catch (e) { return skip('wrangler is not installed, so no real browser was used.'); }
  const dir = mkdtempSync(join(tmpdir(), 'amv-browser-'));
  let mf = null;
  try {
    /* Bundled by the tool that deploys it, with the library it is deployed with. */
    const src = readFileSync(join(ROOT, 'amv-backend.js'), 'utf8'), gate = 'function _webHostAllowed(raw){\n';
    if (src.split(gate).length !== 2) throw new Error('the address gate (_webHostAllowed) is not where this looks for it');
    writeFileSync(join(dir, 'amv-backend.js'), src.replace(gate, gate + "  try{ if(new URL(String(raw)).hostname === 'shop.localhost') return { ok:true, url:String(raw) }; }catch(e){}\n"));
    symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'));
    /* Run as it is deployed, not as somebody remembers it. */
    const toml = readFileSync(join(ROOT, 'wrangler.toml'), 'utf8');
    const compatibilityDate = (/^compatibility_date\s*=\s*"([^"]+)"/m.exec(toml) || [])[1], compatibilityFlags = JSON.parse((/^compatibility_flags\s*=\s*(\[.*?\])/m.exec(toml) || [])[1] || '[]');
    if (!compatibilityDate) throw new Error('wrangler.toml names no compatibility_date');
    writeFileSync(join(dir, 'wrangler.toml'), `name = "amv-browser-check"\nmain = "amv-backend.js"\ncompatibility_date = "${compatibilityDate}"\ncompatibility_flags = ${JSON.stringify(compatibilityFlags)}\n`);
    const b = spawnSync(process.execPath, [join(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js'), 'deploy', '--dry-run', '--outdir', 'out'], { cwd: dir, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, encoding: 'utf8' });
    if (!existsSync(join(dir, 'out', 'amv-backend.js'))) throw new Error('the server could not be bundled with its browser library:\n' + (b.stdout + b.stderr).slice(-1500));

    INSIDE = 'http://127.0.0.1:' + await listen(inner);
    const SITE = 'http://shop.localhost:' + await listen(shop);
    const read = [];
    const options = { modules: [{ type: 'ESModule', path: 'amv-backend.js', contents: readFileSync(join(dir, 'out', 'amv-backend.js'), 'utf8') }],
      compatibilityDate, compatibilityFlags, kvNamespaces: ['AMV_KV'], browserRendering: { binding: 'BROWSER' },
      durableObjects: { AMV_COUNTER: { className: 'AMVCounter', useSQLite: true }, AMV_RUNS: { className: 'AMVRun', useSQLite: true } },
      bindings: { JWT_SECRET: 'smoke-test-only-not-a-real-secret-000000000000', ADMIN_TOKEN: 'smoke-test-only-admin-token', APP_URL: 'https://amv.test', ALLOWED_ORIGIN: 'https://amv.test',
        CONNECT_KEY: 'smoke-test-only-sealing-key-000000000000', AMV_MODEL_KEY: 'smoke-test-only' },
      /* The engine: it is done as soon as it has a page to read, and says the message if it can see one.
         Told to read all of it, it scrolls once first. */
      outboundService: async (r) => { const t = await r.text(); read.push(t); const more = t.includes('USER GOAL: Read all of it.') && !t.includes('scroll(');
        const d = more ? { verb: 'scroll', why: 'the rest of it' } : { verb: 'done', why: t.includes('open on Monday') ? 'The shop is open on Monday.' : 'Read it.' };
        return new mini.Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(d) }], stop_reason: 'end_turn', usage: { input_tokens: 300, output_tokens: 30 } }), { headers: { 'content-type': 'application/json' } }); } };
    mf = new mini.Miniflare(mini.convertV4MiniflareOptions ? mini.convertV4MiniflareOptions(options) : options);

    /* Is there a Chrome here at all? Asked without a line of AMV's, so that "AMV cannot start one" can
       never be mistaken for "there is none". */
    try {
      const { BROWSER } = await mf.getBindings(); const r = await BROWSER.fetch('https://browser.test/v1/acquire'); const s = await r.json();
      if (!s.sessionId) throw new Error('no session (' + r.status + ')');
    } catch (e) { return skip('no Chrome could be started here, so no real browser was used. ' + String((e && e.message) || e).split('\n')[0].slice(0, 160)); }

    let ip = 0; const said = [];
    /* Somebody new for each part: how often one account may use the browser in a minute is AMV's own rule. */
    const somebody = async (name) => {
      let tok = '';
      const post = async (path, body) => {
        const r = await mf.dispatchFetch('https://amv.test' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://amv.test', 'CF-Connecting-IP': '13.0.0.' + (++ip % 250), ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body) });
        const t = await r.text(); said.push(t);
        if (!/live=1/.test(path)) { let d = {}; try { d = JSON.parse(t); } catch (e) {} return { status: r.status, d }; }
        const ev = t.split('\n\n').filter((c) => c.startsWith('data: ')).map((c) => JSON.parse(c.slice(6)));
        return { status: r.status, d: ev.filter((e) => e.type === 'end')[0] || {}, steps: ev.filter((e) => e.type === 'step') };
      };
      const up = await post('/auth/signup', { email: name + '@smoke.test', name, password: 'A-real-Passw0rd!' }); tok = up.d.token || '';
      if (!tok) throw new Error('nobody could sign up: ' + JSON.stringify(up).slice(0, 300));
      await (await mf.getKVNamespace('AMV_KV')).put('ent:' + name + '@smoke.test', JSON.stringify({ plan: 'pro', renewedAt: Date.now() }));
      return { post, act: (handle, a) => post('/v1/browser/takeover', { handle, act: a }) };
    };
    const slim = (r) => ({ status: r.status, ...r.d, shot: undefined, handle: undefined, takeover: undefined });

    const parts = await Promise.all([
    part('AMV opens a page in a real browser and reads it', async (ok) => {
      const { post } = await somebody('ana');
      let r = await post('/v1/browser/run', { url: SITE + '/', goal: 'Read the front page.' });
      ok(r.status === 200 && r.d.ok === true && r.d.result === 'Read it.', 'a run starts a browser, opens the page and ends with an answer', slim(r));
      ok(read.some((t) => t.includes('Corner shop') && t.includes('You are not signed in.')), 'and the engine was given what the page says', read.length);
      ok(!inside.some((u) => /picture|frame/.test(u)) && /does not allow/.test(JSON.stringify(r.d.trace)), 'a picture and a frame from inside the network were never asked for, and the run says so', [inside, r.d.trace]);
      r = await post('/v1/browser/run?live=1', { url: SITE + '/', goal: 'Read the front page.' });
      ok(r.d.ok === true && r.steps.length > 0 && sizeOf(r.steps[0].shot) === '1280x900' && r.steps[0].url === SITE + '/', 'a run somebody watches shows the page, at the size a tap is measured in', [slim(r), r.steps.length, r.steps[0] && sizeOf(r.steps[0].shot)]);
      ok((r.d.cookies || []).some((c) => c.name === 'seen' && c.value === 'yes'), 'and what the site keeps in the browser goes back to their own device', (r.d.cookies || []).map((c) => c.name));
      r = await post('/v1/browser/run', { url: SITE + '/welcome', goal: 'Read the welcome page.' });
      ok(r.d.ok === true && read.some((t) => t.includes('After the box')), 'a box the page puts up is answered, and the rest of the page is read', slim(r));
    }),
    part('It hands the browser over at a captcha, and carries on in the same one', async (ok) => {
      const { post, act } = await somebody('ben');
      let r = await post('/v1/browser/run?live=1', { url: SITE + '/robot', goal: 'Read my newest message.' });
      const h = r.d.takeover;
      ok(r.d.code === 'needs_human' && !!h, 'a captcha stops the run and the browser is handed over', slim(r));
      const looks = []; for (let i = 0; i < 8; i++) { const l = await act(h, { kind: 'look' }); looks.push(l.status + ' ' + l.d.url + ' ' + sizeOf(l.d.shot)); }
      ok([...new Set(looks)].join() === '200 ' + SITE + '/robot 1280x900', 'eight looks, eight times that page and that size - not the blank one a browser starts with', [...new Set(looks)]);
      await act(h, { kind: 'click', x: 100, y: 40 });
      r = await post('/v1/browser/run?live=1', { url: SITE + '/robot', goal: 'Read my newest message.', resume: h });
      ok(r.d.ok === true && r.d.result === 'The shop is open on Monday.', 'they solve it, and the run carries on in that same browser and ends', slim(r));
      r = await act(h, { kind: 'look' });
      ok(r.status === 410 && r.d.code === 'takeover_gone', 'which is closed after that, and says so', slim(r));
    }),
    part('It is shown a task, and does it again', async (ok) => {
      const { post, act } = await somebody('cem');
      let r = await post('/v1/browser/teach', { url: SITE + '/signin' });
      const t = r.d.handle, steps = [];
      ok(r.status === 200 && !!t && sizeOf(r.d.shot) === '1280x900', 'the page opens and is handed straight to them', slim(r));
      for (const a of [{ kind: 'click', x: 60, y: 25 }, { kind: 'type', text: 'kim@example.com' }, { kind: 'click', x: 60, y: 75 }, { kind: 'type', text: 'hunter2-not-for-you' }, { kind: 'key', key: 'Enter' }, { kind: 'check', text: 'Welcome back, Kim' }]) {
        const x = await act(t, a); if (x.d.step) steps.push(x.d.step); if (x.d.check) steps.push(x.d.check); if (a.kind === 'check') r = x;
      }
      ok(r.d.check && r.d.check.shown === true, 'what they tap and type reaches the page: it is signed in at the end', slim(r));
      ok(steps.length === 6 && steps[1].text === 'kim@example.com' && steps[0].label === 'Email', 'each step comes back as what it was', steps);
      ok(steps[3] && steps[3].secret === true && steps[3].text === undefined, 'except what went into the password field, which is only called a secret', steps[3]);
      await act(t, { kind: 'close' });
      r = await post('/v1/browser/replay', { url: SITE + '/signin', secrets: { 1: 'hunter2-not-for-you' }, steps: [
        { kind: 'type', find: (steps[0] || {}).find, label: 'Email', text: 'kim@example.com' }, { kind: 'type', find: { id: 'pw' }, label: 'Password', secret: true }, { kind: 'key', key: 'Enter' }, { kind: 'check', text: 'Welcome back, Kim' }] });
      ok(r.d.ok === true && r.d.ran === 4 && r.d.url === SITE + '/', 'and it does the whole of it by itself, to the check at the end', slim(r));
      ok(![...said, ...read].some((x) => x.includes('hunter2')), 'the password is in no answer and was never shown to the engine');
    }),
    part('A run stays where it was sent, and says what it was asked', async (ok) => {
      const { post } = await somebody('fay');
      let r = await post('/v1/browser/run', { url: SITE + '/age', goal: 'Read all of it.' });
      ok(r.d.ok === true && (r.d.answeredNo || []).join() === 'Are you over 18?' && read.some((t) => t.includes('Not today.')) && !read.some((t) => t.includes('COME IN')), 'a question the page puts up is answered No, and the answer says so', slim(r));
      r = await post('/v1/browser/run', { url: SITE + '/popup', goal: 'Read all of it.' });
      ok(r.d.ok === true && r.d.url === SITE + '/popup' && r.d.trace.some((x) => x.verb === 'scroll'), 'a window the page opens by itself does not take the run with it', slim(r));
    }),
    part('A tap lands where it was made, and what it opens is shown', async (ok) => {
      const { post, act } = await somebody('dia');
      let r = await post('/v1/browser/teach', { url: SITE + '/corner' });
      r = await act(r.d.handle, { kind: 'click', x: 1240, y: 880 });
      ok(r.d.step && r.d.step.label === 'Go', 'a tap in the far corner of the picture is on the button that is there', slim(r));
      r = await post('/v1/browser/teach', { url: SITE + '/tab' });
      const k = r.d.handle; r = await act(k, { kind: 'click', x: 100, y: 25 });
      ok(r.d.url === SITE + '/second' && sizeOf(r.d.shot) === '1280x900', 'a link that opens a new tab shows that tab', [slim(r), sizeOf(r.d.shot)]);
      r = await act(k, { kind: 'look' });
      ok(r.d.url === SITE + '/second', 'and so does the next look', slim(r));
    }),
    part('A page that takes its time is waited for', async (ok) => {
      const said = await Promise.all([['gus', 25, 'a link'], ['hal', 70, 'a link that opens a tab'], ['ida', 120, 'a button that asks for something first']].map(async ([who, y, name]) => {
        const { post, act } = await somebody(who), h = (await post('/v1/browser/teach', { url: SITE + '/slow' })).d.handle;
        const r = await act(h, { kind: 'click', x: 60, y });
        return `${name}: ${r.d.url} ${(r.d.step || {}).label}`;
      }));
      ok(said.join(' | ') === `a link: ${SITE}/late Go on | a link that opens a tab: ${SITE}/late?tab Go on in a tab | a button that asks for something first: ${SITE}/late?in Sign in`, 'after a press they see the page that comes, not the one before', said);
      const { post } = await somebody('jon');
      const r = await post('/v1/browser/replay', { url: SITE + '/slow', steps: [{ kind: 'click', find: { label: 'Go on' }, label: 'Go on' }, { kind: 'click', find: { label: 'The last button' }, label: 'The last button' }, { kind: 'check', text: 'All done.' }] });
      ok(r.d.ok === true && r.d.ran === 3, 'and a task done again finds its next button there', slim(r));
    }),
    part('A link cannot lead inside the network, and a question is answered No', async (ok) => {
      const { post, act } = await somebody('eva');
      let r = await post('/v1/browser/teach', { url: SITE + '/trap' });
      r = await act(r.d.handle, { kind: 'click', x: 100, y: 25 });
      await new Promise((x) => setTimeout(x, 500));
      ok(!inside.includes('/link'), 'a link that opens a new tab inside the network opens nothing', inside);
      ok(r.d.code === 'blocked_url', 'and the browser is closed, which is said', slim(r));
      r = await post('/v1/browser/teach', { url: SITE + '/delete' });
      const t0 = Date.now(); r = await act(r.d.handle, { kind: 'click', x: 60, y: 25 });
      ok(r.status === 200 && r.d.asked === 'Really delete it?' && Date.now() - t0 < 10000, '"Really delete it?" is answered No at once, and they are told what was asked', [slim(r), Date.now() - t0]);
    })]);
    console.log(parts.join('\n'));
    console.log(`\n${checks - failures} passed, ${failures} failed`);
    return failures ? 1 : 0;
  } finally {
    if (mf) await Promise.race([mf.dispose(), new Promise((r) => setTimeout(r, 5000))]).catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}
main().then((c) => process.exit(c), (e) => { console.log('\x1b[31mThe browser check could not complete:\x1b[0m ' + String((e && e.stack) || e)); process.exit(1); });
