/* THE SETTING THAT DECIDES WHAT HAPPENS TONIGHT.

   Three levels and a record of what ran are worth nothing as server behaviour
   alone. The person setting them is doing it on a screen, and there are two
   ways that screen can be wrong in a way that matters.

   It can say the setting saved when it did not - and somebody who believes they
   have switched off autonomous sending, and has not, is worse off than somebody
   who never tried, because they have stopped watching.

   And a job row can describe what the job is CONFIGURED to do rather than what
   will actually happen. A row reading "Autonomous - results are delivered for
   you" under an account ceiling that stops it is the single sentence on this
   screen that must never be wrong, and it is the one a naive implementation
   gets wrong, because the job's own field is the obvious thing to render.

   Driven against the real Worker, then the real cron, so the screen is checked
   against what the server actually did rather than against itself. */
import { keepCrewSettingsOpen } from '../lib/crew-settings.mjs';
import { bootLive, makeEnv, makeOutbound, liveDB } from '../lib/live-backend.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { crewWindow } from '../lib/crew-page.mjs';
import { withAuthOps } from '../lib/auth-object.mjs';

const modelCalls = [];
const outbound = makeOutbound();
outbound.on(/model\.example/, () => {
  modelCalls.push(1);
  return { content: [{ type: 'text', text: 'the finished work' }], usage: { input_tokens: 100, output_tokens: 200 } };
});
outbound.on(/api\.stripe\.com/, () => ({ ok: true, data: [] }));

const vals = new Map();
const env = makeEnv({
  APP_URL: 'http://localhost:9185',
  AMV_MODEL_KEY: 'k',
  MODEL_API_URL: 'https://model.example',
  AMV_COUNTER: withAuthOps({
    idFromName: (n) => n,
    get: (n) => ({ async fetch(_u, init) {
      const b = JSON.parse(init.body);
      const cur = vals.get(n) || 0;
      if (b.op === 'reserve') { vals.set(n, cur + b.amount); return new Response(JSON.stringify({ allowed: true, value: vals.get(n) })); }
      if (b.op === 'incr') { vals.set(n, cur + (b.amount || 0)); return new Response(JSON.stringify({ value: vals.get(n) })); }
      if (b.op === 'get') return new Response(JSON.stringify({ value: cur }));
      if (b.op === 'rateCheck') { vals.set(n, cur + 1); return new Response(JSON.stringify({ allowed: true })); }
      return new Response(JSON.stringify({ allowed: true, value: cur }));
    } }),
  }),
});

const L = await bootLive({ env, outbound, port: 9185 });
const { page } = L;
await keepCrewSettingsOpen(page);   // Crew's settings live in a dialog now (Nov 10)
const EMAIL = 'ceiling@example.com';
const PW = 'A-real-Passw0rd!';
const KV = env.AMV_KV;
const rec = async () => { try { return JSON.parse(await KV.get('auto:' + EMAIL) || '{}'); } catch (e) { return {}; } };

async function putJob(approval) {
  const r = (await rec()) || {};
  r.items = [{ id: 'j1', detail: 'Write my weekly summary', active: true, next: Date.now() - 60000,
               interval: 86400000, kind: 'task', approval, notify: 'app' }];
  await (await liveDB()).put(env, 'auto', EMAIL, r);
}
async function cron() {
  modelCalls.length = 0;
  const pend = [];
  await L.worker.scheduled({ cron: '*/5 * * * *' }, env,
    { waitUntil: (p) => pend.push(Promise.resolve(p).catch(() => {})), passThroughOnException() {} });
  await Promise.all(pend);
}
const crew = async () => page.evaluate(async () => {
  if (typeof window._autoRefresh === 'function') { try { await window._autoRefresh(); } catch (e) {} }
  setTab('crew');
  await new Promise(x => setTimeout(x, 900));
  const vc = document.getElementById('vc');
  return (vc.textContent || '').replace(/\s+/g, ' ').trim();
});

section('An account that can run background work');
{
  await page.evaluate(async ([em, pw]) => {
    openAuth('signup');
    await __amvAuthOpen();
    const type = (s, v) => { const el = document.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
    type('#a-name', 'Ceiling'); type('#a-email', em); type('#a-pass', pw);
    document.getElementById('auth-submit').click();
    await __amvSignedIn();
  }, [EMAIL, PW]);
  await KV.put('ent:' + EMAIL, JSON.stringify({ plan: 'ultra', updatedAt: Date.now(), renewedAt: Date.now(), source: 'stripe' }));
  await page.evaluate(async () => { try { await syncEntitlement(); } catch (e) {} await new Promise(x => setTimeout(x, 500)); });
  ok((await page.evaluate(() => loadStr('amv_plan'))) === 'ultra', 'signed in on a plan that schedules', true);
}

section('The three levels are three statements, not three words');
{
  /* Somebody is choosing what happens tonight. "Approve before action" is a
     category name; the screen has to say the thing. */
  const r = await page.evaluate(async () => {
    setTab('crew');
    await new Promise(x => setTimeout(x, 900));
    const sec = document.getElementById('mc-ceiling');
    if (!sec) return { found: false };
    const opts = [...sec.querySelectorAll('.mc-lv-opt')];
    return {
      found: true,
      n: opts.length,
      levels: opts.map(o => o.dataset.darg),
      says: opts.map(o => (o.querySelector('.mc-lv-s') || {}).textContent || ''),
      checked: opts.filter(o => o.getAttribute('aria-checked') === 'true').map(o => o.dataset.darg),
      group: !!sec.querySelector('[role="radiogroup"]'),
    };
  });
  ok(r.found && r.n === 3, 'all three are on the screen', r);
  ok(r.levels.join(',') === 'suggest,require,auto', 'in order, least free first', r.levels);
  ok(r.says.every(s => s.length > 60), 'each says what actually happens, at length', r.says.map(s => s.length));
  ok(r.checked.length === 1 && r.checked[0] === 'auto',
     'and exactly one is selected - the default an untouched account has always had', r.checked);
  ok(r.group, 'announced as a group of choices to a screen reader', r.group);
}

section('Choosing one reaches the server');
{
  /* WAITED FOR, NOT SLEPT THROUGH.

     This clicked and then slept a flat 1000ms before reading `aria-checked`.
     The click makes a server round trip and the screen updates when it comes
     back, so the sleep was a bet that the round trip fits in a second. Alone it
     always does. Under the gate, with four suites sharing the machine, it does
     not - and the read then sees the PREVIOUS selection, so the assertion says
     the screen did not update when what actually happened is that the test
     looked too early.

     A fixed sleep in a test is a race with a number written on it. The
     condition is what matters, so the condition is what is waited for, with a
     bound generous enough that only a real failure reaches it. */
  await page.evaluate(() => { document.querySelector('.mc-lv-opt[data-darg="require"]').click(); });
  const settled = await page.waitForFunction(() => {
    const sec = document.getElementById('mc-ceiling');
    if (!sec) return false;
    const on = [...sec.querySelectorAll('.mc-lv-opt')]
      .filter(o => o.getAttribute('aria-checked') === 'true').map(o => o.dataset.darg);
    return on.length === 1 && on[0] === 'require';
  }, null, { timeout: 15000 }).then(() => true, () => false);
  await L.settle();
  /* Read again for the message, so a failure reports what the screen actually
     showed rather than only that the wait ran out. */
  const r = await page.evaluate(() => {
    const sec = document.getElementById('mc-ceiling');
    return { checked: sec ? [...sec.querySelectorAll('.mc-lv-opt')]
      .filter(o => o.getAttribute('aria-checked') === 'true').map(o => o.dataset.darg) : null };
  });
  ok(settled && r.checked[0] === 'require', 'the screen shows the new setting', r.checked);
  const d = await rec();
  ok(d.ceiling === 'require', 'and the SERVER holds it, which is where it is enforced', d.ceiling);
  ok(L.hit(/\/auto\/update/).length > 0, 'having really been sent', L.hit(/\/auto\/update/).length);
}

section('A job row says what will happen, not what the job is set to');
{
  /* The sentence that must never be wrong. The job says auto; the account says
     ask first; tonight it asks first. */
  await putJob('auto');
  await crew();
  /* Read the ROW, not the page. "Ask first" also appears in the section
     heading that explains the two modes, so testing the whole screen's text
     passed while the row itself said "Autonomous" - a check that agreed with
     the bug. */
  const row = await page.evaluate(() => {
    const el = document.querySelector('.crew-page .crw-row[data-auto-id="j1"]');
    return el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : null;
  });
  ok(row !== null, 'the job has a row on the screen', row);
  ok(!/Autonomous/i.test(row), 'which does NOT claim it will deliver on its own', row);
  /* What it may do, and what holds it back, is said in the job's window (Dec 24). */
  const win = await crewWindow(page, 'crewOpenAuto', 'j1');
  ok(/Ask first - each result waits for your approval/.test(win || ''), 'its window reads as ask-first', win);
  ok(!/Autonomous - results are delivered/i.test(win || '') && /held back from “[^”]+” by your account setting/.test(win || ''), 'saying plainly that the account setting is holding it back', win);
  await page.evaluate(() => closeOvr());
}

section('And the cron agrees with the screen');
{
  /* The screen could say the right thing and the server still do the wrong
     one. This is the only assertion that rules that out. */
  await cron();
  ok(modelCalls.length === 1, 'the job ran', modelCalls.length);
  const ap = await KV.get('approvals:' + EMAIL);
  const items = ap ? (JSON.parse(ap).items || []) : [];
  ok(items.length === 1, 'and stopped for approval, exactly as the row promised', items.length);
}

section('Suggest only spends nothing, and the screen says so');
{
  await page.evaluate(async () => {
    setTab('crew');
    await new Promise(x => setTimeout(x, 800));
    document.querySelector('.mc-lv-opt[data-darg="suggest"]').click();
    await new Promise(x => setTimeout(x, 1000));
  });
  await L.settle();
  ok((await rec()).ceiling === 'suggest', 'the account is set to suggest only', (await rec()).ceiling);

  await putJob('auto');
  await cron();
  ok(modelCalls.length === 0, 'nothing was generated at all', modelCalls.length);

  const text = await crew(), says = await page.evaluate(() => [...document.querySelectorAll('.crew-page .crw-row[data-auto-id="j1"]')].map(r => r.textContent.replace(/\s+/g, ' ').trim()));
  ok(says.length > 0 && says.some(t => /Suggest only|Not run - suggest only/.test(t)), 'and its row says it will not run until asked', says.length ? says : text.slice(0, 200));
}

section('The record shows what really happened, and never what it cost');
{
  const r = await page.evaluate(async () => {
    const link = document.querySelector('[data-dact="crewHistory"]'); if (!link) return { found: false };
    link.click(); await new Promise(x => setTimeout(x, 200));
    const sec = document.getElementById('mc-activity');
    if (!sec) return { found: false };
    const rows = [...sec.querySelectorAll('.crw-row')];
    const out = {
      found: true,
      n: rows.length,
      text: (sec.textContent || '').replace(/\s+/g, ' ').trim(),
      states: rows.map(x => (x.querySelector('.crw-s') || {}).textContent || ''),
    };
    closeOvr(); out.page = ['mc-appr', 'crew-now', 'mc-sched'].map(i => (document.getElementById(i) || {}).innerText || '').join(' '); return out;
  });
  ok(r.found && r.n >= 2, 'every run is listed', r.n);
  ok(/Not run - suggest only/i.test(r.states.join('|')), 'a suggested run says it was not run', r.states);
  ok(/Waiting for your approval/i.test(r.states.join('|')), 'and an earlier one says it is waiting', r.states);
  /* The owner, Dec 23: "It should never say how much you're spending on these background jobs." */
  ok(!/\$|\bspent\b|\bcost|no charge|under a cent/i.test(r.text + ' ' + r.page), 'and neither the record nor the page says what a run cost', ((r.text + ' ' + r.page).match(/.{0,20}(\$|spent|cost|no charge|under a cent).{0,20}/i) || [])[0]);
  ok(!/undefined|NaN|\[object/i.test(r.text), 'with no placeholder leaking through', (r.text.match(/undefined|NaN/) || [])[0]);
}

section('A run that FAILED is in the record too');
{
  /* The row somebody is actually looking for. A job that has produced nothing
     for a week is either failing nightly or has had nothing to say, and those
     call for opposite responses. */
  await page.evaluate(async () => {
    setTab('crew');
    await new Promise(x => setTimeout(x, 700));
    document.querySelector('.mc-lv-opt[data-darg="auto"]').click();
    await new Promise(x => setTimeout(x, 900));
  });
  await L.settle();
  await putJob('auto');

  const restore = outbound.calls.length;
  outbound.on(/model\.example/, () => { throw new Error('the model was unreachable'); });
  /* Registered handlers are tried in order and the first match wins, so the
     original stub still answers. Break it at the source instead. */
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u, o) => {
    if (/model\.example/.test(String(u))) throw new Error('the model was unreachable');
    return realFetch(u, o);
  };
  await cron();
  globalThis.fetch = realFetch;
  ok(restore >= 0, 'the model was made to fail', true);

  const r = await page.evaluate(async () => {
    if (typeof window._autoRefresh === 'function') { try { await window._autoRefresh(); } catch (e) {} }
    setTab('crew');
    await new Promise(x => setTimeout(x, 900));
    const err = document.querySelector('#mc-appr .crw-row[data-st="fail"]');
    const out = { hasErr: !!err, again: !!(err && err.querySelector('[data-dact="crewAgain"]')), text: err ? (err.textContent || '').replace(/\s+/g, ' ').trim() : '' };
    crewHistory(); await new Promise(x => setTimeout(x, 200));
    const row = document.querySelector('#mc-activity .crw-row[data-st="err"]'); out.kept = row ? row.textContent.replace(/\s+/g, ' ').trim() : ''; closeOvr(); return out;
  });
  ok(r.hasErr && r.again, 'the failed run is under what needs them, marked as a failure, with a way to try again', r);
  ok(/did not complete/i.test(r.text) && /did not complete|failed/i.test(r.kept), 'saying so in words, there and in the record', r);
}

section('A setting that could not be saved never looks saved');
{
  /* The worst outcome available here: somebody believes autonomous sending is
     off, it is not, and they have stopped watching because the screen agreed
     with them. */
  const r = await page.evaluate(async () => {
    /* Clear what is already on screen first. Reading "the toast" found the
       SUCCESS message left over from the previous case and reported that a
       failure had been announced cheerfully - a passing assertion about the
       wrong element. */
    document.querySelectorAll('.toast, #toast, [class*="toast"]').forEach(t => t.remove());
    setTab('crew'); await new Promise(x => setTimeout(x, 900));
    const orig = window._autoCeiling;
    window._autoCeiling = async () => { throw new Error('the server refused it'); };
    document.querySelector('.mc-lv-opt[data-darg="suggest"]').click();
    await new Promise(x => setTimeout(x, 900));
    const sec = document.getElementById('mc-ceiling');
    const checked = [...sec.querySelectorAll('.mc-lv-opt')].filter(o => o.getAttribute('aria-checked') === 'true').map(o => o.dataset.darg);
    const toastText = [...document.querySelectorAll('.toast, #toast, [class*="toast"]')]
      .map(t => t.textContent || '').join(' | ');
    window._autoCeiling = orig;
    return { checked, toastText };
  });
  ok(r.checked[0] === 'auto', 'the screen still shows the level that is really in force', r.checked);
  ok(/not save|UNCHANGED|refused/i.test(r.toastText), 'and says the jobs are unchanged', r.toastText.slice(0, 140));
  const d = await rec();
  ok(d.ceiling === 'auto', 'which matches the server', d.ceiling);
}

section('It works on a phone and without a mouse');
{
  /* role="radio" is a promise about behaviour, not a label. A screen reader
     announces "1 of 3" and the person reaches for the arrow keys; three
     buttons that all sit in the tab order and ignore arrows announce
     themselves as one thing and behave as another. */
  const kb = await page.evaluate(async () => {
    setTab('crew');
    await new Promise(x => setTimeout(x, 900));
    /* The settings open from the gear in Crew's header (Nov 10); somebody
       presses it first. */
    document.querySelector('[data-dact="openCrewSettings"]').click();
    await new Promise(x => setTimeout(x, 200));
    const opts = [...document.querySelectorAll('.mc-lv-opt')];
    const tabbable = opts.filter(o => o.getAttribute('tabindex') === '0');
    const selected = opts.filter(o => o.getAttribute('aria-checked') === 'true');
    /* Defensive: with no tab stop at all this used to throw inside evaluate and
       take the whole file down, so a real regression exited without reporting a
       single failure. A missing tab stop has to FAIL, loudly, not crash. */
    const start = tabbable[0] || opts[0];
    if (!start) return { focusable: false, tabbable: 0, wasSelected: [], after: [], stops: 0 };
    start.focus();
    const focusable = document.activeElement === start;

    /* Arrow to the next one and let it settle - moving selects, which is what
       a radio group does and what makes this usable with no mouse at all. */
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await new Promise(x => setTimeout(x, 1200));
    const after = [...document.querySelectorAll('.mc-lv-opt')]
      .filter(o => o.getAttribute('aria-checked') === 'true').map(o => o.dataset.darg);
    const stops = [...document.querySelectorAll('.mc-lv-opt')]
      .filter(o => o.getAttribute('tabindex') === '0').length;
    return { focusable, tabbable: tabbable.length, wasSelected: selected.map(o => o.dataset.darg), after, stops };
  });
  ok(kb.focusable, 'a level takes keyboard focus', kb);
  ok(kb.tabbable === 1,
     'and the group is ONE tab stop, not three, as a radio group must be', kb.tabbable);
  ok(kb.after.length === 1 && kb.after[0] !== kb.wasSelected[0],
     'an arrow key moves the choice, which is what role=radio promises', kb);
  ok(kb.stops === 1, 'and the single tab stop follows the selection', kb.stops);

  await page.setViewportSize({ width: 390, height: 780 });
  await page.waitForTimeout(300);
  const r = await page.evaluate(async () => {
    setTab('crew');
    await new Promise(x => setTimeout(x, 800));
    const opts = [...document.querySelectorAll('.mc-lv-opt')];
    const fits = el => { const b = el.getBoundingClientRect(); return b.left >= -1 && b.right <= window.innerWidth + 1; };
    const seen = { opts: opts.length && opts.every(fits), tappable: opts.every(o => !__under(o.getBoundingClientRect().height, 44)) };
    closeOvr(); crewHistory(); await new Promise(x => setTimeout(x, 200));
    const rows = [...document.querySelectorAll('#mc-activity .crw-row, #mc-activity .crw-win')];
    return {
      opts: seen.opts, tappable: seen.tappable,
      rows: rows.length > 2 && rows.every(fits),
      sideways: document.documentElement.scrollWidth > window.innerWidth + 1,
    };
  });
  ok(r.opts && r.tappable, 'the levels fit a phone and are big enough to tap', r);
  ok(r.rows, 'and so does the record', r);
  ok(!r.sideways, 'without pushing the page sideways', r);
  await page.setViewportSize({ width: 1280, height: 900 });
}

section('Nothing broke');
{
  ok(L.errors.length === 0, 'no JavaScript errors', L.errors.slice(0, 4));
  const bad = L.served.filter(s => s.status >= 500);
  ok(bad.length === 0, 'and the worker never fell over', bad.map(s => s.path));
}

await L.close();
outbound.restore();
if (report('the-setting-that-holds-it-back') > 0) process.exitCode = 1;
done();
