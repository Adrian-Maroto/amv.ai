/* A PAYMENT ONLY GOES TO THE PROCESSOR'S PAGE (Build 23 audit B23-32).

   Checkout and billing-portal addresses that came back from the server went
   through safeUrl, the check for ordinary links in text, which accepts http,
   relative addresses and mail links. Every payment redirect now goes through
   one narrower gate: HTTPS, on Stripe's or PayPal's own pages, or a checkout
   on AMV's own domain (a processor's custom domain lives under it). Anything
   else is refused and said, and the page does not move. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;

section('Which addresses a payment may open');
{
  const r = await page.evaluate(() => {
    const own = location.hostname;
    const cases = {
      'https://checkout.stripe.com/c/pay/cs_test_1': true, 'https://billing.stripe.com/p/session/x': true, 'https://buy.stripe.com/abc': true,
      'https://www.paypal.com/checkoutnow?token=1': true,
      'http://checkout.stripe.com/c/pay/x': false, '/upgrade?plan=pro': false, 'mailto:billing@example.com': false, 'javascript:alert(1)': false,
      'https://checkout.stripe.com.evil.example/x': false, 'https://stripe.com@evil.example/x': false, 'https://user:pw@checkout.stripe.com/x': false,
      'https://evil.example/stripe.com': false, '': false,
    };
    const got = {}; for (const [u] of Object.entries(cases)) got[u] = !!_payUrl(u);
    const wrong = Object.entries(cases).filter(([u, want]) => got[u] !== want).map(([u]) => u);
    return { wrong, ownLocal: !!_payUrl('https://' + own + '/pay') };
  });
  ok(r.wrong.length === 0, 'Stripe’s and PayPal’s HTTPS pages open; http, relative, mail, script, look-alike hosts and credentials do not', r.wrong);
}

section('A checkout address that fails the gate is refused, and the page does not move');
{
  const r = await page.evaluate(async () => {
    const toasts = []; const realToast = window.toast; window.toast = (m) => toasts.push(String(m));
    const before = location.href;
    _payGo('http://checkout.stripe.com/c/pay/x');
    _payGo('mailto:billing@example.com');
    await new Promise(x => setTimeout(x, 100));
    window.toast = realToast;
    return { moved: location.href !== before, toasts };
  });
  ok(!r.moved && r.toasts.length === 2 && r.toasts.every(t => /could not be opened safely, so nothing was charged/.test(t)), 'nothing opens, and the person is told nothing was charged', r);
}

section('A bank and a payment each go only to their own kind of page');
{
  const r = await page.evaluate(() => ({
    bank: ['https://secure.plaid.com/hl/x', 'https://cdn.plaid.com/link/x'].map(u => !!_bankUrl(u)),
    notBank: ['https://checkout.stripe.com/c/pay/x', 'http://secure.plaid.com/hl/x', 'https://plaid.com.evil.example/x', 'https://u:p@secure.plaid.com/x', '/hl/x'].map(u => !!_bankUrl(u)),
    notPay: !!_payUrl('https://secure.plaid.com/hl/x'),
  }));
  ok(r.bank.every(Boolean), 'the bank-data provider’s own HTTPS pages are a bank’s', r.bank);
  ok(!r.notBank.some(Boolean), 'a payment page, http, a look-alike, credentials and a bare path are not', r.notBank);
  ok(!r.notPay, 'and a bank’s page is not a payment’s');
}

section('A tab that opened is not reported as blocked');
{
  /* With 'noopener' a browser returns null from window.open even when the tab
     opens (the HTML standard says so), so a check on that null said "Allow
     pop-ups" about a checkout that was showing. Measured with a window.open
     that behaves the way the standard does. */
  const r = await page.evaluate(() => {
    const realOpen = window.open, realToast = window.toast, toasts = [], went = [];
    window.toast = (m, kind) => toasts.push(kind + ':' + String(m));
    window.open = (u, name, features) => {
      const w = { closed: false, opener: {}, close(){}, location: { replace(x) { went.push(x); } } };
      if (u) went.push(u);
      return /noopener|noreferrer/.test(String(features || '')) ? null : w;
    };
    const res = _openExternalPay('https://checkout.stripe.com/c/pay/cs_test_x', 'pro', 'checkout', null);
    window.open = realOpen; window.toast = realToast;
    return { res, toasts, went };
  });
  ok(r.res === true && r.went.includes('https://checkout.stripe.com/c/pay/cs_test_x'), 'the checkout opens in the new tab', r);
  ok(!r.toasts.some(t => /^error:/.test(t)), 'and nothing tells the person it was blocked', r.toasts);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-payment-only-goes-to-the-processors-page') > 0) process.exitCode = 1;
done();
