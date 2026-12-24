/* INTEGRATIONS DRAWS ONCE (Nov 23).

   The owner: "you click it and it shows something then instantly changes in
   the first second". The services used worldwide arrive in a file of their
   own; read while the app is idle, Connections draws every topic with them
   in the frame it opens, instead of growing and recounting a moment later.

   Build 26 audit A041: Connections no longer adds the country's services -
   it lists what is offered - so it is held to the same rule.

   Dec 24: the list is two files of its own and what this account has
   connected is asked of the server, so a page opened before they are here is
   its heading and the shape of the list first, and then the list, whole. A
   list that is there never changes by itself, whichever way it came. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { offerOnPage } from '../lib/offer.mjs';

const app = await bootApp({ tab: 'chat', blockServiceWorkers: true });
const p = app.page;
await p.evaluate(() => _cwSetCountry('US'));
/* The idle prefetch: the country's file and the worldwide services. */
await p.waitForFunction(() => typeof window.ccFillIntegrations === 'function', null, { timeout: 20000 }).catch(() => {});
await p.waitForTimeout(4000);
await offerOnPage(p, '*');

/* What stands on Connections, frame by frame for a second and a half: the shape of the list, or how
   many boxes Email and Files hold, with whether there is more of each. */
const frames = () => p.evaluate(async () => {
  const seen = [], one = (t) => { const s = document.querySelector('#int-catalog [data-topic="' + t + '"]'); return s ? s.querySelectorAll('.cnl-row').length + (s.querySelector('.cnl-more') ? '+' : '') : 'none'; };
  setTab('integrations');
  for (const t0 = performance.now(); performance.now() - t0 < 1500;) {
    const now = document.querySelector('#vc .vi-conn[aria-busy]') ? 'its shape' : 'email ' + one('email') + ', files ' + one('files') + ', ' + document.querySelectorAll('#int-catalog .cnl-row').length + ' in all' + (document.querySelector('#conn-sec:not([hidden])') ? ', yours above it' : '');
    if (seen[seen.length - 1] !== now) seen.push(now);
    await new Promise(r => requestAnimationFrame(r));
  }
  return seen;
});
const whole = (x) => /^email [1-9]\d*\+?, files [1-9]\d*\+?, [1-9]\d+ in all$/.test(x || '');

section('Opened for the first time: the shape of the list at most once, then the whole list, once');
{
  const seen = await frames();
  ok(seen.length === (seen[0] === 'its shape' ? 2 : 1) && whole(seen[seen.length - 1]), 'it is drawn once, as it stays', seen);
}

section('Opened again: the list in the first frame, and it is the same one');
{
  await p.evaluate(() => setTab('chat')); const seen = await frames();
  ok(seen.length === 1 && whole(seen[0]), 'nothing is waited for and nothing changes', seen);
  const nf = await p.evaluate(() => document.querySelectorAll('#int-catalog .int-card[data-cc], #int-catalog .int-ph').length);
  ok(nf === 0, 'and no country service or placeholder is added to Connections', nf);
}

section('What this account has connected is still on its way: the shape stands until it is here, then all of it at once');
{
  /* Everything above is in the browser already, so it never waits. Here the server takes a third of a second,
     the way it does on a refresh. */
  await p.evaluate(() => {
    setTab('chat'); _clWait = 0; _connTried = ''; _connState = { state: 'idle', data: null, err: '' };
    Object.defineProperty(AMV_API, 'live', { configurable: true, get: () => true });
    AMV_API.connectList = async () => { await new Promise(r => setTimeout(r, 350)); return { ok: true, configured: true, providers: [], items: [{ id: 'c1', provider: 'google', name: 'Google', account: 'sam@example.com', scopes: ['calendar.read'], at: Date.now() }] }; };
  });
  const seen = await frames();
  ok(seen.length === 2 && seen[0] === 'its shape' && whole((seen[1] || '').replace(', yours above it', '')), 'its shape, then the list, and nothing after it', seen);
  ok(/, yours above it$/.test(seen[1] || ''), 'with what is connected already standing in it', seen);
}

section('Tasks too: its list in the frame it opens, no Loading line first');
{
  await p.evaluate(() => setTab('chat'));
  const seen = await p.evaluate(async () => {
    const out = new Set(); setTab('tasks');
    for (let i = 0; i < 30; i++) { out.add(document.querySelectorAll('#tk2-body .tk-row').length + ':' + !!document.querySelector('#tk2-body .tk2-wait')); await new Promise(r => requestAnimationFrame(r)); }
    return [...out];
  });
  ok(seen.length === 1 && /^[1-9]\d*:false$/.test(seen[0]), 'one frame, already the list', seen);
}

await app.close();
report(); done();
