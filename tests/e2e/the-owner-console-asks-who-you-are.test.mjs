/* THE OWNER CONSOLE ASKS WHO YOU ARE, NOT FOR A SECRET (Build 24 audit A72).

   The console's prompt asked for the Worker's ADMIN_TOKEN. It now asks the
   owner to confirm it is them - password or authenticator code - gets a
   30-minute operator session from the server, and loads the figures with
   it. The token is still there, behind a link, for emergencies. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;
await page.evaluate(() => { S.user = { name: 'Owner', email: OWNER_EMAIL, ini: 'O', provider: 'email' }; store('amv_user', S.user); saveStr('amv_api_base', 'https://api.amv.test'); });
const open = (answer) => page.evaluate(async (answer) => {
  window.__asked = []; window.__stats = [];
  AMV_API._fetch = async (path, init) => { window.__asked.push({ path, body: JSON.parse(init.body) }); return new Response(JSON.stringify(answer), { status: answer.token ? 200 : 403 }); };
  window.fetchDeadline = async (url, init) => { window.__stats.push({ url, auth: init.headers.Authorization }); return new Response(JSON.stringify({ users: { total: 3, paying: 1 }, revenue: { estMRR: 20, estARR: 240 }, margin: { estMonthlyCost: 4 }, generatedAt: Date.now() }), { status: 200 }); };
  _clearAdminToken(); S._admStats = null; S._admStatsError = '';
  await _loadAdmin(); S.tab = 'admin'; S._adminTab = 'overview'; renderAdminView(); await new Promise(r => setTimeout(r, 100));
  return { prompt: (document.querySelector('.adm-tokmsg') || {}).textContent || '', pw: !!document.getElementById('adm-pw'), tokVisible: !!(document.getElementById('adm-tok') || {}).offsetParent };
}, answer);
section('The prompt');
{
  const r = await open({ ok: true, token: 'amvop_' + 'k'.repeat(43), role: 'owner' });
  ok(/Confirm it is you/.test(r.prompt) && r.pw && !r.tokVisible, 'it asks you to confirm it is you, and the token field is tucked away', r);
  await page.fill('#adm-pw', 'correct horse battery staple'); await page.click('#adm-pw-go'); await page.waitForTimeout(200);
  const s = await page.evaluate(() => ({ asked: window.__asked, stats: window.__stats }));
  ok(s.asked[0] && s.asked[0].path === '/v1/admin/session' && s.asked[0].body.proof.password === 'correct horse battery staple', 'the password goes to the session route as proof', s.asked);
  ok(s.stats[0] && /\/v1\/admin\/stats$/.test(s.stats[0].url) && /^Bearer amvop_/.test(s.stats[0].auth), 'and the figures are loaded with the operator session, not a pasted secret', s.stats);
}
section('An authenticator code, and a refusal');
{
  await open({ error: 'That did not confirm it is you. Nothing was changed.', code: 'stepup_failed' });
  await page.fill('#adm-pw', '123456'); await page.click('#adm-pw-go'); await page.waitForTimeout(200);
  const s = await page.evaluate(() => ({ asked: window.__asked, msg: (document.querySelector('.adm-tokmsg') || {}).textContent, stats: window.__stats.length }));
  ok(s.asked[0].body.proof.totp === '123456', 'six digits are sent as an authenticator code', s.asked[0].body);
  ok(/did not confirm it is you/.test(s.msg) && s.stats === 0, 'a refusal is said, and nothing is loaded', s);
}
section('Signing out ends the session on the server, not only in the tab');
{
  const s = await page.evaluate(async () => {
    const sent = []; const real = window.fetch;
    window.fetch = async (url, init) => { sent.push({ url: String(url), method: init && init.method, auth: init && init.headers && init.headers.Authorization }); return new Response('{"ok":true}', { status: 200 }); };
    _setAdminToken('amvop_' + 'a'.repeat(43)); _clearAdminToken();
    const glass = sent.length; _setAdminToken('break-glass-token-value'); _clearAdminToken();
    await new Promise(r => setTimeout(r, 20)); window.fetch = real;
    return { sent, glass, held: _adminToken() };
  });
  ok(s.sent[0] && /\/v1\/admin\/session\/end$/.test(s.sent[0].url) && s.sent[0].method === 'POST' && s.sent[0].auth === 'Bearer amvop_' + 'a'.repeat(43), 'an operator session is ended at the server when it is dropped', s.sent);
  ok(s.sent.length === 1 && s.held === '', 'the break-glass token is simply forgotten - it is not a session to end', s);
}
ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
report();
await app.close();
done();
