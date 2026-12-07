/* EVALS CAN GO THROUGH THE CHAT (Build 21 audit AMV21-50).

   The through-chat mode is checked here against a stub engine: it must use
   the real send (the page's own system prompt reaches the request), and grade
   what is drawn as well as what came back - so an answer whose words are
   right but whose rendering drops them fails. No model credit is spent. */
import { readFileSync } from 'fs';
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';
import { runThroughChat } from '../../tools/evals-chat.mjs';
import { grade } from '../../tools/evals.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(() => {
  AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
  window.__sys = [];
  const enc = new TextEncoder();
  const sse = (o) => enc.encode('data: ' + JSON.stringify(o) + '\n\n');
  window.fetch = async (url, opts) => {
    if (!/\/v1\/messages/.test(String(url))) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    const body = JSON.parse((opts && opts.body) || '{}');
    if (!(body.tools || []).length) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    window.__sys.push(String(body.system || '').length);
    const q = JSON.stringify(body.messages);
    const text = /capital/.test(q) ? 'Paris is the capital of France.' : '391';
    const stream = new ReadableStream({ start(c) {
      c.enqueue(sse({ type: 'message_start', message: { model: 'm', usage: { input_tokens: 5, output_tokens: 0 } } }));
      c.enqueue(sse({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }));
      c.enqueue(sse({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } }));
      c.enqueue(sse({ type: 'content_block_stop', index: 0 }));
      c.enqueue(sse({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 3 } }));
      c.enqueue(sse({ type: 'message_stop' }));
      c.close();
    } });
    return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  };
});

section('Cases go through the real send and are graded raw and rendered');
{
  const cases = [{ id: 'capital', ask: 'What is the capital of France?', mustMatch: ['Paris'] }, { id: 'sum', ask: 'What is 17*23?', answerOnly: '391' }];
  const r = await runThroughChat(page, cases, grade);
  ok(r.every(x => x.pass), 'both pass', r.map(x => x.id + ':' + x.why.join(',')));
  ok(r[0].rendered.includes('Paris'), 'what was drawn is read', r[0].rendered.slice(0, 80));
  const sys = await page.evaluate(() => window.__sys);
  ok(sys.length >= 2 && sys.every(n => n > 2000), 'the page\'s own instructions were in each request - not a bare message', sys);
}

section('A renderer that loses the words fails the case');
{
  await page.evaluate(() => { window.__realMd = md; window.md = () => '<p>(nothing)</p>'; });
  const r = await runThroughChat(page, [{ id: 'capital', ask: 'What is the capital of France?', mustMatch: ['Paris'] }], grade);
  await page.evaluate(() => { window.md = window.__realMd; });
  ok(!r[0].pass && r[0].why.some(w => /rendered: missing/.test(w)), 'raw was right, rendered was not: failed', r[0].why);
}

const cli = readFileSync(new URL('../../tools/evals.mjs', import.meta.url), 'utf8');
ok(/--through-chat/.test(cli) && /runThroughChat/.test(cli), 'the command offers it');
ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
