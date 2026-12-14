/* MY HANDOFFS READS LIKE AN INBOX (queue items 21-23, owner Dec 13).

   21 - a back arrow from My handoffs to Handoff, and Handoff in the sidebar
        always lands on Handoff itself, even from work opened out of one;
   22 - a short loader while the list is brought up to date, not an instant
        jump;
   23 - two tabs: Mine (what was sent to you - open ones on top, done ones
        below and faded) and Sent (everything you sent: waiting, then
        resolved). Checked by pressing things, in dark and light, in Spanish
        and on a phone. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const seed = () => {
  const d = (n) => Date.now() - n * 36e5;
  store('amv_handoffs_in', [
    { id: 'i-old-done', title: 'Old review', from: 'ana@x.com', at: d(30), status: 'done', doneAt: d(20) },
    { id: 'i-new', title: 'Fix the pricing page', from: 'max@x.com', at: d(1), status: 'new' },
    { id: 'i-seen', title: 'Check the logo files', from: 'ana@x.com', at: d(5), status: 'seen', openedAt: d(4) },
    { id: 'i-done-recent', title: 'Proofread the intro', from: 'max@x.com', at: d(2), status: 'done', doneAt: d(1) },
  ]);
  store('amv_handoffs_out', [
    { id: 'o-wait', title: 'Q3 report intro', to: 'max@x.com', at: d(3), status: 'sent' },
    { id: 'o-done', title: 'Launch checklist', to: 'ana@x.com', at: d(10), status: 'done', doneAt: d(6) },
  ]);
};
const cards = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s + ' .ho-card')].map(c => ({ id: c.dataset.hoId, op: +getComputedStyle(c).opacity })), sel);

const app = await bootApp({ tab: 'chat', viewport: { width: 1280, height: 900 }, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(seed);
await page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); setTab('handoff'); });
await page.waitForSelector('[data-dact="hoMine"]', { timeout: 10000 });

section('22 - opening My handoffs shows a short loader, then the list');
{
  await page.click('[data-dact="hoMine"]');
  const at0 = await page.evaluate(() => ({ skel: !!document.querySelector('.ho-skel'), t: performance.now() }));
  ok(at0.skel, 'a loader shows at once, saying what it is doing');
  await page.waitForSelector('.ho-card', { timeout: 5000 });
  const dt = await page.evaluate((t0) => performance.now() - t0, at0.t);
  ok(dt >= 250 && dt < 4000, 'it lasts a moment, never long', Math.round(dt));
  ok(await page.evaluate(() => !document.querySelector('.ho-skel')), 'and gives way to the list');
}

section('23 - Mine: open ones on top, newest first; done ones below, faded');
{
  const r = await page.evaluate(() => ({ sel: document.querySelector('.ho-tab[aria-selected="true"]').id, tabs: [...document.querySelectorAll('.ho-tab')].map(t => t.textContent.trim()), role: document.querySelector('.ho-tabs').getAttribute('role') }));
  ok(r.role === 'tablist' && r.sel === 'ho-tab-mine', 'two tabs, and Mine is open', r);
  ok(/^Mine\s*1$/.test(r.tabs[0]) && r.tabs[1] === 'Sent', 'Mine counts what is new to you', r.tabs);
  const m = await cards(page, '#ho-g-in');
  ok(m.map(x => x.id).join() === 'i-new,i-seen,i-done-recent,i-old-done', 'open ones newest first, then the done ones newest first', m.map(x => x.id));
  const openOp = m.filter(x => !/done/.test(x.id)).map(x => x.op), doneOp = m.filter(x => /done/.test(x.id)).map(x => x.op);
  ok(openOp.every(o => o === 1) && doneOp.every(o => o <= 0.6), 'the done ones are faded', { openOp, doneOp });
}

section('23 - Sent: everything you sent, waiting then resolved; arrows move between tabs');
{
  await page.focus('#ho-tab-mine');
  await page.keyboard.press('ArrowRight');
  const r = await page.evaluate(() => ({ sel: document.querySelector('.ho-tab[aria-selected="true"]').id, focus: document.activeElement.id,
    secs: [...document.querySelectorAll('#ho-panel .ho-sec h3')].map(h => h.childNodes[0].textContent.trim()),
    wait: [...document.querySelectorAll('#ho-g-wait .ho-card')].map(c => c.dataset.hoId), res: [...document.querySelectorAll('#ho-g-done .ho-card')].map(c => c.dataset.hoId) }));
  ok(r.sel === 'ho-tab-sent' && r.focus === 'ho-tab-sent', 'the arrow key opens Sent, and the keyboard is on it', r);
  ok(r.secs.join() === 'Waiting,Resolved' && r.wait.join() === 'o-wait' && r.res.join() === 'o-done', 'waiting, then resolved', r);
  await page.keyboard.press('ArrowLeft');
  ok(await page.evaluate(() => document.querySelector('.ho-tab[aria-selected="true"]').id) === 'ho-tab-mine', 'and back to Mine');
}

section('21 - the way back to Handoff');
{
  const back = await page.$('.ho-back');
  ok(!!back && /Handoff/.test(await back.textContent()), 'My handoffs has a back arrow to Handoff');
  await back.click();
  await page.waitForTimeout(400);
  ok(await page.evaluate(() => !!document.getElementById('ho-new') && document.getElementById('ho-h').textContent === 'Handoff'), 'it lands on Handoff, the form');
  await page.click('[data-dact="hoMine"]');
  await page.waitForSelector('.ho-card', { timeout: 5000 });
  await page.click('#sb .snb[data-tab="handoff"]');
  await page.waitForTimeout(400);
  ok(await page.evaluate(() => !!document.getElementById('ho-new')), 'Handoff in the sidebar, pressed from My handoffs, lands on Handoff');
  await page.click('[data-dact="hoMine"]');
  await page.waitForSelector('.ho-card', { timeout: 5000 });
  await page.evaluate(() => hoOpen('i-new'));
  await page.waitForTimeout(400);
  ok(await page.evaluate(() => S.tab) !== 'handoff', 'opening one takes you to it');
  await page.click('#sb .snb[data-tab="handoff"]');
  await page.waitForTimeout(400);
  ok(await page.evaluate(() => S.tab === 'handoff' && !!document.getElementById('ho-new')), 'and Handoff in the sidebar from there lands on Handoff too');
}

section('After sending, Sent is open with it on top');
{
  await page.evaluate(async () => { window.toast = () => {}; document.getElementById('ho-title').value = 'Budget sheet'; document.getElementById('ho-to').value = 'crew'; await hoSend(); });
  const r = await page.evaluate(() => ({ sel: (document.querySelector('.ho-tab[aria-selected="true"]') || {}).id, first: (document.querySelector('#ho-g-wait .ho-card .ho-t') || {}).textContent }));
  ok(r.sel === 'ho-tab-sent' && r.first === 'Budget sheet', 'Sent, first under Waiting', r);
}

section('Light mode, and Spanish');
{
  await page.evaluate(() => _themeApply('light'));
  await page.waitForTimeout(600);
  await page.screenshot({ path: '/tmp/claude-0/s/637679912587/scratchpad/handoff-inbox-light.png' });
  await page.evaluate(async () => { _themeApply('dark'); saveStr('amv_lang', 'es'); await _i18nLoadPack('es'); _applyDir(); S._hoTab = 'mine'; S._hoLoading = false; renderHandoffView(); });
  await page.waitForTimeout(300);
  const t = await page.evaluate(() => [...document.querySelectorAll('.ho-tab')].map(x => x.textContent.trim()));
  ok(/^Para mí/.test(t[0]) && t[1] === 'Enviado', 'the tabs read in Spanish', t);
  await page.evaluate(() => { saveStr('amv_lang', 'en'); _applyDir(); });
}
ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();

section('On a phone the tabs and the back arrow fit and are big enough');
{
  const ph = await bootApp({ tab: 'chat', viewport: { width: 390, height: 844 }, hasTouch: true, user: { name: 'Sam', email: 'sam@example.com', ini: 'S' } });
  await ph.page.evaluate(seed);
  await ph.page.evaluate(() => { localStorage.setItem('amv_cookie_consent', JSON.stringify({ essential: true })); document.getElementById('cookie-consent-banner')?.remove(); setTab('handoff'); });
  await ph.page.waitForSelector('[data-dact="hoMine"]', { timeout: 10000 });
  await ph.page.evaluate(() => hoMine());
  await ph.page.waitForSelector('.ho-card', { timeout: 5000 });
  const r = await ph.page.evaluate(() => [...document.querySelectorAll('.ho-tab, .ho-back')].map(b => { const q = b.getBoundingClientRect(); return { h: Math.round(q.height), right: Math.round(q.right) }; }));
  ok(r.length === 3 && r.every(x => x.h >= 44 && x.right <= 390), 'each at least 44 pixels tall, all on screen', r);
  await ph.page.screenshot({ path: '/tmp/claude-0/s/637679912587/scratchpad/handoff-inbox-phone.png' });
  ok(ph.errors.length === 0, 'no page errors', ph.errors.slice(0, 3));
  await ph.close();
}

if (report('my-handoffs-reads-like-an-inbox') > 0) process.exitCode = 1;
done();
