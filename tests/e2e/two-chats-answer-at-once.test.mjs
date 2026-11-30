/* TWO CHATS ANSWER AT ONCE (Build 20 audit A01/A02).

   A turn used to be one set of globals - the stream controller, the Stop flag,
   the turn id and S.busy - so a second chat could not answer while the first
   did, and anything that ended a turn cleared all of it. Each chat now has its
   own turn record (_TURNS). This drives two real streamed answers at the same
   time, their tokens interleaved, and checks that each lands whole in its own
   chat, that switching between them changes nothing, that busy clears only
   when both have ended, and that a question for permission waits for its own
   chat instead of appearing over another one. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;

await page.evaluate(() => {
  AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
  try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {}
  window.__calls = 0;
  const enc = new TextEncoder();
  const sse = (o) => enc.encode('data: ' + JSON.stringify(o) + '\n\n');
  window.fetch = async (url, opts) => {
    if (!/\/v1\/messages/.test(String(url))) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    window.__calls++;
    const body = JSON.parse((opts && opts.body) || '{}');
    const last = (body.messages || []).slice(-1)[0];
    const asked = typeof last.content === 'string' ? last.content : JSON.stringify(last.content);
    const tag = /alpha/.test(asked) ? 'ALPHA' : 'BRAVO';
    const words = Array.from({ length: 12 }, (_, i) => tag + i + ' ');
    const stream = new ReadableStream({ async start(c) {
      c.enqueue(sse({ type: 'message_start', message: { model: 'm', usage: { input_tokens: 5, output_tokens: 0 } } }));
      c.enqueue(sse({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }));
      for (const w of words) { await new Promise(r => setTimeout(r, 60)); c.enqueue(sse({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: w } })); }
      c.enqueue(sse({ type: 'content_block_stop', index: 0 }));
      c.enqueue(sse({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 12 } }));
      c.enqueue(sse({ type: 'message_stop' }));
      c.close();
    } });
    return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  };
});

section('Two answers stream at the same time, each into its own chat');
const ids = await page.evaluate(async () => {
  newChat(); const A = S.cur;
  document.getElementById('mta').value = 'alpha question'; sendMsg();
  await new Promise(r => setTimeout(r, 150));
  newChat(); const B = S.cur;
  try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {}
  document.getElementById('mta').value = 'bravo question'; sendMsg();
  await new Promise(r => setTimeout(r, 150));
  return { A, B, both: _TURNS.has(A) && _TURNS.has(B), calls: window.__calls };
});
ok(ids.calls === 2 && ids.both, 'both chats are answering at once', ids);
/* Switch back and forth while both are writing. */
for (let k = 0; k < 4; k++) { await page.evaluate(id => loadConv(id), k % 2 ? ids.B : ids.A); await page.waitForTimeout(120); }
await page.waitForFunction(() => !S.busy, null, { timeout: 15000 }).catch(() => {});
const end = await page.evaluate(({ A, B }) => {
  const text = (id) => { const c = S.convs.find(x => x.id === id); const a = (c.msgs || []).filter(m => m.r === 'a'); return a.map(m => typeof m.c === 'string' ? m.c : '').join('|'); };
  return { a: text(A), b: text(B), busy: S.busy, turns: _TURNS.size };
}, ids);
ok(/ALPHA11/.test(end.a) && !/BRAVO/.test(end.a), 'the first chat has its whole answer and nothing of the other', end.a.slice(0, 120));
ok(/BRAVO11/.test(end.b) && !/ALPHA/.test(end.b), 'the second chat has its whole answer and nothing of the first', end.b.slice(0, 120));
ok(end.busy === false && end.turns === 0, 'busy clears only once both have ended', end);

section('On screen, each chat shows its own answer');
for (const [id, tag, other] of [[ids.A, 'ALPHA', 'BRAVO'], [ids.B, 'BRAVO', 'ALPHA']]) {
  await page.evaluate(i => loadConv(i), id); await page.waitForTimeout(150);
  const t = await page.evaluate(() => document.getElementById('cm').innerText);
  ok(t.includes(tag + '11') && !t.includes(other), `${tag.toLowerCase()} shows ${tag.toLowerCase()} only`, t.slice(0, 80));
}

section('A question for permission waits for its own chat');
{
  const r = await page.evaluate(async ({ A, B }) => {
    await loadConv(B);
    const turn = _turnBegin(A);
    let answered = null;
    const p = _askInItsChat(A, turn).then(v => { answered = v; });
    await new Promise(r => setTimeout(r, 600));
    const waited = answered === null;
    const toast = [...document.querySelectorAll('#toast-wrap .toast')].map(t => t.textContent).join(' | ');
    loadConv(A);
    await p;
    const afterOpen = answered;
    // and a Stop of that chat ends the wait with "no"
    await loadConv(B);
    let second = null;
    const p2 = _askInItsChat(A, turn).then(v => { second = v; });
    turn.stopped = true;
    await p2;
    _turnEnd(A);
    return { waited, toast, afterOpen, second };
  }, ids);
  ok(r.waited, 'it does not ask while another chat is on screen', r);
  ok(/waiting for your OK in another chat/.test(r.toast), 'and says it is waiting, with a way there', r.toast);
  ok(r.afterOpen === true, 'it asks once its chat is opened', r);
  ok(r.second === false, 'and a Stop of that chat ends the wait without asking', r);
}

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
