/* EVERY REGISTERED SURFACE OPENS, AND WHERE IT LANDED IS RECORDED (Build 21
   audit, 128-surface register).

   The Build 21 page register lists 128 routes, settings panes, dialogs and
   workflows, and asks that each be treated as a test assignment and that
   "where the user actually landed" be recorded - a redirect, an empty shell
   or a toast is not the workflow completing. This opens every route,
   settings pane and dialog that has a single entry point, signed in, on a
   desktop and on a phone, and writes what happened for each to
   docs/audit-build21/surface-landings.json: the tab it ended on, the pane,
   whether a dialog is showing, its heading, how much it drew, and any page
   error it raised. It fails on a page error, or on an entry that drew
   nothing at all.

   The operator console's tabs are opened too, as a local test owner. The
   cross-cutting workflows, Worker pages and journeys are not single screens: docs/AUDIT-BUILD21-SURFACES.md names the suites that
   exercise each of them. */
import { writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dir, '..', '..', 'docs', 'audit-build21');

import { readFileSync } from 'fs';
const ROUTES = ['chat', 'dashboard', 'prompts', 'workspaces', 'memory', 'team', 'usage', 'billing', 'upgrade', 'spend', 'plans', 'settings', 'help',
  'apps', 'tasks', 'integrations', 'extensions', 'crew', 'build', 'script', 'studio', 'dev', 'lab', 'handoff', 'handoffs', 'market', 'admin', 'notfound'];
/* WHERE EACH ROUTE MUST LAND (Build 24 audit A56): drawing something is not
   landing in the right place. A route lands on its own tab unless the router
   sends it on, and the ones it sends on are named here. */
const LANDS = { workspaces: 'settings', apps: 'integrations', extensions: 'crew', market: 'tasks',
  /* Build became Script and Studio (owner, Dec 10); the old coding routes open Script. */
  build: 'script', dev: 'script', lab: 'script' };
const ROUTER_CASES = [...readFileSync(join(__dir, '..', '..', 'src', 'app', '12a-view-router-help.js'), 'utf8')
  .slice(0).matchAll(/^\s*case '([a-z]+)':/gm)].map(m => m[1]).filter((v, i, a) => a.indexOf(v) === i);
const PANES = ['about', 'account', 'api', 'apikeys', 'appearance', 'backend', 'billing', 'capabilities', 'dashboard', 'family', 'integrations', 'investing',
  'invite', 'language', 'platform', 'privacy', 'projects', 'security', 'skills', 'spending', 'teamset', 'usage', 'widget'];
/* Each dialog by the function its own button calls. */
const OVERLAYS = {
  'new-chat': 'newChat()', 'model-picker': 'showModelPicker()', 'command-palette': 'openCommandPalette()', 'shortcuts': 'openShortcuts()',
  'schedules': 'openSchedManager()', 'crew-settings': 'openCrewSettings()', 'crew-directory': "(setTab('crew'), cjDirectory())",
  'handoff-picker': 'openHandoffManager()', 'files': 'openFileLibrary()', 'history': 'openChatShelf()', 'history-import': 'openHistoryImport()',
  'whats-new': 'openWhatsNew()', 'feedback': 'openFeedback()', 'terms': 'openTerms()', 'privacy-notice': "_legalOpen('openPrivacy', 'Privacy')",
  'accessibility': 'openAccessibility()', 'research-watch': "openResearchWatch('Mortgage rates in Spain')", 'cowork': 'openCowork()',
  'bank-link': 'openBankLink()', 'checkout': "openCheckout('pro')", 'status': 'openStatusPanel()', 'signup': "openAuth('signup')",
  'signin': "openAuth('login')", 'forgot': 'openForgot()',
  'shared-links': 'openSharedChatsManager()', 'usage-policy': 'openUsage()', 'research-depth': "(setTab('chat'), _openResearchMenu())",
};

section('Every route the router knows is opened here (A56)');
{
  const missing = ROUTER_CASES.filter(c => !ROUTES.includes(c));
  ok(ROUTER_CASES.length >= 27 && missing.length === 0, ROUTER_CASES.length + ' router cases, none left out', missing);
}
const results = [];
for (const vp of [{ name: 'desktop', width: 1280, height: 860 }, { name: 'phone', width: 390, height: 844 }]) {
  const app = await bootApp({ tab: 'chat', viewport: { width: vp.width, height: vp.height }, user: { name: 'Dee', email: 'dee@example.com', ini: 'D' } });
  const { page, errors } = app;
  await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); });
  const land = async (key, how) => {
    const before = errors.length;
    let threw = '';
    try {
      threw = await page.evaluate(async (how) => {
        try { closeOvr(); } catch (e) {}
        try { await (new Function('return (' + how + ')'))(); } catch (e) { return String(e && e.message || e).slice(0, 160); }
        return '';
      }, how);
    } catch (e) { threw = String(e && e.message || e).slice(0, 160); }
    await page.waitForTimeout(650);
    const seen = await page.evaluate(() => {
      const vis = el => { if (!el) return false; const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
      const ovr = document.getElementById('ovr');
      const dlg = [...document.querySelectorAll('#ovr [role=dialog], #ovr .ob, [role=dialog]')].find(vis);
      const scope = dlg || document.querySelector('#app main, #app .main, #app') || document.body;
      const h = [...scope.querySelectorAll('h1,h2,h3,[role=heading]')].find(vis);
      return { tab: (typeof S !== 'undefined' && S.tab) || '', pane: (typeof S !== 'undefined' && S.settingsPane) || '', dialog: !!dlg,
               heading: h ? h.textContent.replace(/\s+/g, ' ').trim().slice(0, 80) : '', drew: (scope.innerText || '').replace(/\s+/g, ' ').trim().length,
               overlayOpen: !!(ovr && ovr.children.length),
               menu: [...document.querySelectorAll('.research-menu,[role=menu]')].filter(vis).map(m => (m.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 300))[0] || '' };
    });
    const rec = Object.assign({ key, viewport: vp.name, how, threw, errors: errors.slice(before).map(e => String(e).slice(0, 200)) }, seen);
    results.push(rec);
    return rec;
  };

  section(vp.name + ': routes');
  for (const r of ROUTES) await land('route/' + r, "setTab('" + r + "')");
  section(vp.name + ': settings panes');
  for (const p of PANES) await land('settings/' + p, "goSettings('" + p + "')");
  section(vp.name + ': dialogs');
  for (const [k, how] of Object.entries(OVERLAYS)) await land('overlay/' + k, how);

  const mine = results.filter(r => r.viewport === vp.name);
  const broke = mine.filter(r => r.errors.length || /is not defined|is not a function/.test(r.threw));
  ok(broke.length === 0, vp.name + ': no entry raises a page error or calls something missing (' + mine.length + ' opened)', broke.map(r => ({ key: r.key, threw: r.threw, errors: r.errors })));
  const depth = mine.find(r => r.key === 'overlay/research-depth');
  ok(depth && /Deep research/.test(depth.menu), vp.name + ': the research effort menu opens with its choices', depth && depth.menu);
  /* Sign-in and sign-up are told apart by what they say (A55): the old
     entry called openAuth('signin'), a mode nothing reads, and so opened
     sign-UP while the test passed. */
  const si = mine.find(r => r.key === 'overlay/signin'), su = mine.find(r => r.key === 'overlay/signup');
  ok(si && si.heading === 'Welcome back' && su && su.heading === 'Create your account', vp.name + ': sign-in and sign-up open as themselves', { signin: si && si.heading, signup: su && su.heading });
  const wrong = mine.filter(r => r.key.startsWith('route/')).map(r => ({ key: r.key, want: LANDS[r.key.slice(6)] || r.key.slice(6), tab: r.tab })).filter(x => x.tab !== x.want);
  ok(wrong.length === 0, vp.name + ': every route lands on its own tab, or the one the router sends it to', wrong);
  const blank = mine.filter(r => r.drew < 20);
  ok(blank.length === 0, vp.name + ': every entry draws something a person can read', blank.map(r => r.key));
  await app.close();
}

/* THE OPERATOR CONSOLE, AS THE OWNER (a local test owner set through the
   harness, never a real account). Every tab pressed on both screens. */
const ADMIN_TABS = ['overview', 'business', 'users', 'finance', 'refunds', 'revenue', 'ai', 'infra', 'security', 'fraud', 'product', 'growth'];
for (const vp of [{ name: 'desktop', width: 1280, height: 860 }, { name: 'phone', width: 390, height: 844 }]) {
  const OWNER = 'operator@example.com';
  const app = await bootApp({ tab: 'chat', ownerEmail: OWNER, blockServiceWorkers: true, viewport: { width: vp.width, height: vp.height }, user: { name: 'Op', email: OWNER, ini: 'O' } });
  const { page, errors } = app;
  await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); setTab('admin'); });
  await page.waitForFunction(() => typeof window.renderAdminView === 'function' && !!document.getElementById('adm-body'), null, { timeout: 15000 });
  section(vp.name + ': operator console');
  for (const t of ADMIN_TABS) {
    const before = errors.length;
    const seen = await page.evaluate(async (t) => {
      const b = document.querySelector('[data-atab="' + t + '"]');
      if (!b) return { missing: true };
      b.click(); await new Promise(x => setTimeout(x, 400));
      const body = document.getElementById('adm-body') || document.getElementById('vc');
      const on = document.querySelector('.adm-tab.on');
      return { tab: S.tab, pane: S._adminTab || '', dialog: false, heading: on ? on.textContent.trim() : '', drew: (body && body.innerText || '').replace(/\s+/g, ' ').trim().length,
               wide: document.documentElement.scrollWidth > innerWidth + 1 };
    }, t);
    results.push(Object.assign({ key: 'operator/' + t, viewport: vp.name, how: "setTab('admin') + tab " + t, threw: seen.missing ? 'no such tab' : '', errors: errors.slice(before).map(e => String(e).slice(0, 200)) }, seen));
  }
  const mine = results.filter(r => r.viewport === vp.name && r.key.startsWith('operator/'));
  ok(mine.length === ADMIN_TABS.length && mine.every(r => !r.threw && !r.errors.length && r.pane === r.key.split('/')[1]), vp.name + ': every operator tab opens as itself, with no page error', mine.map(r => ({ k: r.key, pane: r.pane, threw: r.threw, e: r.errors })));
  ok(mine.every(r => r.drew >= 20), vp.name + ': and each draws something to read', mine.filter(r => r.drew < 20).map(r => r.key));
  ok(mine.every(r => !r.wide), vp.name + ': without pushing the page wider than the screen', mine.filter(r => r.wide).map(r => r.key));
  await app.close();
}

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'surface-landings.json'), JSON.stringify({ note: 'Written by tests/e2e/every-registered-surface-opens.test.mjs. One record per entry and viewport: where it landed.', results }, null, 1) + '\n');
report(); done();
