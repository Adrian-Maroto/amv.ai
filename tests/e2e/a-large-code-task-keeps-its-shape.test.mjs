/* A LARGE CODE TASK KEEPS ITS SHAPE (Build 24 audit D28-D31).

   D28 - asking for js from a json block left "on", jsx left "x", py from
         python left "thon", and c++ threw.
   D29 - a minified line cut at a fixed length split an emoji in half.
   D30 - tests and a refactor over a large file ended with a request for a
         findings report ordered by severity.
   D31 - merges that could not shrink still sent a 120,440-character prompt
         to a helper whose limit is 110,000. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const app = await bootApp({ tab: 'chat' });
const { page, errors } = app;

section('D28: a block is read by its whole tag');
{
  const r = await page.evaluate(() => {
    const f = (tag, body) => 'Here:\n```' + tag + '\n' + body + '\n```\nDone.';
    const cases = [['json', 'js', '{"a":1}', ''], ['jsx', 'js', '<A/>', ''], ['python', 'py', 'print(1)', 'print(1)'], ['python', 'python', 'print(1)', 'print(1)'],
      ['javascript', 'js', 'let a=1', 'let a=1'], ['js', 'js', 'let a=1', 'let a=1'], ['c++', 'c++', 'int main(){}', 'int main(){}'], ['cpp', 'c++', 'int main(){}', 'int main(){}'],
      ['ts', 'typescript', 'let a: number', 'let a: number'], ['bash', 'sh', 'ls', 'ls'], ['html', 'html', '<p>x</p>', '<p>x</p>'], ['go', 'js', 'package main', ''], ['', 'js', 'x', '']];
    const out = cases.map(([tag, ask, body, want]) => { let got; try { got = extractCode(f(tag, body), ask); } catch (e) { got = 'THREW ' + e.message; } return { tag, ask, got, ok: got === want }; });
    const two = extractCode('```json\n{}\n```\n```js\nlet b=2\n```', 'js');
    const meta = extractCode('```js title="a.js"\nlet c=3\n```', 'js');
    const empty = extractCode('```js\n```', 'js');
    const nested = extractCode('````md\nUse ```js\nx\n``` like this\n````', 'md');
    const any = extractCode('```\nplain\n```');
    return { bad: out.filter(x => !x.ok), two, meta, empty, nested, any };
  });
  ok(r.bad.length === 0, 'thirteen tags: each gives its own body or nothing, never a piece of the tag, and none throws', r.bad);
  ok(r.two === 'let b=2' && r.meta === 'let c=3', 'the matching block among several, and a tag with more after it', [r.two, r.meta]);
  ok(r.empty === '' && /^Use ```js\nx\n``` like this$/.test(r.nested) && r.any === 'plain', 'an empty block, a longer fence around backticks, and any block', [r.empty, r.nested, r.any]);
}

section('D29: no piece of a long line splits a character');
{
  const r = await page.evaluate(() => {
    const bad = [];
    for (const at of [41998, 41999, 42000, 42001, 83999]) for (const ch of ['🙂', 'é', 'é']) {
      const line = 'a'.repeat(at) + ch + 'b'.repeat(500) + ch + 'c'.repeat(50000);
      const parts = _labChunks(line, 42000).map(c => c.text);
      const enc = new TextEncoder(), dec = new TextDecoder();
      const re = parts.map(p => dec.decode(enc.encode(p))).join('');
      if (re !== line || parts.some(p => p.length > 42000)) bad.push(at + ' ' + JSON.stringify(ch));
    }
    return bad;
  });
  ok(r.length === 0, 'each piece encoded alone and rejoined equals the line, emoji and combining marks on every side of a cut', r);
}

const run = (kind, size, reply) => page.evaluate(async ([kind, size, reply]) => {
  const calls = []; const real = window.aiComplete;
  window.aiComplete = async (p, sys) => { calls.push({ p, sys, n: p.length }); return reply === 'grow' ? 'x'.repeat(60104) : reply === 'same' ? p.slice(-60104) : 'section result ' + calls.length; };
  try { const out = await analyzeCodeLarge('const a = 1;\n'.repeat(Math.ceil(size / 13)), 'js', kind); return { calls, out }; }
  finally { window.aiComplete = real; }
}, [kind, size, reply]);

section('D30: the task asked for is the task merged');
{
  for (const kind of ['tests', 'refactor', 'bugs']) {
    const small = await run(kind, 3000, 'ok');
    const big = await run(kind, 90000, 'ok');
    const last = big.calls[big.calls.length - 1].p;
    if (kind === 'bugs') ok(/order by severity/.test(last), 'a review is still a report by severity', last.slice(0, 120));
    else ok(!/severity/.test(last) && (kind === 'tests' ? /runnable test suite/ : /coherent result/).test(last), kind + ' over a large file ends asking for ' + (kind === 'tests' ? 'one runnable suite' : 'one set of changes') + ', not a report', last.slice(0, 160));
    ok(small.calls.length === 1, kind + ' below the split threshold is one call', small.calls.length);
  }
}

section('D31: nothing over the budget is sent, and it ends');
{
  for (const mode of ['grow', 'same']) {
    const r = await run('bugs', 260000, mode);
    const biggest = Math.max(...r.calls.map(c => c.n));
    ok(r.calls.length < 40 && biggest <= 110000 + 2000, mode + ': a finite number of calls, none above the budget (largest ' + biggest + ')', { calls: r.calls.length, biggest });
    if (mode === 'grow') ok(/too large to combine/.test(r.out) && /Lines 1-/.test(r.out) && (r.out.match(/--- Lines /g) || []).length >= 6, 'when nothing shrinks, the result is every section in order and says so', r.out.slice(0, 160));
  }
}

ok(errors.length === 0, 'no page errors', errors.slice(0, 3));
report();
await app.close();
done();
