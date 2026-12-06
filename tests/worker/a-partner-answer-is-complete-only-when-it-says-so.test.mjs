/* A PARTNER ANSWER IS COMPLETE ONLY WHEN IT SAYS SO (Build 21 audit
   AMV21-108).

   A partner stream that ended after an ordinary delta with no finish reason
   was turned into a normal end; a final "length" frame with no line break
   after it was lost. Driven through the real adapter (_partnerStream). */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { ok, section, report, done } from '../lib/assert.mjs';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..', '..');
mkdirSync(join(__dir, '.build'), { recursive: true });
const h = join(__dir, '.build', 'pstream.' + process.pid + '.harness.mjs');
writeFileSync(h, readFileSync(join(ROOT, 'amv-backend.js'), 'utf8') + '\nexport { _partnerStream };\n');
const W = await import(h + '?t=' + Date.now());

const frame = (o) => 'data: ' + JSON.stringify(o);
async function run(text, chunks) {
  const enc = new TextEncoder();
  const parts = chunks || [text];
  const body = new ReadableStream({ start(c) { for (const p of parts) c.enqueue(enc.encode(p)); c.close(); } });
  const out = W._partnerStream({ body }, { key: 'amv-partner', supplier: 'x' });
  const r = out.getReader(); const dec = new TextDecoder(); let s = '';
  for (;;) { const { value, done } = await r.read(); if (done) break; s += dec.decode(value); }
  const events = s.split('\n\n').filter(Boolean).map(b => { const d = b.split('\n').find(l => l.startsWith('data: ')); try { return JSON.parse(d.slice(6)); } catch (e) { return null; } }).filter(Boolean);
  const stop = (events.find(e => e.type === 'message_delta') || {}).delta;
  return { text: events.filter(e => e.delta && e.delta.type === 'text_delta').map(e => e.delta.text).join(''), stop: stop && stop.stop_reason, ended: events.some(e => e.type === 'message_stop'), error: (events.find(e => e.type === 'error') || {}).error };
}

section('A finish reason is what makes an answer complete');
{
  const r = await run(frame({ choices: [{ delta: { content: 'Whole answer.' } }] }) + '\n\n' + frame({ choices: [{ delta: {}, finish_reason: 'stop' }] }) + '\n\ndata: [DONE]\n\n');
  ok(r.stop === 'end_turn' && r.ended && !r.error, 'stop: a normal end', r);
}

section('A stream that just ends is an interruption, not an end');
{
  const r = await run(frame({ choices: [{ delta: { content: 'Half of a rep' } }] }) + '\n\n');
  ok(r.text === 'Half of a rep', 'what arrived is passed on', r.text);
  ok(!r.ended && !r.stop && r.error && /stopped partway/.test(r.error.message), 'and it is reported as stopped partway, never as finished', r);
}

section('The last frame is read even with no line break after it');
{
  const r = await run(null, [frame({ choices: [{ delta: { content: 'Long answer' } }] }) + '\n\n', frame({ choices: [{ delta: {}, finish_reason: 'length' }] })]);
  ok(r.stop === 'max_tokens' && r.ended, 'the unterminated "length" frame is seen: cut at the length, with Continue', r);
}

section('An unknown finish reason is not taken for a normal end');
{
  const r = await run(frame({ choices: [{ delta: { content: 'Some text' } }] }) + '\n\n' + frame({ choices: [{ delta: {}, finish_reason: 'mystery_reason' }] }) + '\n\n');
  ok(!r.ended && r.error && /does not recognise \(mystery_reason\)/.test(r.error.message), 'it says the reason was not recognised', r);
}

if (report('a-partner-answer-is-complete-only-when-it-says-so') > 0) process.exitCode = 1;
done();
