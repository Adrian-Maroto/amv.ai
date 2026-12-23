/* A PAGE BELONGS TO ONE ACCOUNT (Dec 23).

   Measured on the real server with two tabs of one browser: in the second, the first person
   signed out and another signed in. The first tab went on showing the first person; when its
   session ran out it was renewed from the cookie, which the tabs share and which was the second
   person's by then, and its next save wrote the first person's chats into the second person's
   account. A family laptop, a school library, a shop's computer.

   So a page is never handed from one account to another. Signing out ends it and a new one
   starts; so does a sign-out or another sign-in in any other tab, a renewal that answers for
   somebody else, and signing in as somebody else where a sign-in had run out. The server
   refuses a save that says it is somebody else's. */
import { bootLive, makeEnv } from '../lib/live-backend.mjs';
import { toNewPage } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const env = makeEnv(), L = await bootLive({ env, sameSite: true }), A = L.page, home = A.url().split('#')[0];
const PW = 'A-real-Passw0rd!', SECRET = 'what the doctor said about my knee';
const inStore = (who) => [...env.AMV_KV._map].filter(([k]) => k.includes(who)).map(([, v]) => String(v)).join('\n');
/* A page that has just started again has its first words before it has its code. */
const form = (p, mode, email, name) => p.waitForFunction(() => typeof openAuth === 'function').then(() => p.evaluate(async ([mode, email, name, pw]) => { openAuth(mode); await __amvAuthOpen();
  const t = (s, v) => { const e = document.querySelector(s); if (e) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); } };
  const b = [...document.querySelectorAll('#auth-bg button, #auth-bg a')].find(b => /password instead/i.test(b.textContent)); if (b) b.click(); await new Promise(r => setTimeout(r, 200));
  t('#a-name', name); t('#a-email', email); t('#a-pass', pw); document.getElementById('auth-submit').click(); }, [mode, email, name, PW]));
const signIn = async (p, mode, email, name) => { await form(p, mode, email, name); await p.waitForFunction((e) => S.user && S.user.email === e && !!AMV_API.token && !AMV_API._over, email, { timeout: 15000 }); };
const tab = async () => { const p = await L.context.newPage(); p.on('pageerror', e => L.errors.push(e.message)); await p.goto(home, { waitUntil: 'load' }); await p.waitForFunction(() => typeof goApp === 'function' && !!document.querySelector('#vc > *')); await p.waitForTimeout(500); return p; };
const who = (p) => p.evaluate(() => (S.user && S.user.email) || '');
const born = (p) => p.evaluate(() => performance.timeOrigin);
const until = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 15000 }).then(() => true, () => false);

await signIn(A, 'signup', 'alice@example.com', 'Alice');
await A.evaluate((s) => { S.convs = [{ id: 'c-alice', title: 'My knee', created: Date.now(), updated: Date.now(), msgs: [{ r: 'u', c: s }, { r: 'a', c: 'I am sorry to hear it.' }] }]; S.cur = 'c-alice'; AMVSync.push(); }, SECRET);
await A.waitForTimeout(1800); await L.settle();
ok(inStore('alice@').includes(SECRET), 'Alice’s chat is in her own account');

section('Signed out in one tab: the other tab ends with it');
let B;
{
  B = await tab(); ok(await who(B) === 'alice@example.com', 'a second tab opens as the same person', await who(B));
  const at = await born(A);
  await toNewPage(B, () => signOut());
  ok(await until(A, (t) => performance.timeOrigin !== t && typeof S !== 'undefined' && !(S.user && S.user.email), at), 'the first tab starts again with nobody signed in');
  ok(!(await A.evaluate((s) => document.body.innerText.includes(s) || JSON.stringify(S.convs).includes(s), SECRET)), 'and nothing of hers is on it or in it');
  ok(!(await A.evaluate(() => /reload|Create your account/i.test((document.getElementById('ovr') || {}).innerText || ''))), 'with no question over it');
}

section('A tab that was asleep, and somebody else signed in meanwhile');
{
  await signIn(A, 'login', 'alice@example.com'); await A.waitForTimeout(1200);
  const Z = await tab(); ok(await who(Z) === 'alice@example.com', 'Alice is on both', await who(Z));
  /* It hears nothing of what happens in the other tab. */
  await Z.evaluate(() => { window._pageStillMine = () => {}; });
  await Z.evaluate(() => { const c = S.convs.find(x => x.id === 'c-alice'); c.msgs.push({ r: 'u', c: 'a line written in the sleeping tab' }); c.updated = Date.now(); });
  await toNewPage(B, () => { if (S.user) signOut(); else location.reload(); }).catch(() => {});
  if (await who(A)) await toNewPage(A, () => signOut());
  await signIn(B, 'signup', 'bob@example.com', 'Bob');
  ok(await who(Z) === 'alice@example.com', 'the sleeping tab still shows Alice', await who(Z));
  /* Its session runs out and it goes on: this is where her chats went into his account. First with
     the new page held back, to see that the page itself refuses what the renewal brings. */
  const took = await Z.evaluate(async () => { const real = window._freshPage; let ends = 0; window._freshPage = () => { ends++; return true; };
    const ok = await AMV_API._doRefresh(), renewed = ends;
    const sent = []; const f = window.fetch; window.fetch = (u, o) => { sent.push(String(u)); return f(u, o); };
    const asked = await AMV_API._fetch('/v1/usage').then(() => 'answered', e => e.name); window.fetch = f; window._freshPage = real;
    return { ok, renewed, asked, sent, ends }; });
  ok(took.ok === false && took.renewed === 1, 'a session renewed for Bob is not taken by a page that shows Alice', took);
  /* Without the renewal cookie the token itself is kept on the device, for every tab. */
  ok(took.asked === 'AbortError' && !took.sent.length && took.ends === 2, 'and nothing is asked in his name from it', took);
  const at = await born(Z);
  await Z.evaluate(() => { AMV_API._doRefresh().then(() => AMVSync.push()); }).catch(() => {});
  ok(await until(Z, (t) => performance.timeOrigin !== t && typeof S !== 'undefined' && S.user && S.user.email === 'bob@example.com', at), 'the renewal answers for Bob, so the tab starts again as Bob');
  await Z.waitForTimeout(2000); await L.settle();
  ok(!inStore('bob@').includes(SECRET) && !inStore('bob@').includes('sleeping tab'), 'and nothing of Alice’s is in Bob’s account');
  ok(!(await Z.evaluate((s) => JSON.stringify(S.convs).includes(s), SECRET)), 'nor in his page');
  const kept = await Z.evaluate(() => Object.keys(localStorage).filter(k => (localStorage.getItem(k) || '').includes('sleeping tab')));
  ok(kept.length === 1 && kept[0].startsWith('u:alice@example.com|'), 'what she had just written is on this device, under her name', kept);
  await Z.close();
}

section('The server refuses a save that says it is somebody else’s');
{
  const r = await B.evaluate(async () => {
    const post = async (body) => { const r = await fetch(AMV_API.base + '/sync/push', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + AMV_API.token }, body: JSON.stringify(body) }); return { s: r.status, d: await r.json() }; };
    const data = { convs: [{ id: 'c-x', title: 'x', updated: Date.now(), msgs: [{ r: 'u', c: 'not his words' }] }] };
    return { other: await post({ data, of: 'alice@example.com', baseRev: AMV_API.syncRev }), own: await post({ data: { prompts: [] }, of: 'Bob@Example.com', baseRev: AMV_API.syncRev }) };
  });
  ok(r.other.s === 409 && r.other.d.code === 'other_account', 'refused, with the reason', r.other);
  ok(!inStore('bob@').includes('not his words'), 'and nothing was written');
  ok(r.own.s === 200, 'his own goes through, however the address is written', r.own);
}

section('A sign-in that ran out, and somebody else signs in on that page');
{
  const at = await born(B);
  await B.evaluate(() => { S.memory = [{ id: 'm-bob', text: 'bob takes his tea with lemon', added: 1 }]; _FAM_STATE = { note: 'bob-only' }; _quotaMsg = 'bob-only'; S.convs = [{ id: 'c-bob', title: 'Bob private', created: Date.now(), updated: Date.now(), msgs: [{ r: 'u', c: 'bob private words' }] }]; S.cur = 'c-bob'; });
  await form(B, 'login', 'alice@example.com');
  ok(await until(B, (t) => performance.timeOrigin !== t && typeof S !== 'undefined' && S.user && S.user.email === 'alice@example.com' && !!AMV_API.token, at), 'Alice gets a page of her own');
  const left = await B.evaluate(() => ({ fam: _FAM_STATE, quota: _quotaMsg, bob: JSON.stringify(S.convs).includes('bob private') }));
  ok(!left.fam && !left.quota && !left.bob, 'with nothing of Bob’s in it', left);
  ok(await B.evaluate(() => /lemon/.test(localStorage.getItem('u:bob@example.com|amv_memory') || '')), 'and what he had AMV remember is still on the device for him', await B.evaluate(() => localStorage.getItem('u:bob@example.com|amv_memory')));
  await B.waitForTimeout(1800); await L.settle();
  ok(!inStore('alice@').includes('bob private') && inStore('alice@').includes(SECRET), 'her account holds hers and none of his');
}

section('Signing out ends the page, and what it had to say is said on the next one');
{
  const said = await toNewPage(B, () => { _AUTO_RESULTS = [{ id: 'r', text: 'found for alice' }]; signOut({ say: ['Signed out and told', 'info', 9000] }); const m = document.getElementById('page-over'), b = m && m.getBoundingClientRect();
    return { covered: !!b && b.width >= innerWidth - 1 && b.height >= innerHeight - 1, inert: document.getElementById('app').inert }; });
  ok(said.covered && said.inert, 'until the new page is here, the old one is covered and cannot be pressed', said);
  ok(await until(B, () => /Signed out and told/.test(document.body.innerText)), 'the message is on the new page');
  ok(await B.evaluate(() => !(S.user && S.user.email) && !_AUTO_RESULTS.length && !document.getElementById('page-over')), 'which has nobody signed in and nothing left over');
  await B.reload({ waitUntil: 'load' }); await B.waitForTimeout(700);
  ok(!(await B.evaluate(() => /Signed out and told/.test(document.body.innerText))), 'and it is said once');
}

section('Offline');
{
  await signIn(B, 'login', 'bob@example.com');
  /* A browser that has AMV kept for offline use opens the new page from there. */
  if (await until(B, () => navigator.serviceWorker && navigator.serviceWorker.controller)) {
    await L.context.setOffline(true);
    await toNewPage(B, () => signOut());
    ok(await B.evaluate(() => !(S.user && S.user.email) && navigator.onLine === false), 'with AMV kept for offline use, the new page starts from what is kept');
    await L.context.setOffline(false);
    await signIn(B, 'login', 'bob@example.com');
  }
  await L.context.setOffline(true);
  const r = await B.evaluate(async () => { Object.defineProperty(navigator.serviceWorker, 'controller', { configurable: true, get: () => null });
    const t = performance.timeOrigin; signOut(); await new Promise(r => setTimeout(r, 900)); return { same: performance.timeOrigin === t, user: S.user, drawn: !!document.querySelector('#vc > *'), over: !!document.getElementById('page-over') }; });
  ok(r.same && !r.user && r.drawn && !r.over, 'without it no new page would come, so this one stays, signed out and usable', r);
  await L.context.setOffline(false);
  const at = await born(B);
  await form(B, 'login', 'alice@example.com');
  ok(await until(B, (t) => performance.timeOrigin !== t && typeof S !== 'undefined' && S.user && S.user.email === 'alice@example.com', at), 'and it ends before anybody else signs in on it');
}

section('Somebody whose account this device keeps no copy of');
{
  /* A passkey or a company's sign-in leaves none. Opening a second tab must not sign the first one out. */
  await B.evaluate(() => localStorage.removeItem(acctKey('alice@example.com')));
  const at = await born(B), C = await tab();
  ok(await who(C) === 'alice@example.com', 'the second tab opens signed in', await who(C));
  ok(await born(B) === at && await who(B) === 'alice@example.com', 'and the first is left alone');
  await C.close();
}

ok(L.errors.length === 0, 'no page errors', L.errors.slice(0, 3));
await L.close();
if (report('a-page-belongs-to-one-account') > 0) process.exitCode = 1;
done();
