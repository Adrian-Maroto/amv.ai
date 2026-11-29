/* WHICH EMAILS COME - THE SWITCHES (Nov 29 2026).

   Settings > Account > Notifications, through the real page and the real
   Worker (89-mail-prefs.js has the server's half): the optional kinds are
   listed and on by default; switching one off is saved on the server - where
   the unsubscribe link in an email writes too - and reads back after the
   pane is drawn again; and security mail is said to always come. */
import { bootLive, makeEnv, makeOutbound } from '../lib/live-backend.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const vals = new Map();
const env = makeEnv({
  APP_URL: 'http://localhost:9273',
  AMV_COUNTER: withAuthOps({ idFromName: n => n, get: n => ({ async fetch(_u, init) {
    const b = JSON.parse(init.body); const cur = vals.get(n) || 0; const r = o => new Response(JSON.stringify(o));
    if (b.op === 'claim') { if (vals.get(n)) return r({ claimed: false }); vals.set(n, 1); return r({ claimed: true, owner: n }); }
    if (b.op === 'release') { vals.delete(n); return r({ ok: true }); }
    if (b.op === 'incr') { vals.set(n, cur + (b.amount || 0)); return r({ value: vals.get(n) }); }
    return r({ allowed: true, value: cur });
  } }) }),
});
const L = await bootLive({ env, outbound: makeOutbound(), port: 9273 });
const { page } = L;
await page.setViewportSize({ width: 390, height: 844 });
await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());
await page.evaluate(async () => {
  openAuth('signup'); await __amvAuthOpen();
  const type = (s, v) => { const el = document.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  document.getElementById('a-use-pw')?.click();
  type('#a-name', 'Noor'); type('#a-email', 'noor@example.com'); type('#a-pass', 'A-real-Passw0rd-long!');
  document.getElementById('auth-submit').click(); await __amvSignedIn();
});
const openAccount = async () => {
  await page.evaluate(() => { setTab('settings'); S.settingsPane = 'account'; renderSetPane(); });
  await page.waitForSelector('#acct-mail-kinds input[data-mail-kind]', { timeout: 20000 });
  return page.evaluate(() => [...document.querySelectorAll('#acct-mail-kinds input[data-mail-kind]')].map(i => [i.getAttribute('data-mail-kind'), i.checked, i.getAttribute('aria-label')]));
};

section('The optional kinds are listed, on, each with a name');
{
  const rows = await openAccount();
  ok(rows.map(r => r[0]).join() === 'auto,message,task,waitlist' && rows.every(r => r[1] && r[2]), 'four switches, on, labelled', rows);
  const note = await page.evaluate(() => document.getElementById('acct-mail-kinds').parentElement.textContent);
  ok(/security always come/.test(note), 'and it says security mail always comes');
  const box = await page.evaluate(() => { const r = document.querySelector('#acct-mail-kinds .sw').getBoundingClientRect(); return { w: r.width, h: r.height, over: document.documentElement.scrollWidth > innerWidth }; });
  ok(!box.over, 'on a phone, nothing pushes the page sideways', box);
  if (process.env.AMV_SHOT) { await page.locator('#acct-mail-kinds').scrollIntoViewIfNeeded(); await page.screenshot({ path: process.env.AMV_SHOT }).catch(() => {}); }
}

section('Switched off here, kept on the server, and read back');
{
  const sw = page.locator('#acct-mail-kinds label.sw').nth(1);
  await sw.scrollIntoViewIfNeeded();
  await sw.click();
  await page.waitForTimeout(800);
  ok(await page.evaluate(() => document.querySelector('#acct-mail-kinds input[data-mail-kind="message"]').checked === false), 'the switch moves when pressed');
  const rows = await openAccount();
  ok(rows.find(r => r[0] === 'message')[1] === false && rows.find(r => r[0] === 'auto')[1] === true, 'drawn again, messages are off and the rest still on', rows);
}

ok(L.errors.length === 0, 'no page errors', L.errors.slice(0, 3));
await L.close();
report();
done();
