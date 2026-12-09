/* THE BADGE NAMES THE ENGINE THAT ANSWERED (Build 21 audit AMV21-114).

   With Core picked by hand and the server answering with Pulse, the answer
   was saved and labelled "AMV Core Model". The real send; the server says
   which engine ran in X-AMV-Engine, as the Worker does. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(() => {
  AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
  window.__served = 'amv-pulse';
  const enc = new TextEncoder();
  const sse = (o) => enc.encode('data: ' + JSON.stringify(o) + '\n\n');
  window.fetch = async (url, opts) => {
    if (!/\/v1\/messages/.test(String(url))) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    const stream = new ReadableStream({ start(c) {
      c.enqueue(sse({ type: 'message_start', message: { model: 'm', usage: { input_tokens: 5, output_tokens: 0 } } }));
      c.enqueue(sse({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }));
      c.enqueue(sse({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'An answer.' } }));
      c.enqueue(sse({ type: 'content_block_stop', index: 0 }));
      c.enqueue(sse({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 3 } }));
      c.enqueue(sse({ type: 'message_stop' }));
      c.close();
    } });
    return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream', 'X-AMV-Engine': window.__served } });
  };
});
const ask = (model, served) => page.evaluate(async ([m, sv]) => {
  try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {}
  S.model = m; window.__served = sv;
  newChat(); document.getElementById('mta').value = 'hello'; await sendMsg();
  await new Promise(r => setTimeout(r, 150));
  const last = getCurConv().msgs.slice(-1)[0];
  const badge = [...document.querySelectorAll('#cm .msg-engine')].pop();
  const shown = [...document.querySelectorAll('#cm .msg-engine')].filter(b => b.getClientRects().length && !b.closest('.mact-menu')).length;
  return { engine: last._engine || '', asked: last._asked || '', why: last._engineWhy || '', badge: badge ? badge.textContent : '', inMenu: !!(badge && badge.closest('.mact-menu')), shown };
}, [model, served]);

section('Core picked, Pulse answered: the answer says Pulse');
{
  const r = await ask('core', 'amv-pulse');
  ok(r.engine === 'amv-pulse' && r.asked === 'amv-core', 'both are kept: asked Core, answered Pulse', r);
  ok(/AMV Pulse/.test(r.badge) && !/AMV Core/.test(r.badge), 'and the badge names Pulse', r.badge);
  ok(/not available/.test(r.why), 'with why', r.why);
  /* Owner, Dec 9: the model is not printed over the answer. */
  ok(r.inMenu && r.shown === 0 && /^Answered by AMV Pulse/.test(r.badge), 'it is in the answer’s More menu, never printed above the answer', r);
}
section('Core picked, Core answered: nothing extra');
{
  const r = await ask('core', 'amv-core');
  ok(r.engine === '' && /AMV Core/.test(r.badge), 'Core, as asked', r);
}
ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
