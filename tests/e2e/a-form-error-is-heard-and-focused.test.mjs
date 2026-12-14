/* A FORM ERROR IS HEARD, AND FOCUS GOES WHERE IT CAN BE FIXED (release case
   T052: "a fixture with a validation error, submitted with the keyboard -
   the error is announced and focus is managed").

   The sign-in form showed its error in a plain box: a screen reader said
   nothing, and focus stayed on whatever was pressed, so somebody who cannot
   see the screen pressed Enter and heard silence. Driven by the keyboard
   alone:
     · the error box is an alert, so it is read out as it appears;
     · focus moves to the field at fault, which is marked invalid and
       described by the message - and the mark moves when the fault does;
     · an error that belongs to no one field puts focus on the message. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 1280, height: 860 } });
const { page, errors } = app;
const state = () => page.evaluate(() => {
  const a = document.activeElement, e = document.getElementById('auth-err');
  return { focus: a && a.id, role: e && e.getAttribute('role'), text: e && e.textContent,
    invalid: ['a-email', 'a-pass'].filter(i => document.getElementById(i) && document.getElementById(i).getAttribute('aria-invalid') === 'true'),
    described: a && a.getAttribute('aria-describedby') };
});

await page.evaluate(() => { document.getElementById('cookie-consent-banner')?.remove(); openAuth('login'); });
await page.waitForSelector('#a-email');

section('The error is announced as it appears');
{
  await page.focus('#a-email');
  await page.keyboard.type('not-an-address');
  await page.keyboard.press('Enter');
  const s = await state();
  ok(s.role === 'alert' && s.text === 'Please enter a valid email.', 'the message is in an alert, which a screen reader reads out at once', s);
}

section('Focus goes to the field at fault, marked and described');
{
  const s = await state();
  ok(s.focus === 'a-email' && s.invalid.join() === 'a-email' && s.described === 'auth-err', 'the email box: focused, invalid, and described by the message', s);
  await page.keyboard.press('Control+A');
  await page.keyboard.type('dana@example.com');
  await page.keyboard.press('Enter');
  const t = await state();
  ok(t.text === 'Please enter your password.' && t.focus === 'a-pass' && t.invalid.join() === 'a-pass' && t.described === 'auth-err', 'then the password: the mark moves with the fault', t);
}

section('An error that belongs to no one field puts focus on the message');
{
  await page.evaluate(() => showAuthErr('Too many attempts. Wait 30s.'));
  const s = await state();
  ok(s.focus === 'auth-err' && s.invalid.length === 0, 'the message itself takes focus, and no field is marked', s);
  await page.evaluate(() => showAuthErr('Signed in.', 'ok'));
  const t = await state();
  ok(t.focus === 'auth-err' && t.text === 'Signed in.', 'a success line is shown without taking focus anywhere new', t);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-form-error-is-heard-and-focused') > 0) process.exitCode = 1;
done();
