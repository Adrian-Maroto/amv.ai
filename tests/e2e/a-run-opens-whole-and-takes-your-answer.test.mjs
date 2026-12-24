/* A RUN, OPENED (Dec 24). Everything a job did is one press away: what it made, whole; how it ended and
   why; and whether it was worth telling - two answers of equal weight, for a job that is asked "useful?"
   and hears nothing goes on sending what nobody reads.

   Before Dec 24 the Tasks screen kept a second copy of the jobs and their results, with a suite of its
   own (tasks-server-jobs). There is one copy now, on Crew; what that suite held is held here, on the
   real server: the answer itself is there and not a count of it, a run is read when it is opened and not
   when it is listed, a failed one says why, and an answer that could not be kept is not shown as kept. */
import { bootLive, makeEnv, makeOutbound, liveDB } from '../lib/live-backend.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const outbound = makeOutbound(); outbound.on(/.*/, () => ({ ok: true, data: [] }));
const env = makeEnv({ APP_URL: 'http://localhost', AMV_MODEL_KEY: 'k', MODEL_API_URL: 'https://model.example' });
const L = await bootLive({ env, outbound, sameSite: true, viewport: { width: 1440, height: 900 } }), { page } = L, DB = await liveDB(), EMAIL = 'dana@example.com';
await page.evaluate(async (em) => {
  openAuth('signup'); await __amvAuthOpen();
  const type = (s, v) => { const el = document.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  type('#a-name', 'Dana'); type('#a-email', em); type('#a-pass', 'A-real-Passw0rd!');
  document.getElementById('auth-submit').click(); await __amvSignedIn();
}, EMAIL);
await env.AMV_KV.put('ent:' + EMAIL, JSON.stringify({ plan: 'elite', updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' }));
const now = Date.now(), LONG = 'Three things changed.\n\n' + Array.from({ length: 40 }, (_, i) => `- Supplier ${i + 1} raised its price by ${i + 1} percent.`).join('\n') + '\n\nThe last line of it.';
await DB.put(env, 'auto', EMAIL, { items: [
  { id: 'j1', detail: 'Watch what my suppliers charge', repeat: 'daily', interval: 'daily', next: now + 36e5, notify: 'app', approval: 'auto', active: true, created: now - 9e8, runs: 3, kind: 'research' },
  { id: 'j2', detail: 'Check the harbour page', repeat: 'daily', interval: 'daily', next: now + 72e5, notify: 'app', approval: 'auto', active: true, created: now - 9e8, runs: 1, kind: 'research', lastError: 'the page did not answer' }],
results: [
  { id: 'r1', autoId: 'j1', detail: 'Watch what my suppliers charge', out: LONG, at: now - 6e5, read: false, kind: 'research', approval: 'auto', outcome: 'in-app' },
  { id: 'r2', autoId: 'j2', detail: 'Check the harbour page', out: 'The page did not answer.', at: now - 12e5, read: false, kind: 'failed', approval: 'auto', outcome: 'failed' },
  { id: 'r3', autoId: 'j1', detail: 'Watch what my suppliers charge', out: 'Nothing changed.', at: now - 9e7, read: true, kind: 'research', approval: 'auto', outcome: 'in-app' }] });
await page.evaluate(async () => {
  try { await syncEntitlement(); } catch (e) {}
  localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); saveStr('amv_seen_tour', '1'); closeOvr();
  await _loadCrewData(); await _loadCrewView(); await _autoRefresh(); setTab('crew');
  window.__refuse = 0; const real = window.fetchDeadline;
  window.fetchDeadline = (url, o, ...more) => __refuse && /\/auto\/update$/.test(String(url)) ? Promise.resolve(new Response('{"error":"no"}', { status: __refuse })) : real(url, o, ...more);
});
await page.waitForSelector('#crew-now .crw-row', { timeout: 12000 });
const kept = async (id) => (((await DB.get(env, 'auto', EMAIL)) || {}).results || []).find(r => r.id === id) || {};
const settle = async (id, want) => { for (let i = 0; i < 40; i++) { if (want(await kept(id))) return true; await new Promise(r => setTimeout(r, 100)); } return false; };

section('Listed is not read; opened is, and only that one');
{
  ok(!(await kept('r1')).read && !(await kept('r2')).read, 'both stand on the page, and neither is marked as read');
  await page.click('#crew-now .crw-open[data-darg="r1"]'); await page.waitForSelector('#crew-run-bg .crw-win');
  ok(await settle('r1', r => r.read) && !(await kept('r2')).read, 'the one that was opened is read, on the server');
}

section('All of what it made is there');
{
  const r = await page.evaluate(() => { const w = document.querySelector('#crew-run-bg .crw-win'), b = w.querySelector('.crw-win-b'), q = w.getBoundingClientRect(), f = w.querySelector('.crw-win-f').getBoundingClientRect();
    return { items: w.querySelectorAll('.crew-run-out li').length, last: /The last line of it\./.test(w.innerText), when: !!w.querySelector('time[datetime]'), st: w.querySelector('.crew-run-st').textContent, scrolls: b.scrollHeight > b.clientHeight, in: q.top >= 0 && q.bottom <= innerHeight && f.bottom <= q.bottom + .5, foot: [...w.querySelectorAll('.crw-win-f .btn')].map(e => e.dataset.dact), t: w.innerText }; });
  ok(r.items === 40 && r.last && r.when && r.st, 'forty lines of forty, when it ran and how it ended', r);
  ok(r.scrolls && r.in && r.foot.join() === 'crewOpenAuto,awayShare', 'long work scrolls inside the window; its buttons stay on the screen', r.foot);
  ok(!/\$|USD|cost/i.test(r.t.replace(/price by/g, '')), 'and not what it cost (the owner, Dec 23)');
}

section('Worth telling you about?');
{
  const look = () => page.evaluate(() => [...document.querySelectorAll('.crew-feel button')].map(b => { const c = getComputedStyle(b), q = b.getBoundingClientRect(); return { on: b.getAttribute('aria-pressed'), look: [c.color, c.backgroundColor, c.borderTopColor, c.fontWeight, c.fontSize, Math.round(q.height)].join('|') }; }));
  let b = await look(); ok(b.length === 2 && b[0].look === b[1].look && b.every(x => x.on === 'false'), 'two answers, drawn alike, neither chosen for them', b);
  await page.click('.crew-feel button:nth-of-type(2)'); b = await look();
  ok(b[1].on === 'true' && b[0].on === 'false' && await settle('r1', r => r.feel === 'down'), '"Not really" is on, and on the server', b);
  await page.click('.crew-feel button:nth-of-type(1)'); ok((await look())[0].on === 'true' && await settle('r1', r => r.feel === 'up'), 'and can be changed');
  await page.evaluate(() => { window.__refuse = 500; document.getElementById('toast-wrap').innerHTML = ''; }); await page.click('.crew-feel button:nth-of-type(2)');
  await page.waitForFunction(() => /Nothing changed/.test(document.getElementById('toast-wrap').innerText), null, { timeout: 5000 }).catch(() => {});
  b = await look(); ok(b[0].on === 'true' && b[1].on === 'false' && (await kept('r1')).feel === 'up' && await page.evaluate(() => /Nothing changed/.test(document.getElementById('toast-wrap').innerText)), 'one that could not be kept goes back to what is kept, and says so', b);
  await page.evaluate(() => { window.__refuse = 0; });
}

section('From the run to its job');
{
  await page.click('#crew-run-bg [data-dact="crewOpenAuto"]'); await page.waitForSelector('#cwp-bg .crew-runs');
  const r = await page.evaluate(() => ({ t: document.getElementById('cwp-bg-h').textContent, runs: [...document.querySelectorAll('#cwp-did .crew-run-open')].map(b => b.dataset.darg) }));
  ok(r.t === 'Watch what my suppliers charge' && r.runs.join() === 'r1,r3', 'the job, with what it did, the newest first', r);
  await page.click('#cwp-did [data-darg="r3"]'); await page.waitForSelector('#crew-run-bg'); ok(await page.evaluate(() => /Nothing changed\./.test(document.querySelector('.crew-run-out').innerText)), 'and each of them opens its own');
}

section('One that failed says why, and offers the way on');
{
  await page.evaluate(() => { closeOvr(); crewOpenRun('r2'); });
  const r = await page.evaluate(() => { const w = document.querySelector('#crew-run-bg .crw-win'); return { t: w.innerText.replace(/\s+/g, ' '), feel: !!w.querySelector('.crew-feel'), go: [...w.querySelectorAll('.crw-win-f .bp')].map(e => e.dataset.dact).join() }; });
  ok(/The page did not answer\./.test(r.t) && !r.feel && r.go === 'crewRetryInChat', 'what went wrong, no question about its worth, and one button: try it now', r);
}

section('Everything it did, and on a phone');
{
  await page.evaluate(() => { closeOvr(); crewHistory(); });
  ok(await page.evaluate(() => [...document.querySelectorAll('#mc-activity .crew-run-open')].map(b => b.dataset.darg).join()) === 'r1,r2,r3', 'every run in one list, the newest first');
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [fn, arg] of [['crewOpenRun', 'r1'], ['crewOpenRun', 'r2'], ['crewHistory', '']]) {
    const bad = await page.evaluate(([fn, arg]) => { closeOvr(); window[fn](arg); const w = document.querySelector('#ovr .crw-win'), q = w.getBoundingClientRect(), out = []; if (q.left < 0 || q.right > innerWidth + .5 || q.bottom > innerHeight + .5) out.push('the window'); for (const e of w.querySelectorAll('button')) { const r = e.getBoundingClientRect(); if (r.width && (r.right > innerWidth + .5 || r.left < 0 || __under(r.height, 32))) out.push(e.textContent.trim() + ' ' + Math.round(r.height)); } if (document.documentElement.scrollWidth > innerWidth) out.push('sideways'); return out; }, [fn, arg]);
    ok(!bad.length, fn + ' ' + arg + ' fits', bad);
  }
}
ok(L.errors.length === 0, 'no page errors', L.errors.slice(0, 3));
await L.close();
if (report('a-run-opens-whole-and-takes-your-answer') > 0) process.exitCode = 1;
done();
