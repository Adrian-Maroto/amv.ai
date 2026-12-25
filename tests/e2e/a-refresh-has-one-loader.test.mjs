/* A REFRESH HAS ONE LOADER (owner, Dec 23, queue 69).

   "When I refresh ... it does like 2 refreshes. I like the loader. Maybe make it a bit faster ... it's
   like a loader and then another loader."

   The screen really was loaded twice. A refresh begins with no sign-in in hand - it is in a cookie the
   page cannot read, and has to be renewed first. The first screen asked the server at once, was refused
   ten times over, and when the renewal was back everything was drawn a second time, ghost and all, to ask
   again. Behind that, a chat nobody had written in went to the account and came back on every refresh, so
   the sync redrew the screen once more. Now:
   - what needs the account waits for the sign-in; what anybody may ask does not; nothing is refused;
   - the screen is drawn once, and its ghost is there once: until the screen under it is whole;
   - only "there is no session" and the owner's own screens draw it again, and never with a ghost;
   - drawing the screen somebody is on again has no ghost either;
   - an empty chat stays on its own device.
   With the real server on one address and the real cookie (tests/lib/whole-site.mjs), everybody in a
   browser of their own, side by side. */
import { wholeSite, signUp } from '../lib/whole-site.mjs';
import { toNewPage } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const L = await wholeSite({ env: { OWNER_EMAIL: 'boss@example.com', AMV_MODEL_KEY: 'test-model-key-never-real', MODEL_API_URL: 'https://model.example' } });
const ev = (type, d) => 'event: ' + type + '\ndata: ' + JSON.stringify({ type, ...d }) + '\n\n';
L.outbound.on(/^https:\/\/model\.example/, () => new Response(ev('message_start', { message: { usage: { input_tokens: 9, output_tokens: 0 } } }) + ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }) + ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'Flour, water, salt.' } }) + ev('content_block_stop', { index: 0 }) + ev('message_delta', { delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 7 } }) + ev('message_stop', {}), { status: 200, headers: { 'Content-Type': 'text/event-stream' } }));
/* Counts every time a ghost appears, from the first line of the page on. */
const WATCH = () => {
  const w = window.__seen = { ghosts: 0, was: false, at: [] };
  /* Settings is a window over the page, with a ghost of its own: the two are one loader or two. */
  const on = (id) => { const g = document.getElementById(id), c = g && getComputedStyle(g); return !!g && c.display !== 'none' && +c.opacity > .05; };
  const f = () => { const now = on('vc-load') || on('set-gh'); if (now && !w.was) w.ghosts++; if (now !== w.was) w.at.push([now ? 'on' : 'off', Math.round(performance.now())]); w.was = now; requestAnimationFrame(f); };
  requestAnimationFrame(f);
};
const visit = async (email) => { const v = await L.visitor(email, { init: WATCH }); await v.calm(); await v.page.evaluate(() => { try { closeOvr(); } catch (e) {} }); return v; };
const whole = (v) => v.page.waitForFunction(() => window._BUNDLE_READY && document.getElementById('vc').firstElementChild && window.__seen && window.__seen.ghosts && !window.__seen.was, null, { timeout: 40000 });
const renewed = (v) => v.page.waitForFunction(() => AMV_API.token && !AMV_API._restoring, null, { timeout: 40000 });
const ghosts = (v) => v.page.evaluate(() => window.__seen.ghosts);
/* This is the screen. Whoever draws the whole of it again from here on is written down, by name. */
const mark = (v) => v.page.evaluate(() => {
  const vc = document.getElementById('vc'), html = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML'), by = window.__by = []; vc.firstElementChild.__mine = 1;
  Object.defineProperty(vc, 'innerHTML', { configurable: true, get() { return html.get.call(this); }, set(x) { by.push(new Error().stack.split('\n').slice(2, 8).map(l => (l.match(/at (?:async )?([\w.$]+)/) || [0, '?'])[1]).join(' < ')); html.set.call(this, x); } });
});
/* What anybody may ask, with or without an account. */
const OPEN = /^\/(v1\/(engines|where|everyday|connectors|health|config|public-config|status)|crew\/popular|auth\/refresh)/;
const own = async (v, list) => (list || await v.asked()).filter(a => !OPEN.test(a.path)).map(a => a.path + ' ' + a.status);

const parts = [], part = (title, run) => parts.push({ title, run });

/* Connections adds what the account has signed in to once the server has said so. */
for (const [who, screens] of [['kim', ['chat', 'a conversation', 'crew']], ['lea', ['integrations', 'script', 'studio']], ['max', ['handoff', 'tasks', 'plans']], ['ida', ['help', 'settings']]])
  part('Refreshed: ' + screens.join(', '), async (ok) => {
    const v = await visit(who + '@example.com');
    for (const t of screens) {
      await v.page.evaluate((t) => {
        if (t === 'a conversation') { const c = newConvObj('Bread'); c.msgs = [{ r: 'u', c: 'How do I bake bread?' }, { r: 'a', c: 'Mix, wait, bake.' }]; c.updated = Date.now(); S.convs.unshift(c); S.cur = c.id; _autoSave(); setTab('chat'); }
        else setTab(t);
      }, t);
      await v.calm();
      const renewal = v.gate(/^\/auth\/refresh/);
      await v.page.reload({ waitUntil: 'load' }); await whole(v); await v.page.waitForTimeout(300);
      const early = await own(v);
      ok(renewal.held === 1 && !early.length, t + ': here before the sign-in is renewed, and nothing that needs it was asked', { renewals: renewal.held, early });
      await mark(v);
      renewal.open(); await renewed(v); await v.page.waitForTimeout(1800); await v.calm();
      const r = await v.page.evaluate(() => ({ ghosts: window.__seen.ghosts, at: window.__seen.at, once: document.getElementById('vc').firstElementChild.__mine === 1, by: window.__by, waits: [...document.querySelectorAll('#vc .skel, #vc .lz-wait, #vc .cw-loading, #vc .cj-chip-wait')].filter(e => e.getClientRects().length).length }));
      ok(r.ghosts === 1 && (r.once || t === 'integrations'), 'one ghost, and the screen under it was drawn once', r);
      const sent = await own(v), twice = (await v.asked()).map(a => a.path).filter((p, i, all) => /^\/(v1\/entitlement|auto\/list|auth\/refresh)$/.test(p) && all.indexOf(p) !== i);
      ok(sent.length > 2 && !sent.some(x => / 40[13]$/.test(x)) && !twice.length && !r.waits, 'then its questions went out: none refused, the plan and the jobs asked for once', { sent, twice, waits: r.waits });
    }
    ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
  });

part('A ghost is for arriving somewhere', async (ok) => {
  const v = await visit('gus@example.com'), { page } = v;
  await page.evaluate(() => { const c = newConvObj('Bread'); c.msgs = [{ r: 'u', c: 'Hi' }, { r: 'a', c: 'Hello.' }]; c.updated = Date.now(); S.convs.unshift(c); newChat(); renderHist(); }); await page.waitForTimeout(700);
  const n = await ghosts(v);
  await page.evaluate(() => { setTab('chat'); renderView(); }); await page.waitForTimeout(500);
  ok(await ghosts(v) === n, 'the screen somebody is on, drawn again: none', { was: n, now: await ghosts(v) });
  await page.evaluate(() => setTab('crew')); await page.waitForTimeout(900);
  ok(await ghosts(v) === n + 1, 'another screen: one', { was: n, now: await ghosts(v) });
  await page.evaluate(() => { S.settingsPane = 'account'; setTab('settings'); }); await page.waitForFunction(() => document.querySelector('#set-pane .set-title')); await page.evaluate(() => closeSettings()); await page.waitForTimeout(900);
  ok(await ghosts(v) === n + 1, 'Settings opened over it and closed: the screen was there all along', { was: n + 1, now: await ghosts(v) });
  await page.evaluate(() => setTab('chat')); await page.waitForTimeout(700); const c = await ghosts(v);
  await page.click('#hist .hi'); await page.waitForTimeout(700);
  ok(await ghosts(v) === c + 1 && await page.evaluate(() => /Hello\./.test(document.getElementById('cm').textContent)), 'another chat: one', { was: c, now: await ghosts(v) }); await v.ctx.close();
});

part('A message sent before the sign-in is renewed', async (ok) => {
  const v = await visit('tom@example.com'), { page } = v; await page.evaluate(() => { newChat(); }); await v.calm();
  const renewal = v.gate(/^\/auth\/refresh/); await page.reload({ waitUntil: 'load' }); await whole(v);
  await page.fill('#mta', 'What goes into bread?'); await page.press('#mta', 'Enter'); await page.waitForTimeout(900);
  const early = await own(v), shown = await page.evaluate(() => /What goes into bread/.test(document.getElementById('cm').textContent)); renewal.open();
  const came = await page.waitForFunction(() => /Flour, water, salt/.test(document.getElementById('cm').textContent), null, { timeout: 20000 }).then(() => true, () => false); await v.calm();
  const all = await own(v), sent = all.filter(x => /^\/v1\/messages /.test(x));
  ok(!early.length && shown && came && sent[0] === '/v1/messages 200' && !all.some(x => / 401$/.test(x)), 'it stands there, waits for the sign-in, and is answered', { early, shown, came, sent });
  await v.ctx.close();
});

part('Crew’s jobs, on a line so slow that two ask for them', async (ok) => {
  const v = await visit('sue@example.com'), { page } = v; await page.evaluate(() => setTab('crew')); await v.calm();
  const jobs = v.gate(/^\/auto\/list/); await page.reload({ waitUntil: 'load' }); await whole(v); await renewed(v);
  /* Crew asks as it opens, the page itself two seconds in, and the bell when it is pressed. */
  await page.waitForFunction(() => performance.now() > 3000); await page.click('#notif-btn'); await page.waitForTimeout(600); const held = jobs.held; jobs.open(); await v.calm();
  const sent = (await v.asked()).filter(a => a.path === '/auto/list').map(a => a.status);
  ok(held === 1 && sent.join() === '200' && await page.evaluate(() => _AUTO_LOADED), 'one question, and everybody has its answer', { held, sent });
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('A chat nobody has written in stays on its own device', async (ok) => {
  const v = await visit('lee@example.com'), { page } = v, key = 'data:lee@example.com', kept = async () => JSON.parse(await L.env.AMV_KV.get(key) || '{}');
  const again = async () => { await page.reload({ waitUntil: 'load' }); await whole(v); await renewed(v); await v.calm(); };
  const saved = async () => { const n = v.all.length; await page.evaluate(() => AMVSync.push()); for (let i = 0; i < 100 && !v.all.slice(n).some(a => a.path === '/sync/push'); i++) await page.waitForTimeout(100); await v.calm(); };
  await page.evaluate(() => setTab('script')); await v.calm();
  for (let i = 0; i < 3; i++) await again();
  await saved(); const rec = await kept();
  ok(Array.isArray(rec.convs) && rec.convs.length === 0, 'three refreshes leave no empty chat in the account', (rec.convs || []).length);
  /* What older versions left there is not taken in again, and goes with the next save. */
  rec.convs = Array.from({ length: 5 }, (_, i) => ({ id: 'cold' + i, title: 'New Conversation', msgs: [], model: 'auto', starred: false, created: 1000 + i })).concat([{ id: 'cnamed', title: 'Trip', titleAt: 5, titleBy: 'you', msgs: [], created: 900 }, { id: 'csaid', title: 'Bread', msgs: [{ r: 'u', c: 'Hi' }], updated: 800, created: 800 }]);
  rec._rev = (rec._rev || 0) + 1; await L.env.AMV_KV.put(key, JSON.stringify(rec)); await again();
  const ids = await page.evaluate(() => S.convs.map(c => c.id));
  ok(!ids.some(i => /^cold/.test(i)) && ids.includes('cnamed') && ids.includes('csaid'), 'the empty ones from before stay out; one that was named and one that was written in come in', ids);
  await saved(); const now = (await kept()).convs.map(c => c.id).sort();
  ok(now.join() === 'cnamed,csaid', 'and they are gone from the account with the next save', now);
  const renewal = v.gate(/^\/auth\/refresh/); await page.reload({ waitUntil: 'load' }); await whole(v);
  const early = await page.evaluate(() => S.convs.map(c => c.id)); renewal.open();
  ok(early.includes('csaid') && early.includes('cnamed'), 'what came from another device is here at once the next time, before anybody is asked', early);
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('The account sends the same things back in another order', async (ok) => {
  const v = await visit('uma@example.com'), { page } = v, key = 'data:uma@example.com'; await page.evaluate(() => setTab('handoff')); await v.calm();
  const rec = JSON.parse(await L.env.AMV_KV.get(key)); ok(new Set(rec.workspaces.map(w => w.created)).size === 1, 'the four projects a new account starts with are of one moment', rec.workspaces.map(w => w.created));
  rec.workspaces.forEach((w, i) => { w.created = Date.now() + 60000 + i; }); rec._rev = (rec._rev || 0) + 1; await L.env.AMV_KV.put(key, JSON.stringify(rec));
  const renewal = v.gate(/^\/auth\/refresh/); await page.reload({ waitUntil: 'load' }); await whole(v); await mark(v); renewal.open(); await renewed(v); await page.waitForTimeout(900); await v.calm();
  const r = await page.evaluate(() => ({ order: S.workspaces.map(w => w.id).join(), once: document.getElementById('vc').firstElementChild.__mine === 1, by: window.__by }));
  ok(r.order === 'ws4,ws3,ws2,ws1' && r.once, 'taken over, and the screen is not drawn again for it', r); await v.ctx.close();
});

part('The renewal says there is no session', async (ok) => {
  const v = await visit('ann@example.com'), { page } = v; await page.evaluate(() => setTab('crew')); await v.calm();
  await v.ctx.clearCookies(); await page.reload({ waitUntil: 'load' }); await page.waitForSelector('#auth-bg', { timeout: 40000 }); await page.waitForTimeout(1800); await v.calm();
  const r = await page.evaluate(() => ({ ghosts: window.__seen.ghosts, session: !!AMV_API.hasSession, drawn: document.getElementById('vc').innerText.length > 40 }));
  ok(!r.session && r.ghosts === 1 && r.drawn, 'it asks for the sign-in, over a screen that is there, with no second ghost', r);
  const sent = await own(v); ok(!sent.length, 'and nothing that needs a session is asked without one', sent);
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('The server cannot be reached for the renewal', async (ok) => {
  const v = await visit('eva@example.com'), { page } = v; await page.evaluate(() => setTab('handoff')); await v.calm();
  v.down(/./); await page.reload({ waitUntil: 'load' }); await whole(v); await page.waitForTimeout(1500);
  const r = await page.evaluate(() => ({ ghosts: window.__seen.ghosts, asks: !!document.getElementById('auth-bg'), tab: S.tab, words: document.getElementById('vc').innerText.length }));
  ok(r.ghosts === 1 && !r.asks && r.tab === 'handoff' && r.words > 20, 'the screen is there, nobody is asked to sign in again, and no ghost comes back', r);
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

/* Seen once on a busy machine (Dec 25): signed in, and "Sign in to continue" stood there again. */
part('The old session is refused after somebody has signed in again', async (ok) => {
  const v = await visit('ivy@example.com'), { page } = v; await page.evaluate(() => setTab('crew')); await v.calm();
  for (const [how, ms] of [['the sign-in waits for it', 700], ['it takes longer than anybody waits', 6500]]) {
    await v.ctx.clearCookies(); await page.reload({ waitUntil: 'load' }); await page.waitForSelector('#auth-bg', { timeout: 40000 }); await v.calm();
    const late = v.gate(/^\/auth\/refresh/); await page.evaluate(() => { AMV_API.listHandoff().catch(() => {}); });
    for (const t = Date.now(); !late.held && Date.now() - t < 9000;) await page.waitForTimeout(50);
    await page.fill('#a-pass', 'A-real-Passw0rd!'); await page.click('#auth-submit'); await page.waitForTimeout(ms); late.open();
    const signed = await page.waitForFunction(() => AMV_API.token && !document.getElementById('auth-bg'), null, { timeout: 30000 }).then(() => true, () => false); await v.calm(1200);
    const r = await page.evaluate(() => ({ asks: !!document.getElementById('auth-bg'), token: !!AMV_API.token }));
    ok(late.held === 1 && signed && !r.asks && r.token, how + ': signed in, and not asked a second time', { held: late.held, signed, ...r });
    await page.reload({ waitUntil: 'load' }); ok(await renewed(v).then(() => true, () => false) && !await page.$('#auth-bg'), 'and the next refresh finds the session'); await v.calm();
  }
  await v.ctx.close();
});

part('Signing out while the sign-in is being renewed', async (ok) => {
  const v = await visit('joe@example.com'), { page } = v; await page.evaluate(() => setTab('crew')); await v.calm(); v.all.length = 0;
  /* What the page before the reload was still finishing was asked by somebody who was there. */
  const before = await page.evaluate(() => String(performance.timeOrigin)), renewal = v.gate(/^\/auth\/refresh/); await page.reload({ waitUntil: 'load' }); await whole(v);
  await toNewPage(page, () => signOut()); renewal.open(); await v.calm(1200);
  const sent = (await own(v, v.all.filter(a => a.page !== before))).filter(x => !/^\/auth\/logout /.test(x));
  ok(!sent.length && await page.evaluate(() => !(S.user && S.user.email)), 'nothing that waited goes out in the name of somebody who left', sent); await v.ctx.close();
});

part('The owner’s own screens, which only the sign-in names', async (ok) => {
  const v = await visit('boss@example.com'), { page } = v; ok(await page.evaluate(() => isOwnerMode()), 'this is the owner’s account');
  await page.evaluate(() => { S.settingsPane = 'account'; setTab('settings'); }); await v.calm();
  const renewal = v.gate(/^\/auth\/refresh/); await page.reload({ waitUntil: 'load' }); await whole(v);
  const op = () => page.evaluate(() => /Operator/.test(document.querySelector('.settings-nav')?.textContent || '')), before = await op(); renewal.open(); await renewed(v); await v.calm();
  ok(!before && await op() && await ghosts(v) === 1, 'they are there as soon as the sign-in says so, and with no ghost', { before, after: await op(), ghosts: await ghosts(v) }); await v.ctx.close();
});

part('Signing in on a page that was opened signed out', async (ok) => {
  const ctx = await L.browser.newContext({ viewport: { width: 1280, height: 860 }, extraHTTPHeaders: { 'x-visitor': 'ned@example.com' } }), page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(L.url + '/', { waitUntil: 'load' }); await page.waitForFunction(() => window._BUNDLE_READY && _idleAs === false, null, { timeout: 40000 });
  const before = await page.evaluate(() => !!document.querySelector('.usage-mark')); await signUp(page, 'ned@example.com', 'Ned');
  const came = await page.waitForSelector('.usage-mark', { timeout: 20000 }).then(() => true, () => false);
  ok(!before && came, 'what is there for somebody with an account comes at once, not at the next refresh', { before, came }); ok(!errors.length, 'no page errors', errors.slice(0, 3)); await ctx.close();
});

/* Four at a time, and said in order. */
const said = parts.map(() => []); let next = 0;
await Promise.all([1, 2, 3, 4].map(async () => { while (next < parts.length) { const i = next++; try { await parts[i].run((...a) => said[i].push(a)); } catch (e) { said[i].push([false, 'it ran to its end', String((e && e.stack) || e).slice(0, 500)]); } } }));
parts.forEach((p, i) => { section(p.title); said[i].forEach(a => ok(...a)); });
await L.close(); report(); done();
