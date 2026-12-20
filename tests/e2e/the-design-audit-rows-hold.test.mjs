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

section('A038: each connected account says which account it is');
{
  const html = await page.evaluate(() => {
    _connState = { state: 'ready', err: '', data: { configured: true, items: [
      { id: 'google:a', provider: 'google', name: 'Google', scopes: ['mail.read'], at: Date.now() - 86400000, account: 'alex@gmail.com' },
      { id: 'google:b', provider: 'google', name: 'Google', scopes: ['calendar.read'], at: Date.now(), account: 'alex@work.example' },
      { id: 'github:c', provider: 'github', name: 'GitHub', scopes: ['repo.read'], at: Date.now() } ] } };
    return _connBodyHTML();
  });
  const box = await page.evaluate((h) => { const d = document.createElement('div'); d.innerHTML = h; return [...d.querySelectorAll('.conn-row')].map(r => ({ name: r.querySelector('.conn-name').textContent, acct: (r.querySelector('.conn-acct') || {}).textContent || '' })); }, html);
  ok(box.length === 3 && box[0].acct === 'alex@gmail.com' && box[1].acct === 'alex@work.example', 'two Google connections are told apart by their address', box);
  ok(box[2].acct === '', 'a connection made before accounts were read shows no empty line', box[2]);
}

section('A034, A037: Connect waits once, named, and a failure is said in the panel');
{
  await page.evaluate(() => {
    window.__starts = 0;
    window.__realStart = AMV_API.connectStart;
    AMV_API.connectStart = async () => { window.__starts++; await new Promise(r => setTimeout(r, 400)); throw new Error('GitHub is not set up on this deployment yet.'); };
    _connState = { state: 'ready', err: '', data: { configured: true, items: [], providers: [{ id: 'github', name: 'GitHub', ready: true, scopes: ['repo.read'] }] } };
    window.__t = []; const o = window.toast; window.__ot = o; window.toast = (m) => { window.__t.push(String(m)); };
    connAdd('github');
  });
  await page.waitForSelector('#conn-go');
  await page.click('#conn-go');
  const waiting = await page.evaluate(() => ({ text: document.getElementById('conn-go').textContent, off: document.getElementById('conn-go').disabled }));
  await page.evaluate(() => document.getElementById('conn-go').click());
  ok(/Opening GitHub/.test(waiting.text) && waiting.off, 'one waiting state, naming GitHub', waiting);
  await page.waitForTimeout(700);
  const after = await page.evaluate(() => ({ starts: window.__starts, err: (document.getElementById('conn-err') || {}).textContent || '', shown: !(document.getElementById('conn-err') || {}).hidden, toasts: window.__t.slice(), go: (document.getElementById('conn-go') || {}).textContent, off: (document.getElementById('conn-go') || {}).disabled }));
  ok(after.starts === 1, 'a second press started nothing', after.starts);
  ok(after.shown && /not set up/.test(after.err) && after.toasts.length === 0, 'the reason is in the panel, beside Connect, not a toast', after);
  ok(after.go === 'Connect' && after.off === false, 'and Connect can be pressed again', after);
  await page.evaluate(() => { AMV_API.connectStart = window.__realStart; window.toast = window.__ot; closeOvr(); });
}

section('A036: back from the provider, the search is as it was');
{
  await page.evaluate(() => { try { closeOvr(); } catch (e) {} setTab('integrations'); });
  await page.waitForSelector('#int-q', { timeout: 15000 });
  await page.fill('#int-q', 'notion');
  await page.evaluate(() => { _connSavePlace('notion'); _intQ = ''; setTab('chat'); });
  await page.waitForTimeout(300);
  await page.evaluate(() => setTab('integrations'));
  await page.waitForSelector('#int-q');
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ box: document.getElementById('int-q').value, q: _intQ, left: sessionStorage.getItem('amv_conn_place') }));
  ok(r.box === 'notion' && r.q === 'notion', 'the search box and the list say notion again', r);
  ok(r.left === null, 'and it is put back once, not every visit', r.left);
  await page.evaluate(() => { sessionStorage.setItem('amv_conn_place', JSON.stringify({ at: Date.now() - 3600e3, q: 'stale' })); _intQ = ''; setTab('chat'); setTab('integrations'); });
  await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.getElementById('int-q').value) === '', 'a place from an hour ago is not put back', 0);
  await page.evaluate(() => intClearSearch());
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('the-design-audit-rows-hold') > 0) process.exitCode = 1;
done();
