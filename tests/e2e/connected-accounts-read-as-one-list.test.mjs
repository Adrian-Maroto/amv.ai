/* CONNECTED ACCOUNTS READ AS ONE CLEAR LIST (queue item 20, owner Dec 13:
   "connected accounts should look good - clear, not square boxes, like the
   best connected screens").

   Checked on the screen with three accounts (one broken), in dark and light
   and on a phone: one rounded list with a hairline between accounts rather
   than a box each; each account's mark round, its own colour (Google and
   GitHub are not one grey "G"); a broken one with a red edge and its
   Reconnect on a line of its own under its words. Still a letter, never a
   brand's logo (the owner's rule, _appMarkHTML). */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const seed = (page) => page.evaluate(() => {
  const now = Date.now();
  _connState = { state: 'ready', err: '', data: { configured: true, providers: [{ id: 'google', name: 'Google', ready: true }, { id: 'github', name: 'GitHub', ready: true }, { id: 'slack', name: 'Slack', ready: true }],
    items: [{ id: 'c1', provider: 'google', name: 'Google', scopes: ['mail.read', 'calendar.read'], at: now - 3e8, lastUsed: now - 36e5, lastJob: 'Morning brief', unattended: true },
            { id: 'c2', provider: 'github', name: 'GitHub', scopes: ['repo.read'], at: now - 8e8 },
            { id: 'c3', provider: 'slack', name: 'Slack', scopes: ['slack.read'], at: now - 9e7, broken: true }] } };
  _connPaint(); const s = document.getElementById('conn-sec'); s.hidden = false; s.scrollIntoView();
});
const look = (page) => page.evaluate(() => {
  const g = document.querySelector('#conn-sec .conn-grid'), rows = [...g.querySelectorAll(':scope > .conn-row')];
  const gr = g.getBoundingClientRect(), cs = getComputedStyle(g);
  const marks = rows.map(r => { const m = r.querySelector('.conn-tile .int-mono'), b = m.getBoundingClientRect(), c = getComputedStyle(m); const p = getComputedStyle(m.parentElement); return { w: Math.round(b.width), h: Math.round(b.height), radius: parseFloat(c.borderTopLeftRadius), round: p.overflow === 'hidden' && /^(50%|[2-9]\dpx)$/.test(p.borderTopLeftRadius), bg: c.backgroundColor, letter: m.textContent }; });
  const broken = rows.find(r => r.classList.contains('broken'));
  const text = broken.querySelector('.conn-can').getBoundingClientRect(), re = broken.querySelector('.conn-re').getBoundingClientRect();
  return {
    oneList: cs.display === 'flex' && cs.flexDirection === 'column' && parseFloat(cs.borderTopLeftRadius) >= 8 && parseFloat(cs.borderTopWidth) >= 1,
    rowsFill: rows.every(r => Math.abs(r.getBoundingClientRect().width - gr.width) <= 3),
    rowBoxes: rows.map(r => { const c = getComputedStyle(r); return parseFloat(c.borderLeftWidth) + parseFloat(c.borderRightWidth) + parseFloat(c.borderTopLeftRadius); }),
    hairlines: rows.slice(1).every(r => parseFloat(getComputedStyle(r).borderTopWidth) >= 1),
    marks, redEdge: /inset/.test(getComputedStyle(broken).boxShadow) || parseFloat(getComputedStyle(broken).borderLeftWidth) >= 3,
    reBelow: re.top >= text.bottom - 1, reAligned: Math.abs(re.left - text.left) <= 2,
    inside: rows.every(r => r.getBoundingClientRect().right <= innerWidth + 1),
  };
});

for (const [name, opts] of [['1280 wide', { viewport: { width: 1280, height: 900 } }], ['a phone', { viewport: { width: 390, height: 844 }, hasTouch: true }]]) {
  const app = await bootApp({ tab: 'chat', ...opts, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
  const { page, errors } = app;
  await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); setTab('integrations'); });
  await page.waitForTimeout(1800);
  for (const theme of ['dark', 'light']) {
    section(name + ', ' + theme + ': one clear list');
    await page.evaluate((t) => _themeApply(t), theme);
    await seed(page);
    await page.waitForTimeout(300);
    const r = await look(page);
    ok(r.oneList && r.rowsFill, 'the accounts are one rounded list, each row its full width', r);
    ok(r.rowBoxes.every(x => x === 0) && r.hairlines, 'with a hairline between them, not a box around each', r.rowBoxes);
    ok(r.marks.every(m => m.w >= 36 && m.w === m.h && (m.radius >= m.w / 2 || m.round)), 'each mark is round', r.marks);
    ok(r.marks[0].letter === 'G' && r.marks[1].letter === 'G' && r.marks[0].bg !== r.marks[1].bg, 'Google and GitHub are told apart by colour, not one grey G', r.marks.map(m => m.bg));
    ok(r.redEdge, 'the one that stopped working has a red edge', r.redEdge);
    ok(r.reBelow && r.reAligned, 'and its Reconnect sits under its words, lined up with them', { below: r.reBelow, aligned: r.reAligned });
    ok(r.inside, 'nothing runs off the screen');
  }
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}

if (report('connected-accounts-read-as-one-list') > 0) process.exitCode = 1;
done();
