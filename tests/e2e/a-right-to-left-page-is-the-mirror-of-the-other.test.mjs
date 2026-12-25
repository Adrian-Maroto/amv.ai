/* A RIGHT-TO-LEFT PAGE IS THE MIRROR OF THE OTHER (Dec 22).

   In Arabic and Urdu the page was turned by the browser and half turned back by the
   sheet: a list's numbers were off the edge, a table's columns touched, a close button
   sat on the title, toggles and chips were where English had them. Each had passed
   every check there was - on screen, uncovered, big enough.

   So the whole of it is measured at once. The same words are laid out both ways - the
   same words, so nothing can be longer - and everything on the second page must stand
   where a mirror would put it. Whatever does not has a side written into it. The one
   thing left out is the name AMV.AI, which is written left to right everywhere. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const ANSWER = [{ r: 'u', c: 'What are the best cities, with prices?' }, { r: 'a', c: 'The best are:\n\n1. **Marrakech** - from $40 a night.\n2. Fes.\n\n| City | Price |\n|---|---|\n| Fes | 35 |\n\nThat is all.' }];
const tab = (t) => `setTab('${t}')`, pane = (p) => `(async()=>{ closeOvr(); setTab('settings'); for (let i = 0; i < 40 && !document.querySelector('#set-pane'); i++) await new Promise(r => setTimeout(r, 50)); S.settingsPane='${p}'; renderSetPane(); })()`;
const DRAFT = `(async()=>{ const now = Date.now(), at = { readyAt: now, startedAt: now, expiresAt: now + 6 * 864e5 };
  Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => true }); AMV_API.jobs = async () => [];
  AMV_API.approvals = async () => [{ id: 'a1', icon: '✉️', title: 'Every Friday write what we shipped', actionType: 'review', resultType: 'message', sendTo: { by: 'slack', to: '#team' }, way: { by: 'slack', to: '#team', via: 's', name: 'Slack', account: 'dana', ready: true }, note: 'I could not check the orders.', result: { type: 'message', body: 'We shipped the new shelves page.' }, digest: 'd'.repeat(32), ...at }];
  store('amv_cw_approvals', []); await _crewSyncLive(); setTab('crew'); for (let i = 0; i < 100 && !document.querySelector('.apv-card'); i++) await new Promise(r => setTimeout(r, 50)); })()`;
const SCREENS = {
  'the start of a chat': tab('chat'),
  'an answer': `(async()=>{ const c = newConvObj('Shelves'); c.msgs = ${JSON.stringify(ANSWER)}; S.convs = [c]; S.cur = c.id; setTab('chat'); renderHist(); renderChatMsgs(); })()`,
  'the menu': `(async()=>{ if (innerWidth < 900 && document.getElementById('sb').classList.contains('cl')) toggleSb(); for (let i = 0; i < 60; i++) { const b = document.getElementById('sb').getBoundingClientRect(); if (b.left >= -1 && b.right <= innerWidth + 1) break; await new Promise(r => setTimeout(r, 50)); } })()`,
  Crew: `(async()=>{ if (innerWidth < 900 && !document.getElementById('sb').classList.contains('cl')) toggleSb(); await _loadCrewView(); store('amv_cw_jobs', _cwJobs().map((j, i) => ({ ...j, on: i % 2 === 0 }))); setTab('crew'); for (let i = 0; i < 100 && !document.querySelector('.cj-card .cw-toggle.on'); i++) await new Promise(r => setTimeout(r, 50)); })()`,
  Tasks: tab('tasks'), Connections: tab('integrations'), Help: tab('help'), Team: tab('team'),
  'a draft': DRAFT, 'its preview': `apvPreview('a1')`, 'its editor': `(apvClose(), apvEdit('a1'))`, 'the last question': `(apvClose(), void apvQuickApprove('a1'))`,
  Settings: `(async()=>{ document.getElementById('modal-cancel')?.click(); await (${pane('account')}); })()`, Appearance: pane('appearance').replace('renderSetPane();', "renderSetPane(); await new Promise(r => setTimeout(r, 200)); document.querySelectorAll('#set-pane .sw input').forEach((x, i) => { x.checked = i % 2 === 0; });"), Billing: pane('billing'), Usage: pane('usage'), Privacy: pane('privacy'),
  /* The usage ring stands in the box once there is a server to ask, a moment after the box is drawn. */
  'the account menu': `(async()=>{ closeOvr(); setTab('chat'); for (let i = 0; i < 240 && !document.querySelector('.usage-mark'); i++) await new Promise(r => setTimeout(r, 50)); document.getElementById('nav-av').click(); })()`,
  'a page beside the chat': `(async()=>{ document.querySelectorAll('.prof-menu').forEach(m => m.remove()); const c = newConvObj('Bakery'); c.msgs = [{ r: 'u', c: 'A page for my bakery' }, { r: 'a', c: 'Here it is.\\n\\n\`\`\`html\\n<!DOCTYPE html><html><head><title>Bakery</title></head><body>Bread</body></html>\\n\`\`\`' }]; S.convs = [c]; S.cur = c.id; setTab('chat'); renderHist(); renderChatMsgs(); document.querySelector('#cm .art-card').click(); })()`,
  Coding: `(async()=>{ document.querySelectorAll('.prof-menu').forEach(m => m.remove()); _wsLibrary('script'); for (let i = 0; i < 50 && !window._wsNew; i++) await new Promise(x => setTimeout(x, 100)); _wsNew('script'); for (let i = 0; i < 50 && !document.getElementById('dev-shell'); i++) await new Promise(x => setTimeout(x, 100)); })()`,
  Studio: `(async()=>{ _wsLibrary('studio'); for (let i = 0; i < 50 && !window._wsNew; i++) await new Promise(x => setTimeout(x, 100)); _wsNew('studio'); })()`,
};
const look = () => {
  const out = {}, W = document.documentElement.clientWidth, back = document.documentElement.dir === 'rtl';
  const walk = (e, path) => {
    if (/^(SCRIPT|STYLE|IFRAME|CANVAS|PRE|CODE)$/.test(e.tagName) || e.matches('.skip-link,.chome-title,.ws-hi,.logo-wm,#toast-wrap,.scr-ghost') || (back && e.matches('[dir=ltr]'))) return;
    const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return;
    const r = e.getBoundingClientRect(); if (r.width > 1 && r.height > 1 && r.right > -5 && r.left < W + 5 && s.display !== 'inline') out[path] = [r.left, r.right, e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + '.' + String(e.className.baseVal ?? e.className).trim().split(/\s+/).slice(0, 2).join('.')];
    if (e.tagName !== 'svg') [...e.children].forEach((c, i) => walk(c, path + '/' + i));
  };
  walk(document.body, 'b'); return { W, out, on: document.querySelectorAll('.cw-toggle.on,.sw input:checked').length };
};
async function run(name, viewport) {
  const app = await bootApp({ tab: 'chat', viewport, user: { name: 'Sam', email: 's@x.com', ini: 'S' } }), { page } = app, found = [], switches = [];
  await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); saveStr('amv_plan', 'ultra'); S.plan = 'ultra';
    const st = document.createElement('style'); st.textContent = '*{animation:none!important;transition:none!important}'; document.head.appendChild(st); });
  for (const [k, js] of Object.entries(SCREENS)) {
    const got = {};
    for (const dir of ['ltr', 'rtl']) {
      await page.evaluate((d) => { document.documentElement.dir = d; dispatchEvent(new Event('resize')); }, dir);
      await page.evaluate(js); await page.waitForTimeout(380); got[dir] = await page.evaluate(look);
    }
    if (k === 'Crew' || k === 'Appearance') switches.push([k, got.ltr.on, got.rtl.on]);
    const A = got.ltr.out, B = got.rtl.out, W = got.ltr.W, off = {}, bad = [];
    for (const p in A) off[p] = B[p] && B[p][2] === A[p][2] ? Math.round(B[p][0] - (W - A[p][1])) : null;
    for (const p in A) { if (off[p] == null) continue; let up = p, par = 0; while ((up = up.slice(0, up.lastIndexOf('/'))) ) { if (off[up] != null) { par = off[up]; break; } }
      const d = off[p] - par, wider = Math.abs((B[p][1] - B[p][0]) - (A[p][1] - A[p][0])); if (Math.abs(d) > 3 && wider < 40) bad.push(A[p][2] + ' by ' + d); }
    /* A drawer closed to the left is still in the way when it lives on the right. */
    for (const p in B) if (!A[p] && !(A[p.slice(0, p.lastIndexOf('/'))] === undefined && B[p.slice(0, p.lastIndexOf('/'))]) && /#/.test(B[p][2])) bad.push(B[p][2] + ' is there only right to left');
    found.push([k, Object.keys(A).length, [...new Set(bad)]]);
  }
  const errors = app.errors.slice(0, 3); await app.close(); return { name, found, switches, errors };
}

/* The ghost of a screen (.gh) is measured on its own, below: it is over before the screens are read. */
{
  const app = await bootApp({ tab: 'chat', viewport: { width: 1000, height: 700 } }), from = {};
  for (const dir of ['ltr', 'rtl']) from[dir] = await app.page.evaluate((d) => { document.documentElement.dir = d; document.documentElement.dataset.gh = 'rows'; const g = document.getElementById('vc-load'); g.classList.add('on'); const w = g.getBoundingClientRect(), r = g.querySelector('.gh i').getBoundingClientRect(), o = [Math.round(r.left - w.left), Math.round(w.right - r.right)]; g.classList.remove('on'); return o; }, dir);
  section('The ghost of a screen'); ok(from.ltr[0] < 60 && from.ltr[1] > 200 && from.rtl[1] === from.ltr[0] && from.rtl[0] === from.ltr[1], 'its title starts where reading starts, both ways round', from); await app.close();
}
/* The wide one by itself: three pages at once are too many for a slow engine. */
for (const r of [...await Promise.all([run('On a phone', { width: 390, height: 844 }), run('On a computer', { width: 1280, height: 860 })]), await run('On a wide screen', { width: 1680, height: 1000 })]) {
  section(r.name);
  for (const [k, n, bad] of r.found) ok(n > 12 && bad.length === 0, k + ': everything stands where a mirror puts it', { things: n, off: bad.slice(0, 6) });
  ok(r.switches.length === 2 && r.switches.every(([, a, b]) => a > 0 && a === b), 'and the same switches were on, both ways round', r.switches);
  ok(r.errors.length === 0, 'no page errors', r.errors);
}
if (report('a-right-to-left-page-is-the-mirror-of-the-other') > 0) process.exitCode = 1;
done();
