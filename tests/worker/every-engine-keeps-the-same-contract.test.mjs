/* EVERY ENGINE KEEPS THE SAME CONTRACT (Dec 13; research F015 "a contract
   test suite per provider").

   AMV talks to two kinds of engine: the main model, whose event stream is
   passed straight through, and partner engines, whose chat-completions stream
   the server translates (_partnerStream). Everything that is not chat reads
   either one with the page's own reader (_aiReadStream). The contract is
   that the reader cannot tell them apart. The same six situations are written
   in each provider's own wire format, run through that provider's real path,
   and must come out identical:
     · a plain answer, with its token counts;
     · a tool call whose arguments arrive in pieces, after some text;
     · an answer cut at the length limit;
     · a stream that just ends - an error carrying the words that came, never
       an answer;
     · an error part way through a 200;
     · counts the engine never gave are unknown, not 0.
   And the other direction: a conversation with a tool round trip is sent to
   a partner with every call matched to its result, in order. */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';
import { functionSource } from '../lib/source.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const h = join(__dir, '.build', 'contract.' + process.pid + '.harness.mjs');
writeFileSync(h, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { _partnerStream, _partnerRequest };\n');
const W = await import(h + '?t=' + Date.now());
const APP = readFileSync(join(ROOT, 'app.js'), 'utf8');
const read = new Function('window', 'const AI_STREAM_IDLE_MS = 60000;\n' + functionSource(APP, '_usageTakeC') + '\n' + functionSource(APP, '_aiReadStream') + '\nreturn _aiReadStream;')({});

const enc = new TextEncoder();
const streamOf = (text) => new ReadableStream({ start(c) { for (let i = 0; i < text.length; i += 37) c.enqueue(enc.encode(text.slice(i, i + 37))); c.close(); } });
const sseRes = (body) => new Response(body, { headers: { 'Content-Type': 'text/event-stream' } });
/* The main model: its own events, passed through untouched. */
const M = (type, o) => 'event: ' + type + '\ndata: ' + JSON.stringify(Object.assign({ type }, o)) + '\n\n';
const viaMain = (events) => read(sseRes(streamOf(events.join(''))));
/* A partner: chat-completions frames, through the server's real translation. */
const P = (o) => 'data: ' + JSON.stringify(o) + '\n\n';
const viaPartner = (frames) => read(sseRes(W._partnerStream({ body: streamOf(frames.join('') + 'data: [DONE]\n\n') }, { key: 'amv-partner' })));
const settle = (p) => p.then(v => ({ ok: true, v: { content: v.content, stop_reason: v.stop_reason, usage: v.usage } }), e => ({ ok: false, code: e.code || '', partial: e.partial == null ? null : e.partial, said: !!e._saidPlainly }));
const same = async (name, main, partner, check) => {
  const a = await settle(viaMain(main)), b = await settle(viaPartner(partner));
  ok(JSON.stringify(a) === JSON.stringify(b), name + ': the main model and a partner read the same', { main: a, partner: b });
  ok(check(a), name + ': and what they read is right', a);
};
const start = M('message_start', { message: { id: 'm', type: 'message', role: 'assistant', model: 'x', content: [], usage: {} } });

section('A plain answer');
await same('plain',
  [start, M('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }), M('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'Hello ' } }), M('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'world.' } }), M('content_block_stop', { index: 0 }), M('message_delta', { delta: { stop_reason: 'end_turn' }, usage: { input_tokens: 12, output_tokens: 3 } }), M('message_stop', {})],
  [P({ choices: [{ delta: { content: 'Hello ' } }] }), P({ choices: [{ delta: { content: 'world.' } }] }), P({ choices: [{ delta: {}, finish_reason: 'stop' }] }), P({ choices: [], usage: { prompt_tokens: 12, completion_tokens: 3 } })],
  (r) => r.ok && r.v.content[0].text === 'Hello world.' && r.v.stop_reason === 'end_turn' && r.v.usage.input_tokens === 12 && r.v.usage.output_tokens === 3);

section('Text, then a tool call whose arguments arrive in pieces');
await same('tool',
  [start, M('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }), M('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'Reading it.' } }), M('content_block_stop', { index: 0 }),
   M('content_block_start', { index: 1, content_block: { type: 'tool_use', id: 'call_1', name: 'read_file', input: {} } }), M('content_block_delta', { index: 1, delta: { type: 'input_json_delta', partial_json: '{"pa' } }), M('content_block_delta', { index: 1, delta: { type: 'input_json_delta', partial_json: 'th":"src/a.js"}' } }), M('content_block_stop', { index: 1 }),
   M('message_delta', { delta: { stop_reason: 'tool_use' }, usage: { input_tokens: 40, output_tokens: 9 } }), M('message_stop', {})],
  [P({ choices: [{ delta: { content: 'Reading it.' } }] }), P({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_1', function: { name: 'read_file', arguments: '{"pa' } }] } }] }), P({ choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'th":"src/a.js"}' } }] } }] }), P({ choices: [{ delta: {}, finish_reason: 'tool_calls' }], usage: { prompt_tokens: 40, completion_tokens: 9 } })],
  (r) => r.ok && r.v.stop_reason === 'tool_use' && r.v.content[1].type === 'tool_use' && r.v.content[1].name === 'read_file' && r.v.content[1].input.path === 'src/a.js' && r.v.content[1].id === 'call_1');

section('Cut at the length limit');
await same('length',
  [start, M('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }), M('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'A long' } }), M('content_block_stop', { index: 0 }), M('message_delta', { delta: { stop_reason: 'max_tokens' }, usage: { input_tokens: 5, output_tokens: 2 } }), M('message_stop', {})],
  [P({ choices: [{ delta: { content: 'A long' } }] }), P({ choices: [{ delta: {}, finish_reason: 'length' }], usage: { prompt_tokens: 5, completion_tokens: 2 } })],
  (r) => r.ok && r.v.stop_reason === 'max_tokens' && r.v.content[0].text === 'A long');

section('A stream that just ends is never an answer');
{
  const a = await settle(viaMain([start, M('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }), M('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'Half of a' } })]));
  const b = await settle(viaPartner([P({ choices: [{ delta: { content: 'Half of a' } }] })]));
  ok(!a.ok && a.code === 'stream_incomplete' && a.partial === 'Half of a' && a.said, 'the main model: cut off, with the words that came', a);
  ok(!b.ok && b.said && !('v' in b), 'a partner: refused too, never read as a finished answer', b);
}

section('An error part way through a 200');
{
  const a = await settle(viaMain([start, M('error', { error: { type: 'overloaded_error', message: 'The engine is busy.' } })]));
  const b = await settle(viaPartner([P({ choices: [{ delta: { content: 'x' } }] }), P({ error: { message: 'busy' } })]));
  ok(!a.ok && a.said && !b.ok && b.said, 'both are errors, said plainly, not answers', { a, b });
}

section('Counts an engine never gave are unknown, not 0');
await same('no counts',
  [start, M('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }), M('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'ok' } }), M('content_block_stop', { index: 0 }), M('message_delta', { delta: { stop_reason: 'end_turn' }, usage: {} }), M('message_stop', {})],
  [P({ choices: [{ delta: { content: 'ok' } }] }), P({ choices: [{ delta: {}, finish_reason: 'stop' }] })],
  (r) => r.ok && r.v.usage.input_tokens === null && r.v.usage.output_tokens === null);

section('A tool round trip goes to a partner with every call matched to its result');
{
  const req = W._partnerRequest({ model: 'p-1', tokenParam: 'max_tokens', maxOut: 4000, tools: true }, {
    system: 'Be brief.', max_tokens: 9000,
    tools: [{ name: 'read_file', description: 'Read', input_schema: { type: 'object', properties: { path: { type: 'string' } } } }, { type: 'web_search_20250305', name: 'web_search' }],
    messages: [
      { role: 'user', content: 'Open a.js' },
      { role: 'assistant', content: [{ type: 'text', text: 'Reading.' }, { type: 'tool_use', id: 't1', name: 'read_file', input: { path: 'a.js' } }] },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'let x = 1' }, { type: 'text', text: 'And now?' }] },
    ] });
  const m = req.messages;
  ok(m.map(x => x.role).join() === 'system,user,assistant,tool,user', 'system, the question, the call, its result, then the follow-up - in order', m.map(x => x.role));
  ok(m[2].tool_calls[0].id === 't1' && m[3].tool_call_id === 't1' && JSON.parse(m[2].tool_calls[0].function.arguments).path === 'a.js' && m[3].content === 'let x = 1', 'the call and its result carry the same id and the real arguments', m.slice(2, 4));
  ok(req.max_tokens === 4000 && req.stream === true && req.tools.length === 1 && req.tools[0].function.name === 'read_file', 'capped at the engine’s limit, streamed, and only tools a partner can run are offered', { max: req.max_tokens, tools: req.tools.map(t => t.function.name) });
}

if (report('every-engine-keeps-the-same-contract') > 0) process.exitCode = 1;
done();
