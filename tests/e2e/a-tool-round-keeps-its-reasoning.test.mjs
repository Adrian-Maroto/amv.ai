/* A TOOL ROUND KEEPS ITS REASONING (Dec 9 chat audit).

   In a tool loop the engine's thinking blocks go back to it with the tool
   results, and the protocol wants them back unchanged - signature included.
   The signature arrives only as a `signature_delta`, which nothing read, so
   every block was replayed with the empty signature it started with. Here
   the real loop (aiAgentLoop) runs on the page against a stream the test
   writes: the second request must carry the first round's thinking block
   exactly as it came, and a redacted one too. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ user: { name: 'Kim', email: 'kim@example.com', ini: 'K' }, tab: 'chat' });
const { page, errors } = app;
await app.connect();
await app.stubFetch(async (u, o) => {
  if (/\/v1\/messages/.test(u)) {
    window.__bodies.push(JSON.parse(o.body));
    const round = window.__bodies.length;
    const ev = (d) => 'data: ' + JSON.stringify(d) + '\n\n';
    let s = ev({ type: 'message_start', message: { usage: { input_tokens: 5 } } });
    if (round === 1) {
      s += ev({ type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } });
      s += ev({ type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: '' } });
      s += ev({ type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'EqQBCkYIAx' } });
      s += ev({ type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'gCKkB-sig' } });
      s += ev({ type: 'content_block_stop', index: 0 });
      s += ev({ type: 'content_block_start', index: 1, content_block: { type: 'redacted_thinking', data: 'opaque-data-123' } });
      s += ev({ type: 'content_block_stop', index: 1 });
      s += ev({ type: 'content_block_start', index: 2, content_block: { type: 'tool_use', id: 'tu1', name: 'save_note' } });
      s += ev({ type: 'content_block_delta', index: 2, delta: { type: 'input_json_delta', partial_json: '{"text":"milk"}' } });
      s += ev({ type: 'content_block_stop', index: 2 });
      s += ev({ type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 3 } });
    } else {
      s += ev({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } });
      s += ev({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Saved.' } });
      s += ev({ type: 'content_block_stop', index: 0 });
      s += ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 3 } });
    }
    s += ev({ type: 'message_stop' });
    return new Response(s, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  }
  return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
});

section('The second round carries the first round’s reasoning, unchanged');
{
  const r = await page.evaluate(async () => {
    window.__bodies = [];
    const out = await aiAgentLoop({ prompt: 'Save a note', noLang: true, maxRounds: 3,
      tools: [{ name: 'save_note', description: 'Save a note', input_schema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } }],
      runTool: async () => ({ ok: true, text: 'saved' }) });
    const second = window.__bodies[1] || { messages: [] };
    const asst = second.messages.find(m => m.role === 'assistant') || { content: [] };
    return { text: out.text, rounds: window.__bodies.length, blocks: asst.content, firstSystem: window.__bodies[0] && window.__bodies[0].system, secondSystem: second.system,
             prefixSame: JSON.stringify(window.__bodies[0].messages) === JSON.stringify(second.messages.slice(0, window.__bodies[0].messages.length)) };
  });
  ok(r.rounds === 2 && /Saved/.test(r.text || ''), 'the loop runs its two rounds', { rounds: r.rounds, text: r.text });
  const th = (r.blocks || []).find(b => b.type === 'thinking') || {};
  ok(th.signature === 'EqQBCkYIAxgCKkB-sig' && th.thinking === '', 'the thinking block goes back with its whole signature', th);
  const red = (r.blocks || []).find(b => b.type === 'redacted_thinking') || {};
  ok(red.data === 'opaque-data-123', 'a redacted block goes back with its data', red);
  ok((r.blocks || []).map(b => b.type).join(',') === 'thinking,redacted_thinking,tool_use', 'in the order the engine wrote them, before the tool call', (r.blocks || []).map(b => b.type));
  ok(r.prefixSame && r.firstSystem === r.secondSystem, 'and nothing earlier was edited - the history is append-only and the system prompt fixed, so the blocks stay valid', { prefixSame: r.prefixSame });
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-tool-round-keeps-its-reasoning') > 0) process.exitCode = 1;
done();
