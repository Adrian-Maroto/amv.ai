/* A BUSY ANSWER WAITS THE TIME IT WAS GIVEN (Build 21 audit AMV21-118).

   With "Retry-After: 60", Main Chat asked again three times in about four
   seconds. The real send, with the server stubbed. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;

await page.evaluate(() => {
  AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
  window.__calls = [];
  window.__plan = [];
  const enc = new TextEncoder();
  const sse = (o) => enc.encode('data: ' + JSON.stringify(o) + '\n\n');
  window.fetch = async (url, opts) => {
    if (!/\/v1\/messages/.test(String(url))) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    const body = JSON.parse((opts && opts.body) || '{}');
    if (!(body.tools || []).length) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    window.__calls.push(Date.now());
    const step = window.__plan.shift();
    if (step) return new Response(JSON.stringify({ error: 'Too many requests right now.', code: 'rate_limited', retryAfter: step }), { status: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': String(step) } });
    const stream = new ReadableStream({ start(c) {
      c.enqueue(sse({ type: 'message_start', message: { model: 'm', usage: { input_tokens: 5, output_tokens: 0 } } }));
      c.enqueue(sse({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }));
      c.enqueue(sse({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Here you go.' } }));
      c.enqueue(sse({ type: 'content_block_stop', index: 0 }));
      c.enqueue(sse({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 3 } }));
      c.enqueue(sse({ type: 'message_stop' }));
      c.close();
    } });
    return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  };
});
const send = (text) => page.evaluate(async (t) => { try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {} newChat(); document.getElementById('mta').value = t; const p = sendMsg(); window.__p = p; return true; }, text);
const said = () => page.evaluate(() => (getCurConv().msgs || []).map(m => m.r + ':' + (typeof m.c === 'string' ? m.c : '') + (m._retrying ? ' [' + m._retrying + ']' : '') + ' ' + JSON.stringify(Object.fromEntries(Object.entries(m).filter(([k]) => /err/i.test(k))))).join(' | ') + ' ' + document.getElementById('cm').textContent);

section('A short stated wait is waited, then the answer arrives');
{
  await page.evaluate(() => { window.__calls = []; window.__plan = [3]; });
  await send('hello');
  await page.waitForTimeout(1500);
  const mid = await page.evaluate(() => window.__calls.length);
  const shown = await said();
  ok(mid === 1, 'no second request before the 3 seconds it was told', mid);
  ok(/trying again in [34]s/.test(shown), 'and the wait is shown with its length', shown.slice(-120));
  await page.evaluate(() => window.__p);
  const r = await page.evaluate(() => ({ n: window.__calls.length, gap: window.__calls[1] - window.__calls[0] }));
  ok(r.n === 2 && r.gap >= 3000, 'the retry came after the stated time', r);
  ok(/Here you go\./.test(await said()), 'and the answer arrived');
}

section('A long stated wait is not sat through: one request, and it says when');
{
  await page.evaluate(() => { window.__calls = []; window.__plan = [60, 60, 60]; });
  const t0 = Date.now();
  await send('hello again');
  await page.evaluate(() => window.__p);
  const r = await page.evaluate(() => window.__calls.length);
  const shown = await said();
  ok(r === 1, 'exactly one request inside the minute it was given (three before)', r);
  ok(Date.now() - t0 < 10000, 'answered at once rather than held');
  ok(/try again in 60 seconds/.test(shown), 'and says when it can be tried again', shown.slice(-160));
}

section('Stop during a wait ends it with no further request');
{
  await page.evaluate(() => { window.__calls = []; window.__plan = [10]; });
  await send('one more');
  await page.waitForTimeout(800);
  await page.evaluate(() => { try { stopGen(); } catch (e) {} });
  await page.waitForTimeout(1500);
  ok(await page.evaluate(() => window.__calls.length) === 1, 'no request after Stop');
}

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
