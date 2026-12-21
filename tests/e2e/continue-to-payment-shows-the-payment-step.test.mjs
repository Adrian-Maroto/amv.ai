/* CONTINUE TO PAYMENT SHOWS THE PAYMENT STEP (owner, Dec 11: the upgrade
   page scrolls as ONE page; the other ways to pay are gone from it; Continue
   to payment shows the payment step with the methods). With the server and
   Stripe.js stood in for:
     · the plan page is one scrolling page, and Continue to payment is
       reachable on a short laptop screen and a phone;
     · there is no "Other ways to pay";
     · Continue asks for an embedded session and shows the payment step in
       AMV's page: what is being bought, what is accepted, Stripe's form;
     · Back to your plan closes Stripe's form; and
     · with no publishable key, or if Stripe's script cannot load, it is the
       processor's own page - never a dead end. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 700 } });
const { page, errors } = app;
const setup = (mode) => page.evaluate((mode) => {
  document.getElementById('cookie-consent-banner')?.remove();
  try { Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); } catch (e) {}
  AMV_API._withAge = async (fn) => fn();
  window.__asked = []; window.__mounted = 0; window.__destroyed = 0; window.__hosted = []; window.__secret = null;
  AMV_API._fetch = async (path, init) => {
    const b = JSON.parse(init.body || '{}'); window.__asked.push({ path, b });
    const J = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (path === '/v1/credit') return J({ ok: true, balance: 0, eligible: true, available: true, packs: [10, 25, 50], max: 500, mode: 'ask', modeChosen: true });
    if (path === '/v1/credit/checkout' || path === '/v1/market/buy') return J(b.id === 'owned1' ? { error: 'you already own this', owned: true } : { ok: true, embedded: true, clientSecret: 'cs_x_secret', pk: 'pk_test_1', id: 'cs_x' });
    if (path === '/v1/stripe/checkout') return J(mode === 'nopk' || b.embedded !== true ? { url: 'https://checkout.stripe.com/c/pay/x', id: 'cs_1' } : { embedded: true, clientSecret: 'cs_1_secret', pk: 'pk_test_1', id: 'cs_1' });
    return J({});
  };
  window._payGo = (u) => window.__hosted.push(u);
  window.openCheckout = (plan) => window.__hosted.push('openCheckout:' + plan);
  if (mode === 'noscript') { delete window.Stripe; }
  else window.Stripe = (pk) => ({ createEmbeddedCheckoutPage: async ({ fetchClientSecret }) => { window.__secret = await fetchClientSecret(); window.__pk = pk;
    return { mount(el) { window.__mounted++; const f = document.createElement('div'); f.className = 'fake-stripe'; f.textContent = 'Card number · Apple Pay · Google Pay'; f.style.height = '600px'; el.appendChild(f); }, destroy() { window.__destroyed++; } }; } });
  openUpgrade('pro');
}, mode);

section('One page, with no other ways to pay');
{
  await setup('embedded');
  await page.waitForSelector('#upg-pay', { timeout: 8000 });
  const r = await page.evaluate(() => ({ other: !!document.getElementById('upg-other') || /Other ways to pay/.test(document.getElementById('vc').textContent),
    scrollers: [...document.querySelectorAll('#vc *')].filter(e => /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 2).length }));
  ok(!r.other, 'there is no "Other ways to pay" on the page', r);
  ok(r.scrollers <= 1, 'the plan and the summary scroll together, as one page', r.scrollers);
  await page.locator('#upg-pay').scrollIntoViewIfNeeded();
  const vis = await page.evaluate(() => { const b = document.getElementById('upg-pay').getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; });
  ok(vis, 'Continue to payment can be reached on a 700-pixel screen');
}

section('Continue to payment shows the payment step');
{
  await page.check('#upg-agree');
  await page.click('#upg-pay');
  await page.waitForSelector('.fake-stripe', { timeout: 5000 });
  const r = await page.evaluate(() => ({ asked: window.__asked.find(a => a.path === '/v1/stripe/checkout'), h: document.querySelector('.upg-pay-h').textContent, plan: document.querySelector('.upg-pay-plan').textContent,
    acc: document.querySelector('.upg-pay-acc').textContent, secret: window.__secret, pk: window.__pk, mounted: window.__mounted, hosted: window.__hosted.slice(),
    inHost: !!document.querySelector('#upg-pay-host .fake-stripe'), wait: !!document.getElementById('upg-pay-wait'), focus: document.activeElement && document.activeElement.className }));
  ok(r.asked && r.asked.b.embedded === true && r.asked.b.plan === 'pro', 'an embedded session is asked for, for this plan', r.asked);
  ok(r.h === 'Payment' && /Pro monthly - \$20 a month/.test(r.plan), 'the step says what is being bought', r.plan);
  ok(/We accept cards/.test(r.acc) && /Apple Pay and Google Pay/.test(r.acc), 'and what is accepted', r.acc);
  ok(r.mounted === 1 && r.inHost && r.secret === 'cs_1_secret' && r.pk === 'pk_test_1' && !r.wait, 'Stripe’s form is in AMV’s page, from the server’s session', r);
  ok(r.hosted.length === 0, 'nobody was sent away to another page', r.hosted);
}

section('Back to your plan closes Stripe’s form');
{
  await page.click('#upg-pay-back');
  await page.waitForSelector('#upg-pay', { timeout: 3000 });
  ok(await page.evaluate(() => window.__destroyed === 1 && !document.querySelector('.fake-stripe')), 'the form is closed and the plan page is back');
}

section('Never a dead end');
{
  await setup('nopk');
  await page.waitForSelector('#upg-pay'); await page.check('#upg-agree'); await page.click('#upg-pay'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => window.__hosted[0] === 'https://checkout.stripe.com/c/pay/x'), 'with no publishable key, the processor’s own page');
  await setup('noscript');
  await page.route('https://js.stripe.com/**', r => r.abort());
  await page.waitForSelector('#upg-pay'); await page.check('#upg-agree'); await page.click('#upg-pay'); await page.waitForTimeout(800);
  ok(await page.evaluate(() => window.__hosted.includes('https://checkout.stripe.com/c/pay/x') && window.__asked.filter(a => a.path === '/v1/stripe/checkout').map(a => !!a.b.embedded).join() === 'true,false'), 'and when Stripe’s script cannot load, the same purchase is asked for on the processor’s page', await page.evaluate(() => ({ h: window.__hosted, a: window.__asked })));
}

section('Extra usage takes the same payment step');
{
  await setup('embedded');
  await page.evaluate(() => { setTab('chat'); _creditOpen(); });
  await page.waitForSelector('.cr-pack', { timeout: 8000 });
  await page.click('.cr-pack >> nth=0');
  await page.waitForSelector('.fake-stripe', { timeout: 5000 });
  const r = await page.evaluate(() => ({ asked: window.__asked.find(a => a.path === '/v1/credit/checkout'), line: document.querySelector('.upg-pay-plan').textContent, sec: document.querySelector('.upg-paystep .upg2-secure').textContent }));
  ok(r.asked && r.asked.b.embedded === true && r.asked.b.usd === 10, 'a pack asks for the payment step', r.asked);
  ok(r.line === 'Extra usage - $10' && /balance is added when the payment is confirmed/.test(r.sec), 'and says what is being bought and when it arrives', r);
  await page.click('#upg-pay-back');
  ok(await page.evaluate(() => S.tab === 'chat' && window.__destroyed >= 1), 'Back closes Stripe’s form and returns where it started');
}

section('A marketplace purchase takes it too');
{
  await setup('embedded');
  await page.evaluate(() => _lazyLoad('market-shop.js', () => typeof window._mktBrowse === 'function'));
  await page.evaluate(() => { setTab('chat'); AMVMarket._live = () => true; _mktDoBuy({ id: 'itm1', title: 'A template', price: 12 }); });
  await page.waitForSelector('.fake-stripe', { timeout: 5000 });
  const r = await page.evaluate(() => ({ asked: window.__asked.find(a => a.path === '/v1/market/buy'), line: document.querySelector('.upg-pay-plan').textContent }));
  ok(r.asked && r.asked.b.embedded === true && r.asked.b.id === 'itm1' && r.line === 'A template - $12', 'buying an item opens the payment step, naming it', r);
  const t = await page.evaluate(async () => { const said = []; const t0 = window.toast; window.toast = (m) => said.push(String(m)); window.__mounted = 0; await _mktDoBuy({ id: 'owned1', title: 'Old', price: 5 }); window.toast = t0; return { said, mounted: window.__mounted }; });
  ok(t.said.includes('You already own this') && t.mounted === 0, 'something already owned is said, and nothing opens', t);
}

section('On a phone too');
{
  await page.setViewportSize({ width: 390, height: 844 });
  await setup('embedded');
  await page.waitForSelector('#upg-pay'); await page.locator('#upg-pay').scrollIntoViewIfNeeded();
  const r = await page.evaluate(() => { const b = document.getElementById('upg-pay').getBoundingClientRect(); return { vis: b.top >= 0 && b.bottom <= innerHeight, side: document.documentElement.scrollWidth > innerWidth }; });
  ok(r.vis && !r.side, 'Continue to payment is reachable and nothing scrolls sideways', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('continue-to-payment-shows-the-payment-step') > 0) process.exitCode = 1;
done();
