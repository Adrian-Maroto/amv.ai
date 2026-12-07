/* A READING QUESTION GETS NO WEBSITE STYLE GUIDE (Build 21 audit AMV21-123).

   The chat's design selector matched "page", "create a", "make me" and the
   like, so "Summarize page 2 of the reading", "Make me a practice test" and
   "Create a list of key dates from the source" each went to the model with a
   website style guide in the system prompt. Sent here through the real chat;
   the system prompt each request carried is read off the wire. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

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
    window.__bodies.push({ system: typeof body.system === 'string' ? body.system : JSON.stringify(body.system || ''), last: JSON.stringify((body.messages || []).slice(-1)) });
    const stream = new ReadableStream({ start(c) {
      c.enqueue(sse({ type: 'message_start', message: { model: 'm', usage: { input_tokens: 5, output_tokens: 0 } } }));
      c.enqueue(sse({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }));
      c.enqueue(sse({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Done.' } }));
      c.enqueue(sse({ type: 'content_block_stop', index: 0 }));
      c.enqueue(sse({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 1 } }));
      c.enqueue(sse({ type: 'message_stop' }));
      c.close();
    } });
    return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  };
});

const systemFor = (text) => page.evaluate(async (t) => {
  try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {}
  newChat();
  const before = window.__bodies.length;
  document.getElementById('mta').value = t;
  await sendMsg();
  for (let i = 0; i < 60 && window.__bodies.length === before; i++) await new Promise(r => setTimeout(r, 50));
  const b = window.__bodies.slice(before).find(x => x.last.includes(t.slice(0, 20)));
  for (let i = 0; i < 40 && _busyHere(); i++) await new Promise(r => setTimeout(r, 50));
  return b ? { sent: true, dna: /DESIGN DNA/.test(b.system), len: b.system.length } : { sent: false, selector: _dnaShouldApply([{ r: 'u', c: t }]) };
}, text);

section('Ordinary reading and study requests');
for (const t of ['Summarize page 2 of the reading', 'Make me a practice test', 'Create a list of key dates from the source', 'How many visits did the site get last month?']) {
  const r = await systemFor(t);
  ok(r.sent && !r.dna, `"${t}" reaches the model without the website style guide`, r);
}

section('An actual visual request');
for (const t of ['Write the HTML and CSS for a landing page for my bakery', 'Design a logo for my band']) {
  const r = await systemFor(t);
  /* A request the chat hands to the design workspace never reaches this
     prompt; the selector is what decides it either way. */
  ok(r.sent ? r.dna : r.selector, `"${t}" still gets it`, r);
}

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
