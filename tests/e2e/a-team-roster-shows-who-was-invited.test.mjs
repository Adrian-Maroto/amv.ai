/* THE TEAM ROSTER SHOWS WHO WAS INVITED (Build 26 audit A189).
   The people asked sit under the people here, each with what became of the
   invitation and the one thing to do about it - on a desktop and a phone, in
   another language, with the address drawn as text whatever is in it, and for
   nobody who cannot invite. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { overflowingElement } from '../lib/layout.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Owner', email: 'owner@x.com', ini: 'O' }, viewport: { width: 1280, height: 900 } });
const { page, errors } = app;
await page.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());

const day = 86400000, now = Date.now();
const inv = (id, email, state, o = {}) => ({ id, email, role: 'member', by: 'owner@x.com', at: now - 2 * day, ends: now + 5 * day, state, done: state === 'pending' ? null : now - day, ...o });
const TEAM = { id: 't', name: 'Acme', ownerEmail: 'owner@x.com', plan: 'elite', seats: { used: 2, limit: 10, over: 0 },
  members: [{ email: 'owner@x.com', role: 'owner', joinedAt: 1, seated: true }, { email: 'ana@x.com', role: 'admin', joinedAt: 2, seated: true }] };
const ROWS = [
  inv('i1', 'pat@x.com', 'pending', { role: 'viewer' }), inv('i2', 'dee@x.com', 'declined'), inv('i3', 'exp@x.com', 'expired', { at: now - 9 * day, ends: now - 2 * day }),
  inv('i4', 'wil@x.com', 'withdrawn'), inv('i5', 'ana@x.com', 'accepted'), inv('i6', 'pat@x.com', 'replaced'), inv('i7', '<img src=x onerror=window.__pwn=1>@x.com', 'pending'),
];
const open = (team, who) => page.evaluate(async ([t, w]) => {
  window.__calls = []; S.user = Object.assign({}, S.user, { email: w });
  window.AMVTeam.enabled = () => true; window.AMVTeam._cache = null;
  window.AMV_API._fetch = async (path, init) => {
    const body = JSON.parse((init && init.body) || '{}'); window.__calls.push([path, body]);
    const say = (d, s) => ({ ok: !s || s < 400, status: s || 200, json: async () => d });
    if (path === '/team/get') return say({ ok: true, team: t });
    if (path === '/team/invite/revoke') { if (window.__fail) return say({ error: 'That invitation is no longer waiting for an answer.', code: 'not_waiting' }, 409);
      const r = t.invites.find(x => x.id === body.id); r.state = 'withdrawn'; r.done = Date.now(); return say({ ok: true, invites: t.invites }); }
    if (path === '/team/invite') { t.invites = [{ id: 'new', email: body.email, role: body.role, by: w, at: Date.now(), ends: Date.now() + 7 * 86400000, state: 'pending', done: null }].concat(t.invites.map(x => x.email === body.email && x.state === 'pending' ? Object.assign(x, { state: 'replaced' }) : x));
      return say({ ok: true, inviteToken: 'tk', inviteLink: '?invite=tk', invites: t.invites }); }
    return say({ ok: true });
  };
  saveStr('amv_plan', 'elite'); setTab('chat'); setTab('team');
  for (let i = 0; i < 60 && !document.querySelector('[data-team-remove], #team-leave'); i++) await new Promise(r => setTimeout(r, 100));
}, [team, who]);
const rows = () => page.evaluate(() => [...document.querySelectorAll('#team-invites .team-inv')].map(r => ({ state: r.dataset.state, text: r.textContent.replace(/\s+/g, ' ').trim(),
  btn: r.querySelector('button').textContent, aria: r.querySelector('button').getAttribute('aria-label'), h: Math.round(r.querySelector('button').getBoundingClientRect().height) })));
const settle = (n) => page.waitForFunction((k) => document.querySelectorAll('#team-invites .team-inv').length === k, n, { timeout: 8000 }).catch(() => {});

section('Everybody asked is under everybody here, with what became of it');
await open({ ...TEAM, invites: ROWS }, 'owner@x.com'); await settle(5);
{
  const r = await rows(), by = Object.fromEntries(r.map(x => [x.text.split(' ')[0].replace(/Invited.*|Declined.*|The.*|Withdrawn.*/, ''), x]));
  ok(r.map(x => x.state).join() === 'pending,declined,expired,withdrawn,pending', 'one row a person, newest first; replaced and accepted ones are not repeated', r.map(x => x.state));
  ok(/pat@x\.com.*Invited by owner@x\.com on .+ The link works until .+Viewer.*Invited/.test(r[0].text) && r[0].btn === 'Withdraw', 'waiting: by whom, when, until when, which role - and it can be withdrawn', r[0]);
  ok(/Declined on /.test(r[1].text) && /The link stopped working on /.test(r[2].text) && /Withdrawn on /.test(r[3].text) && r.slice(1, 4).every(x => x.btn === 'Invite again'), 'declined, expired, withdrawn: when, and Invite again', r.slice(1, 4));
  ok(r.every(x => x.h >= 44 && / : |: /.test(x.aria) && x.aria.includes('@x.com')), 'each button is big enough to hit and named with the person it is about', r.map(x => [x.h, x.aria]));
  const ana = await page.evaluate(() => [...document.querySelectorAll('.vrow')].find(x => /ana@x\.com/.test(x.textContent)).textContent);
  ok(/Joined on .+, invited by owner@x\.com\./.test(ana), 'somebody who accepted is a member, and their row says when', ana);
  ok(await page.evaluate(() => !window.__pwn && !document.querySelector('#team-invites img')), 'an address is drawn as text, whatever is in it');
}

section('Withdraw takes it back; Invite again makes a new link');
{
  await page.click('#team-invites .team-inv[data-state="pending"] button');
  await page.waitForFunction(() => document.querySelector('#team-invites .team-inv').dataset.state === 'withdrawn', null, { timeout: 5000 }).catch(() => {});
  const a = (await rows())[0], calls = await page.evaluate(() => window.__calls);
  ok(calls.some(c => c[0] === '/team/invite/revoke' && c[1].id === 'i1') && a.state === 'withdrawn' && a.btn === 'Invite again', 'the server is asked for that one, and the row changes in place', a);
  ok(await page.evaluate(() => /no longer works/.test([...document.querySelectorAll('.toast')].map(t => t.textContent).join(' '))), 'and it says the link sent no longer works');
  await page.click('#team-invites .team-inv button');
  await page.waitForSelector('#team-invite-copy', { timeout: 5000 }).catch(() => {});
  const c = await page.evaluate(() => ({ call: window.__calls.filter(x => x[0] === '/team/invite').pop(), link: (document.querySelector('#team-invite-result code') || {}).textContent }));
  const b = (await rows())[0];
  ok(c.call && c.call[1].email === 'pat@x.com' && c.call[1].role === 'viewer' && /\?invite=tk$/.test(c.link || '') && b.state === 'pending', 'invited again with the same role, the new link shown, the row waiting', { c, b });
}

section('A withdrawal the server refuses changes nothing and says why');
{
  await page.evaluate(() => { window.__fail = true; document.querySelectorAll('.toast').forEach(t => t.remove()); });
  await page.click('#team-invites .team-inv[data-state="pending"] button');
  await page.waitForFunction(() => document.querySelector('.toast'), null, { timeout: 5000 }).catch(() => {});
  const r = await page.evaluate(() => ({ say: [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' '), off: document.querySelector('#team-invites .team-inv[data-state="pending"] button').disabled }));
  await page.evaluate(() => { window.__fail = false; });
  ok(/no longer waiting/.test(r.say) && !r.off && (await rows())[0].state === 'pending', 'the reason, the row as it was, and the button usable again', r);
}

section('On a phone, and in another language');
{
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(async () => { saveStr('amv_lang', 'es'); try { _translateUI(); } catch (e) {} for (let i = 0; i < 50 && !_i18nPackHave('es'); i++) await new Promise(s => setTimeout(s, 100)); });
  await open({ ...TEAM, invites: ROWS.map(x => ({ ...x })) }, 'owner@x.com'); await settle(5);
  const r = await rows();
  ok(/Invitado por owner@x\.com el \d+ [a-z]+\. El enlace/.test(r[0].text) && r[0].btn === 'Retirar' && r[1].btn === 'Invitar de nuevo', 'the rows, their dates and their buttons are in Spanish', r.slice(0, 2));
  const over = await overflowingElement(page).catch(e => String(e));
  ok(!over, 'nothing is pushed off the side', over);
  ok(r.every(x => x.h >= 44), 'and the buttons are still big enough', r.map(x => x.h));
  await page.evaluate(async () => { saveStr('amv_lang', 'auto'); _translateUI(); });
  await open({ ...TEAM, invites: ROWS.map(x => ({ ...x })) }, 'owner@x.com'); await settle(5);
  ok(/ on [A-Z][a-z]+ \d+\./.test((await rows())[1].text), 'with the language left on automatic the date is still there', (await rows())[1].text);
  await page.evaluate(async () => { saveStr('amv_lang', 'en'); _translateUI(); });
}

section('Nobody who cannot invite is shown it');
{
  await page.setViewportSize({ width: 1280, height: 900 });
  await open({ ...TEAM, members: TEAM.members.concat({ email: 'mem@x.com', role: 'member', joinedAt: 3, seated: true }) }, 'mem@x.com');
  await page.waitForTimeout(300);
  ok((await rows()).length === 0 && !(await page.$('#team-invite-email')), 'a plain member sees the members only');
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-team-roster-shows-who-was-invited') > 0) process.exitCode = 1;
done();
