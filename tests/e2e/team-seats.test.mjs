/* TEAMS AND SEATS - the screen side of AMV-100.

   A team that inherits one subscription is only safe if the app tells the truth
   about it in three places, and each of those was wrong before:

     - The pitch claimed "team-grade limits: higher usage and more jobs at
       once". A team shares ONE allowance. That sentence sold the opposite of
       what shipped, which is the definition of a feature that does not work.
     - The whole tab was gated on the viewer's own plan, so a free teammate
       invited onto an Elite team - the entire point of a seat - was shown an
       upgrade wall for a team they were already a member of.
     - A failed load answered "you have no team", so one dropped request put an
       owner in front of a create-a-team form for a team that already existed.

   Plus the seat state itself: when an owner downgrades, the plan quietly stops
   covering whoever joined last. Nobody can act on that unless it is on screen. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { overflowingElement } from '../lib/layout.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Owner', email: 'owner@x.com', ini: 'O' } });
const { page, errors } = app;

/* Drive AMVTeam's transport rather than the render functions, so what is under
   test is the same path a real request takes. */
const serve = (team, opts = {}) => page.evaluate(([t, o]) => {
  window.__teamCalls = [];
  window.AMVTeam.enabled = () => true;
  window.AMVTeam._cache = null;
  window.AMV_API._fetch = async (path, init) => {
    window.__teamCalls.push(path);
    if (o.fail) throw new Error('network down');
    if (path === '/team/get') return { ok: true, status: 200, json: async () => ({ ok: true, team: t }) };
    if (path === '/team/invite') return { ok: true, status: 200, json: async () => o.invite || { ok: true, inviteToken: 'x', inviteLink: '?invite=x' } };
    return { ok: true, status: 200, json: async () => ({ ok: true }) };
  };
  saveStr('amv_plan', o.plan || 'elite');
  S.tab = 'team';
  return setTab('team');
}, [team, opts]);

const view = () => page.evaluate(() => ((document.getElementById('set-modal') || document.getElementById('vc')) || {}).textContent || '');

const TEAM = {
  id: 'team_abc', name: 'Acme', ownerEmail: 'owner@x.com',
  members: [
    { email: 'owner@x.com', role: 'owner', joinedAt: 1, seated: true },
    { email: 'bob@x.com', role: 'member', joinedAt: 2, seated: true },
  ],
  plan: 'elite',
  seats: { used: 2, limit: 10, over: 0 },
};

section('The pitch describes the product that actually shipped');
{
  await serve(null, { plan: 'free' });
  await page.waitForFunction(() => /AMV for your team/.test((document.getElementById('set-modal') || document.getElementById('vc')).textContent), { timeout: 15000 });
  const t = await view();
  /* Asked for: "wdym I need Elite but it only costs 20 per person? It should
     be for organizations". The page sold a per-person plan and, further down,
     said Teams needed Elite. One offer now, and no wall in front of it. */
  ok(!/Which plan do I need|unlocks on the|Upgrade to Elite/.test(t), 'no "you need Elite" wall in front of a plan anyone can buy', t.slice(0, 0));
  ok(/\$\d+ per person \/ month/.test(t) && /Minimum \d+ people/.test(t), 'one price per person, with its minimum', t.slice(0, 0));
  ok(await page.evaluate(() => /Add Team workspace/.test((document.getElementById('seat-buy') || {}).textContent || '')), 'and one button to start a team workspace');
  ok(!/Higher usage and more jobs at once/i.test(t),
     'the claim that a team buys more usage is gone, because it never did');
  ok(/one bill, not one per person/i.test(t),
     'and is replaced by what a seat really is', t.slice(0, 0));
  ok(/Elite includes 10, Ultra 25/.test(t), 'with the number of seats stated up front');
}

section('Yearly is a real choice that reaches checkout as yearly');
{
  const r = await page.evaluate(async () => {
    const calls = [];
    const orig = { co: AMV_API.stripeCheckout, live: Object.getOwnPropertyDescriptor(AMV_API, 'live') };
    Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true });
    Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => true });
    AMV_API.stripeCheckout = async (...a) => { calls.push(a); const e = new Error('x'); e.code = 'not_configured'; throw e; };
    /* Since Dec 11 Team checkout is the shared payment step, which asks the
       route directly; the server's refusal for an unconfigured price is this. */
    const prevFetch = AMV_API._fetch;
    AMV_API._fetch = async (path, init) => {
      if (path !== '/v1/stripe/checkout') return prevFetch(path, init);
      const b = JSON.parse(init.body || '{}'); calls.push([b.plan, '', b.seats, b.cycle]);
      return { ok: false, status: 503, json: async () => ({ error: 'not configured', code: 'not_configured' }) };
    };
    document.querySelector('[data-team-cycle="year"]').click();
    document.getElementById('seat-buy').click();
    /* First the workspace being bought, on a page of its own - not a popup
       (owner, Nov 25) - then the payment. */
    for (let i = 0; i < 60 && !document.getElementById('tsu-go'); i++) await new Promise(r => setTimeout(r, 50));
    const pg = document.querySelector('#vc .tsu');
    const setup = pg ? { text: pg.innerText, rows: pg.querySelectorAll('.tsu-row').length, charged: calls.length,
                         overlay: !!document.querySelector('#ovr .ov'), kept: sessionStorage.getItem('amv_team_setup'),
                         yearPressed: (document.querySelector('[data-tsu-cycle="year"]') || {}).getAttribute?.('aria-pressed') } : null;
    document.getElementById('tsu-go') && document.getElementById('tsu-go').click();
    await new Promise(r => setTimeout(r, 200));
    const out = { calls, setup, say: (document.getElementById('tsu-say') || {}).textContent || '',
                  total: (document.getElementById('tsu-total') || {}).textContent || '' };
    /* More people redraws the workspace and the order together. */
    document.querySelector('[data-tsu-cycle="month"]').click();
    const before = document.querySelectorAll('#tsu-list .tsu-row').length;
    document.querySelector('[data-tsu-step="1"]').click();
    out.more = { before, after: document.querySelectorAll('#tsu-list .tsu-row').length, n: document.getElementById('tsu-n').value,
                 total: document.getElementById('tsu-total').textContent, pick: loadStr('amv_seat_pick') };
    document.querySelector('[data-tsu-step="-1"]').click();
    document.getElementById('tsu-back').click();
    await new Promise(r => setTimeout(r, 100));
    out.back = { landing: !!document.getElementById('seat-buy'), kept: sessionStorage.getItem('amv_team_setup') };
    AMV_API.stripeCheckout = orig.co;
    delete AMV_API.hasSession; if (orig.live) Object.defineProperty(AMV_API, 'live', orig.live); else delete AMV_API.live;
    return out;
  });
  ok(r.setup && !r.setup.overlay && r.setup.kept === '1', 'the button opens a page of its own, not a popup', r.setup);
  ok(r.setup && /Preview/.test(r.setup.text) && /Owner/.test(r.setup.text) && /Admin/.test(r.setup.text) && /Member/.test(r.setup.text) && /Who can do what/i.test(r.setup.text),
     'it shows the workspace being bought: the roles and what each may do', r.setup);
  ok(r.setup && r.setup.rows >= 2 && /Step 1 of 2/i.test(r.setup.text) && r.setup.charged === 0 && r.setup.yearPressed === 'true',
     'with the seats as places to invite into, and the yearly choice carried over, before anything is asked of checkout', r.setup);
  ok(r.calls.length === 1 && r.calls[0][0] === 'team' && r.calls[0][3] === 'year' && r.calls[0][2] >= 3, 'checkout is asked for the team plan, yearly, with the seats', r.calls);
  ok(!/\$/.test(r.total) && /billed yearly/.test(r.total), 'no yearly figure is invented', r.total);
  ok(/Yearly Team billing is not switched on/.test(r.say) && /nothing was charged/i.test(r.say), 'and an unconfigured yearly price says so, charging nothing', r.say);
  ok(r.more.after === r.more.before + 1 && /\$\d+ a month/.test(r.more.total) && r.more.pick === r.more.n,
     'one more person adds a seat to the workspace and to the total', r.more);
  ok(r.back.landing && r.back.kept === null, 'and Back returns to the Team page', r.back);
}

section('A member without the plan still sees their own team');
{
  /* The case the gate got backwards. Somebody on a free plan who was invited
     onto an Elite team is a full member - the team is paying for their seat. */
  await serve(TEAM, { plan: 'free' });
  await page.waitForFunction(() => /Acme/.test((document.getElementById('set-modal') || document.getElementById('vc')).textContent), { timeout: 15000 });
  const t = await view();
  ok(/Acme/.test(t), 'the team they belong to is what they are shown');
  ok(!/Which plan do I need/.test(t), 'and not an upgrade wall for a team they are already in');
  ok(!/Create your team/.test(t), 'nor an invitation to create a second one');
}

section('Seats are on screen, because only the owner can fix them');
{
  const over = JSON.parse(JSON.stringify(TEAM));
  over.plan = 'pro';
  over.members.push({ email: 'carol@x.com', role: 'member', joinedAt: 3, seated: false });
  over.members.push({ email: 'dan@x.com', role: 'member', joinedAt: 4, seated: false });
  over.seats = { used: 4, limit: 2, over: 2 };
  await serve(over, { plan: 'pro' });
  await page.waitForFunction(() => /Acme/.test((document.getElementById('set-modal') || document.getElementById('vc')).textContent), { timeout: 15000 });
  const t = await view();
  ok(/Seats you have2/.test(t) && /In your team 4/.test(t), 'two seats and four people, each said as what it is', t.slice(0, 300));
  ok(/2 people have no seat/.test(t), 'and says how many people it affects');
  ok(/they are using their own plan/.test(t), 'and what it means for them, in plain words');

  const flagged = await page.evaluate(() =>
    [...document.querySelectorAll('.vrow')].filter(r => /no seat/.test(r.textContent)).map(r => r.dataset.who));
  ok(flagged.length === 2, 'the affected members are named individually', flagged);
  ok(flagged.some(x => /carol/.test(x)) && flagged.some(x => /dan/.test(x)),
     'and they are the ones who joined last, not an arbitrary two', flagged);
  ok(!/owner@x.com[^]{0,40}no seat/.test(t), 'the owner is never the one squeezed out of their own team');
}

section('A failed load is not the same answer as an empty one');
{
  await serve(null, { fail: true });
  await page.waitForFunction(() => /could not reach the server/i.test((document.getElementById('set-modal') || document.getElementById('vc')).textContent), { timeout: 15000 });
  const t = await view();
  ok(/could not reach the server/i.test(t), 'it says the request failed');
  ok(!/Create your team/.test(t), 'rather than offering to create a team that may already exist');
  ok(!/Which plan do I need/.test(t), 'and without inventing a plan verdict it could not check');
  const retry = await page.evaluate(() => !!document.querySelector('[data-dact="renderTeamView"]'));
  ok(retry, 'and offers a way out rather than a dead end');
}

section('Running out of seats is answered where it happened');
{
  await serve(TEAM, { plan: 'elite',
    invite: { error: 'Your plan includes 10 seats. Upgrade to add more people, or remove someone first.',
              code: 'seat_limit', seats: { used: 10, limit: 10 } } });
  await page.click('[data-tseat-open="invite"]');
  await page.fill('#team-invite-email', 'eleventh@x.com');
  await page.click('#team-invite-btn');
  await page.waitForFunction(() => /seat is taken/i.test(document.getElementById('team-pane').textContent), { timeout: 15000 });
  const res = await page.evaluate(() => document.getElementById('team-pane').textContent);
  ok(/Upgrade to invite more people, or remove somebody first/.test(res), 'the reason stays on screen instead of a toast that vanishes', res);
  const again = await page.evaluate(() => { [...document.querySelectorAll('#team-pane button')].find(b => b.textContent === 'Close').click();
    return { invite: !!document.querySelector('[data-tseat-open="invite"]'), plans: !!document.querySelector('#team-do [data-stab="plans"]') }; });
  ok(again.plans && !again.invite, 'next to the one control that resolves it, and Invite is not offered again', again);
}

section('It fits on a phone');
{
  await page.setViewportSize({ width: 390, height: 844 });
  const over = JSON.parse(JSON.stringify(TEAM));
  over.members.push({ email: 'a-very-long-address-for-testing@somecompany.example', role: 'member', joinedAt: 3, seated: false });
  over.seats = { used: 3, limit: 2, over: 1 };
  await serve(over, { plan: 'elite' });
  await page.waitForFunction(() => /Acme/.test((document.getElementById('set-modal') || document.getElementById('vc')).textContent), { timeout: 15000 });
  const bad = await overflowingElement(page);
  ok(!bad, 'nothing on the team screen pushes the page sideways at 390px', bad);
  await page.setViewportSize({ width: 320, height: 700 });
  const bad2 = await overflowingElement(page);
  ok(!bad2, 'and it still holds on the narrowest phone in use', bad2);
}

section('A member has their own way off the team');
{
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { S.user.email = 'bob@x.com'; });
  await serve(TEAM, { plan: 'free' });
  await page.waitForFunction(() => /Acme/.test((document.getElementById('set-modal') || document.getElementById('vc')).textContent), { timeout: 15000 });
  const t = await view();
  ok(/Leave team/.test(t), 'a member is shown the exit, not only the owner');
  ok(/back to your own plan and your own allowance/.test(t),
     'and told exactly what changes, since their usage was pooled until now');

  const bad = await overflowingElement(page);
  ok(!bad, 'and it still fits on a phone', bad);

  await page.evaluate(() => { S.user.email = 'owner@x.com'; });
  await serve(TEAM, { plan: 'elite' });
  await page.waitForFunction(() => /Acme/.test((document.getElementById('set-modal') || document.getElementById('vc')).textContent), { timeout: 15000 });
  ok(!/Leave team/.test(await view()),
     'the owner is not offered it, because their subscription IS the team');
  await page.setViewportSize({ width: 1280, height: 900 });
}

section('Settings answers "what is a team", with numbers');
{
  /* The product could not answer it anywhere. The Team tab showed either a tool
     or an upgrade wall, and neither said how many people fit, what a seat gets
     them, or what happens to the allowance when somebody joins. */
  let fetches = 0;
  const r = await page.evaluate(async () => {
    window.__f = 0;
    window.AMVTeam.enabled = () => true;
    window.AMVTeam._cache = null;
    /* COUNT THE TEAM READ, NOT EVERY REQUEST THE SETTINGS SCREEN MAKES.

       This counted every call through _fetch, on the assumption that the only
       thing fetching on this screen was the team. That held while the app had
       no backend: AMV_API.live was false everywhere, so no other pane reached
       the network and the total happened to equal the team reads. With a real
       backend configured, the invite pane correctly asks /v1/referral for the
       person's referral code - and the count went to 2, reporting a re-render
       loop in the team pane that does not exist.

       The assertion is about ONE endpoint being read once. Counting that
       endpoint says so, and stays true however many other panes on this screen
       legitimately load their own data. */
    window.AMV_API._fetch = async (path) => { if(String(path||'').indexOf('/team/get') >= 0) window.__f++; return { ok: true, status: 200, json: async () => ({ ok: true, team: {
      id: 't1', name: 'Acme', members: [{ email: 'owner@x.com', role: 'owner' }],
      seats: { used: 1, limit: 10, over: 0 } } }) }; };
    S.settingsPane = 'teamset'; S.tab = 'settings'; setTab('settings');
    await new Promise(r => setTimeout(r, 500));
    return { text: (document.getElementById('set-modal') || document.getElementById('vc')).textContent, fetches: window.__f };
  });
  ok(/What a team is/.test(r.text), 'it says what a team is');
  ok(/Elite/.test(r.text) && /10/.test(r.text), 'how many people fit on each plan', /Elite/.test(r.text));
  ok(/per person/.test(r.text), 'and what the per-seat plan costs');
  ok(/own allowance/i.test(r.text),
     'and the difference that actually matters - divided versus its own allowance');
  ok(/never what anybody types into chat|keeps their own conversations/i.test(r.text),
     'while making clear a team does not share conversations');

  /* The pane re-draws once when the team arrives. Re-drawing unconditionally
     would fetch, re-render, fetch, for ever. */
  ok(r.fetches === 1, 'the team is fetched once, not in a loop', r.fetches);
}

section('Settings answers "what is spending", before asking for numbers');
{
  const r = await page.evaluate(async () => {
    S.settingsPane = 'spending'; S.tab = 'settings'; setTab('settings');
    /* The limits pane arrives from spending.js the first time. */
    for (let i = 0; i < 100 && typeof window._renderSpendingPaneNow !== 'function'; i++) await new Promise(r => setTimeout(r, 50));
    await new Promise(r => setTimeout(r, 300));
    return (document.getElementById('set-modal') || document.getElementById('vc')).textContent;
  });
  /* And it is ABOVE the terms gate. Somebody deciding whether to accept is
     exactly the person who needs the explanation, and it used to render only
     after they had already accepted. */
  /* Since Nov 27 the pane is one column - what it is, this month, the
     switch, the limits - and the terms open under the switch when it is
     pressed, carrying their own summary. What it is still comes first. */
  ok(/How this works/.test(r) && r.indexOf('chat or Crew') >= 0 && r.indexOf('chat or Crew') < Math.max(0, r.indexOf('Before AMV can spend')),
     'the pane says what it is before what it is set to', r.slice(0, 120));
  ok(r.indexOf('chat or Crew') < r.indexOf('Before AMV can spend anything'),
     'and says it before asking them to accept anything');
  ok(/off until you turn it on/i.test(r), 'that it is off by default');
  /* "API key" also appears in the settings nav, so match on something only this
     pane says - an assertion that passes off the navigation is not an
     assertion. */
  ok(/stock photo/i.test(r) && /paid data source/i.test(r),
     'what would actually get bought', /stock photo/i.test(r));
  /* Build 16 audit D16-04: only what the server enforces is promised - no
     transfers, no payments to people, the store's own pay button pressed by
     the person, never by AMV. */
  ok(/does not move money between your accounts/i.test(r) && /never presses it for you/i.test(r), 'and what it will not do');
  ok(/would not mind losing/i.test(r),
     'with the monthly ceiling explained as the most you can lose');
}

section('The entry points exist, because a screen nobody can reach is not shipped');
{
  await page.setViewportSize({ width: 1280, height: 900 });
  /* Which plans include a team: the rule the sidebar's Team tool used to be
     shown by, asked directly now that the tools are in the account menu
     (Dec 15). Teams can be bought from any plan, so the menu's Team entry is
     there for everybody - it is where a team is bought, too. */
  const teamNav = async (plan, cached) => page.evaluate(([p2, c]) => {
    saveStr('amv_plan', p2);
    window.AMVTeam._cache = c ? { id: 't' } : null;
    return !!(_planAllowsTeams() || (window.AMVTeam && AMVTeam._cache));
  }, [plan, cached]);

  ok((await teamNav('free', false)) === false, 'a free solo account does not have a team included');
  ok((await teamNav('elite', false)) === true, 'Elite, which includes teams, does');
  ok((await teamNav('ultra', false)) === true, 'and so does Ultra');
  ok((await teamNav('free', true)) === true,
     'and so does a free member of somebody else\u2019s team, whose seat is paid for');

  /* A custom plan is a price, not a tier, so the rank lookup returned undefined
     and refused every one of them - including the enterprise plans the copy on
     that same screen promises teams to. */
  const customNav = (price) => page.evaluate(p2 => {
    saveStr('amv_plan', 'custom');
    store('amv_custom_cfg', { price: p2 });
    window.AMVTeam._cache = null;
    return !!_planAllowsTeams();
  }, price);
  ok((await customNav(300)) === true, 'an enterprise custom plan gets the team it was sold');
  ok((await customNav(90)) === true, 'and so does one priced at the Elite tier');
  ok((await customNav(20)) === false, 'while one priced below it does not');

  const reaches = await page.evaluate(async () => {
    saveStr('amv_plan', 'elite');
    document.getElementById('nav-av').click(); await new Promise(r => setTimeout(r, 150));
    const b = document.getElementById('pm-team'); if (!b) return 'no entry';
    b.click(); await new Promise(r => setTimeout(r, 150));
    return S.tab;
  });
  ok(reaches === 'team', 'the account menu\u2019s Team opens the team screen', reaches);

  /* The Admin tab had exactly one entry point and it was anchored to a selector
     the sidebar had stopped matching, so the owner could not reach the operator
     view from the app at all. In the account menu since Dec 15. */
  const adminNav = await page.evaluate(async () => {
    window.isAdmin = () => true;
    document.getElementById('nav-av').click(); await new Promise(r => setTimeout(r, 150));
    const b = document.getElementById('pm-admin');
    if (!b) return { there: false };
    b.click(); await new Promise(r => setTimeout(r, 150));
    return { there: true, tab: S.tab };
  });
  ok(adminNav.there, 'the operator view has a way in', adminNav);
  ok(adminNav.tab === 'admin', 'and it goes where it says', adminNav.tab);

  const gone = await page.evaluate(async () => {
    window.isAdmin = () => false;
    document.getElementById('nav-av').click(); await new Promise(r => setTimeout(r, 150));
    const g = !document.getElementById('pm-admin'); document.body.click(); return g;
  });
  ok(gone, 'and it is absent from the DOM entirely for everybody else');
}

section('A per-seat plan is never shown as a fixed price');
{
  /* Adding `team` to PLANS put it in every generic "plans ranked above yours"
     list, where it rendered as a $20/month button. Clicking it would have opened
     a payment sheet showing one seat's price as if it were the bill. It is not a
     step on that ladder - it has no single price - so it is excluded from it and
     sold from the screen that asks how many people are on it. */
  /* Plan changes are offered on the plans page (Billing's "Change plan"
     goes there), as the buttons that open a plan's own page. */
  const billing = await page.evaluate(() => {
    saveStr('amv_plan', 'pro'); S.plan = 'pro';
    S.tab = 'plans'; setTab('plans');
    return [...document.querySelectorAll('#vc [data-dact="openUpgrade"]')].map(b => b.dataset.darg);
  });
  ok(!billing.includes('team'), 'Teams is not a one-click upgrade button', billing);
  ok(!billing.includes('custom'), 'for the same reason Custom is not', billing);
  ok(billing.includes('elite') || billing.includes('ultra'),
     'while the fixed-price plans still are', billing);

  const routed = await page.evaluate(() => { openCheckout('team'); return S.tab; });
  ok(routed === 'team',
     'and asking to buy it goes to the seat picker, not a fixed-price sheet', routed);
  const sheet = await page.evaluate(() => !!document.querySelector('#ovr .pay-sheet, #ovr .ob'));
  ok(!sheet, 'with no payment sheet quoting one seat as the total');
}

section('A paying customer can reach their own billing');
{
  /* The Manage billing button did not exist while its handler did, so there was
     no way to change a card or cancel from inside AMV. And the upgrade list was
     computed on every render and shown nowhere. Both are money surfaces where
     "you cannot do this here" turns into a support ticket or a chargeback. */
  const paid = await page.evaluate(() => {
    saveStr('amv_plan', 'pro');
    S.tab = 'billing'; setTab('billing');
    const vc = (document.getElementById('set-modal') || document.getElementById('vc'));
    const change = vc.querySelector('.bill-plans[data-stab="plans"]');
    const out = {
      manage: !!document.getElementById('portal-open-btn'),
      cancelText: /cancel/i.test(vc.textContent),
      change: !!change,
    };
    /* Where Change plan leads, and what it offers there. */
    S.tab = 'plans'; setTab('plans');
    out.swaps = [...document.querySelectorAll('#vc [data-dact="openUpgrade"]')].map(b => b.dataset.darg);
    return out;
  });
  ok(paid.change, 'Billing has its See plans control', paid);
  ok(paid.manage, 'the button that opens billing exists, not just its handler');
  ok(paid.cancelText, 'and says cancelling is possible, which people look for before they buy');
  ok(paid.swaps.includes('elite') && paid.swaps.includes('ultra'),
     'the plans above are offered', paid.swaps);
  ok(!paid.swaps.includes('team') && !paid.swaps.includes('custom'),
     'while the two without a single price are not', paid.swaps);
  ok(!paid.swaps.includes('free'),
     'and "switch to Free" is not sold as a plan change - that is cancelling', paid.swaps);

  /* The pricing page promises "cancel with one click". Nothing anywhere did it,
     and the one function that looked like it only flipped a flag in this
     browser - a cancel button that does not cancel is worse than none, because
     the customer finds out when the next charge lands. */
  const cancel = await page.evaluate(async () => {
    saveStr('amv_plan', 'pro');
    // a live backend means there is a real subscription behind this button
    Object.defineProperty(window.AMV_API, 'live', { get: () => true, configurable: true });
    S.tab = 'billing'; setTab('billing');
    const btn = document.getElementById('bill-cancel');
    if (!btn) return { there: false };
    let portal = 0, told = 0; const f0 = AMV_API._fetch;
    window.AMV_API.portal = async () => { portal++; return 'https://billing.test/x'; };
    AMV_API._fetch = async (p, o) => { if (p === '/v1/billing/cancel') { told++; return new Response(JSON.stringify({ ok: true, ended: false, renewal: { autoRenew: false, renewsAt: Date.UTC(2027, 0, 5, 12), cycle: 'month', manageable: true } }), { status: 200 }); } return f0.call(AMV_API, p, o); };
    btn.click(); await new Promise(r => setTimeout(r, 120));
    const asked = document.getElementById('ovr').textContent, before = told;
    [...document.querySelectorAll('#ovr button')].find(b => /cancel plan/i.test(b.textContent)).click(); await new Promise(r => setTimeout(r, 400));
    AMV_API._fetch = f0; S.renewal = null;
    return { there: true, portal, before, told, asked, plan: loadStr('amv_plan'), again: !!document.getElementById('bill-cancel'), say: (document.querySelector('.bill-leave-s') || {}).textContent || '' };
  });
  ok(cancel.there, 'there is a cancel control at all');
  ok(cancel.plan === 'pro',
     'clicking it does NOT quietly flip the local plan while the card keeps being charged', cancel.plan);
  /* It opened the payment company's page until Dec 22 - which is not there until
     somebody switches it on, and never was for PayPal. */
  ok(cancel.before === 0 && /Nothing more will be charged/.test(cancel.asked) && cancel.told === 1 && cancel.portal === 0,
     'it asks once, then whoever takes the payment is told - here, with no other window', cancel);
  ok(/^Cancelled\. You keep Pro until Jan 5, 2027, and nothing more will be charged\.$/.test(cancel.say) && !cancel.again,
     'and it says what the server read back, with nothing left to press', cancel);

  const free = await page.evaluate(() => {
    saveStr('amv_plan', 'free'); S.plan = 'free';
    S.tab = 'billing'; setTab('billing');
    const out = { manage: !!document.getElementById('portal-open-btn'),
                  upgrade: !!document.querySelector('.bill-plans[data-stab="plans"]') };
    S.tab = 'plans'; setTab('plans');
    out.swaps = [...document.querySelectorAll('#vc [data-dact="openUpgrade"]')].map(b => b.dataset.darg);
    S.tab = 'billing'; setTab('billing');
    return out;
  });
  ok(free.upgrade, 'Billing offers the way up, at its foot', free);
  ok(!free.manage, 'a free account is not offered billing it does not have');
  ok(!(await page.evaluate(() => !!document.getElementById('bill-cancel'))),
     'nor a cancel button for a subscription it does not have');
  ok(free.swaps.length > 0, 'but is still offered the plans it could buy', free.swaps);
}

section('Teams is on the pricing page, not only behind a tab');
{
  const plans = await page.evaluate(() => {
    S.tab = 'plans'; setTab('plans');
    const vc = (document.getElementById('set-modal') || document.getElementById('vc'));
    return { text: vc.textContent, banners: vc.querySelectorAll('.pl2-row').length };
  });
  ok(/per person/.test(plans.text), 'the price is stated per person', /per person/.test(plans.text));
  ok(/ten plans/i.test(plans.text) || /shared pool/i.test(plans.text),
     'with what the money actually buys', plans.text.slice(0, 0));
  /* Custom is listed only while checkout can sell it (Build 26 audit A114),
     so Teams stands with it when it can and on its own when it cannot. */
  ok(plans.banners >= 1 + (await page.evaluate(() => _CUSTOM_SOLD ? 1 : 0)), 'alongside Custom whenever Custom can be bought', plans.banners);

  const goes = await page.evaluate(() => {
    const b = [...document.querySelectorAll('.pl2-row[data-stab="team"]')][0];
    if (!b) return 'no button';
    b.click();
    return S.tab;
  });
  ok(goes === 'team', 'and it leads somewhere that can actually sell it', goes);
}

ok(errors.length === 0, 'no console errors along the way', errors.slice(0, 3));

await app.close();
if (report('team-seats') > 0) process.exitCode = 1;
done();
