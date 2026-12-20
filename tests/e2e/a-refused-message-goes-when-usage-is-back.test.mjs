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

section('A138 - a bigger plan opens it too, without saying the usage reset');
{
  const r = await page.evaluate(async () => {
    const said = []; window.toast = (m) => said.push(String(m));
    saveStr('amv_plan', 'free');
    const at = Date.now() + 36e5;
    setMsgs([{ r: 'u', c: 'Plan the launch week' }, { r: 'a', c: '', _quota: true, _resetAt: at, _quotaCode: 'quota_window', _quotaMsg: '' }]);
    quotaLock(at, ''); renderChatMsgs();
    const before = !!document.querySelector('[data-action="quota-resend"]');
    const realFetch = window.fetch;
    AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
    window.fetch = async () => new Response(JSON.stringify({ ok: true, entitlement: { plan: 'pro' } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    try { await syncEntitlement(); } catch (e) {}
    window.fetch = realFetch;
    await new Promise(x => setTimeout(x, 200));
    return { before, after: !!document.querySelector('[data-action="quota-resend"]'), locked: quotaLocked(), said };
  });
  ok(!r.before, 'before the plan changes, no Send it again', r);
  ok(r.after && !r.locked, 'once the server confirms Pro, the box opens and the message can go', r);
  ok(!r.said.some(m => /usage has reset/.test(m)), 'and nobody is told their usage reset', r.said);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-refused-message-goes-when-usage-is-back') > 0) process.exitCode = 1;
done();
