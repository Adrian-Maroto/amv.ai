/* A ROW IS READY ONLY FOR WHAT WAS GRANTED (Build 23 audit B23-18, B23-19).

   One Google sign-in serves Gmail, Calendar and Drive. A directory row asked
   only whether Google was connected, so a calendar-only connection showed
   Gmail and Drive as connected and ready. Each row now asks for its own
   capability, and a provider connected for something else offers Add
   permission instead of Connected. And a sign-in that came back with less
   than was asked for says so, instead of "connected". */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { offerOnPage } from '../lib/offer.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;
await offerOnPage(page, 'gmail,google-calendar,google-drive,outlook-and-hotmail');

section('B23-19: a calendar-only Google connection is not a connected Gmail or Drive');
{
  const r = await page.evaluate(() => {
    _connState.data = { items: [{ id: 'google:x', provider: 'google', scopes: ['calendar.read'], unattended: true }], providers: [] };
    const box = document.createElement('div');
    box.innerHTML = _integrationsCatalogHTML({});
    const row = (name) => [...box.querySelectorAll('.int-card')].find(c => (c.querySelector('.int-name') || {}).textContent === name);
    const state = (name) => { const c = row(name); return c ? { ok: !!c.querySelector('.int-ok'), btn: [...c.querySelectorAll('button')].map(b => b.textContent).join('|') } : null; };
    return { cal: state('Google Calendar'), gmail: state('Gmail'), drive: state('Google Drive'), outlook: state('Outlook and Hotmail') };
  });
  /* Build 26 audit A001, A012: a granted row is managed in Connected accounts
     and not offered again; a row whose permission was not granted says
     Connect, the one label, and its panel asks for that permission. */
  ok(r.cal === null, 'Google Calendar, which was granted, is not offered again', r.cal);
  ok(r.gmail && !r.gmail.ok && r.gmail.btn === 'Connect', 'Gmail is not shown as connected; it offers Connect', r.gmail);
  ok(r.drive && !r.drive.ok && r.drive.btn === 'Connect', 'nor is Drive', r.drive);
  ok(r.outlook && !r.outlook.ok && r.outlook.btn === 'Connect', 'a provider not connected at all still says Connect', r.outlook);
}

section('B23-18: a sign-in that came back with less than was asked for says so');
{
  const r = await page.evaluate(async () => {
    const real = AMV_API.connectFinish; let sent = null;
    AMV_API.connectFinish = async (code, state, scope) => { sent = { code, state, scope }; return { ok: true, name: 'Google', scopes: ['mail.read'], missing: ['mail.send'], unattended: true }; };
    const seen = []; const realToast = window.toast; window.toast = (m) => { seen.push(String(m)); };
    try { await _connectFinish('c', 'c_s', 'read'); } finally { AMV_API.connectFinish = real; window.toast = realToast; }
    return { seen, sent };
  });
  ok(r.seen.some(m => /^Google is connected, but not everything AMV asked for was allowed/.test(m)), 'the notice says connected, and that not everything was allowed', r.seen);
  ok(!r.seen.some(m => /Jobs using it now run with AMV closed/.test(m)), 'and does not claim everything works', r.seen);
  ok(r.sent && r.sent.scope === 'read', 'what the provider said on the way back is passed to the server, which decides', r.sent);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-row-is-ready-only-for-what-was-granted') > 0) process.exitCode = 1;
done();
