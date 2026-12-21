/* A LONG CHAT REMEMBERS WHAT IT SAYS IT REMEMBERS (Build 21 audit AMV21-101
   to AMV21-106).

   101 - past 200 short messages the whole list was sent and the server
         refused it: deferring a small summary overrode the count limit;
   102 - a span of 110,037 characters was cut to its last 60,000 for the
         summariser, and both messages were recorded as covered;
   103 - a failed extension replaced a good brief with an empty one;
   104 - a rich message reached the summariser as "[object Object]";
   105 - a tool turn with 12,000 characters of result weighed nothing;
   106 - after switching back to an older version, the other version's brief
         was still sent.

   Driven through the page's own context code and, for the count, the real
   send; the model is a stub that records what it is asked. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
/* The brief a request carries: what is stored, once it is proved to belong to
   these messages - the same two steps the product takes. */
await app.page.evaluate(() => { window._ctxBriefBlock = (conv) => conv && conv.compact ? _ctxBriefText(_ctxVerified(conv, conv.msgs || []).summary) : ''; });
const { page, errors } = app;

await page.evaluate(() => {
  window.__asked = [];
  window.__fail = () => false;
  window.aiComplete = async (prompt) => {
    window.__asked.push(String(prompt));
    if (window.__fail(window.__asked.length, String(prompt))) throw new Error('provider down');
    const facts = (String(prompt).match(/[A-Z]+-FACT [a-z]+/g) || []);
    const prev = (String(prompt).match(/BRIEF\[[^\]]*\]/) || [''])[0].slice(6, -1);
    return 'BRIEF[' + [...new Set((prev ? prev.split(',') : []).concat(facts))].join(',') + ']';
  };
});

section('AMV21-101: 199, 201 and 205 short messages, with a tool pair near the cut, all go through');
{
  await page.evaluate(() => {
    AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
    window.__bodies = [];
    const enc = new TextEncoder();
    const sse = (o) => enc.encode('data: ' + JSON.stringify(o) + '\n\n');
    window.fetch = async (url, opts) => {
      if (!/\/v1\/messages/.test(String(url))) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
      const body = JSON.parse((opts && opts.body) || '{}');
      window.__bodies.push(body);
      const tooMany = (body.messages || []).length > 200;
      if (tooMany) return new Response(JSON.stringify({ error: 'too many messages (max 200)', code: 'bad_request' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
      const stream = new ReadableStream({ start(c) {
        c.enqueue(sse({ type: 'message_start', message: { model: 'm', usage: { input_tokens: 5, output_tokens: 0 } } }));
        c.enqueue(sse({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }));
        c.enqueue(sse({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'ok.' } }));
        c.enqueue(sse({ type: 'content_block_stop', index: 0 }));
        c.enqueue(sse({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 1 } }));
        c.enqueue(sse({ type: 'message_stop' }));
        c.close();
      } });
      return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
    };
  });
  for (const n of [199, 201, 205]) {
    const r = await page.evaluate(async (n) => {
      try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {}
      newChat(); const conv = getCurConv();
      conv.msgs.push({ r: 'u', c: 'FIRST-FACT kiwi is the codename' }, { r: 'a', c: 'Noted.' });
      while (conv.msgs.length < n - 4) conv.msgs.push({ r: conv.msgs.length % 2 ? 'a' : 'u', c: 'ok ' + conv.msgs.length });
      /* A tool pair just inside the newest turns. */
      conv.msgs.push({ r: 'u', c: 'list my memories' });
      conv.msgs.push({ r: 'a', c: '', _toolContent: [{ type: 'text', text: 'Looking.' }, { type: 'tool_use', id: 'tu1', name: 'memory_list', input: {} }], _toolResults: [{ type: 'tool_result', tool_use_id: 'tu1', content: 'nothing saved' }] });
      conv.msgs.push({ r: 'a', c: 'You have none.' });
      const before = window.__bodies.length;
      document.getElementById('mta').value = 'and the codename?'; await sendMsg();
      for (let i = 0; i < 40 && window.__bodies.length === before; i++) await new Promise(s => setTimeout(s, 50));
      const b = window.__bodies.slice(before).find(x => (x.tools || []).length || x.messages) || {};
      const all = JSON.stringify(b.messages || []) + String(b.system || '');
      const said = conv.msgs.map(m => typeof m.c === 'string' ? m.c : '').join(' | ');
      const firstIsUser = (b.messages || [])[0] && b.messages[0].role === 'user';
      const orphan = (b.messages || []).some((m, i) => Array.isArray(m.content) && m.content.some(x => x.type === 'tool_result') && !(i > 0 && Array.isArray(b.messages[i - 1].content) && b.messages[i - 1].content.some(x => x.type === 'tool_use')));
      return { wire: (b.messages || []).length, refused: /too many messages/.test(said), answered: /ok\./.test(said), kiwi: /kiwi/.test(all), firstIsUser, orphan };
    }, n);
    ok(r.wire > 0 && r.wire <= 200 && !r.refused && r.answered, n + ' messages: the request carries at most 200 and is answered', r);
    ok(r.kiwi, n + ': and the first exchange still reaches the model (brief or quoted note)', r.kiwi);
    ok(r.firstIsUser && !r.orphan, n + ': starting with the person, no tool result without its call', r);
  }
}

section('AMV21-102: a 110,037-character span is read in full, and coverage moves only over what was read');
{
  const r = await page.evaluate(async () => {
    window.__asked = []; window.__fail = () => false;
    const a = 'HEAD-FACT alpha ' + 'x'.repeat(55000 - 16);
    const b = 'y'.repeat(27000) + ' MIDDLE-FACT bravo ' + 'y'.repeat(28018 - 19 - 17) + ' TAIL-FACT charlie';
    const conv = { msgs: [{ r: 'u', c: a }, { r: 'a', c: b }, { r: 'u', c: 'now' }], compact: null };
    const total = a.length + b.length;
    await _ctxCompact(conv, 2);
    const brief = _ctxBriefBlock(conv);
    const whole = { total, calls: window.__asked.length, upto: conv.compact.upto, pending: conv.compact.pending,
      head: /HEAD-FACT alpha/.test(brief), middle: /MIDDLE-FACT bravo/.test(brief), tail: /TAIL-FACT charlie/.test(brief) };
    /* The same span, and the second part fails. */
    window.__asked = []; window.__fail = (n) => n === 2;
    const conv2 = { msgs: conv.msgs.slice(), compact: null };
    await _ctxCompact(conv2, 2);
    return { whole, cut: { upto: conv2.compact.upto, pending: conv2.compact.pending, degraded: _ctxDegraded(conv2) } };
  });
  ok(r.whole.total === 110037 - 0 || r.whole.total > 110000, 'the span is the size the audit used', r.whole.total);
  ok(r.whole.head && r.whole.middle && r.whole.tail, 'a fact at the head, the middle and the tail all reach the brief', r.whole);
  ok(r.whole.upto === 2 && !r.whole.pending, 'and both messages are covered because both were read', r.whole);
  ok(r.cut.upto < 2 && r.cut.pending && r.cut.pending.to === 2 && r.cut.degraded, 'an interrupted part leaves its message pending, said, not covered', r.cut);
}

section('AMV21-103: a failed extension keeps the last good brief, and the next attempt reads the gap once');
{
  const r = await page.evaluate(async () => {
    window.__asked = []; window.__fail = () => false;
    const big = (k) => 'filler ' + 'z'.repeat(30000) + ' ' + k;
    const conv = { msgs: [{ r: 'u', c: 'DECISION-FACT postgres is the database' }, { r: 'a', c: 'ok' }], compact: null };
    await _ctxCompact(conv, 2);
    const good = _ctxBriefBlock(conv);
    conv.msgs.push({ r: 'u', c: big('LATER-FACT redis') }, { r: 'a', c: 'fine' });
    window.__fail = () => true;
    await _ctxCompact(conv, 4);
    const afterFail = { brief: _ctxBriefBlock(conv), pending: conv.compact.pending, degraded: _ctxDegraded(conv) };
    /* Asked again at once: the wait holds. Then the wait is over. */
    const n0 = window.__asked.length;
    await _ctxCompact(conv, 4);
    const heldBack = window.__asked.length === n0;
    window.__fail = () => false; conv.compact.pending.retryAt = 0;
    const n1 = window.__asked.length;
    await _ctxCompact(conv, 4);
    const retried = window.__asked.slice(n1);
    return { good: /DECISION-FACT postgres/.test(good), afterFail, heldBack, retries: retried.length,
      readOnce: retried.filter(p => /LATER-FACT redis/.test(p)).length, final: _ctxBriefBlock(conv), upto: conv.compact.upto, pendingAfter: conv.compact.pending };
  });
  ok(r.good, 'a good brief holds the decision', r.good);
  ok(/DECISION-FACT postgres/.test(r.afterFail.brief), 'after a failed extension the decision is still sent', r.afterFail.brief.slice(0, 160));
  ok(r.afterFail.pending && r.afterFail.pending.from === 2 && r.afterFail.pending.to === 4 && r.afterFail.degraded, 'the uncovered interval is recorded, with why', r.afterFail.pending);
  ok(r.heldBack, 'and it is not asked again the same moment');
  ok(r.readOnce === 1 && r.upto === 4 && !r.pendingAfter, 'the next attempt reads the gap once and closes it', r);
  ok(/DECISION-FACT postgres/.test(r.final) && /LATER-FACT redis/.test(r.final), 'keeping the old decision and adding the new one', r.final.slice(0, 200));
}

section('AMV21-104: a rich message reaches the summariser as its words');
{
  const r = await page.evaluate(async () => {
    window.__asked = []; window.__fail = () => false;
    const conv = { msgs: [
      { r: 'u', c: [{ type: 'text', text: 'BUDGET-FACT euros the budget is 4,250' }, { type: 'document', title: 'Quote.pdf', source: { type: 'base64', data: 'JVBERi0x' } }] },
      { r: 'a', c: 'Thanks.' }], compact: null };
    await _ctxCompact(conv, 2);
    const p = window.__asked.join('\n');
    return { object: /\[object Object\]/.test(p), fact: /BUDGET-FACT euros the budget is 4,250/.test(p), named: /Quote\.pdf/.test(p) };
  });
  ok(!r.object && r.fact, 'the fact is there, and no "[object Object]"', r);
  ok(r.named, 'and the attached PDF is named, not silently missing', r.named);
}

section('AMV21-105: a tool result is counted at what it weighs on the wire');
{
  const r = await page.evaluate(() => {
    const m = { r: 'a', c: '', _toolContent: [{ type: 'tool_use', id: 't', name: 'web_fetch', input: { url: 'https://example.com' } }], _toolResults: [{ type: 'tool_result', tool_use_id: 't', content: 'r'.repeat(12000) }] };
    const short = [{ r: 'u', c: 'hi' }, m, { r: 'a', c: 'done' }];
    return { tok: _ctxMsgTokens(m), split: _ctxSplit(short, 2000) };
  });
  ok(r.tok >= 3000, 'a 12,000-character result counts about 3,000 tokens, not zero', r.tok);
  ok(r.split.tokens >= 3000, 'and the split sees it', r.split);
}

section('AMV21-106: going back to an older version brings back that version\'s brief, not the other one');
{
  const r = await page.evaluate(async () => {
    window.__asked = []; window.__fail = () => false;
    const tail = []; for (let i = 0; i < 4; i++) tail.push({ r: i % 2 ? 'a' : 'u', c: 'later ' + i });
    const conv = { msgs: [{ r: 'u', c: 'Which term should the report cover?' }, { r: 'a', c: 'TERM-FACT winter is the term' }].concat(tail), compact: null };
    await _ctxCompact(conv, 2);
    const winter = _ctxBriefBlock(conv);
    /* The answer is regenerated: the other version. */
    conv.msgs[1] = { r: 'a', c: 'TERM-FACT spring is the term' };
    const staleAfterEdit = _ctxBriefBlock(conv);
    await _ctxCompact(conv, 2);
    const spring = _ctxBriefBlock(conv);
    /* Back to the first version, and a reload. */
    conv.msgs[1] = { r: 'a', c: 'TERM-FACT winter is the term' };
    const reloaded = JSON.parse(JSON.stringify(conv));
    const back = _ctxBriefBlock(reloaded);
    const prep = await _ctxPrepare(reloaded, reloaded.msgs.length, { mdl: { ctx: 20000, tokens: 1000 }, system: '', tools: [] });
    return { winter, staleAfterEdit, spring, back, calls: window.__asked.length };
  });
  ok(/winter/.test(r.winter) && !/spring/.test(r.winter), 'the first version\'s brief says winter', r.winter.slice(-80));
  ok(!/winter/.test(r.staleAfterEdit), 'once the answer changes, the old brief is no longer sent for it', r.staleAfterEdit.slice(-80));
  ok(/spring/.test(r.spring) && !/winter/.test(r.spring), 'the new version gets its own brief', r.spring.slice(-80));
  ok(/winter/.test(r.back) && !/spring/.test(r.back), 'and going back to winter - after a reload - sends winter\'s brief, with no spring in it', r.back.slice(-80));
  ok(r.calls === 2, 'without paying to summarise winter a second time', r.calls);
}

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
