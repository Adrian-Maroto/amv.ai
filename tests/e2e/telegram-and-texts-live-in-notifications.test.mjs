/* TELEGRAM AND TEXT MESSAGES LIVE IN NOTIFICATIONS (Build 26 audit A007).

   They tell you a job finished; they are not accounts AMV signs in to, so they
   left Connections. Taking them off that screen must not take them away:
   Settings - Account - Notifications offers both, each opening its own setup,
   for a signed-in account on a deployment with a server. */
import { bootLive } from '../lib/live-backend.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const L = await bootLive({ port: 9262 });
const p = L.page;
await p.evaluate(async () => { openAuth('signup'); await __amvAuthOpen(); });
await p.evaluate(async () => { const t = (s, v) => { const e = document.querySelector(s); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
  const pw = [...document.querySelectorAll('#auth-bg button, #auth-bg a')].find(b => /password instead/i.test(b.textContent)); if (pw) pw.click(); await new Promise(r => setTimeout(r, 200));
  t('#a-name', 'N'); t('#a-email', 'n@example.com'); t('#a-pass', 'A-real-Passw0rd!'); document.getElementById('auth-submit').click(); await __amvSignedIn(); });

section('Settings offers both, and Connections offers neither');
{
  await p.evaluate(() => goSettings('account')); await p.waitForTimeout(1500);
  const r = await p.evaluate(() => ({ tg: !!document.querySelector('[data-dact="openTelegramConnect"]'), sms: !!document.querySelector('[data-dact="connectSms"]') }));
  ok(r.tg && r.sms, 'Notifications has Telegram and Text messages', r);
  await p.click('[data-dact="openTelegramConnect"]'); await p.waitForTimeout(800);
  const t = await p.evaluate(() => (document.getElementById('ovr') || {}).textContent || '');
  ok(/Connect your bot/.test(t), 'Set up opens Telegram’s own setup', t.slice(0, 80));
  await p.evaluate(() => { closeOvr(); setTab('integrations'); }); await p.waitForTimeout(1200);
  const c = await p.evaluate(() => document.querySelectorAll('#int-catalog [data-int-conn="telegram"], #int-catalog [data-int-conn="sms"]').length);
  ok(c === 0, 'and Connections has no Telegram or SMS card', c);
}

ok(L.errors.length === 0, 'no page errors', L.errors.slice(0, 3));
await L.close();
if (report('telegram-and-texts-live-in-notifications') > 0) process.exitCode = 1;
done();
