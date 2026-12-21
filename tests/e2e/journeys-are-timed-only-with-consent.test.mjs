/* HOW LONG THE MAIN JOURNEYS TAKE IS MEASURED ONLY WITH CONSENT (Build 26
   audit A222). The page against the real server: nothing is timed or sent until
   somebody accepts analytics, or after they turn it off again; then what goes
   is a journey, an ending and a time - no account, no cookie, nothing typed. */
import { bootLive, makeEnv, makeOutbound } from '../lib/live-backend.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const ev = (t, d) => 'event: ' + t + '\ndata: ' + JSON.stringify(d) + '\n\n';
const answer = (t) => ev('message_start', { type: 'message_start', message: { usage: { input_tokens: 12, output_tokens: 0 } } })
  + ev('content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } })
  + ev('content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: t } })
  + ev('content_block_stop', { type: 'content_block_stop', index: 0 })
  + ev('message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 9 } })
  + ev('message_stop', { type: 'message_stop' });

let delay = 0, broken = false;
const outbound = makeOutbound();
outbound.on(/model\.example/, async () => {
  if (delay) await new Promise(r => setTimeout(r, delay));
  if (broken) return new Response(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'no' } }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  return new Response(answer('Lima is the capital of Peru.'), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
});
const vals = new Map();
const env = makeEnv({
  APP_URL: 'http://localhost:9287', AMV_MODEL_KEY: 'k', MODEL_API_URL: 'https://model.example',
  AMV_COUNTER: withAuthOps({ idFromName: n => n, get: n => ({ async fetch(_u, init) {
    const b = JSON.parse(init.body || '{}'); const cur = vals.get(n) || 0; const r = (o) => new Response(JSON.stringify(o));
    if (b.op === 'claim') { if (vals.get('c:' + n)) return r({ claimed: false }); vals.set('c:' + n, 1); return r({ claimed: true, owner: n }); }
    if (b.op === 'release') { vals.delete('c:' + n); return r({ ok: true }); }
    if (b.op === 'incr') { vals.set(n, cur + Number(b.amount || 0)); return r({ value: vals.get(n) }); }
    if (b.op === 'get') return r({ value: cur });
    return r({ allowed: true, value: cur, count: 1 });
  } }) }),
});
const L = await bootLive({ env, outbound, port: 9287 });
const { page } = L;

await page.evaluate(async () => {
  openAuth('signup'); await __amvAuthOpen();
  const type = (s, v) => { const el = document.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  type('#a-name', 'Rui'); type('#a-email', 'joao@example.com'); type('#a-pass', 'A-real-Passw0rd!');
  document.getElementById('auth-submit').click(); await __amvSignedIn();
});

async function say(t) {
  await page.waitForFunction(() => S.busy === false, null, { timeout: 30000 }).catch(() => {});
  await page.evaluate(() => { try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {} });
  await page.evaluate((t) => { setTab('chat'); const box = document.getElementById('mta'); box.value = t; box.dispatchEvent(new Event('input', { bubbles: true })); sendMsg(); }, t);
  await page.waitForTimeout(500);
  await page.waitForFunction(() => S.busy === false, null, { timeout: 45000 }).catch(() => {});
  await page.waitForTimeout(400);
  return page.evaluate(() => {
    const m = (getMsgs() || []).slice(-1)[0] || {};
    const b = [...document.querySelectorAll('.mr:not(.u)')].slice(-1)[0];
    return { took: m._took, c: m.c, line: (b && b.querySelector('.msg-took') || {}).textContent || '' };
  });
}


const sent = [];
page.on('request', r => { if (/\/v1\/journey$/.test(r.url())) sent.push({ body: JSON.parse(r.postData() || '{}'), h: r.headers() }); });
const consent = (a) => page.evaluate((x) => { if (x === null) localStorage.removeItem('amv_cookie_consent'); else localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true, analytics: x })); saveStr('amv_analytics_opt_out', ''); }, a);
const timing = () => page.evaluate(() => Object.keys(sessionStorage).filter(k => k.startsWith('amv_jn_')));
const wait = async (n) => { for (let i = 0; i < 50 && sent.length < n; i++) await page.waitForTimeout(100); await page.waitForTimeout(150); };
const hand = (answer) => page.evaluate(async (a) => { S._hoPulled = null; setTab('handoff'); await new Promise(r => setTimeout(r, 300)); const was = AMV_API.createHandoff; AMV_API.createHandoff = async () => { if (a) return { ok: true, id: 'h' + Date.now() }; throw new Error('not reached'); };
  document.getElementById('ho-title').value = 'Finish the slides'; document.getElementById('ho-to').value = 'bea@example.com'; await hoSend(); AMV_API.createHandoff = was; }, answer);

section('Until somebody accepts, nothing is timed and nothing is sent');
for (const [why, a] of [['no answer yet', null], ['Essential only', false]]) {
  await consent(a); const r = await say('What is the capital of Peru?'); await hand(true); await page.waitForTimeout(400);
  ok(/Lima/.test(r.c || '') && sent.length === 0 && (await timing()).length === 0, why + ': a chat and a handoff, and not a word about them', { sent, timing: await timing() });
}

section('Accepted: a journey, an ending and a time');
{
  await consent(true);
  await say('And of Chile?'); await wait(1);
  const s = sent[0] || { body: {}, h: {} };
  ok(sent.length === 1 && s.body.j === 'output' && s.body.end === 'ok' && s.body.ms >= 0 && s.body.ms < 45000 && Object.keys(s.body).sort().join() === 'end,j,ms', 'the first words of an answer, once', sent);
  ok(!s.h.authorization && !s.h.cookie && !/joao|Chile/i.test(JSON.stringify(s)), 'with no sign-in, no cookie, no address and nothing they asked', s.h);
  broken = true; await say('And of Bolivia?'); broken = false; await wait(2);
  ok(sent.length === 2 && sent[1].body.j === 'output' && sent[1].body.end === 'fail', 'an answer that never came is a journey that failed', sent[1]);
}

section('Handing over, connecting and paying');
{
  let n = sent.length; await hand(true); await wait(n + 1); await hand(false); await wait(n + 2);
  ok(sent.slice(n).map(x => x.body.j + ':' + x.body.end).join() === 'handoff:ok,handoff:fail', 'a handoff that arrived, and one that did not', sent.slice(n).map(x => x.body));
  n = sent.length;
  await page.evaluate(() => { journey('connect'); history.replaceState(null, '', location.pathname + '?state=c_abc&error=access_denied'); checkOAuthCallback(); }); await wait(n + 1);
  ok(sent.length === n + 1 && sent[n].body.j === 'connect' && sent[n].body.end === 'fail', 'a connection turned down at the provider, timed across going there and back', sent[n]);
  n = sent.length;
  await page.evaluate(() => { openCheckout('pro'); handlePaymentSuccess('pro', { simulated: true }); }); await page.waitForTimeout(400);
  ok(sent.length === n, 'a test payment is not a payment', sent.slice(n));
  await page.evaluate(() => { openCheckout('pro'); handlePaymentSuccess('pro', {}); }); await wait(n + 1);
  ok(sent.length === n + 1 && sent[n].body.j === 'checkout' && sent[n].body.end === 'ok', 'a real one is', sent.slice(n));
}

section('Work back after a refresh');
{
  await page.evaluate(() => { try { closeOvr(); } catch (e) {} _SESSIONS = [{ id: 'sess_dsnA', kind: 'studio', title: 'Poster', updated: Date.now(), state: { artifacts: [{ id: 'a1', type: 'graphic', name: 'Poster', brief: 'A poster', html: '<h1>Poster</h1>' }], activeId: 'a1' } }]; _persistSessions(); setTab('chat'); history.replaceState(null, '', location.pathname + '?w=sess_dsnA#/studio'); });
  const n = sent.length;
  await page.reload(); await page.waitForFunction(() => typeof goApp === 'function' && typeof _loadSessions === 'function');
  await page.evaluate(async () => { try { _loadSessions(); } catch (e) {} setTab('studio'); }); await wait(n + 1);
  const s = sent.slice(n).filter(x => x.body.j === 'restore');
  ok(s.length === 1 && s[0].body.end === 'ok' && s[0].body.ms > 0, 'the design that was open is open again, and how long it took from the refresh', sent.slice(n));
}

section('Turned off again in Settings');
{
  await page.evaluate(() => { saveStr('amv_analytics_opt_out', '1'); _setCookieConsent({ analytics: false }); });
  const n = sent.length; await hand(true); await page.waitForTimeout(400);
  ok(sent.length === n && (await timing()).length === 0, 'nothing more is timed or sent', sent.slice(n));
}

await L.close();
if (report('journeys-are-timed-only-with-consent') > 0) process.exitCode = 1;
done();
