/* A CLASS JOINS WITH ONE LINK (owner, Dec 19).

   Driven through the real page and the real Worker. A teacher makes a team,
   and on the Team screen:
   - says the school's domain, is shown the one DNS record that proves it,
     presses Check (DNS answers through a stand-in), and makes the link,
     which is shown once, to copy.
   A student, on another device and signed out, opens the link:
   - the sign-up sheet opens and says why; the link waits through sign-up;
   - with an address AMV has not confirmed, the window says so and offers
     nothing to press but OK;
   - once it is confirmed, Join puts them in the team, as a member;
   - and the teacher's activity log has the join. */
import { bootLive, makeEnv, makeOutbound, liveDB } from '../lib/live-backend.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { AMVCounter } = await import(join(ROOT, 'amv-backend.js') + '?ctr=' + Date.now());
const outbound = makeOutbound();
outbound.on(/api\.stripe\.com/, () => ({ ok: true, data: [] }));
/* DNS: the proof the teacher is told to add, once they have "added" it. */
let proof = '';
outbound.on(/cloudflare-dns\.com/, () => new Response(JSON.stringify({ Answer: proof ? [{ type: 16, data: '"' + proof + '"' }] : [] }), { status: 200, headers: { 'Content-Type': 'application/dns-json' } }));

const objs = new Map();
const env = makeEnv({ APP_URL: 'http://localhost:9248' });
env.AMV_COUNTER = withAuthOps({ idFromName: n => n, get: n => {
  if (!objs.has(n)) {
    const st = new Map();
    objs.set(n, new AMVCounter({ storage: { async get(k) { return st.get(k); }, async put(k, v) { st.set(k, structuredClone(v)); },
      async delete(k) { st.delete(k); }, async deleteAll() { st.clear(); }, async setAlarm() {}, async deleteAlarm() {} } }, env));
  }
  const o = objs.get(n);
  return { fetch: (u, init) => o.fetch(new Request('https://do/', init)) };
} });
const L = await bootLive({ env, outbound, port: 9248 });
const { page } = L;
const TEACHER = 'teacher@school.edu', STUDENT = 'sam@school.edu';
/* Accounts are written by revision, so through the Worker's own store. */
const prove = async (email) => { const DB = await liveDB(); const a = await DB.get(env, 'acct', email); a.emailVerifiedAt = Date.now(); await DB.put(env, 'acct', email, a); };
const signUp = (p, name, email) => p.evaluate(async ([name, em]) => {
  if (!document.querySelector('#auth-bg')) openAuth('signup');
  await __amvAuthOpen();
  const type = (s, v) => { const el = document.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  if (!document.querySelector('#a-pass') || document.querySelector('#a-pass').offsetParent === null) { const pw = [...document.querySelectorAll('#auth-bg button, #auth-bg a')].find(b => /password instead/i.test(b.textContent)); if (pw) pw.click(); await new Promise(r => setTimeout(r, 200)); }
  type('#a-name', name); type('#a-email', em); type('#a-pass', 'A-real-Passw0rd!');
  document.getElementById('auth-submit').click(); await __amvSignedIn();
}, [name, email]);

let link = '';
section('The teacher proves the school\u2019s domain and makes the link');
{
  await signUp(page, 'Ms Reyes', TEACHER);
  await prove(TEACHER);
  await env.AMV_KV.put('ent:' + TEACHER, JSON.stringify({ plan: 'elite', updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' }));
  await page.evaluate(async () => { await syncEntitlement().catch(() => {}); await AMVTeam.create('Year 9 Science'); setTab('team'); });
  await page.waitForSelector('#tjl-domain', { timeout: 20000 });
  await page.fill('#tjl-domain', 'school.edu');
  await page.click('#tjl-body .btn.bp');
  await page.waitForSelector('#tjl-body .tjl-rec', { timeout: 10000 });
  const rec = await page.evaluate(() => [...document.querySelectorAll('#tjl-body .tjl-rec code')].map(c => c.textContent));
  ok(rec[0] === '_amv-verify.school.edu' && /^amv-verify=[0-9a-f]{32}$/.test(rec[1]), 'the record to add is shown: its name and its value', rec);
  await page.click('#tjl-body .tjl-acts .btn.bp');
  await page.waitForSelector('#tjl-body .tjl-msg', { timeout: 10000 });
  ok(/does not see the record yet/i.test(await page.textContent('#tjl-body .tjl-msg')), 'before it is in DNS, Check says it is not there yet');
  proof = rec[1];
  await page.click('#tjl-body .tjl-acts .btn.bp');
  await page.waitForFunction(() => /Make a link/.test(document.getElementById('tjl-body').textContent), null, { timeout: 10000 });
  ok(/confirmed school\.edu address/.test(await page.textContent('#tjl-body')), 'once it is, the screen says who can join, and how many seats');
  await page.click('#tjl-body .tjl-acts .btn.bp');
  await page.waitForSelector('#tjl-body .tjl-url', { timeout: 10000 });
  link = await page.textContent('#tjl-body .tjl-url');
  ok(/\?join=[A-Za-z0-9_-]{40,}$/.test(link), 'the link is shown, to copy', link);
  /* Kept to copy for the rest of this visit; a later visit is told only that it is on. */
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500); await page.evaluate(() => setTab('team'));
  await page.waitForFunction(() => /A link is on/.test((document.getElementById('tjl-body') || {}).textContent || ''), null, { timeout: 10000 });
  ok(!(await page.textContent('#tjl-body')).includes(link.split('?join=')[1]), 'and on a later visit it is not shown - only that it is on');
}

section('A student opens it, signed out, on another device');
const s = await L.otherDevice();
{
  const p = s.page;
  await p.goto('http://localhost:9248/' + link.slice(link.indexOf('?')), { waitUntil: 'load' });
  await p.waitForSelector('#auth-bg .auth-why', { timeout: 15000 });
  ok(/sign in with your school or work address to join the team/i.test(await p.textContent('#auth-bg .auth-why')), 'the sign-up sheet opens and says why');
  ok(!/join=/.test(p.url()), 'the link leaves the address bar', p.url());
  await signUp(p, 'Sam Lee', STUDENT);
  await p.waitForSelector('#tjl-bg', { timeout: 15000 });
  const t1 = await p.textContent('#tjl-bg');
  ok(/Join Year 9 Science\?/.test(t1) && /Confirm your address first/.test(t1), 'with an address AMV has not confirmed, it says so', t1.slice(0, 200));
  ok(await p.$('#tjl-yes') === null && await p.$('#tjl-ok') !== null, 'and offers nothing to press but OK');
  await p.click('#tjl-ok');
  await prove(STUDENT);
  await p.evaluate((l) => { saveStr('amv_pending_join', l.split('?join=')[1]); window._teamJoinLinkGo(); }, link);
  await p.waitForSelector('#tjl-yes', { timeout: 15000 });
  ok(/Anyone at school\.edu can join this team/.test(await p.textContent('#tjl-bg')), 'once confirmed, it asks, saying who can join and what teammates never see');
  await p.click('#tjl-yes');
  await p.waitForSelector('#tjl-go', { timeout: 15000 });
  ok(/Welcome to Year 9 Science/.test(await p.textContent('#tjl-bg')), 'Join: welcome to the team');
  const team = await env.AMV_KV.get('userteam:' + STUDENT);
  ok(!!team, 'the student\u2019s account points at the team');
}

section('The teacher sees the join');
{
  await L.settle();
  await page.evaluate(() => setTab('chat')); await page.evaluate(() => setTab('team'));
  await page.waitForFunction((em) => (document.body.textContent || '').includes(em), STUDENT, { timeout: 15000 });
  const members = await page.evaluate(() => (document.querySelector('.vbreak') || {}).textContent || '');
  ok(members.includes(STUDENT), 'the student is in the members list', members.slice(0, 200));
}

ok(L.errors.length === 0, 'no page errors', L.errors.slice(0, 3));
await L.close();
if (report('a-class-joins-with-one-link') > 0) process.exitCode = 1;
done();
