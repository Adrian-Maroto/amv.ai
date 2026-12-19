/* FIVE MORE CHARTS ARE DRAWN FROM THE NUMBERS (docs/CHAT-AUDIT.md, finding 15).

   A box plot, a bubble chart, a radar, candlesticks and a network diagram -
   and a map of countries, the sixth -
   each drawn from what AMV works out itself. Every expected number below is
   worked out from the inputs by hand:

   Box plot, Class A: 30 62 71 75 80 95 (n 6), linear interpolation (the
   spreadsheet QUARTILE.INC method): Q1 at position 1.25 = 62 + 0.25 * 9 =
   64.25; median at 2.5 = 71 + 0.5 * 4 = 73; Q3 at 3.75 = 75 + 0.75 * 5 =
   78.75. IQR 14.5, fences 42.5 and 100.5: 30 is an outlier, the whiskers run
   62 to 95. Class B: 55 68 70 88 ("x" left out): Q1 = 55 + 0.75 * 13 =
   64.75, median 69, Q3 = 70 + 0.25 * 18 = 74.5; fences 50.125 and 89.125, no
   outliers. Class C has no numbers and is left out, and that is said.

   Bubbles of size 100 and 25: the area is proportional to the size, so the
   radius of the first is twice the second's (sqrt 4).

   Radar, max 10: Phone A scores 8, 9, 5, so its points sit 0.8, 0.9 and 0.5
   of the way out. A negative score cannot be drawn on a spoke.

   Candles: Mon 100 -> 104 (+4), Tue 104 -> 101 (-3); Wed claims a high of
   103 with a close of 105, which did not happen, so it is left out.

   Network: Ana -> Ben, Ana -> Cy, Ben -> Zed (no node Zed: left out). Ana has
   2 links, Ben 1, Dee none.

   Map: France 10, DEU 20, "United States" 30 (the map calls it "United
   States of America"; matched through its ISO code), Russia 25; Singapore is
   a real country too small for 1:110m, Atlantis is not one. Five equal steps
   from 10 to 30: 10 is step 0, 20 is step 2, 25 is step 3, 30 is step 4; step k is shaded 0.3 + 0.7 * k / 4, so
   0.30, 0.65, 0.825 (written 0.82 or 0.83) and 1.00. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const BOX = { type: 'box', title: 'Scores by class', unit: 'points', data: [{ label: 'Class A', values: [62, 71, 75, 80, 95, 30] }, { label: 'Class B', values: [55, 68, 70, 88, 'x'] }, { label: 'Class C', values: [] }] };
const BUB = { type: 'bubble', title: 'Cities', xLabel: 'Area', yLabel: 'Rent', sizeLabel: 'People', data: [{ label: 'Big', x: 1, y: 2, size: 100 }, { label: 'Small', x: 3, y: 4, size: 25 }, { label: 'Bad', x: 'n/a', y: 1, size: 3 }] };
const RAD = { type: 'radar', title: 'Phones', max: 10, labels: ['Battery', 'Camera', 'Price'], series: [{ name: 'Phone A', values: [8, 9, 5] }, { name: 'Phone B', values: [6, 7, 9] }] };
const CAN = { type: 'candlestick', title: 'Price', unit: 'USD', data: [{ label: 'Mon', open: 100, high: 108, low: 97, close: 104 }, { label: 'Tue', open: 104, high: 106, low: 99, close: 101 }, { label: 'Wed', open: 104, high: 103, low: 100, close: 105 }] };
const NET = { type: 'network', title: 'Team', directed: true, nodes: [{ id: 'Ana' }, { id: 'Ben' }, { id: 'Cy' }, { id: 'Dee' }], edges: [{ from: 'Ana', to: 'Ben', label: 'reports to' }, { from: 'Ana', to: 'Cy' }, { from: 'Ben', to: 'Zed' }] };
const fence = (o) => '```chart\n' + JSON.stringify(o) + '\n```';
const ANS = [BOX, BUB, RAD, CAN, NET].map(fence).join('\n\nNext:\n\n');

const app = await bootApp({ tab: 'chat', user: { name: 'A', email: 'a@x.com', ini: 'A' } });
const p = app.page;
await p.evaluate(async (ans) => {
  const c = newConvObj('Charts'); c.msgs = [{ r: 'u', c: 'Show me' }, { r: 'a', c: ans, model: S.model }];
  S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
  for (let i = 0; i < 80 && document.querySelectorAll('#cm .cht .cht-svg').length < 5; i++) await new Promise(x => setTimeout(x, 100));
}, ANS);

const look = () => p.evaluate(() => [...document.querySelectorAll('#cm .mb.ai .cht')].map(ch => {
  const svg = ch.querySelector('.cht-box .cht-svg');
  if (!svg) return null;
  return {
    marks: [...svg.querySelectorAll('[data-i]')].map(r => ({ tag: r.tagName, t: r.querySelector('title') && r.querySelector('title').textContent,
      r: +r.getAttribute('r'), cx: +r.getAttribute('cx'), cy: +r.getAttribute('cy'), y: +r.getAttribute('y'), h: +r.getAttribute('height'), fill: r.style.fill || r.getAttribute('fill'), end: r.getAttribute('marker-end') })),
    w: +svg.getAttribute('width'), hgt: +svg.getAttribute('height'),
    desc: (svg.querySelector('desc') || {}).textContent || '',
    notes: [...ch.querySelectorAll('.cht-src')].map(n => n.textContent),
    leg: [...ch.querySelectorAll('.cht-leg-b')].map(b => b.textContent),
  };
}));
const c = await look();
ok(c.length === 5 && c.every(Boolean), 'all five are drawn as charts, not left as code', c.map(x => !!x));

section('A box plot: the quartiles are AMV’s, not the engine’s');
const b = c[0] || { marks: [], notes: [] };
const boxes = b.marks.filter(m => m.tag === 'rect').map(m => m.t);
ok(boxes[0] === 'Class A: median 73 points, middle half 64.25 to 78.75, whiskers 62 to 95, 6 values; outliers: 30', 'Class A: median, quartiles, whiskers and the outlier', boxes[0]);
ok(boxes[1] === 'Class B: median 69 points, middle half 64.75 to 74.5, whiskers 55 to 88, 4 values', 'Class B: no outliers inside its fences', boxes[1]);
ok(boxes.length === 2 && b.notes.some(n => /1 groups had no numbers/.test(n)), 'a group with no numbers is left out, and that is said', b.notes);
ok(b.notes.some(n => /1 points could not be read as a number/.test(n)), 'a value that is not a number is left out, and that is said', b.notes);
ok(/Box plot\. 2 groups, 10 values\./.test(b.desc), 'described with what was counted', b.desc);

section('A bubble chart: the area shows the size');
const u = c[1] || { marks: [], notes: [] };
const big = u.marks.find(m => /^Big/.test(m.t)), small = u.marks.find(m => /^Small/.test(m.t));
ok(big && small && Math.abs(big.r / small.r - 2) < 0.01, 'a size four times larger is a radius twice as large', big && small && [big.r, small.r]);
ok(big && big.t === 'Big: Area 1, Rent 2, People 100', 'each bubble reads its three numbers', big && big.t);
ok(u.marks.indexOf(big) < u.marks.indexOf(small), 'the large one is drawn first, so it never covers the small one');
ok(u.notes.some(n => /1 points could not be read/.test(n)), 'a bubble with no x is left out, and that is said', u.notes);

section('A radar: each point as far out as its score');
const r = c[2] || { marks: [], leg: [] };
const pts = r.marks.filter(m => m.tag === 'circle');
const ctr = { x: r.w / 2, y: r.hgt / 2 + 4 }, dist = (m) => Math.hypot(m.cx - ctr.x, m.cy - ctr.y);
const a = pts.slice(0, 3);
ok(pts.length === 6 && a[0].t === 'Phone A - Battery: 8', 'one point per score, each named', pts.map(m => m.t));
ok(a.length === 3 && Math.abs(dist(a[0]) / dist(a[1]) - 8 / 9) < 0.01 && Math.abs(dist(a[2]) / dist(a[1]) - 5 / 9) < 0.01, '8, 9 and 5 out of 10 sit 0.8, 0.9 and 0.5 of the way out', a.map(dist));
ok(r.leg.join('|') === 'Phone A|Phone B', 'a legend names each phone');
const after = await p.evaluate(() => { const ch = document.querySelectorAll('#cm .mb.ai .cht')[2]; ch.querySelector('.cht-leg-b').click(); return ch.querySelectorAll('.cht-box circle[data-i]').length; });
ok(after === 3, 'pressing a phone in the legend hides it', after);

section('Candlesticks: a price that did not happen is not drawn');
const k = c[3] || { marks: [], notes: [] };
ok(k.marks.length === 2, 'two candles: Wednesday’s high is below its close', k.marks.map(m => m.t));
ok(k.marks[0] && k.marks[0].t === 'Mon: open 100 USD, high 108, low 97, close 104 (+4)', 'a rise reads its four prices and the change', k.marks[0] && k.marks[0].t);
ok(k.marks[1] && k.marks[1].t === 'Tue: open 104 USD, high 106, low 99, close 101 (−3)', 'and so does a fall', k.marks[1] && k.marks[1].t);
ok(k.marks[0] && k.marks[1] && k.marks[0].fill !== k.marks[1].fill, 'a rise and a fall look different');
ok(k.notes.some(n => /1 candles are not shown: a high below the open or close/.test(n)), 'what was left out is said, and why', k.notes);
ok(/2 periods, from Mon to Tue; lowest 97 USD, highest 108 USD/.test(k.desc), 'described with its range', k.desc);

section('A network: links between the names given');
const n = c[4] || { marks: [], notes: [] };
const say = n.marks.map(m => m.t);
ok(say.includes('Ana → Ben: reports to') && say.includes('Ana → Cy: connected'), 'each link reads who it joins and how', say);
ok(say.includes('Ana: 2 connections') && say.includes('Ben: 1 connection') && say.includes('Dee: 0 connections'), 'each name says how many links it has', say);
ok(n.marks.filter(m => m.tag === 'line').every(m => m.end === 'url(#nwa)'), 'a directed network has arrows');
ok(n.notes.some(n_ => /1 links name a node that is not in the list/.test(n_)), 'a link to a name that is not there is left out, and that is said', n.notes);

section('The numbers behind them');
const t = await p.evaluate(() => [...document.querySelectorAll('#cm .mb.ai .cht')].map(ch => { ch.querySelector('.cht-tools .pc-b').click(); return [...ch.querySelectorAll('.cht-table tr')].map(r => [...r.children].map(x => x.textContent).join('|')); }));
ok(t[0][1] === 'Class A|6|30|64.25|73|78.75|95|30', 'the box plot table: count, lowest, quartiles, median, highest, outliers', t[0]);
ok(t[3][0] === 'Label|Open (USD)|High (USD)|Low (USD)|Close (USD)' && t[3].length === 3, 'the candle table holds only the candles drawn', t[3]);
ok(t[4][1] === 'Ana|Ben|reports to' && t[4].length === 3, 'the network table lists each link', t[4]);

section('What cannot be drawn is shown as a table and says why');
const bad = await p.evaluate(async () => {
  const c = getCurConv(); c.msgs.push({ r: 'u', c: 'Again' }, { r: 'a', c: '```chart\n' + JSON.stringify({ type: 'radar', title: 'Bad', labels: ['A', 'B', 'C'], series: [{ name: 'X', values: [1, -2, 3] }] }) + '\n```', model: S.model });
  renderChatMsgs();
  for (let i = 0; i < 40 && document.querySelectorAll('#cm .cht').length < 6; i++) await new Promise(x => setTimeout(x, 100));
  const ch = [...document.querySelectorAll('#cm .mb.ai .cht')].pop();
  return { svg: !!ch.querySelector('.cht-svg'), text: ch.textContent };
});
ok(!bad.svg && /cannot be drawn here/.test(bad.text) && /X: -2/.test(bad.text), 'a negative score on a radar is a table, not a spoke pointing backwards', bad);

section('The arrow keys read every mark');
const keys = await p.evaluate(() => { const svg = document.querySelectorAll('#cm .mb.ai .cht')[3].querySelector('.cht-svg'); svg.focus(); svg.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); return document.querySelectorAll('#cm .mb.ai .cht')[3].querySelector('.cht-read').textContent; });
ok(/^Mon: open 100 USD/.test(keys), 'the first candle is read aloud', keys);

section('A map: each value on its own country, and nothing placed by guess');
const m = await p.evaluate(async () => {
  const c = getCurConv(); c.msgs.push({ r: 'u', c: 'Map' }, { r: 'a', c: '```chart\n' + JSON.stringify({ type: 'map', title: 'Scores', unit: 'pts', data: [{ code: 'FR', value: 10 }, { code: 'DEU', value: 20 }, { label: 'United States', value: 30 }, { label: 'Russia', value: 25 }, { code: 'SG', value: 5 }, { label: 'Atlantis', value: 1 }] }) + '\n```', model: S.model });
  renderChatMsgs();
  let ch = null;
  for (let i = 0; i < 80; i++) { ch = [...document.querySelectorAll('#cm .mb.ai .cht')].pop(); if (ch && ch.querySelectorAll('.cht-svg [data-i]').length) break; await new Promise(x => setTimeout(x, 100)); }
  const svg = ch.querySelector('.cht-svg'), W = +svg.getAttribute('width');
  const marks = [...svg.querySelectorAll('[data-i]')];
  const ru = marks.find(n => /^Russia/.test(n.querySelector('title').textContent));
  /* A streak is one step between neighbouring points that crosses the map; Russia
     really does reach both edges (Chukotka is west of the date line), so its
     width says nothing - its longest single step does. */
  const jump = (d) => Math.max(0, ...d.split('M').filter(Boolean).map(sp => { const pts = sp.replace(/Z/g, '').split('L').map(q => +q.trim().split(' ')[0]); let m = 0; for (let i = 1; i < pts.length; i++) m = Math.max(m, Math.abs(pts[i] - pts[i - 1])); return m; }));
  return { W, t: marks.map(n => n.querySelector('title').textContent), op: marks.map(n => n.getAttribute('fill-opacity')), ruW: ru ? jump(ru.getAttribute('d')) : -1,
    grey: svg.querySelectorAll('g path:not([data-i])').length, notes: [...ch.querySelectorAll('.cht-src')].filter(n => !n.hidden).map(n => n.textContent), desc: svg.querySelector('desc').textContent };
});
ok(m.t.join('|') === 'France: 10 pts|Germany: 20 pts|United States: 30 pts|Russia: 25 pts', 'four values on four countries, read in the order given', m.t);
ok(/^0\.30\|0\.65\|1\.00\|0\.8[23]$/.test(m.op.join('|')), 'shaded in five equal steps from the lowest to the highest', m.op);
ok(m.grey > 150, 'every other country is drawn, with no data', m.grey);
ok(m.ruW > 0 && m.ruW < m.W * 0.1, 'Russia does not streak across the date line: no step crosses more than a tenth of the map', [m.ruW, m.W]);
ok(m.notes.some(n => n === 'Too small to draw at this scale, so only in the table: SG. Not found on the map: Atlantis.'), 'a country too small to draw and a name that is not a country are both said', m.notes);
ok(/Map\. 6 countries, from 1 pts to 30 pts/.test(m.desc), 'described with its range', m.desc);

section('Light mode redraws them');
await p.evaluate(() => _themeApply('dark'));
await p.waitForTimeout(300);
const drk = await look();
await p.evaluate(() => _themeApply('light'));
await p.waitForTimeout(300);
const lit = await look();
ok(lit.length >= 5 && lit.slice(0, 5).every(Boolean) && lit[3].marks[0].fill !== drk[3].marks[0].fill, 'a rising candle takes each theme’s background', [drk[3] && drk[3].marks[0].fill, lit[3] && lit[3].marks[0].fill]);

ok(app.errors.length === 0, 'no page errors', app.errors.slice(0, 3));
await app.close();
report();
done();
