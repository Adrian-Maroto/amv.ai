/* MY HANDOFFS READS LIKE AN INBOX (queue items 21-23, owner Dec 13; its own
   screen since the Build 26 audit, A089-A096 and A102-A105).

   A089/A090 - See my handoffs sits beside the Handoff heading, on screen
               without scrolling at every size measured, and opens a screen of
               its own with its own address;
   A091      - Received, To do, Done and Sent, each with its count;
   A092      - To do opens first while something is unfinished; a tab you
               chose is remembered;
   A093-A095 - each row says from or to whom, what it is, its status in plain
               words and when it last changed;
   A096      - a list that could not be fetched says so with Try again, and
               never reads as everything being finished;
   A102-A105 - Mark as done records it; Reopen brings it back to To do and
               keeps what was said when it was done.
   Pressed, not called, where a person would press; dark, light, Spanish and
   a phone. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const seed = () => {
  const d = (n) => Date.now() - n * 36e5;
  store('amv_handoffs_in', [
    { id: 'i-old-done', title: 'Old review', from: 'ana@x.com', at: d(30), status: 'done', doneAt: d(20), resolution: 'Merged it' },
    { id: 'i-new', title: 'Fix the pricing page', from: 'max@x.com', at: d(1), status: 'new', item: { kind: 'chat', title: 'Pricing', messages: [] } },
    { id: 'i-seen', title: 'Check the logo files', from: 'ana@x.com', at: d(5), status: 'seen', openedAt: d(4) },
  ]);
  store('amv_handoffs_out', [
    { id: 'o-wait', title: 'Q3 report intro', to: 'max@x.com', at: d(3), status: 'sent' },
  ]);
  try{ localStorage.removeItem('amv_ho_inbox'); }catch(e){}
};
const ids = (page) => page.evaluate(() => [...document.querySelectorAll('#ho-panel .ho-card')].map(c => c.dataset.hoId));
const tabs = (page) => page.evaluate(() => [...document.querySelectorAll('.ho-tab')].map(t => ({ id: t.id, text: t.textContent.replace(/\s+/g, ' ').trim(), sel: t.getAttribute('aria-selected') })));
const consent = () => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); };

const app = await bootApp({ tab: 'chat', viewport: { width: 1440, height: 800 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(seed);
await page.evaluate(consent);
await page.evaluate(() => setTab('handoff'));
await page.waitForSelector('.ho-see', { timeout: 10000 });

section('A089/A090 - See my handoffs is beside the heading and opens its own screen');
{
  const r = await page.evaluate(() => { const b = document.querySelector('.ho-see'), h = document.getElementById('ho-h'), q = b.getBoundingClientRect(), hq = h.getBoundingClientRect();
    return { text: b.textContent.replace(/\s+/g, ' ').trim(), bottom: q.bottom, h: q.height, vh: innerHeight, sameRow: Math.abs((q.top + q.bottom) / 2 - (hq.top + hq.bottom) / 2) < 30, list: !!document.getElementById('ho-panel') }; });
  ok(/^See my handoffs 2$/.test(r.text), 'it says how many are waiting for you', r.text);
  ok(r.sameRow && r.bottom <= r.vh && r.h >= 44, 'beside the heading, on screen, big enough to press', r);
  ok(!r.list, 'the list is no longer under the form');
  await page.click('.ho-see');
  await page.waitForSelector('#ho-panel', { timeout: 10000 });
  const at = await page.evaluate(() => ({ tab: S.tab, path: location.pathname + location.search + location.hash }));
  ok(at.tab === 'handoffs' && /handoffs/.test(at.path), 'its own screen, with its own address', at);
}

section('A095 - a half-written handoff survives the trip to My handoffs and back');
{
  await page.click('#ho-tab-todo').catch(() => {});
  await page.click('.ho-see[data-darg="handoff"]');
  await page.waitForSelector('#ho-title');
  await page.fill('#ho-title', 'Half-written'); await page.fill('#ho-ctx', 'Notes so far'); await page.fill('#ho-to', 'kim@x.com');
  await page.click('.ho-see[data-darg="handoffs"]');
  await page.waitForSelector('#ho-panel');
  await page.click('.ho-see[data-darg="handoff"]');
  await page.waitForSelector('#ho-title');
  const d = await page.evaluate(() => ['ho-title', 'ho-ctx', 'ho-to'].map(i => document.getElementById(i).value));
  ok(d.join('|') === 'Half-written|Notes so far|kim@x.com', 'what was typed is all still there', d);
  await page.evaluate(() => { ['ho-title', 'ho-ctx', 'ho-to'].forEach(i => { const e = document.getElementById(i); e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })); }); S._hoInbox = ''; setTab('handoffs'); });
  await page.waitForSelector('#ho-panel');
}

section('A091/A092 - four tabs with counts; To do opens first while something is unfinished');
{
  const t = await tabs(page);
  ok(t.map(x => x.text).join('|') === 'Received 3|To do 2|Done 1|Sent 1', 'Received, To do, Done, Sent, each counted', t.map(x => x.text));
  ok(t.find(x => x.sel === 'true').id === 'ho-tab-todo', 'To do is open', t);
  ok((await ids(page)).join() === 'i-new,i-seen', 'only what is unfinished, newest first', await ids(page));
}

section('A093-A095 - each row says who, what, status and when');
{
  const r = await page.evaluate(() => { const c = document.querySelector('.ho-card[data-ho-id="i-new"]');
    return { to: c.querySelector('.ho-to').textContent.trim(), kind: c.querySelector('.ho-kind').textContent.trim(), status: c.querySelector('.ho-status').textContent.trim(), when: c.querySelector('.ho-when').textContent.trim(), act: c.querySelector('[data-dact="hoDone"]')?.textContent.trim() }; });
  ok(/max@x\.com/.test(r.to) && r.kind.length > 0 && r.status === 'To do' && r.when.length > 0, 'from whom, what it is, To do, and a day', r);
  ok(r.act === 'Mark as done', 'and Mark as done on it', r.act);
}

section('Arrow keys move between tabs; the tab you chose is remembered');
{
  await page.focus('#ho-tab-todo');
  await page.keyboard.press('ArrowRight');
  const r = await page.evaluate(() => ({ sel: document.querySelector('.ho-tab[aria-selected="true"]').id, focus: document.activeElement.id }));
  ok(r.sel === 'ho-tab-done' && r.focus === 'ho-tab-done', 'the arrow opens Done, and the keyboard is on it', r);
  ok((await ids(page)).join() === 'i-old-done', 'Done holds the done one', await ids(page));
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft');
  ok(await page.evaluate(() => document.querySelector('.ho-tab[aria-selected="true"]').id) === 'ho-tab-sent', 'and round from the first to the last');
  await page.click('#ho-tab-received');
  await page.evaluate(() => { S._hoInbox = ''; setTab('chat'); setTab('handoffs'); });
  await page.waitForSelector('#ho-panel');
  ok(await page.evaluate(() => document.querySelector('.ho-tab[aria-selected="true"]').id) === 'ho-tab-received', 'Received, chosen last, is what opens next time');
}

section('A102 - Mark as done, by pressing it');
{
  await page.click('#ho-tab-todo');
  await page.evaluate(() => { window.toast = () => {}; });
  await page.click('.ho-card[data-ho-id="i-seen"] [data-dact="hoDone"]');
  await page.waitForSelector('.ho-done-row input', { timeout: 5000 });
  await page.fill('.ho-done-row input', 'Sent them over');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => ({ st: load('amv_handoffs_in').find(h => h.id === 'i-seen'), tab: S.tab, t: [...document.querySelectorAll('.ho-tab')].map(t => t.textContent.replace(/\s+/g, ' ').trim()) }));
  ok(r.st.status === 'done' && r.st.resolution === 'Sent them over' && r.st.doneAt > 0, 'recorded as done, with the note and the time', r.st);
  ok(r.tab === 'handoffs' && r.t[1] === 'To do 1' && r.t[2] === 'Done 2', 'still on My handoffs, and the counts move', r);
}

section('A103-A105 - Reopen brings it back and keeps what was said');
{
  await page.click('#ho-tab-done');
  await page.click('.ho-card[data-ho-id="i-seen"] [data-dact="hoReopen"]');
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => { const h = load('amv_handoffs_in').find(x => x.id === 'i-seen'); return { status: h.status, doneAt: h.doneAt, hist: h.history, t: [...document.querySelectorAll('.ho-tab')].map(t => t.textContent.replace(/\s+/g, ' ').trim()) }; });
  ok(r.status === 'seen' && !r.doneAt, 'it is open again', r);
  ok(Array.isArray(r.hist) && r.hist.length === 1 && r.hist[0].resolution === 'Sent them over' && r.hist[0].doneAt > 0 && r.hist[0].reopenedAt > 0, 'what was said when it was done is kept', r.hist);
  ok(r.t[1] === 'To do 2' && r.t[2] === 'Done 1', 'and the counts move back', r.t);
  await page.click('#ho-tab-todo');
  const hist = await page.evaluate(() => (document.querySelector('.ho-card[data-ho-id="i-seen"] .ho-hist') || {}).textContent || '');
  ok(/Sent them over/.test(hist) && /reopened/.test(hist), 'the row shows its earlier done and reopen', hist);
}

section('A096 - a list that could not be fetched says so');
{
  await page.evaluate(() => { S._hoSyncErr = 'offline'; store('amv_handoffs_out', []); S._hoInbox = 'sent'; renderHandoffInbox(); });
  const empty = await page.evaluate(() => ({ alert: (document.querySelector('#ho-panel .ho-err[role="alert"]') || {}).textContent || '', retry: !!document.querySelector('#ho-panel [data-dact="hoInboxRetry"]'), emptyLine: !!document.querySelector('#ho-panel .cw-empty') }));
  ok(/could not be loaded/.test(empty.alert) && empty.retry && !empty.emptyLine, 'an empty list after a failure says it failed, with Try again - not "nothing here"', empty);
  await page.evaluate(() => { S._hoInbox = 'todo'; renderHandoffInbox(); });
  const stale = await page.evaluate(() => ({ line: (document.querySelector('#ho-panel .ho-err-line') || {}).textContent || '', cards: document.querySelectorAll('#ho-panel .ho-card').length }));
  ok(/could not be refreshed/.test(stale.line) && stale.cards === 2, 'a list it has is shown, saying it may be out of date', stale);
  await page.evaluate(() => { S._hoSyncErr = ''; });
}

section('Sending opens Sent, and the form is not drawn over it');
{
  await page.evaluate(() => setTab('handoff'));
  await page.waitForSelector('#ho-title');
  await page.fill('#ho-title', 'Budget sheet'); await page.fill('#ho-to', 'lee@x.com');
  await page.click('[data-dact="hoSend"]');
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => ({ tab: S.tab, sel: (document.querySelector('.ho-tab[aria-selected="true"]') || {}).id, first: (document.querySelector('#ho-panel .ho-card .ho-t') || {}).textContent, form: !!document.getElementById('ho-title') }));
  ok(r.tab === 'handoffs' && r.sel === 'ho-tab-sent' && r.first === 'Budget sheet' && !r.form, 'Sent, it on top, and still My handoffs after the send finishes', r);
}

section('A098 - a handoff about a chat you have opens that chat, with nothing added to it');
{
  const r = await page.evaluate(async () => {
    window.toast = () => {};
    const conv = { id: 'c-src', title: 'Pricing thread', msgs: [{ role: 'user', content: 'What should Pro cost?' }, { role: 'assistant', content: 'Twenty a month.' }], at: Date.now() };
    S.convs = [conv].concat(S.convs || []);
    store('amv_handoffs_in', load('amv_handoffs_in').concat([{ id: 'i-conv', title: 'Finish the pricing thread', from: 'max@x.com', at: Date.now(), status: 'new', convId: 'c-src' }]));
    hoOpen('i-conv');
    await new Promise(x => setTimeout(x, 500));
    const c = (S.convs || []).find(x => x.id === 'c-src');
    return { cur: S.cur, tab: S.tab, n: c.msgs.length, box: (document.getElementById('mta') || {}).value || '', count: (S.convs || []).filter(x => /pricing/i.test(x.title || '')).length };
  });
  ok(r.cur === 'c-src' && r.tab === 'chat', 'the same chat is open', r);
  ok(r.n === 2 && r.box === '' && r.count === 1, 'with its own two messages, nothing pasted into the box, and no second copy of it', r);
  await page.evaluate(() => { S._hoInbox = 'todo'; setTab('handoffs'); });
  await page.waitForSelector('#ho-panel');
}

section('A102 - Mark as done from the work itself');
{
  const r = await page.evaluate(async () => {
    window.toast = () => {};
    const wait = () => new Promise(x => setTimeout(x, 300));
    const linked = { id: 'c-ho', title: 'Handed chat', msgs: [{ role: 'user', content: 'Start here' }], at: Date.now(), ho: { id: 'i-work', v: 1, role: 'to', sig: '' } };
    const plain = { id: 'c-plain', title: 'My own chat', msgs: [{ role: 'user', content: 'Hi' }], at: Date.now() };
    S.convs = [linked, plain].concat((S.convs || []).filter(c => c.id !== 'c-ho' && c.id !== 'c-plain'));
    store('amv_handoffs_in', load('amv_handoffs_in').concat([{ id: 'i-work', title: 'Handed chat', from: 'max@x.com', at: Date.now(), status: 'seen' }]));
    loadConv('c-ho'); await wait();
    const bar = document.getElementById('ho-bar');
    const on = { text: bar && bar.textContent, h: bar ? Math.round(bar.querySelector('button').getBoundingClientRect().height) : 0 };
    loadConv('c-plain'); await wait();
    const gone = !document.getElementById('ho-bar');
    loadConv('c-ho'); await wait();
    const back = !!document.getElementById('ho-bar');
    document.querySelector('#ho-bar button').click(); await wait();
    return { on, gone, back, status: load('amv_handoffs_in').find(h => h.id === 'i-work').status, after: !!document.getElementById('ho-bar') };
  });
  ok(/^From max@x\.com\s*Mark as done$/.test(r.on.text || '') && r.on.h >= 44, 'the handed-over chat says who it is from, with Mark as done', r.on);
  ok(r.gone && r.back, 'another chat has no bar; back on the handed one, it is there again', r);
  ok(r.status === 'done' && !r.after, 'pressing it marks it done, and the bar goes', r);
  await page.evaluate(() => { S._hoInbox = 'todo'; setTab('handoffs'); });
  await page.waitForSelector('#ho-panel');
}

section('Light mode, and Spanish');
{
  await page.evaluate(() => { _themeApply('light'); S._hoInbox = 'todo'; renderHandoffInbox(); });
  await page.waitForTimeout(500);
  if (process.env.AMV_SHOTS) await page.screenshot({ path: process.env.AMV_SHOTS + '/ho-inbox-light.png' });
  await page.evaluate(() => { _themeApply('dark'); renderHandoffInbox(); });
  await page.waitForTimeout(300);
  if (process.env.AMV_SHOTS) await page.screenshot({ path: process.env.AMV_SHOTS + '/ho-inbox-dark.png' });
  await page.evaluate(async () => { saveStr('amv_lang', 'es'); await _i18nLoadPack('es'); _applyDir(); renderHandoffInbox(); });
  await page.waitForTimeout(300);
  const t = await tabs(page);
  ok(/^Recibido/.test(t[0].text) && /^Por hacer/.test(t[1].text), 'the tabs read in Spanish', t.map(x => x.text));
  await page.evaluate(() => { saveStr('amv_lang', 'en'); _applyDir(); });
}
ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();

section('A089 - See my handoffs is on screen without scrolling at every size');
for (const [w, h] of [[1024, 630], [390, 844], [320, 568]]) {
  const ph = await bootApp({ tab: 'chat', viewport: { width: w, height: h }, hasTouch: w < 500, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
  await ph.page.evaluate(seed);
  await ph.page.evaluate(consent);
  await ph.page.evaluate(() => setTab('handoff'));
  await ph.page.waitForSelector('.ho-see', { timeout: 10000 });
  const b = await ph.page.evaluate(() => { const q = document.querySelector('.ho-see').getBoundingClientRect(); return { top: Math.round(q.top), bottom: Math.round(q.bottom), right: Math.round(q.right), h: Math.round(q.height), vh: innerHeight, vw: innerWidth, scroll: (document.scrollingElement || document.body).scrollTop }; });
  ok(b.bottom <= b.vh && b.right <= b.vw && b.h >= 44 && b.scroll === 0, `${w}x${h}: on screen at once, at least 44 pixels`, b);
  await ph.page.click('.ho-see');
  await ph.page.waitForSelector('.ho-tab');
  const t = await ph.page.evaluate(() => [...document.querySelectorAll('.ho-tab')].map(x => { const q = x.getBoundingClientRect(); return { h: Math.round(q.height), right: Math.round(q.right), left: Math.round(q.left) }; }));
  ok(t.length === 4 && t.every(x => x.h >= 44 && x.right <= w && x.left >= 0), `${w}x${h}: all four tabs fit, each big enough`, t);
  if (w === 390) if (process.env.AMV_SHOTS) await ph.page.screenshot({ path: process.env.AMV_SHOTS + '/ho-inbox-phone.png' });
  ok(ph.errors.length === 0, 'no page errors', ph.errors.slice(0, 3));
  await ph.close();
}

if (report('my-handoffs-reads-like-an-inbox') > 0) process.exitCode = 1;
done();
