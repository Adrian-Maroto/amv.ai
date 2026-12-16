/* A LONG CHAT IS KEPT IN BOUNDS (Build 24 audit D07, D08, D09).

   D07 - one message longer than a request's six summary parts was read from
         its first character on every attempt: six calls, the cursor at
         zero, and again. Where an attempt stopped inside a message is now
         kept; the next goes on from there, and starts over only if the
         message changed.
   D08 - "keep the last six turns" held even when six turns could never fit
         the request, so the request was too big to send. The room the
         request really has now wins.
   D09 - two different pictures named chart.png gave the same digest, so a
         brief of the first was used for the second. A file is in the digest
         by what it is; renamed but unchanged, it reads the same. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;

section('D07 - a message too long for one request is read on, not over');
{
  const r = await page.evaluate(async () => {
    let calls = 0; const seen = [];
    aiComplete = async (prompt) => { calls++; seen.push(prompt.length); return 'brief after part ' + calls; };
    const big = 'x'.repeat(710000);
    const conv = { id: 'c-big', msgs: [{ r: 'u', c: big }, { r: 'a', c: 'ok' }, { r: 'u', c: 'next' }] };
    await _ctxCompact(conv, 1);
    const first = { calls, upto: conv.compact.upto, off: conv.compact.partial && conv.compact.partial.off };
    conv.compact.pending.retryAt = 0;              // the wait is over
    await _ctxCompact(conv, 1);
    const second = { calls, upto: conv.compact.upto, partial: !!conv.compact.partial, summary: conv.compact.summary };
    return { first, second };
  });
  ok(r.first.calls === 6 && r.first.upto === 0 && r.first.off >= 599000, 'the first attempt reads six parts and remembers where it stopped', r.first);
  ok(r.second.calls === 8 && r.second.upto === 1 && !r.second.partial, 'the next goes on from there and finishes the message - 8 calls in all, not 12 with nothing done', r.second);
  ok(r.second.summary === 'brief after part 8', 'and the brief is the one that read to the end', r.second.summary);
}
{
  const r = await page.evaluate(async () => {
    let calls = 0;
    aiComplete = async () => { calls++; return 'b' + calls; };
    const conv = { id: 'c-big2', msgs: [{ r: 'u', c: 'y'.repeat(710000) }, { r: 'a', c: 'ok' }] };
    await _ctxCompact(conv, 1);
    conv.msgs[0] = { r: 'u', c: 'z'.repeat(710000) };   // the message changed
    conv.compact.pending.retryAt = 0;
    await _ctxCompact(conv, 1);
    return { calls, upto: conv.compact.upto, off: conv.compact.partial && conv.compact.partial.off };
  });
  ok(r.calls === 12 && r.upto === 0 && r.off >= 599000, 'a message that changed is read from its start again, not continued', r);
}

section('D08 - the room a request has wins over keeping six turns');
{
  const r = await page.evaluate(() => {
    const msgs = Array.from({ length: 8 }, (_, i) => ({ r: i % 2 ? 'a' : 'u', c: 'w'.repeat(1600) }));
    const soft = _ctxSplit(msgs, 10);                    // a small budget alone keeps six, as designed
    const hard = _ctxSplit(msgs, 10, 10);                // but the request has room for none of them
    const fits = _ctxSplit(msgs, 10, 900);               // room for two
    return { soft: msgs.length - soft.from, hard: msgs.length - hard.from, fits: msgs.length - fits.from, fitsTok: fits.tokens };
  });
  ok(r.soft === 6, 'six are kept against the history budget, which is a preference', r);
  ok(r.hard === 1, 'but with room for none, only the message being answered goes', r);
  ok(r.fits === 2 && r.fitsTok <= 900, 'and with room for two, two - never more than fits', r);
}

section('D09 - a picture is in the digest by what it is');
{
  const r = await page.evaluate(() => {
    const pic = (data, name) => ({ r: 'u', c: [{ type: 'image', name, source: { type: 'base64', media_type: 'image/png', data } }, { type: 'text', text: 'what is this' }] });
    const a = _ctxSig([pic('AAAA' + 'q'.repeat(5000), 'chart.png')], 1);
    const b = _ctxSig([pic('BBBB' + 'r'.repeat(5000), 'chart.png')], 1);
    const renamed = _ctxSig([pic('AAAA' + 'q'.repeat(5000), 'sales.png')], 1);
    const text = _ctxSig([{ r: 'u', c: 'hello' }], 1) === _ctxSig([{ r: 'u', c: 'hello' }], 1);
    return { differs: a !== b, renamedSame: a === renamed, text };
  });
  ok(r.differs, 'two different pictures with the same name are different', r);
  ok(r.renamedSame, 'the same picture under another name is the same', r);
  ok(r.text, 'and plain text reads as it always did', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-long-chat-is-kept-in-bounds') > 0) process.exitCode = 1;
done();
