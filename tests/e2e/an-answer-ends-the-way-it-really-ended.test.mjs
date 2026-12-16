/* AN ANSWER ENDS THE WAY IT REALLY ENDED (Build 24 audit D10-D14).

   D10 - a damaged text frame, or text for a block that never started, then a
         clean end, came back as an empty, finished answer. It is an
         interrupted answer now, carrying what did arrive.
   D11 - an error part way through threw away the text that had arrived,
         while a cut connection kept it. Both keep it now, in one shape.
   D12 - the long helper called a pause, a refusal, a turn waiting on a tool
         and a missing reason "complete". Each is named.
   D13 - a count of zero the engine reported was replaced by an estimate.
   D14 - the short helper rewrote dashes everywhere, code and quotations
         included. Code and quoted words keep every character now; AMV's own
         prose follows the house rule as before.
   Replayed through the page's own readers with the engine stood in for. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;

const read = (frames) => page.evaluate(async (frames) => {
  const body = frames.map(f => 'data: ' + (typeof f === 'string' ? f : JSON.stringify(f)) + '\n\n').join('');
  const res = new Response(body, { headers: { 'Content-Type': 'text/event-stream' } });
  try { const d = await _aiReadStream(res); return { ok: true, stop: d.stop_reason, text: (d.content || []).map(b => b.text || '').join(''), usage: d.usage }; }
  catch (e) { return { ok: false, code: e.code, partial: e.partial, interrupted: !!e.interrupted, damaged: e.damaged || '' }; }
}, frames);
const start = { type: 'message_start', message: { usage: { input_tokens: 5, output_tokens: 0 } } };
const blk = { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } };
const txt = (t) => ({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: t } });
const end = [{ type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 3 } }, { type: 'message_stop' }];

section('D10 - damage is not an empty success');
{
  const good = await read([start, blk, txt('Caf'), txt('é 🙂'), ...end]);
  ok(good.ok && good.text === 'Café 🙂' && good.stop === 'end_turn', 'a clean answer, accents and emoji included, reads as it was sent', good);
  const bad = await read([start, blk, '{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Caf', ...end]);
  ok(!bad.ok && bad.code === 'stream_incomplete' && bad.interrupted && /unreadable/.test(bad.damaged), 'a frame that cannot be read makes it interrupted, not finished', bad);
  const orphan = await read([start, txt('lost words'), ...end]);
  ok(!orphan.ok && orphan.code === 'stream_incomplete' && /never started/.test(orphan.damaged), 'text for a block that never started too', orphan);
  const empty = await read([start, blk, ...end]);
  ok(empty.ok && empty.text === '' && empty.stop === 'end_turn', 'while an empty answer that was sent whole is still an answer', empty);
  const tool = await read([start, { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 't1', name: 'calc' } }, { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{"x":1}' } }, { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'tool_use' } }, { type: 'message_stop' }]);
  ok(tool.ok && tool.stop === 'tool_use', 'and a turn that only calls a tool is that', tool);
}

section('D11 - an error part way keeps what arrived, as a cut connection does');
{
  const cut = await read([start, blk, txt('Café 🙂')]);
  const err = await read([start, blk, txt('Café 🙂'), { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }]);
  ok(!cut.ok && cut.partial === 'Café 🙂' && cut.interrupted, 'a cut connection keeps the words', cut);
  ok(!err.ok && err.partial === 'Café 🙂' && err.interrupted && err.code === 'overloaded_error', 'and so does an error, with its reason', err);
}

section('D12 and D13 - the long helper names how it ended, and counts a real zero');
for (const [reason, want] of [['end_turn', 'complete'], ['stop_sequence', 'complete'], ['pause_turn', 'paused'], ['refusal', 'declined'], ['tool_use', 'awaiting_tool'], ['something_new', 'not finished']]) {
  const r = await page.evaluate(async ([reason]) => {
    const ev = (o) => 'data: ' + JSON.stringify(o) + '\n\n';
    window.__usage = [];
    const realRec = AEGIS.recordUsage; AEGIS.recordUsage = (m, i, o) => window.__usage.push([i, o]);
    const real = window.fetch; let calls = 0;
    window.fetch = async () => { calls++; return new Response(ev({ type: 'message_start', message: { usage: { input_tokens: 0, output_tokens: 0 } } }) + ev({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }) + ev({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'a—b' } }) + ev({ type: 'content_block_stop', index: 0 }) + ev({ type: 'message_delta', delta: { stop_reason: reason }, usage: { output_tokens: 0 } }) + ev({ type: 'message_stop' }), { headers: { 'Content-Type': 'text/event-stream' } }); };
    AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
    let outcome = '', text = '', err = '';
    try { text = await aiCompleteLong('q', 's', { onOutcome: (o) => { outcome = o; } }); } catch (e) { err = String(e && e.message); }
    window.fetch = real; AEGIS.recordUsage = realRec;
    return { outcome, text, calls, usage: window.__usage[0], err };
  }, [reason]);
  /* A reason the protocol does not have never reaches the helper as an
     answer: the reader refuses it as cut off, so it is never "complete". */
  if (want === 'not finished') ok(!r.outcome && /cut off before it finished/.test(r.err) && r.calls === 1, 'a reason nobody knows is not finished either - refused as cut off, asked once', r);
  else ok(r.outcome === want && r.calls === 1, reason + ' is "' + want + '", asked once and never again', r);
  if (reason === 'end_turn') {
    ok(r.usage && r.usage[0] === 0 && r.usage[1] === 0, 'a reported zero is counted as zero, not estimated (D13)', r.usage);
    ok(r.text === 'a—b', 'and the long helper returns the text exactly', r.text);
  }
}

section('D13 and D14 - the short helper: a real zero, and quotes and code kept exactly');
{
  const r = await page.evaluate(async () => {
    const ev = (o) => 'data: ' + JSON.stringify(o) + '\n\n';
    window.__usage = [];
    const realRec = AEGIS.recordUsage; AEGIS.recordUsage = (m, i, o) => window.__usage.push([i, o]);
    const said = 'Prose a—b. She said "x–y" and “p—q”. Code: `m—n`\n```\nk—l\n```';
    const real = window.fetch;
    window.fetch = async () => new Response(ev({ type: 'message_start', message: { usage: { input_tokens: 0, output_tokens: 0 } } }) + ev({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }) + ev({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: said } }) + ev({ type: 'content_block_stop', index: 0 }) + ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 0 } }) + ev({ type: 'message_stop' }), { headers: { 'Content-Type': 'text/event-stream' } });
    AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
    const t = await aiComplete('q', 's', { noFloor: true });
    window.fetch = real; AEGIS.recordUsage = realRec;
    return { t, usage: window.__usage[0] };
  });
  ok(r.usage && r.usage[0] === 0 && r.usage[1] === 0, 'a reported zero is counted as zero', r.usage);
  ok(/"x–y"/.test(r.t) && /“p—q”/.test(r.t), 'words inside quotation marks keep their dashes', r.t);
  ok(/`m—n`/.test(r.t) && /k—l/.test(r.t), 'and so does code', r.t);
  ok(/Prose a-b\./.test(r.t), 'while AMV’s own prose follows the house rule', r.t);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('an-answer-ends-the-way-it-really-ended') > 0) process.exitCode = 1;
done();
