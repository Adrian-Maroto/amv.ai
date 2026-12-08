/* WHAT THE TOOLS DID STAYS WITH THE ANSWER (Build 23 audit B23-09).

   The line that says what a tool is doing was replaced the moment prose
   began and gone when the answer ended, so afterwards nobody could see which
   tools ran or which failed. Each round that used tools now keeps a closed
   "Steps" list under its words, built from the results it really saved: done,
   failed, declined by the person, stopped. Nothing is listed that did not run
   through a tool, and a tool's name is text. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;

const r = await page.evaluate(async () => {
  document.getElementById('cookie-consent-banner')?.remove();
  const c = newConvObj('Tools');
  c.msgs = [
    { r: 'u', c: 'Check my code, set up a weekly job and remember my name' },
    { r: 'a', c: 'Let me do those.', model: S.model,
      _toolContent: [{ type: 'text', text: 'Let me do those.' },
        { type: 'tool_use', id: 't1', name: 'run_code', input: {} }, { type: 'tool_use', id: 't2', name: 'crew_add', input: {} },
        { type: 'tool_use', id: 't3', name: 'memory_add', input: {} }, { type: 'tool_use', id: 't4', name: 'deploy_site', input: {} },
        { type: 'tool_use', id: 't5', name: '<img src=x onerror="window.__x=1">', input: {} }],
      _toolResults: [{ tool_use_id: 't1', content: 'exit 0', is_error: false },
        { tool_use_id: 't2', content: 'The user DENIED permission to run "crew_add". Do not attempt it again.', is_error: true },
        { tool_use_id: 't3', content: 'storage full', is_error: true },
        { tool_use_id: 't4', content: 'Stopped by the user before "deploy_site" was asked about. Do not run it.', is_error: true }] },
    { r: 'a', c: 'Your code runs. I did not set up the job, as you declined.', model: S.model },
  ];
  S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
  const logs = () => [...document.querySelectorAll('#cm .tlog')];
  const first = logs()[0];
  const out = { n: logs().length, open: first && first.open, summary: first && first.querySelector('summary').textContent,
    rows: first ? [...first.querySelectorAll('li')].map(li => [...li.children].map(x => x.textContent).join('=')) : [],
    marks: first ? first.querySelectorAll('img').length : -1, x: window.__x };
  renderChatMsgs();
  out.afterRedraw = logs().length;
  c.msgs[1] = Object.assign({}, c.msgs[1], { streaming: true }); renderChatMsgs();
  out.whileStreaming = logs().length;
  return out;
});

section('A round that used tools keeps a closed list of them, with how each ended');
ok(r.n === 1, 'one list, under the round that used tools, none under the plain answer', r.n);
ok(r.open === false && r.summary === 'Steps: 5', 'closed by default, saying how many', r);
ok(r.rows.join('|') === 'run the code=Done|set up the job=Declined|remember this=Failed|publish the page=Stopped|<img src=x onerror="window.__x=1">=Not run', 'each tool by what it was asked to do, and its real outcome', r.rows);
ok(r.marks === 0 && r.x === undefined, 'a tool’s name is shown as text', r);
section('It stays');
ok(r.afterRedraw === 1, 'it is still there after the chat is drawn again', r.afterRedraw);
ok(r.whileStreaming === 0, 'and the live status line, not the list, shows while a round is still running', r.whileStreaming);

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
await app.close();
if (report('what-the-tools-did-stays-with-the-answer') > 0) process.exitCode = 1;
done();
