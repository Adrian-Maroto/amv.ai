/* AN ENGINE IS NOT SENT WHAT IT CANNOT READ (Build 21 audit AMV21-38).

   A partner engine without PDF support was sent a PDF; the adapter replaced
   it with a note and the answer was written without the document. The real
   send, with a partner engine registered from its capability record. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;
await page.evaluate(() => {
  AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
  window.__bodies = [];
  MODELS['amv-partner'] = { label: 'Partner One', model: 'amv-partner', partner: true, caps: { vision: true, pdf: false, tools: true, webSearch: false }, ctx: 128000, tokens: 8000, cost: 2, rec: 'free', color: '#999' };
  MODEL_ORDER.push('amv-partner');
  const enc = new TextEncoder();
  const sse = (o) => enc.encode('data: ' + JSON.stringify(o) + '\n\n');
  window.fetch = async (url, opts) => {
    if (!/\/v1\/messages/.test(String(url))) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    const body = JSON.parse((opts && opts.body) || '{}');
    if (!(body.tools || []).length) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    window.__bodies.push(body);
    const stream = new ReadableStream({ start(c) {
      c.enqueue(sse({ type: 'message_start', message: { model: 'm', usage: { input_tokens: 5, output_tokens: 0 } } }));
      c.enqueue(sse({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }));
      c.enqueue(sse({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'The contract says 30 days.' } }));
      c.enqueue(sse({ type: 'content_block_stop', index: 0 }));
      c.enqueue(sse({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 3 } }));
      c.enqueue(sse({ type: 'message_stop' }));
      c.close();
    } });
    return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream', 'X-AMV-Engine': body.model } });
  };
});

section('A PDF to an engine that cannot read PDFs');
{
  const r = await page.evaluate(async () => {
    try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {}
    newChat(); S.model = 'amv-partner';
    const ms = getMsgs();
    ms.push({ r: 'u', c: [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: 'JVBERi0xLjQK' } }, { type: 'text', text: 'What is the notice period?' }], d: 'What is the notice period? [PDF: contract.pdf]' });
    setMsgs(ms); _turnBegin(S.cur); renderChatMsgs();
    await _callAI(ms);
    const last = getMsgs().slice(-1)[0];
    return { sent: window.__bodies.length, miss: last._capMiss, shown: document.getElementById('cm').textContent, btn: !!document.querySelector('#cm [data-action="engine-capable"]') };
  });
  ok(r.sent === 0, 'nothing is sent to it', r.sent);
  ok(r.miss && r.miss.need === 'pdf' && /Partner One can’t read PDFs/.test(r.shown), 'the answer says why', r.shown.slice(-140));
  ok(r.btn, 'and offers an engine that can');
  const r2 = await page.evaluate(async () => {
    try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {}
    document.querySelector('#cm [data-action="engine-capable"]').click();
    for (let i = 0; i < 40 && !window.__bodies.length; i++) await new Promise(s => setTimeout(s, 50));
    await new Promise(s => setTimeout(s, 200));
    const b = window.__bodies[0];
    return { model: b && b.model, hasPdf: !!(b && JSON.stringify(b.messages).includes('"document"')), last: getMsgs().slice(-1)[0].c, notice: getMsgs().some(m => m._capMiss) };
  });
  ok(/core/.test(String(r2.model)), 'pressed: it goes to AMV Core', r2.model);
  ok(r2.hasPdf && /30 days/.test(r2.last) && !r2.notice, 'with the PDF itself, and the answer replaces the notice', r2);
}

section('A picture to the same engine, which can see, goes through');
{
  const r = await page.evaluate(async () => {
    window.__bodies = []; S.model = 'amv-partner';
    try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {}
    newChat();
    const ms = getMsgs();
    ms.push({ r: 'u', c: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'iVBORw0KGgo=' } }, { type: 'text', text: 'What is this?' }] });
    setMsgs(ms); _turnBegin(S.cur); renderChatMsgs();
    await _callAI(ms);
    return { sent: window.__bodies.length };
  });
  ok(r.sent === 1, 'sent as usual', r.sent);
}
section('Research asked of an engine that cannot search is not sent; ordinary chat is, and says so (AMV21-38)');
{
  const r = await page.evaluate(async () => {
    window.__bodies = []; S.model = 'amv-partner'; S._researchDepth = 'deep';
    try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {}
    newChat();
    const ms = getMsgs(); ms.push({ r: 'u', c: 'Research mortgage rates in Spain this month.' });
    setMsgs(ms); _turnBegin(S.cur); renderChatMsgs();
    await _callAI(ms);
    const miss = getMsgs().slice(-1)[0]._capMiss;
    const text = (document.querySelector('#cm .ai-snag') || {}).textContent || '';
    const budget = _webBudgetFor('amv-partner', 'deep');
    S._researchDepth = null;
    return { sent: window.__bodies.length, miss, text, budget };
  });
  ok(r.sent === 0 && r.miss && r.miss.need === 'research', 'research mode: nothing is sent to it', r);
  ok(/can’t search the web/.test(r.text) && /Answer with AMV Core/.test(r.text), 'it says why and offers AMV Core', r.text);
  ok(r.budget.uses === 0 && /does not search the web/.test(r.budget.why), 'and it is never given a search budget it would silently drop', r.budget);
}

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
