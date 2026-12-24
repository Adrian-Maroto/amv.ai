/* THE FIRST PAINT IS THE PAGE THAT STAYS (owner, Dec 23, queue 69: "it does like 2 refreshes ... like
   it's a loader and then another loader").

   The screen was loaded once by then, and filming a refresh showed that the page AROUND the loader still
   changed under it: dark and then light, left to right and then mirrored, English and then German; Studio
   and Coding in AMV's own frame first, the plans with a side bar they do not have, Settings as a page of
   rows and then a window with a loader of its own. All of that is on this device or in the address, so it
   is applied before anything is drawn (src/boot/boot.js) - by a second reading of the same rules, which
   is why this holds the two to each other:
   - the app's code is held back, and every visible thing in the frame - its place, its colours, its size,
     its words, what is pressed - is read at the first paint and again when all is here: the same;
   - in between, on no frame drawn, is it anything else; and there is one loader from first to last;
   - every address has the loader of the screen it opens, signed in and signed out;
   - the widget on somebody's site and a shared chat never show AMV's own frame, and the widget is white;
   - what is on its way further down than anybody can see holds no loader up;
   - the team's screen is itself at once, and an answer that comes late is not drawn over another screen. */
import { wholeSite } from '../lib/whole-site.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const L = await wholeSite();

/* Written down on every frame the page draws: where the frame's parts stand, which way and in which
   language the page reads, its size, its colours, the word beside the way back and the entry that is lit;
   and each time a loader appears. */
const WATCH = () => {
  const w = window.__seen = { frames: [], ghosts: 0, at: [] }; let last = '', was = false;
  document.addEventListener('readystatechange', () => { if (document.readyState === 'interactive') w.boot = document.documentElement.dataset.gh; });
  const box = (s) => { const e = document.querySelector(s); if (!e) return '-'; const c = getComputedStyle(e), r = e.getBoundingClientRect(); return c.display === 'none' || c.visibility === 'hidden' || !r.width || !r.height ? '-' : [r.x, r.y, r.width, r.height].map(Math.round).join(); };
  const seen = (id) => { const e = document.getElementById(id), c = e && getComputedStyle(e); return !!e && c.display !== 'none' && +c.opacity > .05; };
  const look = () => {
    const D = document.documentElement, b = document.body;
    if (b && document.getElementById('ovr')) {
      const c = getComputedStyle(b);
      const s = [box('#anav'), box('#sb'), box('#ws-side'), box('#bottom-nav'), D.lang, D.dir || 'ltr', D.style.getPropertyValue('--fs-scale'), c.backgroundColor, c.getPropertyValue('--accent'), (document.querySelector('.nav-crumb-t') || {}).textContent || '', [...document.querySelectorAll('.snb.on')].filter(e => e.offsetParent).map(e => e.dataset.tab).join()].join(' | ');
      if (s !== last) w.frames.push(last = s);
      /* The first moment the Settings window is there: is what stands in it the loader, all over it? */
      const win = document.querySelector('.settings-shell'), over = win && document.querySelector('#set-gh .gh'); if (win && !w.win) w.win = [box('.settings-shell'), seen('set-gh') ? box('#set-gh') : '-', over ? over.children.length : 0];
      const now = seen('vc-load') || seen('set-gh'); if (now && !was) w.ghosts++; if (now !== was) w.at.push([now ? 'on' : 'off', Math.round(performance.now())]); was = now;
    }
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
};
/* Every visible thing in the frame: its place, colours, size, its own words, its hint, whether it is lit. */
const READ = () => {
  const out = {}, D = document.documentElement, b = document.body;
  const path = (e) => e.id ? '#' + e.id : path(e.parentElement) + '>' + e.tagName.toLowerCase() + ':' + [...e.parentElement.children].indexOf(e);
  const one = (e) => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); if (c.display === 'none' || c.visibility === 'hidden' || !r.width || !r.height) return null;
    return { at: [r.x, r.y, r.width, r.height].map(n => Math.round(n)).join(' '), ground: c.backgroundColor, ink: c.color, size: c.fontSize, words: [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.nodeValue.trim()).join(''), hint: e.placeholder || '', lit: e.classList.contains('on'), src: e.tagName === 'IMG' ? e.src.length : 0 }; };
  for (const id of ['#anav', '#sb', '#ws-side', '#bottom-nav', '#mc']) {
    const r = document.querySelector(id), v = r && one(r); if (!v) continue; out[id] = v; if (id === '#mc') continue;
    for (const e of r.querySelectorAll('*')) if (!(e.closest('svg') && e.tagName.toLowerCase() !== 'svg' && e.tagName.toLowerCase() !== 'text') && !e.closest('#hist')) { const x = one(e); if (x) out[path(e)] = x; }
  }
  out.page = { lang: D.lang, dir: D.dir || 'ltr', still: D.classList.contains('reduce-motion'), scale: D.style.getPropertyValue('--fs-scale'), frame: [...b.classList].filter(c => /^(light|sb-rail|ws-on|ws-studio|pay-full|ws-side-cl|ws-side-open)$/.test(c)).sort().join(' '), accent: b.dataset.accent || '', ground: getComputedStyle(b).backgroundColor };
  const g = document.querySelector('#vc-load .gh'), s = document.querySelector('.settings-shell'), m = document.getElementById('set-modal'), R = (e) => { if (!e) return ''; const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); };
  return { out, shape: D.dataset.gh, loader: R(g), win: R(s), still: m ? getComputedStyle(m).animationName : '', bars: document.querySelectorAll('#ws-side .gh-rec i').length };
};
/* What is allowed to arrive: the entries of Studio's side bar in place of its bars, the four of a phone's
   bar, the heading over the chats once there are some; and Settings, on a phone, is all there is. */
const later = (id, k) => /^#((ws-side|bottom-nav)>|ws-rec|hist-(header|fold))/.test(id) || (k.tab === 'settings' && k.w === 390 && id === '#mc');
const differs = (a, b, k) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(id => !later(id, k)).flatMap(id => {
  const x = a[id], y = b[id]; if (!x || !y) return [(x ? 'gone ' : 'new ') + id + ' ' + JSON.stringify(x || y).slice(0, 140)];
  const d = Object.keys(y).filter(f => String(x[f]) !== String(y[f])); return d.length ? [id + ' ' + d.map(f => f + ': ' + x[f] + ' -> ' + y[f]).join(', ').slice(0, 200)] : [];
});
/* Two things somebody has made, one of them open. */
const WORK = (id) => {
  const now = Date.now(), html = '<!doctype html><html lang="en"><title>Menu</title><h1>Menu</h1><p>Sourdough 6</p>';
  _SESSIONS = [{ id: 'w1', kind: 'dev', title: 'Bakery site', updated: now, state: { log: [{ role: 'user', text: 'Make a bakery site' }, { role: 'ai', text: 'I made a page for your bakery.' }], project: { 'index.html': { content: html } }, activePath: 'index.html', name: 'Bakery site' } },
    { id: 'w2', kind: 'studio', title: 'Menu', updated: now, state: { artifacts: [{ id: 'a1', type: 'page', name: 'Menu', brief: 'A menu page', html, history: [{ brief: 'A menu page', html, ts: now, said: 'I made a menu page.' }] }], activeId: 'a1' } }];
  _persistSessions(); _sessResume(id);
};
const near = (a, b) => { const x = a.split(',').map(Number), y = b.split(',').map(Number); return x.length === 4 && y.length === 4 && x.every((n, i) => Math.abs(n - y[i]) < 4); };
/* A chat of an hour ago. */
const CHAT = () => { const c = newConvObj('Bread'); c.msgs = [{ r: 'u', c: 'How do I bake bread?' }, { r: 'a', c: 'Mix, rest, fold, bake.' }]; S.convs = [c]; S.cur = c.id; saveUserConvs(S.user.email, S.convs); };
const PIC = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const visit = async (email, more) => { const v = await L.visitor(email, { init: WATCH, colorScheme: 'dark', serviceWorkers: 'block', ...more }); await v.calm(); await v.page.evaluate(() => { try { closeOvr(); } catch (e) {} }); return v; };
const leave = async (v) => { await v.page.evaluate(() => { for (const x of Object.keys(localStorage)) if (x !== 'amv_cookie_consent') localStorage.removeItem(x); sessionStorage.clear(); }); await v.ctx.clearCookies(); };

const parts = [], part = (title, run) => parts.push({ title, run });
/* One refresh, with the app's code held back until the first paint has been read. */
const refreshed = async (ok, v, name, k) => {
  const { page } = v; await page.setViewportSize({ width: k.w || 1280, height: k.h || 860 }); await page.emulateMedia({ colorScheme: k.scheme || 'dark' });
  if (k.guest) await leave(v);
  await page.evaluate((k) => {
    for (const x of ['amv_theme', 'amv_accent', 'amv_lang', 'amv_sb_rail', 'amv_reduce_motion']) localStorage.removeItem(x);
    for (const [x, y] of Object.entries(k.device || {})) localStorage.setItem(x, y);
    if (k.guest) return;
    saveStr('amv_fs', k.size || '14'); saveStr('amv_pfp_' + S.user.email, k.pic || '');
    const u = JSON.parse(localStorage.getItem('amv_user')); u.name = 'name' in k ? k.name : 'Kim'; localStorage.setItem('amv_user', JSON.stringify(u));
  }, k);
  if (k.talk) await page.evaluate(CHAT); if (k.start) await page.evaluate(() => newChat());
  if (k.temp) await page.evaluate(() => { startTempChat(); getCurConv().msgs.push({ r: 'u', c: 'Hello' }, { r: 'a', c: 'Hello.' }); renderChatMsgs(); });
  if (k.work) await page.evaluate(WORK, k.work); else if (k.tab) await page.evaluate((t) => setTab(t), k.tab);
  await v.calm();
  let go; const held = new Promise(r => { go = r; }), file = /\/app\.[0-9a-f]+\.js/, hold = async (r) => { await held; await r.continue().catch(() => {}); };
  await page.route(file, hold);
  if ('hash' in k) { await page.goto('about:blank'); await page.goto(L.url + '/' + k.hash, { waitUntil: 'commit' }); } else await page.reload({ waitUntil: 'commit' });
  await page.waitForFunction(() => document.getElementById('ovr') && performance.getEntriesByType('paint').length, null, { timeout: 30000 }); await page.waitForTimeout(120);
  const a = await page.evaluate(READ), early = await page.evaluate(() => ({ app: !!window._BUNDLE_READY, loader: window.__seen.ghosts })); go();
  await page.waitForFunction(() => window._BUNDLE_READY && document.getElementById('vc').firstElementChild && !window.__seen.at.at(-1)[0].startsWith('on'), null, { timeout: 40000 }); await v.calm(700); await page.unroute(file, hold);
  const b = await page.evaluate(READ), s = await page.evaluate(() => ({ ...window.__seen, says: _ghostShape(S.tab), tab: S.tab })), d = differs(a.out, b.out, k);
  ok(!early.app && early.loader === 1 && Object.keys(a.out).length > (k.bare ? 1 : 12) && !d.length, name + ': what was there first is there at the end', { app: early.app, loader: early.loader, n: Object.keys(a.out).length, d: d.slice(0, 8) });
  ok(s.frames.length === 1, 'and nothing else on any frame between', s.frames.slice(0, 4));
  ok(s.ghosts === 1 && a.shape === k.shape && s.says === k.shape, 'one loader, of the shape of this screen (' + k.shape + ')', { ghosts: s.ghosts, at: s.at, first: a.shape, app: s.says, tab: s.tab });
  return { a, b, s, page: a.out.page };
};
const own = (title, email, list, more) => part(title, async (ok) => { const v = await visit(email); for (const [name, k, then] of list) { const r = await refreshed(ok, v, name, k); if (then) then(ok, r); } ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close(); });

own('The theme, the colour, the size, the language', 'kim@example.com', [
  ['The light theme', { device: { amv_theme: 'light' }, tab: 'chat', shape: 'home' }, (ok, r) => ok(r.page.frame === 'light' && r.page.ground !== 'rgb(0, 0, 0)', 'light from the first moment', r.page)],
  ['The device’s own theme, light; another accent, larger text, nothing moving', { device: { amv_theme: 'system', amv_accent: 'rose', amv_reduce_motion: '1' }, size: '18', scheme: 'light', tab: 'chat', shape: 'home' }, (ok, r) => ok(r.page.frame === 'light' && r.page.accent === 'rose' && +r.page.scale > 1.2 && r.page.still, 'all four from the first moment', r.page)],
  ['Arabic', { device: { amv_lang: 'ar' }, tab: 'chat', shape: 'home' }, (ok, r) => ok(r.page.dir === 'rtl' && r.page.lang === 'ar' && /[\u0600-\u06ff]/.test(JSON.stringify(r.a.out)), 'mirrored and in Arabic from the first moment', r.page)],
  ['Somebody without a name', { name: '', tab: 'chat', shape: 'home' }],
  ['A conversation, by somebody with a picture', { talk: 1, pic: PIC, tab: 'chat', shape: 'talk' }, (ok, r) => ok(Object.keys(r.a.out).some(k => /^#nav-av>img/.test(k)), 'their picture, not a letter that turns into it')],
  ['The start of a chat, for somebody who has chats', { start: 1, tab: 'chat', shape: 'again' }],
  ['A temporary chat, which a refresh does not keep', { temp: 1, shape: 'again' }],
]);
own('The screens with a frame of their own', 'lea@example.com', [
  ['The library in Coding', { tab: 'script', shape: 'cards' }],
  ['An open design, in Arabic', { device: { amv_lang: 'ar' }, work: 'w2', shape: 'work' }, (ok, r) => ok(r.a.bars === 9 && /ws-on ws-studio/.test(r.page.frame), 'Studio’s own side bar, with bars where its entries will be', [r.a.bars, r.page.frame])],
  ['An open project in Coding', { work: 'w1', shape: 'talk' }],
  ['The plans', { tab: 'plans', bare: 1, shape: 'plans' }, (ok, r) => ok(!r.a.out['#sb'] && !r.a.out['#anav'] && /pay-full/.test(r.page.frame), 'none of AMV’s frame around them, from the first moment', Object.keys(r.a.out))],
  ['Paying', { tab: 'upgrade', bare: 1, shape: 'rows' }],
]);
own('Settings, which is a window', 'max@example.com', [
  ['Settings, light', { device: { amv_theme: 'light' }, tab: 'settings', shape: 'win' }, (ok, r) => {
    ok(r.a.loader && r.a.loader === r.b.win && r.b.still === 'none', 'its loader is the window itself, in its place, and the window does not open a second time', [r.a.loader, r.b.win, r.b.still]);
    ok(near(r.s.win[0], r.s.win[1]) && r.s.win[2] === 12, 'and from the moment the window is there, the loader stands all over it', r.s.win);
  }],
  ['Settings, in Arabic', { device: { amv_lang: 'ar' }, tab: 'settings', shape: 'win' }],
  ['Crew, in Japanese', { device: { amv_lang: 'ja' }, tab: 'crew', shape: 'cards' }, (ok, r) => ok(Object.values(r.a.out).some(x => x.lit), 'its entry is lit from the first moment')],
  ['Handoff, with the side bar hidden', { device: { amv_sb_rail: '1' }, tab: 'handoff', shape: 'rows' }, (ok, r) => ok(/sb-rail/.test(r.page.frame), 'hidden from the first moment', r.page)],
  ['Team', { tab: 'team', shape: 'rows' }],
]);
own('On a phone, on a tablet, and signed out', 'ida@example.com', [
  ['A phone', { w: 390, h: 844, tab: 'chat', shape: 'home' }],
  ['A phone: Studio, in Arabic', { w: 390, h: 844, device: { amv_lang: 'ar' }, tab: 'studio', shape: 'cards' }],
  ['A phone: Settings', { w: 390, h: 844, tab: 'settings', shape: 'win' }],
  ['A tablet: Crew', { w: 820, h: 1180, tab: 'crew', shape: 'cards' }],
  ['Signed out, in German', { guest: 1, device: { amv_lang: 'de' }, hash: '', shape: 'home' }, (ok, r) => ok(/Registrieren/.test(JSON.stringify(r.a.out)) && !/Sign up/.test(JSON.stringify(r.a.out)), 'with the two ways in, in German, from the first moment')],
  ['Signed out, at Studio’s address', { guest: 1, hash: '#/studio', shape: 'home' }, (ok, r) => ok(!/ws-on/.test(r.page.frame), 'which needs an account: the chat, not Studio’s frame first', r.page)],
]);

/* The app's own list of addresses, so one added to it is asked here too. */
for (const guest of [false, true])
  part('Every address, ' + (guest ? 'signed out' : 'signed in') + ': the loader of the screen it opens', async (ok) => {
    const v = await visit((guest ? 'gus' : 'tom') + '@example.com'), { page } = v, slugs = await page.evaluate(() => [...new Set([...Object.values(_URL_TABS), 'design', 'script', 'family', 'nothing'])]); if (guest) await leave(v); else { await page.evaluate(CHAT); await v.calm(); } await page.close();
    ok(slugs.length > 20, 'all of them', slugs.length); const wrong = [], left = slugs.map(s => '/#/' + s).concat('/', '/crew', '/studio', '/family');
    await v.ctx.route(u => /^\/(crew|studio|family)$/.test(u.pathname), async (r) => r.fulfill({ response: await r.fetch({ url: L.url + '/' }) }));
    /* Each in a tab of its own, which has nothing left in it from another screen. */
    await Promise.all([1, 2, 3].map(async () => {
      while (left.length) { const at = left.shift(), p = await v.ctx.newPage(); p.on('pageerror', e => wrong.push(String(e))); await p.goto(L.url + at, { waitUntil: 'load' }); await p.waitForFunction(() => window._BUNDLE_READY, null, { timeout: 30000 });
        const r = await p.evaluate(() => ({ boot: window.__seen.boot, app: _ghostShape(S.tab), tab: S.tab })); if (!r.boot || r.boot !== r.app) wrong.push(at + ' ' + JSON.stringify(r)); await p.close(); } }));
    ok(!wrong.length, 'the first script and the app name the same one', wrong); await v.ctx.close();
  });

part('The loader stands where the page will', async (ok) => {
  const v = await visit('joy@example.com'), { page } = v, off = []; let n = 0;
  const look = async (page, w, t) => {
      await page.waitForFunction((t) => t === 'chat' ? document.getElementById('mta') : document.querySelector('#vc .cj, #vc .vi:not(.lz-wait), #vc .upg') && !document.querySelector('#vc [data-wait]'), t, { timeout: 20000 }); await page.waitForTimeout(60);
      const r = await page.evaluate((t) => {
        document.documentElement.dataset.gh = _ghostShape(S.tab); const g = document.getElementById('vc-load'), was = g.classList.contains('on'); g.classList.add('on'); const b = [...g.querySelectorAll('.gh i')].map(x => x.getBoundingClientRect()).filter(r => r.width), l = [Math.min(...b.map(r => r.left)), Math.max(...b.map(r => r.right)), t === 'chat' ? b[1].top : b[0].top]; g.classList.toggle('on', was);
        let e = document.getElementById('mta'); if (t === 'chat') while (!(parseFloat(getComputedStyle(e).borderTopWidth) && e.offsetWidth > 300)) e = e.parentElement; else e = document.querySelector('#vc .cj, #vc .vi, #vc .upg');
        const c = getComputedStyle(e), p = t === 'chat' ? [0, 0] : [parseFloat(c.paddingLeft), parseFloat(c.paddingRight)], r = e.getBoundingClientRect(), h = document.querySelector('#vc h1, #vc h2'); return [document.documentElement.dataset.gh, l[0] - r.left - p[0], l[1] - r.right + p[1], t === 'chat' ? l[2] - r.top : t === 'upgrade' ? 0 : l[2] - h.getBoundingClientRect().top].map(x => typeof x === 'number' ? Math.round(x) : x); }, t);
      n++; if (Math.abs(r[1]) > 2 || Math.abs(r[2]) > 2 || Math.abs(r[3]) > (t === 'chat' ? 3 : 24)) off.push([w, t, ...r].join(' ')); return r[0]; };
  /* The chat's start, for somebody new, for somebody who has chats, and for somebody signed out. */
  const p = await (await L.browser.newContext({ viewport: { width: 1280, height: 860 } })).newPage(); await p.goto(L.url + '/', { waitUntil: 'load' }); await p.waitForFunction(() => window._BUNDLE_READY); await p.waitForTimeout(300);
  const starts = [await look(p, 'signed out', 'chat'), await look(page, 1280, 'chat')]; await page.evaluate(CHAT); await page.evaluate(() => newChat()); starts.push(await look(page, 1280, 'chat')); await p.context().close();
  ok(starts.join() === 'home,home,again' && !off.length, 'the greeting and the box: somebody signed out, somebody new, and somebody who has chats', { starts, off });
  for (const w of [820, 1280, 1700]) { await page.setViewportSize({ width: w, height: 860 });
    for (const t of ['chat', 'crew', 'integrations', 'tasks', 'usage', 'memory', 'help', 'team', 'handoff', 'upgrade']) { await page.evaluate((t) => setTab(t), t); await look(page, w, t); } }
  ok(n === 33 && !off.length, 'the chat, and the column and the title of nine more screens, at three widths', { n, off }); await v.ctx.close();
});

part('Signing out in the middle of a conversation', async (ok) => {
  const v = await visit('sam@example.com'), { page } = v; await page.evaluate(CHAT); await page.evaluate(() => { setTab('chat'); window.__before = 1; }); await v.calm();
  /* A second tab, in the same conversation. It signs out, and the first one ends by itself. */
  const other = await v.ctx.newPage(); await other.goto(L.url + '/', { waitUntil: 'load' }); await other.waitForFunction(() => window._BUNDLE_READY && AMV_API.token, null, { timeout: 30000 });
  await other.evaluate(() => { loadConv(S.convs.find(c => c.msgs.length).id); window.__before = 1; }); await v.calm();
  const was = [await page.evaluate(() => _ghostShape('chat')), await other.evaluate(() => _ghostShape('chat'))], now = []; await other.evaluate(() => { signOut(); });
  for (const p of [page, other]) { await p.waitForFunction(() => !window.__before && window._BUNDLE_READY && document.getElementById('mta'), null, { timeout: 30000 }); now.push(await p.evaluate(() => [window.__seen.boot, _ghostShape(S.tab), !!(S.user && S.user.email)].join())); }
  ok(was.join() === 'talk,talk' && now.every(x => x === 'home,home,false'), 'in either tab, the page after it begins as itself, not as the conversation of whoever was here', { was, now }); await v.ctx.close();
});

part('The widget on somebody’s site, and what somebody was sent', async (ok) => {
  const v = await visit('eva@example.com'), { page } = v; await leave(v); let go = () => {}, held; await page.route(/\/app\.[0-9a-f]+\.js/, async (r) => { await held; await r.continue().catch(() => {}); });
  for (const [name, hash, white] of [['The widget', '#embed=1&k=pk_x', true], ['A shared chat', '#share=abc', false], ['A shared page', '#art=abc', false]]) {
    held = new Promise(r => { go = r; }); await page.goto('about:blank'); await page.goto(L.url + '/' + hash, { waitUntil: 'commit' });
    await page.waitForFunction(() => document.getElementById('ovr') && document.readyState !== 'loading', null, { timeout: 30000 });
    const see = () => page.evaluate(() => ({ app: !!(document.getElementById('app') || {}).offsetWidth, ground: getComputedStyle(document.body).backgroundColor, frames: window.__seen.frames.filter(f => !f.startsWith('- | - | - | - |')) }));
    const a = await see(); go(); await page.waitForFunction(() => window._BUNDLE_READY, null, { timeout: 30000 }); await page.waitForTimeout(500); const b = await see();
    ok(!a.app && !b.app && !b.frames.length, name + ': none of AMV’s own frame, at any moment', { a, b });
    if (white) ok(a.ground === 'rgb(255, 255, 255)' && b.ground === a.ground, 'and white, as the panel it is in', [a.ground, b.ground]);
  }
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

part('What holds a loader up', async (ok) => {
  const v = await visit('ann@example.com'), { page } = v;
  /* By what comes before what, never by the clock: a busy machine is slow at everything. */
  const run = (top, most, gone) => page.evaluate(async ([top, most, gone]) => {
    const g = document.createElement('div'), over = document.createElement('div'), row = document.createElement('div'), on = () => g.classList.contains('on'), out = {}, wait = (ms) => new Promise(r => setTimeout(r, ms)); g.style.cssText = 'position:fixed;inset:0;pointer-events:none'; over.style.cssText = 'position:absolute;inset:0;pointer-events:none'; row.className = 'skel'; row.style.cssText = 'position:absolute;height:20px;width:100px;top:' + top + 'px'; over.append(row); document.body.append(over, g);
    const t = performance.now(); _ghostRun(g, over, 60, most);
    if (gone) { await wait(gone); out.held = on(); row.remove(); }
    while (on() && performance.now() - t < 20000) await wait(20); out.went = !on(); out.after = Math.round(performance.now() - t); over.remove(); g.remove(); return out;
  }, [top, most, gone]);
  const [below, came, never] = await Promise.all([run(4000, 60000), run(100, 60000, 700), run(100, 900)]);
  ok(below.went, 'something on its way further down than anybody can see: nothing', below);
  ok(came.held && came.went, 'something on its way in sight: until it is here', came);
  ok(never.went && never.after >= 900, 'and no longer than its limit when it does not come', never);
  await page.evaluate(() => setTab('settings')); await page.waitForSelector('.settings-shell');
  ok(await page.evaluate(() => getComputedStyle(document.getElementById('set-modal')).animationName !== 'none'), 'Settings opened by a press does open'); await v.ctx.close();
});

part('The team’s screen', async (ok) => {
  const v = await visit('uma@example.com'), { page } = v; await page.evaluate(() => setTab('chat')); await v.calm();
  const at = () => page.evaluate(() => ({ tab: S.tab, team: !!document.querySelector('#vc [data-team-wait], #vc .team-land, #vc #team-card, #vc #team-create-btn'), chat: !!document.querySelector('#vc #mta') }));
  const press = () => page.evaluate(() => { setTab('team'); return { waits: !!document.querySelector('#vc [data-team-wait] .skel'), chat: !!document.querySelector('#vc #mta') }; });
  const g = v.gate(/^\/team/), now = await press();
  ok(now.waits && !now.chat, 'pressed, it is there at once, with rows where the team will be', now); await page.waitForTimeout(300);
  await page.evaluate(() => setTab('chat')); await page.waitForTimeout(100); g.open(); await v.calm(); const back = await at();
  ok(g.held >= 1 && back.tab === 'chat' && back.chat && !back.team, 'its answer comes after somebody went back to the chat: the chat stays', { held: g.held, ...back });
  /* It is asked for a few times before AMV gives up: that is when it could be drawn over the chat. */
  await page.evaluate(() => { const get = AMVTeam.get.bind(AMVTeam); AMVTeam.get = () => { const p = get(); window.__team = p.then(() => 'answered', () => 'given up'); return p; }; });
  const h = v.gate(/^\/team/); await press(); await page.waitForTimeout(300); await page.evaluate(() => setTab('chat')); v.down(/^\/team/); h.open(); const how = await page.evaluate(() => window.__team); await page.waitForTimeout(100); v.down(null); const lost = await at();
  ok(h.held >= 1 && how === 'given up' && lost.chat && !lost.team, 'and so when it could not be fetched', { held: h.held, how, ...lost });
  await press(); await v.calm(); const there = await at(); ok(there.team && !there.chat && !(await page.evaluate(() => document.querySelector('#vc [data-team-wait]'))), 'waited for, it comes', there);
  ok(!v.errors.length, 'no page errors', v.errors.slice(0, 3)); await v.ctx.close();
});

/* Four at a time, and said in order. */
const said = parts.map(() => []); let next = 0;
await Promise.all([1, 2, 3, 4].map(async () => { while (next < parts.length) { const i = next++; try { await parts[i].run((...a) => said[i].push(a)); } catch (e) { said[i].push([false, 'it ran to its end', String((e && e.stack) || e).slice(0, 500)]); } } }));
parts.forEach((p, i) => { section(p.title); said[i].forEach(a => ok(...a)); });
await L.close(); report(); done();
