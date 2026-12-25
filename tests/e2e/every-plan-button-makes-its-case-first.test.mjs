/* A CARD IN A ROW OF FOUR IS NOT ENOUGH TO DECIDE $75 A MONTH ON.

   Billing's rows already opened the plan's own page. The pricing cards did not:
   "Go Elite - $75/mo" went straight to the card form, and the only thing the
   person had read by then was a one-line anchor and seven clipped bullets - the
   first of which, on Elite and Ultra, is not a feature at all but a pointer:
   "Everything in Pro, plus:". So the most important part of what they would be
   buying was a reference to a card they had just scrolled past.

   Three routes to money existed and they disagreed: Billing went to the plan
   page, the cards went to checkout, and pro/elite with a direct payment link
   configured went somewhere else again. Now there is ONE: every button naming a
   paid plan opens that plan's page, and that page has the single control that
   starts a payment - including the direct-link case, decided at the moment it
   is needed rather than in two places that have to agree.

   And the pointer is kept. Every lower paid rung is expanded underneath from
   the same `_planPitch` the cards render from, so somebody on Free reading the
   Elite page is told what Pro gives them instead of being sent to find out. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'plans' });
const { page, errors } = app;

section('Every paid card offers the plan, not the card form');
{
  const btns = await page.evaluate(async () => {
    await _lazyLoad('settings-panes.js', () => typeof window._renderSetPaneInner === 'function'); _setPlan('free'); setTab('plans');
    await new Promise(r => setTimeout(r, 400));
    return [...document.querySelectorAll('#vc .pl2-card .pl2-cta')]
      .filter(b => b.dataset.darg)
      .map(b => ({ txt: b.textContent.trim(), dact: b.dataset.dact, plan: b.dataset.darg }));
  });
  const paid = btns.filter(b => ['pro', 'elite', 'ultra'].indexOf(b.plan) >= 0);
  ok(paid.length === 3, 'all three paid tiers have a button', btns);
  ok(paid.every(b => b.dact === 'openUpgrade'),
     'and every one of them opens that plan’s page', paid);
  ok(!paid.some(b => b.dact === 'openCheckout'),
     'none of them still goes straight to payment', paid);
  /* The direct-payment-link branch used to fire here and skip the argument
     entirely. It is not a special case on this screen any more. */
  const direct = await page.evaluate(async () => {
    S.sp = 'https://pay.example/pro'; S.se = 'https://pay.example/elite';
    setTab('plans'); await new Promise(r => setTimeout(r, 400));
    return [...document.querySelectorAll('#vc .pl2-card .pl2-cta')]
      .filter(b => b.dataset.darg).map(b => b.dataset.dact);
  });
  ok(direct.every(d => d === 'openUpgrade'),
     'even when a plan has its own payment link configured', direct);
  await page.evaluate(() => { S.sp = ''; S.se = ''; });
}

section('The page it opens argues the whole case');
{
  const r = await page.evaluate(async () => {
    _setPlan('free'); setTab('plans');
    await new Promise(r => setTimeout(r, 300));
    (document.querySelector('#vc .pl2-card .pl2-cta[data-darg="elite"]') || { click(){} }).click();
    await new Promise(r => setTimeout(r, 400));
    const vc = document.getElementById('vc');
    return {
      tab: S.tab,
      name: (vc.querySelector('.upg2-sum-t') || {}).textContent,
      onNow: ((vc.querySelector('.upg-pick.now') || {}).textContent || ''),
      own: [...vc.querySelectorAll('.upg-feats .plnfl li')].map(e => e.textContent.trim()),
      groups: [...vc.querySelectorAll('.upg-inh-h')].map(e => e.textContent.trim()),
      inherited: [...vc.querySelectorAll('.upg-inh .plnfl li')].map(e => e.textContent.trim()),
      crosses: vc.querySelectorAll('.upg-inh .fxx').length,
      cta: (vc.querySelector('#upg-pay') || {}).textContent,
    };
  });
  ok(r.tab === 'upgrade', 'it lands on the plan’s own screen', r.tab);
  ok(/Elite/.test(r.name || ''), 'for the plan that was pressed', r.name);
  ok(/Free/.test(r.onNow || ''), 'and says what they are on now', r.onNow);
  ok(r.own.length >= 6, 'the plan’s own list is there', r.own.length);

  ok(r.groups.join(',') === 'Everything in Pro',
     'with the tier below it expanded, not just referred to', r.groups);
  ok(r.inherited.length >= 6,
     'and that expansion is the real list, not a heading over nothing', r.inherited.length);
  ok(/Crew does your jobs on schedule, even with AMV closed/.test(r.inherited.join(' ')),
     'carrying what Pro actually gives you', r.inherited.slice(0, 3));
  /* A `[0, ...]` row is something a tier does NOT include. Printing one under a
     heading saying what comes included with Elite would be nonsense: Elite has
     agents, and the row saying Free does not is about Free. */
  ok(r.crosses === 0, 'and nothing in it is a feature the plan lacks', r.crosses);
  /* "Proceed to checkout" rather than "Proceed to payment" - the owner's own
     words for it. Matched on either, because what this line is holding is that
     ONE control on the page goes on to take money, not which noun it uses. */
  ok(/payment|checkout/i.test(r.cta || ''), 'one control goes on to pay', r.cta);
}

section('Ultra expands both rungs beneath it');
{
  const g = await page.evaluate(async () => {
    openUpgrade('ultra');
    await new Promise(r => setTimeout(r, 400));
    return {
      groups: [...document.querySelectorAll('.upg-inh-h')].map(e => e.textContent.trim()),
      /* The pointer row stays at the top of the plan's OWN list - it is what
         the expansion below is keeping. */
      firstOwn: (document.querySelector('.upg-feats .plnfl li') || {}).textContent,
    };
  });
  ok(g.groups.join(' | ') === 'Everything in Pro | Everything in Elite',
     'in ladder order, so the reader builds up rather than jumps', g.groups);
  ok(/Everything in Elite/.test(g.firstOwn || ''),
     'and the pointer it keeps is still the first thing said', g.firstOwn);
}

section('Pro has nothing beneath it, and does not pretend otherwise');
{
  const r = await page.evaluate(async () => {
    openUpgrade('pro');
    await new Promise(r => setTimeout(r, 400));
    return { groups: document.querySelectorAll('.upg-inh-h').length,
             block: document.querySelectorAll('.upg-inh').length };
  });
  ok(r.groups === 0 && r.block === 0,
     'no empty "everything in" section on the first paid rung', r);
}

section('The out-of-allowance nudge opens the plan it names');
{
  /* It said "Upgrade to Pro" and then dropped people on a grid of four, which
     is the nudge forgetting what it just offered. "See plans" still means the
     grid - that one names no plan, so there is nothing to open - and the two
     are told apart by whether the button carries a plan, not by its label.

     The plan and the label are now read off the same rung, so the button
     cannot end up named after one plan and wired to another. That is what this
     checks: the word on it and the plan behind it have to agree. */
  const r = await page.evaluate(async () => {
    _setPlan('free'); setTab('chat');
    await new Promise(x => setTimeout(x, 200));
    setMsgs([{ r: 'a', c: '', _quota: true, _quotaReset: Date.now() + 3600000 }]);
    renderChatMsgs();
    await new Promise(x => setTimeout(x, 300));
    const b = document.querySelector('#cm .quota-upgrade');
    if (!b) return { missing: true };
    const named = b.textContent.trim(), plan = b.dataset.plan;
    b.click();
    await new Promise(x => setTimeout(x, 450));
    const vc = document.getElementById('vc');
    return { named, plan, tab: S.tab,
             opened: (vc.querySelector('.upg2-sum-t') || {}).textContent };
  });
  ok(!r.missing, 'the nudge has its button', r);
  ok(r.plan === 'pro', 'wired to the next rung up from Free', r);
  ok(new RegExp(r.plan, 'i').test(r.named || ''),
     'and named after the plan it is wired to', r);
  ok(r.tab === 'upgrade', 'pressing it opens a plan, not a grid of four', r);
  ok(/Pro/.test(r.opened || ''), 'the one it offered', r);

  /* The other button on that card names no plan. It must still reach the grid,
     because "See plans" is a request for the grid. */
  const seePlans = await page.evaluate(async () => {
    setTab('chat'); await new Promise(x => setTimeout(x, 200));
    window.__refusalPlain = true;
    const b = document.createElement('button');
    b.className = 'ai-snag-retry'; b.dataset.action = 'quota-upgrade';
    document.getElementById('cm').appendChild(b);
    b.click();
    await new Promise(x => setTimeout(x, 400));
    return S.tab;
  });
  ok(seePlans === 'plans', 'a button naming no plan still reaches the grid', seePlans);
}

section('Back goes back to where they actually came from');
{
  /* It always returned to Billing, which was right while Billing was the only
     door. Sending somebody who pressed Go Elite on the Plans screen to Billing
     is the same small insult as dropping them at the top of a page they were
     halfway down. */
  const fromPlans = await page.evaluate(async () => {
    setTab('plans'); await new Promise(r => setTimeout(r, 300));
    (document.querySelector('#vc .pl2-card .pl2-cta[data-darg="pro"]') || { click(){} }).click();
    await new Promise(r => setTimeout(r, 400));
    /* Null-safe on purpose. When this breaks, it breaks by never opening the
       upgrade page at all - and a suite that throws TypeError there aborts the
       run and reports nothing about WHICH claim failed. A missing control is a
       result, so it is recorded as one. */
    const b = document.querySelector('.upg-back');
    const label = b ? b.textContent.trim() : '(no back control - upgrade page never opened)';
    if (b) b.click();
    await new Promise(r => setTimeout(r, 400));
    return { label, tab: S.tab };
  });
  /* One step back at a time (the owner, Dec 22, instead of audit row A122's one way to
     the chat from everywhere): a plan goes to the plans, the plans to the chat. */
  ok(fromPlans.label === 'Back to plans', 'the control says where it goes', fromPlans.label);
  ok(fromPlans.tab === 'plans', 'and goes there', fromPlans.tab);

  const fromBilling = await page.evaluate(async () => {
    /* Billing no longer lists the plans itself - its one plan control opens
       the Plans page (checked below). A plan page opened while on Billing,
       from the compare table or anywhere else, still goes back there. */
    setTab('billing'); await new Promise(r => setTimeout(r, 400));
    openUpgrade('elite');
    await new Promise(r => setTimeout(r, 400));
    /* Null-safe on purpose. When this breaks, it breaks by never opening the
       upgrade page at all - and a suite that throws TypeError there aborts the
       run and reports nothing about WHICH claim failed. A missing control is a
       result, so it is recorded as one. */
    const b = document.querySelector('.upg-back');
    const label = b ? b.textContent.trim() : '(no back control - upgrade page never opened)';
    if (b) b.click();
    await new Promise(r => setTimeout(r, 400));
    return { label, tab: S.tab };
  });
  ok(fromBilling.label === 'Back to plans', 'from Billing too, the same one way back', fromBilling.label);
  ok(fromBilling.tab === 'plans', 'to the plans', fromBilling.tab);
  const plansBack = await page.evaluate(async () => { setTab('plans'); await new Promise(r => setTimeout(r, 300)); const b = document.getElementById('pl2-back'); const label = b ? b.textContent.trim() : ''; const q = b ? b.getBoundingClientRect() : { top: 9e9, height: 0 }; if (b) b.click(); await new Promise(r => setTimeout(r, 300)); return { label, top: Math.round(q.top), h: Math.round(q.height), tab: S.tab }; });
  ok(plansBack.label === 'Back to chat' && plansBack.top < 200 && plansBack.h >= 44 && plansBack.tab === 'chat', 'and Plans, which had no way out, has it at the top', plansBack);

  const change = await page.evaluate(async () => {
    setTab('billing'); await new Promise(r => setTimeout(r, 400));
    const b = document.querySelector('#vc .bill-plans');
    if (b) b.click();
    await new Promise(r => setTimeout(r, 400));
    return { found: !!b, tab: S.tab };
  });
  ok(change.found && change.tab === 'plans', 'Billing’s plan button opens the plans, the one place a plan is chosen', change);

  /* Opening a plan from a plan page must not make Back a loop with no exit. */
  const chained = await page.evaluate(async () => {
    setTab('plans'); await new Promise(r => setTimeout(r, 300));
    openUpgrade('pro'); await new Promise(r => setTimeout(r, 300));
    openUpgrade('elite'); await new Promise(r => setTimeout(r, 300));
    const b = document.querySelector('.upg-back');
    if (b) b.click();
    await new Promise(r => setTimeout(r, 400));
    return S.tab;
  });
  ok(chained !== 'upgrade', 'a second plan opened from the first still has a way out', chained);
}

section('Nothing threw');
ok(errors.length === 0, 'zero uncaught page errors', errors.slice(0, 3));

await app.close();
report();
done();
