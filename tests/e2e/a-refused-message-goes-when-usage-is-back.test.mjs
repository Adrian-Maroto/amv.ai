/* A REFUSED MESSAGE GOES WHEN USAGE IS BACK (Build 26 audit A138).

   Out of usage, the message stayed in the chat with a card saying why - and
   when the usage came back, nothing offered to send it: the person retyped
   it. Held here on the real card:
     · before the reset there is no Send it again;
     · at the reset the card is drawn again and offers it;
     · pressing it sends that same message, and nothing else. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 1280, height: 800 } });
const { page, errors } = app;
await page.evaluate(() => {
  document.getElementById('cookie-consent-banner')?.remove();
  window.toast = () => {};
  newChat();
  const at = Date.now() + 700;
  setMsgs([{ r: 'u', c: 'Write the intro for the Q3 report' }, { r: 'a', c: '', _quota: true, _resetAt: at, _quotaCode: 'quota_window', _quotaMsg: '' }]);
  quotaLock(at, '');
  renderChatMsgs();
  window.__resent = [];
  window.retryLastAI = function(){ const m = getMsgs(); window.__resent.push((m.filter(x => x.r === 'u').pop() || {}).c); };
});

section('A138 - before the reset, the card waits');
{
  const r = await page.evaluate(() => ({ card: !!document.querySelector('.quota-card'), resend: !!document.querySelector('[data-action="quota-resend"]'), user: [...document.querySelectorAll('.msg-u, [data-role="user"]')].length }));
  ok(r.card && !r.resend, 'the card says it is out of usage and offers no Send it again yet', r);
}

section('A138 - at the reset, the same message is a press away');
{
  await page.waitForTimeout(900);
  await page.evaluate(() => quotaUnlock());
  await page.waitForTimeout(200);
  const r = await page.evaluate(() => ({ resend: (document.querySelector('[data-action="quota-resend"]') || {}).textContent || '', box: !(document.getElementById('mta') || {}).disabled }));
  ok(r.resend === 'Send it again' && r.box, 'the card now offers Send it again, and the box is open', r);
  await page.click('[data-action="quota-resend"]');
  await page.waitForTimeout(200);
  const sent = await page.evaluate(() => window.__resent);
  ok(sent.length === 1 && sent[0] === 'Write the intro for the Q3 report', 'pressing it sends that message, once, as it was', sent);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-refused-message-goes-when-usage-is-back') > 0) process.exitCode = 1;
done();
