/* WHAT YOU CONNECTED ON ANOTHER DAY IS STILL THERE, AND ONLY FOR YOU (Dec 23).

   A Telegram bot and a mailbox opened with an app password are held by the server. After
   a reload nothing asked it: Connections listed neither, so there was no way to see one or
   let it go, and every job that reads mail asked for a mailbox it already had. And after a
   sign-out they stayed in the page, for whoever signed in next.

   Telegram tells you a job finished; it is not an account AMV signs in to, so it is set up
   in Settings, Notifications (Build 26 audit A007). Text messages left AMV on Dec 23. */
import { bootLive, makeEnv, makeOutbound, liveDB } from '../lib/live-backend.mjs';
import { toNewPage } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const env = makeEnv({ MAIL_CRED_KEY: 'suite-only-7Qm2xV9cRt4LpZ8w' });
const L = await bootLive({ env, outbound: makeOutbound().on(/api\.telegram\.org\/bot[^/]+\/getMe/, () => ({ ok: true, result: { username: 'nora_bot' } })) });
const p = L.page, DB = await liveDB();
const text = (sel) => p.evaluate((s) => (document.querySelector(s) || {}).innerText || '', sel);
const until = (fn, arg) => p.waitForFunction(fn, arg, { timeout: 15000 }).then(() => true, () => false);
const signUp = async (email) => {
  await p.evaluate(async () => { openAuth('signup'); await __amvAuthOpen(); });
  await p.evaluate(async (email) => { const t = (s, v) => { const e = document.querySelector(s); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
    const pw = [...document.querySelectorAll('#auth-bg button, #auth-bg a')].find(b => /password instead/i.test(b.textContent)); if (pw) pw.click(); await new Promise(r => setTimeout(r, 200));
    t('#a-name', 'N'); t('#a-email', email); t('#a-pass', 'A-real-Passw0rd!'); document.getElementById('auth-submit').click(); await __amvSignedIn(); }, email);
};
await signUp('n@example.com');

section('Set up in Settings, where it says which bot and lets it go');
{
  await p.evaluate(() => goSettings('account'));
  ok(await until(() => !!document.querySelector('#acct-tg [data-dact="openTelegramConnect"]')), 'Notifications offers Telegram, once the server has said there is none yet');
  const pane = await text('#set-pane');
  ok(!/text message|\bSMS\b/i.test(pane), 'and nothing about text messages', pane.slice(0, 200));
  await p.click('#acct-tg [data-dact="openTelegramConnect"]');
  ok(await until(() => /Connect your bot/.test((document.getElementById('ovr') || {}).textContent || '')), 'Set up opens Telegram’s own setup');
  await p.fill('#tg-tok', '123456789:AAabcdefghijklmnopqrstuvwxyz0123456'); await p.fill('#tg-chat', '87654321'); await p.click('#tg-go');
  ok(await until(() => /@nora_bot/.test((document.getElementById('acct-tg') || {}).textContent || '') && !!document.querySelector('#acct-tg [data-dact="disconnectTelegram"]')), 'connected, the row names the bot and offers Disconnect', await text('#acct-tg'));
}

await DB.put(env, 'mailcfg', 'n@example.com', { provider: 'icloud', address: 'nora@icloud.com', imap: 'imap.mail.me.com', smtp: 'smtp.mail.me.com', secret: 'x', connectedAt: Date.now(), lastOkAt: Date.now() });
await DB.put(env, 'ent', 'n@example.com', { plan: 'pro', updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' });

section('Another day: the page is opened again');
{
  await p.reload({ waitUntil: 'load' }); await p.evaluate(() => goSettings('account'));
  const first = await p.evaluate(() => { const r = document.getElementById('acct-tg'); return r ? { ask: !!r.querySelector('[data-dact="openTelegramConnect"]'), wait: !!r.querySelector('.wait') } : null; });
  ok(!!first && !first.ask, 'the row never offers to set up a bot that is there', first);
  ok(await until(() => /@nora_bot/.test((document.getElementById('acct-tg') || {}).textContent || '')), 'it says which bot, asked of the server', await text('#acct-tg'));

  await p.reload({ waitUntil: 'load' }); await p.evaluate(() => setTab('integrations'));
  ok(await until(() => /nora@icloud\.com/.test((document.getElementById('conn-body') || {}).innerText || '') && /@nora_bot/.test(document.getElementById('conn-body').innerText)), 'Connections lists the mailbox and the bot', (await text('#conn-body')).slice(0, 200));
  const away = await p.evaluate(() => [...document.querySelectorAll('#conn-body [data-dact]')].map(b => b.dataset.dact).filter(a => /^disconnect/.test(a)).sort());
  ok(away.join() === 'disconnectMail,disconnectTelegram', 'each with its own way out', away);
  const n = L.hit(/\/v1\/(mail|telegram)\/status/).length;
  await p.evaluate(() => { setTab('chat'); setTab('integrations'); }); await p.waitForTimeout(500);
  ok(L.hit(/\/v1\/(mail|telegram)\/status/).length === n, 'and it is asked once, not at every opening', [n, L.hit(/\/v1\/(mail|telegram)\/status/).length]);

  await p.reload({ waitUntil: 'load' }); await p.evaluate(async () => { setTab('crew'); await __amvCards(); });
  ok(await until(() => _cwConnHas('mail.read')), 'and a job that reads mail knows there is a mailbox');
  const asks = await p.evaluate(() => _cjList().filter(j => /^\s*Email\s*$/.test(j.needs || '')).slice(0, 5).map(j => _cwMissingNeeds(j).length));
  ok(asks.length > 0 && asks.every(x => x === 0), 'so none of them asks to connect one', asks);
}

section('A server that does not answer is not “nothing is connected”');
{
  await p.evaluate(async () => { const f = AMV_API._fetch; AMV_API._fetch = async () => new Response('{"error":"busy"}', { status: 503 }); await _refreshIntegrationsUI(); await new Promise(r => setTimeout(r, 200)); AMV_API._fetch = f; });
  const r = await p.evaluate(() => _connOthers().map(o => o.account));
  ok(r.includes('nora@icloud.com') && r.includes('@nora_bot'), 'what was known stays', r);
}

section('Signed out, and somebody else signs in on the same page');
{
  await p.evaluate(() => { MCP.remote['app-notion'] = { slug: 'notion', name: 'Notion', tools: [], at: Date.now() }; _RMCP.apps.notion = { slug: 'notion', name: 'Notion', connected: true }; });
  const gone = await toNewPage(p, () => { signOut(); return { others: _connOthers().map(o => o.name + ' ' + (o.account || '')), tools: Object.keys(MCP.remote), items: _connState.data }; });
  ok(!gone.others.length && !gone.tools.length && !gone.items, 'at once nothing of what was connected is left', gone);
  await signUp('m@example.com');
  await p.evaluate(() => setTab('integrations')); await p.waitForTimeout(1200);
  const page = await text('#vc');
  ok(page.length > 200 && !/nora/i.test(page), 'and the next person’s Connections never shows it', page.slice(0, 160));
}

section('Asked to text somebody, AMV says it does not');
{
  const said = await p.evaluate(() => taskRequirementMessage(analyzeTaskIntent('text me when the train is late')));
  ok(/does not send text messages/.test(said) && /email you/.test(said) && !/API|credentials/.test(said), 'and says what it does instead', said);
}

ok(L.errors.length === 0, 'no page errors', L.errors.slice(0, 3));
await L.close();
if (report('telegram-lives-in-notifications') > 0) process.exitCode = 1;
done();
