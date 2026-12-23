/* A SCREEN DRAWS WHAT IT WILL KEEP (Nov 22).

   The owner: "you click it and it shows something, then instantly changes in
   the first second". Measured at 4x CPU on slow 4G: Crew drew its categories
   from a small built-in list ("All 126, Money 20") and two seconds later from
   the country's catalogue ("All 23,052, Money 745"), five more chips pushing
   in; Tasks, Usage and Help each opened on "Loading…" for a moment. The
   catalogue, Usage and Help are now fetched while the page is idle, and a
   Crew opened before its country's list arrives holds the chip row with
   blanks instead of numbers that are about to change. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

/* Every text the screen shows in its first three seconds, frame by frame. */
const states = (p, tab) => p.evaluate(async (tab) => {
  const seen = []; let last = null;
  const sig = () => { const el = document.getElementById('vc'); return el ? (el.innerText || '').replace(/\s+/g, ' ') : ''; };
  const t0 = performance.now(); setTab(tab);
  await new Promise(res => { const tick = () => { const s = sig(); if (s !== last) { seen.push({ ms: Math.round(performance.now() - t0), s }); last = s; } if (performance.now() - t0 < 3000) requestAnimationFrame(tick); else res(); }; requestAnimationFrame(tick); });
  return seen;
}, tab);
const chipsOf = (s) => (s.match(/All [\d,]+ Popular [\d,]+[^📬🚨]*/) || [''])[0];

section('Opened after the page has settled: Crew, Tasks, Usage and Help draw once');
{
  const app = await bootApp({ tab: 'chat' });
  await app.page.waitForTimeout(3500);
  for (const tab of ['crew', 'tasks', 'usage', 'help']) {
    await app.page.evaluate(() => setTab('chat')); await app.page.waitForTimeout(300);
    const s = await states(app.page, tab);
    ok(s.length === 1, `${tab}: the first thing drawn is the screen itself, not a stand-in`, s.map(x => x.ms + 'ms ' + x.s.slice(0, 90)));
  }
  await app.close();
}

section('Opened at once, before the country’s list has arrived');
{
  const app = await bootApp({ tab: 'chat', beforeLoad: async (page) => {
    /* The country's file is slow to arrive: the case the prefetch cannot cover. */
    await page.route(/\/countries\/[A-Z]{2}\.json$/, async (r) => { await new Promise(x => setTimeout(x, 2000)); r.continue(); });
  } });
  const s = await states(app.page, 'crew');
  const numbers = s.map(x => chipsOf(x.s)).filter(Boolean);
  ok(new Set(numbers).size <= 1, 'the category counts are drawn once, never a small set first and the real one after', numbers);
  ok(await app.page.evaluate(() => !document.querySelector('.cj-chip-wait') && !!document.querySelector('#cj-cats .cj-chip')), 'and the real chips are there once it arrives');
  await app.close();
}

/* The cards did what the chips had stopped doing: the jobs for everywhere first,
   under a heading that named the country, and the country's own a moment later
   (Dec 22, found by a slow machine and not by a person). */
const cards = (p, ms) => p.evaluate(async (ms) => {
  const seen = []; let last = null; const t0 = performance.now(); setTab('crew');
  await new Promise(res => { const tick = () => {
    const g = document.getElementById('cj-grid'), blank = g ? g.querySelectorAll('.cj-blank').length : 0, first = g ? [...g.querySelectorAll('.cj-card-t')].slice(0, 6).map(e => e.textContent.trim()).filter(Boolean).join(' | ') : '';
    const s = blank ? 'waiting' : first; if (s && s !== last) { seen.push({ ms: Math.round(performance.now() - t0), s, h: g.offsetHeight }); last = s; }
    if (performance.now() - t0 < ms) requestAnimationFrame(tick); else res(); }; tick(); });
  return seen;
}, ms);
section('The jobs under them hold their place too');
{
  /* Held until Crew has been open for half a second. It used to arrive half a second
     after it was asked for, and on a slower start that was before Crew was opened. */
  let come; const held = new Promise(r => { come = r; });
  const app = await bootApp({ tab: 'chat', beforeLoad: async (page) => { await page.route(/\/countries\/[A-Z]{2}\.json$/, async (r) => { await held; r.continue(); }); } });
  setTimeout(come, 500);
  const s = await cards(app.page, 5500);
  ok(s.length === 2 && s[0].s === 'waiting' && s[1].s !== 'waiting', 'blank cards, and then the jobs that stay: never one list and then another', s.map(x => x.ms + 'ms ' + x.s.slice(0, 80)));
  ok(s.length === 2 && Math.abs(s[0].h - s[1].h) <= 2, 'and the blanks are the size of what takes their place, so nothing below them moves', s.map(x => x.h));
  await app.close();
}
{
  const app = await bootApp({ tab: 'chat', beforeLoad: async (page) => { await page.route(/\/countries\/[A-Z]{2}\.json$/, async () => {}); } });      // never answered
  const s = await cards(app.page, 5200);
  ok(s.length === 2 && s[0].s === 'waiting' && s[1].ms > 3500 && s[1].ms < 4900, 'a list that never comes is not waited for long: the jobs for everywhere are shown', s.map(x => x.ms + 'ms ' + x.s.slice(0, 80)));
  await app.page.evaluate(() => { const q = document.getElementById('cx-q'); q.value = 'news'; q.dispatchEvent(new Event('input', { bubbles: true })); }); await app.page.waitForTimeout(300);
  ok(await app.page.evaluate(() => document.querySelectorAll('#cj-grid .cj-card').length > 0), 'and a search is answered from what is here');
  await app.close();
}

if (report('a-screen-draws-what-it-will-keep') > 0) process.exitCode = 1;
done();
