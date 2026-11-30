/* STOP CAN BE PRESSED, AND ONLY STOPS WHAT IS ON SCREEN.

   Two defects, found by driving the composer while an answer was running:

   1. The answer's own chat showed the Stop button DISABLED. renderChatMsgs set
      `snd.disabled = S.busy`, a rule from before the Send button became Stop -
      so the square was drawn and a click on it did nothing. Escape still worked;
      a mouse or a finger had no way to stop an answer.

   2. In ANOTHER chat the button was drawn as Send but its click handler asked
      only "is anything busy?", so pressing Send there stopped the answer in a
      chat the person could not see. Enter did nothing at all, with no word why.

   Now the button is Stop only in the chat that is answering, and is never
   disabled; elsewhere it is Send, and sending says where the answer is running,
   keeps what was typed, and offers to go there. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;

/* A request that never ends on its own - only an abort ends it. */
const hang = () => page.evaluate(() => {
  AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
  window.__calls = 0;
  /* The send pacing guard is not under test here. */
  try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {}
  window.fetch = (url, opts) => {
    if (!/\/v1\/messages/.test(String(url))) return Promise.resolve({ ok: true, status: 200, headers: new Headers(), json: async () => ({}) });
    window.__calls++;
    return new Promise((_, rej) => { opts?.signal?.addEventListener('abort', () => { const e = new Error('aborted'); e.name = 'AbortError'; rej(e); }); });
  };
});
const button = () => page.evaluate(() => { const b = document.getElementById('snd'); return { disabled: b.disabled, stop: b.classList.contains('stop'), label: b.getAttribute('aria-label') }; });

section('In the chat that is answering, Stop is a button that works');
{
  await hang();
  const A = await page.evaluate(async () => { newChat(); document.getElementById('mta').value = 'first'; sendMsg(); await new Promise(r => setTimeout(r, 300)); return S.cur; });
  const b = await button();
  ok(b.stop && b.label === 'Stop generating', 'the button is Stop', JSON.stringify(b));
  ok(b.disabled === false, 'and it is not disabled', b.disabled);
  await page.click('#snd', { timeout: 3000 });
  await page.waitForFunction(() => !S.busy, null, { timeout: 5000 }).catch(() => {});
  ok(await page.evaluate(() => S.busy) === false, 'a real click stops the answer', '');
  ok(await page.evaluate(a => S.cur === a, A), 'and the chat stays where it was', '');
}

section('Another chat answers at the same time, and Stop stops only its own');
{
  /* Build 20 audit A01/A02: one answer per chat, any number of chats. */
  await hang();
  const A = await page.evaluate(async () => { newChat(); document.getElementById('mta').value = 'first'; sendMsg(); await new Promise(r => setTimeout(r, 300)); return S.cur; });
  await page.evaluate(async () => { newChat(); await new Promise(r => setTimeout(r, 200)); });
  const b = await button();
  ok(!b.stop && b.label === 'Send message', 'the other chat shows Send', JSON.stringify(b));
  await page.evaluate(() => { try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {} });
  await page.fill('#mta', 'second');
  await page.click('#snd', { timeout: 3000 });
  await page.waitForTimeout(400);
  const r = await page.evaluate(a => ({ B: S.cur, turns: [..._TURNS.keys()], hasA: _TURNS.has(a), hasB: _TURNS.has(S.cur),
    calls: window.__calls, typed: document.getElementById('mta').value, msgs: (getMsgs() || []).length }), A);
  ok(r.calls === 2, 'the second chat sends its own request', r.calls);
  ok(r.hasA && r.hasB && r.turns.length === 2, 'and both chats are answering at once', JSON.stringify(r));
  ok(r.typed === '' && r.msgs >= 1, 'the message left the box and is in the second chat', r.typed);
  const b2 = await button();
  ok(b2.stop, 'here the button is now Stop, for this chat', JSON.stringify(b2));

  await page.click('#snd', { timeout: 3000 });
  await page.waitForFunction(a => !_TURNS.has(S.cur), A, { timeout: 5000 }).catch(() => {});
  const s2 = await page.evaluate(a => ({ hasA: _TURNS.has(a), hasB: _TURNS.has(S.cur), busy: S.busy }), A);
  ok(!s2.hasB, 'Stop ends the answer in this chat', JSON.stringify(s2));
  ok(s2.hasA && s2.busy === true, 'and the first chat is still answering', JSON.stringify(s2));

  await page.evaluate(a => loadConv(a), A);
  await page.waitForTimeout(200);
  ok((await button()).stop, 'in the first chat the button is Stop', '');
  await page.click('#snd', { timeout: 3000 });
  await page.waitForFunction(() => !S.busy, null, { timeout: 5000 }).catch(() => {});
}

section('When the answer ends, it no longer belongs to any chat');
{
  ok(await page.evaluate(() => S.busy === false && _TURNS.size === 0), 'no chat is answering, and nothing says otherwise', '');
  ok((await button()).stop === false, 'and the button is Send', '');
}

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
