/* A STEP ASKS ONCE, AND NEVER FOR GOOD (owner's decision left to AMV, Dec 9;
   docs/RESEARCH.md, "Approving a connector's action").

   Weighed and refused: "allow this connector for the rest of the chat". A
   standing approval is what instructions planted in a web page or a document
   ride on, and the protocol itself says a connector's own claim to be
   read-only must not decide anything. Built instead: the connector calls the
   model chose in ONE step - all decided before any of them ran, so none can
   have been shaped by another's result - are asked about in one question,
   each shown with its service and every argument. "Allow all" runs them;
   anything else asks one by one. Five or more are always asked one by one.
   And the question lives in consent.js: if it cannot be fetched, nothing
   runs and the person is told. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat', user: { name: 'A', email: 'a@x.com', ini: 'A' } });
const p = app.page;
await p.evaluate(() => document.getElementById('cookie-consent-banner')?.remove());

section('The question for one step lists every call in full');
const q = await p.evaluate(async () => {
  const real = window._showModalAsync; let shown = null, answer = true;
  window._showModalAsync = async (o) => { shown = o; return answer; };
  const calls = [{ name: 'mcp__notion__search', input: { query: 'Q3 roadmap' } }, { name: 'mcp__notion__create_page', input: { title: 'Notes', parent: 'Team space' } }];
  const yes = await _confirmModelTools(calls, {});
  answer = undefined;   // closed without choosing
  const closed = await _confirmModelTools(calls, {});
  window._showModalAsync = real;
  return { yes, closed, title: shown.title, body: shown.body, ok: shown.okText, cancel: shown.cancelText };
});
ok(q.yes === true && q.closed === false, '"Allow all" allows; closing it allows nothing', q);
ok(q.ok === 'Allow all 2' && q.cancel === 'Ask one by one', 'the answers are "Allow all 2" and "Ask one by one" - nothing that outlasts these calls', q);
ok(/^1\. .*search/m.test(q.body) && /^2\. .*create_page/m.test(q.body), 'each call is numbered and named', q.body);
ok(/query: Q3 roadmap/.test(q.body) && /title: Notes/.test(q.body) && /parent: Team space/.test(q.body), 'with every argument shown', q.body);
ok(/triggered by content it read/.test(q.body), 'and the warning that a page or a file can ask for things', q.body);

section('In a real chat turn: one question, then the calls run');
const turn = async (n, answer) => p.evaluate(async ({ n, answer }) => {
  const enc = new TextEncoder(), names = ['search', 'create_page', 'update_page', 'add_comment', 'archive_page'].slice(0, n);
  saveStr('amv_api_base', 'https://engine.test'); saveStr('amv_api_token', 'tok');
  BRIDGE.connected = true; BRIDGE.token = 'pair';
  MCP.live = { notion: { tools: ['search', 'create_page', 'update_page', 'add_comment', 'archive_page'].map(x => ({ name: x, description: 'notion ' + x, inputSchema: { type: 'object', properties: { q: { type: 'string' } } } })), info: {}, error: '', session: 'pair', rev: 0 } };
  window._bridgeCall = async () => ({ ok: true, servers: [] });
  let round = 0; const realFetch = window.__realFetch || (window.__realFetch = window.fetch);
  window.fetch = async (url, opts) => {
    /* Only the chat requests are scripted; anything else the page asks the
       server for (the list of remote sessions, say) gets an empty answer. */
    if (String(url).includes('/v1/') && !String(url).includes('/v1/messages')) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (opts && opts.body && String(url).includes('/v1/messages')) {
      round++;
      const ev = [{ type: 'message_start', message: { usage: { input_tokens: 1 } } }];
      if (round === 1) names.forEach((x, i) => { ev.push({ type: 'content_block_start', index: i, content_block: { type: 'tool_use', id: 't' + i, name: 'mcp__notion__' + x, input: {} } }, { type: 'content_block_delta', index: i, delta: { type: 'input_json_delta', partial_json: '{"q":"item ' + i + '"}' } }, { type: 'content_block_stop', index: i }); });
      else ev.push({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Done.' } }, { type: 'content_block_stop', index: 0 });
      ev.push({ type: 'message_delta', delta: { stop_reason: round === 1 ? 'tool_use' : 'end_turn' } }, { type: 'message_stop' });
      return new Response(ev.map(e => 'data: ' + JSON.stringify(e) + '\n\n').join(''), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
    }
    return realFetch(url, opts);
  };
  const asked = { batch: 0, one: 0 }, ran = [];
  const realBatch = window._confirmModelTools, realOne = window._confirmModelTool, realRun = window.runMcpTool;
  window._confirmModelTools = async (calls, o) => { asked.batch++; asked.batchCalls = calls.length; return answer; };
  window._confirmModelTool = async () => { asked.one++; return true; };
  window.runMcpTool = async (name, input) => { ran.push(name + ':' + input.q); return { ok: true, text: 'ok' }; };
  _TURNS.clear(); S.busy = false; if (typeof quotaUnlock === 'function') quotaUnlock();
  try { AEGIS.check = () => ({ ok: true }); } catch (e) {}
  saveStr('amv_cap_websearch', '0'); saveStr('amv_plan', 'ultra');
  S.convs = []; S.cur = null; newChat();
  document.getElementById('mta').value = 'Tidy my Notion';
  await Promise.race([sendMsg(), new Promise(x => setTimeout(x, 15000))]);
  window._confirmModelTools = realBatch; window._confirmModelTool = realOne; window.runMcpTool = realRun;
  return { asked, ran, rounds: round, last: getMsgs()[getMsgs().length - 1].c };
}, { n, answer });
let t = await turn(3, true);
ok(t.asked.batch === 1 && t.asked.batchCalls === 3 && t.asked.one === 0, 'three calls in one step: one question, none one by one', t.asked);
ok(t.ran.join() === 'mcp__notion__search:item 0,mcp__notion__create_page:item 1,mcp__notion__update_page:item 2', 'then all three run, each with what was shown', t.ran);
t = await turn(3, false);
ok(t.asked.batch === 1 && t.asked.one === 3 && t.ran.length === 3, '"Ask one by one": each is then asked on its own', t);
t = await turn(5, true);
ok(t.asked.batch === 0 && t.asked.one === 5, 'five in one step are too many to read at once: asked one by one', t.asked);
t = await turn(1, true);
ok(t.asked.batch === 0 && t.asked.one === 1, 'and a single call is asked as it always was', t.asked);

section('If the question cannot be fetched, nothing runs');
/* Blocked before the page loads: AMV fetches the file when idle, so blocking
   it afterwards would be too late to test anything. */
const fresh = await bootApp({ tab: 'chat', user: { name: 'A', email: 'a@x.com', ini: 'A' }, blockServiceWorkers: true,
  beforeLoad: (pg) => pg.route('**/consent.js', (r) => r.abort()) });
const down = await fresh.page.evaluate(async () => {
  const toasts = []; const realToast = window.toast; window.toast = (m) => { toasts.push(String(m)); };
  const one = await _confirmModelTool('mcp__notion__create_page', { title: 'x' }, {});
  const many = await _confirmModelTools([{ name: 'mcp__notion__search', input: {} }, { name: 'mcp__notion__create_page', input: {} }], {});
  window.toast = realToast;
  return { one, many, toasts, says: _deniedSays('mcp__notion__create_page') };
});
ok(down.one === false && down.many === false, 'the answer is no, for one call and for several', down);
ok(down.toasts.some(m => /could not open the permission question, so nothing was run/.test(m)), 'and the person is told why', down.toasts);
ok(/NOT run and the user did not see it/.test(down.says) && !/DENIED/.test(down.says), 'the engine is told the truth: not asked, rather than refused', down.says);
await fresh.close();

ok(app.errors.length === 0, 'no page errors', app.errors.slice(0, 3));
await app.close();
report();
done();
