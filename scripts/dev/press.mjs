/* Press every control of every screen once, as somebody signed in, against the real server:
     node scripts/dev/press.mjs crew,help,settings:billing,open:openPlanCompare
     FILE=list.txt [TYPE=1, only type] [PLAN=free] node scripts/dev/press.mjs        (one screen a line; "js:" before a line of JavaScript opens anything)
   In every box it also types, letter by letter, and says when the box does not keep what was typed or loses the caret.
   Each press starts from a clean screen. It says: errors on the page, a press after which nothing at all changed, what is
   covered by something else, and a window that Escape does not close. A person reads the list: a press on what is already
   chosen changes nothing and is right, and the first Escape closes an open list, not the window it stands in.
   Written on Dec 25 (LESSONS 837). */
const { wholeSite } = await import('../../tests/lib/whole-site.mjs'), { makeEngine } = await import('../../tests/lib/engine.mjs');
const [list = ''] = process.argv.slice(2);
const L = await wholeSite({ env: { AMV_MODEL_KEY: 'test-model-key-never-real', MODEL_API_URL: 'https://model.example', EMAIL_API_KEY: 'k', RESET_EMAIL_FROM: 'AMV <hello@amv.test>' }, counting: true });
const all = makeEngine(L.outbound, { who: L.asking, aside: () => ({ text: 'A name' }) });
const v = await L.visitor('kim@example.com'), { page } = v, cons = [];
page.on('console', m => { if (m.type() === 'error' && !/frame-ancestors|ERR_|Failed to load|429|40\d/.test(m.text())) cons.push(m.text().slice(0, 220)); });
page.on('dialog', d => d.dismiss().catch(() => 0)); page.on('filechooser', () => 0); page.setDefaultTimeout(4000); page.context().on('page', p => p !== page && p.close().catch(() => 0));
await page.setViewportSize({ width: 1440, height: 900 });
await L.env.AMV_KV.put('ent:' + v.email, JSON.stringify({ plan: process.env.PLAN || 'ultra', updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' }));
await page.evaluate(async () => { closeOvr(); await syncEntitlement(); newChat(); const c = getCurConv(); c.msgs.push({ role: 'user', content: 'Three days in Porto?' }, { role: 'assistant', content: 'Porto in May is mild.\n\n1. Ribeira\n2. The Douro\n\n```js\nconsole.log(1)\n```' }); c.title = 'Porto'; try { persistConvs(); } catch (e) {} await _scheduleTask({ detail: 'Tell me what rents did', title: 'Rents this week', repeat: 'weekly', sched: { cad: 'weekly', hour: 9, minute: 0, weekday: 1 } }).catch(() => 0); });
const go = {
  settings: async (p) => { await page.evaluate((p) => { setTab('chat'); goSettings(p); }, p); },
  open: async (f) => { await page.evaluate((f) => { setTab('chat'); window[f](); }, f); },
  ws: async (w) => { await page.evaluate(async (w) => { await _wsReady?.().catch?.(() => 0); window._wsNew ? window._wsNew(w) : _wsLibrary(w); }, w).catch(() => 0); },
  lib: async (w) => { await page.evaluate((w) => _wsLibrary(w), w); },
  js: async (x) => { await page.evaluate(async (x) => { const F = Object.getPrototypeOf(async function () {}).constructor; await new F(x)(); }, decodeURIComponent(x)); await page.waitForTimeout(500); },
  tab: async (t) => { await page.evaluate((t) => setTab(t), t); }
};
const SKIP = /cerrar sesión|español|remove from this device|clear everything|sign out|log out|delete (my )?account|sign out everywhere|erase/i;
const clean = async () => { await page.evaluate(() => { for (let i = 0; i < 4; i++) { try { closeOvr(); } catch (e) {} } document.querySelectorAll('.prof-menu,.cmdk,.cp-bg,.upg-ov,.pay-ov').forEach(e => e.remove()); try { _menuShut(); } catch (e) {} document.getElementById('set-close')?.click(); }).catch(() => 0); };
const enter = async (s) => { const i = s.indexOf(':'), k = i < 0 ? s : s.slice(0, i), a = i < 0 ? '' : s.slice(i + 1); await clean(); await (a ? go[k](a) : go.tab(k)); await v.calm(150); await page.waitForTimeout(260); };
const listed = () => page.evaluate(() => { let n = 0; const o = [], seen = {}; const top = [...document.querySelectorAll('#set-modal,#ovr.on,.upg-ov,.pay-ov,.cp-bg')].filter(e => e.checkVisibility() && e.getBoundingClientRect().width > 100).pop() || document.getElementById('vc') || document.body;
  const root = top.checkVisibility() && top.querySelector('button') ? top : document.body;
  for (const b of root.querySelectorAll('button,[role="button"],[role="tab"],[role="switch"],a[href="#"],summary,select')) { if (b.disabled || !b.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue; const r = b.getBoundingClientRect(); if (r.width < 6 || r.height < 6) continue; const t = (b.getAttribute('aria-label') || b.textContent || b.title || '').trim().replace(/\s+/g, ' ').slice(0, 60), kind = b.className.toString().split(' ')[0] + '|' + (b.dataset.dact || '') ; seen[kind] = (seen[kind] || 0) + 1; if (seen[kind] > 3) continue; b.dataset.pw = 'p' + n; o.push([n++, t, kind]); } return o; });
const state = () => page.evaluate(() => { const h = (s) => { let x = 5381; for (let i = 0; i < s.length; i++) x = (x * 33 ^ s.charCodeAt(i)) >>> 0; return x; }; const c = document.body.cloneNode(true); c.querySelectorAll('script,style').forEach(e => e.remove()); return h(c.innerHTML.replace(/ data-pw="p\d+"/g, '')) + '|' + location.href + '|' + (document.activeElement && document.activeElement.id) + '|' + scrollY + '|' + document.documentElement.className + '|' + JSON.stringify(Object.keys(localStorage).map(k => localStorage[k].length)); });
const did = new Set(); let pressed = 0, typed = 0; const said = new Set(), say = (s) => { if (!said.has(s)) { said.add(s); console.log(s); } };
await page.evaluate(() => { window.__clip = 0; try { navigator.clipboard.writeText = async () => { window.__clip++; document.body.dataset.clip = window.__clip; }; } catch (e) {} HTMLAnchorElement.prototype.click = function () { document.body.dataset.clip = (window.__clip = (window.__clip || 0) + 1); }; HTMLInputElement.prototype.click = function () { if (this.type === 'file') document.body.dataset.clip = (window.__clip = (window.__clip || 0) + 1); else HTMLElement.prototype.click.call(this); }; });
const LIST = process.env.FILE ? (await import('node:fs')).readFileSync(process.env.FILE, 'utf8').split('\n').filter(Boolean).map(l => l.startsWith('js:') ? 'js:' + encodeURIComponent(l.slice(3)) : l) : list.split(',');
const short = (s) => decodeURIComponent(s).slice(0, 70);
for (const s of LIST) {
  try { await enter(s); } catch (e) { say('ENTER ' + short(s) + '  ' + String(e.message).split('\n')[0]); continue; }
  const boxes = await page.evaluate(() => { const top = [...document.querySelectorAll('#set-modal,#ovr.on,.upg-ov,.pay-ov,.cp-bg')].filter(e => e.checkVisibility() && e.getBoundingClientRect().width > 100).pop() || document; return [...top.querySelectorAll('input,textarea')].filter(e => !e.disabled && !e.readOnly && !/checkbox|radio|file|range|color|hidden|button|submit/.test(e.type) && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 20).map((e, i) => { e.dataset.tw = 't' + i; return [i, (e.id || e.name || e.placeholder || e.className).slice(0, 50), e.type]; }); });
  for (const [i, name, type] of boxes) {
    if (did.has('type ' + name)) continue; did.add('type ' + name);
    const want = { number: '12', date: '', time: '', email: 'an@b.co', tel: '12', url: 'https://a.b' }[type] ?? 'Rents 12'; if (!want) continue;
    if (!(await page.evaluate((i) => { const e = document.querySelector('[data-tw="t' + i + '"]'); if (!e || !e.isConnected) return false; e.scrollIntoView({ block: 'center' }); e.focus(); e.select(); window.__tw = e; return document.activeElement === e; }, i))) { say('GONE ' + short(s) + '  the box "' + name + '" was drawn again'); continue; }
    for (const k of want) { await page.keyboard.type(k); await page.waitForTimeout(25); }
    const got = await page.evaluate(() => { const e = window.__tw; return [e.isConnected, document.activeElement === e, document.activeElement && document.activeElement.value]; }); typed++;
    if (got[2] !== want) say('TYPED ' + short(s) + '  "' + name + '" (' + type + ') wanted "' + want + '" and holds "' + got[2] + '"' + (got[0] ? '' : ', drawn again') + (got[1] ? '' : ', lost the caret'));
  }
  if (process.env.TYPE) { for (const e of v.errors.splice(0)) say('ERROR ' + short(s) + '  typing  ' + String(e).slice(0, 220)); console.log('done ' + short(s) + ' ' + boxes.length); continue; }
  const L1 = await listed(); v.errors.length = 0; cons.length = 0;
  for (const [i, t, kind] of L1) {
    if (SKIP.test(t) || did.has(kind + t)) continue; did.add(kind + t);
    try { await enter(s); await listed(); } catch (e) { say('ENTER ' + short(s) + '  ' + String(e.message).split('\n')[0]); break; }
    const has = await page.evaluate((i) => { const b = document.querySelector('[data-pw="p' + i + '"]'); return b ? (b.getAttribute('aria-label') || b.textContent || b.title || '').trim().replace(/\s+/g, ' ').slice(0, 60) : null; }, i);
    if (has !== t) continue;
    const a = await state(), asked = v.all.length; pressed++;
    try { await page.locator('[data-pw="p' + i + '"]').first().click({ timeout: 1500 }); } catch (e) { say('CANNOT PRESS ' + short(s) + '  "' + t + '" ' + kind + '  ' + (/intercepts/.test(e.message) ? 'covered by ' + (e.message.match(/<[^>]{0,120}>[^<]{0,30}.{0,60}intercepts/) || [''])[0].slice(0, 150) : String(e.message).split('\n')[0])); continue; }
    await page.waitForTimeout(240); let b = await state().catch(() => 'moved'); if (a === b && v.all.length === asked) { await page.waitForTimeout(700); b = await state().catch(() => 'moved'); if (a === b && v.all.length === asked) say('NOTHING ' + short(s) + '  "' + t + '" ' + kind); }
    for (const e of v.errors.splice(0)) say('ERROR ' + short(s) + '  "' + t + '"  ' + String(e).slice(0, 220));
    for (const e of cons.splice(0)) say('CONSOLE ' + short(s) + '  "' + t + '"  ' + e);
    const raw = await page.evaluate(() => (document.body.innerText.match(/.{0,30}(undefined|\[object |NaN|\{0\}).{0,20}/) || [''])[0]).catch(() => ''); if (raw) say('RAW ' + short(s) + '  "' + t + '"  ' + raw);
    if (!(await page.evaluate(() => typeof S !== 'undefined' && !!S.user).catch(() => false))) { say('LEFT THE PAGE ' + short(s) + ' "' + t + '"'); await page.waitForFunction(() => typeof S !== 'undefined' && S.user, null, { timeout: 8000 }).catch(() => 0); }
    const over = await page.evaluate(() => document.getElementById('ovr')?.classList.contains('on') || [...document.querySelectorAll('.upg-ov,.pay-ov,.cp-bg')].some(e => e.checkVisibility())).catch(() => false);
    if (over) { await page.keyboard.press('Escape'); await page.waitForTimeout(200); const still = await page.evaluate(() => [...document.querySelectorAll('#ovr.on,.upg-ov,.pay-ov,.cp-bg')].filter(e => e.checkVisibility() && +getComputedStyle(e).opacity > .5).map(e => (e.id || e.className) + ' ' + e.innerText.slice(0, 40).replace(/\s+/g, ' ')).join()).catch(() => ''); if (still) say('ESCAPE LEAVES ' + short(s) + '  "' + t + '"  ' + still); }
  }
  console.log('done ' + short(s) + ' ' + L1.length);
}
console.log(pressed + ' controls pressed, ' + typed + ' boxes typed in'); process.exit(0);
