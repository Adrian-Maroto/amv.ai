/* A TURN KEEPS ITS OWN CONVERSATION, START TO FINISH (Build 21 audit
   AMV21-39, AMV21-40, AMV21-41, AMV21-42).

   Four ways one chat's turn could reach into another:
     39 - after a tool ran, the follow-up named no chat, so it resolved the one
          ON SCREEN and sent that chat's history to the model;
     40 - the request was assembled from the chat on screen: its project's
          instructions, its temporary flag, its tone, its study mode;
     41 - a message whose chat was closed while routing waited was put into
          whichever chat was on screen and sent there;
     42 - one page-wide tool-round counter, so two chats answering at once
          reset and spent each other's four rounds.

   Driven with the real composer, the real send and the real stream reader;
   the model is a stub that records each request it is sent. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'S', email: 's@x.com', ini: 'S' } });
const { page, errors } = app;

await page.evaluate(() => {
  AMV_API.base = 'https://amv-stub.workers.dev'; AMV_API.token = 't';
  window.__bodies = [];
  /* What the model does next, per chat tag: 'text', or 'tool' (ask for a tool). */
  window.__mode = {};
  const enc = new TextEncoder();
  const sse = (o) => enc.encode('data: ' + JSON.stringify(o) + '\n\n');
  window.fetch = async (url, opts) => {
    if (!/\/v1\/messages/.test(String(url))) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    const body = JSON.parse((opts && opts.body) || '{}');
    const all = JSON.stringify(body.messages || []);
    const tag = /alpha/.test(all) ? 'alpha' : /bravo/.test(all) ? 'bravo' : 'other';
    window.__bodies.push({ at: Date.now(), n: (body.messages || []).length, last: JSON.stringify((body.messages || []).slice(-1)).slice(0, 90), tag, system: typeof body.system === 'string' ? body.system : JSON.stringify(body.system || ''), keys: Object.keys(body), messages: all, tools: (body.tools || []).map(t => t.name) });
    const mode = window.__mode[tag] || 'text';
    const toolName = (body.tools || []).map(t => t.name).find(n => n === 'memory_list') || ((body.tools || [])[0] || {}).name;
    const stream = new ReadableStream({ async start(c) {
      c.enqueue(sse({ type: 'message_start', message: { model: 'm', usage: { input_tokens: 5, output_tokens: 0 } } }));
      await new Promise(r => setTimeout(r, 30));
      if (mode === 'tool' && toolName) {
        c.enqueue(sse({ type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'tu' + window.__bodies.length, name: toolName, input: {} } }));
        c.enqueue(sse({ type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{}' } }));
        c.enqueue(sse({ type: 'content_block_stop', index: 0 }));
        c.enqueue(sse({ type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 3 } }));
      } else {
        c.enqueue(sse({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }));
        c.enqueue(sse({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Answer for ' + tag + '.' } }));
        c.enqueue(sse({ type: 'content_block_stop', index: 0 }));
        c.enqueue(sse({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 3 } }));
      }
      c.enqueue(sse({ type: 'message_stop' }));
      c.close();
    } });
    return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  };
  /* The tool itself: held until the test lets it go, so chats can be
     switched while it runs. */
  window.__release = null;
  window.__toolRuns = 0;
  window._amvRunTool = async () => {
    window.__toolRuns++;
    if (window.__hold) await new Promise(r => { window.__release = r; });
    return { ok: true, text: 'nothing saved' };
  };
});
const fresh = () => page.evaluate(() => { try { AEGIS._lastSend = 0; AEGIS._times = []; } catch (e) {} });
const sendIn = (id, text) => page.evaluate(([i, t]) => { loadConv(i); document.getElementById('mta').value = t; sendMsg(); }, [id, text]);
const textOf = (id) => page.evaluate((i) => ((S.convs.find(c => c.id === i) || {}).msgs || []).map(m => m.r + ':' + (typeof m.c === 'string' ? m.c : '[blocks]')).join(' | '), id);

/* Two projects told apart by their instructions, a chat in each, and a third
   chat with a history of its own. */
const ids = await page.evaluate(() => {
  const ws = (id, name, instr) => ({ id, name, icon: '📁', desc: '', instructions: instr, memory: [], created: Date.now(), updated: Date.now(), convs: [] });
  S.workspaces = [ws('wsAlpha', 'Alpha', 'ALPHA-PROJECT-NOTE: always answer about alpha.'), ws('wsBeta', 'Beta', 'BETA-PROJECT-NOTE: always answer about beta.')].concat(S.workspaces || []);
  const a = newConvObj('A'); a.id = 'cA'; a.wsId = 'wsAlpha'; a.tone = 'ALPHA-TONE formal';
  const b = newConvObj('B'); b.id = 'cB'; b.wsId = 'wsBeta'; b.tone = 'BETA-TONE playful';
  b.msgs.push({ r: 'u', c: 'bravo history question' }, { r: 'a', c: 'BRAVO-HISTORY answer' });
  S.convs = [a, b].concat(S.convs || []); S.cur = 'cA'; setTab('chat');
  return { A: 'cA', B: 'cB' };
});

section('AMV21-40: the request is built from the chat it was sent in, not the one on screen');
{
  await fresh();
  await page.evaluate(() => { window.__bodies = []; window.__mode = { alpha: 'text' };
    loadConv('cA'); document.getElementById('mta').value = 'alpha question one'; sendMsg();
    /* Before anything is awaited, the person is already looking at B. */
    loadConv('cB'); });
  await page.waitForFunction(() => window.__bodies.length >= 1 && !_TURNS.size, null, { timeout: 10000 }).catch(() => {});
  const b = await page.evaluate(() => window.__bodies[0] || null);
  ok(b && /ALPHA-PROJECT-NOTE/.test(b.system) && !/BETA-PROJECT-NOTE/.test(b.system), 'its own project\'s instructions, not the other project\'s', b && { keys: b.keys, sys: b.system.slice(0, 200) });
  ok(b && /ALPHA-TONE/.test(b.system) && !/BETA-TONE/.test(b.system), 'its own tone, not the other chat\'s', b && (b.system.match(/[A-Z]+-TONE[^\n]*/) || [''])[0]);
  ok(b && !/bravo/.test(b.messages), 'and none of the other chat\'s messages', b && b.messages.slice(0, 120));
  ok(/Answer for alpha/.test(await textOf('cA')) && !/alpha/.test(await textOf('cB')), 'the answer landed in its own chat');
}

section('AMV21-39: after a tool runs, the follow-up carries its own chat, whichever is on screen');
{
  await fresh();
  await page.evaluate(() => { window.__bodies = []; window.__mode = { alpha: 'tool' }; window.__hold = true; });
  await sendIn('cA', 'alpha question two');
  await page.waitForFunction(() => window.__release, null, { timeout: 10000 }).catch(() => {});
  /* The tool is running. The person goes to B, and the model will answer
     with text from now on. */
  await page.evaluate(() => { loadConv('cB'); window.__mode = { alpha: 'text' }; window.__hold = false; window.__release(); });
  await page.waitForFunction(() => window.__bodies.length >= 2 && !_TURNS.size, null, { timeout: 10000 }).catch(() => {});
  const bodies = await page.evaluate(() => window.__bodies);
  const follow = bodies[1];
  ok(bodies.length === 2 && follow && follow.tag === 'alpha', 'the follow-up went out with alpha\'s history', bodies.map(x => x.tag));
  ok(follow && !/BRAVO-HISTORY|bravo history/.test(follow.messages), 'and nothing from the chat on screen', follow && follow.messages.slice(-160));
  ok(follow && /tool_result/.test(follow.messages), 'carrying the tool\'s result', '');
  const b = await textOf('cB');
  ok(!/alpha|Answer for/.test(b), 'the chat on screen gained nothing', b);
  ok(/Answer for alpha/.test(await textOf('cA')), 'the final answer is in alpha');
}

section('AMV21-42: two chats using tools at once each get their own four rounds');
{
  await fresh();
  await page.evaluate(() => { window.__bodies = []; window.__mode = { alpha: 'tool', bravo: 'tool' }; window.__hold = false;
    const b = S.convs.find(c => c.id === 'cB'); b.msgs = []; b.wsId = null; });
  await sendIn('cA', 'alpha question three');
  await page.waitForTimeout(60);
  await fresh();
  await sendIn('cB', 'bravo question three');
  await page.waitForFunction(() => !_TURNS.size && window.__bodies.length >= 10, null, { timeout: 20000 }).catch(() => {});
  /* Chat requests only - the ones offering tools. A chat also asks for a
     short summary of itself in the background, which is not a tool round. */
  const r = await page.evaluate(() => ({ a: window.__bodies.filter(x => x.tag === 'alpha' && x.tools.length).length, b: window.__bodies.filter(x => x.tag === 'bravo' && x.tools.length).length }));
  ok(r.a === 5 && r.b === 5, 'each made its first request and exactly four follow-ups, whatever the other did', r);
  for (const id of ['cA', 'cB']) {
    const t = await textOf(id);
    ok(/stopped here after 4 rounds/.test(t), (id === 'cA' ? 'alpha' : 'bravo') + ' says it stopped at its own limit', t.slice(-160));
  }
}

section('AMV21-41: a message whose chat closes while it waits is not sent anywhere else');
{
  await fresh();
  const before = await textOf('cB');
  await page.evaluate(() => { window.__bodies = []; window.__mode = {};
    const c = newConvObj('Temporary'); c.id = 'cTemp'; c.temp = true; S.convs.unshift(c);
    loadConv('cTemp'); document.getElementById('mta').value = 'private draft for the temporary chat';
    _attHold(new Promise(r => { window.__read = r; })); sendMsg(); sendMsg();
    /* While its file is being read, the temporary chat is left and goes away. */
    S.convs = S.convs.filter(x => x.id !== 'cTemp'); loadConv('cB'); setTimeout(() => window.__read(), 200); });
  await page.waitForTimeout(1200);
  const r = await page.evaluate(() => ({ sent: window.__bodies.filter(x => /private draft/.test(x.messages)).length, box: document.getElementById('mta').value,
    toast: [...document.querySelectorAll('#toast-wrap .toast')].map(t => t.textContent).join(' | ') }));
  ok(r.sent === 0, 'the draft went nowhere - not to the model, in any chat', r.sent);
  ok((await textOf('cB')) === before, 'the chat on screen gained nothing', '');
  ok(r.box === 'private draft for the temporary chat', 'what was typed is back in the box, not lost', r.box);
  ok(/was closed, so it was not sent/.test(r.toast), 'and it says why', r.toast);
}

section('A message sent while its file was still being read goes to the chat it was sent in');
{
  await fresh();
  const n = (t) => t.split('u:what is in this file').length - 1, a = n(await textOf('cA')), b = await textOf('cB');
  await page.evaluate(() => { window.__bodies = []; window.__mode = {}; window.__hold = false;
    loadConv('cA'); document.getElementById('mta').value = 'what is in this file';
    _attHold(new Promise(r => { window.__read = r; }).then(() => { S.att = { kind: 'text', name: 'notes.txt', data: 'KITE' }; })); sendMsg(); sendMsg();
    loadConv('cB'); document.getElementById('mta').value = 'half a thought'; setTimeout(() => window.__read(), 200); });
  await page.waitForFunction(() => window.__bodies.some(x => /what is in this file/.test(x.messages)) && !_TURNS.size, null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => ({ sent: window.__bodies.filter(x => /what is in this file/.test(x.messages) && x.tools.length), box: document.getElementById('mta').value, att: S.att, cur: S.cur }));
  ok(r.sent.length === 1 && /KITE/.test(r.sent[0].messages), 'sent once, however often Send was pressed, with its file', r.sent.map(x => x.messages.slice(-200)));
  ok((await page.evaluate(() => JSON.stringify(S.convs.find(c => c.id === 'cA').msgs.slice(-2)))).includes('what is in this file'), 'into the chat it was written in', (await textOf('cA')).slice(-200));
  ok((await textOf('cB')) === b && r.box === 'half a thought' && !r.att && r.cur === 'cB', 'and the chat on screen, its box and its file line are untouched', { box: r.box, att: r.att, cur: r.cur });
}

ok(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
report(); await app.close(); done();
