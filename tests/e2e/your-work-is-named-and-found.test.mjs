/* YOUR WORK IS NAMED BY WHAT IT IS, AND CAN BE FOUND (owner, Dec 15,
   approved suggestions 23 and 37).

   23 - a Coding project is named by what was made: the built page's own
        <title> ("Rosa Bakery"), not the first thing typed ("Make a bakery
        site with a me..."). A placeholder a template leaves ("Document",
        "Vite App") is not a name; a name the person gave still wins.
   37 - Coding's and Studio's Recents get a search box once there are more
        than ten: typing narrows them by name - every one kept, not only the
        forty drawn - Escape clears it, and a search that finds nothing says
        so. Computer and phone, dark and light. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app0 = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 860 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
section('23 - a Coding project is named by what was made');
{
  const r = await app0.page.evaluate(() => {
    const log = [{ role: 'user', text: 'Make a bakery site with a menu and opening hours please' }];
    const page = (t) => ({ 'index.html': { content: '<!doctype html><html><head><title>' + t + '</title></head><body></body></html>' } });
    return {
      made: _sessTitleFor('dev', { log, project: page('Rosa Bakery &amp; Café') }),
      placeholder: _sessTitleFor('dev', { log, project: page('Document') }),
      vite: _sessTitleFor('dev', { log, project: page('Vite App') }),
      none: _sessTitleFor('dev', { log, project: {} }),
      named: _sessTitleFor('dev', { log, project: page('Rosa Bakery'), name: 'acme/bakery' }),
      entry: _sessTitleFor('dev', { log, project: Object.assign({ 'about.html': { content: '<title>About us</title>' } }, page('Rosa Bakery')) }),
    };
  });
  ok(r.made === 'Rosa Bakery & Café', 'named by the page’s own title', r.made);
  ok(/^Make a bakery site/.test(r.placeholder) && /^Make a bakery site/.test(r.vite), 'a template’s placeholder title is not a name: the first thing typed stands', [r.placeholder, r.vite]);
  ok(/^Make a bakery site/.test(r.none), 'and before anything is built, the first thing typed', r.none);
  ok(r.named === 'acme/bakery', 'a name it was given still wins', r.named);
  ok(r.entry === 'Rosa Bakery', 'the entry page’s title, before any other page’s', r.entry);
}
await app0.close();

for (const [vp, theme] of [[{ width: 1280, height: 860 }, 'dark'], [{ width: 390, height: 844 }, 'light']]) {
  for (const p of ['script', 'studio']) {
    const where = p + ', ' + (vp.width === 390 ? 'phone' : 'computer') + ', ' + theme;
    section('37 - Recents can be searched (' + where + ')');
    const app = await bootApp({ tab: 'chat', viewport: vp, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
    const { page, errors } = app;
    await page.evaluate((t) => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); _themeApply(t); }, theme);
    const kind = p === 'script' ? 'dev' : 'studio';
    const seed = async (n) => page.evaluate(([kind, n]) => {
      _SESSIONS.length = 0;
      const names = ['Rosa Bakery', 'Tax helper', 'Portfolio', 'Bike shop', 'Recipe box', 'Gym timer', 'Budget', 'Wedding RSVP', 'Quiz game', 'Weather card', 'Invoice maker', 'Plant tracker'];
      for (let i = 0; i < n; i++) _SESSIONS.push({ id: 's' + i + Date.now(), kind, title: names[i % names.length] + (i >= names.length ? ' ' + i : ''), state: {}, updated: Date.now() - i * 60000 });
      _persistSessions();
    }, [kind, n]);
    await seed(8);
    await page.evaluate((p) => _wsLibrary(p), p);
    await page.waitForTimeout(900);
    /* On a phone the bar is a drawer: opened with the menu button once, and
       kept open (pressing it again would close it). */
    const open = async () => { if (vp.width === 390) { await page.evaluate(() => { if (!document.body.classList.contains('ws-side-open')) document.querySelector('#tsb').click(); }); await page.waitForTimeout(300); } };
    await open();
    const few = await page.evaluate((p) => !!document.getElementById('ws-rec-q-' + p), p);
    ok(!few, 'with ten or fewer there is no box', few);
    await seed(45);
    await page.evaluate((p) => _wsLibrary(p), p);
    await page.waitForTimeout(700);
    await open();
    const inp = '#ws-rec-q-' + p;
    const has = await page.$(inp);
    ok(!!has, 'past ten, a search box above Recents');
    if (has) {
      await page.click(inp);
      await page.keyboard.type('bike');
      await page.waitForTimeout(200);
      const r = await page.evaluate((sel) => ({ rows: [...document.querySelectorAll('#ws-side .ws-rec-i')].map(b => b.textContent), focus: document.activeElement && ('#' + document.activeElement.id) === sel, val: document.querySelector(sel).value }), inp);
      ok(r.rows.length === 4 && r.rows.every(t => /^Bike shop/.test(t)), 'typing narrows them by name - all four, including those past the forty drawn', r.rows);
      ok(r.focus && r.val === 'bike', 'and the box keeps the typing as it narrows', r);
      await page.keyboard.type('zzz');
      await page.waitForTimeout(150);
      const none = await page.evaluate(() => (document.querySelector('#ws-side .ws-rec-none') || {}).textContent || '');
      ok(/matches/.test(none), 'a search that finds nothing says so', none);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(150);
      const back = await page.evaluate(() => document.querySelectorAll('#ws-side .ws-rec-i').length);
      ok(back === 40, 'Escape clears it, and Recents are back', back);
      const h = await page.evaluate((sel) => Math.round(document.querySelector(sel).closest('.ws-rec-q').getBoundingClientRect().height), inp);
      if (vp.width === 390) ok(h >= 44, 'big enough to press on a phone', h);
      if (process.env.AMV_SHOTS) await page.screenshot({ path: process.env.AMV_SHOTS + '/recq-' + p + '-' + vp.width + '.png' });
    }
    ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
    await app.close();
  }
}
if (report('your-work-is-named-and-found') > 0) process.exitCode = 1;
done();
