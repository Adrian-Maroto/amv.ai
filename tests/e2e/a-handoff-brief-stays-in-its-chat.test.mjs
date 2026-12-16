/* A HANDOFF BRIEF STAYS IN THE CHAT IT WAS RESUMED INTO (Build 24 audit D01).

   The audit resumed a handoff carrying ORCHARD_TAG_SAMPLE, sent "Discuss
   apples", opened a new chat and sent "Unrelated train routes" - and both
   requests carried the tag in their system prompt. The brief sat in one
   global (S._chatHandoff) that every later request read.

   Read off the wire here, as the audit did: the marker goes with the chat it
   was resumed into - on its first message, after a reload, and on return
   from another chat - and with nothing else: a new chat, a temporary chat,
   a chat in a project. "Detach" in the line above the box drops it. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const TAG = 'ORCHARD_TAG_SAMPLE';
const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;

const stub = () => page.evaluate(() => {
  AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
  window.__bodies = window.__bodies || [];
  const enc = new TextEncoder();
  const sse = (o) => enc.encode('data: ' + JSON.stringify(o) + '\n\n');
  window.fetch = async (url, opts) => {
    if (!/\/v1\/messages/.test(String(url))) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    const body = JSON.parse((opts && opts.body) || '{}');
    window.__bodies.push({ system: typeof body.system === 'string' ? body.system : JSON.stringify(body.system || ''), last: JSON.stringify((body.messages || []).slice(-1)) });
    const stream = new ReadableStream({ start(c) {
      c.enqueue(sse({ type: 'message_start', message: { model: 'm', usage: { input_tokens: 5, output_tokens: 0 } } }));
      c.enqueue(sse({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }));
      c.enqueue(sse({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Noted.' } }));
      c.enqueue(sse({ type: 'content_block_stop', index: 0 }));
      c.enqueue(sse({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 1 } }));
      c.enqueue(sse({ type: 'message_stop' }));
      c.close();
    } });
    return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  };
});
await stub();

/* Send in whatever chat is open now, and return whether the tag rode along. */
const send = (text) => page.evaluate(async (t) => {
  try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {}
  const before = window.__bodies.length;
  document.getElementById('mta').value = t;
  await sendMsg();
  for (let i = 0; i < 80 && window.__bodies.length === before; i++) await new Promise(r => setTimeout(r, 50));
  const b = window.__bodies.slice(before).find(x => x.last.includes(t.slice(0, 16)));
  for (let i = 0; i < 60 && _busyHere(); i++) await new Promise(r => setTimeout(r, 50));
  return b ? { sent: true, tag: b.system.includes('ORCHARD_TAG_SAMPLE') } : { sent: false };
}, text);

section('Resumed into a chat, the brief goes with that chat');
const home = await page.evaluate((TAG) => {
  _ctxResume({ title: 'Fruit plan', summary: 'Goal: an orchard plan. ' + TAG, covered: 'all' }, 'chat', 'tok');
  return S.cur;
}, TAG);
await page.waitForTimeout(300);
const chip = await page.evaluate(() => { const c = document.getElementById('brief-chip'); return c ? c.textContent : ''; });
ok(/Carrying a handoff: Fruit plan/.test(chip) && /Detach/.test(chip), 'the chat says it carries the handoff, with Detach', chip);
let r = await send('Discuss apples');
ok(r.sent && r.tag, 'its first message carries the brief', r);

section('Nowhere else');
await page.evaluate(() => newChat());
r = await send('Unrelated train routes');
ok(r.sent && !r.tag, 'a new chat does not carry it', r);
ok(await page.evaluate(() => !document.getElementById('brief-chip')), 'and says nothing about one');
await page.evaluate(() => startTempChat());
r = await send('A temporary question');
ok(r.sent && !r.tag && await page.evaluate(() => _isTempChat()), 'a temporary chat does not carry it', r);
await page.evaluate(() => { newChat(); const c = (S.convs || []).find(x => x.id === S.cur); if (c) c.ws = 'w-other'; });
r = await send('A project question');
ok(r.sent && !r.tag, 'a chat in a project does not carry it', r);

section('Back in its own chat, and after a reload');
await page.evaluate((id) => { loadConv(id); }, home);
r = await send('More about pears');
ok(r.sent && r.tag, 'back in the original chat, it still does', r);
/* Saved with the chat, and read back from what was saved: this harness
   seeds a fresh account on every load, so the reload is the page reading its
   own store, which is what a reload does. */
const saved = await page.evaluate((id) => { _autoSave(); const c = loadUserConvs(S.user.email).find(x => x.id === id); return !!(c && c.brief && /ORCHARD_TAG_SAMPLE/.test(c.brief.summary)); }, home);
ok(saved, 'the brief is saved with that chat', saved);
await page.evaluate((id) => { S.convs = loadUserConvs(S.user.email); loadConv(id); }, home);
r = await send('And plums');
ok(r.sent && r.tag, 'and read back from what was saved, it is still that chat\u2019s', r);

section('Detach lets it go');
await page.evaluate(() => document.querySelector('#brief-chip button').click());
await page.waitForTimeout(200);
ok(await page.evaluate(() => !document.getElementById('brief-chip')), 'the line goes');
r = await send('Something new');
ok(r.sent && !r.tag, 'and the next message carries nothing', r);

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-handoff-brief-stays-in-its-chat') > 0) process.exitCode = 1;
done();
