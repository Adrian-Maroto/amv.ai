/* A GRAPH MOVES WITH ITS SLIDERS (docs/CHAT-AUDIT.md, finding 15; the
   brief's "interactive aggregate-demand model" and "supply and demand").

   A graph of formulas, read by AMV's own formula reader - never eval - with
   a slider per parameter. Where the first two curves cross is worked out by
   AMV, so the equilibrium shown is arithmetic, not the engine's claim. The
   expected points are worked out by hand:
     Demand 100 - 2x, Supply 20 + 2x:            x = 20,   price 60
     with a tax t = 10 (Supply 30 + 2x):          x = 17.5, price 65
     and the demand level a = 120 (120 - 2x):     x = 22.5, price 75
   A jump across an asymptote is not a crossing; a formula that is anything
   but arithmetic is refused and shown as text. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const SD = { type: 'function', title: 'Supply and demand', x: [0, 50], xLabel: 'Quantity', yLabel: 'Price', intersectLabel: 'Equilibrium',
  fns: [{ label: 'Demand', expr: 'a - 2x' }, { label: 'Supply', expr: '20 + 2x + t' }],
  params: [{ id: 'a', label: 'Demand level', min: 60, max: 140, value: 100, step: 1 }, { id: 't', label: 'Tax per unit', min: 0, max: 30, value: 0, step: 1 }] };
const SQ = { type: 'function', title: 'y = x²', x: [-3, 3], fns: [{ expr: 'x^2' }] };
const APART = { type: 'function', title: 'Parallel', x: [0, 10], fns: [{ label: 'A', expr: 'x + 1' }, { label: 'B', expr: 'x + 5' }] };
const POLE = { type: 'function', title: 'Pole', x: [-2, 2], y: [-5, 5], fns: [{ label: 'One over x', expr: '1/x' }, { label: 'Zero', expr: '0' }] };
/* A jump that stays on screen: -0.5 to 0.5 at x = 0. Only the crossing check
   can tell it is not a crossing - the 1/x jump leaves the chart and would be
   hidden by the range alone. */
const STEP = { type: 'function', title: 'Step', x: [-0.9, 0.9], y: [-1, 1], fns: [{ label: 'Step', expr: 'floor(x) + 0.5' }, { label: 'Zero', expr: '0' }] };
/* A formula with * in it, and a y-axis title beside four-digit values. */
const CI = { type: 'function', title: 'Compound growth', x: [0, 30], xLabel: 'Years', yLabel: 'Balance ($)', fns: [{ label: 'Balance', expr: '1000*(1+r/100)^x' }], params: [{ id: 'r', label: 'Interest rate', min: 0, max: 12, value: 5, step: 0.5, unit: '%' }] };
const BAD = { type: 'function', title: 'Bad', x: [0, 1], fns: [{ label: 'Trap', expr: 'alert(1)' }] };
const ANS = [SD, SQ, APART, POLE, STEP, BAD, CI].map(c => '```chart\n' + JSON.stringify(c) + '\n```').join('\n\nNext:\n\n');

const app = await bootApp({ tab: 'chat', user: { name: 'A', email: 'a@x.com', ini: 'A' } });
const p = app.page;
let dialogs = 0; p.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); });
await p.evaluate(async (ans) => {
  const c = newConvObj('Graphs'); c.msgs = [{ r: 'u', c: 'Show me' }, { r: 'a', c: ans, model: S.model }];
  S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
  for (let i = 0; i < 60 && document.querySelectorAll('#cm .cht .cht-svg').length < 6; i++) await new Promise(x => setTimeout(x, 100));
  await new Promise(x => setTimeout(x, 150));
}, ANS);

const state = (i) => p.evaluate((i) => {
  const ch = document.querySelectorAll('#cm .mb.ai .cht')[i]; if (!ch) return null;
  const svg = ch.querySelector('.cht-box .cht-svg');
  return {
    read: (ch.querySelector('.cht-read') || {}).textContent || '',
    dots: svg ? [...svg.querySelectorAll('circle[data-i]')].map(c => c.querySelector('title').textContent) : [],
    paths: svg ? svg.querySelectorAll('g[clip-path] path').length : 0,
    sliders: [...ch.querySelectorAll('.cht-par')].map(r => ({ name: r.querySelector('.cht-par-n').textContent, v: r.querySelector('output').textContent })),
    top: svg ? [...svg.querySelectorAll('text[text-anchor="end"]')].map(t => t.textContent).pop() : null,
    text: ch.textContent,
  };
}, i);
const slide = (i, k, v) => p.evaluate(([i, k, v]) => {
  const r = document.querySelectorAll('#cm .mb.ai .cht')[i].querySelectorAll('.cht-par input')[k];
  r.value = String(v); r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true }));
}, [i, k, v]);

section('Supply and demand: AMV works out where they meet');
let s = await state(0);
ok(s && s.paths === 2, 'both curves are drawn', s && s.paths);
ok(s && s.dots.length === 1 && s.dots[0] === 'Equilibrium: Quantity 20, Price 60', 'the equilibrium is at quantity 20, price 60', s && s.dots);
ok(s && /Equilibrium: Quantity 20, Price 60/.test(s.read), 'and is said beside the title', s && s.read);
ok(s && s.sliders.length === 2 && s.sliders[0].name === 'Demand level' && s.sliders[0].v === '100' && s.sliders[1].v === '0', 'a slider for each parameter, at its starting value', s && s.sliders);

section('Moving a slider moves the curves and the answer');
await slide(0, 1, 10);
s = await state(0);
ok(s.dots[0] === 'Equilibrium: Quantity 17.5, Price 65', 'a tax of 10: quantity falls to 17.5, price rises to 65', s.dots);
ok(s.sliders[1].v === '10' && /Quantity 17.5, Price 65/.test(s.read), 'the slider shows 10 and the new point is announced', { sliders: s.sliders, read: s.read });
await slide(0, 0, 120);
s = await state(0);
ok(s.dots[0] === 'Equilibrium: Quantity 22.5, Price 75', 'then demand at 120: quantity 22.5, price 75', s.dots);

section('The numbers follow the formulas');
const tbl = await p.evaluate(() => { const ch = document.querySelectorAll('#cm .mb.ai .cht')[0]; ch.querySelector('.cht-tools .pc-b').click(); return [...ch.querySelectorAll('.cht-table tr')].map(r => [...r.children].map(x => x.textContent).join('|')); });
ok(tbl[0] === 'Quantity|Demand|Supply' && tbl.includes('20|60|60') && tbl.includes('0|100|20'), 'the table reads each curve at eleven points (from the starting values)', tbl.slice(0, 4));

section('One curve: y = x² from -3 to 3');
s = await state(1);
ok(s && s.paths === 1 && Number(s.top) >= 9 && s.dots.length === 0 && !s.read, 'drawn, reaching 9, with no crossing claimed', s);

section('Curves that never meet, and a jump that is not a crossing');
s = await state(2);
ok(s && s.dots.length === 0 && /do not cross in this range/.test(s.read), 'parallel lines: it says they do not cross', s && s.read);
s = await state(3);
ok(s && s.dots.length === 0, '1/x jumping past 0 is not called a crossing', s && s.dots);
ok(s && s.paths >= 1, 'and is drawn without a line through the gap', s && s.paths);
s = await state(4);
ok(s && s.dots.length === 0 && /do not cross/.test(s.read), 'a step from -0.5 to 0.5 at x = 0 does not cross zero either', s && { dots: s.dots, read: s.read });

section('A formula that is not arithmetic is refused');
s = await state(5);
ok(s && !s.paths && /cannot be drawn here/.test(s.text) && /alert\(1\)/.test(s.text), 'it is shown as text, not drawn', s && s.text.slice(0, 160));
ok(dialogs === 0, 'and nothing in it ran', dialogs);

section('A formula with * draws, and the axis title clears the numbers');
s = await state(6);
ok(s && s.paths === 1, '1000*(1+r/100)^x is drawn - the * reaches the chart as written', s && s.text.slice(0, 120));
const ci = await p.evaluate(() => {
  const ch = document.querySelectorAll('#cm .mb.ai .cht')[6]; ch.querySelector('.cht-tools .pc-b').click();
  const rows = [...ch.querySelectorAll('.cht-table tr')].map(r => [...r.children].map(x => x.textContent).join('|'));
  const svg = ch.querySelector('.cht-box .cht-svg'), texts = [...svg.querySelectorAll('text')];
  const title = texts.find(t => t.textContent === 'Balance ($)').getBoundingClientRect();
  const hit = texts.filter(t => t.getAttribute('text-anchor') === 'end').map(t => t.getBoundingClientRect()).filter(b => b.left < title.right && b.right > title.left && b.top < title.bottom && b.bottom > title.top).length;
  return { last: rows[rows.length - 1], hit };
});
ok(ci.last === '30|4321.94', 'after 30 years at 5%, $1,000 is $4,321.94 (1000 x 1.05^30)', ci.last);
ok(ci.hit === 0, 'the axis title touches none of the values beside it', ci.hit);

section('By keyboard, and on a phone');
const kb = await p.evaluate(() => { const svg = document.querySelectorAll('#cm .mb.ai .cht')[0].querySelector('.cht-box .cht-svg'); svg.focus(); svg.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); return document.querySelectorAll('#cm .mb.ai .cht')[0].querySelector('.cht-read').textContent; });
ok(/Equilibrium: Quantity 22.5, Price 75/.test(kb), 'the arrow keys read the equilibrium', kb);
const lab = await p.evaluate(() => { const r = document.querySelectorAll('#cm .mb.ai .cht')[0].querySelector('.cht-par input'); return { label: r.closest('label') && r.closest('label').textContent.slice(0, 20), text: r.getAttribute('aria-valuetext') }; });
ok(/Demand level/.test(lab.label) && lab.text === '120', 'each slider is labelled and says its value', lab);
await p.setViewportSize({ width: 390, height: 844 });
await p.waitForTimeout(500);
const ph = await p.evaluate(() => ({ docW: document.documentElement.scrollWidth, w: document.querySelectorAll('#cm .mb.ai .cht')[0].getBoundingClientRect().right }));
ok(ph.docW <= 391 && ph.w <= 391, 'the graph and its sliders fit a phone', ph);

ok(app.errors.length === 0, 'no page errors', app.errors.slice(0, 3));
await app.close();
report();
done();
