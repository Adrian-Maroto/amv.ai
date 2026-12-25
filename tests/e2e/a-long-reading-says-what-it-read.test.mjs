/* A LONG READING SAYS WHAT IT READ, AND A CANCELLED ONE GIVES EVERYTHING BACK
   (Build 21 audit AMV21-43, AMV21-44).

   43 - cancelling the long-reading question with a file attached cleared the
        file AND the question: only a plain long paste came back.
   44 - a part whose notes came back empty still counted as read, so the
        answer claimed the whole message while a part in the middle had
        produced nothing.

   A message long enough to be read in parts is built for real (over the
   direct limit); the engine that takes notes is a stub. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;

await page.evaluate(() => {
  AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
  try { Object.defineProperty(AMV_API, 'live', { get: () => true, configurable: true }); } catch (e) { AMV_API.live = true; }
  window.__confirm = false;
  window.showConfirmAsync = async () => window.__confirm;
  window.__sent = [];
  window._callAI = async (msgs) => { window.__sent.push(msgs[msgs.length - 1]); };
  window.__notes = [];
  window.aiComplete = async (prompt) => { const m = prompt.match(/PART (\d+) OF/); const k = m ? +m[1] : 0; return window.__notes.length ? window.__notes.shift()(k) : 'Notes for part ' + k + ': the facts in it.'; };
  /* Long enough to need parts: over the direct limit, plain prose. */
  window.__long = (n) => Array.from({ length: n }, (_, i) => 'Sentence ' + i + ' of the reading, with a fact in it.').join(' ');
});

section('AMV21-43: cancelling a long attached reading gives back the question and the file');
{
  const r = await page.evaluate(async () => {
    newChat();
    const data = window.__long(34000);    // ~1.7 million characters: three parts
    S.att = { kind: 'text', name: 'harbor-reading.txt', data, size: data.length };
    try { showAttChip(); } catch (e) {}
    const box = document.getElementById('mta'); box.value = 'Summarize this reading';
    window.__confirm = false;
    await sendMsg();
    return { box: box.value, att: S.att && S.att.name, chip: !!(document.getElementById('ac') || {}).textContent, sent: window.__sent.length,
             msgs: getCurConv().msgs.length };
  });
  ok(r.box === 'Summarize this reading', 'the question is back in the box', r.box);
  ok(r.att === 'harbor-reading.txt' && r.chip, 'and the file is attached again, shown', r);
  ok(r.sent === 0 && r.msgs === 0, 'nothing was sent and nothing was added to the chat', r);
}

section('AMV21-44: a part that comes back empty is read again, then named - never counted');
{
  const r = await page.evaluate(async () => {
    const text = window.__long(34000);
    window.__confirm = true;
    /* Three parts. Part 2 comes back empty twice; the others are read. */
    window.__notes = [k => 'Notes for part 1: the harbor opens at six.', k => '', k => '   ', k => 'Notes for part 3: tickets are cheap.'];
    const out = await _readLongMessage(text);
    const toasts = [...document.querySelectorAll('#toast-wrap .toast')].map(t => t.textContent).join(' | ');
    return { parts: out && out.parts, missed: out && out.missed, content: out ? out.content.slice(0, 4000) : '', toasts, left: window.__notes.length };
  });
  ok(r.parts === 3, 'the message was read in three parts', r.parts);
  ok(r.left === 0, 'the empty part was asked for once more, and no more than that', r.left);
  ok(Array.isArray(r.missed) && r.missed.length === 1 && r.missed[0].part === 2 && r.missed[0].from > 1, 'part 2 is reported as not read, with its character range', r.missed);
  ok(/Part 2 of 3 \(characters [\d,]+-[\d,]+\)\n\[NOT READ/.test(r.content), 'the engine is told part 2 was not read', r.content.slice(0, 400));
  ok(/do not claim anything about them/.test(r.content), 'and told not to claim anything about it', '');
  ok(/Part 2 of your message could not be read\. The answer is based on the rest\./.test(r.toasts), 'the person is told which part, before the answer', r.toasts.slice(-200));
}

section('A part that is read on the second try counts as read');
{
  const r = await page.evaluate(async () => {
    window.__notes = [k => 'Notes for part 1.', k => '', k => 'Notes for part 2 on the second try.', k => 'Notes for part 3.'];
    const out = await _readLongMessage(window.__long(34000));
    return { missed: out && out.missed, ok: out && /second try/.test(out.content) };
  });
  ok(r.missed && r.missed.length === 0 && r.ok, 'nothing is missing, and the second reading is used', r);
}

section('AMV21-44: the original can be read back word for word, where the notes went blank');
{
  const r = await page.evaluate(async () => {
    newChat();
    S.att = null;   /* the first section leaves its file attached */
    const conv = S.cur;
    /* A known fact in the middle part, whose notes come back empty twice. */
    const before = window.__long(18000), after = window.__long(18000);   /* over the direct limit, so it is read in parts */
    const FACT = 'The ferry to Birch Island leaves at 07:42 from pier nine.';
    const text = before + ' ' + FACT + ' ' + after;
    window.__confirm = true; window.__sent = [];
    window.__notes = [k => 'Notes for part 1.', k => '', k => '', k => 'Notes for part 3.'];
    const box = document.getElementById('mta'); box.value = text;
    await sendMsg();
    const sent = window.__sent[0];
    const content = sent ? (typeof sent.c === 'string' ? sent.c : JSON.stringify(sent.c)) : '';
    const offered = longSourceToolsOffered(conv).map(t => t.name);
    const missed = (content.match(/Part 2 of 3 \(characters ([\d,]+)-([\d,]+)\)\n\[NOT READ/) || []).slice(1).map(x => +x.replace(/,/g, ''));
    const found = await _amvRunTool('long_source', { find: 'ferry to Birch Island' }, () => {}, { conv });
    const span = await _amvRunTool('long_source', { from: text.indexOf(FACT) + 1, to: text.indexOf(FACT) + FACT.length }, () => {}, { conv });
    const tooFar = await _amvRunTool('long_source', { from: text.length + 5 }, () => {}, { conv });
    const absent = await _amvRunTool('long_source', { find: 'submarine timetable' }, () => {}, { conv });
    /* Another chat: not offered, and nothing to read. */
    newChat();
    const other = S.cur;
    const elsewhere = { offered: longSourceToolsOffered(other).length, read: (await _amvRunTool('long_source', { find: 'ferry' }, () => {}, { conv: other })).text };
    const saved = JSON.stringify((S.convs.find(c => c.id === conv) || {}).msgs || []).length;
    return { FACT, len: text.length, missed, factAt: text.indexOf(FACT) + 1, hint: /call long_source with a character range or a phrase/.test(content), offered,
      found: found && found.text, span: span && span.text, tooFar: tooFar && tooFar.text, absent: absent && absent.text, elsewhere, saved };
  });
  const Q3 = '"' + '"' + '"';
  ok(r.missed.length === 2 && r.factAt >= r.missed[0] && r.factAt <= r.missed[1], 'the fact sits in the part whose notes came back empty', { missed: r.missed, factAt: r.factAt });
  ok(r.hint, 'the engine is told the original is held and how to read it', r.hint);
  ok(r.offered.join() === 'long_source', 'in that chat the read-back tool is offered', r.offered);
  ok(r.found && r.found.includes(r.FACT) && r.found.includes('phrase starts at ' + (r.factAt + 'The '.length)), 'finding a phrase returns the exact sentence and where it is', r.found && r.found.slice(0, 200));
  ok(r.span && r.span.includes(Q3 + '\n' + r.FACT + '\n' + Q3), 'a character range returns exactly those characters, word for word', r.span);
  ok(/past its end/.test(r.tooFar) && /Not found anywhere/.test(r.absent), 'a range past the end and a phrase that is not there are said plainly', [r.tooFar, r.absent]);
  ok(r.elsewhere.offered === 0 && /not held/.test(r.elsewhere.read), 'another chat is neither offered the tool nor able to read the original', r.elsewhere);
  ok(r.saved < 200000, 'and the saved chat does not carry the whole original (' + r.len.toLocaleString() + ' characters)', r.saved);
}

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
