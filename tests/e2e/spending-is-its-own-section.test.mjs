/* SPENDING HAS ITS OWN TAB; UPGRADE IS THE PLANS AND NOTHING ELSE.

   The screen that decides how much money AMV may spend for you. Everything
   behind it was already right - the limits are held on the account, the
   monthly ceiling is counted through the atomic counter, every number is
   re-checked on the server before a purchase. What kept being wrong was where
   it lived: appended to the bottom of Plan & usage (its heading 1798px down a
   3698px pane), then a Settings row, then a page that Upgrade opened with the
   plans at the very bottom.

   The owner's call: "Remove this from upgrade plan" - and Spending keeps its
   own tab, shortened. So Upgrade is the plans, centred; Spending is the money
   AMV may spend for you; the long explanations are one tap away; and the
   consent step is never folded. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { overflowingElement } from '../lib/layout.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;
await page.evaluate(() => {
  document.getElementById('cookie-consent-banner')?.remove();
  S.user = { name: 'Owner', email: 'owner@amv.test', ini: 'O', provider: 'email' };
  store('amv_user', S.user);
});

section('Upgrade opens the plans, and nothing about Spending');
{
  const v = await page.evaluate(async () => {
    setTab('plans');
    await new Promise(r => setTimeout(r, 400));
    const t = document.getElementById('vc').innerText;
    const head = document.querySelector('.pl2-head');
    const cards = document.querySelectorAll('.pl2 .pl2-grid > .pl2-card').length;
    return { t, cards, centred: head ? getComputedStyle(head).textAlign : '' };
  });
  ok(v.cards >= 3, 'the plan cards are there', v.cards);
  ok(!/Everywhere your money goes|Money AMV can spend|Buy without asking|Investing|Your responsibility/i.test(v.t),
     'and none of the Spending page is - this was the complaint', v.t.slice(0, 200));
  ok(v.centred === 'center', 'centred', v.centred);
}

section('Every plan’s detail is centred');
{
  for (const plan of ['pro', 'elite', 'ultra']) {
    const v = await page.evaluate(async (p) => {
      try { _upgradeFor = p; } catch (e) {}
      await _lazyLoad('settings-panes.js', () => typeof window._renderSetPaneInner === 'function');
      setTab('upgrade');
      await new Promise(r => setTimeout(r, 300));
      const u = document.querySelector('.upg');
      const vc = document.getElementById('vc').getBoundingClientRect();
      const sum = document.querySelector('.upg2-sum');
      if (!u || !sum) return null;
      const r = u.getBoundingClientRect();
      /* Since Dec 8 the page is a two-column checkout whose text reads from
         the left, as the leading assistants' do; it is the page that is
         centred, and the summary that names the plan. */
      return { offCentre: Math.round(Math.abs((r.left + r.right) / 2 - (vc.left + vc.right) / 2)),
               plan: sum.dataset.plan };
    }, plan);
    ok(v && v.offCentre <= 24 && v.plan === plan, plan + ': the detail sits on the centre line', v);
  }
}

section('Spending is its own tab, and is only Spending');
{
  const v = await page.evaluate(async () => {
    setTab('spend');
    /* The limits pane arrives from spending.js the first time. */
    for (let i = 0; i < 100 && typeof window._renderSpendingPaneNow !== 'function'; i++) await new Promise(r => setTimeout(r, 50));
    await new Promise(r => setTimeout(r, 500));
    const vc = document.getElementById('vc');
    const t = vc.innerText;
    return {
      title: (vc.querySelector('.spv-t') || {}).textContent,
      plans: vc.querySelectorAll('.pg .plan, .pg > *, .pl2-card').length,
      planBlock: /Your plan, and what it gives you|Upgrade your plan|How the limit actually works/i.test(t),
      whatFolded: (() => { const d = vc.querySelector('details.mf-what'); return !!d && !d.open; })(),
      /* The consent opens when the switch is pressed (Nov 27), right under it. */
      gate: (() => { document.getElementById('mf-enabled').click(); return /Before AMV can spend anything/i.test(vc.innerText); })(),
      gateFolded: !!(vc.querySelector('.mf-gate') && vc.querySelector('.mf-gate').closest('details')),
      /* With nothing bought the month says so: spent $0.00. */
      purchases: /Spent this month/i.test(t) && (document.getElementById('spx-spent') || {}).textContent === '$0.00',
      chars: t.length,
      /* In the account menu, by name, since Dec 15 (suggestion 31). */
      rail: (() => { document.getElementById('nav-av').click(); const b = document.querySelector('.prof-item[data-ptab="spend"]'); const t = b && b.textContent.trim(); document.body.click(); return t === 'Spending'; })(),
    };
  });
  ok(v.title === 'Spending', 'titled Spending', v.title);
  ok(v.rail, 'with its own entry, by name, in the account menu', v.rail);
  ok(!v.planBlock && v.plans === 0, 'no plan block and no plan grid on it', v);
  ok(v.whatFolded, 'the explanation of what it is folded behind one line', v.whatFolded);
  ok(v.gate && !v.gateFolded, 'while the consent step stays in plain sight - a decision is never folded', v);
  ok(v.purchases, 'and purchases, with an honest empty state');
}

section('An old address for Spending opens the tab');
{
  const v = await page.evaluate(async () => {
    S.settingsPane = 'spending'; setTab('settings');
    await new Promise(r => setTimeout(r, 400));
    return { tab: S.tab, rows: [...document.querySelectorAll('.sn-btn')].map(b => b.dataset.sp) };
  });
  ok(v.tab === 'spend', 'a link to the Spending setting lands on the Spending tab, not on Account', v.tab);
}

section('The limits live in exactly one place');
{
  const v = await page.evaluate(async () => {
    S.settingsPane = 'billing'; setTab('settings');
    await new Promise(r => setTimeout(r, 700));
    /* Scoped to Settings: the Spending screen it was opened over keeps its own
       limits (shown before consent since Nov 27), and that is the one place. */
    const pane = document.getElementById('set-pane') || document.querySelector('.set-pane');
    return { caps: pane ? pane.querySelectorAll('#mf-cap').length : -1, usage: !!document.getElementById('set-sec-usage') };
  });
  ok(v.caps === 0, 'Plan & billing holds no second copy of the spending limits', v.caps);
  ok(v.usage, 'while usage is still part of the plan screen');
}

section('Both work on a phone');
{
  await page.setViewportSize({ width: 390, height: 844 });
  for (const t of ['plans', 'spend']) {
    await page.evaluate(async (tab) => { setTab(tab); await new Promise(r => setTimeout(r, 400)); }, t);
    const bad = await overflowingElement(page);
    ok(!bad, t + ': nothing pushes the page sideways at 390px', bad);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

section('Nothing threw');
ok(errors.length === 0, 'zero uncaught page errors', JSON.stringify(errors.slice(0, 3)));

await app.close();
report();
done();
