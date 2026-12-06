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
  ok(/could not be read; the answer is based on the rest/.test(r.toasts), 'the person is told which part, before the answer', r.toasts.slice(-200));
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

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
