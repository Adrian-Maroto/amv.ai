/* CREW SHOWS EACH JOB ONCE, WHERE IT IS (Dec 24; the first of these was Nov 17, the owner: "Crew has to
   have a running jobs section below the textbox to see if anything is running and it actually works").

   The owner, Dec 23: "The running now has to be organized ... split up ... which you can X out ... And
   then below that are the continuously running ones, things that happen every couple hours, every day.
   But that's not part of running now. That's a whole other section." And: "It should never say how much
   you're spending on these background jobs."

   So under the box: what needs somebody; Running now - what is running, then what is coming up, then
   what is done; and Always on. Read from the real state, never from a wish: a due job is due and not
   started; an answer nobody knows is never a success; a failed read is not an empty list; a job that
   disappears for a moment is not switched off; a press that did not work is taken back. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { readsCrew } from '../lib/crew-page.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'O', email: 'o@x.com', ini: 'O' }, viewport: { width: 1280, height: 900 } });
const { page, errors } = app;
const H = 3600e3, DAY = 24 * H;

/* AMV's server, answered here: what it holds, what it was asked, and what it does when it is asked to
   fail. It keeps what it is told, as the real one does. */
await page.evaluate(() => {
  saveStr('amv_plan', 'pro'); S.plan = 'pro';
  for (const k of ['live', 'hasSession']) Object.defineProperty(AMV_API, k, { configurable: true, get: () => true });
  AMV_API.approvals = async () => []; AMV_API.jobs = async () => [];
  const V = window.__srv = { items: [], results: [], asked: [], fail: null, wait: 0, down: false };
  window._autoApi = _autoApi = async (path, body) => {
    V.asked.push([path, body || null]);
    if (path === '/auto/list') { if (V.down) { const e = new Error('unreachable'); e.status = 503; throw e; }
      return JSON.parse(JSON.stringify({ ok: true, items: V.items, results: V.results, agents: [], emailReady: true, canSchedule: true, plan: 'pro', maxAutomations: V.max || 5 })); }
    if (V.wait) await new Promise(x => setTimeout(x, V.wait));
    if (V.fail) { const e = new Error(V.fail); e.status = 409; throw e; }
    if (path === '/auto/read') { const ids = body.ids || []; V.results.forEach(r => { if (ids.includes(r.id)) { r.read = true; if (body.clear) r.cleared = Date.now(); } }); return { ok: true, n: ids.length }; }
    if (path === '/auto/update') { const x = V.items.find(i => i.id === body.id); if (!x) { const e = new Error('not found'); e.status = 404; throw e; }
      if (body.action === 'pause') x.active = false; if (body.action === 'resume') x.active = true;
      if (body.action === 'delete') V.items = V.items.filter(i => i !== x);
      if (body.action === 'stop') { const was = !!x.live; delete x.live; return { ok: true, stopped: was }; }
      return { ok: true, item: x }; }
    return { ok: true };
  };
});
const show = async (set) => {
  await page.evaluate(async (set) => {
    closeOvr(); Object.assign(window.__srv, { fail: null, wait: 0, down: false, max: 5 }, set || {}); window.__srv.asked = [];
    _crewAwayIds.clear(); _crewOpenAll = {}; await _autoRefresh(); setTab('chat'); setTab('crew');
  }, set);
  await page.waitForSelector('#crew-now .crw-box', { timeout: 15000 }); await page.waitForTimeout(150);
};
const rows = () => page.evaluate(() => window.__crewRows());
const text = (sel) => page.evaluate((sel) => { const e = document.querySelector(sel); return e && !e.hidden ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel);
const asked = (path) => page.evaluate((path) => window.__srv.asked.filter(a => a[0] === path).map(a => a[1]), path);
const toasts = () => page.evaluate(() => (document.getElementById('toast-wrap') || {}).innerText || '');
await page.evaluate(() => _loadCrewView());
await readsCrew(page);

section('Right under the box, and honest when nothing runs');
{
  await show({ items: [], results: [] });
  const p = await page.evaluate(() => { const box = document.querySelector('.cj-box'), now = document.getElementById('crew-now'), jobs = document.querySelector('#cj-grid');
    const after = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING); return { under: after(box, now), over: !jobs || after(now, jobs), needs: document.getElementById('mc-appr').hidden, always: document.getElementById('mc-sched').hidden }; });
  ok(p.under && p.over, 'under the Crew box, above the jobs to choose from', p);
  const t = await text('#crew-now');
  ok(/^Running now Nothing is running right now\. Turn on a job below, or tell AMV what to do above\.$/.test(t), 'nothing running says so, and what to do', t);
  ok(p.needs && p.always, 'and there is no empty heading for the rest', p);
}

section('Three places, and each job in one of them');
{
  await page.evaluate(() => { _bgQueue.tasks.length = 0; _bgQueue.tasks.push({ id: 'b1', title: 'Research flight prices', status: 'running', progress: 45, created: Date.now() - 95e3, started: Date.now() - 95e3 }); });
  const now = Date.now();
  const items = [
    { id: 'run', detail: 'Tell me every time the price of oil moves', active: true, next: now + 2 * H, repeat: 'hourly', approval: 'auto', live: { at: now - 40e3, step: 'read' }, runs: 9 },
    { id: 'due', detail: 'Check the tender board', active: true, next: now - 5000, repeat: 'daily', approval: 'auto', runs: 3 },
    { id: 'mail', detail: 'Daily inbox digest', active: true, next: now + 3 * H, repeat: 'daily', approval: 'auto', sched: { cad: 'daily', hour: 8, minute: 0, tz: 'UTC' }, runs: 12, spentUSD: 1.25, budgetUSD: 5, costUSD: 0.4 },
    { id: 'off', detail: 'Paused one', active: false, next: now - 5000, repeat: 'daily', approval: 'auto', runs: 2 },
    { id: 'bad', detail: 'Price watch', active: true, next: now + 5 * H, repeat: 'daily', approval: 'auto', runs: 4 },
    { id: 'once', detail: 'Buy the concert tickets', active: true, next: now + 26 * H, repeat: 'once', approval: 'auto' },
    { id: 'step', detail: 'Write the summary', active: true, waiting: true, repeat: 'once', approval: 'auto', step: { n: 2, of: 3 }, after: ['x'] },
    { id: 'need', detail: 'Read my calendar', active: true, next: now + 4 * H, repeat: 'daily', approval: 'auto', willNeed: [{ id: 'calendar', needs: 'Calendar', where: 'Connections' }] },
  ];
  const results = [
    { id: 'r1', autoId: 'mail', detail: 'Daily inbox digest', at: now - 40 * 60e3, outcome: 'emailed', out: 'Nine messages.', read: true, costUSD: 0.12 },
    { id: 'r2', autoId: 'bad', detail: 'Price watch', at: now - 3 * H, outcome: 'failed', kind: 'failed', out: 'The shop did not answer.', costUSD: 0.02 },
    { id: 'r3', autoId: 'gone', detail: 'Compare the two offers', at: now - 2 * H, outcome: 'in-app', out: '**The second one** is cheaper by 40.', costUSD: 0.3 },
    { id: 'r4', autoId: 'old', detail: 'Read last week', at: now - 5 * DAY, outcome: 'in-app', out: 'x', read: true },
    { id: 'r5', autoId: 'run', detail: 'Tell me every time the price of oil moves', at: now - 70 * 60e3, outcome: 'in-app', out: 'It rose.', costUSD: 0.01 },
  ];
  await show({ items, results });
  const r = await rows(), at = (words) => r.filter(x => x.t.includes(words)), one = (words) => at(words)[0] || {};
  ok(at('Research flight').length === 1 && one('Research flight').at === 'now' && one('Research flight').st === 'run' && /^Working… · 1 minute$/.test(one('Research flight').s) && !/%|45/.test(one('Research flight').s), 'work in this tab: that it works, and for how long - never a made-up share of it', one('Research flight'));
  ok(at('price of oil').some(x => x.at === 'now' && x.st === 'run' && /^Reading the accounts it uses/.test(x.s) && x.acts.includes('crewStop|run')), 'a job on AMV’s servers says the step it is at, and can be stopped', at('price of oil'));
  ok(!at('price of oil').some(x => x.part === 'Done'), 'what it found last time does not stand beside it while it runs again', at('price of oil'));
  /* Build 21 audit AMV21-81: due is not started. */
  ok(at('tender board').some(x => x.at === 'now' && x.st === 'queue' && /^Due .*not started yet/.test(x.s) && !x.acts.some(a => /crewStop/.test(a))), 'a job that is due is shown due, not started', at('tender board'));
  /* 26 hours from now is tomorrow, or the day after once it is past ten in the evening. */
  const later = await app.page.evaluate((h) => { const d = (t) => new Date(t).setHours(12, 0, 0, 0); return Math.round((d(Date.now() + 26 * h) - d(Date.now())) / 86400000); }, 3600e3);
  ok(one('concert tickets').part === 'Coming up' && one('concert tickets').s.endsWith(later === 1 ? ' · tomorrow' : ' · in 2 days') && at('concert tickets').length === 1, 'what runs once later is coming up, with its time', one('concert tickets'));
  ok(one('Write the summary').part === 'Coming up' && /^Step 2 of 3 · Waits for the step before it to finish/.test(one('Write the summary').s), 'so is the next step of a longer piece of work', one('Write the summary'));
  ok(one('Compare the two').part === 'Done' && one('Compare the two').st === 'done' && /^2 hours ago · The second one is cheaper by 40/.test(one('Compare the two').s) && one('Compare the two').acts.join() === 'crewOpenRun|r3,crewClear|done:job:gone', 'what is done says when and what came of it, opens it, and can be put away', one('Compare the two'));
  ok(!r.some(x => /Read last week/.test(x.t)), 'what was read days ago is not here any more', r.map(x => x.t));
  ok(at('Daily inbox').length === 1 && one('Daily inbox').at === 'always' && one('Daily inbox').on === true && /^Every day at 8:00.* · next in 3 hours · Sent to your email 40 minutes ago$/.test(one('Daily inbox').s), 'what repeats stands under Always on: how often, when next, and that its report went out by email - which is not said a second time under Done', at('Daily inbox'));
  ok(one('Paused one').at === 'always' && one('Paused one').on === false && /Paused/.test(one('Paused one').s), 'one that is off is there, off', one('Paused one'));
  ok(at('Price watch').some(x => x.at === 'needs' && x.st === 'fail' && /The shop did not answer/.test(x.s) && x.acts.includes('crewAgain|bad|r2')), 'a failure is under what needs them, with its reason and a way to try again', at('Price watch'));
  ok(at('Read my calendar').some(x => x.at === 'needs' && /It cannot run yet\. It needs: Calendar/.test(x.s) && x.acts.includes('crewFix|need')), 'so is a job that is missing an account, with Connect', at('Read my calendar'));
  const all = await page.evaluate(() => document.querySelector('.crew-page').innerText);
  ok(!/\$|\bspent\b|\bcosts?\b/i.test(all.slice(0, all.indexOf('Popular') > 0 ? all.indexOf('Popular') : undefined)), 'and nothing says what any of it costs', (all.match(/.{20}(\$|spent|cost).{20}/i) || [])[0]);
  const order = await page.evaluate(() => [...document.querySelectorAll('.crew-page .crw-h, .crew-page .crw-pt')].filter(h => h.offsetParent).map(h => h.textContent));
  ok(order.join() === 'Needs you,Running now,Coming up,Done,Always on', 'in that order, under five plain headings', order);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '.png', fullPage: false });
}

section('Stop stops one run; the job stays');
{
  await page.evaluate(() => { window.__srv.asked = []; });
  await page.click('[data-dact="crewStop"][data-darg="run"]'); await page.waitForTimeout(300);
  ok(JSON.stringify(await asked('/auto/update')) === '[{"id":"run","action":"stop"}]', 'the server is asked to stop that run, and nothing else', await asked('/auto/update'));
  const r = (await rows()).filter(x => x.t.includes('price of oil'));
  ok(!r.some(x => x.st === 'run') && r.some(x => x.at === 'always' && x.on === true), 'it runs no more, and the job is still on', r);
}

section('A switch moves when the server has said yes, not before');
{
  await page.evaluate(() => { window.__srv.asked = []; window.__srv.wait = 500; });
  const sw = '.cw-toggle[data-darg="srv|mail"]', state = () => page.evaluate((s) => { const b = document.querySelector(s); return b && [b.getAttribute('aria-checked'), b.disabled || b.getAttribute('aria-disabled') === 'true' || b.getAttribute('aria-busy') === 'true']; }, sw);
  await page.click(sw); await page.waitForTimeout(120);
  const mid = await state(); await page.click(sw, { force: true }).catch(() => {});
  await page.waitForFunction((s) => document.querySelector(s).getAttribute('aria-checked') === 'false', sw, { timeout: 5000 });
  ok(mid[0] === 'true' && mid[1], 'while it is asking, it still says on, and takes no second press', mid);
  ok((await asked('/auto/update')).length === 1 && (await asked('/auto/update'))[0].action === 'pause', 'one question, once', await asked('/auto/update'));
  await page.evaluate(() => { window.__srv.wait = 0; window.__srv.fail = 'the server refused it'; document.getElementById('toast-wrap').innerHTML = ''; });
  await page.click(sw); await page.waitForTimeout(300);
  ok((await state())[0] === 'false' && /That did not work\. The job is unchanged\./.test(await toasts()), 'refused, it stays where it was and says so', [await state(), await toasts()]);
  await page.evaluate(() => { window.__srv.fail = null; }); await page.click(sw); await page.waitForTimeout(300);
  ok((await state())[0] === 'true', 'and goes back on when it can', await state());
}

section('The X puts one away for good, and brings it back when that did not work');
{
  const shut = '[data-dact="crewClear"][data-darg="done:job:gone"]', there = async () => (await rows()).some(x => /Compare the two/.test(x.t));
  await page.evaluate(() => { window.__srv.asked = []; window.__srv.fail = 'no'; document.getElementById('toast-wrap').innerHTML = ''; });
  await page.click(shut); await page.waitForTimeout(300);
  ok(await there() && /so it is back in the list/.test(await toasts()), 'refused by the server, it is back, and that is said', await toasts());
  await page.evaluate(() => { window.__srv.fail = null; window.__srv.asked = []; });
  await page.click(shut); await page.waitForTimeout(300);
  ok(!await there() && JSON.stringify(await asked('/auto/read')) === '[{"ids":["r3"],"clear":true}]', 'cleared on the server, by its own id', await asked('/auto/read'));
  await page.evaluate(async () => { _crewAwayIds.clear(); await _autoRefresh(); setTab('chat'); setTab('crew'); }); await page.waitForTimeout(200);
  ok(!await there(), 'so another device, or tomorrow, does not show it again', true);
}

section('It keeps itself current, and keeps your place while it does');
{
  const ticks = await page.evaluate(() => typeof window._crewNowTick === 'function');
  await page.focus('.cw-toggle[data-darg="srv|bad"]');
  const said = await page.evaluate(async () => {
    const V = window.__srv, say = document.getElementById('crew-now-say'), was = say.textContent;
    V.items.find(x => x.id === 'due').live = { at: Date.now(), step: 'write' }; await _autoRefresh(); _crewShow();
    const started = say.textContent; await _autoRefresh(); _crewShow(); const again = say.textContent;
    delete V.items.find(x => x.id === 'due').live; Object.assign(V.items.find(x => x.id === 'due'), { next: Date.now() + 9e6 });
    V.results.push({ id: 'r9', autoId: 'due', detail: 'Check the tender board', at: Date.now(), outcome: 'in-app', out: 'Two new tenders.' });
    await _autoRefresh(); _crewShow(); return { was, started, again, ended: say.textContent, live: say.getAttribute('aria-live') || say.getAttribute('role'), focus: document.activeElement.getAttribute('data-darg') };
  });
  const r = (await rows()).find(x => /tender board/.test(x.t) && x.part === 'Done');
  ok(ticks && r && /^just now · Two new tenders/i.test(r.s), 'a result the server writes later appears without anybody touching the page', r);
  ok(/^(polite|status)$/.test(said.live) && /^Running now: .*tender board/.test(said.started) && said.again === said.started && /^Check the tender board\. just now\. Two new tenders\./i.test(said.ended), 'a screen reader hears that it started and that it ended, not every minute between', said);
  ok(said.focus === 'srv|bad', 'and the keyboard stays where it was', said.focus);
}

section('A job that is missing for a moment is not switched off');
{
  /* Each of the catalogue's jobs knows its number on the server. A list that comes back once without it
     - read from a copy that is behind - said the job was off. It takes two looks, two minutes apart. */
  const r = await page.evaluate(async () => {
    const V = window.__srv, j = _cjList()[0], keep = V.items.slice(), real = Date.now, on = () => { const x = _cwJobs().find(m => m.id === j.id); return !!(x && x.on); };
    V.items.push({ id: 'cat1', src: j.id, detail: String(j.prompt || j.title), active: true, repeat: 'daily', approval: 'auto', next: Date.now() + 9e6 });
    await _autoRefresh(); _crewShow(); const linked = on();
    V.items = keep; await _autoRefresh(); _crewShow(); const once = on();
    Date.now = () => real() + 60e3; _crewShow(); const soon = on();
    Date.now = () => real() + 3 * 60e3; _crewShow(); const later = on(); Date.now = real;
    return { linked, once, soon, later };
  });
  ok(r.linked, 'a job the server has is shown as on in the catalogue, whoever switched it on', r);
  ok(r.once && r.soon, 'one list without it changes nothing, nor a second a minute later', r);
  ok(!r.later, 'gone for longer than that, it is off', r);
}

section('An unreachable server is not an empty list');
{
  await page.evaluate(async () => { window.__srv.down = true; try { await _autoRefresh(); } catch (e) {} _crewShow(); });
  const t = await text('#crew-now');
  ok(/AMV’s servers could not be reached just now\. Your jobs have not stopped\. Try again/.test(t) && !/Nothing is running right now/.test(t), 'it says the jobs have not stopped, and offers to try again', t.slice(-200));
  ok((await rows()).some(x => x.at === 'always'), 'and the ones it knows of are still there', (await rows()).length);
  await page.evaluate(() => { window.__srv.down = false; }); await page.click('#crew-now [data-dact="mcReloadJobs"]'); await page.waitForTimeout(300);
  ok(!/could not be reached/.test(await text('#crew-now')), 'which reads them again', await text('#crew-now'));
}

section('Everything paused is said once, with the way back');
{
  await page.evaluate(() => { _setAutonomyPaused(true); _crewShow(); });
  const t = await text('#crew-now'), r = await rows();
  ok(/Autonomous work is paused\./.test(t) && await page.evaluate(() => !!document.querySelector('#crew-now [data-dact="resumeAllAutonomous"]')), 'it says so, with Resume all', t.slice(0, 200));
  ok(!r.some(x => /next in/.test(x.s)) && r.filter(x => x.part === 'Coming up' && !/^Step/.test(x.s)).every(x => /Paused/.test(x.s)), 'and no job promises a time it will not run at', r.map(x => x.s));
  await page.evaluate(() => { _setAutonomyPaused(false); _crewShow(); });
}

section('A long list stays short until it is asked for');
{
  const now = Date.now();
  await show({ max: 30, items: Array.from({ length: 14 }, (_, i) => ({ id: 'm' + i, detail: 'Job number ' + (i + 1), active: true, repeat: 'daily', approval: 'auto', next: now + (i + 1) * H })), results: [] });
  const n = async () => (await rows()).filter(x => x.at === 'always').length;
  const a = await n(); await page.click('[data-dact="crewShowAll"][data-darg="always"]'); await page.waitForTimeout(150);
  const b = await n();
  ok(a === 10 && b === 14, 'ten, then all fourteen', { a, b });
}

section('A notice opens the very run it was about, once');
{
  const now = Date.now();
  await show({ items: [{ id: 'mail', detail: 'Daily inbox digest', active: true, repeat: 'daily', approval: 'auto', next: now + H }], results: [{ id: 'rn', autoId: 'mail', detail: 'Daily inbox digest', at: now - 60e3, outcome: 'in-app', out: 'Three things need you.' }] });
  const r = await page.evaluate(async () => {
    history.replaceState(null, '', location.pathname + '?via=push&run=rn#/crew'); _crewPaint(); await new Promise(x => setTimeout(x, 300));
    const w = document.querySelector('#ovr .crw-win'), out = { run: w && w.getAttribute('data-run'), text: w ? w.innerText.replace(/\s+/g, ' ') : '', at: location.search + location.hash };
    closeOvr(); _crewPaint(); await new Promise(x => setTimeout(x, 200)); out.again = !!document.querySelector('#ovr .crw-win'); return out;
  });
  ok(r.run === 'rn' && /Three things need you/.test(r.text), 'the run is open, with what it made', r);
  ok(!/run=/.test(r.at) && !r.again, 'and closing it is the end of it: the address no longer asks for it', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('crew-shows-what-is-running') > 0) process.exitCode = 1;
done();
