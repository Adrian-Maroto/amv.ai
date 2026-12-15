/* BUILD IS SCRIPT AND STUDIO (owner, Dec 10; docs/SCRIPT-STUDIO.md).

   Build no longer opens a screen with "Design it / Build an app / Work on
   code". Pressing it opens two entries under it, Script and Studio, and the
   screen stays where it was. Each opens a page of its own: AMV's sidebar steps
   aside, the top-left reads "AMV.AI › Script", the page has its own left bar
   (Script: Search, New script, Plugins, More; Studio: New design, Search, Your
   library, Plugins, More) with that place's Recents only, and the main area
   is its library - previews, search, filters, New. New saves the session that
   was open and starts an empty one that greets the person by name. The back
   arrow and the AMV name return to AMV. Old tab names still arrive. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const USER = { name: 'Adrian Maroto', email: 'a@x.com', ini: 'A' };
const seed = (p) => p.evaluate(() => {
  const now = Date.now();
  const page = (t) => '<!doctype html><html><body style="margin:0;background:#234;color:#fff"><h1 style="font-size:90px;margin:80px">' + t + '</h1></body></html>';
  _SESSIONS.push(
    { id: 's-todo', kind: 'dev', title: 'To-do app', updated: now - 3600e3, state: { log: [{ role: 'user', text: 'A to-do app' }], project: { 'index.html': { content: '<main id="app"></main>' }, 'app.js': { content: 'const list = [];\nfunction add(t){ list.push(t); }' } }, activePath: 'app.js' } },
    { id: 's-snake', kind: 'dev', title: 'Snake game', updated: now - 86400e3, state: { log: [{ role: 'user', text: 'Snake' }], project: { 'game.py': { content: 'import random\nclass Snake: pass' } }, activePath: 'game.py' } },
    { id: 's-lab', kind: 'lab', title: 'function totals(rows)', updated: now - 2 * 86400e3, state: { lang: 'js', code: 'function totals(rows){ return rows.length; }' } },
    { id: 'd-coffee', kind: 'studio', title: 'Coffee landing page', updated: now - 7200e3, state: { artifacts: [{ id: 'a1', name: 'Coffee landing page', type: 'Landing page', html: page('Northwind') }], activeId: 'a1' } });
  try { S.convs.unshift({ id: 'c-1', title: 'A plain chat', msgs: [{ role: 'user', content: 'hi' }], created: now, updated: now }); } catch (e) {}
  renderHist();
});

section('Build opens Script and Studio under it, and the screen stays');
{
  const app = await bootApp({ tab: 'chat', user: USER });
  const p = app.page; await p.setViewportSize({ width: 1280, height: 800 });
  await seed(p);
  /* Dec 11 (owner): the two slide open under Build rather than appearing, so
     "folded" is measured as hidden and taking no height, not display:none. */
  const shown = () => p.evaluate(() => { const e = document.getElementById('sb-build-sub'); return getComputedStyle(e).visibility === 'visible' && __over(e.getBoundingClientRect().height, 30) ? 'shown' : 'none'; });
  const before = await p.evaluate(() => ({ tab: S.tab, h: Math.round(document.getElementById('sb-build-sub').getBoundingClientRect().height), vis: getComputedStyle(document.getElementById('sb-build-sub')).visibility, chev: getComputedStyle(document.querySelector('#sb .sb-chev')).transform }));
  ok(before.h === 0 && before.vis === 'hidden', 'Coding and Studio are folded away until Build is pressed, taking no space and no keyboard stop', before);
  await p.click('#sb .snb[data-tab="build"]');
  await p.waitForTimeout(400);
  const after = await p.evaluate(() => ({ tab: S.tab, sub: (() => { const e = document.getElementById('sb-build-sub'); return getComputedStyle(e).visibility === 'visible' && __over(e.getBoundingClientRect().height, 30) ? 'shown' : 'none'; })(),
    chev: getComputedStyle(document.querySelector('#sb .sb-chev')).transform, label: document.querySelector('#sb .snb[data-tab="build"]').textContent.trim(),
    small: (() => { const a = parseFloat(getComputedStyle(document.querySelector('#sb-build-sub .snb')).fontSize), b = parseFloat(getComputedStyle(document.querySelector('#sb .snb[data-tab="build"]')).fontSize); return a < b; })(),
    names: [...document.querySelectorAll('#sb-build-sub .snb')].map(b => b.textContent.trim()),
    exp: document.querySelector('#sb .snb[data-tab="build"]').getAttribute('aria-expanded'), saved: localStorage.getItem('amv_sb_build') }));
  ok(after.tab === before.tab, 'pressing Build does not change the screen', after.tab);
  /* Dec 11 (owner): Script is called Coding. */
  ok(after.sub !== 'none' && after.names.join() === 'Coding,Studio', 'it shows Coding and Studio under it', after.names);
  ok(after.exp === 'true' && after.saved === null, 'it says it is open, and keeps no record of it - nothing opens by itself on the next load (owner, Dec 13)', after);
  ok(after.chev !== before.chev && after.label === 'Build', 'its chevron turns, and its label reads Build once', after);
  ok(after.small, 'and the two under it are smaller than Build', after.small);
  ok(!(await p.evaluate(() => !!document.querySelector('[data-bmode], .build-modes'))), 'the old Design it / Build an app / Work on code switch is gone');
  await p.click('#sb .snb[data-tab="build"]');
  await p.waitForTimeout(400);
  ok((await shown()) === 'none', 'pressing it again folds them away');
  await p.click('#sb .snb[data-tab="build"]');

  section('Script is a page of its own');
  await p.click('#sb-build-sub .snb[data-tab="script"]');
  await p.waitForSelector('.ws-lib', { timeout: 10000 });
  const pg = await p.evaluate(() => ({
    tab: S.tab, sb: getComputedStyle(document.getElementById('sb')).display,
    side: getComputedStyle(document.getElementById('ws-side')).display,
    crumb: document.getElementById('nav-crumb').textContent, back: !document.getElementById('nav-back').hidden,
    nav: [...document.querySelectorAll('#ws-side .ws-nav-i')].map(b => b.textContent.trim()),
    rec: [...document.querySelectorAll('#ws-side .ws-rec-i')].map(b => b.textContent.trim()),
    title: document.querySelector('.ws-lib-t').textContent,
    cards: [...document.querySelectorAll('.ws-card .ws-meta-t')].map(x => x.textContent),
    pics: [...document.querySelectorAll('.ws-card')].map(c => c.querySelector('.ws-thumb-page') ? 'page' : c.querySelector('.ws-thumb-kind') ? 'kind' : c.querySelector('.ws-thumb-code') ? 'code' : 'none'),
  }));
  ok(pg.tab === 'script', 'the Script tab is open', pg.tab);
  ok(pg.sb === 'none' && pg.side === 'flex', "AMV's sidebar steps aside for Script's own left bar", pg);
  ok(/›\s*Coding/.test(pg.crumb), 'the top-left reads "AMV.AI › Coding"', pg.crumb);
  ok(pg.back, 'with a way back', pg.back);
  /* Dec 11: Search moved to the library's own box; the library stays in the bar. */
  ok(pg.nav.join('|') === 'New project|Your code|Plugins|More', "Coding's left bar in the owner's order", pg.nav);
  ok(pg.rec.join('|') === 'To-do app|Snake game|function totals(rows)', 'its Recents are scripts only, newest first - no design, no chat', pg.rec);
  ok(pg.title === 'Your code' && pg.cards.length === 3, 'the main area is Your code, the library of past projects', pg);
  /* Dec 11 (owner): a picture of the app, not its source. The web app is
     drawn as itself; a script with no page shows what it is. */
  ok(pg.pics.join() === 'page,kind,kind', 'each card shows the app itself, or what it is - never its source', pg.pics);

  section('The library searches and filters what is there');
  await p.fill('#ws-q', 'snake');
  ok((await p.evaluate(() => [...document.querySelectorAll('.ws-card .ws-meta-t')].map(x => x.textContent).join())) === 'Snake game', 'search narrows to what matches');
  await p.fill('#ws-q', 'zzz');
  ok(await p.evaluate(() => !!document.querySelector('.ws-none')), 'and says so when nothing does');
  await p.fill('#ws-q', '');
  const types = await p.evaluate(() => [...document.querySelectorAll('.ws-lib-bar select')[0].options].map(o => o.value));
  ok(types.includes('Python') && types.includes('Web app') && types.includes('JavaScript'), 'the type filter is built from the sessions there', types);
  await p.selectOption('.ws-lib-bar select >> nth=0', 'Python');
  ok((await p.evaluate(() => [...document.querySelectorAll('.ws-card .ws-meta-t')].map(x => x.textContent).join())) === 'Snake game', 'and filters by it');
  await p.selectOption('.ws-lib-bar select >> nth=0', '');
  await p.click('.ws-seg-b >> nth=1');
  ok(await p.evaluate(() => !!document.querySelector('.ws-out .ws-list') && localStorage.getItem('amv_ws_layout') === 'list'), 'list layout, remembered');
  await p.click('.ws-seg-b >> nth=0');

  section('Opening one, and New starting a new one');
  await p.click('#ws-side .ws-rec-i >> text=To-do app');
  await p.waitForSelector('#dev-msg', { timeout: 10000 });
  const open = await p.evaluate(() => ({ tab: S.tab, files: Object.keys(_DEV.project).sort().join(), on: document.querySelector('#ws-side .ws-rec-row.on .ws-rec-i')?.textContent, sb: getComputedStyle(document.getElementById('sb')).display }));
  ok(open.tab === 'script' && open.files === 'app.js,index.html', 'a recent opens its own work, still on the Script page', open);
  ok(open.on === 'To-do app', 'and the left bar marks it', open.on);
  ok(open.sb === 'none', 'the left bar stays the page’s own', open.sb);
  await p.click('#ws-side .ws-nav-i[data-ws="new"]');
  await p.waitForSelector('#dev-shell.dev-blank', { timeout: 10000 });
  const fresh = await p.evaluate(() => ({ files: Object.keys(_DEV.project).length, log: _DEV.log.length, hi: document.querySelector('.ws-hi')?.textContent, q: document.querySelector('.build-head h2')?.textContent,
    size: parseFloat(getComputedStyle(document.querySelector('.build-head h2')).fontSize), kept: _SESSIONS.some(s => s.id === 's-todo' && Object.keys(s.state.project).length === 2) }));
  ok(fresh.files === 0 && fresh.log === 0, 'New starts an empty session - not the one just open', fresh);
  ok(fresh.kept, 'and the one that was open is still saved, whole', fresh.kept);
  ok(/Adrian/.test(fresh.hi) && /^(Good (morning|afternoon|evening)|Good to see you|Welcome back|Hi|Hello)/.test(fresh.hi) && fresh.q === 'What should we code?', 'it greets by first name, as the chat home does, and asks one question', fresh);
  ok(fresh.size <= 30, 'at a size that does not shout', fresh.size);

  section('Back, and the AMV name, return to AMV');
  await p.click('#nav-back');
  await p.waitForTimeout(400);
  const out = await p.evaluate(() => ({ tab: S.tab, ws: document.body.classList.contains('ws-on'), sb: getComputedStyle(document.getElementById('sb')).display }));
  ok(out.tab === 'chat' && !out.ws && out.sb !== 'none', 'the back arrow leaves Script for AMV, sidebar back', out);
  await p.evaluate(() => _wsLibrary('studio'));
  await p.waitForSelector('.ws-lib', { timeout: 10000 });
  /* Owner, Dec 15 (queue 47): the top bar names only the place - no AMV
     name in Coding or Studio; the back arrow is the way to the main chat. */
  ok(await p.evaluate(() => document.getElementById('app-brand').getBoundingClientRect().width === 0 && document.getElementById('nav-crumb').innerText.trim() === 'Studio'), 'the top bar says only "Studio", with no AMV name');
  await p.click('#nav-back');
  await p.waitForTimeout(400);
  ok((await p.evaluate(() => S.tab)) === 'chat', 'and the back arrow goes to the main chat');

  section('More opens and closes; the library stays in reach inside a session');
  await p.evaluate(() => _wsLibrary('script'));
  await p.waitForSelector('.ws-lib', { timeout: 10000 });
  const more = '#ws-side [data-ws="more"]';
  await p.click(more); await p.waitForTimeout(150);
  const m1 = await p.evaluate(() => ({ open: !!document.querySelector('.ws-menu'), exp: document.querySelector('#ws-side [data-ws="more"]').getAttribute('aria-expanded') }));
  await p.click(more); await p.waitForTimeout(150);
  const m2 = await p.evaluate(() => ({ open: !!document.querySelector('.ws-menu'), exp: document.querySelector('#ws-side [data-ws="more"]').getAttribute('aria-expanded') }));
  await p.click(more); await p.waitForTimeout(150);
  const m3 = await p.evaluate(() => !!document.querySelector('.ws-menu'));
  await p.keyboard.press('Escape');
  ok(m1.open && m1.exp === 'true' && !m2.open && m2.exp === 'false' && m3, 'More opens, a second press closes it, a third opens it again', { m1, m2, m3 });
  await p.evaluate(() => window._wsNew('script'));
  await p.waitForSelector('#dev-shell', { timeout: 10000 });
  await p.click('#ws-side [data-ws="library"]');
  await p.waitForSelector('.ws-lib', { timeout: 10000 });
  ok((await p.evaluate(() => document.querySelector('.ws-lib-t').textContent)) === 'Your code', 'from a new session, Your code in the bar returns to the library');
  ok(app.errors.length === 0, 'no page errors', app.errors.slice(0, 3));
  await app.close();
}

section('Studio: its own bar, its own designs, a live preview, and "What should we design?"');
{
  const app = await bootApp({ tab: 'chat', user: USER });
  const p = app.page; await p.setViewportSize({ width: 1280, height: 800 });
  await seed(p);
  await p.evaluate(() => _wsLibrary('studio'));
  await p.waitForSelector('.ws-lib', { timeout: 10000 });
  await p.waitForSelector('.ws-thumb-page iframe', { timeout: 10000 });
  const st = await p.evaluate(() => ({
    nav: [...document.querySelectorAll('#ws-side .ws-nav-i')].map(b => b.textContent.trim()),
    rec: [...document.querySelectorAll('#ws-side .ws-rec-i')].map(b => b.textContent.trim()),
    crumb: document.getElementById('nav-crumb').textContent,
    frame: document.querySelector('.ws-thumb-page iframe').getAttribute('sandbox'),
  }));
  ok(st.nav.join('|') === 'New design|Your designs|Plugins|More', "Studio's left bar in the owner's order", st.nav);
  ok(st.rec.join('|') === 'Coffee landing page', 'its Recents are designs only', st.rec);
  ok(/›\s*Studio/.test(st.crumb), 'the top-left reads Studio', st.crumb);
  ok(st.frame === 'allow-scripts', 'the preview is the design itself, in the sandboxed preview frame (no same-origin)', st.frame);
  await p.click('#ws-side .ws-nav-i[data-ws="new"]');
  await p.waitForSelector('#dsn-prompt', { timeout: 10000 });
  ok((await p.evaluate(() => document.querySelector('.build-head h2').textContent)) === 'What should we design?', 'New asks "What should we design?"');
  ok(await p.evaluate(() => !(_STUDIO.artifacts || []).length && _SESSIONS.some(s => s.id === 'd-coffee')), 'empty, with the earlier design kept');

  section('Plugins open without leaving the page');
  await p.click('#ws-side .ws-nav-i[data-ws="plugins"]');
  await p.waitForSelector('#pl-import', { timeout: 10000 });
  ok(await p.evaluate(() => S.tab === 'studio' && document.body.classList.contains('ws-on')), 'the plugins list is drawn in the Studio page');
  ok(app.errors.length === 0, 'no page errors', app.errors.slice(0, 3));
  await app.close();
}

section('Old names still arrive');
{
  const app = await bootApp({ tab: 'chat', user: USER });
  const p = app.page; await p.setViewportSize({ width: 1280, height: 800 });
  await p.evaluate(() => setTab('dev'));
  await p.waitForSelector('#dev-msg', { timeout: 10000 });
  ok((await p.evaluate(() => S.tab)) === 'script', 'the dev tab opens Script, on the work', await p.evaluate(() => S.tab));
  await p.evaluate(() => setBuildMode('design'));
  await p.waitForSelector('#dsn-prompt', { timeout: 10000 });
  ok((await p.evaluate(() => S.tab)) === 'studio', 'a caller naming design lands in Studio');
  /* Written without a history entry: a page opened at the old address reads it at boot. */
  ok((await p.evaluate(() => { history.replaceState(null, '', '#/design'); return _tabFromURL(); })) === 'studio', 'the old #/design address names Studio');
  ok((await p.evaluate(() => { history.replaceState(null, '', '#/code'); return _tabFromURL(); })) === 'dev', 'and #/code still names the code workspace, which opens in Script');
  ok(app.errors.length === 0, 'no page errors', app.errors.slice(0, 3));
  await app.close();
}

section('On a phone: the bar’s Build offers both, and the left bar is a drawer');
{
  const app = await bootApp({ tab: 'chat', user: USER });
  const p = app.page; await p.setViewportSize({ width: 390, height: 844 });
  await seed(p);
  await p.click('#bottom-nav [data-bntab="build"]');
  ok((await p.evaluate(() => [...document.querySelectorAll('#bn-build button')].map(b => b.textContent).join())) === 'Coding,Studio', 'Build on the bar offers Coding and Studio');
  await p.click('#bn-build button >> text=Coding');
  await p.waitForSelector('.ws-lib', { timeout: 10000 });
  const ph = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, side: document.getElementById('ws-side').getBoundingClientRect().right }));
  ok(ph.over <= 0, 'nothing runs off the side', ph.over);
  ok(ph.side <= 0, 'the left bar is tucked away', ph.side);
  await p.click('#tsb'); await p.waitForTimeout(350);
  ok((await p.evaluate(() => document.getElementById('ws-side').getBoundingClientRect().left)) >= 0, 'the menu button opens it');
  await p.click('#ws-side .ws-nav-i[data-ws="new"]');
  await p.waitForSelector('#dev-msg', { timeout: 10000 });
  ok(!(await p.evaluate(() => document.body.classList.contains('ws-side-open'))), 'choosing from it closes it');
  ok(app.errors.length === 0, 'no page errors', app.errors.slice(0, 3));
  await app.close();
}
report();
done();
