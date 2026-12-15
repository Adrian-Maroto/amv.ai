/* A MADE THING IS EXPLAINED (owner, Dec 9).

   "Plan my trip to China" came back as "Monday: Lijiang. Tuesday: Dali." The
   instructions pushed hard for brevity and said nothing about presenting
   something made. They now say: open with what was made and why, write each
   part as prose - what to do, how, why it was chosen, what makes it worth it -
   explain a chart or a table after it, close with the practical notes, and
   stay short only when asked to.

   That part of the instructions (how to write every piece the page draws,
   and this rule) moved out of the page into workspace-prompt.js, fetched
   when the page is idle and awaited before a turn is sent. Measured here on
   the wire: what the real send puts in the request's system prompt. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const user = { name: 'S', email: 's@x.com', ini: 'S' };
const app = await bootApp({ tab: 'chat', user });
const { page, errors } = app;
const stubSend = () => page.evaluate(() => {
  AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
  window.__sys = [];
  const enc = new TextEncoder(), sse = (o) => enc.encode('data: ' + JSON.stringify(o) + '\n\n');
  window.fetch = async (url, opts) => {
    if (!/\/v1\/messages/.test(String(url))) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    try { window.__sys.push(JSON.parse(opts.body).system); } catch (e) {}
    const stream = new ReadableStream({ start(c) {
      c.enqueue(sse({ type: 'message_start', message: { model: 'm', usage: { input_tokens: 5, output_tokens: 0 } } }));
      c.enqueue(sse({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }));
      c.enqueue(sse({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'A plan.' } }));
      c.enqueue(sse({ type: 'content_block_stop', index: 0 }));
      c.enqueue(sse({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 3 } }));
      c.enqueue(sse({ type: 'message_stop' })); c.close(); } });
    return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  };
});
const ask = (q) => page.evaluate(async (q) => {
  try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {}
  newChat(); document.getElementById('mta').value = q; await sendMsg();
  await new Promise(r => setTimeout(r, 150));
  const s = window.__sys[window.__sys.length - 1];
  return typeof s === 'string' ? s : JSON.stringify(s || '');
}, q);

section('The instructions are fetched apart, without holding up the page');
const early = await page.evaluate(async () => { for (let i = 0; i < 60 && !window._SYS_WORKSPACE; i++) await new Promise(r => setTimeout(r, 100)); return !!window._SYS_WORKSPACE; });
ok(early, 'the workspace part arrives on its own once the page is idle, before anything is sent', early);
ok(await page.evaluate(() => typeof SYS === 'string' && !SYS.includes('```chart') && SYS.includes('ACCURACY')), 'the page itself carries the core rules, not the pieces', true);

section('A turn carries the rule for presenting something made');
await stubSend();
const sys = await ask('Plan my trip to China');
ok(/WHEN YOU MAKE OR PLAN SOMETHING/.test(sys) && /never a bare line like \\?"Monday: Lijiang\\?"/.test(sys), 'the system prompt says a made thing is explained, not listed bare', sys.slice(sys.indexOf('WHEN YOU MAKE'), sys.indexOf('WHEN YOU MAKE') + 200));
ok(/why you chose it over the alternatives/.test(sys) && /what to book ahead/.test(sys), 'what to do, how, why, and the practical notes', true);
ok(/short and bare only when the person asks for that/.test(sys), 'and short only when that is asked for', true);
ok(/```chart/.test(sys) && /```quiz/.test(sys) && /ACCURACY/.test(sys), 'with the pieces and the core rules, all in the one prompt', true);
/* Dec 15 (owner, queue 32): answers shaped like the leading assistants'. */
ok(/THE SHAPE OF A LONGER ANSWER/.test(sys) && /short paragraphs of two to four sentences/.test(sys) && /\*\*Why 90%\?\*\*/.test(sys), 'a longer answer: short paragraphs, a heading per part, a bold lead-in like "Why 90%?"', true);
ok(/estimate, a score or a chance is shown as a gauge/.test(sys) && /flowchart/.test(sys) && /A short answer stays short/.test(sys), 'an estimate as a gauge, steps as a flowchart, and a short answer left short', true);

section('If the part cannot be fetched, the turn is still sent');
/* Service workers blocked, so the refusal below is what the page meets. */
const app2 = await bootApp({ tab: 'chat', user, blockServiceWorkers: true });
await app2.page.context().route('**/workspace-prompt.js', (r) => r.abort());
await app2.page.reload({ waitUntil: 'load' });
await app2.page.waitForFunction(() => typeof sendMsg === 'function' && typeof goApp === 'function', null, { timeout: 20000 });
await app2.page.evaluate((u) => { S.user = u; goApp(); setTab('chat'); document.getElementById('ck')?.remove(); }, user);
const p2 = app2.page;
await p2.evaluate(() => {
  AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't'; window.__sys = [];
  const enc = new TextEncoder(), sse = (o) => enc.encode('data: ' + JSON.stringify(o) + '\n\n');
  window.fetch = async (url, opts) => {
    if (!/\/v1\/messages/.test(String(url))) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    try { window.__sys.push(JSON.parse(opts.body).system); } catch (e) {}
    const stream = new ReadableStream({ start(c) { c.enqueue(sse({ type: 'message_start', message: { model: 'm', usage: { input_tokens: 1, output_tokens: 0 } } }));
      c.enqueue(sse({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } })); c.enqueue(sse({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Ok.' } }));
      c.enqueue(sse({ type: 'content_block_stop', index: 0 })); c.enqueue(sse({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 1 } })); c.enqueue(sse({ type: 'message_stop' })); c.close(); } });
    return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  };
});
const off = await p2.evaluate(async () => {
  try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {}
  newChat(); document.getElementById('mta').value = 'hello'; await sendMsg();
  await new Promise(r => setTimeout(r, 150));
  const s = window.__sys[window.__sys.length - 1]; const t = typeof s === 'string' ? s : JSON.stringify(s || '');
  return { sent: window.__sys.length, core: /ACCURACY/.test(t), pieces: /```chart/.test(t), answer: (getCurConv().msgs.slice(-1)[0] || {}).c };
});
ok(off.sent === 1 && off.core && !off.pieces && off.answer === 'Ok.', 'it goes with the core rules, and the answer comes back', off);
await app2.close?.();

ok(errors.length === 0, 'no console errors along the way', errors);
if (report('a-made-thing-is-explained') > 0) process.exitCode = 1;
done();
