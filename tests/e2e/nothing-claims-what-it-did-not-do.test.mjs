/* FOUR MORE CONTROLS THAT REPORTED AN OUTCOME THEY NEVER CHECKED.

   The autonomy kill switch was fixed once already. Sweeping the same question
   across the rest of the client - "does anything await a request and then claim
   a result without reading the answer" - found four more, and the worst two are
   the ones nobody would think to test.

   1. PASSWORD RESET in Settings said "check your inbox" every single time. The
      caller wrote `if (ok)` against a RESULT OBJECT that is truthy in all four
      of its branches - including the catch and the no-backend one - so
      somebody waits for an email that was never sent. It runs the code flow
      now, and each outcome is still told apart below.

   2. THE PLATFORM KILL SWITCH threw its answer away. A rejected admin token
      resolved like a success: no message, and the button repainted in its old
      state, so the operator who had just confirmed "Pause the ENTIRE service
      for all users?" sees a screen saying the service is live and no reason to
      think that is because their instruction did not land.

   3. A SLACK WEBHOOK POST returned {posted:true} without looking. A revoked
      webhook answers 404 no_service; the agent reported the message as posted,
      to somebody who then believed their team had been told. The token branch
      beside it had always checked - only the webhook branch did not.

   4. The widget's two cost ceilings treat 0 as NO LIMIT, under labels reading
      "Max messages per day" and "Max spend per day". Typing 0 - which reads as
      "none" - removes the only per-widget limit on the owner's bill. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'A', email: 'a@x.com', ini: 'A' } });
const { page, errors } = app;

/* CHANGING THE PASSWORD FROM SETTINGS. The button there emailed a link and said
   "check your inbox" whatever happened; since Dec 22 it runs the same 6-digit
   code as "Forgot password?", inside AMV, and says which of these it was.

   Answers /auth/reset/code however the case needs. `calls` proves the stub was
   reached - without that a request escaping to a hostname that does not resolve
   fails too, and a failure is one of the outcomes under test. */
async function changeWith(answer) {
  return page.evaluate(async (a) => {
    const calls = [], realFetch = window.fetch, realBase = AMV_API.base, realTok = AMV_API.token;
    if (a.offline) { AMV_API.base = ''; AMV_API.token = ''; }
    else { AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't'; }
    window.fetch = async (u, o) => {
      if (!String(u).includes('/auth/')) return realFetch(u, o);
      calls.push({ path: String(u).replace(/^.*(\/auth\/)/, '$1'), body: JSON.parse((o && o.body) || '{}') });
      if (a.throwIt) throw new TypeError('Failed to fetch');
      return new Response(JSON.stringify(a.body || {}), { status: a.status || 200, headers: { 'Content-Type': 'application/json' } });
    };
    S.settingsPane = 'security'; setTab('settings');
    for (let i = 0; i < 100 && !document.getElementById('reset-pw-btn'); i++) await new Promise(r => setTimeout(r, 50));
    document.getElementById('reset-pw-btn').click();
    /* Settled: on the code step, or on the first step with its button back and a reason. */
    for (let i = 0; i < 100; i++) {
      await new Promise(r => setTimeout(r, 50));
      const b = document.getElementById('fp-send'), m = document.getElementById('fp-msg');
      if (document.getElementById('fp-code') || (b && !b.disabled && m && m.textContent)) break;
    }
    const box = document.querySelector('.fp-modal');
    const out = { calls, code: !!document.getElementById('fp-code'), text: box ? box.textContent.replace(/\s+/g, ' ') : '', msg: (document.getElementById('fp-msg') || {}).textContent || '',
      canRetry: !!document.getElementById('fp-send') && !document.getElementById('fp-send').disabled,
      otherAddress: !!document.getElementById('fp-email') || !!document.getElementById('fp-back') };
    document.getElementById('fp-x')?.click();
    await new Promise(r => setTimeout(r, 150));
    out.closedToSignIn = !!document.getElementById('auth-submit'); out.tab = S.tab;
    window.fetch = realFetch; AMV_API.base = realBase; AMV_API.token = realTok;
    return out;
  }, answer);
}

section('A code that really was sent asks for it');
{
  const r = await changeWith({ body: { ok: true, emailConfigured: true } });
  ok(r.calls.length === 1 && r.calls[0].path === '/auth/reset/code' && r.calls[0].body.email === 'a@x.com', 'one press asks the server, for the address signed in', r.calls);
  ok(r.code && /a@x\.com/.test(r.text), 'the next thing on screen is the box for the code, naming where it went', r.text.slice(0, 160));
  ok(!r.otherAddress, 'and no other address is offered - it is their own password', r.otherAddress);
  ok(!r.closedToSignIn && /settings/.test(r.tab), 'closing it goes back to Settings, not to a sign-in form', [r.closedToSignIn, r.tab]);
}

section('One that was NOT sent does not say it was');
{
  const none = await changeWith({ body: { ok: true, emailConfigured: false } });
  ok(!none.code && /not set up here yet/i.test(none.msg), 'with no email service it says so, and asks for no code', none.msg);
  const down = await changeWith({ body: { ok: true, emailConfigured: true, unavailable: true } });
  ok(!down.code && /could not email your code/i.test(down.msg) && down.canRetry, 'a mail service that is down is said, with the button back', down.msg);
}

section('A refused request, a dropped connection and no server are failures');
{
  const no = await changeWith({ status: 429, body: { error: 'You are doing that too fast. Give it a moment.', code: 'rate_limited' } });
  ok(!no.code && /too fast/i.test(no.msg) && no.canRetry, 'a refusal carries its reason', no.msg);
  const cut = await changeWith({ throwIt: true });
  ok(!cut.code && cut.msg.length > 10 && cut.canRetry, 'a dropped connection claims nothing', cut.msg);
  const off = await changeWith({ offline: true });
  ok(!off.code && off.calls.length === 0 && /not connected to its server/i.test(off.msg), 'and with no server it says nothing was changed', off.msg);
}

section('The code is answered with a new password, and the person stays signed in, where they were');
{
  const r = await page.evaluate(async () => {
    const realFetch = window.fetch, realBase = AMV_API.base, realTok = AMV_API.token, calls = [], said = [];
    const realToast = window.toast; window.toast = (m) => said.push(String(m));
    AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 'old';
    const reply = { '/auth/reset/code': { ok: true, emailConfigured: true }, '/auth/reset/verify': { ok: true, token: 'tk', min: 15 },
      '/auth/reset/confirm': { ok: true, sessionsRevoked: true }, '/auth/login': { token: 'new', refreshToken: 'r2', email: 'a@x.com', name: 'A' } };
    window.fetch = async (u, o) => { const p = String(u).replace(/^.*(\/auth\/)/, '$1');
      if (!(p in reply)) return String(u).includes('amv-stub') ? new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } }) : realFetch(u, o);
      calls.push(p); return new Response(JSON.stringify(reply[p]), { status: 200, headers: { 'Content-Type': 'application/json' } }); };
    const until = async (f) => { for (let i = 0; i < 120 && !f(); i++) await new Promise(r => setTimeout(r, 50)); return !!f(); };
    S.settingsPane = 'security'; setTab('settings'); await until(() => document.getElementById('reset-pw-btn'));
    document.getElementById('reset-pw-btn').click(); await until(() => document.getElementById('fp-code'));
    const ci = document.getElementById('fp-code'); ci.value = '123456'; ci.dispatchEvent(new Event('input'));
    await until(() => document.getElementById('fp-pw'));
    document.getElementById('fp-pw').value = document.getElementById('fp-pw2').value = 'a long phrase to remember';
    document.getElementById('fp-save').click(); await until(() => said.length);
    const out = { calls, said, tab: S.tab, user: S.user && S.user.email, token: AMV_API.token, open: !!document.querySelector('.fp-modal') };
    window.fetch = realFetch; window.toast = realToast; AMV_API.base = realBase; AMV_API.token = realTok;
    return out;
  });
  ok(r.calls.join() === '/auth/reset/code,/auth/reset/verify,/auth/reset/confirm,/auth/login', 'the four steps, once each', r.calls);
  ok(/Password updated/.test(r.said[0] || '') && !r.open, 'it says the password is changed, and the window closes', r.said);
  ok(/settings/.test(r.tab) && r.user === 'a@x.com', 'they are still in Settings, still themselves', [r.tab, r.user]);
}

section('A Slack post that Slack refuses is not "posted"');
{
  /* Slack answers most refusals with HTTP 200 and {ok:false}. The post is an
     action on the server now, which reads ok out of Slack's body and refuses
     with Slack's own word for why - so the page must surface that refusal,
     and a real post comes back with the server's receipt. */
  const r = await page.evaluate(async () => {
    const real = AMV_API.connectAct;
    const realLive = Object.getOwnPropertyDescriptor(AMV_API, 'live');
    const out = { calls: [] };
    Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true });
    AMV_API.connectAct = async (...a) => { out.calls.push(a); throw new Error('Slack refused the message (channel_not_found). Nothing was posted.'); };
    try { out.refused = await INTEGRATION_ACTIONS.slack_post.run({ channel: '#nope', text: 'hello' }); }
    catch (e) { out.refusedErr = e.message; }
    try { out.noChannel = await INTEGRATION_ACTIONS.slack_post.run({ text: 'hello' }); }
    catch (e) { out.noChannelErr = e.message; }
    AMV_API.connectAct = async (...a) => { out.calls.push(a); return { ok: true, action: 'slack.post',
      result: { posted: true, ts: '1.2', channel: 'C1', link: 'https://x.slack.com/p', verified: true },
      receipt: { status: 'done', undo: { token: 't', label: 'Delete the message' } } }; };
    try { out.sent = await INTEGRATION_ACTIONS.slack_post.run({ channel: '#team', text: 'hello' }); }
    catch (e) { out.sentErr = e.message; }
    AMV_API.connectAct = real; Object.defineProperty(AMV_API, 'live', realLive);
    return out;
  });
  ok(!r.refused, 'a refused post does not come back as posted', r.refused);
  ok(/channel_not_found/.test(r.refusedErr || '') && /nothing was posted/i.test(r.refusedErr || ''),
     'it throws with what Slack said', r.refusedErr);
  ok(!r.noChannel && /which Slack channel/i.test(r.noChannelErr || ''),
     'no channel named, nothing posted - there is no #general default', r.noChannelErr);
  ok(r.calls.length === 2, 'the unnamed-channel post never reached the server', r.calls.length);
  ok(r.calls[0] && r.calls[0][0] === 'slack.post' && r.calls[0][1].channel === '#nope',
     'it goes through the server as AMV\'s own Slack action', r.calls[0]);
  ok(r.sent && r.sent.posted === true && r.sent.ts === '1.2' && /undo/.test(r.sent.undo || ''), 'while a real post still reports posted, with its way back', r.sent);
}

section('The widget says that 0 means no limit');
{
  const r = await page.evaluate(async () => {
    await _widgetFormLoad();
    const src = String(window._paintWidgetForm);
    return { hint: /0 = no limit/.test(src), warn: /wg-capwarn/.test(src) };
  });
  ok(r.hint, 'the label says it, next to the field', r.hint);
  ok(r.warn, 'and there is a live warning when it is set that way', r.warn);
}

section('An unfinished sign-in does not send you to approve it');
{
  /* Every provider here redirects to /oauth/<id>, and NOTHING answers any of
     them any more. Google used to be the exception - it had a client-side
     exchange waiting - and that flow is retired: Google is started through
     Connected accounts now, where the whole handshake happens on the server.

     So _OAUTH_COMPLETABLE is EMPTY, and that is the correct value rather than a
     gap. Sending somebody to approve real scopes on their GitHub or Notion
     account and then dropping them on a page that cannot receive the code
     leaves them having granted access AMV never gets, with no reason to think
     they need to revoke it. Empty means nobody can be sent anywhere that cannot
     receive them. */
  const r = await page.evaluate(() => {
    /* The server's answer for this screen, seeded, because _connOwnsProvider
       reads it. Without this the list is empty, Google reads as unowned, and
       the assertion below tests the degraded "could not reach the list" path
       instead of the ordinary one - a test measuring the wrong branch. */
    _connState.data = { configured: true, items: [],
      providers: [{ id: 'google', name: 'Google', ready: true, scopes: ['mail.read'] }] };
    return {
      completable: [..._OAUTH_COMPLETABLE],
      offered: Object.keys(INTEGRATION_META).filter(k => INTEGRATION_META[k].oauth),
      ownedByFramework: Object.keys(INTEGRATION_META).filter(k =>
        typeof _connOwnsProvider === 'function' && _connOwnsProvider(k)),
    };
  });
  ok(r.ownedByFramework.includes('google'),
     'Google is owned by the connected-accounts framework, not started from here', r.ownedByFramework);
  ok(r.completable.length === 0,
     'nothing is completable from this page - the server owns every live handshake', r.completable);
  const dead = r.offered.filter(k => !r.completable.includes(k) && !r.ownedByFramework.includes(k));
  ok(dead.length > 0, 'and the providers still started from here are known not to be', dead);

  const said = await page.evaluate(async (dead) => {
    const out = [];
    const realToast = window.toast, realOpen = window.open;
    let opened = 0;
    window.open = () => { opened++; return null; };
    window.toast = (m) => out.push(String(m));
    for (const id of dead) {
      saveStr(INTEGRATION_META[id].oauth, 'a-real-client-id');
      await connectIntegration(id);
    }
    window.toast = realToast; window.open = realOpen;
    return { out, opened };
  }, dead);
  ok(said.opened === 0, 'no approval window is opened for any of them', said.opened);
  ok(said.out.every(m => /not finished|cannot be connected here yet|access for nothing|isn’t connected/i.test(m)),
     'and each one says why', said.out.slice(0, 2));
}

section('No JavaScript errors');
ok(errors.length === 0, 'zero uncaught page errors', errors.slice(0, 3));

await app.close();
if (report('nothing-claims-what-it-did-not-do') > 0) process.exitCode = 1;
done();
