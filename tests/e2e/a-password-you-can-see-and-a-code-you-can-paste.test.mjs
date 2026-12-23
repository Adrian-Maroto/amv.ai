/* A PASSWORD YOU CAN SEE, A CODE YOU CAN PASTE, AND TERMS THAT ARRIVE
   (NIST SP 800-63B-4 sec. 3.1.1.2; WCAG 2.2 SC 3.3.8; Nov 29 2026).

   In a real browser at phone size:
     - the password fields have a Show button - a real target, saying what it
       does to a screen reader - that shows the text, and hides it again
       before the form is sent, so a password manager still sees a password
       field;
     - the sign-in email is the login name a password manager files under;
     - a code pasted as "123 456" arrives whole (a 6-character limit used to
       cut it to "123 45" before the digits were kept);
     - the Terms and the Privacy Policy, fetched when opened, say so while
       they load and offer to try again when they cannot. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 390, height: 844 }, hasTouch: true, blockServiceWorkers: true });
const { page, errors } = app;

section('Show the password, then send it hidden');
{
  await page.evaluate(() => openAuth('login'));
  await page.waitForSelector('#a-pass', { timeout: 10000 });
  /* Measured once the window stands still: while it opens it is drawn a little smaller than it is. */
  await page.evaluate(() => Promise.all(document.getElementById('auth-bg').getAnimations({ subtree: true }).filter(a => a.effect.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))));
  const r0 = await page.evaluate(() => {
    const b = document.querySelector('.pw-eye[data-darg="a-pass"]'); const box = b && b.getBoundingClientRect();
    return { b: !!b, w: box && box.width, h: box && box.height, label: b && b.getAttribute('aria-label'), pressed: b && b.getAttribute('aria-pressed'),
             user: document.getElementById('a-email').getAttribute('autocomplete'), pw: document.getElementById('a-pass').getAttribute('autocomplete') };
  });
  ok(r0.b && r0.w >= 44 && r0.h >= 44, 'a Show button on the password, at least 44 by 44', r0);
  ok(r0.label === 'Show password' && r0.pressed === 'false', 'that says what it does, and that it is off', r0);
  ok(r0.user === 'username' && r0.pw === 'current-password', 'and the fields are named the way password managers look for them', r0);
  await page.fill('#a-pass', 'a phrase typed on a phone');
  await page.tap('.pw-eye[data-darg="a-pass"]');
  const r1 = await page.evaluate(() => ({ t: document.getElementById('a-pass').type, p: document.querySelector('.pw-eye[data-darg="a-pass"]').getAttribute('aria-pressed'), f: document.activeElement && document.activeElement.id }));
  ok(r1.t === 'text' && r1.p === 'true', 'pressed, the text shows and the button says so', r1);
  ok(r1.f === 'a-pass', 'and the cursor stays in the field to go on typing', r1.f);
  /* Watched as it happens: the field is switched back to a password field by
     the send itself, not merely redrawn as one afterwards. */
  const r2 = await page.evaluate(() => {
    const f = document.getElementById('a-pass'), seen = [];
    new MutationObserver(ms => ms.forEach(m => seen.push(f.type))).observe(f, { attributes: true, attributeFilter: ['type'] });
    document.getElementById('a-email').value = 'sam@example.com';
    try{ doLoginForm(); }catch(e){}
    return new Promise(r => setTimeout(() => r(seen), 50));
  });
  ok(r2[0] === 'password', 'sending the form hides it again first', r2);
}

section('A code pasted with a space arrives whole');
{
  await page.evaluate(() => { const o = document.getElementById('ovr'); o.innerHTML = '<input id="t-code" class="fp-in fp-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="12">'; });
  await page.focus('#t-code');
  await page.keyboard.insertText('123 456');
  const v = await page.evaluate(() => document.getElementById('t-code').value.replace(/\D/g, ''));
  ok(v === '123456', 'pasted as "123 456", all six digits are kept', v);
  const fields = await page.evaluate(async () => {
    const r = await fetch(document.querySelector('script[data-amv-app]').src).then(x => x.text());
    return { six: (r.match(/one-time-code" maxlength="6"/g) || []).length, twelve: (r.match(/one-time-code" maxlength="12"/g) || []).length };
  });
  ok(fields.six === 0 && fields.twelve === 3, 'and every code field in the app has room for it (' + fields.twelve + ' fields)', fields);
}

section('The Terms say they are loading, and say so when they cannot');
{
  await page.evaluate(() => { const o = document.getElementById('ovr'); o.innerHTML = ''; });
  await page.route('**/legal.js', r => r.abort());
  await page.evaluate(() => openTerms());
  await page.waitForSelector('#legal-retry', { timeout: 10000 }).catch(() => {});
  const r = await page.evaluate(() => ({ h: (document.querySelector('#legal-bg h2') || {}).textContent, retry: !!document.getElementById('legal-retry'), say: (document.getElementById('legal-wait') || {}).textContent }));
  ok(r.h === 'Terms of Service' && r.retry && /could not be loaded/i.test(r.say || ''), 'with no connection: its title, what went wrong, and Try again', r);
  await page.unroute('**/legal.js');
  await page.click('#legal-retry');
  await page.waitForSelector('#terms-bg', { timeout: 10000 }).catch(() => {});
  ok(await page.evaluate(() => !!document.getElementById('terms-bg')), 'and Try again opens them once the connection is back');
  /* Bound by reference before the file arrived, the footer's buttons still work. */
  await page.evaluate(() => { closeOvr(); openPrivacy(); });
  await page.waitForSelector('#priv-bg', { timeout: 10000 }).catch(() => {});
  ok(await page.evaluate(() => /Privacy Policy/.test((document.querySelector('#priv-bg h2') || {}).textContent || '')), 'and the other document opens from the file already here');
}

ok(errors.filter(e => !/legal\.js|Failed to load/i.test(e)).length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
report();
done();
