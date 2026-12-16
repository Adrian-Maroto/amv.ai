/* A BRIEF SAYS WHAT IT COVERS (Build 21 audit AMV21-64).

   The portable brief read S.cid, which does not exist, so every brief was
   titled "Conversation"; a message carrying an attachment became
   "[object Object]"; and when the summary could not be written the offline
   fallback kept the last 8,000 characters while still claiming "all". Driven
   through _ctxBuildHandoff with the summary unavailable, then resumed. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page } = app;

const build = (n) => page.evaluate(async (n) => {
  const id = 'c-brief-' + n;
  const msgs = [
    { r: 'u', c: [{ type: 'text', text: 'Here is the plan' }], d: 'Here is the plan [attached: plan.pdf]' },
    { r: 'a', c: 'x'.repeat(n) },
  ];
  S.convs = [{ id, title: 'Lisbon move', msgs }].concat((S.convs || []).filter(c => !/^c-brief-/.test(c.id)));
  S.cur = id;
  const real = window.aiComplete;
  window.aiComplete = async () => { throw new Error('offline'); };
  aiComplete = window.aiComplete;
  let h;
  try { h = await _ctxBuildHandoff('chat'); } finally { window.aiComplete = real; aiComplete = real; }
  /* Since Build 24 audit D01 the brief is the conversation's, not a global. */
  window.__lastBrief = h;
  const ctx = _handoffContext('chat', { brief: h });
  return { title: h.title, covered: h.covered, range: h.range, convId: h.convId, obj: /\[object Object\]/.test(h.summary),
    caption: /plan\.pdf/.test(h.summary), len: h.summary.length, ctx };
}, n);

section('a short conversation');
let r = await build(100);
ok(r.title === 'Lisbon move', 'the brief is titled after the open conversation', r.title);
ok(r.convId === 'c-brief-100', 'and names it', r.convId);
ok(r.covered === 'all', 'a short one is covered whole', r.covered);
ok(!r.obj && r.caption, 'a message with an attachment is its text and caption, never [object Object]', r);
ok(!/covers only/.test(r.ctx), 'the engine is not told anything is missing', r.ctx.slice(0, 200));

section('a long conversation, summary unavailable');
r = await build(20000);
ok(r.covered === 'last-8000-chars', 'the fallback says it kept the last 8,000 characters', r.covered);
ok(r.range && r.range.to - r.range.from === 8000 && r.range.of > 20000, 'with the exact range', r.range);
ok(r.len === 8000, 'and that is what it kept', r.len);
ok(/covers only the last 8000 of \d+ characters/.test(r.ctx), 'the engine is told the brief is only the end', r.ctx.slice(0, 240));

section('resumed');
const said = await page.evaluate(() => {
  _ctxResume(window.__lastBrief, 'chat');
  const m = getMsgs(); return String((m[m.length - 1] || {}).c || '');
});
ok(/only its most recent part/.test(said) && !/every decision/.test(said), 'the resumed chat says the start may be missing', said.slice(0, 200));

report(app.errors);
await app.close();
done();
