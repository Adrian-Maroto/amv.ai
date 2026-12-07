/* A QUESTION ABOUT BUILDING IS ANSWERED, NOT TAKEN TO BUILD (Build 21 audit
   AMV21-35, AMV21-36).

   A phrase match ran before the model saw anything: "How do I build a
   website?" and "Do not build an app. Explain the tradeoffs." both got "This
   is a build - taking you to Dev" and were moved to Build, and the brief was
   dropped whenever Build's editor had not mounted yet. Chat has build_app,
   so the model now decides: a question is answered in the thread, and a real
   request to build is offered the tool that builds it there, with Open in
   Build on the result. The same rule now guards the other phrase match
   (actions across apps): a question or a "don't" is answered, never run. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;

await page.evaluate(() => {
  AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
  window.__bodies = [];
  window.__auto = 0;
  const real = window.runAutonomousTask;
  window.runAutonomousTask = async (t) => { window.__auto++; };
  const enc = new TextEncoder();
  const sse = (o) => enc.encode('data: ' + JSON.stringify(o) + '\n\n');
  window.fetch = async (url, opts) => {
    if (!/\/v1\/messages/.test(String(url))) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    const body = JSON.parse((opts && opts.body) || '{}');
    window.__bodies.push({ messages: JSON.stringify(body.messages || []), tools: (body.tools || []).map(t => t.name) });
    const stream = new ReadableStream({ start(c) {
      c.enqueue(sse({ type: 'message_start', message: { model: 'm', usage: { input_tokens: 5, output_tokens: 0 } } }));
      c.enqueue(sse({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }));
      c.enqueue(sse({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Here is the explanation.' } }));
      c.enqueue(sse({ type: 'content_block_stop', index: 0 }));
      c.enqueue(sse({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 3 } }));
      c.enqueue(sse({ type: 'message_stop' }));
      c.close();
    } });
    return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  };
});

async function ask(text) {
  return page.evaluate(async (t) => {
    try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {}
    newChat(); const id = S.cur; const before = window.__bodies.length;
    document.getElementById('mta').value = t; await sendMsg();
    await new Promise(r => setTimeout(r, 200));
    const c = S.convs.find(x => x.id === id);
    const said = (c.msgs || []).map(m => m.r + ':' + (typeof m.c === 'string' ? m.c : '')).join(' | ');
    const req = window.__bodies.slice(before).find(b => b.tools.length);
    return { tab: S.tab, said, asked: !!(req && req.messages.includes(t.replace(/\\/g, '\\\\').replace(/"/g, '\\"').slice(0, 20))), tools: req ? req.tools : [], auto: window.__auto };
  }, text);
}

section('A question about building is answered in the chat');
for (const q of ['How do I build a website?', 'Do not build an app. Explain the tradeoffs.']) {
  const r = await ask(q);
  ok(r.asked && r.tab === 'chat', '"' + q + '" went to the model and the chat stayed open', { tab: r.tab, asked: r.asked });
  ok(!/taking you to \*\*Dev\*\*/.test(r.said) && /Here is the explanation\./.test(r.said), 'and was answered there, with no promise of a build', r.said);
}

section('A real request to build reaches the model with the tool that builds it in the thread');
{
  const r = await ask('Build me a small to-do app');
  ok(r.asked && r.tab === 'chat', 'it is not moved anywhere before the model sees it', { tab: r.tab });
  ok(r.tools.includes('build_app'), 'and build_app is offered, so the result appears in this chat', r.tools.slice(0, 12));
}

section('A question about actions across apps is answered, never run');
{
  const before = await page.evaluate(() => window.__auto);
  for (const q of ['Should I analyze my sales figures and then email the summary to my team?', 'Do not research competitors and then email anyone, just explain the idea.']) {
    const r = await ask(q);
    ok(r.asked && r.auto === before, '"' + q.slice(0, 40) + '…" went to the model, not to the action runner', { asked: r.asked, auto: r.auto - before });
  }
  const r = await page.evaluate(async () => { const n = window.__auto; try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {} newChat();
    document.getElementById('mta').value = 'Research the three biggest competitors and then email me a summary report'; await sendMsg(); return window.__auto - n; });
  ok(r === 1, 'a plain instruction to do it still goes to the action runner, as before', r);
}

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
