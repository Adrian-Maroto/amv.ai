/* NOTHING ON SCREEN IS CUT OFF OR COVERED (CHAT-AUDIT row 75, Dec 19).

   There was no automated look at screens - only screenshots read by eye, so
   what broke between looks stayed broken: the side panel's "Open in Dev" ran
   off the panel at 1280px and off a phone screen, and on a phone the first
   message of every chat covered "Upgrade" and sat under the study icon.

   Pixel comparison against saved pictures is flaky (a font hint or an
   anti-aliased edge fails it), and a flaky check is one somebody deletes.
   This measures the thing itself instead: on every main screen, the common
   windows, Coding, Studio and each Settings pane, at a phone's width and a
   computer's (and a tablet's, in light), every visible control is
   - on screen (or in a row that scrolls sideways, or a closed drawer),
   - not cut by a box that hides its overflow,
   - and not under anything else, asked of the page at the control's centre -
     except behind an open window, which is meant to be in front.
   Controls scrolled under the top or bottom bar, inside a closed section, or
   faded out (hover rows, the plan line once scrolled) are not in front of
   anybody and are not counted. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 860 }, user: { name: 'Sam', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); });
const probe = (pg = page) => pg.evaluate(() => {
  const vis = (e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); if (s.display === 'none' || s.visibility === 'hidden' || r.width <= 2 || r.height <= 2) return false; for (let p = e; p && p !== document.documentElement; p = p.parentElement) { const q = getComputedStyle(p); if (+q.opacity < 0.05 || q.pointerEvents === 'none') return false; } return true; };
  const name = (e) => (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '') + ' "' + (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 24) + '"';
  const out = { off: [], clipped: [], covered: [] };
  const els = [...document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button]')].filter(vis);
  for (const e of els) {
    if (e.closest('details:not([open])') && !e.closest('summary')) continue;   /* a closed section: out of reach on purpose */
    const r = e.getBoundingClientRect();
    /* The band people can see: below the top bar, above a phone's bottom bar. */
    const top = (document.getElementById('anav') || { getBoundingClientRect: () => ({ bottom: 0 }) }).getBoundingClientRect().bottom;
    const bn = document.getElementById('bottom-nav'); const bot = bn && vis(bn) ? bn.getBoundingClientRect().top : innerHeight;
    if (r.bottom <= 0 || r.top >= innerHeight) continue;                  /* scrolled off the screen */
    /* Under the top or bottom bar is reachable by scrolling - but only when the
       bar is really what is on top there (a panel's own footer sits over the
       bottom bar's strip, and must be checked). */
    const atMid = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)));
    if (atMid && atMid.closest('#bottom-nav, #anav') && !e.closest('#bottom-nav, #anav')) continue;
    if (r.right <= 1 || r.left >= innerWidth - 1) continue;              /* a closed drawer, wholly off screen */
    /* Inside a sideways scroller: reachable by scrolling it. */
    let sc = e.parentElement, scroller = false;
    while (sc && sc !== document.body) { const s = getComputedStyle(sc); if (/(auto|scroll)/.test(s.overflowX) && sc.scrollWidth > sc.clientWidth + 1) { scroller = true; break; } sc = sc.parentElement; }
    if (r.right > innerWidth + 1 || r.left < -1) { if (!scroller) out.off.push(name(e)); continue; }
    let p = e.parentElement, clip = false;
    while (p && p !== document.body) { const s = getComputedStyle(p); if (/(hidden|clip)/.test(s.overflowX)) { const q = p.getBoundingClientRect(); if (r.right > q.right + 1 || r.left < q.left - 1) { clip = true; break; } } p = p.parentElement; }
    if (clip) { out.clipped.push(name(e) + ' in ' + name(p).slice(0, 50)); continue; }
    const cx = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), cy = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
    const at = document.elementFromPoint(cx, cy);
    if (!at || at === e || e.contains(at) || at.contains(e)) continue;
    /* Behind an open window: only the window is in front of the person. */
    const layer = at.closest('[role=dialog], .set-modal, .ov, #ovr > *, .art-panel, .ctxm, #sb-backdrop.on') || (document.querySelector('#sb-backdrop.on') && at.closest('#sb'));
    if (layer && !layer.contains(e)) continue;
    out.covered.push(name(e) + ' under ' + name(at));
  }
  return out;
});

const flat = (v) => [...v.off.map(x => 'off screen: ' + x), ...v.clipped.map(x => 'cut: ' + x), ...v.covered.map(x => 'covered: ' + x)];
const SCEN = {
  chatAnswer: async () => { const c = newConvObj('Code'); c.msgs = [{ r: 'u', c: 'x' }, { r: 'a', c: 'Here:\n\n```js src/config/a-long-folder/settings.js\nexport const a = 1;\n```\n\n| Item | Cost |\n|---|---|\n| Bread | $4 |\n| Total | $4 |\n\nThat is 12 × 15 = 170.' }]; S.convs = [c]; S.cur = c.id; setTab('chat'); renderHist(); renderChatMsgs(); },
  panel: async () => { const pageV = (n) => '```html\n<!DOCTYPE html>\n<html><head><title>Bakery</title></head><body><h1>Bakery v' + n + '</h1></body></html>\n```'; const c = newConvObj('Bakery'); c.msgs = [{ r: 'u', c: 'p' }, { r: 'a', c: pageV(1) }, { r: 'u', c: 'q' }, { r: 'a', c: pageV(2) }]; S.convs = [c]; S.cur = c.id; setTab('chat'); renderHist(); renderChatMsgs(); await new Promise(x => setTimeout(x, 300)); [...document.querySelectorAll('[data-artopen]')].pop().click(); },
  chatMenu: async () => { try { closeArtifact(); } catch (e) {} await new Promise(x => setTimeout(x, 450)); setTab('chat'); renderHist(); await new Promise(x => setTimeout(x, 200)); if (innerWidth < 700) { const t = document.getElementById('tsb'); if (t) t.click(); await new Promise(x => setTimeout(x, 500)); } const d = document.querySelector('.hidots'); if (d) d.click(); },
  newProject: async () => { document.querySelectorAll('.ctxm').forEach(m => m.remove()); newProjectCTA(); },
  coding: async () => { try { closeOvr(); } catch (e) {} _wsLibrary('script'); for (let i = 0; i < 50 && !window._wsNew; i++) await new Promise(x => setTimeout(x, 100)); _wsNew('script'); for (let i = 0; i < 50 && !document.getElementById('dev-shell'); i++) await new Promise(x => setTimeout(x, 100)); },
  studio: async () => { _wsLibrary('studio'); for (let i = 0; i < 50 && !window._wsNew; i++) await new Promise(x => setTimeout(x, 100)); _wsNew('studio'); },
};
const PANES = ['account', 'appearance', 'billing', 'capabilities', 'family', 'integrations', 'language', 'privacy', 'projects', 'security', 'skills', 'spending', 'usage', 'widget', 'apikeys', 'invite', 'teamset', 'about'];
/* A phone in dark, a tablet in light, a computer in dark. */
for (const [w, theme] of [[390, 'dark'], [768, 'light'], [1280, 'dark']]) {
  await page.setViewportSize({ width: w, height: w === 390 ? 844 : w === 768 ? 1024 : 860 });
  await page.evaluate((t) => _themeApply(t), theme);
  section('At ' + w + 'px: the main screens');
  for (const tab of ['chat', 'crew', 'tasks', 'integrations', 'build', 'settings', 'handoff']) {
    await page.evaluate(async (t) => { try { closeOvr(); } catch (e) {} try { closeArtifact(); } catch (e) {} setTab(t); await new Promise(x => setTimeout(x, 1200)); }, tab);
    const v = await probe(); ok(flat(v).length === 0, tab + ': every control whole, on screen and uncovered', flat(v).slice(0, 4));
  }
  section('At ' + w + 'px: answers, the side panel, menus, Coding and Studio');
  for (const [k, fn] of Object.entries(SCEN)) {
    let err = '';
    try { await page.evaluate(`(${fn.toString()})()`); } catch (e) { err = String(e).slice(0, 160); }
    ok(!err, k + ': opens', err);
    await page.waitForTimeout(1500);
    const v = await probe(); ok(flat(v).length === 0, k + ': every control whole, on screen and uncovered', flat(v).slice(0, 4));
  }
  await page.evaluate(() => { try { closeOvr(); } catch (e) {} });
  section('At ' + w + 'px: every Settings pane');
  for (const pane of PANES) {
    await page.evaluate(async (pn) => { setTab('settings'); await new Promise(x => setTimeout(x, 300)); S.settingsPane = pn; renderSetPane(); await new Promise(x => setTimeout(x, 1200));
      /* At the top, as the section menu and the picker leave a new pane. */
      document.querySelectorAll('.settings-content').forEach(el => { el.scrollTop = 0; }); await new Promise(x => setTimeout(x, 100)); }, pane);
    const v = await probe(); ok(flat(v).length === 0, pane + ': every control whole, on screen and uncovered', flat(v).slice(0, 4));
  }
}

section('A conversation starts below the plan line and the two icons, at every width');
for (const w of [390, 768, 1280]) {
  await page.setViewportSize({ width: w, height: 844 });
  const r = await page.evaluate(async () => {
    try { closeOvr(); } catch (e) {}
    const c = newConvObj('T'); c.msgs = [{ r: 'u', c: 'How many loaves for the week?' }, { r: 'a', c: 'Twelve.' }]; S.convs = [c]; S.cur = c.id; setTab('chat'); renderHist(); renderChatMsgs();
    await new Promise(x => setTimeout(x, 500));
    const strip = Math.max(...['cv-plan'].map(i => document.getElementById(i)).concat([document.querySelector('.cv-modes')]).filter(Boolean).map(e => e.getBoundingClientRect().bottom));
    return { strip: Math.round(strip), first: Math.round(document.querySelector('#cm .mr').getBoundingClientRect().top), fades: getComputedStyle(document.getElementById('cm')).maskImage || getComputedStyle(document.getElementById('cm')).webkitMaskImage };
  });
  ok(r.first >= r.strip, w + 'px: the first message starts below them', r);
  /* The words fade out before they reach the icons (Dec 22), where a patch used to cover them. */
  if (w < 1280) ok(/gradient/.test(r.fades), w + 'px: scrolled words fade out before the two icons, so they do not run through them', r.fades);
}

section('Right to left: the main screens in Arabic, on a phone');
{
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(async () => { _themeApply('dark'); saveStr('amv_lang', 'ar'); try { _i18nRoots().forEach(x => _restoreI18nDOM(x)); } catch (e) {} _translateUI();
    for (let i = 0; i < 50 && !_i18nPackHave('ar'); i++) await new Promise(r => setTimeout(r, 100)); await new Promise(r => setTimeout(r, 500)); });
  ok(await page.evaluate(() => document.documentElement.dir) === 'rtl', 'the page is right to left');
  for (const tab of ['chat', 'crew', 'tasks', 'integrations', 'build', 'settings', 'handoff']) {
    await page.evaluate(async (t) => { try { closeOvr(); } catch (e) {} setTab(t); await new Promise(x => setTimeout(x, 1200)); }, tab);
    const v = await probe(); ok(flat(v).length === 0, tab + ': every control whole, on screen and uncovered', flat(v).slice(0, 4));
  }
  const m = await page.evaluate(async () => { setTab('chat'); await new Promise(x => setTimeout(x, 400)); const c = newConvObj('ar'); c.msgs = [{ r: 'u', c: 'مرحبا' }, { r: 'a', c: 'أهلا' }]; S.convs = [c]; S.cur = c.id; renderHist(); renderChatMsgs(); await new Promise(x => setTimeout(x, 400));
    return { plan: Math.round(document.getElementById('cv-plan').getBoundingClientRect().right), modes: Math.round(document.querySelector('.cv-modes').getBoundingClientRect().right) }; });
  ok(m.plan > m.modes, 'the plan line and the two icons swap sides, as the rest of the page does', m);
  await page.evaluate(() => { saveStr('amv_lang', 'en'); try { _i18nRoots().forEach(x => _restoreI18nDOM(x)); } catch (e) {} _translateUI(); });
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();

/* SIGNED OUT (Dec 19). The sweep had only run signed in; signed out, the
   header also carries Sign up, and at 360-390px the account button ran 15px
   off the edge, while a notice explaining the sign-up sheet sat over the
   phone's bottom bar - and, lifted, over the sheet's own Sign in. */
const guest = await bootApp({ tab: 'chat', user: null, viewport: { width: 1280, height: 860 } });
{
  const page = guest.page;
  await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); });
  for (const [w, theme] of [[390, 'dark'], [768, 'light'], [1280, 'dark']]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.evaluate((t) => _themeApply(t), theme);
    section('Signed out, at ' + w + 'px');
    for (const tab of ['chat', 'crew', 'tasks', 'integrations', 'build', 'handoff']) {
      await page.evaluate(async (t) => { try { closeOvr(); } catch (e) {} setTab(t); await new Promise(x => setTimeout(x, 1200)); }, tab);
      const v = await probe(page);
      ok(flat(v).length === 0, tab + ': every control whole, on screen and uncovered', flat(v).slice(0, 4));
    }
  }
  section('Signed out: the header fits, and the sign-up sheet says why itself');
  for (const w of [360, 375, 390, 414, 430]) {
    await page.setViewportSize({ width: w, height: 800 });
    await page.evaluate(() => { try { closeOvr(); } catch (e) {} setTab('chat'); });
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => { const b = document.getElementById('nav-av').getBoundingClientRect(); return { right: Math.round(b.right), vw: innerWidth }; });
    ok(r.right <= r.vw, w + 'px: the account button is whole on screen', r);
  }
  const r = await page.evaluate(async () => { setTab('build'); await new Promise(x => setTimeout(x, 600));
    return { why: (document.querySelector('#auth-bg .auth-why') || {}).textContent || '', notices: [...document.querySelectorAll('#toast-wrap .toast')].map(t => t.textContent) }; });
  ok(r.why === 'Create a free account to use Build.', 'opening Build signed out: the sheet\u2019s first line says why', r.why);
  ok(r.notices.length === 0, 'and no notice floats over it', r.notices);
  ok(guest.errors.length === 0, 'no page errors signed out', guest.errors.slice(0, 3));
}
await guest.close();
if (report('nothing-on-screen-is-cut-off-or-covered') > 0) process.exitCode = 1;
done();
