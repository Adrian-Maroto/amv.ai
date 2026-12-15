/* USAGE SPEAKS ONE UNIT (owner, Dec 15, approved suggestion 22).

   "Billing says '25 messages every 5 hours', Usage says '0 / 15,000 used
   this window': two units for one allowance. One number, one word,
   everywhere." Held:

   - a window and a week are counted in MESSAGES wherever they are shown - the
     server's own panel, AMV Apex's week among them, and this device's tally
     when there is no server;
   - a day and a month are a SHARE (N% used), as Billing's meter already was;
   - tokens appear only under Details, for somebody comparing carefully - not
     beside a message count as a second unit for the same thing. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 860 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); });
await page.evaluate(() => _lazyLoad('usage.js', () => typeof window._paintServerUsage === 'function'));

section('The server’s panel: windows and weeks in messages, the day and month as a share');
{
  const r = await page.evaluate(async () => {
    const now = Date.now();
    const d = { plan: 'pro', day: { used: 81250, limit: 325000, resetAt: now + 3e7 }, month: { used: 400000, limit: 2340000, resetAt: now + 9e8 },
      included: { pct: 17, by: 'tokens', resetAt: now + 9e8 }, window5h: { used: 12, limit: 1000, standard: 1000, light: 0, startedAt: now - 1e6, resetAt: now + 9e6 },
      topEngineWeek: { used: 30, limit: 130, resetAt: now + 3e8 }, apexWeek: { used: 10, limit: 50, resetAt: now + 3e8 }, messages: { used: 70, limit: 100000 } };
    try { Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => true }); } catch (e) {}
    _srvUsageRefresh = () => Promise.resolve(d);
    const host = document.createElement('div'); host.id = 'srv-usage'; document.body.appendChild(host);
    _paintServerUsage();
    await new Promise(x => setTimeout(x, 200));
    const rows = [...host.querySelectorAll('.srv-row .srv-lbl')].map(l => [...l.children].map(c => c.textContent.trim()));
    const outside = [...host.querySelectorAll('.srv-row')].map(x => x.textContent).join(' ');
    host.remove();
    return { rows, tokensOutside: /tokens/i.test(outside) };
  });
  const row = (name) => (r.rows.find(x => x[0] === name) || [])[1] || '';
  ok(/^\d+% used$/.test(row('This month')) && row('Today') === '25% used', 'the month and the day are a share', [row('This month'), row('Today')]);
  ok(row('5-hour window') === '12 of 1,000 messages', 'the five hours are messages', row('5-hour window'));
  ok(row('AMV Apex') === '10 of 50 messages', 'AMV Apex’s week is messages, from the server’s count', row('AMV Apex'));
  ok(row('Top engine this week') === '30 of 130 messages', 'and so is the top-engine week', row('Top engine this week'));
  ok(!r.tokensOutside, 'no token count beside them - tokens are only under Details', r.rows);
}

section('With no server, this device’s tally says messages too');
{
  const t = await page.evaluate(() => { const was = _usageServerOwned; _usageServerOwned = () => false; const d = document.createElement('div'); d.innerHTML = _usageContentHTML(); _usageServerOwned = was; return (d.querySelector('.usage-meta') || {}).textContent || ''; });
  ok(/\d+ messages this window/.test(t), 'the window is counted in messages', t);
  ok(!/\/\s*[\d,]+\s*used this window/.test(t), 'not "0 / 15,000 used this window" - a token count in another unit', t);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('usage-speaks-one-unit') > 0) process.exitCode = 1;
done();
