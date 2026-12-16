/* A CHECKOUT ATTEMPT OWNS THE PAGE ONLY WHILE IT IS CURRENT
   (Build 24 audit D41, D42, D43).

   D41 - with the checkout answer held back, somebody went to Chat; when the
         answer arrived it replaced Chat with the payment form.
   D42 - Back before the embedded form failed to load: a second Back ran,
         and the processor's own page was asked for anyway.
   D43 - open A, Back, open B, then let A finish last: A's form appeared
         under B's order.

   The server and Stripe.js are stood in for, and each answer is released by
   hand, so the order is the test's and not the machine's. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 800 } });
const { page, errors } = app;

/* Answers wait in __gate until released; Stripe's form can be made to fail. */
const setup = () => page.evaluate(() => {
  document.getElementById('cookie-consent-banner')?.remove();
  try { Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); } catch (e) {}
  AMV_API._withAge = async (fn) => fn();
  window.__gate = []; window.__mountGate = []; window.__log = []; window.__mounted = []; window.__destroyed = 0;
  AMV_API._fetch = (path, init) => new Promise(res => {
    const b = JSON.parse(init.body || '{}'); window.__log.push('ask:' + (b.embedded ? 'embedded' : 'hosted') + ':' + b.plan);
    const J = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } });
    window.__gate.push(() => res(J(b.embedded ? { embedded: true, clientSecret: 'cs_' + b.plan + '_secret', pk: 'pk_test_1' } : { url: 'https://checkout.stripe.com/c/pay/' + b.plan })));
  });
  window._payGo = (u) => window.__log.push('hosted:' + u);
  window.Stripe = () => ({ createEmbeddedCheckoutPage: ({ fetchClientSecret }) => new Promise((res, rej) => {
    window.__mountGate.push({ ok: async () => { const s = await fetchClientSecret(); res({ mount(el) { window.__mounted.push(s); const f = document.createElement('div'); f.className = 'fake-stripe'; f.textContent = 'FORM ' + s; el.appendChild(f); }, destroy() { window.__destroyed++; } }); }, fail: () => rej(new Error('blocked')) });
  }) });
});
const startPay = (plan) => page.evaluate(async (plan) => {
  openUpgrade(plan);
  for (let i = 0; i < 40 && !document.getElementById('upg-pay'); i++) await new Promise(x => setTimeout(x, 50));
  document.getElementById('upg-agree').checked = true; document.getElementById('upg-agree').dispatchEvent(new Event('change'));
  document.getElementById('upg-pay').click();
  await new Promise(x => setTimeout(x, 50));
}, plan);
const release = () => page.evaluate(async () => { const f = window.__gate.shift(); if (f) f(); await new Promise(x => setTimeout(x, 150)); });
const mount = (how) => page.evaluate(async (how) => { const m = window.__mountGate.shift(); if (m) await m[how](); await new Promise(x => setTimeout(x, 150)); }, how);

section('D41 - the answer arrives after somebody went to Chat');
{
  await setup();
  await startPay('pro');
  await page.evaluate(() => { setTab('chat'); const t = document.getElementById('mta'); t.value = 'my draft'; t.focus(); });
  await release();
  await mount('ok');
  const r = await page.evaluate(() => ({ tab: S.tab, composer: !!document.getElementById('mta'), draft: (document.getElementById('mta') || {}).value, focus: document.activeElement && document.activeElement.id, form: !!document.querySelector('.fake-stripe, .upg-paystep'), mounted: window.__mounted.length }));
  ok(r.tab === 'chat' && r.composer && r.draft === 'my draft' && r.focus === 'mta', 'Chat, the draft and the focus are left as they were', r);
  ok(!r.form && r.mounted === 0, 'and no payment form is drawn anywhere', r);
}

section('D42 - Back, then the form fails to load');
{
  await setup();
  await startPay('pro');
  await release();
  await page.waitForSelector('#upg-pay-back', { timeout: 5000 });
  await page.evaluate(() => { const b = document.getElementById('upg-pay-back'); b.click(); b.click(); });
  const backs = await page.evaluate(() => document.getElementById('upg-pay') ? 1 : 0);
  await mount('fail');
  const r = await page.evaluate(() => ({ log: window.__log.slice(), onPlan: !!document.getElementById('upg-pay'), form: !!document.querySelector('.upg-paystep') }));
  ok(backs === 1 && r.onPlan && !r.form, 'one Back, to the plan', r);
  ok(!r.log.some(x => /^ask:hosted|^hosted:/.test(x)), 'no processor page is asked for or opened afterwards', r.log);
}
{
  await setup();
  await startPay('pro');
  await release();
  await page.waitForSelector('#upg-pay-back', { timeout: 5000 });
  await mount('fail');
  await release();
  const r = await page.evaluate(() => window.__log.slice());
  ok(r.some(x => x === 'hosted:https://checkout.stripe.com/c/pay/pro'), 'while somebody still on the step whose form fails is taken to the processor’s page', r);
}

section('D43 - an abandoned attempt that finishes last');
{
  await setup();
  await startPay('pro');                  // attempt A
  await release();                        // A's session answers
  await page.waitForSelector('#upg-pay-back', { timeout: 5000 });
  await page.evaluate(() => document.getElementById('upg-pay-back').click());
  await startPay('elite');                // attempt B
  await release();                        // B's session answers
  await page.waitForSelector('#upg-pay-host', { timeout: 5000 });
  await page.evaluate(async () => { const a = window.__mountGate.shift(), b = window.__mountGate.shift(); window.__mountGate.push(a); await b.ok(); await new Promise(x => setTimeout(x, 150)); });   // B mounts first
  await mount('ok');                      // then A finishes, last
  const r = await page.evaluate(() => ({ forms: [...document.querySelectorAll('.fake-stripe')].map(f => f.textContent), line: (document.querySelector('.upg-pay-plan') || {}).textContent, mounted: window.__mounted.slice(), destroyed: window.__destroyed }));
  ok(r.forms.length === 1 && /cs_elite/.test(r.forms[0]) && /Elite/.test(r.line), 'only B’s form is on the page, under B’s order', r);
  ok(r.mounted.length === 1 && r.destroyed >= 1, 'A’s late form is thrown away, never mounted', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-checkout-attempt-owns-the-page-only-while-it-is-current') > 0) process.exitCode = 1;
done();
