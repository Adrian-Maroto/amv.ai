/* A CHART CAN HOLD SEVERAL SERIES (docs/CHAT-AUDIT.md, finding 15).

   "Compare two products over four quarters" had no chart: every chart held
   one series. Now bars stand side by side or stack, lines and areas take one
   series each, and the legend is a control - pressing a series switches it
   off and on, and the scale follows what is left. Checked here: what is drawn
   matches the numbers given, a missing value is a gap and never a zero, the
   legend really switches, the last series cannot be switched off, the table
   and CSV hold every series, and the keyboard reads each value by name. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const GROUPED = { type: 'bar', title: 'Sales by quarter', unit: 'units', labels: ['Q1', 'Q2', 'Q3', 'Q4'], series: [{ name: 'Product A', values: [120, 185, 160, 210] }, { name: 'Product B', values: [90, 140, null, 400] }] };
const STACKED = { type: 'bar', stacked: true, title: 'Energy mix', labels: ['2024', '2025'], series: [{ name: 'Solar', values: [10, 20] }, { name: 'Wind', values: [30, 40] }] };
const LINES = { type: 'line', title: 'Visitors', labels: ['Jan', 'Feb', 'Mar'], series: [{ name: 'This year', values: [5, 7, 9] }, { name: 'Last year', values: [4, 6, 5] }, { name: 'Empty', values: ['n/a', null] }] };
const ANS = [GROUPED, STACKED, LINES].map(c => '```chart\n' + JSON.stringify(c) + '\n```').join('\n\nAnd:\n\n');

const app = await bootApp({ tab: 'chat', user: { name: 'A', email: 'a@x.com', ini: 'A' } });
const p = app.page;
await p.evaluate(async (ans) => {
  const c = newConvObj('Series'); c.msgs = [{ r: 'u', c: 'Compare them' }, { r: 'a', c: ans, model: S.model }];
  S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
  for (let i = 0; i < 60 && document.querySelectorAll('#cm .cht .cht-svg').length < 3; i++) await new Promise(x => setTimeout(x, 100));
}, ANS);

const look = () => p.evaluate(() => [...document.querySelectorAll('#cm .mb.ai .cht')].map(ch => {
  const svg = ch.querySelector('.cht-box .cht-svg');
  const ticks = [...svg.querySelectorAll('text[text-anchor="end"]')].map(t => t.textContent);
  return {
    bars: [...svg.querySelectorAll('rect[data-i]')].map(r => ({ fill: r.style.fill || r.getAttribute('fill'), label: r.querySelector('title') && r.querySelector('title').textContent, h: +r.getAttribute('height'), y: +r.getAttribute('y') })),
    dots: svg.querySelectorAll('circle[data-i]').length,
    paths: [...svg.querySelectorAll('path')].map(x => x.getAttribute('stroke-dasharray') || ''),
    legend: [...ch.querySelectorAll('.cht-leg-b')].map(b => ({ name: b.textContent, on: b.getAttribute('aria-pressed') })),
    top: ticks[ticks.length - 1],
    notes: [...ch.querySelectorAll('.cht-src')].map(n => n.textContent),
    desc: (svg.querySelector('desc') || {}).textContent || '',
    read: ch.querySelector('.cht-read').textContent,
  };
}));

section('Two products, four quarters: bars side by side, as given');
let c = await look();
const g = c[0];
ok(c.length === 3, 'all three charts are drawn', c.length);
ok(g && g.bars.length === 7, 'one bar per value, and none for the missing one (7 of 8)', g && g.bars.length);
const fills = g ? [...new Set(g.bars.map(b => b.fill))] : [];
ok(fills.length === 2, 'each series in its own colour', fills);
ok(g && g.bars.some(b => /Q2 · Product B: 140 units/.test(b.label)) && g.bars.some(b => /Q4 · Product B: 400 units/.test(b.label)), 'each bar names its category, its series and its value', g && g.bars.map(b => b.label));
ok(g && !g.bars.some(b => /Q3 · Product B/.test(b.label)) && g.notes.some(n => /Missing values: 1/.test(n)), 'the missing Q3 value is a gap, said under the chart - never a zero', g && g.notes);
ok(g && g.legend.length === 2 && g.legend.every(l => l.on === 'true'), 'the legend names both series, both on', g && g.legend);
ok(g && /Grouped bar chart/.test(g.desc) && /2 series over 4 categories/.test(g.desc) && /Product A, Product B/.test(g.desc), 'a screen reader hears what it is and what it holds', g && g.desc);
const topBefore = g && g.top;

section('The legend switches a series off and on, and the scale follows');
await p.evaluate(() => document.querySelectorAll('#cm .mb.ai .cht')[0].querySelectorAll('.cht-leg-b')[1].click());
c = await look();
ok(c[0].bars.length === 4 && c[0].bars.every(b => /Product A/.test(b.label)), 'with Product B off, only Product A is drawn', c[0].bars.map(b => b.label));
ok(c[0].legend[1].on === 'false', 'and its button says it is off', c[0].legend);
ok(/Product B is hidden/.test(c[0].read), 'which is announced', c[0].read);
ok(Number(String(c[0].top).replace(/\D/g, '')) < Number(String(topBefore).replace(/\D/g, '')), 'the scale shrinks to what is left (400 is no longer on it)', { before: topBefore, after: c[0].top });
await p.evaluate(() => document.querySelectorAll('#cm .mb.ai .cht')[0].querySelectorAll('.cht-leg-b')[0].click());
c = await look();
ok(c[0].bars.length === 4 && c[0].legend[0].on === 'true' && /stays on/.test(c[0].read), 'the last series showing cannot be switched off, and says so', { bars: c[0].bars.length, read: c[0].read });
await p.evaluate(() => document.querySelectorAll('#cm .mb.ai .cht')[0].querySelectorAll('.cht-leg-b')[1].click());
c = await look();
ok(c[0].bars.length === 7, 'and switched back on, it returns', c[0].bars.length);

section('Stacked: the parts make the total');
const st = c[1];
ok(st.bars.length === 4, 'one block per value', st.bars.length);
ok(Number(st.top) >= 60, 'the scale reaches the total (20 + 40 = 60), not the largest part', st.top);
const b25 = st.bars.filter(b => /^2025/.test(b.label));
ok(b25.length === 2 && Math.abs(b25[0].y - (b25[1].y + b25[1].h)) < 1.5, 'the 2025 blocks sit one on the other', b25);
ok(Math.abs(b25[1].h / b25[0].h - 2) < 0.05, 'each in proportion to its value (40 is twice 20)', b25.map(b => b.h));
ok(/Stacked bar chart/.test(st.desc), 'and is described as stacked', st.desc);

section('Lines: one per series, told apart by more than colour');
const ln = c[2];
ok(ln.dots === 6, 'a point for every value of the two series with numbers', ln.dots);
ok(ln.paths.length === 2 && ln.paths[0] !== ln.paths[1], 'two lines, each with its own dash', ln.paths);
ok(ln.legend.length === 2 && ln.notes.some(n => /1 series had no numbers/.test(n)), 'a series with no numbers is left out, and that is said', { legend: ln.legend, notes: ln.notes });

section('The numbers and the CSV hold every series');
const tbl = await p.evaluate(() => {
  const ch = document.querySelectorAll('#cm .mb.ai .cht')[0];
  ch.querySelector('.cht-tools .pc-b').click();
  const t = ch.querySelector('.cht-table');
  return { head: [...t.querySelectorAll('th')].map(x => x.textContent), q3: [...t.querySelectorAll('tr')][3] && [...[...t.querySelectorAll('tr')][3].querySelectorAll('td')].map(x => x.textContent) };
});
ok(tbl.head.join('|') === 'Label|Product A (units)|Product B (units)', 'a column per series, with the unit', tbl.head);
ok(tbl.q3 && tbl.q3.join('|') === 'Q3|160|No data', 'the missing value reads "No data"', tbl.q3);
const csv = await p.evaluate(async () => {
  let got = null; const orig = URL.createObjectURL;
  URL.createObjectURL = (b) => { got = b; return 'blob:x'; };
  document.querySelectorAll('#cm .mb.ai .cht')[0].querySelectorAll('.cht-tools .pc-b')[1].click();
  URL.createObjectURL = orig;
  return got ? await got.text() : null;
});
ok(csv && /Product A \(units\)","Product B \(units\)"/.test(csv) && /"Q4",210,400/.test(csv), 'the CSV has every series, numbers as numbers', csv && csv.slice(0, 160));

section('The keyboard reads each value by name');
const kb = await p.evaluate(() => {
  const svg = document.querySelectorAll('#cm .mb.ai .cht')[0].querySelector('.cht-box .cht-svg');
  svg.focus(); svg.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  return document.querySelectorAll('#cm .mb.ai .cht')[0].querySelector('.cht-read').textContent;
});
ok(/Product A: 120 units/.test(kb), 'the first value, with its category and series', kb);

section('On a phone');
await p.setViewportSize({ width: 390, height: 844 });
await p.waitForTimeout(500);
const ph = await p.evaluate(() => { const ch = document.querySelectorAll('#cm .mb.ai .cht')[0]; const r = ch.getBoundingClientRect(); const b = [...ch.querySelectorAll('.cht-leg-b')].map(x => x.getBoundingClientRect().height); return { fits: r.right <= innerWidth + 1, docW: document.documentElement.scrollWidth, legend: b }; });
ok(ph.fits && ph.docW <= 391, 'the chart fits the screen, nothing sideways', ph);
ok(ph.legend.every(h => h >= 32), 'and the legend is big enough to press', ph.legend);

ok(app.errors.length === 0, 'no page errors', app.errors.slice(0, 3));
await app.close();
report();
done();
