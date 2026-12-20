/* THE DESIGN AUDIT'S ROWS HOLD (Build 26 audit, worked Dec 20 onward).

   One section per audit row built in this run, each asserting what the row
   asked for as a person would meet it on the screen. docs/AUDIT-BUILD26.md
   names this suite beside each row it proves. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ viewport: { width: 1280, height: 860 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
await page.route(/amv\.homes/, r => r.abort());
await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); });

section('A006: calendar links are imported from Settings, not offered as a connection');
{
  await page.evaluate(() => goSettings('privacy'));
  await page.waitForSelector('#prv-calendar', { timeout: 15000 });
  const row = await page.evaluate(() => document.getElementById('prv-calendar').closest('.prv-data-row').innerText.replace(/\s+/g, ' '));
  ok(/Import a calendar/.test(row) && /never changes it/.test(row), 'Privacy - Your data has Import a calendar, saying AMV only reads it', row);
  await page.click('#prv-calendar');
  await page.waitForTimeout(700);
  const opened = await page.evaluate(() => (document.getElementById('ovr').innerText || '').replace(/\s+/g, ' '));
  ok(/Calendars|calendar/i.test(opened), 'it opens the calendar import', opened.slice(0, 120));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  const found = await page.evaluate(() => USER_SET_SECTIONS.find(p => p.id === 'privacy').find.includes('calendar'));
  ok(found === true, 'searching Settings for "calendar" finds Privacy', found);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('the-design-audit-rows-hold') > 0) process.exitCode = 1;
done();
