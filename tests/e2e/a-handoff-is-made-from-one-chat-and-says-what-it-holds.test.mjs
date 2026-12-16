/* A HANDOFF IS MADE FROM ONE CHAT, AND SAYS WHAT IT HOLDS
   (Build 24 audit D02, D03, D04).

   D02 - switching chats while the brief was being written gave the first
         chat's title and text with the second chat's id. Everything in the
         package is now named when it is asked for; a chat deleted while its
         brief was written is carried nowhere.
   D03 - a brief that came back blank was passed on labelled as covering the
         whole chat. A blank or spaces-only brief now carries the chat's own
         words and says so; a refused one carries the end and says how much;
         an empty chat makes nothing.
   D04 - forty of the person's saved memories rode in every package, which is
         made to be pasted to somebody else. None do now, and an older
         package that holds some is read without them. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;

const seed = () => page.evaluate(() => {
  const a = newConvObj('Topic one'); a.title = 'Topic one'; a.msgs = [{ r: 'u', c: 'Apples in the orchard' }, { r: 'a', c: 'Plant them in rows.' }];
  const b = newConvObj('Topic two'); b.title = 'Topic two'; b.msgs = [{ r: 'u', c: 'Train routes' }, { r: 'a', c: 'Take the coast line.' }];
  S.convs = [a, b]; S.cur = a.id; renderChatMsgs();
  return { a: a.id, b: b.id };
});

section('D02 - switched to another chat while the brief is written');
{
  const ids = await seed();
  const r = await page.evaluate(async ({ a, b }) => {
    aiComplete = (prompt) => new Promise(res => setTimeout(() => res('BRIEF FROM: ' + (/Apples/.test(prompt) ? 'A' : 'B')), 300));
    const p = _ctxBuildHandoff('chat');
    await new Promise(x => setTimeout(x, 50));
    S.cur = b; renderChatMsgs();
    const h = await p;
    return { title: h.title, id: h.convId, summary: h.summary, a, b };
  }, ids);
  ok(r.title === 'Topic one' && r.id === r.a && r.summary === 'BRIEF FROM: A', 'title, id and text are all the first chat’s', r);
}
{
  const ids = await seed();
  const r = await page.evaluate(async ({ a }) => {
    window.__toasts = []; const t0 = toast; toast = (m) => { window.__toasts.push(String(m)); };
    aiComplete = () => new Promise(res => setTimeout(() => res('A brief'), 300));
    const before = S.convs.length;
    const p = _ctxHandoffFlow('chat');
    await new Promise(x => setTimeout(x, 60));
    S.convs = S.convs.filter(c => c.id !== a);
    await p; toast = t0;
    return { made: S.convs.length - (before - 1), carried: S.convs.some(c => c.brief), toasts: window.__toasts };
  }, ids);
  ok(r.made === 0 && !r.carried && r.toasts.some(x => /deleted while its handoff was being made/.test(x)), 'deleted while it was written: nothing is carried, and the person is told', r);
}

section('D03 - a blank brief is not a brief of everything');
for (const [what, reply] of [['empty', ''], ['spaces only', '   \n  ']]) {
  await seed();
  const r = await page.evaluate(async (reply) => {
    aiComplete = async () => reply;
    const h = await _ctxBuildHandoff('chat');
    _ctxResume(h, 'chat', 'tok');
    const said = (getMsgs().slice(-1)[0] || {}).c || '';
    return { covered: h.covered, summary: h.summary, said };
  }, reply);
  ok(r.covered === 'raw' && /Apples in the orchard/.test(r.summary), what + ': the chat’s own words go, labelled as such - not "all"', r);
  ok(/carried the previous chat itself, word for word/.test(r.said), 'and the resumed chat says so', r.said);
}
{
  await page.evaluate(() => { const a = newConvObj('Long'); a.msgs = [{ r: 'u', c: 'x'.repeat(20000) }, { r: 'a', c: 'END_MARK' }]; S.convs = [a]; S.cur = a.id; });
  const r = await page.evaluate(async () => { aiComplete = async () => { throw new Error('refused'); }; const h = await _ctxBuildHandoff('chat'); return { covered: h.covered, len: h.summary.length, end: /END_MARK/.test(h.summary), range: h.range }; });
  ok(r.covered === 'last-8000-chars' && r.len === 8000 && r.end && r.range.of > 8000, 'refused: the end of the chat, and how much of it', r);
}
{
  await page.evaluate(() => { const a = newConvObj('Empty'); a.msgs = []; S.convs = [a]; S.cur = a.id; });
  const r = await page.evaluate(async () => { aiComplete = async () => ''; try { await _ctxBuildHandoff('chat'); return 'made'; } catch (e) { return e.message; } });
  ok(/nothing in this chat to hand on/.test(r), 'an empty chat makes no handoff at all', r);
}

section('D04 - no memories in a handoff');
{
  await seed();
  const r = await page.evaluate(async () => {
    S.memory = Array.from({ length: 44 }, (_, i) => ({ id: 'm' + i, text: 'SECRET_NOTE_' + i }));
    aiComplete = async () => 'A brief';
    const h = await _ctxBuildHandoff('chat');
    const tok = _ctxEncode(h);
    const back = _ctxDecode(tok);
    const old = _ctxDecode(_ctxEncode(Object.assign({}, h, { memory: [{ text: 'OLD_SECRET' }] })));
    return { has: 'memory' in h, inToken: /SECRET_NOTE/.test(atob(tok.replace(/^AMVCTX1:/, ''))), back: 'memory' in back, old: 'memory' in old, summary: old.summary };
  });
  ok(!r.has && !r.inToken && !r.back, 'with 44 saved, the package holds none of them', r);
  ok(!r.old && r.summary === 'A brief', 'an older package that holds memories is read without them', r);
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('a-handoff-is-made-from-one-chat-and-says-what-it-holds') > 0) process.exitCode = 1;
done();
