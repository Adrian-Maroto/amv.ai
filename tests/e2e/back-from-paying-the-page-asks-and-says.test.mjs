/* BACK FROM PAYING, THE PAGE ASKS AND SAYS (Dec 22).

   Three things a person met around money and nobody had looked at:
     - coming back from PayPal, the page said Free and nothing else. The address
       it came back to was read by nothing;
     - a birth year this browser knew and the server did not was taken for known
       by both, so every payment was refused for a question nobody was shown;
     - the refund section told a family member about a team, and said nothing of
       the credit that goes back or of the people who lose the plan with it. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', apiBase: 'https://backend.example.workers.dev', viewport: { width: 390, height: 844 }, user: { name: 'A', email: 'a@x.com', ini: 'A' } });
const { page, errors } = app;

/* The answers /v1/entitlement gives, one after another; the last one stays. */
const back = (address, answers, had = 'free') => page.evaluate(async ([address, answers, had]) => {
  try { Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); } catch (e) {}
  saveStr('amv_plan', had); let n = 0; const said = [], wasToast = window.toast, was = AMV_API.entitlement, wasT = window.setTimeout;
  AMV_API.entitlement = async () => { const a = answers[Math.min(n++, answers.length - 1)]; if (a === 'down') throw new Error('down'); return { ok: true, entitlement: a, billing: null }; };
  window.toast = (t, k) => { said.push([k, t]); };
  window.setTimeout = (f, ms, ...r) => wasT(f, ms > 1000 ? 5 : ms, ...r);      // minutes, in a moment
  history.replaceState(null, '', address); _checkPayReturn();
  for (let i = 0; i < 200 && said.length < 2; i++) await new Promise(r => wasT(r, 10));
  await new Promise(r => wasT(r, 60)); window.setTimeout = wasT; window.toast = wasToast; AMV_API.entitlement = was;
  return { said, plan: loadStr('amv_plan'), asked: n, address: location.search };
}, [address, answers, had]);

section('Back from PayPal, having agreed to pay');
{
  let r = await back('/?paypal_sub=success&subscription_id=I-9&ba_token=x', [{ plan: 'free' }, 'down', { plan: 'pro', via: '', subId: 'I-9' }]);
  ok(/PayPal takes the first payment/.test(r.said[0][1]) && r.address === '', 'it thanks them, says what is being waited for, and the address is cleaned', r);
  ok(r.said[1][0] === 'success' && /Your Pro plan has started\./.test(r.said[1][1]) && r.plan === 'pro' && r.asked === 3, 'and when the server has the plan, says so and shows it', r);
  r = await back('/?paypal_sub=success&subscription_id=I-9', [{ plan: 'pro', via: '', subId: 'sub_card' }], 'pro');
  ok(r.said[1][0] === 'warn' && /has not taken the payment yet/.test(r.said[1][1]) && r.asked === 24, 'a plan paid for by something else is not this one starting: nothing is claimed', r);
  r = await back('/?paypal_sub=success', [{ plan: 'elite', via: '', subId: 'I-1' }], 'pro');
  ok(r.said[1][0] === 'success' && r.plan === 'elite', 'where PayPal does not name it, a plan that was not there before is', r);
  r = await back('/?paypal_sub=cancel&token=x', [{ plan: 'free' }]);
  ok(r.said.length === 1 && /Nothing was paid/.test(r.said[0][1]) && r.asked === 0, 'turned back at PayPal: nothing was paid, and nothing is waited for', r);
}

section('A year this browser knows and the server does not');
{
  const r = await page.evaluate(async () => {
    const rec = AMVCompliance._rec(); rec.birthYear = 1990; AMVCompliance._save(rec); AMV_API.token = 't'; const f = window.fetch, sent = []; let knows = false, asked = 0;
    window.fetch = async (u, o) => { if (/\/v1\/consent/.test(String(u))) { sent.push(JSON.parse(o.body).birthYear); knows = true; } return new Response('{"ok":true}', { status: 200 }); };
    const d = await AMV_API._withAge(async () => { asked++; return knows ? { ok: true, url: 'https://checkout.stripe.com/x' } : { code: 'age_required' }; });
    const shown = !!document.getElementById('modal-input'); window.fetch = f; return { sent, asked, ok: d.ok, shown };
  });
  ok(r.sent.join() === '1990' && r.asked === 2 && r.ok === true && !r.shown, 'is sent, and the payment goes on, without asking again', r);
}

section('The refund section, for whoever is looking');
{
  const DAY = 86400000, draw = (st, plan = 'pro', lang = 'en') => page.evaluate(async ([st, plan, lang]) => {
    saveStr('amv_plan', plan); if (lang !== 'en') { saveStr('amv_lang', lang); _translateUI(); for (let i = 0; i < 100 && T('Refund') === 'Refund'; i++) await new Promise(r => setTimeout(r, 50)); }
    try { Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => true }); } catch (e) {}
    AMV_API.refundState = async () => st; AMV_API.refund = async () => ({ ok: true, refund: { amount: st.charge.amount, currency: 'USD', status: 'succeeded' }, credit: st.credit, planEnded: true });
    S.renewal = { autoRenew: true, renewsAt: Date.now() + 28 * 86400000, cycle: 'month', manageable: true }; setTab('billing'); renderBillingView(); _translateUI();
    for (let i = 0; i < 50 && (document.getElementById('bill-refund') || {}).hidden !== false; i++) await new Promise(r => setTimeout(r, 60)); await new Promise(r => setTimeout(r, 250));
    const b = document.getElementById('bill-refund'); return { text: b.textContent.replace(/\s+/g, ' ').trim(), go: !!document.getElementById('bill-rf-go'), ask: !!document.getElementById('bill-rf-ask'), wide: b.scrollWidth <= b.clientWidth + 1 };
  }, [st, plan, lang]);
  const state = (more) => Object.assign({ ok: true, auto: true, why: [], charge: { amount: 70, currency: 'USD', paidAt: Date.now() - 2 * DAY }, credit: null, people: 1, daysLeft: 12, usedPercent: 4, refunded: false, request: null, answered: null }, more);
  let r = await draw({ ok: false, code: 'family_member', error: 'x' }, 'family'); ok(/paid for by your family/.test(r.text) && !/team/.test(r.text) && !r.go && !r.ask, 'somebody in a family is told who can ask', r);
  r = await draw(state({ credit: { amount: 30, currency: 'USD' } })); ok(/full refund of \$70\.00/.test(r.text) && /\$30\.00 of credit you used on it goes back on your balance/.test(r.text) && r.go && r.wide, 'the card’s part and the credit’s part are both said', r);
  r = await draw(state({ people: 4, charge: { amount: 78, currency: 'USD', paidAt: Date.now() } }), 'team');
  const q = await page.evaluate(async () => { document.getElementById('bill-rf-go').click(); for (let i = 0; i < 40 && !document.getElementById('cfm-no'); i++) await new Promise(r => setTimeout(r, 50)); const t = document.getElementById('ovr').textContent.replace(/\s+/g, ' '); document.getElementById('cfm-no').click(); return t; });
  ok(/\$78\.00/.test(q) && /Everybody in your team goes back to their own plan that day/.test(q), 'before pressing yes, the owner of a team reads who else loses it', q.slice(0, 300));
  r = await draw(state({ auto: false, why: ['paypal'], charge: { amount: 20, currency: 'USD', paidAt: Date.now() } })); ok(/You pay through PayPal, so a person sends the money back/.test(r.text) && r.ask && !r.go, 'whoever pays through PayPal can ask, and is told why it is not one press', r);
  r = await draw(state({ credit: { amount: 30, currency: 'USD' } }), 'pro', 'es'); ok(/vuelven a tu saldo/.test(r.text) && !/credit you used/.test(r.text), 'in the reader’s language', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('back-from-paying-the-page-asks-and-says') > 0) process.exitCode = 1;
done();
