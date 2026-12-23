/* WATCH AMV USE A WEBSITE - EVERY STEP, WITH A PICTURE - AND STOP IT.

   The web agent runs in a hosted browser on AMV's servers. Asked for in live
   mode it streams each step; the page shows them in a panel (web-live.js) with
   the latest picture of the page and a Stop button. Driven in a real browser,
   through the real connector and the real Worker; the hosted browser is a
   stand-in (an object with `launch`, see _webLaunch) and so is the model.

   The test backend hands the page each response whole, so the steps arrive
   together here; the server half, where the stream really is a stream and a
   run nobody watches ends, is a-web-run-is-watched-and-paid-for. What this
   adds is what the person sees, and what pressing Stop does on their side. */
import { tabs } from '../lib/hosted-browser.mjs';
import { bootLive, makeEnv, makeOutbound } from '../lib/live-backend.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

/* Each run's scripted answers, keyed by its goal, so a run still going in the
   background (the stopped one) cannot take another run's script. */
const scripts = new Map();
const outbound = makeOutbound();
outbound.on(/model\.example/, (_u, opts) => {
  const goal = (/USER GOAL: ([^\\\n"]+)/.exec(String(opts.body || '')) || [])[1] || '';
  const q = scripts.get(goal) || [];
  const d = q.length ? q.shift() : { verb: 'scroll', why: 'read more' };
  return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(d) }], stop_reason: 'end_turn',
    usage: { input_tokens: 3000, output_tokens: 60 } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
});
outbound.on(/api\.stripe\.com/, () => ({ ok: true, data: [] }));

const B = { signin: false, launched: 0, closed: 0, shots: 0, set: [], jar: [] };
const page = { u: 'about:blank',
  async setViewport(){}, async setRequestInterception(){}, on(){},
  /* A site that signs you in when its account page opens. Clicking is handed to
     the person now (a label cannot attest what a button does), so the sign-in
     arrives on a page AMV opened rather than on one it clicked. */
  async goto(u){ this.u = u; if (B.signin) B.jar = [{ name: 'sid', value: 'SESSION-SECRET-9c1d', domain: '.gyms.example.com', path: '/', httpOnly: true, secure: true, sameSite: 'Lax', expires: -1 }]; }, url(){ return this.u; },
  async evaluate(x){ if (typeof x === 'string' && /getBoundingClientRect/.test(x)) return { url: this.u, title: 'Gym prices', text: 'Monthly prices.', captcha: false,
    elements: [{ ref: 1, tag: 'a', type: '', label: 'Prices' }, { ref: 2, tag: 'button', type: 'button', label: 'Show more' }] }; },
  async click(sel){ if (sel.includes('"1"')) B.jar = [{ name: 'sid', value: 'SESSION-SECRET-9c1d', domain: '.gyms.example.com', path: '/', httpOnly: true, secure: true, sameSite: 'Lax', expires: -1 }]; },
  async type(){}, async select(){}, keyboard: { async press(){} },
  async setCookie(...cs){ B.set.push(...cs); }, async cookies(){ return B.jar; },
  /* A real (1x1) JPEG, so the picture in the panel actually decodes. */
  async screenshot(){ B.shots++; return '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA='; } };

const vals = new Map();
const env = makeEnv({
  APP_URL: 'http://localhost:9187', AMV_MODEL_KEY: 'k', MODEL_API_URL: 'https://model.example',
  BROWSER: { async launch(){ B.launched++; return { ...tabs(page), async newPage(){ return page; }, async close(){ B.closed++; } }; } },
  AMV_COUNTER: withAuthOps({
    idFromName: (n) => n,
    get: (n) => ({ async fetch(_u, init) {
      const b = JSON.parse(init.body);
      const cur = vals.get(n) || 0;
      if (b.op === 'reserve') { vals.set(n, cur + b.amount); return new Response(JSON.stringify({ allowed: true, value: vals.get(n) })); }
      if (b.op === 'incr') { vals.set(n, cur + (b.amount || 0)); return new Response(JSON.stringify({ value: vals.get(n) })); }
      return new Response(JSON.stringify({ allowed: true, ok: true, value: cur }));
    } }),
  }),
});
const L = await bootLive({ env, outbound, port: 9187 });
const P = L.page;
const EMAIL = 'watcher@example.com';

await P.evaluate(async ([em, pw]) => {
  openAuth('signup'); await __amvAuthOpen();
  const type = (sel, v) => { const el = document.querySelector(sel); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  type('#a-name', 'Watch Er'); type('#a-email', em); type('#a-pass', pw);
  document.getElementById('auth-submit').click(); await __amvSignedIn();
}, [EMAIL, 'A-real-Passw0rd!']);
await env.AMV_KV.put('ent:' + EMAIL, JSON.stringify({ plan: 'pro', updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' }));

section('A run is shown step by step, with the page, and ends with the answer');
{
  scripts.set('Find the cheapest gym price.', [{ verb: 'goto', url: 'https://gyms.example.com/', why: 'open prices' }, { verb: 'done', why: 'The cheapest is 29 a month.' }]);
  const r = await P.evaluate(async () => {
    try { const d = await AMVConnectors.run('browser.do', { url: 'https://gyms.example.com/', goal: 'Find the cheapest gym price.' }); return { ok: true, d }; }
    catch (e) { return { ok: false, msg: e.message, code: e.code }; }
  });
  ok(r.ok && /29 a month/.test(r.d.result), 'the connector returns the answer', r);
  const panel = await P.evaluate(() => {
    const el = document.getElementById('wlv'); if (!el) return null;
    const img = el.querySelector('#wlv-img');
    return { label: el.getAttribute('aria-label'), host: el.querySelector('#wlv-host').textContent, now: el.querySelector('#wlv-now').textContent,
             img: img && !img.hidden && /^blob:/.test(img.src), alt: img && img.alt, live: el.querySelector('#wlv-now').getAttribute('aria-live'),
             done: el.classList.contains('done'), btn: el.querySelector('#wlv-stop').textContent };
  });
  ok(panel && panel.label === 'AMV’s browser' && panel.host === 'gyms.example.com', 'a panel says which site AMV is on', panel);
  ok(panel && panel.img && /gyms\.example\.com/.test(panel.alt), 'with a picture of the page after the last step, described for screen readers', panel && panel.alt);
  ok(panel && /29 a month/.test(panel.now) && panel.live === 'polite' && panel.done && panel.btn === 'Close', 'ending on the answer, announced, with Close', panel);
  ok(L.hit(/\/v1\/browser\/run/).length === 1 && B.closed >= 1, 'one run, on the server, and the browser was closed', { runs: L.hit(/\/v1\/browser\/run/).length, closed: B.closed });
  const leaked = await P.evaluate(() => JSON.stringify(localStorage).includes('/9j/') || JSON.stringify(getMsgs()).includes('/9j/'));
  ok(!leaked, 'the pictures are in the panel only - not saved, not in the chat', leaked);
  await P.click('#wlv-stop');
  ok(await P.evaluate(() => !document.getElementById('wlv')), 'Close removes it');
}

section('Stop, pressed before anything arrives, ends it in plain words');
{
  const r = await P.evaluate(async () => {
    const p = AMVConnectors.run('browser.do', { url: 'https://gyms.example.com/', goal: 'Keep looking.' });
    await new Promise(res => { const t = setInterval(() => { if (document.getElementById('wlv-stop')) { clearInterval(t); res(); } }, 20); });
    document.getElementById('wlv-stop').click();
    try { await p; return { threw: false }; } catch (e) { return { threw: true, msg: e.message, code: e.code }; }
  });
  ok(r.threw && r.code === 'stopped' && /Stopped\. Nothing more was done on the page\./.test(r.msg), 'it says it stopped and that nothing more was done - not a raw error', r);
  const shown = await P.evaluate(() => (document.getElementById('wlv-now') || {}).textContent || '');
  ok(/Nothing more was done/.test(shown), 'and the panel says so too', shown);
}

section('Signed in once, still signed in next time - kept on this device, sealed');
{
  B.set = []; B.jar = [];
  B.signin = true;
  scripts.set('Sign in and check my membership.', [{ verb: 'goto', url: 'https://gyms.example.com/account', why: 'sign in' }, { verb: 'done', why: 'Signed in.' }]);
  const first = await P.evaluate(async () => {
    const d = await AMVConnectors.run('browser.do', { url: 'https://gyms.example.com/', goal: 'Sign in and check my membership.' });
    document.getElementById('wlv-stop').click();
    return { hasCookies: 'cookies' in d, said: JSON.stringify(d) };
  });
  ok(!first.hasCookies && !first.said.includes('SESSION-SECRET-9c1d'), 'the answer handed on carries no sign-in - nothing the chat or the model can see', first.said.slice(0, 120));
  const kept = await P.evaluate(async () => {
    const db = await new Promise(r => { const q = indexedDB.open('amv-webjar', 1); q.onsuccess = () => r(q.result); });
    const all = await new Promise(r => { const out = []; const c = db.transaction('kv').objectStore('kv').openCursor();
      c.onsuccess = () => { const cur = c.result; if (!cur) return r(out); out.push([cur.key, cur.value]); cur.continue(); }; });
    db.close();
    const raw = all.map(([k, v]) => k + ' ' + (v && v.ct ? new TextDecoder().decode(v.ct) : JSON.stringify(v))).join('\n');
    const key = all.find(([k]) => /^key:/.test(k));
    return { n: all.length, plain: raw.includes('SESSION-SECRET-9c1d'), jar: all.some(([k]) => /^jar:[0-9a-f]+:gyms\.example\.com$/.test(k)),
             extractable: key ? key[1].extractable : null, store: JSON.stringify(localStorage).includes('SESSION-SECRET') };
  });
  ok(kept.jar && !kept.plain && !kept.store, 'kept for gyms.example.com, sealed - the sign-in is nowhere on the device in readable form', kept);
  ok(kept.extractable === false, 'under a key that cannot be read out of this browser', kept.extractable);

  B.set = [];
  scripts.set('Check my membership.', [{ verb: 'done', why: 'Already signed in.' }]);
  await P.evaluate(async () => { await AMVConnectors.run('browser.do', { url: 'https://gyms.example.com/account', goal: 'Check my membership.' }); document.getElementById('wlv-stop').click(); });
  ok(B.set.some(c => c.name === 'sid' && c.value === 'SESSION-SECRET-9c1d'), 'the next run on that site is already signed in', B.set.map(c => c.name));

  B.set = [];
  scripts.set('Read the headlines.', [{ verb: 'done', why: 'Looked.' }]);
  await P.evaluate(async () => { await AMVConnectors.run('browser.do', { url: 'https://news.example.org/', goal: 'Read the headlines.' }); document.getElementById('wlv-stop').click(); });
  ok(B.set.length === 0, 'a run on another site carries none of it', B.set.map(c => c.domain));

  const other = await P.evaluate(async () => { const was = S.user.email; S.user.email = 'someone.else@example.com'; const j = await _webJarLoad('gyms.example.com'); S.user.email = was; return j.length; });
  ok(other === 0, 'and another account on the same device gets nothing', other);
}

section('Settings lists where AMV\u2019s browser is signed in, and Forget works');
{
  const listed = await P.evaluate(async () => {
    S.settingsPane = 'privacy'; setTab('settings');
    for (let i = 0; i < 40 && !document.querySelector('#wj-sites .wj-site'); i++) await new Promise(r => setTimeout(r, 100));
    return [...document.querySelectorAll('#wj-sites .wj-site')].map(x => x.textContent);
  });
  ok(listed.includes('gyms.example.com'), 'gyms.example.com is listed under Privacy', listed);
  await P.click('#wj-sites [data-wj-forget="gyms.example.com"]');
  await P.waitForTimeout(500);
  const after = await P.evaluate(async () => ({ shown: [...document.querySelectorAll('#wj-sites .wj-site')].map(x => x.textContent), jar: (await _webJarLoad('gyms.example.com')).length }));
  ok(after.jar === 0 && !after.shown.includes('gyms.example.com'), 'Forget removes it from the device and the list', after);
}

section('Handed over: the person takes the browser, then AMV carries on in it');
{
  env.CONNECT_KEY = env.CONNECT_KEY || 'a-connect-key-for-sealing-at-least-32-chars';
  const plainBrowser = env.BROWSER;
  const TK = { captcha: true, clicks: [], typed: [], keys: [], closed: 0, connected: true, alive: true, connects: 0 };
  const tp = Object.assign({}, page, { u: 'about:blank',
    async evaluate(x){ if (typeof x === 'string' && /getBoundingClientRect/.test(x)) return { url: this.u, title: 'Sign in', text: TK.captcha ? 'Are you a robot?' : 'Inbox', captcha: TK.captcha, elements: [{ ref: 1, tag: 'a', type: '', label: 'Inbox' }] }; },
    on(what, f){ if (what === 'dialog') TK.box = f; },
    mouse: { async click(x, y){ TK.clicks.push([x, y]); if (TK.ask) TK.box({ type: () => 'confirm', message: () => TK.ask, accept: async () => {}, dismiss: async () => {} }); } },
    keyboard: { async type(t){ TK.typed.push(t); }, async press(k){ TK.keys.push(k); if (k === 'Enter') TK.captcha = false; } } });
  const tb = { ...tabs(tp), sessionId(){ return 's1'; }, async newPage(){ return tp; },
    async close(){ TK.closed++; TK.alive = false; }, async disconnect(){ TK.connected = false; } };
  env.BROWSER = { async launch(){ TK.connected = true; return tb; },
                  async connect(id){ if (!TK.alive || TK.connected || id !== 's1') throw new Error('busy'); TK.connects++; TK.connected = true; return tb; } };
  scripts.set('Read my newest messages.', [{ verb: 'done', why: 'You have 2 new messages.' }]);
  /* The section before erased this device, which signs out. */
  await P.evaluate(async ([em, pw]) => {
    if (window.AMV_API && AMV_API.token) return;
    openAuth('login'); await __amvAuthOpen();
    const type = (sel, v) => { const el = document.querySelector(sel); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
    type('#a-email', em); type('#a-pass', pw);
    document.getElementById('auth-submit').click(); await __amvSignedIn();
  }, [EMAIL, 'A-real-Passw0rd!']);
  const run = P.evaluate(async () => {
    try { const d = await AMVConnectors.run('browser.do', { url: 'https://mail.example.com/', goal: 'Read my newest messages.' }); return { ok: true, d }; }
    catch (e) { return { ok: false, msg: e.message, code: e.code }; }
  });
  await P.waitForSelector('.wlv-take', { timeout: 20000 });
  const turn = await P.evaluate(() => ({ taking: document.getElementById('wlv').classList.contains('taking'), now: document.getElementById('wlv-now').textContent,
    focus: document.activeElement && document.activeElement.id }));
  ok(turn.taking && /Your turn/.test(turn.now) && turn.focus === 'wlv-text', 'at the captcha the panel becomes the controls, ready to type', turn);
  ok(TK.closed === 0, 'and the browser was kept, not closed', TK.closed);
  const box = await P.evaluate(() => { const r = document.getElementById('wlv-img').getBoundingClientRect(); return { w: r.width, h: r.height }; });
  await P.click('#wlv-img', { position: { x: Math.round(box.w / 2), y: Math.round(box.h / 4) } });
  for (let i = 0; i < 50 && !TK.clicks.length; i++) await new Promise(r => setTimeout(r, 100));
  /* The spot that was pressed, on the page's own 1280 by 900: right to one pixel of the picture as it is drawn (a press is
     reported in whole ones), and one of the page's own for the rounding. */
  const [cx, cy] = TK.clicks[0] || [], one = 1280 / box.w, at = [Math.round(box.w / 2) * one, Math.round(box.h / 4) * (900 / box.h)];
  ok(Math.abs(cx - at[0]) <= one + 1 && Math.abs(cy - at[1]) <= one + 1, 'a tap on the picture clicks the same spot on the page', { clicked: TK.clicks, pressed: at, one });
  /* A box is not on the picture: without a word the tap would look as if it had done nothing. */
  const ready = () => P.waitForFunction(() => !document.querySelector('[data-take="type"]').disabled, null, { timeout: 8000 }).catch(() => {});
  await ready();
  TK.ask = 'Really delete it?';
  await P.click('#wlv-img', { position: { x: 40, y: 40 } });
  await P.waitForFunction(() => /Really delete it/.test(document.getElementById('wlv-now').textContent), null, { timeout: 8000 }).catch(() => {});
  const boxed = await P.textContent('#wlv-now');
  ok(boxed === 'The page asked “Really delete it?”, and AMV answered No. To answer Yes, do this step in your own browser.', 'a box the page put up is said in words, with what was answered', boxed);
  TK.ask = ''; await ready();
  await P.fill('#wlv-text', 'I-am-human-42');
  await P.click('[data-take="type"]');
  for (let i = 0; i < 50 && !TK.typed.length; i++) await new Promise(r => setTimeout(r, 100));
  await ready();
  ok(/Your turn/.test(await P.textContent('#wlv-now')), 'and the next step puts the words back', await P.textContent('#wlv-now'));
  ok(TK.typed[0] === 'I-am-human-42' && (await P.inputValue('#wlv-text')) === '', 'what is typed reaches the page, and the box is cleared at once', TK.typed);
  await P.click('[data-take="Enter"]');
  for (let i = 0; i < 50 && !TK.keys.length; i++) await new Promise(r => setTimeout(r, 100));
  ok(TK.keys[0] === 'Enter', 'and keys are pressed', TK.keys);
  await P.click('[data-take="resume"]');
  const r = await run;
  ok(r.ok && /2 new messages/.test(r.d.result), 'carrying on, the run finishes in the same browser', r);
  ok(TK.connects >= 4 && TK.closed === 1, 'reconnecting each time, and closing it at the end', { connects: TK.connects, closed: TK.closed });
  const kept = await P.evaluate(() => JSON.stringify(localStorage).includes('I-am-human-42') || JSON.stringify(getMsgs()).includes('I-am-human-42'));
  ok(!kept, 'what was typed is kept nowhere on this device', kept);
  await P.click('#wlv-stop');
  env.BROWSER = plainBrowser;
}

section('Erasing this device takes the browser sign-ins with it');
{
  B.set = []; B.jar = [];
  B.signin = true;
  scripts.set('Sign in again.', [{ verb: 'goto', url: 'https://gyms.example.com/account', why: 'sign in' }, { verb: 'done', why: 'Signed in.' }]);
  await P.evaluate(async () => { setTab('chat'); await AMVConnectors.run('browser.do', { url: 'https://gyms.example.com/', goal: 'Sign in again.' }); document.getElementById('wlv-stop').click(); });
  const before = await P.evaluate(async () => (await _webJarLoad('gyms.example.com')).length);
  await P.evaluate(() => eraseDeviceData());
  await P.waitForTimeout(500);
  const after = await P.evaluate(async () => {
    const db = await new Promise(r => { const q = indexedDB.open('amv-webjar', 1); q.onsuccess = () => r(q.result); });
    const keys = await new Promise(r => { const q = db.transaction('kv').objectStore('kv').getAllKeys(); q.onsuccess = () => r(q.result); });
    db.close(); return keys;
  });
  ok(before > 0 && after.length === 0, 'kept before, and nothing of that account left after - not the key, not a record', { before, after });
}

ok(L.errors.length === 0, 'no JavaScript errors', L.errors.slice(0, 3));
await L.close();
if (report('watch-amv-use-a-website') > 0) process.exitCode = 1;
done();
