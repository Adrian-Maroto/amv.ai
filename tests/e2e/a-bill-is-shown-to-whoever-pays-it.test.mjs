/* A BILL IS SHOWN TO WHOEVER PAYS IT (Dec 22).

   Somebody sitting in a team's paid seat was told they were on Free: offered
   upgrades, and locked out of the engines the seat includes. Told the plan they
   have, they must not then be shown a price, a card and a Cancel button for
   something another person pays for. And Cancel itself opened the payment
   company's page, which is not there until it is switched on, and never was for
   PayPal. Held here, on the screen, for each kind of payer:
     · in a seat: the plan, who pays, and nothing to pay, manage or cancel;
     · everything the plan includes is open: Team and Family had no row in the
       page's own table, so even the owner who pays was held to Free's engines;
     · and no other plan is offered that would be paid for and never used;
     · in a seat and paying for a plan of their own: told so, and may cancel that;
     · after a failed payment: it ends now, and says the card is not tried again;
     · already cancelled: the day, and nothing left to press;
     · when it could not be done, or nobody can say: no claim either way. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Ann', email: 'ann@x.com', ini: 'A' } });
const { page, errors } = app;
await page.evaluate(() => {
  document.getElementById('cookie-consent-banner')?.remove();
  Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => true });
  window.wait = (ms) => new Promise(r => setTimeout(r, ms)); window.ent = {}; window.cancelAnswer = null; window.calls = []; window.JAN = Date.UTC(2027, 0, 5, 12);
  AMV_API._fetch = async (path, o) => { calls.push(path); const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s });
    if (path === '/v1/entitlement') return J(ent); if (path === '/v1/billing/cancel') { if (cancelAnswer[2]) ent = cancelAnswer[2]; return J(cancelAnswer[0], cancelAnswer[1] || 200); } return J({ ok: true, invoices: [], members: [], log: [], tasks: [], shared: [] }); };
  /* What /v1/entitlement answers (src/worker/47-renewal-sweep.js, getEntitlement). */
  window.bill = async (e, more = {}) => { ent = Object.assign({ ok: true, entitlement: Object.assign({ plan: 'free', via: '', own: 'free', sold: 'free', lastEventSrc: 'stripe' }, e), billing: null, renewal: null }, more); calls = []; closeOvr(); document.querySelectorAll('.toast').forEach(x => x.remove());
    S.tab = 'billing'; setTab('billing'); await syncEntitlement(); await wait(150); return look(); };
  window.look = () => { const vc = document.getElementById('vc'), t = (s) => { const n = vc.querySelector(s); return n && n.offsetParent ? n.textContent.replace(/\s+/g, ' ').trim() : ''; };
    return { name: t('.bill-sum-n'), price: t('.bill-sum-p'), sub: t('.bill-sum-sub'), own: t('.bill-own'), card: t('.bill-pm-none'), manage: t('#portal-open-btn'), cancel: t('#bill-cancel'), leave: t('.bill-leave-s'), say: t('#bill-cancel-say'), inv: t('.bill-tx'), ar: t('.bill-ar'), dot: getComputedStyle(vc.querySelector('.bill-dot')).backgroundColor, all: vc.textContent }; };
  window.press = async (yes = true) => { document.getElementById('bill-cancel').click(); await wait(120); const asked = (document.querySelector('#ovr') || {}).textContent || ''; const b = [...document.querySelectorAll('#ovr button')].find(x => (yes ? /^Cancel plan$/ : /^Keep my plan$/).test(x.textContent.trim())); if (b) b.click(); await wait(400); return { asked, toast: [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' ') }; };
});
const run = (fn, arg) => page.evaluate(fn, arg);

section('In a seat the team pays for');
{
  const r = await run(async () => { saveStr('amv_plan', 'free'); const l = await bill({ plan: 'team', via: 'team' }); const engines = _planAllowsModel('smart'); setTab('plans'); await wait(150); const plans = document.getElementById('vc').textContent; setTab('chat'); await wait(100); return { l, engines, plans, chat: document.body.innerText, manage: /Manage your subscription in Billing/.test(plans) }; });
  ok(r.l.name === 'Team' && r.l.price === '' && /The team’s owner pays for it, so there is nothing for you to pay\./.test(r.l.sub), 'the plan it comes with, and who pays', r.l);
  ok(!r.l.manage && !r.l.cancel && !r.l.inv && !r.l.ar && r.l.card === 'There is nothing for you to pay, so there is no card here.', 'no card, no invoice, nothing to manage and nothing to cancel', r.l);
  ok(r.engines === true && !r.manage && /You are on Team/.test(r.plans) && !/Free plan/.test(r.chat), 'their engines are open, and nothing calls it Free', { engines: r.engines, manage: r.manage });
  const back = await run(async () => { const l = await bill({}); return { l, via: _planVia() }; }); ok(back.l.name === 'Free' && back.via === '', 'out of the team: Free, and theirs', back);
  const fam = await run(() => bill({ plan: 'family', via: 'family' })); ok(/It comes with your family’s plan, so there is nothing for you to pay\./.test(fam.sub) && !fam.cancel, 'the same in a family', fam);
}

section('In a seat, and still paying for a plan of their own');
{
  const r = await run(async () => { const l = await bill({ plan: 'team', via: 'team', own: 'pro', sold: 'pro' }, { renewal: { autoRenew: true, renewsAt: JAN, cycle: 'month', manageable: true } }); cancelAnswer = [{ ok: true, ended: false, renewal: { autoRenew: false, renewsAt: JAN, cycle: 'month', manageable: true } }]; const p = await press(); return { l, p, after: look() }; });
  ok(r.l.name === 'Team' && /^You also pay for Pro yourself, but it is not used while you have this plan\. You can cancel it below\.$/.test(r.l.own), 'it says what they may not know they are paying', r.l.own);
  ok(r.l.manage && r.l.cancel && /you keep Pro until Jan 5, 2027/.test(r.l.leave) && /You will be charged for Pro again on Jan 5, 2027\./.test(r.l.ar), 'and that one is theirs to manage and cancel, by its own name', r.l);
  ok(/Cancel your Pro plan\?/.test(r.p.asked) && r.after.name === 'Team' && /^Cancelled\. You keep Pro until Jan 5, 2027/.test(r.after.leave), 'cancelling it leaves the seat alone', r.after);
}

section('What the plan includes is open to everybody on it');
{
  for (const [plan, via, who] of [['team', 'team', 'in a seat'], ['team', '', 'the owner who pays'], ['family', 'family', 'in a family']]) {
    const r = await run(async ([plan, via]) => {
      S.model = 'smart'; MODELS.pPro = { label: 'P', partner: true, rec: 'pro', cost: 1 }; MODELS.pEl = { label: 'E', partner: true, rec: 'elite', cost: 1 }; MODELS.pUl = { label: 'U', partner: true, rec: 'ultra', cost: 1 };
      await bill({ plan, via, own: via ? 'free' : plan, sold: via ? 'free' : plan });
      const o = { picked: S.model, engines: ['fast', 'core', 'swift', 'coding', 'smart'].filter(k => !_planAllowsModel(k)), partner: ['pPro', 'pEl', 'pUl'].map(k => _planAllowsModel(k)).join(), minute: AEGIS.cfg.rpmMax, day: AEGIS.cfg.dailyTokenCap,
        code: _routeModel([{ r: 'u', c: 'Write a python function that parses a csv file and fix the bug in it' }]), effort: _devEffortAllowed('high'), max: _devEffortAllowed('max'), crew: _planAllowsCrew(), jobs: _crewJobAllowance() };
      ['pPro', 'pEl', 'pUl'].forEach(k => delete MODELS[k]);
      setTab('chat'); await wait(80); const b = document.querySelector('.mdl-btn, #mdl-btn, [data-dact="openModelPicker"]'); o.badge = (document.querySelector('.prof-plan') || {}).textContent || ''; return o;
    }, [plan, via]);
    ok(r.engines.length === 0 && r.picked === 'smart' && r.code === 'coding', who + ': every engine, the one they had picked, and Auto may use them', r);
    ok(r.minute === 20 && r.day >= 650000 && r.crew === true && r.jobs !== 0, who + ': the plan’s own pace, and its jobs', r);
    ok(r.partner === (plan === 'team' ? 'true,true,false' : 'true,false,false') && r.effort === (plan === 'team') && r.max === false, who + ': and what the server gives that plan, no more', r);
  }
  const q = await run(async () => { await bill({ plan: 'family', via: 'family' }); const f = _habitCandidate; S.convs = S.convs || []; const key = (p) => { saveStr('amv_plan', p); return p === 'free' ? 'pro' : _planRank(p) === 1 ? 'elite' : 'ultra'; }; const o = ['free', 'pro', 'family', 'elite'].map(key).join(); store('amv_habit', { crew: Array.from({ length: 30 }, () => Date.now()), studio: Array.from({ length: 30 }, () => Date.now()) }); saveStr('amv_plan', 'family'); o2 = f(); saveStr('amv_plan', 'free'); const o3 = f(); store('amv_habit', {}); return { o, fam: o2, free: !!o3 }; }).catch(e => ({ err: String(e) }));
  ok(q.o === 'pro,elite,elite,ultra' && q.fam === null && q.free === true, 'and nobody on a family’s plan is asked to buy what it already has', q);
}

section('Plans: nothing is offered that would be paid for and never used');
{
  const look2 = () => run(() => ({ sub: document.querySelector('.pl2-sub').textContent, b: Object.fromEntries([...document.querySelectorAll('.pl2-card')].map(c => { const b = c.querySelector('.pl2-cta'); return [c.dataset.plan, b.textContent + (b.disabled ? ' (off)' : '')]; })) }));
  const at = async (e, more) => { await run(async ([e, more]) => { await bill(e, more || {}); setTab('plans'); await wait(150); }, [e, more]); return look2(); };
  const t = await at({ plan: 'team', via: 'team' }); ok(t.b.free === 'Your team covers you (off)' && t.b.pro === t.b.free && t.b.elite === t.b.free && t.b.ultra === 'Get Ultra' && /You are on Team\. It comes with your seat in the team, so there is nothing for you to pay\./.test(t.sub), 'in a seat: only a bigger one', t);
  const f = await at({ plan: 'family', via: 'family' }); ok(f.b.pro === 'Your family covers you (off)' && f.b.elite === 'Get Elite' && f.b.ultra === 'Get Ultra' && /family’s plan/.test(f.sub), 'in a family: from Elite up', f);
  const o = await at({ plan: 'team', own: 'team', sold: 'team' }); ok(o.b.pro === 'Switch to Pro' && o.b.elite === 'Switch to Elite' && o.b.ultra === 'Get Ultra' && o.b.free === 'Switch to Free' && !/seat in the team/.test(o.sub), 'the owner can change to any of them', o);
  const p = async (key, e, left) => run(async ([key, e, left]) => { await bill(e); const f = AMV_API._fetch; AMV_API._fetch = async (x, y) => x === '/v1/billing/left' ? new Response(JSON.stringify(left || { ok: true, credit: null, why: 'team_member', people: 1 })) : f(x, y); openUpgrade(key, undefined, 'month'); await wait(250); AMV_API._fetch = f; const t = (s) => { const n = document.querySelector(s); return n ? n.textContent.replace(/\s+/g, ' ').trim() : ''; }; return { covered: t('#upg-covered'), pay: t('#upg-pay'), left: t('#upg2-left'), say: t('#upg2-left-say'), cur: t('#upg-current') }; }, [key, e, left]);
  const pro = await p('pro', { plan: 'team', via: 'team' }); ok(/^Your seat in the team would be used instead of this plan, so you would be paying for something you could not use\. To buy it for yourself, leave the team first\.$/.test(pro.covered) && !pro.pay && !pro.left && !pro.say, 'reached another way, its page says why, and has no button to pay', pro);
  const mine = await p('pro', { plan: 'team', via: 'team', own: 'pro', sold: 'pro' }); ok(/^You also pay for Pro yourself, but it is not used while you have this plan\. You can cancel it in Billing\.$/.test(mine.covered) && !mine.pay, 'its page for somebody who has it already', mine);
  const tbl = await run(async () => { await bill({ plan: 'team', via: 'team' }); openPlanCompare('pro'); await wait(150); const o = [...document.querySelectorAll('.pc-go')].map(b => b.textContent + (b.disabled ? ' (off)' : '')); closeOvr(); await bill({ plan: 'team', own: 'team', sold: 'team' }); openPlanCompare('pro'); await wait(150); const w = [...document.querySelectorAll('.pc-go')].map(b => b.textContent); closeOvr(); return { o, w }; });
  ok(tbl.o.join('|') === 'Your team covers you (off)|Your team covers you (off)|Your team covers you (off)|Get Ultra' && tbl.w.join('|') === 'Switch to Free|Switch to Pro|Switch to Elite|Get Ultra', 'and the same in the comparison', tbl);
  const ul = await p('ultra', { plan: 'team', via: 'team' }); ok(!ul.covered && ul.pay && !ul.left && !ul.say, 'a bigger one can be bought, and nobody is told the team’s plan ends', ul);
  const two = await p('ultra', { plan: 'team', via: 'team', own: 'pro', sold: 'pro' }, { ok: true, credit: { amount: 900, currency: 'usd', exp: 2 }, people: 1 }); ok(two.left === 'Left on Proabout $9.00' && /^Your Pro plan ends when Ultra starts\./.test(two.say), 'with one of their own, it is that one that ends', two);
  const boss = { plan: 'team', own: 'team', sold: 'team' }, left = (people) => ({ ok: true, credit: null, why: 'none', people });
  const b1 = await p('pro', boss, left(4)), b2 = await p('elite', boss, left(14)), b3 = await p('elite', boss, left(6)), b4 = await p('pro', { plan: 'elite', own: 'elite', sold: 'elite' }, left(5));
  ok(/^Your Team plan ends when Pro starts\. Everybody in your team goes back to their own plan that day\.$/.test(b1.say) && /^Your Elite plan ends when Pro starts\. Everybody in your team/.test(b4.say), 'an owner going to a plan for one is told what it does to the others', [b1.say, b4.say]);
  ok(/Elite has room for 10 people\. Whoever joined last goes back to their own plan\.$/.test(b2.say) && /^Your Team plan ends when Elite starts\.$/.test(b3.say), 'and going to one with room for ten, only when there are more', [b2.say, b3.say]);
}

section('Paying: one question, and what was read back');
{
  const r = await run(async () => { const o = { renewal: { autoRenew: true, renewsAt: JAN, cycle: 'month', manageable: true } }; const l = await bill({ plan: 'pro', own: 'pro', sold: 'pro' }, o); const no = await press(false), n0 = calls.filter(c => c === '/v1/billing/cancel').length; cancelAnswer = [{ ok: true, ended: false, renewal: { autoRenew: false, renewsAt: JAN, cycle: 'month', manageable: true } }]; const yes = await press(); return { l, no, n0, yes, after: look(), n1: calls.filter(c => /cancel|portal/.test(c)) }; });
  ok(r.l.price === '$20 / month' && /Active · renews Jan 5, 2027/.test(r.l.sub), 'what it costs and when it renews', r.l);
  ok(/Nothing more will be charged\. You keep Pro until Jan 5, 2027, and nothing you have made is deleted\./.test(r.no.asked) && r.n0 === 0, 'the question says what is kept, and Keep my plan changes nothing', r.no);
  ok(r.n1.join() === '/v1/billing/cancel' && /ends Jan 5, 2027/.test(r.after.sub) && !r.after.cancel && /Cancelled\. You keep Pro until Jan 5, 2027/.test(r.yes.toast) && /Turn auto-renew back on/.test(r.after.ar), 'done here; it ends on the day; and it can be taken back', r.after);
  const pp = await run(() => bill({ plan: 'pro', own: 'pro', sold: 'pro', lastEventSrc: 'paypal' }, { renewal: { autoRenew: true, renewsAt: JAN, cycle: 'month', manageable: false } })); ok(pp.cancel && !pp.manage && !pp.ar && !pp.inv && /^You pay through PayPal\./.test(pp.card), 'through PayPal: no switch and no page that would not work, and Cancel is there', pp);
  const team = await run(async () => { const l = await bill({ plan: 'team', own: 'team', sold: 'team', custom: { seats: 7 } }, { renewal: { autoRenew: true, renewsAt: JAN, cycle: 'month', manageable: true } }); return { l, p: await press(false) }; }); ok(team.l.price === '$140 / month' && /7 seats at \$20 each/.test(team.l.sub) && /Everybody in your team goes back to their own plan that day\./.test(team.p.asked), 'a team is what all of its seats cost, and its owner is told what happens to the others', team);
  const yr = await run(async () => { const o = { renewal: { autoRenew: true, renewsAt: JAN, cycle: 'year', manageable: true } }; const a = await bill({ plan: 'pro', own: 'pro', sold: 'pro' }, o); _PLAN_PRICES = { pro: { year: { amount: 20000, currency: 'usd', exp: 2 } } }; const b = await bill({ plan: 'pro', own: 'pro', sold: 'pro' }, o); _PLAN_PRICES = {}; return [a.price, b.price]; });
  ok(yr[0] === 'Billed yearly' && yr[1] === '$200 / year', 'paid by the year: the year’s price, or that it is yearly - never the month’s', yr);
}

section('After a payment that failed');
{
  const r = await run(async () => { const good = (await bill({ plan: 'pro', own: 'pro', sold: 'pro' })).dot, l = await bill({ plan: 'pro', own: 'pro', sold: 'pro' }, { billing: { state: 'past_due', since: 1, message: 'x' } }); cancelAnswer = [{ ok: true, ended: true, renewal: null }, 200, { ok: true, entitlement: { plan: 'free', via: '', own: 'free', sold: 'free' }, billing: null, renewal: null }]; const p = await press(); return { l, p, good, after: look() }; });
  ok(/^The last payment for Pro did not go through\.$/.test(r.l.sub) && r.l.dot !== r.good && r.l.dot !== '', 'the plan says so where it said Active, and not with a green light', [r.l.sub, r.l.dot, r.good]);
  ok(/Pro ends now, your card is not tried again/.test(r.l.leave) && /Pro ends now, your card is not tried again/.test(r.p.asked), 'it is said before: it ends now, and the card is left alone', r.l.leave);
  ok(r.after.name === 'Free' && !r.after.cancel && /Cancelled\. Pro has ended, and nothing more will be charged\./.test(r.p.toast), 'and after', r.p.toast);
  const l = await run(() => bill({ plan: 'free', own: 'free', sold: 'elite' }, { billing: { state: 'lapsed', since: 1, message: 'x' } })); ok(l.name === 'Free' && /The last payment for Elite did not go through\./.test(l.sub) && l.cancel && /Elite ends now/.test(l.leave), 'fallen to Free while the bank is still being asked: it can still be stopped', l);
}

section('When it could not be done, it does not say it was');
{
  for (const [name, answer, status, want] of [['refused', { ok: false, code: 'not_cancelled', error: 'Our payment processor did not make the change, so nothing was changed. Try again in a moment.' }, 502, /nothing was changed/], ['nobody can say', { ok: false, code: 'unknown', error: 'AMV could not confirm whether this was done. Open this page again in a few minutes and look before you press it again.' }, 504, /could not confirm whether this was done/]]) {
    const r = await run(async ([a, s]) => { await bill({ plan: 'pro', own: 'pro', sold: 'pro' }, { renewal: { autoRenew: true, renewsAt: JAN, cycle: 'month', manageable: true } }); cancelAnswer = [a, s]; const p = await press(); return { p, after: look() }; }, [answer, status]);
    ok(want.test(r.after.say) && !/Cancelled/.test(r.p.toast + r.after.leave) && r.after.cancel && /renews Jan 5/.test(r.after.sub), name + ': it says so, and the screen still says it renews', r.after);
  }
  const free = await run(async () => { await bill({ plan: 'pro', own: 'pro', sold: 'pro' }); openCheckout('free'); await wait(400); return { plan: loadStr('amv_plan'), pane: S.settingsPane, tab: S.tab }; });
  ok(free.plan === 'pro' && free.pane === 'billing', 'and choosing Free anywhere leads here, and changes nothing by itself', free);
}

section('Opened again, before the server has answered');
{
  /* The page set the plan again as it started and forgot whose it was, so until the
     server answered - or for as long as it was offline - somebody in a seat was
     shown a price and a Cancel button for the owner's plan. */
  await run(async () => { await bill({ plan: 'team', via: 'team' }); const u = JSON.stringify({ name: 'Ann', email: 'ann@x.com', ini: 'A' }); localStorage.setItem('amv_user', u); localStorage.setItem(acctKey('ann@x.com'), u); });
  await page.reload(); await page.waitForFunction(() => typeof S === 'object' && S.user && S.user.email === 'ann@x.com' && typeof _planVia === 'function', null, { timeout: 15000 }); await page.waitForTimeout(600);
  const r = await run(async () => { setTab('billing'); await new Promise(r => setTimeout(r, 900)); const t = (s) => { const n = document.querySelector('#vc ' + s); return n && n.offsetParent ? n.textContent.replace(/\s+/g, ' ').trim() : ''; }; return { plan: loadStr('amv_plan'), via: _planVia(), name: t('.bill-sum-n'), price: t('.bill-sum-p'), sub: t('.bill-sum-sub'), cancel: t('#bill-cancel') }; });
  ok(r.plan === 'team' && r.via === 'team' && r.name === 'Team' && !r.price && !r.cancel && /The team’s owner pays for it/.test(r.sub), 'still the team’s plan, and still nothing to pay or cancel', r);
}

ok(errors.length === 0, 'zero uncaught page errors', errors.slice(0, 3));
report('a bill is shown to whoever pays it');
await app.close();
done();
