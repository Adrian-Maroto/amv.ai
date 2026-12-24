/* THE BELL IS AN INBOX (Dec 24; the bell itself: the owner, Nov 24, "a bell in the top left ...
   anything that happened ... you're all caught up, unread, mark all as read").

   The owner, Dec 23: an inbox holds what was made to be read in AMV, and what waits for a yes, to be
   edited, accepted or declined; what goes out by email is not repeated in it; a job that may act by
   itself does not ring; and a notification opens the very thing, to see how it ran.

   So the number on the bell is what waits for somebody, and nothing else. Something new to read is a
   dot, without a number. Every row comes from something real and opens it. A security notice is never
   crowded out. And "you're all caught up" is a claim: it is made only over an empty list, and only when
   every source answered. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ apiBase: 'https://backend.example.workers.dev', user: null, viewport: { width: 1280, height: 900 } });
const { page, errors } = app;
await page.waitForTimeout(500);
const H = 3600e3;

section('Signed out, there is no bell');
ok(await page.evaluate(() => { const b = document.getElementById('notif-btn'); return !!b && b.hidden && !b.getClientRects().length; }), 'the bell is hidden');

/* Everything the Inbox reads from, answered here. It keeps what it is told, as the server does. */
await page.evaluate(() => {
  S.user = { name: 'A', email: 'a@x.com', ini: 'A' }; saveStr('amv_plan', 'pro'); S.plan = 'pro';
  const V = window.__srv = { items: [], results: [], drafts: [], handoffs: [], events: [], read: [], down: [], live: true, refuse: false };
  for (const k of ['live', 'hasSession']) Object.defineProperty(AMV_API, k, { configurable: true, get: () => V.live });
  const say = (k, v) => { if (V.down.includes(k)) throw new Error('offline'); return JSON.parse(JSON.stringify(v)); };
  AMV_API.approvals = async () => say('drafts', V.drafts); AMV_API.jobs = async () => [];
  AMV_API.listHandoff = async () => ({ ok: true, incoming: say('handoffs', V.handoffs), sent: [] });
  AMV_API.activity = async () => ({ ok: true, events: say('events', V.events) });
  window._autoApi = _autoApi = async (path, body) => {
    if (path === '/auto/read') { V.read.push(body || null); if (V.refuse) throw new Error('refused'); const ids = (body || {}).ids; V.results.forEach(r => { if (!ids || ids.includes(r.id)) { r.read = true; if (body && body.clear) r.cleared = Date.now(); } }); return { ok: true }; }
    if (path === '/auto/list') return Object.assign({ ok: true, agents: [], emailReady: true, canSchedule: true, plan: 'pro' }, { items: say('crew', V.items), results: say('crew', V.results) });
    return { ok: true };
  };
});
const put = (set) => page.evaluate(async (set) => {
  if (document.getElementById('ntf-panel')) document.getElementById('notif-btn').click();
  closeOvr(); setTab('chat');
  Object.assign(window.__srv, { items: [], results: [], drafts: [], handoffs: [], events: [], read: [], down: [], live: true, refuse: false }, set);
  store('amv_cw_approvals', []); store('amv_notif_seen_ids', []); saveStr('amv_notif_seen', String(Date.now() - 36e5));
  await _loadCrewView(); _crewAwayIds.clear(); await _notifView(); try { await _autoRefresh(); } catch (e) {} await window._notifRefresh(); updateSbUser(); _notifPaint();
}, set);
const bell = () => page.evaluate(() => { const b = document.getElementById('notif-btn'), n = b.querySelector('.notif-n'); return { hidden: b.hidden, n: n.hidden ? null : n.textContent, dot: !n.hidden && n.classList.contains('dot'), label: b.getAttribute('aria-label'), left: b.getBoundingClientRect().left, exp: b.getAttribute('aria-expanded') }; });
const open = async () => { await page.click('#notif-btn'); await page.waitForFunction(() => { const p = document.getElementById('ntf-panel'); return p && (p.querySelector('.ntf-row') || p.querySelector('.ntf-caught b') || p.querySelector('.ntf-warn')); }, null, { timeout: 8000 }); await page.waitForTimeout(250); };
const list = () => page.evaluate(() => { const p = document.getElementById('ntf-panel'); return p && {
  rows: [...p.querySelectorAll('.crw-row')].map(r => ({ kind: r.dataset.kind, part: (r.closest('ul').previousElementSibling || {}).textContent, t: r.querySelector('.ntf-t').textContent, s: r.querySelector('.ntf-s').textContent, unread: r.querySelector('.ntf-row').classList.contains('unread'), said: (r.querySelector('.sr-only') || {}).textContent || '', x: !!r.querySelector('.crw-x') })),
  text: p.innerText.replace(/\s+/g, ' '), warn: (p.querySelector('.ntf-warn') || {}).textContent || '', caught: !!p.querySelector('.ntf-caught'), all: !!document.getElementById('ntf-all'), more: (p.querySelector('.ntf-more') || {}).textContent || '' }; });
const press = (words) => page.evaluate((words) => { const b = [...document.querySelectorAll('#ntf-panel .ntf-row')].find(x => x.textContent.includes(words)); if (b) b.click(); return !!b; }, words);
const shut = () => page.keyboard.press('Escape');

const now = Date.now();
const DAY = {
  items: [{ id: 'need', detail: 'Read my calendar', active: true, next: now + 4 * H, repeat: 'daily', approval: 'auto', willNeed: [{ id: 'calendar', needs: 'Calendar', where: 'Connections' }] },
          { id: 'mail', detail: 'Morning digest', active: true, next: now + 9 * H, repeat: 'daily', approval: 'auto' }],
  results: [{ id: 'r1', autoId: 'gone', at: now - 60e3, read: false, outcome: 'in-app', detail: 'Compare the two offers', out: 'The **second one** is cheaper by 40.', costUSD: 0.21 },
            { id: 'r2', autoId: 'gone2', at: now - 26 * H, read: true, outcome: 'in-app', detail: 'Read last week', out: 'Quiet.' },
            { id: 'r3', autoId: 'mail', at: now - 120e3, read: false, outcome: 'emailed', detail: 'Morning digest', out: 'Nine messages.' },
            { id: 'r4', autoId: 'x', at: now - 130e3, read: false, outcome: 'waiting', detail: 'Rent reminder' },
            { id: 'r5', autoId: 'y', at: now - 140e3, read: false, outcome: 'approved', detail: 'Reply to the bank' }],
  drafts: [{ id: 'ap1', title: 'Rent reminder to Sam', actionType: 'send', resultType: 'email', destination: 'sam@example.com', readyAt: now - 130e3, expiresAt: now + 72 * H, digest: 'd'.repeat(32), result: { type: 'email', to: 'sam@example.com', subject: 'Rent', body: 'Hello Sam, a reminder.' } }],
  handoffs: [{ id: 'h1', from_email: 'sam@x.com', title: 'Q3 budget chat', status: 'pending', at: now - 180e3 }],
  events: [{ kind: 'password_changed', at: now - 300e3 }, { kind: 'signed_in', at: now - 400e3 }],
};

section('The number is what waits for somebody');
{
  await put(DAY);
  const b = await bell();
  ok(!b.hidden && b.left < 400, 'the bell is there, in the top left', b);
  ok(b.n === '4' && !b.dot && b.label === 'Inbox, 4 waiting for you', 'a draft, a job that cannot run, a security change and work handed over: four - and a screen reader hears it', b);
  await open(); const l = await list();
  ok(l.rows.map(r => r.kind).join() === 'approval,crew,security,handoff,result,result', 'what stops work comes first, then what there is to read', l.rows.map(r => [r.kind, r.t]));
  ok(l.rows.slice(0, 4).every(r => r.part === 'Needs you') && l.rows.slice(4).every(r => r.part === 'To read'), 'under two plain headings', l.rows.map(r => r.part));
  ok(l.rows[0].t === 'Rent reminder to Sam' && /^Waiting for your approval · 2 minutes ago$/.test(l.rows[0].s), 'the draft by its title', l.rows[0]);
  ok(l.rows[1].t === 'Read my calendar' && /^It cannot run yet\. It needs: Calendar/.test(l.rows[1].s), 'the job, and what it is missing', l.rows[1]);
  ok(l.rows[2].t === 'Password changed' && /^5 minutes ago · Not you\? End every session from Security\.$/.test(l.rows[2].s), 'the change to the account, and what to do if it was not them', l.rows[2]);
  ok(l.rows[3].t === 'Q3 budget chat' && /^sam@x\.com handed you work/.test(l.rows[3].s), 'the work, and who it is from', l.rows[3]);
  ok(l.rows[4].t === 'Compare the two offers' && /The second one is cheaper by 40\./.test(l.rows[4].s) && l.rows[4].unread && l.rows[4].said === 'Unread', 'what a job made, with its first words, new until it is opened - in words, not only as a dot', l.rows[4]);
  ok(!l.rows[5].unread && l.rows[5].x && l.rows[4].x && !l.rows.slice(0, 4).some(r => r.x), 'what was read stays, and can be put away; what waits cannot', l.rows.map(r => [r.t, r.x]));
  ok(!/Morning digest|Reply to the bank|Signed in/.test(l.text), 'a report that went out by email, a draft already answered and an ordinary sign-in are not in it', l.text);
  ok(!/\$|\bcost|\bspent\b/i.test(l.text), 'and nothing says what a job cost', l.text);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '.png' });
  await shut();
}

section('Something new to read is a dot, not a number');
{
  await put({ results: [{ id: 'n1', autoId: 'gone', at: now - 60e3, read: false, outcome: 'in-app', detail: 'Compare the two offers', out: 'x' }] });
  const b = await bell();
  ok(b.dot && b.n === '' && b.label === 'Inbox, something new to read', 'said without counting at anybody', b);
  await put({ results: [{ id: 'n2', autoId: 'mail', at: now - 60e3, read: false, outcome: 'emailed', detail: 'Morning digest', out: 'x' }] });
  ok((await bell()).n === null && (await bell()).label === 'Inbox', 'and a job that sent its report by email does not ring at all', await bell());
}

section('Every row opens the very thing');
{
  await put(DAY); await open(); await press('Compare the two offers');
  await page.waitForSelector('#crew-run-bg .crw-win', { timeout: 6000 }).catch(() => {});
  const run = await page.evaluate(() => { const w = document.querySelector('#crew-run-bg .crw-win'); return { id: w && w.getAttribute('data-run'), t: w ? w.innerText.replace(/\s+/g, ' ') : '', read: window.__srv.read, panel: !!document.getElementById('ntf-panel') }; });
  ok(run.id === 'r1' && /cheaper by 40/.test(run.t) && !run.panel, 'a result opens its run, whole', run);
  ok(JSON.stringify(run.read) === '[{"ids":["r1"]}]', 'and only that one is read, on the server, so on every device', run.read);
  await page.evaluate(() => closeOvr());
  await open(); await press('Rent reminder to Sam'); await page.waitForSelector('#pvw-bg', { timeout: 6000 }).catch(() => {}); await page.waitForTimeout(300);
  const d = await page.evaluate(() => { const w = document.getElementById('pvw-bg'); return { t: w ? w.innerText.replace(/\s+/g, ' ') : '', acts: w ? ['apvApprove', 'apvEdit', 'apvReject'].filter(a => w.querySelector('[data-dact="' + a + '"]')) : [] }; });
  ok(/Hello Sam, a reminder\./.test(d.t) && d.acts.length === 3, 'a draft opens as it would go out, to accept, edit or decline', d);
  await page.evaluate(() => apvClose());
  ok((await bell()).n === '3', 'looked at, it no longer rings - though it still waits, and is still listed', await bell());
  await open(); await press('Read my calendar'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => /Read my calendar/.test((document.querySelector('#crew-auto-bg .crw-win') || {}).innerText || '')), 'a job opens its own window', await page.evaluate(() => (document.querySelector('#ovr') || {}).innerText.slice(0, 200)));
  await page.evaluate(() => closeOvr());
  await open(); await press('Password changed'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => S.tab === 'settings' && S.settingsPane === 'security'), 'a security notice opens Security', await page.evaluate(() => [S.tab, S.settingsPane]));
  await page.evaluate(() => setTab('chat')); await open(); await press('Q3 budget chat'); await page.waitForFunction(() => document.activeElement && document.activeElement.getAttribute('data-ho-id') === 'h1', null, { timeout: 6000 }).catch(() => {});
  ok(await page.evaluate(() => /^handoffs?$/.test(S.tab) && !!document.activeElement && document.activeElement.getAttribute('data-ho-id') === 'h1'), 'and work handed over lands on that very item', await page.evaluate(() => [S.tab, document.activeElement && document.activeElement.className]));
}

section('A press on the bell asks what waits, whatever was read before');
{
  /* A list read a moment too early did not have the draft yet, and nothing looked again. */
  await put({ ...DAY, drafts: [] }); const early = (await bell()).n;
  await page.evaluate((d) => { window.__srv.drafts = d; }, DAY.drafts); await open();
  ok(early === '3' && (await list()).rows[0].t === 'Rent reminder to Sam' && (await bell()).n === '4', 'so a draft that came late is there', { early, now: await bell(), first: (await list()).rows[0] });
  await shut();
}

section('One that is gone says so');
{
  await put(DAY); await open();
  await page.evaluate(() => { store('amv_cw_approvals', []); document.getElementById('toast-wrap').innerHTML = ''; }); await press('Rent reminder to Sam'); await page.waitForTimeout(500);
  ok(/no longer here/.test(await page.evaluate(() => document.getElementById('toast-wrap').innerText)) && await page.evaluate(() => !document.getElementById('pvw-bg')), 'and opens nothing in its place', await page.evaluate(() => document.getElementById('toast-wrap').innerText));
}

section('The X puts a result away, and brings it back when that did not work');
{
  await put(DAY); await open();
  await page.evaluate(() => { window.__srv.refuse = true; window.__srv.read = []; document.getElementById('toast-wrap').innerHTML = ''; });
  await page.click('#ntf-panel [aria-label="Clear Compare the two offers"]'); await page.waitForTimeout(350);
  ok(/Compare the two offers/.test((await list()).text) && /back in the list/.test(await page.evaluate(() => document.getElementById('toast-wrap').innerText)), 'refused, it is back, and that is said', (await list()).rows.map(r => r.t));
  await page.evaluate(() => { window.__srv.refuse = false; window.__srv.read = []; });
  await page.click('#ntf-panel [aria-label="Clear Compare the two offers"]'); await page.waitForTimeout(350);
  const l = await list();
  ok(!/Compare the two offers/.test(l.text) && JSON.stringify(await page.evaluate(() => window.__srv.read)) === '[{"ids":["r1"],"clear":true}]', 'then it is gone, from the server too', l.rows.map(r => r.t));
  ok(await page.evaluate(() => document.getElementById('ntf-panel').contains(document.activeElement)), 'with the keyboard still in the list', await page.evaluate(() => document.activeElement.className));
  await shut();
}

section('A backlog never hides a security notice (Build 21 audit AMV21-88)');
{
  await put({ events: DAY.events, drafts: Array.from({ length: 40 }, (_, i) => ({ ...DAY.drafts[0], id: 'bk' + i, title: 'Draft ' + i, readyAt: now - i * 1000 })),
    results: Array.from({ length: 50 }, (_, i) => ({ id: 'o' + i, autoId: 'z', at: now - H - i * 1000, outcome: 'in-app', read: true, detail: 'Old ' + i, out: 'x' })) });
  await open(); const l = await list();
  ok(l.rows.some(r => r.t === 'Password changed') && l.rows.filter(r => r.kind === 'approval').length === 40, 'all forty drafts, and the notice', l.rows.filter(r => r.kind !== 'approval').slice(0, 2));
  ok(l.rows.filter(r => r.kind === 'result').length === 40 && l.more === '10 older updates are not shown here.', 'only what there is to read is cut short, and that is said', l.more);
  ok((await bell()).n === '9+', 'and the bell does not try to count them all', await bell());
  await shut();
}

section('Mark all as read, and caught up only when that is true');
{
  await put(DAY); await open(); await page.click('#ntf-all'); await page.waitForTimeout(300);
  const l = await list();
  ok(await page.evaluate(() => window.__srv.results.filter(r => r.outcome === 'in-app').every(r => r.read)), 'the server is told', await page.evaluate(() => window.__srv.read));
  ok(l.rows.length === 6 && !l.rows.some(r => r.unread) && !l.all && (await bell()).n === null, 'nothing is new, the button has gone, and the bell is quiet', [l.rows.map(r => r.unread), l.all, await bell()]);
  ok(!l.caught, 'but a draft still waits, so it does not say "all caught up"', l.text.slice(0, 80));
  await shut(); await put({}); await open();
  const e = await list();
  ok(e.caught && /You\u2019re all caught up/.test(e.text) && !e.all && e.rows.length === 0, 'an empty list that was really read says so', e.text);
  await shut();
}

section('Not checked is not empty (Build 21 audit AMV21-95)');
{
  await put({ down: ['events'] }); await open(); let l = await list();
  ok(/Could not check: Security\. What is below may not be everything\./.test(l.warn) && !l.caught, 'a source that did not answer is named', l);
  await shut(); await put(DAY); await page.evaluate(() => { window.__srv.live = false; }); await open(); await page.waitForTimeout(200); l = await list();
  ok(/Handed to you, Security, Crew results/.test(l.warn) && l.rows.length === 6, 'with AMV out of reach all three are, and what was last read is kept', [l.warn, l.rows.length]);
  await shut();
}

section('It closes the way a list should, and keeps the keyboard');
{
  await put(DAY); await open();
  ok(await page.evaluate(() => document.activeElement.id === 'ntf-title') && (await bell()).exp === 'true', 'opened, a screen reader starts at its name', await page.evaluate(() => document.activeElement.id));
  await shut();
  ok(await page.evaluate(() => !document.getElementById('ntf-panel') && document.activeElement.id === 'notif-btn') && (await bell()).exp === 'false', 'Escape closes it, back to the bell', await bell());
  await open(); await page.mouse.click(1000, 500); await page.waitForTimeout(100);
  ok(await page.evaluate(() => !document.getElementById('ntf-panel')), 'so does a press beside it');
}

section('A long text is cut at its own end, whichever way the page reads');
{
  /* In Arabic, an English result was cut at its beginning: only its last words were left. */
  await put({ results: [{ ...DAY.results[0], out: 'The cheapest is 412 on March 3 with one stop in Dublin, and every other day that week costs more than that.' }] });
  await page.evaluate(async () => { await _setLanguage('ar'); }); await page.waitForFunction(() => document.documentElement.dir === 'rtl', null, { timeout: 8000 }).catch(() => {});
  await open();
  const r = await page.evaluate(() => { const e = document.querySelector('#ntf-panel .crw-said'), g = document.createRange(); g.setStart(e.firstChild, 0); g.setEnd(e.firstChild, 3); const box = e.getBoundingClientRect(), first = g.getBoundingClientRect(); return { page: document.documentElement.dir, dir: e.dir, cut: e.scrollWidth > e.clientWidth, seen: first.left >= box.left - 1 && first.right <= box.right + 1 }; });
  ok(r.page === 'rtl' && r.dir === 'ltr' && r.cut && r.seen, 'its first words are the ones that are there', r);
  await shut(); await page.evaluate(async () => { await _setLanguage('en'); });
}

section('On a phone');
{
  await page.setViewportSize({ width: 390, height: 844 }); await put(DAY); await open();
  const p = await page.evaluate(() => { const r = document.querySelector('.ntf-panel').getBoundingClientRect(), small = [...document.querySelectorAll('.ntf-panel button')].map(b => [b.className || b.id, Math.round(b.getBoundingClientRect().height)]).filter(b => b[1] < 44); return { l: r.left, r: r.right, w: innerWidth, small }; });
  ok(p.l >= 0 && p.r <= p.w && !p.small.length, 'inside the screen, everything in it big enough to press', p);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-phone.png' });
  await shut();
}

section('No JavaScript errors');
ok(errors.length === 0, 'zero uncaught page errors', errors);

report();
await app.close();
done();
