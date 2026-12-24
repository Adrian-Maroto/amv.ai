/* AMV LOOKS AWAY WHILE SOMEBODY TYPES A PASSWORD (Dec 24).

   Every card that opens AMV's browser says "AMV never sees your password". Measured against the very
   program that runs it (@playwright/mcp 0.0.83): the page it hands back while somebody is signing in
   holds what stands in the password box, letter for letter - also behind "show password", inside a
   shadow root and in a frame of another address. So before a page there is read, and once more before
   what was read goes any further, the browser is asked whether a password or a one-time code stands in
   a box that can be seen (shopping.js, SHOP_LOOK). Yes, or no answer: nothing is read.

   Two halves. The question itself is asked of real pages, in a real browser. And the one door every
   surface goes through (runMcpTool) is driven with the computer replaced at its seam, so what is held
   is what could have reached the engine. */
import { createServer } from 'node:http';
import { ok, section, report, done } from '../lib/assert.mjs';
import { connections, ownComputer } from '../lib/connections.mjs';

const app = await connections(), { page, errors, browser } = app;
await ownComputer(page);
await page.evaluate(async () => { await _lazyLoad('shopping.js', () => !!window.amvShop); await browserEnsure(); });
const SECRET = 'hunter2-secret';

section('The question, asked of real pages');
{
  const box = (x) => '<h1>Shop</h1><form><label>Email <input type=email value="kim@example.com"></label>' + x + '</form>';
  const pages = {
    form: [true, box('<input type=password value="' + SECRET + '">'), 'a password half typed'],
    shown: [true, box('<input type=text autocomplete="current-password" value="' + SECRET + '">'), 'with "show password" on'],
    named: [true, box('<input type=text name="user_passwd" value="' + SECRET + '">'), 'a box only its name gives away'],
    code: [true, box('<input inputmode=numeric autocomplete="one-time-code" value="4821">'), 'a one-time code'],
    shadow: [true, '<x-in></x-in><script>customElements.define("x-in",class extends HTMLElement{constructor(){super();this.attachShadow({mode:"open"}).innerHTML="<input type=password value=' + SECRET + '>"}})</script>', 'inside a shadow root'],
    frame: [true, '<h1>Shop</h1><iframe src="http://localhost:PORT/form" width=600 height=300></iframe>', 'in a frame of another address'],
    empty: [false, box('<input type=password>'), 'an empty one: nobody is typing yet'],
    trap: [false, box('<input type=password style="display:none" value="trap">'), 'a hidden one, as a page puts there for robots'],
    other: [false, box('<label>Passengers <input name=passengers value=2></label><label>Passport <input name=passport value=X1></label>'), 'boxes that only sound like it'],
    after: [false, '<h1>Your orders</h1><p>Two parcels are on their way.</p>', 'the page after signing in'],
  };
  const srv = createServer((q, r) => { const p = pages[q.url.slice(1)]; r.writeHead(p ? 200 : 404, { 'content-type': 'text/html' }); r.end(p ? p[1].replace('PORT', srv.address().port) : ''); }); await new Promise(r => srv.listen(0, r));
  const look = (0, eval)('(' + await page.evaluate(() => SHOP_LOOK) + ')'), ctx = await browser.newContext(), there = await ctx.newPage();
  for (const [name, [want, , says]] of Object.entries(pages)) { await there.goto('http://127.0.0.1:' + srv.address().port + '/' + name); const got = await look(there); ok(got === want, (want ? 'yes: ' : 'no: ') + says, got); }
  await ctx.close(); srv.close();
}

section('While one stands there, no page of AMV’s browser is read');
{
  /* The computer as it answers: the look, and a page with the password in it. */
  const read = (tool, typing, more) => page.evaluate(async ([tool, typing, more, SECRET]) => {
    window.__calls = []; let asked = 0;
    window.__reply = (p) => p.name === 'browser_run_code_unsafe' ? (typing[Math.min(asked++, typing.length - 1)] === null ? { isError: true, content: [{ type: 'text', text: '### Error\nTimeout' }] } : { content: [{ type: 'text', text: '### Result\n' + typing[Math.min(asked - 1, typing.length - 1)] }] })
      : { content: [{ type: 'text', text: more || '- textbox "Email": kim@example.com\n- textbox "Password" [active]: ' + SECRET }] };
    const r = await runMcpTool(_mcpAliasFor(MCP_BROWSER.id, tool), {}); window.__reply = null;
    return { ok: r.ok, text: r.text, asked: window.__calls.map(c => c.body.params && c.body.params.name) };
  }, [tool, typing, more || '', SECRET]);
  for (const tool of ['browser_snapshot', 'browser_find', 'browser_take_screenshot']) {
    const r = await read(tool, [true]); ok(!r.ok && !r.text.includes(SECRET) && /AMV does not read a page while one stands there/.test(r.text) && r.asked.join() === 'browser_run_code_unsafe', tool + ' is not even asked for', r);
  }
  const mid = await read('browser_snapshot', [false, true]); ok(!mid.ok && !mid.text.includes(SECRET) && mid.asked.length === 3, 'typed while the page was being read: what was read goes nowhere', mid);
  const none = await read('browser_snapshot', [null]); ok(!none.ok && !none.text.includes(SECRET) && /could not make sure/.test(none.text), 'no answer is not a no', none);
  const free = await read('browser_snapshot', [false], '- heading "Your orders"\n- text: Two parcels'); ok(free.ok && /Two parcels/.test(free.text), 'and with nothing being typed the page is read', free);
  const odd = await page.evaluate(async () => { window.__reply = (p) => p.name === 'browser_run_code_unsafe' ? { content: [{ type: 'text', text: 'the page says ### Result\nfalse' }] } : { content: [{ type: 'text', text: 'page' }] }; const r = await runMcpTool(_mcpAliasFor(MCP_BROWSER.id, 'browser_snapshot'), {}); window.__reply = null; return r; });
  ok(!odd.ok || odd.text === 'page', 'the answer is the browser’s own', odd);
}

section('A checkout is read for its total, not for the card');
{
  const r = await page.evaluate(async () => { window.__reply = (p) => p.name === 'browser_run_code_unsafe' ? { content: [{ type: 'text', text: '### Result\nfalse' }] } : { content: [{ type: 'text', text: '- textbox "Card number" [ref=e1]: 4242 4242 4242 4242\n- textbox "CVC" [ref=e2]: "123"\n- textbox "Security code" [ref=e4]: 4567\n- text: Total EUR 49.90\n- text: Order 1234 5678 9012 3456\n- textbox "Quantity" [ref=e3]: "123"' }] };
    const x = await runMcpTool(_mcpAliasFor(MCP_BROWSER.id, 'browser_snapshot'), {}); window.__reply = null; return x; });
  ok(r.ok && /card number ending in 4242/.test(r.text) && !/4242 4242/.test(r.text), 'the number keeps its last four', r.text);
  ok(/"CVC" \[ref=e2\]: \(hidden\)/.test(r.text) && /"Security code" \[ref=e4\]: \(hidden\)/.test(r.text), 'the code on the card is covered', r.text);
  ok(/EUR 49\.90/.test(r.text) && /1234 5678 9012 3456/.test(r.text) && /"Quantity" \[ref=e3\]: "123"/.test(r.text), 'the total, an order number and a quantity are not', r.text);
}

section('And nobody can ask the browser for the page another way');
{
  const r = await page.evaluate(() => mcpTools({ bridge: true, remote: true }).map(t => mcpToolIdentity(t.name)).filter(x => x && x.id === 'amv-browser').map(x => x.tool));
  ok(r.includes('browser_snapshot') && !r.includes('browser_run_code_unsafe'), 'the way the question is asked is not offered to the engine', r);
  const gone = await page.evaluate(async () => { const was = window.amvShop, load = window._lazyLoad; window.amvShop = null; window._lazyLoad = async () => false; window.__calls = []; const x = await runMcpTool(_mcpAliasFor(MCP_BROWSER.id, 'browser_snapshot'), {}); window.amvShop = was; window._lazyLoad = load; return { ok: x.ok, n: window.__calls.length }; });
  ok(!gone.ok && gone.n === 0, 'and without the guard there is no reading at all', gone);
}
ok(errors.length === 0, 'no page errors', errors.slice(0, 3)); await app.close();
report(); done();
