/* A BILL IS SHOWN TO WHOEVER PAYS IT (Dec 22).

   Somebody sitting in a team's paid seat was told they were on Free: offered
   upgrades, and locked out of the engines the seat includes. Told the plan they
   have, they must not then be shown a price, a card and a Cancel button for
   something another person pays for. And Cancel itself opened the payment
   company's page, which is not there until it is switched on, and never was for
   PayPal. Held here, on the screen, for each kind of payer:
     · in a seat: the plan, who pays, and nothing to pay, manage or cancel;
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
    if (path === '/v1/entitlement') return J(ent); if (path === '/v1/billing/cancel') return J(cancelAnswer[0], cancelAnswer[1] || 200); return J({ ok: true, invoices: [], members: [], log: [], tasks: [], shared: [] }); };
  /* What /v1/entitlement answers (src/worker/47-renewal-sweep.js, getEntitlement). */
  window.bill = async (e, more = {}) => { ent = Object.assign({ ok: true, entitlement: Object.assign({ plan: 'free', via: '', own: 'free', sold: 'free', lastEventSrc: 'stripe' }, e), billing: null, renewal: null }, more); calls = []; closeOvr(); document.querySelectorAll('.toast').forEach(x => x.remove());
    S.tab = 'billing'; setTab('billing'); await syncEntitlement(); await wait(150); return look(); };
  window.look = () => { const vc = document.getElementById('vc'), t = (s) => { const n = vc.querySelector(s); return n && n.offsetParent ? n.textContent.replace(/\s+/g, ' ').trim() : ''; };
    return { name: t('.bill-sum-n'), price: t('.bill-sum-p'), sub: t('.bill-sum-sub'), own: t('.bill-own'), card: t('.bill-pm-none'), manage: t('#portal-open-btn'), cancel: t('#bill-cancel'), leave: t('.bill-leave-s'), say: t('#bill-cancel-say'), inv: t('.bill-tx'), ar: t('.bill-ar'), all: vc.textContent }; };
  window.press = async (yes = true) => { document.getElementById('bill-cancel').click(); await wait(120); const asked = (document.querySelector('#ovr') || {}).textContent || ''; const b = [...document.querySelectorAll('#ovr button')].find(x => (yes ? /^Cancel plan$/ : /^Keep my plan$/).test(x.textContent.trim())); if (b) b.click(); await wait(400); return { asked, toast: [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' ') }; };
});
const run = (fn, arg) => page.evaluate(fn, arg);

section('In a seat the team pays for');
{
  const r = await run(async () => { saveStr('amv_plan', 'free'); const l = await bill({ plan: 'team', via: 'team' }); const engines = _planAllowsModel(MODEL_ORDER.find(k => MODELS[k] && /apex/i.test(MODELS[k].label))); setTab('plans'); await wait(150); const plans = document.getElementById('vc').textContent; setTab('chat'); await wait(100); return { l, engines, plans, chat: document.body.innerText, manage: /Manage your subscription in Billing/.test(plans) }; });
  ok(r.l.name === 'Team' && r.l.price === '' && /The team’s owner pays for it, so there is nothing for you to pay\./.test(r.l.sub), 'the plan it comes with, and who pays', r.l);
  ok(!r.l.manage && !r.l.cancel && !r.l.inv && !r.l.ar && r.l.card === 'There is nothing for you to pay, so there is no card here.', 'no card, no invoice, nothing to manage and nothing to cancel', r.l);
  ok(r.engines === true && !r.manage && /You are on Team/.test(r.plans) && !/Free plan/.test(r.chat), 'their engines are open, and nothing calls it Free', { engines: r.engines, manage: r.manage });
  const back = await run(async () => { const l = await bill({}); return { l, via: _planVia() }; }); ok(back.l.name === 'Free' && back.via === '', 'out of the team: Free, and theirs', back);
  const fam = await run(() => bill({ plan: 'family', via: 'family' })); ok(/It comes with your family’s plan, so there is nothing for you to pay\./.test(fam.sub) && !fam.cancel, 'the same in a family', fam);
}

section('In a seat, and still paying for a plan of their own');
{
  const r = await run(async () => { const l = await bill({ plan: 'team', via: 'team', own: 'pro', sold: 'pro' }, { renewal: { autoRenew: true, renewsAt: JAN, cycle: 'month', manageable: true } }); cancelAnswer = [{ ok: true, ended: false, renewal: { autoRenew: false, renewsAt: JAN, cycle: 'month', manageable: true } }]; const p = await press(); return { l, p, after: look() }; });
  ok(r.l.name === 'Team' && /You also pay for Pro yourself\. The plan you have here already covers you, so you can cancel yours below\./.test(r.l.own), 'it says what they may not know they are paying', r.l.own);
  ok(r.l.manage && r.l.cancel && /you keep Pro until Jan 5, 2027/.test(r.l.leave), 'and that one is theirs to manage and cancel, by its own name', r.l);
  ok(/Cancel your Pro plan\?/.test(r.p.asked) && r.after.name === 'Team' && /^Cancelled\. You keep Pro until Jan 5, 2027/.test(r.after.leave), 'cancelling it leaves the seat alone', r.after);
}

section('Paying: one question, and what was read back');
{
  const r = await run(async () => { const o = { renewal: { autoRenew: true, renewsAt: JAN, cycle: 'month', manageable: true } }; const l = await bill({ plan: 'pro', own: 'pro', sold: 'pro' }, o); const no = await press(false), n0 = calls.filter(c => c === '/v1/billing/cancel').length; cancelAnswer = [{ ok: true, ended: false, renewal: { autoRenew: false, renewsAt: JAN, cycle: 'month', manageable: true } }]; const yes = await press(); return { l, no, n0, yes, after: look(), n1: calls.filter(c => /cancel|portal/.test(c)) }; });
  ok(r.l.price === '$20 / month' && /Active · renews Jan 5, 2027/.test(r.l.sub), 'what it costs and when it renews', r.l);
  ok(/Nothing more will be charged\. You keep Pro until Jan 5, 2027, and nothing you have made is deleted\./.test(r.no.asked) && r.n0 === 0, 'the question says what is kept, and Keep my plan changes nothing', r.no);
  ok(r.n1.join() === '/v1/billing/cancel' && /ends Jan 5, 2027/.test(r.after.sub) && !r.after.cancel && /Cancelled\. You keep Pro until Jan 5, 2027/.test(r.yes.toast) && /Turn auto-renew back on/.test(r.after.ar), 'done here; it ends on the day; and it can be taken back', r.after);
  const pp = await run(() => bill({ plan: 'pro', own: 'pro', sold: 'pro', lastEventSrc: 'paypal' }, { renewal: { autoRenew: true, renewsAt: JAN, cycle: 'month', manageable: false } })); ok(pp.cancel && !pp.manage && !pp.ar && !pp.inv && /^You pay through PayPal\./.test(pp.card), 'through PayPal: no switch and no page that would not work, and Cancel is there', pp);
  const team = await run(async () => { const l = await bill({ plan: 'team', own: 'team', sold: 'team' }, { renewal: { autoRenew: true, renewsAt: JAN, cycle: 'month', manageable: true } }); return { l, p: await press(false) }; }); ok(team.l.price === '$20 per person / month' && /Everybody in your team goes back to their own plan that day\./.test(team.p.asked), 'a team is priced per person, and its owner is told what happens to the others', team);
}

section('After a payment that failed');
{
  const r = await run(async () => { const l = await bill({ plan: 'pro', own: 'pro', sold: 'pro' }, { billing: { state: 'past_due', since: 1, message: 'x' } }); cancelAnswer = [{ ok: true, ended: true, renewal: null }]; const f = AMV_API._fetch; const p0 = press(); await wait(130); ent = { ok: true, entitlement: { plan: 'free', via: '', own: 'free', sold: 'free' }, billing: null, renewal: null }; const p = await p0; return { l, p, after: look() }; });
  ok(/Pro ends now, your card is not tried again/.test(r.l.leave) && /Pro ends now, your card is not tried again/.test(r.p.asked), 'it is said before: it ends now, and the card is left alone', r.l.leave);
  ok(r.after.name === 'Free' && !r.after.cancel && /Cancelled\. Pro has ended, and nothing more will be charged\./.test(r.p.toast), 'and after', r.p.toast);
  const l = await run(() => bill({ plan: 'free', own: 'free', sold: 'elite' }, { billing: { state: 'lapsed', since: 1, message: 'x' } })); ok(l.name === 'Free' && /The last payment for Elite did not go through\./.test(l.sub) && l.cancel && /Elite ends now/.test(l.leave), 'fallen to Free while the bank is still being asked: it can still be stopped', l);
}

section('When it could not be done, it does not say it was');
{
  for (const [name, answer, status, want] of [['refused', { ok: false, code: 'not_cancelled', error: 'PayPal did not cancel it, so it is still being paid. Try again in a moment.' }, 502, /still being paid/], ['nobody can say', { ok: false, code: 'unknown', error: 'AMV could not confirm whether this was done. Open this page again in a few minutes and look before you press it again.' }, 504, /could not confirm whether this was done/]]) {
    const r = await run(async ([a, s]) => { await bill({ plan: 'pro', own: 'pro', sold: 'pro' }, { renewal: { autoRenew: true, renewsAt: JAN, cycle: 'month', manageable: true } }); cancelAnswer = [a, s]; const p = await press(); return { p, after: look() }; }, [answer, status]);
    ok(want.test(r.after.say) && !/Cancelled/.test(r.p.toast + r.after.leave) && r.after.cancel && /renews Jan 5/.test(r.after.sub), name + ': it says so, and the screen still says it renews', r.after);
  }
  const free = await run(async () => { await bill({ plan: 'pro', own: 'pro', sold: 'pro' }); openCheckout('free'); await wait(400); return { plan: loadStr('amv_plan'), pane: S.settingsPane, tab: S.tab }; });
  ok(free.plan === 'pro' && free.pane === 'billing', 'and choosing Free anywhere leads here, and changes nothing by itself', free);
}

ok(errors.length === 0, 'zero uncaught page errors', errors.slice(0, 3));
report('a bill is shown to whoever pays it');
await app.close();
done();
