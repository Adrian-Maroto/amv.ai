/* AN INVITATION ASKS BEFORE JOINING (owner, Dec 11: "invitation accept /
   decline"). An invite link used to join the moment the page opened. With the
   server stood in for:
     · opening an invitation joins nothing; it asks, naming the team, the
       role, and what teammates will and will not see;
     · closing the question decides nothing, and it is asked again later;
     · Decline tells the server and says so; Accept joins and opens the team;
     · the address loses its invite once read, so a reload does not re-ask. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Ana', email: 'ana@x.com', ini: 'A' } });
const { page, errors } = app;
await page.evaluate(() => {
  document.getElementById('cookie-consent-banner')?.remove();
  window.__calls = []; window.__toasts = [];
  const t0 = window.toast; window.toast = (m, k) => { window.__toasts.push(String(m)); try { t0(m, k); } catch (e) {} };
  AMVTeam.enabled = () => true;
  AMVTeam.join = async (t) => { window.__calls.push('join:' + t); return { name: 'Acme' }; };
  AMVTeam.get = async () => null;
  AMV_API._fetch = async (path, init) => {
    window.__calls.push(path + ':' + JSON.parse(init.body || '{}').token);
    const J = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (path === '/team/invite/peek') return J({ ok: true, team: { name: 'Acme' }, role: 'admin', already: false });
    if (path === '/team/invite/decline') return J({ ok: true });
    return J({});
  };
  history.replaceState(null, '', location.pathname + '?invite=tok1' + location.hash);
  _checkTeamInvite();
});
await page.waitForSelector('#ti-t', { timeout: 8000 });

section('Opening an invitation asks; it does not join');
{
  const r = await page.evaluate(() => ({ title: document.getElementById('ti-t').textContent, sub: document.querySelector('.ti-ob .ob-sub').textContent,
    calls: window.__calls.slice(), url: location.search, focus: document.activeElement && document.activeElement.id,
    btns: [...document.querySelectorAll('.ti-ob .ghp-acts button')].map(b => b.textContent) }));
  ok(r.title === 'Join Acme?', 'it names the team', r.title);
  ok(/invited as an admin/.test(r.sub) && /never your chats/.test(r.sub), 'the role, and what teammates will never see', r.sub);
  ok(JSON.stringify(r.btns) === JSON.stringify(['Decline', 'Accept']) && r.focus === 'ti-yes', 'Decline and Accept, with Accept ready', r);
  ok(!r.calls.some(c => c.startsWith('join:')), 'nothing has joined', r.calls);
  ok(!/invite=/.test(r.url), 'and the address no longer carries the invitation', r.url);
}

section('Closing it decides nothing; it asks again later');
{
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  const r = await page.evaluate(() => ({ open: !!document.getElementById('ti-t'), pending: loadStr('amv_pending_invite'), joined: window.__calls.some(c => c.startsWith('join:')), declined: window.__calls.some(c => c.startsWith('/team/invite/decline')) }));
  ok(!r.open && r.pending === 'tok1' && !r.joined && !r.declined, 'closed, kept for next time, neither joined nor declined', r);
}

section('Accept is there only when it would work');
{
  const ask = (more) => page.evaluate(async (more) => {
    const f0 = AMV_API._fetch; AMV_API._fetch = async (path, init) => path === '/team/invite/peek' ? new Response(JSON.stringify(Object.assign({ ok: true, team: { name: 'Acme' }, role: 'member', already: false }, more)), { status: 200 }) : f0(path, init);
    window._teamInviteAsk('tokx'); for (let i = 0; i < 60 && !document.getElementById('ti-t'); i++) await new Promise(r => setTimeout(r, 50));
    const out = { why: (document.getElementById('ti-why') || {}).textContent, btns: [...document.querySelectorAll('.ti-ob .ghp-acts button')].filter(b => b.offsetParent).map(b => b.textContent) };
    document.querySelector('.ti-ob .oc').click(); await new Promise(r => setTimeout(r, 100)); AMV_API._fetch = f0; return Object.assign(out, { kept: loadStr('amv_pending_invite'), open: !!document.getElementById('ti-t') }); }, more);
  const away = await ask({ refusal: { code: 'in_other_team', error: 'You are already in another team. Leave it first, then use this link again.' } });
  ok(away.why === 'You are already in another team. Leave it first, then use this link again.' && away.btns.join() === 'Decline' && away.kept === 'tokx' && !away.open, 'in another team: it says so, and the invitation goes on waiting', away);
  const full = await ask({ full: true }); ok(full.why === 'Every seat in this team is taken. Ask its owner to add one.' && full.btns.join() === 'Decline', 'no seat left: it says so', full);
  const yes = await ask({ full: false, refusal: null }); ok(!yes.why && yes.btns.join() === 'Decline,Accept', 'and otherwise both', yes);
  await page.evaluate(() => saveStr('amv_pending_invite', 'tok1'));
}

section('Decline tells the server and says so');
{
  await page.evaluate(() => _checkTeamInvite());
  await page.waitForSelector('#ti-no', { timeout: 5000 });
  await page.click('#ti-no');
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ open: !!document.getElementById('ti-t'), calls: window.__calls.slice(), toasts: window.__toasts.slice(), pending: loadStr('amv_pending_invite') }));
  ok(r.calls.includes('/team/invite/decline:tok1') && !r.calls.some(c => c.startsWith('join:')), 'the server is told it was declined, and nothing joined', r.calls);
  ok(!r.open && r.toasts.some(t => t === 'You declined the invitation to Acme.') && !r.pending, 'the question closes, it says so, and nothing is left to ask', r);
}

section('Accept joins, congratulates, and names the plan the server confirmed');
{
  await page.evaluate(() => {
    saveStr('amv_pending_invite', 'tok2');
    try { Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true }); Object.defineProperty(AMV_API, 'hasSession', { configurable: true, get: () => true }); } catch (e) {}
    const f0 = AMV_API._fetch;
    AMV_API._fetch = async (path, init) => path === '/v1/entitlement'
      ? new Response(JSON.stringify({ ok: true, entitlement: window.__ent }), { status: 200 }) : f0(path, init);
    window.__ent = { plan: 'elite', via: 'team', own: 'free' };
    _checkTeamInvite();
  });
  await page.waitForSelector('#ti-yes', { timeout: 5000 });
  await page.click('#ti-yes');
  await page.waitForSelector('#ti-go', { timeout: 5000 });
  const r = await page.evaluate(() => ({ calls: window.__calls.slice(), h: document.getElementById('ti-t').textContent, p: document.querySelector('.ti-ob .ob-sub').textContent }));
  ok(r.calls.includes('join:tok2'), 'joined', r.calls);
  ok(r.h === 'Welcome to Acme' && /Congratulations - you are in\. Your account is now on Elite, through the team\.$/.test(r.p), 'congratulations, with the plan the server now has', r);
  await page.click('#ti-go');
  ok(await page.evaluate(() => S.tab === 'chat' && !document.getElementById('ti-t')), 'Go to AMV closes it and opens AMV');
  /* Whoever had a plan of their own goes on paying for it, and it is not used
     while they have the seat (Dec 22). It is said the moment that starts. */
  await page.evaluate(() => { window.__ent = { plan: 'team', via: 'team', own: 'pro' }; saveStr('amv_pending_invite', 'tok3'); _checkTeamInvite(); });
  await page.waitForSelector('#ti-yes', { timeout: 5000 }); await page.click('#ti-yes'); await page.waitForSelector('#ti-go', { timeout: 5000 });
  const own = await page.evaluate(() => document.querySelector('.ti-ob .ob-sub').textContent);
  ok(/now on Team, through the team\. You also pay for Pro yourself, but it is not used while you have this plan\. You can cancel it in Billing\.$/.test(own), 'somebody who pays for a plan of their own is told it is not used now', own);
  await page.click('#ti-go');
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('an-invitation-asks-before-joining') > 0) process.exitCode = 1;
done();
