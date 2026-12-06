/* A PAUSED SEARCH RESUMES WITH ITS EVIDENCE (Build 21 audit AMV21-116,
   AMV21-117).

   116 - a search the engine paused before writing anything read
         "(no response)" with no Continue;
   117 - Continue sent a new instruction and text only, so the next request
         carried none of the searches or results the engine had already done.

   The real send and stream reader; the server is a stub. The Worker's own
   validator is checked against the request the page builds. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const h = join(__dir, '.build', 'pause.' + process.pid + '.harness.mjs');
writeFileSync(h, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { validateMessagesPayload };\n');
const W = await import(h + '?t=' + Date.now());

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;

await page.evaluate(() => {
  AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
  window.__bodies = [];
  const enc = new TextEncoder();
  const sse = (o) => enc.encode('data: ' + JSON.stringify(o) + '\n\n');
  window.fetch = async (url, opts) => {
    if (!/\/v1\/messages/.test(String(url))) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    const body = JSON.parse((opts && opts.body) || '{}');
    if (!(body.tools || []).length) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    window.__bodies.push(body);
    const first = window.__bodies.length === 1;
    const stream = new ReadableStream({ start(c) {
      c.enqueue(sse({ type: 'message_start', message: { model: 'm', usage: { input_tokens: 5, output_tokens: 0 } } }));
      if (first) {
        c.enqueue(sse({ type: 'content_block_start', index: 0, content_block: { type: 'server_tool_use', id: 'srvtoolu_1', name: 'web_search', input: {} } }));
        c.enqueue(sse({ type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{"query":"EVIDENCE-QUERY tide tables"}' } }));
        c.enqueue(sse({ type: 'content_block_stop', index: 0 }));
        c.enqueue(sse({ type: 'content_block_start', index: 1, content_block: { type: 'web_search_tool_result', tool_use_id: 'srvtoolu_1', content: [{ type: 'web_search_result', url: 'https://tides.example.org/a', title: 'EVIDENCE-RESULT Tides', encrypted_content: 'enc123' }] } }));
        c.enqueue(sse({ type: 'content_block_stop', index: 1 }));
        c.enqueue(sse({ type: 'message_delta', delta: { stop_reason: 'pause_turn' }, usage: { output_tokens: 3 } }));
      } else {
        c.enqueue(sse({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }));
        c.enqueue(sse({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Final report on the tides.' } }));
        c.enqueue(sse({ type: 'content_block_stop', index: 0 }));
        c.enqueue(sse({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 3 } }));
      }
      c.enqueue(sse({ type: 'message_stop' }));
      c.close();
    } });
    return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  };
});

section('AMV21-116: a search paused before any prose is shown paused, with Continue');
{
  const r = await page.evaluate(async () => {
    try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {}
    newChat(); document.getElementById('mta').value = 'Research the tides this week'; await sendMsg();
    await new Promise(s => setTimeout(s, 200));
    const m = getCurConv().msgs.slice(-1)[0];
    return { text: m.c, more: m._more, paused: !!m._paused, blocks: (m._paused && m._paused.blocks || []).map(b => b.type),
      shown: document.getElementById('cm').textContent, cont: !!document.querySelector('#cm [data-action="continue-ai"]') };
  });
  ok(!/\(no response\)/.test(r.text + r.shown), 'not "(no response)"', r.text);
  ok(r.more === 'pause_turn' && r.cont && /paused partway/.test(r.shown), 'it says it paused, with a Continue button', { more: r.more, cont: r.cont });
  ok(r.paused && r.blocks.join(',') === 'server_tool_use,web_search_tool_result', 'and the search and its results are kept to resume with', r.blocks);
}

section('AMV21-117: Continue resumes with those blocks, in the same answer');
{
  const r = await page.evaluate(async () => {
    try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {}
    document.querySelector('#cm [data-action="continue-ai"]').click();
    for (let i = 0; i < 40 && window.__bodies.length < 2; i++) await new Promise(s => setTimeout(s, 50));
    await new Promise(s => setTimeout(s, 300));
    const b = window.__bodies[1];
    const msgs = getCurConv().msgs;
    return { body: b, last: b && b.messages[b.messages.length - 1], count: msgs.length, final: msgs[msgs.length - 1].c, paused: !!msgs[msgs.length - 1]._paused,
      users: msgs.filter(m => m.r === 'u').length };
  });
  ok(r.last && r.last.role === 'assistant' && JSON.stringify(r.last.content).includes('EVIDENCE-QUERY') && JSON.stringify(r.last.content).includes('enc123'),
     'the next request ends with the paused answer: its search and its results, as they were', r.last && JSON.stringify(r.last).slice(0, 200));
  ok(!JSON.stringify(r.body.messages).includes('Continue exactly where you stopped'), 'not a new instruction', '');
  ok(r.users === 1 && /Final report on the tides\./.test(r.final) && !r.paused, 'the answer finishes in place - no extra turn, no pause left', r);
  const v = W.validateMessagesPayload({ messages: r.body.messages });
  ok(v === null, 'and the Worker accepts that request', v);
}

section('The Worker takes those blocks only from the assistant');
{
  const bad = W.validateMessagesPayload({ messages: [{ role: 'user', content: [{ type: 'web_search_tool_result', tool_use_id: 'x', content: [] }] }] });
  ok(/belongs to the assistant/.test(String(bad)), 'a person\'s turn cannot carry search results', bad);
}

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
