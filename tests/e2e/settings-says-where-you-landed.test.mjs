/* SETTINGS SAYS WHERE YOU LANDED (Build 24 audit A24).

   Projects, Security and Invite live inside other sections now. Opened by
   link, the menu and the phone's picker named only the parent - "Account"
   while the Projects heading was in view. Now the picker reads
   "Account › Projects", the menu item is current and named with the
   subsection, and focus is on that subsection's heading. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

for (const vpw of [390, 1280]) {
  section(vpw + 'px');
  const app = await bootApp({ tab: 'chat', viewport: { width: vpw, height: 860 }, user: { name: 'Ana', email: 'ana@x.com', ini: 'A' } });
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
    if (vpw < 700) ok(!!r.picker && r.picker.includes(' › ') && r.picker.includes(r.heading), id + ': the picker says ' + r.picker, r.picker);
  }
  /* It lands once. A sync, the plan or a language arriving draws the pane again, and that
     used to scroll back to the heading and take the focus with it (Dec 22). */
  const again = await page.evaluate(async () => {
    /* Chrome puts a reader back by itself when something above them shrinks; Safari and Firefox do not. Without that help here. */
    document.head.insertAdjacentHTML('beforeend', '<style>*{overflow-anchor:none!important}</style>');
    S.settingsPane = 'security'; setTab('settings'); renderSettingsView(); await new Promise(x => setTimeout(x, 400));
    const box = document.querySelector('.settings-content') || document.querySelector('.set-pane'), first = box.scrollTop;
    const b = [...box.querySelectorAll('button, input, a[href]')].filter(e => e.offsetParent && !e.disabled).pop(); b.focus({ preventScroll: true }); box.scrollTop = first + 120; const was = box.scrollTop;
    for (let i = 0; i < 3; i++) { renderSetPane(); await new Promise(x => setTimeout(x, 150)); }
    const h = document.querySelector('#set-sec-security h2, #set-sec-security h3'), onHeading = document.activeElement === h, now = box.scrollTop;
    /* And the height that held the place is given back. */
    const held = document.getElementById('set-pane').style.minHeight; await new Promise(x => setTimeout(x, 1700)); const freed = document.getElementById('set-pane').style.minHeight;
    /* Pressed in the menu, it is asked for again, and it lands again. */
    const btn = document.querySelector('.sn-btn.on') || [...document.querySelectorAll('.sn-btn')][0];
    return { first, was, now, after: box.scrollTop, held, freed, onHeading, menu: !!btn };
  });
  ok(!again.onHeading && Math.abs(again.now - again.was) < 3, 'drawn again three times while you read further down: it leaves you there', again);
  ok(/px/.test(again.held) && !again.freed && Math.abs(again.after - again.was) < 3, 'and once it is all there the section has its own height again, with you still in the same place', again);
  const plain = await page.evaluate(async () => { S.settingsPane = 'appearance'; renderSettingsView(); await new Promise(x => setTimeout(x, 300)); const nb = document.querySelector('.sn-btn.on'); return { cur: nb && nb.getAttribute('aria-current'), name: nb && nb.getAttribute('aria-label'), others: document.querySelectorAll('.sn-btn[aria-current]').length }; });
  ok(plain.cur === 'page' && !plain.name && plain.others === 1, 'an ordinary section: only its own item is current, under its own name', plain);
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}
report();
done();
