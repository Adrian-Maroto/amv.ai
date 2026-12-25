/* A REFRESH COMES BACK TO THE SAME WORK (Build 26 audit A077-A079, A081, A082).

   A077 - the Coding project that was open is open again after a refresh;
   A078 - the same for the Studio design, on the design that was selected;
   A079 - what was typed and not sent is still in the box, with one quiet line
          saying so, for this account and this project only; sending lets it go;
   A081 - the address names the work, so a link opens it, and each browser tab
          keeps its own;
   A082 - a link to work this account does not have says so and shows the
          library - never a blank screen, never another project.
   Real reloads, driven through the screens. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 1440, height: 900 } });
const { page, errors } = app;
const signIn = () => page.evaluate(() => { try { closeOvr(); } catch (e) {} S.user = { name: 'Test', email: 'test@amv.dev', ini: 'T' }; goApp(); _loadSessions(); document.getElementById('ck')?.remove(); document.getElementById('cookie-consent-banner')?.remove(); });
/* The harness has no server to restore a sign-in from, so a reload boots
   signed out, and boot - drawing the remembered tab first - takes ?w= out of
   the address. That is the real order on every boot, which is exactly why the
   page reads ?w= as it starts (_W0). Here the tab is opened again after
   signing in, as a restored session does. */
let place = 'script';
const route = () => page.evaluate(async (p) => { const t = _tabFromURL() || p; if (t && S.tab !== t) setTab(t); else if (t) renderBuildView(); for (let i = 0; i < 80 && !document.querySelector('#dev-msg, .ws-lib, #dsn-prompt, #studio-refine, .ws-missing'); i++) await new Promise(x => setTimeout(x, 50)); await new Promise(x => setTimeout(x, 300)); }, place);
const reload = async () => { await page.reload(); await page.waitForFunction(() => typeof goApp === 'function' && typeof _loadSessions === 'function'); await signIn(); await route(); };
const w = () => page.evaluate(() => new URLSearchParams(location.search).get('w') || '');

/* Two saved projects and two saved designs on this account. */
await page.evaluate(() => {
  const now = Date.now();
  const proj = (n) => ({ 'index.html': { content: '<!doctype html><title>' + n + '</title><h1>' + n + '</h1>' } });
  _SESSIONS = [
    { id: 'sess_codeA', kind: 'dev', title: 'Bakery site', updated: now - 1000, state: { log: [{ role: 'user', text: 'Make a bakery site' }], project: proj('Bakery site'), activePath: 'index.html', name: 'Bakery site' } },
    { id: 'sess_codeB', kind: 'dev', title: 'Gym site', updated: now - 2000, state: { log: [{ role: 'user', text: 'Make a gym site' }], project: proj('Gym site'), activePath: 'index.html', name: 'Gym site' } },
    { id: 'sess_dsnA', kind: 'studio', title: 'Poster', updated: now - 3000, state: { artifacts: [{ id: 'a1', type: 'graphic', name: 'Poster', brief: 'A poster', html: '<h1>Poster</h1>' }, { id: 'a2', type: 'page', name: 'Menu', brief: 'A menu page', html: '<h1>Menu</h1>' }], activeId: 'a2', prompt: '' } },
  ];
  _persistSessions();
});

section('A077/A081 - the open project is in the address, and a refresh opens it again');
{
  await page.evaluate(() => _sessResume('sess_codeA'));
  await page.waitForSelector('#dev-msg', { timeout: 15000 });
  ok(await w() === 'sess_codeA', 'the address names the project', await w());
  await reload();
  const r = await page.evaluate(() => ({ tab: S.tab, open: _activeSession.dev, name: _DEV.name, box: !!document.getElementById('dev-msg'), lib: !!document.querySelector('.ws-lib') }));
  ok(r.open === 'sess_codeA' && r.name === 'Bakery site' && r.box && !r.lib, 'after a refresh the same project is open, not the library', r);
}

section('A079 - unsent text is kept, said once, and let go when sent');
{
  await page.fill('#dev-msg', 'Add a contact form under the menu');
  await page.waitForTimeout(200);
  await reload();
  const r = await page.evaluate(() => ({ v: document.getElementById('dev-msg').value, kept: (document.querySelector('.ws-kept') || {}).textContent || '' }));
  ok(r.v === 'Add a contact form under the menu', 'the box has what was typed', r.v);
  ok(r.kept === 'Your unsent message was kept.', 'with one quiet line saying so', r.kept);
  await page.type('#dev-msg', '!');
  ok(await page.evaluate(() => !document.querySelector('.ws-kept')), 'the line goes once typing carries on');
  /* Another project has its own box. */
  await page.evaluate(() => _sessResume('sess_codeB'));
  await page.waitForTimeout(600);
  ok(await page.evaluate(() => document.getElementById('dev-msg').value) === '', 'another project does not get this one’s text');
  ok(await w() === 'sess_codeB', 'and the address follows to it', await w());
  await page.evaluate(() => _sessResume('sess_codeA'));
  await page.waitForTimeout(600);
  ok(await page.evaluate(() => document.getElementById('dev-msg').value) === 'Add a contact form under the menu!', 'back on the first, its text is there');
  /* Sending empties the box; the kept text goes with it. */
  await page.evaluate(() => { const t = document.getElementById('dev-msg'); t.value = ''; t.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.mouse.click(5, 5);
  await page.waitForTimeout(200);
  await reload();
  ok(await page.evaluate(() => document.getElementById('dev-msg').value) === '' && await page.evaluate(() => !document.querySelector('.ws-kept')), 'once sent, a refresh brings nothing back');
}

section('A078 - Studio reopens the same design, on the one that was selected');
{
  await page.evaluate(() => _sessResume('sess_dsnA'));
  await page.waitForTimeout(1200); place = 'studio';
  ok(await w() === 'sess_dsnA', 'the address names the design', await w());
  await reload();
  const r = await page.evaluate(() => ({ tab: S.tab, open: _activeSession.studio, active: _STUDIO.activeId, lib: !!document.querySelector('.ws-lib') }));
  ok(r.tab === 'studio' && r.open === 'sess_dsnA' && r.active === 'a2' && !r.lib, 'the same design, on Menu, which was selected', r);
}

section('Leaving Coding and Studio takes the work out of the address');
{
  await page.evaluate(() => setTab('chat')); place = 'script';
  ok(await w() === '', 'Chat’s address names no project', await page.evaluate(() => location.href));
}

section('A082 - a link to work this account does not have');
{
  await page.evaluate(() => history.replaceState(null, '', location.pathname + '?w=sess_somebody_else#/coding'));
  await reload();
  const r = await page.evaluate(() => ({ note: (document.querySelector('.ws-missing') || {}).textContent || '', lib: !!document.querySelector('.ws-lib'), open: _activeSession.dev || '', w: new URLSearchParams(location.search).get('w') }));
  ok(/not on this account or this device/.test(r.note) && r.lib, 'it says so, over the library', r);
  ok(!r.open && !r.w, 'nothing else is opened in its place, and the address is cleared', r);
  /* A design id given to Coding is not opened there either. */
  await page.evaluate(() => history.replaceState(null, '', location.pathname + '?w=sess_dsnA#/coding'));
  await reload();
  ok(await page.evaluate(() => !!document.querySelector('.ws-missing') && !_activeSession.dev), 'a design’s id in Coding’s address is not opened as a project');
  if (process.env.AMV_SHOTS) await page.screenshot({ path: process.env.AMV_SHOTS + '/ws-missing.png' });
}

section('A081 - a link wins over whatever was open last');
{
  await page.evaluate(() => _sessResume('sess_codeA'));
  await page.waitForSelector('#dev-msg');
  await page.evaluate(() => history.replaceState(null, '', location.pathname + '?w=sess_codeB#/coding'));
  await reload();
  ok(await page.evaluate(() => _activeSession.dev) === 'sess_codeB', 'the project the link names is the one that opens');
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-refresh-comes-back-to-the-same-work') > 0) process.exitCode = 1;
done();
