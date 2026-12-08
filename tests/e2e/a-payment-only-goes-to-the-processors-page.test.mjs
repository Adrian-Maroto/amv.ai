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

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-payment-only-goes-to-the-processors-page') > 0) process.exitCode = 1;
done();
