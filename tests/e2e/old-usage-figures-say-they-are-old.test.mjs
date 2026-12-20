/* OLD USAGE FIGURES SAY THEY ARE OLD (Build 26 audit A135, A136).

   Usage draws the last answer this tab held, then asks the server again. When
   the fresh answer did not come, the old figures stayed on screen reading as
   live. And a reset was only ever "in 3 hours" or a weekday - never the time,
   never the time zone. Held here through the real panel. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 860 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); });
await page.evaluate(() => _lazyLoad('usage.js', () => typeof window._paintServerUsage === 'function'));

const run = (mode) => page.evaluate(async (mode) => {
  const now = Date.now();
  const d = { plan: 'pro', day: { used: 81250, limit: 325000, resetAt: now + 3e7 }, month: { used: 400000, limit: 2340000, resetAt: now + 9e8 },
    included: { pct: 17, by: 'tokens', resetAt: now + 9e8 }, window5h: { used: 12, limit: 1000, standard: 1000, light: 0, resetAt: now + 9e6 }, messages: { used: 70 } };
  try { Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => true }); } catch (e) {}
  _srvUsage = d; _srvUsageAt = now - 25 * 60000; _srvUsageWho = S.user.email;
  _srvUsageRefresh = mode === 'fail' ? () => Promise.reject(new Error('offline')) : mode === 'empty' ? () => Promise.resolve(null) : () => Promise.resolve(d);
  const host = document.createElement('div'); host.id = 'srv-usage'; document.body.appendChild(host);
  _paintServerUsage();
  await new Promise(x => setTimeout(x, 200));
  const out = { stale: (host.querySelector('.srv-stale') || {}).textContent || '', rows: host.querySelectorAll('.srv-row').length,
    when: [...host.querySelectorAll('.srv-when')].map(x => x.textContent) };
  host.remove();
  return out;
}, mode);

section('A136 - figures that could not be refreshed say when they are from');
{
  const f = await run('fail');
  ok(f.rows >= 3 && /^These are AMV’s figures from .+\. They could not be refreshed just now\.$/.test(f.stale), 'a refresh that fails leaves the figures, saying they are old', f.stale);
  const e = await run('empty');
  ok(/could not be refreshed/.test(e.stale), 'and so does one that comes back empty', e.stale);
  const ok2 = await run('fresh');
  ok(ok2.stale === '', 'a refresh that works says nothing of the kind', ok2.stale);
}

section('A135 - each reset is a time, with its time zone');
{
  const r = await run('fresh');
  const zone = await page.evaluate(() => new Intl.DateTimeFormat([], { timeZoneName: 'short' }).formatToParts(new Date()).find(p => p.type === 'timeZoneName').value);
  ok(r.when.length >= 3 && r.when.every(w => /^Resets .+\(.+\)$/.test(w) && w.includes(zone + ')')), 'every reset line names the moment and the zone (' + zone + ')', r.when);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('old-usage-figures-say-they-are-old') > 0) process.exitCode = 1;
done();
