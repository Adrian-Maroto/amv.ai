/* A JOB IS SET UP IN ONE CALM WINDOW (owner, Dec 23, queue 53 and 62).

   "When you click on a job and you run it, some text is yellow ... I want it to look nice, sleek,
   clean", and "I go to another page, and then I go to Crew, and it auto-opens a job". What was there:
   - yellow for everything that waits: a note, a tag, a limit, a job without its account;
   - the button that sends your answer was a blank white oval, what you said was bright blue and
     what AMV said sat in a box;
   - every step of connecting an account blanked the whole screen;
   - a job whose connect step had been closed opened itself the next time Crew did, over whatever
     was being typed: the letters went to its Close button, and a space pressed it;
   - anything that drew Crew again took the cursor out of the box. */
import { bootApp } from '../lib/harness.mjs';
import { offerOnPage } from '../lib/offer.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const USER = { name: 'Sam', email: 'sam@example.com', ini: 'S' };
const app = await bootApp({ tab: 'crew', viewport: { width: 1440, height: 900 }, user: USER });
const { page, errors } = app;
await offerOnPage(page, '*');
const ready = async (p) => { await p.evaluate(() => {
  localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); saveStr('amv_plan', 'pro');
  AMV_API.base = 'https://stub.amv.dev'; AMV_API.token = 'test-token';
  AMV_API.connectList = async () => ({ configured: true, items: [], providers: [ { id: 'google', name: 'Google', ready: true, scopes: ['mail.read', 'calendar.read'] }, { id: 'microsoft', name: 'Microsoft', ready: true, scopes: ['mail.read', 'calendar.read'] } ] });
  AMV_API.mailProviders = async () => ({ countries: 24, providers: [ { id: 'icloud', name: 'iCloud Mail', country: 'US', flag: '', setup: 'Make an app-specific password in your account.' }, { id: 'custom', name: 'Any other provider', country: '', flag: '', custom: true, setup: 'Your provider publishes these.' } ] });
  const t = Date.now(), need = [{ id: 'mail', needs: 'your mailbox connected', label: 'read your inbox', where: 'Connections, then Email' }];
  window.__made = [ { id: 'a1', detail: 'Top news', repeat: 'daily', active: true, notify: 'app', next: t + 6e6, approval: 'auto' }, { id: 'b1', detail: 'Read my inbox each morning', repeat: 'daily', active: true, notify: 'app', next: t + 7e6, lastNeeds: ['mail'], willNeed: need },
    { id: 'b2', detail: 'Watch the flight to Lisbon', repeat: 'daily', active: true, notify: 'app', next: t + 5000, approval: 'suggest' }, { id: 'b3', detail: 'Weekly report', repeat: 'weekly', active: false, notify: 'app', lastError: 'model error 529' } ];
  window.__res = [ { id: 'r1', autoId: 'a1', detail: 'Top news', at: t - 6e4, out: 'Three things happened.', outcome: 'in-app', kind: 'task', costUSD: 0.01, approval: 'auto' }, { id: 'r2', autoId: 'b1', detail: 'Read my inbox each morning', at: t - 36e5, out: 'It needs your mailbox.', outcome: 'needs_access', kind: 'needs_access', costUSD: 0, needs: need },
    { id: 'r3', autoId: 'b3', detail: 'Weekly report', at: t - 72e5, out: 'This run did not complete.', outcome: 'failed', kind: 'failed', costUSD: 0 }, { id: 'r4', autoId: 'b2', detail: 'Flight to Lisbon', at: t - 8e6, out: 'Ready.', outcome: 'waiting', kind: 'task', costUSD: 0.02, approval: 'require' }, { id: 'r5', autoId: 'b2', detail: 'Flight to Lisbon', at: t - 9e6, out: 'Due.', outcome: 'suggested', kind: 'suggestion', costUSD: 0 } ];
  window._autoApi = async (path) => path === '/auto/list' ? { ok: true, items: window.__made.slice(), results: window.__res.slice(), emailReady: true, canSchedule: true, plan: 'pro' } : { ok: true };
}); await p.evaluate(() => _autoRefresh()); };
await ready(page);

/* Every visible text, fill and edge whose colour is a yellow, the letter tiles of other companies
   among them. A flag is a picture of something; an accent somebody chose is theirs. */
const yellow = (p) => p.evaluate(() => { const out = new Set();
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); const rgb = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return cv.getImageData(0, 0, 1, 1).data; };
  const memo = new Map(); const is = (c) => { if (!memo.has(c)) { const [r, g, b, a] = rgb(c), mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255, d = mx - mn, l = (mx + mn) / 2; let h = 0; if (d) { const [R, G, B] = [r / 255, g / 255, b / 255]; h = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4; h = (h * 60 + 360) % 360; } memo.set(c, a > 25 && d > 0 && h >= 28 && h <= 66 && d / (1 - Math.abs(2 * l - 1)) > .25 && l > .2); } return memo.get(c); };
  for (const e of document.querySelectorAll('body *')) { if (e.closest('.accent-picker,.cj-country') || !e.getClientRects().length) continue; const c = getComputedStyle(e); if (c.visibility === 'hidden' || +c.opacity === 0) continue;
    const name = '.' + String(e.className.baseVal !== undefined ? e.className.baseVal : e.className).split(' ').slice(0, 3).join('.') + ' "' + e.textContent.trim().slice(0, 40) + '"';
    if (([...e.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim()) || e.tagName === 'svg') && is(c.color)) out.add('text ' + name);
    if (is(c.backgroundColor)) out.add('fill ' + name);
    for (const s of ['Top', 'Right', 'Bottom', 'Left']) if (parseFloat(c['border' + s + 'Width']) > 0 && c['border' + s + 'Style'] !== 'none' && is(c['border' + s + 'Color'])) { out.add('edge ' + name); break; } }
  return [...out]; });

section('Nothing on a job’s way is yellow, dark or light');
for (const light of [false, true]) {
  await page.evaluate(async (l) => { document.body.classList.toggle('light', l); closeOvr(); await _autoRefresh(); setTab('chat'); setTab('crew'); }, light); await page.waitForSelector('#mc-cmd-input'); await page.waitForTimeout(500);
  const said = { crew: await yellow(page) };
  const states = { needs: () => cwNeeds('forgot_check'), window: () => cwPeek('inbox_digest'), ready: () => cwPeek('morning_brief'), ways: () => openCrewConnect('inbox_digest'), running: () => crewOpenAuto('b1'), failed: () => crewOpenRun('r3') };
  for (const [n, f] of Object.entries(states)) { await page.evaluate('(' + f + ')()'); await page.waitForTimeout(120); said[n] = await yellow(page); await page.evaluate(() => { _cwResumeJob(''); closeOvr(); }); }
  for (const t of ['tasks', 'handoff', 'plans', 'integrations', 'chat']) { await page.evaluate((t) => setTab(t), t); await page.waitForTimeout(500); said[t] = await yellow(page); }
  const bad = Object.entries(said).filter(([, v]) => v.length);
  ok(!bad.length, (light ? 'light' : 'dark') + ': no yellow word, fill or edge on Crew, a job’s window, its steps, or the other screens', bad.map(([k, v]) => k + ': ' + v.slice(0, 4).join(' | ')));
}
await page.evaluate(() => { document.body.classList.remove('light'); setTab('crew'); }); await page.waitForSelector('#mc-cmd-input');

section('Telling AMV what to do reads like chat');
{
  await page.waitForTimeout(600);
  await page.fill('#mc-cmd-input', 'every morning at 8 summarize my unread email'); await page.press('#mc-cmd-input', 'Enter'); await page.waitForSelector('.cv-msg.amv');
  const r = await page.evaluate(() => { const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; }, ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
    const b = document.querySelector('.cv-send'), i = b.querySelector('svg'), c = getComputedStyle(b), B = b.getBoundingClientRect(), I = i.getBoundingClientRect(), you = getComputedStyle(document.querySelector('.cv-msg.you .cv-bubble')), amv = getComputedStyle(document.querySelector('.cv-msg.amv .cv-bubble')), accent = getComputedStyle(b).backgroundColor;
    return { round: Math.abs(B.width - B.height) < 1 && __over(B.width, 40), icon: Math.round(I.width), mid: Math.abs(I.x + I.width / 2 - B.x - B.width / 2) < 1, seen: ratio(c.color, c.backgroundColor) > 4, you: you.backgroundColor !== accent && you.backgroundColor !== 'rgba(0, 0, 0, 0)' && parseFloat(you.borderRadius) >= 16, amv: amv.backgroundColor === 'rgba(0, 0, 0, 0)' && amv.paddingLeft === '0px', said: document.querySelector('.cv-msg.you').textContent }; });
  ok(r.round && r.icon >= 16 && r.mid && r.seen, 'the button that sends is round, with an arrow in it that can be seen', r);
  ok(r.you && r.amv, 'what you say is a quiet bubble, what AMV says is plain text', r);
  ok(r.said === 'every morning at 8 summarize my unread email', 'and it heard every letter', r.said);
  await page.evaluate(() => closeOvr());
}

section('Every step opens in the same window, over the page it came from');
const STEPS = [['what it needs', () => cwNeeds('forgot_check')], ['the ways to connect', () => openCrewConnect('inbox_digest')], ['a mailbox', () => openMailConnect('icloud', () => {})], ['a bank', () => openBankLink('money_leaks')], ['the job hunt profile', () => openJobHunt()], ['it is on', () => _cwConnectedMoment(_cwJobs().find(j => j.id === 'inbox_digest'), 'mail.read')]];
/* Measured when it stands: a window opens with a small movement, and on a busy machine it was read at 843 of 844. */
const measure = (p) => p.evaluate(async () => { await Promise.all(document.getAnimations().filter(a => a.effect && a.effect.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))); const w = document.querySelector('#ovr .cwc'), b = w.getBoundingClientRect(), c = getComputedStyle(w), t = w.querySelector('.cwc-t').getBoundingClientRect(), x = w.querySelector('.cwp-x'); return { w: Math.round(b.width), h: Math.round(b.height), off: Math.round(b.x + b.width / 2 - innerWidth / 2), title: Math.round(t.x + t.width / 2 - innerWidth / 2), inside: b.top >= 0 && b.bottom <= innerHeight, round: parseFloat(c.borderRadius) > 8, wide: w.scrollWidth > w.clientWidth + 1, x: !x || (x.getBoundingClientRect().right <= b.right && x.getBoundingClientRect().top >= b.top), vw: innerWidth, vh: innerHeight }; });
for (const [name, f] of STEPS) {
  await page.evaluate('(' + f + ')()'); await page.waitForSelector('#ovr .cwc .cwc-t'); await page.waitForTimeout(250);
  const m = await measure(page); ok(m.w >= 480 && m.w <= 600 && m.h < m.vh && m.off === 0 && Math.abs(m.title) <= 2 && m.inside && m.round && !m.wide && m.x, name + ': a window in the middle, not a blank page', m);
  await page.evaluate(() => { _cwResumeJob(''); closeOvr(); });
}

section('A job never opens by itself over what you are doing');
{
  const there = () => page.evaluate(() => document.getElementById('ovr').children.length);
  for (const [how, close] of [['its X', () => page.click('#cwc-x')], ['Escape', () => page.keyboard.press('Escape')]]) {
    await page.evaluate(() => { setTab('crew'); cwPeek('inbox_digest'); }); await page.click('#cwp-need-go2'); await page.waitForSelector('#cwc-x'); await close(); await page.waitForTimeout(80);
    const shut = await there(); await page.evaluate(() => { setTab('chat'); setTab('crew'); }); await page.waitForTimeout(650);
    ok(shut === 0 && await there() === 0, 'the connect step closed with ' + how + ': the job stays closed the next time Crew opens', { shut });
  }
  await page.evaluate(() => { saveStr('amv_crew_draft', ''); _cwResumeJob('inbox_digest'); setTab('chat'); setTab('crew'); }); await page.click('#mc-cmd-input'); await page.keyboard.type('every morning at 8 summarize my unread email', { delay: 18 });
  const r = await page.evaluate(() => ({ v: document.getElementById('mc-cmd-input').value, open: document.getElementById('ovr').children.length }));
  ok(r.v === 'every morning at 8 summarize my unread email' && !r.open, 'coming back from a real trip and typing at once: every letter arrives and nothing opens', r);
  await page.evaluate(() => { saveStr('amv_crew_draft', ''); document.activeElement.blur(); _cwResumeJob('inbox_digest'); setTab('chat'); setTab('crew'); }); await page.waitForTimeout(650);
  ok(await page.evaluate(() => !!document.querySelector('#cwp-bg')), 'and with nothing begun, the job is there again, as after a trip it should be'); await page.evaluate(() => closeOvr());
}

section('Crew drawn again while you type');
{
  await page.evaluate(() => { saveStr('amv_crew_draft', ''); setTab('chat'); setTab('crew'); }); await page.waitForTimeout(600); await page.click('#mc-cmd-input'); await page.keyboard.type('send me news');
  await page.keyboard.press('Home'); await page.evaluate(() => renderCrewView()); await page.keyboard.type('please '); await page.evaluate(() => renderCrewView()); await page.keyboard.press('End'); await page.keyboard.type(' daily');
  const r = await page.evaluate(() => ({ v: document.getElementById('mc-cmd-input').value, on: document.activeElement.id }));
  ok(r.v === 'please send me news daily' && r.on === 'mc-cmd-input', 'the cursor stays where it was, and the words with it', r); await page.evaluate(() => { saveStr('amv_crew_draft', ''); document.getElementById('mc-cmd-input').value = ''; });
}
ok(!errors.length, 'no page errors', errors.slice(0, 3)); await app.close();

section('Crew on its way, and the same steps on a phone');
{
  let free; const held = new Promise(r => { free = r; });
  const ph = await bootApp({ tab: 'chat', viewport: { width: 390, height: 844 }, hasTouch: true, user: USER, blockServiceWorkers: true, beforeLoad: (p) => p.route(/crew-data\.js/, async (r) => { await held; await r.continue().catch(() => {}); }) });
  await offerOnPage(ph.page, '*'); await ph.page.evaluate(() => setTab('crew')); await ph.page.waitForSelector('.cw-loading, .int-wait, .lz-wait', { timeout: 15000 }); await ph.page.waitForTimeout(400);
  const w = await ph.page.evaluate(() => { const b = document.querySelector('.cw-loading'); return { rows: b ? [...b.querySelectorAll('.skel')].filter(e => __over(e.getBoundingClientRect().height, 20)).length : -1, drawn: b ? [...b.querySelectorAll('*')].filter(e => !e.closest('.sr-only') && [...e.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim())).length : -1 }; });
  ok(w.rows >= 4 && w.drawn === 0, 'quiet rows where the jobs will be, and no grey words', w); free();
  await ph.page.waitForSelector('#mc-cmd-input', { timeout: 20000 }); await ready(ph.page);
  for (const [name, f] of [STEPS[0], STEPS[1]]) { await ph.page.evaluate('(' + f + ')()'); await ph.page.waitForSelector('#ovr .cwc .cwc-t'); await ph.page.waitForTimeout(200); const m = await measure(ph.page); ok(m.w === m.vw && m.h === m.vh && Math.abs(m.title) <= 2 && !m.wide, name + ', on a phone: the whole screen, as before', m); await ph.page.evaluate(() => { _cwResumeJob(''); closeOvr(); }); }
  ok(!ph.errors.length, 'no page errors', ph.errors.slice(0, 3)); await ph.close();
}
report(); done();
