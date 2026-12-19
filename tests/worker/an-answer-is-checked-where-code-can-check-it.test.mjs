/* AN ANSWER IS CHECKED WHERE CODE CAN CHECK IT (CHAT-AUDIT finding 17).

   public/answer-check.js recomputes the arithmetic written out in an answer
   ("12 × 15 = 170") and the weekday given for a date ("March 3, 2026 is a
   Wednesday"), with no engine call. What matters most is the direction of
   its mistakes: telling somebody a right answer is wrong is worse than
   saying nothing, so it is held to zero false alarms on 20,000 generated
   right sums and 5,000 right dates, on the traps that look like sums and are
   not (0x10, 2024-01-05, chains, percentages), and on sums that are wrong on
   purpose ("if 2 + 2 = 5", "a common mistake is 7 × 8 = 54"). And to zero
   misses on the same sums and dates made wrong. */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';
import { ok, section, report, done } from '../lib/assert.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ctx = { window: {}, document: { documentElement: { getAttribute: () => 'en' } } };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'public', 'answer-check.js'), 'utf8'), ctx);
const check = (t) => JSON.parse(JSON.stringify(ctx.window._ansCheckText(t)));
const says = (t) => check(t).length > 0;

section('A wrong sum is caught, with the right figure');
{
  const r = check('So the order comes to 12 × 15 = 170 loaves.');
  ok(r.length === 1 && r[0].said === '12 × 15' && r[0].right === '180' && r[0].wrong === '170', '12 × 15 is 180, not 170', r);
  for (const t of ['1,250 + 3,400 = 4,560', '10 - 4 = 5', '7 x 8 = 54', 'Profit: 1,200 − 450 = 850.', 'The invoice: 3 × 120 = 350.', 'So 6 × 7 = 48 in total.', 'Many think 15% of 80 is 10, but 0.15 × 80 = 13.'])
    ok(says(t), 'caught: ' + t, check(t));
}

section('A right one, or something that only looks like a sum, is left alone');
{
  for (const t of ['12 × 15 = 180', '1,250 + 3,400 = 4,650', '22 / 7 = 3.14', '1/3 = 0.33', '$40 + $15 = $55', '2^10 = 1024', '1.5 × 2 = 3', 'Area = 3.14 × 4 = 12.56 m²', '−3 + 5 = 2',
    '2 + 3 + 4 = 9', '3 * 4 = 12 + 1', '0x10 = 16', '2024-01-05 = Friday', 'so 5-10 = range', '50% + 10 = 60', '7 / 0 = undefined', 'a = 3 + 4 = 7'])
    ok(!says(t), 'quiet: ' + t, check(t));
}

section('A sum that is wrong on purpose is not a mistake');
{
  for (const t of ['If 2 + 2 = 5, then anything follows.', 'In 1984, Winston writes 2 + 2 = 5.', 'A common mistake is 7 × 8 = 54.', 'Students often write 1/2 + 1/3 = 2/5.',
    'The answer 9 × 6 = 42 is wrong.', 'He said “12 × 12 = 144”.'])
    ok(!says(t), 'quiet: ' + t, check(t));
}

section('A weekday given for a date is checked against the calendar');
{
  ok(says('Wednesday, March 3, 2026') && says('March 3, 2026 is a Wednesday.') && says('Friday, 5 January 2026'), 'a wrong weekday, in each way of writing it');
  const r = check('The launch is on Wednesday, March 3, 2026.');
  ok(r[0] && r[0].kind === 'day' && r[0].right === 2 && r[0].said === 3, 'and it knows the day was a Tuesday', r);
  for (const t of ['Tuesday, March 3, 2026', 'Thursday, January 1, 1970', '1 January 1970 was a Thursday', '31 April 2026 is a Monday', 'Mon, 5 Jan 2026', 'Monday 5th January 2026',
    'It is not true that Monday, March 2, 2026 is a holiday.'])
    ok(!says(t), 'quiet: ' + t, check(t));
}

section('Thousands of generated sums and dates: no false alarm, no miss');
{
  let s = 7; const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const fmt = (x, d) => x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const ops = [['+', (a, b) => a + b], ['−', (a, b) => a - b], ['×', (a, b) => a * b], ['÷', (a, b) => a / b], ['/', (a, b) => a / b], ['*', (a, b) => a * b], ['x', (a, b) => a * b], ['-', (a, b) => a - b]];
  let alarms = [], misses = [];
  for (let i = 0; i < 20000; i++) {
    const [o, f] = ops[i % ops.length]; const da = i % 3 === 0 ? 2 : 0, db = i % 5 === 0 ? 1 : 0;
    const a = +(rnd() * 5000).toFixed(da), b = +(1 + rnd() * 900).toFixed(db), d = i % 4, v = f(a, b);
    const right = `So ${fmt(a, da)} ${o} ${fmt(b, db)} = ${fmt(v, d)}, which is the figure.`;
    const wrong = `So ${fmt(a, da)} ${o} ${fmt(b, db)} = ${fmt(v + (v === 0 ? 1 : Math.max(1, Math.abs(v) * 0.07)), d)}, which is the figure.`;
    if (says(right)) alarms.push(right); if (!says(wrong)) misses.push(wrong);
  }
  ok(alarms.length === 0, '20,000 right sums, no false alarm', alarms.slice(0, 3));
  ok(misses.length === 0, 'and the same 20,000 made wrong, every one caught', misses.slice(0, 3));
  const D = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  let da = 0, dm = 0;
  for (let i = 0; i < 5000; i++) {
    const t = new Date(Date.UTC(1600 + Math.floor(rnd() * 1300), Math.floor(rnd() * 12), 1 + Math.floor(rnd() * 28)));
    const w = t.getUTCDay(), y = t.getUTCFullYear(), m = M[t.getUTCMonth()], d = t.getUTCDate();
    const F = [(W) => `${W}, ${m} ${d}, ${y}`, (W) => `${m} ${d}, ${y} is a ${W}`, (W) => `${d} ${m} ${y} fell on a ${W}`, (W) => `${W} ${d} ${m} ${y}`][i % 4];
    if (says(F(D[w]))) da++; if (!says(F(D[(w + 1 + i % 6) % 7]))) dm++;
  }
  ok(da === 0 && dm === 0, '5,000 dates from 1600 to 2899: none wrongly doubted, none wrong let through', { alarms: da, misses: dm });
}

section('A unit conversion is checked, allowing rounding and "about"');
{
  const r = check('So 5 miles = 10 km of running.');
  ok(r.length === 1 && r[0].said === '5 miles' && r[0].right === '8.05 km' && r[0].wrong === '10 km', '5 miles is 8.05 km, not 10 km', r);
  for (const t of ['30°C is 76°F', '100 lb is about 54 kg', '6 ft = 3 m', '1 gallon = 6 L', '500 g is 2 lb', '2 m = 20 cm', '1 kg = 3 lb'])
    ok(says(t), 'caught: ' + t, check(t));
  for (const t of ['5 miles = 8.05 km', '5 miles = 8 km', '20°C (68°F)', '37 °C = 98.6 °F', '-40 °C = -40 °F', '100 lb is about 45 kg', '6 ft (2 m)', '1 gallon = 4.55 litres', '1 gallon = 3.79 L',
    '12 in = 30.48 cm', 'a 10 km run is 6.2 miles', 'I walked 5 km in 50 minutes', 'It costs 50 pounds (about $63)', 'If 1 mile = 2 km, then...', '1 stone = 6.35 kg'])
    ok(!says(t), 'quiet: ' + t, check(t));
  let s = 11; const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const P = [['miles', 'km', 1.609344], ['km', 'miles', 1 / 1.609344], ['kg', 'lb', 2.20462262], ['lb', 'kg', 0.45359237], ['ft', 'm', 0.3048], ['m', 'ft', 3.2808399], ['in', 'cm', 2.54], ['cm', 'in', 1 / 2.54], ['litres', 'gallons', 1 / 3.785411784], ['oz', 'g', 28.349523125]];
  let alarms = [], misses = [];
  for (let i = 0; i < 10000; i++) {
    const [a, b, f] = P[i % P.length]; const d = i % 3; const v = +(1 + rnd() * 500).toFixed(d), t = v * f;
    if (says(`That is ${v} ${a} = ${t.toFixed(d)} ${b} in all.`)) alarms.push(`${v} ${a} = ${t.toFixed(d)} ${b}`);
    /* Wrong by far more than rounding or "about" allows. */
    const w = t * (1.25 + rnd()) + 2;
    if (!says(`That is ${v} ${a} = ${w.toFixed(d)} ${b} in all.`)) misses.push(`${v} ${a} = ${w.toFixed(d)} ${b}`);
  }
  ok(alarms.length === 0, '10,000 right conversions, no false alarm', alarms.slice(0, 3));
  ok(misses.length === 0, 'and the same made clearly wrong, every one caught', misses.slice(0, 3));
  let ta = 0, tm = 0;
  for (let i = 0; i < 3000; i++) { const C = Math.round(-40 + rnd() * 140), F = Math.round(C * 9 / 5 + 32); if (says(`${C}°C (${F}°F)`)) ta++; if (!says(`${C}°C (${F + 10}°F)`)) tm++; }
  ok(ta === 0 && tm === 0, '3,000 temperatures: none wrongly doubted, none wrong let through', { alarms: ta, misses: tm });
}

section('The Total row of a table is added up');
{
  const totals = (rows) => JSON.parse(JSON.stringify(ctx.window._ansCheckTotals(['Item', 'Qty', 'Cost'], rows)));
  const r = totals([['Bread', '2', '$4.00'], ['Milk', '1', '$1.50'], ['Total', '3', '$6.50']]);
  ok(r.length === 1 && r[0].col === 'Cost' && r[0].right === '$5.50' && r[0].wrong === '$6.50', 'the Cost column adds up to $5.50, not $6.50', r);
  ok(totals([['Bread', '2', '$4'], ['Milk', '1', '$1'], ['**Total**', '4', '$5']]).length === 1, 'a wrong count in another column is caught too');
  const quiet = [
    [['Bread', '2', '$4.00'], ['Milk', '1', '$1.50'], ['Total', '3', '$5.50']],
    [['Bread', '2', '1,200'], ['Milk', '1', '3,400'], ['Total', '3', '4,600']],
    [['Bread', '2', '(100)'], ['Milk', '1', '300'], ['Total', '3', '200']],
    [['Bread', '50%', '$4'], ['Milk', '50%', '$1'], ['Total', '100%', '$5']],
    [['Bread', '2', '$4'], ['Subtotal', '2', '$4'], ['Milk', '1', '$1'], ['Total', '3', '$5']],
    [['Bread', '2', 'n/a'], ['Milk', '1', '$1'], ['Total', '3', '$9']],
    [['Bread', '2', '$4'], ['Milk', '1', '$1'], ['Average', '1.5', '$2.5']],
    [['Bread', '2', '$4.004'], ['Milk', '1', '$1.004'], ['Total', '3', '$5.01']],
  ];
  quiet.forEach((rows, i) => ok(totals(rows).length === 0, 'quiet: ' + ['a right total', 'thousands commas', 'a negative in brackets', 'a percentage column', 'a table with a subtotal', 'a cell that is not a number', 'an Average row, not a Total', 'a total rounded from its parts'][i], totals(rows)));
}

section('A very long answer is checked in a moment, not seconds');
{
  /* Each statement's guard used to search back to the start of the answer, so
     140,000 characters with no sentence break took 1.5 s - the tab frozen. */
  const cases = { 'one long unbroken run': ('5 km is about ').repeat(10000), 'a long real answer': ('The total is 12 × 15 = 180 and 5 miles = 8 km on Tuesday, March 3, 2026. ').repeat(3000), 'digits': '1'.repeat(100000) };
  for (const [k, t] of Object.entries(cases)) { const a = performance.now(); check(t); const ms = Math.round(performance.now() - a); ok(ms < 500, k + ' (' + t.length.toLocaleString() + ' characters) in under half a second', ms + ' ms'); }
}

report();
done();
