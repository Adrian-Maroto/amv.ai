/* WAITING DOES NOT REDRAW THE CHAT (docs/CHAT-AUDIT.md, finding 16).

   Streamed words already update only the message being written, once a
   frame. But while AMV waited for the first word, the rotating status
   ("Thinking...", "Contemplating...") redrew the WHOLE conversation every
   1.4s - measured Dec 9 at ~200ms a time on a 30-message chat at 4x CPU,
   felt as lag while typing. Now only the status line changes. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'A', email: 'a@x.com', ini: 'A' } });
const p = app.page;
const r = await p.evaluate(async () => {
  const realFetch = window.fetch;
  const enc = new TextEncoder();
  window.fetch = async (url, opts) => {
    if (opts && opts.body && String(url).includes('/v1/')) {
      const steps = [[0, { type: 'message_start', message: { usage: { input_tokens: 1 } } }],
        [4500, { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }],
        [0, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Done.' } }],
        [0, { type: 'content_block_stop', index: 0 }], [0, { type: 'message_stop' }]];
      const body = new ReadableStream({ async start(c) { for (const [ms, ev] of steps) { if (ms) await new Promise(x => setTimeout(x, ms)); c.enqueue(enc.encode('data: ' + JSON.stringify(ev) + '\n\n')); } c.close(); } });
      return new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
    }
    return realFetch(url, opts);
  };
  /* The engine must be reachable, or the turn stops at "not connected". */
  saveStr('amv_api_base', 'https://engine.test'); saveStr('amv_api_token', 'tok');
  _TURNS.clear(); S.busy = false;
  if (typeof quotaUnlock === 'function') quotaUnlock();
  try { AEGIS.check = () => ({ ok: true }); } catch (e) {}
  saveStr('amv_cap_websearch', '0'); saveStr('amv_plan', 'ultra');
  const c = newConvObj('Long chat'); c.msgs = [];
  for (let i = 0; i < 15; i++) c.msgs.push({ r: 'u', c: 'Question ' + i }, { r: 'a', c: 'An answer with **some** text and a list:\n\n- one\n- two', model: S.model });
  S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
  await new Promise(x => setTimeout(x, 300));
  const real = renderChatMsgs, renders = [], seen = [];
  renderChatMsgs = function () { renders.push(performance.now()); return real.apply(this, arguments); };
  const t0 = performance.now();
  const poll = setInterval(() => { const s = [...document.querySelectorAll('#cm .mb.ai .ai-working-shimmer')].pop(); if (s && seen[seen.length - 1] !== s.textContent) seen.push(s.textContent); }, 200);
  document.getElementById('mta').value = 'A new question';
  const sent = sendMsg();
  await new Promise(x => setTimeout(x, 4200));
  clearInterval(poll);
  const during = renders.filter(t => t - t0 > 1200 && t - t0 < 4200).length;
  await sent;
  renderChatMsgs = real;
  const last = getMsgs()[getMsgs().length - 1];
  return { during, seen, answer: last && last.c };
});

section('While it waits, only the status line changes');
ok(r.seen.length >= 3, 'the status keeps changing while it waits', r.seen);
ok(r.during === 0, 'and the conversation is not redrawn for it', r.during);
ok(r.answer === 'Done.', 'then the answer arrives as usual', r.answer);
ok(app.errors.length === 0, 'no page errors', app.errors.slice(0, 3));
await app.close();
report();
done();
