/* APPROVING FROM A CARD SAYS WHAT HAPPENS (Build 26 audit A168).

   The card's Approve button asked only "Approve to send this email." - not to
   whom, from which account, when, or under what subject. Pressed on the real
   card, the question now names the same facts the full preview shows, and
   saying no sends nothing. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 1280, height: 900 } });
const { page, errors } = app;
await page.evaluate(() => {
  document.getElementById('cookie-consent-banner')?.remove();
  saveStr('amv_plan', 'elite');
  store('amv_cw_approvals', [{ id: 'ap1', icon: '✉️', title: 'Reply to the landlord', actionType: 'send', resultType: 'email', recipients: 1,
    result: { type: 'email', to: 'landlord@example.com', from: 'sam@example.com', subject: 'About the boiler', body: 'Hello,\n\nThe boiler is fixed.' },
    scheduledAt: 'Tomorrow 9:00', at: Date.now() }]);
  window.__asked = []; window.__sent = 0;
  window.showConfirmAsync = async (m) => { window.__asked.push(String(m)); return false; };
  const real = window._apvDoApprove; window._apvDoApprove = async (...x) => { window.__sent++; };
  setTab('crew');
});
await page.waitForSelector('.apv-approve[data-darg="ap1"]', { timeout: 15000 });

section('A168 - the question names who, from where, when and what');
{
  await page.click('.apv-approve[data-darg="ap1"]');
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ asked: window.__asked, left: _cwApprovals().length, sent: window.__sent }));
  const q = r.asked[0] || '';
  ok(/^Approve to send this email to 1 recipient\./.test(q), 'it says what approving does', q);
  ok(/To: landlord@example\.com/.test(q) && /From: sam@example\.com/.test(q) && /When: Tomorrow 9:00/.test(q) && /Subject: About the boiler/.test(q), 'and names the recipient, the account, the time and the subject', q);
  ok(r.left === 1 && r.sent === 0, 'saying no sends nothing and keeps it waiting', r);
}

section('A card with less to say asks no empty lines');
{
  await page.evaluate(() => { store('amv_cw_approvals', [{ id: 'ap2', title: 'Publish the post', actionType: 'publish', at: Date.now() }]); window.__asked = []; renderCrewView(); });
  await page.waitForSelector('.apv-approve[data-darg="ap2"]');
  await page.click('.apv-approve[data-darg="ap2"]');
  await page.waitForTimeout(300);
  const q = await page.evaluate(() => window.__asked[0] || '');
  ok(q === 'Approve to publish this.', 'only what is known, and no "To:" with nothing after it', q);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('approving-from-a-card-says-what-happens') > 0) process.exitCode = 1;
done();
