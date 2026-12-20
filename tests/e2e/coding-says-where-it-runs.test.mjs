/* CODING SAYS WHERE IT RUNS (owner, Dec 15, queue 34: "an environment chip
   above Coding's box", as the leading coding tools have).

   Over the box: in this browser, on your computer (and which folder), or on
   AMV's cloud computer - and the repository and branch when the session came
   from one. Pressed with nothing connected, it opens the place to connect
   your computer.

   Build 26 audit (A071, A072), the owner's later word: no standing "In this
   browser" label. With nothing connected the chip says what it does - Run on
   your computer - and each turn that ran something says where it ran, on its
   own summary line, recorded when it ran. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

for (const [vp, theme] of [[{ width: 1280, height: 860 }, 'dark'], [{ width: 390, height: 844 }, 'light']]) {
  const app = await bootApp({ tab: 'chat', viewport: vp, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
  const { page, errors } = app;
  await page.evaluate(async (t) => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); _themeApply(t);
    _wsLibrary('script'); for (let i = 0; i < 80 && !window._wsNew; i++) await new Promise(r => setTimeout(r, 100));
    _wsNew('script'); for (let i = 0; i < 80 && !document.getElementById('dev-shell'); i++) await new Promise(r => setTimeout(r, 100));
    _DEV.log = [{ role: 'user', text: 'Make a site' }, { role: 'ai', text: 'Done.' }]; _devSetFile('site/index.html', '<h1>x</h1>'); _DEV.activePath = ''; renderCodeView(); }, theme);
  await page.waitForSelector('#dev-env', { timeout: 30000 });
  const chip = () => page.evaluate(() => { const b = document.getElementById('dev-env'), box = document.querySelector('#dev-shell .dev-chat-pane > .dev-input');
    const r = b.getBoundingClientRect(), x = box.getBoundingClientRect();
    return { text: b.textContent.replace(/\s+/g, ' ').trim(), above: r.bottom <= x.top + 1 && x.top - r.bottom < 24, left: Math.abs(r.left - x.left) <= 2, h: r.height }; });

  section('Nothing connected (' + vp.width + 'px, ' + theme + ')');
  let c = await chip();
  ok(c.text === 'Run on your computer', 'it offers to run on your computer - no standing "In this browser"', c.text);
  ok(c.above && c.left, 'just above the box, lined up with it', c);
  if (vp.width === 390) ok(!(await page.evaluate((h) => __under(h, 44), c.h)), 'big enough to press on a phone', c.h);
  await page.screenshot({ path: '/tmp/claude-0/s/637679912587/scratchpad/coding-env-' + vp.width + '.png' });

  section('On your computer, on the cloud computer, and from a repository');
  c = await page.evaluate(() => { BRIDGE.connected = true; BRIDGE.cloud = false; BRIDGE.folder = '/home/sam/bakery'; _devPaintEnv(); return document.getElementById('dev-env').textContent.trim(); });
  ok(c === 'Your computer · bakery', 'your computer, and which folder', c);
  c = await page.evaluate(() => { BRIDGE.cloud = true; _devPaintEnv(); return document.getElementById('dev-env').textContent.trim(); });
  ok(c === 'AMV’s cloud computer', 'or AMV’s cloud computer', c);
  c = await page.evaluate(() => { _DEV.gh = { repo: 'sam/bakery', ref: 'main', base: 'abc1234', sums: {} }; _devPaintEnv(); return document.getElementById('dev-env').textContent.replace(/\s+/g, ' ').trim(); });
  ok(/sam\/bakery · main/.test(c), 'with the repository and branch it came from', c);

  section('Each turn says where it ran, as it was when it ran (A072)');
  {
    const r = await page.evaluate(() => {
      const fold = (m) => { const d = document.createElement('div'); d.innerHTML = _devFold(m, ''); return d.querySelector('summary').textContent; };
      return {
        browser: fold({ role: 'ai', run: { ok: true }, where: { k: 'browser' } }),
        local: fold({ role: 'ai', steps: [{ name: 'run_command', ok: true }], where: { k: 'local', f: 'bakery' } }),
        cloud: fold({ role: 'ai', steps: [{ name: 'run_command', ok: true }, { name: 'run_command', ok: true }], where: { k: 'cloud' } }),
        none: fold({ role: 'ai', steps: [{ name: 'read_file', input: { path: 'a' } }], where: { k: 'local' } }),
      };
    });
    ok(/in this browser’s sandbox/.test(r.browser), 'a run in the browser says so', r.browser);
    ok(/in bakery on your computer/.test(r.local), 'a command on your computer names the folder', r.local);
    ok(/Ran 2 commands · on AMV’s cloud computer/.test(r.cloud), 'and the cloud computer', r.cloud);
    ok(!/computer|sandbox/.test(r.none), 'a turn that ran nothing says nothing about where', r.none);
  }

  section('Pressed with nothing connected, it opens the place to connect your computer');
  await page.evaluate(() => { BRIDGE.connected = false; BRIDGE.cloud = false; _DEV.gh = null; _devPaintEnv(); });
  await page.click('#dev-env');
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => ({ tab: S.tab, open: !!(document.querySelector('details.conn-machine') || {}).open }));
  ok(r.tab === 'integrations' && r.open, 'Integrations, with "Your computer" open', r);
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}
if (report('coding-says-where-it-runs') > 0) process.exitCode = 1;
done();
