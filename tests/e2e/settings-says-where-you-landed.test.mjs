/* SETTINGS SAYS WHERE YOU LANDED (Build 24 audit A24).

   Projects, Security and Invite live inside other sections now. Opened by
   link, the menu and the phone's picker named only the parent - "Account"
   while the Projects heading was in view. Now the picker reads
   "Account › Projects", the menu item is current and named with the
   subsection, and focus is on that subsection's heading. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

for (const width of [390, 1280]) {
  section(width + 'px');
  const app = await bootApp({ tab: 'chat', viewport: { width, height: 860 }, user: { name: 'Ana', email: 'ana@x.com', ini: 'A' } });
  const { page, errors } = app;
  await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());
  for (const id of ['projects', 'security', 'invite']) {
    const r = await page.evaluate(async (id) => {
      S.settingsPane = id; setTab('settings');
      await _lazyLoad('settings-panes.js', () => typeof window._renderSetPaneInner === 'function'); renderSettingsView(); await new Promise(x => setTimeout(x, 400));
      const t = document.getElementById('set-sec-' + id), h = t && (t.querySelector('h2,h3,summary') || t);
      const nb = document.querySelector('.sn-btn.on'), pk = document.querySelector('#set-picker .set-picker-lbl');
      return { found: !!t, heading: h && h.textContent.replace(/\s+/g, ' ').trim(), focus: !!h && (document.activeElement === h || h.contains(document.activeElement)),
        current: nb && nb.getAttribute('aria-current'), name: nb && nb.getAttribute('aria-label'), picker: pk && getComputedStyle(pk).display !== 'none' && pk.offsetParent ? pk.textContent : null };
    }, id);
    ok(r.found && r.focus, id + ': focus is on its heading (' + r.heading + ')', r);
    ok(r.current === 'page' && r.name && r.name.indexOf(r.heading) >= 0, id + ': the menu item is current and named with it', r.name);
    if (width < 700) ok(r.picker && r.picker.indexOf('›') > 0 && r.picker.indexOf(r.heading) > 0, id + ': the picker says ' + r.picker, r.picker);
  }
  const plain = await page.evaluate(async () => { S.settingsPane = 'appearance'; renderSettingsView(); await new Promise(x => setTimeout(x, 300)); const nb = document.querySelector('.sn-btn.on'); return { cur: nb && nb.getAttribute('aria-current'), name: nb && nb.getAttribute('aria-label'), others: document.querySelectorAll('.sn-btn[aria-current]').length }; });
  ok(plain.cur === 'page' && !plain.name && plain.others === 1, 'an ordinary section: only its own item is current, under its own name', plain);
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}
report();
done();
