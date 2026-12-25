/* THE QUIET CHROME (owner, Dec 15 - the suggestions approved from
   docs/SUGGESTIONS.md):

    2. the page's name is not repeated in the middle of the top bar, right
       above the page's own title;
    3. the main sidebar has no "Create" / "Agents" group labels;
    6. the avatar carries no dot that is always there (What's New says it is
       unread inside the account menu instead);
   31. the four bare icons under the sidebar (Tasks, Connections, Memory,
       Spending) are in the account menu with their names - and Admin joins
       them only for the owner.

   Each one checked on the screen itself, on a computer and a phone, in dark
   and light. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

for (const [vp, theme] of [[{ width: 1280, height: 860 }, 'dark'], [{ width: 390, height: 844 }, 'light']]) {
  const where = (vp.width === 390 ? 'phone' : 'computer') + ', ' + theme;
  const app = await bootApp({ tab: 'chat', viewport: vp, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
  const { page, errors } = app;
  await page.evaluate((t) => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); _themeApply(t); }, theme);

  section('2 - the top bar does not repeat the page’s name (' + where + ')');
  for (const tab of ['usage', 'settings', 'help', 'billing']) {
    await page.evaluate((t) => setTab(t), tab);
    await page.waitForTimeout(500);
    const r = await page.evaluate(() => {
      const bar = document.getElementById('anav');
      const mid = bar ? [...bar.querySelectorAll('*')].filter(e => e.children.length === 0 && e.offsetParent && /\S/.test(e.textContent)).map(e => e.textContent.trim()) : [];
      const h = (document.querySelector('#vc h1, #vc h2') || {}).textContent || '';
      return { gone: !document.getElementById('nav-title'), bar: mid, h: h.trim() };
    });
    ok(r.gone && !r.bar.includes(r.h), tab + ': the page title "' + r.h + '" is said once, by the page', r);
  }

  section('3 - no group labels in the main sidebar (' + where + ')');
  {
    /* "Recents" is the one heading in it (Dec 22): a label over four entries said nothing. */
    const r = await page.evaluate(() => { setTab('chat'); return [...document.querySelectorAll('#sb *')].filter(e => !e.children.length).map(e => e.textContent.trim()).filter(t => /^(Create|Agents|Today|Yesterday|Previous \d+ days)$/i.test(t)); });
    ok(r.length === 0, 'no "Create" or "Agents" over four entries', r);
  }

  section('6 - the avatar carries no standing dot (' + where + ')');
  {
    const r = await page.evaluate(async () => {
      localStorage.removeItem('amv_changelog_seen');
      await new Promise(x => setTimeout(x, 1000));
      const av = document.getElementById('nav-av');
      const after = getComputedStyle(av, '::after');
      document.getElementById('nav-av').click();
      await new Promise(x => setTimeout(x, 150));
      const badge = !!document.querySelector('#pm-whatsnew .smi-badge');
      document.body.click();
      return { cls: av.className, after: after.content, w: after.width, badge };
    });
    ok(!/has-news/.test(r.cls) && (r.after === 'none' || r.after === 'normal'), 'nothing is drawn on the avatar while What’s New is unread', r);
    ok(r.badge, 'What’s New still says it is unread, where it is', r);
  }

  section('31 - Tasks, Connections, Memory and Spending are named, in the account menu (' + where + ')');
  {
    const r = await page.evaluate(async () => { const rail = !!document.getElementById('sb-tools') || document.querySelectorAll('.sb-tool').length;
      document.getElementById('nav-av').click(); await new Promise(x => setTimeout(x, 150));
      const order = [...document.querySelectorAll('.prof-item[data-ptab]')].map(b => b.dataset.ptab); document.body.click(); return { rail, order }; });
    ok(!r.rail, 'no row of bare icons under the sidebar', r);
    /* The order the owner set for them (Nov 24), kept in their new place. */
    ok(r.order.join() === 'tasks,integrations,memory,spend', 'in the owner\u2019s order: Tasks, Connections, Memory, Spending', r.order);
    for (const [tab, name] of [['tasks', 'Tasks'], ['integrations', 'Connections'], ['memory', 'Memory'], ['spend', 'Spending']]) {
      const got = await page.evaluate(async ([tab, name]) => {
        setTab('chat'); await new Promise(x => setTimeout(x, 100));
        document.getElementById('nav-av').click(); await new Promise(x => setTimeout(x, 150));
        const b = document.querySelector('.prof-item[data-ptab="' + tab + '"]');
        const label = b ? b.textContent.trim() : '';
        const box = b ? b.getBoundingClientRect() : null;
        if (b) b.click();
        await new Promise(x => setTimeout(x, 300));
        return { label, h: box ? Math.round(box.height) : 0, tab: S.tab, menu: !!document.querySelector('.prof-item[data-ptab]') };
      }, [tab, name]);
      ok(got.label === name && got.tab === tab && !got.menu, name + ': in the menu by name, and it opens ' + name, got);
      if (vp.width === 390) ok(got.h >= 40, name + ': big enough to press on a phone', got.h);
    }
    const admin = await page.evaluate(async () => {
      document.getElementById('nav-av').click(); await new Promise(x => setTimeout(x, 150));
      const has = !!document.querySelector('.prof-item[data-ptab="admin"]'); document.body.click(); return has;
    });
    ok(!admin, 'Admin is not offered to somebody who is not the owner');
  }
  if (process.env.AMV_SHOTS) await page.screenshot({ path: process.env.AMV_SHOTS + '/quiet-' + vp.width + '-' + theme + '.png' });
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}
if (report('the-quiet-chrome') > 0) process.exitCode = 1;
done();
