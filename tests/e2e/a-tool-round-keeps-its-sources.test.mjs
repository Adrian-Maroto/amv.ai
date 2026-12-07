/* A TOOL ROUND KEEPS ITS SOURCES (Build 21 audit AMV21-77).

   A round that searched the web and then asked for a local tool was saved
   with the tool's fields only: its research trail and citations were gone
   from the message. The real send and stream reader; the model is a stub. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(() => {
  AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
  window.__n = 0;
  window._amvRunTool = async () => ({ ok: true, text: 'nothing saved' });
  const enc = new TextEncoder();
  const sse = (o) => enc.encode('data: ' + JSON.stringify(o) + '\n\n');
  window.fetch = async (url, opts) => {
    if (!/\/v1\/messages/.test(String(url))) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    const body = JSON.parse((opts && opts.body) || '{}');
    if (!(body.tools || []).length) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    const first = ++window.__n === 1;
    const tool = (body.tools || []).map(t => t.name).find(n => n === 'memory_list') || body.tools[0].name;
    const stream = new ReadableStream({ start(c) {
      c.enqueue(sse({ type: 'message_start', message: { model: 'm', usage: { input_tokens: 5, output_tokens: 0 } } }));
      if (first) {
        c.enqueue(sse({ type: 'content_block_start', index: 0, content_block: { type: 'server_tool_use', id: 'srv1', name: 'web_search', input: {} } }));
        c.enqueue(sse({ type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{"query":"tide times"}' } }));
        c.enqueue(sse({ type: 'content_block_stop', index: 0 }));
        c.enqueue(sse({ type: 'content_block_start', index: 1, content_block: { type: 'web_search_tool_result', tool_use_id: 'srv1', content: [{ type: 'web_search_result', url: 'https://tides.example.org/a', title: 'Tides' }] } }));
        c.enqueue(sse({ type: 'content_block_stop', index: 1 }));
        c.enqueue(sse({ type: 'content_block_start', index: 2, content_block: { type: 'text', text: '', citations: [] } }));
        c.enqueue(sse({ type: 'content_block_delta', index: 2, delta: { type: 'text_delta', text: 'High tide is at 6am.' } }));
        c.enqueue(sse({ type: 'content_block_delta', index: 2, delta: { type: 'citations_delta', citation: { type: 'web_search_result_location', url: 'https://tides.example.org/a', title: 'Tides', cited_text: 'High tide 06:00' } } }));
        c.enqueue(sse({ type: 'content_block_stop', index: 2 }));
        c.enqueue(sse({ type: 'content_block_start', index: 3, content_block: { type: 'tool_use', id: 'tu1', name: tool, input: {} } }));
        c.enqueue(sse({ type: 'content_block_delta', index: 3, delta: { type: 'input_json_delta', partial_json: '{}' } }));
        c.enqueue(sse({ type: 'content_block_stop', index: 3 }));
        c.enqueue(sse({ type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 3 } }));
      } else {
        c.enqueue(sse({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }));
        c.enqueue(sse({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Saved nothing new.' } }));
        c.enqueue(sse({ type: 'content_block_stop', index: 0 }));
        c.enqueue(sse({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 3 } }));
      }
      c.enqueue(sse({ type: 'message_stop' }));
      c.close();
    } });
    return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  };
});

section('The round that searched and then used a tool keeps its sources');
{
  const r = await page.evaluate(async () => {
    try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {}
    newChat(); const id = S.cur; document.getElementById('mta').value = 'When is high tide, and what do you remember about me?'; await sendMsg();
    for (let i = 0; i < 60 && (window.__n < 2 || _TURNS.size); i++) await new Promise(s => setTimeout(s, 50));
    const c = S.convs.find(x => x.id === id);
    const round = c.msgs.find(m => m._toolContent);
    return { found: !!round, research: !!(round && round._research), cites: (round && round.cites || []).map(x => x.url || (x[0] && x[0].url) || JSON.stringify(x)).join(' ') };
  });
  ok(r.found, 'the tool round is in the chat', r);
  ok(r.research, 'with its research trail', r);
  ok(/tides\.example\.org/.test(r.cites), 'and its citation', r.cites);
}
ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
