/* EACH SEARCH KEEPS ITS OWN RESULTS, AND A FAILED ONE SAYS IT FAILED
   (Build 21 audit AMV21-73, AMV21-74).

   Results were given to "the oldest search still waiting", so two searches
   answered out of order swapped their counts and sites in the research trail.
   And a search the supplier could not run (an error object, not a list) was
   shown as "nothing found". Streamed through the real reader: two searches
   whose results arrive in the opposite order, and a third that fails. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;

await page.evaluate(() => {
  AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
  const enc = new TextEncoder();
  const sse = (o) => enc.encode('data: ' + JSON.stringify(o) + '\n\n');
  const use = (i, id, q) => [
    { type: 'content_block_start', index: i, content_block: { type: 'server_tool_use', id, name: 'web_search', input: {} } },
    { type: 'content_block_delta', index: i, delta: { type: 'input_json_delta', partial_json: JSON.stringify({ query: q }) } },
    { type: 'content_block_stop', index: i }];
  const result = (i, id, content) => [
    { type: 'content_block_start', index: i, content_block: { type: 'web_search_tool_result', tool_use_id: id, content } },
    { type: 'content_block_stop', index: i }];
  const hits = (host, n) => Array.from({ length: n }, (_, k) => ({ type: 'web_search_result', url: 'https://' + host + '/page' + k, title: host + ' ' + k }));
  window.fetch = async (url) => {
    if (!/\/v1\/messages/.test(String(url))) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    const events = [{ type: 'message_start', message: { model: 'm', usage: { input_tokens: 5, output_tokens: 0 } } }]
      .concat(use(0, 'srv_harbor', 'harbor tide times'), use(1, 'srv_birch', 'birch bark uses'))
      /* Birch's results come back FIRST, then Harbor's. */
      .concat(result(2, 'srv_birch', hits('birch.example', 2)), result(3, 'srv_harbor', hits('harbor.example', 3)))
      .concat(use(4, 'srv_ferry', 'ferry strike today'), result(5, 'srv_ferry', { type: 'web_search_tool_result_error', error_code: 'unavailable' }))
      .concat([{ type: 'content_block_start', index: 6, content_block: { type: 'text', text: '' } },
               { type: 'content_block_delta', index: 6, delta: { type: 'text_delta', text: 'Here is what I found.' } },
               { type: 'content_block_stop', index: 6 },
               { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 5 } }, { type: 'message_stop' }]);
    const stream = new ReadableStream({ async start(c) { for (const e of events) { c.enqueue(sse(e)); await new Promise(r => setTimeout(r, 15)); } c.close(); } });
    return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  };
});

const rows = await page.evaluate(async () => {
  newChat(); document.getElementById('mta').value = 'Look these up'; await sendMsg();
  await new Promise(r => setTimeout(r, 300));
  const m = getCurConv().msgs.slice(-1)[0];
  const box = document.createElement('div'); box.innerHTML = m._research || '';
  return [...box.querySelectorAll('li.rsrc-q:not(.rsrc-read)')].map(li => li.textContent.replace(/\s+/g, ' ').trim());
});

section('Each search shows its own results, whatever order they came back in (AMV21-73)');
const harbor = rows.find(r => /harbor tide/.test(r)) || '', birch = rows.find(r => /birch bark/.test(r)) || '';
ok(/3 results/.test(harbor) && /harbor\.example/.test(harbor) && !/birch/.test(harbor), 'the harbor search shows its three harbor results', harbor);
ok(/2 results/.test(birch) && /birch\.example/.test(birch) && !/harbor/.test(birch), 'the birch search shows its two birch results', birch);

section('A search that failed says so, not "nothing found" (AMV21-74)');
const ferry = rows.find(r => /ferry strike/.test(r)) || '';
ok(/could not run/.test(ferry) && !/nothing found/.test(ferry), 'the failed search reads "could not run"', ferry);

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
