/* WHILE YOU WERE AWAY - one quiet line, and nothing said twice (Dec 24).

   AMV's jobs run while nobody is there, and work that is already done is the best reason to have come
   back. It was a card with five results in it: the Inbox a second time. The owner, Dec 23: a report
   that goes out by email "does not show up in AMV too".

   Mostly about restraint: it is not there when there is nothing, nor when nothing could be read; being
   shown marks nothing as read; what was emailed is not in it; and the X puts the line away, not the work. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { overflowingElement } from '../lib/layout.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'Alice', email: 'alice@x.com', ini: 'A' } });
const { page, errors } = app;
const now = Date.now(), MIN = 60e3;
const MARKET = { id: 'r1', autoId: 'a1', detail: 'Brief me on the semiconductor market', out: 'Demand is up **12%** quarter on quarter.\n\nTaiwan capacity is the constraint everyone is watching.', at: now - 60 * MIN, read: false, outcome: 'in-app' };
const LEASE = { id: 'r2', autoId: 'a2', detail: 'Read the lease renewal', out: 'Two clauses changed.', at: now - 30 * MIN, read: false, outcome: 'in-app' };
const REST = [
  { id: 'r0', autoId: 'a1', detail: 'An older one already seen', out: 'old', at: now - 1440 * MIN, read: true, outcome: 'in-app' },
  { id: 'r3', autoId: 'a3', detail: 'Morning digest', out: 'Nine messages.', at: now - 10 * MIN, read: false, outcome: 'emailed' },
  { id: 'r4', autoId: 'a4', detail: 'One that was put away', out: 'x', at: now - 5 * MIN, read: false, cleared: now, outcome: 'in-app' },
  { id: 'r5', autoId: 'a5', detail: 'Rent reminder', out: 'x', at: now - 5 * MIN, read: false, outcome: 'waiting' },
];
/* The server's side, answered here: it keeps what it is told, as the real one does. */
await page.evaluate(() => {
  for (const k of ['live', 'hasSession']) Object.defineProperty(AMV_API, k, { configurable: true, get: () => true });
  AMV_API.approvals = async () => []; AMV_API.jobs = async () => []; AMV_API.listHandoff = async () => ({ incoming: [] }); AMV_API.activity = async () => ({ events: [] });
  window.__read = [];
  window._autoApi = _autoApi = async (path, body) => {
    if (window.__down) throw new Error('offline');
    if (path === '/auto/read') { window.__read.push(body || null); const ids = (body || {}).ids; window.__res.forEach(r => { if (!ids || ids.includes(r.id)) r.read = true; }); return { ok: true }; }
    return { ok: true, items: [], results: JSON.parse(JSON.stringify(window.__res)), emailReady: true, canSchedule: true, plan: 'pro' };
  };
});
const serve = async (results, down) => { await page.evaluate(async ({ results, down }) => { closeOvr(); window.__res = results; window.__down = !!down; window.__read = []; saveStr('amv_away_seen', ''); if (!down) await _autoRefresh(); else { _AUTO_RESULTS = []; try { await _autoRefresh(); } catch (e) {} } setTab('chat'); renderChatMsgs(); }, { results, down }); };
const line = () => page.evaluate(() => { const l = document.querySelectorAll('.away-line'); return l.length ? { n: l.length, t: l[0].querySelector('.away-open').textContent } : null; });
const read = () => page.evaluate(() => window.__read);

section('What was finished is one line above the chat');
{
  await serve([MARKET, LEASE, ...REST]);
  const l = await line();
  ok(l && l.n === 1 && l.t === 'While you were away, AMV finished 2 things for you to read.', 'with a real count: only what is unread and made to be read here', l);
  ok(await page.evaluate(() => { const a = document.querySelector('.away-line'), g = document.querySelector('.chome') || document.querySelector('.mr'); return !!(a && g && (a.compareDocumentPosition(g) & Node.DOCUMENT_POSITION_FOLLOWING)); }), 'above the conversation, not buried under it');
  await page.evaluate(() => { renderChatMsgs(); renderChatMsgs(); });
  ok((await read()).length === 0 && (await line()).n === 1, 'being shown marks nothing as read, however often it is drawn', await read());
  await page.click('.away-open'); await page.waitForSelector('#ntf-panel .ntf-row', { timeout: 6000 }).catch(() => {});
  const i = await page.evaluate(() => [...document.querySelectorAll('#ntf-panel .ntf-row.unread .ntf-t')].map(e => e.textContent));
  ok(i.length === 2 && i.includes('Read the lease renewal'), 'and a press opens the Inbox, where the two are', i);
  await page.keyboard.press('Escape');
}

section('One thing is named, and a press opens it');
{
  await serve([MARKET, ...REST]);
  const l = await line();
  ok(l && l.t.replace(/[\u2066-\u2069]/g, '') === 'While you were away, AMV finished \u201cBrief me on the semiconductor market\u201d.', 'by what was asked for', l);
  await page.click('.away-open'); await page.waitForSelector('#crew-run-bg .crw-win', { timeout: 6000 }).catch(() => {}); await page.waitForTimeout(200);
  const w = await page.evaluate(() => { const b = document.querySelector('#crew-run-bg .crw-win'); return { run: b && b.getAttribute('data-run'), t: b ? b.innerText : '', bold: !!(b && [...b.querySelectorAll('.crew-run-out b, .crew-run-out strong')].some(e => e.textContent === '12%')) }; });
  ok(w.run === 'r1' && /Taiwan capacity is the constraint/.test(w.t), 'the whole of it, in place', w);
  ok(w.bold && !/\*\*/.test(w.t), 'written the way an answer is: bold is bold', w.bold);
  ok(JSON.stringify(await read()) === '[{"ids":["r1"]}]', 'opening it marks that one as read, and only that one', await read());
  await page.evaluate(() => { closeOvr(); renderChatMsgs(); });
  ok((await line()) === null, 'so the line has nothing left to say');
}

section('A long name is cut between two words');
{
  await serve([{ ...MARKET, detail: 'Compare every supplier that has quoted for the harbour project and tell me which one is cheapest over five years' }]);
  const t = (await line()).t;
  ok(/^While you were away, AMV finished .*(harbour|project|and)\u2026/.test(t) && t.length < 120, 'and says that there is more', t);
}

section('The X puts the line away, not the work');
{
  await serve([MARKET, LEASE]);
  await page.click('.away-line .crw-x');
  ok((await line()) === null, 'it is gone');
  await page.evaluate(() => renderChatMsgs());
  ok((await line()) === null && (await read()).length === 0, 'and stays gone, with nothing marked as read', await read());
  const r = await page.evaluate(async () => { await _notifView(); await window._notifRefresh(); return { fresh: window._notifRead(), dot: !document.querySelector('#notif-btn .notif-n').hidden }; });
  ok(r.fresh.fresh && r.dot, 'the Inbox still holds them, and the bell says so', r);
  await page.evaluate(async (x) => { window.__res.push(x); await _autoRefresh(); renderChatMsgs(); }, { id: 'r9', autoId: 'a1', detail: 'A brief for tomorrow', out: 'Something new happened.', at: Date.now(), read: false, outcome: 'in-app' });
  ok(/3 things/.test((await line() || {}).t || ''), 'a genuinely new result is a new line', await line());
}

section('Nothing to say, nothing said');
{
  await serve(REST);
  ok((await line()) === null, 'read already, emailed, put away, or waiting for a yes: no line - each of those is said where it belongs');
  await serve([], true);
  ok((await line()) === null, 'and none when nothing could be read: "nothing new" would be a claim nobody checked');
}

section('It fits a phone');
{
  await page.setViewportSize({ width: 390, height: 844 });
  await serve([{ ...MARKET, detail: 'Compare every supplier that has quoted for the harbour project and tell me which one is cheapest' }]);
  const m = await page.evaluate(() => { const b = (s) => document.querySelector(s).getBoundingClientRect(); const l = b('.away-line'), x = b('.away-line .crw-x'), o = b('.away-open'); return { l: l.left, r: l.right, w: innerWidth, x: [x.width, x.height], o: o.height, label: document.querySelector('.away-line .crw-x').getAttribute('aria-label') }; });
  ok(m.l >= 0 && m.r <= m.w + 1 && (await overflowingElement(page)) === null, 'inside the screen, with nothing beside it', [m, await overflowingElement(page)]);
  ok(m.x[0] >= 43.5 && m.x[1] >= 43.5 && m.o >= 43.5 && m.label === 'Close', 'both parts are big enough to press, and the X has a name', m);
  await page.setViewportSize({ width: 1280, height: 900 });
}

ok(errors.length === 0, 'no console errors', errors.slice(0, 3));
await app.close();
report('away');
done();
