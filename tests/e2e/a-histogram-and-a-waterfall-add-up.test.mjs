/* A HISTOGRAM AND A WATERFALL ADD UP (docs/CHAT-AUDIT.md, finding 15).

   Both are drawn from arithmetic AMV does itself - the bins and their
   counts, the running total - so a chart never shows a sum the engine got
   wrong. Every expected number below is worked out from the inputs by hand:

   Scores 62 64 68 71 71 74 75 78 80 81 85 88 90 95 (14 values, "n/a" left
   out). Sturges: ceil(log2 14) + 1 = 5 bins; width (95 - 62) / 5 = 6.6,
   rounded up to 10; bins start at floor(62 / 10) * 10 = 60:
   60-70: 62 64 68 = 3 | 70-80: 71 71 74 75 78 = 5 | 80-90: 80 81 85 88 = 4 |
   90-100: 90 95 = 2. Total 14.

   Waterfall: Revenue +500, Costs -320 -> 180 (Gross profit, a subtotal whose
   stated 999 is ignored), Tax -40 -> 140, then the final total, Net profit
   140. */
import { bootApp } from '../lib/harness.mjs';
import { ok, section, report, done } from '../lib/assert.mjs';

const HIST = { type: 'histogram', title: 'Exam scores', unit: 'points', values: [62, 64, 68, 71, 71, 74, 75, 78, 80, 81, 85, 88, 90, 95, 'n/a'] };
const FALL = { type: 'waterfall', title: 'Profit bridge', unit: '$k', totalLabel: 'Net profit', data: [{ label: 'Revenue', value: 500 }, { label: 'Costs', value: -320 }, { label: 'Gross profit', total: true, value: 999 }, { label: 'Tax', value: -40 }] };
const ANS = '```chart\n' + JSON.stringify(HIST) + '\n```\n\nAnd the bridge:\n\n```chart\n' + JSON.stringify(FALL) + '\n```';

const app = await bootApp({ tab: 'chat', user: { name: 'A', email: 'a@x.com', ini: 'A' } });
const p = app.page;
await p.evaluate(async (ans) => {
  const c = newConvObj('Charts'); c.msgs = [{ r: 'u', c: 'Show me' }, { r: 'a', c: ans, model: S.model }];
  S.convs.unshift(c); S.cur = c.id; setTab('chat'); renderChatMsgs();
  for (let i = 0; i < 60 && document.querySelectorAll('#cm .cht .cht-svg').length < 2; i++) await new Promise(x => setTimeout(x, 100));
}, ANS);

const look = () => p.evaluate(() => [...document.querySelectorAll('#cm .mb.ai .cht')].map(ch => {
  const svg = ch.querySelector('.cht-box .cht-svg');
  return {
    marks: [...svg.querySelectorAll('[data-i]')].map(r => ({ t: r.querySelector('title') && r.querySelector('title').textContent, y: +r.getAttribute('y'), h: +r.getAttribute('height'), fill: r.style.fill })),
    desc: (svg.querySelector('desc') || {}).textContent || '',
    notes: [...ch.querySelectorAll('.cht-src')].map(n => n.textContent),
  };
}));
const c = await look();

section('A histogram is counted by AMV, not by the engine');
const h = c[0];
ok(h && h.marks.length === 4, 'four bins with values in them', h && h.marks.map(m => m.t));
const want = ['60–70 points: 3 values', '70–80 points: 5 values', '80–90 points: 4 values', '90–100 points: 2 values'];
ok(h && want.every((w, i) => h.marks[i] && h.marks[i].t === w), 'each bin counted from the numbers given', h && h.marks.map(m => m.t));
ok(h && Math.abs(h.marks[1].h / h.marks[0].h - 5 / 3) < 0.02, 'and drawn in proportion (5 against 3)', h && h.marks.map(m => m.h));
ok(h && /14 values in 4 bins of width 10, from 62 points to 95 points/.test(h.desc), 'described with what was counted', h && h.desc);
ok(h && h.notes.some(n => /1 points could not be read as a number/.test(n)), 'a value that is not a number is left out, and that is said', h && h.notes);

section('A waterfall keeps its own running total');
const f = c[1];
ok(f && f.marks.length === 5, 'four rows and the final total', f && f.marks.map(m => m.t));
const say = f ? f.marks.map(m => m.t) : [];
ok(say[0] === 'Revenue: +500 $k → 500 $k' && say[1] === 'Costs: −320 $k → 180 $k', 'each change says what it did to the total', say);
ok(say[2] === 'Gross profit: 180 $k', 'a subtotal is worked out, and the stated 999 is ignored', say[2]);
ok(say[3] === 'Tax: −40 $k → 140 $k' && say[4] === 'Net profit: 140 $k', 'and the final total is what the changes add up to', say.slice(3));
const fills = f ? f.marks.map(m => m.fill) : [];
ok(fills[0] !== fills[1] && fills[2] === fills[4] && fills[1] === fills[3], 'rises, falls and totals each have their own colour', fills);
ok(f && Math.abs((f.marks[1].y) - f.marks[0].y) < 1, 'the fall starts where the rise ended', f && f.marks.slice(0, 2));
ok(f && /From 0 to 140 \$k in 3 steps/.test(f.desc), 'described from start to end', f && f.desc);

section('The numbers behind both');
const t = await p.evaluate(() => [...document.querySelectorAll('#cm .mb.ai .cht')].map(ch => { ch.querySelector('.cht-tools .pc-b').click(); return [...ch.querySelectorAll('.cht-table tr')].map(r => [...r.children].map(x => x.textContent).join('|')); }));
ok(t[0][0] === 'From (points)|To (points)|Count' && t[0][1] === '60|70|3' && t[0][4] === '90|100|2', 'the histogram table lists each bin and its count', t[0]);
ok(t[1][0] === 'Label|Change ($k)|Running total ($k)' && t[1][3] === 'Gross profit||180' && t[1][5] === 'Net profit||140', 'the waterfall table shows each change and the running total', t[1]);

section('A bin width that is asked for is used');
const w = await p.evaluate(async () => {
  const c = getCurConv(); c.msgs.push({ r: 'u', c: 'Fives' }, { r: 'a', c: '```chart\n' + JSON.stringify({ type: 'histogram', title: 'Fives', values: [1, 2, 6, 7, 8, 14], binWidth: 5 }) + '\n```', model: S.model });
  renderChatMsgs();
  for (let i = 0; i < 40 && document.querySelectorAll('#cm .cht .cht-svg').length < 3; i++) await new Promise(x => setTimeout(x, 100));
  const ch = [...document.querySelectorAll('#cm .mb.ai .cht')].pop();
  return [...ch.querySelectorAll('.cht-box .cht-svg [data-i]')].map(r => r.querySelector('title').textContent);
});
ok(w.join(' | ') === '0–5: 2 values | 5–10: 3 values | 10–15: 1 value', 'bins of 5: 0-5 holds 2, 5-10 holds 3, 10-15 holds 1', w);

ok(app.errors.length === 0, 'no page errors', app.errors.slice(0, 3));
await app.close();
report();
done();
