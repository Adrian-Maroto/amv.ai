/* APPROVING FROM A CARD SAYS WHAT HAPPENS (Build 26 audit A168; whole again Dec 22).

   The card's Approve button asked only "Approve to send this email." - not which
   one or to whom. It names both now, and saying no sends nothing.

   And the item is the one the SERVER makes (_enqueueApproval), through the page's
   own sync. This suite used to seed a card nobody makes, so it passed while the
   sync threw away what approving does: on the real page an email that cannot be
   called back read "You can undo this" and was approved with "Done". */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 1280, height: 900 } });
const { page, errors } = app;
await page.evaluate(async () => {
  document.getElementById('cookie-consent-banner')?.remove();
  saveStr('amv_plan', 'elite');
  const now = Date.now();
  window.__server = [{ id: 'ap1', icon: '✉️', title: 'Reply to the landlord', actionType: 'send', resultType: 'doc', recipients: 1, destination: 'sam@example.com', reversible: false,
    result: { type: 'doc', title: 'Reply to the landlord', body: 'Hello,\n\nThe boiler is fixed.' }, preview: 'Hello,\n\nThe boiler is fixed.', fromJob: 'j1', jobSchedule: 'weekly', readyAt: now, startedAt: now, expiresAt: now + 3 * 864e5 + 6e4, digest: 'd'.repeat(32) }];
  Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true });
  AMV_API.jobs = async () => []; AMV_API.approvals = async () => window.__server.map(x => ({ ...x }));
  store('amv_cw_approvals', []); await _crewSyncLive();
  window.__asked = []; window.__sent = 0;
  window.showConfirmAsync = async (m) => { window.__asked.push(String(m)); return false; };
  const real = window._apvDoApprove; window._apvDoApprove = async (...x) => { window.__sent++; };
  setTab('crew');
});
await page.waitForSelector('.apv-approve[data-darg="ap1"]', { timeout: 15000 });

section('The card says what approving it does');
{
  const c = await page.evaluate(() => { const c = document.querySelector('.apv-card[data-apv-id="ap1"]'); return { text: c.innerText.replace(/\s+/g, ' '), go: c.querySelector('.apv-approve').textContent.trim() }; });
  ok(c.go === 'Approve & send' && /have AMV email it to you/.test(c.text) && /It goes to: sam@example\.com/.test(c.text), 'it is an email, and to whom', c);
  ok(/An email cannot be called back/.test(c.text) && /Expires in 3 days/.test(c.text) && !/undo this|how old this is/.test(c.text), 'that it cannot be taken back, and until when it waits', c.text);
  ok(/From your running job/.test(c.text) && /How often: weekly/i.test(c.text), 'and which kind of job made it', c.text);
}

section('A168 - the question names which one and who gets it');
{
  await page.click('.apv-approve[data-darg="ap1"]');
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ asked: window.__asked, left: _cwApprovals().length, sent: window.__sent }));
  const q = r.asked[0] || '';
  ok(/^Approve this to have AMV email it to you\./.test(q), 'it says what approving does', q);
  ok(/Title: Reply to the landlord/.test(q) && /It goes to: sam@example\.com/.test(q), 'and names the draft and the address', q);
  ok(r.left === 1 && r.sent === 0, 'saying no sends nothing and keeps it waiting', r);
}

section('One that sends nothing says that');
{
  const now = Date.now();
  await page.evaluate(async (now) => { window.__server = [{ id: 'ap2', title: 'Compare the three offers', actionType: 'review', resultType: 'doc', recipients: null, destination: '', reversible: true, result: { type: 'doc', body: 'The second one is cheapest.' }, preview: 'The second one is cheapest.', readyAt: now, expiresAt: now + 5 * 36e5 + 6e4, digest: 'e'.repeat(32) }]; window.__asked = []; await _crewSyncLive(); renderCrewView(); }, now);
  await page.waitForSelector('.apv-approve[data-darg="ap2"]');
  const c = await page.evaluate(() => document.querySelector('.apv-card[data-apv-id="ap2"]').innerText.replace(/\s+/g, ' '));
  ok(/Nothing is sent when you approve this/.test(c) && /Expires in 5 hours/.test(c) && !/It goes to|called back/.test(c), 'on the card', c);
  await page.click('.apv-approve[data-darg="ap2"]');
  await page.waitForTimeout(300);
  const q = await page.evaluate(() => window.__asked[0] || '');
  ok(q === 'Nothing is sent when you approve this. It only leaves this list.\n\nTitle: Compare the three offers', 'and in the question, with no "It goes to:" with nothing after it', q);
}

section('What has expired can be read, not approved');
{
  await page.evaluate(async () => { window.__server = [{ id: 'ap3', title: 'Old news', actionType: 'send', destination: 'sam@example.com', result: { type: 'doc', body: 'x' }, readyAt: Date.now() - 9 * 864e5, expiresAt: Date.now() - 2 * 864e5, digest: 'f'.repeat(32) }]; await _crewSyncLive(); renderCrewView(); });
  await page.waitForSelector('.apv-card[data-apv-id="ap3"]');
  const c = await page.evaluate(() => { const c = document.querySelector('.apv-card[data-apv-id="ap3"]'); return { text: c.innerText.replace(/\s+/g, ' '), go: !!c.querySelector('.apv-approve'), read: !!c.querySelector('.apv-preview') }; });
  ok(!c.go && c.read && /Expired\. Run the job again for a fresh one\./.test(c.text), 'no Approve button, and it says why', c);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('approving-from-a-card-says-what-happens') > 0) process.exitCode = 1;
done();
