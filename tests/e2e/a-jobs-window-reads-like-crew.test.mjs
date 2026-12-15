/* A JOB'S WINDOW READS LIKE CREW'S MAIN SCREEN (queue item 25, owner Dec 13:
   "a job's own screen looks bad - make it as good as Crew's main screen";
   Dec 15: it is the window that opens on a job).

   Checked on the window itself, on a computer and a phone, dark and light:
   headings in plain sentence case like Crew's (not small grey capitals),
   what the job connects to as a plain list - no box around each row or its
   icon, a hairline between rows - and a footer that fits a phone: the plan
   line on its own, the two buttons side by side, nothing off the edge. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const look = (page) => page.evaluate(() => {
  const w = document.querySelector('.cj-p'), cs = (e) => getComputedStyle(e);
  const ks = [...w.querySelectorAll('.cj-p-k')];
  const rows = [...w.querySelectorAll('.cwp-u')];
  const btns = [...w.querySelectorAll('.cj-p-f .btn')].map(b => b.getBoundingClientRect());
  const plan = w.querySelector('.cj-p-plan');
  return {
    heads: ks.map(k => ({ t: k.textContent, tt: cs(k).textTransform, col: cs(k).color })),
    tx: (() => { const p = document.createElement('i'); p.style.color = 'var(--tx)'; document.body.appendChild(p); const c = getComputedStyle(p).color; p.remove(); return c; })(),
    rows: rows.map((r, i) => ({ border: cs(r).borderLeftWidth, bg: cs(r).backgroundColor, top: i ? cs(r).borderTopWidth : '-', ic: cs(r.querySelector('.cwp-u-ic')).backgroundColor })),
    head: cs(w.querySelector('.cj-p-ic')).backgroundColor,
    btns: btns.map(b => ({ l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top) })),
    plan: plan ? (() => { const r = plan.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), right: Math.round(r.right) }; })() : null,
    vw: innerWidth,
  };
});
const clear = (c) => c === 'rgba(0, 0, 0, 0)' || c === 'transparent';

for (const [name, opts] of [['a computer', { viewport: { width: 1280, height: 860 } }], ['a phone', { viewport: { width: 390, height: 844 }, hasTouch: true }]]) {
  const app = await bootApp({ tab: 'chat', ...opts, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
  const { page, errors } = app;
  await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); setTab('crew'); });
  await page.waitForTimeout(2000);
  for (const theme of ['dark', 'light']) {
    section('On ' + name + ', ' + theme + ': the job hunt’s window');
    await page.evaluate((t) => { _themeApply(t); cwPeek('travel_guardian'); }, theme);
    await page.waitForSelector('.cj-p .cwp-u', { timeout: 5000 });
    const r = await look(page);
    ok(r.heads.length >= 3 && r.heads.every(h => h.tt === 'none' && h.col === r.tx && /^[A-Z][a-z]/.test(h.t)), 'headings in plain sentence case, in the text colour', r.heads);
    ok(r.rows.length >= 2 && r.rows.every(x => x.border === '0px' && clear(x.bg) && clear(x.ic)), 'what it connects to is a plain list - no box around a row or its icon', r.rows);
    ok(r.rows.slice(1).every(x => x.top === '1px'), 'with a hairline between rows', r.rows.map(x => x.top));
    ok(clear(r.head), 'the job’s own icon sits plain too', r.head);
    ok(r.btns.length === 2 && r.btns.every(b => b.l >= 0 && b.r <= r.vw) && r.btns[0].r <= r.btns[1].l && r.btns[0].t === r.btns[1].t, 'the two buttons side by side, both on screen, not overlapping', r.btns);
    if (name === 'a phone') ok(r.plan && r.plan.bottom <= Math.min(...r.btns.map(b => b.t)), 'on a phone the plan line sits above the buttons', r.plan);
    await page.screenshot({ path: '/tmp/claude-0/s/637679912587/scratchpad/job-window-' + (name === 'a phone' ? 'phone' : 'desk') + '-' + theme + '.png' });
    await page.evaluate(() => closeOvr());
  }
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
  await app.close();
}

if (report('a-jobs-window-reads-like-crew') > 0) process.exitCode = 1;
done();
