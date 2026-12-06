/* TOKEN COUNTS ARE THE PROVIDER'S LAST WORD (Build 21 audit AMV21-136).

   The shared completion reader took input only from the opening frame and
   the chat read the same way, so an engine that reports its counts at the
   end - a partner engine - read as 0 input. Both page readers are fed the
   same frames the server's reader is (tests/worker/partner-engines-are-sold-
   as-amv): counts at the start, in the delta, only at the very end, repeated
   running totals, and none at all. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;

const CASES = {
  start: [{ type: 'message_start', message: { usage: { input_tokens: 1250, output_tokens: 1 } } }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 32 } }],
  delta: [{ type: 'message_start', message: { usage: {} } }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { input_tokens: 1250, output_tokens: 32 } }],
  end:   [{ type: 'message_start', message: { usage: {} } }, { type: 'message_delta', delta: { stop_reason: 'end_turn' } }, { type: 'message_stop', usage: { input_tokens: 1250, output_tokens: 32 } }],
  dup:   [{ type: 'message_start', message: { usage: { input_tokens: 1250 } } }, { type: 'message_delta', usage: { output_tokens: 10 } }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 32 } }, { type: 'message_stop', usage: { output_tokens: 32 } }],
  none:  [{ type: 'message_start', message: {} }, { type: 'message_delta', delta: { stop_reason: 'end_turn' } }],
};

const r = await page.evaluate(async (CASES) => {
  const enc = new TextEncoder();
  const body = (frames) => {
    const text = [frames[0], { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Hello.' } }, { type: 'content_block_stop', index: 0 }, ...frames.slice(1)]
      .map(o => 'event: ' + o.type + '\ndata: ' + JSON.stringify(o) + '\n\n').join('') + (frames.some(f => f.type === 'message_stop') ? '' : 'event: message_stop\ndata: {"type":"message_stop"}\n\n');
    return new Response(new ReadableStream({ start(c) { c.enqueue(enc.encode(text)); c.close(); } }), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  };
  const shared = {};
  for (const [k, f] of Object.entries(CASES)) shared[k] = (await _aiReadStream(body(f))).usage;
  /* The chat's own reader, through a real send. */
  AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
  const chat = {};
  const rec0 = AEGIS.recordUsage;
  for (const [k, f] of Object.entries(CASES)) {
    let got = null;
    AEGIS.recordUsage = (m, i, o) => { got = [i, o]; };
    window.fetch = async (url) => /\/v1\/messages/.test(String(url)) ? body(f) : new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {}
    newChat();
    document.getElementById('mta').value = 'Say hello (' + k + ')';
    await sendMsg();
    for (let i = 0; i < 60 && _busyHere(); i++) await new Promise(x => setTimeout(x, 50));
    chat[k] = got;
  }
  AEGIS.recordUsage = rec0;
  return { shared, chat };
}, CASES);

section('The shared completion reader');
ok(r.shared.start.input_tokens === 1250 && r.shared.start.output_tokens === 32, 'counts at the start: 1,250 in, 32 out', r.shared.start);
ok(r.shared.delta.input_tokens === 1250 && r.shared.delta.output_tokens === 32, 'counts in the delta: 1,250 in, not 0', r.shared.delta);
ok(r.shared.end.input_tokens === 1250 && r.shared.end.output_tokens === 32, 'counts only at the very end: 1,250 in', r.shared.end);
ok(r.shared.dup.output_tokens === 32, 'running totals repeated: 32, not their sum', r.shared.dup);
ok(r.shared.none.input_tokens === null && r.shared.none.output_tokens === null, 'no counts: unknown, not 0', r.shared.none);

section('The chat');
ok(JSON.stringify(r.chat.start) === '[1250,32]' && JSON.stringify(r.chat.delta) === '[1250,32]' && JSON.stringify(r.chat.end) === '[1250,32]', 'records 1,250 in and 32 out wherever the counts came', r.chat);
ok(JSON.stringify(r.chat.dup) === '[1250,32]', 'and 32 out when running totals repeat', r.chat.dup);

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
