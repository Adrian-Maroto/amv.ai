/* A FORMULA IS DRAWN AS MATHS (Dec 8: the leading assistants render formulas;
   AMV showed "$A = P(1 + r)^n$" as raw text). \( \) in a sentence, \[ \] or $$ $$
   on its own line; never a single $, which is money. KaTeX is fetched only
   when a formula appears, and draws with trust off, so a formula cannot carry
   a link or HTML. If it cannot be fetched, the formula stays as written. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const ANS = 'Growth is \\(A = P(1 + r)^n\\) and \\(a*b*c\\) too.\n\n$$\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}$$\n\nIt costs $600 and $350. A trap: \\(\\href{https://evil.example}{click}\\).';

const show = (page) => page.evaluate(async (ans) => {
  const c = newConvObj('Maths'); c.msgs = [{ r: 'u', c: 'Show me' }, { r: 'a', c: ans, model: S.model }];
  S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
  for (let i = 0; i < 60 && !document.querySelector('#cm .mtx[data-done]'); i++) await new Promise(x => setTimeout(x, 100));
  await new Promise(x => setTimeout(x, 200));
  const b = [...document.querySelectorAll('#cm .mb.ai')].pop();
  return {
    drawn: b.querySelectorAll('.mtx .katex').length,
    display: b.querySelectorAll('.mtx-d .katex-display').length,
    italics: [...b.querySelectorAll('em')].map(e => e.textContent),
    money: /\$600 and \$350/.test(b.textContent),
    links: [...b.querySelectorAll('.mtx a')].map(a => a.getAttribute('href')),
    mathml: b.querySelectorAll('.mtx math').length,
    raw: [...b.querySelectorAll('.mtx')].map(e => e.textContent.slice(0, 30)),
    css: !!document.getElementById('katex-css'),
  };
}, ANS);

section('Formulas are drawn, and nothing else is');
{
  const app = await bootApp();
  const before = await app.page.evaluate(() => !!window.katex);
  const r = await show(app.page);
  ok(before === false, 'KaTeX is not in the page until a formula appears', before);
  ok(r.drawn >= 3 && r.css, 'every formula is drawn by KaTeX, with its stylesheet', r);
  ok(r.display === 1, 'the $$ one on its own line', r.display);
  ok(!r.italics.some(t => /b/.test(t)), 'a*b*c stays maths, not italics', r.italics);
  ok(r.money, 'prices with a single $ are left as money', r.money);
  ok(r.links.length === 0, 'a formula cannot carry a link (trust is off)', r.links);
  ok(r.mathml >= 3, 'with MathML for screen readers', r.mathml);
  ok(app.errors.length === 0, 'no page errors', app.errors.slice(0, 3));
  await app.close();
}

section('If KaTeX cannot be fetched, the formula stays as written');
{
  const app = await bootApp({ blockServiceWorkers: true });
  await app.page.route('**/katex/**', r => r.abort());
  const r = await show(app.page);
  ok(r.drawn === 0 && r.raw.some(t => t.includes('A = P(1 + r)^n')), 'the formula is still there, readable', r.raw);
  ok(app.errors.length === 0, 'and nothing breaks', app.errors.slice(0, 3));
  await app.close();
}

if (report('a-formula-is-drawn-as-maths') > 0) process.exitCode = 1;
done();
